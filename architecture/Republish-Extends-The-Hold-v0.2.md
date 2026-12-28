# Republish extends the hold — v0.2

**Status:** design note for review. David chose option A on 2026-12-28 ("Go with A for republish"). No code exists. Line numbers are axona-protocol main at `a5bada7`.

**What changed since v0.1:** v0.1 listed six places the change touches. Reading the source found the skip of a held id at more sites than that, one of them at the subscriber, and found that a relay on the current kernel would not pass a republish down. This version lists every site and says what a mixed fleet does. It also records that the kernel once had this behaviour.

## Does a republish reach a subscriber if only the root changes?

No. v0.1 implied it would.

A message travels root, relays, subscriber. Each of the three keeps its own record of ids it has seen and drops a second arrival. Change the root alone and the republish is stamped, cached, sent, and dropped at the first relay.

## This was once the behaviour

`test/smoke_pubsub_republish.mjs` guards "the v3.3.0 change": a republish "replaces the older cache entry (one entry per msgId, with a fresh hold) and delivers exactly once". The suite was retired on 2026-07-29 as a white-box test of a manager that no longer exists. Nothing replaced what it checked. The 24-hour stop is a loss from the rewrite.

One difference. The v3.3.0 upsert did not deliver the republish to subscribers. A does: the root now numbers a topic's messages densely so a subscriber can detect a gap, and a replaced entry that nobody receives is a gap.

## The one rule

**For an id already held, an arrival with a HIGHER root stamp replaces what is held. An arrival with an equal or lower stamp is the duplicate it is today.**

The root stamp is `publishTs`. Only the root sets it, it rises strictly within a topic, and every copy of a message carries it. So the comparison is the same at every node and needs no new field on the wire.

The root itself has no earlier stamp to compare against when a publish arrives: it is about to make one. There it compares the publisher's signed `ts`, as v0.1 said. Equal to the held envelope's `ts`: a retry, `dup`. Later: a republish. Earlier: `dup`.

## Every site

| Where | Today | Under A |
|---|---|---|
| Root, a publish arrives. `wireHandlers.js` 739 | held id: `dup` | compare signed `ts`; later replaces, takes a new stamp and the next `seq` |
| Cache write. `topicStore.js` 44 `_cachePush` | pushes; the id set is add-only here | remove the held entry by id, adjust `cacheBytes`, then push |
| A node storing a stamped copy (replica, hand-over, replay up, merge frame). `wireHandlers.js` 1071 | held id: `'held'` | higher stamp replaces; else `'held'` |
| Replica's answer to a push. `wireHandlers.js` 1281 | held or tombstoned counts as retained | held counts only at a stamp at least the pushed one |
| Relay in the tree, a DELIVER arrives. `wireHandlers.js` 1482 | "cache once + re-fan once" | higher stamp: replace and re-fan |
| Subscriber's application filter. `topicStore.js` 428 `_deliverToApp` | a delivered id is dropped unless its stamp is past a kill | deliver when the stamp is higher than the one recorded for that id |
| Replay to a child with `since`. `wireHandlers.js` 1564 | sends entries stamped after `since` | unchanged: the entry sits at its new stamp |
| Receipt probe. `writeFlight.js` 256 | held id answers "held" | see the open point below |
| Merge of two roots. `mergeMachine.js` 982, 1061, 1084, 1095, 1101, 1121 | counts and plans by id | for an id both hold, the higher stamp wins; the counts must not treat it as new room |

The subscriber's filter already stores the stamp it delivered at, and already lets a later stamp through after a kill (4.131.0). A widens that one condition. It is the smallest of the edits and the one v0.1 missed.

The `seq` a replaced entry held is left empty. A kill already leaves one.

## A mixed fleet

Each of these is what the current source does with a higher-stamped copy of a held id. None has been run.

- **A relay on 4.176.1 below a changed root** does not cache it and does not send it down. Subscribers under that relay do not receive the republish. They do see the root's `seq` move past it. What their gap repair then does has not been traced.
- **A replica on 4.176.1** keeps its older copy and reports the id as retained. If it is promoted, the topic falls back to the older stamp and the message expires on the first clock.
- **A subscriber on 4.176.1** drops the republish at its own filter. The application sees nothing.

So the hold is extended at the root from the first changed node, and delivery of a republish is whole only on a path where every node carries the change. This project rolls the whole fleet with each release; the gap is the length of a roll plus every application and seat that has not reloaded.

## Open points

1. **The receipt probe.** A writer that republished and lost the ack asks the root "do you hold this id?". The root held it before the republish, so "held" proves nothing. Either the probe carries the publisher's `ts` and the root answers for that `ts`, or a republish is confirmed by its delivery alone. The first is a wire addition.
2. **Unsigned messages** can be kept alive by anyone who sends the same body. Unchanged from v0.1. Should only signed messages refresh?
3. **Latest-only topics** (metrics). `_cachePush` already refuses a body no newer than the newest held. A republish there takes a new stamp at the root and so passes. Nothing to add; to be confirmed by a check.
4. **The merge.** Six sites count or plan by id. Each needs reading against the rule before a line is written. This is the largest part of the work and the part where a mistake costs most.
5. **Gap repair under an old relay**, above.

## Order of work

1. Reviewers' answers to council `4784cf15` and to this note.
2. The subscriber's filter, the relay's re-fan and the root's three-way decision, with a fence on real peers: root, one relay, one subscriber.
3. Replicas and the replica's answer.
4. The merge, on its own branch step, after the six sites are read.
5. The probe, once point 1 is decided.

## What would show it is wrong

The fence from v0.1, extended: a subscriber BELOW A RELAY receives the republish; a replayed copy at the same stamp is still dropped by the application filter; a promoted replica holds the new stamp; a retry of the first envelope is still `dup`; a killed message stays suppressed; the entry is gone 24 hours after the SECOND stamp. The three `fence_republish_after_kill` suites keep passing unchanged.
