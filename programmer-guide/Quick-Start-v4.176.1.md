# Axona Quick Start

*(kernel 4.176.1 · wire 4.0 · testnet)*

How fast can you get a signed message through a network that nobody runs? About
five minutes. One Node process connects to the live **testnet** bridge,
subscribes to an open topic, publishes a signed message once a second, and logs
what comes back.

> **Corrections.** Corrections made between releases of this document are
> collected in [errata.md](errata.md). Where the errata and this document
> disagree, the errata is correct.

> **Two networks.** **Testnet** (`wss://testnet.axona.net`) tracks the newest
> kernel. **Production** (`wss://bridge.axona.net`, with a federated west
> sibling at `wss://bridge-west.axona.net`) runs the most recently promoted
> release. The two are separate networks. This Quick Start uses testnet and
> pins kernel 4.176.1. `GET /healthz` on any bridge reports its kernel.

Companion documents:

- [Programmer Guide](Axona-Programmer-Guide-v4.176.1.md): the five ideas, the standard library, recipes for real apps.
- [API Reference](Axona-API-Reference-v4.176.1.md): every exported symbol.
- [AI Grounding](Axona-AI-Grounding-v4.176.1.md): building with an AI assistant? Hand it this file.
- [`examples/session-pubsub-browser`](examples/session-pubsub-browser/): the same roundtrip as a browser page.

## Prerequisites

- **Node.js 20 or newer.**
- A network that allows outbound `wss://` to `testnet.axona.net` and does not block WebRTC.

No build step, no database, no local bridge.

## 1. Install

```bash
mkdir my-axona-demo && cd my-axona-demo
npm init -y
npm pkg set type=module
npm install github:axona-net/axona-protocol#v4.176.1 node-datachannel
```

`node-datachannel` is NOT optional in Node. Peers talk to each other over
WebRTC, a browser has WebRTC built in, and Node does not. `connect()` loads
`node-datachannel/polyfill` itself. Without the package it throws a `TypeError`
before it opens a socket:

```
connect: Node needs a WebRTC implementation for the peer mesh — run `npm install node-datachannel`, or set globalThis.RTCPeerConnection yourself before calling connect()
```

A browser application installs the kernel alone.

## 2. Two identities, one rule

Axona separates **who you connect as** from **who you publish as**:

- The **node identity** is your connection. Its public key forms the 66-hex
  node ID, and the leading byte of that ID is your region. `connect()` mints a
  fresh one on every call. Never save it.
- The **author identity** is your signature. Its public key is the 64-hex
  Author ID (`author.authorId`), which appears on every message it signs as
  `signerPubkey`. It has no location.

**The one rule:** every publish names its signer with `{ signWith }`. Pass an
author identity, or the `ANONYMOUS` sentinel for an unsigned post. There is no
default signer, and the node key never signs a publish.

`connect()` mints both identities. The author it mints by default is new on
every run. To keep one author across runs in a **browser**, pass
`author: 'myapp:author'`: the key is stored in `localStorage` under that name.
A Node process with no `localStorage` global gets a new key each run and no
error. In Node, give the factory your own store and hand `connect()` the result:

```js
import { connect, createAuthorIdentity } from '@axona/protocol';

const author = await createAuthorIdentity({ persistAs: 'me', store: { get, set } });  // your own async or sync get(key) / set(key, value)
const { peer } = await connect({ bridge, location, author });
```

## 3. Topics are descriptors, not strings

A topic is a small object `{ region?, owner?, name, write? }`. Its 66-hex topic
ID is a hash of those fields, so **anyone who writes the same fields computes
the same ID**. No registry, no coordination.

- `region`: a real part of the Earth. The names are animals: `'eagle'` is the
  eastern United States, `'grizzly'` the west coast, `'badger'` Britain, `'boar'`
  central Europe. There are 84 of them, listed in `CANONICAL_REGIONS`. A hex
  string (`'0x89'`) or a number (`137`) names the same region as `'eagle'`. The
  older name `'useast'` still resolves to `'eagle'`; write `'eagle'` in new code.
  Omit `region` and it defaults to the region of the node that makes the call,
  which is how two users in different places end up in different topics. Name it.
- `owner`: an Author ID, or absent.
- `name`: the label (`'lobby'`, `'profile'`).
- `write`: `'open'` or `'owner'`. With no owner the topic is open and `write`
  is ignored. With an owner it defaults to `'owner'`: only the owner's key
  publishes.

This Quick Start uses an open topic `{ region, name }`.

`deriveTopicId(descriptor)` returns the 66-hex ID, a read handle you can share.
`sub`, `pull` and `metrics` accept either a descriptor or that ID. `pub` and
`kill` need the descriptor, because the node that stores the message
recomputes the ID to enforce the write policy.

## 4. Write the demo (one file)

Save this as `index.js`:

```js
import { connect, deriveTopicId, KERNEL_VERSION } from '@axona/protocol';

const BRIDGE = 'wss://testnet.axona.net';
const HERE   = { lat: 38.0, lng: -77.0 };                    // your location; this one is in 'eagle'
const TOPIC  = { region: 'eagle', name: 'quick-start-demo' };   // an open topic

// One call: mints both identities, builds the peer on the web transport,
// starts it, and waits until at least one WebRTC peer is connected.
console.log('kernel v' + KERNEL_VERSION + ': connecting');
const { peer, author, status, disconnect } = await connect({
  bridge:   BRIDGE,
  location: HERE,
});
console.log('mesh ready (' + status.peers + ' peers, ' + status.ms + ' ms, ' + status.reason + ')');
console.log('topic id:', await deriveTopicId(TOPIC));

// Subscribe. The handler gets an envelope: { msgId, seq, ts, topic, message, signerPubkey }.
// It fires for every delivery, including the ones this process publishes.
const sub = await peer.sub(TOPIC, (env) => {
  if (env.deleted || env.terminated) return;                 // rows that carry no message
  console.log('[recv]', env.message, 'from', (env.signerPubkey || 'anon').slice(0, 12));
}, { since: 'all' });

// Publish one signed message a second.
let n = 0;
const timer = setInterval(async () => {
  const msg = `tick #${++n}`;
  const msgId = await peer.pub(TOPIC, msg, { signWith: author });
  console.log('[pub ]', msg, '(msgId ' + msgId.slice(0, 12) + ')');
}, 1000);

// Ctrl+C: leave cleanly.
process.on('SIGINT', async () => {
  clearInterval(timer);
  await sub.stop();
  await disconnect();
  process.exit(0);
});
```

The kernel's own `apps/axona-minimal` assembles the same pieces by hand.
`connect()` is the one-call form, and it is what an application should use.

## 5. Run

```bash
node index.js
```

The counter climbs, one tick a second, until you stop it with **Ctrl+C**. The
ids below are illustrative; yours differ, and `since: 'all'` first replays
whatever other people's runs left on the topic in the last 24 hours:

```
kernel v4.176.1: connecting
mesh ready (4 peers, 1200 ms, minPeers)
topic id: 89625bcaa300…
[pub ] tick #1 (msgId 8e9d4b1a30c2)
[recv] tick #1 from 4f2a9b0c1d3e
[pub ] tick #2 (msgId 2c7f0a9b41d3)
[recv] tick #2 from 4f2a9b0c1d3e
…
```

## What just happened

```
   peer.pub(TOPIC, msg, { signWith: author })              peer.sub(TOPIC, handler, { since: 'all' })
        |                                                       |
        v                                                       v
   deriveTopicId({ region, name })  ---- same fields ---->  deriveTopicId({ region, name })
        |   (the same 66-hex topic id on both sides)            |
        v                                                       v
   signed envelope, routed toward the topic id             subscribe, routed toward the same id
        |                                                       |
        +------------> the topic's root: stamps, <--------------+
                       caches, fans out
                              |
                              v
                 handler(env): { msgId, seq, ts, topic, message, signerPubkey }
```

The root is whichever live node's address is closest to the topic ID. Nobody
appoints it. Both sides find it because both sides computed the same ID.

## Going further

| Want to… | Do this |
|---|---|
| Run it in a browser, the way an application should | [`examples/session-pubsub-browser`](examples/session-pubsub-browser/) |
| Stop `connect()` while it is still connecting | pass `signal: controller.signal`; `controller.abort()` makes `connect()` reject with an `AbortError` and close what it built |
| Publish anonymously | `peer.pub(topic, msg, { signWith: ANONYMOUS })` (import `ANONYMOUS`) |
| Own a feed only you can write | `{ region, owner: author.authorId, name: 'profile' }` (write defaults to `'owner'`) |
| Share a read-only handle | `await deriveTopicId(descriptor)`, then hand out the 66-hex ID |
| Run against production | set `BRIDGE = 'wss://bridge.axona.net'` and match your install tag to that bridge's `/healthz` |
| See the full mental model | [Programmer Guide](Axona-Programmer-Guide-v4.176.1.md) |
| Look up a symbol | [API Reference](Axona-API-Reference-v4.176.1.md) |

## Troubleshooting

**`connect: Node needs a WebRTC implementation for the peer mesh`.** The
`node-datachannel` package is missing. Run `npm install node-datachannel`.

**`Cannot find module '@axona/protocol'`.** Check that `package.json` has
`"type": "module"` and that the install finished. Run `npm install` again.

**`connect()` throws `MESH_UNREACHABLE`.** The bridge answered and no WebRTC
peer connected inside the wait, which is 10 seconds unless you pass
`ready: { timeoutMs }`. The usual cause is a network that blocks WebRTC: a
corporate firewall, some carrier networks. The error is a `MeshUnreachableError`
with `code === 'MESH_UNREACHABLE'`. `connect()` closes the peer it built before
it throws, and `err.closed` says whether that close was confirmed. Try another
network first. If this node can
only ever reach the bridge, pass `allowBridgeOnly: true`: `connect()` then
resolves, `status.initialBridgeOnly` is `true`, and the node runs with no mesh
redundancy until a WebRTC peer forms. `initialBridgeOnly` is a snapshot taken
at connect time. It never updates.

**`peer.pub: name a signer…`** (`PUBLISH_NO_PUBLISH_IDENTITY`). `signWith` is
required. Pass an author identity, or `{ signWith: ANONYMOUS }`.

**`REGION_UNPOPULATED`.** `pub`, `sub` and `pull` refuse a topic whose region
this node could find no live node in. A node inside the topic's region never
gets this error. Pick a region you know has nodes, or move `HERE` into the
topic's region.

**Connects, publishes, and nothing arrives.** `connect()` has already waited
for the mesh, so the cause is almost always two descriptors that differ:
a different `region`, a missing `owner`, a different `name`. Print
`await deriveTopicId(topic)` on both sides and compare. The other cause is a
repeat: a message identical to one the topic already holds from the same author
is kept once and is not delivered twice. That bites this demo if you give it a
durable author and run it again inside 24 hours, because `tick #1` is then the
same message.

**Can't reach the bridge.** Confirm outbound `wss://` (TLS WebSocket) to
`testnet.axona.net` is allowed. There is no fallback to a local process.

**WebSocket close code `4426`.** The bridge refused this kernel's wire version.
Install the tag that matches the bridge: `GET /healthz` on the bridge reports
its kernel.
