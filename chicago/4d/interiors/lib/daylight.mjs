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

/**
 * The air the sun crosses on its way in (Kevin 2026-12-24: the rooms' daylight read flat). Each
 * sunlit window's glass (the rectangle its panes span) is swept along the sun until each corner
 * reaches its room's floor or leaves through a wall, capped at `max_m`. Where the sun leaves the
 * room by a wide opening (a plan portal `open`, or a gallery's `void` over its `rail_m` front) the
 * band of the glass that clears it carries on to the next room's floor or outline: a gallery
 * window's light crosses the church. Answers one buffer a level (the window's own), { level,
 * position, normal, along, across, gain, index }, in the plan frame: each prism's four sides,
 * `along` 0 at the glass and 1 where the light lands, `across` 0 and 1 on a side's two long edges,
 * `gain` a side's share of the shaft's brightness (1, less on the upright sides of a row of
 * windows), for lit.mjs to draw as faint additive air.
 */
export const SHAFT = { max_m: 24, rail_m: 1.0, band_m: 0.1 };
export function sunShafts(daylight, dir, plan) {
  const work = projectingShafts(daylight, dir, plan);
  let step;
  do step = work.next(); while (!step.done);
  return step.value;
}

/** sunShafts a window at a time (a yield between them), for the page's sliced relight. */
export function* projectingShafts(daylight, dir, plan) {
  const out = new Map();
  if (!daylight?.panes?.length || !plan) return [];
  const L = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(L > 0)) return [];
  const s = [dir[0] / L, dir[1] / L, dir[2] / L];
  if (s[1] >= -1e-4) return [];
  const rooms = new Map(plan.rooms.map((r) => [r.id, r]));
  const floorOf = new Map();
  const windows = new Map();
  let scanned = 0;
  for (const r of daylight.receivers) if (r.floor && !floorOf.has(r.room)) floorOf.set(r.room, r.y0);
  for (const p of daylight.panes) {
    if (++scanned % 64 === 0) yield;
    if (s[0] * p.n[0] + s[2] * p.n[1] <= 1e-4) continue;
    const key = `${p.room}|${p.window}`;
    if (!windows.has(key)) windows.set(key, { room: p.room, level: p.level, n: p.n, pts: [] });
    windows.get(key).pts.push(...p.pts);
  }
  // the wide openings a shaft may leave its room by, a room at a time
  const ways = new Map();
  for (const q of plan.portals ?? []) {
    if ((q.kind !== 'open' && q.kind !== 'void') || q.rooms?.length !== 2 || q.rooms.includes('outside')) continue;
    for (const id of q.rooms) {
      if (!ways.has(id)) ways.set(id, []);
      ways.get(id).push({ to: q.rooms.find((r) => r !== id) ?? id, edge: q.edge,
        lo: (q.sill_m ?? 0) + (q.kind === 'void' ? SHAFT.rail_m : 0), hi: q.head_m ?? 0 });
    }
  }
  // the first crossing of an outline by the ray from (x, z) along the sun, past the start
  const exit = (poly, x, z) => {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ez = b[1] - a[1];
      const den = s[0] * ez - s[2] * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((a[0] - x) * ez - (a[1] - z) * ex) / den, u = ((a[0] - x) * s[2] - (a[1] - z) * s[0]) / den;
      if (t > 0.05 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t;
    }
    return best;
  };
  // the opening of room `id` the point (x, z) lies in, if any
  const wayAt = (id, x, z) => {
    for (const w of ways.get(id) ?? []) {
      const [a, b] = w.edge, ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez;
      if (!(l2 > 0)) continue;
      const u = ((x - a[0]) * ex + (z - a[1]) * ez) / l2;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      if (Math.hypot(a[0] + ex * u - x, a[1] + ez * u - z) < 0.02) return w;
    }
    return null;
  };
  // a row of windows seen along the row stacks its shafts' upright sides: each is dimmed by the
  // root of the row's count, so the row's sum grows as that root and never burns out
  const rows = new Map();
  for (const w of windows.values()) { const k = `${w.room}|${w.n[0].toFixed(3)}|${w.n[1].toFixed(3)}`; rows.set(k, (rows.get(k) ?? 0) + 1); }
  const prism = (level, glass, ends, side) => {
    if (!out.has(level)) out.set(level, { level, pos: [], nor: [], along: [], across: [], gain: [], idx: [] });
    const g = out.get(level);
    for (let i = 0; i < 4; i++) {
      const a = glass[i], b = glass[(i + 1) % 4], B = ends[(i + 1) % 4], A = ends[i];
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [A[0] - a[0], A[1] - a[1], A[2] - a[2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const nl = Math.hypot(...n);
      if (!(nl > 1e-9)) continue;
      const base = g.pos.length / 3;
      for (const [p, t, c] of [[a, 0, 0], [b, 0, 1], [B, 1, 1], [A, 1, 0]]) {
        g.pos.push(...p); g.nor.push(n[0] / nl, n[1] / nl, n[2] / nl); g.along.push(t); g.across.push(c); g.gain.push(i % 2 ? side : 1);
      }
      g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };
  const at = ([x, y, z], t) => [x + s[0] * t, y + s[1] * t, z + s[2] * t];
  for (const w of windows.values()) {
    yield;
    const room = rooms.get(w.room), y0 = floorOf.get(w.room);
    if (!room || y0 === undefined) continue;
    const ux = -w.n[1], uz = w.n[0];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, c = 0;
    for (const [x, y, z] of w.pts) {
      const u = x * ux + z * uz;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, y); v1 = Math.max(v1, y);
      c += x * w.n[0] + z * w.n[1];
    }
    c /= w.pts.length;
    if (!(u1 - u0 > 0.05 && v1 - v0 > 0.05)) continue;
    const corner = (u, y) => [ux * u + w.n[0] * c, y, uz * u + w.n[1] * c];
    const rect = (a, b) => [corner(u0, a), corner(u1, a), corner(u1, b), corner(u0, b)];
    const side = 1 / Math.sqrt(rows.get(`${w.room}|${w.n[0].toFixed(3)}|${w.n[1].toFixed(3)}`) ?? 1);
    // a band of the glass whose light stays in its own room
    const stays = (a, b) => {
      if (!(b - a > 1e-3)) return;
      const glass = rect(a, b);
      prism(w.level, glass, glass.map((p) => at(p, Math.min(SHAFT.max_m, (y0 - p[1]) / s[1], exit(room.polygon, p[0], p[2])))), side);
    };
    // the band that clears the opening the window's middle looks at, carried into the next room
    const mid = corner((u0 + u1) / 2, v0), tc = exit(room.polygon, mid[0], mid[2]);
    const way = Number.isFinite(tc) ? wayAt(w.room, mid[0] + s[0] * tc, mid[2] + s[2] * tc) : null;
    // (a room with no window of its own has no receiver: its floor is its level's)
    const next = way ? rooms.get(way.to) : null;
    const yn = next ? floorOf.get(next.id) ?? plan.levels?.find((l) => l.index === next.level)?.floor_m : undefined;
    let pa = 0, pb = 0, far = null;
    if (next && yn !== undefined) {
      pa = Math.max(v0, y0 + way.lo - s[1] * tc); pb = Math.min(v1, y0 + way.hi - s[1] * tc);
      if (pb - pa > SHAFT.band_m) {
        far = rect(pa, pb).map((p) => {
          const t1 = exit(room.polygon, p[0], p[2]);
          if (!Number.isFinite(t1) || wayAt(w.room, p[0] + s[0] * t1, p[2] + s[2] * t1) !== way) return null;
          const q = at(p, t1);
          return at(p, Math.min(SHAFT.max_m, (yn - p[1]) / s[1], t1 + exit(next.polygon, q[0], q[2])));
        });
        if (far.some((p) => !p)) far = null;
      }
    }
    if (!far) { stays(v0, v1); continue; }
    stays(v0, pa);
    prism(w.level, rect(pa, pb), far, side);
    stays(pb, v1);
  }
  return [...out.values()].map((g) => ({ level: g.level, position: new Float32Array(g.pos), normal: new Float32Array(g.nor),
    along: new Float32Array(g.along), across: new Float32Array(g.across), gain: new Float32Array(g.gain), index: new Uint32Array(g.idx) }));
}
