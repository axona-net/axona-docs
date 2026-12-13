# Region Map v0.5 — which regions are merged, and how the answer changes without a flag day

> **SUPERSEDED 2026-12-13 by `Region-Map-v0.6.md`.** §5 and §6 returned by Aster `af08e29d` and Orion `fb6389cd`.

**Status:** design for council review. Nothing here is built. **Date:** 2026-12-13.
**Supersedes** v0.4 (`025845b`). **Reviews answered:** Aster `5d0b8022` (three items) and
Orion `4ff731bf` (three breaks). Both returned v0.4's §5 and §6 and left §1 to §4 standing.
**Counted against:** `Region-Map-Site-Inventory-v0.2.md` with its 2026-12-13 addendum, a
scan of kernel 4.172.0 and bridge 2.207.0.
**Asked by David, 2026-12-11:** "I want to generalize this so we can specify which regions
are merged and how ... including maintaining the bridges at 0xFF, but mapping every other
node as if it were folded into 0x89." And: "this map will change as the population does. We
need to figure out a way to update the region map without triggering a flag day - though
this first one is required."

## The question

Which nodes may serve a topic, and what happens to the topic when that answer changes?

v0.4 gave every state of a topic's move an owner, and let the new root ask the old one
"are you root?" when it was unsure. Both reviewers asked what the answer proves. Root of
WHICH round? And a second question under the first: when an old root plants a signpost
for a topic it still holds, what proves it is the one that holds it?

## What this is NOT

It is NOT a change to the wire format of an id: 8 bits of cell, then the hash.
It is NOT a change to how a bridge is addressed. Bridges stay at 0xFF and no map moves them.
It is NOT a routing wall. Region is an optimization; a message still takes the best route.
It does NOT change the id of any topic that exists today, stored or re-derived.
It does NOT add a second transfer mechanism. A topic moves by the merge the kernel has.
It does NOT make a map change free. A map change moves roots.
It does NOT let a detour create a root. A walk that went around a hop may find a topic; it may not found one.
It does NOT treat silence as an answer. A question that times out has an UNKNOWN outcome.

## What v0.4 got wrong

Each row was found by a reviewer. The last column says who has read the source.

| v0.4 said | What is true | Read by |
|---|---|---|
| W asks L "are you root for this topic?" at `tS + R`, and also when a bare walk ends at W while its record is `acked` | The early ask races L's own flip. W's acknowledgment is on the wire, a walk lands, W asks, L has not seen the acknowledgment and says yes, W discards. Then the acknowledgment arrives, L flips, and its completing SUB finds no record at W (`mergeMachine.js:962`). Neither is root for L's whole 300 s hold | Orion, me (the `:962` branch) |
| A signed "yes" or "no" settles it | It does not say which round. It cannot tell a flip from an abort, from a later round, or from a restart that lost the record | Aster |
| W's `epoch = max(known, loserEpoch) + 1` makes W's claim the later one | Every promotion mints known + 1 (`rootClaim.js:349`, `:501`). L re-promoting after its hold mints the same number. What does order them is the role-group test, which `claimWins` applies BEFORE epoch (`rootClaim.js:299` to `:302`) | Aster, Orion, me |
| A cold reader's walk ends at P and P forwards it | The reader never sends a frame. `pub`, `sub` and `pull` first run `_assertRegionPopulated` (`AxonaPeer.js:4570`, `:4804`, `:5236`, `:5306`), which walks toward the topic, finds no answering node in the topic's region, and throws `REGION_UNPOPULATED` at the caller (`:5006`) | Orion, me |
| The `held` record is signed by L | Every node has a key. Signed by whom is not the question. The question is what makes the signer the topic's custodian | Aster, Orion |
| A forward that comes back means L is gone, and P drops the record | It means one attempt failed. A path can be down for a minute | Aster |
| A pull "needs a fourth caller" of the hold intercept | `_onPull` has its own shape: a cache-hit answer first, then a terminus that answers null (`wireHandlers.js:1927` to `:1954`). It needs its own rule and its own test | Aster, Orion, me |
| L keeps the topic and nothing else changes at L | After the old map retires L is outside the topic's group, and the role rule that picks backups skips every candidate outside the group (`_roleRegionOk`, at `repairPlane.js:1041`, `:1312`, `:1436`). L would hold the topic with NO backup | Orion, me |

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
`outcomeUnknown` is open question 7.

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
3. **Seal.** L cuts and sends one sealed manifest: round id (`corr`), generation, an
   ordered final position, the deletions L holds, a hash.
4. **Acknowledge.** W acknowledges that manifest by its hash and holds it as `acked`.
5. **Flip.** L records W as the accepted winner and demotes itself
   (`mergeMachine.js:924`, `:925`). From this line L is not root.
6. **Complete.** L's next SUB to W carries the merge block
   `{ corr, winner, winnerEpoch, loserEpoch, hash }` (`:950`). W checks every field
   against its `acked` record and is promoted (`:957` to `:970`). W answers
   `MERGE_CLOSED`.

Between 5 and 6 the topic has no root. That gap is one message long when both machines
are up.

**THE ROUND is the unit of every question and every answer.** A round is named by
`{ mapDigest, corr, gen, hash }`: the map it ran under, its id, its generation, and the
hash of its sealed manifest. Nothing in this section is asked or answered about "the
topic".

| State | L is | W holds | The authority is | L stops | W stops |
|---|---|---|---|---|---|
| **Pre-seal** (steps 1, 2) | root | pages, unsealed | L's cache | The topic falls to L's backups, as with no merge. W's pull times out and is discarded | L opens a new round with a new generation |
| **Sealed** (3, 4) | root | the sealed manifest, `acked` | L's cache; W's manifest is a copy | W asks about THE ROUND at `tS + R` and hears nothing: UNKNOWN (below) | L's lease runs out, it aborts the round and stays root |
| **Stepped down** (after 5, before 6) | demoted, holding toward W | the sealed manifest, `acked` | THE SEALED MANIFEST of that round | W asks at `tS + R` and hears nothing: UNKNOWN | L's hold toward W runs its clock, then L is root again over the export it kept pinned |
| **Completed** (after 6) | child of W | root | W's cache | nothing to recover | the topic falls to W's backups, as with no merge |

Four rules. The first exists in the code. The rest are NEW.

- **L keeps what it exported until W closes.** The code pins the export at L as W's
  child and puts the merge block on every SUB until `MERGE_CLOSED`. A lost completing
  SUB is re-sent. L's hold toward an accepted winner lasts `STEPDOWN_HOLD_MS`, 300 s by
  default (`AxonaManager.js:377`).
- **NEW: L says it flipped.** With its completing SUB, L sends W a direct
  `MERGE_COMMITTED` carrying the round. Either message promotes W.
- **NEW: W asks about the round, once, and only at `tS + R`.** NOT on a bare walk; that
  was the race. `R` is set so that `R >= A + margin`, where `A` is L's commit lease: by
  the time W asks, L can no longer be about to flip. Until then W does what it does
  today while staged: it forwards a SUB and parks a write.
- **NEW: L decides BEFORE it answers, and the answer names the round.** L's answer is
  signed and is one of three:
  - `committed` for this round: L flipped. W is promoted.
  - `aborted` for this round: L did not flip and never will. If L finds the round still
    open when the question arrives, it ABORTS IT FIRST, which records the round as
    closed (`_mergeCloseCorr`, `mergeMachine.js:191`), and only then answers. L cannot
    say "discard" and commit afterwards.
  - `unknown-round`: L has no record of it. That is a restart, or a later round. W
    treats it as UNKNOWN.

**UNKNOWN is its own outcome.** No answer, an answer for another round, or
`unknown-round`: W knows nothing about L. v0.4 had W promote itself on silence. That is
a policy, it can make two writers, and it is not mine to choose. So it is stated twice.

- **(i) Safety first.** On UNKNOWN W keeps its manifest and stays staged, serving
  nothing, until L's hold must have run out (`tS + R + STEPDOWN_HOLD_MS`). Then it walks
  for the topic under both maps. If the walk finds a root, W discards. If it finds
  none, W is promoted. Cost: a topic whose L died between steps 5 and 6 has no root for
  up to about `R` plus 300 s.
- **(ii) Availability first.** On UNKNOWN W is promoted at once, as a PROVISIONAL root.
  It serves and takes writes. If L was alive behind a partition, L becomes root again
  when its hold runs out, and there are two writers. When they meet, the ordinary
  dual-root merge runs between them and the union of both caches and both deletion
  sets is the result: a message id is content-derived, so a write taken by both is one
  message, and a deletion on either side deletes. WHO wins that merge is not decided by
  epoch, which can tie. It is decided by the role-group test that `claimWins` already
  applies first: W is in the topic's group under the new map and L is not, so W wins.

**(i) or (ii) is David's.** Orion argues for (ii). Aster asks that (ii), if chosen, be
written down as provisional authority with its reconciliation. It is, above.

Roles live in memory. If L AND W both restart inside the gap, neither has a record of
the round. The topic then stands where any topic stands when its root dies: L's
backups, chosen before the move, hold the cache, and the two-map probe of a newborn
root finds them.

**Writes in flight.** A write that reaches L after the seal is forwarded to W. Today W
bounces it and it is dropped (`merge-stage-return`, `mergeMachine.js:560`). Instead W
PARKS it.

- The queue belongs to ONE round, and frames for any other round are refused.
- It lives only while W's record is sealing or `acked`. It ends when the record ends.
- It is bounded. Orion proposes 16 writes or 256 KiB per round. Neither is measured.
- On promotion W stamps the parked writes in arrival order and acknowledges each.
- On overflow, on expiry, on a restart of W, on `aborted`, W drops what is parked
  WITHOUT acknowledging it and logs `merge-stage-park-dropped` with the count. The
  publisher's flight sees no acknowledgment and retries against whichever node is
  root; if its retries run out it is told `outcomeUnknown`.

Checks, each with publish and delete traffic running, each ending with every accepted
write present once and every retained deletion still a deletion:

1. L stops before the seal. 2. W stops before the seal.
3. L stops after the acknowledgment and before the flip.
4. L stops after the flip and before its completing SUB leaves.
5. W stops after the flip and before it is promoted.
6. The completing SUB and `MERGE_COMMITTED` are both lost; L stays up; W asks and is
   told `committed`.
7. Orion's race: a walk lands at W in the instant after its acknowledgment leaves. W
   does not ask. L flips. W is promoted by the completing SUB.
8. W asks while L's round is still open. L aborts it, answers `aborted`, and a late
   acknowledgment for that round changes nothing at L.
9. BOTH restart inside the gap. 10. The partition outlasts L's hold (under (ii): two
   writers, then one, with both sides' writes and deletions).
11. The park queue overflows. 12. W restarts with writes parked.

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

The map carries the time, and every node reads the same one:

```text
retireAt = activation + windowMs + graceMs
```

`graceMs` is a signed field of the map. Until `retireAt` every node keeps the old map
live, and every newborn root probes under both. `activation(v+1) >= retireAt(v)`,
checked by the validator with no state (§8).

That fixes WHEN. The case left is a topic whose transfer has not finished at `retireAt`
because its new group has no node that may serve it. L still holds it.

**L is marked, and keeps its backups.** A role whose transfer is held carries
`cutoverHeld: { originVersion, originDigest }`. While the mark stands, L is exempt from
the role rule for THAT topic, and it keeps choosing and feeding backups by the ORIGIN
map's groups. Without the mark the rule that skips out-of-group candidates
(`_roleRegionOk`) would leave L alone with the topic after `retireAt`. If L dies, one
of those backups is promoted the ordinary way, inherits the mark, and takes over the
signpost.

**A held topic leaves a signpost where the new map looks for it.** A walk for the topic
under the new map ends at the node whose routing id is closest, though the group is
empty. Call it P. L plants a `held` record at P.

Two different things have to be proved, and v0.4 ran them together.

**Custody: that the planter is the topic's holder.** P accepts a `held` record only if
ALL of these hold:

1. P is itself not eligible to serve the topic under the live map. If P IS eligible,
   the group is not empty: P refuses the record, and L's ordinary cutover hands P the
   topic.
2. The signature is by the key that matches `holderId`.
3. `originDigest` names a map P has verified, an ancestor of the live one, and under
   THAT map the holder is in the topic's group. Only a node that could have been the
   topic's root before the change can claim to hold it.
4. The record carries evidence the topic existed before `retireAt(origin)`: its root
   epoch and the signed header of one stored message or deletion for that topic, dated
   before it. This is what stops a stranger inventing held topics in an empty group
   after the fact.
5. `exp - now <= HELD_LEASE_MAX_MS`. Orion proposes 150 s, 2.5 renewal periods.
6. P's caps are not exceeded: a bound on `held` records in all, and one per holder.

A record is ORDERED by `(originVersion, epoch, seq)`. A higher one from a valid holder
supersedes. A holder may withdraw its record with a signed withdrawal.

**Reachability: that a frame sent toward L arrives.** The record does not prove this,
and nothing P holds can.

- P forwards a SUB, a PUB, a KILL and a PULL for the topic to L, pinned. A verified,
  unexpired `held` record stands in for the live-channel-or-beacon test the hold's
  forward applies today.
- A forward that fails or comes back fails THAT request. The caller is told the topic
  is unavailable, which is not the same as empty. **P keeps the record.** It goes only
  on expiry, withdrawal or supersession.
- A cold PULL is its own path. Today a terminus with no role answers null
  (`wireHandlers.js:1952`), and null reads as "no history". With a `held` record P
  forwards the PULL to L. If the forward fails, P answers `unavailable`, never null.
- Once L answers a forwarded SUB, the subscriber can pin to L and renew there, and P
  drops out of the steady state. In the kernel today that pin is the attach echo
  (`wireHandlers.js:437`), which is OFF by default (`ATTACH_ECHO`,
  `AxonaManager.js:411`). So with defaults every renewal goes through P and P's
  256-entry forward table. That table is not sized for this, and the design does not
  lean on it: `held` forwards get their own bounded ledger.

**The caller has to be let through.** Today a reader outside the empty group never
sends a frame: `_assertRegionPopulated` walks toward the topic, sees no answering node
in the topic's region, and throws at the caller. So the walk's terminal reply from P
carries `heldSignpost: true` when P holds a valid record for THAT topic, and the check
passes for that topic alone. It does not mark the group as populated; the `_regionSeen`
entry for the empty group stays `found: false`.

**If P leaves,** the next walk ends at a node with no record. L's next renewal walks
under the new map, finds the new P, and plants again. v0.4 promised a gap of "one
renewal period". That was a guess. It depends on how fast the new P has the map and
how often the closest node outside an empty group changes, and neither is measured.

With all of that written, the choice for David is:

- **(a) L renews for as long as the topic lives.** No cap, no signer needed.
- **(b) L renews for at most `MAX_HOLD_MS`**, 24 h in Orion's proposal, the life of a
  message in a root's cache.
- **(c) The signers fold the empty group back** in the next map, which makes W equal L.
  This can sit beside (a) or (b).

**Before signing,** every group in a map has live relays. Checked by the signers; the
validator cannot see it. This is what keeps the signpost rare.

Fixtures (Aster's, extended):

- A group empties after signing. Past `retireAt`, and again after the next map
  activates, a reader that has never seen the topic does a cold PULL, a scoped read and
  a replay, with a publisher still writing and L one renewal behind. It gets the
  history and the new writes.
- The same reader while the path from P to L is down for 30 s: it is told
  `unavailable`, P still holds the record, and the next attempt succeeds.
- P is replaced by a closer node: the time until the new P serves is MEASURED.
- A stranger plants `held` for a topic it never rooted, and for a topic that never
  existed. Both are refused, by rule 3 and rule 4.
- An empty topic that has never held a message returns "empty", and a held topic whose
  L cannot be reached returns "unavailable". The two answers differ on the wire.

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

New since v0.3's list: the `detoured` stamp and the `walk-incomplete` answer;
`MERGE_COMMITTED`; the round question and its three answers; the park queue; `graceMs`
and the validator's rule; the `cutoverHeld` mark; the `held` record, its six acceptance
rules, its own forward ledger, the forwarded PULL and the `unavailable` answer; the
`heldSignpost` flag on a walk's terminal reply.

## What must be measured before a window is chosen

1. **Fleet clock spread**, for `MAX_SKEW`.
2. **Merge under load:** three hosts on testnet, publishers running, every root and both
   backups of a topic outside its new group, with the twelve checks of §5.
3. **Transfer backlog** at the cap of open transfers per node, and the park queue's high
   mark in the same run.
4. **How often a hop answers `map-unknown` twice** in the hour after an announce, with
   laptops in the fleet.
5. **How often `_evictAndReplace` runs** on production, and how many of its replacements
   advance the lookup that called it.
6. **Re-plant delay:** from the moment P changes to the moment the new P forwards, over
   real churn and during map adoption.
7. **Load at P** with many held topics and the attach echo off: forwards per second, and
   the ledger's high mark.

## What I verified and what I took on a reviewer's word

Read in source by me on 2026-12-13, kernel 4.172.0: `claimWins` testing the role group
before epoch (`rootClaim.js:299`); both epoch mints (`:349`, `:501`); `_mergeCloseCorr`
(`mergeMachine.js:191`); the flip and the completion (`:920` to `:972`), including the
branch that logs `merge-stale` when no `acked` record is found; `_assertRegionPopulated`
whole (`AxonaPeer.js:4998` to `:5085`) and its four callers; `_onPull`
(`wireHandlers.js:1927` to `:1954`); the attach echo and its default; every caller of
`_roleRegionOk` and `_regionIneligible`.

Two citations in the reviews did not land where they pointed, and the findings stand
anyway:

- Orion names `_regionFilter` (`regionRoles.js:115`) as what strips L's backups. That
  function has NO caller in `src/`. The skipping is done by `_roleRegionOk` at the
  backup-selection sites listed above.
- Orion says L's attach echo pins the subscriber to L so renewals bypass P. It does when
  the flag is on. Its default is off.

Taken on Orion's read, not traced by me: the exact timing of his race (the 100, 105 and
115 ms trace); that `_stagingIntercept` forwards a SUB and parks a write while staged;
`_stageEnd` deleting W's role when the stage created it; `pubkeyMatchesNodeId`.

Taken from Aster's read: that a `held` forward's return or timeout cannot establish
departure. I agree with it on the code I read: `hold-reentry` fires on any return.

Carried from v0.4 and not re-read today: everything listed there.

## Open questions

1. **§5: (i) safety first or (ii) availability first on an UNKNOWN outcome.** David's.
2. **§6: (a), (b), and whether (c) beside either.** David's.
3. Who holds the n keys, and what k is. David's.
4. A node at sea shows its ocean cell in its node id. David's, under the
   publisher-location rule.
5. The park queue's bound, `HELD_LEASE_MAX_MS`, and P's caps. All proposals.
6. `MAX_SKEW`, `windowMs`, `graceMs`, `R`'s margin over `A`, and the transfer cap wait on
   the measurements.
7. How long a walk may keep ending `walk-incomplete` before the publisher is told
   `outcomeUnknown`.
8. Rule 4's evidence. A signed message header proves the topic held something once. Is
   that enough, and what does an EMPTY topic that someone is subscribed to carry?

## What would make this wrong

- If `R` cannot be set above L's lease with margin on a slow link, W's one question can
  still arrive while L may flip. Rule "abort before answering" is what holds then, and
  it has to be atomic at L.
- If the decision L "persists" lives only in memory, a restart of L between deciding and
  answering loses it, and W hears `unknown-round`. That is safe under (i) and makes two
  writers under (ii). The design says UNKNOWN; it does not make the decision durable
  across a restart, because roles are not durable today.
- If rule 3 is too strict, a legitimate holder that itself moved cells is refused. If it
  is too loose, any node in the old group can claim any topic of that group. Rule 4 is
  what narrows it, and open question 8 is where it is thin.
- If P changes often, a held topic is unavailable each time until the re-plant. Not
  measured.
- If a hop can answer `map-unknown` twice at will, it can deny a new topic its root for
  as long as walks pass through it. It cannot split an existing topic.
- If a fork happens in practice, §3 leaves two halves of the fleet refusing each other's
  walks until a signer acts. That is safe and it is not available.
- If retention under both maps exceeds a node's peer cap during the overlap, §4 evicts
  peers the node needs under one of them. Not measured.
