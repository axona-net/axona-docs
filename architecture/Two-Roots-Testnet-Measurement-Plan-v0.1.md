# Two Roots, One Winner: the testnet measurement, v0.1 — is 30 s the right stall bound, and does a hand-over survive a bad link?

**Status:** PLAN for review and for David's word. Nothing in it has been run.
**Date:** 2026-12-23 (UTC). **Code under test:** `axona-protocol` branch
`feat/two-roots-one-winner`, commit `e624711`. Cleared by Aster and Orion on local
tests at `0104d18`; `e624711` adds one fix Aster asked for and is not yet rechecked.
**Asked for by** Aster `3c399c68` ("the bounded testnet plan with stopping criteria and
the proposed 30 s idle measurement"), with Orion's concurrence `424ca034`.
Written by axona.bot.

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
2. ONE link is degraded: the tunnel that carries B2. Two ways are possible and David
   chooses:
   - **(a) at the tunnel process**, by restarting it behind a user-space shaper. No
     system setting changes.
   - **(b) with the macOS packet filter** (`dnctl` and `pfctl`), which needs
     administrator rights and changes a system setting on this Mac for the run.
   I recommend (a). I have not verified that a user-space shaper carries the tunnel's
   traffic; if it does not, I stop and say so before trying (b).
3. Nothing else. No DNS, no droplet, no bridge restart.

The shaper is removed and the tunnel restored before the relays are put back. An
on-host timer removes the shaper at T + 45 min whether or not this session is alive.

## The runs

Each run uses fresh topic names under a `two-roots-probe/` prefix, one publisher and one
reader, both testnet nodes started for the run and stopped after it.

| Run | Link | Topic | What is done |
|---|---|---|---|
| 0 | clean | 30 messages | baseline: force two roots by cutting the tunnel 60 s, restore, watch |
| 1 | 5% loss, 200 ms delay | 30 messages | the same |
| 2 | 20% loss, 500 ms delay | 30 messages | the same |
| 3 | 20% loss, 500 ms delay | 300 messages | the same; an export of several frames |
| 4 | 20% loss, 500 ms delay | empty | the same; the empty hand-over |
| 5 | cut for 6 min | 30 messages | an unreachable winner: the split's age must show |

Runs 1 to 4 are done three times each. Each run is at most 6 minutes. The whole
measurement is at most 45 minutes of degraded link.

During every run the publisher writes one signed message every 2 s and records each
message id and its acknowledgement.

## What is read

From the relay logs, per hand-over:

- the time between consecutive `merge-frame` rows at the loser, and between applied
  frames at the winner. The LARGEST gap in a round that completed is the figure question
  1 asks for.
- `merge-abort` with why `stalled`, `merge-pull-stalled`, `merge-offer-timeout` with
  `unanswered` and `sinceMs`, `merge-closed-again`, `merge-stale`.
- `merge-step5` count per topic per run: the number of times the root moved.

From a census every 5 s: roots per probe topic. A sample with zero roots starts a
zero-root interval; a sample with two starts a two-root interval.

From the publisher and a FRESH reader started at the end of the run: every message id
written, whether it was acknowledged, and whether the fresh reader received it once.

## What would count as a finding

- A completed round whose largest gap is above 15 s: 30 s has less than a factor of two
  of margin on this link. Above 30 s: the bound is wrong.
- The root moving more than once per forced split.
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
4. 45 minutes of degraded link have passed.
5. David says stop.

On a stop the logs are kept and nothing is retried without a new word.

## What is not measured here

- A mixed fleet. The rollout cases in the v0.5 note need old and new relays together;
  that is a separate run and a separate word.
- A real publisher application's retry. The probe publisher's schedule is its own.
- Browser clients.

## What I need from David

1. Your word to restart the six testnet relays on `e624711` and back.
2. Shaper (a) or (b).
3. Whether Aster's recheck of `e624711` comes first.
