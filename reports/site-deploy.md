# Publicar la landing en GitHub Pages

La carpeta `site/` es el sitio completo y autónomo: no hay build en el servidor, no hay
dependencias, no hay rutas absolutas. Contiene exactamente cuatro ficheros:

| Fichero | Para qué |
|---|---|
| `index.html` | la landing (28 KB) |
| `ccarflashcards.html` | la app de estudio (307 KB, 79 cartas embebidas) |
| `ccarflashcards.apkg` | el mazo de Anki (424 KB, 79 notas) |
| `.nojekyll` | evita que GitHub Pages procese el sitio con Jekyll |

Todo lo que la landing afirma de sí misma se calcula en el build: número de cartas, citas,
subdominios, tamaño del `.apkg` y fecha. Si añades cartas, se recalcula solo.

## Regenerar antes de publicar

```bash
cd ~/Documents/wizeline/certificate/anthropic/ccar-f
.venv/bin/python build/make_app.py     # -> build/ccarflashcards.html
.venv/bin/python build/make_anki.py    # -> build/ccarflashcards.apkg
.venv/bin/python build/make_site.py    # -> site/ (landing + copias + .nojekyll)
```

`make_site.py` falla si queda algún placeholder sin sustituir o si falta alguno de los artefactos.

> **Publicado:** <https://argami.github.io/ccarflashcards/> — repo `argami/ccarflashcards`, Pages desde
> `main` / raíz. Verificado: landing 200, app 314.074 B, mazo 434.394 B (`application/octet-stream`).
> El repo solo contiene `site/`; el proyecto (cards, corpus, build) no se publica.

## Opción A — repo dedicado, Pages en la raíz

```bash
cd ~/Documents/wizeline/certificate/anthropic/ccar-f/site
git init -b main
git add -A
git commit -m "CCAR-F flashcards: landing, HTML study app, Anki deck"
gh repo create ccar-f-flashcards --public --source=. --remote=origin --push
gh api -X POST repos/{owner}/ccar-f-flashcards/pages -f 'source[branch]=main' -f 'source[path]=/'
```

Queda en `https://<usuario>.github.io/ccar-f-flashcards/`.
Los enlaces relativos (`./ccarflashcards.html`, `./ccarflashcards.apkg`) resuelven bien en esa ruta.

## Opción B — Pages desde una carpeta del repo del proyecto

Si prefieres publicar desde el repo donde ya vives (con `cards/`, `corpus/`, `build/`, `site/`),
haz commit de todo y elige `Settings → Pages → Deploy from a branch → main → /site`.
La carpeta `site/` ya está lista para ser la raíz del sitio.

Para publicar solo la landing sin el resto del proyecto, añade un `.gitignore` en la raíz:

```
cards/raw/
corpus/
.venv/
~$*
```

## Comprobar en local antes de subir

```bash
cd site && python3 -m http.server 8899 --bind 127.0.0.1
# http://127.0.0.1:8899/            landing
# http://127.0.0.1:8899/ccarflashcards.html app
# http://127.0.0.1:8899/ccarflashcards.apkg debe responder 200 y ~424 KB
```

Abrir la landing con doble clic también funciona (`file://`), pero GitHub Pages sirve con
`http://`, y el `.apkg` se descarga mejor así.

## Cosas que conviene saber

- El `.apkg` pesa 424 KB y no tiene límite de descargas: GitHub Pages sirve ficheros de hasta
  100 MB sin problema.
- GitHub Pages tarda uno o dos minutos en publicar el primer despliegue.
- El progreso del HTML se guarda en el navegador de cada visitante (`localStorage`), no en el
  servidor. No hay backend, ni cookies, ni analítica.
- La app de estudio también arranca **en inglés** (`let lang = localStorage.getItem("ccarf_lang_v1") || "en"`);
  lo que elija el usuario (ES / EN / ES+EN) se guarda en `localStorage` y manda sobre el defecto.
- La landing está **en inglés por defecto** (`<html lang="en">` y el HTML estático se sirve ya en
  inglés, así que se lee bien sin JavaScript y no hay parpadeo al cargar). El conmutador ES/EN
  recuerda la elección en `localStorage` (`ccarf_landing_lang`).
- Si algún día quieres cambiar el idioma por defecto: en `build/landing_template.html` cambia
  `var saved = 'en'` y el fallback `|| 'en'`, más `<html lang="en">`. El resto lo hace `make_site.py`.
