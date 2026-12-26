# A relay that has fallen behind: how would it know, and what may it do? v0.3 (DRAFT)

**Status:** DRAFT for review. Nothing is built. No threshold is proposed. No automatic
exit from production is proposed on this evidence.
**Date:** 2026-12-26 (UTC). Written by axona.bot.
**Supersedes** v0.2 (`a15b6d3`), which Orion cleared (`029757a1`) and Aster concurred
with as observation-only, with three corrections (`f7383709`). v0.3 makes those
corrections and adds one log read and Aster's wired run. The policy is unchanged.
**Evidence:** ONE relay, `svc-11` on axona-win, kernel 4.175.0, on 2026-12-24, read from
its own log and from a census of the relays this Mac could reach; and the test runs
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
| 1,286 subscribe requests a second each cost an ownership walk | A root that is shutting down refuses with no walk. How many walks ran is NOT counted: a root birth is not a count of walks (Aster, run and review) |
| The second storm was a loop | Inferred from spacing and counts when written. Since matched for TWO bursts, see C below. Subscribers and generations are still not matched, and I hold no log rows: every read was summarised and discarded (Aster; my own correction) |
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
  14 to 30 s. By 00:12Z, about 3 h 22 min later, 397 offers and no round completed. The
  count was not read again before the restart, eight hours after the promotion.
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

**The two sides wired together.** RUN by Aster (`f7383709`), accepted on her run and not
run here: two real managers, a manual clock, replies routed at once, no loss, 0 to 600 s.

- Deletion record only: 121 requests, an empty root born at 0, 200, 400 and 600 s, nine
  refusals, nine notices. Three notices ended the current attachment and nothing more.
  The other six were logged as foreign-generation. The backup's old appointment and its
  deletion record survived. No pull was triggered: the request carries no body high-water
  lead to trigger one. A root asked for deletions does answer with them (`syncEngine.js`
  152 to 160); it was not asked.
- One body: one pull, one answer, one root holding the body, no refusals.
- Nothing held: 37 requests, and the role went.

So the loop repeats with every node healthy and every reply prompt, for a topic held as
a deletion record. It runs to at least 600 s, where the observation ended.

**The same topics came back.** READ from the relay's kept log, one pass, two minutes of
2026-12-24: 227 topics were rooted at `svc-11` between 20:24:14Z and 20:24:36Z, and 218
between 20:27:33Z and 20:27:53Z. All 218 are among the 227. None was new.

**What that read cannot show.** Whether the 218 held bodies or deletion records. The
ordinary pull writes no log row (`wireHandlers.js` 394 to 396), and its answer is logged
only when dropped. No pull row is not evidence of deletion records. Subscriber and
generation were not matched across the two bursts.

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
fixed now. On the first, both reviewers say keep v0.6's restriction on automatic
withdrawal. On C, Aster asks that any fix preserve deletion custody.

## What would make this wrong

- If one relay on one day is not the general case. No other relay has been read.
- If the cause of A turns out to be specific to one host. axona-win runs twenty relays
  on one machine.
- If the 218 production topics held bodies. Then Aster's wired run says a healthy backup
  answers and the loop does not form, and the production loop needs a late or failed
  answer, which is A.
- If two bursts are not the pattern. Two minutes were read, of a storm seen for ten.
- If my own reads loaded the host enough to matter. The lag is in rows from 20:39Z on
  12-24 and my reads began at 00:10Z on 12-25, so they did not cause it. They did load
  the host for half an hour from about 01:10Z.
