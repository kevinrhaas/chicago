// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * facade-frame-1893.js — one wall's drawing frame for the 1893 district drawers (T-4616).
 *
 * The drawers of exhibition-halls-1893.js are handed `strip` and `vertex` and each kept its own
 * few lines for "along the wall, out from it, up". This is that frame once: x runs along the
 * wall from a to b (the ring counter-clockwise, so the wall faces the walker), d is out from it
 * (negative is into the building) and heights are metres above the record's datum.
 *
 * An opening is cut with its reveals, so a raking view sees depth and the sun shades the sash.
 * It is filled from the district's opening atlas (`glass`, `door`) or with a flat paint (a dark
 * unglazed opening, a shutter).
 */

export const signedArea = (pts) => pts.reduce((s, p, i) => {
  const q = pts[(i + 1) % pts.length];
  return s + (p[0] * q[1] - q[0] * p[1]) / 2;
}, 0);

/** The ring counter-clockwise (east, north). */
export const counterClockwise = (pts) => (signedArea(pts) > 0 ? pts.slice() : pts.slice().reverse());

/** A rectangle's corners counter-clockwise, turned so that side 0 is the end nearest `toward`. */
export function endFirst(ring, toward) {
  const pts = counterClockwise(ring);
  const len = (i) => Math.hypot(pts[(i + 1) % 4][0] - pts[i][0], pts[(i + 1) % 4][1] - pts[i][1]);
  const ends = len(0) < len(1) ? [0, 2] : [1, 3];
  const far = (i) => {
    const m = [(pts[i][0] + pts[(i + 1) % 4][0]) / 2, (pts[i][1] + pts[(i + 1) % 4][1]) / 2];
    return Math.hypot(m[0] - toward[0], m[1] - toward[1]);
  };
  const first = far(ends[0]) < far(ends[1]) ? ends[0] : ends[1];
  return [0, 1, 2, 3].map((i) => pts[(first + i) % 4]);
}

export function facadeKit({ strip, vertex, light }, datum) {
  const Y = (h) => datum + h;

  function frame(a, b) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], o = [t[1], -t[0]];
    const P = (x, d = 0) => [a[0] + t[0] * x + o[0] * d, a[1] + t[1] * x + o[1] * d];
    const f = { len, P, a, b };
    f.panel = (l, r, lo, hi, tint, d = 0) => strip(P(l, d), P(r, d), Y(lo), Y(hi), tint);
    f.up = (l, r, h, back, front, tint) => strip(P(l, front), P(r, front), Y(h), Y(h), tint, P(r, back), P(l, back));
    f.down = (l, r, h, back, front, tint) => strip(P(l, back), P(r, back), Y(h), Y(h), tint, P(r, front), P(l, front));
    f.left = (x, back, front, lo, hi, tint) => strip(P(x, back), P(x, front), Y(lo), Y(hi), tint);   // faces -x
    f.right = (x, back, front, lo, hi, tint) => strip(P(x, front), P(x, back), Y(lo), Y(hi), tint);  // faces +x
    f.block = (l, r, back, front, lo, hi, tint, under = false) => {
      f.panel(l, r, lo, hi, tint, front);
      f.left(l, back, front, lo, hi, tint); f.right(r, back, front, lo, hi, tint);
      f.up(l, r, hi, back, front, tint);
      if (under) f.down(l, r, lo, back, front, tint);
    };
    /** A free-standing box: all four sides and its top. */
    f.box = (l, r, back, front, lo, hi, tint) => {
      f.block(l, r, back, front, lo, hi, tint);
      strip(P(r, back), P(l, back), Y(lo), Y(hi), tint);
    };
    /** A flat face through [along, up, out] points, counter-clockwise seen from outside. */
    f.face = (tint, ...ps) => {
      const put = ([x, h, d]) => vertex(P(x, d ?? 0), Y(h), tint);
      for (let i = 2; i < ps.length; i++) { put(ps[0]); put(ps[i - 1]); put(ps[i]); }
    };
    /** A pyramid or hipped cap over the rectangle l..r, back..front, from `lo` to an apex line. */
    f.cap = (l, r, back, front, lo, hi, tint, ridge = 0) => {
      const m = (back + front) / 2, c = (l + r) / 2, r0 = c - ridge / 2, r1 = c + ridge / 2;
      f.face(tint, [l, lo, front], [r, lo, front], [r1, hi, m], [r0, hi, m]);
      f.face(tint, [r, lo, back], [l, lo, back], [r0, hi, m], [r1, hi, m]);
      f.face(tint, [l, lo, back], [l, lo, front], [r0, hi, m]);
      f.face(tint, [r, lo, front], [r, lo, back], [r1, hi, m]);
    };
    /** A sash, a pair of leaves or a flat paint behind an opening. */
    f.fill = (l, r, lo, hi, d, kind) => {
      if (kind !== 'glass' && kind !== 'door') return f.panel(l, r, lo, hi, kind, d);
      const door = kind === 'door', tint = door ? '#574b38' : '#789198';
      const u0 = (door ? 113 : 1) / 256, u1 = u0 + 109 / 256;
      const at = (x, h, u, v) => vertex(P(x, d), Y(h), tint, u, v);
      at(l, lo, u0, 0); at(r, lo, u1, 0); at(r, hi, u1, 1);
      at(l, lo, u0, 0); at(r, hi, u1, 1); at(l, hi, u0, 1);
    };
    /**
     * A band of wall l..r, lo..hi at depth d with at most one opening
     * {x, w (half width), y0, y1, arch, fill, rec, jamb, soffit}. An arched head is a half round.
     */
    f.wall = (l, r, lo, hi, tint, d = 0, op = null) => {
      if (!op) return f.panel(l, r, lo, hi, tint, d);
      const { x, w, y0, y1, arch = false, fill = 'glass', rec = .3, jamb = tint, soffit = jamb } = op;
      const a0 = x - w, b0 = x + w, g = d - rec, spring = arch ? y1 - w : y1;
      f.panel(l, a0, lo, hi, tint, d); f.panel(b0, r, lo, hi, tint, d);
      if (y0 > lo) f.panel(a0, b0, lo, y0, tint, d);
      f.right(a0, g, d, y0, spring, jamb); f.left(b0, g, d, y0, spring, jamb);
      f.up(a0, b0, y0, g, d, jamb);
      const head = fill === 'door' ? Math.min(spring, y0 + 2.9) : spring;
      f.fill(a0, b0, y0, head, g, fill);
      if (head < spring) f.fill(a0, b0, head, spring, g, 'glass');
      if (!arch) {
        f.down(a0, b0, y1, g, d, soffit);
        if (hi > y1) f.panel(a0, b0, y1, hi, tint, d);
        return;
      }
      const steps = light ? 4 : 8, glazed = fill === 'glass' || fill === 'door';
      const fan = (i) => {
        const c = Math.cos(i * Math.PI / steps), s = Math.sin(i * Math.PI / steps);
        return { x: x + w * c, h: spring + w * s, u: (1 + 54.5 * (1 + c)) / 256, v: s };
      };
      const pane = glazed ? '#789198' : fill;
      for (let i = 0, p = fan(0); i < steps; i++) {
        const q = fan(i + 1);
        if (glazed) {
          vertex(P(x, g), Y(spring), pane, 55.5 / 256, 0);
          vertex(P(p.x, g), Y(p.h), pane, p.u, p.v); vertex(P(q.x, g), Y(q.h), pane, q.u, q.v);
        } else {
          vertex(P(x, g), Y(spring), pane); vertex(P(p.x, g), Y(p.h), pane); vertex(P(q.x, g), Y(q.h), pane);
        }
        // the soffit, facing the arch's centre
        vertex(P(p.x, d), Y(p.h), jamb); vertex(P(q.x, d), Y(q.h), jamb); vertex(P(q.x, g), Y(q.h), jamb);
        vertex(P(p.x, d), Y(p.h), jamb); vertex(P(q.x, g), Y(q.h), jamb); vertex(P(p.x, g), Y(p.h), jamb);
        vertex(P(q.x, d), Y(q.h), tint); vertex(P(p.x, d), Y(p.h), tint);
        vertex(P(i < steps / 2 ? b0 : a0, d), Y(hi), tint);
        p = q;
      }
      vertex(P(x, d), Y(y1), tint); vertex(P(b0, d), Y(hi), tint); vertex(P(a0, d), Y(hi), tint);
    };
    return f;
  }

  /** The frames of a closed ring, in order. Counter-clockwise faces out; clockwise faces in. */
  const frames = (ring) => ring.map((p, i) => frame(p, ring[(i + 1) % ring.length]));

  /** A square shaft about `c` with half side r, turned to the unit vector `u`: its four frames. */
  function shaft(c, r, u) {
    const v = [-u[1], u[0]];
    const at = (x, y) => [c[0] + u[0] * x + v[0] * y, c[1] + u[1] * x + v[1] * y];
    return frames([at(-r, -r), at(r, -r), at(r, r), at(-r, r)]);
  }

  /** A turned solid about a vertical axis through rows of [height, radius]. */
  function turned(c, rows, sides, tint, turn = 0) {
    const at = (r, i) => {
      const a = turn + 2 * Math.PI * i / sides;
      return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
    };
    for (let j = 1; j < rows.length; j++) {
      const [h0, r0] = rows[j - 1], [h1, r1] = rows[j];
      for (let i = 0; i < sides; i++) {
        if (r0 > 1e-6 && r1 > 1e-6) { strip(at(r0, i), at(r0, i + 1), Y(h0), Y(h1), tint, at(r1, i + 1), at(r1, i)); continue; }
        // a row that closes on the axis is a fan, not a strip with a collapsed edge
        if (r0 > 1e-6) { vertex(at(r0, i), Y(h0), tint); vertex(at(r0, i + 1), Y(h0), tint); vertex(c, Y(h1), tint); }
        else if (r1 > 1e-6) { vertex(c, Y(h0), tint); vertex(at(r1, i + 1), Y(h1), tint); vertex(at(r1, i), Y(h1), tint); }
      }
    }
  }

  return { Y, frame, frames, shaft, turned };
}
