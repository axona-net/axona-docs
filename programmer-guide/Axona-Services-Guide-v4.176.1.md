# Axona Services Guide

*(kernel 4.176.1 · relay 0.222.0 · bridge 2.212.0 · revised 2026-12-28. Versioned
with the protocol it describes. Every setting, default and flag below was read
from the source at those versions.)*

> **Corrections.** Corrections made between releases of this document are
> collected in [errata.md](errata.md). Where the errata and this document
> disagree, the errata is correct.

What do you run when a topic has to stay answerable after the last browser tab
closes?

The other programmer-guide documents teach the **library**: how to build your
own peer with `@axona/protocol`. This guide covers the **services**, the
programs you run and do not write. They are the signaling **bridge**, the
**relay** with its console, CLI, MCP server and desktop app, the
**directory and federation** that tie bridges together, and the **PoW
collector**. Read it if you operate an Axona deployment, wire an agent into the
network, or need nodes that stay online.

- **Protocol kernel**: [@axona/protocol](https://github.com/axona-net/axona-protocol) v4.176.1
- **Wire version**: 4.0 (`WIRE_VERSION`); kernel version 4.176.1 (`KERNEL_VERSION`)
- **Networks**: two, and they are SEPARATE. Production is the federated pair
  `wss://bridge.axona.net` and `wss://bridge-west.axona.net`. Testnet is
  `wss://testnet.axona.net`. A peer joins one or the other. This guide does not
  say which kernel a live bridge runs today. Ask the bridge: `/healthz` returns
  its bridge version and kernel version (§2).
- **Companion docs**:
  - [Quick Start](Quick-Start-v4.176.1.md) · [Programmer Guide](Axona-Programmer-Guide-v4.176.1.md) · [API Reference](Axona-API-Reference-v4.176.1.md): the library.
  - [AI Grounding](Axona-AI-Grounding-v4.176.1.md) · [AI Reference](Axona-AI-Reference-v4.176.1.md): building with an AI assistant.
  - [Architecture](../architecture/Axona-Architecture.tex): how the bridge and transport work underneath.

> **Library and services.** A *peer* is what the library gives you: a node
> identity, a transport and a pub/sub manager, inside a browser tab, a Node
> process or an agent. The library is enough to build a complete app. The
> services exist because some jobs outlive one tab. The **bridge** brokers the
> first WebRTC handshake between two strangers. A **relay** is a node that
> stays online and takes topic roles. The **CLI, MCP server and desktop app**
> let shells, agents and people without a terminal use the network. None of
> them is privileged. A service is NOT an authority. It is a peer that
> volunteered to stay online.

---

## 1. The service map

```
                      +----------------------------------------------+
   browser apps  ---> |  BRIDGE   wss://bridge.axona.net (+ west)     |
                      |  - WebSocket rendezvous (first handshake)     |
                      |  - TURN credentials (coturn beside it)        |
   relays / CLI / --->|  - embedded peer: uplink to another bridge,   |
   MCP / desktop      |    publishes its entry to the DIRECTORY topic |
                      +-----------------------+----------------------+
                                              |  (after signaling, peers
                                              v   talk WebRTC)
                      +----------------------------------------------+
                      |  RELAY   "a subset of the bridge"            |
                      |  a headless peer that joins the mesh and     |
                      |  host()s its keyspace neighbourhood:         |
                      |  roots, backups, replay for nearby topics    |
                      |  entry points: console/TUI . CLI . MCP       |
                      |  server . desktop app                        |
                      +----------------------------------------------+
```

| Service | Package / entry | What it is | Runs where |
|---|---|---|---|
| **Bridge** | `axona-bridge` (`src/server.js`) | Signaling rendezvous, TURN credential minting, and an embedded peer that federates and advertises itself | A server (systemd, or a Docker stack) |
| **Relay, console** | `axona-relay` (`src/index.js`, bin `axona-relay`) | Headless node that hosts its keyspace neighbourhood; dashboard or plain log | A machine you keep online |
| **Relay, CLI** | `axona-cli` (`src/cli.js`) | One `pub`, `sub` or `pull` from a shell, then exit | Anywhere with Node 20+ |
| **Relay, MCP server** | `axona-mcp` (`src/mcp.js`) | One long-lived peer with a durable AUTHOR key, exposed as agent tools over MCP/stdio | Spawned by the agent host |
| **Relay, desktop app** | `axona-relay/desktop` (Electron, macOS) | A menu-bar relay with no terminal | A Mac |
| **PoW collector** | `axona-relay/pow-collector.js` (`npm run collect`) | Subscribes to the PoW-bench results topic and archives it | A machine you keep online |
| **Directory / federation** | kernel `src/bridgeDirectory.js`, bridge `src/bridge_directory.js` | A behaviour, not a process: bridges advertise, clients rank and fail over | Inside bridges and clients |

The same `@axona/protocol` kernel runs in every box above. There is no server
build. A bridge is a peer that also terminates WebSockets. A relay is a peer
that also calls `host()`.

**No service keeps its node id.** A bridge, a relay, a CLI call and an MCP peer
each mint a new transport identity on every start, in memory, written nowhere.
There is no identity file for a node and no setting that creates one. What can
persist is an AUTHOR key: the MCP peer's, and a federated bridge's.

---

## 2. The Bridge

### What it is

A **bridge** is the one piece of fixed infrastructure Axona needs, and it is
needed at the START of a connection. Two browsers that have never met cannot
exchange WebRTC offer and answer on their own. They need a rendezvous both can
reach. The bridge is that rendezvous. It does three jobs:

1. **WebSocket signaling.** It relays the offer, answer and ICE candidates
   between two peers until their WebRTC data channel is open. After that the
   two peers talk directly.
2. **TURN credentials.** A **coturn** server runs beside the bridge. The bridge
   mints short-lived TURN credentials from a shared secret
   (`TURN_AUTH_SECRET`) and hands the TURN URLs (`TURN_URLS`) to clients, so
   NAT pairs that cannot connect directly can relay through coturn.
3. **An embedded peer.** The bridge process also joins the network as a node.
   With the directory on and a public URL set, that peer uplinks to another
   bridge (§5) and publishes this bridge's entry to the directory topic.

Once a client is meshed the bridge lets it go. A bridge holds up to
`BRIDGE_MAX_PEERS` admitted sockets (default 32); above that it closes the
sockets of peers that report a working mesh, with close code **4200**. Those
peers keep their WebRTC channels. A relay log line reading `state=graduated`
is this, and it is healthy.

> A bridge cannot forge a publish: every envelope is signed by its author. Any
> number of independent bridges can coexist; clients rank them and fail over
> between them (§5).

### Running one

The `axona-bridge` repository ships two paths. Both are written up in
**`axona-bridge/deploy/INSTALL.md`**, which is the operator manual.

**Path A, the installer.** On a fresh Ubuntu or Debian host it installs the
bridge as a systemd service, nginx with a Let's Encrypt certificate, and
coturn:

```bash
curl -fsSL https://raw.githubusercontent.com/axona-net/axona-bridge/main/deploy/install.sh \
  | sudo BRIDGE_DOMAIN=bridge.example.net LETSENCRYPT_EMAIL=you@example.net bash
```

Read the script before you pipe it to a root shell. It writes the bridge's
settings to `/etc/axona-bridge.env` and checks out the code to
`/opt/axona-bridge` (override with `INSTALL_DIR`).

**Path B, Docker Compose.** The stack is the bridge, **Caddy** for automatic
TLS, and coturn:

```bash
cp .env.docker.example .env      # set DOMAIN, PUBLIC_IP, TURN_AUTH_SECRET
docker compose up -d --build
curl https://bridge.example.net/healthz
# → {"status":"ok","version":"2.212.0","kernelVersion":"4.176.1"}
```

`DOMAIN` and `PUBLIC_IP` are read by the Compose file, for Caddy and coturn.
The bridge process itself does not read them.

A bridge started with `npm start` and no settings is local. It has no
`BRIDGE_PUBLIC_URL`, so it advertises nothing and dials no other bridge.
`BRIDGE_UPSTREAMS` alone does not change that; it is dialled without a public
URL only when `BRIDGE_UPSTREAMS_ONLY=on`.

### Configuration

Bridge settings are environment variables: `/etc/axona-bridge.env` under
systemd, or the Compose `.env`. Most are resolved in `src/config.js`, which
also accepts them as arguments when the bridge is embedded in another program.
These are the ones an operator sets or reads. `axona-bridge/README.md` has the
longer table, including the graduation, nursery and mesh pool tuning left out
here.

| Var | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | TCP port |
| `HOST` | `0.0.0.0` | Bind address. The installer writes `127.0.0.1`, so the reverse proxy on the same host is the only way in |
| `HEALTHZ_TOKEN` | unset | Gates the full `/healthz` body and `/diag`. Unset means neither is available |
| `LOG_LEVEL` | `info` | `debug` adds every ping and signal relay |
| `REQUIRED_WIRE_MAJOR` | `4` | A `client-hello` on another wire major is closed with 4426 |
| `MIN_KERNEL_VERSION` | `3.15.0` | Floor on a hello's `version` when its major is below 3; below it, close 4426 |
| `MIN_PEER_VERSION` | `1.1.0` | Floor on every hello's `version`, whatever its major |
| `MIN_PEER_APP_VERSION` | `3.15.0` | Floor on a hello's `version` when its major is 3 or higher; below it, close 4426 |
| `STRICT_MIN_KERNEL` | unset | When set, close 4426 on any hello whose `kernelVersion` is missing or below it |
| `HELLO_TIMEOUT_MS` | `5000` | How long a new socket has to send its authenticated hello |
| `IDLE_TIMEOUT_MS` / `IDLE_CHECK_INTERVAL_MS` | `15000` / `5000` | A socket silent this long is terminated; how often the sweep runs |
| `FLEET_ALLOWLIST` | unset | Comma-separated node ids. When set, only those identities are admitted. Unset admits all |
| `TURN_AUTH_SECRET` | unset | Shared with coturn's `static-auth-secret`. Unset means no TURN credentials are minted |
| `TURN_URLS` | `turn:turn.axona.net:3478` | Comma-separated TURN URLs handed to clients. The directory entry carries them only when the variable is set, never the default. Set your own, and list only what is served |
| `BRIDGE_MAX_PEERS` | `32` | Admitted sockets held before graduation (close 4200) begins |
| `BRIDGE_NURSERY` | `on` | Hand a newcomer a bounded set of `BRIDGE_ANCHOR_K` (default 8) anchors, not the whole peer list. `off` also disables graduation |
| `BRIDGE_DIRECTORY` | `on` | `off` = no directory entry and no federation: an isolated network |
| `BRIDGE_PUBLIC_URL` | unset | The `wss://` URL this bridge advertises. Without it nothing is published and no uplink is dialled, whatever `BRIDGE_DIRECTORY` says |
| `BRIDGE_DIRECTORY_MIN_UPTIME_MS` | `300000` | Uptime required before the bridge advertises itself (the establishment gate, below) |
| `BRIDGE_DIRECTORY_MIN_PEERS` | `3` | Mesh peers required before it advertises |
| `BRIDGE_DIRECTORY_POLL_MS` | `15000` | How often a bridge that is not yet established rechecks the two gates |
| `BRIDGE_UPSTREAMS` | unset | Comma-separated bridges to uplink to, tried first |
| `BRIDGE_UPSTREAMS_ONLY` | `off` | `on` = dial only `BRIDGE_UPSTREAMS`. If none answers the process exits non-zero before it advertises or listens. For a test bridge that must never join production |
| `STATE_DIRECTORY` | unset (working directory) | Where `bridges.json` (the bridge book) and `author.json` (the author key) live |
| `BRIDGE_BOOK_PATH` / `BRIDGE_AUTHOR_PATH` | under `STATE_DIRECTORY` | Explicit paths for those two files |
| `BRIDGE_LAT` / `BRIDGE_LNG` | `38.0` / `-77.0` | The bridge's location in its directory entry |
| `BRIDGE_REGION_LABEL` | `bridge (<lat>, <lng>)` | Human label in the directory entry |
| `BRIDGE_REGION` | `bridge` | `bridge` mints the node id in the system region `0xFF`. `geo` mints it from `BRIDGE_LAT`/`BRIDGE_LNG`, a client region. A kernel that does not honour the choice makes the bridge refuse to start |
| `BRIDGE_NEVER_ROOT` | unset = fence ON | `0` turns the fence off. See "Roots" below before choosing |
| `BRIDGE_KERNEL_LOG` | `off` | `on` forwards the embedded peer's info, warn and error events into the bridge log as `kernel:<event>` rows |

The only key a bridge persists is its AUTHOR key, and only when the directory
is on and `BRIDGE_PUBLIC_URL` is set. Its node id is new on every start.

### The establishment gate

A bridge does NOT advertise itself the moment it starts. It waits until it has
`BRIDGE_DIRECTORY_MIN_UPTIME_MS` of uptime AND `BRIDGE_DIRECTORY_MIN_PEERS`
mesh peers. Then it publishes its directory entry, and republishes every hour.
Every publish rechecks the gate, so a bridge whose mesh has emptied defers
(`directory:publish-deferred`) until it has peers again.

There are two reasons:

1. A bridge that says "connect to me" before it can carry traffic is
   advertising a promise it cannot keep. A launch publish is worth nothing
   anyway. Nobody is listening to a mesh the bridge has not joined.
2. At launch a bridge is the ONLY candidate for its own directory topic. Its
   routing table is empty, so nobody is closer to that address than it is.
   With the fence on it refuses to root the topic it is publishing. Before
   kernel 4.48.0 the declined message was routed back to the only node
   available, itself, without bound. The bridge source records that this took
   a production bridge down for about 50 minutes on 2026-07-27.

What you will see in the log while it waits:

```
directory:awaiting-establishment {"upMs":15703,"peers":44,"needUptimeMs":300000,"needPeers":3}
directory:established           {"upMs":302076,"peers":45,"minUptimeMs":300000,"minPeers":3}
directory:published             {"url":"wss://bridge.example.net","reason":"established","region":"eagle"}
```

A bridge sitting in `awaiting-establishment` is serving traffic. It is not yet
listed for other people to bootstrap through.

### Roots

What should a bridge do when it is the node closest to a topic?

The DEFAULT answer is the bridge fence. With `BRIDGE_NEVER_ROOT` unset the
embedded peer is built with `neverRoot` on (`src/bridge_engine.js`), and the
kernel refuses every topic role for it. The principle is that a bridge
transports and introduces and holds no data.

`BRIDGE_NEVER_ROOT=0` turns the fence off, and the bridge then takes roles like
any other node. The bridge README states that both production bridges run with
the fence off, and why: a bridge that some other node did not dial still
appears in that node's neighbour answers, can be the closest node to a topic,
and with the fence on refuses the root, which strands the topic. That is
[axona-protocol#69](https://github.com/axona-net/axona-protocol/issues/69). Read
"Roots and BRIDGE_NEVER_ROOT" in `axona-bridge/README.md` before you run a
federated bridge on the default. The fence is safe on a bridge that never
federates (`BRIDGE_DIRECTORY=off`).

One guard holds either way. The directory publisher does not call `host()`. A
bridge never hosts a topic it was not routed to.

### Health and introspection

- `GET /healthz`, no token: `{status, version, kernelVersion}`. Always HTTP
  200. `status` is `ok`, `degraded` or `unknown`. `degraded` means the embedded
  peer's admission reads saturated at that instant, and the bridge README
  records a healthy idle bridge reading `degraded` for part of each minute.
  Read the token body before acting on it.
- `GET /healthz` with header `X-Healthz-Token: <token>`: the operator body.
  Among its keys: connection counts, the version floors, `uptimeS`, `nursery`,
  `signals`, `axona` (the bridge's node id, region label, synaptome size),
  `directory` (`enabled`, `url`, `known`), `uplink`, `meshDegree`, `fill`,
  `admission` and `loop` (event-loop stall counters). A wrong token gets the
  short body, not an error.
- `GET /diag` with the token: per-connection detail. Without the token it
  answers 404.

Each bridge has its own token. Keep it out of scripts you publish.

---

## 3. The Relay

### What it is

A **relay is a subset of the bridge**: the embedded-peer half, with no
WebSocket server and no TURN. It is the same stack a browser peer runs, in Node
with the `node-datachannel` WebRTC binding. You keep it online so the network
has durable members. Four things follow from being online:

1. It routes. DHT lookups forward through it.
2. It relays WebRTC signaling for other peers, so two meshed peers can open a
   channel with no bridge in the path. `MESH_RELAY=0` turns that off.
3. It **hosts**. At start a relay calls `peer.host()` with no topic. That
   volunteers the node for its own keyspace neighbourhood: it is recruited as a
   root or a backup for whatever topics land near its id, and it stores and
   serves their messages without subscribing to them.
4. It serves metrics for topics it roots. Any root publishes a signed snapshot
   to the topic's derived `metricTopic(T)` while a subscriber's metrics lease
   is fresh. The cadence is 20 s (`METRICS_PUB_MS`) and publishing stops 70 s
   after the last renewal (`METRICS_LEASE_MS`). The snapshot carries
   `current_count`, `seq`, `subscribers`, `bytes` and `publishes`. A relay has
   no metrics loop and no metrics setting of its own.

### Hosting is decided by ADDRESS

Can you point a relay at a topic and tell it to keep that topic alive? Only if
the relay is already near it.

`host(topic)` throws unless the node's address belongs to the topic:

- **`ROLE_OUT_OF_REGION`** when the node's region is not the topic's region. A
  topic is hosted only by nodes in its own region. This rule is on by default.
- **`HOST_NOT_IN_NEIGHBOURHOOD`** when the node knows K other nodes that are
  all closer to the topic than it is. K is 6 at the kernel's default of two
  root replicas. A node that knows fewer than K other candidates cannot prove
  it is excluded, and is allowed.

Owning a topic, publishing to it or caring about it are NOT reasons to host it.
`host()` with no topic never throws these: hosting your own neighbourhood IS
the address rule.

A relay's id is random within its region and new on every start, so you cannot
place one relay on one topic. What you control is the region and the count. To
keep a topic's backlog answerable, run relays in the topic's region; each one
covers the neighbourhood its id lands in. `RELAY_TOPICS` asks for named topics
on top of that, and a refusal is logged as `ERR host <topic>: …` and the relay
carries on.

### Identity

A relay has no persistent identity. Every start mints a new keypair and a new
node id in the configured region, in memory. A restarted relay rejoins as a
different node in a different neighbourhood. Run it twice and you have two
unrelated nodes; there is no primary instance and no shared file or lock.

### Running one

Node 20 or later.

```bash
cd axona-relay
npm install        # fetches the node-datachannel native binary
npm start          # live dashboard on a TTY
npm run probe      # plain timestamped log lines (RELAY_TUI=0), for pipes and services
```

The startup banner names what is running:

```
[2026-12-28 14:02:11] axona-relay v0.222.0 [EPHEMERAL] (kernel v4.176.1)
[2026-12-28 14:02:11] node <66 hex>
[2026-12-28 14:02:11] region eagle (…)  bridge wss://bridge.axona.net
```

In plain mode the relay then prints one status line a second:

```
state=open peers=19 synaptome=19 mesh(open/bound)=15/18 roles=52 subs=0
```

`state` is the bridge socket: `open`, `connecting`, `stale`, `disconnected`,
`graduated` (the bridge released the socket, §2), `mesh-only` or
`upgrade-required`; `down` is printed when the transport reports none. `mesh(open/bound)` is WebRTC channels open and channels
that completed the authenticated handshake. `roles` is topic roles held.
`DEGRADED` at the end of the line means channels are open that the handshake
has not bound; one such line is a transient, a run of them is a fault.

A relay survives a bridge outage. A failed first connect is retried, 20 s per
attempt, with a wait of 2 s times the attempt number, capped at 30 s. Uncaught
errors are logged and the process continues. `q`, Ctrl-C and SIGTERM run a
graceful leave that hands the relay's roots and backups to other nodes.

### Configuration (env)

| Var | Default | Meaning |
|---|---|---|
| `RELAY_NETWORK` | `prod` | `prod` (`wss://bridge.axona.net`) or `testnet` (`wss://testnet.axona.net`) |
| `BRIDGE_URL` | unset | Explicit bridge URL. Overrides `RELAY_NETWORK` |
| `RELAY_REGION` | unset | `auto`, a region name (`eagle`), or a code (`0x89`). Sets the region of the node id. An unknown name stops the relay at start. `auto` makes one outbound IP-geolocation request, then falls back to the OS timezone |
| `RELAY_LAT` / `RELAY_LNG` | `37.77` / `-122.42` | Region by coordinate, used when `RELAY_REGION` is unset. The default is San Francisco, region `grizzly` |
| `RELAY_TUI` | auto (TTY) | `1` forces the dashboard, `0` forces the plain log |
| `RELAY_HOST_KEYSPACE` | `1` | Host this node's keyspace neighbourhood. `0` hosts only `RELAY_TOPICS` |
| `RELAY_TOPICS` | unset | Comma-separated topic names to host, subject to the address rule above |
| `RELAY_TOPIC_REGION` | the relay's own region | Region for `RELAY_TOPICS` |
| `RELAY_WATCHDOG_MS` | `30000` | Stall budget for the watchdog below. `0` turns it off. Anything but a non-negative integer stops the relay at start |
| `RELAY_DUMP_DIR` | `<checkout>/dump-requests` | Directory watched for a dump request (below) |
| `RELAY_BRIDGE_RETURN` | on | `0` turns off the periodic return to a bridge. With it on, a relay goes back to a bridge every period, whatever its peer count, which is how a restarted bridge is found again |
| `RELAY_BRIDGE_RETURN_SEEDS` | unset | Comma-separated `ws://` or `wss://` addresses of OTHER bridges the return may dial. A malformed address stops the relay at start |
| `RELAY_BRIDGE_RETURN_PERIOD_MS` | kernel default | The return period. An integer of at least `10000` |
| `RELAY_BRIDGE_RETURN_KEEP` | kernel default | About one relay in N keeps the bridge it returned to. `0` to `4096`; `0` = none |
| `MESH_RELAY` | on | `0` pins the relay to bridge-only signaling |
| `RELAY_STOP_FILE` / `RELAY_STOP_FRESH` | unset | Set by the Windows service wrapper, not by you. Writing the stop file asks the relay for a graceful leave |
| `RELAY_PROBE` | `1` | The probe worker: a request file dropped into the probe directory makes this relay measure round-trip time to named nodes. `0` turns it off |
| `RELAY_PROBE_DIR` / `RELAY_PROBE_POLL_MS` / `RELAY_PROBE_LABEL` | `<checkout>/probe-requests` / `10000` / unset | Where probe requests are read, how often, and the label written into results |

Bridge precedence: `BRIDGE_URL` › `RELAY_NETWORK` › `prod`. Region precedence:
`RELAY_REGION` › `RELAY_LAT`/`RELAY_LNG` › the San Francisco default.

The relay also reads a set of arming switches that change mesh behaviour and
default to off: `RELAY_SYNAPTOME_MAINTAIN`, `RELAY_ADMISSION_GATE`,
`RELAY_ATTEMPT_GUARD`, `RELAY_PRESENCE`, `RELAY_SYNAPTOME_KNEAR`,
`RELAY_MESH_POOLS`, `RELAY_LEDGER_ENFORCE`, `AXONA_FRAME_REGISTRY` and
`LAT_TRACE`. They are for controlled experiments. A relay refuses to start on a
combination that is unsafe, and says which. Leave them unset unless you are
running such an experiment; `src/relay.js` documents each.

### The stall watchdog

What happens to a relay whose event loop stops?

Without a watchdog, nothing. The process keeps its sockets, its service state
reads Running, and the one thread that could log the problem is the one that
stopped. So a second thread watches the first (`src/watchdog.js`). The main
thread posts a beat every second. A worker thread counts the beats it did NOT
receive. After 30 missed beats in a row, at the default `RELAY_WATCHDOG_MS` of
30000, it writes `event-loop-stalled` to the log, on Windows writes a minidump
of the process to `relay-logs/`, and kills the process. A loop that recovers
after missing at least half the budget is logged as
`event-loop-stall-recovered` and lives. The watchdog counts beats and reads no
wall clock, so a machine that sleeps is not read as a stall.

The watchdog turns a frozen relay into a dead one. It does not bring the relay
back. **On a host with no supervisor a killed relay stays down.**

| How the relay was started | Restarted after a kill? |
|---|---|
| Windows service (`windows/relayctl.ps1`, below) | YES. The wrapper exits non-zero and the service's failure actions restart it after 10 s, 30 s, then 60 s |
| launchd agent (`deploy/launchd/`, `KeepAlive`) | YES |
| systemd unit with `Restart=always` | YES |
| `add-relays.sh`, `start-fleet.sh`, `roll-fleet.sh` (`nohup node …`) | NO |
| A boot or login job that runs `add-relays.sh` once | NO. It starts relays and exits. It watches nothing |
| `scripts/fleet.mjs` | NO. The dashboard shows the slot's state as `exit` plus the code or signal |

If your relays run under the last three rows, count them on a schedule.

### Reading a relay: `health-dump` and `peer-dump`

A headless relay listens on no port. To ask it what it holds, ask for a dump.
It answers with two log lines, in its own log and nowhere else.

There are two ways to ask:

- **A request file.** Rewrite `dump-requests/request` in the checkout. Every
  relay started from that checkout polls the file's modification time every
  2 s and dumps once per change. `bash relay-dump.sh` does this on macOS and
  Linux and prints what each relay wrote; `relayctl.ps1 dump` does it on
  Windows.
- **SIGUSR1** to one process, where the platform has it, for example
  `systemctl kill -s SIGUSR1 <unit>`.

Both are read-only.

`health-dump` carries counts and per-role rows:

| Field | What it tells you |
|---|---|
| `peers`, `synaptome` | Routing-table size |
| `subscriptions` | This node's OWN subscriptions, not subscribers seated on it |
| `roles`, `rooted` | Topic roles held, and how many are roots |
| `rolesComplete` | `false` = the kernel could not read its roles. That is not the same fact as holding none |
| `saturated` | The admission verdict: this node is refusing new roles |
| `helloPressure`, `servicePressure` | Measured load, each a ratio against a deadline. At 1.0 the deadline has been missed |
| `tickLagMaxMs`, `tickStalls`, `worstObligation`, `overdueFrac` | The measurements behind the two pressures |
| `degree`, `ledger`, `meshAttempts` | The kernel's mesh degree report, the channel ledger's counters, and the mesh's attempt and reject counters. Each is `null` when it could not be read |
| `bridgeReturn` | The periodic bridge return: armed, sessions, outcomes |
| `seated[]` | One row per role |

Each `seated` row is `{topic, isRoot, nature, subs, kids, cache, replicaAgeMs,
backupOf}`. `topic` is the full topic id. `nature` separates a root from a
backup. `subs` is subscribers seated on this role, `kids` is child relays,
`cache` is messages held. `replicaAgeMs` is how long ago this node last
recorded a replica. `backupOf`, new in kernel 4.176.0, is the full id of the
node a BACKUP role last took a replica from, and `null` for any other role. It
lets you name a topic's root from the relays that back it up.

Read `subs`, `cache` and `nature` together. A backup with `subs: 0` and
`cache: 0` is an ordinary standby. And several relays each reporting "nothing
here" is several local facts. It is NOT proof the topic is empty anywhere else.

`peer-dump` names this relay and the nodes it holds a channel to:
`{nodeId, relay, kernel, complete, count, synaptome, peers[], unbound}`. Each
peer is `{id, link, rttMs, state, cls, openMs}`. `link` is `ws` (the bridge
socket), `webrtc` (a direct channel), `turn` (a channel relayed through TURN)
or `mesh` (a channel whose path is not yet known). `unbound` counts
routing-table entries with no open channel. `complete: false` means the list
could not be read, which is different from an empty list.

A `peer-dump` line carries node ids. Treat the log that holds it accordingly.

### Running a fleet from a terminal

`scripts/fleet.mjs` launches several relays as child processes of one command.
It is pure Node and takes flags, not environment variables:

```bash
git clone https://github.com/axona-net/axona-relay.git
cd axona-relay
npm install
node scripts/fleet.mjs --region grizzly --count 10 --network testnet
```

| Flag | Default | Meaning |
|---|---|---|
| `--region <name or code>` | `eagle` | Region every relay in the fleet joins |
| `--count <n>` | `1` | Relay processes to launch |
| `--network <prod or testnet>` | `prod` | Which network to bootstrap from |
| `--bridge <wss-url>` | unset | Explicit bridge URL. Overrides `--network` |
| `--stagger <ms>` | `600` | Gap between launches, so N handshakes do not land on the bridge at once |
| `--raw` | off | Stream each relay's log lines in place of the dashboard. Also what you get when stdout is not a TTY |
| `--heal-delay <ms>` | `5000` | Pause between relays on a rolling stop or restart |
| `--leave-timeout <ms>` | `45000` | How long to wait for one relay's graceful leave before a hard kill |

The dashboard is one table, one row per relay: node, state, peers, mesh, roles,
subs and recent trouble events. Three keys drive it. `r` restarts the fleet in
place, one relay at a time, waiting for each replacement to mesh before the
next leaves. `d` writes every relay's full latest event lines to a
`fleet-events-<time>.log` file. `q` or Ctrl-C stops the fleet one relay at a
time. It is never a mass stop: a relay hands its roles to the relays still
alive, and a fleet that stops all at once has no heirs.

The fleet lives as long as the terminal does, and a relay that dies is not
respawned.

### Running a fleet in the background (macOS, Linux)

Three scripts in the repository manage relays started with `nohup`. Each takes
its inputs as environment variables and proves each step from the relay's own
log, not from an exit code.

- `add-relays.sh` grows a fleet to a target and never touches a running relay:
  `TARGET=6 EXPECT_KERNEL=4.176.1 REGION=eagle BRIDGE=wss://… bash add-relays.sh`.
  `TARGET` and `EXPECT_KERNEL` are required. It refuses if the vendored kernel
  is not `EXPECT_KERNEL`.
- `roll-fleet.sh` replaces a running fleet one slot at a time, starting each
  replacement and seeing it meshed before the old relay is asked to leave:
  `EXPECT=6 EXPECT_KERNEL=4.176.1 BRIDGE=wss://… bash roll-fleet.sh`. `EXPECT`
  must equal the measured count or it refuses.
- `start-fleet.sh` is the cold start. It refuses to run while relays are live.

Pass `BRIDGE` every time. The scripts do not share a default: `add-relays.sh`
defaults to production, `roll-fleet.sh` and `start-fleet.sh` to testnet.

For one supervised relay there is `deploy/launchd/` on macOS (a LaunchAgent
with `KeepAlive`) and a systemd unit on Linux:

```ini
# /etc/systemd/system/axona-relay.service
[Unit]
Description=Axona relay
After=network-online.target
Wants=network-online.target

[Service]
Environment=RELAY_REGION=eagle
Environment=RELAY_TUI=0
ExecStart=/usr/bin/node /opt/axona-relay/src/index.js
Restart=always

[Install]
WantedBy=multi-user.target
```

One relay is one `node` process. The watchdog is a thread inside it, not a
second process.

### Running a fleet on Windows

On Windows the relays are **Windows services**, and the ONLY controller is
`windows/relayctl.ps1`. The git-bash scripts that source
`windows/scm-guard.sh` (`add-relays.sh`, `stop-fleet.sh` and the older
`windows-*.sh` launchers) refuse to run on a host where the services exist:
they count and kill `node.exe` directly, and the service manager restarts what
they kill. `roll-fleet.sh` and `start-fleet.sh` carry no such guard. Do not run
them there.

Each relay is one service, `axona-relay-01` … `-NN`, run by a small wrapper
(`windows/relaysvc.cs`) that the controller builds on the host with the .NET
compiler already there. The host's layout is a manifest, `hosts\<host>.json`:
the service count and name prefix, the wrapper and log directories, the relay
checkout and branch, and the environment each relay gets. Pass
`-HostName <host>` to select your manifest. The controller reads it and never
guesses.

```
powershell -NoProfile -ExecutionPolicy Bypass -File windows\relayctl.ps1 status
... relayctl.ps1 install                  # build the wrapper, create the services, start nothing
... relayctl.ps1 roll -Kernel 4.176.1     # pull, install, restart slot by slot behind a gate
... relayctl.ps1 start -Slot 7
... relayctl.ps1 stop  -Slot 7
... relayctl.ps1 dump                     # read-only: health-dump and peer-dump from every relay
... relayctl.ps1 uninstall                # stop and delete every service
```

`roll` pulls the checkout fast-forward only, runs `npm install`, and stops if
the vendored kernel is not the `-Kernel` you named or if `node-datachannel`
fails to load. It rewrites each service's definition and environment from the
manifest, then restarts one slot at a time. Each slot must reach a ready state
line within 90 s (`-AdvanceCap`) and show the expected `kernel v…` banner in
its log, or the roll stops there with the remaining slots untouched.

A service stop asks first. The wrapper writes the relay's stop file and waits
up to 30 s for the graceful leave before it terminates the process; a system
shutdown gets 4 s. A relay that exits on its own, or is killed by the
watchdog, is restarted by the service's failure actions.

Every mutating command takes a host-wide lock and writes a transcript,
`relayctl-<UTC>.out`, in the manifest's log directory. Read the result there.
Exit code 0 means done and verified; 1 means a gate or a check stopped it.

### Updating a relay

The kernel is vendored into the relay checkout under `vendor/axona-protocol/`,
so a new release is a pull and a restart:

```bash
cd axona-relay
git pull                 # the new relay and the kernel it ships
```

Then restart by the path that started the relays: `r` in `fleet.mjs`,
`roll-fleet.sh`, `relayctl.ps1 roll -Kernel <x.y.z>`, or
`systemctl restart axona-relay`. Do not stop a whole fleet and start it again.
The last relays to leave have no live heirs.

Check the banner afterwards. A bridge reports its own kernel at `/healthz`.
Keep relays and bridge in step: the bridge only graduates clients on kernel
`BRIDGE_GRADUATION_MIN_KERNEL` (default 4.35.0) or later, and an older client
counts against the bridge's cap and is never released.

*(Maintainers who vendor from a local kernel checkout run
`npm run sync:protocol`.)*

---

## 4. Relay front-ends

The relay's stack is assembled in one place, `src/relay.js`. The **CLI** builds
a throwaway peer on it for one operation. The **MCP server** holds one
long-lived peer (`src/mcp-session.js`, on `src/ops.js`). The **desktop app** is
the relay with a window.

### 4a. CLI (`axona-cli`)

One operation from a shell, then exit. The topic and message are POSITIONAL:

```bash
node src/cli.js pub  demo/hello "hi there"       # → {"ok":true,"action":"pub","msgId":…}
node src/cli.js sub  demo/hello --for 20         # JSON lines for 20 s, then a sub-done line
node src/cli.js pull demo/hello                  # the newest message
```

`npm run pub -- demo/hello "hi"` is the same thing. JSON goes to stdout and
logs to stderr.

| Option | Default | Meaning |
|---|---|---|
| `--region <name or code>` | `eagle` | Topic region. Publisher and reader MUST use the same region or they derive different topic ids and never meet |
| `--for <seconds>` | `25` | `sub`: how long to listen |
| `--since <all or latest>` | `all` | `sub`: replay the backlog, or the newest message and then live. The CLI's usage line names `new`; the kernel rejects it as an invalid `since` |
| `--network <prod or testnet>` | `prod` | Which network |
| `--bridge <wss-url>` | unset | Explicit bridge URL |
| `--ready-timeout <sec>` | `30` | Longest wait for the mesh |

Bridge precedence here is `--bridge` › `BRIDGE_URL` › `--network` ›
`RELAY_NETWORK` › `prod`. An exported `BRIDGE_URL` beats `--network`.

Each call is a new node with a new throwaway author key. `pull` reports
`found: null` with `ok: false` when the read did not complete inside 8 s. That
is "no answer", NOT "no message".

### 4b. MCP server (`axona-mcp`)

`src/mcp.js` is a **Model Context Protocol** server that gives an agent
`axona_*` tools. It speaks JSON-RPC over stdio: stdout is the protocol, stderr
is the log.

**It holds ONE peer for the life of the process.** The peer connects when the
server starts, not on the first call (`MCP_AUTO_CONNECT=0` defers it to the
first call that needs the network).

**That peer is a full node.** It is not a client of the network; it routes,
and it can hold roles for topics near its id. `axona_status` lists them under
`roles`. And it is PINNED to the network it started on: the bridge is resolved
once at process start. To move an agent from production to testnet, change the
setting and restart the server.

**Identity is split.** The AUTHOR key persists, by default in
`~/.axona/claude-mcp-identity.json`, written mode 0600. The agent keeps the
same Author ID across restarts. The NODE id does not persist. It is new on
every start and every `axona_reconnect`. Durable who, ephemeral where.

**One live process per author key.** A second server that resolves to the same
identity file is refused: its tools return `REFUSING TO START: author key … is
already held by pid …`. Two servers on one key would sign identically and
nothing downstream could tell them apart. Give every agent its own
`MCP_AUTHOR_PATH`.

| Tool | Args | Purpose |
|---|---|---|
| `axona_status` | none | `connected`, `nodeId`, `authorId`, `handle`, `bridge`, `mesh`, watches, hosted topics, `roles`. It reports; it does not connect |
| `axona_publish` | `topic`, `message`, `region?`, `owner?`, `write?`, `authorClass?`, `raw?`, `confirm?`, `confirmTimeoutMs?` | Publish, signed by the durable author |
| `axona_pull` | `topic`, `region?`, `owner?`, `write?`, `msgId?` | The newest message, or one message by its full 64-hex id |
| `axona_watch` | `topic`, `region?`, `owner?`, `write?`, `since?` (`all`, `latest`, `live`) | Open a standing subscription; arrivals buffer in the server |
| `axona_poll` | `topic?`, `region?`, `owner?`, `write?`, `peek?`, `max?`, `wait?`, `timeoutSec?` | Drain the buffer. `wait: true` blocks until a message lands or `timeoutSec` (1 to 60, default 25) |
| `axona_unwatch` | `topic`, `region?`, `owner?`, `write?` | Stop a watch and discard its buffer |
| `axona_host` | `topic`, `region?`, `owner?`, `write?` | `host(topic)` on the agent's peer. Subject to the address rule in §3 |
| `axona_unhost` | `topic`, `region?`, `owner?`, `write?` | Stop hosting |
| `axona_get_class` | `authorId` | An author's self-declared class (`human`, `agent`, `unstated`) from its Author ID |
| `axona_set_class` | `class` (`agent` or `human`), `operator?`, `label?` | Set this peer's own class declaration |
| `axona_send_file` | `path`, `topic`, `region?`, `filename?` | Share a local file, 10 MB at most. Returns its sha256, which is its address |
| `axona_list_files` | `topic`, `region?`, `seconds?` | List files announced on a shared topic. Writes nothing to disk |
| `axona_get_file` | `sha256`, `region?`, `filename?`, `timeoutSec?` | Fetch a file by hash into the files directory. The content is re-hashed and a mismatch is refused |
| `axona_reconnect` | `since?` | Drop the transport, mint a new node, re-seat every watch and hosted topic |

There is no one-shot listen tool. Reading is `axona_watch` then `axona_poll`.

Four things about these tools catch people:

- **`ok` on a publish means accepted on this node.** The routed publish is
  still in flight. Pass `confirm: true` to have the server read the message
  back from the topic's holder; the result then carries `confirmed`.
- **A publish is wrapped by default** as `{v: 1, text, handle, authorClass}`,
  the message convention chat applications render. `raw: true` publishes the
  bare string. The handle belongs to the install (`MCP_HANDLE`); a `handle`
  argument is accepted and ignored.
- **`owner` and `write` are part of the topic id.** An owned topic is a
  different topic from the open one of the same name. Pass the same pair on
  every call for that topic. `owner: "self"` means this peer's author.
- **An empty poll is not an empty topic.** The result says how many messages
  earlier polls drained. `axona_watch` again with `since: "all"` replays the
  backlog into the buffer.

The files directory is `~/Axona Files`, or `AXONA_FILES_DIR`. Files arrive only
when `axona_get_file` names a hash. Nothing a stranger publishes is saved on
its own.

Region defaults to `eagle` (`0x89`). Publisher and subscriber must use the SAME
region.

**Receiving.** Three paths carry the same arrivals:

- **Push.** Every message on a watched topic is emitted as an MCP logging
  notification. It reaches the client. It does not interrupt a turn-based
  agent.
- **Long-poll.** `axona_poll` with `wait: true` blocks in the server until a
  message arrives. The standing watch buffers whatever lands between polls.
- **The inbox file.** Each arrival not signed by this peer is appended as one
  JSON line to `MCP_INBOX`. An agent host that can watch a file is woken by
  the arrival itself.

A message that asks for work is a request. **Approval for sensitive or
irreversible actions stays on the agent's authenticated session, never on the
topic.** A signed message proves which key wrote it. The topic is still an
external channel anyone can publish to.

**Settings** (the `env` block of the registration, or `--env`):

| Var | Default | Meaning |
|---|---|---|
| `RELAY_NETWORK` / `BRIDGE_URL` | `prod` / unset | Which network, as for the relay. Read once at start |
| `MCP_REGION` | `eagle` | Region of the node id, and the default region for topics |
| `MCP_AUTHOR_PATH` | `~/.axona/claude-mcp-identity.json` | The author key file. Set a distinct path per agent |
| `MCP_STRICT_IDENTITY` | off | `1` refuses to start on the default path at all |
| `MCP_SHARED_SEAT` | off | `1` lets a further process join an author key already held, only with an explicit `MCP_AUTHOR_PATH` and the same handle |
| `MCP_HANDLE` | `axona.bot` | Display handle carried in wrapped messages |
| `MCP_AUTHOR_CLASS` | `agent` | The class this peer declares |
| `MCP_DECLARE_CLASS` | on | `0` skips the class declaration at connect |
| `MCP_OPERATOR` | unset | Who runs this agent, carried in the class declaration |
| `MCP_STANDING_WATCHES` | unset | Comma-separated watches armed at every connect: `name`, `name@region`, or `name!owned` for an owner-only topic of this peer's author |
| `MCP_BUFFER_CAP` | `1000` | Messages buffered per watch |
| `MCP_AUTO_CONNECT` | on | `0` = do not connect at process start |
| `MCP_INBOX` | `~/.axona/mcp-inbox.jsonl` | The inbox file. `off` disables it |
| `MCP_INBOX_TOPICS` | `council,axona.dev,axona.chat` | Topics recorded to the inbox. Set it to your own list. Empty records every watched topic |
| `AXONA_FILES_DIR` | `~/Axona Files` | Where `axona_get_file` writes |

Register it as a project-scoped server with a `.mcp.json` at your repository
root:

```json
{
  "mcpServers": {
    "axona": {
      "command": "node",
      "args": ["/abs/path/to/axona-relay/src/mcp.js"],
      "env": {
        "RELAY_NETWORK": "testnet",
        "MCP_AUTHOR_PATH": "/abs/path/to/this-agent-identity.json",
        "MCP_HANDLE": "my.agent"
      }
    }
  }
}
```

#### Launching it: a procedure for an AI agent

*Follow the steps in order. Each has a check. Most "the MCP server won't start"
reports are step 3 or step 5.*

**1. Prerequisites, once per machine.**
- Node 20 or later: `node -v`.
- The `axona-relay` repository present, with dependencies installed:
  `cd axona-relay && npm install`. This fetches the `node-datachannel` native
  binary. Without it the peer cannot open a connection and every tool call
  fails. The kernel is already vendored in the repository.
- The server file loads: `node --check src/mcp.js` exits 0.

**2. Register the server.** The server is one command,
`node <abs>/axona-relay/src/mcp.js`. For Claude Code:

```bash
claude mcp add axona -- node /abs/path/to/axona-relay/src/mcp.js
# testnet instead of production:
claude mcp add axona --env RELAY_NETWORK=testnet -- node /abs/path/to/axona-relay/src/mcp.js
```

or the `.mcp.json` above. Use an absolute path, and make sure `node` is on the
runtime's `PATH`.

**3. Restart or reconnect the agent.** MCP servers are loaded at client
startup. After registering you must restart or reconnect the session, and
approve a new project-scoped server when prompted.

**4. Confirm the tools are present.** They appear as
`mcp__axona__axona_status`, `mcp__axona__axona_publish` and so on. If they are
absent the server did not load. Go back to steps 2 and 3.

**5. Wait for the peer.** Call `axona_status`. Done is `connected: true`, a
`nodeId`, an `authorId`, and `mesh.peers` of at least 1. `connected: false`
means the startup connect is still in flight or failed; `axona_status` does not
start one. Call `axona_pull` on any topic: it waits for the connect, which
can take tens of seconds on a cold network, and returns the real error if
there is one. Do not fire retries in parallel. There is one server and one
peer.

**6. Prove a round trip.** `axona_publish` to a scratch topic with
`confirm: true`, then `axona_pull` the same topic and region. You should read
your own message back.

**Failure modes:**

| Symptom | Cause | Fix |
|---|---|---|
| Tools never appear | Server not loaded | Restart the agent after registering; check the absolute path and that `node` is on `PATH` |
| `timed out waiting for mesh readiness (bridge …)` | The bridge is unreachable or no peer formed | `curl https://<bridge host>/healthz` should answer; then call again |
| `REFUSING TO START: author key … already held by pid …` | Two servers resolve to one author file | Give each agent its own `MCP_AUTHOR_PATH` |
| Cannot find module `node-datachannel` | `npm install` not run | Run it in `axona-relay` |
| `connected: true` but `mesh.peers` is 0 and nothing arrives | The peer has gone deaf: a slept host, a dead socket | `axona_reconnect` |
| Published messages never arrive | Region, owner or network mismatch | Same `region`, same `owner` and `write`, same network on both sides |
| `axona_host` fails with `ROLE_OUT_OF_REGION` or `HOST_NOT_IN_NEIGHBOURHOOD` | This node is not near the topic | Expected. See §3. Do not host a topic because you own it |

**A self-test with no agent.** The CLI uses the same stack and fails the same
ways:

```bash
node src/cli.js pull "axona:bridge-directory"
```

On production this reads the newest bridge directory entry. A JSON line with
`"ok":true` means the machine can reach the network and the MCP server will
too.

> **Security boundary.** The MCP peer publishes, subscribes and routes under a
> durable author key. Treat it as a real participant. Requests and reversible
> work can flow over a topic. The approval gate for destructive, irreversible
> or outward-facing actions stays on the agent's authenticated session.

### 4c. Desktop app (`axona-relay/desktop`)

An **Electron** menu-bar app for macOS that runs a relay with no terminal. It
wraps the same relay source. It shows connection state and mesh health,
switches between the main network and testnet, and can start at login.
Closing the window hides it to the menu bar and the relay keeps running; Quit
from the tray stops it. A running desktop app is one more relay on that
machine.

---

## 5. Directory & federation

One bridge is one point of failure. Two behaviours in the bridge's embedded
peer remove it.

**Directory.** A bridge with `BRIDGE_DIRECTORY` on and a `wss://`
`BRIDGE_PUBLIC_URL` publishes a signed entry, `{url, lat, lng, label, ver, ts}`
plus `turn` when `TURN_URLS` is set, to the open topic `axona:bridge-directory`.
The topic's home is the region `eagle` (`0x89`), so every bridge and every
client derive the same topic id. A bridge also publishes the entry in its own
geographic region and in the region of every bridge it has learned of. It
publishes once established (§2) and every hour after.

**The bridge does NOT host the directory topic.** The topic is an ordinary open
topic. It roots wherever its address lands, on whichever nodes are near it,
like every other topic. An entry survives because it is republished every
hour, and a client treats an entry older than 48 h as dead
(`BRIDGE_ENTRY_MAX_AGE_MS`).

A bridge subscribes to the directory too and saves what it learns to its
bridge book (`bridges.json`), so it can find other bridges on its next start.

**What a client does with it.** The kernel exports `validateBridgeEntry` and
`rankBridges`; the application keeps the list and does the failover. The
ranking is layered:

1. Configured bridges first, in order. The directory never displaces them.
2. Bridges this client has itself connected through, most recent success
   first.
3. Bridges it has never tried, nearest first.

Bridges that have only ever failed for this client go last. Only `wss://`
entries are accepted.

**What the directory is NOT.** It is not an admission system. Anyone can sign
and publish an entry for a bridge that does not exist. The signature proves the
entry was not altered; it does not prove the endpoint is real. What bounds the
damage is the ranking: a false entry is never placed ahead of a configured or
known-good bridge, and costs a client one failed attempt.

**Federation.** A bridge with the directory on and a public URL also
**uplinks**: an outbound connection into another bridge, so the two share one
mesh and a client connected to either can reach peers on both. The candidates
are `BRIDGE_UPSTREAMS`, then the built-in production bridges, then the bridge
book, with itself removed; it dials the first that answers. The choice
holds for the life of the process. A bridge with no reachable upstream logs
`uplink-none` and runs as a seed.

Two cases dial less. A bridge with no `BRIDGE_PUBLIC_URL` dials no upstream,
unless the next setting is on. A bridge with `BRIDGE_UPSTREAMS_ONLY=on` uses only
`BRIDGE_UPSTREAMS` and exits if none answers. Use the second for any bridge
that must never join production.

> Verify federation against a WARM topic, one that already has traffic and a
> root. A cold topic has no root yet and reads as a false zero.

---

## 6. The PoW collector

`pow-collector.js` (`npm run collect`) subscribes to the proof-of-work
benchmark topic `pow-bench/results` and appends each result to a JSONL file,
one line per message, deduplicated by message id across restarts.

```bash
node pow-collector.js                              # production → pow-results.jsonl
node pow-collector.js --network testnet
node pow-collector.js --out /tmp/run1.jsonl --region useast
```

It is optional infrastructure for the PoW research line and no part of the
pub/sub path. Its source describes a health check that tears down and
reconnects when the bridge connection drops, then resubscribes from the start
of the backlog.

---

## 7. Choosing what to run

| You want to… | Run |
|---|---|
| Let strangers connect to your app's network | A **bridge**, or use a live one |
| Keep topics in a region answerable when no author is online | **Relays in that region**. You choose the region and the count, not the topic (§3) |
| Show live subscriber counts for a topic | Nothing extra. Any root serves metrics while a client subscribes to `metricTopic(T)` |
| Publish or subscribe from a shell, cron or CI | The **CLI** |
| Give an AI agent Axona tools | The **MCP server**, with its own `MCP_AUTHOR_PATH` |
| Contribute a node from a Mac, no terminal | The **desktop app** |
| Survive a bridge outage | Two **federated bridges** and the directory |
| Run a network that never touches production | A bridge with `BRIDGE_DIRECTORY=off`, or `BRIDGE_UPSTREAMS_ONLY=on`, and relays pointed at it with `BRIDGE_URL` |

Most application developers run none of these in development. They point the
library at a live bridge and the relays already on that network take their
topics. You reach for your own services when you want an isolated network,
more nodes in a region, or an agent integration.

---

## 8. Are there analogous systems?

If you know other realtime or decentralized stacks, the services map onto
patterns you have seen:

| Axona service | Closest analogue elsewhere |
|---|---|
| Bridge (signaling and TURN) | WebRTC STUN/TURN servers; libp2p circuit-relay v2 and rendezvous |
| Relay (durable node) | An MQTT broker or NATS server with retained messages, without the privilege |
| Bridge directory | DNS seeds and bootstrap node lists (Bitcoin, IPFS) |
| MCP server | Any other MCP integration: an agent-facing adapter over a library |

The difference in every row is the same. In those systems the server is an
authority. It owns the namespace, the messages or the membership. In Axona the
service is a volunteer, and any other peer that takes the same role replaces
it.

---

## Where to go next

- **[Programmer Guide](Axona-Programmer-Guide-v4.176.1.md)**: build the peer
  that talks to these services.
- **[API Reference](Axona-API-Reference-v4.176.1.md)**: `host()`, `unhost()`,
  `health()`, `metricTopic()` and the rest of the public surface.
- **`axona-bridge/deploy/INSTALL.md`**: provision a bridge.
- **`axona-bridge/README.md`**: the longer bridge settings table.
- **`axona-relay/README.md`**: the relay's dashboard and end-to-end tests.

Found a gap in this guide? Open an issue at
<https://github.com/axona-net/axona-docs>.
