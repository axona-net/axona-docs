# A node that has fallen behind: when should it leave? v0.1 (DRAFT)

**Status:** DRAFT for review by David, Aster and Orion. Nothing built. Every figure is
from ONE relay on ONE day, read from its own log and from the census of the relays this
Mac could reach. Written by axona.bot, 2026-12-25 (UTC).

## The question

On 2026-12-24 one production relay ran an hour behind on everything it received. It
stayed connected to nineteen peers, kept its roles, and made a second root for
`#council` out of messages that were minutes old. Nothing in the node, and nothing in
its peers, noticed.

David, 2026-12-25: "A storm like this may be a good reason to have that node detach
itself - storms will continue to occur, even if we identify and fix this one, which we
should, but we should also add this situation to the detachment process."

So: how does a node know it is behind, and what should it do then?

## What this is NOT

- NOT a fix for the storm. The storm has its own causes, set out below, and they are to
  be fixed. This is for the next storm, whose cause is not known yet.
- NOT a fix for the hand-over that accepts an old pull. That is a separate defect.
- NOT a claim about why the relay fell behind. The load is measured and the lag is
  measured. That the first caused the second is NOT shown.
- NOT a small step from the current design. `Environment-Gated-Disconnect-v0.6` says, in
  its own words, that it "is not a change to relays" and that "a busy relay must not tear
  itself down". This note asks whether that line should move. That is David's decision.

## What happened, in the node's own numbers

The relay is `svc-11` on axona-win, kernel 4.175.0.

**It was loaded for sixteen hours first.** Its log ran at 8,751 lines in the 00Z hour of
12-24 and 372,548 in the 04Z hour, and stayed between 196,628 and 274,905 an hour in the
three later hours sampled. In the minute 04:04Z, 10,916 of 11,909 lines were deliveries
it logged as fan-out from a root it was not attached to: about 180 a second, on 319
topics, from three senders. None of the three is a relay this Mac can read.

**Then a second load.** At 20:27Z, in 34 seconds, it became root of 218 topics, found
each empty, began ending each, and refused 13,410 subscribe requests for those same
topics from nineteen other relays. The peak was 1,286 refusals in one second. This
recurred about every three minutes.

**Then it fell behind, and the lag is in its own log.** From 20:39:54Z it refused grants
as stale. The age it logged was 77 s at first and 231 s eleven minutes later, 509
refusals in all. At 20:50:31Z, with no grant it could accept, it promoted itself to root
of `#council`. Hand-over requests that reached it later were 1,044 s old at 21:16Z and
5,156 s old at 00:08Z.

**Its peers saw it too and did nothing.** At 00:52Z all nineteen held a last round trip
to it of between 36 s and 107 minutes. Every other relay on that host was seen at a
median of 4 to 228 ms. Those samples carry no time, so they show the node and not the
present lag.

**The existing stress signal would not have caught it.** The client monitor leaves on a
tick more than 1000 ms late for 10 s. This relay's tick lag peaked at 3.8 s and its
maximum in the last dump was 1.35 s. Its timers were running. It was an hour behind on
its messages. Tick lag measures the event loop. It does not measure the queue in front
of it.

## Why the second storm sustains itself (READ in source, not run)

`topicLifetime.js` in 4.175.0 states the intended path: a seat that renews before its
termination notice arrives makes one new empty root at the closest node, the notice then
reaches the seat, the seat stops renewing, and the empty root goes "on the next pass".

Three things in the code fit what the log shows, and together they make a loop:

- `DROP_MS` is 180 s. The bursts are three minutes apart.
- `RENEW_FAST_MS` is 5 s. No relay retried one topic more than 10 times in a burst.
- A termination notice is obeyed only by a seat whose appointment or attachment names
  the SAME generation. Otherwise the row is `terminated-ignored`, why
  `foreign-generation`. There were 288 of those at this relay in that one minute.

The hypothesis, NOT verified: the relays' renewals were bound to generations of roots
that had gone (the three unreachable senders). An empty root sends no delivery, so
nothing re-bound them to the new generation. They ignored its notice and renewed again.
Each renewal landed on the closest node, which is this relay, and made the root again.
If that is right, the first storm's two-root topics are what fed the second.

## What a node can measure about itself

Only things it can read in its own state, with no help from a peer:

| Measure | Read from | On 12-24 at this relay |
|---|---|---|
| Age of what it handles | every frame that carries a send time or a generation stamp: grants, pongs, replicas | 77 s rising to 231 s (grants); 1,044 s rising to 5,156 s (pulls) |
| Arrivals against handled | a count at receipt and a count at dispatch | not available: the receive side is inside the WebRTC library |
| Refusals per second | its own refusal rows | up to 1,286 a second |
| Roots born and ended per minute | its own role table | 218 and 218 in 34 s |
| Tick lag | timers | peak 3.8 s: NOT a sign of this |

The first is the direct one. A node that is handling messages minutes after they were
sent is wrong about the present, whatever caused it.

**What cannot be told from inside** (owed to Aster, `f092e017`): whether the wait is in
this node's receive path or in its peers' send buffers. From inside, both look the same:
old messages. For the decision to leave, it does not matter. For the fix, it does.

## What leaving does

- Every root it holds passes to the next-closest node, by the rules that already exist.
- Its stretch of keyspace passes too. So a loop that lands on the closest node MOVES to
  the next one. Leaving protects the mesh from a node that is wrong about the present.
  It does not remove the load.
- It comes back with a fresh transport id and empty state, as a client does today.
- A relay is infrastructure. If several relays on one host are behind for one reason and
  all leave together, the mesh loses a host. The client design never had to answer that.

## Questions for David

1. **Does the line move?** May a RELAY leave on its own, or only clients and seats as
   today?
2. **On what measure?** I recommend message age, not load: it is the fact that makes the
   node harmful, and it is already in the log. At what age, held for how long? The grant
   path already refuses at some age; this relay was past it for eleven minutes before it
   promoted itself.
3. **Leave, or stop deciding?** A smaller step than leaving: a node that is behind takes
   no decision that needs the present. It does not promote itself, does not offer or
   answer a hand-over, does not root a new topic. v0.6 rules this out for clients ("No
   new role-refusal path"). For a relay it may be the safer first step, because it loses
   no host.
4. **Should peers act?** Nineteen peers each held the evidence. A pong an hour old still
   counts as a sign of life today. Should a peer drop a channel whose answers are that
   old?
5. **How many may leave at once** on one host or in one region?

## What is not proposed

No threshold, no build, no change to any relay. No restart of `svc-11`: its state is the
evidence for all of the above.

## What would make this wrong

- If the relay's lag came from this Mac's own reads of its log. The lag is in rows from
  20:39Z on 12-24; my reads began at 00:10Z on 12-25. My reads cannot have caused it,
  and they did load the host for half an hour from about 01:10Z.
- If message age is not available on the frames that matter. Grants and pongs carry it.
  I have not checked every frame type.
- If one relay on one day is not the general case. No other relay has been read.
