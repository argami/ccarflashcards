#!/usr/bin/env node
/**
 * [P0#18] Presence identity: proof of possession before voice.
 *
 * Boots a local `wrangler dev` with a short KEEP_MS so the claim rules can be
 * exercised in real time, then drives plain WebSocket clients (Node's built-in)
 * against /reino/0 the same way the game does: connect, say `hola` with the
 * token, and only then speak.
 *
 *   cd sync && node test/presence.test.mjs            # defaults below
 *   node test/presence.test.mjs --port 9177 --keep-ms 2500
 *
 * Requires Node >= 22 (built-in WebSocket). No credentials, no network beyond
 * the first `npx wrangler@latest` download (cached afterwards).
 */
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const flag = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
const PORT = Number(flag('--port', 9177));
const KEEP = Number(flag('--keep-ms', 2500));
const WRANGLER = String(flag('--wrangler', 'wrangler@latest'));

/* Codes match CODE_RE (Crockford base32, 10 chars, no I L O U). */
const VICTIM = 'AB12CD34EF';   // the save whose avatar must not be stealable
const FRIEND = 'W5X6Y7Z8PQ';   // an unrelated player who watches the room
const ODDROOM = 'Z9Z9Z9Z9Z9';  // its own room, for the no-hola cutoff test

/* ---------------------------------------------------------------- client -- */

class Client {
  constructor() {
    this.n = `p${Client.n = (Client.n || 0) + 1}`;
    this.msgs = [];
    this.closed = null;
    this.id = null;            // presence id, learned from 'yo'
    this.open = false;
  }
  url(code) {
    return `ws://127.0.0.1:${PORT}/reino/0?z=0&n=${this.n}&p=knight&a=medio&px=${10 + Number(Client.n) % 90}&pz=20&r=0&hp=100&lvl=1`;
  }
  /** Connect (+ optional automatic `hola`). Resolves on `yo` or on close. */
  join(code, tok = null, autoHola = true) {
    return new Promise((res) => {
      this.msgs = []; this.closed = null; this.id = null; this.open = false;
      const ws = new WebSocket(this.url(code));
      this.ws = ws;
      const done = (out) => { this._res = null; res(out); };
      this._res = done;
      const deadline = setTimeout(() => done({ ok: false, code: -1, reason: 'timeout', msgs: this.msgs }), 8000);
      const finish = (out) => { clearTimeout(deadline); done(out); };
      ws.addEventListener('open', () => {
        this.open = true;
        const pend = this.pend || [];
        this.pend = [];
        for (const s of pend) { try { ws.send(s); } catch (e) {} }
        if (autoHola) this.holar(code, tok);
      });
      ws.addEventListener('message', (ev) => {
        let d; try { d = JSON.parse(ev.data); } catch (e) { return; }
        this.msgs.push(d);
        if (d.t === 'yo') { this.id = d.id; finish({ ok: true, yo: d, tok: d.tok || null }); }
      });
      ws.addEventListener('close', (ev) => {
        this.open = false;
        this.closed = { code: ev.code, reason: ev.reason || '' };
        this.open = false;
        finish({ ok: false, code: ev.code, reason: ev.reason || '' });
      });
      ws.addEventListener('error', () => { /* the close event follows */ });
    });
  }
  holar(code, tok = '') {
    try { this.ws.send(JSON.stringify({ t: 'hola', c: code, tok: tok || '' })); } catch (e) {}
  }
  /** Messages sent before the handshake completes wait in a queue. */
  sendMsg(o) {
    const s = JSON.stringify(o);
    if (this.ws.readyState !== 1) { (this.pend = this.pend || []).push(s); return; }
    try { this.ws.send(s); } catch (e) {}
  }
  close() { try { this.ws.close(); } catch (e) {} }
  /** Resolve when a message matching pred arrives (or scan the backlog). */
  seen(pred, ms = 3000) {
    const hit = this.msgs.find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise((res) => {
      const t0 = Date.now();
      const timer = setInterval(() => {
        const m = this.msgs.find(pred);
        if (m) { clearInterval(timer); res(m); }
        else if (Date.now() - t0 > ms) { clearInterval(timer); res(null); }
      }, 30);
    });
  }
  count(pred) { return this.msgs.filter(pred).length; }
}

/* ------------------------------------------------------------------ boot -- */

/* Hermetic: DO storage must not leak between runs (a claim left behind by a
 * previous run would race this run's KEEP window). */
const stateDir = `${tmpdir()}/presence-${Date.now()}`;
mkdirSync(stateDir, { recursive: true });

const child = spawn('npx', [
  'wrangler@' + WRANGLER.replace(/^wrangler@/, '').replace(/^latest$/, 'latest'),
  'dev', '--port', String(PORT), '--ip', '127.0.0.1',
  '--persist-to', stateDir, '--var', `KEEP_MS:${KEEP}`,
], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, CI: '1' } });

let ready = null;
const bootOut = [];
child.stdout.on('data', (d) => { bootOut.push(String(d)); if (ready && /Ready on/.test(String(d))) ready(); });
child.stderr.on('data', (d) => { bootOut.push(String(d)); if (ready && /Ready on/.test(String(d))) ready(); });
const wasReady = new Promise((res) => { ready = res; });
/* `npx` resolves the package the first time; give it room. */
const bootTimer = setTimeout(() => {
  console.error('wrangler dev did not report ready in 150 s.\n' + bootOut.join(''));
  child.kill('SIGTERM');
  process.exit(1);
}, 150000);

try {
  await wasReady;
  clearTimeout(bootTimer);
  await sleep(300); // first request warms the worker after the "Ready" line

  /* ---------------------------------------------------------------- tests -- */

  let pass = 0;
  const eq = (a, b, what) => {
    if (a !== b) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
  };
  const ok = (v, what) => { if (!v) throw new Error(what); };

  /* Friend watches the room the whole time. */
  const C = new Client();
  const c1 = await C.join(FRIEND, '');
  ok(c1.ok, 'observer (friend) proves on a fresh code');
  eq(typeof c1.tok, 'string', 'observer got a minted token');
  ok(/^[0-9a-f]{32}$/.test(c1.tok), 'minted token is 32 hex chars');
  pass++;

  /* S1 — first claim mints a token and starts voice. */
  const A = new Client();
  const m1 = await A.join(VICTIM, '');
  ok(m1.ok, 'S1 victim client proves tokenless on a fresh code');
  ok(/^[0-9a-f]{32}$/.test(m1.tok || ''), 'S1 minted token is 32 hex chars');
  pass++;

  /* S2 — reload of the same client: same token proves again, nothing minted. */
  const A2 = new Client();
  const m2 = await A2.join(VICTIM, m1.tok);
  ok(m2.ok, 'S2 second connection with the token proves');
  eq(m2.tok, null, 'S2 valid token proves without minting a new one');
  A2.close();
  pass++;

  /* S3 — stranger with the code alone cannot steal: no id, close, no voice. */
  const B = new Client();
  const m3 = await B.join(VICTIM, '');
  eq(m3.ok, false, 'S3 tokenless second connection is refused');
  eq(m3.code, 4001, 'S3 refused with close code 4001');
  eq(B.id, null, 'S3 the impostor never learns an id');
  /* The real owner keeps the voice through the impostor's attempt. */
  let before = C.count((m) => m.t === 'pos' && m.id === A.id);
  A.sendMsg({ t: 'pos', px: 11, pz: 22, r: 0, hp: 100, lvl: 1 });
  const p3 = await C.seen((m) => m.t === 'pos' && m.id === A.id, 3000);
  ok(p3, 'S3 owner still broadcasts after the impostor was refused');
  eq(C.count((m) => m.t === 'pos' && m.id === A.id) - before, 1, 'S3 exactly the owner pos, not the impostor');
  pass++;

  /* S4 — stranger with a wrong token is refused the same way. */
  const B2 = new Client();
  const m4 = await B2.join(VICTIM, '0'.repeat(32));
  eq(m4.ok, false, 'S4 wrong token is refused');
  eq(m4.code, 4001, 'S4 refused with close code 4001');
  pass++;

  /* S5 — voice resolves inside proven identity: newest proven socket speaks. */
  await sleep(15); // born is ms-based; a gap keeps the order deterministic
  const A3 = new Client();
  const m5 = await A3.join(VICTIM, m1.tok);
  ok(m5.ok, 'S5 third socket of the same client proves with the token');
  before = C.count((m) => m.t === 'pos' && m.id === A.id);
  A.sendMsg({ t: 'pos', px: 33, pz: 44, r: 0, hp: 100, lvl: 1 });
  await sleep(600);
  eq(C.count((m) => m.t === 'pos' && m.id === A.id), before, 'S5 old socket muted by the newest proven one');
  A3.sendMsg({ t: 'pos', px: 55, pz: 66, r: 0, hp: 100, lvl: 1 });
  ok(await C.seen((m) => m.t === 'pos' && m.id === A.id && m.px === 55, 3000), 'S5 newest proven socket broadcasts');
  pass++;
  const t5 = Date.now();

  /* S6 — reload race: with every proven socket gone but the claim fresh,
     a tokenless connection cannot slip in and take the avatar. */
  A.close(); A3.close();
  const B3 = new Client();
  const m6 = await B3.join(VICTIM, '');
  eq(m6.ok, false, 'S6 tokenless connection during the claim window is refused');
  eq(m6.code, 4001, 'S6 refused with close code 4001');
  pass++;

  /* S7 — the claim frees after KEEP_MS; a fresh browser without token mints,
     and the real client re-proves with its old token and recovers the voice. */
  const freeIn = t5 + KEEP + 300 - Date.now();
  if (freeIn > 0) await sleep(freeIn);
  const B4 = new Client();
  const m7a = await B4.join(VICTIM, '');
  ok(m7a.ok, 'S7 tokenless claim after the window mints a takeover token');
  const Aback = new Client();
  const m7b = await Aback.join(VICTIM, m1.tok);
  ok(m7b.ok, 'S7 the original client re-proves with its token');
  before = C.count((m) => m.t === 'pos' && m.id === Aback.id);
  B4.sendMsg({ t: 'pos', px: 77, pz: 88, r: 0, hp: 100, lvl: 1 });
  await sleep(500);
  eq(C.count((m) => m.t === 'pos' && m.id === Aback.id), before, 'S7 takeover socket muted once the owner returns');
  Aback.sendMsg({ t: 'pos', px: 99, pz: 11, r: 0, hp: 100, lvl: 1 });
  ok(await C.seen((m) => m.t === 'pos' && m.id === Aback.id && m.px === 99, 3000), 'S7 owner recovers the voice');
  pass++;

  /* S8 — a connection that never proves (old client: no `hola`) gets cut.
   * Under the composed protocol the gate is the 4003 class ([P0#17]): the
   * first user message was not a parseable hola at all. */
  const D = new Client();
  D.join(ODDROOM, null, false); // fire and forget: it will be closed by the DO
  D.sendMsg({ t: 'pos', px: 1, pz: 2, r: 0, hp: 100, lvl: 1 });
  const closedAt = Date.now();
  while (!D.closed && Date.now() - closedAt < 4000) await sleep(100);
  ok(D.closed, 'S8 a socket that skips `hola` is closed');
  eq(D.closed.code, 4003, 'S8 a first message that is not hola uses close code 4003');
  pass++;

  /* ---------------------------------------------------------------- report -- */
  console.log(`presence.test: ${pass} scenarios passed`);
} catch (e) {
  console.error('FAIL:', e.message);
  console.error('server output tail:\n' + bootOut.join('').slice(-2000));
  process.exitCode = 1;
} finally {
  clearTimeout(bootTimer);
  child.kill('SIGTERM');
  rmSync(stateDir, { recursive: true, force: true });
}
