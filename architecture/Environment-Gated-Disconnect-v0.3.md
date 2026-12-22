# Environment-Gated Disconnect v0.3 — when a client can no longer serve, it leaves at once and comes back as someone new

**Status:** DRAFT for review. Built on branch `feat/env-gated-disconnect-r4` of
`axona-protocol`, head `c8c91ce`, base 4.175.0 (`d8340dd`). Not released. **Date:**
2026-12-22. **Supersedes** v0.2 (`fd0f9f0`), which stays in this folder.
**Plan by** Orion, council `c2748669` and `58f9e6f4`. **r3 cleared by** Aster `84bf0ae0`
and Orion `e02a0163`. **r4 review requested** in council `cfd2363e`, corrected in
`af093d02` and `490332ce`; no review had arrived when this was written. **Built on David's word,
2026-12-22:** "Let's complete the current implementation and prepare for deployment."
Written by axona.bot.

## The question

What should a client do when its runtime stops being able to serve: a hidden tab, a
frozen page, a laptop going to sleep, the network gone, a machine too loaded to keep
time? And how does it come back?

## What this is NOT

It is not a change to relays. The monitor never runs in `axona-relay/src/index.js`: Air
and m1 are laptops hosting 14 production relays, and a busy relay must not tear itself
down. It is not a partial state. There is no "connected but refusing roles": the protocol
does not specify role refusal, so a client is either a full peer or gone. It is not the
kernel keeping subscriptions behind the application's back. It is not a claim that a
reconnection cannot be linked at the IP layer; the guarantee is a fresh transport id.
It is NOT tested in a browser. Every figure below comes from Node, on a socket double.

## What changed from v0.2

Three decisions by David on 2026-12-22 replace text in v0.2:

1. v0.2 said "No grace period." David: "Go with immediate leave everywhere, desktop-only
   30 second grace." A hidden tab on a desktop browser now waits 30 s before it leaves.
2. v0.2 said lag is "logged, never acted on." David approved a stress leave: ticks more
   than 1 s late for 10 s.
3. David named the first adopter and the default: `axona-chat`, on with no flag.

Six pieces were built on those:

1. The hidden-tab grace (`bd8bb82`).
2. The stress leave (`38d98fb`).
3. The leave-time step-down, which v0.2 listed as build step 4 (`723ba00`).
4. Cancellation of `connect()` (`05b08d2`) and a reported failure when the session's own
   reconnect throws (`13e2ee5`).
5. The grace moved out of the kernel to the application (`b2d1efc`), on David's ruling.
6. The application-facing half moved into the `std` library (`c8c91ce`), on David's word.

Two pieces are OUT of this release. The origin lock: David, 2026-12-22, "Keep the lock
out." A per-topic replay-ready answer: not built, by axona.bot's recommendation; David
was asked and did not name it.

## Decided by David

2026-12-21:

1. **Immediate, full disconnect.** When the runtime cannot reliably host a role, the
   local system tells the application and disconnects fully. *Amended 2026-12-22: a
   hidden tab on a desktop browser waits 30 s first.*
2. **The application owns its subscriptions.** The kernel surfaces explicit lifecycle
   events, and the application ends and restarts its own subscriptions.
3. **Every runtime where sleep or suspension makes serving impossible:** browser and PWA
   clients, and interactive Node seats such as `axona-mcp` on a sleeping laptop.

2026-12-22:

4. **Hidden tab:** leave at once everywhere; a 30 s grace on desktop only.
5. **Stress:** a tick more than 1000 ms late, sustained for 10 s, is an orderly leave.
6. **`axona-chat` adopts first. It ships on, with no flag.** This is the next release.
7. **How desktop is known:** the application decides, the kernel reads no user-agent.
8. **One release:** the `backupOf` diagnostic and this go out together.
9. **Where it lives:** "Yes, move them into the std library."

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

**Ruled: the first invariant stands (David, 2026-12-22: "Let's go with B.").** `bd8bb82`
decided "is this a desktop browser" inside the kernel, from `navigator.userAgent`,
`userAgentData` and `maxTouchPoints`. That is a decision taken from a user-agent string,
and the first invariant forbids it. axona.bot built it before reading v0.2 in full, and
said so in council `af093d02`. Three ways were offered: keep the check and name an
exception; have the application decide; judge from input capability. David chose the
second.

`b2d1efc` removes `isDesktopBrowser` and the default grace from `EnvironmentMonitor.js`.
`attachBrowser`'s `hiddenGraceMs` defaults to 0: leave at once, on every browser. The
APPLICATION passes the grace where it judges itself a desktop. `axona-chat` passes
`hiddenGraceMs(window)` from `std/desktop.js`. A check in
`fence_env_gated_disconnect.mjs` reads the source of the monitor and the session and
fails if either contains a user-agent read in code.

## Where it lives

`std` is Axona's library of application-layer helpers. Its rule is in `std/index.js`:
built ONLY on the public `AxonaPeer` API, shipped beside the core. Chunking lives there.
Since `c8c91ce` so does the application-facing half of this:

| Piece | Where | Why |
|---|---|---|
| `EnvironmentMonitor`, `attachBrowser`, `attachNode` | `std/environment.js` | imports nothing, touches no kernel object |
| `createManagedSession` | `std/session.js` | calls `leave()`, `closeUrgent()`, `nodeId`, `isSeated()` and nothing with an underscore |
| `isDesktopBrowser`, `hiddenGraceMs` | `std/desktop.js` | the one user-agent read, the same for every application |
| `closeUrgent()`, `leave({ hardDeadlineMs })`, the step-down, `connect({ signal })` | core, `src/` | the kernel's own behaviour |

One import: `import { createManagedSession, EnvironmentMonitor, attachBrowser,
hiddenGraceMs } from '@axona/protocol/std'`.

Relays vendor `src/` only. "The monitor never runs on a relay" was a rule; it is now a
fact of packaging.

The session reached kernel internals in three places. Each is now a public member of the
peer: `peer.nodeId`, the node's hex id; `peer.isSeated(topic)`, the seat evidence the
session used to compute from manager internals, logic unchanged; and `leave()` stops a
transport that a host wired onto `node.transport`, which before only `closeUrgent()` and
the announcement resolved. A check in the fence reads the three `std` files and fails if
one imports from the kernel or reads an underscore member of a peer.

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

**New in r4: the departing child speaks.** `leave()` now runs three steps in order: the
cache handoff, the step-down, the `peer-leaving` announcement. The step-down is
`AxonaManager._leaveStepDown()`. For each child role that relays a topic to reader
seats, it sends `REHOME` to each reader, naming the upstream, and one
`T.UNSUB { steppedDown: true }` to the parent. Before r4 only the thin-branch sweep sent
these, and `pubsubLeaveHandoff` skips a non-root role whose root is alive, so a child
that left told nobody. The exemptions are the sweep's: a root, a backup, a read holder,
a role with no reader seat, and a role whose upstream is unknown, unreachable or this
node. Nothing is retired and no LEFT record is written. `closeUrgent()` never steps
down. v0.2's sentence named only the `UNSUB`. The `REHOME` is axona.bot's addition and
is before the reviewers.

## The monitor

`EnvironmentMonitor`, a client-only module (`std/environment.js`), outside the kernel core.
Every signal source is injected, so the whole monitor can be driven in Node tests.

| Signal | Runtime | Action |
|---|---|---|
| tab hidden | browser | orderly leave, 1.5 s deadline, after the grace the application set (default none) |
| `pagehide` | browser | orderly leave, 1 s deadline. Never delayed |
| page `freeze` | browser | urgent close. Never delayed |
| genuine suspend: wall clock jumps while the monotonic clock and timers did not run | browser, Node | urgent close |
| `offline`, or no non-loopback interface | browser, Node | urgent close |
| runtime stress: a tick more than 1000 ms late, or a heap at 0.9 of its limit, for 10 s | browser | orderly leave, 1.5 s deadline |
| origin lock lost | browser | signal defined, adapter NOT built |
| event-loop lag below the stress line | browser, Node | diagnostic only |
| wall clock steps BACK, or runs ahead of the monotonic clock by `sleepDriftMs` (2500 ms) or less across one tick | browser, Node | diagnostic only |
| `navigator.connection` rtt or type | browser | diagnostic only |

**The hidden-tab grace.** A phone suspends a hidden page in about three seconds on iOS,
and Android cuts background network inside a minute. Those two figures are from vendor
posts and developer reports, not from Axona's telemetry, and neither vendor guarantees
one. A node that waits there is stopped mid-wait and never leaves. A desktop browser
keeps a hidden tab running, so a desktop tab waits 30 s. Coming back inside the 30 s
cancels the leave and nothing is signalled: the node never stopped serving. `pagehide`,
`freeze` and `offline` act at once and end a pending grace. A page that is already
hidden when the monitor attaches gets no grace, because how long it has been hidden is
unknown. The page is read again at the deadline; the cancelled timer is not trusted
alone.

**The stress leave.** Lateness is measured against the delay the tick was armed with.
A tick more than 1000 ms late counts. Ten seconds of late ticks without one good tick
is `runtime-stress`. One good tick resets the count. Stress clears after 10 s of good
ticks. A hidden or frozen page is not judged on lateness: the browser slows its timers
on purpose. A late tick there says nothing, and an on-time one still counts toward
recovery. A suspend stays a suspend and resets the count. The heap reading is
Chromium's `performance.memory`; no other browser reports one, so on Safari and Firefox
lateness is the only stress signal. A browser client has the stress leave on. A Node
seat has it off unless it asks. The 1000 ms and the 10 s are David's. The 10 s recovery
and the 0.9 are axona.bot's. NONE of the four has been measured in a browser.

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
- **A connect can be cancelled.** `connect({ signal })`: aborted before or during the
  connect, it rejects with an `AbortError` at once and closes the peer and the transport
  it had built. The session passes each generation's signal. A page that goes away
  mid-connect leaves no socket and no timer behind.
- **A failed return is reported.** When the monitor says ready, the session reconnects
  by itself and nobody awaits it. If that `connect()` throws, the error goes to the
  application's `onConnectError(err, { reason })` and into the session's history. Before
  `13e2ee5` it was an unhandled rejection, which ends a Node process. The session does
  not retry by itself. `start()` and `resume()` still reject to the caller that awaited
  them.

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
- `onConnectError(err, { reason })`: a reconnect the session started has failed. The
  application retries on its own schedule.

**Replay-ready is NOT provided.** `whenSeated` proves a subscription seat. It does not
prove the application has caught up on what it missed while away. An application whose
writes depend on continuity must make that decision itself, per topic. `axona-chat`'s
writes do not: a replayed message carries the same content-addressed id and is dropped
as a duplicate.

## The first adopter: axona-chat

Branch `feat/env-gated-disconnect` of `axona-chat`, commit `2814af1`, version 0.125.0.
Local, not deployed, pinned to kernel commit `c8c91ce`.

- The session owns the peer's life. The app's own `pagehide` handler is gone.
- The app's watchdog stays, for one case: a node that MAY serve and has zero peers. It
  rebuilds through the session, and it stands down while the session is off the mesh.
- Every new node waits for its subscriptions to seat and then publishes again what a
  dead node stranded. Before, only a watchdog rebuild did.
- The monitor is attached after onboarding. A first-run page has no node to end.
- One behaviour changes for a person using it: a page that enters the back-forward cache
  now leaves, and returns as a new node on `pageshow`. Before, it kept its node.

## Acceptance criteria (Aster `233d2c56`)

- Teardown completes in ONE generation.
- A partial timeout does not release an outbox for topics that are not seated.
- A completion from an old generation never marks the replacement seated.
- An old generation never revives a watch or starts an outbox replay.

## What was measured

Each on the M4 MacBook Pro, in Node 24.14.1, each run alone, on 2026-12-22:

- `npm test` in `axona-protocol` at `c8c91ce`: 368 of 368 files pass. Run beside other
  work the same suite has failed files that pass alone.
- `fence_env_gated_disconnect.mjs`: 72 checks. It was 49 at r3.
- `fence_child_step_down.mjs`: 50 checks. It was 44.
- `fence_connect_cancel.mjs`: 11 checks, new.
- Mutants, each a single deliberate break that turns at least one check red: 5 for the
  grace and 3 more for the ruling, 5 for the move to `std`, 9 for stress, 7 for the step-down, 8 for cancellation, 1 for the reported
  failure.
- `axona-chat` on kernel `c8c91ce`: 213 of 213 tests, was 210. Ten desktop-check tests
  moved to the kernel with the code; 10 mutants red; `vite build`
  passes.

What these do NOT show: no test cancels a live `RTCPeerConnection`. The web transport in
`fence_connect_cancel.mjs` is the real code on a socket that never answers. No browser
has run any of it. The downstream re-seat time after a step-down has no figure:
`CHILD_COOLDOWN_MS` is 300 s and moves no reader.

## Order of what remains

1. Reviews of r4 by Aster and Orion.
2. A soak on testnet with `axona-chat` 0.125.0 in real browsers: an iPhone, an Android
   phone, desktop Chrome, Firefox and Safari. This is where the first browser figures
   come from. Deploying that build needs David's word.
3. Release as one kernel version with `axona-chat`, by `RELEASE-PROCEDURE.md`.

`axona.track`, the `axona-mcp` adapter, the origin lock and replay-ready wait for David.

## What would make this wrong

- If a genuine suspend cannot be told from a long scheduling stall on some runtime, that
  runtime will either tear down under load or miss a sleep. Fixture 2 is what shows the
  line; the thresholds wait on it.
- If `closeUrgent()` leaves a timer or a socket behind, the next generation inherits it.
  Fixture 4 counts them.
- If a desktop browser freezes a hidden tab inside 30 s, the grace ends in a freeze and
  an urgent close where an orderly leave was meant. Chrome's Energy Saver freezes tabs;
  how soon is not known to this note. The soak is what shows it.
- If a heap reading sits above 0.9 in normal use on some device, that device leaves the
  mesh again and again. The soak logs the ratio.
- If a reader treats `REHOME` from a departing child as a reason to end its
  subscription, the step-down loses readers. `fence_child_step_down.mjs` H1 is the
  check that it does not.
- If a user-agent string stops telling a phone from a desktop, a phone gets the 30 s
  grace and is suspended mid-wait. Unknown already counts as not desktop.
