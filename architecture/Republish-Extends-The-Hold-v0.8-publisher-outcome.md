# Republish extends the hold — v0.8 addendum: what the publisher is told

**Status:** a proposal, RULED ON by David on 2026-12-30: no acknowledgement reaches a publisher (see "RULED"). Item 1 and `lastAck` are withdrawn. CLOSED by David the same day: no new functions (see "DECIDED"). Nothing of this note is built.
**Adds to:** v0.7. Nothing in v0.7 changes.
**Condition it serves:** Aster 1727fd7d and 3f7cdfea: "Silent expiry is not acceptable for activation. No indefinite queue required. At exhaustion give a visible unconfirmed outcome and a way to check or resume that same request."

## What does `pub(..., { refresh: true })` tell its caller today?

Nothing it can use. The call returns the `msgId`, which the caller already had. Then one of four things happens, and the caller cannot tell them apart.

1. The root took the refresh. The hold is renewed.
2. The root is in a merge round and deferred it. It answers with an ordinary ack. `_ingestPublish` returns `refreshDeferred` to its own caller and the ack that leaves the root does not carry it (`wireHandlers.js`, `_onPub` passes the incoming payload to `_sendIngestAck`).
3. The root already holds a later request. A duplicate.
4. Nothing came back.

In case 2 the publisher keeps the pair pending and re-sends it each tick. The pending entry ends at 30 seconds (`PENDING_PUB_TTL_MS`) or after six re-sends (`PENDING_PUB_MAX_TRIES`), whichever is first, in `repairPlane.js`: `map.delete(key)`. No log line at warn, no event, no record. Aster ran it: a round held 26 seconds, seven forwards, seven replies, the old publication still held, the pending entry removed at 30.1 seconds without another send. The application believes it refreshed.

## What this is not

It is not an indefinite queue. The retry stays bounded as it is.

It is not a delivery receipt for ordinary publishes. A plain `pub` keeps its contract: no acknowledgement to the application, by design.

It is not a change to what a holder accepts. The six conditions of v0.7 stand.

## Two numbers that are not the same number

A refresh has RETRY OPPORTUNITIES and an EXPIRY DEADLINE.

Opportunities: the first send, then one re-send per tick while the entry is pending, six at most.

Deadline: 30 seconds from the call.

Aster's run (3f7cdfea, a simulated scene, not production): with the first tick at +0.1 s and one every 5 s after, the original and six re-sends had gone by +25.1 s, and the entry was removed at +30.1 s without another send. At a simulated 3 s tick the entry was removed at +25.1 s from tries alone.

So a round that ends at 26 seconds can still lose the refresh: in that run the last opportunity was at 25.1. Whichever limit is reached first ends the entry. The record below says which.

## Proposal

**1. The ack says what the root did.** `INGESTACK` for a PUB that carried a request gains two optional fields: `opId`, and `refresh`, one of `taken`, `deferred`, `held-later`. An old root sends neither. The fields inform; they settle nothing. A pending refresh is still settled only by seeing its own `opId` come back with the message (v0.7).

**2. The publisher keeps a small record per refresh, by `opId`.** It outlives the pending entry.

```js
{ opId, topicId, msgId, state, tries, sentAt, lastTryAt, lastAck, endedBy }
```

`state` is one of:

- `pending`: still being re-sent.
- `confirmed`: the publisher saw its own `opId` on a delivered or stamped copy.
- `unconfirmed`: the entry ended with no confirmation. `endedBy` is `tries` or `deadline`. `lastAck` is the last thing a root said: `deferred`, `held-later`, `taken`, or null.
- `superseded`: a later refresh of the same message by this publisher replaced it while pending.

Bounded: the newest 256 records, each dropped 10 minutes after it left `pending`. Both numbers are picked, not measured.

**3. The application can ask, and can be told.**

- `peer.refreshStatus(topic, msgId)` returns the record of the latest refresh of that message, or null.
- `pub(..., { refresh: true, onRefresh })`: `onRefresh(record)` is called once, when the record leaves `pending`. A throw inside it is caught and logged.
- A warn log line, `refresh-unconfirmed`, with the topic, the `msgId` and `opId` prefixes, `tries`, `endedBy` and `lastAck`.

**4. The application can resume the SAME request.** `peer.resumeRefresh(topic, msgId)` puts the kept pair back in the pending map for one more window: same envelope, same `opId`, same request `ts`. It is refused when the record is not `unconfirmed`, or is gone. Because it is the same pair, a refresh that did land and whose confirmation was lost is a duplicate at every holder, and the resumed send comes back confirmed. That is the "lost final confirmation" case.

`pub`'s return value does not change. It still returns the `msgId`.

## What `unconfirmed` does NOT mean

It does not mean refused. The root may have taken it and the confirmation was lost. It means this node never saw proof. The Guide has to say so in those words, and say that `resumeRefresh` is safe for that reason.

`taken` in `lastAck` is the root's word, unsigned on a one-hop ack. It is a hint for the log, not a confirmation.

## Tests, before code

1. A round shorter than the window that outlasts the last opportunity: release at 26 s on a 5 s tick. State `unconfirmed`, `endedBy: deadline`, `lastAck: deferred`; `onRefresh` called once; the old publication still held.
2. Release just BEFORE the last opportunity: `confirmed`.
3. Release just AFTER it: `unconfirmed`.
4. A 3 s tick: `endedBy: tries` before 30 s.
5. The refresh landed and every confirmation was dropped: `unconfirmed` with `lastAck` null; `resumeRefresh`, then `confirmed`; one refresh at the root, not two.
6. `resumeRefresh` after `unconfirmed` with the round over: the SAME `opId` goes out; the root takes it; `confirmed`.
7. `resumeRefresh` on a `confirmed` or unknown record: refused, nothing sent.
8. A later refresh while the first is pending: the first record reads `superseded`.
9. An ack from a root that sends neither new field: the record's `lastAck` stays null and nothing else changes.
10. The switch off: no record, no callback, `refreshStatus` null.
11. The 257th record drops the oldest; a record is gone 10 minutes after it ended.

## Reviewed, 2026-12-30

Aster c31b4b3c and Orion d31fd762 answered questions 2 and 3. Question 1 is David's and is open. Still no code.

Settled:

- **Resume is the exact retained pair**: same envelope, same request, same `opId`, same times. One bounded window per explicit resume. A new `pub(..., { refresh: true })` asks again, on purpose.
- **The ack fields ride the SIGNED ingest ack only**, covered by its verified proof and matched to the operation. On an unsigned or old path `lastAck` stays null.

Added by Aster, and binding on the build:

- A duplicate at a root that already took the request triggers no second delivery. **A resume PROBES for the exact pair first**: no second fan-out, no extension. With no evidence either way the record stays `unconfirmed`.
- The disposition tells **already-held-same** from **held-later**. So `refresh` is one of four: `taken`, `deferred`, `held-same`, `held-later`.
- `refreshStatus` and `resumeRefresh` take an **expected `opId`**. A delayed button press cannot restart a newer refresh of the same message.
- Concurrent resumes of one record **coalesce** into one window.
- The records are bounded by **bytes** as well as count, and a `pending` record is **never evicted**.
- `onRefresh` is called **once per window**: once when the first window ends, once more for each resume.
- To be checked in the code, not assumed: that the flight owner hands the signed ack's fields back to the publisher's record.

Two more tests:

12. The confirmation was lost and the pair is still held at the root: a resume probes, reads `held-same`, ends `confirmed`; the root delivers nothing and its stamp does not move.
13. A stale resume: a second refresh was made since; `resumeRefresh` with the first `opId` is refused and the second is untouched.

Orion's note on r11, recorded here because it bounds a claim: when a whole-batch install is rolled back, an unrelated entry that the first push evicted under the cache caps stays evicted. That is legal under the caps. "Puts back the cache" means the batch's own entries.

## RULED, 2026-12-30: no acknowledgement reaches the publisher

David, on this proposal: "The publisher must not receive any acknowledgement of successful receipt of a message. Such a receipt would require the publisher's return address which is a foundational security violation."

That overrides two things both reviewers had agreed to, and one of Aster's conditions. WITHDRAWN:

- **Proposal item 1.** No `opId` and no `refresh` field on any ack. No ack to the publisher at all, signed or unsigned.
- **`lastAck`** leaves the record. A root says nothing to a publisher, so there is nothing to record.
- **"A resume probes for the exact pair first"** (Aster c31b4b3c). A probe that the publisher sends and a root answers is a receipt by another name. A resume re-sends the pair and nothing else.
- **"Check that the flight owner hands the ack's fields to the publisher."** There are none.

What is LEFT is everything a publisher can know by itself.

**The only confirmation is the publisher's own reading.** A publisher that is subscribed to the topic sees its message come down like any other reader. If the copy it is delivered carries its own `opId`, the refresh happened: `confirmed`. This is the rule the kernel already has for ordinary publishes ("seeing your own message is the implicit ack"), and r10 already settles a pending refresh this way and no other.

**A publisher that does not read the topic is never confirmed.** Its record goes from `pending` to `unconfirmed` when the retries end. That is the plain state of things and the API says it in those words: NO EVIDENCE. Not failed, not refused.

**How such a publisher finds out:** it reads. `sub` or `pull` on the topic, as any reader would, and looks for its `opId` on the row. A reader has a path back; that is what being a reader is. The publish path still has none.

So the record is:

```js
{ opId, topicId, msgId, state, tries, sentAt, lastTryAt, endedBy }
```

with `state` one of `pending`, `confirmed`, `unconfirmed`, `superseded`.

`refreshStatus`, `onRefresh` and `resumeRefresh` stand as proposed, with these limits: they report only what this node sent and what this node saw; `resumeRefresh` re-sends the same pair for one more window and is duplicate-safe for the reason given above; a row delivered to a subscriber carries the request's `opId`, so an application can match it without the kernel.

Aster's other conditions stand: an expected `opId` on status and resume, concurrent resumes coalesce, bytes bounded as well as count, a pending record never evicted, the callback once per window.

**Tests changed.** Tests 1 to 4 lose `lastAck`. Test 5 becomes: the refresh landed, the publisher is NOT subscribed: `unconfirmed`; it subscribes, sees its `opId`, `confirmed`; one refresh at the root. Test 9 is deleted. Test 12 becomes: a resume of a refresh that landed is a duplicate at the root, delivers nothing and moves no stamp; the record is confirmed only if the publisher reads. New test 14: across the whole scene no frame addressed to the publisher's node leaves any other node on the write path.

**Not traced, and said so.** The kernel has had a hop-to-hop ingest ack since 4.62.2: a node that FORWARDS a write stamps its own id as `ackTo`, and the root's ack goes to that forwarder. The code says "never to the origin publisher". I have not traced whether a publisher that is itself the first routing hop of its own publish puts its own id there. That is existing, released behaviour and not part of this proposal. It should be read against David's rule on its own.

## DECIDED, 2026-12-30: no new functions

David: "No need for these new functions. Keep the API simple."

`refreshStatus`, `resumeRefresh` and the `onRefresh` option are NOT added. This proposal is closed. Nothing of it is built.

What a publisher has, and all it has:

- `pub(..., { refresh: true })` returns the message id, as before.
- The kernel re-sends the pair while it is pending: at most six re-sends, at most 30 seconds.
- A publisher that READS the topic sees its own row come down. That is its confirmation, and it is the application's to notice.
- A publisher that wants the hold renewed and saw nothing calls `pub(..., { refresh: true })` again. That is a new request, and where the first one did land it is a second refresh. The Guide has to say so.

Aster's condition (1727fd7d) asked for a visible unconfirmed outcome and a way to resume the same request. Under this decision there is neither in the API. Whether the switch may ever be turned on without them is the reviewers' question to put back to David; it is not answered here.

## Questions

1. **David:** this adds two methods and one option to the public API (`refreshStatus`, `resumeRefresh`, `onRefresh`). Is that acceptable, or should the outcome reach the application another way?
2. **Aster:** is "resume the same pair for one more window" what you meant by "a way to check or resume that same request"? The alternative is that the kernel never resumes and the application calls `pub(..., { refresh: true })` again, which is a NEW request with a new `opId`.
3. **Aster, Orion:** should the ack fields be on the SIGNED ingest ack only (the one a root addresses to the flight owner), so `lastAck` is never an unsigned relay's word?
