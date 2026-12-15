#!/usr/bin/env node
/*
 * [P0#7] XSS via the other player's name — server-side rules.
 *
 * The realm WebSocket relays `?n=` verbatim today; a name carrying HTML executes
 * in every other player's browser (the log and the duel result render the name
 * with innerHTML). This test pins the sanitizer that the DO uses at ingest and
 * the hook that the /p/<code> PUT applies to the saved payload.
 *
 * It reads worker.js and evaluates exactly the shipped bytes: the functions are
 * extracted from the source, never copied by hand.
 *
 *   node worker-nombres.test.mjs
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const SRC = new URL("./worker.js", import.meta.url);
const source = readFileSync(SRC, "utf8");

const M = source.match(
  /const NOMBRE_VALIDO_RE[\s\S]*?function sanearNombre[\s\S]*?\n\}/
);
assert(M, "sanearNombre + NOMBRE_VALIDO_RE missing from worker.js");
const helpers = new Function(M[0] + "\nreturn { sanearNombre, NOMBRE_VALIDO_RE };")();
const { sanearNombre } = helpers;

const NOMBRE_MAX = 18;
const noHTML = (s) => {
  assert.match(s, /^[a-zA-Z0-9 áéíóúñÁÉÍÓÚÑ ]*$/, `chars outside the set in ${JSON.stringify(s)}`);
  assert(s.length <= NOMBRE_MAX, `longer than ${NOMBRE_MAX}: ${JSON.stringify(s)}`);
};

const attack = "<script>alert(1)</script>";
const payload = '<img src=x onerror="alert(1)">';

test("a hostile name arrives as harmless literal text", () => {
  const sane = sanearNombre(attack, NOMBRE_MAX);
  assert(!/[<>&"'.=()/]/.test(sane), `markup survived: ${JSON.stringify(sane)}`);
  noHTML(sane);
});

test("event-handler payloads lose their quotes and angle brackets", () => {
  const sane = sanearNombre(payload + " JOSÉ", NOMBRE_MAX);
  assert(!/[<>&"']/.test(sane), `markup survived: ${JSON.stringify(sane)}`);
  noHTML(sane);
});

test("legit names with accents, ñ and spaces are untouched", () => {
  assert.equal(sanearNombre("José Ñoño", NOMBRE_MAX), "José Ñoño");
  assert.equal(sanearNombre("ÁNGEL Muñiz", NOMBRE_MAX), "ÁNGEL Muñiz");
});

test("runs of whitespace collapse and the name is trimmed", () => {
  assert.equal(sanearNombre("   Ana   María   ", NOMBRE_MAX), "Ana   María".replace(/\s+/g, " "));
  assert.equal(sanearNombre("  Ana  María  ", NOMBRE_MAX), "Ana María");
});

test("the name never exceeds 18 characters", () => {
  const long = sanearNombre("a".repeat(40), NOMBRE_MAX);
  assert.equal(long.length, NOMBRE_MAX);
});

test("an empty or non-string name yields empty (the caller falls back)", () => {
  assert.equal(sanearNombre("", NOMBRE_MAX), "");
  assert.equal(sanearNombre("   <>   ", NOMBRE_MAX), "");
  assert.equal(sanearNombre(undefined, NOMBRE_MAX), "");
});

test("worker.js sanitizes the realm WebSocket ingest", () => {
  assert(source.includes('sanearNombre(q("n"), NOMBRE_MAX)'),
    "the DO must pass ?n through sanearNombre");
});

test("worker.js sanitizes the saved name on the /p/<code> PUT", () => {
  assert(source.includes("sanearNombreEnSave"), "PUT hook missing");
  const hook = source.match(/function sanearNombreEnSave[\s\S]*?\n\}/);
  assert(hook, "sanearNombreEnSave body missing");
  assert(hook[0].includes('ns !== "p"'), "the hook only touches the partidas side");
  assert(hook[0].includes("sanearNombre"), "the hook must reuse sanearNombre");
});
