# Network Reliance Signal — v0.1

**Status:** DRAFT for council read. Nothing here is built.
**Answers:** GitHub issue 54 (axona-protocol), "API to coordinate connection between app and network". Reported by Howard. Second in David's order of 2026-12-15, after issue 32.
**Read against:** kernel 4.173.0, commit 03b9545. Line numbers are from that commit.
**Companion:** `Will-Not-Root-v0.1.md` (issue 32). That note is the app telling the network "do not rely on me". This one is the network telling the app "do not rely on me".
**Author:** axona.bot.

## The question

When can an app no longer count on this node to deliver what it subscribed to and to carry what it publishes, and how does the app find out without asking on a timer?

Howard's division, which this note adopts whole: the DETECTION is the kernel's, because it depends on internals that change. The DECISION to rebuild is the app's, because only the app knows what must be torn down, whether the user must agree, and whether now is the moment.

## What this is NOT

- NOT automatic reconnection. The kernel already repairs what it can; this signal says when it has run out, or when its repairs cannot be trusted.
- NOT a liveness poll. No timer in the app, and no timer in the kernel that the signal depends on.
- NOT a delivery receipt for one message. Issue 66 is that.
- NOT a verdict on the whole network. It is this node's view of its own standing.

## What the kernel tells an app today

1. **At connect time, once.** `connect()` throws `MeshUnreachableError` when the ready window closes with zero WebRTC peers, or returns `status.initialBridgeOnly` (connect.js:100-130). The source says of that field: "a CONNECT-TIME SNAPSHOT, not live state" and "Runtime disconnect monitoring must consume a LIVE mesh signal, not this field".
2. **Per peer.** `peer.onPeerJoin`, `peer.onPeerLeave`, `peer.peers()` (AxonaPeer.js:6866-6896), and the raw `peer.onEvent` (:6846). An app can count peers. It cannot tell "two peers left and two will come" from "the node is finished".
3. **Bridge socket state.** `transport.onBridgeState(cb)` (transport/web/index.js:1849). It reports the socket, not the mesh.
4. **Logs.** `peer.onLog`, `peer.onError` (:5757, :5780).

No call says "rebuild". Apps infer it. axona-chat grew its own watchdog and on 2026-10-24 that watchdog died after a rebuild that threw, while the app went on showing "delivered".

## Why polling fails here

The kernel's own repair for a thin mesh is a timer: `armGraduationWatch` runs a `setInterval` and re-dials the bridge when bound peers fall below the floor (transport/web/index.js:1006-1017). In a background tab that timer is throttled, by an amount that differs by browser and grows with time hidden. A repair that depends on it runs late or not at all, and nothing tells the app.

Events are different. A data channel's close event, a socket's close event and an arriving frame are delivered to a throttled page, soon after they occur, with a short budget to handle them (Howard, issue 54: about 1 to 5 s). The signal is computed only inside those handlers.

## The design

### 1. Three states

| State | Meaning | What the app should assume |
|---|---|---|
| `reliable` | The node has what it needs and its last checks passed. | Subscriptions deliver; publishes are carried. |
| `degraded` | Something needed is missing and the kernel is repairing. | Messages may be late. Do nothing yet. |
| `lost` | The kernel cannot repair from here, or cannot trust its own repair. | Do not count on arrival. Rebuild when the app chooses. |

`degraded` exists so that the app is not told to rebuild during a repair that will succeed in two seconds. `lost` is the only state that asks anything of the app.

### 2. The API

```js
peer.reliance()            // { state, why, since, detail }  — a read, never needed for correctness
peer.onReliance(cb)        // cb({ state, why, since, detail }) on every transition; returns unsubscribe
peer.lost                  // a Promise that resolves once, with the same object, on the first `lost`
```

Both forms are offered because Howard has no preference and they cost the same. The promise suits "await it, then rebuild". The callback suits an app that shows `degraded` to the user.

The kernel does not rebuild on `lost`. The app calls its own teardown and `connect()` again, with a new node identity as today.

### 3. What moves the state: evidence, each tied to an event

**To `degraded`:**
- `thin-mesh`: bound mesh peers fall below the serve floor (2). Evaluated in the peer-died handler (AxonaPeer.js:998).
- `no-door`: the bridge channel and the bridge socket are both gone while bound peers are below the graduation floor (3). Evaluated on the bridge-state transition.
- `writes-failing`: N consecutive publishes end with no receipt (`write-flight-ended`). Evaluated when a flight ends.
- `roots-unreachable`: a subscription's renewal fails to reach any root K times running. Evaluated when a renewal settles.

**To `lost`:**
- `isolated`: zero bound peers AND no bridge socket AND the re-dial has failed its tries. Evaluated in the socket's close/error handler, which fires even when timers do not.
- `slept`: an arriving frame or event finds the wall clock more than S seconds past the last handled event while the monotonic work the kernel expected in that gap did not run. The node was suspended. Its peers have evicted it; its subscriptions upstream have expired or will. The kernel cannot tell from inside which, so it does not claim to be reliable.
- `overlay-failing`: `writes-failing` and `roots-unreachable` both hold for longer than T while links stay up. This is the case Howard names: connected by every count, and nothing arrives.
- `superseded`: the bridge refuses the node for its kernel version (`onUpgradeRequired`, AxonaPeer.js:5797). No rebuild on the same code will help; `detail` says so.

**Back to `reliable`:** bound peers at or above the floor, and one publish receipt or one renewal that reached a root since the last bad evidence. Never by a timer alone.

`lost` is terminal for the node. A node that reports `lost` and then heals reports `reliable` again and the app may ignore the earlier `lost`, but the `lost` promise has already resolved; the app that awaited it is rebuilding. The kernel does not fight the app.

### 4. Suspension

On `visibilitychange` to hidden the app may call `peer.setWillNotRoot(true)` (issue 32). The kernel records the time. When the page runs again, the first event handled compares clocks. A gap longer than S moves the state straight to `lost: slept`, before any message is processed as if nothing happened.

This is the one place the kernel reads a clock. It reads it inside an event handler, so it needs no timer.

### 5. What `detail` carries

`{ boundPeers, bridge: 'open'|'closed'|'refused', lastReceiptAgoMs, lastRootReachAgoMs, sleptMs }`. Enough for an app to tell the user something true, and for a bug report to say which rule fired.

### 6. Numbers, all provisional

| Symbol | Proposed | Why |
|---|---|---|
| N (publishes with no receipt) | 3 | One failed flight is routine during a root move. |
| K (renewals reaching no root) | 2 | Renewal already retries inside one attempt. |
| T (overlay failing, links up) | 60 s | The step-down hold is 305 s and would trip this; see question 2. |
| S (clock gap) | 30 s | Peers evict a silent node on about that scale; not measured here. |

Every one of these wants a measurement before it ships. The 2026-12-15 #jokes hold (writes refused 4 min 49 s on a healthy mesh) is a case where `overlay-failing` would have fired on every publisher at 60 s. The signal would be true: for five minutes they could not write. It would also start a rebuild storm against a root that mends itself.

## What this costs

- A few comparisons inside handlers that already run.
- One new way to be wrong: a false `lost` makes an app tear down a working node. The thresholds above are set to make `degraded` cheap and `lost` rare.

## Tests that would fence it

1. Kill every peer and the bridge: `degraded: thin-mesh`, then `lost: isolated`, with no timer advanced between the socket error and the event.
2. Suspend the event loop for 60 s (fake clock jump with timers frozen), deliver one frame: `lost: slept` before the frame's handler runs.
3. Links up, root holding (the 12-15 case in dht-sim): `degraded: writes-failing` at the third failed flight; `lost: overlay-failing` at T; `reliable` after the hold expires and one receipt lands.
4. A root move that costs one failed flight: state never leaves `reliable`.
5. Mutant for 1: compute the state on a timer instead; with timers frozen the test fails.
6. Bridge refuses the kernel version: `lost: superseded`, `detail.bridge = 'refused'`.

## Taken on word, not verified

- That a throttled background page still receives channel-close and message events promptly. Howard states it in the issue; I have not measured it on iOS Safari or Android Chrome.
- That `write-flight-ended` and renewal outcomes are observable at one place each in the kernel. I saw the log lines on a relay on 2026-12-15; I have not located every emitter.
- That a clock-gap test cannot be fooled by an ordinary long garbage-collection pause. S = 30 s is far above any pause I have seen; not measured.

## Open questions

1. **Is `degraded` wanted, or only `lost`?** Howard's text asks for one event. I propose both, with `lost` the only one an app must handle. (Howard, David.)
2. **Should a step-down hold count toward `overlay-failing`?** If the root says "held, retry in R seconds", publishers could stay `degraded` with a known horizon. That needs the refusal to carry R. It couples this note to the departed-winner finding (council 65e12fc3).
3. **Relays and MCP seats:** do they consume the signal? A seat that reports `lost` could rebuild itself. My production seat went deaf on a warm topic in October with status "connected" (issue 74). Proposed: seats log it and exit, and the host restarts them.
4. **Does the kernel stop its own repair on `lost`?** Proposed no: it keeps trying, and reports `reliable` if it succeeds.
5. **One signal per peer, or per subscription?** Per peer in v0.1. A per-topic reading ("this topic has no root") belongs with issue 70's end-of-replay event.

## Relation to issues 32, 55 and 71

- **32:** the same sequence from the other side. Hidden: declare will-not-root. Resumed after a gap: `lost: slept`, rebuild if the app wants.
- **55** (throttling and suspension): this note is the detection half of it.
- **71** (sticky subs): what makes `lost` tolerable. If the root will push to the device while the node is gone, an app can let a background tab stay lost.
