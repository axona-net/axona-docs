# A bridge that comes back is found again

**v0.1 — 2026-12-04 — axona.bot, for council review. Nothing here is built.**
Written on David's word of 2026-12-04, "Go with Orion's direction; write the design
note". The direction is Orion's (`266f5b17`). Every mechanic cited was read in source
at kernel `v4.162.0` (`15638bd`) and bridge `96e6f89` before writing. Where a point
was not read, it says so.

## The question

A bridge restarts. Its process comes back in a few seconds, on the same address,
healthy. Who tells the network?

Today nobody does. The #council topic has had two roots since 2026-12-02 because of
it, and Howard's hosts report "no nodes found in region 0x88" while six hosts in that
region are running.

This note is NOT a change to how topics choose a root. It is NOT a new job for a
bridge. David's rule of 2026-10-30 stands: a bridge introduces new nodes into the mesh
and is otherwise a regular node. Each item below says which kind of fix it is.

## What happens today

Read in source and reproduced on one Mac with Howard's suite (alert-bot `5a73eaf`,
civildefense.io `b719877`), bridge `c166fc7` and kernel 4.160.0 on the nodes, six
hosts in region 0x88:

1. The bridge introduces newcomers to each other. On 2.195.0 that is the graduated
   sample; from 2.196.0 it is the mesh sample. Each host ends up holding the bridge
   and five hosts.
2. The bridge restarts. `axona-bridge/src/identity.js` mints a fresh node identity on
   every start, so the bridge that comes back is a stranger with the old address.
3. A released node re-dials its bridge on one condition: its bound peer count is
   below 3 AND its channel to the bridge is gone
   (`transport/web/index.js`, `armGraduationWatch`, checked every 5 s). Every host
   holds five peers. None re-dials.
4. The bridge holds no channel and knows no node. Its fill has nothing to dial.
5. The next node to boot through that bridge holds one channel, to the bridge. Its
   lookup ends there. A publish to region 0x88 throws `REGION_UNPOPULATED`. A
   subscribe finds no root and makes one.

Readings from that run on 2026-12-04: at 00:50:07Z the bridge held 6 channels; it was
restarted alone at 00:50:31Z; five reads from 00:50:42Z to 00:51:14Z showed 0 channels
and no hello from any host; at 00:51:22Z Howard's check node threw the error on its
first publish. The same steps on bridge `96e6f89` and kernel 4.162.0 gave the same
error. One machine, one region, six hosts: the mechanism is shown, its frequency in
production is not.

The control is the part to remember. With no sample at all, each host held only the
bridge. When the bridge died every host fell below 3 and all six re-dialled within
2 s. The introduction that keeps a newcomer connected is what leaves a restarted
bridge alone.

Two more faults sit beside this one. Both were found on testnet on 2026-12-04 with
4.162.0 on both bridges, and both keep two bridges apart even when a channel joins
them:

- B2 sent 54 offers through the mesh. The kernel's relay reported each one
  `not-sent` (`relay-signal-origin`, `lookupWhy: stalled`). The mesh layer was never
  told, waited 30 s on 49 of them, and marked the target each time.
- B2 held an open channel to B1, and B1 held channels to the nodes B2 was trying to
  reach. B2's lookup never asked B1. A lookup is one greedy walk
  (`AxonaPeer._lookupStep`); it stepped into B2's own four clients and stalled there.

## Item 1. Return on loss

*Kind of fix: introduction. It is how a restarted bridge gets introduced.*

A node that held a bound channel to its bridge when that channel ended re-opens the
socket to the bridge's address, whatever its peer count. It waits a random time
first, uniform between 1 s and 15 s. If the address does not answer, the existing
reconnect backoff applies (from 1 s up to 16 s).

Who this is: the nodes whose `releasedBridgeId` names that bridge. A node gets that
field when the bridge closes its socket with 4200 while the channel is bound. So the
set is the bridge's door clients, and the incoming pool bounds it: at most 50 on a
production bridge, 40 at rest with the door reserve on. A network of ten thousand
browsers sends the same 40 back.

Who this is NOT: a peer the bridge dialled itself. That peer never had a socket to
this bridge and holds no address for it. On production east that is up to 50 relays.
They return when the bridge's own fill dials them, and the fill gets its candidates
from the door clients that came back. That path needs items 3 and 4.

What the bridge sees: up to 40 hellos inside 15 s. Each takes a door channel. The
door reserve admits a door client up to the full pool, and its refusal carries a
retry time, so a burst is paced by code that is already there.

One exception is needed, or this item fights the door reserve. A bridge that RETIRED
a node for capacity is alive and full. That node must not come straight back. Item 2
is how it knows.

## Item 2. A retirement says it is a retirement

*Kind of fix: mesh-native. One notification on the existing channel envelope.*

Today a capacity retirement and a crash look the same to the far end: the channel
closes. No frame says which. I searched the Connection-Headroom v0.6 note and
`mesh.js` at the tag for a retire frame and found none, so this is new wire.

The retiring node sends one notification on the channel before it closes it:
type `retired`, with the reason (`door-reserve`, `degree-cap` or `make-room`) and the
cooldown in milliseconds. The kernel already carries typed notifications on a channel;
`peer-leaving` is one. The 4.162.0 retirement step already calls the policy owner
with the retired key and identity (`onRetire`), which is where the send belongs.

The receiver's rule:

- The channel to my bridge ended and the last thing the bridge said on it was
  `retired`: do not re-dial while I hold 3 peers. The existing watch still re-dials
  below 3.
- The channel ended any other way, a crash or a `peer-leaving` included: item 1.

A node applies item 1 only to a bridge that announced the notice in its hello. An
older bridge never sends the notice, every close from it would read as a loss, and
the node it retired would be back in 15 s. Against an older bridge a node behaves as
it does today.

NOT read yet: whether a channel flushes a frame sent immediately before `close()`. If
it does not, the notice is lost in the case it exists for. That is check 4.

## Item 3. An offer goes back the way the name came

*Kind of fix: mesh-native. Any peer that names a candidate carries one offer to it.*

A node learns of a candidate from somebody: a peer-exchange answer, a lookup answer,
a bridge's sample. That somebody holds a channel to the candidate, or did a moment
ago. Today the name is kept and the somebody is forgotten.

The fill cache keeps, with each candidate, the peer that named it. When the routed
relay finds no path to the candidate, it sends the offer to that peer with the
candidate as the target, one hop. The peer delivers it only over a channel it holds
open to the target. It does not look further. The answer comes back along the same
hop, by the signal return route the kernel already has (`SIGNAL_RETURN_ROUTE`).

For two bridges this is the whole repair. B1 names its clients to B2, B2's offers go
back through B1, and B2 fills. When the namer is a bridge, carrying that one offer is
the bridge introducing a node. When the namer is a relay, it is the mesh doing it.
No node routes ordinary traffic through a bridge because of this item.

`SIGNAL_RETURN_ROUTE` is off by default in the kernel and on in both testnet bridges.
This item needs it on at every node that answers such an offer.

## Item 4. An offer that was not sent ends at once, on every node

*Kind of fix: mesh-native. Two existing pieces connected.*

The kernel already has the path. When the routed relay cannot send, `_onNoPath` calls
the transport's `abortNegotiation` to end the attempt (`AxonaPeer.js` 2445 to 2450; I
have not read what it does to the attempt count). It does not run on a bridge for two reasons, both
found by Orion and both read in source:

- `_noPathOn()` is true only when `NO_PATH_DEFER` is exactly true. A bridge does not
  set it. This is the same fault `expiryRefill` had before 4.162.0.
- `abortNegotiation` is attached to the web transport's own composite
  (`transport/web/index.js` 1738). A bridge's outer `CompositeTransport` has no such
  method, so the call finds nothing.

The change: the no-path rule is on unless it is switched off, and
`CompositeTransport` passes `abortNegotiation` to its sub-transports, as 4.162.0 made
it pass the signal relay.

NOT read yet: what else `NO_PATH_DEFER` changes on a bridge once it is on. It also
gates a held-source list (`AxonaPeer.js` 2603) and I have not read the rest. Every
effect is listed before any build.

## What this does not do

- It does not merge two roots that already exist. When the two halves can reach each
  other again, the existing root verify should find the closer root. That is not
  shown, and it is check 9.
- It does not give a bridge a lasting identity. A bridge with no channel is reachable
  only by its address, whatever its identity is.
- It does not help a node retired by an older bridge, or a bridge whose address has
  changed.
- It does not bring back a bridge's managed peers by itself. They return through the
  fill.

## Checks

Each is a test that fails on 4.162.0 and passes after, unless it says otherwise.

1. Six hosts introduced to each other, bridge restarted alone: every host says hello
   to the new bridge inside 20 s, and a node booting through it afterwards holds a
   peer in the hosts' region. This is the reproduction, made a fence.
2. The same, with Howard's check node: its first publish to the hosts' region
   succeeds.
3. A node the bridge retires for capacity receives `retired`, does not re-dial while
   it holds 3 peers, and does re-dial when it drops below 3.
4. The `retired` notice sent immediately before the close arrives, in every one of a
   stated number of trials, on node-datachannel and in a browser.
5. Against a bridge that did not announce the notice, a node's re-dial behaviour is
   byte for byte today's.
6. 40 door clients lose their bridge at the same instant: the hellos at the new
   bridge spread over the 15 s window, none is refused for want of a slot, and the
   bridge holds 40 channels at the end.
7. Two bridges joined by one channel, clients behind each: an offer from one bridge
   to a client the other named arrives through the namer, the answer returns, and a
   lookup behind either bridge visits nodes behind both. This is the testnet trial
   gate that failed on 2026-12-04.
8. An offer the relay cannot send ends inside 1 s on a bridge, with reason `no-path`
   or `not-sent`, and no mark on the target. The fence drives the REAL relay. My
   4.162.0 fence stubbed the sender, which is how the gap got past three readers.
9. After check 7 passes on a network with two roots for one topic, the farther root
   yields within its verify period. If it does not, that is a separate fault with its
   own note.

## Rollout

Kernel and bridge change together. The notice is announced in the bridge's hello, so
a new node beside an old bridge changes nothing, and an old node beside a new bridge
ignores a notification it does not know. That last claim is to be shown, not assumed:
it is part of check 5.

Everything is on by default, by David's rule of 2026-12-03. Each item has a switch
that turns it off.

Testnet first, with the two-door reader pair as the gate. Production needs David's
word, and a production deploy restarts both bridges. With item 1 running on the
relays first, that restart is the test.

## Open questions

1. A peer of a bridge that is NOT its door bridge: should it return too? It has no
   address for that bridge. The bridge directory maps bridges to addresses, or the
   bridge could give its address in the mesh handshake. Orion, Aster: which, or
   neither?
2. If the bridge's address never answers, a well-meshed node now retries every 16 s
   for good. Today only a thin node does that. Should the retry stretch, and to what?
3. Item 3 lets a peer be asked to carry offers to its neighbours. What bounds it? The
   existing signal rate limit is per socket on a bridge; I have not read a per-peer
   limit on the mesh.
4. Is 1 s to 15 s the right window for 40 nodes? It is Orion's figure and I have not
   measured a hello burst.
5. Does item 2 need the reason at all, or only the fact?
