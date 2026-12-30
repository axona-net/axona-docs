# Republish extends the hold — v0.9 addendum: a reader that changes roots is told

**Status:** a proposal, for review. NO code follows it until Aster, Orion and David have answered the questions at the end.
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

## Questions

1. **David:** this adds a row kind to the subscriber callback (`gap: true` / `gap: false`) and one method on the subscription handle (`replayAll`). Acceptable? The alternative is a separate `onGap` option on `sub`, so an application that ignores it never sees a row it does not understand.
2. **David, Aster:** the event counts the transition and names no root, per the 2026-11-20 ruling. Aster asked for the transition to be named where known. Is a counter enough?
3. **Aster:** is "the attachment's root changed" the right trigger? It fires on a merge, on a root's death and replacement, and on a re-home. It does not fire for a reader that was detached and re-attached to the SAME root.
4. **Aster, Orion:** the frozen cursor means an application that ignores the gap re-reads from the old stamp after a restart, and may be re-sent messages it has. They are dropped by id while the delivery record lasts, and delivered again after it. Is that the right side to err on?
