// T-4091. The First National Bank's counter of iron and marble, and Field, Leiter & Co.'s iron
// columns, the cloak room's railing and the goods elevator's cage, drawn into their rooms' own
// batches. Coordinates are commerce-1871.mjs's.
//
// The counter: the Tribune (18 August 1868) gives it "of elegant design, made of iron and marble"
// and nothing of its form; it is drawn as an iron front in panels under a marble top, with an
// iron screen and a wicket to each teller. The store's columns, railing and cage are reconstructed
// from their kinds in the period (L-1871-bank-field-leiter-interiors-4091).
//
// T-4091 review (2026-12-24): the vault's great safe and iron lining, the vault's open door, the
// account books on the officers' desks and the store's goods as cloth are drawn here too; their
// forms and colours are reconstructed (L-1871-bank-vault-store-goods-4091).
import { painter } from './works-decor.mjs';
import { inside } from './civic-1871.mjs';
import { BANK_PATTERN } from './hotel-patterns.mjs';

const BRONZE = [66, 46, 28], IRON = [50, 38, 28], MARBLE = [250, 248, 242], VEIN = [120, 118, 116];
// the bank's iron was drawn on the plaster class, but the banking room's plaster carries the marble
// floor's pattern and a tint under it still read pale and blue-grey (T-4091 review, 2026-12-24);
// the counter's iron is drawn on the fine wood, whose dark ground takes the bronze as a dark iron
const IRON_CLS = 'grained_wood';
const WALNUT = [120, 84, 62], BRASS = [214, 174, 96];
// T-4091 review (2026-12-24): the store's columns painted a dark bronze green with gilt bands, so
// they read as iron at walking distance against the pale walls and the walnut (they read as
// white marble); the colour is reconstructed
const COLUMN = [30, 36, 28], COLUMN_BASE = [22, 24, 20];
// the great safe and the vault's lining: iron japanned a green near black, lined in gilt (the
// period's bank safes; this one's finish is reconstructed), bright steel at the bolts and dial
const SAFE = [34, 44, 38], SAFE_EDGE = [24, 30, 26], STEEL = [132, 134, 140], PLATE = [70, 72, 70], SEAM = [40, 42, 42];
// the vault's door stands out in the banking room's daylight, some stops over the vault's lamp: a
// tint is a share of the light sent back, and the safe's (a seventh) read there as pale blue-grey
// paint and its steel as white. Black japan sends back about a twentieth; the steel is left dull
const DOOR = [11, 15, 12], DOOR_STEEL = [28, 29, 32];
// account books: cream paper ruled in red and blue, bound in calf
const PAPER = [246, 240, 222], RULE_RED = [176, 52, 46], RULE_BLUE = [96, 120, 170], CALF = [54, 28, 18], INK = [30, 30, 34];

export function drawCommerceDecor(B, plan, room, tags) {
  const y = plan.levels[room.level].floor_m;
  if (room.kind === 'banking_room' && plan.counter) bankCounter(painter(B, room, tags), plan.counter, y);
  // the vault's door stands just outside it, but is drawn in the vault's batch: the banking room's
  // plaster carries the marble floor's pattern, under which a tint reads pale and blue
  if (room.kind === 'bank_vault' && plan.safe) { const D = painter(B, room, tags); vaultLining(D, room, y); greatSafe(D, plan.safe, y); if (plan.vault_door) vaultDoor(D, plan.vault_door, y); }
  for (const d of plan.desks ?? []) if (d.room === room.id) deskBooks(painter(B, room, tags), d, y);
  for (const g of plan.goods ?? []) if (g.room === room.id) drawGoods(painter(B, room, tags), g, y);
  if (plan.columns && (room.kind === 'sales_floor' || room.kind === 'cloak_room')) {
    const D = painter(B, room, tags);
    for (const [x, z] of plan.columns) if (inside([x, z], room.polygon)) column(D, x, z, y, y + room.ceiling.height_m);
  }
  if (room.kind === 'cloak_room' && plan.railing) railing(painter(B, room, tags, { timber: true }), plan.railing, y);
  if (room.kind === 'engine_room' && room.id === 'elevator_engines' && plan.lift) liftCage(painter(B, room, tags, { timber: true }), plan.lift, y, y + room.ceiling.height_m);
}

// T-4895. Take the stone at a slight angle so a walk along the wickets
// crosses different veins. Continue the top over the four exposed edges.
function marbleTop(D, x0, y0, z0, x1, y1, z1) {
  const ring = y => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
  const top = ring(y1), base = ring(y0), c = Math.cos(0.23), s = Math.sin(0.23);
  const slab = (pts, n) => {
    const uv = pts.map(([x, y, z]) => {
      const u = x + (y1 - y) * n[0], v = z + (y1 - y) * n[2];
      return [c * u - s * v, s * u + c * v];
    });
    D.face('lime_plaster', MARBLE, pts, n, null, uv, BANK_PATTERN.counter);
  };
  slab(top, [0, 1, 0]);
  slab(base, [0, -1, 0]);
  const sides = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
  sides.forEach((n, i) => {
    const j = (i + 1) % 4;
    slab([base[i], base[j], top[j], top[i]], n);
  });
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
  marbleTop(D, c.x0 - 0.04, top, z0 - 0.06, c.x1 + 0.04, top + 0.045, z1);
  D.box('lime_plaster', VEIN, c.x0 - 0.05, top - 0.04, z0 - 0.07, c.x1 + 0.05, top, z0 - 0.02);
  // the screen: posts at each wicket's side, a top rail and cresting, bars between the wickets
  const h0 = top + 0.045, h1 = top + 1.25, zs = c.z - c.depth / 2 + 0.06;
  D.bar(IRON_CLS, BRONZE, [c.x0, h1, zs], [c.x1, h1, zs], 0.06);
  D.bar(IRON_CLS, BRONZE, [c.x0, h0 + 0.45, zs], [c.x1, h0 + 0.45, zs], 0.035);
  // The middle upright of each bay rests on the rail above the opening.
  for (let i = 0; i <= 2 * c.wickets.length; i++) {
    const x = c.x0 + (c.x1 - c.x0) * i / (2 * c.wickets.length);
    D.bar(IRON_CLS, BRONZE, [x, i % 2 ? h0 + 0.45 : h0, zs], [x, h1 + 0.18, zs], 0.05);
  }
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
  D.box('cast_iron', COLUMN_BASE, x - 0.2, y, z - 0.2, x + 0.2, y + 0.32, z + 0.2);
  D.cyl('cast_iron', COLUMN, 'y', [x, z], 0.17, y + 0.32, y + 0.44, 12, true);
  D.cyl('lime_plaster', BRASS, 'y', [x, z], 0.175, y + 0.44, y + 0.47, 12, false);
  D.cyl('cast_iron', COLUMN, 'y', [x, z], 0.13, y + 0.47, top - 0.5, 12, false);
  D.cyl('lime_plaster', BRASS, 'y', [x, z], 0.15, top - 0.5, top - 0.44, 12, true);
  // the capital: a flaring bell under a square abacus, gilt
  const n = 12;
  for (let i = 0; i < n; i++) {
    const t0 = 2 * Math.PI * i / n, t1 = 2 * Math.PI * (i + 1) / n, tm = (t0 + t1) / 2;
    const P = (t, r, h) => [x + r * Math.cos(t), h, z + r * Math.sin(t)];
    // the bell's own normal at each corner (out and down by its flare), so the capital shades round
    const bell = (t) => { const l = Math.hypot(0.32, 0.12); return [0.32 * Math.cos(t) / l, -0.12 / l, 0.32 * Math.sin(t) / l]; };
    D.face('cast_iron', i % 2 ? COLUMN : BRASS, [P(t0, 0.15, top - 0.44), P(t1, 0.15, top - 0.44), P(t1, 0.27, top - 0.12), P(t0, 0.27, top - 0.12)], [Math.cos(tm), -0.4, Math.sin(tm)],
      [bell(t0), bell(t1), bell(t1), bell(t0)]);
  }
  D.box('cast_iron', COLUMN, x - 0.3, top - 0.12, z - 0.3, x + 0.3, top, z + 0.3, true);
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

// --- T-4091 review (2026-12-24): the vault, the officers' desks and the store's goods ------------

/** The vault lined in iron plates to the ceiling, the seams standing proud (reconstructed). */
function vaultLining(D, room, y) {
  const xs = room.polygon.map((p) => p[0]), zs = room.polygon.map((p) => p[1]);
  const x0 = Math.min(...xs) + 0.012, x1 = Math.max(...xs) - 0.012, z0 = Math.min(...zs) + 0.012, z1 = Math.max(...zs) - 0.012;
  const top = y + room.ceiling.height_m - 0.01, e = 0.006;
  // the back and the two sides (the front wall keeps its doorway: it is lined either side of it)
  const walls = [
    { a: [x0, z1], b: [x1, z1], n: [0, 0, -1] },
    { a: [x0, z0], b: [x0, z1], n: [1, 0, 0] },
    { a: [x1, z0], b: [x1, z1], n: [-1, 0, 0] },
    { a: [x0, z0], b: [-0.62, z0], n: [0, 0, 1] },
    { a: [0.62, z0], b: [x1, z0], n: [0, 0, 1] },
  ];
  for (const { a, b, n } of walls) {
    const P = (t, h, off = 0) => [a[0] + (b[0] - a[0]) * t + n[0] * off, h, a[1] + (b[1] - a[1]) * t + n[2] * off];
    D.face('lime_plaster', PLATE, [P(0, y), P(1, y), P(1, top), P(0, top)], n);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(L / 0.9));
    for (let k = 0; k <= m; k++) D.bar('lime_plaster', SEAM, P(k / m, y, e), P(k / m, top, e), 0.03);
    for (let h = y + 1.2; h < top - 0.2; h += 1.2) D.bar('lime_plaster', SEAM, P(0, h, e), P(1, h, e), 0.03);
  }
  D.face('lime_plaster', PLATE, [[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], [0, -1, 0]);
}

/**
 * The great safe: a japanned iron body on a plinth under a cornice, its two doors proud of the
 * front, each hung on two great hinges at the outer edge, a gilt line round its panel and a
 * steel handle; between them the combination dial with its knob and the keyhole's escutcheon.
 * The Tribune gives a safe of twelve tons in the cash vault; its form is reconstructed.
 */
function greatSafe(D, s, y) {
  const { x, w, h, zf, zb } = s, x0 = x - w / 2, x1 = x + w / 2, cls = 'lime_plaster';
  D.box(cls, SAFE_EDGE, x0 - 0.05, y, zf - 0.05, x1 + 0.05, y + 0.14, zb);                 // plinth
  D.box(cls, SAFE, x0, y + 0.14, zf, x1, y + h - 0.1, zb);                                  // body
  D.box(cls, SAFE_EDGE, x0 - 0.04, y + h - 0.1, zf - 0.04, x1 + 0.04, y + h, zb, true);     // cornice
  D.box(cls, BRASS, x0 - 0.045, y + h - 0.13, zf - 0.045, x1 + 0.045, y + h - 0.1, zb);    // gilt band under it
  // the doors: a frame of the body's face round them, the two leaves 4 cm proud, a dark seam between
  const d0 = y + 0.24, d1 = y + h - 0.2, f = zf - 0.04, mid = x;
  for (const [a, b, side] of [[x0 + 0.1, mid - 0.006, -1], [mid + 0.006, x1 - 0.1, 1]]) {
    D.box(cls, SAFE, a, d0, f, b, d1, zf);
    // the panel's gilt line
    const ia = a + 0.08, ib = b - 0.08, ja = d0 + 0.1, jb = d1 - 0.1, g = f - 0.004;
    D.bar(cls, BRASS, [ia, ja, g], [ib, ja, g], 0.018);
    D.bar(cls, BRASS, [ia, jb, g], [ib, jb, g], 0.018);
    D.bar(cls, BRASS, [ia, ja, g], [ia, jb, g], 0.018);
    D.bar(cls, BRASS, [ib, ja, g], [ib, jb, g], 0.018);
    // the two great hinges at the outer edge: a knuckle and a strap across the leaf
    const hx = side < 0 ? x0 + 0.1 : x1 - 0.1;
    for (const hy of [d0 + 0.25, d1 - 0.25]) {
      D.cyl(cls, STEEL, 'y', [hx, f + 0.01], 0.045, hy - 0.14, hy + 0.14, 10, true);
      D.box(cls, STEEL, Math.min(hx, hx - side * 0.34), hy - 0.04, f - 0.012, Math.max(hx, hx - side * 0.34), hy + 0.04, f);
    }
    // the handle: a steel lever on a boss, near the meeting edge
    const lx = side < 0 ? mid - 0.16 : mid + 0.16, ly = y + h * 0.48;
    D.cyl(cls, STEEL, 'z', [lx, ly], 0.04, f - 0.05, f, 10, true);
    D.bar(cls, STEEL, [lx, ly, f - 0.05], [lx, ly - 0.26, f - 0.05], 0.035);
  }
  // the combination lock: a brass dial with a dark knob over the seam, the keyhole's escutcheon under it
  const ly = y + h * 0.66;
  D.cyl(cls, BRASS, 'z', [mid, ly], 0.11, f - 0.035, f, 16, true);
  D.cyl(cls, SAFE_EDGE, 'z', [mid, ly], 0.075, f - 0.04, f - 0.035, 16, true);
  D.cyl(cls, STEEL, 'z', [mid, ly], 0.035, f - 0.08, f - 0.04, 10, true);
  D.box(cls, BRASS, mid - 0.04, ly - 0.32, f - 0.012, mid + 0.04, ly - 0.2, f);
  D.box(cls, SAFE_EDGE, mid - 0.008, ly - 0.3, f - 0.014, mid + 0.008, ly - 0.24, f - 0.012);
  // the maker's plate over the doors, gilt
  D.box(cls, BRASS, mid - 0.32, d1 + 0.03, zf - 0.012, mid + 0.32, d1 + 0.13, zf);
}

/** The vault's own iron door stood open square to the wall, its bolts out of its edge. */
function vaultDoor(D, v, y) {
  const { x, z, w, h } = v, cls = 'lime_plaster', t = 0.2, x0 = x, x1 = x + t, z0 = z - w - 0.02, z1 = z - 0.02;
  D.box(cls, DOOR, x0, y, z0, x1, y + h, z1);
  for (const fx of [x0 - 0.004, x1 + 0.004]) {
    const n = fx < x ? -1 : 1, a = z0 + 0.1, b = z1 - 0.12, ja = y + 0.12, jb = y + h - 0.12;
    D.bar(cls, BRASS, [fx, ja, a], [fx, ja, b], 0.018);
    D.bar(cls, BRASS, [fx, jb, a], [fx, jb, b], 0.018);
    D.bar(cls, BRASS, [fx, ja, a], [fx, jb, a], 0.018);
    D.bar(cls, BRASS, [fx, ja, b], [fx, jb, b], 0.018);
    if (n < 0) {
      // the inner face: the bolt-work's steel cover plate and the wheel that throws the bolts
      D.box(cls, DOOR_STEEL, fx - 0.012, y + h * 0.3, a + 0.12, fx, y + h * 0.7, b - 0.12);
      const c = [y + h * 0.5, (a + b) / 2];
      D.cyl(cls, BRASS, 'x', c, 0.05, fx - 0.07, fx - 0.012, 10, true);
      const rim = (k) => [fx - 0.06, c[0] + 0.2 * Math.sin(Math.PI * k / 6), c[1] + 0.2 * Math.cos(Math.PI * k / 6)];
      for (let k = 0; k < 12; k++) D.bar(cls, BRASS, rim(k), rim(k + 1), 0.025);
      for (let k = 0; k < 3; k++) D.bar(cls, BRASS, rim(k * 2), rim(k * 2 + 6), 0.02);
    }
  }
  // the bolts standing out of the free edge
  for (const by of [0.4, 1.1, 1.8]) D.cyl(cls, DOOR_STEEL, 'z', [x + t / 2, y + by], 0.035, z0 - 0.07, z0, 10, true);
  // the hinges at the jamb
  for (const hy of [0.35, h - 0.35]) D.cyl(cls, DOOR_STEEL, 'y', [x + t / 2, z - 0.04], 0.06, y + hy - 0.16, y + hy + 0.16, 10, true);
}

/** An account book open on a desk, ruled in red and blue, with a closed one and an inkstand by it. */
function deskBooks(D, d, y) {
  const top = y + d.top, cls = 'lime_plaster', s = d.facing === 90 ? -1 : 1;   // s: which way the sitter faces along z
  const [cx, cz] = d.at, bw = d.book?.[0] ?? 0.56, bd = d.book?.[1] ?? 0.38;
  // the binding under the pages, then the two pages each side of the spine
  D.box(cls, CALF, cx - bw / 2 - 0.01, top, cz - bd / 2 - 0.01, cx + bw / 2 + 0.01, top + 0.012, cz + bd / 2 + 0.01);
  for (const side of [-1, 1]) {
    const a = side < 0 ? cx - bw / 2 : cx + 0.008, b = side < 0 ? cx - 0.008 : cx + bw / 2, ph = top + 0.03;
    D.box(cls, PAPER, a, top + 0.012, cz - bd / 2, b, ph, cz + bd / 2);
    const r = ph + 0.0015;
    // the blue lines across the page, the red money columns down it
    for (let k = 1; k < 12; k++) {
      const zz = cz - bd / 2 + bd * k / 12;
      D.face(cls, RULE_BLUE, [[a + 0.01, r, zz - 0.0018], [b - 0.01, r, zz - 0.0018], [b - 0.01, r, zz + 0.0018], [a + 0.01, r, zz + 0.0018]], [0, 1, 0]);
    }
    for (const t of [0.12, 0.68, 0.84]) {
      const xx = a + (b - a) * t;
      D.face(cls, RULE_RED, [[xx - 0.003, r + 0.0005, cz - bd / 2 + 0.01], [xx + 0.003, r + 0.0005, cz - bd / 2 + 0.01], [xx + 0.003, r + 0.0005, cz + bd / 2 - 0.01], [xx - 0.003, r + 0.0005, cz + bd / 2 - 0.01]], [0, 1, 0]);
    }
    // a few lines of entries in ink on the left of each page
    for (let k = 2; k < 9; k += 1 + (k % 3 === 0)) {
      const zz = cz - bd / 2 + bd * k / 12 - s * 0.008, len = (b - a) * (0.3 + 0.25 * ((k * 7) % 5) / 4);
      D.face(cls, INK, [[a + 0.03, r + 0.001, zz - 0.0035], [a + 0.03 + len, r + 0.001, zz - 0.0035], [a + 0.03 + len, r + 0.001, zz + 0.0035], [a + 0.03, r + 0.001, zz + 0.0035]], [0, 1, 0]);
    }
  }
  // a closed ledger on the right, its spine lettered in a gilt band; the inkstand and pen on the left
  const lx = cx + bw / 2 + 0.2, lz = cz;
  if (!d.bare) {
    D.box(cls, CALF, lx - 0.17, top, lz - 0.23, lx + 0.17, top + 0.07, lz + 0.23);
    D.box(cls, PAPER, lx - 0.165, top + 0.008, lz - 0.225, lx + 0.165, top + 0.062, lz + 0.232);
    D.box(cls, BRASS, lx - 0.172, top + 0.025, lz - 0.235, lx + 0.172, top + 0.045, lz - 0.2);
    const ix = cx - bw / 2 - 0.16;
    D.box(cls, CALF, ix - 0.1, top, cz - 0.07, ix + 0.1, top + 0.02, cz + 0.07);
    for (const dx of [-0.05, 0.05]) D.cyl(cls, INK, 'y', [ix + dx, cz], 0.025, top + 0.02, top + 0.07, 8, true);
    D.bar(cls, INK, [ix - 0.08, top + 0.03, cz + 0.1], [ix + 0.1, top + 0.03, cz + 0.13], 0.008);
  }
}

// cloth: (u, v) in the goods' own frame, u along the shelf or table, v across it toward `out`
const jitter = (c, k) => { const f = 0.88 + 0.24 * (((k * 37) % 11) / 10); return c.map((t) => Math.min(255, Math.round(t * f))); };
const darker = (c, f = 0.6) => c.map((t) => Math.round(t * f));

/**
 * Goods on a shelf, a counter or a table, drawn as cloth (T-4091 review): `bolts` lie flat in
 * stacks, each bolt's folded edge showing toward the aisle; `folded` goods are piles of broader,
 * thinner pieces stepped at their edges; `rolls` are muslins on round rolls laid across the
 * shelf; `draped` is a bolt lying on a counter with a length of it unrolled over the edge.
 */
function drawGoods(D, g, y0) {
  const y = y0 + g.y, cls = 'textile', out = g.out ?? 1, pal = g.pal;
  const L = g.len, dep = g.depth, seed = g.seed ?? 0;
  const W = (u, v) => (g.along === 'x' ? [g.x + u, g.z + v * out] : [g.x + v * out, g.z + u]);
  const N = (u, h, v) => g.along === 'x' ? [u, h, v * out] : [v * out, h, u];
  // T-4895. The scan is a quarter metre square. Shift the warp and weft
  // between shelves and keep the same piece of cloth over each folded edge.
  const du = seed * 0.071 % 1, dv = seed * 0.113 % 1;
  const uv = (u, v) => [u + du, v + dv];
  const point = (u, h, v) => { const [x, z] = W(u, v); return [x, h, z]; };
  const box = (tint, u0, u1, ya, yb, v0, v1) => {
    const corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const top = corners.map(([u, v]) => point(u, yb, v)), base = corners.map(([u, v]) => point(u, ya, v));
    const tex = corners.map(([u, v]) => uv(u, v + yb - y));
    D.face(cls, tint, top, [0, 1, 0], null, tex);
    const drop = yb - ya;
    for (const [i, s, t] of [[0, 0, -1], [1, 1, 0], [2, 0, 1], [3, -1, 0]]) {
      const j = (i + 1) % 4;
      const fold = k => [tex[k][0] + s * drop, tex[k][1] + t * drop];
      D.face(cls, tint, [base[i], base[j], top[j], top[i]], N(s, 0, t), null, [fold(i), fold(j), tex[j], tex[i]]);
    }
  };
  const front = (tint, u0, u1, ya, yb, v) => {
    const corners = [[u0, ya], [u1, ya], [u1, yb], [u0, yb]];
    // The lower edge turns under the folded bolt.
    const low = darker(tint, 0.76);
    D.face(cls, [low, low, tint, tint], corners.map(([u, h]) => point(u, h, v)), N(0, 0, 1), null,
      corners.map(([u, h]) => uv(u, v + yb - y + yb - h)));
  };
  if (g.kind === 'bolts') {
    const n = Math.max(1, Math.round(L / 0.23)), sw = L / n, t = 0.058;
    for (let i = 0; i < n; i++) {
      const c = pal[(seed + i) % pal.length], m = Math.min(g.n ?? 5, Math.floor((g.room_h ?? 0.4) / t)) - ((seed + i * 3) % 3 === 0 ? 1 : 0);
      const u0 = -L / 2 + i * sw + 0.008, u1 = u0 + sw - 0.016;
      box(darker(c), u0, u1, y, y + m * t, -dep / 2, dep / 2);
      for (let j = 0; j < m; j++) front(jitter(c, seed + i * 5 + j), u0 + 0.004, u1 - 0.004, y + j * t + 0.005, y + (j + 1) * t - 0.004, dep / 2 + 0.002);
    }
  } else if (g.kind === 'folded') {
    const n = Math.max(1, Math.round(L / 0.42)), sw = L / n, t = 0.042;
    for (let i = 0; i < n; i++) {
      const c = pal[(seed + i) % pal.length], m = Math.min(g.n ?? 5, Math.floor((g.room_h ?? 0.3) / t));
      for (let j = 0; j < m; j++) {
        const st = ((seed + i + j) % 3) * 0.012, cu = -L / 2 + (i + 0.5) * sw;
        box(jitter(c, seed + i * 3 + j), cu - sw / 2 + 0.03 + st, cu + sw / 2 - 0.03 - st * 0.5, y + j * t, y + (j + 1) * t - 0.003, -dep / 2 + st, dep / 2 - st * 0.4);
      }
    }
  } else if (g.kind === 'rolls') {
    // six-sided rolls laid across the shelf, a second row in the hollows; only the end toward the aisle is capped
    const r = 0.065, n = Math.max(1, Math.floor(L / (2 * r + 0.01)));
    for (let i = 0; i < n; i++) for (const lay of [0, 1]) {
      if (lay && i === n - 1) continue;
      const u = -L / 2 + r + 0.005 + (i + lay * 0.5) * (2 * r + 0.01), yc = y + r + lay * 1.7 * r;
      const c = jitter(pal[(seed + i + lay) % pal.length], seed + i);
      const ring = v => Array.from({ length: 6 }, (_, k) => point(u + r * Math.cos(Math.PI * k / 3), yc + r * Math.sin(Math.PI * k / 3), v));
      const a = ring(-dep / 2), b = ring(dep / 2);
      // Wrap a single length of muslin around the roll. Hide the join below
      // it and let the six faces share normals at their edges.
      const radial = k => N(Math.cos(Math.PI * k / 3), Math.sin(Math.PI * k / 3), 0);
      for (let k = 0; k < 6; k++) {
        const q = (k + 1) % 6, s = u + r * ((k + 2) % 6), left = radial(k), right = radial(q);
        D.face(cls, c, [a[k], a[q], b[q], b[k]], radial(k + 0.5), [left, right, right, left],
          [uv(s, 0), uv(s + r, 0), uv(s + r, dep), uv(s, dep)]);
      }
      D.face(cls, darker(c, 0.82), b, N(0, 0, 1));
    }
  } else if (g.kind === 'draped') {
    // the bolt at the back of the counter, the length unrolled from it across the top and over the edge
    const c = pal[seed % pal.length], bl = Math.min(0.7, L * 0.5);
    box(darker(c, 0.8), -bl / 2, bl / 2, y, y + 0.07, -dep / 2 + 0.02, -dep / 2 + 0.24);
    box(c, -bl / 2 + 0.03, bl / 2 - 0.03, y, y + 0.006, -dep / 2 + 0.24, dep / 2 + 0.015);
    box(c, -bl / 2 + 0.03, bl / 2 - 0.03, y - (g.hang ?? 0.32), y + 0.006, dep / 2 + 0.015, dep / 2 + 0.022);
  }
}
