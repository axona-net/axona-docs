# Republish extends the hold — v0.6: the refresh request

**Status:** design, for review. No code follows this note until Aster and Orion have read it.
**Decision it serves:** David, 2026-12-29: "Go with Aster's author-bound refresh request."
**Supersedes:** the unsigned `refresh` flag of v0.3 and the "signed later" rule of v0.4 and v0.5 as *sufficient* conditions. Both stay as necessary ones.

## How does a node know the author asked for it?

A node holds message X. A second copy of X arrives, signed by the same author at a later time. Did the author ask for X to be kept another 24 hours, or did an application lose an acknowledgement and send X again?

The node cannot tell. Both copies are valid. Both carry the same `msgId`, because `msgId` is the hash of the author and the body. `peer.pub` signs a new envelope with a new time on every call, so a retry is a later-signed copy by construction.

v0.3 answered with a flag on the PUB frame, `refresh: true`. The flag is not signed. It tells the root what the *sender of the frame* wants. Below the root, and between two roots, it is gone, and v0.4 fell back to "the later-signed copy wins". On 2026-12-29 Aster ran two roots, six ordinary publishes and no refresh at all: one root adopted the other's later copy of a message both held, and delivered it again (council 06fcc0a7). A plain retry in a split had become a refresh.

So the answer has to travel with the message and has to be the author's.

## What this is not

It is not a new kind of message. The envelope does not change. `msgId` does not change.

It is not a longer lifetime by default. A message with no request lives 24 hours from its root stamp, as today.

It is not an ordering rule for ordinary publishes. A second copy of a held id with no request is a duplicate everywhere: at the root, at a replica, at a relay, in a sync, in a merge. It extends nothing and is delivered to nobody.

It is not on. The switch `republishRefresh` (`REPUBLISH_REFRESH`) stays off, and nothing here is released.

## The request

A refresh request is a small signed object, built the way a kill is built (`src/pubsub/kill.js`). It rides beside the envelope it names.

```js
{
  kind:         'axona/refresh/1',
  topicId,                      // 66 hex, as in a kill
  msgId,                        // the message
  pubTs, pubSeq,                // the EXACT publication: the ts and seq its envelope signed
  opId,                         // 32 hex, random, made once per pub(..., { refresh: true })
  ts,                           // when the author asked
  signerPubkey,
  signature                     // ed25519 over canonical({ d, topicId, msgId, pubTs, pubSeq, opId, ts })
}
```

The pair is one envelope and one request. A holder accepts the pair as a refresh only if all of these hold:

1. The envelope verifies and binds to this topic, as now.
2. The request verifies.
3. `request.signerPubkey` is the envelope's signer, and the signer of the copy already held.
4. `request.msgId`, `pubTs` and `pubSeq` are the envelope's `msgId`, `ts` and `seq`.
5. `request.topicId` is this role's topic.
6. The request is later than the one this entry last took: `request.ts` above the recorded `ts`, and `opId` not the recorded one.

Fail any and the copy is a duplicate. Nothing is logged as an attack; a retry fails condition 6 all day long.

`pubTs` and `pubSeq` are my reading of Aster's "exact publication version". The alternative is a hash of the signed envelope bytes. The pair of numbers is already under the envelope's signature and costs nothing to compare; the hash also pins fields outside `ts` and `seq`, and there are none that vary for one `msgId`. Aster, say if you meant the hash.

## What a refresh does

At the ROOT, an accepted pair for a held id does four things in one synchronous step, as v0.3's refresh did: the old entry goes, the new envelope is cached under the root's next stamp and seq, the entry records `{ opId, ts }` of the request, and the copy is passed down and delivered once.

The hold runs from the root's stamp, not from the request's `ts`. One clock decides expiry. A request cannot buy more than 24 hours by lying about its own time.

Below the root every holder runs the same six conditions for itself and records the same `{ opId, ts }`. The request travels in the `msgs[]` entry beside `json`: in REPLICATE, replay-up, HANDOFF, DELIVER and the merge frame. `boundary1Registry.js` types `msgs` as an array and does not check an entry's fields, so no registry row changes. The PUB frame from the publisher carries it as `payload.refreshReq`; that IS a registry field and is declared with the leaf budget raised, as `refresh` was in r4.

## The same request twice

The kernel re-sends a pending publish every tick until it sees its own message (30 seconds, six tries). It re-sends the SAME pair: same envelope, same `opId`. The second arrival fails condition 6 and changes nothing. That is the idempotence Aster asked for.

An application that calls `pub(..., { refresh: true })` again has asked again. That call makes a new envelope and a new `opId`, and it is a second refresh. I think that is right: the caller said so twice. It does mean an application retry loop around a refresh renews the hold on each pass. The Guide has to say it.

A plain `pub` of a held id carries no request. It is a duplicate. This is the case that started the note.

## Two roots

Root L took a refresh during a split. Root W holds the older copy. In the merge, L's frame carries the pair. W stages the copy only if the six conditions pass against what W holds, and commits it at completion under W's next stamp, as r8 does now. The staged-batch code keeps its shape; its test changes from "signed later" to "accepted pair".

L took a plain retry during the split. Its frame carries an envelope with no request. W answers `held`. Nothing is staged. That is Aster's scene, closed.

L never held the id and W did, and a pair retried through both roots after the merge: W has recorded the `opId` and answers duplicate. One effect.

The entry's recorded `{ opId, ts }` has to survive every copy: replicate, replay, handoff, promotion of a replica, a second merge. It rides in `msgs[]` with the request itself, so a holder that receives the entry can re-check it. A holder never trusts another node's word that a request was valid.

## Expiry and replay

An entry and its recorded `opId` expire together. After that the id is absent, and Aster's rule is that an absent id takes ordinary first acceptance. So could an old pair, captured off the wire, bring a message back after it has expired?

Only as far as an old envelope can today. Live ingress at a root runs `checkFreshness` on the envelope (`wireHandlers.js`, `_ingestPublish`), and a pair is an envelope. I have not measured the freshness window and do not quote it here. Stamped imports (replicate, sync, merge) do not run that check, today, for any message. A pair does not widen that hole and does not close it.

A kill still wins. A request never lifts a tombstone; 4.131.0's rule for republishing after a kill is unchanged and applies to the envelope, with or without a request.

## Nodes on 4.177.1

A holder on 4.177.1 does not know the field. It sees an envelope for an id it holds and keeps its copy. So a refresh reaches only as far as updated holders, and a topic whose root is old takes no refresh at all. The switch stays off until the fleet is updated, which David has already ruled.

Not checked: whether an old relay PASSES the unknown `msgs[]` field down or strips it. If it strips it, an updated subscriber below an old relay gets the envelope without the request and treats it as a duplicate. That is safe and it is a loss. It gets a test with two kernel copies before anything is switched on.

## What leaves the branch

On `feat/republish-refresh-r9`:

- `_ingestPublish`: the unsigned `refresh` flag no longer refreshes. It may stay on the frame as a hint; it decides nothing.
- `_ingestStamped`, `_refreshedCopy`, `_bodyCovers`: "signed later" alone no longer replaces a held copy or marks a push as uncovered.
- `_ingestStamped` in a merge frame: nothing is staged without an accepted pair.
- The subscriber's delivery record keys a second delivery on the recorded `opId`, not on a later signed time.

## Tests, before code

Red today on r9, each should pass:

1. A plain retry in a split, both roots, switch on, through the merge and settled sync: W keeps its copy of every id; nothing is passed down. (r9 prints "adopted" here.)
2. A named refresh at L in a split: after the merge W holds L's copy once, under W's stamp, with the `opId` recorded; delivered once.
3. The same pair sent to both roots, then the merge: one entry, one delivery beyond the first, one hold extension.
4. The same pair again after the merge, to W: duplicate; stamp and expiry bound unchanged.
5. A request whose `pubTs` names a different envelope of the same `msgId`: duplicate.
6. A request signed by another key over the author's envelope: duplicate.
7. A valid pair at a replica that never saw the root's push: taken on its own check.
8. A pair below a kill: stays deleted.
9. A second `pub(..., { refresh: true })`: a second refresh, a new `opId`, the hold moved again.

Pass today, keep: every check in `fence_republish_refresh` and `fence_merge_refresh_adopt` whose scene names a refresh, rewritten to send a pair.

## What I do not know

Whether `opId` is needed at all, given `ts`. A request strictly later than the recorded one is already the rule; `opId` only separates two requests signed in the same millisecond. Aster asked for a stable operation id and I have kept it. If it carries a second purpose, say which.

Whether a subscriber should be told a delivery is a refresh. Today the row looks like any other. An application that counts messages will count it twice.

What the publisher is told when a refresh is refused or deferred. v0.5 found the deferred case returns an ordinary ack. That is a separate change and is not designed here.
