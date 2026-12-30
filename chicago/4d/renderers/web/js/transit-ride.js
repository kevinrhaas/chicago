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
 *
 * T-4413 land (Kevin, 2026-12-18: "everything you could board or drive you should be able to do
 * both", "Or just ride if there is a captain also"): a source whose vehicle has a driver's place
 * answers `controls(id)` with the words for it ({ label: 'Take the wheel', back, seat }); aboard,
 * Take the wheel walks the eye to that place (`take(id)`; the source's `seat` is then the
 * driver's) and the movement keys or a phone's stick drive it (`drive(id, { throttle, steer },
 * dt)` -> { speed, held }). Hand back (or Get off, which first pulls up) gives it back to its own
 * driver (`give(id)`), who takes it on along its road and its time-table; nobody is left waiting.
 */
import { createDriveView } from './drive-view.js';
import { nearestStand } from './nearest-stand.js';
import { createRideWalk } from './ride-walk.js';
import { createBoardWay, sideKeys, toFrame, fromFrame, eyeTo, eyeOf, bearingTo } from './board-way.js';

/** How far above a horse car or an omnibus the view from behind stands at most (m): under the
 *  light strut between a swing bridge's bowstring trusses, 5.2 m over the deck on the lowest of the
 *  1871 bridges (generators/city_1871_emit.py bridge_dress), with room for the eye's near plane. */
export const STREET_CHASE_UP_M = 4.2;
/** How near a car's flank the visitor may be to step aboard (m). */
export const BOARD_REACH_M = 6;
/** A train faster than this cannot be boarded or left (m/s): a walking-pace crawl through the streets is fine. */
export const BOARD_MAX_M_S = 6;

/** Does the visitor's ray in car-local metres hit the moving car? Keep a
 * little slack for a moving target, but never let that padding swallow a
 * person's name, a figure or a document. An actual car in front still wins. */
export function boardUnderAim(car, origin, direction, found) {
  if (found?.kind === 'name') return false;
  const precise = ['figure', 'staged', 'extra', 'readable'].includes(found?.kind);
  const x = car.width / 2 + (precise ? 0 : 1.2);
  const z = car.length / 2 + (precise ? 0 : 1.5);
  let enter = 0, exit = precise ? Math.min(60, found.hit.distance) : 60;
  for (const [axis, min, max] of [['x', -x, x], ['y', precise ? 0 : -0.5, car.height + (precise ? 0 : 1)], ['z', -z, z]]) {
    const o = origin[axis], d = direction[axis];
    if (Math.abs(d) < 1e-9) { if (o < min || o > max) return false; continue; }
    let a = (min - o) / d, b = (max - o) / d;
    if (a > b) [a, b] = [b, a];
    enter = Math.max(enter, a); exit = Math.min(exit, b);
    if (enter > exit) return false;
  }
  return true;
}
/** Where the visitor is set down beside the car: this far out from its side (m). */
const STEP_OFF_M = 1.4;
/** Farther off or lower down than this (m) there is no step to walk: the visitor is put down there. */
const STEP_FAR_M = 12, STEP_DROP_M = 3.3;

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
export function createTransitRide({ sources, say = () => {}, standable = () => true, onBoard = () => {}, transfer = () => {}, t = (k) => k,
  groundAt = () => NaN, reducedMotion, now } = {}) {
  const list = () => (typeof sources === 'function' ? sources() : sources).filter(Boolean);
  const cam = createDriveView({ land: true, ...(reducedMotion ? { reducedMotion } : {}), ...(now ? { now } : {}) });
  // T-3553 (Kevin, 2026-12-11: "all of them should have a boarding and deboarding animation not just
  // flash jump"): the eye walks to the car's side, up its step onto the platform or the box, and
  // down again to where it is set down (board-way.js).
  const boardWay = createBoardWay({ ...(reducedMotion ? { reducedMotion } : {}), ...(now ? { now } : {}) });
  let riding = null;     // { source, id, name, word, lastHeading, last, travel, stepOn }
  let landing = null;    // where to set the walker down, the frame after
  let stepping = null;   // getting off: { seat, spot, level, begun } while the eye steps down
  let target = null;     // the car Board would take now: { source, car }
  // T-4413 land: the hand on the controls, from the movement keys or a phone's stick
  const control = { throttle: 0, steer: 0, fast: false };
  // Kevin, 2026-12-25: on their feet about the car (ride-walk.js), where the source gives its floor (`room(id)`)
  const afoot = createRideWalk({ instant: () => !boardWay.moves });
  const roomOf = () => { try { return riding?.source.room?.(riding.id) ?? null; } catch { return null; } };
  let driveInfo = null;  // the source's last answer while driving: { speed, held }

  const boardAction = (upper) => ({
    id: upper ? 'board-upper' : 'board', iconName: 'enter',
    get label() {
      const verb = target?.car?.waiting ? 'Wait and board' : 'Board';
      return target?.car?.upperDeck ? verb + (upper ? ' · Upper deck' : ' · Lower deck')
        : verb + ' the ' + (target?.car?.word ?? 'train');
    },
    get to() { return riding ? 'on' : 'off'; }, said: '',
    refuse: () => {
      if (!target) return 'Nothing to board here';
      if (target.car.closed) return target.car.closed;
      if (target.car.kind === 'train' && target.car.speed > BOARD_MAX_M_S) return 'Too fast to board: wait for it to slow';
      return null;
    },
    // T-3553: the step lasts while the eye walks on (at once under reduced motion)
    steps: [{ label: 'Stepping aboard', run: (t) => { if (t === 0) start(upper); }, until: () => !ride.stepping, timeout: 6 }],
  });
  const board = boardAction(false), upstairs = boardAction(true);
  // A fair passenger can signal at any time, but may only step onto
  // a designated landing. The request stays with this particular car.
  const request = {
    id: 'alight', iconName: 'back', to: 'on', said: '',
    get label() { return riding?.requested ? 'Cancel stop' : 'Get off at next stop'; },
    steps: [{seconds:0,run(t) {
      if (t !== 0 || !riding) return;
      riding.requested = !riding.requested;
      // T-4407: from the Moving Sidewalk's benches that is by way of its slow platform
      if (riding.source.toAlight?.(riding.id, riding.requested)) toSeat(true);
      say(riding.requested ? 'Getting off at the next stop' : 'Staying aboard');
    }}],
  };
  // Kevin, 2026-12-25: "you should always be able to exit driving or riding and if you cant have
  // normal dismebark animation, then land someone on the nearest walkable shore area". Between
  // stops, over water, up on a viaduct or a cable: off now, onto the nearest ground there is.
  const offNow = {
    id: 'off-now', label: 'Get off now', iconName: 'back', to: 'off', said: '',
    steps: [{ label: 'Stepping down', run: (t) => { if (t === 0) leave('here'); }, until: () => !ride.stepping, timeout: 6 }],
  };
  const alight = {
    id: 'alight', label: 'Get off', iconName: 'back', to: 'off', said: '',
    steps: [{ label: 'Stepping down', run: (t) => { if (t === 0) leave('off'); }, until: () => !ride.stepping, timeout: 6 }],
  };
  // T-4413 land: take the driver's place, hand it back, and get off from it (pulled up first)
  const offerOf = () => {
    if (!riding) return null;
    try { return riding.source.controls?.(riding.id) ?? null; } catch { return null; }
  };
  const takeControls = {
    id: 'drive', iconName: 'enter', to: 'on', said: '',
    get label() { return riding?.offer?.label ?? offerOf()?.label ?? 'Take the controls'; },
    refuse: () => (!riding ? 'Not aboard' : riding.driving ? null : offerOf() ? null : 'No driver\'s place here'),
    steps: [{ seconds: 0, run(t) { if (t === 0) takeWheel(); } }],
  };
  const handBack = {
    id: 'hand-back', iconName: 'back', to: 'on', said: '',
    get label() { return riding?.offer?.back ?? 'Hand back'; },
    steps: [{ seconds: 0, run(t) { if (t === 0) askBack(); } }],
  };
  // Kevin, 2026-12-25: walked off their seat, back to it
  const sitDown = {
    id: 'sit', iconName: 'back', to: 'on', said: '',
    get label() { return riding?.wasSeated === false ? 'Back to your place' : 'Sit down again'; },
    steps: [{ seconds: 0, run(t) { if (t === 0) toSeat(); } }],
  };
  // T-4407: from one moving strip to the other (the Moving Sidewalk), the eye stepping over
  const crossing = () => { try { return (!boardWay.active && !riding?.stepOn && riding?.source.across?.(riding.id)) || null; } catch { return null; } };
  const stepAcross = {
    id: 'step-across', iconName: 'enter', to: 'on', said: '',
    get label() { return crossing()?.label ?? 'Step across'; },
    refuse: () => (crossing() ? null : 'Not now'),
    steps: [{ seconds: 0, run(t) {
      const words = t === 0 && riding && !riding.requested ? crossing() : null;
      if (words && riding.source.cross(riding.id)) { toSeat(true); say(words.said); }
    } }],
  };
  function toSeat(moved = false) {
    if (!riding || !(afoot.walking || moved)) return false;
    afoot.stop();
    riding.reseat = true; riding.lastHeading = null;
    return true;
  }
  const standing = () => !riding?.driving || Math.abs(driveInfo?.speed ?? 0) < 0.05;
  const alightDriving = {
    id: 'alight', label: 'Get off', iconName: 'back', to: 'off', said: '',
    steps: [
      { label: 'Pulling up', run(t) { if (t === 0 && riding) riding.braking = true; }, until: standing, timeout: 60 },
      { label: 'Stepping down', run(t) { if (t === 0) leave('here'); }, until: () => !ride.stepping, timeout: 6 },
    ],
  };
  const thing = { id: 'transit:board', name: 'Train', kind: 'transit', states: ['off', 'on'], state: 'off',
    at: null, reach: BOARD_REACH_M + 1.5, actions: {
      get off() { return target?.car?.upperDeck ? [board, upstairs] : [board]; },
      get on() {
        if (riding?.driving) return [alightDriving, handBack];
        const first = riding?.kind === 'fair' && !riding.last?.stop ? [request, offNow] : [alight];
        // (T-4407: no place of their own to go back to on a ship's open decks: `roams`)
        const more = afoot.walking && !riding?.seat?.roams ? [...first, sitDown] : [...first];
        if (riding && !riding.requested && crossing()) more.push(stepAcross);
        return offerOf() ? [...more, takeControls] : more;
      }
    } };

  /** T-4413 land: into the driver's place (the eye walks there from the seat). */
  function takeWheel() {
    if (!riding || riding.driving) return false;
    const offer = offerOf();
    let ok = false;
    try { ok = !!offer && riding.source.take?.(riding.id) !== false; } catch { ok = false; }
    if (!ok) { say('The driver keeps the controls'); return false; }
    afoot.stop();
    riding.driving = true; riding.offer = offer; riding.requested = false; riding.braking = false; riding.easing = false;
    riding.reseat = true; riding.lastHeading = null;
    control.throttle = 0; control.steer = 0; driveInfo = { speed: riding.last?.speed ?? 0, held: null };
    say(offer.said ?? 'You have the controls');
    return true;
  }
  /** The controls asked back: at more than its driver's own pace, it is slowed to that first (`over`). */
  function askBack() {
    if (!riding?.driving) return false;
    if (!driveInfo?.over) return giveBack(true);
    riding.easing = true;
    return true;
  }
  /** Back to the passenger's place; the source's own driver takes it on (`walk`: the eye walks back). */
  function giveBack(walk = false) {
    if (!riding?.driving) return false;
    try { riding.source.give?.(riding.id); } catch { /* its driver takes it whatever */ }
    riding.driving = false; riding.braking = false; driveInfo = null;
    riding.reseat = walk; riding.lastHeading = null;
    if (walk) say(riding.offer?.gave ?? 'The driver takes it on');
    return true;
  }

  function start(upper) {
    if (!target) return false;
    const { source } = target;
    const car = source.prepare ? source.prepare(target.car, {upper}) : target.car;
    if (!car) { say('No departure available here'); return false; }
    // T-4407: a ship with her gangway out (`gangway`: world places, [{ e, n, y }], wharf to doorway): the
    // eye walks up it, and only the stair inside her is passed over
    const gangway = boardWay.moves && !!car.gangway;
    if (boardWay.moves && ((car.transfer && !gangway) || target.car.waiting)) transfer();
    riding = { source, id: car.id, name: car.name, word: car.word, kind: car.kind, lastHeading: null, last: null, u: car.boardU ?? null, travel: null, stepOn: boardWay.moves && (gangway || !car.transfer), gangway };
    if (car.kind === 'fair') {
      riding.last = source.seat(car.id);
      riding.held = true;
      riding.faceSeat = !riding.stepOn;
    }
    stepping = null; landing = null; boardWay.cancel(); afoot.stop();
    thing.state = 'on'; thing.name = car.name;
    say(`Aboard the ${car.name}`);
    onBoard(true, riding);
    return true;
  }
  /** Down beside the car. `why`: 'off' (asked), 'here' (asked, wherever it is), 'gone' (the car left), 'travel', 'fly'. */
  function leave(why = 'off', { land = true } = {}) {
    // Travel can begin partway through stepping down. Release the vehicle
    // and forget the pending landing before it can undo the new arrival.
    if (!land && (stepping || landing)) {
      stepping?.rider.source.release?.(stepping.rider.id);
      stepping = landing = null;
      boardWay.cancel();
      return true;
    }
    if (!riding) return false;
    // (walked about it, they get off from where they stand)
    if (why === 'here' && !afoot.walking) { try { riding.last = riding.source.seat(riding.id) ?? riding.last; } catch { /* where it last was */ } }
    // T-4413 land: the visitor's hand comes off the controls first
    if (riding.driving) giveBack(false);
    if (why === 'off' && riding.kind === 'fair' && !riding.last?.stop) {
      riding.requested = true;
      return false;
    }
    const r = riding; riding = null;
    afoot.stop();
    thing.state = 'off';
    const s = r.last;
    if (land && s) {
      // the side away from the track's middle first (the right of the way it goes), then the other
      const h = s.heading * Math.PI / 180, re = Math.cos(h), rn = -Math.sin(h);
      const out = (s.halfWidth ?? 1.2) + STEP_OFF_M;
      const tries = [];
      for (const k of [1, -1]) for (const f of [1, 1.6, 2.4]) tries.push([s.e + re * out * f * k, s.n + rn * out * f * k]);
      const platform = r.kind === 'fair' && s.stop;
      // beside it, else the nearest ground a visitor can stand on, however far (nearest-stand.js); up on
      // a viaduct or a cable, that is the ground, and there is no step down to walk
      // (T-4407: a ride that knows its own way off gives the place: `aside`, { e, n, y })
      const beside = platform ? null : s.aside ? [s.aside.e, s.aside.n] : tries.find(([e, n]) => standable(e, n));
      const near = platform || beside ? null : nearestStand(s.e, s.n, standable);
      const spot = platform ? [platform.e, platform.n] : beside ?? (near ? [near.e, near.n] : tries[0]);
      const drop = platform ? 0 : s.y - (s.aside?.y ?? groundAt(spot[0], spot[1]));
      const walked = !(near?.d > STEP_FAR_M) && !(drop > STEP_DROP_M) && !(s.speed > BOARD_MAX_M_S);
      if (!walked && near?.d > STEP_FAR_M) r.ashore = true;
      // Down from the view behind or overhead, the visitor looks level again (T-4118).
      landing = { e: spot[0], n: spot[1], platformY:platform?.y, bearing: s.heading, level: cam.view !== 'helm' };
      // T-3553: and first the eye steps down off the car to that spot (hold).
      const down = platform && s.gangway && boardWay.moves ? s.gangway : null;   // T-4407: by her gangway
      if (boardWay.moves && (s.transfer || !walked)) transfer();
      if (boardWay.moves && (down || !(s.transfer || !walked))) {
        stepping = { gangway: down, seat: s, spot, from: r.eye ?? null, begun: false, rider:r };
        if (platform) r.source.hold(r.id,true);
      }
    }
    if (!stepping) r.source.release?.(r.id);
    boardWay.cancel();
    cam.reset();
    if (why === 'gone') say(r.kind === 'train' ? `The ${r.word} runs on out of the city: you step down by the line` : `The ${r.word} goes no further: you step down`);
    else if (why === 'off' || why === 'here') say(r.ashore ? `Off the ${r.word}, on the nearest ground` : `Off the ${r.word}`);
    onBoard(false, r);
    return true;
  }

  /** T-3553: the car's frame at the place the eye stands aboard, and that eye. */
  const frameOf = (seat) => ({ e: seat.e, n: seat.n, y: seat.y, bearing: (riding ?? stepping?.rider)?.kind === 'fair' ? (seat.travel ?? seat.heading) : seat.heading });
  const seatEyeOf = (seat, eyeH) => ({ e: seat.e, n: seat.n, y: seat.y + eyeH * (seat.seated ? 0.75 : 1) });
  /** The way up the car's side nearer `r` (the visitor's place across the frame): its ground, its
   *  treads, its floor; the rise from what the ground there is (the floor's own height when unread). */
  function stepKeys(seat, fr, r) {
    const body = seat.body && Number.isFinite(seat.body.e) ? seat.body : { e: seat.e, n: seat.n };
    const centreR = toFrame(fr, body.e, body.n).r, half = seat.halfWidth ?? 1.2;
    const side = r - centreR >= 0 ? 1 : -1;
    const foot = toFrame(fr, seat.e, seat.n);
    const out = fromFrame(fr, centreR + side * (half + 0.6), foot.f);
    const g = groundAt(out.e, out.n);
    const rise = clampN(Number.isFinite(g) ? seat.y - g : 0.7, 0, 3.2);
    return sideKeys({ centreR, halfWidth: half, side, rise });
  }

  const ride = {
    thing,
    get aboard() { return riding ? { id: riding.id, name: riding.name, word: riding.word, kind: riding.kind, seated: !!riding.last?.seated, driving: !!riding.driving } : null; },
    /** T-4413 land: true while the visitor has the controls; `drive` its words and its speed. */
    get driving() { return !!riding?.driving; },
    get drive() { return riding?.driving ? { ...(riding.offer ?? {}), speed: driveInfo?.speed ?? 0, held: driveInfo?.held ?? null } : null; },
    /** T-4413 land: the words for the driver's place this ride offers (null: none, or not aboard). */
    get controls() { return riding && !riding.driving ? offerOf() : null; },
    takeControls: () => takeWheel(),
    handBack: () => askBack(),
    /**
     * T-4413 land: before the walk, the movement keys (or a phone's stick) on the controls: forward
     * opens up, back brakes (and from a stand backs, where the vehicle can), sideways steers. The
     * intent is used up, so the walk under the seat does nothing. True while driving.
     */
    steer(intent, dt, bearing = 0) {
      if (riding && !riding.driving) {
        // Kevin, 2026-12-25: a passenger's movement keys walk them about the car
        if (boardWay.active || riding.stepOn || riding.reseat || cam.view !== 'helm' || !riding.seat) return false;
        const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
        const walked = afoot.step(intent, step, { room: roomOf(), seat: riding.seat, bearing });
        // T-4407: over the joint between the Moving Sidewalk's strips, or along the slow one
        const over = walked ? riding.source.walkOver?.(riding.id, afoot.place) : null;
        if (over?.from && over.to) afoot.cross(over.from, over.to);
        if (walked && intent) { intent.forward = 0; intent.strafe = 0; intent.rise = 0; intent.sprint = false; }
        return walked;
      }
      if (!riding?.driving) return false;
      const c1 = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
      control.throttle = riding.braking || riding.easing ? -1 : c1(intent?.forward);
      control.steer = riding.braking ? 0 : c1(intent?.strafe);
      control.fast = !!intent?.sprint;
      control.noBack = !!(riding.braking || riding.easing);   // pulling up to get off: never on into backing
      if (intent) { intent.forward = 0; intent.strafe = 0; intent.rise = 0; intent.sprint = false; }
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      try { driveInfo = riding.source.drive?.(riding.id, control, step) ?? driveInfo; } catch { /* the vehicle stands */ }
      if (riding.easing && !riding.braking && !driveInfo?.over) giveBack(true);
      return true;
    },
    /** Kevin, 2026-12-25: true while the visitor is on their feet about the car. */
    get walking() { return afoot.walking; },
    /** True where there is a floor to walk about aboard. */
    get walkable() { return !!riding && !riding.driving && !!roomOf()?.floors?.length; },
    sitDown: () => toSeat(),
    /** T-4407: the step to the Moving Sidewalk's other platform: its words now (null: none here). */
    get across() { return riding ? crossing()?.label ?? null : null; },
    /** T-3553: true while the eye walks on (to the step, up, onto the platform or the box) or steps down. */
    get stepping() { return !!(riding?.stepOn || stepping || boardWay.active); },
    /** T-4118: the camera aboard: 'helm' (the seat or the platform), 'chase' or 'overhead'. */
    get view() { return cam.view; },
    get landingStop() {
      const s = (riding ?? stepping?.rider)?.last;
      return s?.stop ?? s?.nextStop;
    },
    /** True while Get off now is offered beside Get off at next stop (a fair ride between its stops). */
    get offNow() { return riding?.kind === 'fair' && !riding.driving && !riding.last?.stop; },
    get stopInfo() {
      if (riding?.kind !== 'fair') return null;
      const s = riding.last;
      const next = s?.nextStop?.name;
      return {
        note: s?.stop?.name ?? (next ? 'Next · ' + next : 'In motion'),
        button: thing.actions.on[0].label,
      };
    },
    /**
     * T-4407: already aboard and now a passenger, with no step on: the visitor handed a launch's
     * wheel back to her pilot (launch-circuit-1893.js). `source.seatAboard(car)` takes the car. `at`
     * { r, f, h }: they stay on their feet there, on a floor they can walk.
     */
    seatAboard(source, car, at = null) {
      if (riding || !source?.seatAboard) return false;
      const c = source.seatAboard(car);
      if (!c) return false;
      riding = { source, id: c.id, name: c.name, word: c.word, kind: c.kind, lastHeading: null, last: source.seat(c.id), u: null, travel: null,
        stepOn: false, held: true, faceSeat: false };
      stepping = null; landing = null; boardWay.cancel(); afoot.stop();
      const room = at ? roomOf() : null;
      if (room) afoot.stand(room, at);
      thing.state = 'on'; thing.name = c.name;
      onBoard(true, riding);
      return true;
    },
    /** T-4118: the next view (V, the bar's view key); null unless aboard. */
    cycleView() { return riding ? cam.cycle() : null; },
    get target() { return target ? { id: target.car.id, name: target.car.name, kind: target.car.kind } : null; },
    /** The car Board would take now, with its pose and size (for a click on it). */
    targetCar: () => target?.car?.hit ?? target?.car ?? null,
    /** The car the visitor rides is not in their own way (horse-railway-1871.js `visitor()`). */
    riding: (id) => !!riding && riding.id === id,
    leave,
    /**
     * Each frame, before the interact key reads its things: Board points at the nearest car
     * whose flank is within reach of the visitor on foot (e, n), or at the visitor's own
     * place while they ride (Get off).
     */
    aim(e, n, { onFoot = true, groundY } = {}) {
      if (riding) { const s = riding.last; thing.at = s ? [s.e, s.n] : [e, n]; return; }
      if (stepping) { target = null; thing.at = null; return; }
      const lastId = target?.car?.id ?? null;
      target = null;
      if (onFoot) {
        let best = null;
        for (const source of list()) {
          let cars = [];
          try { cars = source.boardable(e, n, 40, groundY) ?? []; } catch { cars = []; }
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
      if (stepping && !riding) {
        // T-3553: off the car: from the eye where it is, down the step to the spot beside it.
        const st = stepping, seat = st.seat;
        if (!st.begun) {
          st.begun = true;
          const fr = frameOf(seat), lf = toFrame(fr, st.spot[0], st.spot[1]);
          const ground = (e, n) => walker.surfaceAt?.(e, n) ?? groundAt(e, n);
          const g = ground(st.spot[0], st.spot[1]);
          const eyeH = WALK?.eyeHeight ?? 1.6;
          // from the eye as the ride last placed it: between the ask and this frame the walker may
          // already have dropped it to the street
          const here = eyeOf(walker);
          if (st.gangway) {
            const way = [...st.gangway].reverse().map((p) => ({ e: p.e, n: p.n, y: p.y + eyeH })), top = way[0];
            boardWay.begin({ dir: 'off', from: { ...top, bearing: bearingTo(top.e, top.n, st.spot[0], st.spot[1]), pitch: 0 }, follow: false, eyeH, ground,
              nodes: [...way.slice(1), { e: st.spot[0], n: st.spot[1], y: g + eyeH, bearing: bearingTo(top.e, top.n, st.spot[0], st.spot[1]) }] });
          } else boardWay.begin({ dir: 'off', from: st.from && here ? { ...here, ...st.from } : here, frame: fr, follow: false, eyeH, ground,
            nodes: [...stepKeys(seat, fr, lf.r).reverse(), { e: st.spot[0], n: st.spot[1], y: (Number.isFinite(g) ? g : seat.y - 0.7) + eyeH, bearing: bearingTo(st.spot[0], st.spot[1], seat.e, seat.n) }] });
        }
        const p = boardWay.place(null, null);
        if (p) { eyeTo(walker, p, WALK?.eyeHeight ?? 1.6); if (!p.done) return true; }
        st.rider.source.release?.(st.rider.id);
        stepping = null;
      }
      if (landing && !riding) {
        const l = landing; landing = null;
        if (!s.flying) walker.teleport({ local_e: l.e, local_n: l.n, platformY:l.platformY, yaw_deg: walker.bearingDeg, pitch_deg: l.level ? 0 : s.pitch * 180 / Math.PI });
        return false;
      }
      if (!riding) return false;
      if (s.flying) { leave('fly', { land: false }); return false; }
      let seat = null;
      try { seat = riding.source.seat(riding.id, { u: riding.u }); } catch { seat = null; }
      if (!seat || seat.end) { leave('gone'); return ride.hold(walker, WALK); }
      riding.seat = seat; riding.wasSeated = !!seat.seated;
      if (afoot.walking) seat = afoot.seatOf(seat, roomOf(), WALK?.eyeHeight ?? 1.6);
      riding.last = seat;
      if (riding.requested && seat.stop) {
        leave('off');
        return ride.hold(walker,WALK);
      }
      // The bus and rocket seats face out to the side. In the exterior
      // views the eye is behind the car and looks along the running line.
      const fair = riding.kind === 'fair';
      const heading = fair && cam.view !== 'helm' ? seat.travel ?? seat.heading : seat.heading;
      let bearing = null;
      if (riding.faceSeat || (fair && riding.view && riding.view !== cam.view)) {
        bearing = heading;
        if (riding.faceSeat) s.pitch = 0;
        riding.faceSeat = false;
      } else if (riding.lastHeading !== null) {
        const turn = ((heading - riding.lastHeading + 540) % 360) - 180;
        bearing = (walker.bearingDeg + turn + 360) % 360;
      }
      const changingView = riding.view !== cam.view;
      riding.view = cam.view;
      riding.lastHeading = heading;
      // T-3553: getting on, the eye walks from where it stood to the car's side, up its step and onto
      // the platform or the box, keeping pace with the car if it still rolls.
      if (riding.stepOn) {
        riding.stepOn = false;
        const eyeH = WALK?.eyeHeight ?? 1.6, fr = frameOf(seat), from = eyeOf(walker);
        // standing on an end platform, the eye ends looking out over that end (on the back platform
        // that is behind the car, never into its end wall); a seat amidships faces the way it heads
        const mid = seat.body && [seat.body.e, seat.body.n].every(Number.isFinite) ? seat.body : null;
        const outward = riding.kind !== 'fair' && mid && Math.hypot(seat.e - mid.e, seat.n - mid.n) > 1 ? bearingTo(mid.e, mid.n, seat.e, seat.n) : seat.heading;
        if (from && riding.gangway) {
          const way = (seat.gangway ?? []).map((p) => ({ e: p.e, n: p.n, y: p.y + eyeH }));
          boardWay.begin({ dir: 'on', from, frame: fr, eyeH, follow: false, ground: (e, n) => walker.surfaceAt?.(e, n) ?? groundAt(e, n), nodes: way });
        } else if (from) boardWay.begin({ dir: 'on', from, frame: fr, seatEye: seatEyeOf(seat, eyeH), endBearing: outward, eyeH,
          ground: (e, n) => walker.surfaceAt?.(e, n) ?? groundAt(e, n), nodes: [...stepKeys(seat, fr, toFrame(fr, from.e, from.n).r), 'seat'] });
      }
      // T-4413 land: to the driver's place and back, the eye walks across the vehicle (from the
      // seat's own view; from behind or above, the view just goes on)
      if (riding.reseat) {
        riding.reseat = false;
        // T-4430: a place that asks the eye to look somewhere (`look`, degrees: pushing a rolling
        // chair, down over it) sets the pitch on taking it, and handing it back levels it again
        const look = Number.isFinite(seat.look) ? seat.look * Math.PI / 180 : null;
        const eyeH = WALK?.eyeHeight ?? 1.6, from = eyeOf(walker);
        const walked = !!from && cam.view === 'helm' && boardWay.begin({ dir: 'on', from, frame: frameOf(seat), seatEye: seatEyeOf(seat, eyeH),
          endBearing: seat.heading, endPitch: look ?? 0, eyeH, ground: (e, n) => walker.surfaceAt?.(e, n) ?? groundAt(e, n), nodes: ['seat'] });
        if (look !== null) { riding.looked = true; if (!walked) s.pitch = look; }
        if (!walked) { bearing = heading; riding.lastHeading = heading; }
      }
      if (riding.looked && !Number.isFinite(seat.look)) { s.pitch = 0; riding.looked = false; }
      if (boardWay.active) {
        const p = boardWay.place(frameOf(seat), seatEyeOf(seat, WALK?.eyeHeight ?? 1.6));
        if (p) {
          eyeTo(walker, p, WALK?.eyeHeight ?? 1.6); riding.eye = { e: p.e, n: p.n, y: p.y };
          // T-4407: in at her door; up her stair, and out on deck facing the way she heads
          if (p.done && riding.gangway) { riding.gangway = false; riding.faceSeat = true; transfer(); }
          return true;
        }
      }
      if (riding.held) {
        riding.source.hold(riding.id,false);
        riding.held = false;
      }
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
      // A little to the side, so a long roof does not hide the windows,
      // wheels and wire. Keep the overhead view aligned with the line.
      const chaseAngle = fair && body.length >= 6 ? 24 : 0;
      const placed = cam.place({ e: seat.e, n: seat.n, y: seat.y + (WALK?.eyeHeight ?? 1.6) * (seat.seated ? 0.75 : 1) },
        { e: body.e, n: body.n, y: Number.isFinite(g) ? g : seat.y, bearing: way, length: body.length,
          upMax: street ? STREET_CHASE_UP_M : Infinity },
        { floor: groundAt, pitch: s.pitch, chaseAngle });
      // On tight bends the trailing eye rounds the curve more slowly
      // than the car. Use that same bearing while preserving manual pan.
      if (fair && cam.view !== 'helm') {
        const angle = cam.followBearing + (cam.view === 'chase' ? chaseAngle : 0);
        const previous = riding.exteriorHeading;
        const turn = ((angle - (previous ?? angle) + 540) % 360) - 180;
        bearing = changingView || previous == null ? angle : walker.bearingDeg + turn;
        riding.exteriorHeading = angle;
      }
      s.e = placed.e; s.n = placed.n; s.eyeY = placed.y;
      if (placed.pitch !== null) s.pitch = placed.pitch;
      s.groundY = s.eyeY - (WALK?.eyeHeight ?? 1.6);
      s.altitude = placed.above; s.stepEase = 0; s.bob = 0;
      if (bearing !== null) s.yaw = bearingToYawLocal(bearing);
      // Pitch and bank belong to the passenger frame, not to the
      // visitor's look controls. Never carry them onto the landing.
      if (riding.kind === 'fair' && cam.view === 'helm' && boardWay.moves) {
        walker.apply((seat.pitch ?? 0)*Math.PI/180, -(seat.roll ?? 0)*Math.PI/180);
      } else walker.apply();
      riding.eye = { e: s.e, n: s.n, y: s.eyeY };
      return true;
    },
    snapshot() { return { aboard: ride.aboard, target: ride.target, state: thing.state, at: thing.at }; },
  };
  return ride;
}

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
/** angles.js bearingToYaw, kept local so this module stays free of the renderer's imports in tests. */
function bearingToYawLocal(bearing) { return -bearing * Math.PI / 180; }

/** The word for a car of `kind` ('train', 'engine', 'horsecar', 'omnibus'). */
export const transitWord = (kind) => WORDS[kind] ?? 'car';
