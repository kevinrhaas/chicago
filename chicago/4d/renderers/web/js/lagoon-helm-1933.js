// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * lagoon-helm-1933.js — take the helm of a 1933 lagoon launch or the Water Gate gondola (T-4413).
 *
 * Kevin, 2026-12-18: "Make sure you can board and drive the boats everything you could board or
 * drive you should be able to do both". The fair's shuttle launches and its gondola were ridden
 * (Board, fair-transit-1933.js: the launch's own pilot takes the visitor from landing to landing);
 * this lets the visitor take one at the helm as well, the way fleet-helm.js does for 1871:
 *
 *  - A CRAFT for each boat lagoon-boats-1933.js draws (seven launches and the gondola): her length
 *    and beam, the eye at her wheel (a launch's is forward under the windscreen) or on the
 *    gondola's stern deck at her oar, her pose, begin/move/end. While held she leaves the timetable
 *    (launch-service-1933.js keeps her slot running on a stand-in, so no other boat's times move)
 *    and is drawn where the visitor steers her, her wake and the gondola's oar with her way.
 *  - ONE INTERACT THING, `lagoon:helm`, at the boat lying nearest the visitor (at a landing or where
 *    they left her): Take the helm, beside the landing's Board. Go ashore while aboard.
 *  - THE NAVIGATION RULES, from the scene as it stands: the bed of the lagoons and the lake (the
 *    1933 heightfield, water at its `water_surface_m`), the bridges and landing floats over the
 *    water as solid (the walk decks over water), the Science Bridge's launch opening between its
 *    centre pile bents left open, the other boats and the City of New York as hulls.
 *  - BACK ON HER TIMES. Left anywhere, she lies there while the visitor is near; once they are well
 *    away from her and from where her timetable has got to, she takes up her times again. Nobody is
 *    ever aboard a boat the visitor holds but the visitor, so nobody is stranded.
 *
 * Reconstructed play (L-lagoon-helm-1933-4413): how she handles and where anyone may take her are ours.
 */
import { insideDeck } from './deck-surface.js';

const DEG = Math.PI / 180;
const turn = (a, b) => ((b - a + 540) % 360) - 180;
/** How each kind answers the visitor's hand: top speed (m/s), turn (deg/s at full way), way on (m/s²), draft (m). */
export const LAGOON_KINDS = Object.freeze({
  launch: { max_speed_m_s: 3.4, turn_deg_s: 24, accel: 0.55, draft_m: 0.55, masted: false },
  gondola: { max_speed_m_s: 1.5, turn_deg_s: 16, accel: 0.3, draft_m: 0.3, masted: false },
});
/** The hull a boat presents to the rules (lagoon-boats-1933.js: launch 11.4 × 2.68 m, gondola 10.6 × 1.46 m). */
const HULL = { launch: { length: 11.4, beam: 2.68 }, gondola: { length: 10.6, beam: 1.46 } };
/** The eye at her helm, in her frame (x ahead, y up from the water, z to starboard): a launch's wheel
 * stands at x 3.16 behind its windscreen (lagoon-boats-1933.js launch()); the gondolier stands on the
 * stern deck at her oar's fork (x -2.81, z 0.71). */
export const HELM_EYE = { launch: { x: 2.25, y: 1.8, z: 0 }, gondola: { x: -3.7, y: 2.2, z: 0.25 } };
/** The Science Bridge's launch opening: between the pile bents either side of its centre bay
 * (north-bridge-1933.js leaves that bay without piles; 17 bays over its 129.7 m axis). */
export const SCIENCE_OPENING = { id: 'science_bridge_1933', e: [2173.2, 2179.4] };
/** A visitor this near (beyond half her length) can step aboard a boat lying at a landing. */
const STEP_M = 4.2;
/** A boat the visitor left takes up her times once they are this far from her and from her slot. */
const HOME_M = 170;
const OBSTACLE_CELL = 60;

/** The polygon clipped to the half plane e ≤ x (keep = -1) or e ≥ x (keep = 1). */
export function clipE(pts, x, keep) {
  const inside = (p) => (keep < 0 ? p[0] <= x : p[0] >= x);
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (x - a[0]) / (b[0] - a[0]); out.push([x, a[1] + (b[1] - a[1]) * t]); }
  }
  return out.length > 2 ? out : null;
}

/** The walk decks over the water, as obstacles (a bridge with its opening cut out). `clearance(deck,
 * e, n)` (m under its middle), where given, lets a boat without masts under a bridge that high. */
export function waterObstacles(decks, isWater, { clearance = null, under = 2.6 } = {}) {
  const out = [];
  for (const d of decks ?? []) {
    const pts = d?.pts;
    if (!Array.isArray(pts) || pts.length < 3) continue;
    let ce = 0, cn = 0, wet = 0;
    for (const [e, n] of pts) { ce += e; cn += n; if (isWater(e, n)) wet++; }
    ce /= pts.length; cn /= pts.length;
    if (!isWater(ce, cn) && wet * 2 < pts.length) continue;
    let clear = null;
    try { clear = clearance && d.kind === 'bridge' ? clearance(d, ce, cn) : null; } catch { clear = null; }
    if (Number.isFinite(clear) && clear >= under) { out.push({ id: d.id ?? `deck:${out.length}`, kind: 'bridge', stops: 'masted', pts }); continue; }
    const kind = d.kind === 'bridge' ? 'low_bridge' : 'landing';
    if (d.id === SCIENCE_OPENING.id) {
      const [a, b] = SCIENCE_OPENING.e;
      const w = clipE(pts, a, -1), east = clipE(pts, b, 1);
      if (w) out.push({ id: `${d.id}:w`, kind, pts: w });
      if (east) out.push({ id: `${d.id}:e`, kind, pts: east });
      continue;
    }
    out.push({ id: d.id ?? `deck:${out.length}`, kind, pts });
  }
  return out;
}

/**
 * @param {object} o
 *   lagoon   lagoon-boats-1933.js's return ({ boats, pieces, fairService }), or a function answering it now
 *            (a change of detail builds the city, and its boats, again) · terrain (surfaceHeight,
 *   isWater, inBounds) · water (the water surface, m) · decks () → the walk decks · pilot () → the
 *   boat pilot (or the stand-in that loads it) · busy () → a reason the visitor cannot take a boat now
 */
export function createLagoonHelm({ lagoon, terrain, water = -0.589, decks = () => [], pilot = () => null, busy = () => null } = {}) {
  let source = null, boats = [];
  /** The boats of the city as it stands; a rebuilt city's are taken up afresh. */
  function sync() {
    const now = typeof lagoon === 'function' ? lagoon() : lagoon;
    if (now === source) return;
    if (held && pilot()?.craft?.layer === 'lagoon1933') pilot()?.leave?.();
    source = now; held = null; away.clear(); fixed = null; navAt = null;
    boats = (now?.boats ?? []).filter((b) => b?.car && b?.mesh);
  }
  const ground = (e, n) => (terrain?.surfaceHeight?.(e, n) ?? 0) - water;
  const isWater = (e, n) => ground(e, n) < -0.1;
  let held = null;
  const away = new Set();
  const census = { taken: 0, home: 0 };

  /* ------------------------------------------------------------ the rules boat-pilot.js reads */
  let fixed = null;
  function index() {
    if (fixed) return fixed;
    fixed = new Map();
    for (const o of waterObstacles(decks(), isWater)) {
      const es = o.pts.map((p) => p[0]), ns = o.pts.map((p) => p[1]);
      for (let i = Math.floor(Math.min(...es) / OBSTACLE_CELL); i <= Math.floor(Math.max(...es) / OBSTACLE_CELL); i++) {
        for (let j = Math.floor(Math.min(...ns) / OBSTACLE_CELL); j <= Math.floor(Math.max(...ns) / OBSTACLE_CELL); j++) {
          const k = `${i},${j}`;
          if (!fixed.has(k)) fixed.set(k, []);
          fixed.get(k).push(o);
        }
      }
    }
    return fixed;
  }
  function obstaclesNear(e, n, r) {
    const idx = index(), seen = new Set(), list = [];
    for (let i = Math.floor((e - r) / OBSTACLE_CELL); i <= Math.floor((e + r) / OBSTACLE_CELL); i++) {
      for (let j = Math.floor((n - r) / OBSTACLE_CELL); j <= Math.floor((n + r) / OBSTACLE_CELL); j++) {
        for (const o of idx.get(`${i},${j}`) ?? []) if (!seen.has(o)) { seen.add(o); list.push(o); }
      }
    }
    return list;
  }
  const kinds = {};
  for (const [k, v] of Object.entries(LAGOON_KINDS)) kinds[k] = { ...v };
  const nav = { kinds, under_keel_m: 0.2, channel: null, obstacles: [], bounds: { e: [800, 3625], n: [-7140, -1955] } };
  let navAt = null;
  function navNow() {
    if (!held) return nav;
    const p = held.pose;
    if (!navAt || Math.hypot(p.e - navAt[0], p.n - navAt[1]) > 15) {
      // What she lies inside when taken (none, at a landing) never holds her: only what she meets.
      nav.obstacles = obstaclesNear(p.e, p.n, 80).filter((o) => !insideDeck(p.e, p.n, o.pts));
      navAt = [p.e, p.n];
    }
    return nav;
  }
  // The City of New York lies at her gangway on the South Lagoon's west shore (lagoon-boats-1933.js).
  const byrd = { id: 'lagoon_byrd_1933', e: 2113.51, n: -3641.56, bearing: 151.743, length: 46.5, beam: 9.5 };
  function hulls() {
    if (!held) return [];
    const p = held.pose, out = [byrd];
    for (const b of boats) {
      if (b === held.boat) continue;
      const c = b.car;
      if (Math.abs(c.e - p.e) > 120 || Math.abs(c.n - p.n) > 120) continue;
      const h = HULL[c.word === 'gondola' ? 'gondola' : 'launch'];
      out.push({ id: c.id, e: c.e, n: c.n, bearing: c.heading, length: h.length, beam: h.beam });
    }
    return out;
  }
  const rules = { nav: navNow, ground, hulls: () => hulls() };
  sync();

  /* ------------------------------------------------------------ the craft */
  const kindOf = (b) => (b.car.word === 'gondola' ? 'gondola' : 'launch');
  function stand(b) {
    // The stand-in that keeps her slot in the timetable while she is away (launch-service-1933.js).
    return { mesh: { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } }, car: { id: b.car.id, body: { length: b.car.body.length } }, wake: null, oar: null };
  }
  function draw(b, p, speed) {
    const { mesh, car } = b;
    mesh.position.x = p.e; mesh.position.z = -p.n;
    mesh.rotation.y = (90 - p.bearing) * DEG;
    car.e = car.body.e = p.e; car.n = car.body.n = p.n;
    car.heading = ((p.bearing % 360) + 360) % 360;
    car.speed = Math.abs(speed); car.stop = null;
    const max = LAGOON_KINDS[kindOf(b)].max_speed_m_s;
    const k = Math.min(1, Math.abs(speed) / max);
    if (b.wake) { b.wake.visible = speed > 0.15; b.wake.scale.x = k; b.wake.scale.z = 0.5 + 0.5 * k; }
    if (b.oar) {
      b.oarT = (b.oarT ?? 0) + (b.dt ?? 0);
      const ph = 2 * Math.PI * b.oarT / 2.6;
      b.oar.rotation.y = k * 0.31 * Math.sin(ph);
      b.oar.rotation.x = k * (0.015 + 0.068 * Math.cos(ph));
    }
  }
  function craftOf(b) {
    if (b.craft) return b.craft;
    const kind = kindOf(b), h = HULL[kind];
    const pose = { e: b.car.e, n: b.car.n, bearing: b.car.heading, y: water };
    b.craft = {
      id: b.car.id, layer: 'lagoon1933', kind, masted: false,
      length: h.length, beam: h.beam, draft: LAGOON_KINDS[kind].draft_m, airDraft: 2.3,
      helm: HELM_EYE[kind], rules,
      name: kind === 'gondola' ? 'the Water Gate gondola' : `the ${b.car.name.toLowerCase()}`,
      short: kind === 'gondola' ? 'the gondola' : 'the launch',
      pose,
      begin() {
        pose.e = b.car.e; pose.n = b.car.n; pose.bearing = b.car.heading; pose.y = water;
        b.away ??= stand(b);
        held = { boat: b, pose }; away.add(b); census.taken++; navAt = null;
        b.car.stop = null; b.car.nextStop = null;
      },
      move(p, { speed = 0 } = {}) { pose.e = p.e; pose.n = p.n; pose.bearing = p.bearing; draw(b, pose, speed); },
      end() { if (held?.boat === b) held = null; draw(b, pose, 0); },
    };
    return b.craft;
  }

  /* ------------------------------------------------------------ the one Interact thing */
  let near = null;
  const nameOf = (b) => (b ? craftOf(b).name : 'a launch');
  const thing = {
    id: 'lagoon:helm', kind: 'boat', states: ['here', 'aboard'], state: 'here', at: [1e9, 0], reach: 0,
    get name() { return near ? nameOf(near).replace(/^the /, 'The ') : 'Lagoon launch'; },
    outline: () => near?.mesh ?? null,
    actions: {
      here: [{
        id: 'pilot', label: 'Take the helm',
        said: () => `At the helm of ${nameOf(near)}`,
        refuse: () => {
          if (!near) return 'No boat near';
          const why = busy();
          if (why) return why;
          if (!away.has(near) && Math.abs(near.car.speed) > 0.05) return 'She is under way: take her at a landing';
          const p = pilot();
          if (!p) return 'Nobody can take a boat here';
          if (p.active) return 'Already at the helm';
          return null;
        },
        steps: [{ label: 'Going aboard', run: (t) => { if (t === 0 && near) pilot()?.take(craftOf(near)); }, until: () => !pilot()?.stepping, timeout: 8 }],
      }],
      aboard: [{
        id: 'ashore', label: 'Go ashore', said: () => 'Ashore',
        refuse: () => (held ? null : 'Not aboard'),
        steps: [{ label: 'Going ashore', run: (t) => { if (t === 0) pilot()?.leave(); }, until: () => !pilot()?.stepping, timeout: 8 }],
      }],
    },
  };

  /* ------------------------------------------------------------ each frame */
  function update(dt, camera) {
    sync();
    const ce = camera?.position?.x ?? 0, cn = -(camera?.position?.z ?? 0);
    const pc = pilot()?.craft ?? null;
    if (held && pc?.id !== held.boat.car.id) held = null;
    for (const b of away) {
      b.dt = dt;
      if (held?.boat === b) continue;
      // Left: she lies where the visitor left her; once they are well away from her and from where
      // her times have got to, she takes them up again (her stand-in has kept her slot).
      const slot = b.away?.mesh?.position;
      const far = Math.hypot(b.car.e - ce, b.car.n - cn) > HOME_M && (!slot || Math.hypot(slot.x - ce, -slot.z - cn) > HOME_M);
      if (far) { b.away = null; away.delete(b); census.home++; }
    }
    // The thing stands at the nearest boat the visitor could step aboard: lying still at a landing or where left.
    let best = null, bd = Infinity;
    for (const b of boats) {
      const c = b.car;
      if (!away.has(b) && !(c.stop && Math.abs(c.speed) < 0.05)) continue;
      const d = Math.hypot(c.e - ce, c.n - cn) - (c.body.length / 2 + STEP_M);
      if (d < bd) { bd = d; best = b; }
    }
    near = held?.boat ?? best;
    if (near) { thing.at = [near.car.e, near.car.n]; thing.reach = near.car.body.length / 2 + STEP_M; } else { thing.at = [ce + 1e6, cn]; thing.reach = 0; }
    thing.state = held ? 'aboard' : 'here';
  }

  return {
    thing, census, craftOf, update, rules,
    get boats() { sync(); return boats; },
    get held() { return held?.boat ?? null; },
    get nav() { return navNow(); },
    /** Whether boat `b` is off her times (held or left). */
    isAway: (b) => away.has(b),
  };
}
