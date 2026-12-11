// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * transit-ride.js — board and ride the 1871 trains, horse cars and omnibuses (T-3978).
 *
 * Kevin, 2026-12-03: *"i am finding it impossible to board trains in 1871 because they are moving
 * and you click or you try to hit interact and you never get a board oppy"*. Nothing offered
 * Board at all: a train, a horse car or an omnibus is a moving body, not a thing with a place.
 *
 * So one thing stands for all of them (`thing`, kind 'transit'), and every frame it is moved to
 * the nearest car a visitor on foot could step onto: its `at` is the nearest point of that car's
 * flank, so its reach is measured from the car's side however long the car is and wherever it
 * has got to. Board is offered while the car passes, crawls in or stands; the horse cars and the
 * omnibuses (boarded on the move in their day) at any pace, a train up to BOARD_MAX_M_S. Aboard,
 * the eye goes where a passenger stood or sat (`seat` from the car's own module: a train's coach
 * platform, a freight's engine cab, the horse car platform they stepped onto, across from its
 * crewman and kept through a line end, the omnibus's box beside the driver), turning with the car
 * while the visitor looks about freely.
 * Get off puts them down beside the car on ground they can stand on; a car that leaves the town
 * (a train running out past the city's drawn track, a horse car whose hours end) sets them down
 * first, with a word.
 *
 * T-4118 (Kevin, 2026-12-09: "anything you can get on and ride"): aboard, V, the bar's view key
 * and a pad's Y step the camera as at a helm (drive-view.js): from the seat or the platform, from
 * behind and above, from overhead. Each boarding starts on the seat; getting off, the visitor
 * looks level again.
 *
 * A source is { boardable(e, n, r) → cars, seat(id) → { e, n, y, heading, travel, speed, end, body } | null }
 * (`travel`: the way it goes, when that is not the way it faces, or null standing)
 * (body: { e, n, y, length }, the car's middle, the height it runs at and its length, for the
 * views from behind and above): trains-1871.js and horse-railway-1871.js answer for theirs.
 * Nothing here knows THREE.
 *
 * Kevin, 2026-12-11, on a horse car crossing the Clark Street bridge in the view from behind: "we
 * crossed a bridge and it got weird". The view was hung from the ground under the car, which on a
 * bridge is the river: the eye sank under the deck among the piers. It hangs from the car now
 * (`body.y`, the deck it runs on), and on a street car or an omnibus it stays low enough to pass
 * under the strut between a swing bridge's two trusses (STREET_CHASE_UP_M).
 */
import { createDriveView } from './drive-view.js';

/** How far above a horse car or an omnibus the view from behind stands at most (m): under the
 *  light strut between a swing bridge's bowstring trusses, 5.2 m over the deck on the lowest of the
 *  1871 bridges (generators/city_1871_emit.py bridge_dress), with room for the eye's near plane. */
export const STREET_CHASE_UP_M = 4.2;
/** How near a car's flank the visitor may be to step aboard (m). */
export const BOARD_REACH_M = 6;
/** A train faster than this cannot be boarded or left (m/s): a walking-pace crawl through the streets is fine. */
export const BOARD_MAX_M_S = 6;
/** Where the visitor is set down beside the car: this far out from its side (m). */
const STEP_OFF_M = 1.4;

const WORDS = Object.freeze({ train: 'train', engine: 'engine', horsecar: 'horse car', omnibus: 'omnibus' });

/** The nearest point of a car's centre line (length along yaw) to (e, n), and how far its flank is. */
export function flankOf(car, e, n) {
  // both modules' convention: yaw = atan2(de, -dn), so forward in (e, n) is (sin yaw, -cos yaw)
  const fe = Math.sin(car.yaw), fn = -Math.cos(car.yaw);
  const half = Math.max(0, car.length / 2 - 0.5);
  const u = Math.max(-half, Math.min(half, (e - car.e) * fe + (n - car.n) * fn));
  const pe = car.e + fe * u, pn = car.n + fn * u;
  const d = Math.max(0, Math.hypot(e - pe, n - pn) - car.width / 2);
  // the point on the flank toward the visitor
  const off = Math.hypot(e - pe, n - pn) || 1;
  const w = Math.min(car.width / 2, off);
  return { e: pe + (e - pe) / off * w, n: pn + (n - pn) / off * w, u, d };
}

/**
 * @param {object} o
 * @param {Array<{boardable: Function, seat: Function}>|(() => Array)} o.sources
 * @param {(text: string) => void} [o.say]
 * @param {(e: number, n: number) => boolean} [o.standable]   ground a visitor may be put down on
 * @param {(on: boolean, ride: object) => void} [o.onBoard]
 * @param {(key: string) => string} [o.t]                     the UI's words
 * @param {(e: number, n: number) => number} [o.groundAt]     the ground's height there (the views keep above it)
 * @param {() => boolean} [o.reducedMotion]                   a change of view is not glided (Settings › Look › Motion when not given)
 * @param {() => number} [o.now]                             the clock in seconds (a test's; performance.now when not given)
 */
export function createTransitRide({ sources, say = () => {}, standable = () => true, onBoard = () => {}, t = (k) => k,
  groundAt = () => NaN, reducedMotion, now } = {}) {
  const list = () => (typeof sources === 'function' ? sources() : sources).filter(Boolean);
  const cam = createDriveView({ land: true, ...(reducedMotion ? { reducedMotion } : {}), ...(now ? { now } : {}) });
  let riding = null;     // { source, id, name, word, lastHeading, last }
  let landing = null;    // where to set the walker down, the frame after
  let target = null;     // the car Board would take now: { source, car }

  const boardLabel = () => `Board the ${target?.car?.word ?? 'train'}`;
  const board = {
    id: 'board', iconName: 'enter',
    get label() { return boardLabel(); },
    to: 'on', said: '',
    refuse: () => {
      if (!target) return 'Nothing to board here';
      if (target.car.kind === 'train' && target.car.speed > BOARD_MAX_M_S) return 'Too fast to board: wait for it to slow';
      return null;
    },
    steps: [{ label: 'Stepping aboard', seconds: 0, run: (t) => { if (t === 0) start(); } }],
  };
  const alight = {
    id: 'alight', label: 'Get off', iconName: 'back', to: 'off', said: '',
    refuse: () => {
      if (!riding) return null;
      const s = riding.last;
      if (riding.kind === 'train' && s && s.speed > BOARD_MAX_M_S) return 'Too fast to step down: wait for it to slow';
      return null;
    },
    steps: [{ label: 'Stepping down', seconds: 0, run: (t) => { if (t === 0) leave('off'); } }],
  };
  const thing = { id: 'transit:board', name: 'Train', kind: 'transit', states: ['off', 'on'], state: 'off',
    at: null, reach: BOARD_REACH_M + 1.5, actions: { off: [board], on: [alight] } };

  function start() {
    if (!target) return false;
    const { source, car } = target;
    riding = { source, id: car.id, name: car.name, word: car.word, kind: car.kind, lastHeading: null, last: null, u: car.boardU ?? null, travel: null };
    thing.state = 'on'; thing.name = car.name;
    say(`Aboard the ${car.name}`);
    onBoard(true, riding);
    return true;
  }
  /** Down beside the car. `why`: 'off' (asked), 'gone' (the car left), 'travel', 'fly'. */
  function leave(why = 'off', { land = true } = {}) {
    if (!riding) return false;
    const r = riding; riding = null;
    thing.state = 'off';
    const s = r.last;
    if (land && s) {
      // the side away from the track's middle first (the right of the way it goes), then the other
      const h = s.heading * Math.PI / 180, re = Math.cos(h), rn = -Math.sin(h);
      const out = (s.halfWidth ?? 1.2) + STEP_OFF_M;
      const tries = [];
      for (const k of [1, -1]) for (const f of [1, 1.6, 2.4]) tries.push([s.e + re * out * f * k, s.n + rn * out * f * k]);
      const spot = tries.find(([e, n]) => standable(e, n)) ?? tries[0];
      // Down from the view behind or overhead, the visitor looks level again (T-4118).
      landing = { e: spot[0], n: spot[1], bearing: s.heading, level: cam.view !== 'helm' };
    }
    cam.reset();
    if (why === 'gone') say(r.kind === 'train' ? `The ${r.word} runs on out of the city: you step down by the line` : `The ${r.word} goes no further: you step down`);
    else if (why === 'off') say(`Off the ${r.word}`);
    onBoard(false, r);
    return true;
  }

  const ride = {
    thing,
    get aboard() { return riding ? { id: riding.id, name: riding.name, word: riding.word, kind: riding.kind, seated: !!riding.last?.seated } : null; },
    /** T-4118: the camera aboard: 'helm' (the seat or the platform), 'chase' or 'overhead'. */
    get view() { return cam.view; },
    /** T-4118: the next view (V, the bar's view key); null unless aboard. */
    cycleView() { return riding ? cam.cycle() : null; },
    get target() { return target ? { id: target.car.id, name: target.car.name, kind: target.car.kind } : null; },
    /** The car Board would take now, with its pose and size (for a click on it). */
    targetCar: () => target?.car ?? null,
    /** The car the visitor rides is not in their own way (horse-railway-1871.js `visitor()`). */
    riding: (id) => !!riding && riding.id === id,
    leave,
    /**
     * Each frame, before the interact key reads its things: Board points at the nearest car
     * whose flank is within reach of the visitor on foot (e, n), or at the visitor's own
     * place while they ride (Get off).
     */
    aim(e, n, { onFoot = true } = {}) {
      if (riding) { const s = riding.last; thing.at = s ? [s.e, s.n] : [e, n]; return; }
      const lastId = target?.car?.id ?? null;
      target = null;
      if (onFoot) {
        let best = null;
        for (const source of list()) {
          let cars = [];
          try { cars = source.boardable(e, n, 40) ?? []; } catch { cars = []; }
          for (const car of cars) {
            const f = flankOf(car, e, n);
            if (f.d > BOARD_REACH_M) continue;
            // the car already offered keeps the offer while it is in reach, so the menu's
            // Board does not change its car under the visitor's finger as another comes by
            const d = car.id === lastId ? f.d - BOARD_REACH_M : f.d;
            if (!best || d < best.d) best = { source, car: { ...car, boardU: f.u }, f, d };
          }
        }
        if (best) { target = best; thing.name = best.car.name; thing.at = [best.f.e, best.f.n]; return; }
      }
      thing.at = null;
    },
    /** Aboard: the eye on the car's platform or seat this frame. True while it carries the visitor. */
    hold(walker, WALK) {
      const s = walker?.state;
      if (!s) return false;
      if (landing && !riding) {
        const l = landing; landing = null;
        if (!s.flying) walker.teleport({ local_e: l.e, local_n: l.n, yaw_deg: walker.bearingDeg, pitch_deg: l.level ? 0 : s.pitch * 180 / Math.PI });
        return false;
      }
      if (!riding) return false;
      if (s.flying) { leave('fly', { land: false }); return false; }
      let seat = null;
      try { seat = riding.source.seat(riding.id, { u: riding.u }); } catch { seat = null; }
      if (!seat || seat.end) { leave('gone'); return ride.hold(walker, WALK); }
      riding.last = seat;
      let bearing = null;
      if (riding.lastHeading !== null) {
        const turn = ((seat.heading - riding.lastHeading + 540) % 360) - 180;
        bearing = (walker.bearingDeg + turn + 360) % 360;
      }
      riding.lastHeading = seat.heading;
      // T-4118: the view picked (the seat's, behind, above), never under the street.
      const body = seat.body && [seat.body.e, seat.body.n].every(Number.isFinite) ? seat.body : { e: seat.e, n: seat.n, length: 8 };
      // The height the car runs at (a bridge deck, the street), never the ground under it: on a
      // bridge that is the river (Kevin, 2026-12-11).
      const g = Number.isFinite(body.y) ? body.y : groundAt(body.e, body.n);
      const street = riding.kind === 'horsecar' || riding.kind === 'omnibus';
      // Kevin, 2026-12-11, on a State Street car going back the way it came: "Behind" stood before the
      // team, looking back at the horse. The views from behind and above follow the way the car GOES
      // (`travel`), which on a double-ended car or a train backing is not the way it faces; standing,
      // the last way it went.
      if (Number.isFinite(seat.travel)) riding.travel = seat.travel;
      const way = Number.isFinite(riding.travel) ? riding.travel : seat.heading;
      const placed = cam.place({ e: seat.e, n: seat.n, y: seat.y + (WALK?.eyeHeight ?? 1.6) * (seat.seated ? 0.75 : 1) },
        { e: body.e, n: body.n, y: Number.isFinite(g) ? g : seat.y, bearing: way, length: body.length,
          upMax: street ? STREET_CHASE_UP_M : Infinity },
        { floor: groundAt, pitch: s.pitch });
      s.e = placed.e; s.n = placed.n; s.eyeY = placed.y;
      if (placed.pitch !== null) s.pitch = placed.pitch;
      s.groundY = s.eyeY - (WALK?.eyeHeight ?? 1.6);
      s.altitude = placed.above; s.stepEase = 0; s.bob = 0;
      if (bearing !== null) s.yaw = bearingToYawLocal(bearing);
      walker.apply();
      return true;
    },
    snapshot() { return { aboard: ride.aboard, target: ride.target, state: thing.state, at: thing.at }; },
  };
  return ride;
}

/** angles.js bearingToYaw, kept local so this module stays free of the renderer's imports in tests. */
function bearingToYawLocal(bearing) { return -bearing * Math.PI / 180; }

/** The word for a car of `kind` ('train', 'engine', 'horsecar', 'omnibus'). */
export const transitWord = (kind) => WORDS[kind] ?? 'car';
