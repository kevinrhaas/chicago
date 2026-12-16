// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * drive-view.js — the camera while you drive something: from the helm (or the box), from
 * behind and above, or from straight overhead (T-4118).
 *
 * Kevin, 2026-12-09: "When piloting the boat it might be nice to have an above view alternative
 * views to see you driving it, so you can switch the camera, probably that for anything that you
 * drive so it can sometimes be easier to drive with an overhead view."
 *
 * One key (V, the saddle's view key, riding.js), the view key on the drive bar, and a
 * controller's Fly key while driving cycle the three views. Each driven thing's own `hold`
 * works out where its seat's eye is, as it always has; this moves that eye to the view picked:
 *
 *   helm      the eye at the helm, the box or the reins: the view the drive always had.
 *   chase     behind and above, looking down the way she goes, far enough back to see her whole.
 *   overhead  straight above, nose up the screen, high enough to read the water or the streets.
 *
 * The chase and overhead eyes follow the vehicle's heading eased (a quick turn swings the view
 * round, never snaps it), never stand lower than the ground or the water under them, and a change
 * of view glides there in under half a second (at once with reduced motion). The view lasts for the
 * stint at the helm: taking the helm again starts at the helm. No render pass, no geometry: one
 * pose a frame.
 *
 * Kevin, 2026-12-09: "On that drive camera don't forget horses, anything you can get on and ride."
 * So every ride has the same three views on the same key, bar key and controller button: the
 * saddle (riding.js, its own view from behind first, as it always was, then the saddle, then
 * overhead), a seat or a platform as a passenger (a carriage's box or cab, a horse car, an
 * omnibus, a train's coach, an 1812 crossing boat), as well as the helm, the box and the cab.
 * 'helm' names the seat's own eye whatever the seat is; `views` sets the order and the first.
 */
import { reducedMotion as motionReduced } from './motion.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turn = (a, b) => ((b - a + 540) % 360) - 180;
const smooth = (t) => t * t * (3 - 2 * t);

/** The views, in the order the key steps through them. */
export const DRIVE_VIEWS = Object.freeze(['helm', 'chase', 'overhead']);
/** The view after `view` (anything unknown is followed by the helm's). */
export function nextDriveView(view, views = DRIVE_VIEWS) {
  return views[(views.indexOf(view) + 1) % views.length];
}

/** How long a change of view glides (s), how fast the chase eye swings after a turn (1/s), and
 *  how far above the ground or the water any eye stays (m). */
export const BLEND_S = 0.45;
export const FOLLOW_RATE = 3;
export const CLEAR_M = 1.5;
/** The overhead eye looks this far down (the walker's own limit, travel-settings.js pitchLimit). */
export const OVERHEAD_PITCH = -85 * DEG;
/** On land (a horse, a team, a car, a train) the view from above stays under the street trees'
 *  crowns: from high over Prairie Avenue it saw only elm tops (T-4118). This high, tipped this far. */
export const LOW_ABOVE_M = [6.5, 9];
export const LOW_ABOVE_PITCH = -62 * DEG;

/**
 * Where the eye stands for a view, from the vehicle's pose: `{ e, n, y, bearing }` (y the water or
 * the road she is on: on a bridge, its deck, never the river under it) and its `length` (m);
 * `upMax` (m) caps how high over her the view from behind stands. `floor(e, n)` is the ground or water height there.
 * Returns `{ e, n, y, pitch }`, the pitch it first looks down at. Not for the helm's view.
 */
export function viewEye(view, { e, n, y = 0, bearing = 0, length = 6, upMax = Infinity }, { floor = () => -Infinity, land = false } = {}) {
  const b = bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
  const L = Number.isFinite(length) && length > 0 ? length : 6;
  let back, up, pitch;
  if (view === 'overhead' && land) {
    up = clamp(L * 0.4 + 6, LOW_ABOVE_M[0], LOW_ABOVE_M[1]);
    back = up / Math.tan(-LOW_ABOVE_PITCH);
    pitch = LOW_ABOVE_PITCH;
  } else if (view === 'overhead') {
    up = clamp(L * 2 + 24, 30, 140);
    // A touch behind her middle, so with the eye tipped just short of straight down she is centred.
    back = up * Math.tan(90 * DEG + OVERHEAD_PITCH);
    pitch = OVERHEAD_PITCH;
  } else {
    back = clamp(L * 0.9 + 6, 8, 70);
    // `upMax`: no higher than this over her (a street car's view passing under a bridge's truss strut).
    up = Math.min(clamp(L * 0.3 + 3, 3.5, 24), upMax > 1.5 ? upMax : Infinity);
    // Looking at a point a little above her deck at her middle.
    pitch = -Math.atan2(up - 1, back);
  }
  const ce = e - fe * back, cn = n - fn * back;
  const g = floor(ce, cn);
  const cy = Math.max(y + up, (Number.isFinite(g) ? g : -Infinity) + CLEAR_M);
  return { e: ce, n: cn, y: cy, pitch };
}

/**
 * T-4170 (L7, left by T-4118: "Behind views check ground/water height, not buildings, so a tight
 * corner can briefly put the eye in a wall"). On land the eye away from the seat is kept out of the
 * town's walls: `setDriveWall(fn)` gives the page's test, fn(e, n) true inside a building (main.js:
 * the route planner's footprints, never water). The view from behind or above is drawn in along the
 * line from the vehicle to where it would stand, to the last clear point short of the first wall,
 * WALL_PAD_M off it, and eases back out once the corner is passed (never snaps out).
 */
let wallTest = null;
export function setDriveWall(fn) { wallTest = typeof fn === 'function' ? fn : null; }
/** How far short of a wall the eye stands (m), how finely the line to it is walked (m), and how
 *  fast a drawn-in eye goes back out (m/s). */
export const WALL_PAD_M = 0.8, WALL_STEP_M = 0.5, WALL_EASE_M_S = 6;
/**
 * How far along the line from the vehicle (pose) to the eye the eye may stand: 1 when the whole line
 * is clear, else the fraction to the last clear point WALL_PAD_M short of the first wall. A line that
 * starts in a wall (a shed it drives through) is taken as clear: the vehicle's own place is no wall.
 */
export function wallReach(pose, eye, wall = wallTest) {
  if (!wall || !pose || !eye) return 1;
  const de = eye.e - pose.e, dn = eye.n - pose.n, L = Math.hypot(de, dn);
  if (!(L > WALL_STEP_M)) return 1;
  let inside = true;
  try {
    for (let d = 0; d <= L + 1e-6; d += WALL_STEP_M) {
      const hit = !!wall(pose.e + (de * d) / L, pose.n + (dn * d) / L);
      if (inside) { if (!hit) inside = false; continue; }
      if (hit) return clamp((d - WALL_PAD_M) / L, 0, 1);
    }
  } catch { return 1; }
  return 1;
}

const aboveOf = (at, floor) => {
  const g = floor(at.e, at.n);
  return Number.isFinite(g) ? Math.max(0, at.y - g) : 0;
};

/**
 * One driver's (or rider's) view. `now()` in seconds; `reducedMotion()` true changes view at once
 * (Settings › Look › Motion by default); `views` the views in the key's order, the first the one
 * a stint starts with (the saddle's: chase, helm, overhead).
 * Returns `{ view, cycle(), reset(), toSeat(), place(seatEye, pose, { floor, pitch, chase }) }`:
 * `place` takes the seat's eye `{ e, n, y }` and the vehicle's pose `{ e, n, y, bearing, length }`
 * and gives back the eye to use `{ e, n, y, pitch, above }`, where `pitch` is a pitch to set this
 * frame (while a change of view glides) or null (the visitor's own look stands), and `above` the
 * eye's height over the ground or water under it away from the helm (0 at the helm), for the
 * camera's near plane as a flight's altitude sets it. `chase`, an eye `{ e, n, y, pitch }`, stands
 * for the view from behind where a ride has its own (the saddle's).
 */
export function createDriveView({ now = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000,
  reducedMotion = motionReduced, views = DRIVE_VIEWS, land = false } = {}) {
  const first = views[0];
  let view = first, from = null, t0 = 0, follow = null, last = null, lastT = null, changed = false, toPitch = null;
  // T-4170: how far out along the line to the view's eye it stands (1: all the way), eased back out
  let reach = 1;
  return {
    get view() { return view; },
    // The bearing used to place the trailing eye as it rounds a bend.
    get followBearing() { return follow; },
    /** The next view; the eye glides there from where it is. */
    cycle() {
      view = nextDriveView(view, views);
      changed = true;
      return view;
    },
    /** Back to the first view at once (the stint at the helm, or aboard, is over). */
    reset() { view = first; from = null; follow = null; last = null; lastT = null; changed = false; toPitch = null; reach = 1; },
    /** T-3553: the eye has come aboard by its own way (board-way.js) and stands at `eye`: the view
     *  the stint starts with glides on from there rather than cutting to it. */
    arrive(eye) {
      if (eye && [eye.e, eye.n, eye.y].every(Number.isFinite)) { last = { e: eye.e, n: eye.n, y: eye.y }; changed = true; lastT = null; }
    },
    /** Glide back to the seat's own eye (getting off: the way down starts from the seat). */
    toSeat() { if (view !== 'helm') { view = 'helm'; changed = true; } return view; },
    place(seat, pose, { floor = () => -Infinity, pitch = 0, chase = null, chaseAngle = 0 } = {}) {
      const t = now();
      const dt = lastT === null ? 0 : clamp(t - lastT, 0, 0.1);
      lastT = t;
      const bearing = Number.isFinite(pose?.bearing) ? pose.bearing : 0;
      follow = follow === null ? bearing : (follow + turn(follow, bearing) * (1 - Math.exp(-FOLLOW_RATE * dt)) + 360) % 360;
      const target = view === 'helm' ? { e: seat.e, n: seat.n, y: seat.y, pitch: 0 }
        : view === 'chase' && chase ? { e: chase.e, n: chase.n, y: chase.y, pitch: Number.isFinite(chase.pitch) ? chase.pitch : 0 }
          : viewEye(view, { ...pose, bearing: follow + (view === 'chase' ? chaseAngle : 0) }, { floor, land });
      // T-4170: on land, never in a wall: drawn in at once, eased back out (WALL_EASE_M_S)
      if (land && view !== 'helm' && wallTest && Number.isFinite(pose?.e) && Number.isFinite(pose?.n)) {
        const want = wallReach(pose, target);
        const L = Math.hypot(target.e - pose.e, target.n - pose.n);
        reach = want < reach ? want : Math.min(want, reach + (L > 0 ? (WALL_EASE_M_S * dt) / L : 1));
        if (reach < 1) {
          target.e = pose.e + (target.e - pose.e) * reach;
          target.n = pose.n + (target.n - pose.n) * reach;
          const g = floor(target.e, target.n);
          if (Number.isFinite(g)) target.y = Math.max(target.y, g + CLEAR_M);
        }
      } else reach = 1;
      if (changed) {
        changed = false;
        from = last && !reducedMotion() ? { ...last, pitch } : null;
        t0 = t;
        toPitch = target.pitch;
        if (!from) { last = { e: target.e, n: target.n, y: target.y }; return { ...last, pitch: toPitch, above: aboveOf(last, floor) }; }
      }
      let out = { e: target.e, n: target.n, y: target.y }, setPitch = null;
      if (from) {
        const k = smooth(clamp((t - t0) / BLEND_S, 0, 1));
        out = { e: from.e + (target.e - from.e) * k, n: from.n + (target.n - from.n) * k, y: from.y + (target.y - from.y) * k };
        setPitch = from.pitch + (toPitch - from.pitch) * k;
        const g = floor(out.e, out.n);
        if (Number.isFinite(g)) out.y = Math.max(out.y, g + CLEAR_M);
        if (k >= 1) from = null;
      }
      last = out;
      return { ...out, pitch: setPitch, above: view === 'helm' && !from ? 0 : aboveOf(out, floor) };
    },
  };
}
