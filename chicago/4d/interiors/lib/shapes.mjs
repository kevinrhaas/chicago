// T-4080: rooms that are not boxes.
//
// The contract (plan.mjs, docs/INTERIORS.md) has always let a room be any simple polygon, so an
// L-shaped room, a canted bay, an alcove, a closet or a chimney breast is an outline, not a new
// kind of thing: the assembler triangulates any outline and the walk bakes it cell by cell. What
// this module adds:
//
//   ceilings  a coved or mansard ceiling on a storey (not under the roof, where the roof's own
//             slopes are the ceiling): `ceiling.cove_m` is how far it comes down at the walls,
//             `cove_run_m` how far in it reaches (the cove's own depth for `coved`, half of it for
//             the steeper canted sides of `mansard`); a sloped ceiling (a lean-to's) falls
//             `ceiling.fall` ('+x', '-x', '+z' or '-z') from height_m to `low_m`. shapedCeiling()
//             gives them as the assembler's ceiling regions (assemble.mjs ceilingPlanes), so the
//             walls, casings, windows and the walk's headroom all read the same ceiling. A cove
//             follows only the walls the whole room stands inside of (an L-shaped room's
//             re-entrant walls keep the flat), and no ceiling comes lower than a person stands.
//   houses    layShapes() gives the house placer's rooms (house.mjs) some of these, from its own
//             seed so a house it leaves alone plans as before: wide openings (an archway or
//             sliding doors) between double parlours, a cove in a brick or stone house's best
//             rooms, a closet in a corner of a chamber (the chamber becomes L-shaped), and a
//             chimney breast on a flank wall of a heated room, which the room's stove then
//             stands before (furnish.mjs). Each is laid only where no door, window or flight is
//             in its way and the room keeps its width, so every room still walks.
//
// Pure: no file access, no bare imports.

import { signedArea, onSegment, strictlyInside, overlap, area, isSimple } from './geometry.mjs';

export const FALLS = ['+x', '-x', '+z', '-z'];
export const MIN_CEILING_M = 2.1;   // plan.mjs: no ceiling lower than a person stands
/** A chimney breast: its width along the wall, its depth into the room (m). */
export const BREAST = { w_m: [1.2, 1.5], d_m: [0.3, 0.42], end_m: 0.6, clear_m: 0.45 };
/** A closet in a chamber's corner: its two sides (m) and its door. */
export const CLOSET = { long_m: [1.4, 1.8], short_m: [0.9, 1.1], door_m: 0.75, clear_m: 0.5 };
/** The rooms a parlour opens to through an archway or sliding doors, and the shares. */
const PARLOURS = new Set(['parlor', 'sitting_room', 'dining_room']);
const HEATED = new Set(['parlor', 'sitting_room', 'dining_room', 'chamber', 'kitchen']);
export const SHARES = { open: 0.5, cove: 0.5, closet: 0.3, breast_masonry: 0.75, breast_frame: 0.45 };

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** The ceiling regions of a coved, mansard or sloped ceiling on a storey; null for any other. */
export function shapedCeiling(room) {
  const c = room.ceiling ?? {}, h = c.height_m, poly = room.polygon;
  if (!isNum(h) || !Array.isArray(poly) || poly.length < 3) return null;
  if ((c.form === 'coved' || c.form === 'mansard') && isNum(c.cove_m) && c.cove_m > 0) {
    const drop = c.cove_m, run = isNum(c.cove_run_m) && c.cove_run_m > 0 ? c.cove_run_m : (c.form === 'coved' ? drop : drop / 2);
    const k = drop / run, s = signedArea(poly) > 0 ? 1 : -1, planes = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 1e-6) continue;
      const n = [-(q[1] - p[1]) / len * s, (q[0] - p[0]) / len * s];   // into the room
      // only a wall the whole room stands inside of: a re-entrant wall's plane would cut the room
      if (!poly.every((v) => n[0] * (v[0] - p[0]) + n[1] * (v[1] - p[1]) >= -1e-6)) continue;
      planes.push([k * n[0], k * n[1], h - drop - k * (n[0] * p[0] + n[1] * p[1])]);
    }
    return [{ halves: [], planes: [...planes, [0, 0, h]] }];
  }
  if (c.form === 'sloped' && isNum(c.low_m) && FALLS.includes(c.fall)) {
    const ax = c.fall[1] === 'x' ? 0 : 1, sign = c.fall[0] === '+' ? 1 : -1;
    const vs = poly.map((v) => v[ax]), lo = Math.min(...vs), hi = Math.max(...vs);
    if (!(hi - lo > 1e-6)) return null;
    // h at the high side, low_m at the side it falls toward
    const g = (h - c.low_m) / (hi - lo) * sign, at = sign > 0 ? lo : hi;
    const plane = ax === 0 ? [-g, 0, h + g * at] : [0, -g, h + g * at];
    return [{ halves: [], planes: [plane, [0, 0, h]] }];
  }
  return null;
}

/** The lowest the ceiling of a room on a storey comes: its height, or a shaped ceiling's least. */
export function lowestCeiling(room) {
  const g = shapedCeiling(room);
  if (!g) return room.ceiling?.height_m;
  let lo = Infinity;
  for (const v of room.polygon) for (const p of g[0].planes) lo = Math.min(lo, p[0] * v[0] + p[1] * v[1] + p[2]);
  return lo;
}

// --- the house placer's shapes -----------------------------------------------------------------

const unit = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L, L]; };
const inwardOf = (poly, a, b) => { const [dx, dz] = unit(a, b), s = signedArea(poly) > 0 ? 1 : -1; return [-dz * s, dx * s]; };

/** The interval [t0, t1] along edge a->b a segment collinear with it covers, or null. */
function spanOn(seg, a, b) {
  if (!(onSegment(seg[0], a, b, 0.02) && onSegment(seg[1], a, b, 0.02))) return null;
  const [dx, dz] = unit(a, b);
  const t = seg.map((p) => (p[0] - a[0]) * dx + (p[1] - a[1]) * dz);
  return [Math.min(...t), Math.max(...t)];
}

function segDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
}
/** How far a segment comes to a polygon (0 when it enters it), sampled every 5 cm. */
function segPolyDist(seg, poly) {
  const [a, b] = seg, n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05));
  let best = Infinity;
  for (let k = 0; k <= n; k++) {
    const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
    if (strictlyInside(p, poly, 1e-6)) return 0;
    for (let i = 0; i < poly.length; i++) best = Math.min(best, segDist(p, poly[i], poly[(i + 1) % poly.length]));
  }
  return best;
}

/** Where two axis-aligned rectangles meet along a wall: { a, b, sp } (sp the shared stretch along a->b), or null. */
function sharedWall(P, Q) {
  const box = (poly) => { const xs = poly.map((v) => v[0]), zs = poly.map((v) => v[1]); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; };
  const [ax0, az0, ax1, az1] = box(P), [bx0, bz0, bx1, bz1] = box(Q);
  for (const z of [az0, az1]) if (Math.abs(z - bz0) < 1e-3 || Math.abs(z - bz1) < 1e-3) {
    const u0 = Math.max(ax0, bx0), u1 = Math.min(ax1, bx1);
    if (u1 > u0) return { a: [ax0, z], b: [ax1, z], sp: [u0 - ax0, u1 - ax0] };
  }
  for (const x of [ax0, ax1]) if (Math.abs(x - bx0) < 1e-3 || Math.abs(x - bx1) < 1e-3) {
    const u0 = Math.max(az0, bz0), u1 = Math.min(az1, bz1);
    if (u1 > u0) return { a: [x, az0], b: [x, az1], sp: [u0 - az0, u1 - az0] };
  }
  return null;
}

/** The room's outline with edge i notched in between t0 and t1 along it, `depth` deep. */
export function notchEdge(poly, i, t0, t1, depth) {
  const a = poly[i], b = poly[(i + 1) % poly.length], [dx, dz] = unit(a, b), n = inwardOf(poly, a, b);
  const at = (t, o) => [r3(a[0] + dx * t + n[0] * o), r3(a[1] + dz * t + n[1] * o)];
  return [...poly.slice(0, i + 1), at(t0, 0), at(t0, depth), at(t1, depth), at(t1, 0), ...poly.slice(i + 1)];
}

/** The rectangle a convex corner k of a polygon gives up, s1 along the edge before it and s2 along the one after. */
function cornerCut(poly, k, s1, s2) {
  const m = poly.length, c = poly[k], prev = poly[(k + m - 1) % m], next = poly[(k + 1) % m];
  const [ax, az] = unit(c, prev), [bx, bz] = unit(c, next);
  const P = [r3(c[0] + ax * s1), r3(c[1] + az * s1)], Q = [r3(c[0] + bx * s2), r3(c[1] + bz * s2)];
  const I = [r3(c[0] + ax * s1 + bx * s2), r3(c[1] + az * s1 + bz * s2)];
  return { closet: [c, Q, I, P], room: [...poly.slice(0, k), P, I, Q, ...poly.slice(k + 1)], faces: [[Q, I], [I, P]] };
}

/**
 * Some rooms of a house that are not boxes (see above). Changes `rooms` and `portals` in place.
 *   storeys   the levels below the roof (a room under the roof keeps the roof's own shape)
 *   openings  the outside's openings (exterior.mjs), not yet answered by portals
 *   stairs    every flight's outline; a room a flight stands in is left as it is
 *   w         the footprint's width: a breast stands on a flank wall (x = +-w/2)
 */
export function layShapes({ rooms, portals, openings, stairs, levels, storeys, kinds, material, w, R }) {
  const laid = { open: 0, cove: 0, closet: 0, breast: 0 };
  const masonry = material === 'brick' || material === 'stone';
  const of = (r) => portals.filter((p) => p.rooms.includes(r.id));
  const outs = (r) => openings.filter((o) => o.floor === r.level && o.portal !== 'blind');
  const quiet = (r) => r.level < storeys && !stairs.some((s) => overlap(r.polygon, s));
  const busy = (r) => [...of(r).map((p) => p.edge), ...outs(r).map((o) => o.edge)];
  const height = (r) => r.ceiling.height_m;

  // 1. Double parlours: two of the best rooms of the ground floor side by side open through an
  // archway or a pair of sliding doors where they share a wall long enough
  const ground = rooms.filter((r) => r.level === 0 && PARLOURS.has(r.kind) && r.polygon.length === 4);
  for (let i = 0; i < ground.length; i++) for (let j = i + 1; j < ground.length; j++) {
    const A = ground[i], B = ground[j];
    if (A.kind !== 'parlor' && B.kind !== 'parlor') continue;   // the double parlour: a parlour and the room behind it
    const shared = sharedWall(A.polygon, B.polygon);
    if (!shared || shared.sp[1] - shared.sp[0] < 2.6) continue;
    const between = portals.filter((p) => p.rooms.includes(A.id) && p.rooms.includes(B.id));
    if (between.some((p) => p.kind !== 'doorway')) continue;
    if (!R.chance(SHARES.open)) continue;
    const { a, b, sp } = shared, [dx, dz] = unit(a, b);
    // nothing else on that wall in the way (the hall's door to either room stands elsewhere)
    const others = [...of(A), ...of(B)].filter((p) => !between.includes(p)).map((p) => spanOn(p.edge, a, b)).filter(Boolean);
    const width = r3(Math.min(1.8, sp[1] - sp[0] - 0.8)), mid = (sp[0] + sp[1]) / 2;
    const t0 = mid - width / 2, t1 = mid + width / 2;
    if (others.some(([u0, u1]) => u1 > t0 - 0.2 && u0 < t1 + 0.2)) continue;
    const sliding = R.chance(0.5), head = r3(Math.min(sliding ? 2.5 : 2.4, height(A) - 0.2, height(B) - 0.2));
    if (head < 2.1) continue;
    for (const p of between) portals.splice(portals.indexOf(p), 1);
    portals.push({
      id: `${A.id}_${B.id}_${sliding ? 'sliding' : 'arch'}`, kind: sliding ? 'sliding_doors' : 'archway', rooms: [A.id, B.id],
      edge: [[r3(a[0] + dx * t0), r3(a[1] + dz * t0)], [r3(a[0] + dx * t1), r3(a[1] + dz * t1)]],
      sill_m: 0, head_m: head, state: sliding ? R.pick(['open', 'ajar']) : 'open', grade: 'reconstructed', sources: [],
    });
    laid.open++;
  }

  // 2. A plaster cove round the best rooms of a brick or stone house, clear of every opening's head
  for (const r of rooms) {
    if (!masonry || r.level !== 0 || !(r.kind === 'parlor' || r.kind === 'dining_room') || r.ceiling.form !== 'flat') continue;
    if (!R.chance(SHARES.cove)) continue;
    const heads = [...of(r).map((p) => p.head_m), ...outs(r).filter((o) => r.polygon.some((v, i) => spanOn(o.edge, v, r.polygon[(i + 1) % r.polygon.length]))).map((o) => o.head_m)];
    const drop = r3(Math.min(0.3, height(r) - MIN_CEILING_M, height(r) - Math.max(0, ...heads.filter(isNum)) - 0.1));
    if (drop < 0.15) continue;
    r.ceiling = { ...r.ceiling, form: 'coved', cove_m: drop };
    laid.cove++;
  }

  // 3. A closet in a corner of a chamber: the chamber is L-shaped round it, a door into it
  if (kinds.clothes_closet) for (const r of rooms) {
    if (r.kind !== 'chamber' || r.polygon.length !== 4 || !quiet(r) || !R.chance(SHARES.closet)) continue;
    const s1 = r3(R.between(...CLOSET.long_m)), s2 = r3(R.between(...CLOSET.short_m));
    const tries = [];
    for (let k = 0; k < 4; k++) tries.push([k, s1, s2], [k, s2, s1]);
    for (let n = tries.length - 1; n > 0; n--) { const m = Math.floor(R.next() * (n + 1)); [tries[n], tries[m]] = [tries[m], tries[n]]; }
    const cut = tries.map(([k, a1, a2]) => ({ k, a1, a2 })).find(({ k, a1, a2 }) => {
      const P = r.polygon, prev = P[(k + 3) % 4], c = P[k], next = P[(k + 1) % 4];
      const Lp = Math.hypot(c[0] - prev[0], c[1] - prev[1]), Ln = Math.hypot(next[0] - c[0], next[1] - c[1]);
      // a band the whole width of the room left for the bed, and no sliver beside the closet
      if (Math.max(Lp - a1, Ln - a2) < 2.2 || Math.min(Lp - a1, Ln - a2) < 1.0) return false;
      if (area(P) - a1 * a2 < (kinds.chamber.area_m2?.[0] ?? 5)) return false;
      // no door or window on the walls it takes, none near it
      const x = cornerCut(P, k, a1, a2);
      for (const e of busy(r)) {
        const s = spanOn(e, prev, c), t = spanOn(e, c, next);
        if (s && s[1] > Lp - a1 - 0.3) return false;
        if (t && t[0] < a2 + 0.3) return false;
        if (segPolyDist(e, x.closet) < CLOSET.clear_m && !s && !t) return false;
      }
      return isSimple(x.room);
    });
    if (!cut) continue;
    const x = cornerCut(r.polygon, cut.k, cut.a1, cut.a2);
    const face = Math.hypot(x.faces[0][1][0] - x.faces[0][0][0], x.faces[0][1][1] - x.faces[0][0][1]) >= Math.hypot(x.faces[1][1][0] - x.faces[1][0][0], x.faces[1][1][1] - x.faces[1][0][1]) ? x.faces[0] : x.faces[1];
    const [dx, dz, L] = unit(face[0], face[1]), m = L / 2, hw = CLOSET.door_m / 2;
    r.polygon = x.room;
    const id = `${r.id}_closet`;
    rooms.push({ id, level: r.level, kind: 'clothes_closet', polygon: x.closet, ceiling: { form: 'flat', height_m: height(r) }, grade: 'reconstructed', sources: [] });
    portals.push({
      id: `${id}_door`, kind: 'doorway', rooms: [r.id, id],
      edge: [[r3(face[0][0] + dx * (m - hw)), r3(face[0][1] + dz * (m - hw))], [r3(face[0][0] + dx * (m + hw)), r3(face[0][1] + dz * (m + hw))]],
      sill_m: 0, head_m: 2.1, state: R.pick(['open', 'closed', 'ajar']), grade: 'reconstructed', sources: [],
    });
    laid.closet++;
  }

  // 4. A chimney breast on a flank wall of a heated room, clear of its doors and windows
  for (const r of rooms) {
    if (!HEATED.has(r.kind) || !quiet(r) || r.chimney || !R.chance(masonry ? SHARES.breast_masonry : SHARES.breast_frame)) continue;
    const bw = r3(R.between(...BREAST.w_m)), bd = r3(R.between(...BREAST.d_m));
    const P = r.polygon;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], [dx, dz, L] = unit(a, b);
      if (!(Math.abs(Math.abs(a[0]) - w / 2) < 1e-3 && Math.abs(b[0] - a[0]) < 1e-3) || L < bw + 2 * BREAST.end_m) continue;
      // the room's width in from this wall
      const n = inwardOf(P, a, b), depth = Math.max(...P.map((v) => n[0] * (v[0] - a[0]) + n[1] * (v[1] - a[1])));
      if (depth - bd < 1.9) continue;
      // in the middle of the wall where that is clear, else the middle of its longest clear stretch
      let free = [[BREAST.end_m, L - BREAST.end_m]];
      for (const e of busy(r)) {
        const s = spanOn(e, a, b);
        if (!s) continue;
        free = free.flatMap(([f0, f1]) => [[f0, Math.min(f1, s[0] - 0.3)], [Math.max(f0, s[1] + 0.3), f1]]).filter(([f0, f1]) => f1 - f0 >= bw);
      }
      const mid = L / 2, home = free.find(([f0, f1]) => f0 <= mid - bw / 2 && f1 >= mid + bw / 2);
      const run = home ?? free.sort((u, v) => (v[1] - v[0]) - (u[1] - u[0]))[0];
      if (!run) continue;
      const c = home ? mid : (run[0] + run[1]) / 2, t0 = r3(c - bw / 2), t1 = r3(c + bw / 2);
      const box = [[a[0] + dx * t0, a[1] + dz * t0], [a[0] + dx * t1, a[1] + dz * t1],
        [a[0] + dx * t1 + n[0] * bd, a[1] + dz * t1 + n[1] * bd], [a[0] + dx * t0 + n[0] * bd, a[1] + dz * t0 + n[1] * bd]];
      if (busy(r).some((e) => !spanOn(e, a, b) && segPolyDist(e, box) < BREAST.clear_m)) continue;
      const poly = notchEdge(P, i, t0, t1, bd);
      if (!isSimple(poly)) continue;
      r.polygon = poly;
      r.chimney = { edge: [poly[i + 2], poly[i + 3]] };
      laid.breast++;
      break;
    }
  }
  return laid;
}
