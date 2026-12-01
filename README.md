# CCAR-F Flashcards

Mazo de estudio para la certificación Claude Certified Architect – Foundations:
347 cartas bilingües (ES/EN), 31 fuentes, 652 citas verbatim.

- App: <https://argami.github.io/ccarflashcards/ccarflashcards.html>
- Landing: <https://argami.github.io/ccarflashcards/>
- Mazo Anki: `ccarflashcards.apkg` desde la landing

## Reparto de ramas

| Rama | Contenido | Publicada |
|---|---|---|
| `main` | este árbol: cartas, corpus, build y el Worker de sync | no |
| `gh-pages` | la web generada (`index.html`, app, `.apkg`, `og.png`) | sí, Pages `/` |

**La web no se edita a mano.** Se genera en `site/` (ignorado por git) y GitHub
Actions la publica en `gh-pages` en cada push a `main`.

## Estructura

```
cards/      cards.json: las 347 cartas, con citas y respuestas
corpus/     las 31 fuentes scrapeadas, en texto
build/      plantillas y scripts (app, landing, Anki, OG)
sync/       Cloudflare Worker de sincronización (no está publicado)
reports/    notas de diseño y validación
.github/    workflow que construye y publica
```

## Construir en local

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python build/make_app.py      # build/ccarflashcards.html
.venv/bin/python build/make_anki.py     # build/ccarflashcards.apkg
.venv/bin/python build/make_site.py     # site/  → listo para publicar
.venv/bin/python build/make_og.py       # build/og.png (necesita Chrome local)
```

## Publicar

```bash
git add -A && git commit -m "..." && git push origin main
```

El workflow construye, verifica y empuja `site/` a `gh-pages`. No hay que
tocar la rama `gh-pages` a mano.

## Worker de sync

`sync/worker.js` sirve `GET/PUT /s/<code>` (flashcards) y `/p/<code>` (RPG),
sobre KV y dos bases D1. Se despliega a mano, no desde Actions:

```bash
cd sync
node --check worker.js
npx wrangler@latest deploy
```

Secretos, nunca en `wrangler.toml`:

```bash
npx wrangler@latest secret put STATS_KEY      # clave del panel /stats
npx wrangler@latest secret put CF_AE_TOKEN    # token de lectura de Analytics Engine
```

Panel privado: `/stats?k=<STATS_KEY>`.
