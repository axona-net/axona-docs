# Republish extends the hold — v0.9 addendum: a reader that changes roots is told

**Status:** SUPERSEDED by v0.10 (Republish-Extends-The-Hold-v0.10-reader-catch-up.md). David, 2026-12-30: "Keep the API simple." The gap row, `onGap`, `replayAll` and the cursor token of this note are withdrawn. Its numbered-snapshot completion rule is carried into v0.10.
**Adds to:** v0.7 and v0.8. Changes nothing in either.
**Condition it serves:** Aster 4a9615f7: "Surface a distinct machine-readable event to the affected reader before advancing or persisting a cursor. Preserve the last confirmed cursor, name the topic and root transition where known, and give the client a supported full-replay action. A timeout or missing reply is not an empty replay."

## What does a reader's cursor mean after its root has changed?

Less than it looks.

A reader keeps one number per topic: the highest root stamp it has seen (`_lastSeenTsByTopic`, `topicStore.js`). Its next subscribe says "send me what is above this". The number is a stamp from ONE root's clock.

Two roots of one topic stamp on two clocks. After a merge the reader is under W and still holds a cursor that L gave it. W sends what W stamped above that number. A message W stamped BELOW it, while the reader was under L, is never sent. The reader does not know anything is missing. Nothing in the kernel says so.

A refresh makes this easier to hit, which is why it is a condition on the switch. When W commits L's refreshed copy it stamps it with W's next stamp. If W already held the latest copy, it stamps nothing, and a reader arriving with L's cursor is shown nothing at all for that message.

## What this is not

It is not automatic catch-up. Aster's ruling: surface the gap first, and do not hold this draft for an automatic repair.

It is not a new delivery guarantee. A topic keeps 24 hours and at most 1024 entries. A full replay returns what the root holds now.

It is not a way to learn which node is the root. See "What the event may NOT carry".

## Proposal

**1. The kernel notices the transition.** A reader's attachment names a generation: a root and an epoch (`_attach`, Topic Lifetime 4.1). When an ACCEPTED deliver changes the attachment's ROOT, and the reader held a cursor above zero for the topic, the reader is in a gap. A change of epoch under the same root is not a transition: one clock.

**2. The cursor stops.** From that moment the reader's cursor is frozen at its last confirmed value. Rows still arrive and are still delivered. The cursor does not advance and is not handed to anything that would persist it, until the gap is cleared.

**3. The application is told, once per transition, before the first row from the new root.** The subscriber's callback receives a row of its own kind:

```js
{ topic, gap: true, transition, cursor, since }
```

`transition` is a counter, 1 for the first root change this subscription has seen. `cursor` is the frozen value. `since` is when this node noticed. A second transition before the first is cleared delivers a second row with the next counter; the cursor stays where the FIRST gap froze it.

**4. The application has one supported action.** `handle.replayAll()` on the subscription handle. It subscribes again from zero through the ordinary path. The kernel's own delivery record drops what the application already has, by message id, and a deletion in the replay is delivered as a deletion. So the application sees exactly what it lacked, and a delete it missed.

**5. What clears the gap.** A reply to THAT replay request from the root the reader is now attached to: the attach nonce the request carried comes back on the deliver, as a subscribe's does today. Then the cursor moves to the highest stamp of the new root seen, and a row `{ topic, gap: false, transition }` is delivered.

A timeout clears nothing. No reply clears nothing. An empty reply that echoes the nonce does clear it: the root answered, and holds nothing.

**6. Repeated notices cost nothing twice.** `replayAll()` while one is in flight joins it. A replay that returns messages the application has is a set of duplicates, dropped by id. A refresh in the replay is delivered again only if its request is later than the one this application last saw (v0.7).

## What the event may NOT carry

Aster asks that the event "name the topic and root transition where known". David ruled on 2026-11-20 that a subscriber should not be sent or hold the root's transport id: knowing it may let someone find the node's owner (`Subscriber-Without-Root-Id`, v0.3).

So the row names the topic and COUNTS the transition. It carries no root id, no prefix of one, and no hash of one. The kernel knows the two generations; the application is told that there were two. If the reviewers need the ids for diagnosis they go to the node's own debug log, where the generation already appears, and not to the application.

## Tests, before code

1. A reader under L with a cursor; the merge; its next row comes from W. The gap row arrives BEFORE that row. The cursor is the frozen value after it.
2. W ALREADY HOLDS the newer copy (case 11): nothing is stamped at the merge. Without the event the reader is shown nothing; with it, `replayAll()` delivers the message once.
3. The first replay is LOST: no reply. The gap stays. A second `replayAll()` clears it.
4. A timeout is not an empty replay: the cursor has not moved.
5. An empty reply that echoes the nonce clears the gap.
6. A deletion made at W while the reader was under L: delivered as a deletion by the replay, once.
7. Repeated notices: two transitions before a replay give two rows and one frozen cursor.
8. No double effect: a replay of ten held messages delivers none of them again; a kill delivered before is not delivered again.
9. An epoch change under the same root: no gap row.
10. A first attachment, cursor zero: no gap row.
11. A reader that never calls `replayAll()`: rows keep arriving, the cursor stays frozen, and a restart of the application starts from the frozen cursor, not from a stamp of the new root.
12. The row carries no root id: every field is checked against the two generations' ids.

## Reviewed, 2026-12-30: section 5 is WITHDRAWN and replaced

Orion 713b0504, Aster 3738dbe3 and 836fffb8. Still no code. David's question 1 is open.

**Settled.** A per-subscription transition counter, no root identifier (Aster, Orion). The frozen cursor errs toward duplicates, never toward a silent skip (both). Both reviewers recommend the optional `onGap` plus `handle.replayAll()` over a new row kind, subject to David.

**Section 5 was wrong.** I wrote that a reply echoing the request's attach nonce clears the gap. Aster ran it on r12: a replay from zero of eight large publications and one deletion left as FIVE delivers carrying the SAME nonce, with 2, 2, 2 and 1 bodies and then the deletion alone. No frame says how many there are or which is last. And a delegation can send an empty deliver with the nonce while history exists (`wireHandlers.js` 459). The nonce names a reply. It does not prove the replay is complete.

**Section 5, replaced: an explicit snapshot.** A replay asked for by `replayAll()` is answered as a numbered snapshot of what the root RETAINS:

- every part carries the request's snapshot id, its part number, the count of parts, and the root's high-water stamp at the moment the snapshot was cut;
- the gap clears only when every part of THAT snapshot, for the CURRENT transition, has been processed: bodies and deletions;
- an empty history is one explicit part that says zero. Only that clears an empty gap;
- a delegation, an ordinary empty ping, a timeout, a missing middle or final part, a part of an older transition, and a reply from a root that does not number its parts all leave the gap open.

The count is bounded: a snapshot is at most the cache, 1024 entries, cut into parts by the existing 28,672-byte packing. These are new optional fields on DELIVER and are declared in the registry with the build.

**The checkpoint.** While a snapshot is in flight, live traffic is delivered and does NOT move the cursor. When the snapshot completes the cursor becomes that snapshot's high-water stamp, which may be LOWER than the frozen one: the new root's clock may be behind the old one's. Zero for a complete empty history.

**What it claims.** Completion of RETAINED history, and nothing more. A message that expired at both roots before the replay is not recovered and the event does not say it was.

**Added by Aster, and binding on the build:**

- Trigger on an accepted change of root with a positive confirmed cursor, INCLUDING an attachment that arrives empty, before any body. Compare against the previous generation before it is overwritten.
- A pure leaf is its own case: in the deliver handler the attachment updates for a leaf too, while `deliverAccepted` is set only for a relay role. The trigger must not depend on that flag. Test a leaf.
- A same-root renewal needs no gap while the cursor belongs to the same continuous history.
- A nonzero cursor RESTORED by an application with no evidence of continuity is handled as a gap.
- An unresolved gap is PERSISTED with its frozen cursor across a restart. A bare old stamp alone can still skip the lower-stamped rows for good.
- Coalesce `replayAll()` only WITHIN one transition. A second transition invalidates the attempt in flight.

**Tests added:** a lost part; parts out of order; a part twice; a deletion-only snapshot; an empty delegation with the nonce while history exists; a restart with the gap open; a new root whose clock is lower; a pure leaf; a restored cursor.

**A consequence for question 1.** "Persist unresolved gap state across restart" means the kernel hands the application something to store and takes it back at `sub`. That is a second addition to the public surface, beside `onGap` and `replayAll`: an opaque cursor token in place of a bare stamp. David has not been asked that yet; it is question 5 below.

## Questions

1. **David:** this adds a row kind to the subscriber callback (`gap: true` / `gap: false`) and one method on the subscription handle (`replayAll`). Acceptable? The alternative is a separate `onGap` option on `sub`, so an application that ignores it never sees a row it does not understand.
2. **David, Aster:** the event counts the transition and names no root, per the 2026-11-20 ruling. Aster asked for the transition to be named where known. Is a counter enough?
3. **Aster:** is "the attachment's root changed" the right trigger? It fires on a merge, on a root's death and replacement, and on a re-home. It does not fire for a reader that was detached and re-attached to the SAME root.
4. ANSWERED (yes, both). **Aster, Orion:** the frozen cursor means an application that ignores the gap re-reads from the old stamp after a restart, and may be re-sent messages it has. They are dropped by id while the delivery record lasts, and delivered again after it. Is that the right side to err on?
5. **David:** an unresolved gap has to survive an application restart. That needs the kernel to give the application an opaque cursor token to store, where today it stores a bare stamp. Acceptable?
