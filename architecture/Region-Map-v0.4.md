# Region Map v0.4 — which regions are merged, and how the answer changes without a flag day

> **SUPERSEDED 2026-12-13 by `Region-Map-v0.5.md`.** §5 and §6 returned by Aster `5d0b8022` and Orion `4ff731bf`.

**Status:** design for council review. Nothing here is built. **Date:** 2026-12-13.
**Supersedes** v0.3 (`b2358fa`, corrected `a7dca8e`, `d22d380`). **Reviews answered:**
Aster `f34d83a0` (three items) and Orion `5769b486` (four items). Both returned v0.3 for
this draft.
**Counted against:** `Region-Map-Site-Inventory-v0.2.md` with its 2026-12-13 addendum, a
scan of kernel 4.172.0 and bridge 2.207.0.
**Asked by David, 2026-12-11:** "I want to generalize this so we can specify which regions
are merged and how ... including maintaining the bridges at 0xFF, but mapping every other
node as if it were folded into 0x89." And: "this map will change as the population does. We
need to figure out a way to update the region map without triggering a flag day - though
this first one is required."

## The question

Which nodes may serve a topic, and what happens to the topic when that answer changes?

v0.3 said a topic moves by a sealed merge and the old root steps down on one
acknowledgment. Both reviewers asked what happens one line later. The old root HAS
stepped down and the new one has not yet been promoted. Who holds the topic if either
machine stops there?

## What this is NOT

It is NOT a change to the wire format of an id: 8 bits of cell, then the hash.
It is NOT a change to how a bridge is addressed. Bridges stay at 0xFF and no map moves them.
It is NOT a routing wall. Region is an optimization; a message still takes the best route.
It does NOT change the id of any topic that exists today, stored or re-derived.
It does NOT add a second transfer mechanism. A topic moves by the merge the kernel has.
It does NOT make a map change free. A map change moves roots.
It does NOT let a detour create a root. A walk that went around a hop may find a topic; it may not found one.

## What v0.3 got wrong

Each row was found by a reviewer. The last column says who has read the source.

| v0.3 said | What is true | Read by |
|---|---|---|
| A restart of either side restarts the transfer, "because L did not step down" | True only before the flip. `mergeMachine.js:925` demotes L; W is promoted later, in `_mergeCompleteOnSub` (`:957` to `:970`), when L's merge-bearing SUB arrives. Between the two lines NEITHER is root | Aster, Orion, me |
| The old map retires "only when no transfer is open" | A node can count open transfers in its own roles and nowhere else. A node with no role retires the map at the window's end while a root elsewhere still holds a transfer under it | Aster, Orion, me (in the text) |
| A held topic "stays L, reachable under the old map's rule" after the cap | §6 to §8 retire that map. A reader that starts after retirement walks under the new map and never arrives at L | Aster, me (in the text) |
| On `map-unknown` the origin re-selects the next-closest neighbour and continues | If the lagging hop is the topic's root, or the only path to it, the walk ends at the second-closest node, which founds a second root | Aster, Orion |
| Three sites that mint from an id "must emit the `c8a` form" | Two of the three must not. `AxonaPeer.js:4525` supplies the caller's own region when none is given, and Fixture 3 requires that topic's id to stay where it is. `:4559` returns a topic by id and derives nothing | Orion, me |
| The scan's seven patterns cover the comparison sites | They match shifts by a literal. `AxonaPeer.js:8117` and `:8121` shift by `64 - domain.GEO_REGION_BITS` and were missed | Orion, me |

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

**Which sites mint, and which form they emit.** The inventory found three lines that
take a region from an id. v0.3 said all three must emit the version-2 token. Orion
showed two must not:

- `dht/AxonaPeer.js:4525`: a topic given with no region takes this node's own. It keeps
  handing on an INTEGER, mint version 1. Fixture 3 depends on it.
- `dht/AxonaPeer.js:4559`: a 66-hex topic string is returned by id (`byId: true`) and
  nothing is derived.
- `pubsub/metrics.js:70`: a metric topic inherits its data topic's first byte. This one
  emits the token when the byte is not its own fold: a data topic in 0x8a under mint
  version 2 gets its metric topic in `c8a`, beside it. A byte that IS its own fold stays
  an integer, and both forms give the same id.

### 2. The map is a view, applied where ids are compared

```text
{ schema: 1, version: 1, name: "world", parent: null,
  activation: <ms>, windowMs: <ms>, graceMs: <ms>,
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

### 3. One walk, one EXACT map. A detour finds; it does not found.

- A walk carries `{ version, digest }`, stamped where it starts. Every hop ranks under
  that exact map. The next-hop cache is keyed by both.
- A hop that does not hold that exact map does not rank. It answers `map-unknown` with
  the `{ version, digest }` it holds.
- **Push, then retry the SAME hop once.** The origin sends the lagging hop the signed
  map, under 300 bytes, and asks it again. A laptop that woke without the map is healed
  in one round trip and the walk takes the path it would have taken.
- **Only then go around, and say so.** If the hop answers `map-unknown` a second time,
  the origin re-selects the next-closest neighbour and the walk is stamped
  `detoured: true` for the rest of its life.
- **A detoured walk has its own ending.** The node where it ends does what it already
  does if it holds a role for the topic: a root serves, a child forwards. If it holds NO
  role it answers `walk-incomplete` and does NOT become root. The origin retries on its
  ordinary schedule, and the retry starts un-detoured.
- **Evidence for a new claim.** A node founds a root for a topic only at the end of a
  walk that was not detoured, ranked under the topic's map. Nothing else permits it.
- A `map-unknown` that claims a HIGHER version changes nothing at the origin until the
  origin holds that map with k valid signatures. An unverified claim cannot stall walks.
- A topic-addressed walk takes its map from the topic's state (§5). A node-addressed walk
  uses the node-plane map: CURRENT until activation, NEXT from activation.

So for example: W is the root of a topic and its laptop lid was shut through the
announce. A subscriber's walk reaches W stamped with NEXT. W answers `map-unknown`. The
subscriber sends W the map and asks again; W ranks, finds itself closest, and serves.
Under v0.3 the subscriber would have gone on to W2, and W2 would have become a root
beside W.

What this costs: while a hop refuses a map twice, a topic with no root yet cannot get one
through that hop's neighbourhood. How long that may last before a publisher is told
`outcomeUnknown` is open question 6.

**Two digests for one version is a FORK.** A node that holds one and is shown the other,
validly signed, keeps serving walks stamped with the one it holds, refuses to rank walks
stamped with the other, logs `map-fork`, and waits. Only a higher version, signed, ends
it. A fork is a signer error, and the design's job is to keep it from being silent.

Fixture (Aster's): one hop on the preferred path is missing the map, and a root for the
topic exists beyond it. The walk reaches that root after one push. Then the same with
the hop refusing twice: the walk ends `walk-incomplete`, no second root exists, and the
retry after the hop is healed reaches the root.

### 4. Strata, discovery and diversity follow the map

- Strata are computed from routing ids under the node-plane map. v0.3 planned one pass
  at activation to rewrite every stored stratum. Both reviewers point at the smaller
  change: the one live reader, `_evictAndReplace` (`AxonaPeer.js:7270`), derives the
  band from the dead peer's ID under the map in force, and the stored value stops
  mattering. That removes the activation pass IF nothing else reads a stored stratum.
  Besides `:7270` I find it copied into diagnostic rows (`AxonaPeer.js:3473`, `:3644`,
  `:3721`, `NeuronNode.js:179`), handed on at `:8071`, and tested in `NeuronNode.js:108`,
  which is `canPrune`, a function the inventory found no caller for.
- From announce until the old map retires, retention keeps a peer that either map keeps.
- **Cross-group discovery is its own step**, separate from band discovery. It runs
  against NEXT once NEXT is verified, else CURRENT. It counts held peers by `group(id)`,
  picks the sparsest group other than its own that is below the floor, at most one probe
  per group per four ticks, walks `findKClosest(g ‖ ownHash, 2)` stamped with that map,
  and keeps answers whose group is `g`. Band discovery is left as it is.
- **Diversity is counted by GROUP.** The transport's degree accounting
  (`transport/web/index.js:555`, `:558`, `mesh.js:350`) and the bridge's anchor
  selection (`anchor_select.js:138`, `server.js:660`) label a peer by its group under
  the node-plane map. Counting by cell would give 192 labels to a mesh whose cap is 50
  (Orion's figure for M; I have not read where it is set).
- **`_regionSeen` is keyed by map.** The cache at `AxonaPeer.js:5050` remembers which
  regions have nodes. An entry learned under one map says nothing under the next.
- **The bridge uses the kernel's band count.** `bridge_engine.js:47` sets
  `STRATA_GROUPS` to 16; the kernel's domain sets 4 (`AxonaDomain.js:173`). The bridge
  passes its engine to the kernel peer (`bridge_axona_node.js:227`), which takes it as
  its domain (`AxonaPeer.js:613`) and reads the count at `:3045`, `:4101`, `:4210` and
  `:7270`. So a bridge with fill armed divides its bands by 16 where every other node
  divides by 4. The map-aware release sets it to 4 and lets cross-group discovery give
  a bridge its spread. What the 16 costs today is NOT measured.

Fixture: a graduated node in 0x89 with no 0xFF peer and no 0x80 peer receives a NEXT that
splits 0x80 out. The cross-group probe fires before activation and admits at least the
sparse floor of 0x80 peers.

### 5. A map change is a merge, sealed, with a named owner in every state

Each topic's move OPENS at

```text
cutover(topic) = activation + ( sha256(trueTopicId ‖ ":" ‖ version) mod windowMs )
```

The move is the dual-root merge the kernel already runs, given the map as a parameter.
L is the old root and W is the closest eligible node under NEXT. If W is L, nothing
moves.

The steps, as the code has them today:

1. **Open.** L offers the topic to W. The offer carries `{ version, digest }`, so both
   rank the two claims under one map.
2. **Bulk.** W pulls history in pages. L keeps serving and accepting writes.
3. **Seal.** L cuts and sends one sealed manifest: round id, generation, an ordered
   final position, the deletions L holds, a hash.
4. **Acknowledge.** W acknowledges that manifest by its hash and holds it as `acked`.
5. **Flip.** L records W as the accepted winner and demotes itself
   (`mergeMachine.js:924`, `:925`). From this line L is not root.
6. **Complete.** L's next SUB to W carries the merge block
   `{ corr, winner, winnerEpoch, loserEpoch, hash }` (`:950`). W checks every field
   against its `acked` record and is promoted (`:957` to `:970`). W answers
   `MERGE_CLOSED`.

Between 5 and 6 the topic has no root. That gap is one message long when both machines
are up. The table says who owns the topic if one of them is not.

| State | L is | W holds | The authority is | L stops | W stops |
|---|---|---|---|---|---|
| **Pre-seal** (steps 1, 2) | root | pages, unsealed | L's cache | The topic falls to L's backups, as with no merge. W's pull times out and is discarded | L opens a new round with a new generation |
| **Sealed** (3, 4) | root | the sealed manifest, `acked` | L's cache; W's manifest is a copy | W ASKS L once before discarding (below) | L's lease runs out, it aborts and stays root |
| **Stepped down** (after 5, before 6) | demoted, holding toward W | the sealed manifest, `acked` | THE SEALED MANIFEST, by round id, generation and hash | W ASKS L once, gets no answer, and promotes itself | L's hold toward W runs its clock, then L is root again over the export it kept pinned |
| **Completed** (after 6) | child of W | root | W's cache | nothing to recover | the topic falls to W's backups, as with no merge |

Three rules make the table true. The first exists. The other two are NEW.

- **L keeps what it exported until W closes.** The code pins the export at L as W's
  child and puts the merge block on every SUB until `MERGE_CLOSED` (comment at
  `mergeMachine.js:940` to `:952`). A lost completing SUB is re-sent. L's hold toward an
  accepted winner lasts `STEPDOWN_HOLD_MS`, 300 s by default (`AxonaManager.js:377`),
  and 4.173.0's early release does not shorten it.
- **NEW: W never discards an `acked` manifest without asking.** Today W drops it at
  `tS + R` (`mergeMachine.js:259`, `merge-retention-expired`). Instead, at that moment,
  and also when a bare walk for the topic ends at W while the record is `acked`, W asks
  L one question: are you root for this topic? If L answers that it is, W discards. If L
  answers that it is not, or does not answer, W promotes itself over the manifest with
  `epoch = max(known epoch, loserEpoch) + 1`. This is Orion's rule.
- **NEW: L says it flipped.** With its completing SUB, L sends W a direct
  `MERGE_COMMITTED` carrying the same block. Either message promotes W. One lost frame
  no longer opens the gap. Orion's.

Can both rules fire wrongly at once and leave two roots? W promotes on silence from L.
L, alive and partitioned from W, becomes root again when its hold runs out. That is the
two-root case the merge exists to repair, and it is repaired the same way, by the next
beacon either sees. It is the price of not leaving the topic with no root. The epoch
rule above makes W's claim the later one.

**Writes in flight.** A write that reaches L after the seal is forwarded to W. Today W
bounces it and it is dropped (`merge-stage-return`, `mergeMachine.js:560`). Instead W
PARKS it.

- The queue belongs to ONE round: it is keyed by round id and generation, and frames
  for any other round are refused.
- It lives only while W's record is sealing or `acked`. It ends when the record ends.
- It is bounded. Orion proposes 16 writes or 256 KiB per round. With four transfers
  open on a node, the most it holds is 64 frames and 1 MiB. Both figures are proposals
  and neither is measured.
- On promotion W stamps the parked writes in arrival order and acknowledges each.
- On overflow, on expiry, on a restart of W, and on L aborting, W drops what is parked
  WITHOUT acknowledging it, and logs `merge-stage-park-dropped` with the count. The
  publisher's flight sees no acknowledgment and retries against whichever node is root.
  If its retries run out it is told `outcomeUnknown`. A retry of a write W did stamp is
  the same message id and is stored once.

Checks, each with publish and delete traffic running, each ending with every accepted
write present once and every retained deletion still a deletion:

1. L stops before the seal. 2. W stops before the seal.
3. L stops after the acknowledgment and before the flip.
4. L stops after the flip and before its completing SUB leaves.
5. W stops after the flip and before it is promoted.
6. The completing SUB and `MERGE_COMMITTED` are both lost; L stays up.
7. The completing SUB arrives after W has already promoted itself by asking.
8. The park queue overflows. 9. W restarts with writes parked.

What the others do at a topic's cutover:

- **A subscriber keeps its pin when the move cannot matter to it.** That is when the
  topic's group has the same code under both maps, the pinned upstream is in that group
  under NEXT, and the group gained no cells. Otherwise the subscriber drops its pin and
  its hint and walks under NEXT.
- **A newborn root** under NEXT probes for existing holders under BOTH maps until the
  old map's `retireAt` (§6).
- **A slow clock.** A node that receives a frame stamped NEXT for a topic moves that
  topic's cutover forward if its own clock is within `MAX_SKEW` of it; earlier than that
  it answers `map-early`.

### 6. When the old map retires, and where a held topic is found afterwards

v0.3 retired the old map "when no transfer is open". No node can see that. So the map
carries the time, and every node reads the same one:

```text
retireAt = activation + windowMs + graceMs
```

`graceMs` is a signed field of the map. Until `retireAt` every node keeps the old map
live, and every newborn root probes under both. The next map may not activate before
this one's predecessor retires: `activation(v+1) >= retireAt(v)`, checked by the
validator with no state (§8). Orion's.

That fixes WHEN. It leaves the case both reviewers pressed: a topic whose transfer has
not finished at `retireAt`, because its new group has no node that may serve it. L
still holds it. A reader that starts a minute later walks under the new map and does
not arrive at L.

**The rule: a held topic leaves a signpost where the new map looks for it.**

- A walk for the topic under the new map ends somewhere even when the group is empty:
  at the node whose routing id is closest. That node is not eligible to be root. Call
  it P.
- L sends P a signed `held` record: `{ topic, L's id, version, digest, exp }`. L renews
  it while it holds the topic.
- P does not become root and stores no messages. A SUB, a PUB or a pull that ends at P
  for that topic is forwarded to L, pinned, as a demoted root forwards to the root it
  stepped down for today.
- If P leaves, the next walk ends at the next-closest node, which has no record. It
  answers as a node with no role does today. L's next renewal walks under the new map,
  finds the new P, and re-plants. The gap is one renewal period.
- The signpost ends in one of three ways: a node that may serve the topic appears in
  the group, L's ordinary cutover check finds it, and the transfer runs; or L stops
  renewing and the record expires; or the topic ends at L.

This is NEW in v0.4 and is the part of this draft I trust least.

**Read on 2026-12-13, 19:03Z, kernel 4.172.0: can a node with no role forward like
this?** It already does. `_holdIntercept` (`pubsub/wireHandlers.js:220`) runs before the
path that founds a root, for SUB (`:276`), PUB (`:633`) and KILL (`:1787`). It reads a
record from a map keyed by topic that is separate from the role table, and for a SUB it
acts only when the node has NO role (`:226`). It sends the SUB pinned to the named root
and sends a PUB or KILL through `_forwardToRoot`. So P needs no new forwarding path.
Four things the existing record does not do, each of which `held` must:

- **It is made only by the node's own step-down and lives 300 s.** A `held` record is
  planted by ANOTHER node, signed, and renewed. That is new.
- **A SUB is forwarded only to a root this node can show is alive:** an open channel to
  it, or a fresh beacon naming it (`rootClaim.js` `holdTarget`, `requireReachable`). P
  will usually have neither for an L in another group. The signed, unexpired `held`
  record has to count as that evidence.
- **A pull is not covered.** The intercept has three callers and `_onPull` (`:1927`) is
  not one. A cold reader's history arrives by pull, so `held` needs a fourth.
- **The forward table is shared and small:** 256 entries, each live 10 s
  (`wireHandlers.js:28`, `:29`), and beyond that the answer is
  `step-down-hold-saturated`. A P that fronts many held topics shares one table.

One behaviour carries over as it is. A forward that comes back to the node that sent it
ends there and is answered undeliverable (`hold-reentry`, `:238` to `:251`). For `held`
that return means L is gone, and P drops the record.

With the signpost, a held topic is reachable under the new map, by a cold reader, with a
writer still writing, for as long as L renews. The choice v0.3 put to David changes
shape. It was "a 24 h cap or a re-merge", and Aster asked that it wait until the
reachability rule was written down. It is now:

- **(a) L renews for as long as the topic lives.** No cap, no signer needed.
- **(b) L renews for at most `MAX_HOLD_MS`**, 24 h in Orion's proposal, the life of a
  message in a root's cache. After that the topic is gone from L, and a publisher that
  still wants it founds it again wherever the map then puts it.
- **(c) The signers fold the empty group back** in the next map, which makes W equal L.
  This can sit beside (a) or (b).

**Before signing,** every group in a map has live relays. Checked by the signers; the
validator cannot see it. This is what keeps the signpost rare.

Fixture (Aster's): a group empties after signing. Past `retireAt`, and again after the
NEXT map activates, a reader that has never seen the topic subscribes, with a publisher
still writing and L one renewal behind. The reader gets the history and the new writes.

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
- `windowMs` and `graceMs` are integers between a minimum and a maximum above zero.
- `parent` is the digest of the map it replaces.
- `activation >= retireAt(parent)`. So at most two maps are live.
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
files, 33 in 7 bridge files, on kernel 4.172.0 and bridge 2.207.0. `dht/AxonaPeer.js`
holds 109. Orion then found two lines the patterns miss (`AxonaPeer.js:8117`, `:8121`),
so the count is a floor: the scan sees a shift by a literal and not a shift by a named
constant. How many of the matching lines must change is not known until each is read.

Those two lines are a finding of their own. They shift a 264-bit id right by
`64 - GEO_REGION_BITS`, which is 56 in the kernel's domain (`AxonaDomain.js:150`), and
compare what is left, 208 bits, between this node and each peer. Two different nodes
agree on 208 leading bits about never. So the lateral spread those lines feed, which is
on by default (`AxonaDomain.js:164`), should find no regional peer on any node. I have
read the lines and done the arithmetic. I have NOT run it, and what the dead branch
costs is not measured.

New in v0.4, on top of v0.3's list: the `detoured` stamp and the `walk-incomplete`
answer; `MERGE_COMMITTED` and W's one question; the park queue; `graceMs` and the
validator's rule; the `held` record and its forward.

## What must be measured before a window is chosen

1. **Fleet clock spread**, for `MAX_SKEW`.
2. **Merge under load:** three hosts on testnet, publishers running, every root and both
   backups of a topic outside its new group, with the nine checks of §5.
3. **Transfer backlog** at the cap of open transfers per node, and the park queue's high
   mark in the same run.
4. **How often a hop answers `map-unknown` twice** in the hour after an announce, with
   laptops in the fleet. Once is healed by the push. Twice is a detour.
5. **How often `_evictAndReplace` runs** on production, how many of its replacements
   advance the lookup that called it, and what the cap does to it. Aster's. It decides
   whether the stored stratum is fixed or removed.

## What I verified and what I took on a reviewer's word

Read in source by me, kernel 4.172.0 and bridge 2.207.0, on 2026-12-13: the flip and the
completion in `mergeMachine.js:920` to `:972`; the retention sweep at `:259`; the
`merge-stage-return` drop at `:560`; the hold's default of 300 s; `AxonaPeer.js:8117`
and `:8121` and both definitions of `GEO_REGION_BITS`; `STRATA_GROUPS` at 16 in the
bridge and 4 in the kernel, the bridge passing its engine, and the peer taking it as
its domain; the bridge's 264-bit id at `identity.js:123`; the three mint sites;
`nextTickAt` at `src/bridgeReturn.js:99` (v0.3 looked under `src/dht/`);
`_evictAndReplace` and the comment above it that `openConnection` is bound-only; every
line in `src/dht` that names a stored stratum.

Taken on Orion's read, not traced by me: where W parks and the states it parks in
(`mergeMachine.js:799`); L's lease test at `:878` and the abort at `:166`; that
`writeFlight.js` retries an unacknowledged write and ends in `outcomeUnknown`; the mesh
cap of 50; `_reconcileBound` at `AxonaPeer.js:3089`.

Taken from Aster's read: `AxonaPeer.js:7965` to `:8002` calling `_evictAndReplace`
inside a lookup and using what it returns.

## Open questions

1. **§6: (a), (b), and whether (c) beside either.** David's.
2. Who holds the n keys, and what k is. David's.
3. A node at sea shows its ocean cell in its node id. David's, under the
   publisher-location rule.
4. The park queue's bound. 16 writes and 256 KiB are a proposal.
5. `MAX_SKEW`, `windowMs`, `graceMs` and the transfer cap wait on the measurements.
6. How long a walk may keep ending `walk-incomplete` before the publisher is told
   `outcomeUnknown`.
7. ANSWERED in §6: a node with no role forwards SUB, PUB and KILL from a per-topic
   record today. Four gaps are listed there. The open part is now whether a signed
   record may stand in for a live channel or a beacon when P forwards a SUB.

## What would make this wrong

- If W's one question can be answered by a node that is not L, anyone can make W discard
  a manifest or promote over one. The answer must be signed by L's key.
- If L and W are partitioned from each other for longer than L's hold, the topic has two
  roots until a beacon crosses. §5 chooses that over no root. If merges after a map
  change are slower than merges today, that window is longer than the 20 s a beacon
  takes, and the choice needs a second look.
- If P changes often, a held topic is unreachable for one renewal period each time. In a
  group with no nodes, P is whoever is closest from OUTSIDE it, and I have not measured
  how stable that is.
- If a hop can answer `map-unknown` twice at will, it can deny a new topic its root for
  as long as walks pass through it. It cannot split an existing topic, which is the
  trade §3 makes.
- If a fork happens in practice, §3 leaves two halves of the fleet refusing each other's
  walks until a signer acts. That is safe and it is not available.
- If retention under both maps exceeds a node's peer cap during the overlap, §4 evicts
  peers the node needs under one of them. Not measured.
