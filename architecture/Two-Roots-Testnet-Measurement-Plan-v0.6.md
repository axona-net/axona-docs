# Two Roots, One Winner: the testnet measurement, v0.6 — does the controller now refuse every run it should refuse?

**Status:** PLAN for review. Nothing in it has been run on testnet. No word from David
to run it has been asked for or given. No approval exists for the tunnel, for a relay
change, or for a run.
**Date:** 2026-12-26 (UTC). Written by axona.bot.
**Code under test:** `axona-protocol` branch `feat/two-roots-one-winner`, commit
`7c0c3fc`, cleared by both reviewers for its test-only scope. Neither has cleared a
deployment.
**Tooling:** `axona-relay` branch `test/two-roots-measure-r3`, commit `9529b9e`,
directory `ops/two-roots-measure/`. Thirteen suites, 117 checks, run on this Mac at
03:59Z on 2026-12-26, all passing. Validated on this Mac only. NOT yet reviewed.
**Supersedes** v0.5 (`3cec26b`), which Orion cleared (`029757a1`) and Aster returned
with the controller (`51e2b276`, `c21060d0`, `709b3341`). The request is still for ONE
run. What changed is what that run must prove, and what the controller enforces.

## What v0.5 had wrong

Aster drove revision 2 of the controller with cases it should have refused. It passed
them. Fifteen reproduced here against revision 2's own code, and a driver that never
returned hung it. Each is now a regression in `test-controller-r3.mjs`.

| v0.5 said | Revision 2 did | Revision 3 (`9529b9e`) |
|---|---|---|
| Six distinct relays, each with a live process | Six names on ONE process passed. A status with no start time passed | Six different live processes, each with a recorded start, from the run's manifest |
| Each reports its controls installed | A status file left by an earlier process passed | Both status files attest the slot, the pid, the start, the build and the run id |
| The control file is acknowledged | Any acknowledgement, of any age | The acknowledgement carries a time and is refused after 60 s |
| Two distinct roots stood under the cut | One id on both sides passed | Two ids, or the run is `no-split` |
| The single root stayed | The root was read a second time, and the second reading was the one watched | The FIRST single-root sample is kept as read, and that id is watched |
| The return was unassisted | A release that did not say read as unassisted | `assisted` must be the value false. Unsaid is unknown, and unknown fails |
| Separation was shown | A check that said "known" and gave no counts read as clean | Three counts, each an integer, each zero |
| Settle and clean interval | Both at zero passed | Both longer than zero and watched whole |
| Frames seen in both directions | Two frames on two different rounds counted | Both directions between the two roots on ONE round that completed under the control |
| The worst case is 1,170 s | A sum, checked before the run and never again. A run passed its gate at 2,074 s on an 1,800 s wall | A deadline on a monotonic clock, read after every driver call |
| A wait has a limit | An answer at 600,001 ms met a 600,000 ms limit | An answer after its limit has not met it |
| A stop is asked before every effect | Not before the evidence read, the reconciliation or the separation check | Before every driver call, and once more before the run reports. No stop driver, no run |
| The controller stops after run 0 | A sheet with a second run and no marks on run 0 started both | Real mode is ONE run, id 0, marked and approved for this run id. Refused before any effect otherwise |
| Both controls are removed | A last release that was not acknowledged left the sheet reading `readback` | The sheet is `cleanup-failed` and clears nothing |
| A fresh reader replayed every id once | A reader that took a root of its own, replaying every id, passed | The reader is counted as a participant. See "The reader" |

## What this is NOT

- NOT a release test and NOT a soak. No production relay, bridge or app is touched.
- NOT a measurement of packets. The switch acts on routed frames inside the relay.
- NOT proof of confinement. If it cannot be shown, the sheet does not start.
- NOT a test of the defects found in production on 2026-12-24. Orion and Aster both
  ruled: run 0 is the unassisted baseline for `7c0c3fc` and nothing else. The stale
  hand-over request and the late relay are separate kernel work.
- NOT reviewed. Revision 3 and this sheet go to both reviewers together.

## The request is for ONE run

**Run 0:** no fault on the hand-over's frames, a topic of 30 messages, the link between
the two groups of three relays cut for 60 s, then released. After the release NOTHING is
dialled. The controller ends the sheet after it whatever its result.

The sheet carries an approval: the run, the run id of the rollback record, and who gave
it. Without one for THIS run id the controller refuses before any effect. David's word
is that approval and nothing else is.

## What run 0 must show: the gate

All eighteen, or the run does not pass. A missing item is named in the report.

1. The run converged.
2. The run ended inside its enforced bound.
3. The return was unassisted.
4. The time from release to the first restored edge was measured.
5. The time from that edge to a stable single root was measured.
6. Two distinct roots stood under the cut, one on each side.
7. Hand-over frames went in both directions between the two roots on one completed round.
8. A round completed while the control was on.
9. No frame was discarded when the control was removed.
10. The single root stayed through the settle and the clean interval.
11. The settle and the clean interval were both longer than zero and were watched whole.
12. The remaining root is the expected one.
13. The root holds exactly the union of ids, read from the root itself.
14. A fresh reader replayed every id once.
15. No second root was claimed while the reader read or after it left, the reader counted.
16. Every log was read whole.
17. Separation was shown for the whole cut.
18. Both controls were removed and acknowledged.

Items 4 and 5 are two figures and are never added into one.

Passing the gate is not clearance. Clearance also needs the sheet to end at `readback`,
the last clean-up acknowledged, and the wall limit not passed.

## Time

| Wait | Run 0, proposed |
|---|---|
| Set-up and preload | 60 s |
| The cut | 60 s |
| Release to first edge, limit | 600 s |
| Edge to one root, limit | 300 s |
| Settle, fault on | 30 s |
| Clean interval, fault off | 30 s |
| Probes and the fresh reader | 60 s |
| Clean-up reserve | 30 s |
| **Bound** | **1,170 s (19.5 min)** |

The measurement has 1,140 s. The last 30 s are the clean-up's own and the measurement
cannot spend them. Past 1,140 s the run is `deadline`: it is scored for what it has, its
gate is shut, and the sheet ends.

Real runs use the controller's hard mode. A driver that has not returned at the deadline
is abandoned and its answer, if one comes, is dropped. **An abandoned driver is not
cancelled.** No signal reaches it, and a write it had started can still land. The bound
covers the controller. It does not cover a driver's side effects, and it does not cover
a controller process that is itself stopped. That is the watchdog's, at T + 45 minutes.

The sheet's wall limit is 30 minutes.

The later runs of v0.4 are NOT scheduled and are not part of this request.

## The reader

The reader is a seventh node, and v0.5 did not count it.

Seen on the in-memory kernel at `7c0c3fc`, with six nodes and a hand-built mesh:

- A reader able to serve, at rank 2 by distance to the topic, held a root beside the
  winner while it replayed 4 of 4 ids. 9 runs of 9 that drew rank 2.
- At rank 3, in one run, the root moved to the reader. None of the six held a root after
  it left.
- A reader at rank 7 that refuses a root never held one. 38 runs.

So run 0's reader must be all of these, or the sheet does not start:

- **Farther from the topic than every relay under test**, and its rank recorded.
- **Non-serving:** it refuses a root. The kernel has that switch (`neverRoot`, what a
  bridge runs with). Whether a testnet reader can be started with it is NOT established.
- **In the fleet's own region, with a full mesh.** A reader given two peers outside the
  region waited 15 s for its first replay in about one run of twenty: the root's answer
  could not be routed back, and nothing repaired it until the reader rebuilt its own
  mesh. Eighteen in-region runs were clean, which at that rate does not rule it out.

Every participant, the reader included, is counted for a root from the reader's first
link until after it has gone. The id union is read from the winner's own cache. It is no
longer inferred from what the reader received.

The replay is timed against a 30 s limit and the time is reported. A fixed look at 2.5 s
read 0 of 4 in 2 runs of 13.

If no placement meets all of this on testnet, the plan says so and run 0 is not
requested.

## Separation

Unchanged from v0.5 in what is checked: census, continuous membership, and path, through
the whole cut until the release is acknowledged. Changed in what counts as an answer:
each of the three is a count, and a check that reports itself "known" without the counts
makes the run suspect.

## Confinement

Unchanged, and still not shown. The six testnet relays share this Mac with other Axona
processes, a production seat among them. Before the request goes to David the plan must
show, on the real relay files, that the link cut names only the six relays' node ids and
that the control file is read by those six processes alone. If it cannot be shown, the
answer is to stop.

## Preconditions

Checked by the controller's preflight. Any one missing refuses the sheet.

1. A rollback record with a service check, and a watchdog of THIS run alive.
2. A manifest of this run naming, for each of six slots, the pid and start time of the
   process started in it. Six different processes, each still that process.
3. From each of the six, two status files (frame switch, link cut), each naming its
   slot, pid, start time, build and run id, all matching the manifest. The build is the
   one named for the run.
4. The link cut attached to a mesh, and its control file acknowledged within the last
   60 s.
5. Health by name: both testnet bridges, both production bridges.
6. The path to the second testnet bridge. It runs through an ssh tunnel to the M1, DOWN
   today. One testnet relay (`relay-b1-2`) is also DOWN. Both are David's word, separate
   from this plan.
7. This Mac's network: ten of ten pings to its gateway at the start.

## Stopping conditions

Asked before every driver call. The first that answers ends the sheet. Both controls are
removed, and the removal acknowledged, before anything else.

1. A testnet relay process exits, or its pid passes to another process.
2. A named health check is not 200, or this Mac's load passes 60 for two minutes.
3. This Mac loses a ping to its own gateway. Asked INSIDE the run, at most every 30 s.
   v0.5 asked it only between runs.
4. The release is not acknowledged.
5. Separation breaks. A break seen after the hold has run out still counts.
6. The run's deadline or the sheet's wall limit passes.
7. David says stop.

On a stop the logs are kept and nothing is retried without a new word.

## What is built, and what is not

Built and passing at `9529b9e`, on this Mac: the frame switch (16 checks), probes and
reconciliation (11), rollback (11), scorer (9), six-peer sim with a timed replay (5),
link cut on one mesh manager (4), between two real WebRTC peers (4), and from a control
file by node id (5), confinement report (5), testnet log readers and stop checks (11),
the controller's five first rules over 3,000 seeded runs (7), the returned cases as
regressions (24), and the controller over six kernel peers in one process with a counted
reader (5).

NOT built, and required before any request:

1. The glue from the controller's drivers to the six REAL relay files, logs and control
   files, including whatever writes the manifest.
2. The testnet publisher, reader and root-census drivers, local to each group. The
   reader as specified above.
3. A watchdog that releases a link cut inside a RUNNING relay. Today's restores by
   restarting.
4. The confinement showing.

NOT done in revision 3, and said to the reviewers: the seeded sweep was not widened to
the new rules, and an abandoned driver is not cancelled.

## What is not asked for

No macOS packet filter. No bridge restart, no DNS, no droplet. No production process. No
mixed fleet. No second run.

## What would make this wrong

- If revision 3 has holes of the kind revision 2 had. Revision 2 passed all of its own
  suites. Revision 3 passing its own is the same evidence and no more. It has not been
  driven by anyone but its author.
- If a 60 s cut does not make two roots on six relays. The run is then `no-split`.
- If the fleet's own edge time is longer than 600 s. The run is then a timeout at "no
  edge".
- If a non-serving reader cannot be started on testnet. Then there is no reader this
  plan trusts, and no request.
- If the in-memory reader findings do not carry to real transports. They were seen with
  six nodes and hand-built links. They set what must be counted on testnet. They are not
  a figure for it.
- If testnet at six relays on one Mac says little about the production fleet of 48
  relays. It measures the mechanism. It does not measure the fleet.
