#!/usr/bin/env node
/**
 * [P0#17+#19] Worker hardening, unit level (no wrangler, no network).
 *
 *   cd sync && node test/limits.test.mjs
 *
 * Covers the primitives the hardened worker adds:
 *   - Limitador: per-bucket/per-IP in-memory rate limiting with TTL windows.
 *   - mismaClave: STATS_KEY compared with a timing-safe equal (never ===).
 * Plus byte-level asserts on the shipped worker.js (the file the deploy
 * would serve): the key gates as built, and the RPG slice that used to live
 * here ([P0.5#4]) gone for good.
 */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../worker.js', import.meta.url));
const W = await import(new URL('../worker.js', import.meta.url).href + '?fresh=1');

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

  // [P0.5#4] the RPG slice left this worker: no p: space, no realm, no /err,
  // no RPG bindings, no rpg-* analytics events written from here.
  for (const gone of [
    'class Reino', '/reino', '"/err"', 'partidas', 'RPG_DB', 'CCARF_RPG_KV',
    'rpg-pull', 'rpg-new', 'rpg-push', 'rpg-err', 'DUELO_VENCIMIENTO', 'hola',
  ]) {
    assert.equal(src.includes(gone), false, `${gone} must not ship in the flashcards worker`);
  }
  assert.ok(src.includes('(parts[0] !== "s" && parts[0] !== "p")') === false,
    'the s:/p: dispatch fork is gone');
}

console.log('limits.test.mjs: all unit checks passed');
