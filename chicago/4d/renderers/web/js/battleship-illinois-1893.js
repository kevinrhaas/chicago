// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * battleship-illinois-1893.js — T-4441: the Navy Department's brick battleship Illinois, her pier, her
 * two searchlights and her signal lanterns.
 *
 * Kevin, 2026-12-19 ("Keep going", on what NIGHT.md left out: "the battleship Illinois's two
 * searchlights"). She was not drawn at all, so her lights had no owner; she is drawn here first.
 *
 * Barrett, Electricity at the Columbian Exposition (1894), pp. 453-456: "a full sized model, above the
 * water line, of the Oregon type of battle-ships": 348 ft on the load-water-line, 69¼ ft extreme
 * breadth; four 13-inch rifles "mounted in pairs in turrets forward and aft on the main deck", eight
 * 8-inch "in pairs in turrets on each side of the superstructure deck, forward and aft", and four
 * 6-inch. "Built in Lake Michigan, opposite Fifty-ninth street, Jackson Park, on a substantial
 * foundation of piling and heavy timbers"; the hull's sides brick to the main deck, the superstructure,
 * barbettes, turrets and guns of cement on lathing. Two 38,000-c.p. search-lights, "one on the
 * pilot-house, port side, and the other on top of the hammock berthing, superstructure aft, starboard
 * side", which could sweep "the horizon in both directions" and "were operated on every open
 * evening". Five double Ardois lanterns, red and white, hung "by a double jack-stay on the port side
 * of the military mast, extending downward from the upper fighting top at intervals of ten feet";
 * current came "from the Intramural railway circuits at the end of the pier". Chicagology's 1894
 * pages (fair043): seventy-six feet from the water line to the top of the military mast. The
 * Galvin collection's Dream City (00034086) puts her "at the northern pier"; she was built
 * alongside it, as if moored.
 *
 * Reconstructed (docs/LIBERTIES.md L-1893-battleship-illinois-4441): where she lies (bow out to the
 * lake, across the North Inlet's mouth, her centre on 59th Street's line), the pier on her north side
 * and its landing, her lines, the superstructure, funnels, mast, boats and fittings drawn after the
 * Oregon class, white and buff paint, the searchlights' arcs and the lanterns burning steady.
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

const FT = 0.3048;
/** Where she lies: her centre on the water (e, n), bow bearing; her measures (m). */
export const ILLINOIS = Object.freeze({ e: 5043, n: -10980, bearing: 90, length: 348 * FT, beam: 69.25 * FT,
  deck: 3.6, superDeck: 6.8, mastTop: 76 * FT });
/** The pier she lies alongside, on her port (north) side, and its landing up to the bank by Victoria House. */
export const ILLINOIS_PIER = Object.freeze({ n0: -10962, n1: -10968, e0: 4990, e1: 5094,
  landing: Object.freeze({ e0: 4999, e1: 5006, n0: -10953.5 }) });

const signs = [-1, 1];
const white = '#e9e6dd', shade = '#d7d3c8', buff = '#c8a466', boot = '#2d2b2a', gun = '#45474a', deckWood = '#b9a27a';
const black = '#232222', plank = '#7f6447', pile = '#5a4632', glass = '#9fb3bd', canvas = '#d9d1bb';

/** Her waterline half-breadth at t (−1 stern … +1 bow): full amidships, a fine bow and a round stern. */
export function halfBreadth(t) {
  const B = ILLINOIS.beam / 2;
  if (t >= 0) return B * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 0.55);
  return B * Math.pow(Math.max(0, 1 - Math.pow(-t, 3.2)), 0.42);
}

/** Her outline on the water, world [e, n] (for the boats' keep-off and the tests). */
export function illinoisOutline(steps = 24) {
  const L = ILLINOIS.length / 2, b = ILLINOIS.bearing * Math.PI / 180;
  const f = [Math.sin(b), Math.cos(b)], s = [Math.cos(b), -Math.sin(b)];   // ahead; to starboard
  const at = (x, z) => [ILLINOIS.e + f[0] * x + s[0] * z, ILLINOIS.n + f[1] * x + s[1] * z];
  const side = Array.from({ length: steps + 1 }, (_, i) => -1 + 2 * i / steps);
  return [...side.map((t) => at(t * L, halfBreadth(t))), ...side.reverse().map((t) => at(t * L, -halfBreadth(t)))];
}

/** Her own frame: x ahead (bow +), y up from the water line, z to starboard. */
export function illinoisGeometry(light = false) {
  const s = sculpture();
  const L = ILLINOIS.length / 2, D = ILLINOIS.deck, S = ILLINOIS.superDeck;
  const n = light ? 18 : 36;
  const sections = Array.from({ length: n + 1 }, (_, i) => -1 + 2 * i / n);
  const sheer = (t) => D + 0.35 * Math.pow(Math.max(0, t), 3);           // a little rise at the bow
  // Hull: the boot topping at the water, then the white side up to the deck edge; a slight tumblehome.
  for (let i = 1; i <= n; i++) {
    const t0 = sections[i - 1], t1 = sections[i], x0 = t0 * L * 0.995, x1 = t1 * L * 0.995;
    const w0 = halfBreadth(t0), w1 = halfBreadth(t1);
    // bands up the side: [bottom y, top y (or the deck edge), breadth factor at bottom, at top, colour]
    const bands = [[-0.8, () => 0.35, 1, 1, boot], [0.35, (t) => sheer(t) - 0.25, 1, 0.985, white], [null, (t) => sheer(t), 0.985, 0.975, white]];
    for (const z of signs) for (const [lo, hi, k0, k1, c] of bands) {
      const ya = lo ?? sheer(t0) - 0.25, yb = lo ?? sheer(t1) - 0.25;
      const p = [[x0, ya, z * w0 * k0], [x1, yb, z * w1 * k0], [x1, hi(t1), z * w1 * k1], [x0, hi(t0), z * w0 * k1]];
      if (z > 0) s.quad(p[0], p[1], p[2], p[3], c); else s.quad(p[3], p[2], p[1], p[0], c);
    }
    // the main deck, planked, inside the bulwark line
    const d0 = sheer(t0), d1 = sheer(t1);
    s.quad([x0, d0, -w0 * 0.975], [x0, d0, w0 * 0.975], [x1, d1, w1 * 0.975], [x1, d1, -w1 * 0.975], deckWood);
  }
  // the stem and the round of the stern closed
  s.quad([L * 0.995, -0.8, -0.05], [L * 0.995, -0.8, 0.05], [L * 0.995, sheer(1), 0.05], [L * 0.995, sheer(1), -0.05], white);
  // A rail of stanchions round the deck edge (full detail).
  if (!light) for (let i = 0; i <= n; i += 2) {
    const t = sections[i], x = t * L * 0.99, w = halfBreadth(t) * 0.97;
    for (const z of signs) s.rod([x, sheer(t), z * w], [x, sheer(t) + 0.95, z * w], 0.035, 0.035, shade, 4, false);
  }
  // The superstructure: one deck high amidships, its corners cut for the 8-inch turrets.
  const sx0 = -0.27 * L, sx1 = 0.23 * L, sw = ILLINOIS.beam / 2 - 2.2, cut = 3.2;
  const ring = [[sx1 - cut, -sw], [sx1, -sw + cut], [sx1, sw - cut], [sx1 - cut, sw], [sx0 + cut, sw], [sx0, sw - cut], [sx0, -sw + cut], [sx0 + cut, -sw]];
  for (let i = 0; i < ring.length; i++) {
    const [xa, za] = ring[i], [xb, zb] = ring[(i + 1) % ring.length];
    s.quad([xa, D, za], [xb, D, zb], [xb, S, zb], [xa, S, za], white);
  }
  for (let i = 1; i < ring.length - 1; i++) s.tri([ring[0][0], S, ring[0][1]], [ring[i + 1][0], S, ring[i + 1][1]], [ring[i][0], S, ring[i][1]], deckWood);
  // Ports along the superstructure's sides (dark squares).
  if (!light) for (const z of signs) for (let x = sx0 + 5; x < sx1 - 4; x += 3.2) {
    const zz = z * (sw + 0.03);
    s.quad([x, S - 1.6, zz], [x + 0.6, S - 1.6, zz], [x + 0.6, S - 1.0, zz], [x, S - 1.0, zz], black, black);
  }
  // The 13-inch turrets forward and aft on the main deck, two guns each.
  const bigTurret = (x, dir) => {
    s.lathe([x, D, 0], [[0, 0], [0, 5.2], [1.4, 5.2], [1.4, 0]], white, light ? 14 : 24);            // barbette
    s.lathe([x, D + 1.4, 0], [[0, 0], [0, 5.6], [2.7, 5.6], [2.9, 5.2], [2.9, 0]], white, light ? 14 : 24); // turret
    for (const z of [-1.5, 1.5]) s.rod([x + dir * 4.8, D + 2.9, z], [x + dir * 16.4, D + 3.1, z], 0.55, 0.36, gun, light ? 6 : 10);
  };
  bigTurret(0.6 * L, 1);
  bigTurret(-0.6 * L, -1);
  // The 8-inch turrets at the superstructure's four corners, two guns each, trained outboard.
  for (const x of [sx1 - 1.6, sx0 + 1.6]) for (const z of signs) {
    const zc = z * (sw - 1.4), dir = x > 0 ? 1 : -1;
    s.lathe([x, S, zc], [[0, 0], [0, 3.1], [2.2, 3.1], [2.3, 2.8], [2.3, 0]], white, light ? 10 : 18);
    const a = [Math.cos(dir > 0 ? 0.6 : Math.PI - 0.6), Math.sin(0.6) * z];
    for (const o of [-0.9, 0.9]) {
      const p = [x + a[0] * 2.6 - a[1] * o * 0.6, S + 1.3, zc + a[1] * 2.6 + a[0] * o * 0.6 * z];
      s.rod(p, [p[0] + a[0] * 8.5, p[1] + 0.1, p[2] + a[1] * 8.5], 0.32, 0.22, gun, light ? 5 : 8);
    }
  }
  // The four 6-inch, in the superstructure's sides amidships.
  for (const x of [-0.08 * L, 0.06 * L]) for (const z of signs) s.rod([x, D + 1.6, z * sw], [x, D + 1.6, z * (sw + 5.4)], 0.24, 0.17, gun, 6);
  // The pilot-house and bridge at the superstructure's forward end; the flying bridge over it.
  const px = sx1 - 6.5;
  s.box([px, S + 1.3, 0], [3.4, 2.6, 4.2], white);
  if (!light) for (const z of [-1.2, 0, 1.2]) s.quad([px + 1.71, S + 1.6, z - 0.45], [px + 1.71, S + 1.6, z + 0.45], [px + 1.71, S + 2.3, z + 0.45], [px + 1.71, S + 2.3, z - 0.45], glass, glass);
  s.box([px, S + 2.75, 0], [4.6, 0.25, ILLINOIS.beam - 7], deckWood);
  // The searchlights' stands: one on the pilot-house, port side; one on the hammock berthing aft, starboard.
  const lamp = (x, y, z) => {
    s.rod([x, y, z], [x, y + 0.9, z], 0.25, 0.2, gun, 6);
    s.rod([x - 0.6, y + 1.35, z], [x + 0.6, y + 1.35, z], 0.62, 0.62, black, light ? 8 : 12);
    s.lathe([x + 0.61, y + 1.35, z], [[0, 0], [0.02, 0.56]], glass, 10, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2));
  };
  lamp(px, S + 2.9, -1.4);
  const hx = sx0 + 4.5;
  s.box([hx, S + 0.6, 0], [6, 1.2, 2 * sw - 1], canvas);                                // hammock berthing
  lamp(hx, S + 1.2, sw - 2.5);
  // The military mast: a tube with two fighting tops, a pole above; 76 ft over the water at its top.
  const mx = px - 5.5, top = ILLINOIS.mastTop;
  s.rod([mx, S, 0], [mx, top - 3.5, 0], 0.85, 0.75, buff, light ? 8 : 12, false);
  s.rod([mx, top - 3.5, 0], [mx, top, 0], 0.18, 0.12, buff, 6, false);
  for (const y of [top - 11.2, top - 5.2]) s.lathe([mx, y, 0], [[0, 0], [0, 1.9], [1.2, 2.1], [1.2, 0]], buff, light ? 10 : 16);
  if (!light) for (const z of signs) s.rod([mx, top - 5.2, 0], [mx - 9, S + 0.2, z * (sw - 0.5)], 0.03, 0.03, black, 4, false);
  // The Ardois jack-stay on the mast's port side, from the upper top down in ten-foot steps.
  for (let k = 0; k < 5; k++) {
    const y = top - 5.2 - k * 10 * FT;
    s.box([mx, y, -2.4], [0.34, 0.9, 0.34], black);
  }
  // Two funnels in tandem abaft the mast, buff with black tops.
  for (const fx of [mx - 7.5, mx - 14]) {
    s.lathe([fx, S, 0], [[0, 0], [0, 1.9, 1.5], [11.6, 1.9, 1.5], [11.6, 0]], buff, light ? 10 : 16);
    s.lathe([fx, S + 11.6, 0], [[0, 1.92, 1.52], [1.6, 1.92, 1.52], [1.6, 0]], black, light ? 10 : 16);
  }
  // Boats stowed on the superstructure deck, two a side, and the boat cranes.
  for (const z of signs) for (const bx of [mx - 10.8, sx0 + 11]) {
    s.oval([bx, S + 0.75, z * (sw - 3.2)], [3.6, 0.6, 1.05], white, light ? 8 : 12, light ? 4 : 6);
    if (!light) s.rod([bx, S, z * (sw - 1)], [bx, S + 4.2, z * (sw - 2.6)], 0.12, 0.08, black, 5);
  }
  // The ensign at the stern staff, the jack at the bow.
  const flag = (x, y, w, h, stripes) => {
    s.rod([x, sheer(x / L), 0], [x, y + 0.2, 0], 0.06, 0.04, buff, 5);
    if (stripes) {
      for (let k = 0; k < 13; k++) s.quad([x, y - h * k / 13, 0], [x - w, y - h * k / 13, 0], [x - w, y - h * (k + 1) / 13, 0], [x, y - h * (k + 1) / 13, 0], k % 2 ? '#efe9dc' : '#a8322b');
      s.quad([x, y, 0.01], [x - w * 0.4, y, 0.01], [x - w * 0.4, y - h * 7 / 13, 0.01], [x, y - h * 7 / 13, 0.01], '#253a66');
    } else s.quad([x, y, 0], [x - w, y, 0], [x - w, y - h, 0], [x, y - h, 0], '#253a66');
  };
  flag(-L * 0.985, D + 8.5, 3.4, 2.1, true);
  flag(L * 0.94, D + 6.2, 1.8, 1.2, false);
  return s.geometry();
}

/** The pier: a plank deck on piles along her port side, and its landing up to the bank. */
function pierGeometry(y, light) {
  const s = sculpture(), P = ILLINOIS_PIER, Ld = P.landing;
  const deck = (e0, e1, n0, n1) => {
    s.quad([e0, y, -n0], [e1, y, -n0], [e1, y, -n1], [e0, y, -n1], plank);
    s.quad([e0, y - 0.3, -n1], [e1, y - 0.3, -n1], [e1, y, -n1], [e0, y, -n1], plank);
    s.quad([e1, y - 0.3, -n0], [e0, y - 0.3, -n0], [e0, y, -n0], [e1, y, -n0], plank);
  };
  deck(P.e0, P.e1, P.n0, P.n1);
  deck(Ld.e0, Ld.e1, Ld.n0, P.n0);
  const step = light ? 8 : 4;
  for (let e = P.e0 + 0.5; e <= P.e1; e += step) for (const nn of [P.n0 + 0.3, P.n1 - 0.3]) {
    s.rod([e, y - 0.3, -nn], [e, -2.5, -nn], 0.17, 0.17, pile, 6, false);
  }
  // rails on the pier's outer side
  if (!light) for (let e = P.e0; e <= P.e1; e += 2.6) s.rod([e, y, -P.n0], [e, y + 1.05, -P.n0], 0.04, 0.04, plank, 4, false);
  s.rod([P.e0, y + 1.05, -P.n0], [P.e1, y + 1.05, -P.n0], 0.04, 0.04, plank, 4, false);
  // two gangways up to her deck
  for (const e of [ILLINOIS.e - 18, ILLINOIS.e + 12]) {
    const zIn = -P.n1, zShip = -(ILLINOIS.n + ILLINOIS.beam / 2 - 0.4);
    s.quad([e - 0.8, y, zIn], [e + 0.8, y, zIn], [e + 0.8, ILLINOIS.deck + 0.2, zShip], [e - 0.8, ILLINOIS.deck + 0.2, zShip], plank, plank);
  }
  return s.geometry();
}

/** The two searchlights, as fair-lighting-1893.js's searchlight sites (world e, n, y). */
export function illinoisSearchlights() {
  const L = ILLINOIS.length / 2, S = ILLINOIS.superDeck, sw = ILLINOIS.beam / 2 - 2.2;
  const px = 0.23 * L - 6.5, hx = -0.27 * L + 4.5;
  const at = (x, z) => {
    const b = ILLINOIS.bearing * Math.PI / 180;
    return [ILLINOIS.e + Math.sin(b) * x + Math.cos(b) * z, ILLINOIS.n + Math.cos(b) * x - Math.sin(b) * z];
  };
  const [e0, n0] = at(px + 0.6, -1.4), [e1, n1] = at(hx + 0.6, sw - 2.5);
  // Each swept the horizon at the arc its operator chose: here the port light over the lake to the
  // north and the grounds, the starboard light over the lake to the south and the Court.
  return [
    { id: 'illinois-pilot-house', e: e0, n: n0, y: S + 2.9 + 1.35, length: 1500, width: 0.9, power: .7, home: 20, sweep: 120, speed: 0.03, pitch: [1.5, 6] },
    { id: 'illinois-hammock-berthing', e: e1, n: n1, y: S + 1.2 + 1.35, length: 1500, width: 0.9, power: .7, home: 200, sweep: 120, speed: 0.026, pitch: [1.5, 6] },
  ];
}

/** The Ardois lanterns (red over white, five doubles) as lamps [x, y, z] with their tints. */
export function illinoisLanterns() {
  const L = ILLINOIS.length / 2, px = 0.23 * L - 6.5, mx = px - 5.5;
  const lamps = [], tints = [];
  for (let k = 0; k < 5; k++) {
    const y = ILLINOIS.mastTop - 5.2 - k * 10 * FT;
    for (const [dy, tint] of [[0.25, [1, .2, .16]], [-0.25, [1, .97, .9]]]) {
      lamps.push([ILLINOIS.e + mx, y + dy, -(ILLINOIS.n + 2.6)]);   // bearing 90: x ahead is +e; port (−z) is north
      tints.push(tint);
    }
  }
  return { lamps, tints };
}

export const ILLINOIS_SITE = Object.freeze({
  id: 'battleship_illinois', label: 'Battleship Illinois',
  note: 'The Navy Department\u2019s full-sized model of a coast-line battleship of the Oregon type, 348 feet long, '
    + 'built in the lake on piling with brick sides and cement turrets, and the navy\u2019s exhibit inside. '
    + 'Two search-lights on her pilot-house and aft swept the lake and grounds every open evening. '
    + 'Where she lies, her pier, her paint and her fittings are reconstructed after the Oregon class.',
  confidence: 'reconstructed', source_ids: Object.freeze(['barrett_1894_electricity']),
});

/**
 * The battleship and her pier. Returns { meshes, decks, outline, searchlights, lanterns, site }.
 * `ground(e, n)` is the bank's height; the pier deck stands a step over the bank at its landing.
 */
export function createBattleshipIllinois({ ground = () => 0, confidence = null, detail = 'full', water = 0.193 } = {}) {
  const light = detail === 'light';
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: .02, side: THREE.DoubleSide });
  confidence?.patch(material);
  const ship = new THREE.Mesh(illinoisGeometry(light), material);
  ship.name = 'context:fair:battleship-illinois';
  ship.position.set(ILLINOIS.e, water, -ILLINOIS.n);
  ship.rotation.y = Math.PI / 2 - ILLINOIS.bearing * Math.PI / 180;
  const Ld = ILLINOIS_PIER.landing, bank = ground((Ld.e0 + Ld.e1) / 2, Ld.n0);
  const y = Math.max(water + 0.8, (Number.isFinite(bank) ? bank : 0) + 0.12);
  const pier = new THREE.Mesh(pierGeometry(y, light), material);
  pier.name = 'context:fair:battleship-illinois-pier';
  for (const m of [ship, pier]) { m.castShadow = !light; m.receiveShadow = true; m.updateMatrixWorld(true); }
  const P = ILLINOIS_PIER;
  const decks = [
    { id: 'battleship_illinois_pier', y, pts: [[P.e0, P.n0], [P.e1, P.n0], [P.e1, P.n1], [P.e0, P.n1]] },
    { id: 'battleship_illinois_landing', y, pts: [[Ld.e0, Ld.n0], [Ld.e1, Ld.n0], [Ld.e1, P.n0], [Ld.e0, P.n0]] },
  ];
  const lanterns = illinoisLanterns();
  return { meshes: [ship, pier], decks, outline: illinoisOutline(), pierOutline: decks[0].pts,
    searchlights: illinoisSearchlights(), lanterns: { ...lanterns, lamps: lanterns.lamps.map(([x, yy, z]) => [x, yy + water, z]) },
    site: ILLINOIS_SITE };
}
