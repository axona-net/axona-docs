# Region Map v0.3 — which regions are merged, and how the answer changes without a flag day

> **SUPERSEDED 2026-12-13 by `Region-Map-v0.4.md`.** Returned by Aster `f34d83a0` and Orion `5769b486`.

**Status:** design for council review. Nothing here is built. **Date:** 2026-12-12.
**Supersedes** v0.2 (`a243b99`). **Reviews answered:** Aster `2cadbee5` (four points) and
Orion `3424f796` (RM2-1 to RM2-4). Both returned v0.2 for this draft.
**Counted against:** `Region-Map-Site-Inventory-v0.2.md`, a scan of kernel
4.172.0 and bridge 2.207.0.
**Asked by David, 2026-12-11:** "I want to generalize this so we can specify which regions
are merged and how ... including maintaining the bridges at 0xFF, but mapping every other
node as if it were folded into 0x89." And: "this map will change as the population does. We
need to figure out a way to update the region map without triggering a flag day - though
this first one is required."

## The question

Which nodes may serve a topic, and what happens to the topic when that answer changes?

v0.2 said a time opens a topic's move and an acknowledgment closes it. Both reviewers
asked the next question: an acknowledgment of WHAT? v0.2's answer was a set of message
ids. A write accepted between the count and the step-down is in neither root.

## What this is NOT

It is NOT a change to the wire format of an id: 8 bits of cell, then the hash.
It is NOT a change to how a bridge is addressed. Bridges stay at 0xFF and no map moves them.
It is NOT a routing wall. Region is an optimization; a message still takes the best route.
It does NOT change the id of any topic that exists today, stored or re-derived.
It does NOT add a second transfer mechanism. A topic moves by the merge the kernel has.
It does NOT make a map change free. A map change moves roots.

## What v0.2 got wrong

Each row was found by a reviewer. The last column says who has read the source.

| v0.2 said | What is true | Read by |
|---|---|---|
| A v2 descriptor names its cell and derives a true-cell id | The root re-derives the id from `{ region, owner, name, write }` with no mint field (`wireHandlers.js:711`), so a v2 message is re-folded and dropped `drop-topic-mismatch` | Orion, me |
| `loadIdentity` drops one check and old files load | An identity made from a position stores `{ lat, lng }` and no code (`identity/index.js:100`); `:353` re-derives the id and throws for any file in a folded cell | Orion, me |
| L steps down when W's set of ids covers what L accepted | A write accepted after W's count and before L's step-down is in neither | Aster, me (in the text) |
| A held topic stays at L with no bound; the two-map probe ends with the window; §7 then admits the next map | Those three together leave a topic no fresh reader can find | Aster, me (in the text) |
| A node keeps the first verified map for a version | Two healthy peers can then hold two digests for one version, and `mapVer` cannot tell them apart | Aster, me (in the text) |
| The top-byte bands probe `g ‖ ownHash` | The loop starts at the lowest OCCUPIED band (`AxonaPeer.js:3048`), so empty bands 0 and 1 are never probed, and an answer in band 1 fails the `groupOf(id) !== pick` test for a pick of 0 | Orion, me |

## The design

### 1. Ids carry a cell. The legacy fold is frozen as mint version 1.

A NODE id carries the node's true cell. No map is read at mint.

A TOPIC id is derived under a mint version, and the version is carried by the REGION
FIELD itself, so no envelope gains a field:

- **Mint version 1:** the region is a name or an integer 0 to 191. It is folded through
  `FOLD_V1`, today's table frozen at the first map-aware release. Every descriptor that
  exists today derives the id it derives today, at the publisher and at the root.
- **Mint version 2:** the region is the token `c` plus two hex digits, `c00` to `cbf`. It
  is used as given. `c8a` is cell 0x8a and nothing else.

`loadIdentity`: when the stored id does not match the id derived from the stored position,
and the file has no region code, the loader checks that the key matches the stored id and
that the stored id is `FOLD_V1(trueCell)` followed by the same hash. If so it MIGRATES the
id to the true cell. Otherwise it throws as today.

Fixtures, each asserted before and after the release:

1. #council with its explicit eagle anchor: same id, history readable.
2. A topic named with integer region 0x8a: same id (0x89…), history readable.
3. A topic that takes the caller's region from a caller in 0x8a: same id.
4. Publish and stamped replay of `{ region: 'c8a', name: 't' }`: accepted at the root, id 0x8a….
5. A pre-release identity file `{ lat, lng }` in cell 0x8a with stored id 0x89…: loads, id becomes 0x8a….

### 2. The map is a view, applied where ids are compared

```text
{ schema: 1, version: 1, name: "world", parent: null,
  activation: <ms>, windowMs: <ms>,
  groups: [ { code: 0x89, cells: "*" } ],
  signatures: [ { keyId, sig }, ... ] }
```

`"*"` is every geographic cell not named elsewhere. 0xFF is not listed and cannot be.

A ROUTING ID is `group(cell) ‖ hash`. Distance, closest-node selection, strata and the
role rule read routing ids. The wire, the logs and stored messages keep true ids.

- **Tables are keyed by true id.**
- **Identity is tested on true ids.** A routing distance of zero is NOT a match
  (`AxonaPeer.js:6427` tests XOR-zero today). Two true ids with one routing id are
  ordered by true id.
- **A group's code is one of its own cells.** Then `group(g) = g`, the id `g ‖ hash` is
  an ordinary id whose routing id is itself, and no special target type is needed for a
  probe (§4).

One helper, `utils/regionMap.js`, owns `routingId`, `routingXor`, `routingStratum` and
`sameRoleGroup`, for kernel and bridge. A static fence fails the build on a raw
comparison outside an allowlist.

### 3. One walk, one EXACT map

- A walk carries `{ version, digest }`, stamped where it starts. Every hop ranks under
  that exact map. The next-hop cache is keyed by both.
- A hop that does not hold that exact map does not rank. It answers `map-unknown` with
  the `{ version, digest }` it holds. The origin then does two things: it re-selects the
  next-closest neighbour and continues the walk, and it sends the lagging hop the signed
  map, which is under 300 bytes.
- A `map-unknown` that claims a HIGHER version changes nothing at the origin until the
  origin holds that map with k valid signatures. An unverified claim cannot stall walks.
- A topic-addressed walk takes its map from the topic's state (§5). A node-addressed walk
  uses the node-plane map: CURRENT until activation, NEXT from activation.

**Two digests for one version is a FORK.** A node that holds one and is shown the other,
validly signed, keeps serving walks stamped with the one it holds, refuses to rank walks
stamped with the other, logs `map-fork`, and waits. Only a higher version, signed, ends
it. A fork is a signer error, and the design's job is to keep it from being silent.

### 4. Strata and discovery follow the map

- Strata are computed from routing ids under the node-plane map and recomputed in one
  pass at activation. A stored stratum is read in one live place: when a
  synapse dies during a lookup, `_evictAndReplace` (`AxonaPeer.js:7270`) looks for its
  replacement in the band the dead synapse's stratum names. A stale stratum sends that
  search to the wrong band. (This draft first cited `NeuronNode.canPrune`; it has no
  caller in the kernel.)
- From announce until the window closes, retention keeps a peer that either map keeps.
- **Cross-group discovery is its own step**, separate from band discovery. It runs
  against NEXT once NEXT is verified, else CURRENT. It counts held peers by `group(id)`,
  picks the sparsest group other than its own that is below the floor, at most one probe
  per group per four ticks, walks `findKClosest(g ‖ ownHash, 2)` stamped with that map,
  and keeps answers whose group is `g`. Band discovery is left as it is.

  The reason it cannot be folded into band discovery is in the table above: band
  discovery never probes a band that is empty and below its lowest occupied band, and a
  new group is exactly that.

Fixture: a graduated node in 0x89 with no 0xFF peer and no 0x80 peer receives a NEXT that
splits 0x80 out. The cross-group probe fires before activation and admits at least the
sparse floor of 0x80 peers.

### 5. A map change is a merge, sealed

Each topic's move OPENS at

```text
cutover(topic) = activation + ( sha256(trueTopicId ‖ ":" ‖ version) mod windowMs )
```

The move itself is the dual-root merge the kernel already runs, given the map as a
parameter. It already has a round id, a cut generation, a sealed manifest of bodies,
deletions and a hash, and frames cut to 64 KiB. What follows is Orion's trace through
`mergeMachine.js`; I have read only the drop at `:560`.

1. **Open.** At `cutover(topic)` the old root L finds the closest eligible node W under
   NEXT. If W is L, nothing moves. L offers the topic to W, the offer carrying
   `{ version, digest }`, so both rank the two claims under one map.
2. **Bulk.** W pulls history in pages. L keeps serving and accepting writes.
3. **Seal.** On the last page L cuts: it stops stamping new writes into this generation
   and sends the final delta as one sealed manifest. That manifest is the boundary. It
   has the transfer's round id and generation, an ordered final position, and the
   deletions L holds.
4. **Confirm.** W acknowledges that exact manifest by its hash. L steps down on that
   acknowledgment and on nothing else.
5. **Writes in flight.** A write that reaches L after the seal is forwarded to W. W may
   not be root yet for one round trip. Today such a write is bounced back and dropped
   (`merge-stage-return`, `mergeMachine.js:560`). W instead PARKS it in a small bounded
   queue and stamps it when it is promoted. A write that overflows the queue, or whose
   acknowledgment is lost, is answered `outcomeUnknown`, and the publisher's existing
   retry applies.
6. **Lost acknowledgment.** L re-sends the seal under the same round id and generation.
   W answers the same hash. Idempotent on both sides.
7. **Restart of either side.** The transfer restarts from step 1 with a new generation.
   Nothing is half-moved, because L did not step down.

Fixture: steady publish and delete traffic across a transfer, with one acknowledgment
dropped and one restart of W. Zero lost writes, zero deletions resurrected, zero
`merge-stage-return` drops, zero duplicate deliveries on replay.

What the others do at a topic's cutover:

- **A subscriber keeps its pin when the move cannot matter to it.** That is when the
  topic's group has the same code under both maps, the pinned upstream is in that group
  under NEXT, and the group gained no cells. On a pure split, every topic that stays in
  the old group under a root in the old group skips the walk. Otherwise the subscriber
  drops its pin and its hint and walks under NEXT.
- **A newborn root** under NEXT probes for existing holders under BOTH maps while any
  transfer for that topic may be open (§6).
- **A slow clock.** A node that receives a frame stamped NEXT for a topic moves that
  topic's cutover forward if its own clock is within `MAX_SKEW` of it; earlier than that
  it answers `map-early`.

### 6. When the old map retires

v0.2 let a topic wait at L forever and let the old map disappear around it. One of the
two has to give.

**The old map retires, and the next map may activate, only when no transfer is open.**
Until then both maps stay live, newborn roots keep probing both, and a fresh reader from
any group can find L.

That alone is a lever for anyone: one message published into a group with no nodes holds
a transfer open, and every later map waits on it. Orion found this. Two bounds close it,
and the second is DAVID'S TO CHOOSE:

- **Before signing:** every group in a map has live relays. Checked by the signers; the
  validator cannot see it.
- **After activation, one of:**
  - **(a) A cap.** A transfer held because its group is empty expires at `MAX_HOLD_MS`.
    Orion proposes 24 h, the life of a message in a root's cache: by then every message
    the topic held has aged out unless someone republished it under the live map. The
    topic's root simply stays L, reachable under the old map's rule for that one topic.
  - **(b) A re-merge.** No cap. The next map may fold the empty group back, which closes
    its transfers by making W equal L.

I lean to (a): it ends by a clock on the node, and needs no signer to act.

### 7. How a node gets the map

- A bridge sends CURRENT and NEXT in its hello, on a first join and on every return
  session. No door refusal for a missing NEXT.
- Peers exchange `{ version, digest }` in their hello and on root beacons, and fetch on a
  mismatch.
- A walk heals a lagging hop on first touch (§3).
- A node away for several versions installs the newest map with no transfer open.
- NEXT is announced at least three return periods before activation, 60 min at the
  production period of 20 min. That figure is a HYPOTHESIS. A laptop that slept can miss
  return ticks and go 20 min before its next one. §3's route-around is the rule that
  holds when the hypothesis fails.

### 8. What makes a map valid

- `schema` is 1; a higher schema is refused by name.
- Every cell 0 to 191 is in exactly one group. A group's code is one of its cells.
- 0xFF appears nowhere. 0xC0 to 0xFE appear nowhere.
- `windowMs` is an integer between a minimum and a maximum above zero.
- `parent` is the digest of the map it replaces.
- At most two maps are live (§6 says when the older one retires).
- Signatures: k of n pinned operator keys.

### 9. The first change IS a flag day

Old kernels fold at mint and compare raw bytes. New kernels do neither. The kernel floor
enforces the switch. With §1, no existing topic id changes and no persisted identity
fails to load. After that release every map change is data.

## Global topics

#council, the author-class topic and the bridge directory stay anchored at 0x89 under
mint version 1, readable and writable from anywhere after any split.

## What it would take

The scan found 263 lines in 33 files that match seven patterns: 255 matches in 25 kernel
files, 33 in 7 bridge files. `dht/AxonaPeer.js` holds 109. (This draft first said 322 lines in 53
files; that count included regular-expression anchors and is corrected in the inventory's
v0.2.) That is a count of MATCHES on
kernel 4.172.0 and bridge 2.207.0. How many of them must change is not known until
each line is read; a checksum XOR matches the same as a distance XOR.

## What must be measured before a window is chosen

1. **Fleet clock spread**, for `MAX_SKEW`.
2. **Merge under load:** three hosts on testnet, publishers running, every root and both
   backups of a topic outside its new group, one acknowledgment dropped.
3. **Transfer backlog** at the cap of open transfers per node.
4. **How often a hop answers `map-unknown`** in the hour after an announce, with laptops
   in the fleet.

## What I verified and what I took on a reviewer's word

Read in source by me, kernel 4.172.0: the ingress re-derivation with no mint field; the
position-only identity record and its re-derivation on load; `STRATA_GROUPS` 4 and the
`groupOf` arithmetic; band discovery's loop from the lowest occupied band; the
`merge-stage-return` drop; strata stored at admission; `claimWins` testing region first;
pinned renewal never walking.

Taken on Orion's read, not traced by me: the staged-handover path through
`mergeMachine.js` and the two write gaps he names in it; `bridgeReturn.js:99` (I could
not find the file at that path); the bridge embedded node's line list.

Taken from Aster's read of v0.2's own text, which I checked against the text: the write
boundary, the retirement contradiction, the two-digest fork.

## Open questions

1. **(a) or (b) in §6.** David's.
2. Who holds the n keys, and what k is. David's.
3. A node at sea shows its ocean cell in its node id. David's, under the publisher-location
   rule.
4. The size of W's park queue in §5, and what a publisher sees when it overflows.
5. `MAX_SKEW`, the window and the transfer cap wait on the four measurements.

## What would make this wrong

- If the merge's seal cannot be made the single boundary without a second state machine,
  §5 is larger than it reads. Orion says it can; the fixture is the test.
- If a fork happens in practice, §3 leaves two halves of the fleet refusing each other's
  walks until a signer acts. That is safe and it is not available.
- If retention under both maps exceeds a node's peer cap during the overlap, §4 evicts
  peers the node needs under one of them. Not measured.
- If more than a few of the matching lines sit in hot paths, routing ids cost time on every
  hop. Not measured.
