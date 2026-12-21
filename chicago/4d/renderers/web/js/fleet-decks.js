/**
 * fleet-decks.js — T-3553: the decks of the 1871 port's moored hulls, as ground a person stands
 * on, and the places aboard and on the quay beside each where the river's people work.
 *
 * Kevin, 2026-12-01, on the river front by South Water Street: "i see almost no people along
 * the riverfront, not on boats or tending boats or working outside in any of the buildings that
 * is freaky". The fleet (fleet.js, T-3877) draws 219 hulls moored at the quays as instances,
 * nobody aboard. The town's people (human-days.js, crowd.js) stand on `figureGround`, which
 * knew the streets, walks, wharf decks and tunnel ramps but not a deck afloat. This answers it:
 *
 *   at(e, n)        the height underfoot aboard a moored hull (its deck, a deckhouse roof, a
 *                   canal boat's hatch boards: fleet-model.js fleetDeckPlan) or on the gangway
 *                   put out from her to the quay, or null anywhere else;
 *   places(id)      for one moored hull, her named places aboard (deck, deck_end, bow, rail,
 *                   roof, roof_end), where her gangway meets her (`gang`) and the quay (`quay`),
 *                   a stack of goods a few metres up the quay (`pile`), the far end of the dock
 *                   toward the warehouses and the street where goods are trucked to (`yard`), and
 *                   her way below as a door ({ leaf, step, outward_deg }), every one as
 *                   [local_e, local_n, heading].
 *
 * The gangway is found at load: from her side at the plan's `gang` station, toward the bank
 * (`bank` in data/boats/vessels_1871.json), to the quay or, without a mapped deck, the first dry ground,
 * and a little onto it. A hull whose quay is not found within GANG_MAX_M has no gangway and no
 * quay places: her own hands work aboard, nobody is put on the water.
 *
 * Pure: no three.js, no DOM (fleet-model.js's plans are plain numbers). World: local east and
 * north metres; heights from the waterline (y 0), as the fleet draws the hulls. Reconstructed:
 * where the gangways go and where goods stand are ours (L-river-work-1871-3553).
 */
import { hasLandingDeck } from './deck-surface.js';
import { fleetDeckPlan } from './fleet-model.js';

const DEG = Math.PI / 180;
const CELL_M = 24;
/** The longest gangway put out from a hull's side to her quay (m). */
export const GANG_MAX_M = 9;
/** A gangway's half-width, for the height lookup (m). */
const GANG_HALF_M = 0.65;
/** How far onto the quay the gangway runs (m), and where the hands stand on the quay and the goods are piled. */
const GANG_ONTO_M = 0.6;
const QUAY_M = 1.6;
const PILE_M = [6, 3.5];
/** How far up the dock the goods are trucked, at most and at least (m): short of a building. */
const YARD_M = [45, 10];
const r2 = (v) => Math.round(v * 100) / 100;

/** Local (x forward, z to starboard) of a pose -> [e, n]. */
function toEnu(p, x, z) {
  const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
  return [p.e + fe * x + fn * z, p.n + fn * x - fe * z];
}
/** The bearing of a local direction (dx forward, dz to starboard) on a hull of bearing `b`. */
function bearingOf(b, dx, dz) {
  const r = b * DEG, fe = Math.sin(r), fn = Math.cos(r);
  return ((Math.atan2(fe * dx + fn * dz, fn * dx - fe * dz) / DEG) + 360) % 360;
}

/**
 * `doc` is data/boats/vessels_1871.json; `isWater(e, n)` the terrain's water; `ground(e, n)` the
 * height of the ground and decks ashore (null where unknown); `blocked(e, n)` a building there.
 */
export function createFleetDecks(doc, { decks = [], isWater = () => false, ground = () => null, blocked = () => false } = {}) {
  const quays = decks.filter(d => d.kind === 'quay');
  const quayIds = new Set(quays.map(d => d.id));
  const hulls = [];
  const byId = new Map();
  const cells = new Map();
  const add = (key, h) => { if (!cells.has(key)) cells.set(key, []); const list = cells.get(key); if (!list.includes(h)) list.push(h); };
  const census = { moored: 0, gangways: 0 };
  for (const rec of doc?.vessels ?? []) {
    if (rec?.state !== 'moored') continue;
    const plan = fleetDeckPlan(rec.kind);
    if (!plan || !Number.isFinite(rec.e) || !Number.isFinite(rec.n)) continue;
    census.moored++;
    const pose = { e: rec.e, n: rec.n, bearing: rec.bearing ?? 0 };
    const b = pose.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
    // Which side lies to the bank: +1 starboard, -1 port.
    const [be, bn] = Array.isArray(rec.bank) ? rec.bank : [pose.e, pose.n];
    const side = ((be - pose.e) * fn - (bn - pose.n) * fe) >= 0 ? 1 : -1;
    const h = { rec, plan, pose, fe, fn, side, gang: null, r: plan.L / 2 + 1 };
    // T-4479. Shallow ground breaks the water before the first planks.
    // Search the actual quay polygons, including the next bay along.
    // A short bay can end just before the usual gangway station. Try
    // other stations within a quarter length, alternating fore and aft.
    const mapped = quayIds.has(rec.quay);
    const out = [side * fn, -side * fe];
    const search = mapped ? Math.floor(plan.L / 4) : 0;
    const reachM = mapped ? GANG_MAX_M : GANG_MAX_M + plan.B / 2;
    for (let k = 0; k <= 2 * search; k++) {
      const shift = k % 2 ? (k + 1) / 2 : -k / 2;
      const x = plan.gang + shift;
      const zs = side * (plan.half(x) - 0.3);
      const fromY = plan.floor(x, zs);
      if (!Number.isFinite(fromY)) continue;
      const from = toEnu(pose, x, zs);
      for (let s = 0.5; s <= reachM; s += 0.25) {
        const e = from[0] + out[0] * s, n = from[1] + out[1] * s;
        if (mapped ? !hasLandingDeck(quays, e, n) : isWater(e, n)) continue;
        const end = [e + out[0] * GANG_ONTO_M, n + out[1] * GANG_ONTO_M];
        if (mapped && !hasLandingDeck(quays, end[0], end[1])) continue;
        const endY = ground(end[0], end[1]);
        if (!Number.isFinite(endY)) break;
        h.gang = { from, fromY, to: end, toY: endY, len: s + GANG_ONTO_M, out };
        census.gangways++;
        break;
      }
      if (h.gang) break;
    }
    hulls.push(h);
    byId.set(rec.id, h);
    const reach = h.gang ? Math.max(h.r, h.gang.len + 2) : h.r;
    for (let i = Math.floor((pose.e - reach) / CELL_M); i <= Math.floor((pose.e + reach) / CELL_M); i++) {
      for (let j = Math.floor((pose.n - reach) / CELL_M); j <= Math.floor((pose.n + reach) / CELL_M); j++) add(`${i},${j}`, h);
    }
  }

  /** Hulls the visitor has taken from their quay (fleet-helm.js): their berth is open water till they are back. */
  const away = new Set();
  function at(e, n) {
    const list = cells.get(`${Math.floor(e / CELL_M)},${Math.floor(n / CELL_M)}`);
    if (!list) return null;
    let y = null;
    for (const h of list) {
      if (away.size && away.has(h.rec.id)) continue;
      const de = e - h.pose.e, dn = n - h.pose.n;
      if (de * de + dn * dn > (h.r + (h.gang?.len ?? 0)) ** 2) continue;
      const x = de * h.fe + dn * h.fn, z = de * h.fn - dn * h.fe;
      const f = h.plan.floor(x, z);
      if (f !== null) { y = y === null ? f : Math.max(y, f); continue; }
      const g = h.gang;
      if (!g) continue;
      const ge = e - g.from[0], gn = n - g.from[1];
      const along = ge * g.out[0] + gn * g.out[1], across = -ge * g.out[1] + gn * g.out[0];
      if (along < 0 || along > g.len || Math.abs(across) > GANG_HALF_M) continue;
      const gy = g.fromY + (g.toY - g.fromY) * (along / g.len);
      y = y === null ? gy : Math.max(y, gy);
    }
    return y;
  }

  /** The named places of one moored hull (see the head of the file), or null. */
  function places(id) {
    const h = byId.get(id);
    if (!h) return null;
    const { pose, plan, side } = h;
    const face = (f) => (f === 'fore' ? pose.bearing : f === 'aft' ? (pose.bearing + 180) % 360
      : f === 'in' ? bearingOf(pose.bearing, 0, side) : bearingOf(pose.bearing, 0, -side));
    const out = {};
    for (const [name, [x, z, f]] of Object.entries(plan.places)) {
      const [e, n] = toEnu(pose, x, side * z);
      out[name] = [r2(e), r2(n), r2(face(f))];
    }
    const dz = side * plan.door.z;
    const [le, lnn] = toEnu(pose, plan.door.x, dz);
    // The step is on the deck before the way below, toward where the door faces.
    const outward = face(plan.door.face);
    const ob = outward * DEG;
    const step = [le + Math.sin(ob) * 0.7, lnn + Math.cos(ob) * 0.7];
    out.door = { id: `${id}:below`, leaf: { local_e: r2(le), local_n: r2(lnn) }, step: { local_e: r2(step[0]), local_n: r2(step[1]) },
      outward_deg: r2(outward), width_m: 0.9 };
    if (h.gang) {
      const g = h.gang;
      const inward = face('in'), toHull = face('out');
      out.gang = [r2(g.from[0] - g.out[0] * 0.2), r2(g.from[1] - g.out[1] * 0.2), r2(inward)];
      const q = [g.to[0] + g.out[0] * (QUAY_M - GANG_ONTO_M), g.to[1] + g.out[1] * (QUAY_M - GANG_ONTO_M)];
      out.quay = [r2(q[0]), r2(q[1]), r2(toHull)];
      // The goods a few metres up the quay, short of a building; along the quay a little, fore.
      for (const d of PILE_M) {
        const p = [g.to[0] + g.out[0] * d + h.fe * 1.5, g.to[1] + g.out[1] * d + h.fn * 1.5];
        if (blocked(p[0], p[1]) || isWater(p[0], p[1])) continue;
        out.pile = [r2(p[0]), r2(p[1]), r2(toHull)];
        break;
      }
      out.pile ??= out.quay;
      // Up the dock to the warehouse doors and the drays: as far as YARD_M, short of a building
      // (1.5 m off its wall), the water and ground not known; a little along the quay, aft.
      let yard = null;
      for (let d = YARD_M[1]; d <= YARD_M[0]; d += 1) {
        const p = [g.to[0] + g.out[0] * d - h.fe * 2, g.to[1] + g.out[1] * d - h.fn * 2];
        const wall = [p[0] + g.out[0] * 1.5, p[1] + g.out[1] * 1.5];
        if (isWater(p[0], p[1]) || blocked(wall[0], wall[1]) || !Number.isFinite(ground(p[0], p[1]))) break;
        yard = p;
      }
      out.yard = yard ? [r2(yard[0]), r2(yard[1]), r2(toHull)] : out.pile;
    }
    out.vessel = { kind: h.rec.kind, side, bearing: pose.bearing, e: pose.e, n: pose.n, quay: h.rec.quay ?? null };
    return out;
  }

  return {
    at, places, hulls, census, has: (id) => byId.has(id),
    /** T-3553: hull `id` is off her berth (true) or back at it (false). */
    setAway(id, on) { if (on) away.add(id); else away.delete(id); },
    isAway: (id) => away.has(id),
  };
}
