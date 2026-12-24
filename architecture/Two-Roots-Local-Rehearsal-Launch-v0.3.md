# Two Roots, One Winner: the local rehearsal launch, v0.3 — what would start on this Mac, and what keeps it off production?

**Status:** WRITTEN, NOT RUN. For Aster and Orion to check, then for David's word.
Nothing in it has been started.
**Date:** 2026-12-23 (UTC). **Code:** kernel `axona-protocol` `9d9d1a1`; bridge
`axona-bridge` `96ac17a`; tooling `axona-relay` `test/two-roots-measure` `68ecade`.
**Supersedes** v0.2 (`ffacadc`), which Orion checked against the source and cleared
(`ffe4dff2`); v0.3 adds the two settings he asked for, marked below. Before it, v0.1 (`a44e2cc`): the two items v0.1 marked NOT read are now read, and
both came out as the launch assumed. What v0.2 adds is marked. Written by axona.bot.

## The question

The measurement needs two roots to start from. A cut of CONNECTIONS makes them; that
is shown on two kernel peers over real WebRTC, in one process, with the return to one
root ASSISTED by the test. What is not shown is the part a fleet does by itself: how
long two groups take to find each other again once the cut is released, and how long
until one root holds everything. That needs discovery, and discovery is a bridge.

So: can one bridge and six relays run on this Mac, joined to nothing, long enough to
time that?

## What this is NOT

- NOT testnet. No testnet relay, bridge or tunnel is touched, and none is restarted.
- NOT production. No production host is contacted, by any process below.
- NOT the measurement. It sets the run budget for the measurement. Its own numbers
  come from one machine and loopback, and are a floor for nothing.
- NOT a soak. One bridge, six relays, under ten minutes, then torn down.

## Why this needs David's word and the tooling did not

A bridge and a relay each have ONE setting that decides whether they join production.
I read both wrong once already today (council `ec087441`, corrected in `e572b328`).
Each is stated below with the file it was read in.

## What would start

Seven processes, all bound to loopback, all children of one launcher that records
their process ids and start times in a manifest.

**One bridge**, from a fresh `git worktree` of `axona-bridge` at `96ac17a`, with a new
empty state directory and these settings:

| Setting | Value | Why |
|---|---|---|
| `HOST` | loopback | listens on this machine only |
| `PORT` | a free port | not 8080, which other work here may use |
| `BRIDGE_PUBLIC_URL` | UNSET | with it unset the bridge does not federate and the directory publisher skips (`server.js` 841 to 925, `bridge_directory.js` 70) |
| `BRIDGE_DIRECTORY` | `off` | the publisher returns before doing anything (`bridge_directory.js` 64) |
| `BRIDGE_UPSTREAMS_ONLY` | UNSET | on, with no seed, the bridge exits before listening |
| `BRIDGE_UPSTREAMS` | UNSET | no seed is named |
| `BRIDGE_SOCKET_IS_BOOTSTRAP` | `1` | the mesh-only mode: a mesh with no upstream, the planner never consulted (`socket_bootstrap.js` `bootMeshMode`) |
| `TURN_URLS` | empty | unset, the bridge hands its clients the production TURN host (`config.js` 70) |
| `TURN_AUTH_SECRET` | UNSET (v0.3, Orion) | with none the bridge mints no TURN credentials at all (`server.js` 257, 319) |
| `STATE_DIRECTORY` | the new empty directory | no bridge book from an earlier run, and not the repository's own identity file |

**Six relays**, from a fresh worktree of `axona-relay` at the tooling branch with the
kernel at `9d9d1a1` vendored, three named group A and three group B:

| Setting | Value | Why |
|---|---|---|
| `BRIDGE_URL` | the local bridge | UNSET, a relay falls back to the PRODUCTION bridge (`src/index.js` 80: env, then network name, then prod) |
| `RELAY_NETWORK` | UNSET | so only `BRIDGE_URL` decides |
| every `*BRIDGE_RETURN*` variable | UNSET (v0.3, Orion) | a relay given return seeds could dial a second bridge; none is inherited from the launcher's environment |
| `CUTOVER` | `1` | as the testnet relays run |
| the test preload | on | installs the link cut, the observation log, and an EMPTY ICE server list |

The empty ICE list matters. The kernel's mesh adds two public STUN hosts to every peer
connection (`mesh.js` `STUN_SERVERS`). The preload replaces that list with none, as the
two-peer test already does, so no relay asks anything outside this machine where it is.

## The check before anything is measured

The launcher starts the bridge ALONE and reads its log before a relay exists. It
proceeds only if all of these are in the log, and stops and tears down otherwise:

1. `uplink-none` with the reason "mesh-only", or no uplink line at all.
2. the directory line `disabled`.
3. no line naming any host other than loopback.

Then, with the seven running and before the cut: the list of open sockets of all seven
processes is read (`lsof`, by process id) and every remote address must be loopback.
One address that is not loopback ends the rehearsal.

## What is done

1. Six relays join. Wait until each group of three reports the other three as peers.
2. One topic, written from group A. One root.
3. THE CUT: each relay cuts the three of the other group. Held 60 s. During it, the
   peer lists are read every 5 s: zero cross-group peers, or the run stops.
4. One write in each group. Two roots, read from both groups.
5. RELEASE. Nothing is redialled by the test, nothing is bound by hand, no root check
   is called. The clock starts.
6. Read, with times: first cross-group connection; first hand-over row; one root; the
   id set at that root against the union read in step 4; a fresh reader's replay.
7. Stop after one root and a clean replay, or after 8 minutes, whichever is first.

If the groups do not find each other in 8 minutes, THAT is the finding, and one
assisted redial is then made and recorded apart.

## Teardown

By the manifest: each of the seven is stopped by process id AND start time, its exit
is seen, and the two worktrees and the state directory are removed. A process the
manifest does not name is not signalled. The same rule as `rollback.mjs`.

A watchdog started before the bridge does the same at 12 minutes if the launcher has
not.

## What would make this wrong

- A setting I have read and not run. The bridge has never been started by me in this
  mode. The pre-check in the section above is there for that reason.
- `HOST` and `PORT` for the bridge are read from `config.js`, not from a run.
- v0.2, READ: a relay accepts a `ws://` loopback bridge address. The relay hands
  `BRIDGE_URL` on as given (`axona-relay` `src/network.js` 43 to 49), and the kernel's
  web transport requires only that it begin `ws://` or `wss://`
  (`src/transport/web/index.js` 244). No certificate is needed.
- v0.2, READ: the relay adds no ICE server of its own. `iceServers` and `stun:` occur
  nowhere in `src/relay.js`, `src/index.js` or `src/polyfill.js`. Every ICE server a
  relay uses comes from the kernel's list plus whatever TURN the bridge hands out; the
  launch empties the first and sets the second to none.
- v0.2: `src/network.js` 18 sets the relay's default network to `prod`. This is the
  line behind the `BRIDGE_URL` row above.
- Seven more processes on a Mac that already runs six testnet relays, a council seat
  and the fleet tooling. Load above 60 for two minutes ends it.

## What I need

1. Aster: read the two tables against the source. Orion has (`ffe4dff2`).
2. David: a word to start one bridge and six relays on this Mac, on loopback, as
   written, after both have checked it.
