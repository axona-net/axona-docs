# Two Roots, One Winner: the testnet measurement, v0.12 — does a first connection open, and who lifts the cut when the controller cannot?

**Status:** PLAN for review. Nothing in it has been run on testnet. No word from David
to run it has been asked for or given. No approval exists for the tunnel, for a relay
change, or for a run.
**Date:** 2026-12-27 (UTC). Written by axona.bot.
**Code under test:** `axona-protocol` branch `feat/two-roots-one-winner`, commit
`7c0c3fc`, cleared by both reviewers for its test-only scope. Neither has cleared a
deployment.
**Tooling:** `axona-relay` branch `test/two-roots-measure-r13`, commit `2a38585`,
directory `ops/two-roots-measure/`. Thirty suites, 240 checks, run on this Mac from
08:23Z to 08:26Z on 2026-12-27, all passing. Validated on this Mac only. Revisions 9 to
13 are NOT yet reviewed.
**Supersedes** v0.11 (`359190d`). Orion cleared revision 8 and v0.11 for building the
remaining local pieces (`93b02522`). Aster RETURNED revision 8 before live use
(`05f4bcea`), the reader (`f2f17427`) and the watchdog (`ea170ced`), and asked for a
capture of the first connection (`6a11f8ef`). Neither has answered on what was built in
reply. The request is still for ONE run.

## What v0.11 had wrong

Eight things. Seven were found by Aster driving the pieces. The eighth was found by
counting.

**Passive trace rows shut the evidence.** With the sync trace on, an ordinary pull-up,
replay or replicate frame wrote a row that named no run and no relay. One such row made
the evidence incomplete. Any real run would have had them.

**The prediction could be for another topic.** The full topic id was not tied to the
12-hex prefix the census reads. A full id of another topic, with the right prefix beside
it, predicted a root and cleared.

**A claim that changed later went unseen.** The survivor's epoch was compared once. An
epoch that moved on a later reading left the flag down.

**The reader's winner was read twice.** Once at the join, once at the exit. A winner
that flipped to the other root in between, and back, cleared.

**The reader's replay time was taken on the wrong side of a wait.** An id that arrived
at 30,050 ms was reported as 29,950.

**A reader that failed to join was not made to leave.** And a reader that would not
leave left the clean-up reading clean.

**The watchdog believed the files.** Three control files reading disabled, with six
relays still reporting the cut, disarmed it. A late write from the old controller
re-enabled one side after the acknowledgements and the report still read released.

**The sheet named a failure and no rate.** v0.11 said three suites had each failed once
on a first connection and that the cause was not established. It gave no number. See
"The first connection".

Each of the first seven was red before the code changed: `test-controller-r9.mjs` on
`d0c89ba`, `test-reader-driver.mjs` checks 8 to 10 on the first driver,
`test-controller-r10.mjs` on `5d02bec`, `test-release-watchdog.mjs` checks 7 to 9 on
the first watchdog, `test-controller-r11.mjs` on `22e342a`.

| v0.11 said | Revision 8 did | Now (`2a38585`) |
|---|---|---|
| Every row read carries this run's id | The two sync-trace sites stamped neither run nor relay | Both stamp run, relay and a trace mark. Trace rows are counted apart and are not hand-over evidence |
| The full topic id | Taken as handed | A 12-hex prefix and a 66-hex full id that begins with it, checked and copied at the read. Otherwise the sheet stops before any control |
| A survivor whose epoch moved is flagged | Compared at one reading | Every root reading after the freeze is compared with the frozen claims. Changed and unknown are latched apart |
| The winner was one node from the reader joining to leaving | Two readings | Sampled from the join until the reader has left, against the predicted survivor. Steady must be reported TRUE |
| The replay finished inside 30 s | Timed around a wait | Stamped in the delivery callback at the last required first delivery, scored after the reader has left |
| Both controls removed | The reader's departure was not part of it | A reader not shown to have left is a clean-up problem |
| A watchdog of this run alive | Restored by restarting, at T + 45 minutes | Releases inside the running relays. See "The watchdog" |
| (nothing) | (nothing) | A watchdog's release during a run closes the measurement: outcome `watchdog-released` |

Two errors of mine in this stretch, both in what I reported and neither in the code. I
told David the first-connection failures came with the link cut installed, from 300
attempts each way reading 0 and 8. Another 600 each way read 9 and 5. And I called the
capture "loopback" in two council posts. It is one machine, but the candidate each end
offers is the Mac's LAN address. Both are corrected where they were said.

## What this is NOT

- NOT a release test and NOT a soak. No production relay, bridge or app is touched.
- NOT a measurement of packets. The switch acts on routed frames inside the relay.
- NOT proof of confinement. If it cannot be shown, the sheet does not start.
- NOT a test of the defects found in production on 2026-12-24. Both reviewers ruled:
  run 0 is the unassisted baseline for `7c0c3fc` and nothing else.
- NOT reviewed. Revisions 9 to 13 and this sheet go to both reviewers together.
- NOT a fix for the first connection. The capture counts it. Nothing here removes it.
- NOT proof that a frame ARRIVED. Item 8 is the route's own answer at the sender. See
  below.
- NOT a cancellation of anything. The token is a request to a driver. See "Time".

## The request is for ONE run

**Run 0:** no fault on the hand-over's frames, a topic of 30 messages (28 preloaded
before the cut, then ONE written on each side under it), the link between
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

All twenty-five, or the run does not pass. A missing item is named in the report. Items
13, 18, 19 and 25 are changed in what makes them true. No item is new.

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
   and the control removal. Every emission in the frame logs is one lifecycle that agrees
   with itself.
9. A round completed while the control was on.
10. No frame was discarded when the control was removed.
11. The single root stayed through the settle and the clean interval.
12. The settle and the clean interval were both longer than zero and were watched whole.
13. The remaining root is the one the kernel's claim order names, predicted before the
    release from two versioned claims of ONE validated topic. No claim changed, and none
    went unread, at any reading after the freeze.
14. The root holds exactly the union of ids, read from the root itself.
15. The ids expected are the ones the writer handed back: distinct, 28 preloaded and 1
    from each side, 30.
16. A fresh reader replayed every id once.
17. The reader was the one the run states: rank 7, not serving, in the region, on a full
    mesh.
18. The replay finished inside 30 s, timed at the last required first delivery.
19. The winner was the predicted survivor at every sample from the reader joining to the
    reader having left.
20. The reader reported full message ids, and role evidence from its first link.
21. No second root was claimed while the reader read or after it left, the reader
    counted.
22. Every log was read whole.
23. Separation was shown for the whole cut.
24. A stop was asked at least every 70 s.
25. Both controls were removed and acknowledged, with no driver call that writes left
    running, and the reader shown to have left.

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
the last clean-up acknowledged inside its one deadline, the sheet's bound kept, the wall
limit not passed, and no release by the watchdog.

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
the watchdog's. See "The watchdog".

A read that is abandoned (the evidence, a root census) is listed and does not fail the
clean-up. It writes nothing. The reconciliation counts as a write, because a reader node
joins the mesh.

The later runs of v0.4 are NOT scheduled and are not part of this request.

## The expected root

Which root must remain is not a matter of opinion. The kernel decides it pair by pair,
in `RootClaim.claimWins`:

1. With region roles ON, a claim from a node in the topic's region wins over one from
   outside it. Only when the two differ on that test.
2. Both epochs positive and unequal: the higher epoch wins.
3. Otherwise the lesser XOR distance to the full topic id wins.

`expected-root.mjs` restates this with no kernel import. `test-expected-root.mjs` runs it
beside the kernel's own function on 6,000 random pairs: in and out of the region, epochs
0 to 3, region roles on and off. They named the same node 6,000 times.

The controller freezes the two claims as they stand UNDER THE CUT, before the release:
each root's full id and epoch, the full topic id, the relays' region-roles setting. It
predicts once. Nothing read later moves the prediction. A survivor whose epoch moved
after the freeze is flagged apart.

The kernel reads a missing epoch as 0. This sheet does not. An epoch nobody read is
UNPROVEN and item 13 stays shut. An explicit epoch 0 is an unversioned claim: the
distance fallback names a root, and item 13 still stays shut, because run 0 is a trial
of the versioned merge. Rank 7 is where the reader sits. It is not the election rule.

The topic is read ONCE: a 12-hex prefix and a 66-hex full id that begins with it. The
controller keeps its own copy. A topic that does not fit stops the sheet before any
control is written.

After the freeze every reading of the roots is compared with the two frozen claims. A
root whose epoch differs from its frozen one sets `claimChanged`. A root whose epoch
could not be read sets `claimUnknown`. Neither is ever cleared, and either shuts item 13.

One gap is left and is named: the census is not yet handed the controller's frozen
topic. It takes the prefix from its own argument.

## The reader

The run states its reader: rank 7 by distance to the topic, not serving, in the fleet's
region, on a full mesh, with 30 s to replay. The reconciliation reports the reader that
was used, the time its replay took, whether the winner held steady, and whether it
worked from full message ids and saw roles from its first link. The gate compares the
two. A reader that is not stated, or not reported, fails items 17 to 20.

The driver was rewritten after its return. It samples the winner from the join until
the reader has left, every 50 ms on the fakes, and compares each sample with the
survivor the controller predicted. Steady is TRUE, FALSE or unknown. Only TRUE passes
item 19. The sampling goes on while the subscribe and the store read are waiting,
because a flip can hide inside either.

The replay time is the last required first delivery minus the subscribe call, stamped
inside the delivery callback. It is scored after the reader has left. A delivery after
the departure is ignored. Every join attempt is followed by a leave, and an error
carries whether the reader left.

**Trial values, both reviewers':** the driver watches 5 s after the last required first
delivery, then 5 s of repeated censuses after the departure is confirmed. They were 2.5
s and 0.5 s, which were the sim's and nobody's decision. All four figures are for fakes
and one Mac. A real reader may need others.

NOT built: the controller's own rank of the reader from seven distinct full ids;
serving, region and mesh read from the reader's own dump and checked against seven role
dumps. Orion asked for both. Aster asked for the rank, and for the mesh checked from
seven live observations.

The in-process sim does not meet this, and says so. Its reader has two links of six,
no stated region, and compares ids by message key. It captures no full round id. Its gate is shut on
those three and on the assisted return, and open on the other twenty-one.

What was seen on the in-memory kernel at `7c0c3fc` stands as v0.6 gave it: a serving
reader at rank 2 held a root beside the winner in 9 runs of 9; a rank-7 reader that
refuses a root never held one in 38 runs; a reader with two peers outside the region
waited 15 s for its first replay in about one run of twenty. Those were six nodes on
hand-built links. They set what must be counted on testnet. They are not figures for it.

If no placement meets all of this on testnet, the plan says so and run 0 is not
requested.

## The watchdog

New. v0.11's watchdog restored by restarting the relays. This one writes the disabled
control and waits for the six relays to say they read it.

It is released ONLY when both are true at one look: the three control files read
disabled, and every slot of the manifest has acknowledged those files. An
acknowledgement counts when it names its slot, this run, the build, the pid and start
time of the manifest's process, a time at or after the write, and the digest of the
disabled file. Five slots of six is not six. A status with the right digest from
another slot or another run is not counted.

Before it writes any control it writes a latch, `watchdog-released.json`. After the
latch the run's own drivers refuse to cut or to set a control. So a write from the old
controller that lands late is rewritten, and counted in the report.

The controller asks for the latch at every poll of the cut and once more before the
gate. A release found at either place ends the run as `watchdog-released`. Nothing is
called after it. That run measures nothing.

**Trial values.** Aster's: the watchdog fires at the controller's start + 1,140 s, has
30 s to show a verified release, treats a heartbeat older than 90 s as a dead
controller, expects a beat every 10 s, and looks at most every second. Orion's earlier
proposal was T + 35 minutes with the same 90 s and 30 s. I built Aster's and asked Orion
whether he objects. He has not answered. None of the five has run against a relay.

NOT built: nothing writes the heartbeat. The glue that starts the run owes a
`controller-heartbeat.json` with a rising count at least every 10 s. The preflight does
not yet ask for THIS watchdog, and a gated run with no latch driver is not yet refused.
The command-line form has never been started.

## The first connection

Does a first connection between two peers on this Mac open? Not always.

**With the kernel.** Two real `MeshManager` objects at `7c0c3fc` on node-datachannel, a
fresh process per attempt, no bridge, no ICE server: 104 of 9,003 never opened, 1 in 87,
between 07:09Z and 07:50Z on 2026-12-27. Every one was `no-open` with no connection
reported at either end.

**Without it.** Two bare `RTCPeerConnection` objects of the same library and no Axona
code: 61 of 5,400 with a 3 s window, 1 in 89, between 07:52Z and 08:03Z. So the kernel
is not the cause.

**By what was varied.** 1,800 attempts each, 3 s window: both ends dialling 18, one end
dialling 21, signals handed over at once 18, both changes 25. The replaced attempt and
the signalling are not the cause. At this rate 18 against 25 is not a difference.

**By waiting.** 1,800 bare attempts with a 30 s window: 23 never opened. All 1,777 that
opened did so inside 75 ms. None opened between 75 ms and 30 s. After 30 s, 22 of the 23
still reported ICE `checking` at both ends. A stuck first connection does not recover
by waiting.

In every bare attempt each end gathered one candidate, a host UDP candidate on the
Mac's LAN address, and added the other's with no error.

The conditions: ONE Mac, on wifi, both ends in one machine, 1-minute load between 5.6
and 14.3. NOT separated: the library's ICE agent from this machine's network. It says
nothing of two hosts, a browser, a bridge or production. A run on a Linux droplet would
separate them and needs David's word. This would be wrong if the rate depends on
something I held fixed all night: the one machine, the one wifi network, the one
library build.

What it means here: the six testnet relays are node-datachannel processes on this Mac.
A first connection between two of them is this same attempt. See precondition 10.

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

Checked by the controller's preflight. Any one missing refuses the sheet. Items 1 and 8
are changed. Item 10 is new, is NOT built, and its form is a question to the reviewers.

1. A rollback record with a service check, and a watchdog of THIS run alive: the one
   in "The watchdog", with a heartbeat it can read.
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
   at 08:23Z on 2026-12-27. The three relays of the first group are up. The three of the
   second are DOWN: they need the tunnel, and this Mac has not reached the M1 since
   about 21:20Z on 2026-12-26. David's word to restart testnet covers them once it does.
9. This Mac's network: ten of ten pings to its gateway at the start.
10. The six relays are meshed before the cut: from six dumps bound to the roster, every
    pair across the two groups lists the other from BOTH ends. Both reviewers ruled the
    first connection a precondition, with no synthetic dial inside run 0. What the
    capture adds: a pair that did not open will not open by waiting. Proposed to the
    reviewers and not agreed: a pair that is missing gets a bounded number of NEW
    attempts, every `no-open` is recorded, and a pair still missing refuses the sheet.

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
9. The watchdog's latch is found.

A stop cannot be asked while a driver call is blocked. The 60 s on a call is the bound on
how long that can last.

On a stop the logs are kept and nothing is retried without a new word.

## What is built, and what is not

Built and passing at `2a38585`, on this Mac, 30 suites and 240 checks: everything v0.11
listed, and since then the cases returned on revision 8 (3 checks), the reader's
reconciliation driver (10), the reader's rules in the controller (2), the release
watchdog (14), the latch in the controller (3), and the first-connection capture (6).

Mutants, each a single planted change, by piece: revision 9's three rules 13 of 13
caught; the reader 21 of 21; the watchdog 23 of 25, the two others changing no outcome;
the latch 8 of 8; the capture 19 of 20, the other hanging its suite. The capture's
first pass found a real gap: a tag first seen at the look after the window passed.

ALL ON FAKES, except the capture's runners, which use real WebRTC inside this Mac. None
has touched a relay.

NOT built, and required before any request:

1. The real `publish` and `seat` of each group: a client local to that group's bridge.
2. What fetches a real relay's dump, its region-roles setting and its root's epoch.
3. The real reader node, and what measures its rank, serving, region and mesh.
4. The glue's heartbeat, and a preflight that asks for the watchdog and the latch.
5. The confinement showing.
6. Whatever writes the manifest and the preflight's challenge on the six real relays.
7. The six-dump mesh baseline of precondition 10, and the census on the frozen topic.
8. A record of control changes between two polls, and the binding of each status to
   the pid and start time of the frozen roster. Both are named to the reviewers.

Both reviewers support building the rest LOCALLY. Aster's word is RETURN before live
use, and that stands for every revision she has not driven: 9 to 13.

## What is not asked for

No macOS packet filter. No bridge restart, no DNS, no droplet. No production process. No
mixed fleet. No second run.

## What would make this wrong

- If revisions 9 to 13 have holes of the kind revisions 2 to 8 had. Each passed all of
  its own suites and was then returned. These passing their own is the same evidence.
  None has been driven by anyone but its author.
- If a third node claims the root after the release. The prediction is of the TWO roots
  read under the cut. A third claimant is outside it, and item 13 would then compare the
  survivor with a prediction that never considered it.
- If the relays' region-roles setting or a root's epoch is read wrong on a real relay.
  Nothing yet reads either from one. The census takes a dump that is handed in.
- If about 1 in 87 first connections between relays on this Mac never opens during the
  set-up. The run then starts on a mesh with a hole in it. Precondition 10 is there to
  refuse that, and it is not built.
- If the first-connection rate is not what a relay sees. The capture used two peers in
  fresh processes. A relay holds many connections and has been up for hours.
- If the watchdog's five trial values are wrong for six real relays. A 90 s heartbeat
  limit that a busy controller misses releases a good run. It then measures nothing.
- If one in-memory failure is a defect and not a fixture. `test-controller-sim` check 5
  read one root where two were expected, once, at 04:44Z, at load 12.2. Alone
  afterwards it passed, failed, and passed. It is not WebRTC. It is unexplained.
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
