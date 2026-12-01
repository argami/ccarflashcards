# CCAR-F · Phase 1 — Domain 1 (Agentic Architecture & Orchestration)

**Status:** delivered. 79 bilingual cards (ES + EN), 0 validation errors, reproducible build from `cards/cards.json`.

Generation date: 25 Nov 2026 · Folder: `~/Documents/wizeline/certificate/anthropic/ccar-f/`

---

## 1. What has been produced

| Artifact | Path | Size | Contents |
|---|---|---:|---|
| Single source of truth | `cards/cards.json` | 300 KB | 79 cards, full schema, ES + EN |
| Anki deck | `build/ccarflashcards.apkg` | 424 KB | 79 notes, 5 sub-decks, v2 model with 19 fields |
| Study app | `build/ccarflashcards.html` | 307 KB | self-contained, no dependencies, 79 cards |
| Landing page for GitHub Pages | `site/index.html` | 28 KB | explains browser vs Anki, with links to the app and the `.apkg` download; counts computed at build time |
| Frozen corpus | `corpus/` | 400 KB | official guide + 30 lessons |
| Validator | `build/validate_cards.py` | — | 8 gates, exit code 1 if anything fails |
| Builders | `build/make_anki.py`, `build/make_app.py` | — | regenerate deck and app from the JSON |
| Merge | `build/merge_cards.py` | — | `cards/raw/*.json` → `cards/cards.json` |

Regenerate everything:

```bash
cd ~/Documents/wizeline/certificate/anthropic/ccar-f
.venv/bin/python build/merge_cards.py             # cards/raw/*.json -> cards/cards.json
.venv/bin/python build/validate_cards.py          # quality gates (ES + EN)
.venv/bin/python build/make_anki.py               # -> build/ccarflashcards.apkg
.venv/bin/python build/make_app.py                # -> build/ccarflashcards.html
```

## 1b. Bilingual: Spanish + English

Every explanation exists in both languages: `why_correct_es/en`, `option_rationales_es/en` (the same 3 distractors) and `trap.tip_es/en`. The scenario, the question and the options were already in English (as in the real exam); what is now duplicated is the explanatory layer.

- **App:** `ES | EN | ES+EN` selector in the header. In `ES+EN` both versions come out stacked with «Español» / «English» separators. The preference is saved in `localStorage` (`ccarf_lang_v1`). The whole interface (tabs, verdict, boxes, note buttons, progress) also switches language.
- **Anki:** every card carries both versions in separate fields and shows an `Español | English | ES + EN` toggle on the back. If the viewer does not run JS, both are shown stacked (nothing is lost). The default language can be fixed at build time: `.venv/bin/python build/make_anki.py --lang en|es|both`.
- **Parity:** 72,498 characters in Spanish versus 71,560 in English (ratio 0.987) — the translations are not summaries.
- The 12 enriched items from the real exam keep their original `question`, `options` and `correct`, in both languages.

---

## 2. Domain 1 coverage

| Sub-domain | Topic | Cards | % of deck |
|---|---|---:|---:|
| 1.1 | Agentic loops | 14 | 17.7% |
| 1.2 | Multi-agent orchestration | 10 | 12.7% |
| 1.3 | Subagent invocation & context | 12 | 15.2% |
| 1.4 | Workflow enforcement & handoff | 10 | 12.7% |
| 1.5 | Agent SDK hooks | 14 | 17.7% |
| 1.6 | Task decomposition | 9 | 11.4% |
| 1.7 | Session state & resumption | 10 | 12.7% |
| **Total** | | **79** | **100%** |

- **67 new cards** (MCQ scenario generated from the corpus, `origin: generated`).
- **12 enriched cards** built from `exam_questions.json` (`origin: enriched_existing`, flagged «real-ish» in the deck and in the app): original question and answer kept intact, with citations, per-distractor rationale and trap tip added.
- Difficulty: 43 core / 36 hard (54% / 46%).
- Average stem + question length: **59 words**.

## 3. Correct-answer distribution

| A | B | C | D |
|---:|---:|---:|---:|
| 20 | 21 | 20 | 18 |

No position bias: you cannot pass by always picking the same letter.

## 4. Trap taxonomy

| `trap.kind` | Cards | What it trains |
|---|---:|---|
| `context_inheritance` | 18 | assuming a subagent inherits its parent's context |
| `determinism_drift` | 15 | controlling flow by text/content instead of `stop_reason` |
| `prompt_over_program` | 12 | asking through a prompt for what requires a programmatic guarantee |
| `iteration_cap` | 11 | arbitrary iteration caps as a stopping condition |
| `schema_vs_invocation` | 10 | valid schema ≠ tool invoked/enforced |
| `hub_and_spoke_bypass` | 6 | lateral communication between subagents that bypasses the coordinator |
| `premature_compaction` | 5 | summarizing/compacting before the task is closed |
| `tool_overload` | 2 | giving too many tools to a narrowly scoped agent |

## 5. Validation gates executed

`build/validate_cards.py` over the 79 cards:

| Gate | Result |
|---|---|
| Full schema (15 required fields) | ✅ 79/79 |
| Unique IDs in format `D<d>-<s>-<nnn\|Enn>` | ✅ 0 duplicates |
| 4 options A–D, no repeated text, `correct` inside the options | ✅ 79/79 |
| Rationales for the 3 distractors present and substantive (≥25 chars) | ✅ 79/79 |
| `trap.kind` inside the taxonomy of 8 | ✅ |
| **Verbatim citations** (exact substring in the cited file) | ✅ **124/124 citations** |
| `_en` fields present with the same 3 distractors as `_es` | ✅ 79/79 |
| `_en` fields are English (no accents or Spanish function words) | ✅ 79/79 |
| Internal semantic duplicates (ratio > 0.82) | ✅ 0 |
| Overlap with `exam_questions.json` (ratio > 0.80) | ✅ 0 (the 12 enriched ones are excluded by design) |
| **Total errors** | **0** · **Warnings: 0** |

App tests in a real browser (headless Chrome + real DOM):

- Initial render: 79 cards, 4 options, filters 1.1–1.7. ✅
- Correct answer → green + green panel + trap + citations with link. ✅
- Wrong answer → red + "your answer" panel explaining why it fails + real answer + why the others fail + trap + citations. ✅
- Persistence in `localStorage` after reloading (3 cards, streak, best). ✅
- Progress view: accuracy, estimated score out of 1000 (720 = pass), cards seen, bars per sub-domain and per trap, reset. ✅
- "All" view: 79 navigable cards.  ✅
- Filter by sub-domain (1.5 → 14 cards). ✅
- Keyboard: `1`–`4` answer, `space` advances. ✅
- Anki deck reopened with sqlite: 79 notes / 79 cards, v2 model with 19 fields, 5 sub-decks, `WhyCorrectEn` field filled in all 79. ✅
- Anki back template rendered with real data from one note: `Español | English | ES + EN` toggle working (pressing English hides the Spanish block and vice versa). ✅
- App in `ES+EN` mode: Spanish block, «English» separator, English block with its own answer boxes, distractors and trap. ✅
- App in `EN` mode: the whole interface and all the content in English, with no Spanish remnants (a footer string that had been left hard-coded in Spanish was fixed). ✅
- ES/EN contrast against the previous version: 0 changes in scenario, question, options, correct answer, citations or `_es` fields. ✅

## 6. How to use it

**Anki:** double-click `build/ccarflashcards.apkg` → it imports into `CCAR-F::D1 Agentic Architecture` (sub-decks per domain). Tags: `domain::D1`, `sub::1.5`, `trap::determinism_drift`, `difficulty::hard`, `origin::generated`. Every note shows scenario → question → options, and on reveal: real answer, why each distractor fails, the trap and the citations.

**App:** open `build/ccarflashcards.html` in any browser (works offline, no server). Progress lives in the browser's `localStorage`; it does not sync across devices. Modes: Study (queue by Leitner spaced repetition 0-1-3-7-16 days), Progress, All.

## 7. Next phase (pending your review)

If D1 looks right to you, I scale the same pipeline to D2–D5 with the same density (~10-14 cards per sub-domain):

| Phase | Domain | Sub-domains | Estimated cards |
|---|---|---:|---:|
| 2 | D2 Tool Design & MCP | 5 | ~55 |
| 3 | D3 Claude Code Config | 6 | ~65 |
| 4 | D4 Prompt Engineering | 6 | ~65 |
| 5 | D5 Context & Reliability | 6 | ~65 |
| — | **CCAR-F total** | 30 | **~330** |

Afterwards: `cards-full.json`, full deck, full app and a timed mock of 60 questions / 120 min with the new questions.
