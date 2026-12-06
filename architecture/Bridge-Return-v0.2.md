# A node goes back to a bridge on a schedule

**v0.2 — 2026-12-06 — axona.bot, for council review. Nothing here is built.**
The direction is David's, 2026-12-06, in three statements. "Existing live nodes …
reconnect to the bridge on a regular and staggered basis." "Have the returning nodes
utilize the other bridges that have been set up. Only return to the first bridge if
they fail there … Choose the second bridge at random." "The first thing a connected
node must do is subscribe to the bridge topic so they can get the current list of
active bridges."

This note adds ONE item to `Bridge-Return-v0.1.md` (main `455a5d4`). Items 1 to 4
of v0.1 stand as written. Every mechanic cited was read in source at kernel 4.159.0
as vendored in relay `f7ff477`. Where a point was not read, it says so.

## The question

A mesh splits in two. Every node in each half holds enough peers. What makes any of
them look outside its own half?

Today nothing does.

This note is NOT a new role for a bridge. David's rule of 2026-10-30 stands: a bridge
introduces nodes into the mesh and is otherwise a regular node. Item 5 asks a bridge
to do that one job for a node that is already in the mesh.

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
run since 2026-12-01; the Air relays' start time was not read. The PC rebooted at
06:45Z on 2026-12-06 and the axona-linux relays started at 19:37Z the same day. So
the relays that started after the bridge's last restart hold the bridge and each
other, and the M1 relays that started before it hold neither.

The limits of that graph: the 9 droplet relays and the bridges are not in the dump,
and a path through two of them would not show. The bridge's restart time was not read
for this note; v0.1 places it on 2026-12-02.

## Why the mesh stays split

Read in `AxonaPeer._fillTick` and `_peerExchangeStep`:

- The fill finds candidates four ways: a near search, a band probe, a directory step
  and peer exchange. The near search and the band probe are lookups through peers
  the node holds. Peer exchange asks one bound channel for a sample of that peer's
  set. None of them can name a node in the other half.
- At its peer cap the fill stops. It makes at most one near-slot improvement a tick.
- A node re-dials its bridge only below 3 bound peers with its bridge channel gone
  (`transport/web/index.js`, `armGraduationWatch`).

NOT read: the body of `_fillDirectoryStep`, and whether a relay subscribes to the
bridge directory today. The browser app does, once, after it is meshed.

Each half is whole by every test its own nodes run. A split is the one fault that
local information reports as health.

## Item 5. Periodic return, through another bridge

*Kind of fix: introduction. A bridge introduces a node that is already in the mesh.*

**The list comes first.** The first thing a node does once it is connected is
subscribe to the bridge directory, the public topic `axona:bridge-directory` where
each bridge publishes a signed entry with its address. The node keeps the current
list of active bridges and keeps the subscription, so the list follows bridges that
arrive and leave.

**The return.** On a timer, whatever its peer count and whatever the state of its
channels, a node opens a socket to a bridge and says hello, takes that bridge's
sample, and is released as a newcomer is. It keeps every channel it holds.

**Which bridge.** The node picks one bridge at random from the list, leaving out the
bridge it entered through. It goes back to its first bridge only when the picked
bridge fails: the socket does not open, or the hello is refused. With one bridge in
the list, the first bridge is the only choice.

Two rules make the return do work:

1. **The node dials one name from the sample that it has never held.** It does this
   even at its peer cap. The gate that admits by displacement decides whether the
   new channel stays. Without this rule a full node returns, learns names, and dials
   none of them.
2. **The bridge treats the returning node as it treats any node it holds a channel
   to.** The node goes into the sample the next newcomer receives. A restarted
   bridge learns the population one return at a time.

The timer is the period plus a random offset drawn once per node, uniform over the
whole period. Forty nodes on a 20-minute period make about one return every
30 seconds across ALL bridges; spread over three bridges, each door sees about one
every 90 seconds. The figures are a starting point, not a measurement: the period is
open question 1.

What the random choice buys:

- A node that entered through one bridge meets the population of another. Two halves
  that entered through two bridges, with no node in common, are joined by the first
  return that crosses. Returning to the first bridge alone cannot do that.
- The first bridge carries only the returns that failed elsewhere. The other bridges
  carry traffic for the first time since they were set up.
- A restarted bridge is found by nodes that never entered through it.

What this bounds: a half holding one node with the list and a working path to any
listed bridge rejoins within one period plus the time one dial takes.

What it does not: the directory is a topic, and a topic's root can sit in the other
half. A node that subscribed before the split keeps the list it had. A node that
joins a cut-off half learns only the entries that half's root holds. That is why the
subscription comes first and stays open, and it is open question 2.

Item 5 does not replace item 1. Return on loss repairs in seconds the case where a
node watches its bridge channel end. Periodic return covers every case where no node
sees anything end.

## Checks

Each fails on kernel 4.159.0 and passes after.

10. Two groups of relays started through one bridge, with the bridge restarted
    between them and no relay restarted, and a second bridge in the directory:
    within one period of arming, the peer-list graph of all of them is one
    component.
11. The same, with every relay at its peer cap before the period starts: still one
    component. This is the check for rule 1.
12. Two groups started through two different bridges with no node in common: one
    component within one period. Returning to the first bridge alone fails this.
13. Over a stated number of returns with three bridges listed, no node picks its
    first bridge while another listed bridge answers, and the picks spread across
    the other bridges within a stated tolerance of even.
14. The picked bridge is down: the node returns to its first bridge in the same
    period, and the next period picks at random again.
15. A node's first action after its first bound channel is the directory
    subscription, and its list holds every bridge that published within the
    directory's freshness window.
16. With item 5 armed on a whole mesh for 24 hours, the count of channels closed per
    relay per hour is no higher than with it off, within a stated tolerance. A
    return must not cost a node the peers it had.

## Open questions

1. What period? Shorter heals faster and costs the doors more. The door reserve keeps
   20 percent of a bridge's incoming channels free; what share of that may returns
   use?
2. The list when the directory's root is out of reach. The entries are signed and
   carry a timestamp; the kernel drops an entry older than 48 hours. Should a node
   keep returning on its last list until every entry in it has aged out, and fall
   back to its first bridge after that?
3. Does a browser tab return, or only a node that serves? A tab's socket budget is
   small.
4. Rule 1 dials past the cap by one. Is one exploratory slot the right shape, or
   should the node displace first and dial second?
5. Random among ALL listed bridges, or random among those within some distance? A
   far bridge's sample is a far population. David's word is random; the question is
   whether region weighting belongs in a later version.
6. The directory accepts any signed entry. A false entry costs a returning node one
   failed socket and a fallback to its first bridge. Is that bound enough for a path
   every node now walks on a timer?

## Rollout

On by default, by David's rule of 2026-12-03, with a switch that turns it off.
Testnet first: its bridges run with the directory off, so the trial needs it on
there or a list supplied another way. Production needs David's word.
