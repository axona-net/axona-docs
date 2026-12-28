# The Axona Programmer Guide

**Build apps that have no server.** *(kernel 4.176.1 · wire 4.0)*

What would you build if there were no backend to stand up? No database, no
message broker, no API keys, nothing to deploy before the first user arrives.
Your users' browsers and devices *are* the infrastructure. They find each other,
carry each other's messages, and keep the thing alive.

This guide is for application programmers. You do NOT need to know how a
distributed hash table works, and this guide will not make you learn. The
machinery is in [Under the hood](#10-under-the-hood) at the end, and it is
optional.

> **Corrections.** Corrections made between releases of this document are
> collected in [errata.md](errata.md). Where the errata and this document
> disagree, the errata is correct.

**Companions:**

- [Quick Start](Quick-Start-v4.176.1.md): a working roundtrip in five minutes. Do it first.
- [API Reference](Axona-API-Reference-v4.176.1.md): every signature.
- [AI Grounding](Axona-AI-Grounding-v4.176.1.md): building with an AI assistant? Hand it this file.
- [Services Guide](Axona-Services-Guide-v4.176.1.md): running bridges and relays. You can skip it for a long time.
- [`examples/session-pubsub-browser`](examples/session-pubsub-browser/): the smallest browser application, in one file.

## Table of contents

1. [The five ideas](#1-the-five-ideas)
2. [First contact](#2-first-contact)
3. [Idea by idea](#3-idea-by-idea)
4. [The standard library](#4-the-standard-library)
5. [Recipes](#5-recipes)
6. [Things that will bite you](#6-things-that-will-bite-you)
7. [Errors, when they happen](#7-errors-when-they-happen)
8. [Limits worth knowing](#8-limits-worth-knowing)
9. [Going live](#9-going-live)
10. [Under the hood](#10-under-the-hood) *(optional)*
11. [Appendix: older code](#11-appendix-older-code)

---

## 1. The five ideas

Everything you do with Axona is a combination of five ideas.

1. **A peer.** Your app, running and connected. It has a *node identity* minted
   fresh on every connect. Think of it as the seat your app happens to be
   sitting in today.

2. **An author.** A signing key that says *who wrote this*. It has no location,
   works from any device, and is the only key worth saving. If your app has
   users, an author key is a user.

3. **A topic.** A place messages go. It is NOT a string. It is a small object:
   `{ region: 'eagle', name: 'lobby' }`. Anyone who writes the same fields gets
   the same place. Nobody registers a topic and no server assigns one.

4. **Publish.** Send a message to a topic, signed by an author:
   `peer.pub(topic, message, { signWith: author })`.

5. **Subscribe.** Receive a topic's messages, live and with recent history if
   you ask: `peer.sub(topic, handler, { since: 'all' })`.

Chat, feeds, presence, file sharing, multiplayer state and agent-to-agent
traffic are all arrangements of these five.

## 2. First contact

If you haven't run the [Quick Start](Quick-Start-v4.176.1.md), do it now. Its
heart is this:

```js
import { connect } from '@axona/protocol';

const { peer, author } = await connect({
  bridge:   'wss://testnet.axona.net',
  location: { lat: 38.0, lng: -77.0 },
});

const TOPIC = { region: 'eagle', name: 'quick-start-demo' };

await peer.sub(TOPIC, (env) => {
  console.log('[recv]', env.message);
}, { since: 'all' });

await peer.pub(TOPIC, 'hello, everyone', { signWith: author });
```

You publish. The network routes it. Everyone subscribed receives it, and that
includes you. The echo of your own message is how you know it went through
(§6, "There is no ack").

## 3. Idea by idea

### 3.1 The peer: your seat at the table

How does a program get onto the network? One call, pointed at a *bridge*. The
bridge is where peers first meet. After that they talk to each other directly.

```js
import { connect } from '@axona/protocol';       // also exported from '@axona/protocol/connect.js'

const { peer, author, status, transport, disconnect } = await connect({
  bridge:   'wss://testnet.axona.net',
  location: { lat: 38.0, lng: -77.0 },   // the user's real location
  author:   'myapp:author',              // browser: keep the author key in localStorage under this name
});
// status: { ready: true, peers: 13, ms: 452, reason: 'minPeers', initialBridgeOnly: false }
```

`connect()` mints the identities, opens the transport, starts the peer, and
waits until at least one WebRTC connection to another peer is up. When your app
closes, `await disconnect()` leaves and stops everything.

**`connect()` can fail, and you must catch it.** `connect()` rejects with a
`MeshUnreachableError` (`code: 'MESH_UNREACHABLE'`) when the bridge answered and
no WebRTC peer connected inside `ready.timeoutMs`, which is 10 seconds unless
you set it. A node in that state looks connected and reaches nobody, so
`connect()` refuses to hand it to you. If a user can only ever reach the bridge,
pass `allowBridgeOnly: true`. `connect()` then resolves, and
`status.initialBridgeOnly` is `true`.

`status.initialBridgeOnly` is a snapshot from the moment `connect()` returned.
It never updates. Do NOT use it to watch the connection later.

The options `connect()` reads:

| Option | Meaning |
|---|---|
| `bridge` | the `wss://` URL. Required unless you inject a `transport`. |
| `location` | `{ lat, lng }`. Sets the node's region. Required unless you inject a `nodeIdentity`. |
| `author` | `true` (default): a new author each call. A string: a durable author stored under that name. An author identity object: used as given. `false`: no author; you pass your own `signWith`. |
| `ready` | options for the wait: `{ minPeers: 4, timeoutMs: 10000, stableMs: 1500 }` are the defaults. `false` skips the wait and the `MESH_UNREACHABLE` check with it. |
| `allowBridgeOnly` | `false` by default. See above. |
| `signal` | an `AbortSignal` that cancels the connect (§5.14). |
| `k`, `transport`, `nodeIdentity`, `web` | custom wiring. See the API Reference. |

`connect()` ignores any option it does not know and says nothing. A misspelled
option is a silent default.

`status.reason` says why the wait ended: `'minPeers'` (the routing table reached
`minPeers`), `'stable'` (it stopped growing for `stableMs`), or `'timeout'`.
`status.peers` is the size of the routing table. It is NOT the number of open
connections. For that, ask the transport: `transport.meshBoundCount()`.

**In Node** `connect()` needs the `node-datachannel` package, because Node has
no WebRTC of its own. Without it `connect()` throws a `TypeError` that tells you
to install it. A browser needs nothing extra.

**Wiring a peer by hand** (your own transport, several peers on one page, a
persistence adapter) is possible: `connect()` is built from public pieces. It is
no longer shown here, because a hand-built peer that skips a step still starts
and then works badly. The [API Reference](Axona-API-Reference-v4.176.1.md) has
the constructors and the order.

**Why the location?** Axona is geographic. The first byte of every address is a
region of the Earth, and a topic is served by the nodes in its own region. Your
user in Virginia is an `eagle` node.

The node identity is disposable: new on every connect, like a dynamic IP.
`peer.nodeId` is its 66-hex id. Don't save it and don't build on it. The thing
with a lifespan is the author.

### 3.2 The author: the only key you keep

```js
import { createAuthorIdentity } from '@axona/protocol';

const author = await createAuthorIdentity({ persistAs: 'myapp:author' });
```

An author is an Ed25519 keypair. Its public half, `author.authorId`, is what
other people recognize. It appears as `signerPubkey` on every message the key
signs, from any device and any location.

`persistAs` loads the key stored under that name, or creates one and stores it.
The default store is `localStorage`. **In Node there is usually no
`localStorage`, and then `persistAs` stores nothing and raises no error**: you
get a new author every run. Pass your own store to fix that:
`createAuthorIdentity({ persistAs: 'me', store: { get, set } })`.

Leave `persistAs` out and you have a throwaway persona, which is sometimes what
you want. One app can hold several authors at once.

There is no account creation, no email verification and no password reset,
because there is nobody to reset it *with*. The key is the identity. Lose the
key, lose the identity.

### 3.3 The topic: an address you compute

```js
const lobby = { region: 'eagle', name: 'lobby' };                                    // anyone writes
const feed  = { region: 'eagle', owner: me.authorId, name: 'posts' };                // only I write
const inbox = { region: 'eagle', owner: me.authorId, name: 'inbox', write: 'open' }; // anyone writes TO me
```

Those three shapes cover most application design:

- **The open room** (`{ region, name }`): a chat, a game lobby, a public feed.
  Anyone who knows the fields can read and write.
- **The owned feed** (`owner` present; `write` defaults to `'owner'`): a blog, a
  profile, a bot's announcements. Everyone can read. Only the owner's key can
  write, and the network enforces it: the node storing the topic refuses a post
  signed by any other key.
- **The inbox** (`owner` plus `write: 'open'`): messages *to* someone. Anyone
  writes; the owner's app reads.

**Region names are animals.** `'eagle'` is the eastern United States,
`'grizzly'` the west coast, `'badger'` Britain, `'boar'` central Europe. The
world's 192 cells fold into 84 named regions, and `CANONICAL_REGIONS` lists them
for a picker. `regionNameForLatLng(lat, lng)` gives the name for a place. A
region can also be written as a hex string (`'0x89'`) or a number (`137`). The
older cell names such as `'useast'` still resolve, to `'eagle'` in that case,
but they are input aliases only. Write the animal. A name the kernel does not
know (`'eucentral'`) is an error, not a default.

Two rules keep topic bugs out of your life.

**Publisher and subscriber must use identical fields.** The topic ID is a hash
of them. `{ region: 'eagle', name: 'lobby' }` and `{ name: 'lobby' }` are the
same place only for a node that happens to sit in `eagle`: an omitted region
defaults to the region of the node making the call. Put your descriptors in one
function and call it from both sides.

**Name the region** for anything two users in different places must both find.

Need a read handle to share? `await deriveTopicId(topic)` returns the 66-hex ID.
`sub`, `pull` and `metrics` accept it in place of the descriptor. `pub` and
`kill` do not: they need the descriptor.

**A topic's region must have nodes in it.** `pub`, `sub` and `pull` throw
`REGION_UNPOPULATED` when this node is outside the topic's region and can find
no live node inside it. A node inside the region never gets that error. The
check is what this node's own connections and one routed walk reached. It is
NOT proof that the region is empty. When a walk fails or times out, the call
goes ahead.

### 3.4 Publish: signed, and fire-and-forget

```js
const msgId = await peer.pub(topic, { text: 'shipped it' }, { signWith: author });
```

The message is any JSON-serializable value. The signature travels with it, and
every receiver's kernel verifies it before your handler sees the message.

The returned `msgId` is a *content address*: a hash of the author's key and the
message. Publish the identical message under the same author twice and you get
the same `msgId`. While the root still holds the first, the second changes
nothing: the topic holds one message, and it is NOT delivered again. Any
message can later be fetched or retracted by its id.

To publish anonymously, say so: `{ signWith: ANONYMOUS }`. Leaving `signWith`
out is an error. Axona never guesses who is speaking.

**Size.** One publish must fit one wire frame. The frame is 64 KiB and 4 KiB of
it is reserved for routing fields, so the signed envelope may cost at most
61,440 UTF-8 bytes (60 KiB) as it is serialized into the frame. Over that,
`pub()` throws `PUBLISH_PAYLOAD_TOO_LARGE`. The count is bytes, not characters:
non-Latin text costs up to three bytes a character, and every quote and
backslash in your message costs one extra. The envelope's own fields (signature,
key, topic) take a few hundred bytes of the 60 KiB. For anything larger, use
`std/chunk` (§4.2).

There is no delivery callback. `pub()` resolves when the message has been handed
to the transport. See §6.

### 3.5 Subscribe: a live tail, with as much history as you ask for

```js
const sub = await peer.sub(topic, (env) => {
  if (env.terminated) return resubscribe();              // the topic's generation ended (below)
  if (env.deleted)    return removeFromUI(env.msgId);    // a retraction
  render(env.message, env.signerPubkey);                 // signerPubkey is absent on an anonymous message
}, { since: 'all' });
```

A normal delivery is an envelope: `{ msgId, seq, ts, topic, message,
signerPubkey, signature }`. `ts` is the time the topic's root stamped the
message. It is the same for every subscriber, so order by it. `seq` is the
root's counter for the topic.

Your handler also receives two rows that carry NO `message`:

| Row | Meaning | Do |
|---|---|---|
| `{ msgId, topic, deleted: true, ts, seq }` | the author retracted `msgId` | remove it from your UI |
| `{ topic, terminated: true, generation, ts, seq }` | the root ended this generation of the topic, and the kernel has stopped this subscription | if you still want the topic, call `peer.sub()` again |

A handler that reads `env.message.text` without checking for these rows throws
on the first retraction.

`since` is the replay dial:

| `since` | You receive |
|---|---|
| *(omitted)* | live messages only, from now |
| `'latest'` | the newest cached message, whatever its age, then live |
| `'all'` | everything the root still holds, then live |
| `1719954000000` | everything stamped after that time, then live |

The root holds a message for 24 hours, and holds at most 1,024 messages or
16 MiB per topic, whichever comes first.

The kernel drops a message it has already delivered to you, by `msgId`.
`sub.stop()` ends one subscription. `peer.unsub(topic)` ends all of yours for
that topic.

## 4. The standard library

What does every application end up writing for itself? A message shape, a way
to send a file, and something to decide when a tab should leave the network.
The kernel ships those as `std`: five modules built only on the public peer
API.

```js
import { makeMessage, receiveChunkedBytes, createManagedSession } from '@axona/protocol/std';   // everything
import { readSender } from '@axona/protocol/std/message.js';                                     // or one module
```

The per-module path needs the `.js`. `@axona/protocol/std/message` does not
resolve.

| Module | Gives you |
|---|---|
| `std/message.js` | `makeMessage`, `readMessage`, `readSender`: one message shape every app can render |
| `std/chunk.js` | `publishChunkedBytes`, `receiveChunkedBytes`, `chunkBytes`, `createReassembler`: files over pub/sub |
| `std/environment.js` | `EnvironmentMonitor`, `attachBrowser`, `attachNode`: can this device serve right now? |
| `std/session.js` | `createManagedSession`: leave the network at once, come back as a new node |
| `std/desktop.js` | `isDesktopBrowser`, `hiddenGraceMs`: the 30-second grace for a hidden desktop tab |

`std` is for clients: browser apps and interactive Node programs. Relays do not
carry it.

### 4.1 `std/message.js`: one shape for text

`pub()` accepts any JSON value and `sub()` hands it back untouched. That is the
right freedom for the kernel and the wrong one for two apps sharing a topic: one
publishes `{ text, node }`, the other publishes `"Name: body"`, and each renders
the other's message as `[object Object]` or not at all. This happened on
testnet. The convention fixes it.

```js
import { makeMessage, readMessage, readSender } from '@axona/protocol/std/message.js';

await peer.pub(topic, makeMessage('hello', { handle: 'Ada' }), { signWith: author });

await peer.sub(topic, (env) => {
  if (env.deleted || env.terminated) return;
  const text = readMessage(env.message);   // a STRING, always
  const who  = readSender(env);            // first 8 hex of the verified signer
  show(who, text);
});
```

**The shape** is `{ v: 1, text, ...extra }`.

- `makeMessage(text, extra = {})` returns `{ v: 1, text: String(text ?? ''), ...extra }`.
- `readMessage(body)` returns a **string**. It is NOT an object:
  `const { text } = readMessage(m)` gives you `undefined`. It returns
  `body.text` when that is a string, a bare string as it is, `body.message` when
  that is a string, `''` for `null`, and the JSON of any other object. It never
  returns `[object Object]`.
- `readSender(env, len = 8)` returns the first `len` hex characters of
  `env.signerPubkey`. For an unsigned message it falls back to a `node` or
  `from` string inside the body, then to `'(unknown)'`.
- `MESSAGE_FORMAT` is `1`.

**`makeMessage` validates nothing.** It does not check the size, the types of
your extras, or that `text` is a string (it converts it). And `extra` is spread
LAST, so `makeMessage('hi', { text: 'bye', v: 9 })` returns
`{ v: 9, text: 'bye' }`. Never spread untrusted input into `extra`.

**The sender is not in the body.** The verified sender is `env.signerPubkey`.
Anything inside the body that names a sender was typed by the publisher and
proves nothing.

**The extras axona-chat adds.** There is no registry of extras. These four are
what the reference application sends and reads, and a second app on a chat topic
should use the same names:

| Extra | Type | Set by chat as | Trust |
|---|---|---|---|
| `handle` | string | the display name of the sending persona | self-asserted; show it, don't rely on it |
| `authorClass` | string | the persona's declared class (`'human'` unless the user changed it) | self-asserted. Chat draws its badge from `peer.getAuthorClass(env.signerPubkey)`, which is signed, and not from this field |
| `replyTo` | `msgId` string | the message this one answers | a pointer; the target may have expired |
| `md` | string | *chat does not send it* | chat renders `md` in place of `text` when it is present, as Markdown |

A message that carries `md` should carry `text` too, as the plain reading for
apps that do not render Markdown.

Because a `makeMessage` body carries no timestamp, publishing the same body
under the same author again produces the same `msgId`. That makes a retry safe
(§5.11).

### 4.2 `std/chunk.js`: files

How do you send something bigger than one publish? Cut it into messages and put
it back together on the other side.

```js
import { publishChunkedBytes, receiveChunkedBytes } from '@axona/protocol/std/chunk.js';

const drop = { region: 'eagle', name: 'myapp:drop:' + crypto.randomUUID() };   // one topic per file

// sender
const sent = await publishChunkedBytes(peer, fileBytes /* Uint8Array */, {
  topic: drop, signWith: author,
  name: 'demo.png', mime: 'image/png', meta: { caption: 'the harbour' },
});
// sent: { topic, fileId, n, msgIds, repaired }

// receiver
try {
  const file = await receiveChunkedBytes(peer, drop, {
    timeoutMs: 30000,
    onProgress: ({ id, have, total }) => bar.set(have / total),
  });
  // file: { bytes, name, mime, size, meta, id, msgIds }
  showImage(file.bytes, file.mime);
} catch (err) {
  // timed out: err.message names the missing chunk indices
}
```

`receiveChunkedBytes` returns a **promise**. There is no `onComplete` option. It
resolves with the first file that completes on the topic and rejects when
`timeoutMs` (30 seconds by default) passes first. It subscribes with
`since: 'all'` and stops its own subscription before it settles.

`publishChunkedBytes` publishes a manifest and then the chunks, 12 ms apart. It
then reads the topic back, up to four times, and publishes again whatever was
missing after each of the first three reads. `repaired` counts those re-sends.
The read-back is best effort: it never throws.

**The figures, at the defaults.** Each chunk message is kept under 15 KiB, which
is 10,752 bytes of your file per chunk. The sender refuses a file that needs
more than 1,024 messages, the number a topic's cache holds, because a receiver
who arrives later could never collect them all. That is a ceiling of 10,999,296
bytes, about 10.5 MB. A larger file throws before anything is published.

**Keep the `msgIds`.** They are what you pass to `peer.kill()` to retract the
file later. The receiver gets the same list, so the same author on another
device can retract too.

**A topic that carries many files** (an image channel) needs a long-lived
subscription and `createReassembler(onComplete, { onProgress })`, which tracks
every file by its id and calls `onComplete({ id, name, mime, size, bytes, meta })`
once for each. Feed it with `reassembler.accept(env.message)` from your own
`sub` handler. `chunkBytes(bytes, opts)` is the splitter on its own: it returns
`{ messages, fileId, n }` and publishes nothing.

### 4.3 `std/environment.js`: can this device serve right now?

A node on the mesh carries other people's traffic. A tab the browser has frozen
cannot, and neither can a laptop with its lid shut. The `EnvironmentMonitor` is
the one place that decides *this runtime cannot serve*, and later *it can
again*.

It touches no peer. It takes signals and calls you back.

```js
import { EnvironmentMonitor, attachNode } from '@axona/protocol/std/environment.js';
import os from 'node:os';

const monitor = new EnvironmentMonitor({
  onLoss:  ({ reason, urgent, hardDeadlineMs }) => console.log('cannot serve:', reason, urgent ? '(close now)' : `(leave within ${hardDeadlineMs} ms)`),
  onReady: ({ reason }) => console.log('can serve again:', reason),
  onDiagnostic: ({ kind }) => console.log('noted:', kind),
});
const detach = attachNode(monitor, { os });     // in a browser: attachBrowser(monitor, window, document, { hiddenGraceMs })

monitor.signal('network-offline');   // cannot serve: network-offline (close now)
monitor.signal('network-online');    // can serve again: network-online
console.log(monitor.serving);        // true
detach();
```

Each signal is one of four kinds. An **urgent** loss means the sockets may
already be dead: close locally and send nothing. An **orderly** loss means the
runtime can still talk: leave, inside one deadline. A **restore** clears a
condition. A **diagnostic** is reported and never acted on.

What `attachBrowser` turns into signals:

| The browser says | Signal | Kind |
|---|---|---|
| tab hidden | `visibility-hidden` | orderly, 1.5 s deadline, after the grace you pass (0 by default) |
| `pagehide` | `pagehide` | orderly, 1 s deadline, never delayed |
| `freeze` | `page-freeze` | urgent |
| `offline` | `network-offline` | urgent |
| the wall clock jumps more than 2.5 s ahead of the monotonic clock between two ticks | `os-suspend-sleep` | urgent |
| ticks more than 1 s late, or a nearly full heap, for 10 s | `runtime-stress` | orderly, 1.5 s deadline |
| tab visible, `pageshow`, `resume`, `online` | the matching restore | restore |

Five things to know:

- **`monitor.serving`** is `true` when nothing blocks. `monitor.blocking` is the
  set of reasons.
- **A hidden tab that gets cut off stays off until it is visible.** If a hidden
  tab goes offline and comes back online, it does not return. It returns when
  the user looks at it.
- **After a sleep** the monitor waits for two consecutive ticks no more than
  350 ms apart before it says ready, with ticks every 250 ms while it waits.
- **Memory stress is Chromium only.** The heap is read from
  `performance.memory`, and no other browser provides it. Safari and Firefox
  leave on late ticks and never on memory. The heap threshold is 90% of the
  limit.
- **A page already hidden when you attach gets no grace.** How long it has been
  hidden is unknown, so the monitor signals `visibility-hidden` at once.

`attachNode(monitor, { os })` gives a Node program the clock checks and a watch
on its network interfaces. A Node program does NOT leave on late ticks unless
you build the monitor with `stressLeave: true`.

### 4.4 `std/session.js`: leave at once, return as a new node

What should happen to your peer when the monitor says the device cannot serve?
It should leave, now. And when the device can serve again, your app should come
back as a **new node**, with a new id, and subscribe again.

`createManagedSession` runs that cycle. Each turn of it is a *generation*: one
peer under one fresh node identity.

```js
import { connect } from '@axona/protocol';
import { createManagedSession, EnvironmentMonitor, attachBrowser, hiddenGraceMs } from '@axona/protocol/std';

let peer = null;                 // the SEND-READY peer: subscribed, of the current generation. null otherwise
let retryMs = 2_000;             // wait before retrying a failed subscribe: your choice, not a kernel constant
const monitor = new EnvironmentMonitor();

const session = createManagedSession({
  monitor,
  connect: async ({ gen, signal }) => {
    const { peer } = await connect({ bridge: BRIDGE, location: HERE, author: false, signal });
    return peer;                                    // a NEW node every time
  },
  onStopSubscriptions:  ({ reason, urgent }) => { peer = null; },             // synchronous; the signal has aborted
  onStartSubscriptions: async ({ peer: p, nodeId, sessionGen, signal }) => {
    try {                                                                     // subscribe AGAIN, every generation
      await p.sub(TOPIC, (env) => { if (!signal.aborted) onEnvelope(env); }, { since: 'all' });
    } catch (err) {
      if (signal.aborted) return;                   // the generation ended first: nothing failed
      showOffline(err);
      retrySubscribe(sessionGen);                   // the session reports this nowhere and does not retry
      throw err;                                    // whenRegistered(gen) resolves 'aborted'
    }
    if (signal.aborted) return;                     // ended while the subscribe was pending: p is retired
    peer = p;                                       // only now may the app send on it
    retryMs = 2_000;
  },
  onDisconnected: ({ reason, report }) => {},      // the old node's transport has stopped
  onConnectError: (err) => showOffline(err),       // a return the session started, whose connect() threw
  onCloseError:   ({ report }) => {},              // the old transport would not stop
});

// The subscribe threw on a live node. End that node, wait, ask for a new one.
async function retrySubscribe(gen) {
  await session.suspend('subscribe-failed');        // onStopSubscriptions, then an orderly leave
  const wait = retryMs;
  retryMs = Math.min(retryMs * 2, 30_000);
  await new Promise((r) => setTimeout(r, wait));
  if (session.gen !== gen || session.state === 'closed') return;   // something else moved the session on
  try { await session.resume(); }                   // clears the suspension, starts a NEW generation
  catch (err) { showOffline(err); }
}

attachBrowser(monitor, window, document, { hiddenGraceMs: hiddenGraceMs(window) });
await session.start();
```

`connect`, `onStopSubscriptions` and `onStartSubscriptions` are required. The
complete page is in
[`examples/session-pubsub-browser`](examples/session-pubsub-browser/).

**What the session does:**

- On a loss it calls `onStopSubscriptions` synchronously and aborts that
  generation's `signal`. Then it closes the peer: `peer.closeUrgent()` for an
  urgent loss, `peer.leave({ hardDeadlineMs })` for an orderly one.
- It calls `onDisconnected` only when the old transport has confirmed its stop.
- When the monitor says ready, it starts ONE new generation: it calls your
  `connect`, then `onStartSubscriptions`.
- It never runs two transports at once. If the old transport will not stop, it
  calls `onCloseError`, reports the state `'close-failed'`, and dials nothing
  until a later `start()`, `resume()` or ready from the monitor gets the old
  one closed.
- It bounds a connect at 30 seconds, and it backs off when generations are
  short: if the last one started less than 30 seconds ago, it waits 2 seconds
  before the next, doubling to 30.

**What your application must do itself:**

- **Mint the new node.** The session compares node ids. It does not make them.
  Your `connect` callback must build a new peer each time, and calling
  `connect()` does that. Pass the `signal` through, so a cancelled generation
  stops connecting.
- **Subscribe again.** The session keeps no list of your topics. Every
  `peer.sub()` belongs in `onStartSubscriptions`, and it runs on every
  generation.
- **Stop using the old peer.** After `onStopSubscriptions` returns, nothing of
  that peer may be used. Drop your reference in that callback.
- **Expose the peer after the subscribe, and only if the generation is still
  current.** The `signal` handed to `onStartSubscriptions` aborts when the
  session ends that generation, just before `onStopSubscriptions` runs. A
  generation can end while `await p.sub()` is pending: an urgent close, a tab
  hidden on a phone. Code that then writes `peer = p` after the await has put
  back a RETIRED peer. Code that writes it before the await offers a peer with
  no subscription. Assign after the await, inside `if (!signal.aborted)`, and
  drop rows once the signal has aborted.
- **Catch a subscribe that fails.** If `onStartSubscriptions` throws, the
  session tells nobody. `whenRegistered(gen)` resolves `'aborted'`,
  `session.state` stays `'starting-subscriptions'`, the session keeps the peer,
  and `session.start()` resolves the same generation again. `onConnectError`
  is NOT called: it reports only a `connect` the session itself began. Catch
  inside the callback. If `signal.aborted`, return: the generation ended first.
  Otherwise report the error, rethrow it, and retry as `retrySubscribe` does.
  `session.suspend(reason)` ends the generation with an orderly leave and
  holds the session off. `session.resume()` clears that and starts a new
  generation. A callback that catches and returns normally makes
  `whenRegistered` resolve `'registered'` with nothing subscribed. The 2 to 30
  second wait is the sample's choice. The session adds its own wait on top
  when the last generation started less than 30 seconds ago. An app with a
  suspend of its own checks its own flag before it calls `resume()`. Do not
  retry an error that cannot change, such as `PUBLISH_INVALID_TOPIC`.
- **Pass the grace.** `attachBrowser` waits 0 ms by default: every hidden tab
  leaves at once. Pass `hiddenGraceMs: hiddenGraceMs(window)` to give a desktop
  browser 30 seconds. A phone or tablet still leaves at once.
- **Expect history twice.** A new node replays `since: 'all'` from the start.
  Key your UI by `msgId`.
- **Retry a failed return.** When the session's own reconnect throws (no mesh
  formed, say), it tells `onConnectError` and stops. It does not try again by
  itself. Call `session.start()` on a timer or a button. `start()` does nothing
  when a generation is already live.

**The session takes over the monitor.** It replaces the monitor's `onLoss` and
`onReady` handlers with its own. Handlers you passed to the
`EnvironmentMonitor` constructor for those two stop firing. `onDiagnostic` still
fires.

The rest of the handle:

| Member | Meaning |
|---|---|
| `session.start()` | start a generation. Resolves to its number, or `null` if the page cannot serve yet. Rejects if your `connect` throws. |
| `session.suspend(reason, { urgent })` | end the current generation and stay off until `resume()` |
| `session.resume()` | undo a suspend and start a generation |
| `session.close()` | end for good: an orderly leave, then nothing more |
| `session.state` | `'idle'`, `'connecting'`, `'starting-subscriptions'`, `'active'`, `'stopping'`, `'disconnected'`, `'close-failed'`, `'closed'` |
| `session.gen`, `session.peer` | the current generation number and its peer (`null` while off) |
| `session.whenRegistered(gen)` | resolves once your `onStartSubscriptions` has settled for that generation. `start()` resolves BEFORE that, so await this before you publish. It resolves `'aborted'` for a generation that ended first, and for one whose `onStartSubscriptions` threw |
| `session.whenSeated(gen, { topics, timeoutMs })` | resolves `{ status: 'seated' \| 'partial-timeout' \| 'aborted', seated, timedOut }` when `peer.isSeated(topic)` is true for the topics, or 5 seconds pass |

`'seated'` proves the node holds a subscription seat on the topic. It does NOT
prove your app has finished reading the replay.

### 4.5 `std/desktop.js`: the one user-agent read

Why does a desktop get 30 seconds and a phone none? The module's own note gives
the reason: iOS suspends a hidden page in about three seconds, and Android cuts
its background network inside a minute. A node that waits there is stopped
mid-wait and never leaves. A desktop browser keeps a hidden tab running, and a
person flipping between tabs should not leave the mesh on every flip.

```js
import { isDesktopBrowser, hiddenGraceMs, DESKTOP_HIDDEN_GRACE_MS } from '@axona/protocol/std/desktop.js';

isDesktopBrowser(window);   // true only for a browser that positively identifies as desktop
hiddenGraceMs(window);      // 30000 on a desktop browser, 0 anywhere else
DESKTOP_HIDDEN_GRACE_MS;    // 30000
```

The kernel itself reads no user-agent string. This module is the one place an
application does, so every application does it the same way. An iPhone, an
Android device, and an iPad that sends a Mac user-agent all count as NOT
desktop. So does anything the function cannot identify: a wrong "desktop" is a
node that never leaves, and a wrong "not desktop" is one extra reconnect.

## 5. Recipes

Each recipe assumes the `peer` and `author` from §3.1, inside a managed session
(§4.4) if it is a browser app.

### 5.1 A chat room

```js
import { makeMessage, readMessage, readSender } from '@axona/protocol/std';

const room = (name) => ({ region: 'eagle', name: `chat:${name}` });

async function join(name, onMessage) {
  return peer.sub(room(name), (env) => {
    if (env.deleted || env.terminated) return;
    onMessage({ id: env.msgId, text: readMessage(env.message), from: readSender(env), at: env.ts });
  }, { since: 'all' });          // newcomers see recent history
}

async function say(name, text) {
  return peer.pub(room(name), makeMessage(text), { signWith: author });
}
```

There is no step that creates the room. The first person to publish *is* the
room coming into existence.

### 5.2 A personal feed, and reading someone else's

```js
const myFeed = { region: 'eagle', owner: author.authorId, name: 'posts' };

await peer.pub(myFeed, { title: 'First post', body: '…' }, { signWith: author });
```

Only your key can write it. For a friend to read it they need two facts: your
`authorId` and the region you keep the feed in. Hand those over any way you
like, then:

```js
const theirFeed = { region: 'eagle', owner: theirAuthorId, name: 'posts' };
await peer.sub(theirFeed, (env) => { if (env.message) renderPost(env.message); }, { since: 'all' });
```

### 5.3 An inbox

```js
const inboxOf = (authorId) => ({ region: 'eagle', owner: authorId, name: 'inbox', write: 'open' });

// anyone sends:
await peer.pub(inboxOf(theirAuthorId), makeMessage('hi!'), { signWith: author });
// the owner reads:
await peer.sub(inboxOf(author.authorId), (env) => {
  if (env.message) showDM(env.signerPubkey, readMessage(env.message));
}, { since: 'all' });
```

`env.signerPubkey` tells the owner who sent each message. An inbox is NOT
private: anyone who knows the owner's `authorId` can subscribe to it. Encrypt
the body if it matters. Encryption is the application's job.

### 5.4 Who's here? (presence)

```js
const presence = { region: 'eagle', name: 'myapp:presence' };
const here = new Map();   // authorId -> last heartbeat stamp

setInterval(() => peer?.pub(presence, { at: Date.now() }, { signWith: author }).catch(() => {}), 30_000);

await peer.sub(presence, (env) => {
  if (env.message && env.signerPubkey) here.set(env.signerPubkey, env.ts);
});
// online = a heartbeat stamped within the last 90 s
const online = [...here].filter(([, t]) => Date.now() - t < 90_000);
```

Presence is a topic everyone heartbeats into. Three details matter.

**Every heartbeat body must differ.** That is what `at: Date.now()` is for. Two
identical bodies from one author have one `msgId`, and the root drops the second
as a copy of a message it already holds. A constant heartbeat is delivered once
and then never again for 24 hours.

**The subscription is live-only**, with no `since`. Replaying a day of old
heartbeats is noise.

**Recency reads `env.ts`**, the root's stamp, never the local clock at delivery
and never the `at` the publisher wrote. A heartbeat that *arrives* now may have
been *published* hours ago.

### 5.5 Taking it back (kill)

```js
const msgId = await peer.pub(room('general'), makeMessage('typo galore'), { signWith: author });
await peer.kill(room('general'), msgId, { signWith: author });   // the SAME author key
```

Every subscriber's handler receives `{ msgId, deleted: true }`.

**`kill()` resolves `{ ok: true }` as soon as the kill is sent. That is all it
tells you.** The topic's root accepts the kill only if its signer is the signer
of the stored message. Sign with a different author and the root ignores it,
and `kill()` still resolved `{ ok: true }`. Nothing reports the refusal to the
caller. To know a retraction worked, watch for the `deleted` row on your own
subscription.

`kill()` throws only for a local fault: `KILL_INVALID_MSGID` when the id is not
64 hex characters, `KILL_SIGN_FAILED` when `signWith` is missing or is not an
author identity.

Retraction is cooperative. A device that already displayed the message has
displayed it. And an anonymous message can never be killed: no key, no proof it
was yours.

### 5.6 Sharing files

See §4.2.

### 5.7 Direct messages, device to device

Pub/sub addresses *audiences*. To address one connected device:

```js
peer.onMessage(async (fromNodeId, msg) => ({ pong: msg.ping }));   // one handler; a second call replaces it
const reply = await peer.send(someNodeId, { ping: 1 });            // resolves with the handler's return value
await peer.notify(someNodeId, { fyi: true });                      // no reply
```

Node ids come from `peer.peers()` and `peer.onPeerJoin`. `send()` throws
`TRANSPORT_PEER_UNREACHABLE` when this node has no route to the target. A node
id is a *session*, not a person, and it changes every time that device
reconnects. For person-to-person, use an inbox (§5.3).

### 5.8 How busy is this topic?

```js
import { metricTopic, deriveTopicId } from '@axona/protocol';

const snap = await peer.metrics(topic, { timeoutMs: 25_000 });
// { current_count, seq, subscribers, bytes, publishes, ts, signer, cohortSize, stale }

await peer.sub(metricTopic(await deriveTopicId(topic)), (env) => {
  if (!env.message) return;
  const m = typeof env.message === 'string' ? JSON.parse(env.message) : env.message;
  badge.textContent = `${m.subscribers} watching`;
}, { since: 'latest' });
```

Metrics are published on demand. Your subscription to the metric topic is what
switches them on, and while anyone is subscribed the topic's root publishes a
snapshot every 20 seconds.

**The one-shot can miss.** `peer.metrics(topic)` listens for 1.5 seconds by
default. The root publishes a snapshot when the demand reaches it, unless it
published one in the last 20 seconds; then the next one waits for that 20
second cycle. If no snapshot lands inside your window the call returns
`stale: true` with every count at zero. Pass `timeoutMs: 25_000` to span one
full cycle, or subscribe as above and keep the subscription open. How long the
demand takes to reach the root was not measured at 4.176.1.

**A result can come from cache.** The call reads the metric topic from its
history, so a snapshot published before you asked counts, and `stale` is then
`false`. Check `snap.ts`: it is the root's clock when it took the newest
snapshot in the result.

- **`stale: true` means *unknown*.** It does NOT mean zero.
- **Counts are advisory.** The metric topic is open and anyone can publish to
  it. Decorate with the numbers. Never authorize with them.

### 5.9 Remembering your users

For most apps persistence is one line: `createAuthorIdentity({ persistAs })`,
or `connect({ author: 'myapp:author' })`. The node identity is minted new each
connect. Subscriptions are made again on each start. The network holds the last
24 hours of a topic. Anything your app must keep longer, store like any other
app data.

### 5.10 If your author is a bot, say so

```js
await peer.setAuthorClass('agent', { signWith: author, label: 'ticker-bot' });

const info = await peer.getAuthorClass(someAuthorId);   // { class, operator, operatorVerified, label, ts }
```

A voluntary, signed declaration that a key is operated by software. The classes
are `'agent'`, `'human'`, `'service'`, `'instrument'`, `'bridge'` and `'relay'`.
A key that has declared nothing, or whose declaration does not verify, reads as
`'unstated'`. The declaration gates nothing. Readers use it to badge, rank or
filter.

### 5.11 Staying connected: sleep, hidden tabs, and coming back

What happens to your session when the laptop lid closes? On 2026-08-05 a chat
tab slept overnight and woke showing "Seeking Peers" for ten hours. It received
nothing. A message typed into it did something worse than fail: `pub()`
resolved, the node with no peers made itself the topic's root, delivered its own
echo, and the message showed as sent. It existed in that one tab's memory and
nowhere else.

An earlier version of this guide taught a watchdog on `peer.peers().length`.
**Don't use it.** `peers()` is the routing table, and a member whose connection
has closed stays in the table. A tab whose every connection had closed read as
healthy and was never rebuilt.

The pattern axona-chat uses now has two parts, and the first does most of the
work.

**1. A managed session with an environment monitor (§4.3, §4.4).** The page
leaves the mesh the moment it cannot serve, and comes back as a new node when
it can:

| The page | What happens |
|---|---|
| is hidden, on a phone or tablet | leaves at once |
| is hidden, on a desktop browser | leaves after 30 seconds; nothing happens if it is shown again first |
| gets `pagehide` | leaves, 1 second deadline |
| is frozen, goes offline, or the machine sleeps | closes locally, sends nothing |
| is under stress for 10 seconds | leaves; returns after 10 seconds of good ticks |
| can serve again | connects as a NEW node and your `onStartSubscriptions` runs |

That table is true only if your app does its half: mint the node in `connect`,
subscribe in `onStartSubscriptions`, pass `hiddenGraceMs(window)`. §4.4 lists
all of it.

**2. A watchdog for the node that is allowed to serve and has nobody to talk
to.** The session handles the device. It does not notice a visible, online tab
whose connections have all died. Chat checks every 5 seconds, and reads open
connections from the transport `connect()` returned:

```js
let transport = null;                      // set from connect()'s result, inside the session's connect callback
let zeroSince = null;                      // when THIS generation's links first read 0
let watchedGen = 0;

const watchdog = setInterval(async () => {
  if (session.gen !== watchedGen) { watchedGen = session.gen; zeroSince = null; }   // a new node inherits no old outage
  if (!monitor.serving || session.state !== 'active') { zeroSince = null; return; }
  const links = transport.meshBoundCount();           // open, authenticated connections
  if (links > 0) { zeroSince = null; return; }
  zeroSince ??= Date.now();
  if (Date.now() - zeroSince > 25_000) {              // nothing for 25 s: rebuild
    zeroSince = null;
    await session.suspend('watchdog', { urgent: true });
    await session.resume().catch(showOffline);
  }
}, 5_000);

function stopWatchdog() { clearInterval(watchdog); zeroSince = null; }
```

Only `'active'` has links to count. `'connecting'` and
`'starting-subscriptions'` mean a start is in progress: leave it alone.
`'stopping'` and `'disconnected'` mean there is no live node: it is ending,
the session is suspended, the monitor holds it off, or a connect failed.
`'close-failed'` is the session's to settle. The outage clock is cleared in
every state but `'active'`, and whenever `session.gen` changes.

A null `session.peer` is NOT a failure by itself: it is null during every
suspend and every connect. A connect that failed is reported where it failed,
to the `catch` around `start()` or `resume()` and to `onConnectError`. Retry
from there, on your own backoff.

The 5 and 25 seconds are axona-chat's choices, and so is its backoff between
rebuild attempts: 10 seconds, doubling to 60. They are not kernel constants.
The rebuild goes *through the session*, so the two parts never fight: the
watchdog does nothing while the monitor says the page cannot serve.

**Confirm sends by their echo, and call it an echo.** Keep each publish as
*pending* until your own `msgId` comes back through your subscription while the
node has an open connection. This is a heuristic. It shows that THIS node saw
its own publish come back. It does not show that any other reader received it.
An echo on a node with no open connection proves only that your own process
heard you.

Readiness comes in this order, and each step proves one thing:

| Step | What it proves |
|---|---|
| 1. `connect()` resolved | With the defaults, one live WebRTC connection existed at that moment. Nothing about any topic. |
| 2. `await session.whenRegistered(gen)` is `'registered'` | Your `onStartSubscriptions` finished without throwing and the generation had not ended. Each `peer.sub()` has sent its request. No answer is implied. |
| 3. `(await session.whenSeated(gen, { topics })).status` is `'seated'` | `peer.isSeated(topic)` is true for each topic: the node holds the subscription and is the topic's root or has a committed attachment to its tree. NOT that your app has read the replay. |
| 4. your own `msgId` arrives in your handler | The publish reached a root and came back to this node. If this node is the root, it never left the process. |
| 5. another reader reports it | Somebody else received it. No kernel call gives you this. It takes a second node, or a reply your application defines. |

**Replay what a dead node stranded.** A `makeMessage` body has no timestamp, so
publishing the *same body* under the *same author* gives the *same `msgId`*. A
retry is idempotent: a message that did land is not stored twice. In
`onStartSubscriptions`, after subscribing, chat publishes each pending record
again, and only on a topic where `await peer.isSeated(topic)` is `true`. Before
the seat exists there is nobody to deliver the echo. A message that had landed
the first time is confirmed by the copy the new node's `since: 'all'` replay
delivers.

The reference is axona-chat: `src/contexts/PeerContext.jsx` for the session and
the watchdog, `src/services/AxonaChatClient.js` for pending sends and replay.

### 5.12 Leaving and returning by hand

A managed session does this for you. Without one:

```js
const report = await peer.leave({ hardDeadlineMs: 1500 });
// { handoff, rolesAtStart, notifySent, hardDeadlineMs, wireMs, closed, elapsedMs, … }
```

`leave()` hands the topics this node was serving to other nodes, tells its
neighbours it is going, and stops the transport. `hardDeadlineMs` is ONE
budget for the waits on the wire: the drain, the handoff and the notice to
neighbours each wait at most what is left of it. It is NOT a promise of
silence afterwards. The step-down between the handoff and the notice runs once
whatever is left, and for a topic this node relays to readers it may still
send each reader a REHOME and the parent an UNSUB. The budget does not bound
the local teardown either. `report.handoff` is `'none'`,
`'completed'`, `'partial-timeout'`, `'failed'` or `'not-started'`, and
`report.closed` says whether the transport stopped.

`disconnect()`, from `connect()`, is `leave()` with no deadline followed by the
stops.

When the sockets are already dead (the page is frozen, the network is gone,
the machine just woke):

```js
const report = await peer.closeUrgent();
// { handoff: 'skipped-urgent', rolesAtStart, pullsAborted, closed, elapsedMs }
```

`closeUrgent()` sends nothing and never throws. A transport that would not stop
shows as `closed: false` with a `closeError`. Call it again to ask again.

**To return, call `connect()` again.** You get a new peer with a new
`peer.nodeId`. A peer that has left is finished: never call `start()` on it,
and never try to bring an old node id back. Then subscribe to everything again.

### 5.13 Reading one message: `pull()` and `pullOutcome()`

```js
const env = await peer.pull(msgId, { topic, timeoutMs: 1000 });   // an envelope, or null
const newest = await peer.pull(null, { topic });                  // null id: the topic's newest message
```

`pull()` returns `null` for three different things: the responder holds no such
message, nobody answered in time, and the reply could not be read. If your code
must not mistake silence for absence, ask for the outcome:

```js
const out = await peer.pullOutcome(msgId, { topic, timeoutMs: 1000 });
switch (out.kind) {
  case 'response':         out.envelope ? use(out.envelope) : notHeldThere(); break;
  case 'timeout':          retryLater(); break;            // nobody answered in out.timeoutMs
  case 'invalid-response': log(out.reason); break;
  case 'aborted':          break;                           // this peer was closed while waiting
}
```

`{ kind: 'response', envelope: null }` is ONE responder saying it holds nothing.
It is not proof that the network holds nothing. The default wait is 1 second.

### 5.14 Cancelling `connect()`

```js
const controller = new AbortController();
cancelButton.onclick = () => controller.abort();

try {
  const { peer } = await connect({ bridge, location, signal: controller.signal });
} catch (err) {
  if (err.name !== 'AbortError') throw err;
  if (err.closed === false) await err.cleanup();   // the transport did not confirm its stop: ask again
}
```

An abort makes `connect()` reject at once with an `AbortError`, and `connect()`
closes whatever it had built. Every error `connect()` throws says what was left
behind:

| On the error | Meaning |
|---|---|
| `allocated: false`, `closed: true` | it failed before building anything |
| `allocated: true`, `closed: true` | it built a peer and closed it |
| `allocated: true`, `closed: false`, `closeError`, `cleanup` | the transport did not confirm its stop; `await err.cleanup()` asks again |

After `connect()` has resolved, the signal does nothing.

### 5.15 Keeping a topic alive with no subscriber: `host()`

`await peer.host()` with no argument tells this node to serve whatever topics
land near its own address. That is what a relay does.

`await peer.host(topic)` is NOT a way to keep your own topic alive from
anywhere. It throws unless this node's address is near the topic:

- `ROLE_OUT_OF_REGION`: the node is in a different region from the topic.
- `HOST_NOT_IN_NEIGHBOURHOOD`: the node knows of 6 or more other nodes that
  are closer to the topic than it is. With fewer known, it cannot prove it does
  not belong, and the call is allowed.

Hosting is decided by address. It is never decided by who owns the topic or who
cares about it.

The hosted set lives in memory. **A restarted node hosts nothing** until
something calls `host()` again.

## 6. Things that will bite you

**1. Two descriptors one character apart are two topics.** No error, no
warning. Silence. The classic: the publisher says
`{ region: 'eagle', name: 'lobby' }`, the subscriber says `{ name: 'lobby' }`
from a laptop in Berlin, and its defaulted region is `boar`. One shared
`topics.js` with functions like `room(name)` ends this bug.

**2. There is no ack.** `pub()` resolves when the message is *sent*. No receipt
comes, because a receipt would tie your connection to your authorship. You are
subscribed to what you publish: when your own `msgId` comes back through your
handler *and the node has an open connection*, it went through. A node with no
connections makes itself the topic's root, and the echo it delivers proves
nothing. Meanwhile the kernel re-sends an unconfirmed publish by itself, for up
to 30 seconds.

**3. `connect()` throws.** It is not the old `ready: false`. A page that does
not catch `MESH_UNREACHABLE` shows nothing at all on a network that blocks
WebRTC (§3.1).

**4. Messages are not rows.** The network keeps a rolling 24-hour window per
topic, capped at 1,024 messages or 16 MiB. Late joiners see recent history, not
the archive. An archive is your app's job.

**5. Your handler gets rows with no `message`.** A retraction and a topic
termination both arrive on the same handler (§3.5). Check before you read the
body.

**6. Delivery time is not publish time.** A subscription with `since` replays
history. Any recency logic ("last seen", online lists) reads `env.ts`, never
`Date.now()` at delivery. The observed failure: an app stamped arrival time on
replayed heartbeats, and every user from the past day appeared online for 90
seconds after each launch.

**7. Switching users is not reconnecting.** One peer serves any number of
authors. Authorship is per call (`{ signWith }`). The observed failure: an app
rebuilt its peer on every persona switch and killed live connections for
nothing.

**8. Sharing a topic means sharing the whole descriptor.** An invite, an
advertisement, a QR code: whatever carries a topic to another user must carry
`{ region, owner, name, write }` complete. The observed failure: a directory
advertised owned topics by name and region only, and joiners landed in a
working, permanently empty room.

**9. When derivation fails, fail.** If the kernel rejects a descriptor, show the
error and skip the topic. The observed failure: an app caught the throw and
substituted an id of its own "so the UI kept working". It turned a visible error
into permanent non-delivery that no log explained.

**10. A returning tab is a new node.** After a managed session brings the page
back, `peer.nodeId` is different, every subscription must be made again, and
`since: 'all'` replays history you have already rendered (§4.4).

**11. Local dev: serve on IPv4.** Vite's default `localhost` can bind IPv6 `::1`,
and Firefox was observed to gather no ICE candidates on a page served from
`::1`: every dial fails with a "TURN server appears to be broken" message while
Chromium works. axona-chat sets `server: { host: '127.0.0.1' }`. It also aliases
`node-datachannel` and `node-datachannel/polyfill` to an empty stub in its
browser build.

## 7. Errors, when they happen

Errors the kernel raises on purpose are `AxonaError`s with a stable `.code`.
Switch on the code, never on the message text. `ErrorCodes` exports them all.

| Code | Thrown by | Cause | Do |
|---|---|---|---|
| `MESH_UNREACHABLE` | `connect` | the bridge answered; no WebRTC peer connected in time | another network, or `allowBridgeOnly: true` |
| `PUBLISH_NO_PUBLISH_IDENTITY` | `pub`, `setAuthorClass` | no `signWith` | pass an author, or `ANONYMOUS` |
| `PUBLISH_SIGN_FAILED` | `pub` | `signWith` is not an author identity | pass the object `createAuthorIdentity` returned |
| `WRITE_POLICY_VIOLATION` | `pub` | wrote to someone else's owner-only topic | only the owner's key writes; use their inbox |
| `PUBLISH_PAYLOAD_TOO_LARGE` | `pub` | the envelope costs more than 61,440 bytes in the frame | `std/chunk` |
| `PUBLISH_INVALID_MESSAGE` | `pub` | the message is not JSON-serializable | fix the value |
| `PUBLISH_INVALID_TOPIC` | `pub`, `sub`, `kill`, `host`, `pull` | a bad descriptor, an unknown region name, or a bare topic ID given to `pub`, `kill` or `host` | pass the full descriptor |
| `REGION_UNPOPULATED` | `pub`, `sub`, `pull`, `pullOutcome` | this node found no live node in the topic's region | choose a populated region |
| `ROLE_OUT_OF_REGION` | `host(topic)` | this node is not in the topic's region | host from a node in that region |
| `HOST_NOT_IN_NEIGHBOURHOOD` | `host(topic)` | 6 or more known nodes are closer to the topic | `host()` with no argument |
| `SUBSCRIBE_HANDLER_MISSING` | `sub` | the handler is not a function | pass one |
| `SUBSCRIBE_INVALID_TOPIC` | `sub` | a `since` that is not `'all'`, `'latest'` or a number | fix `since` |
| `KILL_INVALID_MSGID` | `kill` | the id is not 64 hex characters | pass what `pub` returned |
| `KILL_SIGN_FAILED` | `kill` | `signWith` is missing or is not an author identity | pass the author that published |
| `PULL_INVALID_MSGID` | `pull`, `pullOutcome`, `getAuthorClass` | a malformed id | pass 64 hex characters, or `null` for the newest |
| `TRANSPORT_PEER_UNREACHABLE` | `send` | no route to that node | it left; use an inbox |
| `UPGRADE_REQUIRED` / WS close `4426` | the transport | the bridge refused this kernel's wire version | install the tag that matches the bridge |

Three things are NOT in that table because they are not `AxonaError`s:

- `connect()` throws a `TypeError` for a missing `bridge` or `location`, and in
  Node for a missing `node-datachannel`.
- A cancelled `connect()` throws an `AbortError` (§5.14).
- `deriveTopicId()` called by itself throws a `RangeError` for a descriptor with
  no region, or an unknown one. Through a peer, an omitted region defaults to
  the node's own.

One code is logged and never thrown to you: `PERSIST_UNSUPPORTED_NAMESPACE`. A
peer built with a persistence adapter logs it at error level when something
marks state durable that has no writer. `host()` does: the hosted set is not
saved (§5.15). It is a programming fault in the wiring and retrying cannot fix
it. Don't filter it out of your logs.

Not errors, by design: `pull()` returning `null`, and `kill()` resolving
`{ ok: true }` for a kill the root will refuse (§5.5).

## 8. Limits worth knowing

| Thing | Value | Where it comes from |
|---|---|---|
| One publish | 61,440 UTF-8 bytes for the signed envelope, as serialized into a 64 KiB frame with 4 KiB reserved | `WIRE_BODY_MAX` |
| A chunked file | 10,999,296 bytes at `std/chunk` defaults (1,023 chunks of 10,752 bytes) | `std/chunk.js` |
| Message lifetime | 24 hours from the root's stamp | `TTL_MS` |
| History per topic | 1,024 messages or 16 MiB at the root, whichever is reached first | `CACHE_MAX`, `CACHE_BYTES` |
| Clock skew on a live publish | ±5 minutes between the publisher's clock and the root's | `MAX_PUBLISH_SKEW_MS` |
| `connect()` wait | 10 seconds, unless `ready.timeoutMs` says otherwise | `connect.js` |
| Bridge socket reconnect | backoff from 1 second, doubling to 16 | the web transport |

A message's 24 hours cannot be extended. Publishing the identical message again
while the root still holds it changes nothing. Once it has expired, the same
publish is a new message.

## 9. Going live

- **Point at the right network.** **Testnet** (`wss://testnet.axona.net`) tracks
  the newest kernel. **Production** (`wss://bridge.axona.net`, with a federated
  west sibling at `wss://bridge-west.axona.net`) runs the most recently promoted
  release. They are separate networks. `GET /healthz` on a bridge reports its
  kernel. A kernel the bridge cannot speak to is refused with close code 4426.
- **HTTPS is mandatory** in the browser. Web Crypto exists only on a secure
  origin. `localhost` and `127.0.0.1` count as secure.
- **Use a managed session** (§4.4). A browser app that holds one peer forever
  will, sooner or later, be a frozen tab that other nodes are still routing
  through.
- **Catch `connect()`.** Show the user something when it throws.
- **Prove it with two clients before you call it done.** A distributed app can
  pass every single-client test and be completely wrong, because your own client
  shows you your own state. The minimum gate: two clients in one topic
  exchanging messages; a kill on one disappearing on the other; a topic shared
  through your app's own invite surface opening with *content*; a tab hidden for
  a minute and shown again, still receiving; and the whole gate run in a
  Chromium browser and in Firefox.
- **Show your version.** Put `KERNEL_VERSION` somewhere a user can find it.
- **Durability beyond browser tabs.** An app whose topics matter when no user
  is online wants always-on nodes in the topic's region. That is a *relay*.
  When you reach that point, read the
  [Services Guide](Axona-Services-Guide-v4.176.1.md). Not before.

## 10. Under the hood

You can build everything above without this section.

**The mesh.** Peers meet through a bridge and then connect to each other
directly over WebRTC. The bridge introduces. It owns nothing. Each peer keeps a
small routing table, and the network is navigable without anyone holding a map.
Dead connections are detected and routed around.

**The tree.** Every topic ID is an address in the same space as node IDs. The
live node *closest* to a topic's address becomes its **root**: it stamps,
caches and fans out that topic's messages. Nobody elects it. A root serves 20
subscribers directly and hands further ones to child relays, so a popular topic
grows a tree.

**Durability.** The root copies its cache to backup nodes next in line. When a
root vanishes, a backup takes over and subscribers re-attach on their own
renewal. A node that leaves with `leave()` hands its topics over before it
goes. Your own peer re-sends a publish it has not seen come back, for up to 30
seconds.

**Regions.** The first byte of every ID is one of 192 geographic cells, folded
into 84 named regions. A topic is served ONLY by nodes in its own region. This
is on by default since kernel 4.165.0. It is why a region with no nodes cannot
hold a topic, and why `pub`, `sub` and `pull` refuse one with
`REGION_UNPOPULATED` (§3.3).

**Nodes can refuse work.** A node may say no to a role. If it joined less than
90 seconds ago, or it is at capacity, it declines and the role goes to a node
that can serve it.

- A refusal is not a loss. A declined publish is forwarded to a node that can
  take it. Only when there is no such node does it stop, and then it is logged
  `undeliverable`. It is not retried.
- When there is no alternative, a node takes the role anyway. The log line is
  `admitted-despite`. That is the design working.
- Capacity is measured, not counted. Judge a node by `servicePressure` and
  `helloPressure` in `peer.health().admission.capacity`, never by its role
  count.

One refusal is absolute: **a bridge never holds a topic role**. See the
Services Guide.

The full story is the
[Axona Architecture](../architecture/Axona-Architecture.tex) note.

## 11. Appendix: older code

**From the v2 and v3 lines.** The v3 flag day replaced `deriveIdentity` with the
two identity factories, string topics with descriptors, and
`publisher` / `sign: false` with per-publish `signWith`. `unpub` was removed.
`touch` is still callable and does nothing.

**Within 4.x the application API has grown, and some behaviour has changed.**
If you have code written against an early 4.x kernel, check these:

| Since | Change |
|---|---|
| 4.23.1 | region names are animals (`eagle`); the cell names (`useast`) remain as input aliases. |
| 4.40.0 | `connect()` exported. It is the way to start a peer. |
| 4.61.0 | `connect()` throws `MESH_UNREACHABLE` where it used to resolve with a peer that reached only the bridge. `allowBridgeOnly` added. |
| 4.169.0 | the publish limit is one 64 KiB wire frame less 4 KiB, counted in UTF-8 bytes. It was 15 KiB of characters. |
| 4.165.0 | topics are served only in their own region; `REGION_UNPOPULATED` on `pub`, `sub` and `pull`. |
| 4.176.0 | `leave({ hardDeadlineMs })`, `closeUrgent()`, `peer.nodeId`, `peer.isSeated()`, `connect({ signal })`; `std/session.js`, `std/environment.js`, `std/desktop.js`. |
| 4.176.1 | `@axona/protocol/std` exports `makeMessage`, `readMessage` and `readSender`. Before it, they were reachable only as `@axona/protocol/std/message.js`. |

If a symbol you remember is missing from the
[API Reference](Axona-API-Reference-v4.176.1.md), it is gone. The reference is
the source of truth.

---

*Axona Programmer Guide · kernel 4.176.1 · 2026-12-28*
