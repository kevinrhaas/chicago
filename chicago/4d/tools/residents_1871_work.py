"""Where a person Edwards' 1871 directory prints worked (T-4014 step 3).

A line's calling often names the firm ("teamster, Hibbard & Spencer") or prints the work address
itself ("lawyer, 65 Clark"). The firm's own line in the same alphabetical list prints its address
("Hibbard & Spencer, hardware, 92 Lake"). This module reads those firm lines from the OCR text into
a small index (firm name -> printed address) and matches a calling's employer against it.

Matching is strict, because a wrong workplace is worse than none: the employer's name must equal a
firm line's name (partners' surnames, '&', 'Co', 'Bros', initials in the book's order), or stand
inside a longer firm name ('Amberg & Hoffman' in 'Cameron, Amberg & Hoffman'), or, for a person
('J. O. Schillestad'), share the surname with initials that agree with the given names; and the
match must give one address only.
"""
import re

AMP = r"(?:&|<fc|<&|&■|»fc|<\.<|<S)"
NAME_HEAD = re.compile(r"^((?:[A-Z][A-Za-z']*\.?,?\s*|&\S*\s*|<fc\s*|<S\s*|Co\.?\s*|Bros?\.?\s*|Sons?\s*)+)")


def key(s):
    """'Lord, Smith & Co.' -> ('Lord', 'Smith', '&', 'Co'); 'Barnes A. S. & Co.' -> ('Barnes', 'A', 'S', '&', 'Co')."""
    s = re.sub(AMP, " & ", s)
    s = re.sub(r"\bBros?\b\.?", " bro ", s)
    s = re.sub(r"\bSons?\b", " son ", s)
    return tuple(re.findall(r"[A-Z][a-z']+|[A-Z](?=\.|\s|$)|&|\bbro\b|\bCo\b|\bson\b", s))


def employer_key(e):
    """A calling's employer in the book's own order: 'A. S. Barnes & Co' -> ('Barnes', 'A', 'S', '&', 'Co')."""
    e = re.sub(r"^\(|\)\.?$", "", e.strip()).strip(" .")
    k = list(key(e))
    if k and len(k[-1]) > 1 and k[-1] not in ("bro", "Co", "son") and all(len(x) == 1 or x == "&" for x in k[:-1]):
        k = [k[-1]] + k[:-1]
    elif len(k) >= 2 and len(k[0]) == 1:
        i = next((j for j, x in enumerate(k) if len(x) > 1 and x not in ("&", "bro", "Co", "son")), None)
        if i:
            k = [k[i]] + k[:i] + k[i + 1:]
    return tuple(k)


def initials(k):
    return tuple(x[0] for x in k[1:] if x not in ("&", "bro", "Co", "son"))


def firm_lines(entries, fix_ocr, addr_rx, split_res):
    """(name key, num, prefix, base, type, line) for every alphabetical line that prints a place of
    business (an address before any 'r.')."""
    out = []
    for line, text in entries:
        t = fix_ocr(re.sub(r"\s+", " ", text))
        t = re.sub(r"(\w)- (\w)", r"\1\2", t)
        m = split_res(t)
        head = t[: m.start()] if m else t
        a = None
        for a in addr_rx.finditer(head):
            pass
        if not a:
            continue
        nm = NAME_HEAD.match(head[: a.start()].strip(" ,."))
        if not nm:
            continue
        k = key(nm.group(1))
        if len(k) >= 2:
            out.append((k, int(a.group("num")), (a.group("pre") or "").strip(" ."), a.group("base"), a.group("typ") or "", line + 1))
    return out


class Index:
    def __init__(self, firms):
        self.exact, self.firms, self.people = {}, [], {}
        for f in firms:
            k = f[0]
            if not f[2]:
                continue
            self.exact.setdefault(k, set()).add(f[1:5])
            if "&" in k or "Co" in k:
                self.firms.append((k, f[1:5]))
            else:
                self.people.setdefault(k[0], []).append((k, f[1:5]))

    def find(self, emp):
        """A calling's employer -> (address, how) or None when no single address answers."""
        k = employer_key(emp)
        if len(k) < 2 or all(len(x) == 1 or x in ("&", "Co") for x in k):
            return None   # 'C. & N. W. Ry', 'I. C. R. R': a railway, not one place
        hit = self.exact.get(k)
        if hit:
            return (next(iter(hit)), "name") if len(hit) == 1 else None
        if "&" in k:
            n = len(k)
            hits = {a for fk, a in self.firms if len(fk) > n and any(fk[i:i + n] == k for i in range(len(fk) - n + 1))}
            return (next(iter(hits)), "partners") if len(hits) == 1 else None
        if all(len(x) == 1 for x in k[1:]):
            hits = {a for pk, a in self.people.get(k[0], []) if initials(pk)[: len(k) - 1] == k[1:]}
            return (next(iter(hits)), "initials") if len(hits) == 1 else None
        return None
