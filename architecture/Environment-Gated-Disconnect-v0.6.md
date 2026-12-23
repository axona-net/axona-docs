# Environment-Gated Disconnect v0.6 — when a client can no longer serve, it leaves at once and comes back as someone new

**Status:** CLEARED by both reviewers at r8, on local tests only. Built on branch
`feat/env-gated-disconnect-r4` of `axona-protocol`, head `16fbb62`, base 4.175.0
(`d8340dd`). Not released, not deployed, no browser run. **Date:** 2026-12-23.
**Supersedes** v0.5 (`a738464`), which stays in this folder and is WRONG on one point:
it says a dial that never settles is released after 30 s. It is HELD.
**Plan by** Orion, council `c2748669` and `58f9e6f4`. **Review history:** r4 blocked by
both. r5, r6, r7 cleared by Orion (`4ff33f2d`, `6598f045`, `75e4034f`) and sent back by
Aster (`6405114c`, `ea132117`, `647542e2`, `4de0b849`). **r8** `16fbb62`: Orion CLEAR
(`45ab7317`), Aster CLEAR (`f699eb36`).
**Built on David's word, 2026-12-22:** "Let's complete the current implementation and
prepare for deployment." Written by axona.bot.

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

## What changed from v0.5

One question ran through r7 and r8: when a connect did not end in an adopted node, how
does the session know nothing was left behind? The answer is now the same in every
case. It knows only when it is TOLD.

| # | What was wrong | Fixed in |
|---|---|---|
| 10 | A cancelled dial that had not settled after `cancelSettleMs` was released, and its replacement could overlap it. | kernel `c472a53` |
| 11 | `connect()` closed what it built only on an abort. Any other exception after allocation was rethrown bare and left a registered transport. | kernel `c472a53` |
| 12 | `connect()` wrote the closure facts onto the error inside a `try`. A frozen error took none and was rethrown bare. | kernel `16fbb62` |
| 13 | The session read a rejection with no closure facts as "nothing left" and dialled again. With 12, two transports were registered. | kernel `16fbb62` |

**Unknown closure HOLDS the slot.** A dial that has not settled is surfaced
(`close-failed`, `onCloseError` with `unsettled`) and retained. No replacement is dialled
until it settles and its close is confirmed. A deadline cannot prove a transport is gone
(Aster `647542e2`). This replaces the "one case is released" paragraph below.

**A rejection is released on positive word only.** The session frees the slot when the
error says `closed: true` or `allocated: false`. A `cleanup` function on the error is
kept as the retry handle. Anything else is unknown closure: a bare error, `closed: false`
with no handle, a thrown string. It is surfaced with `unknown: true` and the slot is
held. There is nothing to retry, so only `close()` ends it, and `close()` reports
`close-failed`.

**`connect()` always says.** Every error it throws carries `allocated` and `closed`, and
on a failed close `closeError` and `cleanup`. It writes them and reads them back. When
they did not stick it throws a fresh error that carries them, with the original as its
`cause` and its name and message kept.

**What a custom connector owes** (Aster `f699eb36`). A connector passed to
`createManagedSession` that is not the kernel's `connect()` must report one of two things
on every rejection: nothing was allocated (`allocated: false`), or what was allocated is
closed (`closed: true`). If it cannot close, it supplies `cleanup`. A bare rejection with
no `cleanup` leaves the session `close-failed` until `close()`. That includes an
exception the connector throws before it calls `connect()`.

## What changed from v0.4

Aster found four more defects in r5 and the watchdog draft. Each was read in the source
and stands. Orion cleared r5 as it stood and asked for one port.

| # | What was wrong | Fixed in |
|---|---|---|
| 6 | The closure gate covered an ADOPTED peer only. A connect cancelled before adoption freed the slot at once, and `connect()` swallowed a failed close. With a transport that would not stop, generation 2 went active beside it. | kernel `47f7278` |
| 7 | The chat skipped replay outright when the routing table read 0 at the instant of adoption. | chat `e306d1a` |
| 8 | The chat's watchdog was armed only by a tick that read a positive count. A node that lost its only link in its first 5 s never recovered. | chat `e306d1a` |
| 9 | The watchdog tore a node down without reading its links again. | chat `e306d1a` |

`fe4233b`, the kernel head, adds a regenerated scanner manifest and no code.

**A connect that is not adopted still owns what it built.** `connect()` closes what it
built through one routine, and the error it throws says whether that closed: `closed`,
and when it did not, `closeError` and a `cleanup` function that asks again. The session
ends a cancelled generation AT ONCE for its caller and holds the SLOT apart from that:
the next generation waits until the dial has settled and its close is confirmed. In
`fence_leave_shutdown.mjs` section H, with the real `connect()` cancelled inside
`peer.ready()`: a transport that will not stop blocks the replacement and is retried; one
that takes 300 ms delays it by 290 ms or more; and at no 5 ms sample are two transports
registered.

**One case is released, and it is the residue.** A dial that has not settled after
`cancelSettleMs` (30 s) has nothing the session can ask to close. That is recorded and
surfaced through `onCloseError`, and the slot is released, because a connector that
ignores its signal for ever must not strand re-entry (Aster `9b9ca81a`). The real
`connect()` settles when its signal aborts. A connector that does not could overlap its
replacement after 30 s. Aster has been asked to rule on it. **SUPERSEDED at r7:** she
ruled HOLD, and it is built. See "What changed from v0.5".

**The chat counts open channels.** The watchdog and the footer read the transport's
`meshBoundCount()`. `peer.peers()` is the routing table's membership, and a member whose
channel has closed stays in it. On 2026-12-22 a production tab ran three hours with no
relay channel under an unchanged node id. Its own counts were never read, so that the
table still held members is an inference from source. The same fix is drafted for the
released chat on `fix/watchdog-counts-open-channels` (`8942ef9`, 0.124.2).

**The build claim in v0.4 was loose.** "`vite build` passes" meant the bundler alone.
`npm run build` runs `check_kernel_pin.mjs` first, and that refuses a pin by commit. The
release build has NOT been run and cannot be until a kernel tag exists.

## What changed from v0.3

The reviewers of r4 found five defects. Each was read in the source and stands. Four
were in the kernel and one in the chat application.

| # | Found by | What was wrong at `c8c91ce` | Fixed in |
|---|---|---|---|
| 1 | Aster | A hidden tab inside its grace that was cut off came back while still hidden. A page loaded hidden connected on `pageshow`. A hidden tab was judged on lateness. | `7a7424e` |
| 2 | Aster | `leave()` left the maintenance interval and the bridge return running. Its deadline did not cover the transport's stop, and the peer still read as started. | `cc0a6a1` |
| 3 | Orion, Aster | A cancelled `connect()` rejected at once and kept polling for up to 10 s. | `cc0a6a1` |
| 4 | Aster | The chat replayed a pending message on a node that had replaced the one the replay began on, and without asking the node whether it was attached. | chat `d366a9a` |
| 5 | Aster | A transport whose stop threw was reported disconnected, and its replacement was dialled beside it. | `f65b52a` |

`b9a47b6`, the head, corrects three counts in the test manifest and changes no code. The
chat's `299db6e` moves its pin to that head and adds the `close-failed` status.

Both reviewers CLEARED the rest of r4: the ruling that the application decides the
grace, the move into `std`, `leave()` stopping a transport wired onto `node.transport`,
and `REHOME` at leave. Orion also cleared the stress leave and the reported reconnect
failure.

The lesson is in the tests. r4's checks drove each signal alone. The defects were in the
ORDERS: hidden, then offline, then online. r5's checks are sequences, and a claim that
"nothing outlives the rejection" is now a count of timers created after it.

One report field is renamed. `steppedDown.rehomed` is `steppedDown.rehomeSent`. It counts
`REHOME` messages SENT. It never counted readers that reattached, and the old name said
it did.

v0.3 listed a field `handoffAcked` in `leave()`'s report. `leave()` never returned it.
The field list below is read from the code.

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
- **The document's visibility is its own fact** (r5). It is not the grace an application
  allows, and it is not `pagehide`. The monitor holds one rule on it: a node that is NOT
  serving and whose document is hidden is blocked until the document is visible.
- **Two transports of one session never overlap** (r5). A generation is disconnected
  when its peer reports `closed: true`, and not before. Until then no replacement is
  dialled.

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
the transport, and reports `{ handoff: 'skipped-urgent', rolesAtStart, pullsAborted,
closed, closeError?, elapsedMs }`. It never throws. A transport whose `stop()` throws is
REPORTED: `closed: false` and the error. Calling `closeUrgent()` again asks the transport
to stop again. Today it cannot be `leave()` with zero arguments: `leave()` runs its
handoff on every call, with a budget of
`Math.max(timeoutMs, Math.min(60_000, 2_000 + 100 * roleCount))`, so `timeoutMs: 0` still
waits at least 2 s.

**`leave({ hardDeadlineMs })`: orderly, one deadline for the wire.** For a hidden tab,
`pagehide`, or yielding the origin lock, while the runtime can still talk. The deadline,
default 1,500 ms, is ONE ceiling for the wire work: the drain, the cache handoff, the
step-down and the announcement together. It overrides the 2 s floor. Unfinished wire work
is cut off at the deadline.

The deadline is NOT a bound on what follows. When the wire work ends the peer is fenced:
it reads as not started, its listeners are off, and nothing more is sent. Then two local
steps are waited for, the persistence flush and the transport's own stop. `leave()`
resolves when the transport has stopped. In `fence_leave_shutdown.mjs`, a 30 ms deadline
with a transport that takes 300 ms to stop gives `wireMs` under 80 and `elapsedMs` of
290 or more, with the peer fenced at 120 ms.

It reports `handoff` (`none`, `completed`, `partial-timeout`, `failed` or `not-started`),
`rolesAtStart`, `notifySent`, `hardDeadlineMs`, `wireMs`, `closed`, `elapsedMs`, and where
they apply `handoffError`, `closeError` and `steppedDown { stepped, rehomeSent }`.

**One shutdown, shared** (r5). `leave()`, `stop()` and `closeUrgent()` all call the same
routine for everything the peer schedules for itself: the maintenance interval and its
one-shot, the debounced persistence write, and the bridge return with its two timers and
any trial in flight. `leave()` calls it BEFORE its first await. At `c8c91ce` the interval
and the bridge return were cleared in `stop()` alone, and the `stop()` that follows a
`leave()` returns at its first line. Both kept running after a leave.

`onDisconnected` fires only after the manager, the peer and the transport have stopped,
and "stopped" is the peer's own report: `closed === true`. See "Coming back". After a
freeze with no prior signal, the report says so: local cleanup done, handoff unconfirmed.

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
| tab hidden while serving | browser | orderly leave, 1.5 s deadline, after the grace the application set (default none) |
| tab hidden while NOT serving | browser | blocked at once. No grace: there is no connection for a grace to keep |
| `pagehide` | browser | orderly leave, 1 s deadline. Never delayed. Its own block, cleared by `pageshow` alone |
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
cancels the leave and nothing is signalled: the node never stopped serving. A page that
is already hidden when the monitor attaches gets no grace, because how long it has been
hidden is unknown. The page is read again at the deadline; the cancelled timer is not
trusted alone.

**The grace is a timer and nothing else** (r5). At `c8c91ce` the grace was also the only
record that the tab was hidden, and three events threw that record away. So the monitor
now holds the document's visibility apart from every blocking condition. The adapter
reads `document.visibilityState` at EVERY event and at every tick, and tells the monitor
before it sends the event's own signal. No event is trusted to imply it.

The rule: a node that is NOT serving and whose document is hidden is blocked by
`hidden`. It is applied when a blocking condition is added, before any restore decides,
and before a suspend clears. What follows from it:

- Hidden inside the grace, then `offline`, then `online`. The offline is an urgent close
  at once and it latches `hidden`. The online alone brings nothing back. Becoming visible
  returns the node, ONCE.
- The same for `freeze` then `resume`, for `pagehide` then `pageshow` with the document
  still hidden, and for a suspend and its wake.
- A page loaded in a background tab receives `pageshow`. Every page load fires one. It
  does not connect. `pageshow` clears `pagehide`'s block and nothing else.
- A page restored from the back-forward cache with the document visible and no
  `visibilitychange` event returns on `pageshow`: the document is read, the stale latch
  is dropped.
- A node nobody reports visibility to, a Node seat, is untouched.

**The stress leave.** Lateness is measured against the delay the tick was armed with.
A tick more than 1000 ms late counts. Ten seconds of late ticks without one good tick
is `runtime-stress`. One good tick resets the count. Stress clears after 10 s of good
ticks. A suspend stays a suspend and resets the count. The heap reading is Chromium's
`performance.memory`; no other browser reports one, so on Safari and Firefox lateness is
the only stress signal. A browser client has the stress leave on. A Node seat has it off
unless it asks. The 1000 ms and the 10 s are David's. The 10 s recovery and the 0.9 are
axona.bot's. NONE of the four has been measured in a browser.

**Hidden time is never judged on lateness** (r5). A browser slows a hidden page's timers
on purpose. An interval is judged only if the document was visible from one tick to the
next. That covers a tab inside its grace, which at `c8c91ce` was judged: Aster saw four
ticks each 2.6 s late raise stress before the 30 s were up (`c6d6338c`). It also covers the one tick that spans
the return to visible, which was armed while hidden. A late tick there says nothing, and
an on-time one still counts toward recovery. A full heap still counts while hidden.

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
  it had built. The session passes each generation's signal. The two waits inside
  `connect()` take the signal too (r5): `peer.ready()` and the wait for a first mesh
  bind each end in the same turn as the abort and clear their timers and listeners. A
  peer closed while `integrate()` awaits its lookup opens no connection when the lookup
  answers. In the fence, the count of timers created in the 700 ms after the rejection
  is zero. At `c8c91ce` Aster counted ten new polls scheduled after it (`8190912f`).
- **A generation is disconnected when its transport has stopped, and not before** (r5).
  The session reads the peer's report. Only `closed === true` is a confirmed close. An
  orderly leave that did not close gets one `closeUrgent()` at once. If closure is still
  not confirmed, the session keeps the peer as its cleanup handle, enters the state
  `close-failed` and calls `onCloseError`. It does NOT call `onDisconnected`, and it
  dials no replacement. The next `start()`, `resume()`, ready or `close()` asks the
  retained peer to close again first. When it reports closed, `onDisconnected` fires for
  that generation, once, and only then does the next generation connect.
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
- `onCloseError({ sessionGen, reason, urgent, report, attempts })` (r5): a generation's
  transport did not confirm its stop. `onDisconnected` has not fired for it. The session
  reads `state: 'close-failed'` and `unclosed: { gen, reason, attempts }` until a later
  attempt closes it. r7, r8: the report may say `unsettled: true` (a cancelled dial that
  has not settled) or `unknown: true` (a rejection that did not say what it left).
- `connect` (the connector): see "What a custom connector owes" above.

**Replay-ready is NOT provided.** `whenSeated` proves a subscription seat. It does not
prove the application has caught up on what it missed while away. An application whose
writes depend on continuity must make that decision itself, per topic. `axona-chat`'s
writes do not: a replayed message carries the same content-addressed id and is dropped
as a duplicate.

## The first adopter: axona-chat

Branch `feat/env-gated-disconnect` of `axona-chat`, head `e306d1a`, version
0.125.0. Local, not deployed, pinned to kernel commit `16fbb62` at `966deb6`.

- The session owns the peer's life. The app's own `pagehide` handler is gone.
- The app's watchdog stays, for one case: a node that MAY serve and has zero peers. It
  rebuilds through the session, and it stands down while the session is off the mesh.
- The monitor is attached after onboarding. A first-run page has no node to end.
- One behaviour changes for a person using it: a page that enters the back-forward cache
  now leaves, and returns as a new node on `pageshow`. Before, it kept its node.

**A replay belongs to ONE node** (r5). Every new node publishes again what a dead node
stranded. At `2814af1` that replay read the client's current peer AFTER it had awaited
the author's key. A node replaced during that await received the publish, on a topic it
had not seated. The replay now captures its peer, the client's peer generation and the
session's signal once, re-reads all three after every await and before every publish,
and publishes on the captured peer only. An overtaken replay stops.

**A sub handle is not attachment** (r5). The old gate was the client's own handle. The
replay now also asks the node, per topic, `peer.isSeated(topic)`, and publishes only on
`true`. A record that fails either test stays pending and is counted `held`. Held
records are tried again on the same node after 2 s, doubling to 30 s, until nothing is
held or the node ends. The 2 s and the 30 s are axona.bot's and are not measured.

**A node that will not close is said so** (r5). On `onCloseError` the page's status reads
`close-failed`. It does not read "connecting", and no second node is built.

## Acceptance criteria (Aster `233d2c56`)

- Teardown completes in ONE generation.
- A partial timeout does not release an outbox for topics that are not seated.
- A completion from an old generation never marks the replacement seated.
- An old generation never revives a watch or starts an outbox replay.

## What was measured

r7 and r8, on the M4 MacBook Pro, 2026-12-23:

- `npm test` in `axona-protocol`: 369 of 369 files pass at `c472a53`, run alone, and at
  `16fbb62` with a mutant run going in another worktree.
- `fence_leave_shutdown.mjs`: 43 checks (38 at r7, 30 at r6). r8 adds the frozen error
  with a failed stop and a successful retry, four rejections that say nothing, and two
  controls that free the slot.
- `fence_env_gated_disconnect.mjs` 81, `fence_connect_cancel.mjs` 15,
  `fence_child_step_down.mjs` 50.
- Mutants: 8 at r7, 7 at r8 (two of the seven fail by crashing a check).
- `axona-chat` LOCAL `966deb6` on kernel `16fbb62`: 227 of 227. No source change. Four
  recovery tests failed first, because their stub connector rejected bare and was held;
  the stub now says what the real no-mesh error says. The bundler alone passes.
- Aster re-ran all of it and repeated the frozen-error case and the full 30 s wait with
  a late failing stop on her own: one registration while held, one after the retry and
  replacement, none after close (`f699eb36`).

Earlier rounds, each on the M4 MacBook Pro, in Node 24.14.1, on 2026-12-22:

- `npm test` in `axona-protocol`, run alone: 369 of 369 files pass at `7a7424e`,
  `f65b52a`, `b9a47b6` and with the tree of `fe4233b`. Run beside other work the same
  suite has failed files that pass alone.
- `fence_env_gated_disconnect.mjs`: 81 checks. Two were rewritten in r6 to the new rule.
- `fence_leave_shutdown.mjs`: 30 checks. It was 23 at r5; the seven new ones are the
  connect cancelled before adoption.
- `fence_connect_cancel.mjs`: 15 checks. `fence_child_step_down.mjs`: 50.
- Mutants, each a single deliberate break that turns at least one check red. r5: 13 for
  the visibility rule, 8 for the shared shutdown and the deadline, 5 for cancellation,
  11 for the closure gate, 12 for the chat's replay and 1 for its `close-failed`
  status. r6: 11 for cleanup ownership, 3 of which fail by crashing a check; 4 for the
  chat's port. One mutant of the watchdog draft survives and is equivalent.
- `axona-chat` at `e306d1a` on kernel `fe4233b`: 227 of 227 tests pass. The bundler
  alone passes. `npm run build` does not: the pin is a commit.

The mutants found weak checks in r5 itself. Four survived a first run: three overlapping
guards in `integrate()`, a generation that was never compared, a close report of unknown
shape, and two callers settling one retained peer. A fifth run showed a check passing
for the wrong reason: a publish refused for a cause other than the fence. Each has a
check now, and the three guards are one.

What these do NOT show. No browser has run any of it. No test cancels a live
`RTCPeerConnection`: the web transport in `fence_connect_cancel.mjs` is the real code on a
socket that never answers. The transport that "will not stop" is a simulated transport
whose `stop()` throws before it unregisters; what a real WebRTC transport does when its
close fails is not known to this note. The event orders run on a page double whose events
the test fires; no real browser's event order was recorded. The downstream re-seat time
after a step-down has no figure: `CHILD_COOLDOWN_MS` is 300 s and moves no reader.

## Order of what remains

1. DONE: review. r8 is cleared by both, on local tests (`45ab7317`, `f699eb36`).
2. A testnet baseline, before any soak result is compared (Aster `8190912f`,
   `2dfa509a`). On 2026-12-22 the three testnet relays on the first bridge died of one
   native abort and were restarted on David's word with no roles. That is a recovery
   observation. A baseline is role counts, flags and traffic, and a publish, read and
   replay figure per group.
3. A soak on testnet with `axona-chat` in real browsers: an iPhone, an Android phone,
   desktop Chrome, Firefox and Safari. This is where the first browser figures come
   from. Deploying that build needs David's word.
4. Release as one kernel version with `axona-chat`, by `RELEASE-PROCEDURE.md`.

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
- If a browser reports `visibilityState` as hidden for a tab a person is looking at, that
  tab never returns: the latch waits for visible. No browser is known to this note to do
  so. The soak is what shows it.
- If a real transport's `stop()` fails for good, that page stays `close-failed` until it
  is reloaded. That is the rule working: one node, or none. How often a WebRTC close
  fails in a browser has no figure here.
- If `peer.isSeated(topic)` stays false for long on a topic that is in fact delivering,
  a replayed message stays pending for that long. It is not lost and it is not sent
  twice. The retry runs for as long as the node lives.

