// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4407: the 1893 fair's two lake craft get under way, and a visitor can ride or steer them
 * (Kevin, 2026-12-18: "And the steamship?"; "everything you could board or drive you should be
 * able to do both"; "Or just ride if there is a captain also"; "Include the Viking ship on July 8
 * as a liberty").
 *
 *  - THE CHRISTOPHER COLUMBUS. The whaleback carried fairgoers between the city and the Landing
 *    Pier, where Official Views plate 82 shows her alongside (fair-boats-1893.js). The city is far
 *    beyond the scene, so her trip here is a loop on the open lake: out along the pier, north
 *    outside the Viking's water, round, and back alongside, where she lies while people come and go
 *    from the pier deck.
 *    T-4407: she is boarded by one of her four gangways, which run out to the shelters' gates while
 *    she lies there and are drawn in before she leaves. The visitor walks up it to her side, passes
 *    the stair inside one of her turrets in a fade, and comes out standing on the upper promenade
 *    abaft the skylight. From there they have the run of her two promenades (ride-floors.js
 *    `columbus`), the stern stairs between them, and the way forward to the pilot house, where the
 *    captain stands at the wheel on the port bridge wing. Handed the wheel, he stands aside; handed
 *    it back, the visitor is left on their feet beside it. Passengers stand along her rails.
 *  - THE VIKING. Plate 70 shows her at anchor off the paved shore (viking-1893.js). Here she lies
 *    beside a plank landing stage and, with her crew at the oars, makes a short trip out and back.
 *
 * Both are the launches' service (launch-circuit-1893.js) with their own pace, words and helm:
 * board from the pier or the stage and ride with the captain or the crew, take her helm from the
 * pier, the stage or your seat, and hand her back. They keep to the open lake (the inlets under the
 * bridges are barred), off the pier and inside the edge of the map. Reconstructed throughout
 * (docs/LIBERTIES.md L-1893-lake-craft): both trips, the pace, the Viking's landing stage and where
 * she lies, the whaleback's berth 2 m off the plate's, and the helms. The whaleback's line is drawn
 * in straights and eased turns, the Viking's as control points rounded off; the gate test
 * (tools/test_lake_craft_1893.mjs) checks every hull along them.
 */
import * as THREE from 'three';
import { launchCircuit1893 } from './launch-circuit-1893.js';
import { LAUNCH_CIRCUIT_1893 } from './launch-circuit-1893-route.js';
import { plankStage } from './gondolas-1893.js';
import { VIKING } from './viking-1893.js';
import { COLUMBUS_GANGWAY, COLUMBUS_WHEEL } from './fair-boats-1893.js';
import { COLUMBUS_DECKS } from './ride-floors.js';
import { navalObstacles1893 } from './naval-1893.js';

const DEG = Math.PI / 180;

/** How the whaleback answers her helm: a big hull, slow to turn (draft kept inside the scene's 3 m lake floor). */
export const COLUMBUS_KIND = Object.freeze({ draft_m: 2.4, masted: false, max_speed_m_s: 6, turn_deg_s: 3.5, accel: 0.15 });
/** About ten miles an hour on her loop, a minute and a half at the pier. */
export const COLUMBUS = Object.freeze({ speed_m_s: 4.5, accel: 0.15, dwell_s: 90, gap_m: 150, rejoin_m_s: 3 });
/** Her gangways run in or out in this long, and she lies this long at least once a visitor has come up one (s). */
const GANGWAY_S = 4, LEAVE_S = 9, CLEAR_S = 1.2;
/** The gangway a visitor takes, and where they come out on deck (her frame: x ahead, z to starboard). */
const BOARD_AT = -13.18, DECK_AT = -22.6;
/** Her helm, out on the bridge wing beside the wheelhouse forward on the upper deck, so the view clears its solid sides (her frame: x ahead, y up from the water, z across). */
export const COLUMBUS_HELM = Object.freeze({ x: 31, y: 9.5, z: 4 });
/** How the Viking answers her steering oar. */
export const VIKING_KIND = Object.freeze({ draft_m: 0.9, masted: false, max_speed_m_s: 3, turn_deg_s: 9, accel: 0.2 });
/** Rowed out and back at about four miles an hour; a minute at her stage. */
export const VIKING_PACE = Object.freeze({ speed_m_s: 1.8, accel: 0.2, dwell_s: 60, gap_m: 40, rejoin_m_s: 1.4 });
/** The steering oar, on her quarter at the stern. */
export const VIKING_HELM = Object.freeze({ x: -10.2, y: 2.3, z: 0 });

/** The Viking's berth, beside her landing stage off the paved shore (viking-1893.js draws her here). */
export const VIKING_BERTH = Object.freeze({ e: VIKING.e, n: VIKING.n, bearing: VIKING.bearing });
/** Where a visitor stands on the paved shore to walk out on her stage. */
const VIKING_SHORE = Object.freeze({ e: 4957.6, n: VIKING.n });

/**
 * The whaleback's berth: alongside the pier's north side, bow to the shore, as drawn
 * (fair-boats-1893.js), stood 2 m further off so that her stern clears the deck as she sheers away.
 */
export const COLUMBUS_BERTH = Object.freeze({ e: 5545.41, n: -11749.56, bearing: 246.6 });

/** Pen strokes from a pose: ['s', metres] straight on, ['a', degrees (+ to starboard), radius] round. */
export function strokes(e, n, bearing, list, step = 2) {
  const pts = [[e, n]];
  for (const [k, a, R] of list) {
    const len = k === 's' ? a : Math.abs(a) * DEG * R, m = Math.max(1, Math.ceil(len / step));
    for (let i = 0; i < m; i++) {
      const b0 = bearing;
      if (k !== 's') bearing += a / m;
      const bm = (b0 + bearing) / 2 * DEG;
      e += Math.sin(bm) * len / m; n += Math.cos(bm) * len / m;
      pts.push([e, n]);
    }
  }
  return { pts, e, n, bearing };
}
/** A turn of `total` degrees eased in over `ramp` metres (the curvature grows evenly to 1/R), then held at R. */
export function easedTurn(total, R, ramp, steps = 20) {
  const out = [], sign = Math.sign(total);
  let turned = 0;
  for (let i = 0; i < steps; i++) {
    const k = (i + 0.5) / steps / R, d = k * (ramp / steps) / DEG;
    out.push(['a', sign * d, 1 / k]);
    turned += d;
  }
  out.push(['a', sign * (Math.abs(total) - turned), R]);
  return out;
}
/**
 * The whaleback's trip: from her berth bow on to the shore, she sheers off to starboard with the
 * turn eased in (so her stern clears the pier), north up the lake, round to the east and south
 * again, and eases in alongside from the pier head. A 110 m hull swings wide: the eased turns keep
 * her middle on the line and every part of her in the open lake (tools/test_lake_craft_1893.mjs).
 */
export function columbusRoute({ top = -11050 } = {}) {
  const B = COLUMBUS_BERTH;
  const out = strokes(B.e, B.n, B.bearing, easedTurn(113.4, 130, 140));
  const back = strokes(B.e, B.n, (B.bearing + 180) % 360, [['s', 20], ...easedTurn(-66.6, 140, 140)]);  // her approach, drawn backwards
  const A = back.pts.at(-1), R = (A[0] - out.e) / 2;
  const round = strokes(out.e, out.n, out.bearing, [['s', top - out.n], ['a', 180, R], ['s', top - A[1]]]);
  return [...out.pts, ...round.pts.slice(1), ...back.pts.slice(0, -1).reverse(), [B.e, B.n]]
    .map(([e, n]) => [Math.round(e * 100) / 100, Math.round(n * 100) / 100]);
}
/** The Viking's control points, her berth first; rounded off by `roundLoop`. */
// T-4439: the Battleship Illinois and the Naval Pier lie north and east of her berth (naval-1893.js),
// so her loop turns east under the battleship's stern and keeps south of the pier's hook.
export const VIKING_LOOP = Object.freeze([
  [VIKING.e, VIKING.n], [VIKING.e, VIKING.n + 24], [VIKING.e + 18, VIKING.n + 30], [5040, VIKING.n - 2],
  [5100, VIKING.n - 42], [5160, VIKING.n - 64], [5195, VIKING.n - 110], [5195, VIKING.n - 170],
  [5150, VIKING.n - 215], [5050, VIKING.n - 220], [4995, VIKING.n - 185], [VIKING.e, VIKING.n - 110], [VIKING.e, VIKING.n - 40],
]);

/** A closed control polygon, corners cut three times (Chaikin), turned so it starts at her berth. */
export function roundLoop(control, passes = 3) {
  let pts = control.map((p) => [...p]);
  for (let k = 0; k < passes; k++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
    }
    pts = out;
  }
  // start on the straight through her berth: the berth itself, then on round
  const [be, bn] = control[0];
  let k = 0, best = Infinity;
  pts.forEach(([e, n], i) => { const d = Math.hypot(e - be, n - bn); if (d < best) { best = d; k = i; } });
  const ring = [...pts.slice(k + 1), ...pts.slice(0, k)];
  return [[be, bn], ...ring, [be, bn]].map(([e, n]) => [Math.round(e * 100) / 100, Math.round(n * 100) / 100]);
}

export const columbusProfile = Object.freeze({
  kind: 'whaleback', navKind: 'whaleback', spec: COLUMBUS_KIND, helm: COLUMBUS_HELM, pace: COLUMBUS,
  word: 'whaleback steamer', name: 'Christopher Columbus', craftName: 'the Christopher Columbus', carPrefix: 'steamer:',
  thingId: 'fair-steamer:christopher_columbus', floorY: 7.89, height: 2.2, airDraft: 20, routeName: 'Christopher Columbus trips',
  firstDwell: { christopher_columbus: 45 },
  // T-4407: on foot aboard, over two decks; her record's own place is where her stair comes out
  plan: 'columbus', seated: false, roams: true, seatX: DECK_AT, leaveS: LEAVE_S, rejoinTurn: 4,
  // handing her back the visitor walks out of the captain's way, to where they can watch him steer
  handTo: Object.freeze({ r: 3, f: 28.6 }),
  takeLabel: 'Steer the Columbus', takeSaid: 'At the wheel of the Christopher Columbus, on her port bridge wing',
  takeOverSaid: 'At the wheel on her bridge wing: the captain stands aside', handLabel: 'Hand her back to the captain',
  handSaid: 'The captain takes her back to her course', none: 'No steamer here',
  noWayBack: 'Her captain sees no clear way back to her course from here: bring her nearer it',
  leftSaid: 'Her captain will bring her round once you are ashore',
});
export const vikingProfile = Object.freeze({
  kind: 'viking', navKind: 'viking', spec: VIKING_KIND, helm: VIKING_HELM, pace: VIKING_PACE,
  word: 'Viking', name: 'The Viking', craftName: 'the Viking', carPrefix: 'viking:',
  thingId: 'fair-viking:viking_ship', seatX: -4.5, floorY: 0.55, height: 1.9, airDraft: 13, routeName: 'The Viking’s trips',
  firstDwell: { viking_ship: 30 },
  takeLabel: 'Steer the Viking', takeSaid: 'At the Viking’s steering oar', takeOverSaid: 'At the steering oar: the helmsman stands aside',
  handLabel: 'Hand her back to the crew', handSaid: 'The crew take her back to her course', none: 'No Viking here',
  noWayBack: 'Her crew see no clear way back to her course from here: bring her nearer it',
  leftSaid: 'Her crew will bring her round once you are ashore',
});

/** The drawn mesh, put inside a group the service moves, without moving it now. */
function carried(mesh, bow) {
  mesh.updateMatrixWorld(true);
  const p = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
  const f = bow.clone().transformDirection(mesh.matrixWorld);
  const bearing = ((Math.atan2(f.x, -f.z) / DEG) + 360) % 360;
  const group = new THREE.Group();
  group.name = mesh.name + ':under-way';
  group.position.set(p.x, 0, p.z);
  group.rotation.y = -bearing * DEG;
  group.updateMatrixWorld(true);
  const parent = mesh.parent;
  group.attach(mesh);
  parent?.add(group);
  return { group, e: p.x, n: -p.z, bearing };
}

/** Where her passengers stand (her frame: f ahead, r to starboard, h over the water, `face` off her bow), clear of
 *  the lanes a visitor walks: at the rails of both promenades, as plate 82 shows her decks lined. */
export const COLUMBUS_PASSENGERS = Object.freeze((() => {
  const out = [], { lower, upper } = COLUMBUS_DECKS;
  const jig = (k, a) => ((Math.imul(k + 3, 2654435761) >>> 0) % 1000 / 1000 - 0.5) * a;
  let k = 0;
  const stand = (f, r, h, face) => { out.push(Object.freeze({ f: f + jig(k, 0.5), r, h, face: face + jig(k + 40, 40), i: Math.floor((jig(k + 90, 1) + 0.5) * 4096) })); k++; };
  for (const side of [-1, 1]) {
    for (const f of [-11.6, -9.7, -8.9, -5.2, -4.2, -1.1, 1.4, 11.9, 13]) stand(f, side * 5.42, upper, side * 90);
    for (const f of [-33.2, -34.3]) stand(f, side * 5.3, upper, side * 100);
    for (const f of [41.4, 43.1, 45.8]) stand(f, side * 5.1, lower, side * 70);
    for (const f of [-42.6, -44.4]) stand(f, side * 5.1, lower, side * 110);
  }
  return out;
})());
const FEWER = Object.freeze(COLUMBUS_PASSENGERS.filter((q, j) => j % 2 === 0)), SEEN_M = 320;

/**
 * What of her moves: the gangways and the shelters' gates run out while she lies alongside, the wheel
 * turns with her helm, the captain stands aside for a visitor, her passengers ride with her.
 */
function steamerFittings(at, pieces, lake) {
  const part = (name) => pieces.find((p) => p.mesh.userData.part === name)?.mesh ?? null;
  const boards = part('gangways'), wheel = part('wheel'), gates = part('steamer-gates');
  const { x: along, z: [z0, z1], y: [y0, y1] } = COLUMBUS_GANGWAY, W = COLUMBUS_WHEEL;
  let home = null, frame = null, gateHome = null;
  if (boards) { boards.updateMatrixWorld(true); at.group.attach(boards); home = boards.position.clone(); }
  if (wheel) {
    // her own frame: x ahead, y up from the water, z to starboard
    frame = new THREE.Group();
    frame.rotation.y = Math.PI / 2; frame.position.y = lake;
    at.group.add(frame); frame.add(wheel);
    wheel.position.set(W.x, W.y, W.z); wheel.rotation.set(0, 0, 0);
  }
  if (gates) gateHome = gates.position.clone();
  let out = 1, aside = 0, last = null, clear = 0;
  // in along their own slope: toward her middle line and up
  const inward = new THREE.Vector3(z1 - z0 + 0.1, 0, 0), slope = (y0 - y1) / (z1 - z0);
  const smooth = (t) => t * t * (3 - 2 * t);
  const world = (pose, f, r) => { const a = pose.bearing * DEG, s = Math.sin(a), c = Math.cos(a); return { e: pose.e + f * s + r * c, n: pose.n + f * c - r * s }; };
  const api = {
    get out() { return out; },
    placed(b, clock) {
      const dt = last === null ? 0 : Math.max(0, clock - last);
      last = clock;
      const lying = b.mode === 'circuit' && !!b.stop && b.v === 0;
      const want = lying && (b.held || b.dwell > GANGWAY_S + 1) ? 1 : 0;
      out = Math.max(0, Math.min(1, out + Math.sign(want - out) * Math.min(Math.abs(want - out), dt / GANGWAY_S)));
      if (boards) {
        const k = 1 - smooth(out);
        // the group's x is to starboard; the gangways stand out to port
        boards.position.copy(home).addScaledVector(inward, k);
        boards.position.y = home.y + slope * inward.x * k;
      }
      if (gates) { const k = smooth(out) * 2.75, a = gates.rotation.y; gates.position.set(gateHome.x + Math.cos(a) * k, gateHome.y, gateHome.z - Math.sin(a) * k); }
      const off = b.mode === 'held' ? 1 : 0;
      // back to the wheel only once the visitor has had the time to step away from it
      clear = off ? CLEAR_S : Math.max(0, clear - dt);
      const to = clear > 0 && aside > 0 ? 1 : off;
      aside += Math.sign(to - aside) * Math.min(Math.abs(to - aside), dt / 1.2);
      return out > 0.98;
    },
    /** The visitor's gangway, wharf to her doorway: the feet's places in the world. */
    way(pose) {
      return [[z1, y1], [z0, y0], [1.7, y0]].map(([z, y]) => ({ ...world(pose, BOARD_AT, -z), y: lake + y + 0.03 }));
    },
    captains(b) {
      const k = smooth(aside), x = W.x - 0.42 - 1.25 * k, z = W.z + 0.75 * k, station = { x, y: COLUMBUS_DECKS.upper, z, heading: 0, scale: 1 };
      const p = world(b.pose, x, z);
      return [{ key: 'crew1893:christopher_columbus', kind: 'launch', e: p.e, n: p.n, y: lake + station.y, heading: b.pose.bearing, scale: 1,
        hidden: false, dress: { asset_id: 'glessner_john_j_1904' }, station: k > 0.02 ? null : station, bearing: b.pose.bearing,
        gear: { spec: { wheel: W } }, hold: true, wheel, oar: null }];
    },
    passengers(b, eye, reach = Infinity) {
      // Seen as far off on a phone as on a computer, so nobody comes into sight on an open deck;
      // a phone (its figures' reach is the shortest) draws every other one of them.
      if (eye && Math.hypot(b.pose.e - eye.e, b.pose.n - eye.n) > Math.max(reach, SEEN_M) + 60) return [];
      return (reach < 200 ? FEWER : COLUMBUS_PASSENGERS).map((q, j) => {
        const p = world(b.pose, q.f, q.r), item = pool[j] ?? (pool[j] = { m: new THREE.Matrix4(), i: q.i, kind: 'standing' });
        const h = (b.pose.bearing + q.face) * DEG;
        // +z the way they face: compass h is (sin h, -cos h) in x and z
        item.m.makeRotationY(Math.PI - h).setPosition(p.e, lake + q.h, -p.n);
        return item;
      });
    },
  };
  const pool = [];
  return api;
}

/** A piece the service can move: her group, and no ripples or wake of her own. */
function pieceOf(site, kind, length, beam, at, group) {
  const none = { mesh: new THREE.Object3D() };
  return { site: { ...site, kind, e: at.e, n: at.n, heading: at.bearing, length_m: length, width_m: beam }, mesh: group,
    glints: none, wake: { mesh: new THREE.Object3D() }, geometry: {} };
}

/**
 * @param {object} o  pieces: the Landing Pier's ({ mesh, site }; createLandingPier), decks: its
 *   decks, lake: the lake's water (m), ground (e, n) => the bed (m), material: a plain one for
 *   the Viking's stage, bounds: { e: [min, max], n: [min, max] } the map's water
 */
export function lakeCraft1893({ pieces, decks = [], lake, ground, material, bounds }) {
  const piece = (id) => pieces.find((p) => p.site.id === id);
  const pier = decks.filter((d) => /^great_landing_pier:\d+$/.test(d.id ?? '')).map((d) => ({ id: 'pier:' + d.id, kind: 'pier', pts: d.pts }));
  const inlets = (LAUNCH_CIRCUIT_1893.gates ?? []).map((g) => ({ id: 'inlet:' + g.id, kind: 'inlet', pts: g.pts }));
  // T-4439: the Battleship Illinois and her pier, for a visitor at the helm too.
  const obstacles = [...pier, ...inlets, ...navalObstacles1893()];
  const services = [], stages = [], decksOut = [];
  let all = [];
  const hulls = (except) => () => all.filter((s) => s !== except).flatMap((s) => s.boats.map((b) => (
    { id: b.car.id, e: b.pose.e, n: b.pose.n, bearing: b.pose.bearing, length: b.L, beam: b.B })));

  const columbus = piece('christopher_columbus');
  if (columbus) {
    const at = carried(columbus.mesh, new THREE.Vector3(-1, 0, 0));
    const route = columbusRoute();
    // on the pier in the shelter at the foot of her gangway, inside its gate
    const B = COLUMBUS_BERTH, f = [Math.sin(B.bearing * DEG), Math.cos(B.bearing * DEG)], port = [-f[1], f[0]];
    const out = COLUMBUS_GANGWAY.z[1] + 0.95;
    const deckY = decks.find((d) => /^great_landing_pier:\d+$/.test(d.id ?? ''))?.y ?? 1.77;
    const stop = { id: 'columbus_gangway', name: 'Christopher Columbus, Landing Pier', e: B.e + f[0] * BOARD_AT + port[0] * out, n: B.n + f[1] * BOARD_AT + port[1] * out, y: deckY, s: 0,
      yaw_deg: (B.bearing + 90) % 360 };
    const fittings = steamerFittings(at, pieces, lake);
    let service = null;
    service = launchCircuit1893({
      pieces: [pieceOf(columbus.site, 'whaleback', 110.3, 12.8, at, at.group)], level: lake, ground, circuit: { route },
      profile: columbusProfile, stops: [stop], obstacles, bounds, craft: () => hulls(service)(),
      placed: fittings.placed, aboard: (b) => ({ gangway: fittings.out > 0.98 ? fittings.way(b.pose) : null }),
    });
    service.group = at.group;
    service.captains = () => fittings.captains(service.boats[0]);
    service.line.riders = (eye, reach) => fittings.passengers(service.boats[0], eye, reach);
    service.fittings = fittings;
    services.push(service);
  }
  const viking = piece('viking_ship');
  if (viking) {
    const at = carried(viking.mesh, new THREE.Vector3(1, 0, 0));
    const route = roundLoop(VIKING_LOOP);
    const shore = { ...VIKING_SHORE, y: ground(VIKING_SHORE.e, VIKING_SHORE.n) };
    const st = plankStage({ id: 'viking_ship', route, stop: shore }, lake, material, { halfBeam: VIKING.beam / 2, idPrefix: 'viking_stage:' });
    st.mesh.name = 'context:fair:viking-stage';
    stages.push(st);
    decksOut.push(st.deck);
    let service = null;
    service = launchCircuit1893({
      pieces: [pieceOf(viking.site, 'viking', VIKING.length, VIKING.beam, at, at.group)], level: lake, ground, circuit: { route },
      profile: vikingProfile, stops: [{ id: 'viking_stage', name: 'The Viking’s landing stage', ...st.stop, s: 0 }],
      obstacles, bounds, craft: () => hulls(service)(),
    });
    service.group = at.group;
    services.push(service);
  }
  all = services;
  return { services, stages, decks: decksOut };
}
