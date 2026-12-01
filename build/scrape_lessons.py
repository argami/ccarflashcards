#!/usr/bin/env python3
"""Re-scrape lesson pages from aicertguides.com into corpus/lessons/*.md.

The first scrape truncated thin lessons (3.4-3.6, 4.1-4.3 were 3 KB, cut mid-sentence).
This script fetches the article element of a lesson page and writes clean text so
citations can be taken verbatim from the full lesson.

Usage:
  .venv/bin/python build/scrape_lessons.py --check        # report truncated files
  .venv/bin/python build/scrape_lessons.py 3.4 3.5 3.6    # re-scrape those subdomains
  .venv/bin/python build/scrape_lessons.py --all-thin     # every file that looks truncated
"""
import hashlib
import os
import re
import sys
import urllib.request
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LDIR = os.path.join(ROOT, "corpus", "lessons")
BASE = "https://aicertguides.com"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"

BLOCK = {"p", "div", "section", "br", "ul", "ol", "table", "tr", "blockquote", "figure"}
SKIP = {"script", "style", "svg", "button", "nav", "form", "input", "select", "iframe", "noscript"}


class ArticleText(HTMLParser):
    """Article inner HTML -> light markdown, matching the hand-made corpus files."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.buf = []
        self.skip = 0
        self.pre = 0
        self.list_depth = 0

    # --- helpers ---
    def flush(self):
        text = re.sub(r"\s+", " ", "".join(self.buf)).strip()
        self.buf = []
        return text

    def emit(self, text):
        if text:
            self.out.append(text)

    # --- parser hooks ---
    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.skip += 1
            return
        if self.skip:
            return
        if tag in ("h1", "h2", "h3", "h4", "h5"):
            self.emit(self.flush())
            self.emit("\n\n" + "#" * int(tag[1]) + " ")
        elif tag in BLOCK:
            self.emit(self.flush())
        elif tag == "li":
            self.emit(self.flush())
            self.emit("\n* ")
        elif tag == "pre":
            self.emit(self.flush())
            self.pre += 1
            self.emit("\n```\n")
        elif tag == "code" and not self.pre:
            self.emit(self.flush())
            self.emit("`")
        elif tag in ("strong", "b"):
            self.emit(self.flush())
            self.emit(" **")
        elif tag == "em":
            self.emit(self.flush())
            self.emit(" *")

    def handle_endtag(self, tag):
        if tag in SKIP:
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if tag in ("h1", "h2", "h3", "h4", "h5"):
            self.emit(self.flush())
            self.emit("\n\n")
        elif tag in BLOCK:
            self.emit(self.flush())
            self.emit("\n\n")
        elif tag == "li":
            self.emit(self.flush())
        elif tag == "pre":
            self.emit(self.flush())
            self.pre = max(0, self.pre - 1)
            self.emit("\n```\n")
        elif tag == "code" and not self.pre:
            self.emit(self.flush())
            self.emit("`")
        elif tag in ("strong", "b"):
            self.emit(self.flush())
            self.emit("** ")
        elif tag == "em":
            self.emit(self.flush())
            self.emit("* ")

    def handle_data(self, data):
        if self.skip:
            return
        self.buf.append(data if self.pre else data)

    def text(self):
        self.emit(self.flush())
        raw = "".join(self.out)
        raw = re.sub(r"[ \t]+\n", "\n", raw)
        raw = re.sub(r"\n{3,}", "\n\n", raw)
        raw = re.sub(r"\*\*\s*\*\*", "", raw)
        # collapse the padding spaces we add around inline markers, but never inside code fences
        parts = re.split(r"(```.*?```)", raw, flags=re.S)
        for i, part in enumerate(parts):
            if part.startswith("```"):
                continue
            part = re.sub(r"[ \t]{2,}", " ", part)
            part = re.sub(r" +([,.;:!?)\]])", r"\1", part)
            part = re.sub(r"([(\[]) +", r"\1", part)
            part = re.sub(r"\*\* ([,\.;:!?])", r"**\1", part)
            parts[i] = part
        raw = "".join(parts)
        return raw.strip() + "\n"


def lesson_files():
    out = {}
    for fn in sorted(os.listdir(LDIR)):
        if not fn.endswith(".md"):
            continue
        m = re.match(r"(.*)__(\d+-\d+)-", fn)
        if m:
            out[m.group(2).replace("-", ".")] = (fn, os.path.join(LDIR, fn))
    return out


def url_of(path, sub):
    body = open(path, encoding="utf-8").read()
    m = re.search(r"^URL:\s*(\S+)\s*$", body, re.M)
    if m:
        return m.group(1)
    # fall back to the curriculum link list some files start with
    m = re.search(r"\[%s [^\]]*\]\((https://aicertguides\.com/learn/[^)]+)\)" % re.escape(sub), body)
    return m.group(1) if m else None


def looks_truncated(path):
    body = open(path, encoding="utf-8").read().rstrip()
    tail = body[-120:]
    if re.search(r"(\.|-|:|;|\*|\"|\)|\])\s*$", tail.strip()):
        return False
    return True


def scrape(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    html_txt = urllib.request.urlopen(req, timeout=45).read().decode("utf-8", "replace")
    start = html_txt.find("<h1")
    end = html_txt.find("</article>", start)
    if start < 0 or end < 0:
        raise SystemExit("article boundaries not found in " + url)
    frag = html_txt[start:end]
    p = ArticleText()
    p.feed(frag)
    return p.text()


def main(args):
    files = lesson_files()
    if not args or args[0] == "--check":
        thin = [(s, os.path.getsize(p), looks_truncated(p)) for s, (fn, p) in sorted(files.items())]
        for s, size, trunc in thin:
            print(f"{s:5} {size:7,d} B  {'TRUNCATED' if trunc else ''}")
        return 0

    targets = sorted(files) if args[0] == "--all-thin" else args
    if args[0] == "--all-thin":
        targets = [s for s in sorted(files) if looks_truncated(files[s][1])]

    for sub in targets:
        if sub not in files:
            print(f"{sub}: no lesson file")
            continue
        fn, path = files[sub]
        url = url_of(path, sub)
        if not url:
            print(f"{sub}: no URL in file, skipping")
            continue
        before = os.path.getsize(path)
        body = scrape(url)
        header = f"# {sub} lesson | AI Cert Guides\nURL: {url}\nSHA256: {hashlib.sha256(body.encode()).hexdigest()}\n\n"
        open(path, "w", encoding="utf-8").write(header + body)
        print(f"{sub}: {before:7,d} -> {os.path.getsize(path):7,d} B  {fn}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
