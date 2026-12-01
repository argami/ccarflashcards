# CCAR-F · Plan de ejecución paralela (D2–D5 + formato + mock)

Regla base: **un agente = un fichero de salida**. Ningún agente escribe en ficheros compartidos
(`cards/cards.json`, builders, template). Así el paralelismo no necesita locks ni merges manuales.

Máximo real de subagentes concurrentes: **10**.

---

## Mapa de dependencias

```
Ola 0  corpus (6 lecciones finas)  ──┐
       contrato schema v2  ─────────┼──► Ola 1 ─► Ola 2 ─► Ola 3
       validadores + app/anki  ─────┘      (9)      (9)      (9)
                                                              │
                                        Ola 4 ────────────────┘
                                        merge → validate → apkg ∥ html ∥ mock
```

Dos únicas serializaciones en todo el proyecto:
1. `merge_cards.py` → `validate_cards.py` (barato, segundos).
2. `make_anki.py` / `make_app.py` leen `cards.json` ya mergeado.

Todo lo demás corre en paralelo.

---

## Ola 0 — preparación (3 pistas simultáneas, ~6 min)

| Pista | Quién | Ficheros (propiedad exclusiva) | Qué hace |
|---|---|---|---|
| C · corpus | 1 subagente | `corpus/lessons/*.md`, `corpus/manifest.json` | Re-scrapea las 6 lecciones finas: 3.4, 3.5, 3.6, 4.1, 4.2, 4.3 (hoy 3 KB, truncadas en origen). Verifica que cada fichero crece y que el frontmatter guarda URL + sha256. |
| S · contrato | yo (autor único) | `cards/SCHEMA.md` | Fija schema v2: `item_type: "single" \| "multi"`, `select_n` (2–3, solo multi), 5 opciones A–E en multi, `scenario_ref: 1..6`, `scenario_name`. Contrato cerrado **antes** de lanzar nada. |
| V · validador | 1 subagente | `build/validate_cards.py` | Añade puertas: coherencia `item_type`/`select_n`/nº de opciones, `correct` lista en multi, `scenario_ref` en rango, y mantiene las 8 puertas actuales (citas verbatim, unicidad, cobertura, overlap con las 50). |
| A · app+anki | 1 subagente | `build/app_template.html`, `build/make_anki.py` | Render multi-respuesta (varias correctas, feedback parcial), filtro por escenario, y campos `SelectN`/`ScenarioRef` en el modelo Anki. |

S y V y A son paralelizables porque el contrato (S) se congela primero y los nombres de campo
son los mismos en los tres ficheros.

**Puerta de salida:** `validate_cards.py` sigue en 0 errores sobre las 79 cartas actuales
(es decir, el schema v2 es retrocompatible).

---

## Olas 1–3 — generación (27 unidades, 9 por ola, ~4 min por ola)

Cada unidad es un subagente con su propio `cards/raw/<id>.json`. Mismo prompt-contrato + corpus
congelado + autoverificación de citas antes de devolver.

| Ola | Unidades (9) | Salida | Cartas |
|---|---|---|---:|
| **1** | 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, **E-D2** | `d2_1_1..d2_1_5.json`, `d3_1_1..3.json`, `d2_existing.json` | ~63 |
| **2** | 3.4, 3.5, 3.6, 4.1, 4.2, 4.3, 4.4, 4.5, **E-D3** | `d3_1_4..6.json`, `d4_1_1..5.json`, `d3_existing.json` | ~63 |
| **3** | 4.6, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, **E-D4**, **E-D5** | `d4_1_6.json`, `d5_1_1..6.json`, `d4_existing.json`, `d5_existing.json` | ~62 |

`E-Dx` = enriquecimiento de las preguntas reales que faltan (D2: 8 · D3: 11 · D4: 11 · D5: 8 = 38).
Van en la misma ola que su dominio, sin bloquear a nadie.

Reparto de `item_type`: ~20 % de las cartas de cada subdominio salen `multi` (elige 2 de 5),
con `select_n` explícito. Es el formato que la guía oficial menciona y hoy no está cubierto.

Las unidades de las lecciones finas (3.4–3.6, 4.1–4.3) caen en olas 2 y 3 a propósito: la pista C
ya ha terminado y esas cartas pueden citar texto de lección, no solo la guía.

**Puerta por ola:** `validate_cards.py` sobre lo nuevo, en paralelo con el lanzamiento de la
siguiente ola. Un shard que falle no bloquea la ola: se encola un agente «fixer» para ese fichero
y sigue el resto.

---

## Ola 4 — ensamblaje (4 pistas, ~5 min)

| Pista | Depende de | Qué hace |
|---|---|---|
| M · merge + validate | olas 1–3 | `merge_cards.py` → `cards.json` (~332 cartas) → `validate_cards.py` completo |
| P · paquete Anki | M | `make_anki.py` → `ccar-f.apkg` (~332 notas), reapertura con sqlite para contar notas y campos |
| H · app HTML | M | `make_app.py` → `ccar-f.html`, con filtro por escenario y render multi |
| K · mock exam | M | 60 preguntas / 120 min extraídas del pool ya validado (dedupe por similitud > 0,85), cronómetro, score /1000, desglose por dominio → `build/ccar-f-mock.html` |

`P`, `H` y `K` solo leen `cards.json`: van los tres a la vez.

**QA final (paralelo con lo anterior donde se pueda):** screenshots headless de los tres modos de
idioma, de una carta `multi`, del filtro por escenario, del mock a mitad de tiempo; lectura con
sqlite del `.apkg` y render de su reverso con datos reales.

---

## Presupuesto y tiempos

| Fase | Serial | Paralelo |
|---|---|---|
| 79 cartas de D1 (hecho) | ~40 min | — |
| Ola 0 | ~6 min | 3 pistas |
| Olas 1–3 | ~12 min | 27 subagentes en 3 tandas |
| Ola 4 + QA | ~5 min | 4 pistas |
| **Total restante** | **~23 min** de reloj | vs ~3 h en serie |

Fallos esperados y ya vistos en D1: erratas en IDs, citas con paráfrasis (las rechaza el validador),
y algún agente que intenta tocar un fichero compartido (se le prohíbe en el contrato).

---

## Invariantes que ningún agente puede violar

- `cards/cards.json` se genera, nunca se edita a mano.
- Una cita es un substring exacto de 15–40 palabras de un fichero de `corpus/`; paráfrasis = carta rechazada.
- Las 12+38 preguntas reales conservan `question`, `options` y `correct` originales.
- Escenario/pregunta/opciones en inglés; explicaciones y tips en ES **y** EN.
- Un subagente escribe exactamente un fichero, bajo `cards/raw/`.
