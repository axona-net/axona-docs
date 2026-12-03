# A bridge that always has room for one more

**v0.6 — 2026-12-02 — axona.bot, for council review. Nothing here is built.**
Replaces v0.5 (`0b89263d`), which Aster returned in scope (`30837d12`): the
confirmed-capacity and inbound-retry directions cleared, the remaining-path rule and
the common retirement step to be made explicit. Revised the same day with Orion's
three arming guardrails (`f0ad3422`, BN-1 to BN-3), given with his CONCUR on v0.5
and his clearance of CH3-1 to CH3-5. Orion CONCUR on v0.6 (`a20b9e5b`). Aster
CONCUR on v0.6 for a default-off build (`45f3ba3d`), with one accounting correction
now in item 3a step 2 and the arming prerequisites now in Rollout. v0.5 replaced v0.4 (`0a4d7d47`),
which Aster returned (`09592356`, three points). v0.4 replaced v0.3 (`a022c57f`), which Orion returned (`00af0f82`, CH3-1 to
CH3-5); Orion's clearance of those five on v0.4 is still asked. Every mechanic cited
was read in source before writing.
Extends v0.2 (`72d8267`), which covered the managed pool of a relay and deferred
the incoming pool. v0.3 adds the incoming pool of a BRIDGE. v0.2 is unchanged and
still waits on its second concurrence (Orion concurred, `4dcaa2ee`). Kernel read at
v4.159.0 (`3655431`); bridge read at `mesh-sample` (`16db0aa`).

## What changed from v0.5

- **One retirement step for every caller** (Aster `30837d12`, points 1 and 2). v0.5
  shared only a clock between `_enforceDegree` and the restore pass. A clock spaces
  calls; it does not know that a close the degree path started is still pending,
  and the degree path has its own `selectMeshRetire` call with no path protection.
  v0.6 puts both callers through ONE step, item 3a, which owns eligibility, the
  pending set and the clock.
- **The path report is defined exactly** (point 2). Three distinct peers, each
  authenticated, open and fresh, none of them a bridge, the channel being judged
  excluded. Counted by the client, because `boundPeers()` returns binding keys only
  and says nothing about readiness or freshness (webrtc.js:307). Scoped to the
  channel incarnation it arrived on, with a local age. A hint for retirement only.
- **The door retry is one timer per attempt** (point 3), tied to the matching
  rejection and cancelled on socket generation change or bind. With the dial guard
  disabled, the passive hint is ignored.
- **The burst checks are measurements,** under stated close and handshake
  latencies. One retire per 3 seconds is a ceiling on churn, not a promise of ten
  binds in 30 seconds.

## What changed from v0.4

- **The restore counts closes that have not finished** (Aster, point 1). A retired
  channel stays CLOSING, and CHARGED, until the transport confirms it GONE
  (channel_ledger.js:31–35). Three seconds passing proves nothing was freed. v0.4
  would pick a second victim against the same unconfirmed slot.
- **A client whose only path is the bridge is never retired** (Aster, point 2). A
  client can release its socket with 4200 while the bridge channel is its only
  bound peer (index.js:396, `bridgeChannelBound`). Thirty seconds says nothing
  about another path; a probe through B1 held only the bridge for 240 seconds.
  v0.5 asks the client to say how many other peers it holds.
- **Every capacity refusal of a door attempt says when to retry** (Aster, point 3).
  The ledger refuses an inbound offer `inbound` when four negotiations are already
  in flight (`cInbound`, channel_ledger.js:219), and `phys` at the physical bound,
  before the pool is reached. On a bridge just restarted that is the refusal a
  crowd meets first.

## What changed from v0.3

- **One restore pass, on a timer** (CH3-2). `_enforceDegree` has one caller,
  `dc.onopen` (mesh.js:1653). With the pool full no channel opens, so nothing ever
  called it again and the bridge would have stayed full. v0.3 also retired one
  channel AT ONCE on every door bind: forty newcomers in five seconds would have
  retired all forty relays. Now a door bind only STARTS the pass, and the pass
  retires at most one channel per 3 seconds, on its own timer, while the bridge is
  above the target.
- **The trial ends by time on the bridge** (CH3-3). After its 4200 the client sends
  no more pings, so the bridge cannot see it reach the graduation floor. The trial
  is `boundAt + promoteMs`.
- **The retry is split by kind of peer** (CH3-3). A newcomer dials the bridge by its
  reserved id `c-self-<epoch>`, which is not a node id, and its failure never
  reaches the kernel's dial guard (`negotiation-failed-anonymous`, webrtc.js:533).
  The mesh retries that one itself. A dial to a node id is the kernel's; there the
  retry is a not-before time in the dial guard, never a second timer.
- **`target-I` gets a long retry, `pool-I` a short one** (CH3-4, Vega `43f784b6`).
  At the target the pass has stopped, so a 2-second retry would be refused 15 times.
- **Item 2b is withdrawn** (CH3-5). The provisional cap closes a channel after it
  opens, with no reject frame and no retry (mesh.js:1617–1621). Lowered to 10, it
  would silently drop the 11th to 20th newcomer into an empty, just-restarted
  bridge. `pool-I` already bounds door channels at a full bridge, and it answers
  with a retry.
- **Where the reserve lives** (CH3-1). The mesh decides `reserve: 'door'` from the
  key it received the signal on; the ledger holds the target and refuses.

## What changed from v0.2

- **The incoming pool is in, for bridges only.** David, 2026-12-02: a bridge keeps
  20 percent of its incoming slots free. A relay's incoming pool stays out of scope.
- **The production case is east on 2026-12-02,** not a relay. It is below.
- **Bridge commit `16db0aa` (door headroom) is WITHDRAWN.** It raised the incoming
  pool from 50 to 70 and kept nothing free. Relays would have filled 70 the way they
  filled 50. David: "add more connections, which will also then get filled in the
  same way." Orion's DH-2 goes with it. Orion's DH-1 becomes item 4 below.

## The question

Why did east refuse every newcomer from 18:37Z on 2026-12-02, when David had said
on 2026-11-20 that a node must always have free space for new connections?

East's tokened `/healthz` at 19:06:48Z: mesh degree cap 50, open 50; ledger pools
M 50, I 50, H 100; charged M 0, I 50; enforce on. From 18:37:06Z the bridge log holds
22 `offer-refused` rows, every one `pool-I`. `makeRoomRetires` read 0.
`doorBoundOnSwitch` read 832 of 867 sockets closed after bootstrap. Fresh readers
from 18:58Z to 19:05Z read 0 posts on #council and on #jokes. East was restarted at
19:17:51Z and 19:30:43Z on David's word.

## Why the free space was not there

Four facts, each read in source.

**1. The rule was written for the managed pool only, and it is not built.** v0.2
reserves a tenth of a relay's MANAGED table. A bridge does not run the fill, so it
dials no one; every channel it holds was dialled to it and is charged to the
INCOMING pool. v0.2 deferred that pool, so even a built v0.2 would not have kept a
slot free on east.

**2. Every inbound offer is charged at OPEN, with no reason attached.** The offer
handler reserves class I before it answers (`ledger.reserve({ cls: 'I', dir: 'in' })`,
mesh.js:1050). With `charged(I) + reserved(I) >= I` the answer is `pool-I` and the
offer is rejected. A relay's re-dial and a newcomer's first channel ask the ledger
the same question and get the same answer.

**3. The degree pass trims above the cap, and the cap equals the pool.**
`_enforceDegree` (mesh.js:866) retires only when bound channels exceed
`maxPeers + slack`, 50 + 2 on east. The incoming pool is also 50. Nothing ever
pushed the relay channels below 50, so the pool sat full.

**4. Room is made at BIND, and most newcomers never reach that code.** The bridge's
bind policy (`_bindPolicy`, bridge_axona_node.js:436) retires one channel for a
newcomer above the cap. That needs the newcomer's channel to open first, which
fact 2 refused. It also runs only when the composite admits a new route. A newcomer
whose socket bound first arrives by a route SWITCH instead, and the switch handler
(`_onRouteToDoor`, :500) marks the channel bound with no cooldown, no budget and no
retire. East counted 832 switches and 0 make-room retires.

So the bridge made room on demand, at a point the newcomer could not reach. It never
held room in advance.

## What this is NOT

It is NOT a larger pool. I stays 50. The bridge runs TEN BELOW it.

It is NOT a new victim rule. `selectMeshRetire` (mesh_degree.js:61) and its
protections are kept. This note changes WHEN it runs and WHICH offers may use the
last ten slots.

It is NOT a change to relays. A relay's incoming pool, and v0.2's managed reserve,
are untouched.

It is NOT the fix for the #council split seen since east's restarts. That split has
two roots, m1's relay and node `898e121d35ff…`, and the reserve would not have
merged them. It is recorded in ops/STATE.md as a separate open finding.

## The proposal

### 1. A target below the pool

`I_TARGET = I − reserve`, with `reserve = max(1, ceil(I × 0.20))`. On east and west,
I = 50: target 40, reserve 10. David, 2026-12-02: 20 percent.

The ten slots above the target are the DOOR RESERVE. Only a newcomer's first
channel to the bridge may open in them, and nothing stays in them for long.

### 2. Which offers may use the reserve

The bridge can tell the two kinds of offer apart before it answers. A newcomer's
offer arrives through the door and is keyed `d<doorEpoch>:<connId>`; a relay's offer
arrives by mesh signalling and is keyed by its node id. The bridge already reads that
key form (`parseDoorKey`, `isOwnDoorKey`).

- An inbound offer is refused at `I_TARGET` with the reason `target-I`, unless it
  carries `reserve: 'door'`.
- Where (Orion, CH3-1): the MESH decides. Its offer handler (mesh.js:1050) asks an
  offer policy the bridge installs, beside `setAttemptPolicy` and `setDegreePolicy`,
  using only the local key `from`. A door key exists only because
  `deliverDoorSignal` minted it; nothing in the payload is read. The mesh passes a
  typed `{ reserve: 'door' }` to `ledger.reserve()`. The LEDGER holds `iTarget` on
  its pool profile and refuses `target-I` at it unless that reserve is present, and
  `pool-I` at `I` always. The ledger stays free of transport keys.
- `reserve: 'door'` is set by the kernel from a policy the BRIDGE installs, and only
  for a door key of the current epoch. A remote caller cannot set it. Same rule as
  v0.2's trial flag (Orion, CH-1).
- A door offer is admitted up to `I` and no further. `pool-I` still refuses at the
  pool, so the reserve is a bound, not a hole.

Without the flag a relay's re-dial would take a reserve slot, and the reserve would
be gone in a minute. That is what happened on 2026-12-02.

### 2a. A refusal says when to try again

David, 2026-12-02: a node refused for capacity is told to try again later, not
simply failed, and it waits about two seconds before it does.

Today a capacity refusal is an `sdp-reject` frame (`_sendReject`, mesh.js:1202)
with a `reason` and nothing else. The dialer ends that attempt (`offer-rejected`,
mesh.js:1098) and the kernel counts it as a deferral, not a mark. Nothing tells it
when to come back. On 2026-12-02 a newcomer whose only peer was the bridge's
reserved id simply stayed at one peer.

- The bridge's `sdp-reject` gains `retryAfterMs`: **2000 on `pool-I`**, **30000 on
  `target-I`** (Orion CH3-4, Vega `43f784b6`). `pool-I` happens while the bridge is
  above its target and the pass frees a slot every 3 seconds, so a 2-second retry
  finds one. `target-I` happens AT the target, where the pass has stopped and no
  slot opens until a channel dies; a relay has other peers and can wait.
- A DOOR attempt refused for any capacity reason (`inbound`, `phys`, `pool-I`)
  carries 2000 (Aster, point 3). `inbound` is the cap on negotiations in flight,
  four by default; it clears in seconds as handshakes finish, so the short retry
  fits it. The hard limits are unchanged: the retry asks again, it never admits.
  A non-door offer refused `inbound` or `phys` carries 2000 as a passive
  not-before time, like any other peer's.
- Any dialer clamps the value to `[1000, 30000]`, so no responder can make it
  hammer or make it wait for ever.
- **A newcomer's dial to the bridge's reserved id** (`c-self-<epoch>`, not a node
  id) is retried by the MESH itself (Orion CH3-3): one re-dial after the delay with
  a fresh attempt id, plus up to 20 percent random jitter, at most 15 tries (about
  30 seconds at 2 seconds), only while the bootstrap socket is open and no channel
  to the bridge is held. It is cancelled on stop and on graduation. Then it falls
  back to what it does today.
- The door retry is ONE timer per live bootstrap attempt (Aster `30837d12`, point
  3): armed only by an `sdp-reject` whose attempt id matches the current attempt on
  `c-self-<epoch>`, replaced by the next matching rejection, and cancelled on a
  socket generation change (a new door epoch or a reconnect) or on a successful
  bind. A rejection for an attempt that is no longer current arms nothing.
- **A dial to a node id** belongs to the kernel's dial guard (`attemptGuard`,
  AxonaPeer.js:861). The mesh starts no timer. `retryAfterMs` reaches the kernel
  through `lastRejectFor` (mesh.js:1097, AxonaPeer.js:859) and becomes a not-before
  time for that peer; the fill and the introductions skip it until then. A kernel
  built with the dial guard disabled (`attemptGuard: null`, AxonaPeer.js:470)
  ignores the hint: no other owner records it, and no timer is started.
- A dialer that does not know the field ignores it and behaves as today. Old
  kernels lose nothing.
- The restore rate stays one channel per 3 seconds (David, 2026-12-02).

### 2b. The provisional cap is NOT lowered

v0.3 lowered `provisionalMax` to the reserve, 10 (Vega `43f784b6`). Withdrawn
(Orion CH3-5, read at mesh.js:1617–1621): that cap runs after the channel OPENS and
retires it with no reject frame and so no retry. On a bridge just restarted, with
every slot empty, the 11th to 20th newcomer of the reconnecting crowd would finish
its handshake and be dropped silently, stranded at one peer. At a full bridge
`pool-I` already bounds door channels to the free slots, at the offer, and answers
with `retryAfterMs`. `provisionalMax` stays 20; `cInbound` (4, channel_ledger.js:63)
still bounds inbound negotiations in flight.

### 3. Above the target, one channel goes

Whenever `charged(I) > I_TARGET`, ONE restore pass retires one channel at most every
`_degreeInterval` (3 seconds, mesh.js:133 and :869), until the bridge is back at the
target. The reserve refills at up to 20 channels a minute, and never faster.

The pass runs on its own timer (Orion CH3-2). Today `_enforceDegree` has one
caller, `dc.onopen` (mesh.js:1653); a full bridge opens nothing, so it would never
run again. The restore timer is started by a door bind, by `dc.onopen`, or by any
charge that takes the bridge above the target. It stops itself at the target and
is cleared on `stop()`. There is no second retire path: item 4 starts this pass and
does not retire on its own.

- **Every retirement goes through item 3a.** The bullets below say what that step
  does; neither the restore pass nor `_enforceDegree` chooses or closes a channel
  on its own.
- **Against confirmed capacity** (Aster, point 1). The pass keeps a set of
  PENDING retirements, keyed by channel token, from the moment it closes a victim
  until the ledger records that channel GONE. A pass retires a new victim only when
  `charged(I) + reserved(I) − pending > I_TARGET`, counting unconsumed reservations
  as Aster asked; the physical, inbound and class caps are applied as they are today. So a close that takes three ticks to confirm
  is counted once, and no second victim is chosen for the same slot. Admission
  is unchanged: `pool-I` still reads the full charge, CLOSING included. A close
  that stays unconfirmed past the ledger's `closeEscalateMs` is escalated as the
  ledger already does, and stays pending until GONE. On `stop()` or a generation
  change the timer is cleared and the pending set is dropped with it; a restarted
  pass rebuilds it from the ledger's CLOSING records of class I.
- **One step for the pool** (item 3a). The pending set holds closes started by
  EITHER caller in this run, and those inherited on a generation change. Only
  class-I channels are restore victims.
- The victim comes from `selectMeshRetire`, with its existing order: over-represented
  region first, then oldest, then worst RTT, never a channel still negotiating or
  unauthenticated, never a protected one.
- A newcomer inside its trial, `boundAt + promoteMs` (30 seconds), is never the
  victim (Orion CH3-3).
- **After the trial, a client is a candidate only if it has said it has another
  path** (Aster, point 2). After its 4200 the client sends nothing on the socket
  (index.js:396–413), but its CHANNEL to the bridge still carries the mesh
  heartbeat, a ping and pong per channel (mesh.js:1703–1716). The client kernel adds
  one integer to every ping and pong it sends: `paths`, the number of bound mesh
  peers it holds OTHER than the peer on that channel. The bridge keeps the latest
  value per channel. A door client is a victim candidate only when its last
  `paths`, received inside the freshness window of item 3a, is at least the
  graduation floor (3). A client that never reports, an old kernel, is never a candidate. A
  relay is not a door client and is judged as today.
- So a client that is bridge-only after its trial stays. If clients like that fill
  the reserve, the pass finds no victim among them, retires relays only, and when
  none is eligible it logs `headroom-short` naming how many door clients are held
  for want of another path. The ledger cap and the duty protections are untouched.
- If every candidate is protected or in a trial, nothing closes. The bridge sits
  above the target, up to the pool, and logs `headroom-short` with the count.

### 3a. The common retirement step

On a bridge that arms the reserve, one function, `retireOne(caller)`, is the only
way a class-I channel is retired for capacity. `_enforceDegree` and the restore pass
both call it; neither calls `selectMeshRetire` or closes a channel itself.

It does, in order:

1. **Clock.** If less than `_degreeInterval` (3 seconds) has passed since the last
   retire by any caller, return.
2. **Need.** For the restore caller: if `charged(I) + reserved(I) − pending ≤
   I_TARGET`, return. The ledger keeps a closing channel CHARGED until GONE, so
   pending is subtracted from a population that contains it. For the degree caller
   the need is its own cap test UNCHANGED, with no pending subtracted: `_retire`
   deletes the `_peers` entry at once (mesh.js:2099) while the ledger still holds the
   channel CLOSING, so the open count it reads already excludes those closes, and
   subtracting them again would suppress a retire that is needed (Aster `45f3ba3d`).
   Pending is subtracted only from a count that includes the pending token. The
   victim rules and the clock stay shared. The chosen channel's incarnation is
   registered in `pending` before any callback can release it, and the kernel's
   existing native close deferral is kept.
3. **Eligibility.** Candidates are class-I channels that are OPEN, authenticated,
   not CLOSING, not pending, not in cooldown, not protected by duty or service, not
   inside a trial (`boundAt + promoteMs`), and, for a door client, PATH-ELIGIBLE
   (below). Relays are judged as today.
4. **Choice.** `selectMeshRetire` over those candidates, unchanged order.
5. **Close and record.** Close the victim, add its channel token to `pending`, set
   the clock, count it by caller. The token leaves `pending` once, when the ledger
   records that channel GONE.
6. **Shortfall.** If need remains and no candidate is eligible, log
   `headroom-short` with separate counts: door clients held as `legacy` (never
   reported), `bridgeOnly` (reported fewer than three), `stale` (report expired or
   from an older channel), and protected relays.

**Path-eligible.** The client kernel adds `paths` to every mesh ping and pong it
sends. `paths` counts DISTINCT peers that are, at send time, authenticated (bound),
with an OPEN channel, whose last frame arrived within the heartbeat stale bound,
and that are not bridges (not in the 0xFF region), excluding the peer on the channel
the frame travels on. The client counts this itself because `boundPeers()` returns
binding keys only (webrtc.js:307) and checks neither readiness nor freshness.

The bridge records the value with the channel's incarnation (`inc`) and the local
time it arrived. A door client is path-eligible only while its latest report:

- arrived on the CURRENT incarnation of that channel; a report delivered late from a
  replaced channel is discarded;
- is younger than the freshness window by the bridge's own clock. The window is
  `2 × hb.pingIntervalMs + 2 × hb.tickMs`, 6 seconds at the defaults (mesh.js:111–118),
  read from the heartbeat configuration so scaled tests scale with it. A bare
  4 seconds would flicker: pings go out on a 1-second tick, 2 to 3 seconds apart, and
  a pinger takeover waits 5 seconds (Orion BN-3);
- is a valid integer of at least 3.

Replacement, expiry, a zero, a missing or an invalid value each clear eligibility at
once.

**Only door keys are judged by `paths`** (Orion BN-1). The bridge cannot tell a
relay from a client on the wire; both run the same mesh. It can tell how the channel
arrived. A channel keyed `d<epoch>:<connId>` came through the door and is judged by
`paths`. A channel keyed by a 66-hex node id came by mesh signalling and is judged as
today, without `paths`.

**Why three** (Orion `f0ad3422`, read at transport/web/index.js:172 and :966–989).
After its socket is released, a client's graduation watch checks every 5 seconds
whether `meshBoundCount() < graduationMeshFloor` (3) and the bridge channel is gone.
If the bridge retired a client holding one or two other peers, that check fires
within 5 seconds, the client re-opens the door socket and takes a reserve slot
again. At three, the retired client stays off the door. The report is a hint for this one decision. It gives no topology, root,
custody or routing credit anywhere else.

Three, not one (Aster, Vega `28ce9c67`): with one other path, removing the bridge
leaves the client on a single connection. Three is the graduation floor a served
node already holds.

### 4. The newcomer's bind gives one slot back, on every path

This is Orion's DH-1, restated as part of the reserve. When a door channel binds,
by a new admission OR by a route switch, the bridge STARTS item 3's restore pass if
`charged(I) > I_TARGET`, and counts the bind. It does not retire at once (Orion
CH3-2). Forty newcomers binding inside five seconds take the ten free slots and
the pass retires at most one channel per 3 seconds behind them, so no burst can
flush the relays.

- On the switch path the newcomer is NEVER closed. Its socket route is already
  superseded at that point (composite.js `_routeBind` returns `'switch'` only
  after the channel binds), so closing the channel would cut the newcomer off. The
  reserve exists so that no refusal is needed there. If no victim is found, the
  newcomer stays, the bridge logs `headroom-short`, and item 3 restores the target
  later.
- The identity cooldown (`_sbRetired`) applies to the VICTIM: a retired relay may
  not take a slot back for the cooldown. It is read on the switch path as well.
- The per-minute budget (`makeRoomPerMin`, 4) is REMOVED for door binds. The
  restore pass of item 3, one channel per 3 seconds, is the bound on churn.

### 5. Retire gently

A retired relay gets v0.2's `RETIRE { reason: 'door-reserve', coolMs }` frame before
the close, where `RETIRE_NOTICE` is armed: it removes the bridge from its table with
no dead mark and does not re-dial for `coolMs`, clamped to 120 seconds (David,
2026-11-21). Where it is not armed, the relay sees a lost channel, as today, and its
re-dial is refused `target-I` until the bridge is below the target.

### 6. Count it

The bridge's `/healthz` `meshDegree` block gains: `target`, `reserve`, `reserveFree`
(`I − charged(I) − reserved(I)`, floored at 0), `refused.targetI`,
`retiredToTarget`, `doorBinds` (split by `admit` and `switch`), `restoreTimerOn`,
`pendingRetires`, `doorClientsBridgeOnly`, `refused.inbound`, `refused.phys`,
`headroomShort`, and the age of the oldest channel above the target. Free space is
computed from the ledger's charge, so a reservation that is never consumed shows.

## What it costs

- **Ten fewer relay channels at rest,** 40 where east held up to 50. The bridge's
  mesh sample draws from these channels (bridge 2.196.0, R = 8), so 40 is five times
  what a newcomer is offered.
- **More relay churn.** Each newcomer that binds retires one relay channel. East saw
  867 bootstraps between its 2.195.0 start and 19:06:48Z; at that rate it is one
  relay channel per bootstrap, refilled by relay dials when the bridge drops below
  the target.
- **A kernel change.** The ledger gains a per-class target and a reason a caller
  cannot forge; the mesh gains an offer-policy hook. Old bridges are unaffected: the
  policy is installed only by a bridge that arms it.

## Rollout

One switch on the bridge, default off: `BRIDGE_DOOR_RESERVE=0.2`. It needs a kernel
that has the offer-policy hook, and the bridge refuses to arm against an older pin,
as it does for socket-bootstrap (`assertKernelSurfaces`).

Build and arming are separate decisions (Aster `45f3ba3d`). The build ships with
the reserve OFF. Before any armed trial: the startup gate is tested with the mesh
sample absent; the ledger is shown present and enforced on that bridge (the B1 run
on `f4a7124` reported no pool profile); a newcomer is shown to bind usable sampled
peers after its socket closes (in that B1 run both sampled dials timed out and the
client held only B1 at 240 seconds); and protected legacy and bridge-only clients and
usable relay coverage are measured under a mixed-version restart.

Two arming rules (Orion BN-1, BN-2):

- **The mesh sample arms with the reserve, or before it.** Without
  `BRIDGE_MESH_SAMPLE` a newcomer's peer-list carries only the bridge, so it never
  reaches three other peers, reports `paths: 0`, and is held for ever. Fifty such
  clients would fill the pool. The bridge refuses to arm `BRIDGE_DOOR_RESERVE`
  unless `BRIDGE_MESH_SAMPLE` is on, and says so at start.
- **Relays move to a kernel that sends `paths` before any of them cold-boots through
  an armed door.** A relay on 4.159.0 that cold-boots through the door binds under a
  door key, never reports, and pins its slot. A relay that re-dials an already armed
  bridge by its node id is not affected.

Testnet first, on David's word. The test that decides it is the production case
rebuilt: fill a bridge's incoming pool with relay channels, then connect newcomers.

## Acceptance checks

1. With 40 relay channels charged, a relay offer is refused `target-I`; a door offer
   is admitted.
2. A door offer is admitted up to 50 and refused `pool-I` at 51.
3. An offer with a forged `reserve` field in its payload, or a door key of an old
   epoch, is refused `target-I`.
4. A newcomer bound by route switch starts the restore pass and is not closed. The
   same holds for a newcomer admitted as a new route. Neither retires anything at
   the bind itself.
5. With every candidate protected, nothing closes and `headroom-short` names the count.
6. A newcomer is never the victim before `boundAt + promoteMs`; after it, it may be.
7. Above the target, one channel is retired per 3 seconds until the target is
   reached, with NO new channel opening: the timer alone drains it. At the target
   the timer stops. After `stop()` no timer remains.
7a. Forty door binds inside five seconds on a bridge at 40: ten bind into the
   reserve at once, and no more than two relay channels are retired in those five
   seconds.
8. A retired relay's re-dial inside the cooldown is refused.
9. The production case: 50 relays dial a bridge armed at 0.2 BY NODE ID (mesh
   signalling, 66-hex keys); it holds 40; 20 newcomers connect inside one minute;
   every one binds; the bridge returns to 40. Relays that cold-boot through the door
   instead are admitted up to 50 and drain to 40 after their trial once they report
   `paths` of 3 or more.
9a. Arming `BRIDGE_DOOR_RESERVE` without `BRIDGE_MESH_SAMPLE` is refused at start.
9b. Freshness at the default heartbeat: a client whose pings arrive 2 to 3 seconds
   apart never flickers out of eligibility; one silent for 6 seconds does.
10. A `pool-I` refusal carries `retryAfterMs: 2000`; a `target-I` refusal carries
    30000. A newcomer refused on `c-self-<epoch>` re-dials after 2.0 to 2.4 seconds
    with a new attempt id, at most 15 times, and stops when its socket closes or it
    graduates; 0 is treated as 1000 and ten minutes as 30000.
10a. A dial to a node id refused with `retryAfterMs` opens NO timer in the mesh; the
    kernel's dial guard skips that peer until the not-before time.
11. MEASURED, with close confirmation and handshake latency stated for the run
    (one retire per 3 seconds is a ceiling, not a promise). With the reserve full,
    10 more newcomers arrive at once: every one is told to
    retry, and every one binds within 30 seconds as the pass frees a slot every 3
    seconds. The 11th and later in that burst exhaust their 15 tries; check 11 records
    how many, because that number is the real size of a burst the bridge can take.
12. A bridge just restarted, every slot empty: 20 newcomers connect at once and all
    20 bind. None is dropped by the provisional cap. Those refused `inbound` at the
    offer (four in flight) carry `retryAfterMs: 2000` and bind on a retry. The
    check counts SUCCESSFUL binds, under the real reservation, close-confirmation
    and handshake limits, not offers answered, and reports the latencies it ran at.
17. A door retry timer is cancelled by a bind, by a new door epoch and by a
    reconnect; a rejection carrying an old attempt id arms no timer.
18. With `attemptGuard: null`, a `retryAfterMs` on a named-peer rejection is ignored
    and no timer exists.
13. A close started by `_enforceDegree` is held unconfirmed across three ticks of
    the restore pass: neither caller retires another channel for that slot; the
    token is confirmed GONE once and leaves `pending` once. The same with the restore
    pass as the starter and the degree path ticking.
13a. A victim's close is held unconfirmed across three ticks: the pass retires no
    second victim in that time; on GONE the pending entry clears and the next tick
    may retire again. With the close then confirmed the bridge is at the target
    with exactly the expected number retired.
14. `stop()` while a close is pending clears the timer; a new generation's pass
    rebuilds its pending set from the ledger's CLOSING records and retires no
    extra victim.
15a. The open count is still above the degree cap while a prior close stays charged
    in the ledger: the degree caller retires as needed and the restore caller does
    not count that close twice.
15. `_enforceDegree` and the restore pass in the same 3 seconds: one retire, not two.
    A door client that is not path-eligible is never chosen by the degree path
    either.
16. A client that released its socket with 4200 and holds only the bridge is still
    held after its trial: it is never chosen, and `headroom-short` names it. The
    same client reporting `paths: 3` becomes a candidate. A client reporting
    nothing, or a stale report older than two heartbeats, is held.
16a. A fresh report of 3 where one of the three peers' channels is CLOSING or stale
    on the client: the client counts 2, sends `paths: 2`, and stays protected.
16b. A `paths: 3` report delivered late from a channel incarnation already replaced:
    discarded; the client stays protected until a report on the current incarnation.
16c. `headroom-short` counts `legacy`, `bridgeOnly` and `stale` separately. In the
    mixed-version trial, record how many door clients are held and how many relay
    channels remain usable, so a fleet of old kernels cannot quietly hold the
    reserve.

## What would show this is wrong

- Ten slots are not enough for the burst after a restart. Socket-bootstrap allows
  20 provisional channels (`provisionalMax`). If newcomers arrive faster than the
  pass restores the target, the reserve empties and `pool-I` returns. The fix would
  then be the restore rate or the reserve, and the counters in item 6 will say which.
- A burst larger than the reserve plus ten arrives inside 30 seconds. At one
  freed slot per 3 seconds the bridge admits 10 reserve newcomers at once and about
  10 more in the 30 seconds of retries; the rest exhaust their tries and fall back
  to today's behaviour. After a bridge restart the burst is every client at once.
- Relays re-dial a bridge at the target so often that refused offers cost more than
  the channels they would have held.
- Retiring a relay channel for each newcomer breaks a topic path. Item 3 protects by
  duty; if a #council or #jokes reader loses its holder when the bridge retires the
  relay it reached it through, the protection is too narrow.
- The newcomer's trial ends before it holds other peers, and the bridge retires the
  newcomer's only channel. Item 3 ends the trial at the graduation floor for this
  reason; a client that never reaches the floor stays protected until `promoteMs`.

## Open questions

1. **Answered by Orion** (CH3-1, CH3-2): the hook in the mesh, the target in the
   ledger; door binds start the shared pass instead of retiring at once.
2. **Answered by Aster** (`09592356`): the target fits the ledger if charged plus
   reserved is counted and the hard I, `cInbound` and `cPhys` bounds stay; the trial
   by time is not enough on its own. Items 3 and 2a now carry points 1 to 3.
3. **Answered.** Vega `43f784b6` proposed lowering the provisional cap; Orion
   CH3-5 showed it would drop newcomers silently; item 2b keeps it at 20.
4. **Answered by David, 2026-12-02.** The restore rate stays at one channel per
   3-second pass, and a refused node is told to retry and waits about two seconds
   (item 2a).
5. **Answered** (Orion CH3-4, Vega `43f784b6`): `target-I` carries 30000, as a
   not-before time in the dial guard.
6. **Answered by Aster** (`30837d12`): three, defined as in item 3a, applied by
   every caller.
7. **Answered by Orion** (`f0ad3422`): CH3-1 to CH3-5 cleared; CONCUR on v0.5 with
   BN-1 to BN-3, now in item 3a and the rollout.

## Relation to work in flight

- **Bridge 2.196.0 mesh sample** (`f4a7124`, `40a1e67`, Orion APPROVE) is kept. It
  introduces newcomers to the bridge's mesh; it does nothing for a newcomer whose
  channel to the bridge is refused. The two arm TOGETHER, the sample first or at the
  same time (Orion BN-2); see Rollout.
- **`16db0aa` door headroom** is withdrawn. It stays on the branch's history until
  the reserve commit replaces it.
- **v0.2's managed reserve** for relays is unchanged and still needs its second
  concurrence.
- **Howard's #78** waits on a validated bridge, by David's word.
