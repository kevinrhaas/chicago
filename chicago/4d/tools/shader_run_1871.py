"""Runs a shader's text by hand, in the browser's language (GLSL) or in Unreal's (HLSL), so that a test can hold what one gives against the other.

Only what the web's material patches and web_patches.py use is known, and each language knows its own words only: `mix` in
HLSL, a name that was never declared or a three-number colour put where two belong is an error here as it is to a compiler.

A derivative needs neighbours. Three points are run, a pixel, the one to its right and the one above it, again and again
until what each derivative sees no longer changes; HLSL counts its rows downward, so its `ddy` has the other sign.

One of three that do this, each for the texts of its own year: this one for 1871 and 1904, shader_run_1933.py, and
shader_run_1893.py beside the surfaces in renderers/unreal/web_slice.
"""
import importlib
import json
import math
import re
import sys
from unittest import mock

WORDS = {
    'glsl': {'float': 1, 'int': 1, 'bool': 1, 'vec2': 2, 'vec3': 3, 'vec4': 4, 'ivec2': 2, 'mat2': 'm2', 'mat3': 'm3', 'mat4': 'm4', 'sampler2D': 0, 'sampler2DArray': 0, 'void': None},
    'hlsl': {'float': 1, 'int': 1, 'bool': 1, 'float2': 2, 'float3': 3, 'float4': 4, 'float2x2': 'm2', 'float3x3': 'm3', 'Texture2D': 0, 'SamplerState': 0, 'void': None}}
BEFORE = {'const', 'static', 'in', 'out', 'inout', 'uniform', 'varying', 'attribute', 'flat', 'highp', 'mediump', 'lowp'}
TOKEN = re.compile(r'\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)[fu]?|([A-Za-z_]\w*)|(\+\+|--|&&|\|\||[-+*/<>=!]=|[-+*/%<>=!?:;,.(){}\[\]]))')
ORDER = [('||',), ('&&',), ('==', '!='), ('<', '>', '<=', '>='), ('+', '-'), ('*', '/', '%')]


class Mat(tuple):
    """GLSL's columns, HLSL's rows."""


class Gone(Exception):
    """`discard`."""


class Jump(Exception):
    """break, continue and return."""
    def __init__(self, kind, value=None):
        self.kind, self.value = kind, value


def bare(text, defined=()):
    """Without remarks, #defines and the lines an #if leaves out."""
    text, out, on, short, made = re.sub(r'//[^\n]*|/\*.*?\*/', '', text, flags=re.S), [], [], {}, []
    for line in text.split('\n'):
        m = re.match(r'\s*#\s*(\w+)\s*(.*)', line)
        if not m:
            if all(x[-1] for x in on):
                out.append(line)
            continue
        kind, rest = m[1], m[2].strip()
        if kind in ('if', 'elif', 'ifdef', 'ifndef'):
            asked = {'ifdef': f'defined({rest})', 'ifndef': f'!defined({rest})'}.get(kind, rest)
            asked = re.sub(r'defined\s*\(\s*(\w+)\s*\)', lambda d: str(d[1] in defined), asked)
            asked = re.sub(r'\b(?!True|False)[A-Za-z_]\w*', '0', asked).replace('&&', ' and ').replace('||', ' or ').replace('!', ' not ')
            yes = bool(eval(asked.strip(), {'__builtins__': {}}))
            if kind == 'elif':
                on[-1].append(yes and not any(on[-1]))
            else:
                on.append([yes])
        elif kind == 'else':
            on[-1].append(not any(on[-1]))
        elif kind == 'endif':
            on.pop()
        elif kind == 'define' and re.match(r'\w+\(\w+\)', rest):
            made.append(re.match(r'(\w+)\((\w+)\)\s*(.*)', rest).groups())
        elif kind == 'define' and all(x[-1] for x in on):
            short.update([rest.split(None, 1) if ' ' in rest else (rest, '')])
    text = re.sub(r'\b\w+\b', lambda m: short.get(m[0], m[0]), '\n'.join(out))
    for name, by, says in reversed(made):      # one that is made of another stands after it
        while m := re.search(rf'\b{name}\s*\(', text):
            end, depth = m.end(), 1
            while depth:
                depth += {'(': 1, ')': -1}.get(text[end], 0)
                end += 1
            text = text[:m.start()] + '(' + re.sub(rf'\b{by}\b', lambda _: '(' + text[m.end():end - 1] + ')', says) + ')' + text[end:]
    return text


def each(f, *v):
    n = max(len(x) if isinstance(x, tuple) else 1 for x in v)
    if n == 1 and not any(isinstance(x, tuple) for x in v):
        return f(*v)
    if any(isinstance(x, tuple) and len(x) != n for x in v):
        raise TypeError('numbers of different lengths')
    return tuple(f(*(x[i] if isinstance(x, tuple) else x for x in v)) for i in range(n))


def dot(a, b):
    c = DOES['*'](a, b)
    return sum(c) if isinstance(c, tuple) else c


def unit(a):
    size = math.sqrt(dot(a, a))      # nought in the first round, before a slope is known
    return each(lambda x: x / size if size else 0.0, a)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def smooth(a, b, x):
    if a == b:      # the languages leave it open; a graphics card says this
        return float(x > a)
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def through(m, v):
    """GLSL's m * v and HLSL's mul(v, m)."""
    return tuple(sum(m[k][i] * v[k] for k in range(len(m))) for i in range(len(m[0])))


def on(f):
    return lambda *a: each(f, *a)


def half(x):
    return math.floor(x + .5)


SHARED = {
    **{k: on(getattr(math, k)) for k in ('sin', 'cos', 'tan', 'floor', 'ceil', 'exp', 'asin', 'acos', 'sqrt')}, 'abs': on(abs), 'min': on(min), 'max': on(max), 'exp2': on(lambda x: 2.0 ** x), 'log2': on(math.log2), 'log': on(math.log),
    'pow': on(lambda a, b: a ** b), 'sign': on(lambda x: (x > 0) - (x < 0) + 0.0), 'clamp': on(lambda x, a, b: min(b, max(a, x))), 'step': on(lambda e, x: float(x >= e)), 'smoothstep': on(smooth), 'radians': on(math.radians), 'degrees': on(math.degrees),
    'dot': dot, 'cross': cross, 'normalize': unit, 'length': lambda a: math.sqrt(dot(a, a)), 'distance': lambda a, b: math.sqrt(sum(x * x for x in each(lambda p, q: p - q, a, b))), 'reflect': lambda i, n: each(lambda a, b: a - 2 * dot(n, i) * b, i, n)}
ONLY = {
    'glsl': {'mix': on(lambda a, b, t: a * (1 - t) + b * t), 'fract': on(lambda x: x - math.floor(x)), 'mod': on(lambda a, b: a - b * math.floor(a / b)), 'atan': on(lambda a, b=None: math.atan(a) if b is None else math.atan2(a, b)), 'inversesqrt': on(lambda x: 1 / math.sqrt(x)),
             'saturate': on(lambda x: min(1.0, max(0.0, x)))},      # three.js says it itself, in its <common>
    'hlsl': {'lerp': on(lambda a, b, t: a * (1 - t) + b * t), 'frac': on(lambda x: x - math.floor(x)), 'fmod': on(math.fmod), 'atan': on(math.atan), 'atan2': on(math.atan2), 'saturate': on(lambda x: min(1.0, max(0.0, x))), 'round': on(half), 'any': lambda a: any(a), 'all': lambda a: all(a),
             'mul': lambda a, b: tuple(dot(r, b) for r in a) if isinstance(a, Mat) else through(b, a), 'rsqrt': on(lambda x: 1 / math.sqrt(x)), 'log10': on(math.log10),
             'UnpackNormalMap': lambda c: tuple(x * 2 - 1 for x in c[:3]) + (1.0,)}}
DOES = {'+': on(lambda a, b: a + b), '-': on(lambda a, b: a - b), '*': on(lambda a, b: a * b), '/': on(lambda a, b: int(a / b) if type(a) is int and type(b) is int else a / b if b else math.copysign(math.inf, a) if a else math.nan), '%': on(math.fmod),
        '<': on(lambda a, b: a < b), '>': on(lambda a, b: a > b), '<=': on(lambda a, b: a <= b), '>=': on(lambda a, b: a >= b), '==': on(lambda a, b: a == b), '!=': on(lambda a, b: a != b)}


class Shader:
    """A text that can be run. `names`: what stands before it starts, {name: type}. `picture(name, at, across, up)` answers a look at a picture."""

    def __init__(self, text, lang, names, picture, known=None):
        self.lang, self.types, self.picture, self.known = lang, WORDS[lang], picture, {**SHARED, **ONLY[lang], **(known or {})}
        self.t = [next(x for x in m.groups() if x is not None) for m in TOKEN.finditer(text)]
        if left := re.sub(r'\s', '', TOKEN.sub('', text)):
            raise SyntaxError(f'does not know {left[:40]}')
        self.i, self.n, self.functions, self.structs, self.scopes = 0, 0, {}, {}, [{}]
        self.names = {k: self.say(k, v) for k, v in names.items()}
        self.body = []
        while self.i < len(self.t):
            self.body.append(self.top())

    # --- Reading ---
    def see(self, *w):
        return self.i < len(self.t) and self.t[self.i] in w

    def take(self, *w):
        x = self.t[self.i]
        if w and x not in w:
            raise SyntaxError(f"{' or '.join(w)} expected before {' '.join(self.t[self.i:self.i + 8])}")
        self.i += 1
        return x

    def say(self, name, kind, size=None):
        self.n += 1
        self.scopes[-1][name] = (self.n, kind, size)
        return self.scopes[-1][name]

    def find(self, name):
        for s in reversed(self.scopes):
            if name in s:
                return s[name]
        raise NameError(f'{name} is not declared')

    def top(self):
        if self.see('struct'):
            self.take()
            self.structs[self.take()] = True
            self.take('{')
            inside = []
            while not self.see('}'):
                inside.append(self.top())
            self.take('}')
            self.take(';')
            return lambda e: [f(e) for f in inside]
        k = self.i
        while self.t[k] in BEFORE:
            k += 1
        if self.t[k] in self.types and self.t[k + 2] == '(' and self.t[k + 1] not in self.types:
            self.i = k + 1
            return self.function(self.t[k])
        return self.statement()

    def function(self, gives):
        name = self.take()
        self.take('(')
        self.scopes.append({})
        params = []
        while not self.see(')'):
            way = set()
            while self.see(*BEFORE):
                way.add(self.take())
            kind = self.types[self.take(*self.types)]
            params.append((self.say(self.take(), kind), bool(way & {'out', 'inout'}), 'out' in way))
            if self.see(','):
                self.take()
        self.take(')')
        row = [params, None, self.types[gives]]
        self.functions.setdefault(name, []).append(row)      # said before its body, as a struct's may call one another
        row[1] = self.block()
        self.scopes.pop()
        return lambda e: None

    def block(self):
        self.take('{')
        self.scopes.append({})
        rows = []
        while not self.see('}'):
            rows.append(self.statement())
        self.take('}')
        self.scopes.pop()

        def run(e):
            for r in rows:
                r(e)
        return run

    def statement(self):
        if self.see('{'):
            return self.block()
        if self.see(';'):
            self.take()
            return lambda e: None
        if self.see('if'):
            self.take()
            self.take('(')
            asked = self.whole()
            self.take(')')
            yes, no = self.statement(), None
            if self.see('else'):
                self.take()
                no = self.statement()
            return lambda e: yes(e) if asked(e) else no(e) if no else None
        if self.see('for', 'while'):
            return self.loop()
        if self.see('return'):
            self.take()
            v = None if self.see(';') else self.whole()
            self.take(';')

            def back(e):
                raise Jump('return', v(e) if v else None)
            return back
        if self.see('discard', 'break', 'continue'):
            kind = self.take()
            self.take(';')
            if kind == 'discard' and self.lang == 'hlsl':
                raise NameError('discard is not for a material')

            def jump(e):
                raise Gone if kind == 'discard' else Jump(kind)
            return jump
        v = self.declared() if self.see(*BEFORE, *self.types) and self.t[self.i + 1] != '(' else self.structs.get(self.t[self.i]) and self.made() or self.whole()
        self.take(';')
        return v

    def made(self):
        kind = self.take()
        name = self.take()
        self.say(name, kind)
        return lambda e: None

    def declared(self):
        while self.see(*BEFORE):
            self.take()
        kind, rows = self.types[self.take(*self.types)], []
        while True:
            name, size, v = self.take(), None, None
            if self.see('['):
                self.take()
                size = int(self.take())
                self.take(']')
            if self.see('='):
                self.take()
                if size:
                    shut = '}' if self.see('{') else ')'
                    while not self.see('(', '{'):
                        self.take()
                    self.take()
                    v = self.listed(shut)
                else:
                    v = self.one()
            slot = self.say(name, kind, size)
            rows.append((slot, v))
            if not self.see(','):
                break
            self.take()

        def run(e):
            for (n, kind, size), v in rows:
                if size:
                    e[n] = [fit(x(e), kind) for x in v] if v else [None] * size
                elif v:
                    e[n] = fit(v(e), kind)
                elif kind:
                    e.setdefault(n, None)
        return run

    def loop(self):
        self.scopes.append({})
        first, after = (lambda e: None), (lambda e: None)
        if self.take() == 'for':
            self.take('(')
            first = self.statement()
            asked = self.whole()
            self.take(';')
            after = self.whole()
        else:
            self.take('(')
            asked = self.whole()
        self.take(')')
        body = self.statement()
        self.scopes.pop()

        def run(e):
            first(e)
            while asked(e):
                try:
                    body(e)
                except Jump as j:
                    if j.kind == 'break':
                        return
                    if j.kind == 'return':
                        raise
                after(e)
        return run

    def listed(self, shut):
        got = []
        while not self.see(shut):
            got.append(self.one())
            if self.see(','):
                self.take()
        self.take(shut)
        return got

    def whole(self):
        v = self.one()
        while self.see(','):
            self.take()
            a, b = v, self.one()
            v = (lambda a, b: lambda e: (a(e), b(e))[1])(a, b)
        return v

    def one(self):
        at = self.i
        v = self.choice()
        if not self.see('=', '+=', '-=', '*=', '/='):
            return v
        put, how = getattr(v, 'put', None), self.take()[0]
        if not put:
            raise SyntaxError(f"cannot be given a value: {' '.join(self.t[at:self.i])}")
        w = self.one()

        def run(e):
            x = w(e)
            x = x if how == '=' else self.does(how, v(e), x)
            put(e, x)
            return x
        return run

    def choice(self):
        v = self.sums(0)
        if not self.see('?'):
            return v
        self.take()
        a = self.one()
        self.take(':')
        b = self.one()
        return lambda e: a(e) if v(e) else b(e)

    def does(self, how, a, b):
        if isinstance(a, Mat) or isinstance(b, Mat):
            if self.lang != 'glsl' or how != '*':
                raise TypeError('a matrix is multiplied with mul() in HLSL')
            if isinstance(a, Mat) and isinstance(b, Mat):
                return Mat(through(a, c) for c in b)
            if isinstance(b, Mat) and not isinstance(a, tuple) or isinstance(a, Mat) and not isinstance(b, tuple):
                raise TypeError('a matrix times one number')
            return through(a, b) if isinstance(a, Mat) else tuple(dot(a, c) for c in b)
        return DOES[how](a, b)

    def sums(self, k):
        if k == len(ORDER):
            return self.sign()
        v = self.sums(k + 1)
        while self.see(*ORDER[k]):
            how, a, b = self.take(), v, self.sums(k + 1)
            v = (lambda a, b: lambda e: a(e) or b(e))(a, b) if how == '||' else (lambda a, b: lambda e: a(e) and b(e))(a, b) if how == '&&' else (lambda h, a, b: lambda e: self.does(h, a(e), b(e)))(how, a, b)
        return v

    def sign(self):
        if self.see('-', '+', '!'):
            how, v = self.take(), self.sign()
            return (lambda e: each(lambda x: -x, v(e))) if how == '-' else v if how == '+' else lambda e: not v(e)
        if self.see('(') and self.t[self.i + 1] in self.types and self.t[self.i + 2] == ')':
            if self.lang == 'glsl':
                raise SyntaxError('GLSL has no such cast')
            self.take()
            kind = self.types[self.take()]
            self.take(')')
            v = self.sign()
            return lambda e: fit(v(e), kind)
        if self.see('++', '--'):
            how, v = self.take(), self.sign()
            return lambda e: v.put(e, v(e) + (1 if how == '++' else -1))
        return self.after(self.thing())

    def thing(self):
        x = self.take()
        if x == '(':
            v = self.whole()
            self.take(')')
            return lambda e: v(e)
        if x[0].isdigit() or x[0] == '.':
            n = float(x) if re.search(r'[.eE]', x) else int(x)
            return lambda e: n
        if x in ('true', 'false'):
            return lambda e: x == 'true'
        if self.see('('):
            self.take()
            return self.call(x, self.listed(')'))
        n, kind, size = self.find(x)

        def get(e):
            if (v := e.get(n)) is None:
                raise ValueError(f'{x} has no value yet')
            return v
        get.put = lambda e, v: e.__setitem__(n, v if size else fit(v, kind))
        get.name, get.kind = x, kind
        if kind == 0:
            return named(lambda e: e.get(n, x), x)
        return get

    def after(self, v):
        while True:
            if self.see('['):
                self.take()
                at = self.whole()
                self.take(']')
                v = self.item(v, at)
            elif self.see('.'):
                self.take()
                name = self.take()
                if self.see('('):
                    self.take()
                    v = self.look(v, name, self.listed(')')) if name.startswith('Sample') else self.call(name, self.listed(')'))
                else:
                    v = self.part(v, name)
            elif self.see('++', '--'):
                more, was = 1 if self.take() == '++' else -1, v

                def v(e, was=was, more=more):
                    x = was(e)
                    was.put(e, x + more)
                    return x
            else:
                return v

    def item(self, v, at):
        def get(e):
            return v(e)[int(at(e))]

        def put(e, x):
            row = list(v(e))
            row[int(at(e))] = x
            v.put(e, row if isinstance(v(e), list) else type(v(e))(row))
        get.put = put
        return get

    def part(self, v, name):
        ways = next((s for s in ('xyzw', 'rgba', 'stpq') if set(name) <= set(s)), None)
        if not ways:
            raise SyntaxError(f'does not know .{name}')
        k = [ways.index(c) for c in name]

        def get(e):
            x = v(e)
            x = x if isinstance(x, tuple) else (x,)
            return x[k[0]] if len(k) == 1 else tuple(x[i] for i in k)

        def put(e, x):
            row = list(v(e))
            for i, q in enumerate(k):
                row[q] = x[i] if isinstance(x, tuple) else x
            v.put(e, tuple(row))
        get.put = put
        return get

    def call(self, name, args):
        types = self.types
        if name in types:
            kind = types[name]

            def make(e):
                v = [a(e) for a in args]
                flat = [x for a in v for x in (a if isinstance(a, tuple) and not isinstance(a, Mat) else (a,))]
                if kind == 1:
                    return {'float': float, 'int': int, 'bool': bool}[name](flat[0])
                if str(kind)[0] == 'm':
                    n = int(kind[1])
                    if isinstance(v[0], Mat):
                        return Mat(r[:n] for r in v[0][:n])
                    if len(flat) != n * n:
                        raise TypeError(f'{name} of {len(flat)} numbers')
                    return Mat(tuple(flat[i * n:i * n + n]) for i in range(n))
                if len(flat) == 1 and self.lang == 'glsl':
                    flat = flat * kind
                if len(flat) != kind and not (self.lang == 'glsl' and len(v) == 1 and len(flat) > kind):
                    raise TypeError(f'{name} of {len(flat)} numbers')
                return tuple(float(x) for x in flat[:kind])
            return make
        if name in ('dFdx', 'dFdy', 'fwidth') and self.lang == 'glsl' or name in ('ddx', 'ddy', 'fwidth') and self.lang == 'hlsl':
            return self.slope(name, args[0])
        if name in ('texture2D', 'texture', 'textureGrad') and self.lang == 'glsl':
            at = args[1]
            ways = args[2:4] if name == 'textureGrad' else [self.slope('dFdx', at), self.slope('dFdy', at)]
            return lambda e: self.picture(args[0](e), at(e), ways[0](e), ways[1](e))
        if name in self.known and name not in self.functions or name in ('strip',):
            f = self.known[name]
            return lambda e: f(*(a(e) for a in args))

        def run(e):
            rows = self.functions.get(name)
            if not rows:
                raise NameError(f'{name}() is not known')
            filled = [any(len(r[0]) == len(args) and r[0][i][2] for r in rows) for i in range(len(args))]      # what it is to fill in may have no value yet
            v = [None if f else a(e) for a, f in zip(args, filled)]
            n = [len(x) if isinstance(x, tuple) else 1 if isinstance(x, (int, float)) else 0 for x in v]
            fits = [r for r in rows if len(r[0]) == len(v) and all(p[0][1] in (k, 0) or p[2] for p, k in zip(r[0], n))]
            if not fits:
                raise TypeError(f'{name}() is given {n}')
            params, body, gives = fits[0]
            for (slot, by, _), x in zip(params, v):
                e[slot[0]] = x if slot[1] == 0 or x is None else fit(x, slot[1])
            got = None
            try:
                body(e)
            except Jump as j:
                got = j.value
            for (slot, by, _), a in zip(params, args):
                if by:
                    a.put(e, e[slot[0]])
            return got if gives is None else fit(got, gives)
        return run

    def look(self, v, name, args):
        """Texture2D.SampleGrad(sampler, at, across, down) and .SampleLevel(sampler, at, 0)."""
        if name == 'SampleGrad':
            return lambda e: self.picture(v(e), *(a(e) for a in args[1:4]))
        if name == 'SampleLevel':
            return lambda e: self.picture(v(e), args[1](e), None, None)
        raise NameError(f'{name} takes its copy from the screen, which a surface here says itself')

    def slope(self, name, v):
        """What the two neighbours had at the same call, one round before."""
        def run(e):
            x, k = v(e), e['calls']
            e['calls'] += 1
            e['seen'].append(x)
            right, up = ((e['had'][i][k] if k < len(e['had'][i]) else x) for i in (1, 2))
            me = e['had'][0][k] if k < len(e['had'][0]) else x
            if any(isinstance(w, tuple) != isinstance(x, tuple) for w in (me, right, up)):
                me = right = up = x
            a, b = DOES['-'](right, me), DOES['-'](up, me)
            return each(lambda p, q: abs(p) + abs(q), a, b) if name == 'fwidth' else a if name in ('dFdx', 'ddx') else each(lambda q: -q, b) if name == 'ddy' else b
        return run

    # --- Running ---
    def run(self, three, give, rounds=7):
        """`three`: the values before it starts at the pixel, right of it and above it, {name: value}. `give`: the names asked for at the end.
        The pixel's own: ({name: value}, what it returned); `GONE` where it is left out."""
        ask, had = {k: self.find(k)[0] for k in give}, [[], [], []]
        for _ in range(rounds):
            seen, got = [], []
            for values in three:
                e = {self.names[k][0]: v if self.names[k][1] == 0 or isinstance(v, list) else fit(v, self.names[k][1]) for k, v in values.items() if k in self.names}
                e.update(calls=0, seen=[], had=had)
                back, gone = None, False
                try:
                    for s in self.body:
                        s(e)
                except Jump as j:
                    back = j.value
                except Gone:
                    gone = True
                got.append(({**{k: e.get(n) for k, n in ask.items()}, 'GONE': gone}, back))
                seen.append(e['seen'])
            if seen == had:
                break
            had = seen
        return got[0]


def named(f, x):
    f.name = x
    return f


def fit(v, kind):
    """A value as a declared kind takes it: one number fills them all, more than fit is an error."""
    if isinstance(v, Mat) or isinstance(kind, str) or kind in (0, None):
        return v
    if kind == 1:
        if isinstance(v, tuple):
            raise TypeError(f'{len(v)} numbers where one belongs')
        return v
    if not isinstance(v, tuple):
        return (float(v),) * kind
    if len(v) != kind:
        raise TypeError(f'{len(v)} numbers where {kind} belong')
    return v


# --- One of web_patches.py's surfaces, as the browser draws it and as Unreal does ------------------------------------------
GIVEN = {'position': 'vec3', 'normal': 'vec3', 'objectNormal': 'vec3', 'transformed': 'vec3', 'vMapUv': 'vec2', 'vNormalMapUv': 'vec2', 'vColor': 'vec4', 'diffuseColor': 'vec4', 'vViewPosition': 'vec3', 'vNormal': 'vec3', 'cameraPosition': 'vec3',
         'modelMatrix': 'mat4', 'viewMatrix': 'mat4', 'normalMatrix': 'mat3', 'roughness': 'float', 'gl_FrontFacing': 'bool', 'normalScale': 'vec2', 'map': 'sampler2D', 'normalMap': 'sampler2D', 'totalEmissiveRadiance': 'vec3', 'outgoingLight': 'vec3'}
FILLED = {'map_fragment': '#ifdef USE_MAP\ndiffuseColor *= texture2D(map, vMapUv);\n#endif', 'color_fragment': '#ifdef USE_COLOR\ndiffuseColor.rgb *= vColor.rgb;\n#endif', 'roughnessmap_fragment': 'float roughnessFactor = roughness;'}
SIZES = {1: 'float', 2: 'vec2', 3: 'vec3', 4: 'vec4'}


def chunk(three, name):
    """A piece of three.js's own shader, out of its file."""
    return json.loads(re.search(rf'^var {name} = (".*");$', three, re.M)[1])


def browser(s, three, whole, picture):
    """A surface's text from patches.json between the pieces three.js puts round it: a Shader."""
    names, heads = {k: WORDS['glsl'][v] for k, v in GIVEN.items()}, ''
    for part in ('vertex', 'fragment'):
        t = re.sub(r'//[^\n]*|/\*.*?\*/', '', s[part]['head'], flags=re.S)
        for kind, those in re.findall(r'\b(?:uniform|varying|attribute)\s+(?:(?:flat|highp|mediump|lowp)\s+)*(\w+)\s+([^;]+);', t):
            names.update({re.sub(r'\[.*', '', x.strip()): WORDS['glsl'][kind] for x in those.split(',')})
        heads += re.sub(r'\b(?:uniform|varying|attribute|precision)\b[^;]*;', '', t) + '\n'
    bend = '#ifdef USE_NORMALMAP_OBJECTSPACE'
    fragment = s['fragment']['main'].replace(bend, chunk(three, 'normal_fragment_begin') + '\n' + bend, 1)
    if bend not in fragment:
        raise ValueError('does not know where three.js bends the face now')
    body = re.sub(r'#include <(\w+)>', lambda m: FILLED.get(m[1], ''), '{\n' + s['vertex']['main'] + '\n}\n{\n' + fragment + '\nSEEN = diffuseColor; BENT = normal; ROUGH = roughnessFactor; LIGHT = outgoingLight;\n' + ('AO = cwAo;\n' if 'cwAo' in fragment else '') + '}')
    frame = re.sub(r'uniform [^;]*;', '', chunk(three, 'normalmap_pars_fragment'))
    numbers = '\n'.join(re.findall(r'^#define \w+ [\d.e-]+$', chunk(three, 'common'), re.M))
    text = numbers + '\n' + re.sub(r'#include <\w+>', '', frame + '\n' + heads) + 'vec4 SEEN; vec3 BENT, LIGHT; float ROUGH, AO = 1.0;\n' + body
    return Shader(bare(text, {'USE_MAP', 'USE_COLOR', 'STANDARD', 'DOUBLE_SIDED', *(('USE_NORMALMAP', 'USE_NORMALMAP_TANGENTSPACE') if whole else ())}), 'glsl', names, picture)


def engine(got, picture, strip):
    """The same surface out of web_patches.surface(), as the node of a material: a Shader."""
    names = {'Colour': 3, 'Own': 3, 'UV': 2, 'P': 3, 'Near': 3, 'N': 3, 'Side': 1, 'Rough': 1, 'Second': 2, 'Bend': 2, 'Lie': 3, 'Smooth': 1, 'Sky': 1, 'Keep': 1, 'Shine': 1, 'GameTime': 1}
    names.update({x: 0 for k in (*got['pins'], *got['takes']) for x in (k, k + 'Sampler')})
    return Shader(bare(got['code'].replace('View.GameTime', 'GameTime')), 'hlsl', names, picture, {'strip': strip})


def painted(name, u, v, turns, wraps):
    """A made-up picture, smooth and different for every name: what its file holds at (u, v), counted down from its top row."""
    k = sum(ord(c) * (i % 5 + 1) for i, c in enumerate(name)) % 97
    u, v = (u, v) if wraps else (min(1.0, max(0.0, u)), min(1.0, max(0.0, v)))
    a, b = math.tau * u, math.tau * v
    return tuple(0.5 + 0.28 * math.sin(a * (1 + (k + i) % 3) + k + 1.7 * i) + 0.2 * math.cos(b * (1 + (k + 2 * i) % 2) - a + 0.9 * k + 2.3 * i) for i in range(4))


class Graph:
    """The nodes tile_patches.surface() puts down for a surface, which can be asked what they come to. Stands in for the engine's own graph."""
    CLASSES = {'WorldPosition': 'P', 'VertexNormalWS': 'N', 'TwoSidedSign': 'Side'}      # what a pixel brings

    def __init__(self, surface):
        """`surface`: what web_patches.surface() made. tile_patches.py is read afresh with this in the place of `unreal`."""
        u = mock.MagicMock()
        u.LinearColor = lambda *v: tuple(map(float, v))
        u.CustomOutput = Node
        self.ends, self.shaders = {}, {}
        u.MaterialEditingLibrary.connect_material_property = lambda e, out, prop: self.ends.__setitem__(prop, (e, out))
        with mock.patch.dict(sys.modules, unreal=u):
            sys.modules.pop('tile_patches', None)
            self.patches = importlib.import_module('tile_patches')
            sys.modules.pop('tile_patches')
        self.prop, self.placed = u.MaterialProperty, {}
        pins = {p: p for p in surface['pins']}
        factor, colour = self.node('VectorParameter', parameter_name='BaseColorFactor', default_value=(1.0,) * 4), self.node('VertexColor')
        own = self.times(colour, '', self.node('PerInstanceCustomData3Vector'), '')
        self.patches.surface(mock.MagicMock(), surface, pins, {'white': 'white', 'white_linear': 'white', 'flat': 'flat'}, self.node, self.join, self.custom, self.times, self.picture, self.placed, factor, own)
        self.main = next(e for e, out in self.ends.values() if e['class'] == 'Custom' and e.get('code') == surface['code'])

    def node(self, cls, x=0, y=0, **props):
        return Node({'class': cls, 'in': {}, **props})

    def join(self, a, out, b, pin):
        b['in'][pin] = (a, out)

    def times(self, a, ao, b, bo, x=0, y=0):
        e = self.node('Multiply')
        self.join(a, ao, e, 'A')
        self.join(b, bo, e, 'B')
        return e

    def custom(self, code, x, y, out, **pins):
        e = self.node('Custom', code=code, output_type=out)
        for k, (a, o) in pins.items():
            self.join(a, o, e, k)
        return e

    def picture(self, param, default, sampler, y, at=None, second=False):
        self.placed[param] = self.node('TextureCoordinate', coordinate_index=0)
        return self.node('TextureSampleParameter2D', parameter_name=param)

    def value(self, e, out, px):
        """What a node gives at a pixel. `px`: P, Near, N, Side, UV, Second, Vertex (the corner's four numbers), set (the instance's numbers by name), look(picture, at)."""
        ask, cls, name = (lambda pin: self.value(*e['in'][pin], px)), e['class'], e.get('parameter_name')
        if cls in self.CLASSES:
            return px['Near'] if 'world_position_shader_offset' in e else px[self.CLASSES[cls]]
        if cls in ('TruncateLWC', 'TransformPosition', 'Transform'):      # a building at the town's nought, not turned
            return ask('')
        if cls == 'Multiply':
            return DOES['*'](ask('A'), ask('B'))
        if cls == 'LinearInterpolate':
            return ONLY['hlsl']['lerp'](ask('A'), ask('B'), ask('Alpha'))
        if cls == 'Constant':
            return e['r']
        if cls == 'TextureCoordinate':
            return px['Second'] if e.get('coordinate_index') else px['UV']
        if cls == 'ComponentMask':
            return ask('')
        if cls == 'Custom':
            values = {k: self.value(*v, px) for k, v in e['in'].items()}
            s = self.shaders.setdefault(id(e), Shader(bare(e['code']), 'hlsl', {k: len(v) if isinstance(v, tuple) else 1 for k, v in values.items()}, None))
            return fit(s.run([values] * 3, ())[1], int(e['output_type'][-1]))
        four = {'VertexColor': lambda: px['Vertex'], 'PerInstanceCustomData3Vector': lambda: (1.0,) * 4, 'VectorParameter': lambda: px['set'].get(name, e['default_value']), 'Constant3Vector': lambda: e['constant'],
                'TextureSampleParameter2D': lambda: px['look'](name, px['UV'])}
        if cls in four:
            v = four[cls]()
            return v if out == 'RGBA' else v['RGBA'.index(out)] if len(out) == 1 else v[:3]
        if cls in ('TextureObject', 'TextureObjectParameter'):
            return e.get('texture') if cls == 'TextureObject' else name
        if cls == 'ScalarParameter':
            return px['set'].get(name, e['default_value'])
        raise NameError(f'a {cls} is not known here')

    def given(self, px):
        """What the surface's own node is handed at a pixel."""
        got = {k: self.value(*v, px) for k, v in self.main['in'].items()}
        return {**got, **{k + 'Sampler': 0 for k, v in got.items() if isinstance(v, str)}}


class Node(dict):
    """A node: its settings, and what stands at each of its pins under `in`."""
    def set_editor_property(self, k, v):
        self[k] = v


class Both:
    """Runs a surface in both languages at one place of a face and says what each makes of it."""

    def __init__(self, s, pictures, got, three, scale=(0.8, -0.8)):
        """`s` and `pictures` from patches.json, `got` what web_patches.surface() made of them, `three` the text of three.js, `scale` the web material's normalScale."""
        self.s, self.got, self.pictures, self.scale, self.graph = s, got, pictures, scale, Graph(got)
        self.web = browser(s, three, got['whole'], self.web_look)
        self.unreal = engine(got, self.unreal_look, self.strip)
        self.pin = {'Web' + ''.join(w.capitalize() for w in re.split(r'\W|_', k)): k for k in pictures}

    def web_look(self, name, at, across, up):
        if name == 'strip':
            return painted(f'strip{round(at[2])}', at[0], at[1], True, True)
        p = self.pictures.get(name, {'wrap': True})
        return painted(name, at[0], -at[1] if p.get('flip') else at[1], True, p.get('wrap'))      # three.js turns a picture of a file over as it loads it

    def unreal_look(self, name, at, across=None, up=None):
        name = self.pin.get(name, {'BaseColorTexture': 'map', 'NormalTexture': 'normalMap'}.get(name, name))
        p = self.pictures.get(name, {'wrap': True})
        c = painted(name, *at, True, p.get('wrap'))
        return (c[0], 1 - c[1], c[2], 1.0) if name == 'normalMap' else (1.0,) * 4 if name in ('MetallicRoughnessTexture', 'OcclusionTexture') else c      # the engine turns a glTF's green round

    def strip(self, name, sampler, at, layer, across, up, more):
        return painted(f'strip{round(layer)}', *at, True, True)

    def at(self, place, normal, eye, uv, own=(0.5, 0.5, 0.5), vertex=None, more=None, colour=(0.55, 0.4, 0.3), rough=0.8, second=(0.0, 0.0), side=1.0, step=0.004, metre=0.25, time=0.0):
        """`place`, `normal`, `eye` in the web's metres. A pixel is `step` metres across; the picture runs `metre` of itself to a metre.
        `own` is the corner's colour as the web has it, `vertex` as the export writes it, `more` the numbers set on the material. What both say: {seen, bent, rough, sky, kept}."""
        n = unit(tuple(map(float, normal)))
        right = unit(cross((0.0, 1.0, 0.0), n)) if abs(n[1]) < 0.9 else (1.0, 0.0, 0.0)
        above = cross(n, right)
        m4, m3 = (Mat(tuple(float(i == j) for j in range(k)) for i in range(k)) for k in (4, 3))
        web, unreal = [], []
        for a, b in ((0, 0), (1, 0), (0, 1)):
            p = tuple(x + step * (a * r + b * t) for x, r, t in zip(place, right, above))
            at, near = (uv[0] + a * step * metre, uv[1] - b * step * metre), tuple(x - y for x, y in zip(p, eye))      # a glTF's picture is counted downward
            paint = self.web_look('map', at, None, None)
            laid = tuple(c * k * o for c, k, o in zip(colour, paint, own))
            web.append({'position': p, 'transformed': p, 'objectNormal': n, 'normal': n, 'vNormal': n, 'vMapUv': at, 'vNormalMapUv': at, 'vColor': (*own, 1.0), 'diffuseColor': (*colour, 1.0), 'vViewPosition': tuple(-x for x in near), 'cameraPosition': tuple(map(float, eye)),
                        'modelMatrix': m4, 'viewMatrix': m4, 'normalMatrix': m3, 'roughness': rough, 'gl_FrontFacing': side > 0, 'normalScale': self.scale, 'map': 'map', 'normalMap': 'normalMap', 'totalEmissiveRadiance': (0.0,) * 3, 'outgoingLight': laid,
                        'aFrForm': 0.0, 'aPhoto': second[0], 'aHeap': second, 'roadMM': second[0] * 1000, 'uGustClock': time, 'lotuv': self.lot(p), **{k: tuple(map(float, v)) for k, v in self.s.get('corner', {}).items()},
                        **{k: v['picture'] if isinstance(v, dict) and 'picture' in v else tuple(map(float, v)) if isinstance(v, list) and not isinstance(v[0], list) and not isinstance(self.web.names[k][1], type(None)) and self.web.names[k][1] == len(v) else v
                           for k, v in self.s['uniforms'].items() if k in self.web.names}})
            px = {'P': (p[0] * 100, p[2] * 100, p[1] * 100), 'Near': (near[0] * 100, near[2] * 100, near[1] * 100), 'N': tuple(side * x for x in (n[0], n[2], n[1])), 'Side': side, 'UV': at, 'Second': second, 'Vertex': vertex or (*own, 1.0),
                  'look': self.unreal_look, 'set': {'BaseColorFactor': (*colour, 1.0), 'RoughnessFactor': rough, 'NormalScale': abs(self.scale[0]), **(more or {})}}
            unreal.append({**self.graph.given(px), 'GameTime': time})
        w, _ = self.web.run(web, ('SEEN', 'BENT', 'ROUGH', 'AO', 'LIGHT'))
        e, back = self.unreal.run(unreal, ('Lie', 'Smooth', 'Sky', 'Keep', 'Shine'))
        if w['GONE'] or not e['Keep']:
            return {'kept': (not w['GONE'], e['Keep'] > 0)}
        lie = e['Lie']
        return {'seen': (tuple(max(0.0, x) for x in w['SEEN'][:3]), back), 'bent': (w['BENT'], (lie[0], lie[2], lie[1])), 'rough': (min(1.0, max(0.0, w['ROUGH'])), e['Smooth']), 'sky': (min(1.0, max(0.0, w['AO'])), e['Sky']), 'kept': (True, e['Keep'] > 0), 'light': (w['LIGHT'], back), 'shine': e['Shine']}

    def lot(self, p):
        a, b = self.s.get('a_metre', (0, 0))
        return next(((o['from'][0] + p[0] * a, o['from'][1] + p[2] * b) for o in self.s.get('boxes', ()) if o['box'][0] <= p[0] <= o['box'][2] and o['box'][1] <= p[2] <= o['box'][3]), (-1.0, -1.0))
