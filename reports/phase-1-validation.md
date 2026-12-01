# CCAR-F · Fase 1 — Dominio 1 (Agentic Architecture & Orchestration)

**Estado:** entregado. 79 cartas bilingües (ES + EN), 0 errores de validación, build reproducible desde `cards/cards.json`.

Fecha de generación: 25 nov 2026 · Carpeta: `~/Documents/wizeline/certificate/anthropic/ccar-f/`

---

## 1. Qué se ha producido

| Artefacto | Ruta | Tamaño | Contenido |
|---|---|---:|---|
| Fuente única de verdad | `cards/cards.json` | 300 KB | 79 cartas, schema completo, ES + EN |
| Mazo Anki | `build/ccarflashcards.apkg` | 424 KB | 79 notas, 5 sub-mazos, modelo v2 de 19 campos |
| App de estudio | `build/ccarflashcards.html` | 307 KB | self-contained, sin dependencias, 79 cartas |
| Landing para GitHub Pages | `site/index.html` | 28 KB | explica navegador vs Anki, con enlaces a app y descarga del `.apkg`; conteos calculados en el build |
| Corpus congelado | `corpus/` | 400 KB | guía oficial + 30 lecciones |
| Validador | `build/validate_cards.py` | — | 8 puertas, exit code 1 si algo falla |
| Builders | `build/make_anki.py`, `build/make_app.py` | — | regeneran mazo y app desde el JSON |
| Merge | `build/merge_cards.py` | — | `cards/raw/*.json` → `cards/cards.json` |

Regenerar todo:

```bash
cd ~/Documents/wizeline/certificate/anthropic/ccar-f
.venv/bin/python build/merge_cards.py             # cards/raw/*.json -> cards/cards.json
.venv/bin/python build/validate_cards.py          # puertas de calidad (ES + EN)
.venv/bin/python build/make_anki.py               # -> build/ccarflashcards.apkg
.venv/bin/python build/make_app.py                # -> build/ccarflashcards.html
```

## 1b. Bilingüe: español + inglés

Cada explicación existe en los dos idiomas: `why_correct_es/en`, `option_rationales_es/en` (mismos 3 distractores) y `trap.tip_es/en`. El escenario, la pregunta y las opciones ya estaban en inglés (como el examen real); lo que ahora se duplica es la capa explicativa.

- **App:** selector `ES | EN | ES+EN` en la cabecera. En `ES+EN` las dos versiones salen apiladas con separadores «Español» / «English». La preferencia se guarda en `localStorage` (`ccarf_lang_v1`). La interfaz completa (pestañas, veredicto, cajas, botones de nota, progreso) también cambia de idioma.
- **Anki:** cada tarjeta lleva las dos versiones en campos separados y muestra un conmutador `Español | English | ES + EN` en el reverso. Si el visor no ejecuta JS, se ven las dos apiladas (no se pierde nada). El idioma por defecto se puede fijar al construir: `.venv/bin/python build/make_anki.py --lang en|es|both`.
- **Paridad:** 72 498 caracteres en español frente a 71 560 en inglés (ratio 0,987) — las traducciones no son resúmenes.
- Los 12 ítems enriquecidos del examen real conservan `question`, `options` y `correct` originales, en ambos idiomas.

---

## 2. Cobertura del Dominio 1

| Subdominio | Tema | Cartas | % del mazo |
|---|---|---:|---:|
| 1.1 | Agentic loops | 14 | 17.7% |
| 1.2 | Multi-agent orchestration | 10 | 12.7% |
| 1.3 | Subagent invocation & context | 12 | 15.2% |
| 1.4 | Workflow enforcement & handoff | 10 | 12.7% |
| 1.5 | Agent SDK hooks | 14 | 17.7% |
| 1.6 | Task decomposition | 9 | 11.4% |
| 1.7 | Session state & resumption | 10 | 12.7% |
| **Total** | | **79** | **100%** |

- **67 cartas nuevas** (escenario MCQ generado desde el corpus, `origin: generated`).
- **12 cartas enriquecidas** a partir de `exam_questions.json` (`origin: enriched_existing`, marcadas «real-ish» en el mazo y en la app): pregunta y respuesta originales intactas, se añaden citas, racional por distractor y tip de trampa.
- Dificultad: 43 core / 36 hard (54% / 46%).
- Longitud media enunciado + pregunta: **59 palabras**.

## 3. Distribución de respuestas correctas

| A | B | C | D |
|---:|---:|---:|---:|
| 20 | 21 | 20 | 18 |

Sin sesgo de posición: no se puede aprobar eligiendo siempre la misma letra.

## 4. Taxonomía de trampas

| `trap.kind` | Cartas | Qué entrena |
|---|---:|---|
| `context_inheritance` | 18 | asumir que un subagente hereda el contexto del padre |
| `determinism_drift` | 15 | control de flujo por texto/contenido en vez de `stop_reason` |
| `prompt_over_program` | 12 | pedir por prompt lo que exige garantía programática |
| `iteration_cap` | 11 | topes arbitrarios de iteraciones como condición de parada |
| `schema_vs_invocation` | 10 | schema válido ≠ herramienta invocada/enforcing |
| `hub_and_spoke_bypass` | 6 | comunicación lateral entre subagentes saltándose al coordinador |
| `premature_compaction` | 5 | resumir/comprimir antes de que la tarea esté cerrada |
| `tool_overload` | 2 | dar herramientas de más a un agente de rol acotado |

## 5. Puertas de validación ejecutadas

`build/validate_cards.py` sobre las 79 cartas:

| Puerta | Resultado |
|---|---|
| Schema completo (15 campos obligatorios) | ✅ 79/79 |
| IDs únicos y con formato `D<d>-<s>-<nnn\|Enn>` | ✅ 0 duplicados |
| 4 opciones A–D, sin texto repetido, `correct` dentro de las opciones | ✅ 79/79 |
| Racionales de los 3 distractores presentes y sustantivos (≥25 chars) | ✅ 79/79 |
| `trap.kind` dentro de la taxonomía de 8 | ✅ |
| **Citas verbatim** (substring exacto en el fichero citado) | ✅ **124/124 citas** |
| Campos `_en` presentes y con los mismos 3 distractores que `_es` | ✅ 79/79 |
| Los `_en` son inglés (sin acentos ni palabras funcionales españolas) | ✅ 79/79 |
| Duplicados semánticos internos (ratio > 0.82) | ✅ 0 |
| Solapamiento con `exam_questions.json` (ratio > 0.80) | ✅ 0 (las 12 enriquecidas se excluyen por diseño) |
| **Errores totales** | **0** · **Warnings: 0** |

Pruebas de la app en navegador real (Chrome headless + DOM real):

- Render inicial: 79 cartas, 4 opciones, filtros 1.1–1.7. ✅
- Respuesta correcta → verde + panel verde + trampa + citas con enlace. ✅
- Respuesta incorrecta → rojo + panel «tu respuesta» explicando por qué falla + respuesta real + por qué fallan las otras + trampa + citas. ✅
- Persistencia en `localStorage` tras recargar (3 cartas, streak, best). ✅
- Vista Progreso: precisión, score estimado sobre 1000 (720 = aprobado), cartas vistas, barras por subdominio y por trampa, reinicio. ✅
- Vista «Todas»: 79 cartas navegables.  ✅
- Filtro por subdominio (1.5 → 14 cartas). ✅
- Teclado: `1`–`4` responden, `espacio` avanza. ✅
- Mazo Anki reabierto con sqlite: 79 notas / 79 tarjetas, modelo v2 de 19 campos, 5 sub-mazos, campo `WhyCorrectEn` relleno en las 79. ✅
- Plantilla del reverso de Anki renderizada con datos reales de una nota: conmutador `Español | English | ES + EN` funcional (al pulsar English se oculta el bloque español y viceversa). ✅
- App en modo `ES+EN`: bloque español, separador «English», bloque inglés con sus propias cajas de respuesta, distractores y trampa. ✅
- App en modo `EN`: toda la interfaz y todo el contenido en inglés, sin restos de español (se corrigió una cadena del pie que se había quedado fija en español). ✅
- Contraste ES/EN contra la versión previa: 0 cambios en escenario, pregunta, opciones, respuesta correcta, citas ni campos `_es`. ✅

## 6. Cómo usarlo

**Anki:** doble clic en `build/ccarflashcards.apkg` → importa en `CCAR-F::D1 Agentic Architecture` (sub-mazos por dominio). Etiquetas: `domain::D1`, `sub::1.5`, `trap::determinism_drift`, `difficulty::hard`, `origin::generated`. Cada nota muestra escenario → pregunta → opciones, y al revelar: respuesta real, por qué falla cada distractor, la trampa y las citas.

**App:** abre `build/ccarflashcards.html` en cualquier navegador (funciona offline, sin servidor). El progreso vive en `localStorage` del navegador; no se sincroniza entre dispositivos. Modos: Estudiar (cola por repaso espaciado Leitner 0-1-3-7-16 días), Progreso, Todas.

## 7. Siguiente fase (pendiente de tu revisión)

Si D1 te cuadra, escalo el mismo pipeline a D2–D5 con la misma densidad (~10-14 cartas por subdominio):

| Fase | Dominio | Subdominios | Cartas estimadas |
|---|---|---:|---:|
| 2 | D2 Tool Design & MCP | 5 | ~55 |
| 3 | D3 Claude Code Config | 6 | ~65 |
| 4 | D4 Prompt Engineering | 6 | ~65 |
| 5 | D5 Context & Reliability | 6 | ~65 |
| — | **Total CCAR-F** | 30 | **~330** |

Después: `cards-full.json`, mazo completo, app completa y un mock cronometrado de 60 preguntas / 120 min con las preguntas nuevas.
