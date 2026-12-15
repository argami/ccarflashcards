# CCAR-F Flashcards

Study deck for the Claude Certified Architect – Foundations exam:
347 bilingual cards (ES/EN), 31 sources, 652 verbatim citations.

- App: <https://argami.github.io/ccarflashcards/ccarflashcards.html>
- Landing: <https://argami.github.io/ccarflashcards/>
- Anki deck: `ccarflashcards.apkg` from the landing page

## Branch layout

| Branch | Contents | Published |
|---|---|---|
| `main` | this tree: cards, corpus, build and the sync Worker | no |
| `gh-pages` | the generated site (`index.html`, app, `.apkg`, `og.png`) | yes, Pages `/` |

**The site is never edited by hand.** It is built into `site/` (git-ignored) and
GitHub Actions publishes it to `gh-pages` on every push to `main`.

## Layout

```
cards/      cards.json: the 347 cards, with citations and answers
corpus/     the 31 scraped sources, as text
build/      templates and scripts (app, landing, Anki, OG image)
sync/       Cloudflare Worker for sync (not published)
reports/    design and validation notes
.github/    workflow that builds and publishes
```

## Building locally

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python build/make_app.py      # build/ccarflashcards.html
.venv/bin/python build/make_anki.py     # build/ccarflashcards.apkg
.venv/bin/python build/make_site.py     # site/  -> ready to publish
.venv/bin/python build/make_og.py       # build/og.png (needs local Chrome)
```

## Publishing

```bash
git add -A && git commit -m "..." && git push origin main
```

The workflow builds, checks and pushes `site/` to `gh-pages`. There is no reason
to touch the `gh-pages` branch by hand.

## Sync Worker

`sync/worker.js` serves `GET/PUT /s/<code>` (flashcard decks) over KV plus the
`ccarf-cards` D1. It is deployed by hand, not from Actions. The RPG side (`/p/<code>`,
the presence room, `/err`) moved to `ccarf-rpg-sync` on 2026-12-15 and lives in
the `ccarf-rpg` repo:

```bash
cd sync
node --check worker.js
npx wrangler@latest deploy
```

Secrets, never in `wrangler.toml`:

```bash
npx wrangler@latest secret put STATS_KEY      # key for the /stats panel
npx wrangler@latest secret put CF_AE_TOKEN    # Analytics Engine read token
```

Private panel: `/stats?k=<STATS_KEY>`.
