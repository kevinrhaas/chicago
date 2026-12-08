// The openings an interior must answer, read from the same rules that draw the outside.
//
// storeyBands and bayKind are ports of storey_bands and bay_kind in
// generators/city_context_emit.py (T-3947-fronts), and tools/test_interiors_plan.mjs holds
// the two to the same answers for every kit template, so a window drawn outside always
// has its opening inside. Frame: x across the width (+X), z from the front wall at
// -depth/2 to the back wall at +depth/2, y up from the base of the walls (docs/INTERIORS.md).

export function storeyBands(t) {
  const n = t.storeys;
  if (n === 1) return [1.0];
  if (t.shop) return n === 2 ? [1.32, 1.0] : [1.32, 1.12, ...Array(n - 3).fill(1.0), 0.94];
  if (t.warehouse || t.factory) return [1.18, ...Array(n - 1).fill(1.0)];
  if (t.material === 'brick' || t.material === 'stone') return [1.08, ...Array(n - 1).fill(1.0)];
  return Array(n).fill(1.0);
}

const mod = (a, b) => ((a % b) + b) % b;   // Python's % for the parity tests below

/** side: 0 front, 1 back, 2 and 3 the flanks. */
export function bayKind(t, side, floor, bay, cols) {
  const fam = t.material, mid = Math.floor(cols / 2);
  const shop = !!t.shop, ware = !!t.warehouse, works = !!t.factory;
  const trade = shop || ware || works;
  const n = t.storeys;
  if (side === 0) {
    if (floor === 0) {
      if (shop) return bay === mid ? 'door' : 'shop';
      if (ware) return mod(bay - mid, 2) === 0 ? 'loading' : 'window';
      if (works) return bay === mid ? 'loading' : (bay === 1 || bay === cols - 2) ? 'door' : 'window';
      return bay === mid ? 'door' : 'window2';
    }
    if (ware && bay === mid) return 'hoist';
    if (works) return 'window';
    if (fam === 'timber' || fam === 'weathered') return 'window2';
    if (fam === 'stone') return (floor % 2 === 1 || floor === n - 1) ? 'window2' : 'window';
    return floor === 1 ? 'window2' : 'window';
  }
  if (side === 1) {
    if (trade) {
      if (floor === 0) return mod(bay - mid, 2) === 0 ? 'loading' : 'window';
      return (bay === mid && fam !== 'weathered') ? 'hoist' : 'window';
    }
    if (floor === 0 && bay === mid) return 'door';
  }
  return fam === 'timber' ? 'window2' : 'window';
}

// T-4102: a house's principal floor stands at its stoop's or porch's landing, and its storeys
// run from there to the eave (LANDING and landing() in generators/city_context_emit.py, template
// metres, scaled with the building). Shops, warehouses and works stand at grade.
export const LANDING = {
  brick_rowhouse: 1.36, brick_mansard: 1.19, villa_hip: 1.02, brick_cottage: 0.51,
  timber_cottage: 0.34, timber_house: 0.51, timber_hip: 0.34,
};
export function landing(t) {
  if (t.shop || t.warehouse || t.factory) return 0;
  return LANDING[t.id] ?? 0.34;
}

/** Floor levels (metres above the base) for a building of eave height h: the principal
 *  floor first (at the landing), then each storey's, up to the eave (storey_levels). */
export function levels(t, eave_m) {
  const bands = storeyBands(t);
  const sum = bands.reduce((a, b) => a + b, 0);
  const base = landing(t) * eave_m / t.eave_m;
  const out = [base];
  for (const b of bands) out.push(out[out.length - 1] + ((eave_m - base) * b) / sum);
  return out;
}

/**
 * T-4102: the template form the town draws a building with: the first of the template's size
 * variants (kit.json `variants`) whose `when` bounds the building is under, else the template
 * itself. city-context.js chooses the same way.
 */
const WHEN = { eave_below_m: 'eave_m', width_below_m: 'width_m' };
export function formOf(t, b) {
  for (const v of t?.variants ?? []) {
    if (Object.entries(v.when ?? {}).every(([k, x]) => (k === 'share_by_id' ? idShare(b?.id) < x : b[WHEN[k]] < x))) return v;
  }
  return t;
}

/**
 * T-4102: where a building's id falls in [0, 1), for a variant drawn on a share of a kit's
 * buildings (`when: {share_by_id}`): FNV-1a over `share:` and the id, over 2^32. The same id
 * always falls in the same place; city-context.js, tools/lay_1871_street_furniture.py and
 * tools/kit_street_view.py compute it the same way. A building with no id is in no share.
 */
export function idShare(id) {
  if (typeof id !== 'string') return 1;
  const s = `share:${id}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) / 4294967296;
}

// T-4102: a walked door's leaf in its atlas cell (DOOR_CELL in city_context_emit.py): the face
// of a door bay shows the cell from lower down where its storey is too short for the leaf to
// reach the door's head, no lower than the frame's top; this is the head it then draws.
const DOOR_CELL = {
  door: { frame_top: 0.24 - 4 / 128, leaf_top: 0.24 + 1 / 8 },
  loading: { frame_top: 0.22 - 4 / 128, leaf_top: 0.22 + 1 / 8 },
};
export function drawnHead(kind, head, storey) {
  const c = DOOR_CELL[kind];
  return Math.min(head, storey * (1 - c.leaf_top) / (1 - c.frame_top));
}

// Opening sizes inside each bay at the template's own size: width (m), sill and head above
// the storey's floor (m). A building is drawn as its template instanced and scaled to its own
// width, depth and eave (city-context.js), so its openings are these, scaled the same way.
// The shop glass and the shop door fill the bay between its pilasters (0.17 m each side), as
// city_context_emit.py draws the storefront and the door in its recessed entry.
const SIZE = {
  window: { w: 1.0, sill: 0.85, head: 2.55, portal: 'window' },
  window2: { w: 1.0, sill: 0.85, head: 2.55, portal: 'window' },
  door: { w: 1.1, sill: 0, head: 2.45, portal: 'street_door' },
  loading: { w: 1.8, sill: 0, head: 2.6, portal: 'street_door' },
  hoist: { w: 1.4, sill: 0, head: 2.3, portal: 'hoist_door' },
  shop: { w: null, sill: 0.45, head: null, portal: 'window' },
};
const PILASTERS_M = 0.34;

/**
 * Every opening of a building's walls, storey by storey, in the building's own frame.
 * opts.attached: a building in an attached row; its flank bays are party wall (kind 'blind').
 */
export function exteriorOpenings(t, { width_m, depth_m, eave_m, attached = false } = {}) {
  const tw = t.width_m, td = t.depth_m, th = t.eave_m;
  const sx = (width_m ?? tw) / tw, sz = (depth_m ?? td) / td, sy = (eave_m ?? th) / th;
  const lv = levels(t, th);
  const sides = [
    [[-tw / 2, -td / 2], [tw / 2, -td / 2], t.front_bays],
    [[tw / 2, td / 2], [-tw / 2, td / 2], t.front_bays],
    [[-tw / 2, td / 2], [-tw / 2, -td / 2], t.side_bays],
    [[tw / 2, -td / 2], [tw / 2, td / 2], t.side_bays],
  ];
  const out = [];
  sides.forEach(([a, b, cols], side) => {
    for (let floor = 0; floor < t.storeys; floor++) {
      const storey = lv[floor + 1] - lv[floor];
      for (let bay = 0; bay < cols; bay++) {
        const p = [a[0] + (b[0] - a[0]) * bay / cols, a[1] + (b[1] - a[1]) * bay / cols];
        const q = [a[0] + (b[0] - a[0]) * (bay + 1) / cols, a[1] + (b[1] - a[1]) * (bay + 1) / cols];
        const kind = bayKind(t, side, floor, bay, cols);
        const size = SIZE[kind];
        const bw = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const storefront = t.shop && side === 0 && floor === 0;
        const ow = storefront ? Math.max(0.6, bw - PILASTERS_M) : Math.min(size.w, bw - 0.3);
        const f = (bw - ow) / 2 / bw;
        const edge = [
          [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f],
          [p[0] + (q[0] - p[0]) * (1 - f), p[1] + (q[1] - p[1]) * (1 - f)],
        ].map(([x, z]) => [round(x * sx), round(z * sz)]);
        const blind = attached && side >= 2;
        const head = storefront ? storey - 0.4
          : (floor === 0 && DOOR_CELL[kind] && !t.shop) ? drawnHead(kind, size.head, storey)
            : (size.head ?? Math.min(storey - 0.45, 3.6));
        out.push({
          side, floor, bay, kind: blind ? 'blind' : kind,
          portal: blind ? 'blind' : size.portal,
          edge,
          sill_m: round(size.sill * sy),
          head_m: round(head * sy),
        });
      }
    }
  });
  out.push(...roofOpenings(t, { width_m, depth_m, eave_m }));
  return { levels: levels(t, eave_m ?? th).map(round), openings: out };
}

export const round = (v) => Math.round(v * 1000) / 1000;

// --- The roof (T-4082) --------------------------------------------------------------------
// Ports of the gable, hip and mansard in build_mesh (generators/city_context_emit.py), which
// tools/test_interiors_plan.mjs holds to the mesh the generator draws. Template frame: the
// roof starts at the eave and overhangs every wall by OVER_M.

const OVER_M = 0.34;

/**
 * The roof's outer surface: a function (x, z) giving its height above the eave (m), in the
 * building's own frame and size; null for a flat roof, which has no room under it.
 */
export function roofHeight(t, { width_m, depth_m, eave_m } = {}) {
  const tw = t.width_m, td = t.depth_m;
  const sx = (width_m ?? tw) / tw, sz = (depth_m ?? td) / td, sy = (eave_m ?? t.eave_m) / t.eave_m;
  const hx = tw / 2 + OVER_M, hz = td / 2 + OVER_M, rise = t.rise_m;
  // distances in from the eave lines, template metres
  const ins = (x, z) => [hx - Math.abs(x / sx), hz - Math.abs(z / sz)];
  if (t.roof === 'gable') return (x, z) => sy * rise * Math.max(0, ins(x, z)[0]) / hx;
  if (t.roof === 'hip') {
    const r = Math.min(tw / 2, td / 2);
    return (x, z) => { const [dx, dz] = ins(x, z); return sy * rise * Math.max(0, Math.min(dx / hx, dz / r)); };
  }
  if (t.roof === 'mansard') {
    const inset = Math.min(1.3, tw * 0.2);
    return (x, z) => { const [dx, dz] = ins(x, z); return sy * rise * Math.max(0, Math.min(1, dx / inset, dz / inset)); };
  }
  return null;
}

/**
 * T-4102: the window in the front gable of a cottage of one and a half storeys (a form with
 * `gable_window`), which lights its half storey, as build_mesh draws it: a face standing
 * GABLE_WINDOW_OUT_M proud of the gable, boxed as a dormer is, in the template frame.
 */
const GABLE_WINDOW = { half_w: 0.65, y: [0.35, 2.05] };
const GABLE_WINDOW_OUT_M = 0.03;
export function gableWindows(t) {
  if (!t.gable_window || t.roof !== 'gable') return [];
  const z = -t.depth_m / 2 - GABLE_WINDOW_OUT_M;
  return [{ x: [-GABLE_WINDOW.half_w, GABLE_WINDOW.half_w], y: [t.eave_m + GABLE_WINDOW.y[0], t.eave_m + GABLE_WINDOW.y[1]], z: [z, z] }];
}

/** A mansard's two front dormers as build_mesh draws them: boxes in the template frame. */
export function dormers(t) {
  if (t.roof !== 'mansard') return [];
  const z0 = -t.depth_m / 2 - OVER_M;
  return [-t.width_m * 0.25, t.width_m * 0.25].map((x) => ({
    x: [x - 0.55, x + 0.55], y: [t.eave_m + 0.45, t.eave_m + 1.9], z: [z0 + 0.12, z0 + 0.85],
  }));
}

// The window cell's glass, as fractions of the face it is drawn on (front_cell, "window").
const GLASS = { x: [0.29, 0.71], top: 0.20, bottom: 0.78 };

/**
 * The openings drawn in the roof: a mansard's dormer windows and a cottage's gable window
 * (T-4102), each answered from the room under the roof (storey `t.storeys`). The dormer stands
 * 0.22 m proud of the front wall as drawn; its window is placed in the wall line, where the
 * room under it meets the front.
 */
export function roofOpenings(t, { width_m, depth_m, eave_m } = {}) {
  const sx = (width_m ?? t.width_m) / t.width_m, sy = (eave_m ?? t.eave_m) / t.eave_m;
  const zf = round(-(depth_m ?? t.depth_m) / 2);
  return [...dormers(t), ...gableWindows(t)].map((dm, bay) => {
    const fw = dm.x[1] - dm.x[0], fh = dm.y[1] - dm.y[0];
    const xa = dm.x[0] + fw * GLASS.x[0], xb = dm.x[0] + fw * GLASS.x[1];
    return {
      side: 0, floor: t.storeys, bay, kind: t.roof === 'mansard' ? 'dormer' : 'gable_window', portal: 'window',
      edge: [[round(xa * sx), zf], [round(xb * sx), zf]],
      sill_m: round((dm.y[1] - fh * GLASS.bottom - t.eave_m) * sy),
      head_m: round((dm.y[1] - fh * GLASS.top - t.eave_m) * sy),
    };
  });
}
