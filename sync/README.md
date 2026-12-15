# ccarf-sync

Optional progress sync for the flashcards app: a Cloudflare Worker + a D1 (SQLite) store that lets you carry
progress, stars, the current deck and settings between browsers with a 10-character code — no account,
no email, no password.

The live service is `https://ccarf-sync.ccarflashcards.workers.dev`. `ccarflashcards.html` already points
at it (`SYNC_BASE` in the inline script; a `ccarf_sync_base` localStorage value overrides it for testing).

## Contract

```
GET  /s/<CODE>                  -> 200 {rev, ts, payload} | 404 {"error":"empty"}
PUT  /s/<CODE>  {rev, payload}  -> 200 {rev: rev+1, ts}   | 409 {"error":"conflict", rev}
OPTIONS                         -> 204 + CORS
```

- `CODE` is 10 characters of Crockford base32 (`0-9A-HJKMNP-TV-Z`), generated client-side.
- Writes are optimistic: `PUT` carries the `rev` it read; a mismatch returns 409 and the client re-pulls,
  merges and retries. KV has no compare-and-swap, so the rev check is the lock and the merge is the safety net.
- Row `code = <CODE>` in D1 database **`ccarf-cards`** (table `mazos`), one row per code. Payload cap 256 KB
  (real payloads are ~1-2 KB).
- KV (`s:<CODE>`) is no longer written: it stays as the read-through fallback of the migration and expires on
  its own. `GET /copiar?k=…&ns=s` copies it into D1, `POST /podar` (key in the JSON body, never the query)
  migrates and then deletes what is already copied: `POST /podar  {"k":<STATS_KEY>,"ns":"s","dry":true}`.
  `GET /podar` answers 405 and a missing or wrong key 401, uniformly (no oracle), and the key is compared
  timing-safe (hashed to a fixed length, then `crypto.subtle.timingSafeEqual`). Any other `ns` is a 400: the
  destructive prune only knows the deck space.
- Rate limits (per IP, in memory per isolate — a best-effort brake, not a WAF): 60/min on `/s/<code>`, 30/min
  on the key-gated routes (`/stats`, `/copiar`, `/podar`). A limited request answers 429 with
  `retry-after: 60`. `RATE_SYNC` / `RATE_ADMIN` (per minute) override a group — tests and `wrangler dev` use
  small values.
- This Worker is **flashcards only**. The RPG's saves (`/p/<code>`), its presence room (`/reino/<zona>`) and
  its error ingest (`/err`) moved to `ccarf-rpg-sync` on 2026-12-15; here they are plain 404s.
- CORS is `*` so the app works from `file://` as well as from the Pages origin.

## How many people use sync

Every `GET` and every `PUT` drops a point in Analytics Engine (dataset `ccarf_sync`): `sha256(code)[:16]`,
the operation type (`new` / `push` / `pull`) and how many cards carry progress. The code itself is **never**
stored in the clear — only the hash, which is good for counting distinct codes and nothing else.

Private panel:

```
https://ccarf-sync.ccarflashcards.workers.dev/stats?k=<STATS_KEY>
```

(`&format=json` returns the raw data). It reports how many distinct codes exist, how many have real
progress, how many were opened on a second device, who was active in the last 1 h / 24 h / 48 h / 7 days / 30 days (one card with pills), and new codes per week.

One-time setup:

1. Enable Analytics Engine on the account: <https://dash.cloudflare.com/f175941fbba4019838a2d55db28298e6/workers/analytics-engine>
2. Create a token with **Account · Account Analytics · Read** (<https://dash.cloudflare.com/profile/api-tokens>).
3. `npx wrangler secret put CF_AE_TOKEN` and paste the token.
4. Uncomment the `[[analytics_engine_datasets]]` block in `wrangler.toml` and run `npx wrangler@latest deploy`.

Without step 1 the deploy fails with `[code: 10089]`; without step 3 the panel answers 500 with a warning.

## Storage: one D1 database

| prefix | product | database | table |
|---|---|---|---|
| `s:` | flashcards | `ccarf-cards` | `mazos` |

D1 instead of KV on purpose: **KV allows 1,000 writes a day for the whole account**, and one busy save day
used up the quota and left the decks unsaved. D1 allows **100,000 rows written a day** on the free plan, and
the database has its own 7-day *time travel* and its own pruning.

The RPG (`p:` → `ccarf-rpg`) moved to its own Worker and database on 2026-12-15 (`ccarf-rpg-sync`, repo
`ccarf-rpg`); this one no longer declares `RPG_DB`, `CCARF_RPG_KV` or the `REINO` Durable Object. Nothing of
that history was deleted: the `partidas` rows and the pre-cutover `rpg-*` Analytics Engine rows are still
there, readable from the RPG side.

D1 has no TTL: the 180-day expiry is applied with `DELETE FROM mazos WHERE ts < ?` when the `/stats` panel is
opened (`GET /stats` reports `podadas`).

## Deploy

```bash
cd sync
npx wrangler@latest deploy
```

`wrangler.toml` already carries the `CCARF_KV` namespace id. To start from a fresh namespace:

```bash
npx wrangler@latest kv namespace create CCARF_KV   # paste the returned id into wrangler.toml
```

## Notes

- The code is the only credential: lose it and the data is unreachable, by design.
- There is no delete endpoint; rows are pruned 180 days after the last write (see `podar()`).
- The Worker holds no personal data — just the JSON snapshot the client sends (per-card ok/bad counts,
  stars, deck, theme/language).
- The RPG's presence room (`/reino/<zona>`, Durable Object `Reino`) and its save space live in
  `ccarf-rpg-sync` since 2026-12-15; its documentation moved with them.

## Tests

```bash
cd sync
node worker.test.mjs              # storage-error classification, hermetic D1 stubs
node test/limits.test.mjs         # limiters, timing-safe key compare, byte-level invariants
node test/worker-e2e.test.mjs     # real `wrangler dev`: s: round trip, 404s, /podar, /stats, 429
```

