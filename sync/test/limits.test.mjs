#!/usr/bin/env node
/**
 * [P0#17+#19] Worker hardening, unit level (no wrangler, no network).
 *
 *   cd sync && node test/limits.test.mjs
 *
 * Covers the primitives the hardened worker adds:
 *   - Limitador: per-bucket/per-IP in-memory rate limiting with TTL windows.
 *   - mismaClave: STATS_KEY compared with a timing-safe equal (never ===).
 *   - Reino.ws gate: {'t':'hola', c:<code>, tok:<token?>} is the first message
 *     of every socket; nothing else speaks, nothing is relayed to sockets
 *     that have not proven a code, and the room count only counts proven
 *     sockets. The token claim ([P0#18]) rides the same hola: tokenless
 *     first claims mint, wrong/kept claims close with the 4001 class.
 *   - Reino.ws limits: one message per socket can't exceed WS_MAX bytes and
 *     a sustained burst is dropped and then disconnected.
 * Plus byte-level asserts on the shipped worker.js (the file the deploy
 * would serve), following the style of worker-nombres.test.mjs.
 */
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../worker.js', import.meta.url));
const W = await import(new URL('../worker.js', import.meta.url).href + '?fresh=1');

const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);

/* ------------------------------------------------------------ Limitador -- */

{
  const l = new W.Limitador({ sync: 2 });
  const now = 1_000_000;
  assert.equal(l.ok('sync', '1.1.1.1', now), true, 'first request passes');
  assert.equal(l.ok('sync', '1.1.1.1', now), true, 'second request passes');
  assert.equal(l.ok('sync', '1.1.1.1', now), false, 'third request in window is rejected');
  // burst from a different IP does not count on this one
  assert.equal(l.ok('sync', '2.2.2.2', now), true, 'the limit is per IP');
  // once the window expires the IP gets a fresh budget
  assert.equal(l.ok('sync', '1.1.1.1', now + 60_001), true, 'window reset grants a new budget');
}

{
  const l = new W.Limitador({ sync: 5 });
  const now = 0;
  for (let i = 0; i < 5; i++) assert.equal(l.ok('sync', 'ip', now + i), true);
  // the map is a Map with a ceiling: expired entries get pruned, never grows unbounded
  for (let h = 0; h < 600; h++) {
    assert.equal(l.ok('sync', `flood-${h}`, now + h), true, 'each fresh IP has its own bucket');
  }
  l.poda(now + 60_001);                       // everything from `now` is expired
  assert.equal(l.m.size + 1 <= 600 || l.m.size === 0, true, 'pruning can shrink the map');
  assert.equal(l.m.size < 600, true, 'pruned map is smaller than the flood');
}

{
  const l = new W.Limitador({ sync: 10 });
  // a bucket with no configured limit never rejects (typo safety, not a hole)
  assert.equal(l.ok('nosuch', '1.2.3.4', 0), true, 'unknown bucket is not enforced');
}

/* ------------------------------------------------------------ mismaClave -- */

{
  assert.equal(await W.mismaClave('k', 'k'), true, 'equal keys compare equal');
  assert.equal(await W.mismaClave('k', 'j'), false, 'equal-length wrong key fails');
  assert.equal(await W.mismaClave('k', 'other length'), false, 'different length fails');
  assert.equal(await W.mismaClave('', 'k'), false, 'missing key fails');
  assert.equal(await W.mismaClave('k', ''), false, 'missing secret fails');
  assert.equal(await W.mismaClave(undefined, 'k'), false, 'undefined request key fails');
}

/* ----------------------------------------------------------- Reino gate -- */
/* Stub of the parts of the Durable Object state the message path touches. */

class FakeState {
  constructor() {
    this.sockets = [];
    /* the durable storage `probar` mints under ([P0#18]) and the duel
     * registry writes to: a map is exactly the surface the worker uses. */
    const store = new Map();
    this.storage = {
      get: async (k) => store.get(k),
      put: async (k, v) => { store.set(k, v); },
      delete: async (k) => { store.delete(k); },
      list: async (o) => {
        const out = [];
        for (const [k, v] of store) if (k.startsWith((o && o.prefix) || "")) out.push([k, v]);
        return out;
      },
    };
  }
  getWebSockets() { return this.sockets; }
  acceptWebSocket(w) { this.sockets.push(w); }
  blockConcurrencyWhile(fn) { return fn(); }   // one decision at a time: no concurrency in unit stubs
}

class FakeSocket {
  constructor(state) {
    this.state = state;
    this.sent = [];
    this.closed = null;
    this.att = {};
    if (state) state.sockets.push(this);
  }
  deserializeAttachment() { return this.att; }
  serializeAttachment(o) { this.att = o || {}; }
  send(s) { this.sent.push(JSON.parse(s)); }
  close(code, reason) { this.closed = { code, reason }; }
}

const CODE = 'AB12CD34EF';

async function joinProven(code = CODE) {
  const st = new FakeState();
  const reino = new W.Reino(st, {});
  const ws = new FakeSocket(st);
  /* the attachment a real Reino.fetch leaves behind (display fields already
   * mapped from the query, no id: the code arrives later, in the hola) */
  ws.att = { born: 7, nombre: 'Prober', personaje: 'knight', altura: 'medio',
             px: 5, pz: 6, r: 0, hp: 100, lvl: 1 };
  await reino.webSocketMessage(ws, JSON.stringify({ t: 'hola', c: code }));
  return { st, reino, ws };
}

{
  const { ws } = await joinProven();
  assert.equal(ws.closed, null, 'a valid hola is not closed');
  assert.equal(ws.att.id, sha(CODE), 'the id is the sha256 prefix of the code, 8 hex');
  assert.ok(ws.sent.some((m) => m.t === 'yo' && m.id === ws.att.id), 'the socket learns its id (yo)');
  assert.ok(ws.att.nombre === 'Prober', 'display fields survive from the handshake');
}

{
  // the join goes to the proven members (not to the newcomer); an unproven
  // open socket is outside the room in both directions
  const st = new FakeState();
  const reino = new W.Reino(st, {});
  const observer = new FakeSocket(st);
  observer.att = {};
  await reino.webSocketMessage(observer, JSON.stringify({ t: 'hola', c: 'ZZQQ7W3K9P' }));
  const ghost = new FakeSocket(st);            // connected, never proved
  const ws = new FakeSocket(st);
  ws.att = { n: 'Prober' };
  await reino.webSocketMessage(ws, JSON.stringify({ t: 'hola', c: CODE }));
  assert.ok(observer.sent.some((m) => m.t === 'join' && m.id === sha(CODE)),
    'the proven members learn of the newcomer (join)');
  assert.ok(ws.sent.some((m) => m.t === 'yo'), 'the newcomer learns its own id');
  assert.equal(ws.sent.filter((m) => m.t === 'join').length, 1,
    'the room list the newcomer gets holds exactly the proven observer');
  assert.equal(ghost.sent.length, 0, 'an unproven socket receives nothing from the room');
  // and it can't read pos traffic either
  await reino.webSocketMessage(observer, JSON.stringify({ t: 'pos', px: 10, pz: 20 }));
  assert.equal(ghost.sent.length, 0, 'room traffic never reaches an unproven socket');
}

{
  const st = new FakeState();
  const reino = new W.Reino(st, {});
  const bad = new FakeSocket(st);
  await reino.webSocketMessage(bad, JSON.stringify({ t: 'hola', c: 'TOO-LONG-CODE' }));
  assert.equal(bad.closed && bad.closed.code, 4003, 'an invalid code closes 4003');
  assert.equal(bad.sent.length, 0, 'a rejected socket relays nothing');

  const notHola = new FakeSocket(st);
  await reino.webSocketMessage(notHola, JSON.stringify({ t: 'pos', px: 1, pz: 2 }));
  assert.equal(notHola.closed && notHola.closed.code, 4003, 'the first message must be hola');

  const ghost = new FakeSocket(st);
  await reino.webSocketMessage(ghost, JSON.stringify({ t: 'pos', px: 1, pz: 2 }));
  assert.equal(ghost.sent.length, 0, 'nothing is relayed before hola');
  assert.equal(ghost.att.id, undefined, 'no id before hola');
}

/* ------------------------------------------- proof of possession ([18]) -- */
{
  // one hola carries the identity AND the proof; a tokenless first claim mints
  const { ws, reino, st } = await joinProven(CODE);
  const yo = ws.sent.find((m) => m.t === 'yo');
  assert.ok(/^[0-9a-f]{32}$/.test(yo.tok), 'a tokenless first claim mints a 32-hex token');
  assert.equal(ws.att.pr, 1, 'the proven flag lands with the id');

  // presenting the minted token re-proves without minting again
  const ws2 = new FakeSocket(st);
  ws2.att = { born: 8, nombre: 'Prober2' };
  await reino.webSocketMessage(ws2, JSON.stringify({ t: 'hola', c: CODE, tok: yo.tok }));
  assert.equal(ws2.closed, null, 'the minted token proves');
  assert.equal((ws2.sent.find((m) => m.t === 'yo') || {}).tok, undefined, 'a valid proof mints nothing');

  // the 4001 class ([P0#18]): a wrong token, or a tokenless claim while a
  // proven socket of the identity is live, is refused — never ghosted open
  const ws3 = new FakeSocket(st);
  await reino.webSocketMessage(ws3, JSON.stringify({ t: 'hola', c: CODE, tok: 'f'.repeat(32) }));
  assert.equal(ws3.closed && ws3.closed.code, 4001, 'a wrong token is refused with 4001');

  const ws4 = new FakeSocket(st);
  ws4.att = { born: 9, nombre: 'Prober4' };
  await reino.webSocketMessage(ws4, JSON.stringify({ t: 'hola', c: CODE }));
  assert.equal(ws4.closed && ws4.closed.code, 4001, 'a tokenless claim against a live claim is 4001');
}

/* ------------------------------------------------- Reino message limits -- */

{
  const st = new FakeState();
  const reino = new W.Reino(st, {});
  const ws = new FakeSocket(st);
  ws.att = {};
  await reino.webSocketMessage(ws, JSON.stringify({ t: 'hola', c: CODE }));
  const others = [];                     // who could receive a relay
  const seen = () => st.sockets.filter((s) => s !== ws).length;
  assert.equal(seen() >= 0, true);
  // oversize: a single abusive message closes 1009 and is never relayed
  const big = 'x'.repeat(4097);
  await reino.webSocketMessage(ws, JSON.stringify({ t: 'pos', px: 1, pz: 2 }) + big);
  assert.equal(ws.closed && ws.closed.code, 1009, 'oversize message closes 1009');
  assert.equal(st.sockets.filter((s) => s.sent.some((m) => m && m.t === 'pos')).length, 0,
    'a relayed pos message never leaves the oversized socket');
}

{
  // burst: past the token bucket the messages are dropped, and sustained
  // abuse (WS_DROP_LIMIT consecutive drops) disconnects the socket (4008)
  const st = new FakeState();
  const reino = new W.Reino(st, {});
  const ws = new FakeSocket(st);
  ws.att = {};
  await reino.webSocketMessage(ws, JSON.stringify({ t: 'hola', c: CODE }));
  const peer = new FakeSocket(st);
  peer.att = {};
  await reino.webSocketMessage(peer, JSON.stringify({ t: 'hola', c: 'ZZQQ7W3K9N' }));
  let relayed = 0;
  for (let i = 0; i < 200; i++) {
    await reino.webSocketMessage(ws, JSON.stringify({ t: 'pos', px: i, pz: i }));
    relayed = peer.sent.filter((m) => m.t === 'pos').length;
  }
  assert.ok(relayed > 0, 'the first messages of the burst still go through');
  assert.ok(relayed < 200 * 0.3, 'most of an abusive burst is dropped, not relayed');
  assert.equal(ws.closed && ws.closed.code, 4008, 'sustained abuse ends in a disconnect, not forever');
}

/* ------------------------------------------------ byte-level wiring ---- */
/* The deploy serves these bytes: the file must keep the properties the
   acceptance asks for, not only the unit-tested exports. */

{
  const src = readFileSync(SRC, 'utf8');

  assert.ok(src.includes('timingSafeEqual'), 'the key compare is timing-safe, not ===');
  assert.equal(
    /searchParams\.get\("k"\)\s*!==\s*env\.STATS_KEY/.test(src), false,
    'the plain === compare of the key is gone'
  );

  // the destructive prune: POST only, key in the body, 401 uniformly
  assert.ok(src.includes('"podar solo por POST'), 'GET /podar answers 405');
  assert.ok(src.includes('json({ error: "unauthorized" }, 401)'), 'a missing/wrong key is 401');

  // the realm DO must not read the code out of the query any more
  const realm = src.slice(src.indexOf('export class Reino'), src.indexOf('/* ------------------------------------------------------------------ main --- */'));
  assert.ok(!/q\(\s*"c"/.test(realm), 'the code no longer travels in the realm query (?c=)');
  assert.ok(realm.includes('"hola"'), 'the WS auth message is present');
  assert.ok(realm.includes('1009'), 'an oversize WS message is closed with 1009');
  assert.ok(realm.includes('4008'), 'a sustained WS burst ends in 4008');
  assert.ok(realm.includes('4003'), 'a bad WS identity is closed with its own code');
  assert.ok(realm.includes('4001'), 'the 4001 class covers failed proofs ([P0#18])');
  assert.ok(realm.includes('blockConcurrencyWhile'), 'claims mint under one decision at a time');
  assert.ok(realm.includes('String(d.c ?? "")'), 'the code is validated from the first message, not the query');
}

console.log('limits.test.mjs: all unit checks passed');
