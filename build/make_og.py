#!/usr/bin/env python3
"""Renderiza la imagen de previsualización (Open Graph) del sitio.

Uso:  .venv/bin/python build/make_og.py
Salida: build/og.png  (1200x630)  -> make_site.py lo copia a site/og.png

Los números de la tarjeta salen de cards/cards.json, así que la imagen nunca
anuncia un mazo distinto del que se publica.
"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, "build")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
W, H = 1200, 630


def main():
    cards = json.load(open(os.path.join(ROOT, "cards", "cards.json"), encoding="utf-8"))
    subs = sorted({c["subdomain"] for c in cards})
    cites = sum(len(c.get("citations") or []) for c in cards)
    multi = sum(1 for c in cards if c.get("item_type") == "multi" or isinstance(c.get("correct"), list))
    real = sum(1 for c in cards if str(c.get("id", "")).split("-")[-1].startswith("E"))

    tpl = open(os.path.join(BUILD, "og_card.html"), encoding="utf-8").read()
    html = (tpl.replace("{{CARDS}}", str(len(cards)))
               .replace("{{SUBS}}", str(len(subs)))
               .replace("{{CITES}}", str(cites))
               .replace("{{MULTI}}", str(multi))
               .replace("{{REAL}}", str(real))
               .replace("{{N}}", "12"))
    leftover = [k for k in ("{{",) if k in html]
    if leftover:
        sys.exit("quedan placeholders sin resolver en la tarjeta OG")

    page = os.path.join(BUILD, "_og_card.html")
    open(page, "w", encoding="utf-8").write(html)

    out = os.path.join(BUILD, "og.png")
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
           "--force-device-scale-factor=1",
           f"--window-size={W},{H}", "--virtual-time-budget=3000",
           f"--screenshot={out}", "file://" + page]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if not os.path.exists(out):
        sys.exit(f"Chrome no generó la imagen: {r.stderr[-400:]}")
    os.remove(page)
    print(f"build/og.png  {os.path.getsize(out):,} B  ({len(cards)} cards, {len(subs)} subs, "
          f"{cites} cites, {multi} multi, {real} real)")


if __name__ == "__main__":
    main()
