#!/usr/bin/env python3
"""Validate CCAR-F card deck against schema, corpus citations and quality gates.

Schema contract: cards/SCHEMA.md (v2 — single + multi response items, scenario families).
v2 is backwards compatible: `item_type` is absent on v1 cards and defaults to "single";
`scenario_ref`/`scenario_name` are optional on legacy cards.

Usage: .venv/bin/python build/validate_cards.py [cards.json]
Exit code 0 = all gates pass, 1 = at least one error.
"""
import json
import os
import re
import sys
import difflib
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "cards", "cards.json")
CORPUS = os.path.join(ROOT, "corpus")
EXISTING = "/Users/argami/Downloads/exam_questions.json"

TRAPS = {
    "prompt_over_program", "schema_vs_invocation", "iteration_cap",
    "context_inheritance", "tool_overload", "premature_compaction",
    "hub_and_spoke_bypass", "determinism_drift",
}
REQUIRED = ["id", "domain", "subdomain", "task_statement", "type", "scenario",
            "question", "options", "correct", "why_correct_es", "why_correct_en",
            "option_rationales_es", "option_rationales_en", "trap", "citations",
            "difficulty", "origin"]

# v2: item shapes and scenario families
ITEM_TYPES = ("single", "multi")
SINGLE_KEYS = set("ABCD")
MULTI_KEYS = set("ABCDE")
SCENARIOS = {
    1: "customer_support",
    2: "research_pipeline",
    3: "claude_code_cicd",
    4: "developer_productivity",
    5: "data_extraction",
    6: "agentic_ai_tools",
}
SELECT_N = (2, 3)

# Spanish markers that must NOT appear in an English explanation
ES_ONLY = re.compile(r"[áéíóúñ¿¡]|\b(el|la|los|las|que|para|porque|herramienta|debe|"
                     r"cuando|solo|sólo|también|entonces|pero)\b", re.IGNORECASE)

_MISSING = object()


def load_corpus():
    """source_id -> full text"""
    src = {}
    src["exam-guide-v1.0"] = open(os.path.join(CORPUS, "exam-guide-v1.0.md"), encoding="utf-8").read()
    ldir = os.path.join(CORPUS, "lessons")
    for fn in os.listdir(ldir):
        if not fn.endswith(".md"):
            continue
        # 1-agentic-architecture__1-5-agent-sdk-hooks.md -> lesson-1.5
        m = re.match(r".*__(\d+-\d+)-", fn)
        if m:
            src["lesson-" + m.group(1).replace("-", ".")] = open(os.path.join(ldir, fn), encoding="utf-8").read()
    return src


def norm(s):
    return re.sub(r"[^a-z0-9 ]+", " ", s.lower()).strip()


def is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def check_item_shape(cid, c, item_type, opts, errors, letters):
    """Enforce v2 option/correct/select_n rules for one item.

    Returns the set of correct letters, or None when the shape is too broken to
    derive it (dependent rationale-key checks are then skipped so the message
    stays precise instead of cascading).
    """
    expected_keys = SINGLE_KEYS if item_type == "single" else MULTI_KEYS
    if set(opts) != expected_keys:
        if item_type == "single":
            errors.append(f"{cid}: options keys must be exactly A,B,C,D (got {sorted(opts)})")
        else:
            errors.append(f"{cid}: multi item options keys must be exactly A,B,C,D,E "
                          f"(got {len(opts)}: {sorted(opts)})")

    correct = c["correct"]
    correct_set = None

    if item_type == "single":
        if not isinstance(correct, str):
            errors.append(f"{cid}: single item 'correct' must be one letter string, "
                          f"got {type(correct).__name__} {correct!r}")
            return None
        if correct not in opts:
            errors.append(f"{cid}: correct '{correct}' not in options")
            return None
        correct_set = {correct}
        letters[correct] += 1
        return correct_set

    # multi
    if isinstance(correct, str):
        errors.append(f"{cid}: multi item 'correct' must be a list of 2-3 letters, "
                      f"got string {correct!r}")
        return None
    if not isinstance(correct, list):
        errors.append(f"{cid}: multi item 'correct' must be a list of 2-3 letters, "
                      f"got {type(correct).__name__} {correct!r}")
        return None
    if not all(isinstance(x, str) for x in correct):
        errors.append(f"{cid}: multi item 'correct' entries must all be letter strings (got {correct!r})")
        return None
    if not correct:
        errors.append(f"{cid}: multi item 'correct' is an empty list")
        return None

    ok = True
    unknown = [x for x in correct if x not in opts]
    if unknown:
        errors.append(f"{cid}: correct letters {sorted(set(unknown))} not in options {sorted(opts)}")
        ok = False
    if len(set(correct)) != len(correct):
        dups = sorted({x for x in correct if correct.count(x) > 1})
        errors.append(f"{cid}: multi item 'correct' has duplicated letters {dups} ({correct!r})")
        ok = False

    select_n = c.get("select_n", _MISSING)
    if select_n is _MISSING:
        errors.append(f"{cid}: multi item missing 'select_n' (must be 2 or 3 and equal len(correct))")
        ok = False
    elif not is_int(select_n):
        errors.append(f"{cid}: multi item 'select_n' must be an integer 2 or 3, got {select_n!r}")
        ok = False
    elif select_n not in SELECT_N:
        errors.append(f"{cid}: multi item 'select_n' must be 2 or 3, got {select_n}")
        ok = False
    elif select_n != len(correct):
        errors.append(f"{cid}: multi item 'select_n' {select_n} != len(correct) {len(correct)} ({correct!r})")
        ok = False

    if len(correct) not in SELECT_N:
        errors.append(f"{cid}: multi item must have 2-3 correct letters, got {len(correct)} ({correct!r})")
        ok = False

    if ok:
        correct_set = set(correct)
        for letter in correct:
            letters[letter] += 1
    return correct_set


def check_scenario(cid, c, item_type_declared, errors, warnings, scenarios):
    """v2 scenario family tagging: both fields or neither; ref 1..6 mapped to a fixed name."""
    has_ref = "scenario_ref" in c
    has_name = "scenario_name" in c
    if not has_ref and not has_name:
        # Legacy v1 cards stay silent; a v2 item that declares item_type is asked to tag.
        if item_type_declared is not None:
            warnings.append(f"no scenario_ref ({cid})")
        return
    if not (has_ref and has_name):
        missing = "scenario_name" if has_ref else "scenario_ref"
        errors.append(f"{cid}: {missing} is required when the other scenario field is present")
        return

    ref, name = c["scenario_ref"], c["scenario_name"]
    if not is_int(ref):
        errors.append(f"{cid}: scenario_ref must be an integer 1..6, got {ref!r}")
        return
    if ref not in SCENARIOS:
        errors.append(f"{cid}: scenario_ref must be 1..6, got {ref}")
        return
    scenarios[str(ref)] += 1
    if name != SCENARIOS[ref]:
        errors.append(f"{cid}: scenario_name '{name}' != '{SCENARIOS[ref]}' for scenario_ref {ref}")


def main():
    cards = json.load(open(CARDS, encoding="utf-8"))
    corpus = load_corpus()
    errors, warnings = [], []

    ids = Counter()
    sub_cov = Counter()
    sub_multi = Counter()
    letters = Counter()
    trap_use = Counter()
    item_types = Counter()
    scenarios = Counter()

    for c in cards:
        cid = c.get("id", "<no-id>")
        missing = [f for f in REQUIRED if f not in c]
        if missing:
            errors.append(f"{cid}: missing fields {missing}")
            continue

        ids[cid] += 1
        if not re.fullmatch(r"D\d-\d\.\d-(\d{3}|E\d{2})", cid):
            errors.append(f"{cid}: id format must be D<domain>-<sub>-<3digits>")

        # --- v2 item type + options/correct/select_n -------------------------
        declared = c.get("item_type", _MISSING)
        if declared is _MISSING:
            item_type = "single"          # backwards compatible default
            declared = None
        elif declared in ITEM_TYPES:
            item_type = declared
        else:
            errors.append(f"{cid}: item_type must be 'single' or 'multi', got {declared!r}")
            item_type = None

        opts = c.get("options") or {}
        correct_set = None
        if item_type is not None:
            item_types[item_type] += 1
            correct_set = check_item_shape(cid, c, item_type, opts, errors, letters)
        else:
            opts = opts if isinstance(opts, dict) else {}

        # --- rationales ------------------------------------------------------
        rat = c.get("option_rationales_es") or {}
        en_rat = c.get("option_rationales_en") or {}
        expected = None if correct_set is None else set(opts) - correct_set
        if expected is not None:
            if set(rat) != expected:
                errors.append(f"{cid}: rationales keys {sorted(rat)} != {sorted(expected)}")
            if set(en_rat) != expected:
                errors.append(f"{cid}: rationales_en keys {sorted(en_rat)} != {sorted(expected)}")
        else:
            # shape too broken to derive the expected key set: still require es/en parity
            if set(rat) != set(en_rat):
                errors.append(f"{cid}: rationales_es keys {sorted(rat)} != rationales_en keys {sorted(en_rat)}")
        for k, v in rat.items():
            if len((v or "").strip()) < 25:
                errors.append(f"{cid}: rationale {k} too short (<25 chars)")

        if len((c.get("why_correct_es") or "").strip()) < 25:
            errors.append(f"{cid}: why_correct_es too short")

        # bilingual mirror: English explanation must exist and be English
        if len((c.get("why_correct_en") or "").strip()) < 60:
            errors.append(f"{cid}: why_correct_en missing or too short")
        for k, v in en_rat.items():
            if len((v or "").strip()) < 25:
                errors.append(f"{cid}: rationale_en {k} too short (<25 chars)")
        for field, val in ([("why_correct_en", c.get("why_correct_en"))] +
                           [(f"rationale_en {k}", v) for k, v in en_rat.items()] +
                           [("trap.tip_en", (c.get("trap") or {}).get("tip_en"))]):
            v = (val or "").strip()
            if not v:
                errors.append(f"{cid}: {field} is empty")
            elif ES_ONLY.search(v):
                errors.append(f"{cid}: {field} looks Spanish, not English: {v[:60]!r}")

        trap = c.get("trap") or {}
        if len((trap.get("tip_es") or "").strip()) < 25:
            errors.append(f"{cid}: trap.tip_es too short")
        if len((trap.get("tip_en") or "").strip()) < 25:
            errors.append(f"{cid}: trap.tip_en too short")
        if trap.get("kind") not in TRAPS:
            errors.append(f"{cid}: trap.kind '{trap.get('kind')}' not in taxonomy")
        else:
            trap_use[trap["kind"]] += 1

        if c["difficulty"] not in ("core", "hard"):
            errors.append(f"{cid}: difficulty must be core|hard")

        # duplicate option text
        if len(set(v.strip().lower() for v in opts.values())) != len(opts):
            errors.append(f"{cid}: duplicate option text")

        # scenario family (v2, optional for legacy)
        check_scenario(cid, c, declared, errors, warnings, scenarios)

        # citations
        if not c["citations"]:
            errors.append(f"{cid}: no citations")

        for cit in c["citations"]:
            sid = cit.get("source_id")
            q = (cit.get("quote") or "").strip()
            body = corpus.get(sid)
            if body is None:
                errors.append(f"{cid}: unknown source_id '{sid}'")
                continue
            if len(q.split()) < 8:
                errors.append(f"{cid}: citation quote too short ({len(q.split())} words)")
            clean = re.sub(r"\s+", " ", body)
            if re.sub(r"\s+", " ", q) not in clean:
                errors.append(f"{cid}: citation quote NOT verbatim in {sid}: {q[:90]}...")

        sub_cov[c["subdomain"]] += 1
        if item_type == "multi":
            sub_multi[c["subdomain"]] += 1

    for cid, n in ids.items():
        if n > 1:
            errors.append(f"duplicate id: {cid} x{n}")

    # near-duplicate detection across deck
    texts = [(c["id"], norm(c.get("scenario", "") + " " + c.get("question", ""))) for c in cards]
    dups = 0
    for i in range(len(texts)):
        for j in range(i + 1, len(texts)):
            r = difflib.SequenceMatcher(None, texts[i][1], texts[j][1]).ratio()
            if r > 0.82:
                dups += 1
                warnings.append(f"near-duplicate ({r:.2f}): {texts[i][0]} ~ {texts[j][0]}")
                if dups > 12:
                    break
        if dups > 12:
            break

    # overlap against the real-ish exam set
    if os.path.exists(EXISTING):
        ex = [norm(x["question"]) for x in json.load(open(EXISTING, encoding="utf-8"))]
        enriched = {c["id"] for c in cards if c.get("origin") == "enriched_existing"}
        for cid, t in texts:
            if cid in enriched:
                continue
            best = 0.0
            for e in ex:
                if abs(len(e) - len(t)) > 120:
                    continue
                best = max(best, difflib.SequenceMatcher(None, e, t).ratio())
            if best > 0.80:
                warnings.append(f"{cid}: {best:.2f} similar to an existing exam question")

    es_txt = sum(len(c.get("why_correct_es", "")) + len((c.get("trap") or {}).get("tip_es", ""))
                 for c in cards)
    en_txt = sum(len(c.get("why_correct_en", "")) + len((c.get("trap") or {}).get("tip_en", ""))
                 for c in cards)
    subdomains = {
        sub: {
            "cards": n,
            "multi": sub_multi.get(sub, 0),
            "multi_ratio": round(sub_multi.get(sub, 0) / n, 2),
        }
        for sub, n in sorted(sub_cov.items())
    }
    report = {
        "cards_total": len(cards),
        "bilingual": {
            "cards_with_en": sum(1 for c in cards if c.get("why_correct_en")),
            "es_chars": es_txt,
            "en_chars": en_txt,
        },
        "item_types": {"single": item_types.get("single", 0), "multi": item_types.get("multi", 0)},
        "scenarios": dict(sorted(scenarios.items(), key=lambda kv: int(kv[0]))),
        "subdomains": subdomains,
        "answer_letter_distribution": dict(sorted(letters.items())),
        "trap_kinds": dict(sorted(trap_use.items())),
        "errors": errors,
        "warnings": warnings,
    }

    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
