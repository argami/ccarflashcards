# Card schema — CCAR-F flashcards (v2: D1–D5, single + multi response)

Every card is a **scenario item**, exactly like the real exam. JSON array of objects.
v2 is **backwards compatible**: the 79 D1 cards stay valid untouched — `item_type` defaults to
`single`, `scenario_ref` is optional for them.

```json
{
  "id": "D4-4.2-014",
  "domain": 4,
  "subdomain": "4.2",
  "task_statement": "4.2 — Apply few-shot prompting to shape output",
  "type": "scenario_mcq",
  "item_type": "single",                       // "single" | "multi"; omitted = "single"
  "scenario_ref": 4,                           // 1..6, see scenario families; optional on legacy cards
  "scenario_name": "developer_productivity",
  "scenario": "2-4 sentences of realistic production context (who, system, what broke or what decision is pending).",
  "question": "ONE crisp question ending in '?'.",
  "options": {"A": "...", "B": "...", "C": "...", "D": "..."},
  "correct": "B",                              // single: one letter. multi: sorted array of letters
  "select_n": 2,                               // multi only: 2 or 3, must equal correct.length
  "why_correct_es": "...", "why_correct_en": "...",
  "option_rationales_es": {"A": "...", "C": "...", "D": "..."},
  "option_rationales_en": {"A": "...", "C": "...", "D": "..."},
  "trap": {"kind": "iteration_cap", "tip_es": "...", "tip_en": "..."},
  "citations": [{"source_id": "lesson-4.2", "section": "…", "quote": "EXACT substring, 15-40 words"}],
  "difficulty": "core",
  "origin": "generated"
}
```

## Multi-response items

```json
{
  "item_type": "multi",
  "select_n": 2,
  "options": {"A": "...", "B": "...", "C": "...", "D": "...", "E": "..."},
  "correct": ["A", "D"],
  "option_rationales_es": {"B": "...", "C": "...", "E": "..."}
}
```

- Exactly **5 options A–E**, exactly `select_n` correct ones, `select_n` ∈ {2, 3}.
- `correct` is an **array of distinct letters in A–E**, length == `select_n` (order irrelevant; store sorted).
- `option_rationales_*` covers **every non-correct option**, in both languages, same keys.
- The question must state how many to select, e.g. "Which two should you change? (Select 2)".
- Distractors must be plausible *on their own*: an option that is true-ish but not asked for is fine only if
  the rationale explains why it is out of scope.
- Mix: about **20 %** of the items in each subdomain are `multi`; never two `multi` in a row within a shard.

## Scenario families (`scenario_ref`)

The exam draws its items from six scenario families. Tag every new card with one.

| ref | `scenario_name` | family |
|---:|---|---|
| 1 | `customer_support` | customer support / ticketing agent |
| 2 | `research_pipeline` | research & summarisation pipeline |
| 3 | `claude_code_cicd` | Claude Code inside CI/CD and code review |
| 4 | `developer_productivity` | developer productivity tooling |
| 5 | `data_extraction` | structured data extraction from documents |
| 6 | `agentic_ai_tools` | agentic AI tools built on the SDK |

## Hard rules

- `id` unique, `D<domain>-<subdomain>-<3 digits>` (`D3-3.4-002`) or `D<domain>-<subdomain>-E<2 digits>` for
  enriched real questions (`D2-2.1-E03`).
- Single: 4 options A–D, one correct letter. Multi: 5 options A–E, `select_n` correct letters.
- Options similar in length, all plausible to a naive reader. No "all of the above", no obviously silly option.
- Vary which letter (or letter set) is correct across a batch; do not park the right answer in the same slot.
- `scenario`, `question` and options in **English** (like the real exam). Explanations in Spanish **and** their
  English mirrors, faithful translations of the same claim at the same level of detail.
- Keep API identifiers, field names, tool names and code tokens (`stop_reason`, `tool_use`, `Task`,
  `allowedTools`, `--resume`, `fork_session`…) verbatim in both languages.
- Each wrong option's rationale says **why it fails specifically**.
- `citations`: 1–2 entries. `source_id` = `exam-guide-v1.0` or `lesson-<sub>`. `quote` copied
  character-for-character, 15–40 words, and must actually support the answer. Paraphrases are rejected.
- `trap.kind` ∈ {prompt_over_program, schema_vs_invocation, iteration_cap, context_inheritance,
  tool_overload, premature_compaction, hub_and_spoke_bypass, determinism_drift}.
- Difficulty mix per subdomain: ~55 % `core`, ~45 % `hard`.
- Do not restate a card already in the deck: `validate_cards.py` flags a scenario+question similarity > 0.82.
  Read `cards/existing_d1.json` and the subdomain shards already present before writing.

## Writing one shard

```bash
# your file, nobody else's:
cards/raw/d4_1_2.json      # a JSON array of cards
.venv/bin/python build/validate_cards.py cards/raw/d4_1_2.json
```

The validator is the gate: it must print `"errors": []` before you return. Exit code 1 means at least one
error — fix your file, never the validator, and never touch `cards/cards.json`, the builders or the templates.
