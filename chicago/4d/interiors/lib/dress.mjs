// T-4074: dress every room with textiles, wall pieces, small objects and wear.
//
// furnish.mjs (T-4073) stands a room's furniture; dressPlan() lays over it what makes the room
// lived in, from the dressing kit (interiors/furniture/dressing-kit.json), in four layers:
//
//   textile  rugs and mats on the floor, covers on tables and beds, curtains at the windows,
//            sacking over the goods, a coat on a peg
//   wall     prints, a looking glass, a notice, a map, a clock, hung on a wall
//   small    things on a table, desk, counter, shelf or stove, and a few on the floor beside a
//            piece (a spittoon by the desk, a coal scuttle by the stove, a broom by the wall)
//   wear     decals: boards worn from the door, a scuffed threshold, soot over the stove, water
//            before the washstand, grease before the range
//
// They go into the plan's `fittings[]` (the contract's place for what a room holds beyond its
// furniture: the anachronism gate reads its tags, and the portal culling keeps it with its room).
// Each fitting: `id`, `room`, `layer`, `piece`, `place`, `at` [x, z], `floor_m`, `base_m` (the
// height above the room's floor it rests at: 0 on the floor, a table's top, a wall's mount at
// the piece's foot), `facing_deg` (as a slot's: counterclockwise from +X, the way its front
// faces), `footprint` [width, depth], `height_m`, `on` (the slot it stands on, covers, lies
// before or hangs over), `blocks`, `tags`, `grade`, `basis`, `sources`, `material`, `also`
// (T-4115: the further live materials a piece is made of; `wants` is read too, for a kit that
// names a material the library lacks).
//
// The routes: only a small thing standing on the floor blocks (a flat piece, a hung piece and a
// thing on a piece take no floor). It keeps the furniture's clear (doors, flights, steps), and the
// plan is walked again with the furniture and it held off as walls are: every room and flight the
// furnished plan reached is reached still and no floor it walked is cut off. A thing that breaks
// that is taken out again, the last first, as furnish.mjs does.
//
// Pure: no three.js, no file access, no bare imports, so it runs in node, a worker or the page.

import { bakeWalk, reach, CLEAR_M } from './walk.mjs';
import { PORTALS } from './plan.mjs';
import { wallFaceInset } from './assemble.mjs';
import { signedArea, onSegment, strictlyInside, interiorPoint } from './geometry.mjs';
import { holdFurniture, slotCells, doorKeep, furnishingWalk } from './furnish.mjs';
import { hashSeed, rng } from './generate.mjs';

export const DRESS = 'dress/1';
export const LAYERS = ['textile', 'wall', 'small', 'wear'];
export const PLACES = ['under', 'front', 'cover', 'on', 'beside', 'wall_floor', 'wall', 'over', 'window', 'door', 'path', 'free'];
/**
 * T-4632: a window's curtains, drawn back (m): how far a panel laps the opening's edge, how far it
 * may stand beside it (window.mjs BESIDE_M, kept clear by the furnishing), the least panel worth
 * hanging, its clearance from a wall's end, how far out from the wall's face its middle hangs
 * (clear of the casing), and where it starts over the stool and ends over the head.
 */
export const CURTAIN = Object.freeze({ lap_m: 0.04, beside_m: 0.26, least_m: 0.12, end_m: 0.03, out_m: 0.06, over_stool_m: 0.02, over_head_m: 0.16 });
const WALK = 1, BLOCK = 2;
const STEP = 0.2;
/** T-4075: the heights a shelving host is stocked at, in the order they fill (eye height first). */
export const SHELF_ROWS_M = [1.25, 0.8, 1.7, 0.35];
const SHELF_TAGS = new Set(['shelving', 'rack', 'bins', 'cupboard', 'dresser', 'bookcase', 'pigeonholes', 'whatnot', 'shelf']);
// T-4529: a church's body, where nobody hangs a coat, a towel or a blanket on the wall.
const WORSHIP = new Set(['church_nave', 'church_gallery', 'sanctuary']), CLOTHES = new Set(['coat_on_peg', 'towel_rail', 'blanket']);
// T-4088: set each dining table separately. Leave the dining family's
// service pieces on the sideboard. A specific business can replace these.
// T-4529: every table is laid with its cloth (hotel-public-decor.mjs laidTables), so what a
// household spreads on its one table is left out: one green cover and one square of carpet
// lay among two dozen tables.
const HOTEL_DINING_WITHOUT = new Set(['table_cover', 'carpet_square', 'candlestick']);
// Its sideboards are set with the service (laidTables): the family's dishes and clock stood in the urn.
const SERVICE_IN_PLACE_OF = new Set(['crockery', 'shelf_clock']);
const HOTEL_DISPLAYS = {
  hotel_dining: [{ piece: 'crockery', each: 'dining_table', along_m: -0.42 }],   // between two covers, clear of the castor
  hotel_hall: [{ piece: 'ledger', on: 'counter' }, { piece: 'shelf_clock', on: 'table' }],
  hotel_lobby: [{ piece: 'potted_plant', on: 'table' }],
};
const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const deg = (n) => r3(((Math.atan2(n[1], n[0]) * 180 / Math.PI) + 360) % 360);
const frame = (s) => { const a = s.facing_deg * Math.PI / 180, n = [Math.cos(a), Math.sin(a)]; return { n, u: [n[1], -n[0]] }; };

/** The family of entries a room kind is dressed with, read through the kit's year overrides. */
export function familyOf(kit, year, kind) {
  const name = kit.by_year?.[String(year)]?.[kind] ?? kit.kinds[kind] ?? null;
  return name ? { name, entries: kit.families[name] ?? [] } : null;
}

/**
 * Dress a furnished plan (furnishPlan's plan). opts: kit (the dressing kit, required), library
 * (the room library, for each kind's floor finish), template / templateOf and bake (as
 * furnishPlan takes them). Answers { plan (a copy with fittings), report }: report { rooms,
 * dressed, bare: [room ids], layers: { textile: n rooms, ... }, full: rooms with all four
 * layers, dropped: [fitting ids], unmapped: [room kinds the kit has no family for] }.
 */
/**
 * Whether the window itself (window.mjs, the room kind's `windows` in the room library) already
 * draws this window piece: its blind for a shade, its curtains for curtains. T-4075 (Kevin,
 * 2026-12-11, "Flashy surface ... the arch over the windows"): both were drawn, the kit's shade a
 * hand's breadth over the window's own blind, and the two fought where they met.
 */
export function drawnAtWindow(windows, piece) {
  if (!windows || !piece) return false;
  const tags = piece.tags ?? [];
  if (Array.isArray(windows.blind) && (tags.includes('window_shade') || tags.includes('blind'))) return true;
  if (windows.curtains && tags.includes('curtain')) return true;
  return false;
}

export function dressPlan(plan, opts) {
  const { kit } = opts;
  if (!kit?.pieces || !kit?.families) throw new Error('dressPlan needs the dressing kit');
  const library = opts.library ?? null;
  const pieces = new Map(kit.pieces.map((p) => [p.id, p]));
  const bases = kit.bases ?? {};
  const bake = opts.bake ?? bakeWalk(plan, { template: opts.template ?? null, templateOf: opts.templateOf });
  const held = holdFurniture(bake, plan);
  const { base, doors } = furnishingWalk(plan, held);
  const N = bake.columns * bake.rows;
  const layers = bake.layers, layerIx = new Map(layers.map((L, i) => [L.key, i]));
  const heldKind = held.layers.map((L) => L.kind);
  const work = held.layers.map((L) => L.kind.slice());
  const keep = layers.map(() => new Uint8Array(N));
  const occ = layers.map(() => new Uint8Array(N));        // standing furniture and standing dressing
  const flat = layers.map(() => new Uint8Array(N));       // rugs, mats and decals
  const flightAt = layers.map(() => new Uint8Array(N));
  const parts = new Map((plan.parts ?? []).map((p) => [p.id, p]));
  const rooms = plan.rooms ?? [];
  const hotel = rooms.some((r) => r.kind.startsWith('hotel_'));
  const roomIx = new Map(bake.rooms.map((id, i) => [id, i]));
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const keyOf = (r) => `${r.part ?? ''}#${r.level}`;
  const floorOf = (r) => ((r.part && parts.get(r.part)?.levels) || plan.levels)[r.level].floor_m - (r.sunk_m > 0 ? r.sunk_m : 0);
  const portals = (plan.portals ?? []).filter((p) => Array.isArray(p.rooms) && Array.isArray(p.edge));
  const slots = plan.slots ?? [];
  const R = rng(hashSeed(`${plan.building}:dress`));
  const rect = (c, n, w, d) => slotCells(bake, { at: c, facing_deg: Math.atan2(n[1], n[0]) * 180 / Math.PI, footprint: [w, d] });
  const mark = (arr, cells, v = 1) => { for (const c of cells) arr[c] = v; };
  const inward = (r, a, b) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    return signedArea(r.polygon) > 0 ? n : [-n[0], -n[1]];
  };
  const walkedPortal = (p) => p.kind === 'street_door' || !!PORTALS[p.kind]?.walk;

  // --- what is already there and what stays clear ----------------------------------------
  for (const f of bake.flights) for (const key of [f.from, f.to]) mark(flightAt[layerIx.get(key)], f.cells);
  for (const s of slots) {
    const r = byId.get(s.room), li = r && layerIx.get(keyOf(r));
    if (li === undefined || s.anchor === 'hung') continue;
    const cells = slotCells(bake, s);
    if (s.blocks) mark(occ[li], cells);
    else mark(flat[li], cells);              // a mat or a drain the furniture already laid
  }
  for (const p of portals) {
    if (!walkedPortal(p) && p.kind !== 'hoist_door') continue;
    const [a, b] = p.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    for (const id of p.rooms) {
      const r = byId.get(id);
      if (!r) continue;
      const e = edgeOf(r, p.edge) ?? [a, b], n = inward(r, ...e);
      const { depth: D, width: W } = doorKeep(p, len, {}, p.kind === 'hoist_door' ? 1.5 : 1.0);
      mark(keep[layerIx.get(keyOf(r))], rect([mid[0] + n[0] * D / 2, mid[1] + n[1] * D / 2], n, W, D));
    }
  }
  // a flight's foot and head (1.0 m beyond each end) and its sides (0.3 m), as furnish.mjs keeps them
  for (const f of bake.flights) {
    const s = (plan.stairs ?? []).find((x) => x.id === f.id);
    if (!s) continue;
    const xs = s.polygon.map((q) => q[0]), zs = s.polygon.map((q) => q[1]);
    const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const { alongX, dir } = f.profile;
    for (const [key, end] of [[f.from, -dir], [f.to, dir]]) {
      const b = [box[0] - 0.3, box[1] - 0.3, box[2] + 0.3, box[3] + 0.3];
      if (alongX) { if (end > 0) b[2] = box[2] + 1.0; else b[0] = box[0] - 1.0; }
      else if (end > 0) b[3] = box[3] + 1.0; else b[1] = box[1] - 1.0;
      const li = layerIx.get(key);
      if (li !== undefined) mark(keep[li], rect([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], [1, 0], b[3] - b[1], b[2] - b[0]));
    }
  }
  for (const r of rooms) {
    if (!(r.sunk_m > 0 && r.steps?.polygon)) continue;
    const xs = r.steps.polygon.map((q) => q[0]), zs = r.steps.polygon.map((q) => q[1]);
    const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    mark(keep[layerIx.get(keyOf(r))], rect(c, [1, 0], Math.max(...zs) - Math.min(...zs) + 1.2, Math.max(...xs) - Math.min(...xs) + 1.2));
  }

  // --- the walls -----------------------------------------------------------------------------
  /** The room's walls as runs clear of every opening but a party-wall bay. */
  function wallRuns(r) {
    const runs = [], m = r.polygon.length, gap = kit.rules?.wall_gap_m ?? 0.15;
    for (let i = 0; i < m; i++) {
      const a = r.polygon[i], b = r.polygon[(i + 1) % m];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.4) continue;
      // T-4895. Crosby’s art hangs in two tiers on the side and back
      // walls. Only the window wall faces into the gallery toward +z.
      if (plan.building === 'crosbys_opera_house_1871' && r.id === 'art_gallery'
          && inward(r, a, b)[1] < 0.99) continue;
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      let free = [[gap, len - gap]];
      for (const p of portals) {
        if (p.kind === 'blind' || !p.rooms.includes(r.id)) continue;
        if (!(onSegment(p.edge[0], a, b, 0.02) && onSegment(p.edge[1], a, b, 0.02))) continue;
        const s0 = (p.edge[0][0] - a[0]) * u[0] + (p.edge[0][1] - a[1]) * u[1];
        const s1 = (p.edge[1][0] - a[0]) * u[0] + (p.edge[1][1] - a[1]) * u[1];
        const lo = Math.min(s0, s1) - gap, hi = Math.max(s0, s1) + gap;
        free = free.flatMap(([f0, f1]) => [[f0, Math.min(f1, lo)], [Math.max(f0, hi), f1]]).filter(([f0, f1]) => f1 - f0 > 0.1);
      }
      // T-4075: a party wall's face is drawn inset; what hangs on it measures from that face
      const face = wallFaceInset(plan, r, i);
      for (const [s0, s1] of free) runs.push({ edge: i, a, u, n: inward(r, a, b), s0, s1, face });
    }
    return runs;
  }
  /** The wall a piece stands or hangs against: its edge index and its span [s0, s1] along it. */
  function wallOf(r, at, u, w, back, reachM = 0.25) {
    for (let i = 0; i < r.polygon.length; i++) {
      const a = r.polygon[i], b = r.polygon[(i + 1) % r.polygon.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-6) continue;
      const eu = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      if (Math.abs(eu[0] * u[0] + eu[1] * u[1]) < 0.9) continue;
      const dist = Math.abs((back[0] - a[0]) * eu[1] - (back[1] - a[1]) * eu[0]);
      if (dist > reachM) continue;
      const t = (at[0] - a[0]) * eu[0] + (at[1] - a[1]) * eu[1];
      if (t < -w / 2 || t > len + w / 2) continue;
      return { edge: i, s0: t - w / 2, s1: t + w / 2 };
    }
    return null;
  }
  const onWall = new Map();   // room id -> [{ edge, s0, s1, y0, y1 }]
  const wallsTaken = (r) => {
    if (onWall.has(r.id)) return onWall.get(r.id);
    const out = [];
    for (const s of slots) {
      if (s.room !== r.id) continue;
      const { n, u } = frame(s);
      const hung = s.anchor === 'hung';
      const back = hung ? s.at : [s.at[0] - n[0] * s.footprint[1] / 2, s.at[1] - n[1] * s.footprint[1] / 2];
      const w = wallOf(r, s.at, u, s.footprint[0], back);
      if (!w) continue;
      const y0 = hung ? (s.mount_m ?? 1.5) - Math.max(s.height_m, 0.3) : 0, y1 = hung ? (s.mount_m ?? 1.5) + Math.max(s.height_m, 0.3) : s.height_m;
      out.push({ ...w, y0, y1 });
    }
    const y0 = floorOf(r);
    for (const l of plan.lamps ?? []) {
      if (l.room !== r.id || !Array.isArray(l.at) || l.at.length !== 3) continue;
      for (const run of wallRuns(r)) {
        const p = [l.at[0], l.at[2]];
        const off = (p[0] - run.a[0]) * run.n[0] + (p[1] - run.a[1]) * run.n[1];
        if (off < -0.01 || off > 0.3) continue;
        const t = (p[0] - run.a[0]) * run.u[0] + (p[1] - run.a[1]) * run.u[1];
        out.push({ edge: run.edge, s0: t - 0.25, s1: t + 0.25, y0: l.at[1] - y0 - 0.4, y1: l.at[1] - y0 + 0.4 });
      }
    }
    onWall.set(r.id, out);
    return out;
  };
  const wallFree = (r, edge, s0, s1, y0, y1) => !wallsTaken(r).some((t) => t.edge === edge && s0 < t.s1 + 0.05 && s1 > t.s0 - 0.05 && y0 < t.y1 && y1 > t.y0);
  /** A hung piece needs its own room's floor before it, so it hangs on a wall one sees. */
  const seenWall = (r, li, at, n, w) => {
    const cells = rect([at[0] + n[0] * 0.25, at[1] + n[1] * 0.25], n, w, 0.3);
    return cells.length > 0 && cells.every((q) => layers[li].room[q] === roomIx.get(r.id));
  };

  // --- floors --------------------------------------------------------------------------------
  /** The cells of a flat piece, or null: its own room's floor, no flight, no other flat piece. */
  function flatFits(r, li, c, n, w, d, { underFurniture = true } = {}) {
    const L = layers[li], k = roomIx.get(r.id), y = floorOf(r);
    const cells = rect(c, n, w, d);
    if (!cells.length) return null;
    for (const q of cells) {
      if (L.room[q] !== k || !(Math.abs(L.h[q] - y) < 1e-3) || flightAt[li][q] || flat[li][q]) return null;
      if (!underFurniture && occ[li][q]) return null;
    }
    const v = [n[0], n[1]], u = [n[1], -n[0]];
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [c[0] + u[0] * (w / 2 - 0.01) * s + v[0] * (d / 2 - 0.01) * t, c[1] + u[1] * (w / 2 - 0.01) * s + v[1] * (d / 2 - 0.01) * t];
      if (!strictlyInside(p, r.polygon, 1e-4)) return null;
    }
    return cells;
  }
  /** The cells of a small thing standing on the floor, or null: clear floor, kept clear of doors and flights. */
  function standFits(r, li, c, n, w, d) {
    const L = layers[li], k = roomIx.get(r.id), y = floorOf(r);
    const cells = rect(c, n, w, d);
    if (!cells.length) return null;
    for (const q of cells) {
      if (L.room[q] !== k || !(Math.abs(L.h[q] - y) < 1e-3) || flightAt[li][q] || keep[li][q] || occ[li][q]) return null;
    }
    return cells;
  }

  // --- placing -------------------------------------------------------------------------------
  const fittings = [];
  const usedOn = new Map();     // slot id -> [[t0, t1]] taken along its top
  const covered = new Set();    // slot ids already covered
  // the hosts a piece may go on, in the order its kit entry names their tags (a blanket on a
  // bunk before a bench), drawn in a seeded order among equals
  const rank = (s, tags) => Math.min(...s.tags.map((t) => tags.indexOf(t)).filter((i) => i >= 0));
  const hostsOf = (r, tags) => slots.filter((s) => s.room === r.id && s.tags.some((t) => tags.includes(t)))
    .map((s) => [rank(s, tags) + R.next() * 0.5, s]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const doorsOf = (r) => portals.filter((p) => p.rooms.includes(r.id) && walkedPortal(p))
    .sort((a, b) => (b.kind === 'street_door') - (a.kind === 'street_door'));
  const shuffle = (xs) => xs.map((x) => [R.next(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

  // T-4588: a host drawn smaller than its slot (the kit's `tops`: the 1904 round centre table,
  // 0.75 m across in the 1 m slot every year's centre table shares) holds what is set on it
  // within its own top, and a top named bare takes no cover, so the piece itself shows.
  const topOf = (s) => (kit.tops ?? []).find((t) => t.host === s.piece && plan.year >= t.years[0] && plan.year <= t.years[1]) ?? null;

  function lampsOn(r, s) {
    const { n, u } = frame(s), out = [];
    // on a top of its own, only a lamp that stands on it takes room: a pendant hung over the
    // middle of a 0.5 m top would leave no place beside it
    const over = topOf(s) ? floorOf(r) + s.height_m + 0.6 : Infinity;
    for (const l of plan.lamps ?? []) {
      if (l.room !== r.id || !Array.isArray(l.at) || l.at.length !== 3 || l.at[1] > over) continue;
      const dx = l.at[0] - s.at[0], dz = l.at[2] - s.at[1];
      const t = dx * u[0] + dz * u[1], q = dx * n[0] + dz * n[1];
      if (Math.abs(t) <= s.footprint[0] / 2 + 0.05 && Math.abs(q) <= s.footprint[1] / 2 + 0.05) out.push([t - 0.15, t + 0.15]);
    }
    return out;
  }

  /** One candidate laid as a fitting, or null. Each placer answers { at, n, w, d, base, on, cells, blocks }. */
  function place(r, li, piece, host = null) {
    const P = piece.place, [w0, d0] = piece.footprint;
    const y = floorOf(r);
    if (P === 'on') {
      for (const s of host ? [host] : hostsOf(r, piece.hosts ?? [])) {
        const { n, u } = frame(s), top = topOf(s)?.top;
        const W = top ? Math.min(top[0], s.footprint[0]) : s.footprint[0], D = top ? Math.min(top[1], s.footprint[1]) : s.footprint[1];
        const w = Math.min(w0, W * 0.9), d = Math.min(d0, D * 0.9);
        if (w < w0 * 0.5) continue;
        const shelf = s.tags.some((x) => SHELF_TAGS.has(x)) && s.height_m > 1.4;
        // T-4075: shelving is stocked at every height, a piece to the emptiest shelf (eye height
        // first, then the shelves under and over it) (models.mjs instancesOf sets each row on the host's own shelf board)
        const keyOf = (row) => (row === null ? s.id : `${s.id}@${row}`);
        const rows = (shelf ? SHELF_ROWS_M.filter((y, k) => k === 0 || y + piece.height <= s.height_m - 0.1) : [null])
          .map((row, k) => ({ row, k, used: usedOn.get(keyOf(row))?.length ?? 0 }))
          .sort((a, b) => a.used - b.used || a.k - b.k).map((x) => x.row);   // the emptiest shelf first
        const ts = [];
        for (let t = -(W - w) / 2; t <= (W - w) / 2 + 1e-9; t += 0.1) ts.push(t);
        ts.sort((a, b) => Math.abs(a) - Math.abs(b));
        for (const row of rows) {
          const key = keyOf(row);
          const taken = [...(usedOn.get(key) ?? []), ...lampsOn(r, s)];
          const t = ts.find((t) => !taken.some(([a, b]) => t - w / 2 < b && t + w / 2 > a));
          if (t === undefined) continue;
          const back = shelf ? 0 : -Math.max(0, (D - d) / 2) * 0.5;
          (usedOn.get(key) ?? usedOn.set(key, []).get(key)).push([t - w / 2 - 0.03, t + w / 2 + 0.03]);
          // The hotel's mail and ticket bundles must clear the next board
          // in the letter case (eight shelves in 1.8 m).
          const height = hotel && s.piece === 'letter_case' ? Math.min(piece.height, 0.19) : piece.height;
          return { at: [s.at[0] + u[0] * t + n[0] * back, s.at[1] + u[1] * t + n[1] * back], n, w, d, height,
            base: shelf ? Math.min(s.height_m - 0.45, row) : s.height_m, on: s.id };
        }
      }
      return null;
    }
    if (P === 'cover') {
      for (const s of hostsOf(r, piece.hosts ?? [])) {
        if (covered.has(s.id) || topOf(s)?.bare) continue;
        if (piece.not_on?.includes(s.piece)) continue;   // T-4578: no cloth over a pier table's marble top
        const { n, u } = frame(s), o = piece.overhang_m ?? 0;
        let w = Math.max(0.2, s.footprint[0] + 2 * o), d = Math.max(0.2, s.footprint[1] + 2 * o);
        let at = s.at;
        if (piece.w_frac) {   // a towel over one end of the stand
          w = s.footprint[0] * piece.w_frac;
          const t = s.footprint[0] / 2 - w / 2;
          at = [s.at[0] + u[0] * t, s.at[1] + u[1] * t];
        } else covered.add(s.id);
        return { at, n, w, d, base: Math.min(s.height_m, piece.top_m ?? s.height_m), on: s.id };
      }
      return null;
    }
    if (P === 'under') {
      const hosts = hostsOf(r, piece.hosts ?? []).filter((s) => s.anchor === 'centre');
      const range = piece.w_range ?? [w0, w0], m = piece.margin_m ?? 0.5;
      for (const s of hosts) {
        const { n } = frame(s);
        for (let k = 0; k < 6; k++) {
          const w = Math.min(range[1], s.footprint[0] + 2 * m) * (1 - k * 0.12), d = Math.min(range[1], s.footprint[1] + 2 * m) * (1 - k * 0.12);
          if (w < range[0] * 0.8) break;
          const cells = flatFits(r, li, s.at, n, w, d);
          if (cells) return { at: s.at, n, w, d, base: 0, on: s.id, cells };
        }
      }
      return freeFloor(r, li, piece, Math.min(range[1], Math.max(range[0], w0)), d0 * Math.min(range[1], Math.max(range[0], w0)) / w0, true);
    }
    if (P === 'free') return freeFloor(r, li, piece, w0, d0, piece.layer !== 'wear');
    if (P === 'front') {
      for (const s of hostsOf(r, piece.hosts ?? [])) {
        if (s.anchor === 'hung') continue;
        const { n } = frame(s);
        const w = Math.min(w0, Math.max(0.6, s.footprint[0])), d = d0;
        const at = [s.at[0] + n[0] * (s.footprint[1] / 2 + d / 2 + 0.02), s.at[1] + n[1] * (s.footprint[1] / 2 + d / 2 + 0.02)];
        const cells = flatFits(r, li, at, n, w, d, { underFurniture: piece.layer !== 'wear' });
        if (cells) return { at, n, w, d, base: 0, on: s.id, cells };
      }
      return null;
    }
    if (P === 'beside') {
      for (const s of hostsOf(r, piece.hosts ?? [])) {
        if (s.anchor === 'hung' || !s.blocks) continue;
        const { n, u } = frame(s), hw = s.footprint[0] / 2, hd = s.footprint[1] / 2;
        for (const sg of [1, -1]) {
          const along = hw + w0 / 2 + 0.08, back = -hd + d0 / 2;
          const at = [s.at[0] + u[0] * along * sg + n[0] * back, s.at[1] + u[1] * along * sg + n[1] * back];
          const cells = standFits(r, li, at, n, w0, d0);
          if (cells) return { at, n, w: w0, d: d0, base: 0, on: s.id, cells, blocks: true };
        }
      }
      return null;
    }
    if (P === 'wall_floor') {
      const runs = shuffle(wallRuns(r));
      for (const run of runs) {
        for (const s of [run.s0 + w0 / 2 + 0.05, run.s1 - w0 / 2 - 0.05]) {
          if (s < run.s0 || s > run.s1) continue;
          const off = run.face + d0 / 2 + 0.02, at = [run.a[0] + run.u[0] * s + run.n[0] * off, run.a[1] + run.u[1] * s + run.n[1] * off];
          if (!wallFree(r, run.edge, s - w0 / 2, s + w0 / 2, 0, piece.height)) continue;
          const cells = standFits(r, li, at, run.n, w0, d0);
          if (cells) return { at, n: run.n, w: w0, d: d0, base: 0, cells, blocks: true, wall: { edge: run.edge, s0: s - w0 / 2, s1: s + w0 / 2, y0: 0, y1: piece.height } };
        }
      }
      return null;
    }
    if (P === 'over') {
      const ceiling = r.ceiling?.height_m ?? 3;
      for (const s of hostsOf(r, piece.hosts ?? [])) {
        if (s.anchor === 'hung' || s.anchor === 'centre') continue;
        const { n, u } = frame(s);
        const back = [s.at[0] - n[0] * s.footprint[1] / 2, s.at[1] - n[1] * s.footprint[1] / 2];
        const wl = wallOf(r, s.at, u, s.footprint[0], back, 0.8);   // a stove stands off its wall
        if (!wl) continue;
        const w = Math.min(w0, s.footprint[0]), mid = (wl.s0 + wl.s1) / 2;
        const y0 = s.height_m + (piece.gap_m ?? 0.1), y1 = y0 + piece.height;
        if (y1 > ceiling - 0.05) continue;
        // on wall, never across a window or door (a low piece may stand under a window)
        if (!wallRuns(r).some((q) => q.edge === wl.edge && q.s0 <= mid - w / 2 + 1e-6 && q.s1 >= mid + w / 2 - 1e-6)) continue;
        if (!wallFree(r, wl.edge, mid - w / 2, mid + w / 2, y0, y1)) continue;
        const a = r.polygon[wl.edge], e = r.polygon[(wl.edge + 1) % r.polygon.length];
        const eu = [(e[0] - a[0]) / Math.hypot(e[0] - a[0], e[1] - a[1]), (e[1] - a[1]) / Math.hypot(e[0] - a[0], e[1] - a[1])];
        const nn = inward(r, a, e);
        const off = wallFaceInset(plan, r, wl.edge) + Math.max(0.02, d0 / 2 + 0.01), at = [a[0] + eu[0] * mid + nn[0] * off, a[1] + eu[1] * mid + nn[1] * off];
        return { at, n: nn, w, d: d0, base: y0, on: s.id, wall: { edge: wl.edge, s0: mid - w / 2, s1: mid + w / 2, y0, y1 } };
      }
      // a glass with no piece to hang over hangs on a wall; soot with no stove under it is none
      return piece.layer === 'wall' ? hang(r, li, piece) : null;
    }
    if (P === 'wall') return hang(r, li, piece);
    if (P === 'window') {
      const out = [];
      for (const p of portals) {
        if (p.kind !== 'window' || !p.rooms.includes(r.id)) continue;
        const e = edgeOf(r, p.edge);
        if (!e) continue;
        const n = inward(r, ...e), [a, b] = p.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const sill = p.sill_m ?? 0.8, head = p.head_m ?? sill + 1.5;
        // T-4632 (the walkthrough audit, 2026-12-24: "a window blind floats clear of the wall"): the
        // curtain was one closed sheet over the whole window, the sash's bars standing through it and
        // the window's own blind (window.mjs) hung in front of it. It is drawn back: a panel each
        // side of the opening, CURTAIN.lap_m over its edge and no further out than window.mjs keeps
        // clear (BESIDE_M) or the wall runs, from just over the stool to over the head.
        const [A, B] = e, L = Math.hypot(B[0] - A[0], B[1] - A[1]), eu = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
        const sa = (a[0] - A[0]) * eu[0] + (a[1] - A[1]) * eu[1], sb = (b[0] - A[0]) * eu[0] + (b[1] - A[1]) * eu[1];
        const s0 = Math.min(sa, sb), s1 = Math.max(sa, sb), off = CURTAIN.out_m;   // (a wall with a window in it is drawn on the outline: assemble.mjs wallFaceInset)
        // T-4529: a shade hangs across the opening from its head; it went up as a pair of curtains, a
        // strip of blind on the wall either side of the glass
        if (piece.tags?.includes('window_shade')) {
          const m = (s0 + s1) / 2;
          out.push({ at: [A[0] + eu[0] * m + n[0] * off, A[1] + eu[1] * m + n[1] * off], n, w: s1 - s0 + 2 * CURTAIN.lap_m, d: d0,
            base: sill + CURTAIN.over_stool_m, height: head - sill - CURTAIN.over_stool_m + CURTAIN.lap_m, on: p.id });
          continue;
        }
        for (const [lo, hi] of [[Math.max(CURTAIN.end_m, s0 - CURTAIN.beside_m), s0 + CURTAIN.lap_m], [s1 - CURTAIN.lap_m, Math.min(L - CURTAIN.end_m, s1 + CURTAIN.beside_m)]]) {
          if (hi - lo < CURTAIN.least_m) continue;
          const m = (lo + hi) / 2;
          out.push({ at: [A[0] + eu[0] * m + n[0] * off, A[1] + eu[1] * m + n[1] * off], n, w: hi - lo, d: d0,
            base: sill + CURTAIN.over_stool_m, height: head - sill + CURTAIN.over_head_m - CURTAIN.over_stool_m, on: p.id });
        }
      }
      return out.length ? out : null;
    }
    if (P === 'door') {
      const out = [];
      for (const p of doorsOf(r).slice(0, piece.each ?? 1)) {
        const e = edgeOf(r, p.edge);
        if (!e) continue;
        const n = inward(r, ...e), [a, b] = p.edge, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const w = Math.min(w0, len), at = [(a[0] + b[0]) / 2 + n[0] * (d0 / 2 + 0.02), (a[1] + b[1]) / 2 + n[1] * (d0 / 2 + 0.02)];
        const cells = flatFits(r, li, at, n, w, d0, { underFurniture: piece.layer !== 'wear' });
        if (cells) { mark(flat[li], cells); out.push({ at, n, w, d: d0, base: 0, on: p.id, cells, marked: true }); }
      }
      return out.length ? out : null;
    }
    if (P === 'path') {
      for (const p of doorsOf(r)) {
        const e = edgeOf(r, p.edge);
        if (!e) continue;
        const n = inward(r, ...e), [a, b] = p.edge;
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        for (let len = d0; len >= 0.8; len -= 0.3) {
          const at = [mid[0] + n[0] * (0.6 + len / 2), mid[1] + n[1] * (0.6 + len / 2)];
          const cells = flatFits(r, li, at, n, w0, len, { underFurniture: piece.layer !== 'wear' });
          if (cells) return { at, n, w: w0, d: len, base: 0, on: p.id, cells };
        }
      }
      return null;
    }
    return null;
  }

  function freeFloor(r, li, piece, w, d, underFurniture) {
    let best = 0, u = [1, 0];
    for (let i = 0; i < r.polygon.length; i++) {
      const a = r.polygon[i], b = r.polygon[(i + 1) % r.polygon.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > best) { best = len; u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; }
    }
    const n = [-u[1], u[0]];
    const xs = r.polygon.map((p) => p[0]), zs = r.polygon.map((p) => p[1]), mid = interiorPoint(r.polygon);
    const cands = [];
    for (let x = Math.min(...xs) + STEP / 2; x < Math.max(...xs); x += STEP) {
      for (let z = Math.min(...zs) + STEP / 2; z < Math.max(...zs); z += STEP) cands.push([Math.hypot(x - mid[0], z - mid[1]) + R.next() * 0.3, [x, z]]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    for (const k of [1, 0.75, 0.55]) {
      for (const [, at] of cands.slice(0, 400)) {
        const cells = flatFits(r, li, at, n, w * k, d * k, { underFurniture });
        if (cells) return { at, n, w: w * k, d: d * k, base: 0, cells };
      }
    }
    return null;
  }

  function hang(r, li, piece) {
    const [w, d] = piece.footprint, mount = piece.mount_m ?? 1.5, ceiling = r.ceiling?.height_m ?? 3;
    let y1 = mount + piece.height / 2, y0 = mount - piece.height / 2;
    if (y1 > ceiling - 0.05) { y1 = ceiling - 0.05; y0 = y1 - piece.height; }
    if (y0 < 0.3) return null;
    for (const run of shuffle(wallRuns(r))) {
      const ts = [];
      for (let t = run.s0 + w / 2; t <= run.s1 - w / 2 + 1e-9; t += STEP) ts.push(t);
      for (const t of shuffle(ts)) {
        if (!wallFree(r, run.edge, t - w / 2, t + w / 2, y0, y1)) continue;
        const off = run.face + d / 2 + 0.01, at = [run.a[0] + run.u[0] * t + run.n[0] * off, run.a[1] + run.u[1] * t + run.n[1] * off];
        if (!seenWall(r, li, at, run.n, w)) continue;
        return { at, n: run.n, w, d, base: y0, wall: { edge: run.edge, s0: t - w / 2, s1: t + w / 2, y0, y1 } };
      }
    }
    return null;
  }

  const own = new Map(rooms.map((r) => [r.id, []]));
  function add(r, li, piece, c, i) {
    const b0 = bases[piece.basis] ?? { sources: [] };
    const inYears = !b0.years || (plan.year >= b0.years[0] && plan.year <= b0.years[1]);
    const basisId = inYears ? piece.basis : 'reconstructed', basis = inYears ? b0 : (bases.reconstructed ?? { sources: [] });
    if (c.cells && !c.marked) mark(c.blocks ? occ[li] : flat[li], c.cells);
    if (c.wall) wallsTaken(r).push(c.wall);
    const f = {
      id: `${r.id}_d_${piece.id}${i + 1}`, room: r.id, layer: piece.layer, piece: piece.id, place: piece.place,
      at: [r3(c.at[0]), r3(c.at[1])], floor_m: r3(floorOf(r)), base_m: r3(c.base ?? 0), facing_deg: deg(c.n),
      footprint: [r3(c.w), r3(c.d)], height_m: r3(c.height ?? piece.height),
      ...(c.on ? { on: c.on } : {}),
      blocks: !!c.blocks,
      tags: [...piece.tags], grade: piece.grade ?? kit.grade ?? 'reconstructed', basis: basisId, sources: [...(basis.sources ?? [])],
      ...(piece.material ? { material: piece.material } : {}), ...(piece.also ? { also: [...piece.also] } : {}), ...(piece.wants ? { wants: [...piece.wants] } : {}),
      _cells: c.cells ?? null, _li: li,
    };
    while (fittings.some((x) => x.id === f.id)) f.id += '_';
    fittings.push(f);
    own.get(r.id).push(f);
    return f;
  }

  const finishOf = (r) => String(library?.kinds?.[r.kind]?.finishes?.floor ?? '');
  const applies = (r, e, piece) => {
    const yr = plan.year;
    if (piece.years && (yr < piece.years[0] || yr > piece.years[1])) return false;
    if (e.years && (yr < e.years[0] || yr > e.years[1])) return false;
    // T-4088: the worn plank overlay breaks the grain in the shops
    // and cuts across the public rooms' marble, carpet and parquet.
    if (hotel && piece.layer === 'wear' && piece.place !== 'over') return false;
    if (r.kind.startsWith('hotel_') && piece.id === 'floorcloth') return false;
    if (WORSHIP.has(r.kind) && CLOTHES.has(piece.id)) return false;
    if (r.kind === 'hotel_dining' && HOTEL_DINING_WITHOUT.has(piece.id)) return false;
    // Leave the round marble tops visible instead of draping a square cloth.
    if (r.kind === 'hotel_parlor' && piece.id === 'table_cover') return false;
    const floor = finishOf(r);
    if (e.floor_not && e.floor_not.some((x) => floor.includes(x))) return false;
    if (piece.place === 'window' && drawnAtWindow(library?.kinds?.[r.kind]?.windows, piece)) return false;
    return true;
  };
  const report = { rooms: rooms.length, dressed: 0, bare: [], layers: Object.fromEntries(LAYERS.map((l) => [l, 0])), full: 0, dropped: [], unmapped: [] };
  const unmapped = new Set();
  for (const r of rooms) {
    const li = layerIx.get(keyOf(r));
    if (li === undefined) continue;
    // T-4083: a room put to a business's use (business.mjs placeBusiness) takes its trade's family
    const named = r.use?.dressing && kit.families[r.use.dressing] ? { name: r.use.dressing, entries: kit.families[r.use.dressing] } : familyOf(kit, plan.year, r.kind);
    // T-4529: a room laid out by hand may leave pieces of its family out (`use.without`)
    const fam = named && r.use?.without?.length ? { name: named.name, entries: named.entries.filter((e) => !r.use.without.includes(e.piece)) } : named;
    if (!fam) unmapped.add(r.kind);
    // Reserve space for the named business's display before placing general
    // goods. "on" names a surface tag, "each" a particular furniture model.
    const display = r.use?.display ?? HOTEL_DISPLAYS[r.kind] ?? [];
    for (const e of [...display, ...(fam?.entries ?? [])]) {
      const stock = pieces.get(e.piece);
      if (!stock || !applies(r, e, stock)) continue;
      if (r.kind === 'hotel_dining' && !r.use && !e.each && SERVICE_IN_PLACE_OF.has(e.piece)) continue;
      const piece = e.on ? { ...stock, hosts: [e.on] } : stock;
      const hosts = e.each ? slots.filter((s) => s.room === r.id && s.piece === e.each) : null;
      const n = hosts?.length ?? e.n ?? 1;
      for (let i = 0; i < n; i++) {
        const got = place(r, li, piece, hosts?.[i]);
        if (!got && hosts) continue;
        if (got && hosts && e.along_m) { const { u } = frame(hosts[i]); got.at = [hosts[i].at[0] + u[0] * e.along_m, hosts[i].at[1] + u[1] * e.along_m]; }
        if (!got) break;
        for (const c of Array.isArray(got) ? got : [got]) add(r, li, piece, c, own.get(r.id).filter((x) => x.piece === piece.id).length);
      }
    }
    // The authored auditorium supplies its own textiles, trim and seating.
    // A domestic fallback could stand in a row or under the raised stage.
    if (fam?.name === 'audience') continue;
    // a room left without a layer takes that layer's fallback
    for (const layer of LAYERS) {
      if (own.get(r.id).some((f) => f.layer === layer)) continue;
      for (const id of kit.fallback?.[layer] ?? []) {
        const piece = pieces.get(id);
        if (!piece || !applies(r, {}, piece)) continue;
        const got = place(r, li, piece);
        if (!got) continue;
        for (const c of Array.isArray(got) ? got : [got]) add(r, li, piece, c, own.get(r.id).filter((x) => x.piece === piece.id).length);
        break;
      }
    }
  }

  // --- walking it -------------------------------------------------------------------------
  function hold(f) {
    const cells = rect(f.at, normal(f), f.footprint[0] + 2 * CLEAR_M, f.footprint[1] + 2 * CLEAR_M);
    for (const q of cells) if (work[f._li][q] === WALK) work[f._li][q] = BLOCK;
  }
  function walks() {
    const view = { ...bake, doors, layers: layers.map((L, i) => ({ ...L, kind: work[i] })) };
    const now = reach(view);
    for (const id of base.rooms) if (!now.rooms.has(id)) return false;
    for (const id of base.flights) if (!now.flights.has(id)) return false;
    for (let i = 0; i < layers.length; i++) {
      const was = base.seen.get(layers[i].key), is = now.seen.get(layers[i].key), k = work[i];
      for (let c = 0; c < N; c++) if (was[c] && k[c] === WALK && !is[c]) return false;
    }
    return true;
  }
  const standing = fittings.filter((f) => f.blocks);
  for (const f of standing) hold(f);
  if (standing.length && !walks()) {
    const walked = [];
    const upTo = () => {
      for (let i = 0; i < layers.length; i++) work[i].set(heldKind[i]);
      for (const id of walked) for (const f of own.get(id)) if (f.blocks) hold(f);
    };
    upTo();
    for (const r of rooms) {
      walked.push(r.id);
      const mine = own.get(r.id).filter((f) => f.blocks);
      for (const f of mine) hold(f);
      if (!mine.length || walks()) continue;
      while (mine.length) {
        const f = mine.pop();
        fittings.splice(fittings.indexOf(f), 1);
        own.get(r.id).splice(own.get(r.id).indexOf(f), 1);
        report.dropped.push(f.id);
        upTo();
        if (walks()) break;
      }
    }
  }

  for (const r of rooms) {
    const mine = own.get(r.id);
    if (mine.length) report.dressed++;
    else report.bare.push(r.id);
    const have = new Set(mine.map((f) => f.layer));
    for (const l of have) report.layers[l]++;
    if (LAYERS.every((l) => have.has(l))) report.full++;
  }
  report.unmapped = [...unmapped].sort();
  for (const f of fittings) { delete f._cells; delete f._li; }
  return {
    plan: { ...plan, fittings: [...(plan.fittings ?? []), ...fittings], dressed: { by: DRESS, kit: kit.id } },
    report,
  };
}

/** The way a fitting's front faces, as a unit vector in the x-z plane. */
function normal(f) { const a = f.facing_deg * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; }

/** The edge of a room a portal's opening lies along, as two points, or null. */
function edgeOf(r, e) {
  for (let i = 0; i < r.polygon.length; i++) {
    const a = r.polygon[i], b = r.polygon[(i + 1) % r.polygon.length];
    if (onSegment(e[0], a, b, 0.02) && onSegment(e[1], a, b, 0.02)) return [a, b];
  }
  return null;
}

/**
 * A bake with a dressed plan's standing furniture and its standing dressing held off as walls
 * are (CLEAR_M round each footprint), for the walker in a dressed room: a copy, the bake unchanged.
 */
export function holdDressing(bake, plan) {
  const held = holdFurniture(bake, plan);
  const byId = new Map((plan.rooms ?? []).map((r) => [r.id, r]));
  const ix = new Map(held.layers.map((L, i) => [L.key, i]));
  for (const f of plan.fittings ?? []) {
    if (!f.blocks) continue;
    const r = byId.get(f.room), li = ix.get(`${r.part ?? ''}#${r.level}`);
    for (const q of slotCells(bake, { at: f.at, facing_deg: f.facing_deg, footprint: [f.footprint[0] + 2 * CLEAR_M, f.footprint[1] + 2 * CLEAR_M] })) {
      if (held.layers[li].kind[q] === WALK) held.layers[li].kind[q] = BLOCK;
    }
  }
  return held;
}
