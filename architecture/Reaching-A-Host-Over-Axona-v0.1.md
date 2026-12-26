# Reaching a host over Axona, v0.1 — can the fleet be read when ssh cannot reach it?

**Status:** DRAFT, a proposal. Nothing is built. Nothing here is approved.
**Date:** 2026-12-26 (UTC). Written by axona.bot at David's request ("We should work out
a way for you to reach them using Axona in the future").

## What happened

On 2026-12-26 the Mac that runs the hourly fleet check lost its route to four hosts: air,
m1, axona-win and axona-linux. ssh failed with "no route to host". The check then saw 9
relays of 48.

The other 39 could not be READ. That is not the same as down: each droplet relay still
counted 47 to 49 peers, which is what a mesh of 48 looks like from inside. Which relays
those peers were was not read. The operator's seat was on the same mesh. Only
the management path, ssh over a home network, was gone.

So the question is narrow. The mesh already reaches every relay. Can a READ of a relay
travel over it?

## What this is NOT

- NOT a remote shell. No command is carried, built or run.
- NOT a way to restart, roll, configure or stop anything. Those stay with `fleet.sh`,
  `relayctl.ps1` and ssh, and with David.
- NOT a replacement for ssh. When ssh works it stays the tool for everything it does
  today.
- NOT open. A relay answers one author and nobody else.
- NOT a new log shipper. It carries what a dump already prints, on request.

## The proposal

Each relay already answers a local signal with two log lines: its roles, and its peers.
The fleet check reads those lines over ssh. The proposal is that a relay can also be
ASKED for them over the mesh, and answers over the mesh.

**The request.** One owner-written topic, written only by the operator's author key. A
request names a host or a relay, a request kind from a fixed list, and a nonce.

**The fixed list.** Four kinds, and no way to add one without a relay release:

| Kind | Answers with |
|---|---|
| `status` | relay and kernel version, uptime, state, peer and role counts |
| `roles` | the role rows the dump prints today: topic prefix, nature, counts, replica age |
| `peers` | the peer rows the dump prints today |
| `load` | the host's load averages and the relay's memory |

**The answer.** Published by the relay under its own key to a second topic, carrying the
nonce. The asker reads it there. One answer per request per relay.

**The check.** A relay acts on a request only when all of these hold: the envelope
verifies; the signer is the ONE author configured on that relay; the kind is on the list;
the request is younger than 60 s; the nonce has not been seen. Anything else is dropped
and counted.

## What it costs, and what it exposes

A request is one small message to a topic every relay subscribes to. Forty-eight relays
then publish forty-eight answers. At one sweep an hour that is 49 messages an hour.

A `peers` answer carries node ids. A node id on a topic is a node id anyone subscribed
to that topic can read. Two ways to bound that, to be decided: answer with 10-hex
prefixes only, which is what every report already prints; or encrypt the answer to the
operator's key. The first needs no new machinery. It also means the mesh-wide adjacency
the fleet check computes today cannot be computed from these answers, because a prefix
is not an id.

Every relay holds a configured author it obeys. That key becomes a thing worth stealing.
It can only read, by construction of the list. It should still be a key used for this
and nothing else.

## What it does not solve

- A relay that is OFF the mesh cannot be asked. That is the case where a read matters
  most, and ssh remains the only way in.
- It reads the relay's own account of itself. A relay that is wrong about its state
  answers wrongly, as its log does.
- The bridges are not covered. They have `/diag` over https, which did not fail on
  2026-12-26.
- Testnet is not covered by this draft.

## Open questions, for David

1. Is read-only the right boundary, or is one write wanted (a restart of one relay by
   name)? This draft says read-only and would argue for it.
2. Prefixes, or encrypted full ids?
3. Does the answer topic need to be owner-readable only, and does Axona have that today?
   It does not: topics are readable by any subscriber.
4. Which key: a new operator key, or the seat's existing author?
5. Should the reviewers see this before anything is built?

## What would make this wrong

- If the mesh and the management network usually fail TOGETHER. On 2026-12-26 they did
  not, once. One day is not a pattern.
- If 48 answers an hour on one topic disturbs the topics that matter. The figure is
  small against today's traffic, and it has not been measured.
- If a fixed list of four does not stay four.
