#!/usr/bin/env node
/**
 * [P0#17+#19] Worker hardening, end to end against a local `wrangler dev`.
 *
 *   cd sync && node test/worker-e2e.test.mjs
 *   node test/worker-e2e.test.mjs --port 9187
 *
 * Requires Node >= 22 (built-in fetch). Hermetic: D1/KV persist into a
 * throwaway dir, the rate budgets come in through --var so the burst scenario
 * can use a tiny one. No production access, no writes beyond it.
 *
 * The s: round trip is the flashcard deck path ([P0.5#4]: the p: space, the
 * realm socket and /err left this worker and live in ccarf-rpg-sync).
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
 * roomy ADMIN bucket so the key-gated scenarios never trip it. */
const KEY = 'e2e-stats-key';
const CODE = 'AB12CD34EF';

/* ------------------------------------------------------------------ boot -- */

const stateDir = `${tmpdir()}/hardening-${Date.now()}`;
mkdirSync(stateDir, { recursive: true });

/* Local D1 starts empty: the deck table has to exist before the worker can
 * read or write a row (production has it; the schema is not in this repo). */
const SCHEMA = 'CREATE TABLE IF NOT EXISTS mazos ' +
  '(code TEXT PRIMARY KEY, rev INTEGER NOT NULL, ts INTEGER NOT NULL, payload TEXT NOT NULL)';
{
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync('npx', [
    WRANGLER, 'd1', 'execute', 'CARDS_DB', '--local',
    '--persist-to', stateDir, '--command', SCHEMA,
  ], { cwd: new URL('..', import.meta.url).pathname, env: process.env, encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stdout || '', r.stderr || '');
    throw new Error('could not create the mazos table in the local D1');
  }
  console.log('[e2e] local D1 schema ready');
}

const child = spawn('npx', [
  'wrangler@' + WRANGLER.replace(/^wrangler@/, ''),
  'dev', '--port', String(PORT), '--ip', '127.0.0.1',
  '--persist-to', stateDir,
  '--var', `STATS_KEY:${KEY}`, 'RATE_SYNC:8', 'RATE_ADMIN:40',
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

/* -------------------------------------------------- deck round trip (s:) -- */
/* The flashcard path the app uses: read, write with the rev it read, and a
 * stale rev answers 409 with the live one. */

{
  const put = (rev) => fetch(`${BASE}/s/${CODE}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rev, payload: { cards: { q1: { ok: 2 } }, deck: { answers: { q1: 1 } } } }),
  });

  const empty = await fetch(`${BASE}/s/${CODE}`);
  assert.equal(empty.status, 404, 'a code nobody saved yet is 404 empty');
  assert.equal((await empty.json()).error, 'empty');

  const first = await put(0);
  assert.equal(first.status, 200, 'the first PUT of a deck creates the row');
  assert.equal((await first.json()).rev, 1);

  const read = await fetch(`${BASE}/s/${CODE}`);
  assert.equal(read.status, 200, 'the row reads back');
  const row = await read.json();
  assert.equal(row.rev, 1);
  assert.deepEqual(row.payload.cards, { q1: { ok: 2 } }, 'the deck payload round-trips byte for byte');

  const stale = await put(0);
  assert.equal(stale.status, 409, 'a stale rev is a conflict, never a silent overwrite');
  assert.equal((await stale.json()).rev, 1, 'the 409 carries the live rev');

  const next = await put(1);
  assert.equal(next.status, 200, 're-reading and retrying lands the write');
  assert.equal((await next.json()).rev, 2);
  console.log('[e2e] deck (s:) round trip OK');
}

/* ------------------------------------------------------------- no RPG ---- */
/* The p: space, the realm socket and /err moved to ccarf-rpg-sync: here they
 * are plain 404s/405s, and nothing answers as if the space still existed. */

{
  assert.equal((await fetch(`${BASE}/p/${CODE}`)).status, 404, 'the p: space is gone (404)');
  assert.equal((await fetch(`${BASE}/reino/0`)).status, 404, 'the realm route is gone (404)');
  assert.equal((await fetch(`${BASE}/err`, { method: 'POST', body: '{}' })).status, 404, '/err is gone (404)');
  const podarP = await fetch(`${BASE}/podar`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ k: KEY, ns: 'p', dry: true }),
  });
  assert.equal(podarP.status, 400, 'a stale ns:"p" prune is refused (400), it never touches the decks');
  console.log('[e2e] RPG surface is gone OK');
}

/* --------------------------------------------------------------- podar --- */
/* GET is gone, the key rides the body, wrong/missing keys answer uniformly. */

{
  const r = await fetch(`${BASE}/podar?ns=s&dry=1`);
  assert.equal(r.status, 405, 'GET /podar is gone (405)');
  const r2 = await fetch(`${BASE}/podar`, { method: 'POST' });
  assert.equal(r2.status, 401, 'POST /podar with no key is 401');
  const r3 = await fetch(`${BASE}/podar`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ k: 'wrong-key-but-same-length', ns: 's', dry: true }),
  });
  assert.equal(r3.status, 401, 'POST /podar with a wrong key is 401 too (no oracle)');

  const r4 = await fetch(`${BASE}/podar`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ k: KEY, ns: 's', dry: true }),
  });
  assert.equal(r4.status, 200, 'POST /podar with the key in the body works');
  const j4 = await r4.json();
  assert.equal(j4.seco, true, 'the dry run reports its seco flag back');
  assert.equal(j4.ns, 's', 'the deck space is the only one left');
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

/* -------------------------------------------------- HTTP burst (last) ---- */

{
  // the sync bucket is tiny this run (8/min, 7 already spent above): the burst
  // must hit 429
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
