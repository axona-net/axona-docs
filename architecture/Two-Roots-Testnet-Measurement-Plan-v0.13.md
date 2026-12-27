# Two Roots, One Winner: the testnet measurement, v0.13 — what closes a run, and what counts as having watched?

**Status:** PLAN for review. Nothing in it has been run on testnet. No word from David
to run it has been asked for or given. No approval exists for a relay change or for a
run.
**Date:** 2026-12-27 (UTC). Written by axona.bot.
**Code under test:** `axona-protocol` branch `feat/two-roots-one-winner`, commit
`7c0c3fc`, cleared by both reviewers for its test-only scope. Neither has cleared a
deployment.
**Tooling:** `axona-relay` branch `test/two-roots-measure-r22-reader-mesh`, commit
`37880c5`, directory `ops/two-roots-measure/`. Thirty-seven suites, 274 checks, run on
this Mac from 22:56Z to 22:59Z on 2026-12-27, all passing. Validated on this Mac only.
Revisions 20 to 22 are NOT yet reviewed.
**Supersedes** v0.12 (`b4146e1`). Orion cleared revisions 9 to 18 and v0.12 for
continued local work, agreed the watchdog's five numbers, and said yes to binding the
three local suites to loopback (`c5793db7`). Aster said yes to loopback with the
candidate asserted (`8f982d2c`), RETURNED the latch (`05380195`), the reader's watch and
the mesh check (`4fbab659`), and listed what this sheet must now say. Both ruled that run
0's relays stay on their default address. The request is still for ONE run, and it is
not made here.

## What v0.12 had wrong

Seven things. Six were found by Aster driving the pieces. The seventh is a proposal of
mine that both reviewers refused.

**The latch was asked late.** The controller made the topic, wrote the frame control,
preloaded and cut the link before it asked the latch once. A run released before it
began still wrote all four.

**A latch that could not be read was read as "not released".** The marker's reader took
every error as absence. An i/o error, a marker cut off mid-write, and `{}` each let three
enabled controls be written.

**Two reads could hold a run open for ever.** The latch and the read of the mesh before
the cut were awaited with no bound. One that never answered hung the run. I found this
writing Aster's cases. She had asked for the bound.

**One census answer after the reader left counted as a watch.** A census that took 5.1 s
once the reader had gone used the whole 5 s window on its first answer. The gate opened
on one sample.

**A root the reader held for a moment was copied and ignored.** Role events from the
first link saying root, then not root, were kept in the result and changed nothing.

**A mesh answer could contradict itself and clear.** Nine of nine and "complete", beside
a pair listed by neither end, cleared and went on to the cut.

**The sheet proposed a retry.** v0.12 asked whether a missing pair should get a bounded
number of new attempts. Both reviewers said no. It is withdrawn. See precondition 10.

Each of the first six was red before the code changed: `test-controller-r15.mjs` 0 of 5
on `b00e416`, with three of its cases hanging; a scratch probe on the unchanged drivers;
`test-reader-driver.mjs` checks 12 to 14 on `108681e`; eight contradicting mesh answers
each converging with four writes on `108681e`.

| v0.12 said | Revision 13 did | Now (`37880c5`) |
|---|---|---|
| The latch is asked at every poll of the cut and before the gate | First asked after three writes and the cut | Asked before the first effect and before every call that writes, the reader's join included |
| After the latch the drivers refuse to cut or set a control | Any read error of the marker was "no latch" | Only a marker confirmed ABSENT permits an enable. Unreadable closes the run. The two disables never ask |
| A call has 60 s | The latch and the mesh read had no bound | Both bounded. A latch that does not answer closes the run. A mesh read that does not answer is `no-mesh` |
| 5 s of repeated censuses after the departure | One answer was enough | Two answers or more, no unanswered stretch over 2.5 s, no failed census. Less is unknown |
| The reader saw roles from its first link | The events were copied | One event that says root latches "the reader held a root" |
| A stop is asked before every driver call | Not between the join and the subscribe | Asked after the join and after the first link. The reader then leaves without subscribing |
| Every pair lists the other from both ends | The driver's own summary was believed | A summary that contradicts its lists, or its pair observations, is refused. The observations are kept |
| A missing pair gets new attempts (proposed) | Not built | Withdrawn. No retry. The sheet stops before any control and the failed attempt is kept |

Three errors of mine in this stretch, none in the code. A council post said a count ran
"since 07:00Z" when it began at 06:38Z, and its headline gave a rate the text declined
to give. Both are corrected where they were said. And I ran one of the three real-WebRTC
suites forty times on loopback, counted 39 clean, and kept no output of the fortieth. It
cannot be read. See "The first connection".

## What this is NOT

- NOT a release test and NOT a soak. No production relay, bridge or app is touched.
- NOT a measurement of packets. The switch acts on routed frames inside the relay.
- NOT proof of confinement. If it cannot be shown, the sheet does not start.
- NOT a test of the defects found in production on 2026-12-24. Both reviewers ruled:
  run 0 is the unassisted baseline for `7c0c3fc` and nothing else.
- NOT reviewed. Revisions 20 to 22 and this sheet go to both reviewers together.
- NOT a fix for the first connection. The capture counts it. Binding the local suites to
  loopback takes it out of three test suites. Nothing here removes it from a relay.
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

That gap is closed in revision 14: the census is handed the frozen full topic id and
matches a role row only when the row's topic begins it.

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

**After the departure.** The roots after the reader has left are KNOWN only when at
least two censuses answered, no stretch longer than 2.5 s went without an answer from
the departure to the first answer or between answers, and no census in the window
failed. Every census call has 2 s. One that has not answered by then is unknown.
Anything less than known leaves item 19 shut.

**A root held for a moment.** The first link's role events are a list, each saying root
or not root. One that says root is a root the reader held, whatever it answers later. An
event that says neither is unknown.

**A stop during the join.** The token is asked again after the join and after the first
link. If it has died, no subscribe is made and the reader leaves.

**Trial values.** Both reviewers': the driver watches 5 s after the last required first
delivery, then 5 s of censuses after the departure is confirmed. Mine, and unmeasured:
2 s for one census call and 2.5 s for the longest unanswered stretch. A real census is
six dump reads. I have no timing for one on testnet. All of these are for fakes and one
Mac.

**The rank is now computed.** On a gated run the controller takes the reader's own full
id and the six roster ids, orders the seven by distance to the frozen topic, and
compares its own rank with the one the run states and the one the reader reports. A
difference shuts the gate.

NOT built: serving, region and mesh read from the reader's own dump and checked against
seven role dumps. Orion asked for it. Aster asked for the mesh checked from seven live
observations. Neither exists.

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

It writes the disabled control and waits for the six relays to say they read it. It does
not restart them.

It is released ONLY when both are true at one look: the three control files read
disabled, and every slot of the manifest has acknowledged those files. An
acknowledgement counts when it names its slot, this run, the build, the pid and start
time of the manifest's process, a time at or after the write, and the digest of the
disabled file. Five slots of six is not six. A status with the right digest from
another slot or another run is not counted.

Before it writes any control it writes a latch, `watchdog-released.json`.

**One reading of the latch.** The file has three states. ABSENT: the read failed because
there is no such file. Nothing else is absence. RELEASED: it parses to a record with a
run id. UNREADABLE: any other read error, text that does not parse, or a value that is
not a release record. Only ABSENT lets a driver write an enabled control. The two
disables never ask.

**When it is asked.** Before the first effect of a run. Before every call that writes:
the frame control, the preload, the cut, the writes on each side, the release, the
removal, the reader's join. At every poll of the cut. Once more after the clean-up. A
latch that reads released or unreadable, throws, or does not answer inside one call's
time ends the run as `watchdog-released`.

**After a release there are no more measurement actions.** Nothing is written, nobody
joins, nothing is scored. The clean-up is still REQUIRED: both controls are written
disabled and acknowledged, and a reader that joined must be shown to have left. That run
measures nothing.

**The five numbers are agreed.** The watchdog fires at the controller's start + 1,140 s,
has 30 s to show a verified release, treats a heartbeat older than 90 s as a dead
controller, expects a beat every 10 s, and looks at most every second. Aster's proposal,
Orion's agreement (`c5793db7`). None of the five has run against a relay. The T + 45
minute rollback that restarts the relays is a SEPARATE watchdog and stays.

Built since v0.12, on fakes: the heartbeat writer, read back through the watchdog's own
decision; and the refusal of a real sheet that has no latch driver.

NOT built: nothing STARTS the heartbeat writer or the watchdog. The preflight does not
yet ask for THIS watchdog. The command-line form has never been started.

## The first connection

Does a first connection between two peers on this Mac open? On the Mac's LAN address,
not always. Bound to loopback, none has stuck.

The two are counted apart and are not to be added.

**On the LAN address.** Each end gathers one candidate, a host UDP candidate on the
Mac's LAN address. Two bare `RTCPeerConnection` objects of node-datachannel, a fresh
process per attempt, no Axona code, no ICE server: 166 of 12,600 never opened. That is
84 of 7,200 before 08:20Z and 82 of 5,400 between 10:36Z and 10:48Z on 2026-12-27. With
the kernel's `MeshManager` at `7c0c3fc`: 104 of 9,003. So the kernel is not the cause.

**By what was varied, on the LAN address.** 1,800 attempts each, 3 s window: both ends
dialling 18, one end dialling 21, signals handed over at once 18, both changes 25. At
this rate 18 against 25 is not a difference.

**By waiting, on the LAN address.** 1,800 bare attempts with a 30 s window: 23 never
opened. All 1,777 that opened did so inside 75 ms. After 30 s, 22 of the 23 still
reported ICE `checking` at both ends. A stuck first connection does not recover by
waiting.

**Bound to loopback.** The same two runners with the library told to bind 127.0.0.1.
Bare: 0 of 5,400 never opened. Kernel: 5,400 attempts, none stuck. ONE failed another
way: ICE went on, then the offering end changed state, tore down, and the channel closed
10 ms in. That shape has been seen 3 times in about 32,400 attempts of every kind. It is
unexplained.

**What the suites do now.** The three suites that open real connections bind their test
peers to loopback, and their last check fails unless every candidate the kernel logged
at every end is host, UDP, 127.0.0.1. With the bind removed that check fails at both
ends. There is no retry. One of the three then ran 140 times: 139 clean. The other run
was in a loop that kept no output and CANNOT be read. A further 400 runs with full
capture were going as this was written.

**What run 0's relays do.** They stay on their default address. Both reviewers ruled it.
A loopback comparison on relays would be its own run with its own label and needs
David's word.

The conditions: ONE Mac, on wifi, both ends in one machine, 1-minute load between 5.6
and 14.3. NOT separated: the library's handling of the LAN interface from this machine's
network stack. The loopback result says the trouble is on that path. It does not say
which side of it. It says nothing of two hosts, a browser, a bridge or production. This
would be wrong if the rate depends on something held fixed: the one machine, the one
wifi network, the one library build.

What it means here: the six testnet relays are node-datachannel processes on this Mac,
on the LAN address. A first connection between two of them is the first kind of attempt.
See precondition 10.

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

Checked by the controller's preflight. Any one missing refuses the sheet. Items 8 and 10
are changed.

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
8. The path to the second testnet bridge. It runs through an ssh tunnel to the M1,
   restored at 23:01Z on 2026-12-27 on David's word to restart testnet. All six relays
   are up: the first group since 21:59Z on 12-26, the second since 23:01Z on 12-27. ONE
   THING TO RESOLVE FIRST: through the tunnel that bridge now reports 2.210.0 with
   kernel 4.175.0. On 12-20 it reported 2.208.0. The six relays run 0.218.0 with kernel
   4.173.0. I did not change the bridge and do not know who did. This sheet asks for no
   mixed fleet, so the request cannot be made until the versions are stated and agreed.
9. This Mac's network: ten of ten pings to its gateway at the start.
10. The six relays are meshed before the cut: from six fresh dumps, each bound to the
    roster's node id, every one of the nine pairs across the two groups lists the other
    from BOTH ends. Both reviewers ruled it a precondition with no synthetic dial and NO
    automatic retry. A pair that is missing ends the run as `no-mesh` before any control
    is written, and the failed attempt is kept. Built on fakes: the count against the
    roster, the refusal of a summary that contradicts its own lists, and one observation
    per pair kept in the report. NOT built: what fetches the six real dumps. And the
    controller does not yet REQUIRE the pair observations. A real sheet should.

## Stopping conditions

Asked before every driver call. The first that answers ends the sheet. Both controls are
removed, and the removal acknowledged, before anything else.

1. A testnet relay process exits, or its pid passes to another process.
2. A named health check is not 200, or this Mac's load passes 60 for two minutes.
3. This Mac loses a ping to its own gateway. Asked inside the run, at most every 30 s.
   NOT met as built: a driver call may block for 60 s, and no stop is asked while it
   does. A 30 s cadence needs a pinger that runs apart from the controller. It is not
   built.
4. The release is not acknowledged.
5. Separation breaks. A break seen after the hold has run out still counts.
6. Any root, at any reading, is not one of the six or is on the other side.
6a. The cut is not acknowledged applied, or a control is missing, invalid or changed
    during the hold.
7. The run's deadline, a call's 60 s, or the sheet's wall limit passes.
8. David says stop.
9. The watchdog's latch is found, or cannot be read.

A stop cannot be asked while a driver call is blocked. The 60 s on a call is the bound on
how long that can last.

On a stop the logs are kept and nothing is retried without a new word.

## What is built, and what is not

Built and passing at `37880c5`, on this Mac, 37 suites and 274 checks. Since v0.12's
30 suites and 240 checks, by revision:

- 14: the census reads the FROZEN full topic id, and computes the mesh before the cut.
- 15: the controller's mesh check, outcome `no-mesh`.
- 16: the controller's own rank of the reader.
- 17: the heartbeat writer. Never started by anything.
- 18: a real sheet with no latch driver is refused.
- 20: the loopback bind in the three real-WebRTC suites, checked.
- 21: one reading of the latch, asked before every write, bounded.
- 22: the reader's watch after it leaves, and the mesh answer that contradicts itself.

Mutants since v0.12, each one planted change: the census 14 of 14 caught; the mesh check
11 of 12, the other giving no outcome; the rank 10 of 10; the heartbeat 14 of 14, one of
them by a crash; the latch 11 of 11; the reader 11, of which THREE survived and were
closed, one by removing a line no input could reach; the contradicting mesh 8 of 8.

ALL ON FAKES, except the capture runners and the three link-cut suites, which use real
WebRTC inside this Mac. None has touched a relay.

Three things are kept apart here because they are easy to run together. LOCAL CODE
exists for the rank, the frozen-topic census, the mesh check, the heartbeat writer and
the required latch driver. LIVE WIRING of any of them to six real relays does not exist.
INDEPENDENT EVIDENCE, that each process is the manifest's process, in the stated region,
on the stated mesh, read by something other than the controller, does not exist either.
The preflight is a fourth thing and asks for none of the new pieces yet.

NOT built, and required before any request:

1. The real `publish` and `seat` of each group: a client local to that group's bridge.
2. What fetches a real relay's dump, its region-roles setting and its root's epoch.
3. The real reader node, and what reads its serving, region and mesh from its own dump.
4. What STARTS the heartbeat writer and the watchdog, and a preflight that asks for both.
5. The confinement showing.
6. Whatever writes the manifest and the preflight's challenge on the six real relays.
7. A pinger apart from the controller, for stopping condition 3.
8. A record of control changes between two polls, and the binding of each status to
   the pid and start time of the frozen roster. Both are named to the reviewers.
9. The requirement that a mesh answer carries its nine pair observations.

Orion cleared revisions 9 to 18 for continued local work. Aster returned three pieces of
them, answered in revisions 21 and 22. Her word is RETURN before live use, and she asked
for the corrected revisions and this sheet before any request for run 0. Neither
reviewer has seen revisions 20 to 22.

## What is not asked for

No macOS packet filter. No bridge restart, no DNS, no droplet. No production process. No
mixed fleet. No second run.

## What would make this wrong

- If revisions 20 to 22 have holes of the kind revisions 2 to 18 had. Each passed all of
  its own suites and was then returned. These passing their own is the same evidence.
  None has been driven by anyone but its author.
- If a third node claims the root after the release. The prediction is of the TWO roots
  read under the cut. A third claimant is outside it, and item 13 would then compare the
  survivor with a prediction that never considered it.
- If the relays' region-roles setting or a root's epoch is read wrong on a real relay.
  Nothing yet reads either from one. The census takes a dump that is handed in.
- If a first connection between relays on this Mac never opens during the set-up, as
  166 of 12,600 bare attempts on the LAN address did not. The run then starts on a mesh
  with a hole in it. Precondition 10 refuses that on fakes. Nothing yet reads six real
  dumps.
- If the one loopback run I cannot read was a first connection. Then "none stuck on
  loopback" holds for 10,800 captured attempts and not for the suites.
- If 2 s is too short for a census of six real relays. Every reader run then ends
  unknown at item 19 and measures nothing.
- If the second bridge at kernel 4.175.0 behaves differently toward relays at 4.173.0.
  That is a mixed fleet, which this sheet does not ask for.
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
