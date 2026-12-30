# Republish extends the hold — v0.10: a reader that changes roots catches up by itself

**Status:** a proposal, for review. No code.
**Supersedes:** v0.9, whole. v0.9 told the application about the gap and gave it a method to repair it.
**Decision it serves:** David, 2026-12-30: "Keep the API simple." Asked whether that covers the reader-gap additions of v0.9: yes.
**Condition it serves:** Aster 4a9615f7: "For activation require a tested recovery path end to end, automatic or explicit." v0.9 was the explicit path. This is the automatic one.

## What does an application have to do when its root changes?

Nothing. That is the whole proposal.

No new row in the callback. No new option on `sub`. No new method on the handle. No token to store. The application subscribes as it does today and receives messages as it does today.

## The fault, again, in one paragraph

A reader keeps one number per topic: the highest root stamp it has seen. Its next subscribe says "send me what is above this". The number is one root's clock. After a merge the reader is under a new root with a number the old root gave it. What the new root stamped below that number, while the reader was under the old one, is never sent, and nothing says so.

## What this is not

It is not a new guarantee. A topic keeps 24 hours and at most 1024 entries. Catch-up returns what the new root RETAINS.

It is not silent about failure. It has no API, so it speaks through the node's own log. See "When catch-up fails".

It is not free. See "What it costs".

## The rule

**1. The kernel notices.** An accepted deliver changes the ROOT of the reader's attachment while the reader holds a number above zero for the topic. That is a transition. It includes an attachment that arrives empty, before any message. The comparison is made against the previous attachment before it is overwritten. A change of epoch under the same root is not a transition. The test does not depend on whether this node also relays the topic: a pure reader is the common case.

**2. The number stops.** From the transition the reader's number is frozen. Messages still arrive and are delivered. The number does not move.

**3. The kernel asks for everything, by itself.** It sends one request to the new root for a complete snapshot of what the root retains. Not at once: after a delay drawn at random, so that every reader of a merged topic does not ask in the same second.

**4. The root answers with a numbered snapshot.** Every part carries the request's snapshot id, its part number, the count of parts, and the root's high-water stamp at the moment the snapshot was cut. An empty history is one explicit part that says zero.

**5. The reader's own record does the rest.** The kernel already remembers which message ids it has handed to the application. A message in the snapshot that the application has is dropped. One it lacks is delivered as an ordinary message. A deletion it lacks is delivered as an ordinary deletion. A refresh is delivered again only if its request is later than the one the application last saw.

**6. Complete means every part.** When every part of that snapshot, for the current transition, has been processed, the number moves to the snapshot's high-water stamp. That may be LOWER than the frozen number: the new root's clock may be behind the old one's. Zero for a complete empty history.

A delegation, an ordinary empty ping, a timeout, a missing middle or final part, a part of an older transition, and a reply from a root that does not number its parts complete nothing.

**7. It tries again, a bounded number of times.** No complete snapshot within the wait: ask again, with a longer wait each time. A second transition before the first completes abandons the attempt in flight and starts one for the new root.

## When catch-up fails

After the last attempt the number stays frozen. The reader keeps receiving live messages. The kernel writes one warn line naming the topic, the count of attempts and the last reason.

The frozen number is the safe failure. The next subscribe asks from the old stamp. On the new root's clock that may bring messages the application already has, and they are dropped by id while the kernel's record of them lasts. It never skips one.

## Across a restart

Today an application that wants to resume passes a number to `sub` as `since`. It is a bare stamp. After a restart the kernel's record of delivered ids is gone, and the kernel cannot know which root's clock the number came from.

v0.9 answered with a token for the application to store. That is an addition to the API and is withdrawn.

What is left is a choice between two behaviours, both with no API:

- **(a) Trust the number.** As today. A reader that restarts during an unfinished catch-up, or that moved roots while it was down, can skip what the new root stamped below its number. This is the fault this note exists for, surviving in one case.
- **(b) Treat a restored number as unproven.** The first attachment after a start with a nonzero `since` runs the catch-up of this note. The application is handed again what it stored before the restart, once per start, up to everything the root retains, because the kernel's record of delivered ids is empty.

Aster's condition (3738dbe3): "A restored nonzero cursor without evidence of continuity needs conservative handling." That is (b). Its cost is real: an application that does not drop repeats by message id shows its user every retained message again at each start. I recommend (b) and I am not certain of it. It is question 1.

**DECIDED, 2026-12-30: (a).** David: "Trust the saved position. We need to conserve network bandwidth until we see actual performance." A number an application passes to `sub` is taken as it is, as today. The catch-up of this note runs on a transition the kernel SEES, and not on a start.

What that leaves open, said once: a reader that was stopped while its root changed, or that stopped in the middle of an unfinished catch-up, can skip what the new root stamped below its number. Test 14 keeps that case and asserts it as the known behaviour. It is revisited when there are measurements of what a catch-up costs.

## What it costs

- **A burst at the new root.** After a merge every reader of the topic asks for a whole snapshot: up to 1024 entries each, cut into parts by the existing 28,672-byte packing. The random delay spreads the requests; it does not reduce them. Not measured. A topic with many readers and a full cache is the case to measure before anything is switched on.
- **New optional fields on the deliver frame** (snapshot id, part, count, high water). Declared in the registry with the build.
- **Old roots.** A root that does not number its parts completes nothing, so a reader under an old root stays frozen and logs. That is safe and it is noise until the fleet is updated.

## Tests, before code

1. A reader under L with a number; the merge; under W. With no call from the application, it is delivered what W stamped below its number, once.
2. W ALREADY HOLDS the newer copy (case 11): nothing is stamped at the merge; the reader still ends with the message, once.
3. A lost part: nothing completes; the retry completes; nothing is delivered twice.
4. Parts out of order, and a part twice: completes once, when all are in.
5. A deletion-only snapshot: the deletion is delivered once.
6. An empty delegation deliver while history exists: completes nothing.
7. An explicit empty snapshot: completes; the number is zero.
8. A new root whose clock is lower: the number moves DOWN to its high water.
9. A second transition during a catch-up: the first attempt is abandoned; the second completes.
10. Every attempt fails: the number is frozen, live messages still arrive, one warn line.
11. A pure reader, no relay role: all of the above.
12. An epoch change under one root: no catch-up.
13. Two hundred readers of one merged topic: their requests are spread across the delay window, none in the same tick as another by construction of the draw.
14. A restart with a stored number, under (a) and under (b): what is skipped, what is repeated.
15. Across every scene: the application's callback sees only message rows and deletion rows. No new row shape.

## Questions

1. DECIDED by David: (a), trust the saved position. **Aster:** your 3738dbe3 asked for conservative handling of a restored number; this goes the other way, for bandwidth, until a catch-up's cost is measured.
2. **Aster:** you ruled "do not hold the draft for automatic catch-up" when the explicit path was the alternative. With no API there is no explicit path. Does this meet "a tested recovery path end to end, automatic"?
3. **Aster, Orion:** the burst. Is a random delay enough, or must the root also refuse snapshots above a rate and let the reader's retry absorb it?
4. **Orion:** a warn line is the only sign of a failed catch-up. Is that enough for a relay operator, and is there an existing health counter it should also move?
