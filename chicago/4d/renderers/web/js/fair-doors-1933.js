// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-doors-1933.js — the 1933 fronts a visitor walks up to (T-4445).
 *
 * The round-5 audit (items 12 and 14): walking at the Hall of Science's glass, Travel and
 * Transport's or General Motors' doors stopped the eye about half a metre off the wall, so the
 * screen filled with one magnified patch of its paint, and nothing said why the door would not
 * open. Interiors are an 1871 feature (interior-entry.js); most 1933 halls have exterior views only.
 *
 * So, two things, both for the fair buildings (traced from the April Sanborn) and walls at least FACADE_MIN_M high:
 * - a STAND-OFF: such a footprint carries `standoff`, and the walker (walker.js pushOut) holds an
 *   eye that faces the wall that much further off it than the shoulders' WALK.radius, wherever
 *   that spot is free (same floor, clear of every other plan, no stoop, stair, ramp or ticket
 *   lane beside it). The two together make FACADE_CLEAR_M: at 2.5 m the 62° lens takes in about
 *   3 m of wall, a door whole, where at the old 0.34 m it took in 0.4 m. Walking past a wall,
 *   or where the spot is not free (a narrow passage, a terrace edge), the old clearance holds.
 * - a NOTE on Interact: along an exhibit building's fronts the Nearby list offers "Look inside",
 *   which explains what visitors can see and where a public gallery is open.
 */
import { WALK } from './travel-settings.js';

/** How far (m) the eye is held off a tall fair wall: far enough that a 3 m door fills the view whole (62° lens). */
export const FACADE_CLEAR_M = 2.5;
/** Walls at least this high (m) get the stand-off and, on a fair exhibit, the note. */
export const FACADE_MIN_M = 4.5;
/** How far apart (m) the note's places run along a front, and how near a visitor must be. */
const SPOT_STEP_M = 3, REACH_M = 2.6;
/** Not exhibit halls: the Sky Ride (its lifts are its own), the stadium and the Midway's rides. */
const NOT_HALLS = new Set(['sky_ride_1933', 'soldier_field', 'lindy_loop_1933', 'bozo_1933', 'flying_turns_entrance']);

/** Fronts walked right up to by design: the Flying Turns' ticket lanes end at a rail on its wall. */
const RAILED = new Set(['flying_turns_entrance']);

/** Whether a fair_districts record's tall walls take the stand-off: the Sanborn-traced fair buildings. */
export function holdsOff(record) {
  return !RAILED.has(record.id) && (record.source_ids ?? []).includes('sanborn_1933_century_progress');
}

/** The extra hold-off (m) a footprint of this height carries, or 0. */
export function facadeStandoff(height) {
  return height >= FACADE_MIN_M ? Math.max(0, FACADE_CLEAR_M - WALK.radius) : 0;
}

function inside(e, n, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// T-4673, T-4717. Direct visitors to the walkable rooms. The medical
// records locate services by building, never a specific receiving door.
const insideNotes = new Map([
  ['administration_1933', 'Entry required special permission. From the west steps, look through the two windows left of the doors. The fair kept its main bank here. The counting desk and its location are estimates.'],
  ['enchanted_island', 'Walk south around Magic Mountain to the striped awning marked LIBRARY. The guide places a reading room on the island. Its exact location is an estimate.'],
  ['infant_incubators_1933', 'Face the awning from the plaza. Enter on the right, follow the viewing rail and leave on the left. The care rooms stay closed.'],
  ['hall_of_science_1933', 'The fair’s emergency hospital was inside. Ambulance crews on the Midway and island could call it directly. The rooms are not modelled.'],
  ['sears_roebuck', 'Look through the doors for telephones, lodging information and parcel checks. The guide also lists a hospital here. Its rooms are not modelled.'],
]);

/** "the Hall of Science" / "the General Motors Building": a label as it reads mid-sentence. */
function named(label) {
  return /^the /i.test(label) ? label.replace(/^The /, 'the ') : `the ${label}`;
}

/**
 * One Interact thing per fair exhibit building with a tall front: its places are points
 * FACADE_CLEAR_M out from each tall part's walls, every SPOT_STEP_M, outside the building's
 * other parts. `where()` is the visitor ({e, n}); the thing's `at` is its place nearest them.
 * @param {object} doc the 1933 context (fair_districts, fair_landmark)
 * @param {() => {e:number, n:number}} where
 */
export function fairDoors1933(doc, where) {
  const sites = [];
  for (const district of doc?.fair_districts ?? []) {
    for (const b of district.buildings) {
      if (NOT_HALLS.has(b.id) || !(b.source_ids ?? []).includes('sanborn_1933_century_progress')) continue;
      sites.push({ id: b.id, label: b.label, parts: b.parts.filter((p) => p.pts && !p.walkable && !p.base_m) });
    }
  }
  const hall = doc?.fair_landmark;
  if (hall?.footprints) sites.push({ id: hall.id, label: hall.label, parts: hall.footprints.filter((p) => !p.id?.startsWith('ring_')) });
  const things = [];
  for (const site of sites) {
    const spots = [];
    for (const part of site.parts) {
      if (!(part.height_m >= FACADE_MIN_M)) continue;
      let pts = part.pts;
      const area = pts.reduce((s, [e, n], i) => { const [x, y] = pts[(i + 1) % pts.length]; return s + e * y - x * n; }, 0);
      if (area < 0) pts = pts.slice().reverse();
      for (let i = 0; i < pts.length; i++) {
        const [a, b] = [pts[i], pts[(i + 1) % pts.length]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 2) continue;
        const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], out = [u[1], -u[0]];
        const count = Math.max(1, Math.floor(len / SPOT_STEP_M));
        for (let k = 0; k < count; k++) {
          const t = (k + 0.5) * len / count;
          const p = [a[0] + u[0] * t + out[0] * FACADE_CLEAR_M, a[1] + u[1] * t + out[1] * FACADE_CLEAR_M];
          if (site.parts.some((q) => inside(p[0], p[1], q.pts))) continue;
          spots.push(p);
        }
      }
    }
    if (!spots.length) continue;
    const name = site.label;
    let last = spots[0];
    // Far off, the nearest place is not looked for: Interact only reaches REACH_M.
    const box = [Math.min(...spots.map((p) => p[0])), Math.max(...spots.map((p) => p[0])),
      Math.min(...spots.map((p) => p[1])), Math.max(...spots.map((p) => p[1]))];
    const far = 12;
    things.push({
      id: `fair_door:${site.id}`, name, kind: 'front', structureId: site.id,
      states: ['outside'], state: 'outside', reach: REACH_M,
      /** The place nearest the visitor now: every distance Interact reads is measured to it. */
      get at() {
        const v = where?.();
        if (!v || v.e < box[0] - far || v.e > box[1] + far || v.n < box[2] - far || v.n > box[3] + far) return last;
        let best = last, d = Math.hypot(last[0] - v.e, last[1] - v.n);
        for (const p of spots) {
          const q = Math.hypot(p[0] - v.e, p[1] - v.n);
          if (q < d) { d = q; best = p; }
        }
        return (last = best);
      },
      actions: {
        outside: [{ id: 'look_in', label: 'Look inside', detail: name, iconName: 'enter', steps: [],
          said: insideNotes.get(site.id) ?? `Inside ${named(name)}: its exhibit halls are not modelled yet, only the outside is built` }],
      },
    });
  }
  return { things };
}
