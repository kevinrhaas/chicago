// T-4091. The First National Bank's counter of iron and marble, and Field, Leiter & Co.'s iron
// columns, the cloak room's railing and the goods elevator's cage, drawn into their rooms' own
// batches. Coordinates are commerce-1871.mjs's.
//
// The counter: the Tribune (18 August 1868) gives it "of elegant design, made of iron and marble"
// and nothing of its form; it is drawn as an iron front in panels under a marble top, with an
// iron screen and a wicket to each teller. The store's columns, railing and cage are reconstructed
// from their kinds in the period (L-1871-bank-field-leiter-interiors-4091).
import { painter } from './works-decor.mjs';
import { inside } from './civic-1871.mjs';

const BRONZE = [66, 46, 28], IRON = [50, 38, 28], MARBLE = [250, 248, 242], VEIN = [120, 118, 116];
// the bank's iron is drawn on the plaster class: under the bank's marble patterns a tinted iron
// face lost its tint (it read pale and blue); the plaster takes a tint as paint does
const IRON_CLS = 'lime_plaster';
const WALNUT = [120, 84, 62], CREAM = [246, 238, 218], BRASS = [214, 174, 96];

export function drawCommerceDecor(B, plan, room, tags) {
  const y = plan.levels[room.level].floor_m;
  if (room.kind === 'banking_room' && plan.counter) bankCounter(painter(B, room, tags), plan.counter, y);
  if (plan.columns && (room.kind === 'sales_floor' || room.kind === 'cloak_room')) {
    const D = painter(B, room, tags);
    for (const [x, z] of plan.columns) if (inside([x, z], room.polygon)) column(D, x, z, y, y + room.ceiling.height_m);
  }
  if (room.kind === 'cloak_room' && plan.railing) railing(painter(B, room, tags), plan.railing, y);
  if (room.kind === 'engine_room' && room.id === 'elevator_engines' && plan.lift) liftCage(painter(B, room, tags), plan.lift, y, y + room.ceiling.height_m);
}

/** The counter: an iron front of sunk panels, a marble top, the screen with its wickets. */
function bankCounter(D, c, y) {
  const z0 = c.z - c.depth / 2 - 0.02, z1 = c.z + c.depth / 2 + 0.02, top = y + c.h;
  // the iron front toward the public, over the wooden carcase: a plinth, the panels, a cap
  D.box(IRON_CLS, BRONZE, c.x0, y, z0 - 0.03, c.x1, y + 0.12, z0 + 0.02);
  const n = Math.max(1, Math.round((c.x1 - c.x0) / 0.9)), w = (c.x1 - c.x0) / n;
  for (let i = 0; i < n; i++) {
    const a = c.x0 + i * w;
    D.box(IRON_CLS, IRON, a + 0.02, y + 0.12, z0 - 0.01, a + w - 0.02, top - 0.08, z0 + 0.02);
    D.box(IRON_CLS, BRONZE, a + 0.1, y + 0.22, z0 - 0.025, a + w - 0.1, top - 0.18, z0 - 0.01);   // the sunk panel's raised field
    D.box(IRON_CLS, BRONZE, a - 0.03, y + 0.12, z0 - 0.03, a + 0.03, top - 0.06, z0 + 0.02);     // the pilaster between panels
  }
  D.box(IRON_CLS, BRONZE, c.x1 - 0.03, y + 0.12, z0 - 0.03, c.x1 + 0.03, top - 0.06, z0 + 0.02);
  // the marble top, a little proud of the front, with a moulded edge of darker stone
  D.box('lime_plaster', MARBLE, c.x0 - 0.04, top, z0 - 0.06, c.x1 + 0.04, top + 0.045, z1, true);
  D.box('lime_plaster', VEIN, c.x0 - 0.05, top - 0.04, z0 - 0.07, c.x1 + 0.05, top, z0 - 0.02);
  // the screen: posts at each wicket's side, a top rail and cresting, bars between the wickets
  const h0 = top + 0.045, h1 = top + 1.25, zs = c.z - c.depth / 2 + 0.06;
  D.bar(IRON_CLS, BRONZE, [c.x0, h1, zs], [c.x1, h1, zs], 0.06);
  D.bar(IRON_CLS, BRONZE, [c.x0, h0 + 0.45, zs], [c.x1, h0 + 0.45, zs], 0.035);
  for (let x = c.x0; x <= c.x1 + 1e-6; x += (c.x1 - c.x0) / (c.wickets.length * 2)) D.bar(IRON_CLS, BRONZE, [x, h0, zs], [x, h1 + 0.18, zs], 0.05);
  for (const x of c.wickets) {
    // the wicket's arch of brass over its opening
    D.bar('lime_plaster', BRASS, [x - 0.24, h0 + 0.45, zs - 0.01], [x + 0.24, h0 + 0.45, zs - 0.01], 0.03);
    D.bar('lime_plaster', BRASS, [x - 0.24, h0 + 0.42, zs - 0.01], [x - 0.24, h0, zs - 0.01], 0.025);
    D.bar('lime_plaster', BRASS, [x + 0.24, h0 + 0.42, zs - 0.01], [x + 0.24, h0, zs - 0.01], 0.025);
  }
  const span = (c.x1 - c.x0), m = Math.round(span / 0.11);
  for (let k = 1; k < m; k++) {
    const x = c.x0 + span * k / m;
    const open = c.wickets.some((w) => Math.abs(x - w) < 0.26);
    D.bar(IRON_CLS, IRON, [x, open ? h0 + 0.47 : h0, zs], [x, h1, zs], 0.014);
  }
}

/** An iron column of the store's frame: a moulded base, a fluted shaft, a foliated capital. */
function column(D, x, z, y, top) {
  D.box('cast_iron', CREAM, x - 0.2, y, z - 0.2, x + 0.2, y + 0.32, z + 0.2);
  D.cyl('cast_iron', CREAM, 'y', [x, z], 0.17, y + 0.32, y + 0.44, 12, true);
  D.cyl('cast_iron', CREAM, 'y', [x, z], 0.13, y + 0.44, top - 0.5, 12, false);
  D.cyl('lime_plaster', BRASS, 'y', [x, z], 0.15, top - 0.5, top - 0.44, 12, true);
  // the capital: a flaring bell under a square abacus
  const n = 12;
  for (let i = 0; i < n; i++) {
    const t0 = 2 * Math.PI * i / n, t1 = 2 * Math.PI * (i + 1) / n, tm = (t0 + t1) / 2;
    const P = (t, r, h) => [x + r * Math.cos(t), h, z + r * Math.sin(t)];
    // the bell's own normal at each corner (out and down by its flare), so the capital shades round
    const bell = (t) => { const l = Math.hypot(0.32, 0.12); return [0.32 * Math.cos(t) / l, -0.12 / l, 0.32 * Math.sin(t) / l]; };
    D.face('cast_iron', CREAM, [P(t0, 0.15, top - 0.44), P(t1, 0.15, top - 0.44), P(t1, 0.27, top - 0.12), P(t0, 0.27, top - 0.12)], [Math.cos(tm), -0.4, Math.sin(tm)],
      [bell(t0), bell(t1), bell(t1), bell(t0)]);
  }
  D.box('cast_iron', CREAM, x - 0.3, top - 0.12, z - 0.3, x + 0.3, top, z + 0.3, true);
}

/** The cloak room's walnut railing along its open sides, a gate left in the long one. */
function railing(D, r, y) {
  const [g0, g1] = r.gate, h = y + 0.95;
  for (const [[ax, az], [bx, bz]] of r.lines) {
    const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    const parts = alongX ? [[ax + 0.1, g0], [g1, bx - 0.1]] : [[az + 0.1, bz - 0.1]];
    for (const [s0, s1] of parts) {
      const p = (s, hh) => (alongX ? [s, hh, az + 0.05] : [ax + 0.05, hh, s]);
      D.bar('grained_wood', WALNUT, p(s0, h), p(s1, h), 0.08);
      D.bar('grained_wood', WALNUT, p(s0, y + 0.1), p(s1, y + 0.1), 0.06);
      const m = Math.max(1, Math.round((s1 - s0) / 0.14));
      for (let k = 0; k <= m; k++) {
        const s = s0 + (s1 - s0) * k / m, post = k === 0 || k === m || k % 12 === 0;
        D.bar('grained_wood', WALNUT, p(s, y + 0.1), p(s, post ? h + 0.12 : h), post ? 0.09 : 0.035);
      }
    }
  }
}

/** The goods elevator's cage: four corner posts to the ceiling, its platform and cross-heads. */
function liftCage(D, [x0, z0, x1, z1], y, top) {
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) D.box('grained_wood', null, x - 0.08, y, z - 0.08, x + 0.08, top, z + 0.08);
  D.box('pine_boards', null, x0 + 0.1, y, z0 + 0.1, x1 - 0.1, y + 0.12, z1 - 0.1);
  for (const h of [y + 1.1, y + 2.4, top - 0.3]) {
    D.bar('cast_iron', IRON, [x0, h, z0], [x1, h, z0], 0.06);
    D.bar('cast_iron', IRON, [x0, h, z0], [x0, h, z1], 0.06);
  }
  // the platform's sling: two rods to a cross-head under the ceiling, the rope up from it
  D.bar('cast_iron', IRON, [x0 + 0.2, top - 0.6, (z0 + z1) / 2], [x1 - 0.2, top - 0.6, (z0 + z1) / 2], 0.1);
  for (const x of [x0 + 0.25, x1 - 0.25]) D.bar('cast_iron', IRON, [x, y + 0.12, (z0 + z1) / 2], [x, top - 0.6, (z0 + z1) / 2], 0.03);
}
