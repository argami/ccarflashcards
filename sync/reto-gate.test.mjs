/**
 * Challenge-gate tests for the Reino Durable Object (P0#3).
 *
 * A duel must be consensual: every `reto` is recorded server-side (host,
 * guest, expiry) and an `acepta` only starts a duel over a LIVE record of
 * exactly that pair, consumed by the duel it starts. A bare `acepta` —
 * expired, reused, addressed to the wrong seat, or never preceded by a reto —
 * starts nothing and the sender is told (`retoMal`). Run:
 *
 *   node --test sync/reto-gate.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { Reino } from "./worker.js";

const HOST = "h0stid1", GUEST = "gue5t223", EVIL = "3v1l1234";

/** A socket whose attachment is fixed and whose outbound messages are recorded. */
function wsStub(attachment) {
  return {
    attachment,
    sent: [],
    deserializeAttachment() { return { ...this.attachment, ...{} }; },
    send(data) { this.sent.push(JSON.parse(data)); },
  };
}

/** Minimal DurableObjectState: sockets list only (the reto registry is in memory). */
function stateStub(...sockets) {
  return {
    sockets,
    getWebSockets() { return sockets; },
    storage: {
      put: async () => {}, get: async () => undefined, delete: async () => {},
      list: async () => [],
    },
  };
}

function reinoWith(...sockets) {
  return new Reino(stateStub(...sockets), {});
}

function sent(ws, wantType) {
  return ws.sent.filter((m) => m.t === wantType);
}

const reto = (r, ws, to) => r.dueloMsg(ws, ws.deserializeAttachment(), { t: "reto", to });
const acepta = (r, ws, to) => r.dueloMsg(ws, ws.deserializeAttachment(), { t: "acepta", to });

test("a challenge is recorded with a future expiry; a bare accepts starts nothing", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const r = reinoWith(h, g);
  acepta(r, g, HOST);                                  // no reto ever thrown
  assert.equal(r.duelos().size, 0, "acepta with no reto must not start a duel");
  assert.equal(sent(g, "retoMal").length, 1, "the accepter is told the reto is gone");

  reto(r, h, GUEST);
  assert.ok(r.retos().get(HOST + "|" + GUEST), "the reto is registered host|guest");
  assert.ok(r.retos().get(HOST + "|" + GUEST).exp > Date.now(), "the record carries a future expiry");
});

test("the legit flow reto -> acepta opens exactly one duel and consumes the record", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const r = reinoWith(h, g);
  reto(r, h, GUEST);
  assert.equal(sent(g, "reto").length, 1, "the reto reaches the challenged guest");
  acepta(r, g, HOST);
  assert.equal(r.duelos().size, 1, "one reto, one duel");
  const duelo = [...r.duelos().values()][0];
  assert.equal(duelo.host, HOST, "the challenger takes the host seat");
  assert.equal(duelo.guest, GUEST, "the accepter takes the guest seat");
  assert.equal(sent(h, "duelo").length, 1);
  assert.equal(sent(g, "duelo").length, 1);
  assert.ok(!r.retos().has(HOST + "|" + GUEST), "the record is consumed by the duel it started");
});

test("the same reto cannot be accepted twice", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const r = reinoWith(h, g);
  reto(r, h, GUEST);
  acepta(r, g, HOST);
  assert.equal(r.duelos().size, 1);
  g.sent = [];
  acepta(r, g, HOST);
  assert.equal(r.duelos().size, 1, "a consumed reto cannot start a second duel");
  assert.equal(sent(g, "retoMal").length, 1, "the second accept is refused");
});

test("an expired reto cannot be accepted; age alone closes the door", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const r = reinoWith(h, g);
  reto(r, h, GUEST);
  r.retos().get(HOST + "|" + GUEST).exp = Date.now() - 1;  // force the time out
  acepta(r, g, HOST);
  assert.equal(r.duelos().size, 0, "an expired reto starts no duel");
  assert.equal(sent(g, "retoMal").length, 1, "the expired accept is refused");
  assert.ok(!r.retos().has(HOST + "|" + GUEST), "expired records are pruned on read");
});

test("an outsider cannot accept, and accepting on another pair's name burns nothing", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const e = wsStub({ id: EVIL, born: 3, nombre: "evil" });
  const r = reinoWith(h, g, e);
  reto(r, h, GUEST);
  acepta(r, e, HOST);                                   // evil accepts as guest
  assert.equal(r.duelos().size, 0, "an outsider accept starts no duel");
  assert.equal(sent(e, "retoMal").length, 1);
  assert.ok(r.retos().has(HOST + "|" + GUEST), "the outsider did not burn the legit pair's reto");
  acepta(r, g, HOST);                                   // the legit pair still goes through
  assert.equal(r.duelos().size, 1, "the legit pair keeps its challenge");
});

test("the host cannot accept its own challenge — and the refusal burns nothing", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const r = reinoWith(h, g);
  reto(r, h, GUEST);
  acepta(r, h, GUEST);                                  // host claims the guest seat
  assert.equal(r.duelos().size, 0, "the host cannot accept its own reto");
  assert.equal(sent(h, "retoMal").length, 1);
  assert.ok(r.retos().has(HOST + "|" + GUEST), "a refused accept does not burn the reto");
  acepta(r, g, HOST);                                   // the legit pair still goes through
  assert.equal(r.duelos().size, 1, "the guest accepts over the still-live record");
});

test("a reto aimed at another guest is not steerable", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const e = wsStub({ id: EVIL, born: 3, nombre: "evil" });
  const r = reinoWith(h, g, e);
  reto(r, h, EVIL);                                     // reto host -> evil only
  g.sent = [];
  acepta(r, g, HOST);                                   // the guest tries to steal it
  assert.equal(r.duelos().size, 0, "a reto aimed at another guest opens nothing");
  assert.equal(sent(g, "retoMal").length, 1);
  assert.ok(r.retos().has(HOST + "|" + EVIL), "the original reto record is untouched");
});

test("a reto to nobody leaves no grant; self-retos are ignored", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const r = reinoWith(h, g);
  reto(r, h, "zzzzzz");                                 // disconnected target
  reto(r, h, h.id);                                     // self
  assert.equal(r.retos().size, 0, "no phantom records from reto noise");
  assert.equal(sent(g, "reto").length, 0, "no relay for dead targets");
});

test("a fresh reto after a resolved duel is a new, valid challenge", () => {
  const h = wsStub({ id: HOST, born: 1, nombre: "host" });
  const g = wsStub({ id: GUEST, born: 2, nombre: "guest" });
  const r = reinoWith(h, g);
  for (let i = 0; i < 2; i++) {
    reto(r, h, GUEST);
    acepta(r, g, HOST);
  }
  assert.equal(r.duelos().size, 2, "two retos, two accepts: two duels");
});
