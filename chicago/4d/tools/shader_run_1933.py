"""Work out a shader's text by hand, the web's GLSL or the HLSL made of it, for the tests of the Unreal import (T-4675).

A translation may close its brackets and compile, and still lay a picture askew. So test_unreal_slice.py runs both texts for the same
spot of a surface and compares what they come to. This is as much of the two languages as those shaders use, turned into Python:
numbers, vectors, small matrices, if, for and functions. Every number carries how it changes one pixel to the right and one pixel
up, so a derivative is known; the HLSL side's `ddy` is the change one pixel DOWN, as in the engine. A picture is a smooth
function of its name and place.

One of three that do this, each for the texts of its own year: shader_run_1871.py, and shader_run_1893.py beside the surfaces
in renderers/unreal/web_slice. Those two run three neighbouring pixels and take the difference.
"""
import math
import re

TYPES = r'(?:float[234]x[234]|float[234]?|half[234]?|int|bool|vec[234]|mat[234]|void)'


class D:
    """A number with its change to the right and upwards."""
    def __init__(self, v, x=0.0, y=0.0):
        self.v, self.x, self.y = float(v), float(x), float(y)
    def __add__(a, b): return NotImplemented if isinstance(b, (V, M)) else (lambda b: D(a.v + b.v, a.x + b.x, a.y + b.y))(d(b))
    def __mul__(a, b): return NotImplemented if isinstance(b, (V, M)) else (lambda b: D(a.v * b.v, a.x * b.v + a.v * b.x, a.y * b.v + a.v * b.y))(d(b))
    def __neg__(a): return a * -1
    def __sub__(a, b): return NotImplemented if isinstance(b, (V, M)) else a + d(b) * -1
    def __truediv__(a, b): return NotImplemented if isinstance(b, (V, M)) else a * d(b).by(lambda v: 1 / v, lambda v: -1 / v / v)
    def __rsub__(a, b): return d(b) + -a
    def __rtruediv__(a, b): return d(b) / a
    __radd__, __rmul__ = __add__, __mul__
    def by(a, f, slope): return D(f(a.v), *((0, 0) if not (a.x or a.y) else (slope(a.v) * a.x, slope(a.v) * a.y)))
    def __lt__(a, b): return a.v < d(b).v
    def __gt__(a, b): return a.v > d(b).v
    def __le__(a, b): return a.v <= d(b).v
    def __ge__(a, b): return a.v >= d(b).v
    def __eq__(a, b): return a.v == d(b).v
    def __float__(a): return a.v
    def __int__(a): return int(a.v)
    def __round__(a): return round(a.v)


def d(x):
    return x if isinstance(x, D) else D(x)


NAMES = {c: i for s in ('xyzw', 'rgba') for i, c in enumerate(s)}


class V:
    """Two to four numbers; `.xzy` reads some of them and writes them too."""
    def __init__(self, *c):
        object.__setattr__(self, 'c', [d(x) for x in c])
    def __getattr__(self, k):
        if not k or any(q not in NAMES for q in k):
            raise AttributeError(k)
        got = [self.c[NAMES[q]] for q in k]
        return got[0] if len(k) == 1 else V(*got)
    def __setattr__(self, k, v):
        for i, q in enumerate(k):
            self.c[NAMES[q]] = v.c[i] if isinstance(v, V) else d(v)
    def __getitem__(self, i): return self.c[int(i)]
    def __add__(a, b): return each(lambda p, q: p + q, a, b)
    def __sub__(a, b): return each(lambda p, q: p - q, a, b)
    def __truediv__(a, b): return each(lambda p, q: p / q, a, b)
    def __rsub__(a, b): return each(lambda p, q: q - p, a, b)
    def __rtruediv__(a, b): return each(lambda p, q: q / p, a, b)
    def __mul__(a, b): return V(*(dot(a, c) for c in b.columns)) if isinstance(b, M) else each(lambda p, q: p * q, a, b)
    def __neg__(a): return a * -1
    __radd__, __rmul__ = __add__, __mul__


class M:
    """A matrix by its columns, as GLSL names them."""
    def __init__(self, columns): self.columns = columns
    def __getitem__(self, i): return self.columns[int(i)]
    def __mul__(a, b):
        if isinstance(b, M):
            return M([a * c for c in b.columns])
        return sum((c * b[i] for i, c in enumerate(a.columns[1:], 1)), a.columns[0] * b[0])
    def __rmul__(a, k): return M([c * k for c in a.columns])
    def turned(self): return M([V(*(c[i] for c in self.columns)) for i in range(len(self.columns[0].c))])


def each(f, *a):
    n = max((len(x.c) for x in a if isinstance(x, V)), default=0)
    if any(isinstance(x, V) and len(x.c) != n for x in a):
        raise ValueError('vectors of two lengths')
    return V(*(f(*(x.c[i] if isinstance(x, V) else d(x) for x in a)) for i in range(n))) if n else f(*map(d, a))


def made(n):
    def vec(*a):
        c = [q for x in a for q in (x.c if isinstance(x, V) else [x])]
        return V(*(c * n if len(c) == 1 else c)) if len(c) in (1, n) else (_ for _ in ()).throw(ValueError(f'{len(c)} numbers for {n}'))
    return vec


def mat(n):
    def matrix(*a):
        if len(a) == 1:
            return M([V(*c.c[:n]) for c in a[0].columns[:n]]) if isinstance(a[0], M) else M([V(*(a[0] if i == j else 0 for j in range(n))) for i in range(n)])
        return M([V(*a[i * n:i * n + n]) for i in range(n)])
    return matrix


def dot(a, b): return sum((p * q for p, q in zip(a.c, b.c)), D(0))
def cross(a, b): return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
def sqrt(x): return each(lambda p: p.by(math.sqrt, lambda v: .5 / math.sqrt(v) if v else 0), x)
def length(a): return sqrt(dot(a, a))
def clamp(x, a, b): return each(lambda p, q, r: q if p < q else r if p > r else p, x, a, b)
def smoothstep(a, b, x): return (lambda t: t * t * (3 - 2 * t))(clamp(each(lambda p, q, r: (r - p) / (q - p), a, b, x), 0, 1))
def frac(x): return each(lambda p: p - math.floor(p.v), x)
def lerp(a, b, t): return each(lambda p, q, r: p + (q - p) * r, a, b, t)
def smaller(a, b): return each(lambda p, q: p if p < q else q, a, b)
def larger(a, b): return each(lambda p, q: p if p > q else q, a, b)
def size(x): return each(lambda p: p * (1 if p.v >= 0 else -1), x)
def right(x): return each(lambda p: D(p.x), x)
def up(x): return each(lambda p: D(p.y), x)


WORDS = {**{f'{k}{n}': made(n) for k in ('vec', 'float') for n in (2, 3, 4)}, **{f'mat{n}': mat(n) for n in (2, 3, 4)}, 'float2x2': lambda *a: mat(2)(*a).turned(),
         'mul': lambda a, b: a * b, 'dot': dot, 'cross': cross, 'sqrt': sqrt, 'length': length, 'normalize': lambda a: a / length(a), 'rsqrt': lambda x: 1 / sqrt(x), 'inversesqrt': lambda x: 1 / sqrt(x),
         'clamp': clamp, 'saturate': lambda x: clamp(x, 0, 1), 'smoothstep': smoothstep, 'step': lambda a, x: each(lambda p, q: D(q >= p), a, x), 'lerp': lerp, 'mix': lerp, 'frac': frac, 'fract': frac,
         'floor': lambda x: each(lambda p: D(math.floor(p.v)), x), 'mod': lambda a, b: each(lambda p, q: p - q * math.floor(p.v / q.v), a, b), 'min': smaller, 'max': larger, 'abs': size,
         'sign': lambda x: each(lambda p: D((p.v > 0) - (p.v < 0)), x), 'sin': lambda x: each(lambda p: p.by(math.sin, math.cos), x), 'cos': lambda x: each(lambda p: p.by(math.cos, lambda v: -math.sin(v)), x),
         'reflect': lambda i, n: i - n * (2 * dot(n, i)), 'fwidth': lambda x: size(right(x)) + size(up(x)), 'dFdx': right, 'ddx': right, 'dFdy': up, 'ddy': lambda x: -up(x), 'C': lambda x: V(*x.c) if isinstance(x, V) else x}


def picture(name, at):
    """What lies on a picture at a place: four smooth numbers that no two names, and no two sides of a picture, share."""
    k = sum(map(ord, name))
    return V(*(.5 + .4 * WORDS['sin'](at.x * (5 + i) + at.y * (3 + 2 * i) + (at.z * 1.7 if len(at.c) > 2 else 0) + k + 2 * i) for i in range(4)))


# --- from the text to Python -------------------------------------------------------
def cut(s, mark):
    """`s` at every `mark` that stands outside brackets."""
    got, depth, last = [], 0, 0
    for i, c in enumerate(s):
        depth += {'(': 1, '[': 1, '{': 1, ')': -1, ']': -1, '}': -1}.get(c, 0)
        if c == mark and not depth:
            got.append(s[last:i])
            last = i + 1
    return [*got, s[last:]]


def end(s, i):
    """Where the bracket at `i` closes."""
    depth = 0
    for k in range(i, len(s)):
        depth += {'(': 1, '[': 1, '{': 1, ')': -1, ']': -1, '}': -1}.get(s[k], 0)
        if not depth:
            return k
    raise ValueError('a bracket does not close: ' + s[i:i + 60])


def sum_of(s):
    """An expression in Python's words."""
    out, i = '', 0
    while i < len(s):
        if s[i] in '([':
            k = end(s, i)
            out += s[i] + ', '.join(sum_of(p) for p in cut(s[i + 1:k], ',')) + s[k]
            i = k + 1
        else:
            out += s[i]
            i += 1
    out = re.sub(r'!(?!=)', ' not ', out.replace('&&', ' and ').replace('||', ' or '))
    first = cut(out, '?')
    if len(first) > 1:
        rest, depth = out[len(first[0]) + 1:], 0
        for k, c in enumerate(rest):
            depth += {'(': 1, '[': 1, ')': -1, ']': -1, '?': 1}.get(c, 0)
            if c == ':':
                if not depth:
                    return f'(({sum_of(rest[:k])}) if ({first[0]}) else ({sum_of(rest[k + 1:])}))'
                depth -= 1
    return out


def lines_of(s, pad, names):
    """Statements in Python's words; `names` gathers what is declared here."""
    out, i = [], 0
    def one(i):
        """The statement at `i`, and where it ends."""
        while i < len(s) and s[i].isspace():
            i += 1
        if i >= len(s):
            return [], i
        if s[i] == '{':
            k = end(s, i)
            return lines_of(s[i + 1:k], pad, names) or [pad + 'pass'], k + 1
        if s[i] == ';':
            return [], i + 1
        m = re.compile(r'(if|for)\s*\(').match(s, i)
        if m:
            k = end(s, m.end() - 1)
            inside = s[m.end():k]
            body, j = one(k + 1)
            body = [' ' + x for x in body] or [pad + ' pass']
            if m[1] == 'for':
                a, b, c = cut(inside, ';')
                return [*lines_of(a + ';', pad, names), f'{pad}while {sum_of(b)}:', *body, f"{pad} {re.sub(r'([+])[+]', '+= 1', c).strip()}"], j
            got = [f'{pad}if {sum_of(inside)}:', *body]
            e = re.compile(r'\s*else\b').match(s, j)
            if e:
                body, j = one(e.end())
                got += [pad + 'else:', *([' ' + x for x in body] or [pad + ' pass'])]
            return got, j
        m = re.compile(rf'({TYPES})\s+(\w+)\s*\(([^)]*)\)\s*{{').match(s, i)
        if m:
            k, held = end(s, m.end() - 1), []
            took = [('_' if p.split()[0] == 'out' else '') + p.split()[-1] for p in m[3].split(',') if p.strip()]      # what it hands out is left behind under its name
            body = lines_of(s[m.end():k], pad + ' ', held) or [pad + ' pass']
            written = {w for x in body for w in re.findall(r'^\s*(\w+)[.\w]*\s*(?:[-+*/]?=)(?!=)', x)} | {w for x in body for w in re.findall(r'=\s*(\w+)\s*=(?!=)', x)}
            outer = sorted(written - set(held) - set(took))
            return [f"{pad}def {m[2]}({', '.join(took)}):", *([f"{pad} global {', '.join(outer)}"] if outer else []), *body], k + 1
        k = i + len(cut(s[i:], ';')[0])
        line = s[i:k].strip()
        if re.match(r'(varying|uniform|attribute|precision)\b', line):
            return [], k + 1
        if line.startswith('return'):
            return [f'{pad}return {sum_of(line[6:])}'], k + 1
        line = re.sub(r'^(static\s+)?const\s+', '', line)
        m = re.match(rf'({TYPES})\s+(?=\w)', line)
        if not m:
            a = re.match(r'([\w.\s]*?)([-+*/]?=)(?!=)(.*)', line, re.S)
            return [f'{pad}{a[1].strip()} {a[2]} C({sum_of(a[3].strip())})' if a and '=' not in re.sub(r'[<>=!]=', '', a[3]) else pad + sum_of(line)], k + 1
        got = []
        for p in cut(line[m.end():], ','):
            name, _, value = p.partition('=')
            name = name.strip()
            t = re.match(r'(\w+)\[\d+\]$', name)
            if t:
                name, value = t[1], '[' + value[value.index('{' if '{' in value else '(') + 1:].strip()[:-1] + ']'
            names.append(name)
            got.append(f"{pad}{name} = C({sum_of(value.strip()) if value.strip() else (m[1] + '(0)' if m[1][-1] in '234' else 0)})")
        return got, k + 1
    while i < len(s):
        more, i = one(i)
        out += more
    return out


def run(text, **given):
    """Every name that the text leaves behind, from the names it is given."""
    s = re.sub(r'//[^\n]*', '', text)
    s = re.sub(r'\((float[234])\)\(', r'\1(', s)
    code = '\n'.join(x[:len(x) - len(x.lstrip())] + re.sub(r'\s+', ' ', x.strip()) for x in lines_of(s, '', []))      # a line of Python for a statement, however the shader breaks it
    space = {**WORDS, **given}
    exec(compile(code, 'shader', 'exec'), space)      # noqa: S102  the repository's own shaders
    return space
