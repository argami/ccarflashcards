/**
 * Duel expiry tests for the Reino Durable Object.
 *
 * A duel must never leave either client locked: if a seat vanishes (tab closed,
 * player logged out) or nobody answers within the window, the DO has to close
 * the duel and tell the remaining participants. The in-memory duel map dies on
 * hibernation, so these tests exercise the durable registry through the same
 * code the alarm uses.
 *
 * Run: node --test sync/duelo-expira.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { Reino } from "./worker.js";

const DUELO = "duelo:";
const HOST = "h0stid1", GUEST = "gue5t223";

/** A socket whose attachment is fixed and whose outbound messages are recorded. */
function wsStub(attachment) {
  return {
    attachment,
    sent: [],
    deserializeAttachment() { return { ...this.attachment, ...{} }; },
    send(data) { this.sent.push(JSON.parse(data)); },
  };
}

/** Minimal DurableObjectState: sockets + a Map-backed durable registry. */
function stateStub(...sockets) {
  const store = new Map();
  const alarms = [];
  const drop = (ws) => { sockets = sockets.filter((w) => w !== ws); };
  return {
    sockets,
    store,
    alarms,
    // the runtime removes a socket from the list once its close handler runs
    drop,
    getWebSockets() { return sockets; },
    storage: {
      put: async (k, v) => { store.set(k, structuredClone(v)); },
      get: async (k) => store.get(k),
      delete: async (k) => { store.delete(k); },
      list: async (o) => {
        const out = [];
        for (const [k, v] of store) if (k.startsWith((o && o.prefix) || "")) out.push([k, structuredClone(v)]);
        return out;
      },
    },
    async setAlarm(t) { alarms.push(t); },
  };
}

function reinoConDuelo() {
  const host = wsStub({ id: HOST, born: 1, nombre: "anfitrión" });
  const guest = wsStub({ id: GUEST, born: 2, nombre: "invitado" });
  const state = stateStub(host, guest);
  const r = new Reino(state, {});
  // consent first (P0#3 gate): the host throws the reto, the guest accepts
  // over that live record — a bare `acepta` starts nothing.
  r.dueloMsg(host, host.deserializeAttachment(), { t: "reto", to: GUEST });
  r.dueloMsg(guest, guest.deserializeAttachment(), { t: "acepta", to: HOST });
  const id = [...r.duelos().keys()][0];
  assert.ok(id, "the duel was not created");
  const duelo = r.duelos().get(id);
  return { r, state, host, guest, id, duelo };
}

const flush = () => new Promise((res) => setImmediate(res));

test("creating a duel writes the durable registry and arms an alarm", async () => {
  const { r, state, id } = reinoConDuelo();
  const row = state.store.get(DUELO + id);
  assert.ok(row, "registry row missing");
  assert.equal(row.host, HOST);
  assert.equal(row.guest, GUEST);
  await flush();
  assert.ok(state.alarms.length >= 1, "no alarm armed");
});

test("expired duel: alarm closes it as a draw and both clients get the fin", async () => {
  const { r, state, host, guest, id } = reinoConDuelo();
  // pretend the window already passed without touching the wall clock
  const row = state.store.get(DUELO + id);
  row.vence = 1;
  await r.alarm();
  assert.ok(!r.duelos().has(id), "the duel survived expiry");
  assert.ok(!state.store.has(DUELO + id), "the registry row survived expiry");
  const fin = (ws) => ws.sent.map((m) => m.fin).find(Boolean);
  assert.equal(fin(host) && fin(host).ganador, "empate");
  assert.equal(fin(guest) && fin(guest).ganador, "empate");
});

test("a client that leaves for real abandons the duel: the rival keeps the win", async () => {
  const { r, state, host, guest, id } = reinoConDuelo();
  state.drop(guest);
  r.olvidar(guest);                   // what webSocketClose/webSocketError run
  await flush();
  assert.ok(!r.duelos().has(id), "the duel survived the leaver");
  assert.ok(!state.store.has(DUELO + id), "the registry row survived the leaver");
  const finGa = host.sent.map((m) => m.fin).find(Boolean);
  assert.equal(finGa && finGa.ganador, HOST);
});

test("the normal flow is untouched: both seats answer five rounds and a winner is paid", () => {
  const { r, state, host, guest, id } = reinoConDuelo();
  // guest always answers right, host always misses
  for (let ronda = 0; ronda < 5; ronda++) {
    r.dueloMsg(guest, guest.deserializeAttachment(), { t: "resp", d: id, r: ronda, ok: 1 });
    r.dueloMsg(host, host.deserializeAttachment(), { t: "resp", d: id, r: ronda, ok: 0 });
  }
  assert.ok(!r.duelos().has(id), "the duel did not end after five rounds");
  assert.ok(!state.store.has(DUELO + id), "the registry row survived a resolved duel");
  const finIn = guest.sent.map((m) => m.fin).find(Boolean);
  const finGa = host.sent.map((m) => m.fin).find(Boolean);
  assert.equal(finIn && finIn.ganador, GUEST);
  assert.equal(finGa && finGa.ganador, finIn && finIn.ganador, "both seats saw the same winner");
  assert.equal(finIn && finIn.exp, 60);
  // sanity on the health math: the guest won five rounds in a row
  assert.ok(finIn.vida[HOST] <= 0 || finIn.vida[HOST] < finIn.vida[GUEST]);
});

test("an expired duel ignores stale client messages instead of throwing", async () => {
  const { r, state, host, id } = reinoConDuelo();
  const row = state.store.get(DUELO + id);
  row.vence = 1;
  await r.alarm();
  const yaRecibidos = host.sent.length;
  // the client was away during the alarm; its answer arrives late
  r.dueloMsg(host, host.deserializeAttachment(), { t: "resp", d: id, r: 0, ok: 1 });
  r.dueloMsg(host, host.deserializeAttachment(), { t: "abandona", d: id });
  assert.ok(!r.duelos().has(id));
  // no new ronda/fin after the closure: the duel is simply gone
  assert.equal(host.sent.length, yaRecibidos);
});

test("a player still present through another tab keeps the duel alive until the last socket goes", async () => {
  const { r, state, host, id, guestVieja, guestNueva } = (() => {
    const host = wsStub({ id: HOST, born: 1, nombre: "a" });
    const guestVieja = wsStub({ id: GUEST, born: 2, nombre: "b" });
    const guestNueva = wsStub({ id: GUEST, born: 3, nombre: "b" });
    const state = stateStub(host, guestVieja, guestNueva);
    const r = new Reino(state, {});
    r.dueloMsg(host, host.deserializeAttachment(), { t: "reto", to: GUEST });  // host challenges first
    r.dueloMsg(guestNueva, guestNueva.deserializeAttachment(), { t: "acepta", to: HOST });
    return { r, state, host, id: [...r.duelos().keys()][0], guestVieja, guestNueva };
  })();
  state.drop(guestVieja);             // the runtime retires it after the handler
  r.olvidar(guestVieja); // old tab closes: a reload, not a leave
  await flush();
  assert.ok(r.duelos().has(id), "a reload (new tab of the same id) killed the duel");
  // now the last socket of the guest really goes
  state.drop(guestNueva);
  r.olvidar(guestNueva);
  await flush();
  assert.ok(!r.duelos().has(id), "the last socket leaving did not resolve the duel");
  const finGa = host.sent.map((m) => m.fin).find(Boolean);
  assert.equal(finGa && finGa.ganador, HOST);
});
