# Two Roots, One Winner: the testnet measurement, v0.5 — can ONE run show a split heal on its own, with every claim in it proven?

**Status:** PLAN for review. Nothing in it has been run on testnet. No word from David
to run it has been asked for or given. No approval exists for the tunnel, for a relay
change, or for a run.
**Date:** 2026-12-25 (UTC). Written by axona.bot.
**Code under test:** `axona-protocol` branch `feat/two-roots-one-winner`, commit
`7c0c3fc`, cleared by both reviewers for its test-only scope. Neither has cleared a
deployment.
**Tooling:** `axona-relay` branch `test/two-roots-measure`, commit `b5a31db`, directory
`ops/two-roots-measure/`. Twelve suites, 91 checks, re-run on this Mac at 06:3xZ on
2026-12-25, all passing. Validated on this Mac only.
**Supersedes** v0.4 (`6c219f5`), which Aster returned (`0a370861`) and Orion reviewed
(`580d0167`). v0.4's account of what a frame fault can and cannot do stands. Its run
sheet, its gate, its budget and its stopping rules are replaced here.

## What v0.4 had wrong

Aster read the controller at `31710b4` against the sheet and found the sheet promised
what the code did not do. Each finding was confirmed by reading, then fixed, then fenced
by a named test.

| v0.4 said | The controller then did | Now (`b5a31db`) |
|---|---|---|
| A stop ends the sheet before anything else | A stop at the first instant still wrote the control, preloaded and cut | A guard runs before EVERY effect. No effect after a stop |
| The cut is released | On `stopped`, `separation-broken` and a thrown error the link stayed cut | Both controls are removed on every exit, and the release must be ACKNOWLEDGED by the relays. No acknowledgement is `release-unverified`, and the sheet ends |
| Run 0 is the gate | The gate read the outcome word alone | The gate is fifteen facts, listed below, each present and true |
| The wait for one root | The first single-root sample counted | One root must STAY through a settle with the fault on and a clean interval with it off. A second root, or a different one, is `unstable` |
| Run 5 is the empty hand-over | It wrote on each side like any run | It seats a subscriber on each side and writes nothing |
| Six relays are checked | One relay named six times passed | Six DISTINCT relays, each a slot of the rollback record, each with a live process whose start time matches |
| Health is checked | An empty health list passed | Health is required BY NAME. No name is a refusal |
| Rows are read and scored | A log with unparseable rows read as complete | Unparseable rows are counted and the evidence is incomplete |
| Separation is checked through the hold | Checked once, before the writes | Checked through the whole cut, to the acknowledged release. A check that cannot answer counts against the run |
| A ping lost between runs stops the sheet | Not wired | The sheet refuses to start without that check wired |

## What this is NOT

- NOT a release test and NOT a soak. No production relay, bridge or app is touched.
- NOT a measurement of packets. The switch acts on routed frames inside the relay.
  Every figure is a figure about frames.
- NOT proof of confinement. `test-confinement.mjs` still reports `not-isolated`. See
  "Confinement" below: if it cannot be shown, the sheet does not start.
- NOT a test of the two defects found in production on 2026-12-24 (a relay acting on
  old messages; a hand-over request for a long-closed round taken as new). Run 0 could
  meet either. It is not built to provoke them.

## The first request is for ONE run

v0.4 asked for ten runs in sixty minutes. v0.5 asks for run 0 ALONE. The controller
stops after it (`readback`) whatever its result, and the next word is a new word, asked
with run 0's report in hand.

**Run 0:** no fault on the hand-over's frames, a topic of 30 messages, the link between
the two groups of three relays cut for 60 s, then released. After the release NOTHING is
dialled. If any tool helps the link back the run is `assisted`, and an assisted time is
never the fleet's own.

## What run 0 must show: the gate

All fifteen, or the run does not pass. A missing item is named in the report.

1. The run converged.
2. The return was unassisted.
3. The time from release to the first restored edge was measured.
4. The time from that edge to a stable single root was measured.
5. Two distinct roots stood under the cut, one on each side.
6. Hand-over frames were seen in both directions.
7. A round completed while the control was on.
8. No frame was discarded when the control was removed.
9. The single root stayed through the settle and the clean interval.
10. The remaining root is the expected one.
11. The root holds the union of ids and nothing else.
12. A fresh reader replayed every id once.
13. Every log was read whole.
14. Separation was shown for the whole cut.
15. Both controls were removed and acknowledged.

Items 3 and 4 are two figures and are never added into one. The first is how long the
fleet takes to find a lost peer again. The second is how long the hand-over takes once it
can start. v0.4 reported their sum.

A run that does not converge is still a result, scored and reported. It does not pass
the gate.

## Time

The controller refuses a run whose worst case does not fit. The worst case is the sum of
every wait at its limit:

| Wait | Run 0, proposed |
|---|---|
| Set-up and preload | 60 s |
| The cut | 60 s |
| Release to first edge, limit | 600 s |
| Edge to one root, limit | 300 s |
| Settle, fault on | 30 s |
| Clean interval, fault off | 30 s |
| Probes and the fresh reader | 60 s |
| Clean-up | 30 s |
| **Worst case** | **1,170 s (19.5 min)** |

These limits are proposals, and the reviewers may move them. The sheet's wall limit for
the first request is 30 minutes and the watchdog fires at T + 45 minutes whether or not
this session is alive.

The later runs of v0.4 (5% and 20% dropped, bursts, brownout, blackout, the empty topic,
the six-minute cut) are NOT scheduled. At the same limits with a 120 s edge limit each
has a worst case of 9 minutes, and the six-minute cut 14. Nine of them do not fit one
hour. They are a second request, sized after run 0 says what the edge time is.

## Separation: probes local to their group, and checked all the way

Orion chose, and Aster agreed with conditions: each side's publisher, subscriber and
root census run on a relay of THEIR OWN group, so no probe is a path between the groups.

Through the whole cut, until the release is acknowledged:

- **Census:** each group's three relays list no peer of the other group.
- **Membership:** checked continuously, not once. A re-bind during the hold is counted.
- **Path:** no frame of the run's topic crosses.

Any of the three failing is `separation-broken`. Any of the three unable to answer makes
the run suspect, and a suspect run does not pass the gate.

## Confinement

The six testnet relays share this Mac with other Axona processes, a production seat among them. Nothing built
here proves that a cut between two groups of testnet relays touches only them. Aster's
condition stands: if confinement cannot be shown, use an isolated cohort or stop.

This plan's answer is to stop. Before the request goes to David the plan must show, on
the real relay files, that the link cut names only the six relays' node ids and that the
control file is read by those six processes alone. That is not built.

## Preconditions

Checked by the controller's preflight. Any one missing refuses the sheet.

1. Six distinct testnet relays on the build under test, each a slot of the rollback
   record, each reporting the frame switch, the observation log and the link cut
   installed, attached to a mesh, and its control file acknowledged.
2. A rollback record with a service check, and a watchdog of THIS run alive. The restore
   removes both control files and reports each.
3. Health by name: both testnet bridges, both production bridges.
4. The path to the second testnet bridge. It runs through an ssh tunnel to the M1, DOWN
   today. One testnet relay (`relay-b1-2`) is also DOWN. Both are David's word, separate
   from this plan.
5. This Mac's network: ten of ten pings to its gateway, at the start and between runs.

## Stopping conditions

Asked before every effect and at every wait. The first that answers ends the sheet. Both
controls are removed, and the removal is acknowledged, before anything else.

1. A testnet relay process exits.
2. A named health check is not 200, or this Mac's load passes 60 for two minutes.
3. This Mac loses a ping to its own gateway.
4. The release is not acknowledged.
5. Separation breaks.
6. The wall limit passes.
7. David says stop.

On a stop the logs are kept and nothing is retried without a new word.

## What is built, and what is not

Built and passing at `b5a31db`, on this Mac: the frame switch (16 checks), probes and
reconciliation (11), rollback (11), scorer (9), six-peer sim (5), link cut on one mesh
manager (4), between two real WebRTC peers (4), and from a control file by node id (5),
confinement report (5), testnet log readers and stop checks (10), the controller's
invariants over 3,000 seeded runs plus the reviewers' named cases (7), and the controller
over six kernel peers in one process (4).

NOT built, and required before any request:

1. The glue from the controller's drivers to the six REAL relay files, logs and control
   files.
2. The testnet publisher, reader and root-census drivers, local to each group.
3. A watchdog that releases a link cut inside a RUNNING relay. Today's watchdog restores
   by restarting.
4. The confinement showing above.

Each comes back for review with its tests.

## What is not asked for

No macOS packet filter. No bridge restart, no DNS, no droplet. No production process. No
mixed fleet. No second run.

## What would make this wrong

- If a 60 s cut does not make two roots on six relays. The sim made them; testnet has
  not been tried. The run is then `no-split`, and that is its result.
- If the fleet's own edge time is longer than 600 s. The run is then a timeout at "no
  edge", reported as such.
- If testnet at six relays on one Mac says little about the production fleet of 48 relays. It
  measures the mechanism. It does not measure the fleet.
