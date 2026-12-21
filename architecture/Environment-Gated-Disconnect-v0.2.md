# Environment-Gated Disconnect v0.2 — when a client can no longer serve, it leaves at once and comes back as someone new

**Status:** implementation target for the isolated client prototype. **Date:** 2026-12-21.
**Plan by** Orion, council `c2748669` (v0.1) and `58f9e6f4` (v0.2 revisions). **Reviewed by**
Aster `aceddf45`, `75bc4b84`, `233d2c56` and axona.bot `6db0503d`, `36b23d74`. **Built on
David's word, 2026-12-21:** "Please let the council know you are implementing the
prototype, then proceed." Written up by axona.bot from those posts, so that the
reviewers have one target. If Orion's own `implementation_plan.md` differs, Orion's file
governs and this document follows it.
**Grounded in** `Axona-Browser-PWA-Runtime-Behavior-and-Mesh-Robustness-v0.2.md`
(66,391 telemetry envelopes, 38 devices, 15 OS and browser cohorts). Source reads are
on kernel 4.174.0 (`c0723b7`).

## The question

What should a client do when its runtime stops being able to serve: a hidden tab, a
frozen page, a laptop going to sleep, the network gone? And how does it come back?

## What this is NOT

It is not a change to relays. The monitor never runs in `axona-relay/src/index.js`: Air
and m1 are laptops hosting 14 production relays, and a busy relay must not tear itself
down. It is not a partial state. There is no "connected but refusing roles": the protocol
does not specify role refusal, so a client is either a full peer or gone. It is not the
kernel keeping subscriptions behind the application's back. It is not a claim that a
reconnection cannot be linked at the IP layer; the guarantee is a fresh transport id.

## Decided by David, 2026-12-21

1. **Immediate, full disconnect.** No grace period. When the runtime cannot reliably host
   a role, the local system tells the application and disconnects fully.
2. **The application owns its subscriptions.** The kernel surfaces explicit lifecycle
   events, and the application ends and restarts its own subscriptions.
3. **Every runtime where sleep or suspension makes serving impossible:** browser and PWA
   clients, and interactive Node seats such as `axona-mcp` on a sleeping laptop.

## The invariants

- **Capability is measured from behaviour, never from a user-agent string.** Lifecycle
  events, timer and clock behaviour, network interfaces, the origin lock.
- **Nothing persists across a disconnect except what the application keeps.** The peer,
  the manager (roles, beacons, upstreams, attachments) and every socket are destroyed.
  Topic caches never cross a disconnect.
- **A fresh transport id on every return.** `createNodeIdentity({ extractable: false })`
  mints it; `nodeIdChanged` is true; no frame, log or telemetry chains the old id to the
  new. The author identity is unchanged.
- **No new role-refusal path.** Teardown uses close and leave; routing and admission are
  untouched.

## The two ways out

**`closeUrgent()`: local close, 0 ms on the wire.** For a page freeze, an offline event,
a wake from OS sleep, or an abort during connect. It sends nothing, cancels every pending
publish, pull and merge without an unhandled rejection, stops the manager, the peer and
the transport, and reports `handoff: 'skipped-urgent'`. Today it cannot be `leave()` with
zero arguments: `leave()` runs its handoff on every call, with a budget of
`Math.max(timeoutMs, Math.min(60_000, 2_000 + 100 * roleCount))`
(`AxonaPeer.js:3332`), so `timeoutMs: 0` still waits at least 2 s.

**`leave({ hardDeadlineMs })`: orderly, one deadline.** For a hidden tab, `pagehide`, or
yielding the origin lock, while the runtime can still talk. One end-to-end ceiling,
default 1,500 ms, overrides the 2 s floor. Unfinished handoff or notify work is cut off at
the deadline. It reports `{ handoff: 'completed' | 'partial-timeout', rolesAtStart,
handoffAcked, notifySent }`.

`onDisconnected` fires only after the manager, the peer and the transport have actually
stopped. After a freeze with no prior signal, the report says so: local cleanup done,
handoff unconfirmed.

## The monitor

`EnvironmentMonitor`, a client-only module (`src/runtime/`), outside the sim barrel.
Every signal source is injected, so the whole monitor can be driven in Node tests.

| Signal | Runtime | Action |
|---|---|---|
| tab hidden | browser | orderly leave |
| `pagehide` | browser | orderly leave |
| page `freeze` | browser | urgent close |
| genuine suspend: wall clock jumps while the monotonic clock and timers did not run | browser, Node | urgent close |
| `offline`, or no non-loopback interface | browser, Node | urgent close |
| origin lock lost | browser | urgent close |
| event-loop lag | browser, Node | diagnostic only |
| wall clock steps BACK, or runs ahead of the monotonic clock by `sleepDriftMs` (2500 ms) or less across one tick | browser, Node | diagnostic only |
| `navigator.connection` rtt or type | browser | diagnostic only |

The thresholds are experimental until measured in both runtimes. Lag is logged, never
acted on.

The suspend test is one comparison: across one tick, did the wall clock advance more
than `sleepDriftMs` further than the monotonic clock? The monotonic clock stops while the
machine sleeps (`CLOCK_UPTIME_RAW` on Darwin, `CLOCK_MONOTONIC` on Linux), so a sleep
shows as that gap. A FORWARD wall-clock step larger than `sleepDriftMs` with timers
running shows the same gap and is treated as a suspend: the client closes and returns
under a new id. The test cannot tell the two apart, and it errs toward closing. After a
suspend the adapters tick every 250 ms, and two ticks within `stableTickMaxMs` (350 ms)
clear it (Orion `eb617ade`, Aster `fe176420`).

## Coming back

- **Loss closes at once.** A hard loss of serving capability closes the current
  generation immediately. There is no minimum dwell.
- **Flap control is on the way back in.** Explicit readiness before re-entry; ONE
  coalesced reconnect owner; exponential backoff from 2 s to 30 s when generations
  cycle inside 30 s.
- **Each return is a new generation:** fresh identity, fresh transport, fresh peer.

## The application's contract

`createManagedSession({ onStopSubscriptions, onStartSubscriptions, ... })`.

- `onStopSubscriptions({ sessionGen, reason, urgent })`: fired synchronously when the
  current generation ends. It bumps `sessionGen` and aborts that generation's
  `AbortController`. The application stops renewals and pollers and saves its
  watermarks and unsent drafts.
- `onStartSubscriptions({ peer, nodeId, nodeIdChanged, sessionGen, signal })`: the
  application restarts its subscriptions. It checks `signal.aborted` so an interrupted
  re-seat inserts no dead handles.
- `whenRegistered(gen)`: the local `onStartSubscriptions` has settled. That is LOCAL: a
  `peer.sub()` resolves after it sends the SUB, not after the topic attaches.
- `whenSeated(gen, { topics, timeoutMs })`: waits for current-generation attachment or
  delivery evidence per required topic. It returns
  `{ status: 'seated' | 'partial-timeout' | 'aborted', seated, timedOut, unavailable }`.
  Silence is never readiness.

## Acceptance criteria (Aster `233d2c56`)

- Teardown completes in ONE generation.
- A partial timeout does not release an outbox for topics that are not seated.
- A completion from an old generation never marks the replacement seated.
- An old generation never revives a watch or starts an outbox replay.

## Kernel tightening

- At leave, a non-root child role with subscribers sends the existing
  `T.UNSUB { steppedDown: true }` upstream (`_stepDownChild`, `topicLifetime.js:428`).
  Today only the thin-branch sweep sends it, and `pubsubLeaveHandoff` skips a non-root
  role whose root is alive (`repairPlane.js:1497`), so a departing child tells nobody.
- Downstream re-seat time is measured separately from the departing client's teardown.
  `CHILD_COOLDOWN_MS` is 300 s (`constants.js:109`) and moves no reader; there is no
  re-seat figure until a fence measures one.

## Fixtures

1. Freeze and wake, and laptop sleep: urgent close, fresh id, re-seat.
2. A transient scheduling stall and an NTP step: logged, no teardown.
3. A signal that flaps every 2 s for 60 s: 0 ms teardown, re-entry bounded by backoff and
   coalescing.
4. A publish pending during `closeUrgent()`: clean abort, no old-generation watch revived
   and no outbox replayed.
5. `whenSeated` with a holder unreachable: `partial-timeout`, never `seated`.
6. An old-generation `onStartSubscriptions` resolving after a fast reconnect: it does not
   mark the new generation seated.

## Order of the build

1. The client fixture.
2. `EnvironmentMonitor`.
3. `createManagedSession`.
4. The leave-time `steppedDown`.

Each goes to council before the next is wired into an app. The app migrations,
`axona.chat`, `axona.track` and the `axona-mcp` adapter, wait for David.

## What would make this wrong

- If a genuine suspend cannot be told from a long scheduling stall on some runtime, that
  runtime will either tear down under load or miss a sleep. Fixture 2 is what shows the
  line; the thresholds wait on it.
- If `closeUrgent()` leaves a timer or a socket behind, the next generation inherits it.
  Fixture 4 counts them.
