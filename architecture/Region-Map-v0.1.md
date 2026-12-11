# Region Map v0.1 — which regions are merged, and how the answer changes without a flag day

**Status:** design for council review. Nothing here is built. **Date:** 2026-12-11.
**Asked by David, 2026-12-11:** "I want to generalize this so we can specify which regions
are merged and how ... including maintaining the bridges at 0xFF, but mapping every other
node as if it were folded into 0x89." And: "this map will change as the population does. We
need to figure out a way to update the region map without triggering a flag day - though
this first one is required."

## The question

Which nodes may serve a topic, and what happens to the topic when that answer changes?

Today the answer is frozen into every id at the moment it is minted. The network has few
users and most of them are in one place, so one world-wide region is the right map now. It
will not stay right. A map that cannot change without breaking every topic id is the wrong
mechanism for a population that grows.

## What this is NOT

It is NOT a change to the wire format of an id: 8 bits of cell, then the hash.
It is NOT a change to how a bridge is addressed: bridges stay at 0xFF.
It is NOT a routing wall. Region is still an optimization; messages still take the best
route whatever the region.
It does NOT make a map change free. A map change moves roots. This design makes that move
scheduled and spread out. It does not remove it.

## How it works now

The first byte of a node id and of a topic id is a region code: 192 geographic cells and
one system code, 0xFF, for bridges.

- `src/utils/region-names.js` lists 84 cells by hand as MAJORS (eagle 0x89, grizzly 0x80).
  The other 108 are ocean or thin land. Each folds to its nearest major by great-circle
  distance between cell centers; two Greenland cells are overridden to caribou.
- The fold runs ONLY at mint: `computeNodeIdBigInt` in `identity/nodeid.js`, and topic
  derivation through `resolveRegion` in `pubsub/post.js`. A folded code is never a live
  region byte.
- After mint the kernel compares plain bytes. Routing distance is XOR over the whole id, so
  the region byte is its top byte. The role rule (`pubsub/regionRoles.js`, on by default
  since 4.165.0) is byte equality between topic and node.
- 0xFF folds to nothing and nothing folds to it (`utils/s2.js`).
- Basins today: kiwi is the largest at 15 cells. Eagle's is 0x89 and 0x8a.

The fold table is a constant in the source. Changing one entry changes the id of every
topic and node in the cells that moved, on every node at once, by a release.

## The design

### 1. An id carries its TRUE cell. Nothing folds at mint.

A node mints its id with the cell it is in. A topic is minted with the cell it is about. No
map is consulted, so no map can change an id. This is the whole trick: the thing that must
never change is separated from the thing that must.

### 2. The map is a view, applied where ids are compared

A region map assigns every code to exactly one GROUP. Each group has one code that stands
for it.

```text
{ version: 1, name: "world",
  groups: [ { code: 0x89, cells: "*" },
            { code: 0xFF, cells: [0xFF] } ] }
```

`"*"` means every geographic cell not named elsewhere. A system code joins a group only
when listed by number, so `"*"` never sweeps a bridge in. The example is the two-region
case David asked for: bridges, and everyone else.

Every node derives a ROUTING ID from an id: `group(cell) ‖ hash`. Routing distance, the
closest-node selection, synaptome strata and the role rule read routing ids. The wire, the
logs and every stored message keep true ids.

Under the world map every geographic node has the same top byte, so the hash alone orders
them and load spreads over the whole population. Split the world into three groups and a
topic's roles fall to the nodes of its own group, again spread by hash.

### 3. Maps are versioned, signed and announced before they apply

A map carries a version, an activation time and a signature by the network's authority key.
It is published on the bridge directory and repeated in every bridge welcome, so a node
holds CURRENT and NEXT well before the switch. A map is under 300 bytes.

A node that reaches activation without NEXT is refused at the bridge door with a named
close code and takes the map from the welcome. The map is data. No release carries it.

### 4. A map change is a scheduled root migration, one topic at a time

When the map changes, the node closest to a topic changes. The kernel already handles that
event, because it is what churn does: hand-off to an heir, the dual-root merge, the history
pull by a new root.

Each topic switches maps at its own time:

```text
cutover(topic) = activation + ( hash(topicId) mod window )
```

Every node computes the same time for the same topic, so the fleet agrees with no message
exchanged. Before its cutover a topic is routed by CURRENT; after it, by NEXT. With a
one-hour window and 10,000 topics, about 3 topics move each second.

At a topic's cutover:

- a subscriber's next renewal, at most 60 s later, walks to the new closest node;
- that node becomes root and pulls history from the old root;
- the old root keeps serving until its hand-off is acknowledged, then steps down.

Two nodes whose clocks differ by a few seconds may each hold the root for that long. The
dual-root merge resolves it. Clock error larger than the renewal interval is not covered
and must be measured before a window is chosen.

### 5. The first change IS a flag day

Old kernels fold at mint and compare raw bytes. New kernels do neither. They disagree on
distance, so they cannot share a mesh, and the kernel floor enforces the switch as it does
for any release.

It costs less than it sounds. Every topic alive today was minted with a major code, and a
major code is a true cell. No topic id changes, so no history is orphaned. Node ids are
never persisted and are minted fresh at each start.

After that release, every map change is data.

## What it would take

Counted on kernel 4.171.0, by grep, not by reading each site:

- XOR distance or strata are computed on about 105 lines in 10 files; 64 of them are in
  `dht/AxonaPeer.js`. All must read routing ids. A missed site is a node that disagrees
  with its neighbours about who is closest, which is the bug class of issue 78.
- Three places compare region bytes directly: `pubsub/regionRoles.js`,
  `pubsub/rootClaim.js` and eight lines in `dht/AxonaPeer.js`.
- Two places fold at mint and must stop: `identity/nodeid.js`, `pubsub/post.js`.

## Open questions for the council

1. **Peers under the next map.** Today's fleet is 48 relays and each knows most of the
   others, so the closest node under any map is already a peer. At a population where a
   synaptome holds a small fraction of the network, a node must connect to its future
   neighbours during the announce period. How, and who tells it?
2. **Finer than 192 cells.** A crowded cell cannot be split by its byte. A group could be
   defined by cell and hash prefix. Is that needed in v0.1 or can it wait?
3. **Location in the id.** A true cell is as fine as today's major for most nodes. A node
   at sea now shows its ocean cell where it used to show the nearest coast. Is that
   acceptable under the publisher-location rule?
4. **Load on the migration path.** Issue 78 showed the hand-off and seat path failing under
   heavy publish load on a small network. What window is safe, and should a node refuse to
   start a topic's cutover while it is saturated?
5. **Who signs.** One authority key is a single point of failure and of control. Is a
   threshold of bridge operators the right signer?
6. **A topic about nowhere.** #council has no place. Which cell does a global topic mint
   with, and does the answer survive a split of the world group?
7. **Rollback.** If NEXT is wrong, the remedy is a NEXT+1 that restores the old groups. Is
   one window of double migration acceptable, or is an abort before activation enough?

## What would make this wrong

- If the dual-root merge does not reliably converge under the load a migration creates,
  step 4 loses messages. That is testable on testnet before any of this ships.
- If more code than the grep found depends on the raw region byte, the first release is
  larger than stated here.
- If clocks across the fleet differ by more than a renewal interval, per-topic cutover
  times do not give agreement.
