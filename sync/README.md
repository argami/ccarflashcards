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
  migrates and then deletes what is already copied: `POST /podar  {"k":<STATS_KEY>,"ns":"p"|"s","dry":true}`.
  `GET /podar` answers 405 and a missing or wrong key 401, uniformly (no oracle), and the key is compared
  timing-safe (hashed to a fixed length, then `crypto.subtle.timingSafeEqual`).
- Rate limits (per IP, in memory per isolate — a best-effort brake, not a WAF): 60/min on `/s/<code>` and
  `/p/<code>`, 30/min on `/reino`, 30/min on the key-gated routes (`/stats`, `/copiar`, `/podar`). A limited
  request answers 429 with `retry-after: 60`. `RATE_SYNC` / `RATE_REALM` / `RATE_ADMIN` (per minute) override
  a group — tests and `wrangler dev` use small values.
- The realm's WebSocket (`/reino/<zona>`) no longer takes the save code from the query: the first message of
  every connection is `{"t":"hola","c":<code>,"tok":<token?>}` and only then the socket gets an id (sha256
  prefix) and its proof (`tok`, see the presence section below). Before `hola` a socket receives nothing,
  relays nothing and does not count as present; a first message that is not a valid `hola` (or whose code
  doesn't pass `CODE_RE`) closes 4003, and a well-formed `hola` that doesn't prove closes 4001. Client
  messages are capped at 4096 bytes (close 1009) and a sustained burst is dropped and then disconnected
  (close 4008).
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

## Storage: two D1 databases, one per game

| prefix | game | database | table |
|---|---|---|---|
| `s:` | flashcards | `ccarf-cards` | `mazos` |
| `p:` | RPG | `ccarf-rpg` | `partidas` |

They are separate on purpose: **KV allows 1,000 writes a day for the whole account**, and one busy RPG day
used up the quota and left the decks unsaved. D1 allows **100,000 rows written a day** on the free plan, and
each database has its own quota, its own 7-day *time travel* and its own pruning. Write counts are read
without mixing, and a cleanup of the RPG cannot touch the decks.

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

## RPG presence (`/reino/<zone>`)

The RPG world had no live channel, so two different codes were two parallel
games: seeing each other was impossible. There is now one room per domain,
served by a Durable Object (`class Reino`) over WebSocket:

```
GET /reino/<zona>   (Upgrade: websocket)
  ?n=nombre&p=personaje&a=altura&px=&pz=&r=&hp=&lvl=      (display only)
```

- **Every connection authenticates and proves itself with one message**
  ([P0#17]+[P0#18]): its first message is
  `{"t":"hola","c":<code>,"tok":<token?>}`. The code — never the query — is
  the identity, and `tok` is a secret the object minted the first time that
  code claimed the room; the client keeps it in localStorage (never inside
  the save) and presents it on every reconnect, reload included.
  Proof granted -> the object answers `{"t":"yo",id[,"tok"]}` (`tok` only when
  it minted) and the room starts flowing.
- Voice ("activo") belongs to the newest **proven** socket of each identity: a
  second client that only knows the code stays invisible and is closed with
  4001. An empty token may mint only while nobody proven is around and the
  claim is older than `KEEP_MS` (default 60 s) — that window is what a page
  reload (client proves from its stored token) and a fresh browser (tokenless
  claim after the identity has been quiet) are designed around. The closure
  classes are uniform: 4003 "who are you" for a first message that is not a
  parseable `hola` or a malformed code, 4001 "presence-token" for a
  well-formed `hola` that does not prove (wrong token or a kept claim), and
  4001 "presence-hola" for ten seconds without any `hola`; neither code
  reveals whether a code exists. Tests: `node test/limits.test.mjs`,
  `node test/worker-e2e.test.mjs` and `node test/presence.test.mjs`.
- The client sends `{"t":"pos",...}` five times a second; the object relays it
  to the rest of the room. On proven join, the newcomer receives one `join` per
  player present; on leave a `bye` is broadcast and the avatar disappears for
  everyone. Ghosts (never proven) receive nothing and appear to nobody.
- It touches neither KV nor Analytics Engine and **does not store the code**:
  the claim lives under the same 8-hex id (sha256 of the code) and holds the
  token plus a timestamp. When the last player leaves, the object goes to
  sleep (hibernation via `acceptWebSocket`).
- `GET /reino/<zona>` without Upgrade returns `{en_la_zona:N}` for debugging.

Configuration in `wrangler.toml`:

```toml
[[durable_objects.bindings]]
name = "REINO"
class_name = "Reino"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["Reino"]
```

Without `env.REINO` the route answers `503 {error:"sin presencia"}` and the game
keeps working solo.
