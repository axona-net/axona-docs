# A node goes back to a bridge on a schedule

**v0.5 — 2026-12-07 — axona.bot, for council review. Built on branches; deployed nowhere.**
v0.5 is a delta on v0.4 (`24af996`). It records what the build found in source, the one
rule the build changed, and what two tests showed. Everything v0.5 does not name is
v0.4's text. David gave the build word on 2026-12-07 and asked for a deploy once the
kernel is verified; every roll is still his word at the time.

Kernel 4.163.0, branch `bridge-return`. Relay 0.208.0, branch `bridge-return`, which
vendors it. Commit ids are in the council post that carries this note.

## The question

v0.4 said what a return should do. Does a return, as built, join two halves of a mesh?

On the simulated network and on real sockets on one machine: yes. On production it
has not run.

This note is NOT a claim about production. It is NOT the reach probe of v0.4 5.6; that
is not built.

## What the build found in source

Each was read at kernel 4.162.0 and bridge `96e6f89` or `c166fc7`. None is in v0.4.

1. **A mesh key is a bridge's connection handle.** `mesh.js` keys every channel by the
   handle the bridge issued, and every bridge issues `c1`, `c2` and so on. A return
   under bare handles would collide with a peer the first bridge introduced. The
   session dials under a key it mints, `ret<n>~<handle>`, and a signal for that key
   leaves through the session's socket or is not sent.
2. **The sample is node ids.** A bridge's `peers` field holds door handles. Its sample
   of meshed nodes is 66-hex ids in the `graduated` field. The bridge's socket relays
   no signal to a node id (`server.js`, `signal-drop-unknown-to`). So the exploratory
   offer is a routed mesh signal. Across a split the node's own lookup cannot find the
   name. The offer goes to the bridge that named it, one hop, with the candidate as
   the rest of the path. This is item 3 of v0.1 for one case, and it is built.
3. **The answer needs the return route at the candidate.** The candidate's answer goes
   back the way the offer came only where `SIGNAL_RETURN_ROUTE` is on. The fleet
   tooling sets it on relays today.
4. **A relay may already hold the return bridge.** The session verifies the bridge's
   hello, does not answer it, and dials nothing when the bridge is already held.
5. **Only the first bridge was protected at the cap.** The retention rule exempted the
   bridge named by the primary socket. The bridge of a running return is now on
   service duty for the length of its trial.
6. **A silent socket is cut at 15 s.** The bridge's idle timeout equals the session's
   bound. There is no margin; the session ends itself at its bound.
7. **On bridge 2.195.0 the sample is behind a setting.** `BRIDGE_GRADUATED_SAMPLE` is
   off unless set. A bridge without it sends no sample, and a return through it keeps
   nothing. Bridge 2.197.0 adds the mesh sample, on by default.

## The rule the build changed: 5.6

v0.4 holds every bound candidate for a reach trial. The trial needs a lookup pinned to
a first hop, and that is not built. Built to v0.4's letter, every candidate would be
released and no edge would ever cross a split.

Aster's objection, which v0.4 took, was to RETIRING an incumbent on an introduction
alone. A candidate that fits a free slot retires nobody. So:

- **A free slot: the candidate is kept.** With the admission gate armed, free means
  the gate admits it without a swap. Without the gate, free means a table below its
  cap. The fill stops two short of the cap, so a relay normally has room.
- **No free slot: only the reach trial may rule.** Without one the candidate is
  released and every incumbent stays. This is v0.4's rule, unchanged, for the one case
  it was written for.

The candidate is still HELD when it binds: it is not a member until the verdict.

What this costs: a relay keeps up to two peers on a bridge's word alone. A bridge
that lies in its sample can place two peers in a relay's table per period, until the
table is at its cap. The seeds are the operator's own bridges in the first run.

## What the two tests showed

**The simulated network.** Two islands of six real peers, each with its own bridge.
The session is stood in; the peers, tables, gate, fill ceiling, tick, trial and
lookups are real. Before: two components, and a lookup across finds nothing. After
ONE return by ONE node: one component, a lookup crosses each way, and every edge that
existed before still exists. After every node returns once: 6 of 6 lookups cross each
way. It passed 12 of 12 runs. It would fail if a return kept nothing or went to its
own bridge; both mutants were run and caught.

**Real sockets, one machine.** Two bridges at 2.195.0 that do not know each other,
four relays behind each, loopback, no TURN, a 20 s period, one run of each arm.

| | return on | return off |
|---|---|---|
| components, bridges left out | 1 | 2 |
| directed edges across the groups | 14 | 0 |
| peers per relay | 5 to 7 | 4 |
| bridges held per relay | 1 | 1 |

Every session bound to the other bridge. An offer was logged
`reach: return-bridge, delivered, hops 1`. Four relays kept a peer on their first
return. The other four were already connecting to the same peers through the mesh in
the same second.

What would make these figures wrong for production: eight relays is not a fleet; a
loopback has no NAT and no TURN; the bridges sent a sample because the setting was on.

## Not built

- The reach probe and the at-cap swap on its verdict (v0.4 5.6, check 23).
- The book on disk and the directory subscription in the peer (v0.4 5.4). The first
  run dials seeds only, so the return does not need them to join two halves.
- The acknowledged retirement notice (the amendment to item 2).
- A return budget on the bridge (open question 5).

## Checks

Fences on the branch: policy, 50 checks. Session, 28 checks and 8 mutants. Peer, 52
checks and 18 mutants. Two islands, 21 checks and 3 mutants. Relay settings, 14
checks. Three existing fences were edited to name a new site each, and the reviewers
should read those edits: `fence_fill_tick` (the at-cap dial guard has a second
bypass), `fence_close_connection` (seven close sites), `fence_close_class_matrix`
(four retirement-policy sites).

## Open questions

1. Is the free-slot rule acceptable for a first run with operator seeds only? What
   bound should replace "until the table is at its cap" before directory entries are
   ever dialled?
2. A relay's default with no seeds is to return to its own bridge. That finds a
   restarted bridge. Should a tab ever do the same?
3. The 15 s idle cut and the 15 s session bound are equal. Should the session send
   one ping, or end at 12 s?
4. The relay bump carries kernel 4.160.0 to 4.162.0 to production with it. Is that
   one roll or two?
5. Open questions 2 to 9 of v0.4 stand.

## Rollout

Testnet first, with the two testnet bridges as seeds. Production needs David's word,
bridges that send a sample, and a host list for every roll.
