// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * illinois-lights-1893.js — T-4441: the brick battleship Illinois's two searchlights and her Ardois
 * signal lanterns, hung on the ship naval-1893.js draws (T-4439).
 *
 * Kevin, 2026-12-19 ("Keep going", on what NIGHT.md left out: "the battleship Illinois's two
 * searchlights"). The ship, her pier and her searchlight stands are naval-1893.js's; this module only
 * says where on her the lights burn and how they swing, in her own frame (x ahead along her heading,
 * y to port, z up from the water), so they move with her if her place is ever corrected.
 *
 * Barrett, Electricity at the Columbian Exposition (1894), pp. 453-456: two 38,000-c.p. search-lights,
 * "one on the pilot-house, port side, and the other on top of the hammock berthing, superstructure
 * aft, starboard side", which could sweep "the horizon in both directions" and "were operated on every
 * open evening". Five double Ardois lanterns, red and white, hung "by a double jack-stay on the port
 * side of the military mast, extending downward from the upper fighting top at intervals of ten feet".
 *
 * Reconstructed (docs/LIBERTIES.md L-1893-battleship-illinois-4441): the arcs the operators swept, and
 * the lanterns burning steady (the messages they spelled are not recorded).
 */

const FT = 0.3048;
/** Where on naval-1893.js's ship the lights stand, in her frame (m): x ahead, y to port, z over the deck. */
export const ILLINOIS_LIGHTS = Object.freeze({
  // the stand on the pilot-house's port wing, and the one aft on the starboard hammock berthing
  pilotHouse: Object.freeze([13.6, 6.3, 6.3]),
  hammockBerthing: Object.freeze([-9.5, -5.2, 3.5]),
  // the military mast and its upper fighting top
  mast: Object.freeze([17, 0, 16.8]),
});

/** A ship's frame: (x ahead, y to port) to world (e, n); heading is (e, n) of her bow. */
function frame({ e, n, heading }) {
  const [he, hn] = heading, L = Math.hypot(he, hn), a = he / L, b = hn / L;
  return (x, y) => [e + x * a - y * b, n + x * b + y * a];
}

/**
 * The two searchlights as fair-lighting-1893.js's searchlight sites, for the ship `ship`
 * ({ e, n, heading: [de, dn], deck }) floating at `water` (world y of the lake).
 */
export function illinoisSearchlights(ship, water = 0.193) {
  const at = frame(ship), D = ship.deck, P = ILLINOIS_LIGHTS.pilotHouse, H = ILLINOIS_LIGHTS.hammockBerthing;
  const [e0, n0] = at(P[0], P[1]), [e1, n1] = at(H[0], H[1]);
  // Each swept the horizon at the arc its operator chose: here the port light over the lake to the
  // north and the grounds, the starboard light over the lake to the south and the Court.
  return [
    { id: 'illinois-pilot-house', e: e0, n: n0, y: water + D + P[2], length: 1500, width: 0.9, power: .7, home: 20, sweep: 120, speed: 0.03, pitch: [1.5, 6] },
    { id: 'illinois-hammock-berthing', e: e1, n: n1, y: water + D + H[2], length: 1500, width: 0.9, power: .7, home: 200, sweep: 120, speed: 0.026, pitch: [1.5, 6] },
  ];
}

/** The Ardois lanterns (five doubles, red over white) as lamps [x, y, z] in three's space, with tints. */
export function illinoisLanterns(ship, water = 0.193) {
  const at = frame(ship), M = ILLINOIS_LIGHTS.mast, [e, n] = at(M[0], M[1] + 0.9);
  const lamps = [], tints = [];
  for (let k = 0; k < 5; k++) {
    const y = water + ship.deck + M[2] - 0.8 - k * 10 * FT;
    for (const [dy, tint] of [[0.25, [1, .2, .16]], [-0.25, [1, .97, .9]]]) { lamps.push([e, y + dy, -n]); tints.push(tint); }
  }
  return { lamps, tints };
}
