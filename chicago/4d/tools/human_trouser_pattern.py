# SPDX-License-Identifier: GPL-3.0-or-later
"""Trousers cut to a pattern, not pushed out from the skin (T-3553).

The shared workwear shell (human_workwear_fit.garment_shell) is the body's own skin moved
outward, so whatever the ease the cloth keeps the groin, the thighs, the kneecaps and the
calves. This builds the garment as cloth hangs instead, in level rows:

  the rise   one tube from the waist to the fork. Each row is the convex outline of the body's
             own section there plus an ease, so it spans the groin and the cleft; each column
             then hangs straight from its fullest point (the concave majorant of its reach down
             the figure), so it does not go in under the belly or the seat.
  the fork   a real crotch seam below the body's own, shared point for point by both legs.
  the legs   two tubes. Each column hangs from the thigh to the hem on a straight line,
             standing off the calf and shoe only where they would come through; `follow` lets a
             close cut go some of the way back in to the leg.

Then the cloth is relaxed near the fork, kept `clear` off the body everywhere, and skinned from
the body points nearest it. Pure Python, no Blender. Dimensions are reconstructed (liberty
L-human-modular-dress-1789), not measured from any garment or picture. Generated geometry CC0-1.0.
"""
from __future__ import annotations
import math

from human_dress_components import need, empty

ARM = ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
LEG = ('thigh', 'calf', 'foot', 'ball')
UV_PER_M = .42   # the shared shell's own texel density, so the weave keeps its scale
PATTERN = 'cut_v1'   # carried to the browser in the mesh's extras: it leaves a cut garment's shape alone
PATTERN_WORN = 'cut_worn_v1'   # shaped over what is under it with the arms down, then carried back to the rest pose


def _smooth(t):
    t = max(0., min(1., t)); return t*t*(3-2*t)


def _hull(points):
    points = sorted(set(points))
    def half(seq):
        h = []
        for p in seq:
            while len(h) > 1 and (h[-1][0]-h[-2][0])*(p[1]-h[-2][1])-(h[-1][1]-h[-2][1])*(p[0]-h[-2][0]) <= 0:
                h.pop()
            h.append(p)
        return h[:-1]
    return half(points)+half(points[::-1])


def _reach(hull, c, d):
    """How far from c along the unit direction d the convex outline `hull` lies (0 when c is outside)."""
    best = 0.
    for a, b in zip(hull, hull[1:]+hull[:1]):
        ex, ez = b[0]-a[0], b[1]-a[1]; det = d[0]*ez-d[1]*ex
        if abs(det) < 1e-14:
            continue
        ax, az = a[0]-c[0], a[1]-c[1]
        t = (ax*ez-az*ex)/det; u = (ax*d[1]-az*d[0])/det
        if t > 0 and -1e-9 <= u <= 1+1e-9:
            best = max(best, t)
    return best


def _majorant(ys, rs):
    """The least concave curve over rs(ys), ys decreasing: a thread held off by what it hangs over."""
    h = []
    for p in sorted(zip(ys, rs)):
        while len(h) > 1 and (h[-1][0]-h[-2][0])*(p[1]-h[-2][1])-(h[-1][1]-h[-2][1])*(p[0]-h[-2][0]) >= 0:
            h.pop()
        h.append(p)
    out = []
    for y in ys:
        k = 0
        while k < len(h)-2 and h[k+1][0] < y:
            k += 1
        a, b = h[k], h[min(k+1, len(h)-1)]
        out.append(a[1] if b[0] == a[0] else a[1]+(b[1]-a[1])*(y-a[0])/(b[0]-a[0]))
    return out


class _Body:
    """The body under the trousers: its triangles without the arms, cut by level planes, and its
    points for clearance and skin."""
    def __init__(self, body):
        m = body['meshes'][0]
        self.P, self.W = m['positions_m'], m['weights']
        arm = [math.fsum(v for b, v in w.items() if b.startswith(ARM)) for w in self.W]
        self.side = [math.fsum(v for b, v in w.items() if b.startswith(LEG) and b.endswith('_l')) -
                     math.fsum(v for b, v in w.items() if b.startswith(LEG) and b.endswith('_r')) for w in self.W]
        self.T = [t for t in m['triangles'] if max(arm[i] for i in t) < .5 and min(self.P[i][1] for i in t) < 1.25]
        self.N = [[0., 0., 0.] for _ in self.P]
        for a, b, c in self.T:
            u = [self.P[b][k]-self.P[a][k] for k in range(3)]; v = [self.P[c][k]-self.P[a][k] for k in range(3)]
            n = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
            for i in (a, b, c):
                for k in range(3):
                    self.N[i][k] += n[k]
        self.grid = {}
        for i in sorted({i for t in self.T for i in t}):
            l = math.hypot(*self.N[i])
            if l <= 1e-15:
                continue
            self.N[i] = [x/l for x in self.N[i]]
            self.grid.setdefault(self._cell(self.P[i]), []).append(i)

    @staticmethod
    def _cell(p, s=.04):
        return tuple(int(math.floor(x/s)) for x in p)

    def section(self, y, side=0):
        """The body's points in the level plane y (x, z); side +1 or -1 keeps that leg."""
        out = []
        for t in self.T:
            q = [self.P[i] for i in t]
            if min(p[1] for p in q) > y or max(p[1] for p in q) < y:
                continue
            if side and side*sum(p[0] for p in q) <= 0:
                continue
            for a, b in zip(q, q[1:]+q[:1]):
                if (a[1]-y)*(b[1]-y) <= 0 and a[1] != b[1]:
                    u = (y-a[1])/(b[1]-a[1])
                    out.append((a[0]+(b[0]-a[0])*u, a[2]+(b[2]-a[2])*u))
        return out

    def fork(self):
        """Where the body's own two legs part: the lowest triangle edge that crosses the middle."""
        low = math.inf
        for t in self.T:
            q = [self.P[i] for i in t]
            for a, b in zip(q, q[1:]+q[:1]):
                if a[0]*b[0] <= 0 and a[0] != b[0]:
                    low = min(low, a[1]+(b[1]-a[1])*a[0]/(a[0]-b[0]))
        need(low < math.inf, 'the body has no fork')
        return low

    def near(self, p, side=0, count=1):
        """The `count` nearest body points (squared distance, index), of one leg if `side`."""
        c = self._cell(p); found = []; r = 0
        while r < 8:
            for x in range(-r, r+1):
                for y in range(-r, r+1):
                    for z in range(-r, r+1):
                        if max(abs(x), abs(y), abs(z)) != r:
                            continue
                        for i in self.grid.get((c[0]+x, c[1]+y, c[2]+z), ()):
                            if side and side*self.side[i] < 0:
                                continue
                            q = self.P[i]
                            found.append(((q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2, i))
            if len(found) >= count:
                found.sort()
                if found[count-1][0] <= (r*.04)**2 or r > 5:
                    return found[:count]
            r += 1
        found.sort(); return found[:count]


def _grown(points, ease, n=12):
    ring = [(ease*math.cos(2*math.pi*k/n), ease*math.sin(2*math.pi*k/n)) for k in range(n)]
    return _hull([(x+a, z+b) for x, z in points for a, b in ring])


def cut_trousers(body, bones, t, name, material, top_y):
    """One pair, open at the waist and hems, by the dimensions `t` (the generator's TAILORING):

      ease, waist_ease   off the body over the hips and thighs, and at the waist
      fork_drop          how far the crotch seam hangs below the body's own fork
      full               more cloth over the front and hip of the rise and thigh (a pleated top)
      full_from, full_by  how far below the waist that fullness begins (default 0), and over how much it comes in (.17)
      hem_radius         the hem's half width where nothing under it needs more
      follow             0: the leg hangs straight; 1: it keeps to the leg as closely as `ease`
      shoe               room for the shoe and stocking below the ankle
      hem_front_y, hem_back_y   the hem's height at the instep and the heel
      columns, inseam    columns round half the hips, and across the crotch seam
    """
    B = _Body(body); M, K = t['columns'], t['inseam']
    hip, ankle = bones['thigh_l']['head_m'], bones['foot_l']['head_m']
    skin_fork = B.fork()
    seam_y = skin_fork-t['fork_drop']; rise_y = seam_y+t['seam_dip']
    out = empty(name, material)
    P, W = out['positions_m'], out['weights']

    # The rise: level rows from the waist down, and on below the fork only to hang from.
    n_rise = t['rise_rows']
    rise = [top_y+(rise_y-top_y)*k/(n_rise-1) for k in range(n_rise)]
    under = [rise_y-.03*k for k in range(1, 6)]
    first = [B.section(y) for y in rise+under]
    cz = sum(z for s in first[:n_rise] for _, z in (min(s, key=lambda q: q[1]), max(s, key=lambda q: q[1])))/(2*n_rise)
    ang = [math.pi*k/M for k in range(2*M)]
    dirs = [(math.sin(a), math.cos(a)) for a in ang]
    def hip_ease(y):
        return t['waist_ease']+(t['ease']-t['waist_ease'])*_smooth((top_y-y)/.13)
    def fullness(d, y):
        # Most over the front and the hip, nothing behind; it comes in to the waistband.
        return t['full']*_smooth((d[1]+.45)/1.1)*_smooth((top_y-t.get('full_from', 0.)-y)/t.get('full_by', .17))
    hulls = [_grown(s, hip_ease(y)) for s, y in zip(first, rise+under)]
    cols = []
    for d in dirs:
        r = [_reach(h, (0., cz), d)+fullness(d, y) for h, y in zip(hulls, rise+under)]
        need(min(r) > .03, f'{name}: the rise has no outline')
        cols.append(_majorant(rise+under, r))
    rows = []
    for j, y in enumerate(rise):
        ids = []
        for d, r in zip(dirs, cols):
            ids.append(len(P)); P.append([d[0]*r[j], y, cz+d[1]*r[j]])
        rows.append(ids)
    faces, uv = [], []
    def quad(a, b, c, d, ua, ub, uc, ud):
        faces.append([a, b, c]); uv.append([ua, ub, uc]); faces.append([a, c, d]); uv.append([ua, uc, ud])
    s = UV_PER_M
    wide = 2*sum(math.dist(P[a], P[b]) for a, b in zip(rows[-1][:M], rows[-1][1:M+1]))
    def at(u0, v0, frac, width, y):
        return [u0+s*width*frac, v0+s*(y-.02)]
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(2*M):
            n = (k+1) % (2*M)
            y0, y1 = P[r0[k]][1], P[r1[k]][1]
            quad(r0[k], r1[k], r1[n], r0[n], at(.04, .10, k/(2*M), wide, y0), at(.04, .10, k/(2*M), wide, y1),
                 at(.04, .10, (k+1)/(2*M), wide, y1), at(.04, .10, (k+1)/(2*M), wide, y0))

    # The crotch seam, front to back under the fork, one line for both legs.
    last = rows[-1]; f, b = P[last[0]], P[last[M]]
    seam = []
    for k in range(1, K+1):
        a = k/(K+1); seam.append(len(P))
        z = f[2]+(b[2]-f[2])*(a+.06*math.sin(2*math.pi*a))
        P.append([0., rise_y-t['seam_dip']*math.sin(math.pi*a)**.8, z])

    fixed_rows = len(P)
    side_of = [0]*len(P)
    leg_rows = {}
    for side in (1, -1):
        hip_s, ank = (bones['thigh_l' if side > 0 else 'thigh_r']['head_m'], bones['foot_l' if side > 0 else 'foot_r']['head_m'])
        half = [last[k if side > 0 else (2*M-k) % (2*M)] for k in range(M+1)]
        ring0 = half+seam[::-1]           # front, round the outside to the back, and home along the seam
        n = len(ring0)
        hem_mid = (t['hem_front_y']+t['hem_back_y'])/2
        m_rows = t['leg_rows']; ys = [rise_y+(hem_mid-rise_y)*(k/m_rows)**1.08 for k in range(1, m_rows+1)]
        # The leg's own line, from the middle of the thigh to the ankle.
        sec = B.section(rise_y-.14, side)
        tx = (min(p[0] for p in sec)+max(p[0] for p in sec))/2; tz = (min(p[1] for p in sec)+max(p[1] for p in sec))/2
        ax, az = ank[0], ank[2]+t['hem_forward']
        def axis(y):
            u = (rise_y-.14-y)/(rise_y-.14-ank[1]); u = max(-.3, min(1.05, u)); return tx+(ax-tx)*u, tz+(az-tz)*u
        c0 = axis(rise_y)
        a0 = [math.atan2(side*(P[i][0]-c0[0]), P[i][2]-c0[1]) for i in ring0]   # 0 front, +90 outside
        for k in range(1, n):
            while a0[k] < a0[k-1]:
                a0[k] += 2*math.pi
        # Columns spread evenly round the leg below the fork, keeping the outseam on the outseam.
        mid = M//2; even = [a0[mid]+2*math.pi*(k-mid)/n for k in range(n)]
        hem_y = lambda z: t['hem_back_y']+(t['hem_front_y']-t['hem_back_y'])*max(0., min(1., (z-(ank[2]-.07))/.16))
        sections = []
        for y in ys:
            pts = B.section(max(y, t['hem_back_y']+.004), side)
            room = t['ease']+(t['shoe']-t['ease'])*_smooth((ank[1]+.09-y)/.06)
            pts = [p for p in pts if y > ank[1]+.05 or hem_y(p[1]) <= y+.012]
            sections.append(_grown(pts, room) if len(pts) > 2 else None)
        want = []; keep = []
        for k in range(n):
            r = []
            for y, h in zip(ys, sections):
                c = axis(y); a = a0[k]+(even[k]-a0[k])*_smooth((rise_y-y)/t['settle'])
                d = (side*math.sin(a), math.cos(a))
                got = _reach(h, c, d) if h else 0.
                u = (rise_y-y)/(rise_y-hem_mid)
                r.append(max(got, t['hem_radius'] if u > .985 else 0.)+fullness(d, y)*max(0., 1-u/.75)*(1 if math.sin(a) > -.2 else 0))
            hang = _majorant(ys, r)
            want.append([h+(max(x, .0)-h)*t['follow']*_smooth((rise_y-y)/.25) for h, x, y in zip(hang, r, ys)]); keep.append(r)
        if t['follow']:
            # A close cut keeps some of the leg, never its muscles: each column runs smooth.
            for w, r in zip(want, keep):
                for _ in range(30):
                    c = list(w)
                    for j in range(1, len(w)-1):
                        w[j] = max(r[j], c[j]+.5*((c[j-1]+c[j+1])/2-c[j]))
        prev = ring0; leg_rows[side] = [ring0]
        for j, y in enumerate(ys):
            c = axis(y); ids = []; g = _smooth((rise_y-y)/t['settle'])
            for k in range(n):
                a = a0[k]+(even[k]-a0[k])*g; r = want[k][j]
                x, z = c[0]+side*math.sin(a)*r, c[1]+math.cos(a)*r
                p0 = P[ring0[k]]
                # Out of the fork the ring turns from the hip's half outline into the leg's round.
                x, z = p0[0]+(x-p0[0])*g, p0[2]+(z-p0[2])*g
                if side*x < .004:
                    x = side*.004
                yy = y+(p0[1]-rise_y)*(1-_smooth((rise_y-y)/t['settle']))
                low = _smooth((ank[1]+.13-y)/.13)
                yy += (hem_y(z)-hem_mid)*low
                ids.append(len(P)); P.append([x, yy, z]); side_of.append(side)
            leg_rows[side].append(ids)
            prev = ids
        around = sum(math.dist(P[a], P[b]) for a, b in zip(leg_rows[side][4], leg_rows[side][4][1:]+leg_rows[side][4][:1]))
        u0 = .04 if side > 0 else .52
        for r0, r1 in zip(leg_rows[side], leg_rows[side][1:]):
            for k in range(n):
                q = (k+1) % n
                va = [at(u0, .0, kk/n, around, P[i][1]) for kk, i in ((k, r0[k]), (k, r1[k]), (k+1, r1[q]), (k+1, r0[q]))]
                if side > 0:
                    quad(r0[k], r1[k], r1[q], r0[q], *va)
                else:
                    quad(r0[k], r0[q], r1[q], r1[k], va[0], va[3], va[2], va[1])

    # Relax round the fork, and keep the cloth off the skin.
    ring = [set() for _ in P]
    count = {}
    for f3 in faces:
        for i, j in zip(f3, f3[1:]+f3[:1]):
            ring[i].add(j); ring[j].add(i); e = (min(i, j), max(i, j)); count[e] = count.get(e, 0)+1
    need(max(count.values()) == 2, f'{name}: the cut is not manifold')
    edge = {i for e, c in count.items() if c == 1 for i in e}
    ring = [sorted(r) for r in ring]
    foot = ank[1]+.10
    def clear():
        worst = math.inf
        for i, p in enumerate(P):
            if p[1] < foot:
                continue
            for _ in range(2):
                _, j = B.near(p, side_of[i])[0]
                q, m = B.P[j], B.N[j]
                d = sum((p[k]-q[k])*m[k] for k in range(3))
                if d < t['clear']:
                    for k in (0, 2):
                        p[k] += (t['clear']-d)*m[k]
                if i in seam_set or i in centre:
                    p[0] = 0.
                elif side_of[i] and side_of[i]*p[0] < .003:
                    p[0] = side_of[i]*.003
            worst = min(worst, d)
        return worst
    seam_set = set(seam); centre = {r[k] for r in rows for k in (0, M)}
    for step in range(t['relax']):
        cur = [list(p) for p in P]
        for i, p in enumerate(P):
            w = .5*_smooth(1-abs(cur[i][1]-seam_y)/.16)
            if i in edge or w <= 0:
                continue
            for k in range(3):
                p[k] += w*(math.fsum(cur[j][k] for j in ring[i])/len(ring[i])-cur[i][k])
        clear()
    clear()

    # Skin: the nearest body points, then spread over the cloth so no two neighbours part.
    for i, p in enumerate(P):
        got = B.near(p, side_of[i], 8); total = {}
        for d2, j in got:
            g = 1/(d2+1e-5)
            for name_, v in B.W[j].items():
                if not name_.startswith(ARM):
                    total[name_] = total.get(name_, 0.)+g*v
        W.append(total); z = math.fsum(total.values())
        for k in total:
            total[k] /= z
    for _ in range(t['skin_smooth']):
        cur = [dict(w) for w in W]
        for i in range(len(P)):
            mix = {}
            for j in ring[i]:
                for k, v in cur[j].items():
                    mix[k] = mix.get(k, 0.)+.5*v/len(ring[i])
            for k, v in cur[i].items():
                mix[k] = mix.get(k, 0.)+.5*v
            W[i] = mix
    for i, w in enumerate(W):
        best = sorted(((k, v) for k, v in w.items() if v > 1e-4), key=lambda q: (-q[1], q[0]))[:4]
        z = math.fsum(v for _, v in best); W[i] = {k: v/z for k, v in best}
    out['triangles'] = faces; out['corner_uvs'] = uv
    out['uvs'] = [None]*len(P)
    for f3, u3 in zip(faces, uv):
        for i, u in zip(f3, u3):
            out['uvs'][i] = out['uvs'][i] or list(u)
    out['receipt'] = dict(garment=name, cut='pattern: rise, crotch seam and two hanging legs', top_y_m=top_y, body_fork_y_m=skin_fork,
                          crotch_seam_y_m=seam_y, columns=2*M, leg_columns=M+1+K, vertices=len(P))
    return out


def waistband(trousers, columns, depth, stand, name, material):
    """A flat band `depth` deep round the top of a pair cut above (its first rows, still unfinished),
    standing `stand` outside them and skinned as they are."""
    P, W = trousers['positions_m'], trousers['weights']; n = 2*columns
    out = empty(name, material); top = P[0][1]; levels = [top+.001, top-depth/2, top-depth]
    cx = 0.; cz = math.fsum(P[k][2] for k in range(n))/n
    for y in levels:
        j = 0
        while P[(j+1)*n][1] > y:
            j += 1
        a, b = P[j*n][1], P[(j+1)*n][1]; u = max(0., min(1., (a-y)/(a-b)))
        for k in range(n):
            p, q = P[j*n+k], P[(j+1)*n+k]; x, z = p[0]+(q[0]-p[0])*u, p[2]+(q[2]-p[2])*u
            r = math.hypot(x-cx, z-cz); g = 1+stand/r
            out['positions_m'].append([cx+(x-cx)*g, y, cz+(z-cz)*g])
            w = {}
            for s, v in ((W[j*n+k], 1-u), (W[(j+1)*n+k], u)):
                for b_, x_ in s.items():
                    w[b_] = w.get(b_, 0.)+v*x_
            best = sorted(((b_, x_) for b_, x_ in w.items() if x_ > 1e-6), key=lambda q_: (-q_[1], q_[0]))[:4]
            t = math.fsum(x_ for _, x_ in best); out['weights'].append({b_: x_/t for b_, x_ in best})
            out['uvs'].append([.04+UV_PER_M*.9*k/n, .60+UV_PER_M*(y-top)])
    for i in range(2):
        for k in range(n):
            a, b, c, d = i*n+k, (i+1)*n+k, (i+1)*n+(k+1) % n, i*n+(k+1) % n
            ua, ub = list(out['uvs'][a]), list(out['uvs'][b]); du = UV_PER_M*.9/n
            uc, ud = [ub[0]+du, ub[1]], [ua[0]+du, ua[1]]
            out['triangles'] += [[a, b, c], [a, c, d]]; out['corner_uvs'] += [[ua, ub, uc], [ua, uc, ud]]
    return out
