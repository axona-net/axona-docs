# Region Map v0.2 — which regions are merged, and how the answer changes without a flag day

**Status:** design for council review. Nothing here is built. **Date:** 2026-12-11.
**Supersedes** v0.1 (`898589e`). **Reviews answered:** Aster `5abf3ea5` (four points),
Orion `5fc4a1ab` (RM-1 to RM-4 and seven answers). Both returned v0.1 for a v0.2.
**Asked by David, 2026-12-11:** "I want to generalize this so we can specify which regions
are merged and how ... including maintaining the bridges at 0xFF, but mapping every other
node as if it were folded into 0x89." And: "this map will change as the population does. We
need to figure out a way to update the region map without triggering a flag day - though
this first one is required."

## The question

Which nodes may serve a topic, and what happens to the topic when that answer changes?

v0.1 answered the first half. Its answer to the second was a clock: each topic switches at
a time every node can compute. Both reviewers showed the clock is not enough. A time can
open a move. It cannot show that the new root exists, is reachable, and holds the history.

## What this is NOT

It is NOT a change to the wire format of an id: 8 bits of cell, then the hash.
It is NOT a change to how a bridge is addressed. Bridges stay at 0xFF and no map may move
them.
It is NOT a routing wall. Region is an optimization; a message still takes the best route.
It does NOT change the id of any topic that exists today, stored or re-derived. v0.1 said
this and was wrong about re-derived ids. §1 is the correction.
It does NOT make a map change free. A map change moves roots.

## What v0.1 got wrong

Four statements in v0.1 were false. Each was found by a reviewer and checked in source.

| v0.1 said | What the source says |
|---|---|
| "No topic id changes" at the first release | `canonicalRegion(0x8a)` is 0x89. A caller in 0x8a derives a 0x89 topic today and would derive 0x8a after the mint change. |
| "Node ids are never persisted" | `identity/index.js:331` loads a persisted identity and refuses a region code that is not canonical. |
| Three places compare region bytes | Also `transport/web/index.js:553`, and in the bridge `anchor_select.js:138` and `server.js:660`. The count missed the whole bridge. |
| Routing ids order every node and topic | `post.js:226` hashes owner, name and write policy with no region. Two same-name topics in two cells share a hash, so under one group they are the same routing id. |

## The design

### 1. Ids carry a cell. The legacy fold is frozen as mint version 1.

A NODE id carries the node's true cell. No map is read at mint.

A TOPIC id is derived under a mint version.

- **Mint version 1** is today's rule: the named region is folded through the table in
  `utils/region-names.js` as it stands at the first map-aware release. That table is
  frozen as data, named `FOLD_V1`, and never edited again. Every descriptor that exists
  today derives the id it derives today.
- **Mint version 2** uses the cell as given and is chosen explicitly by the caller. A v2
  descriptor names its cell by number (`c8a`), since 108 cells have no name of their own:
  `regionName(0x8a)` returns `eagle`.
- A descriptor with no mint version is version 1.

Fixtures: #council with its explicit eagle anchor, a topic named with a folded cell
(0x8a), and a topic that takes the caller's own region from a caller in 0x8a. All three
must derive the same id before and after the release, and read their history.

`loadIdentity` drops the canonical-code check and keeps the check that the key matches
the id. A persisted identity with any cell in 0 to 191 loads.

### 2. The map is a view, applied where ids are compared

A region map assigns every code to exactly one GROUP. Each group has one code.

```text
{ schema: 1, version: 1, name: "world", parent: null,
  activation: <ms>, windowMs: <ms>,
  groups: [ { code: 0x89, cells: "*" } ],
  signatures: [ { keyId, sig }, ... ] }
```

`"*"` is every geographic cell not named elsewhere. 0xFF is not listed and cannot be:
`group(0xFF)` is 0xFF in every map. The example is the map David asked for.

A ROUTING ID is `group(cell) ‖ hash`. Routing distance, closest-node selection, synaptome
strata and the role rule read routing ids. The wire, the logs and stored messages keep
true ids.

Two rules close the collision Orion found:

- **Tables are keyed by true id.** `axonRoles`, the beacon table, upstream pins and
  pending publishes never use a routing id as a key.
- **Identity is tested on true ids.** A routing distance of zero is NOT a match.
  `AxonaPeer.js:6427` tests XOR-zero today and must test equality of true ids. Where two
  true ids have the same routing id, the lower true id orders first, so the order stays
  total.

One helper, `utils/regionMap.js`, owns `routingId`, `routingXor`, `routingStratum` and
`sameRoleGroup`. Kernel and bridge both import it. A static fence fails the build on a
raw XOR of ids, `clz264`, `extractS2Prefix`, `s2PrefixOfHex` or `.slice(0, 2)` on an id
outside an allowlist. The grep that missed the bridge becomes a test that cannot.

### 3. One walk, one map

During a change two maps are live. Two hops that rank the same target under different
maps can each see the other as closer, and the frame loops. Issue 78 was that loop with a
different cause.

- A walk carries `mapVer`, stamped where it starts. Every hop ranks under that version.
  This covers `route_msg`, `find_closest_set` and `lookup_step`.
- A hop that does not hold that version does not guess. It answers `map-unknown` with the
  digest it does hold, and the origin learns it is behind or ahead.
- A topic-addressed walk takes its version from the topic's cutover (§5).
- A node-addressed walk (deliveries, merge offers, hand-offs, replay frames, mesh signals)
  has no topic to ask. It uses the NODE-PLANE version: CURRENT until activation, NEXT from
  activation. The stamp carries it, so two hops with different clocks still agree.
- The next-hop cache is keyed by `mapVer`.

### 4. Strata follow the map

A synapse stores its stratum when it is admitted (`AxonaPeer.js:7126`, `:7285`), and
`NeuronNode.canPrune` compares the stored numbers. A map change moves strata, so stored
ones go stale.

- Strata are computed from routing ids under the node-plane version. At activation a node
  recomputes every stored stratum in one pass.
- From announce until the window closes, retention keeps a peer that either map would
  keep. Fill and band discovery run against NEXT from the moment NEXT is verified, so the
  future neighbours are dialled before they are needed. This answers v0.1's first open
  question.
- Band discovery builds its probe by flipping one bit of the node's own id
  (`AxonaPeer.js:3040`). For the two bands whose bit falls in the top byte, a flipped cell
  is not a group code. Those bands probe `g ‖ ownHash` for each other group code `g` in
  the map. Under the world map there is no other group and they are not probed.

### 5. A map change is a custody transfer, opened by a time and closed by an acknowledgment

Each topic's move OPENS at

```text
cutover(topic) = activation + ( sha256(trueTopicId ‖ ":" ‖ version) mod windowMs )
```

The version is in the hash so that two maps do not move the same topics in the same order.

What happens at the old root L when a topic's cutover arrives:

1. L finds the closest eligible node W under NEXT. If W is L, nothing moves.
2. L offers the topic to W. The offer carries `mapVer`, so both sides rank the two claims
   under the same map. Today `claimWins` tests the region first (`rootClaim.js:297`); two
   nodes on different maps disagree on that test and each sees itself the winner.
3. W pulls history. L keeps serving readers and accepting writes.
4. W acknowledges a WATERMARK: the set of message ids it now holds. L steps down when the
   watermark covers everything L has accepted. A write that reaches L after that is
   forwarded to W, not kept.
5. If W does not exist, is unreachable, or does not acknowledge, L STAYS ROOT. It logs
   `cutover-held` with the reason and tries again at each renewal interval. A topic whose
   destination group is empty stays where it is, served, until the group has a node.

A node runs at most 4 open transfers at once. The rest wait in cutover order.

What the others do:

- **A subscriber** renews through a pinned upstream and never walks while the pin answers
  (`AxonaManager.js:1642`). So at a topic's cutover it drops the pin and the root hint,
  unless the upstream has already announced itself root under NEXT. Its next renewal
  walks under NEXT.
- **A newborn root** under NEXT probes for existing holders under BOTH maps until the
  window closes plus a margin. Probing NEXT alone looks only inside the new group and
  misses the old root.
- **A node with a slow clock** that receives a frame stamped NEXT for a topic moves that
  topic's cutover forward, provided its own clock is within `MAX_SKEW` of the cutover. A
  frame earlier than that is refused `map-early`. `MAX_SKEW` is not chosen here; the fleet's
  clock spread has not been measured.

The metric topic of a topic hashes separately and moves at its own time. That is harmless
and is stated so nobody chases it.

### 6. How a node gets the map

- A bridge sends CURRENT and NEXT in its hello on a first join AND on every return
  session. A node with the kernel floor and no NEXT is NOT refused; it installs the map
  from the hello before it meshes. v0.1's door refusal could not work: the hello comes
  before the welcome, and a graduated node holds no bridge socket.
- On the mesh, peers exchange `{ version, digest }` in their hello and on root beacons. A
  node that sees a higher version asks that peer for the map and verifies it.
- A node away for several versions installs the newest map whose window has closed. It
  holds no roles, so it has nothing to transfer.
- NEXT must be announced at least three return periods before activation: 60 min with the
  production period of 20 min.
- A second validly signed map with the same version and a different digest is a FORK. A
  node keeps the one it verified first, logs `map-fork`, and waits for a higher version.

### 7. What makes a map valid

- `schema` is 1. A higher schema is refused by name, which leaves room to split a crowded
  cell by hash prefix later without a flag day.
- Every cell 0 to 191 is in exactly one group. Group codes are in 0 to 191.
- 0xFF appears nowhere. 0xC0 to 0xFE appear nowhere.
- `windowMs` is an integer between a minimum and a maximum above zero.
- `parent` is the digest of the map it replaces.
- At most two maps are live. A NEXT may be replaced by a higher version before it
  activates, with no topic moved. After activation, the next map activates only once the
  window has closed. That is the whole rollback rule.
- Signatures: k of n pinned operator keys. The verifier is built that way from the first
  release, so adding signers later is data.

### 8. The first change IS a flag day

Old kernels fold at mint and compare raw bytes. New kernels do neither. The kernel floor
enforces the switch.

What it does not cost, with §1 in place: no existing topic id changes, by storage or by
re-derivation, and no persisted identity fails to load.

After that release every map change is data.

## Global topics

#council, the author-class topic and the bridge directory stay anchored at 0x89 under
mint version 1. Routing never filters by region, so they stay readable and writable from
anywhere after any split. The cost of a split is that their roles fall to the group that
holds 0x89. Before a map is signed, someone checks that group has live relays. The
validator cannot check that.

## Location in the id

A node at sea shows its ocean cell where it showed the nearest coast. Orion's read, which
I take: a signed publish carries no node id and no cell, only transport peers see a node
id, and a caller may still name a region explicitly. This needs David's word, since the
publisher-location rule is his.

## What must be measured before a window is chosen

No window length is proposed. Three numbers do not exist yet.

1. **Fleet clock spread.** Read from bridge pings across all 48 relays and the seats.
   `MAX_SKEW` comes from it.
2. **Merge under load.** Three hosts on testnet, publishers running, every root and both
   backups of a topic outside its new group. Pass: every accepted message is held by the
   new root, and no pair of roots refuses each other more than once.
3. **Transfer backlog.** With the cap of 4, how long a relay holding the most roots takes
   to drain. The window must be longer.

A node does NOT pick its map by its own load. Its neighbours cannot see its load and
would rank differently.

## What it would take

Not counted. v0.1 counted by grep and missed three kernel sites and the bridge. The first
build step is the static fence of §2, run on kernel and bridge as they are; its failures
are the site list.

Known sites outside the kernel's `dht/` and `pubsub/`: `transport/web/index.js:553`; in
the bridge `anchor_select.js`, `server.js` and the embedded node `bridge_axona_node.js`.
The bridge's graduation rule protects the last node of each region by raw byte. Under true
cells that is 192 protected regions, and it must read the group.

## What I verified and what I took on a reviewer's word

Read in source by me, kernel 4.172.0: the four rows of the table above; strata stored at
admission; band discovery's bit flip; `claimWins` testing region before epoch; pinned
renewal never walking; `regionName(0x8a)` returning `eagle`.

Taken on Orion's read, not traced by me: that the disagreement in `claimWins` produces an
unthrottled exchange between the two roots (I read the refusal sites, not the retry
timing); the bridge embedded node's line list; `_assertRegionPopulated` caching by region
with no map version; that the bridge's hello precedes its welcome and that a graduated
node holds no bridge socket, on which §6 rests.

## Open questions

1. `MAX_SKEW`, the window and the transfer cap wait on the three measurements.
2. Who holds the n keys, and what k is.
3. Does a subscriber dropping its pin at every cutover cost too much at 10,000 topics? One
   walk per topic per subscriber, spread over the window. Not measured.
4. `cutover-held` has no upper bound by design. Is a topic that never moves, because its
   group stays empty, a state David accepts?

## What would make this wrong

- If two roots can still rank each other differently with `mapVer` on the offer, §5 loses
  the property it exists for. The fence: two roots, clocks 30 s apart, one offer; exactly
  one steps down.
- If the static fence cannot be made to pass without a large allowlist, the helper is not
  the single owner it is claimed to be.
- If a hop often lacks the version a walk carries, `map-unknown` becomes the normal path
  and walks stall. The announce lead of three return periods is the guard, and it is
  untested.
