/** T-4623. The South Side's big halls and works as their photographs show them: the Chicago
 * Coliseum, the Eighth Regiment Armory, the Lakeside Press plant, the Overton Hygienic and the
 * Chicago Bee Buildings. South-landmarks-1933.js hands these five here; the plans are still
 * those of tools/south_landmarks_1933.py, and SOUTH-LANDMARKS.md names the photograph behind each part.
 *
 * One mesh a building. Every triangle carries its place on its own wall in metres and a finish,
 * and one shader lays that finish: rock-faced ashlar, brick, cut stone, carved terra cotta, roof
 * felt, and windows with a reveal, sash, glass and doors. No image is fetched. Light has the same
 * finishes over plainer trim. */
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import { declarations as southWallGLSL, varying as southWallVarying, uniforms as southNight } from './south-walls-1933.js';

const PLAIN = 0, ROCK = 1, BRICK = 2, ROOF = 3, OPENING = 4, ASHLAR = 5, CARVED = 6;
// What fills an opening, and (x 10) the colour of its frame: 0 dark wood, 1 green steel, 2 white.
const SASH = 0, STEEL = 1, FAN = 2, DOORS = 3, PORTAL = 4, SHOP = 5;
const GREEN = 10, WHITE = 20;

const mat = (kind, tint) => ({ kind, tint });

function builder(building, ground, light) {
  const positions = [], colors = [], hall = [], cell = [], color = new THREE.Color();
  const pts = building.parts.flatMap(part => part.pts);
  const base = Math.min(...pts.map(([e, n]) => ground(e, n)));
  const P = (e, n, y) => [e, base + y, -n];
  let seed = 0, openings = 0;
  // Each triangle is turned away from a point inside the solid it bounds.
  function tri(a, b, c, ca, cb, cc, m, ref) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    if (Math.hypot(nx, ny, nz) < 1e-6) return;      // the roof's edge, where a wall runs out to nothing
    const d = nx * ((a[0] + b[0] + c[0]) / 3 - ref[0]) + ny * ((a[1] + b[1] + c[1]) / 3 - ref[1]) + nz * ((a[2] + b[2] + c[2]) / 3 - ref[2]);
    color.setHex(m.tint);
    for (const [p, q] of d < 0 ? [[a, ca], [c, cc], [b, cb]] : [[a, ca], [b, cb], [c, cc]]) {
      positions.push(...p); colors.push(color.r, color.g, color.b);
      hall.push(m.kind, m.w ?? 0, m.spring ?? 0, m.rise ?? 0); cell.push(q[0], q[1], m.type ?? 0);
    }
  }
  const quad = (a, b, c, d, ca, cb, cc, cd, m, ref) => { tri(a, b, c, ca, cb, cc, m, ref); tri(a, c, d, ca, cc, cd, m, ref); };
  const centroid = ring => ring.reduce(([x, y], [e, n]) => [x + e / ring.length, y + n / ring.length], [0, 0]);
  const v2 = ring => ring.map(([x, y]) => new THREE.Vector2(x, y));
  const ccw = ring => THREE.ShapeUtils.isClockWise(v2(ring)) ? ring.slice().reverse() : ring;
  function prism(ring, y0, y1, wall, top = wall) {
    ring = ccw(ring);
    let along = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ref = P((a[0] + b[0]) / 2 - (b[1] - a[1]) / len * .05, (a[1] + b[1]) / 2 + (b[0] - a[0]) / len * .05, (y0 + y1) / 2);
      quad(P(...a, y0), P(...b, y0), P(...b, y1), P(...a, y1), [along, y0], [along + len, y0], [along + len, y1], [along, y1], wall, ref);
      along += len;
    }
    const lid = (y, m, inside) => {
      const ref = P(...centroid(ring), inside);
      for (const t of THREE.ShapeUtils.triangulateShape(v2(ring), [])) tri(...t.map(i => P(...ring[i], y)), ...t.map(i => ring[i]), m, ref);
    };
    if (top) lid(y1, top, y1 - 1);
    if (y0 > 2 && top) lid(y0, wall, y0 + 1);        // a projecting crown is seen from below
  }
  // The wall a to b of a counter-clockwise plan: t along it, d out from it, y up.
  function face(a, b) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], out = [u[1], -u[0]];
    const xy = (t, d) => [a[0] + u[0] * t + out[0] * d, a[1] + u[1] * t + out[1] * d];
    const at = (t, y, d) => P(...xy(t, d), y);
    // Any outline [t, y] flat on the wall.
    const flat = (line, m, d = .02, off = [0, 0]) => {
      const ref = at(line[0][0], line[0][1], d - 1);
      for (const k of THREE.ShapeUtils.triangulateShape(v2(line), []))
        tri(...k.map(i => at(...line[i], d)), ...k.map(i => [line[i][0] - off[0], line[i][1] - off[1]]), m, ref);
    };
    const box = (t0, t1, d0, d1, y0, y1, m, top = true) => {
      const c = [[t0, d0], [t1, d0], [t1, d1], [t0, d1]].map(q => xy(...q)), ref = at((t0 + t1) / 2, (y0 + y1) / 2, (d0 + d1) / 2);
      const w = t1 - t0, p = d1 - d0;
      const side = (i, j, x, s) => quad(P(...c[i], y0), P(...c[j], y0), P(...c[j], y1), P(...c[i], y1), [x, y0], [x + s, y0], [x + s, y1], [x, y1], m, ref);
      side(3, 2, t0, w); side(0, 3, t0 - p, p); side(2, 1, t1, p);
      if (top) quad(P(...c[3], y1), P(...c[2], y1), P(...c[1], y1), P(...c[0], y1), [t0, 0], [t1, 0], [t1, p], [t0, p], m, ref);
      if (y0 > 2) quad(P(...c[3], y0), P(...c[2], y0), P(...c[1], y0), P(...c[0], y0), [t0, 0], [t1, 0], [t1, p], [t0, p], m, ref);
    };
    // An opening of width w, its sill at y, square to its spring and then `rise` of arch. The
    // shader sinks its glass behind the wall; `tint` is the colour of the reveal.
    const opening = (t, w, y, spring, rise, type, tint, d = .04) => {
      const line = [[t - w / 2, y], [t + w / 2, y], [t + w / 2, y + spring]];
      if (rise > 0) {
        const R = (w * w / 4 + rise * rise) / (2 * rise), cy = y + spring + rise - R, q = Math.asin(Math.min(1, w / 2 / R)), k = light ? 6 : 12;
        const full = rise > w / 2 - .001 ? Math.PI / 2 : q;
        for (let i = 1; i < k; i++) { const s = full * (1 - 2 * i / k); line.push([t + R * Math.sin(s), cy + R * Math.cos(s)]); }
      }
      line.push([t - w / 2, y + spring]);
      seed = (seed + .618034) % 1; openings++;
      flat(line, { kind: OPENING, tint, w, spring, rise, type: type + (Math.floor(seed * 64) + .5) / 64 }, d, [t, y]);
    };
    // A flat band round an arch, from r0 to r1.
    const arc = (t, y, r0, r1, m, d = .05, half = Math.PI / 2) => {
      const k = light ? 6 : 14, ref = at(t, y, d - 1);
      for (let i = 0; i < k; i++) {
        const s0 = half * (2 * i / k - 1), s1 = half * (2 * (i + 1) / k - 1), o = (s, r) => at(t + r * Math.sin(s), y + r * Math.cos(s), d);
        quad(o(s0, r0), o(s1, r0), o(s1, r1), o(s0, r1), [s0 * r1, 0], [s1 * r1, 0], [s1 * r1, r1 - r0], [s0 * r1, r1 - r0], m, ref);
        if (!light) quad(o(s0, r1), o(s1, r1), at(t + r1 * Math.sin(s1), y + r1 * Math.cos(s1), 0), at(t + r1 * Math.sin(s0), y + r1 * Math.cos(s0), 0), [s0 * r1, 0], [s1 * r1, 0], [s1 * r1, .2], [s0 * r1, .2], m, at(t, y, d / 2));
      }
    };
    return { len, xy, at, flat, box, opening, arc };
  }
  const faces = ring => ccw(ring).map((a, i, r) => face(a, r[(i + 1) % r.length]));
  const ring = (e, n, r, k = light ? 14 : 24) => Array.from({ length: k }, (_, i) => [e + r * Math.cos(2 * Math.PI * i / k), n + r * Math.sin(2 * Math.PI * i / k)]);
  function cone(e, n, r, y, apex, m) {
    prism(ring(e, n, r), y - .12, y, m); const c = ring(e, n, r), ref = P(e, n, y - .5), slope = Math.hypot(r, apex - y);
    c.forEach((a, i) => { const b = c[(i + 1) % c.length], w = 2 * Math.PI * r / c.length; tri(P(...a, y), P(...b, y), P(e, n, apex), [i * w, 0], [i * w + w, 0], [i * w + w / 2, slope], m, ref); });
  }
  const square = (e0, n0, e1, n1) => [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];
  const pole = (e, n, y0, y1) => prism(ring(e, n, .055, light ? 3 : 5), y0, y1, mat(PLAIN, 0xc9c3b2));
  return { openings: () => openings, positions, colors, hall, cell, P, tri, quad, prism, face, faces, ring, cone, square, pole, ccw, light };
}

// ---------------------------------------------------------------------------------------------
// The Coliseum, from the 1911 Sanborn sheet and the George R. Lawrence photograph through the
// camera T-4426 solved. a runs south along Wabash from the front's north corner, b east.
function coliseum(building, B) {
  const { light, P, tri, quad, prism, face, ring, cone, square, pole } = B;
  const rock = mat(ROCK, 0xaaa294), cap = mat(ASHLAR, 0xc2bbaa), checker = mat(ROCK, 0xb4ac9d);
  const buff = mat(BRICK, 0xab9778), common = mat(BRICK, 0x94644e), carved = mat(CARVED, 0x8c6a50), mould = mat(PLAIN, 0xc0a684);
  const roof = mat(ROOF, 0x5c5f61), rib = mat(PLAIN, 0x9a9b95), slate = mat(ROOF, 0x55504a), iron = mat(PLAIN, 0x3a3733);
  const [front, hall, annex, store] = building.parts;
  const [o, sw] = front.pts.filter(p => p[0] < Math.min(...front.pts.map(q => q[0])) + 2).sort((p, q) => q[1] - p[1]);
  const len = 92.4, A = [(sw[0] - o[0]) / len, (sw[1] - o[1]) / len], N = [-A[1], A[0]];
  const W = (a, b) => [o[0] + A[0] * a + N[0] * b, o[1] + A[1] * a + N[1] * b];
  const block = (a0, a1, b0, b1, y0, y1, m = rock) => prism([W(a0, b0), W(a1, b0), W(a1, b1), W(a0, b1)], y0, y1, m, cap);

  // The hall: brick walls, the curved roof with its pale ribs, the glazed clerestory.
  const eave = 13.4, top = hall.height_m, crown = top - 2.8, b0 = 4, b1 = 52, mid = 28;
  const roofY = b => { const x = Math.min(1, Math.abs(b - mid) / (mid - b0)); return eave + (crown - eave) * Math.pow(1 - x * x, .55); };
  prism(hall.pts, -.6, eave, common, null);
  const inside = P(...W(len / 2, mid), eave), k = light ? 12 : 24;
  const bs = Array.from({ length: k + 1 }, (_, i) => mid - (mid - b0) * Math.cos(Math.PI * i / k));
  let run = 0;
  for (let i = 0; i < k; i++) {
    const p = bs[i], q = bs[i + 1], s = Math.hypot(q - p, roofY(q) - roofY(p));
    quad(P(...W(0, p), roofY(p)), P(...W(len, p), roofY(p)), P(...W(len, q), roofY(q)), P(...W(0, q), roofY(q)), [0, run], [len, run], [len, run + s], [0, run + s], roof, inside);
    for (const a of [0, len]) quad(P(...W(a, p), eave), P(...W(a, q), eave), P(...W(a, q), roofY(q)), P(...W(a, p), roofY(p)), [p, eave], [q, eave], [q, roofY(q)], [p, roofY(p)], common, inside);
    for (let a = 4.6; a < len - 2; a += 9.2) quad(P(...W(a - .35, p), roofY(p) + .15), P(...W(a + .35, p), roofY(p) + .15), P(...W(a + .35, q), roofY(q) + .15), P(...W(a - .35, q), roofY(q) + .15),
      [0, run], [.7, run], [.7, run + s], [0, run + s], rib, P(...W(a, (p + q) / 2), roofY((p + q) / 2) - 1));
    run += s;
  }
  const cl = face(W(8.6, mid - 3.5), W(84, mid - 3.5)), cr = face(W(84, mid + 3.5), W(8.6, mid + 3.5));
  cl.box(0, cl.len, -7, 0, crown - .4, top, mat(PLAIN, 0xa3a199));
  for (const f of [cl, cr]) {
    f.box(-.2, f.len + .2, -.1, .35, top - .25, top + .1, mat(PLAIN, 0x8a8780));
    for (let t = 1.9; t < f.len - 1.2; t += 2.3) f.opening(t, 1.8, crown + .25, 1.9, 0, STEEL, 0x77756e, .05);
  }

  // The brick west wall over the stone front: the peaked gable of each bay, its arched window
  // under a carved archivolt, the carved band and three small arched windows below.
  const g = face(W(0, b0), W(len, b0));
  const north = [[12.5, 8.9, 16.2], [19.85, 16.2, 23.5], [27.1, 23.5, 30.6]], south = [[63.5, 61.1, 66], [68.5, 66, 71.4], [74.7, 71.9, 77.7]];
  g.flat([[0, 5], [len, 5], [len, eave], [0, eave]], buff, .03);
  const bay = ([t, l, r], w, y, spring, peak) => {
    const R = w / 2, S = y + spring;
    g.flat([[l, eave - .05], [r, eave - .05], [r, eave + .25], [t + .4, peak], [t - .4, peak], [l, eave + .25]], buff, .03);
    // The coping of the peaked gable, dark with its row of lamps.
    for (const [a, b] of [[l, t - .3], [t + .3, r]]) {
      const y0 = a === l ? eave + .1 : peak - .1, y1 = a === l ? peak - .1 : eave + .1;
      g.flat([[a, y0], [b, y1], [b, y1 + .32], [a, y0 + .32]], iron, .16);
    }
    g.arc(t, S, R + .05, R + .32, mould, .1); g.arc(t, S, R + .32, R + .85, carved, .16);
    g.opening(t, w, y, spring, R, FAN, 0x9c835f, .06);
    g.box(t - .28, t + .28, 0, .42, S + R + .1, S + R + 1.25, carved);
    g.box(t - R - .75, t + R + .75, -.05, .16, y - 1.35, y - .22, carved);
    g.box(t - R - .85, t + R + .85, -.05, .3, y - .22, y, mould);
    const p = (2 * R + .9) / 3, c = p * .31;
    for (const i of [-1, 0, 1]) {
      if (!light) g.arc(t + i * p, 7.35, c, c + .24, mould, .09);
      g.opening(t + i * p, 2 * c, 6.1, 1.25, c, SASH, 0x9c835f, .05);
    }
  };
  for (const b of north) bay(b, 4.5, 9.7, .55, 14.95);
  for (const b of south) bay(b, 3.4, 9.7, 1.1, 14.9);
  for (const t of [8.9, 16.2, 23.5, 30.5, 61.1, 66, 71.5, 77.7]) {
    g.box(t - .27, t + .27, 0, .42, 6.2, 11.7, carved); g.box(t - .42, t + .42, 0, .6, 11.7, 12.3, mould); g.box(t - .3, t + .3, 0, .45, 12.3, 13.0, iron);
  }
  g.box(0, 8.6, -.05, .16, 9.35, 10.25, carved);
  g.opening(6.4, 1.6, 6.3, 2.0, 0, SASH, 0x9c835f, .06);
  // The great bay over the entrance: a round gable between square brick piers.
  {
    const t = 48.7, R = 2.85, S = 13.85, arc = Array.from({ length: 13 }, (_, i) => { const q = Math.PI * i / 12; return [t + 4.6 * Math.cos(q), 15.0 + 4.6 * Math.sin(q)]; });
    g.flat([[t - 4.6, 5], [t + 4.6, 5], ...arc], buff, .05);
    g.arc(t, 15.0, 4.6, 5.05, iron, .2); g.arc(t, S, R + .05, R + .4, mould, .12); g.arc(t, S, R + .4, R + 1.15, carved, .2);
    g.opening(t, 2 * R, 9.6, S - 9.6, R, FAN, 0x9c835f, .08);
    g.box(t - .55, t + .55, -.1, .5, 17.9, 20.3, carved); g.box(t - .35, t + .35, -.1, .4, 20.3, 21.4, carved);
    for (const c of [t - 5.4, t + 5.4]) { g.box(c - .9, c + .9, -1.6, .35, 9, 16.6, common); g.box(c - 1.1, c + 1.1, -1.7, .6, 16.6, 17.3, carved); }
    pole(...g.xy(t, 0), 21.4, 26);
  }

  // The rock-faced front: a string course, a crenellated parapet with light caps, doors under
  // segmental heads up three steps, slit windows between buttresses.
  const s = face(W(0, 0), W(len, 0)), H = front.height_m;
  prism(front.pts, -.6, H, rock, cap);
  const crenels = (f, a0, a1, y, d0 = -.65, d1 = .08, pitch = 1.7, m = rock) => {
    const n = Math.max(2, Math.round((a1 - a0) / pitch)), p = (a1 - a0) / n;
    for (let i = 0; i < n; i++) { const a = a0 + (i + .24) * p, b = a + p * .54; f.box(a, b, d0, d1, y, y + .5, m, false); f.box(a - .06, b + .06, d0 - .05, d1 + .07, y + .5, y + .75, cap); }
  };
  s.box(0, len, -.05, .14, H - .32, H - .06, cap); s.box(0, len, 0, .1, 1.72, 1.92, cap);
  if (!light) for (let t = .8; t < len; t += 1.75) s.box(t, t + .3, 0, .2, H - .58, H - .34, cap);
  crenels(s, 4.8, 30, H); crenels(s, 57.8, 78.6, H);
  const door = (t, w) => {
    s.arc(t, 2.85 + .75 - (w * w / 4 + .5625) / 1.5, (w * w / 4 + .5625) / 1.5, (w * w / 4 + .5625) / 1.5 + .7, mat(ASHLAR, 0xbdb5a4), .14, Math.asin(w / 2 / ((w * w / 4 + .5625) / 1.5)) * 1.12);
    s.opening(t, w, .45, 2.4, .75, DOORS, 0x8f8778, .12);
    for (let i = 0; i < 3; i++) s.box(t - w / 2 - .3, t + w / 2 + .3, 0, 1.25 - i * .38, i * .15 - .3, .15 + i * .15, cap);
    for (const q of [t - w / 2 - .75, t + w / 2 + .75]) { s.box(q - .3, q + .3, 0, 1.2, -.6, 1.15, rock); s.box(q - .36, q + .36, 0, 1.27, 1.15, 1.38, cap); }
  };
  door(10.2, 3.9); door(24.4, 3.5); door(60.4, 3.2); door(75.2, 3.0);
  for (const [t0, n] of [[14.3, 5], [64.3, 5]]) {
    const p = 1.55;
    s.box(t0 - .8, t0 + (n - 1) * p + .8, 0, .13, 4.42, 4.68, cap); s.box(t0 - .8, t0 + (n - 1) * p + .8, 0, .15, 2.62, 2.82, cap);
    for (let i = 0; i < n; i++) s.opening(t0 + i * p, .62, 2.82, 1.6, 0, SASH, 0x8f8778, .06);
    for (const q of [t0 - 1.25, t0 + (n - 1) * p + 1.25]) { s.box(q - .34, q + .34, 0, .5, -.6, 4.3, rock); s.box(q - .4, q + .4, 0, .58, 4.3, 4.6, cap); }
  }

  // Round towers: drums of rock-faced stone with cut-stone rings, a corbel table under each
  // projecting crown, and merlons or a conical roof.
  const drum = (a, b, r, y0, y1, m = rock, topm = cap) => prism(ring(...W(a, b), r), y0, y1, m, topm);
  const crownRing = (a, b, r, y) => {
    const [e, n] = W(a, b), k = light ? 8 : 14;
    drum(a, b, r, y - 1.2, y, rock, null); drum(a, b, r + .06, y - .62, y - .42, cap);
    if (!light) for (let i = 0; i < k * 1.5; i++) {
      const q = 2 * Math.PI * i / (k * 1.5), f = face([e + r * Math.cos(q - .11), n + r * Math.sin(q - .11)], [e + r * Math.cos(q + .11), n + r * Math.sin(q + .11)]);
      f.box(.04, f.len - .04, -.1, .24, y - .42, y, cap);
    }
  };
  const merlons = (a, b, r, y) => {
    const [e, n] = W(a, b);
    for (let i = 0; i < 8; i++) {
      const q = 2 * Math.PI * i / 8, w = .25, c = (x, z) => [e + x * Math.cos(z), n + x * Math.sin(z)];
      const seg = z => [c(r + z, q - w), c(r + z, q), c(r + z, q + w), c(r - .45, q + w), c(r - .45, q - w)];
      prism(seg(0), y, y + .5, rock, null); prism(seg(.07), y + .5, y + .74, cap);
    }
  };
  const slits = (a, b, r, qs, ys, w = .62, h = 1.35) => {
    const [e, n] = W(a, b);
    for (const q of qs) for (const y of ys) {
      const z = w / 2 / r + .02, R = r + .03, f = face([e + R * Math.cos(q - z), n + R * Math.sin(q - z)], [e + R * Math.cos(q + z), n + R * Math.sin(q + z)]);
      f.box(-.12, f.len + .12, -.1, .08, y + h, y + h + .26, cap); f.box(-.1, f.len + .1, -.1, .1, y - .18, y, cap);
      f.opening(f.len / 2, w, y, h, 0, SASH, 0x8f8778, .03);
    }
  };
  const west = Math.PI;
  // The north corner tower: a battered foot, two rows of windows, a checkered crown, a shingled cone.
  drum(2.2, 2, 3.2, -.6, 1.8); drum(2.2, 2, 3.28, 1.8, 2.05, cap); drum(2.2, 2, 2.8, 1.8, 6.2);
  crownRing(2.2, 2, 2.85, 6.7); drum(2.2, 2, 3.05, 6.7, 7.0, cap); drum(2.2, 2, 2.85, 7.0, 9.6); drum(2.2, 2, 2.95, 9.55, 9.8, cap);
  drum(2.2, 2, 2.85, 9.8, 10.9, { ...checker, type: 1 }); drum(2.2, 2, 3.0, 10.8, 10.95, cap);
  cone(...W(2.2, 2), 3.25, 10.95, 14.4, slate); pole(...W(2.2, 2), 14.2, 20.5);
  slits(2.2, 2, 2.8, [west - .75, west, west + .75], [3.9], .5, 1.3); slits(2.2, 2, 2.85, [west - .95, west - .3, west + .35, west + 1], [7.5], .85, 1.45);
  // The 60 ft tower.
  drum(31.5, 1, 1.72, -.6, 12.4); drum(31.5, 1, 1.8, 7.5, 7.75, cap); crownRing(31.5, 1, 1.72, 12.9); drum(31.5, 1, 2.0, 12.9, 13.15, cap); drum(31.5, 1, 1.85, 13.1, 16.6);
  crownRing(31.5, 1, 1.85, 16.9); drum(31.5, 1, 2.1, 16.9, 17.6); merlons(31.5, 1, 2.1, 17.6); pole(...W(31.5, 1), 17.6, 25);
  slits(31.5, 1, 1.72, [west + .25], [8.5], .6, 1.6); slits(31.5, 1, 1.85, [west + .1], [14.2], .65, 1.5);
  // The stepped gable between the slim tower and the entrance's north turret.
  {
    const f = face(W(33.0, -.25), W(38.6, -.25)), step = .56, line = [[0, -.6], [5.6, -.6]];
    const n = 5, hy = i => 8.3 + i * .72;
    for (let i = 0; i < n; i++) line.push([5.6 - i * step, hy(i)], [5.6 - (i + 1) * step, hy(i)]);
    for (let i = n - 1; i >= 0; i--) line.push([i * step, hy(i)]);
    // each step meets the next riser: drop the doubled middle point
    f.box(0, 5.6, -4.2, 0, -.6, 8.3, rock); f.flat(line.filter((q, i) => i === 0 || q[0] !== line[i - 1][0] || q[1] !== line[i - 1][1]), rock, .01);
    for (let i = 0; i < n; i++) for (const t of i === n - 1 ? [i * step] : [i * step, 5.6 - (i + 1) * step]) {
      const w = i === n - 1 ? 5.6 - 2 * i * step : step;
      f.box(t, t + w, -.6, 0, 8.2, hy(i), rock, false); f.box(t - .06, t + w + .06, -.66, .12, hy(i), hy(i) + .2, cap);
    }
    for (const [t, y, w, h] of [[1.7, 6.0, .55, 1.4], [2.8, 6.0, .55, 1.4], [3.9, 6.0, .55, 1.4], [2.8, 8.9, .5, 1.1], [1.6, 2.3, .95, 1.9], [4.6, 2.5, .6, 1.8]]) f.opening(t, w, y, h, 0, SASH, 0x8f8778, .05);
    f.box(.8, 4.8, 0, .12, 7.4, 7.62, cap); f.box(.8, 4.8, 0, .14, 5.8, 6.0, cap); f.box(0, 5.6, 0, .1, 1.72, 1.92, cap);
  }
  // The entrance: a square block and turret either side of the great arch in its cut-stone panel.
  block(38.6, 42.9, -.6, 4.5, -.6, 9.7); block(38.5, 43, -.7, 4.6, 9.7, 9.95, cap);
  drum(40.5, 1.4, 2.0, 9.9, 13.1); crownRing(40.5, 1.4, 2.0, 13.5); drum(40.5, 1.4, 2.35, 13.5, 14.2); merlons(40.5, 1.4, 2.35, 14.2); pole(...W(40.5, 1.4), 14.2, 22);
  slits(40.5, 1.4, 2.0, [west + .1], [10.9], .75, 1.5);
  const nb = face(W(38.6, -.6), W(42.9, -.6));
  for (const [t, y, h] of [[1.5, 6.6, 1.4], [2.9, 6.6, 1.4], [1.5, 3.9, 1.3], [1.6, 1.0, 1.6], [3.4, 1.2, 1.2]]) { nb.opening(t, .62, y, h, 0, SASH, 0x8f8778, .05); nb.box(t - .5, t + .5, 0, .1, y + h, y + h + .24, cap); }
  nb.box(0, nb.len, 0, .1, 8.7, 8.95, cap);
  block(42.9, 53.0, -.6, 5, -.6, 7.6); block(42.9, 49.6, .9, 5, 7.6, 10.0); block(42.9, 45.6, 1.4, 5, 10.0, 12.4); block(49.6, 53.0, -.6, 5, 7.6, 12.2);
  const pf = face(W(42.9, -.6), W(53.0, -.6)), p2 = face(W(42.9, .9), W(49.6, .9)), p3 = face(W(42.9, 1.4), W(45.6, 1.4));
  crenels(pf, .2, 6.6, 7.6, -.5, .06, 1.3); crenels(p2, .2, 6.5, 10.0, -.5, .06, 1.3); crenels(p3, .1, 2.6, 12.4, -.5, .06, 1.1); crenels(pf, 6.8, 10.1, 12.2, -.5, .1, 1.15);
  for (const [f, a, b, y] of [[pf, 0, 6.7, 7.2], [p2, 0, 6.7, 9.6], [pf, 6.7, 10.1, 11.7]]) { f.box(a, b, 0, .12, y, y + .24, cap); if (!light) for (let t = a + .25; t < b - .2; t += .6) f.box(t, t + .26, 0, .2, y - .36, y, cap); }
  const cx = 4.75;
  pf.box(1.15, 8.35, 0, .12, -.6, 6.35, mat(ASHLAR, 0xcdc6b4));
  pf.arc(cx, 2.6, 2.9, 3.3, mat(ASHLAR, 0xdad3c2), .2);
  pf.opening(cx, 5.8, .3, 2.3, 2.9, PORTAL, 0xb9b1a0, .14);
  for (let i = 0; i < 2; i++) pf.box(cx - 3.2, cx + 3.2, 0, 1.1 - i * .4, -.3 + i * .15, .15 + i * .15, cap);
  pf.box(1.1, 8.4, .1, 1.7, 6.25, 6.45, iron);                          // the steel awning (the 1911 sheet)
  if (!light) for (let t = 1.4; t < 8.3; t += .55) pf.box(t, t + .28, 1.62, 1.72, 5.98, 6.25, iron);
  for (const [t, y] of [[9.3, 4.3], [9.3, 1.6]]) { pf.opening(t, .6, y, 1.4, 0, SASH, 0x8f8778, .05); pf.box(t - .45, t + .45, 0, .1, y + 1.4, y + 1.62, cap); }
  // The name board, in plain block letters.
  pf.box(6.5, 11.7, .32, .5, 8.3, 9.7, mat(PLAIN, 0x26241f));
  letters(pf, 'COLISEUM', 6.75, 8.62, .47, .76, .16, mat(PLAIN, 0xe4dcc4), .53);
  // The south turret with its cone, the crenellated turret at 80.8 m, the two-storey south end.
  drum(55.4, 1.4, 2.2, -.6, 12.2); drum(55.4, 1.4, 2.28, 1.72, 1.92, cap); crownRing(55.4, 1.4, 2.2, 12.9); drum(55.4, 1.4, 2.4, 12.9, 14.6); drum(55.4, 1.4, 2.5, 14.6, 14.8, cap); cone(...W(55.4, 1.4), 2.6, 14.8, 19.6, slate);
  drum(55.4, 1.4, .16, 19.4, 20.4, iron); slits(55.4, 1.4, 2.2, [west - .35, west + .35], [2.4], .55, 1.3); slits(55.4, 1.4, 2.2, [west], [6.4], .55, 1.4);
  drum(80.8, 1.4, 2.3, -.6, 10.0); drum(80.8, 1.4, 2.38, 1.72, 1.92, cap); crownRing(80.8, 1.4, 2.3, 10.5); drum(80.8, 1.4, 2.6, 10.5, 11.2); merlons(80.8, 1.4, 2.6, 11.2); pole(...W(80.8, 1.4), 11.2, 19);
  block(83.0, 92.4, 0, 4, -.6, 9.2); crenels(s, 83.2, 92.3, 9.2, -.5, .1, 1.2);
  s.box(83, 92.4, 0, .14, 8.6, 8.85, cap); s.box(83, 92.4, 0, .14, 6.55, 6.75, cap);
  for (let t = 84.0; t < 92; t += .95) s.opening(t, .5, 6.95, 1.35, .25, SASH, 0x8f8778, .05);
  for (const c of [85.2, 87.8, 90.4]) for (const x of [-.45, .45]) s.opening(c + x, .6, 4.3, 1.4, 0, SASH, 0x8f8778, .05);
  for (const a of [12.5, 19.85, 27.1, 63.5, 68.5, 74.7]) pole(...g.xy(a, -.3), 14.6, a < 40 ? 22 : 20.5);

  // The boiler-house chimney; the annex and store; plain sash on the walls no photograph shows.
  const [ce, cn] = W(7, 28.5), stack = mat(BRICK, 0x8a5946);
  prism(square(ce - 1.4, cn - 1.4, ce + 1.4, cn + 1.4), -.6, 27, stack, iron); prism(square(ce - 1.55, cn - 1.55, ce + 1.55, cn + 1.55), 26.4, 27, stack, cap);
  prism(square(ce - .9, cn - .9, ce + .9, cn + .9), 27, 32.3, stack, iron); prism(square(ce - 1.05, cn - 1.05, ce + 1.05, cn + 1.05), 31.6, 32, stack, iron);
  const felt = mat(ROOF, 0x5a5650);
  prism(annex.pts, -.6, annex.height_m, common, felt); prism(store.pts, -.6, store.height_m, common, felt);
  const sides = (f, rows, pitch, w, skip = 0) => {
    const n = Math.floor((f.len - 1 - skip) / pitch), m = skip + (f.len - skip - n * pitch) / 2;
    for (let i = 0; i <= n; i++) f.box(Math.max(0, m + i * pitch - .3), Math.min(f.len, m + i * pitch + .3), 0, .22, -.6, rows.at(-1)[0] + rows.at(-1)[1] + .7, common);
    for (let i = 0; i < n; i++) for (const [y, h] of rows) { const t = m + (i + .5) * pitch; f.opening(t, w, y, h, .22, SASH + WHITE, 0x70493a, .05); f.box(t - w / 2 - .12, t + w / 2 + .12, 0, .14, y - .18, y, cap); }
  };
  sides(face(W(0, 52), W(0, 4)), [[2.2, 2.4], [8, 2.6]], 4.6, 1.5); sides(face(W(len, 52), W(0, 52)), [[2.2, 2.4], [8, 2.6]], 4.6, 1.5);
  sides(face(W(123.4, 51.8), W(114.9, 51.8)), [[1.4, 2.4]], 3.8, 1.3); sides(face(W(114.9, 51.8), W(92.4, 51.8)), [[1.4, 2.4], [5.2, 2.2], [8.6, 2.0]], 3.7, 1.3);
  sides(face(W(123.4, 0), W(123.4, 51.8)), [[1.4, 2.4]], 4.3, 1.4);
  // The annex's front on Wabash, as the photograph's edge shows it: paired arched lights in tall
  // round-headed bays over arched doors, in pale brick.
  const an = face(W(len, 0), W(len + 22.5, 0));
  an.flat([[0, -.6], [an.len, -.6], [an.len, 12.2], [0, 12.2]], buff, .02);
  for (let i = 0; i < 5; i++) {
    const t = 2.45 + i * 4.4;
    an.arc(t, 3.2, 1.35, 1.75, cap, .1); an.opening(t, 2.7, .1, 3.1, 1.35, i % 2 ? DOORS : FAN, 0x9c835f, .06);
    an.arc(t, 9.2, 1.4, 1.75, cap, .1); an.opening(t, 2.8, 6.2, 3.0, 1.4, FAN, 0x9c835f, .06);
    an.box(t - 1.7, t + 1.7, 0, .16, 5.95, 6.2, cap);
  }
  an.box(0, an.len, -.05, .3, 11.7, 12.45, cap); an.box(0, an.len, 0, .12, 5.2, 5.5, cap);
  const st = face(W(114.9, 0), W(123.4, 0));
  st.box(0, st.len, -.05, .2, 5.7, 6.3, cap); for (const t of [2.2, 6.3]) st.opening(t, 2.6, .1, 3.2, .4, DOORS, 0x70493a, .06);
}

// Block letters from straight strokes on a unit cell (0..1 across, 0..1 up).
const STROKES = {
  C: ['l', 't', 'b'], O: ['l', 'r', 't', 'b'], L: ['l', 'b'], I: ['c'], S: ['t', 'm', 'b', 'ul', 'lr'], E: ['l', 't', 'm', 'b'], U: ['l', 'r', 'b'], M: ['l', 'r', 't', 'cu'],
};
function letters(f, word, t, y, w, h, gap, m, d) {
  const k = .11;
  for (const ch of word) {
    const cw = ch === 'I' ? k : w;
    const R = { l: [0, k, 0, h], r: [w - k, w, 0, h], t: [0, w, h - k, h], b: [0, w, 0, k], m: [0, w, h / 2 - k / 2, h / 2 + k / 2], c: [0, k, 0, h], ul: [0, k, h / 2, h], lr: [w - k, w, 0, h / 2], cu: [w / 2 - k / 2, w / 2 + k / 2, h * .35, h] };
    for (const s of STROKES[ch]) { const [a, b, c, e] = R[s]; f.flat([[t + a, y + c], [t + b, y + c], [t + b, y + e], [t + a, y + e]], m, d); }
    t += cw + gap;
  }
}

// ---------------------------------------------------------------------------------------------
// The Eighth Regiment Armory, from the Chicago Daily News photograph of 25 June 1915.
function armory(building, B) {
  const { light, P, tri, quad, prism, face, faces, ring, pole } = B;
  const brick = mat(BRICK, 0x80604f), pale = mat(BRICK, 0xc2b08e), stone = mat(ASHLAR, 0xd3c9b2), felt = mat(ROOF, 0x575350), rev = 0x6b4735;
  const [front, range, drill] = building.parts, h = front.height_m;
  const x0 = Math.min(...front.pts.map(p => p[0])), x1 = Math.max(...drill.pts.map(p => p[0]));
  const s0 = Math.min(...drill.pts.map(p => p[1])), s1 = Math.max(...drill.pts.map(p => p[1])), n1 = Math.max(...front.pts.map(p => p[1]));
  prism(front.pts, -.6, h, brick, felt); prism(range.pts, -.6, h, brick, felt); prism(drill.pts, -.6, h, pale, null);
  // The drill hall's roof, ridge north and south, rising from the parapet at the front corner to
  // the plain pale gable the photograph shows.
  const mid = (x0 + x1) / 2, ridge = 23.6, ref = P(mid, (s0 + s1) / 2, h), slope = Math.hypot(mid - x0, ridge - h);
  for (const e of [x0 + .4, x1]) quad(P(e, s0, h), P(e, s1, h), P(mid, s1, ridge), P(mid, s0, ridge), [0, 0], [s1 - s0, 0], [s1 - s0, slope], [0, slope], felt, ref);
  for (const n of [s0, s1]) tri(P(x0, n, h), P(x1, n, h), P(mid, n, ridge), [0, h], [x1 - x0, h], [mid - x0, ridge], pale, ref);
  const gs = face([x0, s0], [x1, s0]);
  gs.flat([[0, -.6], [gs.len, -.6], [gs.len, h], [gs.len / 2, ridge], [0, h]], pale, .02);
  for (const [a, b, ya, yb] of [[0, gs.len / 2, h, ridge], [gs.len / 2, gs.len, ridge, h]]) gs.flat([[a, ya - .1], [b, yb - .1], [b, yb + .25], [a, ya + .25]], stone, .12);
  gs.box(14.5, 15.2, 0, .3, -.6, 15.5, pale); gs.box(25.2, 25.9, 0, .3, -.6, 15.5, pale);
  // Its iron fire escape: two doors, two landings and the flight between.
  const iron = mat(PLAIN, 0x34302b);
  for (const y of [5.2, 9.6]) {
    gs.opening(6.5, 1.05, y, 2.1, 0, DOORS, 0x8d7d62, .06); gs.box(5.6, y < 6 ? 12 : 8.2, .05, 1.15, y - .1, y, iron);
    if (!light) { gs.box(5.6, y < 6 ? 12 : 8.2, 1.1, 1.15, y + .95, y + 1.0, iron); for (let t = 5.6; t < (y < 6 ? 12 : 8.2); t += .8) gs.box(t, t + .04, 1.1, 1.15, y, y + .95, iron); }
  }
  gs.flat([[11.4, 5.2], [11.75, 5.2], [8.3, 9.6], [7.95, 9.6]], iron, 1.05);

  // The Giles Avenue front, laid out from its south end: a plain end block, two bays, the entrance
  // between round turrets, three bays, a narrow stair bay with its door, the north end block.
  const f = face([x0, n1], [x0, s0]), L = f.len, at = t => L - t;   // t measured from the south corner
  const strips = (a, b, d = .1) => { for (const y of [1.95, 2.95, 3.95]) f.box(at(b), at(a), 0, d, y, y + .42, stone); f.box(at(b), at(a), 0, d + .05, -.6, 1.3, stone); };
  f.box(0, L, -.1, .22, h - .3, h + .12, stone);
  f.box(0, L, 0, .07, -.6, 1.1, stone);
  const row = (c, n, w, y, ht, pairs) => {   // a row of sash under a stone head and over a stone sill
    const total = pairs ? 2 * 2.35 + .6 : n * w + (n - 1) * .42;
    f.box(at(c + total / 2 + .2), at(c - total / 2 - .2), 0, .16, y - .24, y, stone);
    if (pairs) for (const s of [-1, 1]) for (const q of [-.62, .62]) f.opening(at(c + s * 1.47 + q), 1.08, y, ht, 0, SASH + WHITE, rev);
    else for (let i = 0; i < n; i++) f.opening(at(c + (i - (n - 1) / 2) * (w + .42)), w, y, ht, 0, SASH + WHITE, rev);
  };
  const bays = [12.4, 21.2, 42.2, 51, 59.8], edges = [8, 16.8, 37.8, 46.6, 55.4, 64.2];
  for (const c of bays) {
    f.arc(at(c), 1.75, 2.35, 2.75, mat(BRICK, 0x6f4a37), .12, Math.PI / 2);
    f.opening(at(c), 4.7, 1.5, .25, 2.35, FAN + WHITE, rev, .06);
    f.box(at(c + 2.6), at(c - 2.6), 0, .16, 1.28, 1.5, stone);
    row(c, 4, 1.1, 5.9, 2.6, true); row(c, 3, 1.12, 10.4, 2.3);
    f.box(at(c + 2.9), at(c - 2.9), 0, .16, 13.0, 13.25, stone); if (!light) for (const q of [-2.9, 2.62]) f.box(at(c + q + .28), at(c + q), 0, .16, 12.55, 13.0, stone);
  }
  for (const e of edges) { f.box(at(e + .5), at(e - .5), 0, .3, -.6, h - .3, brick); strips(e - .52, e + .52, .34); }
  strips(0, 7.6, .16); strips(68.6, L, .16);
  f.box(at(7.4), at(.2), 0, .14, -.6, h - .3, brick); f.box(at(7.6), at(0), 0, .2, 13.0, 13.25, stone);
  f.opening(at(6.3), .32, 5.4, 7.2, .16, SASH, 0x3e2b22, .16);                    // the long slit in the end block
  // The stair bay and the north end.
  f.opening(at(66.4), 1.3, 0, 2.5, .65, DOORS, 0xb7ad98, .1); f.arc(at(66.4), 2.5, .7, 1.15, stone, .16);
  for (const y of [5.6, 9.6]) f.opening(at(66.4), .85, y, 2.4, 0, SASH + WHITE, rev);
  row(71.8, 3, 1.2, 5.9, 2.6); row(71.8, 3, 1.2, 10.4, 2.3); f.opening(at(71.8), 1.7, 1.5, 1.4, .85, FAN + WHITE, rev, .1);
  f.box(0, at(68.8), 0, .16, 13.0, 13.25, stone);
  // The entrance bay between the turrets.
  const c = 27.3, em = mat(ASHLAR, 0xdcd3bd);
  f.box(at(c + 3.6), at(c - 3.6), 0, .5, -.6, 5.2, em); f.opening(at(c), 3.9, 0, 2.35, 1.95, PORTAL, 0xc3b9a3, .53); f.arc(at(c), 2.35, 1.97, 2.7, em, .72);
  f.box(at(c + 3.7), at(c - 3.7), 0, .62, 5.2, 5.5, em);
  if (!light) for (const q of [-1.3, 0, 1.3]) f.box(at(c + q + .22), at(c + q - .22), .5, .74, 4.25, 5.2, em);
  row(c, 3, 1.25, 6.0, 2.5); f.box(at(c + 2.4), at(c - 2.4), 0, .14, 9.15, 10.05, em); row(c, 4, .95, 10.6, 2.2); f.box(at(c + 2.9), at(c - 2.9), 0, .16, 13.0, 13.25, stone);
  // The gable over it with its niche.
  f.flat([[at(c + 3.1), h - .3], [at(c - 3.1), h - .3], [at(c - 2.6), h + 1.3], [at(c), h + 3.5], [at(c + 2.6), h + 1.3]], brick, .24);
  B.prism([f.xy(at(c + 3.0), .2), f.xy(at(c - 3.0), .2), f.xy(at(c - 3.0), -.5), f.xy(at(c + 3.0), -.5)], h - .3, h + 1.2, brick, stone);
  for (const s of [-1, 1]) f.flat([[at(c), h + 3.45], [at(c + s * 2.65), h + 1.25], [at(c + s * 2.65), h + 1.6], [at(c), h + 3.8]], stone, .32);
  f.flat([[at(c + 2.6), h + 1.3], [at(c), h + 3.5], [at(c - 2.6), h + 1.3]].map(([t, y]) => [t, y]), brick, .24);
  f.opening(at(c), .95, h - .1, 1.3, .47, PORTAL, 0xd3c9b2, .3); f.arc(at(c), h + 1.2, .5, .75, stone, .33);
  for (const t of [c - 5.1, c + 5.1]) {
    const [e, n] = f.xy(at(t), .1), r = 1.45, th = h + 3.3;
    prism(ring(e, n, r), -.6, th, brick, stone);
    for (const y of [1.95, 2.95, 3.95, 9.6, 13.0, h + .3, h + 1.4, h + 2.4]) prism(ring(e, n, r + .06), y, y + .4, stone, stone);
    prism(ring(e, n, r + .1), -.6, 1.3, stone, stone);
    for (let i = 0; i < 6; i++) { const q = Math.PI * i / 3, k = (R, z) => [e + R * Math.cos(z), n + R * Math.sin(z)]; prism([k(r + .06, q - .3), k(r + .06, q), k(r + .06, q + .3), k(r - .4, q + .3), k(r - .4, q - .3)], th, th + .75, stone); }
    pole(e, n, th, th + 7);
  }
  // The south end block rises a step over the parapet.
  f.box(at(7.4), at(.2), -2, .2, h - .3, h + 1.5, brick); f.box(at(7.5), at(.1), -2.05, .3, h + 1.5, h + 1.8, stone);
  // The north side, the rear and the hall's east wall, which no photograph shows: the same storeys
  // in the plain pale brick of the south wall.
  for (const [g, wall] of [[face([x1, n1], [x0, n1]), brick], [face([x1, s0], [x1, n1]), pale]]) {
    const start = wall === pale ? s1 - s0 : 0, n = Math.floor((g.len - start) / 4.4), w = (g.len - start) / n;
    g.flat([[0, -.6], [g.len, -.6], [g.len, h], [0, h]], wall, .02); g.box(0, g.len, -.05, .2, h - .3, h + .1, stone);
    for (let i = 0; i < n; i++) for (const [y, ht] of [[1.6, 2.2], [5.9, 2.5], [10.4, 2.3]]) for (const q of [-.7, .7]) { const t = start + (i + .5) * w + q; g.opening(t, 1.1, y, ht, .18, SASH + WHITE, wall === pale ? 0x8d7d62 : rev); g.box(t - .65, t + .65, 0, .13, y - .16, y, stone); }
    for (let t = 7.6; t < start - 3; t += 7.6) g.box(t - .4, t + .4, 0, .35, -.6, h - .6, pale);
  }
}

// ---------------------------------------------------------------------------------------------
// The Lakeside Press, from the Commons series (files A, B and D) and the National Register form.
function lakeside(building, B) {
  const { light, prism, faces } = B;
  const brick = mat(BRICK, 0x8f5a4b), pier = mat(BRICK, 0x976051), stone = mat(ASHLAR, 0xd8cfba), felt = mat(ROOF, 0x5d5754);
  const panel = mat(PLAIN, 0x587a6c), tile = mat(PLAIN, 0x4e4038), rev = 0x5f3a30, medal = mat(CARVED, 0xc7bda6);
  const [main, tower] = building.parts;
  const H = main.height_m, first = 5.8, floor = 4.0, spring = first + 5 * floor + 1.7, eighth = first + 6 * floor + 1.7;
  prism(main.pts, -.6, H, brick, felt);
  const press = (f, bays, w) => {
    f.box(0, f.len, 0, .12, H - 1.0, H - .7, stone, false); f.box(-.05, f.len + .05, -.3, .35, H - .1, H + .3, tile);
    f.box(0, f.len, 0, .2, 4.75, 5.8, stone);                                      // the limestone lintel band
    for (let i = 0; i < bays; i++) {
      const t = (i + .5) * w, half = w / 2 - .85;
      // The ground storey: steel sash over a green panel, two printers' medallions above.
      f.opening(t, 2 * half, 1.45, 3.3, 0, STEEL + GREEN, 0xa79f8c, .06); f.box(t - half, t + half, 0, .1, -.6, 1.45, panel);
      if (!light) for (const q of [-1, 1]) f.flat(Array.from({ length: 10 }, (_, k) => [t + q * half * .5 + .38 * Math.cos(k * Math.PI / 5), 5.3 + .38 * Math.sin(k * Math.PI / 5)]), medal, .24);
      // Six floors in one tall bay under a segmental arch, green spandrels between them.
      for (let k = 0; k < 6; k++) {
        const y = first + k * floor;
        if (k < 5) f.opening(t, 2 * half, y + (k ? .05 : .1), floor - 1.0, 0, STEEL + GREEN, rev, .05);
        else f.opening(t, 2 * half, y, 1.95, .95, STEEL + GREEN, rev, .05);
        if (k < 5) { f.box(t - half, t + half, 0, .14, y + floor - .92, y + floor + .02, panel); if (!light) for (const q of [-.75, -.25, .25, .75]) f.flat([[-.17, .72], [-.17, .4], [0, .2], [.17, .4], [.17, .72]].map(([a, b]) => [t + q * half * .85 + a, y + floor - .92 + b]), mat(PLAIN, k % 2 ? 0xc9b58c : 0x7c5240), .17); }
      }
      const R = (half * half + .95 * .95) / 1.9;
      f.arc(t, first + 5 * floor + 1.95 + .95 - R, R + .02, R + .5, mat(ASHLAR, 0xcfc5af), .2, Math.asin(half / R));
      // The eighth storey: a pair of lights in green steel, square headed.
      f.opening(t, 2 * half - .7, first + 6 * floor + 1.6, 3.6, 0, STEEL + GREEN, rev, .05);
      if (!light) { f.box(t - .13, t + .13, 0, .22, first + 6 * floor + 1.6, first + 6 * floor + 5.2, panel); f.box(t - half + .35, t + half - .35, 0, .16, first + 6 * floor + 2.9, first + 6 * floor + 3.4, panel); }
    }
    for (let i = 0; i <= bays; i++) {
      const t = Math.min(f.len - .8, Math.max(.8, i * w));
      f.box(t - .85, t + .85, 0, .62, -.6, first, stone); f.box(t - .8, t + .8, 0, .6, first, spring + 1.2, pier);
      f.box(t - .5, t + .5, 0, .72, spring + .9, spring + 2.7, stone); f.box(t - .62, t + .62, 0, .42, spring + 1.2, H - 1.2, pier); f.box(t - .55, t + .55, 0, .5, H - 1.6, H - .2, stone);
      if (!light) f.box(t - .28, t + .28, .6, .8, 3.2, 5.2, medal);
    }
  };
  for (const f of faces(main.pts)) if (f.len > 8) { const bays = Math.max(1, Math.round(f.len / 6.1)); press(f, bays, f.len / bays); }
  // The tower: a limestone base, broad brick corners, three window stacks between deep piers, a
  // corbelled stone balcony, a tall arched stage and stone-capped corners.
  const T = tower.height_m, base = 9.6;
  prism(tower.pts, -.6, T, brick, felt);
  for (const f of faces(tower.pts)) {
    const L = f.len, c = L / 2;
    f.box(-.35, L + .35, 0, .7, -.6, base, stone); f.box(-.4, L + .4, 0, .85, base - 1.0, base - .1, medal);
    for (const q of [-2.5, 2.5]) { f.opening(c + q, 3.6, 0, 3.6, 0, q < 0 ? DOORS + GREEN : PORTAL, 0xa79f8c, .74); f.box(c + q - 2.3, c + q + 2.3, .7, 1.25, 4.0, 5.4, medal); }
    for (const q of [-3.6, -1.2, 1.2, 3.6]) f.opening(c + q, .85, 6.2, 1.6, .42, SASH, 0xa79f8c, .74);
    const cw = L * .285;                                                            // the broad corners
    for (const [a, b] of [[-.3, cw], [L - cw, L + .3]]) { f.box(a, b, 0, .75, base, T + .3, pier); f.box(a + .1, b - .1, -.1, .85, T + .3, T + 1.3, stone); }
    const w = L - 2 * cw, slot = w * .13, wide = w * .4;
    for (const q of [-1, 1]) f.box(c + q * (wide / 2 + (w / 2 - slot - wide / 2) / 2) - (w / 2 - slot - wide / 2) / 2, c + q * (wide / 2 + (w / 2 - slot - wide / 2) / 2) + (w / 2 - slot - wide / 2) / 2, 0, .6, base, T + .9, pier);
    const stack = (y0, n, step, arch) => {
      for (let k = 0; k < n; k++) for (const [t, ww] of [[c, wide], [c - w / 2 + slot / 2, slot], [c + w / 2 - slot / 2, slot]]) {
        const y = y0 + k * step, last = arch && k === n - 1;
        f.opening(t, ww, y, last ? step - .6 : step - .85, last ? ww * .32 : 0, STEEL + GREEN, rev, .05);
        if (!last) f.box(t - ww / 2, t + ww / 2, 0, .15, y + step - .85, y + step, panel);
      }
    };
    stack(base + .2, 7, 4.1, false); stack(41.4, 1, 4.6, true); stack(48.4, 3, 3.1, true);
    f.box(c - w / 2 - .3, c + w / 2 + .3, 0, 1.5, 38.7, 40.3, medal); f.box(c - w / 2 - .4, c + w / 2 + .4, 0, 1.65, 40.3, 40.6, stone);
    if (!light) for (let i = 0; i < 6; i++) { const t = c - w / 2 + (i + .5) * w / 6; f.box(t - .2, t + .2, 0, 1.2, 37.4, 38.7, stone); }
    for (const [a, b] of [[.4, cw - .4], [L - cw + .4, L - .4]]) for (const y of [36.6, 54]) f.box(a, b, .7, .86, y, y + .5, stone);
    f.box(c - w / 2, c + w / 2, -.1, .5, T, T + .5, tile);
  }
}

// ---------------------------------------------------------------------------------------------
// The Overton Hygienic Building, from the Commons photograph of the State and 36th Place corner.
function overton(building, B) {
  const { light, prism, face } = B;
  const brick = mat(BRICK, 0x844c40), tc = mat(ASHLAR, 0xe8e2d1), crest = mat(CARVED, 0xded7c4), felt = mat(ROOF, 0x54504c), rev = 0xbdb6a4;
  const [p] = building.parts, h = p.height_m, rows = [5.75, 9.15, 12.55], ht = 2.15;
  const e0 = Math.min(...p.pts.map(q => q[0])), e1 = Math.max(...p.pts.map(q => q[0])), n0 = Math.min(...p.pts.map(q => q[1])), n1 = Math.max(...p.pts.map(q => q[1]));
  prism(p.pts, -.6, h - .6, brick, felt);
  const parapet = (f, a, b, y0, y1) => { f.box(a, b, -.35, .05, y0, y1, brick, false); f.box(a - .05, b + .05, -.42, .16, y1, y1 + .24, tc); };
  // A corner pavilion: three single lights a floor between white uprights, a scrolled crest over.
  const pavilion = (f, c, w, high) => {
    for (const q of [-1, 1]) f.box(c + q * w / 2 - .22, c + q * w / 2 + .22, 0, .14, 5.1, 15.2, tc);
    f.box(c - w / 2 - .22, c + w / 2 + .22, 0, .2, 15.0, 15.35, tc);
    rows.forEach((y, k) => { for (const i of [-1, 0, 1]) { const t = c + i * w * .3; f.box(t - w * .13, t + w * .13, 0, .1, y - .16, y + ht + .14, tc, false); f.opening(t, w * .21, y, ht, 0, SASH + WHITE, rev, .11); } });
    f.box(c - w / 2 - .45, c + w / 2 + .45, -.4, .1, h - .6, h + high, brick, false);
    const line = [[-.5, 0], [.5, 0], [.5, .35], [.4, .35], [.36, .7], ...Array.from({ length: 7 }, (_, i) => [.32 - .64 * i / 6, .7 + .85 * Math.sin(Math.PI * (i + .6) / 7.2)]), [-.36, .7], [-.4, .35], [-.5, .35]];
    f.flat(line.map(([x, y]) => [c + x * (w + .9), h + high - .25 + y]), crest, .13); f.box(c - w / 2 - .5, c + w / 2 + .5, -.45, .12, h + high - .25, h + high + .05, tc);
    if (!light) f.flat([[-.32, .1], [.32, .1], [.32, -.65], [0, -1.15], [-.32, -.65]].map(([x, y]) => [c + x, h + high + y]), crest, .2);
  };
  const shop = (f, t, w) => { f.box(t - w / 2 - .22, t + w / 2 + .22, 0, .1, .35, 4.05, tc, false); f.opening(t, w, .1, 3.7, 0, SHOP + WHITE, rev, .12); };
  const s = face([e0, n1], [e0, n0]);       // State Street, north to south
  s.box(0, s.len, 0, .32, 4.45, 5.05, tc); s.box(0, s.len, 0, .12, -.6, .35, mat(ASHLAR, 0xb9b3a4)); s.box(0, s.len, 0, .14, 15.15, 15.4, tc);
  pavilion(s, 2.9, 4.4, .9); pavilion(s, s.len - 3.4, 5.4, 1.5); parapet(s, 5.6, s.len - 6.6, h - .6, h + .1);
  s.box(9.5, 19, -.4, .2, h - .1, h + 1.0, tc);                                       // the name panel
  const mids = [8.4, 13.4, 18.9, 24.8, 30.4];
  for (const [i, c] of mids.entries()) {
    const w = i < 2 ? 3.7 : 4.5;
    s.box(c - w / 2 - .2, c + w / 2 + .2, 0, .08, 5.1, 11.65, tc, false); s.box(c - .32, c + .32, .02, .1, 5.1, 11.4, brick, false); s.box(c - w / 2, c + w / 2, .02, .1, 8.12, 8.95, brick, false);
    for (const y of rows.slice(0, 2)) for (const q of [-1, 1]) for (const r of [-1, 1]) s.opening(c + q * w * .285 + r * w * .105, w * .185, y, ht, 0, SASH + WHITE, rev, .12);
    s.box(c - w / 2 - .2, c + w / 2 + .2, 0, .08, 12.35, 15.0, tc, false); for (const q of [-1.5, -.5, .5, 1.5]) s.opening(c + q * w * .245, w * .215, 12.55, ht, 0, SASH + WHITE, rev, .1);
    if (i !== 2) shop(s, c, w + .1);
  }
  shop(s, 2.9, 4.1); shop(s, s.len - 3.4, 5.2);
  s.box(16.2, 21.6, 0, .4, -.6, 4.45, tc); s.opening(18.9, 1.9, .1, 3.2, 0, DOORS, rev, .43); for (const q of [-1.85, 1.85]) s.opening(18.9 + q, .9, .9, 2.4, 0, SASH + WHITE, rev, .43);
  const w = face([e0, n0], [e1, n0]);       // 36th Place
  w.box(0, w.len, 0, .32, 4.45, 5.05, tc); w.box(0, w.len, 0, .14, 15.15, 15.4, tc); w.box(0, w.len, 0, .12, -.6, .35, mat(ASHLAR, 0xb9b3a4));
  pavilion(w, 3.1, 4.8, 1.5); parapet(w, 6.0, w.len, h - .6, h + .1); shop(w, 1.9, 1.9); shop(w, 4.5, 1.9);
  for (const c of [7.6, 10.4, 13.7, 16.1, 19.6]) {
    const ww = c > 19 ? .8 : 1.35;
    for (const y of rows) { w.box(c - ww / 2 - .16, c + ww / 2 + .16, 0, .09, y - .2, y + ht + .16, tc, false); w.opening(c, ww, y, ht, 0, SASH + WHITE, rev, .11); }
    w.opening(c, ww, 2.6, 1.2, 0, SASH + WHITE, 0x5f3329, .05);
  }
  for (const g of [face([e1, n0], [e1, n1]), face([e1, n1], [e0, n1])]) {
    parapet(g, 0, g.len, h - .6, h - .1); const n = Math.floor(g.len / 3.4), ww = g.len / n;
    for (let i = 0; i < n; i++) for (const y of [1.6, ...rows]) { const t = (i + .5) * ww; g.opening(t, 1.1, y, 1.9, .16, SASH + WHITE, 0x5f3329, .04); g.box(t - .65, t + .65, 0, .12, y - .14, y, tc); }
  }
}

// ---------------------------------------------------------------------------------------------
// The Chicago Bee Building, from the Commons elevation of 2007: t runs south along State Street.
function bee(building, B) {
  const { light, prism, face, faces } = B;
  const pale = mat(ASHLAR, 0xc3d6b8), leaf = mat(CARVED, 0x6f9a76), reed = mat(PLAIN, 0x8fae8c), black = mat(ASHLAR, 0x22252a), gold = mat(PLAIN, 0xc79c42);
  const brick = mat(BRICK, 0x864e42), felt = mat(ROOF, 0x54504c), stone = mat(ASHLAR, 0xd3cab6), rev = 0x8ea088;
  const [front, annex, rear] = building.parts, h = front.height_m;
  prism(front.pts, -.6, h - .35, brick, felt); prism(annex.pts, -.6, annex.height_m, brick, felt); prism(rear.pts, -.6, rear.height_m, brick, felt);
  const west = q => faces(q.pts).filter(f => f.len > 6).sort((a, b) => a.xy(a.len / 2, 0)[0] - b.xy(b.len / 2, 0)[0])[0];
  const f = west(front), L = f.len, k = L / 22.9;
  f.box(-.02, L + .02, -.4, .03, 5.5, h - .3, pale, false);
  // Raised blocks with single or paired lights; the triple lights sit back between them.
  for (const [a, b, ts] of [[0, 2.3, [1.1]], [6, 9.2, [6.8, 8.3]], [13.4, 16.7, [14.3, 15.7]], [20.6, 22.9, [21.7]]]) {
    // Each block is built round its windows, so their glass sits back in it.
    const cuts = [a, ...ts.flatMap(t => [t - .46, t + .46]), b];
    for (let i = 0; i < cuts.length; i += 2) f.box(cuts[i] * k, cuts[i + 1] * k, 0, .2, 5.9, h, pale);
    for (const t of ts) {
      f.box((t - .46) * k, (t + .46) * k, 0, .2, 11.9, h, pale); f.box((t - .46) * k, (t + .46) * k, 0, .16, 11.4, 11.9, reed);
      f.box((t - .46) * k, (t + .46) * k, 0, .14, 8.0, 9.8, reed); f.box((t - .46) * k, (t + .46) * k, 0, .2, 5.9, 6.4, pale);
      if (!light) for (let i = 0; i < 6; i++) f.box((t - .4 + i * .15) * k, (t - .34 + i * .15) * k, .1, .19, 8.0, 9.75, pale);
      for (const [y, ht] of [[6.4, 1.6], [9.8, 1.6]]) f.opening(t * k, .92 * k, y, ht, 0, SASH, rev, .05);
      f.flat([[-.2, 12.35], [.2, 12.35], [.2, 12.75], [-.2, 12.75]].map(([x, y]) => [t * k + x, y]), leaf, .22);
    }
    for (const [x0, x1] of cuts.reduce((o, c, i) => i % 2 ? [...o, [cuts[i - 1], c]] : o, [])) {
      f.box(x0 * k, x1 * k, .1, .24, 11.0, 11.6, leaf);
      if (!light && x1 - x0 > .55) for (const q of [.3, .5, .7]) f.box((x0 + (x1 - x0) * q) * k - .025, (x0 + (x1 - x0) * q) * k + .025, .1, .23, 7, 11, reed);
    }
    f.box(a * k - .03, b * k + .03, -.35, .26, h, h + .16, pale);
  }
  for (const [a, b, ts, mid] of [[2.3, 6, [2.7, 3.9, 5.2]], [9.2, 13.4, [10, 11.3, 12.6], 1], [16.7, 20.6, [17.4, 18.7, 20]]]) {
    for (const t of ts) {
      for (const [y, ht] of [[6.1, 1.9], [9.5, 1.9]]) f.opening(t * k, .9 * k, y, ht, 0, SASH, rev, .05);
      f.box((t - .45) * k, (t + .45) * k, 0, .08, 8.0, 9.5, leaf); f.box((t - .45) * k, (t + .45) * k, 0, .08, 11.5, mid ? 13 : 12.1, leaf);
    }
    for (const t of [(ts[0] + ts[1]) / 2, (ts[1] + ts[2]) / 2]) { f.box((t - .16) * k, (t + .16) * k, 0, .17, 5.9, mid ? h : 12.3, pale); f.box((t - .1) * k, (t + .1) * k, .1, .2, 11.5, mid ? 13 : 12.2, leaf); }
    f.box(a * k, b * k, -.35, .12, h - .35, h - .15, pale);
  }
  // The higher middle of the parapet with its long panel.
  f.box(8 * k, 14.9 * k, -.5, .1, h - .3, h + 1.2, pale); f.box(8 * k - .05, 14.9 * k + .05, -.55, .16, h + 1.2, h + 1.36, pale);
  f.flat([[9.1, h + .3], [13.8, h + .3], [13.8, h + .95], [9.1, h + .95]].map(([t, y]) => [t * k, y]), mat(PLAIN, 0x8a8a80), .12);
  for (const t of [8.5, 14.4]) f.flat([[-.3, .3], [.3, .3], [.3, .95], [-.3, .95]].map(([x, y]) => [t * k + x, h + y]), leaf, .13);
  // The street storey: a reeded green band, black glazed terra cotta edged in gold, the shops.
  for (let i = 0; i < 3; i++) f.box(0, L, 0, .3 - i * .04, 5.5 + i * .14, 5.62 + i * .14, reed);
  f.box(0, L, 0, .24, 4.45, 5.5, black); f.box(0, L, 0, .28, 4.28, 4.45, gold); f.box(0, L, 0, .16, 4.05, 4.28, stone);
  f.box(0, L, 0, .05, -.6, 4.05, black);
  for (const c of [1.35, 21.55]) {
    for (const q of [-1, 1]) { f.box((c + q * .95) * k - .24, (c + q * .95) * k + .24, 0, .28, -.6, 4.3, black); if (!light) for (const z of [-.1, 0, .1]) f.box((c + q * .95) * k + z - .02, (c + q * .95) * k + z + .02, .28, .31, .3, 3.5, gold); }
    f.opening(c * k, 1.35, .1, 2.6, 0, DOORS, 0x22252a, .08); f.box(c * k - .7, c * k + .7, 0, .2, 2.75, 4.1, mat(CARVED, 0xc79c42));
  }
  for (const [a, b] of [[2.75, 8.2], [8.5, 12.5], [14.0, 20.2]]) f.opening((a + b) / 2 * k, (b - a) * k, .1, 3.9, 0, SHOP + WHITE, 0x22252a, .1);
  f.opening(13.25 * k, 1.15, .1, 3.9, 0, DOORS + WHITE, 0x22252a, .1);
  // The plain brick building beside it.
  const a = west(annex), H = annex.height_m;
  a.box(0, a.len, -.05, .16, H - .1, H + .25, stone); a.box(.4, a.len - .4, 0, .16, 3.75, 4.35, stone);
  a.opening(a.len / 2, a.len - 1.3, .1, 3.55, 0, SHOP, rev, .05);
  for (const q of [.22, .5, .78]) { a.opening(q * a.len, 1.1, 5.2, 1.9, 0, SASH + WHITE, 0x5b362e, .05); a.box(q * a.len - .7, q * a.len + .7, 0, .12, 5.0, 5.2, stone); }
  // Sash on the back and side walls, which no photograph shows.
  for (const part of [front, annex, rear]) for (const g of faces(part.pts)) {
    if (g === f || g === a || g.len < 6 || g.xy(g.len / 2, 0)[0] < 920) continue;
    const n = Math.floor(g.len / 3.5), w = g.len / n, top = part.height_m;
    for (let i = 0; i < n; i++) for (let y = 1.4; y + 2 < top - .4; y += 3.5) { if (part === front && y < 7.5 && g.xy(g.len / 2, 0)[0] > 931) continue; g.opening((i + .5) * w, 1.05, y, 1.9, .14, SASH + WHITE, 0x5b362e, .04); }
  }
}

const DRAW = { chicago_coliseum_1933: coliseum, eighth_regiment_armory_1933: armory, lakeside_press_1933: lakeside, overton_hygienic_1933: overton, chicago_bee_1933: bee };
export const isSouthHall = id => Object.hasOwn(DRAW, id);

export function createSouthHall(building, ground, confidence, detail) {
  const light = detail === 'light', B = builder(building, ground, light);
  DRAW[building.id](building, B);
  const geometry = new THREE.BufferGeometry(), count = B.positions.length / 3;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(B.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(B.colors, 3));
  geometry.setAttribute('aHall', new THREE.Float32BufferAttribute(B.hall, 4));
  geometry.setAttribute('aCell', new THREE.Float32BufferAttribute(B.cell, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(count).fill(1), 1));
  geometry.computeVertexNormals();
  smoothRuns(geometry, [[0, count, 32]]);
  geometry.computeBoundingSphere();
  geometry.userData.openings = B.openings();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 });
  finish(material);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:city:' + building.id;
  mesh.castShadow = !light;
  mesh.receiveShadow = true;
  return [mesh];
}

const VARY = `varying vec4 vHall;
varying vec3 vCell;
varying vec3 vHallN;
varying vec3 vHallP;
`;
const GLSL = `
float fBox(float x, float h, float aa) { return clamp((h - abs(x)) / max(aa, 1e-4) + 0.5, 0.0, 1.0); }
${southWallGLSL.slice(southWallVarying.length)}
float hallNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(southHash(i), southHash(i + vec2(1., 0.)), f.x), mix(southHash(i + vec2(0., 1.)), southHash(i + 1.), f.x), f.y);
}
// Rock-faced ashlar: courses about 34 cm, some split in two, stones of uneven length, each one
// bulging from a tooled joint, lit from above in its own colour so it still reads in the shade.
vec3 hallRock(vec3 tint, vec2 p, float px, float checked, out float relief) {
  float rh = .34, row = floor(p.y / rh), v = fract(p.y / rh), s = southHash(vec2(row, 3.1)), w = .46 + .3 * s;
  float x = p.x / w + s * 17., i = floor(x), f = x - i;
  float jl = (southHash(vec2(i, row)) - .5) * .5, jr = (southHash(vec2(i + 1., row)) - .5) * .5;
  if (f < jl) { i -= 1.; f += 1.; jr = jl; jl = (southHash(vec2(i, row)) - .5) * .5; }
  else if (f > 1. + jr) { i += 1.; f -= 1.; jl = jr; jr = (southHash(vec2(i + 1., row)) - .5) * .5; }
  float half2 = step(.66, southHash(vec2(i + 5.3, row + 9.7))), sub = 0.;
  if (half2 > .5) { v *= 2.; sub = floor(v); v = fract(v); rh *= .5; }
  float edge = min(min(f - jl, 1. + jr - f) * w, min(v, 1. - v) * rh);
  float id = southHash(vec2(i * 1.7 + sub * .37, row + .5));
  float n = hallNoise(p * vec2(9., 12.)) * .62 + hallNoise(p * vec2(23., 27.)) * .38;
  float up = hallNoise((p + vec2(.012, .035)) * vec2(9., 12.)) * .62 + hallNoise((p + vec2(.012, .035)) * vec2(23., 27.)) * .38;
  float close = 1. - smoothstep(.02, .09, px), mid = 1. - smoothstep(.1, .42, px);
  float bulge = smoothstep(0., .06, edge);
  relief = .03 * bulge * (.5 + n) * close;
  vec3 face = tint * mix(vec3(.8, .81, .83), vec3(1.17, 1.14, 1.08), id);
  if (checked > .5) face = tint * mix(.74, 1.2, mod(floor(p.x / .55) + floor(p.y / .37), 2.));
  face *= 1. + close * ((n - up) * .95 * bulge + (n - .5) * .3);
  face *= 1. + .2 * (smoothstep(.55, 1., v) - smoothstep(.45, 0., v)) * mix(.55, 1., close);
  float joint = (1. - smoothstep(.007, .016 + px, edge)) * mid;
  face = mix(face, tint * .56, joint * mix(.4, .78, close));
  return mix(tint, face, max(mid, .25)) * (.93 + .14 * hallNoise(p * vec2(.55, .3)));
}
vec3 hallBrick(vec3 tint, vec2 p, vec2 aa) {
  vec3 c = southMasonry(tint, p, aa, .37, 0.);
  // What brick keeps once its joints are too fine to see: patches of a kiln load, the darker
  // header course every sixth, and rain-wash.
  float px = max(aa.x, aa.y), far = smoothstep(.012, .06, px);
  c *= 1. + (hallNoise(p * vec2(1.7, 2.6)) - .5) * .2 + (hallNoise(p * vec2(5.1, 7.3)) - .5) * .17;
  float course = fract(p.y / .414);
  c *= 1. - far * .075 * fBox((course - .5) * .414, .034, max(px, .012)) * (1. - smoothstep(.12, .3, px));
  return c * (1.12 + .12 * hallNoise(vec2(p.x * 1.3, p.y * .12)));
}
vec3 hallAshlar(vec3 tint, vec2 p, float px) {
  vec2 size = vec2(.92, .46), g = p / size; g.x += .5 * mod(floor(g.y), 2.);
  vec2 d = (.5 - abs(fract(g) - .5)) * size;
  float joint = (1. - smoothstep(.003, .009 + px, min(d.x, d.y))) * (1. - smoothstep(.05, .2, px));
  vec3 c = tint * (.9 + .17 * southHash(floor(g) + 2.3));
  c *= 1. + (hallNoise(p * vec2(17., 14.)) - .5) * .12 * (1. - smoothstep(.02, .08, px)) + (hallNoise(p * vec2(1.1, .5)) - .5) * .16;
  return c * (1. - .34 * joint);
}
// Carved terra cotta: foliage in low relief, each panel mirrored about its middle.
vec3 hallCarved(vec3 tint, vec2 p, float px) {
  vec2 g = p / vec2(.62, .54), q = vec2(abs(fract(g.x) - .5) * .62, p.y);
  float s = southHash(vec2(floor(g.x), 3.)) * 40., a = hallNoise(q * vec2(9., 7.) + s), b = hallNoise(q * vec2(21., 17.) + s + 4.);
  float vein = 1. - abs(2. * hallNoise(q * vec2(12., 10.) + vec2(a * 1.6, s)) - 1.);
  float on = smoothstep(.38, .82, vein * .72 + b * .42), up = hallNoise((q + vec2(0., .025)) * vec2(21., 17.) + s + 4.);
  return tint * mix(.94, mix(.7, 1.1, on) * (1. + (b - up) * .7), 1. - smoothstep(.02, .09, px));
}
vec3 hallRoof(vec3 tint, vec2 p, float px) {
  float lap = fract(p.y / .92) * .92;
  vec3 c = tint * (.88 + .24 * hallNoise(p * vec2(.35, .8)) + .1 * (southHash(vec2(floor(p.x / 2.4 + .5 * mod(floor(p.y / .92), 2.)), floor(p.y / .92))) - .5));
  c *= 1. - .3 * fBox(lap - .03, .03, max(px, .01)) * (1. - smoothstep(.12, .5, px));
  return c * (1. + (southHash(floor(p * 34.)) - .5) * .2 * (1. - smoothstep(.01, .05, px)));
}
// How far a point lies inside an opening w wide, square to its spring and then rise of arch.
float hallIn(vec2 p, vec3 o) {
  float d = min(.5 * o.x - abs(p.x), p.y);
  if (o.z <= .001) return min(d, o.y - p.y);
  float R = (o.x * o.x * .25 + o.z * o.z) / (2. * o.z);
  return p.y < o.y ? d : min(d, R - length(p - vec2(0., o.y + o.z - R)));
}
vec3 hallOpening(vec3 wall, vec2 p, vec3 o, float type, vec3 eyeAt, float px, out vec3 glow) {
  float fill = mod(floor(type), 10.), paint = floor(type / 10.), seed = floor(fract(type) * 64.) / 64.;
  bool sash = fill < .5, steel = fill > .5 && fill < 1.5, fan = fill > 1.5 && fill < 2.5, doors = fill > 2.5 && fill < 3.5, portal = fill > 3.5 && fill < 4.5, shop = fill > 4.5;
  float depth = portal ? 1.1 : doors || fan ? .3 : .17, H = o.y + o.z;
  vec2 slope = clamp(eyeAt.xy / max(eyeAt.z, .15), vec2(-6.), vec2(6.)), q = p - slope * depth;
  float inside = hallIn(q, o), aa = max(px, .002);
  glow = vec3(0.);
  vec3 reveal = wall * (q.y > H - .02 ? .42 : abs(q.x) > .5 * o.x ? .72 : 1.05);
  float seen = clamp(inside / aa + .5, 0., 1.);
  if (seen <= 0.) return reveal;
  vec3 frame = paint < .5 ? vec3(.072, .05, .036) : paint < 1.5 ? vec3(.115, .235, .185) : vec3(.62, .585, .5);
  // The bars: how much of this point is frame.
  float bar = 1. - clamp((inside - (steel ? .035 : .075)) / aa + .5, 0., 1.), leaf = 0., pane = seed;
  if (sash) {
    bar = max(bar, fBox(q.y - .52 * H, .035, aa)); if (o.x > .8) bar = max(bar, fBox(q.x, .017, aa) * step(.35, seed));
    pane += .3 * step(.52 * H, q.y);
  } else if (steel) {
    float n = max(2., floor(o.x / .42 + .5)), m = max(2., floor(H / .5 + .5)), cx = (q.x / o.x + .5) * n, cy = q.y / H * m;
    float main = max(1., floor(n / 4. + .5));
    float thin = max(fBox((fract(cx + .5) - .5) * o.x / n, .014, aa), fBox((fract(cy + .5) - .5) * H / m, .014, aa));
    bar = max(bar, thin * mix(.42, 1., 1. - smoothstep(.02, .09, px)));
    float k = floor(n / main); bar = max(bar, fBox((fract(cx / k + .5) - .5) * k * o.x / n, .04, aa));
    pane += southHash(floor(vec2(cx, cy)) + seed * 31.) * .5 * (1. - smoothstep(.03, .12, px));
  } else if (fan) {
    float n = max(2., floor(o.x / .62 + .5)), cx = (q.x / o.x + .5) * n, span = o.x / n, u = (fract(cx) - .5) * span;
    bar = max(bar, fBox((fract(cx + .5) - .5) * span, .026, aa));
    float k = max(1., floor(n / 3. + .5)); bar = max(bar, fBox((fract((cx - .5 * n) / k + (mod(floor(n / k + .5), 2.) > .5 ? 0. : .5)) - .5) * k * span, .055, aa));
    float head = .3 * H; bar = max(bar, fBox(length(vec2(u, max(q.y - head, 0.))) - .46 * span, .02, aa) * step(head, q.y) * step(q.y, head + span));
    pane += southHash(vec2(floor(cx), step(head, q.y) + seed * 17.)) * .4;
  } else if (doors || portal) {
    float n = max(1., floor(o.x / .98 + .5)); if (portal) n = 6.;
    float cx = (q.x / o.x + .5) * n, span = o.x / n, u = (fract(cx) - .5) * span, y = q.y, dh = min(o.y - .12, 2.25);
    float panes = southBox(vec2(u, y - dh * .68), vec2(span * .5 - .15, dh * .2), vec2(aa));
    float low = southBox(vec2(u, y - dh * .22), vec2(span * .5 - .15, dh * .13), vec2(aa));
    leaf = step(y, dh);
    bar = max(bar, max(fBox((fract(cx + .5) - .5) * span, leaf > .5 ? .022 : .035, aa), fBox(y - dh - .06, .07, aa)));
    bar = max(bar, leaf * (portal ? 1. - panes : 1. - .85 * panes * step(.4, seed)));
    frame = paint > .5 && paint < 1.5 ? frame : mix(vec3(.085, .046, .028), vec3(.055, .062, .05), step(.5, seed));
    frame *= 1. - .22 * low * leaf + .25 * fBox(abs(u) - (span * .5 - .15), .012, aa) * leaf;
    frame *= 1. - .6 * fBox((fract(cx + .5) - .5) * span, .012, aa) * leaf;
  } else {
    float n = max(2., floor(o.x / 1.5 + .5)), cx = (q.x / o.x + .5) * n, span = o.x / n, tr = H - .72;
    bar = max(bar, max(fBox((fract(cx + .5) - .5) * span, .03, aa), fBox(q.y - tr, .045, aa)));
    if (q.y > tr) bar = max(bar, fBox((fract(cx * 3. + .5) - .5) * span / 3., .014, aa));
    if (q.y < .5) { bar = 1.; frame = vec3(.09, .06, .045) * (1. - .4 * fBox((fract(cx) - .5) * span, span * .38, aa) * fBox(q.y - .25, .15, aa)); }
  }
  // The glass: a dim room, some with a drawn blind, and the street and sky it throws back.
  float day = 1. - uSouthNight, sideways = length(eyeAt.xz) + .001, rise = -eyeAt.y / sideways + (pane - .5) * .03;
  float az = eyeAt.x / max(eyeAt.z, .2) * 3.5 + q.x * .13 + pane * .21;
  float roofs = .1 + .17 * southHash(vec2(floor(az), 4.)), sky = smoothstep(roofs - .02, roofs + .02, rise);
  float graze = pow(1. - clamp(eyeAt.z / (length(eyeAt) + .001), 0., 1.), 3.);
  vec3 room = mix(vec3(.03, .032, .034), vec3(.075, .068, .056), southHash(vec2(seed * 91., floor(q.x * 1.4)))) * (.6 + .6 * q.y / max(H, .1));
  float drawn = sash ? step(.45, seed) * smoothstep(-aa, aa, q.y - H * (.95 - .75 * fract(seed * 7.7))) : steel ? step(.7, seed) * smoothstep(-aa, aa, q.y - H * .62) * .45 : 0.;
  room = mix(room, vec3(.36, .33, .26), drawn * .8);
  vec3 mirror = mix(vec3(.075, .068, .06) * (.7 + .6 * southHash(vec2(floor(az * 2.3), floor(rise * 21.)))), mix(vec3(.4, .46, .53), vec3(.2, .31, .46), smoothstep(.15, .95, rise)), sky);
  float glass = seen * (1. - bar);
  glow = mirror * (.3 + .55 * graze) * (.75 + .5 * fract(pane * 5.1)) * day * glass * (1. - .45 * drawn);
  if (uSouthNight > 0.) {
    float on = step(southHash(vec2(seed * 53., portal ? 1. : 7.)), portal || shop ? max(uSouthShop, .55) : uSouthShare);
    glow += uSouthNight * on * mix(vec3(1., .5, .18), vec3(1., .66, .33), seed) * (portal ? .24 : .16) * (.35 + .85 * q.y / max(H, .1)) * glass;
  }
  vec3 c = mix(room, frame, bar);
  c *= .55 + .45 * smoothstep(0., .3, min(inside, H - q.y));       // the head's shadow on the glass
  return mix(reveal, c, seen);
}
`;

function finish(material) {
  material.customProgramCacheKey = () => 'south-halls-1';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, southNight);
    shader.vertexShader = 'attribute vec4 aHall;\nattribute vec3 aCell;\n' + VARY + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vHall = aHall; vCell = aCell; vHallP = (modelMatrix * vec4(transformed, 1.)).xyz; vHallN = mat3(modelMatrix) * normal;`);
    shader.fragmentShader = VARY + GLSL + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  float hallRelief = 0.;
  vec3 hallGlow = vec3(0.);
  vec2 hallAA = max(fwidth(vCell.xy), vec2(1e-4));
  float hallPx = min(max(hallAA.x, hallAA.y), 2. * min(hallAA.x, hallAA.y) + .01);
  {
    vec3 hallTint = diffuseColor.rgb, n = normalize(vHallN);
    float k = floor(vHall.x + .5);
    if (k > 5.5) diffuseColor.rgb = hallCarved(hallTint, vCell.xy, hallPx);
    else if (k > 4.5) diffuseColor.rgb = hallAshlar(hallTint, vCell.xy, hallPx);
    else if (k > 3.5) {
      vec3 toEye = cameraPosition - vHallP, along = normalize(vec3(n.z, 0., -n.x) + vec3(1e-5, 0., 0.));
      diffuseColor.rgb = hallOpening(hallTint, vCell.xy, vHall.yzw, vCell.z, vec3(dot(toEye, along), toEye.y, abs(dot(toEye, n))), hallPx, hallGlow);
    }
    else if (k > 2.5) diffuseColor.rgb = hallRoof(hallTint, vCell.xy, hallPx);
    else if (k > 1.5) diffuseColor.rgb = hallBrick(hallTint, vCell.xy, hallAA);
    else if (k > .5) diffuseColor.rgb = hallRock(hallTint, vCell.xy, hallPx, vCell.z, hallRelief);
    else diffuseColor.rgb = hallTint * (.94 + .12 * hallNoise(vCell.xy * 6.));
    // Soot and splash at the foot of every wall.
    if (k < 2.5 || k > 4.5) diffuseColor.rgb *= .74 + .26 * smoothstep(-.1, .9, vCell.y + step(.7, abs(n.y)) * 9.);
  }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (vHall.x > .5 && vHall.x < 1.5) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (dFdx(hallRelief) * r1 + dFdy(hallRelief) * r2);
    normal = normalize(max(abs(det), 1e-9) * normal - .8 * grad);
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += hallGlow;`);
  };
}
