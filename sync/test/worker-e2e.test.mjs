#!/usr/bin/env node
/**
 * [P0#17+#19] Worker hardening, end to end against a local `wrangler dev`.
 *
 *   cd sync && node test/worker-e2e.test.mjs
 *   node test/worker-e2e.test.mjs --port 9187
 *
 * Requires Node >= 22 (built-in WebSocket + fetch). Hermetic: D1/KV persist
 * into a throwaway dir, the rate budgets come in through --var so the burst
 * scenario can use a tiny one. No production access, no writes beyond it.
 */

import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';

const flag = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
const PORT = Number(flag('--port', 9187));
const WRANGLER = String(flag('--wrangler', 'wrangler@3.114.4'));
const BASE = `http://127.0.0.1:${PORT}`;

/* Budgets for this run: tiny SYNC bucket (the burst hits at request #9),
 * roomy ADMIN/REALM buckets so the other scenarios never trip them. */
const KEY = 'e2e-stats-key';
const CODE = 'AB12CD34EF';

const sha = (s) => import('node:crypto')
  .then((c) => c.createHash('sha256').update(s).digest('hex').slice(0, 8));

/* ------------------------------------------------------------------ boot -- */

const stateDir = `${tmpdir()}/hardening-${Date.now()}`;
mkdirSync(stateDir, { recursive: true });

const child = spawn('npx', [
  'wrangler@' + WRANGLER.replace(/^wrangler@/, ''),
  'dev', '--port', String(PORT), '--ip', '127.0.0.1',
  '--persist-to', stateDir,
  '--var', `STATS_KEY:${KEY}`, 'RATE_SYNC:8', 'RATE_ADMIN:40', 'RATE_REALM:40',
], { cwd: new URL('..', import.meta.url).pathname, env: process.env });

let ready = null;
const bootOut = [];
const readyP = new Promise((res, rej) => {
  ready = res;
  setTimeout(() => rej(new Error(`wrangler dev did not boot:\n${bootOut.join('')}`)), 180000);
});
child.stdout.on('data', (d) => { bootOut.push(String(d)); if (/Ready on/.test(String(d))) ready(BASE); });
child.stderr.on('data', (d) => { bootOut.push(String(d)); if (/Ready on/.test(String(d))) ready(BASE); });

/* any failure kills the child first: a leftover wrangler dev makes the next
 * run wait for the boot only to find the port already taken */
process.on('uncaughtException', (e) => {
  console.error('UNCAUGHT:', (e && e.stack) || e);
  try { child.kill('SIGTERM'); } catch {}
  process.exit(1);
});
process.on('unhandledRejection', (e) => {
  console.error('REJECTION:', (e && e.stack) || e);
  try { child.kill('SIGTERM'); } catch {}
  process.exit(1);
});
await readyP;
console.log(`[e2e] worker ready on ${BASE}`);

/* ------------------------------------------------------------------ ws ---- */

/* Tokens minted in earlier scenarios are kept and re-presented, exactly what
 * the real client does with localStorage ([P0#18]): the claim rides the same
 * first hola, and a kept identity claimed tokenless is refused (4001) — so a
 * scenario that reconnects a code proves itself instead of re-minting. */
const TOKS = new Map();
const firstMsgFor = (code) => {
  const tok = TOKS.get(code);
  return JSON.stringify(tok ? { t: 'hola', c: code, tok } : { t: 'hola', c: code });
};

const reinoUrl = (q = '') => `ws://127.0.0.1:${PORT}/reino/0${q}`;

function connect(url, code = null, firstText = null) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    const c = { ws, msgs: [], closed: null, id: null, tok: null };
    const done = () => { if (!c.res) { c.res = true; resolve(c); } };
    ws.addEventListener('message', (ev) => {
      let d; try { d = JSON.parse(ev.data); } catch { return; }
      c.msgs.push(d);
      if (d.t === 'yo') {
        c.id = d.id;
        if (d.tok) { c.tok = d.tok; if (code) TOKS.set(code, d.tok); }
      }
    });
    ws.addEventListener('close', (ev) => {
      c.closed = { code: ev.code, reason: ev.reason || '' };
      done();
    });
    ws.addEventListener('error', () => {});
    ws.addEventListener('open', () => {
      try {
        const msg = firstText || (code ? firstMsgFor(code) : null);
        if (msg) ws.send(msg);
      } catch {}
    });
    setTimeout(done, 9000);    // give-up deadline: no close event, no yo
    c.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  });
}
/* --------------------------------------------------------------- podar --- */
/* GET is gone, the key rides the body, wrong/missing keys answer uniformly. */

{
  const r = await fetch(`${BASE}/podar?ns=p&dry=1`);
  assert.equal(r.status, 405, 'GET /podar is gone (405)');
  const r2 = await fetch(`${BASE}/podar`, { method: 'POST' });
  assert.equal(r2.status, 401, 'POST /podar with no key is 401');
  const r3 = await fetch(`${BASE}/podar`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ k: 'wrong-key-but-same-length', ns: 'p', dry: true }),
  });
  assert.equal(r3.status, 401, 'POST /podar with a wrong key is 401 too (no oracle)');

  const r4 = await fetch(`${BASE}/podar`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ k: KEY, ns: 'p', dry: true }),
  });
  assert.equal(r4.status, 200, 'POST /podar with the key in the body works');
  const j4 = await r4.json();
  assert.equal(j4.seco, true, 'the dry run reports its seco flag back');
  console.log('[e2e] /podar matrix OK');
}

/* --------------------------------------------------------------- /stats --- */
/* Same key, same compare (timing-safe): with token missing the panel answers
 * its own config error — which is only reachable with the key accepted. */

{
  const bad = await fetch(`${BASE}/stats?k=that-is-not-the-key`);
  assert.equal(bad.status, 404, 'a wrong key keeps the panel a 404');
  const good = await fetch(`${BASE}/stats?k=${encodeURIComponent(KEY)}`);
  assert.equal(good.status, 500, 'the right key reaches the panel (500 = CF_AE_TOKEN missing in dev)');
  console.log('[e2e] /stats timing-safe compare OK');
}

/* --------------------------------------------------- realm: auth + limits */

{
  // the first message must be hola; a pos before it is a closed violation
  const c = await connect(reinoUrl('?n=Prober&px=1&pz=2'), null, JSON.stringify({ t: 'pos', px: 1, pz: 2 }));
  assert.equal(c.closed && c.closed.code, 4003, 'a socket whose first message is not hola closes 4003');

  // hola with a non-code closes 4003 as well
  const c2 = await connect(reinoUrl(), null, JSON.stringify({ t: 'hola', c: 'short' }));
  assert.equal(c2.closed && c2.closed.code, 4003, 'hola with an invalid code closes 4003');
  console.log('[e2e] realm auth gate OK');
}

{
  // the honest handshake: the code arrives in the first message, never in the
  // query — and a code left (maliciously) in the query is ignored. Tokenless
  // the room mints a claim token ([P0#18]): the answer carries it.
  const c = await connect(reinoUrl(`?c=Z10ZZZZZZZ&n=Prober&px=1&pz=2`), CODE);
  assert.equal(c.closed, null, 'a valid hola keeps the socket open');
  assert.equal(c.id, await sha(CODE), 'the id comes from the hola code, not from the query');
  assert.ok(/^[0-9a-f]{32}$/.test(c.tok || ''), 'a tokenless first claim mints a 32-hex token ([P0#18])');
  c.ws.close(1000);
  console.log('[e2e] code moved out of the WS query OK');
}

{
  // room count: only proven sockets count (two fresh codes, both mint)
  const ghost = await connect(reinoUrl());            // opens, never says hola
  const peek = await connect(reinoUrl('?n=Peek'), 'ZZQQ7W3K9P');
  const c = await connect(reinoUrl('?n=Prober'), 'ZZQQ7W3K9M');
  const n = await (await fetch(`${BASE}/reino/0`)).json();
  assert.equal(n.en_la_zona, 2, 'the live count is proven sockets only (2, not 3)');
  ghost.ws.close(1000);
  c.ws.close(1000);
  peek.ws.close(1000);
  console.log('[e2e] presence count counts proven sockets OK');
}

{
  // oversize message: 1009, nothing relayed
  const flooderUrl = reinoUrl('?n=Flood&px=1&pz=2');
  const observer = await connect(reinoUrl('?n=Obs&px=3&pz=4'), 'ZZQQ7W3K9N');
  const big = JSON.stringify({ t: 'pos', pad: 'x'.repeat(5000) });
  const c = await connect(flooderUrl, CODE);   // proves with the minted token
  await c.wait(120);
  c.ws.send(big);
  await c.wait(300);
  assert.equal(c.closed && c.closed.code, 1009, 'an oversized message closes 1009');
  const nObs = observer.msgs.filter((m) => m.t === 'pos').length;
  assert.equal(nObs, 0, 'the oversized message was never relayed');
  observer.ws.close(1000);
  console.log('[e2e] WS size cap OK');
}

{
  // sustained burst: the first frames relay, the flood is dropped, the socket
  // disconnects (4008) once the drops pile up
  const observer = await connect(reinoUrl('?n=Obs&px=3&pz=4'), 'ZZQQ7W3K9N');
  const c = await connect(reinoUrl('?n=Flood&px=1&pz=2'), CODE);   // proves with the minted token
  await c.wait(120);
  for (let i = 0; i < 300; i++) {
    try { c.ws.send(JSON.stringify({ t: 'pos', px: i, pz: i })); } catch { break; }
    if (i % 25 === 0) await c.wait(5);                 // let the DO drain a bit
  }
  await c.wait(500);
  assert.equal(c.closed && c.closed.code, 4008, 'a sustained burst disconnects (4008)');
  const nObs = observer.msgs.filter((m) => m.t === 'pos').length;
  assert.ok(nObs > 0, 'normal-rate messages still relay before the flood');
  assert.ok(nObs < 150, 'most of an abusive burst is dropped, not relayed');
  observer.ws.close(1000);
  console.log('[e2e] WS burst limit OK');
}

/* -------------------------------------------------- HTTP burst (last) ---- */

{
  // the sync bucket is tiny this run (8/min): the burst must hit 429
  const statuses = [];
  for (let i = 0; i < 12; i++) {
    const r = await fetch(`${BASE}/s/AAAAAAAAAA`);
    statuses.push(r.status);
    if (/^42[0-9]/.test(String(r.status))) {
      assert.equal(r.headers.get('retry-after'), '60', '429 answers carry the window');
    }
  }
  assert.ok(statuses.includes(429), `the burst hits the rate limit (statuses: ${statuses})`);
  assert.ok(statuses.filter((s) => s === 429).length >= 3, 'once limited, the burst stays limited');
  console.log('[e2e] HTTP rate limit OK');
}

child.kill('SIGTERM');
try { rmSync(stateDir, { recursive: true, force: true }); } catch {}
console.log('worker-e2e.test.mjs: all scenarios passed');
