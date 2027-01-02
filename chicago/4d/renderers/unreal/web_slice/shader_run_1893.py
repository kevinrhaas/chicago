"""Runs a piece of shader text without a graphics card: the web's GLSL and the HLSL made of it, side by side (T-4675).

For the tests alone. A translation can keep every word and still be wrong: a sign, a pair of axes, metres for
centimetres, the remainder of a number under nought. So test_unreal_slice.py gives both texts the same point and
compares what comes out. Each text becomes Python functions, and three neighbouring pixels run together, because a
derivative is the difference between them. It knows the part of the two languages that the fair's surfaces use; a
word it does not know stops it. It says nothing about speed or about what a compiler thinks of the text.

One of three that do this, each for the texts of its own year: tools/shader_run_1871.py also runs the graph of nodes round
a text, and tools/shader_run_1933.py carries every number's slope along with it instead of running three pixels.
"""
import math
import re
import threading

TOKEN = re.compile(r'\s+|//[^\n]*|(?P<num>(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?f?)|(?P<name>[A-Za-z_]\w*)|(?P<op>\+\+|--|[-+*/<>=!]=|&&|\|\||[-+*/%<>=!?:;,.(){}\[\]])')
TYPES = {**{f'{a}{n}': int(n) for a in ('vec', 'float', 'ivec', 'bvec') for n in '234'}, 'float': 1, 'int': 1, 'bool': 1, 'void': 0, 'half': 1, 'uint': 1}
SKIP = {'const', 'static', 'in', 'highp', 'mediump', 'lowp'}
SWIZZLE = {c: i for s in ('xyzw', 'rgba', 'stpq') for i, c in enumerate(s)}


class V:
    """A vector of two to four numbers."""
    __slots__ = ('v',)

    def __init__(self, v):
        self.v = [float(x) for x in v]

    def __iter__(self):
        return iter(self.v)

    def part(self, s):
        got = [self.v[SWIZZLE[c]] for c in s]
        return got[0] if len(got) == 1 else V(got)

    def put(self, s, new):
        got = V(self.v)
        for i, c in enumerate(s):
            got.v[SWIZZLE[c]] = float(new) if not isinstance(new, V) else new.v[i]
        return got


def each(f, *a):
    n = next((len(x.v) for x in a if isinstance(x, V)), 0)
    if not n:
        return f(*a)
    if any(isinstance(x, V) and len(x.v) != n for x in a):
        raise ValueError('vectors of two lengths in one sum')
    return V(f(*(x.v[i] if isinstance(x, V) else x for x in a)) for i in range(n))


def divided(a, b):
    if isinstance(a, int) and isinstance(b, int) and not isinstance(a, bool) and a % b:
        raise ValueError('two whole numbers are divided: the rest would be lost')
    return a / b


def smooth(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b)) if isinstance(a, V) else a * b


def length(a):
    return math.sqrt(dot(a, a))


def made(n, *a):
    got = [x for p in a for x in (p if isinstance(p, V) else [p])]
    if len(got) == 1:
        got *= n
    if len(got) < n or (len(got) > n and len(a) > 1):
        raise ValueError(f'{n} numbers are made of {len(got)}')
    return V(got[:n]) if n > 1 else float(got[0])


def texture_grad(tex, at, *_):
    return tex.layer(at.v[2], at.v[0], at.v[1])


WORKS = {
    'mod': lambda a, b: each(lambda x, y: x - y * math.floor(x / y), a, b), 'fmod': lambda a, b: each(math.fmod, a, b),
    'mix': lambda a, b, t: each(lambda x, y, k: x + (y - x) * k, a, b, t), 'clamp': lambda x, a, b: each(lambda p, q, r: min(max(p, q), r), x, a, b), 'saturate': lambda x: each(lambda p: min(max(p, 0.0), 1.0), x),
    'step': lambda a, x: each(lambda p, q: float(q >= p), a, x), 'smoothstep': lambda a, b, x: each(smooth, a, b, x), 'fract': lambda x: each(lambda p: p - math.floor(p), x),
    'pow': lambda a, b: each(lambda p, q: p ** q if p > 0 else 0.0, a, b), 'sign': lambda x: each(lambda p: float((p > 0) - (p < 0)), x), 'min': lambda a, b: each(min, a, b), 'max': lambda a, b: each(max, a, b),
    'abs': lambda x: each(abs, x), 'dot': dot, 'length': length, 'normalize': lambda a: each(lambda x, k: x / k, a, length(a)),
    'cross': lambda a, b: V((a.v[1] * b.v[2] - a.v[2] * b.v[1], a.v[2] * b.v[0] - a.v[0] * b.v[2], a.v[0] * b.v[1] - a.v[1] * b.v[0])),
    'reflect': lambda i, n: each(lambda p, q, k: p - 2 * k * q, i, n, dot(n, i)), 'atan2': lambda a, b: each(math.atan2, a, b), 'exp2': lambda x: each(lambda p: 2.0 ** p, x),
    'inversesqrt': lambda x: each(lambda p: p ** -0.5, x), 'textureGrad': texture_grad, 'texture2D': lambda t, uv: t.at(uv), 'textureSize': lambda t, _: V(t.size),
    **{k: (lambda f: lambda x: each(lambda p: float(f(p)), x))(getattr(math, k)) for k in ('sin', 'cos', 'tan', 'floor', 'ceil', 'sqrt', 'exp', 'log', 'log2', 'atan', 'asin', 'acos', 'radians')},
    'round': lambda x: each(lambda p: float(math.floor(p + 0.5)), x),
}
for was, now in (('fract', 'frac'), ('mix', 'lerp'), ('inversesqrt', 'rsqrt')):
    WORKS[now] = WORKS[was]
SLOPES = {'dFdx': 1, 'ddx': 1, 'dFdy': 2, 'ddy': 2, 'fwidth': 3}
SIGNS = {'+': 'lambda a, b: a + b', '-': 'lambda a, b: a - b', '*': 'lambda a, b: a * b', '/': 'divided'}


class Matrix:
    """Three columns, as the web's `viewMatrix` is read: by column, turned into a mat3, times a vector."""
    def __init__(self, columns):
        self.c = [V((*c, 0)) for c in columns]


class Text:
    """Shader text as Python: `functions` by their names, and `body` of statements with the names they may use."""

    def __init__(self, text):
        self.t, at = [], 0
        while at < len(text):
            m = TOKEN.match(text, at)
            if not m:
                raise ValueError(f'a sign this does not know: {text[at:at + 20]!r}')
            at = m.end()
            if m.lastgroup:
                self.t.append((m.lastgroup, m[0]))
        self.i, self.n, self.scopes, self.out, self.outs = 0, 0, [{}], [], {}

    def see(self, k=0):
        return self.t[self.i + k][1] if self.i + k < len(self.t) else None

    def take(self, want=None):
        got = self.see()
        if want and got != want:
            raise ValueError(f'{want} was awaited, {got} came: ...{" ".join(x[1] for x in self.t[max(self.i - 12, 0):self.i + 3])}')
        self.i += 1
        return got

    def var(self, name):
        for s in reversed(self.scopes):
            if name in s:
                return s[name]
        raise ValueError(f'{name} is not known here')

    def new(self, name):
        self.n += 1
        self.scopes[-1][name] = f'{name}_{self.n}'
        return self.scopes[-1][name]

    # --- sums ---
    def expr(self):
        cond = self.binary(0)
        if self.see() != '?':
            return cond
        self.take()
        a = self.expr()
        self.take(':')
        return f'({a} if {cond} else {self.expr()})'
    LEVELS = (('||',), ('&&',), ('==', '!='), ('<', '>', '<=', '>='), ('+', '-'), ('*', '/'))

    def binary(self, level):
        if level == len(self.LEVELS):
            return self.unary()
        a = self.binary(level + 1)
        while self.see() in self.LEVELS[level]:
            op = self.take()
            b = self.binary(level + 1)
            a = f'({a} {dict(zip(("||", "&&"), ("or", "and"))).get(op, op)} {b})' if level < 4 else self.sum(op, a, b)
        return a

    def sum(self, op, a, b):
        return f'product({a}, {b})' if op == '*' else f'each({SIGNS[op]}, {a}, {b})'

    def unary(self):
        if self.see() in ('-', '+', '!'):
            op = self.take()
            a = self.unary()
            return {'-': f'each(lambda a: -a, {a})', '+': a, '!': f'(not {a})'}[op]
        if self.see() == '(' and self.see(1) in TYPES and self.see(2) == ')':      # a cast
            self.take()
            n = TYPES[self.take()]
            self.take(')')
            return f'made({n}, {self.unary()})'
        return self.tail()

    def args(self, close=')'):
        got = []
        while self.see() != close:
            got.append(self.expr())
            if self.see() == ',':
                self.take()
        self.take(close)
        return got

    def tail(self):
        kind, x = self.t[self.i]
        self.i += 1
        if x == '(':
            e = f'({self.expr()})'
            self.take(')')
        elif x == '{':
            e = f'[{", ".join(self.args("}"))}]'
        elif kind == 'num':
            x = x.rstrip('f')
            e = x if re.fullmatch(r'\d+', x) else repr(float(x))
        elif x in ('true', 'false'):
            e = x.capitalize()
        elif x in TYPES and self.see() == '[':      # float[3](...)
            while self.take() != ']':
                pass
            self.take('(')
            e = f'[{", ".join(self.args())}]'
        elif self.see() == '(':
            self.take()
            a = self.args()
            if x in TYPES:
                e = f'int({a[0]})' if x == 'int' else f'made({TYPES[x]}, {", ".join(a)})'
            elif x == 'mat3':
                e = a[0]
            elif x in SLOPES:
                e = f'slope({SLOPES[x]}, {a[0]})'
            elif x in self.outs and not self.outs[x]:
                e = f'f_{x}({", ".join(a)})'
            elif x in self.outs:      # what a function hands back through its arguments
                back = ''.join(f', {a[i]} := _t[{k + 1}]' for k, i in enumerate(self.outs[x]))
                e = f'(_t := f_{x}({", ".join(a)}){back}, _t[0])[-1]'
            elif x == 'atan' and len(a) == 2:
                e = f'works["atan2"]({", ".join(a)})'
            else:
                if x not in WORKS:
                    raise ValueError(f'{x} is not a function this knows')
                e = f'works["{x}"]({", ".join(a)})'
        else:
            e = self.var(x)
        while self.see() in ('.', '['):
            if self.take() == '[':
                e = f'item({e}, {self.expr()})'
                self.take(']')
                continue
            name = self.take()
            if self.see() == '(':
                self.take()
                e = f'{e}.{name}({", ".join(self.args())})'
            else:
                e = f'{e}.part("{name}")'
        return e

    # --- statements ---
    def line(self, depth, s):
        self.out.append('    ' * depth + s)

    def simple(self, depth):
        """A declaration or an assignment, up to but without its end."""
        while self.see() in SKIP:
            self.take()
        if self.see() in TYPES and self.see(1) not in ('(', '['):
            n = TYPES[self.take()]
            while True:
                name = self.take()
                size = 0
                if self.see() == '[':
                    self.take()
                    size = self.expr()
                    self.take(']')
                if self.see() == '=':
                    self.take()
                    e = self.expr()
                    e = e if size else f'typed({n}, {e})'
                else:
                    e = f'typed({n}, 0.0)'
                self.line(depth, f'{self.new(name)} = {e}')
                if self.see() != ',':
                    return
                self.take()
        if self.t[self.i][0] == 'name' and self.see(1) in ('=', '+=', '-=', '*=', '/=', '++', '--', '.', '['):
            name, k, part = self.see(), self.i, None
            self.take()
            if self.see() == '.' and self.see(1) and self.see(2) in ('=', '+=', '-=', '*=', '/='):
                self.take()
                part = self.take()
            if self.see() in ('=', '+=', '-=', '*=', '/=', '++', '--'):
                v, op = self.var(name), self.take()
                was = f'{v}.part("{part}")' if part else v
                e = self.sum(op[0], was, '1' if op in ('++', '--') else self.expr()) if op != '=' else self.expr()
                while op == '=' and self.see() == '=':      # a = b = c
                    self.take()
                    self.line(depth, f'{e} = {(e2 := self.expr())}')
                    e = e2
                self.line(depth, f'{v} = {v}.put("{part}", {e})' if part else f'{v} = like({v}, {e})')
                return
            self.i = k
        self.line(depth, self.expr())

    def statement(self, depth):
        x = self.see()
        if x == ';':
            self.take()
        elif x == '{':
            self.take()
            self.scopes.append({})
            self.line(depth, 'pass')
            while self.see() != '}':
                self.statement(depth)
            self.take()
            self.scopes.pop()
        elif x == 'if':
            self.take()
            self.take('(')
            cond = self.expr()
            self.take(')')
            self.line(depth, f'if {cond}:')
            self.inner(depth + 1)
            if self.see() == 'else':
                self.take()
                self.line(depth, 'else:')
                self.inner(depth + 1)
        elif x == 'for':
            self.take()
            self.take('(')
            self.scopes.append({})
            self.simple(depth)
            self.take(';')
            cond = self.expr()
            self.take(';')
            k, d = self.i, 1
            while d:
                d += {'(': 1, ')': -1}.get(self.take(), 0)
            self.line(depth, f'while {cond}:')
            self.inner(depth + 1)
            end, self.i = self.i, k
            self.simple(depth + 1)
            self.i = end
            self.scopes.pop()
        elif x in ('break', 'return', 'continue'):
            self.take()
            if x == 'continue':
                raise ValueError('a loop that skips is not known here')
            e = self.expr() if x == 'return' and self.see() != ';' else ''
            self.take(';')
            self.line(depth, x if x == 'break' else f'return {self.back(e)}')
        else:
            self.simple(depth)
            self.take(';')

    def inner(self, depth):
        self.scopes.append({})
        self.line(depth, 'pass')
        self.statement(depth)
        self.scopes.pop()

    def function(self, depth=1):
        while self.see() in SKIP:
            self.take()
        kind, name = self.take(), self.take()
        if kind not in TYPES:
            raise ValueError(f'{kind} {name} is no function')
        self.take('(')
        self.scopes.append({})
        names, outs, sizes = [], [], []
        while self.see() != ')':
            if self.see() == ',':
                self.take()
            how = self.take() if self.see() in ('out', 'inout', 'in') else ''
            sizes.append(TYPES.get(self.take(), 0))
            if how in ('out', 'inout'):
                outs.append(len(names))
            names.append(self.new(self.take()))
        self.take(')')
        back = [names[i] for i in outs]
        self.back = lambda e: f'({e or None}, {", ".join(back)})' if back else e
        again = name in self.outs and self.new('other')      # written twice, for two lengths of its first argument
        if again:
            self.line(depth, f'{again} = f_{name}')
        self.line(depth, f'def f_{name}({", ".join(names)}):')
        for n, s in zip(names, sizes):
            if s:
                self.line(depth + 1, f'{n} = typed({s}, {n})')
        self.statement(depth + 1)
        self.line(depth + 1, f'return {self.back("")}')
        self.scopes.pop()
        self.outs[name] = outs
        if again:
            self.line(depth, f'f_{name} = either({sizes[0]}, f_{name}, {again})')


def product(a, b):
    if isinstance(a, Matrix):
        return V(sum(a.c[k].v[i] * list(b)[k] for k in range(3)) for i in range(3))
    return each(lambda x, y: x * y, a, b)


def item(a, i):
    return a.c[i] if isinstance(a, Matrix) else a.v[int(i)] if isinstance(a, V) else a[int(i)]


def typed(n, x):
    """What a declaration of `n` numbers holds: a single one fills them all, and a longer vector does not fit."""
    if isinstance(x, V):
        if n and len(x.v) != n:
            raise ValueError(f'{len(x.v)} numbers where {n} are declared')
        return x
    return V([x] * n) if n > 1 and not hasattr(x, 'at') else x


def either(size, this, other):
    return lambda *a: (this if (len(a[0].v) if isinstance(a[0], V) else 1) == size else other)(*a)


def like(was, new):
    return typed(len(was.v), new) if isinstance(was, V) else new


def compiled(functions, body, known):
    """One function of a pixel: `known` names come in, and every name of `body` at its end comes out. HLSL's struct is its functions."""
    t = Text(functions)
    for k in known:
        t.scopes[0][k] = k
    while t.see() is not None:
        t.function()
    b = Text(body)
    b.scopes, b.n, b.outs = [dict(t.scopes[0])], t.n, t.outs
    b.back = lambda e: '(' + (e or 'None') + ', dict(locals()))'
    while b.see() is not None:
        b.statement(1)
    last = {k: v for k, v in b.scopes[0].items() if k not in known}
    lines = [f'def pixel(slope, {", ".join(known)}):', *t.out, *b.out, '    return (None, dict(locals()))']
    place = {'works': WORKS, 'each': each, 'made': made, 'divided': divided, 'product': product, 'item': item, 'typed': typed, 'either': either, 'like': like}
    exec(compile('\n'.join(lines), '<shader>', 'exec'), place)      # text of this repository only, turned into Python above
    pixel = place['pixel']

    def run(**given):
        value, held = pixel(**given)
        return value, {**{k: held[v] for k, v in last.items() if v in held}, **{k: held[k] for k in known}}
    return run


def quad(run, givens):
    """The results of three neighbours: a pixel, the one beside it, the one over it. They meet at every derivative."""
    gate, said, got, wrong = threading.Barrier(3, timeout=20), [None] * 3, [None] * 3, []

    def lane(i):
        def slope(kind, x):
            said[i] = x
            gate.wait()
            a, b, c = said
            gate.wait()
            dx, dy = (each(lambda p, q: q - p, a, k) for k in (b, c))
            return {1: dx, 2: dy, 3: each(lambda p, q: abs(p) + abs(q), dx, dy)}[kind]
        try:
            got[i] = run(slope=slope, **givens[i])
        except threading.BrokenBarrierError:
            pass
        except Exception as e:      # said by the caller's own thread, below
            wrong.append(e)
            gate.abort()
    lanes = [threading.Thread(target=lane, args=(i,)) for i in range(3)]
    for x in lanes:
        x.start()
    for x in lanes:
        x.join()
    if wrong:
        raise wrong[0]
    if None in got:
        raise ValueError('the three pixels went different ways')
    return got


class Cloth:
    """A picture in place of the real one: smooth, and another one in each layer."""
    size = (448, 256)

    def __init__(self, layers=0):
        self.layers = layers

    def layer(self, n, u, v):
        return V(0.5 + 0.3 * math.sin(2 * math.pi * (u + k * 0.13) + n) * math.cos(2 * math.pi * (v - k * 0.21)) for k in range(4))

    def at(self, uv):
        return self.layer(0, *uv)

    def SampleLevel(self, _, uv, lod):      # a strip of layers one over the other (web_photos.py)
        n = math.floor(uv.v[1] * self.layers) if self.layers else 0
        return self.layer(n, uv.v[0], uv.v[1] * self.layers - n if self.layers else uv.v[1])

    def SampleGrad(self, _, uv, *__):
        return self.at(uv)


def blend(corners, key, side, w):
    """What a pixel is given of its three corners."""
    a = [c[side][key] for c in corners]
    return None if a[0] is None else [sum(x[i] * k for x, k in zip(a, w)) for i in range(len(a[0]))]


def unlike(a, b):
    """How far two results lie from one another, as the greatest of their differences."""
    return max(abs(x - y) for p, q in zip(a, b) for x, y in zip(*(list(v) if isinstance(v, V) else [v] for v in (p, q))))


class Eye:
    """Where a picture is taken from and where a pixel of it lies on a triangle."""
    def __init__(self, at, aim):
        self.at, d = at, [b - a for a, b in zip(at, aim)]
        back = WORKS['normalize'](V(-x for x in d))
        right = WORKS['normalize'](WORKS['cross'](V((0, 1, 0)), back))
        self.axes = [right, WORKS['cross'](back, right), back]
        self.view = Matrix([[a.v[i] for a in self.axes] for i in range(3)])      # column i: the town's axis i as the eye has it

    def town(self, v):
        return V(sum(a.v[i] * x for a, x in zip(self.axes, v)) for i in range(3))


def three(w, px):
    """A place on a triangle and its two neighbours, `px` of the triangle apart."""
    return [w, (w[0] - px, w[1] + px, w[2]), (w[0] - px, w[1], w[2] + px)]
