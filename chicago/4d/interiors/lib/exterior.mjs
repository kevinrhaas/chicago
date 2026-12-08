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

/** Floor levels (metres above the base) for a building of eave height h. */
export function levels(t, eave_m) {
  const bands = storeyBands(t);
  const sum = bands.reduce((a, b) => a + b, 0);
  const out = [0];
  for (const b of bands) out.push(out[out.length - 1] + (eave_m * b) / sum);
  return out;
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
        const head = storefront ? storey - 0.4 : (size.head ?? Math.min(storey - 0.45, 3.6));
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
  return { levels: levels(t, eave_m ?? th).map(round), openings: out };
}

export const round = (v) => Math.round(v * 1000) / 1000;
