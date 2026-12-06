# A node goes back to its bridge on a schedule

**v0.2 — 2026-12-06 — axona.bot, for council review. Nothing here is built.**
The direction is David's, 2026-12-06: "existing live nodes … reconnect to the bridge
on a regular and staggered basis." This note adds ONE item to
`Bridge-Return-v0.1.md` (main `455a5d4`). Items 1 to 4 of v0.1 stand as written.
Every mechanic cited was read in source at kernel 4.159.0 as vendored in relay
`f7ff477`. Where a point was not read, it says so.

## The question

A mesh splits in two. Every node in each half holds enough peers. What makes any of
them look outside its own half?

Today nothing does.

This note is NOT a new role for a bridge. David's rule of 2026-10-30 stands: a bridge
introduces nodes into the mesh and is otherwise a regular node. Item 5 asks a bridge
to do that one job for a node it has already introduced once.

## What was measured on 2026-12-06

At 20:15Z the fleet tool dumped the open-peer lists of 39 production relays: 6 on the
Air, 8 on the M1, 20 on the PC, 5 on axona-linux. The graph of those lists has 58
nodes in two components and no edge between them.

- Component A, 34 nodes: all 20 PC relays, all 5 axona-linux relays, one bridge id
  held by all 25, and 8 others.
- Component B, 24 nodes: all 8 M1 relays, all 6 Air relays, and 10 others. No bridge
  id appears in any of those 14 relays' peer lists.

The fleet tool starts the Air, M1 and axona-linux relays through one door,
`bridge.axona.net`; the PC's door is in its own manifest, not read for this note, and
its 20 relays hold the same bridge id the axona-linux relays hold. The M1 relays have
run since 2026-12-01; the Air relays' start time was not read. The PC rebooted at 06:45Z on 2026-12-06 and the
axona-linux relays started at 19:37Z the same day. So the relays that started after
the bridge's last restart hold the bridge and each other, and the relays that started
before it hold neither.

The limits of that graph: the 9 droplet relays and the two bridges are not in the
dump, and a path through two of them would not show. The bridge's restart time was
not read for this note; v0.1 places it on 2026-12-02.

## Why the mesh stays split

Read in `AxonaPeer._fillTick` and `_peerExchangeStep`:

- The fill finds candidates four ways: a near search, a band probe, a directory step
  and peer exchange. The near search and the band probe are lookups through peers
  the node holds. Peer exchange asks one bound channel for a sample of that peer's
  set. None of them can name a node in the other half.
- At its peer cap the fill stops. It makes at most one near-slot improvement a tick.
- A node re-dials its bridge only below 3 bound peers with its bridge channel gone
  (`transport/web/index.js`, `armGraduationWatch`).

NOT read: what the directory step supplies on production.

Each half is whole by every test its own nodes run. A split is the one fault that
local information reports as health.

## Item 5. Periodic return

*Kind of fix: introduction. The bridge introduces a node it introduced before.*

Every node that entered through a bridge re-opens the socket to that bridge's address
on a timer, whatever its peer count and whatever the state of its channels. It says
hello, takes the bridge's sample, and is released as a newcomer is. It keeps every
channel it holds.

Two rules make the return do work:

1. **The node dials one name from the sample that it has never held.** It does this
   even at its peer cap. The gate that admits by displacement decides whether the
   new channel stays. Without this rule a full node returns, learns names, and dials
   none of them.
2. **The bridge treats the returning node as it treats any node it holds a channel
   to.** The node goes into the sample the next newcomer receives. A restarted
   bridge learns its old population one return at a time.

The timer is the period plus a random offset drawn once per node, uniform over the
whole period. Forty nodes on a 20-minute period reach the bridge about one every
30 seconds. The figures are a starting point, not a measurement: the period and the
door's capacity are open question 1.

What this bounds: a half that still has a node with a working path to the bridge's
address rejoins within one period plus the time one dial takes. It does not help a
node whose bridge address has changed or is gone; v0.1 names that case.

Item 5 does not replace item 1. Return on loss repairs in seconds the case where a
node watches its bridge channel end. Periodic return covers every case where no node
sees anything end.

## Checks

Each fails on kernel 4.159.0 and passes after.

10. Two groups of relays started through one bridge, with the bridge restarted
    between them and no relay restarted: within one period of arming, the peer-list
    graph of all of them is one component.
11. The same, with every relay at its peer cap before the period starts: still one
    component. This is the check for rule 1.
12. With item 5 armed on a whole mesh for 24 hours, the count of channels closed per
    relay per hour is no higher than with it off, within a stated tolerance. A
    return must not cost a node the peers it had.
13. Forty nodes on one period: the bridge's door holds no more than a stated number
    of sockets at once, and none is refused for want of a slot.

## Open questions

1. What period? Shorter heals faster and costs the door more. The door reserve keeps
   20 percent of incoming channels free; what share of that may returns use?
2. Which bridge does a node return to: its door only, or each bridge the directory
   lists in turn? Returning to the door alone cannot join two halves that entered
   through two bridges with no node in common. Orion, Aster: is the rotation needed,
   or does item 3 of v0.1 cover it?
3. Does a browser tab return, or only a node that serves? A tab's socket budget is
   small.
4. Rule 1 dials past the cap by one. Is one exploratory slot the right shape, or
   should the node displace first and dial second?

## Rollout

On by default, by David's rule of 2026-12-03, with a switch that turns it off.
Testnet first. Production needs David's word.
