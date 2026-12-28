# session-pubsub-browser

Written against `@axona/protocol` **v4.176.1**. Every imported name was checked
against that tag and `app.js` passes `node --check`. It has NOT been run on a
live network.

What is the least code a browser application needs to be a well-behaved Axona
node? This example is one answer: about 175 lines, no build step, no framework.

It is NOT a chat application. It has one topic, no handles, no pending-send
tracking and no replay of stranded messages. For those, read
[axona-chat](https://github.com/axona-net/axona-chat).

## What it does

- Builds its peer with `connect()` inside a `createManagedSession`.
- Watches the page with an `EnvironmentMonitor` and
  `attachBrowser(monitor, window, document, { hiddenGraceMs: hiddenGraceMs(window) })`.
- Subscribes to one open topic, `{ region: 'eagle', name: 'session-pubsub-demo' }`,
  with `since: 'all'`.
- Publishes what you type with `makeMessage`, signed by an author key kept in
  `localStorage`.
- Renders each delivery with `readMessage` and `readSender`.

It points at the **testnet** bridge, `wss://testnet.axona.net`. The topic is
shared: anyone running this example sees your messages and you see theirs.

## Run it

```bash
npm install
python3 -m http.server 8080 --bind 127.0.0.1
```

Open `http://127.0.0.1:8080/`. Any static file server works. Serve this
directory itself, because `index.html` maps `@axona/protocol` to
`./node_modules/@axona/protocol/`.

The browser needs Web Crypto, which it gives only to a secure origin. `127.0.0.1`
and `localhost` count as secure. Any other host needs HTTPS.

Open the page in a second browser window to see two nodes talk.

## What to watch in the console

Every line the page logs also goes to the console with the prefix `[demo]`.

**On load.** `generation 1: connecting`, then `mesh ready` with the status
`connect()` returned, then `generation 1: node …` and the topic's recent history.

**Hide the tab on a desktop browser.** Nothing happens for 30 seconds. Come back
inside that time and nothing was ever signalled. Stay away and you get
`generation 1: leaving (visibility-hidden, orderly leave)` followed by
`generation 1: disconnected, handoff …`.

**Hide the tab on a phone or tablet.** The same two lines, at once. There is no
grace: the page logs `hidden-tab grace: 0 ms` at start.

**Show the tab again.** `generation 2: connecting`, then
`generation 2: node … (a new id)`. The node id differs from generation 1. The
history replays to the new node, and the page shows each message once because
it renders by `msgId`.

**Go offline** (DevTools, Network, Offline). `leaving (network-offline, urgent
close)`. An urgent close sends nothing. Go back online and a new generation
starts.

**If `connect()` fails.** `connect failed: MESH_UNREACHABLE` means the bridge
answered and no WebRTC peer formed inside 10 seconds. Press Reconnect to try
again.

Two more cases are handled in `app.js` and were NOT run in a browser. They were
read against `std/session.js` at v4.176.1 only.

**End the generation while the subscribe is pending.** Hide the tab on a phone,
or go offline, between `generation N: node …` and the first history row. Expect
`generation N: leaving …` and no send-ready peer afterwards: typing a message
logs `off the mesh: nothing sent`. `onStartSubscriptions` sets `peer` only after
the subscribe resolves, and only if the generation's `signal` has not aborted.

**Make the subscribe throw.** Change `TOPIC.region` to a canonical region with
no live node, so `sub` throws `REGION_UNPOPULATED`. Expect, among other lines,
`generation N: subscribe failed: REGION_UNPOPULATED`, then
`generation N: leaving (subscribe-failed, orderly leave)`, then
`generation N: retrying in 2000 ms`, and a new generation after the wait. The
wait doubles to 30 seconds. The session calls `onConnectError` for none of this: the page
catches the error inside `onStartSubscriptions` and retries through
`session.suspend()` and `session.resume()`.

## What the session does, and what this file does

The session ends the node when the monitor says the page cannot serve, and
asks for a new one when it can. Everything else is in `app.js`:

- **The new node.** The `connect` callback calls `connect()`, which mints a
  fresh node identity each time.
- **The subscriptions.** `onStartSubscriptions` subscribes again on every new
  node. The session keeps no list.
- **The send-ready peer.** `peer` is set after the subscribe resolves, if the
  generation is still current. `onStopSubscriptions` clears it.
- **A subscribe that fails.** The session keeps the node and reports nothing.
  `retrySubscribe` ends that node and asks for a new one after a wait.
- **The grace.** `hiddenGraceMs(window)` decides desktop or not. Leave the
  option out and every hidden tab leaves at once.
- **The duplicates.** A new node replays history. The page keys its list by
  `msgId`.

## Files

| File | What it is |
|---|---|
| `index.html` | the page and the import map |
| `app.js` | the application |
| `package.json` | pins `github:axona-net/axona-protocol#v4.176.1` |
