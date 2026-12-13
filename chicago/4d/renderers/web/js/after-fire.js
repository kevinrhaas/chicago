// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * after-fire.js — T-3863: the burnt district in the days after the Great Fire, for free roam.
 *
 * The owner, 2026-11-29: "We will want to add a post fire version of the roam also, allowing a
 * wander though the burnt district." The fire roam (T-3816: fire-clock.js) runs the night itself;
 * this is the city after it, Tuesday 10 to Friday 13 October 1871, on the same fire map
 * (fire-map.js: what burned, and when) and drawn by the same engine (city-fire.js), with what the
 * accounts of those days put in it (data/fire/1871_after.json, every item cited there):
 *
 *   - the ruins gone cold: the frame houses' heaps grey ash, the stone and brick walls back
 *     towards their own colour (city-fire.js `ash`), rubble and iron safes among them
 *     (fire-ruins.js);
 *   - a quarter of the cellars still burning, a thin smoke over them for the first days, and a
 *     mile of coal heaps along the South Branch still alight (Colbert and Chamberlin 1871,
 *     pp. 282-283, 324, 388);
 *   - W. D. Kerfoot's shanty in Washington Street, the first building in the burnt district
 *     (Andreas vol. 3 pp. 61-62);
 *   - the people: sightseers, people on errands and carrying out what they saved, men meeting
 *     ("How did you come out of it?"), people stood gazing at the ruins, boys hunting relics in a
 *     cellar (C&C pp. 389-397).
 *
 * This module is the pure part (no three.js, no DOM): the clock's span and words, the places to
 * go to, where the visitor stands against the burnt district, and the scenes about them
 * (`planAfter`, a jaunt stage as fire-scenes.js plans one). after-fire-view.js is the bar; main.js
 * wires it. Reconstructed throughout (liberty L-1871-after-fire-3863): who, and exactly where, is
 * a seeded draw; the kinds of people and what they did are the accounts'.
 */
import { minutesOf, isoOf } from './fire-map.js';
import { alongChain, stretch, hash01 } from './fire-crowd.js';

export const AFTER_FROM = '1871-10-10T06:00';
export const AFTER_TO = '1871-10-13T18:00';
/** Wednesday morning: Kerfoot's shanty up, the crowds out, the cellars and coal still smoking. */
export const AFTER_START = '1871-10-11T10:00';
/** The clock's speeds (fire seconds to the real second); held to start. */
export const AFTER_RATES = Object.freeze([60, 300, 900, 3600]);
export const AFTER_DEFAULT_RATE = 300;
/** The clock's steps: an hour, and a day. */
export const HOUR = 60, DAY = 1440;

const WEEKDAYS = Object.freeze({ 8: 'sunday', 9: 'monday', 10: 'tuesday', 11: 'wednesday', 12: 'thursday', 13: 'friday' });

/** The data's clock, or the defaults: { from, to, start } as minutes. */
export function afterClock(doc = null) {
  const c = doc?.clock ?? {};
  const m = (iso, dflt) => { const x = typeof iso === 'string' ? minutesOf(iso) : NaN; return Number.isFinite(x) ? x : minutesOf(dflt); };
  const from = m(c.from, AFTER_FROM), to = m(c.to, AFTER_TO);
  const start = Math.max(from, Math.min(to, m(c.start, AFTER_START)));
  return { from, to, start };
}

/** `m` held to the clock's span. */
export function clampAfter(m, clock = afterClock()) {
  return Math.max(clock.from, Math.min(clock.to, Number.isFinite(m) ? m : clock.start));
}

/** The clock's words as keys and numbers: { day, date, h12, mm, pm, iso }. */
export function afterParts(m, clock = afterClock()) {
  const iso = isoOf(Math.floor(clampAfter(m, clock)));
  const date = Number(iso.slice(8, 10)), hh = Number(iso.slice(11, 13));
  return { day: WEEKDAYS[date] ?? 'wednesday', date, h12: ((hh + 11) % 12) + 1, mm: iso.slice(14, 16), pm: hh >= 12, iso };
}

/** The next speed up or down (held at the ends). */
export function stepAfterRate(rate, by) {
  let i = AFTER_RATES.indexOf(rate);
  if (i < 0) i = AFTER_RATES.findIndex((r) => r >= rate);
  if (i < 0) i = AFTER_RATES.length - 1;
  return AFTER_RATES[Math.max(0, Math.min(AFTER_RATES.length - 1, i + by))];
}

/**
 * The places to go to, from the data: [{ id, e, n, yaw }], an `anchor` read through `anchorAt(id)`
 * (the scene's anchors, built to their photographs), else the place's own `local_e/n`.
 */
export function afterPlaces(doc, anchorAt = () => null) {
  const out = [];
  for (const p of doc?.places ?? []) {
    if (!p?.id) continue;
    const a = p.anchor ? anchorAt(p.anchor) : null;
    const e = p.local_e ?? a?.local_e, n = p.local_n ?? a?.local_n, yaw = p.yaw_deg ?? a?.yaw_deg ?? 0;
    if (!Number.isFinite(e) || !Number.isFinite(n)) continue;
    out.push({ id: p.id, e, n, yaw });
  }
  return out;
}

/**
 * Where the visitor stands against the burnt district: { kind: 'burnt', hours } (inside it,
 * `hours` since it burned there), { kind: 'edge' } (within EDGE_M of it), or { kind: 'outside' }.
 * `catchAt(e, n)` is the fire map's minute a place burned (null: never).
 */
export const EDGE_M = 60;
export function standingAfter({ e, n }, minute, catchAt) {
  const m = catchAt(e, n);
  if (m !== null && Number.isFinite(m) && m <= minute) return { kind: 'burnt', hours: Math.max(0, Math.round((minute - m) / 60)) };
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, x = catchAt(e + EDGE_M * Math.sin(a), n + EDGE_M * Math.cos(a));
    if (x !== null && Number.isFinite(x) && x <= minute) return { kind: 'edge' };
  }
  return { kind: 'outside' };
}

// ── the scenes about the visitor ────────────────────────────────────────────────────────────
/** How long one plan loops (s), and the distance off its making that plans again (m). */
export const LOOP_S = 420;
export const REPLAN_M = 60;
/** The stretch walked, behind and ahead of the visitor, and its least (m). */
export const BACK_M = 40, AHEAD_M = 46, MIN_STRETCH_M = 34, END_CLEAR_M = 26;
export const GAP_S = 4;
/** Within this of Kerfoot's shanty (m), its gathering is staged there. */
export const KERFOOT_M = 70;

const MEN = ['mahoney_patrick_1835', 'bardwell_otis_1835', 'peck_philip_1835', 'anonymous_working_driver_1904', 'glessner_john_j_1904'];
const WOMEN = ['reynolds_mary_1904_maid', 'ryan_kate_1904_cook', 'flynn_mary_1835_dress_study'];
const DRESS = { man: MEN, woman: WOMEN, boy: ['child_boy_1904'], girl: ['child_girl_1904'] };
const WHO = { man: 'A man', woman: 'A woman', boy: 'A boy', girl: 'A girl' };
const CC = 'Colbert and Chamberlin 1871';

/** The groups that walk the burnt streets, both ways (`toward`: the other way, on their right). */
export const AFTER_GROUPS = Object.freeze({
  sightseers: { after: `${CC} pp. 389-391`, pace: 1.15, members: [
    { who: 'man', doing: 'come to see the ruins', along: 0, side: 0.3 },
    { who: 'woman', doing: 'come to see the ruins', along: 0.1, side: -0.4 }] },
  salvage: { after: `${CC} p. 389`, pace: 1.25, toward: true, members: [
    { who: 'man', carry: 'bundle', doing: 'carrying out what was saved', along: 0, side: 0.2 },
    { who: 'boy', carry: 'basket', doing: 'carrying a basket', along: -1.0, side: -0.4 }] },
  errand: { after: `${CC} p. 389`, pace: 1.55, members: [
    { who: 'man', carry: 'papers', doing: 'going about his business', along: 0, side: 0 }] },
  strollers: { after: `${CC} p. 390`, pace: 1.05, toward: true, tier: 'desktop', members: [
    { who: 'man', doing: 'walking through the ruins', along: 0, side: 0.3 },
    { who: 'man', doing: 'walking through the ruins', along: -0.5, side: -0.45 },
    { who: 'girl', doing: 'walking with her father', along: -1.2, side: 0 }] },
});
export const AFTER_WALKING = Object.freeze(['sightseers', 'salvage', 'errand', 'strollers']);

const deg = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
const round2 = (x) => Math.round(x * 100) / 100;
const finite = (m) => m !== null && m !== undefined && Number.isFinite(m);

/** What the visitor's street is after the fire: 'burnt' (it burned), 'outside', or 'none' (before the clock). */
export function afterKind(burnedAt, minute, clock = afterClock()) {
  if (!Number.isFinite(minute) || minute < clock.from - 60) return 'none';
  return finite(burnedAt) && burnedAt <= minute ? 'burnt' : 'outside';
}

/**
 * THE PLAN, after the fire. `visitor` { e, n }, `minute`, `catchAt(e, n)`, `finder` (fire-scenes.js
 * createStreetFinder), `kerfoot` the data's shanty ({ e, n, heading_deg, width_m, depth_m, from,
 * to }) or null, `seq` the plan's number. A jaunt stage ({ cast, props }) as fire-scenes.js gives.
 */
export function planAfter({ visitor, minute, catchAt = () => null, finder, kerfoot = null, seq = 0, clock = afterClock() } = {}) {
  const anchor = visitor && Number.isFinite(visitor.e) && Number.isFinite(visitor.n) ? { e: visitor.e, n: visitor.n } : null;
  const none = (why) => ({ id: null, kind: 'none', why, anchor, stage: null });
  if (!anchor || !finder) return none('nowhere');
  const cast = [], props = [];
  // Kerfoot's: men about the shanty's door, as the engraving has them (Andreas v3 p. 62).
  const k = kerfoot && kerfootUp(kerfoot, minute) ? kerfoot : null;
  const nearKerfoot = k && Math.hypot(anchor.e - k.e, anchor.n - k.n) < KERFOOT_M;
  if (nearKerfoot) cast.push(...kerfootCast(k, `${seq}`));
  const near = finder.nearest(anchor.e, anchor.n);
  if (!near) return nearKerfoot ? stageOf('kerfoot', `kerfoot:${seq}`, anchor, null, cast, props) : none('no street');
  const { c, s } = near;
  const [se, sn] = alongChain(c, s);
  const kind = afterKind(catchAt(se, sn), minute, clock);
  if (kind === 'none') return none('before the clock');
  const key = `${c.id}:${Math.round(s / 10)}:${kind}`;
  const seed = (x) => hash01(`after:${key}:${seq}:${x}`);
  const dir = seed('dir') < 0.5 ? 1 : -1;
  const head = Math.max(1, Math.min(c.len - 1, s - dir * BACK_M)), foot = Math.max(1, Math.min(c.len - 1, s + dir * AHEAD_M));
  const span = Math.abs(foot - head);
  const walkOff = c.width / 2 + Math.max(0.9, (c.walk || 2.4) / 2);
  const walks = span >= MIN_STRETCH_M && Math.abs(s - head) >= END_CLEAR_M && Math.abs(foot - s) >= END_CLEAR_M;
  const groups = walks ? (kind === 'burnt' ? AFTER_WALKING : ['errand', 'sightseers']) : [];
  groups.forEach((g, gi) => {
    const spec = AFTER_GROUPS[g];
    const a0 = spec.toward ? foot : head, a1 = spec.toward ? head : foot;
    const pace = spec.pace, walkT = span / pace;
    const period = walkT * 1.15 + GAP_S + 2 + seed(`p${gi}`) * 8;
    const offset = (gi / groups.length) * period + seed(`o${gi}`) * 4;
    spec.members.forEach((mb, mi) => {
      const dress = DRESS[mb.who][Math.floor(seed(`d${gi}:${mi}`) * DRESS[mb.who].length)];
      const path = stretch(c, a0 + Math.sign(a1 - a0) * mb.along, a1 + Math.sign(a1 - a0) * mb.along, walkOff + mb.side).map(([e, n]) => [round2(e), round2(n)]);
      const start = path[0], heading = round2(deg(path[1][0] - start[0], path[1][1] - start[1]));
      const beats = [];
      if (offset > 0.5) beats.push({ t: 0, hide: true });
      for (let t = offset; t + walkT * 1.1 + 1 <= LOOP_S - 6; t += period) {
        beats.push({ t: round2(t), place: start, heading, show: true, walk: path.slice(1), pace });
        beats.push({ t: round2(t + walkT * 1.1 + 1), hide: true });
      }
      cast.push({ extra: `after_roam_${g}_${mi}`, dress, name: `${WHO[mb.who]} ${mb.doing} (unnamed)`, at: start, heading,
        ...(mb.carry ? { carry: mb.carry } : {}), ...(spec.tier ? { tier: spec.tier } : {}), after: spec.after, beats });
    });
  });
  if (kind === 'burnt' && !nearKerfoot) {
    // Two men met on the walk, talking it over ("How did you come out of it?", C&C p. 390).
    const [e, n, de, dn] = alongChain(c, Math.max(1, Math.min(c.len - 1, s + dir * 10)));
    const side = seed('side') < 0.5 ? 1 : -1, edge = c.width / 2 + Math.max(0.8, (c.walk || 2.4) * 0.45);
    const pe = e + dn * side * edge, pn = n - de * side * edge;
    for (let i = 0; i < 2; i++) {
      const sx = i ? 0.55 : -0.55, face = round2(deg(de * (i ? -1 : 1), dn * (i ? -1 : 1)));
      cast.push({ extra: `after_roam_meet_${i}`, dress: MEN[Math.floor(seed(`m${i}`) * MEN.length)], name: 'A man meeting a neighbour in the ruins (unnamed)',
        at: [round2(pe + de * sx), round2(pn + dn * sx)], heading: face, after: `${CC} p. 390`,
        beats: [{ t: 1 + i * 2.5, talk: true }, { t: 9 + i * 2.5, talk: false }, { t: 15 + i * 3, talk: true }, { t: 24 + i * 3, talk: false }] });
    }
    // Gazers at the walk's back edge, looking into the ruin behind it.
    const [ge, gn, gde, gdn] = alongChain(c, Math.max(1, Math.min(c.len - 1, s - dir * 12)));
    const gside = -side, back = c.width / 2 + Math.max(1.2, (c.walk || 2.4) - 0.5);
    const look = round2(deg(gdn * gside, -gde * gside));
    for (let i = 0; i < 3; i++) {
      const along = (i - 1) * 0.9, who = i === 1 ? 'woman' : 'man';
      cast.push({ extra: `after_roam_gaze_${i}`, dress: DRESS[who][Math.floor(seed(`g${i}`) * DRESS[who].length)], name: `${WHO[who]} looking at the ruins (unnamed)`,
        at: [round2(ge + gde * along + gdn * gside * back), round2(gn + gdn * along - gde * gside * back)], heading: round2((look + (i - 1) * 7 + 360) % 360),
        after: `${CC} p. 390`, beats: [], ...(i === 2 ? { tier: 'desktop' } : {}) });
    }
    // T-4171: two men clearing a ruin behind the walk with shovels, by day from the Wednesday, when
    // the ruins had cooled enough to work in (Kerfoot's shanty, the Tuesday, stood in the street
    // because the walls were "too hot", Andreas vol. 3 p. 61). The crews and their work are
    // reconstructed (L-1871-after-fire-3863): the accounts read tell of the safes "strewn" in the
    // ruins, "two or three score to every block" (C&C p. 394), not of who dug them out.
    if (salvageAt(minute) && seed('dig') < 0.7) {
      const [ce, cn, cde, cdn] = alongChain(c, Math.max(1, Math.min(c.len - 1, s - dir * 30)));
      const into = c.width / 2 + (c.walk || 2.4) + 3.4;
      const pe3 = ce + cdn * side * into, pn3 = cn - cde * side * into, face = round2(deg(cdn * side, -cde * side));
      for (let i = 0; i < 2; i++) {
        cast.push({ extra: `after_roam_dig_${i}`, dress: MEN[Math.floor(seed(`dig${i}`) * 4)], name: 'A man clearing a ruin (unnamed)',
          at: [round2(pe3 + cde * (i ? 1.6 : -0.2)), round2(pn3 + cdn * (i ? 1.6 : -0.2))], heading: round2((face + (i ? 24 : -10) + 360) % 360),
          task: 'shovel_rubble', after: `${CC} p. 394`, beats: [], ...(i ? { tier: 'desktop' } : {}) });
      }
    }
    // Relic boys in a cellar behind the walk, crouched over the ashes, a basket by them (C&C p. 397).
    if (seed('relic') < 0.6) {
      const [re, rn, rde, rdn] = alongChain(c, Math.max(1, Math.min(c.len - 1, s + dir * 24)));
      const into = c.width / 2 + (c.walk || 2.4) + 2.2;
      const pe2 = re + rdn * side * into, pn2 = rn - rde * side * into, face = round2(deg(-rdn * side, rde * side));
      for (let i = 0; i < 2; i++) {
        cast.push({ extra: `after_roam_relic_${i}`, dress: 'child_boy_1904', name: 'A boy hunting relics in a cellar (unnamed)',
          at: [round2(pe2 + rde * (i ? 1.1 : 0)), round2(pn2 + rdn * (i ? 1.1 : 0))], heading: round2((face + (i ? 160 : 0)) % 360), pose: 'crouch',
          after: `${CC} p. 397`, beats: [], ...(i ? { tier: 'desktop' } : {}) });
      }
      props.push({ kind: 'basket', at: [round2(pe2 + rde * 0.55 + rdn * side * 0.6), round2(pn2 + rdn * 0.55 - rde * side * 0.6)], heading: face });
    }
  }
  if (!cast.length) return { ...none('a short street'), kind };
  return stageOf(nearKerfoot ? 'kerfoot' : kind, key, anchor, c, cast, props, seq);
}

/** T-4171: whether men are at work clearing the ruins at `minute`: by day (7:00 to 17:30) from the Wednesday. */
export const SALVAGE_FROM = '1871-10-11T07:00';
export function salvageAt(minute) {
  if (!finite(minute) || minute < minutesOf(SALVAGE_FROM)) return false;
  const h = (((minute % DAY) + DAY) % DAY) / HOUR;
  return h >= 7 && h < 17.5;
}

function stageOf(kind, key, anchor, c, cast, props, seq = 0) {
  return { id: `after-roam:${key}:${seq}`, kind, anchor, street: c ? (c.name ?? c.id) : null,
    stage: { liberty: 'L-1871-after-fire-3863', cast, props } };
}

/** Whether the shanty stands at `minute` (from the morning it went up to the day it was moved). */
export function kerfootUp(k, minute) {
  const from = typeof k?.from === 'string' ? minutesOf(k.from) : -Infinity, to = typeof k?.to === 'string' ? minutesOf(k.to) : Infinity;
  return Number.isFinite(k?.e) && Number.isFinite(k?.n) && minute >= from && minute <= to;
}

/** The shanty's door, local [e, n], and the way out of it (bearing). */
export function kerfootDoor(k) {
  const h = ((k.heading_deg ?? 180) * Math.PI) / 180, half = (k.depth_m ?? 3.66) / 2;
  return { e: k.e + Math.sin(h) * half, n: k.n + Math.cos(h) * half, out: (k.heading_deg ?? 180) % 360 };
}

/** The men at Kerfoot's door, as the engraving stands them: one in the doorway, the rest before it. */
export function kerfootCast(k, seq = '0') {
  const door = kerfootDoor(k), h = (door.out * Math.PI) / 180;
  const fe = Math.sin(h), fn = Math.cos(h), re = Math.cos(h), rn = -Math.sin(h);   // out, and to the right looking out
  const at = (out, right) => [round2(door.e + fe * out + re * right), round2(door.n + fn * out + rn * right)];
  const toDoor = (p) => round2(deg(door.e - p[0], door.n - p[1]));
  const spots = [
    { out: 0.35, right: 0, face: door.out, doing: 'standing in the doorway of the office' },
    { out: 1.6, right: -1.5, doing: 'waiting at the real estate office' },
    { out: 2.4, right: 1.4, doing: 'reading the notices of removal' },
    { out: 3.1, right: 2.6, doing: 'talking over the news', talk: true },
    { out: 3.3, right: 3.6, doing: 'talking over the news', tier: 'desktop' },
    { out: 2.8, right: -3.4, doing: 'come to find a new address', tier: 'desktop' },
  ];
  return spots.map((sp, i) => {
    const p = at(sp.out, sp.right);
    const heading = Number.isFinite(sp.face) ? round2(sp.face) : i === 4 ? round2(deg(-re, -rn)) : toDoor(p);
    return { extra: `after_roam_kerfoot_${i}`, dress: MEN[Math.floor(hash01(`kerfoot:${seq}:${i}`) * MEN.length)], name: `A man ${sp.doing} (unnamed)`,
      at: p, heading, after: 'Andreas vol. 3 pp. 61-62', ...(sp.tier ? { tier: sp.tier } : {}),
      beats: sp.talk ? [{ t: 2, talk: true }, { t: 11, talk: false }, { t: 18, talk: true }, { t: 27, talk: false }] : [] };
  });
}

/** Whether a plan still holds: the visitor within REPLAN_M of it, its loop not run out, its street's kind the same. */
export function afterHolds(plan, { visitor, minute, clock = 0, catchAt = () => null, finder, kerfoot = null } = {}) {
  if (!plan?.anchor || !visitor) return false;
  if (Math.hypot(visitor.e - plan.anchor.e, visitor.n - plan.anchor.n) > REPLAN_M) return false;
  if (plan.kind !== 'none' && clock >= LOOP_S - 5) return false;
  const k = kerfoot && kerfootUp(kerfoot, minute) && Math.hypot(plan.anchor.e - kerfoot.e, plan.anchor.n - kerfoot.n) < KERFOOT_M;
  if ((plan.kind === 'kerfoot') !== !!k) return false;
  if (plan.kind === 'kerfoot') return true;
  const near = finder?.nearest?.(plan.anchor.e, plan.anchor.n);
  const kind = near ? afterKind(catchAt(...alongChain(near.c, near.s).slice(0, 2)), minute) : 'none';
  return plan.kind === 'none' ? kind === 'none' : kind === plan.kind;
}

// ── the crowd after the fire (fire-crowd.js after mode) ─────────────────────────────────────
/**
 * People a metre of street after the fire, by the day: the burnt streets full of sightseers from
 * the Tuesday (C&C pp. 389-391: "the population poured" through them), fewer by the Friday; the
 * streets outside the fire, the town's ordinary few. Shares of who they are.
 */
export const AFTER_CROWD = Object.freeze({
  burnt: Object.freeze({ density: 0.22, fall_per_day: 0.18 }),
  outside: Object.freeze({ density: 0.07, fall_per_day: 0 }),
  kinds: Object.freeze([['sightseer', 0.55], ['hurry', 0.25], ['laden', 0.2]]),
});

/** The crowd's density on a street at `minute`, burnt or not. */
export function afterDensity(burnt, minute, clock = afterClock()) {
  const b = burnt ? AFTER_CROWD.burnt : AFTER_CROWD.outside;
  const days = Math.max(0, (minute - clock.from) / DAY);
  return b.density * Math.max(0.35, 1 - b.fall_per_day * days);
}
