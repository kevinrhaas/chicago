// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fleet-helm.js — take the helm of any vessel of the 1871 port: a tug, a propeller, a schooner, a
 * bark, a canal boat.
 *
 * Kevin, 2026-12-04: "I would like to make sure we can pilot and drive boats in 1871", as the 1871
 * trains are ridden and driven (train-ride-1871.js) and the 1812/1835 boats already are
 * (boat-pilot.js, T-3612). The fleet (fleet.js) draws its 247 hulls as instances; this gives
 * boat-pilot.js what it steers in that layer:
 *
 *  - A CRAFT for each hull (`craftOf`): her length, beam and draft, where the eye is at her helm
 *    (in front of a steamer's pilot house, at a sailing vessel's wheel aft, at a canal boat's
 *    tiller), her pose, and begin/move/end. While held, fleet.js draws her where the pilot puts
 *    her, canvas set to the wind when she has way on, and a schooner on the tug's line follows it.
 *  - ONE INTERACT THING, `fleet:helm`, that stands at whichever hull is nearest the visitor: Take
 *    the helm from a quay beside her (or hail one at anchor from the water's edge), Go ashore.
 *  - THE NAVIGATION RULES, made here from the scene as it stands (no file): the bed under her
 *    (the e1871 heightfield, water below 0), the context city's quay decks and bridge decks, the
 *    landmarks' piers, breakwaters and sheds, and the other hulls. The swing bridges open for her
 *    (swing-bridges-1871.js), the railways' too (T-4117): a closed one stops her short, never through it.
 *  - HER HANDS. Every hull moored at a quay has her own hands in the town's day (town_people_1871.py,
 *    L-river-work-1871-3553), standing and working on her deck by fleet-decks.js. Taken out, she
 *    takes the hands who are aboard with her: each is handed from the town's day to a figure of
 *    himself carried at his place on her deck (humans.withhold, as a coachman is handed to his box),
 *    and given back when she is home at her quay. Her deck at the empty quay is no longer ground.
 *  - HOME AGAIN. Left anywhere, she lies where the visitor left her while they are near; once they
 *    are well away from her and her berth, her people bring her back (a tug to her round).
 *
 * Reconstructed play, as the trains' is: where anyone takes a hull and how she handles are ours
 * (docs/LIBERTIES.md L-fleet-helm-1871-3553). Per frame: one pose, a few distances, and the
 * obstacles within reach of the one held hull.
 */
import * as THREE from 'three';
import { FLEET_KINDS, fleetDeckPlan } from './fleet-model.js';
import { createSwingBridges, bridgeObstacles } from './swing-bridges-1871.js';
import { blockedAt } from './boat-pilot.js';
import { loopPlan, outAndBackPlan, offerWhen } from './boat-captain.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** How each kind handles under the visitor's hand: top speed (m/s), turn (deg/s at full way), way on (m/s²). */
export const HELM_KINDS = Object.freeze({
  tug: { max_speed_m_s: 4.6, turn_deg_s: 13, accel: 0.45, masted: false },
  propeller: { max_speed_m_s: 4.1, turn_deg_s: 5.5, accel: 0.22, masted: false },
  sidewheeler: { max_speed_m_s: 4.6, turn_deg_s: 5, accel: 0.2, masted: false },
  schooner: { max_speed_m_s: 3.1, turn_deg_s: 5.5, accel: 0.2, masted: true },
  schooner3: { max_speed_m_s: 3.1, turn_deg_s: 4.5, accel: 0.18, masted: true },
  bark: { max_speed_m_s: 2.9, turn_deg_s: 4, accel: 0.16, masted: true },
  canal_boat: { max_speed_m_s: 1.7, turn_deg_s: 6, accel: 0.25, masted: false },
});
/** The keel the heightfield's river carries (its bed lies 1.1 to 3 m down): the depth asked of every hull. */
const NAV_DRAFT_M = 0.6;
/** Within this of her (beyond half her length), a visitor on the quay can step aboard; one at anchor is hailed. */
const STEP_M = 4.5, HAIL_M = 40;
/** A hull left by the visitor goes home once they are this far from her and from her berth. */
const HOME_M = 420;
/** The tow line from the tug's bitts to the schooner's bow (m). */
const TOW_M = 32;
const OBSTACLE_CELL = 100;
/** East of this (local e, m) the off-grid flat is the lake, not the prairie. */
const LAKE_E = 1400;
/** How far a vessel may be taken (local m): the drawn ground's own box north, south and west, and out
 * over the lake past the crib, where there is nothing left to see (Kevin, 2026-12-25: at thirty knots
 * the open lake is soon run out of). */
const HELM_BOUNDS = Object.freeze({ e: [-7290, 9000], n: [-7090, 4340] });
/** A sailing hull's heel comes and goes at this rate (rad/s): she leans over as she goes about, never
 * at a stroke (Kevin, 2026-12-06: at a stroke, everyone aboard jumped with her). */
const HEEL_RATE = 1.5 * DEG;
export function easeHeel(v, to, dt) {
  const d = to - (v.heel ?? 0), most = HEEL_RATE * dt;
  v.heel = Math.abs(d) <= most ? to : (v.heel ?? 0) + Math.sign(d) * most;
}

/** The eye at her helm, in her frame (x ahead, y up from the water, z to starboard). */
export function helmOf(kind) {
  const k = FLEET_KINDS[kind];
  const plan = fleetDeckPlan(kind);
  if (!k || !plan) return { x: 0, y: 3, z: 0 };
  const { L } = k.hull;
  const eye = 1.65;
  if (kind === 'tug') {
    // On the deckhouse roof at the pilot house's front (fleet-model.js buildTug: the house's forward
    // end at ln.x(0.24), the pilot house 2.5 m long centred 1.3 m aft of it), its windows at her back.
    const x = L / 2 - 0.24 * L + 0.15;
    // A little to starboard of the light pole mast on her centreline forward.
    return { x, y: plan.deckAt(0) + 2.1 + eye, z: 1.1 };
  }
  if (kind === 'propeller') {
    // On the hurricane deck before the pilot house, forward on the roof.
    const x = L / 2 - 0.21 * L + 1.95;
    return { x, y: plan.deckAt(L * 0.1) + 2.72 + eye, z: 0.7 };
  }
  if (kind === 'sidewheeler') {
    // T-4145: on the hurricane deck before the pilot house (fleet-model.js buildSidewheeler: its
    // front 1.5 m before ln.x(0.23)), where the master conned her.
    const x = L / 2 - 0.23 * L + 2.4;
    return { x, y: plan.floor(x, 0.6) + eye, z: 0.6 };
  }
  if (kind === 'canal_boat') {
    const x = -L / 2 + 0.6;
    return { x, y: plan.deckAt(x) + eye + 0.35, z: 0 };
  }
  // A sailing vessel: at the wheel aft of the cabin trunk, a step to starboard to see past the masts.
  const x = -L * 0.46;
  return { x, y: plan.deckAt(x) + eye, z: 0.6 };
}

/** T-4413 boats: where a visitor riding with her master stands, in her frame: a tug's foredeck before
 * her pilot house, a steamer's hurricane deck, a sailing vessel's quarterdeck by the helm (her own
 * hands' places, fleet-model.js `places`). */
export function seatOf(kind) {
  const plan = fleetDeckPlan(kind);
  if (!plan) return null;
  const at = { tug: 'bow', propeller: 'roof', sidewheeler: 'roof', canal_boat: 'roof' }[kind] ?? 'deck_end';
  const [x, z0] = plan.places[at] ?? [0, 0];
  // A tug's light pole mast stands on her centreline just ahead of the bow place: sit to starboard of it.
  const z = kind === 'tug' ? z0 + FLEET_KINDS.tug.hull.B * 0.22 : z0;
  const y = plan.floor(x, z) ?? plan.deckAt(x);
  return { x, y: y + 1.65, z };
}

const insidePoly = (e, n, pts) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x, y] = pts[i], [a, b] = pts[j];
    if ((y > n) !== (b > n) && e < (a - x) * (n - y) / (b - y) + x) hit = !hit;
  }
  return hit;
};

/**
 * @param {object} o
 *   vessels (fleet.js's), byId, routeAt (route, s) → pose, terrain, city () → the context city,
 *   people () → { humans, hands (vesselId) → her hands' person ids, decks } once mounted, confidence, problems, season () → string,
 *   fire () → minutes or null
 */
export function createFleetHelm({ vessels, byId, routeAt, terrain = null, city = () => null, people = () => null,
  rail = () => null, horse = () => null, confidence = null, problems = [], season = () => 'summer',
  routePoints = () => null, hour = () => null, sailing = [6, 19] } = {}) {
  // The street bridges and (T-4117) the railways' river crossings, which swing for her as the streets' do.
  // T-4170: and the horse railways' rails on the street spans, and their cars, which wait for an open one
  const bridges = createSwingBridges({ city, rail, horse, bed: (e, n) => bed(e, n), confidence, problems });
  /** The hands she carries, drawn with her. */
  const figures = new THREE.Group();
  figures.name = 'fleet-helm-hands';
  const group = new THREE.Group();
  group.name = 'fleet-helm';
  group.add(bridges.group, figures);
  let held = null;          // the vessel at the visitor's helm
  const away = new Set();   // hulls off their berth or route (held or left)
  const census = { taken: 0, home: 0, carried: 0 };

  /* ------------------------------------------------------------ fixed obstacles, indexed once */
  let fixed = null;
  function fixedIndex() {
    if (fixed) return fixed;
    const c = city();
    if (!c?.doc) return null;
    fixed = new Map();
    const add = (o) => {
      const es = o.pts.map((p) => p[0]), ns = o.pts.map((p) => p[1]);
      for (let i = Math.floor(Math.min(...es) / OBSTACLE_CELL); i <= Math.floor(Math.max(...es) / OBSTACLE_CELL); i++) {
        for (let j = Math.floor(Math.min(...ns) / OBSTACLE_CELL); j <= Math.floor(Math.max(...ns) / OBSTACLE_CELL); j++) {
          const key = `${i},${j}`;
          if (!fixed.has(key)) fixed.set(key, []);
          fixed.get(key).push(o);
        }
      }
    };
    for (const d of c.doc.walk_decks ?? []) if (d.kind === 'quay' && d.pts?.length > 2) add({ id: d.id, kind: 'wharf', pts: d.pts });
    return fixed;
  }
  /** Never what she lay against when taken, till she is clear of it. */
  function obstaclesNear(e, n, r) {
    return obstaclesNearRaw(e, n, r).filter((o) => !startedIn.has(o.id));
  }
  /** The bridges as they stand now, and the quays. */
  const obstaclesNearRaw = (e, n, r) => fixedNear(e, n, r).concat(bridges.obstaclesNear(e, n, r));
  function fixedNear(e, n, r) {
    const idx = fixedIndex();
    const seen = new Set(), list = [];
    if (idx) {
      for (let i = Math.floor((e - r) / OBSTACLE_CELL); i <= Math.floor((e + r) / OBSTACLE_CELL); i++) {
        for (let j = Math.floor((n - r) / OBSTACLE_CELL); j <= Math.floor((n + r) / OBSTACLE_CELL); j++) {
          for (const o of idx.get(`${i},${j}`) ?? []) if (!seen.has(o)) { seen.add(o); list.push(o); }
        }
      }
    }
    return list;
  }

  /* ------------------------------------------------------------ the rules boat-pilot.js reads */
  const kinds = {};
  for (const [k, h] of Object.entries(HELM_KINDS)) kinds[k] = { ...h, draft_m: NAV_DRAFT_M };
  const nav = { kinds, under_keel_m: 0.2, channel: null, bounds: HELM_BOUNDS, obstacles: [], passage: (craft, reach, held) => passage(craft, reach, held) };
  let navAt = null, clock = 0;
  /** What she lay against or alongside when taken (her quay, a hull rafted beside her): let be till she is clear. */
  const startedIn = new Set();
  function noteStart(v) {
    startedIn.clear();
    const c = craftOf(v), p = v.pose;
    const all = obstaclesNear(p.e, p.n, v.L + 40);
    for (const o of all) {
      if (blockedAt({ kinds, obstacles: [o] }, c, p.e, p.n, p.bearing, { ground: bed, depth: false })) startedIn.add(o.id);
    }
    held = v;
    for (const h of hulls()) {
      if (blockedAt({ kinds, obstacles: [] }, c, p.e, p.n, p.bearing, { ground: bed, depth: false, hulls: () => [h] })) startedIn.add(h.id);
    }
  }
  /** Clear of what she started against: it counts again. */
  function settleStart() {
    if (!held || !startedIn.size) return;
    const c = craftOf(held), p = held.pose;
    for (const id of [...startedIn]) {
      const o = (fixedIndex() ? obstaclesNearRaw(p.e, p.n, held.L + 40) : []).find((x) => x.id === id);
      const h = o ? null : hulls(true).find((x) => x.id === id);
      const still = o ? blockedAt({ kinds, obstacles: [o] }, c, p.e, p.n, p.bearing, { ground: bed, depth: false })
        : h ? blockedAt({ kinds, obstacles: [] }, c, p.e, p.n, p.bearing, { ground: bed, depth: false, hulls: () => [h] }) : null;
      if (!still) { startedIn.delete(id); navAt = null; }
    }
  }
  /**
   * The line through the swing bridge she is making for (Kevin, 2026-12-25: "i got stuck at the bridge"):
   * { id, a, b (its ends), bearing }, clear of the open span's pier, the quays, the banks and the hulls
   * lying there for the whole of her length, or null where none is within `reach` m ahead or it is not open.
   * `stuck`: held fast there, so where none is clear, the clearest there is, the hulls let be.
   */
  const lines = new Map();
  let linesAt = 0;
  function passage(craft, reach, stuck = false) {
    if (!held || craft.id !== held.id) return null;
    const p = held.pose, fe = Math.sin(p.bearing * DEG), fn = Math.cos(p.bearing * DEG);
    const near = [];
    for (const r of bridges.rows) {
      if (r.target < 90) continue;
      const de = r.c[0] - p.e, dn = r.c[1] - p.n, d = Math.hypot(de, dn);
      if (d < reach + r.span / 2 + craft.length / 2 && de * fe + dn * fn > -r.span / 2 - craft.length / 2) near.push([d, r]);
    }
    near.sort((x, y) => x[0] - y[0]);
    // Hulls come and go: a line is found again every few seconds.
    const now = Math.floor(clock / 5);
    if (linesAt !== now) { linesAt = now; lines.clear(); }
    for (const [, r] of near) {
      const way = fe * r.un - fn * r.ue >= 0 ? 1 : -1, key = `${craft.id}|${r.id}|${way}|${stuck}`;
      if (!lines.has(key)) lines.set(key, passLine(craft, r, way) ?? (stuck ? passLine(craft, r, way, true) : null));
      const l = lines.get(key);
      // not one she is through already
      if (l && (l.b[0] - p.e) * Math.sin(l.bearing * DEG) + (l.b[1] - p.n) * Math.cos(l.bearing * DEG) > 3) return l;
    }
    return null;
  }
  function passLine(craft, r, way, any = false) {
    const open = { ...r, angle: 90, target: 90 }, reach = r.span / 2 + craft.length + 20;
    const obstacles = fixedIndex() ? [...fixedNear(r.c[0], r.c[1], reach), ...bridgeObstacles(open)] : bridgeObstacles(open);
    const lying = any ? [] : vessels.filter((v) => v !== held && v.present && v.rec.tow_of !== held.id && Math.hypot(v.pose.e - r.c[0], v.pose.n - r.c[1]) < reach + v.L / 2)
      .map((v) => ({ id: v.id, e: v.pose.e, n: v.pose.n, bearing: v.pose.bearing, length: v.L, beam: v.B }));
    const rules = { kinds, under_keel_m: 0.2, obstacles }, hullsNear = () => lying;
    const we = r.un * way, wn = -r.ue * way, base = Math.atan2(we, wn) / DEG;
    const pier = Math.max(6, r.W * 0.42, r.W / 2) + 0.5, B = craft.beam / 2;
    const near = pier + B + 0.4, far = r.span / 2 - B - 0.2, mid = (near + far) / 2;
    const offs = [];
    for (let d = 0; d <= Math.max(far - near, 0) / 2 + 0.01; d += 1) offs.push(...(d ? [mid - d, mid + d] : [mid]));
    const p = held.pose, side = (p.e - r.c[0]) * r.ue + (p.n - r.c[1]) * r.un >= 0 ? 1 : -1;
    // The whole length of the pier with her own length either side, or as much of it as there is clear.
    for (const run of [r.span / 2 + craft.length / 2 + 4, r.span / 2, r.W / 2 + 2]) {
      for (const turnBy of [0, 6, -6, 12, -12, 20, -20]) for (const sd of [side, -side]) for (const o of offs) {
        const b = base + turnBy, ge = Math.sin(b * DEG), gn = Math.cos(b * DEG);
        const ce = r.c[0] + r.ue * o * sd, cn = r.c[1] + r.un * o * sd;
        let clear = true;
        for (let t = 0; t <= run && clear; t += 5) for (const k of t ? [t, -t] : [0]) {
          if (blockedAt(rules, craft, ce + ge * k, cn + gn * k, b, { ground: bed, hulls: hullsNear })) { clear = false; break; }
        }
        if (clear) return { id: r.id, a: [ce - ge * run, cn - gn * run], b: [ce + ge * run, cn + gn * run], bearing: (b + 360) % 360 };
      }
    }
    if (!any) return null;
    const run = r.span / 2 + craft.length / 2, o = Math.max(near, mid) * side;
    const ce = r.c[0] + r.ue * o, cn = r.c[1] + r.un * o;
    return { id: r.id, a: [ce - we * run, cn - wn * run], b: [ce + we * run, cn + wn * run], bearing: (base + 360) % 360 };
  }
  function navNow() {
    if (held) {
      const p = held.pose;
      if (!navAt || Math.hypot(p.e - navAt[0], p.n - navAt[1]) > 20 || bridges.census.swinging || navAt.swung) {
        nav.obstacles = obstaclesNear(p.e, p.n, 140 + held.L + 12 * Math.abs(held.speed ?? 0));
        navAt = [p.e, p.n];
        navAt.swung = bridges.census.swinging > 0;
      }
    }
    return nav;
  }
  /** The bed under (e, n): water depth is its negative. Off the measured grid the terrain answers a
   * flat 0: east of the shore that is the open lake (deep), anywhere else dry land. */
  const bed = (e, n) => {
    const h = terrain?.groundHeight?.(e, n) ?? -3;
    if (!terrain?.inBounds || terrain.inBounds(e, n)) return h;
    return h !== 0 ? h : (e > LAKE_E ? -6 : 5);
  };
  /** Every other hull near the held one, for her not to run into (her own tow left out). */
  function hulls(all = false) {
    if (!held) return [];
    const p = held.pose, out = [];
    for (const v of vessels) {
      if (v === held || !v.present || v.rec.tow_of === held.id || (!all && startedIn.has(v.id))) continue;
      if (Math.abs(v.pose.e - p.e) > 260 || Math.abs(v.pose.n - p.n) > 260) continue;
      out.push({ id: v.id, e: v.pose.e, n: v.pose.n, bearing: v.pose.bearing, length: v.L, beam: v.B });
    }
    return out;
  }

  /* ------------------------------------------------------------ her hands */
  /** Her local frame at her berth (x ahead, z to starboard) of (e, n). */
  const berthLocal = (v, e, n) => {
    const b = (v.rec.bearing ?? 0) * DEG, fe = Math.sin(b), fn = Math.cos(b);
    const de = e - v.rec.e, dn = n - v.rec.n;
    return [de * fe + dn * fn, de * fn - dn * fe];
  };
  const poseWorld = (p, x, z) => {
    const b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
    return [p.e + fe * x + fn * z, p.n + fn * x - fe * z];
  };
  /**
   * Taking her from her quay: each of her hands out on her deck goes with her, his own figure handed
   * from the town's day to the hull (humans.withhold, as a coachman to his box); a hand below goes
   * too, unseen; one not drawn is kept from being drawn at her empty berth. Hands ashore keep their day.
   */
  function carryHands(v) {
    v.hands = [];
    const { humans, hands, decks } = people() ?? {};
    if (v.rec.state !== 'moored') return;
    decks?.setAway?.(v.id, true);
    if (!humans?.withhold) return;
    const plan = fleetDeckPlan(v.kind);
    for (const person of hands?.(v.id) ?? []) {
      if (humans.transferred?.(person)) continue;
      const actor = humans.get?.(person) ?? null;
      if (actor?.disposed) continue;
      let local = null;
      if (actor && !actor.indoors) {
        const [x, z] = berthLocal(v, actor.e, actor.n);
        const y = plan?.floor(x, z) ?? null;
        if (y === null) continue;            // ashore, on the gangway or the quay: his day goes on
        local = { x, z, y, heading: ((actor.heading ?? 0) - (v.rec.bearing ?? 0) + 360) % 360 };
      }
      try {
        const release = humans.withhold(person, local ? { externalActor: actor } : {});
        if (local) {
          actor.stopPath?.(); actor.path = null;
          actor.setState?.('standing');
          figures.add(actor.root);
          census.carried++;
        }
        v.hands.push({ person, actor: local ? actor : null, release, ...(local ?? {}) });
      } catch (err) { problems.push(`fleet helm: ${person} not carried — ${err.message}`); }
    }
  }
  /** Home at her quay: each carried hand stands where he stood on her deck there, and is given back to his day. */
  function landHands(v) {
    for (const h of v.hands ?? []) {
      try {
        if (h.actor) {
          const [e, n] = poseWorld({ e: v.rec.e, n: v.rec.n, bearing: v.rec.bearing ?? 0 }, h.x, h.z);
          h.actor.e = e; h.actor.n = n; h.actor.standY = h.y;
          h.actor.heading = ((v.rec.bearing ?? 0) + h.heading) % 360;
          h.actor.carried = null; h.actor.deck = null;
          h.actor.place?.();
        }
        h.release?.();
      } catch (err) { problems.push(`fleet helm: ${h.person} not given back — ${err.message}`); }
    }
    v.hands = null; v.handsAt = null;
    people()?.decks?.setAway?.(v.id, false);
  }
  const camAt = new THREE.Vector3(), foot = new THREE.Vector3();
  const deckMove = new THREE.Matrix4(), deckWas = new THREE.Matrix4();
  /**
   * Each carried hand where his spot on her deck is this frame. Kevin, 2026-12-06, at a schooner's
   * helm: "the people looked like they were jumping up and down". They were stood at her pose and
   * last frame's heave, level, while her hull is drawn heeled (3 degrees under sail, to the other
   * side at a stroke as the wind crossed her stern) and heaving: a hand by the rail sank into her
   * deck or stood off it by a hand's breadth, and jumped the two together each time she flipped.
   * Now through the very matrix she is drawn with (fleet.js, after it is made), so he stands on
   * her deck however she lies.
   */
  function placeHands(v, dt, camera) {
    if (!v.hands?.length) { v.handsAt = null; return; }
    camAt.copy(camera.position);
    const m = v.drawn && v.matrix ? v.matrix : null;
    // Kevin, 2026-12-09, aboard her under way: "these guys all still jump up and down when the
    // boat is moving". Stood on her deck, each was walked by his gait as a man shoved along the
    // ground (5 cm a frame at 3 m/s): feet planted on the river behind him, a step after the body,
    // again and again, his hips pulled down to reach. Her move since last frame is handed to each
    // (humans.js carry), so his feet go with her deck, and he is put on it before he is posed.
    let moved = null;
    if (m) {
      if (v.handsAt) moved = deckMove.copy(m).multiply(deckWas.copy(v.handsAt).invert());
      (v.handsAt ??= new THREE.Matrix4()).copy(m);
    } else v.handsAt = null;
    for (const h of v.hands) {
      if (!h.actor || h.actor.disposed) continue;
      let e, n, y;
      if (m) {
        foot.set(h.x, h.y, h.z).applyMatrix4(m);
        e = foot.x; n = -foot.z; y = foot.y;
      } else {
        [e, n] = poseWorld(v.pose, h.x, h.z);
        y = h.y + (v.heave ?? 0);
      }
      h.actor.e = e; h.actor.n = n;
      h.actor.heading = (v.pose.bearing + h.heading) % 360;
      h.actor.standY = y;
      h.actor.deck = m;   // T-4315: her deck's plane, for where his standing feet lie (humans.js deckGround)
      try {
        h.actor.place?.();
        if (moved) h.actor.carry?.(moved);
        h.actor.update(dt, camAt); h.actor.place?.();
      } catch (err) { problems.push(`fleet helm: ${h.person} — ${err.message}`); h.actor = null; }
    }
  }

  /* ------------------------------------------------------------ the craft */
  function displayName(v) {
    if (v.rec.title) return v.rec.title.replace(/^The /, 'the ');
    return { tug: 'a tug', propeller: 'a propeller', sidewheeler: 'a side-wheel steamer', schooner: 'a schooner', schooner3: 'a three-masted schooner', bark: 'a bark', canal_boat: 'a canal boat' }[v.kind] ?? 'a vessel';
  }
  function craftOf(v) {
    if (v.craft) return v.craft;
    const k = FLEET_KINDS[v.kind];
    v.craft = {
      id: v.id, layer: 'fleet', kind: v.kind, masted: !!k.masted,
      length: k.hull.L, beam: k.hull.B, draft: NAV_DRAFT_M, airDraft: 0,
      helm: helmOf(v.kind), seat: seatOf(v.kind) ?? undefined,
      get name() { return displayName(v); },
      get pose() { return v.pose; },
      begin() {
        noteStart(v);
        held = v; v.helm = true; v.speed = 0; away.add(v); census.taken++; navAt = null;
        if (!v.hands) carryHands(v);
      },
      move(p, { speed = 0 } = {}) { v.pose.e = p.e; v.pose.n = p.n; v.pose.bearing = p.bearing; v.speed = speed; },
      end() { if (held === v) held = null; v.helm = false; v.speed = 0; v.pose.y = 0; },
    };
    return v.craft;
  }

  /* ------------------------------------------------------------ riding with her master (T-4413) */
  /**
   * Kevin, 2026-12-18: "Or just ride if there is a captain also". A hull her people work can be
   * ridden while her master takes her out (boat-captain.js): one on a round goes on round it, one
   * at her quay or at anchor makes a short trip out and back (L-captain-ride-4413). A canal boat
   * has no way of her own in the river, so she is only taken at the helm.
   */
  function captainRefuse(v) {
    if (v.kind === 'canal_boat') return 'A canal boat has no power of her own: take her tiller yourself';
    const h = hour();
    if (Number.isFinite(h) && (h < sailing[0] || h > sailing[1])) return 'Her people do not take her out at night';
    return null;
  }
  function captainPlan(v) {
    const pts = v.rec.route ? routePoints(v.rec.route) : null;
    if (pts) return loopPlan(pts, v.pose.e, v.pose.n, { cruise: 0.6 });
    const p = v.pose;
    const lying = vessels.filter((o) => o !== v && o.present && !o.rec.route && Math.hypot(o.pose.e - p.e, o.pose.n - p.n) < 400)
      .map((o) => ({ id: o.id, e: o.pose.e, n: o.pose.n, bearing: o.pose.bearing, length: o.L, beam: o.B }));
    return outAndBackPlan(craftOf(v), { nav: { ...nav, obstacles: fixedIndex() ? obstaclesNearRaw(p.e, p.n, 320) : [] }, ground: bed, hulls: () => lying, reach: 220 });
  }

  /* ------------------------------------------------------------ the one Interact thing */
  let near = null;
  const thing = offerWhen({
    id: 'fleet:helm', kind: 'boat', states: ['here', 'aboard'], state: 'here',
    at: [0, 0], reach: 0,
    get name() { return near ? displayName(near) : 'a vessel'; },
    actions: {
      here: [{
        id: 'pilot', label: 'Take the helm',
        said: () => `At the helm of ${near ? displayName(near) : 'her'}`,
        refuse: () => {
          if (!near) return 'No vessel near';
          if (!near.present) return 'Not here at this season';
          if (season() === 'winter') return 'Laid up for the winter: the river is frozen';
          if (near.char > 0.05) return 'She is burning';
          const p = pilot();
          if (!p) return 'Nobody can take a vessel here';
          if (p.active) return 'Already at the helm';
          return null;
        },
        // T-3553: the step lasts while the eye goes aboard to her helm (boat-pilot.js, board-way.js)
        steps: [{ label: 'Going aboard', run: (t) => { if (t === 0 && near) pilot()?.take(craftOf(near)); }, until: () => !pilot()?.stepping, timeout: 8 }],
      }, {
        // T-4413: or ride, her master at the helm
        id: 'ride', label: 'Ride aboard: her master takes her out',
        when: () => !!near && near.kind !== 'canal_boat',
        said: () => `Aboard ${near ? displayName(near) : 'her'}: her master takes her out`,
        refuse: () => {
          if (!near) return 'No vessel near';
          if (!near.present) return 'Not here at this season';
          if (season() === 'winter') return 'Laid up for the winter: the river is frozen';
          if (near.char > 0.05) return 'She is burning';
          const why = captainRefuse(near);
          if (why) return why;
          const p = pilot();
          if (!p?.ride) return 'Nobody can take a vessel here';
          if (p.active) return 'Already aboard';
          // Her master's way out and home (boat-captain.js); none clear of her quay now, no trip.
          near.plan = captainPlan(near);
          return near.plan ? null : 'Her master cannot get her clear of her quay just now';
        },
        steps: [{ label: 'Going aboard', run: (t) => {
          if (t !== 0 || !near) return;
          const plan = near.plan ?? captainPlan(near);
          near.plan = null;
          if (plan) pilot()?.ride(craftOf(near), plan);
        }, until: () => !pilot()?.stepping, timeout: 8 }],
      }],
      aboard: [{
        id: 'ashore', label: 'Go ashore', said: () => 'Ashore',
        refuse: () => (held ? null : 'Not aboard'),
        steps: [{ label: 'Going ashore', run: (t) => { if (t === 0) pilot()?.leave(); }, until: () => !pilot()?.stepping, timeout: 8 }],
      }, {
        // T-4413: riding, the visitor may ask her master for the helm
        id: 'helm', label: 'Take the helm', when: () => !!pilot()?.captained,
        said: () => `At the helm of ${held ? displayName(held) : 'her'}`,
        refuse: () => (held && pilot()?.captained ? null : 'Already at the helm'),
        steps: [{ label: 'Taking the helm', run: (t) => { if (t === 0) pilot()?.takeHelm(); }, until: () => !pilot()?.stepping, timeout: 6 }],
      }],
    },
  });
  let pilot = () => null;

  /* ------------------------------------------------------------ each frame */
  /**
   * The held hull's pose is the pilot's; a tow follows her tug; a hull left behind goes home once
   * the visitor is well away. Returns true for a vessel this has posed (fleet.js skips its route).
   */
  function steers(v, { windFrom, dt = 0 }) {
    if (v.helm) {
      // Canvas: set to the wind once she has way on, furled otherwise.
      if ((v.kind === 'schooner' || v.kind === 'schooner3') && Math.abs(v.speed ?? 0) > 0.6) {
        const rel = (((windFrom - v.pose.bearing) % 360) + 360) % 360;
        v.key = `${v.kind}:${rel > 180 ? 'set_s' : 'set_p'}`;
        easeHeel(v, (rel > 180 ? 1 : -1) * 3 * DEG, dt);
      } else { v.key = null; easeHeel(v, 0, dt); }
      return true;
    }
    const tug = v.rec.tow_of ? byId.get(v.rec.tow_of) : null;
    if (tug && (tug.helm || away.has(tug))) {
      // On the tug's line: her bow kept a line's length astern of the tug's bitts.
      const tb = tug.pose.bearing * DEG;
      const be = tug.pose.e - Math.sin(tb) * tug.L * 0.32, bn = tug.pose.n - Math.cos(tb) * tug.L * 0.32;
      const de = v.pose.e - be, dn = v.pose.n - bn, d = Math.hypot(de, dn) || 1;
      const reach = TOW_M + v.L / 2;
      if (d > reach || !away.has(v)) { v.pose.e = be + (de / d) * reach; v.pose.n = bn + (dn / d) * reach; }
      v.pose.bearing = ((Math.atan2(be - v.pose.e, bn - v.pose.n) / DEG) + 360) % 360;
      away.add(v); v.key = null; v.heel = 0;
      return true;
    }
    if (away.has(v)) { v.key = null; easeHeel(v, 0, dt); return true; }
    return false;
  }

  function goHome(v) {
    landHands(v);
    away.delete(v); v.helm = false; v.speed = 0;
    if (v.rec.route) {
      const p = routeAt(v.rec.route, v.s);
      v.pose.e = p.e; v.pose.n = p.n; v.pose.bearing = p.bearing;
    } else { v.pose.e = v.rec.e; v.pose.n = v.rec.n; v.pose.bearing = v.rec.bearing ?? 0; }
    census.home++;
  }

  function update(dt, camera, { pilotNow = null } = {}) {
    clock += dt > 0 ? dt : 0;
    const ce = camera.position.x, cn = -camera.position.z;
    // The pilot's craft (the one boat-pilot.js holds) may have been let go.
    for (const v of away) {
      if (v.helm && pilotNow?.id !== v.id && held !== v) v.helm = false;
      const homeAt = v.rec.route ? null : [v.rec.e, v.rec.n];
      const far = Math.hypot(v.pose.e - ce, v.pose.n - cn) > HOME_M && (!homeAt || Math.hypot(homeAt[0] - ce, homeAt[1] - cn) > HOME_M);
      const towed = v.rec.tow_of && away.has(byId.get(v.rec.tow_of));
      if (!v.helm && far && !towed) goHome(v);
    }
    settleStart();
    bridges.ask(held ? craftOf(held) : null, held?.speed ?? 0, dt);
    bridges.update(dt);
    // The Interact thing stands at the nearest hull the visitor could take.
    let best = null, bd = Infinity;
    for (const v of vessels) {
      if (!v.present || v.d > 260) continue;
      const reach = v.L / 2 + (v.rec.state === 'moored' ? STEP_M : HAIL_M);
      const d = v.d - reach;
      if (d < bd) { bd = d; best = v; }
    }
    near = held ?? best;
    if (near) {
      thing.at = [near.pose.e, near.pose.n];
      thing.reach = held ? near.L / 2 + 4 : near.L / 2 + (near.rec.state === 'moored' ? STEP_M : HAIL_M);
    } else { thing.at = [ce + 1e6, cn]; thing.reach = 0; }
    thing.state = held ? 'aboard' : 'here';
  }

  /** fleet.js, once every hull's matrix is made this frame: the carried hands onto their decks. */
  function placeAll(dt, camera) {
    for (const v of away) placeHands(v, dt, camera);
  }

  function dispose() {
    for (const v of away) landHands(v);
    bridges.dispose();
  }

  return {
    group, bridges, census, thing, craftOf, hulls, bed, update, steers, placeAll, dispose, captainPlan,
    get nav() { return navNow(); },
    get held() { return held; },
    setPilot(fn) { pilot = fn; },
    /** Whether vessel `v` is off her berth or round (held, left, or on a held tug's line). */
    isAway: (v) => away.has(v),
  };
}

export { insidePoly };
