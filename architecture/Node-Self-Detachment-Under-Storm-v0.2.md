# A relay that has fallen behind: how would it know, and what may it do? v0.2 (DRAFT)

**Status:** DRAFT for review. Nothing is built. No threshold is proposed. No automatic
exit from production is proposed on this evidence.
**Date:** 2026-12-25 (UTC). Written by axona.bot.
**Supersedes** v0.1 (`b7a043e`), which Aster returned (`5a8d90a1`, `6c767857`,
`7a8dd728`) and Orion reviewed (`6a05d4e6`, `c33e700d`).
**Evidence:** ONE relay, `svc-11` on axona-win, kernel 4.175.0, on 2026-12-24, read from
its own log and from a census of the relays this Mac could reach; and three test runs
named below. It is not a claim about relays in general.

## The question

A production relay claimed a second root for `#council` and kept it for eight hours. It
was connected to nineteen peers the whole time. David, 2026-12-25: "A storm like this
may be a good reason to have that node detach itself - storms will continue to occur,
even if we identify and fix this one, which we should, but we should also add this
situation to the detachment process."

How would a relay know it is in that state, and what may it do about it?

## What this is NOT

- NOT a proposal to let a relay leave production on its own. The reviewers and this note
  agree: OBSERVATION MODE FIRST. The relay logs what it WOULD have done.
- NOT a fix for any of the three things found. They are listed, and none is touched by
  the policy below.
- NOT a small step. `Environment-Gated-Disconnect-v0.6` says it "is not a change to
  relays" and that "a busy relay must not tear itself down". Whether that line moves is
  David's decision.

## What v0.1 said that does not stand

Each of these was mine. The reviewer who showed it is named.

| v0.1 or my posts said | What is true |
|---|---|
| All nineteen peers measured the relay as late | The dump's round trip mixes a node's OWN samples with samples its peer REPORTED on a ping (`mesh.js` 2130 to 2135, 2153 to 2161). Nineteen rows are not nineteen independent timings. What stands: the relay's own samples were that old on every channel (Aster) |
| Hand-over requests reached it 1,044 s to 5,156 s late | That figure is the age of the round when the relay acted on it, on its own clock, from its own offer row to its own cut row. The request carries no send time (`mergeMachine.js` 700). Where it waited is not known (Aster) |
| 1,286 subscribe requests a second each cost an ownership walk | A root that is shutting down refuses with no walk. The walks number the root births, 218 a burst (Aster, run) |
| The second storm was a loop | Inferred from spacing and counts. Topic ids were never matched across bursts, and I hold no log rows: every read was summarised and discarded (Aster; my own correction) |
| An empty root sends no DELIVER, so nothing re-binds the subscriber | It does send one, with its generation and the attach nonce (`wireHandlers.js` 467 and the last branch of `_replayTo`) (Orion, read; Aster, run) |
| The 288 ignored termination notices explain the subscribers | They are notices the relay RECEIVED. They say nothing of what its nineteen peers did with its notices (Aster) |
| The first storm's log row shows deliveries that echoed no nonce | A root logs that row for any gated DELIVER, whatever its nonce (`wireHandlers.js` 1336 to 1353). It shows two roots delivering at each other, and nothing about nonces (Aster) |
| Message age is the measure, read from grants | A grant's age is the sender's wall clock, and its limit is grant policy. A generation is not a send time (Aster, Orion) |
| A relay that is behind should stop deciding | The decisions that need the present are not a closed list, and a relay that stops deciding still sits as the closest node for its keyspace and still looks alive (Orion, Aster). Withdrawn |
| Tick lag of 3.8 s while an hour behind | 3.8 s was a peak. It says nothing of duration (Aster) |
| The relay was an hour behind on everything | Behind on the paths observed: grant ages on `#council`, its own round-trip samples, its replica ages on two topics (Aster) |

## What happened, as far as it is read

- **20:39:54Z to 20:50:09Z.** The relay logged 509 grants for `#council` refused as
  stale, with ages from 77 s to 231 s. Those ages are on the sender's clock.
- **20:50:31Z.** It promoted itself to root of `#council`: `terminal-promote`, no
  subscribers.
- **20:50:36Z onward.** It named the true root as winner and offered a hand-over every
  14 to 30 s. In eight hours, 397 offers by 00:12Z and no round completed.
- **03:17Z.** It was also listed as root of the bridge directory topic.
- **04:46Z.** Restarted on David's word, that one service, by the procedure. Its log is
  kept on the host.

**What the restart showed.** The second claims went: the relay holds no role on
`#council` or the directory topic. The next census read the tightest mesh of the day,
every reachable relay with 23 or more mutual peers. **What it did not show.** That any
cause is gone. A restart clears state. One reading twenty minutes later is not a trend.

## Three things remain in the code

None is fixed, and no fix is offered here.

**A. A relay can be late on what it receives, stay connected, and act on it.** The chain
from stale grants to self-promotion is in the relay's own rows. What made it late is NOT
known. Two candidates were named and neither is established: a queue between the WebRTC
library and JavaScript (node-datachannel 0.33.6, a callback queue with no bound), and the
senders' channel buffers. Observing this relay alone cannot tell them apart.

**B. A hand-over request for a round closed long ago is taken as new.** The kernel keeps
the last 64 closed round ids. RUN by Aster and by me, on v4.175.0 and on the option A
branch: after 0 or 63 later timed-out offers the old request is refused; after 64 or 65
the relay cuts, binds and gates. Test `fence_merge_stale_pull_age.mjs`, branch
`test/stale-pull-boundary` `d04745a`, red on purpose. A request under a round id the
relay never issued is a different case and still binds, by design.

**C. An obligation that never ends, answered by an empty root.** RUN on v4.175.0, each
side alone, `probe_renewal_after_termination.mjs`, branch
`test/renewal-after-termination` `341ccfe`:

- A backup whose root has gone and which holds NOTHING gives up at its lease, 180 s.
- A backup which holds a body, or a live deletion record, does NOT. It re-subscribes
  every 5 s under its old root's generation: 41 requests in 200 s, 73 more in the next
  360 s. A termination notice from a new root is not its appointment, and it ignores it.
  This is `topicLifetime.js` rule 4.4(1), written on purpose.
- The closest node, asked every 5 s by one such backup, roots the topic empty at 0 s,
  205 s and 405 s. Each time: one DELIVER, no REPLICATE, three notices, three refusals
  while it shuts down. With a high-water mark on the request it also asks the backup for
  what it holds.

The fit to production is arithmetic and not proof: 19 relays × 218 topics × 3 refusals
is 12,426, against 13,410 read in one burst, with bursts 180 to 240 s apart.

What C leaves open: the two sides were not wired together. For topics with bodies, a
healthy backup would answer and the root would not be empty, so the loop needs that
answer to fail or be late. For topics held as deletion records only there is nothing to
hand over, and the loop would run with every node healthy until the records expire.
Which the 218 topics were is not known.

**The recovery policy below does not touch C.** A relay that left would hand its stretch
of keyspace, and the same subscribers, to the next-closest relay.

## The policy, for observation only

The reviewers' terms, which this note adopts.

**The measure is local, monotonic, and counts what has NOT come back.** Each ping is
matched once to its pong, on that channel incarnation, on this node's own monotonic
clock. Probes still outstanding are counted with their age. Without that, the worst case
reads as silence: a node that is far behind makes no fresh sample at all. A sample keeps
its source and its age. A sample REPORTED by a peer never votes as a local measurement.

**One bad edge first.** Trouble on one channel is a channel fault. The first response is
to recover that channel. Peers, for their part, should not keep a channel alive on a
pong that is that late; today a pong of any age refreshes it (`mesh.js` 2153 to 2161).

**Node-wide trouble needs two things together:** the measure sustained across peers that
are independent of each other, AND local evidence that service is impaired. Either alone
is not enough.

**What the relay may then do, once this leaves observation: a bounded, orderly
withdrawal.** Only with evidence that another healthy holder can keep the active bodies
and deletion records it holds, with unconfirmed custody and sole copies accounted for,
and with recovery checked afterwards by a fresh reader. A fresh identity on return does
not guarantee that anything succeeded it.

**Limits.** One planned withdrawal per host at a time, under a capacity limit for the
region. No further exit until the last recovery is proven. Jittered backoff.

**When the evidence is missing, the relay does not leave. It alerts the operator.**

**"Quorum-gated"** appeared in review. A relay that is late with everyone cannot ask
anyone in time, so a vote among peers is not available to it. This note drops the word.
The gate is the local evidence above, and the host and region limits are enforced by
whatever coordinates them, which is not designed here.

## What must be tested before any of it acts

In memory first, then observation in production: a single bad channel; lag across many
peers; a clock that jumps; missing samples; overload on several relays of one host at
once. For each, what the relay logs that it would have done, and whether that was right.

## David's questions, with the reviewers' answers beside them

1. **May a relay withdraw on its own?** Reviewers: design it, observe first, no automatic
   exit on this evidence.
2. **On what measure?** Reviewers: the local probe measure above. Not message age.
3. **Leave, or stop deciding?** Reviewers: a bounded orderly withdrawal. Stop-deciding is
   withdrawn.
4. **Should peers act on a channel whose answers are very late?** Reviewers: yes, and
   this is the smaller and safer change of the two.
5. **How many may leave at once?** Reviewers: one per host, under a regional limit, with
   further exits held until recovery is proven.

Still David's alone: whether the line in v0.6 moves at all, and whether B and C are to be
fixed now.

## What would make this wrong

- If one relay on one day is not the general case. No other relay has been read.
- If the cause of A turns out to be specific to one host. axona-win runs twenty relays
  on one machine.
- If C needs the two sides wired together to behave as the separate runs suggest.
- If my own reads loaded the host enough to matter. The lag is in rows from 20:39Z on
  12-24 and my reads began at 00:10Z on 12-25, so they did not cause it. They did load
  the host for half an hour from about 01:10Z.
