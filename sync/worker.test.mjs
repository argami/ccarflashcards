/**
 * Storage-error classification for the sync Worker (card [P0#8+#9], worker half).
 *
 * Bug [P0#9]: a real D1 failure answered as a fake conflict (409 with a
 * fabricated `rev: 0`) makes the client hot-retry, and an uncaught D1
 * exception leaves the browser reading a bare "error code: 1101". The Worker
 * must keep conflict (409 + live rev) and storage failure (5xx + message)
 * strictly apart. Run: node sync/worker.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";

const CODE = "SAVE409AAA"; // Crockford base32, 10 chars, no I L O U
const base = { CCARF_KV: null, AE: null };

/* The worker caches its env bindings in a module global (`baseDe`), so every
 * test imports a fresh copy of the module instead of sharing state. */
let freshN = 0;
async function fresh() {
  freshN++;
  return (await import(`./worker.js?fresh=${freshN}`)).default;
}

const put = (rev = 0) =>
  new Request(`https://sync.test/s/${CODE}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ rev, payload: { cards: { q1: { ok: 1 } }, deck: { answers: { q1: 1 } } } }),
  });
const get = () => new Request(`https://sync.test/s/${CODE}`);

/** D1 binding whose every operation fails. */
function dbDown(msg = "D1 unreachable (test)") {
  return {
    prepare() {
      return {
        bind() {
          return {
            first: async () => { throw new Error(msg); },
            run: async () => { throw new Error(msg); },
          };
        },
      };
    },
  };
}

/** Insert throws; every read-back returns null (storage flaky). */
function dbInsertFlaky(msg = "INSERT failed (test)") {
  return {
    prepare() {
      return {
        bind() {
          return {
            first: async () => null,
            run: async () => { throw new Error(msg); },
          };
        },
      };
    },
  };
}

/** First read: no row; insert throws (another device won the race); read-back: the row. */
function dbInsertRace(raceRev = 7) {
  let reads = 0;
  return {
    prepare() {
      return {
        bind() {
          return {
            first: async () => (reads++ === 0 ? null : { rev: raceRev, ts: 1, payload: "{}" }),
            run: async () => { throw new Error("UNIQUE constraint failed (test)"); },
          };
        },
      };
    },
  };
}

/** In-memory D1 for one code, matching the ESQL.s statement shapes. */
function dbOk(initialRev) {
  let row = initialRev == null ? null : { rev: initialRev, ts: 1, payload: "{}" };
  return {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            first: async () =>
              sql.includes("SELECT") && row ? JSON.parse(JSON.stringify(row)) : null,
            run: async () => {
              if (sql.startsWith("INSERT")) {
                row = { rev: 1, ts: args[1], payload: args[2] };
                return { meta: { changes: 1 } };
              }
              if (sql.startsWith("UPDATE")) {
                if (row && row.rev === args[3]) {
                  row = { rev: row.rev + 1, ts: args[0], payload: args[1] };
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 0 } };
              }
              return { meta: { changes: 0 } };
            },
          };
        },
      };
    },
  };
}

/* ---- failures classified as (503 + message), never fabricated conflicts ---- */

test("PUT: D1 fails on the first read -> 503 storage with a message, JSON, no throw", async () => {
  const res = await (await fresh()).fetch(put(), { ...base, CARDS_DB: dbDown() }, {});
  assert.equal(res.status, 503);
  const j = await res.json();
  assert.equal(j.error, "storage");
  assert.ok(String(j.detail).includes("unreachable"), "the D1 cause rides along");
});

test("GET: D1 down -> 503 storage, not an uncaught exception (1101)", async () => {
  const res = await (await fresh()).fetch(get(), { ...base, CARDS_DB: dbDown() }, {});
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, "storage");
});

test("PUT: insert fails and read-back is empty -> 503 storage, NOT 409 rev:0", async () => {
  const res = await (await fresh()).fetch(put(), { ...base, CARDS_DB: dbInsertFlaky() }, {});
  assert.equal(res.status, 503);
  const j = await res.json();
  assert.equal(j.error, "storage");
  assert.ok(!("rev" in j), "no fabricated rev rides on a storage error");
});

test("PUT: insert fails and read-back itself throws -> 503, not a bare 1101", async () => {
  const db = dbDown("D1 flaky (test)"); // every read and write throws
  const res = await (await fresh()).fetch(put(), { ...base, CARDS_DB: db }, {});
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, "storage");
});

test("PUT: update write fails (D1 down at write time) -> 503, not a bare 1101", async () => {
  const db = {
    prepare() {
      return {
        bind() {
          return {
            first: async () => ({ rev: 5, ts: 1, payload: "{}" }), // pre-check sees the row
            run: async () => { throw new Error("UPDATE failed (test)"); },
          };
        },
      };
    },
  };
  const res = await (await fresh()).fetch(put(5), { ...base, CARDS_DB: db }, {});
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, "storage");
});

/* ---- conflict paths keep their exact shape (regression guards) ---- */

test("PUT: insert lost a creation race -> still 409 conflict with the live rev", async () => {
  const res = await (await fresh()).fetch(put(), { ...base, CARDS_DB: dbInsertRace(7) }, {});
  assert.equal(res.status, 409);
  const j = await res.json();
  assert.equal(j.error, "conflict");
  assert.equal(j.rev, 7);
});

test("PUT: rev mismatch against an existing row -> 409 conflict with the live rev", async () => {
  const db = {
    prepare() {
      return {
        bind() {
          return {
            first: async () => ({ rev: 5, ts: 1, payload: "{}" }),
            run: async () => { throw new Error("must not run"); },
          };
        },
      };
    },
  };
  const res = await (await fresh()).fetch(put(3), { ...base, CARDS_DB: db }, {});
  assert.equal(res.status, 409);
  const j = await res.json();
  assert.equal(j.error, "conflict");
  assert.equal(j.rev, 5);
});

/* ---- happy path untouched ---- */

test("PUT: confirmed write advances the rev by one", async () => {
  const res = await (await fresh()).fetch(put(3), { ...base, CARDS_DB: dbOk(3) }, {});
  assert.equal(res.status, 200);
  assert.equal((await res.json()).rev, 4);
});

test("PUT: new save goes through insert and comes back with rev 1", async () => {
  const res = await (await fresh()).fetch(put(0), { ...base, CARDS_DB: dbOk(null) }, {});
  assert.equal(res.status, 200);
  assert.equal((await res.json()).rev, 1);
});

test("GET: healthy D1 serves the stored row", async () => {
  const res = await (await fresh()).fetch(get(), { ...base, CARDS_DB: dbOk(5) }, {});
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.rev, 5);
  assert.deepEqual(j.payload, {});
});
