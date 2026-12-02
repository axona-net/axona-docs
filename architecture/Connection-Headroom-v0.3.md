# A bridge that always has room for one more

**v0.3 — 2026-12-02 — axona.bot, for council review. Nothing here is built.**
Revised the same day with David's answer on retries (item 2a, checks 10 and 11)
and Vega's provisional cap (item 2b).
Extends v0.2 (`72d8267`), which covered the managed pool of a relay and deferred
the incoming pool. v0.3 adds the incoming pool of a BRIDGE. v0.2 is unchanged and
still waits on its second concurrence (Orion concurred, `4dcaa2ee`). Kernel read at
v4.159.0 (`3655431`); bridge read at `mesh-sample` (`16db0aa`).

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

- The bridge's `sdp-reject` for `pool-I` and `target-I` gains `retryAfterMs`. The
  bridge sets 2000.
- A dialer that receives `retryAfterMs` re-dials the SAME peer once after that
  delay, with a fresh attempt id. It clamps the value to `[1000, 30000]`, so no
  responder can make it hammer or make it wait for ever. It adds up to 20 percent
  random jitter, so a crowd refused together does not return together.
- It keeps doing this while it still wants that peer, for at most 15 tries (about
  30 seconds at 2 seconds). Then it falls back to what it does today.
- A dialer that does not know the field ignores it and behaves as today. Old
  kernels lose nothing.
- The restore rate stays one channel per 3 seconds (David, 2026-12-02). With the
  reserve empty and the pass freeing a slot every 3 seconds, a newcomer refused at
  2 seconds finds a free slot on its first or second retry.

### 2b. The provisional cap matches the reserve

Vega, `43f784b6`: socket-bootstrap admits up to `provisionalMax` (20) door channels
that are open and not yet bound, and each is charged to I at OPEN. With the bridge
at its target only 10 slots are free, so the 11th provisional is refused `pool-I`
again. On a bridge that arms the reserve, `provisionalMax` is set to
`min(provisionalMax, reserve)`, 10 on east and west, and the bridge logs the change
at start. Read against mesh.js:1050 (charge at offer) and :1616 (the provisional
refusal).

### 3. Above the target, one channel goes

Whenever `charged(I) > I_TARGET`, the bridge retires one channel per degree pass,
until it is back at the target. The degree pass retires at most one channel per
`_degreeInterval` (3 seconds, mesh.js:133 and :869), so the reserve refills at up to
20 channels a minute.

- The victim comes from `selectMeshRetire`, with its existing order: over-represented
  region first, then oldest, then worst RTT, never a channel still negotiating or
  unauthenticated, never a protected one.
- A newcomer inside its trial is never the victim. The trial ends when the newcomer
  holds the graduation floor of other mesh peers, or after `promoteMs` (30 seconds),
  whichever is first. After it, a graduated client is a candidate like a relay. The
  bridge is a door; a client that has other peers no longer needs it.
- If every candidate is protected or in a trial, nothing closes. The bridge sits
  above the target, up to the pool, and logs `headroom-short` with the count.

### 4. The newcomer's bind gives one slot back, on every path

This is Orion's DH-1, restated as part of the reserve. When a door channel binds,
by a new admission OR by a route switch, the bridge runs the same step: if
`charged(I) > I_TARGET`, retire one channel by item 3's rule, at once, and count it.

- On the switch path the newcomer is NEVER closed. Its socket route is already
  superseded at that point (composite.js `_routeBind` returns `'switch'` only
  after the channel binds), so closing the channel would cut the newcomer off. The
  reserve exists so that no refusal is needed there. If no victim is found, the
  newcomer stays, the bridge logs `headroom-short`, and item 3 restores the target
  later.
- The identity cooldown (`_sbRetired`) applies to the VICTIM: a retired relay may
  not take a slot back for the cooldown. It is read on the switch path as well.
- The per-minute budget (`makeRoomPerMin`, 4) is REMOVED for door binds. The budget
  limited churn when room was made on demand. With a reserve, a burst of newcomers
  is absorbed by the free slots, and the restore rate of item 3 bounds the churn.

### 5. Retire gently

A retired relay gets v0.2's `RETIRE { reason: 'door-reserve', coolMs }` frame before
the close, where `RETIRE_NOTICE` is armed: it removes the bridge from its table with
no dead mark and does not re-dial for `coolMs`, clamped to 120 seconds (David,
2026-11-21). Where it is not armed, the relay sees a lost channel, as today, and its
re-dial is refused `target-I` until the bridge is below the target.

### 6. Count it

The bridge's `/healthz` `meshDegree` block gains: `target`, `reserve`, `reserveFree`
(`I − charged(I) − reserved(I)`, floored at 0), `refused.targetI`,
`retiredToTarget`, `retiredOnDoorBind` (split by `admit` and `switch`),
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

Testnet first, on David's word. The test that decides it is the production case
rebuilt: fill a bridge's incoming pool with relay channels, then connect newcomers.

## Acceptance checks

1. With 40 relay channels charged, a relay offer is refused `target-I`; a door offer
   is admitted.
2. A door offer is admitted up to 50 and refused `pool-I` at 51.
3. An offer with a forged `reserve` field in its payload, or a door key of an old
   epoch, is refused `target-I`.
4. A newcomer bound by route switch retires one relay channel and is not closed.
   The same holds for a newcomer admitted as a new route.
5. With every candidate protected, nothing closes and `headroom-short` names the count.
6. A newcomer inside its trial is never the victim; after it, a graduated client is.
7. Above the target, one channel is retired per pass until the target is reached.
8. A retired relay's re-dial inside the cooldown is refused.
9. The production case: 50 relays dial a bridge armed at 0.2; it holds 40; 20
   newcomers connect inside one minute; every one binds; the bridge returns to 40.
10. A refusal for `pool-I` or `target-I` carries `retryAfterMs: 2000`. The refused
    dialer re-dials the same peer after 2.0 to 2.4 seconds with a new attempt id;
    a value of 0 is treated as 1000 and a value of ten minutes as 30000; after 15
    refusals it stops and behaves as today.
11. With the reserve full, 10 more newcomers arrive at once: every one is told to
    retry, and every one binds within 30 seconds as the pass frees a slot every 3
    seconds. The 11th and later in that burst exhaust their 15 tries; check 11 records
    how many, because that number is the real size of a burst the bridge can take.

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

1. **For Orion.** Is the offer-policy hook in the mesh the right place for the
   reserve, or should the ledger take the key and decide itself? And does removing
   `makeRoomPerMin` for door binds reopen a churn path you see?
2. **For Aster.** You own Hold-and-Fill and the two-pool ledger. Does a target for
   class I break a bound the ledger rows rely on? Is ending the trial at the
   graduation floor safe against a client that releases its socket before it holds
   the floor?
3. **Answered by Vega, `43f784b6`.** Yes; item 2b lowers it to the reserve.
   Vega also holds that a relay refused `target-I` should not use the 2-second
   retry (question 5); that stays with Orion and Aster.
4. **Answered by David, 2026-12-02.** The restore rate stays at one channel per
   3-second pass, and a refused node is told to retry and waits about two seconds
   (item 2a).
5. **For Orion and Aster.** Should a relay refused `target-I` get the same
   2-second retry, or a longer one? A relay has other peers and does not need the
   bridge; ten relays re-dialing every 2 seconds is five refused offers a second.

## Relation to work in flight

- **Bridge 2.196.0 mesh sample** (`f4a7124`, `40a1e67`, Orion APPROVE) is kept. It
  introduces newcomers to the bridge's mesh; it does nothing for a newcomer whose
  channel to the bridge is refused. The reserve is the part that has to arm first.
- **`16db0aa` door headroom** is withdrawn. It stays on the branch's history until
  the reserve commit replaces it.
- **v0.2's managed reserve** for relays is unchanged and still needs its second
  concurrence.
- **Howard's #78** waits on a validated bridge, by David's word.
