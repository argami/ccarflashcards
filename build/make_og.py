#!/usr/bin/env python3
"""Render the site's preview image (Open Graph).

Usage:  .venv/bin/python build/make_og.py
Output: build/og.png  (1200x630)  -> make_site.py copies it to site/og.png

The numbers on the card come from cards/cards.json, so the image can never
advertise a deck different from the one being published.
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
        sys.exit("unresolved placeholders left in the OG card")

    page = os.path.join(BUILD, "_og_card.html")
    open(page, "w", encoding="utf-8").write(html)

    out = os.path.join(BUILD, "og.png")
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
           "--force-device-scale-factor=1",
           f"--window-size={W},{H}", "--virtual-time-budget=3000",
           f"--screenshot={out}", "file://" + page]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if not os.path.exists(out):
        sys.exit(f"Chrome did not produce the image: {r.stderr[-400:]}")
    os.remove(page)
    print(f"build/og.png  {os.path.getsize(out):,} B  ({len(cards)} cards, {len(subs)} subs, "
          f"{cites} cites, {multi} multi, {real} real)")


if __name__ == "__main__":
    main()
