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
    if (Object.entries(v.when ?? {}).every(([k, x]) => meets(k, x, b))) return v;
  }
  return t;
}

/**
 * Whether building b meets one bound of a variant's `when`. T-4113: `sheet_storeys` is met
 * by a building the 1868-9 Sanborn sheet reads at exactly that many storeys (its
 * `sheet_storeys`, written by generators/city_1871_emit.py), and by no other.
 */
function meets(k, x, b) {
  if (k === 'share_by_id') return idShare(b?.id) < x;
  if (k === 'sheet_storeys') return b?.sheet_storeys === x;
  return b[WHEN[k]] < x;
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
// A window and a shop's glass (`glass`) are the glass their cell paints (T-4071, glassOf below).
const SIZE = {
  window: { glass: true, portal: 'window' },
  window2: { glass: true, portal: 'window' },
  door: { w: 1.1, sill: 0, head: 2.45, portal: 'street_door' },
  loading: { w: 1.8, sill: 0, head: 2.6, portal: 'street_door' },
  hoist: { w: 1.4, sill: 0, head: 2.3, portal: 'hoist_door' },
  shop: { glass: true, portal: 'window' },
};
const PILASTERS_M = 0.34;

// --- T-4071: the glass the town paints ------------------------------------------------------
// A window is drawn as a picture in its bay's atlas cell (make_atlas, front_cell,
// italianate_window and italianate_shop in generators/city_context_emit.py), and the face of
// the bay shows the whole cell less its gutter (Mesh.face: GUTTER of the cell each side). So
// the opening a visitor sees from the street is the painted glass, in the bay's own width and
// its storey's own height. These are those pictures' glass, in pixels of the DRAW_TILE (128 px)
// they are drawn at: `x` the jambs [left, right) as the face runs from the bay's start, `top`
// the crown (the highest glass), `spring` where an arched head springs (the top of the square
// part), `sill` the foot of the glass, all from the cell's top; `head` its form; `lights` the
// panes across and up, as the sash bars are drawn; `meeting` where the bar at mid-height is the
// thicker meeting rail of a double-hung sash. tools/test_interiors_windows.mjs draws each cell
// with the generator's own code and holds these to the glass it paints.
export const DRAW_TILE = 128;
export const GUTTER = 0.015;
export const GLASS_PX = {
  window: {
    brick: { x: [37, 92], top: 19, spring: 26, sill: 101, head: 'segmental', lights: [2, 2], meeting: true },
    stone: { x: [37, 92], top: 19, spring: 26, sill: 101, head: 'segmental', lights: [2, 2], meeting: true },
    timber: { x: [37, 92], top: 26, spring: 26, sill: 101, head: 'flat', lights: [2, 2], meeting: false },
    weathered: { x: [37, 92], top: 26, spring: 26, sill: 101, head: 'flat', lights: [2, 2], meeting: false },
  },
  window2: {
    brick: { x: [38, 91], top: 33, spring: 33, sill: 103, head: 'flat', lights: [2, 2], meeting: true },
    stone: { x: [40, 89], top: 14, spring: 38, sill: 103, head: 'round', lights: [2, 2], meeting: true },
    timber: { x: [44, 85], top: 28, spring: 28, sill: 101, head: 'flat', lights: [3, 4], meeting: true },
    weathered: { x: [44, 85], top: 41, spring: 41, sill: 83, head: 'flat', lights: [2, 2], meeting: false },
  },
  shop: {
    brick: { x: [9, 119], top: 31, spring: 31, sill: 106, head: 'flat', lights: [2, 1], meeting: false },
    stone: { x: [9, 119], top: 31, spring: 31, sill: 106, head: 'flat', lights: [2, 1], meeting: false },
    timber: { x: [15, 114], top: 26, spring: 26, sill: 117, head: 'flat', lights: [2, 2], meeting: false },
    weathered: { x: [15, 114], top: 26, spring: 26, sill: 117, head: 'flat', lights: [2, 2], meeting: false },
  },
};
/** A pixel row or column of the cell to the fraction of the face it falls at (0 at the cell's left or top). */
const faceAt = (px) => (px / DRAW_TILE - GUTTER) / (1 - 2 * GUTTER);
/**
 * The painted glass of a `window`, `window2` or `shop` cell for a template's family, as
 * fractions of its face: { x0, x1 } along the face from the bay's start, { sill, spring, head }
 * up it from the foot; with the head's form, lights and meeting rail. Null for any other cell.
 */
export function glassOf(t, kind) {
  const g = GLASS_PX[kind]?.[t.material];
  if (!g) return null;
  return { x0: faceAt(g.x[0]), x1: faceAt(g.x[1]), sill: 1 - faceAt(g.sill), spring: 1 - faceAt(g.spring), head: 1 - faceAt(g.top),
    form: g.head, lights: g.lights, meeting: g.meeting };
}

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
        const blind = attached && side >= 2;
        // T-4071: a window, and a shop's glass, is the glass its cell paints (glassOf)
        const glass = size.glass ? glassOf(t, kind) : null;
        // the shop door fills its bay between the pilasters, in its recessed entry under the
        // storefront's cornice, as city_context_emit.py draws it
        const storefront = t.shop && side === 0 && floor === 0;
        const ow = storefront ? Math.max(0.6, bw - PILASTERS_M) : Math.min(size.w ?? 0, bw - 0.3);
        const [f0, f1] = glass ? [glass.x0, glass.x1] : [(bw - ow) / 2 / bw, 1 - (bw - ow) / 2 / bw];
        const edge = [
          [p[0] + (q[0] - p[0]) * f0, p[1] + (q[1] - p[1]) * f0],
          [p[0] + (q[0] - p[0]) * f1, p[1] + (q[1] - p[1]) * f1],
        ].map(([x, z]) => [round(x * sx), round(z * sz)]);
        const head = glass ? glass.head * storey : storefront ? storey - 0.4
          : (floor === 0 && DOOR_CELL[kind] && !t.shop) ? drawnHead(kind, size.head, storey) : size.head;
        const o = {
          side, floor, bay, kind: blind ? 'blind' : kind,
          portal: blind ? 'blind' : size.portal,
          edge,
          sill_m: round((glass ? glass.sill * storey : size.sill) * sy),
          head_m: round(head * sy),
        };
        if (glass && !blind) o.glazing = { head: glass.form, spring_m: round(glass.spring * storey * sy), lights: glass.lights, meeting: glass.meeting };
        out.push(o);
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


/**
 * The openings drawn in the roof: a mansard's dormer windows and a cottage's gable window
 * (T-4102), each answered from the room under the roof (storey `t.storeys`). The dormer stands
 * 0.22 m proud of the front wall as drawn; its window is placed in the wall line, where the
 * room under it meets the front.
 */
export function roofOpenings(t, { width_m, depth_m, eave_m } = {}) {
  const sx = (width_m ?? t.width_m) / t.width_m, sy = (eave_m ?? t.eave_m) / t.eave_m;
  const zf = round(-(depth_m ?? t.depth_m) / 2);
  // the dormer's face, and the gable window's, show the family's window cell (T-4071: glassOf)
  const g = glassOf(t, 'window');
  return [...dormers(t), ...gableWindows(t)].map((dm, bay) => {
    const fw = dm.x[1] - dm.x[0], fh = dm.y[1] - dm.y[0];
    const xa = dm.x[0] + fw * g.x0, xb = dm.x[0] + fw * g.x1;
    return {
      side: 0, floor: t.storeys, bay, kind: t.roof === 'mansard' ? 'dormer' : 'gable_window', portal: 'window',
      edge: [[round(xa * sx), zf], [round(xb * sx), zf]],
      sill_m: round((dm.y[0] + fh * g.sill - t.eave_m) * sy),
      head_m: round((dm.y[0] + fh * g.head - t.eave_m) * sy),
      glazing: { head: g.form, spring_m: round((dm.y[0] + fh * g.spring - t.eave_m) * sy), lights: g.lights, meeting: g.meeting },
    };
  });
}
