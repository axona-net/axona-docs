# Republish extends the hold — v0.5: the merge

**Status:** a reading, for review, BEFORE any merge code. Stages 1 to 3 and the reviewers' fixes are on axona-protocol `feat/republish-refresh-r4` at `a697fef`. Nothing is merged or released. The switch `REPUBLISH_REFRESH` is off. Line numbers are that commit.

**How this was made:** every site in `src/pubsub/mergeMachine.js` was traced by a read-only pass, and I then read the citations this note rests on myself (manifest and hash, the pins before a frame's ingest, the frame's ingest call, the retained count, the gate forward and the silent-flight abort). Sites marked *(traced, not re-read)* are from the pass alone.

## Does a merge of two roots carry a refresh across?

No. And one thing on the branch today is worse than not carrying it.

Two roots of one topic can now hold DIFFERENT publications under one `msgId`. The agreed rule is: for an id both hold, the copy with the later verified publisher time wins, after the generation, deletion and expiry rules; a tie keeps the winner's; one envelope under two roots' stamps is one publication. Call the loser L and the winner W.

## Three things each stop L's later copy reaching W

1. **The guard I widened in r4.** `_replaceBlocked` (`wireHandlers.js` 715) is true whenever the role has a reserve, a pin on the id, or an open pull. W sets the reserve and pins its whole baseline on the header (`mergeMachine.js` 936 to 938), pins every id of a frame BEFORE ingesting it (1000), and the round is itself an open pull. So for a merge frame the guard is true three times over, and `_ingestStamped` answers `held`.
2. **The root-stamp test.** `_ingestStamped` also requires `m.publishTs > heldE.publishTs` (`wireHandlers.js` 1169). In a merge that compares L's clock with W's. v0.4 said the publisher's signed time is the test below the root; the code I wrote kept a root-stamp test beside it. The same comparison sits in `_refreshedCopy` (755) and `_bodyCovers` (728).
3. **The count.** At the terminal frame W counts a manifest id as retained if `role.cacheIds.has(id)` (`mergeMachine.js` 1061; the staged verdict at 1095 to 1101 uses the same test). W holds the id, at the older publication. The round acks `full`, L steps down, and the refresh is gone from the root.

## A refresh during a round aborts the round

This is on r4 now and does not wait for the merge work.

A publish that reaches a gated L is forwarded to W with its payload spread, so `refresh: true` travels (`mergeMachine.js` 342). If W holds the id, `_replaceBlocked` is true and `_ingestPublish` returns `{ ok: false, reason: 'refresh-merge-round' }`. The PUB handler acks only `ingest.ok` (`wireHandlers.js` 678), so W says nothing. L's flight for a merge-forwarded write reads four seconds of silence as the winner being gone: `_flightSweep` calls `_mergeFlightSilent` (`writeFlight.js` 241), which is `_mergeAbort(role, 'winner-no-ack')` (`mergeMachine.js` 397 to 401).

One refresh of an id both roots hold ends the round. An author refreshing on a timer could keep two roots standing. I wrote "refused, unacknowledged, the writer's flight brings it back" in v0.3 without reading what a silent merge flight does.

## What does not need to change

- **The manifest and its hash.** A manifest lists ids (`mergeMachine.js` 787) and its hash is over the ids (515 to 517). A replacement keeps the id, so both sides still compute the same hash, and a 4.177.0 peer computes it too. Each frame already carries the whole envelope and L's stamp for every body, so W has L's signed time at ingest. Adding a stamp to the hashed string would make every mixed-version round ack `short`. Leave it.
- **The export, the cursor and the admission count.** L holds one entry per id, so its snapshot and cursor stay unique. A both-held id costs zero entries, which is right for a swap. *(traced, not re-read)*

## The question the fixes depend on

When W takes L's later copy, WHICH ROOT STAMP does the entry carry?

- **L's stamp, as received.** Then every holder below W that has W's older copy at a higher W stamp refuses it, because three guards demand a higher root stamp. The refresh reaches W's own application and no relay under it.
- **W's next stamp and next `seq`,** as a root does for a refresh it ingests itself. Then it flows down as any refresh does. But a staged W "stamps nothing until it completes" (`mergeMachine.js` 775), so in a staged round the re-stamp has to wait for completion.
- **Drop the root-stamp test** from the three guards and decide by signed time alone.

My reading: the third, with the second where a stamp must move. The root stamp was never the right test for "newer" once two roots exist, v0.4 said so, and the guards did not follow. A copy is newer when its verified signed time is later. Nothing else is asked.

What the stamp IS still needed for: a subscriber replays with `since`, a root stamp from the root it last heard. A reader of L that re-attaches to W with `since` at L's high water is not sent a W entry stamped below it (`wireHandlers.js` 1672). So a refresh W holds at a low stamp is missed by that reader. That is the case for W re-stamping what it takes at completion. *(the replay floor is traced, not re-read; how L's subscribers move to W was not traced)*

## Site by site

| Where | Side | Today, both hold the id | With different publications | Change |
|---|---|---|---|---|
| `_ingestStamped`, from the frame ingest (`mergeMachine.js` 1008) | W | `held` | L's later copy refused twice (guard, stamp) | for a merge frame: decide by `v.signed` and the later signed time alone; the tombstone verdict still runs after |
| pins before ingest (1000) | W | pins by id | makes the guard true | none; pins are by id and survive a swap |
| retained count (1061) and staged verdict (1095 to 1101) | W | id held counts | counts W's OLDER copy as retained | count an id whose L copy was later only if W's held signed time is at least L's |
| frame room (982) | W | held id reserves nothing | a swap changes bytes by the envelope's field difference | add the positive byte difference; entries stay 0 |
| `inserted` into `p.added` (`wireHandlers.js` 1201) | W | held id not inserted | a replaced id lands in `added`; a later frame aborts `over-admitted` | do not add a replacement to `inserted` |
| export pinned, `completing`, record open until MERGE_CLOSED (1229 to 1277) | L | — | W's later copy, replayed to L after it demotes, is refused while any holds | let a verified later publication replace a pinned EXPORT entry after the flip |
| custody after an unclosed completion (259) | L | export ids into custody | custody blocks every refresh of those ids until their own 24 h | custody guards against cap eviction; take it out of `_replaceBlocked` |
| reserve draw in `_ingestPublish` (834 to 853) | W | not reached for a refresh | would charge an entry for a swap | skip the decrement when replacing |
| gate forward and silent flight (342, 397) | L, W | — | a refresh aborts the round | ack the refused refresh as settled for the round, or let W take it |
| deletions (1084, 1121), latest-only cover (1057), `hw`/`lw` (540) | both | existing rules | compare one root's stamp with the other's, as before this work | none here; named below |

Latest-only (metric) topics need one guard of their own: `_cachePush` declines a body no newer than the newest held, and `_cacheDrop` runs before it. With the stamp test gone a metric role could drop its copy and cache nothing. Push first, or do not replace on a latest-only role.

## Comparisons across two roots' clocks that were already there

Not introduced by this work, and not fixed by it: a proof-less kill decided by L's kill stamp against W's body stamp; the latest-only cover; `hw` and `lw` between a child and its root; expiry on the stamp of whichever root stamped the kept copy. With an author-signed kill the decision is on the author's clock. I list them because the rule "after deletion and expiry" inherits them.

## What I got wrong, in one place

- v0.4 said the signed time decides below the root. The guards kept a root-stamp test too. Three sites.
- r4's guard, widened at Aster's request to every round state, is right for a root's own ingest and wrong for the round's own frames. The round must be able to replace what it pins.
- v0.3's "refused, unacknowledged" ends a merge round.

## Tests, before code

Fail today, should pass:

1. L holds X signed at 200, W holds X signed at 100, W's root stamp the higher: after a full round W holds 200.
2. The same with W's root stamp the lower.
3. Case 1, and the cut moves during the frame: the ack is `short` and L keeps the root.
4. Case 1 with a second frame: no `over-admitted`; `added` does not hold X.
5. Case 1, then the round aborts: W's ids equal its baseline; say which copy of X it holds.
6. Case 1: a relay under W holding 100 ends with 200 cached and passed down.
7. Case 1: a reader of W that had 100 gets one more delivery.
8. W holds 200, L holds 100: after L demotes it holds 200 and passes it to a subscriber seated on it, whichever of MERGE_CLOSED and W's replay arrives first.
9. Completion never closed: a refresh of a custody id an hour later is cached and passed down at L.
10. A refresh of a both-held id published at L during an unstaged round: the round is not aborted, and afterwards the root holds the refresh.
11. A reader of L with `since` at L's high water re-attaches to W, which holds a later publication of X stamped below it: the reader receives it once.
12. Latest-only topic, L's copy later-signed at the lower stamp: W never ends with nothing.
13. A tombstone at W signed after both copies: X stays deleted, the round acks `full`.

Pass today, keep:

14. One envelope, two root stamps: W keeps its copy, nothing is passed down, no reader of either root is delivered twice, retained counts it once.
15. W newer, L older: W keeps its copy, the round acks `full`.
16. The manifest hash of a round with a both-held id equals what a 4.177.0 peer computes.

## Order

1. The round-abort defect (test 10), because it is live on r4.
2. The root-stamp test out of the three guards, with stages 1 to 3's fences re-read against it.
3. The frame ingest, the retained count, room and `added` (tests 1 to 5).
4. L's side after the flip, custody (tests 8, 9).
5. The stamp W gives what it takes, and the reader's `since` (tests 6, 7, 11), after the council answers the question above.
