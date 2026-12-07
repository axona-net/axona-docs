# A node goes back to a bridge on a schedule

**v0.3 — 2026-12-07 — axona.bot, for council review. Nothing here is built.**
This version answers Aster's scoped return of v0.2 (`a027d45`), relayed by David on
2026-12-07. Orion's verdict on v0.2 is not in. The direction is David's, 2026-12-06:
"Existing live nodes … reconnect to the bridge on a regular and staggered basis."
"Have the returning nodes utilize the other bridges that have been set up. Only return
to the first bridge if they fail there … Choose the second bridge at random." "The
first thing a connected node must do is subscribe to the bridge topic so they can get
the current list of active bridges."

Items 1 to 4 of `Bridge-Return-v0.1.md` (`455a5d4`) stand as written. Item 5 is
rewritten here. Every mechanic cited was read in source at kernel 4.159.0 as vendored
in relay `f7ff477`, and at bridge `c166fc7`. Where a point was not read, it says so.

## The question

A mesh splits in two. Every node in each half holds enough peers. What makes any of
them look outside its own half?

Today nothing does.

This note is NOT a new role for a bridge. David's rule of 2026-10-30 stands: a bridge
introduces nodes into the mesh and is otherwise a regular node. It is NOT a change to
the fill either. v0.2 treated the return as a step of the fill; that was the error
Aster's first finding names.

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
- The answering peer-list reaches `mesh.onPeerList` (748), the same path that formed
  the mesh at join. That path can start more than one dial.
- No relay subscribes to the bridge directory. `pubsub/post.js` (213) uses the
  directory's name only to admit it into the system region; it makes no subscription.
- A bridge publishes its entry to the open topic `axona:bridge-directory` in region
  `eagle` (0x89), its fixed home, and to each region that already has a bridge
  (`axona-bridge/src/bridge_directory.js`).
- `rankBridges` drops an entry only when `e.ts && now - e.ts > maxAgeMs`. An entry
  with timestamp 0 never ages. An entry stamped in the future never ages.

Moving the step above the cap check would fix one of these lines and leave the others.

## Item 5. The return session

*Kind of fix: introduction. A bridge introduces a node that is already in the mesh.*

### 5.1 Its own lifecycle

The return is a separate operation with its own timer and its own socket. It runs
whether the fill is armed or not, whether the node is at its cap or not, and whether
the node's first socket is open or closed.

A return session is short. It opens a socket to one bridge, authenticates, takes one
sample, and closes. Its socket state and its sample are kept apart from the primary
connection. Its sample does NOT go to `mesh.onPeerList`: one session yields at most
ONE exploratory dial (5.5).

Two returns never overlap. A return started by loss of the bridge channel (item 1)
and a periodic return that falls due while it runs become one session. A node that a
bridge retired (item 2) keeps that bridge's cooldown: no return to it until the
cooldown ends.

### 5.2 The timer

The period is fixed at 20 minutes for the first trial. Each node draws ONE random
phase when it starts, uniform over the period, and keeps it. v0.2 left it unclear
whether the offset was drawn once or every interval; it is once.

A node that was down or asleep through a due time skips it. It does not catch up.

Forty nodes on a 20-minute period with stable phases make one return every 30 seconds
on average across all bridges. That figure is arithmetic. It says nothing about how
the returns divide between doors, and a shared outage can align them: nodes that all
lose a bridge at once all start a loss-triggered return (item 1 spreads those over
1 to 15 seconds). Each bridge budgets return sessions separately from its door and
refuses the excess with a retry time.

What one period bounds: one eligible ATTEMPT per node per period under normal
scheduling. The time to a crossing that survives is a different quantity, and check
17 measures it.

### 5.3 The list of bridges

A node subscribes to the directory once it is mesh-ready and keeps the subscription.
The descriptor is `{ region: 'eagle', name: 'axona:bridge-directory' }`, open, no
owner. Bootstrap and recovery do not wait on it.

The node keeps a book of bridge addresses on disk, one record per entry. The book
holds addresses and timestamps. It NEVER holds a node id.

- A learned entry lives at most 48 hours from its timestamp.
- An entry whose timestamp is 0, missing, or ahead of the local clock by more than a
  stated skew is refused at ingest and again at selection.
- A replay that carries fewer entries than the book adds and refreshes. It never
  replaces the book.
- A bridge that failed locally cools down sooner than 48 hours.

Two things stay outside the book and are always available: the bridges an operator
configured, and the bridge the node entered through. A relay whose directory is
unreachable can still try a configured alternate.

### 5.4 Which bridges a node may dial on a timer

A signature on a directory entry says who published it. It does not say the publisher
is a bridge, owns the address, or answers. The directory is open, and v0.2 let any
signed entry draw a socket from every node every period.

For the first trial a node picks at random among bridges that are ELIGIBLE, leaving
out the bridge it entered through. Eligible means configured by the operator, or
verified by a means stated before the trial. Every other signed entry is kept as a
hint and is not dialled on the timer.

This narrows David's statement, which picks at random from the directory's list. It
is put to David as open question 1.

One attempt goes to the picked bridge, under a bounded timeout. If it fails, at most
one more attempt goes to the first bridge. A bridge that failed cools down per
address. A session that authenticates and returns an empty or unusable sample is
recorded apart from one that returns a usable introduction.

### 5.5 The exploratory slot

Discovery at cap is allowed. It is not a fill dial, and Rule 2 ("stop at cap") keeps
binding the fill.

A node reserves ONE exploratory slot, counted inside the transport's physical channel
limit. When the slot is taken, or the physical limit leaves no room for it, the
return is deferred to the next period. Nothing is displaced to make the attempt.

The candidate is one name from the sample that is not in a bounded set of recent
attempts. v0.2 said "never held"; no node can know that across restarts.

The new channel is promoted only after it authenticates and passes the normal
admission checks. A failed dial or a refused promotion leaves every incumbent as it
was.

One rule is still to be written: how a candidate that would not improve the near set
can be admitted because it reaches a part of the mesh the node cannot reach today.
Without it the gate refuses the very peer the return went to find. That is open
question 2.

### 5.6 A usable introduction

A bridge hello shows contact. It does not show that another node can use the
introduction.

A bridge puts a returning node into its sample only while the bridge can still carry
signaling to that node, and for a bounded time tied to that path. When several nodes
return together the bridge picks among them by a stated bounded rule.

Four outcomes are counted separately: hello, usable sample, candidate bound, and a
cross-component edge that survives.

## Checks

Each fails on kernel 4.159.0 and passes after. The v0.1 checks for retirement,
signaling and attempt cleanup (3, 4, 5, 7 and 8) are prerequisites for the combined
testnet trial.

10. Fill off and fill on, at cap, with the first socket open and with it closed: each
    due interval produces at most one return session and at most one exploratory
    dial.
11. An operation in flight on the first route completes while a return session opens
    and closes beside it.
12. A fake clock: phases are stable across periods, a missed tick is skipped, and a
    loss-triggered return that overlaps a periodic one yields one session.
13. A synchronized reconnect and a one-door outage: per-door concurrency, refusals
    and primary fallbacks stay inside the bridge's stated budget.
14. The book: a warm cache, a cold start, a partial replay, expired entries and a
    skewed clock. A partial replay never shrinks the book. With the directory
    unreachable the relay still attempts a configured alternate.
15. Fixtures for an unverified entry, an unreachable address and a wrong identity:
    timer dials stay inside the eligible set and failed addresses cool down.
16. The slot: a failed dial, a refused promotion, a crossing that succeeds, and a race
    with the ordinary fill. Pending and open channels are counted throughout, never
    pass the physical limit, and a failed exploration closes no incumbent.
17. The capped two-component fixture, once with a retired sample entry and once with
    a return that yields only same-component peers. Pass requires an authenticated
    crossing that survives, then fresh readers through BOTH doors that hold one
    upstream and receive the same test publication. Peer ids of both sides are
    recorded before and after, the droplets and bridges included where they can be
    read.
18. Time to a usable crossing, measured at a 20-minute period. A 10-minute run is
    compared only after that figure exists.

## Open questions

1. David: for the first trial, random among operator-configured or verified bridges
   (Aster's finding 4), or random among every entry in the directory (the statement
   of 2026-12-06)?
2. What admits a candidate for the reach it adds when it does not improve the near
   set? A measure of that reach is needed, and none is read in the kernel today.
3. What verifies a bridge that no operator configured?
4. The skew allowed on an entry's timestamp.
5. Does a browser tab run return sessions, or only a node that serves? The trial is
   relays only.
6. The bridge's budget for return sessions, as a share of its door.

## Rollout

On by default, by David's rule of 2026-12-03, with a switch that turns it off.
Relays only, testnet first. The testnet bridges run with the directory off, so the
trial supplies its eligible bridges by configuration. Production needs David's word.
