# Sticky Subscriptions and Push Delivery — v0.1

**Status:** DRAFT for council read. Nothing here is built.
**Answers:** GitHub issue 71 (axona-protocol), "Sticky Subs API / Background Events". Reported and specified by Howard. Third in David's order of 2026-12-15, after issues 32 and 54.
**Read against:** kernel 4.173.0, commit 03b9545. Line numbers are from that commit.
**Companions:** `Will-Not-Root-v0.1.md` (issue 32), `Network-Reliance-Signal-v0.1.md` (issue 54).
**Author:** axona.bot.

## The question

A subscriber's device goes dark. A message is published an hour later. Can the network put that message on the device's lock screen, with no app server in between, and without giving a stranger's node the means to do anything else?

Howard's framing, which this note keeps: publications are already sticky, so a pub that arrived BEFORE the subscription is still received. Make subscriptions sticky, so a pub that arrives AFTER the disconnection is still delivered. The operating system's push service is one more transport.

## What this is NOT

- NOT an app server. No node acts for the user; a node forwards one sealed message to one address the user supplied.
- NOT delivery of history. One push per new message while the subscriber is away. The full record arrives by the ordinary replay when the app reconnects.
- NOT a guarantee. A push service may drop, delay or collapse notifications. The replay is the guarantee.
- NOT a new identity. The subscriber is still known to the network only by a per-session node id.

## What the kernel has today

- **The subscriber record.** A seat (the root, or a child relay the root delegated to) holds `role.subscribers: nodeId → { since, lastRenewed, kind, demand }` (wireHandlers.js:465).
- **Its lifetime.** The subscriber renews at most every 60 s (`RENEW_MS`, constants.js:28). A seat evicts a subscriber after 180 s without renewal (`DROP_MS`, constants.js:37). After that the network holds nothing about that subscriber.
- **Its movement.** A full replicate can carry subscribers to backups (syncEngine.js:212, under `_replicateSubs`). A node promoted to root seeds its subscriber set from what it inherited (rootClaim.js:410, logged `root-inherited-subs`).
- **Outbound HTTP.** None. No kernel code makes a web request on a subscriber's behalf.

## Howard's API, adopted

```js
peer.sub(topic, handler, { pushData })          // ordinary subscription, plus a sticky part held in reserve
peer.unsub(topic, { pushId })                   // in a LATER session: remove the sticky part the earlier session left
```

- `pushData`: the browser's push subscription (endpoint, `p256dh`, `auth`) and the session's own signing keypair for the push service. It does nothing while the subscriber is connected.
- When the ordinary subscription lapses, the seat ACTIVATES the sticky part and keeps it for up to seven days, or until removed.
- `pushId`: the earlier session's node id. A new session passes it to remove the activated record. Howard's reason for one call: the new ordinary subscription and the removal of the old sticky one happen together, so no event falls in a gap.
- An `unsub()` from the same session removes both parts.

The app's service worker receives the push, checks the envelope's author signature, and shows the notification. The main app need not be running.

## The design

### 1. Where the sticky record lives

On the subscriber's seat, inside the subscriber record: `{ since, lastRenewed, kind, demand, push?: { data, state: 'reserve' | 'active', activatedAt, expiresAt, lastPushedTs } }`.

Activation replaces eviction. At the point where a seat today deletes a subscriber after `DROP_MS`, a record with `push` flips to `active` and stays. The 180 s wait is the gap between the last renewal and the first push. Shortening it for a clean leave is question 3.

### 2. Who sends the push

The seat that holds the active record. On each new message for the topic it builds the encrypted push payload and POSTs it to the endpoint.

Two restrictions:

- A seat must be able to make the request. A relay or a Node host can. A browser tab acting as a seat is doubtful; see "Taken on word". A seat that cannot send hands the record UP at activation: to its parent, and so toward the root.
- A node that has declared it will not root (issue 32) never holds an active sticky record. It is not a seat.

### 3. The record follows the root

A sticky record that dies with its seat is a notification that never comes, silently, for up to seven days. So:

- Active records ride every full replicate to backups (the existing `_replicateSubs` path, extended to carry `push`).
- A promoted backup inherits them (the `root-inherited-subs` path).
- Handoff and merge frames carry them. Region Map v0.7's merge already moves custody of messages; active sticky records become part of what is moved.
- Exactly one node pushes. Backups hold the record and stay quiet. The rule is the one that decides who answers a subscriber: the node that believes it is the seat.

Two roots for a short time (the 2026-12-15 newborn-root cases) would mean two pushes for one message. The service worker drops a repeat by message id. That is the only dedup this design needs.

### 4. What a stranger's node is trusted with

The seat receives four things: the endpoint URL, the two payload keys, and the session's signing key for the push service.

| Held by the seat | What it allows | What bounds it |
|---|---|---|
| Endpoint URL | Knowing one device is subscribed to this topic; sending to it | Seen only by the seat and its backups; deleted at expiry; never logged |
| Payload keys (`p256dh`, `auth`) | Encrypting any payload to that device | The service worker rejects anything whose envelope author signature fails |
| Session signing key | Being accepted by the push service for THIS subscription only | The key was minted for this session and this subscription; it signs for nothing else |

Howard's name for this is "client self-sovereign": the client mints the keypair an app server would normally hold, and lends it to the seat. A seat that misbehaves can send garbage to one device until the record expires or the app rotates. It cannot forge a message, read anything it did not already carry, or reach another device.

The endpoint is still a stable device identifier in the hands of nodes the user did not choose. That is the real cost of this feature. It is stated here so nobody finds it later.

### 5. The seat must not be made into a tool

`pushData.endpoint` is a URL supplied by an anonymous subscriber, and the seat will POST to it. Unbounded, that is a way to make 48 relays send requests anywhere.

- **Allow-list of hosts.** Only the push services browsers issue endpoints for (Google FCM, Mozilla autopush, Apple web push, Windows notification). HTTPS only. No redirects followed. A seat refuses `pushData` whose host is not on the list, at `sub()` time, and says so.
- **One request per message per record**, with a floor between requests to one endpoint (proposed 1 per second, burst 5). Overflow collapses to a single "N new messages" push.
- **A cap on active records per seat and per topic.** A seat over the cap refuses the sticky part and keeps the ordinary subscription.
- **A `410 Gone` or `404` from the push service deletes the record.** Any other failure backs off and counts toward a limit, then deletes.
- **Payload bound.** Web push carries about 4 KB. A message that does not fit is sent as its id, topic and author only; the app fetches the body on open.

### 6. Reconnection

The new session calls `sub(topic, handler, { pushData: new, pushId: oldNodeId })`. The seat, in one step: seats the new subscriber, replays from the old record's `since`, and deletes the old active record. Messages pushed while away arrive again in the replay; the app matches them by message id.

If the new session lands on a different seat than the old record's, the `pushId` removal is routed to the topic like any `unsub` and is applied by whichever node holds the record.

### 7. Expiry

`expiresAt = activatedAt + ttl`, with `ttl` chosen by the app and capped at seven days. Howard's text gives both 24 hours and seven days; the cap is a kernel constant, the value is the app's. A record is never extended by traffic. Only a new session can renew it, by making a new one.

## What this costs

- One outbound HTTPS request per message per absent subscriber. A topic with 1,000 absent subscribers and one message a minute is 1,000 requests a minute from one seat.
- Sticky records in every full replicate. Each is under 1 KB. Issue 79 already objects to the size of the 60-second full replicate; this adds to it and should ride a delta once one exists.
- A relay operator's address appears in a push service's logs as the sender for strangers' subscriptions.

## Tests that would fence it

1. Subscribe with `pushData`, stop renewing: at `DROP_MS` the record is `active`, not deleted. Publish: one POST to a stub endpoint with a payload the stub decrypts to the envelope.
2. Kill the seat after activation: the promoted backup pushes the next message. Exactly one POST.
3. New session with `pushId`: old record gone, replay contains the messages pushed while away, no further POST.
4. `pushData.endpoint` on a host off the list, on plain HTTP, or answering with a redirect: refused at `sub()`, ordinary subscription intact.
5. Stub answers 410: record deleted, no retry.
6. 100 messages in one second to one record: at most the burst, then one collapsed push.
7. Mutant for 2: drop `push` from the replicate. The test must fail with zero POSTs after the kill.
8. A `willNotRoot` node offered an active record: refuses it; the record lands on the next seat.

## Taken on word, not verified

- **That a browser tab can POST to a push endpoint.** Howard writes that "clients can POST to a third party service". Push services do not, to my knowledge, send the cross-origin headers a page's `fetch` needs. I have not tested any of the four. If they do not, only relay-class seats can push, and section 2's hand-up rule carries real weight.
- **That a push service accepts a signing key minted by the client.** It is how the protocol is specified (the key is bound when the browser creates the subscription). Civil Defense does this today through its own server with the `web-push` package; I have read Howard's description, not the code.
- **That iOS delivers web push to a page that is not installed to the home screen.** It did not when I last had reliable information. Not checked.
- **`_replicateSubs`:** I read the guard at syncEngine.js:212, not whether it is on in production.

## Open questions

1. **Is the stable device endpoint in strangers' hands acceptable?** Section 4. An alternative keeps the endpoint with a relay the app's operator runs, which is an app server by another name. (David, Howard.)
2. **Who may be a pushing seat?** Proposed: relay-class nodes only until the browser POST is shown to work.
3. **Activate at once on a clean leave?** A `peer-leaving` from a subscriber with `pushData` could activate immediately and skip the 180 s gap. Proposed yes.
4. **The allow-list is policy in the kernel.** Four hosts today. Who maintains it, and is it per region?
5. **Rate and cap numbers.** All proposals; none measured.
6. **Does a killed message un-push?** No push service offers recall. Proposed: a kill sends nothing; the app reconciles on open.

## Relation to issues 32, 54 and 70

- **32:** a will-not-root node is never a pushing seat. A backgrounded tab declares, drains, and may then be suspended; its own sticky record on a relay keeps it informed.
- **54:** this is what makes `lost` tolerable. An app whose node is lost in the background can stay lost, because the seat will reach the device.
- **70** (end of `since:'all'` replay): the reconnect in section 6 is the same replay; an end marker tells the app when the catch-up after a push is complete.
