// T-4089 (Kevin, 2026-12-19: "room numbers on the doors"). The guest floors' chamber doors: each
// chamber's panelled leaf stands open, folded back against the chamber wall beside its doorway, and
// its number is painted in gilt figures on a black plate over the door on the corridor side.
// No hotel's door or numbering survives here; leaf, plate and figures are reconstructed in the
// manner of a first-class house of the 1860s (L-1871-hotel-guest-floors-4089).
import { painter } from './works-decor.mjs';
import { HOTEL_PATTERN } from './hotel-patterns.mjs';
import { leafSpan } from './hotel-guest-floor.mjs';

const WALNUT = [112, 78, 56], PANEL = [92, 62, 44], GILT = [214, 170, 88], PLATE = [30, 27, 25];

// The figures as strokes on a cell 0.6 wide and 1 high (x right, y up).
const FIGURES = {
  0: [[[0.15, 0], [0, 0.15], [0, 0.85], [0.15, 1], [0.45, 1], [0.6, 0.85], [0.6, 0.15], [0.45, 0], [0.15, 0]]],
  1: [[[0.14, 0.8], [0.34, 1], [0.34, 0]], [[0.14, 0], [0.54, 0]]],
  2: [[[0, 0.8], [0.15, 1], [0.45, 1], [0.6, 0.85], [0.6, 0.65], [0, 0], [0.6, 0]]],
  3: [[[0, 0.85], [0.15, 1], [0.45, 1], [0.6, 0.85], [0.6, 0.65], [0.45, 0.52], [0.2, 0.52]],
    [[0.45, 0.52], [0.6, 0.38], [0.6, 0.15], [0.45, 0], [0.15, 0], [0, 0.15]]],
  4: [[[0.45, 0], [0.45, 1], [0, 0.3], [0.6, 0.3]]],
  5: [[[0.6, 1], [0.05, 1], [0, 0.55], [0.4, 0.6], [0.6, 0.45], [0.6, 0.15], [0.45, 0], [0.15, 0], [0, 0.15]]],
  6: [[[0.55, 0.9], [0.4, 1], [0.2, 1], [0, 0.75], [0, 0.15], [0.15, 0], [0.45, 0], [0.6, 0.15], [0.6, 0.4], [0.45, 0.55], [0.15, 0.55], [0, 0.4]]],
  7: [[[0, 1], [0.6, 1], [0.2, 0]]],
  8: [[[0.3, 0.55], [0.08, 0.68], [0.08, 0.88], [0.22, 1], [0.38, 1], [0.52, 0.88], [0.52, 0.68], [0.3, 0.55],
    [0.05, 0.4], [0, 0.15], [0.15, 0], [0.45, 0], [0.6, 0.15], [0.55, 0.4], [0.3, 0.55]]],
  9: [[[0.6, 0.6], [0.45, 0.45], [0.15, 0.45], [0, 0.6], [0, 0.85], [0.15, 1], [0.45, 1], [0.6, 0.85], [0.6, 0.25], [0.4, 0], [0.2, 0], [0.05, 0.1]]],
};

/** A doorway's wall: its axis ('x': the wall runs along x at z = c), its ends along it, and the
 * direction (+1/-1 across the wall) into `room`. */
function wallOf(edge, room) {
  const [[x0, z0], [x1, z1]] = edge;
  const axis = Math.abs(z0 - z1) < 1e-6 ? 'x' : 'z';
  const c = axis === 'x' ? z0 : x0, [a, b] = axis === 'x' ? [x0, x1].sort((p, q) => p - q) : [z0, z1].sort((p, q) => p - q);
  const pts = room.polygon, k = axis === 'x' ? 1 : 0;
  const mid = pts.reduce((s, p) => s + p[k], 0) / pts.length;
  const along = pts.map((p) => p[1 - k]);
  return { axis, c, a, b, out: mid > c ? 1 : -1, lo: Math.min(...along), hi: Math.max(...along) };
}

function placer(P, w) {
  const at = (u, y, o) => (w.axis === 'x' ? [u, y, w.c + w.out * o] : [w.c + w.out * o, y, u]);
  const n = w.axis === 'x' ? [0, 0, w.out] : [w.out, 0, 0];
  const quad = (cls, tint, u0, u1, y0, y1, o) => P.face(cls, tint, [at(u0, y0, o), at(u1, y0, o), at(u1, y1, o), at(u0, y1, o)], n);
  /** A block standing off the wall from o0 to o1, its front and four edges. */
  const block = (cls, tint, u0, u1, y0, y1, o0, o1) => {
    quad(cls, tint, u0, u1, y0, y1, o1);
    const side = (pts, nn) => P.face(cls, tint, pts, nn);
    const along = w.axis === 'x' ? [1, 0, 0] : [0, 0, 1];
    side([at(u0, y1, o0), at(u1, y1, o0), at(u1, y1, o1), at(u0, y1, o1)], [0, 1, 0]);
    side([at(u0, y0, o0), at(u1, y0, o0), at(u1, y0, o1), at(u0, y0, o1)], [0, -1, 0]);
    side([at(u0, y0, o0), at(u0, y1, o0), at(u0, y1, o1), at(u0, y0, o1)], along.map((v) => -v));
    side([at(u1, y0, o0), at(u1, y1, o0), at(u1, y1, o1), at(u1, y0, o1)], along);
  };
  return { at, n, quad, block };
}

/** The open leaf, folded back against the chamber's wall on the side with room for it. */
function leaf(P, plan, room, portal, y) {
  const w = wallOf(portal.edge, room), L = placer(P, w);
  const H = (portal.head_m ?? 2.4) - 0.02, o0 = 0.05, o1 = 0.095;
  // where it folds is one rule with the furniture, which keeps clear of it (hotel-guest-floor.mjs)
  const span = leafSpan(portal.edge, room.polygon);
  if (!span) return;
  const [u0, u1] = span, low = u1 <= w.a;
  // T-4529: stiles, rails and a muntin round four sunk panels, the upper pair the taller, each member's
  // grain along it; it was one slab with its grain across the door
  const st = 0.13, mid = (u0 + u1) / 2, lock = y + 0.95, back = o1 - 0.014, wood = 'grained_wood';
  for (const [a, b] of [[u0, u0 + st], [u1 - st, u1]]) L.block(wood, WALNUT, a, b, y, y + H, o0, o1);
  const rails = [[y, y + 0.22], [lock - 0.08, lock + 0.12], [y + H - 0.16, y + H]];
  for (const [ya, yb] of rails) L.block(wood, WALNUT, u0 + st, u1 - st, ya, yb, o0, o1);
  for (const [ya, yb] of [[rails[0][1], rails[1][0]], [rails[1][1], rails[2][0]]]) {
    L.block(wood, WALNUT, mid - st / 2, mid + st / 2, ya, yb, o0, o1);
    for (const [pa, pb] of [[u0 + st, mid - st / 2], [mid + st / 2, u1 - st]]) {
      L.block(wood, PANEL, pa, pb, ya, yb, o0, back);
      L.block(wood, WALNUT, pa + 0.045, pb - 0.045, ya + 0.045, yb - 0.045, back, back + 0.008);
    }
  }
  // the knob, on the free edge
  const free = low ? u0 + 0.07 : u1 - 0.07;
  P.knob('lime_plaster', GILT, (u, v, o) => L.at(free + u, lock + v, o1 + o), [[0.014, 0], [0.014, 0.024], [0.03, 0.036], [0.025, 0.054], [0, 0.062]]);
}

/** The chamber's number over its door, on the corridor side. */
function plate(P, hall, portal, label, y) {
  const num = String(label ?? '').match(/\d+/)?.[0];
  if (!num) return;
  const w = wallOf(portal.edge, hall), L = placer(P, w);
  const head = y + (portal.head_m ?? 2.4);
  let mid = (w.a + w.b) / 2;
  const fh = 0.1, fw = 0.06, pitch = 0.082, stroke = 0.013;
  const plateW = num.length * pitch + 0.1, ph = fh + 0.08;
  // over the door where the wall has the height for it, else beside the door at the eye
  const ceil = y + (hall.ceiling?.height_m ?? 3) - (hall.ceiling?.cove_m ?? 0) - 0.12;
  const over = ceil - head > 0.16 + ph + 0.12;
  if (!over) mid = w.b + 0.16 + plateW / 2 <= w.hi - 0.1 ? w.b + 0.16 + plateW / 2 : w.a - 0.16 - plateW / 2;
  const v0 = over ? head + 0.16 : y + 1.5, v1 = v0 + ph;
  L.block('lime_plaster', PLATE, mid - plateW / 2, mid + plateW / 2, v0, v1, 0.008, 0.026);
  L.block('lime_plaster', GILT, mid - plateW / 2 - 0.01, mid + plateW / 2 + 0.01, v0 - 0.012, v0, 0.006, 0.03);
  L.block('lime_plaster', GILT, mid - plateW / 2 - 0.01, mid + plateW / 2 + 0.01, v1, v1 + 0.012, 0.006, 0.03);
  // read left to right by someone facing the wall from the corridor
  const right = w.axis === 'x' ? w.out : -w.out;
  const start = mid - right * (num.length * pitch - (pitch - fw)) / 2, base = v0 + 0.04, o = 0.028;
  [...num].forEach((d, i) => {
    const left = start + right * i * pitch;
    for (const line of FIGURES[d]) for (let k = 0; k + 1 < line.length; k++) {
      const [pu, pv] = line[k], [qu, qv] = line[k + 1];
      const ua = left + right * (pu / 0.6) * fw, va = base + pv * fh, ub = left + right * (qu / 0.6) * fw, vb = base + qv * fh;
      const len = Math.hypot(ub - ua, vb - va) || 1, nu = -(vb - va) / len * stroke / 2, nv = (ub - ua) / len * stroke / 2;
      const ex = (ub - ua) / len * stroke / 2, ey = (vb - va) / len * stroke / 2;
      P.face('lime_plaster', GILT, [L.at(ua - ex + nu, va - ey + nv, o), L.at(ub + ex + nu, vb + ey + nv, o),
        L.at(ub + ex - nu, vb + ey - nv, o), L.at(ua - ex - nu, va - ey - nv, o)], L.n);
    }
  });
}

const RUNNER_W = 0.9, RUNNER_END = 0.3, RUNNER_H = 0.01;
const box2 = (r) => {
  const x = r.polygon.map((p) => p[0]), z = r.polygon.map((p) => p[1]);
  return { x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) };
};

/** A runner down the middle of a guest corridor, in the chambers' carpet (T-4089, Kevin 2026-12-19
 * leftovers). Where a second corridor opens off this one's side, a tongue of the same carpet runs
 * across to meet that corridor's runner; where it opens off this one's end, the runner runs on to
 * the meeting line. */
function runner(B, plan, room, tags, y) {
  if (room.polygon.length !== 4) return;
  const b = box2(room), alongX = b.x1 - b.x0 >= b.z1 - b.z0;
  const span = alongX ? b.z1 - b.z0 : b.x1 - b.x0, w = Math.min(RUNNER_W, span - 0.5);
  if (w < 0.4) return;
  const mid = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  let lo = (alongX ? b.x0 : b.z0) + RUNNER_END, hi = (alongX ? b.x1 : b.z1) - RUNNER_END;
  const tongues = [];
  for (const o of plan.rooms) {
    if (o === room || o.kind !== 'hotel_hall' || o.level !== room.level || !o.id?.startsWith('guest_') || o.polygon.length !== 4) continue;
    const q = box2(o), e = 1e-3;
    const touch = !(q.x0 > b.x1 + e || q.x1 < b.x0 - e || q.z0 > b.z1 + e || q.z1 < b.z0 - e);
    if (!touch) continue;
    const oAlongX = q.x1 - q.x0 >= q.z1 - q.z0;
    if (oAlongX === alongX) continue;
    const oMid = oAlongX ? (q.z0 + q.z1) / 2 : (q.x0 + q.x1) / 2;
    // the other corridor crosses this one's line at oMid along it: past an end, it opens off that
    // end and the runner runs on to the meeting line
    const start = alongX ? b.x0 : b.z0, end = alongX ? b.x1 : b.z1;
    if (oMid <= start) { lo = start; continue; }
    if (oMid >= end) { hi = end; continue; }
    // it opens off this one's side: a tongue from the runner's edge to the shared wall
    const side = (alongX ? q.z0 : q.x0) >= mid ? 1 : -1;
    const wall = side > 0 ? (alongX ? b.z1 : b.x1) : (alongX ? b.z0 : b.x0);
    tongues.push([oMid - w / 2, oMid + w / 2, mid + side * w / 2, wall]);
    lo = Math.min(lo, oMid - w / 2); hi = Math.max(hi, oMid + w / 2);
  }
  const top = y + RUNNER_H, P = (u, v, h = top) => (alongX ? [u, h, v] : [v, h, u]);
  const lay = (u0, u1, v0, v1, edges) => {
    [v0, v1] = [Math.min(v0, v1), Math.max(v0, v1)];
    const pts = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
    B.poly('textile', room.level, pts, pts.map(([x, , z]) => [x, z]), [0, 1, 0], tags.floor, null, HOTEL_PATTERN.carpet);
    // the cut edges of the strip, standing the carpet's thickness off the boards
    for (const [a, c, n] of edges) {
      const e = [P(a[0], a[1], y), P(c[0], c[1], y), P(c[0], c[1]), P(a[0], a[1])];
      B.poly('textile', room.level, e, e.map(([x, h, z]) => [x + z, h]), alongX ? [n[0], 0, n[1]] : [n[1], 0, n[0]], tags.floor, null, HOTEL_PATTERN.carpet);
    }
  };
  const v0 = mid - w / 2, v1 = mid + w / 2;
  lay(lo, hi, v0, v1, [[[lo, v0], [hi, v0], [0, -1]], [[lo, v1], [hi, v1], [0, 1]], [[lo, v0], [lo, v1], [-1, 0]], [[hi, v0], [hi, v1], [1, 0]]]);
  for (const [u0, u1, va, vb] of tongues) lay(u0, u1, va, vb, [[[u0, va], [u0, vb], [-1, 0]], [[u1, va], [u1, vb], [1, 0]]]);
}

/** The guest floors' doors: the leaf in each chamber, the number on the corridor side. */
export function drawGuestDecor(B, plan, room, tags) {
  if (!room.id?.startsWith('guest_')) return;
  const byId = new Map(plan.rooms.map((r) => [r.id, r]));
  const y = plan.levels[room.level].floor_m;
  const doors = (plan.portals ?? []).filter((p) => p.kind === 'doorway' && p.rooms.includes(room.id));
  if (room.kind === 'hotel_hall') runner(B, plan, room, tags, y);
  let P = null;
  for (const p of doors) {
    const other = byId.get(p.rooms.find((id) => id !== room.id));
    if (!other) continue;
    if (room.kind === 'chamber' && other.kind === 'hotel_hall') leaf(P ??= painter(B, room, tags, { timber: true }), plan, room, p, y);
    if (room.kind === 'hotel_hall' && other.kind === 'chamber') plate(P ??= painter(B, room, tags, { timber: true }), room, p, other.label, y);
  }
}
