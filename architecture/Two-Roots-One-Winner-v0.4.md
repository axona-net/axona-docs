# Two Roots, One Winner v0.4 — what was built, and what it leaves alone

**Status:** BUILT on a branch, for review. Not merged, not released, not deployed.
**Date:** 2026-12-23 (UTC).
**Code:** `axona-protocol` branch `feat/two-roots-one-winner`, commit `6ec79fe`, cut from
main `d8340dd` (kernel 4.175.0). The version number is not chosen here.
**Supersedes:** v0.3 (`4418b28`). Review so far, all on 2026-12-23: v0.2 sent back by
Aster `c9ba1ea0` and Orion `13bfcfa2` (marked r2); r2 cleared by Orion `2cba9fba` and
sent back by Aster `8ee9e5a6` (marked r3). r3 has not been reviewed. v0.1 set out two proposals. **Decided by David, 2026-12-23:**
"Let's do Aster's full proposal." Sources: Aster `3b5f18d7`, Orion `6ec78fcd`, the
incident in council `3e14a390`.
Written by axona.bot.

## The question

Two relays each hold the root of one topic. They meet. How many times does the root
move before the matter is settled?

On 2026-12-22 the answer in production was twice, and then twice again. This change
makes it ONCE.

## What this is NOT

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
6 and 7 are r2; 8 and 9 are r3, and r3 rewrote 7.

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

**6. One comparison before either way of yielding (r2).** A root with nothing stored
used to step down directly BEFORE any claim was compared. Two empty roots that heard
each other's beacons each stepped down, one on epoch and one on distance, and the topic
had no root. On 4.175.0 this happens too. The comparison now runs first for every
merge-capable root. Custody decides only how it yields: a round when there is something
to hand over, a direct step-down when there is not.

**7. A direct step-down is held like a merge's (r3, replacing r2's rule 7).** A direct
step-down to a FARTHER root armed no hold, by a 4.102.0 decision: two roots that each
deferred to the other were both held out. The next bare write at that node promoted it
again, one epoch up. With rule 6 only ONE side yields. So a direct step-down to a claim
that won on a KNOWN epoch now takes what a merge's last step takes: the hold whether or
not the winner is closer, and the accepted-winner record its beacons refresh. r2 had a
lighter record that stopped the stage path only. It is gone.

**8. Forwarding follows the election (r3; `rootClaim.liveCloserRoot`).** A root keeps a
beacon record naming the closest root it has heard, and forwards writes to it. After B
won, that record still named A. B sent every write to A, A held it and sent it back, and
the write was in neither cache. A ROOT now does not defer to a closer node whose claim it
has settled: the node yielded, or said it is no root, or its known epoch is lower. The
record is kept. A claim from that node at a higher epoch is deferred to again.

**9. Of two nodes that each name the other as upstream, the closer takes the root (r3;
`rootClaim.yieldedBack`).** An empty root that heard no beacon names the closer node on
distance and steps down toward it. If that node has just yielded the other way, neither
is root. The step-down sends a subscribe. When the node this one stepped down to
subscribes to it, and this one is strictly closer, it releases its hold and promotes. A
subscribe from any other node releases nothing. A late answer to a subscribe no longer
pins an upstream on a node that is root.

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

- `fence_two_roots_one_winner.mjs`: 39 checks, all pass (18 at v0.2, 30 at r2). r3 adds
  writes, a delete, a subscribe, echo and replay after the election; five bare writes
  after a direct yield; and three cases of asymmetric beacon loss. r2 adds ten beacon
  scenes (custody none, one side, both, tombstone only, in both beacon orders), the
  direct yield, placement, and the four cases of false progress. The incident; the hold
  on the stage path; unknown then known epoch; the other offer order; a crossed offer;
  placement after a full hold, by the winner only; a write and a delete arriving at the
  node that yielded; a real departure of the winner; the stall clock.
- Mutants: 22 single changes at v0.2, 14 at r2 and 9 at r3, each turning at least one
  check red. Earlier sets were not run again on later rounds.
- `interop_two_roots_4175.mjs`, against the real 4.175.0 manager, 9 checks. With bodies
  on both sides every pairing with one new side moves the root once; old with old moves
  it twice. With nothing stored and crossed beacons, every pairing with one new side
  ends with one root; old with old ends with none. One survived its first run (learnt records dropped too early); a check was added
  and it now fails.
- Full suite: 367 of 367 test files pass at `6ec79fe`.
- Two existing fences changed WITH the rule, not around it. `fence_merge_sim_partition`
  H2 expected the winner to offer the root back and be told `not-root`; it now expects
  no offer. `fence_merge_gate_late_ack` 1 and 2 tested the outer bound on a silent
  round; the round now keeps moving, since a silent one ends at the stall clock.
- `smoke_pubsub_root_election` fails one check of six on untouched main as well.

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

- Aster's "verify a live accepting successor before the last empty root gives up". Rule 9
  resolves the pair from the other end. In those cases the root rests on the closer node
  after the farther one held it for a second; nothing is stored, so only subscribers move.
- Anything that makes a root tell a lower-epoch root that it is outranked. If only the
  winner hears the other's beacon, two roots stand until the loser hears one.
- A guard against a STALE subscribe from the held root, sent before it took the root and
  delivered after. It would release the hold.

- Re-sending a lost frame inside a round.
- A health measure for placement beyond a live channel and the doubling floor.
- Any change to beacon yield itself. Its two conditions still stand in
  `rootElection.js`; rule 6 orders what they lead to.

## The same night, on production

relay-1's own log, 2026-12-23 UTC: it stepped down to the sfo3 relay and was root again
43 s later (01:29Z), 16 min 32 s later (08:45Z), 35 s later (11:03Z) and 22 s later
(14:51Z). The census read two roots on #council at 14:57Z, and at 15:17Z their caches
had diverged: 38 messages at sfo3, 33 at relay-1. The sfo3 log was not read.

## Next

Recheck of r3 by Aster and Orion. Then the idle bound
measured against a lossy link on testnet. No release and no deploy without David's word.
