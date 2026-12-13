# Region Map site inventory v0.2 — every place the kernel and bridge compare ids

**Status:** a read-only scan. Nothing was changed. **Date:** 2026-12-12.
**Supersedes** v0.1 (`2a8a88f`), whose count was WRONG. See the next section.
**Authorized by David, 2026-12-12:** "Yes, build the hold fix and run the inventory".
**Scanned:** axona-protocol `src/` and `std/` at `6f63665` (kernel 4.172.0) and axona-bridge
`src/` at `48d0a2e` (bridge 2.207.0). Tests, `node_modules` and vendored copies are excluded.

## What v0.1 got wrong

v0.1 reported 322 lines in 53 files. 59 of those matches were not code that compares
anything: 54 were the `^` that anchors a regular expression (`/^[0-9a-f]{66}$/`) or a `^`
inside a message string ("out of range [0, 2^256)"), 4 were pattern names inside
error strings, and the 59th is real code that the fix wrongly drops (below). I found it on the first batch of the per-line read, which is the step v0.1
said had not been done. The count below strips string, template and regex literals before
matching. v0.1 said the bridge had 13 files with matches; it has 7.

One real site is lost by the stripping and is added back by hand here, not in the tables:
`dht/AxonaPeer.js:4942` calls `extractS2Prefix` inside a template string to build an error
message.

## The question

How many places would have to read a routing id, and where are they?

## What this is NOT

It is NOT a list of sites that must change. It is a list of lines that MATCH. Sorting them
into "must read a routing id", "must stay on true ids" and "not an id at all" is a READ of
each line. That read is now done at line level for all seven columns. It is not yet a per-line table.

It is NOT the static fence. The fence fails a build. This counts.

It does NOT see a comparison written some other way: `a < b` on two ids, a `localeCompare`
on hex, a sort by a precomputed distance. Those are not counted, and none were looked for.

## The count

263 lines match in 33 files: 255 matches in 25 kernel files,
33 in 7 bridge files, 1 in `std/`. A line that matches
two patterns is counted under each, so the 289 matches sit on 263 lines.

| column | matches |
|---|---|
| XOR | a single `^` outside strings and regular expressions |
| clz | `clz264`, `clz64`, `clz32`, `_clz(` |
| stratum | `stratum`, `STRATA_GROUPS`, `groupOf(` |
| region byte | `extractS2Prefix`, `s2PrefixOfHex`, `.slice(0, 2)`, `regionOf`, a shift by 248, 250 or 256 bits |
| region rule | `sameRegion`, `_roleRegionOk`, `_regionIneligible`, `_regionRoles`, `_assertRegionPopulated`, `_regionSeen` |
| fold at mint | `canonicalRegion`, `resolveRegion`, `FOLD_OVERRIDES`, `MAJORS`, `regionCode(` |
| 0xFF | the literal `0xff`, `BRIDGE_REGION`, `isBridgeRegion` |

### Kernel, `src/`

| file | XOR | clz | stratum | region byte | region rule | fold at mint | 0xFF | hits |
|---|---|---|---|---|---|---|---|---|
| `dht/AxonaPeer.js` | 52 | 13 | 27 | 9 | 8 |  |  | 109 |
| `pubsub/regionRoles.js` |  |  |  | 6 | 9 |  |  | 15 |
| `pubsub/rootElection.js` | 11 |  |  |  | 2 |  |  | 13 |
| `utils/region-names.js` |  |  |  |  |  | 13 |  | 13 |
| `pubsub/AxonaManager.js` | 7 |  |  |  | 4 |  |  | 11 |
| `pubsub/rootClaim.js` | 5 |  |  |  | 6 |  |  | 11 |
| `dht/DHTNode.js` | 3 | 4 | 2 |  |  |  |  | 9 |
| `dht/NeuronNode.js` | 5 |  | 4 |  |  |  |  | 9 |
| `pubsub/wireHandlers.js` | 1 |  |  |  | 8 |  |  | 9 |
| `pubsub/repairPlane.js` | 2 |  |  |  | 6 |  |  | 8 |
| `utils/hexid.js` | 2 | 3 |  | 3 |  |  |  | 8 |
| `utils/geo.js` | 1 | 2 |  | 4 |  |  |  | 7 |
| `index.js` |  | 1 |  | 2 |  | 3 |  | 6 |
| `pubsub/writeFlight.js` | 2 |  |  |  | 2 |  |  | 4 |
| `identity/index.js` |  |  |  |  |  | 3 |  | 3 |
| `identity/nodeid.js` |  |  |  |  |  | 3 |  | 3 |
| `pubsub/post.js` |  |  |  |  |  | 3 |  | 3 |
| `utils/s2.js` | 2 |  |  |  |  |  | 1 | 3 |
| `dht/Synapse.js` |  |  | 2 |  |  |  |  | 2 |
| `pubsub/mergeMachine.js` | 1 |  |  |  | 1 |  |  | 2 |
| `pubsub/syncEngine.js` |  |  |  |  | 2 |  |  | 2 |
| `transport/web/index.js` |  |  |  | 2 |  |  |  | 2 |
| `dht/AxonaDomain.js` |  |  | 1 |  |  |  |  | 1 |
| `pubsub/metrics.js` |  |  |  | 1 |  |  |  | 1 |
| `transport/web/mesh.js` |  |  |  | 1 |  |  |  | 1 |
| **total, 25 files** | **94** | **23** | **36** | **28** | **48** | **25** | **1** | **255** |

### Bridge, `src/`

| file | XOR | clz | stratum | region byte | region rule | fold at mint | 0xFF | hits |
|---|---|---|---|---|---|---|---|---|
| `bridge_axona_node.js` | 5 | 6 | 6 |  |  |  |  | 17 |
| `identity.js` |  |  |  | 1 |  |  | 4 | 5 |
| `anchor_select.js` |  |  |  | 3 |  |  |  | 3 |
| `bridge_directory.js` |  |  |  |  |  | 3 |  | 3 |
| `mesh_sample.js` |  |  |  |  |  |  | 3 | 3 |
| `bridge_engine.js` |  |  | 1 |  |  |  |  | 1 |
| `server.js` |  |  |  | 1 |  |  |  | 1 |
| **total, 7 files** | **5** | **6** | **7** | **5** | **0** | **3** | **7** | **33** |

### Kernel, `std/`

| file | XOR | clz | stratum | region byte | region rule | fold at mint | 0xFF | hits |
|---|---|---|---|---|---|---|---|---|
| `chunk.js` |  |  |  |  |  |  | 1 | 1 |
| **total, 1 files** | **0** | **0** | **0** | **0** | **0** | **0** | **1** | **1** |

## What the first batch of reading found

I read every XOR line outside `dht/AxonaPeer.js`, 47 lines.

- Three are not ids: `utils/s2.js:170` and `:187` are the Hilbert curve, and
  `utils/geo.js:158` flips one bit of an id to build a probe target, which §4 of the
  design replaces.
- `utils/hexid.js:304` is the XOR helper itself, and `:351` is the stratum helper. They
  are the two places a routing id could be introduced for every caller at once.
- Every other one is a distance, or a stratum taken from one, between an id and a topic, target or peer, in the pub/sub
  layer's root election, root claim, merge, repair and write-flight code, in
  `dht/NeuronNode.js` and `dht/DHTNode.js`, and five in the bridge's embedded node.

### Second batch: the 52 XOR lines in `dht/AxonaPeer.js`

Read 2026-12-12, each with the function around it where the line alone did not say.

- **41 are distances** between an id and a target, a topic, a caller or this node: the
  routing handlers, the fill order (`:2925`), retention ranking, the host neighbourhood
  check, the two-hop pick, the greedy and fallback hops, `findKClosest`, `routeMessage`,
  the recruit pick (`:7862`), `onDirectMessage` and the walk's closest-visited result
  (`:8297`). All would read routing ids.
- **9 are strata** taken from a distance: `:3885`, `:4102`, `:4214`, `:7126`, `:7285`,
  `:7325`, `:7983`, `:7992`, `:8108`. All would read routing ids.
- **1 is an identity test** and must STAY on true ids: `:6427`, "a first hop that sits
  exactly on the target wins", written as XOR equal to zero.
- **1 builds a probe target** and compares nothing: `:3064`, the bit flip in band
  discovery, which the design leaves as it is.

The XOR column is now read whole: 99 lines, of which 3 are not ids, 1 must stay on true
ids, 2 are the shared helpers, 1 builds a probe target and 92 are distances or strata.

### Third batch: the clz and stratum columns

**clz, 29 lines.** 16 are also XOR lines and were read above. Of the other 13, 5 are
imports and exports, and 8 are the bodies of three helpers: `clz264` in `utils/hexid.js`,
`_clz` in `dht/AxonaPeer.js:1672`, and `clz64` in the bridge's `bridge_axona_node.js:41`.

**stratum, 43 lines.** 9 are also XOR lines. Of the other 34:

- 2 are constants: `STRATA_GROUPS` is 4 in the kernel (`dht/AxonaDomain.js:173`) and 16
  in the bridge (`bridge_engine.js:47`).
- 10 read a group through `groupOf` or `STRATA_GROUPS` in band discovery, retention and
  the admission gate. They follow whatever `groupOf` is given.
- 22 carry a stratum that was computed elsewhere: constructor arguments, stored fields,
  `canPrune`'s comparison at `dht/NeuronNode.js:108`, the victim choice at
  `dht/DHTNode.js:244`. None computes one. They are the reason §4 of the design
  recomputes strata in one pass: a stored stratum outlives the map it was computed under.

**Traced 2026-12-12, on the kernel at `d4c3e05` (4.172.0 plus the hold fix):**

1. **`canPrune` has no caller.** `dht/NeuronNode.js:106` is defined and nothing in `src/`,
   `std/` or `test/` calls it. Region Map v0.3 cited it as the reason strata must be
   recomputed; that sentence is corrected in v0.3.
2. **A stored stratum has one live reader.** `_evictAndReplace` (`dht/AxonaPeer.js:7270`),
   called from the lookup handler at `:8001` when a synapse is found dead, takes
   `min(3, stratum >>> 2)` as the band to find a replacement in. The other readers copy
   the field into dumps. `DHTNode._chooseVictim` recomputes with `clz264` and does not
   read the stored value.
3. **Two writers store a stratum that `clz264` would not.** `_seedInsert` (`:3885`),
   reached from bootstrap and from all three admission-gate outcomes, and the
   non-binding admit at `:7126`, both call `_clz`, which counts leading zeros over the
   low 64 bits of its argument. Ids are `regionBits + hashBits` wide
   (`utils/hexid.js:56`). On a full-width id the low 64 bits of the XOR are hash bits, so
   the stored stratum says nothing about the region prefix, and it will usually be 0 to
   3, which is band 0. `clz264` on two ids in one region gives 8 or more, which is band 2
   or 3.

   **Confirmed 2026-12-12 22:0xZ, in source and by arithmetic:**
   - Ids are 264 bits: `ID_BITS` prints 264 and a node id is 66 hex digits. A node's id
     is set by `asId` (`dht/DHTNode.js:30`) and `gatePreflight` requires a bigint sponsor.
   - A stratum is assigned in one place, the `Synapse` constructor. Five sites construct
     one (`:3887`, `:7127`, `:7286`, `:8070`, `:8109`). Nothing rewrites it afterwards.
   - For 10,000 random ids in region 0x89 against one real 0x89 node id, `_clz` put
     9,382 in band 0, 583 in band 1 and 35 in band 2. `clz264` put every one in band 2
     or 3. The two agreed on 28 of 10,000.

   So a synapse made by `_seedInsert` or by the non-binding admit carries a band that is
   wrong for almost every same-region peer, for as long as it lives.

   What that COSTS is not measured. The wrong band is read only when a lookup finds that
   synapse dead (`:7968`) and asks `_localCandidate` for a replacement in bands 0 to 3 of
   the leading-zero count. In a fleet where every relay is in one region, I would expect
   that search to find no relay and return nothing, so the dead synapse goes unreplaced
   by this path. That expectation is NOT tested, and how often `:7968` fires on
   production is NOT read.
4. **The bridge, traced 2026-12-12 23:1xZ at `48d0a2e`.** The bridge's embedded node
   stores a stratum from `clz64` at three sites (`bridge_axona_node.js:1026`, `:1037`,
   `:1111`). Nothing in the bridge's `src/` reads a synapse's stratum, and nothing there
   reads `STRATA_GROUPS`, which `bridge_engine.js:47` sets to 16. In the bridge's own
   source both are written and never read. A comment at `bridge_axona_node.js:36` says
   the bridge's node id is on a 64-bit path; I have NOT checked the id's width, and I
   have NOT checked whether kernel code the bridge imports reads either value.

### Fourth batch: the region byte, 0xFF and fold columns

**Region byte, 33 lines.**

- 13 are imports, exports and the helper bodies (`extractS2Prefix`, `s2PrefixOfHex`,
  `regionOf`).
- 5 apply the role rule and would compare GROUPS: `_assertRegionPopulated` at
  `dht/AxonaPeer.js:5002`, `:5003`, `:5044`, `:5077`, and `pubsub/regionRoles.js:50`.
- 3 put a region in an error or a log and stay on the true byte: `AxonaPeer.js:4943`,
  `regionRoles.js:86`, `:124`.
- 1 tests for a bridge and stays on the true byte: `AxonaPeer.js:2297`.
- 3 take a region FROM an id to mint with: `AxonaPeer.js:4525` (a topic with no region
  takes this node's), `:4559` (a 66-hex topic string becomes a descriptor), and
  `pubsub/metrics.js:70` (a metric topic inherits its data topic's byte). All three hand
  on an INTEGER. Under the design's §1 an integer is mint version 1 and is folded. So
  the metric topic of a version-2 topic in 0x8a would be minted in 0x89, away from its
  data topic. These three sites must emit the `c8a` form when the byte they read is not
  its own fold. The design does not say so yet.
- 3 label a mesh peer's region for the transport's degree accounting
  (`transport/web/index.js:555`, `:558`, `transport/web/mesh.js:350`), and 3 in the
  bridge do the same for anchors and diversity (`anchor_select.js:138`,
  `server.js:660`, `identity.js:82`, the last a check that the kernel gave the bridge
  the byte it asked for). Whether diversity is counted by cell or by group is a choice
  the design has not made.
- 2 in the bridge read a candidate's `region` field and slice no id
  (`anchor_select.js:38`, `:71`).

**0xFF, 9 lines.** One is a byte mask in `std/chunk.js` and no id. The other 8 are the
bridge region's constant and its uses in the bridge's identity and mesh sample. All stay
as they are.

**Fold at mint, 28 lines.**

- 7 are imports and exports.
- 13 are the fold table and its helpers in `utils/region-names.js`. This is what the
  design freezes as `FOLD_V1`.
- 6 are the mint sites the design changes: `identity/index.js:94` and `:331`,
  `identity/nodeid.js:38` and `:40`, `pubsub/post.js:202` and `:205`.
- 2 are in the bridge directory (`bridge_directory.js:120`, `:131`), which keys its
  entries by folded region. Not read further.

### Fifth batch: the region rule column, 48 lines

**Every role decision in the pub/sub layer goes through one function.** `sameRegion`
(`pubsub/regionRoles.js:49`) compares the topic's byte with a node's byte. Two wrappers
call it, `_roleRegionOk` (`:59`) and `_regionIneligible` (`:65`).

- 11 are that function, its two wrappers, a list filter, a status field, one import and
  one direct call in `claimWins` (`pubsub/rootClaim.js:299`).
- 25 are callers of the two wrappers: root claim and promotion, root election, merge
  staging, backups and heirs in the repair plane, the write-flight retry target, sync,
  and the SUB, PUB, KILL and METRICSON handlers. Each passes the topic id. None compares
  a byte itself.
- 6 read or pass the on/off flag.
- 6 are `_assertRegionPopulated` in `dht/AxonaPeer.js`: its definition, four callers
  (publish, subscribe, pull, pull outcome) and its 5 s cache. This one does NOT go
  through `sameRegion`. It compares bytes itself, on the lines counted in the fourth
  batch.

So the role rule changes in two places, `sameRegion` and `_assertRegionPopulated`, and
the 25 callers follow. Both would need the topic's map, which the design's §5 keeps in
the topic's state, and the 5 s cache at `AxonaPeer.js:5050` would need to be keyed by
map as well as region; today it is keyed by the topic's region byte alone.

## The read, summed

All seven columns are read at the level of the line and, where the line did not say, the
function around it. 263 lines:

- about 100 are distances, strata and group reads that would follow a routing id;
- the role rule is 2 functions and 25 callers;
- 6 are mint sites and 13 are the fold table;
- 3 hand an integer region to the mint and need the new token form;
- 1 identity test must stay on true ids;
- the rest are imports, exports, helper bodies, logs, the bridge region, or not ids.

The figures in this section are rounded where a line sits in two columns. The batches
above carry the exact counts.

The shape that matters for the work: distance and strata are computed by hand on 58
lines of the kernel's DHT layer, 29 of its pub/sub layer and 5 of the bridge, with no
shared helper. The pub/sub layer's role rule already has one.

## What the count says

- **One file holds more than a third of it.** `dht/AxonaPeer.js` has 109 of the 289 matches.
- **The bridge is seven files, and one matters.** `bridge_axona_node.js` computes distance
  and strata on its own, with `clz64` where the kernel uses `clz264`.
- **The pub/sub layer compares distance by hand on 29 lines.** They do not go
  through one helper today.
- Region Map v0.1's "about 105 lines in 10 files" was low by a factor of two and a half
  in lines and three in files.

## What would make this wrong

- A comparison the seven patterns do not see.
- Code inside a template string, which the stripping removes. One was found by hand; more
  may exist.
- A helper that hides many sites behind one name.

## Addendum, 2026-12-13: what the reviews of Region Map v0.3 found

Orion (`5769b486`) checked the items this file left unchecked and found a site it
missed. I have read each line named here.

- **Two lines the scan missed.** `dht/AxonaPeer.js:8117` and `:8121` shift an id right
  by `64 - domain.GEO_REGION_BITS` and compare the result. The seven patterns match a
  shift by a literal (248, 250, 256). They do not match a shift by a named constant. So
  263 lines is a FLOOR.
- **The re-scan, 2026-12-13 18:46Z.** Every right shift in kernel and bridge `src/`
  whose amount is not a literal number: 8 lines, all in the kernel, none in the bridge.
  None of the 8 is in the lines file.
  - `dht/AxonaPeer.js:8117`, `:8121`: the two above. They compare ids and must change.
  - `utils/hexid.js:263`: the body of `extractS2Prefix`, `id >> S2_SHIFT`. It reads the
    true cell and stays; its callers are what the region-byte column counts.
  - `utils/hexid.js:331`: cuts a number into 32-bit chunks to serialise it. No id is
    compared.
  - `utils/geo.js:157`, `:158`, `:168`, `:169`: `_collectBucket` computes a bucket's id
    range from a raw id. Outside `geo.js` I find it and `buildXorRoutingTable` named
    only in a comment (`pubsub/AxonaManager.js:778`) and in the package's export
    (`index.js:253`). Who imports it from outside the kernel is NOT read.
  The scan still does not see a shift hidden inside a helper, or a comparison made by
  slicing hex text, which the region-byte column covers separately.
- **What those two lines do today.** `GEO_REGION_BITS` is 8 in the kernel's domain
  (`AxonaDomain.js:150`), so the shift is 56 on a 264-bit id and 208 bits are compared.
  The branch collects peers that share those bits with this node. By arithmetic it
  collects none. Not run, and its cost not measured. In the bridge the constant is
  `min(4, GEO_BITS)` unless configured (`bridge_engine.js:46`), a shift of 60.
- **Unchecked item, now read: the bridge's id width.** `identity.js:123` builds the id
  from the kernel's full hex id. It is 264 bits. The comments that say 64-bit
  (`identity.js:15`, `:88`, `bridge_axona_node.js:36`) are stale by Orion's read; I read
  `:120` to `:127` only.
- **Unchecked item, now read: does kernel code the bridge imports read
  `STRATA_GROUPS`?** Yes. The bridge passes its engine to the kernel peer
  (`bridge_axona_node.js:227`); the peer takes it as its domain (`AxonaPeer.js:613`) and
  reads `STRATA_GROUPS` at `:3045`, `:4101`, `:4210` and `:7270`. The bridge's value is
  16, the kernel's 4. The fourth-batch statement that the value is "written and never
  read" is true of the bridge's own source and FALSE of the running bridge.
- **The three mint sites.** This file said all three "must emit the `c8a` form". Only
  `pubsub/metrics.js:70` must. `AxonaPeer.js:4525` stays an integer (Region Map v0.4 §1,
  Fixture 3) and `:4559` returns by id and derives nothing.
- **Diversity** is counted by group in v0.4 §4.

## The lines

Every matching line is in `Region-Map-Site-Inventory-v0.2-lines.md` beside this file.

## Next

Measure what the stored-stratum finding costs. Fold the two design gaps (integer regions at three mint
sites; diversity by cell or by group) into Region Map v0.4.
