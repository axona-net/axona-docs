# Region Map v0.12 — which regions are merged, and how the answer changes without a flag day

**Status:** design for council review. Nothing here is built. **Date:** 2026-12-21.
**Supersedes** v0.11 (`38aadf1`). **Reviews answered:** Aster `059a6ecb` (two items) and
Orion `d04f6051` (three, with source readbacks). Both returned §5 of v0.11. §§1 to 4 and 6
to 9 are v0.11's, unchanged.
**Decided by David, 2026-12-20:** §6's choice is (b) with (c); a root with custody and no
backup stays where it is and looks for a backup; a holder with no heir is reached under
the bounded rule both reviewers wrote (§6). **2026-12-21:** how map changes are approved
is part of the foundation management plan David is writing. Until then approvals do not
change, and a map change ships as a full release when one is required (open question 3).
**Counted against:** `Region-Map-Site-Inventory-v0.2.md` with its 2026-12-13 addendum, a
scan of kernel 4.172.0 and bridge 2.207.0. Source reads for v0.8 to v0.12 are on kernel
4.173.0 (`03b9545`).

**What changed from v0.11:**

| v0.11 said | v0.12 says | Asked by |
|---|---|---|
| The backup acks `unionHash` and `covers` | It computes both over what it retains, and signs only on a match | Orion |
| An `aborted-held` round waits for a proof that covers it | W discharges it on its own backup proof; a non-root W probes the live root and hands it on; W takes the root if none exists; a `MAX_HOLD_MS` ceiling turns it into TTL-bounded custody | Orion, Aster |
| Nothing bounds held rounds | A per-topic and per-node budget, reserved before the seal; cutovers wait when it is full | Aster |
| After `PROMOTED`, nothing named who delivers the proof | The serving root retries replication and proof delivery every `RENEW_MS` until each holder answers | Aster |
| A parent's `covers` settles the round | It settles the parent only. Each successor's own export stays pinned until the union for its completion epoch is confirmed | Aster |
| Admission: not discussed | Admission counts only ids W does not hold. Today's code counts shared ids twice (`mergeMachine.js:758` to `:761`) | Orion |

**Asked by David, 2026-12-11:** "I want to generalize this so we can specify which regions
are merged and how ... including maintaining the bridges at 0xFF, but mapping every other
node as if it were folded into 0x89." And: "this map will change as the population does. We
need to figure out a way to update the region map without triggering a flag day - though
this first one is required."

## The question

Which nodes may serve a topic, and what happens to the topic when that answer changes?

v0.6 said a second node would be able to answer for a topic when its root could not. It
then told that node the answer AFTER the root had acted on it. And where a held topic is
looked for, it let a signature and a short distance stand where custody was needed. So
where is a move's decision written down before anyone acts on it, and what must a node
show before a stranger's read or write is sent to it?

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
It does NOT let a signature, a date or a short distance stand in for custody. A node is sent a topic's traffic on what others checked.

## What v0.6 got wrong

Each row was found by a reviewer. The last column says who has read the source.

| v0.6 said | What is true | Read by |
|---|---|---|
| Coverage reuses the second-holder gate (`_secondHolderCurrent`) | That gate is off by default (`AxonaManager.js:434`). With it off no successor is recorded and `_step5Tick` returns at once (`successorGate.js:110`), so a flip that waits on it never wakes and aborts at the lease | Orion, me |
| The gate shows a backup "holds the same snapshot" | It reads a number the backup advertised in its last SUB (`successorGate.js:48` to `:54`): a renewal time and a body high-water. No hash, no deletion set, no round | Aster, Orion, me |
| A backup will be current inside L's lease | The backup's number arrives with its renewal, every 60 s (`constants.js:28`). Orion puts L's commit lease at 10 to 15 s. A topic written to in the last minute would abort at `ack-expired` | Orion |
| "After the flip L sends that backup the decision" | If L stops between the flip and that message, the backup can show the snapshot and cannot say whether L flipped | Aster, Orion |
| An UNCOVERED round may run, and is "the weakest row" | Both reviewers: in a first build a root with custody and no backup keeps the topic | Aster, Orion |
| `claimWins` ends "then closeness, then the true id" | It ends at closeness (`rootClaim.js:311`). Under a map, one key in two merged cells is two ids at one distance, and neither wins | Orion, me |
| The closest claimant in the origin group holds the signpost | Closeness is eligibility. By Orion's figure a key is ground closer to a topic than its root in about 10 ms, and it plants first | Orion, Aster |
| A backup's countersignature attests custody; P checks the backup is in the origin group | A second fresh key in that group countersigns the first. Neither ever held the topic | Orion |
| A new P accepts a receipt from a "plausibly close" previous P | A receipt is a signature and a date. A stranger makes a helper key after retirement and signs a receipt dated before it | Orion |
| Where L has no backup the record is `unattested` and still redirects | The kernel does not let a root with custody stop being root without a completed merge (`rootClaim.js:340` to `:349`). A redirect on the planter's word is weaker than that | Aster, me |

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

### 5. A map change is a merge, sealed, and DECIDED at a second node before the root acts

Each topic's move OPENS at

```text
cutover(topic) = activation + ( sha256(trueTopicId ‖ ":" ‖ version) mod windowMs )
```

The move is the dual-root merge the kernel already runs, given the map as a parameter.
L is the old root and W is the closest eligible node under NEXT. If W is L, nothing
moves.

The steps. Step 5 is NEW in v0.7; the rest are the code as it stands.

1. **Open.** L offers the topic to W. The offer carries `{ version, digest }`, so both
   rank the two claims under one map.
2. **Bulk.** W pulls history in pages. L keeps serving and accepting writes.
3. **Seal.** L cuts and sends one sealed manifest: round id (`corr`), generation, an
   ordered final position, the deletions L holds, a hash. The seal also names B1, the
   backup that will hold the decision.
4. **Acknowledge.** W acknowledges that manifest by its hash and holds it as `acked`.
5. **Cover and decide.** L sends B1 ONE awaited push: the final delta, the deletions,
   and the round's record. B1 answers, signed, with what it kept.
6. **Flip.** L records W as the accepted winner and demotes itself
   (`mergeMachine.js:924`, `:925`). From this line L is not root.
7. **Complete.** L's next SUB to W carries the merge block
   `{ corr, winner, winnerEpoch, loserEpoch, hash }` (`:950`). W checks every field
   against its `acked` record and is promoted (`:957` to `:970`). W answers
   `MERGE_CLOSED`.

Between 6 and 7 the topic has no root. That gap is one message long when both machines
are up.

**THE ROUND is the unit of every question and every answer.** A round is named by
`{ mapDigest, corr, gen, hash }`: the map it ran under, its id, its generation, and the
hash of its sealed manifest. Nothing in this section is asked or answered about "the
topic".

**The decision is written at B1 before L acts on it.** v0.6 flipped first and told the
backup afterwards. A root that stopped between those two lines left a backup that could
show the snapshot and could not say what L had done.

- **Who B1 is.** The first of L's replicas under the ORIGIN map that is not W and not
  on W's host.
- **The push.** It rides the replicate path the kernel has. A `T.REPLICATE` reply
  already tells its sender what was KEPT (`wireHandlers.js:1193` to `:1198`). The push
  carries the bodies of the final delta, the deletions, and
  `round: { mapDigest, corr, gen, hash, winner, winnerEpoch, loserEpoch, state: 'decided' }`.
  Orion's figure for it is one round trip, about 30 ms. That figure is not measured.
- **The answer.** `{ round, retained, delsActive, hash, b1Id, sig }`. L accepts it on
  the test W's own acknowledgment passes today (`mergeMachine.js:885`): every body of
  the manifest held or tombstoned at B1, every deletion of the manifest active at B1,
  the hash equal. Anything less is short and the round aborts.
- **This is NOT the successor gate.** That gate is off by default
  (`AxonaManager.js:434`) and learns a backup's position from SUB renewals a minute
  apart. The push is its own message and waits for its own reply inside L's lease.
- **B1's signed answer IS the decision.** With it in hand L flips, and sends
  `MERGE_COMMITTED` carrying B1's answer to W and to B1. W is promoted by a
  `MERGE_COMMITTED` that carries B1's signature, or by L's completing SUB as today.

What B1 owes a round once it has recorded `decided`:

- It answers `committed` for that round to whoever asks, with its signed answer
  attached. B1 does not know whether L flipped. It does not need to. L was allowed to.
- If L dies, B1 does NOT take the root the ordinary way. It stands where L would stand
  after the flip: it sends W the `MERGE_COMMITTED` itself, holds the snapshot pinned
  toward W, and forwards to W. If W has not
  completed within `STEPDOWN_HOLD_MS`, B1 becomes root over the snapshot, takes the
  next epoch, and marks the round `superseded`.
- It refuses the push for a round it has already closed.

What L owes it:

- **L may not abort alone once the push has left.** If no answer comes by the end of
  the lease, L is IN DOUBT. It takes no writes, which it has been forwarding to W since
  the seal. It keeps the export pinned. It asks B1 about the round.
  - `committed`: L flips, late. The decision stood, so the late flip is the decision
    carried out.
  - `aborted`: B1 never recorded the round. B1 closes the round FIRST, so a push that
    arrives later is refused, and then answers. L runs the full abort (`_mergeAbort`)
    and is root again.
  - silence: L stays in doubt for `STEPDOWN_HOLD_MS`, then is root again over the
    export it kept pinned. This is one of two places a second writer can come from: B1
    recorded, W was promoted on it, and a partition hid both from L. It is the overlap
    policy (B) already accepts, and it heals the same way.

| State | L is | W holds | B1 holds | The authority is | L stops | W stops | B1 stops |
|---|---|---|---|---|---|---|---|
| **Pre-seal** (1, 2) | root | pages, unsealed | ordinary replication | L's cache | The topic falls to L's backups, as with no merge. W's pull is discarded | L opens a new round with a new generation | L names another replica at the seal |
| **Sealed** (3, 4) | root | the manifest, `acked` | ordinary replication | L's cache | B1 is promoted the ordinary way and answers `aborted` for the round. W keeps the manifest in custody; B1 opens a successor round to W | L's lease runs out, L aborts and stays root | L names the next replica, or aborts and stays root |
| **In doubt** (push sent, no answer) | fenced: takes no writes | `acked` | the record, or nothing | B1's record if B1 has one | W asks B1 at `tS + R`. `committed`: W is promoted. `aborted`: B1 is root and opens a successor round to W, which W accepts | L asks B1. `committed`: L flips and holds toward W, the hold runs out, L is root again | L gets silence and is root again after the hold. W gets silence: UNKNOWN |
| **Decided** (B1 answered, L has not flipped) | root for one more line | `acked` | `decided`, and the snapshot | B1's signed answer | B1 answers `committed`. W is promoted. B1 holds toward W | L flips, holds toward W, the hold runs out, L is root again over the export | L holds the signed answer and shows it. W is promoted by it |
| **Stepped down** (after 6, before 7) | demoted, holding toward W | `acked` | `decided`, and the snapshot | THE SEALED MANIFEST of that round, held at W, at L and at B1 | B1 answers `committed`. W is promoted | L's hold toward W runs its clock, then L is root again over the export | L answers `committed` from its own committed-rounds map |
| **Completed** (after 7) | child of W | root | nothing for this round | W's cache | nothing to recover | the topic falls to W's backups, as with no merge | nothing to recover |

The rules W follows:

- **L keeps what it exported until W closes.** The code pins the export at L as W's
  child and puts the merge block on every SUB until `MERGE_CLOSED`. A lost completing
  SUB is re-sent. L's hold toward an accepted winner lasts `STEPDOWN_HOLD_MS`, 300 s by
  default (`AxonaManager.js:377`).
- **W asks about the round, once, and only at `tS + R`.** `R >= A + margin`, where `A`
  is L's commit lease. W asks L and B1. Until then W forwards a SUB and parks a write.
- **The answer names the round and comes from a record.** Four signed answers:
  - `committed`: from B1's record, or from L's bounded map of committed rounds,
    `corr -> { mapDigest, gen, hash, at }`, written at the flip.
  - `aborted`: the round did not commit and never will. Whoever answers closes the
    round first.
  - `superseded { byEpoch }`: the origin side has a root of a later epoch than the
    round's `loserEpoch`.
  - `unknown-round`: no record. W treats it as UNKNOWN.

**A decision is good against ONE incarnation of the origin root.** It carries
`loserEpoch`. Before W acts on a decision that reaches it late, W looks once under the
origin map. If it finds a root whose epoch is above `loserEpoch`, the decision is
superseded: W is NOT promoted by it. W keeps the manifest in custody, and that root
moves the topic to W in a successor round that `covers` this one. If W finds no such root, W is promoted. Looking once
does not make W the only writer. A partition hides a root from a walk. It stops W from
making a second writer it could have seen.

**Two lifetimes, and v0.7 wrote them in one sentence.** W holds two things for a round:
the writes it parked, and its copy of the sealed manifest. They end differently.

- **A parked write** is a publisher's write that W has not acknowledged. It may be
  dropped: on the queue's bound, on its own age, on `aborted`, on `superseded`, on a
  restart of W. A dropped write was never acknowledged, so the publisher's flight
  retries it against whichever node is root. Dropping one loses nothing.
- **A sealed manifest** is the round's ordered final position, and after the seal it may
  be the only full record of the topic outside L. It has NO TIMER at W. W lets go of it
  in exactly three ways: W is promoted, and the manifest is W's cache; L answers
  `aborted` for that round, signed; or W hands it to whichever node is root, through the
  ordinary merge, and that node acknowledges the manifest's hash (`superseded`).

B1's `aborted` does NOT release W's manifest. B1 says `aborted` when the push never
reached it, and then B1 does not hold the final delta.

**A SEALED MANIFEST IS NEVER DISCARDED ON A GUESS, and nothing in today's code says so.**
Two lines have to change for v0.8, both in `_mergeSweep`:

- **At L, `mergeMachine.js:210`.** It aborts a round whose gate is older than
  `MERGE_TIMEOUT_MS`, unconditionally. Once the step-5 push has left, that line moves L
  to IN DOUBT instead: the gate stays fenced, the export stays pinned, and L asks B1.
- **At W, `mergeMachine.js:259`.** It ends an `acked` round at `MERGE_RETENTION_MS`,
  799,500 ms, releases the manifest's pins and deletes the record
  (`merge-retention-expired`). Production logs that line today: on 2026-12-20 a home
  relay logged it about every 45 s for one topic, `heldMs` about 800,000. Under v0.8 an
  `acked` record ends only in the three ways above. W asks at `tS + R` and, under policy
  (B), is promoted on `committed` or on UNKNOWN, so the record cannot outlive the round's
  own question.

**Who holds the sealed manifest, and what lets each of them let go:**

| Holder | Holds it from | Lets go when |
|---|---|---|
| W | its acknowledgment (step 4) | promoted over it; L's signed `aborted` AND no successor round offered; or a successor round that W accepts and that COVERS it, below |
| L | the seal (the export, pinned) | a `CUSTODY` proof, below, carried by `MERGE_CLOSED` or by a successor's ack; or its hold runs out and L RECOVERS, below, and is root over it at the next epoch |
| B1 | its `decided` record (step 5) | a `CUSTODY` proof, below, by whichever path it comes; or B1 is root over the snapshot itself |

**A later epoch is authority, not custody.** v0.8 let B1 go when it saw a root at an
epoch above `loserEpoch`. Aster and Orion both returned it: a later epoch says some node
holds the seat, not that it holds this round's seal. And today the epochs a root beacon
carries are read from the payload and verified nowhere (`rootElection.js:108` to `:118`).
So a later epoch does one thing at B1: it stops B1 acting on the old decision. B1 sends
no `MERGE_COMMITTED` on it and holds toward no one. It keeps the snapshot until it holds a `CUSTODY` proof
for that round, below, or until B1 is root over it. A bare "retained" bit that does not
name the round is not that proof.

**`MERGE_CLOSED` is sent on custody, not on promotion.** Orion's double restart: L stops
after step 5; W is promoted and sends `MERGE_CLOSED` at once; B1 lets go; W stops before
its next refresh tick has replicated to anyone in the new group. L is gone, B1 let go, W
is gone, and no node holds the topic. So W sends `MERGE_CLOSED`, to L and to B1, only
when it holds a `CUSTODY` proof for the round.

**ONE custody predicate, on every release path (Aster `d136ddad` 1, v0.10).** v0.9 had
two: B1 could let go on the serving root's own ack while W was still waiting for a
backup before `MERGE_CLOSED`. Every holder now lets go of a round's sealed manifest on
one thing, a `CUSTODY` proof:

```text
CUSTODY = { corr, gen, hash, unionHash, covers?, root: { id, epoch },
            backup: { id, epoch, ackSig } }
```

- `root` is the node that serves the topic and its epoch. `backup` is a node in
  `group_NEXT(topic)` that answered a replicate push for THIS round, signed, naming that
  root and that epoch. `ackSig` covers `{ corr, unionHash, covers?, rootId, rootEpoch,
  mapDigest }`, where `unionHash` is the root's state after the round (below). A backup
  ack that names another root, epoch, round, hash or map is not part of the proof.
- The holder checks, itself: `backup.id !== root.id`; both ids are in `group_NEXT(topic)`
  under the map whose digest the ack signs; and, when the holder knows it, the backup
  runs on another host. A proof that fails any of these releases nothing.
- **There is no one-copy release (v0.11; Aster `77e8a208` 1, Orion `db1af8ee` 1A).**
  v0.10 let a root that believed itself alone in its new group send a `single` proof.
  The proof's only effect is to let L and B1 drop their copies; it gives W no authority
  it lacks. On `single`, the network went from two or three copies to one, and a walk
  that missed a peer (or a W that restarts) left none. So when W has no NEXT-group
  backup, W serves, marked `no-recovery-successor`, and sends a non-releasing
  `PROMOTED { corr, rootId, epoch }` so that L stops riding `completing` on every SUB.
  L and B1 keep the snapshot until a proof with a real `backup` arrives. The retention
  boundary is stated: each item at L and at B1 leaves at its own TTL, as custody does
  today (`topicStore.js:135`), and by nothing else. A one-copy topic is therefore one
  copy at W and one or two at the origin side until its items age out.
- The proof is the same whether it comes in `MERGE_CLOSED`, in the serving root's
  direct ack to B1, or in a successor round's ack. A holder checks the proof, not the
  path it came by.

Recovering the DATA and holding the AUTHORITY to serve it are separate. A node may hold
a sealed manifest with no authority to serve it (B1 after a later epoch, L after it
flipped), and a root may hold the authority with no proof that anyone else holds the
data. Only the proof releases a holder. Only the epoch rules decide who serves.

**A successor round and its LINEAGE (Aster `d136ddad` 2).** A recovery opens a new
round, `corr2`. Check 27 refuses to release `corr1` on an ack for another round, and v0.9
let `corr2`'s ack release `corr1` if the hash matched. Both cannot hold, and the hash
can change: L recovers, takes an ordinary write, and the next transfer's manifest is a
superset. So a successor round names its parent:

```text
offer(corr2) carries  supersedes: { corr: corr1, hash: hash1 }
ack(corr2)   carries  covers:     { corr: corr1, hash: hash1 }
```

**What `covers` is checked against (v0.11; Aster `77e8a208` 2, Orion `db1af8ee` 2).** A
hash is one-way. A restarted W, or any W that does not hold `corr1`, cannot tell from
`hash1` which bodies and deletions were in it. And in the staged case W holds L's final
delta from `corr1` while B1's `corr2` lacks it, so "in `corr2`'s manifest" is the wrong
test. So:

- When W does not hold `corr1`, the successor offer carries `corr1`'s id manifest,
  `{ bodies1, dels1 }`. W checks `hash(bodies1, dels1) === hash1` and refuses the
  `covers` if it does not match.
- W signs `covers { corr1, hash1 }` only when every id in `bodies1 ∪ dels1` is held in
  W's state AFTER the round, `corr1 ∪ corr2`, item by item. A body counts if W holds it.
  A body counts as covered by a deletion only when that deletion is valid (verified
  kill, active) and W holds it. An ordinary body that is simply absent gets no credit.
  A latest-only body counts if W holds a newer snapshot of the topic.
- W replicates that post-round state to a NEXT-group backup. The backup acks
  `unionHash` and the same `covers`, so the proof says that a SECOND node holds
  everything the old round held.
- **The backup computes; it does not echo (v0.12; Orion `d04f6051` 1).** A backup that
  signed the `unionHash` and `covers` W sent it would witness W's claim, not a second
  copy: a dropped part of a cut push, or a W that overstated `covers`, would pass. So the
  backup computes `unionHash` over the state IT retains after the push, and signs only if
  that matches. For `covers`, it receives `{ bodies1, dels1 }`, checks their hash, and
  checks each id against its OWN cache and tombstones by the item rule above. A backup
  that cannot do either signs nothing, and W tries the next backup.

A holder of `corr1` lets go on a `CUSTODY` proof for `corr2` that carries `covers` for
`corr1`, with the backup's signature over both. A new round alone
does not release it. An equal hash alone does not release it. Each obligation closes
once: a second `covers` for a round already released is ignored and logged.

**A staged W must take its successor (Orion `9f6c6eb6` 1A).** L seals `corr1` into W in
the new group, and dies before the step-5 push. B1 is promoted in the origin group,
without L's final delta, and answers `aborted` to W at `tS + R`. v0.9 said W then "hands
B1 the manifest by merge". It cannot: W is not a root, and under the NEXT map
`claimWins` tests `group_NEXT` first (`rootClaim.js:305`), so W outranks B1. And W's
staged round blocks every other offer: `_stageOffer` refuses a second contender
`merge-stage-busy` (`mergeMachine.js:536`). With the retention timer gone (v0.8), that
refusal would last for ever, and L's final delta would be lost the day W restarts. So:

- On `aborted` for a cutover round, W clears `role.staging` for `corr1` and keeps the
  round itself, in a state `aborted-held`, so its pins stay (v0.11; Aster `77e8a208` 1,
  Orion `db1af8ee` 1B). Custody alone is not enough here. Today cap eviction skips both
  pins and custody (`topicStore.js:80` to `:85`), but expiry ends custody at this node's
  TTL (`:135`), and tombstone expiry spares pins only (`:147`). W may hold L's final
  delta and nobody else does; if a kill in it expired at W while W waited, a pre-kill
  copy arriving in `corr2` would come back. An `aborted-held` round's pins last until a
  `CUSTODY` proof that `covers` it.
- B1, now root in the origin group, opens its own cutover round to W, `corr2`, with
  `supersedes: corr1`. W accepts it and is promoted over `corr1 ∪ corr2`.
- W lets go of the `aborted-held` round when it holds a `CUSTODY` proof for `corr2` that
  `covers` `corr1`.

The same holds wherever v0.9 wrote that W "hands the manifest by merge" to a root in the
origin group: that root moves the topic to W as a successor round, and W never merges
into a node it outranks.

**Two holders start a successor for one parent (v0.11; Aster `77e8a208` 3, Orion
`db1af8ee` 3).** B1 records `decided` for `corr1`; a partition drops its reply to L; W
restarts. After `STEPDOWN_HOLD_MS` both L and B1 recover, at the SAME epoch,
`loserEpoch + 1`, and each offers a successor to the new W. The rules:

- **The obligation belongs to the parent.** `corr1`'s holders keep it through any
  successor that is refused, times out, or loses. Only a `CUSTODY` proof that `covers`
  `corr1` ends it, and a second such proof is a no-op that is logged.
- **W takes one at a time.** `_stageOffer` admits the first offer and answers `busy` to
  the second (`mergeMachine.js:536`). The refused offerer keeps its obligation and
  retries. Once the first promotes W, the retry finds W already root and runs as an
  ordinary root-to-root merge, which unions whatever the second offerer holds,
  post-recovery writes included, and raises W's epoch above it (the epoch rule above).
- **A proof discharges the export, never the role.** A recovered L that took writes
  after `corr1` holds state that `corr1` does not name. A `CUSTODY` proof for `corr1`
  lets L release `corr1`'s pinned export and nothing else. L stops being root only by
  its own merge into W, through the custody gate on demotion that exists today
  (`rootClaim.js:342` to `:345`).
- **No new group to go to.** If `group_NEXT` is empty, both recover into `cutoverHeld`
  and both plant §6 seats. When each sees the other under the origin map, the tie at
  equal epochs falls to distance (`claimWins`, `rootClaim.js:310` to `:311`). The loser
  merges into the winner and sends its signposts a signed withdrawal naming the winner.
- **Union, once.** Whatever order the offers land in, the end state at W holds
  `corr1 ∪ corr2_L ∪ corr2_B`, and every release happened at most once.
- **Each successor's own export is a second obligation (v0.12; Aster `059a6ecb` 2).** The
  first successor's proof can settle `corr1` while the second holder still has a write
  that is only in its own successor. A `covers` for the parent settles the PARENT, and
  nothing else. Each successor's own final export stays pinned at its offerer until the
  backup confirms the union for THAT completion epoch, the exact `unionHash` and epoch
  W reached when that successor's merge completed. When the first proof arrives:
  - `corr1` is released at every holder that receives it;
  - the first offerer's export is released;
  - the second offerer's export is NOT released, until its own merge completes and its
    own proof arrives.

**Who finishes an `aborted-held` round, and how long it may wait (v0.12; Aster `059a6ecb`
1, Orion `d04f6051` 2).** v0.11 pinned the round until a proof that covers it, and named
nothing that brings that proof about. Orion found three ways it never comes. B1 dies
before its successor, and B2, which never heard of `corr1`, offers a successor with no
`supersedes`. B1's successor goes to a closer node that joined the new group, and that
node's proof goes to B1, never to W. Or no successor comes at all. The rules:

- **W discharges it itself when it can.** When W is serving root and holds a backup proof
  whose `unionHash` covers every id of the `aborted-held` round, by the item rule, W
  releases the round whether or not the successor named it. That closes the first case.
- **A non-root W keeps looking.** Every `RENEW_MS`, a W that holds an `aborted-held`
  round and is not root asks for the topic's acting root under the LIVE map. If a root
  in the new group answers, W offers it the round as a successor (`supersedes: corr1`,
  with the id manifest) and lets go on that root's proof. If no root answers in either
  group and W is the closest eligible node in the new group, W takes the root over the
  round. That closes the second and third cases.
- **W retries until the proof lands.** After `PROMOTED` stops L's completing SUB, the
  serving root owns delivery: it retries replication to a NEXT-group backup, and resends
  the proof to every holder it knows, every `RENEW_MS`, until each answers. A lost
  closure reply is a retry, not an end.
- **A ceiling.** At `abortedAt + MAX_HOLD_MS`, an `aborted-held` round still open moves its
  pins to `custody`, and the record closes. From there its items leave at this node's
  own TTL, as any custody does. That is the retention boundary, stated, and it is the
  only point at which an only-copy round becomes TTL-bounded.
- **A budget, reserved before the seal.** Each node keeps a budget for `aborted-held`
  rounds, in records and bytes, per topic and in all. L does not seal a cutover round
  into W unless W has reserved room for that round's manifest at W's own admission; the
  reservation is released when the round completes or is released. When the budget is
  full, W defers new cutovers, logging `cutover-deferred { why: 'held-budget' }`, keeps
  every round it already holds, and gives those rounds' recovery first claim on its
  merge capacity. The live map still serves the topic meanwhile; deferring a cutover
  moves no copy.
- **The ordinary TTL rule is separate.** After a promotion that completes with a backup
  proof, every item lives by TTL as today. Only `aborted-held` pins, which may be the
  only copy, are exempt, and only until the ceiling.

**A delayed `PROMOTED` (v0.12; Orion `d04f6051` 3).** L acts on `PROMOTED { corr }` only
when it is not root and `role.merge.completing.corr === corr`. A `PROMOTED` for an old
round, reaching an L that has recovered, does nothing. A `CUSTODY` proof for `corr1` at a
recovered L unpins `corr1`'s ids and deletes no cached entry.

**Admission counts what is new (v0.12; Orion `d04f6051` 3).** In 4.173.0, header
admission adds W's whole cache to the export's whole size: `needN = baselineN +
h.bodies + MERGE_WRITE_RESERVE_ENTRIES` (`mergeMachine.js:758` to `:761`). A message
both sides already hold is counted twice. With `CACHE_MAX` at 1024 (`constants.js:189`)
and the reserve at 64 (`:592`), two sides that share more than about 480 cached messages
are refused `refused-capacity` on every retry. In a successor round, where W already
holds the parent's messages, that would strand L's post-recovery writes for good. So
the pull header carries the export's `(msgId, bytes)` index, cut under the frame limit,
and admission counts only ids W does not hold. That is a defect in today's code as well
as a rule for this design, and it is open question 14.

**The epoch after a healing merge (Orion `9f6c6eb6` 2B).** L recovers at
`max(epoch, heard) + 1`, so it can stand ABOVE W's epoch, and then merge into W, which
is already root. That round is not staged, so `_stagePromote`, the one place that raises
the winner's epoch (`mergeMachine.js:583`), does nothing. W would finish at an epoch
below `loserEpoch`. Subscribers that recorded L's epoch re-pin only on a higher one
(`rootElection.js:185`) and ignore W. So at every completion, staged or not, W sets
`epoch = max(epoch, loserEpoch + 1)` before it sends `MERGE_CLOSED` and announces.

**A held root keeps looking for its new group (Orion `9f6c6eb6` 2A).** A `cutoverHeld`
root, L after a recovery that found no reachable new group, probes `group_NEXT(topic)`
under the LIVE map on a timer, every `RENEW_MS`. Past `retireAt`, nothing else makes the
two sides meet: W stops probing under the origin map, and a beacon from L, now out of
W's group, never makes W yield (`rootElection.js:165`). When a node in the new group
answers, L opens a cutover round to it, as a successor if a round stands. When the round
closes, L withdraws its §6 seat, signed. The one exception is an `uncovered-singleton`
still looking for an origin backup (§5, Q8): it finds the backup first.

**After the round closes,** the topic is W's and nothing in §5 holds it any longer. From
there it is ordinary replication: W's backups in its new group hold it as any root's
backups do, and losing W with no backup is losing a root with no backup, as today.

**The recovery transition, which v0.8 assumed and the code does not have.** v0.8 said
that when the hold runs out, L "is root again over the pinned export". In 4.173.0 that
does not happen by itself. The step-down hold expires lazily, on the next read, and only
lets L take the root on its next claim (`rootClaim.js:589` to `:598`). The sweep for a
completed round that was never closed moves the pins into `custody` and leaves the role
non-root (`mergeMachine.js:235` to `:255`). After the cutover, walks for the topic route
under the NEW map and never end at L. So L would sit holding the export, not root, with
nothing to wake it. v0.9 makes the transition explicit:

- When a cutover round's hold elapses at L with no `MERGE_CLOSED` and no custody
  acknowledgment, L takes the root at once at `max(epoch, highest epoch heard) + 1`.
- If the new group is reachable, L opens a fresh round to the closest eligible node
  there, a new `corr`. If it is not, L plants or refreshes its §6 seat.
- B1, standing for a dead L, does the same when its own hold elapses.

**A restart is a death to the round.** A relay mints a fresh transport id on every start
(`createEphemeralIdentity`, relay `index.js:174`), so a node that restarts comes back as
a stranger to the round. Its memory of the round is gone, and the round treats it as
gone. Who re-serves the sealed manifest in each case:

- **W restarts, before the push.** L's lease runs out and L aborts; L never left its own
  cache. Nothing is lost.
- **W restarts, L in doubt (the push left, B1's answer was lost).** This is Aster's case.
  L asks B1. On `committed`, L flips toward the old W, and the completing SUB finds no
  `acked` record there. L's hold toward W runs its `STEPDOWN_HOLD_MS`, 300 s by default
  (`AxonaManager.js:377`), and then L RECOVERS: it takes the root at the next epoch over
  the pinned export and opens a fresh round to the new W. B1 stops acting on the old
  decision when it sees that epoch, and lets go when the new round's custody
  acknowledgment names the manifest it holds, or when that round closes. On `aborted` or
  silence, L is root again as v0.7 says. Every write W parked was never acknowledged and
  is retried.
- **W restarts after L flipped.** The same: L's hold runs out and L recovers. If L is
  gone too, B1 holds toward W, W never completes, and after `STEPDOWN_HOLD_MS` B1
  recovers in L's place.
- **L stops after step 5, W is promoted and stops before a new-group backup holds the
  topic.** Orion's double restart. W never sent `MERGE_CLOSED`, because no backup
  acknowledged custody. B1 still holds the snapshot toward W, and after its hold B1
  recovers.
- **L restarts.** Before the push, W holds the `acked` manifest in custody. The backup
  promoted the ordinary way opens a successor round to W that `covers` it (the Sealed
  row of the table). After B1
  records `decided`, B1 holds toward W and sends the `MERGE_COMMITTED` itself.
- **B1 restarts.** If L already holds B1's signed answer, L flips and W is promoted by
  the `MERGE_COMMITTED` that carries it. If not, L is in doubt, asks a B1 that no longer
  exists, gets silence, and is root again after the hold; W asks at `tS + R`, gets no
  signed answer, and under policy (B) is promoted. That is two writers until they meet,
  and it is the overlap policy (B) already accepts.

In no case does a sealed manifest leave the network because a clock ran out. It leaves
when a node that holds it is promoted over it, or hands it on and is acknowledged for
that round.

**A root with no backup.** There is no B1 to write the decision at.

- **With custody** (a body or an active tombstone, `hasCustody`, `rootClaim.js:323`):
  L does NOT open a round. It keeps the topic, marked `cutoverHeld` with the reason
  `uncovered-singleton`, and §6 applies to it. **DECIDED, David, 2026-12-20: "Root stays
  where it is, but should find backups."** There is no switch that lets it move without
  a second holder.
  - **L looks for a backup.** On every replicate tick while the mark stands, L offers its
    cache to the next candidate by B1's rule: a node in the topic's group under the
    ORIGIN map, not W, not on W's host. It uses the replicate path it already has. The
    `cutoverHeld` mark is what lets it pick out-of-group candidates after `retireAt`.
  - **A candidate is a backup when it has shown it.** Its `T.REPLICATE` reply says it
    KEPT every body and every active deletion L holds (`wireHandlers.js:1193` to
    `:1198`). A reply that keeps less is not a backup, and L asks the next candidate.
  - **Then L moves.** With a backup that kept everything, L has a B1. At its next tick L
    clears `uncovered-singleton` and opens a round with that node named at the seal.
  - **A root that never finds one stays put** under §6, with no recovery successor. How
    many topics wait, for how long, and how many never find a backup is measurement 8.
- **Without custody:** the role has nothing to lose. It moves at once, with no push.

**UNKNOWN: neither L nor B1 gives a signed answer for the round.** v0.6 could reach
this with one silence. v0.7 needs two.

- **(A) W waits for an authority.** The road not taken. W stays staged and serves
  nothing until a signed `committed`.
- **(B) W is promoted at `tS + R`, provisionally.** It serves and takes writes at once.
  If L, or one of L's backups, is alive on the far side of a partition, there are two
  writers until they meet. When they meet the ordinary merge runs and the result is the
  union of both caches and both deletion sets: a message id is content-derived, so a
  write both took is one message, and a deletion on either side deletes.

**DECIDED, David, 2026-12-13: "Go with B."** Neither policy is a single-writer rule,
because a partition can outlast any timer.

Who wins the merge after an overlap must not depend on which side asks. Both claims are
ranked under ONE map, the round's. `claimWins` tests the topic's group first
(`rootClaim.js:305`), then the epoch when both claims carry one and they differ
(`:310`), then distance (`:311`). It stops there. v0.6 said it went on to the true id.
It does not. Under a map, distance is taken on routing ids, and ONE key that shows up
in two merged cells gives two ids at the same distance. Then "a wins over b" is false
both ways and each side thinks it lost. v0.7 adds a last test: at equal distance the
lower true id wins.

Deletions across the overlap. Kill proofs are on by default (`AxonaManager.js:269`).
A merge export carries each deletion's signed proof, so the side that receives it
orders a body against a kill by the AUTHOR's `(ts, seq)` (`authorAfter`,
`topicStore.js:29`, used at `:227`) and not by either writer's clock. v0.7 left this
untraced. Orion's readback, which I have since checked: `_activeDels`
(`topicStore.js:332`) attaches the kill and its claims to each deletion row, the export
frames keep them (`mergeMachine.js:653`, `:724`), and W's `_applyDels`
(`mergeMachine.js:785`, into `topicStore.js:353`) verifies and keeps them.

Three things (B) leans on that are NOT yet run: the merge when both roots sit in the
topic's new group; deletions across a two-writer overlap (GH 51 records killed messages
returning under churn); and the push of step 5 inside L's lease under load.

**Writes in flight.** A write that reaches L after the seal is forwarded to W. Today W
bounces it and it is dropped (`merge-stage-return`, `mergeMachine.js:560`). Instead W
PARKS it.

- The queue belongs to ONE round, and frames for any other round are refused.
- It lives only while W's record is sealing or `acked`. It ends when the record ends.
- It is bounded. Orion proposes 16 writes or 256 KiB per round. Neither is measured.
- On promotion W stamps the parked writes in arrival order and acknowledges each.
- On overflow, on a write's own age, on a restart of W, on `aborted`, on `superseded`,
  W drops what is parked WITHOUT acknowledging it and logs `merge-stage-park-dropped`
  with the count. This is the parked write's lifetime ONLY. The sealed manifest's is
  above, and none of these ends it. The publisher's flight sees no acknowledgment and retries against whichever
  node is root; if its retries run out it is told `outcomeUnknown`.

Checks, each with publish and delete traffic running, each ending with every accepted
write present once and every retained deletion still a deletion:

1. L stops before the seal. 2. W stops before the seal.
3. L stops after W's acknowledgment and before the push leaves.
4. L stops after the push leaves and BEFORE B1 records it. B1 answers `aborted`, B1 is
   promoted and opens a successor round to W. W, staged, accepts it (not
   `merge-stage-busy`) and is promoted over both.
5. L stops AFTER B1 records it and before L flips. B1 answers `committed`, holds toward
   W, W is promoted, and B1 is never root.
6. B1's answer is lost and L stays up. L is in doubt, asks, is told `committed`, and
   flips late. No write is taken by L while it is in doubt.
7. B1 stops after recording. L holds the signed answer, flips, and W is promoted by
   the `MERGE_COMMITTED` that carries it.
8. L stops after the flip and before its completing SUB leaves.
9. W stops after the flip and before it is promoted.
10. The completing SUB and `MERGE_COMMITTED` are both lost; L stays up; W asks and is
    told `committed`.
11. Orion's race: a walk lands at W in the instant after its acknowledgment leaves. W
    does not ask. L flips. W is promoted by the completing SUB.
12. W asks while L's round is still open and the push has NOT left. L aborts it,
    answers `aborted`, and a late acknowledgment for that round changes nothing at L.
13. L, W and B1 all restart inside the gap.
14. The partition outlasts L's hold: two writers, then one, with both sides' writes and
    deletions.
15. The park queue overflows. 16. W restarts with writes parked.
17. Orion's loss case from v0.5: L seals into W and dies before the push. A backup is
    promoted without the final delta. It opens a successor round to W, W accepts it
    although its own round is staged, and every sealed write is present. Driven across
    two DIFFERENT groups, origin and NEXT, not one (Orion `9f6c6eb6` 1A).
18. A decision that arrives after the backup's promotion. B1 recorded; L and W are both
    silent past the hold; B1 is root at the next epoch. W returns holding the decision.
    W sees the later epoch, is NOT promoted, and keeps the manifest in custody until
    B1's successor round `covers` it.
19. The same, with W cut off so that it cannot see B1. Two writers, then one, and the
    merge picks the same winner from either side.
20. A root with custody and no backup opens no round and is counted. An empty root with
    no backup moves.
21. Two ids with one hash in two merged cells: `claimWins` names the same winner from
    both sides.
22. During an overlap one side kills a message and the other takes a re-publish of the
    same body. After the merge both sides give the same verdict.
23. Aster's case: B1's answer to L is lost, L is in doubt, and W restarts before
    `MERGE_CLOSED`. L asks B1, is told `committed`, flips, finds no `acked` record at W.
    With NO origin-map traffic for the topic (no SUB, no publish, no walk), L takes the
    root within one tick of its hold elapsing, at an epoch above every epoch it heard,
    and opens a successor round to the new W with `supersedes` naming the old round. B1
    does not let go on that epoch. It lets go on a `CUSTODY` proof for the successor
    whose ack `covers` the old round. Every acknowledged write is present once; every
    parked write is retried by its publisher.
24. W holds an `acked` round past `MERGE_RETENTION_MS` with no answer yet. The manifest
    is NOT released and `merge-retention-expired` is not logged. At `tS + R` W asks and
    acts on the answer.
25. The push leaves and L's lease runs out with no answer. L is in doubt, fenced, with
    the export pinned. It does NOT run `_mergeAbort` on the timeout.
26. A root with custody and no backup at its cutover. Its first candidate replies having
    kept less than everything, and L does not count it. The second keeps everything, and
    L opens a round at its next tick with that node as B1.
27. B1 sees a root of the topic at an epoch above `loserEpoch`, carried in a beacon
    with no proof. B1 sends no `MERGE_COMMITTED` on the old decision and still holds
    the snapshot. A `CUSTODY` proof for the same round and hash then releases it. A
    proof for another round, with no `covers` for this one, does not.
28. Orion's double restart, and Aster's ordering of it. L stops after step 5. W is
    promoted; its new group has another eligible node. W's own ack reaches B1 BEFORE
    the backup's ack; then W stops. B1 does NOT let go on W's ack alone (no `backup`
    in the proof). B1 still holds the snapshot, and after its hold B1 takes the root and
    opens a successor round.
29. W is promoted with no NEXT-group backup: either its group has one node, or W's
    neighbour table holds no channel to the other. W serves, marked
    `no-recovery-successor`, and sends `PROMOTED`. L stops riding `completing`. L and
    B1 keep the snapshot. Nothing releases them until a proof with a real `backup`
    arrives; the items age out at their own TTL and not before.
30. Recovery, then a write, then the transfer (Aster `d136ddad` 2). L recovers, takes
    one ordinary write, and opens the successor round. Its manifest is a superset of
    the old one; the hash differs. The old round's holders let go exactly once, on the
    successor's `covers`. A successor ack whose hash matches the old one, with no
    `covers`, releases nothing.
31. A staged W and its successor (Orion `9f6c6eb6` 1A), across two different groups.
    L seals `corr1` into W in the new group and dies before step 5. B1 is promoted in
    the origin group and answers `aborted`. B1's successor round is NOT refused
    `merge-stage-busy`. W is promoted with L's final delta present, and B1 lets go on
    the proof.
32. The epoch after an unstaged heal (Orion `9f6c6eb6` 2B). W is root at epoch 6. L
    recovers at 7 and merges into W. At completion W's epoch is 8, and a subscriber that
    recorded 7 re-pins to W.
33. A held root finds its new group after `retireAt` (Orion `9f6c6eb6` 2A). Partition L
    from W across `STEPDOWN_HOLD_MS` and across `retireAt`, so that W is promoted and L
    recovers into `cutoverHeld`. Heal the partition. Within one probe interval, L opens a
    round to W; both sides' writes and deletions are present at W; L withdraws its §6
    seat.
34. Staged W, `aborted`, a long wait (Aster `77e8a208` 1, Orion `db1af8ee` 1B). W holds
    L's final delta in an `aborted-held` round: one body, and one kill of an older body.
    The wait for `corr2` runs past both items' TTL. Both are still at W. `corr2` brings
    a pre-kill copy of the killed body, and it does not come back.
35. A `covers` W cannot check (Orion `db1af8ee` 2A). A restarted W receives `corr2` with
    `supersedes { corr1, hash1 }` and no id manifest: W signs no `covers`. With an id
    manifest that does not hash to `hash1`: no `covers`. With the right one: W checks
    every id against its post-round state.
36. A successor ack that does not cover (Aster `77e8a208` 2). Valid in every other
    field, it lacks one ordinary body of `corr1`, or lacks the deletion that covered an
    old body, or holds that deletion expired. None of the three releases `corr1`. The
    backup's ack of `unionHash` and `covers` is checked as well: a backup that acked only
    `corr2`'s own hash releases nothing.
37. Two successors for one parent (Aster `77e8a208` 3 and `059a6ecb` 2, Orion
    `db1af8ee` 3). L and B1 recover at the same epoch, and EACH takes one write after
    recovery. Both offer to the new W. One is admitted; the other is refused `busy`,
    keeps its obligation, retries, and merges unstaged. Run it in both arrival orders,
    and once with the second offer becoming ready while the first proof is still in
    flight. At the end, both post-recovery writes are at W. After the first proof,
    `corr1` and the first offerer's export are released and the second offerer's export
    is still pinned. After the second proof, it is released. Each release happens once.
    L leaves the root only through its own merge.
38. A backup that echoes (Orion `d04f6051` 1). A cut push loses one part. The backup is
    sent W's `unionHash` and `covers`; it computes its own over what it holds, finds a
    mismatch, and signs nothing. No holder releases.
39. The three `aborted-held` leaks (Orion `d04f6051` 2). (a) B2 offers a successor with
    no `supersedes`; W, promoted with a backup proof that covers the round, releases it.
    (b) A closer node in the new group is root; W, not root, finds it within one probe
    interval, offers the round, and releases on that node's proof. (c) No successor and
    no root anywhere; W, closest eligible in the new group, takes the root over the
    round.
40. The held budget (Aster `059a6ecb` 1). Repeated aborts fill W's budget. The next
    cutover is deferred with `cutover-deferred { why: 'held-budget' }`; every held round
    is kept; when a proof arrives, the space returns, and the deferred cutover proceeds.
    A lost closure reply is retried by the serving root until the holder answers.
41. Shared history at admission (Orion `d04f6051` 3). W and the offerer share 481 cached
    messages; the offer adds one. Under 4.173.0 admission needs 481 held + 482 offered +
    64 reserve = 1027 against a cap of 1024, and refuses. Under the net-new rule it needs
    481 + 1 + 64 = 546, and admits.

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

### 6. When the old map retires, and what a node must show before a stranger is sent to it

The map carries the time, and every node reads the same one:

```text
retireAt = activation + windowMs + graceMs
```

`graceMs` is a signed field of the map. Until `retireAt` every node keeps the old map
live, and every newborn root probes under both. `activation(v+1) >= retireAt(v)`,
checked by the validator with no state (§8).

That fixes WHEN. Two cases are left at `retireAt` with L still holding the topic: the
topic's new group has no node that may serve it, or L has custody and no backup (§5).

**L is marked, and keeps its backups.** A role whose transfer is held carries
`cutoverHeld: { originVersion, originDigest }`. While the mark stands, L is exempt from
the role rule for THAT topic, and it keeps choosing and feeding backups by the ORIGIN
map's groups. Without the mark the rule that skips out-of-group candidates
(`_roleRegionOk`) would leave L alone with the topic after `retireAt`.

**Three different things have to be shown, and v0.6 ran them together.**

- ELIGIBILITY: this node COULD have been the topic's root.
- PRESENCE: this node was seen claiming the seat while the old map was live.
- CUSTODY: this node IS where the network sends the topic's traffic.

A key ground to sit close to a topic has the first. A key that plants early has the
second. Neither has the third. A read or a write is sent to a holder only on all three.

**Three signposts, not one.** A walk for the topic under the new map ends at the node
whose routing id is closest, though the group is empty. v0.6 planted one record there
and carried a receipt to the next node when that one left. v0.7 plants at the THREE
closest nodes that are not themselves eligible: P1, P2, P3. L renews at all three every
lease. When P1 leaves, P2 is already the closest node and already holds the entry.
Three is Orion's proposal and is not measured.

**The seat record.**

```text
seat = { topic, originDigest, epoch, holderId, heirs: [B1, B2],
         highWater, seats, prev, at, exp, holderSig }
```

- `epoch` is the root's incarnation (`role.epoch`). It is the generation a forward is
  checked against.
- `heirs` are L's replicas under the origin map, in the order L signs them.
- `seats` is the number of subscribers seated. A topic that has never held a message
  signs the same record with `highWater` 0. It needs no content item.
- `prev` is the hash of the seat record this one follows. It is null in the first.
- Where L has an heir, B1 countersigns the whole record.

**What a signpost checks before it holds a FIRST seat record.** Each is checked by the
signpost itself.

1. **The signpost is not eligible.** If it may serve the topic under the live map, the
   group is not empty. It refuses the record and L's ordinary cutover hands it the
   topic.
2. **Eligibility.** The holder is in the topic's group under `originDigest`, a verified
   ancestor map. So is each heir.
3. **The window.** `cutover(topic) - MAX_SKEW <= now < retireAt(origin)`. Not earlier:
   no holder is held before its cutover. Not later: the old map is no longer live, and
   check 5 has no origin root to ask.
4. **Liveness.** The signpost routes a nonce through the mesh to `holderId` and gets it
   back signed. It does the same to the heir that countersigned. A key made on a laptop
   and never joined to the mesh cannot answer. The kernel can do this today with no
   channel to the holder: `peer.routeMessage(holderId, type, payload)`
   (`AxonaPeer.js:7462`) walks hop by hop through `route_msg` (`:1388` onward), and the
   reply goes back the same way.
5. **Custody: the signpost asks the NETWORK, not the planter.** It asks the topic's
   acting root under the origin map who it is, and the answer must be `holderId`, at
   `epoch`. v0.7 said a walk would name that root. It cannot: `peer.lookup` returns
   `{ found, stalled, reason, fail, closest, path, trace, totalTimeMs, hops }`
   (`_lookupResult`, `AxonaPeer.js:8289` to `:8313`). It is a walk over node ids. It
   never reads a node's roles and carries no epoch. So v0.8 adds one routed frame,
   Orion's proposal:

   ```text
   T.ROOT_ATTEST  (pubsub:root-attest)
     ask:    peer.routeMessage(topicId, T.ROOT_ATTEST,
                               { topicId, originDigest, askId, nonce }, { map: originMap })
     answer: { topicId, originDigest, askId, nonce, rootId, epoch, sig }
                                   signed by the root's node key over every field named
             { topicId, originDigest, askId, nonce, rootId: null, sig }
                                   signed: this node is under that map and holds no root
   ```

   It travels as a SUB or a PUB does, through `_topicDecision`, `_holdIntercept` and
   `_liveCloserRoot` under the origin map, so it ends at the node that would take the
   topic's traffic. A closer key that never took the root does not answer as root. A
   closer node that DID take it took it by the merge, messages and all, and is the
   holder.

   **Who answers.** Only the node that is acting root for `topicId` under the map whose
   digest is `originDigest`. A node under another map, a node that holds the topic as a
   backup, and a node whose role is held or fenced all answer `map-mismatch` or
   `not-root`, unsigned, and those are not answers about the root. The signature binds
   `originDigest` and `askId`, so an answer to one signpost's question cannot be replayed
   to another, or under another map (Aster `53cb31c9`, Orion `8e1ebf30`).

   **Three outcomes, kept apart.** The asker records exactly one:

   | Outcome | When | What check 5 does |
   |---|---|---|
   | `verified-root` | a signed answer, fields match the ask, `rootId` and `epoch` present | passes when `rootId` is `holderId` at `epoch`; fails otherwise |
   | `verified-absent` | a signed `rootId: null` from a responder that is eligible for the topic in `group_origin` (same role group under the origin map, serving-capable), reached by a walk that was NOT detoured, and that holds no role, hold or fence for the topic. The asker checks the signer's group itself | fails: no root to hold |
   | `incomplete` | the frame did not end, the answer is unsigned, a field does not match, the signature does not verify, the walk was detoured, or the signed null came from a node outside `group_origin` | fails, and the signpost answers `unavailable`, never `empty` |

   An `incomplete` result is silence, and silence is not absence. And `verified-absent`
   is narrower than v0.9 let it be (Aster `d136ddad` 3, Orion `9f6c6eb6` 3A): a signed
   null proves what ONE responder reports about itself. It says nothing about a sealed
   export at L, a manifest held at B1, or a round in transfer. So `verified-absent`
   fails check 5 and is never, by itself, the answer a reader gets.

   **What a reader is told, and what may say "empty".** The public read outcome is one
   of three. `history`: a body came back. `empty`: ONLY when every one of these is a
   completed, verified result: the acting root under the LIVE map answered `json: null`
   as a serving root; no signpost for the topic holds an entry; and no cutover round
   for the topic is open in any proof the reader was shown. `unavailable`: everything
   else, and in particular an unresolved recovery, a forward that failed, a cold PULL
   with no usable seat, and two answers that disagree. A reader is never told `empty`
   because something did not answer.

   **Route evidence is a diagnostic.** Orion proposed a guard on the path: the two
   signposts' asks leave by disjoint first hops, and the closest hop either walk visited
   bounds what the answer may claim. Aster's reply: no hop signs what it relayed, so a
   path is what the answering node SAYS it was. v0.9 records the path beside the outcome
   for an operator, and decides on the signed answer alone. A path becomes evidence only
   when hops sign what they forward, which no frame does today.
6. **Lease and caps.** `exp - now <= HELD_LEASE_MAX_MS` with time left; Orion proposes
   150 s. A bound on entries in all, and one entry per topic.

The signpost then signs a BIRTH RECEIPT,
`{ seatHash, walkedRoot, firstSeenAt, pId, pSig }`, and L gives it to its heirs. The
receipt records what that signpost saw. No signpost takes a receipt in place of its own
checks.

**There is NO closeness race.** v0.6 gave the signpost to the closest claimant. Once
two of the three signposts hold a seat for a topic and an origin map, no unlisted node
replaces it, however close its id. The entry changes in three ways: L renews it (same
holder, same epoch, a later `exp`, heirs as L now signs them); L withdraws it, signed;
or an heir succeeds.

**A successor record, in the heir's own name.** When L is gone, heir Bj plants

```text
seat' = { ..., epoch: epoch + 1, holderId: Bj, prev: hash(seat), heirs: [Bj's own] }
```

A signpost accepts it when all of these hold: Bj is in the `heirs` of the entry the
signpost holds; L's lease has lapsed at that signpost, or L's signed withdrawal is in
hand; Bj answers the routed nonce. When two listed heirs both claim, the one earlier in
L's signed list wins, and the later may follow only after the earlier's lease lapses.
Bj's own heir countersigns when Bj has one. After retirement there is no walk under the
origin map, so a successor stands on L's signed grant and NOT on a walk.

**A node that becomes a signpost.** It holds nothing. It asks the other nodes among
the three closest that it has LIVE channels to. It installs the entry when two of them
give the same head of the chain, or one when only one other signpost exists. Then the
holder's next renewal has to pass the nonce. A receipt shown by a holder, with no live
signpost behind it, is a hint to go and look. Until the node has looked, it answers
`unavailable`.

What this does NOT prove:

- A node that grinds a key to sit closest to the topic under the LIVE map is P1, and it
  answers walks as it likes. That is true of every lookup in this network today. Two of
  three raises the price to two such keys. It does not remove it.
- **The grind limit, stated for `ROOT_ATTEST` too.** A node that grinds a key closest to
  the topic under the ORIGIN map, and takes the root there, IS the acting root that
  `ROOT_ATTEST` reaches, and its signed answer is `verified-root`. The signature proves
  who answered. It does not prove the answerer came by the root fairly. Two signposts
  asking on their own raises the price to winning both walks; one node closest under
  the origin map wins both.
- Check 5 is one walk at one moment. If the topic had two roots at that moment, each
  could plant at a different signpost. The two-of-three rule then holds neither until
  they merge.
- A root that names a false heir is believed. It is the root.
- A root with no heir has no countersigner. Its record stands on the signposts' own
  checks and on nothing the holder says. It has no successor: if L dies the topic is
  gone, as for any root without a backup today.

**A holder with no heir: the bounded rule.** Aster's proposal, with Orion concurring.
**DECIDED, David, 2026-12-20: "I agree with the bounded rule."** A signpost forwards to a
holder whose seat record has `heirs: []` only while ALL of these hold:

- TWO signposts, each on its own, have run check 5 (`ROOT_ATTEST` under the origin map)
  and check 4 (the routed nonce), and got the SAME `{ topic, originDigest, holderId,
  epoch }`. A signpost that is installing an entry learns the other's result from it
  and runs its own; it does not take the other's word.
- The holder still answers the routed nonce. A signpost asks again at every renewal.
- The entry is marked `no-recovery-successor`, and a forward carries the mark, so a
  reader can know the topic has one copy.

If either signpost's `ROOT_ATTEST` did not end, or ended without an epoch, or named
another holder, or the holder stops answering the nonce, the signpost answers
`unavailable`. Never `empty`, never null. `unavailable` says the history exists and
cannot be reached now; `empty` says there is none.

**Directing a read or a write.** A signpost forwards a SUB, a PUB, a KILL and a PULL
for the topic only while it holds an unexpired entry whose chain it checked. The
forward carries `{ topic, originDigest, epoch }`. A holder whose role does not match
that triple answers `stale-seat` and takes nothing.

- A forward that fails or comes back fails THAT request. The caller is told the topic
  is unavailable, which is not the same as empty. **The signpost keeps the entry.** It
  goes only on expiry, withdrawal or succession.
- A cold PULL is its own path. Today a terminus with no role answers null
  (`wireHandlers.js:1952`), and null reads as "no history". With an entry the signpost
  forwards the PULL to the holder. If the forward fails, it answers `unavailable`,
  never null.
- A terminus OUTSIDE the topic's group under the live map, with no checked seat entry,
  has no authority to say null (Orion `9f6c6eb6` 3B). A node that just became a signpost
  holds nothing yet. It answers `unavailable` and asks its sibling signposts, as above.
- `unavailable` needs a wire form. Today `_onPullResp` reads `json === null` as the
  responder's negative and any other shape as `invalid-response`; no answer says
  "cannot reach it now". v0.10 adds `status: 'unavailable'` to `T.PULLRESP`, an
  outcome `{ kind: 'unavailable' }` from `requestPull`, and `TOPIC_UNAVAILABLE` from
  `peer.pull()`. Today `peer.pull()` returns null for every outcome that is not a body
  (`AxonaPeer.js:5240`), so a timeout and an empty topic look alike to its callers,
  `getAuthorClass` among them (`:5324`). That is an API change; see open question 12.
- Once the holder answers a forwarded SUB, the subscriber pins to the holder and renews
  there, and the signpost drops out of the steady state. By Orion's read a COLD first
  SUB is always answered with the attach echo; a subscriber that was already seated and
  is re-homing gets it only when the flag is on (`wireHandlers.js:437`, off by
  default). So on a role marked `cutoverHeld` the echo is forced. Forwards get their
  own bounded ledger, separate from the hold's 256-entry table.

**The caller has to be let through.** Today a reader outside the empty group never
sends a frame: `_assertRegionPopulated` walks toward the topic, sees no answering node
in the topic's region, and throws at the caller. So the walk's terminal reply carries
`heldSignpost: true` when the signpost holds a checked entry for THAT topic, and the
check passes for that topic alone. It does not mark the group as populated; the
`_regionSeen` entry for the empty group stays `found: false`. And that entry must not
END the check: today a cached `found: false` refuses before any walk
(`AxonaPeer.js:5050` to `:5052`), so the walk that would bring back `heldSignpost` never
runs (Orion `9f6c6eb6` 3B). A negative entry for a group skips nothing for a topic: the
per-topic walk runs, and only its `heldSignpost` answer, or its absence, decides.

**If all three signposts leave between two of L's renewals,** nothing is left to ask,
and after retirement check 3 refuses a first plant. The topic cannot be reached by a new
reader until the signers fold the group back. Subscribers already pinned to L keep
renewing there. v0.7 put the window at one 150 s lease. Orion's correction: L renews at
the three closest every `RENEW_MS`, 60 s (`constants.js:28`), so when P1 leaves, L's next
renewal reaches P2, P3 and the new P4, and P4 takes the chain from the two live ones.
Losing the chain needs all three to leave between two SUCCESSFUL transfers. 60 s is the
nominal cadence, not a bound (Aster `eefe84db`): a renewal that does not land, a
partition, or a slow host stretches the gap, and the window is as long as the gap is. How
often that happens is measurement 6, measured from transfer to transfer.

**How long L holds, and who ends it. DECIDED, David, 2026-12-20: (b) with (c).**

- **(b) L renews for at most `MAX_HOLD_MS`**, 24 h in Orion's proposal, the life of a
  message in a root's cache. Not measured. At the cap L sends a signed withdrawal to the
  signposts, and new readers are told `unavailable`. Subscribers already pinned to L keep
  renewing there.
- **(c) The signers fold the empty group back** in the next map, which makes W equal L
  and ends the hold with no transfer. The cap in (b) is the time the signers have to do
  it.

(a), renewing for as long as the topic lives, is not taken.

**Before signing,** every group in a map has live relays, and v0.7 asks for two on
different hosts in every group that holds topics, so that a root there has an heir.
Checked by the signers; the validator cannot see it. This is what keeps the signposts
rare.

Fixtures:

- A group empties after signing. Past `retireAt`, and again after the next map
  activates, a reader that has never seen the topic does a cold PULL, a scoped read and
  a replay, with a publisher still writing and L one renewal behind. It gets the
  history and the new writes.
- Renewal: L renews at three signposts for ten leases with heirs changing twice. Every
  signpost holds one entry, the newest.
- Succession: L stops. B1 plants in its own name after L's lease lapses and not before.
  B2 plants at the same time and is refused while B1's lease stands.
- Turnover: P1 leaves, then P2, each inside a different lease. A fresh reader is served
  throughout. The time a newly arrived signpost answers `unavailable` is MEASURED.
- Turnover after every entry has expired: the new signposts hold nothing, the holder
  shows a receipt, and each answers `unavailable` until it has looked. None forwards on
  the receipt.
- The same reader while the path from signpost to holder is down for 30 s: it is told
  `unavailable`, the signpost still holds the entry, and the next attempt succeeds.
- An empty topic that has never held a message returns "empty" through its seat
  record, and a held topic whose holder cannot be reached returns "unavailable". The
  two answers differ on the wire.
- Orion's first hole: weeks after retirement a stranger makes a helper key, signs a
  "previous signpost" receipt dated before retirement, and shows it to a new signpost.
  Refused: no live signpost holds the chain.
- Orion's second hole: a stranger grinds M1 closer to the topic than L and M2 in the
  origin group, and M2 countersigns M1. Offline, both fail the nonce. Joined to the
  mesh, M1 fails check 5 unless it took the root by the merge.
- A listed heir plants while L's lease stands. Refused.
- A forward reaches a holder whose epoch has moved on. It answers `stale-seat`, and the
  reader is told `unavailable`.
- Before any of the rest: `ROOT_ATTEST` and the routed nonce proved in the fixture on
  their own. `ROOT_ATTEST` under the origin map returns the acting root and its epoch,
  `rootId: null` where no root exists, and the new root's id and epoch after a merge.
  The nonce reaches a holder with no direct channel and comes back signed. Map
  retirement does not lean on the heirless rule until both pass.
- A holder with no heir, cold history, after retirement: two signposts agree on holder
  and epoch, and a new reader's cold PULL is forwarded and returns the history, marked
  `no-recovery-successor`.
- The same with the holder gone: `unavailable`, not `empty`.
- The same with the holder reachable and its epoch not established at one signpost
  (that signpost's `ROOT_ATTEST` did not end): `unavailable`, not `empty`.
- A holder with no heir that one signpost attests and the other cannot: no forward.
- v0.10 (Aster `d136ddad` 3). A sealed export stands at L and at B1, and no node is
  acting root for the topic under any map at that moment. The reader's TOP-LEVEL
  outcome, from `peer.pull()` and from a cold SUB, is `unavailable`. Not `empty`, not
  null.
- v0.10 (Orion `9f6c6eb6` 3A). `ROOT_ATTEST` is detoured past an empty or partitioned
  origin group and ends at a node outside it, which signs `rootId: null`. The asker
  records `incomplete`. The same answer from an eligible origin-group node reached
  without a detour is `verified-absent`, and check 5 still fails.
- v0.10 (Orion `9f6c6eb6` 3B). A cold PULL ends at a node that just became a signpost
  and holds no entry yet: `status: 'unavailable'` on the wire, `TOPIC_UNAVAILABLE` from
  `peer.pull()`. A reader whose `_regionSeen` holds `found: false` for the empty group
  still runs the per-topic walk, and is let through on `heldSignpost`.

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
`MERGE_COMMITTED`; the round question and its answers; the park queue; `graceMs` and the
validator's rule; the `cutoverHeld` mark; the forwarded PULL and the `unavailable`
answer; the `heldSignpost` flag on a walk's terminal reply; the committed-rounds map.
v0.7 adds: the step-5 push and B1's signed answer; B1's `decided` record and what it
owes; L's in-doubt state; the `superseded` answer; the last test in `claimWins`; the
seat record, its six checks and its successor; three signposts and the two-of-three
rule; the routed nonce; the `stale-seat` answer. v0.7 removes: the reuse of the
successor gate, the UNCOVERED round, the closeness rank at the signpost, and the
receipt as proof.
v0.8 adds: the `ROOT_ATTEST` frame and its answer; the in-doubt branch in `_mergeSweep`
in place of its timeout abort (`mergeMachine.js:210`); the end of the `acked` record's
timer at W (`:259`); `MERGE_CLOSED` sent to B1 as well as L; B1 letting go on a later
epoch; the backup search for an `uncovered-singleton` root; the heirless seat's two
agreeing signposts and its `no-recovery-successor` mark; L's withdrawal at `MAX_HOLD_MS`.
v0.9 adds: B1's release on a same-round, same-hash custody acknowledgment in place of a
later epoch; the recovery transition at L and at B1 when a cutover hold elapses, driven
by the hold's own timer and not by traffic; `MERGE_CLOSED` held until a backup in the new
group acknowledges custody; `originDigest` and `askId` inside `ROOT_ATTEST`'s signature,
its `map-mismatch` and `not-root` refusals, and the three outcomes the asker records.
v0.9 removes: B1 letting go on a later epoch.
v0.10 adds: the `CUSTODY` proof and its check at every holder; `supersedes` on a
successor offer and `covers` on its ack, with a once-only release; a staged W that
clears its staging on `aborted` and accepts the successor (`_stageOffer`,
`mergeMachine.js:536`); `single` from a routed walk under NEXT; the epoch raise at every
completion (`_mergeCompleteOnSub`, beside `_stagePromote`'s at `:583`); the probe of the
new group from a `cutoverHeld` root; the narrowed `verified-absent`; `status:
'unavailable'` on `T.PULLRESP`, `{ kind: 'unavailable' }` from `requestPull`,
`TOPIC_UNAVAILABLE` from `peer.pull()`; the per-topic walk past a negative
`_regionSeen`.
v0.10 removes: release by matching hash; `MERGE_CLOSED` on promotion from a neighbour
table's count.
v0.11 adds: `PROMOTED`, a non-releasing notice; `unionHash`, `mapDigest` and `covers`
inside the backup's ack, and the holder's group and distinct-id checks; the
`aborted-held` round state, whose pins `_mergePinsRebuild` keeps; the parent id manifest
on a successor offer; the item-by-item `covers` check against the post-round state.
v0.11 removes: the `single` proof and every release on it.
v0.12 adds: the backup's own `unionHash` and `covers` computation; W's local discharge of
an `aborted-held` round; the live-root probe from a non-root W; the `MAX_HOLD_MS` ceiling
on held rounds; the held budget, its reservation at the seal, and `cutover-deferred`; the
serving root's retry of replication and proof delivery; the per-successor export pin;
the `PROMOTED` match on `completing`; the export index in the pull header and net-new
admission.

## What must be measured before a window is chosen

1. **Fleet clock spread**, for `MAX_SKEW`.
2. **Merge under load:** three hosts on testnet, publishers running, every root and both
   backups of a topic outside its new group, with the checks of §5.
3. **Transfer backlog** at the cap of open transfers per node, and the park queue's high
   mark in the same run.
4. **How often a hop answers `map-unknown` twice** in the hour after an announce.
5. **How often `_evictAndReplace` runs** on production, and how many of its replacements
   advance the lookup that called it.
6. **Signpost turnover:** how often one, two and all three of the closest ineligible
   nodes for a topic change between two successful renewals at them, on the fleet as it
   stands, with the gaps between those renewals recorded beside it.
7. **Load at a signpost** with many held topics: forwards per second, nonces per
   second, and the ledger's high mark.
8. **How many topics stay put as `uncovered-singleton`:** roots with custody that have
   no backup under the origin map at the moment of a cutover, on the fleet as it stands;
   how long the backup search takes for each; and how many never find one before
   `MAX_HOLD_MS`.
9. **What step 5 adds to a move:** the push and its answer, per topic, under load,
   against L's lease. If the 95th percentile is not well inside the lease, the lease is
   wrong or the push is.
10. **How long L sits in doubt** when B1's answer is lost, and how many writes are
    parked at W in that time.

## What I verified and what I took on a reviewer's word

Read in source by me on 2026-12-14, kernel at `03b9545` (4.173.0):
`_secondHolderCurrent` whole (`successorGate.js:96` to `:105`), testing a renewal time
and a high-water and nothing else; `_noteSuccessorSub` storing the number a SUB
advertised (`:41` to `:56`); `_step5Tick` returning at once when the gate is off
(`:109`, `:110`); the gate's default, 0 (`AxonaManager.js:434`); `RENEW_MS` at 60 s
(`constants.js:28`); the retention test on W's acknowledgment (`mergeMachine.js:885`);
the lease test (`:874` to `:877`); the conditional gate and step 5 (`:898`, `:916` to
`:925`); `hasCustody` and the refusal of a ROOT to non-ROOT flip without the release
token (`rootClaim.js:323`, `:340` to `:349`); `claimWins` whole (`:303` to `:312`); the
comment and the `rd` test on the replicate reply (`wireHandlers.js:1193` to `:1198`);
the kill-proof default, 1 (`AxonaManager.js:269`); `authorAfter` and its use in the
tombstone verdict (`topicStore.js:29`, `:227`).

Read in source by me on 2026-12-20, same kernel, to check Orion's readback `029a8e8d`:
`_mergeTiming` offering `A: MERGE_TIMEOUT_MS` (`mergeMachine.js:396`), which evaluates to
194,500 ms, bounded by `MERGE_A_MIN_MS` 5,000 and `MERGE_A_MAX_MS` 778,000
(`constants.js:584` to `:587`); `MERGE_RETENTION_MS` evaluating to 799,500 ms;
`_mergeSweep`'s unconditional timeout abort (`mergeMachine.js:210`) and its release of an
`acked` round's pins at `MERGE_RETENTION_MS` (`:258` to `:263`); `STEPDOWN_HOLD_MS`, an
environment value with default 300,000 (`AxonaManager.js:377`); `_activeDels` attaching
the kill proof (`topicStore.js:328` to `:334`), the export keeping each deletion row
whole (`mergeMachine.js:653`, `:724`), and `_applyDels` verifying the proof or stripping
it (`topicStore.js:353` to `:356`); `_lookupResult` whole (`AxonaPeer.js:8289` to
`:8313`), with no role and no epoch in it; `routeMessage`'s entry (`:7462`) and the hop
selection in `route_msg` (`:1440` to `:1470`). On production, 2026-12-20: a home relay
logging `merge-retention-expired` with `heldMs` about 800,000, which is `:259` firing.

Read on 2026-12-13 and not re-read: `_mergeAbort` (`mergeMachine.js:166` to `:183`);
`buildEnvelope` signing `ts` with the author's key (`envelope.js:126`, `:135`).

Taken on Orion's word, not traced by me: that the push costs one round trip of about
30 ms; that a key can be ground closer to a topic than its root in about 10 ms;
`_accept` at `wireHandlers.js:462` answering a cold first SUB with the attach echo
regardless of the flag; that a routed frame is delivered at its target with
`meta.targetId` equal to the node's id and its reply routed back to the asker
(`AxonaPeer.js:7462` to `:7525`; I read the entry and the hop selection, not the
delivery); that `ROOT_ATTEST` sent under the origin map passes `_topicDecision`,
`_holdIntercept` and `_liveCloserRoot` as a SUB does. That last one is a design claim
about a frame that does not exist, and the fixture in §6 is what proves it.

Taken from Aster's read: that L's hold is not a write fence and may never start.

v0.7's two unverified items are settled: a walk does NOT name the root or its epoch, so
v0.8 adds `ROOT_ATTEST`; a nonce CAN be routed to a node id with no channel to it.

Read for v0.9, on kernel 4.173.0 (`03b9545`), 2026-12-21:

- The step-down hold expires lazily: `holdFor` deletes it on the first read after
  `STEPDOWN_HOLD_MS` and logs that the node may retake the root on its next claim
  (`rootClaim.js:589` to `:600`). No timer promotes.
- A completed round whose `MERGE_CLOSED` never came: past `MERGE_RETENTION_MS` the sweep
  closes the round, moves the export from pins to `custody`, releases the round's pins,
  and logs `merge-completion-unclosed` (`mergeMachine.js:235` to `:255`). It does not
  make the role root.
- A root beacon's epochs are taken from `payload.epochs[i]`, bounded to a safe integer
  and otherwise unchecked (`rootElection.js:112` to `:113`).

Taken on a reviewer's word: Orion's double-restart ordering (check 28), which I have not
driven in a fixture.

Read for v0.10, on kernel 4.173.0 (`03b9545`), 2026-12-21, every source claim in Orion
`9f6c6eb6`:

- `_stageOffer` refuses a second contender while a round is staged, logging
  `merge-stage-busy` (`mergeMachine.js:536`).
- `_stagePromote` is the one place the winner's epoch is raised, to
  `max(epoch, loserEpoch + 1)` (`:583`). `_mergeCompleteOnSub` calls it, and it does
  nothing for a round that was not staged (`:970`).
- A beacon from a root outside the topic's region never makes a node yield
  (`rootElection.js:165`). A subscriber re-pins only on an epoch above the one it
  recorded (`:185`).
- A cached `found: false` for a region refuses before any walk (`AxonaPeer.js:5050` to
  `:5052`).
- `peer.pull()` returns null for every outcome that is not a body (`:5240`), and
  `getAuthorClass` reads through it (`:5324`).
- `_onPullResp` takes `json === null` as the responder's negative and any other shape
  as `invalid-response`. No answer carries "unavailable".

Not read: `findKClosest` under a NEXT map, which does not exist yet.

Read for v0.11, on kernel 4.173.0 (`03b9545`), 2026-12-21:

- Cap eviction skips any id in `pins` OR `custody` (`topicStore.js:80` to `:85`).
  `_expireCache` removes an expired body and drops it from `custody`: custody ends at
  this node's own TTL (`:135`). `_expireTombstones` spares pinned ids only (`:147`).
- `claimWins` compares epochs only when both are set and differ; otherwise the
  closer id wins (`rootClaim.js:310` to `:311`).
- A root holding custody does not flip to non-root without the release token the
  merge's step 5 minted (`rootClaim.js:342` to `:345`).

Read for v0.12, on kernel 4.173.0 (`03b9545`), 2026-12-21:

- Header admission: `needN = baselineN + h.bodies + MERGE_WRITE_RESERVE_ENTRIES`, and the
  same for bytes; over either cap, the round is refused `refused-capacity`
  (`mergeMachine.js:758` to `:762`). Nothing subtracts ids W already holds.
  `CACHE_MAX` is 1024 (`constants.js:189`); `MERGE_WRITE_RESERVE_ENTRIES` is 64 (`:592`).

## Open questions

1. §5's policy is DECIDED: (B), David, 2026-12-13.
2. §6's choice is DECIDED: (b) with (c), David, 2026-12-20.
3. **Who holds the n keys, and what k is.** DEFERRED, David, 2026-12-21: how map changes
   are approved belongs to the foundation management plan he is writing. Until that
   plan, approvals are unchanged, and a map change ships as a full release when one is
   required, with David as the deploy gate. This document designs no key set. On the
   record: Aster `53cb31c9` proposed 4 of 5 keys held by independent operators, with the
   pilot map fixed until those operators exist; Orion `8e1ebf30` proposed 2 of 3 for the
   pilot and 3 of 5 after it.
4. A node at sea shows its ocean cell in its node id. David's, under the
   publisher-location rule.
5. The park queue's bound, `HELD_LEASE_MAX_MS`, the signposts' caps, three signposts
   and two-of-three. All proposals.
6. `MAX_SKEW`, `windowMs`, `graceMs`, `R`'s margin over `A`, and the transfer cap wait on
   the measurements.
7. How long a walk may keep ending `walk-incomplete` before the publisher is told
   `outcomeUnknown`.
8. DECIDED, David, 2026-12-20: a root with custody and no backup stays where it is and
   looks for a backup (§5). No switch.
9. DECIDED, David, 2026-12-20: a holder with no heir is reached under the bounded rule
   (§6). `MAX_HOLD_MS`'s 24 h is Orion's proposal and is not measured.
10. How long L stays in doubt before it is root again. v0.7 uses `STEPDOWN_HOLD_MS`
    because L's hold toward a winner already uses it. Nothing says it is right here.
11. A disk journal for round decisions. Orion says it is not needed with step 5. It is
    NOT proposed.
12. `peer.pull()` throwing `TOPIC_UNAVAILABLE` where it returns null today changes what
    every caller sees. One path is a new call (`pullOutcome` exists) with `pull()` left
    as it is; the other is the throw, with every internal caller moved first. David's.
13. The probe interval for a `cutoverHeld` root. v0.10 uses `RENEW_MS`, 60 s nominal,
    because L renews its seat on that timer already. Not measured.
14. The admission double count is in production code today, not only in this design: two
    roots of one topic that share more than about 480 cached messages can never merge.
    Fixing it alone, ahead of the region map, is David's call.
15. The held budget's size, in records and bytes, per topic and per node. A proposal is
    wanted; nothing is measured.

## What would make this wrong

- If a NEXT-group backup's ack can be forged or replayed for another root or epoch, the
  `CUSTODY` proof releases holders that are still the only copy. The ack is signed and
  names root, epoch, round and hash; a fixture must show a replayed ack releases
  nothing.
- If a topic's NEXT group stays at one node for longer than its items' TTL, L and B1
  age their copies out and W is the only copy. That is the boundary v0.11 states, not a
  loss it hides. A second node joining the group ends it.

- If L's recovery transition can fire while W is mid-promotion under the new map, two
  roots stand at once with the same export. Policy (B) already accepts an overlap that
  merge heals; the fixture for check 23 must show the merge heals this one.
- If no node in the new group ever acknowledges custody, W never sends `MERGE_CLOSED`
  and L and B1 keep the export. That is memory held, not loss. Check 28 shows the
  hold, not how long it lasts.

- If the step-5 push cannot be answered inside L's lease under load, every move ends in
  doubt or aborts. Measurement 9.
- If B1's recorded decision is lost with B1, and L is gone, W reaches UNKNOWN on a round
  that committed nowhere it can see. Policy (B) promotes W, which is the right outcome
  here by luck of the policy and not by the record.
- If L in doubt is root again while W was promoted on B1's answer, there are two
  writers. The merge heals it. The last test in `claimWins` is what makes both sides
  name one winner, and it is not run.
- If many roots with custody have no backup, most topics stay put and the map change
  moves little. Measurement 8.
- If `ROOT_ATTEST` under the origin map does not end at the acting root, check 5 has
  nothing to stand on and custody falls back to what the planter says. That is v0.6.
  The §6 fixture proves it or this design waits.
- If a live node grinds a key closest to the topic under the live map, it is P1. Two
  such nodes are two of three.
- If the three signposts turn over between two successful transfers after retirement, a
  held topic is dark to new readers until the signers act. The 60 s cadence is nominal;
  a partition makes the gap longer. Measurement 6.
- If W holds an `acked` manifest with no timer and the round's question at `tS + R`
  never gets asked, the record lives until W restarts. That is memory, not loss, and
  check 24 is what shows the question is asked.
- If the signers do not fold an empty group back inside `MAX_HOLD_MS`, held topics in it
  go `unavailable` to new readers at the cap. Readers already seated keep the topic.
- If a hop can answer `map-unknown` twice at will, it can deny a new topic its root for
  as long as walks pass through it. It cannot split an existing topic.
- If a fork happens in practice, §3 leaves two halves of the fleet refusing each other's
  walks until a signer acts. That is safe and it is not available.
