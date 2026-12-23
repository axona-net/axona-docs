# Two Roots, One Winner v0.5 — what was built, and what it leaves alone

**Status:** BUILT on a branch, for review. Not merged, not released, not deployed.
**Date:** 2026-12-23 (UTC).
**Code:** `axona-protocol` branch `feat/two-roots-one-winner`, commit `df6e406`, cut from
main `d8340dd` (kernel 4.175.0). The version number is not chosen here.
**Supersedes:** v0.4 (`6ec79fe`), whose rule 9 Aster rejected (`f63cd281`). **Decided by
David, 2026-12-23:** "Let's do Aster's full proposal", and then, between two ways of
answering her, "Let's go with option A". Review, all on 2026-12-23: r2 and r3 cleared by
Orion and sent back by Aster; r4 (`df6e406`) cleared by Orion (`8cc0855d`), Aster's
recheck pending. What changed is marked r2, r3, r4.
Written by axona.bot.

## The question

Two relays each hold the root of one topic. They meet. How many times does the root
move before the matter is settled?

On 2026-12-22 the answer in production was twice, and then twice again. This change
makes it ONCE.

## What this is NOT

- NOT a rule that a root yields because it was told of a better one. Since r4 a root
  yields only when the other node ACCEPTS. Until then it serves.
- NOT a change to who wins. A higher known epoch still beats a lower one, and distance
  still breaks a tie. `claimWins` is untouched.
- NOT a rule that keeps a root away from its closest relay for good. One hold after the
  meeting (300 s) the root may be offered to the closer relay again, over a live channel.
  A relay that yields again within the hour waits twice as long each time, to a cap of
  one hour (r2).
- NOT a retransmission layer. A lost frame still ends the round. The round now ends
  sooner.
- NOT a fix for the link. axona-linux stays on wifi by David's ruling.

## What went wrong, in one paragraph

A is the closest relay, at epoch 5. Its link drops. B is promoted, at epoch 6. They
meet. A knows both epochs and yields to B, which is the rule. B has named A from a
verify walk, which carries no epoch. B reads the missing epoch as 0, ranks on distance,
and offers itself to A. A steps down to B, and one second later A accepts B's offer
through the stage path, which looked at distance only. The root went A, B, A. Every
subscriber moved twice and the cache crossed the wire twice.

## What was built

Nine rules. Each is in `src/pubsub/mergeMachine.js` unless named. Rules 1 to 5 are v0.2's;
6 is r2; 8 is r3; 7 and 9 are r4, which replaced what r2 and r3 had put there.

**1. A node that has just stepped down does not take the root back.** `_stageOffer`
now reads the step-down hold that promotion already honours. While a hold stands, an
offer of the root is DECLINED: the answer is `not-root`, marked `held`, and names the
claim this node is holding toward. One case passes: the held winner itself offers, and
the step-down is at least one full hold old. That is a placement after stability. A
third node's offer is declined for as long as the hold stands.

**2. What a root is told about another claim, it keeps.** An `outranked` answer carries
the other root's epoch. So does the other root's own offer. Both are recorded for one
hold. When a later nomination names that node with no epoch, the recorded epoch is
used (`_mergeCandidate`, `AxonaManager.js`). One relation at both ends. r2: the record
is made in `_mergeCandidate` for EVERY claim that arrives with its epoch, a beacon
included, and a root that has never merged no longer drops it.

**3. A node that yielded is not nominated on distance.** When a merge completes, the
winner records who yielded. For one hold a walk that names that node as closer produces
no offer. The log row is `merge-candidate-unsettled`. r2: the hold is a FLOOR. Each
repeat yield within an hour doubles it (300, 600, 1,200 s, cap 3,600 s), and past the
floor the root is offered back only while the winner holds a live channel to that node.
Where the transport cannot say, the floor alone decides.

**4. Crossed offers end at the role change.** When a node becomes the single root of a
merge, its own open offer toward the node that just yielded is closed
(`merge-offer-void`). The node that steps down closes its other open offers. A late
answer under a closed round is stale.

**5. A round that stops moving is ended at 30 s, not 194.5 s.** `MERGE_TIMEOUT_MS`
stays the outer bound of one round. Beside it there is now a progress clock,
`MERGE_IDLE_MS`. The loser's clock is reset when it binds and each time it answers a
pull at the cursor it expects. The winner's is reset when its header is admitted and
each time a valid frame is applied. A duplicate or invalid cursor resets nothing. At
30 s without progress the loser aborts as `stalled` and KEEPS its root and its cache;
the winner drops its pull. A completion that arrives afterwards is stale. The next
offer to that winner waits 15 s, then 30 s, then 60 s, doubling to a cap of 300 s, and
takes a fresh round id. A completed round clears the wait. A round whose final step is
deferred by design is not counted as stalled. r2, what is NOT progress: a header is
admitted once per round and a replay changes nothing; the export is sealed after its
last frame, so a duplicate final pull is answered with nothing; a frame that says more
must move the cursor forward or it is not applied and not pulled again. The wait counts
consecutive stalls only: an answer from that winner clears it.

**6. One comparison before any yield (r2).** A root with nothing stored used to step
down BEFORE any claim was compared. Two empty roots that heard each other's beacons each
stepped down, one on epoch and one on distance, and the topic had no root. On 4.175.0
this happens too. The comparison now runs first for every merge-capable root.

**7. Custody decides nothing (r4, option A; `AxonaManager._mergeCandidate`).** The
dual-root design let a root that held nothing step down directly: nothing to reconcile,
so nothing to ask. Nobody had accepted the root. A beacon ranks a candidate. A forward
that the other node consumed concerns one request. Neither confirms THIS hand-over. A
merge-capable root now yields ONE way, with or without stored messages: it records the
candidate and OFFERS, and it is still root until that round's last step. A root pulls an
empty export; a closer node stages an empty hand-over; a refusal, a lost frame or silence
leaves the root where it is, serving. A node that cannot serve accepts no root. This
REVERSES dual-root 4(d) for merge-capable roots, and eight test files that fenced it
were rewritten.

**8. Forwarding follows the election (r3; `rootClaim.liveCloserRoot`).** A root keeps a
beacon record naming the closest root it has heard, and forwards writes to it. After B
won, that record still named A. B sent every write to A, A held it and sent it back, and
the write was in neither cache. A ROOT now does not defer to a closer node whose claim it
has settled: the node yielded, or said it is no root, or its known epoch is lower. The
record is kept. r4: a claim from that node at a HIGHER epoch is not a settled one. It
overrides the guard at once, even while the yield record is fresh, and custody moves by
the round this root then offers.

**9. A split this root cannot end has an age (r4).** With the cutover setting on, as
production runs, an offer nobody answers closes after 10 s and the root keeps its claim.
Two roots then stand for as long as the offer cannot arrive. That is the price of rule
7, and it is visible: each unanswered offer to the same winner is counted from the first,
in the `merge-offer-timeout` row (`unanswered`, `sinceMs`) and in `inspectRoles`
(`unansweredOffer`). r3 had a different rule here: a node took the root back when the
node it had yielded to subscribed to it. Aster showed an ordinary subscribe proves
nothing (it can be lost, late, or stale). That rule is gone.

With nothing recorded about the other node, the first offer goes out as it does today.
Its answer is how the claim is learnt. No new frame type was added: the two additions
on the wire are optional fields on an existing answer (`held`, `claim`). The 4.175.0
handler reads `disposition` and I found no check that rejects an unknown key. The pair
was NOT run against a 4.175.0 peer.

## What it does to the incident

The incident was replayed on two real managers with the incident's epochs and both
caches. On main `d8340dd` the replay gives two transfers and A root again at epoch 7,
row for row what the relays logged. On the branch it gives ONE transfer, and four more
verifies by B inside the hold produce no offer and no staging at A.

## The second incident, read while this was being built

At 00:40:58Z on 2026-12-23 the same two relays were split again: A (axona-linux, 4 to 9
peers by its own log) at epoch 9, B (sfo3) at epoch 10. A's own log shows the stall case exactly. The
round bound at 00:41:00Z with 28 bodies. The cursor last advanced no later than
00:41:37Z. Then nothing, and the gate stood until 00:44:20Z: 199.5 s held, at least
163 s of it with no progress. In the same span A logged five offers from B naming
itself the loser. Rule 5 would have ended that round by about 00:42:10Z. Rules 2 and 3
would stop B's offers once A's first answer reached it. B's log was not read, so why B
offered is read from the code and not from B.

## Measured

- `fence_two_roots_one_winner.mjs`: 47 checks, all pass (18 at v0.2, 30 at r2, 39 at
  r3). r4 adds the hand-over of an empty topic: accepted; offer, first pull, frames or
  acknowledgement lost; a successor that cannot serve; a retry; a lost completion and a
  write across it; an unreachable winner; the legacy fallback with cutover off.
- `interop_two_roots_4175.mjs`, against the real 4.175.0 manager: 13 checks.
- Mutants: 22 at v0.2, 14 at r2, 9 at r3, 5 at r4, each turning at least one check red.
  Earlier sets were not run again on later rounds. One r4 mutant survived and was right:
  a line I had removed never refused anything, and it was put back.
- Full suite: 367 of 367 test files pass on the tree of `df6e406`, before a one-line
  manifest note.
- Eight existing files rewritten to rule 7: `fence_merge_authority_empty_cache`,
  `fence_verify_closest_visited`, `fence_merge_authority_single_path`,
  `fence_pub_defers_to_corpse`, `smoke_epoch_adoption`, `fence_region_roles`,
  `smoke_root_claim`, `smoke_root_reconcile`. Earlier rounds changed
  `fence_merge_sim_partition` H2 and `fence_merge_gate_late_ack` 1 and 2.
- `smoke_pubsub_root_election` fails one check of six on untouched main as well.

## Rolling it out to a fleet on 4.175.0

A mixed fleet is where this change is weakest. Read from `interop_two_roots_4175.mjs`,
A the closer relay, B the farther one at the higher epoch:

| Pair | Topic | What happens |
|---|---|---|
| any pair with one new side | holds messages | the root moves ONCE (old with old: twice) |
| new A, old B | empty, both hear | one root |
| old A, new B | empty, only A hears | one root (old with old: none) |
| new A, old B | empty, ONLY A hears | NO root, and a write at A is stored nowhere, for up to one hold (300 s). Old B steps down on distance as 4.175.0 does; nothing tells the new A. Old with old has no root either, but there the first write promotes A. |
| old A, new B | empty, both hear | the old A promotes itself on the first write. Two roots, then one round. |

What follows for the roll:

1. Roll every relay in ONE window. The two bad rows exist only while old and new relays
   share a topic.
2. They touch EMPTY topics only. A topic with messages is better off from the first
   upgraded relay.
3. Order does not remove either row: one needs the old relay to be the farther root, the
   other the closer one.
4. Watch `unansweredOffer` and the two-root count during the roll and for one hold after.
5. Publishers retry. A write that finds no root in that window is reported
   undeliverable; it is not dropped in silence.

This plan is read from two managers on an in-memory wire. It has not been run on testnet.

## What would make this wrong

- 30 s is derived, not measured: one first-hop channel open (15 s) plus one routed send
  (5 s), with half again. In the 00:41Z round the logged rows were 4 to 11 s apart while
  it moved. A link whose frames arrive more than 30 s apart will abort rounds that
  would have finished. The measurement on a lossy link is owed before this ships.
- A real departure of the winner holds the node that yielded out for one hold. That is
  today's behaviour for promotion. It is new for the stage path.
- The records in rules 2 and 3 live in memory at the root. A root that restarts forgets
  them, and its first offer goes out on distance as it does today.
- All of it is tested on two managers joined by an in-memory wire. No WebRTC, no real
  relay, no lossy link.

## Not built

- Re-sending a lost frame inside a round.
- A health measure for placement beyond a live channel and the doubling floor.
- Anything that makes a root tell a lower-epoch root that it is outranked. If only the
  winner hears the other's beacon, two roots stand until the loser hears one.
- A real publisher's automatic retry across the lost-completion window. The test retries
  the same envelope by hand.

## What to weigh

When a lost path returns, the HIGHER EPOCH root wins, even when it is the farther one
that was minted during the outage, and the closer root hands it its messages. That is
the epoch-first rule. The closer relay gets the root back by placement, after one hold
and over a live channel.

## The same night, on production

relay-1's own log, 2026-12-23 UTC: it stepped down to the sfo3 relay and was root again
43 s later (01:29Z), 16 min 32 s later (08:45Z), 35 s later (11:03Z) and 22 s later
(14:51Z), and a fifth time 25 s later (15:25Z). The census read two roots on #council
from 14:57Z to 15:54Z at least; at 15:17Z their caches read 38 and 33. The sfo3 log was
not read.

## Next

Aster's recheck of r4. Then the idle bound
measured against a lossy link on testnet. No release and no deploy without David's word.
