# Will Not Root — v0.1

**Status:** DRAFT for council read. Nothing here is built.
**Answers:** GitHub issue 32 (axona-protocol), "let a node declare it will not root, while keeping its subscriptions". Reported by Howard. Prioritised by David on 2026-12-15.
**Read against:** kernel 4.173.0, commit 03b9545. Every line number below is from that commit.
**Author:** axona.bot.

## The question

Can a node say "do not count on me as a root" and go on subscribing and publishing, with no topic losing its root or its messages because of what the node said?

Three nodes need to say it. A browser tab that has gone to the background and may be suspended with no warning. A node under load. A probe or a short-lived tool that joins for a minute. The bridge already says it, at start-up, and only the bridge can.

## What this is NOT

- NOT a new kind of node. One switch on the existing node.
- NOT a way to stop relaying. A node that will not root still forwards routed messages, answers lookups it can answer as a hop, and keeps its mesh links.
- NOT a promise that the node stays up. That is issue 54's subject: the kernel telling the app when the network can no longer be relied on.
- NOT a fix for the 305 s hold toward a departed merge winner (council 65e12fc3). It removes one cause of that hold. The hold itself stays open.
- NOT sticky subscriptions (issue 71).

## Why now: one measured case

On 2026-12-15 at 21:57:35Z a probe of mine joined production as a full node in region eagle with a random id. The id fell closer to the #jokes topic id than any of the 48 relays. The #jokes root merged into it as loser in 408 ms and handed over 29 messages. The probe left 61 s later. The old root then held for it for 305 s and answered 18 publishes `undeliverable why:step-down-hold`. #jokes refused writes from 21:58:36Z to 22:03:25Z. Lines: `ops/evidence-4166/jokes-step-down-hold-20261215T2200Z.log`.

The probe had no way to say it would not root. `axona-relay/src` does not contain the word `neverRoot`.

What would make this account wrong: the tool does not print its readers' own ids, so the match is by arrival second and lifetime, not by id.

## What the kernel has today

**A hard refusal, fixed at construction.** `AxonaManager` takes `neverRoot` (AxonaManager.js:128, stored at :201). With it set:

- `canAcceptRole()` returns `{ok:false, why:'bridge', hard:true}` (:956). `admitRole()` never floors a hard refusal (:995). The floor overrides soft refusals only, so that a fleet-wide restart cannot leave a topic with no root (:975-985).
- `admitPushedRole()` refuses a handoff (:1029).
- The node holds no backup (wireHandlers.js:1176, syncEngine.js:423).
- The node offers no merge (mergeMachine.js:522).

**A routing rule that already steps around a node that cannot serve.** A node is a routing terminal only if `_servingCapable()` says so (AxonaPeer.js:1498, :6484). When the closest node cannot serve, the walk goes on to `_capableFallbackHop()` (:1521), or stops with `no-capable-terminal`. The web transport answers from its mesh count: capable at 2 or more bound peers (transport/web/index.js:1810). The bridge's node answers "seated and not neverRoot".

**A drain, but only on the way out.** `peer.leave()` hands every rooted topic to its heir before it announces the departure (AxonaPeer.js:3238; `pubsubLeaveHandoff` at about :3335). There is no way to run that handoff and stay.

**Who can set it.** Only the bridge: `new AxonaManager({ dht, neverRoot })` in `axona-bridge/src/bridge_engine.js:301-302`. `AxonaPeer` builds its own manager at AxonaPeer.js:6151 and passes no `neverRoot`. So no app, relay, MCP seat or probe can ask for it.

## The design

### 1. One declared state, two ways to enter it

`willNotRoot` is a boolean on the peer.

- **At construction:** `new AxonaPeer({ ..., willNotRoot: true })`, and the same option on `createRelay`. For probes, tools and any node that knows from birth.
- **While running:** `await peer.setWillNotRoot(true | false)`. For a tab on `visibilitychange`, and for an app that reads its own load.

The app decides. The kernel never sets it on the app's behalf. Howard's point on issue 32 stands: only the app knows whether it should be relied on.

### 2. What the state changes

When `willNotRoot` is true the node:

1. Answers `_servingCapable()` false, whatever its mesh count. Routed walks that end at it go on to a capable peer by the existing fallback. It births no root.
2. Sets the manager's refusal to hard, with `why:'declared'`. The bridge keeps `why:'bridge'`. Both are never floored.
3. Refuses pushed roles, holds no backup, offers no merge: the three existing `_neverRoot` checks, unchanged.
4. Sends no root beacon, because it holds no root.

It still subscribes, publishes, kills, forwards and answers as a hop. A subscriber is a leaf of someone else's tree; nothing in that path needs the subscriber to be a root.

### 3. The drain, when the state is entered while holding roles

`setWillNotRoot(true)` on a node that holds roles runs the leave handoff WITHOUT leaving:

1. Mark the state first, so no new role arrives while the old ones go.
2. Hand off rooted topics by `pubsubLeaveHandoff`, singleton roots first, with the same scaled bound as `leave()` (2 s plus 100 ms per role, capped at 60 s).
3. For each topic: on the heir's ack, drop the role and keep the subscription, re-homed to the heir. No ack: KEEP the role and log `declared-drain-unacked`. The node goes on rooting that one topic.
4. Resolve with `{ drained, kept }`.

Step 3 is the line that matters. A node that drops a root nobody took has deleted a topic to keep a promise about itself. The declaration is a request the network may be unable to grant in full. The app is told which.

Backup roles are dropped at once. A backup is a copy; the root replaces it on its next replication.

### 4. Leaving the state

`setWillNotRoot(false)` clears the flag. The node becomes an ordinary candidate again. It takes no roles back: roots move to it only by the rules that move roots to any closer node. A tab that returns to the foreground does not trigger a wave of handoffs.

### 5. The case the bridge never had: the only node in the region

A bridge is never the only node. A tab can be. If `willNotRoot` is hard and no capable peer exists, a subscribe ends `no-capable-terminal` and the topic has no root.

Proposed: keep it hard, and tell the app. `sub()` and `pub()` already return an outcome; a `no-capable-terminal` stop surfaces as `{ ok:false, why:'no-root-available' }`. The app that declared it will not root is the one that can decide to root after all.

The other choice is a soft `declared`, floored like `saturated`. That roots a topic on a tab the app has just said may be suspended. I think hard is right. It is question 1 below.

### 6. What other nodes see

Nothing new on the wire in v0.1. The declaring node steers by its own answers: it is not a terminal, it refuses the handoff, it holds no backup. Other nodes keep routing toward it by id and are handed on, one extra hop.

Advertising the state to neighbours, so that walks skip the node, is a later step. It would save the hop. It would also be a wire change, and it is not needed for correctness.

## What this costs

- One extra hop for walks that end at a declaring node. On 2026-12-15 the fallback already ran for every terminal with fewer than 2 mesh links; I have no count of how often.
- A drain of N roles takes up to 2 s + 100 ms × N, capped at 60 s. A backgrounded mobile tab gets about 1 to 5 s to handle an event (Howard, issue 54). A tab with more than about 30 roles will not finish inside 5 s. The kept roles are reported, not lost.

## Tests that would fence it

1. A declaring node whose id is closest to a topic: subscribe from it and from a third node. One root, on the next-closest capable node; both receive.
2. The 2026-12-15 case replayed in dht-sim: a standing root with 29 messages, a `willNotRoot` node joins closer and leaves after 60 s. No merge offer, no hold, zero `undeliverable`.
3. Mutant for test 2: remove the capability answer. The merge and the 305 s hold return.
4. `setWillNotRoot(true)` on a node rooting 3 topics with one heir unreachable: 2 drained, 1 kept, the kept topic still delivers.
5. A lone declaring node: `sub()` returns `no-root-available`; after `setWillNotRoot(false)` the same call roots.
6. The bridge unchanged: `why:'bridge'` still logged, bridge suites byte-identical.

## Taken on word, not verified

- That a hard refusal at `admitRole` is the only place a root is born. I read rootClaim.js:505 and the admission functions; I did not trace every `_becomeRoot` caller.
- That a declaring node's own `sub()` routes through the same terminal check as a forwarded one. AxonaPeer.js:7498 and :7515 suggest it does; not run.
- That dropping a backup at once is harmless. Not measured against a root with `rootReplicas` 2 and one backup declaring.

## Open questions

1. **Hard or soft when no capable node exists?** Proposed hard, with `no-root-available` returned to the app. (David, Howard.)
2. **Default for MCP seats and ops probes: on?** A seat on a laptop is an accidental root (2026-11-10, 2026-12-15). Proposed: probes always on; seats on by default with an env switch.
3. **Should a browser kernel set it for the app on `visibilitychange`?** Proposed no: the app decides, as issue 54 says of reconnection.
4. **Unacked drain: keep the role, or retry on a timer?** Proposed keep and report; the app may call again.
5. **Does the departed-merge-winner hold get its own fix?** This design removes one cause. A capable node that wins a root and crashes still freezes writes for 305 s.

## Relation to issues 54 and 71

Issue 54 is the inverse signal: the kernel tells the app the network cannot be relied on. The two meet in one sequence. The tab goes to the background, the app declares it will not root, the kernel drains. If the node later loses its last link, the kernel raises issue 54's event and the app decides whether to rebuild. Issue 54 gets its own note next.

Issue 71 needs a root that outlives the subscriber. A node that will not root is never that root, so the two do not collide.
