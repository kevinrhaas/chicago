"""Where a residence printed without a usable number lies (T-4014 step 2).

Edwards' 1871 alphabetical directory prints about a quarter of its residences without a number the OCR
reads: a number with look-alike glyphs in it ('43ti W. Erie', '4S2 State'), a block between two streets
('ws. Halsted, bet. 12th and 14th'), a corner ('Halsted, cor. 41st'), a spot near a crossing
('ns. Monroe, nr. LaSalle'), or the street alone. Each is read here into a street and a span along it.
"""
import re

# The OCR's look-alike glyphs for digits, the commonest first. Pairs before single glyphs.
GLYPH_PAIRS = [("(>", "6"), ("<i", "6"), ("i>", "6"), ("f>", "6"), ("t>", "6"), ("(i", "6"), ("ti", "6"), ("fi", "6"),
               ("<;", "6"), ("!)", "9"), ("i)", "9"), ("t)", "9"), ("()", "0"),
               ("-1", "4"), ("-l", "4"), ("-I", "4"), ("-J", "4")]
GLYPHS = {"S": "8", "B": "8", "O": "0", "o": "0", "U": "0", "u": "0", "l": "1", "I": "1", "i": "1", "|": "1", "!": "1",
          "]": "1", "Z": "2", "z": "2", "G": "6", "b": "6", "g": "9", "q": "9", "T": "7"}

ST = (r"(?:(?P<{p}pre>[NSWE])[.,]\s*)?(?P<{p}base>\d{{1,2}}(?:st|nd|rd|th|d)\b|[A-Z][A-Za-z']+(?:\s+[A-Z][a-z']+)?)"
      r"(?:\.?\s*(?P<{p}typ>av|ave|avenue|st|pl|pi|place|ct|court|road|rd)\b\.?)?")


def st(p):
    return ST.format(p=p)


SIDE = r"(?:(?P<side>[nsew])\.?\s*s\.\s*)?"
BETWEEN = re.compile(r"^" + SIDE + st("") + r"\s*[,.]?\s*b[ce][ti]\.?\s*" + st("a") + r"\s*(?:and|&)\s*" + st("b"))
NEAR = re.compile(r"^" + SIDE + st("") + r"\s*[,.]?\s*nr\.?\s*" + st("x"))
CORNER = re.compile(r"^" + SIDE + st("") + r"\s*[,.]?\s*(?:(?P<q>[ns][ew])\.?\s*)?cor\.?\s*" + st("x"))
CORNER_OF = re.compile(r"^(?:(?P<q>[ns][ew])\.?\s*)?cor\.?\s*" + st("") + r"\s*(?:and|&)\s*" + st("x"))
STREET_ONLY = re.compile(r"^" + SIDE + st("") + r"\s*(?:[,.]|$)")
LEAD = re.compile(r"^(?!\d{1,2}(?:st|nd|rd|th|d)\b)(?P<tok>[^\sA-Z]{0,2}[0-9][^\s]{0,4}?|[0-9SBIlGTO][^\s]{0,4}?)"
                  r"(?:\s+(?=[NSWE][.,]\s|[A-Z][a-z]|\d{1,2}(?:st|nd|rd|th|d)\b)|(?=[A-Z][a-z]{3,}))")
NAMED = re.compile(r"\b(?:House|[A-Za-z]{0,2}(?:ouse|onse)|Hotel|Hall|Block|Building|blk|Bldg|Hospital|Asylum|Home|Pier|Depot)\b")
SUBURBS = {"evanston", "hyde", "lake", "winetka", "winnetka", "cicero", "jefferson", "englewood", "riverside",
           "oak", "blue", "austin", "harlem", "lemont", "joliet", "milwaukee", "aurora", "elgin", "waukegan"}


def glyph_number(tok):
    """'43ti' -> 436, '4S2' -> 482, '13-1' -> 134; None when a glyph stands for no one digit."""
    s = tok.strip(",.'\"`")
    if not re.search(r"\d", s) and not (len(s) >= 2 and all(ch in GLYPHS for ch in s)):
        return None
    for a, b in GLYPH_PAIRS:
        s = s.replace(a, b)
    s = "".join(GLYPHS.get(ch, ch) for ch in s).replace("'", "")
    if not re.fullmatch(r"[1-9]\d{0,3}", s):
        return None
    return int(s)


REAR = re.compile(r"^(?:al\.\s*)?(?:rear|re\.ir|renr|rcar)\b\.?\s*|^al\.\s+(?=\d)")


def tidy(s):
    s = re.sub(r"\s+", " ", s).strip(" ,;")
    s = re.sub(r"^room\s+\S+,?\s*", "", s)
    s = re.sub(r"^[^\w(]+", "", s)
    s = REAR.sub("", s)
    s = re.sub(r"(?<=\s)8\.(?=\s*[A-Z])", "S.", s)
    s = re.sub(r"(?<=\s)vV\.", "W.", s)
    s = re.sub(r"(?<=\s)([nsw])\.(?=\s*[A-Z])", lambda m: m.group(1).upper() + ".", s)
    s = re.sub(r"(?<=\s)([NSW])(?=\s[A-Z][a-z])", r"\1.", s)
    s = re.sub(r"(?<=\s)\.(?=[A-Z])", "", s)
    s = re.sub(r"(?<=[NSW]\.)(?=[A-Z])", " ", s)
    s = re.sub(r"^(\S+)\s+(?:[^\sA-Za-z0-9]{1,2}|[ijI|])\s+(?=[NSWE]\.|[A-Z][a-z]|\d{1,2}(?:st|nd|rd|th|d)\b)", r"\1 ", s)
    s = re.sub(r"(?<=\d[dh])av\b", " av", s)
    s = re.sub(r"(?<=\d)-[lI1J](?=th\b)", "4", s)
    s = re.sub(r"(?<=\d)l(?=h\b)|(?<=\d)t(?=u\b)", "t", s)
    s = re.sub(r"(?<=\dt)u\b", "h", s)
    s = re.sub(r"(?<=\d)[il1]h\b", "th", s)
    s = re.sub(r"\bhw\.", "nw.", s)
    s = re.sub(r"\bbei\.", "bet.", s)
    s = re.sub(r"\bnr\b(?!\.)", "nr.", s)
    s = re.sub(r"[\^*■«»]", "", s)
    s = re.sub(r"(?<=\b[NSWE]),(?=\s)", ".", s)
    return s


def token(m, p, make):
    base = m.group(p + "base")
    if not base:
        return None
    return make(m.group(p + "pre"), base, m.group(p + "typ"))


def where(raw, make):
    """A printed address without a usable number -> {'kind', 'st', ...} or None.

    make(pre, base, typ) turns a street as printed into the drawn city's token (or None)."""
    s = tidy(raw)
    if not s:
        return None
    m = LEAD.match(s)
    if m and not re.search(r"\d", m.group("tok")) and glyph_number(m.group("tok")) is None:
        m = None
    if m:
        rest = s[m.end():]
        a = STREET_ONLY.match(rest) or re.match(r"^" + st(""), rest)
        num = glyph_number(m.group("tok"))
        tok = token(a, "", make) if a else None
        if tok:
            return {"kind": "glyph" if num else "street", "st": tok, "num": num or 0}
        return None
    if NAMED.search(s.split(",")[0]):
        return {"kind": "named", "name": s}
    for kind, rx in (("between", BETWEEN), ("corner", CORNER), ("near", NEAR), ("corner", CORNER_OF)):
        m = rx.match(s)
        if not m:
            continue
        tok = token(m, "", make)
        if not tok:
            return None
        out = {"kind": kind, "st": tok, "side": (m.groupdict().get("side") or ""), "q": (m.groupdict().get("q") or "")}
        if kind == "between":
            out["a"], out["b"] = token(m, "a", make), token(m, "b", make)
            if not out["a"] or not out["b"]:
                out = {"kind": "street", "st": tok, "side": out["side"]}
        else:
            out["x"] = token(m, "x", make)
            if not out["x"]:
                out = {"kind": "street", "st": tok, "side": out["side"]}
        return out
    m = STREET_ONLY.match(s)
    if m and m.group("base").lower().rstrip(".") not in SUBURBS:
        tok = token(m, "", make)
        if tok:
            return {"kind": "street", "st": tok, "side": m.group("side") or ""}
    return None
