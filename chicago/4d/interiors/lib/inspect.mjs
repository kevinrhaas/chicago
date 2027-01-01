/**
 * T-4096 — what a visitor can inspect inside a building, and the card it opens.
 *
 * Every piece of furniture (the plan's slots, furnish.mjs) and every fitting (its fittings,
 * dress.mjs) is inspectable: picked by a ray against its box in the plan's frame, the box
 * models.mjs draws it in (the footprint's width along u, its depth along n, the front facing n,
 * from its floor and its base up), and answered with a card that says what it is, the room it
 * stands in, its grade, the basis its place rests on and that basis's records. The records are cited through
 * interiors/furniture/sources.json, a copy of the data/sources records the kits and the lamp kit
 * cite (tools/test_interiors_inspect.mjs holds the copy to them, and holds every inspectable
 * thing's sources to it).
 *
 * Pure: no THREE, no page. The page (interior-entry.js) hands in the ray in the plan's frame.
 */

import { insideOrOn, onSegment, strictlyInside } from './geometry.mjs';

export const GRADES = ['attested', 'inferred', 'reconstructed'];
/** A carpet, a mat or a paper is picked as at least this thick (m). */
export const FLAT_M = 0.04;

const words = (id) => String(id ?? '').replace(/_+/g, ' ').trim();
const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** A kit's pieces by id, kept on the kit (each kit is read once a page). */
export function pieceOf(kit, id) {
  let byId = kitIndex.get(kit);
  if (!byId) { byId = new Map((kit?.pieces ?? []).map((p) => [p.id, p])); kitIndex.set(kit, byId); }
  return byId.get(id) ?? null;
}
const kitIndex = new WeakMap();

/**
 * The plan's inspectable things as boxes in its frame: { thing, set ('period' | 'dressing'), room
 * (plan.rooms index), c [x, y, z] (centre), u [x, z] and n [x, z] (unit axes), hw, hh, hd (half
 * width, height and depth) }. y is over the building's base, as the plan's floors are.
 */
export function boxesOf(plan) {
  const byRoom = new Map((plan.rooms ?? []).map((r, i) => [r.id, i]));
  const floorOf = (t) => {
    if (Number.isFinite(t.floor_m)) return t.floor_m;
    const r = plan.rooms?.[byRoom.get(t.room)];
    return plan.levels?.[r?.level]?.floor_m ?? 0;
  };
  const out = [];
  const take = (t, set) => {
    if (!Array.isArray(t?.at) || !Array.isArray(t.footprint)) return;
    const a = (t.facing_deg ?? 0) * Math.PI / 180, n = [Math.cos(a), Math.sin(a)], u = [n[1], -n[0]];
    const h = Math.max(t.height_m > 0 ? t.height_m : 0, FLAT_M);
    const y0 = floorOf(t) + (t.base_m ?? t.mount_m ?? 0);
    out.push({ thing: t, set, room: byRoom.get(t.room) ?? -1, c: [t.at[0], y0 + h / 2, t.at[1]], u, n,
      hw: Math.max(t.footprint[0], FLAT_M) / 2, hh: h / 2, hd: Math.max(t.footprint[1], FLAT_M) / 2 });
  };
  for (const s of plan.slots ?? []) take(s, 'period');
  for (const f of plan.fittings ?? []) take(f, 'dressing');
  return out;
}

/** Where a ray (origin o, unit direction d, both [x, y, z] in the plan's frame) enters a box, or null. */
export function rayBox(b, o, d) {
  const px = o[0] - b.c[0], py = o[1] - b.c[1], pz = o[2] - b.c[2];
  const O = [px * b.u[0] + pz * b.u[1], py, px * b.n[0] + pz * b.n[1]];
  const D = [d[0] * b.u[0] + d[2] * b.u[1], d[1], d[0] * b.n[0] + d[2] * b.n[1]];
  const H = [b.hw, b.hh, b.hd];
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(D[k]) < 1e-12) { if (Math.abs(O[k]) > H[k]) return null; continue; }
    let a = (-H[k] - O[k]) / D[k], c = (H[k] - O[k]) / D[k];
    if (a > c) [a, c] = [c, a];
    if (a > t0) t0 = a;
    if (c < t1) t1 = c;
    if (t0 > t1) return null;
  }
  return t0;
}

/**
 * The nearest box a ray meets: { box, t } or null. `rooms` (a Set of plan.rooms indices) keeps it
 * to the rooms the eye can see; `far` is how far the ray reaches.
 */
export function pickBox(boxes, o, d, { far = Infinity, rooms = null } = {}) {
  let best = null, bestT = far;
  for (const b of boxes) {
    if (rooms && !rooms.has(b.room)) continue;
    const t = rayBox(b, o, d);
    if (t !== null && t < bestT) { bestT = t; best = b; }
  }
  return best ? { box: best, t: bestT } : null;
}

/** The records a card cites: each id with its copied record (sources.json), or the id alone. */
export function citationsOf(ids, sources = {}) {
  return [...new Set(ids ?? [])].map((id) => ({ source_id: id, ...(sources?.[id] ?? {}) }));
}

const NONE = 0xffff;
/**
 * The plan's inspectable things packed for the page (door.mjs prepareEntry hands it over with the
 * rest of a prepared building): n things, `box` (Float32, 9 a thing: centre x y z, u x z, half
 * width, height and depth), `room` (Uint16, the plan.rooms index), `set` (Uint8: 0 period, 1
 * dressing), and `piece`, `basis`, `grade`, `material` (Uint16 indices into `names`). Its sources
 * are its basis's in its kit, as furnish.mjs and dress.mjs give them (thingOf).
 */
export function packInspect(plan) {
  const boxes = boxesOf(plan), n = boxes.length;
  const names = [], ix = new Map();
  const name = (v) => {
    if (v === undefined || v === null || v === '') return NONE;
    if (!ix.has(v)) { ix.set(v, names.length); names.push(v); }
    return ix.get(v);
  };
  const box = new Float32Array(n * 9), room = new Uint16Array(n), set = new Uint8Array(n);
  const piece = new Uint16Array(n), basis = new Uint16Array(n), grade = new Uint16Array(n), material = new Uint16Array(n);
  boxes.forEach((b, i) => {
    box.set([b.c[0], b.c[1], b.c[2], b.u[0], b.u[1], b.hw, b.hh, b.hd, 0], i * 9);
    room[i] = b.room < 0 ? NONE : b.room;
    set[i] = b.set === 'dressing' ? 1 : 0;
    piece[i] = name(b.thing.piece); basis[i] = name(b.thing.basis); grade[i] = name(b.thing.grade); material[i] = name(b.thing.material);
  });
  return { n, names, box, room, set, piece, basis, grade, material };
}

const SETS = ['period', 'dressing'];
/** A packed thing as cardOf takes it: { id, set, piece, room, basis, grade, material, sources }. */
export function thingOf(pack, i, { kits, plan = null } = {}) {
  const at = (col) => (col[i] === NONE ? undefined : pack.names[col[i]]);
  const set = SETS[pack.set[i]], basis = at(pack.basis);
  return { id: `${i}`, set, piece: at(pack.piece), room: pack.room[i] === NONE ? undefined : plan?.rooms?.[pack.room[i]]?.id,
    basis, grade: at(pack.grade), material: at(pack.material), sources: [...(kits?.[set]?.bases?.[basis]?.sources ?? [])] };
}

/** The nearest packed thing a ray meets: { i, t } or null (as pickBox). */
export function pickPacked(pack, o, d, { far = Infinity, rooms = null } = {}) {
  let best = -1, bestT = far;
  const b = { c: [0, 0, 0], u: [0, 0], n: [0, 0], hw: 0, hh: 0, hd: 0 };
  for (let i = 0; i < pack.n; i++) {
    if (rooms && !rooms.has(pack.room[i])) continue;
    const k = i * 9, B = pack.box;
    b.c[0] = B[k]; b.c[1] = B[k + 1]; b.c[2] = B[k + 2]; b.u[0] = B[k + 3]; b.u[1] = B[k + 4];
    b.n[0] = -B[k + 4]; b.n[1] = B[k + 3]; b.hw = B[k + 5]; b.hh = B[k + 6]; b.hd = B[k + 7];
    const t = rayBox(b, o, d);
    if (t !== null && t < bestT) { bestT = t; best = i; }
  }
  return best >= 0 ? { i: best, t: bestT } : null;
}

/**
 * T-4895. Seeing a doorway brings the adjoining room into the draw, even when
 * the visitor points at the wall beside it. Check just the winning segment
 * against the visible cells' walls and floors. Use the actual sill, head and jambs,
 * without the extra clearance cells.mjs gives a moving eye. Multi-part plans
 * don't yet have all their cells in a common frame.
 */
export function blocksInspection(plan, graph, rooms, o, d, far, shut) {
  if (!graph || graph.whole) return false;
  const floors = plan?.year === 1871 && plan.kit === 'landmark' && Math.abs(d[1]) > 1e-10;
  for (const i of rooms) {
    const { polygon, y0, y1, level } = graph.rooms[i];
    // As in assemble.mjs, a floor covers only its own room, minus the wells
    // of flights arriving in it. Don't extend a storey across an open hall,
    // project it over a sunken floor or cut through the foot of a flight.
    if (floors && level > 0 && y0 === plan.levels[level].floor_m) {
      const t = (y0 - o[1]) / d[1];
      if (t > 0 && t < far - 1e-5) {   // allow contact with a fitting's packed Float32 box
        const p = [o[0] + t * d[0], o[2] + t * d[2]];
        if (strictlyInside(p, polygon) && !graph.adj[i].some(l =>
          l.kind === 'flight' && graph.rooms[l.to].level < level && insideOrOn(p, l.polygon))) return true;
      }
    }
    for (let k = 0; k < polygon.length; k++) {
      const a = polygon[k], b = polygon[(k + 1) % polygon.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const det = d[0] * dz - d[2] * dx;
      if (Math.abs(det) < 1e-10) continue;
      // o + t*d meets a + u*(b-a) in plan.
      const x = a[0] - o[0], z = a[1] - o[2];
      const t = (x * dz - z * dx) / det;
      if (t <= 0 || t >= far) continue;
      const u = (x * d[2] - z * d[0]) / det;
      if (u < 0 || u > 1) continue;
      const y = o[1] + t * d[1];
      if (y < y0 || y > y1) continue;
      const point = [o[0] + t * d[0], o[2] + t * d[2]];
      const passes = l => l.edge && l.kind !== 'stair_well' && y >= l.heights[0] && y <= l.heights[1]
        && onSegment(point, ...l.edge) && !shut?.(l.portal);
      if (!graph.adj[i].some(passes) && !graph.outside.some(l => l.to === i && passes(l))) return true;
    }
  }
  return false;
}

function roomWords(plan, roomId) {
  const r = (plan?.rooms ?? []).find((q) => q.id === roomId);
  const kind = r?.kind ? words(r.kind) : 'room';
  const level = Number.isInteger(r?.level) ? r.level : null;
  const floor = level === null ? '' : level === 0 ? ' on the ground floor' : level < 0 ? ' in the basement' : ` on floor ${level + 1}`;
  return `the ${kind}${floor}`;
}

function gradeOf(g) { return GRADES.includes(g) ? g : 'reconstructed'; }

/**
 * A piece's or a fitting's card, in the shape the town's cards take (street-furniture.js
 * itemCard): { id, sidecar: { name, change_note, placement, attributes, citations, research_note } }.
 */
export function cardOf(thing, set, { kits, sources = {}, plan = null, id = null } = {}) {
  const kit = kits?.[set] ?? null;
  const piece = pieceOf(kit, thing.piece);
  const basis = kit?.bases?.[thing.basis] ?? null;
  const grade = gradeOf(thing.grade ?? piece?.grade);
  const ids = [...(thing.sources ?? [])];
  const name = piece?.name ?? sentence(words(thing.piece));
  const where = roomWords(plan, thing.room);
  const layer = thing.layer ?? piece?.layer ?? null;
  const kind = piece?.category ?? (layer ? `${words(layer)} dressing` : 'furniture');
  const what = piece?.description ?? `${sentence(name)}, of the ${words(layer ?? 'furniture')} a room of its kind held.`;
  return {
    id: id ?? `interior:${thing.id}`,
    sidecar: {
      name,
      phase: null,
      change_note: `${what} In ${where}.`,
      placement: {
        symbolic_location: where,
        position_confidence: grade,
        position_sources: ids,
        position_note: `Its place is ${grade === 'attested' ? 'attested' : 'set by our rule for a room of this kind'}${basis?.text ? `: ${basis.text}` : '.'}`,
      },
      attributes: {
        kind: { value: kind, confidence: grade, sources: ids, note: basis?.text ?? 'No record has been registered for this piece; it is our reconstruction.' },
        ...(thing.material ? { material: { value: words(thing.material), confidence: grade, sources: ids, note: '' } } : {}),
      },
      citations: citationsOf(ids, sources),
      research_note: ids.length
        ? 'The records cited are the cross-check for the rule that furnished this room; none of their pages has been matched to this building.'
        : 'No record stands behind this piece yet: it is what a room of this kind in this year is taken to have held.',
    },
  };
}

/** Every inspectable thing of a prepared building: its packed things and its lamps (light.mjs lampsOf). */
export function inspectablesOf(pack, { kits, plan = null, lamps = [] } = {}) {
  const out = [];
  for (let i = 0; i < (pack?.n ?? 0); i++) { const t = thingOf(pack, i, { kits, plan }); out.push({ id: t.id, set: t.set, thing: t }); }
  for (const l of lamps) out.push({ id: l.id, set: 'lamps', thing: l });
  return out;
}
