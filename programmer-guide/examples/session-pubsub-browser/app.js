// session-pubsub-browser: the smallest browser application on Axona.
// Written against @axona/protocol v4.176.1. Not run on a live network.
//
// One topic, one text box. The peer lives inside a managed session, so a
// hidden tab leaves the mesh and a shown tab comes back as a NEW node.

import { connect } from '@axona/protocol/connect.js';
import { createAuthorIdentity, KERNEL_VERSION } from '@axona/protocol';
import {
  createManagedSession, EnvironmentMonitor, attachBrowser, hiddenGraceMs,
  makeMessage, readMessage, readSender,
} from '@axona/protocol/std';

const BRIDGE = 'wss://testnet.axona.net';                          // the testnet bridge
const HERE   = { lat: 38.0, lng: -77.0 };                          // seats this node in region 'eagle'
const TOPIC  = { region: 'eagle', name: 'session-pubsub-demo' };   // an open topic: anyone reads, anyone writes

const $ = (id) => document.getElementById(id);
const say = (...parts) => {
  console.log('[demo]', ...parts);
  const line = document.createElement('div');
  line.textContent = parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ');
  $('log').prepend(line);
};

// The author key is the one thing this page keeps. It lives in localStorage
// and outlives every node the session builds.
const author = await createAuthorIdentity({ persistAs: 'session-pubsub-demo:author' });
$('who').textContent = `kernel ${KERNEL_VERSION} · author ${author.authorId.slice(0, 8)}`;

// ── The application's own state ─────────────────────────────────────────
let peer = null;               // the send-ready peer: subscribed, of the current generation. null otherwise
let retryMs = 2_000;           // wait before retrying a failed subscribe. This page's choice, not a kernel constant.
const shown = new Map();       // msgId -> <li>. A new node replays history, so render by msgId.

function onEnvelope(env) {
  if (env.deleted) {                                   // a retraction: { msgId, topic, deleted: true, ts, seq }
    shown.get(env.msgId)?.remove();
    shown.delete(env.msgId);
    return;
  }
  if (shown.has(env.msgId)) return;                    // already on the page from an earlier node
  const li = document.createElement('li');
  const mine = env.signerPubkey === author.authorId;
  li.textContent = `${new Date(env.ts).toLocaleTimeString()}  ${readSender(env)}${mine ? ' (you)' : ''}: ${readMessage(env.message)}`;
  shown.set(env.msgId, li);
  $('messages').append(li);
}

// Subscribe on ONE node. `signal` belongs to that node's generation and
// aborts when the session ends it. A row that arrives after that is dropped.
async function subscribe(p, signal) {
  await p.sub(TOPIC, (env) => {
    if (signal.aborted) return;                        // a row from a node the session has ended
    if (env.terminated) {
      // The root ended the topic's generation and the kernel stopped this
      // subscription. There is no message on this row. Subscribe again.
      say('topic terminated at generation', env.generation, '- subscribing again');
      subscribe(p, signal).catch((e) => say('re-subscribe failed:', e.code || e.message));
      return;
    }
    onEnvelope(env);
  }, { since: 'all' });
}

// The subscribe failed on a live node. The session reports that nowhere and
// retries nothing: it keeps the node and stays in 'starting-subscriptions'.
// End that node, wait, and ask for a new one.
async function retrySubscribe(gen) {
  await session.suspend('subscribe-failed');           // onStopSubscriptions runs, then an orderly leave
  const wait = retryMs;
  retryMs = Math.min(retryMs * 2, 30_000);
  say(`generation ${gen}: retrying in ${wait} ms`);
  await new Promise((r) => setTimeout(r, wait));
  if (session.gen !== gen || session.state === 'closed') return;   // something else moved the session on
  try {
    await session.resume();                            // clears the suspension and starts a NEW generation
  } catch (err) {
    say('connect failed:', err.code || err.name, '-', err.message);
  }
}

// ── The session: one generation = one node under one fresh id ───────────
const monitor = new EnvironmentMonitor({
  onDiagnostic: (e) => console.debug('[demo] environment:', e.kind),
});

const session = createManagedSession({
  monitor,

  // Build a NEW node. connect() mints a fresh node identity on every call.
  // `signal` aborts if the session cancels this generation mid-connect.
  connect: async ({ gen, signal }) => {
    say(`generation ${gen}: connecting to ${BRIDGE}`);
    const { peer: p, status } = await connect({ bridge: BRIDGE, location: HERE, author: false, signal });
    say(`generation ${gen}: mesh ready`, status);
    return p;
  },

  // The session is ending this node, and has already aborted its signal.
  // Synchronous. Use nothing of the node afterwards.
  onStopSubscriptions: ({ sessionGen, reason, urgent }) => {
    peer = null;
    say(`generation ${sessionGen}: leaving (${reason}, ${urgent ? 'urgent close' : 'orderly leave'})`);
  },

  // The old node's transport has stopped.
  onDisconnected: ({ sessionGen, report }) => {
    say(`generation ${sessionGen}: disconnected, handoff ${report?.handoff}`);
  },

  // A new node is up. The session re-subscribes nothing: that is this function's job.
  // `peer` is set only AFTER the subscribe, and only if the session has not
  // ended this node while the subscribe was pending.
  onStartSubscriptions: async ({ peer: p, nodeId, nodeIdChanged, sessionGen, signal }) => {
    say(`generation ${sessionGen}: node ${String(nodeId).slice(0, 12)}`, nodeIdChanged ? '(a new id)' : '(the same id)');
    try {
      await subscribe(p, signal);
    } catch (err) {
      if (signal.aborted) return;                      // the node ended first: nothing failed
      say(`generation ${sessionGen}: subscribe failed:`, err.code || err.name, '-', err.message);
      retrySubscribe(sessionGen);
      throw err;                                       // whenRegistered(sessionGen) resolves 'aborted'
    }
    if (signal.aborted) return;                        // ended while the subscribe was pending: p is retired
    peer = p;
    retryMs = 2_000;
  },

  // A return the session started by itself (the tab came back) whose connect() threw.
  onConnectError: (err) => say('reconnect failed:', err.code || err.name, '-', err.message),

  // A node's transport would not stop. No replacement is dialled beside it.
  onCloseError: ({ sessionGen, report }) => say(`generation ${sessionGen}: did not close:`, report?.closeError || 'closure not confirmed'),
});

// Watch the page. 30 s of grace for a hidden tab on a desktop browser, none on a phone or tablet.
const grace = hiddenGraceMs(window);
attachBrowser(monitor, window, document, { hiddenGraceMs: grace });
say(`hidden-tab grace: ${grace} ms`);

async function start() {
  try {
    const gen = await session.start();
    if (gen === null) { say('not started: the page cannot serve right now (hidden or offline). It starts when it can.'); return; }
    // start() resolves BEFORE onStartSubscriptions has finished.
    const registered = await session.whenRegistered(gen);
    say(`generation ${gen}: ${registered === 'registered' ? 'subscribed' : 'not subscribed (the subscribe failed, or the node ended first)'}`);
  } catch (err) {
    // MESH_UNREACHABLE: the bridge answered and no WebRTC peer formed in time.
    say('connect failed:', err.code || err.name, '-', err.message);
  }
}

// ── The page ────────────────────────────────────────────────────────────
$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const text = $('text').value.trim();
  if (!text) return;
  if (!peer) { say('off the mesh: nothing sent'); return; }
  try {
    await peer.pub(TOPIC, makeMessage(text), { signWith: author });
    $('text').value = '';
  } catch (err) {
    say('publish failed:', err.code || err.name, '-', err.message);
  }
});

$('reconnect').addEventListener('click', start);       // start() does nothing while a generation is live

setInterval(() => {
  $('status').textContent = `session ${session.state} · generation ${session.gen} · ${monitor.serving ? 'may serve' : 'blocked: ' + [...monitor.blocking].join(', ')}`;
}, 500);

await start();
