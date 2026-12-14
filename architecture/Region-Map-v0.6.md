# Region Map v0.6 — which regions are merged, and how the answer changes without a flag day

> **SUPERSEDED 2026-12-14 by `Region-Map-v0.7.md`.** §5 coverage and §6 custody returned by Aster `f4d2dea1` and Orion `efafbb2c`.

**Status:** design for council review. Nothing here is built. **Date:** 2026-12-13.
**Supersedes** v0.5 (`1995456`). **Reviews answered:** Aster `af08e29d` (three items) and
Orion `fb6389cd` (three items). Both returned v0.5's §5 and §6.
**Counted against:** `Region-Map-Site-Inventory-v0.2.md` with its 2026-12-13 addendum, a
scan of kernel 4.172.0 and bridge 2.207.0.
**Asked by David, 2026-12-11:** "I want to generalize this so we can specify which regions
are merged and how ... including maintaining the bridges at 0xFF, but mapping every other
node as if it were folded into 0x89." And: "this map will change as the population does. We
need to figure out a way to update the region map without triggering a flag day - though
this first one is required."

## The question

Which nodes may serve a topic, and what happens to the topic when that answer changes?

v0.5 offered David two policies for the moment a new root cannot learn what the old root
did, and called one of them "safety first". Both reviewers showed it was not safe. It
could still make two writers. And in one case it threw away the only complete copy of
the topic. So what, in this design, is NEVER discarded, and who may speak for a topic
when its root cannot?

## What this is NOT

It is NOT a change to the wire format of an id: 8 bits of cell, then the hash.
It is NOT a change to how a bridge is addressed. Bridges stay at 0xFF and no map moves them.
It is NOT a routing wall. Region is an optimization; a message still takes the best route.
It does NOT change the id of any topic that exists today, stored or re-derived.
It does NOT add a second transfer mechanism. A topic moves by the merge the kernel has.
It does NOT make a map change free. A map change moves roots.
It does NOT let a detour create a root. A walk that went around a hop may find a topic; it may not found one.
It does NOT treat silence as an answer. A question that times out has an UNKNOWN outcome.
It does NOT promise a single writer across a partition. No rule here can, and §5 says which rule comes closest and what it costs.
It does NOT take a node's word for its own rank. A claim is ordered by what others can check.

## What v0.5 got wrong

Each row was found by a reviewer. The last column says who has read the source.

| v0.5 said | What is true | Read by |
|---|---|---|
| Policy (i), "safety first": after L's hold must have run out, W walks both maps and is promoted only if it finds no root | A partition hides L from W's walk while L is still taking writes. L's hold is not a write fence, and if L never flipped the hold never started. So (i) is delayed promotion and can make two writers the same as (ii) | Aster |
| Under (i), "if the walk finds a root, W discards" | L sealed its final delta into W and then died. One of L's backups, promoted, never received that delta. W finds that backup as root and DISCARDS the only copy of the accepted writes | Orion |
| L "aborts first" by `_mergeCloseCorr` | That function only closes the round's id. The merge gate stays set and the deferred pins stay held. The full abort is `_mergeAbort` (`mergeMachine.js:166`), which unpins, closes the id, clears the candidate and clears the gate | Orion, me |
| L can answer `committed` for the round | Once the round's record is deleted, by `MERGE_CLOSED` or by the sweep, L has nothing to answer from | Orion |
| The decision is "recorded before the answer"; a restart is `unknown-round` | Aster meant crash-safe. An in-memory set proves nothing after a restart. Either the decision is recoverable from somewhere, or the design must say what coverage a flip requires | Aster |
| Rule 4: a signed message header dated before the map retired proves the topic existed | The date in a message is signed by its AUTHOR (`envelope.js:126`, `:135`). Anyone can make a key today and sign a message dated last month | Orion, me |
| Records are ordered by `(originVersion, epoch, seq)` | The epoch is the claimant's own number. Any node in the old group that has read one message of the topic can claim epoch 999999 and take the topic's traffic at P | Orion |
| Rules 3 and 4 show the planter is the holder | They show it COULD have been, and that the topic existed. Nothing ties this signer to custody of this topic | Aster |
| With the attach echo off, every renewal goes through P | A cold first SUB is answered with the attach echo whatever the flag says (Orion's read of `wireHandlers.js:462`; I have not traced it). Only a re-homing subscriber depends on the flag | Orion |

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
   NEW in v0.6: L also waits here until a backup of its own holds the same snapshot
   (coverage, below).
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
| **Sealed** (3, 4) | root | the sealed manifest, `acked` | L's cache; W's manifest is a copy | W asks L and the covering backup at `tS + R`; no signed answer is UNKNOWN (below) | L's lease runs out, it aborts the round and stays root |
| **Stepped down** (after 5, before 6) | demoted, holding toward W | the sealed manifest, `acked` | THE SEALED MANIFEST of that round, also held by the covering backup | The covering backup answers `committed`; W is promoted. UNCOVERED: UNKNOWN | L's hold toward W runs its clock, then L is root again over the export it kept pinned |
| **Completed** (after 6) | child of W | root | W's cache | nothing to recover | the topic falls to W's backups, as with no merge |

Four rules. The first exists in the code. The rest are NEW.

- **L keeps what it exported until W closes.** The code pins the export at L as W's
  child and puts the merge block on every SUB until `MERGE_CLOSED`. A lost completing
  SUB is re-sent. L's hold toward an accepted winner lasts `STEPDOWN_HOLD_MS`, 300 s by
  default (`AxonaManager.js:377`).
- **NEW: L says it flipped.** With its completing SUB, L sends W a direct
  `MERGE_COMMITTED` carrying the round. Either message promotes W.
- **NEW: W asks about the round, once, and only at `tS + R`.** `R >= A + margin`, where
  `A` is L's commit lease. Until then W forwards a SUB and parks a write.
- **NEW: the answer names the round and comes from a record.** Three signed answers:
  - `committed`: L flipped. L keeps a small bounded map of committed rounds,
    `corr -> { mapDigest, gen, hash, at }`, written at the flip, so it can still say so
    after the round's working record is gone.
  - `aborted`: L did not flip and never will. If the round is still open when the
    question arrives, L runs the FULL abort first (`_mergeAbort`: unpin, close the id,
    clear the candidate, clear the gate) and only then answers.
  - `unknown-round`: no record. W treats it as UNKNOWN.

**A SEALED MANIFEST IS NEVER DISCARDED ON A GUESS.** v0.5 let W drop it on finding some
other root. The manifest holds L's final delta, and it may be the only copy. W lets go
of it in exactly two ways: L answers `aborted` for that round, signed; or W hands it to
whichever node is root, through the ordinary merge, and that node acknowledges the
manifest's hash.

**Who can answer when L cannot: coverage before the flip.** Roles live in memory, and
this design does not add a disk journal. It asks for a second holder instead.

- Before L flips, one of L's backups under the ORIGIN map holds the sealed snapshot at
  L's high-water AND the round's record. The kernel has this gate today for one case:
  when the winner is an app process, L waits for a second holder
  (`mergeMachine.js:898`, `_secondHolderCurrent`). v0.6 applies it to every map-cutover
  round.
- After the flip L sends that backup the decision. So the round question has two nodes
  that can answer `committed` or `aborted`, and W asks both.
- If L is the only node of its group, there is no backup to hold anything. The round is
  marked UNCOVERED in the seal, W knows it, and the row for it below is the weakest in
  this section.

**UNKNOWN: neither L nor its covering backup gives a signed answer for the round.** What
W does then is a policy, and BOTH policies are provisional. No timer makes either one a
single-writer rule, because a partition can outlast any timer.

- **(A) W waits for an authority.** W stays staged and serves nothing. It is promoted
  only on a signed `committed`. Meanwhile the topic is whatever the origin side makes
  of it: if L is dead, L's backup is promoted the ordinary way and is the writer. W
  then OFFERS its manifest to that root through the merge, so the sealed delta is not
  lost, and the move starts again as a new round. W itself never creates a second
  writer. Cost: on an UNCOVERED round with L gone, nobody can answer, and the topic has
  no root until L returns or a person acts.
- **(B) W is promoted at `tS + R`, provisionally.** It serves and takes writes at once.
  If L, or L's backup, is alive on the far side of a partition, there are two writers
  until they meet. When they meet the ordinary merge runs and the result is the union
  of both caches and both deletion sets: a message id is content-derived, so a write
  both took is one message, and a deletion on either side deletes.

  Who wins that merge must not depend on which side asks. Both claims are ranked under
  ONE map, the round's. The order is the one `claimWins` has: the topic's group first
  (`rootClaim.js:299`), then epoch, then closeness, then the true id. When both roots
  are in the topic's new group, the first test ties and the rest decide. (The group
  test I have read. The rest of the order is Orion's read.)

**DECIDED, David, 2026-12-13: "Go with B."** W is promoted provisionally at `tS + R`.
(A) stays in the text as the road not taken. Orion had recommended (B); Aster had asked
that neither be called safe, and neither is. Three things (B) leans on and that are
NOT yet run: the merge when both roots sit in the topic's new group; deletions across
a two-writer overlap (GH 51 records killed messages returning under churn); and the
coverage gate, which stands under either policy.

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
9. BOTH restart inside the gap. 10. The partition outlasts L's hold (under (B): two
   writers, then one, with both sides' writes and deletions).
11. The park queue overflows. 12. W restarts with writes parked.
13. Orion's loss case: L seals into W and dies; L's backup is promoted without the final
    delta; W's manifest reaches that backup by merge, and every sealed write is present.
14. Both roots end in the topic's new group after a partition; the merge picks the same
    winner from either side.
15. An UNCOVERED round goes UNKNOWN, under (A) and under (B).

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

Two different things have to be proved.

**Custody: that the planter is the topic's holder.** Three facts, each checked by
someone other than the planter.

1. **P is not itself eligible.** If P may serve the topic under the live map, the group
   is not empty. P refuses the record and L's ordinary cutover hands P the topic.
2. **The planter could have been the root.** The signature matches `holderId`.
   `originDigest` names a verified ancestor map under which the holder is in the
   topic's group.
3. **The planter was seen holding it BEFORE the old map retired.** Every held topic
   enters `cutoverHeld` at its cutover, which is at least `graceMs` before
   `retireAt(origin)`. So L plants its first record while the old map is still live,
   and P answers with a signed BIRTH RECEIPT:
   `{ topic, originDigest, holderId, firstSeenAt, seq, pId, pSig }`. L gives the receipt
   to its backups. After `retireAt(origin)`, P accepts a record for a topic only if it
   already holds an entry for it, or the planter shows a receipt chain that reaches
   back to a `firstSeenAt` before retirement. An author's date on a message proves
   nothing and is not asked for. An EMPTY topic with a subscriber carries the same
   receipt as a full one, which answers v0.5's open question.

Three more, on the record itself:

4. `exp - now <= HELD_LEASE_MAX_MS`, and the lease has time left. Orion proposes 150 s.
5. P's caps hold: a bound on records in all, and one per holder.
6. **Rank is by closeness under the origin map, never by a number the claimant
   supplies.** Among claimants for one topic and one origin version, the node closest
   to the topic wins, which is the rule that elects roots. While a closer holder's
   lease stands, a farther one cannot supersede it whatever epoch it claims. When the
   closer holder's lease lapses, or it signs a withdrawal, the next closest takes over.
   That is how L's backup inherits the signpost.

What this does NOT prove, said plainly. Facts 2 and 3 show a node that could have been
root claimed the topic in time. Fact 6 gives the claim to the closest such node. They
do not show that node holds the topic's messages. A node closer to the topic than L,
in L's old group, can plant first and win at P. That is the same power the kernel gives
it today: a closer node that beacons takes the root by the merge. Aster asks for an
attestation tying the signer to custody of the exact topic and generation. The only
nodes that know L is root are L's backups, which receive its replication. So where L
has a backup, the record carries that backup's countersignature over
`{ topic, holderId, epoch, originDigest, highWater }`, and P checks the backup is in
the topic's origin group. Where L has none, the record says `unattested` and stands on
facts 1 to 6 alone.

**Across a change of P.** The new P holds nothing. It accepts a record only with a
receipt from the previous P, recent (`now - receipt.ts <= 2 x HELD_LEASE_MAX_MS`),
signed by a node that is itself ineligible under the live map and plausibly close to
the topic. The receipt carries the closest holder seen, so a farther claimant cannot
use the turnover to jump the order.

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
- Once L answers a forwarded SUB, the subscriber pins to L and renews there, and P
  drops out of the steady state. By Orion's read a COLD first SUB is always answered
  with the attach echo; a subscriber that was already seated and is re-homing gets it
  only when the flag is on (`wireHandlers.js:437`, off by default). So on a role
  marked `cutoverHeld` the echo is forced. `held` forwards still get their own bounded
  ledger, separate from the hold's 256-entry table.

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
- A stranger makes a key after retirement and signs a message dated before it. Refused:
  there is no receipt.
- A node in the old group reads one message and plants with a huge epoch while L's lease
  stands. Refused: it is farther from the topic than L.
- P is replaced twice inside one lease. The record follows the receipts, and a farther
  claimant that plants at each new P never wins.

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

New since v0.3's list (v0.6 adds the committed-rounds map, the coverage gate, the
birth receipt and the backup's countersignature): the `detoured` stamp and the `walk-incomplete` answer;
`MERGE_COMMITTED`; the round question and its three answers; the park queue; `graceMs`
and the validator's rule; the `cutoverHeld` mark; the `held` record, its six acceptance
rules, its own forward ledger, the forwarded PULL and the `unavailable` answer; the
`heldSignpost` flag on a walk's terminal reply.

## What must be measured before a window is chosen

1. **Fleet clock spread**, for `MAX_SKEW`.
2. **Merge under load:** three hosts on testnet, publishers running, every root and both
   backups of a topic outside its new group, with the checks of §5.
3. **Transfer backlog** at the cap of open transfers per node, and the park queue's high
   mark in the same run.
4. **How often a hop answers `map-unknown` twice** in the hour after an announce.
5. **How often `_evictAndReplace` runs** on production, and how many of its replacements
   advance the lookup that called it.
6. **Re-plant delay:** from the moment P changes to the moment the new P forwards.
7. **Load at P** with many held topics: forwards per second and the ledger's high mark.
8. **How many topics would flip UNCOVERED:** roots that are the only node of their group
   at the moment of a cutover, on the fleet as it stands.
9. **What the coverage gate adds to a move:** the wait for a backup to reach L's
   high-water, per topic, under load.

## What I verified and what I took on a reviewer's word

Read in source by me on 2026-12-13, kernel 4.172.0: `_mergeAbort` whole
(`mergeMachine.js:166` to `:183`), and that `_mergeCloseCorr` alone leaves the gate;
the conditional second-holder gate (`:898`, `this._successorGate && m.ephemeral`); the
sweep that deletes a completed round's record at `MERGE_RETENTION_MS` (`:235`);
`buildEnvelope` signing `ts` with the author's key (`envelope.js:126`, `:135`);
`claimWins` testing the group before anything else (`rootClaim.js:299`).

Taken on Orion's read, not traced by me: the rest of `claimWins`'s order (epoch,
closeness under the map, true id); `_accept` at `wireHandlers.js:462` answering a cold
first SUB with the attach echo regardless of the flag; `_secondHolderCurrent`'s body
(`successorGate.js:96`); that a backup promoted after L's death lacks L's final sealed
delta. That last one is the case the whole "never discarded" rule rests on, and it is
argued from how replication is ordered, not from a run.

Taken from Aster's read: that L's hold is not a write fence and may never start.

Carried from v0.5 and not re-read today: everything listed there.

## Open questions

1. §5's policy is DECIDED: (B), David, 2026-12-13.
2. **§6: (a), (b), and whether (c) beside either.** David's.
3. Who holds the n keys, and what k is. David's.
4. A node at sea shows its ocean cell in its node id. David's, under the
   publisher-location rule.
5. The park queue's bound, `HELD_LEASE_MAX_MS`, and P's caps. All proposals.
6. `MAX_SKEW`, `windowMs`, `graceMs`, `R`'s margin over `A`, and the transfer cap wait on
   the measurements.
7. How long a walk may keep ending `walk-incomplete` before the publisher is told
   `outcomeUnknown`.
8. An UNCOVERED round. Should a root that is the only node of its group be allowed to
   start a move at all, or should the signers be required to keep two nodes in every
   group that holds topics?
9. A disk journal for round decisions would make (A) crash-safe on one node. It is the
   larger change and is NOT proposed here. Is it wanted?

## What would make this wrong

- If a promoted backup CAN hold L's final sealed delta, the "never discarded" rule costs
  a merge that was not needed. That is the cheap way to be wrong.
- If the coverage gate cannot be met quickly under load, every topic's move waits on a
  backup, and a window sized without measurement 9 is too short.
- If many roots are alone in their group, most moves are UNCOVERED and policy (A) is
  mostly "wait for a person". Measurement 8.
- If a node closer to the topic than its root plants a `held` record first, it takes the
  topic's traffic at P without holding its messages. The backup's countersignature is
  what stands against that, and it exists only where L has a backup.
- If P changes faster than receipts chain, a held topic's record is refused at each new
  P until L plants again from nothing, which after retirement it cannot. Then the topic
  is unreachable. The receipt's freshness bound, twice the lease, is a guess.
- If a hop can answer `map-unknown` twice at will, it can deny a new topic its root for
  as long as walks pass through it. It cannot split an existing topic.
- If a fork happens in practice, §3 leaves two halves of the fleet refusing each other's
  walks until a signer acts. That is safe and it is not available.
