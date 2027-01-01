// T-4088 follow-up. What makes a hotel's public rooms read as what they are: the office's key
// rack, register and bell, the barber's mirror shelves and pole, the ticket office's wicket,
// ticket case and time-tables, the news stand's papers on their sticks, the oyster counter's
// marble, shells and plates, laid dining tables, a hatter's shelves. Each is drawn into its
// room's own batches (no draw of its own) from `plan.fixtures`, which the hotels' plan modules
// author beside the seats that stand under them.
//
// No picture or inventory of these rooms is known. Every fixture is reconstructed from its kind in
// an American first-class hotel of about 1870 (L-1871-hotel-public-rooms-fittings).
import { painter } from './works-decor.mjs';
import { FINISH } from './finish.mjs';
import { REPEAT_M } from './crosby-patterns.mjs';
import { shell, cutLemon } from './tremont-service.mjs';
import { HOTEL_PATTERN, TREMONT_PATTERN } from './hotel-patterns.mjs';
import { drawTablecloth, LINEN_HEIGHT_M } from './hotel-tablecloth.mjs';

const WALNUT = [112, 78, 56], DARK = [44, 34, 30], BRASS = [214, 174, 96], PAPER = [240, 234, 216], INK = [72, 70, 74];
const WHITE = [246, 244, 238], MARBLE = [250, 248, 242], VEIN = [150, 148, 146], SILVER = [150, 156, 164], TIN = [150, 156, 160];
const GLASS = [196, 214, 218], CRYSTAL = [232, 238, 240], LEATHER = [84, 40, 30], RED = [176, 40, 36], BLUE = [44, 64, 128], ICE = [226, 238, 244];
const CRACKER = [214, 178, 120], BLACK = [30, 28, 28];
const RIM = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
const WOOD = 'grained_wood', PAINT = 'lime_plaster';

/**
 * A tint is a multiplier in linear light (assemble.mjs poly). The paints here are written as the
 * colours they should look, so each is carried to linear before it is drawn; wood keeps its own
 * multiplier over the grain.
 */
const linear = (v) => { const c = v / 255; return Math.round(255 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); };
const seen = new Map();
const tintOf = (cls, tint) => {
  if (cls !== PAINT || !tint) return tint;
  const key = tint.join();
  if (!seen.has(key)) seen.set(key, tint.map(linear));
  return seen.get(key);
};

/** A repeatable number in 0..1 for a pair of indices: which key is out, which paper hangs lower. */
/** The table goblets' tint as it is drawn (linear), the key finish.mjs gives the glass finish by. */
export const GOBLET_TINT = Object.freeze(CRYSTAL.map(linear));

const pick = (i, j = 0) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };

/**
 * A fixture's own frame: u across it, n out of it (its front, `facing_deg` as a slot's), heights
 * over `y`. Facings are whole quarter turns, so every box stays square to the walls.
 */
function frameOf(D, at, facing_deg, y, surface) {
  const a = facing_deg * Math.PI / 180, n = [Math.round(Math.cos(a)), Math.round(Math.sin(a))], u = [n[1], -n[0]];
  const W = (lu, ln) => [at[0] + u[0] * lu + n[0] * ln, at[1] + u[1] * lu + n[1] * ln];
  const P = ([lu, h, ln]) => { const [x, z] = W(lu, ln); return [x, y + h, z]; };
  return {
    cloth(w, d, per, k, t) {
      const white = tintOf(PAINT, WHITE);
      const top = drawTablecloth(D, P, w, d, k, t, white);
      // Keep the 25 mm overhang beyond the last setting at each end.
      const e = 0.025 * per / w;
      surface(top, [[-e, 1], [per + e, 1], [per + e, 0], [-e, 0]], white, HOTEL_PATTERN.linen);
    },
    china(lu, ln, radius, h) {
      surface(RIM.map(([x, z]) => P([lu + radius * x, h, ln + radius * z])),
        RIM.map(([x, z]) => [0.5 + 0.5 * x, 0.5 + 0.5 * z]), [255, 255, 255], HOTEL_PATTERN.china, FINISH.glazed);
    },
    marbleSlab(half, depth, h) {
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const edge = (up, inset) => corners.map(([i, j]) => P([i * (half - inset), up, j * (depth - inset)]));
      const base = edge(0, 0), shoulder = edge(h - 0.005, 0), top = edge(h, 0.005);
      const colour = tintOf(PAINT, MARBLE);
      D.face(PAINT, colour, base, [0, -1, 0]);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const out = [base[i][0] + base[j][0] - 2 * at[0], 0, base[i][2] + base[j][2] - 2 * at[1]];
        D.face(PAINT, colour, [base[i], base[j], shoulder[j], shoulder[i]], out);
        D.face(PAINT, colour, [shoulder[i], shoulder[j], top[j], top[i]], [0, 1, 0]);
      }
      surface(top, corners.map(([i, j]) => [i * half / 2.1 + j * 0.13, j * depth / 1.2 + i * 0.24]),
        [255, 255, 255], TREMONT_PATTERN.counter, FINISH.glazed);
    },
    seafood(rim, uv, h, baseScale, tint) {
      const top = rim.map(P), centre = axis => top.reduce((sum, p) => sum + p[axis], 0) / top.length;
      const cx = centre(0), cz = centre(2);
      const foot = top.map(([x, , z]) => [cx + baseScale * (x - cx), y + h, cz + baseScale * (z - cz)]);
      surface(top, uv, [255, 255, 255], TREMONT_PATTERN.shellfish, FINISH.glazed);
      for (let i = 0; i < rim.length; i++) {
        const j = (i + 1) % rim.length;
        D.face(PAINT, tintOf(PAINT, tint), [top[i], top[j], foot[j], foot[i]], [top[i][0] - cx, 0, top[i][2] - cz]);
      }
    },
    silver(pts) {
      // Round the grip across its width. The polished edges catch the
      // room at different angles even when the blade is only pixels wide.
      const middle = (pts[0][0] + pts[1][0]) / 2;
      const normals = pts.map(([x]) => {
        const a = Math.max(-0.8, Math.min(0.8, (x - middle) * 80));
        return [u[0] * Math.sin(a), Math.cos(a), u[1] * Math.sin(a)];
      });
      surface(pts.map(P), pts.map(([x, , z]) => [x, z]), [228, 231, 234], 0, FINISH.metal, normals);
    },
    cruet(lu, ln, h, tint, height) {
      // Cut glass, tapering from the bottle's shoulder to a plated stopper.
      const [x, z] = W(lu, ln);
      const ring = (r, up) => [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dz]) => [x + r * dx, y + h + up, z + r * dz]);
      const base = ring(0.027, 0), shoulder = ring(0.027, height * 0.68), lip = ring(0.009, height);
      const colour = tintOf(PAINT, tint);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const out = [base[i][0] - x, 0, base[i][2] - z];
        D.face(PAINT, colour, [base[i], base[j], shoulder[j], shoulder[i]], out);
        D.face(PAINT, [colour, colour, GOBLET_TINT, GOBLET_TINT], [shoulder[i], shoulder[j], lip[j], lip[i]], out);
      }
      surface(lip, lip.map(([x, , z]) => [x, z]), [207, 213, 218], 0, FINISH.metal);
    },
    bowl(lu, ln, h) {
      // T-4895. The old open bowl showed only its outer face. Looking down
      // at a setting, the far half of the lip was missing. Fit both walls
      // into the same 18 triangles. The four corners at the narrow stem
      // widen to seven at the lip, then turn back to the inside of the cup.
      const [x, z] = W(lu, ln);
      const ring = (count, radius, up, slope) => Array.from({ length: count }, (_, i) => {
        const a = i * 2 * Math.PI / count, dx = Math.cos(a), dz = Math.sin(a);
        const p = [x + radius * dx, y + h + up, z + radius * dz];
        const normal = [dx, -slope, dz].map(c => c / Math.hypot(1, slope));
        return { p, normal };
      });
      const low = ring(4, 0.006, 0.065, 0.82), lip = ring(7, 0.032, 0.142, 0.03);
      // Advance the ring with the nearer edge midpoint to avoid long, oblique facets.
      let i = 0, j = 0;
      while (i < low.length || j < lip.length) {
        const a = low[i % low.length], b = lip[j % lip.length];
        const c = (i + 0.5) * lip.length < (j + 0.5) * low.length
          ? low[++i % low.length] : lip[++j % lip.length];
        D.face(PAINT, GOBLET_TINT, [a.p, b.p, c.p], b.normal, [a.normal, b.normal, c.normal]);
      }
      const inside = [x, y + h + 0.104, z], up = [0, 1, 0];
      const inward = r => r.normal.map(v => -v);
      for (let k = 0; k < lip.length; k++) {
        const a = lip[k], b = lip[(k + 1) % lip.length];
        D.face(PAINT, GOBLET_TINT, [inside, a.p, b.p], up, [up, inward(a), inward(b)]);
      }
    },
    fold(pts, tint) { D.face(PAINT, tintOf(PAINT, tint), pts.map(P), [0, 1, 0]); },
    box(cls, tint, u0, h0, n0, u1, h1, n1, bottom = false) {
      const [ax, az] = W(u0, n0), [bx, bz] = W(u1, n1);
      D.box(cls, tintOf(cls, tint), Math.min(ax, bx), y + h0, Math.min(az, bz), Math.max(ax, bx), y + h1, Math.max(az, bz), bottom);
    },
    cyl(cls, tint, lu, ln, r, h0, h1, sides = 6, caps = true) { D.cyl(cls, tintOf(cls, tint), 'y', W(lu, ln), r, y + h0, y + h1, sides, caps); },
    bar(cls, tint, p, q, w) { D.bar(cls, tintOf(cls, tint), P(p), P(q), w); },
    /** A round thing standing on something: its side and its top, no underside. */
    tube(cls, tint, lu, ln, r, h0, h1, sides = 6) {
      D.cyl(cls, tintOf(cls, tint), 'y', W(lu, ln), r, y + h0, y + h1, sides, false);
      this.disc(cls, tint, lu, ln, r, h1, sides);
    },
    /** A flat disc seen from above: a plate, a tray's water. */
    disc(cls, tint, lu, ln, r, h, sides = 8) {
      // T-4529: its corners where D.cyl puts a side's, in the plan's axes and not the fixture's: a seven-sided
      // urn's top lay turned on its body, and its rim drew torn
      const [cx, cz] = W(lu, ln);
      const pts = Array.from({ length: sides }, (_, i) => { const t = 2 * Math.PI * i / sides; return [cx + r * Math.cos(t), y + h, cz + r * Math.sin(t)]; });
      D.face(cls, tintOf(cls, tint), pts, [0, 1, 0]);
    },
    /** A flat sheet lying at height h. */
    sheet(cls, tint, u0, n0, u1, n1, h) { D.face(cls, tintOf(cls, tint), [P([u0, h, n0]), P([u1, h, n0]), P([u1, h, n1]), P([u0, h, n1])], [0, 1, 0]); },
    /** A facet of something round (the pole's winding stripes): its corners, and the way it faces in (u, n). */
    ring(cls, tint, pts, [du, dn]) { D.face(cls, tintOf(cls, tint), pts.map(P), [u[0] * du + n[0] * dn, 0, u[1] * du + n[1] * dn]); },
    /** A sheet standing in the fixture's face, `out` from its back, seen from the front. */
    front(cls, tint, u0, h0, u1, h1, out) { D.face(cls, tintOf(cls, tint), [P([u0, h0, out]), P([u1, h0, out]), P([u1, h1, out]), P([u0, h1, out])], [n[0], 0, n[1]]); },
  };
}

// --- the office ---------------------------------------------------------------------------------

/**
 * A counter's joinery over the kit's plain carcase, which stays inside it to hold the visitor off:
 * a walnut front in raised panels on a plinth, plain ends and back, and a top of walnut or marble.
 */
function counterFront(L, { w, d = 0.75, h = 0.95, top = 'walnut' }) {
  // the kit's top overhangs its carcase (3 cm, and as much again where the piece is stretched): stand clear of it
  const hw = w / 2 + 0.075, hd = d / 2 + 0.04;
  L.box(WOOD, WALNUT, -hw, 0, -hd, hw, h - 0.03, hd);
  L.box(WOOD, [78, 54, 40], -hw - 0.012, 0, -hd - 0.012, hw + 0.012, 0.11, hd + 0.012);
  const n = Math.max(1, Math.round(w / 0.85)), pw = w / n;
  for (let i = 0; i < n; i++) {
    const u = -w / 2 + i * pw;
    L.box(WOOD, [132, 94, 68], u + 0.09, 0.2, hd, u + pw - 0.09, h - 0.16, hd + 0.014);
    L.box(WOOD, [78, 54, 40], u + 0.06, 0.17, hd, u + pw - 0.06, 0.2, hd + 0.022);
    L.box(WOOD, [78, 54, 40], u + 0.06, h - 0.16, hd, u + pw - 0.06, h - 0.13, hd + 0.022);
  }
  if (top === 'marble') {
    L.box(PAINT, MARBLE, -hw - 0.04, h - 0.03, -hd - 0.02, hw + 0.04, h + 0.012, hd + 0.05, true);
    L.box(PAINT, VEIN, -hw - 0.045, h - 0.05, hd + 0.03, hw + 0.045, h - 0.03, hd + 0.055);
  } else L.box(WOOD, [96, 66, 48], -hw - 0.04, h - 0.03, -hd - 0.02, hw + 0.04, h + 0.012, hd + 0.05, true);
}

/** The key rack: a walnut case of pigeonholes, a numbered brass tag and key on a hook to each, letters in some. */
function keyRack(L, { w, y0 = 1.05, y1 = 2.3, cols = 12, rows = 6 }) {
  const h = w / 2, dw = w / cols, dh = (y1 - y0) / rows, depth = 0.2;
  L.box(PAINT, DARK, -h, y0, 0, h, y1, 0.03);
  for (let c = 0; c <= cols; c++) { const x = -h + c * dw, t = c % cols ? 0.012 : 0.03; L.box(WOOD, WALNUT, x - t, y0, 0.03, x + t, y1, depth); }
  for (let r = 0; r <= rows; r++) { const yy = y0 + r * dh, t = r % rows ? 0.012 : 0.03; L.box(WOOD, WALNUT, -h, yy - t, 0.03, h, yy + t, depth, true); }
  L.box(WOOD, WALNUT, -h - 0.06, y1 + 0.03, 0, h + 0.06, y1 + 0.12, depth + 0.06, true);   // the cornice
  L.box(WOOD, WALNUT, -h - 0.03, y0 - 0.1, 0, h + 0.03, y0 - 0.03, depth + 0.03, true);     // the shelf under it
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = -h + (c + 0.5) * dw, yy = y0 + r * dh, v = pick(c, r);
    // the key is out with its guest in one hole of four
    if (v > 0.25) {
      L.box(PAINT, BRASS, x - 0.016, yy + dh - 0.075, depth, x + 0.016, yy + dh - 0.02, depth + 0.006);
      L.box(PAINT, [120, 118, 116], x - 0.005, yy + dh - 0.14, depth, x + 0.005, yy + dh - 0.075, depth + 0.005);
    }
    if (pick(r, c + 40) > 0.62) L.box(PAINT, PAPER, x - dw * 0.3, yy + 0.014, 0.05, x + dw * 0.22, yy + 0.03 + 0.02 * v, depth - 0.01);
  }
}

/** The register open on the counter, its pen and inkstand, and the call bell. */
function register(L) {
  L.box(PAINT, LEATHER, -0.31, 0, -0.21, 0.31, 0.022, 0.21);
  for (const s of [-1, 1]) {
    L.box(PAINT, PAPER, s > 0 ? 0.008 : -0.29, 0.022, -0.19, s > 0 ? 0.29 : -0.008, 0.04, 0.19);
    for (let k = 0; k < 7; k++) {
      const z = -0.15 + k * 0.045, len = 0.1 + 0.14 * pick(k, s);
      if (s > 0 && k < 3) continue;   // the right-hand page is not yet filled
      L.sheet(PAINT, INK, s * 0.03 + (s > 0 ? 0 : -len), z, s * 0.03 + (s > 0 ? len : 0), z + 0.012, 0.0412);
    }
  }
  L.box(PAINT, DARK, 0.38, 0, -0.05, 0.56, 0.025, 0.07);
  for (const x of [0.42, 0.52]) L.tube(PAINT, GLASS, x, 0.01, 0.022, 0.025, 0.06, 6);
  L.bar(PAINT, BLACK, [0.36, 0.03, -0.12], [0.2, 0.05, -0.02], 0.01);
  // the bell: a brass dome on a dark foot, its button on top
  L.tube(PAINT, DARK, -0.55, 0, 0.065, 0, 0.012, 10);
  L.tube(PAINT, BRASS, -0.55, 0, 0.055, 0.012, 0.04, 10);
  L.tube(PAINT, BRASS, -0.55, 0, 0.036, 0.04, 0.058, 10);
  L.tube(PAINT, BRASS, -0.55, 0, 0.009, 0.058, 0.078, 6);
}

// --- the barber ---------------------------------------------------------------------------------

/** Under a barber's glass: a marble shelf on brackets with bottles, mugs and brushes, a towel on its rail, a strop. */
function barberShelf(L, { w = 1.0, k = 0 }) {
  const h = w / 2, top = 0.04;
  L.box(PAINT, MARBLE, -h, 0, 0, h, top, 0.28, true);
  for (const x of [-h + 0.08, h - 0.08]) L.box(WOOD, WALNUT, x - 0.02, -0.2, 0, x + 0.02, 0, 0.2);
  const tonics = [[60, 110, 80], [170, 110, 50], [120, 160, 190], [150, 60, 60]];
  for (let i = 0; i < 4; i++) {
    const x = -h + 0.1 + i * 0.105, hh = 0.14 + 0.05 * pick(i, k);
    L.tube(PAINT, tonics[(i + k) % 4], x, 0.2, 0.03, top, top + hh, 6);
    L.tube(PAINT, tonics[(i + k) % 4], x, 0.2, 0.011, top + hh, top + hh + 0.06, 5);
  }
  // two shaving mugs with their brushes, and the soap
  for (const [i, x] of [h - 0.16, h - 0.3].entries()) {
    L.tube(PAINT, WHITE, x, 0.12, 0.042, top, top + 0.09, 8);
    L.box(PAINT, WHITE, x + 0.04, top + 0.025, 0.11, x + 0.065, top + 0.07, 0.13);
    L.bar(PAINT, i ? DARK : WALNUT, [x, top + 0.09, 0.12], [x + 0.03, top + 0.17, 0.14], 0.016);
  }
  L.box(PAINT, [236, 226, 190], -0.05, top, 0.06, 0.03, top + 0.025, 0.12);
  // the towel over its brass rail, two red stripes at its hem; the strop hung from its hook
  L.bar(PAINT, BRASS, [-h + 0.12, -0.14, 0.24], [h - 0.3, -0.14, 0.24], 0.016);
  L.box(PAINT, WHITE, -h + 0.18, -0.52, 0.245, -h + 0.5, -0.135, 0.258);
  for (const yy of [-0.48, -0.44]) L.front(PAINT, RED, -h + 0.18, yy, -h + 0.5, yy + 0.018, 0.2595);
  L.box(PAINT, LEATHER, h - 0.2, -0.62, 0.02, h - 0.14, -0.06, 0.032);
  L.box(PAINT, BRASS, h - 0.185, -0.06, 0.02, h - 0.155, -0.02, 0.04);
}

/** The glass before a barber's chair: a tall plate in a walnut frame with a moulded head. The plate is painted, not silvered. */
function barberGlass(L, { w = 0.8, y0 = 1.12, y1 = 2.3 }) {
  const h = w / 2;
  L.box(WOOD, WALNUT, -h - 0.07, y0 - 0.07, 0, h + 0.07, y1 + 0.07, 0.045, true);
  L.box(WOOD, [78, 54, 40], -h - 0.11, y1 + 0.07, 0, h + 0.11, y1 + 0.15, 0.07, true);
  L.front(PAINT, [176, 190, 196], -h, y0, h, y1, 0.047);
  // the light of the windows across the plate
  L.front(PAINT, [214, 224, 228], -h + 0.08, y0 + 0.1, -h + 0.2, y1 - 0.1, 0.0485);
  L.front(PAINT, [200, 212, 217], -h + 0.26, y0 + 0.1, -h + 0.31, y1 - 0.1, 0.0485);
}

/** What makes a barber's chair of an easy chair: the padded head rest on its rod and the foot rest before it. */
function barberRest(L) {
  L.bar(PAINT, BRASS, [0, 0.95, -0.4], [0, 1.24, -0.4], 0.022);
  L.box(PAINT, LEATHER, -0.13, 1.2, -0.44, 0.13, 1.33, -0.34, true);
  L.box(WOOD, WALNUT, -0.24, 0, 0.58, -0.19, 0.3, 0.86);
  L.box(WOOD, WALNUT, 0.19, 0, 0.58, 0.24, 0.3, 0.86);
  L.box(PAINT, LEATHER, -0.26, 0.3, 0.56, 0.26, 0.36, 0.88, true);
}

/** The customers' own shaving mugs in their rack on the wall, a band of colour and gilt to each. */
function mugRack(L, { w = 1.4, y0 = 1.25, y1 = 2.05, cols = 8, rows = 4 }) {
  const h = w / 2, dw = w / cols, dh = (y1 - y0) / rows, depth = 0.16;
  const bands = [[36, 60, 110], [150, 40, 34], BRASS, [34, 96, 62], BLACK];
  L.box(WOOD, [78, 54, 40], -h, y0, 0, h, y1, 0.02);
  for (let c = 0; c <= cols; c++) { const x = -h + c * dw, t = c % cols ? 0.008 : 0.025; L.box(WOOD, WALNUT, x - t, y0, 0.02, x + t, y1, depth); }
  for (let r = 0; r <= rows; r++) { const yy = y0 + r * dh, t = r % rows ? 0.008 : 0.025; L.box(WOOD, WALNUT, -h, yy - t, 0.02, h, yy + t, depth, true); }
  L.box(WOOD, WALNUT, -h - 0.04, y1 + 0.025, 0, h + 0.04, y1 + 0.09, depth + 0.04, true);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    if (pick(c + 11, r) < 0.1) continue;
    const x = -h + (c + 0.5) * dw, yy = y0 + r * dh + 0.008;
    L.tube(PAINT, WHITE, x, 0.09, 0.04, yy, yy + 0.095, 6);
    L.cyl(PAINT, bands[Math.floor(pick(c, r + 2) * 5)], x, 0.09, 0.0415, yy + 0.03, yy + 0.055, 6, false);
  }
}

/** The pole at the shop's door: red, white and blue winding round it, a ball at each end, on an iron arm. */
function barberPole(L, { y0 = 1.45, y1 = 2.35, out = 0.26, r = 0.065 }) {
  const sides = 12, steps = 14, band = [RED, RED, WHITE, BLUE, BLUE, WHITE];
  for (let j = 0; j < steps; j++) for (let i = 0; i < sides; i++) {
    const a0 = y0 + (y1 - y0) * j / steps, a1 = y0 + (y1 - y0) * (j + 1) / steps;
    const t0 = 2 * Math.PI * i / sides, t1 = 2 * Math.PI * (i + 1) / sides, tm = (t0 + t1) / 2;
    const p = (t, h) => [r * Math.cos(t), h, out + r * Math.sin(t)];
    L.ring(PAINT, band[(i + j) % 6], [p(t0, a0), p(t1, a0), p(t1, a1), p(t0, a1)], [Math.cos(tm), Math.sin(tm)]);
  }
  for (const [h, s] of [[y0, -1], [y1, 1]]) {
    L.cyl(PAINT, BRASS, 0, out, r + 0.012, h - (s < 0 ? 0.04 : 0), h + (s > 0 ? 0.04 : 0), 10);
    L.cyl(PAINT, BRASS, 0, out, 0.045, s < 0 ? h - 0.11 : h + 0.04, s < 0 ? h - 0.04 : h + 0.11, 8);
  }
  for (const h of [y0 + 0.12, y1 - 0.12]) L.bar(PAINT, BLACK, [0, h, 0], [0, h, out - r + 0.01], 0.03);
}

// --- the ticket office --------------------------------------------------------------------------

/** The ticket case: tall narrow holes, each full of one road's printed tickets, a different colour to a road. */
function ticketCase(L, { w, y0 = 1.0, y1 = 2.25, cols = 16, rows = 7 }) {
  const h = w / 2, dw = w / cols, dh = (y1 - y0) / rows, depth = 0.18;
  const stock = [[226, 196, 120], [214, 150, 140], [150, 186, 150], [150, 170, 204], [232, 222, 190], [224, 170, 96], [196, 160, 190]];
  L.box(PAINT, DARK, -h, y0, 0, h, y1, 0.03);
  for (let c = 0; c <= cols; c++) { const x = -h + c * dw, t = c % cols ? 0.008 : 0.03; L.box(WOOD, WALNUT, x - t, y0, 0.03, x + t, y1, depth); }
  for (let r = 0; r <= rows; r++) { const yy = y0 + r * dh, t = r % rows ? 0.008 : 0.03; L.box(WOOD, WALNUT, -h, yy - t, 0.03, h, yy + t, depth, true); }
  L.box(WOOD, WALNUT, -h - 0.05, y1 + 0.03, 0, h + 0.05, y1 + 0.11, depth + 0.05, true);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = -h + (c + 0.5) * dw, yy = y0 + r * dh, v = pick(c + 3, r + 5);
    if (v < 0.08) continue;   // a road sold out
    L.box(PAINT, stock[Math.floor(pick(c, 9) * 7 + r * 0.34) % 7], x - dw * 0.34, yy + 0.012, 0.05, x + dw * 0.34, yy + 0.012 + (dh - 0.03) * (0.35 + 0.6 * v), depth - 0.015);
  }
}

/** The screen along the counter: a walnut frame, brass bars, an opening to each agent with his dating stamp, change and ticket blanks. */
function wicket(L, { w = 2.4, openings = [0] }) {
  const h = w / 2, top = 0.95, n0 = 0.22, at = (x) => openings.some((c) => Math.abs(x - c) < 0.25);
  for (const x of [-h, h]) L.box(WOOD, WALNUT, x - 0.035, 0, n0 - 0.035, x + 0.035, top + 0.06, n0 + 0.035);
  L.box(WOOD, WALNUT, -h - 0.05, top, n0 - 0.05, h + 0.05, top + 0.07, n0 + 0.05, true);
  L.box(WOOD, WALNUT, -h, 0, n0 - 0.02, h, 0.03, n0 + 0.02);
  const m = Math.round(w / 0.085);
  for (let k = 1; k < m; k++) { const x = -h + w * k / m; L.bar(PAINT, BRASS, [x, at(x) ? 0.44 : 0.03, n0], [x, top, n0], 0.012); }
  let from = -h;
  for (const c of [...openings, null]) {
    const to = c === null ? h : c - 0.26;
    L.bar(PAINT, BRASS, [from, 0.42, n0], [to, 0.42, n0], 0.02);
    if (c === null) break;
    from = c + 0.26;
    L.bar(PAINT, BRASS, [c - 0.26, 0.44, n0], [c + 0.26, 0.44, n0], 0.024);
    for (const x of [c - 0.26, c + 0.26]) L.bar(PAINT, BRASS, [x, 0.03, n0], [x, 0.44, n0], 0.024);
    // behind the bars: the dating stamp on its iron stand, a tray of change, a pad of ticket blanks
    L.box(PAINT, BLACK, c + 0.5, 0, -0.14, c + 0.62, 0.03, 0.0);
    L.bar(PAINT, BLACK, [c + 0.56, 0.03, -0.1], [c + 0.56, 0.17, -0.1], 0.03);
    L.box(PAINT, BLACK, c + 0.52, 0.15, -0.13, c + 0.6, 0.19, 0.0);
    L.tube(PAINT, BRASS, c + 0.56, -0.02, 0.022, 0.19, 0.24, 6);
    L.box(WOOD, WALNUT, c - 0.72, 0, -0.16, c - 0.44, 0.035, 0.02);
    for (const [i, col] of [[0, BRASS], [1, SILVER], [2, [170, 110, 70]]]) L.tube(PAINT, col, c - 0.66 + i * 0.08, -0.07, 0.03, 0.035, 0.045 + 0.01 * i, 6);
    L.box(PAINT, [226, 196, 120], c + 0.14, 0, -0.16, c + 0.3, 0.03, -0.04);
    L.box(PAINT, [214, 150, 140], c + 0.16, 0.03, -0.15, c + 0.3, 0.045, -0.05);
  }
}

/** A railroad's time-table in its frame: a coloured head, the columns of trains under it. */
function timetable(L, { w = 0.7, y0 = 1.15, y1 = 2.1, k = 0 }) {
  const h = w / 2, heads = [[168, 44, 38], [36, 60, 110], [30, 30, 30], [34, 96, 62]], sheets = [PAPER, [236, 214, 150], [232, 226, 204], [226, 206, 180]];
  L.box(WOOD, WALNUT, -h - 0.03, y0 - 0.03, 0, h + 0.03, y1 + 0.03, 0.025, true);
  L.front(PAINT, sheets[k % 4], -h, y0, h, y1, 0.027);
  L.front(PAINT, heads[k % 4], -h + 0.03, y1 - 0.17, h - 0.03, y1 - 0.04, 0.029);
  L.front(PAINT, PAPER, -h + 0.08, y1 - 0.125, h - 0.08, y1 - 0.085, 0.031);
  const cols = 3, cw = (w - 0.1) / cols;
  for (let c = 0; c < cols; c++) for (let r = 0; r < 12; r++) {
    const yy = y1 - 0.25 - r * ((y1 - y0 - 0.32) / 12), x = -h + 0.05 + c * cw;
    if (yy < y0 + 0.04) break;
    L.front(PAINT, INK, x + 0.01, yy, x + cw * (0.5 + 0.4 * pick(r + k, c)), yy + 0.014, 0.029);
  }
}

// --- the news stand -----------------------------------------------------------------------------

/** One folded newspaper lying flat: its head across the top, the columns under it. */
function paperFlat(L, u, n, w, d, h0, h1, k) {
  L.box(PAINT, k % 3 ? PAPER : [232, 228, 214], u - w / 2, h0, n - d / 2, u + w / 2, h1, n + d / 2);
  L.sheet(PAINT, BLACK, u - w * 0.4, n + d * 0.28, u + w * 0.4, n + d * 0.4, h1 + 0.0012);
  for (let c = 0; c < 4; c++) L.sheet(PAINT, [150, 148, 146], u - w * 0.42 + c * w * 0.215, n - d * 0.42, u - w * 0.42 + c * w * 0.215 + w * 0.18, n + d * 0.22, h1 + 0.0012);
}

/** The day's papers in piles along the counter, the illustrated weeklies beside them, a cash drawer's bowl. */
function newsCounter(L, { w = 5.6 }) {
  const n = Math.floor(w / 0.62);
  for (let i = 0; i < n; i++) {
    const u = -w / 2 + 0.31 + i * (w / n), v = pick(i, 2);
    if (i === Math.floor(n / 2)) {
      // the clerk's place: the change bowl and a ball of twine
      L.tube(PAINT, TIN, u - 0.1, -0.1, 0.09, 0, 0.04, 8);
      L.tube(PAINT, [196, 170, 120], u + 0.16, -0.08, 0.06, 0, 0.1, 6);
      continue;
    }
    if (i % 4 === 3) {
      // weeklies and magazines in coloured wrappers, fanned
      const covers = [[226, 196, 150], [200, 150, 120], [170, 190, 170], [150, 168, 196], [226, 214, 170]];
      for (let m = 0; m < 4; m++) {
        const uu = u - 0.2 + m * 0.13, nn = 0.02 - m * 0.015, hh = 0.01 + m * 0.012;
        L.box(PAINT, covers[(m + i) % 5], uu - 0.11, hh - 0.01, nn - 0.16, uu + 0.11, hh + 0.004, nn + 0.16);
        L.sheet(PAINT, BLACK, uu - 0.08, nn + 0.08, uu + 0.08, nn + 0.13, hh + 0.0052);
        L.sheet(PAINT, [110, 100, 90], uu - 0.07, nn - 0.1, uu + 0.07, nn + 0.05, hh + 0.0052);
      }
      continue;
    }
    paperFlat(L, u, 0, 0.42, 0.56, 0, 0.05 + 0.16 * v, i);
  }
}

/** Papers hung over their sticks on the wall, as a reading room or a news stand kept them, three rows deep. */
function newsRack(L, { w = 1.8, y0 = 0.75, y1 = 2.2, rows = 3 }) {
  const h = w / 2, dh = (y1 - y0) / rows, per = Math.max(2, Math.round(w / 0.42));
  for (const x of [-h, h]) L.box(WOOD, WALNUT, x - 0.03, y0 - 0.05, 0, x + 0.03, y1 + 0.05, 0.12);
  for (let r = 0; r < rows; r++) {
    const top = y0 + (r + 1) * dh - 0.04;
    L.bar(WOOD, WALNUT, [-h, top, 0.09], [h, top, 0.09], 0.03);
    for (let i = 0; i < per; i++) {
      const u = -h + (i + 0.5) * (w / per), v = pick(i + 7 * r, r), pw = w / per * 0.86, drop = dh * (0.66 + 0.22 * v);
      if (pick(i, r + 20) < 0.12) continue;   // sold
      const tone = v > 0.6 ? [232, 228, 214] : PAPER;
      L.box(PAINT, tone, u - pw / 2, top - drop, 0.1, u + pw / 2, top + 0.018, 0.118);
      L.front(PAINT, BLACK, u - pw * 0.42, top - 0.085, u + pw * 0.42, top - 0.035, 0.1195);
      for (let c = 0; c < 4; c++) L.front(PAINT, [150, 148, 146], u - pw * 0.44 + c * pw * 0.225, top - drop + 0.03, u - pw * 0.44 + c * pw * 0.225 + pw * 0.19, top - 0.11, 0.1195);
    }
  }
}

// --- the table ----------------------------------------------------------------------------------

/** Six oysters with their hinges toward the cut lemon. */
function oysterPlate(L, u, n, h) {
  const top = h + 0.008;
  L.china(u, n, 0.15, top);
  for (let i = 0; i < 6; i++) {
    const turn = i * Math.PI / 3 + pick(u, n);
    shell(L.seafood, u + 0.091 * Math.cos(turn), n + 0.091 * Math.sin(turn), top, turn, i + u + n);
  }
  cutLemon(L.seafood, u, n, top);
}

/** A goblet: stem and bowl. */
function goblet(L, u, n, h) {
  // T-4529: glass, not paint (finish.mjs FINISH_OF_PAINT knows GOBLET_TINT): a foot, the stem and
  // an open bowl, so the cloth shows through it and down into it
  L.disc(PAINT, CRYSTAL, u, n, 0.024, h + 0.003, 6);
  L.cyl(PAINT, CRYSTAL, u, n, 0.005, h + 0.003, h + 0.066, 3, false);
  L.bowl(u, n, h);
}

/** A silver tray, central handle and four cruets. The thin tray leaves
 * the triangle allowance for the flasks' shoulders. */
function castor(L, u, n, h) {
  const tray = h + 0.005;
  L.disc(PAINT, SILVER, u, n, 0.089, tray, 8);
  L.bar(PAINT, SILVER, [u, tray, n], [u, h + 0.252, n], 0.012);
  L.bar(PAINT, SILVER, [u - 0.035, h + 0.252, n], [u + 0.035, h + 0.252, n], 0.014);
  const cruets = [[142, 87, 42], [169, 176, 166], [116, 55, 43], [64, 51, 39]];
  for (let i = 0; i < cruets.length; i++) {
    const t = Math.PI / 4 + Math.PI * i / 2;
    L.cruet(u + 0.052 * Math.cos(t), n + 0.052 * Math.sin(t), tray, cruets[i], i % 2 ? 0.132 : 0.151);
  }
}

/**
 * A table laid for a meal: the white cloth to its fall, a plate, napkin, knife, fork and goblet to
 * each chair, the castor in the middle. `oysters` puts a plate on the half shell at some places and
 * a bowl of crackers by the castor. Local u runs along the table, n across it.
 */
function tableSetting(L, { w = 1.8, d = 1.1, per = 3, oysters = false, k = 0 }) {
  const t = LINEN_HEIGHT_M;
  L.cloth(w, d, per, k, t);
  for (let i = 0; i < per; i++) for (const s of [-1, 1]) {
    const u = (i - (per - 1) / 2) * (w / per), n = s * (d / 2 - 0.17);
    // Local right and away as seen by the diner. Turn the opposite
    // setting halfway round so both guests have the knife on the right.
    const at = (right, away, up = 0.004) => [u + s * right, t + up, n - s * away];
    const halfShell = oysters && pick(i + k, s + 3) > 0.45;
    const offset = halfShell ? 0.175 : 0.146;
    if (halfShell) oysterPlate(L, u, n, t);
    else {
      L.china(u, n, 0.115, t + 0.008);
      // A folded linen triangle with one corner tucked back.
      const left = at(-0.075, -0.05, 0.01), right = at(0.075, -0.05, 0.01);
      const tip = at(0, 0.075, 0.01), peak = at(-0.014, -0.016, 0.045);
      L.fold([left, right, peak], [203, 195, 176]);
      L.fold([right, tip, peak], [255, 253, 245]);
      L.fold([tip, left, peak], [238, 229, 208]);
    }
    for (const x of [-offset, offset]) {
      L.silver([at(x - 0.009, -0.10), at(x + 0.009, -0.10), at(x + 0.004, 0.02), at(x - 0.004, 0.02)]);
    }
    // The fork opens into three tines. The knife's edge faces the plate.
    L.silver([at(-offset - 0.004, 0.02), at(-offset + 0.004, 0.02), at(-offset + 0.014, 0.056), at(-offset - 0.014, 0.056)]);
    for (const x of [-offset - 0.01, -offset, -offset + 0.01]) {
      L.silver([at(x - 0.004, 0.056), at(x + 0.004, 0.056), at(x, 0.099)]);
    }
    L.silver([at(offset - 0.004, 0.02), at(offset + 0.004, 0.02), at(offset + 0.006, 0.106),
      at(offset - 0.005, 0.102), at(offset - 0.012, 0.084)]);
    goblet(L, u + s * offset, n - s * 0.15, t);
  }
  castor(L, 0, 0, t);
  if (oysters) {
    L.tube(PAINT, WHITE, 0.33, 0, 0.09, t, t + 0.06, 6);
    L.disc(PAINT, CRACKER, 0.33, 0, 0.075, t + 0.062, 6);
  }
}

/** The opener's counter: a marble slab, oysters on ice in their tin, plates opened and waiting, lemons, the pepper sauce. */
function oysterBar(L, { w = 6 }) {
  const h = w / 2;
  // The generated bar bays reach 53 mm above the 1.05 m seat. The
  // procedural top is lower but projects another 100 mm at each end.
  const top = 0.06;
  L.marbleSlab(h + 0.11, 0.41, top);
  L.box(PAINT, VEIN, -h - 0.115, -0.03, 0.395, h + 0.115, 0, 0.415);
  for (const [j, u0] of [-h + 0.75, 0.45].entries()) {
    // the tin of oysters in the shell on broken ice
    L.box(PAINT, TIN, u0 - 0.42, top, -0.3, u0 + 0.42, top + 0.09, 0.12);
    L.sheet(PAINT, ICE, u0 - 0.4, -0.28, u0 + 0.4, 0.1, top + 0.092);
    for (let i = 0; i < 14; i++) {
      const u = u0 - 0.33 + (i % 7) * 0.11 + 0.02 * pick(i, j), n = -0.2 + Math.floor(i / 7) * 0.2 + 0.05 * pick(j, i);
      shell(L.seafood, u, n, top + 0.092, Math.PI * pick(i, j + 2), i, true);
    }
  }
  for (const [i, u] of [-h + 1.75, -h + 2.2, 1.35, 1.8].entries()) if (u < h - 0.2) {
    const n = 0.14 + 0.05 * (i % 2);
    L.cyl(PAINT, WHITE, u, n, 0.14, top, top + 0.008, 16, false);
    oysterPlate(L, u, n, top);
  }
  // clean plates, the lemons, the cruets, the opener's knife and his board
  for (const u of [-0.55, -0.3]) if (Math.abs(u) < h) {
    const high = top + 0.1 + 0.05 * pick(u * 10, 1);
    L.cyl(PAINT, WHITE, u, -0.14, 0.11, top, high, 16, false);
    L.china(u, -0.14, 0.11, high);
  }
  L.tube(PAINT, WHITE, -0.1, 0.2, 0.1, top, top + 0.06, 8);
  for (let i = 0; i < 5; i++) cutLemon(L.seafood, -0.15 + 0.06 * (i % 3), 0.17 + 0.06 * Math.floor(i / 3), top + 0.06);
  for (const [i, c] of [[150, 40, 34], [150, 90, 40], [60, 50, 40]].entries()) {
    L.cruet(0.12 + i * 0.07, 0.24, top, c, i === 1 ? 0.18 : 0.2);
  }
  L.box(WOOD, WALNUT, h - 0.9, top, -0.28, h - 0.45, top + 0.03, 0.02);
  L.bar(PAINT, SILVER, [h - 0.8, top + 0.04, -0.2], [h - 0.62, top + 0.04, -0.08], 0.014);
  L.bar(WOOD, WALNUT, [h - 0.62, top + 0.04, -0.08], [h - 0.54, top + 0.04, -0.03], 0.024);
  for (let i = 0; i < 3; i++) shell(L.seafood, h - 0.82 + 0.1 * i, -0.2 + 0.07 * (i % 2), top + 0.03, i, i);
}

/** Oysters heaped in the shell on a barrel's head (or any stand `r` across). */
function shellHeap(L, { r = 0.26 }) {
  // Two low rings on the barrel, then a smaller crown over their join.
  for (let i = 0; i < 16; i++) {
    const outer = i < 10, crown = i >= 14, count = outer ? 10 : crown ? 2 : 4;
    const t = Math.PI * 2 * i / count + (outer ? 0 : 0.4);
    const ring = r * (outer ? 0.61 : crown ? 0.38 : 0.25);
    shell(L.seafood, ring * Math.cos(t), ring * Math.sin(t), crown ? 0.016 : 0, t, i, true);
  }
}

/** A sideboard set for service: plates in piles, a row of goblets, covered dishes, the plated urn, a tureen. */
function serviceWare(L, { w = 1.6, k = 0 }) {
  const h = w / 2;
  L.box(PAINT, [236, 232, 222], -h, 0, -0.26, h, 0.008, 0.26);
  for (const [i, u] of [-h + 0.16, -h + 0.42].entries()) L.tube(PAINT, WHITE, u, 0.05, 0.11, 0.008, 0.12 + 0.07 * pick(i, k), 7);
  for (let i = 0; i < 5; i++) goblet(L, -h + 0.14 + i * 0.09, -0.16, 0.008);
  // the urn: a plated body on a foot, its lid and tap
  const u0 = k % 2 ? 0.05 : -0.02;
  L.tube(PAINT, SILVER, u0, 0.12, 0.06, 0.008, 0.045, 6);
  L.tube(PAINT, SILVER, u0, 0.12, 0.1, 0.045, 0.25, 7);
  L.tube(PAINT, SILVER, u0, 0.12, 0.065, 0.25, 0.29, 6);
  L.tube(PAINT, DARK, u0, 0.12, 0.016, 0.29, 0.32, 5);
  L.bar(PAINT, SILVER, [u0, 0.09, 0.2], [u0, 0.07, 0.27], 0.02);
  // two covered dishes and the tureen
  for (const u of [h - 0.62, h - 0.36]) {
    L.tube(PAINT, SILVER, u, 0.04, 0.115, 0.008, 0.04, 6);
    L.tube(PAINT, SILVER, u, 0.04, 0.1, 0.04, 0.09, 6);
    L.tube(PAINT, SILVER, u, 0.04, 0.06, 0.09, 0.12, 6);
    L.tube(PAINT, SILVER, u, 0.04, 0.014, 0.12, 0.15, 4);
  }
  L.tube(PAINT, WHITE, h - 0.13, 0.03, 0.1, 0.008, 0.11, 6);
  L.tube(PAINT, WHITE, h - 0.13, 0.03, 0.075, 0.11, 0.14, 6);
  L.tube(PAINT, WHITE, h - 0.13, 0.03, 0.018, 0.14, 0.17, 4);
  // folded napkins
  for (let i = 0; i < 3; i++) L.box(PAINT, [252, 251, 248], h - 0.5 + i * 0.01, 0.008 + i * 0.022, -0.22, h - 0.3 + i * 0.01, 0.028 + i * 0.022, -0.08);
}

// --- the hatter ---------------------------------------------------------------------------------

function hat(L, u, n, h, kind, k) {
  L.cyl(WOOD, WALNUT, u, n, 0.016, h, h + 0.07, 4, false);
  const y = h + 0.07;
  if (kind === 0) {           // a silk hat
    L.tube(PAINT, BLACK, u, n, 0.125, y, y + 0.012, 8);
    L.tube(PAINT, BLACK, u, n, 0.082, y + 0.012, y + 0.17, 8);
    L.cyl(PAINT, [58, 52, 50], u, n, 0.085, y + 0.012, y + 0.04, 8, false);
  } else if (kind === 1) {    // a soft felt, brown or grey
    const c = k % 2 ? [96, 74, 56] : [112, 110, 108];
    L.tube(PAINT, c, u, n, 0.135, y, y + 0.012, 8);
    L.tube(PAINT, c, u, n, 0.085, y + 0.012, y + 0.09, 8);
    L.tube(PAINT, c, u, n, 0.06, y + 0.09, y + 0.115, 8);
    L.cyl(PAINT, DARK, u, n, 0.088, y + 0.012, y + 0.035, 8, false);
  } else if (kind === 2) {    // a cloth cap with its peak
    const c = k % 2 ? [52, 58, 78] : [70, 66, 60];
    L.tube(PAINT, c, u, n, 0.095, y, y + 0.055, 8);
    L.box(PAINT, BLACK, u - 0.06, y, n + 0.07, u + 0.06, y + 0.012, n + 0.15);
  } else {                    // a straw with a dark band
    L.tube(PAINT, [224, 200, 140], u, n, 0.14, y, y + 0.01, 8);
    L.tube(PAINT, [224, 200, 140], u, n, 0.085, y + 0.01, y + 0.085, 8);
    L.cyl(PAINT, k % 2 ? BLUE : BLACK, u, n, 0.088, y + 0.01, y + 0.035, 8, false);
  }
}

/** A hatter's wall: walnut shelves of hats and caps on their stands, band-boxes under them. */
function hatShelves(L, { w = 3, k = 0 }) {
  const h = w / 2, depth = 0.3, levels = [0.82, 1.24, 1.66];
  L.box(WOOD, WALNUT, -h, 0.1, 0, h, 2.1, 0.045);
  for (const x of [-h, h]) L.box(WOOD, WALNUT, x - 0.02, 0, 0, x + 0.02, 2.1, depth);
  for (const yy of [0.1, ...levels]) L.box(WOOD, WALNUT, -h, yy - 0.025, 0.045, h, yy, depth, true);
  L.box(WOOD, WALNUT, -h - 0.05, 2.1, 0, h + 0.05, 2.18, depth + 0.05, true);
  const per = Math.floor((w - 0.1) / 0.36);
  for (const [r, yy] of levels.entries()) for (let i = 0; i < per; i++) {
    hat(L, -h + 0.05 + (i + 0.5) * ((w - 0.1) / per), 0.16, yy, (i + r * 2 + k) % 4 === 3 && r ? 2 : (i + r + k) % 4, i + r);
  }
  // band-boxes on the bottom board, some two high
  const boxes = [[226, 206, 160], [170, 186, 200], [214, 170, 160], [196, 200, 170]], m = Math.floor((w - 0.1) / 0.4);
  for (let i = 0; i < m; i++) {
    const u = -h + 0.05 + (i + 0.5) * ((w - 0.1) / m), c = boxes[(i + k) % 4], two = pick(i, k + 3) > 0.5;
    for (let j = 0; j < (two ? 2 : 1); j++) {
      const y0 = 0.1 + j * 0.27;
      L.tube(PAINT, c, u, 0.16, 0.15 - 0.02 * j, y0, y0 + 0.22, 8);
      L.tube(PAINT, c.map((v) => Math.round(v * 0.85)), u, 0.16, 0.158 - 0.02 * j, y0 + 0.22, y0 + 0.265, 8);
    }
  }
}

const DRAW = { counter_front: counterFront, barber_glass: barberGlass, barber_rest: barberRest, mug_rack: mugRack, key_rack: keyRack, register, barber_shelf: barberShelf, barber_pole: barberPole, ticket_case: ticketCase, wicket,
  timetable, news_counter: newsCounter, news_rack: newsRack, table_setting: tableSetting, oyster_bar: oysterBar, shell_heap: shellHeap,
  service_ware: serviceWare, hat_shelves: hatShelves };
export const FIXTURE_KINDS = Object.keys(DRAW);

/**
 * T-4529: the settings for the dining rooms the furnishing laid out in rows (furnish.mjs
 * diningSets): a laid cloth on every table and the service on each sideboard, as the Sherman's
 * great dining room is authored. A room put to a business's use, or with settings of its own, is
 * left as it is. `plan` is the furnished plan. All of it is reconstructed.
 */
export function laidTables(plan) {
  const kinds = new Map((plan.rooms ?? []).map((r) => [r.id, r])), own = new Set((plan.fixtures ?? []).map((f) => f.room));
  const out = [];
  for (const s of plan.slots ?? []) {
    const r = kinds.get(s.room);
    if (r?.kind !== 'hotel_dining' || r.use || own.has(r.id)) continue;
    const kind = s.piece === 'dining_table' ? 'table_setting' : s.piece === 'sideboard' ? 'service_ware' : null;
    if (kind) out.push({ room: r.id, kind, at: [...s.at], facing_deg: s.facing_deg, y: s.height_m, k: out.length,
      grade: 'reconstructed', sources: [], basis: 'reconstructed' });
  }
  return out;
}

/** Draws a hotel room's fixtures (plan.fixtures: { room, kind, at, facing_deg, y, ... }) into its batches. */
export function drawHotelPublicDecor(B, plan, room, tags) {
  const mine = plan.fixtures?.filter((f) => f.room === room.id);
  if (!mine?.length) return;
  const D = painter(B, room, tags, { timber: true }), floor = plan.levels[room.level].floor_m;
  const surface = (pts, uv, tint, pattern, finish = FINISH.plain, normals = null) =>
    B.poly(PAINT, room.level, pts, uv.map(([x, y]) => [x * REPEAT_M, y * REPEAT_M]),
      [0, 1, 0], tags.trim, tint, pattern, finish, normals);
  for (const f of mine) {
    const L = frameOf(D, f.at, f.facing_deg ?? 0, floor + (f.y ?? 0), surface);
    DRAW[f.kind](L, f);
  }
}

/**
 * The helpers a hotel's plan module authors a public room with: `seat` stands a kit piece on the
 * floor (it holds the visitor off), `raised` sets one on a shelf, a counter or a wall, walked
 * under, and `fix` names a fixture this module draws. All of it is reconstructed.
 */
export function authoring(levels) {
  const seats = [], fixtures = [];
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const REC = { grade: 'reconstructed', sources: [], basis: 'reconstructed' };
  const seat = (id, room, level, piece, at, facing_deg, footprint, height_m, tags = []) => seats.push({ id, room, group: 'authored', piece,
    anchor: 'centre', at: at.map(r3), floor_m: r3(levels[level].floor_m), facing_deg, footprint, height_m, blocks: piece !== 'carpet_square', tags, ...REC });
  const raised = (id, room, level, piece, at, facing_deg, y, footprint, height_m, tags = ['hung']) => seats.push({ id, room, group: 'authored', piece,
    anchor: 'centre', at: at.map(r3), floor_m: r3(levels[level].floor_m + y), facing_deg, footprint, height_m, blocks: false, tags, ...REC });
  const fix = (room, kind, at, facing_deg, more = {}) => fixtures.push({ room, kind, at: at.map(r3), facing_deg, ...more, ...REC });
  return { seats, fixtures, seat, raised, fix };
}
