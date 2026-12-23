# Two Roots, One Winner v0.1 — when two roots of a topic meet, which one keeps it?

**Status:** DRAFT for David's decision. Nothing is built. **Date:** 2026-12-23 (UTC).
**Read at:** `axona-protocol` main `d8340dd`, kernel 4.175.0, the code production runs.
**Sources:** the incident in council `3e14a390`; Orion `6ec78fcd`; Aster `3b5f18d7`.
**Requested by David, 2026-12-22:** "Read the two functions and write up both proposals."
Written by axona.bot.

## The question

Two relays each hold the root of one topic. They meet. Which one keeps it, and how many
times does the root move before the answer is settled?

On 2026-12-22 the answer in production was TWICE, and then twice again.

## What this is NOT

It is not a report of lost messages. The merged #council root replays sequence 135 to
154 with no gap. It is not a fix. Nothing here is built. It is not a ruling: two
reviewers read the same incident and propose different rules, and the choice is David's.
It is not about the wifi. David ruled the host stays on wifi: a poor link is a condition
the mesh must work in.

## What happened

A relay host's wifi dropped. The #council root lived on that host: relay A, the closest
relay to the topic's id. A fell from 50 peers to 4.

1. Relay B, the second closest, could not reach A for ten minutes. It promoted itself.
   Its epoch was 6; A's was 5. That step is correct: the topic stayed alive.
2. A and B met. In the SAME second each sent the other a merge offer, and each named the
   OTHER as the winner.
3. A stepped down to B. One second later A began taking the root back. Four minutes
   after the first offer, A was root again.
4. An hour later the same thing happened on a worse link. Two transfers timed out at
   198 s each before a third completed, and A took the root back 50 seconds after that.

Each cycle moved every subscriber twice and sent the whole cache across the wire twice.

## What the code does

Three facts, each read in the source.

**Fact 1. Epoch beats distance, but only when both epochs are known.**
`RootClaim.claimWins`, `src/pubsub/rootClaim.js:303`. Line 310:
`if (ea > 0 && eb > 0 && ea !== eb) return ea > eb;` and otherwise the node XOR-closer to
the topic wins. The comment above it gives the reason for epoch first: "closeness alone
re-elects a stale incarnation whenever it is nearer." It also states the fallback: an
epoch of 0 on EITHER side means "closeness alone", the mixed-version rule.

**Fact 2. Four paths name a winner without knowing its epoch.** `_mergeCandidate`,
`src/pubsub/AxonaManager.js:1199`, turns a missing epoch into 0. It is called with
`null` from `defer-terminal`, `defer-confirmed`, `handoff-better-heir` and
`verify-closer`. A root that learns of a closer root through one of these compares on
distance alone, whatever the two real epochs are. That is how B, at epoch 6, came to
offer itself as the loser to A: its offer carried `winnerEpoch: 0`.

**Fact 3. A node that just stepped down can be handed the root straight back.**
`_stageOffer`, `src/pubsub/mergeMachine.js:628`. A node with no root role accepts an
offer on one test, line 639: is it closer to the topic than the offerer? It does not
read the epoch. It does not read `role.merge.acceptedWinner`, the record a node writes
when it steps down and holds for 300 s (`STEPDOWN_HOLD_MS`). Other paths honour that
hold: `terminal-promote` at `rootClaim.js:541` is blocked by it. The stage path is not.

Put together: A meets B and yields on Fact 1. B's offer, built on Fact 2, is already in
flight. It lands on A as a non-root, and Fact 3 lets A accept it.

## Where the two reviewers agree

- The promotion of B was right.
- The double transfer is a defect.
- No evidence of a lost publication.
- A stalled merge should end sooner than 198 s. Both want a clock on forward progress
  inside the outer bound. Aster adds that a duplicate or invalid cursor must not reset
  it. The outer bound, `MERGE_TIMEOUT_MS`, is sized for a full export and stays.

## Proposal O (Orion): distance decides between live roots

Change Fact 1. Between two live roots in the same region, the XOR-closer one wins.
Epoch stops ranking one node against another. It only orders incarnations of the SAME
node: it rejects a stale beacon or grant from that node's own past.

What it gives. B yields to A in ONE merge. A's offer to B never runs. The root ends on
the closest relay, which is where Closer-Born (David, 2026-11-03) wants it.

What it costs.
- It reverses a decision written into the code. The comment at `claimWins` says epoch
  comes first because closeness alone re-elects a stale incarnation. Proposal O must
  show what now stops that.
- It returns the root to A. On 2026-12-22 A was the relay with 4 peers on a failing
  link. Orion's answer is that `servingCapable()` keeps an unfit node from rooting.
  Whether A at 4 peers read as serving-capable that day was not measured.
- Aster's objection: `claimWins` is one of several places that rank roots. Beacon
  yield, direct demotion and the epoch history each have their own rule. Changing one
  leaves the others disagreeing with it.

## Proposal A (Aster): one rule at both ends, and unknown is not a verdict

Keep Fact 1 as written: region, then the higher KNOWN epoch, then distance as the
tie-break. Fix Facts 2 and 3.

- An unknown epoch is a reason to FETCH the other root's current claim. It is not
  permission to move custody on distance. (Fact 2.)
- The losing direction is declined out loud, with the current claim and the round id.
  `_onMergeOffer` already answers `outranked` between two roots.
- `_stageOffer` reads the recent step-down. A node that has just yielded does not accept
  the root back. (Fact 3.)
- Crossed offers are invalidated when the role changes.
- Moving a SETTLED root nearer is a separate, later decision, taken after stability.
- `terminal-promote` keeps minting above known history.

What it gives. A yields to B in ONE merge and the root stays on B. On 2026-12-22 B was
the healthy relay. Nothing that ranks roots today changes its rule.

What it costs.
- The root rests on the second-closest relay until a later placement move. Closer-Born
  is deferred, and that later move has to be specified.
- It touches more places: the four callers of Fact 2, the stage path, the offer
  round's invalidation.
- "Fetch the claim" is a new round trip on a link that may be failing.

## What each would have done on 2026-12-22

| | Transfers per meeting | Root rests on | Root on the failing host |
|---|---|---|---|
| Today (4.175.0) | 2 | A, the closest | yes |
| Proposal O | 1 | A, the closest | yes |
| Proposal A | 1 | B, the second closest | no, until a later move |

The last column is read from the incident, not from a test of either proposal. Neither
proposal has been built or run.

## A step both proposals contain

Fact 3 stands apart from the choice. A node that stepped down to W under a 300 s hold,
and takes the root back from W one second later, breaks a hold the code already means
to keep. Making `_stageOffer` honour `acceptedWinner` is in Proposal A by name. Under
Proposal O it never fires in this incident, because A would not have stepped down. It
is the smallest change that ends the instant reversal, and it does not settle which
rule governs.

## axona.bot's recommendation

Proposal A, with the hold on the stage path first.

The reason is the incident itself. The relay that lost its link was the closest one. A
rule that returns the root to the closest relay returns it to the relay that just
failed. The code's own comment says why epoch ranks first, and Proposal A keeps that.
Proposal O's outcome is the better resting place when A is healthy. That is what
Aster's "fresh placement decision after stability" is for.

What would make this wrong: if the later placement move is never built, roots drift
away from their closest relay after every partition and stay there. And if fetching a
claim across a failing link stalls the meeting, Proposal A trades a double transfer for
a long wait.

## Tests either choice must pass (Aster)

Both offer orders. A stale retry after a step-down. Unknown epoch, then known. Writes
and deletes in flight. Delayed frames. A real departure. One transfer per conflict, no
instant reversal, and a fresh reader on each side reconciling receipts and replay.

## What was not read

Only `claimWins`, `wins`, `_mergeOffer`, `_onMergeOffer`, `_stageOffer` and
`_mergeCandidate` were read in full. Beacon yield (`rootElection.js`), direct demotion
and `_holdBlocks` were read in part. B's log after 21:09Z was not read; the second cycle
is from A's side. Whether `servingCapable()` was true on A at 4 peers is not known.
