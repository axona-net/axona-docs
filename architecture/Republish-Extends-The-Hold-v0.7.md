# Republish extends the hold — v0.7: the refresh request, as reviewed

**Status:** design, reviewed. Code follows on `feat/republish-refresh-r10`. Nothing is released and the switch stays off.
**Decision it serves:** David, 2026-12-29: "Go with Aster's author-bound refresh request."
**Reviews it answers:** Aster dc9b26bf and 6bc38555, Orion ee96d887 (council, 2026-12-29).
**Supersedes:** v0.6. The request's shape is unchanged. Three choices v0.6 left open are closed, and five rules are added.

## How does a node know the author asked for it?

A node holds message X. A second copy of X arrives, signed by the same author at a later time. Did the author ask for X to be kept another 24 hours, or did an application lose an acknowledgement and send X again?

The node cannot tell. Both copies are valid. Both carry the same `msgId`, because `msgId` is the hash of the author and the body. `peer.pub` signs a new envelope with a new time on every call, so a retry is a later-signed copy by construction.

So the answer has to travel with the message and has to be the author's.

## What this is not

It is not a new kind of message. The envelope does not change. `msgId` does not change.

It is not a longer lifetime by default. A message with no request lives 24 hours from its root stamp, as today.

It is not an ordering rule for ordinary publishes. A second copy of a held id with no request is a duplicate everywhere: at the root, at a replica, at a relay, in a sync, in a merge.

It is not on. The switch `republishRefresh` (`REPUBLISH_REFRESH`) stays off. It is not a mixed-version feature: it is switched on only when every node of the fleet carries it.

## The request

A refresh request is a small signed object, built the way a kill is built (`src/pubsub/kill.js`). It rides beside the envelope it names.

```js
{
  kind:         'axona/refresh/1',
  topicId,                      // 66 hex
  msgId,                        // the message
  pubTs, pubSeq,                // the EXACT publication: the ts and seq its envelope signed
  opId,                         // 32 hex, random, made once per pub(..., { refresh: true })
  ts,                           // when the author asked
  signerPubkey,
  signature                     // ed25519 over canonical({ d, topicId, msgId, pubTs, pubSeq, opId, ts })
}
```

`pubTs` and `pubSeq` are the exact publication version. Both reviewers concur; no hash of the envelope bytes is added.

A holder accepts the pair, one envelope and one request, as a refresh only if all of these hold:

1. The envelope verifies, its `msgId` is recomputed, and its signed descriptor derives to this role's topic.
2. The request verifies, and carries the nine fields above at their fixed lengths and nothing else.
3. `request.signerPubkey` is the envelope's verified signer, and the signer of the copy already held.
4. `request.msgId`, `pubTs` and `pubSeq` are the envelope's `msgId`, `ts` and `seq`.
5. `request.topicId` is the topic id derived in 1. It is never read from the frame.
6. The request is later than the one this entry last took.
7. `request.ts` is not more than `FUTURE_TOLERANCE_MS` ahead of the holder's clock.

Fail any and the copy is a duplicate. Nothing is logged as an attack; a retry fails condition 6 all day long.

Condition 7 is new. A request stamped a year ahead would otherwise block every later request for that id at every holder that took it.

## Later

Requests for one id are ordered by `ts`, and two with the same `ts` by `opId` as a string. A request is later when its `(ts, opId)` is greater.

Why not `ts` alone: one author can sign on two devices in the same millisecond. With `ts` alone the first to arrive wins at each holder, and two holders can end on two different requests for good. With the pair, every holder that sees both ends on the same one. This is my choice, made to answer Aster's "define ties across publishers' devices"; say if you want the tie refused instead.

One device does not rely on the tie rule. A publisher's request time is `max(now, last + 1)`: sequential calls carry strictly advancing times.

What `opId` is for: it names the operation. A pending re-send reuses the pair and so the `opId`; a receipt, a status or the publisher's own confirmation names the one refresh it speaks for. A refresh is never confirmed by `msgId` alone: the older copy of that id is still everywhere and would confirm it falsely.

## What a refresh does

At the ROOT, an accepted pair for a held id does four things in one synchronous step: the old entry goes, the new envelope is cached under the root's next stamp and seq, the entry keeps the request, and the copy is passed down and delivered once.

The hold runs from the root's stamp, not from the request's `ts`. One clock decides expiry. A request cannot buy more than 24 hours by lying about its own time.

A pair for an id the root does NOT hold is an ordinary first acceptance, and the entry keeps the request. A retry of that pair is then a duplicate at once.

Below the root every holder runs the conditions for itself and keeps the request with the entry. It keeps a request only after it has verified it: the entry a holder passes on carries a request that holder checked. A holder never trusts another node's word that a request was valid.

## Where the request rides

From the publisher: `payload.refreshReq` on the PUB frame, declared in `boundary1Registry.js` with the leaf budget raised by the request's nine leaves.

Between holders: in the `msgs[]` entry, beside `json`, on REPLICATE, replay-up, HANDOFF, DELIVER, sync and the merge frame. One helper builds every outgoing entry from a cached one, so no path can forget it. The request's bytes count toward the entry's size on the wire and in the cache.

With the switch off a node ignores `refreshReq` and `req`, stores neither, and builds none in `pub`. Its behaviour is 4.177.1's.

## The hold bound travels too

A merge re-stamps. When W commits L's refreshed copy it orders the entry by W's next stamp and keeps `holdTs`, the stamp L gave it; the 24 hours run from `holdTs` (r6). That bound has to leave W with the entry, or W's replicas and children hold the message for 24 hours from W's stamp, longer than their root does.

So `holdTs` rides in the `msgs[]` entry with the request. A receiver takes `min(holdTs, publishTs)`: the field can shorten a hold and can never lengthen one.

## Covered

A holder skips a pushed body when the copy it holds covers it. A push whose entry carries no request is covered by any held copy of the id. A push whose entry carries a request later than the held entry's is NOT covered, and goes to full verification. A missing request never establishes that an accepted refresh is covered: a holder that took a refresh still sends the pair to a peer that reports only the id.

## The same request twice

The kernel re-sends a pending publish every tick until it sees its own message. It re-sends the SAME pair: same envelope, same `opId`. The second arrival fails condition 6 and changes nothing.

An application that calls `pub(..., { refresh: true })` again has asked again. That call makes a new envelope, a new `opId` and a later `ts`, and it is a second refresh. The Guide has to say that a retry loop around a refresh renews the hold on each pass.

A plain `pub` of a held id carries no request. It is a duplicate.

An older pair arriving after a newer one is a duplicate: condition 6.

## Two roots

Root L took a refresh during a split. Root W holds the older copy. In the merge, L's frame carries the pair. W stages the copy only if the conditions pass against what W holds, and commits it at completion under W's next stamp, with the request and with `holdTs`.

L took a plain retry during the split. Its frame carries an envelope with no request. W answers `held`. Nothing is staged.

Both roots took the same pair. W holds the `opId`; L's copy fails condition 6. One entry, one hold.

## Expiry and replay

An entry and its request expire together. After that the id is absent and takes ordinary first acceptance. Live ingress at a root runs `checkFreshness` on the envelope, and a pair is an envelope. Stamped imports (replicate, sync, merge) do not run that check, today, for any message. A pair does not widen that and does not close it.

A kill still wins. A request never lifts a tombstone; 4.131.0's rule for republishing after a kill applies to the envelope with or without a request.

## Nodes on 4.177.1

Read on 71c46ce, by me and by Aster (6bc38555). Not run with two kernel copies yet.

A 4.177.1 holder caches four fields: `msgId`, `publishTs`, `json`, `seq` (`wireHandlers.js` 1092, 1491). Everything it sends LATER is rebuilt from those four: replay, sync snapshot and delta, replicate, merge export. Those carry no request.

Its LIVE fan-out is different. For an id it has just cached, an old relay passes the original entry object down, request included. For an id it already holds it skips the block and sends nothing.

So below an old relay: a first arrival carries the pair through; a refresh of a held id stops at the relay; a late reader gets the envelope with no request. Each is safe. The second and third are losses, and they are why the switch waits for the whole fleet.

An updated holder beside an old one must keep two things true. A request it took is not lost when an old peer later sends the older envelope (no request: a duplicate). An old peer's request-less copy of the NEWER envelope does not count as covering (the pair is still pushed).

## What leaves the branch

On `feat/republish-refresh-r9`:

- `_ingestPublish`: the unsigned `refresh` flag refreshes nothing. It leaves the frame.
- `_ingestStamped`, `_refreshedCopy`, `_bodyCovers`: "signed later" no longer replaces a held copy or marks a push as uncovered.
- `_ingestStamped` in a merge frame: nothing is staged without an accepted pair.
- The subscriber's delivery record takes a second delivery of an id on a later request, not on a later signed time.
- The publisher's pending refresh is settled by its `opId`, not by a signed time.

## Tests, before code

Each red on r9 first.

1. A plain retry in a split, both roots, switch on, through the merge and settled sync: W keeps its copy of every id; nothing is passed down.
2. A named refresh at L in a split: after the merge W holds L's copy once, under W's stamp, with the request kept and L's hold bound; delivered once.
3. The same pair sent to both roots, then the merge: one entry, one delivery beyond the first, one hold extension.
4. The same pair again after the merge, to W: duplicate; stamp and expiry bound unchanged.
5. A request whose `pubTs` names a different envelope of the same `msgId`: duplicate.
6. A request signed by another key over the author's envelope: duplicate.
7. A valid pair at a replica that never saw the root's push: taken on its own check.
8. A pair below a kill: stays deleted.
9. A second `pub(..., { refresh: true })`: a second refresh, a new `opId`, a later `ts`, the hold moved again.
10. The older pair after the newer one: duplicate.
11. Two requests at one `ts`: every holder ends on the greater `opId`, in either arrival order.
12. A request more than the tolerance ahead: duplicate, and a later valid request still lands.
13. A pending refresh is not settled by an echo of the older copy, nor by a copy of the newer envelope that carries no request; it is settled by its `opId`.
14. A request with a tenth field, or a field at the wrong length: duplicate; nothing stored.
15. First receipt with a pair, at a root, a replica and a relay: the entry keeps the request and passes it on; the entry's byte count includes it.
16. `holdTs` out of a merge commit reaches W's replica and W's child; a `holdTs` above `publishTs` is cut to `publishTs`.
17. Old holder, three scenes with the four-field cache: live first arrival, held duplicate, replay.
18. Switch off: a pair is a plain repeat at the root, nothing is stored, nothing rides out.

Pass today, keep: every check in `fence_republish_refresh`, `fence_merge_refresh_adopt` and `fence_merge_complete_commit` whose scene names a refresh, rewritten to send a pair.

## Owed before the switch is ever turned on

Not in this note's code. Each is a reviewer's condition.

- Complete-batch coverage at the final install of a merge: a cut change or a cache refusal after promotion must not fall through to MERGE_CLOSED (Aster 6bc38555).
- What the publisher is told when a refresh is deferred or refused (Aster 1727fd7d, 3f7cdfea).
- An explicit gap event for a reader that moves between roots (Aster 4a9615f7).
- A run with two kernel copies, old and new, for test 17.

## What I do not know

Whether a subscriber should be told a delivery is a refresh. Today the row looks like any other. An application that counts messages will count it twice.

Whether the tie rule should exist at all, or a same-millisecond second request should be refused. See "Later".
