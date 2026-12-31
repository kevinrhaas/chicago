// SPDX-License-Identifier: GPL-3.0-or-later
// T-4489, T-4633. The riding show, restaged from the 1893 programme, photographs and posters.
// The programme (data/sources/wild_west_programme_1893.json) opens with the Grand Review,
// runs a race "between Indian boys on bareback horses" (item 14), a Buffalo Hunt by "“Buffalo
// Bill” and Indians" (item 17) and ends with the Salute (item 19). The photograph "Indians
// with Buffalo Bill – Chicago 1893" shows how the Lakota performers dressed
// (human-regalia-1893.js). Thirty-three riders give those four moments in a loop of a little
// over two minutes: three older Lakota men in eagle-feather bonnets lead the review in single
// file, their lances upright, two with painted shields; four young Lakota riders follow and
// then race, in paint; five cowboys; four Mexican vaqueros spinning their lassos (item 9);
// the "dozen Cossacks mounted on yellow ponies ... those red-gowned Cossacks" of the Chicago
// Tribune of 8 May 1893; four troopers of the Sixth United States Cavalry under the flag
// (item 12); and last Col. Cody in his "broad white hat". As the race ends the buffalo come
// in through the scenery (bison-1893.js) and Cody and the four racers ride beside them round
// the arena; then all draw up before the stand for the Salute. Miss Annie Oakley breaks glass
// balls with her rifle before the stand meanwhile (wild-west-company-1893.js). Who rode where,
// the colours and the compression are ours (L-1893-wild-west-show-4489, L-1893-wild-west-
// lakota-4633, L-1893-wild-west-company-4633, L-1893-wild-west-hunt-4633). Cody and Annie
// Oakley are named; no other figure depicts a named performer.
import * as THREE from 'three';
import { WILD_WEST_ORIGIN } from './west-grounds-1893.js';
import { WILD_WEST_SHOWS, minutes } from './wild-west-audience-1893.js';
import { lanceGeometry, lassoGeometry, flagGeometry, propMaterial } from './wild-west-props-1893.js';
import { createCompany } from './wild-west-company-1893.js';
import { RING_FROM, RING_UNTIL, ringAt, ringRun, ringMetresTo } from './bison-1893.js';

export function performanceAt(hhmm, date) {
  const d = String(date ?? '').slice(0, 10), t = minutes(hhmm);
  const { season, afternoon, evening } = WILD_WEST_SHOWS;
  if (!/^1893-\d\d-\d\d$/.test(d) || d < season[0] || d > season[1]) return null;
  for (const [, open, close] of [afternoon, evening]) {
    if (open <= t && t < close) return d + '/' + open;
  }
  return null;
}

const TAU = 2 * Math.PI;
export const CAST = 33;
/** Where the vaqueros, the Cossacks and the cavalry begin in the file, and Cody's place at its end. */
export const VAQUEROS_FROM = 12, COSSACKS_FROM = 16, CAVALRY_FROM = 28, CODY = 32;
const smooth = t => (t = Math.max(0, Math.min(1, t)), t * t * (3 - 2 * t));

// The file: riders 0-2 the bonnets, 3-6 the racers, 7-11 the cowboys, 12-15 the vaqueros,
// 16-27 the Cossacks, 28-31 the cavalry, 32 Cody, a little over five metres apart on one
// track round the arena. A rider's place in the line before the stand is his place in the
// file, counted from the line's east end, so no rider crosses another forming or leaving it;
// the line opens at its middle, and Cody rides through the opening to halt before it.
const GAP = .09, RACERS = [3, 4, 5, 6], RACE_FROM = 29, RACE_RATE = 1 / 27;
const LANE = [-4.5, 0, 4.5, 9], CLOSE = [0, .07, .135, .2], JOCKEY = [0, .05, -.02, .04];
const LINE = { z: 36, spacing: 2.3, before: 7, open: 3.3, lead: 20 }, HALF = (CAST - 1) / 2;
// Cody rides last and apart, behind the file's last trooper. He is the first to leave the
// line (he stands before it, where the others ride out), and goes round by the west.
const LAG = 7, FIRST = .2;
const file = i => (i === CODY ? CODY + LAG : i);
// Leaving the line, the review's turn in at the west side, and the racers' finish.
const OUT = { first: .5, stagger: .3, takes: 10, lead: 6 };
const HOME = { review: 28, takes: 11, race: 55.5, stagger: .3, lead: 14 };
const EASE = 1.7;
// The Buffalo Hunt (bison-1893.js runs the herd): as the race ends the buffalo come in
// through the scenery and go twice round the arena's north half. Cody has left the review
// early for the middle of the arena and drawn rein there (`wait`); the racers ease off their
// finish and come across to him at a walk (`meet`), below the herd's ring. As the herd goes
// by they ride in on its outside: Cody beside its leader, the four behind him. `back` is how
// far behind the leader each keeps and `off` how far outside the herd's line. Near the end
// they `drop` back behind the last animal and come across (`end`) to its inside, so that
// when the herd turns out for the scenery they ride on round inside it to the ring's west
// side (`leave`, an angle of the ring) and come to the line from the north for the Salute.
const HUNTERS = [CODY, 3, 4, 5, 6];
const CHASE = { back: [2, 9, 13.5, 18.5, 23], off: [4.6, 6.4, 8.8, 6.2, 9], drop: [17, 17, 17, 17, 17], end: [-2, 3, -2, 3, -2],
  join: [68, 69.6, 70.1, 70.6, 71.1], wait: { x: 16, z: 12 }, early: 4.2, reach: 10, start: 62.4,
  meet: [{ x: 6, z: 17 }, { x: 1, z: 18.6 }, { x: -4, z: 17 }, { x: -9, z: 18.6 }], cross: 8.5, walk: 4.5,
  leave: (288 + 720) * Math.PI / 180, takes: 10.5 };

// Laps ridden by a time: a canter in review; the racers gallop from the west side on.
function laps(t, racer) {
  if (t < 4) return t * t / 288;
  if (!racer || t < RACE_FROM) return (t - 2) / 36;
  if (t < RACE_FROM + 4) return (t - 2) / 36 + (RACE_RATE - 1 / 36) * (t - RACE_FROM) ** 2 / 8;
  return (RACE_FROM + 2) / 36 + (RACE_RATE - 1 / 36) * 2 + (t - RACE_FROM - 4) * RACE_RATE;
}
const slot = i => (i === CODY ? { x: 0, z: LINE.z + LINE.before }
  : { x: i < HALF ? (HALF - i - .5) * LINE.spacing + LINE.open : -((i - HALF + .5) * LINE.spacing + LINE.open), z: LINE.z });
// The northern bend clears the coach by the painted mountains.
function track(i, t) {
  const q = RACERS.indexOf(i), racer = q >= 0;
  const r = 58 + (racer ? LANE[q] * smooth((t - RACE_FROM - 1) / 6) : 0);
  const a = TAU * laps(t, racer) + .3 - file(i) * GAP + (racer ? CLOSE[q] * smooth((t - RACE_FROM - 2) / 10)
    + JOCKEY[q] * Math.sin(Math.PI * smooth((t - RACE_FROM - 4) / 15)) : 0);
  return { x: r * Math.sin(a), z: 9 + .9 * r * Math.cos(a) };
}
const rate = (at, t) => { const a = at(t - .02), b = at(t + .02); return { x: (b.x - a.x) / .04, z: (b.z - a.z) / .04 }; };
const velocity = (i, t) => rate((u) => track(i, u), t);
function bezier(p, u) {
  const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
  return { x: a * p[0].x + b * p[1].x + c * p[2].x + d * p[3].x, z: a * p[0].z + b * p[1].z + c * p[2].z + d * p[3].z };
}
const plus = (p, v, k) => ({ x: p.x + v.x * k, z: p.z + v.z * k });
// A hunter's place beside the herd's ring, and when he leaves it.
const DROP_FROM = RING_UNTIL - 10;
const behind = (h, t) => CHASE.back[h] + CHASE.drop[h] * smooth((t - DROP_FROM) / 6);
const chase = (h, t) => ringAt(ringRun(t) - behind(h, t), CHASE.off[h] + (CHASE.end[h] - CHASE.off[h]) * smooth((t - DROP_FROM - 4) / 4));
function leaveAt(h) {
  const want = ringMetresTo(CHASE.leave);
  let lo = RING_FROM, hi = RING_FROM + 90;
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (ringRun(mid) - behind(h, mid) < want) lo = mid; else hi = mid; }
  return lo;
}
// A curve ridden at a changing pace: the pace wanted at its start and at its end, as shares
// of the curve's own mean pace.
const eased = (u, [e0, e1]) => e0 * u + (3 - 2 * e0 - e1) * u * u + (e0 + e1 - 2) * u * u * u;
const settle = (u) => 1 - (1 - u) ** EASE;
/** A leg of a ride: a curve from `from` seconds to `to`, ridden by `pace` (a share of the leg done by a share of its time). */
const leg = (from, to, curve, pace = settle) => ({ from, to, at: (t) => bezier(curve, pace((t - from) / (to - from))) });
// Each rider's legs: out of the line onto the track, and off the track into the line, leaving
// and joining the track at its own speed and coming to the line from the north, so he halts
// facing the grandstand's closed end. A hunter's are more: off the track to where he waits
// or passes, from there up to the herd, beside it round the ring, and off the ring to the line.
const PLAN = Array.from({ length: CAST }, (_, i) => {
  const s = slot(i), q = RACERS.indexOf(i), h = HUNTERS.indexOf(i);
  const t2 = q >= 0 ? HOME.race + q * HOME.stagger : HOME.review + file(i) * GAP / (TAU / 36) - (i === CODY ? CHASE.early : 0), leave = track(i, t2), lv = velocity(i, t2);
  const lead = i === CODY ? LINE.lead : HOME.lead, home = (from, p, v, takes) => leg(from, from + takes, [p, plus(p, v, takes / (3 * EASE)), { x: s.x, z: s.z - lead }, s]);
  let t0 = OUT.first + i * OUT.stagger, t1 = t0 + OUT.takes, out;
  if (i === CODY) {
    // He stands before the line, where the others ride out, so he goes first: he turns his
    // horse about, rides back through the line's opening and round by the west to his place
    // behind the file.
    t0 = FIRST; t1 = t0 + 18;
    const mid = t0 + 9, R = 3.5, pts = [[0, s.z], [0, s.z + 1.5]];
    for (let k = 1; k <= 60; k++) { const a = Math.PI * k / 60; pts.push([R - R * Math.cos(a), s.z + 1.5 + R * Math.sin(a)]); }
    const back = [{ x: 2 * R, z: s.z + 1.5 }, { x: 2 * R, z: s.z - 2 }, { x: 0, z: s.z - 2 }, { x: 0, z: LINE.z - 1 }];
    for (let k = 1; k <= 60; k++) { const b = bezier(back, k / 60); pts.push([b.x, b.z]); }
    pts.push([0, LINE.z - 7]);
    const L = [0];
    for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const total = L[L.length - 1], RISE = 1.3, through = { x: 0, z: LINE.z - 7 }, v = { x: 0, z: -RISE * total / (mid - t0) };
    const about = { from: t0, to: mid, at: (t) => {
      const m = total * ((t - t0) / (mid - t0)) ** RISE;
      let k = 1; while (k < L.length - 1 && L[k] < m) k++;
      const u = (m - L[k - 1]) / (L[k] - L[k - 1] || 1);
      return { x: pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * u, z: pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * u };
    } };
    const join = track(i, t1), jv = velocity(i, t1), T = t1 - mid;
    out = [about, leg(mid, t1, [through, plus(through, v, T / 3), plus(join, jv, -T / (3 * 1.2)), join], (u) => eased(u, [1, 1.2]))];
  } else {
    const join = track(i, t1), jv = velocity(i, t1);
    out = [leg(t0, t1, [s, { x: s.x, z: s.z + OUT.lead }, plus(join, jv, -OUT.takes / (3 * EASE)), join], (u) => u ** EASE)];
  }
  // A rider with a short way to his place takes less time over it, so the file's last men
  // do not close up nose to tail as each slows in turn.
  if (h < 0) return { t0, t1, t2, out, legs: [home(t2, leave, lv, Math.min(HOME.takes, 3 + Math.hypot(s.x - leave.x, s.z - leave.z) / 8))] };
  const t4 = CHASE.join[h], on = chase(h, t4), ov = rate((u) => chase(h, u), t4);
  const t5 = leaveAt(h), off = chase(h, t5), fv = rate((u) => chase(h, u), t5);
  const beside = { from: t4, to: t5, at: (t) => chase(h, t) }, takes = CHASE.takes + (h ? 1 + .6 * h : 0);
  if (i === CODY) {
    const w = CHASE.wait, t3 = t2 + CHASE.reach, T = t4 - CHASE.start;
    return { t0, t1, t2, out, hunter: h, wait: [t3, CHASE.start], legs: [
      leg(t2, t3, [leave, plus(leave, lv, CHASE.reach / (3 * EASE)), { x: w.x - 15, z: w.z }, w]),
      { from: t3, to: CHASE.start, at: () => w },
      leg(CHASE.start, t4, [w, { x: w.x + 3, z: w.z }, plus(on, ov, -T / (3 * 1.9)), on], (u) => eased(u, [.02, 1.9])),
      beside, home(t5, off, fv, takes)] };
  }
  // The racers do not halt: off their finish they ease to a walk across the arena, and from
  // there come up to the herd.
  const w = CHASE.meet[q], t3 = t2 + CHASE.cross, slow = { x: CHASE.walk, z: 0 }, T = t4 - t3;
  const e0 = 1.7, e1 = .55, g0 = .55, g1 = 1.7;
  return { t0, t1, t2, out, hunter: h, legs: [
    leg(t2, t3, [leave, plus(leave, lv, CHASE.cross / (3 * e0)), plus(w, slow, -CHASE.cross / (3 * e1)), w], (u) => eased(u, [e0, e1])),
    leg(t3, t4, [w, plus(w, slow, T / (3 * g0)), plus(on, ov, -T / (3 * g1)), on], (u) => eased(u, [g0, g1])),
    beside, home(t5, off, fv, takes)] };
});
function place(i, t) {
  const p = PLAN[i];
  if (t <= p.t0) return slot(i);
  for (const l of p.out) if (t < l.to) return l.at(t);
  if (t <= p.t2) return track(i, t);
  for (const l of p.legs) if (t < l.to) return l.at(t);
  return slot(i);
}
/** When the last rider is back in the line, the Salute a moment after, and the loop's length. */
export const LINE_FORMED = Math.max(...PLAN.map((p) => p.legs[p.legs.length - 1].to)), SALUTE = Math.ceil(LINE_FORMED + 1), PERIOD = SALUTE + 12;
/** The hunt's riders, and the seconds of the loop each rides beside the herd's ring. */
export const HUNT_RIDERS = Object.freeze(HUNTERS.map((i) => { const l = PLAN[i].legs[PLAN[i].legs.length - 2]; return Object.freeze({ rider: i, from: l.from, until: l.to }); }));

/** Rider `i` at `t` seconds into the loop: arena metres (x east, z south), heading, pace, salute. */
export function rideAt(i, t) {
  t = ((t % PERIOD) + PERIOD) % PERIOD;
  const p = place(i, t), a = place(i, Math.max(0, t - .05)), b = place(i, Math.min(PERIOD, t + .05));
  const vx = b.x - a.x, vz = b.z - a.z, speed = Math.hypot(vx, vz) / .1, plan = PLAN[i];
  // Standing, he faces as he came: south in the line, east where Cody waits for the herd.
  const rest = plan.wait && t >= plan.wait[0] - 1 && t <= plan.wait[1] + 1 ? 0 : -Math.PI / 2;
  const beside = plan.hunter === undefined ? null : plan.legs[plan.legs.length - 2];
  return { x: p.x, z: p.z, yaw: speed > .2 ? Math.atan2(-vz, vx) : rest, speed,
    salute: smooth((t - SALUTE) / 2) - smooth((t - SALUTE - 6.5) / 2),
    // A hunter's arm is up from a little before he comes beside the herd to when it leaves him.
    hunting: beside ? smooth((t - beside.from + 2) / 2) - smooth((t - beside.to + 6) / 2) : 0 };
}

// The Lakota riders wear the trade-cloth dress of the lakes' Potawatomi body (shirt,
// breechcloth, leggings, moccasins: the same garments, in the cloth of the 1890s) under
// their own regalia. The cowboys keep the fair's working figure in a wide hat. Each key is
// stable, so the shared photograph library gives a rider the same face each visit; the
// Lakota keys were picked so the seven draw seven different faces, each of the rider's age.
const LAKOTA = 'potawatomi_man_1812', HAND = 'anonymous_working_driver_1904';
const SHIRT = 'garment_upper__shirt_check_blue_1812', CLOUT = 'garment_lower__breechcloth_broadcloth_blue_1812';
const LEGS = 'garment_lower__leggings_stroud_scarlet_1812', EDGE = 'garment_lower__leggings_selvage_white_1812';
const MOCS = 'footwear__moccasins_smoked_1812', METAL = 'accessory__silver_1812', BELT = 'accessory__belt_leather_1812';
const OFF = ['blanket_wrap', 'blanket_stripes', 'silver_brooches', 'garters'];
const HIDE = [.46, .35, .2], NAVY = [.025, .04, .1], RED = [.36, .035, .025], WHITE = [.6, .58, .52], BLACK = [.02, .02, .024];
const BRASS = [.5, .34, .08], FUR = [.14, .08, .04], BEAD_BLUE = [.05, .14, .42], OCHRE = [.5, .36, .1];
export const LAKOTA_RIDERS = Object.freeze([
  { id: 'wild-west-lakota-0-3', age: 66, shirt: HIDE, clout: RED, legs: HIDE, edge: BEAD_BLUE, lance: { kind: 'staff', length_m: 2.6, feathers: 8 },
    regalia: { bonnet: { feathers: 32, trail_m: .62 }, breastplate: {}, braids: { wrap: FUR }, shield: { field: [.6, .5, .3], rim: RED, mark: [.05, .14, .42], feathers: 5 } } },
  { id: 'wild-west-lakota-1-5', age: 56, shirt: NAVY, clout: RED, legs: NAVY, edge: WHITE, lance: { kind: 'lance', length_m: 2.5, feathers: 3 },
    regalia: { bonnet: { feathers: 28, beads: [BEAD_BLUE, OCHRE], cap: RED }, breastplate: { beads: RED }, kerchief: [.3, .03, .03], braids: { wrap: RED } } },
  { id: 'wild-west-lakota-2-4', age: 47, shirt: WHITE, clout: NAVY, legs: RED, edge: OCHRE, lance: { kind: 'lance', length_m: 2.65, feathers: 2, cloth: BEAD_BLUE },
    regalia: { bonnet: { feathers: 30, beads: [RED, [.04, .2, .08]] }, breastplate: {}, kerchief: BLACK, braids: { wrap: FUR }, shield: { field: [.5, .12, .06], rim: BLACK, mark: [.6, .45, .08], radius_m: .22, feathers: 3 } } },
  { id: 'wild-west-lakota-3-3', age: 22, bare: true, paint: 'red_bars', shirt: RED, clout: NAVY, legs: HIDE, edge: WHITE,
    regalia: { roach: { feathers: 1 }, breastplate: { drop: .7 }, braids: {}, bustle: { feathers: 16, cloth: RED } } },
  { id: 'wild-west-lakota-4', age: 27, paint: 'red_brow', shirt: [.24, .33, .45], clout: RED, legs: NAVY, edge: OCHRE,
    regalia: { feathers: 2, breastplate: {}, kerchief: BLACK, braids: { wrap: RED } } },
  { id: 'wild-west-lakota-5', age: 30, paint: 'red_streaked', shirt: OCHRE, clout: NAVY, legs: RED, edge: WHITE,
    regalia: { feathers: 1, breastplate: { beads: RED, drop: .85 }, kerchief: NAVY, braids: { wrap: FUR }, shield: { field: [.62, .58, .5], rim: [.05, .14, .42], mark: RED, radius_m: .21, feathers: 4 } } },
  { id: 'wild-west-lakota-6-3', age: 40, bare: true, paint: 'red_eyes', shirt: WHITE, clout: RED, legs: HIDE, edge: BEAD_BLUE,
    regalia: { roach: { feathers: 2, inner: OCHRE }, breastplate: { drop: .7 }, braids: { wrap: RED }, bustle: { feathers: 18, cloth: BEAD_BLUE } } },
]);
const SILKS = [[.035, .094, .19], [.45, .21, .053], [.31, .036, .018], [.035, .145, .106]];
const HATS = [[.43, .29, .15], [.09, .055, .033], [.60, .45, .26], [.19, .104, .066]];
const HAND_AGES = [31, 24, 39, 28, 42];

// The vaqueros of the programme's "Mexicans from Old Mexico" who "illustrate the use of the
// lasso" (item 9), dressed as the season's poster "A Colony of Genuine Mexican Vaqueros"
// draws them: a wide felt sombrero, a short dark jacket over a light shirt, a red sash, dark
// trousers, a moustache; each spins his reata as he rides. They wear the 1904 gentleman's coat
// without its skirts. Which jacket and hat each wears, and their ages, are ours.
const GENT = 'glessner_john_j_1904', COAT = 'garment_outer__frock_coat_black', TROUSERS = 'garment_lower__trousers_grey_1904';
const LINEN = 'garment_upper__shirt_linen_1904', BOOTS = 'footwear__black_boots', PLAIN = ['four_in_hand_tie', 'headwear_derby'];
const JACKET = [...PLAIN, 'frock_coat_skirts'], SASH = [.42, .03, .022], GILT = [.5, .34, .08], SILVER = [.55, .54, .5];
export const VAQUEROS = Object.freeze([
  { id: 'wild-west-vaquero-0-23', age: 33, jacket: [.022, .02, .022], trousers: [.02, .02, .024], hat: [.38, .33, .25], band: GILT, facial: ['moustache_full'] },
  { id: 'wild-west-vaquero-1', age: 27, jacket: [.1, .045, .02], trousers: [.03, .03, .035], hat: [.2, .19, .18], band: SILVER, facial: ['moustache'] },
  { id: 'wild-west-vaquero-2', age: 41, jacket: [.03, .04, .09], trousers: [.02, .02, .024], hat: [.5, .42, .3], band: [.3, .03, .03], facial: ['moustache_full'] },
  { id: 'wild-west-vaquero-3-5', age: 24, jacket: [.16, .03, .03], trousers: [.05, .035, .02], hat: [.07, .055, .045], band: SILVER, facial: ['moustache'] },
]);

// The Cossacks: Georgian riders, a "dozen Cossacks mounted on yellow ponies ... those
// red-gowned Cossacks" (Chicago Tribune, 8 May 1893); "black bearded", in belted coats and
// sheepskin caps (the London press of 1892, when they joined the show). The season's poster
// "Russian Cossacks ... by permission of the Czar" draws the long coat with rows of cartridge
// tubes on the breast, a fur cap, and a sabre in a white scabbard at the left side; its
// foremost rider's coat is dark, so three of the twelve here wear dark coats and nine red.
// They wear the 1904 gentleman's long coat. Each man's coat, cap and age are ours.
const RUBY = [.4, .03, .025], WINE = [.33, .025, .03], SCARLET = [.44, .05, .03], MADDER = [.36, .02, .02], INK = [.02, .02, .024];
const DARK_FUR = [.03, .025, .02], GREY_FUR = [.2, .18, .15], BROWN_FUR = [.06, .045, .03], PALE_FUR = [.42, .38, .3];
const FULL = ['moustache_full', 'beard_short'];
export const COSSACKS = Object.freeze([
  { id: 'wild-west-cossack-0-1', age: 25, coat: RUBY, trousers: INK, cap: DARK_FUR, beard: FULL },
  { id: 'wild-west-cossack-1', age: 21, coat: WINE, trousers: [.03, .035, .06], cap: GREY_FUR, beard: FULL },
  { id: 'wild-west-cossack-2', age: 24, coat: SCARLET, trousers: INK, cap: BROWN_FUR, beard: FULL },
  { id: 'wild-west-cossack-3', age: 19, coat: MADDER, trousers: [.05, .03, .02], cap: DARK_FUR, beard: ['moustache'] },
  { id: 'wild-west-cossack-4-8', age: 36, coat: [.03, .035, .07], trousers: INK, cap: PALE_FUR, beard: FULL },
  { id: 'wild-west-cossack-5-11', age: 28, coat: RUBY, trousers: [.03, .035, .06], cap: BROWN_FUR, beard: FULL },
  { id: 'wild-west-cossack-6-11', age: 31, coat: SCARLET, trousers: INK, cap: PALE_FUR, beard: ['moustache_full'] },
  { id: 'wild-west-cossack-7', age: 22, coat: INK, trousers: [.05, .03, .02], cap: GREY_FUR, beard: FULL },
  { id: 'wild-west-cossack-8-1', age: 40, coat: WINE, trousers: INK, cap: DARK_FUR, beard: FULL },
  { id: 'wild-west-cossack-9-3', age: 26, coat: MADDER, trousers: [.03, .035, .06], cap: PALE_FUR, beard: FULL },
  { id: 'wild-west-cossack-10', age: 34, coat: [.07, .04, .025], trousers: INK, cap: BROWN_FUR, beard: FULL },
  { id: 'wild-west-cossack-11-2', age: 20, coat: SCARLET, trousers: [.05, .03, .02], cap: GREY_FUR, beard: ['moustache'] },
]);

// The cavalry: "a company of United States troops" rode in the review (Tribune, 8 May 1893),
// and the programme's item 12 is "Military Evolutions by a Company of the Sixth Cavalry of
// the United States Army". Four troopers are drawn as the show's 1895 poster "Cavalry of all
// Nations" draws the Americans at its head: grey horses, dark blue coats, light blue trousers,
// black dress helmets with yellow plumes, and the Stars and Stripes with the first man. The
// German, French and British troops of the same item are not drawn. Ages and faces are ours.
const ARMY_BLUE = [.018, .028, .075], SKY = [.2, .3, .46];
export const CAVALRY = Object.freeze([
  { id: 'wild-west-trooper-0', age: 32, facial: ['moustache_full'], flag: true },
  { id: 'wild-west-trooper-1-5', age: 24, facial: [] },
  { id: 'wild-west-trooper-2-2', age: 27, facial: ['moustache'] },
  { id: 'wild-west-trooper-3-22', age: 22, facial: [] },
]);

// Col. W. F. Cody, as the 1893 programme's cover draws him and the Tribune saw him: long hair
// to the shoulders, a moustache and chin beard, a "broad white hat", a buckskin coat.
// (The key was picked so the shared photograph library gives him a face of about his age.)
const CODY_ID = 'wild-west-cody-12', BUCKSKIN = [.34, .225, .095];
// (Each vaquero's, Cossack's and trooper's key was picked the same way: forty-three figures, forty-three faces.)
const COWBOYS_FROM = LAKOTA_RIDERS.length;

/** The asset, saddle and coat row of rider `i`. */
export function castOf(i) {
  if (i < COWBOYS_FROM) return { asset: LAKOTA, tack: 'potawatomi', id: LAKOTA_RIDERS[i].id, coat: 'wild-west-' + i };
  if (i < VAQUEROS_FROM) return { asset: HAND, tack: null, id: 'wild-west-rider-' + (i - COWBOYS_FROM), coat: 'wild-west-' + i };
  if (i < COSSACKS_FROM) return { asset: GENT, tack: null, id: VAQUEROS[i - VAQUEROS_FROM].id, coat: 'wild-west-' + i };
  if (i < CAVALRY_FROM) return { asset: GENT, tack: null, id: COSSACKS[i - COSSACKS_FROM].id, coat: 'wild-west-cossack-' + (i - COSSACKS_FROM) };
  if (i < CODY) return { asset: GENT, tack: null, id: CAVALRY[i - CAVALRY_FROM].id, coat: 'wild-west-cavalry-' + (i - CAVALRY_FROM) };
  return { asset: GENT, tack: null, id: CODY_ID, coat: 'wild-west-cody' };
}

/** What rider `i` carries in his right hand: a Lakota lance, the troop's flag, a vaquero's lasso; or null. */
export function carriedBy(i) {
  if (LAKOTA_RIDERS[i]?.lance) return { carry: 'lance', ...LAKOTA_RIDERS[i].lance };
  if (i >= VAQUEROS_FROM && i < COSSACKS_FROM) return { carry: 'lasso' };
  if (i >= CAVALRY_FROM && i < CODY && CAVALRY[i - CAVALRY_FROM].flag) return { carry: 'flag' };
  return null;
}

/** A rider's own record: sex, age, looks and dress (the gate reads which riders leave the shirt off). */
export function riderRecord(i) { return record(i); }
function record(i) {
  const L = LAKOTA_RIDERS[i], shoes = [.02, .018, .016];
  if (i === CODY) {
    return { sex: 'male', age: { years: 47 },
      looks: { hair: { drawn: 'grey_brown', cut: 'swept_back_wavy_1904', facial: ['moustache_full', 'imperial_1893'], keep_facial: true }, grade: 'reconstructed',
        basis: 'Long hair, a moustache and a chin beard, as the 1893 programme’s cover draws Col. Cody.' },
      dress: { colours: { [COAT]: BUCKSKIN, [TROUSERS]: [.05, .04, .035], [LINEN]: [.42, .06, .05], [BOOTS]: shoes },
        hide: JACKET,
        hat: { kind: 'round', rgb: [.74, .72, .65], band: [.5, .46, .38], crown_m: .13, brim_m: .13, roll: .3, taper: .86, droop: .06, stuff: 'felt' },
        regalia: { key: CODY_ID, locks: { rgb: [.17, .135, .1], length_m: .3 } } } };
  }
  if (i >= CAVALRY_FROM) {
    const T = CAVALRY[i - CAVALRY_FROM];
    return { sex: 'male', age: { years: T.age },
      looks: { hair: { drawn: 'brown', cut: 'short_side_part_1904', facial: T.facial, keep_facial: true }, grade: 'reconstructed', basis: 'Cropped hair under the dress helmet; the face and its hair are ours.' },
      dress: { colours: { [COAT]: ARMY_BLUE, [TROUSERS]: SKY, [LINEN]: ARMY_BLUE, [BOOTS]: shoes }, hide: JACKET,
        hat: { kind: 'round', rgb: [.02, .02, .022], band: GILT, crown_m: .115, brim_m: .035, taper: .8, droop: .5, stuff: 'felt' },
        regalia: { key: T.id, plume: { rgb: [.62, .44, .06], crown_m: .05, plate: GILT }, sash: { rgb: [.03, .028, .026], width_m: .045, buckle: GILT },
          sabre: { scabbard: [.32, .33, .35], hilt: [.04, .035, .03], guard: GILT, length_m: .88 } } } };
  }
  if (i >= COSSACKS_FROM) {
    const K = COSSACKS[i - COSSACKS_FROM];
    return { sex: 'male', age: { years: K.age },
      looks: { hair: { drawn: 'black', cut: 'short_side_part_1904', facial: K.beard, keep_facial: true }, grade: 'reconstructed', basis: 'Black hair and beard, as the London press of 1892 describes the Cossacks.' },
      dress: { colours: { [COAT]: K.coat, [TROUSERS]: K.trousers, [LINEN]: K.coat.map((v) => v * .7), [BOOTS]: shoes }, hide: PLAIN,
        hat: { kind: 'round', rgb: K.cap, crown_m: .17, brim_m: 0, taper: 1.05, stuff: 'plush' },
        regalia: { key: K.id, gazyrs: { rgb: [.62, .6, .55], pocket: K.coat.map((v) => v * .45), count: 7 }, sash: { rgb: [.03, .025, .02], width_m: .04, buckle: SILVER },
          sabre: { scabbard: [.7, .68, .62], hilt: [.5, .49, .46], length_m: .82 } } } };
  }
  if (i >= VAQUEROS_FROM) {
    const Q = VAQUEROS[i - VAQUEROS_FROM];
    return { sex: 'male', age: { years: Q.age },
      looks: { hair: { drawn: 'black', cut: 'short_side_part_1904', facial: Q.facial, keep_facial: true }, grade: 'reconstructed', basis: 'Black hair and a moustache, as the season’s poster draws the vaqueros.' },
      dress: { colours: { [COAT]: Q.jacket, [TROUSERS]: Q.trousers, [LINEN]: [.62, .6, .55], [BOOTS]: shoes }, hide: JACKET,
        hat: { kind: 'sombrero', rgb: Q.hat, band: Q.band, crown_m: .15, brim_m: .2, roll: .45, taper: .8, droop: .1, stuff: 'felt' },
        regalia: { key: Q.id, sash: { rgb: SASH, width_m: .1, ends: true } } } };
  }
  if (!L) {
    const k = i - COWBOYS_FROM;
    return { sex: 'male', age: { years: HAND_AGES[k] },
      dress: { colours: { garment_outer__waistcoat_wool: SILKS[k % 4] },
        hat: { kind: 'round', rgb: HATS[(k + (k >> 2)) % 4], band: [.074, .036, .018], crown_m: .125, brim_m: .112, roll: .7, taper: .85, droop: .18 } } };
  }
  return { sex: 'male', age: { years: L.age }, photo_pool: 'native_metis',
    looks: { hair: { drawn: 'black', cut: 'centre_part_low_1812' }, grade: 'reconstructed', basis: 'Black hair, parted and braided, as the 1893 photograph shows.' },
    dress: { colours: { [SHIRT]: L.shirt, [CLOUT]: L.clout, [LEGS]: L.legs, [EDGE]: L.edge, [MOCS]: HIDE, [METAL]: BRASS, [BELT]: [.12, .06, .03] },
      hide: [...OFF, ...(L.bare ? ['trade_shirt', 'trade_shirt_skirt'] : ['silver_arm_bands'])],
      regalia: { key: L.id, ...L.regalia } } };
}

function rider(humans, i, lod) {
  const { asset, id } = castOf(i), lakota = asset === LAKOTA, paint = LAKOTA_RIDERS[i]?.paint;
  const instance = {
    id, contract_version: 1, display: 'shown', scene: '1893', // From the vaqueros on, a rider's dress is worn as recorded (`look`), not dealt from the fair's wardrobe.
    appearance: { asset_id: asset, ...(paint ? { paint } : {}), ...(i >= VAQUEROS_FROM ? { look: 'recorded' } : {}) },
    placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' },
    behaviour: { state: 'seated' }, animation: { clip: 'idle', loop: true, phase: 0 },
    lod: { policy: 'fixed', fixed: lod }, interaction: { opens: 'none', selectable: false },
    provenance: { grade: 'reconstructed', basis: lakota ? 'Anonymous Lakota performer in the review, the race, the buffalo hunt and the salute.'
      : i === CODY ? 'Stands for Col. W. F. Cody, who closed the review, rode in the buffalo hunt and led the Salute. The face is a stand-in, not his likeness.'
      : i >= CAVALRY_FROM ? 'Anonymous trooper of the Sixth United States Cavalry, in the review and the salute.'
      : i >= COSSACKS_FROM ? 'Anonymous Georgian rider, one of the show’s Cossacks, in the review and the salute.'
      : i >= VAQUEROS_FROM ? 'Anonymous Mexican vaquero with his lasso, in the review and the salute.'
      : 'Anonymous mounted performer in the review and the salute.',
      liberty: lakota ? 'L-1893-wild-west-lakota-4633' : i >= COSSACKS_FROM && i < CAVALRY_FROM || i === CODY ? 'L-1893-wild-west-company-4633'
        : i >= VAQUEROS_FROM ? 'L-1893-wild-west-hunt-4633' : 'L-1893-wild-west-show-4489' },
  };
  return humans.createActor(instance, {
    identity: { kind: 'anonymous', personId: null, person: null, profile: null, role: null },
    variationRecord: record(i),
  });
}

async function ridingLayer(options) {
  const { mountRiding } = await import('./riding.js');
  return mountRiding(options);
}

export function wildWestShow({ ground = () => 0, detail, confidence, mount = ridingLayer } = {}) {
  const { e, n } = WILD_WEST_ORIGIN;
  const group = new THREE.Group();
  group.name = 'Buffalo Bill’s Wild West · Grand Review, race, Buffalo Hunt and Salute';
  group.position.set(e, ground(e, n) + .04, -n);
  // The riders' ring is shown while a performance is on; the camp's people, the buffalo and
  // the shooting act (wild-west-company-1893.js) keep their own hours beside it.
  const ring = new THREE.Group();
  ring.name = 'wild-west-1893:riders';
  ring.visible = false;
  group.add(ring);
  const company = createCompany({ parent: group, detail });
  const lod = detail === 'light' ? 2 : 1;
  const eyeLocal = new THREE.Vector3(), hand = new THREE.Vector3();
  let props = null;
  let source, active, key, elapsed = 0, disposed = false, held = false;

  // One set of shared templates. The stage owns the horses, we own the
  // actors borrowed by stageHorse.seat. Never return a still-seated actor.
  function clear(cast) {
    if (!cast) return;
    for (const { horse, actor, lance } of cast.pairs.splice(0)) {
      horse.dispose();
      actor.dispose();
      if (lance) { lance.removeFromParent(); lance.geometry.dispose(); }
    }
    cast.layer?.dispose();
  }

  async function load(cast) {
    const { humans, dataBase, moduleBase } = source;
    const layer = cast.layer = await mount({ sceneId: '1893', dataBase, moduleBase,
      ground: () => 0, coarse: lod === 2, detail: () => detail });
    if (!layer) throw Error('1893 has no stage saddle');
    if (active !== cast) return clear(cast);
    // The city builds each body over several frames. Show each mounted pair
    // at its mark as soon as it is ready. Wait for both ranks to start.
    ring.add(layer.group);
    for (let i = 0; i < CAST; i++) {
      const { asset, tack, coat } = castOf(i);
      const horse = await layer.stageHorse({ id: 'wild-west-' + i, coat_row: coat, tack });
      if (active !== cast) { horse.dispose(); return; }
      horse.visible = false;
      let actor;
      try {
        actor = rider(humans, i, lod);
        actor.distance = 0;
        actor.inRange = true;
        if (!await horse.seat(actor, { asset, lod })) throw Error('rider could not be seated');
      } catch (error) {
        horse.dispose();
        actor?.dispose();
        throw error;
      }
      if (active !== cast) { horse.dispose(); actor.dispose(); return; }
      // T-4633: what he carries in his right hand: a Lakota rider's lance, upright; the troop's
      // flag; a vaquero's lasso, spun over his head as he rides.
      let lance = null;
      const carried = carriedBy(i);
      if (carried) {
        lance = new THREE.Mesh(carried.carry === 'lasso' ? lassoGeometry() : carried.carry === 'flag' ? flagGeometry() : lanceGeometry(carried), props ??= propMaterial());
        lance.name = 'wild-west-1893:' + carried.carry;
        lance.userData.kind = carried.carry;
        lance.castShadow = lod < 2;
        lance.frustumCulled = false;
        lance.visible = false;
        ring.add(lance);
      }
      cast.pairs.push({ horse, actor, lance });
      cast.lastFrame = null;
    }
    cast.loaded = true;
  }

  return {
    group,
    attach(options) { if (options?.humans?.createActor && !disposed) { source = options; company.attach(options.humans); } },
    /** The camp's people, the buffalo and the shooting act (wild-west-company-1893.js). */
    company,
    /** The riders' ring: shown while a performance is on and the cast is in the saddle. */
    riders: ring,
    get ready() { return active?.pending; },
    /**
     * Open the loop at a moment, seconds into it (a film's cut, a picture, a test); `hold`
     * keeps it there until the next seek.
     */
    seek(seconds, { hold = false } = {}) {
      elapsed = ((Number(seconds) || 0) % PERIOD + PERIOD) % PERIOD;
      held = !!hold;
      if (active) active.lastFrame = null;
    },
    update(dt, hhmm, date, eye, paused = false) {
      if (disposed || !source) return;
      const now = performanceAt(hhmm, date);
      if (now !== key) { key = now; elapsed = 0; held = false; }
      const distance = eye.distanceToSquared(group.position);
      ring.visible = false;
      company.update({ dt, eye, date, hhmm, paused, hidden: !!confidence?.hidden?.reconstructed,
        loop: now && active?.loaded && distance < 250 ** 2 ? elapsed : null });
      if (!now || distance > 320 ** 2) {
        const old = active;
        active = null;
        clear(old);
        return;
      }
      if (confidence?.hidden?.reconstructed || distance >= 250 ** 2) return;
      if (!active) {
        const cast = active = { pairs: [], loaded: false };
        cast.pending = load(cast).catch(error => {
          clear(cast);
          if (active === cast) source.problems?.push('Wild West: ' + error.message);
        });
      }
      if (!active.pairs.length) return;
      ring.visible = true;
      if (active.loaded && !paused && !held) elapsed = (elapsed + dt) % PERIOD;
      eyeLocal.subVectors(eye, group.position);
      group.updateWorldMatrix(true, false);
      for (const [i, { horse, actor, lance }] of active.pairs.entries()) {
        const p = rideAt(i, elapsed);
        const d = Math.hypot(eyeLocal.x - p.x, eyeLocal.y, eyeLocal.z - p.z);
        actor.distance = d;
        if (active.lastFrame === elapsed && active.lastKey === key) {
          horse.observe(eye);
          continue;
        }
        // A vaquero's loop is paid out as he gets under way and gathered in as he pulls up; his
        // arm is up while it spins. A hunter's arm is up beside the herd.
        const lasso = lance?.userData.kind === 'lasso', spin = lasso ? smooth((p.speed - 2.5) / 4) * (1 - p.salute) : 0;
        horse.move({ e: p.x, n: -p.z, bearing: 90 - p.yaw * 180 / Math.PI, speed: p.speed, eye,
          salute: Math.max(p.salute, spin * .9, p.hunting * .8), carry: lance && !lasso ? 1 : 0 },
          paused || !active.loaded ? 0 : Math.min(dt, .25));
        horse.visible = true;
        // The lance or the flag stands in the rider's right hand, a little forward and out.
        const fist = lance && actor.body?.scene?.getObjectByName('hand_r');
        if (fist) {
          group.worldToLocal(fist.getWorldPosition(hand));
          lance.position.copy(hand);
          if (lasso) {
            lance.rotation.set(0, -(elapsed * 1.7 + i * .37) * TAU, 0);
            lance.scale.setScalar(Math.max(.001, spin));
            lance.visible = spin > .03;
          } else {
            lance.rotation.set(.12 + .25 * p.salute, p.yaw + Math.PI / 2, .07, 'YXZ');
            lance.visible = true;
          }
        }
      }
      active.lastFrame = elapsed;
      active.lastKey = key;
    },
    dispose() {
      disposed = true;
      const old = active;
      active = source = null;
      clear(old);
      company.dispose();
      props?.dispose();
      ring.removeFromParent();
      group.removeFromParent();
    },
  };
}
