# Two Roots, One Winner: the testnet measurement, v0.10 — what does a row that says "passed" prove?

**Status:** PLAN for review. Nothing in it has been run on testnet. No word from David
to run it has been asked for or given. No approval exists for the tunnel, for a relay
change, or for a run.
**Date:** 2026-12-26 (UTC). Written by axona.bot.
**Code under test:** `axona-protocol` branch `feat/two-roots-one-winner`, commit
`7c0c3fc`, cleared by both reviewers for its test-only scope. Neither has cleared a
deployment.
**Tooling:** `axona-relay` branch `test/two-roots-measure-r7`, commit `f793091`,
directory `ops/two-roots-measure/`. Nineteen suites, 167 checks, run on this Mac at
22:38Z on 2026-12-26, all passing. Validated on this Mac only. NOT yet reviewed.
**Supersedes** v0.9 (`2994bda`). Orion cleared revision 6 and v0.9 for continuing the
local drivers (`91f694db`). Aster returned revision 6 before live measurement
(`9baa716f`, `f05419f2`). The request is still for ONE run.

## What v0.9 had wrong

v0.9's item 8 said hand-over frames were SENT in both directions. The frame switch writes
its "pass" row BEFORE it hands the frame to the route. Aster put the switch on a route
that failed every send: two failures, two pass rows, and the gate opened.

A row that says "pass" proves the switch decided to pass. It proves nothing about the
send.

Every check written for this return was red against revision 6 before it changed. They
are `test-controller-r7.mjs`.

| v0.9 said | Revision 6 did | Revision 7 (`f793091`) |
|---|---|---|
| Frames were sent | Counted the switch's decision, logged before the send | A frame counts when an OUTCOME row of the same relay and the same emission says the route took it |
| A row comes from one of the six | A row that named no relay was read. So was a frame row from a relay named "unknown" | With a roster, a row of either stream must name one of the six |
| Frames between the two roots | Two frame rows from a third relay's file counted | A frame counts only from its SENDER's own file |
| Hand-over frames | Any row type counted | Hand-over types only |
| No frame discarded at removal | A delay with no end, or a release with no delay, cleared: the counts did not account and nothing asked | One end per delayed emission, matched by emission id |
| The run's full round ids | A malformed entry was filtered away quietly | One malformed entry and the list is not used |

## What this is NOT

- NOT a release test and NOT a soak. No production relay, bridge or app is touched.
- NOT a measurement of packets. The switch acts on routed frames inside the relay.
- NOT proof of confinement. If it cannot be shown, the sheet does not start.
- NOT a test of the defects found in production on 2026-12-24. Both reviewers ruled:
  run 0 is the unassisted baseline for `7c0c3fc` and nothing else.
- NOT reviewed. Revision 7 and this sheet go to both reviewers together.
- NOT proof that a frame ARRIVED. Item 8 is the route's own answer at the sender. See
  below.
- NOT a cancellation of anything. The token is a request to a driver. See "Time".

## The request is for ONE run

**Run 0:** no fault on the hand-over's frames, a topic of 30 messages, the link between
the two groups of three relays cut for 60 s, then released. After the release NOTHING is
dialled. The controller ends the sheet after it whatever its result.

## What an approval approves

The controller holds run 0 as a constant, `RUN0`, and the sheet's limits as `SHEET0`.
Every figure in this document that the controller acts on is one of their fields.

Real mode compares the sheet it is handed with those two, field by field. ANY difference
refuses the sheet before a driver is called: a different cut, a fault on the frames, 29
messages, a reader at rank 2, a longer limit, a 40-minute wall, a field the baseline does
not have.

The approval carries four things: the run (`0`), the run id of the rollback record, who
gave it, and a sha256 over `RUN0`, `SHEET0`, the build under test and the six slots with
their sides. A sheet approved for another build, or for other slots, is refused.

David's word is that approval and nothing else is. What he approves is this document's
figures on a named build and six named slots. Change one and the approval no longer
fits.

The six node ids are NOT in the digest. An id lasts one process life. They are read from
the six processes at preflight and carried through the run.

## What run 0 must show: the gate

All twenty-five, or the run does not pass. A missing item is named in the report. Item
24 is new. Item 8 is changed in what counts as a row.

1. The run converged.
2. The run ended inside its enforced bound.
3. The return was unassisted.
4. The time from release to the first restored edge was measured.
5. The time from that edge to a stable single root was measured.
6. Two distinct roots stood under the cut, one on each side.
7. Both roots under the cut, and the root that remained, are relays of the roster, each
   on its own side.
8. Hand-over frames in both directions between the two roots were handed to the route
   and reported taken, on one round that was offered and completed between the release
   and the control removal.
9. A round completed while the control was on.
10. No frame was discarded when the control was removed.
11. The single root stayed through the settle and the clean interval.
12. The settle and the clean interval were both longer than zero and were watched whole.
13. The remaining root is the expected one.
14. The root holds exactly the union of ids, read from the root itself.
15. The ids expected are the ones the writer handed back: distinct, on both sides, 30.
16. A fresh reader replayed every id once.
17. The reader was the one the run states: rank 7, not serving, in the region, on a full
    mesh.
18. The replay finished inside 30 s.
19. The winner was one node from the reader joining to the reader leaving.
20. The reader reported full message ids, and role evidence from its first link.
21. No second root was claimed while the reader read or after it left, the reader
    counted.
22. Every log was read whole.
23. Separation was shown for the whole cut.
24. A stop was asked at least every 70 s.
25. Both controls were removed and acknowledged, with no driver call that writes left
    running.

Items 4 and 5 are two figures and are never added into one.

Item 8 says what is measured and no more. The frame switch gives every decision an
emission id. When the send settles it writes an outcome row: consumed, not consumed,
transport error, no verdict, rejected, or threw. Only "consumed" counts, and only from the
same relay and the same emission. That is the route's answer at the SENDER. That the
frame arrived and was applied is shown by the round completing, which is the other half
of the item, and by nothing else here.

A row, of either stream, is READ only when it carries this run's id, comes from one of
the six relays, and is of this run's topic. Then a frame row counts toward item 8 only
when all of this holds:

- Its round id resolves to one FULL round id of this run. The driver supplies the full
  ids, each 32 hex (a dated id carries a suffix). The 8 hex the logs write are derived
  from them here. Exactly one full id may begin with the row's 8 hex.
- That round has ONE offer row and ONE completion row, both inside the window from the
  release to the control removal.
- The frame's time lies between those two, give or take 250 ms.
- Every relay's rows came from its millisecond observation log.
- The row is of a hand-over type, from its sender's own file, with a consumed outcome.
- Every delayed frame of the run has exactly one end, a release or a discard.

No order is asked between a frame and the first restored edge. The edge is seen by a
poll, and a frame can cross before the poll does. The 250 ms is a proposal for one Mac.

Passing the gate is not clearance. Clearance also needs the sheet to end at `readback`,
the last clean-up acknowledged inside its one deadline, the sheet's bound kept, and the
wall limit not passed.

## Time

| Wait | Run 0 |
|---|---|
| Set-up and preload | 60 s |
| The cut | 60 s |
| Release to first edge, limit | 600 s |
| Edge to one root, limit | 300 s |
| Settle, fault on | 30 s |
| Clean interval, fault off | 30 s |
| Probes and the fresh reader | 60 s |
| Clean-up reserve | 30 s |
| **Bound of the run** | **1,170 s (19.5 min)** |

Read by both reviewers in v0.7, except the last two rows, which are new:

| Limit | Value |
|---|---|
| Any single driver call | 60 s |
| The check between runs | 30 s |
| The sheet's last clean-up, both calls together | 30 s |
| **Bound of the sheet** | **1,230 s** (the run, the check before it, the last clean-up) |
| Separation and both controls asked during the cut | every 5 s |
| Both controls asked from the release to the control removal | every 500 ms |
| Longest gap allowed between two stop checks | 70 s |
| Slack between a log's clock and the controller's | 250 ms |
| Edge and root asked after the release | every 500 ms |

The measurement has 1,140 s. Past that the run is `deadline`: it is scored for what it
has, its gate is shut, and the sheet ends. A call that takes more than 60 s is a
`deadline` too, however much of the 1,140 s is left. The 60 s is a proposal. The reader's
replay has 30 s and the set-up has 60 s, so no step of run 0 is expected to need more in
one call. No real driver exists yet to say otherwise.

The sheet's wall limit is 30 minutes.

**An abandoned driver is still not cancelled.** The token asks. A driver that asks it and
then writes from a queue of its own can still land late. Revision 5 disables again after
such a writer settles. It asks ONCE more, not in a loop: a writer that lands a third time
is not covered. For a driver that never settles, what changed in revision 4 stands: the run is `cleanup-failed`,
it names the call, and nothing is cleared. Stopping a write that is already under way is
the watchdog's, at T + 45 minutes, and the watchdog today restores by restarting.

A read that is abandoned (the evidence, a root census) is listed and does not fail the
clean-up. It writes nothing. The reconciliation counts as a write, because a reader node
joins the mesh.

The later runs of v0.4 are NOT scheduled and are not part of this request.

## The reader

Unchanged from v0.7.

The run states its reader: rank 7 by distance to the topic, not serving, in the fleet's
region, on a full mesh, with 30 s to replay. The reconciliation reports the reader that
was used, the time its replay took, the winner's id when the reader joined and when it
left, and whether it worked from full message ids and saw roles from its first link. The
gate compares the two. A reader that is not stated, or not reported, fails items 17 to
20.

The in-process sim does not meet this, and now says so. Its reader has two links of six,
no stated region, and compares ids by message key. It captures no full round id. Its gate is shut on
those three and on the assisted return, and open on the other twenty-one.

What was seen on the in-memory kernel at `7c0c3fc` stands as v0.6 gave it: a serving
reader at rank 2 held a root beside the winner in 9 runs of 9; a rank-7 reader that
refuses a root never held one in 38 runs; a reader with two peers outside the region
waited 15 s for its first replay in about one run of twenty. Those were six nodes on
hand-built links. They set what must be counted on testnet. They are not figures for it.

If no placement meets all of this on testnet, the plan says so and run 0 is not
requested.

## Separation

Unchanged from v0.6: census, continuous membership, and path, through the whole cut
until the release is acknowledged. Each of the three is a count, and a check that calls
itself "known" without the counts makes the run suspect.

## Confinement

Unchanged, and still not shown. The six testnet relays share this Mac with other Axona
processes, a production seat among them. Before the request goes to David the plan must
show, on the real relay files, that the link cut names only the six relays' node ids and
that the control file is read by those six processes alone. If it cannot be shown, the
answer is to stop.

One change in the link cut bears on this. A cut list with ONE malformed id used to cut
the well-formed ones. It now reads `invalid` and cuts nothing. Orion is asked whether
that is the right failure.

## Preconditions

Checked by the controller's preflight. Any one missing refuses the sheet. Items 3, 5 and
6 are new or changed.

1. A rollback record with a service check, and a watchdog of THIS run alive.
2. A manifest of this run naming, for each of six slots, the pid and start time of the
   process started in it. Six different processes, each still that process.
3. The manifest states a SIDE for each slot, three and three.
4. From each of the six, two status files (frame switch, link cut), each naming its
   slot, pid, start time, build and run id, all matching the manifest.
5. A driver that can check both controls during the hold. Without it the sheet is
   refused.
5a. From each link cut, a control it read and parsed: disabled, no node cut, a file time
   above zero, this run's id, the path and digest the preflight names, and the challenge
   this preflight wrote. Acknowledged within the last 60 s, and attached to a mesh.
   "Nothing is cut" is the link cut's fail-safe. It is not this item.
6. From each of the six processes, its full node id. Six different ids, differing in
   their first 10 hex.
7. Health by name: both testnet bridges, both production bridges.
8. The path to the second testnet bridge. It runs through an ssh tunnel to the M1, DOWN
   today. Two testnet relays (`relay-b1-2`, `relay-b1-3`) are DOWN, each ended by the
   same native abort in the WebRTC library's worker pool. All three are David's word,
   separate from this plan.
9. This Mac's network: ten of ten pings to its gateway at the start.

## Stopping conditions

Asked before every driver call. The first that answers ends the sheet. Both controls are
removed, and the removal acknowledged, before anything else.

1. A testnet relay process exits, or its pid passes to another process.
2. A named health check is not 200, or this Mac's load passes 60 for two minutes.
3. This Mac loses a ping to its own gateway. Asked inside the run, at most every 30 s.
4. The release is not acknowledged.
5. Separation breaks. A break seen after the hold has run out still counts.
6. Any root, at any reading, is not one of the six or is on the other side.
6a. The cut is not acknowledged applied, or a control is missing, invalid or changed
    during the hold.
7. The run's deadline, a call's 60 s, or the sheet's wall limit passes.
8. David says stop.

A stop cannot be asked while a driver call is blocked. The 60 s on a call is the bound on
how long that can last.

On a stop the logs are kept and nothing is retried without a new word.

## What is built, and what is not

Built and passing at `f793091`, on this Mac: the frame switch (16 checks), probes and
reconciliation (11), rollback (11), scorer (9), six-peer sim with a timed replay (5),
link cut on one mesh manager (4), between two real WebRTC peers (4), from a control file
by node id (5), what the link cut reports of its control file (6), confinement report
(5), testnet log readers and stop checks (11), the run's files with the link and frame
drivers on a temp directory (8), the controller's first rules over 3,000 seeded runs
(7), the cases returned on revision 2 (25), on revision 3 (15), on revision 4 (8), on
revision 5 (7), on revision 6 (5), and the controller over six kernel peers in one
process (5).

Eight mutants of the revision 7 rules were run. All eight were caught on the first pass.

BUILT SINCE v0.9, and each was a gap v0.9 named:

- The full round id is captured. The frame switch writes it on each hand-over row before
  cutting it to 8 hex (`corrFull`), and `readFullRounds` collects a topic's full ids from
  the six fault logs. The kernel is untouched, on Orion's word.
- The frame control is set and removed with six acknowledgements. The removal is a
  DISABLED write, so each relay can report reading that exact text. A file that is gone
  cannot be acknowledged.
- The frame switch reports what it read at every change of its control file, as the link
  cut does.

NOT built, and required before any request:

1. The glue from the controller's drivers to the six REAL relay files, logs and control
   files, including whatever writes the manifest and the preflight's challenge.
2. The testnet publisher, reader and root-census drivers, local to each group. The
   reader as stated above. Each driver that writes must ask its token.
3. A watchdog that releases a link cut inside a RUNNING relay.
4. The confinement showing.

Of these, only part of item 1 is built: the run's files, the link drivers and the frame
drivers. What READS the six logs into the controller's evidence is not.
Both reviewers support building the rest LOCALLY. What a real
driver owes the controller is now a contract: the cut answers applied, both controls can
be checked, the evidence carries the full round ids, the source of each relay's rows, and rows with
the run's id, and a writer
asks its token at the moment it commits, queued work included. No driver meets it yet
because none exists.

## What is not asked for

No macOS packet filter. No bridge restart, no DNS, no droplet. No production process. No
mixed fleet. No second run.

## What would make this wrong

- If revision 7 has holes of the kind revisions 2 to 6 had. Each passed all of its
  own suites and was then returned. Revision 7 passing its own is the same evidence. It
  has not been driven by anyone but its author.
- If a real driver writes without asking its token. The controller then reports
  `cleanup-failed` and cannot stop the write.
- If the fault log and the controller read different clocks by more than 250 ms. Item 8
  compares a row's time with the round's own rows and with the controller's times. On one
  Mac they are one clock. That has not been shown on the six real relays.
- If the route says "consumed" for a frame the far node never applied. Item 8 would then
  be true and the hand-over still incomplete; the round's completion row is what guards
  against that.
- If round ids are not cut to 8 hex where Aster read them to be. The map would then be
  built wrong and item 8 would fail shut.
- If 60 s is too short for a call on testnet. The run is then a `deadline` and measures
  nothing.
- If a 60 s cut does not make two roots on six relays. The run is then `no-split`.
- If the fleet's own edge time is longer than 600 s. The run is then a timeout at "no
  edge".
- If a non-serving reader cannot be started on testnet. Then there is no reader this
  plan trusts, and no request.
- If testnet at six relays on one Mac says little about the production fleet of 48
  relays. It measures the mechanism. It does not measure the fleet.
