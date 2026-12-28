# Axona AI Grounding — kernel 4.176.1

Kernel 4.176.1 · wire 4.0 · 2026-12-28 · tier 1 of 2.
Tier 2: [Axona-AI-Reference-v4.176.1.md](Axona-AI-Reference-v4.176.1.md).

What must an AI system know to write a correct Axona application? This file:
the rules, the canonical calls, and two complete programs. Keep it in context
for ANY Axona work. It stands alone. Tier 2 holds the full options, every
error code and the timing constants.

> **Corrections.** Corrections made between releases of this document are
> collected in [errata.md](errata.md). Where the errata and this document
> disagree, the errata is correct.

If the bridge closes the socket with code 4426, this file does not match that
network. Install the tag the bridge runs and load the grounding for that tag.

**Division of authority.** A design document says WHAT to build. This file
says how every protocol call is shaped. Prose such as "issues a kill for that
message" never licenses a guessed signature. Copy the call from here.

Axona is a serverless peer-to-peer pub/sub network. Every participant is a
node. A topic is an address computed from a descriptor. A message routes to
the topic's root, a node chosen by address, and fans out to subscribers.
There is no broker, no account and no database.

---

## HARD RULES

1. **A topic is a descriptor object, never a name string.**
   `{ region?, owner?, name, write? }`. Publisher and subscriber must use
   IDENTICAL fields: the topic id is a hash of them. A mismatch is two topics
   and NO delivery, with no error.
2. **Every publish names its signer.** `peer.pub(topic, msg, { signWith })`.
   `signWith` is an author identity or the `ANONYMOUS` sentinel. Omitting it
   throws `PUBLISH_NO_PUBLISH_IDENTITY`. There is no default signer.
3. **Two identities, never interchangeable.** The NODE identity is the
   connection: it has a location, forms the node id, and never signs content.
   The AUTHOR identity signs content: it has no location and no node id.
4. **`connect()` THROWS when no mesh forms.** No WebRTC peer inside
   `ready.timeoutMs` (default 10 s) throws `MESH_UNREACHABLE`. Catch it. It
   does not resolve `{ ready: false }`.
5. **A publish returns no delivery acknowledgment.** `pub` resolves with the
   `msgId` once the message is handed to the mesh. Seeing that `msgId` come
   back through your own subscription is a HEURISTIC: it shows this node saw
   its own publish return. It does not show that any other reader received
   it.
6. **One publish fits one wire frame.** The signed envelope may cost at most
   `WIRE_BODY_MAX` = 61,440 UTF-8 bytes inside a frame: the 64 KiB
   `WIRE_FRAME_CEILING` less the 4 KiB `WIRE_FRAME_RESERVE`, measured after
   the envelope is nested as a JSON string. Over it, `pub` throws
   `PUBLISH_PAYLOAD_TOO_LARGE`. Files and images go through
   `publishChunkedBytes`.
7. **Messages expire.** A root holds a message 24 h (`TTL_MS`) and at most
   1,024 messages or 16 MiB per topic (`CACHE_MAX`, `CACHE_BYTES`). Axona is
   a live messaging fabric, NOT storage. An archive is the application's job.
8. **`kill` takes the descriptor first:** `peer.kill(topic, msgId, { signWith })`.
   `peer.kill(msgId)` throws. `unpub` does not exist. `touch` does nothing.
9. **A topic's region must have a live node in it.** `pub`, `sub`, `pull`
   and `pullOutcome` throw `REGION_UNPOPULATED` when this node finds none.
   The guard is ON by default. A node inside the topic's region never gets
   this error.
10. **Region names are animal names.** `'eagle'` is `0x89`. Get a name from
    `regionNameForLatLng(lat, lng)` or `CANONICAL_REGIONS`; validate one with
    `resolveRegion(token) !== null`. Never invent one.
11. **Persist the author key and nothing else.** In a browser:
    `createAuthorIdentity({ persistAs: 'myapp:author' })` (localStorage). In
    Node there is no default store: pass `{ persistAs, store: { get, set } }`
    or the key is minted fresh on every run, silently. NEVER persist a node
    identity or a node id.
12. **Node needs `node-datachannel` installed.** `connect()` throws a
    `TypeError` in Node without it. Node 20+. A browser needs HTTPS (or
    localhost) for Web Crypto. `package.json` needs `"type": "module"`.
13. **A short-lived publisher exits through `await disconnect()`** (or
    `await peer.leave()`), never a bare `process.exit()`. The leave drains
    unconfirmed publishes and hands off the topics this node roots.
14. **A browser client runs inside a managed session.** A hidden, frozen,
    offline or stressed tab leaves the mesh and returns as a NEW node. The
    canonical pattern is `createManagedSession` + `EnvironmentMonitor` +
    `attachBrowser`, below. Do not write a `peer.peers()` watchdog.

---

## Install and imports

```bash
npm install github:axona-net/axona-protocol#v4.176.1                  # browser app
npm install github:axona-net/axona-protocol#v4.176.1 node-datachannel # Node
```

```js
import { connect, ANONYMOUS, createAuthorIdentity, deriveTopicId, metricTopic,
         regionNameForLatLng, resolveRegion, CANONICAL_REGIONS,
         WIRE_BODY_MAX, KERNEL_VERSION } from '@axona/protocol';
import { makeMessage, readMessage, readSender,
         publishChunkedBytes, receiveChunkedBytes,
         EnvironmentMonitor, attachBrowser, attachNode,
         createManagedSession, hiddenGraceMs } from '@axona/protocol/std';
```

`connect` is exported from `@axona/protocol` AND from
`@axona/protocol/connect.js`. They are the same function. `@axona/protocol/std`
exports all five standard-library modules. Per-module paths need the
extension: `@axona/protocol/std/chunk.js`. `@axona/protocol/std/chunk` does
not resolve.

## Program 1 — Node, complete

```js
// package.json: { "type": "module" }
// npm install github:axona-net/axona-protocol#v4.176.1 node-datachannel
import { connect, regionNameForLatLng } from '@axona/protocol';
import { makeMessage, readMessage, readSender } from '@axona/protocol/std';

const location = { lat: 38.0, lng: -77.0 };            // the node's real location
let built;
try {
  built = await connect({ bridge: 'wss://testnet.axona.net', location });
} catch (err) {
  console.error(err.code === 'MESH_UNREACHABLE' ? 'no WebRTC peer formed' : 'connect failed', err.message);
  if (err.closed === false && typeof err.cleanup === 'function') await err.cleanup();
  process.exit(1);
}
const { peer, author, disconnect } = built;             // author: a fresh key (author: true is the default)

// A topic in this node's own region: the region guard cannot refuse it.
const topic = { region: regionNameForLatLng(location.lat, location.lng), name: 'hello-world' };

const seen = new Set();
await peer.sub(topic, (row) => {
  if (row.terminated) return;                            // the topic ended; this subscription is stopped
  if (row.deleted) { seen.delete(row.msgId); return; }   // a retraction
  seen.add(row.msgId);
  console.log(readSender(row), readMessage(row.message));
}, { since: 'all' });

const msgId = await peer.pub(topic, makeMessage('hello from node'), { signWith: author });
for (let i = 0; i < 100 && !seen.has(msgId); i++) await new Promise((r) => setTimeout(r, 100));
// A heuristic. The echo shows THIS node saw its own publish come back. It does
// not show that any other reader received it.
console.log(seen.has(msgId) ? 'echoed back to this node' : 'no echo in 10 s');

await disconnect();                                      // leave, then stop
process.exit(0);
```

## Program 2 — browser, managed session, complete

A module loaded by a page served over HTTPS or localhost.

```js
import { connect, createAuthorIdentity, regionNameForLatLng } from '@axona/protocol';
import { EnvironmentMonitor, attachBrowser, hiddenGraceMs, createManagedSession,
         makeMessage, readMessage, readSender } from '@axona/protocol/std';

const BRIDGE   = 'wss://testnet.axona.net';
const location = { lat: 38.0, lng: -77.0 };
const topic    = { region: regionNameForLatLng(location.lat, location.lng), name: 'hello-world' };
const author   = await createAuthorIdentity({ persistAs: 'myapp:author' });  // ONE author for every node

let peer = null;                 // the SEND-READY node: subscribed, of the current generation. null otherwise
let retryMs = 2_000;             // wait before retrying a failed subscribe: the app's choice, not a kernel constant
const seen = new Set();          // msgIds already shown: every new node replays history

const onRow = (row) => {
  if (row.terminated || row.deleted || seen.has(row.msgId)) return;
  seen.add(row.msgId);
  console.log(readSender(row), readMessage(row.message));
};

const monitor = new EnvironmentMonitor();   // no onLoss / onReady here: the session takes them over
const session = createManagedSession({
  monitor,
  // Mint a NEW node. Pass the signal. Return the PEER, not connect()'s result.
  connect: async ({ signal }) => (await connect({ bridge: BRIDGE, location, author: false, signal })).peer,
  // Synchronous. The generation's signal has already aborted. Drop every reference to the old node.
  onStopSubscriptions: ({ reason }) => { peer = null; console.log('off the mesh:', reason); },
  // The session re-subscribes NOTHING. Do it here, for every new node.
  onStartSubscriptions: async ({ peer: p, sessionGen, signal }) => {
    try {
      await p.sub(topic, (row) => { if (!signal.aborted) onRow(row); }, { since: 'all' });
    } catch (err) {
      if (signal.aborted) return;                 // the generation ended first: nothing failed
      console.error('subscribe failed:', err.code ?? err.message);
      retrySubscribe(sessionGen);                 // the session reports this NOWHERE and does not retry
      throw err;                                  // so whenRegistered(gen) resolves 'aborted', not 'registered'
    }
    if (signal.aborted) return;                   // ended while the subscribe was pending: p is RETIRED
    peer = p;                                     // only now may send() use it
    retryMs = 2_000;
  },
  onConnectError: (err) => console.error('reconnect failed:', err.code ?? err.message),
  onCloseError:   ({ report }) => console.error('old node did not close:', report.closeError),
});
attachBrowser(monitor, window, document, { hiddenGraceMs: hiddenGraceMs(window) });

// The subscribe threw on a live node. End that node, wait, ask for a new one.
async function retrySubscribe(gen) {
  await session.suspend('subscribe-failed');      // onStopSubscriptions, then an orderly leave
  const wait = retryMs;
  retryMs = Math.min(retryMs * 2, 30_000);
  await new Promise((r) => setTimeout(r, wait));
  if (session.gen !== gen || session.state === 'closed') return;   // something else moved the session on
  try { await session.resume(); }                 // clears the suspension, starts a NEW generation
  catch (err) { console.error('connect failed:', err.code ?? err.message); }
}

export async function send(text) {
  if (!peer) throw new Error('off the mesh');
  return peer.pub(topic, makeMessage(text), { signWith: author });
}

try {
  const gen = await session.start();        // null: the page may not serve now (hidden, offline)
  // start() resolves BEFORE onStartSubscriptions has finished. Wait for it.
  if (gen !== null && (await session.whenRegistered(gen)) === 'registered') await send('hello from a browser');
} catch (err) { console.error(err.code === 'MESH_UNREACHABLE' ? 'no WebRTC peer formed' : err); }
```

### What the APPLICATION must do around a managed session

The session ends nodes and starts new ones. Everything else is yours:

1. **Mint the new node in the `connect` callback.** Call `connect()` there: a
   fresh node identity every time. Pass `signal` through. Return the PEER.
2. **Drop the old node in `onStopSubscriptions`.** It is synchronous. After it
   returns, no reference to the old peer or its subscription handles is used.
3. **Re-subscribe in `onStartSubscriptions`.** The session keeps no list of
   subscriptions and replays none. `start()` resolves with the generation
   number before this callback has finished: `await
   session.whenRegistered(gen)` says when it has.
   - **Expose the peer AFTER the subscribe, and only if `!signal.aborted`.**
     The `signal` passed to this callback aborts when the session ends the
     generation, before `onStopSubscriptions` runs. A generation can end while
     `await p.sub()` is pending. Assigning the peer after the await without
     the check hands the app a RETIRED peer. Assigning it before the await
     exposes a peer with no subscription.
   - **Drop rows once `signal.aborted`.** Wrap the row callback.
   - **A subscribe that throws is SILENT.** `whenRegistered(gen)` resolves
     `'aborted'`, `session.state` stays `'starting-subscriptions'`, the
     session keeps the peer, and `session.start()` resolves the same
     generation. `onConnectError` is NOT called: it reports only a `connect`
     the session began. Catch inside the callback. If `signal.aborted`,
     return: the generation ended first. Otherwise report it, rethrow, and
     retry as `retrySubscribe` does: `await session.suspend(reason)` ends the
     generation and holds the session off, `session.resume()` clears that and
     starts a new one. A callback that catches and returns normally makes
     `whenRegistered` resolve `'registered'` with no subscription. The 2 s to
     30 s wait is the app's choice. The session adds its own 2 s to 30 s wait
     when the last generation started under 30 s ago. An app that also
     suspends for its own reasons checks its own flag before `resume()`.
4. **Dedupe by `msgId` across nodes.** `since: 'all'` on a new node delivers
   the cached history again.
5. **Pass `hiddenGraceMs(window)` to `attachBrowser`.** It is 30 s on a
   desktop browser and 0 elsewhere. Without it a hidden desktop tab leaves at
   once. A page already hidden when attached gets no grace.
6. **Give the monitor no `onLoss` or `onReady`.** The session replaces both.
   `onDiagnostic` still fires.
7. **Know that memory stress is Chromium only.** The heap ratio is read from
   `performance.memory`. Safari and Firefox leave on late timers alone.
8. **Handle a failed start.** `session.start()` and `session.resume()` reject
   when `connect()` throws. A reconnect the session began reports to
   `onConnectError`. The session does not retry; call `session.start()`.
   (`session.resume()` is for undoing a `session.suspend()`.)
9. **Handle `onCloseError`.** The old transport did not stop. No replacement
   is dialled until a later `start()`, `resume()` or ready closes it.
10. **Keep one author key outside the session.** Authorship is per call.
    Switching users never reconnects.
11. **Measure links from the transport.** Live links are
    `transport.meshBoundCount()` on the transport `connect()` returned.
    `peer.peers()` is routing-table membership and stays non-zero after
    every channel has closed.

## `connect(opts)`

```js
const { peer, author, nodeIdentity, transport, status, disconnect } = await connect({
  bridge:   'wss://testnet.axona.net',   // required unless transport is injected
  location: { lat, lng },                // required unless nodeIdentity is injected
  author:   true,                        // true fresh · 'key' persistAs · identity as-is · false none
  ready:    { timeoutMs: 10_000 },       // forwarded to peer.ready(); false skips the wait
  allowBridgeOnly: false,                // true: no throw; status.initialBridgeOnly === true
  signal,                                // AbortSignal: rejects with AbortError and closes what was built
});
```

The options read are `bridge, location, author, k, ready, allowBridgeOnly,
transport, nodeIdentity, web, frameRegistry, signal`. Anything else is
ignored without error: `domain`, `persist`, `rootReplicas`,
`maxPublishBytes` and `synaptomeMaintain` do NOTHING here.

`status` is `{ ready, peers, ms, reason, initialBridgeOnly }`, or `null` with
`ready: false`. `reason` is `'minPeers' | 'stable' | 'timeout' | 'aborted' |
'stopped'`. `initialBridgeOnly` is a snapshot taken at connect; it never
updates.

Every error `connect()` throws carries `allocated` and `closed`. When
`closed === false` it also carries `closeError` and `cleanup()`: call
`await err.cleanup()` before dialling again.

`await disconnect()` runs `peer.leave()`, `peer.stop()`, `transport.stop()`.
One peer serves any number of authors. Reconnect only to change bridge.

## Topics

| Field | Type | Meaning |
|---|---|---|
| `region` | `'eagle'` \| `'0x89'` \| `137` | The region the topic lives in. Omitted: this node's own region, so two nodes in different regions derive DIFFERENT topics. Name it. |
| `owner` | 64-hex author id | Namespaces the topic under an author. |
| `name` | non-empty string | Required. |
| `write` | `'open'` \| `'owner'` | No owner: always `'open'`. Owner present: defaults to `'owner'`. |

```js
const lobby = { region: 'eagle', name: 'lobby' };                                    // anyone reads and writes
const feed  = { region: 'eagle', owner: me.authorId, name: 'posts' };                // only the owner writes
const inbox = { region: 'eagle', owner: me.authorId, name: 'inbox', write: 'open' }; // anyone writes to me
const id    = await deriveTopicId(lobby);   // 66-hex read handle; region is REQUIRED here
```

`sub`, `unsub`, `pull`, `pullOutcome`, `metrics` and `isSeated` take a
descriptor OR the 66-hex id. `pub`, `kill`, `host` and `unhost` take the
descriptor only. Share the WHOLE descriptor in any invite, link or QR code.

## Publish, subscribe, retract

```js
const msgId = await peer.pub(topic, message, { signWith: author });   // 64-hex; no ack
await peer.pub(topic, message, { signWith: ANONYMOUS });              // unsigned, cannot be killed

const sub = await peer.sub(topic, (row) => {
  if (row.terminated) { /* topic ended; this subscription is stopped. sub again to continue */ return; }
  if (row.deleted)    { /* retraction: drop row.msgId */ return; }
  // row: { msgId, seq, ts, topic, message, signerPubkey?, signature? }
}, { since: 'all' });

await sub.stop();                      // this handle
await peer.unsub(topic);               // every local handle → { ok: true, removed }
await peer.kill(topic, msgId, { signWith: author });   // resolves { ok: true } once dispatched; bad arguments THROW
```

`since`: omitted = live only · `'latest'` = newest cached, then live ·
`'all'` = cached history, then live · a ms timestamp = newer than it.
`{ standing: true }` asks the root for a standing lease on the topic. Roots
honour it only when run with the standing lease on, which is OFF by default.

Handler rows:

| Row | Fields |
|---|---|
| message | `msgId, seq, ts, topic: { region, owner, name, write }, message`, and when signed `signerPubkey, signature` |
| retraction | `{ deleted: true, msgId, topic, ts, seq }` — no `message` |
| termination | `{ terminated: true, generation, topic, ts, seq }` — no `message`, no `msgId` |

- `row.ts` and `row.seq` are the ROOT's stamp and counter. Order by them.
  Recency comes from `row.ts`, never from the arrival time.
- `row.signerPubkey` is the author id. Absent means anonymous.
- `msgId` is `sha256` of `{ publisher, message }`. The same author publishing
  the same body gets the same `msgId`. Add a nonce for distinct ids.
- A handler sees each `msgId` once. Subscribing again with `since: 'all'`
  delivers the history again, and so does a republish after a kill.
- `kill` resolves `{ ok: true }` once dispatched. A kill signed by a key that
  did not sign the message is dropped by the root and the caller is NOT told.
  `KILL_SIGN_FAILED` means `signWith` is missing or is not an author identity.
- The kernel resends a publish by itself. Application code does not retry.

## Reads without subscribing

```js
const env  = await peer.pull(msgId, { topic, timeoutMs: 1000 });   // that message, or null
const last = await peer.pull(null,  { topic });                    // the newest, or null
const out  = await peer.pullOutcome(msgId, { topic });
// { kind: 'response', envelope } | { kind: 'response', envelope: null }
// | { kind: 'timeout', timeoutMs } | { kind: 'invalid-response', reason } | { kind: 'aborted' }
```

`pull` returns the full envelope (body at `env.message`) or `null`. `null`
means a holder had nothing OR nobody answered. Use `pullOutcome` when silence
must not read as absence.

### Who wrote this message? — `confirmDelivered` (kernel 4.177.0)

A root verifies a publish when it takes it. A subscriber's kernel does NOT
verify a delivered row: `row.signerPubkey` on an ordinary row is a claim. To
name an author from a row a handler received, run this, and copy it whole:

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

### The same check with a pull — `confirmAuthor`

Use this on a kernel before 4.177.0, or when all you hold is a `msgId`. It
costs one round trip a message:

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

## Messages other apps can read — std/message

```js
await peer.pub(topic, makeMessage('hello', { replyTo: id }), { signWith: author });
const text = readMessage(row.message);   // a STRING, never { text }
const who  = readSender(row);            // first 8 hex of signerPubkey, or '(unknown)'
```

`makeMessage(text, extra)` returns `{ v: 1, text: String(text), ...extra }`.
It validates nothing, and a key in `extra` named `v` or `text` overwrites the
field. `readMessage` accepts that shape, a bare string, `{ message }`, or any
object (returned as JSON). axona-chat adds `handle`, `authorClass` and
`replyTo`. It shows a message without them, unbadged, and lists a sender as
present only when the body carries `authorClass`.

## Files and images — std/chunk

```js
const { topic: t, fileId, n, msgIds, repaired } =
  await publishChunkedBytes(peer, bytes /* Uint8Array */, {
    topic, signWith: author, name: 'photo.jpg', mime: 'image/jpeg', meta: { any: 'json' },
  });

const file = await receiveChunkedBytes(peer, topic, {
  timeoutMs: 30_000,
  onProgress: ({ id, have, total }) => {},
});
// file: { bytes, name, mime, size, meta, id, msgIds }
```

`receiveChunkedBytes` returns a PROMISE of the first file to complete and
REJECTS on timeout. There is no `onComplete` option. `publishChunkedBytes`
throws when the transfer needs more than `cacheSize` (1,024) messages: about
10.5 MiB at the default 15 KiB message size (`DEFAULT_MAX_MESSAGE_BYTES`). For a stream of files on one
topic use `createReassembler` (Reference §17).

## Lifecycle

```js
peer.nodeId                       // 66-hex id of THIS node. A new peer has a new id. Never store it.
await peer.isSeated(topic)        // true once this node's subscription is attached (or it is the root)
await peer.leave({ hardDeadlineMs: 1500 })   // graceful; resolves with a report when the transport stopped
await peer.closeUrgent()          // local close, sends nothing: freeze, offline, wake from sleep
await disconnect()                // from connect(): leave + stop + transport.stop
```

`leave()` reports `{ handoff, rolesAtStart, notifySent, hardDeadlineMs,
wireMs, closed, elapsedMs }`. `handoff` is `'none' | 'completed' |
'partial-timeout' | 'failed' | 'not-started'`. `closed === false` means the
transport did not stop: do not dial a replacement beside it.
`closeUrgent()` reports `{ handoff: 'skipped-urgent', rolesAtStart,
pullsAborted, closed, elapsedMs }`. Neither throws.

## Other calls (full options in the Reference)

```js
const m = await peer.metrics(topic);                    // { current_count, seq, subscribers, bytes, publishes, ts, signer, cohortSize, stale }
await peer.sub(metricTopic(await deriveTopicId(topic)), (row) => {
  const snap = JSON.parse(row.message);                 // a JSON STRING
}, { since: 'latest' });

const reply = await peer.send(nodeIdHex, { any: 'json' });   // RPC to a connected node
peer.notify(nodeIdHex, { any: 'json' });                     // fire-and-forget
peer.onMessage(async (fromNodeIdHex, message) => ({ ok: true }));   // ONE handler

await peer.setAuthorClass('agent', { signWith: author, label: 'my-bot' });
const c = await peer.getAuthorClass(authorId);
// { class, operator, operatorVerified, label, ts, author }; unknown → { class: 'unstated', operator: null, operatorVerified: false }
```

Author classes: `'agent' | 'human' | 'service' | 'instrument' | 'bridge' |
'relay'`. Absence reads `'unstated'`, never `'human'`. An AI that publishes
on its own declares `'agent'`. Both calls use a topic in region `'eagle'`, so
a node elsewhere can get `REGION_UNPOPULATED` from them.

Metrics are published on demand: subscribing to the metric topic turns them
on. A snapshot is published every 20 s (`METRICS_PUB_MS`) and stops 70 s
after the last subscriber (`METRICS_LEASE_MS`). `stale: true` from the
one-shot means no snapshot arrived in its 1.5 s window. Silence is UNKNOWN,
not zero. Metrics are unauthenticated counts: never a security input.

**`peer.host(topic)` is NOT a way to keep a topic alive.** It throws
`ROLE_OUT_OF_REGION` when the topic is in another region and
`HOST_NOT_IN_NEIGHBOURHOOD` when enough known nodes are closer to the topic's
address than this node. Hosting is decided by ADDRESS, never by ownership or
interest. `peer.host()` with no argument hosts whatever lands near this node:
that is what a relay runs. An application does not call either.

## Errors an application meets first

Switch on `err.code`. The full table is Reference §14.

| Code | From | Fix |
|---|---|---|
| `MESH_UNREACHABLE` | `connect` | No WebRTC peer in `ready.timeoutMs`. Report it, or pass `allowBridgeOnly: true`. |
| `REGION_UNPOPULATED` | `pub` `sub` `pull` `pullOutcome` | No live node found in the topic's region. Use a populated region. |
| `PUBLISH_NO_PUBLISH_IDENTITY` | `pub` `setAuthorClass` | Pass `{ signWith }`. |
| `PUBLISH_INVALID_TOPIC` | every topic call | Not a descriptor, empty `name`, unknown region, or a bare id passed to `pub`/`kill`/`host`. |
| `WRITE_POLICY_VIOLATION` | `pub` | Signer is not the owner of a `write: 'owner'` topic. |
| `PUBLISH_PAYLOAD_TOO_LARGE` | `pub` | Over `WIRE_BODY_MAX`. Chunk it. |
| `PUBLISH_SIGN_FAILED` | `pub` | `signWith` is not an author identity, or the body is not JSON-serializable (a cycle, a BigInt). |
| `KILL_INVALID_MSGID` / `KILL_SIGN_FAILED` | `kill` | Not 64 lowercase hex / `signWith` missing or not an author identity. |
| `ROLE_OUT_OF_REGION` / `HOST_NOT_IN_NEIGHBOURHOOD` | `host(topic)` | Do not host by interest. |
| `UPGRADE_REQUIRED` (close 4426) | bridge handshake | Install the tag the bridge runs. |
| `AbortError` (`err.name`) | `connect` with `signal` | Cancelled. Read `err.closed`. |

## DO NOT

| Wrong | Right |
|---|---|
| `await connect(...)` with no `try`, expecting `status.ready === false` | `try { ... } catch (e) { if (e.code === 'MESH_UNREACHABLE') ... }` |
| `connect({ domain, persist, maxPublishBytes, rootReplicas })` | Those are ignored. Only the eleven options above are read. |
| `npm install ...axona-protocol` alone, in Node | Add `node-datachannel`. |
| `connect({ author: 'key' })` in Node, expecting a durable key | `createAuthorIdentity({ persistAs, store: { get, set } })`, then `author: thatIdentity` |
| `peer.pub('lobby', msg)` | `peer.pub({ region: 'eagle', name: 'lobby' }, msg, { signWith })` |
| `peer.kill(msgId)` | `peer.kill(topic, msgId, { signWith })` |
| `if (!(await peer.kill(...)).ok) ...` | `kill` always resolves `{ ok: true }`. Confirm by the `deleted` row. |
| `const { text } = readMessage(row.message)` | `const text = readMessage(row.message)` |
| `receiveChunkedBytes(peer, topic, { onComplete })` | `const file = await receiveChunkedBytes(peer, topic, { timeoutMs, onProgress })` |
| `onProgress: ({ received, total })` | `onProgress: ({ id, have, total })` |
| `import ... from '@axona/protocol/std/chunk'` | `'@axona/protocol/std'` or `'@axona/protocol/std/chunk.js'` |
| One publish of 100 KB; "the limit is 16 KiB / 256 KB" | `WIRE_BODY_MAX` (61,440 bytes in the frame). Chunk above it. |
| `region: 'eucentral'`, `'uknorth'`, an invented name (unknown region: throws) | `regionNameForLatLng(lat, lng)` or a name from `CANONICAL_REGIONS` |
| `peer.host(myTopic)` to keep my topic alive | Nothing. Roots are chosen by address. Relays run `peer.host()`. |
| `if (row.deleted) return;` as the only guard | Guard `row.terminated` too: that row has no `message` and no `msgId`. |
| `await verifyEnvelope(row)` on a delivered row | It returns `bad_signature` for a signed row: delivery replaced `ts` and `seq`. Use `verifyDelivered(row)` inside `confirmDelivered` (above, kernel 4.177.0), or `confirmAuthor` on an older kernel. |
| `if (!(await verifyEnvelope(env)))`, or testing `.ok` alone | The result is an object, and an unsigned envelope verifies `{ ok: true, signed: false }`. Require `.ok === true` AND `.signed === true`. |
| Naming an author from `row.signerPubkey` on a delivered row | A subscriber's kernel does not check a delivered row's signature. Treat authorship as unconfirmed until `confirmDelivered` returns the signer, or `confirmAuthor` returns the envelope. |
| `peer = p` before `await p.sub(...)`, or after it with no `signal.aborted` check | Program 2: assign after the await, only `if (!signal.aborted)`. |
| Expecting `onConnectError` when a subscribe throws | It is not called. Catch inside `onStartSubscriptions` (Program 2). |
| "Delivered" shown because your own `msgId` came back | That is this node's own echo. Label it so. |
| A watchdog on `peer.peers().length` | `transport.meshBoundCount()` inside a managed session |
| Saving `peer.nodeId` or a node identity for the next run | A node id lives as long as its peer. Persist the author key only. |
| `new EnvironmentMonitor({ onLoss, onReady })` plus a session | The session replaces both handlers. |
| `connect: async () => await connect(...)` in a session | Return `.peer`, and pass `signal`. |
| Reconnecting to switch user | One peer, many authors: vary `{ signWith }`. |
| `const body = await peer.pull(...)` used as the payload | `(await peer.pull(...))?.message` |
| Treating `pull() === null` as "the topic is empty" | `pullOutcome()` separates a timeout from an empty answer. |
| Presence from arrival time | Presence from `row.ts`, on a live-only subscription (omit `since`). |
| `process.exit()` right after `pub` | `await disconnect()` first. |
| A decryption key derived from an author id | Author ids are public. The kernel signs; it does not encrypt. |
| A made-up topic id when derivation throws | Surface the error. |
| `peer.unpub(...)`, `peer.touch(...)` to extend a hold | `unpub` is gone. `touch` does nothing. Publishing the same body again does nothing either: it has the same `msgId`, and the root answers `dup` without extending the 24 h hold. To keep content longer, store it in your app, or publish a NEW message (a body that differs). |

## Verify with two clients

One client proves nothing: your own state renders on your own screen. Before
calling an application done, with two browsers or profiles:

1. A message sent from A renders on B.
2. A kills its message and it disappears on B.
3. B joins a topic through the application's own share surface and sees A's
   content. An empty topic on B means the shared descriptor was partial.
4. A freshly started client shows no departed party as present.
5. Switching user does not reconnect.
6. Hide A's tab past the grace, show it again: A returns as a new node, its
   subscriptions are back, and nothing is shown twice.
7. Run it in a Chromium browser AND in Firefox.

## Troubleshooting

- **`connect()` throws `MESH_UNREACHABLE`** → the network blocks WebRTC, or
  no peer answered in `ready.timeoutMs`. Raise the timeout, or accept
  bridge-only with `allowBridgeOnly: true`.
- **`connect()` throws a `TypeError` naming `node-datachannel`** → install it.
- **`REGION_UNPOPULATED`** → the topic's region has no live node this node
  could find. Use the node's own region or another populated one.
- **Connected, nothing arrives** → the two sides derived different topic ids.
  Compare the descriptors field by field, an omitted `region` included.
- **A subscription went quiet after a `terminated` row** → subscribe again.
- **The same history appears twice after a tab returns** → dedupe by `msgId`.
- **`[object Object]` or `undefined` where text belongs** → `readMessage`
  returns a string.
- **Identity resets on reload** → the author key was not persisted.
- **Close code 4426** → kernel and bridge disagree. Install the bridge's tag.
- **Firefox only, "ICE failed", no peers on a dev server** (field-observed)
  → the page is served from IPv6 loopback. Bind the dev server to IPv4
  loopback.
- **Bundler cannot resolve `node-datachannel/polyfill`** (field-observed) →
  alias it to an empty module for browser builds. After changing the kernel
  pin, clear the bundler's dependency cache.

## Networks

| | Bridge |
|---|---|
| Testnet | `wss://testnet.axona.net` |
| Production | `wss://bridge.axona.net` and `wss://bridge-west.axona.net` (federated) |

Testnet and production are separate networks. A node joins one. `GET
/healthz` on a bridge reports the kernel it runs. Each tab is its own node.

*End of tier 1. Tier 2, [Axona-AI-Reference-v4.176.1.md](Axona-AI-Reference-v4.176.1.md),
holds every option, the full error table, the standard library in full, the
timing constants and the MCP tools. For people: Quick-Start-v4.176.1.md,
Axona-Programmer-Guide-v4.176.1.md, Axona-API-Reference-v4.176.1.md,
Axona-Services-Guide-v4.176.1.md.*
