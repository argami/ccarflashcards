# CCAR-F · Parallel execution plan (D2–D5 + format + mock)

Base rule: **one agent = one output file**. No agent writes to shared files
(`cards/cards.json`, builders, template). That way parallelism needs no locks or manual merges.

Real maximum of concurrent subagents: **10**.

---

## Dependency map

```
Wave 0  corpus (6 thin lessons)  ──────┐
        schema v2 contract  ───────────┼──► Wave 1 ─► Wave 2 ─► Wave 3
        validators + app/anki  ────────┘     (9)       (9)       (9)
                                                                  │
                          Wave 4 ─────────────────────────────────┘
                          merge → validate → apkg ∥ html ∥ mock
```

Only two serializations in the whole project:
1. `merge_cards.py` → `validate_cards.py` (cheap, seconds).
2. `make_anki.py` / `make_app.py` read the already-merged `cards.json`.

Everything else runs in parallel.

---

## Wave 0 — setup (3 simultaneous tracks, ~6 min)

| Track | Who | Files (exclusive ownership) | What it does |
|---|---|---|---|
| C · corpus | 1 subagent | `corpus/lessons/*.md`, `corpus/manifest.json` | Re-scrapes the 6 thin lessons: 3.4, 3.5, 3.6, 4.1, 4.2, 4.3 (3 KB today, truncated at the source). Verifies that each file grows and that the frontmatter stores URL + sha256. |
| S · contract | me (sole author) | `cards/SCHEMA.md` | Locks schema v2: `item_type: "single" \| "multi"`, `select_n` (2–3, multi only), 5 options A–E in multi, `scenario_ref: 1..6`, `scenario_name`. Contract closed **before** launching anything. |
| V · validator | 1 subagent | `build/validate_cards.py` | Adds gates: consistency of `item_type`/`select_n`/number of options, `correct` as a list in multi, `scenario_ref` in range, and keeps the current 8 gates (verbatim citations, uniqueness, coverage, overlap with the 50). |
| A · app+anki | 1 subagent | `build/app_template.html`, `build/make_anki.py` | Multi-answer rendering (several correct, partial feedback), filter by scenario, and `SelectN`/`ScenarioRef` fields in the Anki model. |

S, V and A can run in parallel because the contract (S) is frozen first and the field names
are the same in all three files.

**Exit gate:** `validate_cards.py` still at 0 errors over the current 79 cards
(that is, schema v2 is backward compatible).

---

## Waves 1–3 — generation (27 units, 9 per wave, ~4 min per wave)

Each unit is a subagent with its own `cards/raw/<id>.json`. Same prompt-contract + frozen corpus
+ citation self-check before returning.

| Wave | Units (9) | Output | Cards |
|---|---|---|---:|
| **1** | 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, **E-D2** | `d2_1_1..d2_1_5.json`, `d3_1_1..3.json`, `d2_existing.json` | ~63 |
| **2** | 3.4, 3.5, 3.6, 4.1, 4.2, 4.3, 4.4, 4.5, **E-D3** | `d3_1_4..6.json`, `d4_1_1..5.json`, `d3_existing.json` | ~63 |
| **3** | 4.6, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, **E-D4**, **E-D5** | `d4_1_6.json`, `d5_1_1..6.json`, `d4_existing.json`, `d5_existing.json` | ~62 |

`E-Dx` = enrichment of the real questions that are missing (D2: 8 · D3: 11 · D4: 11 · D5: 8 = 38).
They go in the same wave as their domain, without blocking anyone.

`item_type` split: ~20 % of the cards in each sub-domain come out as `multi` (pick 2 of 5),
with an explicit `select_n`. It is the format the official guide mentions and today is not covered.

The thin-lesson units (3.4–3.6, 4.1–4.3) fall into waves 2 and 3 on purpose: track C
has already finished and those cards can cite lesson text, not just the guide.

**Per-wave gate:** `validate_cards.py` over the new output, in parallel with the launch of the
next wave. A shard that fails does not block the wave: a "fixer" agent is queued for that file
and the rest continues.

---

## Wave 4 — assembly (4 tracks, ~5 min)

| Track | Depends on | What it does |
|---|---|---|
| M · merge + validate | waves 1–3 | `merge_cards.py` → `cards.json` (~332 cards) → full `validate_cards.py` |
| P · Anki package | M | `make_anki.py` → `ccar-f.apkg` (~332 notes), reopened with sqlite to count notes and fields |
| H · HTML app | M | `make_app.py` → `ccar-f.html`, with filter by scenario and multi rendering |
| K · mock exam | M | 60 questions / 120 min extracted from the already-validated pool (dedupe by similarity > 0.85), timer, score /1000, breakdown per domain → `build/ccar-f-mock.html` |

`P`, `H` and `K` only read `cards.json`: the three go at once.

**Final QA (in parallel with the above where possible):** headless screenshots of the three
language modes, of a `multi` card, of the filter by scenario, of the mock halfway through; reading
the `.apkg` with sqlite and rendering its back with real data.

---

## Budget and timings

| Phase | Serial | Parallel |
|---|---|---|
| 79 D1 cards (done) | ~40 min | — |
| Wave 0 | ~6 min | 3 tracks |
| Waves 1–3 | ~12 min | 27 subagents in 3 batches |
| Wave 4 + QA | ~5 min | 4 tracks |
| **Remaining total** | **~23 min** of wall clock | vs ~3 h in series |

Expected failures, already seen in D1: typos in IDs, paraphrased citations (the validator rejects them),
and the occasional agent that tries to touch a shared file (forbidden in the contract).

---

## Invariants no agent may violate

- `cards/cards.json` is generated, never hand-edited.
- A citation is an exact 15–40 word substring of a file in `corpus/`; paraphrase = rejected card.
- The 12+38 real questions keep their original `question`, `options` and `correct`.
- Scenario/question/options in English; explanations and tips in ES **and** EN.
- A subagent writes exactly one file, under `cards/raw/`.
