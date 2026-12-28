# Republish extends the hold — v0.1

**Status:** a design for review. Nothing is built. Kernel 4.176.1.
**Decision it serves:** David, 2026-12-28: "Re-publishing should extend a message's 24-hour lifetime."

What should a root do when it is handed a message it already holds?

Today it answers `dup` and changes nothing. The message dies 24 hours after its FIRST stamp, however often its author publishes it again. This note says how a second publish can restart those 24 hours, and what that touches.

It is NOT a proposal to bring back `touch`. `touch` sent a frame of its own and extended nothing; the hold was never implemented behind it.

## What the code does now

- A message id is the hash of the publisher's key and the body (`envelope.js`, `computeMsgId`). The time is not in it. The same author publishing the same body gets the same id.
- The root verifies the envelope, checks its time is fresh, then asks `role.cacheIds.has(msgId)`. If it holds the id it returns `{ ok: true, dup: true }` (`wireHandlers.js`, `_ingestPublish`). No stamp, no cache write, no delivery, no replication.
- The cache is an array ordered by the root's stamp. Expiry pops from the head while `now - publishTs > TTL_MS` (`topicStore.js`, `_expireCache`). `TTL_MS` is 24 hours.
- The same `dup` answer is what makes a retry safe: a writer whose ack was lost sends the same envelope again and must not create a second message.

One consequence is live today. axona-chat publishes its presence heartbeat with an unchanging body every 30 seconds. Every beat after the first is a `dup`. A person who is connected and silent leaves the presence rail about 90 seconds after they arrive.

## Two ways to do it

**A. A republish is a publish.** The root replaces the held entry with the new envelope, gives it a new stamp and the next sequence number, and delivers it like any other message. The 24 hours run from the new stamp.

**B. A republish extends a timer.** The entry keeps its stamp, its position and its sequence number. It gains a second time, `heldUntil`, and expiry reads that. Nothing is delivered.

| | A. re-stamp | B. extend a timer |
|---|---|---|
| Expiry | unchanged: the array stays ordered by stamp and pops from the head | must scan: entries no longer die in order |
| Subscribers | receive the message again, with a new `ts` and `seq` | receive nothing |
| History order | the message moves to the end | unchanged |
| Backups and replicas | need one new rule: a newer stamp for a held id REPLACES the entry | need a new field carried in replication, and a rule for it |
| Two roots merging | take the entry with the newer stamp | take the later `heldUntil`; a new comparison in the merge |
| Signed expiry (the committed death, `signedExpiry.js`: `ts < exp <= ts + 24 h`) | holds: the new envelope is newly signed, with its own `ts` | broken: the stored envelope's committed death passes while the body is still held |
| The chat heartbeat | works as written | still silent: nothing is delivered |

## Recommendation: A

A keeps one rule for how long anything lives: 24 hours from its stamp. B adds a second clock to every cached message and carries it through replication, merge and the tombstone authority, which are the parts of the kernel where the splits of this autumn were found.

A's cost is that subscribers see the message again. The documents already tell every application to drop a `msgId` it has shown: a returning node replays history, so that rule is not new.

## The rule, under A

A publish whose `msgId` the root holds is one of three things. The root tells them apart by the publisher's own time in the envelope, which is under the signature.

1. **A retry.** The envelope's `ts` equals the held envelope's `ts`. Answer `dup`, as today. Nothing changes.
2. **A republish.** The envelope's `ts` is LATER than the held envelope's. Replace the entry: remove the old one, stamp and cache the new one, replicate, deliver. The answer is an ordinary success, with a field saying it replaced one.
3. **Something old.** The envelope's `ts` is earlier. Answer `dup`. An old envelope never refreshes a message. The freshness check on arrival already refuses one more than five minutes off.

A message that was killed stays killed: the tombstone verdict runs before any of this, as it does now. Whether its author may publish it again is the existing 4.131.0 rule and is not changed here.

## What it touches

- `_ingestPublish`: the three-way decision in place of the one `dup` line.
- The cache write: remove by id, then push. `cacheBytes` and the admission index follow.
- Replication to backups and the anti-entropy pull: a replica that holds the id with an older stamp replaces it. Today it would skip it.
- The merge of two roots: for an id both hold, the newer stamp wins. The manifest already lists ids; it must carry enough to compare.
- Pins during a merge round: a pinned entry is not replaced until the round ends; the republish is refused with the round's existing answer and the writer's flight retries.
- The subscriber's replay with `since`: unchanged. The message is where its stamp says.

## What it does not settle

- **An unsigned message can be refreshed by anyone.** Its id binds no publisher, so anyone who sends the same body sends the same id. They can already publish that body; A lets them keep it alive. Is that acceptable, or should only signed messages refresh?
- **A message can now live forever**, republished once a day. The cache is still bounded at 1,024 messages and 16 MB per topic, so it costs the topic nothing new. It does mean "24 hours" stops being an upper bound anyone can state.
- **A burst of republishes** is a burst of publishes. No new limit is proposed.
- **A 4.176.1 replica beside a root with this change** keeps the older entry, because it skips an id it holds. The topic then has two stamps for one id until the old one expires. A mixed fleet needs a statement of what readers see; it has not been worked out.

## What would show it is wrong

A fence on real peers: publish, republish with a later `ts`, and read that the root holds ONE entry with the new stamp, that a subscriber received two rows with one `msgId`, that a backup holds the new stamp, that a retry of the first envelope is still `dup`, that an envelope with an earlier `ts` changes nothing, that a killed message stays suppressed, and that the entry is gone 24 hours after the SECOND stamp and not the first. Each of those is a line that fails on 4.176.1 or must keep passing.
