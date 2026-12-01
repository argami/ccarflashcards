# Publishing the landing page on GitHub Pages

The `site/` folder is the whole site and stands on its own: there is no build on the server, no
dependencies, no absolute paths. It contains exactly four files:

| File | Purpose |
|---|---|
| `index.html` | the landing page (28 KB) |
| `ccarflashcards.html` | the study app (307 KB, 79 embedded cards) |
| `ccarflashcards.apkg` | the Anki deck (424 KB, 79 notes) |
| `.nojekyll` | stops GitHub Pages from processing the site with Jekyll |

Everything the landing page claims about itself is computed at build time: number of cards, citations,
sub-domains, `.apkg` size and date. If you add cards, it recalculates on its own.

## Regenerate before publishing

```bash
cd ~/Documents/wizeline/certificate/anthropic/ccar-f
.venv/bin/python build/make_app.py     # -> build/ccarflashcards.html
.venv/bin/python build/make_anki.py    # -> build/ccarflashcards.apkg
.venv/bin/python build/make_site.py    # -> site/ (landing + copies + .nojekyll)
```

`make_site.py` fails if any placeholder is left unreplaced or if any of the artifacts is missing.

> **Published:** <https://argami.github.io/ccarflashcards/> — repo `argami/ccarflashcards`, Pages from
> `main` / root. Verified: landing 200, app 314,074 B, deck 434,394 B (`application/octet-stream`).
> The repo holds only `site/`; the project (cards, corpus, build) is not published.

## Option A — dedicated repo, Pages at the root

```bash
cd ~/Documents/wizeline/certificate/anthropic/ccar-f/site
git init -b main
git add -A
git commit -m "CCAR-F flashcards: landing, HTML study app, Anki deck"
gh repo create ccar-f-flashcards --public --source=. --remote=origin --push
gh api -X POST repos/{owner}/ccar-f-flashcards/pages -f 'source[branch]=main' -f 'source[path]=/'
```

It ends up at `https://<user>.github.io/ccar-f-flashcards/`.
The relative links (`./ccarflashcards.html`, `./ccarflashcards.apkg`) resolve correctly at that path.

## Option B — Pages from a folder in the project repo

If you would rather publish from the repo you already live in (with `cards/`, `corpus/`, `build/`, `site/`),
commit everything and pick `Settings → Pages → Deploy from a branch → main → /site`.
The `site/` folder is already set up to be the site root.

To publish only the landing page without the rest of the project, add a `.gitignore` at the root:

```
cards/raw/
corpus/
.venv/
~$*
```

## Check locally before pushing

```bash
cd site && python3 -m http.server 8899 --bind 127.0.0.1
# http://127.0.0.1:8899/            landing page
# http://127.0.0.1:8899/ccarflashcards.html app
# http://127.0.0.1:8899/ccarflashcards.apkg must return 200 and ~424 KB
```

Opening the landing page by double-clicking works too (`file://`), but GitHub Pages serves over
`http://`, and the `.apkg` downloads better that way.

## Things worth knowing

- The `.apkg` weighs 424 KB and has no download limit: GitHub Pages serves files up to
  100 MB without a problem.
- GitHub Pages takes one or two minutes to publish the first deployment.
- The HTML's progress is stored in each visitor's browser (`localStorage`), not on the
  server. There is no backend, no cookies, no analytics.
- The study app also starts **in English** (`let lang = localStorage.getItem("ccarf_lang_v1") || "en"`);
  whatever the user picks (ES / EN / ES+EN) is saved in `localStorage` and overrides the default.
- The landing page is **in English by default** (`<html lang="en">` and the static HTML is already served in
  English, so it reads fine without JavaScript and there is no flicker on load). The ES/EN switch
  remembers the choice in `localStorage` (`ccarf_landing_lang`).
- If some day you want to change the default language: in `build/landing_template.html` change
  `var saved = 'en'` and the `|| 'en'` fallback, plus `<html lang="en">`. `make_site.py` does the rest.
