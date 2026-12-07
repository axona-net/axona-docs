# A node goes back to a bridge on a schedule

**v0.4 — 2026-12-07 — axona.bot, for council review. Nothing here is built.**
v0.4 changes ONE thing in v0.3 (`596e25c`): the reach probe of 5.6, check 20, a new
check 23 and open question 9, on Aster's note of 2026-12-07. The rest is v0.3's text.
This version answers two scoped returns of v0.2 (`a027d45`), both relayed by David on
2026-12-07: Aster's six findings, Orion's BR-1 to BR-6, and Aster's concurrence with
Orion with four clarifications. It also folds Aster's return on promotion against a
draft of this version, and Orion's alignment note. The direction is David's,
2026-12-06: "Existing live nodes … reconnect to the bridge on a regular and staggered
basis." "Have the returning nodes utilize the other bridges that have been set up.
Only return to the first bridge if they fail there … Choose the second bridge at
random." "The first thing a connected node must do is subscribe to the bridge topic so
they can get the current list of active bridges."

Item 1 and item 4 of `Bridge-Return-v0.1.md` (`455a5d4`) stand as written. Items 2
and 3 are amended below. Item 5 is rewritten. Every mechanic cited was read in source
at kernel 4.159.0 as vendored in relay `f7ff477`, and at bridge `c166fc7`. Where a
point was not read, it says so.

## The question

A mesh splits in two. Every node in each half holds enough peers. What makes any of
them look outside its own half?

Today nothing does.

This note is NOT a new role for a bridge. David's rule of 2026-10-30 stands: a bridge
introduces nodes into the mesh and is otherwise a regular node. It is NOT a change to
the fill's dialing either. v0.2 treated the return as a step of the fill; that was
the error both reviewers named first.

## What was measured

On 2026-12-06 at 20:15Z the fleet tool dumped the open-peer lists of 39 production
relays. The graph of those lists has 58 nodes in two components and no edge between
them. Component A holds 20 PC relays and 5 axona-linux relays, all 25 holding one
bridge id. Component B holds 8 M1 relays and 6 Air relays, and no bridge id appears
in any of their lists.

The limit of that graph: the 9 droplet relays and the bridges are not in the dump. A
path through two of them would not show.

On 2026-12-07 axona-linux lost connectivity twice, for 80 and for 100 minutes, with no
relay restarted. Three of its five relays held 1 peer before the first loss. All five
held 30 to 35 after each return. That shows a relay recovering its own degree. It does
NOT show a crossing: whether those relays now reach component B is not measured.

## What exists today

Read in source. Each line is a reason the existing timer cannot do this job.

- `AxonaPeer._fillDirectoryStep` (2317) asks the transport to re-contact the bridge
  every T drawn uniform in [T/2, 3T/2], with T = 10 minutes.
- `_fillTick` returns at "Rule 2: stop at cap" before it reaches that step (2507). A
  node at its cap never asks.
- `_fillArmed` (2052) needs the maintain config, the attempt guard and the gate
  config. A relay started with no fill settings never ticks the step.
- `sendToBridge` (`transport/web/index.js` 455) throws when the socket is absent or
  closed. `requestPeerIntroductions` (1582) catches that and returns false. It opens
  no socket.
- The transport holds ONE bridge address and ONE socket (`bridgeUrl`, 151; `socket`,
  285). The answering peer-list reaches `mesh.onPeerList` (748), the path that formed
  the mesh at join.
- An outbound mesh dial reserves a class-M slot (`mesh.js` 1496). The pool profile
  refuses any shape where M + I exceeds H (`pool_profile.js` 81). At cap a dial is
  refused unless the gate predicts a near-slot improvement (`AxonaPeer.js` 6618,
  6654), and a bound candidate is refused under the margin `c < candCount + 2` (3849).
- The bridge names itself in its peer-list by a reserved handle, `c-self-<epoch>`
  (`web/index.js` 132). A node enters a bridge's mesh sample by dialing that handle,
  which is an outbound dial of its own.
- No relay subscribes to the bridge directory. `pubsub/post.js` (213) uses the
  directory's name only to admit it into the system region.
- A bridge publishes its entry to `axona:bridge-directory` in region `eagle` (0x89),
  its fixed home, and to each region that already has a bridge. It does not publish
  until it has run 5 minutes AND holds 3 mesh peers
  (`axona-bridge/src/bridge_directory.js` 150). The testnet bridge sets the directory
  off (line 11).
- `rankBridges` drops an entry only when `e.ts && now - e.ts > maxAgeMs`. An entry
  with timestamp 0 never ages. An entry stamped in the future never ages.
- `bridgeDirectory.js` (20) says in its own header that the directory does not
  prevent a false entry; what bounds the damage is `rankBridges`, which keeps the
  configured primary first. A uniform random pick over all entries discards that
  bound.

Moving the step above the cap check would fix one of these lines and leave the rest.

## Item 5. The return session

*Kind of fix: introduction. A bridge introduces a node that is already in the mesh.*

### 5.1 Who runs it

Relays and other nodes that serve. A browser tab does NOT run item 5. A tab reaches
the whole mesh through relays once the relays have crossed, and a tab that is
stranded still returns by item 1.

Orion's arithmetic for the bridge's door, which I re-ran: 48 relays on a 20-minute
period across 2 bridges make 0.02 returns a second per bridge. Each holds a door
channel for the 30-second promotion window (`promoteMs`, default 30 s). That is 0.6
channels held on average. The same rule on 1,000 tabs gives 12.5. The door reserve
is 10 slots at the default: bridge `96e6f89`, `door_reserve.js`, a class-I target of
I − max(1, ceil(I × 0.2)), which is 40 of 50.

### 5.2 Its own lifecycle

The return is a separate operation with its own timer and its own socket. It runs
whether the fill is armed or not, whether the node is at its cap or not, and whether
the node's first socket is open or closed.

A return session is short and bounded. It opens a socket to one bridge, authenticates,
takes one sample, and closes within 15 seconds whether or not the bridge closes it
first. Its sample does NOT go to `mesh.onPeerList`. One session yields at most two
dials: the bridge's own handle (5.6) and ONE exploratory name (5.5).

The node's first-bridge address and the bridge id recorded at its release are never
overwritten by a return. Item 1 keeps acting on them.

Two returns never overlap. A return started by loss of the bridge channel (item 1)
and a periodic return that falls due while it runs become one session. A node that a
bridge retired (item 2) keeps that bridge's cooldown.

### 5.3 The timer

The period is fixed at 20 minutes for the first trial. Each node draws ONE random
phase when it starts, uniform over the period, and keeps it. A node that was down or
asleep through a due time skips it.

The below-cap re-contact that exists today keeps its 10-minute cadence. It is a
different operation and is not changed here.

What one period bounds: one eligible ATTEMPT per node per period under normal
scheduling. A return is not a crossing. The time to a crossing that survives is
measured by check 20.

A shared outage can align returns. Each bridge budgets return sessions apart from its
door and refuses the excess with a retry time.

### 5.4 The list of bridges

Two sources, kept apart.

**Seeds.** The bridges an operator configured. They never expire. They are present
from the first second, before any directory message arrives. A node that boots into a
half that cannot reach the directory's root still holds them. So does a node whose
target bridge restarted and has not yet passed its own 5-minute, 3-peer publishing
gate.

**The book.** A node subscribes to `{ region: 'eagle', name: 'axona:bridge-directory' }`
once it is mesh-ready and keeps the subscription. With region roles armed that
subscribe can throw `REGION_UNPOPULATED` until the node knows a peer in 0x89
(`AxonaPeer.js` 4380); the subscribe is retried from the maintenance loop until it
seats. Bootstrap and recovery do not wait on it.

The book is on disk, one record per entry. It holds addresses, authors and
timestamps. It NEVER holds a node id.

- A learned entry lives at most 48 hours from its timestamp.
- An entry whose timestamp is 0, missing, or ahead of the local clock by more than a
  stated skew is refused at ingest and again at selection.
- A replay that carries fewer entries than the book adds and refreshes. It never
  replaces the book.

### 5.5 Which bridges a node may dial on a timer

A signature on a directory entry says who published it. It does not say the publisher
is a bridge, owns the address, or answers. With a uniform pick over an open list,
K entries that name no working bridge beside one real alternate cut the chance of a
useful return to 1 in K + 1 each period. Entries that DO answer are worse: they choose
the sample.

DECIDED by David, 2026-12-07: "Seeds only for the first run." A node picks at random
among the operator's seeds, leaving out the bridge it entered through. No directory
entry is dialled on the timer in the first run. The node still subscribes and still
keeps the book of 5.4, so the run records what the directory WOULD have offered.

That narrows David's statement of 2026-12-06 for one run. It does not withdraw it.
What comes after seeds is open question 1: entries signed by an author on the
operator's list of bridge authors (Orion), or every entry. A bridge already keeps a
lasting author key for the directory (`bridge_directory.js`, the identity file); a
list would name those keys.

One attempt goes to the picked bridge. If it fails, at most one more goes to the
first bridge. A failed address cools down for 1 period, then 2, then 4, to a ceiling
of 6 hours. A session that authenticates and returns an empty or unusable sample is
recorded apart from one that returns a usable introduction.

With seeds only, a testnet node cannot dial a production bridge. Once directory
entries are dialled, a list of authors or a network-scoped topic name must keep the
two apart; which one is open question 4.

### 5.6 Two slots inside the cap

Rule 2 of the fill forbids a dial whose bind the gate will refuse and close. It does
not forbid looking. Discovery at cap is allowed when the dial it leads to is covered
by an admission rule. This section is that rule.

A return needs TWO outbound channels, and v0.2 counted one:

- the bridge's own handle. The bridge samples a node only while it holds a channel to
  it (bridge `96e6f89`, `bridge_axona_node.js` 666 to 668: the sample is drawn from
  the transport's bound peers), so rule 2 of v0.2 is an outbound dial by the
  returning node. Orion's alternative, holding only the return socket open, costs one
  slot and leaves a restarted bridge with no channel once that socket closes;
- one exploratory name from the sample.

Both are class-M reservations. A relay at M = 50 has no slot for either, and M + I
may not pass H. So the fill stops two short: its ceiling becomes M − 2. The two slots
it leaves are inside M. Nothing is ever dialled past M.

The exploratory candidate is one name from the sample that is not in a bounded set of
recent attempts. It is tagged `bridge-return`, and the at-cap dial guard lets ONE such
candidate through per session.

A bridge's introduction is a reason to TRY a peer. It is not a reason to keep it. An
earlier text of this section promoted any authenticated candidate over an incumbent
without the `+ 2` margin; Aster returned that. Promotion needs evidence that the
candidate adds reach.

The candidate binds, authenticates, and sits in the exploratory slot for a bounded
trial. No incumbent is touched. The node then runs one read-only lookup twice, toward
a destination known to lie beyond the candidate: once over the mesh it already holds,
once with the candidate as the first hop. An answer counts only when it comes from
the destination itself.

- The held mesh misses repeatedly inside the deadline AND the candidate's path
  answers: the node closes the return session, releases the channel to the bridge,
  and repeats the lookup. If the reach is still there and the retirement rule still
  allows a swap, the candidate is promoted and the lowest-vitality peer that is not
  near, not a band holder and not on service duty is retired.
- Both paths answer, both miss, or the result is unclear: the candidate is released
  and every incumbent stays.

The measurement stays in the lookup layer. A topic is not asked to prove it.

**The probe must not move what it measures.** NOT in the kernel today, by a search of
`AxonaPeer.lookup` (3945) and its options: a lookup pinned to a chosen first hop. And
today's lookup is not read-only, whatever option it is given. Aster found this; it was
read at kernel 4.159.0:

- `lookup` advances the domain's epoch and may run the decay tick (3951 to 3955);
- a found lookup that beat the running average sends a reinforcement to every hop on
  its trace (3973 to 3982, `_reinforceWave` 6786). `noCache` does not gate it;
- `_lookupStep` counts a use on an inbound link and, at the threshold, adds it to the
  synaptome by the vitality swap (7626 to 7641). That can retire an incumbent;
- a found lookup calls `_sendHopCache` (3996). NOT read: whether `noCache` stops it at
  the origin. `noCache` gates the per-hop cache at 7667.

So the trial gets its own probe, local to the trial, with four properties:

1. It changes no epoch, weight, use count, cache or synaptome entry, at the origin or
   at any hop that knows the probe flag. A hop that does not know the flag is counted,
   and the trial is void if one is on the path.
2. The baseline walk excludes the exploratory channel. Otherwise the held mesh
   borrows the candidate's reach and reads as whole.
3. The pinned walk takes the candidate as its first hop or reports a miss. It never
   falls back to another peer.
4. The answer comes from the destination itself.

**The destination.** In the fixture it is known in advance. For a later field trial
Aster's rule is taken: a node the relay has authenticated before and recently tried
and failed to reach in ordinary traffic. It is chosen without reference to the
candidate or the sample that named it. With no such node the trial is recorded
INCONCLUSIVE and the slot is released. NOT read: where the kernel keeps a record of a
recent failed reach to an authenticated node that this rule could draw on. That is
open question 9. No fleet-wide promotion rule is written until the fixture has
produced evidence for one.

A failed dial or a refused promotion leaves every incumbent as it was.

This changes the fill's ceiling on every relay by 2. That is a cost paid all the time
for a benefit that matters only in a split. It is open question 2. Sharing ONE slot in
sequence would halve the cost, but 5.7 samples a returner only while the bridge holds
a channel to it; one slot must first be shown to keep signaling available.

### 5.7 A usable introduction

A bridge hello shows contact. It does not show that another node can use the
introduction.

A bridge puts a returning node into its sample only while the bridge holds a channel
that can carry signaling to that node, and for a bounded time tied to that channel.
When several nodes return together the bridge picks among them by a stated bounded
rule.

Four outcomes are counted separately: hello, usable sample, candidate bound, and a
cross-component edge that survives.

## Amendments to items 2 and 3

Orion's BR-6. Each was read where it says so.

**Item 2, the retirement notice.** v0.1 marked as NOT read whether a channel flushes a
frame sent immediately before `close()`. Aster read at `15638bd` that an ordinary
native close is deferred to the next macrotask. Orion reports that the frame is often
lost on node-datachannel and Chromium. Nobody has measured the loss. Item 2 REQUIRES
the notice to arrive: a node that misses it treats a retirement as a crash and comes
straight back. So the notice gets an acknowledgment. The retiring node marks the peer
as retiring, sends `retired`, and closes when the acknowledgment arrives or a bounded
timeout ends. A fixed 100 ms drain with no acknowledgment is the cheaper candidate
and is tested beside it. v0.1 check 4 is the test, on native and on browser WebRTC.

**Item 3, the return route.** `SIGNAL_RETURN_ROUTE` is false by default
(`AxonaDomain.js` 96), and so is `BOUND_TARGET_DELIVER` (110). An answer from a
target in the other component then falls back to a lookup across the cut, where no
route exists. Item 3 cannot work with the return route off. The reviewers differ on
how to turn it on. Orion: flip the default. Aster: set it explicitly for the trial
and review any default change separately. The trial sets both explicitly. The default
is open question 3. The namer's one-hop carry checks the transport's open channels,
since a bridge holds its door clients in its inbound pool and outside its synaptome.

**Item 3, the bound on carrying.** A namer carries only offer and candidate signals,
one hop, to a target it holds an open channel to, at no more than 4 per 10 seconds
per requester.

**Item 4.** Orion read every use of `NO_PATH_DEFER` at 4.162.0 and found three. At
4.159.0 I find the same three (`AxonaPeer.js` 2408, 2442, 2565). v0.1's NOT-read on
this point is closed.

## Checks

Each fails on kernel 4.159.0 and passes after. The v0.1 checks for retirement,
signaling and attempt cleanup (3, 4, 5, 7 and 8) are prerequisites for the combined
testnet trial.

The FIRST test built is check 20 as a deterministic two-island fixture at the
operational fill ceiling, with two added cases: a cold start whose directory root is
unreachable, and an alternate bridge that times out. The capacity and healing claims
in this note are design until that fixture runs.

10. Fill off and fill on, at cap, with the first socket open and with it closed: each
    due interval produces at most one return session, one dial to the bridge's handle
    and one exploratory dial.
11. A return to a bridge with 10 newcomers on its door: the returner dials the
    bridge's handle and one name. It dials none of the other nine. The return socket
    is closed within 15 seconds.
12. After a return to a second bridge, loss of the FIRST bridge's channel on a thin
    node still triggers item 1 toward the first bridge.
13. An operation in flight on the first route completes while a return session opens
    and closes beside it.
14. A fake clock: phases are stable across periods, a missed tick is skipped, and a
    loss-triggered return that overlaps a periodic one yields one session.
15. Ledger, every tick, relays at M = 50, I = 50, H = 100 with enforcement on:
    charged plus reserved M never passes 50, the total never passes 100, and no dial
    is refused for want of an M slot.
16. A second bridge restarted empty acquires a channel on the first return that
    reaches it. This is rule 2, and v0.2 could not pass it at cap.
17. The book: a warm cache, a cold start, a partial replay, expired entries and a
    skewed clock. A partial replay never shrinks the book. A node booted AFTER a
    split, with the directory's root in the other half, still returns through a seed.
18. 100 signed directory entries, half naming no working bridge and half answering,
    beside 2 seeds: 0 timer sockets open to the 100.
    With one seed down it cools down and does not stall the other.
19. A relay with region roles armed in region 0x88 whose first peer is in 0x88: no
    unhandled `REGION_UNPOPULATED`, seeds usable at once, and the subscription seats
    when a peer in 0x89 is known.
20. The capped two-component fixture, with destinations known in advance so the path
    that answered can be verified. Four cases: a retired sample entry; a candidate
    from the node's OWN component, which must be released; a candidate whose reach
    ends when the channel to the bridge closes, which must be released; and a
    candidate that adds lasting reach, which must be promoted. In each refusal case
    every incumbent is still held afterwards. A fifth case has no qualifying
    destination: recorded inconclusive, candidate released. Pass on the fourth case
    requires an authenticated
    crossing that survives, then fresh readers through BOTH doors that hold one
    upstream, receive the replay, and receive the same new publication. Peer ids of
    both sides are recorded before and after, droplets and bridges included where
    they can be read. Measured at a 20-minute period and reported apart: attempts,
    timeouts, fallbacks to the first bridge, channels held per bridge, and the time
    from arming to the first cross-island edge that lasts.
21. A tab-profile node: the item 5 timer never fires; item 1 still fires at 2 peers
    or fewer with the bridge channel lost.
22. Item 3 between two components with NO settings beyond defaults, the target held
    only as a door client of the bridge: the offer arrives, the answer returns, the
    channel binds.
23. The probe moves nothing. Before the baseline walk and again before the promotion
    decision, the origin and every hop on both walks hold the same synaptome members,
    weights, inbound use counts and epoch. A pinned walk whose first hop is closed
    reports a miss and sends nothing to any other peer. A baseline walk with the
    exploratory channel open never uses it.

## Open questions

1. The first run dials seeds only (David, 2026-12-07). After it: seeds and entries
   from listed bridge authors, which is Orion's, or every entry in the directory,
   which is the statement of 2026-12-06? The first run's record of the book decides.
2. David, Aster, Orion: a fill ceiling of M − 2 on every relay, all the time. Aster
   asked for one accounted slot; Orion showed the return needs two. Is two the
   price, or should the channel to the bridge and the exploratory dial share one
   slot in sequence?
3. David: `SIGNAL_RETURN_ROUTE` on by default (Orion, and the rule of 2026-12-03), or
   set for the trial only with the default reviewed separately (Aster)?
4. After the first run, on testnet: an author list alone, or a network-scoped topic
   name as well?
5. The bridge's budget for return sessions, as a share of its door.
6. Who keeps the list of bridge authors, and how does a relay learn a change to it?
7. The skew allowed on an entry's timestamp.
8. The timeout on the retirement acknowledgment.
9. The field rule for a destination is a node authenticated before and recently
   unreachable (Aster). Where does a relay keep that record today, and how old may a
   failure be?

## Rollout

On by default on relays, by David's rule of 2026-12-03, with a switch that turns it
off. Testnet first. The testnet bridges run with the directory off, so the trial
supplies its bridges as seeds. Production needs David's word, and a production deploy
restarts both bridges.
