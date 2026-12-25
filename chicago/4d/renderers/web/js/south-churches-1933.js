/** T-4623. Quinn Chapel and Olivet Baptist Church on 1 July 1933, drawn to their photographs.
 *
 * Plans: the records in tools/south_landmarks_1933.py (city footprints, unchanged). Heights and
 * the places of the openings were read through cameras fitted to photographs of each church on
 * its own footprint; docs/RESEARCH/worlds-fairs/1933/SOUTH-LANDMARKS.md gives the pictures, the
 * readings and what no picture shows (the south and east sides).
 *
 * One mesh and one draw call a church. Openings are cut through the walls and glazed or hung
 * with doors behind a reveal. Every surface (rock-faced stone, brick, slate, leaded glass with
 * its tracery, plank doors, louvres) is drawn by the shader below in metres along the wall, so
 * there is no texture to fetch, and Light keeps all of it.
 *
 * Local frame: x east of the west front, y north of the north front (so y is negative inside),
 * z up from the lowest ground at the walls. */
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';

const SMOOTH = 0, ROCK = 1, BRICK = 2, SLATE = 3, GLASS = 4, DOOR = 5, LOUVRE = 6, CARVED = 7, VOUSSOIR = 8;
// Window patterns: leaded lights; two lights under a foiled circle; quatrefoil panel;
// roundel; double-hung sash; tall sash under a transom and an arched light.
const LEADED = 0, TWO_LIGHT = 1, QUATREFOIL = 2, ROUNDEL = 3, SASH = 4, TRANSOM = 5;

/** The outline of an opening, counter-clockwise in (t, z). `grow` widens it for a surround. */
export function openingPath(o, steps, grow = 0) {
  const { t, half, z0, spring, arch = 'point', rf = .85 } = o, h = half + grow, foot = z0 - (o.round ? grow : 0);
  if (arch === 'circle') return Array.from({ length: steps * 4 }, (_, i) => {
    const q = 2 * Math.PI * i / (steps * 4); return [t + h * Math.cos(q), z0 + h * Math.sin(q)];
  });
  const out = [[t - h, foot], [t + h, foot]];
  if (arch === 'flat') return [...out, [t + h, spring + grow], [t - h, spring + grow]];
  if (arch === 'round') {
    for (let i = 0; i <= 2 * steps; i++) { const q = Math.PI * i / (2 * steps); out.push([t + h * Math.cos(q), spring + h * Math.sin(q)]); }
    return out;
  }
  // Pointed: two arcs struck from centres c either side of the middle.
  const r0 = 2 * half * rf, c = r0 - half, r = r0 + grow, end = Math.acos(c / r);
  for (let i = 0; i <= steps; i++) { const q = end * i / steps; out.push([t - c + r * Math.cos(q), spring + r * Math.sin(q)]); }
  for (let i = steps - 1; i >= 0; i--) { const q = end * i / steps; out.push([t + c - r * Math.cos(q), spring + r * Math.sin(q)]); }
  return out;
}
const topOf = path => Math.max(...path.map(p => p[1]));

function kit(origin, base, light) {
  const [E0, N0] = origin, steps = light ? 4 : 7;
  const pos = [], col = [], surf = [], win = [], c = new THREE.Color();
  const none = [0, 0, 0, 0];
  const world = p => [E0 + p[0], base + p[2], -(N0 + p[1])];
  // One triangle, turned to face `out` (local x, y, z). uv is metres on the surface.
  function tri(p, uv, out, tint, kind, w = none, seed = 0) {
    const u = p[1].map((v, i) => v - p[0][i]), v = p[2].map((q, i) => q - p[0][i]);
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    const order = nx * out[0] + ny * out[1] + nz * out[2] < 0 ? [0, 2, 1] : [0, 1, 2];
    c.setHex(tint);
    for (const i of order) {
      pos.push(...world(p[i])); col.push(c.r, c.g, c.b);
      surf.push(uv[i][0], uv[i][1], kind, seed); win.push(...w);
    }
  }
  const quad = (p, uv, out, ...rest) => {
    tri([p[0], p[1], p[2]], [uv[0], uv[1], uv[2]], out, ...rest);
    tri([p[0], p[2], p[3]], [uv[0], uv[2], uv[3]], out, ...rest);
  };
  const v2 = path => path.map(([x, y]) => new THREE.Vector2(x, y));

  // A wall frame from a to b with its outside on the right hand: t runs along, d outward.
  function wall(ax, ay, bx, by) {
    const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, out = [uy, -ux, 0];
    const at = (t, z, d = 0) => [ax + ux * t + out[0] * d, ay + uy * t + out[1] * d, z];
    const along = Math.abs(ux) > .5 ? ax * ux : ay * uy;   // courses keep step round a plan
    const f = { len, at, out };
    // A flat piece of wall with holes in it.
    f.face = (outline, holes, d, tint, kind, w, seed, uv0 = [0, 0], flip = 1) => {
      if (THREE.ShapeUtils.isClockWise(v2(outline))) throw new Error('Church wall outline runs clockwise');
      const cut = holes.map(h => h.slice().reverse()), flat = outline.concat(...cut);
      for (const corners of THREE.ShapeUtils.triangulateShape(v2(outline), cut.map(v2))) {
        const p = corners.map(i => flat[i]);
        tri(p.map(([t, z]) => at(t, z, d)), p.map(([t, z]) => w ? [t - uv0[0], z - uv0[1]] : [t + along, z]), out.map(q => q * flip), tint, kind, w, seed);
      }
    };
    // The strip between two depths along an outline; `inward` turns it into a reveal.
    f.edge = (path, d0, d1, tint, kind, inward = false, closed = true) => {
      const n = path.length, mid = path.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const p = path[i], q = path[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l < 1e-6) continue;
        let nt = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
        const s = ((p[0] + q[0]) / 2 - mid[0]) * nt + ((p[1] + q[1]) / 2 - mid[1]) * nz;
        if ((s < 0) !== inward && path.length < 5) { nt = -nt; nz = -nz; } else if (path.length >= 5 && inward) { nt = -nt; nz = -nz; }
        const up = Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]);
        const uv = up ? [[d0, p[1]], [d0, q[1]], [d1, q[1]], [d1, p[1]]] : [[p[0], d0], [q[0], d0], [q[0], d1], [p[0], d1]];
        quad([at(...p, d0), at(...q, d0), at(...q, d1), at(...p, d1)], uv, [ux * nt, uy * nt, nz], tint, kind);
      }
    };
    // A solid of any outline standing on the wall.
    f.slab = (path, d0, d1, tint, kind = SMOOTH, holes = []) => { f.face(path, holes, d1, tint, kind); f.edge(path, d0, d1, tint, kind); };
    f.box = (t0, t1, z0, z1, d0, d1, tint, kind) => f.slab([[t0, z0], [t1, z0], [t1, z1], [t0, z1]], d0, d1, tint, kind);
    // The weathered top of a buttress: a wedge falling outward.
    f.wedge = (t0, t1, z0, z1, d1, tint, kind = SMOOTH) => {
      quad([at(t0, z0, d1), at(t1, z0, d1), at(t1, z1, 0), at(t0, z1, 0)], [[t0, 0], [t1, 0], [t1, z1 - z0], [t0, z1 - z0]], [out[0], out[1], .5], tint, kind);
      for (const [t, s] of [[t0, -1], [t1, 1]]) tri([at(t, z0, 0), at(t, z0, d1), at(t, z1, 0)], [[0, z0], [d1, z0], [0, z1]], [ux * s, uy * s, 0], tint, kind);
    };
    // A coping laid along a slope.
    f.rake = (t0, z0, t1, z1, thick, d0, d1, tint) => {
      const [p, q] = t0 < t1 ? [[t0, z0], [t1, z1]] : [[t1, z1], [t0, z0]];
      f.slab([p, q, [q[0], q[1] + thick], [p[0], p[1] + thick]], d0, d1, tint);
    };
    // A wall with its openings: hole, reveal, glass or door, moulded surround and sill.
    f.build = (outline, openings, tint, kind, d = 0) => {
      const cut = openings.map(o => openingPath(o, steps));
      f.face(outline, cut, d, tint, kind);
      openings.forEach((o, i) => f.fill(o, cut[i], d));
    };
    f.fill = (o, path, d = 0) => {
      const depth = o.depth ?? .34, trim = o.trim ?? 0x8f8674;
      f.edge(path, d - depth, d, o.reveal ?? trim, SMOOTH, true);
      const top = topOf(path);
      if (o.fill !== 'open') {
        const kindOf = o.fill === 'door' ? DOOR : o.fill === 'louvre' ? LOUVRE : o.fill === 'stone' ? ROCK : GLASS;
        const round = o.arch === 'circle';
        if (o.fill !== 'none') f.face(path, [], d - depth, o.tint ?? trim, kindOf,
          [o.half, round ? 0 : o.spring - o.z0, round ? 2 * o.half : top - o.z0, o.pattern ?? LEADED], (o.t * 7.13 + o.z0) % 1, [o.t, o.z0]);
      }
      const w = o.surround ?? .22, proud = o.proud ?? .07;
      if (w) {
        const outer = openingPath(o, steps, w);
        // The mouth's jambs stop at the sill, so the surround is an arch and two jambs.
        const n = path.length, round = o.arch === 'circle', kind = o.stones ? VOUSSOIR : SMOOTH;
        let run = 0;
        const step = (j, k) => Math.hypot(outer[k][0] - outer[j][0], outer[k][1] - outer[j][1]);
        for (let j = round ? 0 : 1; j < n; j++) {
          const k = (j + 1) % n;
          quad([at(...path[j], d + proud), at(...outer[j], d + proud), at(...outer[k], d + proud), at(...path[k], d + proud)],
            kind ? [[run, 0], [run, w], [run + step(j, k), w], [run + step(j, k), 0]] : [path[j], outer[j], outer[k], path[k]], out, trim, kind);
          run += step(j, k);
        }
        f.edge(outer, d, d + proud, trim, SMOOTH, false);
        f.edge(path, d, d + proud, trim, SMOOTH, true);
      }
      if (o.sill !== false && !light && o.arch !== 'circle') f.box(o.t - o.half - w, o.t + o.half + w, o.z0 - .2, o.z0, d, d + .16, trim);
    };
    return f;
  }
  const rect = (t0, t1, z0, z1) => [[t0, z0], [t1, z0], [t1, z1], [t0, z1]];

  // A round shaft (or an octagon with k = 8), tapering from r0 to r1.
  function drum(x, y, r0, r1, z0, z1, tint, kind = SMOOTH, k = light ? 10 : 14, cap = false, turn = 0) {
    const at = (i, r, z) => { const q = turn + 2 * Math.PI * i / k; return [x + r * Math.cos(q), y + r * Math.sin(q), z]; };
    const slope = Math.hypot(z1 - z0, r1 - r0);
    for (let i = 0; i < k; i++) {
      const q = turn + 2 * Math.PI * (i + .5) / k, a = 2 * Math.PI * Math.max(r0, r1) / k;
      quad([at(i, r0, z0), at(i + 1, r0, z0), at(i + 1, r1, z1), at(i, r1, z1)],
        [[i * a, z0], [(i + 1) * a, z0], [(i + 1) * a, z0 + slope], [i * a, z0 + slope]], [Math.cos(q), Math.sin(q), r0 > r1 ? .2 : -.2], tint, kind);
      if (cap) tri([[x, y, z1], at(i, r1, z1), at(i + 1, r1, z1)], [[0, 0], [1, 0], [0, 1]], [0, 0, 1], tint, SMOOTH);
    }
  }
  // Four sloping sides between two rectangles [x0, y0, x1, y1]: a hip, a flare, a batter.
  function frustum(a, z0, b, z1, tint, kind = SLATE, cap = null) {
    const A = [[a[0], a[1]], [a[2], a[1]], [a[2], a[3]], [a[0], a[3]]], B = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach((o, i) => {
      const j = (i + 1) % 4, ax = i % 2;
      const rise = Math.hypot(z1 - z0, Math.abs(A[i][1 - ax] - B[i][1 - ax]));
      quad([[...A[i], z0], [...A[j], z0], [...B[j], z1], [...B[i], z1]],
        [[A[i][ax], 0], [A[j][ax], 0], [B[j][ax], rise], [B[i][ax], rise]].map(([u, v]) => kind === SLATE ? [u, v] : [u, v + z0]),
        [o[0], o[1], .3], tint, kind);
    });
    if (cap !== null) quad(B.map(p => [...p, z1]), B, [0, 0, 1], cap, SMOOTH);
  }
  const block = (x0, y0, x1, y1, z0, z1, tint, kind = SMOOTH) => {
    for (const w of [wall(x0, y0, x1, y0), wall(x1, y0, x1, y1), wall(x1, y1, x0, y1), wall(x0, y1, x0, y0)]) w.face(rect(0, w.len, z0, z1), [], 0, tint, kind);
    quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [0, 0, 1], tint, SMOOTH);
  };
  // One plane of a roof, given its eave (two points) and its top (one or two points).
  const roof = (eave, top, tint = 0x3b3d42) => {
    const [p, q] = eave, l = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l;
    const uv = s => {
      const t = (s[0] - p[0]) * ux + (s[1] - p[1]) * uy, across = Math.hypot(s[0] - p[0] - ux * t, s[1] - p[1] - uy * t);
      return [t, Math.hypot(across, s[2] - p[2])];
    };
    const ring = [p, q, ...top.slice().reverse()];
    for (let i = 1; i + 1 < ring.length; i++) { const t3 = [ring[0], ring[i], ring[i + 1]]; tri(t3, t3.map(uv), [0, 0, 1], tint, SLATE); }
  };
  return { wall, rect, drum, frustum, block, roof, tri, quad, light, steps, buffers: { pos, col, surf, win } };
}

/** Quinn Chapel, 2401 South Wabash (1891-92). */
function quinn(k) {
  const { wall, rect, drum, frustum, block, roof, light } = k;
  const stone = 0xb8b1a3, trim = 0xb0a899, dark = 0x8a8377, slate = 0x585c63, metal = 0x2b2b2d, red = 0x642220, white = 0xd8d4c8, brick = 0x836a5c;
  const D = 35.7, S = -22.8;                               // the footprint's depth and width
  const g = (o) => ({ trim, surround: .3, proud: .05, stones: true, ...o });
  // The strip of three lights that climbs each tower's outer faces.
  const strip = (t, z0, z1) => g({ t, half: .31, z0, spring: z1, arch: 'round', surround: .16, pattern: LEADED });
  const bars = (f, t, ...zs) => { for (const z of zs) f.box(t - .36, t + .36, z - .16, z + .16, -.34, .02, trim); };
  // A gabled stone porch with a deep pointed doorway of several orders, red doors and steps.
  const porch = (f, t, half, eave, apex, proud) => {
    const door = { t, half: 1.12, z0: .55, spring: 3.45, rf: .62, depth: .45, fill: 'none', surround: .34, trim: dark, sill: false };
    const outline = [[t - half, -.6], [t + half, -.6], [t + half, eave], [t, apex], [t - half, eave]];
    f.build(outline, [{ ...door, half: 1.5, spring: 3.4 }], stone, ROCK, proud);
    f.edge([[t + half, -.6], [t + half, eave]], 0, proud, stone, ROCK, false, false);
    f.edge([[t - half, eave], [t - half, -.6]], 0, proud, stone, ROCK, false, false);
    for (const s of [-1, 1]) {
      f.rake(t + s * (half + .15), eave - .1, t, apex + .12, .26, 0, proud + .14, trim);
      f.box(t + s * half - .3, t + s * half + .3, eave - .55, eave + .05, 0, proud + .16, dark);
      // Two orders of shafts step the doorway back.
      if (!light) for (const [dx, dd] of [[1.42, .2], [1.27, .42]]) { const [x, y] = f.at(t + s * dx, 0, proud - dd); drum(x, y, .09, .09, .55, 3.42, trim, SMOOTH, 8); }
    }
    const inner = { ...door, half: 1.3, spring: 3.4 }, ip = openingPath(inner, k.steps), op = openingPath({ ...door, half: 1.5, spring: 3.4 }, k.steps);
    // The inner order, then the doors under a carved tympanum.
    for (let j = 1; j < ip.length; j++) {
      const n = (j + 1) % ip.length;
      k.quad([f.at(...ip[j], proud - .45), f.at(...op[j], proud - .45), f.at(...op[n], proud - .45), f.at(...ip[n], proud - .45)], [ip[j], op[j], op[n], ip[n]], f.out, trim, SMOOTH);
    }
    const back = .06;
    f.edge(ip, back, proud - .45, trim, SMOOTH, true);
    f.face(rect(t - 1.3, t + 1.3, .55, 3.1), [], back, red, DOOR, [1.3, 2.55, 2.55, 0], .3, [t, .55]);
    const head = ip.filter(p => p[1] >= 3.39).sort((a, b) => b[0] - a[0]);
    f.face([[t - 1.3, 3.1], [t + 1.3, 3.1], ...head], [], back, trim, CARVED);
    for (let i = 0; i < 3; i++) f.box(t - 1.75, t + 1.75, -.6, .18 * (3 - i), 0, proud + .05 + .3 * i, 0xaaa294);
    f.box(t - .16, t + .16, apex, apex + .75, 0, .3, trim);
  };

  // --- the taller tower at the corner of 24th Street, 5.5 m square, its belfry open on four sides
  const T = 5.5, tw = 26.3, bell = g({ t: T / 2, half: 1.12, z0: 18.9, spring: 21.15, rf: .62, fill: 'open', depth: .75, surround: .42 });
  const towerWall = (f, extra) => {
    f.build(rect(0, T, -.6, tw), [bell, ...extra], stone, ROCK);
    // The inside of the belfry, so the sky shows through it between solid walls.
    f.face(rect(.7, T - .7, 17.9, 23.4), [openingPath(bell, k.steps)], -.75, dark, ROCK, undefined, 0, [0, 0], -1);
    f.box(T / 2 - 1.12, T / 2 + 1.12, 20.75, 21.05, -.5, -.1, trim);
    const [x, y] = f.at(T / 2, 0, -.3); drum(x, y, .2, .2, 19.15, 20.6, trim); drum(x, y, .34, .3, 18.9, 19.15, trim, SMOOTH, 8); drum(x, y, .22, .36, 20.5, 20.78, trim, SMOOTH, 8);
    f.box(-.02, T + .02, 23.05, 23.2, 0, .1, trim); f.face(rect(.3, T - .3, 23.2, 24.95), [], .05, trim, CARVED);
    f.box(-.08, T + .08, 24.95, 25.25, 0, .16, trim);
    if (!light) for (let t = .7; t < T - .5; t += .42) f.box(t, t + .2, 24.75, 24.95, 0, .14, trim);
  };
  const w0 = wall(0, 0, 0, -T), n0 = wall(T, 0, 0, 0), e0 = wall(T, -T, T, 0), s0 = wall(0, -T, T, -T);
  towerWall(w0, [strip(3.0, 9.5, 14.9)]); bars(w0, 3.0, 11.5, 13.3);
  const small = (t, z0, z1, h = .3) => g({ t, half: h, z0, spring: z1, arch: 'round', surround: .14 });
  towerWall(n0, [strip(T - 2.75, 9.5, 14.9), small(T - 2.45, 2.0, 3.15), small(T - 3.35, 2.0, 3.15)]); bars(n0, T - 2.75, 11.5, 13.3);
  towerWall(e0, []); towerWall(s0, []);
  k.quad([[0, 0, 18.4], [T, 0, 18.4], [T, -T, 18.4], [0, -T, 18.4]], [[0, 0], [T, 0], [T, T], [0, T]], [0, 0, 1], dark, SMOOTH);
  k.quad([[0, 0, 23.4], [T, 0, 23.4], [T, -T, 23.4], [0, -T, 23.4]], [[0, 0], [T, 0], [T, T], [0, T]], [0, 0, -1], 0x55483a, SMOOTH);
  frustum([-.3, -T - .3, T + .3, .3], 26.25, [T / 2 - .05, -T / 2 - .05, T / 2 + .05, -T / 2 + .05], 30.4, slate);
  for (const f of [w0, n0, e0, s0]) f.box(-.3, T + .3, 26.05, 26.3, 0, .3, metal);
  // The round corner turret on its corbel, and the small one at the south-west corner.
  drum(.32, -.32, .42, .72, 13.5, 13.9, trim); drum(.32, -.32, .72, .86, 13.9, 14.5, trim); drum(.32, -.32, .86, .86, 14.5, 27.3, stone, ROCK, light ? 12 : 20);
  drum(.32, -.32, .95, .95, 27.3, 27.55, trim, SMOOTH, light ? 12 : 20, true); drum(.32, -.32, .95, .1, 27.55, 27.95, trim);
  drum(.2, -T + .2, .12, .44, 21.6, 22.4, trim); drum(.2, -T + .2, .44, .44, 22.4, 25.9, stone, ROCK); drum(.2, -T + .2, .5, .5, 25.7, 26.0, trim);
  // The plain metal cross the photographs show on the turret.
  block(.26, -.38, .38, -.26, 27.9, 29.9, white); block(.26, -.86, .38, .22, 29.05, 29.17, white);

  // --- the gable to Wabash Avenue, between the towers
  const gx = 1.4, y0 = -T, y1 = -16.3, gw = y0 - y1, mid = gw / 2, apex = 25.2, low = 19.0;
  const G = wall(gx, y0, gx, y1);
  const big = { t: mid, half: 3.55, z0: 10.75, spring: 14.35, rf: .54, fill: 'none', depth: .4, surround: .85, proud: .06, stones: true, trim: 0xaea697, sill: true };
  G.build([[0, -.6], [gw, -.6], [gw, low], [mid, apex], [0, low]], [big, g({ t: mid, half: .2, z0: 20.9, spring: 22.3, arch: 'flat', surround: .1, fill: 'louvre' }),
    ...[-1, 1].flatMap(s => [g({ t: mid + s * 4.15, half: .36, z0: 6.7, spring: 8.2, arch: 'round', surround: .2 }),
      g({ t: mid + s * 3.95, half: .3, z0: 3.3, spring: 5.0, arch: 'flat', surround: .12, pattern: SASH }), g({ t: mid + s * 4.85, half: .3, z0: 3.3, spring: 5.0, arch: 'flat', surround: .12, pattern: SASH })])], stone, ROCK);
  // Within the great arch: five lancets over five square lights, in dressed stone.
  const field = openingPath(big, k.steps), five = [-2, -1, 0, 1, 2];
  G.build(field, five.flatMap(j => {
    const t = mid + j * 1.3, top = [16.75, 16.05, 14.0][Math.abs(j)];
    return [{ t, half: .52, z0: 13.1, spring: top, rf: .95, trim, surround: 0, sill: false, depth: .22 }, { t, half: .52, z0: 11.0, spring: 12.65, arch: 'flat', trim, surround: 0, sill: false, depth: .22, pattern: SASH }];
  }), 0xb9b2a3, SMOOTH, -.4);
  for (const s of [-1, 1]) G.rake(mid + s * mid, low, mid, apex, .3, -.55, .14, trim);
  G.box(mid - .22, mid + .22, apex, apex + 1.0, -.3, .12, trim);
  // The projecting gabled bay at the foot, its five little arches on columns.
  const pr = .75, c = mid, arches = five.map(j => ({ t: c + j * .82, half: .29, z0: 2.25, spring: 3.4, arch: 'round', trim, surround: 0, depth: .4 }));
  G.build([[c - 3.4, -.6], [c + 3.4, -.6], [c + 3.4, 6.5], [c, 11.5], [c - 3.4, 6.5]], [...arches, g({ t: c, half: .38, z0: 7.0, spring: 8.4, arch: 'round', surround: .2 })], stone, ROCK, pr);
  G.edge([[c + 3.4, -.6], [c + 3.4, 6.5]], 0, pr, stone, ROCK, false, false); G.edge([[c - 3.4, 6.5], [c - 3.4, -.6]], 0, pr, stone, ROCK, false, false);
  for (const s of [-1, 1]) { G.rake(c + s * 3.55, 6.4, c, 11.6, .3, 0, pr + .16, trim); G.box(c + s * 3.4 - .3, c + s * 3.4 + .3, 5.9, 6.6, 0, pr + .18, dark); }
  G.box(c - .1, c + .1, 11.8, 12.9, .3, .5, trim); G.box(c - .35, c + .35, 12.35, 12.55, .3, .5, trim);
  if (!light) for (const j of [-1.5, -.5, .5, 1.5]) { const [x, y] = G.at(c + j * .82, 0, pr - .02); drum(x, y, .1, .1, 2.4, 3.3, trim, SMOOTH, 8); drum(x, y, .1, .17, 3.3, 3.5, trim, SMOOTH, 8); }
  G.box(c - 2.2, c + 2.2, 2.0, 2.22, pr, pr + .16, trim);

  // --- the lower tower at the south-west corner
  const sx = 1.2, sT = -y1 + S, sd = 5.5, sh = 20.1;
  const three = off => [-1, 0, 1].map(j => g({ t: off + j * .95, half: .28, z0: 16.9, spring: 18.0, arch: 'round', surround: .14, fill: 'louvre' }));
  const w1 = wall(sx, y1, sx, S), s1 = wall(sx, S, sx + sd, S), n1 = wall(sx + sd, y1, sx, y1), e1 = wall(sx + sd, S, sx + sd, y1);
  w1.build(rect(0, w1.len, -.6, sh), [...three(w1.len / 2), strip(w1.len / 2 + .5, 9.3, 14.2)], stone, ROCK); bars(w1, w1.len / 2 + .5, 11.1, 12.8);
  s1.build(rect(0, sd, -.6, sh), [...three(sd / 2), strip(sd / 2, 9.3, 14.2)], stone, ROCK); bars(s1, sd / 2, 11.1, 12.8);
  for (const f of [n1, e1]) f.build(rect(0, f.len, -.6, sh), f === e1 ? three(f.len / 2) : [], stone, ROCK);
  for (const f of [w1, s1, n1, e1]) f.box(-.25, f.len + .25, 19.45, 20.15, 0, .25, metal);
  frustum([sx - .35, S - .35, sx + sd + .35, y1 + .35], 20.1, [sx + sd / 2 - .05, (S + y1) / 2 - .05, sx + sd / 2 + .05, (S + y1) / 2 + .05], 24.4, slate);
  porch(w0, 3.0, 2.15, 4.1, 8.4, .95);
  porch(w1, w1.len / 2 + .3, 2.15, 4.0, 8.1, .95);

  // --- the nave to 24th Street: five tall windows between buttresses, five below
  const nx = 21.6, eave = 12.3, NW = wall(nx, -.45, T, -.45), at = d => nx - d, bays = [7.0, 10.3, 13.6, 16.9, 20.1];
  const tall = t => g({ t, half: .98, z0: 6.4, spring: 10.0, rf: .62, surround: .34, pattern: TRANSOM, tint: 0x5b4a3b });
  const sash = (t, z0 = 2.1, z1 = 4.2, h = .72) => g({ t, half: h, z0, spring: z1, arch: 'flat', surround: .14, pattern: SASH, tint: 0x5b4a3b });
  NW.build(rect(0, NW.len, -.6, eave), bays.flatMap(d => [tall(at(d)), sash(at(d))]), stone, ROCK);
  for (const d of [8.65, 11.95, 15.25, 18.5]) { NW.box(at(d) - .38, at(d) + .38, -.6, 6.7, 0, .72, stone, ROCK); NW.wedge(at(d) - .38, at(d) + .38, 6.7, 8.1, .72, trim); }
  NW.box(0, NW.len, -.6, .5, 0, .12, trim);
  const ridge = 25.0, ry = -10.9, sy = S - .2, hip = 17.4, end = 26, tx0 = 21.6, tx1 = 25.9;
  NW.box(0, NW.len, eave - .25, eave + .08, 0, .5, metal);
  roof([[gx, -.15, eave], [end, -.15, eave]], [[gx, ry, ridge], [hip, ry, ridge]], slate);
  roof([[tx1 - .05, sy, eave], [gx, sy, eave]], [[hip, ry, ridge], [gx, ry, ridge]], slate);
  roof([[end, -.15, eave], [end, S + .15, eave]], [[hip, ry, ridge]], slate);
  // Five white-framed dormers, each a pair of round-headed lights under its own low roof.
  const up = (ridge - eave) / (-.15 - ry), yAt = z => -.15 - (z - eave) / up;
  for (const d of bays) {
    const y = yAt(15.3), f = wall(d + 1.0, y, d - 1.0, y);
    f.build(rect(0, 2, 15.0, 17.1), [.53, 1.47].map(t => ({ t, half: .4, z0: 15.32, spring: 16.45, arch: 'round', trim: white, surround: .08, depth: .1, sill: false, pattern: SASH, tint: white })), white, SMOOTH);
    roof([[d - 1.15, y + .15, 17.05], [d + 1.15, y + .15, 17.05]], [[d - 1.15, yAt(17.9), 17.9], [d + 1.15, yAt(17.9), 17.9]], slate);
    for (const s of [-1, 1]) k.tri([[d + s, y, 15.2], [d + s, y, 17.1], [d + s, yAt(17.15), 17.15]], [[0, 0], [0, 2], [1, 2]], [s, 0, 0], 0x4a4c50, SLATE);
  }

  // --- the small tower and the gabled bay at the east end of 24th Street, the bay with a porch
  const E = wall(tx1, .05, tx0, .05), th = 15.3;
  E.build(rect(0, E.len, -.6, th), [g({ t: 2.15, half: .42, z0: 8.4, spring: 10.0, arch: 'round', surround: .2 }), ...[-.42, .42].map(s => g({ t: 2.15 + s, half: .22, z0: 12.9, spring: 14.1, arch: 'flat', surround: .1, fill: 'louvre' }))], stone, ROCK);
  for (const f of [wall(tx0, .05, tx0, -5), wall(tx1, -5, tx1, .05), wall(tx0, -5, tx1, -5)]) f.face(rect(0, f.len, -.6, th), [], 0, stone, ROCK);
  for (const f of [E, wall(tx0, .05, tx0, -5), wall(tx1, -5, tx1, .05)]) f.box(-.2, f.len + .2, th - .55, th + .1, 0, .2, metal);
  frustum([tx0 - .3, -5.3, tx1 + .3, .2], th, [23.7, -2.7, 23.8, -2.4], 19.1, slate);
  porch(E, 2.15, 1.95, 3.7, 7.2, .8);
  const B = wall(D, 0, tx1, 0), bw = B.len, bm = bw / 2, bl = 9.4, ba = 15.0;
  B.build([[0, -.6], [bw, -.6], [bw, bl], [bm, ba], [0, bl]], [g({ t: bm, half: 1.5, z0: 6.0, spring: 8.9, rf: .75, surround: .38, pattern: TWO_LIGHT, tint: trim }),
    ...[-1.5, -.5, .5, 1.5].map(j => g({ t: bm + j * .95, half: .3, z0: 1.9, spring: 3.4, arch: 'round', surround: .14 }))], stone, ROCK);
  for (const s of [-1, 1]) B.rake(bm + s * (bm + .1), bl - .1, bm, ba, .28, -.5, .14, trim);
  B.box(bm - .2, bm + .2, ba, ba + .8, -.3, .12, trim);
  for (const t of [.35, bw - .35]) { B.box(t - .35, t + .35, -.6, 6.2, 0, .6, stone, ROCK); B.wedge(t - .35, t + .35, 6.2, 7.4, .6, trim); }
  const wx = (D + tx1) / 2;
  roof([[D + .25, S, bl - .1], [D + .25, -.05, bl - .1]], [[wx, S, ba], [wx, -.05, ba]], slate);
  roof([[tx1 - .3, -.05, bl], [tx1 - .3, S, bl]], [[wx, -.05, ba], [wx, S, ba]], slate);

  // --- the south and east sides: common brick with segmental windows (no picture shows them)
  const seg = (t, z0, z1, h = .75) => ({ t, half: h, z0, spring: z1, arch: 'round', rf: 1, trim: 0xa99f8d, surround: 0, pattern: TRANSOM, tint: 0x5b4a3b });
  const bsash = (t, z0, z1, h = .62) => ({ t, half: h, z0, spring: z1, arch: 'flat', trim: 0xa99f8d, surround: 0, depth: .2, pattern: SASH, tint: 0x5b4a3b });
  const SW = wall(sx + sd, S, tx1, S);
  SW.build(rect(0, SW.len, -.6, eave), [2.2, 5.6, 9.0, 12.4, 15.8].flatMap(t => [seg(t, 6.4, 10.0), bsash(t, 2.1, 4.2)]), brick, BRICK);
  SW.box(0, SW.len, -.6, .5, 0, .1, trim); SW.box(0, SW.len, eave - .2, eave + .05, 0, .35, metal);
  const SB = wall(tx1, S, D, S);
  SB.build([[0, -.6], [bw, -.6], [bw, bl], [bm, ba], [0, bl]], [seg(bm, 10.0, 11.6, .6), ...[2.2, bm, bw - 2.2].flatMap(t => [bsash(t, 5.6, 7.7), bsash(t, 1.8, 4.0)])], brick, BRICK);
  for (const s of [-1, 1]) SB.rake(bm + s * (bm + .1), bl - .1, bm, ba, .2, -.4, .1, 0xa99f8d);
  const EW = wall(D, S, D, 0);
  const cols = Array.from({ length: 7 }, (_, i) => 1.9 + i * 3.17);
  EW.build(rect(0, EW.len, -.6, bl), cols.flatMap((t, i) => [bsash(t, 5.6, 7.7), i === 3 ? { t, half: .6, z0: .15, spring: 2.5, arch: 'flat', trim: 0xa99f8d, surround: 0, depth: .2, fill: 'door', tint: 0x4d3b2f } : bsash(t, 1.8, 4.0)]), brick, BRICK);
  EW.box(0, EW.len, -.6, .5, 0, .08, trim); EW.box(-.1, EW.len + .1, bl - .3, bl, 0, .3, metal);
  EW.box(cols[3] - 1, cols[3] + 1, -.6, .12, 0, 1, trim);
  if (!light) for (const t of [3.5, EW.len - 3.5]) EW.box(t - .05, t + .05, 0, bl - .3, 0, .12, 0x4a4a48);
  block(D - 3.2, -16.6, D - 2.1, -15.5, 9, 17.6, brick, BRICK); block(D - 3.3, -16.7, D - 2.0, -15.4, 17.6, 17.9, trim);
}

/** Olivet Baptist Church, 31st Street and South Park Way (1875-76, as First Baptist). */
function olivet(k) {
  const { wall, rect, drum, frustum, block, roof, light } = k;
  const stone = 0xc6beac, trim = 0x958a7a, dark = 0x7d7466, slate = 0x585c63, lead = 0x6b7071, copper = 0x7f9384, wood = 0x4b362a, brick = 0x7f6252;
  const D = 49.0, S = -32.8;
  const g = o => ({ trim, surround: .3, tint: trim, ...o });
  const roundel = (t, z, r) => ({ t, half: r, z0: z, spring: z, arch: 'circle', trim, tint: trim, surround: .16, depth: .14, pattern: ROUNDEL });
  const column = (f, t, d, r, z0, z1) => {
    const [x, y] = f.at(t, 0, d), n = light ? 8 : 12;
    drum(x, y, r, r, z0, z1, trim, SMOOTH, n); drum(x, y, r, r * 1.9, z1 - .1, z1 + .42, dark, SMOOTH, n); drum(x, y, r * 1.6, r, z0 - .05, z0 + .25, dark, SMOOTH, n);
  };
  // --- the corner tower. The base stage: a deep pointed doorway to each street
  const T = 7.0, h1 = 6.9;
  const doorway = (f, t, half = 1.12) => {
    const o = { t, half, z0: .5, spring: 3.4, rf: 1, depth: .95, fill: 'door', trim, tint: wood, surround: .42, proud: .1, sill: false };
    for (const s of [-1, 1]) column(f, t + s * (half + .22), .12, .15, .5, 3.1);
    for (let i = 0; i < 3; i++) f.box(t - half - .6, t + half + .6, -.6, .17 * (3 - i), 0, .5 + .32 * i, 0x9c927d);
    return o;
  };
  const N = wall(T, 0, 0, 0), W = wall(0, 0, 0, -T), Ei = wall(T, -T, T, 0), So = wall(0, -T, T, -T);
  for (const f of [N, W]) {
    f.build(rect(0, T, -.6, h1), [doorway(f, T / 2), roundel(.95, 5.55, .42), roundel(T - .95, 5.55, .42)], stone, ROCK);
    f.box(-.1, T + .1, -.6, .45, 0, .14, trim);
  }
  for (const f of [Ei, So]) f.face(rect(0, T, -.6, h1), [], 0, stone, ROCK);
  for (const f of [N, W, Ei, So]) { f.box(-.15, T + .15, h1 - .1, h1 + .28, -.6, .2, trim); if (!light) for (let t = .2; t < T; t += .55) f.box(t, t + .22, h1 - .32, h1 - .1, 0, .13, trim); }
  // The battered corner piers and the open belfry between them.
  const i0 = .45, zb = 14.2, z2 = 20.75;
  for (const [cx, cy, sx, sy] of [[0, 0, 1, -1], [T, 0, -1, -1], [0, -T, 1, 1], [T, -T, -1, 1]]) {
    const box4 = (o, w) => { const a = cx + sx * o, b = cx + sx * (o + w), p = cy + sy * o, q = cy + sy * (o + w); return [Math.min(a, b), Math.min(p, q), Math.max(a, b), Math.max(p, q)]; };
    frustum(box4(0, 2.0), h1 + .2, box4(i0, 1.45), zb, stone, ROCK);
  }
  const q0 = i0, q1 = T - i0, L = q1 - q0;
  const belf = g({ t: L / 2, half: 1.2, z0: 12.7, spring: 17.0, rf: .95, fill: 'open', depth: .8, surround: .42, proud: .1 });
  for (const f of [wall(q1, -q0, q0, -q0), wall(q0, -q0, q0, -q1), wall(q1, -q1, q1, -q0), wall(q0, -q1, q1, -q1)]) {
    f.build(rect(0, L, 11.2, z2), [belf], stone, ROCK);
    f.face(rect(.7, L - .7, 12, 19.6), [openingPath(belf, k.steps)], -.8, dark, ROCK, undefined, 0, [0, 0], -1);
    // Below the opening, the dark sloping panel with its gablet and trefoil.
    k.quad([f.at(1.4, h1 + .2, .3), f.at(L - 1.4, h1 + .2, .3), f.at(L - 1.4, 12.5, .02), f.at(1.4, 12.5, .02)], [[1.4, 7], [L - 1.4, 7], [L - 1.4, 12.5], [1.4, 12.5]], f.out, trim, SMOOTH);
    const m = L / 2;
    for (const z of [11.2, 11.85]) f.box(1.5, L - 1.5, z, z + .16, 0, .2 - (z - 11) * .1, dark);
    f.build([[m - 1.05, 7.2], [m + 1.05, 7.2], [m, 10.7]], [{ ...roundel(m, 8.35, .33), surround: .1 }], dark, SMOOTH, .42);
    f.edge([[m + 1.05, 7.2], [m, 10.7], [m - 1.05, 7.2]], 0, .42, trim, SMOOTH, false, false);
    for (const s of [-1, 1]) { column(f, m + s * 1.42, .16, .19, 12.6, 16.6); f.slab([[m + s * 1.42 - .3, 7.1], [m + s * 1.42 + .3, 7.1], [m + s * 1.42 + .27, 12.6], [m + s * 1.42 - .27, 12.6]], 0, .32, trim); }
    // Cornice, parapet and the block at each corner.
    f.box(-.2, L + .2, z2 - .1, z2 + .28, -.6, .28, trim);
    if (!light) for (let t = 0; t < L; t += .5) f.box(t, t + .22, z2 - .35, z2 - .1, 0, .2, trim);
    f.slab(rect(0, L, z2 + .28, z2 + 1.0), -.3, .1, trim, CARVED);
    for (const t of [.45, L - .45]) f.box(t - .5, t + .5, z2 + .28, z2 + 1.2, -.9, .16, stone, ROCK);
    f.box(-.12, L + .12, z2 + 1.0, z2 + 1.16, -.4, .2, trim);
  }
  k.quad([[q0, -q0, 12.2], [q1, -q0, 12.2], [q1, -q1, 12.2], [q0, -q1, 12.2]], [[0, 0], [L, 0], [L, L], [0, L]], [0, 0, 1], dark, SMOOTH);
  k.quad([[q0, -q0, 19.6], [q1, -q0, 19.6], [q1, -q1, 19.6], [q0, -q1, 19.6]], [[0, 0], [L, 0], [L, L], [0, L]], [0, 0, -1], 0x55483a, SMOOTH);
  k.quad([[q0, -q0, z2 + .3], [q1, -q0, z2 + .3], [q1, -q1, z2 + .3], [q0, -q1, z2 + .3]], [[0, 0], [L, 0], [L, L], [0, L]], [0, 0, 1], lead, SMOOTH);
  // The octagon with a louvred light in each face, its corbelled cornice, and the spire.
  const cx = T / 2, cy = -T / 2, oct = (r, i) => [cx + r * Math.cos(Math.PI * (2 * i + 1) / 8), cy + r * Math.sin(Math.PI * (2 * i + 1) / 8)];
  for (let i = 0; i < 8; i++) {
    const f = wall(...oct(2.72, i), ...oct(2.72, (i + 1) % 8));
    f.build(rect(0, f.len, z2 + .3, 25.5), [{ t: f.len / 2, half: .52, z0: 21.7, spring: 23.9, rf: .95, trim: lead, tint: 0x6d6f6b, fill: 'louvre', surround: .14, depth: .18, sill: false }], lead, SMOOTH);
  }
  const turn = Math.PI / 8;
  drum(cx, cy, 2.72, 3.1, 25.4, 25.75, lead, SMOOTH, 8, false, turn); drum(cx, cy, 3.1, 3.1, 25.75, 26.3, dark, CARVED, 8, false, turn);
  drum(cx, cy, 3.1, 3.42, 26.3, 26.55, lead, SMOOTH, 8, false, turn); drum(cx, cy, 3.42, 3.42, 26.55, 27.0, lead, SMOOTH, 8, false, turn);
  drum(cx, cy, 3.42, 2.55, 27.0, 28.5, slate, SLATE, 8, false, turn);
  drum(cx, cy, 2.55, .1, 28.5, 48.4, slate, SLATE, 8, false, turn);
  drum(cx, cy, .16, .05, 48.3, 48.8, lead);
  // The little gabled lucarnes round the foot of the spire.
  for (let i = 0; i < 8; i += light ? 2 : 1) {
    const f = wall(...oct(3.3, i), ...oct(3.3, (i + 1) % 8)), m = f.len / 2;
    f.slab([[m - .5, 27.0], [m + .5, 27.0], [m, 28.7]], -.7, .02, slate, SLATE);
  }

  // --- the gable to South Park Way
  const fx = .55, y0 = -T + .4, y1 = -26.4, mid = -15.7, apex = 24.4, slope = 1.047;
  const z = y => apex - Math.abs(y - mid) * slope, F = wall(fx, y0, fx, y1), t = y => y0 - y;
  const three = [-3.15, 0, 3.15].map(j => t(mid) + j), W3 = t(mid);
  F.build([[0, -.6], [F.len, -.6], [F.len, z(y1)], [t(mid), apex], [0, z(y0)]], [
    ...three.flatMap(c => [g({ t: c, half: 1.14, z0: 4.55, spring: 9.35, rf: .9, surround: .4, proud: .16, depth: .5, pattern: TWO_LIGHT }),
      g({ t: c, half: 1.08, z0: 1.9, spring: 3.45, arch: 'flat', surround: .18, depth: .3, pattern: QUATREFOIL })]),
    g({ t: W3, half: .8, z0: 15.2, spring: 17.7, rf: .9, surround: .3, depth: .5, pattern: TWO_LIGHT })], stone, ROCK);
  F.box(W3 - 5.0, W3 + 5.0, 4.0, 4.5, 0, .22, trim); F.box(W3 - 5.0, W3 + 5.0, -.6, .75, 0, .16, trim);
  F.box(W3 - 5.0, W3 + 5.0, 13.35, 13.8, 0, .2, trim);
  for (const s of [-1.575, 1.575]) column(F, W3 + s, .12, .17, 4.75, 9.0); for (const s of [-4.6, 4.6]) column(F, W3 + s, .12, .17, 4.75, 9.0);
  // The arched balcony window on its carved corbels.
  const hood = openingPath({ t: W3, half: 1.22, z0: 17.9, spring: 17.9, rf: .8 }, k.steps), big = openingPath({ t: W3, half: 1.22, z0: 17.9, spring: 17.9, rf: .8 }, k.steps, .42);
  for (let j = 1; j < hood.length - 1; j++) k.quad([F.at(...hood[j], .5), F.at(...big[j], .5), F.at(...big[j + 1], .5), F.at(...hood[j + 1], .5)], [hood[j], big[j], big[j + 1], hood[j + 1]], F.out, trim, SMOOTH);
  F.edge(big.slice(1), 0, .5, trim, SMOOTH, false, false); F.edge(hood.slice(1), 0, .5, trim, SMOOTH, true, false);
  for (const s of [-1, 1]) {
    for (const o of [1.28, 1.66]) column(F, W3 + s * o, .3, .11, 15.3, 17.45);
    F.box(W3 + s * 1.47 - .5, W3 + s * 1.47 + .5, 14.7, 15.2, 0, .6, trim);
    F.slab([[W3 + s * 1.47 - .15, 13.4], [W3 + s * 1.47 + .15, 13.4], [W3 + s * 1.47 + .42, 14.7], [W3 + s * 1.47 - .42, 14.7]], 0, .42, dark, CARVED);
    F.rake(t(mid) + s * (s < 0 ? t(mid) : F.len - t(mid)), s < 0 ? z(y0) : z(y1), t(mid), apex, .3, -.5, .2, trim);
    // The great square piers, set back at the band and capped with eight-sided stones.
    const p = W3 + s * 6.1;
    F.box(p - 1.15, p + 1.15, -.6, 15.0, 0, .95, stone, ROCK); F.box(p - 1.3, p + 1.3, 15.0, 15.35, -.9, 1.1, trim);
    const [px, py] = F.at(p, 0, -.05);
    block(px - 1.0, py - 1.0, px + 1.0, py + 1.0, 15.35, 18.1, stone, ROCK); block(px - 1.12, py - 1.12, px + 1.12, py + 1.12, 18.1, 18.35, trim);
    drum(px, py, 1.05, .95, 18.35, 18.8, trim, SMOOTH, 8, false, turn); drum(px, py, 1.0, .1, 18.8, 20.1, trim, SMOOTH, 8, false, turn);
    F.box(p - 1.25, p + 1.25, -.6, .75, 0, 1.08, trim);
  }
  const [ax, ay] = F.at(t(mid), 0, -.15); drum(ax, ay, .22, .14, apex, apex + 1.0, dark, SMOOTH, 8); drum(ax, ay, .3, .3, apex + 1.0, apex + 1.25, dark, SMOOTH, 8, true); drum(ax, ay, .16, .02, apex + 1.25, apex + 2.0, dark, SMOOTH, 8);

  // --- the lower tower at the south-west corner, with its steep wedge of slate
  const sx = .3, sT = 6.4, sh = 12.1;
  const w2 = wall(sx, y1, sx, S), s2 = wall(sx, S, sx + sT, S), e2 = wall(sx + sT, S, sx + sT, y1), n2 = wall(sx + sT, y1, sx, y1);
  w2.build(rect(0, w2.len, -.6, sh), [doorway(w2, sT / 2), g({ t: sT / 2, half: .5, z0: 7.7, spring: 9.7, rf: .95, surround: .26 })], stone, ROCK);
  s2.build(rect(0, sT, -.6, sh), [g({ t: sT / 2, half: .5, z0: 7.7, spring: 9.7, rf: .95, surround: .26 }), g({ t: sT / 2, half: .7, z0: 1.9, spring: 4.0, rf: .95 })], stone, ROCK);
  for (const f of [e2, n2]) f.face(rect(0, sT, -.6, sh), [], 0, stone, ROCK);
  for (const f of [w2, s2, e2, n2]) {
    f.box(-.12, f.len + .12, 6.0, 6.35, 0, .18, trim); f.box(-.2, f.len + .2, sh - .15, sh + .2, 0, .25, trim);
    if (!light) for (let q = .1; q < f.len; q += .5) f.box(q, q + .22, sh - .4, sh - .15, 0, .16, trim);
  }
  frustum([sx - .3, S - .3, sx + sT + .3, y1 + .3], sh + .15, [sx + 2.0, (S + y1) / 2 - .12, sx + sT - 2.0, (S + y1) / 2 + .12], 20.0, slate);

  // --- the main roof, and its south slope down to the lower aisle
  // Below the school's eaves it stops at the school's west wall; above them it is hipped back.
  const eave = 8.8, ny = -.8, hip = 27.5, end = 37, wide = 26.75, zs = 13.0, up = (zs - eave + .1) / (apex - eave + .1);
  const north = ny + .35, south = S - .3, yn = north + (mid - north) * up, ys = south + (mid - south) * up;
  roof([[fx, north, eave - .1], [wide, north, eave - .1]], [[fx, yn, zs], [wide, yn, zs]], slate); roof([[wide, south, eave - .1], [fx, south, eave - .1]], [[wide, ys, zs], [fx, ys, zs]], slate);
  roof([[fx, yn, zs], [end, yn, zs]], [[fx, mid, apex], [hip, mid, apex]], slate); roof([[end, ys, zs], [fx, ys, zs]], [[hip, mid, apex], [fx, mid, apex]], slate);
  roof([[end, yn, zs], [end, ys, zs]], [[hip, mid, apex]], slate);
  // The ribbed brick stack at the end of the ridge.
  block(26.9, mid - 1.9, 28.4, mid + 1.9, 21.5, 25.2, brick, BRICK); block(26.8, mid - 2, 28.5, mid + 2, 25.2, 25.45, dark);
  for (let i = 0; i < 6; i++) block(27.05, mid - 1.78 + i * .61, 28.25, mid - 1.33 + i * .61, 25.45, 28.9, brick, BRICK);
  block(26.85, mid - 1.95, 28.45, mid + 1.95, 28.9, 29.35, brick, BRICK);

  // --- 31st Street: the gabled bay with two tall traceried windows and a roundel
  const x0 = T, x1 = 16.2, G = wall(x1, -.45, x0, -.45), gt = x => x1 - x, gm = gt(11.6), gz = 10.1, ga = 15.3;
  const nave = x => g({ t: gt(x), half: 1.12, z0: 1.95, spring: 6.4, rf: .95, surround: .34, proud: .12, depth: .45, pattern: TWO_LIGHT });
  G.build([[0, -.6], [G.len, -.6], [G.len, gz], [gm, ga], [0, gz]], [nave(9.35), nave(13.85), roundel(gm, 11.0, .72)], stone, ROCK);
  for (const s of [-1, 1]) G.rake(gm + s * G.len / 2, gz, gm, ga, .28, -.5, .16, trim);
  wall(x1, -3, x1, -.45).face(rect(0, 2.55, -.6, gz), [], 0, stone, ROCK);
  G.box(gm - .4, gm + .4, -.6, 7.2, 0, .7, stone, ROCK); G.wedge(gm - .4, gm + .4, 7.2, 8.9, .7, trim);
  for (const p of [.5, G.len - .5]) { G.box(p - .5, p + .5, -.6, 10.6, 0, .6, stone, ROCK); G.box(p - .62, p + .62, 10.6, 10.95, -.8, .72, trim); G.box(p - .5, p + .5, 10.95, 11.5, -.7, .6, stone, ROCK); }
  G.box(0, G.len, -.6, .6, 0, .16, trim);
  const back = mid + (apex - ga) / slope;
  roof([[x1 + .1, back, gz], [x1 + .1, -.6, gz]], [[11.6, back, ga], [11.6, -.6, ga]], slate); roof([[x0 - .1, -.6, gz], [x0 - .1, back, gz]], [[11.6, -.6, ga], [11.6, back, ga]], slate);
  // The low aisle with its four lancets.
  const x2 = 26.8, A = wall(x2, ny, x1, ny), lancet = c => g({ t: c, half: .43, z0: 3.5, spring: 5.9, rf: .95, surround: .2 });
  A.build(rect(0, A.len, -.6, eave), [19.4, 20.85, 22.3, 23.75].map(x => lancet(x2 - x)), stone, ROCK);
  A.box(0, A.len, -.6, .6, 0, .16, trim); A.box(0, A.len, eave - .35, eave - .08, 0, .38, trim); A.box(x2 - 24.7, x2 - 18.5, 3.1, 3.35, 0, .18, trim);

  // --- the Sunday school behind: two storeys, a gable between two stacks, its own door
  const sy = -.3, sh2 = 12.8, M = wall(D, sy, x2, sy), mt = x => D - x, gc = mt(39.6), pair = x => [-.8, .8].map(s => g({ t: mt(x) + s, half: .55, z0: 7.3, spring: 9.7, rf: .95, surround: .2, pattern: SASH, tint: wood }));
  const plain = (c, z0 = 1.5, z1 = 4.2) => g({ t: c, half: .62, z0, spring: z1, arch: 'flat', surround: .18, pattern: SASH, tint: wood });
  M.build([[0, -.6], [M.len, -.6], [M.len, sh2], [gc + 3.4, sh2], [gc, 17.1], [gc - 3.4, sh2], [0, sh2]], [...pair(29.4), ...pair(33.0), ...pair(37.8), ...pair(41.4), ...pair(46.6), roundel(gc, 14.4, .5),
    { t: mt(29.4), half: .95, z0: .35, spring: 3.6, arch: 'flat', trim, tint: wood, fill: 'door', surround: .3, depth: .6, sill: false }, ...[32.4, 33.9, 37.2, 38.6, 40.7, 42.1, 46.0, 47.3].map(x => plain(mt(x)))], stone, ROCK);
  for (const s of [-1, 1]) M.rake(gc + s * 3.5, sh2, gc, 17.15, .25, -.45, .15, trim);
  M.box(-.1, M.len, -.6, .6, 0, .15, trim); M.box(-.1, M.len + .1, 5.7, 6.0, 0, .16, trim); M.box(-.15, M.len + .1, sh2 - .3, sh2 + .15, 0, .24, trim);
  M.box(mt(29.4) - 1.5, mt(29.4) + 1.5, -.6, .3, 0, .9, 0x9c927d);
  for (const x of [35.2, 44.0]) { M.box(mt(x) - .6, mt(x) + .6, -.6, 15.8, -.7, .4, stone, ROCK); const [px, py] = M.at(mt(x), 0, -.15); block(px - .78, py - .7, px + .78, py + .7, 15.8, 16.6, trim); }
  { const [px, py] = M.at(mt(31.3), 0, .05); drum(px, py, .12, .42, 9.9, 10.7, trim, SMOOTH, 8); drum(px, py, .42, .42, 10.7, 13.6, stone, ROCK, 8); drum(px, py, .55, .5, 13.6, 13.9, trim, SMOOTH, 8, true); drum(px, py, .34, .02, 13.9, 17.2, copper, SMOOTH, 8); }
  // Its other three sides (no picture shows them whole; the stone is seen to turn the corner).
  const EE = wall(D, S, D, sy), SS = wall(x2, S, D, S), cols = Array.from({ length: 9 }, (_, i) => 2.1 + i * 3.53);
  EE.build(rect(0, EE.len, -.6, sh2), cols.flatMap((c, i) => [g({ t: c, half: .62, z0: 7.3, spring: 9.7, rf: .95, surround: .2, pattern: SASH, tint: wood }), i === 4 ? { t: c, half: .8, z0: .3, spring: 3.4, arch: 'flat', trim, tint: wood, fill: 'door', surround: .25, sill: false } : plain(c)]), stone, ROCK);
  SS.build(rect(0, SS.len, -.6, sh2), Array.from({ length: 6 }, (_, i) => 2.2 + i * 3.56).flatMap(c => [g({ t: c, half: .62, z0: 7.3, spring: 9.7, rf: .95, surround: .2, pattern: SASH, tint: wood }), plain(c)]), stone, ROCK);
  for (const f of [EE, SS]) { f.box(-.1, f.len + .1, -.6, .6, 0, .15, trim); f.box(-.1, f.len + .1, 5.7, 6.0, 0, .16, trim); f.box(-.15, f.len + .15, sh2 - .3, sh2 + .15, 0, .24, trim); }
  EE.box(cols[4] - 1.2, cols[4] + 1.2, -.6, .25, 0, .9, 0x9c927d);
  wall(x2, sy, x2, S).face(rect(0, sy - S, -.6, sh2), [], 0, stone, ROCK);
  frustum([x2, S, D + .2, sy + .2], sh2 + .1, [x2 + 9, S + 11, D - 9, sy - 11], 16.6, slate);
  roof([[39.6 + 3.4, sy - 7, sh2], [39.6 + 3.4, sy, sh2]], [[39.6, sy - 7, 17.05], [39.6, sy, 17.05]], slate); roof([[39.6 - 3.4, sy, sh2], [39.6 - 3.4, sy - 7, sh2]], [[39.6, sy, 17.05], [39.6, sy - 7, 17.05]], slate);
  // The steep square roof with the open belfry and spirelet, over the school's door.
  const bx = 29.6, by = -3.6;
  frustum([bx - 2.9, by - 3, bx + 2.9, by + 3.1], sh2 + .1, [bx - 1.25, by - 1.25, bx + 1.25, by + 1.25], 16.6, slate);
  block(bx - 1.35, by - 1.35, bx + 1.35, by + 1.35, 16.6, 17.6, copper, CARVED);
  for (let i = 0; i < 8; i++) { const q = Math.PI * (2 * i + 1) / 8; drum(bx + 1.0 * Math.cos(q), by + 1.0 * Math.sin(q), .09, .09, 17.6, 20.2, copper, SMOOTH, 6); }
  drum(bx, by, 1.12, 1.3, 20.1, 20.7, copper, SMOOTH, 8, false, turn); drum(bx, by, 1.35, .9, 20.7, 21.3, copper, SMOOTH, 8, false, turn); drum(bx, by, .9, .06, 21.3, 28.9, copper, SMOOTH, 8, false, turn);
  drum(bx, by, .16, .16, 28.6, 28.9, copper, SMOOTH, 6, true); drum(bx, by, .04, .03, 28.8, 29.6, copper, SMOOTH, 6);

  // --- the south aisle, given the north side's windows
  const B = wall(sx + sT, S, x2, S);
  B.build(rect(0, B.len, -.6, eave), [2.6, 6.6].map(c => g({ t: c, half: 1.05, z0: 1.95, spring: 5.4, rf: .9, surround: .34, depth: .45, pattern: TWO_LIGHT })).concat([11.4, 12.85, 14.3, 15.75].map(lancet)), stone, ROCK);
  B.box(0, B.len, -.6, .6, 0, .16, trim); B.box(0, B.len, eave - .35, eave - .08, 0, .38, trim);
  for (const p of [.5, 4.6, 8.7, 18.6]) { B.box(p - .4, p + .4, -.6, 6.4, 0, .7, stone, ROCK); B.wedge(p - .4, p + .4, 6.4, 7.9, .7, trim); }
}

const DRAW = { quinn_chapel_1933: [quinn, 1021.8, -4176.1, .9], olivet_baptist_1933: [olivet, 1706.6, -5386.4, .78] };
export const isChurch = id => id in DRAW;

/** One church as one mesh. `ground(e, n)` is the terrain; the walls run 0.6 m into it. */
export function createChurch(building, ground, confidence, detail) {
  const [draw, e, n, course] = DRAW[building.id], light = detail === 'light';
  const base = Math.min(...building.parts.flatMap(p => p.pts).map(([x, y]) => ground(x, y)));
  const k = kit([e, n], base, light);
  draw(k);
  const { pos, col, surf, win } = k.buffers, geometry = new THREE.BufferGeometry(), count = pos.length / 3;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geometry.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 4));
  geometry.setAttribute('aWin', new THREE.Float32BufferAttribute(win, 4));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(count).fill(1), 1));
  geometry.computeVertexNormals();
  smoothRuns(geometry, [[0, count, 38]]);
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 });
  churchSurfaces(material, course);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:city:' + building.id;
  mesh.castShadow = !light;
  mesh.receiveShadow = true;
  return [mesh];
}

const PARS = `
varying vec4 vChurch; varying vec4 vChurchWin;
uniform float uCourse;
float chHash(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float chNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(chHash(i), chHash(i+vec2(1.,0.)), f.x), mix(chHash(i+vec2(0.,1.)), chHash(i+1.), f.x), f.y);
}
// The block under p: xy its id, z the distance to its nearest joint, w its place up the block.
vec4 chBlock(vec2 p, float kind) {
  if (kind > 2.5) {            // slates
    vec2 g = p / vec2(.24,.19); g.x += .5*mod(floor(g.y),2.); vec2 f = fract(g);
    return vec4(floor(g), min(min(f.x,1.-f.x)*.24, f.y*.19), f.y);
  }
  if (kind > 1.5) {            // bricks
    vec2 g = p / vec2(.216,.069); g.x += .5*mod(floor(g.y),2.); vec2 f = fract(g);
    return vec4(floor(g), min(min(f.x,1.-f.x)*.216, min(f.y,1.-f.y)*.069), f.y);
  }
  // Rock-faced ashlar: courses of three heights, blocks of a length of their own in each course.
  float P = 1.16*uCourse, band = floor(p.y/P), y = p.y - band*P, row = band*3., h = .42*uCourse;
  if (y > .70*uCourse) { row += 2.; y -= .70*uCourse; h = .46*uCourse; } else if (y > .42*uCourse) { row += 1.; y -= .42*uCourse; h = .28*uCourse; }
  float w = (.72 + .95*chHash(vec2(row,3.)))*uCourse, x = p.x/w + 9.*chHash(vec2(row,7.)), f = fract(x);
  return vec4(floor(x), row, min(min(f,1.-f)*w, min(y,h-y)), y/h);
}
float chRelief(vec2 p, float kind) {
  if (kind < .5) return 0.;
  if (kind > 7.5) { float f = fract(p.x/.36); return .03*smoothstep(0.,.05,min(f,1.-f)*.36)*(.5+chNoise(p*7.)); }
  if (kind > 6.5) {            // carved scrolls and leaves in low relief
    vec2 q = p*5.2; q += .6*sin(q.yx*1.3);
    return .02*smoothstep(-.2,.5, sin(q.x*1.7)*sin(q.y*1.9) + .35*sin(length(fract(q*.5)-.5)*16.));
  }
  if (kind > 3.5) return 0.;
  vec4 b = chBlock(p, kind);
  if (kind > 2.5) return .012*(1.-b.w) + .004*chHash(b.xy);
  if (kind > 1.5) return .006*smoothstep(0.,.012,b.z) + .002*chHash(b.xy);
  float rough = chNoise(p*6.3 + b.xy*3.7) + .5*chNoise(p*15. + b.xy);
  return smoothstep(.004,.07,b.z)*(.014 + .026*rough);
}
float chArch(vec2 p, float h, float rf) {   // distance outside a pointed light, springing at y = 0
  float r = 2.*h*rf, c = r - h;
  return p.y < 0. ? abs(p.x) - h : length(vec2(abs(p.x) + c, p.y)) - r;
}
`;
const COLOR = `
float chKind = floor(vChurch.z + .5), chRough = 0., chHeight = 0.;
{
  vec2 p = vChurch.xy, aa = max(fwidth(p), vec2(1e-4)); float px = max(aa.x, aa.y);
  vec3 tint = diffuseColor.rgb;
  float mott = chNoise(p*vec2(.33,.21)) , fine = chNoise(p*9.);
  if (chKind < .5 || chKind > 6.5) {
    tint *= .84 + .2*mott + .14*fine*(1.-smoothstep(.02,.12,px));
    if (chKind > 7.5) { float f = fract(p.x/.36), j = min(f,1.-f)*.36; tint *= mix(.78, 1.16, chHash(vec2(floor(p.x/.36),5.)));
      tint *= mix(1., .55 + .45*smoothstep(.003,.012+px,j), 1.-smoothstep(.05,.2,px)); }
    else if (chKind > 6.5) tint *= .8 + 13.*chRelief(p, chKind);
  } else if (chKind < 3.5) {
    vec4 b = chBlock(p, chKind);
    float tone = chHash(b.xy + 11.); vec2 size = chKind > 2.5 ? vec2(.24,.19) : chKind > 1.5 ? vec2(.216,.069) : vec2(.95,.36)*uCourse;
    float seen = 1. - smoothstep(.25, .75, max(aa.x/size.x, aa.y/size.y));
    vec3 face = tint;
    if (chKind < 1.5) {
      // Warm and cool blocks, a hewn face lit from above and dark at the bed joint.
      face *= mix(vec3(.72,.72,.73), vec3(1.25,1.21,1.14), tone);
      float lift = chNoise(p*6.3 + b.xy*3.7) - chNoise(p*6.3 + b.xy*3.7 + vec2(.12,.5));
      face *= 1. + .5*lift*seen + .10*(b.w-.45);
      face *= .86 + .32*chNoise(p*21.);
      face *= mix(1., .74 + .26*smoothstep(0.,.04,b.z), seen);
      face = mix(face, tint*.52, .85*seen*(1.-smoothstep(.003,.003+max(.005,px),b.z)));
    } else if (chKind < 2.5) {
      face *= mix(vec3(.72,.70,.70), vec3(1.2,1.16,1.12), tone);
      face = mix(face, vec3(.36,.33,.29), .7*(1.-smoothstep(.004,.004+max(.003,px),b.z)));
    } else {
      face *= mix(vec3(.7,.73,.79), vec3(1.34,1.3,1.27), tone);
      face *= mix(.5, 1., smoothstep(0.,.028+px,b.z));
    }
    // Far off the blocks melt into the wall, but its weathering stays.
    tint = mix(tint*.97, face, seen);
    tint *= chKind > 2.5 ? .74 + .5*chNoise(p*vec2(1.1,.23)) : .8 + .36*mott;
    if (chKind < 1.5) tint *= .84 + .16*smoothstep(0.,3.4,p.y);
    chRough = seen;
  } else if (chKind < 4.5) {
    // Glass behind leads, tracery or sash. The vertex colour is the stone or wood round it.
    vec4 w = vChurchWin; vec2 q = vec2(p.x/w.x, p.y); float spring = w.y, a = max(px, .004);
    float solid = 0.; vec2 cell = p; vec2 cs = vec2(.17,.24);
    float edge = w.x - abs(p.x);
    if (w.w < .5) {
      solid = max(solid, 1.-smoothstep(.02,.02+a, abs(fract((p.y)/.92)-.5)*.92));
    } else if (w.w < 1.5) {
      float hs = .5*w.x - .075, d1 = chArch(vec2(abs(p.x) - .5*w.x, p.y - spring + .12), hs, .95);
      vec2 o = p - vec2(0., spring + .86*w.x); float R = .40*w.x;
      float an = atan(o.x, o.y), lobes = R*(.72 + .28*abs(cos(1.5*an)));
      solid = smoothstep(-a, a, min(d1, length(o) - lobes) - .01);
      solid = max(solid, 1.-smoothstep(.018,.018+a, abs(fract(p.y/1.05)-.5)*1.05));
      edge = min(edge, max(-d1, R - length(o)));
    } else if (w.w < 2.5) {
      vec2 o = vec2(abs(p.x) - .5*w.x, p.y - .5*spring); float R = min(.42*w.x, .42*spring);
      float an = atan(o.x, o.y); float d = length(o) - R*(.66 + .34*abs(cos(2.5*an)));
      solid = smoothstep(-a, a, d); solid = max(solid, smoothstep(R*.34+a, R*.34, abs(length(o)-R*.3)+R*.27));
    } else if (w.w < 3.5) {
      float an = atan(p.x, p.y), r = length(p); solid = smoothstep(-a, a, r - w.x*(.6 + .22*abs(cos(2.*an))));
      edge = .1;
    } else {
      // Sash: frame, meeting rail, and a middle bar; the tall ones a panelled transom.
      float top = spring; cs = vec2(9.);
      if (w.w > 4.5) { float t0 = spring*.62; solid = max(solid, smoothstep(t0-a,t0,p.y)*(1.-smoothstep(t0+.75,t0+.75+a,p.y))*(.65+.35*step(.45,fract(p.x/.24)))); top = t0; }
      solid = max(solid, 1.-smoothstep(.05,.05+a, edge));
      solid = max(solid, (1.-smoothstep(.035,.035+a, abs(p.y - .5*top)))*step(p.y, top));
      solid = max(solid, (1.-smoothstep(.022,.022+a, abs(p.x)))*step(p.y, top));
      solid = max(solid, 1.-smoothstep(.05,.05+a, p.y));
      if (w.z - spring < .05) solid = max(solid, 1.-smoothstep(.05,.05+a, w.z - p.y));
    }
    vec3 V = normalize(vViewPosition), up = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
    float sky = .5 + .5*dot(V, -up);
    vec3 glass;
    if (cs.x > 1.) {
      // Clear panes: a dim room, blinds drawn to their own heights, the street's reflection.
      float blind = spring*(.35 + .6*chHash(vec2(vChurch.w*91., 4.)));
      glass = mix(vec3(.11,.125,.135), vec3(.38,.44,.49), sky*(.55+.45*chNoise(p*1.6+vChurch.w*40.)));
      if (chHash(vec2(vChurch.w*57.,9.)) > .4) glass = mix(glass, vec3(.45,.41,.31), .62*smoothstep(blind-a, blind+a, p.y));
    } else {
      vec2 gq = vec2(p.x/cs.x + p.y/cs.y, p.x/cs.x - p.y/cs.y); vec2 id = floor(gq), f = abs(fract(gq)-.5);
      float h = chHash(id + floor(vChurch.w*50.));
      vec3 pane = h < .3 ? vec3(.21,.235,.17) : h < .56 ? vec3(.30,.25,.135) : h < .74 ? vec3(.13,.20,.27) : h < .87 ? vec3(.29,.13,.11) : vec3(.25,.27,.25);
      float seen = 1.-smoothstep(.04,.16,px);
      float border = 1.-smoothstep(.10,.10+a, edge);
      pane = mix(pane, vec3(dot(pane, vec3(.33))), .42);
      pane = mix(pane, h < .5 ? vec3(.30,.10,.09) : vec3(.11,.17,.30), .75*border);
      glass = mix(vec3(.225,.215,.175), pane, seen);
      glass = mix(glass, vec3(.075), .8*seen*smoothstep(.43,.47,max(f.x,f.y)));
      glass = mix(glass, vec3(.42,.48,.54), .62*sky*(.35+.65*chNoise(p*1.3+vChurch.w*30.)));
    }
    // The reveal keeps the head and the sides of the light in shadow.
    glass *= .62 + .38*smoothstep(0.,.3, edge); glass *= 1. - .3*smoothstep(w.z-.7, w.z, p.y);
    tint = mix(glass, tint*(.8+.25*fine), solid);
    chRough = 1.-solid;
  } else if (chKind < 5.5) {
    // A pair of plank doors with strap hinges.
    vec4 w = vChurchWin; float x = abs(p.x), plank = fract(x/.17), a = max(px,.003);
    tint *= .75 + .4*chHash(vec2(floor(p.x/.17),3.)) ; tint *= .85 + .3*chNoise(p*vec2(34.,2.6));
    tint *= mix(1.,.45,(1.-smoothstep(.0,.06+a/.17,min(plank,1.-plank)))*(1.-smoothstep(.02,.09,px)));
    tint *= mix(.25,1.,smoothstep(.012,.012+a,x));
    float strap = 1.-smoothstep(.035,.035+a, min(abs(p.y-.42), abs(p.y-min(w.z,2.6)+.45)));
    tint = mix(tint, vec3(.045), strap*step(.25,x));
    tint = mix(tint, vec3(.35,.27,.12), 1.-smoothstep(.03,.03+a, length(vec2(x-.11, p.y-1.05))));
  } else {
    // Louvres: each slat lit on its outer edge and dark beneath.
    float s = fract(p.y/.26), seen = 1.-smoothstep(.09,.3,px);
    tint *= mix(.5, .2 + .95*smoothstep(.25,.85,s), seen);
  }
  diffuseColor.rgb = tint;
}`;

function churchSurfaces(material, course) {
  material.customProgramCacheKey = () => 'south-church-1933';
  material.onBeforeCompile = shader => {
    shader.uniforms.uCourse = { value: course };
    shader.vertexShader = 'attribute vec4 aSurf; attribute vec4 aWin; varying vec4 vChurch; varying vec4 vChurchWin;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vChurch = aSurf; vChurchWin = aWin;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOR)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  if (chKind > 3.5 && chKind < 4.5) roughnessFactor = mix(roughnessFactor, .26, chRough);`)
      // The hewn faces and slates take the sun: the relief's own slope, by finite differences.
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if ((chKind > .5 && chKind < 3.5) || chKind > 6.5) {
    vec2 cp = vChurch.xy, cdx = dFdx(cp), cdy = dFdy(cp);
    float fade = 1. - smoothstep(.02, .16, max(length(cdx), length(cdy)));
    if (fade > 0.) {
      float h0 = chRelief(cp, chKind);
      vec2 dH = vec2(chRelief(cp + cdx, chKind) - h0, chRelief(cp + cdy, chKind) - h0) * fade;
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
      float det = dot(sx, r1);
      normal = normalize(abs(det)*normal - sign(det)*(dH.x*r1 + dH.y*r2));
    }
  }`);
  };
}
