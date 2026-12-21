// T-4071: the sun through a window. The patches of sunlight a room's windows let fall on its
// floor and walls at the scene's hour: each pane of glass (window.mjs, between the bars, under
// the blind) is carried along the sun's direction onto every floor piece and wall strip of its
// room (assemble.mjs `daylight`) and clipped to it, so the sunlight in a room comes in by its
// windows and nowhere else. The page draws the patches with the rooms' own light (T-4072,
// lit.mjs), and light.mjs takes their flux into each room's bounce.
//
// T-4080: a room that is not convex (an L, a chimney breast, a closet's corner) shades itself: a
// pane carries its room's `outline`, and what lies behind one of its walls as the sun travels
// (the floor beyond a breast, the wall round an L's corner) takes none of that pane's light.
//
// What it does not do: the shadow of anything in the room (furniture, a stair), of the window's
// own lining, or of the buildings across the street; the sky's light through a window is the
// environment's fill, as before.
//
// Plan frame (x across, y up, z from front to back). `dir` is the way the sunlight travels.
// Pure: no three.js, no file access, no bare imports.

export const WAINSCOT_M = 0.9;   // assemble.mjs WAINSCOT_M: grained wood below, plaster above
const EPS = 1e-9;

const area2 = (poly) => { let s = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };

/** Keep the part of a convex 2D polygon where a*x + b*y + c >= 0. */
function clipHalf(poly, a, b, c) {
  if (poly.length < 3) return [];
  const first = a * poly[0][0] + b * poly[0][1] + c;
  let fp = first, out = null;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const fq = i + 1 === poly.length ? first : a * q[0] + b * q[1] + c;
    // Until the first crossing all vertices are on the same side.
    if (out && fp >= -EPS) out.push(p);
    if ((fp >= -EPS) !== (fq >= -EPS)) {
      if (!out) out = fp >= -EPS ? poly.slice(0, i + 1) : [];
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
    fp = fq;
  }
  if (!out) return first >= -EPS ? poly : [];
  return out.length >= 3 ? out : [];
}

/** The part of convex polygon `a` inside convex polygon `b` (either winding). */
export function clipConvex(a, b) {
  const s = Math.sign(area2(b)) || 1;
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const p = b[i], q = b[(i + 1) % b.length];
    // inside is to the left of p->q for a counter-clockwise b
    const nx = -(q[1] - p[1]) * s, ny = (q[0] - p[0]) * s;
    out = clipHalf(out, nx, ny, -(nx * p[0] + ny * p[1]));
  }
  return out.length >= 3 && Math.abs(area2(out)) > 1e-6 ? out : [];
}

/** Convex pieces of `poly` outside convex `hole`. */
function minus(poly, hole) {
  const s = Math.sign(area2(hole)) || 1, out = [];
  let inside = poly;
  for (let i = 0; i < hole.length && inside.length; i++) {
    const p = hole[i], q = hole[(i + 1) % hole.length];
    const nx = -(q[1] - p[1]) * s, ny = (q[0] - p[0]) * s, c = -(nx * p[0] + ny * p[1]);
    const outer = clipHalf(inside, -nx, -ny, -c);
    if (outer.length && Math.abs(area2(outer)) > 1e-6) out.push(outer);
    inside = clipHalf(inside, nx, ny, c);
  }
  return out;
}

const off = (v, q, m) => Math.abs((v[0] - q[0]) * m[0] + (v[1] - q[1]) * m[1]);

/**
 * T-4080: where a pane's room hides its own floor and walls from it, in plan: each wall of the room's
 * outline swept on along the sun's way, on the room's side of the pane's wall. The walls are full
 * height, so what a wall hides in plan it hides at every height. Retain each edge so the wall
 * receiving light can exclude its own shadow.
 */
function shadowsOf(pane, s) {
  const o = pane.outline, h = Math.hypot(s[0], s[2]);
  if (!o || h < 1e-6) return [];
  const K = 200 / h, sx = s[0] * K, sz = s[2] * K, p0 = [pane.pts[0][0], pane.pts[0][2]], n = pane.n;
  const out = [];
  for (let i = 0; i < o.length; i++) {
    const a = o[i], b = o[(i + 1) % o.length];
    if (off(a, p0, n) < 0.02 && off(b, p0, n) < 0.02) continue;                 // the pane's own wall
    const quad = clipHalf([a, b, [b[0] + sx, b[1] + sz], [a[0] + sx, a[1] + sz]], n[0], n[1], -(n[0] * p0[0] + n[1] * p0[1]));
    if (quad.length && Math.abs(area2(quad)) > 1e-6) out.push({ a, b, quad });
  }
  return out;
}

/**
 * The sunlit patches of every room a window lights, for the sun travelling along `dir`
 * ([x, y, z], any length). Answers [{ cls, level, room, pts: [[x, y, z]...], uv: [[s, t]...],
 * normal, pattern }] with the uv the surface under it has (assemble.mjs: a floor's (x, z), a wall's
 * (u, v)), so a textured patch lines up with the room's own surface.
 */
export function sunPatches(daylight, dir) {
  const work = projectingSun(daylight, dir);
  let step;
  do step = work.next(); while (!step.done);
  return step.value;
}

// T-4490. The walk can stop between panes without rebuilding the list
// of sun-facing receivers for each one. The synchronous path drains it.
export function* projectingSun(daylight, dir) {
  const out = [];
  if (!daylight?.panes?.length) return out;
  const L = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(L > 0)) return out;
  const s = [dir[0] / L, dir[1] / L, dir[2] / L];
  if (s[1] >= -1e-4) return out;                         // the sun at or under the horizon
  const byRoom = new Map();
  let scanned = 0;
  for (const r of daylight.receivers) {
    if (++scanned % 64 === 0) yield;
    // All panes share the sun direction. Cull back-facing wall strips
    // here, before projecting each pane onto the surfaces in its room.
    const den = r.floor ? 0 : s[0] * r.n[0] + s[2] * r.n[1];
    if (!r.floor && den >= -1e-4) continue;
    if (!byRoom.has(r.room)) byRoom.set(r.room, []);
    byRoom.get(r.room).push({ r, den });
  }
  for (const pane of daylight.panes) {
    yield;
    if (s[0] * pane.n[0] + s[2] * pane.n[1] <= 1e-4) continue;
    // All floor pieces and wall strips see the same swept edges for this
    // pane. Build them once, only if a projection reaches a receiver.
    let shadows, floorY, floorPts, wall, wallPts;
    const receivers = byRoom.get(pane.room) ?? [];
    for (let i = 0; i < receivers.length; i++) {
      if (i && i % 8 === 0) yield;
      const { r, den } = receivers[i];
      if (r.floor) {
        // A split floor clips the same projection to several polygons.
        if (floorY !== r.y0) {
          floorY = r.y0;
          floorPts = [];
          for (const P of pane.pts) {
            const t = (floorY - P[1]) / s[1];
            if (!(t > 0)) { floorPts.length = 0; break; }
            floorPts.push([P[0] + s[0] * t, P[2] + s[2] * t]);
          }
        }
        if (floorPts.length < 3) continue;
        const q = clipConvex(floorPts, r.poly);
        if (!q.length) continue;
        let lit = [q];
        shadows ??= shadowsOf(pane, s);
        for (const { quad } of shadows) {
          lit = lit.flatMap((x) => minus(x, quad));
          if (!lit.length) break;
        }
        for (const x of lit) out.push({ cls: r.cls, level: r.level, room: r.room, pattern: r.pattern, pts: x.map(([px, z]) => [px, r.y0, z]), uv: x, normal: [0, 1, 0] });
      } else {
        // assemble.mjs emits consecutive strips with the same wall
        // frame on either side of a window or rail. Project once, then
        // clip independently so material and pattern boundaries survive.
        if (!wall || wall.p !== r.p || wall.d !== r.d || wall.n !== r.n || wall.y0 !== r.y0) {
          wall = r;
          wallPts = [];
          for (const P of pane.pts) {
            const t = ((r.p[0] - P[0]) * r.n[0] + (r.p[1] - P[2]) * r.n[1]) / den;
            if (!(t > 1e-6)) { wallPts.length = 0; break; }
            const dx = P[0] + s[0] * t - r.p[0], dz = P[2] + s[2] * t - r.p[1];
            wallPts.push([dx * r.d[0] + dz * r.d[1], P[1] + s[1] * t - r.y0]);
          }
        }
        if (wallPts.length < 3) continue;
        const q0 = clipConvex(wallPts, r.poly);
        if (!q0.length) continue;
        // T-4080: the stretches of this wall another wall of the room hides from the pane
        let lit = [q0];
        if (pane.outline) {
          const us = q0.map(([u]) => u), U0 = Math.min(...us), U1 = Math.max(...us);
          const A = [r.p[0] + r.d[0] * U0, r.p[1] + r.d[1] * U0];
          const normal = [-r.d[1], r.d[0]];
          shadows ??= shadowsOf(pane, s);
          for (const { a, b, quad: sh } of shadows) {
            if (off(a, r.p, normal) < 0.05 && off(b, r.p, normal) < 0.05) continue;
            // the part of the wall's line from U0 to U1 inside the shadow, as [ua, ub]
            let t0 = 0, t1 = U1 - U0;
            const sg = Math.sign(area2(sh)) || 1;
            for (let i = 0; i < sh.length && t0 < t1; i++) {
              const p = sh[i], e = sh[(i + 1) % sh.length], nx = -(e[1] - p[1]) * sg, ny = (e[0] - p[0]) * sg;
              const f0 = nx * (A[0] - p[0]) + ny * (A[1] - p[1]), df = nx * r.d[0] + ny * r.d[1];
              if (Math.abs(df) < 1e-12) { if (f0 < 0) t1 = t0; continue; }
              const t = -f0 / df;
              if (df > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
            }
            if (t1 - t0 < 1e-6) continue;
            const ua = U0 + t0, ub = U0 + t1;
            lit = lit.flatMap((x) => [clipHalf(x, -1, 0, ua), clipHalf(x, 1, 0, -ub)]).filter((x) => x.length >= 3 && Math.abs(area2(x)) > 1e-6);
          }
        }
        const parts = [];
        for (const q of lit) {
          if (r.cls === 'wainscot') parts.push(['grained_wood', clipHalf(q, 0, -1, WAINSCOT_M)], ['lime_plaster', clipHalf(q, 0, 1, -WAINSCOT_M)]);
          else parts.push([r.cls, q]);
        }
        for (const [cls, poly] of parts) {
          if (poly.length < 3 || Math.abs(area2(poly)) < 1e-6) continue;
          out.push({ cls, level: r.level, room: r.room, pattern: r.pattern, uv: poly, normal: [r.n[0], 0, r.n[1]],
            pts: poly.map(([u, v]) => [r.p[0] + r.d[0] * u, r.y0 + v, r.p[1] + r.d[1] * u]) });
        }
      }
    }
  }
  return out;
}

/** Sunlit area (m²) of a list of patches, by class: what the tests read. */
export function litArea(patches) {
  const out = {};
  for (const p of patches) out[p.cls] = (out[p.cls] ?? 0) + Math.abs(area2(p.uv));
  return out;
}

/**
 * The patches as buffers, one per (class, level): { cls, level, position, normal, uv, index }
 * (Float32Array, Uint32Array), each polygon a fan wound to face its normal.
 * T-4088: only allocate a pattern attribute if a patch needs it. Zero keeps the
 * plain scan on other patches in the same batch, as in assemble.mjs.
 */
export function patchBuffers(patches) {
  const groups = new Map();
  for (const p of patches) {
    const key = `${p.cls}|${p.level}`;
    if (!groups.has(key)) groups.set(key, { cls: p.cls, level: p.level, pos: [], nor: [], uv: [], idx: [] });
    const g = groups.get(key), base = g.pos.length / 3;
    // Keep contiguous room ranges so a sunlit patch can use the same
    // reflection and corner box as its receiving surface.
    if (p.room !== g.room) {
      g.room = p.room;
      (g.ranges ??= []).push({ room: p.room, start: base });
    }
    if (p.pattern) (g.repeats ??= []).push([p.pattern, base, base + p.pts.length]);
    let pts = p.pts, uvs = p.uv;
    // Newell's normal against the patch's: reverse a polygon wound the other way
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    if (nx * p.normal[0] + ny * p.normal[1] + nz * p.normal[2] < 0) { pts = pts.slice().reverse(); uvs = uvs.slice().reverse(); }
    for (let i = 0; i < pts.length; i++) { g.pos.push(...pts[i]); g.nor.push(...p.normal); g.uv.push(...uvs[i]); }
    for (let i = 1; i + 1 < pts.length; i++) g.idx.push(base, base + i, base + i + 1);
  }
  return [...groups.values()].map((g) => {
    const buffers = { cls: g.cls, level: g.level, position: new Float32Array(g.pos), normal: new Float32Array(g.nor),
      uv: new Float32Array(g.uv), index: new Uint32Array(g.idx) };
    if (g.ranges) buffers.ranges = g.ranges;
    if (g.repeats) {
      buffers.pattern = new Uint8Array(g.pos.length / 3);
      for (const [layer, start, end] of g.repeats) buffers.pattern.fill(layer, start, end);
    }
    return buffers;
  });
}
