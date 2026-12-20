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
 * Her electric plant "provided current for 350 16-c.p. incandescent lamps" (p. 455), most of them
 * between decks where the Navy's exhibit was; at night they show through her side lights (the scuttles
 * naval-1893.js draws along her hull). "Any ordinary message could be spelled out by the red and white
 * lights": in the Army and Navy (Myer) code the red lamp is "1" and the white "2", a letter's figures
 * shown at once on the lanterns from the top downward (Signal Corps, Visual Signaling, Manual No. 6,
 * 1910, pp. 46, 52-53; the alphabet is the one the Navy used from 1886).
 *
 * Reconstructed (docs/LIBERTIES.md L-1893-battleship-illinois-4441): the arcs the operators swept; the
 * messages spelled (her name, the Navy's, a welcome) and their pace; which lamps aboard show at a side
 * light, and how bright.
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

/** Her lit side lights: a warm point at each scuttle naval-1893.js draws along both sides of her hull
 *  (x from -44 to 44 m, 3.6 m apart, 3.0-3.4 m over the water), `half(t)` her half-breadth there. */
export function illinoisSideLights(ship, half, water = 0.193) {
  const at = frame(ship), L = ship.length, lamps = [], tints = [];
  for (const s of [1, -1]) {
    for (let x = -44; x <= 44; x += 3.6) {
      const h = half(x / (L / 2)) * .985 + .03;
      if (h < 2) continue;
      const [e, n] = at(x, s * (h + .06));
      lamps.push([e, water + 3.2, -n]);
      tints.push([.85, .62, .32]);
    }
  }
  return { lamps, tints };
}

/** The Army and Navy code (Myer's, the Navy's from 1886): each letter's figures, 1 red and 2 white. */
export const ARMY_NAVY_CODE = Object.freeze({ A: '22', B: '2112', C: '121', D: '222', E: '12', F: '2221', G: '2211',
  H: '122', I: '1', J: '1122', K: '2121', L: '221', M: '1221', N: '11', O: '21', P: '1212', Q: '1211', R: '211',
  S: '212', T: '2', U: '112', V: '1222', W: '1121', X: '2122', Y: '111', Z: '2222' });
/** What the lanterns spell, over and over on a lit evening (reconstructed). */
export const ARDOIS_MESSAGES = Object.freeze(['ILLINOIS', 'UNITED STATES NAVY', 'WELCOME']);
/** The pace (s): a letter shown, dark between letters, more between words, then between messages. */
export const ARDOIS_PACE = Object.freeze({ letter: 1.6, gap: .5, word: 2, message: 8 });

/** The display's timeline: [{ start, end, figures }] over one round of the messages, and its length. */
export function ardoisTimeline(messages = ARDOIS_MESSAGES, pace = ARDOIS_PACE) {
  const shows = [];
  let t = 0;
  for (const msg of messages) {
    for (const word of msg.split(/\s+/)) {
      for (const ch of word) {
        const figures = ARMY_NAVY_CODE[ch];
        if (!figures) continue;
        shows.push({ start: t, end: t + pace.letter, figures, letter: ch });
        t += pace.letter + pace.gap;
      }
      t += pace.word;
    }
    t += pace.message;
  }
  return { shows, length: t };
}

/** The Ardois lanterns as lamps, with `signal(clock)`: each lamp's tint at that moment, the letter shown
 *  on the upper lanterns (top downward, red or white), the rest dark. */
export function illinoisArdois(ship, water = 0.193) {
  const { lamps, tints } = illinoisLanterns(ship, water);
  const { shows, length } = ardoisTimeline();
  const dark = [0, 0, 0];
  const out = lamps.map(() => dark);
  function signal(clock) {
    const t = ((clock % length) + length) % length;
    const show = shows.find((s) => t >= s.start && t < s.end);
    for (let k = 0; k < 5; k++) {
      const f = show?.figures[k];
      out[2 * k] = f === '1' ? tints[2 * k] : dark;       // the red lamp of the k-th double lantern
      out[2 * k + 1] = f === '2' ? tints[2 * k + 1] : dark; // and its white lamp
    }
    return out;
  }
  return { lamps, tints: signal(0).slice(), signal, letterAt: (clock) => {
    const t = ((clock % length) + length) % length; return shows.find((s) => t >= s.start && t < s.end)?.letter ?? null; } };
}
