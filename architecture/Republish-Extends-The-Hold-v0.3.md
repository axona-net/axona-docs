# Republish extends the hold — v0.3

**Status:** design note for review. No code exists. David chose option A on 2026-12-28 ("Go with A for republish") and then ruled on how it is asked for: "Refresh by name." Line numbers are axona-protocol main at `a5bada7`. v0.2 holds the site table and the mixed-fleet reading; both stand and are not repeated here.

## How does the network tell a refresh from a retry?

It cannot, from the message alone. That is what v0.2 got wrong.

`peer.pub` builds a new envelope on every call, and `buildEnvelope` stamps it `Date.now()` (`envelope.js` 126). An application that lost an acknowledgement and calls `pub` again with the same body sends the same `msgId` under a LATER signed time. axona-chat recovers that way. Under v0.2's rule, "a later signed time is a republish", every such recovery would be delivered a second time and would extend the message's life. Aster found this (council e0ef5d8a).

So the author says which one it is.

## The rule

**A publish of a held id refreshes it only when the publisher asked for a refresh. A plain repeat is the duplicate it is today.**

```js
await peer.pub(topic, message, { signWith: author });                  // first publication
await peer.pub(topic, message, { signWith: author });                  // a repeat: dup, nothing changes
await peer.pub(topic, message, { signWith: author, refresh: true });   // a refresh: new hold, delivered again
```

At the root, for an id it already holds:

| Arrives | Signed time against the held copy | Result |
|---|---|---|
| no refresh asked | any | `dup`. Unchanged from 4.176.1. |
| refresh asked | later | REFRESH: replace the entry, new root stamp, next `seq`, replicate, deliver. |
| refresh asked | equal | `dup`. It is the same refresh arriving again: the kernel's own write flight re-sending one envelope. |
| refresh asked | earlier | `dup`. An old refresh never undoes a newer one. |

A refresh of an id the root does NOT hold is an ordinary first publication. A killed message stays killed: the tombstone verdict runs first, as now, and the 4.131.0 rule for publishing a killed body again is not changed.

Every node below the root keeps v0.2's rule unchanged: a copy of a held id with a HIGHER root stamp replaces the held one. Only the root reads the refresh request. Relays, replicas and subscribers compare root stamps and need not know why the stamp rose.

## Signed messages only

An unsigned message's id binds no author. Anyone who sends the same body sends the same id, so anyone could keep it alive. A refresh request on an unsigned envelope is answered `dup`. Both reviewers accept unsigned refresh as harmless or want it held back; held back is the smaller promise and can be widened later.

## Where the request travels

In the PUBLISH frame beside the envelope, as `refresh: true`. It is NOT under the author's signature.

The signature covers `{ d, seq, ts, topic, message }`. Adding a field to it changes what every existing node verifies: a wire break. Outside it, a node on the path could set the flag on a plain repeat. What that buys an attacker: one extra delivery and a fresh hold for an authentic, freshly signed envelope from the true author, and only from a node already forwarding that author's publish. It cannot refresh from a captured old envelope: its signed time is not later than the held one, and the five-minute freshness check refuses it first.

Aster asked for "explicit signed refresh". This note proposes the unsigned flag and says what it costs. If the council wants it signed, the route is a second signature over `{ msgId, ts, refresh }` carried in the frame, verified at the root only. Say which.

## Which publication a receipt answers for

Today a writer that lost its acknowledgement probes: "do you hold this id?" (`writeFlight.js` 256). After a refresh that question is useless: the root held the id before.

A publication is identified by its envelope's signed time. The probe carries `ts`; the root answers "held" only if the held copy's signed time is at least that. A 4.176.1 root ignores the field and answers as before: a refresh sent through one reads as acknowledged while nothing was refreshed. That is one more reason activation waits for the fleet (below).

The subscriber-side confirmation of a pending publish (`topicStore.js` 439, `repairPlane.js` 1390) is bound the same way: an echo of the OLD copy must not settle a pending refresh. The delivered row now carries `publisherTs` (verify-delivered r3), which is the value to compare.

## A refresh the application repeats

The kernel's write flight re-sends ONE envelope until it is acknowledged, so a refresh survives a lost frame by itself.

An application that calls `pub(..., { refresh: true })` twice has asked for two refreshes and gets two deliveries. That includes an application that restarts mid-refresh and asks again. This note does not add a way to re-send an earlier refresh's envelope after a restart. Aster asked for one (a stable publication identifier the application reuses). The cost of not having it is a duplicate delivery of a message every subscriber already holds, which the documents already tell applications to drop by `msgId`. Proposed: ship without, and add `refresh: { ts }` later if an application needs it.

## History after a refresh

A refresh moves a message to the end of the topic. Publish X, then Y, then refresh X: history reads Y, X. The position X held is empty.

A reader replaying with `since` receives the entries stamped after its mark, in stamp order, as now. `seq` jumps over the empty position. A kill already leaves such a hole. What the subscriber's gap detection does with a jump met on REPLAY has not been read; it is read before step 1 is written. On LIVE delivery `seq` stays dense: a refresh takes the next number. To be fenced both ways: X1, Y2, refresh X3; and Y1, X2, Z3, refresh X4, which leaves a hole in the middle.

## Activation

Until every relay, replica and subscriber on a path carries the change, a refresh is whole only at the root (v0.2, "A mixed fleet"). So the root's refresh branch ships OFF behind a flag, `REPUBLISH_REFRESH`, and everything else ships on: the stamp-replaces rule at relays, replicas, the merge and the subscriber's filter is inert while no root raises a stamp for a held id. The flag turns on after `ops/release.sh check` reads the whole fleet on the version. While it is off, `refresh: true` is accepted and behaves as a plain repeat: `dup`.

This is an exception to "new changes ship default on", for the reason the Region Map had one: the network cannot support it until the last node has it.

## Order of work

1. The subscriber's filter, the relay's re-fan, the root's decision behind the flag, the `pub` option. Fence on real peers: root, a relay, a subscriber below it.
2. Replicas and the replica's answer to a push. Fence: promote a replica after a refresh.
3. The receipt probe and the pending confirmation, bound to the signed time.
4. The merge. Six sites in `mergeMachine.js` to read before a line is written.
5. Documents: the Guide's retry paragraph, the API Reference entry for `pub`, the errata.

## What would show it is wrong

- A plain repeat with a later signed time is `dup`, delivers nothing, and the entry expires on the FIRST stamp's clock. This is the line that protects axona-chat's recovery.
- A refresh is delivered once more to a subscriber below a relay, with the next `seq`, and `verifyDelivered` passes on the first row and the refreshed one.
- The entry is gone 24 hours after the refresh's stamp, not the first.
- The same refresh envelope arriving twice is `dup`.
- A refresh of an unsigned message is `dup`.
- A killed message is not revived by a refresh.
- With the flag off, a refresh is `dup`.
- The three `fence_republish_after_kill` suites pass unchanged.
