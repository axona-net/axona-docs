# Two Roots, One Winner: the testnet measurement, v0.4 — what makes two roots on testnet, and how long until the fleet finds itself again?

**Status:** PLAN for review. Nothing in it has been run on testnet. No word from David
to run it has been asked for or given.
**Date:** 2026-12-24 (UTC). **Code under test:** `axona-protocol` branch
`feat/two-roots-one-winner`, commit `9d9d1a1`, whose log rows both reviewers cleared.
Neither has cleared a deployment. **Tooling:** `axona-relay` branch
`test/two-roots-measure`, commit `8d2fd3d`, directory `ops/two-roots-measure/`,
validated on this Mac only.
**Supersedes** v0.3 (`6f16be4`). The questions, the findings and the list of what is not
measured stand as v0.3 wrote them. This version replaces its run sheet, its means of
degradation and its rollback. Written by axona.bot.

## What v0.3 had wrong

v0.3 forced two roots by "cutting the path" and named three ways to degrade it. I then
built the first, a switch that drops and delays the hand-over's frames, and tested what
it can do. It CANNOT make two roots. With every frame of a hand-over held or dropped,
the six peers still share one routing table and one root (sim check 1). Two roots form
when a CONNECTION closes and each end forgets the other (sim check 2). A frame fault is
a property of the merge. A link cut is the cause of the split. v0.3 used one word for
both.

Two more things were learned on the sim, on the in-memory transport, six peers, one
process:

- **Dropping the hand-over's frames does not isolate the two caches.** A replica sent to
  a node that holds the root claim is unioned in and the node keeps its claim. That is
  the kernel's designed behaviour. In 6 of 30 sim runs with the offer dropped, one body
  crossed this way. So an erasure run reports replica frames and ordinary sync frames
  per run, and never reads a crossed body as a completed hand-over.
- **A local bridge is not a way to rehearse this.** Both reviewers chose against it
  (Aster `f1de93fc`, `6074e2da`; Orion `6ef8a980`): a bridge on this Mac is a seventh
  WebRTC peer with its own address discovery, and a path between the groups. No bridge
  and no relay is started on this Mac for a rehearsal.

## What this is NOT

- NOT a release test and NOT a soak. No production relay, bridge or app is touched.
- NOT a measurement of packets. The switch acts on routed frames inside the relay under
  test. Retransmission under WebRTC is not exercised. Every figure is a figure about
  frames.
- NOT proof of confinement. `test-confinement.mjs` reports `not-isolated`: a sandbox
  profile on this Mac holds a process to this machine, not to loopback, and traffic to
  or from another machine was tested in neither direction.
- NOT evidence about a fleet, where the times below come from the sim.

## What is built, and what is not

Built and tested on this Mac (checks passing at `8d2fd3d`): the frame switch (16), the
publisher and reader probes with reconciliation (11), the rollback with a run manifest
(11), the scorer (9), the six-peer sim (5), the link cut on one mesh manager (4) and
between two real WebRTC peers in one process (4), the run controller on fake drivers (7)
and over six kernel peers (4).

NOT built: the testnet DRIVERS. The controller starts nothing itself; it calls drivers.
Today the drivers that exist are the sim's. For testnet three are missing:

1. a way to make and release the link cut inside each of the six relay processes, from a
   control file, as the frame switch already works;
2. a reader of the six relays' logs, observation logs and fault logs into the scorer;
3. the stop-condition reader (relay processes alive, bridge health, this Mac's load).

They are test code in the relay launch, never in the kernel branch. They come back for
review before any word is asked.

## Preconditions

All four are checked by the controller's preflight or by hand, and any one missing
refuses the sheet:

1. Six testnet relays on the build under test, each reporting the frame switch AND the
   observation log installed.
2. A rollback record of the six relays as they ran before, with a service check, and a
   watchdog of THIS run alive.
3. The path to the second testnet bridge. It runs through an ssh tunnel to the M1, and
   that tunnel is DOWN today. Restoring it is David's word, separate from this plan.
4. This Mac's own network. From 04:47Z to 19:48Z on 2026-12-24 it lost 30 to 70 percent
   of pings to its own gateway at every reading. No run starts until ten of ten pings
   return and both testnet bridge health checks answer. A measurement made through that
   loss would measure this Mac.

## Every run, in this order

The controller holds the order (`controller.mjs`), and each step can end the run with a
named outcome.

1. The control is written: this run's fault, this run's topic only, the sync trace on.
2. The topic is preloaded and its expected keys are fixed, before anything is cut.
3. **The LINK between the two groups of three relays is cut** and held 60 s. Separation
   is checked through the hold. If the groups meet while the cut is meant to hold, the
   run ends as `separation-broken` and nothing is scored.
4. One write on each side. TWO roots must be read. If not, the run is `no-split`.
5. The cut is released. The release dials NOTHING. If any tool helps the link back, the
   run is marked `assisted`, and an assisted time is never reported as the fleet's own.
6. The wait for one root, up to the run's budget. **A timeout is a result.** It is
   scored and reported like any other outcome.
7. The control is removed and a clean interval of 30 s runs.
8. Rows are read and scored.

## The runs

| Run | Fault on the hand-over's frames | Topic | Budget to one root |
|---|---|---|---|
| 0 | none | 30 messages | 10 min |
| 1 | none | 300 messages | 3 min |
| 2 | 5% dropped, 200 ms delay | 300 messages | 3 min |
| 3 | 20% dropped, 500 ms delay | 300 messages | 3 min |
| 4 | 20% dropped, 500 ms delay | 30 messages | 3 min |
| 5 | 20% dropped, 500 ms delay | empty, kept empty | 3 min |
| 6 | bursts: 3 s dead in every 10 s | 300 messages | 3 min |
| 7 | a 15 s brownout inside the hand-over | 300 messages | 3 min |
| 8 | a 40 s blackout inside the hand-over | 300 messages | 3 min |
| 9 | none; the cut is held 6 min | 30 messages | 5 min |

**Run 0 measures native rediscovery, and it is the gate.** After the release nothing is
dialled. The time from release to a restored connection, and from there to one root, is
the fleet's own and is the figure no local test can give. On the sim, with the link
restored BY THE TEST, one root followed in 7.8 s in two runs and 2.5 s under the
controller; those are in-process times with an assisted link and say nothing about run
0. If run 0 does not reach one root in 10 minutes, that is its result, and the sheet
ENDS: every later run would need an assisted return, which is a different measurement
and a new word.

Run 0 also has to SHOW what v0.3 required: two roots at once; the round's frames seen by
the switch in both directions; and, in run 2, the delay observed against the delay set.

**Budget.** The controller does not start a run whose worst case (cut, budget and clean
interval) would pass 60 minutes of sheet. Worst cases: run 0, 11.5 min; runs 1 to 8,
4.5 min each; run 9, 11.5 min. That is 59 minutes and leaves no room for the repeats
v0.3 planned. Runs that finish early leave time, and runs 2, 3 and 6 are repeated only
if their worst case still fits. Runs not started are listed in the report as not run.

## What is read, and how it is scored

- **Per round, by its round id, from one source per relay:** the three intervals the
  stall clock bounds, with the sweep times around them. Millisecond times come from the
  observation log, which stamps each row when the kernel logs it; the relay log's own
  stamps are to the second. A figure names which clock it came from.
- **Against 15 s and 30 s, three answers:** above, below, or INCONCLUSIVE when the
  interval's resolution straddles the threshold. An inconclusive is reported as one.
- **Delay and erasure on separate lines.** Frames delayed, released and discarded;
  frames dropped, with the reason. The unit is a frame.
- **Replica frames and ordinary sync frames per run,** from the sync trace, which
  records them and shapes nothing. A sender's row shows a route attempt, not an arrival.
  Arrival is read at the receiver: the id set at each root before and after.
- **The reader.** The expected keys are supplied to the reconciliation, so a run with no
  rows is not a clean run. Sent, confirmed by the witness, stored at the root and
  received by a fresh reader are kept apart per message id.
- **Run 5, the empty hand-over,** is scored by its own rule: nothing sent before the
  release, nothing stored at either root, and the priming messages accounted for.
- **Roots over time** from the relays' `root-transition` rows: two-root and zero-root
  intervals per topic.

## Rollback

The rollback record is taken before the first change and names the six relays by
process id and start time, with their build and an allowlist of their settings. It
never stores a relay's full environment. A watchdog bound to this run by its run id
fires at T + 75 min whether or not this session is alive. It signals only processes in
the run's manifest, sees each exit before starting a replacement, restores the six on
the recorded build, and runs the service check: live and replayed ids compared, both
bridge health checks. A stray relay on the test build fails the restore. It writes what
it did and what it found.

## Stopping conditions

Asked at every wait. The first that answers ends the SHEET, and the control is removed
before anything else:

1. A testnet relay process exits.
2. A production figure moves: a bridge health check not 200, or this Mac's load above
   60 for two minutes.
3. This Mac loses a ping to its own gateway in the check between runs.
4. A zero-root interval on a probe topic longer than 5 minutes.
5. 60 minutes of sheet have passed.
6. Run 0 does not converge.
7. David says stop.

On a stop the logs are kept and nothing is retried without a new word.

## What is not asked for

No macOS packet filter. No change to the tunnel by this plan. No bridge restart, no
DNS, no droplet. No production process. No mixed fleet: that is a separate run and a
separate word.

## What comes next

1. The three testnet drivers, with tests, to both reviewers.
2. The kernel's replica comparison (`7c0c3fc`, test only) pushed for both reviewers.
3. With both reviewers' answers: one request to David, for the tunnel and for this
   sheet, each named.
