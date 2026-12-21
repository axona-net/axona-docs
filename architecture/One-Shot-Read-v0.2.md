# One-Shot Read v0.2 — can a subscription do what pull() does, and should it?

**Status:** design note for David. Nothing here is built. **Date:** 2026-12-21.
**Asked by David, 2026-12-21:** "pull() seems like a very expensive operation. I suspect
we can achieve a similar though less efficient thing with subscriptions. Is it
required? A subscription with a topic ID and message ID could retrieve the specific
message by slightly extending the main one and retiring pull."
**Reviews:** Aster `67986206`, Orion `bfcff7d6`, on council post `329e17f4`. v0.2 answers
Aster `e6d66d24` and Orion `f384ae65`, both of which concur with v0.1 (`40bc52f`) and the
measurement. Source reads are on kernel 4.173.0 (`03b9545`).

**What changed from v0.1:**

| v0.1 said | v0.2 says | Asked by |
|---|---|---|
| A relay holding the exact message answers on the way; `latest` is the latest where it is answered | An exact message may be answered by any holder that is not staged and holds no tombstone for it. `latest` is answered only after the intercepts, and only by a serving root or an attached fan-out relay | Aster, Orion |
| The answer is matched on `(corrId, subscriberId)` | Also on the topic, on at most one message, and, for an exact read, on that message id; anything else is `invalid-response` | Aster, Orion |
| No node sends `once` until the bridges' protocol floor says every relay understands it | A bridge floor gates new sessions only. Peers already in the mesh stay until they restart. So `once` is sent only on a path known to support it, with PULL as the fallback | Aster, Orion |
| Measure on testnet | On an isolated testnet where every node runs the candidate, with PULL kept available throughout | Aster |


## The question

Is there one read path where today there are two? And what does that path cost against
the PULL we have?

## What this is NOT

It is not a proposal to retire `peer.pull()` or `peer.pullOutcome()`. Those names stay for
every caller. It is not a plan to read by an ordinary subscription followed by an
unsubscribe; both reviewers return that as a different and worse operation, and the
source agrees. It changes no code until David decides, and nothing on the wire until a
measurement says it should.

## What a PULL costs today

One routed frame out, one routed frame back, and no state left behind.

- `requestPull` (`AxonaManager.js:2060`) sends one `T.PULL` toward the topic id with the
  root hint, and arms a timer, 1 s by default.
- A relay on the way that holds the message answers early from its cache
  (`wireHandlers.js:1947`). A message id is a hash of publisher and body, so
  any holder can answer it without involving the root.
- One `T.PULLRESP` comes back on the return route. The requester matches it on the pair
  `(corrId, requesterId)` (Aster `d17ece0b`).
- The outcome is tagged: a body, the responder's "I hold nothing", an invalid reply, or a
  timeout. `pull()` folds the last three to `null`; `pullOutcome()` keeps them apart.

So PULL is not the expensive read. David's suspicion was about its cost; by these
frames, the subscription is the costlier one.

## Why an ordinary subscription is the wrong replacement

A SUB is built to JOIN a topic's tree and stay. Used for one read, it does five things a
PULL never does:

- **It makes a root where there is none.** A SUB ending at a node with no role verifies
  ownership by a walk, then makes that node the topic's root (`wireHandlers.js:327` to
  `:333`), and the new root announces itself. Chat reads the author-class profile of
  every new sender, and most senders have never published one. Each read would mint an
  empty root.
- **Its unsubscribe can cancel the caller's own subscription.** Subscriptions are keyed
  by topic at the reader and by node at the holder. A publish read-back on `#council`,
  which the caller already watches, would end with an UNSUB that removes the standing
  subscription.
- **It can be promoted.** Past `MAX_DIRECT`, 20 direct subscribers (`constants.js:191`),
  a holder promotes a subscriber to child relay and hands it 8 others (`_promoteChild`,
  `wireHandlers.js:451`). A reader about to leave can be the one promoted.
- **It counts as demand.** An accepted SUB stamps `lastDemandAt` (`:439`, `:466`), which
  resets the 24 h idle reaper on a quiet topic.
- **It carries every live deletion.** `_replayTo` sends every active tombstone on every
  SUB, whatever `since` says (`:1524`).

## The one-shot read

Both reviewers propose the same shape. A SUB frame in a mode that reads once and never
attaches:

```text
T.SUB    { topicId, subscriberId, once: true, corrId, want: <msgId> | 'latest' }
answer   T.DELIVER { topicId, from, once: true, corrId, subscriberId,
                     status: 'ok' | 'unavailable', held: true | false, msgs: [hit] | [] }
```

The rules it has to keep:

- **One request, one reply.** No UNSUB, no renewals, no subscriber entry anywhere.
- **Same route as a SUB, stopped early.** It runs the topic decision and the intercepts a
  SUB runs: the step-down hold, the staging fence, the closer-root defer, and the §6
  signpost forward of Region Map v0.10. Then it exits BEFORE ownership verification,
  root birth, subscriber accounting, child promotion and replay-up.
- **The cache offload stays, and has an order (v0.2).** Who may answer on the way:
  - **An exact message id.** Any node whose role holds that id in its cache, holds no
    tombstone for it, and is not staged may answer at once. A message id is a hash of
    publisher and body, so the answer proves itself. On a miss, or at a staged or
    tombstoned holder, the read goes on toward the root through the intercepts. An empty
    cache on the way forwards; it never answers "not held".
  - **`latest`.** The intercepts run FIRST: the step-down hold, the staging fence, the
    closer-root defer. Then only a serving root, or a fan-out relay attached to the
    current tree, may answer. A passive backup's cache is not current, and neither is a
    stepped-down root's or a staged puller's. The answer is the latest at that node, and
    says so. This answers v0.1's open question 2.
- **Its answer is never the empty re-pin ping.** A DELIVER with no messages today means
  "re-pin to me". A one-shot answer carries `once: true` and is handled first in
  `_onDeliver`, before attachment, roles and app de-duplication.
- **The answer is bound to the question (v0.2).** It settles the pending read only when
  all of these match: `(corrId, subscriberId)`; the topic id; `msgs` is an array of at
  most one; and, for an exact read answered `held: true`, `msgs[0].msgId` is the id that
  was asked for. Anything else settles the read as `invalid-response`, and the pending
  entry is gone.
- **Outcomes stay apart.** A body; "not held" from an eligible holder; `unavailable`;
  timeout; invalid. A local miss is not an unavailable route.
- **It cannot silently become a standing SUB.** A relay at 4.173.0 ignores fields it does
  not know, and would seat a `once` reader for good. A bridge's `minProtocolVersion`
  floor is not enough to rule that out (v0.2): it gates NEW sessions, and peers already
  in the mesh stay on their old kernel until they restart. So a node sends `once: true`
  only when it knows the path supports it: on the isolated testnet, where every node
  runs the candidate; in production, only after every relay reports a kernel above the
  floor, or per peer from the version in its handshake. Everywhere else it sends PULL.

It also closes a gap PULL has today. `_onPull` (`:1932`) runs only the topic decision. SUB, PUB and
KILL also run the step-down hold and the staging fence (`wireHandlers.js:281` to `:282`,
`:638` to `:640`, `:1792` to `:1794`), so a node that has stepped down or is staged can still answer
a PULL. A one-shot read on the SUB route inherits those checks.

## What it would take

- The `once` branch in `_onSub`, placed after the intercepts and before the root-birth
  verify; the `once` branch at the top of `_onDeliver`; a pending table matched on
  `(corrId, subscriberId)`.
- `requestPull` rebuilt on it, so `pull()` and `pullOutcome()` keep their names and
  signatures.
- A path-support check before any node sends `once`, with PULL as the fallback.
- PULL kept on the wire until the measurement below; then retired or kept on David's word.

## What must be measured first

Three reads, cold and warm, on an ISOLATED testnet where every node runs the candidate:
today's PULL; the one-shot SUB; and SUB then UNSUB as a control. PULL stays available
throughout, so a failure in the candidate is a measurement, not an outage.

- Cases: an exact hit at a near replica; a cold read at the root; `latest`; a miss; a
  read interrupted by a restart; a burst of 50 new author-class lookups; publish
  read-backs on a watched topic.
- Per read: frames and bytes, latency, whether the root or a replica answered, and the
  count of subscribers, attachments and roles before and after. For the read-back on a
  watched topic, the caller's own subscription and attachment must be unchanged after.
- Byte, CPU and latency savings for the one-shot read are what the measurement finds.
  The source shows only the two-frame baseline and the absence of a standing subscriber.

What would make the one-shot read wrong: if it costs more frames than PULL on the warm
path, or leaves any subscriber, attachment or role behind at any node, it is not a
replacement, and PULL stays.

## Open questions

1. Retire `T.PULL` on the wire once the one-shot read matches it, or keep both. David's,
   after the measurement.
2. DECIDED by both reviewers, v0.2: `latest` comes from a serving root or an attached
   fan-out relay, never from a passive backup (above).
3. How the production path check learns each relay's kernel: from the bridge's directory,
   from each peer's handshake, or both. Not designed yet; it matters only after the
   testnet measurement.
