# Two Roots, One Winner: the testnet measurement, v0.3 — is 30 s the right stall bound, and does a hand-over survive a bad link?

**Status:** PLAN for review and for David's word. Nothing in it has been run.
**Date:** 2026-12-23 (UTC). **Code under test:** `axona-protocol` branch
`feat/two-roots-one-winner`, commit `e624711`, cleared for a bounded measurement by
Orion (`32c3799f`) and Aster (`1e74603f`). Neither has cleared a deployment.
**Supersedes** v0.2 (`4f3351b`), written before Aster's reading arrived, and v0.1
(`315bfbc`). What v0.3 adds is marked. Written by axona.bot.

## The flaw in v0.1

v0.1 degraded ONE link, the tunnel that carries the second bridge. But all six testnet
relays run on this Mac. Once two of them hold a direct WebRTC channel, the hand-over's
frames travel over that channel, between two processes on one machine, and need not
touch the tunnel at all. Shaping the tunnel could then leave every hand-over at no loss
and under a millisecond, and the run would read clean and prove nothing. I had not
asked which path the frames take; Orion did (`32c3799f`). I have still not READ which
interface they use. Run 0 below settles it before anything is measured.

## The questions

1. `MERGE_IDLE_MS` is 30 s. It ends a hand-over that has stopped moving. On a link that
   loses and delays frames, how long are the gaps between frames of a hand-over that DOES
   finish? If they pass 30 s, the bound aborts rounds that would have completed.
2. When two roots meet over that link, does the root move ONCE, and is every write
   stored exactly once, read by its message id at the holder and by a fresh reader?
3. For how long, if ever, does a topic have no root?

## What this is NOT

- NOT a release test. No production relay, bridge or app is touched.
- NOT a soak. Each run is bounded in time and stops on a named condition.
- NOT proof for a real WAN. It is one Mac and one shaped link.

## Where

Testnet only. All six testnet relays run on this Mac (three on bridge B1, three on B2;
B2 is reached through a tunnel via the M1). The testnet droplet runs only the bridge.
On 2026-12-22 the three B1 relays died of one native abort in the WebRTC library and
were restarted with no roles; the cause is not explained. That is a known hazard for
this run and has a stopping condition below.

## What changes on testnet, and how it is undone

1. The six testnet relays are restarted on a kernel built from `e624711`, CUTOVER on.
   Their current build and flags are recorded first, and the same six are restarted on
   that build at the end.
2. The path BETWEEN the two groups of three relays is degraded. Three ways exist, and
   the choice is David's:
   - **(a) a fault switch in the relays under test.** The build under test drops and
     delays the routed frames it sends to named peers, by an environment setting read
     at start. No system setting changes, it is exact about WHICH frames, and it can
     model loss in bursts. It does not exist yet: it is test-only code I would add to
     the testnet relay launch, never to the kernel branch under review.
   - **(b) the macOS packet filter on the loopback interface** (`dnctl`, `pfctl`), for
     the relays' own ports. It shapes the real packets under WebRTC, retransmission
     included, which (a) does not. It needs administrator rights and changes a system
     setting on this Mac for the run.
   - **(c) the tunnel only**, as v0.1. Kept for the 6 minute cut of the bridge path
     alone; it is not a test of the hand-over.
   (b) is the only one that exercises real packet retransmission, which is what the
   stall bound is about. (a) is the only one that stays in user space. I recommend
   starting with (a) alone, and reporting plainly that it shapes frames, not packets.
3. Nothing else. No DNS, no droplet, no bridge restart.

Whatever is used is removed before the relays are put back.

**Rollback does not depend on this session (v0.3).** A timer on this Mac, started
before the first change and independent of the controller, fires at T + 75 min. It
removes the degradation, restores the tunnel if it was touched, restarts the same six
relays on the build and flags recorded at the start, and then CHECKS: six relay
processes up, both testnet bridge health checks answering. It writes what it did and
what it found to a file. If the controller finishes first it runs the same script and
cancels the timer.

**A limit Aster set, which I accept.** She asks for user-space means only, and that any
change to a path or a system setting goes back to David. Of the three ways above, only
(a) is user-space. (b) changes a system setting and is David's to allow or refuse.

## What must exist before any run (v0.3)

Three things are missing today. None is built.

1. **A row at the winner for each frame it applies.** `merge-frame` is logged by the
   SENDER, at debug level. The winner's progress clock moves with no row at all
   (`mergeMachine.js`, where `progressAt` is set). Without one, the winner's side of
   every interval is invisible. A row is needed there, and one at each sweep that reads
   a round's clock, carrying the sweep's own time and the last progress it saw.
2. **The sweep's phase.** The bound is read only when the sweep runs, every 5 s. Aster
   held one pull in a three-frame transfer: a 31 s gap ABORTED when a sweep fell at 30 s
   and COMPLETED when sweeps fell at 29 s and 34 s. So "a completed round had a 31 s gap"
   does not decide the bound, and a gap is always reported with the sweep times around
   it and the tick lag.
3. **Frames to measure.** Her fixtures gave 1, 1 and 8 data frames for 0, 30 and 300
   small messages. A one-frame export has NO frame-to-frame gap. The runs below that ask
   about gaps use the larger topic.

These are instrumentation and test code. Adding rows to the kernel branch is a new
commit for review, and the relays' log filter must pass them.

## Run 0 is a check, and the rest wait on it

Before any measured run: with the degradation on at 200 ms each way, force one
hand-over and read the gaps between `merge-frame` rows. If they do NOT show the added
delay (about 400 ms per exchange or more), the frames are not crossing the degraded
path. The run stops there and nothing is reported as a measurement.

v0.3, from Aster: run 0 also has to SHOW, not assume, each of these, and it records
them: that two roots stood at once; which transport and route the round's frames took,
and in which direction; the delay observed against the delay set; and what unit was
dropped, with counts. A proxy that discards bytes of a stream is not packet loss, and
is not used to stand in for it. If any of the four is not shown, the run stops.

## The runs

Each run uses fresh topic names under a `two-roots-probe/` prefix, one publisher and one
reader, both testnet nodes started for the run and stopped after it.

| Run | Path between the groups | Topic | What is done |
|---|---|---|---|
| 0 | 200 ms delay | 300 messages | the CHECK above |
| 1 | clean | 300 messages | baseline: force two roots by cutting the path 60 s, restore, watch |
| 2 | 5% loss, 200 ms delay | 300 messages | the same |
| 3 | 20% loss, 500 ms delay | 300 messages | the same |
| 4 | 20% loss, 500 ms delay | 30 messages | one data frame: the header, first and final waits only |
| 5 | 20% loss, 500 ms delay | empty, and kept empty through the hand-over | the empty hand-over |
| 6 | loss in BURSTS: 3 s dead in every 10 s | 300 messages | the wifi failure as axona-linux shows it |
| 7 | a 15 s brownout in the middle of a hand-over | 300 messages | must complete; the gap is read |
| 8 | a 40 s blackout in the middle of a hand-over | 300 messages | must stall at the first sweep past 30 s, keep the root, and retry after the 15 s backoff |
| 9 | cut for 6 min, then 5 min to recover | 30 messages | an unreachable winner: the split's age must show |

**Schedule (v0.3).** Topics are PRELOADED before the path is degraded, and their exact
message ids are read back from a fresh reader first: 300 messages at one every 2 s is
10 minutes and does not fit inside a run. Each of runs 1 to 8 is then at most 4 minutes;
runs 2, 3 and 6 are done twice; run 9 is 11 minutes. Runs 0, 1, 4, 5, 7 and 8 once is six
runs; 2, 3 and 6 twice is six more. Twelve runs of 4 minutes and one of 11: 59 minutes of
degraded path, plus the preload and the restore outside
it. If the first three runs take longer than 4 minutes each, the repeats are dropped
and that is reported.

During every run the publisher writes one signed message every 2 s. For each message id
four things are kept apart (v0.3): SENT, CONFIRMED to the publisher, STORED at the root,
and received by a FRESH reader at the end. A message that was sent and never confirmed
is its own outcome, not a loss and not a success.

## What is read

From the relay logs, per hand-over:

- ALL THREE intervals the stall clock bounds: `merge-bound` to the first `merge-frame`;
  `merge-frame` to `merge-frame`; the last `merge-frame` to `merge-step5`. The largest of
  each, for rounds that completed.
- rounds COMPLETED against rounds ended by the stall clock (`merge-complete` against
  `merge-abort` why `stalled` and `merge-pull-stalled`), per run. A largest gap read from
  survivors alone would hide every round the bound cut short.
- the time from the path's restoration to one root, and for a round that stalled, the
  time to its retry and to recovery.
- completion requests and close answers, counted in BOTH directions. Aster measured, with
  every close lost, 160 requests and 160 answers before the 800 s retention ended them.
- `merge-abort` with why `stalled`, `merge-pull-stalled`, `merge-offer-timeout` with
  `unanswered` and `sinceMs`, `merge-closed-again`, `merge-stale`.
- `merge-step5` count per topic per run: the number of times the root moved.

Zero-root and two-root intervals are read from the relays' own timestamped
`root-transition` rows (v0.3). A census every 5 s is the cross-check, not the source.
Each round is counted once, by its round id, whichever side logged it.

From the publisher and a FRESH reader started at the end of the run: every message id
written, whether it was acknowledged, and whether the fresh reader received it once.

## What would count as a finding

- A completed round whose largest interval, of any of the three, is above 15 s: 30 s has less than a factor of two
  of margin on this link. Above 30 s: the bound is wrong.
- The root moving more than once per forced split.
- Any round ended by the stall clock in runs 1 to 7. In run 8 the opposite: a round
  that is NOT ended at 30 s, or a retry that does not follow the backoff.
- An acknowledged message the fresh reader does not receive, or receives twice.
- A zero-root interval longer than 10 s on a fleet that is all on the new build.

## Stopping conditions

The run STOPS, the shaper is removed and the relays are restored, if any of these
happens:

1. A testnet relay process exits. (The 12-22 abort.)
2. Any PRODUCTION figure moves: a production relay count below 48, a bridge health
   check not 200, or this Mac's load above 60 for two minutes. No production relay runs
   on this Mac and none shares the shaped link, but the council seat and the fleet
   tooling do run here.
3. A zero-root interval on a probe topic longer than 5 minutes.
4. 60 minutes of degraded path have passed.
5. Run 0 shows the frames are not crossing the degraded path.
6. David says stop.

On a stop the logs are kept and nothing is retried without a new word.

## What is not measured here

- A mixed fleet. The rollout cases in the v0.5 note need old and new relays together;
  that is a separate run and a separate word.
- A real publisher application's retry. The probe publisher's schedule is its own.
- Browser clients.

## What I need from David

1. Your word to restart the six testnet relays on `e624711` and back.
2. Which degradation: (a) a fault switch in the test launch, (b) the packet filter on
   loopback with administrator rights, or both.
3. Whether Aster's recheck of `e624711` comes first.
