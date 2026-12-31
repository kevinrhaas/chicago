// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-boats-helm-1893.js — the 1893 lagoon boats taken at the helm, or ridden (T-4413).
 *
 * Kevin, 2026-12-18: "everything you could board or drive you should be able to do both", then
 * "Or just ride if there is a captain also". The six boats fair-boats-1893.js lays on the Jackson
 * Park lagoons (two electric launches, two gondolas, the Venetian sailing boat and the Japanese boat)
 * were scenery: neither boarded nor steered. Flinn's guide has the launches run by the Electric
 * Launch and Navigation Company and the gondolas let by the hour, each with its own man aboard, so
 * every one of them is now both:
 *
 *  - TAKE THE HELM (the wheel of a launch, a gondola's oar, the tiller of the other two): the visitor
 *    steers her by the scene's water (the e1893 heightfield), its bridges (a span high enough lets a
 *    boat without masts under it; a low one, or any for the sailing boat's masts, stops her) and
 *    landings, and the other boats (boat-pilot.js);
 *  - RIDE: her boatman takes the visitor out on the lagoon and back to where she lay (boat-captain.js;
 *    the trip is ours, L-captain-ride-4413), and hands over the helm when asked.
 *
 * Left anywhere, she lies there while the visitor is near, and is back at her place once they are
 * well away. Where she lies and how she handles are reconstructed (L-fair-boats-helm-1893-4413).
 * The boatman himself is not drawn (no figure stands aboard these boats yet).
 */
import { waterObstacles } from './lagoon-helm-1933.js';
import { outAndBackPlan, offerWhen } from './boat-captain.js';
import { deckHeightAt } from './deck-surface.js';

const DEG = Math.PI / 180;
/** Per kind: hull (m), the eye at her helm in her frame (x ahead, y up from the water, z to starboard),
 * which way her bow lies in the mesh (all four along the mesh's -x, the pier study's convention),
 * handling, masts, the words. */
export const FAIR_KINDS_1893 = Object.freeze({
  launch: { length: 11.24, beam: 2.46, helm: { x: -4.4, y: 1.75, z: 0 }, bow: '-x', max_speed_m_s: 2.6, turn_deg_s: 18, accel: 0.4, draft_m: 0.5,
    masted: false, air: 2.3, take: 'Take the wheel', ride: 'Ride: her pilot takes you round', name: 'an electric launch' },
  gondola: { length: 10.82, beam: 1.44, helm: { x: -4.6, y: 2.6, z: 0.2 }, bow: '-x', max_speed_m_s: 1.4, turn_deg_s: 15, accel: 0.3, draft_m: 0.3,
    masted: false, air: 1.4, take: 'Take the oar', ride: 'Ride: her gondolier rows you round', name: 'a gondola' },
  sail: { length: 9.8, beam: 2.04, helm: { x: -4.0, y: 1.6, z: 0 }, bow: '-x', max_speed_m_s: 1.6, turn_deg_s: 14, accel: 0.25, draft_m: 0.35,
    masted: true, air: 6.4, take: 'Take the tiller', ride: 'Ride: her boatman sails you round', name: 'the Venetian sailing boat' },
  japan: { length: 9.8, beam: 2.04, helm: { x: -4.0, y: 1.55, z: 0 }, bow: '-x', max_speed_m_s: 1.5, turn_deg_s: 14, accel: 0.25, draft_m: 0.35,
    masted: false, air: 2.2, take: 'Take the sweep', ride: 'Ride: her boatman takes you round', name: 'the Japanese boat' },
});
/** Within this of her side a visitor on the bank hails her and her man brings her in (m). */
const STEP_M = 25;
const HOME_M = 200;

/** The mesh's yaw (deg) for a bearing, and back: the bow's way in the mesh decides. */
export const yawFor = (bow, bearing) => (bow === '+z' ? 180 - bearing : 270 - bearing);
export const bearingFor = (bow, yawDeg) => ((((bow === '+z' ? 180 - yawDeg : 270 - yawDeg) % 360) + 360) % 360);

/**
 * @param {object} o boats (fair-boats-1893.js `update.boats`) · terrain · water (m) · decks () → walk
 *   decks · pilot () → the boat pilot (or its loader) · busy () → a reason not to now
 */
export function createFairBoatsHelm1893({ boats = [], terrain, water = 0.193, decks = () => [], pilot = () => null, busy = () => null } = {}) {
  const ground = (e, n) => (terrain?.surfaceHeight?.(e, n) ?? 0) - water;
  const isWater = (e, n) => ground(e, n) < -0.1;
  let held = null, obstacles = null, source = null, list = [], moored = null;
  /** The boats as the city stands (a change of detail builds them again). */
  function sync() {
    const now = typeof boats === 'function' ? boats() : boats;
    if (now === source) return;
    if (held && pilot()?.craft?.layer === 'fair1893') pilot()?.leave?.();
    source = now; held = null; obstacles = null; moored = null;
    list = (now ?? []).filter((b) => b?.mesh && FAIR_KINDS_1893[b.kind]).map((b) => {
      const k = FAIR_KINDS_1893[b.kind];
      const home = { e: b.e, n: b.n, bearing: bearingFor(k.bow, b.yaw) };
      return { ...b, k, home, pose: { ...home, y: water }, away: false };
    });
  }
  sync();
  const kinds = {};
  for (const [id, k] of Object.entries(FAIR_KINDS_1893)) kinds[id] = { max_speed_m_s: k.max_speed_m_s, turn_deg_s: k.turn_deg_s, accel: k.accel, draft_m: k.draft_m, masted: k.masted };
  function allObstacles() {
    obstacles ??= waterObstacles(decks(), isWater, { clearance: (d, e, n) => deckHeightAt(d, e, n) - 0.45 - water });
    return obstacles;
  }
  const nav = { kinds, under_keel_m: 0.15, channel: null, obstacles: [] };
  const navNow = () => {
    const p = held?.pose;
    nav.obstacles = p ? allObstacles().filter((o) => o.pts.some(([e, n]) => Math.abs(e - p.e) < 150 && Math.abs(n - p.n) < 150)) : allObstacles();
    return nav;
  };
  const hullOf = (b) => ({ id: b.id, e: b.pose.e, n: b.pose.n, bearing: b.pose.bearing, length: b.k.length, beam: b.k.beam });
  const hulls = () => list.filter((b) => b !== held).map(hullOf).concat(
    moored ??= decks().filter(d => d.moored).map(d => d.moored));
  const rules = { nav: navNow, ground, hulls };

  function draw(b) {
    const p = b.pose;
    b.mesh.position.x = p.e; b.mesh.position.z = -p.n;
    b.mesh.rotation.y = yawFor(b.k.bow, p.bearing) * DEG;
  }
  function craftOf(b) {
    if (b.craft) return b.craft;
    const k = b.k;
    b.craft = {
      id: b.id, layer: 'fair1893', kind: b.kind === 'gondola' ? 'gondola' : b.kind, masted: k.masted,
      length: k.length, beam: k.beam, draft: k.draft_m, airDraft: k.air, helm: k.helm, rules,
      seat: { x: -1.6, y: 1.45, z: 0.5 },
      name: b.title ? `the ${b.title.replace(/^(an?|the) /i, '').toLowerCase()}` : k.name,
      short: { launch: 'the launch', gondola: 'the gondola', sail: 'the sailing boat', japan: 'the Japanese boat' }[b.kind],
      pose: b.pose,
      begin() { held = b; b.away = true; },
      move(p) { b.pose.e = p.e; b.pose.n = p.n; b.pose.bearing = p.bearing; draw(b); },
      end() { if (held === b) held = null; },
    };
    return b.craft;
  }
  const plans = new Map();
  let near = null;
  const thing = offerWhen({
    id: 'fair1893:boat', kind: 'boat', states: ['here', 'aboard'], state: 'here', at: [1e9, 0], reach: 0,
    get name() { return near ? (near.title ?? near.k.name) : 'A lagoon boat'; },
    outline: () => near?.mesh ?? null,
    actions: {
      here: [{
        id: 'pilot', get label() { return near?.k.take ?? 'Take the helm'; },
        said: () => `At the helm of ${near ? craftOf(near).name : 'her'}`,
        refuse: () => {
          if (!near) return 'No boat near';
          const why = busy(); if (why) return why;
          const p = pilot();
          if (!p) return 'Nobody can take a boat here';
          if (p.active) return 'Already aboard a boat';
          return null;
        },
        steps: [{ label: 'Stepping aboard', run: (t) => { if (t === 0 && near) pilot()?.take(craftOf(near)); }, until: () => !pilot()?.stepping, timeout: 8 }],
      }, {
        id: 'ride', get label() { return near?.k.ride ?? 'Ride'; },
        said: () => `Aboard ${near ? craftOf(near).name : 'her'}`,
        refuse: () => {
          if (!near) return 'No boat near';
          const why = busy(); if (why) return why;
          const p = pilot();
          if (!p?.ride) return 'Nobody can take a boat here';
          if (p.active) return 'Already aboard a boat';
          held = near;   // the plan reads the rules round her
          const plan = outAndBackPlan(craftOf(near), { nav: navNow(), ground, hulls, reach: 200, cruise: 0.7 });
          held = null;
          plans.set(near, plan);
          return plan ? null : 'Her boatman cannot get her clear just now';
        },
        steps: [{ label: 'Stepping aboard', run: (t) => {
          if (t !== 0 || !near) return;
          const plan = plans.get(near); plans.delete(near);
          if (plan) pilot()?.ride(craftOf(near), plan);
        }, until: () => !pilot()?.stepping, timeout: 8 }],
      }],
      aboard: [{
        id: 'ashore', label: 'Go ashore', said: () => 'Ashore',
        refuse: () => (held ? null : 'Not aboard'),
        steps: [{ label: 'Going ashore', run: (t) => { if (t === 0) pilot()?.leave(); }, until: () => !pilot()?.stepping, timeout: 8 }],
      }, {
        id: 'helm', get label() { return held?.k.take ?? 'Take the helm'; }, when: () => !!pilot()?.captained,
        said: () => `At the helm of ${held ? craftOf(held).name : 'her'}`,
        refuse: () => (held && pilot()?.captained ? null : 'Already at the helm'),
        steps: [{ label: 'Taking the helm', run: (t) => { if (t === 0) pilot()?.takeHelm(); }, until: () => !pilot()?.stepping, timeout: 6 }],
      }],
    },
  });

  function update(dt, camera) {
    sync();
    const ce = camera?.position?.x ?? 0, cn = -(camera?.position?.z ?? 0);
    const pc = pilot()?.craft ?? null;
    if (held && pc?.id !== held.id) held = null;
    let best = null, bd = Infinity;
    for (const b of list) {
      if (b.away && b !== held && Math.hypot(b.pose.e - ce, b.pose.n - cn) > HOME_M && Math.hypot(b.home.e - ce, b.home.n - cn) > HOME_M) {
        Object.assign(b.pose, b.home); b.away = false; draw(b);
      }
      const d = Math.hypot(b.pose.e - ce, b.pose.n - cn) - (b.k.length / 2 + STEP_M);
      if (d < bd) { bd = d; best = b; }
    }
    near = held ?? best;
    if (near) { thing.at = [near.pose.e, near.pose.n]; thing.reach = near.k.length / 2 + STEP_M; } else { thing.at = [ce + 1e6, cn]; thing.reach = 0; }
    thing.state = held ? 'aboard' : 'here';
  }
  return { thing, update, craftOf, rules, get boats() { sync(); return list; }, get held() { return held; } };
}
