#!/usr/bin/env python3
"""Build the Anki deck (.apkg) from cards/cards.json.

Every note carries BOTH languages: Spanish and English versions of the
explanation (why correct / why each distractor fails / trap tip). The answer
side has an ES | EN | ES+EN switch (JS, works in Anki desktop, AnkiMobile and
AnkiDroid). If JS is unavailable, both languages simply show stacked.

Usage:
    python make_anki.py [cards.json] [--lang es|en|both]
        --lang only changes the DEFAULT selection of the toggle (default: both)
"""
import html
import json
import os
import sys
import genanki

E = lambda s: html.escape(str(s), quote=False)

ARGS = [a for a in sys.argv[1:]]
DEFAULT_LANG = "both"
if "--lang" in ARGS:
    i = ARGS.index("--lang")
    DEFAULT_LANG = ARGS[i + 1]
    del ARGS[i:i + 2]
if DEFAULT_LANG not in ("es", "en", "both"):
    sys.exit("--lang must be es, en or both")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS = ARGS[0] if ARGS else os.path.join(ROOT, "cards", "cards.json")
OUT = os.path.join(ROOT, "build", "ccarflashcards.apkg")

# v2 model: adds the English explanation fields. New id so existing collections
# get the new note type instead of colliding with the v1 schema.
MODEL_ID = 1783542762
SCENARIOS = {1: "customer_support", 2: "research_pipeline", 3: "claude_code_cicd",
             4: "developer_productivity", 5: "data_extraction", 6: "agentic_ai_tools"}
DECK_IDS = {
    "1": 1783542801,
    "2": 1783542802,
    "3": 1783542803,
    "4": 1783542804,
    "5": 1783542805,
}
DECK_NAMES = {
    "1": "CCAR-F::D1 Agentic Architecture",
    "2": "CCAR-F::D2 Tool Design & MCP",
    "3": "CCAR-F::D3 Claude Code Config",
    "4": "CCAR-F::D4 Prompt Engineering",
    "5": "CCAR-F::D5 Context & Reliability",
}

CSS = """
.card {
  font-family: -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: 17px; line-height: 1.55; color: #1a1a1a; background: #fff;
  padding: 20px; max-width: 720px; margin: 0 auto;
}
.meta { font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: #8a8a8a; margin-bottom: 14px; }
.scenario { background: #f6f7f9; border-left: 3px solid #c8553d; padding: 12px 14px; margin-bottom: 14px; border-radius: 2px; }
.q { font-weight: 600; margin-bottom: 14px; }
.opt { display: block; margin: 7px 0; padding: 9px 12px; border: 1px solid #ddd; border-radius: 4px; }
.opt b { color: #7a2d1f; margin-right: 8px; }
hr { border: 0; border-top: 1px solid #e3e3e3; margin: 18px 0; }
.answer { background: #eef7ee; border-left: 3px solid #2e7d32; padding: 12px 14px; border-radius: 2px; margin-bottom: 14px; }
.answer b { color: #1f5c22; }
.wrong { background: #fdf1ef; border-left: 3px solid #c0392b; padding: 10px 14px; border-radius: 2px; margin-bottom: 6px; font-size: 15px; }
.wrong b { color: #96301f; }
.trap { background: #fff8e6; border-left: 3px solid #d9a300; padding: 10px 14px; border-radius: 2px; margin: 12px 0; font-size: 15px; }
.cite { font-size: 13px; color: #555; margin-top: 6px; }
.cite code { background: #f3f3f3; padding: 1px 4px; border-radius: 3px; }
.quote { font-style: italic; color: #444; display: block; margin-top: 3px; }
h4 { margin: 16px 0 8px; font-size: 13px; letter-spacing: .06em; text-transform: uppercase; color: #8a8a8a; }
.langbar { display: flex; gap: 6px; margin: 0 0 12px; }
.langbar button { font: inherit; font-size: 12px; padding: 4px 10px; border: 1px solid #ddd;
  background: #fafafa; border-radius: 4px; cursor: pointer; }
.langbar button.on { background: #c8553d; border-color: #c8553d; color: #fff; }
"""

FRONT = """
<div class="card">
  <div class="meta">{{DomainTag}} · {{Subdomain}} · {{Difficulty}}{{OriginTag}}</div>
  <div class="scenario">{{Scenario}}</div>
  <div class="q">{{Question}}</div>
  <div class="opts">{{OptionsFront}}</div>
  <div class="meta" style="margin-top:12px">{{SelectN}}{{ScenarioTag}}</div>
</div>
"""

BACK = """
<div class="card">
  <div class="meta">{{DomainTag}} · {{Subdomain}} · {{Difficulty}}{{OriginTag}}</div>
  <div class="scenario">{{Scenario}}</div>
  <div class="q">{{Question}}</div>
  <div class="opts">{{OptionsFront}}</div>
  <hr>

  <div class="langbar">
    <button class="langbtn" data-l="es">Español</button>
    <button class="langbtn" data-l="en">English</button>
    <button class="langbtn" data-l="both">ES + EN</button>
  </div>

  <div class="block" id="block-es">
    <div class="answer"><b>Respuesta correcta: {{Correct}} — {{CorrectText}}</b><br>{{WhyCorrectEs}}</div>
    <h4>Por qué fallan las otras</h4>
    {{WhyWrongEs}}
    <div class="trap"><b>Trampa ({{TrapKind}}):</b> {{TrapTipEs}}</div>
  </div>

  <div class="block" id="block-en">
    <div class="answer"><b>Correct answer: {{Correct}} — {{CorrectText}}</b><br>{{WhyCorrectEn}}</div>
    <h4>Why the others fail</h4>
    {{WhyWrongEn}}
    <div class="trap"><b>Trap ({{TrapKind}}):</b> {{TrapTipEn}}</div>
  </div>

  <h4>Fuente / Source</h4>
  {{Citations}}
</div>

<script>
(function () {
  var DEF = "{{LangDefault}}";
  function set(l) {
    var es = document.getElementById("block-es"), en = document.getElementById("block-en");
    if (!es || !en) return;
    es.style.display = (l === "en") ? "none" : "";
    en.style.display = (l === "es") ? "none" : "";
    var btns = document.querySelectorAll(".langbtn");
    for (var i = 0; i < btns.length; i++) {
      btns[i].className = "langbtn" + (btns[i].getAttribute("data-l") === l ? " on" : "");
    }
  }
  var btns = document.querySelectorAll(".langbtn");
  for (var i = 0; i < btns.length; i++) {
    btns[i].onclick = function () { set(this.getAttribute("data-l")); };
  }
  set(DEF);
})();
</script>
"""


def make_model():
    return genanki.Model(
        MODEL_ID,
        "CCAR-F Scenario v2 (bilingual)",
        fields=[
            {"name": "CardId"},
            {"name": "Scenario"},
            {"name": "Question"},
            {"name": "OptionsFront"},
            {"name": "Correct"},
            {"name": "CorrectText"},
            {"name": "WhyCorrectEs"},
            {"name": "WhyCorrectEn"},
            {"name": "WhyWrongEs"},
            {"name": "WhyWrongEn"},
            {"name": "TrapKind"},
            {"name": "TrapTipEs"},
            {"name": "TrapTipEn"},
            {"name": "Citations"},
            {"name": "Subdomain"},
            {"name": "DomainTag"},
            {"name": "Difficulty"},
            {"name": "OriginTag"},
            {"name": "LangDefault"},
            {"name": "SelectN"},
            {"name": "ScenarioTag"},
        ],
        templates=[
            {"name": "Scenario → Answer", "qfmt": FRONT, "afmt": BACK},
        ],
        css=CSS,
    )


def wrong_html(rationales):
    return "".join(
        f'<div class="wrong"><b>{k}:</b> {E(v)}</div>'
        for k, v in sorted(rationales.items())
    )


def build():
    cards = json.load(open(CARDS, encoding="utf-8"))
    model = make_model()
    decks = {d: genanki.Deck(DECK_IDS[d], DECK_NAMES[d]) for d in DECK_IDS}
    missing_en = []

    for c in cards:
        if "why_correct_en" not in c:
            missing_en.append(c["id"])
        opts_front = "".join(
            f'<div class="opt"><b>{k}</b>{E(c["options"][k])}</div>' for k in sorted(c["options"])
        )
        corr = c["correct"]
        corr_txt = " / ".join(E(c["options"][k]) for k in (corr if isinstance(corr, list) else [corr]))
        corr_tag = ", ".join(corr) if isinstance(corr, list) else corr
        is_multi = c.get("item_type") == "multi" or isinstance(corr, list)
        select_n = f'Select {c.get("select_n", 2) if is_multi else 1} of {len(c["options"])}' if is_multi else ""
        scen = SCENARIOS.get(c.get("scenario_ref"), "") if c.get("scenario_ref") else ""
        cites = "".join(
            f'<div class="cite"><code>{E(cit["source_id"])}</code> — {E(cit.get("section",""))}'
            f'<span class="quote">“{E(cit["quote"])}”</span></div>'
            for cit in c["citations"]
        )
        tags = [
            f'domain::D{c["domain"]}',
            f'sub::{c["subdomain"]}',
            f'trap::{c["trap"]["kind"]}',
            f'difficulty::{c["difficulty"]}',
            f'origin::{c["origin"]}',
        ]
        if is_multi:
            tags.append("type::multi")
        note = genanki.Note(
            model=model,
            fields=[
                c["id"],
                E(c["scenario"]),
                E(c["question"]),
                opts_front,
                corr_tag,
                corr_txt,
                E(c.get("why_correct_es", "")),
                E(c.get("why_correct_en", "")),
                wrong_html(c.get("option_rationales_es", {})),
                wrong_html(c.get("option_rationales_en", {})),
                c["trap"]["kind"],
                E(c.get("trap", {}).get("tip_es", "")),
                E(c.get("trap", {}).get("tip_en", "")),
                cites,
                c["subdomain"],
                f'D{c["domain"]}',
                c["difficulty"],
                " (real-ish)" if c["origin"] == "enriched_existing" else "",
                DEFAULT_LANG,
                select_n,
                scen,
            ],
            tags=tags,
            guid=genanki.guid_for(c["id"]),
        )
        decks[str(c["domain"])].add_note(note)

    pkg = genanki.Package(list(decks.values()))
    pkg.write_to_file(OUT)
    print(f"wrote {OUT} ({os.path.getsize(OUT)} bytes, {len(cards)} notes, default lang={DEFAULT_LANG})")
    if missing_en:
        print(f"WARNING: {len(missing_en)} cards without English fields: {missing_en[:5]}")


if __name__ == "__main__":
    build()
