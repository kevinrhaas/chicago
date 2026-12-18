// T-4076, T-4077: fake rooms behind the town's windows.
//
// T-4076 "Render each room kind once, lit by day and by lamp, into a compressed cubemap atlas."
// T-4077 "A fake-room shader on every window of every context and named building samples the
// room kind its plan puts there; lamps at night." Acceptance: the atlas is built by command at
// publish and fits the I02 budget; no draw-call increase; the same room kind is seen outside and
// inside the slice.
//
// This module is the pure part (no three.js, no file access), run at publish by
// tools/bake_fake_rooms.mjs and in Node by tools/test_interiors_fake_rooms.mjs:
//
//   roomTable   which room kind stands behind each window of each kit form: every form's
//               buildings are planned by the planner the page itself uses (door.mjs planFor) and
//               each window's room kind read off its plan (the portal answering the opening the
//               street sees); a form's (side, floor, bay) takes the kind most of its sampled plans
//               put there. The page reads the table by the form a building is drawn with, so it
//               never plans a building to draw its windows. A building's own plan can put another
//               kind behind a window than most of its form's; `agree` is the share that match.
//   paintAtlas  each room kind's box (back wall, side walls, floor, ceiling: the faces of a
//               cubemap) painted from the room library's finishes, furnishing and lamps, and
//               projected once into a one-point view of the box (PROJ_BACK below), so the shader
//               reads a room with one texture tap. RGB is the room lit by day through its window;
//               A is its lamplight over that daylight (LAMP_RANGE), so the night's room is
//               RGB x A x LAMP_RANGE in the lamp's colour.
//   encodePng   the atlas as an 8-bit RGBA PNG (lossless, deflated).
//
// Everything here is reconstructed (L-interiors-generated-4055): the rooms are the library's
// generated kinds, drawn as their finishes and furnishing name them, not any recorded room.

import { planFor } from './door.mjs';
import { asPlaced } from './critic.mjs';
import { formOf, levels as storeyLevels } from './exterior.mjs';
import { FINISH_CLASS } from './assemble.mjs';
import { ALBEDO, kelvinRGB, luminance, linearToSrgb } from './light.mjs';

export const FAKE_ROOMS = 'fake-rooms/1';
/** The back wall's share of the projected view, each way (the side walls, floor and ceiling fill the rest). */
export const PROJ_BACK = 0.5;
/** A room's cell in the atlas, px a side (each kind once). */
export const CELL_PX = 64;
/** T-4086: the kinds a street window can stand in front of: a landmark's own rooms (`landmark_only`,
 *  entered through its authored plan) are never behind a generated building's window. */
export const streetKinds = (library) => Object.keys(library.kinds).filter((k) => !library.kinds[k].landmark_only);
/** Kinds across the atlas; it is as many rows as the kinds need. */
export const ATLAS_COLS = 5;
/** A painted room's box, metres (the shader stretches it to each window's bay and storey). */
export const ROOM_M = { w: 4.2, h: 3.6, d: 4.8 };
/** How far a room reaches behind its window on the street, metres (the shader's depth). */
export const ROOM_DEPTH_M = 4.8;
/** The lamp's share of the daylight is stored over this range in A. */
export const LAMP_RANGE = 4;
/** No kind (a door bay, a blind party wall, a bay no sampled plan glazes). */
export const NO_KIND = 255;
/** Plans sampled per form for the table (at most; fewer where a form has fewer buildings). */
export const SAMPLE = 16;
/** The sides, floors and bays the table holds per form (kit forms stay within these). */
export const MAX = { sides: 4, floors: 8, bays: 12 };

const KEY = (t) => (t.variant ? `${t.id}.${t.variant}` : t.id);
/** The kit's forms in the town's order: each template, then its size variants (city-context.js sets). */
export function formsOf(kit) {
  const out = [];
  for (const t of kit.templates) {
    if (t.vegetation) continue;
    out.push({ key: KEY(t), template: t, form: t });
    for (const v of t.variants ?? []) out.push({ key: KEY({ ...v, id: t.id }), template: t, form: v });
  }
  return out;
}
/** The form key the town draws a placement with (city-context.js setName, a ring form under its own). */
export const formKeyOf = (setName) => String(setName).split('#')[0];

function sampleOf(list, n) {
  if (list.length <= n) return list;
  const out = [], step = list.length / n;
  for (let i = 0; i < n; i++) out.push(list[Math.floor(i * step)]);
  return out;
}

/**
 * The town's buildings as it draws them: the context's, each row its street restyles as the town
 * places it (critic.mjs asPlaced), and the street's new attached fronts (street_walls.json `fill`).
 */
export function townBuildings(context, walls = null) {
  const out = (context.buildings ?? context).map((b) => asPlaced(b, walls));
  const fields = walls?.fields?.fill;
  if (fields) for (const row of walls.fill ?? []) {
    const b = Object.fromEntries(fields.map((k, i) => [k, row[i]]));
    if (b.id && b.kit) out.push({ ...b, row: 'attached' });
  }
  return out;
}

/** A building a form is drawn with, where the town has none (a variant no row meets yet). */
function standIn(entry) {
  const { template: t, form: f } = entry;
  const b = { id: `fake_rooms_${entry.key}`, kit: t.id, width_m: f.width_m, depth_m: f.depth_m, eave_m: f.eave_m };
  for (const [k, x] of Object.entries(f.when ?? {})) {
    if (k === 'sheet_storeys') b.sheet_storeys = x;
    if (k === 'eave_below_m') b.eave_m = Math.min(b.eave_m, x - 0.1);
    if (k === 'width_below_m') b.width_m = Math.min(b.width_m, x - 0.1);
  }
  return b;
}

/**
 * Which room kind each form's plans put behind each of its windows.
 * `buildings`: the town's rows (data/context/1871.json `buildings`); `library`: rooms-<year>.json.
 * Answers { kinds, forms: [{ key, width_m, depth_m, eave_m, storeys, levels, bays: [front, side],
 * table: { 'side,floor': [kind index or NO_KIND per bay] }, sampled, windows, agree }] }.
 */
export function roomTable(kit, library, buildings, { sample = SAMPLE, plan = planFor } = {}) {
  const kinds = streetKinds(library);
  const index = new Map(kinds.map((k, i) => [k, i]));
  const byTemplate = new Map(kit.templates.map((t) => [t.id, t]));
  const rowsOf = new Map();
  for (const b of [...buildings].sort((a, c) => (a.id < c.id ? -1 : a.id > c.id ? 1 : 0))) {
    const t = byTemplate.get(b.kit);
    if (!t || t.vegetation) continue;
    const key = KEY({ ...formOf(t, b), id: t.id });
    if (!rowsOf.has(key)) rowsOf.set(key, []);
    rowsOf.get(key).push(b);
  }
  const forms = [];
  for (const entry of formsOf(kit)) {
    const { form: f, template: t } = entry;
    const rows = rowsOf.get(entry.key) ?? [standIn(entry)];
    const counts = new Map();
    let sampled = 0;
    for (const b of sampleOf(rows, sample)) {
      const g = plan(b, t, library);
      if (!g?.ok) continue;
      sampled++;
      const kindOf = new Map(g.plan.rooms.map((r) => [r.id, r.kind]));
      for (const p of g.plan.portals) {
        if (p.kind !== 'window' || !p.exterior) continue;
        const room = p.rooms.find((r) => r !== 'outside');
        const k = index.get(kindOf.get(room));
        if (k == null) continue;
        const { side, floor, bay } = p.exterior;
        const cell = `${side},${floor},${bay}`;
        if (!counts.has(cell)) counts.set(cell, new Map());
        const c = counts.get(cell);
        c.set(k, (c.get(k) ?? 0) + 1);
      }
    }
    const table = {};
    let windows = 0, agreeing = 0;
    for (const [cell, c] of counts) {
      const [side, floor, bay] = cell.split(',').map(Number);
      if (side >= MAX.sides || floor >= MAX.floors || bay >= MAX.bays) continue;
      // the most plans' kind; a tie goes to the kind listed first in the library
      const [best, n] = [...c].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      const row = (table[`${side},${floor}`] ??= Array(side < 2 ? f.front_bays : f.side_bays).fill(NO_KIND));
      row[bay] = best;
      for (const v of c.values()) windows += v;
      agreeing += n;
    }
    forms.push({
      key: entry.key, width_m: f.width_m, depth_m: f.depth_m, eave_m: f.eave_m, storeys: f.storeys,
      levels: storeyLevels(f, f.eave_m).map((v) => Math.round(v * 1000) / 1000),
      bays: [f.front_bays, f.side_bays], table, sampled, windows,
      agree: windows ? Math.round((agreeing / windows) * 1000) / 1000 : null,
    });
  }
  return { kinds, forms };
}

/**
 * The kind a form's table puts at a point of its walls, as the shader reads it: `side` 0 front,
 * 1 back, 2 and 3 the flanks (exterior.mjs); `along` 0..1 the way that side's bays are counted;
 * `y` metres up the form (its own frame). NO_KIND where the table has none.
 */
export function kindAt(form, side, along, y) {
  let floor = 0;
  for (let i = 1; i < form.levels.length; i++) if (y >= form.levels[i] - 1e-3) floor = i;
  floor = Math.min(floor, form.storeys);
  const bays = form.bays[side < 2 ? 0 : 1];
  const bay = Math.max(0, Math.min(bays - 1, Math.floor(along * bays)));
  return form.table[`${side},${floor}`]?.[bay] ?? NO_KIND;
}

// --- the atlas -----------------------------------------------------------------------------

const hexLin = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mul = (a, k) => a.map((v) => v * k);
function hash01(...n) {
  let h = 2166136261;
  for (const v of n) { h ^= Math.floor(v * 1000) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  return ((h >>> 0) % 100000) / 100000;
}

/** A finish's colour (linear), as the rooms inside are drawn (assemble.mjs FINISH_CLASS, light.mjs ALBEDO). */
function finishColour(f, surface) {
  const cls = FINISH_CLASS[f] ?? (surface === 'floor' ? 'pine_boards' : 'lime_plaster');
  if (cls === 'wainscot') return ALBEDO.lime_plaster;
  return ALBEDO[cls] ?? ALBEDO.lime_plaster;
}

/** Furniture as blocks against the box's faces: [face, x0, x1, y0, y1 (metres on the face), colour]. */
const WOOD = hexLin(0x5a3a22), DARK = hexLin(0x2a2420), IRON = hexLin(0x1c1c1e), LINEN = hexLin(0xd8d0bc), GOODS = [hexLin(0x7a4a2a), hexLin(0x3c4a5c), hexLin(0x8a7a52), hexLin(0x5a6a3a), hexLin(0xa89a80)];
function piecesOf(kind, spec, R) {
  const P = [];
  const W = R.w, D = R.d;
  const shelves = (face, x0, x1) => {
    P.push([face, x0, x1, 0.2, 2.5, WOOD]);
    for (let y = 0.45; y < 2.4; y += 0.42) for (let x = x0 + 0.05; x < x1 - 0.12; x += 0.22) {
      const g = GOODS[Math.floor(hash01(kind.length, x, y) * GOODS.length)];
      P.push([face, x, x + 0.16, y, y + 0.18 + 0.12 * hash01(x, y, 3), g]);
    }
  };
  for (const item of spec.furnishing ?? []) {
    switch (item) {
      case 'counter_run': P.push(['floor', 0.3, W - 0.3, D * 0.55, D * 0.7, WOOD]); P.push(['back', 0.2, W - 0.2, 0, 0.3, DARK]); break;
      case 'wall_shelving': case 'stock_shelving': shelves('back', 0.3, W - 0.3); shelves('left', D * 0.3, D - 0.2); break;
      case 'rack_shelving': shelves('right', D * 0.25, D - 0.2); break;
      case 'letter_files': shelves('right', D * 0.5, D - 0.3); break;
      case 'show_case': P.push(['floor', W * 0.3, W * 0.7, D * 0.25, D * 0.35, hexLin(0x3a3028)]); break;
      case 'crates_and_barrels': case 'stock_pile': case 'coal_bin': case 'feed_bin': case 'wood_box':
        P.push(['back', W * 0.62, W - 0.15, 0, 0.9, hexLin(0x6a4a2c)]); P.push(['back', W * 0.7, W - 0.4, 0.9, 1.5, hexLin(0x7a5a36)]);
        P.push(['floor', W * 0.6, W - 0.1, D * 0.75, D - 0.05, hexLin(0x5a3e24)]); break;
      case 'stove': case 'parlor_stove': case 'cook_stove': case 'furnace':
        P.push(['back', 0.5, 1.2, 0, 1.0, IRON]); P.push(['back', 0.76, 0.92, 1.0, R.h, IRON]); break;
      case 'standing_desk': case 'office_desk': case 'work_tables': case 'workbench': case 'kitchen_table': case 'work_table':
        P.push(['floor', W * 0.2, W * 0.55, D * 0.35, D * 0.55, WOOD]); break;
      case 'dining_table': case 'center_table': P.push(['floor', W * 0.3, W * 0.7, D * 0.35, D * 0.6, hexLin(0x4a2a18)]); break;
      case 'bedstead': case 'cot': P.push(['floor', 0.1, 1.5, D * 0.5, D - 0.1, LINEN]); P.push(['back', 0.1, 1.5, 0, 1.3, WOOD]); break;
      case 'sideboard': case 'dresser': case 'bureau': case 'washstand': case 'whatnot': case 'safe': case 'letter_press': case 'sink_bench':
        P.push(['back', W * 0.35, W * 0.62, 0, item === 'dresser' ? 2.0 : 1.0, item === 'safe' ? IRON : WOOD]); break;
      case 'horse_stalls': case 'manger':
        for (let z = D * 0.2; z < D; z += 1.5) P.push(['left', z, z + 0.12, 0, 1.6, WOOD]);
        P.push(['back', 0, W, 0, 1.2, hexLin(0x4a3a28)]); break;
      case 'harness_pegs': case 'saddle_rack': case 'tool_rack': case 'hat_stand': case 'hoist_tackle':
        P.push(['right', D * 0.4, D * 0.7, 1.4, 1.9, DARK]); break;
      case 'parlor_suite': case 'settee': P.push(['back', 0.3, 2.1, 0, 0.9, hexLin(0x5a2420)]); break;
      case 'chairs': case 'stool': case 'rocking_chair': case 'hall_chair': case 'chair': case 'bench': case 'trunk':
        P.push(['floor', W * 0.62, W * 0.75, D * 0.3, D * 0.4, WOOD]); break;
      case 'stair_rail': P.push(['left', D * 0.15, D - 0.1, 0, 0.2, WOOD]); P.push(['left', D * 0.15, D - 0.1, 0.9, 1.0, WOOD]); break;
      case 'name_board': P.push(['right', D * 0.3, D * 0.6, 1.5, 1.8, hexLin(0x2a3a2a)]); break;
      default: break;
    }
  }
  return P;
}

/** Each kind's lamp (the first its library hangs) as a point: [x, y, z] metres and its candela. */
function lampOf(spec, lamps, R) {
  const l = spec.lamps?.[0];
  const k = lamps?.lamps?.[l?.kind] ?? { candela: 6, kelvin: 1950, mount: 'wall' };
  const at = k.mount === 'hung' ? [R.w / 2, R.h - 0.7, R.d * 0.5] : k.mount === 'stand' ? [R.w * 0.4, 1.1, R.d * 0.45]
    : [0.15, 1.9, R.d * 0.55];
  return { at, candela: k.candela ?? 6, kelvin: k.kelvin ?? 1950 };
}

/** A face's colour at (a, b) metres: its finish, its pattern, and the pieces standing against it. */
function faceColour(kind, spec, R, pieces, face, a, b) {
  const f = spec.finishes ?? {};
  let c;
  if (face === 'floor') {
    c = finishColour(f.floor, 'floor');
    if (f.floor === 'carpet_on_pine') {
      const pat = (Math.floor(a / 0.35) + Math.floor(b / 0.35)) % 2;
      c = mix(hexLin(0x6a2a22), hexLin(0x3a3a2a), pat * 0.4);
      if (a < 0.3 || a > R.w - 0.3 || b > R.d - 0.3) c = finishColour('pine_boards', 'floor');
    } else if (f.floor === 'brick_paving') {
      c = mul(c, 0.85 + 0.25 * hash01(Math.floor(a / 0.2), Math.floor(b / 0.1)));
    } else {
      // boards running back from the window, each its own shade, a dark joint between
      const board = Math.floor(a / 0.16);
      c = mul(c, (f.floor === 'plank_and_earth' ? 0.55 : 0.82) + 0.3 * hash01(board, 7));
      if (a / 0.16 - board < 0.08) c = mul(c, 0.55);
    }
  } else if (face === 'ceiling') {
    c = finishColour(f.ceiling, 'ceiling');
    if (f.ceiling === 'joists' || f.ceiling === 'rafters') {
      c = mul(finishColour('pine_boards', 'ceiling'), 0.75);
      if ((b / 0.6) % 1 < 0.25) c = mul(c, 0.5);
    }
  } else {
    const w = f.walls;
    c = finishColour(w, 'walls');
    if (w === 'wallpaper') {
      // a ground and a small figure, each kind its own paper
      const g = hash01(kind.length, kind.charCodeAt(0));
      const ground = mix(ALBEDO.wallpaper_ground, hexLin([0x8a7a62, 0x6a7a6a, 0x9a8466, 0x7a6a7a][Math.floor(g * 4)]), 0.6);
      const fig = ((a * 4.2) % 1 < 0.18 && (b * 3.1 + Math.floor(a * 4.2) * 0.5) % 1 < 0.25) ? 0.78 : 1;
      c = mul(ground, fig);
      if (b < 0.18) c = mul(ALBEDO.grained_wood, 1); // skirting
      if (b > R.h - 0.25) c = ALBEDO.lime_plaster; // frieze
      // a picture on the back wall
      if (face === 'back' && a > R.w * 0.55 && a < R.w * 0.78 && b > 1.5 && b < 2.1) c = a > R.w * 0.57 && a < R.w * 0.76 && b > 1.55 && b < 2.05 ? hexLin(0x4a5a5a) : hexLin(0x6a4a1a);
    } else if (w === 'grained_wainscot_plaster') {
      if (b < 0.9) c = mul(ALBEDO.grained_wood, 0.9 + 0.2 * ((a * 2.2) % 1 < 0.05 ? 0.4 : 1));
    } else if (w === 'brick_limewashed') {
      const row = Math.floor(b / 0.075), off = (row % 2) * 0.11;
      if (b % 0.075 < 0.01 || (a + off) % 0.22 < 0.012) c = mul(c, 0.86);
    } else if (w === 'rough_boards') {
      const board = Math.floor(a / 0.22);
      c = mul(finishColour('rough_boards', 'walls'), 0.55 + 0.3 * hash01(board, 11));
      if (a / 0.22 - board < 0.06) c = mul(c, 0.5);
    } else if (b < 0.15) c = mul(ALBEDO.grained_wood, 1.2);
    // a door in the right wall of a finished room, toward the back
    if (face === 'right' && w !== 'rough_boards' && w !== 'brick_limewashed' && a > R.d * 0.62 && a < R.d * 0.62 + 0.95 && b < 2.15) {
      c = b > 2.05 || a < R.d * 0.62 + 0.06 || a > R.d * 0.62 + 0.89 ? ALBEDO.grained_wood : mul(ALBEDO.grained_wood, 0.8);
    }
  }
  for (const [pf, x0, x1, y0, y1, colour] of pieces) {
    if (pf === face && a >= x0 && a <= x1 && b >= y0 && b <= y1) c = colour;
  }
  return c;
}

/**
 * The light on a point of the box with normal n: from the window (the front wall's middle, by day:
 * its sky as a few patches, by their solid angle and cosines) and from the lamp (a point, by night).
 * Both are relative (the brightest floor by the window about 1); the bounce is a floor of ambient.
 */
function shadeAt(p, n, R, lamp) {
  let day = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const q = [R.w * (0.3 + 0.4 * (i + 0.5) / 4), 0.9 + 1.9 * (j + 0.5) / 3, 0];
    const v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const r2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2 + 0.05, r = Math.sqrt(r2);
    const cs = Math.max(0, (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / r);
    const cw = Math.max(0, -v[2] / r) * 0.6 + 0.4 * Math.max(0, v[1] / r); // the sky comes in from above
    day += (cs * cw) / r2;
  }
  day = 0.22 + 0.9 * day * (R.w * 0.4 * 1.9 / 12) / Math.PI;
  const v = [lamp.at[0] - p[0], lamp.at[1] - p[1], lamp.at[2] - p[2]];
  const r2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2 + 0.1, r = Math.sqrt(r2);
  const cl = Math.max(0, (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / r);
  const night = 0.06 + (lamp.candela / 12) * (0.55 * cl / r2 + 0.04);
  return { day: Math.min(day, 1.4), night };
}

/** The box point seen at projected (sx, sy) in [-1, 1]: { face, p [x, y, z] metres, n, a, b }. */
export function unproject(sx, sy, R = ROOM_M) {
  const k = 1 / PROJ_BACK - 1;
  let x, y, z, face;
  if (Math.max(Math.abs(sx), Math.abs(sy)) <= PROJ_BACK) { x = sx / PROJ_BACK; y = sy / PROJ_BACK; z = 1; face = 'back'; }
  else if (Math.abs(sx) >= Math.abs(sy)) { z = (1 / Math.abs(sx) - 1) / k; x = Math.sign(sx); y = sy * (1 + z * k); face = sx < 0 ? 'left' : 'right'; }
  else { z = (1 / Math.abs(sy) - 1) / k; y = Math.sign(sy); x = sx * (1 + z * k); face = sy < 0 ? 'floor' : 'ceiling'; }
  const p = [(x + 1) * R.w / 2, (y + 1) * R.h / 2, z * R.d];
  const n = face === 'back' ? [0, 0, -1] : face === 'left' ? [1, 0, 0] : face === 'right' ? [-1, 0, 0] : face === 'floor' ? [0, 1, 0] : [0, -1, 0];
  const [a, b] = face === 'back' ? [p[0], p[1]] : face === 'left' || face === 'right' ? [p[2], p[1]] : [p[0], p[2]];
  return { face, p, n, a, b };
}
/** The projected (sx, sy) of box coordinates (x, y in [-1, 1], z in [0, 1] from the window). */
export const project = (x, y, z) => { const s = 1 + z * (1 / PROJ_BACK - 1); return [x / s, y / s]; };

/**
 * The atlas: every kind of the library in one cell, row by row. { width, height, rgba, cols, rows,
 * kinds, lamp: { kelvin, rgb } }. RGB is sRGB, A linear (LAMP_RANGE).
 */
export function paintAtlas(library, lamps, { cell = CELL_PX, cols = ATLAS_COLS, ss = 2 } = {}) {
  const kinds = streetKinds(library);
  const rows = Math.ceil(kinds.length / cols);
  const width = cols * cell, height = rows * cell;
  const rgba = new Uint8Array(width * height * 4);
  const R = ROOM_M;
  let kelvin = 0, kn = 0;
  kinds.forEach((kind, ki) => {
    const spec = library.kinds[kind];
    const pieces = piecesOf(kind, spec, R);
    const lamp = lampOf(spec, lamps, R);
    kelvin += lamp.kelvin; kn++;
    const cx = (ki % cols) * cell, cy = Math.floor(ki / cols) * cell;
    for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) {
      let rgb = [0, 0, 0], dayL = 0, nightL = 0;
      for (let u = 0; u < ss; u++) for (let v = 0; v < ss; v++) {
        const sx = ((i + (u + 0.5) / ss) / cell) * 2 - 1;
        const sy = 1 - ((j + (v + 0.5) / ss) / cell) * 2; // the image's top row is the ceiling
        const q = unproject(sx, sy, R);
        const c = faceColour(kind, spec, R, pieces, q.face, q.a, q.b);
        const s = shadeAt(q.p, q.n, R, lamp);
        // the corners and edges of the box, a little darker (the bounce reaches them less)
        const edge = Math.min(q.p[0], R.w - q.p[0], q.p[1], R.h - q.p[1], R.d - q.p[2]);
        const ao = 0.75 + 0.25 * Math.min(1, edge / 0.35);
        rgb = rgb.map((x, k) => x + c[k] * s.day * ao);
        dayL += s.day * ao; nightL += s.night * ao;
      }
      const o = ((cy + j) * width + cx + i) * 4, n = ss * ss;
      for (let k = 0; k < 3; k++) rgba[o + k] = Math.round(linearToSrgb(Math.min(1, rgb[k] / n)) * 255);
      rgba[o + 3] = Math.round(Math.min(1, nightL / dayL / LAMP_RANGE) * 255);
    }
  });
  kelvin = Math.round(kelvin / kn);
  return { width, height, rgba, cols, rows, cell, kinds, lamp: { kelvin, rgb: kelvinRGB(kelvin).map((v) => Math.round(v * 1000) / 1000) } };
}

// --- PNG --------------------------------------------------------------------------------------

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** An 8-bit RGBA PNG of `rgba`; `deflate` is zlib's (node:zlib deflateSync), passed in to keep this pure. */
export function encodePng(width, height, rgba, deflate) {
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  const chunk = (type, data) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width); dv.setUint32(4, height); ihdr[8] = 8; ihdr[9] = 6;
  const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflate(raw)), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** GPU bytes of the atlas as the page holds it: RGBA8 with its mip chain. */
export function atlasGpuBytes(width, height) {
  let bytes = 0;
  for (let w = width, h = height; ; w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
    bytes += w * h * 4;
    if (w === 1 && h === 1) break;
  }
  return bytes;
}

/** The page's table (tools/bake_fake_rooms.mjs writes it beside the atlas). */
export function tableDoc(table, atlas, year) {
  return {
    schema: FAKE_ROOMS, year, generated_by: 'tools/bake_fake_rooms.mjs', grade: 'reconstructed', liberty: 'L-interiors-generated-4055',
    atlas: { image: `${year}.png`, width: atlas.width, height: atlas.height, cols: atlas.cols, rows: atlas.rows, cell: atlas.cell,
      back: PROJ_BACK, lamp_range: LAMP_RANGE, lamp_kelvin: atlas.lamp.kelvin, lamp_rgb: atlas.lamp.rgb, room_depth_m: ROOM_DEPTH_M },
    kinds: table.kinds, no_kind: NO_KIND, max: MAX,
    forms: table.forms.map(({ key, width_m, depth_m, eave_m, storeys, levels, bays, table: t, sampled, agree }) =>
      ({ key, width_m, depth_m, eave_m, storeys, levels, bays, table: t, sampled, agree })),
  };
}

export { luminance };
