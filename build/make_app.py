#!/usr/bin/env python3
"""Build the single-file HTML study app from cards/cards.json."""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARDS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "cards", "cards.json")
TPL = os.path.join(ROOT, "build", "app_template.html")
OUT = os.path.join(ROOT, "build", "ccarflashcards.html")

EXAM_GUIDE_URL = ("https://everpath-course-content.s3-accelerate.amazonaws.com/instructor%2F"
                  "6nizmqk8tpzpfjvt6qmmav7rh%2Fpublic%2F1783542750%2FClaude+Certified+Architect"
                  "+%E2%80%93+Foundations+Exam+Guide.pdf")


def sources():
    s = {"exam-guide-v1.0": {"url": EXAM_GUIDE_URL, "title": "CCAR-F Exam Guide v1.0"}}
    ldir = os.path.join(ROOT, "corpus", "lessons")
    for fn in os.listdir(ldir):
        if not fn.endswith(".md"):
            continue
        m = re.match(r"(.+)__(\d+-\d+)-(.+)\.md$", fn)
        if not m:
            continue
        dom, sub, slug = m.groups()
        s["lesson-" + sub.replace("-", ".")] = {
            "url": f"https://aicertguides.com/learn/{dom}/{sub}-{slug}",
            "title": f"Lesson {sub}",
        }
    return s


def main():
    cards = json.load(open(CARDS, encoding="utf-8"))
    data = {"cards": cards, "sources": sources(),
            "generated": os.path.getmtime(CARDS)}
    blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    html = open(TPL, encoding="utf-8").read().replace("__DATA__", blob)
    open(OUT, "w", encoding="utf-8").write(html)
    print(f"wrote {OUT} ({os.path.getsize(OUT)} bytes, {len(cards)} cards, "
          f"{len(data['sources'])} sources)")


if __name__ == "__main__":
    main()
