// T-4093. The machinery of the Water Works' engine room and the Galena elevator, and the O'Leary
// barn's ladder to the loft, drawn into their rooms' own batches. Coordinates are works-1871.mjs's.
//
// Engines: Andreas (vol. 2, p. 69) names four in 1871 (two of the old works', Quintard's of 1867
// and a fourth from Pittsburgh) and says nothing of their form; they are drawn as the vertical
// walking-beam pumping engines of the period (a cylinder, the beam on an entablature carried by
// columns, a flywheel, the pump rods going down to the pumps below the floor). Elevator: the legs
// (wooden trunks divided in two), the forty-bushel measures under the garners and the spouts are
// Trollope's (1862); posts, hoppers and their places are reconstructed. L-1871-fire-places-interiors-4093.

const TAU = 2 * Math.PI;
// T-4093 review: the engines' iron a dark painted green, near black (it read pastel at 74, 96, 78)
const GREEN = [38, 52, 42], BLACK = [46, 46, 48], STEEL = [236, 236, 240], RED = [150, 62, 48];
const STONE = [198, 188, 170], PINE = [255, 255, 255], DARK_PINE = [150, 132, 112], STRAW = [236, 206, 128];
const PAPER = [250, 246, 232], SOOT = [70, 62, 56];
// T-4091: brass is the pale plaster tinted (the batches carry no 'brass' class; those faces were dropped)
const BRASS = [214, 174, 96];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

/** Shapes drawn into one room's batches: planar facets with metre UVs. */
export function painter(B, room, tags) {
  /** `round` (a unit normal a point) shades the facet as the curve it is a side of. */
  const face = (cls, tint, pts, n = null, round = null) => {
    const [a, b, c] = pts;
    const u = unit(sub(b, a)), normal = unit(cross(u, sub(c, a))), v = unit(cross(normal, u));
    const uv = pts.map((p) => [dot(sub(p, a), u), dot(sub(p, a), v)]);
    const nn = n ? (dot(normal, n) < 0 ? normal.map((t) => -t) : normal) : normal;
    B.poly(cls, room.level, pts, uv, nn, tags.trim, tint, 0, round);
  };
  /** An axis-aligned box; `bottom` draws its underside too. */
  const box = (cls, tint, x0, y0, z0, x1, y1, z1, bottom = false) => {
    const P = (x, y, z) => [x, y, z];
    face(cls, tint, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], [0, 1, 0]);
    if (bottom) face(cls, tint, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], [0, -1, 0]);
    face(cls, tint, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], [0, 0, -1]);
    face(cls, tint, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], [0, 0, 1]);
    face(cls, tint, [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], [-1, 0, 0]);
    face(cls, tint, [P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], [1, 0, 0]);
  };
  /**
   * A cylinder along x, y or z; `c` is its centre across the axis, a0..a1 along it. Its sides
   * shade round (each corner takes the shaft's own normal there: the 1871 smooth sweep,
   * 2026-12-24); its caps stay flat, so the rim keeps its edge.
   */
  const cyl = (cls, tint, axis, c, r, a0, a1, n = 14, caps = true) => {
    const at = (t, a, rr = r) => {
      const p = c[0] + rr * Math.cos(t), q = c[1] + rr * Math.sin(t);
      return axis === 'y' ? [p, a, q] : axis === 'x' ? [a, p, q] : [p, q, a];
    };
    const out = (t) => { const p = Math.cos(t), q = Math.sin(t); return axis === 'y' ? [p, 0, q] : axis === 'x' ? [0, p, q] : [p, q, 0]; };
    const ax = axis === 'y' ? [0, 1, 0] : axis === 'x' ? [1, 0, 0] : [0, 0, 1];
    for (let i = 0; i < n; i++) {
      const t0 = TAU * i / n, t1 = TAU * (i + 1) / n, tm = (t0 + t1) / 2;
      const mid = at(tm, (a0 + a1) / 2), axisPt = axis === 'y' ? [c[0], (a0 + a1) / 2, c[1]] : axis === 'x' ? [(a0 + a1) / 2, c[0], c[1]] : [c[0], c[1], (a0 + a1) / 2];
      face(cls, tint, [at(t0, a0), at(t1, a0), at(t1, a1), at(t0, a1)], sub(mid, axisPt), [out(t0), out(t1), out(t1), out(t0)]);
      if (caps) {
        const e0 = axis === 'y' ? [c[0], a1, c[1]] : axis === 'x' ? [a1, c[0], c[1]] : [c[0], c[1], a1];
        const e1 = axis === 'y' ? [c[0], a0, c[1]] : axis === 'x' ? [a0, c[0], c[1]] : [c[0], c[1], a0];
        face(cls, tint, [e0, at(t0, a1), at(t1, a1)], ax);
        face(cls, tint, [e1, at(t1, a0), at(t0, a0)], ax.map((v) => -v));
      }
    }
  };
  /** A bar of square section w from p to q (any direction). */
  const bar = (cls, tint, p, q, w) => {
    const d = unit(sub(q, p)), up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const s = unit(cross(d, up)).map((v) => v * w / 2), t = unit(cross(s, d)).map((v) => v * w / 2);
    const corner = (o, a, b) => [o[0] + a * s[0] + b * t[0], o[1] + a * s[1] + b * t[1], o[2] + a * s[2] + b * t[2]];
    for (const [a0, b0, a1, b1] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) {
      const n = [(a0 + a1) / 2 * s[0] + (b0 + b1) / 2 * t[0], (a0 + a1) / 2 * s[1] + (b0 + b1) / 2 * t[1], (a0 + a1) / 2 * s[2] + (b0 + b1) / 2 * t[2]];
      face(cls, tint, [corner(p, a0, b0), corner(p, a1, b1), corner(q, a1, b1), corner(q, a0, b0)], n);
    }
  };
  /** A downward hopper: a square top of half-width a at y1 narrowing to half-width b at y0. */
  const hopper = (cls, tint, x, z, a, b, y0, y1) => {
    const T = [[x - a, y1, z - a], [x + a, y1, z - a], [x + a, y1, z + a], [x - a, y1, z + a]];
    const Bt = [[x - b, y0, z - b], [x + b, y0, z - b], [x + b, y0, z + b], [x - b, y0, z + b]];
    const outs = [[0, -1, -1], [1, -1, 0], [0, -1, 1], [-1, -1, 0]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(cls, tint, [T[i], T[j], Bt[j], Bt[i]], outs[i]); }
  };
  return { face, box, cyl, bar, hopper };
}

export function drawWorksDecor(B, plan, room, tags) {
  const y = plan.levels[room.level].floor_m;
  if (room.kind === 'engine_room' && room.id === 'engine_room' && plan.engines) {
    const D = painter(B, room, tags);
    for (const e of plan.engines) beamEngine(D, e, y);
    galleryRail(D, plan, room, y);
  } else if (room.kind === 'elevator_floor' && plan.legs) workingFloor(painter(B, room, tags), plan, room, y);
  else if (room.kind === 'scale_floor' && plan.legs) scaleFloor(painter(B, room, tags), plan, room, y);
  else if (room.kind === 'garner_floor' && plan.legs) garnerFloor(painter(B, room, tags), plan, room, y);
  else if (room.kind === 'stable_floor' && plan.loft) barnLoft(painter(B, room, tags), plan, room, y);
}

/** A walking-beam pumping engine, its beam along z, at e.x, e.z, `scale` of the Quintard engine. */
function beamEngine(D, e, y) {
  const s = e.scale, x = e.x, z = e.z;
  const H = y + 5.9 * s;                     // the beam's centre, about the gallery's rail
  const half = 3.9 * s;                      // the beam's half length
  // the bedplate and its stone foundation
  D.box('lime_plaster', STONE, x - 1.9 * s, y, z - half - 0.5, x + 1.9 * s, y + 0.38, z + half + 0.5);
  D.box('cast_iron', BLACK, x - 1.5 * s, y + 0.38, z - half - 0.2, x + 1.5 * s, y + 0.52, z + half + 0.2);
  // the steam cylinder at the back end, lagged in wood and banded in brass
  const cz = z - half + 0.9 * s, R = 0.82 * s, top = y + 0.52 + 3.0 * s;
  D.cyl('grained_wood', null, 'y', [x, cz], R, y + 0.52, top, 18, false);
  for (const b of [0.06, 0.5, 0.94]) { const yb = y + 0.52 + 3.0 * s * b; D.cyl('lime_plaster', BRASS, 'y', [x, cz], R + 0.03, yb - 0.05, yb + 0.05, 18, false); }
  D.cyl('cast_iron', GREEN, 'y', [x, cz], R + 0.08, top, top + 0.22, 18, true);
  D.cyl('cast_iron', STEEL, 'y', [x, cz], 0.12 * s, top + 0.22, H - 0.5 * s, 8, false);   // the piston rod
  // the entablature on four fluted columns, the beam's trunnion on it
  for (const dx of [-1.15, 1.15]) for (const dz of [-0.95, 0.95]) {
    const px = x + dx * s, pz = z + dz * s;
    D.cyl('cast_iron', GREEN, 'y', [px, pz], 0.26 * s, y + 0.52, y + 0.9, 10, true);
    D.cyl('cast_iron', GREEN, 'y', [px, pz], 0.15 * s, y + 0.9, H - 1.1 * s, 10, false);
    D.cyl('lime_plaster', BRASS, 'y', [px, pz], 0.2 * s, H - 1.1 * s, H - 0.95 * s, 10, true);
  }
  D.box('cast_iron', GREEN, x - 1.45 * s, H - 0.95 * s, z - 1.25 * s, x + 1.45 * s, H - 0.62 * s, z + 1.25 * s, true);
  D.cyl('cast_iron', STEEL, 'x', [H, z], 0.17 * s, x - 1.0 * s, x + 1.0 * s, 10, true);
  // the beam: two lozenge plates with a flange round them, rocked level
  const depth = 1.15 * s, tip = 0.3 * s;
  for (const side of [-1, 1]) {
    const px = x + side * 0.24 * s;
    const pts = [[z - half, H - tip / 2], [z - half * 0.35, H - depth / 2], [z + half * 0.35, H - depth / 2], [z + half, H - tip / 2], [z + half, H + tip / 2], [z + half * 0.35, H + depth / 2], [z - half * 0.35, H + depth / 2], [z - half, H + tip / 2]];
    D.face('cast_iron', GREEN, pts.map(([zz, yy]) => [px, yy, zz]), [side, 0, 0]);
    D.face('cast_iron', GREEN, pts.map(([zz, yy]) => [px - side * 0.05, yy, zz]).reverse(), [-side, 0, 0]);
    for (let i = 0; i < pts.length; i++) {
      const [za, ya] = pts[i], [zb, yb] = pts[(i + 1) % pts.length];
      const n = [0, zb - za, -(yb - ya)];
      D.face('cast_iron', RED, [[px - side * 0.05, ya, za], [px + side * 0.04, ya, za], [px + side * 0.04, yb, zb], [px - side * 0.05, yb, zb]], n);
    }
  }
  // the pump rods, down through the floor to the pumps in the space below it
  for (const dz of [-1.7, 1.7]) D.cyl('cast_iron', STEEL, 'y', [x, z + dz * s], 0.09 * s, y + 0.52, H - 0.4 * s, 8, false);
  for (const dz of [-1.7, 1.7]) D.box('cast_iron', BLACK, x - 0.4 * s, y + 0.52, z + dz * s - 0.4 * s, x + 0.4 * s, y + 0.82, z + dz * s + 0.4 * s);
  // the flywheel beside the front end, the connecting rod from the beam's end to its crank
  const fz = z + half - 0.6 * s, fx = x + 1.55 * s, Rf = 2.5 * s, fy = y + 0.52 + Rf + 0.25;
  const N = 28;
  for (let i = 0; i < N; i++) {
    const t0 = TAU * i / N, t1 = TAU * (i + 1) / N, tm = (t0 + t1) / 2;
    const P = (t, r, dx) => [fx + dx, fy + r * Math.sin(t), fz + r * Math.cos(t)];
    const out = [0, Math.sin(tm), Math.cos(tm)];
    D.face('cast_iron', BLACK, [P(t0, Rf, -0.16), P(t1, Rf, -0.16), P(t1, Rf, 0.16), P(t0, Rf, 0.16)], out);
    D.face('cast_iron', BLACK, [P(t0, Rf - 0.28 * s, -0.16), P(t1, Rf - 0.28 * s, -0.16), P(t1, Rf - 0.28 * s, 0.16), P(t0, Rf - 0.28 * s, 0.16)], out.map((v) => -v));
    for (const dx of [-0.16, 0.16]) D.face('cast_iron', GREEN, [P(t0, Rf - 0.28 * s, dx), P(t1, Rf - 0.28 * s, dx), P(t1, Rf, dx), P(t0, Rf, dx)], [Math.sign(dx), 0, 0]);
  }
  for (let k = 0; k < 8; k++) {
    const t = TAU * k / 8;
    D.bar('cast_iron', GREEN, [fx, fy + 0.3 * Math.sin(t), fz + 0.3 * Math.cos(t)], [fx, fy + (Rf - 0.25 * s) * Math.sin(t), fz + (Rf - 0.25 * s) * Math.cos(t)], 0.13 * s);
  }
  D.cyl('cast_iron', GREEN, 'x', [fy, fz], 0.38 * s, fx - 0.22, fx + 0.22, 12, true);
  D.cyl('cast_iron', STEEL, 'x', [fy, fz], 0.14 * s, x - 0.4 * s, fx + 0.3, 10, true);
  // the shaft's pedestal bearings and the crank
  for (const bx of [x - 0.2 * s, fx + 0.5]) D.box('cast_iron', GREEN, bx - 0.25, y + 0.52, fz - 0.35, bx + 0.25, fy - 0.1, fz + 0.35);
  const crank = [x, fy + 0.9 * s, fz];
  D.bar('cast_iron', STEEL, [x, fy, fz], crank, 0.22 * s);
  D.bar('cast_iron', STEEL, crank, [x, H, z + half - 0.15], 0.2 * s);
  // a railing round the engine's bed
  const rx = 1.9 * s + 0.05, r0 = z - half - 0.45, r1 = z + half + 0.45, ry = y + 0.38 + 0.95;
  for (const [p, q] of [[[x - rx, ry, r0], [x + rx, ry, r0]], [[x - rx, ry, r1], [x + rx, ry, r1]], [[x - rx, ry, r0], [x - rx, ry, r1]]]) D.bar('lime_plaster', BRASS, p, q, 0.05);
  for (let k = 0; k <= 6; k++) {
    const zz = r0 + (r1 - r0) * k / 6;
    D.bar('cast_iron', BLACK, [x - rx, y + 0.38, zz], [x - rx, ry, zz], 0.04);
  }
}

/** A brass handrail and iron brackets along the gallery's front over the engine room. */
function galleryRail(D, plan, room, y) {
  const top = plan.levels[1].floor_m;
  for (const p of plan.portals ?? []) {
    if (p.kind !== 'void' || !p.rooms.includes(room.id)) continue;
    // an open iron railing at the gallery's edge (T-4093 review: it stood as a solid parapet):
    // a handrail a metre up, a bottom rail, square balusters at a hand's span, a post every few metres
    const [[x0, z0], [x1, z1]] = p.edge, ry = top + p.sill_m + 1.0;
    D.bar('grained_wood', null, [x0, ry + 0.03, z0], [x1, ry + 0.03, z1], 0.07);
    D.bar('cast_iron', BLACK, [x0, top + p.sill_m + 0.1, z0], [x1, top + p.sill_m + 0.1, z1], 0.05);
    const len = Math.hypot(x1 - x0, z1 - z0);
    const m = Math.max(1, Math.round(len / 0.16));
    for (let k = 1; k < m; k++) {
      const t = k / m, bx = x0 + (x1 - x0) * t, bz = z0 + (z1 - z0) * t;
      D.bar('cast_iron', BLACK, [bx, top + p.sill_m + 0.1, bz], [bx, ry, bz], 0.022);
    }
    const n = Math.max(1, Math.round(len / 2.2));
    for (let k = 0; k <= n; k++) {
      const t = k / n, bx = x0 + (x1 - x0) * t, bz = z0 + (z1 - z0) * t;
      D.bar('cast_iron', GREEN, [bx, top, bz], [bx, ry, bz], 0.07);
      D.bar('cast_iron', BLACK, [bx, top - 0.05, bz], [bx, top - 0.65, bz], 0.09);   // the bracket under the edge
    }
    // the gallery's fascia: a moulded iron band under its edge
    D.bar('cast_iron', GREEN, [x0, top - 0.12, z0], [x1, top - 0.12, z1], 0.22);
  }
}

/** The working floor: posts under the bins, the bins' hoppers, the legs' boots and the spouts. */
function workingFloor(D, plan, room, y) {
  const xs = room.polygon.map((p) => p[0]), zs = room.polygon.map((p) => p[1]);
  const [X0, F, X1, Bk] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const H = y + room.ceiling.height_m;
  const stairs = (plan.stairs ?? []).filter((s) => s.from.room === room.id).map((s) => {
    const sx = s.polygon.map((p) => p[0]), sz = s.polygon.map((p) => p[1]);
    return [Math.min(...sx) - 0.8, Math.min(...sz) - 0.8, Math.max(...sx) + 0.8, Math.max(...sz) + 0.8];
  });
  const clear = (x, z) => !stairs.some(([a, b, c, d]) => x > a && x < c && z > b && z < d);
  const BAY = 3.66, cols = [], rows = [];
  for (let x = X0 + BAY; x < X1 - 0.5; x += BAY) cols.push(x);
  for (let z = F + 4.6; z < Bk - 2.2; z += BAY) rows.push(z);
  for (const x of cols) for (const z of rows) if (clear(x, z)) {
    D.box('pine_boards', DARK_PINE, x - 0.16, y, z - 0.16, x + 0.16, H, z + 0.16);
    D.box('pine_boards', DARK_PINE, x - 0.2, H - 0.32, z - 0.55, x + 0.2, H, z + 0.55, true);
  }
  // each bin's hopper bottom and its spout's slide between the posts
  for (let i = 0; i + 1 < cols.length; i++) for (let j = 0; j + 1 < rows.length; j++) {
    const cx = (cols[i] + cols[i + 1]) / 2, cz = (rows[j] + rows[j + 1]) / 2;
    if (!clear(cx, cz)) continue;
    D.hopper('pine_boards', PINE, cx, cz, BAY / 2 - 0.2, 0.28, H - 1.0, H);
    D.box('pine_boards', DARK_PINE, cx - 0.16, H - 1.45, cz - 0.16, cx + 0.16, H - 1.0, cz + 0.16, true);
    D.box('cast_iron', BLACK, cx - 0.22, H - 1.2, cz - 0.2, cx + 0.22, H - 1.12, cz + 0.2, true);
  }
  // the legs: the boot, the trunk divided in two, the receiving sink by the car door
  for (const L of plan.legs) {
    D.box('pine_boards', DARK_PINE, L.x - 0.75, y, L.z - 0.55, L.x + 0.75, y + 1.15, L.z + 0.55);
    for (const side of [-1, 1]) D.box('pine_boards', PINE, L.x + side * 0.03 + (side < 0 ? -0.44 : 0), y + 1.15, L.z - 0.26, L.x + side * 0.03 + (side < 0 ? 0 : 0.44), H, L.z + 0.26);
    D.box('cast_iron', SOOT, L.x - 1.0, y + 0.004, F + 0.35, L.x + 1.0, y + 0.012, L.z - 0.7);
    for (let k = 0; k <= 8; k++) { const gx = L.x - 1.0 + 2.0 * k / 8; D.box('cast_iron', BLACK, gx - 0.025, y + 0.012, F + 0.35, gx + 0.025, y + 0.03, L.z - 0.7); }
    D.hopper('pine_boards', DARK_PINE, L.x, L.z - 0.2, 0.55, 0.2, y + 0.6, y + 1.15);
  }
  // the shipping spouts slanting out of the river doors
  for (const x of plan.river_doors ?? []) D.bar('pine_boards', DARK_PINE, [x, H - 0.25, Bk - 3.0], [x, y + 1.3, Bk + 0.1], 0.34);
}

/** Trollope's measures: under each leg's garner, a hopper scale, its beam and figure board. */
function scaleFloor(D, plan, room, y) {
  const H = y + room.ceiling.height_m;
  for (const L of plan.legs.filter((l) => l.head)) {
    // the leg passes up through the floor
    for (const side of [-1, 1]) D.box('pine_boards', PINE, L.x + (side < 0 ? -0.47 : 0.03), y, L.z - 0.26, L.x + (side < 0 ? -0.03 : 0.47), H, L.z + 0.26);
    const sz = L.z + 2.3;
    // the garner's hopper and its slide over the measure
    D.box('pine_boards', DARK_PINE, L.x - 1.0, H - 0.5, sz - 1.0, L.x + 1.0, H, sz + 1.0, true);
    D.hopper('pine_boards', PINE, L.x, sz, 0.95, 0.2, H - 1.2, H - 0.5);
    D.box('cast_iron', BLACK, L.x - 0.26, H - 1.3, sz - 0.24, L.x + 0.26, H - 1.2, sz + 0.24, true);
    D.bar('pine_boards', DARK_PINE, [L.x, H - 1.3, sz], [L.x, y + 2.45, sz], 0.26);
    // the measure on its frame and the scale's platform
    D.box('pine_boards', DARK_PINE, L.x - 1.05, y, sz - 1.05, L.x + 1.05, y + 0.25, sz + 1.05);
    for (const dx of [-0.85, 0.85]) for (const dz of [-0.85, 0.85]) D.box('pine_boards', DARK_PINE, L.x + dx - 0.09, y + 0.25, sz + dz - 0.09, L.x + dx + 0.09, y + 1.0, sz + dz + 0.09);
    D.box('pine_boards', PINE, L.x - 0.9, y + 1.0, sz - 0.9, L.x + 0.9, y + 2.4, sz + 0.9);
    D.hopper('pine_boards', PINE, L.x, sz, 0.85, 0.18, y + 0.45, y + 1.0);
    D.bar('pine_boards', DARK_PINE, [L.x, y + 0.45, sz + 0.1], [L.x + 1.4, y + 0.02, sz + 1.6], 0.24);
    // the beam with its poise, the figures marked on a board before the porter's eye
    D.box('cast_iron', BLACK, L.x - 1.3, y + 0.25, sz - 1.25, L.x - 1.18, y + 1.55, sz - 1.13);
    D.bar('cast_iron', STEEL, [L.x - 1.24, y + 1.5, sz - 1.19], [L.x - 1.24, y + 1.5, sz + 0.9], 0.05);
    D.box('lime_plaster', BRASS, L.x - 1.31, y + 1.43, sz - 0.2, L.x - 1.17, y + 1.57, sz - 0.05);
    D.box('pine_boards', PAPER, L.x - 1.27, y + 1.6, sz - 1.1, L.x - 1.22, y + 2.1, sz + 0.6);
    for (let k = 0; k < 8; k++) { const zz = sz - 1.0 + k * 0.2; D.box('cast_iron', BLACK, L.x - 1.28, y + 1.66, zz, L.x - 1.27, y + 2.04, zz + 0.02); }
    // the porter's cord to the slide
    D.bar('textile', [220, 200, 160], [L.x - 0.3, H - 1.25, sz - 0.24], [L.x - 1.1, y + 1.7, sz - 1.0], 0.015);
  }
}

/** The legs' heads at the top of the cupola, their belts from the drive shaft, the garners. */
function garnerFloor(D, plan, room, y) {
  const zs = room.polygon.map((p) => p[1]), CZ0 = Math.min(...zs);
  for (const L of plan.legs.filter((l) => l.head)) {
    for (const side of [-1, 1]) D.box('pine_boards', PINE, L.x + (side < 0 ? -0.47 : 0.03), y, L.z - 0.26, L.x + (side < 0 ? -0.03 : 0.47), y + 1.5, L.z + 0.26);
    D.box('pine_boards', DARK_PINE, L.x - 0.62, y + 1.5, L.z - 0.42, L.x + 0.62, y + 2.0, L.z + 0.42);
    D.cyl('pine_boards', DARK_PINE, 'x', [y + 2.0, L.z], 0.42, L.x - 0.62, L.x + 0.62, 12, true);
    D.cyl('cast_iron', STEEL, 'x', [y + 2.0, L.z], 0.06, L.x - 0.9, L.x + 0.9, 8, true);
    D.cyl('cast_iron', BLACK, 'x', [y + 2.0, L.z], 0.36, L.x + 0.7, L.x + 0.88, 14, true);
    // the belt up to the drive shaft along the front wall
    D.bar('textile', [120, 92, 64], [L.x + 0.79, y + 2.36, L.z], [L.x + 0.79, y + 2.56, CZ0 + 0.6], 0.1);
    D.bar('textile', [120, 92, 64], [L.x + 0.79, y + 1.64, L.z], [L.x + 0.79, y + 2.3, CZ0 + 0.6], 0.1);
    // the garner over the measure below, and the head's spout into it
    const gz = L.z + 2.3;
    D.box('pine_boards', DARK_PINE, L.x - 1.0, y, gz - 1.0, L.x + 1.0, y + 2.1, gz + 1.0);
    D.bar('pine_boards', PINE, [L.x, y + 2.2, L.z + 0.4], [L.x, y + 2.12, gz - 0.6], 0.24);
  }
}

/** The barn's ladder up to the hay loft, and the hay hanging through its hatch. */
function barnLoft(D, plan, room, y) {
  const [lx, , lz] = plan.loft.ladder, H = y + room.ceiling.height_m;
  for (const dz of [-0.22, 0.22]) D.bar('pine_boards', DARK_PINE, [lx + 0.25, y, lz + dz], [lx, H + 0.1, lz + dz], 0.06);
  for (let k = 1; k <= 7; k++) {
    const t = k / 8, x = lx + 0.25 * (1 - t), yy = y + (H - y + 0.1) * t;
    D.bar('pine_boards', DARK_PINE, [x, yy, lz - 0.22], [x, yy, lz + 0.22], 0.035);
  }
  const hx = plan.loft.hatch.map((p) => p[0]), hz = plan.loft.hatch.map((p) => p[1]);
  const [a, b, c, d] = [Math.min(...hx), Math.min(...hz), Math.max(...hx), Math.max(...hz)];
  for (let k = 0; k < 7; k++) {
    const x = a + (c - a) * ((k * 0.37) % 1), z = b + (d - b) * ((k * 0.61) % 1), drop = 0.12 + 0.1 * ((k * 0.53) % 1);
    D.face('pine_boards', STRAW, [[x - 0.12, H - 0.01, z], [x + 0.14, H - 0.01, z + 0.05], [x + 0.02, H - drop, z + 0.02]], [0, 0, 1]);
    D.face('pine_boards', STRAW, [[x, H - 0.01, z - 0.12], [x + 0.04, H - 0.01, z + 0.14], [x + 0.01, H - drop, z]], [1, 0, 0]);
  }
}
