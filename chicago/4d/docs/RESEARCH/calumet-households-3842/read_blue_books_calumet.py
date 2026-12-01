#!/usr/bin/env python3
"""T-3842: read the Chicago Blue Book's Calumet Avenue 1800-2140 entries, 1903-1905.

The same two lists T-3266 read for Prairie Avenue (read_blue_books.py in
docs/RESEARCH/prairie-former-residents-3266/), read the same way, for the Calumet
Avenue houses the district draft stands as background (T-3008's 18th-20th and
T-3018's 20th-22nd frontages, the even numbers on the avenue's west side):

  street  the street-and-number list ("2016 Mr. & Mrs. Thos. E. Donnelley"), read from
          the CALUMET AVENUE pages only (the run of page headers that name the street);
  alpha   the alphabetical list of names ("Donnelley Thomas E. 2016 Calumet av."),
          every line that gives a Calumet Avenue number in the range.

Both come from the Internet Archive's OCR text of each scan (`<item>_djvu.txt`), which
is not the page; the WITNESS RULE in calumet_households.py keeps a household only where
two readings agree. This file keeps every candidate.

    python3 read_blue_books_calumet.py [--cache DIR]
"""
import argparse
import re
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
EDITIONS = [1903, 1904, 1905]
LO, HI = 1800, 2140
NUM = re.compile(r'(?<!\d)(1[89]\d\d|20\d\d|21[0-4]\d)\s+(?=[A-Z])')
ALPHA = re.compile(r"^([A-Z][A-Za-z'\-]+\.? [^0-9]{1,60}?)[,.]? (1[89]\d\d|20\d\d|21[0-4]\d) Calumet av")


def item(year: int) -> str:
    return f"chicagobluebooko{year}chic"


def text_of(year: int, cache: Path) -> list[str]:
    path = cache / f"{item(year)}_djvu.txt"
    if not path.exists() or path.stat().st_size < 500_000:
        url = f"https://archive.org/download/{item(year)}/{item(year)}_djvu.txt"
        with urllib.request.urlopen(url, timeout=120) as r:
            path.write_bytes(r.read())
    raw = path.read_text(encoding="utf-8", errors="replace")
    return [re.sub(r" +", " ", l).strip() for l in raw.split("\n")]


def street_rows(lines: list[str]):
    """The CALUMET AVENUE pages: the first run of page headers naming the street (past
    the book's front index), from the first header to 300 lines after the last."""
    heads = [i for i, l in enumerate(lines) if i > 3000 and "CALUMET AVENUE" in l and len(l) < 60]
    first = last = heads[0]
    for h in heads[1:]:
        if h - last >= 400:
            break
        last = h
    entries = []
    for l in lines[first:last + 300]:
        if not l:
            continue
        starts = [m.start() for m in NUM.finditer(l)]
        if starts and starts[0] == 0:
            for a, b in zip(starts, starts[1:] + [len(l)]):
                m = re.match(r"(\d{4})\s+(.*)", l[a:b].strip())
                entries.append([int(m.group(1)), m.group(2).strip()])
        elif (entries and not l.startswith("Receiv") and "AVENUE" not in l and len(l) < 30
              and (l[0].islower() or l[0] == "&" or l.startswith(("jr", "dr")))):
            entries[-1][1] += " " + l       # a wrapped "& dr." or "jr."
    for n, t in entries:
        t = re.sub(r"\s*Receiv.*$", "", t).strip()
        if LO <= n <= HI and n % 2 == 0 and t:
            yield n, t


def alpha_rows(lines: list[str]):
    for l in lines:
        m = ALPHA.match(l)
        if m and int(m.group(2)) % 2 == 0:
            yield int(m.group(2)), m.group(1).strip(" ,")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="/tmp/blue-book-ocr")
    a = ap.parse_args()
    cache = Path(a.cache)
    cache.mkdir(parents=True, exist_ok=True)
    out = ["# edition\tnumber\tlist\tprinted (OCR, spaces collapsed)"]
    for y in EDITIONS:
        lines = text_of(y, cache)
        seen = []
        for kind, rows in (("street", street_rows(lines)), ("alpha", alpha_rows(lines))):
            for n, t in rows:
                if (n, kind, t) not in seen:
                    seen.append((n, kind, t))
        for n, kind, t in sorted(seen, key=lambda r: (r[0], r[1] != "street")):
            out.append(f"{y}\t{n}\t{kind}\t{t}")
        print(y, len(seen), file=sys.stderr)
    (HERE / "blue_book_calumet_readings.tsv").write_text("\n".join(out) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
