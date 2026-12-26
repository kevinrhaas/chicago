// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-sitters-1933.js — visitors resting on the 1933 fair's seats (T-4419).
 *
 * Kevin, 2026-12-18 ("Keep going"; "I want the focus to be the fair grounds and surrounding
 * area"): the picnic tables, park benches and folding chairs on the lawns (lawns-details.json,
 * T-4403), the Pabst Casino's garden tables and the Cactus Pergola's concrete benches stood empty
 * while the walks were full. The guide (p. 145) has thousands of gaily coloured chairs and benches
 * and the picnic grounds lakeward of the Government Building; the Tribune's Pabst advertisement
 * draws its garden full. So some seats near the visitor now hold a visitor at rest, sitting up
 * on the seat (human-life.js POSTURES `bench`): figures of the shared people layer (humans.js
 * createActor), dressed as the fair's strolling visitors are (fair-people-1933.js
 * visitorDress1933). Nobody is named; which seats are taken, and by whom, is reconstructed
 * (liberty L-1933-seated-visitors-4419).
 *
 * Cost: a whole figure only within SIT_NEAR_M of the visitor and never more than SIT_CAP at once,
 * nearest first (someone seated keeps the place over a few metres' walk).
 *
 * T-4425 (Kevin, 2026-12-19, "Keep going"): beyond that ring the seats no longer read empty. Every
 * other taken seat is handed to the crowd (crowd.js addSource, the shared people layer's middle
 * bodies and far cards, as the fair's strollers are): the same person, in the same dress, set
 * down into the seat to the hip (FAR_HIP_M), so that past a lawn's width what shows over the
 * bench or the table is a body sitting at it. The crowd draws them in its own caps and costs
 * (crowd.js CAPS, MID, FAR): no figure, draw or texture of this module's own.
 *
 * T-4319 (H34): on Full the crowd's bodies and cards carry a seated pose (crowd-body.js seatPose, the
 * whole figure's `bench`), so each row also gives the seat's reference (`seat`): past the ring the same
 * person sits on the seat, the hip where their whole figure's was at the hand-over. The phones' details
 * keep the standing body set down to the hip (`y`).
 */
import { visitorDress1933 } from './fair-people-1933.js';
import { lidoDeck, lidoPlaces } from './lido-1933.js';
import { pergolaSeats } from './cactus-pergola-1933.js';
import { layFigure } from './figure-contact.js';

export const SIT_NEAR_M = Object.freeze({ full: 70, balanced: 55, light: 40 });
export const SIT_CAP = Object.freeze({ full: 14, balanced: 8, light: 4 });
export const LIBERTY = 'L-1933-seated-visitors-4419';
const DEG = Math.PI / 180;
// The pelvis of a figure in the `bench` posture is 0.12 m over the spot it stands on, and the
// hip joint sits about 0.09 m over the seat it rests on.
const HIP_OVER_SEAT = 0.09 - 0.12;
const KEEP_M = 6;
/** T-4425: how high a standing body's hip joint is, a grown visitor's and a child's (m): the crowd's
 *  standing body is set this far down into the seat, its hip at the seat's hip height. */
const FAR_HIP_M = Object.freeze({ adult: 0.93, child: 0.62 });

function hash(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Every seat a visitor could take, from the context's furnishing rows ([kind, e, n, h, yaw, …],
 * fair-furnishings.js draws each facing local -z) and the pergola's benches. Each is
 * { key, e, n, seat (height over the furniture's ground), heading, at: [e, n] of the piece }.
 * Seats in the furniture's own frame (fair-furnishings.js): a picnic table's fixed seats at
 * z ±0.86 h, their top at 0.595 h; a park bench's slats at 0.534 h; a folding chair's at 0.575 h.
 */
export function seatsOf(rows = [], records = [], tier = 'full') {
  const terraces = rows.filter(row => row[0] === 'lido_floor');
  const out = [];
  const put = (key, e0, n0, yaw, x, z, seat, turn = 0, setting = null) => {
    const a = yaw * DEG, c = Math.cos(a), s = Math.sin(a);
    out.push({ key, e: e0 + x * c - z * s, n: n0 - x * s - z * c, seat, heading: (yaw + turn + 360) % 360, at: [e0, n0], ...setting });
  };
  for (const [kind, e, n, h, yaw, , width, depth] of rows) {
    const id = `${kind}:${e.toFixed(2)}:${n.toFixed(2)}`;
    if (kind === 'table') {
      for (const x of [-0.42, 0.42]) {
        put(`${id}:${x}:a`, e, n, yaw, x, 0.86 * h + 0.04, 0.595 * h);
        put(`${id}:${x}:b`, e, n, yaw, x, -0.86 * h - 0.04, 0.595 * h, 180);
      }
    } else if (kind === 'lido') {
      // Each table belongs to a single slab, including the four chairs
      // nearest the edge. Keep one deck reference for the whole party.
      const deck = lidoDeck(terraces, e, n);
      if (!deck) continue;
      const places = lidoPlaces(e, n, tier);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        put(`${id}:${i}`, e, n, yaw, .345 * width * Math.sin(a), .345 * depth * Math.cos(a),
          .195 * h, -90 * i, { deck, occupied: places.includes(i) });
      }
    } else if (kind === 'bench') {
      for (const x of [-0.45, 0.45]) put(`${id}:${x}`, e, n, yaw, x, 0.03, 0.534 * h);
    } else if (kind === 'chair') {
      put(id, e, n, yaw, 0, 0.04, 0.575 * h);
    }
  }
  // T-4636: the chairs round the Belgian Village's café tables (villageTables1933).
  if (records.length) for (const [i, [e, n, spin]] of villageTables1933.entries()) {
    const chairs = tier === 'light' ? 3 : 4;
    for (let k = 0; k < chairs; k++) {
      const a = spin + 2 * Math.PI * k / chairs;
      out.push({ key: `village:${i}:${k}`, e: e + 0.88 * Math.cos(a), n: n + 0.88 * Math.sin(a), seat: 0.47 + 0.012,
        heading: ((-90 - a / DEG) % 360 + 360) % 360, at: [e, n], occupied: (i * 5 + k * 3) % 7 < 4 });
    }
  }
  for (const record of records) {
    for (const [i, s] of pergolaSeats(record).entries()) {
      const heading = (Math.atan2(s.toward[0], s.toward[1]) / DEG + 360) % 360;
      out.push({ key: `pergola:${i}`, e: s.e, n: s.n, seat: s.y, heading, at: [s.e, s.n] });
    }
  }
  return out;
}

/**
 * T-4636. The café tables in the Belgian Village's square, as belgian-village-1933.js draws them:
 * east, north and the first chair's angle (radians, from east), its chairs 0.92 m from the middle,
 * three on Light and four on Full, their seats 0.47 m over the setts.
 */
export const villageTables1933 = Object.freeze([
  [2075.83, -3942.53, 0],
  [2076.82, -3945.59, 0.6],
  [2078.48, -3952.60, 0.3],
  [2078.97, -3956.59, 1],
  [2066.72, -3943.95, 0.2],
  [2059.21, -3958.95, 0.8],
  [2060.32, -3961.16, 0.1],
]);

/** About half the table seats, two in five bench places and a third of the chairs are taken. */
const SHARE = { table: 55, bench: 40, chair: 33, pergola: 50 };
export function taken(seats) {
  return seats.filter((s) => s.occupied ?? (hash(s.key) % 100 < (SHARE[s.key.split(':')[0]] ?? 40)));
}

/** Who sits there: a man or a woman, now and then a child at a picnic table. */
export function sitterOf(seat) {
  const h = hash('sitter:' + seat.key);
  const child = seat.key.startsWith('table') && h % 7 === 0;
  return visitorDress1933(`sit-${h.toString(36)}`, (h >>> 3) % 2 ? 'f' : 'm', child);
}

/**
 * @param {object} o humans (humans.js: createActor) · tier · rows (context fair_furnishings) ·
 *   records (the pergola's fair_districts record, if any) · ground (e, n) → height · group · problems
 */
export function createFairSitters({ humans, tier = 'full', rows = [], records = [], ground, group, problems = [], changed = null }) {
  const seats = taken(seatsOf(rows, records, tier));
  const near = SIT_NEAR_M[tier] ?? SIT_NEAR_M.full, cap = SIT_CAP[tier] ?? SIT_CAP.full;
  const held = new Map();   // seat key → actor
  const census = { seats: seats.length, built: 0, shown: 0, refused: 0, error: null };
  const refused = new Set();   // a seat whose figure could not be made stays empty
  let lastE = Infinity, lastN = Infinity;
  function seatHeight(s) {
    // main.js passes figureGround, which already includes the terrace.
    // Only furniture set into grass has the 12 mm grounding offset.
    const base = s.deck ? ground?.(s.deck[1], s.deck[2]) : ground?.(...s.at);
    return (Number.isFinite(base) ? base - (s.deck ? 0 : .012) : 0) + s.seat;
  }
  function make(s) {
    const dress = sitterOf(s);
    const instance = { id: `sitter:${s.key}`, contract_version: 1, display: 'shown', scene: '1933', review_required: false,
      appearance: { asset_id: dress.asset_id, ...(dress.dress_of ? { dress_of: dress.dress_of } : {}), look1933: dress.look1933 },
      placement: { local_e: s.e, local_n: s.n, heading_deg: s.heading, anchor: 'terrain' },
      behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: (hash(s.key) % 89) / 89 }, lod: { policy: 'auto' },
      interaction: { opens: 'none', selectable: false, radius_m: 0 },
      provenance: { grade: 'reconstructed', basis: 'An anonymous visitor resting on a fair seat: which seats were taken, and by whom, is reconstructed.', liberty: LIBERTY } };
    const actor = humans.createActor(instance, { identity: { kind: 'extra', personId: null, person: null, profile: null, role: null } });
    actor.e = s.e; actor.n = s.n; actor.heading = s.heading;
    actor.standY = seatHeight(s) + HIP_OVER_SEAT;
    actor.setState?.('standing');
    actor.setPosture?.('bench', { seconds: 0 });
    actor.animateM = near;
    group.add(actor.root);
    actor.place?.();
    census.built++;
    return actor;
  }
  function drop(key) {
    const actor = held.get(key);
    if (!actor) return;
    try { actor.dispose(); } catch { /* gone */ }
    actor.root.removeFromParent();
    held.delete(key);
  }
  function choose(ce, cn) {
    const wanted = [];
    for (const s of seats) {
      const d = Math.hypot(s.e - ce, s.n - cn);
      if (d < near && !refused.has(s.key)) wanted.push({ s, d });
    }
    // Nearest first, but someone already seated counts as KEEP_M nearer, so a short walk does
    // not unseat and rebuild people over a metre or two.
    const rank = (w) => w.d - (held.has(w.s.key) ? KEEP_M : 0);
    // A distant standing body lowered to a seat shows through the open
    // sides of a terrace chair. Reserve the full sitting poses at the tables
    // while the camera is close, even if a lawn bench was visible first.
    const terrace = wanted.some(w => w.s.deck && w.d < 14);
    wanted.sort((a, b) => (terrace && Number(!!b.s.deck) - Number(!!a.s.deck)) || rank(a) - rank(b));
    const keep = wanted.slice(0, cap);
    const keys = new Set(keep.map((w) => w.s.key));
    const before = held.size;
    let moved = false;
    for (const key of [...held.keys()]) if (!keys.has(key)) { drop(key); moved = true; }
    for (const { s } of keep) {
      if (held.has(s.key)) continue;
      try { held.set(s.key, make(s)); } catch (err) {
        refused.add(s.key); census.refused++;
        if (!census.error) problems.push(`fair sitters: ${s.key} could not be made (${err?.message ?? err})`);
        census.error = String(err?.message ?? err);
      }
    }
    // T-4425: who is drawn whole changed: the crowd's list of the rest is read again (`changed`).
    if (moved || held.size !== before) changed?.();
  }
  // T-4425: the seats nobody is drawn whole on, for the crowd (crowd.js addSource `outdoors`).
  const farOf = new Map();   // seat key → { row, y }
  function farRow(s) {
    let f = farOf.get(s.key);
    if (!f) {
      const dress = sitterOf(s);
      const child = dress.asset_id?.startsWith('child_');
      const y = seatHeight(s) + HIP_OVER_SEAT + 0.12 - (child ? FAR_HIP_M.child : FAR_HIP_M.adult);
      f = { row: { person: `sit1933:${s.key}`, asset_id: dress.asset_id, ...(dress.dress_of ? { dress_of: dress.dress_of } : {}),
        look1933: dress.look1933, far: true, at: { e: s.e, n: s.n, heading_deg: s.heading }, y,
        // T-4319 (H34): where their whole figure would stand (make's standY), so a crowd body with a
        // seated frame sits on the seat as the whole figure does; `y` where it has none.
        seat: seatHeight(s) + HIP_OVER_SEAT } };
      farOf.set(s.key, f);
    }
    return f.row;
  }
  function outdoors(v, within, limit = Infinity) {
    if (!v || !Number.isFinite(v.e) || !Number.isFinite(v.n)) return [];
    const found = [];
    for (const s of seats) {
      if (held.has(s.key) || refused.has(s.key)) continue;
      const d = Math.hypot(s.e - v.e, s.n - v.n);
      if (d <= within) found.push({ ...farRow(s), d });
    }
    return found.sort((a, b) => a.d - b.d).slice(0, limit);
  }
  function update(dt, camera) {
    if (!humans?.createActor || !camera?.position || !seats.length) return;
    const ce = camera.position.x, cn = -camera.position.z;
    if ((ce - lastE) ** 2 + (cn - lastN) ** 2 > 9) { lastE = ce; lastN = cn; choose(ce, cn); }
    census.shown = 0;
    // T-4323: and the ground under each sitter's feet (figure-contact.js).
    for (const actor of held.values()) { actor.update(dt, camera.position); layFigure(actor); census.shown++; }
  }
  return {
    group, census, update, outdoors,
    get figures() { return [...held.values()]; },
    dispose() { for (const key of [...held.keys()]) drop(key); },
  };
}
