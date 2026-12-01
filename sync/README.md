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
  its own. `GET /copiar?k=…&ns=s` copies it into D1, `GET /podar?k=…&ns=s&dry=1` shows what would be deleted.
- CORS is `*` so the app works from `file://` as well as from the Pages origin.

## Cuánta gente usa el sync

Cada `GET` y cada `PUT` deja un punto en Analytics Engine (dataset `ccarf_sync`): `sha256(código)[:16]`,
el tipo de operación (`new` / `push` / `pull`) y cuántas cartas llevan progreso. El código **nunca** se
guarda en claro — solo el hash, que sirve para contar códigos distintos y nada más.

Panel privado:

```
https://ccarf-sync.ccarflashcards.workers.dev/stats?k=<STATS_KEY>
```

(`&format=json` devuelve los datos crudos). Dice cuántos códigos distintos existen, cuántos tienen progreso
real, cuántos se han abierto en un segundo dispositivo, activos a 7/30 días y códigos nuevos por semana.

Puesta en marcha, una sola vez:

1. Habilitar Analytics Engine en la cuenta: <https://dash.cloudflare.com/f175941fbba4019838a2d55db28298e6/workers/analytics-engine>
2. Crear un token con permiso **Account · Account Analytics · Read** (<https://dash.cloudflare.com/profile/api-tokens>).
3. `npx wrangler secret put CF_AE_TOKEN` y pegar el token.
4. Descomentar el bloque `[[analytics_engine_datasets]]` de `wrangler.toml` y `npx wrangler@latest deploy`.

Sin el paso 1 el deploy falla con `[code: 10089]`; sin el paso 3 el panel responde 500 con el aviso.

## Almacén: dos bases D1, una por juego

| espacio | juego | base | tabla |
|---|---|---|---|
| `s:` | flashcards | `ccarf-cards` | `mazos` |
| `p:` | RPG | `ccarf-rpg` | `partidas` |

Van separadas a propósito: **KV da 1.000 escrituras al día para toda la cuenta**, y un día de RPG agotaba el
cupo y dejaba sin guardar hasta los mazos. D1 da **100.000 filas escritas al día** por plan gratuito, y cada
base tiene su propio cupo, su propio *time travel* de 7 días y su propia poda. Las cifras de escritura se
leen sin mezclarse y una limpieza del RPG no puede tocar los mazos.

D1 no tiene TTL: la caducidad de 180 días se aplica con `DELETE FROM mazos WHERE ts < ?` al abrir el panel
`/stats` (`GET /stats` informa `podadas`).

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

## Presencia del RPG (`/reino/<zona>`)

El mundo del RPG no tenía canal en vivo, así que dos códigos distintos eran dos
partidas paralelas: imposible verse. Ahora hay una sala por dominio, servida por
un Durable Object (`class Reino`) con WebSocket:

```
GET /reino/<zona>   (Upgrade: websocket)
  ?n=nombre&p=personaje&a=altura&px=&pz=&r=&hp=&lvl=
```

- El cliente manda `{"t":"pos",...}` cinco veces por segundo; el objeto lo
  reenvía a los demás de la sala.
- Al entrar, el recién llegado recibe un `join` por cada uno de los presentes;
  al salir se difunde `bye` y el avatar desaparece en todos.
- No toca KV ni Analytics Engine y **no guarda el código**: solo un id efímero
  de 8 hex por conexión y el nombre escrito. Cuando se va el último, el objeto
  se duerme (hibernación con `acceptWebSocket`).
- `GET /reino/<zona>` sin Upgrade devuelve `{en_la_zona:N}` para depurar.

Configuración en `wrangler.toml`:

```toml
[[durable_objects.bindings]]
name = "REINO"
class_name = "Reino"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["Reino"]
```

Sin `env.REINO` la ruta responde `503 {error:"sin presencia"}` y el juego sigue
funcionando en solitario.
