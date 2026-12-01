#!/usr/bin/env python3
"""Construye el sitio de GitHub Pages: landing + app + mazo Anki.

Uso:  .venv/bin/python build/make_site.py
Salida: site/index.html, site/ccarflashcards.html, site/ccarflashcards.apkg, site/.nojekyll

Todo lo que aparece en la landing (conteos, barras, tamaños, fecha) se calcula
desde cards/cards.json y el .apkg real, así que nunca se queda desactualizado.
"""
import json, os, re, shutil, datetime, collections

SITE_URL = "https://argami.github.io/ccarflashcards"

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, "build")
SITE = os.path.join(ROOT, "site")

SUBDOMAIN_LABELS = {
    "1.1": "Agentic loops",
    "1.2": "Orchestration patterns",
    "1.3": "Subagent invocation & context",
    "1.4": "Workflow enforcement & handoff",
    "1.5": "Agent SDK hooks",
    "1.6": "Task decomposition",
    "1.7": "Session state & resumption",
    "2.1": "Tool schema design",
    "2.2": "Structured error responses",
    "2.3": "Tool distribution & choice",
    "2.4": "MCP server integration",
    "2.5": "Built-in tools",
    "3.1": "CLAUDE.md hierarchy",
    "3.2": "Slash commands & skills",
    "3.3": "Path-specific rules",
    "3.4": "Plan mode & execution",
    "3.5": "Iterative refinement",
    "3.6": "CI/CD integration",
    "4.1": "System prompts",
    "4.2": "Few-shot prompting",
    "4.3": "Structured output",
    "4.4": "Validation & retry loops",
    "4.5": "Batch processing",
    "4.6": "Multi-pass review",
    "5.1": "Context window management",
    "5.2": "Escalation & ambiguity",
    "5.3": "Error propagation",
    "5.4": "Codebase exploration",
    "5.5": "Human review & calibration",
    "5.6": "Information provenance",
}


ATTR = re.compile(r'<([a-zA-Z][\w-]*)\b((?:[^>"]|"[^"]*")*?\bdata-en(?:-html)?="[^"]*"(?:[^>"]|"[^"]*")*)>', re.S)


def static_english(tpl):
    """Deja el HTML servido en inglés: copia el valor de data-en(-html) dentro del elemento.

    Así la página se lee en inglés sin JavaScript, antes de que el script aplique el
    idioma guardado, y no hay parpadeo de español al cargar.
    """
    out, pos, n = [], 0, 0
    for m in ATTR.finditer(tpl):
        tag, attrs = m.group(1), m.group(2)
        close = tpl.find(f"</{tag}>", m.end())
        if close == -1:
            continue
        html_attr = re.search(r'data-en-html="([^"]*)"', attrs)
        text_attr = re.search(r'data-en="([^"]*)"', attrs)
        payload = html_attr.group(1) if html_attr else (text_attr.group(1) if text_attr else None)
        if payload is None:
            continue
        out.append(tpl[pos:m.end()])
        out.append(payload)
        pos = close
        n += 1
    out.append(tpl[pos:])
    return "".join(out), n


def human(nbytes):
    if nbytes < 1024 * 1024:
        return f"{nbytes / 1024:.0f} KB"
    return f"{nbytes / (1024 * 1024):.1f} MB"


def main():
    cards = json.load(open(os.path.join(ROOT, "cards", "cards.json"), encoding="utf-8"))
    app_src = os.path.join(BUILD, "ccarflashcards.html")
    apkg_src = os.path.join(BUILD, "ccarflashcards.apkg")
    for p in (app_src, apkg_src):
        if not os.path.exists(p):
            raise SystemExit(f"falta {p} — ejecuta make_app.py / make_anki.py antes")

    counts = collections.Counter(c["subdomain"] for c in cards)
    cites = sum(len(c["citations"]) for c in cards)

    def explanation(card, suffix):
        parts = [card.get("why_correct" + suffix, "")]
        parts += list(card.get("option_rationales" + suffix, {}).values())
        parts.append(card["trap"].get("tip" + suffix, ""))
        return sum(len(p) for p in parts)

    es_chars = sum(explanation(c, "_es") for c in cards)
    en_chars = sum(explanation(c, "_en") for c in cards)
    real = sum(1 for c in cards if c.get("origin") == "enriched_existing")
    multi = sum(1 for c in cards if c.get("item_type") == "multi")
    avg_words = round(sum(len(c["scenario"].split()) for c in cards) / len(cards))
    mx = max(counts.values())
    bars = []
    for sub in sorted(counts):
        n = counts[sub]
        pct = round(100 * n / mx, 1)
        bars.append(
            f'<div class="bar"><span class="lab"><b>{sub}</b> · {SUBDOMAIN_LABELS.get(sub, sub)}</span>'
            f'<span class="track"><span class="fill" style="width:{pct}%"></span></span>'
            f'<span class="n">{n}</span></div>'
        )

    tpl = open(os.path.join(BUILD, "landing_template.html"), encoding="utf-8").read()
    tpl, localized = static_english(tpl)   # el HTML estático se sirve en inglés
    html = (tpl.replace("{{SITE_URL}}", SITE_URL)
        .replace("{{CARDS}}", str(len(cards)))
        .replace("{{CITES}}", str(cites))
        .replace("{{SUBS}}", str(len(counts)))
        .replace("{{BARS}}", "\n      ".join(bars))
        .replace("{{APKG_SIZE}}", human(os.path.getsize(apkg_src)))
        .replace("{{DATE}}", datetime.date.today().isoformat())
        .replace("{{REAL}}", str(real))
        .replace("{{MULTI}}", str(multi))
        .replace("{{AVG_WORDS}}", str(avg_words))
        # los números largos van con coma en inglés y con espacio fino en español
        .replace("{{ES_CHARS_ES}}", f"{es_chars:,}".replace(",", "\u2009"))
        .replace("{{EN_CHARS_ES}}", f"{en_chars:,}".replace(",", "\u2009"))
        .replace("{{ES_CHARS_EN}}", f"{es_chars:,}")
        .replace("{{EN_CHARS_EN}}", f"{en_chars:,}")
    )
    leftovers = [t for t in ("{{",) if t in html]
    if leftovers:
        raise SystemExit("quedan placeholders sin sustituir en la landing")

    os.makedirs(SITE, exist_ok=True)
    open(os.path.join(SITE, "index.html"), "w", encoding="utf-8").write(html)
    shutil.copy2(app_src, os.path.join(SITE, "ccarflashcards.html"))
    og_src = os.path.join(BUILD, "og.png")
    if os.path.exists(og_src):
        shutil.copy2(og_src, os.path.join(SITE, "og.png"))
        if os.path.getmtime(og_src) < os.path.getmtime(os.path.join(ROOT, "cards", "cards.json")):
            print("aviso: build/og.png es más antiguo que cards.json — ejecuta build/make_og.py")
    else:
        print("aviso: falta build/og.png — ejecuta build/make_og.py para la previsualización")
    shutil.copy2(apkg_src, os.path.join(SITE, "ccarflashcards.apkg"))
    rd = os.path.join(BUILD, "site_readme.md")
    if os.path.exists(rd):
        shutil.copy2(rd, os.path.join(SITE, "README.md"))
    open(os.path.join(SITE, ".nojekyll"), "w").close()

    print(f"static elements localized to EN: {localized}")
    print(f"site/index.html   {os.path.getsize(os.path.join(SITE, 'index.html')):,} B "
          f"({len(cards)} cards, {cites} cites, {human(os.path.getsize(apkg_src))} apkg)")
    print(f"site/ccarflashcards.html  {os.path.getsize(os.path.join(SITE, 'ccarflashcards.html')):,} B")
    print(f"site/ccarflashcards.apkg  {os.path.getsize(os.path.join(SITE, 'ccarflashcards.apkg')):,} B")
    for sub in sorted(counts):
        print(f"  {sub} {SUBDOMAIN_LABELS.get(sub, sub):<34} {counts[sub]:>3}")


if __name__ == "__main__":
    main()
