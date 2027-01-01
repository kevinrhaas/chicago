// T-4090. The Court House's Circuit Court room and the Chamber of Commerce's exchange hall.
// The Tribune (25 January 1853) gives the court room's dome: 40 feet across, rising to 35 feet
// over the floor, its base on 8 fancy iron columns, 78 moulded stucco panels and a light 10 feet
// across at the centre. Andreas (1885, vol. 2) gives the exchange hall's frescoes and its gallery
// across the south end. Mouldings, tints and the panels' layout are reconstruction; see
// L-1871-court-chamber-interiors-4090 in docs/LIBERTIES.md. Coordinates are civic-1871.mjs's.
//
// The court's fittings: the Tribune (24 February 1870) gives the Recorder's Court in the same
// building "the raised platform for the Judge, enclosure for the Clerk, jurors, attorneys,
// witnesses, etc."; the Circuit Court is fitted the same way. The exchange's quotation boards:
// Andreas (vol. 2, p. 343) names the Board of Trade's bulletin board, and (p. 358) the secretary
// proclaiming the markets from the hall's gallery. Their forms, sizes, panelling, walnut, slate
// and chalk are reconstructed (L-1871-civic-fittings-4090b).
import { painter } from './works-decor.mjs';
import { FINISH } from './finish.mjs';

const TAU = 2 * Math.PI;
const FT = 0.3048;
// The 1853 court room is 20 feet high in the clear; the dome springs from that ceiling.
export const COURT_DOME = { springs_m: 20 * FT + 0.2, crown_m: 35 * FT, radius_m: 20 * FT, light_m: 5 * FT, columns: 8 };
// Linear tints over the kit's white plaster.
const STUCCO = [250, 240, 222], SHADOW = [168, 156, 140], CREAM = [236, 214, 176];
const IRON = [58, 52, 46], BRONZE = [120, 84, 40], SKY = [205, 222, 238];
const OCHRE = [214, 160, 92], UMBER = [112, 70, 40], TERRA = [176, 92, 58], WHEAT = [232, 196, 120], SAGE = [120, 138, 108];
const WALNUT = [92, 60, 40], WALNUT_LIGHT = [132, 92, 62], BAIZE = [52, 84, 58], SLATE = [38, 42, 40], CHALK = [214, 212, 198];

/** The president's dais at the middle of the exchange hall's north end (Andreas), with its step. */
export function exchangeDais([x0, z0, x1]) {
  const cx = (x0 + x1) / 2;
  return { x0: cx - 4.0, x1: cx + 4.0, z0, z1: z0 + 3.6, h: 0.75, step: { x0: cx - 1.6, x1: cx + 1.6, z1: z0 + 4.2, h: 0.5 } };
}

/**
 * Where the Circuit Court's fittings stand in a court room of bounds [x0, z0, x1, z1]: the dais
 * and bench at the north end (z1), the step up at its west end (x1 side, toward the judges'
 * door), the clerk's enclosure below it, the witness stand west of that, the jury box against
 * the east wall (x0) by the north jury room's door, and the bar across the room with its gate.
 * civic-1871.mjs holds each footprint with a blocker; drawCivicDecor draws them.
 */
export function courtFittings([x0, z0, x1, z1]) {
  const cx = (x0 + x1) / 2;
  return {
    dais: { x0: cx - 2.775, x1: cx + 2.775, z0: z1 - 2.47, z1, h: 0.45 },
    step: { x0: cx + 2.775, x1: cx + 3.175, z0: z1 - 1.15, z1: z1 - 0.1, h: 0.22 },
    bench: { x0: cx - 2.2, x1: cx + 2.2, z0: z1 - 2.3, z1: z1 - 1.5, top: 1.55 },
    clerk: { x0: cx - 1.5, x1: cx + 1.5, z0: z1 - 3.9, z1: z1 - 2.47, h: 1.05 },
    witness: { x0: x1 - 2.75, x1: x1 - 1.55, z0: z1 - 4.45, z1: z1 - 3.25, h: 0.3 },
    jury: { x0, x1: x0 + 2.07, z0: z1 - 5.15, z1, rear: x0 + 0.97, step: 0.25 },
    bar: { z: z0 + 6.77, gate: [cx - 0.65, cx + 0.65] },
  };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const bounds = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])),
  Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];

/** Emit into the room's own batches so portal culling hides the ornament with its room. */
export function drawCivicDecor(B, plan, room, tags) {
  if (room.kind !== 'court_room' && room.kind !== 'exchange_hall') return;
  const y = plan.levels[room.level].floor_m - (room.sunk_m > 0 ? room.sunk_m : 0);
  // T-4895. Take the texture along and across each run of moulding in plan metres.
  // On the ceiling and the skylight one sheet spans the whole fan of triangles.
  // `smooth`: shade the facet with n itself, so the facets of one curved panel light as one
  // `round`: a unit normal a point, so the sides of a turned thing (a column) shade as its curve
  const face = (tint, pts, n, cls = 'lime_plaster', tag = tags.trim, smooth = false, round = null, chart = null) => {
    const [a, b, c] = pts;
    const u = unit(sub(b, a)), normal = unit(cross(u, sub(c, a))), v = unit(cross(normal, u));
    const uv = chart ?? (tag === tags.ceiling || tag === tags.glass
      ? pts.map(([x, , z]) => [x, z]) : pts.map(p => [dot(p, u), dot(p, v)]));
    const finish = tint === BRONZE ? FINISH.metal : tint === IRON ? FINISH.painted_iron : FINISH.plain;
    B.poly(cls, room.level, pts, uv, smooth ? unit(n) : dot(normal, n) < 0 ? normal.map((t) => -t) : normal, tag, tint, 0, finish, round);
  };
  const D = painter(B, room, tags, { timber: true });
  if (room.kind === 'court_room') {
    courtDome(face, room, y, tags);
    courtFurniture(D, room, y);
  } else {
    exchangeHall(face, plan, room, y, tags);
    exchangeBoards(D, plan, room, y);
    presidentsDais(D, room, y);
  }
}

/** A run of sunk panels on a face: `along` x or z, `at` the face's plane, `s` toward the viewer. */
function panels(D, along, at, s, a0, a1, h0, h1, n, tint = WALNUT_LIGHT) {
  const w = (a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const p0 = a0 + i * w + 0.07, p1 = a0 + (i + 1) * w - 0.07;
    if (along === 'x') D.box('grained_wood', tint, p0, h0 + 0.07, Math.min(at, at + s * 0.03), p1, h1 - 0.07, Math.max(at, at + s * 0.03));
    else D.box('grained_wood', tint, Math.min(at, at + s * 0.03), h0 + 0.07, p0, Math.max(at, at + s * 0.03), h1 - 0.07, p1);
  }
}

/** A balustered rail between (a, z) and (b, z) along x, or along z at x when `alongZ`. */
function rail(D, a, b, c, y, h, alongZ = false, step = 0.2) {
  const B = (u0, y0, u1, y1, d) => (alongZ ? D.box('grained_wood', WALNUT, c - d, y0, u0, c + d, y1, u1) : D.box('grained_wood', WALNUT, u0, y0, c - d, u1, y1, c + d));
  B(a, y, b, y + 0.1, 0.13);                 // the plinth
  B(a, y + h - 0.07, b, y + h, 0.08);        // the rail
  for (let u = a + step / 2; u < b - 0.05; u += step) D.cyl('grained_wood', WALNUT_LIGHT, 'y', alongZ ? [c, u] : [u, c], 0.028, y + 0.1, y + h - 0.07, 6, false);
  for (const u of [a, b]) B(u - 0.06, y, u + 0.06, y + h + 0.08, 0.06);   // the posts
}

/** The Circuit Court's dais and bench, the clerk's and witness's enclosures, the jury box and the bar. */
function courtFurniture(D, room, y) {
  const [x0, z0, x1, z1] = bounds(room.polygon);
  const K = courtFittings([x0, z0, x1, z1]);
  const { dais, step, bench, clerk, witness, jury, bar } = K;
  const yd = y + dais.h;
  // the dais, its front panelled, a moulded nosing, and its step at the west end
  D.box('grained_wood', WALNUT, dais.x0, y, dais.z0, dais.x1, yd, dais.z1);
  panels(D, 'x', dais.z0, -1, dais.x0, dais.x1, y, yd, 6);
  D.box('grained_wood', WALNUT_LIGHT, dais.x0 - 0.03, yd - 0.04, dais.z0 - 0.04, dais.x1 + 0.03, yd, dais.z1);
  D.box('grained_wood', WALNUT, step.x0, y, step.z0, step.x1, y + step.h, step.z1);
  // the bench: a high panelled front on the dais, its ends, a desk top over green baize
  const bt = y + bench.top;
  D.box('grained_wood', WALNUT, bench.x0, yd, bench.z0, bench.x1, bt - 0.06, bench.z0 + 0.08);
  panels(D, 'x', bench.z0, -1, bench.x0, bench.x1, yd, bt - 0.1, 5);
  for (const x of [bench.x0, bench.x1 - 0.08]) D.box('grained_wood', WALNUT, x, yd, bench.z0, x + 0.08, bt - 0.06, bench.z1);
  D.box('grained_wood', WALNUT, bench.x0 - 0.06, bt - 0.06, bench.z0 - 0.08, bench.x1 + 0.06, bt, bench.z1);
  D.box('lime_plaster', BAIZE, bench.x0 + 0.1, bt, bench.z0 + 0.1, bench.x1 - 0.1, bt + 0.006, bench.z1 - 0.06);
  D.box('grained_wood', WALNUT, bench.x0 + 0.08, yd + 0.72, bench.z0 + 0.08, bench.x1 - 0.08, yd + 0.76, bench.z1);   // the knee shelf
  // the panelled back against the north wall, with a cornice over it
  const bx0 = dais.x0 + 0.6, bx1 = dais.x1 - 0.6, wz = z1 - 0.06, top = yd + 3.4;
  D.box('grained_wood', WALNUT, bx0, yd, wz, bx1, top, z1);
  panels(D, 'x', wz, -1, bx0, bx1, yd + 0.9, top - 0.3, 3, [150, 104, 70]);
  D.box('grained_wood', WALNUT_LIGHT, bx0, yd + 0.8, wz - 0.05, bx1, yd + 0.86, wz);   // the chair rail
  D.box('grained_wood', WALNUT_LIGHT, bx0 - 0.12, top, wz - 0.22, bx1 + 0.12, top + 0.12, z1, true);
  D.box('grained_wood', WALNUT, bx0 - 0.18, top + 0.12, wz - 0.3, bx1 + 0.18, top + 0.24, z1, true);
  // the clerk's enclosure: a panelled front and sides up to the dais
  D.box('grained_wood', WALNUT, clerk.x0, y, clerk.z0, clerk.x1, y + clerk.h, clerk.z0 + 0.06);
  panels(D, 'x', clerk.z0, -1, clerk.x0, clerk.x1, y, y + clerk.h, 3);
  D.box('grained_wood', WALNUT_LIGHT, clerk.x0 - 0.04, y + clerk.h, clerk.z0 - 0.05, clerk.x1 + 0.04, y + clerk.h + 0.04, clerk.z0 + 0.1);
  for (const x of [clerk.x0, clerk.x1 - 0.06]) D.box('grained_wood', WALNUT, x, y, clerk.z0, x + 0.06, y + clerk.h, clerk.z1);
  // the witness stand: a low platform and a rail round three sides, open to the bench
  const yw = y + witness.h;
  D.box('grained_wood', WALNUT, witness.x0, y, witness.z0, witness.x1, yw, witness.z1);
  rail(D, witness.x0, witness.x1, witness.z0 + 0.05, yw, 0.9, false, 0.18);
  rail(D, witness.z0, witness.z1, witness.x0 + 0.05, yw, 0.9, true, 0.18);
  rail(D, witness.z0, witness.z1, witness.x1 - 0.05, yw, 0.9, true, 0.18);
  // the jury box: the back row's step, a panelled front with its rail and the return to the wall
  D.box('grained_wood', WALNUT, jury.x0, y, jury.z0, jury.rear, y + jury.step, jury.z1);
  const jx = jury.x1 - 0.06;
  D.box('grained_wood', WALNUT, jx, y, jury.z0, jury.x1, y + 0.95, jury.z1);
  panels(D, 'z', jury.x1, 1, jury.z0, jury.z1, y, y + 0.95, 6);
  D.box('grained_wood', WALNUT_LIGHT, jx - 0.05, y + 0.95, jury.z0 - 0.04, jury.x1 + 0.05, y + 0.99, jury.z1);
  D.box('grained_wood', WALNUT, jury.x0, y, jury.z0, jury.x1, y + 0.95, jury.z0 + 0.06);
  panels(D, 'x', jury.z0, -1, jury.x0, jury.x1, y, y + 0.95, 2);
  D.box('grained_wood', WALNUT_LIGHT, jury.x0, y + 0.95, jury.z0 - 0.05, jury.x1 + 0.05, y + 0.99, jury.z0 + 0.1);
  // the bar across the room, its gate standing open in the middle
  rail(D, x0, bar.gate[0], bar.z, y, 0.95);
  rail(D, bar.gate[1], x1, bar.z, y, 0.95);
}

/** The dais: a panelled walnut platform against the north wall, a moulded nosing and its step. */
function presidentsDais(D, room, y) {
  const d = exchangeDais(bounds(room.polygon)), yd = y + d.h;
  D.box('grained_wood', WALNUT, d.x0, y, d.z0, d.x1, yd, d.z1);
  panels(D, 'x', d.z1, 1, d.x0, d.x1, y, yd, 8);
  for (const x of [d.x0, d.x1]) panels(D, 'z', x, x < 0 ? -1 : 1, d.z0 + 0.3, d.z1, y, yd, 3);
  D.box('grained_wood', WALNUT_LIGHT, d.x0 - 0.04, yd - 0.05, d.z0, d.x1 + 0.04, yd, d.z1 + 0.05);
  // two steps up the front, and a balustered rail along the dais's front either side of them
  const half = (d.step.z1 - d.z1) / 2;
  D.box('grained_wood', WALNUT, d.step.x0, y, d.z1, d.step.x1, y + d.step.h / 2, d.step.z1);
  D.box('grained_wood', WALNUT, d.step.x0, y, d.z1, d.step.x1, y + d.step.h, d.z1 + half);
  rail(D, d.x0 + 0.1, d.step.x0, d.z1 - 0.12, yd, 0.9);
  rail(D, d.step.x1, d.x1 - 0.1, d.z1 - 0.12, yd, 0.9);
}

/**
 * The quotation boards: two framed blackboards on the south wall under the gallery, either side
 * of the archway, each with a painted head board, ruled columns and rows of chalked figures, and
 * a chalk ledge. The figures are marks, not legible numbers.
 */
function exchangeBoards(D, plan, room, y) {
  const [, , , z1] = bounds(room.polygon);
  const wz = z1 - 0.05;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [a, b] of [[3.8, 12.6], [-8.8, -3.8]]) {
    const y0 = y + 1.25, y1 = y + 4.3, head = y1 + 0.5;
    D.box('grained_wood', WALNUT, a - 0.1, y0 - 0.1, wz - 0.05, b + 0.1, head + 0.1, z1);              // the frame
    D.box('lime_plaster', SLATE, a, y0, wz - 0.07, b, y1, wz - 0.05);                               // the slate
    D.box('lime_plaster', OCHRE, a, y1 + 0.06, wz - 0.07, b, head, wz - 0.05);                       // the head board
    D.box('lime_plaster', UMBER, a + 0.15, y1 + 0.18, wz - 0.075, b - 0.15, head - 0.12, wz - 0.07);
    D.box('grained_wood', WALNUT, a - 0.1, y0 - 0.12, wz - 0.16, b + 0.1, y0 - 0.06, wz - 0.05);      // the chalk ledge
    const cols = Math.max(2, Math.round((b - a) / 1.45)), cw = (b - a) / cols, rows = 9, rh = (y1 - y0 - 0.3) / rows;
    const ink = (u0, v0, u1, v1, tint = CHALK) => D.box('lime_plaster', tint, u0, v0, wz - 0.075, u1, v1, wz - 0.07);
    for (let i = 1; i < cols; i++) ink(a + i * cw - 0.008, y0 + 0.05, a + i * cw + 0.008, y1 - 0.05);
    ink(a + 0.05, y1 - 0.3, b - 0.05, y1 - 0.284);
    for (let j = 0; j < rows; j++) {
      const v = y1 - 0.3 - (j + 0.5) * rh;
      for (let i = 0; i < cols; i++) {
        if (rnd() < 0.18) continue;            // a column not yet chalked in that row
        let u = a + i * cw + 0.14;
        const k = 2 + Math.floor(rnd() * 3);
        for (let m = 0; m < k && u < a + (i + 1) * cw - 0.2; m++) {
          const w = 0.05 + rnd() * 0.09;
          // A broad stroke leaves a denser mark. Keep the ruled lines at full strength.
          const pressure = 0.62 + 0.38 * (w - 0.05) / 0.09;
          ink(u, v - 0.06, u + w, v + 0.06, CHALK.map(c => Math.round(c * pressure)));
          u += w + 0.04;
        }
      }
    }
  }
}

function courtDome(face, room, y, tags) {
  const [x0, z0, x1, z1] = bounds(room.polygon);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const { springs_m, crown_m, radius_m: R, light_m, columns } = COURT_DOME;
  const ys = y + springs_m, rise = crown_m - springs_m;
  // The flat ceiling round the dome: a fan from the dome's rim to the walls, with the corners
  // as their own rays so every quad stays on one wall's side.
  const rays = [];
  const N = 48;
  for (let i = 0; i < N; i++) rays.push(TAU * i / N);
  for (const [x, z] of [[x1, z1], [x0, z1], [x0, z0], [x1, z0]]) rays.push(Math.atan2(z - cz, x - cx));
  rays.sort((a, b) => a - b);
  const toWall = (t) => {
    const dx = Math.cos(t), dz = Math.sin(t);
    const s = Math.min(dx ? ((dx > 0 ? x1 : x0) - cx) / dx : Infinity, dz ? ((dz > 0 ? z1 : z0) - cz) / dz : Infinity);
    return [cx + dx * s, cz + dz * s];
  };
  const rim = (t, r = R) => [cx + r * Math.cos(t), cz + r * Math.sin(t)];
  const down = [0, -1, 0];
  for (let i = 0; i < rays.length; i++) {
    const a = rays[i], b = rays[(i + 1) % rays.length] + (i + 1 === rays.length ? TAU : 0);
    if (b - a < 1e-6) continue;
    const [p, q, s, t] = [rim(a), toWall(a), toWall(b), rim(b)];
    face(STUCCO, [p, q, s, t].map(([x, z]) => [x, ys, z]), down, 'lime_plaster', tags.ceiling);
  }
  // a moulded ring at the dome's base, stepping down to a bed under the ceiling
  const ring = (r0, r1, h0, h1, tint, n = 64) => {
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n, b = TAU * (i + 1) / n, m = (a + b) / 2;
      const P = (t, r, h) => { const [x, z] = rim(t, r); return [x, h, z]; };
      const pts = [P(a, r0, h0), P(b, r0, h0), P(b, r1, h1), P(a, r1, h1)];
      // faces the room: inward and down
      const inward = [-Math.cos(m), 0, -Math.sin(m)];
      face(tint, pts, Math.abs(h1 - h0) < 1e-6 ? down : inward);
    }
  };
  ring(R, R - 0.12, ys, ys - 0.05, CREAM);
  ring(R - 0.12, R - 0.12, ys - 0.05, ys - 0.28, STUCCO);
  ring(R - 0.12, R - 0.26, ys - 0.28, ys - 0.34, SHADOW);
  // The dome: a spherical cap from the rim to the light. 78 panels as six rings of thirteen,
  // each a sunk field framed by its ribs.
  const rho = (R * R + rise * rise) / (2 * rise), cy = y + crown_m - rho;
  const phiOf = (r) => Math.asin(Math.min(1, r / rho));
  const at = (phi, t, k = 0) => {
    const s = rho - k;
    return [cx + s * Math.sin(phi) * Math.cos(t), cy + s * Math.cos(phi), cz + s * Math.sin(phi) * Math.sin(t)];
  };
  const inside = (phi, t) => [-Math.sin(phi) * Math.cos(t), -Math.cos(phi), -Math.sin(phi) * Math.sin(t)];
  const pBase = phiOf(R), pLight = phiOf(light_m + 0.35), rings = 6, cols = 13;
  // Measure down the cap by arc length, giving adjoining pieces the same
  // stucco at their shared edge, including where the last sector meets the first.
  const stucco = (phi, t) => [rho * phi * Math.cos(t), rho * phi * Math.sin(t)];
  // split along the ring so neighbouring rings' chords meet with no sliver between them
  const quad = (tint, pa, pb, ta, tb, k = 0) => {
    const n = Math.max(1, Math.ceil((tb - ta) / (TAU / 104)));
    for (let i = 0; i < n; i++) {
      const a = ta + (tb - ta) * i / n, b = ta + (tb - ta) * (i + 1) / n;
      face(tint, [at(pa, a, k), at(pa, b, k), at(pb, b, k), at(pb, a, k)], inside((pa + pb) / 2, (ta + tb) / 2), 'lime_plaster', tags.trim, true, null,
        [stucco(pa, a), stucco(pa, b), stucco(pb, b), stucco(pb, a)]);
    }
  };
  for (let j = 0; j < rings; j++) {
    const pa = pBase - (pBase - pLight) * j / rings, pb = pBase - (pBase - pLight) * (j + 1) / rings;
    const dp = (pa - pb) * 0.16;
    for (let i = 0; i < cols; i++) {
      // the panels of each ring sit over the joints of the ring below
      const ta = TAU * (i + (j % 2) / 2) / cols, tb = TAU * (i + 1 + (j % 2) / 2) / cols, dt = (tb - ta) * 0.14;
      // the field, then its frame of ribs laid over it, standing a little proud, and a shadow
      // line inside the ribs where the field drops back
      quad(j % 2 ? STUCCO : CREAM, pa, pb, ta, tb, 0);
      // The facets of the field cut up to 23 mm inside the sphere. Keep
      // these strips clear of them but behind the 30 mm ribs.
      quad(SHADOW, pa - dp, pa - dp * 1.35, ta + dt, tb - dt, 0.025);
      quad(SHADOW, pb + dp * 1.35, pb + dp, ta + dt, tb - dt, 0.025);
      const rib = j % 2 ? CREAM : STUCCO;
      quad(rib, pa, pa - dp, ta, tb, 0.03);
      quad(rib, pb + dp, pb, ta, tb, 0.03);
      quad(rib, pa - dp, pb + dp, ta, ta + dt, 0.03);
      quad(rib, pa - dp, pb + dp, tb - dt, tb, 0.03);
    }
  }
  // the light's frame and its sash
  for (let i = 0; i < 32; i++) {
    const ta = TAU * i / 32, tb = TAU * (i + 1) / 32;
    quad(BRONZE, pLight, phiOf(light_m), ta, tb);
  }
  const top = at(phiOf(light_m), 0)[1];
  for (let i = 0; i < 24; i++) {
    const ta = TAU * i / 24, tb = TAU * (i + 1) / 24;
    const [ax, az] = rim(ta, light_m), [bx, bz] = rim(tb, light_m);
    face(SKY, [[cx, top + 0.02, cz], [ax, top, az], [bx, top, bz]], down, 'glass', tags.glass);
    // the sash bars, eight to the circle
    if (i % 3 === 0) {
      const w = 0.03, nx = -Math.sin(ta) * w, nz = Math.cos(ta) * w;
      face(BRONZE, [[cx + nx, top - 0.01, cz + nz], [ax + nx, top - 0.02, az + nz], [ax - nx, top - 0.02, az - nz], [cx - nx, top - 0.01, cz - nz]], down);
    }
  }
  // Eight fancy iron columns under the dome's base: a moulded base, a fluted shaft and a capital.
  for (let k = 0; k < columns; k++) {
    const t = TAU * (k + 0.5) / columns;
    const [px, pz] = rim(t, R - 0.19);
    const band = springs_m * 0.36;
    const section = [[0, 0.17, IRON], [0.16, 0.17, IRON], [0.22, 0.12, BRONZE], [0.36, 0.09, IRON],
      [band, 0.085, IRON], [band + 0.04, 0.11, BRONZE], [band + 0.14, 0.11, BRONZE], [band + 0.18, 0.085, IRON],
      [springs_m - 0.62, 0.075, IRON], [springs_m - 0.55, 0.11, BRONZE], [springs_m - 0.36, 0.18, BRONZE], [springs_m - 0.34, 0.18, IRON]];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n, b = TAU * (i + 1) / n, m = (a + b) / 2;
      const P = (ang, r, h) => [px + r * Math.cos(ang), y + h, pz + r * Math.sin(ang)];
      for (let s = 1; s < section.length; s++) {
        const [h0, r0] = section[s - 1], [h1, r1, tint] = section[s];
        // the turned section's own normal at each corner: the column shades round, its mouldings keep their edges
        const turned = (ang) => unit([(h1 - h0) * Math.cos(ang), r0 - r1, (h1 - h0) * Math.sin(ang)]);
        face(tint, [P(a, r0, h0), P(b, r0, h0), P(b, r1, h1), P(a, r1, h1)], [Math.cos(m), (r0 - r1), Math.sin(m)], 'lime_plaster', tags.trim, false,
          [turned(a), turned(b), turned(b), turned(a)]);
      }
      // the abacus' top meets the ceiling's bed mould
      face(IRON, [P(a, 0.18, springs_m - 0.34), P(b, 0.18, springs_m - 0.34), [px, y + springs_m - 0.34, pz]], [0, 1, 0]);
    }
  }
}

function exchangeHall(face, plan, room, y, tags) {
  // Andreas: "frescoes ... emblematic of the commerce of the city". Their subjects are not
  // described: a frieze of wheat-gold and terra cotta panels between bands, over a dado line,
  // and a coffered ceiling, all as reconstruction.
  const [x0, z0, x1, z1] = bounds(room.polygon);
  const top = y + room.ceiling.height_m;
  const wall = (x, z, dx, dz, len, n) => {
    // a strip on the wall from (x, z) along (dx, dz), inset by `d`, facing n
    return (h0, h1, tint, d, from = 0, to = len) => {
      const p = (s, h) => [x + dx * s + n[0] * d, y + h, z + dz * s + n[2] * d];
      face(tint, [p(from, h0), p(to, h0), p(to, h1), p(from, h1)], n);
    };
  };
  const walls = [
    [x0, z0, 0, 1, z1 - z0, [1, 0, 0]],
    [x1, z0, 0, 1, z1 - z0, [-1, 0, 0]],
    [x0, z0, 1, 0, x1 - x0, [0, 0, 1]],
  ];
  const H = room.ceiling.height_m;
  for (const [x, z, dx, dz, len, n] of walls) {
    const strip = wall(x, z, dx, dz, len, n);
    // dado rail, the frieze's bands and its panels
    strip(1.05, 1.17, UMBER, 0.02);
    strip(H - 3.4, H - 3.25, OCHRE, 0.02);
    strip(H - 0.9, H - 0.75, OCHRE, 0.02);
    const bays = Math.max(1, Math.round(len / 4.5)), w = len / bays;
    for (let i = 0; i < bays; i++) {
      const s0 = i * w + 0.35, s1 = (i + 1) * w - 0.35;
      strip(H - 3.15, H - 1.0, i % 2 ? TERRA : WHEAT, 0.025, s0, s1);
      strip(H - 2.75, H - 1.4, i % 2 ? WHEAT : SAGE, 0.03, s0 + 0.5, s1 - 0.5);
    }
    strip(H - 0.75, H - 0.02, CREAM, 0.03);
  }
  // coffers: crossed beams under the flat ceiling, on a grid of about 4.3 m
  const nx = Math.max(1, Math.round((x1 - x0) / 4.3)), nz = Math.max(1, Math.round((z1 - z0) / 4.3));
  const beam = 0.36, drop = 0.42, down = [0, -1, 0];
  for (let i = 1; i < nx; i++) {
    const x = x0 + (x1 - x0) * i / nx;
    face(CREAM, [[x - beam / 2, top - drop, z0], [x + beam / 2, top - drop, z0], [x + beam / 2, top - drop, z1], [x - beam / 2, top - drop, z1]], down);
    for (const s of [-1, 1]) face(STUCCO, [[x + s * beam / 2, top - drop, z0], [x + s * beam / 2, top - drop, z1], [x + s * beam / 2, top - 0.01, z1], [x + s * beam / 2, top - 0.01, z0]], [s, 0, 0]);
  }
  for (let j = 1; j < nz; j++) {
    const z = z0 + (z1 - z0) * j / nz;
    face(CREAM, [[x0, top - drop, z - beam / 2], [x1, top - drop, z - beam / 2], [x1, top - drop, z + beam / 2], [x0, top - drop, z + beam / 2]], down);
    for (const s of [-1, 1]) face(STUCCO, [[x0, top - drop, z + s * beam / 2], [x1, top - drop, z + s * beam / 2], [x1, top - 0.01, z + s * beam / 2], [x0, top - 0.01, z + s * beam / 2]], [0, 0, s]);
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = x0 + (x1 - x0) * i / nx + 0.55, b = x0 + (x1 - x0) * (i + 1) / nx - 0.55;
    const c = z0 + (z1 - z0) * j / nz + 0.55, d = z0 + (z1 - z0) * (j + 1) / nz - 0.55;
    face((i + j) % 2 ? OCHRE : WHEAT, [[a, top - 0.02, c], [b, top - 0.02, c], [b, top - 0.02, d], [a, top - 0.02, d]], down);
  }
  // the gallery's front over the void, panelled like a balcony
  for (const p of plan.portals) {
    if (p.kind !== 'void' || !p.rooms.includes(room.id)) continue;
    const other = plan.rooms.find((r) => r.id !== room.id && p.rooms.includes(r.id));
    const floor = plan.levels[other.level].floor_m;
    const [[ax, az], [bx, bz]] = p.edge, len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    // toward the hall: the side of the edge the hall's centre lies on
    const mx = (x0 + x1) / 2 - ax, mz = (z0 + z1) / 2 - az;
    const sgn = Math.sign(-dz * mx + dx * mz) || 1, n = [-dz * sgn, 0, dx * sgn];
    const P = (s, h, d) => [ax + dx * s + n[0] * d, floor + h, az + dz * s + n[2] * d];
    const strip = (h0, h1, tint, d, s0 = 0, s1 = len) => face(tint, [P(s0, h0, d), P(s1, h0, d), P(s1, h1, d), P(s0, h1, d)], n);
    strip(-0.55, 1.0, CREAM, 0.08);
    strip(0.92, 1.06, OCHRE, 0.12);
    strip(-0.55, -0.4, OCHRE, 0.12);
    const bays = Math.round(len / 1.6);
    for (let i = 0; i < bays; i++) strip(0.0, 0.78, i % 2 ? TERRA : WHEAT, 0.11, i * len / bays + 0.18, (i + 1) * len / bays - 0.18);
    face(UMBER, [P(0, 1.06, 0), P(len, 1.06, 0), P(len, 1.06, 0.12), P(0, 1.06, 0.12)], [0, 1, 0]);
    face(CREAM, [P(0, -0.55, 0), P(len, -0.55, 0), P(len, -0.55, 0.08), P(0, -0.55, 0.08)], down);
  }
}
