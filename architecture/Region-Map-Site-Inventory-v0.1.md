# Region Map site inventory v0.1 — every place the kernel and bridge compare ids

**SUPERSEDED 2026-12-12 by v0.2. THE COUNT BELOW IS WRONG:** 59 of its matches are the `^` of a regular expression or text inside a string. The corrected count is 263 lines in 33 files.

**Status:** a read-only scan. Nothing was changed. **Date:** 2026-12-12.
**Authorized by David, 2026-12-12:** "Yes, build the hold fix and run the inventory".
**Scanned:** axona-protocol `src/` and `std/` at `6f63665` (kernel 4.172.0) and axona-bridge
`src/` at `48d0a2e` (bridge 2.207.0). Tests, `node_modules` and vendored copies are excluded.

## The question

How many places would have to read a routing id, and where are they?

Region Map v0.1 answered "about 105 lines in 10 files" from a grep and was wrong: it
missed three kernel sites and the whole bridge. v0.2 declined to count and made this scan
the first build step.

## What this is NOT

It is NOT a list of sites that must change. It is a list of lines that MATCH. A line that
XORs two hashes for a checksum matches. A line that compares a region byte in a log
message matches. Sorting the matches into "must read a routing id", "must stay on true
ids" and "not an id at all" is a READ of each line, and that read has not been done.

It is NOT the static fence. The fence fails a build. This counts.

It does NOT see a comparison written some other way: `a < b` on two ids, a `localeCompare`
on hex, a sort by a precomputed distance. Those are not counted, and none were looked for.

## The count

322 lines match in 53 files: 296 matches in 39 kernel files,
53 in 13 bridge files, 1 in `std/`. A line that matches
two patterns is counted under each, so the 350 matches sit on 322 lines.

The seven patterns, as the scan applies them to code outside comments:

| column | matches |
|---|---|
| XOR | a single `^` |
| clz | `clz264`, `clz64`, `clz32`, `_clz(` |
| stratum | `stratum`, `STRATA_GROUPS`, `groupOf(` |
| region byte | `extractS2Prefix`, `s2PrefixOfHex`, `.slice(0, 2)`, `regionOf`, a shift by 248, 250 or 256 bits |
| region rule | `sameRegion`, `_roleRegionOk`, `_regionIneligible`, `_regionRoles`, `_assertRegionPopulated`, `_regionSeen` |
| fold at mint | `canonicalRegion`, `resolveRegion`, `FOLD_OVERRIDES`, `MAJORS`, `regionCode(` |
| 0xFF | the literal `0xff`, `BRIDGE_REGION`, `isBridgeRegion` |

Of the 155 XOR lines, 103 also name something id-like (topic, node id, self,
target, peer, key, root) and 52 do not. That split is a word match, not a
reading.

### Kernel, `src/`

| file | XOR | clz | stratum | region byte | region rule | fold at mint | 0xFF | hits |
|---|---|---|---|---|---|---|---|---|
| `dht/AxonaPeer.js` | 56 | 13 | 27 | 10 | 8 |  |  | 114 |
| `utils/hexid.js` | 9 | 4 |  | 4 |  |  |  | 17 |
| `pubsub/regionRoles.js` |  |  |  | 6 | 9 |  |  | 15 |
| `utils/region-names.js` | 2 |  |  |  |  | 13 |  | 15 |
| `pubsub/rootElection.js` | 11 |  |  |  | 2 |  |  | 13 |
| `pubsub/AxonaManager.js` | 7 |  |  |  | 4 |  |  | 11 |
| `pubsub/rootClaim.js` | 5 |  |  |  | 6 |  |  | 11 |
| `dht/DHTNode.js` | 3 | 4 | 2 |  |  |  |  | 9 |
| `dht/NeuronNode.js` | 5 |  | 4 |  |  |  |  | 9 |
| `pubsub/wireHandlers.js` | 1 |  |  |  | 8 |  |  | 9 |
| `pubsub/repairPlane.js` | 2 |  |  |  | 6 |  |  | 8 |
| `transport/web/index.js` | 5 |  |  | 2 |  |  |  | 7 |
| `utils/geo.js` | 1 | 2 |  | 4 |  |  |  | 7 |
| `index.js` |  | 1 |  | 2 |  | 3 |  | 6 |
| `pubsub/post.js` | 1 |  |  |  |  | 3 |  | 4 |
| `pubsub/writeFlight.js` | 2 |  |  |  | 2 |  |  | 4 |
| `identity/index.js` |  |  |  |  |  | 3 |  | 3 |
| `identity/nodeid.js` |  |  |  |  |  | 3 |  | 3 |
| `transport/web/mesh.js` | 2 |  |  | 1 |  |  |  | 3 |
| `utils/s2.js` | 2 |  |  |  |  |  | 1 | 3 |
| `bridgeDirectory.js` | 2 |  |  |  |  |  |  | 2 |
| `dht/Synapse.js` |  |  | 2 |  |  |  |  | 2 |
| `dht/attemptGuard.js` | 2 |  |  |  |  |  |  | 2 |
| `pubsub/mergeMachine.js` | 1 |  |  |  | 1 |  |  | 2 |
| `pubsub/metrics.js` | 1 |  |  | 1 |  |  |  | 2 |
| `pubsub/syncEngine.js` |  |  |  |  | 2 |  |  | 2 |
| `bridgeReturn.js` | 1 |  |  |  |  |  |  | 1 |
| `dht/AxonaDomain.js` |  |  | 1 |  |  |  |  | 1 |
| `dht/presence.js` | 1 |  |  |  |  |  |  | 1 |
| `pubsub/ackProof.js` | 1 |  |  |  |  |  |  | 1 |
| `pubsub/handoffBinding.js` | 1 |  |  |  |  |  |  | 1 |
| `pubsub/ids.js` | 1 |  |  |  |  |  |  | 1 |
| `pubsub/signedExpiry.js` | 1 |  |  |  |  |  |  | 1 |
| `transport/handshake-auth.js` | 1 |  |  |  |  |  |  | 1 |
| `transport/handshake.js` | 1 |  |  |  |  |  |  | 1 |
| `transport/node/index.js` | 1 |  |  |  |  |  |  | 1 |
| `transport/web/composite.js` | 1 |  |  |  |  |  |  | 1 |
| `transport/web/graduated_sample.js` | 1 |  |  |  |  |  |  | 1 |
| `transport/wire.js` | 1 |  |  |  |  |  |  | 1 |
| **total, 39 files** | **132** | **24** | **36** | **30** | **48** | **25** | **1** | **296** |

### Bridge, `src/`

| file | XOR | clz | stratum | region byte | region rule | fold at mint | 0xFF | hits |
|---|---|---|---|---|---|---|---|---|
| `bridge_axona_node.js` | 6 | 6 | 6 |  |  |  |  | 18 |
| `identity.js` |  |  |  | 1 |  |  | 6 | 7 |
| `mesh_sample.js` | 3 |  |  |  |  |  | 3 | 6 |
| `anchor_select.js` | 1 |  |  | 3 |  |  |  | 4 |
| `bridge_directory.js` | 1 |  |  |  |  | 3 |  | 4 |
| `server.js` | 3 |  |  | 1 |  |  |  | 4 |
| `bridge_engine.js` | 1 |  | 1 |  |  |  |  | 2 |
| `graduated_registry.js` | 2 |  |  |  |  |  |  | 2 |
| `socket_bootstrap.js` | 2 |  |  |  |  |  |  | 2 |
| `directory_feed.js` | 1 |  |  |  |  |  |  | 1 |
| `door_reserve.js` | 1 |  |  |  |  |  |  | 1 |
| `fill_arming.js` | 1 |  |  |  |  |  |  | 1 |
| `uplink.js` | 1 |  |  |  |  |  |  | 1 |
| **total, 13 files** | **23** | **6** | **7** | **5** | **0** | **3** | **9** | **53** |

### Kernel, `std/`

| file | XOR | clz | stratum | region byte | region rule | fold at mint | 0xFF | hits |
|---|---|---|---|---|---|---|---|---|
| `chunk.js` |  |  |  |  |  |  | 1 | 1 |
| **total, 1 files** | **0** | **0** | **0** | **0** | **0** | **0** | **1** | **1** |

## What the count says

- **One file holds a third of it.** `dht/AxonaPeer.js` has 114 of the 350 matches.
- **The bridge is not small.** 13 files, 53 matches, and its embedded node
  (`bridge_axona_node.js`) computes distance and strata on its own, apart from the kernel.
- **The region rule is already narrow.** Its 48 matches are matches on
  six names. Those are the easiest to move to one helper.
- **v0.1's number was low by about a factor of three**, counted in lines: 105 then,
  322 now, with a wider pattern list and the bridge included.

## What would make this wrong

- A comparison the seven patterns do not see. The fence, when it exists, must be written
  from a read of the code, not from this list.
- A helper that hides many sites behind one name. `utils/hexid.js` is one file here and
  is called from many; changing it changes every caller at once, for better or worse.
- The scan drops a whole line that starts with `//` or `*` and cuts a line at a trailing
  `//`. Code after a `//` inside a string would be lost. None was looked for.

## The lines

Every matching line, with file, line number and pattern, is in
`Region-Map-Site-Inventory-v0.1-lines.md` beside this file.

## Next

1. Read the 322 lines and sort each into one of three bins. That is the real
   inventory, and it is the input to `utils/regionMap.js` and to the fence's allowlist.
2. Region Map v0.3, which is owed, takes the count from here.
