# Region Map site inventory v0.1 — the matching lines

Kernel `6f63665` (4.172.0), bridge `48d0a2e` (2.207.0). Produced by a scan, not by a read. See `Region-Map-Site-Inventory-v0.1.md`.


## bridge:anchor_select.js

| line | pattern | code |
|---|---|---|
| 38 | regionbyte | `const regionOf = (c) => (typeof c?.region === 'string' && c.region.length ? c.region : null);` |
| 71 | regionbyte | `return { id: c.id, region: regionOf(c), s: uptimeN - wLoad * loadN };` |
| 138 | regionbyte,xor | `return (typeof v === 'string' && /^[0-9a-f]{66}$/.test(v)) ? v.slice(0, 2) : null;` |

## bridge:bridge_axona_node.js

| line | pattern | code |
|---|---|---|
| 41 | clz | `function clz64(x) {` |
| 44 | clz | `if (hi !== 0) return Math.clz32(hi);` |
| 46 | clz | `return 32 + Math.clz32(lo);` |
| 963 | xor | `if ((syn.peerId ^ target) < fromDist) fwd.push(syn);` |
| 985 | xor | `const d = syn.peerId ^ targetBig;` |
| 1026 | clz,stratum,xor | `const stratum = clz64(node.id ^ payload.peerId);` |
| 1027 | stratum | `const syn = new Synapse({ peerId: payload.peerId, latencyMs: 0, stratum });` |
| 1037 | clz,stratum,xor | `const stratum = clz64(node.id ^ payload.target);` |
| 1038 | stratum | `const syn = new Synapse({ peerId: payload.target, latencyMs: 0, stratum });` |
| 1078 | xor | `: (typeof targetId === 'string' ? BigInt('0x' + targetId.replace(/^0x/, '')) : targetId);` |
| 1111 | clz,stratum,xor | `const stratum = clz64(this._node.id ^ peerNodeId);` |
| 1112 | stratum | `const syn = new Synapse({ peerId: peerNodeId, latencyMs: 50, stratum });` |

## bridge:bridge_directory.js

| line | pattern | code |
|---|---|---|
| 16 | fold | `import { BRIDGE_DIRECTORY_TOPIC, buildBridgeEntry, createAuthorIdentity, regionNameForLatLng, resolveRegion } from '@axona/protocol';` |
| 71 | xor | `if (typeof url !== 'string' \|\| !/^wss:\/\/[^\s]+$/.test(url)) {` |
| 120 | fold | `const code = resolveRegion(r);` |
| 131 | fold | `for (const r of DIRECTORY_NEVER_REGIONS) { const code = resolveRegion(r); byKey.delete(code === null ? 'name:${r}' : 'code:${code}'); }` |

## bridge:bridge_engine.js

| line | pattern | code |
|---|---|---|
| 47 | stratum | `this.STRATA_GROUPS       = 16;` |
| 269 | xor | `? BigInt('0x' + meta.targetId.replace(/^0x/, ''))` |

## bridge:directory_feed.js

| line | pattern | code |
|---|---|---|
| 44 | xor | `const HEX66 = /^[0-9a-f]{66}$/i;` |

## bridge:door_reserve.js

| line | pattern | code |
|---|---|---|
| 46 | xor | `if (!/^\d*\.?\d+$/.test(s) \|\| !Number.isFinite(f) \|\| f <= 0 \|\| f >= 1) {` |

## bridge:fill_arming.js

| line | pattern | code |
|---|---|---|
| 50 | xor | `if (typeof raw !== 'string' \|\| !/^[0-9]+$/.test(raw)) return null;` |

## bridge:graduated_registry.js

| line | pattern | code |
|---|---|---|
| 39 | xor | `const HEX66 = /^[0-9a-f]{66}$/;` |
| 43 | xor | `if (typeof raw !== 'string' \|\| !/^[0-9]+$/.test(raw)) throw new TypeError('${name}: must be a positive integer, got ${JSON.stringify(raw)}');` |

## bridge:identity.js

| line | pattern | code |
|---|---|---|
| 56 | bridgeFF | `const v = String(env.BRIDGE_REGION ?? '').trim();` |
| 61 | bridgeFF | `const BRIDGE_REGION = resolveBridgeRegion();` |
| 67 | bridgeFF | `const label = process.env.BRIDGE_REGION_LABEL` |
| 69 | bridgeFF | `return { lat, lng, label, id: 'bridge', region: BRIDGE_REGION };` |
| 81 | bridgeFF | `if (!want) throw new Error('BRIDGE_REGION='${requestedRegion}' is not a region this bridge knows how to request (known: ${Object.keys(REGION_BYTE_BY_N` |
| 82 | regionbyte | `const got = String(kernelId).slice(0, 2).toLowerCase();` |
| 83 | bridgeFF | `if (got !== want) throw new Error('BRIDGE_REGION='${requestedRegion}' requested byte 0x${want} but the kernel minted 0x${got}: the kernel does not hon` |

## bridge:mesh_sample.js

| line | pattern | code |
|---|---|---|
| 49 | xor | `const HEX66 = /^[0-9a-f]{66}$/;` |
| 50 | bridgeFF | `const BRIDGE_REGION_PREFIX = 'ff';` |
| 67 | xor | `if (typeof rRaw !== 'string' \|\| !/^[0-9]+$/.test(rRaw)) throw new TypeError('${MESH_SAMPLE_ENVS.r}: must be a positive integer, got ${JSON.stringify(r` |
| 77 | bridgeFF | `return typeof v === 'string' && HEX66.test(v) && !v.startsWith(BRIDGE_REGION_PREFIX);` |
| 112 | bridgeFF,xor | `const reg = (typeof region === 'string' && /^[0-9a-f]{2}$/.test(region) && region !== BRIDGE_REGION_PREFIX) ? region : null;` |

## bridge:server.js

| line | pattern | code |
|---|---|---|
| 292 | xor | `const m = /^turns?:([^:?]+):(\d+)/.exec(url);` |
| 540 | xor | `const COHORT_MS = (() => { const raw = process.env.BRIDGE_COHORT_MS; if (raw === undefined) return 60000; if (!/^[0-9]+$/.test(raw) \|\| parseInt(raw, 1` |
| 610 | xor | `if (typeof value === 'string' && /^-?\d+n$/.test(value)) {` |
| 660 | regionbyte | `return nid == null ? null : idToHex(nid).slice(0, 2);` |

## bridge:socket_bootstrap.js

| line | pattern | code |
|---|---|---|
| 47 | xor | `if (typeof raw !== 'string' \|\| !/^[0-9]+$/.test(raw)) throw new TypeError('${name}: must be a positive integer, got ${JSON.stringify(raw)}');` |
| 66 | xor | `if (!/^\d+\.\d+\.\d+$/.test(minKernel)) throw new TypeError('${SOCKET_BOOTSTRAP_ENVS.minKernel}: must be a semver x.y.z, got ${JSON.stringify(minKerne` |

## bridge:uplink.js

| line | pattern | code |
|---|---|---|
| 73 | xor | `const m = /^\s*([A-Za-z]+)\s*=\s*(-?\d+)\s*$/.exec(part);` |

## kernel-std:chunk.js

| line | pattern | code |
|---|---|---|
| 66 | bridgeFF | `for (let i = 0; i < 16; i++) s += ((b ? b[i] : (i * 37 + 11)) & 0xff).toString(16).padStart(2, '0');` |

## kernel:bridgeDirectory.js

| line | pattern | code |
|---|---|---|
| 97 | xor | `return arr.map((s) => String(s).trim()).filter((s) => /^turns?:[^\s]+$/.test(s)).slice(0, 4);` |
| 111 | xor | `if (typeof url !== 'string' \|\| !/^wss:\/\/[^\s]+$/.test(url)) return null;` |

## kernel:bridgeReturn.js

| line | pattern | code |
|---|---|---|
| 83 | xor | `const isWss = (u) => typeof u === 'string' && /^wss?:\/\/[^\s]+$/.test(u);` |

## kernel:dht/AxonaDomain.js

| line | pattern | code |
|---|---|---|
| 173 | stratum | `STRATA_GROUPS:       4,` |

## kernel:dht/AxonaPeer.js

| line | pattern | code |
|---|---|---|
| 44 | clz,regionbyte | `import { clz264, toHex, fromHex, isHexId, extractS2Prefix, asId, BAD_ID_CODE } from '../utils/hexid.js';` |
| 181 | xor | `const BOOTSTRAP_HEX66 = /^[0-9a-f]{66}$/;` |
| 380 | xor | `if (typeof u === 'string' && /^wss?:\/\/[^\s]+$/.test(u) && typeof transport?.bridgeReturn === 'function') bridgeReturn = { firstBridgeUrl: u };` |
| 1156 | xor | `if (!((syn.peerId ^ target) < fromDist)) continue;` |
| 1317 | xor | `const da = a ^ fromBig, db = b ^ fromBig;` |
| 1334 | xor | `const d = syn.peerId ^ targetBig;` |
| 1474 | xor | `let bestDist = meId ^ targetBig;` |
| 1476 | xor | `const d = id ^ targetBig;` |
| 1544 | xor | `let best = null, bestD = meId ^ targetBig;` |
| 1547 | xor | `const d = id ^ targetBig;` |
| 1672 | clz | `_clz(xor) {` |
| 1675 | clz | `if (hi !== 0) return Math.clz32(hi);` |
| 1677 | clz | `return 32 + Math.clz32(lo);` |
| 2297 | regionbyte | `if ((id >> 256n) === 0xffn) return true;                       // the SYSTEM region holds bridges and nothing else` |
| 2925 | xor | `return ((a ^ self) < (b ^ self) ? -1 : 1);` |
| 3045 | stratum | `const groups = this._domain.STRATA_GROUPS;` |
| 3064 | xor | `const target = self ^ (1n << bit);` |
| 3073 | stratum | `if (R.groupOf(id) !== pick) continue;                          // only a node IN the band fills the band` |
| 3473 | stratum | `stratum: s.stratum,` |
| 3644 | stratum | `stratum:  v?.stratum  ?? null,` |
| 3721 | stratum | `stratum: s.stratum,` |
| 3884 | stratum | `const stratum = (typeof selfId === 'bigint')` |
| 3885 | clz,xor | `? this._clz(selfId ^ sponsor)` |
| 3890 | stratum | `stratum,` |
| 4101 | stratum | `const selfId = node.id; const groups = domain.STRATA_GROUPS;` |
| 4102 | clz,xor | `const groupOf = (big) => Math.min(groups - 1, clz264(selfId ^ big) >>> 2);` |
| 4105 | stratum | `for (const e of entries) { const g = groupOf(e.big); counts.set(g, (counts.get(g) ?? 0) + 1); }` |
| 4107 | xor | `const held = entries.filter((e) => !this._isStalePeer(e.big)).map((e) => ({ key: e.key, d: selfId ^ e.big })).sort(byD);` |
| 4109 | xor | `const ranked = (extra !== null) ? [...held, { key: null, d: selfId ^ extra }].sort(byD) : held;` |
| 4120 | stratum | `const band = (counts.get(groupOf(e.big)) ?? 0) <= cfg.sparseFloor;` |
| 4210 | stratum | `const groups = domain.STRATA_GROUPS;` |
| 4214 | clz,xor | `const groupOf = (peerBig) => Math.min(groups - 1, clz264(selfId ^ peerBig) >>> 2);` |
| 4231 | stratum | `const g = groupOf(e.big);` |
| 4245 | xor | `const sponsorDist = selfId ^ sponsor;` |
| 4253 | stratum | `const candCount = counts.get(groupOf(sponsor)) ?? 0;` |
| 4257 | stratum | `const c = counts.get(groupOf(e.big)) ?? 0;` |
| 4525 | regionbyte | `? extractS2Prefix(this._node.id) : null;` |
| 4559 | regionbyte | `region: parseInt(id.slice(0, 2), 16),` |
| 4570 | regionrule | `await this._assertRegionPopulated(am, desc.topicIdBig, PublishError, 'pub');   // REGION ROLES (default on since 4.165.0)` |
| 4688 | xor | `if (typeof msgId !== 'string' \|\| !/^[0-9a-f]{64}$/.test(msgId)) {` |
| 4743 | xor | `if (typeof msgId !== 'string' \|\| !/^[0-9a-f]{64}$/.test(msgId)) {` |
| 4804 | regionrule | `await this._assertRegionPopulated(am, topicIdBig, SubscribeError, 'sub');   // REGION ROLES (default on since 4.165.0)` |
| 4940 | regionrule | `if (typeof am._regionIneligible === 'function' && am._regionIneligible(desc.topicIdBig)) {` |
| 4942 | regionbyte | `'peer.host: this node is in region 0x${extractS2Prefix(this._node.id).toString(16)} and the topic is in region 0x${extractS2Prefix(desc.topicIdBig).to` |
| 4943 | regionbyte | `{ context: { topicRegion: extractS2Prefix(desc.topicIdBig), selfRegion: extractS2Prefix(this._node.id) } });` |
| 4998 | regionrule | `async _assertRegionPopulated(am, topicIdBig, ErrCls, opName) {` |
| 4999 | regionrule | `if (!am \|\| am._regionRoles !== true) return;` |
| 5002 | regionbyte | `try { topicRegion = extractS2Prefix(asId(topicIdBig)); } catch { return; }` |
| 5003 | regionbyte | `try { selfRegion = (typeof selfId === 'bigint') ? extractS2Prefix(selfId) : null; } catch { selfRegion = null; }` |
| 5044 | regionbyte | `if (typeof p?.id !== 'bigint' \|\| p.id === selfId \|\| extractS2Prefix(p.id) !== topicRegion) continue;` |
| 5050 | regionrule | `const cache = (this._regionSeen ??= new Map());` |
| 5077 | regionbyte | `try { if (extractS2Prefix(id) === topicRegion) { found = true; break; } } catch { /* not a node in the region */ }` |
| 5129 | xor | `const selfDist = selfId ^ topicIdBig;` |
| 5137 | xor | `if ((id ^ topicIdBig) < selfDist) closer++;` |
| 5236 | regionrule | `await this._assertRegionPopulated(am, topicIdBig, PullError, 'pull');` |
| 5306 | regionrule | `await this._assertRegionPopulated(am, desc.topicIdBig, PullError, 'pullOutcome');   // REGION ROLES: the same guard as pull (two entry points onto one` |
| 6014 | xor | `dist.set(selfId, selfId ^ targetIdBig);` |
| 6019 | xor | `dist.set(pid, pid ^ targetIdBig);` |
| 6025 | xor | `dist.set(pid, pid ^ targetIdBig);` |
| 6418 | xor | `const ap = Number(currentDist - (s.peerId ^ targetKey)) / s.latency;` |
| 6427 | xor | `if ((first.peerId ^ targetKey) === 0n) return first;` |
| 6439 | xor | `fromDist: first.peerId ^ targetKey,` |
| 6447 | xor | `const firstDist = first.peerId ^ targetKey;` |
| 6455 | xor | `twoHopDist = r.value.peerId ^ targetKey;` |
| 6522 | xor | `const d = id ^ target;` |
| 6541 | xor | `let bestDist   = this._node.id ^ target;` |
| 6543 | xor | `const d = id ^ target;` |
| 6601 | xor | `const myDist = node.id ^ target;` |
| 6624 | xor | `const d = id ^ target;` |
| 6629 | xor | `const d = syn.peerId ^ target;` |
| 6663 | xor | `const byDist = probeTargets.map((p, i) => [i, p ^ target]);` |
| 6696 | xor | `const d = (viaBig === null) ? myDist : (viaBig ^ target);` |
| 7126 | clz,stratum,xor | `const stratum = this._clz(node.id ^ peerId);` |
| 7127 | stratum | `const syn = new Synapse({ peerId, latencyMs: 0, stratum });` |
| 7270 | stratum | `const group = Math.min(domain.STRATA_GROUPS - 1, deadSyn.stratum >>> 2);` |
| 7285 | clz,stratum,xor | `const stratum = clz264(node.id ^ candidate.id);` |
| 7286 | stratum | `const syn     = new Synapse({ peerId: candidate.id, latencyMs: latMs, stratum });` |
| 7325 | clz,stratum,xor | `const stratum = clz264(node.id ^ id);` |
| 7326 | stratum | `if (stratum < lo \|\| stratum > hi) continue;` |
| 7367 | xor | `distances.set(peerId, peerId ^ targetBig);` |
| 7379 | xor | `selfDist: src.id ^ targetBig, probes: 0, fulfilled: 0, rejected: 0, roundsRun: 0,` |
| 7541 | xor | `let best = null, bestD = originNode.id ^ targetId;` |
| 7544 | xor | `const d = id ^ targetId;` |
| 7862 | xor | `const d = childId ^ subscriberId;` |
| 7944 | xor | `const currentDist = node.id ^ targetKey;` |
| 7966 | xor | `if ((s.peerId ^ targetKey) >= currentDist) continue;` |
| 7972 | xor | `if ((s.peerId ^ targetKey) >= currentDist) continue;` |
| 7981 | xor | `if ((u.id ^ targetKey) >= currentDist) continue;` |
| 7983 | clz,stratum,xor | `const stratum = clz264(node.id ^ u.id);` |
| 7984 | stratum | `candidates.push({ peerId: u.id, latency: 50, weight: 0.1, stratum });` |
| 7992 | clz,stratum,xor | `boundTarget = { peerId: targetKey, latency: 1, weight: 1, stratum: clz264(node.id ^ targetKey), _addedBy: 'bound-target' };` |
| 8002 | xor | `if (repl && (repl.peerId ^ targetKey) < currentDist && !ctx.queried.has(repl.peerId)) candidates.push(repl);` |
| 8011 | xor | `const d = s.peerId ^ targetKey;` |
| 8057 | xor | `const d = id ^ targetKey;` |
| 8071 | stratum | `peerId: nextId, latencyMs: inc.latency, stratum: inc.stratum,` |
| 8108 | clz,stratum,xor | `const stratum = clz264(node.id ^ targetKey);` |
| 8110 | stratum | `peerId: targetKey, latencyMs: 0, stratum,` |
| 8297 | xor | `const d = b ^ ctx.targetKey;` |

## kernel:dht/DHTNode.js

| line | pattern | code |
|---|---|---|
| 10 | clz | `import { clz264, ID_BITS, asId } from '../utils/hexid.js';` |
| 195 | clz,xor | `const candidateStratum = Math.min(TOP_STRATUM, clz264(this.id ^ candidate.id));` |
| 198 | clz,xor | `const s = Math.min(TOP_STRATUM, clz264(this.id ^ pid));` |
| 240 | stratum | `_chooseVictim(stratum) {` |
| 243 | clz,xor | `const s = Math.min(TOP_STRATUM, clz264(this.id ^ pid));` |
| 244 | stratum | `if (s === stratum) return pid;` |

## kernel:dht/NeuronNode.js

| line | pattern | code |
|---|---|---|
| 86 | stratum | `addIncomingSynapse(peerId, latency, stratum) {` |
| 93 | stratum | `this.incomingSynapses.set(peerId, { peerId, latency, weight: 0.1, stratum });` |
| 108 | stratum | `if (s !== synapse && s.stratum === synapse.stratum) return true;` |
| 121 | xor | `const myDist = this.id ^ targetId;  // BigInt XOR` |
| 124 | xor | `if ((s.peerId ^ targetId) < myDist) result.push(s);` |
| 127 | xor | `if ((s.peerId ^ targetId) < myDist) result.push(s);` |
| 146 | xor | `const myDist = this.id ^ targetId;  // BigInt XOR` |
| 150 | xor | `const peerDist = s.peerId ^ targetId;  // BigInt XOR` |
| 179 | stratum | `stratum:  s.stratum,` |

## kernel:dht/Synapse.js

| line | pattern | code |
|---|---|---|
| 17 | stratum | `constructor({ peerId, latencyMs, stratum }) {` |
| 23 | stratum | `this.stratum   = stratum;   // higher = more shared geographic prefix bits` |

## kernel:dht/attemptGuard.js

| line | pattern | code |
|---|---|---|
| 32 | xor | `if (typeof id === 'string' && id.length === 66 && /^[0-9a-f]+$/.test(id)) return id.slice(2);` |
| 33 | xor | `if (typeof id === 'string' && id.length === 64 && /^[0-9a-f]+$/.test(id)) return id;` |

## kernel:dht/presence.js

| line | pattern | code |
|---|---|---|
| 36 | xor | `function isHex(s) { return typeof s === 'string' && /^[0-9a-f]+$/.test(s); }` |

## kernel:identity/index.js

| line | pattern | code |
|---|---|---|
| 30 | fold | `import { resolveRegion, regionName }    from '../utils/region-names.js';` |
| 94 | fold | `regionCode = resolveRegion(region);` |
| 331 | fold | `if (!Number.isInteger(region.code) \|\| resolveRegion(region.code) !== region.code) {` |

## kernel:identity/nodeid.js

| line | pattern | code |
|---|---|---|
| 13 | fold | `import { canonicalRegion }  from '../utils/region-names.js';` |
| 38 | fold | `s2Prefix = canonicalRegion(regionCode);` |
| 40 | fold | `s2Prefix = canonicalRegion(geoCellId(lat, lng, 8));` |

## kernel:index.js

| line | pattern | code |
|---|---|---|
| 236 | regionbyte | `extractS2Prefix,` |
| 238 | regionbyte | `s2PrefixOfHex,` |
| 241 | clz | `clz264,` |
| 284 | fold | `resolveRegion,` |
| 288 | fold | `MAJORS,` |
| 289 | fold | `canonicalRegion,` |

## kernel:pubsub/AxonaManager.js

| line | pattern | code |
|---|---|---|
| 431 | regionrule | `this._regionRoles     = !!(regionRoles ?? envNum('REGION_ROLES', 1));` |
| 502 | xor | `_cmpXor(a, b, target) { const da = a ^ target, db = b ^ target; return da < db ? -1 : da > db ? 1 : 0; }` |
| 1028 | regionrule | `if (this._regionIneligible(topicBig)) return this._regionRefuse('handoff', topicBig);` |
| 1234 | regionrule | `if (prev && !RootClaim.claimWins(topicBig, claim, prev, !!this._regionRoles)) { this._candidateOutcome = 'outranked'; return false; }` |
| 1255 | xor | `const selfDist = this.nodeId ^ topicBig;` |
| 1291 | xor | `const selfToC = this.nodeId ^ c;` |
| 1296 | xor | `if ((nb ^ c) < selfToC && this.dht.isLive(nb) === true) return true;` |
| 1331 | xor | `if ((cBig ^ topicBig) < selfDist) {` |
| 1396 | xor | `const d = nb ^ topicBig;` |
| 1731 | xor | `let closer = true; try { closer = (b ^ topicBig) < (idBig(pin[0]) ^ topicBig); } catch { closer = true; }` |
| 2027 | regionrule | `if (this._regionIneligible(topicId)) { this._regionRefuse('host', topicId); return false; }` |

## kernel:pubsub/ackProof.js

| line | pattern | code |
|---|---|---|
| 76 | xor | `if (!/^[0-9a-fA-F]+$/.test(hex)) return null;` |

## kernel:pubsub/handoffBinding.js

| line | pattern | code |
|---|---|---|
| 58 | xor | `if (!/^[0-9a-f]{128}$/.test(payload.handoffSig) \|\| !/^[0-9a-f]{64}$/.test(payload.handoffPub) \|\| !isHexId(loserHex)) return false;` |

## kernel:pubsub/ids.js

| line | pattern | code |
|---|---|---|
| 12 | xor | `export const isHexId = (s) => /^[0-9a-f]{1,66}$/.test(s);` |

## kernel:pubsub/mergeMachine.js

| line | pattern | code |
|---|---|---|
| 523 | regionrule | `if (this._regionIneligible(topicBig)) return false;   // REGION ROLES (Orion ef78e8c7): no staging outside the topic's region` |
| 532 | xor | `if ((this.nodeId ^ topicBig) >= (loserBig ^ topicBig)) return false;` |

## kernel:pubsub/metrics.js

| line | pattern | code |
|---|---|---|
| 46 | xor | `const TOPIC_ID_RE = /^[0-9a-f]{66}$/;   // regionByte(2) ‖ SHA-256(264-bit id) = 66 hex` |
| 70 | regionbyte | `const region = parseInt(id.slice(0, 2), 16);` |

## kernel:pubsub/post.js

| line | pattern | code |
|---|---|---|
| 44 | fold | `import { resolveRegion } from '../utils/region-names.js';` |
| 170 | xor | `if (ownerLc != null && !new RegExp('^[0-9a-f]{${AUTHOR_HEX_CHARS}}$').test(ownerLc)) {` |
| 202 | fold | `code = resolveRegion(region);` |
| 205 | fold | `code = resolveRegion(selfRegion);` |

## kernel:pubsub/regionRoles.js

| line | pattern | code |
|---|---|---|
| 38 | regionbyte | `import { extractS2Prefix } from '../utils/hexid.js';` |
| 44 | regionbyte | `export function regionOf(id) {` |
| 45 | regionbyte | `try { return extractS2Prefix(typeof id === 'bigint' ? id : idBig(id)); } catch { return null; }` |
| 49 | regionrule | `export function sameRegion(topicBig, id) {` |
| 50 | regionbyte | `const t = regionOf(topicBig), r = regionOf(id);` |
| 59 | regionrule | `_roleRegionOk(topicBig, id = this.nodeId) {` |
| 60 | regionrule | `if (!this._regionRoles) return true;` |
| 61 | regionrule | `return sameRegion(topicBig, id);` |
| 65 | regionrule | `_regionIneligible(topicBig) {` |
| 66 | regionrule | `return !!this._regionRoles && !sameRegion(topicBig, this.nodeId);` |
| 86 | regionbyte | `topicRegion: regionOf(topicBig), selfRegion: regionOf(this.nodeId),` |
| 116 | regionrule | `if (!this._regionRoles) return ids;` |
| 117 | regionrule | `return ids.filter((id) => sameRegion(topicBig, id));` |
| 123 | regionrule | `armed: !!this._regionRoles,` |
| 124 | regionbyte | `selfRegion: regionOf(this.nodeId),` |

## kernel:pubsub/repairPlane.js

| line | pattern | code |
|---|---|---|
| 880 | regionrule | `if (!role && this._regionIneligible(topicBig)) return;           // REGION ROLES: a read holder is a role-table entry that holds bodies` |
| 1041 | regionrule | `if (this._regionRoles && !this._roleRegionOk(t, b)) continue;          // REGION ROLES: a backup is in the topic's region` |
| 1277 | regionrule | `if (this._regionRoles && !this._roleRegionOk(t, hex)) return;           // REGION ROLES` |
| 1291 | xor | `const ranked = [...pool.keys()].sort((a, b) => ((idBig(a) ^ t) < (idBig(b) ^ t) ? -1 : 1));` |
| 1312 | regionrule | `if (this._regionRoles && !this._roleRegionOk(tBig, b)) continue;        // REGION ROLES` |
| 1315 | xor | `cand.sort((a, b) => (a ^ tBig) < (b ^ tBig) ? -1 : 1);` |
| 1436 | regionrule | `if (this._regionRoles && !this._roleRegionOk(topicBig, b)) continue;    // REGION ROLES: the heir is in the topic's region, or there is none` |
| 1589 | regionrule | `if (this._regionRoles && !this._roleRegionOk(j.t, b)) continue;   // REGION ROLES` |

## kernel:pubsub/rootClaim.js

| line | pattern | code |
|---|---|---|
| 35 | regionrule | `import { sameRegion } from './regionRoles.js';` |
| 206 | xor | `if ((rb ^ topicBig) >= (m.nodeId ^ topicBig)) return null;   // never defer to a farther node (I-2)` |
| 209 | regionrule | `if (m._regionRoles && !m._roleRegionOk(topicBig, rb)) return null;` |
| 256 | xor | `const bestD = m.nodeId ^ tBig;` |
| 261 | xor | `if ((nb ^ tBig) < bestD) return false;     // a reachable neighbour is closer → route to it` |
| 299 | regionrule | `const ra = sameRegion(topicBig, a.id), rb = sameRegion(topicBig, b.id);` |
| 305 | xor | `return (idBig(a.id) ^ topicBig) < (idBig(b.id) ^ topicBig);` |
| 311 | regionrule | `return RootClaim.claimWins(topicBig, claim, mine, !!this.m._regionRoles);` |
| 498 | regionrule | `if (m._regionIneligible?.(topicBig)) { m._regionRefuse('root', topicBig); return null; }` |
| 533 | regionrule | `if (m._regionIneligible?.(role.topicId)) return;   // REGION ROLES: no promotion outside the topic's region` |
| 574 | xor | `if (ctx?.holdAlways \|\| (to ^ topicBig) < (m.nodeId ^ topicBig)) {` |

## kernel:pubsub/rootElection.js

| line | pattern | code |
|---|---|---|
| 131 | xor | `if (!supersedesMine && mine != null && (rootBig ^ tBig) > (mine ^ tBig)) continue;   // verify-don't-trust` |
| 162 | xor | `const closer = (rootBig ^ tBig) < (this.nodeId ^ tBig);` |
| 165 | regionrule | `if ((supersedesMine \|\| (closer && !staleClaim)) && this._roleRegionOk(tBig, rootBig)) {` |
| 231 | xor | `let best = this.nodeId, bestD = this.nodeId ^ tBig;` |
| 236 | xor | `const d = nb ^ tBig; if (d < bestD) { bestD = d; best = nb; }` |
| 240 | xor | `if (b) { try { const rb = idBig(b.root); const d = rb ^ tBig; if (d < bestD) { bestD = d; best = rb; } } catch { /* */ } }` |
| 341 | xor | `let best = null, bd = this.nodeId ^ topicBig;` |
| 344 | xor | `if (cur != null && cur !== this.nodeId && !curIsBridge && (cur ^ topicBig) < bd) { best = cur; bd = cur ^ topicBig; }` |
| 348 | xor | `const d = b ^ topicBig;` |
| 486 | regionrule | `if (this._regionRoles && !this._roleRegionOk(t, b)) continue;   // REGION ROLES: the nominee is in the topic's region` |
| 487 | xor | `const d = b ^ t;` |
| 499 | xor | `const ids = [...seen.keys()].sort((a, b) => ((a ^ t) < (b ^ t) ? -1 : 1)).slice(0, 16).map((b) => lc(idHex(b)));` |
| 504 | xor | `if (cD >= (this.nodeId ^ t)) return;                    // nothing strictly closer visited → keep the claim` |

## kernel:pubsub/signedExpiry.js

| line | pattern | code |
|---|---|---|
| 72 | xor | `const HEX_RE = /^[0-9a-f]+$/;        // lowercase hex ONLY — rejects upper-case + non-hex` |

## kernel:pubsub/syncEngine.js

| line | pattern | code |
|---|---|---|
| 424 | regionrule | `if (this._regionIneligible(topicBig)) { this._regionRefuse('backup', topicBig); return; }   // REGION ROLES` |
| 489 | regionrule | `&& !RootClaim.claimWins(topicBig, { id: gen.root, epoch: gen.epoch }, { id: role.standbyGen.root, epoch: role.standbyGen.epoch }, !!this._regionRoles)` |

## kernel:pubsub/wireHandlers.js

| line | pattern | code |
|---|---|---|
| 307 | regionrule | `if (!this.axonRoles.has(topicBig) && this._regionIneligible(topicBig)) return this._regionStop(T.SUB, topicBig);` |
| 471 | xor | `const dd = idBig(c) ^ target;` |
| 500 | regionrule | `if (this._regionRoles && !this._roleRegionOk(role.topicId, s)) continue;   // REGION ROLES: a child relay is a role (David 2026-11-13, answer 1)` |
| 590 | regionrule | `if (this._regionIneligible(topicBig)) {` |
| 652 | regionrule | `if (!this.axonRoles.has(topicBig) && this._regionIneligible(topicBig)) return this._regionStop(T.PUB, topicBig);   // REGION ROLES: stop, not consumed` |
| 1174 | regionrule | `if (this._regionRoles) {` |
| 1176 | regionrule | `if (tb !== null && !this.axonRoles.get(tb)?.isRoot && this._regionIneligible(tb)) { this._regionRefuse('backup', tb); return; }` |
| 1801 | regionrule | `if (!this.axonRoles.has(topicBig) && this._regionIneligible(topicBig)) return this._regionStop(T.KILL, topicBig);   // REGION ROLES` |
| 2049 | regionrule | `if (!this.axonRoles.has(topicBig) && this._regionIneligible(topicBig)) return this._regionStop(T.METRICSON, topicBig);   // REGION ROLES` |

## kernel:pubsub/writeFlight.js

| line | pattern | code |
|---|---|---|
| 368 | regionrule | `if (this._regionRoles && !this._roleRegionOk(tBig, nb)) continue;   // REGION ROLES: the retry target is in the topic's region` |
| 369 | xor | `const d = nb ^ tBig;` |
| 374 | xor | `const selfD = this.nodeId ^ tBig;` |
| 377 | regionrule | `if (!this._regionIneligible(tBig) && (bestD === null \|\| selfD < bestD)) { bestD = selfD; best = this.nodeId; }` |

## kernel:transport/handshake-auth.js

| line | pattern | code |
|---|---|---|
| 236 | xor | `function isHex(s) { return /^[0-9a-fA-F]*$/.test(s); }` |

## kernel:transport/handshake.js

| line | pattern | code |
|---|---|---|
| 132 | xor | `const m = s.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+](.+))?$/);` |

## kernel:transport/node/index.js

| line | pattern | code |
|---|---|---|
| 139 | xor | `if (typeof wsUrl !== 'string' \|\| !/^wss?:\/\//.test(wsUrl)) {` |

## kernel:transport/web/composite.js

| line | pattern | code |
|---|---|---|
| 415 | xor | `else if (typeof id === 'string' && /^[0-9a-f]{66}$/i.test(id)) { try { big = BigInt('0x' + id); } catch { big = null; } }` |

## kernel:transport/web/graduated_sample.js

| line | pattern | code |
|---|---|---|
| 20 | xor | `const HEX66 = /^[0-9a-f]{66}$/;` |

## kernel:transport/web/index.js

| line | pattern | code |
|---|---|---|
| 242 | xor | `if (typeof bridgeUrl !== 'string' \|\| !/^wss?:\/\//.test(bridgeUrl)) {` |
| 555 | regionbyte | `regionOf: (meshId) => {` |
| 558 | regionbyte | `return (typeof n === 'bigint') ? toHex(n).slice(0, 2).toLowerCase() : null;` |
| 796 | xor | `if (typeof frame.nodeId === 'string' && /^[0-9a-f]{6,}$/i.test(frame.nodeId)) {` |
| 1056 | xor | `if (!/^\d+$/.test(head)) return 0;              // strict: leading field must be all digits` |
| 1637 | xor | `function isReturnKey(key) { return typeof key === 'string' && /^ret\d+~/.test(key); }` |
| 1661 | xor | `if (typeof url !== 'string' \|\| !/^wss?:\/\//.test(url)) return done0('bad-address');` |

## kernel:transport/web/mesh.js

| line | pattern | code |
|---|---|---|
| 205 | xor | `const m = sdp.match(/^a=fingerprint:(\S+)\s+([0-9A-Fa-f:]+)\s*$/m);` |
| 220 | xor | `const HEX_NODE_ID = /^[0-9a-f]{66}$/;` |
| 350 | regionbyte | `this._degreeRegionOf  = typeof d.regionOf === 'function' ? d.regionOf : () => null;` |

## kernel:transport/wire.js

| line | pattern | code |
|---|---|---|
| 36 | xor | `if (typeof value === 'string' && /^-?\d+n$/.test(value)) {` |

## kernel:utils/geo.js

| line | pattern | code |
|---|---|---|
| 101 | clz | `clz264,` |
| 108 | regionbyte | `extractS2Prefix,` |
| 110 | regionbyte | `s2PrefixOfHex,` |
| 121 | clz | `clz264,` |
| 128 | regionbyte | `extractS2Prefix,` |
| 130 | regionbyte | `s2PrefixOfHex,` |
| 158 | xor | `const flippedBitB = ((selfId >> bBig) & 1n) ^ 1n;` |

## kernel:utils/hexid.js

| line | pattern | code |
|---|---|---|
| 126 | xor | `throw new RangeError('id out of range [0, 2^${ID_BITS}): ${id}');` |
| 152 | xor | `if (!/^[0-9a-fA-F]+$/.test(hex)) {` |
| 166 | xor | `/^[0-9a-fA-F]+$/.test(hex);` |
| 195 | xor | `throw badId(new RangeError('asId: id out of range [0, 2^${ID_BITS}): ${v}'));` |
| 201 | xor | `if (h.length === 0 \|\| !/^[0-9a-fA-F]+$/.test(h)) {` |
| 206 | xor | `throw badId(new RangeError('asId: id out of range [0, 2^${ID_BITS}): ${v}'));` |
| 249 | xor | `throw new RangeError('hash256 out of range [0, 2^256): ${hash256}');` |
| 259 | regionbyte | `export function extractS2Prefix(id) {` |
| 261 | regionbyte | `throw new TypeError('extractS2Prefix expects bigint, got ${typeof id}');` |
| 285 | regionbyte | `export function s2PrefixOfHex(hex) {` |
| 289 | regionbyte | `return parseInt(hex.slice(0, 2), 16);` |
| 304 | xor | `return a ^ b;` |
| 322 | clz | `export function clz264(n) {` |
| 324 | clz | `throw new TypeError('clz264 expects bigint, got ${typeof n}');` |
| 333 | clz | `const msb = i * 32 + (31 - Math.clz32(chunk));   // 0-indexed bit position from LSB` |
| 351 | clz,xor | `return Math.min(ID_BITS - 1, clz264(selfId ^ peerId));` |

## kernel:utils/region-names.js

| line | pattern | code |
|---|---|---|
| 255 | fold | `export const MAJORS = Object.freeze({` |
| 279 | fold | `const MAJOR_CODES = Object.freeze(Object.keys(MAJORS).map(Number));` |
| 286 | fold | `const FOLD_OVERRIDES = Object.freeze({ 0x4e: 0x4c, 0x4f: 0x4c });` |
| 305 | fold | `if (MAJORS[c] !== undefined) { out[c] = c; continue; }` |
| 306 | fold | `if (FOLD_OVERRIDES[c] !== undefined) { out[c] = FOLD_OVERRIDES[c]; continue; }` |
| 324 | fold | `export function canonicalRegion(nameOrCode) {` |
| 336 | fold | `Array.from({ length: S2_CELL_COUNT }, (_, c) => MAJORS[CANONICAL_CODE[c]]));` |
| 342 | fold | `for (const c of MAJOR_CODES) m.set(MAJORS[c], c);            // animal → itself` |
| 358 | xor | `const n = /^0x[0-9a-f]+$/i.test(t) ? parseInt(t, 16)` |
| 359 | xor | `: /^\d+$/.test(t)          ? parseInt(t, 10)` |
| 391 | fold | `export function regionCode(name) {` |
| 406 | fold | `export function resolveRegion(token) {` |
| 407 | fold | `return canonicalRegion(token);` |
| 427 | fold | `const code = resolveRegion(nameOrCode);` |
| 438 | fold | `MAJOR_CODES.slice().sort((a, b) => a - b).map((code) => ({ code, name: MAJORS[code] })));` |

## kernel:utils/s2.js

| line | pattern | code |
|---|---|---|
| 63 | bridgeFF | `export const SYSTEM_REGION_BRIDGE = 0xff;` |
| 170 | xor | `d += s * s * ((3 * rx) ^ ry);` |
| 187 | xor | `const ry = 1 & (t ^ rx);` |
