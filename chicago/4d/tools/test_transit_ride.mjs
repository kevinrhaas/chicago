#!/usr/bin/env node
// T-3978 (Kevin, 2026-12-03: "impossible to board trains in 1871 because they are moving ... you
// never get a board oppy", and the omnibus likewise): renderers/web/js/transit-ride.js with fake
// cars. Board follows the nearest moving car within reach of its flank; aboard, the eye rides its
// seat and turns with it; Get off sets the visitor down beside it; a car that leaves takes nobody
// with it; a fast train is neither boarded nor left.
import assert from 'node:assert/strict';
import { createInteractions } from '../renderers/web/js/interact.js';
import { createNearbyMenu, nearbyBoarding, NEARBY_CLOSES } from '../renderers/web/js/nearby-menu.js';
import { createTransitRide, boardUnderAim, flankOf, BOARD_REACH_M, BOARD_MAX_M_S, STREET_CHASE_UP_M } from '../renderers/web/js/transit-ride.js';

const checks = [];
const check = (name, fn) => { fn(); checks.push(name); };

/** A car running north along e = 0 at `speed`; its seat on its back platform. */
function fakeLine({ kind = 'omnibus', speed = 2.5, length = 5, width = 2 } = {}) {
  const car = { id: `${kind}:1`, kind, word: kind === 'train' ? 'train' : kind, name: `The ${kind}`, e: 0, n: 0, y: 0, height: 2.5,
    yaw: Math.PI, length, width, speed };   // yaw π: forward (sin π, -cos π) = (0, 1), north
  let gone = false, end = false;
  return {
    car,
    step(dt) { car.n += car.speed * dt; },
    leave() { gone = true; },
    runOut() { end = true; },
    boardable: (e, n, r) => (gone || Math.hypot(car.e - e, car.n - n) > r + length ? [] : [{ ...car }]),
    seat: (id) => (gone || id !== car.id ? null : { e: car.e + 0.3, n: car.n - length / 2, y: car.y + 0.7, heading: 0, speed: car.speed, halfWidth: width / 2, end }),
  };
}
function fakeWalker(e, n) {
  const state = { e, n, eyeY: 1.6, groundY: 0, pitch: 0, yaw: 0, flying: false, altitude: 0 };
  return { state, bearingDeg: 0, apply() {}, teleport({ local_e, local_n, pitch_deg }) {
    state.e = local_e; state.n = local_n; if (Number.isFinite(pitch_deg)) state.pitch = pitch_deg * Math.PI / 180;
  } };
}

check('a car\'s flank is measured from its side, wherever along it the visitor stands', () => {
  const car = { e: 0, n: 0, yaw: Math.PI, length: 16, width: 3 };
  assert.ok(Math.abs(flankOf(car, 4, 6).d - 2.5) < 1e-9, 'beside the car, 2.5 m off its 1.5 m half-width');
  assert.ok(flankOf(car, 4, 6).u > 5, 'toward its front end');
  assert.ok(flankOf(car, 0, 30).d > 20, 'far past its end is out of reach');
});

check('a passenger or document in front wins the same ray, with slack only for a moving car', () => {
  const { car } = fakeLine();
  const aim = (found, z = 0) => boardUnderAim(car, { x: 5, y: 1.5, z }, { x: -1, y: 0, z: 0 }, found);
  assert.equal(aim(null), true);
  assert.equal(aim({ kind: 'name', hit: { depth: 2 } }), false);
  for (const kind of ['figure', 'staged', 'extra', 'readable']) {
    assert.equal(aim({ kind, hit: { distance: 3.9 } }), false, kind + ' in front');
    assert.equal(aim({ kind, hit: { distance: 4.1 } }), true, kind + ' behind the car');
    assert.equal(aim({ kind, hit: { distance: 8 } }, 3), false, kind + ' beyond the car’s end');
  }
  assert.equal(aim(null, 3), true, 'a moving car keeps its margin');
  assert.equal(aim(null, 5), false, 'a miss beyond the margin');
});

check('a stale Nearby row cannot face or board a replacement with the same label', () => {
  const first = fakeLine(), next = fakeLine();
  next.car.id = 'omnibus:2';
  next.car.name = 'Second omnibus';
  const ride = createTransitRide({ sources: [first, next] });
  const interactions = createInteractions();
  interactions.add(ride.thing);
  let faced = 0, left = 0;
  const menu = createNearbyMenu({
    targets() {
      if (!ride.target) return [];
      const [action] = interactions.actionsOf(ride.thing);
      return [nearbyBoarding({
        id: 'transit/' + action.id, title: action.label,
        live: () => ({ title: action.label }), aim: () => ride.thing.at,
        run: () => interactions.act(ride.thing, action.id).ok && NEARBY_CLOSES.has(action.id) ? 'close' : false,
      }, ride, () => menu.refreshTop())];
    },
    face: aim => { if (aim()) faced++; }, show() {}, origin() {}, leave: () => left++,
  });
  ride.aim(3, 0);
  menu.open();
  const [row] = menu.page.rows();
  assert.equal(row.detail, first.car.name);
  assert.ok(row.live());
  ride.aim(40, 0);
  assert.equal(row.live(), null, 'walking away withdraws the offer');
  first.leave();
  ride.aim(3, 0);
  assert.equal(row.live(), null);
  menu.choose(row);
  assert.equal(faced, 0);
  assert.equal(ride.aboard, null);
  assert.equal(left, 0);
  const [updated] = menu.page.rows();
  assert.equal(updated.title, row.title);
  assert.notEqual(updated.id, row.id);
  assert.equal(updated.detail, next.car.name);
  menu.choose(updated);
  interactions.update(0.1);
  assert.equal(ride.aboard.id, next.car.id);
  assert.equal(faced, 1);
  assert.equal(left, 1);
  assert.equal(menu.active, false);
  for (const key of ['board', 'board-upper', 'alight', 'off-now']) assert.equal(NEARBY_CLOSES.has(key), true, key);
});

check('Board follows a moving car and is offered while its flank is in reach, then not', () => {
  const line = fakeLine({ speed: 3 });
  const said = [];
  const ride = createTransitRide({ sources: [line], say: (s) => said.push(s) });
  const interactions = createInteractions();
  interactions.add(ride.thing);
  const at = { e: 3.5, n: 8 };
  let offered = 0, lost = 0;
  for (let k = 0; k < 40; k++) {
    line.step(0.25);
    ride.aim(at.e, at.n);
    const near = interactions.nearest(at.e, at.n, 0);
    if (near === ride.thing) offered++; else if (offered) lost++;
  }
  assert.ok(offered >= 4, `Board was offered for ${offered} frames as it went by`);
  assert.ok(lost > 0, 'and not once it had gone on');
  assert.equal(interactions.nearby(at.e, at.n, 0).includes(ride.thing), false, 'nothing in reach: nothing offered');
});

check('Board, ride (the eye on its seat, carried along), Get off beside it', () => {
  const line = fakeLine({ speed: 2 });
  let clock = 0;
  const ride = createTransitRide({ sources: [line], now: () => clock });
  const interactions = createInteractions();
  interactions.add(ride.thing);
  const walker = fakeWalker(2.5, 0);
  ride.aim(walker.state.e, walker.state.n);
  assert.equal(interactions.offer(ride.thing).label, 'Board the omnibus');
  assert.equal(interactions.act(ride.thing, 'board').ok, true);
  interactions.update(0.1);
  assert.equal(ride.aboard?.id, 'omnibus:1');
  for (let k = 0; k < 10; k++) { clock += 0.5; line.step(0.5); ride.aim(walker.state.e, walker.state.n); assert.equal(ride.hold(walker, { eyeHeight: 1.6 }), true); interactions.update(0.5); }
  assert.ok(Math.abs(walker.state.n - (line.car.n - 2.5)) < 1e-9, 'the eye is on the back platform as the car goes');
  assert.ok(Math.abs(walker.state.eyeY - (0.7 + 1.6)) < 1e-9, 'at a standing eye over its deck');
  assert.equal(interactions.offer(ride.thing).label, 'Get off');
  assert.equal(interactions.act(ride.thing, 'alight').ok, true);
  interactions.update(0.1);
  assert.equal(ride.aboard, null);
  for (let k = 0; k < 12 && ride.hold(walker, { eyeHeight: 1.6 }); k++) clock += 0.5;
  assert.ok(Math.abs(walker.state.e - line.car.e) > 1.5, 'set down beside it, clear of its side');
});

check('a car that leaves (out of service, out past the city) sets the visitor down, with a word', () => {
  for (const how of ['leave', 'runOut']) {
    const line = fakeLine({ kind: 'train', speed: 4 });
    const said = [];
    let clock = 0;
    const ride = createTransitRide({ sources: [line], say: (s) => said.push(s), now: () => clock });
    const interactions = createInteractions(); interactions.add(ride.thing);
    const walker = fakeWalker(3, 0);
    ride.aim(3, 0); interactions.act(ride.thing, 'board'); interactions.update(0.1);
    ride.hold(walker, { eyeHeight: 1.6 });
    clock += 5; ride.hold(walker, { eyeHeight: 1.6 });
    line[how]();
    // T-3553: the eye steps down off it (a moment), then the walk is the visitor's again
    assert.equal(ride.hold(walker, { eyeHeight: 1.6 }), true, 'stepping down');
    assert.equal(ride.aboard, null, how);
    clock += 5;
    assert.equal(ride.hold(walker, { eyeHeight: 1.6 }), false, 'down');
    assert.ok(said.at(-1).includes('step down'), said.at(-1));
  }
});

check('aboard, V steps the view: the platform, behind and above, overhead, never under the street; off, level and on the seat next time', () => {
  // T-4118 (Kevin, 2026-12-09: "anything you can get on and ride"). Reduced motion: each change at once.
  const line = fakeLine({ kind: 'horsecar', speed: 2 });
  const seat0 = line.seat;
  line.seat = (id) => { const s = seat0(id); return s && { ...s, body: { e: line.car.e, n: line.car.n, length: 5 } }; };
  const ride = createTransitRide({ sources: [line], reducedMotion: () => true, groundAt: (e, n) => (n < -5 ? 4 : 0) });
  const interactions = createInteractions(); interactions.add(ride.thing);
  const walker = fakeWalker(2.5, 0), W = { eyeHeight: 1.6 };
  assert.equal(ride.cycleView(), null, 'on foot, no view to step');
  ride.aim(2.5, 0); interactions.act(ride.thing, 'board'); interactions.update(0.1);
  ride.hold(walker, W);
  assert.equal(ride.view, 'helm');
  assert.equal(ride.aboard.seated, false, 'a horse car\'s back platform: standing');
  assert.ok(Math.abs(walker.state.eyeY - 2.3) < 1e-9 && walker.state.altitude === 0, 'on the platform first');
  assert.equal(ride.cycleView(), 'chase');
  ride.hold(walker, W);
  assert.ok(walker.state.n < line.car.n - 8 && walker.state.pitch < 0, `from behind the car: ${JSON.stringify(walker.state)}`);
  assert.ok(walker.state.eyeY >= 4 + 1.5, 'and never under the raised street behind it');
  assert.equal(ride.cycleView(), 'overhead');
  ride.hold(walker, W);
  assert.ok(walker.state.altitude >= 6 && walker.state.altitude <= 10.5 && walker.state.pitch < -1.0 /* T-4118: on land, under the street trees' crowns */, `from above: ${walker.state.eyeY}`);
  line.step(1); ride.hold(walker, W);
  assert.ok(Math.abs(walker.state.n - line.car.n) < 8, 'overhead, the eye goes along with the car');
  interactions.act(ride.thing, 'alight'); interactions.update(0.1);
  ride.hold(walker, W);
  assert.equal(walker.state.pitch, 0, 'off from above: looking level again');
  assert.equal(ride.view, 'helm', 'and the next ride starts on its seat');
});

check('over a bridge the view from behind hangs from the deck the car runs on, not the river under it, and passes under the trusses\' strut', () => {
  // Kevin, 2026-12-11, on a N. Clark St. horse car over the Clark Street bridge, Behind: "we crossed a
  // bridge and it got weird". The eye was hung from the ground under the car (the river) and sank
  // under the deck among the piers.
  const DECK = 3.27, RIVER = -3;
  for (const length of [6.88, 30]) {
    const line = fakeLine({ kind: 'horsecar', speed: 2.35 });
    line.car.y = DECK;
    const seat0 = line.seat;
    line.seat = (id) => { const s = seat0(id); return s && { ...s, body: { e: line.car.e, n: line.car.n, y: DECK, length } }; };
    const ride = createTransitRide({ sources: [line], reducedMotion: () => true, groundAt: () => RIVER });
    const interactions = createInteractions(); interactions.add(ride.thing);
    const walker = fakeWalker(2.5, 0), W = { eyeHeight: 1.6 };
    ride.aim(2.5, 0); interactions.act(ride.thing, 'board'); interactions.update(0.1);
    ride.hold(walker, W);
    ride.cycleView();
    for (let k = 0; k < 5; k++) { line.step(0.5); ride.hold(walker, W); }
    const over = walker.state.eyeY - DECK;
    assert.ok(over >= 3, `over the deck, not under it (${over.toFixed(2)} m over it)`);
    assert.ok(over <= STREET_CHASE_UP_M + 1e-9, `and under the strut between the trusses, 5.2 m over the lowest deck (${over.toFixed(2)} m)`);
    // looking down at the car, not at the river: the line of sight meets the deck's height near the car
    const back = line.car.n - walker.state.n, drop = over / Math.tan(-walker.state.pitch);
    assert.ok(Math.abs(drop - back) < back * 0.6, `looking at the car on the deck (meets the deck ${drop.toFixed(1)} m ahead, the car is ${back.toFixed(1)} m ahead)`);
  }
});

check('on a double-ended car the view from behind follows the way it goes, and swings round after the team at a line end', () => {
  // Kevin, 2026-12-11, State Street car: "since it goes back and forth there is no way to get the actual
  // behind view, so you should be able to know which way the car is going". The body faces north all day;
  // on its back leg it runs south, and "Behind" stood before the team looking back at the horse.
  let t = 0;
  const now = () => t;
  const line = fakeLine({ kind: 'horsecar', speed: 2.35 });
  let way = 180;   // going south, the body still facing north (heading 0)
  line.step = (dt) => { line.car.n += (way === 180 ? -1 : 1) * line.car.speed * dt; };
  const seat0 = line.seat;
  line.seat = (id) => { const s = seat0(id); return s && { ...s, heading: 0, travel: way, body: { e: line.car.e, n: line.car.n, y: 0, length: 6.88 } }; };
  const ride = createTransitRide({ sources: [line], reducedMotion: () => true, groundAt: () => 0, now });
  const interactions = createInteractions(); interactions.add(ride.thing);
  const walker = fakeWalker(2.5, 0), W = { eyeHeight: 1.6 };
  ride.aim(2.5, 0); interactions.act(ride.thing, 'board'); interactions.update(0.1);
  ride.hold(walker, W); ride.cycleView();
  for (let k = 0; k < 20; k++) { t += 0.1; line.step(0.1); ride.hold(walker, W); }
  assert.ok(walker.state.n > line.car.n + 8, `behind the way it goes (north of a car going south): eye n ${walker.state.n.toFixed(1)}, car n ${line.car.n.toFixed(1)}`);
  // the line's end: the team goes round, the car sets off north
  way = 0;
  const seen = [];
  for (let k = 0; k < 60; k++) { t += 0.05; line.step(0.05); ride.hold(walker, W); seen.push({ dn: walker.state.n - line.car.n, de: walker.state.e - line.car.e }); }
  assert.ok(seen[0].dn > 6, `the first frame after the turn still stands behind where it was going (no jump): ${seen[0].dn.toFixed(1)}`);
  assert.ok(seen.some((d) => Math.abs(d.dn) < 4 && Math.abs(d.de) > 6), 'it swings round beside the car rather than jumping through it');
  assert.ok(seen.at(-1).dn < -8, `and ends behind the car going north: ${seen.at(-1).dn.toFixed(1)}`);
});

check('T-3553: getting on, the eye walks to the car\'s side and up its step onto the platform; getting off, down the step beside it', () => {
  // Kevin, 2026-12-11: "all of them should have a boarding and deboarding animation not just flash jump and you are driving".
  let clock = 0;
  const line = fakeLine({ kind: 'horsecar', speed: 0 });
  const ride = createTransitRide({ sources: [line], now: () => clock, groundAt: () => 0 });
  const interactions = createInteractions(); interactions.add(ride.thing);
  const walker = fakeWalker(4, -1), W = { eyeHeight: 1.6 };
  walker.state.eyeY = 1.6;
  ride.aim(4, -1); interactions.act(ride.thing, 'board'); interactions.update(0.1);
  assert.equal(ride.stepping, true, 'the step is under way');
  const path = [];
  for (let k = 0; k < 60; k++) { ride.hold(walker, W); path.push({ e: walker.state.e, n: walker.state.n, y: walker.state.eyeY }); clock += 0.1; interactions.update(0.1); }
  assert.ok(Math.hypot(path[0].e - 4, path[0].n + 1) < 0.05, 'the first frame is where the visitor stood: no jump');
  const seatE = line.car.e + 0.3, seatN = line.car.n - line.car.length / 2;
  assert.ok(path.slice(1).every((p, i) => Math.hypot(p.e - path[i].e, p.n - path[i].n) < 0.6 && Math.abs(p.y - path[i].y) < 0.4), 'no frame jumps more than a stride');
  const atSide = path.findIndex((p) => p.e > 1.4 && p.e < 2 && Math.abs(p.y - 1.6) < 0.08);
  const upStep = path.findIndex((p) => p.y > 1.8 && p.y < 2.2);
  assert.ok(atSide >= 0 && upStep > atSide, `beside the car on the ground first, then up its step (${atSide}, ${upStep})`);
  assert.ok(Math.hypot(path.at(-1).e - seatE, path.at(-1).n - seatN) < 1e-6 && Math.abs(path.at(-1).y - 2.3) < 1e-6, 'and on the platform at the end');
  assert.equal(ride.stepping, false);
  interactions.act(ride.thing, 'alight'); interactions.update(0.1);
  const down = [];
  for (let k = 0; k < 60; k++) { const held = ride.hold(walker, W); down.push({ e: walker.state.e, y: walker.state.eyeY, held }); clock += 0.1; }
  assert.ok(down[0].held && Math.abs(down[0].y - 2.3) < 0.05, 'off: from the platform');
  assert.ok(down.some((p) => p.held && p.y > 1.7 && p.y < 2.2), 'down the step');
  const last = down.findLast((p) => p.held) ?? down[0];
  assert.ok(Math.abs(last.y - 1.6) < 0.1 && Math.abs(walker.state.e - line.car.e) > 1.5, 'to the ground beside it');
  assert.equal(down.at(-1).held, false, 'and the walk is theirs again');
});

check('a train faster than a crawl is not boarded, nor left; a horse car or an omnibus is, at its pace', () => {
  const fast = fakeLine({ kind: 'train', speed: BOARD_MAX_M_S + 4 });
  const ride = createTransitRide({ sources: [fast] });
  const interactions = createInteractions(); interactions.add(ride.thing);
  ride.aim(2.5, 0);
  const r = interactions.act(ride.thing, 'board');
  assert.equal(r.refused, true); assert.match(r.why, /Too fast/);
  const bus = fakeLine({ kind: 'omnibus', speed: BOARD_MAX_M_S + 4 });
  const ride2 = createTransitRide({ sources: [bus] });
  const i2 = createInteractions(); i2.add(ride2.thing);
  ride2.aim(2.5, 0);
  assert.equal(i2.act(ride2.thing, 'board').ok, true);
  assert.ok(BOARD_REACH_M >= 4, 'reach from the flank is forgiving');
});

check('Get off now, between the stops and over water: the visitor lands on the nearest ground that can be walked on', () => {
  // Kevin, 2026-12-25: "i wanted to leave a train and i could not at all because there was no shore so you should always
  // be able to exit driving or riding and if you cant have normal dismebark animation, then land someone on the nearest
  // walkable shore area". A fair ride over water; the only shore lies 60 m east.
  let clock = 0;
  const line = fakeLine({ kind: 'fair', speed: 6 });
  const seat0 = line.seat;
  let at = { name: 'A landing' };
  line.seat = (id) => { const s = seat0(id); return s && { ...s, stop: at, nextStop: { name: 'Another landing' } }; };
  line.car.y = 9; line.hold = () => {};
  const shore = (e) => e > 60;
  const ride = createTransitRide({ sources: [line], now: () => clock, standable: shore, groundAt: () => 0 });
  const interactions = createInteractions(); interactions.add(ride.thing);
  const walker = fakeWalker(2.5, 0), W = { eyeHeight: 1.6 };
  const tick = (dt) => { clock += dt; line.step(dt); ride.aim(walker.state.e, walker.state.n); const h = ride.hold(walker, W); interactions.update(dt); return h; };
  line.car.speed = 0;
  ride.aim(2.5, 0); assert.equal(interactions.act(ride.thing, 'board').ok, true);
  for (let k = 0; k < 60; k++) tick(0.1);
  assert.ok(ride.aboard, 'aboard');
  assert.equal(ride.offNow, false, 'standing at a stop, Get off is the way');
  at = null; line.car.speed = 6;
  for (let k = 0; k < 20; k++) tick(0.1);
  assert.equal(ride.offNow, true, 'between stops, off now is offered');
  assert.equal(interactions.act(ride.thing, 'off-now').ok, true, 'and never refused');
  for (let k = 0; k < 80; k++) tick(0.1);
  assert.equal(ride.aboard, null, 'off');
  assert.ok(shore(walker.state.e) && walker.state.e < 75, `on the shore, not in the water (e ${walker.state.e.toFixed(1)})`);
});

console.log(`test_transit_ride: ${checks.length} checks — ${checks.join('; ')}`);
