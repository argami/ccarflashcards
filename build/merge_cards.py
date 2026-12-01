#!/usr/bin/env python3
"""Merge cards/raw/*.json into cards/cards.json (the single source of truth).

Deterministic: sorted by domain, subdomain, then id. Fails on duplicate ids.

Usage: .venv/bin/python build/merge_cards.py
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "cards", "raw")
OUT = os.path.join(ROOT, "cards", "cards.json")

def main():
    files = sorted(f for f in os.listdir(RAW) if f.endswith(".json") and not f.startswith("_"))
    cards, seen = [], {}
    for fn in files:
        batch = json.load(open(os.path.join(RAW, fn), encoding="utf-8"))
        for c in batch:
            if c["id"] in seen:
                sys.exit(f"duplicate id {c['id']} in {fn} and {seen[c['id']]}")
            seen[c["id"]] = fn
            cards.append(c)
        print(f"  {fn}: {len(batch)} cards")
    cards.sort(key=lambda c: (c["domain"], [int(x) for x in c["subdomain"].split(".")], c["id"]))
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(cards, f, ensure_ascii=False, indent=2)
        f.write("\n")
    bi = sum(1 for c in cards if c.get("why_correct_en"))
    print(f"wrote {OUT}: {len(cards)} cards, {bi} bilingual ({os.path.getsize(OUT)} bytes)")

if __name__ == "__main__":
    main()
