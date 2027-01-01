// T-4116: models for the furniture (T-4073) and the dressing (T-4074).
//
// Every piece kind the period kit (interiors/furniture/period-kit.json) and the dressing kit
// (interiors/furniture/dressing-kit.json) place is drawn from the model kit,
// interiors/furniture/models.json: a kind names, for each span of years, a model; a model names a
// FAMILY (a procedural low-poly generator below), its parameters, its nominal size, what each of
// its parts is made of and the period reference it was checked against. The families are few and
// parameterised (a carcase, a table, a chair of several styles, a stove of several, a turned
// vessel, a flat cloth, a framed sheet...), so 212 kinds take about a hundred models; the street
// dress's packing case, crate and barrel (renderers/web/js/street-furniture.js) are the pattern:
// geometry made in code to the measures the data states, no binary asset.
//
// It is a job kernel, as assemble.mjs is: plain data in, typed arrays out, no three.js and no
// bare imports, so it runs in the entry worker. A model is built once in its nominal size, in
// its own frame: x across its width (footprint[0]), y up from its foot, z out from the wall
// toward its front (footprint[1]), the front facing +z, centred on its footprint. A placed piece
// is an instance of it: scaled to the slot's footprint and height, turned to its facing and set
// on its floor (instancesOf). Each part is drawn in a material class of the interior material
// library (interiors/materials/library.json) by name; a material the library does not hold yet
// (brass, earthenware, paper, cloth...) is named as wanted and drawn in the stand-in class,
// `textile` (a flat colour, as assemble.mjs draws a window's blind), tinted to its colour,
// until the library holds it.
//
// What a placed building draws (instancesOf): for each model and part class with an instance in
// it, one instanced draw; each instance carries its room (plan.rooms index), so the page draws
// only the instances of the rooms in view (cells.mjs) and costOf() counts the draws and the
// triangles of any set of rooms.

import { LINEN_HEIGHT_M } from './hotel-tablecloth.mjs';
import { clothOf } from './cloth-patterns.mjs';
import { Planes } from './planes.mjs';
import { finishOfRole } from './finish.mjs';

export const MODELS = 'interior-models/1';
/** The class a wanted material is drawn in until the library holds it. */
export const STAND_IN = 'textile';
/**
 * The draws an interior may make inside, rooms and furniture together: T-4056's phone ceiling
 * (tools/memory_ceilings.json, interiors.tiers.mobile.draws_inside), held on every device.
 */
export const DRAWS_INSIDE = 60;
/**
 * The same ceiling by detail tier (tools/memory_ceilings.json interiors.tiers draws_inside): the
 * phone keeps 60; a computer at Balanced or Full has room for more. Kevin, 2026-12-17 ("Chicago
 * This Week"): at 60 on a desktop the opera house's parquet chairs vanished from the dress circle
 * and shop people came and went as rooms came into view, because the rooms, the people and the
 * furniture all shared the phone's 60 draws and the smallest-looking were dropped.
 */
export const DRAWS_INSIDE_BY_TIER = Object.freeze({ light: 60, balanced: 100, full: 160 });
export const drawsInsideFor = (tier) => DRAWS_INSIDE_BY_TIER[tier] ?? DRAWS_INSIDE;
/** A flat piece lies this far over the floor (wear lowest, then cloth), so neither fights the boards. */
const LIFT = { wear: 0.003, textile: 0.007, step: 0.0013 };
// The first four hotel masks share one RGBA texture. A vessel's round foot
// uses no channel: furniture-draw.mjs shades it directly in the same draw.
export const CONTACT_SHAPE = { chair: 0, solid: 1, table: 2, stair: 3, vessel: 4 };
/** T-4075: the soft patch under a piece that stands on the floor: how far it reaches past the
 *  piece's footprint, how high over the floor it lies (over a rug's textile, 0.007 + its steps),
 *  and how dark it is at its middle (critic 4, 2026-12-12: "nothing casts a shadow ... the barrel,
 *  crate and table float"). */
export const CONTACT = { grow_m: 0.12, lift_m: 0.012, strength: 0.55 };   // wear + 2 steps stays under textile
/** T-4529: a room's own three masks (a hotel's are CONTACT_SHAPE): the patch under a piece, a floor
 *  worn or stained, the soot over a stove. The worn floor was a mat of new boards, their edges ruled
 *  and their grain across the floor's, laid over carpet as well; soot was a grey board on the wall.
 *  How dark each is at its middle, and how far over its slot the soot lies: round the pipe's collar. */
export const CONTACT_MASK = { solid: 0, wear: 1, soot: 2 };
export const WEAR = { strength: 0.14, soot: 0.42, soot_up_m: 0.7 };

// --- the builder ---------------------------------------------------------------------------

/** Two steps of a turned profile that meet within this angle shade as one curve (lathe); past it the edge is kept. */
export const CREASE_DEG = 40;
const CREASE_COS = Math.cos(CREASE_DEG * Math.PI / 180);
/**
 * The sides a turned part of radius r (m) is drawn in: at least `seg` (what its family asked for),
 * and enough that its outline's corners stand no more than SAG_M off the true circle, in even
 * counts up to SIDES_MAX (the 1871 smooth sweep, 2026-12-24: a round table's top in 12 and a
 * barrel in 8 kept a polygon's outline however they were shaded). A cup or a stovepipe keeps its 8.
 */
export const SAG_M = 0.006, SIDES_MAX = 24;
export function turned(r, seg = 8) {
  if (!(r > SAG_M)) return seg;
  return Math.max(seg, Math.min(SIDES_MAX, 2 * Math.ceil(Math.PI / Math.acos(1 - SAG_M / r) / 2)));
}

/**
 * Collects a model's parts by role. Positions in metres, normals unit, uv in metres (the
 * assembler's convention, so a bound texture tiles as it does on the walls), Uint16 indices.
 */
class Builder {
  /** `wood(role)`: is the role drawn in a wood class (GRAIN_CLASSES)? Its grain then follows each member. */
  constructor(wood = null) { this.parts = new Map(); this.m = IDENT; this.role = 'body'; this.wood = wood; }
  /** Is the current role wood? */
  grained() { return !!this.wood?.(this.role); }
  part(role) {
    let p = this.parts.get(role);
    if (!p) this.parts.set(role, (p = { role, pos: [], nor: [], uv: [], idx: [] }));
    return p;
  }
  /** Run fn with the transform m (rotation then translation) applied after the current one. */
  at(t, fn, ry = 0, rx = 0, rz = 0, s = null) {
    const was = this.m;
    this.m = mul(was, xform(t, ry, rx, rz, s));
    fn();
    this.m = was;
  }
  as(role, fn) { const was = this.role; this.role = role; fn(); this.role = was; }
  /** A quad a, b, c, d (counterclockwise seen from its front), with uvs; `nrm` gives each corner its own (already placed) normal, for a turned face. */
  quad(a, b, c, d, uv, nrm = null) {
    const p = this.part(this.role), m = this.m;
    const A = tp(m, a), Bq = tp(m, b), Cq = tp(m, c);
    const n = nrm ? null : norm(cross(sub(Bq, A), sub(Cq, A)));
    const o = p.pos.length / 3;
    for (const [k, q] of [a, b, c, d].entries()) {
      p.pos.push(...tp(m, q)); p.nor.push(...(nrm ? nrm[k] : n)); p.uv.push(uv[k][0], uv[k][1]);
    }
    p.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tri(a, b, c, uv, nrm = null) {
    const p = this.part(this.role), m = this.m;
    const A = tp(m, a), Bq = tp(m, b), Cq = tp(m, c);
    const n = nrm ? null : norm(cross(sub(Bq, A), sub(Cq, A)));
    const o = p.pos.length / 3;
    for (const [k, q] of [A, Bq, Cq].entries()) { p.pos.push(...q); p.nor.push(...(nrm ? nrm[k] : n)); p.uv.push(uv[k][0], uv[k][1]); }
    p.idx.push(o, o + 1, o + 2);
  }
  /** An axis-aligned box, x0..x1, y0..y1, z0..z1; `skip` names faces not drawn ('-y' under a piece on the floor). */
  box(x0, y0, z0, x1, y1, z1, skip = '') {
    if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5 || z1 - z0 < 1e-5) return;
    const f = (k) => !skip.includes(k);
    if (this.grained()) return this.board(x0, y0, z0, x1, y1, z1, f);
    if (f('+z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    if (f('-z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [[-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]]);
    if (f('+x')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [[-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]]);
    if (f('-x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]);
    if (f('+y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]);
    if (f('-y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  }
  /**
   * A box of wood: a board, a rail, a stile, a leg, a top. The scans' grain runs along u, so on
   * every face u runs along the member: along the box's longest side where the face holds it, else
   * along the face's own longer edge (a case's side under a wide body stands its grain upright).
   * Across the grain a narrow face is centred on one board of the pine scan (BOARD_M wide, thirteen
   * to its two metres), so no joint line runs down a leg or a rail; a wide face (a table top, a case
   * side) is glued up of boards, starting on a joint. Each member starts at its own place in the
   * scan, so four legs are not four copies.
   */
  board(x0, y0, z0, x1, y1, z1, f) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1], size = [x1 - x0, y1 - y0, z1 - z0];
    const long = size[0] >= size[1] - 1e-6 && size[0] >= size[2] - 1e-6 ? 0 : size[1] >= size[2] - 1e-6 ? 1 : 2;
    const mid = tp(this.m, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
    const pick = hash3(mid[0], mid[1], mid[2]);
    // a face: its fixed axis n at `at`, its in-plane axes a and b, wound a x b = +n (or -n when `back`)
    const face = (n, back) => {
      const a = (n + 1) % 3, b = (n + 2) % 3;
      const g = long === a || (long !== b && size[a] >= size[b]) ? a : b, c = g === a ? b : a;   // grain along g, across c
      const start = Math.floor(pick * 13 + n * 5 + (back ? 3 : 0)) % 13;
      const u0 = pick * 2 + n * 0.37 - lo[g];
      const v0 = size[c] <= BOARD_M - 0.012
        ? (start + BOARD_PHASE + 0.5) * BOARD_M - (lo[c] + hi[c]) / 2     // inside one board
        : (start + BOARD_PHASE) * BOARD_M + 0.006 - lo[c];                 // boards, from just past a joint
      const P = (i, j) => { const q = [0, 0, 0]; q[n] = back ? lo[n] : hi[n]; q[a] = i ? hi[a] : lo[a]; q[b] = j ? hi[b] : lo[b]; return q; };
      const UV = (q) => [q[g] + u0, q[c] + v0];
      const ring = back ? [P(0, 0), P(0, 1), P(1, 1), P(1, 0)] : [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
      this.quad(ring[0], ring[1], ring[2], ring[3], ring.map(UV));
    };
    for (const [n, name] of [[0, 'x'], [1, 'y'], [2, 'z']]) {
      if (f('+' + name)) face(n, false);
      if (f('-' + name)) face(n, true);
    }
  }
  /** A box by its centre and size. */
  cbox(cx, cy, cz, sx, sy, sz, skip = '') { this.box(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, skip); }
  /**
   * A turned solid about the y axis through (cx, cz): profile [[r, y], ...] from the foot up,
   * `seg` sides, a band of quads a profile step (a radius of 0 closes it).
   *
   * Its normals turn with it (the 1871 smooth sweep, 2026-12-24: until then every band was
   * flat-shaded quads, so a stove, a barrel, a table leg and a kettle read as prisms at any count
   * of sides). A corner takes the turned surface's own normal at its angle, so the piece shades
   * round about its axis; along the profile, two steps that meet within CREASE_DEG share one
   * normal where they meet, so a barrel's belly is one curve while a rim, a hoop's edge and a
   * moulding keep theirs. No vertex or triangle is added: the bands keep their own corners.
   */
  lathe(cx, cz, profile, seg = 8, a0 = 0) {
    const m = this.m, steps = profile.length - 1;
    // each step's normal in the profile's own plane [out along the radius, up], null where it has no face
    const own = [];
    for (let k = 0; k < steps; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], l = Math.hypot(r1 - r0, y1 - y0);
      own.push((r0 < 1e-5 && r1 < 1e-5) || l < 1e-9 ? null : [(y1 - y0) / l, -(r1 - r0) / l]);
    }
    // step k's normal at its foot (end 0) or its head (end 1): shared with the step it meets there within the crease
    const meet = (k, end) => {
      const n = own[k], o = own[end ? k + 1 : k - 1] ?? null;
      if (!o || n[0] * o[0] + n[1] * o[1] < CREASE_COS) return n;
      const l = Math.hypot(n[0] + o[0], n[1] + o[1]);
      return [(n[0] + o[0]) / l, (n[1] + o[1]) / l];
    };
    // that normal at angle t, placed: the cross of the surface's two tangents as the transform leaves them
    const lin = (v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
    const placed = ([nr, ny], t) => norm(cross(lin([Math.cos(t), 0, -Math.sin(t)]), lin([-ny * Math.sin(t), nr, -ny * Math.cos(t)])));
    const wood = this.grained();
    // a turning starts at its own place in the scan (four turned legs are not four copies)
    const mid = tp(this.m, [cx, profile[0][1], cz]), pick = wood ? hash3(mid[0], mid[1], mid[2]) : 0;
    const P = (r, y, t) => [cx + r * Math.sin(t), y, cz + r * Math.cos(t)];
    // a turning drawn stretched (a mound of hay is a lathe scaled to its plan) keeps its texture's scale
    const kx = Math.hypot(m[0], m[1], m[2]), ky = Math.hypot(m[3], m[4], m[5]), kz = Math.hypot(m[6], m[7], m[8]), kr = (kx + kz) / 2;
    const ys = profile.map((q) => q[1]), hoop = Math.max(...ys) - Math.min(...ys) < 0.5 * Math.max(...profile.map((q) => q[0]));
    for (let k = 0; k < steps; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      if (!own[k]) continue;
      const n0 = meet(k, 0), n1 = meet(k, 1);
      // A flat band (a round top, a seat, a lid, a foot): its texture lies in its own plane. Wound
      // about the axis it took one line of the scan a wedge and drew it out from rim to centre.
      // (flat: nearer level than upright, as a cushion's faces are laid by the plane they mostly face)
      const flat = Math.abs(y1 - y0) <= Math.abs(r1 - r0);
      // a wood turning's grain runs up its axis (the scans' grain runs along u); a hoop's, a rim's
      // or a round top's edge's (a band far wider round than it is high) runs round it
      // (round a slender turning the band is centred on one board of the pine scan, as `board` does)
      const round = 2 * Math.PI * Math.max(r0, r1) * kr, start = Math.floor(pick * 13);
      const across = round <= BOARD_M - 0.012 ? (start + BOARD_PHASE + 0.5) * BOARD_M - round / 2 : (start + BOARD_PHASE) * BOARD_M + 0.006;
      const UV = flat ? (q) => [q[0] * kx + pick, -q[2] * kz] : wood && !hoop ? (q, s, y) => [y * ky + 2 * pick, s * kr + across] : (q, s, y) => [s * kr + pick, y * ky];
      for (let i = 0; i < seg; i++) {
        const a = a0 + (i / seg) * 2 * Math.PI, b = a0 + ((i + 1) / seg) * 2 * Math.PI;
        const s0 = (i / seg) * 2 * Math.PI * Math.max(r0, r1), s1 = ((i + 1) / seg) * 2 * Math.PI * Math.max(r0, r1);
        // a point on the axis has no angle of its own: it takes the middle of its side's
        const A = P(r0, y0, a), Bq = P(r0, y0, b), C = P(r1, y1, b), D = P(r1, y1, a);
        if (r1 < 1e-5) { const O = P(0, y1, a); this.tri(A, Bq, O, [UV(A, s0, y0), UV(Bq, s1, y0), UV(O, flat ? 0 : s0, y1)], [placed(n0, a), placed(n0, b), placed(n1, (a + b) / 2)]); }
        else if (r0 < 1e-5) { const O = P(0, y0, a); this.tri(O, C, D, [UV(O, flat ? 0 : s0, y0), UV(C, s1, y1), UV(D, s0, y1)], [placed(n0, (a + b) / 2), placed(n1, b), placed(n1, a)]); }
        else this.quad(A, Bq, C, D, [UV(A, s0, y0), UV(Bq, s1, y0), UV(C, s1, y1), UV(D, s0, y1)], [placed(n0, a), placed(n0, b), placed(n1, b), placed(n1, a)]);
      }
    }
  }
  /** A cylinder about y from y0 to y1, radii r0 (foot) and r1, capped at the top (and foot if asked). */
  cyl(cx, cz, y0, y1, r0, r1 = r0, seg = 8, foot = false) {
    const prof = [[r0, y0], [r1, y1], [0, y1]];
    if (foot) prof.unshift([0, y0]);
    this.lathe(cx, cz, prof, seg);
  }
  /** A round rod from point a to point b (a leg, a rail, a spindle), r its radius, `seg` sides, no caps. */
  rod(a, b, r, seg = 5) {
    const d = sub(b, a), L = Math.hypot(...d);
    if (L < 1e-5) return;
    const u = norm(d);
    // turn +y onto u
    const ax = cross([0, 1, 0], u), s = Math.hypot(...ax), c = u[1];
    let R = IDENT;
    if (s > 1e-6) R = rotAxis(norm(ax), Math.atan2(s, c));
    else if (c < 0) R = rotAxis([1, 0, 0], Math.PI);
    const was = this.m;
    this.m = mul(was, [...R.slice(0, 9), a[0], a[1], a[2]]);
    this.lathe(0, 0, [[r, 0], [r, L]], seg);
    this.m = was;
  }
  /** A square bar from a to b, side t (a stretcher, a rail): a box turned onto the segment. */
  bar(a, b, t) {
    const d = sub(b, a), L = Math.hypot(...d);
    if (L < 1e-5) return;
    const yaw = Math.atan2(d[0], d[2]), pitch = -Math.asin(Math.max(-1, Math.min(1, d[1] / L)));
    this.at(a, () => this.box(-t / 2, -t / 2, 0, t / 2, t / 2, L), yaw, pitch);
  }
  /**
   * A soft stuffed shape (a mattress, a pillow, a tick): a superellipsoid about (cx, cy, cz) with
   * half sizes hx, hy, hz. e1 rounds it top to bottom and e2 round its plan (near 0 a box, 1 an
   * ellipsoid), so a mattress keeps flat faces with rolled edges and a pillow puffs to thin edges.
   * `upper`: only its top half (nv even), as the roll of a cloth over what it covers.
   */
  cushion(cx, cy, cz, hx, hy, hz, e1 = 0.3, e2 = 0.2, nu = 28, nv = 10, upper = false) {
    const f = (x, m) => Math.sign(x) * Math.abs(x) ** m;
    const P = (u, v) => [cx + hx * f(Math.cos(v), e1) * f(Math.cos(u), e2), cy + hy * f(Math.sin(v), e1),
      cz + hz * f(Math.cos(v), e1) * f(Math.sin(u), e2)];
    // Each face is laid in the plane it mostly faces (its top from above, its sides from the
    // side), so the weave keeps its scale all round. x + z for u drew every thread out to nothing
    // on the two corners that face along that diagonal.
    let UV = null;
    const lay = (a, b, c) => {
      const n = cross(sub(b, a), sub(c, a)), ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
      UV = ay >= ax && ay >= az ? (q) => [q[0], -q[2]] : ax >= az ? (q) => [q[2], q[1]] : (q) => [q[0], q[1]];
    };
    // outward when the face's normal points away from the centre
    const out = (a, b, c) => { const n = cross(sub(b, a), sub(c, a)); return n[0] * (a[0] - cx) + n[1] * (a[1] - cy) + n[2] * (a[2] - cz) >= 0; };
    this.soft(65, () => { for (let i = 0; i < nu; i++) for (let j = upper ? nv / 2 : 0; j < nv; j++) {
      const u0 = (i / nu) * 2 * Math.PI, u1 = ((i + 1) / nu) * 2 * Math.PI;
      const v0 = -Math.PI / 2 + (j / nv) * Math.PI, v1 = -Math.PI / 2 + ((j + 1) / nv) * Math.PI;
      const a = P(u0, v0), b = P(u1, v0), c = P(u1, v1), d = P(u0, v1);
      lay(a, j === 0 ? c : b, j === 0 ? d : c);
      if (j === 0) { if (out(a, c, d)) this.tri(a, c, d, [UV(a), UV(c), UV(d)]); else this.tri(a, d, c, [UV(a), UV(d), UV(c)]); continue; }
      if (j === nv - 1) { if (out(a, b, c)) this.tri(a, b, c, [UV(a), UV(b), UV(c)]); else this.tri(a, c, b, [UV(a), UV(c), UV(b)]); continue; }
      if (out(a, b, c)) this.quad(a, b, c, d, [UV(a), UV(b), UV(c), UV(d)]);
      else this.quad(d, c, b, a, [UV(d), UV(c), UV(b), UV(a)]);
    } });
  }
  /**
   * Shade what `fn` draws as one soft surface (the 1871 smooth sweep, round 3, 2026-12-24): where
   * its faces meet within `deg` they share a normal, so stuffing and cloth keep no facets; a
   * sharper meeting keeps its edge. No vertex or triangle is added.
   */
  soft(deg, fn) {
    const from = new Map([...this.parts].map(([k, p]) => [k, p.pos.length / 3])), at = new Map(), all = [];
    fn();
    for (const [k, p] of this.parts) for (let i = from.get(k) ?? 0; i < p.pos.length / 3; i++) {
      const key = [0, 1, 2].map((c) => Math.round(p.pos[i * 3 + c] * 1e4)).join(), v = { p, i, n: p.nor.slice(i * 3, i * 3 + 3) };
      all.push(v); if (at.has(key)) at.get(key).push(v); else at.set(key, [v]);
    }
    const cos = Math.cos(deg * Math.PI / 180), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const vs of at.values()) for (const v of vs) {
      const near = vs.filter((o) => dot(o.n, v.n) >= cos);
      const n = norm(near.reduce((t, o) => [t[0] + o.n[0], t[1] + o.n[1], t[2] + o.n[2]], [0, 0, 0]));
      for (let c = 0; c < 3; c++) v.p.nor[v.i * 3 + c] = n[c];
    }
  }
  /**
   * An upholstered pad: a w x l block t thick lying about the origin, puffing up from its flat
   * underside (not drawn), its corners and top edges rolled over r and its top a little crowned.
   * `plain` keeps the corners square in outline (18 triangles for 40, for Crosby's 350 chairs;
   * 16 with `open`, which leaves out a hidden side: 0 its +z, 2 its -z) and only shades them round.
   */
  pad(w, l, t, r = 0.05, plain = false, open = -1) {
    // a face's cloth is laid in the plane it mostly faces (the top in x and z, a side along its own
    // run and up it), so the weave keeps its scale and no side draws one thread out across itself
    const laid = (v) => {
      const e1 = sub(v[1], v[0]), e2 = sub(v[2], v[0]), n = cross(e1, e2).map(Math.abs);
      return v.map(n[1] >= n[0] && n[1] >= n[2] ? (q) => [q[0], q[2]] : n[0] >= n[2] ? (q) => [q[2], q[1]] : (q) => [q[0], q[1]]);
    };
    const ring = (i, y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, z], k) => {
      const X = x * (w / 2 - i), Z = z * (l / 2 - i), a = [X - x * (r - i), y, Z], b = [X, y, Z - z * (r - i)];
      return k % 2 ? [a, b] : [b, a];
    });
    if (plain) {
      const up = [[-1, 1], [1, 1], [1, -1], [-1, -1]], q = (i, y) => up.map(([x, z]) => [x * (w / 2 - i), y, z * (l / 2 - i)]);
      const R = [q(0, 0), q(0, t - r * 0.6), q(r, t)], put = (...v) => this.quad(...v, laid(v));
      this.soft(95, () => {
        for (let i = 0; i < 4; i++) for (let k = open === i ? 1 : 0; k < 2; k++) { const j = (i + 1) % 4; put(R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]); }
        put(...R[2]);
      });
      return;
    }
    const rings = [ring(0, 0), ring(0, t - r * 0.8), ring(r * 0.7, t)];
    this.soft(80, () => {
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        for (let k = 0; k < 2; k++) { const q = [rings[k][j], rings[k][i], rings[k + 1][i], rings[k + 1][j]]; this.quad(...q, laid(q)); }
        const c = [[0, t + r * 0.3, 0], rings[2][j], rings[2][i]]; this.tri(...c, laid(c));
      }
    });
  }
  /** A flat rectangle facing up at height y. */
  flat(x0, z0, x1, z1, y) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]); }
}

/** The wood classes: their scans' grain runs along u (interiors/materials/library.json). */
export const GRAIN_CLASSES = new Set(['pine_boards', 'grained_wood']);
/** A board of the pine scan: thirteen across its two metres, the first joint BOARD_PHASE of a board up from v = 0. */
export const BOARD_M = 2 / 13;
export const BOARD_PHASE = 0.556;
/** A number in [0, 1) from a place (a member's own start in the scan). */
const hash3 = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + 1.37) * 43758.5453; return v - Math.floor(v); };

// --- small vector and transform helpers (3x4, column-major rotation then translation) -------
const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** m applied to point p: m[0..8] the rotation's columns, m[9..11] the translation. */
const tp = (m, p) => [m[0] * p[0] + m[3] * p[1] + m[6] * p[2] + m[9], m[1] * p[0] + m[4] * p[1] + m[7] * p[2] + m[10], m[2] * p[0] + m[5] * p[1] + m[8] * p[2] + m[11]];
/** A direction turned by m (its rotation only). */
const dirOf = (m, v) => norm(sub(tp(m, v), [m[9], m[10], m[11]]));
const mul = (a, b) => {
  const r = new Array(12);
  for (let c = 0; c < 3; c++) for (let i = 0; i < 3; i++) r[c * 3 + i] = a[i] * b[c * 3] + a[3 + i] * b[c * 3 + 1] + a[6 + i] * b[c * 3 + 2];
  const t = tp(a, [b[9], b[10], b[11]]);
  r[9] = t[0]; r[10] = t[1]; r[11] = t[2];
  return r;
};
function rotAxis([x, y, z], t) {
  const c = Math.cos(t), s = Math.sin(t), k = 1 - c;
  return [c + x * x * k, y * x * k + z * s, z * x * k - y * s, x * y * k - z * s, c + y * y * k, z * y * k + x * s,
    x * z * k + y * s, y * z * k - x * s, c + z * z * k, 0, 0, 0];
}
/** Translate t, after scaling by s, then turning rz about z, then rx about x, then ry about y. */
function xform(t, ry = 0, rx = 0, rz = 0, s = null) {
  let m = IDENT;
  if (ry) m = mul(m, rotAxis([0, 1, 0], ry));
  if (rx) m = mul(m, rotAxis([1, 0, 0], rx));
  if (rz) m = mul(m, rotAxis([0, 0, 1], rz));
  if (s) m = mul(m, [s[0], 0, 0, 0, s[1], 0, 0, 0, s[2], 0, 0, 0]);
  return [...m.slice(0, 9), t[0], t[1], t[2]];
}

// --- the families ------------------------------------------------------------------------
// Each draws a piece of size [w, h, d] (width along x, height, depth along z, front at +z/2),
// centred on its footprint, its foot at y = 0, into roles the model's `materials` name.

const legs4 = (B, w, d, h, inset, t, round = false, splay = 0) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - inset - t / 2), z = sz * (d / 2 - inset - t / 2);
    if (round || splay) B.rod([x + sx * splay, 0, z + sz * splay], [x, h, z], t / 2, 5);
    else B.box(x - t / 2, 0, z - t / 2, x + t / 2, h, z + t / 2, '-y');
  }
};

// T-4088. Shape a seat or back from a series of rings. The outline runs
// counterclockwise about the origin. Each [x scale, y scale, depth, role]
// describes the next seam and the strip ending there. Keep the grain in
// the panel's own plane across all the facets of a padded face.
// A strip that stands up from the panel (a cushion's boxing, its welt) has no
// width in that plane: the cloth there was one line of the weave drawn out
// from seam to seam. Such a strip, and every strip of show wood, is laid by
// its own length: u around the outline, v across the strip, so the weave
// keeps its scale on the boxing and the grain follows the rail round a back.
// The stuffing shades as one curve (B.soft); the rim's square edges keep theirs.
function paddedPanel(B, outline, rings, button = false) {
  B.soft(50, () => panelFaces(B, outline, rings, button));
}
function panelFaces(B, outline, rings, button) {
  let previous, across = 0;
  // the outline's length to each corner, and round once more to the first
  const along = [0];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    along.push(along[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  for (const [sx, sy, z, role] of rings) {
    const ring = outline.map(([x, y]) => [sx * x, sy * y, z]);
    B.as(role, () => {
      let inPlane = 0;
      if (previous) for (let i = 0; i < ring.length; i++) inPlane = Math.max(inPlane, Math.hypot(ring[i][0] - previous[i][0], ring[i][1] - previous[i][1]));
      const dz = previous ? Math.abs(z - previous[0][2]) : 0;
      const strip = previous && (B.grained() || dz > 1.5 * inPlane);
      const width = Math.hypot(dz, inPlane), scale = (Math.abs(sx) + Math.abs(sy)) / 2;
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        if (!previous) {
          const centre = [0, 0, z];
          B.tri(centre, ring[j], ring[i], [centre, ring[j], ring[i]]);
        } else {
          const a = previous[i], b = previous[j], c = ring[j], d = ring[i];
          const u0 = along[i] * scale, u1 = along[i + 1] * scale;
          B.quad(a, b, c, d, strip ? [[u0, across], [u1, across], [u1, across + width], [u0, across + width]] : [a, b, c, d]);
        }
      }
      across += width;
    });
    previous = ring;
  }
  const centre = [0, 0, previous[0][2] + (button ? 0.012 : 0)];
  B.as(button ? 'welt' : 'cover', () => {
    for (let i = 0; i < previous.length; i++) {
      const a = previous[i], b = previous[(i + 1) % previous.length];
      B.tri(centre, a, b, [centre, a, b]);
    }
  });
}


/**
 * A sofa's or an easy chair's stuffing: a seat from y0 to seatH, a back `bt` thick up to `top`, an
 * arm `at` wide at each side (boxes until 2026-12-24, on the phone's own models). Every edge a
 * visitor sees is rolled; the back's own back is plain, and faces hidden in one another are left
 * out. `plain`: square corners (B.pad), for a settee: Crosby's draws 147 of them.
 */
function upholstery(B, w, d, y0, seatH, top, bt, at, plain = false) {
  B.at([0, y0, 0], () => B.pad(w, d, seatH - y0, 0.06, plain, 2));
  const yb = plain ? y0 : seatH - 0.06;
  B.quad([w / 2, yb, -d / 2], [-w / 2, yb, -d / 2], [-w / 2, top, -d / 2], [w / 2, top, -d / 2], [[0, 0], [w, 0], [w, top - yb], [0, top - yb]]);
  B.at([0, (seatH - 0.06 + top) / 2, -d / 2], () => B.pad(w, top - seatH + 0.06, bt, 0.055, plain, 0), 0, Math.PI / 2);
  for (const sx of [-1, 1]) B.at([sx * (w - at) / 2, seatH - 0.07, bt / 2 - 0.02], () => B.pad(at, d - bt + 0.04, 0.27, 0.045, plain, 2));
}

/**
 * A bed's mattress and pillows, stuffed and rounded (owner 2026-12-19: "those mattresses and
 * pillows are absurdly square"): the mattress w x d from y0, `mat` thick, centred at zc (the
 * plan's centre by default), its edges rolled; pillows (two side by side on a bed over 1.1 m
 * wide, else one) puffed to thin edges, leaning a little back toward the head (-z).
 */
function bedding(B, w, d, y0, mat, p, zc = 0) {
  if (w < 0.05 || d < 0.05 || mat < 0.01) return;
  B.cushion(0, y0 + mat / 2, zc, w / 2, mat / 2, d / 2, 0.22, 0.22, 24, 6);
  if (p.pillow === false) return;
  const n = w > 1.1 ? 2 : 1, gap = 0.04, pw = Math.min(0.7, (w - 0.08 - gap * (n - 1)) / n), ph = Math.min(0.16, 0.08 + mat * 0.4), pd = Math.min(0.4, d * 0.22);
  const z = zc - d / 2 + 0.05 + pd / 2;
  for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * (pw + gap);
    B.at([x, y0 + mat + ph * 0.38, z], () => B.cushion(0, 0, 0, pw / 2, ph / 2, pd / 2, 0.7, 0.35, 12, 6), 0, -0.22);
  }
}

export const FAMILIES = {
  // 1933 electric refrigerator. Reserve the front of the envelope for the latch
  // and its top for the compressor. The earlier wooden ice boxes stay carcases.
  refrigerator(B, [w, h, d]) {
    const x = w / 2, z = d / 2, foot = 0.18, top = h - 0.26, front = z - 0.09;
    B.box(-x, foot, -z, x, top, front);
    B.box(-x + 0.023, foot + 0.026, front, x - 0.023, top - 0.16, front + 0.04, '-z');
    B.box(-x + 0.006, top - 0.143, front, x - 0.006, top - 0.006, front + 0.035, '-z');
    B.as('frame', () => {
      B.box(-x + 0.012, foot - 0.023, -z + 0.012, x - 0.012, foot, front - 0.012, '+y');
      for (const side of [-1, 1]) for (const end of [-z + 0.05, front - 0.05]) {
        B.lathe(side * (x - 0.05), end, [[0.025, 0], [0.025, 0.012], [0.016, 0.016], [0.021, foot - 0.023]]);
      }
      for (const y of [foot + 0.12, top - 0.29]) B.cbox(x - 0.022, y, front + 0.025, 0.032, 0.09, 0.047);
      B.cbox(-x + 0.11, top - 0.48, front + 0.048, 0.08, 0.11, 0.018);
      B.cbox(0, top - 0.07, front + 0.039, 0.064, 0.028, 0.01);
      B.cbox(0, top + 0.013, 0, 0.32, 0.026, 0.22);
      B.cbox(0, top + 0.103, 0.113, 0.272, 0.117, 0.012);
    });
    B.as('hardware', () => {
      B.cbox(-x + 0.11, top - 0.48, z - 0.026, 0.03, 0.035, 0.04);
      B.cbox(-x + 0.11, top - 0.48, z - 0.01, 0.13, 0.021, 0.02);
      for (let i = -2; i <= 2; i++) B.cbox(0, top + 0.103 + i * 0.022, 0.12, 0.26, 0.009, 0.006);
      B.lathe(0, 0, [[0.03, h - 0.06], [0.022, h - 0.015], [0.031, h - 0.014], [0.031, h], [0, h]]);
    });
    B.cbox(0, top + 0.113, 0, 0.34, 0.174, 0.22);
  },
  /** A case piece: plinth or legs, carcase, top, panelled or drawered front; an open upper stage, a splash, a slant. */
  carcase(B, [w, h, d], p) {
    const legH = p.legs ?? 0, plinth = legH ? 0 : (p.plinth ?? 0.07), topT = p.top_t ?? 0.03, ov = p.overhang ?? 0.02;
    const upperH = p.upper ? h * (p.upper.frac ?? 0.5) : 0, splash = p.splash ?? 0;
    const bodyTop = h - upperH - splash - (p.slant ? 0 : topT);
    const lowD = p.upper?.lower_d ? d : d;
    const z0 = -d / 2, z1 = z0 + lowD;
    if (legH) { B.as('body', () => legs4(B, w, lowD, legH, 0.02, p.leg_t ?? 0.045, !!p.turned)); }
    B.as('body', () => {
      const yb = legH || plinth;
      if (plinth) B.box(-w / 2 + 0.02, 0, z0 + 0.02, w / 2 - 0.02, plinth, z1 - 0.01, '-y');
      B.box(-w / 2, yb, z0, w / 2, bodyTop, z1, '-y');
      // the front: a grid of panels or drawer fronts proud of the carcase
      const rows = p.rows ?? 1, cols = p.cols ?? 1, m = 0.04;
      if (rows * cols > 0 && !p.open) {
        const fh = (bodyTop - yb - m) / rows, fw = (w - m) / cols;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const x = -w / 2 + m + c * fw, y = yb + m / 2 + r * fh;
          B.box(x, y, z1, x + fw - m, y + fh - m, z1 + 0.012, '-y');
        }
      }
      if (p.open) {   // open shelves behind a front stile (a counter seen from the clerk's side is the back)
        for (let k = 1; k < (p.open + 1); k++) B.box(-w / 2 + 0.03, yb + k * (bodyTop - yb) / (p.open + 1), z0 + 0.03, w / 2 - 0.03, yb + k * (bodyTop - yb) / (p.open + 1) + 0.02, z1 + 0.005);
      }
    });
    if (p.slant) {
      // a slant-front desk: the lid falls from the back at h to the front at the writing height
      B.as('top', () => {
        const yf = bodyTop, depth = d * 0.55, rise = h - yf;
        B.at([0, yf, z1 - depth], () => B.box(-w / 2, 0, 0, w / 2, 0.025, Math.hypot(depth, rise)), 0, -Math.atan2(rise, depth));
        B.box(-w / 2, yf, z0, w / 2, h, z1 - depth + 0.01, '-y');
      });
    } else {
      B.as('top', () => B.box(-w / 2 - ov, bodyTop, z0 - (p.wall ? 0 : ov), w / 2 + ov, bodyTop + topT, z1 + ov, ''));
    }
    if (p.sink) B.as('fitting', () => B.box(-w * 0.3, bodyTop + topT - 0.005, -d * 0.25, w * 0.3, bodyTop + topT + 0.004, d * 0.3, '-y'));
    if (splash) B.as('top', () => B.box(-w / 2, bodyTop + topT, z0, w / 2, bodyTop + topT + splash, z0 + 0.02, '-y'));
    if (p.upper) {
      const ud = d * (p.upper.depth ?? 0.45), y0 = h - upperH, n = p.upper.shelves ?? 2;
      B.as(p.upper.role ?? 'body', () => {
        for (const sx of [-1, 1]) B.box(sx > 0 ? w / 2 - 0.025 : -w / 2, y0, z0, sx > 0 ? w / 2 : -w / 2 + 0.025, h, z0 + ud, '-y');
        B.box(-w / 2, y0, z0, w / 2, h, z0 + 0.015, '-y');
        for (let k = 1; k <= n; k++) B.box(-w / 2 + 0.025, y0 + (k * upperH) / (n + 1), z0, w / 2 - 0.025, y0 + (k * upperH) / (n + 1) + 0.02, z0 + ud);
        if (p.upper.doors) B.box(-w / 2 + 0.03, y0 + 0.03, z0 + ud, w / 2 - 0.03, h - 0.06, z0 + ud + 0.012, '-y');
        B.box(-w / 2 - 0.02, h - 0.04, z0, w / 2 + 0.02, h, z0 + ud + 0.03);
      });
    }
    if (p.cornice) B.as('body', () => B.box(-w / 2 - 0.03, h - p.cornice, z0, w / 2 + 0.03, h, z1 + 0.03));
    if (p.cage) {   // a bar's cage: posts and a head rail over the counter
      B.as('body', () => {
        const n = Math.max(2, Math.round(w / 0.6));
        for (let k = 0; k <= n; k++) { const x = -w / 2 + 0.03 + k * (w - 0.06) / n; B.rod([x, bodyTop + topT, z1 - 0.05], [x, h - 0.08, z1 - 0.05], 0.012, 4); }
        B.box(-w / 2, h - 0.08, z1 - 0.1, w / 2, h, z1, '');
      });
    }
    if (p.gallery) B.as('top', () => B.box(-w / 2, bodyTop + topT, z0, w / 2, bodyTop + topT + p.gallery, z0 + 0.03, '-y'));
  },

  /** Open shelving: uprights, shelves, an optional back and bins (a rack, a bookcase, a wine bin). */
  shelving(B, [w, h, d], p) {
    const n = p.shelves ?? 4, ups = p.uprights ?? Math.max(2, Math.round(w / 1.0) + 1), t = 0.025;
    B.as('body', () => {
      for (let k = 0; k < ups; k++) { const x = -w / 2 + t / 2 + k * (w - t) / (ups - 1); B.box(x - t / 2, 0, -d / 2, x + t / 2, h, d / 2, '-y'); }
      for (let k = 0; k < n; k++) { const y = (p.foot ?? 0.08) + k * (h - (p.foot ?? 0.08) - 0.03) / Math.max(1, n - 1); B.box(-w / 2, y, -d / 2, w / 2, y + 0.022, d / 2); }
      if (p.back) B.box(-w / 2, 0, -d / 2, w / 2, h, -d / 2 + 0.012, '-y');
      if (p.bins) for (let k = 1; k < p.bins; k++) { const x = -w / 2 + k * w / p.bins; B.box(x - 0.01, 0, -d / 2, x + 0.01, h, d / 2, '-y'); }
      if (p.top) B.box(-w / 2 - 0.02, h - 0.03, -d / 2, w / 2 + 0.02, h, d / 2 + 0.02);
    });
  },

  /** A glazed show case on legs: a frame, a glass box and a base. */
  show_case(B, [w, h, d], p) {
    const leg = p.legs ?? 0.55, f = 0.03;
    B.as('body', () => {
      legs4(B, w, d, leg, 0.03, 0.05, !!p.turned);
      B.box(-w / 2, leg, -d / 2, w / 2, leg + 0.08, d / 2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * w / 2 - (sx > 0 ? f : 0), leg + 0.08, sz * d / 2 - (sz > 0 ? f : 0), sx * w / 2 + (sx < 0 ? f : 0), h, sz * d / 2 + (sz < 0 ? f : 0), '-y');
      B.box(-w / 2, h - f, -d / 2, w / 2, h, d / 2, '-y');
    });
    B.as('glass', () => B.box(-w / 2 + f, leg + 0.08, -d / 2 + f, w / 2 - f, h - f, d / 2 - f, '-y'));
  },

  /** A table: top, apron and legs (square, turned, splayed, a pedestal or trestles), or a round top. */
  table(B, [w, h, d], p) {
    const topT = p.top_t ?? 0.035, ov = p.overhang ?? 0.05, legT = p.leg_t ?? 0.06, apron = p.apron ?? 0.1;
    const legs = p.legs ?? 'square';
    B.as('top', () => {
      if (p.round) B.cyl(0, 0, h - topT, h, Math.min(w, d) / 2, Math.min(w, d) / 2, turned(Math.min(w, d) / 2, 12));
      else B.box(-w / 2, h - topT, -d / 2, w / 2, h, d / 2);
    });
    B.as('frame', () => {
      const lw = (p.round ? Math.min(w, d) * 0.7 : w) - 2 * ov, ld = (p.round ? Math.min(w, d) * 0.7 : d) - 2 * ov;
      if (legs === 'pedestal') {
        B.cyl(0, 0, 0.12, h - topT, 0.07, 0.06, 8);
        for (let k = 0; k < (p.feet ?? 4); k++) {
          const a = (k / (p.feet ?? 4)) * 2 * Math.PI + Math.PI / 4;
          B.bar([0, 0.1, 0], [Math.sin(a) * Math.min(w, d) * 0.32, 0.02, Math.cos(a) * Math.min(w, d) * 0.32], 0.05);
        }
        return;
      }
      if (legs === 'trestle') {
        for (const sx of [-1, 1]) {
          const x = sx * (w / 2 - ov - 0.15);
          B.box(x - 0.04, 0, -d / 2 + ov, x + 0.04, 0.06, d / 2 - ov, '-y');
          B.box(x - 0.035, 0.06, -0.05, x + 0.035, h - topT, 0.05);
          B.box(x - 0.04, h - topT - 0.06, -d / 2 + ov, x + 0.04, h - topT, d / 2 - ov);
        }
        B.box(-w / 2 + ov + 0.15, 0.25, -0.03, w / 2 - ov - 0.15, 0.3, 0.03);
        return;
      }
      if (apron) B.box(-lw / 2, h - topT - apron, -ld / 2, lw / 2, h - topT, ld / 2, '');
      const round = legs === 'turned', splay = legs === 'splayed' ? 0.05 : 0;
      legs4(B, lw, ld, h - topT, 0, legT, round, splay);
      if (round) for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.lathe(sx * (lw / 2 - legT / 2), sz * (ld / 2 - legT / 2), [[legT * 0.55, 0.18], [legT * 0.85, 0.24], [legT * 0.55, 0.3]], 5);
      if (legs === 'tapered') { /* drawn square: a Federal leg's taper is under a centimetre at the foot */ }
      if (p.stretcher) for (const sz of [-1, 1]) B.box(-lw / 2 + legT, 0.12, sz * (ld / 2 - legT / 2) - 0.015, lw / 2 - legT, 0.16, sz * (ld / 2 - legT / 2) + 0.015);
      if (p.shelf) B.box(-lw / 2 + legT / 2, 0.14, -ld / 2 + legT / 2, lw / 2 - legT / 2, 0.16, ld / 2 - legT / 2);
      if (p.drawer) B.box(-lw * 0.3, h - topT - apron + 0.015, ld / 2, lw * 0.3, h - topT - 0.015, ld / 2 + 0.012, '-y');
      if (p.vise) B.box(w / 2 - ov - 0.25, h - topT - 0.15, d / 2 - 0.02, w / 2 - ov, h - 0.01, d / 2 + 0.06);
    });
  },

  /** T-4088. A reconstructed parlour suite with turned feet and exposed crest rails. */
  hotel_seat(B, [w, h, d], p) {
    const seat = p.seat_h, arms = p.style !== 'side';
    const front = d / 2, rear = -front, leg = seat - 0.18;
    B.as('frame', () => {
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - 0.09);
        B.lathe(x, front - 0.105, [[0.027, 0], [0.019, leg * 0.58],
          [0.046, leg * 0.81], [0.034, leg + 0.01]], 4, Math.PI / 4);
        B.rod([x, 0.006, rear + 0.06], [x, leg + 0.035, rear + 0.11], 0.032, 4);
      }
      B.box(-w / 2 + 0.045, leg, rear + 0.045, w / 2 - 0.045, seat - 0.105, front - 0.045);
    });

    // The boxed seat rises to a shallow crown above its contrasting welt.
    const half = w / 2 - (arms ? 0.085 : 0.01), depth = (d - 0.1) / 2;
    const cushion = [[-half + 0.05, -depth], [half - 0.05, -depth], [half, -depth + 0.05],
      [half, depth - 0.05], [half - 0.05, depth], [-half + 0.05, depth], [-half, depth - 0.05], [-half, -depth + 0.05]];
    B.at([0, seat, 0.045], () => paddedPanel(B, cushion, [
      [0.96, 0.95, -0.115, 'cover'], [1, 1, -0.034, 'cover'],
      [0.995, 0.99, -0.023, 'welt'], [0.85, 0.84, 0.006, 'cover'],
    ]), 0, -Math.PI / 2);

    // The wood rim follows the arched back. A roll of stuffing rises
    // inside it, then pulls in towards the covered centre button.
    const bw = w * (arms ? 0.48 : 0.45), bh = (h - seat + 0.07) / 2;
    const back = [[-0.81, -1], [0.81, -1], [1, 0.32], [0.91, 0.67],
      [0.55, 0.88], [0, 1], [-0.55, 0.88], [-0.91, 0.67], [-1, 0.32]].map(([x, y]) => [bw * x, bh * y]);
    B.at([0, h - bh, rear + 0.085], () => paddedPanel(B, back, [
      [0.88, 0.87, -0.047, 'cover'], [1, 1, -0.023, 'frame'],
      [0.92, 0.9, 0.041, 'frame'], [0.9, 0.865, 0.04, 'welt'],
      [0.68, 0.68, 0.09, 'cover'], [0.018 / bw, 0.018 / bh, 0.063, 'cover'],
    ], true), 0, -0.12);

    if (arms) for (const sx of [-1, 1]) {
      const x = sx * (w / 2 - 0.078), y = seat + 0.174;
      // A turned support, wood arm rail and padded roll with a welt at the nose.
      B.as('frame', () => {
        B.lathe(x, front - 0.114, [[0.046, seat - 0.11],
          [0.024, seat + 0.046], [0.046, y - 0.05]], 4, Math.PI / 4);
        B.cbox(x, y - 0.06, 0, 0.082, 0.045, d - 0.1, '+y');
        B.rod([x, seat - 0.1, rear + 0.14], [x, y, rear + 0.12], 0.034, 4);
      });
      B.at([x, y, 0], () => {
        B.as('cover', () => B.lathe(0, 0, [[0, rear + 0.085], [0.068, rear + 0.09],
          [0.071, front - 0.08]], 6));
        B.as('welt', () => B.lathe(0, 0, [[0.071, front - 0.08], [0.067, front - 0.068]], 6));
        B.as('cover', () => B.lathe(0, 0, [[0.067, front - 0.068], [0, front - 0.025]], 6));
      }, 0, Math.PI / 2);
    }
  },

  /** A chair: four legs, a seat and a back in the style named (ladderback, Windsor, bentwood, pressed-back, upholstered...). */
  chair(B, [w, h, d], p) {
    const style = p.style ?? 'windsor', seatH = p.seat_h ?? Math.min(0.46, h * 0.5), sw = w * 0.92, sd = d * 0.85;
    const back = -sd / 2 + 0.03, legT = p.leg_t ?? 0.035;
    const seatRole = p.upholstered ? 'cloth' : 'seat';
    const rocker = style === 'rocker';
    B.as('frame', () => {
      if (style === 'club' || style === 'easy') {   // an upholstered easy chair: a box on short feet
        legs4(B, sw, sd, 0.1, 0.03, 0.05, true);
        return;
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = sx * (sw / 2 - 0.05), z = sz * (sd / 2 - 0.05);
        const splay = style === 'windsor' || style === 'windsor_low' || style === 'rocker' || style === 'stool' ? 0.04 : style === 'bentwood' ? 0.03 : 0;
        if (style === 'ladderback' || style === 'hall' || style === 'pressed' || style === 'parlour') {
          const top = sz < 0 ? (style === 'parlour' ? seatH + 0.08 : seatH) : seatH;
          B.box(x - legT / 2, rocker ? 0.05 : 0, z - legT / 2, x + legT / 2, top, z + legT / 2, top > seatH ? '-y' : '-y+y');   // its head is inside the seat
        } else B.rod([x + sx * splay, rocker ? 0.05 : 0, z + sz * splay], [x, seatH, z], legT / 2, 5);
      }
      if (style === 'ladderback' || style === 'pressed' || style === 'hall') for (const y of [0.15, 0.28]) {
        B.box(-sw / 2 + 0.05, y, sd / 2 - 0.065, sw / 2 - 0.05, y + 0.02, sd / 2 - 0.035);
        for (const sx of [-1, 1]) B.box(sx * (sw / 2 - 0.05) - 0.01, y, -sd / 2 + 0.05, sx * (sw / 2 - 0.05) + 0.01, y + 0.02, sd / 2 - 0.05);
      }
      if (style === 'bentwood') B.lathe(0, 0, [[sw * 0.42, 0.2], [sw * 0.42, 0.215]], turned(sw * 0.48, 10));
      if (rocker) for (const sx of [-1, 1]) B.bar([sx * (sw / 2 - 0.05), 0.02, -d / 2 - 0.05], [sx * (sw / 2 - 0.05), 0.02, d / 2 + 0.05], 0.03);
    });
    B.as(seatRole, () => {
      if (style === 'club' || style === 'easy') {
        upholstery(B, sw, sd, 0.1, seatH, h, 0.18, 0.12);
        return;
      }
      if (style === 'bentwood') B.cyl(0, 0, seatH - 0.03, seatH, sw * 0.48, sw * 0.48, turned(sw * 0.48, 10));
      else if (style === 'windsor' || style === 'windsor_low' || style === 'rocker') B.box(-sw / 2, seatH - 0.04, -sd / 2, sw / 2, seatH, sd / 2);
      else if (p.upholstered) B.at([0, seatH - 0.035, 0], () => B.pad(sw, sd, 0.075, 0.045, true));
      else B.box(-sw / 2, seatH - 0.035, -sd / 2, sw / 2, seatH, sd / 2);
    });
    B.as(p.upholstered && style === 'parlour' ? 'cloth' : 'frame', () => {
      const top = h, y0 = seatH;
      if (style === 'ladderback') {
        for (const sx of [-1, 1]) B.rod([sx * (sw / 2 - 0.05), y0, back], [sx * (sw / 2 - 0.05), top, back - 0.03], legT / 2, 5);
        for (let k = 1; k <= 3; k++) { const y = y0 + k * (top - y0) / 3.6; B.box(-sw / 2 + 0.05, y, back - 0.03, sw / 2 - 0.05, y + 0.06, back - 0.01); }
      } else if (style === 'windsor' || style === 'rocker') {
        // a bow or crest over spindles
        const n = p.spindles ?? 7;
        for (let k = 0; k < n; k++) { const x = -sw * 0.38 + k * (sw * 0.76) / (n - 1); B.rod([x, y0, back], [x * 1.08, top - 0.06, back - 0.06], 0.008, 4); }
        B.box(-sw * 0.45, top - 0.07, back - 0.09, sw * 0.45, top, back - 0.04);
      } else if (style === 'windsor_low') {
        // a low back and arms (the captain's or office chair)
        const n = 9;
        for (let k = 0; k < n; k++) { const a = Math.PI * (0.1 + 0.8 * k / (n - 1)); B.rod([Math.cos(a) * sw * 0.45, y0, -Math.sin(a) * sd * 0.42 + 0.04], [Math.cos(a) * sw * 0.47, y0 + 0.28, -Math.sin(a) * sd * 0.45 + 0.04], 0.008, 4); }
        for (let k = 0; k < 6; k++) {
          const a0 = Math.PI * k / 6, a1 = Math.PI * (k + 1) / 6;
          B.bar([Math.cos(a0) * sw * 0.48, y0 + 0.28, -Math.sin(a0) * sd * 0.46 + 0.04], [Math.cos(a1) * sw * 0.48, y0 + 0.28, -Math.sin(a1) * sd * 0.46 + 0.04], 0.04);
        }
      } else if (style === 'bentwood') {
        for (const sx of [-1, 1]) B.rod([sx * sw * 0.36, y0, back], [sx * sw * 0.34, top - 0.05, back - 0.05], 0.012, 5);
        B.lathe(0, back - 0.02, [[sw * 0.3, top - 0.28], [sw * 0.3, top - 0.25]], 8);
        B.lathe(0, back - 0.04, [[sw * 0.34, top - 0.05], [sw * 0.34, top - 0.02]], 8);
      } else {
        // a framed back (pressed-back, balloon-back, hall chair, parlour chair)
        for (const sx of [-1, 1]) B.box(sx * (sw / 2 - 0.05) - legT / 2, y0, back - 0.03, sx * (sw / 2 - 0.05) + legT / 2, top, back, '-y');
        B.box(-sw / 2 + 0.05, top - (style === 'hall' ? 0.25 : 0.12), back - 0.03, sw / 2 - 0.05, top, back, '-x+x');   // its ends are inside the posts
        if (style !== 'parlour') B.box(-sw * 0.12, y0, back - 0.025, sw * 0.12, top - 0.1, back - 0.005);
        else {   // the stuffed back, puffing forward from its board
          B.quad([sw / 2 - 0.07, y0 + 0.08, back - 0.02], [-sw / 2 + 0.07, y0 + 0.08, back - 0.02], [-sw / 2 + 0.07, top - 0.06, back - 0.02], [sw / 2 - 0.07, top - 0.06, back - 0.02], [[0, 0], [1, 0], [1, 1], [0, 1]]);
          B.at([0, (y0 + top + 0.02) / 2, back - 0.02], () => B.pad(sw - 0.14, top - y0 - 0.14, 0.05, 0.04, true, 0), 0, Math.PI / 2);
        }
      }
      if (p.arms && style !== 'windsor_low') for (const sx of [-1, 1]) {
        B.box(sx * (sw / 2) - 0.025, y0 + 0.2, back, sx * (sw / 2) + 0.025, y0 + 0.23, sd / 2 - 0.02);
        B.rod([sx * sw / 2, y0, sd / 2 - 0.06], [sx * sw / 2, y0 + 0.2, sd / 2 - 0.06], 0.012, 4);
      }
    });
  },

  /** A long seat: a bench, a settle (high back, arms), a pew, a settee or sofa (upholstered), a school bench. */
  seat(B, [w, h, d], p) {
    const style = p.style ?? 'bench', seatH = Math.min(p.seat_h ?? 0.44, h), legs = Math.max(2, Math.round(w / 1.2) + 1);
    if (style === 'bench' || style === 'school') {
      B.as('frame', () => {
        B.box(-w / 2, seatH - 0.04, -d / 2, w / 2, seatH, d / 2);
        for (let k = 0; k < legs; k++) { const x = -w / 2 + 0.08 + k * (w - 0.16) / (legs - 1); B.box(x - 0.025, 0, -d / 2 + 0.03, x + 0.025, seatH - 0.04, d / 2 - 0.03, '-y'); }
        if (style === 'school' && p.back) B.box(-w / 2, seatH, -d / 2, w / 2, seatH + 0.35, -d / 2 + 0.025, '-y');
      });
      return;
    }
    if (style === 'pew' && PEW_ENDS[p.ends]) {
      // a church's pew of the 1850s-1860s: shaped ends with a fielded panel toward the aisle, the
      // back a little under the ends' crest, a capping rail, a book ledge and (asked) a kneeler
      B.as('frame', () => {
        pewEnds(B, w, h, d, p);
        const t = p.end_t ?? 0.045, top = h * 0.93;
        // (the boards' ends stand inside the end boards and are not drawn)
        B.box(-w / 2 + t, seatH - 0.04, -d / 2, w / 2 - t, seatH, d / 2 - 0.02, '+x-x');
        B.box(-w / 2 + t, 0, -d / 2, w / 2 - t, top, -d / 2 + 0.03, '-y+x-x');
        B.box(-w / 2 + t, top, -d / 2 - 0.015, w / 2 - t, top + 0.03, -d / 2 + 0.045, '-y+x-x');     // the back's capping
        B.box(-w / 2 + t, h - 0.27, -d / 2 - 0.12, w / 2 - t, h - 0.25, -d / 2, '+x-x');             // the book ledge behind
        if (p.kneeler) B.box(-w / 2 + t, 0.12, -d / 2 - 0.3, w / 2 - t, 0.16, -d / 2 - 0.1, '');      // the kneeling board
      });
      return;
    }
    if (style === 'settle' || style === 'pew') {
      B.as('frame', () => {
        for (const sx of [-1, 1]) B.box(sx > 0 ? w / 2 - 0.03 : -w / 2, 0, -d / 2, sx > 0 ? w / 2 : -w / 2 + 0.03, style === 'pew' ? h : seatH + 0.2, d / 2, '-y');
        B.box(-w / 2, seatH - 0.04, -d / 2, w / 2, seatH, d / 2);
        B.box(-w / 2, 0, -d / 2, w / 2, h, -d / 2 + 0.03, '-y');
        if (style === 'settle') B.box(-w / 2, 0, d / 2 - 0.04, w / 2, seatH - 0.04, d / 2 - 0.02, '-y');
        if (style === 'pew') B.box(-w / 2, h - 0.25, -d / 2 - 0.12, w / 2, h - 0.23, -d / 2, '');   // the book ledge behind
      });
      return;
    }
    // a settee or sofa: show-wood frame, upholstered seat, back and arms
    B.as('frame', () => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.rod([sx * (w / 2 - 0.055), 0, sz * (d / 2 - 0.055)], [sx * (w / 2 - 0.055), 0.14, sz * (d / 2 - 0.055)], 0.025, sz > 0 ? 4 : 3); });   // the back pair stand in the seat's shade
    B.as('cloth', () => {
      upholstery(B, w, d, 0.14, seatH, h - 0.06, 0.14, 0.1, style === 'settee');
    });
    B.as('frame', () => B.box(-w / 2 - 0.01, h - 0.06, -d / 2, w / 2 + 0.01, h, -d / 2 + 0.06, '-y'));
  },

  /** A stool: a round or square seat on splayed legs with a rung. */
  stool(B, [w, h, d], p) {
    const r = Math.min(w, d) / 2;
    B.as('seat', () => B.cyl(0, 0, h - 0.04, h, r, r, turned(r, 8)));
    B.as('frame', () => {
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; B.rod([Math.sin(a) * r * 1.1, 0, Math.cos(a) * r * 1.1], [Math.sin(a) * r * 0.6, h - 0.04, Math.cos(a) * r * 0.6], 0.016, 5); }
      B.lathe(0, 0, [[r * 0.95, h * 0.35], [r * 0.95, h * 0.37]], turned(r, 8));
    });
  },

  /** A bed: posts, rails, head and foot boards, a tick or mattress and its bedding (or a cot, bunk, crib, guard bed). */
  bed(B, [w, h, d], p) {
    const style = p.style ?? 'post', railH = p.rail_h ?? 0.35, mat = p.mattress ?? 0.18, z0 = -d / 2, z1 = d / 2;
    if (style === 'tick') { B.as('cloth', () => B.cushion(0, h / 2, 0, w / 2, h / 2, d / 2, 0.45, 0.25, 16, 6)); return; }
    // only the mattress, its underside just under the side rails' top (rail_h): drawn with a
    // generated bedstead (models.json glb.with), whose image-to-3D frame comes without one
    if (style === 'mattress') { B.as('cloth', () => bedding(B, w, d, railH - 0.05, mat + 0.05, p)); return; }
    if (style === 'guard') {
      // a guard-room's sloping plank bed: a platform raised at the wall
      B.as('frame', () => {
        B.at([0, 0, 0], () => B.box(-w / 2, h - 0.05, z0, w / 2, h, z1), 0, -0.12);
        for (const sx of [-1, 1]) B.box(sx * (w / 2 - 0.05) - 0.04, 0, z0 + 0.05, sx * (w / 2 - 0.05) + 0.04, h - 0.05, z1 - 0.05, '-y');
      });
      return;
    }
    const tiers = style === 'double_bunk' ? [railH, h - 0.35] : [railH];
    B.as('frame', () => {
      const postT = style === 'iron' || style === 'crib' ? 0.03 : style === 'post' ? 0.07 : 0.06;
      const round = style === 'iron' || style === 'crib' || style === 'post';
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = sx * (w / 2 - postT / 2), z = sz * (d / 2 - postT / 2);
        const top = style === 'post' ? h : sz < 0 ? (p.crest ? h - 0.34 : h) : style === 'headboard' || style === 'panel' ? Math.min(h, railH + 0.55) : style === 'iron' ? h * 0.75 : h;
        if (round) B.rod([x, 0, z], [x, top, z], postT / 2, 6); else B.box(x - postT / 2, 0, z - postT / 2, x + postT / 2, top, z + postT / 2, '-y');
      }
      for (const y of tiers) {
        for (const sx of [-1, 1]) B.box(sx * (w / 2 - 0.03) - 0.02, y - 0.12, z0, sx * (w / 2 - 0.03) + 0.02, y, z1);
        for (const sz of [-1, 1]) B.box(-w / 2, y - 0.12, sz * (d / 2 - 0.03) - 0.02, w / 2, y, sz * (d / 2 - 0.03) + 0.02);
      }
      if ((style === 'headboard' || style === 'panel') && p.crest) {
        // T-4089: a first-class house's walnut bedstead of the 1860s, its headboard rising in a
        // moulded cap to a carved crest, with sunk panels; the foot board panelled to match
        const cap = h - 0.42;
        B.box(-w / 2, railH, z0, w / 2, cap, z0 + 0.05, '-y');
        B.box(-w / 2 - 0.03, cap, z0 - 0.02, w / 2 + 0.03, cap + 0.08, z0 + 0.08);
        B.box(-w * 0.34, cap + 0.08, z0, w * 0.34, cap + 0.22, z0 + 0.05);
        B.box(-w * 0.2, cap + 0.22, z0, w * 0.2, h - 0.08, z0 + 0.05);
        B.box(-w * 0.24, h - 0.08, z0 - 0.01, w * 0.24, h, z0 + 0.06);
        for (const sx of [-1, 1]) {
          B.box(sx * w * 0.34 - (sx > 0 ? 0 : 0.06), cap + 0.08, z0 - 0.005, sx * w * 0.34 + (sx > 0 ? 0.06 : 0), cap + 0.3, z0 + 0.055);
          // the two sunk panels of the headboard, framed by a raised moulding
          const a = sx < 0 ? -w / 2 + 0.1 : 0.05, b = sx < 0 ? -0.05 : w / 2 - 0.1;
          B.box(a, railH + 0.62, z0 + 0.05, b, railH + 0.66, z0 + 0.07);
          B.box(a, cap - 0.12, z0 + 0.05, b, cap - 0.08, z0 + 0.07);
          B.box(a, railH + 0.66, z0 + 0.05, a + 0.04, cap - 0.12, z0 + 0.07);
          B.box(b - 0.04, railH + 0.66, z0 + 0.05, b, cap - 0.12, z0 + 0.07);
        }
        const foot = railH + 0.62;
        B.box(-w / 2, railH, z1 - 0.05, w / 2, foot, z1, '-y');
        B.box(-w / 2 - 0.02, foot, z1 - 0.07, w / 2 + 0.02, foot + 0.06, z1 + 0.01);
      } else if (style === 'headboard' || style === 'panel') {
        B.box(-w / 2, railH, z0, w / 2, h - 0.05, z0 + 0.04, '-y');
        B.box(-w / 2 - 0.02, h - 0.1, z0 - 0.02, w / 2 + 0.02, h, z0 + 0.06);
        B.box(-w / 2, railH, z1 - 0.04, w / 2, Math.min(h, railH + 0.5), z1, '-y');
      }
      if (style === 'iron' || style === 'crib') {
        const n = style === 'crib' ? 9 : 6;
        for (const [zz, top] of [[z0 + 0.015, style === 'crib' ? h : h - 0.05], [z1 - 0.015, style === 'crib' ? h : h * 0.72]]) {
          B.bar([-w / 2, top, zz], [w / 2, top, zz], 0.025);
          for (let k = 1; k < n; k++) { const x = -w / 2 + k * w / n; B.rod([x, railH, zz], [x, top, zz], 0.008, 4); }
        }
        if (style === 'crib') for (const sx of [-1, 1]) {
          B.bar([sx * (w / 2 - 0.015), h, z0], [sx * (w / 2 - 0.015), h, z1], 0.02);
          for (let k = 1; k < 12; k++) { const z = z0 + k * d / 12; B.rod([sx * (w / 2 - 0.015), railH, z], [sx * (w / 2 - 0.015), h, z], 0.007, 4); }
        }
      }
      if (style === 'post' && p.tester) for (const sx of [-1, 1]) B.box(sx * (w / 2) - 0.02, h - 0.05, z0, sx * (w / 2) + 0.02, h, z1);
    });
    B.as('cloth', () => { for (const y of tiers) bedding(B, w - 0.16, d - 0.15, y, mat, p, 0); });
  },

  /** A stove: a box stove, a parlour stove, a cook stove, a range, a laundry stove, a furnace; legs, hearth plate and pipe. */
  stove(B, [w, h, d], p) {
    const style = p.style ?? 'box', legH = p.legs ?? 0.18, pipe = p.pipe ?? 0.9, pr = p.pipe_r ?? 0.065;
    B.as('iron', () => {
      if (style === 'fittings') {
        // only its pipe: drawn with a generated stove (models.json glb.with), whose own body comes
        // from its GLB (furniture-draw.mjs sets the pipe on the GLB's top)
      } else if (style === 'parlour' || style === 'laundry' || style === 'furnace_round') {
        const r = Math.min(w, d) / 2 * 0.85, base = style === 'furnace_round' ? 0 : legH;
        if (base) for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; B.rod([Math.sin(a) * r * 0.8, 0, Math.cos(a) * r * 0.8], [Math.sin(a) * r * 0.7, base, Math.cos(a) * r * 0.7], 0.02, 4); }
        const top = style === 'furnace_round' ? h * 0.8 : h * 0.86;
        B.lathe(0, 0, [[0, base], [r, base], [r, base + 0.06], [r * 0.9, base + 0.08], [r * (style === 'parlour' ? 0.78 : 0.9), top * 0.75], [r, top * 0.8], [r * 0.95, top], [r * 0.5, top + 0.05], [0, top + 0.06]], turned(r, 10));
        if (style === 'parlour') B.lathe(0, 0, [[r * 0.35, top + 0.05], [r * 0.45, h - 0.07], [r * 0.2, h], [0, h]], 8);
        if (style === 'furnace_round') for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; B.rod([Math.sin(a) * r * 0.5, top, Math.cos(a) * r * 0.5], [Math.sin(a) * r * 1.4, h, Math.cos(a) * r * 1.4], 0.09, 6); }
        B.box(-0.1, base + 0.12, r * 0.85, 0.1, base + 0.3, r + 0.02, '-y');   // the fire door
      } else {
        // a box: the box stove (a fire box on legs), a cook stove with its oven and pipe, a range set on the floor
        const yb = style === 'range' || style === 'furnace' ? 0 : legH;
        if (yb) legs4(B, w * 0.9, d * 0.9, yb, 0.03, 0.04, false);
        const bodyTop = style === 'cook' ? h * 0.92 : h - 0.03;
        B.box(-w / 2, yb, -d / 2, w / 2, bodyTop, d / 2, yb ? '' : '-y');
        B.box(-w / 2 - 0.02, bodyTop, -d / 2 - 0.02, w / 2 + 0.02, bodyTop + 0.03, d / 2 + 0.02);
        if (style === 'cook' || style === 'range') {
          for (const x of [-w * 0.25, w * 0.15]) B.cyl(x, d * 0.1, bodyTop + 0.03, bodyTop + 0.035, 0.1, 0.1, 8);
          B.box(-w / 2 + 0.06, yb + 0.06, d / 2, w * 0.05, bodyTop - 0.08, d / 2 + 0.015, '-y');   // the oven door
          B.box(w * 0.12, yb + 0.12, d / 2, w / 2 - 0.06, bodyTop - 0.08, d / 2 + 0.015, '-y');
          if (style === 'range') B.box(-w / 2, bodyTop + 0.03, -d / 2, w / 2, h + 0.35, -d / 2 + 0.12, '-y');   // the shelf and back
          if (style === 'cook') B.box(-w / 2 - 0.12, yb + 0.1, -d * 0.3, -w / 2, bodyTop - 0.05, d * 0.3, '-y');   // the reservoir
        } else {
          B.box(-w * 0.2, yb + 0.12, d / 2, w * 0.2, bodyTop - 0.12, d / 2 + 0.015, '-y');
          if (style === 'furnace') for (let k = 0; k < 3; k++) B.rod([-w * 0.3 + k * w * 0.3, h, -d * 0.2], [-w * 0.3 + k * w * 0.3, h + 0.25, -d * 0.45], 0.1, 6);
        }
      }
      if (pipe > 0) {
        const z = -d / 2 + pr + 0.05, top = h + pipe;
        B.cyl(0, z, h - 0.02, top, pr, pr, 8);
        // T-4529: "its pipe to the wall" (period-kit.json): from its top the pipe turns back to
        // the chimney, a collar round it at the plaster, where it stopped short in the air.
        // `elbow` is how far the wall stands behind the stove's middle (half its depth and offset_m)
        if (p.elbow > 0) {
          B.rod([0, top - pr, z], [0, top - pr, -p.elbow], pr, 8);
          B.rod([0, top - pr, 0.025 - p.elbow], [0, top - pr, -p.elbow], pr * 1.7, 10);
        }
      }
    });
    if (p.hearth_plate) B.as('plate', () => B.box(-w / 2 - 0.15, 0, -d / 2 - 0.05, w / 2 + 0.15, 0.012, d / 2 + 0.35, '-y'));
  },

  /** A chimney piece: an open hearth with its crane, a fireplace and mantel, a tiled mantel and overmantel, a forge, a set copper. */
  fireplace(B, [w, h, d], p) {
    const style = p.style ?? 'mantel';
    if (style === 'hearth') {
      B.as('masonry', () => { B.box(-w / 2, 0, -d / 2, w / 2, 0.06, d / 2, '-y'); B.box(-w / 2, 0.06, -d / 2, w / 2, h, -d / 2 + 0.12, '-y'); });
      B.as('iron', () => {
        B.rod([-w / 2 + 0.2, 0.06, -d / 2 + 0.15], [-w / 2 + 0.2, h + 0.6, -d / 2 + 0.15], 0.015, 4);
        B.bar([-w / 2 + 0.2, h + 0.5, -d / 2 + 0.15], [w * 0.15, h + 0.5, -d / 2 + 0.15], 0.025);
        B.lathe(0, 0.05, [[0.12, 0.25], [0.16, 0.38], [0.12, 0.5], [0, 0.5]], 8);   // a pot on the crane's hook
        for (const sx of [-1, 1]) B.box(sx * 0.25 - 0.02, 0.06, -0.1, sx * 0.25 + 0.02, 0.3, 0.15, '-y');   // the andirons
      });
      return;
    }
    if (style === 'forge') {
      B.as('masonry', () => { B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, '-y'); });
      B.as('iron', () => {
        B.box(-w * 0.3, h, -d * 0.2, w * 0.3, h + 0.05, d * 0.3, '-y');
        B.lathe(0, -d / 2 + 0.3, [[w * 0.45, h + 0.7], [0.18, h + 1.3], [0.18, h + 1.6]], 6);   // the hood
        B.lathe(-w / 2 - 0.3, 0, [[0.03, 0.35], [0.03, 0.75]], 4);
        B.box(-w / 2 - 0.55, 0.75, -0.2, -w / 2 - 0.05, 0.85, 0.2);   // the bellows' board
      });
      return;
    }
    if (style === 'copper') {
      B.as('masonry', () => B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, '-y'));
      B.as('metal', () => B.lathe(0, 0, [[Math.min(w, d) * 0.38, h + 0.005], [Math.min(w, d) * 0.36, h - 0.3], [0, h - 0.3]], turned(Math.min(w, d) * 0.38, 10)));
      B.as('iron', () => B.box(-0.12, 0.12, d / 2, 0.12, 0.32, d / 2 + 0.015, '-y'));
      return;
    }
    const breastD = d * 0.55, op = [w * 0.55, h * 0.6];
    B.as('masonry', () => {
      B.box(-w / 2, 0, -d / 2, -op[0] / 2, h, -d / 2 + breastD, '-y');
      B.box(op[0] / 2, 0, -d / 2, w / 2, h, -d / 2 + breastD, '-y');
      B.box(-op[0] / 2, op[1], -d / 2, op[0] / 2, h, -d / 2 + breastD, '-y');
      B.box(-op[0] / 2, 0, -d / 2, op[0] / 2, op[1], -d / 2 + 0.06, '-y');   // the fire back
      B.box(-w / 2 - 0.1, 0, -d / 2 + breastD, w / 2 + 0.1, 0.03, d / 2, '-y');   // the hearth stone
    });
    if (style === 'mantel' || style === 'tile') {
      B.as('trim', () => {
        for (const sx of [-1, 1]) B.box(sx * op[0] / 2 - (sx > 0 ? 0 : 0.12), 0, -d / 2 + breastD, sx * op[0] / 2 + (sx > 0 ? 0.12 : 0), op[1] + 0.2, -d / 2 + breastD + 0.04, '-y');
        B.box(-w / 2 + 0.05, op[1], -d / 2 + breastD, w / 2 - 0.05, op[1] + 0.2, -d / 2 + breastD + 0.04, '-y');
        B.box(-w / 2, op[1] + 0.2, -d / 2 + breastD - 0.02, w / 2, op[1] + 0.24, -d / 2 + breastD + 0.12);   // the shelf
        if (style === 'tile' && p.overmantel) {
          B.box(-w / 2 + 0.08, op[1] + 0.24, -d / 2 + breastD, w / 2 - 0.08, h - 0.02, -d / 2 + breastD + 0.03, '-y');
          B.box(-w / 2 + 0.05, h - 0.06, -d / 2 + breastD - 0.01, w / 2 - 0.05, h, -d / 2 + breastD + 0.1);
        }
      });
      if (style === 'tile') B.as('tile', () => B.box(-op[0] / 2 - 0.12, 0, -d / 2 + breastD + 0.002, op[0] / 2 + 0.12, op[1] + 0.12, -d / 2 + breastD + 0.02, '-y'));
    }
    if (p.grate) B.as('iron', () => B.box(-op[0] * 0.3, 0.1, -d / 2 + 0.1, op[0] * 0.3, 0.3, -d / 2 + breastD - 0.05));
  },

  /** A turned vessel: a barrel, keg, tub, pail, jar, pitcher, kettle, spittoon, scuttle, pot, basin, candlestick, bottles, cup, basket, umbrella stand, globe. */
  vessel(B, [w, h, d], p) {
    const r = Math.min(w, d) / 2, prof = PROFILES[p.profile ?? 'jar'], n = p.n ?? 1;
    const at = n === 1 ? [[0, 0]] : Array.from({ length: n }, (_, k) => [-w / 2 + (k + 0.5) * w / n, 0]);
    const rr = n === 1 ? r : Math.min(w / n, d) / 2 * 0.84;   // T-4529: a row stands apart; touching, four cups drew as one lump
    // the body and its hoops in the same count, so a hoop lies on its staves; 12 at most: a store's
    // stock room holds fourteen barrels, and Crosby's block is within 1,500 triangles of the
    // 150,000 a view indoors may draw (test_interiors_landmark.mjs)
    const seg = Math.max(p.seg ?? 8, Math.min(12, turned(rr, p.seg ?? 8)));
    for (const [cx, cz] of at) {
      if (prof === PROFILES.compote) tableVessel(B, cx, cz, rr, h, prof);
      else B.as('body', () => B.lathe(cx, cz, prof.map(([a, b]) => [a * rr, b * h]), seg));
      if (p.hoops) B.as('band', () => { for (const y of p.hoops) { const rh = rr * radiusAt(prof, y) + 0.006; B.lathe(cx, cz, [[rh, y * h - 0.018], [rh, y * h + 0.018]], seg); } });
      if (p.bail) B.as('band', () => B.bar([cx - rr, h, cz], [cx + rr, h, cz], 0.008));
      if (p.lip) B.as('band', () => B.box(cx + rr * 0.6, h * 0.75, cz - 0.02, cx + rr * 1.15, h * 0.9, cz + 0.02));
      if (p.foliage) B.as('leaves', () => B.lathe(cx, cz, [[0, h * 0.5], [rr * 1.6, h * 0.7], [rr * 1.4, h * 1.25], [0, h * 1.6]], 7));
    }
    // A4: drinking glasses set before and behind the dishes (a hotel table's goblets), the kit's
    // `glasses` of them at GOBLET's size, in the role `glass`
    if (p.glasses) {
      for (let k = 0; k < p.glasses; k++) {
        const gz = (k % 2 ? -1 : 1) * (d / 2 - GOBLET.r - 0.003), gx = (Math.floor(k / 2) - (Math.ceil(p.glasses / 2) - 1) / 2) * (GOBLET.r * 4);
        tableVessel(B, gx, gz, GOBLET.r, GOBLET.h, PROFILES.goblet);
      }
    }
  },

  /** A crate (slatted) or a packing case (boarded, battened at the ends). */
  crate(B, [w, h, d], p) {
    B.as('body', () => {
      if (p.slats === false) {
        B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, '-y');
        for (const sx of [-1, 1]) B.box(sx * (w / 2 - 0.08) - 0.035, 0, -d / 2 - 0.006, sx * (w / 2 - 0.08) + 0.035, h + 0.006, d / 2 + 0.006, '-y');
        return;
      }
      B.box(-w / 2, 0, -d / 2, w / 2, 0.02, d / 2, '-y');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(sx * (w / 2) - (sx > 0 ? 0.05 : 0), 0, sz * (d / 2) - (sz > 0 ? 0.05 : 0), sx * (w / 2) + (sx < 0 ? 0.05 : 0), h, sz * (d / 2) + (sz < 0 ? 0.05 : 0), '-y');
      for (const y of [0.15, 0.5, 0.85]) {
        for (const sz of [-1, 1]) B.box(-w / 2, y * h - 0.035, sz * d / 2 - 0.012, w / 2, y * h + 0.035, sz * d / 2 + 0.012);
        for (const sx of [-1, 1]) B.box(sx * w / 2 - 0.012, y * h - 0.035, -d / 2, sx * w / 2 + 0.012, y * h + 0.035, d / 2);
      }
    });
  },

  /** A chest or trunk: a box with a lid (flat, or domed for a trunk), straps and a lock plate. */
  chest(B, [w, h, d], p) {
    const lid = p.dome ? h * 0.25 : 0.03, body = h - lid;
    B.as('body', () => {
      if (p.feet) legs4(B, w, d, p.feet, 0.02, 0.06, false);
      B.box(-w / 2, p.feet ?? 0, -d / 2, w / 2, body, d / 2, p.feet ? '' : '-y');
      // a trunk's domed lid: half a cylinder along its width, flattened to the lid's rise
      if (p.dome) B.at([0, body, 0], () => B.lathe(0, 0, [[d / 2, -w / 2], [d / 2, w / 2]], 10), 0, 0, Math.PI / 2, [lid / (d / 2), 1, 1]);
      else B.box(-w / 2 - 0.01, body, -d / 2 - 0.01, w / 2 + 0.01, h, d / 2 + 0.01);
    });
    if (p.straps) B.as('band', () => { for (const x of [-w * 0.3, w * 0.3]) B.box(x - 0.025, 0.01, -d / 2 - 0.005, x + 0.025, body + 0.005, d / 2 + 0.005, '-y'); B.box(-0.04, body - 0.1, d / 2, 0.04, body, d / 2 + 0.01, '-y'); });
  },

  /** Soft goods: a bale corded twice, a sack. */
  bale(B, [w, h, d], p) {
    B.as('cloth', () => {
      if (p.sack) { B.lathe(0, 0, [[0, 0], [Math.min(w, d) * 0.45, 0.02], [Math.min(w, d) * 0.5, h * 0.4], [Math.min(w, d) * 0.4, h * 0.85], [0.05, h], [0, h]], 8); return; }
      B.box(-w / 2 + 0.02, 0, -d / 2 + 0.02, w / 2 - 0.02, h, d / 2 - 0.02, '-y');
      B.box(-w / 2, 0.03, -d / 2, w / 2, h - 0.03, d / 2, '-y');
    });
    if (!p.sack) B.as('band', () => { for (const x of [-w * 0.25, w * 0.25]) B.box(x - 0.012, 0, -d / 2 - 0.005, x + 0.012, h + 0.005, d / 2 + 0.005, '-y'); });
  },

  /** A pile: corded wood, boards, skids, a mound of hay or straw, stored goods (a case, a keg and sacks). */
  pile(B, [w, h, d], p) {
    const style = p.style ?? 'logs';
    if (style === 'mound') { B.as('body', () => B.at([0, 0, 0], () => B.lathe(0, 0, [[0, 0], [1, 0], [0.85, 0.5], [0.45, 0.9], [0, 1]].map(([a, b]) => [a * 0.5, b * h]), 8), 0, 0, 0, [w, 1, d])); return; }
    if (style === 'logs') {
      B.as('body', () => {
        const rows = Math.max(1, Math.round(h / 0.15)), per = Math.max(1, Math.round(d / 0.15)), r = Math.min(h / rows, d / per) / 2;
        for (let i = 0; i < rows; i++) for (let j = 0; j < per; j++) B.at([0, r + i * 2 * r, -d / 2 + r + j * 2 * r], () => B.lathe(0, 0, [[r * 0.95, -w / 2], [r * 0.95, w / 2]], 6), 0, 0, Math.PI / 2);
      });
      return;
    }
    if (style === 'boards' || style === 'skids') {
      B.as('body', () => {
        const n = style === 'skids' ? 2 : Math.max(2, Math.round(h / 0.05));
        for (let k = 0; k < n; k++) {
          if (style === 'skids') { const z = -d / 2 + 0.06 + k * (d - 0.12); B.box(-w / 2, 0, z - 0.06, w / 2, h, z + 0.06, '-y'); }
          else { const y = k * h / n; B.box(-w / 2 + (k % 2) * 0.05, y, -d / 2, w / 2 - ((k + 1) % 2) * 0.05, y + h / n - 0.004, d / 2, k ? '' : '-y'); if (k % 3 === 2) B.box(-w / 2 + 0.2, y + h / n - 0.004, -d / 2, -w / 2 + 0.25, y + h / n + 0.0, d / 2); }
        }
      });
      return;
    }
    // stored goods: a case, a keg and a sack side by side
    B.as('body', () => { B.box(-w / 2, 0, -d / 2, -w / 2 + w * 0.45, h, d / 2, '-y'); B.box(-w / 2 + w * 0.06, h, -d / 2 + 0.05, -w / 2 + w * 0.38, h + 0.002, d / 2 - 0.05, '-y'); });
    B.as('keg', () => B.lathe(w * 0.12, -d * 0.1, PROFILES.barrel.map(([a, b]) => [a * Math.min(w * 0.18, d / 2), b * h * 0.8]), 8));
    B.as('cloth', () => B.lathe(w * 0.36, d * 0.05, [[0, 0], [Math.min(w * 0.13, d / 2), 0.02], [Math.min(w * 0.14, d / 2), h * 0.35], [0.04, h * 0.7], [0, h * 0.7]], 7));
  },

  /** Stable fittings: a stall's partition and post, a manger, a trough, a feed or oat bin, a saddle rack, a hay rack. */
  stable(B, [w, h, d], p) {
    const style = p.style ?? 'stall';
    B.as('body', () => {
      if (style === 'stall') {
        // the partition between two stalls, front to back, and the stall's manger at the wall
        B.box(-w / 2, 0, -d / 2, -w / 2 + 0.05, h, d / 2, '-y');
        B.box(-w / 2 - 0.04, 0, d / 2 - 0.12, -w / 2 + 0.09, h + 0.4, d / 2, '-y');
        B.box(-w / 2 + 0.05, 0.75, -d / 2, w / 2, 1.05, -d / 2 + 0.45);
        return;
      }
      if (style === 'manger' || style === 'trough') {
        const t = 0.04;
        if (style === 'manger') legs4(B, w, d, h * 0.5, 0.0, 0.06, false);
        const y0 = style === 'manger' ? h * 0.5 : 0;
        B.box(-w / 2, y0, -d / 2, w / 2, y0 + t, d / 2, y0 ? '' : '-y');
        for (const sz of [-1, 1]) B.box(-w / 2, y0, sz * (d / 2) - (sz > 0 ? t : 0), w / 2, h, sz * (d / 2) + (sz < 0 ? t : 0), '-y');
        for (const sx of [-1, 1]) B.box(sx * (w / 2) - (sx > 0 ? t : 0), y0, -d / 2, sx * (w / 2) + (sx < 0 ? t : 0), h, d / 2, '-y');
        return;
      }
      if (style === 'saddle_rack') {
        legs4(B, w, d, h * 0.7, 0, 0.05, false);
        B.at([0, h * 0.7, 0], () => { B.box(-w / 2, 0, -d / 2, 0, 0.03, d / 2); }, 0, 0, -0.5);
        B.at([0, h * 0.7, 0], () => { B.box(0, 0, -d / 2, w / 2, 0.03, d / 2); }, 0, 0, 0.5);
        return;
      }
      // a bin with a sloped lid
      B.box(-w / 2, 0, -d / 2, w / 2, h * 0.92, d / 2, '-y');
      B.at([0, h * 0.92, d / 2 + 0.01], () => B.box(-w / 2 - 0.01, 0, -d - 0.02, w / 2 + 0.01, 0.025, 0), 0, 0.12);
    });
  },

  /** On wheels: a carriage, a field piece, its limber, a hand truck. */
  wheeled(B, [w, h, d], p) {
    const style = p.style ?? 'carriage';
    // a wheel: its rim, its hub and six spokes, turned so that its axle runs across the piece
    const wheel = (x, z, r, t = 0.05) => B.at([x, r, z], () => {
      B.lathe(0, 0, [[r, -t / 2], [r, t / 2], [r * 0.85, t / 2], [r * 0.85, -t / 2], [r, -t / 2]], Math.min(16, turned(r, 12)));   // four wheels: 16 keeps a carriage under the phone's 1,000 a model
      B.lathe(0, 0, [[0.06, -0.08], [0.06, 0.08], [0, 0.08]], 6);
      for (let k = 0; k < 6; k++) B.bar([0, 0, 0], [Math.sin(k * Math.PI / 3) * r * 0.85, 0, Math.cos(k * Math.PI / 3) * r * 0.85], 0.02);
    }, 0, 0, Math.PI / 2);
    if (style === 'truck') {
      B.as('frame', () => { for (const sx of [-1, 1]) B.bar([sx * w * 0.35, 0.1, -d / 2 + 0.05], [sx * w * 0.35, h, -d / 2 + 0.15], 0.035); B.box(-w * 0.4, 0.02, -d / 2 + 0.02, w * 0.4, 0.04, d / 2, '-y'); B.bar([-w * 0.35, h - 0.05, -d / 2 + 0.15], [w * 0.35, h - 0.05, -d / 2 + 0.15], 0.03); });
      B.as('iron', () => { for (const sx of [-1, 1]) B.at([sx * w / 2, 0.1, -d / 2 + 0.1], () => B.lathe(0, 0, [[0.1, -0.02], [0.1, 0.02], [0, 0.02]], 8), 0, 0, Math.PI / 2); });
      return;
    }
    const R = style === 'carriage' ? Math.min(0.5, h * 0.3) : style === 'gun' ? 0.6 : 0.55;
    B.as('iron', () => {
      const zs = style === 'carriage' ? [-d / 2 + R + 0.05, d / 2 - R * 0.8] : style === 'gun' ? [-d / 2 + R + 0.2] : [d * 0.1];
      for (const z of zs) for (const sx of [-1, 1]) wheel(sx * (w / 2 - 0.03), z, z === zs[0] && style === 'carriage' ? R * 1.25 : R);
    });
    B.as('body', () => {
      if (style === 'carriage') {
        B.box(-w * 0.38, R * 1.2, -d * 0.3, w * 0.38, h * 0.62, d * 0.25);
        B.box(-w * 0.4, h * 0.62, -d * 0.3, w * 0.4, h * 0.66, d * 0.05);
        B.box(-w * 0.4, h * 0.62, -d * 0.3, w * 0.4, h, -d * 0.26, '-y');   // the hood's back
        B.box(-w * 0.4, h - 0.04, -d * 0.3, w * 0.4, h, -d * 0.05);
        for (const sx of [-1, 1]) B.bar([sx * w * 0.2, R * 1.2, d * 0.25], [sx * w * 0.2, 0.6, d / 2], 0.04);   // the shafts' stubs
      } else if (style === 'gun') {
        for (const sx of [-1, 1]) B.bar([sx * 0.12, R, -d / 2 + R + 0.2], [sx * 0.1, 0.05, d / 2], 0.09);
      } else {
        B.box(-w * 0.35, R + 0.1, -d * 0.35, w * 0.35, h, d * 0.3);
        B.bar([0, R, -d * 0.35], [0, 0.5, -d / 2], 0.06);
      }
    });
    if (style === 'gun') B.as('metal', () => B.at([0, R + 0.25, -d / 2 + R + 0.2], () => B.lathe(0, 0, [[0.14, -0.5], [0.13, -0.3], [0.1, 1.4], [0.11, 1.45], [0, 1.45]], 10), 0, Math.PI / 2));
  },

  /** Machines and fittings of the trades: a letter (copying) press, a mangle, a platform scale, a counter scale, a safe. */
  machine(B, [w, h, d], p) {
    const style = p.style ?? 'press';
    if (style === 'safe') {
      B.as('iron', () => { B.box(-w / 2, 0.06, -d / 2, w / 2, h, d / 2); B.box(-w / 2 + 0.06, 0.12, d / 2, w / 2 - 0.06, h - 0.06, d / 2 + 0.02, '-y'); legs4(B, w, d, 0.06, 0.03, 0.08, false); });
      B.as('metal', () => B.cyl(0, d / 2 + 0.02, h * 0.55, h * 0.55 + 0.001, 0.05, 0.05, 8));
      return;
    }
    if (style === 'press') {
      B.as('iron', () => {
        B.box(-w * 0.4, 0, -d * 0.4, w * 0.4, 0.08, d * 0.4, '-y');
        for (const sx of [-1, 1]) B.box(sx * w * 0.35 - 0.03, 0.08, -0.03, sx * w * 0.35 + 0.03, h * 0.75, 0.03, '-y');
        B.box(-w * 0.4, h * 0.7, -0.04, w * 0.4, h * 0.78, 0.04);
        B.rod([0, h * 0.25, 0], [0, h, 0], 0.02, 5);
        B.box(-w * 0.32, h * 0.22, -d * 0.32, w * 0.32, h * 0.27, d * 0.32);
        B.bar([-w * 0.45, h, 0], [w * 0.45, h, 0], 0.025);
      });
      return;
    }
    if (style === 'mangle') {
      B.as('iron', () => { for (const sx of [-1, 1]) { B.box(sx * (w / 2 - 0.04) - 0.03, 0, -d / 2, sx * (w / 2 - 0.04) + 0.03, h * 0.85, -d / 2 + 0.06, '-y'); B.box(sx * (w / 2 - 0.04) - 0.03, 0, d / 2 - 0.06, sx * (w / 2 - 0.04) + 0.03, h * 0.85, d / 2, '-y'); } B.lathe(w / 2 + 0.05, 0, [[0.25, h * 0.5], [0.25, h * 0.53]], 10); });
      B.as('body', () => { for (const y of [h * 0.6, h * 0.75]) B.at([0, y, 0], () => B.lathe(0, 0, [[0.07, -w / 2 + 0.06], [0.07, w / 2 - 0.06]], 8), 0, 0, Math.PI / 2); B.box(-w / 2 + 0.06, h * 0.45, -d / 2, w / 2 - 0.06, h * 0.48, d / 2); });
      return;
    }
    if (style === 'platform_scale') {
      B.as('iron', () => { B.box(-w / 2, 0, -d / 2 + 0.25, w / 2, 0.14, d / 2, '-y'); B.box(-0.05, 0, -d / 2, 0.05, h, -d / 2 + 0.25, '-y'); B.bar([-0.05, h - 0.05, -d / 2 + 0.12], [w * 0.4, h - 0.05, -d / 2 + 0.12], 0.025); });
      B.as('body', () => B.box(-w / 2 + 0.04, 0.14, -d / 2 + 0.29, w / 2 - 0.04, 0.16, d / 2 - 0.04));
      return;
    }
    // a counter scale: a beam on a pillar over two pans, on a board
    B.as('body', () => B.box(-w / 2, 0, -d / 2, w / 2, 0.05, d / 2, '-y'));
    B.as('metal', () => {
      B.cyl(0, 0, 0.05, h * 0.8, 0.02, 0.015, 6);
      B.bar([-w * 0.42, h * 0.8, 0], [w * 0.42, h * 0.8, 0], 0.015);
      for (const sx of [-1, 1]) { B.lathe(sx * w * 0.38, 0, [[0, h * 0.4], [w * 0.15, h * 0.42], [w * 0.16, h * 0.46]], 8); B.rod([sx * w * 0.38, h * 0.46, 0], [sx * w * 0.4, h * 0.8, 0], 0.004, 3); }
    });
  },

  /**
   * T-4079: the plant of a works, a smithy and a warehouse: an anvil on its block, a boiler set
   * in brick, a horizontal mill engine, an engine lathe belted up to the shafting, line shafting
   * on wall hangers (hung: its foot at the hangers' foot, the wall behind it at -z), a hand crab.
   */
  plant(B, [w, h, d], p) {
    const style = p.style ?? 'anvil';
    const across = (fn) => (t) => B.at(t, fn, 0, 0, Math.PI / 2);   // a turned part whose axis runs along x
    if (style === 'anvil') {
      const bh = h * 0.55, r = Math.min(w, d) * 0.45;
      B.as('block', () => B.cyl(0, 0, 0, bh, r, r * 0.92, turned(r, 8)));
      B.as('iron', () => {
        B.box(-w * 0.16, bh, -d * 0.28, w * 0.16, h * 0.8, d * 0.28);       // the waist
        B.box(-w * 0.3, h * 0.8, -d * 0.4, w * 0.3, h, d * 0.4);             // the face
        B.at([w * 0.3, h * 0.88, 0], () => B.lathe(0, 0, [[Math.min(d * 0.3, h * 0.12), 0], [0, w * 0.2]], 6), 0, 0, -Math.PI / 2);   // the horn
      });
      return;
    }
    if (style === 'boiler') {
      const sh = h * 0.78;
      B.as('masonry', () => B.box(-w / 2, 0, -d / 2, w / 2, sh, d / 2, '-y'));   // the setting
      B.as('iron', () => {
        B.box(-w * 0.42, sh * 0.12, d / 2, w * 0.42, sh * 0.95, d / 2 + 0.03, '-y');   // the front
        for (const sx of [-1, 1]) B.box(sx * w * 0.2 - 0.18, sh * 0.2, d / 2 + 0.03, sx * w * 0.2 + 0.18, sh * 0.45, d / 2 + 0.05, '-y');   // the fire doors
        const cr = Math.min(d * 0.34, h - sh - 0.02);
        across(() => B.cyl(0, 0, -w * 0.45, w * 0.45, cr, cr, turned(cr, 10), true))([0, sh, 0]);   // the shell's crown over the setting, its two heads closed
        B.cyl(0, -d / 2 + 0.25, sh, h, 0.16, 0.16, turned(0.16, 8));   // the stack's foot
      });
      return;
    }
    // a works' long boiler, drawn at its own size (3.2 m across, 6.4 m from the fire doors back): the
    // brick setting under its coping, held by iron buckstays and their tie rods, the iron front with
    // two pairs of doors, the shell lying front to back with both heads closed and a steam dome on it,
    // and a round uptake at the back up to the roof (`h`). `brick` lays the masonry that many times
    // its scan's length, courses kept.
    if (style === 'long_boiler') {
      const sh = p.setting_h ?? 1.95, hw = w / 2, hd = d / 2, front = hd - 0.12, long = p.brick ?? 1;
      const laid = (fn) => {   // the masonry `fn` draws, its bricks laid `long` times their length
        const part = B.part('masonry'), from = part.uv.length;
        B.as('masonry', fn);
        for (let i = from; i < part.uv.length; i += 2) part.uv[i] /= long;
      };
      laid(() => {
        B.box(-hw + 0.08, 0, -hd + 0.08, hw - 0.08, sh, front, '-y+y');              // the setting
        B.box(-hw + 0.03, sh, -hd + 0.03, hw - 0.03, sh + 0.16, front + 0.03);       // its coping
      });
      const cr = hw * 0.52, cy = sh + 0.02;
      B.as('iron', () => {
        B.box(-hw * 0.86, 0.02, front, hw * 0.86, sh - 0.08, front + 0.05, '-y-z');   // the front
        for (const y of [0.64, 1.4]) B.box(-hw * 0.86, y, front + 0.05, hw * 0.86, y + 0.06, front + 0.075, '-z');   // its two mouldings
        for (const x of [-hw * 0.86, -0.06, hw * 0.86 - 0.12]) B.box(x, 0.02, front + 0.05, x + 0.12, sh - 0.08, front + 0.07, '-y-z');   // and three pilasters
        for (const sx of [-1, 1]) {
          const x = sx * hw * 0.42;
          B.box(x - 0.3, 0.8, front + 0.05, x + 0.3, 1.25, front + 0.085, '-z');       // the fire doors
          B.box(x - 0.3, 0.2, front + 0.05, x + 0.3, 0.55, front + 0.08, '-z');        // and the ash doors under them
          B.box(x - 0.34, 1.02, front + 0.085, x + 0.2, 1.07, front + 0.1, '-z');      // a strap and its latch
          for (let k = 0; k < 4; k++) {                                                  // the buckstays down each side
            const z = -hd + 0.6 + k * (d - 1.4) / 3;
            B.box(sx < 0 ? -hw : hw - 0.08, 0, z - 0.05, sx < 0 ? -hw + 0.08 : hw, sh + 0.42, z + 0.05, sx < 0 ? '-y+x' : '-y-x');
          }
        }
        for (let k = 0; k < 4; k++) { const z = -hd + 0.6 + k * (d - 1.4) / 3; B.rod([-hw + 0.04, sh + 0.34, z], [-hw * 0.4, sh + 0.34, z], 0.018, 5); B.rod([hw * 0.4, sh + 0.34, z], [hw - 0.04, sh + 0.34, z], 0.018, 5); }
        B.at([0, cy, 0], () => B.lathe(0, 0, [[0, -hd + 0.5], [cr, -hd + 0.5], [cr, front - 0.3], [cr * 0.94, front - 0.2], [cr * 0.7, front - 0.11], [0, front - 0.05]], 28), 0, Math.PI / 2);   // the shell, both heads closed
        B.lathe(0, 0.9, [[0.36, cy + cr * 0.82], [0.36, cy + cr + 0.34], [0.27, cy + cr + 0.47], [0, cy + cr + 0.53]], 18);   // the steam dome
        B.lathe(0, -hd + 1.05, [[0.46, cy + cr * 0.75], [0.46, cy + cr + 0.14], [0.3, cy + cr + 0.34], [0.3, h]], 20);        // the uptake
        for (const y of [0.38, 0.7]) B.lathe(0, -hd + 1.05, [[0.3, h * y], [0.335, h * y], [0.335, h * y + 0.07], [0.3, h * y + 0.07]], 20);   // and its bands
      });
      return;
    }
    if (style === 'engine') {
      const bed = 0.35, r = Math.min((h - 0.04) / 2, w * 0.28), y = bed + 0.22;
      B.as('iron', () => {
        B.box(-w / 2, 0, -d * 0.2, w / 2 - r * 0.6, bed, d * 0.2, '-y');   // the bed
        across(() => B.cyl(0, 0, -0.3, 0.3, 0.22, 0.22, turned(0.22, 10), true))([-w / 2 + 0.35, y, 0]);   // the cylinder and its covers
        B.bar([-w / 2 + 0.65, y, 0], [w / 2 - r - 0.1, y, 0], 0.06);   // the rod and its guides
        // the flywheel, its axle out from the wall, and the shaft through it
        B.at([w / 2 - r, r + 0.02, 0], () => {
          B.lathe(0, 0, [[r, -0.06], [r, 0.06], [r * 0.85, 0.06], [r * 0.85, -0.06], [r, -0.06]], turned(r, 14));
          for (let k = 0; k < 6; k++) B.bar([0, 0, 0], [Math.sin(k * Math.PI / 3) * r * 0.85, 0, Math.cos(k * Math.PI / 3) * r * 0.85], 0.04);
        }, 0, Math.PI / 2);
        B.rod([w / 2 - r, r + 0.02, -d / 2], [w / 2 - r, r + 0.02, d / 2], 0.05, 6);
      });
      return;
    }
    if (style === 'lathe') {
      const bed = 0.9;   // the bed's top, in metres from the floor
      B.as('iron', () => {
        for (const sx of [-1, 1]) B.box(sx * w * 0.38 - 0.06, 0, -d * 0.3, sx * w * 0.38 + 0.06, bed - 0.1, d * 0.3, '-y');   // the legs
        B.box(-w / 2, bed - 0.1, -d * 0.18, w / 2, bed, d * 0.18);              // the bed
        B.box(-w / 2 + 0.05, bed, -d * 0.2, -w / 2 + 0.4, bed + 0.3, d * 0.2);   // the headstock
        B.box(w / 2 - 0.35, bed, -d * 0.15, w / 2 - 0.1, bed + 0.25, d * 0.15);  // the tailstock
        B.box(-0.12, bed, -d * 0.22, 0.12, bed + 0.12, d * 0.22);                // the carriage
        across(() => B.lathe(0, 0, [[0.16, -0.12], [0.16, -0.04], [0.12, -0.04], [0.12, 0.04], [0.08, 0.04], [0.08, 0.12], [0, 0.12]], turned(0.16, 10)))([-w / 2 + 0.22, bed + 0.42, 0]);   // the cone pulley
      });
      B.as('belt', () => B.box(-w / 2 + 0.2, bed + 0.5, -0.05, -w / 2 + 0.212, h, 0.05));   // the belt up to the shafting
      return;
    }
    if (style === 'shafting') {
      const y = h * 0.5, z = d / 2 - 0.2, n = Math.max(2, Math.round(w / 1.5));
      B.as('iron', () => {
        B.rod([-w / 2, y, z], [w / 2, y, z], 0.03, 6);   // the shaft
        for (let k = 0; k <= n; k++) {
          const x = -w / 2 + 0.1 + k * (w - 0.2) / n;
          B.box(x - 0.03, 0, -d / 2, x + 0.03, h, -d / 2 + 0.05);   // a hanger's plate on the wall
          B.bar([x, y, -d / 2 + 0.05], [x, y, z], 0.05);              // and its arm out to the bearing
        }
        for (let k = 0; k < n; k++) across(() => B.cyl(0, 0, -0.06, 0.06, 0.18, 0.18, turned(0.18, 10), true))([-w / 2 + (k + 0.5) * w / n, y, z]);   // the pulleys
      });
      return;
    }
    // a hand crab: two timber cheeks, the drum's axle across them, the great wheel and the crank
    const ya = h * 0.62;
    B.as('frame', () => {
      for (const sx of [-1, 1]) {
        B.box(sx * w * 0.4 - 0.04, 0, -d * 0.45, sx * w * 0.4 + 0.04, 0.08, d * 0.45);
        for (const sz of [-1, 1]) B.bar([sx * w * 0.4, 0.08, sz * d * 0.4], [sx * w * 0.4, ya, 0], 0.07);
      }
    });
    B.as('iron', () => {
      across(() => B.lathe(0, 0, [[0.03, -w * 0.45], [0.03, w * 0.45]], 6))([0, ya, 0]);
      across(() => B.cyl(0, 0, -0.03, 0.03, h * 0.3, h * 0.3, turned(h * 0.3, 12), true))([w * 0.3, ya, 0]);
      B.bar([w * 0.47, ya, 0], [w * 0.47, ya + 0.3, 0.05], 0.03);
    });
    B.as('rope', () => across(() => B.cyl(0, 0, -w * 0.25, w * 0.25, 0.12, 0.12, 8, true))([-w * 0.05, ya, 0]));
  },

  /** Hung on a wall: a rail, pegs, a peg shelf, tools, a hay rack, a board or sign, a loophole, a chute, a tackle, a fork, a line. */
  hung(B, [w, h, d], p) {
    const style = p.style ?? 'pegs';
    B.as('body', () => {
      // a hand rail at its mounting height, on brackets from the wall
      if (style === 'rail') { B.at([0, 0.03, d / 2 - 0.03], () => B.lathe(0, 0, [[0.028, -w / 2], [0.028, w / 2]], 6), 0, 0, Math.PI / 2); for (const x of [-w * 0.4, w * 0.4]) B.box(x - 0.012, -0.05, -d / 2, x + 0.012, 0.01, d / 2 - 0.03); return; }
      if (style === 'board' || style === 'chute') {
        B.box(-w / 2, 0, -d / 2, w / 2, Math.max(h, 0.3), d / 2);
        if (style === 'board') B.as('paint', () => B.box(-w / 2 + 0.04, 0.05, d / 2, w / 2 - 0.04, Math.max(h, 0.3) - 0.05, d / 2 + 0.004, '-y'));
        return;
      }
      if (style === 'loophole') { B.as('dark', () => B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2 + 0.005, '-y')); return; }
      if (style === 'line') { B.at([0, 0, 0], () => B.lathe(0, 0, [[0.006, -w / 2], [0.006, w / 2]], 4), 0, 0, Math.PI / 2); return; }
      if (style === 'fork') { B.rod([0, 0, 0], [0, h * 0.75, 0], 0.016, 5); B.as('iron', () => { for (const x of [-0.06, 0, 0.06]) B.rod([0, h * 0.75, 0], [x, h, 0.02], 0.006, 3); }); return; }
      if (style === 'tackle') {
        B.as('iron', () => { B.box(-0.08, h - 0.25, -0.05, 0.08, h, 0.05); B.box(-0.06, h * 0.25, -0.04, 0.06, h * 0.45, 0.04); B.rod([0, h, 0], [0, h + 0.4, 0], 0.012, 4); });
        B.as('rope', () => { for (const x of [-0.04, 0.04]) B.rod([x, h * 0.45, 0], [x, h - 0.25, 0], 0.01, 4); B.rod([0.07, -1.2, 0.02], [0.07, h - 0.1, 0.02], 0.01, 4); });
        return;
      }
      // a board along the wall with pegs, tools, a shelf or bars
      B.box(-w / 2, style === 'hay_rack' ? h - 0.06 : 0, -d / 2, w / 2, style === 'hay_rack' ? h : Math.min(h, 0.1), -d / 2 + 0.02);
      if (style === 'shelf_pegs' || style === 'shelf') B.box(-w / 2, Math.min(h, 0.1), -d / 2, w / 2, Math.min(h, 0.1) + 0.02, d / 2);
      if (style === 'shelf') { B.box(-w / 2, 0, -d / 2, -w / 2 + 0.02, h, d / 2); B.box(w / 2 - 0.02, 0, -d / 2, w / 2, h, d / 2); B.box(-w / 2, h - 0.02, -d / 2, w / 2, h, d / 2); }
      const n = Math.max(2, Math.round(w / 0.25));
      if (style === 'pegs' || style === 'shelf_pegs' || style === 'peg') for (let k = 0; k < n; k++) { const x = -w / 2 + (k + 0.5) * w / n; B.rod([x, 0.05, -d / 2 + 0.02], [x, 0.08, -d / 2 + 0.13], 0.012, 4); }
      if (style === 'hay_rack') B.as('iron', () => { for (let k = 0; k <= n * 2; k++) { const x = -w / 2 + k * w / (n * 2); B.rod([x, 0, -d / 2 + 0.02], [x, h - 0.03, d / 2], 0.008, 3); } });
      if (style === 'tools') B.as('iron', () => { for (let k = 0; k < n; k++) { const x = -w / 2 + (k + 0.5) * w / n; B.rod([x, 0.06 - h * 0.7, -d / 2 + 0.04], [x, 0.06, -d / 2 + 0.04], 0.012, 4); B.box(x - 0.04, 0.06 - h * 0.7, -d / 2 + 0.03, x + 0.04, 0.06 - h * 0.6, -d / 2 + 0.05); } });
    });
  },

  /** A stand: a hat stand (pole and hooks on feet), a whatnot (corner shelves on turned posts). */
  stand(B, [w, h, d], p) {
    if (p.style === 'whatnot') {
      B.as('body', () => {
        const n = p.shelves ?? 4;
        for (let k = 0; k < n; k++) { const y = 0.1 + k * (h - 0.12) / (n - 1); B.box(-w / 2, y, -d / 2, w / 2, y + 0.02, d / 2); }
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.rod([sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02)], [sx * (w / 2 - 0.02), h, sz * (d / 2 - 0.02)], 0.012, 5);
      });
      return;
    }
    B.as('body', () => {
      B.cyl(0, 0, 0.05, h, 0.025, 0.02, 6);
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; B.bar([0, 0.12, 0], [Math.sin(a) * w * 0.45, 0.01, Math.cos(a) * d * 0.45], 0.03); }
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; B.rod([0, h - 0.15, 0], [Math.sin(a) * 0.16, h - 0.05, Math.cos(a) * 0.16], 0.008, 3); }
      B.lathe(0, 0, [[0.04, h], [0, h + 0.04]], 6);
    });
  },

  /** Sanitary fixtures: a roll-rim bath on feet, a pedestal basin, a closet with its high tank, a kitchen or pantry sink, set tubs. */
  fixture(B, [w, h, d], p) {
    const style = p.style ?? 'basin';
    if (style === 'bath') {
      B.as('body', () => {
        B.box(-w / 2 + 0.05, 0.12, -d / 2 + 0.03, w / 2 - 0.05, h - 0.05, d / 2 - 0.03, '-y');
        B.box(-w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, '-y');
        B.as('well', () => B.box(-w / 2 + 0.06, h - 0.004, -d / 2 + 0.06, w / 2 - 0.06, h + 0.001, d / 2 - 0.06, '-y'));
      });
      B.as('iron', () => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.lathe(sx * (w / 2 - 0.15), sz * (d / 2 - 0.12), [[0.04, 0], [0.03, 0.13], [0, 0.13]], 5); });
      return;
    }
    if (style === 'closet') {
      B.as('body', () => { B.lathe(0, d * 0.05, [[0.1, 0], [0.12, 0.2], [0.2, h * 0.5], [0.22, h * 0.52], [0, h * 0.52]], 9); });
      B.as('seat', () => B.box(-0.21, h * 0.52, -d / 2 + 0.05, 0.21, h * 0.55, d * 0.3));
      B.as('tank', () => B.box(-0.25, h + 1.0, -d / 2, 0.25, h + 1.28, -d / 2 + 0.22));
      B.as('iron', () => B.rod([0.15, h * 0.5, -d / 2 + 0.06], [0.15, h + 1.0, -d / 2 + 0.06], 0.02, 4));
      return;
    }
    if (style === 'basin') {
      B.as('body', () => { B.lathe(0, 0, [[0.12, 0], [0.09, 0.1], [0.08, h - 0.15], [0.12, h - 0.13]], 8); B.box(-w / 2, h - 0.13, -d / 2, w / 2, h, d / 2); B.box(-w / 2, h, -d / 2, w / 2, h + 0.12, -d / 2 + 0.03, '-y'); });
      B.as('well', () => B.lathe(0, 0.02, [[0.18, h + 0.001], [0.15, h - 0.08], [0, h - 0.08]], 10));
      return;
    }
    // a sink or set tubs on legs or a cupboard, a basin let into the top
    const tubs = style === 'tubs' ? Math.max(2, Math.round(w / 0.8)) : 1;
    B.as('frame', () => legs4(B, w, d, h - 0.22, 0.02, 0.05, false));
    B.as('body', () => {
      for (let k = 0; k < tubs; k++) {
        const x0 = -w / 2 + k * w / tubs, x1 = x0 + w / tubs;
        B.box(x0, h - 0.25, -d / 2, x1, h, d / 2);
        B.as('well', () => B.box(x0 + 0.04, h + 0.001, -d / 2 + 0.04, x1 - 0.04, h + 0.002, d / 2 - 0.04, '-y'));
      }
      B.box(-w / 2, h, -d / 2, w / 2, h + 0.15, -d / 2 + 0.025, '-y');
    });
    B.as('iron', () => B.rod([0, h, -d / 2 + 0.05], [0, h + 0.12, -d / 2 + 0.15], 0.012, 4));
  },

  /** An upright piano: a case on its plinth, a keyboard's shelf and fall, and a music desk. */
  piano(B, [w, h, d], p) {
    B.as('body', () => {
      B.box(-w / 2, 0.05, -d / 2, w / 2, h, -d / 2 + d * 0.62, '-y');
      B.box(-w / 2, 0, -d / 2, w / 2, 0.05, -d / 2 + d * 0.7, '-y');
      for (const sx of [-1, 1]) B.box(sx * (w / 2 - 0.04) - 0.04, 0, -d / 2, sx * (w / 2 - 0.04) + 0.04, 0.72, d / 2, '-y');
      B.box(-w / 2 + 0.08, 0.62, -d / 2, w / 2 - 0.08, 0.7, d / 2 - 0.03);
      B.box(-w / 2, h - 0.04, -d / 2 - 0.01, w / 2, h, -d / 2 + d * 0.62 + 0.02);
    });
    B.as('keys', () => B.box(-w / 2 + 0.1, 0.7, d / 2 - 0.2, w / 2 - 0.1, 0.72, d / 2 - 0.04));
  },

  /** A fire guard: a frame and its mesh, standing before a hearth. */
  screen(B, [w, h, d], p) {
    B.as('frame', () => { for (const sx of [-1, 1]) B.box(sx * w / 2 - 0.015, 0, -0.015, sx * w / 2 + 0.015, h, 0.015, '-y'); B.box(-w / 2, h - 0.03, -0.02, w / 2, h, 0.02); for (const sx of [-1, 1]) B.box(sx * w / 2 - 0.02, 0, -d / 2, sx * w / 2 + 0.02, 0.02, d / 2, '-y'); });
    B.as('mesh', () => B.box(-w / 2 + 0.015, 0.03, -0.005, w / 2 - 0.015, h - 0.03, 0.005, '-y'));
  },

  // --- the dressing's families -----------------------------------------------------------

  /** Lying flat on the floor: a rug, a mat, a runner, wear, a stain, litter, a drain (one rectangle, a fringe at the ends if asked). */
  flat(B, [w, h, d], p) {
    B.as('body', () => B.flat(-w / 2, -d / 2, w / 2, d / 2, 0));
  },
  /** A sheet on the wall (a notice, an almanac, a map, a text, soot): one thin box, its back to the wall. */
  sheet(B, [w, h, d], p) {
    B.as('body', () => B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, '-z-y'));
    if (p.rollers) B.as('frame', () => { for (const y of [0, h]) B.at([0, y, d / 2], () => B.lathe(0, 0, [[0.012, -w / 2 - 0.02], [0.012, w / 2 + 0.02]], 5), 0, 0, Math.PI / 2); });
  },
  /** Framed: a moulded frame and its picture, glass or needlework, hung by its foot's height. */
  framed(B, [w, h, d], p) {
    const f = p.frame ?? 0.04;
    B.as('frame', () => { B.box(-w / 2, 0, -d / 2, w / 2, f, d / 2, '-z'); B.box(-w / 2, h - f, -d / 2, w / 2, h, d / 2, '-z'); B.box(-w / 2, f, -d / 2, -w / 2 + f, h - f, d / 2, '-z'); B.box(w / 2 - f, f, -d / 2, w / 2, h - f, d / 2, '-z'); });
    B.as('face', () => B.box(-w / 2 + f, f, -d / 2, w / 2 - f, h - f, d / 2 - 0.004, '-z-y'));
  },
  /** A clock: a wall case with its dial and pendulum box, or a shelf clock's case. */
  clock(B, [w, h, d], p) {
    B.as('body', () => { B.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, p.shelf ? '-y' : '-z'); if (p.shelf) B.box(-w / 2 - 0.01, 0, -d / 2 - 0.01, w / 2 + 0.01, 0.02, d / 2 + 0.01, '-y'); });
    B.at([0, h * 0.62, d / 2], () => B.as('face', () => B.lathe(0, 0, [[Math.min(w, h) * 0.34, 0], [Math.min(w, h) * 0.34, 0.004], [0, 0.004]], turned(Math.min(w, h) * 0.34, 10))), 0, Math.PI / 2);
  },
  /** A curtain's panel (folds), a holland shade (a flat sheet and its roller), a hanging cloth (a blanket, a coat, a towel on a rail). */
  curtain(B, [w, h, d], p) {
    const style = p.style ?? 'folds';
    if (style === 'shade') {
      B.as('body', () => B.box(-w / 2, h * (1 - (p.drawn ?? 0.35)), -d / 2, w / 2, h, d / 2 - 0.01, ''));
      B.as('rail', () => B.at([0, h, 0], () => B.lathe(0, 0, [[0.018, -w / 2], [0.018, w / 2]], 5), 0, 0, Math.PI / 2));
      return;
    }
    if (style === 'hanging') {
      const top = h, y0 = 0;
      // T-4075: a cloth hung from a peg (a coat, a blanket, a bridle) gathers at the peg and falls in
      // folds, wider at its hem; a box of it read as a dark slab on the wall. A towel over a rail
      // keeps the rail's width, a flat sheet.
      if (p.rail) B.as('body', () => { B.box(-w / 2, y0, -d / 2, w / 2, top, d / 2, '-z'); });
      else B.as('body', () => hungCloth(B, w, h, d));
      if (p.peg) B.as('rail', () => B.rod([0, top - 0.02, -d / 2], [0, top + 0.01, d / 2], 0.012, 4));
      if (p.rail) B.as('rail', () => B.at([0, top, 0], () => B.lathe(0, 0, [[0.015, -w / 2 - 0.04], [0.015, w / 2 + 0.04]], 5), 0, 0, Math.PI / 2));
      return;
    }
    // folds: a zigzag of vertical faces across the panel's width, shaded as the soft wave it stands
    // for: the cloth leans one way at every ridge and the other in every valley, so each pleat runs
    // from light to shade and none has a crease (a plain average there would shade the panel flat)
    const n = p.folds ?? 4, amp = d / 2, N = (k, s) => dirOf(B.m, [(k % 2 ? 0.55 : -0.55) * s, 0, s]);
    B.as('body', () => {
      for (let k = 0; k < n * 2; k++) {
        const x0 = -w / 2 + (k * w) / (n * 2), x1 = -w / 2 + ((k + 1) * w) / (n * 2), z0 = (k % 2 ? amp : -amp), z1 = (k % 2 ? -amp : amp);
        B.quad([x0, 0, z0], [x1, 0, z1], [x1, h, z1], [x0, h, z0], [[x0, 0], [x1, 0], [x1, h], [x0, h]], [N(k, 1), N(k + 1, 1), N(k + 1, 1), N(k, 1)]);
        B.quad([x1, 0, z1], [x0, 0, z0], [x0, h, z0], [x1, h, z1], [[x1, 0], [x0, 0], [x0, h], [x1, h]], [N(k + 1, -1), N(k, -1), N(k, -1), N(k + 1, -1)]);
      }
    });
  },
  /** A cloth over a piece: a cover, coverlet, blanket, towel or sacking (a top and a skirt falling `drop` m at its sides). */
  drape(B, [w, h, d], p) {
    const drop = p.drop ?? 0.15, t = Math.max(h, 0.008);
    // soft (owner 2026-12-19, of the beds: "absurdly square"): the cloth rolls over the edges and
    // corners of what it covers and falls `drop` m, one soft shape, not a lid and four boards
    if (p.soft) {
      const r = Math.min(0.05, drop / 2);
      B.as('body', () => B.soft(65, () => {
        // the top: the upper half of a soft shape, rolling down r m at the edges ...
        B.cushion(0, t - r, 0, w / 2, r, d / 2, 0.45, 0.3, 24, 6, true);
        // ... and the skirt, from the roll to `drop` under the top. A cloth over an edge does not
        // hang as a board: it swings out a little as it falls, in shallow folds along each side
        // and a fuller one at each corner, where the spare cloth gathers and its point hangs lower.
        // It only ever swings out, so it never cuts into the table or the bed under it. Its weave
        // is laid round the cloth by its own length (x + z for u drew it out at two corners).
        const f = (x, m) => Math.sign(x) * Math.abs(x) ** m, nu = DRAPE.around, rows = DRAPE.rows;
        const swing = Math.min(DRAPE.swing_m, drop * 0.22), point = Math.min(DRAPE.point_m, drop * 0.25);
        const ring = (g) => {
          const pts = [];
          for (let i = 0; i <= nu; i++) {
            const a = (i / nu) * 2 * Math.PI, x = w / 2 * f(Math.cos(a), 0.3), z = d / 2 * f(Math.sin(a), 0.3);
            const corner = Math.sin(2 * a) ** 8, l = Math.hypot(x, z) || 1;
            const out = swing * g ** 1.3 * (0.2 + 0.4 * (0.5 + 0.5 * Math.sin(DRAPE.folds * a + 0.6)) + 0.6 * corner);
            pts.push([x + (x / l) * out, t - r - g * (drop + t - r) - g * g * point * corner, z + (z / l) * out]);
          }
          return pts;
        };
        const top = ring(0), along = [0];
        for (let i = 0; i < nu; i++) along.push(along[i] + Math.hypot(top[i + 1][0] - top[i][0], top[i + 1][2] - top[i][2]));
        let above = top, v = 0;
        for (let k = 1; k <= rows; k++) {
          const below = ring(k / rows), fall = (drop + t - r) / rows;
          for (let i = 0; i < nu; i++) {
            B.quad(above[i], above[i + 1], below[i + 1], below[i],
              [[along[i], -v], [along[i + 1], -v], [along[i + 1], -v - fall], [along[i], -v - fall]]);
          }
          above = below; v += fall;
        }
      }));
      return;
    }
    B.as('body', () => {
      B.box(-w / 2, 0, -d / 2, w / 2, t, d / 2, '-y');
      if (drop > 0) {
        for (const sz of [-1, 1]) if (!(p.sides === 'x')) B.box(-w / 2, -drop, sz * d / 2 - (sz > 0 ? 0 : 0.006), w / 2, t, sz * d / 2 + (sz > 0 ? 0.006 : 0), '');
        for (const sx of [-1, 1]) if (!(p.sides === 'z')) B.box(sx * w / 2 - (sx > 0 ? 0 : 0.006), -drop, -d / 2, sx * w / 2 + (sx > 0 ? 0.006 : 0), t, d / 2, '');
      }
    });
  },
  /** Small things in a row: books, a ledger, goods on a shelf, bolts of cloth, tins, slates, tools, weights, toys. */
  stack(B, [w, h, d], p) {
    const n = p.n ?? 5, lay = p.lay ?? false;
    // T-4075 (critic round 1, "grey untextured blocks"): tools laid on a bench, each a wooden
    // handle with its iron head or blade, laid across the row, heads to alternate ends
    if (p.tools) {
      for (let k = 0; k < n; k++) {
        const x = -w / 2 + (k + 0.5) * w / n + 0.01 * ((k * 5) % 3 - 1), end = k % 2 ? 1 : -1;
        const hd = d * (0.22 + 0.08 * ((k * 3) % 3)), r = Math.min(0.014, h * 0.3);
        const zh = end * (d / 2 - hd);   // where the handle meets the head
        const hw = Math.min((w / n) * 0.55, 0.045) * (k % 3 === 1 ? 0.45 : 1), hh = h * (k % 3 === 2 ? 0.45 : 0.85);
        B.as('handle', () => B.rod([x, r, -end * (d / 2 - 0.01)], [x, r, zh], r, 6));
        B.as('body', () => B.box(x - hw / 2, 0, Math.min(zh, end * d / 2), x + hw / 2, hh, Math.max(zh, end * d / 2), '-y'));
      }
      return;
    }
    B.as('body', () => {
      for (let k = 0; k < n; k++) {
        const x0 = -w / 2 + k * w / n, x1 = x0 + w / n - (p.gap ?? 0.006);
        const hk = h * (lay ? 1 / n : (0.72 + 0.28 * ((k * 7) % 5) / 4));
        if (lay) B.box(-w / 2 + (k % 2) * 0.01, k * hk, -d / 2 + (k % 3) * 0.006, w / 2 - ((k + 1) % 2) * 0.01, (k + 1) * hk - 0.002, d / 2 - 0.004, k ? '' : '-y');
        else if (p.round) {   // a bolt of cloth, its rolled ends closed (an open six-sided tube until 2026-12-24)
          const r = Math.min(x1 - x0, h) / 2;
          B.at([(x0 + x1) / 2, Math.min(w / n, d) / 2 * 0.9, 0], () => B.lathe(0, 0, [[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], 10), 0, Math.PI / 2);
        }
        else B.box(x0, 0, -d / 2 + ((k * 3) % 4) * 0.01, x1, hk, d / 2 - ((k * 5) % 3) * 0.01, '-y');
      }
    });
  },
  /** A broom stood against the wall: a handle and a straw head. */
  broom(B, [w, h, d], p) {
    B.as('handle', () => B.rod([0, h * 0.3, 0.02], [0, h, -d / 2 + 0.02], 0.013, 5));
    B.as('body', () => B.lathe(0, 0.03, [[w * 0.4, 0], [w * 0.4, 0.02], [0.02, h * 0.32]], 6));   // the straw, foot up (its foot is on the floor, never seen)
  },
};

/** A soft cloth's skirt (the `drape` family): faces around and down, how far its folds swing out
 *  at the hem (m, and at most 0.22 of its drop), folds around, and how much lower a corner's point hangs. */
export const DRAPE = { around: 48, rows: 2, swing_m: 0.035, folds: 14, point_m: 0.04 };
/** A pew end's top edge from the back to the front, as shares of the pew's depth (0 at its middle)
 *  and height: `scroll` sweeps down from the crest to an arm that rolls up at the aisle, `shoulder`
 *  falls to a level arm with a rounded nose. `panel` is the head of the end's fielded panel. */
export const PEW_ENDS = {
  scroll: [[-0.53, 0.91], [-0.49, 0.98], [-0.4, 1], [-0.28, 0.99], [-0.14, 0.91], [0, 0.78], [0.13, 0.69], [0.26, 0.655], [0.36, 0.68], [0.44, 0.745], [0.51, 0.76], [0.56, 0.715]],
  shoulder: [[-0.53, 0.9], [-0.49, 0.975], [-0.41, 1], [-0.3, 0.985], [-0.18, 0.9], [-0.06, 0.78], [0.05, 0.72], [0.3, 0.705], [0.47, 0.695], [0.54, 0.655], [0.56, 0.6]],
};
const PEW_PANEL = {
  lancet: [[-0.34, 0.1], [0.34, 0.1], [0.34, 0.44], [0, 0.62], [-0.34, 0.44]],
  round: [[-0.34, 0.1], [0.34, 0.1], [0.34, 0.44], [0.2, 0.57], [0, 0.615], [-0.2, 0.57], [-0.34, 0.44]],
};
function pewEnds(B, w, h, d, p) {
  const t = p.end_t ?? 0.045, top = PEW_ENDS[p.ends].map(([z, y]) => [z * d, y * h]);
  const panel = (PEW_PANEL[p.panel] ?? []).map(([z, y]) => [z * d, y * h]);
  for (const sx of [-1, 1]) {
    const xo = sx * w / 2, xi = sx * (w / 2 - t), x0 = Math.min(xo, xi), x1 = Math.max(xo, xi);
    // a quad or a triangle in the plane x, given by (z, y) corners counterclockwise seen along +z right,
    // y up; `out` is the side its front looks to
    const flat = (x, pts, out) => {
      const q = (out > 0 ? pts.slice().reverse() : pts).map(([z, y]) => [x, y, z]), uv = q.map(([, y, z]) => [out * -z, y]);
      if (q.length === 3) B.tri(q[0], q[1], q[2], uv); else B.quad(q[0], q[1], q[2], q[3], uv);
    };
    for (let k = 0; k + 1 < top.length; k++) {
      const [za, ya] = top[k], [zb, yb] = top[k + 1], run = Math.hypot(zb - za, yb - ya);
      flat(xo, [[za, 0], [zb, 0], [zb, yb], [za, ya]], sx);
      flat(xi, [[za, 0], [zb, 0], [zb, yb], [za, ya]], -sx);
      B.quad([x0, ya, za], [x0, yb, zb], [x1, yb, zb], [x1, ya, za], [[x0, 0], [x0, run], [x1, run], [x1, 0]]);   // the edge's top
    }
    const [zf, yf] = top.at(-1), [zr, yr] = top[0];
    B.quad([x0, 0, zf], [x1, 0, zf], [x1, yf, zf], [x0, yf, zf], [[x0, 0], [x1, 0], [x1, yf], [x0, yf]]);
    B.quad([x1, 0, zr], [x0, 0, zr], [x0, yr, zr], [x1, yr, zr], [[-x1, 0], [-x0, 0], [-x0, yr], [-x1, yr]]);
    if (panel.length < 3) continue;
    // the fielded panel on the aisle's face: a raised field with bevelled edges
    const cz = panel.reduce((a, q) => a + q[0], 0) / panel.length, cy = panel.reduce((a, q) => a + q[1], 0) / panel.length;
    const field = panel.map(([z, y]) => [cz + (z - cz) * 0.8, cy + (y - cy) * 0.86]), xf = xo + sx * 0.014;
    for (let k = 1; k + 1 < field.length; k++) flat(xf, [field[0], field[k], field[k + 1]], sx);
    for (let k = 0; k < panel.length; k++) {
      const j = (k + 1) % panel.length;
      const a = [xo, panel[k][1], panel[k][0]], b = [xo, panel[j][1], panel[j][0]], c = [xf, field[j][1], field[j][0]], e = [xf, field[k][1], field[k][0]];
      const uv = [[0, 0], [0.3, 0], [0.3, 0.05], [0, 0.05]];
      if (sx > 0) B.quad(b, a, e, c, [uv[1], uv[0], uv[3], uv[2]]); else B.quad(a, b, c, e, uv);
    }
  }
}

/** T-4075: HUNG_CLOTH's rows from the hem up: [height, half-width, fold depth, stand off the wall],
 *  as shares of the piece's height, width and (the last two) depth. The cloth is gathered to a fifth
 *  of its width at the peg and slopes out over its shoulders. */
export const HUNG_CLOTH = { folds: 3, rows: [[0, 0.5, 0.3, 1], [0.3, 0.48, 0.27, 1], [0.65, 0.42, 0.2, 0.95], [0.88, 0.3, 0.1, 0.8], [1, 0.1, 0.02, 0.3]] };
/**
 * Its folds are waves of four points each (a ridge, a valley and the cloth's middle between them)
 * falling away to the wall at both sides, shaded as one soft surface. Only the side toward the
 * room is drawn: it hangs against a wall, and the triangles its hidden back took are the ones that
 * round the folds (112 as before; the 1871 smooth sweep, 2026-12-24).
 */
function hungCloth(B, w, h, d) {
  const n = HUNG_CLOTH.folds * 4;
  const row = ([fy, fw, fd, off]) => Array.from({ length: n + 1 }, (_, k) => {
    const s = (2 * k) / n - 1, wave = Math.cos((k * Math.PI) / 2);
    return [s * fw * w, fy * h, -d / 2 + d * (off * (1 - 0.8 * s ** 4) - fd * (1 - wave))];
  });
  const rows = HUNG_CLOTH.rows.map(row);
  B.soft(75, () => {
    for (let r = 0; r + 1 < rows.length; r++) {
      // the front, and a side back to the wall at each end
      const wall = ([x, y]) => [x, y, -d / 2], ends = (q) => [wall(q[0]), ...q, wall(q[n])];
      const lo = ends(rows[r]), hi = ends(rows[r + 1]);
      for (let k = 0; k + 1 < lo.length; k++) {
        const q = [lo[k], lo[k + 1], hi[k + 1], hi[k]];
        B.quad(...q, q.map(([x, y, z]) => [k && k <= n ? x : z, y]));
      }
    }
  });
}

/** A4: a pressed-glass water goblet's bowl radius and height (m): ours, the common size of the kind. */
export const GOBLET = { r: 0.034, h: 0.15 };
/** Turned profiles: [radius as a share of the piece's half-width, height as a share of its height], from the foot up. */
export const PROFILES = {
  barrel: [[0, 0], [0.86, 0], [0.92, 0.12], [1, 0.5], [0.92, 0.88], [0.86, 1], [0.8, 0.98], [0, 0.98]],
  keg: [[0, 0], [0.86, 0], [1, 0.5], [0.86, 1], [0, 0.98]],
  tub: [[0, 0], [0.85, 0], [1, 1], [0.94, 1], [0.82, 0.1], [0, 0.1]],
  pail: [[0, 0], [0.82, 0], [1, 1], [0.93, 1], [0.78, 0.08], [0, 0.08]],
  jar: [[0, 0], [0.7, 0], [1, 0.45], [0.75, 0.85], [0.6, 1], [0, 0.97]],
  pitcher: [[0, 0], [0.6, 0], [0.85, 0.35], [0.6, 0.75], [0.75, 1], [0, 0.95]],
  kettle: [[0, 0], [0.9, 0], [1, 0.5], [0.6, 0.75], [0.3, 0.85], [0.3, 1], [0, 1]],
  spittoon: [[0, 0], [0.9, 0], [1, 0.4], [0.55, 0.75], [0.8, 1], [0, 0.85]],
  scuttle: [[0, 0], [0.8, 0], [1, 0.7], [0.9, 1], [0, 0.6]],
  pot: [[0, 0], [0.7, 0], [1, 1], [0, 0.9]],
  basin: [[0, 0], [0.5, 0], [1, 0.4], [0.7, 0.45], [0.85, 1], [0, 0.95]],
  candlestick: [[0, 0], [1, 0], [0.9, 0.06], [0.25, 0.12], [0.18, 0.6], [0.4, 0.65], [0.15, 0.7], [0.13, 1], [0, 1]],
  bottle: [[0, 0], [0.95, 0], [1, 0.6], [0.35, 0.75], [0.3, 1], [0, 1]],
  cup: [[0, 0], [0.85, 0], [1, 1], [0.9, 1], [0, 0.1]],
  basket: [[0, 0], [0.8, 0], [1, 0.8], [1, 1], [0.9, 1], [0, 0.15]],
  dish: [[0, 0], [0.7, 0], [1, 0.8], [0.9, 1], [0, 0.4]],
  // Table vessels also give the ring's sides and, for the band up to the next ring,
  // its role and the tilt of each end's normal in degrees (out 0, up 90, in 180).
  compote: [
    [0.46, 0, 8, 'body', 45, 76], [0.13, 0.085, 4, 'body', 12, -8],
    [0.17, 0.56, 4, 'body', -72, -12], [0.97, 0.986, 12, 'rim', 32, 101],
    [0.91, 1, 12, 'well', 149, 90], [0, 0.65, 0],
  ],
  goblet: [
    [0.78, 0, 6, 'glass', 39, 3], [0.12, 0.4, 3, 'glass', -67, -10],
    [0.84, 0.62, 4, 'glass', -10, 0], [1, 1, 6, 'glass', 174, 90], [0, 0.65, 0],
  ],
  umbrella: [[0, 0], [1, 0], [0.92, 1], [0.85, 1], [0, 0.05]],
  globe: [[0, 0], [0.5, 0], [0.12, 0.1], [0.1, 0.35], [0.6, 0.4], [1, 0.65], [0.6, 0.92], [0, 1]],
};

/** Give a serving bowl more sides at the lip than on the narrow stem. Join the
 *  two rings by advancing whichever side has the earlier midpoint round the circle.
 *  A tie makes a quad. A ring of zero sides closes the well with an upright normal. */
function tableVessel(B, cx, cz, r, h, profile) {
  function ring([radius, y, sides], tilt, wrap) {
    const angle = tilt * Math.PI / 180, out = Math.cos(angle);
    return Array.from({ length: sides + 1 }, (_, i) => {
      const t = i === sides ? 0 : i * 2 * Math.PI / sides;
      const x = Math.sin(t), z = Math.cos(t), u = r * radius * x, v = r * radius * z;
      const uv = wrap ? [wrap * i / sides, h * y] : [u, -v];
      return { p: [cx + u, h * y, cz + v], uv, n: [out * x, Math.sin(angle), out * z] };
    });
  }
  for (let k = 0; k + 1 < profile.length; k++) {
    const [r0, y0, m, role, start, end] = profile[k], [r1, y1, n] = profile[k + 1];
    // Unroll steep bands at their mean circumference. Looking straight
    // down on a nearly upright stem collapses its scan to a thin line.
    const wrap = n && h * (y1 - y0) > r * Math.abs(r1 - r0) ? Math.PI * r * (r0 + r1) : 0;
    const a = ring(profile[k], start, wrap), b = ring(profile[k + 1], end, wrap);
    B.as(role, () => {
      for (let i = 0, j = 0; i < m || j < n;) {
        const order = (2 * i + 1) * n - (2 * j + 1) * m;
        const face = order < 0 ? [a[i], a[i + 1], b[j]]
          : order > 0 ? [a[i], b[j + 1], b[j]] : [a[i], a[i + 1], b[j + 1], b[j]];
        const pts = face.map(q => q.p), uv = face.map(q => q.uv), normals = face.map(q => q.n);
        if (order === 0) B.quad(...pts, uv, normals);
        else B.tri(...pts, uv, normals);
        if (order <= 0) i++;
        if (order >= 0) j++;
      }
    });
  }
}
/** The radius share of a profile at height share y. */
function radiusAt(prof, y) {
  for (let k = 0; k + 1 < prof.length; k++) {
    const [r0, y0] = prof[k], [r1, y1] = prof[k + 1];
    if (y1 > y0 && y >= y0 && y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
  }
  return Math.max(...prof.map(([r]) => r));
}

// --- the kit -------------------------------------------------------------------------------
/** The model a kind is drawn with in a year and room: { id, entry } or null. */
export function modelFor(kit, kind, year, roomKind) {
  for (const e of kit.kinds?.[kind] ?? []) if (year >= e.years[0] && year <= e.years[1]) {
    // T-4088. Keep the placements and object cards. Leave ordinary parlours
    // and the auditorium's 350 chairs on the period kit's standard models.
    // T-4086: Crosby's house keeps those models, re-dyed by its `theatre` entry
    // (the Tribune of 29 September 1871: crimson and scarlet plush).
    const theatre = year === 1871 && (roomKind === 'auditorium' || roomKind === 'theatre_tier') && e.theatre;
    const entry = year === 1871 && roomKind?.startsWith('hotel_') && e.hotel ? e.hotel : theatre || e;
    return { id: entry.model, entry };
  }
  return null;
}

/** How far a generated piece may pass its slot's footprint, across and out from the wall (furniture-draw.mjs fitGenerated). */
export const FIT_ACROSS = 1.15, FIT_OUT = 1.5;
/** How short a run's plain middle may be drawn, as a part of its own length, before the piece
 * is scaled down whole instead (furniture-draw.mjs runOf). */
export const RUN_MIN = 0.35;

/**
 * T-4586. How high over the floor a thing stands on `host` (a slot of the plan), and how far out from
 * the host's middle its top is level: { y, back, out }, metres. A plan sets what stands on a piece at the
 * piece's overall height, but a washstand's overall height is its splashback's, and a collection piece
 * is drawn at its own size, so lamps, jugs and clocks hung 3 to 25 cm over the drawn top. The drawn top is
 * the procedural case's own (its height less the splash), or a generated piece's measured one (models.json
 * glb.rest_m, in its own metres) on a visit that draws the collection. A slant-topped desk is level only
 * along its back, so `back` is where a lamp stands on it; elsewhere 0. `out` (glb.rest_out_m), where given, is
 * how far out from the middle the clear part of the top lies: a cook stove's front hob, before its pots.
 */
export function restOf(kit, host, year, roomKind, drawn = false) {
  const h = host.height_m, m = modelFor(kit, host.piece, year, roomKind), spec = m ? kit.models[m.id] : null;
  const p = spec?.params ?? {}, d = host.footprint?.[1] ?? spec?.size?.[2] ?? 0, g = drawn ? spec?.glb : null;
  if (!spec || !(h > 0)) return { y: h, back: 0 };
  if (g) {
    if (!(g.rest_m > 0) || !g.size) return { y: h, back: 0 };
    const s = Math.min(1, FIT_OUT * d / g.size[2], FIT_ACROSS * host.footprint[0] / g.size[0]);   // as fitGenerated scales it
    return { y: g.rest_m * s, back: (g.rest_back_m ?? 0) * s, out: g.rest_out_m > 0 ? g.rest_out_m * s : null };
  }
  if (spec.family !== 'carcase') return { y: h, back: 0 };
  return { y: h * (1 - (p.upper ? 0 : p.splash ?? 0) / spec.size[1]), back: p.slant ? 0.275 * d : 0 };
}

/**
 * T-4586. The plan with its lamps and dressing let down onto the drawn tops they stand on (restOf): one
 * step after the rooms are dressed, so the light, the drawing and what a look picks agree. Only what was
 * set at its host's overall height moves; a thing on a shelf, a bed or the floor stays (instancesOf).
 */
export function settleOn(plan, kit, { drawn = false } = {}) {
  const slots = new Map((plan.slots ?? []).map((s) => [s.id, s])), rooms = new Map((plan.rooms ?? []).map((r) => [r.id, r]));
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const rest = (id) => { const s = slots.get(id); return s && s.height_m > 0 ? { s, ...restOf(kit, s, plan.year, rooms.get(s.room)?.kind, drawn) } : null; };
  const lamps = (plan.lamps ?? []).map((l) => {
    const q = l.on ? rest(l.on) : null;
    if (!q || (q.y === q.s.height_m && !q.back)) return l;
    const a = (q.s.facing_deg ?? 0) * Math.PI / 180;
    return { ...l, at: [r3(l.at[0] - Math.cos(a) * q.back), r3(l.at[1] - q.s.height_m + q.y), r3(l.at[2] - Math.sin(a) * q.back)] };
  });
  const fittings = (plan.fittings ?? []).map((f) => {
    const q = f.on && (f.place === 'on' || f.place === 'cover') ? rest(f.on) : null;
    if (!q || q.y === q.s.height_m || Math.abs((f.base_m ?? 0) - q.s.height_m) >= 0.002) return f;
    if (!q.out || f.place !== 'on') return { ...f, base_m: r3(q.y) };
    const a = (q.s.facing_deg ?? 0) * Math.PI / 180, n = [Math.cos(a), Math.sin(a)];
    const t = q.out - ((f.at[0] - q.s.at[0]) * n[0] + (f.at[1] - q.s.at[1]) * n[1]);
    return { ...f, base_m: r3(q.y), at: [r3(f.at[0] + n[0] * t), r3(f.at[1] + n[1] * t)] };
  });
  return { ...plan, lamps, fittings };
}

/**
 * The material of a model's part role: { cls, material, wants, tint, colour }. A library class
 * takes `tint`, a multiplier on the class's colour; a wanted material takes `colour`, the sRGB
 * colour the stand-in class is tinted to. `entry` (a kind's entry) may re-tint a role.
 */
export function partMaterial(kit, model, role, entry = null) {
  const spec = entry?.materials?.[role] ?? kit.models[model]?.materials?.[role] ?? kit.models[model]?.materials?.['*'];
  if (!spec) return null;
  if (spec.material) return { cls: spec.material, material: spec.material, wants: null, tint: spec.tint ?? null };
  const w = kit.materials_wanted?.[spec.wants];
  return { cls: STAND_IN, material: null, wants: spec.wants, colour: spec.colour ?? w?.colour ?? null };
}

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/**
 * A role's colour as a multiplier on its class's own colour (linear, as three multiplies vertex
 * and instance colours): a library class's tint, or a wanted material's colour over the stand-in's.
 */
export function multiplierOf(kit, mat) {
  if (!mat) return [1, 1, 1];
  if (mat.cls !== STAND_IN || !mat.colour) return mat.tint ?? [1, 1, 1];
  const base = kit.stand_in_colour ?? [1, 1, 1];
  return mat.colour.map((c, k) => lin(c) / Math.max(1e-4, lin(base[k])));
}

/**
 * Build a model: { id, size, parts: [{ cls, roles, position, normal, uv, color, index }],
 * triangles, bytes }. A part is everything of the model drawn in one class (one instanced draw):
 * its roles merged, each role's colour in the vertex colour. Every part is in the model's own
 * frame at its nominal size.
 */
export function buildModel(kit, id, { finish = false } = {}) {
  const spec = kit.models[id];
  if (!spec) throw new Error(`models: no model ${id}`);
  const gen = FAMILIES[spec.family];
  if (!gen) throw new Error(`models: model ${id} names family ${spec.family}, which is not one`);
  const B = new Builder((role) => GRAIN_CLASSES.has(partMaterial(kit, id, role)?.cls));
  gen(B, spec.size, spec.params ?? {});
  separate(B.parts);
  const byCls = new Map();
  for (const p of B.parts.values()) {
    const mat = partMaterial(kit, id, p.role);
    if (!mat) throw new Error(`models: model ${id} draws role ${p.role}, which its materials do not name`);
    if (!byCls.has(mat.cls)) byCls.set(mat.cls, { cls: mat.cls, roles: [], pos: [], nor: [], uv: [], col: [], idx: [], fin: [], finished: false });
    const q = byCls.get(mat.cls), base = q.pos.length / 3, m = multiplierOf(kit, mat);
    // A4 (finish.mjs): a role that answers the eye as glass, metal or a glaze says so a vertex, and
    // its turned facets are rounded so a highlight slides over them instead of jumping facet to facet
    const fin = finish ? finishOfRole(mat) : 0;
    if (fin) q.finished = true;
    q.roles.push(p.role);
    q.pos.push(...p.pos); q.nor.push(...(fin ? rounded(p.pos, p.nor) : p.nor)); q.uv.push(...p.uv);
    for (let k = 0; k < p.pos.length / 3; k++) { q.col.push(m[0], m[1], m[2]); q.fin.push(fin); }
    for (const i of p.idx) q.idx.push(base + i);
  }
  const parts = [];
  let triangles = 0, bytes = 0;
  for (const q of byCls.values()) {
    const n = q.pos.length / 3;
    if (n > 65535) throw new Error(`models: model ${id} class ${q.cls} has ${n} vertices`);
    const part = { cls: q.cls, roles: q.roles, position: new Float32Array(q.pos), normal: new Float32Array(q.nor), uv: new Float32Array(q.uv), color: new Float32Array(q.col), index: new Uint16Array(q.idx) };
    if (q.finished) part.finish = Uint8Array.from(q.fin);
    triangles += q.idx.length / 3;
    bytes += part.position.byteLength + part.normal.byteLength + part.uv.byteLength + part.color.byteLength + part.index.byteLength + (part.finish?.byteLength ?? 0);
    parts.push(part);
  }
  return { id, size: spec.size, parts, triangles, bytes };
}

/** How far apart two faces of a model drawn in one plane are set, so the depth buffer can order them. */
export const FACE_STEP_M = 0.0004;
/**
 * Two faces of a piece that lie in one plane and overlap (a stile let into a rail, a cushion's
 * end on its frame) flicker through each other as the eye moves. Each face over an earlier one is
 * moved out along its normal, a FACE_STEP_M for every face under it. Quads and triangles hold their
 * own corners, so nothing else moves with them.
 */
function separate(parts) {
  const planes = new Planes(FACE_STEP_M);
  for (const p of parts.values()) {
    for (let t = 0; t < p.idx.length;) {
      const o = p.idx[t], quad = p.idx[t + 3] === o && p.idx[t + 5] === o + 3, n = quad ? 4 : 3;
      t += quad ? 6 : 3;
      const pts = Array.from({ length: n }, (_, k) => p.pos.slice((o + k) * 3, (o + k) * 3 + 3));
      const c = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), l = Math.hypot(...c);
      if (l < 1e-9) continue;
      const nor = c.map((v) => v / l), out = planes.step(pts, nor) * FACE_STEP_M;
      if (out) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) p.pos[(o + i) * 3 + j] += nor[j] * out;
    }
  }
}

/** A finished role's facets rounded: this far apart (the cosine between two facets' normals) they are one surface. */
export const ROUND_COS = Math.cos(50 * Math.PI / 180);
/**
 * The normals of a role with its turned facets rounded: at each point, the mean of the facets'
 * normals that meet there within ROUND_COS of this one (a box keeps its edges, a lathe's sides
 * and the steps of its profile under fifty degrees run together).
 */
function rounded(pos, nor) {
  const at = new Map(), n = pos.length / 3, out = new Array(nor.length);
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
    if (!at.has(key)) at.set(key, []);
    at.get(key).push(i);
  }
  for (const group of at.values()) for (const i of group) {
    let x = 0, y = 0, z = 0;
    for (const j of group) {
      if (nor[i * 3] * nor[j * 3] + nor[i * 3 + 1] * nor[j * 3 + 1] + nor[i * 3 + 2] * nor[j * 3 + 2] < ROUND_COS) continue;
      x += nor[j * 3]; y += nor[j * 3 + 1]; z += nor[j * 3 + 2];
    }
    const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  return out;
}

/** Every model of the kit built once (the page's shared kit is built lazily, a model at a time). */
export function buildKit(kit) {
  return new Map(Object.keys(kit.models).map((id) => [id, buildModel(kit, id)]));
}

/**
 * Every piece kind a year's rooms can be furnished or dressed with, read from the room libraries
 * through the period kit's groups and the dressing kit's families, as furnish.mjs and dress.mjs
 * read them: Map kind -> Set of years.
 */
export function kindsPlaced({ periodKit, dressingKit, libraries, groupOf, familyOf, trades = {} }) {
  const out = new Map(), add = (id, y) => { if (!out.has(id)) out.set(id, new Set()); out.get(id).add(y); };
  const dp = new Map(dressingKit.pieces.map((p) => [p.id, p]));
  const inYears = (ys, y) => !ys || (y >= ys[0] && y <= ys[1]);
  for (const [ys, lib] of Object.entries(libraries)) {
    const y = Number(ys);
    if (periodKit.fallback) add(periodKit.fallback, y);
    for (const [kind, k] of Object.entries(lib.kinds)) {
      for (const g of k.furnishing ?? []) for (const e of groupOf(periodKit, y, kind, g) ?? []) add(e.piece, y);
      for (const e of familyOf(dressingKit, y, kind)?.entries ?? []) {
        const p = dp.get(e.piece);
        if (p && inYears(e.years, y) && inYears(p.years, y)) add(e.piece, y);
      }
    }
    for (const ids of Object.values(dressingKit.fallback ?? {})) for (const id of ids) if (inYears(dp.get(id)?.years, y)) add(id, y);
    // T-4083: and the trades' recipes a business puts a shop block's rooms to (business.mjs)
    for (const recipe of recipesOf(trades[ys])) {
      for (const g of recipe.furnishing ?? []) for (const e of groupOf(periodKit, y, null, g) ?? []) add(e.piece, y);
      for (const e of dressingKit.families[recipe.dressing] ?? []) {
        const p = dp.get(e.piece);
        if (p && inYears(e.years, y) && inYears(p.years, y)) add(e.piece, y);
      }
    }
  }
  return out;
}

/** Every recipe (furnishing groups and a dressing family) a trades table (trades-<year>.json) names. */
export function recipesOf(trades) {
  if (!trades) return [];
  const out = [];
  for (const t of Object.values(trades.trades ?? {})) out.push(...Object.values(t.rooms ?? {}));
  for (const a of Object.values(trades.above ?? {})) for (const k of ['first', 'rest']) if (a[k]) out.push(a[k]);
  return out;
}

/** The roles of a model drawn in each class: Map cls -> [roles] (from its materials, cached). */
const CLASSES = new Map();
export function classesOf(kit, id) {
  const key = `${kit.id}:${id}`;
  if (!CLASSES.has(key)) CLASSES.set(key, new Map(buildModel(kit, id).parts.map((p) => [p.cls, p.roles])));
  return CLASSES.get(key);
}

/** The dressing's worn and stained patches, drawn as soft dark patches (furniture-draw.mjs contactOf), never as boards. */
export const PATCH_OF = { flat_wear: 'wear', soot_stain: 'soot' };

/** The bounds of a model as it is drawn, [x0, z0, x1, z1] at its nominal size (cached). */
const BOUNDS = new Map();
function boundsOf(kit, id) {
  const key = `${kit.id}:${id}`;
  if (!BOUNDS.has(key)) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { position: p } of buildModel(kit, id).parts) for (let i = 0; i < p.length; i += 3) {
      b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 2]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 2]);
    }
    BOUNDS.set(key, b);
  }
  return BOUNDS.get(key);
}

/** A piece's flat back stays this far inside its room's outline; one reaching up to `reach_m` past it is drawn in. */
export const WALL_CLEAR = { gap_m: 0.004, reach_m: 0.13, drawn_reach_m: 0.4 };
/**
 * T-4529: the bounds of a generated piece as it is drawn, in the model's own nominal box (the
 * plan's matrix scales them): it is drawn at its own size about its slot's middle, so a bookcase
 * deeper than its slot stands out both ways, its back through the wall. The sizes are furniture-draw.mjs
 * fitGenerated's and fitBays' (tools/test_interiors_overlaps.mjs holds the two to each other).
 */
function drawnBoundsOf(spec, w, d, h) {
  const g = spec.glb.size, flat = spec.size[2] < 0.1;
  const heightLimit = spec.glb.fit_height ? Math.min(1, h / g[1]) : 1;
  const deep = Math.min(heightLimit, flat ? (spec.glb.bay ? 1 : Infinity) : FIT_OUT * d / g[2]);
  const filled = spec.glb.bay || (spec.glb.run && fillsRun(spec, w, deep));
  const s = filled ? deep : Math.min(deep, FIT_ACROSS * w / g[0]);
  const x = (filled ? w : g[0] * s) / 2 * spec.size[0] / w, z = g[2] * s / 2 * spec.size[2] / d;
  return [-x, -z, x, z];
}
/** Whether a run's middle is stretched to its slot (furniture-draw.mjs RUN_MIN, runOf). */
function fillsRun(spec, w, s) {
  const W = spec.glb.size[0], end = Math.min(spec.glb.run.ends_m, 0.45 * W);
  return W / 2 * w / (s * W) - end >= RUN_MIN * (W / 2 - end);
}
/**
 * How far to move a piece so no side of it lies in the plane of its room's wall. A partition has
 * no thickness, so a bureau whose back moulding reached the line showed through the wallpaper of
 * the room behind in flickering patches. `m` is the piece's matrix (scaled u, n and place).
 */
function clearOfWalls(poly, m, b, reach = WALL_CLEAR.reach_m) {
  let mx = 0, mz = 0;
  const c = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, z]) => [m[0] * x + m[8] * z + m[12], m[2] * x + m[10] * z + m[14]]);
  let turn = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; turn += p[0] * q[1] - q[0] * p[1]; }
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 1e-6) continue;
    const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = turn > 0 ? [-d[1], d[0]] : [d[1], -d[0]];
    // only a side that lies along the wall: a corner that touches it shares a line, not a face
    if (Math.min(Math.abs(d[0] * m[0] + d[1] * m[2]) / Math.hypot(m[0], m[2]), Math.abs(d[0] * m[8] + d[1] * m[10]) / Math.hypot(m[8], m[10])) > 1e-3) continue;
    const along = c.map(([x, z]) => (x + mx - p[0]) * d[0] + (z + mz - p[1]) * d[1]);
    if (Math.max(...along) < 1e-3 || Math.min(...along) > len - 1e-3) continue;
    const gap = Math.min(...c.map(([x, z]) => (x + mx - p[0]) * n[0] + (z + mz - p[1]) * n[1]));
    if (gap >= WALL_CLEAR.gap_m || gap < -reach) continue;
    mx += n[0] * (WALL_CLEAR.gap_m - gap); mz += n[1] * (WALL_CLEAR.gap_m - gap);
  }
  return [mx, mz];
}

/**
 * The instance colour of a kind's piece in one class of its model: 1 unless the kind re-tints a
 * role drawn there, then the re-tint over the model's own (a kind re-tints every role of a class
 * alike, tools/test_interiors_models.mjs holds it, so one colour an instance serves).
 */
export function tintOf(kit, model, cls, roles, entry) {
  if (!entry?.materials) return [1, 1, 1];
  for (const role of roles) {
    if (!entry.materials[role]) continue;
    const a = multiplierOf(kit, partMaterial(kit, model, role, entry)), b = multiplierOf(kit, partMaterial(kit, model, role));
    return a.map((v, k) => v / Math.max(1e-4, b[k]));
  }
  return [1, 1, 1];
}

/**
 * A generated piece's tint on its colour region (models.json glb.regions[0]: { role, alpha, mean
 * (the photo's sRGB mean there) }), linear: the colour the kind's entry wants for that role over
 * the photo's own, or 1 (the piece as photographed) when the entry leaves the role alone.
 */
export function regionTintOf(kit, model, entry) {
  const r = kit.models[model]?.glb?.regions?.[0];
  if (!r || !entry?.materials?.[r.role]) return [1, 1, 1];
  const m = partMaterial(kit, model, r.role, entry);
  const c = m?.colour ?? (m?.tint ? null : null);
  if (!c) return [1, 1, 1];
  return c.map((v, k) => Math.min(8, lin(v) / Math.max(0.02, lin(r.mean[k]))));
}

/**
 * The instances a furnished and dressed plan draws. Answers { year, models: [model ids],
 * draws: [{ model, cls, stand_in, instances: Uint32Array, tints: Float32Array (rgb, one an
 * instance) }], instances: { model: Uint16Array, room: Uint16Array (plan.rooms index, 0xffff for
 * none), matrix: Float32Array (16 a piece: three's column-major Matrix4 in the plan's frame),
 * drawn: Float32Array (x, z a piece: how much further its generated model stands off the wall),
 * centre: Float32Array (xyz), radius: Float32Array, small: Uint8Array (a dressing piece of the
 * small or wall layers), kind: [piece ids] }, missing: [kinds with no model] }.
 * A draw is one model's part in one class: one instanced draw on the page.
 */
export function instancesOf(plan, kit, flights = []) {
  const year = plan.year;
  const rooms = new Map((plan.rooms ?? []).map((r, i) => [r.id, i]));
  const parts = new Map((plan.parts ?? []).map((p) => [p.id, p]));
  const floorOf = (r) => ((r.part && parts.get(r.part)?.levels) || plan.levels)[r.level].floor_m - (r.sunk_m > 0 ? r.sunk_m : 0);
  const byRoom = new Map((plan.rooms ?? []).map((r) => [r.id, r]));
  const slotById = new Map((plan.slots ?? []).map((s) => [s.id, s]));
  const models = [], modelIx = new Map(), list = [], missing = new Set();
  // T-4075: a thing set on shelving stands on one of its boards: the highest board top at or
  // under the height the dressing asked (dress.mjs SHELF_ROWS_M), where it floated between them
  // owner 2026-12-19 (the beds "absurdly square"): a coverlet or blanket lies on the bed's
  // mattress, its top just over the mattress's as the bed is drawn (the model squashed to the
  // piece's height, or a generated bedstead's mattress companion), where it floated a fixed
  // 0.6 m up, over a squashed bed's mattress like a second one
  const onBed = (thing) => {
    const host = thing.on ? slotById.get(thing.on) : null;
    const hm = host ? modelFor(kit, host.piece, year, byRoom.get(host.room)?.kind) : null, hs = hm ? kit.models[hm.id] : null;
    if (!hs || hs.family !== 'bed') return null;
    const comp = hs.glb?.with ? kit.models[hs.glb.with] : null;
    if (hs.glb && !(comp?.params?.style === 'mattress')) return null;
    const p = (comp ?? hs).params ?? {}, Hn = hs.size[1];
    if (p.style === 'tick') return Hn * (host.height_m > 0 && hs.scale !== 'xz' ? host.height_m / Hn : 1) + 0.005;
    if (p.style === 'guard') return null;
    const top = (p.rail_h ?? 0.35) + (p.mattress ?? 0.18);
    const sy = !comp && host.height_m > 0 && hs.scale !== 'xz' ? host.height_m / Hn : 1;
    return top * sy + 0.005;
  };
  const onShelf = (thing, h) => {
    const host = thing.on ? slotById.get(thing.on) : null;
    const hm = host ? modelFor(kit, host.piece, year, byRoom.get(host.room)?.kind) : null, hs = hm ? kit.models[hm.id] : null;
    if (!hs || hs.family !== 'shelving' || !(thing.base_m > 0) || !(thing.base_m < (host.height_m ?? Infinity) - 0.1)) return null;
    const n = hs.params?.shelves ?? 4, foot = hs.params?.foot ?? 0.08, Hn = hs.size[1];
    const sy = host.height_m > 0 ? host.height_m / Hn : 1;
    const tops = [];
    for (let k = 0; k < n; k++) tops.push((foot + k * (Hn - foot - 0.03) / Math.max(1, n - 1) + 0.022) * sy);
    const ok = tops.filter((y, k) => y <= thing.base_m + 0.05 && (k === n - 1 || y + h <= tops[k + 1] - 0.022 * sy));
    return ok.length ? ok[ok.length - 1] : null;
  };
  const hotel = year === 1871 && plan.rooms?.some(r => r.kind === 'hotel_lobby');
  const flats = new Map(), contacts = [];
  const hung = new Map();   // how many patterned pieces of a kind so far: a building's printed sheets take turns
  const take = (thing, layer) => {
    const r = byRoom.get(thing.room);
    // T-4089: a hotel's guest chamber takes the house's own furniture where the kit has it
    const m = modelFor(kit, thing.piece, year, r?.kind === 'chamber' && r.id?.startsWith('guest_') ? 'hotel_chamber' : r?.kind);
    if (!m) { missing.add(thing.piece); return; }
    if (!modelIx.has(m.id)) { modelIx.set(m.id, models.length); models.push(m.id); }
    const spec = kit.models[m.id], [nw, nh, nd] = spec.size;
    const floor = Number.isFinite(thing.floor_m) ? thing.floor_m : floorOf(r);
    const flat = spec.family === 'flat';
    let y = floor + (thing.base_m ?? thing.mount_m ?? 0);
    if (flat) {
      // T-4075: two flat pieces of a room that overlap (a path worn from the door over a scuffed
      // threshold) lie a step apart, never in one plane, where they flicker
      const key = `${thing.room}|${layer === 'wear' ? 'wear' : 'textile'}`, k = flats.get(key) ?? 0;
      flats.set(key, k + 1);
      y = floor + (layer === 'wear' ? LIFT.wear : LIFT.textile) + (k % 3) * LIFT.step + (thing.base_m ?? 0);
    }
    const w = thing.footprint[0], d = thing.footprint[1];
    const h = spec.scale === 'xz' || flat ? nh : (thing.height_m > 0 ? thing.height_m : nh);
    if (!flat && layer !== 'furniture') { const board = onShelf(thing, h); if (board !== null) y = floor + board; }
    if (thing.place === 'cover') { const top = onBed(thing); if (top !== null) y = floor + top; }
    // The authored tables name their raised service <table id>_dishes. The dressing
    // names its host directly and sets the service at the bare top, below the cloth.
    const host = hotel && m.id === 'hotel_dishes' && r.kind === 'hotel_dining'
      && slotById.get(thing.on ?? (thing.id?.endsWith('_dishes') ? thing.id.slice(0, -7) : null));
    const served = host?.piece === 'dining_table' && host.room === thing.room;
    if (served) y = (host.floor_m ?? floorOf(r)) + host.height_m + LINEN_HEIGHT_M;
    const sx = w / nw, sy = nh > 0 ? h / nh : 1, sz = d / nd;
    const a = (thing.facing_deg ?? 0) * Math.PI / 180, n = [Math.cos(a), Math.sin(a)], u = [n[1], -n[0]];
    // columns: model x -> u, y -> up, z -> n (the front faces n), scaled; then the place
    const M = [u[0] * sx, 0, u[1] * sx, 0, 0, sy, 0, 0, n[0] * sz, 0, n[1] * sz, 0, thing.at[0], y, thing.at[1], 1];
    const patch = PATCH_OF[m.id];
    if (patch === 'wear') contacts.push({ room: rooms.get(thing.room), owner: -1, mask: CONTACT_MASK.wear, shape: CONTACT_SHAPE.solid,
      matrix: [u[0] * w * 1.3, 0, u[1] * w * 1.3, 0, 0, 1, 0, 0, n[0] * d * 1.3, 0, n[1] * d * 1.3, 0, thing.at[0], y, thing.at[1], 1] });
    else if (patch === 'soot') contacts.push({ room: rooms.get(thing.room), owner: -1, mask: CONTACT_MASK.soot, shape: CONTACT_SHAPE.solid,
      matrix: [u[0] * w, 0, u[1] * w, 0, n[0], 0, n[1], 0, 0, -h, 0, 0, thing.at[0], y + h / 2 + WEAR.soot_up_m, thing.at[1], 1] });
    let drawn = [0, 0];   // how much further the generated piece is moved than the procedural one
    if (!flat && r?.polygon) {
      const [mx, mz] = clearOfWalls(r.polygon, M, boundsOf(kit, m.id)); M[12] += mx; M[14] += mz;
      if (spec.glb?.size) drawn = clearOfWalls(r.polygon, M, drawnBoundsOf(spec, w, d, h), WALL_CLEAR.drawn_reach_m);
    }
    // T-4075: what stands on the floor leaves a soft dark patch under it (CONTACT), so it sits on
    // the boards rather than floating over them; what hangs on a wall or stands on a shelf, none
    if (served) {
      // The two compotes and two glasses of vessel(), transformed with their own
      // instance. Fade each patch by 1.6 foot radii, leaving the linen between clear.
      // All four disappear with the serving piece.
      const foot = (x, z, radius) => {
        const span = 3.2 * radius;
        contacts.push({ room: rooms.get(thing.room), owner: list.length, shape: CONTACT_SHAPE.vessel,
          matrix: [M[0] * span, 0, M[2] * span, 0, 0, 1, 0, 0, M[8] * span, 0, M[10] * span, 0,
            M[12] + M[0] * x + M[8] * z, y + LIFT.step, M[14] + M[2] * x + M[10] * z, 1] });
      };
      for (const side of [-1, 1]) {
        foot(side * nw / 4, 0, Math.min(nw / 2, nd) * 0.42 * PROFILES.compote[0][0]);
        foot(0, side * (nd / 2 - GOBLET.r - 0.003), GOBLET.r * PROFILES.goblet[0][0]);
      }
    } else if (!flat && !patch && y === floor && !(thing.base_m > 0) && !(thing.mount_m > 0) && w > 0 && d > 0) {
      const gw = w + 2 * CONTACT.grow_m, gd = d + 2 * CONTACT.grow_m;
      const shape = spec.family === 'chair' ? CONTACT_SHAPE.chair
        : spec.family === 'table' && !spec.params?.round && !['trestle', 'pedestal'].includes(spec.params?.legs)
          ? CONTACT_SHAPE.table : CONTACT_SHAPE.solid;
      contacts.push({ room: rooms.get(thing.room), owner: list.length, mask: CONTACT_MASK.solid, shape,
        matrix: [u[0] * gw, 0, u[1] * gw, 0, 0, 1, 0, 0, n[0] * gd, 0, n[1] * gd, 0, thing.at[0], floor + CONTACT.lift_m, thing.at[1], 1] });
    }
    // T-4581: a kind whose entry names a pattern is drawn with it, in its room's colour scheme
    const cloth = m.entry?.pattern ? clothOf(m.entry.pattern, { building: plan.building ?? '', room: thing.room ?? '', at: thing.at, year, nth: hung.get(thing.piece) ?? 0 }) : null;
    if (cloth) hung.set(thing.piece, (hung.get(thing.piece) ?? 0) + 1);
    list.push({ model: modelIx.get(m.id), room: rooms.get(thing.room), matrix: M, drawn, kind: thing.piece, entry: m.entry, cloth,
      centre: [thing.at[0], y + Math.max(h, 0.02) / 2, thing.at[1]], radius: Math.hypot(w, Math.max(h, 0.02), d) / 2,
      small: layer === 'small' || layer === 'wall' ? 1 : 0 });
  };
  for (const s of plan.slots ?? []) take(s, 'furniture');
  for (const f of plan.fittings ?? []) take(f, f.layer);
  const instances = {
    model: Uint16Array.from(list, (x) => x.model),
    room: Uint16Array.from(list, (x) => x.room ?? 0xffff),
    matrix: new Float32Array(list.length * 16),
    drawn: Float32Array.from(list.flatMap((x) => x.drawn)),
    centre: new Float32Array(list.length * 3),
    radius: Float32Array.from(list, (x) => x.radius),
    small: Uint8Array.from(list, (x) => x.small),
    kind: list.map((x) => x.kind),
  };
  list.forEach((x, i) => { instances.matrix.set(x.matrix, i * 16); instances.centre.set(x.centre, i * 3); });
  // Reuse the walk's signed flight direction. The well can be longer than the steps.
  // Local +z runs uphill, so the plane's high-v edge is on the lower landing.
  if (hotel) for (const { id, below, profile, y0 } of flights) {
    const stair = plan.stairs.find(s => s.id === id);
    const { alongX, dir, foot, risers, tread } = profile;
    const run = (risers - 1) * tread, across = stair.polygon.map(p => p[alongX ? 1 : 0]);
    // The Palmer guest stair runs flush against the reception room's outside wall.
    const wall = byRoom.get(below).polygon.map(p => p[alongX ? 1 : 0]);
    const lo = Math.max(Math.min(...wall), Math.min(...across) - CONTACT.grow_m);
    const hi = Math.min(Math.max(...wall), Math.max(...across) + CONTACT.grow_m);
    const mid = (lo + hi) / 2, width = hi - lo, depth = run + 0.5;
    const dx = alongX ? dir : 0, dz = alongX ? 0 : dir, centre = foot + dir * run / 2;
    contacts.push({ room: rooms.get(below), owner: -1, shape: CONTACT_SHAPE.stair,
      matrix: [dz * width, 0, -dx * width, 0, 0, 1, 0, 0, dx * depth, 0, dz * depth, 0,
        alongX ? centre : mid, y0 + CONTACT.lift_m, alongX ? mid : centre, 1] });
  }
  const contact = { room: Uint16Array.from(contacts, (x) => x.room ?? 0xffff), matrix: new Float32Array(contacts.length * 16) };
  if (hotel) {
    contact.shape = Uint8Array.from(contacts, x => x.shape);
    contact.owner = Int32Array.from(contacts, x => x.owner);
  } else contact.mask = Uint8Array.from(contacts, x => x.mask);
  contacts.forEach((x, i) => contact.matrix.set(x.matrix, i * 16));
  const draws = [];
  models.forEach((id, mi) => {
    if (PATCH_OF[id]) return;
    for (const [cls, roles] of classesOf(kit, id)) {
      const ix = [], tints = [];
      list.forEach((x, i) => {
        if (x.model !== mi) return;
        ix.push(i);
        tints.push(...tintOf(kit, id, cls, roles, x.entry));
      });
      const draw = { model: id, cls, stand_in: cls === STAND_IN, instances: Uint32Array.from(ix), tints: new Float32Array(tints) };
      // T-4581: the patterned pieces of a stand-in draw: each instance's [layer, scheme] (layer -1:
      // drawn as before) and the tints the pattern is drawn with (the role's own colour taken out,
      // so the linen scan shows at its own mean under the pattern's inks), used when the page has
      // the patterns; until then `tints` draws every piece in its kind's flat colour
      if (cls === STAND_IN && ix.some((i) => list[i].cloth)) {
        const own = partMaterial(kit, id, roles[0]);
        const flat = (own?.colour ?? [1, 1, 1]).map((c) => 1 / Math.max(1e-3, lin(c)));
        draw.cloth = new Float32Array(ix.length * 2);
        draw.ctints = new Float32Array(draw.tints);
        ix.forEach((i, j) => {
          const c = list[i].cloth;
          draw.cloth[j * 2] = c ? c.layer : -1;
          draw.cloth[j * 2 + 1] = c ? c.scheme : 0;
          if (c) draw.ctints.set(flat, j * 3);
        });
      }
      // a generated piece's own instance colours (furniture-draw.mjs draws them on its region, not
      // the procedural fallback's): 1 unless the kind's entry re-colours the region's role
      if (kit.models[id]?.glb?.regions?.length) draw.gtints = Float32Array.from(ix.flatMap((i) => regionTintOf(kit, id, list[i].entry)));
      draws.push(draw);
    }
  });
  return { year, models, draws, instances, contact, missing: [...missing] };
}

/**
 * The draws to make for a set of rooms in view (plan.rooms indices), seen from `eye` ([x, y, z]),
 * when `allowance` draws are left for the furniture under the interior's draw ceiling (T-4056: the
 * phone's 60 less the rooms' own). Every draw with an instance in view is made while they fit;
 * past the allowance, a draw whose instances in view all look smallest from the eye (the
 * greatest of radius over distance) is left out first, so what goes is a far shelf's goods, not
 * a near counter. Answers { show: [draw indices], dropped: [draw indices], wanted (the draws in
 * view before any is left out) }.
 */
export function drawsInView(inst, rooms, eye, allowance = Infinity, focus = null) {
  // `focus`: the eye's room (an index), or a Set of rooms that are one space with it (a hall and
  // the circles over it, T-4086's opera house): their pieces are kept before those beyond
  const isFocus = focus instanceof Set ? (r) => focus.has(r) : (r) => r === focus;
  const seen = [];
  inst.draws.forEach((d, k) => {
    // In a hotel lobby the eye can see into several shops. Keep the
    // stock here before the larger pieces beyond the open doors.
    let size = 0, local = false;
    for (const i of d.instances) {
      if (!rooms.has(inst.instances.room[i])) continue;
      if (isFocus(inst.instances.room[i])) local = true;
      const c = inst.instances.centre, j = i * 3;
      const dist = eye ? Math.hypot(c[j] - eye[0], c[j + 1] - eye[1], c[j + 2] - eye[2]) : 1;
      size = Math.max(size, inst.instances.radius[i] / Math.max(0.5, dist));
    }
    if (size > 0) seen.push([k, size, local]);
  });
  if (seen.length <= allowance) return { show: seen.map(([k]) => k), dropped: [], wanted: seen.length };
  seen.sort((a, b) => b[2] - a[2] || b[1] - a[1] || a[0] - b[0]);
  const keep = Math.max(0, allowance);
  return { show: seen.slice(0, keep).map(([k]) => k).sort((a, b) => a - b), dropped: seen.slice(keep).map(([k]) => k), wanted: seen.length };
}

/**
 * What a set of rooms (plan.rooms indices) costs to draw: the instanced draws made (`show`, from
 * drawsInView, or every draw with an instance in the rooms) and their triangles. `built` is a Map
 * of built models (buildKit or the page's cache).
 */
export function costOf(inst, built, rooms, show = null) {
  let draws = 0, triangles = 0, instances = 0;
  const made = show ? new Set(show) : null;
  inst.draws.forEach((d, k) => {
    if (made && !made.has(k)) return;
    const t = built.get(d.model).parts.find((p) => p.cls === d.cls).index.length / 3;
    let n = 0;
    for (const i of d.instances) if (rooms.has(inst.instances.room[i])) n++;
    if (n) { draws++; triangles += n * t; instances += n; }
  });
  return { draws, triangles, instances };
}
