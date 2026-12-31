// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ferris-cabin-1893.js — T-4619: inside a Ferris Wheel car.
 *
 * The walkthrough audit of 2026-12-24 (finding 93-66) rode the wheel and found the car empty: no
 * seats, no fellow riders, and a window post across the middle of the view. The Chicago Tribune
 * of 18 June 1893 (`tribune_ferris_wheel_1893`, read as Chicagology transcribes it) describes
 * the car three days before it opened: "It has a door and five broad plate glass windows on each
 * side. It contains forty revolving chairs, made of wire and screwed to the floor. … It is
 * provided with a conductor to open the doors, preserve order, and give information."
 *
 * So the car the visitor rides in has its forty chairs, riders on some of them and the
 * conductor by the door, and the visitor stands at a window in front of a chair of their own.
 * The chairs are drawn by ferris-wheel-1893.js from `cabinChairs()`; the people are the fair's
 * own figures (fair-figures-1893.js), placed each frame by `cabinFolk()`.
 *
 * Reconstructed (liberty L-1893-ferris-cabin-4619): how the forty chairs stand (four rows of ten
 * with an aisle from door to door), which way each is turned, how many are taken and by whom,
 * where the conductor stands and what he wears. The iron grating the Tribune says "will" cover
 * the windows is not drawn.
 */
// (No import of three at the top: ferris-ride-1893.js reads CABIN, and its test runs as plain numbers.)
const FOOT = 0.3048;

/** The car's own frame: x east, z south, from the middle of its floor; metres. */
export const CABIN = Object.freeze({
  width: 13 * FOOT, length: 27 * FOOT,
  /** The top of a chair's seat above the floor, and its seat's width. */
  seat: 0.45, chair: 0.38,
  /** Two rows a side: beside the aisle, and a step back from the windows. */
  rows: Object.freeze([0.70, 1.28]), per: 10, pitch: 0.76,
  /** Where the visitor stands: at the sill of the fourth east window, a chair behind them. */
  stand: Object.freeze({ x: 1.68, z: 2.75 }),
  /** The first look out: south of east, past the next car and inside the rim. */
  face_deg: 125,
  /** The conductor, beside the north door, turned to the car. */
  conductor: Object.freeze({ x: -0.86, z: -3.84, yaw: 0.3 }),
});

// A chair turns on its post. Each is left as its last rider left it: a share of a quarter turn
// from square to its window, by its place in the row.
const SWING = [[0.55, -0.4, 0, 0.7, -0.6, 0.35, 0, -0.5, 0.45, 0], [0, 0.3, -0.25, 0, 0.4, -0.35, 0, 0.25, 0, -0.3]];

/**
 * The forty chairs: { x, z, yaw (0 faces south, π/2 east), row, k, mine }. The set is its own
 * image under a half turn about the car's middle, because the wheel turns the visitor's car end
 * for end when it opens its south door (ferris-wheel-1893.js `setGate`).
 */
export function cabinChairs() {
  const out = [];
  for (const [row, x] of CABIN.rows.entries()) {
    for (let k = 0; k < CABIN.per; k++) {
      const z = (k - (CABIN.per - 1) / 2) * CABIN.pitch, yaw = Math.PI / 2 + SWING[row][k];
      // the chair behind the visitor and the one at each elbow stay empty
      const mine = row === 1 && k >= 7;
      out.push({ x, z, yaw, row, k, mine }, { x: -x, z: -z, yaw: yaw + Math.PI, row, k, mine });
    }
  }
  return out;
}

/** A chair's taker, or -1: a seeded number for the dress (fair-figures-1893.js), the same on any visit. */
export function cabinTaker(chair, light = false) {
  if (chair.mine) return -1;
  const side = chair.x > 0 ? 0 : 1;
  let h = Math.imul(1893 + chair.row * 97 + chair.k * 31 + side * 7, 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return (h >>> 8) % 100 < (light ? 40 : 55) ? (h >>> 16) % 64 : -1;
}

/**
 * The people in the visitor's car, for context.js to draw: `riders(eye, reach)` seated on the
 * chairs and `crews(eye, reach)` the conductor, each { m, i, kind }; none while no one is aboard.
 * `wheel`: the Ferris Wheel's controller (`userData.ferris`), whose `cabinFloor()` gives the
 * occupied car's floor this frame.
 */
export async function cabinFolk(wheel, detail = 'full') {
  const THREE = await import('three');
  const light = detail === 'light';
  const seats = cabinChairs().map((c) => ({ c, i: cabinTaker(c, light) })).filter((s) => s.i >= 0).map(({ c, i }) => {
    // a seated figure's origin is the back edge of its seat, and it faces +z
    const back = CABIN.chair / 2 - 0.02;
    const local = new THREE.Matrix4().makeRotationY(c.yaw)
      .setPosition(c.x - Math.sin(c.yaw) * back, CABIN.seat, c.z - Math.cos(c.yaw) * back);
    return { local, m: new THREE.Matrix4(), i, kind: 'seated' };
  });
  const man = { local: new THREE.Matrix4().makeRotationY(CABIN.conductor.yaw).setPosition(CABIN.conductor.x, 0, CABIN.conductor.z),
    m: new THREE.Matrix4(), i: 0, kind: 'standing' };
  const floor = new THREE.Matrix4();
  const at = () => {
    const f = wheel?.cabinFloor?.();
    if (!f) return false;
    floor.makeTranslation(f.e, f.y, -f.n);
    return true;
  };
  return {
    seats: seats.length,
    riders() {
      if (!at()) return [];
      for (const s of seats) s.m.multiplyMatrices(floor, s.local);
      return seats;
    },
    crews() {
      if (!at()) return [];
      man.m.multiplyMatrices(floor, man.local);
      return [man];
    },
  };
}
