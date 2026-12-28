# Axona API Reference

What can an application call in `@axona/protocol` 4.176.1, what does each call
return, and what does it throw?

This reference answers that for every public symbol. Each signature was read
from the kernel source at tag `v4.176.1`. It is NOT a tutorial and it does NOT
describe the bridge, the relay or the wire frames. Where a statement comes from
an earlier measurement and was not re-checked at 4.176.1, the sentence says so.

> **Corrections.** Corrections made between releases of this document are
> collected in [errata.md](errata.md). Where the errata and this document
> disagree, the errata is correct.

> **Which network?** Testnet is `wss://testnet.axona.net`. Production is
> `wss://bridge.axona.net` (east) and `wss://bridge-west.axona.net` (west). The
> release notes record both running kernel 4.176.1 on 2026-12-28. A bridge
> refuses a client whose kernel is below its floor with close code 4426; the
> release notes record a floor of 4.170.0 on production from 2026-12-09. Install
> `github:axona-net/axona-protocol#v4.176.1`.

Companion documents:

- [Quick Start](Quick-Start-v4.176.1.md): one working round trip.
- [Programmer Guide](Axona-Programmer-Guide-v4.176.1.md): the mental model, a
  worked example, pitfalls.
- [Services Guide](Axona-Services-Guide-v4.176.1.md): bridge, relay, MCP peer.
- [AI Grounding](Axona-AI-Grounding-v4.176.1.md) and
  [AI Reference](Axona-AI-Reference-v4.176.1.md): the application surface as
  rules, for an AI assistant.
- [Security changelog](../SECURITY-CHANGELOG.md): what each kernel version
  protects.

The package has these entry points:

```js
import { connect, ANONYMOUS /* … */ } from '@axona/protocol';          // the kernel barrel
import { makeMessage /* … */ }        from '@axona/protocol/std';      // the standard library
import { publishChunkedBytes }        from '@axona/protocol/std/chunk.js'; // one std module
```

A per-module path needs the `.js` extension. `@axona/protocol/std/chunk` does
NOT resolve. Other sub-paths (`/connect.js`, `/contracts/*.js`,
`/persistence/*.js`, `/transport/*.js`, `/utils/*.js`, `/pubsub/*.js`,
`/registry/*.js`, `/identity/*.js`, `/dht/*.js`) resolve to files under `src/`.

> **How to read this reference.** It has four parts. The **Application
> surface** (§§1–9) is the kernel API an application calls. The **Standard
> library** (§§S1–S5) is `@axona/protocol/std`. The **Transport + protocol
> surface** (§§10–16) and **Low-level utilities** (§§17–23) are for transport
> authors and tooling.

---

## Table of contents

### Application surface

1. [Types referenced throughout](#1-types-referenced-throughout)
2. [Identity](#2-identity)
3. [AxonaPeer construction + lifecycle](#3-axonapeer-construction--lifecycle)
   - [3.1 connect()](#31-connect)
   - [3.2 Lifecycle: leaving and returning](#32-lifecycle-leaving-and-returning)
   - [3.3 Building a peer by hand](#33-building-a-peer-by-hand)
4. [Pub/sub](#4-pubsub)
   - [4.1 Topic addressing](#41-topic-addressing)
   - [4.2 publish / subscribe](#42-publish--subscribe)
   - [4.3 pull / pullOutcome / metrics](#43-pull--pulloutcome--metrics)
   - [4.4 retraction: kill](#44-retraction-kill)
   - [4.5 hosting: host / unhost](#45-hosting-host--unhost)
   - [4.6 limits: message size, queue, hold time](#46-limits-message-size-queue-hold-time)
   - [4.7 author classes](#47-author-classes)
5. [Direct messaging](#5-direct-messaging)
6. [Mesh introspection + events](#6-mesh-introspection--events)
7. [Envelopes + verification](#7-envelopes--verification)
8. [Errors](#8-errors)
9. [Persistence](#9-persistence)

### Standard library (`@axona/protocol/std`)

- [S1. message](#s1-message)
- [S2. chunk](#s2-chunk)
- [S3. environment](#s3-environment)
- [S4. session](#s4-session)
- [S5. desktop](#s5-desktop)

### Transport + protocol surface

10. [Contracts](#10-contracts)
11. [Sim transport](#11-sim-transport)
12. [Web transport](#12-web-transport)
13. [Handshake](#13-handshake)
14. [Authenticated-identity handshake (axona/5)](#14-authenticated-identity-handshake-axona5)
15. [Bridge directory and bridge return](#15-bridge-directory-and-bridge-return)
16. [Low-level pub/sub builders](#16-low-level-pubsub-builders)

### Low-level utilities

17. [Ed25519 helpers](#17-ed25519-helpers)
18. [Hex / ID math](#18-hex--id-math)
19. [S2 geographic cells](#19-s2-geographic-cells)
20. [Region names](#20-region-names)
21. [Geo helpers](#21-geo-helpers)
22. [Proof-of-work scaffolding](#22-proof-of-work-scaffolding)
23. [Constants](#23-constants)

[Appendix: version history for migrators](#appendix-version-history-for-migrators)

---

## Application surface

## 1. Types referenced throughout

### `Identity` (node identity) {#identity-type}

Returned by `createNodeIdentity`. The connection keypair. Its public key and
its region form the node id.

```ts
{
  id:         string;       // 66-char lowercase hex (264-bit node id)
  pubkey:     Uint8Array;   // 32-byte Ed25519 public key
  pubkeyHex:  string;       // 64-char lowercase hex
  privateKey: CryptoKey;    // Web Crypto Ed25519 (browser and Node 20+)
  region:     { lat: number, lng: number, code?: number, name?: string };
                            // code and name only when minted with a region override
  createdAt:  number;       // ms epoch
  pow:        string;       // transport-role PoW nonce ('' at difficulty 0)
  sign(message: Uint8Array): Promise<Uint8Array>;
  verify(message: Uint8Array, signature: Uint8Array): Promise<boolean>;
}
```

The top byte of `id` is the region code for `(lat, lng)`. The other 256 bits
are `SHA-256(pubkey)`. A peer can claim only an id whose private key it holds.

A node id is NOT a durable name. It names one peer for as long as that peer
lives. A new peer has a new id. Never store one and never chain one to the
next.

### `AuthorIdentity` (authorship identity) {#author-identity-type}

Returned by `createAuthorIdentity`. A keypair only: no node id, no region. Its
public key is the Author ID.

```ts
{
  kind:       'author';
  authorId:   string;       // 64-char hex Author ID (== signerPubkey on the wire)
  pubkey:     Uint8Array;   // 32-byte Ed25519 public key
  pubkeyHex:  string;       // 64-char hex (same value as authorId)
  privateKey: CryptoKey;
  createdAt:  number;
  pow:        string;       // publish-role PoW nonce ('' at difficulty 0)
  sign(message: Uint8Array): Promise<Uint8Array>;
  verify(message: Uint8Array, signature: Uint8Array): Promise<boolean>;
}
```

You pass an `AuthorIdentity` (or `ANONYMOUS`) as `{ signWith }` to `peer.pub`,
and an `AuthorIdentity` to `peer.kill` and `peer.setAuthorClass`.

### `TopicDescriptor` (type) {#topic-descriptor-type}

```ts
{
  region?: string | number;   // 'eagle', '0x89', '137', or 137; omitted: the node's own region
  owner?:  string | null;     // 64-hex Author ID, or absent for an open topic
  name:    string;            // required, non-empty
  write?:  'open' | 'owner';  // defaults by owner presence (see §4.1)
}
```

### `Envelope` (type) {#envelope-type}

What a `peer.sub` handler receives and what `peer.pull` returns.

```ts
{
  msgId:         string;   // 64-char hex = sha256(canonical({ publisher, message }))
  seq:           number;   // see below
  ts:            number;   // ms epoch; see below
  topic:         TopicDescriptor;   // the SIGNED descriptor { region, owner, name, write }
  message:       any;      // your JSON-serializable payload
  signature?:    string;   // 'ed25519:<128 hex>'; present iff signed
  signerPubkey?: string;   // 64-char hex Author ID; present iff signed
  signerPow?:    string;   // publish-role PoW nonce; present iff signed ('' at difficulty 0)
}
```

`ts` and `seq` mean different things on the two read paths:

| Field | From `pull()` | In a `sub` handler |
|---|---|---|
| `ts` | the publisher's clock at publish, signed | the stamp the topic's root gave the message |
| `seq` | the publisher's own sequence number, signed | the root's counter for the topic, when the delivery carries one |

The root's stamp is the one ordering every subscriber agrees on. Order and
replay by `env.ts` from the handler. A gap in the handler's `env.seq` means a
message was missed.

> **Recency logic reads `env.ts`, never the clock at delivery.** A subscription
> with `since` replays history, so an envelope that ARRIVES now may have been
> published hours ago. A "last seen" feature that stamps arrival time marks
> every replayed author as present.

A handler receives two other row shapes on the same callback. Check for both
before reading `message`:

```ts
{ deleted: true, msgId: string, topic: null, ts: number, seq: number }      // a retraction
{ terminated: true, topic: string | null, generation: { root, epoch } | null,
  ts: number, seq: null }                                                   // the topic ended
```

A retraction is delivered only to a subscriber that already received the
message it retracts. `terminated` is described in §3.2.

If a holder delivers a body that does not parse as an envelope, the handler
receives `{ msgId, ts, seq, topic: null, message }` with the raw string as
`message`. A handler that reads `env.topic.name` must allow for `topic: null`.

### `Subscription` (type) {#subscription-type}

The handle returned by `peer.sub()`.

```ts
sub.id          // string, unique per subscription
sub.topicId     // string, 66-char hex topic ID
sub.topicName   // string: the descriptor's name, or '#' + the first 10 hex chars for a sub by ID
sub.stopped     // boolean
sub.stop()      // Promise<void>; cancels; idempotent
```

### `PeerId` / `TopicId` (types) {#id-types}

In the public API, peer IDs and topic IDs are 66-char lowercase hex strings.
The kernel holds them as `bigint`. Pass strings unless a signature says BigInt
(`peer.lookup`).

---

## 2. Identity

There are two factories. `createNodeIdentity` makes the connection key, which
has a place. `createAuthorIdentity` makes the publish key, which has none. A
peer holds one node identity and signs each publish with an author identity
supplied on that call.

### `createNodeIdentity({ lat, lng, extractable?, region? })` → `Promise<Identity>`

Generate a fresh Ed25519 keypair and the 264-bit node id derived from the
public key and the region.

| Param | Type | Notes |
|---|---|---|
| `lat` | `number` | required |
| `lng` | `number` | required |
| `extractable` | `boolean` | default `true`. Pass `false` for an identity that is never dumped, so the key cannot be exported. |
| `region` | `string \| number` | optional override of the id's top byte, by region name or code. `lat`/`lng` stay the node's location. The only way to mint an id in the system region `'bridge'`. |

A `fast` option also exists. It is refused on the production 264-bit keyspace
and is for simulators.

**Returns** an [`Identity`](#identity-type).

**Throws** `IdentityError`:

- `IDENTITY_INVALID_FORMAT`: `lat`/`lng` not numbers, or a `region` that does
  not resolve.
- `IDENTITY_KEYGEN_FAILED`: Ed25519 key generation failed.

```js
import { createNodeIdentity } from '@axona/protocol';

const node = await createNodeIdentity({ lat: 38.0, lng: -77.0 });
console.log(node.id);             // 66 hex chars
console.log(node.id.slice(0, 2)); // '89', the region byte
```

### `createAuthorIdentity({ persistAs?, store?, extractable? })` → `Promise<AuthorIdentity>`

Mint the authorship key, or load it if one was saved under `persistAs`.

| Param | Type | Notes |
|---|---|---|
| `persistAs` | `string` | storage key. Load the saved identity, or mint one and save it. Omit for an identity that lasts one session. |
| `store` | `{ get(key), set(key, value) }` | where to keep it. Defaults to browser `localStorage`. Both functions may be async. |
| `extractable` | `boolean` | default `true`. Forced `true` when `persistAs` is set. |

Three behaviours a caller must know:

- **Node has no `localStorage`.** With `persistAs` and no `store`, in Node, the
  call returns a fresh identity every time and saves nothing. It does not
  throw. Pass a `store`.
- **A saved identity that fails to load is replaced.** A corrupt or mismatched
  record is not reported. A new identity is minted and written over it.
- **A failed save is not reported.**

**Returns** an [`AuthorIdentity`](#author-identity-type).

**Throws** `IdentityError(IDENTITY_KEYGEN_FAILED)`.

```js
import { createAuthorIdentity } from '@axona/protocol';

const oneSession = await createAuthorIdentity();
const durable    = await createAuthorIdentity({ persistAs: 'me' });   // browser
console.log(durable.authorId);   // 64-hex Author ID; share this as `owner`
```

### `dumpIdentity(identity)` → `Promise<IdentityEnvelope>` *(advanced)*

Serialize a NODE identity to a JSON-safe envelope. The private key is exported
as base64 PKCS#8.

```js
const env = await dumpIdentity(node);
// { id, pubkey, privkey, region: { lat, lng }, createdAt, pow }
```

**Throws** `IdentityError(IDENTITY_LOAD_FAILED)` if the key cannot be exported.

A stored node identity is a stored node id. The kernel itself never stores one:
neither `persist` nor `snapshot()` carries it. An application that dumps a node
identity and reloads it keeps one address alive across sessions, which links
those sessions to each other and to a place.

### `loadIdentity(envelope)` → `Promise<Identity>` *(advanced)*

Inverse of `dumpIdentity`. Checks that the stored id matches the id derived
from the key and region, and that the private key matches the public key.

**Throws** `IdentityError`:

- `IDENTITY_INVALID_FORMAT`: malformed envelope, id mismatch, or key mismatch.
- `IDENTITY_LOAD_FAILED`: PKCS#8 import failed.

### `computeNodeId(pubkeyBytes, lat, lng, { regionCode }?)` → `Promise<string>` *(advanced)*
### `computeNodeIdBigInt(pubkeyBytes, lat, lng, { regionCode }?)` → `Promise<bigint>` *(advanced)*

Derive a node id from a raw 32-byte public key and a region. Used to check a
claimed node id. **Throws** `TypeError` if `pubkeyBytes` is not a 32-byte
`Uint8Array`, and `RangeError` for a `regionCode` that is neither a cell nor a
system region.

```js
const id = await computeNodeId(node.pubkey, 38.0, -77.0);
console.log(id === node.id);   // true
```

---

## 3. AxonaPeer construction + lifecycle

### 3.1 connect()

#### `connect(options)` → `Promise<{ peer, author, nodeIdentity, transport, status, disconnect }>`

The one bootstrap an application uses. It mints the node identity and, by
default, an author for the session. It builds the web transport, the node, the
routing domain and the peer. It starts the transport and the peer, waits for
the mesh, and integrates the node into its keyspace neighbourhood. It is
exported from the barrel and from `@axona/protocol/connect.js`.

```js
import { connect } from '@axona/protocol';

const { peer, author, status, disconnect } = await connect({
  bridge:   'wss://testnet.axona.net',
  location: { lat: 38, lng: -77 },
});
```

**In Node, install `node-datachannel` first.** Node has no WebRTC. `connect()`
loads `node-datachannel/polyfill` when `globalThis.RTCPeerConnection` is
missing and throws a `TypeError` naming the package if the import fails. The
kernel lists the package as a development dependency only, so
`npm install node-datachannel` is the application's step.

`connect()` reads these options and no others. An option not in this table is
ignored without an error.

| Option | Type | Default | Notes |
|---|---|---|---|
| `bridge` | `string` | none | `wss://` bridge URL. Required unless `transport` is injected. |
| `location` | `{ lat, lng }` | none | The node's location. Required unless `nodeIdentity` is injected. |
| `author` | `true \| string \| AuthorIdentity \| false` | `true` | `true`: an author for this session. A string: `createAuthorIdentity({ persistAs })` with that key and the default store (see §2 for Node). An identity: used as given. `false`: none; the result's `author` is `null`. |
| `k` | `number` | `20` | Routing closest-set size. |
| `ready` | `object \| false` | `{}` | Options for `peer.ready()`. `false` skips the mesh wait and the mesh check. |
| `allowBridgeOnly` | `boolean` | `false` | Accept a node that reached the bridge and no peer. |
| `signal` | `AbortSignal` | none | Cancels this connect. |
| `transport` | `Transport` | none | Inject a transport. The web transport is then not loaded. |
| `nodeIdentity` | `Identity` | none | Inject a node identity. |
| `web` | `object` | `{}` | Extra options for the `webTransport` factory (§12). |
| `frameRegistry` | `boolean` | `false` | A kernel diagnostic. Leave it unset. |

`domain`, `persist`, `rootReplicas`, `maxPublishBytes` and `synaptomeMaintain`
are NOT `connect()` options. Earlier editions of this reference listed them.

**The result:**

| Field | Meaning |
|---|---|
| `peer` | the started `AxonaPeer` |
| `author` | the author identity, or `null` |
| `nodeIdentity` | the node identity in use |
| `transport` | the transport in use |
| `status` | `{ ready, peers, ms, reason, initialBridgeOnly }`, or `null` when `ready: false` |
| `disconnect()` | `peer.leave()`, then `peer.stop()`, then `transport.stop()`. Errors are swallowed. Returns nothing. To read the leave report, call `peer.leave()` yourself (§3.2). |

`status.peers` is the routing table's size. `status.initialBridgeOnly` is a
reading taken once, at connect time. It never updates. Do not use it to watch
the mesh at runtime; read `transport.meshBoundCount()`. A managed session
(§S4) does NOT do this for you. It reacts to the ENVIRONMENT: a hidden or
frozen page, an offline network, a sleep, runtime stress. It does not watch
whether the mesh links are alive. A visible, online page whose links have all
closed is the application's to notice.

**One deadline.** `ready.timeoutMs` (default 10,000 ms) is one deadline for two
waits: the routing table warming up, and the first live WebRTC channel. If the
first wait ends early, the second has what is left.

**`connect()` rejects.** These are the cases:

| When | Error |
|---|---|
| `location` missing or malformed, and no `nodeIdentity` | `TypeError` |
| `bridge` missing, and no `transport` | `TypeError` |
| Node without a WebRTC implementation | `TypeError` |
| `signal` already aborted, or aborted during the connect | `Error` with `name: 'AbortError'`, `code: 'ABORT_ERR'` |
| the deadline passed with ZERO live WebRTC channels, and `allowBridgeOnly` is false | `MeshUnreachableError`, `code: 'MESH_UNREACHABLE'`, `context: { peers, synapses, ms, reason, bridge }` |
| the transport or the peer failed to start | that error |

The mesh check counts live authenticated WebRTC channels
(`transport.meshBoundCount()`), not routing-table entries. The threshold is
zero. On a transport that cannot count channels, the check reads
`status.peers`. With `ready: false` there is no check at all.

A network that blocks WebRTC produces `MESH_UNREACHABLE` on every attempt. Pass
`allowBridgeOnly: true` to run anyway. The peer then has no mesh until a
channel forms, `status.initialBridgeOnly` is `true`, and a `warn` log row
`bridge-only` is emitted.

**Every error says what it left behind.** `connect()` builds a transport and a
peer. If it throws, it closes them first and reports the result on the error:

| Property | Meaning |
|---|---|
| `allocated` | `false`: nothing was built. `true`: a transport and peer were built. |
| `closed` | `true`: nothing is left running. `false`: the transport did not confirm its stop. |
| `closeError` | present when `closed` is `false`: why |
| `cleanup()` | present when `closed` is `false`: asks again. Resolves `{ closed: true }` or `{ closed: false, closeError }`. |

Read `closed` before you dial a replacement. A caller that ignores it can run
two transports side by side. If an error object cannot take properties, a new
`Error` carrying them is thrown with the original as its `cause`.

```js
const ac = new AbortController();
try {
  const { peer } = await connect({ bridge, location, signal: ac.signal });
} catch (err) {
  if (err.code === 'MESH_UNREACHABLE') { /* WebRTC blocked: offer allowBridgeOnly */ }
  if (err.closed === false) await err.cleanup();     // do not dial again until this says closed
}
```

After `connect()` has resolved, the signal does nothing.

### 3.2 Lifecycle: leaving and returning

A node can leave on purpose and come back as a new node. The pieces are
`connect()` with `signal`, `peer.ready()`, `peer.leave()` and its report,
`peer.closeUrgent()`, `peer.nodeId` and `peer.isSeated()`. The managed session
in the standard library (§S4) is built on them and is what most applications
should use.

What this is NOT: a reconnect that keeps the old node id. The node that returns
is a new one.

#### `peer.nodeId` → `string | null`

This node's id as 66-char hex, or `null` if the node has none. A getter.

#### `peer.leave({ drain?, notify?, timeoutMs?, hardDeadlineMs? })` → `Promise<report>`

The orderly exit. In order: wait for in-flight publishes and kills to confirm,
hand each rooted topic's history to its heir, step down from child roles, tell
every peer, stop the pub/sub machinery, flush persistence, stop the transport.

| Option | Type | Default | Notes |
|---|---|---|---|
| `drain` | `boolean` | `true` | Wait for pending publishes and kills. The wait ends early when nothing is pending, or when nothing has confirmed for 1,500 ms. |
| `notify` | `boolean` | `true` | Send `peer-leaving` to every peer, bounded by the smaller of `timeoutMs` and 2,000 ms. |
| `timeoutMs` | `number` | `5000` | Bound on the drain. Also the floor of the handoff's bound. |
| `hardDeadlineMs` | `number` | none | ONE budget shared by the waits on the wire: the drain, the handoff and the announcement. NOT a promise that nothing is sent after it; see below. |

Without `hardDeadlineMs` the handoff is bounded by the larger of `timeoutMs`
and `2,000 ms + 100 ms per role`, the second capped at 60,000 ms. With it, every step
draws on what is left of the one deadline.

What the code does once the budget is spent: the drain is skipped, a handoff
not yet begun is not begun and reports `'partial-timeout'`, a handoff cut off
is told to end and starts no further lookup, send or wait, and the
announcement is skipped. The step-down from child roles is NOT gated on the
budget. It runs once, synchronously, after the handoff. For each topic this
node relays to readers as a child, with a reachable parent, it sends a REHOME
to each reader and an UNSUB to the parent. Those frames can go out after the
deadline has passed. `report.steppedDown` counts them.

`hardDeadlineMs` does NOT bound the local teardown that follows: the
persistence flush and the transport's own stop. `leave()` resolves when the
transport has stopped. It never rejects for a transport that will not stop; it
reports it.

**The report:**

| Field | Meaning |
|---|---|
| `handoff` | `'none'` (no roles), `'completed'`, `'partial-timeout'` (cut off by its bound), `'failed'` (it threw), `'not-started'` (the peer was not started) |
| `rolesAtStart` | topic roles held when `leave()` began |
| `notifySent` | whether the announcement was attempted |
| `hardDeadlineMs` | the value given, or `null` |
| `wireMs` | when the wire work ended, in ms from the call |
| `closed` | `true` when the transport's stop resolved |
| `elapsedMs` | when the close finished |
| `handoffError` | present when `handoff` is `'failed'` |
| `closeError` | present when `closed` is `false` |
| `steppedDown` | `{ stepped, rehomeSent }` when the node stepped down from child roles. A REHOME sent is an attempt. It does not count a reader that reattached. |

A peer that was never started returns
`{ handoff: 'not-started', rolesAtStart: 0, notifySent: false }` and nothing
else.

```js
const report = await peer.leave({ hardDeadlineMs: 1500 });
if (report.closed !== true) await peer.closeUrgent();
```

#### `peer.closeUrgent()` → `Promise<report>`

Close locally, now. Nothing is sent: no drain, no handoff, no announcement. Use
it when the sockets are already dead or about to be: a page freeze, an offline
event, a wake from sleep.

Every pending `pull` settles (`pullOutcome` resolves `{ kind: 'aborted' }`,
`pull` resolves `null`). The pub/sub machinery, the peer and the transport
stop. It never throws.

```ts
{ handoff: 'skipped-urgent', rolesAtStart: number, pullsAborted: number,
  closed: boolean, closeError?: string, elapsedMs: number }
```

Calling it again asks the transport to stop again. That is the retry for a
`closed: false`.

#### `disconnect()` (from `connect()`)

`leave()` with defaults, then `stop()`, then `transport.stop()`, each in its
own `try`. It returns nothing, so it cannot tell you whether the transport
stopped.

#### `peer.ready({ minPeers?, timeoutMs?, stableMs?, pollMs?, signal? })` → `Promise<{ ready, peers, ms, reason }>`

Wait for the routing table to warm up. `connect()` calls it for you.

| Option | Type | Default | Notes |
|---|---|---|---|
| `minPeers` | `number` | `4` | Resolve `ready: true` when the routing table reaches this size. |
| `timeoutMs` | `number` | `10000` | On expiry, resolve with `ready` = (peers > 0). |
| `stableMs` | `number` | `1500` | Below `minPeers`, above zero and unchanged this long: resolve `ready: true`. |
| `pollMs` | `number` | `150` | Poll interval. |
| `signal` | `AbortSignal` | none | Ends the wait at once. |

`reason` is one of:

| `reason` | `ready` | Meaning |
|---|---|---|
| `'minPeers'` | `true` | the table reached `minPeers` |
| `'stable'` | `true` | a non-zero table stopped growing |
| `'timeout'` | peers > 0 | the budget ran out |
| `'aborted'` | `false` | `signal` aborted |
| `'stopped'` | `false` | the peer was closed during the wait |

It never rejects. `peers` counts routing-table entries, which can include the
bridge. It is not a count of live channels.

#### `peer.isSeated(topic)` → `Promise<boolean>`

Is this peer served on `topic`, now? `topic` is a descriptor or a 66-hex ID.

It is `false` when this peer has no subscription to the topic. Otherwise it is
`true` when this node is the topic's root, or when an upstream holder has
answered this node's own subscribe request and the attachment is committed. It
never throws; a topic that will not resolve is `false`.

`sub()` resolving is NOT the same thing. `sub()` resolves when the request has
been sent.

`true` proves a subscription seat. It does NOT prove the application has
processed replay up to its own checkpoint.

#### What a terminated topic delivers

A topic ends when nothing wants it: its root holds no message and has had no
subscriber for the drop window (180,000 ms). The root tells its holders, and
each reader's kernel ends that reader's subscription. This is on by default.

The handler receives ONE row and the subscription stops:

```js
await peer.sub(topic, (env) => {
  if (env.terminated) { /* this subscription is over; sub.stopped is true */ return; }
  if (env.deleted)    { dropFromUI(env.msgId); return; }
  render(env.message);
});
```

Ended, not paused. An application that still wants the topic calls `sub()`
again, which forms the topic's next generation. A handler that guards only
`env.deleted` will read `env.message` as `undefined` on this row.

A subscription made with `{ standing: true }` asks holders to keep an empty
root alive (§4.2).

### 3.3 Building a peer by hand

`connect()` composes the constructors and calls below. They are documented for
transport authors, simulators and tests. An application has no reason to use
them.

If you do build a peer by hand, call `peer.integrate()` after `start()` and
`ready()`. A node that skips it is known to few neighbours and can end up the
only root of its own topics.

#### `new AxonaPeer({ node, domain, transport, nodeIdentity, ... })`

| Option | Type | Notes |
|---|---|---|
| `node` | `NeuronNode` | **required**. The per-node state object. |
| `domain` | `AxonaDomain` | shared routing parameters. `domain` or `engine` is required. |
| `engine` | `object` | simulator engine; an alternative to `domain` in sims and tests. |
| `nodeIdentity` | `Identity` | the connection key. It never signs a publish. |
| `transport` | `Transport` | the transport instance. |
| `axonaManager` | `AxonaManager` | a pre-built pub/sub manager. If omitted, one is built on first use. |
| `persist` | `PersistenceAdapter` | see §9. |
| `maxPublishBytes` | `number` | an application's own TIGHTER cap on the enveloped message, in string length units, clamped to 262,144. It cannot raise the frame limit (§4.6). Unset: no cap beyond the frame. |
| `synaptomeMaintain` | `boolean \| object` | opt into periodic refill of the nearest-neighbour links. `true` uses `{ kNear: 5, intervalMs: 15000, maxPerTick: 3 }` plus fill parameters. Off by default. |
| `rootReplicas` | `number` | backup roots per topic. Unset: the kernel default. `0` disables. |
| `bridgeReturn` | `object \| false` | the periodic return to a bridge (§15). Unset: armed with the transport's own first bridge when the transport has one. `false` turns it off. |
| `bootstrapSample` | `boolean` | default `true`. `false` stops the node dialing ids a bridge offers in its peer list. |

The constructor also accepts `admissionGate`, `presence`, `attemptGuard`,
`frameRegistry`, `mergeCapable`, `directMessageTypes` and
`enforceDirectMessageTypes`. They are infrastructure and diagnostic options
used by the relay, the bridge and the kernel's own tests.

`replayCacheSize` is NOT an `AxonaPeer` option. It is an `AxonaManager`
constructor option, reachable only by building the manager yourself.

**Throws** plain `Error` if `node` is missing or neither `engine` nor `domain`
is given, and `TypeError` for an out-of-range `bridgeReturn` value.

```js
import { AxonaPeer, AxonaDomain, NeuronNode, createNodeIdentity } from '@axona/protocol';

const identity = await createNodeIdentity({ lat: 38, lng: -77 });
const node     = new NeuronNode({ id: identity.id, lat: 38, lng: -77 });
node.transport = transport;                      // connect() sets this too
const peer = new AxonaPeer({ nodeIdentity: identity, domain: new AxonaDomain({ k: 20 }), node, transport });

await transport.start(identity.id);
await peer.start();
await peer.ready();
await peer.integrate();
```

#### `peer.start()` → `Promise<void>`

Install the routing handlers and event hooks. If `persist` is wired, load the
saved routing table and subscription list (§9). Idempotent.

#### `peer.integrate({ K?, concurrency? })` → `Promise<number>`

Find this node's own keyspace neighbourhood and open channels to it, so that
neighbours learn the node. `K` defaults to the domain's `k`; `concurrency`
defaults to 8. Resolves the number of channels opened. Never throws. Safe to
call again after a disruption.

#### `peer.stop()` → `Promise<void>`

Release listeners and timers, stop the pub/sub machinery, flush persistence. It
does NOT stop the transport and sends nothing. Idempotent. To leave the
network, use `leave()` or `closeUrgent()`.

#### `peer.join(sponsor?)` → `Promise<void>`

Start the peer if needed, start the transport, and integrate. With a `sponsor`
(66-char hex node id), open a channel to it first and seed the routing table
with it.

**Throws** `TransportError`:

- `TRANSPORT_NOT_STARTED`: `transport.start` failed, or `sponsor` is not
  66-char hex.
- `TRANSPORT_PEER_UNREACHABLE`: the sponsor is not reachable.

#### `peer.getNodeId()` → `bigint | string`

Whatever `node.id` holds: a BigInt on a node built by `NeuronNode`. For the hex
form use `peer.nodeId`.

#### `peer.snapshot()` → `Promise<object>`

Serialize what the peer knows to a JSON-safe object:

```ts
{
  formatVersion: '1.0',
  snapshotAt:    number,
  wireVersion:   string,
  synaptome:     Array<{ peerId, weight, latency, stratum, addedBy }>,
  subscriptions: Array<{ topic: string, since, standing: boolean }>,
}
```

It carries NO identity. There is no key and no node id in it.

`subscriptions[].topic` is the subscription's `topicName`: the descriptor's
`name`, or `'#…'` for a subscription by ID. It is not a descriptor and not a
topic ID. A name alone cannot be passed to `sub()`. An application that wants
to re-subscribe after a restart keeps its own descriptors.

#### `AxonaPeer.fromSnapshot(state, { engine, node, axonaManager, transport, nodeIdentity })` → `Promise<AxonaPeer>` *(static)*

Build a peer with the snapshot's routing table loaded and its subscription list
at `peer.pendingSubscriptions`. The transport is not started.

It reads the five options named above. It does NOT read `domain`. The caller
supplies a fresh `nodeIdentity`; an `identity` field in an old snapshot is
ignored. With no `engine` the peer gets a placeholder that carries no routing
parameters. Treat this as a simulator and test facility.

**Throws** `TypeError` if `state` is not an object and `RangeError` if
`formatVersion` is not `'1.0'`.

---

## 4. Pub/sub

### 4.1 Topic addressing

A topic is a small descriptor. The topic ID is a hash of the descriptor with a
one-byte region prefix:

```
topicId = regionByte || SHA-256(canonical({ owner, name, write }))   // 33 bytes = 66 hex chars
```

| Field | Meaning |
|---|---|
| `region` | a region; becomes the leading byte of the ID |
| `owner` | an Author ID (a publish key), or absent |
| `name` | the label: `"lobby"`, `"profile"` |
| `write` | `"open"` or `"owner"`; defaults by whether `owner` is set |

Anyone who knows the fields computes the same ID. There is no registry.

**`region` accepts a name, a hex string, a decimal string or a number.** Region
names are animal names (§20).

```js
{ region: 'eagle', name: 'lobby' }   // name
{ region: '0x89',  name: 'lobby' }   // hex string   \  the same topic ID
{ region: 137,     name: 'lobby' }   // number       /  (leading byte 0x89)
```

`'useast'` still resolves to `0x89`, as an alias. Not every old name does:
`'eucentral'` resolves to nothing. A region is folded to one of 84 canonical
regions before the ID is computed, so an ocean cell and its nearest populated
region give the same leading byte.

Omit `region` and a peer uses its own node's region. The system region
`'bridge'` (`0xFF`) holds one topic only, the open bridge directory; any other
descriptor naming it is refused.

**A topic is served only by nodes in its own region.** This is on by default.
The consequences are in §4.2 (`REGION_UNPOPULATED`) and §4.5 (`host`).

**`write` defaults by whether there is an `owner`:**

| Descriptor | Resolved `write` | Meaning |
|---|---|---|
| `{ region, name }` | `open` | anyone publishes |
| `{ region, owner, name }` | `owner` | only the owner publishes |
| `{ region, owner, name, write: 'owner' }` | `owner` | the same ID as the row above |
| `{ region, owner, name, write: 'open' }` | `open` | named after an owner, anyone publishes |
| `{ region, name, write: 'owner' }` | `open` | no owner, so `write` is ignored |

**Share the ID for reading; share the descriptor for writing.** `sub`, `unsub`,
`pull`, `pullOutcome`, `metrics` and `isSeated` accept the 66-hex ID or a
descriptor. `pub`, `kill` and `host(topic)` need the descriptor. A hash cannot
reveal its owner, so the ID alone cannot prove who may write.

#### `deriveTopicId(descriptor, selfRegion?)` → `Promise<string>`

The 66-hex topic ID for a descriptor. This is what you hand to a reader.

| Param | Type | Notes |
|---|---|---|
| `descriptor` | `TopicDescriptor` | `{ region?, owner?, name, write? }` |
| `selfRegion` | `string \| number` | the region to use when the descriptor names none |

```js
import { deriveTopicId } from '@axona/protocol';

const lobbyId = await deriveTopicId({ region: 'eagle', name: 'lobby' });
const feedId  = await deriveTopicId({ region: 'eagle', owner: me.authorId, name: 'profile' });
```

**Throws** `TypeError` (empty `name`) and `RangeError` (unknown region, bad
`owner` format, bad `write`, no region and no `selfRegion`, or a system region
with any topic but the bridge directory).

#### `deriveTopicIdBig(descriptor, selfRegion?)` → `Promise<bigint>`

The BigInt form. Same parameters and errors.

#### `resolveTopic(descriptor, selfRegion?)` → `Promise<object>` *(advanced)*

The normalized descriptor plus the ID.

```js
const r = await resolveTopic({ region: 'eagle', owner: me.authorId, name: 'profile' });
// { region: 137, owner: '<64-hex>', name: 'profile', write: 'owner', topicId: '89…' }
```

#### `canonical(value)` → `string` *(advanced)*

A stable JSON encoding with object keys sorted at every level. The basis of
`msgId` and of every signature.

#### `sha256Hex(input)` → `Promise<string>` *(advanced)*

SHA-256 of a string or `Uint8Array`, as lowercase hex.

### 4.2 publish / subscribe

#### `peer.pub(topic, message, { signWith })` → `Promise<string>`

Publish one message. **Returns** the 64-char hex `msgId`.

| Arg | Type | Notes |
|---|---|---|
| `topic` | `TopicDescriptor` | must be a descriptor. A bare ID is rejected. |
| `message` | `any` | JSON-serializable. |
| `opts.signWith` | `AuthorIdentity \| ANONYMOUS` | **required**. There is no default author. |

```js
import { connect, ANONYMOUS } from '@axona/protocol';
const { peer, author } = await connect({ bridge, location });

const id = await peer.pub({ region: 'eagle', name: 'lobby' }, { text: 'hi' }, { signWith: author });
await peer.pub({ region: 'eagle', name: 'lobby' }, 'unsigned', { signWith: ANONYMOUS });
```

Authorship is per call. One peer serves any number of authors by varying
`signWith`. Switching the active user of an application never needs a new peer.

`msgId` is a hash of the author and the message. It does not include time.
Publishing the same message under the same author gives the same `msgId`. Put a
nonce in the message if two identical sends must be distinct.

**What resolving means.** `pub()` resolves when the message has been handed to
the routing layer. There is NO delivery acknowledgement to the publisher. Two
mechanisms cover the gap. A node with fewer than 8 neighbours re-sends its
publish 5 times at 200 ms and 5 more at 400 ms. Any node keeps a recent publish
for 30 s and re-sends it up to 6 times until it sees its own `msgId` arrive,
which happens only if it also subscribes to the topic.

**Maximum size.** One message must fit one wire frame: at most 61,440 UTF-8
bytes for the signed envelope as it rides in the frame. See §4.6. For anything
larger use `publishChunkedBytes` (§S2).

**Throws** `PublishError`:

| Code | When |
|---|---|
| `PUBLISH_INVALID_TOPIC` | a bare ID, a non-object, an empty `name`, an unknown region, a bad `owner` or `write` |
| `TOPIC_REGION_REQUIRED` | no region named and the peer has no node region |
| `REGION_UNPOPULATED` | this node found no live node in the topic's region (below) |
| `PUBLISH_NO_PUBLISH_IDENTITY` | no `signWith` |
| `PUBLISH_SIGN_FAILED` | `signWith` lacks `privateKey` or `pubkeyHex`, or signing failed |
| `WRITE_POLICY_VIOLATION` | owner-only topic, and the signer is not the owner |
| `PUBLISH_INVALID_MESSAGE` | the message is not JSON-serializable |
| `PUBLISH_PAYLOAD_TOO_LARGE` | over the frame limit, or over the application's own `maxPublishBytes`. `context` carries `size` and `max`, and for the frame limit `bodyBytes`. |

**`REGION_UNPOPULATED`.** A topic is served only by nodes in its own region, so
`pub`, `sub`, `pull` and `pullOutcome` check first that such a node exists. A
node in the topic's own region never refuses. Any other node needs evidence of
a live node there: an open channel to one, or a routed walk toward the topic
that one of them answered. The error is thrown only when a walk ran to its end
and no node in the region took it. A node with no open channel, a walk that
failed or timed out (3,000 ms), or a walk cut short does not refuse. A verdict
is reused for 5 s.

It is NOT proof the region is empty. It is what this node's channels and its
walk reached. The application may choose another region or try again later.
`context` is `{ topicRegion, selfRegion }`. The class is `PublishError` from
`pub`, `SubscribeError` from `sub`, `PullError` from `pull` and `pullOutcome`.

#### `peer.sub(topic, handler, { since?, standing? })` → `Promise<Subscription>`

Subscribe. `handler` is called with an [`Envelope`](#envelope-type), a
retraction row or a terminated row (§1).

| Arg | Type | Notes |
|---|---|---|
| `topic` | `TopicDescriptor \| string` | a descriptor or a 66-hex topic ID |
| `handler` | `(row) => void` | an error thrown by the handler is swallowed |
| `opts.since` | `'all' \| 'latest' \| number` | replay control (below) |
| `opts.standing` | `boolean` | ask holders to keep the topic's root alive while idle (below) |

**`since` modes:**

| `since` | What you get |
|---|---|
| omitted | future messages only |
| `'latest'` | the newest cached message, then future messages |
| `'all'` | everything in the replay cache, then future messages |
| a number | messages whose root stamp is above it (ms epoch), then future messages |

`'all'` also forgets what this peer already received on the topic, so a second
`sub(…, { since: 'all' })` delivers the history again.

**`standing`.** A topic with no message and no subscriber ends after the drop
window (§3.2). `{ standing: true }` asks for a lease that keeps the empty root:
6 hours from each renewal, and at most 24 hours at the root. Holders honour the
lease only when run with the standing-lease option armed
(`STANDING_LEASE=1` in the node's environment). It is OFF by default at
4.176.1, so on a default node the option changes nothing. `snapshot()` records
it.

A publisher's own messages come back to its own subscription. Filter on
`env.signerPubkey` if the UI should hide them.

**Returns** a [`Subscription`](#subscription-type). It resolves when the
request has been sent, not when a holder has answered (see `isSeated`).

```js
const sub = await peer.sub({ region: 'eagle', name: 'lobby' }, (env) => {
  if (env.terminated) return;
  if (env.deleted) { dropFromUI(env.msgId); return; }
  console.log(env.signerPubkey, env.message);
}, { since: 'all' });

const sub2 = await peer.sub(lobbyId, onMsg, { since: 'latest' });   // by shared ID

await sub.stop();
```

**Throws:**

| Class | Code | When |
|---|---|---|
| `SubscribeError` | `SUBSCRIBE_HANDLER_MISSING` | `handler` is not a function |
| `PublishError` | `PUBLISH_INVALID_TOPIC` | a string that is not a 66-hex ID, or a bad descriptor |
| `PublishError` | `TOPIC_REGION_REQUIRED` | a descriptor with no region, on a peer with no node region |
| `SubscribeError` | `REGION_UNPOPULATED` | see above |
| `SubscribeError` | `SUBSCRIBE_INVALID_TOPIC` | a `since` value that is none of the four forms |

#### `peer.unsub(topic)` → `Promise<{ ok, removed }>`

Stop EVERY local subscription this peer holds for the topic. When the last one
goes, the network unsubscribe is sent. Takes a descriptor or a 66-hex ID.
Returns `{ ok: true, removed: 0 }` for a topic the peer is not on.

To stop one subscription and leave the others, call that handle's `stop()`.

```js
const { removed } = await peer.unsub({ region: 'eagle', name: 'lobby' });
await peer.unsub(topicId);
```

### 4.3 pull / pullOutcome / metrics

#### `peer.pull(msgId, { topic, timeoutMs? })` → `Promise<Envelope | null>`

Fetch one message from the topic's replay cache.

| Arg | Type | Notes |
|---|---|---|
| `msgId` | `string \| null` | 64-char hex, or `null`/omitted for the topic's newest message |
| `opts.topic` | `TopicDescriptor \| string` | descriptor or 66-hex ID |
| `opts.timeoutMs` | `number` | default `1000` |

`null` means one of three things: a holder answered and has nothing, nobody
answered in time, or a reply would not parse. `pull` cannot tell you which. Use
`pullOutcome` when the difference matters.

A pull is answered by the first holder of the topic that the request reaches,
not always the root.

- `pull(msgId)` is exact. The ID is a hash of the content, so any copy is the
  copy.
- `pull(null)` returns the newest message THAT holder has. It can be behind the
  root's newest for a moment.

A killed message is not in any holder's cache, so a pull does not return it. A
pull does NOT extend a message's hold time.

The envelope from `pull` is the stored one, with the publisher's signed `ts`
and `seq` (§1).

```js
const env    = await peer.pull(msgId, { topic: feedId });
const latest = await peer.pull(null,  { topic: feedId });
```

**Throws** `PullError`: `PULL_INVALID_MSGID` (a non-null `msgId` that is not a
64-char string), `PULL_AXONS_UNREACHABLE` (the pub/sub manager cannot serve
pulls), `REGION_UNPOPULATED`. Topic errors are `PublishError` as in `sub`.

#### `peer.pullOutcome(msgId, { topic, timeoutMs? })` → `Promise<outcome>`

The same read, with the outcome tagged.

| Outcome | Meaning |
|---|---|
| `{ kind: 'response', envelope }` | a holder answered and holds this |
| `{ kind: 'response', envelope: null }` | a holder answered and holds nothing |
| `{ kind: 'timeout', timeoutMs }` | nobody answered in time |
| `{ kind: 'invalid-response', reason }` | a reply arrived and would not parse |
| `{ kind: 'aborted' }` | the peer was closed by `closeUrgent()` while the pull was pending |

`envelope: null` is ONE holder's answer. It is not proof the network holds
nothing.

```js
const o = await peer.pullOutcome(null, { topic: feedId, timeoutMs: 2000 });
if (o.kind === 'timeout') retryLater();
else if (o.kind === 'response' && o.envelope === null) showEmpty();
```

Same arguments and the same errors as `pull`, except that it never throws
`PULL_AXONS_UNREACHABLE`.

#### `peer.metrics(topic, { timeoutMs? })` → `Promise<metricsObj>`

One read of a topic's published counts. It subscribes to the topic's metric
topic for `timeoutMs` (default 1,500 ms), collects one snapshot per reporting
root, and combines them.

Metrics are published on demand. Subscribing to `metricTopic(T)` sends a lease
toward the root of `T`. While the lease is fresh, every node that roots `T`
publishes a snapshot every 20 s. The lease lapses 70 s after the last metric
subscriber stops renewing. Owned topics' metrics are as public as open ones.

```ts
{
  current_count: number;       // messages held now; max across reporting roots
  seq:           number;       // the root's event counter, kills included; max
  subscribers:   number;       // summed: each root reports its own subscribers
  bytes:         number;       // cached envelope bytes; max
  publishes:     number;       // distinct messages ever cached at a root, kills excluded; max
  ts:            number|null;  // the newest snapshot's timestamp
  signer:        string|null;  // the newest snapshot's signerPubkey, if it had one
  cohortSize:    number;       // how many distinct roots reported
  stale:         boolean;      // true: no snapshot arrived in the window
}
```

> **Read `stale` before the counters.** `stale: true` comes with every counter
> at 0, `cohortSize: 0` and `ts: null`. It means nothing reported. It does NOT
> mean the topic is empty. It is also what `metrics()` returns when its internal
> subscribe fails, for example with `REGION_UNPOPULATED`: the call does not
> throw for that.

All values are advisory. The metric topic is open, so anyone may publish to it,
and snapshots are published unsigned by the kernel.

**When the first snapshot comes.** A root that the demand reaches publishes one
snapshot at once, unless it published inside the last 20 s (`METRICS_PUB_MS`);
then the next one waits out that cycle. A subscriber to the metric topic with
`since: 'latest'` gets the cached snapshot in the meantime. If no snapshot
lands inside the 1,500 ms default window, `metrics()` returns `stale: true`.
Call again, pass a wider `timeoutMs` (25,000 ms spans one cycle), or subscribe
to the metric topic yourself.

A result may come from cache. `metrics()` reads the metric topic with
`since: 'all'`, so a snapshot published before the call is counted and `stale`
is `false`. Check `ts`: it is the root's clock when it took the newest snapshot
in the result.

Two notes in the source disagree about a cold topic. The comment above
`metrics()` says the first snapshot arrives about 2 to 20 s after demand; the
handler that receives the demand publishes immediately and its comment dates
that to v4.16.1, when the reply was measured at about 0.3 s on testnet. The
code follows the handler. Neither figure was re-measured at 4.176.1.

```js
const m = await peer.metrics({ region: 'eagle', name: 'lobby' });
if (!m.stale) console.log(`${m.subscribers} subscribers, ${m.current_count} held, ${m.cohortSize} roots`);
```

**Throws** `PublishError(PUBLISH_INVALID_TOPIC)` for a bad topic.

#### `metricTopic(dataTopicId)` → `TopicDescriptor`

The open metric topic for a data topic: `{ region, name: 'axona:metric:' + id }`.
Pass the 66-hex ID, not the descriptor. **Throws** `Error` for anything else.

For a live view, subscribe to it yourself. Your subscription is what turns
publishing on.

```js
import { deriveTopicId, metricTopic } from '@axona/protocol';

const id = await deriveTopicId({ region: 'eagle', name: 'lobby' });
await peer.sub(metricTopic(id), (env) => {
  if (env.terminated || env.deleted) return;
  const m = typeof env.message === 'string' ? JSON.parse(env.message) : env.message;
  render(m.subscribers, m.current_count);
}, { since: 'latest' });
```

**A metric topic keeps only its newest snapshot.** Every holder drops the older
ones. `since: 'all'` gives the newest snapshot the answering holder has and
then the updates. It does NOT give a history. An application that wants a trend
records the updates itself.

Silence is unknown, not zero. Until the first snapshot arrives, do not render
"no activity".

| Symbol | Returns | Notes |
|---|---|---|
| `isMetricTopic(descriptorOrName)` | `boolean` | is this a metric topic |
| `isMetricTopicName(name)` | `boolean` | the name-prefix test |
| `dataTopicIdOf(descriptorOrName)` | `string \| null` | metric topic → data topic ID |
| `METRIC_NAMESPACE` | `string` | `'axona:metric:'` |

### 4.4 retraction: kill

#### `peer.kill(topic, msgId, { signWith })` → `Promise<{ ok: true }>`

Retract a message you published. The topic's holders accept the kill only if
its signer is the signer of the cached message. They drop the message, keep a
record of the retraction for 24 hours so that a late copy cannot bring it back,
and deliver a retraction row to subscribers that had received the message.

| Arg | Type | Notes |
|---|---|---|
| `topic` | `TopicDescriptor` | the topic the message was published to. Always the first argument. |
| `msgId` | `string` | **required**; the value `pub` returned |
| `opts.signWith` | `AuthorIdentity` | the SAME author key that published the message |

```js
const id = await peer.pub({ region: 'eagle', name: 'lobby' }, { text: 'oops' }, { signWith: author });
await peer.kill({ region: 'eagle', name: 'lobby' }, id, { signWith: author });
```

**It always resolves `{ ok: true }` once the kill is sent.** `ok` says the kill
was dispatched. It does NOT say a holder accepted it. A kill signed by the
wrong author is dropped by the holders and the caller is told nothing. There is
no `{ ok: false }`.

It is a request to holders, not a cryptographic un-send. A subscriber that
already has the text can keep it. A message published with `ANONYMOUS` has no
author and cannot be killed. An author may publish again a message it killed.

**Throws** `KillError`: `KILL_INVALID_MSGID` (not 64-char lowercase hex),
`KILL_SIGN_FAILED` (`signWith` missing or without `privateKey`/`pubkeyHex`, or
signing failed). A bad topic throws `PublishError(PUBLISH_INVALID_TOPIC)`.

> **`unpub` and `touch`.** `peer.unpub()` does not exist; it was removed in
> v4.3.0. `peer.touch(topic, msgId, { signWith })` is still a method. It checks
> its arguments, throws `TouchError` for a bad one, sends a frame and resolves
> `{ ok: true }`. The handler that receives the frame changes nothing. It
> extends no hold time. Do not call it. To keep a message past its hold,
> publish it again.

### 4.5 hosting: host / unhost

#### `peer.host(topic?, opts?)` → `Promise<{ ok, scope, topicId? }>`

Store and serve topics for other peers without subscribing. This is the relay
primitive. An application that wants to RECEIVE a topic calls `sub`.

- `peer.host()` hosts this node's own keyspace neighbourhood: whatever topics
  land near this node's id. Returns `{ ok: true, scope: 'keyspace' }`.
- `peer.host(topic)` hosts one topic, by descriptor. Returns
  `{ ok: true, scope: 'topic', topicId }`.

**`host(topic)` is decided by the node's ADDRESS.** Owning a topic, publishing
to it or caring about it is not a reason to host it. It throws `PublishError`:

| Code | When | `context` |
|---|---|---|
| `ROLE_OUT_OF_REGION` | the topic's region is not this node's region | `{ topicRegion, selfRegion }` |
| `HOST_NOT_IN_NEIGHBOURHOOD` | at least K other known nodes are closer to the topic than this node | `{ topicId, closerNodes, selfDistanceRank }` |

K is `max(3, (rootReplicas + 1) × 2)`: 6 with the default of 2 backup roots.
The neighbourhood test refuses only on positive evidence. A node that knows
fewer than K others, or whose lookup fails, is allowed.

Do NOT call `host(topic)` to "keep a topic alive" from an application. A node
far from the topic that hosts it becomes a second root that readers never
reach. Call `host()` with no argument on a relay.

**The hosted set lives in memory.** It is NOT written to the persistence
adapter. `host()` and `unhost()` hold for the life of the process, and a
restarted node hosts nothing until something calls `host()` again. On a peer
built with a `persist` adapter, the next flush after either call logs
`persist-namespace-unsupported` at error level (§8).

```js
await peer.host();     // a relay: serve whatever lands near me
```

#### `peer.unhost(topic?, opts?)` → `Promise<{ ok, scope }>`

`unhost()` turns off keyspace hosting. `unhost(topic)` drops one hosted topic.
Subscriptions are untouched.

#### `peer.rootedTopics()` → `Array<{ topicId, descriptor, current_count, seq, subscribers, bytes, … }>` *(infrastructure)*

The topics this node roots now, each with its descriptor (recovered from a
cached envelope, or `null` when the cache is empty) and locally computed
counts. Synchronous, no network. Returns `[]` when the peer has no pub/sub
manager.

### 4.6 limits: message size, queue, hold time

**Message size.** One published message must fit one 64 KiB wire frame, less a
4 KiB reserve for routing fields. The measure is UTF-8 bytes, taken on the
signed envelope serialized as a JSON string VALUE, which is how it rides in the
frame. The limit is 61,440 bytes (`WIRE_BODY_MAX`).

Three things come out of that budget before your payload: the envelope's own
fields (the signature, the key, the `msgId`, the topic descriptor), a second
round of JSON escaping for every quote and backslash, and up to three bytes per
character for non-Latin text. A string's `.length` reads up to three times low.
To measure what a message will cost:

```js
import { buildEnvelope, wireBodyBytes, WIRE_BODY_MAX } from '@axona/protocol';

const env  = await buildEnvelope({ topic: { region: 137, owner: null, name: 'lobby', write: 'open' },
                                   message, identity: author });
const fits = wireBodyBytes(JSON.stringify(env)) <= WIRE_BODY_MAX;
```

The 16 KiB, 15 KiB and 256 KB figures in earlier editions of this reference are
no longer the publish limit. 15 KiB survives as the chunk helper's default
chunk size (§S2).

| Export | Value | Meaning |
|---|---|---|
| `WIRE_FRAME_CEILING` | `65536` | the largest frame that carries one published message |
| `WIRE_FRAME_RESERVE` | `4096` | kept for the frame's own fields |
| `WIRE_BODY_MAX` | `61440` | what one message body may cost inside a frame |
| `WIRE_FRAME_TARGET` | `32768` | what the kernel packs its own multi-message frames to |
| `WIRE_PACK_BODY` | `28672` | entry bytes per packed frame |
| `utf8Bytes(s)` | `number` | UTF-8 bytes of a string |
| `wireBodyBytes(json)` | `number` | what a body costs inside a frame; exact |
| `wireStringBytes(s)` | `number` | the same count without building the string |
| `wireEntryBytes(e)` | `number` | what one cache entry costs in a packed frame; reads a few bytes high |
| `packWireParts(msgs, dels, firstBudget, budget, …)` | `Array<{ msgs, dels }>` | cuts one push into parts; kernel-internal use |

**Queue.** Each holder keeps at most 1,024 messages and 16 MiB per topic
(`CACHE_MAX`, `CACHE_BYTES` in `pubsub/constants.js`). Over either bound, the
oldest message is dropped first. A metric topic keeps one (§4.3).

**Hold time.** A message is held for 24 hours from the stamp its root gave it,
then dropped. Nothing extends the hold: not `pull`, not `touch`. There is no
48-hour ceiling; earlier editions named one.

**Per-publisher quota.** Earlier editions described a quota of one quarter of
an open topic's queue per publisher. No such quota was found in the 4.176.1
source.

### 4.7 author classes

A voluntary, signed statement of what kind of thing an AUTHOR is. It is NOT a
gate: the kernel never reads it before routing. A signature proves WHICH author
made the statement. It does not prove the statement is true.

The classes are `'human'`, `'agent'`, `'service'`, `'instrument'`, `'bridge'`
and `'relay'`. An author that has said nothing, or whose statement fails to
verify, reads as `'unstated'`. There is no default class.

The statement is published to the author's own owner-only topic
`{ region: 'useast', owner: authorId, name: 'axona:author-class' }`, so it can
be found from an Author ID alone. That topic lives in one fixed region (eagle,
`0x89`). Both calls below can therefore fail with `REGION_UNPOPULATED` on a
node that reaches no live node there.

#### `peer.setAuthorClass(cls, { signWith, operator?, operatorSignWith?, label? })` → `Promise<{ msgId, attestation }>`

| Option | Type | Notes |
|---|---|---|
| `cls` | `string` | one of the six classes |
| `signWith` | `AuthorIdentity` | **required**: the author being described, and the signer |
| `operator` | `string` | who runs this author; self-asserted, unverified |
| `operatorSignWith` | identity | an operator identity; attaches a countersignature and sets `operator` to its key |
| `label` | `string` | free text |

**Throws** `PublishError(PUBLISH_NO_PUBLISH_IDENTITY)` if `signWith` is not an
identity, `RangeError` for an unknown class, `TypeError` for a `signWith`
with no private key or a bad `operatorSignWith`, and anything `pub` throws.

#### `peer.getAuthorClass(authorId, { timeoutMs? })` → `Promise<object>`

`authorId` is the 64-hex Author ID, the `signerPubkey` of an envelope.
`timeoutMs` defaults to 1,000.

```ts
{ class, operator, operatorVerified, label, ts, author }          // a verified statement
{ class: 'unstated', operator: null, operatorVerified: false, reason? }   // anything else
```

`operatorVerified` is `true` only for a valid operator countersignature.
`'unstated'` covers a missing statement, an invalid one, and a pull that nobody
answered within `timeoutMs`. Render `'unstated'` as it is; do not hide it.

**Throws** `PullError(PULL_INVALID_MSGID)` if `authorId` is not a 64-char
string, and `PullError(REGION_UNPOPULATED)`.

```js
await peer.setAuthorClass('agent', { signWith: author, label: 'weather bot' });
const who = await peer.getAuthorClass(env.signerPubkey);
```

Resolve by the envelope's `signerPubkey`, never by a field inside the message
body.

#### Low-level

`authorClassTopic(authorId)`, `buildAuthorClass({ class, operator?, label?, ts?, signWith, operatorSignWith? })`,
`verifyAuthorClass(attestation, { expectedAuthor? })` → `{ ok: true, class, operator, operatorVerified, label, ts, author }` or `{ ok: false, reason }`,
and the constants `AUTHOR_CLASS_KIND` (`'axona:author-class:v1'`),
`AUTHOR_CLASS_NAME` (`'axona:author-class'`), `AUTHOR_CLASS_REGION`
(`'useast'`).

---

## 5. Direct messaging

Messages between two peers that already share a channel, outside pub/sub.
`targetId` is the 66-char hex node id. A node id lasts one session (§1), so a
direct address does too.

### `peer.send(targetId, message)` → `Promise<reply>`

Request and response. Resolves to whatever the recipient's `onMessage` handler
returns.

```js
const reply = await alice.send(bobIdHex, { kind: 'ping' });
```

**Throws** `TypeError` if `targetId` is not 66-char hex, `Error` if the peer has
no transport, and whatever the transport rejects with.

### `peer.notify(targetId, message)` → `Promise<void>`

One way. Resolves once the message is queued, not when it is delivered.

**Throws** `TypeError` if `targetId` is not 66-char hex.

### `peer.onMessage(handler)` → `void`

Register the one inbound handler. A second call REPLACES the first. The handler
is `(senderId, message) => reply | void`. Its return value resolves the
sender's `send()`; for a `notify()` it is discarded and a throw is swallowed.

```js
peer.onMessage(async (senderIdHex, message) => {
  if (message?.kind === 'ping') return { reply: 'pong' };
});
```

`senderId` is the sender as the transport authenticated it, in hex.

**Throws** `TypeError` if `handler` is not a function.

---

## 6. Mesh introspection + events

### `peer.peers()` → `string[]`

The routing table's members as 66-char hex. An entry is NOT proof of a live
channel: the table can hold an entry whose channel has closed. For the live
count read `transport.meshBoundCount()` on the web transport.

### `peer.onPeerJoin(handler)` → `() => void`

Fires when a peer is admitted to the routing table. The handler receives
`(peerIdHex, event)`. Returns an unsubscribe function.

### `peer.onPeerLeave(handler)` → `() => void`

Fires on eviction. Same signature.

### `peer.onEvent(handler)` → `() => void`

The lower-level event stream the two hooks above filter. Events are objects
with a `type`, for example `'peer-joined'`, `'peer-left'`,
`'lookup-completed'`.

### `peer.lookup(targetKey)` → `Promise<lookupResult | null>`

A routed walk toward `targetKey`, a BigInt.

```js
const r = await peer.lookup(BigInt('0x' + targetHex));
```

```ts
{
  found:   boolean,
  hops:    number,
  time:    number,          // ms
  path:    bigint[],
  stalled: boolean,         // no unvisited candidate was closer
  reason:  string | null,   // 'found', or why it failed: 'stalled', 'send-failed', 'node-down', 'walk-deadline', …
  fail:    object | null,   // detail when a send failed
  closest: any,             // the visited id nearest the target, or null
}
```

Returns `null` if the node is not alive.

### `peer.health()` → `healthObj`

A synchronous diagnostic reading. Cheap enough to poll.

```ts
{
  nodeId:            string,
  synaptomeSize:     number,
  degree:            object | null,
  peers:             string[],
  subscriptions:     number,                 // topics with a local subscription
  axonRoles:         Array<{
    topic, isRoot, nature, holder,
    subscribers,                             // number, or null when the row did not say
    children,                                // a count
    cacheSize,
    lastReplicaAt, lastReplicaAgeMs,         // null: never stamped
    backupOf,                                // the node a backup last took a replica from, or null
  }>,
  axonRolesComplete: boolean,                // false: the roles could not be read
  hosting:           { topics, subscriptions, backups, singletonRoots } | null,
  admission:         { roles, maxRoles, seated, saturated, neverRoot, graceRemainingMs,
                       refusals, reaped, lifetime, regionRoles, capacity } | null,
  rewarm:            object | null,
  wireVersion:       string | null,
  lookahead, servingCapable, perimeter, pex, noPath,   // kernel diagnostics; may be null
  started:           boolean,
  transport:         { boundCount, meshChannels, meshOpen, meshBound, bridgeState, signaling } | null,
  meshDegraded:      boolean,
}
```

**An empty `axonRoles` and a failed read look different.** `axonRoles: []` with
`axonRolesComplete: false` means the roles could not be read. It does NOT mean
there are none.

`backupOf` names the sender a backup reports. It does not prove that node is
still the root.

`hosting.singletonRoots` counts the topics for which this node holds the only
copy. An application can read it before leaving.

`admission.seated` is false for the first 90 s after the node joins, and while
it has no usable mesh neighbour. `admission.saturated` is true when either
pressure below reaches 0.6.

`admission.capacity` is measured:

| Field | Meaning |
|---|---|
| `roles`, `subscriptions`, `obligations` | inventory. Not a limit. |
| `overdue`, `overdueFrac`, `unserviced` | obligations past their own deadline, as a count and a fraction; and those never yet serviced |
| `worstAgeMs`, `worstObligation` | the oldest obligation and its kind |
| `servicePressure` | the worst obligation's age ÷ that obligation's OWN deadline. 1.0 means it has failed. |
| `tickLagMs`, `tickLagMaxMs`, `tickLagWindow`, `tickLagPeakMs`, `tickDurMs`, `tickStalls` | how late the kernel's tick runs. `tickLagMaxMs` is a rolling maximum; `tickLagPeakMs` is all-time and drives nothing. |
| `helloPressure` | `tickLagMaxMs` ÷ 5,000 ms, the bridge's hello budget |

A node holding 400 roles that services all of them on time is healthy. A node
holding 40 that cannot is saturated. Poll the pressures, not the role count.

`transport` is `null` on transports without the web transport's counters.
`meshDegraded` is true when at least 2 channels are open and at least 2 fewer
are bound. One true reading can be a handshake in progress. A value that stays
true across polls is the warning.

### `peer.onLog(level, handler)` → `() => void`

Subscribe to log events. The level comes first: `'debug' | 'info' | 'warn' |
'error'`. The handler is `(msg, context?) => void`. A handler receives its own
level only.

```js
const off = peer.onLog('warn', (msg, ctx) => console.warn(msg, ctx));
```

**Throws** `TypeError` for an invalid level or a non-function handler.

### `peer.onError(handler)` → `() => void`

Fires for errors the kernel raises in the background.

### `peer.onUpgradeRequired(handler)` → `() => void`

Fires on a version mismatch at the bridge, with an `UpgradeRequiredError` whose
`context` is `{ reason, serverVersion, clientVersion, downloadUrl? }`.

```js
peer.onUpgradeRequired((err) => showUpgradeBanner(err.context.downloadUrl));
```

---

## 7. Envelopes + verification

The kernel builds an envelope inside `peer.pub`. These helpers are for building
one by hand, for measuring it, and for checking one you pulled.

### `buildEnvelope({ topic, message, ts?, seq?, identity, sign? })` → `Promise<Envelope>`

| Param | Type | Notes |
|---|---|---|
| `topic` | `TopicDescriptor` | signed, so the signature binds the write policy |
| `message` | `any` | JSON-serializable |
| `ts` | `number` | defaults to `Date.now()` |
| `seq` | `number` | default `0`; `peer.pub` supplies an increasing value |
| `identity` | `AuthorIdentity` | required when `sign` is true |
| `sign` | `boolean` | default `true` |

The signature covers `canonical({ d: ENVELOPE_DOMAIN, seq, ts, topic, message })`.

**Throws** `TypeError` if `identity` lacks `privateKey` or `pubkeyHex` when
`sign` is true.

### `verifyEnvelope(envelope)` → `Promise<{ ok, reason?, signed }>`

Check the signature and recompute the `msgId`. It returns an object. Test
`.ok`; the object itself is always truthy. `.ok` alone does NOT say the
envelope is signed: test `.signed` too.

```js
const res = await verifyEnvelope(env);
if (!res.ok) console.warn('invalid', env.msgId, res.reason);
else if (!res.signed) console.warn('well formed, and signed by nobody', env.msgId);
// a valid unsigned envelope: { ok: true, signed: false }
```

`reason` is one of `not_an_object`, `missing_msgId`, `missing_ts`,
`missing_topic`, `missing_message`, `missing_seq`, `missing_signerPubkey`,
`unknown_signature_scheme`, `wrong_key_or_signature_length`, `bad_signature`,
`bad_msgid`. It does not check freshness.

> **It does NOT verify an envelope as a `sub` handler receives it.** The
> signature covers the publisher's `ts` and `seq`. Before a handler is called,
> the kernel replaces `ts` with the root's stamp and `seq` with the root's
> counter (§1). Evaluated at 4.176.1, an envelope with either field changed
> returns `{ ok: false, reason: 'bad_signature' }`. To check a delivered
> message use `verifyDelivered` (below, kernel 4.177.0), or on an older kernel
> pull it by `msgId` and verify the pulled copy.

### `verifyDelivered(row)` → `Promise<{ ok, signed, reason?, signerPubkey? }>`

*Added in kernel 4.177.0.* Verify a row as a `sub` handler received it, with
no pull.

Since 4.177.0 every delivered message row, signed or not, carries
`publisherTs` and `publisherSeq`: the publisher's own `ts` and `seq`, captured
together before the kernel replaces them with the root's stamp.
`verifyDelivered` copies the row, puts the pair back and runs
`verifyEnvelope`. `row.ts` and `row.seq` are unchanged and are still what a
topic is ordered by.

| Result | Meaning |
|---|---|
| `{ ok: true, signed: true, signerPubkey }` | The body, the topic descriptor and the publisher pair were signed by `signerPubkey`, and `msgId` is the hash of that key and the body. |
| `{ ok: true, signed: false, signerPubkey: null }` | A well-formed unsigned message. It names no author. |
| `{ ok: false, reason }` | Not verified. `reason` is one of `verifyEnvelope`'s, or `not_an_object`, `not_a_message` (a retraction or a termination row), `bad_publisher_stamp` (one of the pair without the other, or a non-number). |

It does NOT say the signer is someone you trust, it does NOT cover `ts` and
`seq` (the root's stamp), and it does NOT say the row belongs to the topic you
subscribed to. A pulled envelope has no pair and is verified as it stands, so
one call serves both.

```js
import { verifyDelivered, deriveTopicId } from '@axona/protocol';   // kernel 4.177.0 or later, in THIS app

// Resolves the signer's Author ID when `trustedAuthorId` signed this delivered row for `topic`.
// Resolves null otherwise: authorship is unconfirmed. No pull, no network.
async function confirmDelivered(row, topic, trustedAuthorId) {
  try {
    const res = await verifyDelivered(row);                     // puts publisherTs / publisherSeq back, then checks
    if (res.ok !== true || res.signed !== true) return null;    // an unsigned row is { ok: true, signed: false }
    if (await deriveTopicId(row.topic) !== await deriveTopicId(topic)) return null;   // signed for another topic
    if (res.signerPubkey !== trustedAuthorId) return null;      // a valid signature by somebody else
    return res.signerPubkey;
  } catch { return null; }
}
```

1. Call `verifyDelivered` on the row, never `verifyEnvelope`. Since 4.177.0 a
   delivered message row carries `publisherTs` and `publisherSeq`, the two
   values the author signed, beside the root's `ts` and `seq`.
   `verifyDelivered` puts them back and checks the signature.
2. Require `ok === true` AND `signed === true`. An unsigned row carries the
   pair too and verifies `{ ok: true, signed: false }`. The presence of the
   pair says nothing about who wrote the row.
3. Require the row's topic to derive to the topic you subscribed to.
4. Compare `signerPubkey` FROM THE RESULT with a key the app ALREADY trusts.
5. Order by `row.ts` and `row.seq` as before. They are the root's stamp and
   are not under the signature.
6. A retraction row or a termination row is not a message:
   `{ ok: false, reason: 'not_a_message' }`.

What decides whether you can do this is the kernel in YOUR application. The
pair is written by the subscriber's own kernel as it hands the row to the
handler, so nothing about the rest of the network matters. On 4.176.1 or
earlier there is no `verifyDelivered` and no pair: use `confirmAuthor` below.

#### Confirming who wrote a message with a pull

Use this on a kernel before 4.177.0, or with only a `msgId` in hand. A root
verifies a publish when it takes it. The subscriber's kernel does NOT verify
the body of an ordinary delivered row, so `env.signerPubkey` in a `sub`
handler is a claim. An application that names an author, or acts on who wrote
something, confirms it first:

```js
import { verifyEnvelope, deriveTopicId } from '@axona/protocol';

// Resolves the VERIFIED envelope when `trustedAuthorId` signed `msgId` on `topic`.
// Resolves null otherwise: authorship is unconfirmed.
// `topic` is the full descriptor, region included. `trustedAuthorId` is a key the app already trusts.
async function confirmAuthor(peer, topic, msgId, trustedAuthorId) {
  try {
    const stored = await peer.pull(msgId, { topic });           // the stored copy, never a delivered row
    if (!stored || stored.msgId !== msgId) return null;         // gone, or another message: the kernel does not compare
    const res = await verifyEnvelope(stored);
    if (res.ok !== true || res.signed !== true) return null;    // an unsigned envelope is { ok: true, signed: false }
    if (await deriveTopicId(stored.topic) !== await deriveTopicId(topic)) return null;   // signed for another topic
    if (stored.signerPubkey !== trustedAuthorId) return null;   // a valid signature by somebody else
    return stored;                                              // use stored.message, not the row's
  } catch { return null; }
}
```

1. Verify a PULLED copy, never a delivered row. Delivery replaced the row's
   `ts` and `seq`, and the signature covers the publisher's.
2. Require `ok === true` AND `signed === true`. An unsigned envelope verifies
   `{ ok: true, signed: false }`.
3. Require the pulled copy's `msgId` to equal the one asked for. The kernel
   does not compare a pull reply with the id requested.
4. Require the pulled copy's topic to derive to the expected topic id.
5. Compare `signerPubkey` with a key the app ALREADY trusts. A valid
   signature says a key signed the message. It does not say whose key it is.
6. Use the verified copy's `message`, not the row's.
7. If any step fails, or the message cannot be pulled (killed, expired after
   24 h, evicted from a full cache, nobody answered), authorship is
   UNCONFIRMED. Show the message as such, or not at all.

The helper swallows what `pull` and `verifyEnvelope` throw and answers `null`.
An application that wants to tell "gone" from "nobody answered" uses
`peer.pullOutcome()` in its place and keeps the other checks.

### `computeMsgId({ publisher?, message })` → `Promise<string>`

`sha256(canonical({ publisher, message }))`. `publisher` is the signer's key,
or `null` for an unsigned message. Time and sequence are not included. This
holds for a delivered envelope too.

```js
const id = await computeMsgId({ publisher: env.signerPubkey ?? null, message: env.message });
console.log(id === env.msgId);   // true
```

### `checkFreshness(envelope, { now?, maxSkewMs? })` → `{ ok, reason?, drift? }`

Is the envelope's `ts` within `maxSkewMs` (default 300,000 ms) of `now`? The
kernel applies this to a live publish as it arrives. `reason` is `'missing_ts'`
or `'stale'`.

### Envelope constants

- `ENVELOPE_DOMAIN`: `'axona:pubsub-envelope:v2'`.
- `MAX_PUBLISH_SKEW_MS`: `300000`.

---

## 8. Errors

Every error class the kernel defines extends `AxonaError`:

```js
class AxonaError extends Error {
  name;      // the class name
  code;      // stable UPPER_SNAKE string; switch on this, not on message
  cause;     // the wrapped error, or undefined
  context;   // an object of machine-readable details; {} when none
  toWire();  // { __axonaError: true, class, code, message, context }
}
```

Not everything the kernel throws is an `AxonaError`. Argument errors are often
`TypeError` or `RangeError`, a cancelled `connect()` throws a plain `Error`
named `AbortError`, and the standard library throws plain `Error` and
`TypeError`. Each entry in this reference names its class.

### Classes

| Class | Thrown for |
|---|---|
| `AxonaError` | the base; also thrown directly for `PERSIST_UNSUPPORTED_NAMESPACE` and by an unimplemented `PersistenceAdapter` method (`NOT_IMPLEMENTED`) |
| `IdentityError` | identity creation and loading |
| `TransportError` | a transport that did not start, an unreachable peer, a closed channel, a timeout |
| `PublishError` | `pub`, `host`, `setAuthorClass`, and every topic that fails to resolve, on any call |
| `SubscribeError` | `sub` |
| `KillError` | `kill` |
| `TouchError` | `touch` |
| `PullError` | `pull`, `pullOutcome`, `getAuthorClass` |
| `MeshUnreachableError` | `connect()` with no WebRTC peer |
| `UpgradeRequiredError` | a version mismatch at the bridge; its `code` is always `UPGRADE_REQUIRED` |
| `UnpubError`, `MetricsError` | exported; nothing in 4.176.1 constructs them |

### Codes

`ErrorCodes` is a frozen object whose keys equal their values.

| Code | Class | Raised by |
|---|---|---|
| `IDENTITY_KEYGEN_FAILED` | `IdentityError` | `createNodeIdentity`, `createAuthorIdentity` |
| `IDENTITY_LOAD_FAILED` | `IdentityError` | `dumpIdentity`, `loadIdentity` |
| `IDENTITY_INVALID_FORMAT` | `IdentityError` | `createNodeIdentity`, `loadIdentity` |
| `TRANSPORT_NOT_STARTED` | `TransportError` | `peer.join`, the transports |
| `TRANSPORT_PEER_UNREACHABLE` | `TransportError` | `peer.join`, the transports |
| `TRANSPORT_TIMEOUT` | `TransportError` | the transports |
| `TRANSPORT_CHANNEL_CLOSED` | `TransportError` | the transports |
| `MESH_UNREACHABLE` | `MeshUnreachableError` | `connect()` |
| `PUBLISH_INVALID_TOPIC` | `PublishError` | every call that takes a topic |
| `TOPIC_REGION_REQUIRED` | `PublishError` | every call that takes a descriptor |
| `PUBLISH_NO_PUBLISH_IDENTITY` | `PublishError` | `pub`, `setAuthorClass` |
| `PUBLISH_SIGN_FAILED` | `PublishError` | `pub` |
| `WRITE_POLICY_VIOLATION` | `PublishError` | `pub` |
| `PUBLISH_INVALID_MESSAGE` | `PublishError` | `pub` |
| `PUBLISH_PAYLOAD_TOO_LARGE` | `PublishError` | `pub` |
| `REGION_UNPOPULATED` | `PublishError`, `SubscribeError` or `PullError` | `pub`, `sub`, `pull`, `pullOutcome` |
| `ROLE_OUT_OF_REGION` | `PublishError` | `host(topic)` |
| `HOST_NOT_IN_NEIGHBOURHOOD` | `PublishError` | `host(topic)` |
| `SUBSCRIBE_HANDLER_MISSING` | `SubscribeError` | `sub` |
| `SUBSCRIBE_INVALID_TOPIC` | `SubscribeError` | `sub`, for a bad `since` |
| `KILL_INVALID_MSGID` | `KillError` | `kill` |
| `KILL_SIGN_FAILED` | `KillError` | `kill` |
| `TOUCH_INVALID_MSGID`, `TOUCH_SIGN_FAILED` | `TouchError` | `touch` |
| `PULL_INVALID_MSGID` | `PullError` | `pull`, `pullOutcome`, `getAuthorClass` |
| `PULL_AXONS_UNREACHABLE` | `PullError` | `pull` |
| `UPGRADE_REQUIRED` | `UpgradeRequiredError` | the handshake |
| `PERSIST_UNSUPPORTED_NAMESPACE` | `AxonaError` | the persistence flush, for a namespace nothing serializes (`host()` marks one). NOT retryable: logged once at error level as `persist-namespace-unsupported` and dropped, never thrown to the caller |

These codes are in `ErrorCodes` and nothing in 4.176.1 raises them:
`TRANSPORT_HELLO_FAILED`, `PUBLISH_REPLICATION_FAILED`,
`SUBSCRIBE_ATTACH_FAILED`, `KILL_INVALID_TOPIC`, `TOUCH_INVALID_TOPIC`,
`UNPUB_INVALID_TOPIC`, `UNPUB_PUBLIC_TOPIC`, `UNPUB_SIGN_FAILED`,
`METRICS_AXONS_UNREACHABLE`.

Two codes exist outside `ErrorCodes`: `'ABORT_ERR'` on a cancelled `connect()`,
and `'AXONA_BAD_ID'` on an id that fails the `asId` gate (§18).

```js
import { ErrorCodes } from '@axona/protocol';

try { await peer.pub(topic, msg, { signWith: author }); }
catch (err) {
  if (err.code === ErrorCodes.WRITE_POLICY_VIOLATION) { /* not the owner */ }
  else if (err.code === ErrorCodes.REGION_UNPOPULATED) { /* no node reached in that region */ }
  else if (err.code === ErrorCodes.PUBLISH_PAYLOAD_TOO_LARGE) { /* chunk it: §S2 */ }
  else throw err;
}
```

### Wire-format helpers

| Symbol | Notes |
|---|---|
| `err.toWire()` → `object` | `{ __axonaError: true, class, code, message, context }`. The `cause` is not sent. |
| `isWireError(obj)` → `boolean` | is this a wire-encoded error |
| `fromWire(obj)` → `AxonaError` | rebuild the typed error. An unknown class comes back as `AxonaError`. **Throws** `TypeError` for a non-wire object. |

`TouchError` is not in the rebuild table, so a `TouchError` sent over the wire
comes back as a plain `AxonaError` with its code intact.

---

## 9. Persistence

What does the kernel write to storage, and what does it refuse to?

It writes three things when an adapter is given as the `persist` option of the
`AxonaPeer` constructor: the routing table (`'synaptome'`), the subscription
list (`'subscriptions'`) and the wire version (`'wireVersion'`). Changes are
flushed 5,000 ms after the first one, and `leave()` and `stop()` flush at once.

It NEVER writes the node identity, and it does not write hosting state. A
restarted peer mints a new node identity every time. `connect()` has no
`persist` option.

On `start()`, a saved routing table is loaded if the node's own is empty, and
the saved subscription list appears at `peer.pendingSubscriptions`. Handlers
are not restored. The list has the shape `snapshot()` gives (§3.3): a name, not
a descriptor.

### `PersistenceAdapter` (abstract class)

```js
class PersistenceAdapter {
  async load(key)              {}   // the saved value, or undefined
  async save(key, value)       {}   // overwrite; should be atomic
  async delete(key)            {}
  async transaction(keys, fn)  {}   // atomic multi-key read, modify, write
  async close()                {}   // final flush and cleanup
}
```

Every base method throws `AxonaError('NOT_IMPLEMENTED')`. Override all five.

### `InMemoryPersistence`

The reference implementation. Exported from the barrel.

### `FilePersistence` / `IndexedDBPersistence` (sub-path imports)

Sub-path imports only, so that neither pulls `node:fs` into a browser bundle
nor `indexedDB` into Node.

```js
import { FilePersistence }      from '@axona/protocol/persistence/file.js';      // Node
import { IndexedDBPersistence } from '@axona/protocol/persistence/indexeddb.js'; // browser

new FilePersistence({ dir: './.axona', lock: true });   // the defaults
new IndexedDBPersistence({ dbName, log });              // both optional
```

---

## Standard library (`@axona/protocol/std`)

What does an application need that the kernel does not give it?

Five things: a shared message shape, files larger than one frame, a way to know
the device can no longer serve, a session that leaves and returns, and one
answer to "is this a desktop". The standard library is built on the public
`AxonaPeer` API only. It ships in the package. Relays do not load it.

```js
import { makeMessage, publishChunkedBytes, EnvironmentMonitor, attachBrowser,
         createManagedSession, hiddenGraceMs } from '@axona/protocol/std';
```

Every export below is also available from its own module path, with `.js`.

## S1. message

`@axona/protocol/std/message.js`. The message shape every Axona application
publishes and reads, so that one application can show another's messages.

The body is `{ v: 1, text, ...extra }`. The sender is NOT in the body. The
sender is the envelope's `signerPubkey`.

### `makeMessage(text, extra?)` → `{ v, text, ...extra }`

| Param | Type | Default | Notes |
|---|---|---|---|
| `text` | `any` | | turned into a string; `null` and `undefined` become `''` |
| `extra` | `object` | `{}` | spread into the body AFTER `v` and `text` |

It validates nothing and throws nothing. Because `extra` is spread last, an
`extra` with a `v` or `text` key overwrites the real one:
`makeMessage('hi', { text: 'x' })` is `{ v: 1, text: 'x' }`. Do not put those
keys in `extra`.

### `readMessage(body)` → `string`

The display text of any received body. It returns a STRING, not an object.

| `body` | Returns |
|---|---|
| `null` or `undefined` | `''` |
| a string | the string |
| an object with a string `text` | `body.text` |
| an object with a string `message` | `body.message` |
| any other object | its JSON |
| anything else | `String(body)` |

```js
await peer.pub(topic, makeMessage('hello', { replyTo: id }), { signWith: author });

await peer.sub(topic, (env) => {
  if (env.terminated || env.deleted) return;
  show(readSender(env), readMessage(env.message));
});
```

### `readSender(env, len?)` → `string`

A short label for the sender: the first `len` (default 8) hex characters of
`env.signerPubkey`. For an unsigned message it falls back to a string
`env.message.node` or `env.message.from`, then to `'(unknown)'`. The fallback
fields are written by the sender and prove nothing.

### `MESSAGE_FORMAT`

`1`.

**What the application supplies.** Everything beyond `v` and `text`. The
convention defines no handle, no reply field and no markup. Two applications
agree on those between themselves.

## S2. chunk

`@axona/protocol/std/chunk.js`. Bytes too large for one message, sent as a
manifest plus numbered chunks on a topic, and reassembled.

### `publishChunkedBytes(peer, bytes, options)` → `Promise<{ topic, fileId, n, msgIds, repaired }>`

Split `bytes`, publish every part, then read back what the mesh cached and
publish any missing part again.

| Option | Type | Default | Notes |
|---|---|---|---|
| `topic` | `TopicDescriptor` | none | **required**. A descriptor, because `pub` needs one. |
| `signWith` | `AuthorIdentity \| ANONYMOUS` | none | **required**. Passed to `pub`. |
| `name` | `string` | `'file'` | carried in the manifest |
| `mime` | `string` | `'application/octet-stream'` | carried in the manifest |
| `meta` | `any` | none | JSON-serializable; carried in the manifest |
| `maxMessageBytes` | `number` | `15360` | target size of one chunk message |
| `throttleMs` | `number` | `12` | pause after each publish |
| `cacheSize` | `number` | `1024` | the replay-cache bound to stay under |
| `verify` | `boolean` | `true` | read back and repair |
| `verifyRounds` | `number` | `4` | the last round only looks |
| `verifyWaitMs` | `number` | `1500` | how long each read-back waits |

`bytes` is a `Uint8Array` or anything `new Uint8Array()` accepts.

**Returns** `n` (the number of data chunks), `msgIds` (one per publish, in
order; a repaired part appends its ID again) and `repaired` (parts published a
second time).

The read-back opens its own subscription with `since: 'all'` and stops only
that handle. A subscription the application already holds on the topic is left
alone. The read-back never throws and never makes a transfer worse.

**The ceiling.** A transfer of more than `cacheSize` messages is refused,
because a reader that joins later could not reassemble it. With the defaults
that is a manifest and 1,023 chunks of 10,752 bytes: 10,999,296 bytes. That
figure assumes the topic holds nothing else. A holder keeps 1,024 messages and
16 MiB per topic for everything on it (§4.6), so a topic that already carries
messages has less room, and a second large file pushes out the first.

**Throws** plain `Error` when the transfer exceeds the ceiling, and whatever
`peer.pub` throws.

### `receiveChunkedBytes(peer, topic, { timeoutMs?, onProgress? })` → `Promise<{ bytes, name, mime, size, meta, id, msgIds }>`

Subscribe with `since: 'all'` and resolve with the FIRST file that completes on
the topic. On a topic that carries several files, that is whichever finishes
first. To receive every file, use `createReassembler`.

| Option | Type | Default | Notes |
|---|---|---|---|
| `timeoutMs` | `number` | `30000` | reject after this long |
| `onProgress` | `({ id, have, total }) => void` | none | called per accepted message; `total` is `null` until known |

`topic` is a descriptor or a 66-hex ID.

**Returns** `bytes` (`Uint8Array`), the manifest's `name`, `mime`, `size` and
`meta`, the file `id`, and `msgIds`: the envelope IDs of this file's messages
as seen up to completion. `msgIds` is what a caller passes to `peer.kill` to
remove the transfer later.

There is NO `onComplete` option and progress is NOT `{ received, total }`.
Earlier editions showed both.

It always stops its own subscription before it settles.

**Rejects** with a plain `Error` on timeout, naming up to 20 missing chunk
indices, and with whatever `peer.sub` rejects with.

```js
import { publishChunkedBytes, receiveChunkedBytes } from '@axona/protocol/std';

const topic = { region: 'eagle', name: 'transfer-' + crypto.randomUUID() };
const sent  = await publishChunkedBytes(peer, bytes, { topic, signWith: author, name: 'a.png', mime: 'image/png' });

const file  = await receiveChunkedBytes(otherPeer, topic, { timeoutMs: 20000,
  onProgress: ({ have, total }) => console.log(have, total) });
console.log(file.name, file.size);
```

### `chunkBytes(bytes, { name?, mime?, meta?, maxMessageBytes?, fileId? })` → `{ messages, fileId, n }`

The split alone. `messages[0]` is the manifest
`{ f: 1, k: 'm', id, n, size, name, mime, meta? }`. The rest are chunks
`{ f: 1, k: 'c', id, i, n, d }` with `d` in base64. `fileId` defaults to a
random ID. It publishes nothing.

### `createReassembler(onComplete, { onProgress?, fileId? })` → `{ accept, missing, have, total }`

Collect chunk messages in any order. Duplicates are ignored and anything that
is not a chunk message is ignored. It tracks every file it sees and calls
`onComplete({ id, name, mime, size, bytes, meta })` once per file, when every
distinct index of that file is present. Pass `fileId` to accept one file only.

| Method | Returns |
|---|---|
| `accept(msg)` | `true` if `msg` was a chunk message for an accepted file |
| `missing(id?)` | the missing indices, or `null` when the count is not yet known |
| `have(id?)` | chunks held |
| `total(id?)` | the chunk count, or `null` |

With no `id`, the three readers answer for the file touched most recently. A
completed file's chunks are freed, so `have` reads 0 for it afterwards.

```js
const r = createReassembler((file) => save(file));
await peer.sub(topic, (env) => { if (!env.terminated && !env.deleted) r.accept(env.message); }, { since: 'all' });
```

### Small exports

| Export | Meaning |
|---|---|
| `rawChunkSize(maxMessageBytes?)` | raw bytes per chunk: `floor((maxMessageBytes − 1024) × 3 / 4)`, at least 1. 10,752 at the default. |
| `stringToBytes(str)` / `bytesToString(u8)` | UTF-8 encode and decode |
| `CHUNK_FORMAT` | `1` |
| `DEFAULT_MAX_MESSAGE_BYTES` | `15360` |

**What the application supplies.** The topic, and a policy for it: one topic
per file is the simple case. The signer. Removal: nothing deletes a transfer
but `peer.kill` on each of its `msgIds`, by the author that sent it, or the
24-hour hold.

## S3. environment

`@axona/protocol/std/environment.js`. Can this runtime still serve?

A hidden phone tab is suspended with its connections open. Its peers find out
by timeout. The monitor turns the runtime's own events into two decisions:
serving was lost, and serving is possible again. It is for browsers and
interactive Node programs. It is never attached to a relay.

What it is NOT: it does not close anything. It imports nothing and touches no
peer. It calls `onLoss` and `onReady`; the managed session (§S4) is what acts
on them.

### `new EnvironmentMonitor(options?)`

| Option | Type | Default | Notes |
|---|---|---|---|
| `onLoss` | `({ reason, urgent, hardDeadlineMs? }) => void` | no-op | serving was lost |
| `onReady` | `({ reason }) => void` | no-op | serving is possible again |
| `onDiagnostic` | `({ kind, detail? }) => void` | no-op | something worth logging; nothing is acted on |
| `now` | `() => number` | `Date.now` | wall clock |
| `mono` | `() => number` | `performance.now` | monotonic clock |
| any key of `MONITOR_DEFAULTS` | | | overrides that default |

`MONITOR_DEFAULTS`:

| Key | Default | Meaning |
|---|---|---|
| `sleepDriftMs` | `2500` | the wall clock ahead of the monotonic clock by more than this across one tick: the machine slept |
| `stabilizeTicks` | `2` | on-time ticks needed after a sleep before serving again |
| `stableTickMaxMs` | `350` | an on-time tick arrives within this of the one before |
| `lagDiagMs` | `350` | a tick this late, clocks agreeing: a diagnostic only |
| `stressLeave` | `null` | `null`: the adapter decides. `true`/`false`: explicit. |
| `stressLagMs` | `1000` | a tick more than this late counts toward stress |
| `stressSustainMs` | `10000` | stress stands after late ticks or a full heap have run this long |
| `stressRecoverMs` | `10000` | and clears after this long of on-time ticks |
| `memStressRatio` | `0.9` | heap used ÷ heap limit at or above this is stress |

**Members:**

| Member | Meaning |
|---|---|
| `monitor.serving` | `true` when no blocking condition stands |
| `monitor.blocking` | a `Set` of the conditions standing: `'hidden'`, `'pagehidden'`, `'frozen'`, `'offline'`, `'suspended'`, `'stressed'`, `'follower'` |
| `monitor.diagnostics` | the last 64 diagnostic entries |
| `monitor.cfg` | the settings in use |
| `monitor.signal(kind, detail?)` | feed one named signal. Returns `'urgent'`, `'orderly'`, `'restore'`, `'diagnostic'` or `'unknown'`. |
| `monitor.tick(expectedMs?)` | one clock sample. Returns `'first'`, `'ok'`, `'lag'`, `'suspend'`, `'stabilizing'`, `'stabilized'`, `'clock-step'`, `'stress'` or `'stress-cleared'`. |
| `monitor.noteVisibility(hidden)` | record whether the document is hidden; causes nothing alone |
| `monitor.noteMemory(ratio)` | record heap used ÷ limit, or `null` |

The adapters call `signal`, `tick`, `noteVisibility` and `noteMemory` for you.
An application calls `signal` itself only for conditions the adapters do not
see, such as the origin-lock signals.

**`SIGNALS`** maps each signal to what it does:

| Signal | Action | Blocks / clears | Hard deadline |
|---|---|---|---|
| `visibility-hidden` | orderly | blocks `hidden` | 1,500 ms |
| `pagehide` | orderly | blocks `pagehidden` | 1,000 ms |
| `page-freeze` | urgent | blocks `frozen` | |
| `network-offline`, `interfaces-none` | urgent | blocks `offline` | |
| `os-suspend-sleep` | urgent | blocks `suspended` | |
| `runtime-stress` | orderly | blocks `stressed` | 1,500 ms |
| `origin-lock-yield` | orderly | blocks `follower` | 1,500 ms |
| `origin-lock-lost` | urgent | blocks `follower` | |
| `visibility-visible` | restore | clears `hidden` | |
| `pageshow` | restore | clears `pagehidden` | |
| `page-resume` | restore | clears `frozen` | |
| `network-online`, `interfaces-live` | restore | clears `offline` | |
| `origin-lock-held` | restore | clears `follower` | |
| `runtime-stress-cleared` | restore | clears `stressed` | |
| `event-loop-lag`, `clock-step`, `connection-hint` | diagnostic | | |

An urgent loss means the sockets may already be dead: close locally. An orderly
loss means the runtime can still talk: leave, inside the deadline. `onLoss`
fires only on the change from serving to not serving. `onReady` fires only on
the change back.

**One rule about a hidden document.** A node that is not serving and whose
document is hidden is blocked by `'hidden'`. A hidden tab that loses the
network does not come back when the network does. It comes back when the
document is visible.

### `attachBrowser(monitor, win?, doc?, options?)` → `detach()`

Wire a monitor to a page: visibility, `pagehide`/`pageshow`,
`freeze`/`resume`, `online`/`offline`, and a clock tick.

| Option | Type | Default | Notes |
|---|---|---|---|
| `hiddenGraceMs` | `number` | `0` | how long a tab that goes hidden WHILE SERVING waits before it leaves |
| `baseMs` | `number` | `1000` | tick interval |
| `fastMs` | `number` | `250` | tick interval while recovering from a sleep |
| `setTimer`, `clearTimer` | functions | `setTimeout`, `clearTimeout` | for tests |

`win` and `doc` default to `globalThis.window` and `globalThis.document`. With
either missing it does nothing and returns a no-op. The returned function
removes every listener and timer.

What the application must know:

- **The default grace is 0.** A hidden tab leaves at once, on every device. To
  get the 30 s grace on a desktop browser, pass
  `{ hiddenGraceMs: hiddenGraceMs(window) }` (§S5). The monitor reads no
  user-agent; the application makes that judgement and passes the result.
- **A page already hidden when attached gets no grace.** How long it has been
  hidden is unknown.
- **A tab that goes hidden while not serving gets no grace.**
- **`pagehide`, freeze and offline are never delayed**, and each ends a pending
  grace.
- **Becoming visible inside the grace cancels it.** No loss is reported.
- **It turns stress leaving ON**, unless the monitor was built with
  `stressLeave: false`.
- **Memory stress is read from `performance.memory`, which only Chromium
  provides.** In Safari and Firefox a full heap is never seen. Those browsers
  still leave on a late event loop.
- **A hidden page is not judged on lateness.** Browsers slow a hidden page's
  timers on purpose.

### `attachNode(monitor, { os, intervalMs?, fastMs? })` → `detach()`

Wire a monitor to a Node process: a clock tick, and whether a non-loopback
network interface exists.

| Option | Type | Default | Notes |
|---|---|---|---|
| `os` | the `node:os` module | none | **pass it.** Without it the interface check always reads "live". |
| `intervalMs` | `number` | `1000` | tick interval |
| `fastMs` | `number` | `250` | tick interval while recovering from a sleep |

Stress leaving is OFF in Node unless the monitor was built with
`stressLeave: true`. The tick timer does not keep the process alive.

```js
import os from 'node:os';
import { EnvironmentMonitor, attachNode } from '@axona/protocol/std';

const monitor = new EnvironmentMonitor({ onDiagnostic: (e) => console.log(e.kind) });
const detach  = attachNode(monitor, { os });
```

### `tickLoop(monitor, { baseMs?, fastMs?, each?, unref? })` → `stop()`

The tick clock both adapters use. It re-arms after every tick, at `fastMs`
while the monitor is recovering from a sleep and `baseMs` otherwise. `each`
runs before each tick. Exported for a custom adapter.

## S4. session

`@axona/protocol/std/session.js`. One peer at a time, ended when the
environment says so and rebuilt as a new node when it can serve again.

A session runs GENERATIONS. A generation is one peer under one new node
identity. Two generations never overlap: the old transport has confirmed its
stop before the next one connects.

What it is NOT: it does not keep your subscriptions and it does not replay
them. It tells the application when to stop them and when to start them. It
does not mint the node either. The application's `connect` callback does.

### `createManagedSession(options)` → `session`

| Option | Type | Default | Notes |
|---|---|---|---|
| `connect` | `({ gen, signal }) => Promise<peer>` | none | **required**. Build and start a NEW peer under a NEW node identity and resolve with THE PEER. `signal` aborts if the generation is cancelled. |
| `onStopSubscriptions` | `({ sessionGen, reason, urgent }) => void` | none | **required. Synchronous.** The generation is ending. |
| `onStartSubscriptions` | `({ peer, nodeId, nodeIdChanged, sessionGen, signal, reason }) => Promise<void>` | none | **required.** A new peer is up. |
| `onDisconnected` | `({ sessionGen, reason, urgent, report }) => void` | no-op | the generation's transport has stopped |
| `onCloseError` | `({ sessionGen, reason, urgent, report, attempts }) => void` | no-op | a transport did not confirm its stop |
| `onConnectError` | `(err, { reason }) => void` | no-op | a reconnect the SESSION started failed |
| `monitor` | `EnvironmentMonitor` | `null` | drives the session |
| `seatedCheck` | `(peer, topic, { signal, sessionGen }) => boolean \| Promise<boolean>` | `defaultSeatedCheck` | used by `whenSeated` |
| `now`, `sleep` | functions | `Date.now`, a `setTimeout` promise | for tests |
| any key of `SESSION_DEFAULTS` | | | overrides that default |

`SESSION_DEFAULTS`:

| Key | Default | Meaning |
|---|---|---|
| `leaveHardDeadlineMs` | `1500` | the `hardDeadlineMs` of an orderly leave when the loss names none |
| `connectTimeoutMs` | `30000` | a `connect` that has not returned by then is treated as cancelled |
| `cancelSettleMs` | `30000` | how long a cancelled `connect` is given to settle before its closure is reported unknown |
| `flapWindowMs` | `30000` | a generation started less than this after the last one waits first |
| `backoffMinMs` | `2000` | the first such wait |
| `backoffMaxMs` | `30000` | the wait doubles up to this |
| `seatPollMs` | `100` | `whenSeated` poll interval |

**Throws** `TypeError` if `connect`, `onStopSubscriptions` or
`onStartSubscriptions` is not a function.

### What the application must do itself

1. **Mint the new node in `connect`.** Call the kernel's `connect()` with a
   `location` and no stored `nodeIdentity`, pass it the `signal`, and return
   `result.peer`. The session compares node ids; it does not create them.
2. **Subscribe in `onStartSubscriptions`.** Every generation starts with no
   subscriptions. Call `peer.sub()` for each topic, with a `since` taken from
   the application's own record of what it last saw. Treat the peer as
   send-ready only AFTER the subscribes resolve, and only if the callback's
   `signal` has not aborted: the generation can end while a subscribe is
   pending, and the peer is then retired. Drop rows once the signal has
   aborted.
3. **Stop using the old peer in `onStopSubscriptions`.** Synchronously. Drop
   the handles. The peer they belong to is closing.
4. **Pass the grace.** `attachBrowser(…, { hiddenGraceMs: hiddenGraceMs(window) })`
   for the 30 s desktop grace.
5. **Give the monitor no `onLoss` or `onReady` of your own.** The session
   REPLACES both when it takes the monitor. Handlers passed to the monitor's
   constructor stop firing. `onDiagnostic` keeps firing.
6. **Decide when replay is complete.** `whenSeated` proves a subscription seat.
   It does not prove the application has processed history up to its own
   checkpoint.
7. **Retry a failed reconnect.** The session does not retry by itself. The
   application, or the monitor's next ready, does.
8. **Catch a subscribe that fails.** When `onStartSubscriptions` throws, the
   session reports it nowhere. `whenRegistered(gen)` resolves `'aborted'`,
   `state` stays `'starting-subscriptions'`, `session.peer` stays, and
   `start()` resolves the same generation. `onConnectError` is NOT called: it
   reports only a `connect` the session itself began. Catch inside the
   callback. If `signal.aborted`, return. Otherwise report, rethrow, and
   retry through `suspend()` and `resume()` as the sample does. A callback
   that catches and returns normally resolves `whenRegistered` as
   `'registered'`.

```js
import { connect } from '@axona/protocol';
import { EnvironmentMonitor, attachBrowser, hiddenGraceMs, createManagedSession } from '@axona/protocol/std';

const topic   = { region: 'eagle', name: 'lobby' };
let   lastTs  = undefined;                       // the application's own checkpoint
let   current = null;                            // the SEND-READY peer: subscribed, of the current generation
let   retryMs = 2_000;                           // wait before retrying a failed subscribe: the application's choice

const monitor = new EnvironmentMonitor();
attachBrowser(monitor, window, document, { hiddenGraceMs: hiddenGraceMs(window) });

const session = createManagedSession({
  monitor,
  connect: async ({ signal }) =>
    (await connect({ bridge: 'wss://testnet.axona.net', location: { lat: 38, lng: -77 }, signal })).peer,
  onStopSubscriptions: () => { current = null; },          // synchronous; the signal has already aborted
  onStartSubscriptions: async ({ peer, sessionGen, signal }) => {
    try {
      await peer.sub(topic, (env) => {
        if (signal.aborted || env.terminated || env.deleted) return;
        lastTs = env.ts;
        render(env.message);
      }, { since: lastTs ?? 'latest' });
    } catch (err) {
      if (signal.aborted) return;                // the generation ended first: nothing failed
      console.warn('subscribe failed', err.code ?? err.message);
      retrySubscribe(sessionGen);                // the session reports this nowhere and does not retry
      throw err;                                 // whenRegistered(gen) resolves 'aborted'
    }
    if (signal.aborted) return;                  // ended while the subscribe was pending: this peer is retired
    current = peer;
    retryMs = 2_000;
  },
  onConnectError: (err) => console.warn('reconnect failed', err.code ?? err.message),
});

// The subscribe threw on a live node. End that node, wait, ask for a new one.
async function retrySubscribe(gen) {
  await session.suspend('subscribe-failed');     // onStopSubscriptions, then an orderly leave
  const wait = retryMs;
  retryMs = Math.min(retryMs * 2, 30_000);
  await new Promise((r) => setTimeout(r, wait));
  if (session.gen !== gen || session.state === 'closed') return;   // something else moved the session on
  try { await session.resume(); }                // clears the suspension, starts a NEW generation
  catch (err) { console.warn('connect failed', err.code ?? err.message); }
}

const gen = await session.start();               // a generation number, or null
```

`suspend()` followed by `resume()` cannot deadlock from here. The session does
not await `onStartSubscriptions` before `start()` resolves, and `suspend()`
waits only for the old peer to close. The wait between the two is the
application's choice. The session adds its own, from `flapWindowMs`, when the
last generation started inside that window.

The kernel's `connect()` marks every error with `closed`, and with `cleanup`
when the transport did not stop (§3.1). The session reads both. A custom
`connect` callback that can reject must do the same: set `closed: true` on the
error when nothing is left running, or attach a `cleanup` function. A bare
rejection is treated as closure UNKNOWN and the session dials nothing more
until `close()`.

### The session object

| Member | Meaning |
|---|---|
| `session.start()` | start a generation. Resolves its number, or `null` when none started: the session may not serve now, an old transport will not close, or the connect was cancelled. **Rejects** with the connect's error when the connect failed. Idempotent while a generation is live. |
| `session.suspend(reason?, { urgent?, hardDeadlineMs? })` | end the generation and stay down until `resume()`. Resolves when the old peer's close has been attempted and reported. `reason` defaults to `'manual'`; `urgent: false` is an orderly leave |
| `session.resume()` | clear the suspension and start a generation; resolves and rejects as `start()` |
| `session.close()` | end for good. Afterwards `state` is `'closed'`, or `'close-failed'` if a transport never confirmed its stop. |
| `session.peer` | the live peer, or `null` |
| `session.gen` | the current generation number; 0 before the first |
| `session.state` | `'idle'`, `'connecting'`, `'starting-subscriptions'`, `'active'`, `'stopping'`, `'disconnected'`, `'close-failed'` or `'closed'` |
| `session.isCurrentGen(gen)` | is `gen` the live generation |
| `session.reconnects`, `session.cancelledConnects` | counters |
| `session.history` | a copy of the generation log: `{ gen, reason, urgent, report, during? }` |
| `session.unclosed` | `{ gen, reason, attempts }` for a generation whose transport has not confirmed its stop, or `null` |
| `session.whenRegistered(gen)` | resolves `'registered'` when `onStartSubscriptions` settled for that generation, `'aborted'` if it ended first or threw, `'unknown'` for a generation not yet started |
| `session.whenSeated(gen, { topics?, timeoutMs? })` | see below |

**What ends a generation.** A loss from the monitor, `suspend()` or `close()`.
In order: the generation's `signal` aborts, `onStopSubscriptions` runs, the
peer is closed (`closeUrgent()` for an urgent loss, `leave({ hardDeadlineMs })`
otherwise), and `onDisconnected` fires. `onDisconnected` fires ONLY when the
peer's report says `closed: true`. An orderly leave whose transport did not
stop gets one `closeUrgent()` at once.

If the transport still has not stopped, the generation is NOT reported
disconnected. `state` becomes `'close-failed'`, `onCloseError` fires, and no
replacement is dialled. The next `start()`, `resume()`, monitor ready or
`close()` asks it to close again first.

**What starts the next one.** The monitor reporting ready, `start()` or
`resume()`. Requests that arrive together make one attempt. If the last
generation started less than `flapWindowMs` ago, the session waits first: 2 s,
then doubling to 30 s.

`onStartSubscriptions` receives `nodeIdChanged`: `true` on the first generation
and whenever the new peer's id differs from the last one's. With a `connect`
callback that mints a new node, it is always `true`.

#### `session.whenSeated(gen, { topics, timeoutMs })` → `Promise<{ status, seated, timedOut, unavailable }>`

Wait until this generation's peer is seated on each topic (`peer.isSeated`, or
your `seatedCheck`). `topics` defaults to `[]` and `timeoutMs` to 5,000.

| `status` | Meaning |
|---|---|
| `'seated'` | every topic is seated |
| `'partial-timeout'` | time ran out; `seated` and `timedOut` say which |
| `'aborted'` | the generation ended; `seated` is `[]` |

An older generation never satisfies it. On `'partial-timeout'`, release queued
writes only for the topics in `seated`. `unavailable` is always `[]` at
4.176.1.

### `defaultSeatedCheck(peer, topic)` → `Promise<boolean>`

`peer.isSeated(topic)`, or `false` when the peer cannot answer or throws.

## S5. desktop

`@axona/protocol/std/desktop.js`. The one place an Axona application reads a
user-agent string, so that every application reads it the same way.

A phone stops a hidden page soon after it is hidden, so a node that waits there
is stopped mid-wait and never leaves. A desktop browser keeps a hidden tab
running, and a person flipping between tabs should not leave the mesh on every
flip. This is a judgement about a class of device. The application makes it.

### `isDesktopBrowser(win?)` → `boolean`

`true` only for a browser that positively identifies as desktop: a user-agent
naming Windows, Macintosh, X11, Linux or ChromeOS, and no sign of a phone or
tablet. An iPad that sends a Mac user-agent is not desktop. Unknown is NOT
desktop. `win` defaults to `globalThis.window`; with no `navigator` it returns
`false`.

The cost of a wrong "desktop" is a node that never leaves. The cost of a wrong
"not desktop" is one extra reconnect.

### `hiddenGraceMs(win?)` → `number`

`30000` on a desktop browser, `0` anywhere else. Pass the result to
`attachBrowser`.

### `DESKTOP_HIDDEN_GRACE_MS`

`30000`.

---

## Transport + protocol surface

> **You probably don't need this part.** Everything an application calls is in
> §§1–9 and §§S1–S5. These sections are for people implementing transports,
> embedding the kernel, or building tooling.

## 10. Contracts

Abstract base classes. Exported from the barrel and from
`@axona/protocol/contracts`.

### `Transport` (abstract class)

```js
import { Transport } from '@axona/protocol';
import { depositDispatchCapability } from '@axona/protocol/registry/index.js';

class MyTransport extends Transport {
  constructor() {
    super();
    this._req = new Map(); this._ntf = new Map();
    // Inbound dispatch is NOT a method. The transport deposits its two
    // registrars, and the kernel registers its handlers through them.
    depositDispatchCapability(this, {
      request:      (type, handler) => this._req.set(type, handler),
      notification: (type, handler) => this._ntf.set(type, handler),
    });
  }
  async start(localNodeId)         {}
  async stop()                     {}
  getLocalNodeId()                 {}   // bigint
  async openConnection(peerId)     {}   // → boolean; false if refused or unreachable
  async closeConnection(peerId)    {}
  isConnected(peerId)              {}   // → boolean
  async send(peerId, type, body)   {}   // request/response
  async notify(peerId, type, body) {}   // one way
  onPeerDied(handler)              {}   // handler(peerId, reason?) → returns unsubscribe
  getLatency(peerId)               {}   // RTT ms, or -1
  getRtt(peerId)                   {}   // optional; the base returns null
}
```

The contract has NO `onRequest`, `onNotification` or `onRoutedMessage` method.
Earlier editions showed them. A transport that has not deposited its registrars
cannot receive a frame.

The contract asks an implementation to keep channels open between messages, to
run a heartbeat and report a dead peer through `onPeerDied`, and to survive a
`stop()` followed by a `start()`.

### `DHT` (abstract class)

The per-node contract `AxonaPeer` implements: `start`, `stop`, `join`, `leave`,
`lookup`, `subscribe`, `unsubscribe`, `publish`, `getNodeId`, `getSynaptome`,
`getMetrics`, `onEvent`.

`subscribe`, `unsubscribe` and `publish` are the simulator's string-topic
calls. On `AxonaPeer` they need a simulator engine. An application uses `sub`,
`unsub` and `pub`.

### `BootstrapService` (abstract class)

One method, `bootstrap(sponsor)` →
`Promise<{ sponsorId: bigint, transport: Transport }>`.

---

## 11. Sim transport

An in-process network for tests and simulators. In the barrel.

### `new SimNetwork({ latencyFn?, latencySimulation? })`

| Option | Default | Notes |
|---|---|---|
| `latencyFn` | 0 ms | `(fromId, toId) => ms`, one way |
| `latencySimulation` | `'wall-clock'` | `'wall-clock'` sleeps for the latency; `'instant'` records it without sleeping |

**Throws** `Error` for any other `latencySimulation`.

### `simTransport(options)` → `SimTransport`

The same as `new SimTransport(options)`.

| Option | Default | Notes |
|---|---|---|
| `network` | none | **required**: a `SimNetwork` |
| `identity` | `null` | `start()` takes its node id from `identity.id` when called with none |
| `acceptConnection` | accept all | `(peerId) => boolean` |
| `heartbeatMs` | the transport's default | `0` disables the heartbeat; use that in tests |
| `heartbeatTimeoutMs`, `sendTimeoutMs` | the transport's defaults | |
| `authenticate` | `false` | run the authenticated handshake on `openConnection` |

```js
import { SimNetwork, simTransport, createNodeIdentity } from '@axona/protocol';

const network = new SimNetwork();
const a = await createNodeIdentity({ lat: 38, lng: -77 });
const t = simTransport({ network, identity: a, heartbeatMs: 0 });
await t.start(a.id);
```

**Throws** `TransportError(TRANSPORT_NOT_STARTED)` with no `network`, and from
`start()` with no node id.

---

## 12. Web transport

The production transport for browsers and for Node with `node-datachannel`: a
WebSocket to the bridge for bootstrap and signaling, and a WebRTC mesh.
`connect()` builds it. To build it yourself:

```js
import { webTransport } from '@axona/protocol/transport/web/index.js';

const transport = webTransport({
  bridgeUrl: 'wss://testnet.axona.net',
  identity:  node,                    // from createNodeIdentity
});
await transport.start(node.id);       // resolves after the bridge handshake
```

Options an application may want, passed through `connect({ web })`:

| Option | Default | Notes |
|---|---|---|
| `log` | no-op | `(event, data?) => void` |
| `peerVersion` | `KERNEL_VERSION` | the version sent in the client hello. The bridge gates on it. Leave it unset. |
| `handshakeTimeoutMs` | `15000` | how long `start()` waits for the bridge |
| `reconnect` | `true` | re-dial the bridge after a drop |
| `reconnectInitialMs`, `reconnectMaxMs` | `1000`, `16000` | the back-off doubles between them |
| `WebSocketImpl` | `globalThis.WebSocket` | for tests |

`bridgeUrl` must be `ws://` or `wss://`, or the factory throws a
`TransportError`. The factory takes further options that tune the mesh. They
are the relay's and the bridge's concern.

Beyond the `Transport` contract, the transport exposes:

| Member | Meaning |
|---|---|
| `meshBoundCount()` | live authenticated WebRTC channels. The bridge socket is not counted. 0 means bridge-only. |
| `servingCapable()` | `true` with at least 2 live mesh channels |
| `boundPeers()` | the node ids bound, across the bridge and the mesh |
| `bridgeState` | `'connecting'`, `'open'`, `'stale'`, `'disconnected'`, `'graduated'`, `'upgrade-required'` or `'mesh-only'` |
| `bridgeUrl` | this node's first bridge, or `null` |
| `bridgeInfo` | the last welcome: `{ connId, version, kernelVersion, turn }`, or `null` |
| `bridgeRtt`, `bridgeRttAvg` | bridge ping round trip in ms, or `null` |
| `bridgeNodeId`, `bridgeNodeIdBig`, `bridgeReady` | the bridge's node id |
| `upgradeReason` | why, when the state is `'upgrade-required'` |
| `onBridgeState(cb)` | `cb(state, detail)`; returns unsubscribe |
| `onWelcome(cb)` | `cb(bridgeInfo)`; replays the last welcome; returns unsubscribe |
| `reconnectNow()` | close the bridge socket so that it re-dials with a fresh back-off |

`'graduated'` is not a failure. The bridge released a node that has a mesh, and
the node keeps its mesh.

Each mesh link's `axona/5` proof is bound to the link's DTLS certificate
fingerprint. The bridge is trusted for signaling only.

---

## 13. Handshake

Version handshake helpers used by transports on a new signaling channel.

```js
buildClientHello({ version, wireVersion?, capabilities? })                 // → frame
buildServerHello({ version, wireVersion?, minPeerVersion, downloadUrl })   // → frame
parseHello(frame)                                                          // → parsed hello
parseVersion(str)                                                          // → { major, minor, patch, pre }
compareVersions(a, b)                                                      // → -1 | 0 | 1, by integer
wireCompatible(a, b)                                                       // → boolean
performClientHandshake({ version, sendFrame, awaitServerHello, capabilities?, wireVersion?, timeoutMs? })
                                                                           // → Promise<{ serverHello }>
performServerHandshake({ sendFrame, awaitClientHello, wireVersion?, downloadUrl?, timeoutMs?, … })
                                                                           // → Promise<{ clientHello }>
```

Both `perform…` functions throw `UpgradeRequiredError` on a mismatch.
`compareVersions('4.100.0', '4.99.0')` is `1`.

`WIRE_VERSION`, `KERNEL_VERSION` and `UPGRADE_CLOSE_CODE` come from the same
module. See [§23](#23-constants).

---

## 14. Authenticated-identity handshake (axona/5)

For code that drives its own channel lifecycle.

```js
buildAuthHello({ identity, cbv, proto? })      // → Promise<{ proto, nodeId, pubkey, sig }>
verifyAuthHello(frame, { cbv, proto? })        // → Promise<{ ok, nodeId?, pubkey?, reason? }>
pubkeyMatchesNodeId(pubkeyBytes, nodeIdHex)    // → Promise<boolean>
makeNonce(bytes = 16)                          // → a fresh nonce
cbvFromNonces(nonceA, nonceB, extra = '')      // → channel-binding value from two nonces
cbvFromFingerprints(fpA, fpB)                  // → channel-binding value from two DTLS fingerprints
AUTH_PROTO                                     // 'axona/5'
```

The proof shows three things: the public key hashes to the node id, the sender
holds the private key, and the proof belongs to this connection. `cbv` is the
verifier's own view of the connection. It is never taken from the frame.

---

## 15. Bridge directory and bridge return

Bridges advertise themselves on an open topic. A client collects the entries
and ranks them for failover. The directory does NOT prevent a false entry:
anyone can publish one. What bounds the damage is the ranking, which puts the
configured bridges first and a bridge this client has used before any stranger.

```js
BRIDGE_DIRECTORY_TOPIC               // 'axona:bridge-directory'
BRIDGE_ENTRY_MAX_AGE_MS              // 172800000 (48 h)
buildBridgeEntry({ url, lat, lng, label?, ver?, turn?, ts? })   // → entry; url must be wss://
validateBridgeEntry(msg)             // → the normalized entry, or null
rankBridges({ roots?, entries?, reputation?, self?, now?, maxAgeMs? })
                                     // → Array<{ url, source, reason }>; source: 'root' | 'known' | 'fresh'
haversineKm(a, b)                    // → km between two { lat, lng }; Infinity if either is missing
```

`validateBridgeEntry` returns an entry or `null`, not a boolean. `rankBridges`
drops an entry older than `maxAgeMs`.

```js
import { validateBridgeEntry, rankBridges } from '@axona/protocol';

const entries = received.map(validateBridgeEntry).filter(Boolean);
const order   = rankBridges({ roots: ['wss://bridge.axona.net'], entries, self: { lat: 38, lng: -77 } });
```

The kernel reserves the system region `'bridge'` (`0xFF`) for this one topic.
Which region a deployed bridge publishes its entry in is the bridge's
configuration; see the Services Guide.

**Bridge return.** A node built over the web transport goes back to a bridge on
a fixed period (`BRIDGE_RETURN_DEFAULTS.periodMs`, 1,200,000 ms) whatever its
peer count, so that two halves of a split mesh find each other. `connect()`
arms it with the node's first bridge. The barrel exports the policy:
`BRIDGE_RETURN_DEFAULTS`, `drawPhase`, `nextTickAt`, `entryTimestampOk`,
`BridgeReturnPlan`, `RecentAttempts`, `chooseExploratory`, `BridgeBook`,
`ReturnStats`, `RETURN_OUTCOMES`. They are for the relay and for tools.

---

## 16. Low-level pub/sub builders

The signed records behind `peer.kill` and `peer.touch`. For protocol
implementors.

```js
buildKill({ topicId, msgId, ts?, seq?, identity })     // → Promise<signed kill>
verifyKill(kill)                                       // → Promise<verification result>
KILL_DOMAIN                                            // 'axona:pubsub-kill:v1'

buildTouch({ topicId, msgId, ts?, seq?, identity })    // retained for wire compatibility
verifyTouch(touch)
TOUCH_DOMAIN                                           // 'axona:pubsub-touch:v1'

buildUnpub({ topicId, topicName, ownerNodeId, destroy?, ts?, seq?, identity })
verifyUnpub(unpub)
UNPUB_DOMAIN                                           // 'axona:pubsub-unpub:v1'
```

The unpub builders are still exported. No peer method sends an unpub.

`AxonaManager` (the pub/sub state machine), `AxonaDomain`, `NeuronNode`,
`Synapse`, `Subscription`, `DHTNode` and `GEO_CELL_BITS` are exported for
implementors building custom engines.

---

## Low-level utilities

> **Internals.** Helpers the kernel is built from. An application imports them
> only for unusual jobs. Signatures below were read at 4.176.1.

## 17. Ed25519 helpers

```js
const { publicKey, privateKey } = await generateKeyPair({ extractable: true });
const pubBytes = await exportPublicKey(publicKey);        // Uint8Array(32)
const pubKey   = await importPublicKey(pubBytes);         // from 32 raw bytes
const sig      = await sign(privateKey, dataBytes);       // Uint8Array(64)
const ok       = await verify(pubKeyOrBytes, dataBytes, sig);

const signer   = makeSigner(privateKey);   // (bytes) => Promise<sig>
const verifier = makeVerifier();           // (publicKey, bytes, sig) => Promise<boolean>
```

`exportPublicKey` returns bytes, not hex. `makeVerifier` takes no argument.

On a runtime without Web Crypto Ed25519 the kernel falls back to a software
implementation, so these calls work there too.

---

## 18. Hex / ID math

Node ids and topic ids share one keyspace: an 8-bit region prefix and a 256-bit
hash.

```js
ID_BITS                     // 264
HASH_BITS                   // 256
S2_BITS                     // 8
HEX_CHARS                   // 66
AUTHOR_ID_BITS              // 256
AUTHOR_HEX_CHARS            // 64
MAX_ID, MAX_HASH            // BigInt
MAX_S2                      // 255

toHex(id)                   // → 66-char lowercase hex
fromHex(hex)                // → BigInt
isHexId(s)                  // → boolean
asId(v)                     // → validated BigInt from hex or BigInt; throws with code 'AXONA_BAD_ID'
assembleId(s2Prefix, hash)  // → BigInt
extractS2Prefix(id)         // → 0..255
extractHash(id)             // → BigInt
s2PrefixOfHex(hex)          // → 0..255
xorDistance(a, b)           // → BigInt
stratumOf(selfId, peerId)   // → leading-zero count of the XOR
clz264(n)                   // → leading-zero count
randomU256()                // → BigInt, cryptographically random
configureKeyspace({ hashBits, regionBits })   // simulators only; set once before any identity
getKeyspace()               // → { regionBits, hashBits, idBits, authorIdBits, hexChars, authorHexChars, configured, isProductionDefault }
```

The widths are live bindings. They change only if a simulator calls
`configureKeyspace`. Production never does.

---

## 19. S2 geographic cells

The 8-bit cell in the top byte of every id.

```js
geoCellId(lat, lng, bits)   // → cell id at the given bit depth; pass 8
geoCellCenter(cellId)       // → { lat, lng }
geoCellCorners(cellId)      // → corner coordinates
geoCellFace(cellId)         // → 0..5
geoCellSubCenters(cellId)   // → the two sub-cell centers
geoCellHalf(lat, lng)       // → 0 | 1
isValidCellId(cellId)       // → boolean: in [0, 192)
S2_FACES                    // 6
S2_CELL_COUNT               // 192
S2_RESERVED_FROM            // 192
```

Byte values 192 to 255 are reserved. One has a meaning: `0xFF`, the system
region `'bridge'`. No coordinate maps to it.

---

## 20. Region names

What do you type for a region, and what does the kernel show for one?

The 192 cells fold to 84 canonical regions, and each canonical region has one
animal name. An ocean cell takes the name of its nearest canonical region.
`regionName(0x89)` is `'eagle'`.

```js
regionName(code)              // → string | null     regionName(0x89) → 'eagle'; regionName(0xff) → 'bridge'
regionCode(name)              // → number | null     regionCode('eagle') → 137; case-insensitive
resolveRegion(nameOrCode)     // → number | null     the CANONICAL code; accepts 'eagle' | 'useast' | '0x89' | '137' | 137
canonicalRegion(nameOrCode)   // → number | null     the same fold
regionNameForLatLng(lat, lng) // → string            regionNameForLatLng(38, -77) → 'eagle'
regionCenter(nameOrCode)      // → { lat, lng } | null   a region's center; null for 'bridge'
REGION_NAMES                  // frozen string[192]: the animal name for each cell
CANONICAL_REGIONS             // frozen [{ code, name }], 84 entries, sorted by code
POPULATED_REGIONS             // deprecated; the same array as CANONICAL_REGIONS
MAJORS                        // { [code]: name } for the 84
regionNames(code)             // deprecated; [name] | null
```

```js
import { regionCode, regionCenter, CANONICAL_REGIONS } from '@axona/protocol';

regionCode('eagle');          // 137
regionCenter('eagle');        // { lat, lng }: where to mint a node for that region
CANONICAL_REGIONS.length;     // 84: the list a region picker shows
```

**Names are not at most 8 characters.** Eight of the 84 are longer, up to 10:
`chimpanzee`, `orangutan`, `brownbear`, `wolverine`, `seaturtle`, `cassowary`,
`armadillo`, `alligator`. Earlier editions gave a pattern of 1 to 8 characters.

**Old names are input aliases only.** `'useast'` resolves to 137 and is never
shown. An old name resolves only if it was a cell's name in the old table.
`resolveRegion('eucentral')` is `null`. Check a name with `resolveRegion`
before you ship it.

---

## 21. Geo helpers

```js
haversine(lat1, lng1, lat2, lng2)   // → km between two points
roundTripLatency(nodeA, nodeB)      // → ms; a model, not a measurement. Each argument is { lat, lng }.
randomU32()                         // → 0..2**32 - 1
```

`roundTripLatency` takes two objects, not four numbers. The other `geo.js`
helpers are at `@axona/protocol/utils/geo.js`.

---

## 22. Proof-of-work scaffolding

Inert at difficulty 0, which is the default: every nonce is `''` and every
check passes. Identities carry their nonce without the application doing
anything.

```js
POW_DOMAIN                                   // 'axona:pow:v1'
POW_DIFFICULTY                               // { transport: 0, publish: 0 }, frozen
powDifficulty(role)                          // → the difficulty in force for 'transport' | 'publish'
setPowDifficulty(role, n)                    // testing and calibration
resetPowDifficulty()
powMint({ pubkeyHex, role?, difficulty?, maxTries? })   // → Promise<nonce>
powVerify({ pubkeyHex, nonce, role?, difficulty? })     // → Promise<boolean>
powBits({ pubkeyHex, nonce, role? })                    // → Promise<number>
powCalibrate({ ms? })                                   // → Promise<calibration>; ms defaults to 400
```

The puzzle is on a separate hash, never on the node address, so raising the
difficulty does not skew the keyspace.

---

## 23. Constants

```js
WIRE_VERSION         // '4.0'       wire format; bridges gate on this
KERNEL_VERSION       // '4.176.1'   kernel version
AUTH_PROTO           // 'axona/5'
UPGRADE_CLOSE_CODE   // 4426        WebSocket close code for a version mismatch
ENVELOPE_DOMAIN      // 'axona:pubsub-envelope:v2'
MAX_PUBLISH_SKEW_MS  // 300000
WIRE_FRAME_CEILING   // 65536
WIRE_FRAME_RESERVE   // 4096
WIRE_BODY_MAX        // 61440       the publish limit, UTF-8 bytes (§4.6)
ID_BITS              // 264
HEX_CHARS            // 66
```

### `ANONYMOUS` (sentinel)

The value that marks an unsigned publish. Omitting a signer is an error;
`ANONYMOUS` is how you say you mean it.

```js
import { ANONYMOUS } from '@axona/protocol';
await peer.pub({ region: 'eagle', name: 'lobby' }, msg, { signWith: ANONYMOUS });
```

---

## Appendix: version history for migrators

*(Only for code written against an earlier kernel. New readers: skip.)*

### What changed between v4.48.0 and v4.176.1

This entry lists what an application author must change or know. It is drawn
from the kernel's tags, the release notes and the 4.176.1 source. It is NOT a
per-version changelog; most of the 128 minor versions in the span changed
nothing an application calls.

**Calls that now fail where they used to succeed.**

- `connect()` rejects with `MESH_UNREACHABLE` when no WebRTC peer forms inside
  the ready deadline (introduced at 4.61.0, one shared deadline from 4.61.1).
  It used to resolve.
- `pub`, `sub`, `pull` and `pullOutcome` can throw `REGION_UNPOPULATED`, and
  `host(topic)` can throw `ROLE_OUT_OF_REGION`: a topic is served only by nodes
  in its own region, on by default from 4.165.0. The earlier region rule and
  its `configureRegionLock` switch were removed at 4.75.0.
- `host(topic)` throws `HOST_NOT_IN_NEIGHBOURHOOD` for a topic far from the
  node's address.
- A publish over one 64 KiB frame is refused (4.169.0). The old check counted
  string length against 15 KiB.
- In Node, `connect()` throws without `node-datachannel`.

**Return values that changed.**

- `leave()` returns a report and takes `hardDeadlineMs` (4.176.0). It returned
  nothing.
- `integrate()` resolves the number of channels opened.
- `ready()` takes `signal` and can report `'aborted'` or `'stopped'` (4.176.0).
- `lookup()` also returns `stalled`, `reason`, `fail` and `closest` (`reason`
  and `fail` from 4.122.0).
- `kill()` always resolves `{ ok: true }` once sent.
- `snapshot()` carries no identity, and persistence never stores one.
  `fromSnapshot` takes `nodeIdentity` and does not read `domain`.
- `health()` carries the whole role row and `axonRolesComplete` (4.100.0), and
  `backupOf` (4.176.0).

**New rows a handler receives.**

- `{ terminated: true, … }` when a topic ends, on by default from 4.118.0. The
  subscription stops.
- An envelope's `ts` and `seq` in a handler are the root's, not the
  publisher's.

**Behaviour that changed under an unchanged call.**

- A metric topic keeps only its newest snapshot (4.119.0). `since: 'all'` on a
  metric topic no longer returns a history.
- The hold time is 24 hours with no extension.
- Region names are animal names, and some old names no longer resolve.
- An author can publish again a message it killed (4.131.0).
- Every node built over the web transport returns to a bridge periodically
  (4.168.0).

**New API.**

- `pullOutcome()` (the tagged outcome dates from 4.55.0).
- `connect({ signal, allowBridgeOnly })`, `status.initialBridgeOnly`, and
  `allocated` / `closed` / `closeError` / `cleanup` on its errors.
- `peer.closeUrgent()`, `peer.nodeId`, `peer.isSeated()` (4.176.0).
- `sub(…, { standing })`.
- `unsub()` accepts a topic ID.
- `createNodeIdentity({ region })` and the system region `'bridge'` (4.88.0).
- The author class `'instrument'` (4.100.0).
- The wire-size exports (§4.6).
- `std/environment.js`, `std/session.js`, `std/desktop.js` (4.176.0).
- `@axona/protocol/std` exports the message module (4.176.1). Before it,
  `import { makeMessage } from '@axona/protocol/std'` failed.

### Before v4.48.0

Earlier editions of this reference carried a section per release span from
v2.x to v4.48.0. Those sections described each span as it shipped and several
of their statements have since been reversed. What still holds for a migrator:

- **v3 line.** Two identity factories replaced the single `deriveIdentity()`.
  Topics became descriptors. Signing became explicit per publish. The envelope
  carries the topic descriptor.
- **v3.8.0.** `setAuthorClass` / `getAuthorClass`.
- **v4.3.0.** `kill` became the only retraction; `unpub` was removed and
  `touch` became a no-op.
- **v4.10.0–v4.11.x.** A topic's state is held by several nodes, not one root.
  `metrics()` gained `seq` and `cohortSize`. A pull is answered by the first
  holder it reaches.
- **v4.12.0.** Metrics are published on demand, while a subscriber's lease is
  fresh.
- **v4.16.0, v4.40.0, v4.48.0.** `connect()` arrived, was exported from the
  barrel (4.40.0), and became the one documented bootstrap.

For the record of each release, see the release notes in the documentation
repository and <https://github.com/axona-net/axona-protocol/releases>.

---

## A word on stability

The wire version is `4.0` at v4.176.1, as it was at v4.48.0. The behaviour of
the calls did NOT stay still between them: the list above is the evidence. Read
the release notes before moving a pin, and expect the bridges to refuse a
kernel below their floor.
