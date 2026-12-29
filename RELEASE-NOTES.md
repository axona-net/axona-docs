# Axona Release Notes

Changes shipped in the protocol kernel (`@axona/protocol`) and the apps that ride
on it, newest-first and keyed to the kernel version. The currently *deployed*
build is always visible in each app's version row and at the bridge's
`/healthz`.

---

## kernel 4.177.0 → 4.177.1, relay 0.224.0, bridge 2.214.0 — a staged winner takes the root before it closes a merge (2026-12-29)

**Released on David's word ("Yes, ship the 4.177.0 defect as its own fix"; "Run the full 4.177.1 promotion once the suite passes"). Tag v4.177.1 at 71c46ce (the change is 9a26432); relay 0.224.0 at 601e5cb; bridge 2.214.0 at 1246756; axona-chat 0.129.0 at 5bef865; axona-share 0.81.0 at 222d7a5; axona-portal 0.58.0 at ced1ee6; dht-sim 0.164.0 at dce187d. Orion and Aster both asked for this order of steps while reviewing another branch (council b29d1519, 4f0c0e47). Neither reviewed this commit before release.**

When two roots of one topic merge, who tells the loser it may let go? The winner does, with `MERGE_CLOSED`. That message means: your export is safe here. On 4.177.0 one kind of winner sent it too early.

The kind: a node closer to the topic than the root, holding no root role of its own. It STAGES the round. It takes the loser's messages first and becomes root only when the round completes. 4.177.0 routed `MERGE_CLOSED` and promoted the stager on the next line. If the promotion was refused, the kernel logged it and went on. The loser had already been told to let go. It unpinned its export, and neither node was root.

What changed, in `src/pubsub/mergeMachine.js` only:

- **Promotion comes first.** `_mergeCompleteOnSub` promotes a staged winner, and only then routes `MERGE_CLOSED`.
- **The close carries the epoch the round was agreed at.** Promotion raises the winner's epoch; the loser checks the close against the epoch it handed over to. The value is captured before promotion. It is the same value 4.177.0 sent.
- **A refused promotion sends no close.** The round's record, its pins and the staging record stay. The loser's completion stays open and its export stays held.

A winner that is already root is not affected: it has no promotion to do.

Tested. `test/fence_merge_stage_promote_before_close.mjs`, 7 checks on two real managers, 3 of them red on 4.177.0: the promotion was logged after the completion; a refused promotion still sent the close; the loser closed and unpinned. `fence_cbr_3b_roleless_winner` now requires promotion before completion. Kernel `npm test` 374 of 374 on the released tree (06:02Z to 06:08Z). Relay tests exit 0; bridge tests 11 of 11, its pin check `declared = locked = installed = 4.177.1`; axona-chat 244 of 244; axona-portal 6 of 6 fences.

Not measured: how often a promotion is refused on production. No log line of a refused flip was looked for. The fix is from reading the code and from the fence, not from an incident.

Not fixed here: what restores a serving root when the promotion keeps being refused. The loser has stepped down and still holds its export. The path that brings it back at lease end is fenced for a lost close (`fence_merge_lease_end_completion_lost`); it was not run for this case.

Mixed versions. The close message is unchanged in shape and in the epoch it carries, so a 4.177.0 loser accepts a 4.177.1 winner's close and the reverse. That is read from the code. No mixed-version run was made.

Where it runs, each read back on 2026-12-29. Testnet bridges B1 and B2 serve 2.214.0 / 4.177.1 from 06:14Z. Both production bridges answer ok on 2.214.0 / 4.177.1 at 06:15Z through their public names; the token-gated fields of `/healthz` were not read. Relays, 48 of 48 on 4.177.1 and relay 0.224.0 by the fleet collector at 06:23Z, one connected component, no topic with two roots among them: axona-linux 5, axona-win 20 alone (`RESULT=OK` in the host's transcript, `kernels=[20x4.177.1]`), four droplets 9, air 6, m1 8. axona.chat serves `index-CaVjR4An.js`, the local build's file name; the share page serves five `?v=4.177.1` tags and `APP_VERSION` 0.81.0.

Not done: the three council seats run 4.177.0 until their apps reload. The cold-reader scripts the procedure names before and after a roll were not run, by David's standing choice; the fleet collector read the relays.

---

## kernel 4.176.1 → 4.177.0, relay 0.223.0, bridge 2.213.0 — a subscriber checks a signature without a pull; a root claim announces one topic by default (2026-12-28)

**Released on David's word ("Yes, release 4.177.0 once the suite passes"). Tag v4.177.0 at 93fd752; relay 0.223.0 at 1003fbd; bridge 2.213.0 at 80a2bf7; axona-chat 0.128.0 at 59be155; axona-share 0.80.0 at 7de4a04; axona-portal 0.57.0 at 462463a; dht-sim 0.163.0 at ecf9ba5. The signature change was reviewed and cleared by Orion and Aster. The default change was not put to the council; David decided it.**

Could a subscriber tell who wrote a message it was handed? Not without asking the network again. Delivery replaces a row's `ts` and `seq` with the root's stamp, so every subscriber orders a topic the same way. Both fields are under the author's signature. `verifyEnvelope(row)` therefore answered `bad_signature` for an authentic message, and the only check was `pull(msgId)` and a verify of the pulled copy: one round trip per message.

What changed:

- **`verifyDelivered(row)`.** Every delivered message row now also carries the two values the publisher signed, `publisherTs` and `publisherSeq`, beside the root's `ts` and `seq`. The new export puts them back and checks the signature. No pull. A pulled copy has neither field and is verified as it stands, so one call serves both. Authorship is `ok && signed`; the result names `signerPubkey`. It does not say the signer is someone you trust, and it does not cover the root's stamp. Ordering is unchanged. An application that never verifies pays for two numbers a row.
- **`ANNOUNCE_NEW_ONLY` is on by default.** A node that claims the root of a new topic announces that one topic. Before, each claim re-sent the node's whole list. The option shipped in 4.150.0, off, and was set by environment on the relays and bridges. It changes what the SENDER lists, so a browser, an application or anyone else's node left at the default still sent its whole list. `ANNOUNCE_NEW_ONLY=0` turns it off. A receiver needs no change; a network with some nodes on and some off works, and gains only from the nodes that have it on.

Nothing else. axona-chat 0.128.0, axona-share 0.80.0 and axona-portal 0.57.0 are the new pin and no other change; axona-chat 0.127.0 (presence removed, a notice when the network ends a topic) went out earlier the same day on 4.176.1.

Tested. `test/fence_verify_delivered.mjs`, 35 checks on real peers, and `test/fence_verify_delivered_relay.mjs`, 11 checks through a relay that replays to itself and to a subscriber below it; both fail with the change removed. `test/fence_announce_new_only.mjs` gained four checks of the default, the option and the environment override. Kernel `npm test` 373 of 373 on the released tree (19:50Z to 19:56Z). Relay, bridge (11), chat (244) and portal (6 of 6) tests passed on the new pin. The simulator's vendor sync failed its `buildAxonTree localize` smoke on the first run and passed every gate on the second; that flake is known and its cause is still unconfirmed.

What is measured about the default, and what is not: on testnet, three hosts in one region and about 3,041 publications a run, a one-core bridge stalled in 3 of 3 runs with the option off and in 0 of 6 with it on (the 4.150.0 entry). Three runs a side on one small mesh. Nothing was measured for this release with browsers or applications newly carrying it.

Where it runs, each read back on 2026-12-28. Testnet bridges B1 and B2 serve 2.213.0 / 4.177.0 from 20:01Z. Both production bridges answer ok on 2.213.0 / 4.177.0 at 20:10Z through their public names; the token-gated fields of `/healthz` were not read. Relays, 48 of 48 on 4.177.0 by the fleet collector at 20:09Z, one connected component: axona-linux 5, axona-win 20 alone (`RESULT=OK`, `kernels=[20x4.177.0]`), the four droplets 3, 2, 2, 2, then air 6 and m1 8. No host dropped below its count. axona.chat serves the bundle built here; axona-share's page reads five `?v=4.177.0`. `ops/release.sh check 4.177.0` printed COMPLETE at 20:16Z.

Not done: the council seats have not reloaded and run the kernel they started with. The programmer guide still tells applications to pull and verify; its correction follows. The cold-reader scripts the procedure names before and after a roll were not run, by David's standing choice; the fleet collector read the relays.

---

## kernel 4.176.0 → 4.176.1, relay 0.222.0, bridge 2.212.0 — the standard library's message module can be imported from its front door (2026-12-28)

**Released on David's word ("Ship the 4.176.1 patch first"; asked how far, "Full promotion now"). Tag v4.176.1 at 4759a83; relay 0.222.0 at 5b89c40; bridge 2.212.0 at 942d66f; axona-chat 0.126.0 at af4b168; axona-share 0.79.0 at 31c1488; axona-portal 0.56.0 at f1e3fe6; dht-sim 0.162.0 at a25fd45. NOT reviewed by the council before release: the change is one export line, two error strings and five comments, found by an audit of the programmer guide the same night.**

Could an application import the message helpers the way the library's own header said? No. `std/index.js` listed `message` among its modules and re-exported the other four. `import { makeMessage } from '@axona/protocol/std'` failed. The publish-size error told its reader to import `@axona/protocol/std/chunk`, a path the package's exports map does not resolve; only `…/std/chunk.js` does.

What changed:

- `@axona/protocol/std` now exports `makeMessage`, `readMessage`, `readSender` and `MESSAGE_FORMAT`.
- Every `@axona/protocol/std/<module>` the kernel names, in error text and in comments, ends in `.js`.

Nothing else. No wire frame, no handler, no default. A 4.176.0 node and a 4.176.1 node differ in the version string they print.

Tested: `test/smoke_std_message.mjs` gained six checks, five of them red on 4.176.0. One of them resolves every std specifier named anywhere in `src/` and `std/`, so a bad path in a future error message fails the suite. Kernel `npm test` 371 of 371 (05:47Z to 05:53Z). Relay, bridge, chat (227) and portal tests passed on the new pin.

Where it runs, each read back on 2026-12-28. Testnet bridges B1 and B2 serve 2.212.0 / 4.176.1 from 05:58Z. Both production bridges answer ok on 2.212.0 / 4.176.1 at 06:00Z through their public names; the token-gated fields of `/healthz` were not read. Relays, 48 of 48 on 4.176.1 by the fleet collector at 06:08Z: axona-linux 5 (06:01Z to 06:02Z), axona-win 20 alone (`RESULT=OK`, status `kernels=[20x4.176.1]`), the four droplets 3 + 2 + 2 + 2, air 6, m1 8, in that order so that the hosts rooting the standing topics rolled last. After the roll each standing topic had one root among readable relays with its cache carried over, and no topic had two roots among 31 rooted. The droplets' running kernel is INFERRED from the roll's gate; their status row reads "kernel unknown". axona.chat serves the bundle built locally (`index-DGuPqQFJ.js`); axona-share serves five `?v=4.176.1` and `APP_VERSION` 0.79.0; the simulator's legend reads 0.162.0. `ops/release.sh check 4.176.1` printed COMPLETE at 06:12Z.

Not done: the council seats have not reloaded and run the kernel they started with. Howard has not been told. The cold-reader scripts the procedure names before and after a roll were not run, by David's standing choice; roots were read from the fleet collector.

---

## kernel 4.175.0 → 4.176.0, relay 0.221.0, bridge 2.211.0 — a node may leave on purpose, and four smaller things about who owes what (2026-12-28)

**Released on David's word ("Let's do a full release"), with the four pieces chosen by him from a list that stated each one's caveat. Tag v4.176.0 at 0e14515; relay 0.221.0 at fecabb7; bridge 2.211.0 at 3b10efc; axona-chat 0.125.0 at 67af23d; axona-share 0.78.0 at 0407a2b; axona-portal 0.55.0 at 928cd25; dht-sim 0.161.0 at 2f1143a. Each piece was reviewed alone on 4.175.0 by Aster and Orion; both cleared the merged tree after the tag. `ops/release.sh check 4.176.0` printed INCOMPLETE with 10 rows at 02:37:01Z, before the first step, and COMPLETE at 03:15:26Z. THE PROMOTION IS PARTIAL: five relays on one host were not rolled. See the end.**

What should a node do when the device under it is about to stop it? Until now, nothing: a hidden tab or a phone under memory pressure was frozen with its connections open, and its peers found out by timeout. From 4.176.0 a client can leave first and come back as a new node.

What it is NOT: a change to relays or bridges, which never hide. It is NOT a reconnect that keeps the old transport id: the node that returns is a new one. And it is NOT a kernel that reads the browser. The kernel reads no user-agent; the application's environment tells it.

Four pieces, each ON by default.

**A node leaves on purpose (environment-gated disconnect, revision 8).** The kernel's `std` library gains a session, a monitor and a desktop check. A hidden tab leaves at once; a desktop browser waits 30 s first. A node under runtime stress leaves and returns. A child that leaves tells its readers and its parent. A connect that is cancelled leaves nothing behind, and a rejection is released only on positive word that it closed: an unknown closure holds its slot. axona-chat 0.125.0 is the first application to use it. Cleared by both reviewers on LOCAL tests. Its testnet baseline was never run, and nobody has yet watched a phone leave and return on production.

**A backup that also reads keeps what it read (obligation hand-over, revisions 4 to 6).** A backup holding only deletion records hands them to the next root and ends when that root lists them. Three faults in who owned a record: the same generation as both appointer and upstream was one owner where it is two duties; a record granted at one epoch was not counted after a renewal at the next, so a notice listing only the newer records ended the role with the older one in it; and a deletion delivered by an upstream that names no generation had no owner, so the end of the appointment took it and a late body came back. Each now has its own owner key. A grant that does not list a record does not end it.

**A pull for a round closed long ago is refused by its age.** The guard that refuses it is inclusive at the offer timeout, as the sweep that closes an offer is. A forgotten round of exactly that age got through before.

**A backup says whose backup it is.** A role row carries `backupOf`, the node the role last took a replica from, and the relay's health dump carries it. Diagnostic only. It names the sender a backup reports. It does not prove that node is still root. On its first reading after the roll it showed that the node replicating #council to a relay backup was a council seat, where I had said the root must be on a host I could not read.

Tests: the kernel suite is 371 of 371 on the merged tree. The disconnect merge conflicted only in the two generated registration manifests; regenerated, they differ from the disconnect branch's own by three sites each moved one line. On other heads the same day one fence, `fence_bridge_return_peer`, failed 1 check of 90 in 2 of 6 full runs and passed 66 of 66 alone; the runner did not keep the failing check's name. Cause unconfirmed. Relay tests exit 0; bridge tests 11 of 11 in the last suite; chat 227 tests; portal 6 of 6 fences.

What nobody has reviewed: the four together, before the tag. Aster ran 514 checks in 13 suites on the tagged tree afterwards and Orion read the diff; neither found a conflict.

Where it runs, each read back on 2026-12-28. Both testnet bridges and both production bridges serve 2.211.0 / 4.176.0, the production pair through their public names at 02:52Z; the token-gated fields of `/healthz` were not read. Apps: chat 0.125.0 (served bundle `index-D9f4Hw_2.js`, the local build's name), share 0.78.0 (five tags at 4.176.0), portal 0.55.0, simulator 0.161.0. Relays, rolled by the fleet tool on David's word: four droplets (9), air 6, m1 8, axona-win 20, each host at its count; the fleet collector read kernel 4.176.0 from all 43 at 03:09Z, with one topic root each for the standing topics it could see and no topic with two.

**axona-linux: started 2026-12-28 04:47:39Z to 04:48:00Z, 5 relays on 4.176.0; the fleet reads 48 of 48.** The paragraph that stood here said the host had 5 relays on 4.175.0 and refused the operator Mac's login since its key changed. Both halves were wrong. The Mac's ssh entry dialed a fixed address that DHCP had since given to the M1, so the refusals and the "changed key" were the M1's; the entry now uses the host's name with the host key recorded for it before. On the host at 04:44Z to 04:45Z: no relay process, checkout at relay 0.220.0 / kernel 4.175.0, `fleet.sh status` 0/5. When its five stopped was not read. So from the roll at 03:02Z until 04:47Z production was 43 relays, all on 4.176.0, and no relay ran 4.175.0 beside them in that time as far as the fleet tool and the collector show. On David's word ("Yes, start the five relays on 4.176.0") `KERNEL=4.176.0 ops/fleet.sh roll axona-linux` pulled fecabb7 and grew the host 0 to 5, each open and bound on kernel v4.176.0. Read at 04:48Z: status 5/5 "5 kernel v4.176.0"; the collector 50 records, relay kernels 4.176.0 on 48; no topic with two roots among 27 rooted; `release.sh check 4.176.0` COMPLETE.

One tool reading that disagrees with its evidence: axona-win's controller ended `RESULT=OK` and its summary read 19 services on 4.176.0 and 1 on 4.175.0. That service's own log shows its newest start on 4.176.0, and the collector reads 4.176.0 from it. The status column read an older banner in a log that holds two.

---

## kernel 4.174.0 → 4.175.0, relay 0.220.0, bridge 2.210.0 — two roots that share most of their history can merge (2026-12-21)

**Built on David's word ("Let's do all of these") and released on it ("Release 4.175.0"). Tag v4.175.0 at 9866a88; relay 0.220.0 at 797803b; bridge 2.210.0 at 18efb95; axona-chat 0.124.0 at ec10229; axona-share 0.77.0 at 1af0534; axona-portal 0.54.0 at d8d95d8; dht-sim 0.160.0 at 0a4d7f3. Reviewed by Aster and Orion over seven rounds; both cleared 16e33a2, and 9866a88 adds one test to it and nothing under `src`. `ops/release.sh check 4.175.0` printed INCOMPLETE with 10 rows at 17:54:49Z, before the first step.**

Why could two roots of one topic stay two roots for good once they shared more than about 480 cached messages? When two roots merge, the loser offers what it holds and the winner first checks that it has room. Through 4.174.0 the winner added the loser's whole offer to everything it already held, so a message both sides held was counted twice. A topic's cache holds 1024 entries and 64 are kept back for writes that arrive during the merge. Two roots each holding the same 481 messages needed room for 481 + 482 + 64 = 1027, the winner refused, and it refused again on every retry.

What it is NOT: a larger cache. The 1024-entry cap, the byte cap and the 64-entry write reserve are unchanged. It is NOT a change to the wire that an older node cannot read: a 4.174.0 node on either side of a merge with a 4.175.0 node behaves as 4.174.0 did, checked in both directions.

What changes, ON by default:

- The loser's first frame lists a 128-bit key for each message it will send. The winner counts only the messages it does not already hold. The list for a full cache is 25,855 bytes, inside the 28,672-byte frame budget.
- The round is bound to that list. A frame naming a message outside it, more messages than were announced, a message twice, a message that is also listed as a deletion, or a frame of the wrong shape ends the round. The winner removes what that round added and keeps everything it held before.
- Room is one account for the whole topic. A merge frame, an ordinary write and an incoming handoff cannot spend the same space. A handoff that does not fit beside a merge in progress is refused, sends no acknowledgement, and the leaving node retries elsewhere.
- A deletion that carries a signature the winner can verify is applied at once and stands. A deletion without one is held until the merge is certain to complete, then applied in the same step as the final answer. If the merge will not complete, it is dropped and nothing is deleted.

One case is declined and stays two roots. On a metric topic, the loser holds an older snapshot and an unsigned deletion of the winner's newer one. Applying that deletion would leave the winner with neither snapshot, so the winner declines the merge and deletes nothing. The pair merges on the next attempt after the winner takes a newer snapshot: Aster ran five such pairs and all five completed, the loser stepping down, with no signature for the old deletion.

Tests: the fence `fence_merge_admission_net_new` has 55 checks and `fence_merge_latest_only_retained` has 42. Across the seven rounds 31 mutants were written, each a guard removed or put back wrong, and each failed a fence. The capacity fence is 5 of 5 and the two-way test against 4.174.0 is 7 of 7. The kernel suite is 366 of 366 at 9866a88. One test, `fence_topic_independent_routed`, failed 2 of 30 runs alone on 4.174.0 because it waited a fixed six turns for a delivery; it now waits up to two seconds and passed 30 of 30.

What nobody has done: watch two roots with a large shared history merge on the production relays. 4.175.0 runs on all 48 since 18:34Z on 2026-12-21, and the reviews and my checks of the merge itself are source and local tests.

Where it runs, each read back on 2026-12-21. Both production bridges answer ok on 2.210.0 / 4.175.0 from 18:06:53Z, verified through their public names; the token-gated fields of `/healthz` were not read. Testnet bridges B1 and B2 both serve 2.210.0 / 4.175.0. Apps: chat 0.124.0 (served bundle `index-hNE_Wif9.js`, the local build's name), share 0.77.0 (five tags at 4.175.0), portal 0.54.0, simulator 0.160.0. **David rolled the relays, and at 18:34:46Z all 48 ran 4.175.0 on relay 0.220.0, every host at its count:** air 6, m1 8, axona-linux 5, axona-win 20 (`RESULT=OK` on the host's transcript), droplets 3, 2, 2 and 2. Each relay reported its own kernel version in its dump; none is inferred. They went from 4.173.0 straight to 4.175.0, so 4.174.0 never ran on a relay. After the roll the 48 were one mesh and no topic had two roots. `#council` moved from axona-win to an axona-linux relay with 79 entries held, and `#jokes` moved to axona-win with 24. At 18:35:01Z no relay rooted the bridge directory: one m1 relay held its 50 entries without being root. That is reported as read and not explained.

---

## kernel 4.173.0 → 4.174.0, relay 0.219.0, bridge 2.209.0 — a merge on a metric topic completes when the loser offers an older snapshot (2026-12-21)

**Built on David's word ("Build the merge fix r2") and released on it ("Let's do all of these"). Tag v4.174.0 at 67df59a; relay 0.219.0 at 3539693; bridge 2.209.0 at 454c501; axona-chat 0.123.0 at c5311d5; axona-share 0.76.0 at 5dd4967; axona-portal 0.53.0 at e6a4123; dht-sim 0.159.0 at bd823ae. Reviewed by Aster and Orion over four rounds; both passed 67df59a. `ops/release.sh check 4.174.0` printed INCOMPLETE with 10 rows at 04:46:37Z, before the first step.**

Why did six metric topics each keep two roots for a day, from about 23:24Z on 2026-12-19? A metric topic, `axona:metric:…`, keeps only its newest snapshot. When two roots of one merge, the loser offers what it holds, and the winner says how much of it it kept. The loser's snapshot was older than the winner's, so the winner dropped it, as a metric topic should, and answered that it had kept none of it. The loser read that as a failed transfer, stayed root, and offered again about every 45 seconds, roughly 80 times an hour per topic. The loop ended only when the droplets reaped the idle roles at 23:24Z to 23:25Z on 2026-12-20, after 24 hours with no subscriber.

What it is NOT: a change to ordinary topics. Every new path runs only on a latest-only role, and a fence checks that an ordinary topic is unchanged. It is NOT a change to how much a metric topic keeps. It still keeps one snapshot.

What changes, ON by default:

- A superseded snapshot counts as kept when the winner still holds a newer one at the moment it answers. The entry it leaned on is pinned to that round, so it cannot age out before the round ends.
- The older snapshot reaches no child, no app and no reader. Replay, pull, the high-water and the renew floor all read the newest entry, and an app that has seen a newer value is not handed an older one.
- The sequence counter is recovered from the older snapshot only on verified ingest. Two roots number their writes on their own before a merge, so the older snapshot can carry the higher number. A relay does not move its counter from a snapshot it discards unverified.
- A merge round checks it is still open after each of its waits, so a round that timed out meanwhile neither pins nor acknowledges.
- Relay 0.219.0 and bridge 2.209.0 are their predecessors carrying the new kernel.

Tests: the fence `fence_merge_latest_only_retained` has 37 checks in fourteen scenes. Seventeen mutants, each a guard removed or put back wrong: sixteen fail the fence, and the seventeenth changes a line that runs only on an empty cache, where the old and new reads both give nothing. The kernel suite is 365 of 365 at 67df59a. Three earlier full runs on the branch each had one failure, a different test each time. One of the three also fails 1 in 30 on 4.173.0, and none of them is in the changed code.

What nobody has done: run it on a relay. The reviews and my checks are source and local tests.

Where it runs, each read back on 2026-12-21. Both production bridges answer ok on 2.209.0 / 4.174.0 from 04:58Z, verified through their public names; the token-gated fields of `/healthz` were not read. Testnet bridges B1 and B2 both serve 2.209.0 / 4.174.0. Apps: chat 0.123.0 (served bundle `index-BxmGTawB.js`, the local build's name), share 0.76.0 (five tags at 4.174.0), portal 0.53.0, simulator 0.159.0. **At 05:09:39Z the 48 production relays still ran 4.173.0, every host at its count: the roll is David's.** Until it runs, the fix is in the bridges and the apps and in no relay, and the two roots were on relays.

---

## kernel 4.172.0 → 4.173.0, relay 0.218.0, bridge 2.208.0 — a root that stepped down takes the topic back when the node it stepped down for has gone (2026-12-13)

**Built on David's word ("build the hold fix") and released on it ("Release 4.173.0"). Tag v4.173.0 at e98106c; relay 0.218.0 at f02dc74; bridge 2.208.0 at 0b8c6a1. Reviewed by Aster and Orion over three rounds; both passed e98106c.**

Why did #council have no root for five minutes on 2026-12-12, from 12:08:43Z to 12:13:46Z? A node joined, meshed directly with the root of an empty topic, beaconed as the closer node, and left. The root had stepped down for it, as it should. A root that steps down holds that decision for 300 s, so that two nodes do not trade the seat back and forth. The node it was holding for no longer existed. For those 300 s every subscribe that reached the old root was answered "step-down hold" and nobody served the topic.

What it is NOT: a shorter hold. The hold is still 300 s. It is NOT a release on silence alone: a node this root never had an open channel to may be alive across a thin part of the mesh, and for that node the hold stands as before (issue 58). It is NOT a change to a hold made by a completed merge, which is never released early.

What changes, ON by default:

- 4.173.0: the hold is released when three things are true. This node had an OPEN CHANNEL to the held root during the hold. That channel is now gone. And no fresh beacon names the held root, where fresh is 30 s, one and a half beacon periods.
- "Open channel" is the transport's own test. The first two review rounds each found a place where the code asked the neighbour list instead. That list falls back to remembered peers when nothing is connected, so it can name a node whose channel closed. The second of those places was in the helper every root decision uses, so 4.173.0 also changes this: a node no longer defers a subscribe or a publish to a closer root it merely remembers. On the kernel's own adapter the two tests differ only when no peer is connected.
- An adapter that cannot report an open channel gets no early release.
- A new log line at info, `root-hold-released`, with the topic, the held node, and how long the hold had run.
- Relay 0.218.0 and bridge 2.208.0 are their predecessors carrying the new kernel.

Tests: the new fence `fence_hold_released_on_departure` has 42 checks in thirteen scenes, among them the outage itself, a node never connected (hold stands for 90 s and expires on its own clock), a disconnect and redial under a fresh beacon (hold stands, traffic resumes to the same root), and a remembered peer with a beacon record at 10 s and at 31 s. Twelve mutants, each a guard removed or weakened: eleven fail the fence, and the twelfth is unreachable by construction, which Orion confirmed. The kernel suite is 364 of 364. Aster ran six files from an archive of the commit, 183 of 183.

What nobody has done: run it on a relay. Both reviews and my own checks are source and local tests. The first relay to log `root-hold-released` will be the first evidence from the field.

Where it runs, each read back on 2026-12-13. Both production bridges answer ok on 2.208.0 / 4.173.0 from 22:59:41Z. Apps: chat 0.122.0 (served bundle `index-BRAF4DWJ.js`, the local build's name), share 0.75.0 (five tags at 4.173.0), portal 0.52.0, simulator 0.158.0. `ops/release.sh check 4.173.0` read COMPLETE at 23:03Z. Testnet bridge B2 serves it; testnet bridge B1 was not moved and reads 2.197.0 / 4.162.0. **At 23:03:38Z the 48 production relays still ran 4.172.0, every host at its count: the roll is David's and had not started.** Until it runs, the fix is in the bridges and the apps and in no relay, and a relay is where the outage happened.

---

## kernel 4.171.0 → 4.172.0, relay 0.217.0, bridge 2.207.0 — a node with two mesh links may hold a root (2026-12-11)

**Built on David's word ("keep the gate only for nodes with less than two mesh links") and released on it ("Release 4.172.0 and tell Howard"). Tag v4.172.0 at 6f63665; relay 0.217.0 at 2d44ba4, carrying the vendored kernel 4.172.0; bridge 2.207.0 at 48d0a2e; axona-chat 0.121.0 at 36a158b; axona-share 0.74.0 at 0d062d8; axona-portal 0.51.0 at 574eb09; dht-sim 0.157.0 at ca8ce35. `ops/release.sh check 4.172.0` printed INCOMPLETE with 10 rows at 05:28:14Z, before the first step, and COMPLETE at 05:48:35Z and again at 05:59:29Z.**

Why did a subscriber in Howard's three-host region miss messages on some topics, on about half the runs? Issue 78. Since 4.110.0 a node may end a routed walk, and so hold a topic's root, only with three bound mesh links. In a region of three hosts a host has at most two links to other hosts. It reaches three only while a test node happens to be bound to it.

So the host closest to a topic, sitting at two links, declined the subscribe and handed the walk on, to the bridge or to a host that had three. That node routed by distance, and the closest node it knew was the host that had just declined. In one traced run the walk was handed back 7,866 times. The subscribe never landed. The publish then rooted on a farther host that did have three links, and the subscriber, attached nowhere, saw nothing.

What it is NOT: a change to graduation. A browser node still needs three mesh links before it leaves the bridge. It is NOT a removal of the gate: a node with one link or none still declines and hands the walk on. It is NOT a wire change, and the bridges' kernel floor stays at 4.170.0.

What changes, ON by default:

- 4.172.0: the serve floor is two bound mesh links. `serveMeshFloor` defaults to 2 and `servingCapable()` falls back to 2. David's reason: a node with two links has a way out that is not the way the message came in.
- `serveMeshFloor: 3` restores the old floor for one node.
- Relay 0.217.0 and bridge 2.207.0 are their predecessors carrying the new kernel.

The test that counts is Howard's own command from 2026-12-08, run by hand on one Mac: a local bridge, three hosts, two passes per run. On 4.171.0, 9 of 17 full-size runs failed. With the floor at 2, 4 of 4 runs were clean: 8 passes, each with 0 mismatched of 13,727. Four runs against a fault that struck about half the time leave about a 1 in 20 chance of four clean runs by luck (8 in 17, to the fourth power). Howard's run on his own hosts is the proof and it has not come back.

Tests: the new fence `fence_serve_floor_two` has 6 checks. The real web composite at 0, 1, 2 and 3 links reads incapable, incapable, capable, capable. The issue-78 topology, three hosts with the two outer ones unlinked and a bridge-region node, ends its walk at the closest host at floor 2 and at no host at floor 3. With the default put back to 3 the first check fails. `npm test` passed 363 of 363.

Where it runs, each read back on 2026-12-11. Both production bridges answer ok on 2.207.0 / 4.172.0, east from 05:45:12Z and west from 05:45:42Z. At 05:57:03Z the relays ran 4.172.0 on Air 6 of 6, M1 8 of 8, Linux 5 of 5 and Windows 20 of 20; the Windows roll transcript ends RESULT=OK. The four droplets received the kernel between 05:51:07Z and 05:51:44Z and each of their 3, 2, 2 and 2 units is active and started after it; their version is INFERRED from that. axona.chat serves the bundle built here, axona-share serves five `?v=4.172.0` tags, and the simulator serves kernel 4.172.0. axona.bot's seat restarted at 05:55:53Z from the checkout that carries 4.172.0; the other seats were not restarted. Testnet bridge B2 runs 2.207.0; B1 was not moved. Howard was told on issue 78 at 05:32Z.

After the roll, at 05:57:24Z, the relays were one mesh of 48 and a fresh reader through each bridge received the same messages on #council and on #jokes. #jokes had one root, on M1. #council had one root, on a droplet relay, the node both readers attached to; read from that droplet's own dump at 08:0xZ, root since about 05:50Z, 9 subscribers, 6 messages. CORRECTED 2026-12-11 08:0xZ: this paragraph first said no relay held #council's root and three relays held backups. Both were the bot's misreads. The droplet dumps it collects carry peers and no roles, and two of the three backup rows came from a dump file dated 2026-12-08 left in its scratch directory.

What went right this time: the simulator's sync passed every test on its first run. At 4.170.0 and 4.171.0 one test failed first and passed on the rerun.

What this does not establish. That the fault is gone on Howard's hosts: see above. Why, in two of the four clean runs, hosts read one mesh link in the last minute: both runs passed and the cause was not read. And the production bridges restarted at 05:45Z while every relay ran 4.171.0, which was the first chance to see the staggered early return on production. READ at 07:3xZ, on M1 only: its eight relays, then on 4.171.0, each logged the east bridge's `peer-leaving` at 05:45:09Z. Five drew an early return, with delays of 172,347 ms, 190,954 ms, 195,550 ms, 251,309 ms and 619,651 ms. Two logged no departure. One drew nothing and ran its regular return 8 s later, at 05:45:17Z. Of the two whose later lines were read, the one that drew 195,550 ms bound to the east bridge at 05:48:26Z, 2 s after its draw fell due, and the one that drew 172,347 ms bound at 05:48:32Z and 05:48:45Z. The 619,651 ms draw fell due after the roll stopped that relay at 05:53Z and never ran. So the stagger works on production on one host of eight relays. The other 40 relays' logs were not read.

The design note Routed-Walk-Terminals v0.6 still names the three-link floor in its fourth rule; it is corrected separately.

---

## kernel 4.170.0 → 4.171.0, relay 0.216.0, bridge 2.206.0 — a node that loses its bridge goes back early, at a time of its own (2026-12-10)

**Built on David's word ("Build the early return when a node loses its bridge, but make it staggered so that we don't have all nodes reconnecting at once") and released on it ("Release 4.171.0 and deploy everywhere"). Tag v4.171.0 at fa740b9; relay 0.216.0 at ca44f1c, carrying the vendored kernel 4.171.0; bridge 2.206.0 at 290675d; axona-chat 0.120.0 at 4b814ba; axona-share 0.73.0 at b942df9; axona-portal 0.50.0 at 39292fd; dht-sim 0.156.0 at f69b983. `ops/release.sh check 4.171.0` printed COMPLETE at 01:24Z and again at 01:56Z.**

When a bridge restarts, how long is a node without it? On 4.170.0 a node went back to a bridge only on its regular return, which runs once every 20 minutes at a phase each node draws for itself. A node could wait close to 20 minutes. The obvious fix, going back at once, sends every node that held the bridge at the same restarting bridge in the same second.

What it is NOT: a change to the regular return, which keeps its 20-minute period. It is NOT the socket redial, the separate path by which a node with fewer than three peers reconnects its bridge socket, in about 1 s on testnet. It is NOT a change to the bridge; bridge 2.206.0 is 2.205.0 carrying the new kernel. And the bridges still refuse kernels below 4.170.0. The floor did not move.

What changes, ON by default:

- 4.171.0: when a node loses a bridge it held, it schedules ONE extra return. A bridge here is an id in the bridge region 0xff, the bridge its socket is attached to, a standing bridge, or an id that answered one of the node's returns. The loss counts whether the bridge's channel dies or the bridge announces its own departure with `peer-leaving`, as it does on a restart.
- The delay is 30 s plus a draw spread evenly over 10 minutes, so it lands between 30 s and 10 min 30 s. Each node draws its own. 48 relays drawing over 10 minutes land about one every 12.5 s on average, and a given draw can still put two together.
- A second loss while one return is waiting joins it. A loss within 10 minutes of the last early return draws nothing. No early return is drawn when the regular return comes sooner. Stopping the node cancels a waiting one.
- `bridgeReturn.early: false` turns it off. `bridgeReturnStatus().early` carries the counters (lost, scheduled, ran, coalesced, cooledDown, regularSooner), and relay 0.216.0 writes them into its health dump.

The first build missed the commonest case. On testnet at 00:35Z bridge B2 restarted and its relays logged `peer-leaving` and nothing else: the departure path drops the bridge without passing the place where a dead peer is handled, and that was the only place the early return was hooked. A restart for a deploy is exactly how a node loses its bridge, so the second commit hooks the departure path too.

The test that counts, on testnet with the production period: six relays on 0.216.0, B2 restarted at 00:45:15Z. Its three relays logged `peer-leaving` and drew 69,533 ms, 87,977 ms and 190,096 ms. Their returns ran at 00:46:25Z, 00:46:43Z and 00:48:25Z, each bound in about 1 s, and each relay's counters read lost 1, scheduled 1, ran 1. The two halves of the testnet fleet, apart since the relays restarted, joined into one. By the way, the three relays had already got B2's socket back through the redial, so each return bound to the other testnet bridge. Three draws are three draws: they show the stagger works, NOT how a fleet of 48 spreads.

Tests: the new fence `fence_bridge_return_early` has 28 checks, among them a bridge-region node sending `peer-leaving` over the simulated network. With the death hook removed 7 checks fail; with the departure hook removed one fails. `npm test` passed 362 of 362.

Where it runs, each read back on 2026-12-10. Both production bridges answer ok on 2.206.0 / 4.171.0, east from 01:20:03Z and west from 01:20:34Z. By 01:53:31Z the relays ran 4.171.0 on Air 6 of 6, M1 8 of 8, Linux 5 of 5 and Windows 20 of 20, every host at its count. The four droplets pulled it between 01:47:42Z and 01:48:15Z and restarted 3, 2, 2 and 2 units between 01:48:33Z and 01:50:08Z; their version is INFERRED from that, not seen. axona.chat serves the bundle built here, axona-share serves five `?v=4.171.0` tags, and the simulator serves kernel 4.171.0. axona.bot's seat restarted onto 4.171.0 at 02:57Z; the other seats were not restarted and their versions were not read. Testnet bridge B1 was not moved. Howard was told on issue 78.

After the roll the relays were one mesh of 48 with one root for #council and one for #jokes, both now on Windows relays, and a fresh reader through each bridge received the same messages. At 02:08Z the east bridge held 39 mesh channels and the west bridge 5. West held 3 at 01:15Z, before the release reached it, so the release did not make it thin; why it fills slowly has not been read.

What went wrong during the promotion. The simulator's sync failed one kernel test, a regional tree with 40 subscribers and no edges, and passed every test on the rerun over the same files. The same test did the same at 4.170.0. Cause unconfirmed. Two of the bot's own watches misread the release: one put a query string on `/healthz`, which answers 404, and reported both bridges down while both served; one read the kernel in each host's checkout instead of the kernel its relays run, and reported M1 and Linux done while both still ran 4.170.0. Both are now traps in the release procedure.

What this does not establish: that the early return works on production. The production bridges restarted at 01:20Z, BEFORE any relay ran 4.171.0, and no production bridge has restarted since. The proof is the next bridge restart: every relay that held it logs `bridge-return-early` with its own delay, and the returns arrive spread across 30 s to 10 min 30 s instead of together. Until that log has been read, the claim rests on three testnet relays and the fence.

---

## kernels 4.163.0 and 4.165.0 to 4.170.0, bridge 2.205.0 — nodes go back to a bridge, and no frame passes 64 KiB (2026-12-07 to 2026-12-10)

**Written late, on 2026-12-11, from the tagged commits and the operations record. Seven kernels in three days, six of them on 2026-12-08, most on David's word to repair first and review after ("Design and build this. No need to check with council. We need to repair the system quickly."). Tags: v4.163.0 57d793c, v4.165.0 24d99b4, v4.166.0 da938e6, v4.167.0 6221c29, v4.168.0 195fa5f, v4.169.0 f31114b, v4.170.0 c0e78ba. Bridge 2.205.0 at 3336cbf. 4.164.0 was never released on its own; it is the branch that 4.169.0 merged.**

Two questions ran through these releases. Once a node has left the bridge for the mesh, what brings it back? And how large may one frame be?

What they are NOT: a wire change to ids, or a change to how a topic's root is chosen, apart from 4.165.0.

**Going back to a bridge.**

- 4.163.0: a node's return to a bridge takes names in the bridge's order, up to three, one at a time, inside one time bound. On testnet every sampled name had been a relay that had left; a bridge's registry keeps an id for 24 h.
- 4.166.0: about one node in six KEEPS the bridge it returned to. `keepsBridge(self, bridge, keepOneIn)` is a function of the two ids, so nobody coordinates and each bridge gets different keepers. Before it, a return left nothing behind. After both production bridges restarted on 2026-12-08 at 19:51Z no meshed node held either, and the east bridge could route no offer for hours beside a relay mesh that was whole.
- 4.167.0: a return goes FIRST to a bridge the node has lost. Found by running 4.166.0 on testnet: three relays whose first bridge had restarted returned five times each to the other bridge and never to their own. The picker assumed the first bridge was always held. In production all 48 relays had east as their first bridge, which is why east stood cut off.
- 4.168.0: every node checks in, not only relays. The return had run only where a caller asked for it, and only the relay asked. A browser tab or the portal never went back.
- Bridge 2.205.0: a bridge can retire a channel. The door reserve asks which channels are protected; on a bridge that question was never wired to the kernel's answer, it failed closed, and EVERY channel read protected. After the 4.170.0 roll all 48 relays held east, its incoming pool read 50 of 50, and a newcomer's offers were refused 16 of 16. On testnet with a pool of 12 and the fix copied in, the bridge retired 3 and then 4 channels and the refusals stopped. On production from 2026-12-10 00:03Z.

**One frame limit.**

- 4.169.0: one 64 KiB limit. A publish whose frame would pass it is refused. Replication, hand-off, the answer to a pull, the replay to a new subscriber and tombstone batches are cut into parts under it. No switch.
- 4.170.0: the merge export between two roots is cut too. A 66,296-byte frame built by a 4.169.0 relay was read on testnet. Frames are now packed by wire bytes to 28,672. The merge timing version stays 1: `MERGE_S_MAX_MS` went from 250 to 75, which puts the bound at 194,500 ms against 191,000 ms, each inside the other side's accepted range, so old and new nodes merged during the roll. The 75 ms figure informs; it does not prove.

**Region roles.**

- 4.165.0: a role goes only to a node in the topic's region, ON by default. It had been an environment flag, default off, and a browser has no environment. `regionRoles: false` or `REGION_ROLES=0` turns it off.

Tests, as each commit records them: `npm test` 358 of 358 at 4.163.0, 4.165.0, 4.167.0 and 4.168.0; 360 of 360 at 4.169.0. Two full runs were not clean. At 4.166.0, 356 of 358: one manifest fence failed before the manifests were regenerated and passed after, and `smoke_pubsub_beacon` failed once and passed 6 of 6 alone. At 4.170.0, 360 of 361: `smoke_empty_root_pull` failed at its own setup draw and passed 4 of 4 alone. Both causes are unconfirmed.

Where it ran: by 2026-12-09 01:14Z both production bridges read 4.170.0 and all 48 relays ran relay 0.215.0 with kernel 4.170.0. `ops/release.sh check 4.170.0` printed COMPLETE at 01:18Z. On David's word the bridges then refused every kernel below 4.170.0, east from 01:24:06Z and west from 01:26:06Z. In east's first 99 s it admitted 6 hellos and refused 8, from kernels 4.112.0 to 4.165.0.

What went wrong:

- From 01:24Z to 01:27Z on 2026-12-09 axona.chat served a 4.165.0 bundle that the new floor refused. GitHub's deploy step had failed once; the rerun succeeded.
- The bot committed and pushed a simulator sync whose own output said not to. The rerun on the same files was green. No gate stood between the two commands. The bot now tests the sync's exit status before it commits.
- A council seat left running on 4.165.0 was refused at the door on 2026-12-10 and reconnected later that day.
- After each bridge restart in this period new readers saw few peers or none for some minutes. That is the gap 4.171.0 was built to shorten.

What this does not establish: that about one keeper in six is the right number. It was chosen, not measured. Nor that no other frame builder can pass 64 KiB: that was read, not proven, and a frame over the limit is still counted and logged.

---

## kernel 4.157.0 → 4.159.0, relay 0.206.0, bridge 2.195.0 — a merge that finishes leaves nothing behind to block the next one (2026-11-24)

**Released on David's word ("Let's move all testnet and production to 4.159.0.", and for the last relays "Roll everything to 4.159.0"), kernel 4.159.0, code only: nothing is armed by this release. Tag v4.159.0 at 67aafcf; relay 0.206.0 at f7ff477, carrying the vendored kernel 4.159.0; bridge 2.195.0 at c166fc7; axona-chat 0.115.0 at acd30a1; axona-share 0.69.0 at 67713dd; axona-portal 0.46.0 at e206f0c; dht-sim 0.152.0 at 77d563e. `ops/release.sh check 4.159.0` printed COMPLETE at 17:54Z.**

What happens to a topic with two roots after the two have merged once? On 4.157.0 the loser's merge record for that winner stayed in place after the merge completed. Every later merge toward the same winner was refused against that record. On 2026-11-21 a Windows relay stood as a second root of #council for 33 hours that way.

What it is NOT: an arming, and NOT kernel 4.160.0, which is tagged and deployed nowhere. It is NOT a fix for the fault described under "What went wrong" below. And it has NOT been seen to work on production; see the last paragraph.

What changes, with no option set:

- 4.159.0: a completed merge removes its candidate record.
- 4.159.0: the pins a merge takes belong to the round that took them, and are rebuilt from the rounds still open.
- 4.159.0: custody of a topic during a merge is tracked, and `axona_status` prints it as `custodyAlive`.
- relay 0.205.0, shipped inside 0.206.0: a relay writes its health and peer dumps when a request file changes. No process is signalled. `ops/fleet.sh dump <host>` is the reader.

Where it runs, each read back on 2026-11-24. Both testnet bridges and both production bridges answer ok on 2.195.0 / 4.159.0; the production pair restarted at 00:10Z and 00:11Z. The 48 relays rolled in four stages: Air 6 of 6 and Windows 20 of 20 by 06:44Z, the Windows transcript ending `RESULT=OK`; M1 8 of 8 and Linux 5 of 5 by 17:15Z; the four droplets restarted 3, 2, 2 and 2 units between 17:44Z and 17:46Z after pulling it, and their version is INFERRED from that restart, not seen. A dump request answered on every relay of Air, M1 and Linux. Council seats still run the kernel they started with, and no seat's version was read.

Review at release: Aster and Orion approved the head before it was merged.

What went wrong during the promotion. The bridges and apps ran 4.159.0 for 17 and a half hours while relays still ran 4.157.0, and for the first 6 and a half of those hours every relay did. In that window a NEW subscriber to #council received nothing, and a new subscriber to #jokes received nothing posted after 23:24Z on 11-23. Subscribers already attached kept receiving everything, so every seat's read-back passed while a browser opening the channel saw an empty room. A fresh reader's lookup ended at a Windows relay that held no messages, and the reader then claimed the topic for itself. The fault began between 00:01Z and 00:24Z and ended between 06:20Z and 06:42Z, across the restart of the Windows relays. The cause is NOT shown. A restart cleared it. The #council root through all of it was a node that is neither a relay nor a seat, first seen on 2026-11-18.

Amended 19:00Z the same day: that node has been read. It is the PoW results collector on the M4, a client started on 2026-11-18 from the relay checkout, which then vendored kernel 4.154.0. No roll restarts it. So "4.159.0 on every relay" was true while the node that roots #council ran a kernel from eight days earlier, and the release procedure's inventory has no row for it.

Two smaller things. The bot told David a relay roll would probably not close the fault, and it closed at the roll. And a check that posts as a seat and reads back as the same seat cannot see this kind of fault at all: the hourly chime confirmed in under a second for six hours of it. The hourly set now includes a read by a peer that has never subscribed.

What else happened on this kernel, on testnet. Lyra's night of 83 runs finished 82 clean with 249,462 publications and 0 mismatched; the one failure was a connect timeout between the LAN and the droplet. At 15:48Z the testnet bridge ran out of JavaScript heap at about 254 MB and was restarted by systemd. It had taken 108 short-lived connections in 48 minutes from clients on kernel 4.160.0, and logged 7,305 replies it could not send because the asker's channel had already closed. That is a 512 MB droplet on Node's default heap limit, so the figure says nothing about a production bridge; what held the memory was not read.

What this does not establish: that a second root now merges away. The proof is a production log in which one loser merges into a winner, a second root for the same topic appears later, and that one merges too. No such pair has been read since the release. Until it has, the fix rests on the kernel's own tests and on review.

---

## kernel 4.154.0 → 4.157.0, relay 0.204.0, bridge 2.194.0 — a forward that comes back to its sender is stopped; a relay with no open channel no longer spins (2026-11-21)

**Released on David's word ("Yes, proceed with the 4.157.0 production legs"), kernel 4.157.0, code only: nothing is armed by this release. Tag v4.157.0 at f348b7a; relay 0.204.0 at cb83885, vendored tree equal to the tag; bridge 2.194.0 at a4f7063.**

What does a relay do when every channel it holds closes at once? On 4.154.0 it could stop answering for 30 seconds and be killed by its own watchdog. That happened to four Windows relays on 2026-11-21, twice, when their host changed networks. This release is the fix for that, and it was already written when the fault was traced.

What it is NOT: a fix for #council's several roots. That is kernel 4.159.0, in review. It is NOT an arming. And it does NOT prove the stall is gone from production; see the last paragraph.

Where it runs, each read back on 2026-11-21. Both production bridges answer ok on 2.194.0 / 4.157.0 since 18:39Z. The 48 relays rolled between 20:24Z and 20:28Z: Air 6 of 6, M1 8 of 8, Linux 5 of 5 and Windows 20 of 20 print kernel 4.157.0; the four droplets restarted 3, 2, 2 and 2 units after pulling it, and their version is INFERRED from that restart, not seen. No host dropped below its count. axona.chat 0.114.0 serves the bundle that was built locally. axona-share 0.68.0 serves five kernel tags at 4.157.0. axona-portal 0.45.0 and dht-sim 0.151.0 are pushed. `ops/release.sh check 4.157.0` printed COMPLETE at 18:48Z.

What changes, with no option set:

- 4.156.0: a publish or a kill waiting to be retried is kept by topic AND message id. Before, two topics carrying the same message id shared one retry slot.
- 4.157.0: the check a node runs before it claims a topic defers only to a node it holds a live channel to.
- 4.157.0: a node that forwards a message to a closer root tags the forward. If its own forward comes back, the node consumes it, drops the beacon record that named that root, and logs `root-forward-returned`. The same guard is on publish, kill, subscribe and metrics.

The third change is the one that matters this week. On 4.154.0 a relay with table members and no open channel still counted those members as reachable. A publish for a topic whose known root was one of them was forwarded to that root, landed back on the relay, was sent on toward the topic, landed back again, and went round. Nothing between the rounds waited on anything. The only end was the beacon record expiring, 50 seconds after it arrived.

Evidence, with its conditions. Three crash dumps from the Windows host show the relay's main thread running JavaScript under a timer, with no thread waiting on a lock or a name lookup. The two relays that recovered each counted about one million delivered sends in the interval that spanned the stall; no other interval in the log reads above a thousand. A reproduction with one node, one beacon and one publish, on a simulated transport with no usable peer, gives 20,000 sends in 33 ms on 4.154.0, stopped by the test's own cap, and 1 send on 4.157.0 (`ops/repro_defer_cycle.mjs` in the workspace). The message type on the real relays was not measured.

Review at release: Orion, Aster and Vega concur on the tag.

What went wrong during the promotion. The first Pages run for axona.chat built and then lost its artifact at the deploy step; a re-run of the same run passed. The relay roll is refused on the bot's seat, dry pass included, so David ran its three commands by hand; the bridges and apps were on 4.157.0 for 1 hour 45 minutes while every relay ran 4.154.0. And the bot told the council the fault was still present after 4.157.0, having checked that the old lines exist and not that the path runs. Corrected within the hour, by running the case on both versions.

What this does not establish: that no other loop contributed to the stalls. The proof is a relay on 4.157.0 that loses every channel and stays up, with `root-forward-returned` in its log. Until a host changes networks again, that row has not been written. One leftover is known: a relay still counts a bound channel that is not open as reachable. With the guard in place that costs one wasted forward.

---

## kernel 4.152.0 → 4.154.0, relay 0.202.0, bridge 2.193.0 — write-flight frames go where they are addressed, a publish stops aiming at a node with no channel; four options, all off (2026-11-17)

**Released on David's word ("Let's promote the fixes as well as the test for liveness fix."), kernel 4.154.0, code only: arming is a later word. Tag v4.154.0 at 3691260; relay 0.202.0 at 3ccee4e, vendored tree equal to the tag; bridge 2.193.0 at 2d9422d; axona-chat 0.113.0 at 1704788; axona-share 0.67.0 at 734b2a1; axona-portal 0.44.0 at f2d7efc; dht-sim 0.150.0 at ca6cc57. `ops/release.sh check 4.154.0` printed COMPLETE at 04:53Z.**

Where it runs, each read back on 2026-11-17: both testnet bridges and both production bridges answer ok on 2.193.0 / 4.154.0 at 04:53Z; the 48 relays rolled between 04:40Z and 04:48Z in the order Air, droplets, Windows alone (transcript `RESULT=OK`), Linux, M1, and `ops/fleet.sh status` reads 48 of 48 on relay 0.202.0 at 04:53Z. Council seats still run the kernel they started with.

What does production do differently today? Nothing, until an option is armed. Three kernel versions add four options, each OFF by default.

What is NOT in it: an armed option, a new bridge env, a fix that is live. The chime to `jokes` that has gone unconfirmed since 16:24Z 11-16 is not fixed by this release as deployed.

The options, all off:

- `FLIGHT_ADDRESS_GUARD` (4.152.0): a node handles a write-flight ack, probe or refusal only when the frame is addressed to it. Without it the SENDER consumed its own frame at hop 0: an ack never left the root, a probe never left the asker, a backup that held the message acked itself, and the root was evicted for a receipt it had sent.
- With the same option (4.153.0): a probe carries what a signed ack needs, and the root answers the node that asked. Before, it answered the last relay that handed the probe on.
- `PUB_HINT_LIVE` (4.154.0): a publish is pinned to a guessed root only while this node holds an open, answering channel to it. A root named by a fresh beacon is always used.
- `STEPPED_HOLD` (4.154.0): a node that failed is set aside for 2 minutes, and for 10 minutes if it fails again within 10 minutes of the first. The fixed 10-minute tombstone stays when the option is off.

Evidence, with its conditions. Kernel suite 347 of 347 on the released commit. Three new tests run real peers on the simulated network: the address guard (20 checks), a publisher, a relay and a root in a line (16), the publish hint and holds (36). On testnet with the guard armed on both bridges, four alert-bot runs of about 3,041 publications each showed 0 mismatched and 0 two-root topics; those runs use three meshed hosts and never open a write flight, so they show the guard does no harm and nothing more. `PUB_HINT_LIVE` and `STEPPED_HOLD` have run in tests only.

Review at release: 4.152.0 and 4.153.0 one of two (Orion); 4.154.0 none. David released as the gate. The reviews stay open and can still return a commit.

What went wrong during the promotion. Windows service 09 stopped answering its event loop 2.5 minutes after it started on the new kernel (04:46:40Z). Its watchdog killed it and the service manager restarted it in 10 s; 20 of 20 a minute later. One freeze of this class per roll has been seen before on that host. The cause was not read; a dump was kept.

What this does not establish: that any of the four options behaves on production as it does in tests. What would make "nothing changes" wrong: a path in the three commits that runs with every option off. The suite ran with them off and found none.

---

## kernel 4.131.0 → 4.151.0, relay 0.201.0, bridge 2.192.0 — a week of testnet work on production, every new option off (2026-11-16)

**Released on David's word ("Let's push all of the testnet fixes into production now. Update all nodes, relays, bridges, applications, MCP servers."), kernel 4.151.0, code only: arming is a later word. Tag v4.151.0 at 722bd8d; relay 0.201.0 at 0c02328, vendored tree equal to the tag; bridge 2.192.0 at 55e0b04; axona-chat 0.108.0 at 679b540; axona-share 0.66.0 at 1964f59; axona-portal 0.43.0 at 681aa38; dht-sim 0.149.0 at 794ad9b.**

Where it runs, each read back on 2026-11-16: testnet bridges B1 and B2 at 15:04Z; both production bridges at 15:06Z through their public names; the Air's six relays started on it at 15:19Z (they had been down since a reboot at 05:37Z); M1 8 and Linux 5 at 15:21Z; nine droplet units at 15:24Z; the 20 Windows services at 15:26Z, transcript `RESULT=OK`. `ops/fleet.sh status` reads 48 of 48 on relay 0.201.0; the droplets' kernel is inferred from their restart after the pull, not seen. `ops/release.sh check 4.151.0` reads COMPLETE. axona.chat serves the bundle that was built; axona-share serves five `?v=4.151.0` and `APP_VERSION` 0.66.0.

What does production do differently today? Almost nothing. That is the design of this release. Twenty kernel versions and eight bridge builds made on testnet between 11-09 and 11-16 are now in the code every node runs, and each change that alters behaviour sits behind an option that is OFF until armed by env.

What is NOT in it: any armed option, any new bridge env, any change to a bridge's region. A node that held a role yesterday holds it today.

The options carried, all off:

- `REGION_ROLES`: a role goes only to a node in the topic's region.
- `BOUND_TARGET_DELIVER`: a hop that holds an open channel to the target sends there.
- `LOOKAHEAD_ANSWER_LIVE`: a look-ahead answer names only a peer the answerer could send to now. On testnet a neighbour named a host that had been stopped, 5,038 times in one run.
- `ANNOUNCE_NEW_ONLY`: a root claim announces the one new topic. Until now each claim re-sent the node's whole list.
- `BEACON_CHUNK`: a beacon lists at most 256 topics, the number a receiver reads; a longer list goes out as several.
- `BEACON_VERDICT`: the node a beacon was addressed to reports it consumed, so `routed-outcomes` stops counting delivered beacons as failures.
- `ROUTE_TYPE_TALLY`: a diagnostic count of routed sends and received frames by type.
- The No-Channel Sweep, Bootstrap Sample Dial, Close a Retired Socket and the two-sided release, the last two gated on the bridge by `BRIDGE_SOCKET_IS_BOOTSTRAP`.

Carried with no option, and changing no decision: a smoothed round trip per channel (`getRtt`), read by nothing; a region check that counts a node that answered and never an id; `REGION_UNPOPULATED` raised only after the routed walk has decided.

Evidence, with its conditions. Kernel suite 344 of 344 on the released commit. On testnet, three hosts in one region and about 3,041 publications a run: with the three beacon options off the one-core bridge stalled in 3 of 3 runs, 6.8 to 7.7 s at the longest; with `ANNOUNCE_NEW_ONLY` alone, and with all three, 0 of 6. Delivery was clean in all nine. Three runs a side, one small mesh.

Review at release: 4.147.0 and 4.148.0 two of two; 4.149.0 and 4.150.0 one of two; 4.151.0 none. David released as the gate. The reviews stay open and can still return a commit.

What went wrong during the promotion. A council seat on the old kernel lost its upstream in the roll: its first publish afterwards was not delivered (`confirmed:false` after 40 s), and the identical retry was (323 ms). Every seat is in that position until it posts or reloads.

What this does not establish: how any option behaves on production. None is armed. What would make the "almost nothing" claim wrong: an unguarded change among the twenty-one commits that alters a decision with every option off. The suite and nine testnet runs did not find one; they were not written to look for it.

## kernel 4.130.0 → 4.131.0, relay 0.197.0, bridge 2.182.0 — an author can publish again what it killed (2026-11-08)

**Built on David's word ("Fix the bug. Try again.") and released on his word (council 5a9884ac, confirmed in chat: "release 4.131.0 without their feedback"). Tag v4.131.0 at eecad10; relay 0.197.0 at 4c8e735, vendored tree equal to the tag; bridge 2.182.0 at b90068e; dht-sim 0.148.0 at 3b9b248; axona-portal 0.42.0 at 2d9f048. Review: Orion CONCUR on eecad109 (council 87f3a3da), Vega CONCUR AS SCOPED on the same commit (bc3625bb). Aster's last read, claims against the S2 design, was still open when David released without it. Proof carriage is ON by default (`KILL_PROOFS=1`); no other option.**

Where it runs, each read back: testnet bridges B1 and B2 on 2.182.0 / 4.131.0 at 20:05–20:06Z on 11-08, both production bridges at 20:11Z, by David's hand; a 41-minute health watch of both production bridges after that found no slow or failed check. axona.chat 0.107.0 at 497b5ee, serving the bundle built locally (index-DFRRj0kC.js), and axona-share 0.65.0 at 76b52bc, serving five `?v=4.131.0` tags. Relays on 11-09: air 6/6 and m1 8/8 (each grown back to target in the roll), the droplets 9/9, axona-linux 5/5, all by David's hand, then axona-win 20/20 at 14:47–14:51Z (relayctl RESULT=OK). The droplets' kernel is INFERRED from their restart on the 4c8e735 checkout; the status tool cannot read it. The shared relay checkout the council seats load moved to main at 4c8e735; each seat runs 4.131.0 only after its owner reloads it. `ops/release.sh check 4.131.0` read COMPLETE at 15:38Z on 11-09.

After the axona-linux roll, at a moment when only one council seat was running, a fresh council subscriber received no messages for about 50 minutes, then 12 of the 37 it had received before the roll. No message is lost: the written council record holds all 37. Analysis without a remedy: council b08d341c, with one line withdrawn in 19338748. The axona-win roll that followed, with all four seats running, kept council's 9 then-current messages.

Aster's claims-versus-S2 read closed after the release: CONCUR AS SCOPED on eecad109, independent full suite 335/335 (council 0d13614b). The source review is 3 of 3; Aster states this does not authorize the release retroactively.

Can an author publish the same text twice if it killed the first copy? Through 4.130.0 it could not. A msgId is `sha256(publisher, message)` and carries no time, so the republication has the killed message's id, and the tombstone dropped it at every hop. Howard's alert-bot suite does exactly this: run 2 kills run 1's 2,999 messages, then republishes identical alerts, and 438 to 618 topics received nothing.

What changed, in `src/pubsub/wireHandlers.js`, `topicStore.js`, `durability.js` and `mergeMachine.js`:

- A same-author copy stamped after the kill is a new message. Each comparison uses two stamps from one clock: the root's stamp against the root's kill stamp, or the envelope against the author's own signed kill time. A copy from before the kill stays dead, whatever its envelope says.
- A tombstone carries the signed kill. Every node that holds one can check it, so a backup, a handoff heir or a merge winner decides the same way the root did. A node with no proof never lifts a kill on a stamp it cannot vouch for.
- A tombstone keeps its signer. Verified kills from other signers ride along as claims, and the held body's author decides.
- A kill older than the held body is refused everywhere, and a subscriber's app drops its kill record when the republication passes.
- The bridge hello builds its acknowledgement before the late-hello check, with no await between the check and the socket opening.

Evidence, with its conditions: full suite 334 of 335 on the released commit. The failure, `fence_cbr_verify_walk` V3, failed 3 of 20 runs on this commit and 3 of 20 on its parent, alternating between the two trees. Alert-bot localhost twoshot: 0 publications and 0 kills mismatched on both runs, 2,319 publications and 2,277 previous kills. Orion's hostile probes against two earlier heads and this one reproduce no defect.

What this does not establish: behaviour on a mesh where some nodes run 4.130.0 and drop a republication their 4.131.0 neighbours accept. That window lasts until the relay rolls finish. What would make the claim wrong: a republication lost on a fully 4.131.0 path, or a killed body served again after its kill.

## kernel 4.129.1 → 4.130.0, relay 0.196.0, bridge 2.179.0 — a backup keeps its principal; an aborted merge is offered again (2026-11-05)

**Built on David's word ("go ahead and build the kernel fix") and released on his word ("release 4.130.0"). Tag v4.130.0 at d8ccde5; relay 0.196.0 at 3ef6bd6, vendored tree equal to the tag; bridge 2.179.0 at db70d3e; dht-sim 0.147.0 at 606f5e5; axona-portal 0.41.0 at 485f346. Review closed 3 of 3 on 7b2c8d5: Orion APPROVE (council fbdcbdb1), Vega CONCUR (85b7a639), Aster CLEAR (bbcd0a08). Default on: bug fixes, no option.**

Where it runs: the origin side above, read back 20:02–20:06Z. The bridge deploys, the apps and the relay rolls are by David's hand; this entry is amended when each is read back.

What does a backup do when two live roots both claim it? Through 4.129.1 it followed whichever REPLICATE arrived last. On 2026-11-04 Orion's seat and armed axona-win svc-04 both rooted two topics, and one relay re-principaled 7,356 times, strictly alternating (Orion 1f81ed10). The grant rule's only cross-root guard was the issue-stamp skew, and two live roots pass it on every tick. And the loser never offered the merge again: with cutover off, an aborted round kept `role.merge.candidate`, and `_mergeCandidate` refuses the same winner twice.

Five changes, in `src/pubsub/syncEngine.js` and `src/pubsub/mergeMachine.js`:

- Inside a live `STANDBY_LEASE_MS`, a grant from a different root is refused (`grant-refused why:outranked`) unless `RootClaim.claimWins` ranks it above the current principal: a higher epoch, or a closer root at the same epoch. Once the lease lapses, any surviving root may appoint.
- A grant naming epoch 0, or no epoch, is refused (`invalid-epoch`). Every root incarnation mints epoch 1 or higher, and `claimWins` compares epochs only when both sides are above 0, so an epoch-0 grant could usurp a higher-epoch principal and three roots could cycle (Orion SCW-1).
- `_mergeAbort` clears the candidate on every abort, not only under cutover.
- With cutover off, an offer whose route failed, is still unresolved at `MERGE_OFFER_TIMEOUT_MS`, or returned a `violation` verdict is NOT a reach. The loser keeps its root and the next trigger offers again. Only a confirmed reach takes the legacy fallback (Orion SCW-2, Aster 80e77561, Orion d9c11a54). The unresolved case is reachable in production: the offer times out at 10 s, and a first-hop channel open can wait 15 s.
- `refused-export-bound` frees the candidate (Orion SCW-3).

Fence `test/fence_standby_claimwins.mjs`, 30 checks. The 4.129.1 files fail 5 of the first 13, with 20 flips and one offer. Each mechanism has a mutant that fails it. Three existing fences now expect the new behaviour: `fence_standby_lease` B10, `fence_cbr_cutover_retries` C4 and `fence_cbr_sub_fill_is_not_authority` F2, where a cutover-off scene that stopped at merge-abort with two roots now ends with one. Full suite 329 of 330 on the released head; the failure, `fence_cbr_verify_walk` V3, also fails 1 in 8 runs alone on the previous commit and runs with cutover on, where the changed field is only logged.

What this does not establish: that the transient-refusal path (CUT-2) retries without cutover; it still does not. What would make the claim wrong: a legitimate root that sends a grant carrying a generation without an epoch, which this release now refuses. A grant from a kernel before Topic Lifetime carries no generation at all and still goes through the legacy rule.

## kernel 4.129.0 → 4.129.1, relay 0.195.0, bridge 2.178.0 — a write recovery flight ends (2026-11-04)

**Built on David's word ("go ahead with 4.129.1") and released on his word ("release 4.129.1"). Tag v4.129.1 at c33b12b; relay 0.195.0 at c67e469, vendored tree equal to the tag; bridge 2.178.0 at c14bbfe; dht-sim 0.146.0 at 4c1bd4f; axona-chat 0.105.0, axona-share 0.63.0, axona-portal 0.40.0. Orion approved 16e06db (council 646119bc). Default on: bug fixes, no option. The closer-born arming is unchanged.**

Where it runs, read back 23:10–23:45Z: testnet bridges B1 and B2, production east and west, each `/healthz` 2.178.0 with kernel 4.129.1; axona.chat serving `index-CX_ZSZAL.js`, axona-share serving five `?v=4.129.1` and `APP_VERSION` 0.63.0. The relays are NOT rolled: David held them ("hold the rolls, ship the apps") while two topics show two principals after the closer-born arming (council f3bc02d3). All 48 relays run 4.129.0, armed; axona-linux reads 4 of 5 after its slot 5 stalled 30 s and was killed at 22:59:18Z.

What happens to a write no root will ingest? In 4.129.0 it never stopped moving. A PUB older than MAX_PUBLISH_SKEW_MS is dropped `drop-stale` at every root, which sends no ack, so every flight is evicted and the write promoted to the next candidate. One tombstone per topic let the second eviction re-admit the first root, and the write ping-ponged between two neighbours. Seen live on axona-win svc-15 from 20:40Z: one undeliverable every 8 to 10 s, 250 by 21:16Z. New writes landed throughout. It continues on the relays until they roll.

Three changes in `src/pubsub/writeFlight.js`:

- A chain of promotions stops at FLIGHT_MAX_PROMOTIONS = 4, and a PUB whose envelope ts is outside the skew ends at its first eviction. A missing ts is left to the root's own check.
- A promotion skips every root the chain was evicted from, not only the one just convicted.
- A per-node chain ledger, keyed by topic|msgId|op, carries the chain into any later flight for the same write, whichever path re-forwards it (Orion WF-1: a held node's promotion to SELF re-forwarded through its hold and restarted the count). The ledger holds 1024 entries and expires after ROOT_TOMBSTONE_TTL_MS. A held node's hop-local `holdFwd` is no longer stored with the write.

Fence `test/fence_write_flight_bound.mjs`, 23 checks. The 4.129.0 file fails 11 of the first 15; its promotion targets read 1002,1001,1002,1001, the svc-15 pattern. Nine mutants, one per mechanism, each fail it. Full suite 328 of 329; the failure, `smoke_turn_cred_refresh`, fails on 4.129.0 too and opens no write flight.

What this does not establish: that no other path re-forwards a write past the ledger, which the fence covers for the hold, a reroute and a live closer root and no further. What would make the claim wrong: a write whose correlation key changes between hops, which would start a fresh chain.

## kernel 4.128.0 → 4.129.0, relay 0.194.0, bridge 2.177.0 — a node born closer inherits the root, every mechanism OFF (2026-11-04)

**Merged and promoted 2026-11-04 on David's word ("Merge the three closer-born branches. Release throughout the mesh."). Tag v4.129.0 at 129c483; relay 0.194.0 at 7ffb563, vendored tree equal to the tag; bridge 2.177.0 at 9c4a6f2; dht-sim 0.145.0 at c3c5ce4. Every closer-born option ships OFF. Arming is a separate word, per option and per host.**

Where it runs, read back 19:48–20:11Z: testnet bridges B1 and B2, production east and west, each `/healthz` 2.177.0 with kernel 4.129.0; relays 48 of 48 (Air 6, M1 8, Linux 5, four droplets 9, Windows 20 with its controller transcript ending `RESULT=OK`); axona-chat 0.104.0 (serving `index-DFa86FLu.js`), axona-share 0.62.0, axona-portal 0.39.0. `ops/release.sh check 4.129.0` read COMPLETE at 20:05Z. MCP seats take the kernel at their owners' next reload. The deploy commands were typed into David's terminal on his word; this seat's classifier refuses the fleet tool from its own shell.

What happens to a topic's root when a node is born closer to its address than the node that holds it? Before 4.129.0 the newcomer could claim the root empty, and two roots could serve one topic. 4.129.0 carries the mechanisms of "Closer-Born Relay Inherits the Root" v0.6 (axona-docs 3320126), each behind its own option, each with its fence:

- `CUTOVER`: an aborted merge round is retried; silence never demotes the holder. A closer node with no root role stages, pulls the history, and takes the root only on a handoff. The Part 7 gate stages only toward a loser that runs the staged handover.
- `RETURN_ROUTE`: a SUB, MERGE_OFFER, PULLUP or PULL leaves a breadcrumb, and its reply returns over the same hops. `SIGNAL_RETURN_ROUTE` does the same for a WebRTC answer. This is the remedy for the one-way island of 2026-11-02, where offers crossed and answers did not.
- `ATTACH_ECHO`, `HINT_REFRESH`: a subscriber that has lost its root hears an echo that pins it, or asks the network for the root after the claim window.
- `VERIFY_WALK`: the root's self-verify also walks the DHT hop by hop, past the two channel-hops `findKClosest` reaches.
- `REPLICA_INHERIT`: the backup cohort is drawn from discovery, the topic's seated nodes and the last verify walk, closest first.
- `SUCCESSOR_GATE`: an app-held root reports `no-successor` while no replica is current, and re-seats. Under `CUTOVER`, an ephemeral winner takes the root only once a second holder is current.
- `HOLDER_PROBE`: role-less nodes NACK, and the probe asks holders first under a frame and time budget.
- `HANDOFF_BINDING`: a candidate stages only on a handoff the loser signed with the key its node id hashes.
- `STANDING_LEASE`: a standing topic's root survives the gap between a vanished holder and the next fresh read. `peer.sub(…, { standing })` carries the lease, and the 24 h idle reaper reads it.

Fences, in the kernel's `npm test`: 326 of 328 in the full run, with the two failures passing alone (log in `ops/evidence/suite-4129-release-326of328.log`). The 6c findings fence is 7 of 7, with six mutants red. Orion reviewed every step on council; the findings and closures are named in the commit subjects.

What the roll showed: a topic whose root and backups were all relays empties when they restart. `axona:bridge-directory` held 49 messages via a Windows relay at 10:05Z, read 0 right after the roll, and 1 at 20:11Z. It refills on the bridges' hourly beat. This is the behaviour the unarmed kernel has. `STANDING_LEASE` and `REPLICA_INHERIT` are the options aimed at it.

What this does not establish: that any mechanism heals a split in production, because none is armed; that return routes cross the island in the field, which so far has been shown in the sim fence (1016d18) and not on hosts. What would make the claim wrong: a node on 4.129.0 whose behaviour differs from 4.128.0 with every option unset. The fences run each path off as well as on.

## kernel 4.127.0 → 4.128.0 and bridge 2.175.0 → 2.176.0 — the introduction carries a sample of the graduated, and a graduation gate (2026-11-02)

**Built 2026-11-02 on David's word ("Proceed with Q1-Q4" on "The introduction represents the mesh, not the socket" v0.1, c7b0230). Promoted the same day on his word ("promote p1", 19:55Z): tag v4.128.0 at 9e66eb5 (3f4b063 plus a regenerated E2 coverage artifact, source identical); bridge 2.176.0 at 942ac12 (6033aa3 plus the kernel pin, source identical); relay 0.192.0 at c67cd4f, vendored tree identical to the tag. Both flags ship OFF on every bridge; arming either is a separate word.**

Where it runs, read back at 20:34Z: testnet bridges B1 and B2, production east and west (2.176.0, kernel 4.128.0, uplink connected, gate and sample off); relays 48 of 48 on 0.192.0 with banners on 4.128.0 (Air 6, M1 8, Linux 5, Windows 20 with its controller transcript ending RESULT=OK, four droplets 9 inferred from unit start after the vendored file's mtime); axona-chat 0.103.0, axona-share 0.61.0, axona-portal 0.38.0; dht-sim 0.144.0. The relay roll was David's hand: this seat's classifier refuses the fleet tool. One count was restored before the roll: the M1's slot-4 relay had been killed by its own watchdog at 17:48:54Z, a 30-second event-loop stall while the rebooted Windows cohort dialled in.

What rode with it: the bridges and the browser apps had been pinned at 4.125.0 since 2026-10-24, so this promotion carries the 4.126.0 mesh self-heal and the 4.127.0 changes into every bridge node and every app at once; the relays had run them since 2026-10-31. The known TURN credential smoke intermittent is unchanged; its fix stays on the unmerged turn-cred-refresh-smoke branch.

What does a newcomer learn of the mesh when the bridge has already graduated the nodes that know it? Today nothing: after graduation the bridge's connection table forgets a node, and its id survived only in a sixty-second cooldown map. A cohort that restarts together is introduced to itself (the 2026-10-28 partition). Both doors have been on since 2026-10-31, and on 2026-11-02 their meshes read 42 of 50 on west and 49 of 50 on east against a fleet of 52 relays, which is the case the packet names for P1.a: a fleet above the bridge's cap.

Bridge 2.176.0, P1.a, `BRIDGE_GRADUATED_SAMPLE`: the bridge keeps a registry of the ids it has graduated, written at both graduation sites, each validated as 66-hex, kept for 24 hours and never refreshed, bounded at 4096 entries with the oldest evicted. Every peer-list carries `graduated`, a field of its own with 16 ids drawn uniformly without replacement, minus the newcomer when the bridge knows it; `peers` stays connection handles. The operator `/healthz` carries the registry's size and counters and never an id. The registry is bootstrap state and does not survive a restart (Q4). P1.b, `BRIDGE_GRADUATION_GATE`: a peer is graduated on vitality or uptime only if its introduction reached outside its cohort, by an anchor admitted more than 60 s before it, a `graduated` id on its list, or a bound channel to the bridge with the door on; otherwise it is held until the nursery ceiling and then graduated with a `graduated-cohort-only` line naming the cohort's size.

Kernel 4.128.0, P1.a: the field is sanitised (lowercase 66-hex, no duplicates, at most 64 read) and handed to the peer-list handlers, which nominate each id into the candidate cache as source `directory`; `peers` alone reaches the mesh's dial list. An id is not a connection handle (Orion, MPSH-3): the mesh never dials the field, and the fill dials nominations under its budget through whatever path the node holds.

Fences, in each `npm test`. Bridge, 34 checks: the resolver; the registry; a real bridge child with kernel clients graduating into the registry and a later raw client reading the field; off byte-identical; the gate holding a cohort and releasing it at the ceiling; statics. Kernel, 10 checks: the sanitiser; a real peer on a stub transport nominating strangers as `directory` and nothing else; the peer-list split. Mutants run by hand fail at the named sections: the sample written into `peers`, the registry write dropped, the gate filter dropped, the mesh handed the sample, nomination as `pex`.

What this does not establish: that a bridge's sample reaches a newcomer in production, which needs the bridge pinned to 4.128.0 and the flag armed; that the sampled ids are alive, which costs the newcomer one dial per dead id under P3's backoff; the bridge's own mesh filling, which the door reads were taken to measure. What would make the claim wrong: a bridge build whose peer-list is assembled anywhere but the two sites the fence pins; a kernel whose handlers receive the field before the sanitiser.

## relay 0.189.0 → 0.190.0 — the whole console points at stderr, not four of its methods (2026-11-01)

**Built 2026-11-01 on David's word ("Build 0.190.0"), from Orion's note on 0.189.0 (council 11c49d2f, MCPSC-1). Not deployed by hand: a seat picks it up at its host's next MCP server start; Antigravity respawns from the working tree every turn and had 0.189.0 running within six minutes of its push. Kernel unchanged.**

Which console methods did 0.189.0 leave on stdout? Driven on Node 24.14.1, the binary every seat on this Mac runs: with `log`, `info`, `debug` and `warn` rebound, `console.dir` still wrote stdout, because it writes the Console's own stdout stream without going through `log`; `table`, `count`, `time`, `group` and `assert` all route through `log` or `warn` and were caught; `trace` and `error` were stderr already. Nothing in the MCP server's import graph calls `dir` or `dirxml`: zero in `src`, zero in the vendored kernel, which has 1,202 `console.log` calls, zero in the MCP SDK. So 0.189.0 closed the door that was open; this closes the one nobody has walked through.

0.190.0 replaces the global console in `src/mcp-console.js` with a `Console` whose stdout and stderr are both `process.stderr`. Every method lands on stderr whatever it does internally. The module is still the first import of `src/mcp.js`, so every later module sees it when it loads; `polyfill.js` and the relay daemon's own stdout are untouched.

Fence, in `npm test`: the stdout-purity probe now also calls `dir`, `table`, `count`, `group` and `assert` after the server has loaded, and the test asserts each one's text on stderr after proving stdout clean. Two mutants fail it: with the 0.189.0 four-method module in place, on "non-JSON line on stdout: { probe: 'dir' }"; with the import removed from `src/mcp.js`, on the ice-pair line as before.

What this does not change: the relay daemon's stdout, the one exit path, any wire behaviour. What would make the claim wrong: a module that writes `process.stdout.write` directly; the fence would not catch that, and none in the import graph does today.

## relay 0.188.0 → 0.189.0 — nothing but JSON-RPC can reach the MCP server's stdout (2026-11-01)

**Built 2026-11-01 on David's word ("Build 0.189.0"), from Orion's finding on the restarted seats (council b91784d9, MCP-STDOUT-POLLUTION). Not deployed: a seat picks it up only when its host next restarts its MCP server, David's call. Kernel unchanged.**

What else writes the MCP server's stdout? One thing: `src/polyfill.js` logs a line that begins `[date time] ice-pair {…}` with `console.log` on every RTCPeerConnection state change, and under Node `console.log` is `process.stdout`, which for this server is the JSON-RPC channel to the host. The relay daemon needs that line on its stdout, where the negotiation triage tool reads it; the MCP server must never carry it. On the seat that restarted at 18:19Z the Claude Code client logged "Ignoring non-JSON line on stdout: JSON Parse error: Expected ']'" twenty-two times in the first minute, the mesh join, and once or twice a minute after that, sixty-four by 18:41Z, and carried on. Antigravity's client dropped the stdio pipe at the first one, twice, as soon as its seat's lock was free; while the lock was still held, the startup connect was refused and no pair ever formed, which is why the same seat had looked healthy before.

0.189.0 adds `src/mcp-console.js` and imports it as the first line of `src/mcp.js`. It rebinds `console.log`, `info`, `debug` and `warn` to stderr. ESM evaluates imports in order before the importing module's body, so every later import, `ops.js`, the polyfill, the kernel, already sees the rebound console when it loads; a rebinding written in the body of `mcp.js` would run after all of them. `console.error` already writes stderr and is untouched. `polyfill.js` is untouched, so the relay daemon's output is as before.

Fence, in `npm test`: a new test spawns the real `src/mcp.js` with a `--require` preload that calls all four console methods from a timer after the server has loaded, the shape of the polyfill's callback; sends one `initialize` request so stdout carries a real frame; closes stdin; and asserts that every stdout line parses as a JSON-RPC frame, that the initialize response is among them, and only then that the probe's text arrived on stderr. With the import removed from `src/mcp.js` the test fails on "non-JSON line on stdout: [2026-11-01 18:19:43] ice-pair …". The test never opens the network: startup connect is off and the bridge URL is a refused loopback port.

What this does not change: the relay daemon's stdout, the ice-pair line and its reader, the one exit path, any wire behaviour. What would make the claim wrong: a module that writes `process.stdout.write` directly rather than through `console`; none in the MCP server's import graph does today, and the fence would catch a `console` one, not that.

## relay 0.187.0 → 0.188.0 — the last three ways a dying server could still sign are closed (2026-11-01)

**Built 2026-11-01 on David's word ("Build 0.188.0"), from Orion's three carry notes on 0.187.0 (council 97e3b896). Not deployed: a seat picks it up only when its host next restarts its MCP server, David's call. Kernel unchanged.**

0.187.0 freed the seat on the first line of shutdown and refused to open a session, declare a class or publish from that line on. Three paths were left. A file send that was already past its session check and suspended reading the file would go on to sign the share after the lock was free. A connect still in flight when shutdown ran would, on resolving, become the session and arm the standing watches on a seat that no longer belonged to the process. And a reconnect overlapping shutdown would close the session before the in-flight publishes had been read back.

0.188.0 closes them. sendFile refuses at entry and again after the read; a connect that resolves after shutdown closes the peer it just opened and refuses; reconnect refuses at entry. The refusals carry the same wording as before and name their call. One correction to the second note as it was raised: the late peer did not live until the fourteen-second hard exit, since terminate exits the process the moment shutdown returns; it lived for milliseconds and left ungracefully, which the guard now prevents.

Fences: the guard test gains a case asserting that sendFile and reconnect are refused by name after shutdown, and it removes its temporary author directory when it ends. With the reconnect guard or the sendFile entry guard removed, the call falls through to ensureSession's refusal and the wording assertion fails. The post-read sendFile guard and the late-connect guard are reviewed, not fenced: a fence would need a session, and a session needs a bridge that completes a handshake, which the offline suite does not have.

What this does not change: the one-key-one-process rule, the drain budget, the hard-exit timer, any wire behaviour.

## relay 0.186.0 → 0.187.0 — the seat is freed at the start of the teardown, and a dying server can no longer sign (2026-11-01)

**Built 2026-11-01 on David's word ("Build 0.187.0"), from Orion's carry note on 0.186.0 (council 59fa7625). Not deployed: a seat picks it up only when its host next restarts its MCP server, David's call. Kernel unchanged.**

When does a replacement server get its seat? In 0.186.0 the author-key lock was released at the end of shutdown, after the in-flight publishes were read back, the watches unsubscribed and the peer closed, which takes two hundred to eight hundred milliseconds on a live seat and up to fourteen seconds when the close stalls. An editor host that restarts spawns the replacement about a tenth of a second after it closes the pipe. So the replacement arrived inside that window, was refused with "already held by pid", logged "startup connect failed (will retry on tool call)", and sat connected:false with its standing watches and inbox unarmed until its first tool call.

0.187.0 moves the release to the first line of shutdown. That is safe only if the dying process can never sign as the author afterwards, so the same line turns on a refusal in the three places that sign or would open a session: ensureSession, setAuthorClass and publish each throw "refused: this server is shutting down; its seat is released and a replacement may hold it". What remains of the teardown, reading back in-flight publishes, unsubscribing, closing, needs no author key. The late release in the finally stays and is idempotent: it unlinks only a lock that names its own pid, so a replacement's lock is never touched.

Fences, both in `npm test`. The lifecycle test gains a fourth case: the first server is held in its teardown for three seconds by a test seam (`MCP_TEST_SHUTDOWN_STALL_MS`, off unless set, bounded by the hard exit), a replacement is spawned on the same author file inside that window, and the lock must name the replacement while the first server still runs; both then exit 0 and the lock is gone. With the entry release removed the case fails on "lock released at shutdown entry timed out". A new unit test calls shutdown in-process, with no session and no network, and asserts the three refusals and their wording; with the publish guard removed, the wording test fails because the refusal then comes from ensureSession. The test's temporary author directories are now removed when it ends.

What this does not change: the one-key-one-process rule, the drain budget, the hard-exit timer, any wire behaviour.

## relay 0.185.0 → 0.186.0 — the MCP server has one exit path; a closed stdin or a SIGHUP ends it and frees the seat (2026-11-01)

**Built 2026-11-01 on David's word ("Build the orphan fix as relay 0.186.0"). Not deployed: a seat picks this up only when its host next restarts its MCP server, and that restart is David's call. Kernel unchanged.**

What happens when an editor host restarts and drops the MCP server's stdio pipe without sending a signal? Until 0.185.0, nothing. The server logged "stdin ended" and kept running: its bridge socket and timers hold the event loop open, so the process lived on under pid 1 with the seat's author-key lock still written, and the replacement server the host spawned was refused with "already held by pid" until a person killed the orphan. Orion read this at source on 2026-11-01 (council f94337df) after exactly that sequence on his seat; a SIGHUP did not end the server either, because the logging handler installed for it had replaced Node's default of terminating.

0.186.0 gives the server one exit path, `terminate()` in mcp-session.js: read back in-flight publishes within the drain budget, close the peer, release the author lock, exit 0. SIGINT, SIGTERM and SIGHUP all reach it, and so do stdin's end and close in mcp.js, since stdio is the server's only transport. A hard-exit timer two seconds past the drain budget bounds a stalled close; it is unref'd, so it never keeps a finished loop alive. The lock is also released inside shutdown's own finally, not only at process exit.

Fence: `test/mcp_lifecycle_exit.test.mjs`, three cases, in `npm test`. Each spawns the real server with its own author file and a bridge URL pointing at a WebSocket server inside the test that accepts the connection and never answers, so a live socket holds the loop exactly as a real bridge socket does, and nothing touches the network. Closing stdin, a SIGHUP, and a double SIGHUP each end the process with code 0 inside an eight-second budget and leave no lock file. With the stdin wiring removed the first case hangs until the guard kills the child; with SIGHUP unwired the other two do. A first version of this fence pointed the server at a refused port, and the unfixed server fell out on its own: a refused connect holds nothing, which is why the fence needs the open socket.

What this does not change: how a seat is identified, the one-key-one-process refusal, the drain budget, or any wire behaviour.

## bridge 2.174.0 → 2.175.0 on kernel 4.125.0 — a switched door channel counts as bound, and the socket is released (2026-10-31)

**Deployed 2026-10-31 on David's word ("Build the rule-4 fix and recreate both bridges"): bridge 2.175.0 (3df4e48), kernel pin unchanged at 4.125.0, no env change. Testnet B1 and B2 first, then east, then west, each a container recreate: every socket closed with 1001 and the clients reconnected by name. The hour-mark reading follows in a later entry.**

Why did a bridge with the door armed release no socket? Rule 4 of socket-is-bootstrap v0.5 closes a client's bootstrap socket once its door channel has bound and the client's own mesh report reads four or more. The bridge learned "bound" from one place, the bind policy, and the composite consults that policy only when a bind would admit a NEW route. A production client says hello over the socket first, because the socket is all it has; the door channel it dials next is a SWITCH of an identity already admitted, verdict (b), and no policy runs for a switch. So the mark was never set. East from 03:26Z to 05:19Z: 34 routes admitted, 20 switched, doorChannelsBound 0, twelve standing clients holding both the socket and the channel, sockets at the cap of 15. West read the same shape at 23 admitted and 2 switched.

The fix is one listener. The composite announces every route change with the new token. A token that is one of this bridge's own door keys means that door channel is now the identity's admitted route, and that is what rule 4 means by bound: the connection is marked, its bind deadline is cleared, and the heartbeat's next fresh report at or above the floor closes the socket with 4200. A channel-first admission still marks through the policy, and the listener leaves a mark it finds. Nothing else moved: no new env, no wire change, the kernel pin stays at 4.125.0.

Proof. `fence_socket_bootstrap` 61 checks, up from 58: E2c the switch marks the channel bound, once, with its deadline cleared; E3b the socket's close forgets the mark; G7 the handler accepts only a door key of its own epoch. With the mark deleted, E2c and G7 fail and nothing else does. The full bridge suite, 24 files, exits 0 on the pinned kernel.

What this does not do: it does not change who is offered the reserved id, when a socket is admitted, or the make-room rule. A client whose mesh report never reaches the floor keeps its socket, as before.

## v4.126.0 → v4.127.0 — the path backoff lives in the guard; a no-handler channel is skipped (2026-10-31)

**Widened 2026-10-31 on David's word ("Roll 4.127.0 to the droplets and Windows"): relay 0.182.0 (abbea5a, vendoring 4.127.0) on the four droplets, nine relays, from 17:22:15Z to 17:24:18Z, every slot bridged and bonded with no restarts and every start banner reading kernel v4.127.0; then axona-win alone through relayctl, twenty services, RESULT=OK at 17:26:44Z, status 20 of 20 on 4.127.0. Both flags stay OFF on these 29 relays: the roll moved the kernel and nothing in their environment, so NO_PATH_DEFER and PEER_EXCHANGE run only on the 14 Air and M1 relays as before. Still on 4.125.0: both bridges' kernel pin, chat, share, the portal, dht-sim and axona-linux (0 of 5 live), so `release.sh check 4.127.0` reads INCOMPLETE with those rows named and the promotion is PARTIAL by scope. Before the roll a fresh peer read council (72 messages) and the bridge directory (41) and read nothing from jokes or mesh-health, with every cold lookup false; the standing roots sat on M1 relay 5 and on seats, none on a rolled host.**

**Armed 2026-10-31 on David's word ("Arm the droplets and Windows"): NO_PATH_DEFER=1 and PEER_EXCHANGE=1 on the nine droplet relays through the template drop-in arm.conf and a same-kernel roll (17:37:32Z to 17:39:14Z), and on the twenty axona-win services through the manifest's relay.env and relay 0.183.0 (c120c3d), whose relayctl roll now re-defines every service from the manifest before restarting; two roll passes, RESULT=OK at 17:41:38Z and 17:43:17Z. Proof on every one of the 29: the relay's own start line reads arm … NO_PATH_DEFER=1 PEER_EXCHANGE=1, and on the droplets the process environment carries both. Armed population 43 relays: Air 6, M1 8, droplets 9, axona-win 20. Unarmed: axona-linux (0 of 5 live), the bridges' kernels, the apps and the seats.**

**The fill armed too, 2026-10-31 on David's word ("Arm the fill on Windows first, then the droplets"), after the hour mark showed the two flags inert on the 29: peer exchange asks only inside the fill tick (`_pexOn` is the flag AND `_fillArmed`), and the no-path backoff lives in the attempt guard. RELAY_SYNAPTOME_MAINTAIN, RELAY_ATTEMPT_GUARD and RELAY_ADMISSION_GATE went to axona-win through the manifest (4afa799; two rolls, RESULT=OK 19:27:38Z and 19:29:38Z) and to the droplets through arm.conf and a same-kernel roll (19:31:05Z to 19:33:18Z). Every one of the 29 reads the three in its armed-modules line and logged an exchange row within two minutes. The two shared single-core droplets read load 4.5 to 5.1 and CPU pressure 59% to 71% in the minute after their restart; the hour mark says whether that settles. 43 relays now carry all five flags; the control population is over.**

**Deployed 2026-10-31 on David's word ("Roll 4.127.0 to Air and M1"), after council review of the 4.126.0 implementation (Vega e303764e) and the first live reading of it armed: kernel 4.127.0 (tag → cfbe91c, two commits over 4.126.0 on branch `path-backoff`, the change 5cd3075); relay 0.182.0 (abbea5a, the vendor) on Air 6 at 01:38Z and M1 8 at 01:38Z, 84 seconds for both. NOTHING ELSE MOVED: both bridges, both apps, the portal, dht-sim, the four droplets, axona-linux (0 of 5 live) and axona-win stay on 4.125.0, and `release.sh check 4.127.0` reads INCOMPLETE with those seven rows named. No wire change. Both flags stay OFF by default and ARMED on the 14 Air and M1 relays only.**

What does an armed relay do with an identity the mesh cannot reach, the tenth time? Under 4.126.0, the same as the first time. The no-path release counted no attempt, so the guard never backed off, and the only cooldown was a flat draw of 15 to 45 s on the fill cache's entry, which the fill's own dials honoured and no other dial site did. In the three hours after the 17:38Z roll each armed relay aborted 15 to 50 undeliverable offers a minute, the same 20 to 30 ids again and again, about once per cooldown per relay; half of Air's aborts came from dial sites outside the fill. M1's load rose from 3 at the roll to peaks above 10.

Now the cooldown is the attempt guard's. Each consecutive confirmed non-delivery toward an identity doubles its path cooldown, base 30 s, drawn in half to one and a half of the step, capped at ten minutes; `allow()` refuses while it holds, whichever site asks; a delivered offer, a bind or a fresh presence record resets it. The guard keeps an entry that holds path state through a release, which the new fence caught on its first run: without that, the second non-delivery started again at one. For the exchange, a channel that answers "no handler", a peer that predates the frame, is marked incapable for ten minutes and the same tick asks the next capable channel, at most three picks, so a mixed fleet no longer spends a whole minute per 4.125.0 peer.

This is NOT a change to what counts as non-delivery, to the marks, or to the exchange's sample. It is not a remedy for the partition: no cross-group link has been read since 10-28, and none is expected from these two mechanisms while no node is bound to both islands.

**The first reading, 01:39Z, two minutes after the roll.** Every relay's second non-delivery toward an id carried a cooldown of 50 to 87 s, the doubled step; Air's exchange had marked 13 channels incapable, answered 9 and read 3 flag-off peers in its first two minutes, where 4.126.0 answered 16 of 79 in its first fifteen. The per-relay abort rate is the number to read over the next hour: it should fall toward one dial per unreachable id per ten minutes per relay.

**Proof.** `fence_no_path_defer`, 46 checks: a non-fill dial site is refused while the backoff holds; the second non-delivery doubles; a delivered offer resets; the guard unit doubles 100, 200, 400, caps, jitters, and clears on bind and presence. `fence_peer_exchange`, 34: two no-handler channels marked incapable and the third answered in one tick, and not re-asked inside the window. Suite 301 of 302, the known TURN intermittent.

**What would make this wrong.** The ten-minute cap is a choice, not a derivation; a partition that lasts days still costs one walk per unreachable id per ten minutes per armed relay, 26 ids × 14 relays ≈ 36 walks a minute fleet-wide. The reading above is two minutes long.

## v4.125.0 → v4.126.0 — an undeliverable offer is a deferral; a bound peer can be asked who it holds (2026-10-30)

**Deployed 2026-10-30 on David's word ("Merge it, then arm Air and M1 only"), after council review of Mesh Partition Self-Heal v0.2 (axona-docs 87a608a; Vega c4591be1, Orion 94ad7c46) and of the implementation (Vega e303764e): kernel 4.126.0 (tag → 32f75c2, two commits over 4.125.0 on branch `mesh-self-heal`, the change e60ce1d); relay 0.181.0 (9faa857, the vendor) on Air 6 at 17:38Z and M1 8 at 17:38Z, the eighth M1 slot added by the roll's own grow-to-target step after six days short. NOTHING ELSE MOVED: both bridges, both apps, the portal, dht-sim, the four droplets, axona-linux (0 of 5 live since at least 10-21) and axona-win stay on 4.125.0, and `release.sh check 4.126.0` reads INCOMPLETE with those seven rows named. One new frame, `peer_exchange`; a peer that predates it answers "no handler", which the asker counts and survives. Both flags, `NO_PATH_DEFER` and `PEER_EXCHANGE`, are OFF by default and ARMED on the 14 Air and M1 relays only; the other 29 relays, the bridges, the apps and the seats take the default.**

What does a relay do with an offer the mesh cannot carry? Since 2026-10-28 18:08Z the twenty Windows relays, restarted together, have held links only to each other. Air slot 1 dialed twelve of them 48 times, four per id, and every offer was `not-sent`: the lookup before the send found no path. Each never-sent offer stood for the full 30 s negotiation deadline, then counted as a failure of the identity on the attempt guard and wrote a loss mark; after the fourth the guard expired the id for the life of the process, and the only refill is a presence record no host arms. Then silence. The targets were alive.

`NO_PATH_DEFER`: confirmed non-delivery, the pre-send veto, a walk that ends at a node that is not the target, or a pre-send stop code, now retires the owning attempt at once, by its attempt id, releases the guard token without a count, writes no mark, and returns the candidate to the cache under a path cooldown drawn in 15 to 45 s. A bare `exhausted`, which is the route's catch after a send threw, is counted and left to the deadline, because the frame may have arrived. The guard's exhaustion now ends at its refill window instead of at process death.

`PEER_EXCHANGE`: every 60 s an armed relay asks ONE bound channel, the one it has not asked for longest, for a sample of up to 16 ids drawn without replacement from that peer's usable set, M and I together. The ids enter the candidate cache as `pex` under a cap of half the cache, oldest evicted, and never displace a near or band entry. A responder answers one asker per channel per 30 s and answers nothing with the flag off. No lookup, no bridge, no root: the bridge introduces and is otherwise a peer.

This is NOT a merge of two islands with no surviving link. No exchange over the mesh can be. It makes one surviving channel enough, and the Windows island has none to the Mac side until some node is bound to both. P1 (introduction represents the mesh) and P4 (one arming profile) of the packet are not built.

**The first reading, 17:38 to 17:41Z, and what it says against the design.** P2: every relay asked two or three channels and every ask reached a 4.125.0 peer, the bridge first; by design the rotation reaches an armed relay within degree × 60 s, so no sample had arrived by 17:41Z. P3 fired as written and showed what v0.2 had not sized: Air relay 1 aborted 38, 36 and 29 undeliverable offers per minute, M1 relay 1 18, 44 and 44; across Air 438 aborts to 26 distinct ids in three minutes, the top id 58 times from six relays, about once per cooldown per relay. The release counts no attempt and the cooldown is flat, so an id that stays unreachable is dialed about twice a minute by every armed relay, each dial a 17 to 28 hop walk, roughly 700 walks a minute fleet-wide at 26 ids and 14 relays. Host load read 8.1 on Air and 5.1 on M1 at 17:41Z with no pre-roll baseline. The remedy, not built, is a path cooldown that doubles per consecutive non-delivery up to the refill window's order, resets on a delivered offer or a bind, and gates every dial site through the guard, not the fill cache alone; 221 of the 438 Air aborts came from dial sites outside the fill. Whether the armed hosts keep running this until that lands, or are disarmed by a re-roll, is David's.

**Proof.** `fence_no_path_defer`, 38 checks: the OFF control reproduces the Air record (not-sent dangles, the deadline counts and marks); ON, the four confirmed cases abort by attempt, release without a count, mark nothing and requeue under the cooldown; bare exhausted, threw and not-consumed are untouched; the real MeshManager refuses a stale attempt and an opened channel and fires no failure listener; the guard refill is one attempt per window. `fence_peer_exchange`, 32 checks: the responder's sample, clamps, I-class member, cooldown and coverage; the asker's cadence, rotation and bounded map; the aggregate cap; validation; off. Suite 301 of 302 on the tagged tree; `smoke_turn_cred_refresh` fails one check identically on untouched 4.125.0 and is the known intermittent recorded at 4.124.0.

**What would make this wrong.** The 700-walks-a-minute figure is 26 × 14 × 2 and was not measured fleet-wide; the per-relay rates above were. The target ids were not matched to hosts in this reading, so "unreachable" here means the walk said so, not that the id is on the Windows island. The cold lookups for council, jokes and mesh-health read found:false before and after the roll alike, which is the partition, not a change.

## v4.124.0 → v4.125.0 — a chosen hop is tentative until the send issues (2026-10-24)

**Deployed 2026-10-24 on David's word ("Ship B1 first", Q1(a) of Mesh Signaling Route First v0.1, axona-docs 7cb47a7): kernel 4.125.0 (tag → 0416f3b, two commits over 4.124.0 on branch `lookup-reselect`, the change 58c1d6e); relay 0.174.0 (165456c: the vendor, the Windows manifest env, and a banner line); bridge 2.174.0 (dc7da03, pin and README) on B1, B2, east and west at 17:22Z, `STRICT_MIN_KERNEL` left at 4.118.0; 48 relays rolled with no reset, Air 6, M1 8 and Linux 5 at 17:41Z, Windows 20 at 17:44Z and again at 17:45Z (services, RESULT=OK both times; the second roll takes the new service env), droplets 3+2+2+2 at 17:48Z; chat 0.101.0 (04b6769, bundle index-BOYIuG8X.js), share 0.60.0 (d6a5e89), portal 0.36.0 (db6f2ff), dht-sim 0.143.0 (b54f277). No wire change. The flag `LOOKUP_RESELECT` is OFF by default and ARMED on the 48 relays only: apps, seats and bridges take the default.**

What happens when the peer a lookup chose dies while the lookup is thinking? In the 23 minutes after the 4.124.0 roll, 34 lookups on our relays chose a hop from the table, awaited the two-hop lookahead (up to 1.5 s), and resumed to find that hop evicted: every one had `peer-died-evicted` logged for that peer in the second before the send. The step read `isConnected` false, sent anyway, and the whole lookup ended `send-failed` with a second candidate still in its set. The `route_msg` forwarder and the origin of `routeMessage` have the same shape: choose, await, send.

With the flag on, a chosen hop is tentative until its send issues. After the awaits the hop re-reads liveness; on a dead edge it takes the next eligible candidate under the same deadline, bounded by the candidates it already collected, and it charges `queried`, `path` and `hops` only when the send issues, so an unsent candidate is never a traversed hop. A send that throws an edge loss (no route, no channel, peer died) re-selects the same way; a timeout or an older hop's "no handler" does not, so a slow mesh is never charged twice. Each re-selection logs `lookup-reselect` at the hop that made it, and the origin's `relay-signal-origin` line carries `failReselects`.

This is NOT the rest of the packet. The lookup veto before a relayed signal, the alternate-path probe and the liveness contract at every table write are items A, B2 and C of 7cb47a7 and are not built. The 95 "no route" failures that happened at nodes outside our fleet in the same window are not addressed; their cause is unread.

**Arming.** Every relay launch path carries `LOOKUP_RESELECT=1` (fleet.sh, like `SUB_TERMINAL_VERIFY`); the droplets through the `axona-relay@.service.d/arm.conf` drop-in, read back from each process's `/proc` environment; axona-win through the service manifest, applied by `relayctl install` between the two rolls and read back from the registry. The relay's plain-log banner now prints `arm SUB_TERMINAL_VERIFY=… LOOKUP_RESELECT=…` at start, so the armed state is read from the log. `LOOKUP_RESELECT=0` is a control arm; unset takes the default.

**Proof.** `fence_lookup_reselect`, 14 checks on real AxonaPeers over the sim transport, bound-only, the death FORCED by a wrapper on the awaited stage: OFF reproduces the 4.124.0 record (send-failed at hop 1, `connected:false`, the dead hop already in the path); ON finds the target through the other candidate with zero sends to the dead one, on the acked walk and the recursive step, at the forwarder and at the origin; the default is OFF, the env arms it, an option wins. Seven mutants each turn it red. Suite 300 of 300 on the tagged tree; an earlier run of the same change read 298 of 300 on the two known intermittents.

**What would make this wrong.** The 34 are consistent with this mechanism; no record proves it per record, because these logs hold no attempt join. The number to read next is `send-failed` with `connected:false` at our relays, and `lookup-reselect` lines, in an equal window after this roll; this roll was staggered over nine minutes with two Windows restarts, so the window is not the same shape as the 4.124.0 one.

## v4.123.0 → v4.124.0 — a root answers an offer from a claim that outranks it (2026-10-24)

**Deployed 2026-10-24 on David's word ("Let's merge"), after council review (Aster accept a0716415, Orion 5adb4c51, Vega f35059f2): kernel 4.124.0 (tag → 7d65378, three commits over 4.123.0, the change 1d1bc95 with comment corrections a2a5cfd); relay 0.173.0 (a14fea7, vendor only); bridge 2.173.0 (b855f0b, pin and README) on B1, B2, east and west, `STRICT_MIN_KERNEL` left at 4.118.0; 48 relays rolled with no reset, Air 6, M1 8 and Linux 5 at 02:02Z, Windows 20 at 02:03Z (services, RESULT=OK), droplets 3+2+2+2 at 02:07Z; chat 0.100.0 (cedc29c, bundle index-dxUx8iOL.js), share 0.59.0 (ffd34c5), portal 0.35.0 (87d3e7a), dht-sim 0.142.0 (0c4a251). No new frame: one new value of an existing field.**

What does a root say to an offer from a claim that outranks its own? Until now, nothing. A dual-root merge offer comes from the claim that believes it loses. When it in fact wins, a higher epoch against a closer root, the receiving root logged `merge-offer-loses`, took the offerer as its own candidate, and sent no reply. The offer had reached it, so after `MERGE_OFFER_TIMEOUT_MS` the offerer's sweep read the silence as a legacy winner and ran `merge-legacy-fallback`: the higher-epoch claim stepped down toward the root it outranks, by the delta-only SPLIT_UNION path. The fleet logs hold 3 such fallbacks against 299 completed rounds in a 4.121.0 window and 1 against 198 in a 4.122.0 window, counted by event name (an earlier count also matched the root-transition line that names each event, and doubled both). They do not say which of those were this silence and which were routes that failed.

The root now answers with the refusal it already sent when it holds no claim, carrying the new disposition `outranked`. The offerer closes the offer, keeps its claim and drops the candidate. The root's own offer then runs the round the relation calls for.

This is NOT a fix for a lost answer. A root that cannot route to the offerer loses the answer the way it loses its own offer, and the offerer still falls back. Whether an unanswered offer should ever license a step down is a separate design, open in council.

**What else rode.** Nothing beyond the change and the version. The REPLAYACK row's error contract names `not-root` and `outranked`.

**Proof.** `fence_merge_offer_outranked`, three fully linked real AxonaPeers, the higher-epoch root's announcement held so that it offers first: the receiving root logs `merge-offer-loses` and the offerer logs the refusal; the offerer keeps its claim with no fallback after a sweep past the offer timeout; the round then completes and the higher-epoch root holds both bodies. Two mutants each turn all three checks red. Aster ran it and three neighbouring merge fences (17 assertions) from a clean archive of 1d1bc95, with seven further handler checks of her own; she did not rerun the suite, the mutants or the released tag. Suite 298 of 299: smoke_turn_cred_refresh, which fails alone 2 of 3 on the untouched 4.123.0 tree as well.

**What would make this wrong.** A receiving root whose epoch the offerer cannot compare, so that both sides believe they outrank the other. The relation is total over (epoch, distance), and the fence does not test a tie.

## v4.122.0 → v4.123.0 — the lookup walk is acked per step (2026-10-23)

**Deployed 2026-10-23 on David's word ("Make the lookup iterative, then roll it"; "Roll it now, and send council the merge fix"): kernel 4.123.0 (tag → 5fe975d, two commits over 4.122.0 on branch `lookup-fail-reason`); relay 0.172.0 (4f8b3e6, vendor only); bridge 2.172.0 (ac0e9d0, pin and README) on B1, B2, east and west, `STRICT_MIN_KERNEL` left at 4.118.0; 48 relays rolled with no reset, Air 6, M1 8 and Linux 5 at 18:17Z, Windows 20 at 18:31Z (services, RESULT=OK), droplets 3+2+2+2 at 19:23Z; chat 0.99.0 (6913abc, bundle index-B0plYDSj.js), share 0.58.0 (a8b6b44), portal 0.34.0 (bd4ce51), dht-sim 0.141.0 (490ec86). Two new wire frames, `lookup_walk` and `lookup_done`; a node without them is still served.**

Why did a lookup to a node one hop away fail after five seconds? 4.122.0 named it: 234 of 303 failed lookups ended "timeout awaiting lookup_step" at the first hop, median 5,090 ms. The walk was recursive. Each hop answered its caller only when the rest of the walk had answered it, so the originator's single 5 s request timeout had to cover the whole walk, and a slow walk read as "not found" whether the target existed or not.

The walk cannot be driven from the originator: a node can send only to nodes it holds a channel to. So each step is acked instead. A hop answers `lookup_walk` with an ack as soon as it has taken the walk, then forwards on its own. The result comes back as a one-way `lookup_done`, one predecessor at a time along the walk's path. A request's timeout now covers one step. The originator gives the whole walk `LOOKUP_WALK_DEADLINE_MS`, 12 s, and a walk that runs out ends with reason `walk-deadline`. A next hop with no `lookup_walk` handler, a seat or an app on an older kernel, gets the old recursive `lookup_step` for that hop. `LOOKUP_WALK=false` is the 4.122.0 walk.

The first half hour with every relay on 4.123.0, 19:27Z to 19:57Z: 212 relayed offers and answers left our relays, 31 were withheld on a lookup's "not found", and 4 of those were the 5 s `lookup_step` timeout, each at a hop the walk handed to the recursive step. None ended at the walk deadline. 26 carried no reason, which is what a hop on an older kernel returns. This is NOT yet a comparison with 4.122.0: that sample was taken in the 23 minutes right after its roll, 2,059 records, and this one starts an hour after the laptops rolled, at a tenth of the volume.

**What else rode.** Boundary-5 has two more rows, and the registration manifests moved by those two sites plus line numbers.

**Proof.** `fence_lookup_walk`, 9 checks on a chain of six real AxonaPeers over the sim transport, bound-only, with a 300 ms request timeout and every hop slowed 120 ms: the recursive walk fails at hop 1 with a timeout, the acked walk finds the target past one timeout with all six nodes on its path, an older next hop gets `lookup_step`, a hop that takes the walk and drops it ends at the deadline, a send failure deep in the walk comes back with that hop's facts, and the walk is the default. Four mutants each turn it red. Suite 297 of 298: `fence_merge_sim_partition`'s hand-fork scene. In that scene the true root's route to the fork sometimes stops one hop out at a node with no closer neighbour, which the fixture's random ids decide. The true root then cannot answer the fork, and the fork falls back. Walk on, that scene failed 4 of 10 runs; walk off, 2 of 10. That does not separate the two.

**What would make this wrong.** A walk that ends at the deadline because a hop dropped it, not because the target is absent. A dropped `lookup_done` is not retried; the deadline is the only bound.

## v4.121.0 → v4.122.0 — a failed lookup says why (2026-10-23)

**Deployed 2026-10-23 on David's word ("Log why each lookup fails, then roll it"): kernel 4.122.0 (tag → 67bc0f2, two commits over 4.121.0 on branch `lookup-fail-reason`); relay 0.171.0 (d5686f1, vendor only); bridge 2.171.0 (12b5e81, pin and README) on B1, B2, east and west, `STRICT_MIN_KERNEL` left at 4.118.0; 48 relays rolled with no reset between 04:04Z and 04:09Z, Air 6, M1 8, Linux 5, Windows 20 (services, RESULT=OK) and droplets 3+2+2+2; chat 0.98.0 (3c604c0, bundle index-8Eteaeoj.js), share 0.57.0 (b39e195), portal 0.33.0 (16733bd), dht-sim 0.140.0 (a4dec35). No wire change.**

Why does a lookup say "not found" for a node another relay is talking to that same minute? 4.121.0 showed the relay gate withholding 42% of relayed offers on that verdict, and 599 of 1,234 withheld signals went to a target another relay reached within 60 s. A lookup returned only true or false. It now returns why: `stalled` (nothing closer left to try), `max-hops`, `node-down`, or `send-failed`, and for a failed send it names the hop that failed, the next hop it tried, whether it held a channel to it, whether the bound-only open made one, how that next hop entered its table, and whether it was the target itself. The reason travels back over the `lookup_step` replies to the node that asked, and the gate's `relay-signal-origin` line now carries it.

The first five minutes on M1 named the cause. Of 103 withheld signals with a reason, 80 failed at the FIRST hop with "timeout awaiting lookup_step", to a peer the originator was connected to. The walk is recursive: each hop answers only when the rest of the walk has answered, and the originator waits 5 s (`DEFAULT_REQUEST_TIMEOUT_MS`) for all of it. A walk longer than 5 s is reported as not found, whether the target exists or not. Another 133 carried no reason, which is what a hop on an older kernel returns.

**What else rode.** Nothing beyond the change and the version. The E0 and E2 registration manifests moved by line numbers only.

**Proof.** `fence_lookup_fail_reason`, 7 checks on real AxonaPeers over the sim transport with a bound-only open, as the web transport does: found, stalled, a table entry with no channel behind it failing at hop 1, the same failure one hop away carried back over the wire, and the gate's line naming it. Four mutants each turn it red. `max-hops` and `node-down` are tagged and not fenced. Suite 296 of 297; smoke_turn_cred_refresh fails alone on the untouched 4.119.0 tree as well.

**What would make this wrong.** A timeout that is right: a target that left mid-walk. The five-minute sample is one host; the fleet-wide count comes next.

## v4.120.0 → v4.121.0 — every hop says what it did with a relayed offer (2026-10-22)

**Deployed 2026-10-22 on David's word ("Trace the relayed signal hop by hop first"): kernel 4.121.0 (tag → a99b2c6, two commits over 4.120.0 on branch `signal-hop-trace`); relay 0.170.0 (ef125bb, vendor only); bridge 2.170.0 (fc51564, pin and README) on B1, B2, east and west, `STRICT_MIN_KERNEL` left at 4.118.0; 48 relays rolled with no reset between 23:30Z and 23:35Z, Air 6, M1 8, Linux 5, Windows 20 (services, RESULT=OK) and droplets 3+2+2+2; chat 0.97.0 (c873b82, bundle index-CrMIsnsg.js), share 0.56.0 (99bb35f), portal 0.32.0 (76a7490), dht-sim 0.139.0 (193ba3d). No wire change.**

Where does a relayed offer go missing? 4.120.0 answered half of it. Joined by attempt id across all 48 relays between 20:09Z and 21:09Z, 337 of 449 failed dials to our relays never produced an offer at the target, and the target logs every offer that reaches it. This release logs the other half. The node that sends an offer or answer now logs `relay-signal-origin`: the reachability verdict that gates the send, and what the route returned. Every node it passes through logs `relay-signal-hop`: delivered, forwarded and to whom, or stopped and why. Offers and answers only; no SDP, address or port.

The first five minutes on M1 already read differently from the guess. The origin does not send a relayed signal at all unless an iterative lookup first finds the target, and the lookup's "not found" was cached for five seconds and logged nowhere. On M1's eight relays, 240 offers and 32 answers stopped there, against 374 delivered, while only 28 routes ended at a node that was not the target and 9 hops failed to send.

**What else rode.** Nothing beyond the change and the version. The E0 and E2 registration manifests moved by line numbers only.

**Proof.** `fence_signal_hop_trace`, 12 checks on real AxonaPeers over the sim transport: a forward names its next hop and whether it held a channel to it, the target logs delivered, a walk to an id nobody holds ends terminal-not-target, candidates and other routed types are not traced, and each origin verdict is named. Six mutants each turn it red. Suite 294 of 296. smoke_turn_cred_refresh fails alone as well, 2 of 4 on the untouched 4.119.0 tree. fence_merge_sim_partition passed 4 of 6 on both 4.121.0 and 4.120.0 run interleaved, with the machine at a load of about 7. Both are timing failures this release does not touch.

**What would make this wrong.** A lookup that is right to say "not found": a target that left, or one the dialer learned about from a stale hint. The trace says the send was withheld, not that the target was there.

## v4.119.0 → v4.120.0 — a trace for the dials that never open, and early candidates kept on Node (2026-10-22)

**Deployed 2026-10-22 on David's word ("Add the logging and the polyfill fix, then roll it", after 18:51Z): kernel 4.120.0 (tag → 027a431, three commits over 4.119.0 on branch `signal-trace`); relay 0.168.0 (12d4c40, vendor only); bridge 2.169.0 (369c477, pin and README) on B1, B2, east and west, `STRICT_MIN_KERNEL` left at 4.118.0; 48 relays rolled with no reset between 19:34Z and 19:40Z, Air 6, M1 8, Linux 5, Windows 20 (services, RESULT=OK) and droplets 3+2+2+2; chat 0.96.0 (e8114d8, bundle index-v6FY_oW9.js), share 0.55.0 (bbdd40d), portal 0.31.0 (c2860a3), dht-sim 0.138.0 (16dcffa). No wire change.**

Where does a dial that never opens stop? The relay logs could not say. Between 15:20Z and 18:50Z the six LAN relays read logged 177 negotiation timeouts, every one of them ICE checking with no candidate pair after 30 s, and the far end's log could not be matched to any of them: an answered channel is logged under a three-character bridge id and named only after it binds, so the far end's silence meant nothing. This release adds the lines that join the two ends. The dialer logs `offer-sent` with its connection's incarnation and the wire attempt id; the answering side logs `offer-recv` with the same attempt id, before any drop or refusal; the dialer logs `answer-recv` when the answer arrives, `answer-applied` when it takes, and `first-remote-candidate` once per attempt; the transport logs `signal-path`, which way each offer and answer left: the mesh relay, the door, the bridge, or nowhere. No line carries an SDP, an address or a port.

The fix rode with it. node-datachannel 0.33.4's polyfill answers `remoteDescription` with a new, empty, TRUTHY object before any SDP is set; a browser answers null. The transport queued early candidates only when that answer was falsy, so on every Node peer a candidate that beat the offer or answer went straight to libdatachannel, which threw "Got a remote candidate without remote description", and the candidate was lost. The test is now the description's type. This is not the cause of the 177: 11 candidates were lost that way in the same window, none of them on a failed dial.

**What else rode.** Nothing beyond the change and the version. The E0 and E2 registration manifests moved by line numbers only.

**Proof.** `fence_signal_trace`, 21 checks: early candidates queued and flushed on both the polyfill's shape and a browser's, each trace line present with its join key, an offer that is then dropped still traced, no SDP in any line. Six mutants each turn it red. Suite 294 of 295; the one failure, smoke_turn_cred_refresh, passes alone 24 of 24, cause unconfirmed and the logs kept.

**What would make this wrong.** A trace that cannot be joined. The join key is the attempt id that every offer, answer and candidate already carries; a legacy peer that sends no attempt id leaves its dials unjoinable, and none is admitted at the 4.118.0 floor.

## v4.118.0 → v4.119.0 — a metric topic keeps only its newest snapshot (2026-10-22)

**Deployed 2026-10-22 on David's word ("Release the metric-snapshot fix", 13:4xZ): kernel 4.119.0 (tag → 2cf25a7, two commits over 4.118.0 on branch `metric-latest-only`, the change 2ff27b3); relay 0.167.0 (d02af1f, vendor only); bridge 2.168.0 (3a1ff63, pin and README) on B1, B2, east and west, east first at 14:19Z, `STRICT_MIN_KERNEL` left at 4.118.0; 48 relays rolled with no reset between 14:49Z and 15:16Z, Air 6, M1 8, Linux 5, Windows 20 (services, RESULT=OK) and droplets 3+2+2+2; chat 0.95.0 (9a7f15d, bundle index-CExhP3n1.js), share 0.54.0 (739dd60), portal 0.30.0 (23dd273), dht-sim 0.137.0 (5480c57). No wire change. The MCP seats run 4.118.0 until their owners restart them; 4.118.0 is still admitted.**

How many copies of a subscriber count does anyone need? One, the newest. The cache kept every one. A topic's root publishes a snapshot of its counts to the topic's metric topic every 20 seconds while anyone holds the metric subscription, and axona.chat holds one for every topic a tab has open. Each snapshot sat in the 24-hour cache like any other message. Three hours after the 4.118.0 reset, a fresh reader found nine eagle metric topics holding 536 to 549 snapshots each; by 07:36Z the axona.chat metric topic at the axona.bot seat held 1,024, the per-topic cap, and was dropping its oldest to take each new one. That is about 4,320 snapshots per open topic per day, at every holder, and a reader uses the last.

From this release every holder keeps ONLY the newest snapshot of a metric topic. A body older than the newest held is not cached at all, because the cache is kept in arrival order and a late replay of an old snapshot must not displace a newer one. A holder decides a topic is a metric topic once, from a descriptor bound to the topic id: the topic id is a hash of the name, so a body whose name says `axona:metric:` and whose id does not match is NOT believed. That matters on the relay delivery path, which does not verify signatures; a forged metric name would otherwise erase an ordinary topic's history at that relay. Pinned bodies (dual-root 4(d)) are exempt, as they are from the caps. Ordinary topics are untouched.

This is not a change to what a reader sees. A reader that subscribes `since: 'all'` still gets the newest snapshot first and every update after it. What it no longer gets is a day of history it never asked for. A reader that wants a trend records the live updates itself.

**What else rode.** Nothing beyond the change and the version. A holder still on 4.118.0 keeps the full history until it rolls.

**Proof.** `fence_metric_latest_only`, 25 checks across eight scenes: in-order and newest-first ingest, an ordinary topic beside it, a forged metric name, history held before the kind was known, a pinned body, the relay delivery path and the root's live publish path. Seven mutants each turn it red: no superseded skip, no trim, a trim that ignores pins, no decision on the stamped, publish or delivery path, and a delivery path that decides without binding. Suite 293 of 294 on 2ff27b3 and again on 2cf25a7; the one failure both times is fence_merge_sim_partition (H1, H2 in the full run), 6 of 6 alone, as at 4.118.0, cause unconfirmed and the logs kept. The roll moved every standing topic's root without losing a body: council kept its one message under a new root and jokes kept twelve.

**What would make this wrong.** A reader that depends on replayed snapshot history. None is known: axona.chat reads the newest, and `peer.metrics()` returns the freshest it sees.

## v4.117.0 → v4.118.0 — both machines ON by default, and the door floors the kernel at 4.118.0 (2026-10-22)

**Deployed 2026-10-22 on David's word ("Let's do a full arm of both. Set the version to 4.118.0, have the bridges block any version earlier than that and reset the entire fleet", 00:2xZ): kernel 4.118.0 (tag → 1cb3764, one commit over 4.117.0 on branch `topic-lifetime`); relay 0.166.0 (0500c89, vendor only); bridge 2.167.0 (274a95a, pin and README) on B1, B2, east and west, each recreated with `STRICT_MIN_KERNEL=4.118.0`, east first at 00:53:13Z; 48 relays reset to 4.118.0 by the fleet tools between 00:55Z and 01:16Z, Air 6, M1 8, Linux 5, Windows 20 (services, RESULT=OK) and droplets 3+2+2+2, every replacement bonding through the recreated door at once; chat 0.94.0 (2551a90, bundle index-CLnXlj7V.js), share 0.53.0 (1da1b74), portal 0.29.0 (7603064), dht-sim 0.136.0 (924d779). Nothing is set by environment any more: both machines are on because the kernel says so. The four MCP seats were refused at the door from 00:53Z until their owners restart them on the new relay checkout.**

What happens when half the holders of a topic obey the lifetime rule and half do not? The one day the rule ran armed by environment, 2026-10-21, answered that. A root whose demand had been zero for a drop window ended its topic and sent three notices; a holder that never honoured the notice, a seat on an older kernel, an app, or the relay generation being replaced, renewed its subscription two seconds later; the root re-formed on that renewal and ended again three minutes on. One droplet cycled a single test topic that way all night. At the bridges the same loop ran on thousands of topics. The fleet went from 1,730 roles before the arming to 63,338 by the evening, the front door stalled under the replication of it, and the machine was disarmed by David's word the same night.

The residual the design accepted, a late renewal regenerating a root that the next pass removes, is bounded only when every holder honours the notice. This release makes that true by construction instead of by hope. Both machines are ON by default: `TOPIC_LIFETIME_DEFAULT` and `MERGE_CAPABLE_DEFAULT` are 1, so every node on 4.118.0 arms itself, apps and seats included, and `TOPIC_LIFETIME=0` or `MERGE_CAPABLE=0` is the only way to run one unarmed. And the four bridges set `STRICT_MIN_KERNEL=4.118.0`, so a node on any earlier kernel is refused at the door with 4426. An unarmed holder cannot join. The mixed-fleet limit of the 4.117.0 notes is closed by the floor, not by code.

This is not a fix for the regeneration loop. A 4.118.0 holder that misses the notice, partitioned through all three sends, still renews and still regenerates, and the next pass still ends it; what the floor removes is the holder that CANNOT honour the notice. The fence for the bounded case is still owed to the packet.

**What else rode.** Nothing in the kernel beyond the two defaults and the version. The station-data population that filled the fleet on 2026-10-21, about 11,000 topics across regions no relay serves, was not the arming's doing and is not this release's: it expires by the 24-hour TTL and is cleared from relays and bridges by this release's full reset.

**Proof.** The same suites as 4.117.0, now run with both machines on by default: 290 of 293 on the first run (the TURN credential flake and the two pre-merge smokes before their pins), 291 of 293 on the second (the TURN flake and fence_merge_sim_partition, the known wall-clock fence, 6 of 6 alone), cause unconfirmed for both and the logs kept. Two smokes written against the pre-merge kernel now pin the merge machine off with the reason in their source: a demoted ex-root once left within two tick rounds and a wrong root holding a body was once demoted within 15 seconds; armed, a root with custody is never demoted without a union, which is the packet's guarantee, and the loser serves until the merge's last step. Armed counterparts for both scenes are owed. The lifetime fences (246 checks) and the dual-root fences pin their own arming and are unchanged. The one day of field data is in `ops/STATE.md` for 2026-10-21 and the census files beside it.

**What would make this wrong.** A node class that must stay on an older kernel. None is known: the apps re-pin with every release, the seats reload at their owners' hands, and Howard's suite installs the kernel it is told.

## v4.116.0 → v4.117.0 — a topic ends when nothing wants it, OFF by default (2026-10-20)

**Deployed 2026-10-20 on David's word ("Release 4.117.0 with flag off", 22:02Z): kernel 4.117.0 (tag → 453ca96, twelve commits over 4.116.0 on branch `topic-lifetime`, the build 04dd259); relay 0.165.0 (8661a74, vendor only); bridge 2.166.0 (b6e8f3b, pin only) on B1, B2, east and west; 48 relays, Air 6, M1 8, Linux 5, Windows 20 (services, RESULT=OK, 86 seconds for the twenty slots) and droplets 3+2+2+2, every slot bridged and bonded with no restart; chat 0.93.0 (dcf0a8b, bundle index-D05nYq3q.js), share 0.52.0 (8978ad0), portal 0.28.0 (b0e3bba), dht-sim 0.135.0 (4eb27ed). The lifetime machine is OFF: `TOPIC_LIFETIME` is set nowhere, and an unarmed node behaves as 4.116.0. Arming is a separate word. The empty-role grace stays on; the dual-root machine stays off. Deployment rows and counts are in `ops/STATE.md`.**

What ends a topic that nobody reads? Before this release, nothing did on purpose. A root with no subscriber waited out the 24-hour idle TTL or, since 4.116.0, a five-minute grace, and its backups and children each timed out on their own clocks. A topic whose readers had all gone could still be regenerated by one late renewal, a child that stepped down kept its body, and a notice from a dead generation could end a reader attached to a live one. The 2026-10-19 census read about 3,000 roles and 1,886 seats over 802 topics, 755 of them single-use test topics, and David's answer was the rule in this release: a subscription has a time limit and is renewed, a root whose demand has been zero for one drop window tells its tree so, and after the notice no node references the topic or its subscribers.

This is behind a flag. `topicLifetime` is a kernel option, read from `TOPIC_LIFETIME=1` in the environment, and nothing in this release sets it. An unarmed node behaves as 4.116.0 on every path except two: it registers the two new frames, TOPIC_TERMINATED and REHOME, and it is counted in the unarmed suite as such. Arming is a separate word.

**What a node does when armed.** Every role carries a generation, the pair (root id, epoch), on DELIVER, REHOME, REPLICATE and the termination notice. Demand is counted from seats: a reader counts one, a child counts its own readers, a standby backup counts nothing, and a seat lasts one drop window after its last renewal. A root whose demand has been zero for a drop window, holding no body, no open custody and no local intent, marks itself dismantling before it sends the first notice, sends three rounds to its seats and replicas, and retires on the tick after. A backup drops its appointment on the notice unless it holds a body the root never had. A child forwards the notice to its seats and retires. A reader gets one `{terminated, generation}` row and its subscription stops; the app re-subscribes to form the next generation, which mints above the ended epoch on the same node. A backup's lease is renewed only by a REPLICATE that names the generation and its issue time, accepted within one delivery bound plus skew, forward-only in epoch. A child with fewer than two readers for 90 seconds, a reachable upstream and no untransferred body steps down with a REHOME to its seats, an UNSUB to its parent and a 300-second cooldown. Nothing survives the end of a generation on any node that saw its notice; the one residual, a holder partitioned through both the kill and the notice, serves a deleted body until its own TTL, and is recorded, not passed.

**One attachment per topic per node.** Aster's thirteen counterexamples on the build and three more on the fixes were each confirmed from source and closed one by one, and most of them were about which parent a reader believes. The build settled on one record: each SUB carries an attempt nonce, each DELIVER echoes it, and a node decides once, three ways, what a DELIVER is. A reply to a live newer attempt commits a new parent and generation. A frame from the selected parent at the current root and an epoch not lower moves the attachment forward. Anything else is data only: bodies are cached, nothing is pinned, no custody is credited. A delegated seat is handed over by its selected parent with one empty DELIVER, and that handover carries the accepted generation with the parent change. A backup appointment is a separate obligation from a reader's attachment, and a termination notice ends only the obligation whose generation it names. A tombstone belongs to every obligation that delivered it, and an obligation's end drops only its own.

**Proof.** Six fences, 246 checks, armed by their fixture whatever the environment says: fence_topic_terminated 128, fence_standby_lease 45, fence_child_step_down 44, fence_topic_demand_stamp 8, fence_deleted_body_bound 8 and fence_topic_late_renewal 13, the last a fabric of four real managers in which a late renewal regenerates an empty root that is gone within one window. Thirty-eight mutants, each one fix deleted, each red. The full suite at 04dd259, alone on the box: armed 293 of 293; unarmed 292 of 293 and then 291 of 293, three real-time fences failing once each over the two runs (the single-pinger H1 scene, the TURN credential smoke, the merge partition fence), each of the 293 passing in at least one run, none a lifetime fence, and none with a confirmed cause. Council: Aster accepts the reviewed corrections narrowly (1ae68749), as acceptance of the fixes and the evidence accounting and not as a release or arming recommendation; Orion ran the fences and mutants from source at each step (ef7f188e); Vega lifted its correctness block at 04dd259 (3144d3f4). The packet is `architecture/Axona-Topic-Lifetime-v0.1.md` v0.14 (e78d876), Part 10 its 28 departures from the design as reviewed.

**What this does not do.** Unarmed, nothing changes in how a topic lives or dies. Armed, a mixed fleet is the limit: an old kernel's bare standby SUB reads as a reader, so a root with a 4.116.0 backup never terminates until that backup is rolled, and a 4.116.0 root recruits no new backup from a 4.117.0 node. The thin-branch step-down waits a drop window plus 90 seconds after the last reader leaves, not 90 seconds, because a seat outlives its reader by one window. Clock skew beyond 15 seconds between a root and a backup can admit a stale grant as well as refuse a fresh one; AX-TIME is the separate design for that. What would make the rule wrong: a reason to keep a topic that its seats do not show. None has been named.

## v4.115.0 → v4.116.0 — an empty root is kept five minutes, not a day (2026-10-19)

**Deployed 2026-10-19 on David's word ("release it", 16:40Z): kernel 4.116.0 (tag → 0c9ec13, four commits over 4.115.0 on branch `empty-role-grace`); relay 0.164.0 (0b34bc3, vendor only); bridge 2.165.0 (0a47621, pin only) on B1, B2, east and west; 48 relays — Air 6, M1 8, Linux 5, Windows 20 (services, RESULT=OK), droplets 3+2+2+2 — M1 slot 7 was killed by the relay watchdog 30 s after its restart (a 30 s event-loop stall, the known freeze class, no macOS dump) and was re-added by the fleet tool at 20:16Z; chat 0.92.0 (7eb6649, bundle index-Ba25BwoK.js), share 0.51.0 (c91db11), portal 0.27.0 (d065780), dht-sim 0.134.0 (f484daf). Nothing to arm: the grace is a policy, on by default, `ROLE_EMPTY_GRACE_MS=0` restores the old pin. The dual-root machine stays off.**

Why does a fleet that reaps on time still carry a thousand empty topics? Aster's census of 2026-10-18 counted 1,011 ROOT roles holding no body and seating no subscriber, 483 of them on Air. One grizzly relay's journal over seven days answered: the reapers fire exactly as their fences say, 1,315 idle root reaps and every one in the 24-hour bucket, and the same relay forms 190 to 285 roots a day for single-use test topics. Its census row, 188 roles and 188 empty, was one day of formation held for one day. A keyspace host exempted an empty root from the on-sight reaper and let it wait out the idle TTL, anchored on the last stamp. A deletion is a stamp, so a deleted topic lived 24 hours after its deletion with nothing in it.

This is not a missed reap. It is a retention policy for a role that holds nothing.

**The grace.** A keyspace host's pin on an empty root is now a bounded grace of five minutes, measured from the last tick on which the role held anything: a body, an active tombstone or merge custody, a seated subscriber or child, a backup seat, a metrics lease, local intent. `emptySince` is stamped by the first tick that finds the role holding nothing and cleared when it holds anything, so a beacon, a renewal or a duplicate kill restarts nothing. A spent grace drops the pin; the on-sight rule takes the role, logged `why=empty` and counted apart as `reaped.empty`. The 24-hour idle TTL, the on-sight rule and every exemption are unchanged. Five minutes is 6.7 times the 45-second root verify and ten times a publisher's 30-second re-send: a policy choice, not a bound on scheduler suspension. At the measured rate a relay holds under one empty root at rest instead of about 200. The historical inventory clears on each node within five minutes of its restart, on that node's own evidence.

**A retired role refuses every commit that resumes on it.** Aster's review (edfdd869, 8279eace) found two holes, both confirmed from source. A kill parked in its signature check could resume after the reaper had detached its role, record a tombstone on the dead object, and be acked: the only refusal was for a role that had been REPLACED, and an unreplaced detached object passed. And the duplicate-kill path acked without reading the cut's refusal. Now `_retireRole` is the one detach site — the four reaper paths and `resetState` all call it — and it marks the object and moves its generation before deleting it; the cut predicate refuses a marked role, replacement or not, while a role never registered carries no mark and still commits. A refused write is forwarded where a path exists and otherwise left unacked for its sender's own retry. The duplicate kill commits under the same cut as a fresh one, is forwarded on refusal, and takes no fresh stamp: before this a re-sent kill advanced the idle anchor and burned a sequence slot.

**Proof.** fence_role_empty_grace 35 checks; fence_role_retired_cut 18 checks, among them a kill parked across a retirement with and without a replacement, a parked body, the duplicate under a gate, and the bulk reset. Mutants: the pin ignoring the grace, nine red; the retirement mark and generation move removed, seven red, reproducing Aster's counterexample line for line; the duplicate's refusal branch removed, one red. Full suite 286 of 287 on each of four runs, the one failure the TURN credential flake. fence_merge_sim_partition went red in 2 of 6 runs alone at HEAD, with the retirement neutralized, and with the grace disabled alike, at load average 18 on 16 cores: a wall-clock fence on a loaded host, not the change. Council: Aster closed both counterexamples and its reset qualification (87632cbb, fcfdbef1); Orion (0d28428f, 2c89a767) and Vega (aaffb1ba, 622462a6) accept the design.

**What this does not do.** No change to the 24-hour TTL, to standby backups, to leases or local intent. The idle branch still ignores seated demand, as before. No metadata export: Aster's M0 is a separate decision. One relay's seven days is the evidence for the shape, not a per-topic proof for every historical role or for Windows, which has no per-topic journal. What would make the grace wrong: a retention reason a role can have that its own state does not show. None has been named.

## v4.114.1 → v4.115.0 — two roots for one topic, reconciled (2026-10-18)

**Deployed 2026-10-19 01:2xZ on David's word ("release it", 2026-10-18): kernel
4.115.0 (tag v4.115.0 → 28db1bf; the build is 5daca18), relay 0.163.0 (c466ace),
bridge 2.164.0 (f816af4), both testnet bridges, both production bridges, 48
relays (Air 6, M1 8, Linux 5, Windows 20, droplets 3 + 2 + 2 + 2), chat 0.91.0,
share 0.50.0, portal 0.26.0, dht-sim 0.133.0. Built on branch `dual-root` from the design packet
`architecture/Axona-Dual-Root-Reconciliation-v0.1.md` (v0.15, 14a6bd8). The
reconciliation is OFF by default: `mergeCapable` is a kernel option, read from
`MERGE_CAPABLE` in the environment, and nothing in this release sets it. An
unarmed node behaves as 4.114.1 on every path except four that ride any node:
the custody-alive reaper guard, the ADOPT acknowledgement with pending
delegation, the tombstone-only answer to a pull, and the pinned-tombstone
expiry. Arming is a separate word. Deployment rows and counts are in
`team-updates/TEAM-UPDATE-v4.115.0-dual-root.md` and in `ops/STATE.md`.**

What happens when two roots hold one topic and neither can see the other? On
2026-10-16 #council split during a relay roll: a relay born as an empty root
took David's post while every seat stayed on a root the fleet did not back, for
nine hours. The seat's self-verify read the LAST hop of its lookup as the
terminus, and the walk bounced past the true root to its hop cap every 45 s.

- **The verify reads the closest VISITED node of its lookup, not the last
  hop.** The lookup never revisits a node and reports a stall with the closest
  visited id instead of running to the cap. The 2026-10-16 split would have
  ended on the first verify.
- **The birth probe awaits its verdicts.** A try whose every pull reached
  nobody is deferred, not spent, and re-arms once the node can route. The
  Windows relay had spent its three tries inside the 20 s after its restart.
- **A history that crosses into a root leaves a record naming its carrier**
  (`handoff-ingested`, `split-union-pull`, both at info).
- **One election relation between two live claims**: higher epoch wins; at
  equal epoch the XOR-closer wins. The root flag is a transaction: a root
  holding a body or an active tombstone sheds its claim only with a release
  token minted at the end of a completed round; every path that used to demote
  directly, ADOPT included, names a candidate instead.
- **The cut is at the commit.** A write admitted before the cut cannot stamp
  after it; a gated write is forwarded to the winner by name under the winner's
  epoch. The exchange runs by cursor under a correlation id with a manifest,
  one terminal ack counted against retention, a lease anchored at the loser's
  bind, and a correlated completion. The loser holds toward the accepted winner
  whether or not it is closer. A role holding custody is never reaped.
- **On the simulator** a partition heals into one root holding both sides'
  bodies. A root made by hand mints the next epoch and wins under the relation;
  the true root merges into it. The protocol promises the union, not the owner.

Forty-nine fences, each run with the fix and with the fix deleted. Suite 284/285;
the one red is a pre-existing timing flake in the TURN credential smoke. The
gate's bound is 191 s per round at a per-frame service allowance of 250 ms
that is ASSUMED from one hop's median, not measured on a merge; the round
aborts and retries at the bound, so the allowance is a ceiling, not a figure.

Alongside: relay 0.163.0 vendors the kernel (0.162.0 carried the MCP change); its MCP server reports each seat's
roles in `axona_status` and returns the leave ledger from `axona_reconnect`.
`RELEASE-PROCEDURE.md` §6 reads who roots the standing topics before a roll and
cold-reads them after.

---

## v4.114.0 → v4.114.1 — the gate-off seed, and enforcement on (2026-10-15)

**Deployed 2026-10-16 00:04Z, David's word ("Release and turn on enforcement"):
kernel 4.114.1 (tag → 6bc3ff4), relay 0.160.0 (25da74a), bridge 2.163.0
(58fa25f), both testnet bridges, both production bridges, 48 relays (Air 6, M1 8,
Linux 5, Windows 20, droplets 3 + 2 + 2 + 2), chat 0.90.0, share 0.49.0, portal
0.25.0, dht-sim 0.132.0. `release.sh check` COMPLETE at 00:04Z. From this roll
every armed node ENFORCES: M 50, I 50, H 100, pPending 8, cInbound 4 on all 48
relays and both production bridges; the testnet bridges carry the version only.
The relay reads `RELAY_LEDGER_ENFORCE=1`, the bridge `BRIDGE_LEDGER_ENFORCE=1`,
and each hands the kernel `meshLedger: { enforce: true }`; unset keeps the
kernel's default, counting only.**

What did the armed fleet show, an hour after 4.114.0 arming? A relay that runs
the admission gate promoted nine incoming channels and kept one as incoming on a
deficit. A relay that runs no gate, the Linux box, showed zero promotions and
zero incoming, with the ledger holding every accepted channel as incoming while
the table counted it managed. The gate-off seed path was a legacy table insert
that the 4.114.0 guard did not cover.

- **The gate-off seed goes through the same guard as the other legacy inserts.**
  With the pools armed, an accepted (incoming-class) channel offered to a
  gate-off table is reclassed to managed before its entry lands, or the entry
  stays out and a deficit is counted; a managed channel seats as before.
  Fence `fence_pool_promotion` K1–K3; mutant: drop the guard and K1/K2 go red.
- **Enforcement is a launcher switch, not a profile field.** The profile says
  what the bounds are; the switch says whether they refuse. The relay's start
  line now reads the ledger's `enforce` back from the transport, so a node that
  believes it is enforcing has read it, not assumed it.

Suite on the branch: 235 of 236. The red one is `smoke_turn_cred_refresh`,
"back to open with a fresh credential": red in the run, red alone, and red on
the committed tree without this change, though it passed in the full run twice
earlier the same evening. Cause unconfirmed; the log is kept with the session.

What enforcement changes on the wire: a refused offer is answered with a reject
frame and the dialer defers; an unbound inbound negotiation past the fourth is
refused; a promotion at a full managed pool waits for its victim's confirmed
close or ends in a deficit. What it does not change: no node's profile, no
default, nothing on a node that is not armed.

## v4.113.0 → v4.114.0 — two pools: 50 managed and 50 incoming (2026-10-15)

**Deployed 2026-10-15 21:48Z, David's word ("Let's do it"): kernel 4.114.0 (tag →
734cf6a), relay 0.158.0 (0f39e22), bridge 2.161.0 (4eb830f), both testnet bridges,
both production bridges, 48 relays (Air 6, M1 8, Linux 5, Windows 20, droplets 3 +
2 + 2 + 2; the droplets' kernel inferred from unit start times after the vendored
file's mtime), chat 0.89.0, share 0.48.0, portal 0.24.0, dht-sim 0.131.0 (its served
build also carries the simulator's two-pool link model, G7). `release.sh check`
COMPLETE at 21:48Z. NOTHING IS ARMED: no node carries a `meshPools` profile and
`enforce` is false everywhere, so every node runs this code byte-identically to
4.113.0. Built on branch `two-pool` (35af93e), reviewed by Aster, Orion and Vega, the
review's three findings fixed at 9851505 (the addendum below). MCP seats move when
their owners reload; Howard's pin is his.**

How does a node hold 100 peers when its table holds 50? It holds two things.
The MANAGED pool is the 50 peers the node selects and keeps for coverage: the
table it has always had. The INCOMING pool is up to 50 more channels the node
accepts so that nodes which select IT can reach it. The two are disjoint
accounting classes assigned when a channel is reserved, never by who sent the
first packet, and they share one physical bound H. Until this build the kernel
had one table and no class: an unsolicited channel that bound was offered to
the table's gate and, refused, sat bound and charged until a grace timer
closed it. That is the whole of what "incoming" meant.

NOT ARMED BY DEFAULT. A node built without a profile is byte-identical to
4.113.0: one table, the ledger's direction-only predicate, no class on any
record, `enforce: false`. The pools arm only through an explicit
`meshPools` profile at the launcher, and no profile row is adopted here; the
relay M50/I50/H100 and leaf M6/I6/H12 rows are the council's review examples,
carried by the fence and nothing else. Arming them on the fleet is a separate
word, and so is turning enforcement on.

- **G4, the profile.** `pool_profile.js` builds one frozen `{M, I, H,
  pPending, cInbound, serveFloor, promoteMs, hostBudget}` and REFUSES any
  overcommit with the field named: M + I > H, pPending > M, cInbound > I,
  serveFloor > M, a host budget below H plus the door's sockets. Nothing is
  trimmed and nothing borrows. `webTransport({ meshPools })` refuses before
  the mesh exists. Fence `fence_pool_profile` (14 checks).
- **G1, the reservation.** The ledger reserves BEFORE anything physical
  exists: `reserve({ cls, dir, attempt, generation })` under charged +
  reserved ≤ M, ≤ I and ≤ H; `allocate` consumes the token in the same
  synchronous step the PeerConnection is built; an unconsumed token expires
  with the negotiation window; the ONE release stays at the transport's
  confirmed close of the matching incarnation. With enforcement off the
  would-be refusals are counted by class, which is the measurement that
  precedes any flip. The two pending bounds (the guard's `pPending` and
  `MAX_PENDING_RELAY_NEGOTIATIONS`) collapse to one when armed. Fence
  `fence_pool_reservation` (29 checks): M50/I0 enforcing plus forty
  unsolicited offers builds zero PeerConnections.
- **G2, reserve, then retire.** A replacement attempt for a key holding an
  unbound negotiation reserves FIRST; refused at cap, the old attempt stays
  and the offer is rejected on the wire. Until this build the old attempt was
  retired first and the key could end with neither. Replacements on one key
  are bounded (three per negotiation window, then the key sheds). The retry
  takes a fresh reservation, so two incarnations are charged while the old
  PeerConnection closes, as v1.1 §2 says they must be. Fence
  `fence_pool_attempt_fence` (17 checks).
- **G5, the reject frame.** A refused offer is answered, not dropped:
  `sdp-reject {v, attempt, generation, reason}`. The offerer ends only the
  current never-opened attempt the frame names, and the kernel reads a
  capacity reject as a deferral, releasing the guard token without a mark.
  A legacy peer still gets silence and the bounded timeout. Eight saturated
  responders hold a dialer's pending work for no longer than the frames take
  to arrive. The bridge relays the payload untouched (`server.js:1573`). Fence
  `fence_pool_reject_frame` (12 checks).
- **G6, promotion.** An incoming peer offered to the table is PROMOTED in one
  transaction: the gate decides, the ledger moves the class, the table
  commits. At M full and duty-saturated it ends in a deficit and the incoming
  channel is KEPT, since an incoming peer is lawfully incoming; nothing closes.
  While the transaction runs the identity is exempt from elective eviction,
  for at most `promoteMs`. The fill may nominate a bound incoming peer (its
  dial is a promotion). The degree selector releases an incoming channel
  before a managed one. Fence `fence_pool_promotion` (19 checks).
- **G3, one usable set.** `_usablePeers()` is the one iterator over managed ∪
  incoming, deduplicated, filtered the same way (not dead, connected, not
  SUSPECT), read by greedy, the two-hop first-hop set, the fallback hop, the
  `route_msg` handler and `health().degree`. A SUSPECT incoming peer is
  neither routed through nor counted, which closes the green-badge
  counterexample. The two-hop free pass reads the incoming pool, the only
  reverse set that exists in production: `incomingSynapses` has no producer in
  the kernel. Fence `fence_pool_union_selector` (13 checks).
- **G7, the simulator.** dht-sim's link model carries the same classes,
  ceilings and promotion, M-only swap victims, and `poolStats()` says
  `armed: false` on any node that is not armed, so no matrix from the legacy
  single cap can be called "50+50". Fence `fence_sim_two_pools` (17 checks).

**Twelve mutants, each deleting one thing, each red on its named check:**
the M + I > H rule; allocate without a token; release at CLOSING; the class
bound; retire-before-reserve; the shed bound; a reject applied regardless of
attempt; no reject sent; immunity outliving the transaction; closing on a
refused promotion; counting a suspect incoming peer; a victim choice that
ignores class. Suite 236 of 236 on the branch; dht-sim's kernel smokes 69
and the new fence 17.

**Review round, 2026-10-15 20:08–20:40Z (branch moved to 9851505).** Aster's
independent review (council b583c31c) found two P1s and a P2 in 35af93e, and
Vega (590b119b) asked for one armed-path row per legacy table insert. All
four landed on the branch:

- **Armed allocation fails closed.** `allocate` with no consumed reservation
  under an armed ledger recorded an unclassified charge. Now it records
  nothing, returns null and counts `allocUnreserved`; the mesh refuses to
  build a PeerConnection for a state holding no reservation. Fence
  `fence_pool_reservation` A12, B5.
- **The two-hop probe set is the full union.** The first-hop fan-out was the
  usable managed set only; an incoming peer that is not itself closer can
  still name a closer second hop, so every usable incoming peer is probed.
  Fence `fence_pool_union_selector` 5c.
- **Promotion at a full managed pool is a capacity transfer.** The reclass
  was asked before the gate retired its victim, so at M full it could only
  refuse and the lawful-replacement path was unreachable. Now the commit
  runs first (the victim leaves the table, its close is issued) and the
  reclass names the victim: the ledger moves the class at once if there is
  room, or defers the move to the victim's confirmed close and applies it
  there. Nothing is charged twice; the sponsor stays incoming until the
  transfer lands; `reclassPending` counts the window. Fence
  `fence_pool_reservation` A13, `fence_pool_promotion` J.
- **The legacy table inserts** (`_addByVitality`, `_evictAndReplace`) take
  no reservation because the web transport's `openConnection` is bound-only
  and cannot allocate; what they could do was seat an incoming-class channel
  in the table without a reclass. Armed, they now reclass or refuse. Fence
  `fence_pool_promotion` I1–I4.

Five more mutants, each red on its named check. Suite re-run on the branch
after the fixes: 236 of 236.

What the build does not do: it adopts no profile, flips no enforcement,
changes no default, moves no number. The regional hybrid, the Howard envelope
and the architecture tex stay separate words.

## v4.112.0 → v4.113.0 — the ROOT obligation's deadline is three push periods (2026-10-13)

**Deployed 2026-10-13 23:12Z, David's word ("Release 4.113.0 and roll it out"):
kernel 4.113.0 (tag → 4e1a510), relay 0.157.0 (1f1fccb), bridge 2.160.0 (7a32605),
both testnet bridges, both production bridges, 48 relays (Air 6, M1 8, Linux 5,
Windows 20, droplets 3 + 2 + 2 + 2), chat 0.88.0, share 0.47.0, portal 0.23.0,
dht-sim 0.130.0. The fleet is 48 and not 51 because three droplet relays were
retired earlier the same day; that is a fleet change, recorded in the soak team
update, not part of this release. Seen live within a minute of the bridge deploy:
west read pressure 0.28 at a ROOT age of about 50 s, a phase that read 0.80 and
`degraded` that afternoon.**

Why did both bridges report `degraded` with two roles each and zero refusals? The
kernel's capacity metric measures every obligation as age over deadline and calls
the node saturated at 0.6. The ROOT obligation is the full-state push to a root's
replica cohort. Its deadline was the push period itself, 60 s, the same number at
which the push re-arms. So on every node holding a root with state, the ROOT age
swept from 0 to 60 s each minute and the pressure from 0 to 1.0 with it, crossing
0.6 at 36 s. A root serviced ON SCHEDULE read saturated for the last 24 s of every
minute. While it did, the node soft-refused pushed roles and HANDOFF, and the
bridge's `/healthz` reported the phase it was read in: east 0.874 degraded and
west 0.589 ok in one read on 2026-10-13, two phases of the same cycle. Every other
obligation measures a 60 s renewal against a 180 s drop, three to one. ROOT
measured 60 against 60. The defect dates from the D0 obligation table
(2026-07-30), not from 4.112.0.

- **ROOT's deadline is now three push periods.** A new constant,
  `ROOT_FULL_DEADLINE_MS = 3 × ROOT_REPLICATE_FULL_MS` (180 s), is what the
  obligation row reads. The push cadence does not move: the full push still
  re-arms at 60 s of age.
- **What the numbers mean after the change.** A push on schedule, 60 s plus one
  5 s tick, peaks at 0.36. Saturation (0.6) now means a push 48 s late, most of
  a period. Overdue (1.0) means two pushes missed. Before, the worst phase of a
  healthy cycle read 1.08: overdue and saturated at once.
- **What does not change.** The renewal rows (CHILD, BACKUP, HOLDER, APP_SUB) keep
  their 180 s deadline. The 0.6 threshold, the hello-pressure half of the metric
  and the role-count ceiling are untouched. A node whose event loop stalls still
  reads saturated on tick lag, and a root whose push is late by most of a period
  still reads saturated on ROOT.
- **Fence.** `fence_root_obligation_deadline.mjs` (23 checks) drives a root with
  state through the real `refreshTick` at 5 s for 30 simulated minutes with a
  consuming cohort: 30 pushes, max gap 60 s, peak pressure 0.306, never
  saturated, overdue 0 on every tick. With ticks suspended it saturates at 108 s,
  counts overdue past 180 s, and one resumed tick discharges it. Reverting the
  deadline to the period fails 10 of its checks and 3 in
  `fence_service_pressure.mjs`, which is re-pinned to the ratio.

What would make this wrong: a node holding so many roots with state that the
per-tick full-push budget (32 roles) defers a root for ten ticks or more now reads
saturated at a 48 s backlog instead of at the first deferral. Such a node was
reading saturated on every phase before, so the change hides nothing it showed;
it moves the signal from "always" to "when the backlog is most of a period." The
bridges' `degraded` reading was the only place the artefact was visible; after
the release a bridge that reads `degraded` is one whose root push is late, or
whose event loop is lagging.

---

## v4.111.0 → v4.112.0 — the perimeter: one policy for who a node keeps (2026-10-13)

**Deployed 2026-10-13, David's word ("Release 4.112.0 and roll it out"): kernel 4.112.0 (tag → 5507bbb), relay 0.156.0 (61c90b1), bridge 2.159.0 (6b98191). Testnet B1 and B2 at 00:43Z; east and west recreated by `release.sh bridges` at 00:47Z, each verified on its public name, both seated with uplinks connected. Relays: Air 6/6, M1 8/8, Linux 5/5 at 01:02Z; Windows 20/20 at 01:13Z (`RESULT=OK`, no freeze); four droplets 3/3 each at 01:19Z (kernel INFERRED from the restart against the vendored file; the one-core sfo3 host logged two watchdog near-misses and no kill) — 51 of 51. Apps: axona-chat 0.87.0 (served bundle = local build), axona-share 0.46.0 (five tags, APP_VERSION and both module tags), axona-portal 0.22.0, dht-sim 0.129.0. `release.sh check 4.112.0` read COMPLETE at 01:39Z. Not moved: the MCP seats (each owner's restart) and Howard's pin; Howard's suite on 4.112.0 is running from the Linux box with its hour-later repeat chained, and the readings go to `ops/STATE.md` and axona.dev with their conditions.**

Which peers may a node close on its own, and which never? Before this release the
kernel answered twice. The admission gate held the five nearest peers, the sparse
bands and the duty-holders; the mesh's own two retire sites, the degree cap and
make-room, held the duty-holders alone. A bridge could retire one of its nearest
peers that its gate would have kept. And no rule let a closer node in: at a full
table, a newcomer nearer than every held peer was refused whenever its band was
already the densest.

4.112.0 carries Aster's perimeter design (v0.1 with the v0.2 and v0.3 amendments,
accepted at design level after David's request for comments). The rule is one
policy with four reasons, re-derived from current state at every ask and never
leased: NEAR, among the K nearest and not stale; BAND, alone or nearly alone in its
distance band; SERVICE, the bridge's node; DUTY, a role the node owes. Every
elective close asks it, in the gate and in the mesh. Resource-release closes, a
failed negotiation, a replaced attempt, a page resume, consult nothing.

- **A closer node pushes one off.** At a full table a newcomer strictly closer than
  the K-th nearest held peer is admitted, displacing the lowest-vitality edge that
  no reason protects. The displaced near peer keeps its channel if a band or a duty
  names it. Strictly closer is monotone, so the swap needs no oscillation margin
  and cannot ping-pong; under churn that is a tendency, not a bound.
- **A full table still improves.** Once at cap, each maintenance tick searches the
  nearest and dials at most one candidate the gate predicts it will admit by
  displacement. That is the one case where the fill's deficit deferral is bypassed.
- **The bands get their own search.** One probe per tick toward the sparsest band
  inside the held span, so the crossing edges are sought and not merely found by
  chance, and the dial order alternates between the near and band classes.
- **A stale channel loses only its NEAR reason.** It stays charged and stays open;
  the heartbeat's own eviction is what closes it.
- **One K.** The kernel refuses a gate K unequal to the maintenance K at
  construction, and the relay launcher feeds both from one value.

No default number moves: K stays 5, the cap 50, the heartbeat 2 s. The channel
ledger stays in observation mode. Nothing persists across a restart. The five
fences and their six mutants are in the kernel's manifest; one existing smoke was
re-pinned because its refusal had relied on the margin the design removes, and
the file says so.

What would make this wrong: a stale marker that lags the channel's real state
would hold a dead peer as NEAR for up to ten seconds, the heartbeat's own bound.
And K=5 on a fleet of fifty-one relays is close to full connection, so the
displacement rule will rarely fire there; its effect is measurable only on a
population where the nearest five are not everyone.

---

## relay 0.154.0 → 0.155.0 on kernel 4.111.0 — a frozen relay becomes a dead relay (2026-10-12)

**Deployed 2026-10-12, David's word ("Release 0.155.0 and roll it out"): relay 0.155.0 (e950a11, `main` = `testnet`), kernel unchanged at 4.111.0, bridges and apps untouched. Rolled by the tools behind their gates: Air 6/6, M1 8/8, Linux 5/5 at 17:06Z; Windows 20/20 at 17:08Z, every slot restarted and bonded, `RESULT=OK`, no freeze on this pass; four droplets 3/3 each at 17:12Z on node-datachannel 0.33.4 (kernel INFERRED from the restart against the vendored file) — 51 of 51. Proof read on every host by a second connection: `watchdog-armed` in 51 of 51 new relay logs, zero stall lines, native 0.33.4 installed. `release.sh check 4.111.0` COMPLETE at 17:17Z. Not moved: the MCP seats, which take the native bump at their owners' next restart, and Howard's pin.**

What happens to a relay whose event loop stops? Three Windows relays answered that on
2026-10-09 and 2026-10-12: nothing. The process kept its sockets, its CPU time stopped
climbing, the service read Running, and the bridge idle-kicked its socket after twenty
seconds without a ping. The first two sat that way for five and sixteen hours. The third
sat for nineteen minutes until a roll's readiness gate tripped over it, with the 4.108.0
deferred close already in place. The only thread that could have logged, ticked or pinged
was the one that had stopped.

The lock is not identified. The relay's native layer (node-datachannel 0.33.1,
libdatachannel 0.24.3) closes a peer connection on the JS thread with its callbacks still
registered, and its thread-safe callbacks queue without bound, so a native worker never
waits on JS; the frozen log shows the deferred close returning and the loop dying on the
next native entry. Nothing in that reading names the lock, and the freeze has not been
reproduced. So 0.155.0 bounds the failure and keeps the evidence that will name it.

- **The watchdog.** A worker thread counts the beats the main thread fails to post. After
  thirty seconds of silence (`RELAY_WATCHDOG_MS`, zero turns it off) it writes
  `event-loop-stalled` straight to the log's file descriptor, on Windows writes a minidump
  of the process beside the logs, and kills the process. The service wrapper exits
  non-zero and the service manager restarts the slot. Beats are counted, not clocked, so a
  sleeping laptop is not a stalled relay. A late beat after half the budget leaves
  `event-loop-stall-recovered` with the count.
- **The gate.** The Windows controller's readiness gate now dumps the process it waited on
  before it aborts, and names the file in its result line. Only that process: a slot the
  watchdog already restarted is a different pid with a dump of its own.
- **The native layer.** node-datachannel moves to 0.33.4 (libdatachannel 0.24.5, libjuice
  1.7.2). It carries two synchronization fixes in the DTLS and TLS input paths. It is a
  candidate and is named as one; it is not claimed as the fix.

What the fence proved on real child processes: a main thread blocked in a wait that never
returns is killed within the budget plus two beats, with the evidence on the file
descriptor; a live loop past the budget exits on its own, untouched; a stall shorter than
the budget is not killed. Delete the kill and the first case fails. The minidump command
was run on the Windows host against a live relay before anything shipped: one second, a
dump file, the relay unaffected.

What this release does not do: name the lock. The next freeze leaves a dump whose thread
stacks will.

---

## v4.110.0 → v4.111.0 — ask less, cost others less (2026-10-12)

**Deployed 2026-10-12, David's word ("Release 4.111.0 and roll it out"): kernel 4.111.0 (tag → 8620dc5), relay 0.154.0 (d7e5970), bridge 2.158.0 (10e7621). Testnet B1 and B2 at 03:54Z, then east and west by `release.sh bridges` at 03:59Z, both verified on their public names, both reporting the new `signals` meter at zero. Relays: Air 6/6, M1 8/8, Linux 5/5 at 14:26Z; Windows 20/20 (`RESULT=OK`) at 15:38Z on the second pass, after one relay FROZE on the first pass — slot 2 wrote nothing after its first second, used 1 s of CPU in nineteen minutes and never pinged the bridge, the 2026-10-09 signature under the 4.108.0 fix, recovered by the controller and recorded in `ops/STATE.md` with its log; four droplets 3/3 each at 15:47Z (kernel INFERRED from unit start) — 51 of 51. Apps: axona-chat 0.86.0 (served bundle = local build), axona-share 0.45.0 (five tags, APP_VERSION and both module tags), axona-portal 0.21.0, dht-sim 0.128.0. `release.sh check 4.111.0` read COMPLETE at 16:06Z. Acceptance, 15:53Z, 50 of 51 relays routing one probe at each of four standing topics: 200 of 200 terminal at one node per topic, the only hop-0 terminal per topic that end node itself, none over 2 s, none at the cap, no walk stopped for want of a capable terminal. Howard's check from the Linux box six minutes after the droplet roll: 2 of 92 mismatched and 0 failed lookups; diagnostics 3 of 260 and 6 failed lookups — a reading minutes past a roll, with the hour-later repeat recorded in `ops/STATE.md`. Design: `architecture/Axona-Routed-Walk-Terminals-v0.6.md` (88d6871), R5 only; R1 is not in this release.**

What does a node do when its offers never complete? Until now it asked the bridge for the
peer list again every minute, and with each list it re-offered to everyone on it. On
2026-10-11 one Safari tab at the east door did that 272 times in five hours and sent 5699
relayed signals in the last hour of it, a third of the door's signalling, at every other
socket including the operator's fresh tabs. Nothing in the kernel bounded the asking and
nothing in the bridge bounded the fan-out.

4.111.0 bounds both, and closes neither.

- **The kernel.** The re-warm ask backs off. The gap doubles after every ask that finds the
  mesh still starved, one minute, two, four, eight, then ten, and resets to one minute the
  moment any channel binds, or when the mesh reaches its floor. The first ask still comes
  on the third starved tick; what changes is the second and every ask after it. Health
  reports the ask count and the live gap.
- **The bridge.** Relayed signals are metered per socket per minute. Above `BRIDGE_SIGNAL_RATE`,
  600 by default, the excess is dropped and `signal-rate-limited` is logged once per window
  with the socket's connection id. The socket stays open. A node that cannot complete an
  offer is not a fault to punish; it is a node that should ask less and cost others less.
  Zero turns the meter off, and `/healthz` counts the drops.

The numbers come from the door that day: Chrome tabs ran 150 to 250 signals an hour, the
Safari tab 5699. Six hundred a minute is ten times a busy join and a fortieth of the storm.

What the fences proved, each by a mutant that fails it: remove the doubling and the gaps
read sixty seconds throughout; remove the drop and all eight signals arrive with the counter
at zero. One existing smoke asserted the old contract, a re-fire after one cooldown, and is
re-pinned to the doubled gap with the reason in the file.

What this release does not do. It does not make a Safari tab's offers complete; why they do
not is still unverified and needs that tab's console. It does not stop a relay freezing on
restart: one did, on Windows, during this roll, with the 4.108.0 deferred close in place, so
the close running inside its own callback was not the whole mechanism. The next suspect is the
native close itself on that platform, a call that joins a worker thread which may be waiting to
call back into JavaScript; the frozen log is in `ops/`, and the fix is not in this release. It does not replace the reply chain
(R1). A node under backoff that gains one channel asks again at once, which is intended:
a sign of life is the reason to try again.

---

## v4.109.0 → v4.110.0 — a terminal must be able to serve (2026-10-11)

**Deployed 2026-10-11, David's word ("Release 4.110.0 and roll it out"): kernel 4.110.0 (tag → b6dc0f2), relay 0.153.0 (764dcf2), bridge 2.157.0 (63b7e17). Testnet B1 and B2 at 20:17Z, then east and west by `release.sh bridges` at 20:19Z, both verified on their public names, both seated and not never-root. Relays: Air 6/6, M1 8/8, Linux 5/5, Windows 20/20 (`RESULT=OK`), four droplets 3/3 each (kernel INFERRED from unit start), 51 of 51 by 21:20Z. Apps: axona-chat 0.85.0 (served bundle = local build), axona-share 0.44.0 (five tags, APP_VERSION and both module tags), axona-portal 0.20.0, dht-sim 0.127.0. `release.sh check 4.110.0` read COMPLETE at 23:04Z. Acceptance, 22:59Z, all 51 relays routing one probe at each of four standing topics: 204 of 204 walks ended terminal at one node per topic, and the only hop-0 terminal per topic was that end node itself; none over 2 s, none at the cap, no walk stopped for want of a capable terminal. Howard's check and diagnostics from the Linux box at 23:00Z: 0 of 92 topics mismatched and 0 failed lookups, like for like with the 4.108.0 readings of 22 of 92 and 69. Design: `architecture/Axona-Routed-Walk-Terminals-v0.6.md` (88d6871), R4 only; R5 and R1 are not in this release.**

Who is allowed to be the end of a routed walk? Until 4.109.0 the answer was anyone. A node whose
connected table held nothing closer than itself, and whose lookahead found nothing, called itself
terminal, and a terminal could root the topic: a browser tab admitted at the door with no mesh
behind it, or a relay four minutes old with an empty table, held the same standing as a relay with
fifty peers. On 2026-10-11 one such tab became the greedy destination for `axona.chat`, and the
full-fleet acceptance probe that evening still found one newborn relay terminal at itself at hop 0.

4.110.0 asks one question before a node takes that standing: can it serve? The transport answers.
For browsers and relays the answer is yes when the live mesh holds at least the graduation floor
of three bound peers, so a door-only node and a tab whose mesh never formed both answer no. The
bridge's node answers yes when it is seated and not never-root, and no once stopped. A node that
cannot serve is not a terminal: the handlers see it as a forwarding hop, so nothing roots there,
and the walk goes on to the bridge's node when the transport holds it, else to the closest
connected peer off the walk's path, else stops and says `no-capable-terminal`. Path memory from
4.109.0 keeps that fallback from looping. Every root birth passes one gate, subscribe, publish,
kill, metrics and handoff heir alike, and promotion repeats the test; the capability test runs
before the terminal verify, so the two oracles cannot disagree. The exception that lets a solo
node root on its own publish is withdrawn: its subscriber is itself.

What a transport without the predicate gets is the one exception, named as one: it is treated as
capable, logged once, and counted as the exception and never as capable. No production transport
is in that branch today; the counter is there so one cannot appear unnoticed.

What the fences proved, each by a mutant that fails it: let the route treat every terminal as
capable and the walk ends at the node that cannot serve; let the birth never refuse and the five
births all root on it. The bridge's fence found two facts the design did not state: the bridge
engine reads its never-root flag from the process environment, and stopping the node clears the
node but not its manager, so the predicate reads both.

What this release does not do. A starved door node still re-requests the peer list without bound
(R5). The reply chain is still the walk (R1). A node that cannot serve forwards to a peer it
cannot assess; the fallback is the closest connected peer, not a known-capable one, and path
memory is what bounds a chain of incapable nodes. The acceptance measurement is the full-fleet
probe: every walk ends terminal at one node per topic, and no node declares itself terminal at
hop 0 unless it is that topic's one end node.

---

## v4.108.0 → v4.109.0 — a walk must end, and it must not go back (2026-10-11)

**Deployed 2026-10-11, David's word ("Release 4.109.0 and roll it out"): kernel 4.109.0 (tag → e73b4f7), relay 0.152.0 (8851f56), bridge 2.156.0 (81cea7c). Testnet B1 and B2 at 05:26Z, then east and west by `release.sh bridges` at 05:45Z, both verified on their public names. Relays: Air 6/6, M1 8/8, Windows 20/20 (`RESULT=OK`), four droplets 3/3 each (kernel INFERRED from unit start), 46 of 51 by 15:24Z; the Linux box and its five relays were unreachable from 15:12Z and are not rolled. Apps: axona-chat 0.84.0 (served bundle = local build), axona-share 0.43.0 (five tags, APP_VERSION and both module tags), axona-portal 0.19.0, dht-sim 0.126.0. `release.sh check 4.109.0` read COMPLETE at 16:05Z. Acceptance, 16:07Z, every reachable relay routing one probe at each of four standing topics: 184 of 184 walks ended terminal at one node per topic in 1 to 3 hops, 74 to 283 ms, none over 2 s, none at the cap. The same probe on 4.108.0 the day before read council 49 of 50 exhausted at hop 0 and axona.chat 28 of 50 at the cap. Howard's basic check from the M4 at 16:05Z: 0 of 92 topics mismatched. Design: `architecture/Axona-Routed-Walk-Terminals-v0.6.md`, R2 and R3 only; R4, R5 and R1 are not in this release.**

Why did a chat message fail twice across a reload while the jokes chime from the same mesh
landed four times that evening? Not the topic, and not the keyspace. The walk. On 2026-10-10
and 2026-10-11 every relay routed a probe at each standing topic. Toward `jokes` all fifty
walks ended at one relay in 89 to 398 ms. Toward `council` forty-nine of fifty died at hop 0
in 4999 to 5153 ms. Toward `axona.chat` eighteen died at hop 0 and twenty-eight ran to the
40-hop cap, trading the frame between two nodes. Every failure was either one request
timeout or one loop. No walk failed in under a timeout and none succeeded in over one.

The timeout was the two-hop lookahead. When a hop holds nothing closer than itself it asks
its whole synaptome, unfiltered, and waits for the slowest reply. One silent synapse costs
5000 ms, which is also the upstream request timeout, so the origin gives up while the hop
is still asking, and reports `exhausted` at hop 0. The loop was the same lookahead's first
hop, which need not be closer than the node holding the message, forwarding to a node whose
own greedy step sends the frame straight back. Nothing on the wire said where the message
had been.

4.109.0 changes two things and nothing else about routing:

- **R2.** The lookahead is a bounded round. It probes only the synapses greedy would
  consider, connected and not dead and not on the walk's path. It locks on the first reply
  that names a node closer than self and stops. A round with no such reply ends at
  `LOOKAHEAD_MS`, 1500 ms, with nothing. The free pass over reverse channels runs first and
  costs no network. The reply's two-hop node travels in the forward as `via`, and the
  receiving hop forwards there before any selection of its own when it is connected and
  off the path. This is a semantics change: best-among-all-settled bought XOR progress with
  wall-clock; first-closer-wins buys the fastest closer hop.
- **R3.** `route_msg` carries `path`, the last `PATH_MEMORY` (8) node ids of the walk, and
  no hop forwards onto it. A frame from a 4.108.0 hop carries no path; the one node such a
  frame is known to have visited is its sender, so that is the path.

Both ride a mixed fleet: a 4.108.0 hop drops `path` and `via` and stays loop-prone until the
fleet is homogeneous. The census gains counters for the filter's skips, the round clock and
the via commitment, and `answeredWithinK` now means the rank of the chosen first hop.

What the fences proved, each by a mutant that fails it: drop the connected filter and the
silent synapse is probed again; wait for every reply instead of locking and the round returns
nothing at the budget; delete the path exclusions and the simulated two-node loop runs to hop
39, the production shape. One thing the fence found that the design did not: the round timer
must not be unref'd, or a process whose only live handle is a round exits under it.

What this release does not do. It does not make a terminal able to serve: a browser tab whose
node id lands beside a topic can still be that topic's greedy destination and may still root
it (R4, not built). It does not bound a starved door node's re-requests (R5). It does not
replace the recursive reply chain (R1). The acceptance measurement is the same probe that found
the defects: every relay routes one probe at each standing topic, and every walk ends
`terminal` at one node per topic, with zero walks at hop 0 over 2 s and zero at the cap.

---

## v4.107.2 → v4.108.0 — step out of the door before you shut it (2026-10-10)

**Deployed 2026-10-10, David's word ("Let's release 4.108.0 and roll it out"): kernel 4.108.0 (tag → abbd905), relay 0.151.0 (1e9fe7a), bridge 2.155.0 (1171566). Testnet B1 and B2, then east and west by `release.sh bridges`, both verified on their public names at 17:58Z and still minting in 0xFF. Relays: Air 6/6, M1 8/8, Linux 5/5, Windows 20/20 (`RESULT=OK`), four droplets 3/3 each (kernel INFERRED from unit start) — 51 of 51 by 18:39Z. Apps: axona-chat 0.83.0 (served bundle = local build), axona-share 0.42.0 (five tags, APP_VERSION and both module tags), axona-portal 0.18.0, dht-sim 0.125.0. `release.sh check 4.108.0` read COMPLETE at 18:49Z. From the first credential refresh after the roll (1 h 55 min), every graduated relay re-dials for its credential only; the bridges' `nursery.turnRefreshOnly` counters are the proof to read. Howard's suite on this fleet is recorded in `ops/STATE.md` when it lands.**

Why did two Windows relays stop for five and sixteen hours with their processes alive, their
sockets held and their event loops dead? Both logs end in the same second of the same sequence.
A graduated relay's TURN credential was about to lapse. It had no socket to refresh it on, so it
re-dialled the bridge as a newcomer, every 1 h 55 min, and the bridge did what it does for a
newcomer: a peer list and an announcement. The relay dialled an anchor it already held, the
new channel opened, the hello arrived on it, the kernel found the identity already bound on
the older channel and retired the new one, and that retire called `pc.close()` while the new
channel's own data-channel callback was still on the stack. libdatachannel documents that a
PeerConnection closed from inside one of its own callbacks can deadlock. Twenty relays on one
box make that race common. One relay drew it on its second re-dial, the other on its eighth.

Two changes, either of which alone would have stopped these two freezes; together they close
both the trigger and the hazard.

- **The native close leaves the stack that retired the channel.** `MeshManager._retire` does
  its bookkeeping now, teardown log, map delete, ledger CLOSING, and closes the data channel
  and the PeerConnection on the next macrotask. Every reader sees the channel gone at once;
  only the native call moves. `dispose()` keeps the immediate close, since no callback is on
  the stack at shutdown. Fence `fence_retire_deferred_close`: seven checks on the real
  MeshManager with a fake RTCPeerConnection; the synchronous-close mutant fails four.
- **A graduate comes back for the credential only.** When the refresh timer fires on a
  graduate whose mesh is above the floor, its client-hello carries `intent: 'turn-refresh'`.
  A 2.155.0 bridge answers with the welcome and its credential and nothing else, no peer
  list, no announcement, no bootstrap hello, and releases the socket with 4200 a quarter
  second later. The node installs the credential, releases the socket itself with 4200 if the
  bridge has not, and is graduated again with the next refresh scheduled. A bridge that does
  not know the intent still sends its list; the node ignores it. A graduate below the floor
  re-bootstraps in full as before. Fences: `fence_turn_refresh_graduated` (ten checks over a
  scripted fake bridge; three mutants fail) and the bridge's `fence_turn_refresh_intent`
  (nine checks against a real bridge child; the mutant fails five).

What this does not do: it does not prove the deadlock. The fences prove the close is off the
stack and the re-dial carries nothing but the credential; the two frozen processes were
restarted before a native stack could be taken. If a relay freezes again at a different line,
that reading is wrong and the logs will say so.

Also for the Windows service wrapper, outside this release: its liveness check is "the
process exists", which both frozen relays passed for most of a day. A log-age or heartbeat
check is the operator's fix.

## v4.107.1 → v4.107.2 — a channel that never says who it is does not get to stay (2026-10-08)

**Deployed 2026-10-08, David's word ("Let's do the fixes and then roll out the updated version"): kernel 4.107.2 (tag b6b3b3e → 6521515), relay 0.149.0 (66543eb), bridge 2.154.0 (2de176b). Bridges: testnet B1 and B2, then east and west by `release.sh bridges`, both verified on their public names at 16:34Z, `STRICT_MIN_KERNEL=4.99.0` on east and west in the same recreate. Relays: Air 6/6, M1 8/8, Linux 5/5, Windows 20/20 (`RESULT=OK`), four droplets 3/3 each (kernel INFERRED from unit start after the pull) — 51 of 51 by 16:49Z. Apps: axona-chat 0.82.0 (served bundle = local build), axona-share 0.41.0 (five tags, APP_VERSION and both module tags), axona-portal 0.17.0, dht-sim 0.124.0. `release.sh check 4.107.2` read COMPLETE at 16:56Z. Measured at east after the bridge deploy and before the roll: a newcomer bound 8 of 8 anchors within 1.5 s and held 29 of 29 at 60 s, against 1 of 8 and 2 that morning; the same probe, host and door. The council seats reload on their owners' word; Howard's suite on the new fleet is recorded in `ops/STATE.md` when it lands.**

Why did Howard's suite go from 0 of 95 topics mismatched on 2026-09-21 to 84 of 92 on the
uniform 4.107.0 fleet? Not the kernel. East's door held seventeen sockets, sixteen of them
from one host running a kernel-4.84.0 application that passed the client-hello gate, received
its welcome, answered every ping and never sent the authenticated hello. They sat admitted and
nameless for forty minutes. The idle sweep could not see them, because they pong. The anchor
selection ranked them first, because score is uptime minus load and nothing else. And a
newcomer that dialled them opened eight data channels, bound one, and kept the other seven as
live for the whole run, because only a PROVISIONAL channel had a bind deadline and nothing is
provisional with the socket-is-bootstrap flag off. Every client bootstrapping at east routed
through one peer. The lookups in Howard's diagnostics ended after one hop, at that peer. A
4.84.0 kernel that does run the handshake binds a 4.107.0 node in 0.2 s, both ways, measured on
testnet; the version was a bystander.

Three fences close it from both sides, and none of them is the version floor.

- **Kernel: a bind deadline on every mesh channel.** An open channel whose peer has not
  bound an identity within 30 s is retired (`bind-timeout`, counted in `degreeStats`), on
  the offerer's side and the responder's. `ledgerBind` clears it. `webTransport` takes
  `meshBindDeadlineMs`; 0 turns it off. Fence `fence_bind_deadline_all_channels`, eight
  checks, four of which fail with the arming deleted.
- **Bridge 2.154.0: anchors are bound identities first.** The bounded selection's fill pass
  takes bound sockets by score and an unbound socket only when fewer than `BRIDGE_ANCHOR_K`
  bound ones exist. A peer that joined twenty seconds ago with a name outranks one that has
  sat forty minutes without one. Seven checks added to `smoke-anchor-select`.
- **Bridge 2.154.0: an admitted socket that never binds is closed.** `BRIDGE_UNBOUND_KICK_MS`
  (120 s) closes it with 4401, a code the kernel treats as a plain disconnect; `/healthz`
  `nursery.unboundKicked` counts them. Fence `fence_unbound_socket_kick` against a real
  bridge child: open at half the deadline, closed after it, the silence path still 4408,
  disabled at 0.

The production floor moves from `STRICT_MIN_KERNEL=4.84.0` to `4.99.0` on both bridges in the
same deploy. That removes this host and two other stale 4.84.0 installs with a clean 4426 and
cuts nothing that is current: Howard's published package resolves at or above 4.99.0, and the
oldest council seat runs 4.99.0. It is not the fix. An application on a newer kernel that
never authenticates walks through a version gate; it does not walk through the three fences.

Also in 4.107.2: the ChannelLedger called the host's `setTimeout` as a method of itself,
which Chrome refuses (`Illegal invocation`) inside `mesh._retire` before the peer is deleted,
so every browser client has carried zombie channels since the ledger shipped in 4.103.0
(David, axona.chat console, 2026-10-08). The timers are now called as free functions;
`fence_ledger_browser_timers` injects browser-strict timers through the ledger and a real
retire. And 4.107.1's nesting contract, tagged on 2026-10-08 and never deployed, ships here.

## v4.107.0 → v4.107.1 — the composite's route contract holds across nesting (2026-10-08)

**Tagged 2026-10-08 03:1xZ and never deployed: superseded by 4.107.2 the same day. Its change ships in 4.107.2.**

What does a parent composite know about a child composite's routes? In 4.107.0, nothing it
could check: a child's death reached the parent without a route token, so the parent forwarded
every nested death, stale or not, as the composite always had, and a child's internal switch
from its bootstrap socket to its mesh announced nothing upward. Nothing was swallowed and no
identity was left behind, but the route-token rule stopped at the first nesting boundary, and
the one production composite that nests, a bridge's node transport over its uplink's web
transport, is where the bootstrap design will live. Aster found the gap during the 4.107.0
promotion (`88f4c2f7`) and two holes in the first two fixes (`b4d4516c`, `6a8d4ab9`).

The contract now holds at every level. A composite announces its route changes
(`onRouteChanged`), fired on a switch and on a same-sub token update; a parent subscribes
when it adds a child and, when that child is the identity's admitted route, follows the
child's AUTHORITATIVE admitted token (`admittedTokenOf`, the child's route table alone, never
a sub's bound mapping), re-announcing to its own parent; a death is forwarded with the
forwarding level's admitted token, so a parent reads a child's stale death as stale and its
admitted death as the death. The parent never copies a notification's value: under the
synchronous listener API a listener registered on the child before the parent can, inside the
notification for one token, cause a replacement to another whose nested notification has
already moved the parent, and the resumed loop would write the old token back. A notification
for a child whose admission is gone changes nothing; the death that follows settles it.
Route-only changes run no admission policy and fire no kernel bind, which the fence counts.

Fences: `fence_route_token` J9–J15 (two and three levels; a re-entrant replacement mid-notification;
a same-child replacement followed by a stale death and the current death; the null branch
reached with the child still bound but no longer admitted), 71 checks in the file, each new
one proven by its mutant. No bridge or relay code changes; the relay vendors the kernel and
the bridge pins it.

## v4.106.0 → v4.107.0 — the bridge socket is bootstrap: one identity, one admitted route, one direction (2026-10-08)

**On both production bridges (2.152.0, flag unset), both testnet bridges, all 54 relays (Air 6, M1 8, Linux 5, Windows 20 as services, four droplets at 3; the droplets' kernel INFERRED from unit start times of 02:46–02:49Z against vendored files written 02:37–02:38Z), axona.chat 0.81.0, axona-share 0.40.0, axona-portal 0.16.0 and dht-sim 0.123.0 as of 2026-10-08 02:49Z (`release.sh check 4.107.0` COMPLETE, exit 0; the first check at 01:44Z read ten rows behind). The relay is 0.148.0 and the bridge is 2.152.0. `BRIDGE_SOCKET_IS_BOOTSTRAP` is unset on every bridge: the door behaves as 2.151.0 did, and the four bridges' fill stays armed at cap 50 as before. The council seats and any browser still open keep the kernel they started on until they reload. One gap found by Aster during the promotion, in the kernel's composite and independent of the flag, is closed on a successor branch and goes to David as 4.107.1: a nested composite forwards a child's death without its route token, so a parent cannot tell a child's stale death from its admitted route's and forwards both (the behaviour before the route rule); and had the token been forwarded alone, without the parent following the child's route changes, an inner switch would have left the parent's token stale and the child's real death swallowed. In the shipped kernel no death is swallowed and no identity is left behind; the compositional contract is what is missing. An earlier wording of this entry said "ghost identity, reachable today"; that was wrong and is withdrawn. The kernel's GitHub Actions `tests` workflow has failed on every push since 2026-10-06, including 4.106.0; the two failing fences pass locally on this commit and the cause is unconfirmed.**

What is a bridge's WebSocket for, once the node on the other end has a kernel identity and a
WebRTC stack? Until this release it was three things at once: the way in, the signalling path
for the newcomer's first dials, and a kernel channel the bridge's own node admitted into its
synaptome and never replaced. The afternoon of 2026-10-07 showed the cost: east, armed to fill
at 50, dialled 63 times in twelve minutes and opened nothing, because a bridge relays
signalling only to a peer holding a socket on it, and on west that peer was east alone. East
read zero open mesh channels at every reading of the day while its door held seventeen
sockets. David's direction that evening: once we establish a websocket connection to a bridge,
we need to replace it with a webrtc connection; the bridge relay should be the same as a
regular relay except that it can graduate a connected node to make room for a newly introduced
node. The design is Socket-is-bootstrap v0.5 (axona-docs `7a27d24`, as-built section
`1a8952f`), five council rounds in one evening; this kernel is its first half and the bridge
release that follows it is the second, behind a flag that is off everywhere.

THE COMPOSITE. A node's transport can hold one identity on two sub-transports at once: a
browser's bridge socket and its mesh channel to the same bridge, a bridge's door socket and its
mesh channel to the same newcomer. Before this release the first sub-transport in order owned
a disputed identity and every sub-transport's death reached the kernel, so closing a bootstrap
socket after a mesh channel to the same identity had bound evicted that identity from the
synaptome. The composite now keeps ONE ADMITTED ROUTE per identity and runs a route-token rule
on every bind and every death before the attempt guard and before any kernel side effect: a
bind whose token is not the sub-transport's current token for the identity is ignored; a bind
on a sub-transport that declares itself bootstrap, arriving while a mesh route is admitted, is
born superseded; a mesh bind arriving while a bootstrap route is admitted switches the route
with no re-admission, in that direction only. A superseded route is skipped by routing, its
pending requests fail at once with a named error, its death is swallowed however many times it
arrives, and it is never re-promoted. The admitted route's death kills the identity. A bind
policy may be installed and is consulted for a bind that would admit a new route, by the live
path and by the replay a late handler receives alike. A composite with no bootstrap
sub-transport, the simulator and every two-mesh composite, behaves as before.

THE MESH. Signalling carried no attempt id: a later offer, answer or candidate under one key
acted on whatever the key held. Every offer now carries an attempt id the offerer mints, the
responder stores and echoes in its answer and every candidate, and both ends drop a frame whose
id is not the key's current one; a continuation that resumes after its attempt ended applies
nothing. A new attempt replaces an unbound negotiation and is ignored against an open channel:
no unauthenticated frame closes an authenticated one. A key the attempt policy names (a bridge's
own door, a client's reserved bridge id) requires the id and accepts no legacy frame; every
other key is byte-identical to 4.106.0. Under a degree policy, open channels whose identity has
not yet bound are PROVISIONAL: neither counted nor candidates in the degree pass, bounded by a
maximum and by a bind deadline, because the channel ledger's inbound count covers records before
they open and the negotiation deadline is cleared at open. `retireForNewcomer` retires one
non-provisional incumbent with the newcomer excluded, outside the degree pass and its interval.
`dc.onopen` re-validates its state after the degree pass and starts no timers on a channel the
pass retired.

THE GATE. `_admitOrImprove` is now a pure decision followed by a commit, and `gatePreflight`
exposes the decision, so a bridge can learn whether a bind would be admitted before it retires
anyone for it; the preflight predicts the commit exactly within one synchronous tick because
both run the same code.

THE WEB TRANSPORT. A `meshOnly` mode opens no upstream socket and awaits no handshake, for a
seed bridge with nothing above it; a door signal sink lets a bridge answer its own door's
negotiations; a client requires attempt ids on a bridge's reserved id.

Fences: `fence_route_token` (54 checks, including nested composites with both bootstrap bindings
retained through a switch, handler replay after the switch, repeated and stale deaths) and
`fence_mesh_attempt` (32), each proven by deleting the fix; the kernel suite in full. Council
review of the code by Aster and Vega found four defects before the tag and each is in this
release: the replay path skipping the bind policy, a repeated superseded death forwarded, a
same-sub stale death unfenced, and the bridge's refusal callback fencing a reusable key instead
of the channel's incarnation.

## v4.105.0 → v4.106.0 — the composite has one dialer: the kernel half of the bridge fill (2026-10-07)

**On both production bridges (2.149.0, unarmed), both testnet bridges, all 51 relays (Air 6, M1 8, Linux 5, Windows 20 as services, four droplets at 3; the droplets' kernel inferred from unit start times of 16:56–16:59Z against vendored files written 16:46–16:47Z), axona.chat 0.80.0, axona-share 0.39.0, axona-portal 0.15.0 and dht-sim 0.122.0 as of 2026-10-07 16:59Z (`release.sh check 4.106.0` COMPLETE; the first check at 16:36Z read ten rows behind). The relay is 0.147.0 and the bridge is 2.149.0, which carries the bridge half of the design and arms nothing: with the three `BRIDGE_*` flags unset, every bridge behaves as it did, and its operator `/healthz` now says so in a `fill` block (armed false, cap null). The fill stays armed on the Air and M1 relays as before. The council seats and any browser still open keep the kernel they started on until they reload.**

**Bridge 2.150.0 and 2.151.0 (same kernel, 2026-10-07 18:14Z testnet, 18:54Z production): the directory feed.** Arming the two
testnet bridges at 17:49Z showed the one thing the bridge half had left out. The kernel's
fill asks its transport for introductions every few minutes while below cap and takes the
answer through its peer-list handler; on a relay both are the web transport's frames to the
bridge. A bridge's own transport asks no bridge for anything, so its directory step read
"none" and the fill reported `fill-stalled:supply` with the door's population standing right
there. 2.150.0 adds the feed: a peer-less sub-transport, present only when the bridge is
armed, that answers the kernel's request with a sample of at most sixteen identities the
bridge already knows, its admitted sockets and the peers it has graduated off the door, the
bridge itself excluded, delivered on the next turn so the kernel records "sent" and then
"answered" in that order. An empty pool is an answer. Nothing is dialled by the feed; the
kernel's cache ranks and refuses as it does on a relay. Unarmed bridges are unchanged, and
both production bridges are unarmed. 2.151.0 carries two corrections from Aster's review: a source that throws or returns something that is not a list is reported to the kernel as unavailable, not as an empty answer, and a deferred answer is dropped if the handler unsubscribed or the feed stopped before it fired. On David's word west was armed at 18:54Z with the three flags and `BRIDGE_MESH_MAX_PEERS=50`, the first fill on a production bridge; east and both testnet bridges' states are as the next entry's header says. The testnet bridges were armed at 17:49Z; on a testnet with no relays their fill reports `fill-stalled:supply`, which is the right answer.

Why does the node that introduces everyone hold almost no one? On 2026-10-07 at 14:49Z the
east bridge had 21 inbound sockets and a synaptome of 1, and west held 47 mesh channels every
one of which somebody else had opened. Neither bridge had dialled a peer since 2026-06-29.
David's direction that day: a bridge also needs to continuously build its connections; it
should prioritize external connections, as it does once it is fully populated, but otherwise
grow its connections in the same way regular nodes do. The design is Bridge fill v0.8
(axona-docs `9b1ed08`), accepted at design level by the council the same afternoon. This
release is its kernel half and changes nothing a relay or a browser does.

A bridge's node transport is a `CompositeTransport` over two sub-transports, the inbound
WebSocket server and the outbound uplink to the other bridge. Until now the composite routed
an open to whichever sub-transport already owned the peer and returned false for anyone
else, and it forwarded none of the surfaces the kernel's fill dials through, so a fill armed
on a bridge would have dialled nothing. 4.106.0 gives the composite ONE DIALER:

- The sub-transport that exposes `connectViaRelay` becomes the dialer as it is added. A
  second one refuses to be added. A composite with none has no `connectViaRelay` at all, so
  the kernel's `openIsTheDial` reads true exactly as before: the sim and every legacy
  composite are untouched.
- `connectViaRelay`, `mayDial`, `canAllocate` and `allocRefusedFor` forward to the dialer
  and return its answers unchanged: the incarnation string, true, false or null mean to the
  kernel what the dialer meant. The ledger the kernel reads before a dial is the ledger the
  dial allocates against.
- `openConnection` is NOT changed. It stays owner-or-false and allocates nothing, which is
  what the kernel takes a bound-only open for on a transport that has `connectViaRelay`;
  the CONSUME and the incarnation stay at the relay issue. The first two drafts of the
  design had the composite dialling inside the open. Aster's review showed that path ends a
  dial as a bind with nothing consumed and no incarnation; the fence's third mutant
  reproduces that exact failure.
- `onPeerList` fans in from every sub-transport that emits it, through a registrar, so the
  bridge's uplink, which is added after the kernel subscribes, is wired.

The fence, `fence_composite_dialer.mjs`, drives the real `AxonaPeer` on the composite: a peer
the door owns opens true with zero dials; an unowned peer gets open=false and one
`connectViaRelay`, whose four answers end as the kernel's four outcomes with CONSUME exactly
once and only on the two issues. The stale-incarnation handlers it does not drive are fenced
through the real composite by `fence_guard_token` B15–B16, unchanged here.

**What is claimed and what is not.** Nothing is armed. No bridge fills until the bridge
release that pins this kernel is deployed and David arms it, per bridge, with an explicit
cap. Whether a bridge at 50 routes better than a bridge at 1 is measured after, not asserted
here. The all-path admission race from Hold-and-Fill v0.15 and saturated-cohort convergence
stay open.

---

## v4.104.0 → v4.105.0 — one pinger per channel: the mesh heartbeat (2026-10-06)

**On both production bridges (2.148.0), both testnet bridges, all 51 relays (Air 6, M1 8, Linux 5, Windows 20 as services, four droplets at 3; the droplets' kernel inferred from unit start times of 22:42–22:44Z against vendored files written 22:28–22:29Z), axona.chat 0.79.0, axona-share 0.38.0, axona-portal 0.14.0 and dht-sim 0.121.0 as of 2026-10-06 22:49Z (`release.sh check 4.105.0` COMPLETE). By 22:50Z axona.chat served the proven bundle, axona-share and demo.axona.net the new tags, dht-sim the new legend. The relay is 0.146.0. The fill stays armed on the Air and M1 relays as before; this release changes no routing decision. The council seats and any browser still open keep the kernel they started on and are legacy peers to the fleet until they reload.**

Who checks that a channel is still alive, and how often? Before 4.105.0 both ends of every
WebRTC data channel pinged each other once a second and both echoed a pong: four small frames
a second per channel, about two hundred a second for a relay at the fill's cap of 50, and the
two loops knew nothing of each other. David set the contract on 2026-10-06 and 4.105.0 is
that contract:

- ONE pinger per channel. The offerer pings every 2 s; the other end pongs at once and sends
  nothing of its own.
- A side that has received no ping for 5 s takes the role and pings. The offerer waits 1 s
  longer, so two pongers do not take the role in the same tick.
- A side that receives a ping while it is itself pinging asks whether it is still actively
  sending. If its own last ping is older than one interval plus a tick, its loop stalled or
  slept: the far end took the role and it yields, whatever its role — when A goes quiet and
  B takes over, A pongs and does not resume. If it is actively sending, the two pings crossed,
  and the responder yields; the offerer keeps.
- Nothing received for 10 s marks the channel stale. Nothing received for 20 s evicts the
  peer. The clock is any receipt, ping or pong, so a channel that opens and never hears
  anything dies at 20 s too; before, such a channel lived until a send threw.
- The ping carries the pinger's last measured round trip, so the ponger learns the same
  latency without pinging. Routing on the ponger's side keeps its distance per millisecond.
- The ping carries a protocol marker. A ping without it is a 4.104.0 peer's: against such a
  peer the new end never yields and keeps its own 2 s pings for its own measurement, while
  still ponging every one of the old loop's pings. A mixed fleet is safe through the roll;
  the old pair of loops stays on a channel until both ends are on 4.105.0.

Frames per channel fall from four a second to one. Stale and eviction move from 3 s and
10 s to 10 s and 20 s: a channel that has gone dead stays a routing candidate about twice as
long before `onPeerLost` moves traffic around it. That is a cost of the thresholds chosen,
recorded by Vega in review, not a defect.

**What is claimed and what is not.** In steady state exactly one end pings; the fence
observes it. After a disturbance — a stalled loop, a sleep of one or both ends, frames queued
across a pause and delivered on resume — the fence observes one pinger again within its own
scaled window, with transient zero or two pingers on the way; each such frame is a receipt and
moves no liveness clock toward eviction. That is an observation of those schedules. NO finite
convergence bound is claimed: a timer the host runs late can hold a side in the wrong role
past any window, and nothing in the code constrains lateness. The property the code is
written to — if every due tick and delivered frame is eventually run, the pair reaches one
pinger and holds it — is a conditional, stated and not proven; Aster's review left it as an
open obligation and it stands on the follow-up list. The bridge's own WebSocket ping is
untouched. Nothing in this release changes the fill or its arming.

---

## v4.103.0 → v4.104.0 — the fill: Hold-and-Fill Rule 2, rows 7, 8, 9, 11 and 12 (2026-10-06)

**On both production bridges (2.147.0), both testnet bridges, all 51 relays (Air 6, M1 8, Linux 5, Windows 20 as services, four droplets at 3; the droplets' kernel inferred from unit start time against the vendored file), axona.chat 0.78.0, axona-share 0.37.0, axona-portal 0.13.0 and dht-sim 0.120.0 as of 2026-10-06 18:08Z (`release.sh check 4.104.0` COMPLETE). demo.axona.net served the new tags at 18:08Z. The relay is 0.145.0 and carries the launcher refusal. Changes no routing decision below cap. NOTHING IS ARMED.**

Why does a node that is allowed fifty peers sit at six? Before 4.104.0 the maintenance tick
refilled the five nearest successors and nothing else, a peer that bound but was never
admitted stayed bound and out of the table for the life of its channel, a dial's guard token
ended before the dial went out, and the hop-cache frame that the receiver has understood since
the hop-cache design was never sent. The survey after 4.103.0 read the same peer counts as
before it, because Rule 1 held what the node had and nothing filled toward cap. 4.104.0 is the
fill, from Hold-and-Fill v0.15 (axona-docs `e4809d2`), five rows reviewed one by one and then
pinned together.

- Row 7: the tick RECONCILES first. Every identity the transport holds bound that is not in
  the table is offered to the admit path with zero dials; refusal leaves it bound and charged,
  and with the gate armed its grace timer starts. The reconcile runs before the search backoff
  gate, so an empty search never suppresses it.
- Row 8: one guard token per attempt, ended exactly once, at bind, cancel or deadline, and
  correlated with the channel incarnation the attempt started: a stale channel's late bind or
  deadline ends nothing, deletes no mark and admits nothing. The composite transport carries
  the incarnation through to the kernel. A fresh presence record refills the attempt budget
  and keeps a live token. The sweep at 45 s is the fail-safe for a lost signal; it runs at the
  fill's own tick boundary, so a full pending set cannot hide it.
- Row 9: a lookup that FINDS its target sends `hop_cache` to up to three hops nearest the end
  of the trace. The counts are attempts, not deliveries; nothing in the sender knows whether
  a frame arrived.
- Row 11: self-integration dials with the right identity type and re-reads eligibility at the
  dial and after the awaited open.
- Row 12: the fill. The tick's target is cap, not kNear. Candidates come through a cache of
  64 fed by closest-set responses, lookahead responses and the bridge's peer-list; the node
  asks the bridge for introductions on a timer drawn in [5, 15] minutes while below cap. Each
  dial passes a preflight (pending slots under 8, the ledger's pure predicate) and then
  reserves at the allocation boundary itself: a transport that refuses capacity answers
  `null`, the dial releases its token, consumes nothing and keeps the candidate nominated.
  Availability, cap minus admitted minus attempts in flight, is read at every issue, never
  from a snapshot taken before an awaited search. The tick dials at most three attempts, dials
  and cancels alike, and stops at cap EXACTLY. It reports why it stalls: no supply, no answer
  from the directory it holds, every candidate on its backoff; silence after a sent request is
  reported unknown and infers nothing.

ARMING. The fill runs only when maintenance, the attempt guard and the admission gate are all
present. Maintenance with either missing is the legacy near refill, byte for byte, and says so
once. On a relay, `RELAY_SYNAPTOME_MAINTAIN=1` without `RELAY_ATTEMPT_GUARD=1` and
`RELAY_ADMISSION_GATE=1` is refused at launch (relay 0.145.0), in the same shape as the
kernel-floor refusal beside it. Every fleet harness already sets all four.

**What this does not change.** NOTHING IS ARMED by this release: no relay, bridge or app sets
the maintenance env, so the fill tick does not run anywhere until a host is armed on David's
word. The bridge side of discovery (the directory registry, the sample, the re-contact
admission) is not built, so a graduated node's re-contact timer will report rendezvous stalls
until it is. Inbound acceptance is designed, not built: a marked identity that offers a channel
is still accepted. Two below-cap admissions racing across one `await` can still both insert
(row 15, design case 61). Every fence behind this release is offline, on the sim transport or
a fake socket; no node has yet filled toward cap over a real mesh. The survey at matched age,
after a controlled arming, is the measurement this release exists to move.

---

## v4.102.0 → v4.103.0 — the accounting release: Hold-and-Fill Phase 1, rows 1 to 6, 10 and 13 (2026-10-05)

**On both production bridges (2.146.0), both testnet bridges, all 52 relays, axona.chat 0.77.0, axona-share 0.36.0, axona-portal 0.12.0 and dht-sim 0.119.0 as of 2026-10-05 19:51Z (`release.sh check 4.103.0` COMPLETE). demo.axona.net lagged at that hour: its GitHub Pages build ran into a GitHub Actions incident and was still rebuilding. Changes no routing decision below cap. Nothing is armed.**

What does a node know about the channels it holds, and what does it refuse to close? Before
4.103.0 a dead-peer mark was a bare set membership with no reason, a never-opened dial left no
mark at all, `closeConnection` only unbound (the RTCPeerConnection stayed open), and a lookup
could prune a peer below cap through the anneal. The gate's grace close and overflow asked no one
whether the peer carried a duty. 4.103.0 is the accounting for all of that, from Hold-and-Fill
v0.15 (axona-docs `e4809d2`), seven rows reviewed one by one and then together.

- Row 1: a dead-peer mark is `{kind, cause, at}`; `add()` is membership only and never
  overwrites a known cause. Row 10: marks run an automaton, ELIGIBLE / FAIL / CONSUME / BIND,
  with backoff `B·factor^(n−1)` (30 s, ×2), exhaustion at `A_max` 4, a lazy refill every
  `R_refill` 60 s, and two bounds in one table: loss marks ≤ 256 drive MARKS-FULL and its
  hysteresis of 32; policy marks ≤ 1024 drive POLICY-FULL. Outbound dials consult eligibility,
  not membership. Inbound is UNCHANGED: a marked identity that offers a channel is still
  accepted and its mark deleted, as 4.102.0 did; the acceptance transaction is designed, not
  built. Row 13: a dial that never opens (negotiation timeout, PC closed, peer left,
  disconnect) now reaches the marks, and only when no OPEN channel to that identity exists.
- Row 2b: the client-hello carries the node's id as an unauthenticated hint, so a bridge on
  2.146.0 can order a newcomer's anchors by region. A 4.102.0 client without it admits unchanged.
- Row 3: a channel ledger, one record per RTCPeerConnection and one per bound identity, with
  the bounds `C_phys` 66, `C_inbound` 4, `P_pending` 8. ENFORCE IS OFF: the ledger counts what it
  would have refused and refuses nothing. A close escalates to a second `pc.close()` after
  10 s and releases nothing; only the transport's `closed` releases a record.
- Row 4: `mayRetire(id)` names the duty this node owes a peer, from installed roles, handoff
  parties in flight and queued ingest dependencies. The grace close, the overflow close and
  the swap victim each ask it first; a refused close keeps the channel and re-arms.
- Row 5: `closeConnection` unbinds, then closes. A voluntary close fires no death and writes
  no mark.
- Row 6: the anneal is gone (the temperature still cools). At cap, `_addByVitality` returns
  before any open, counted `vitality-swap-skipped`. Below cap it admits as before.

**What this does not change.** No fill runs; rows 7, 8, 9, 11, 12 and 14 are not started. A
node at cap holds and does not swap. Two below-cap admissions racing across one `await` can
still both insert (row 15, design case 61), as on 4.102.0. Every fence behind this release is
offline, on the sim transport or a fake RTCPeerConnection; this promotion is the first time any
of it runs on a relay or a browser, and the ledger's would-refuse counters are the first thing
to read from it.

## v4.101.0 → v4.102.0 — a node that steps down holds the seat for five minutes (2026-10-04)

**In production on both bridges and all 52 relays. Changes root-claim behaviour. One accepted cost.**

What should a node do when it yields a topic's root to a closer node it then cannot reach? Before
4.102.0 it took the root back as soon as the closer root's beacon went quiet, 45–89 s later. When
the closer root was alive but unreachable from that node, the result was two live roots for one
topic: council on 2026-10-02/03 numbered posts twice and delivered some hours late (GH #58).

- After `demote()` to a STRICTLY CLOSER named root, the node holds for `STEPDOWN_HOLD_MS`
  (default 300 s; 0 restores the old behaviour). `promote()` and `claimReachable()` refuse while it
  holds. Yielding to a farther node arms nothing, so the keyspace-closest node can always reclaim.
- A bare SUB, PUB or KILL that ends at a held node goes to the held root on exactly the evidence
  the existing gate for that verb accepts. Otherwise nothing is sent and the message is logged
  undeliverable (`step-down-hold`); the sender's own retry or renewal carries it.
- A forward carries a random return token bound to its topic and verb. A copy that comes back
  through a dead-waypoint fallback is never forwarded again, so the forward cannot loop. Without
  that guard, a test fabric with a dead held root looped to its 200-step cap. The guard holds at
  most 256 outstanding tokens and fails closed when full.
- After the hold the node may claim again, at an epoch above any it has heard.

**The cost, chosen by David.** A root that really died is replaced after up to five minutes, not
at once. `smoke_root_reconcile` phase 4 was rewritten to that contract. Expiry permits a later
claim; it does not guarantee recovery within five minutes, and a repeated partition can repeat the
hold and the split. In a chain of holds a forwarded copy is dropped and recovered only by the
sender's next retry. This stops retaking. It does not prove a single root; that needs a fenced
authority, which is not built.

Reviewed by Aster through four rounds (two real defects found and fixed: an existing-role KILL
bypass and an unbounded re-entry loop), closed 08865429; Orion concurred 39fd89be. Rides on it:
**axona-relay 0.143.0**, **axona-bridge 2.145.0**, **axona-chat 0.76.0**, **axona-share 0.35.0**,
**axona-portal 0.11.0**, **dht-sim 0.118.0**. New fence `smoke_root_stepdown_hold` (83 checks);
`npm test` 199/199. Pre-existing flake recorded: `smoke_interloper_convergence` c2 failed once in a
full run and fails 1 run in 8 alone on released 4.101.0 with the same result (cause unconfirmed).

---

## v4.100.0 → v4.101.0 — every WebRTC connection carries its own incarnation token (2026-10-04)

**In production on both bridges and all 52 relays. Additive. Diagnostic only; no protocol or wire change.**

Which connection does a log line describe? Before 4.101.0 the mesh's lifecycle events named a
connection by `peerId`, the bridge's connection handle, and a same-process retry reuses that
handle. Two RTCPeerConnections to one peer could not be told apart in a log, so a channel's
opening, path and close could not be joined with certainty (council 6a46f038).

- Each RTCPeerConnection gets `inc` when the mesh creates it: a random per-process run tag and a
  counter. It is never persisted, never sent to a peer, and is not a node identity.
- `inc` is carried on `ice-state`, `stats`, `dc-open`, `dc-close`, `pc-state`, `retry` and
  `teardown`, and set on the connection as `pc.axonaInc` so a host's own observer can join on it.
- New fence `smoke_mesh_incarnation` (9 checks). With the change removed it fails on its first
  check.

Rides on it: **axona-relay 0.142.0**, which also lets the kernel's channel lifecycle events reach
its log. `teardown`, `pc-state`, `dc-open` and `retry` were emitted at debug level and dropped by
the relay's filter, so a relay could never say why a channel closed. They now pass through an
explicit field allowlist (no addresses). The relay's `ice-pair` line records each connection's
selected candidate types (host/srflx/relay) and a LAN flag, keyed by `inc`. Also
**axona-bridge 2.144.0**, **axona-chat 0.75.0**, **axona-share 0.34.0**, **axona-portal 0.10.0**,
**dht-sim 0.117.0**.

Fixed on the way: `fence_health_role_projection` was committed in 4.100.0 without a test-manifest
entry, so the full suite's manifest guard failed. It is registered;
`npm test` reads 198/198. `ops/droplet-roll.sh` now discards the host's own `package-lock.json`
drift before its fast-forward pull. Without that, a commit that touched the lockfile stopped every
droplet with a false "diverged".

---

## v4.99.0 → v4.100.0 — `health()` carries the whole role row; `instrument` becomes an author class (2026-10-01)

**In production on both bridges and all 52 relays. Additive. One compatibility caveat for old readers.**

Can a relay answer "do I hold a role with no subscribers and no messages"? Before 4.100.0 the
answer was no on 52 of 54 nodes. `AxonaManager.inspectRoles()` always computed the whole row;
`AxonaPeer.health()` copied four fields and dropped the rest, and relays serve no `/diag`, so
the question was answerable on the two bridges only.

- `health().axonRoles[]` now carries `nature`, `holder`, `subscribers`, `lastReplicaAt` and
  `lastReplicaAgeMs`. `subscribers` is `null`, never `0`, when the row did not supply it.
- `health().axonRolesComplete` is `false` when role inspection threw or no manager exists. A
  throwing node used to report an empty array, which a fleet census would have counted as a
  clean zero.
- `instrument` joins `human`, `agent` and `service` as a principal author class, on David's
  decision (council 449, 481): an automatic data source that reports readings and acts on
  nobody's behalf. A signature authenticates WHICH author made the declaration, never that the
  declared nature is true.
- 4.100.0, not 5.0.0: every version gate routes through `compareVersions()`, which compares
  integers; `compareVersions('4.100.0','4.99.0') === 1` was checked, and no string comparison of
  version fields exists in the relay, bridge or kernel.

**Caveat.** A kernel at 4.99.0 or older answers `verifyAuthorClass` on an `instrument` declaration
with `{ ok: false, reason: 'bad_class' }`. Until a reader is on 4.100.0, an instrument's class
reads as unverified there.

Rides on it: **axona-bridge 2.143.0**, **axona-relay 0.138.0**, **axona-chat 0.74.0**,
**axona-share 0.33.0**, **axona-portal 0.9.0**, **dht-sim 0.116.0**. The apps, portal and dht-sim
followed on 2026-10-02, a day after the fleet; until then the chat app ran 4.99.0 against a
4.100.0 mesh. New fence `fence_health_role_projection` (21 checks): with the projection deleted
the relay's suite stays green at 44/44 while this fence drops to 12/21. The release commit
reports the kernel suite at **195/196**; the one failure is a manifest drift present on a clean
tree before the change (194/196 there). It shipped with that failure open.

## v4.98.0 → v4.99.0 — the replica stamp leaves the process (2026-09-25)

**Read-only. No behaviour change.**

Is a backup's principal still speaking? The stamp that answers it, `lastReplicaAt`, existed and
was on no surface outside the process, so every claim about the standby population that week
rested on inference, and several were withdrawn for exactly that reason.

- `inspectRoles()` returns `lastReplicaAt` (epoch ms; `0` = never) and `lastReplicaAgeMs`, which
  is `null` when never stamped. `now − 0` is fifty-six years, which would read as the stalest
  backup imaginable rather than as no reading. The age floors at 0 against a backwards clock.
- Only a BACKUP is ever stamped, and an empty REPLICATE counts, because it is the keepalive.

Rides on it: **axona-relay 0.136.0** (the whole fleet), **axona-chat 0.66.0**,
**axona-share 0.32.0**.

## v4.97.0 → v4.98.0 — one obligation read per enforcement pass (2026-09-24)

**Cost and documentation fix. Inert in production while `BRIDGE_MESH_MAX_PEERS=0`.**

4.97.0 said in four places that the obligation set is read once per enforcement pass. It was
implemented in none of them: the resolver walked every upstream and every role once per
candidate, so on west at 40 open channels that was 40 full walks every 3 seconds. Every answer
was correct; each was computed the expensive way.

- The mesh stamps each pass with a monotonic id and the resolver caches the duty set for that
  id. Cached on the PASS, never on a clock: a time-based cache would let a duty acquired seconds
  ago go unseen, which is the failure this protection exists to prevent.
- All four comments corrected.

Rides on it: **axona-bridge 2.141.0**. Fence §7 asserts one provider call for six candidates in a
pass; negative-tested by dropping the pass id (six calls). 27 checks, suite 196/196.

## v4.96.0 → v4.97.0 — the mesh cap can tell a duty from a spare (2026-09-24)

**Makes re-enabling the mesh cap possible. Re-enables nothing.**

The WebRTC mesh holds channels and knows nothing about roles, so a bounded degree could retire the
link carrying a topic's root as easily as a spare. Both reviewers made that a precondition for
the cap running at all, and the cap was contained on both bridges until it landed.

- A channel is protected when it carries a duty: the UPSTREAM we are homed under, the PRINCIPAL
  replicating to our backup, a REPLICA our durability claim names, or any SEATED SUBSCRIBER.
  Peers we merely route through are not protected; routing is re-derivable and the mesh heals it.
- The protection reader is read per pass, not snapshotted, so a duty acquired between passes is
  honoured on the next.
- It fails closed at every step. No provider, a throwing provider or an unresolvable binding all
  report PROTECTED.

Rides on it: **axona-bridge 2.140.0**. `fence_mesh_obligations` (24 checks) drives the real
enforcement path; flipping one fail-closed branch retires four channels that should have been kept.
Suite 196/196.

## v4.95.0 → v4.96.0 — the mesh cap reads the authenticated node id (2026-09-24)

**4.95.0's cap could never fire. This makes it able to.**

A mesh `peerId` is the bridge's connection handle (`c1`, `c17`, `cz`), not a node id. 4.95.0 read
the region as the first byte of a hex id, got `null` for every handle, and so never had an
eligible peer to retire. West sat at 40 open channels against a trigger of 18.

- The region now comes from the binding recorded at authentication (`bindPeer` → `nodeIdFor`), so
  "never retire an unauthenticated peer" is a real rule rather than an accident.
- `meshDegreeStats()` reports `cap`, `slack`, `open`, `retired`, `refused` and `inCooldown`, so an
  outpaced cap and a cap that cannot fire are no longer indistinguishable.

Six new checks pin the failure: forty candidates through the 4.95.0 resolver retire nothing; through
the authenticated one, one. Suite 195/195.

## v4.94.0 → v4.95.0 — a bounded WebRTC mesh degree, off by default (2026-09-24)

**Off unless a node asks for it. Browsers and relays are untouched.**

The bridge's degree cap governed one side of the node. Measured inside each production container
on 2026-09-24: east held 17 inbound WebSockets and 1 UDP channel; west held 1 WebSocket and 7 UDP.
West was a full mesh participant wearing a bridge's clothes, and `BRIDGE_MAX_PEERS` could not see it.

- With `degree.maxPeers` set, the mesh GRADUATES rather than refuses: hysteresis at cap + slack,
  one retirement per interval, keyspace balance first, never a region's last representative.
- The cooldown is enforced on this node's own door. A DataChannel close tells the remote nothing,
  so without it a bridge at cap retires and re-accepts the same peer for ever.

Shipped with a defect: the cap could not fire until 4.96.0. `fence_mesh_degree` 26 checks, suite
195/195.

## v4.93.0 → v4.94.0 — a backup seat is a standby successor (2026-09-24)

**Restores the root election that 4.92.0 pruned.**

4.92.0 reaped an empty backup on sight. West went from 144 roles to 23 and it was called fixed.
What it actually did was cut the election: a backup's subscribe renewal IS its candidacy, and an
empty backup emitted one subscribe and was reaped in the same tick. Production showed it as 2.8
reaps per second on west, flat for 2.4 hours.

- Neither reaper may take a backup seat, with no freshness test, because the obligation is about
  the root being GONE. The existing discharge path still retires a backup that has re-homed and
  heard nothing for `BACKUP_EVICT_MS`, after which it is an ordinary role.
- West's resident role count rises again as a result. That is membership, and the lever on it is
  cohort size, not reaping standbys.

**Open:** a backup whose root vanished and never re-homes is retained for ever; nothing yet
discharges that state (see axona-protocol#72 and #73). Rides on it: **axona-bridge 2.137.0**.
`fence_backup_standby` 17 checks, 8 fail without the fix. Suite 194/194.

## v4.92.0 → v4.93.0 — the reap counters become visible (2026-09-24)

**Read-only.**

A climbing role count reads the same whether a bridge holds 84 empty roles or its reaper has
stopped. `inspectAdmission()` now carries `reaped: { dead, idle }`, monotonic since start, and
`/healthz` and `/diag` publish it behind the operator token. Suite 193/193.

## v4.91.0 → v4.92.0 — the dead-topic reap actually fires (2026-09-23)

**Measured in production, not reasoned.**

4.91.0 ran on west for two minutes holding 144 roles, 22 of them root, with zero children and zero
cached messages, and logged zero reaps. It exempted `_backupTopics` as local intent; it is inbound
state, set when this node RECEIVES a replica, in the same breath as `role.backupOf`. Exempting it
blocked the reap on exactly the roles it was written for. Dropped from the exemptions.

Rides on it: **axona-bridge 2.135.0**. Suite 193/193. Superseded in part by 4.94.0, which found that
reaping empty backups pruned the election.

## v4.90.0 → v4.91.0 — reap a topic with no subscribers and no messages (2026-09-23)

**On David's rule: "We should always reap any topic that has no subscribers and no messages immediately."**

- `subscribers === 0` and an empty cache end the role in the tick that notices it. "No
  subscribers" includes this node: `peer.sub()`, `peer.host()`, backup membership and keyspace
  hosting count as subscribers, so a topic this node wants is never reaped out from under it.
- Both reaps share one row, `pubsub:role-reaped`, tagged `why=dead|idle`.

Shipped reaping nothing in production; see 4.92.0. Rides on it: **axona-bridge 2.134.0**. Suite
193/193; `fence_topic_independent_routed` failed once inside the suite and passed alone, recorded
as a second flaky test, cause unconfirmed.

## v4.88.0 → v4.90.0 — reap an empty role whose last message is over 24 hours old (2026-09-23)

**There is no 4.89.0 release.** 4.89.0 is the bridge air-gap line, pushed and left unmerged on
David's word on 2026-09-23. None of its commits is in 4.90.0 or later.

A node that won ROOT kept the seat for ever. Measured on the west bridge on 2026-09-23: 141 roles
over 141 distinct topics, 45 rooted, zero children, zero cached messages, back to 193 within three
minutes of a restart, about 39% of one core while it held a single connection.

- An EMPTY cache whose last message is older than `ROLE_IDLE_TTL_MS` (24 h) ends the role, root or
  child, with or without subscribers. A subscriber that still wants the topic renews and the role
  is rebuilt, which is what makes that safe.
- `role.lastTs` survives the cache emptying and is the measure; a role that never carried a message
  is measured from its admission. The TTL is env-overridable and `0` disables it.

Rides on it: **axona-bridge 2.133.0**, which also gained `init: true` so PID 1 reaps zombies.
`fence_role_idle_reap` 24 checks; three failed on first run because the test premises were wrong,
and each was corrected, not the code. Suite 192/192.

## v4.87.0 → v4.88.0 — a system region for the bridge directory (2026-09-21)

**Production-bound. Wire-compatible: no flag day. One reserved region byte gains a meaning.**

What does a bridge look like to the placement arithmetic when it should not be the closest
node to anyone's topic? That question is 4.88.0. Region `0xFF` (`bridge`) is now a SYSTEM
region: no coordinate ever produces it, and it holds exactly one topic, the open
`axona:bridge-directory`. Any other descriptor naming it is refused at the mint and again at
every ingest re-derivation (`drop-bad-descriptor`, `drop-stamped-bad-topic`).

- `resolveRegion('bridge')` / `0xff` resolve without folding; `regionName(0xff)` is `'bridge'`;
  `regionCenter('bridge')` is `null`. The 84 majors are unchanged.
- `createNodeIdentity({ lat, lng, region })` mints an id in a named region; the 256-bit
  suffix stays bound to the public key. `loadIdentity` honours the persisted override and
  refuses tampered region metadata; legacy geo-only envelopes load exactly as before.
- Nothing fences what a bridge may root. A bridge in `0xFF` is simply the farthest candidate
  for every topic whose region byte is in `0x80–0xBF`, while at least one node of that band
  is in view; a node with an empty view can still select it.

Rides on it: **axona-bridge 2.129.0** (`BRIDGE_REGION=bridge` opt-in; fails closed on a kernel
below 4.88.0; the directory is published into `bridge` and kept in `useast`, reviewed 30 days
after the production cutover), **axona-relay 0.132.0**, **dht-sim 0.114.0**, **axona-portal
0.7.0**. Tests: kernel 191/191 (new `smoke_region_bridge` 57 checks, including signed
envelopes through the real ingress); bridge fence 25/26 checks by pin.

A node below 4.88.0 that receives a stamped `0xFF` body drops it and logs the row. That row
is expected on any unrolled node until the fleet is level, and it is the signal that says
which host is not.

## v4.28.0 → v4.29.0 — pull returns the full envelope; root self-verify restored; chunk msgIds (2026-07-18)

**Testnet-bound. Wire-compatible (no flag day). One API-shape change — see the callout.**

- **`peer.pull()` now returns the full envelope (v4.29.0, API-shape change).**
  The pull response always carried the stored envelope over the wire, but the
  client handler unwrapped it to the bare message body at the last step —
  discarding `msgId`, `ts`, and the signature. Publish-confirm loops comparing
  `env.msgId` could never succeed, and pull-then-act flows (kill / reply /
  verify by msgId) were impossible. `pull()` now resolves the same envelope
  shape a `sub()` callback delivers, as its docstring always promised.
  **Migration:** code that treated the pull result as the message body itself
  should now read `result.message`. Code already written against the
  documented envelope shape (`result.message`, `result.msgId`) needs no
  change and simply starts working.
- **Root self-verification restored on standalone peers (v4.28.1).** The
  default dht adapter's `lookup()` returned a bare id while every consumer
  reads `r.path`, so the periodic root verify, the iterative strand-escape,
  the empty-root probe candidates, and the leave-handoff heir fallback were
  silent no-ops on every standalone peer (browser `connect()`, scripts, MCP).
  A spurious or overtaken root claim now self-verifies via iterative lookup
  and demotes/re-homes — the enabling fix for the warm-topic live-delivery
  gap and the cold watcher-first split. New end-to-end gates:
  `smoke_default_adapter_lookup`, `smoke_interloper_convergence`,
  `smoke_pull_envelope`.
- **`receiveChunkedBytes` reports chunk msgIds (v4.28.0).** The reassembled
  file object now carries `file.msgIds` (one per chunk) so applications can
  `kill()` chunk data once consumed.

## v4.10.1 — metrics rebuilt (+ message counter) & cohort-aware read/host paths (2026-06-30)

**Testnet only; production stays on 3.x. Wire-compatible (WIRE 4.0, no flag day).**

A post-v4.10.0 API audit against the cohort invariant found three paths that still
assumed a single deterministic root:

- **Metrics were dead on 4.x.** `AxonaManager.rootedTopics()` — the producer the relay
  metrics-loop walks — was dropped in the v3.12 routing-only clean break, so
  `peer.rootedTopics()` returned `[]`, no snapshots were published, and `peer.metrics()`
  returned stale/zeros for every topic since the v3.14 flag day. Rebuilt, and each
  snapshot now carries **`current_count`** (messages in cache) and **`seq`** (the root's
  dense message counter — a monotonic high-water of total events emitted) alongside
  `subscribers`/`bytes`/`descriptor`.
- **`peer.metrics()` is cohort-aware.** It collects every co-hosting root's snapshot and
  aggregates: **sum** `subscribers` (topic-wide total), **max** `current_count`/`seq`/
  `bytes` (they converge via anti-entropy), plus a new `cohortSize`.
- **`pull` and `host`** now route via the lookup-assist hint (like publish/kill) instead
  of a bare greedy walk that stranded — `pull` no longer returns a false "no message" and
  a `host`'s initial announce no longer waits a tick to heal.

New smokes: `smoke_rooted_topics` (12/12), `smoke_read_routing` (6/6). Full kernel suite
green; Howard 12/12 warm.

## v4.10.0 — K-closest cohort distribution: reliable delivery + consistent kills under churn (2026-06-30)

**Testnet only; production stays on 3.x. Wire-compatible (WIRE 4.0, no flag day).**

A message — publish *or* kill — issued just after churn used to reach only the single
closest root, so a subscriber that joined and homed on a *different* co-hosting node
could silently miss it. A kill made that loss conspicuous (a deleted message
reappearing); a plain publish lost it silently. The fix generalises distribution:

- **Eager K-closest cohort distribution.** The instant a root stamps a publish or
  applies a kill, it pushes the stamped delta to the topic's `findKClosest`
  cohort — the true closest-K, the exact set a subscriber can attach to — not just
  its direct mesh neighbours. Cohort members union-merge what they receive
  (anti-entropy), so they converge on the same history *and* the same retractions.
- **Single-stamp ordering preserved.** Only the root stamps (root-time, v4.9.1);
  cohort members adopt the stamp, never re-stamp — convergence never reorders a topic.
- **Warm backup roots.** A singleton root replicates its cache to its `rootReplicas`
  (default 2) nearest nodes; on churn a backup already holds everything and promotes.
- **Migration carries retractions.** Catch-up (replay-up), graceful hand-off, and
  backup replication now carry tombstones alongside messages, applied first — a
  killed message can't resurface when history moves to a new holder.
- **Retraction delivery scoped to holders.** A `since:'all'` joiner that never
  received a message (posted then killed before it joined) gets no spurious
  `{deleted}` event for content it never held.

**Results:** Howard's CivilDefense regression suite **16/16 warm** (was 7/12); the
restart-under-churn harness recovers **16/16** no-kill and **10/10** with-kill, no
leaks. New option `new AxonaPeer({ rootReplicas })` (0 disables cohort replication).

## v4.8.2 — `peer.ready()` mesh-readiness signal (2026-06-27)

**New API: `await peer.ready()`.** Subscribing the instant after `join()` — when
the synaptome is still just the bridge — strands the SUB in a not-yet-formed mesh,
which then heals only over slow renewal cycles (observed: 16–36 s first delivery,
or hangs past a test's timeout). `peer.ready()` lets an app await convergence
before its first `sub`/`pub`:

```js
await peer.join();
await peer.ready({ minPeers: 4, timeoutMs: 8000 });   // then sub/pub
```

It resolves as soon as **either** `synaptome.size >= minPeers` (a healthy mesh
formed — typically <1 s on a populated bridge), **or** the synaptome stops
growing for `stableMs` (a small/relay-poor mesh converged to whatever is
available — so a 3-node mesh resolves at 2, never hangs waiting for an
unreachable count), **or** `timeoutMs` elapses (`ready:false`, never throws).
Returns `{ ready, peers, ms, reason }`.

This is the kernel-owned replacement for a hand-rolled "wait for N synapses"
loop. Validated against the civildefense Jasmine suite: with `ready()` gating the
subscribe, initial-phase delivery dropped from 16–36 s to **5–18 ms** and the
full suite went from ~0 to passing reliably (the residual restart-phase flake is
the separate convergence-after-churn item). Additive API; wire-compatible.
Guarded by `test/smoke_mesh_ready.mjs`.

## v4.8.1 — bridge excluded from topic-root candidacy + STRICT_VERSION (2026-06-27)

**Live cross-peer flakiness fix (partial — see note).** Diagnosed via hop-trace on
the live testnet: the signaling bridge is in every peer's synaptome and is
XOR-near same-region topics, so `findKClosest`/`_rootHint_` and the greedy hop
selectors picked the **bridge** as a topic's root. The bridge can't serve as a
pub/sub root, so the routed subscribe-k funneled to it and the tree never formed
(`role=—` everywhere, 0 delivery). `findKClosest`, `_greedyNextHopToward`, and the
`route_msg` forward loop now skip `transport.bridgeNodeIdBig` — the bridge brokers
connections, it is never a topic root.

**Note:** this is necessary but not alone sufficient on a *contended* region —
where many foreign nodes share the region's keyspace prefix, the closest node can
still be a non-cooperating foreign peer. Empirically, an uncontended region is
100% reliable; a contended one improves but remains flaky until the foreign nodes
are isolated (see STRICT_VERSION) or a liveness-based root fallback lands.

**STRICT_VERSION island.** The client-hello now carries `kernelVersion`, and the
bridge gained an optional `MIN_KERNEL_VERSION` env: when set, it rejects (close
4426) any client whose kernel is missing or below the floor. This lets an operator
isolate a single-kernel island (testnet now floors at **4.8.1**), excluding older
4.x nodes that can't serve as roots. Default unset — no gate. Wire-compatible
(additive hello field; no flag day).

## v4.8.0 — hosted-topic cache migrates to a new root (durability fix) (2026-06-27)

**`host()` durability fix.** A node that `host()`s a topic is a durable
cache-bearer that holds the feed without being an app subscriber. When the
topic's emergent root departed and a *different* node was promoted to the fresh
(empty) root, the host's cache **stayed stranded below the new root** — new
subscribers attached to the empty root and a `since:'all'` replay returned
nothing, even though the bytes were still alive on the host. Root cause: the
hosted-topic re-announce in `refreshTick` used a raw `subscribe-k` that omitted
the `hw` high-water field, so the new root never learned the host held history
and never issued the `PULLUP` that pulls a behind root's cache up. Hosted topics
now re-announce through the same `_sendSubscribe` path as ordinary relays, which
advertises high-water — so the host's history **migrates up to whichever node is
the current root**, following the root as it moves under churn. This makes
`host()` an effective opt-in durability mechanism: a stable node hosting a topic
keeps its history recoverable across the churn of volatile (browser) roots.
Validated end-to-end against a real WebRTC bridge (backlog + live fan-out both
recover after the original root leaves) and guarded by
`smoke_pubsub_host_durability.mjs`. Wire-compatible; no flag day.

## v4.7.1 — fix flaky cross-peer delivery (one-sided beacon re-home) (2026-06-27)

**Pub/sub delivery fix.** When a topic's tree formed a chain (subscriber → relay
→ root) and the relay demoted itself toward a closer root it learned from a root
beacon, it pinned its `upstream` to the new root but never sent the confirming
`subscribe-k`. The new root therefore never registered it as a downstream child,
so deliveries fanned out over the root's subscribers and **silently skipped the
relay's entire subtree** — the root cached the message while everyone below it
received nothing. This was the dominant cause of intermittent "subscriber never
gets the callback" hangs (reproduced ~50% of runs in an isolated 3-node test;
0% after the fix). The beacon-demotion path now emits the subscribe-k so the new
root seats the node and its subtree. Wire-compatible; no flag day.

## v4.7.0 — join-time self-integration + sim-configurable keyspace (2026-06-27)

**Self-integration on join (churn-recovery fix).** A freshly-joined node now
weaves *itself* into the mesh instead of waiting on background annealing:
`join()` calls the new `peer.integrate()`, which discovers the node's own
neighbourhood via `findKClosest(ownId)` and opens authenticated channels to it,
so the neighbours adopt it and it becomes reachable immediately. In simulation a
fresh node's reachability rises from a single-digit floor to ~90%+ in one pass
instead of leaning on slow ambient discovery — the substrate half of the churn
recovery gap (#259). Consumers call `peer.integrate()` non-blocking after start
(and on reconnect). Wire-compatible; no flag day.

**Sim-configurable keyspace (v4.4–4.6, folded into this cut).** `configureKeyspace`
shrinks IDs for large in-simulator meshes (production stays full 264-bit by
default); fast keypair-free sim node identity; a sub-quadratic `geo.js` routing-
table build (50k-node meshes build in ~seconds). All default-264/production-safe.

## v4.3.0 — metrics-via-publish (open + owned); `kill` is the only retraction (2026-06-25)

**Metrics are now a regular publish event.** A topic's root publishes a signed
metric snapshot to its derived metric topic (`metricTopic(T)`) every ~20 s — for
**both open and owned** data topics. `peer.metrics(topic)` no longer scatter-
gathers the K roots; it does a one-shot read of the latest published snapshot
(returns `{ current_count, subscribers, bytes, publishes, ts, signer, stale }`).
For a live dashboard, `sub(metricTopic(T), …, { since:'all' })` directly — one
subscription, latest snapshot + a rolling ~48 h trend.

**Owned-topic metrics are public.** Anyone who can derive an owned topic's id can
now subscribe to its activity metrics (subscriber/message/byte counts) without
holding the owner key. The topic's *messages* and *write* capability stay
owner-gated; only the activity counts are public.

**`unpub` removed, `touch` deprecated.** `peer.kill(topic, msgId)` is now the
single retraction primitive. `peer.unpub()` (bulk owned-topic queue removal) is
gone; `peer.touch()` (hold-time keep-alive) is a no-op kept for source compat —
keep a message current by re-publishing it (an upsert that resets the hold and
the 48 h ceiling).

**`since:'latest'` now returns the current value regardless of age.** It was
implemented as a ~1-second cache window (`now - 1000`), so a `since:'latest'`
subscriber got **no callback** when the topic's last message was published (by
another client) more than ~1 s earlier — the common retained/last-value case.
(`since:'all'` and any publish *after* subscribe both worked, masking it.) Now
the root replays its single newest cache entry regardless of age (a `latest`
flag on the SUB), then live-tails. Wire-additive; covered by `smoke_since_latest`.

Relay metric-publish loop → 20 s cadence, owned topics included (axona-relay
v0.22.0). Re-vendored into axona-peer (v4.3.0). Testnet only; production
untouched.

---

## v4.2.2 — keyspace hosting actually anchors topics (2026-06-24)

`peer.host()` with no topic ("host whatever lands near me" — the relay fleet's
default mode) set an internal `_hostKeyspace` flag that was **read nowhere** in
the routing-only kernel, so it volunteered nothing: a root role with no
subscribers and an empty cache was torn down on the next refresh, so a relay
never became a durable home for the topics in its keyspace neighborhood. Now a
keyspace host **retains any topic it has become root for**, staying an always-on
convergence anchor + replay store. Root-ness is still decided by routing (this
only protects roles the node legitimately won as terminus); non-root child roles
still tear down. Pinned by `smoke_keyspace_hosting`. This is why a cold channel
(e.g. axona-share's `public-images`) could fail to converge with the relay fleet
up — fixed. Wire-compatible point release (WIRE 4.0).

## v4.2.1 — std/chunk verify must not tear down a caller's subscription (2026-06-24)

`publishChunkedBytes`' verify+repair pass (and `receiveChunkedBytes`) called
`peer.unsub(topic)`, which stops **every** subscription on the topic — nuking a
caller's pre-existing persistent subscription. An app that keeps a live
subscription on the same topic it publishes to (axona-share's channel
reassembler) destroyed its own subscription the moment it posted, silently
(pub/sub are fire-and-forget). Fix: the verify/receive pass stops **only its own
`Subscription` handle** (`sub.stop()`), never the whole topic — a persistent app
subscription now survives untouched. Pinned by `smoke_std_chunk` case 11.
axona-share → v0.14.0. Wire-compatible point release.

## v4.2.0 — std/message: canonical pub/sub message convention (2026-06-24)

New `@axona/protocol/std/message` (`makeMessage` / `readMessage` / `readSender`):
the one body shape every Axona app publishes and renders, so any app displays any
app's messages. Fixes the cross-app `[object Object]` / non-display the reference
apps hit when each invented its own body shape (object vs string). Canonical body
`{ v, text, …extra }`; `readMessage` is tolerant (string | `{text}` | `{message}` |
any object → JSON), never `[object Object]`. **Standard for all apps** — see
[Message-Convention-v0.1](programmer-guide/Message-Convention-v0.1.md). All reference
exemplars converted (axona-minimal, the demo, the node example, axona-peer); pinned
by `smoke_std_message`. Additive std module — wire unchanged, no flag day. (v4.1.x
between 4.0.0 and here: root beacon + emit-on-promote + 24h default hold.)

## v4.0.0 — routing-only pub/sub + hermetic wire-4.0 partition (2026-06-24)

Major, breaking, flag-day release. The pub/sub layer is now the **routing-only
axonic tree** (the v3.14 clean-break `AxonaManager` rewrite): every operation is
a single DHT `routeMessage` toward the topic id, delivered to the emergent root
(the closest live node), which assigns the one monotonic timestamp; overload
delegates to child relays (depth ~log₂₀N, fan-out ≤20); durability via
stamped-replay-up. The v3.15 line added **non-blocking lookup-assisted
subscribe/publish** (escapes greedy local-minima on a sparse mesh without
blocking on the iterative lookup) and fixed **`since:'all'` replay** (backlog +
gap recovery).

`WIRE_VERSION` is promoted **3.0 → 4.0**: these behavioral changes mean a pre-4.0
peer on the same wire 3.0 cannot safely interoperate, so the wire major now
reflects it. wire-3.x and wire-4.x reject each other at the bridge gate
(`REQUIRED_WIRE_MAJOR='4'`) and the peer↔peer handshake — a hermetic partition.
Whole-fleet flag-day: kernel v4.0.0, bridge v2.36.0, peer v4.0.0, relay v0.21.0,
dht-sim vendor v0.104.0. Deployed to **testnet only**; production stays on its
current stable kernel.

## v3.6.0 — std/chunk: reliable publish (fix reload-reassembly timeout) (2026-06-20)

Bug fix + small behavior change in `std/chunk`. `publishChunkedBytes` defaulted
`throttleMs: 0`; since `peer.pub` is fire-and-forget into the transport buffer, a
fast burst of chunks dropped some before they reached the topic's replay cache —
so a **reload** subscriber (relying on `since:'all'` replay) got an incomplete set
and `receiveChunkedBytes` timed out, with no throttle value an author could
reliably pick. Now it paces by a sensible default **and** verifies what the mesh
cached, re-publishing any gaps (best-effort; never throws). Reaches apps that use
`@axona/protocol/std/chunk` — re-vendor/redeploy the app to pick it up.

## v3.5.1 — kill() now reaches remote subscribers (2026-06-20)

Bug fix (wire-compatible). `peer.kill(topic, msgId)` removed the message at the
root but a **remote** subscriber's handler was never invoked with
`{ deleted: true }` — the message just silently vanished from replays. Cause: the
delete marker was fanned to subscriber-children over `pubsub:deliver` carrying
`postHash = msgId`, and the receiver deduped it against the *original* message's
delivery (same `topicId:msgId` key), dropping it. (Self/local subscribers were
unaffected.) Fixed: a node now recognises a delete frame, purges + tombstones the
content without caching the marker, re-fans it down the subtree, and delivers it
to the app keyed on the kill id — so `deleted: true` reaches every subscriber.
Regression test `smoke_kill_remote`. **Subscribers must be on kernel ≥ 3.5.1 to
receive the callback** (the fix is on the receiving side).

## v3.5.0 — `peer.metrics()` is owner-only (2026-06-20)

Behavior change (wire-compatible). The metrics scatter-gather answers only the
owner of an owned topic; open/public topics are refused — read their live state
by subscribing to `metricTopic(T)`. Removes the last arbitrary-peer K-root
fan-out probe. See the SECURITY-CHANGELOG.

## v3.4.0 — derived metric topics (2026-06-20)

Additive. `metricTopic(T)`/`isMetricTopic` + `peer.rootedTopics()` in core; a
relay republishes signed metric snapshots to `metricTopic(T)` so clients
subscribe instead of polling `metrics()`. See the architecture note.

## v3.3.3 — re-publish upsert made correct across the multi-root mesh (2026-06-20)

Not a wire change. Three patch releases that take v3.3.0's re-publish-upsert from
"correct on a single root" to "correct on the live mesh, every path":

- **v3.3.1 — exactly-once delivery, keyed on msgId.** v3.3.0 deduped delivery on the
  random per-publish `publishId` and only suppressed re-fan-out when one root saw
  both publishes — so on the live mesh (several K-closest roots, each seeing one
  copy) a re-publish still **double-delivered**. `_deliverToApp` now dedups on the
  content id (`postHash` = msgId), so a message reaches the app **at most once**
  however many roots/paths carry it. The re-publish also fans out normally (instead
  of being suppressed) so **every replica** refreshes its own hold — a re-publish is
  a *fleet-wide* keep-alive, not a single-root one.
- **v3.3.2 — cache upsert centralized.** Moved the "one entry per msgId" upsert into
  `_addToReplayCache` so every ingress path (routed publish, direct publish-k,
  sub-axon deliver, replay re-cache) converges to a single entry — closing a residual
  double-*cache* on keyspace-hosting roots that received a copy via the deliver path.
- **v3.3.3 — content id always present.** The upsert key is now backfilled from the
  envelope's `msgId` when an ingress frame arrives without an explicit `postHash`, so
  the dedup can never be silently skipped for envelope content.

Net: re-publishing identical content (same author + message ⇒ same msgId) **replaces**
the older copy everywhere (one entry per msgId, newest — fresh hold + fresh 48h
ceiling) and is **delivered exactly once**. Re-publishing is the way to refresh /
keep a message alive; `touch`/`pull` still slide the hold but stay bounded by the
ceiling. `smoke_pubsub_republish` now also asserts the upsert directly (incl. the
postHash-absent path). Verified live on testnet: re-publish delivers once and every
current-kernel root holds a single copy.

Bumped: peer 3.46.3, relay 0.15.3, bridge 2.32.3, dht-sim vendor resync.

## v3.3.0 — re-publishing the same message upserts (replace older, deliver once) (2026-06-19)

Not a wire change. (Superseded by v3.3.1–v3.3.3 above, which make the upsert correct
on the multi-root live mesh.)

- The live publish path deduped only on the random per-publish `publishId`, so
  re-publishing identical content double-stored the replay cache and double-delivered.
- First cut: `_onPublish` + `_onPublishDirect` upsert by msgId on the root that sees
  both publishes. Correct in the single-root sim; incomplete on the live mesh (fixed
  in v3.3.1+). New regression smoke `smoke_pubsub_republish`; Programmer Guide §7.7
  rewritten to match.
- Bumped: peer 3.46.0, relay 0.15.0, bridge 2.32.0, dht-sim vendor resync.

## v3.2.0 — write default keyed on owner; topic ID as a read handle (2026-06-19)

Not a wire change (WIRE 3.0 unchanged); one topic shape relocates.

- **`write` defaults by `owner` presence.** No owner ⇒ the topic is `open` (`write`
  ignored). An owner ⇒ `write` defaults to `'owner'` (owner-only); pass
  `write:'open'` explicitly for an owner-namespaced open topic (inbox). So
  `{owner, name}` ≡ `{owner, name, write:'owner'}` — forgetting `write` can no
  longer silently leave an owned feed world-writable. Only the bare `{owner, name}`
  shape changes id (now the owned feed, previously the open inbox).
- **Topic ID is a shareable read handle.** `sub`, `pull`, and `metrics` accept
  either a descriptor or a bare 66-hex topic ID (from `deriveTopicId`). Publishing
  (and `kill`/`unpub`) still require the descriptor — a bare id is rejected, because
  the storing node must recompute the id from the descriptor to enforce the write
  policy (a hash can't reveal its owner). Share the ID to read; share the descriptor
  to write.
- Bumped: peer 3.45.0, relay 0.14.0, bridge 2.31.0, dht-sim vendor resync. New
  programmer-guide doc: `Topic-IDs-v3.2.0`.

## v3.1.0 — region resolution: explicit, else publisher node region; never author-derived (2026-06-18)

Wire-compatible point release on top of v3.0.0 (the envelope carries the resolved
region, so a v3.0.0 storing node and a v3.1.0 publisher derive the same topic id —
no flag day).

- A topic's region resolves to the explicit `region` in the descriptor, or — when
  omitted — to the **publisher's own node region** (top byte of its Node ID), and
  otherwise throws. It is **never** derived from the author key.
- Removed `keyDerivedRegion` (and `POPULATED_CODES`): an Author ID is location-free,
  so hashing it into a region produced an arbitrary cell that clustered onto a few
  populated regions — a manufactured hot spot. `POPULATED_REGIONS` is retained.
- `AxonaPeer` injects its node region at topic-resolution time (only the peer knows
  it). Discovering another author's feed now needs the Author ID **and** its region.
- Reference soak scenario `keyderiv` → `ownerdefault`; full kernel suite green.
- Bumped: peer 3.44.0, relay 0.13.0, bridge 2.30.0, dht-sim vendor resync.

## v3.0.0 — identity / authorship / addressing rebuilt (breaking flag-day) (2026-06-18)

WIRE_VERSION 2.0 → 3.0; the whole network moves together. Three separated
concerns — connection (node identity), authorship (author identity), addressing
(topic descriptor):

- `createNodeIdentity` (264-bit Node ID = region byte ‖ SHA-256(pubkey)) and
  location-free `createAuthorIdentity` (keypair only — no id, no region) replace the
  single `deriveIdentity`/`publishIdentity` surface.
- Topics are structured descriptors `{ region, owner?, name, write }`; the signed
  envelope binds the descriptor, and `topicId = regionByte ‖ SHA-256(canonical({owner,name,write}))`.
- **Write policy** (`open`/`owner`) enforced at the storing node at every ingress
  path (`WRITE_POLICY_VIOLATION`).
- `publishId` removed; per-event dedup is the content-addressed Message ID. Signing
  is `signWith`-only (an author, or the `ANONYMOUS` sentinel) — no default signer.

## v2.51.0 — publish identity required to sign (key separation enforced) (2026-06-16)

No wire/flag-day change, but a **behavior change** for publishers:

- `peer.pub` signs with `signWith ?? publishIdentity` and **no longer falls back to
  the transport identity**. A signed publish with neither throws
  `PublishError(PUBLISH_NO_PUBLISH_IDENTITY)`.
- Rationale: reusing one keypair for both the connection (transport) and authorship
  (publishing) is key reuse. Publishing is authored by a **publish keypair**; an app
  may hold several (per-call `signWith`). Signing with the transport key is possible
  only via an explicit `{ signWith }` — intentional and discouraged, never implicit.
- Migration: a publishing peer passes `AxonaPeer({ publishIdentity })` or per-call
  `{ signWith }`; `{ sign: false }` (anonymous) is unaffected. Reference apps updated
  (axona-share 0.11.0, axona-minimal 0.3.0, axona-peer 3.41.0).
- `smoke_dual_key` updated (refusal + explicit-override + anonymous cases); full
  suite (66 files) green.

---

## v2.50.0 — dual-key identity: publish identity decoupled from transport (2026-06-16)

Additive, backward-compatible, **no wire/flag-day change** (design note:
`history/architecture/Dual-Key-Identity-v0.1.md`):

- **A peer can sign publishes with a PUBLISH identity distinct from its
  (ephemeral) transport identity**, and run **multiple** publish identities
  through one peer:
  - `new AxonaPeer({ publishIdentity })` — default signing key for publishes.
  - `peer.pub(topic, msg, { signWith })` — per-call override.
  - Precedence `signWith → publishIdentity → identity (transport)`; omitting both
    keeps the historical single-key behavior, so existing apps are unchanged.
- Lets an app have **durable, recognizable authorship** (stable `signerPubkey`;
  `kill`/`unpub` of its own messages across sessions) **without** a stable
  transport id — the transport key stays ephemeral/unlinkable. Verified across a
  simulated transport-id rotation.
- The change is small because verification, per-publisher sequence, and
  `kill`/`unpub` ownership were already keyed on `signerPubkey`, not the
  transport node id. Publish-PoW (`role:'publish'`) remains inert at difficulty 0.
- Regression: `smoke_dual_key.mjs` (13 checks). Full suite (66 files) green.

---

## v2.49.0 — std/chunk reassembler handles a stream of files (2026-06-16)

App-layer fix in `@axona/protocol/std/chunk` (no wire/flag-day impact):

- **`createReassembler` is now multi-file.** It previously locked onto the first
  file's `fileId` and silently dropped every later file delivered on the same
  topic — so an app that reuses one reassembler per topic (e.g. an image channel)
  only ever reassembled the *first* file for receivers; later files reached the
  sender only through its own optimistic local render. The reassembler now tracks
  every file by `fileId` and fires `onComplete` once per file as each completes;
  foreign/garbage files still can't corrupt the one you want, and
  `missing()/have()/total()` take an optional `id`. Single-file callers
  (`receiveChunkedBytes`) are unaffected. Regression: smoke_std_chunk #9.

---

## v2.48.0 — publish IDs decoupled from the transport id (2026-06-16)

Foundational identity-model change (no wire/flag-day impact — `publishId` is an opaque dedup token):

- **`publishId` is no longer `nodeId:counter`.** It was tied to the transport id (so it carried the
  ephemeral node's S2 prefix) and the counter reset to 0 on every restart, which let a peer drop a
  genuinely-new publish as a duplicate (`_alreadySeenPublish` runs before the freshness gate). It is
  now a random, S2-free, collision-safe token by default, and **app-suppliable**:
  `peer.pub(topic, msg, { publishId })`. Closes the restart-collision bug outright.
- **New `@axona/protocol/std/publisher`** — `createPublisher()` / `persistentPublisher(key)`:
  mint, sequence, and (optionally) **persist** a publish-ID stream (browser-localStorage-backed by
  default), so a logical publisher stays continuous across restarts even though the **transport id
  is always ephemeral** — and an app can run many concurrent streams (one per channel / file
  transfer). This is the app-owned half of the identity split: transport id = ephemeral/unlinkable;
  publish id = app-controlled continuity. `test/smoke_std_publisher.mjs`.

Identity model (now explicit): **Transport ID** (S2-prefixed, ephemeral — never stored, recomputed
each start) · **Topic ID** (S2-prefixed, content/region-anchored) · **Message ID** (pure content
hash) · **Publish ID** (S2-free, app-mintable/persistable). Full suite green (65 files).

## v2.47.0 — std library, reliable-publish guard + larger byte-bounded replay (2026-06-16)

From the pub/sub stress campaign + a civildefense.io audit:

- **Relay/replay queue raised 100 → 1024 messages, with a 16 MB per-topic byte cap.**
  A 2 MB image chunked at ≤15 KB ≈ 175 messages — far over the old 100, so it was
  unreplayable (O-1). The count cap is now 1024 (`replayCacheSize`), paired with a byte cap
  (`replayCacheBytes`, default 16 MB) so a high count can't OOM a relay when entries are large;
  eviction honors whichever binds. Both configurable per `AxonaManager`.
- **Replay is now byte-framed (the real O-5-on-replay fix).** `_maybeSendReplay` (and root↔root
  `msgsync-resp`) previously sent the whole backlog in ONE `sendDirect` frame — at ≥16 KB/message
  that frame was undeliverable, which is why large-message topics returned **nothing** on reload.
  It now splits into many frames each `< 16 KiB` (`REPLAY_FRAME_BYTES`, `MAX_REPLAY_BATCH`
  decoupled from cache size). A 150-message backlog replays as ~75 wire-safe frames
  (`test/smoke_pubsub_bigbacklog.mjs`). `MAX_HAVE` trimmed to 200 so the subscribe digest frame
  also stays under 16 KiB; `MAX_RELIABLE_PUBLISH_BYTES` set to 15 KiB to leave headroom for the
  delivery wrapper. **Wire-compatible, no flag day.**

Two app-facing additions:

- **`@axona/protocol/std`** — a new sub-export (NOT kernel core): a standard library of
  app-layer helpers built only on the public `AxonaPeer` API. First module **`std/chunk`** —
  reliable large-payload chunking/reassembly: ≤16 KiB messages, completion by *distinct index*
  (not receipt count), a timeout that *rejects* (after a `pull()` re-request) instead of hanging,
  a manifest, garbage resistance, and a guard that refuses transfers exceeding the replay-cache
  ceiling. Replaces the divergent copies in civildefense + axona-share. `test/smoke_std_chunk.js`.
- **O-5 reliable-publish guard** — `peer.pub` now **fails loud** above the WebRTC-interoperable
  message floor (**16 KiB**, `MAX_RELIABLE_PUBLISH_BYTES`) instead of letting an unreceivable
  message be silently dropped mid-mesh. Rationale: a publish must be *receivable* by an arbitrary
  peer on an arbitrary browser across arbitrary hops, and SCTP `maxMessageSize` is floored by the
  weakest link — a sender-side or single-hop measurement is not a safe bound. Overridable per
  `AxonaPeer` (`maxPublishBytes`, capped at the 256 KiB absolute ingress limit) for controlled,
  known-homogeneous deployments only. The 256 KiB root-ingress abuse cap is unchanged.
  **Wire-compatible, no flag day** (purely a publisher-side guard).

## v2.45.0 — cold-start anti-entropy drain (2026-06-16)

Reliability: a freshly (re)started or newly-recruited keyspace host holds an
**empty replay cache** for every topic it roots. Root-to-root anti-entropy
(Fix 2) backfills it from sibling roots, but only `MSGSYNC_TOPICS_PER_TICK` (8)
topics per 10 s refresh tick — so a host rooting hundreds of topics took
*minutes* to converge after a restart, and **answered replays empty during that
window** (a subscriber whose K-closest landed on the cold host saw a partial or
empty `since:'all'` replay — the "reload → 0 / usually the last only"
nondeterminism after relay churn).

- **Kernel v2.45.0** — roles not yet reconciled even once ("cold") are now
  drained with a large per-tick budget (`MSGSYNC_COLD_BUDGET = 64`), *ahead* of
  the steady round-robin, so a restarted host converges in a tick or two instead
  of minutes. A role is marked `synced` once it has initiated reconciliation
  against a non-empty sibling set; a siblingless cold role stays cold and
  retries. **Zero steady-state cost** (no cold roles once warm); a one-time
  burst after (re)join. No wire change — `msgsync`/`msgsync-resp` unchanged, so
  **no flag day**. Regression `test/smoke_pubsub_coldstart.js`; full suite green.
- **axona-relay v0.10.6** — the process-level `uncaughtException`/
  `unhandledRejection` guards now log into the TUI's log panel instead of
  writing raw `console.error` over the dashboard frame (a caught bridge-blip 502
  no longer shreds the display). Behaviour unchanged — still catch-and-continue.

Re-vendor + deploy is the gated follow-up (relay/peer/dht-sim/bridge each update
independently — no cutover).

## v2.44.0 — re-subscribe (since:'all') re-delivers (2026-06-15)

Bug: unsubscribe a topic, then re-subscribe with `since:'all'` → the handler
never fired (and the related "missed alert until reload, fixed by zooming"). The
re-subscribe genuinely happened, but three per-topic structures survived the
unsub and each suppressed the redelivery `since:'all'` is supposed to produce:
the gap-safe **`have` digest** (the roots then think we already hold everything
and replay nothing — this masks even a `lastSeenTs = 0` floor), the legacy
**`lastSeenTs`** floor, and the exactly-once **`_appDelivered`** app gate.

- **Kernel v2.44.0** — new `AxonaManager.pubsubResetTopicConsumption(topicId)`
  clears all three for a topic; called from `pubsubUnsubscribe` and wired into
  `since:'all'` (`AxonaPeer._applySince`, with an older-kernel fallback).
  `_appDelivered` is now **topic-scoped** (`topicId:publishId`) so one topic
  resets without disturbing others. Touches only subscriber-side state — a node
  that also hosts the topic keeps serving. **Wire-compatible, no flag day.**
  Regression `test/smoke_resubscribe.js` (17 checks); full kernel suite green.
- **Re-vendored into all local apps** (each updates independently — no cutover):
  axona-peer v3.35.0 (axona.net), dht-sim, axona-relay v0.10.4, axona-bridge
  v2.27.0 (kernel pin → `#v2.44.0`, lockfile regenerated).

## v2.42.1 — bridge federation: a bridge bootstraps as a node (2026-06-14)

The two prod bridges were separate meshes, so a client on one couldn't discover
the other via the directory. Now a bridge is a node first: on launch it opens an
OUTBOUND uplink to a known bridge (env `BRIDGE_UPSTREAMS` ∪ persisted ∪ default
seeds, first reachable, self excluded), integrating its embedded peer into the
one shared connectome, then re-publishes its directory entry onto the shared mesh
and subscribes, persisting discovered bridges to `StateDirectory/bridges.json`
(seeds for next launch). Federation is automatic — every bridge is just a node
that joined normally.

- **Kernel v2.42.1** — `CompositeTransport.addSubtransport` now replays
  `onPeerBound` to late-added sub-transports (it previously replayed only
  request/notification/peerDied). Without this, a uplink added after
  `peer.start()` never propagated its bound peers into the synaptome. Additive,
  no wire change.
- **Bridge v2.23.0** — outbound uplink via the relay's `webTransport` +
  `node-datachannel`/`ws` polyfill (a CompositeTransport of inbound server WS +
  uplink); env `BRIDGE_UPSTREAMS`; `node-datachannel` loads lazily (off path
  unaffected); `/healthz` adds `uplink.{upstream,connected}`.
- **Verified live**: `bridge-west.axona.net` uplinks to `bridge.axona.net`; a
  client on either bridge now discovers BOTH. The root bridge stays uplink-less
  as the seed.

## v2.42.0 — bridge directory: discovery + failover (2026-06-13)

Bridges can advertise themselves on a public `axona:bridge-directory` topic so
clients can discover them and fail over when their configured bridge is down.

- **Kernel** — new `bridgeDirectory.js`: `BRIDGE_DIRECTORY_TOPIC`,
  `buildBridgeEntry` / `validateBridgeEntry` (signed `{url,lat,lng,label,ver,ts}`;
  `wss://` only), and `rankBridges` — the layered failover model (configured roots
  → bridges the client has personally bootstrapped through, by recency + latency →
  fresh signed third-party entries by proximity + tenure). Additive; no wire change.
- **Bridge** (`axona-bridge` v2.22.0) — publishes its entry on launch and once a
  day. New env: `BRIDGE_PUBLIC_URL` (advertised wss endpoint) and `BRIDGE_DIRECTORY`
  (`on`|`off`). The **testnet bridge sets `BRIDGE_DIRECTORY=off`** (independent
  fleet). `/healthz` now reports `directory.{enabled,url}`.
- **App** (`axona-peer` v3.34.0) — at launch, probes the primary first and fails
  over to a saved alternate if it's unreachable; once mesh-ready, does a one-shot
  subscribe to the directory, merges entries into a localStorage book (with
  first-party reputation: tenure, time-to-mesh, success/recency), then
  unsubscribes. The primary is never auto-replaced. The testnet host skips the
  directory entirely.

See SECURITY-CHANGELOG (v2.42.0) for the trust model.

## v2.40.3 — malformed-frame robustness centralized at the dispatch boundary (2026-06-12)

Code-quality follow-up to 2.40.2 — same guarantee, broader coverage, far less
surface. 2.40.2 wrapped all **27** pub/sub handler registrations in a guard, which
was brittle (a 28th handler could silently forget it) and incomplete (it only
checked `topicId`/`fromId`, not the other id fields handlers parse —
`subscriberId`, `publisher`, `peerRoots`, …). 2.40.3 removes that per-site guard
and moves the robustness **one layer down**, into the AxonaPeer dispatch boundary
that already wraps every handler:

- A corrupt sender id (`fromId`) — invalid for *every* subsystem, not just
  pub/sub — is dropped once, at the transport dispatch.
- Any handler that throws on *any* malformed id is contained and **classified**: a
  malformed-id error (now tagged `AXONA_BAD_ID` by `fromHex`) is logged as a
  debug-level churn drop; anything else stays a loud error. This covers every id
  field and every current-or-future handler automatically — no per-site guard to
  forget.

## v2.40.2 — malformed-frame guard now covers every pub/sub handler (2026-06-12)

Follow-up to 2.40.1. The same truncated `fromId` (a peer tearing down mid-
shutdown) also reached `_onSubscribeDirect` (the `subscribe-k` handler) and
others that 2.40.1 hadn't individually hardened. 2.40.1 had already stopped the
*crash* — the dispatch boundary catches the rejection — but the handler still
threw, producing noisy error logs. 2.40.2 drops the malformed frame at the
**registration boundary**, so it's silently ignored across the board.

- **One guard wraps all 27 pub/sub handler registrations.** A frame whose
  `topicId` or `fromId` is *present but malformed* is dropped before the handler
  runs. Absent ids stay valid (genuinely local-origin); a malformed *remote*
  `fromId` is **dropped, never coerced to `null`** — several handlers treat a
  null `fromId` as "locally originated ⇒ trusted", and this avoids that trap.
- **Regression test extended** (`smoke_msgsync_robustness.js`, 13 checks): the
  exact `subscribe-k` + truncated-`fromId` case is dropped before the handler,
  and well-formed frames still pass.

## v2.40.1 — a malformed frame can't crash a node (2026-06-12)

Patch over 2.40.0; no wire change. Reported by a host-node operator quitting many
nodes at once: a peer tearing down mid-shutdown delivered a **truncated `fromId`**
(3 chars), and the anti-entropy handler (`_onMsgSync`) parsed it with a throwing
`fromHex` — `RangeError: hex id must be 66 chars, got 3`. Because the handler is
`async`, that synchronous throw became a *rejected promise* the direct-dispatch
`try/catch` couldn't see, escalating to a Node `unhandledRejection` (process
death).

- **Handler hardening.** `_onMsgSync` / `_onMsgSyncResp` / `_onKillSync` now parse
  ids from received frames with a tolerant helper that **drops a malformed frame**
  instead of throwing.
- **Dispatch boundary.** The `AxonaPeer` direct-handler dispatch now catches an
  async handler's *rejection* (not just a synchronous throw), mirroring the routed
  path — so **no** direct handler can leak an `unhandledRejection`, defending the
  whole class, not just this one field.
- **Regression test.** `smoke_msgsync_robustness.js`: malformed `topicId`/`fromId`
  frames are dropped (well-formed ones still answered), and a throwing async
  handler produces no `unhandledRejection`.

## v2.40.0 — decoupled `host()` primitive: serve topics without subscribing (2026-06-12)

Wire-additive over 2.39.0, and uses **no new wire message**: a host announces with
the same `pubsub:subscribe-k` a subscriber already sends, so every existing kernel
recruits a host with no flag day (`WIRE_VERSION` unchanged at `2.0`).

- **`peer.host(topic)` / `peer.host()` / `peer.unhost(...)`.** Infrastructure
  nodes (relays) can now **store + serve** a topic for other peers *without*
  subscribing as a consumer. `host(topic)` serves one named topic; `host()` (no
  argument) volunteers the node for its **own keyspace neighborhood** — recruited
  as a root for whatever topics land near its id ("host whatever lands near me").
  A host registers no delivery handler and is never added to `mySubscriptions`;
  `health().hosting` surfaces the state.
- **Why it was needed.** A node only enters a topic's serving fabric once it's
  *discoverable* there, and the only action that announced a node used to be
  `sub()` — so a relay that meshed but never subscribed showed zero pub/sub roles
  forever. `host()` supplies the announcement without the consumer semantics. It
  respects the B-2 proximity gate: a host only ever roots topics it is genuinely
  K-closest to.
- **Relay v0.10.0.** Defaults to keyspace hosting (`RELAY_HOST_KEYSPACE=1`), so a
  relay participates with **zero topic config**; `RELAY_TOPICS` now *hosts* named
  topics instead of issuing no-op subscribes. Verified live: a fresh relay climbs
  to `roles=174, subs=0` within seconds.
- **Versions.** kernel `2.39.0 → 2.40.0`; bridge `2.20.0 → 2.21.0`; peer
  `3.31.0 → 3.32.0` (app `v0.40.0`); relay `0.9.3 → 0.10.0`; PoW benchmark
  `v0.16.0 → 0.17.0`; Axona-share `v0.7.0 → 0.8.0`.

## v2.39.0 — root-to-root pub/sub anti-entropy (2026-06-12)

Wire-additive (new `pubsub:msgsync` / `msgsync-resp` direct messages; no envelope
or identity change). A publish only reaches the *publisher's* K-closest root set,
which need not be a *subscriber's* — so a subscriber attached to a different root
could miss it. Roots now exchange digests of held content-ids with their K-closest
siblings and pull what they're missing. **Pulled messages are re-verified** — the
publisher signature (B-4) and the content-address are re-checked exactly as on
live ingress, so a sibling root cannot inject a forged or content-poisoned
message, and tombstoned (killed) messages are never resurrected. Closes the
residual divergence left after 2.37.0's subscriber-side fix.

## v2.38.0 — Ed25519 software fallback: old browsers can join (2026-06-12)

Older browsers without native WebCrypto Ed25519 (older Chrome, Samsung Internet,
many WebViews) previously couldn't derive an identity at all — `generateKey` threw
and the peer never connected. A vendored pure-JS Ed25519 fallback (`@noble/ed25519`
v2.3.0, over the universal `crypto.subtle.digest('SHA-512')`) lets them mint an
identity and join. Native devices are unchanged and keep the **non-extractable**
signing key (finding H4); the software key lives in JS memory and is therefore
extractable, so the H4 hardening is a native-only property — used only where the
alternative is "cannot connect." Signatures interoperate both ways (same RFC 8032
curve).

## v2.37.0 — gap-safe replay: no more silently-lost messages (2026-06-12)

Replay-on-(re)subscribe was filtered by a single high-water timestamp, which can't
represent a *hole*: once you'd received anything newer than a gap, that gap was
masked forever. Subscribers now report the content-ids they actually hold (a
bounded `have` digest in the subscribe payload) and a root replays exactly the
complement — a missed message is backfilled rather than lost. Wire-additive.

## v2.36.0 — kill convergence: a retraction survives reloads (2026-06-11)

Wire-additive (adds the `pubsub:kill-sync` direct message). A killed message
stayed killed only on the roots that saw the kill; a replica that missed it could
re-serve the message to a reloading subscriber — the reported "I killed it and it
came back" bug. Recently-applied kills are now re-gossiped to the current root
set, so a replica that missed the original kill removes and tombstones the
message.

## v2.32.0 — one name per region + production flag-day cutover (2026-06-08)

**Production cutover.** `axona.net` / `bridge.axona.net` migrated from the
`axona/4` / kernel-2.16 network to this `axona/5` line (bridge `2.15.0`, peer
`3.28.0`). It's a hard partition: pre-2.28 `axona/4` peers are refused at the
gate (WS close `4426`) and reload into the new line. The earlier `axona/4`
network is retired; the SF testnet (`testnet.axona.net`) now runs as the
**staging line ahead of `main`** rather than a separate epoch.

**One name per region.** Each of the 192 S2 region cells now carries exactly
**one** canonical name (previously two, one per sub-cell), so a region always
presents the same label — no location-dependent flip-flop. The collapse rule:
an ocean-half beside a land-half takes the land name; a multi-country cell takes
its dominant city; homogeneous cells keep their name. `regionName(code)` now
returns a string (no lat/lng half-arg); `regionNames(code)` is a deprecated
one-element back-compat shim. A name is usually unique to one code, but an area
larger than one cell may span adjacent codes — `regionCode` returns the
canonical (lowest) code. (Supersedes the 2.31.0 two-name scheme.)

## v2.29.0 — pub/sub replay backlog fix (2026-06-06)

Compatible minor on the 2.x epoch (`WIRE_VERSION`/`AUTH_PROTO` unchanged), so
2.29.0 interoperates with 2.28.0 and clears the bridge's `MIN_KERNEL 2.28.0`
floor. Surfaced on the SF testnet: two subscribers to the same topic got
*different* backlog on `since:'all'` — one received every prior publish, another
received none.

- **Root cause.** A node that is a K-closest **root axon** for a topic marks each
  publishId in the network-level `_seenPublishes` set when it relays the publish
  — *without* delivering to its own app (its app had not subscribed yet). When
  that app later subscribed, the backlog arriving as a `pubsub:replay-batch` was
  skipped by the same `_seenPublishes` gate, so the late subscriber saw nothing.
  Subscribers that were *not* roots for the topic had an empty `_seenPublishes`
  and got the full backlog — hence the non-determinism (per topic / K-closest
  membership).
- **Fix.** App delivery is now gated **only** by `_appDelivered` (exactly-once),
  never by `_seenPublishes`. `_onReplayBatch` always attempts app delivery and
  only re-caches / re-records on the first router-sight of a publishId. Matches
  the long-documented separation of the two sets and the self-replay path.
- **Regression test.** `smoke_pubsub_replay.js` gains a remote-replay-after-relay-
  as-root case (red before / green after); duplicate-batch idempotency preserved.
- **Versions.** kernel `2.28.0 → 2.29.0`; testnet/axona.net peer `3.25.0 → 3.26.0`;
  demo `1.15.0 → 1.16.0`. Bridge unchanged (its embedded peer does not subscribe
  to app topics).

---

## Pending production cutover — kernel 2.16.0 → 2.28.0 (2026-06)

The next deployment is a **flag-day**: the new build is hard-incompatible with the
live 2.16.0 network at two layers — pub/sub addressing (v2.18.0) and authentication
(v2.28.0) — so old and new nodes cannot interoperate. This is by design; see the
deploy sequence at the bottom.

**Deployed baseline:** kernel `2.16.0` · bridge `2.12.0` · axona.net peer `v3.24.0`.

### Bridgeless connection (headline capability — v2.17.0 → v2.22.0)

- **v2.17.0** — Peer-relayed WebRTC signaling: peers relay SDP/ICE for each other
  through the existing mesh, so two peers can find and connect to each other with
  **no bridge in the signaling path**. Capability-flagged.
- **v2.19.0** — Bridgeless connect fixed end-to-end: dead-peer eviction +
  routed-forward correctness.
- **v2.20.0** — Bridgeless connect **on by default**, auto-triggered on peer
  discovery; churn re-admit fix.
- **v2.21.0** — Terminally-closed channels heal instead of wedging; verified with a
  genuine multi-hop proof (no-common-neighbour pair, bridge killed).
- **v2.22.0** — Negotiation watchdog: a peer that never opens a channel can no
  longer wedge the slot forever.

### Wire-format breaks (flag-day relevant)

- **v2.18.0** — `msgId = hash(publisher + message)`; time/seq dropped from the id.
  **Breaks pub/sub interop with pre-2.18 nodes** (divergent content addresses).
- **v2.28.0** — **Network partition.** `AUTH_PROTO axona/4 → axona/5` and
  `WIRE_VERSION 1.0 → 2.0`. The auth epoch is folded into the signed connect-time
  transcript, so a pre-bump node and a post-bump node can never complete the
  mutual handshake — at the mesh layer or the bridge. The two networks are
  cryptographically isolated.

### Security & robustness hardening

- **v2.17.1** — Incoming-synapse reverse index capped to the synaptome budget.
- **v2.23.0** — `postHash` reconciled against the verified content hash at ingress;
  concurrent relay-negotiation cap (DoS backpressure); mesh-auth clears its
  `verifying` flag on every non-success exit (no bind wedge).
- **v2.26.0** — The 24 security drop-path logs (bad signature, stale/oversize
  publish, unauthorized retraction, …) now surface through `peer.onLog` instead of
  being silently discarded.
- **v2.27.0** — Three unbounded maps bounded (`_counters`, relay-reachability
  cache, triadic transit cache); the per-publisher replay watermark now survives
  cache pressure for active publishers (closes a replay-eviction window).

### Routing & code health

- **v2.24.0** — `MAX_HOPS 16 → 40`: closes the long-tail lookup gap (the real
  Axona-vs-NH-1 success difference under the connection cap).
- **v2.25.0** — Mesh connection-lifecycle consolidated: three redundant
  death-detectors and two duplicate teardown paths collapsed into one reaper + one
  retire with an authoritative state.
- **Testing** — New fault-injection harness (virtual clock + mock
  RTCPeerConnection) makes the connection-FSM failure paths deterministically
  testable; new regression smokes for the partition, drop-path logging, bounded
  state, mesh lifecycle, postHash, and the negotiation watchdog.

### Bridge — `2.12.0 → 2.13.0`

- Wire-major gate at `client-hello`: a peer that doesn't speak wire major 2 (every
  pre-flag-day node) is declined with a clear "upgrade" close before any frame is
  relayed. Flag-day floors raised (`MIN_KERNEL_VERSION 2.9 → 2.28`,
  `MIN_PEER_APP_VERSION 3.14 → 3.15`). Kernel re-vendor pinned to `v2.28.0`.

### Deploy sequence (flag-day)

1. **axona.net peer** → re-vendor kernel 2.28.0, bump to **3.15.0**, deploy. (The
   upgrade target must exist before the gate starts rejecting.)
2. **Bridge** → push, then `git pull && npm ci --omit=dev && systemctl restart`.
   Verify `/healthz` shows `kernelVersion 2.28.0` / `minKernelVersion 2.28.0`.
3. **dht-sim** → re-vendor 2.28.0, publish.

Old (pre-bridgeless) 2.16.0 nodes can't bootstrap once the gate is live and wind
down; the new network forms among 2.28.0 nodes.

---
