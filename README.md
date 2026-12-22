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

## Two products, one deck

`cards/cards.json` is the **master** for both this deck and the RPG
(`argami/ccarf-rpg`). The game does not keep a copy of the questions by hand: it vendors a projection
of this file (`content/item-bank.json`, the single-response cards, text verbatim) and generates its
`const POOL` from that on every build.

So after a merge that changes questions, scenarios, options, correct answers or the Spanish
explanation, refresh the game's copy too:

```bash
cd ../ccarf-rpg
mise exec python@3.14.6 -- python tools/sync_item_bank.py --deck ../ccar-f
mise exec python@3.14.6 -- python tools/build_arena.py
mise exec python@3.14.6 -- python tools/check_item_bank.py --require-deck   # must be ok
```

`check_item_bank.py` stores the sha256 of this `cards.json`, so a stale copy of the game fails its
gate instead of shipping questions the deck no longer has. The multi-response cards stay out of the
game for now (a duel is four options, one answer); they are in the bank's `_meta.source_items` count,
so nothing silently disappears.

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
