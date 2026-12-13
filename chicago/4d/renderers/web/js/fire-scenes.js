// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-scenes.js — T-3816, third part: the fire night's scenes about the visitor in free roam,
 * played on a loop, wherever in the city they stand.
 *
 * The owner, 2026-11-28: "Yes you can do things like this on a loop through the blocks, and
 * duplicate those scenes as appropriate in the city" and "like the firemen could be on a loop / So
 * you could stand and see them pass". The jaunt's stops stage their scenes once, at their place
 * (jaunt-stage.js, T-3814); the night's crowd is drawn past 28 m (fire-crowd.js, the first part).
 * This is the near ground between them in free roam: on the street the visitor stands in, small
 * groups of whole figures out of the accounts pass them, walking a stretch of the street and
 * beginning it again out of sight, so a visitor who stands still sees them go by again and again,
 * and one who walks on finds the same kinds of scene on the next block.
 *
 * What they are, by the minutes until the fire reaches the visitor's street (fire-map.js catchAt):
 *
 *   AHEAD (the fire due within two hours): families going away from it with what they could
 *     carry, along the walk on their right, the way the fire reaches later: a man dragging a
 *     trunk on a cord with a boy beside him, a sick woman borne in a doubled mattress by two men,
 *     bundles on shoulders and in arms, a feather bed on a man's back and a canary in its cage
 *     (Andreas vol. 2 pp. 729, 732, 734, 746); a few going the other way to look at it (Goodspeed
 *     1871 pp. 292-293, "counter-currents"); and, with half an hour or more in hand, a mother and
 *     child sitting at the walk's edge by their goods ("Every block or two we would sit down on
 *     the edge of the sidewalk, and rest until the fire made us move onward", A p. 746). Within a
 *     quarter hour of it, they hurry.
 *   WATCHING (the fire burning but not due here for hours, or never): people stood at the walk's
 *     edge looking toward it, quiet ("Very little was said by anyone", A p. 746), and sightseers
 *     going toward it along their walk.
 *   FLEEING (the fire come to the visitor's street, up to FLEE_MIN minutes): people running out
 *     of it with what they hold in their arms ("A mob of men and women, all screaming and
 *     shouting, ran about wildly", Frear, A p. 736), and others hurrying under bundles.
 *   Behind it (the burnt district), and before the barn catches: none.
 *
 * `planScenes` is pure (no three.js, no DOM): it gives a jaunt stage (jaunt-stage.js) to play,
 * `{ id, stage: { cast, props } }`, each castmate an unnamed figure whose beats loop: shown at
 * the head of the stretch inside a building's front (INSIDE_M, T-3553), walked out across the walk
 * and along it to its foot, in at a front there and hidden, and placed back, for LOOP_S seconds.
 * The page (main.js) builds it in a stage of its own, plays it, and plans again when the
 * visitor has walked off the block, when the fire changes what the street is, or when the loop
 * runs out. Reconstructed throughout (liberty L-1871-fire-night-3814): who, and exactly where, is
 * a seeded draw; the kinds of people, what they carried and which way they went are the accounts'.
 */
import { streetChains, alongChain, stretch, withEnds, hash01 } from './fire-crowd.js';
import { minutesOf } from './fire-map.js';
import { castAt, PACES as STAGE_PACES } from './jaunt-stage.js';
export { hash01 };

/** How long one plan loops (s), after which it is planned again where the visitor is. */
export const LOOP_S = 480;
/** A plan holds while the visitor is within this of where it was made (m). */
export const REPLAN_M = 60;
/** The street a plan is made on is the nearest within this (m); none further. */
export const STREET_NEAR_M = 45;
/** The stretch the groups walk: from this far behind the visitor (toward the fire) ... */
export const BACK_M = 38;
/** ... to this far ahead of them (m). */
export const AHEAD_M = 44;
/** The shortest stretch worth a scene (m). */
export const MIN_STRETCH_M = 34;
/** The stretch's ends are at least this far along from the visitor (m). */
export const END_CLEAR_M = 26;
/** AHEAD: the fire due at the visitor's street within this many minutes. */
export const AHEAD_MIN = 120;
/** Within this, the groups hurry. */
export const HURRY_MIN = 15;
/** With this much in hand or more, some sit and rest. */
export const REST_MIN = 30;
/**
 * T-3553 (the owner, 2026-11-29, at the fire's edge: "watch people materialize and fade in and out
 * in front of me"): how far inside the building line a group is shown and hidden (m): they come
 * out of a front, cross the walk to their line and go in at another, never shown in the open.
 */
export const INSIDE_M = 2;
/** Seconds between a group's hiding at the stretch's foot and showing again at its head. */
export const GAP_S = 4;

const FIRE_START_MIN = minutesOf('1871-10-08T21:00');

const MEN = ['mahoney_patrick_1835', 'bardwell_otis_1835', 'peck_philip_1835', 'anonymous_working_driver_1904', 'glessner_john_j_1904'];
const WOMEN = ['reynolds_mary_1904_maid', 'ryan_kate_1904_cook', 'flynn_mary_1835_dress_study'];
const DRESS = { man: MEN, woman: WOMEN, boy: ['child_boy_1904'], girl: ['child_girl_1904'] };
const WHO = { man: 'A man', woman: 'A woman', boy: 'A boy', girl: 'A girl' };

/**
 * The groups that walk, each a few people one behind another (`along`, m behind the first) and
 * side by side (`side`, m to the right), at the slowest's pace (m/s), from the accounts (`after`).
 * `tier: 'desktop'` is left out at the Light tier (phones keep the scene with fewer).
 */
export const GROUPS = Object.freeze({
  trunk: { after: 'A p. 734', pace: 1.2, members: [
    { who: 'man', carry: 'trunk', doing: 'dragging a trunk', along: 0, side: 0 },
    { who: 'boy', doing: 'going with his father', along: 0.4, side: -0.8 }] },
  bundles: { after: 'A pp. 729, 734', pace: 1.45, members: [
    { who: 'man', carry: 'bundle', doing: 'carrying a bundle of clothes', along: 0, side: 0.4 },
    { who: 'woman', carry: 'shawl_bundle', doing: 'carrying what she could', along: 0.2, side: -0.5 },
    { who: 'girl', doing: 'going with her mother', along: -1.1, side: -0.3 }] },
  featherbed: { after: 'A p. 746', pace: 1.3, members: [
    { who: 'man', carry: 'featherbed', doing: 'carrying a feather bed', along: 0, side: 0.3 },
    { who: 'woman', carry: 'birdcage', doing: 'carrying a canary in its cage', along: -1.3, side: -0.4 }] },
  mattress: { after: 'A p. 734', pace: 1.1, tier: 'desktop', members: [
    { who: 'man', doing: 'carrying a sick neighbour', along: 0, side: 0, bearer: 'lead' },
    { who: 'man', doing: 'carrying a sick neighbour', along: -2.45, side: 0, bearer: 'tail' },
    { who: 'woman', doing: 'carried in her mattress, sick', along: -1.225, side: 0, borne: true }] },
  goods: { after: 'A pp. 729, 732', pace: 1.6, tier: 'desktop', members: [
    { who: 'man', carry: 'papers', doing: 'carrying his papers', along: 0, side: 0.2 },
    { who: 'woman', carry: 'basket', doing: 'carrying a basket', along: -0.9, side: -0.4 }] },
  // Where it burns: running out of it, what they hold in their arms (A p. 736, Frear).
  runners: { after: 'A p. 736', pace: 3.2, members: [
    { who: 'man', carry: 'bundle', doing: 'running from the fire', along: 0, side: 0.3 },
    { who: 'woman', carry: 'shawl_bundle', doing: 'running from the fire', along: -1.6, side: -0.4 },
    { who: 'man', doing: 'running from the fire', along: -3.4, side: 0.1 }] },
  // The counter-current: toward the fire, on the other walk (their own right).
  sightseers: { after: 'Goodspeed pp. 292-293', pace: 1.6, toward: true, members: [
    { who: 'man', doing: 'going to see the fire', along: 0, side: 0.3 },
    { who: 'man', doing: 'going to see the fire', along: -0.6, side: -0.5 }] },
});

/** The groups that walk, by what the street is: AHEAD and WATCHING. */
export const WALKING = Object.freeze({
  ahead: ['trunk', 'bundles', 'featherbed', 'mattress', 'sightseers'],
  fleeing: ['runners', 'bundles', 'goods'],
  watching: ['sightseers', 'bundles'],
});
/** FLEEING: the fire at the visitor's street, burning there up to this many minutes. */
export const FLEE_MIN = 45;

/**
 * T-3816, the last part (the owner, 2026-11-28: "lots of things could do that and then you would
 * have chaotic traffic the way I imagine it is"): the street's traffic, on the same loop. Each
 * mover is a town team the stage takes (`team`, a row of data/transport/driven/loops.json, its
 * teamster walking at its head) or a man on a saddle horse (`rider`), driven along the roadway's
 * lane on its right, from the accounts (`after`, Andreas vol. 2):
 *   express   an express wagon with a household's goods, at a trot ("Expressmen ... asking from
 *             twenty to fifty dollars for conveying a small load a few blocks", A p. 729);
 *   dray      a heavy load of a store's goods at a walk ("The draymen and expressmen ... hurried
 *             their heavy teams", A p. 756; "A large truck, loaded with ready-made clothing", A p. 725);
 *   burning   a load alight on its wagon ("Loads of goods passed us, repeatedly, that were
 *             burning on the trucks", Frear, A p. 736), only within a quarter hour of the fire;
 *   empty     an express wagon going back toward the fire for another load (A pp. 729, 757:
 *             carters taking load after load at a price);
 *   rider     a man riding his horse out of it (horses in the streets, "Droves of horses ...
 *             moving under some sort of guidance to a place of safety", A p. 734);
 *   runaway   the one runaway, once a loop where the fire has come to the street ("a horse came
 *             tearing down the avenue ... This was the only runaway I saw", White, A p. 730).
 * `tier: 'desktop'` is left out at the Light tier: a phone keeps an express wagon, a dray and a
 * rider. Which team stands for which is a choice of the reconstruction (any of the 1871 rows
 * would do), kept the same plan to plan so a team is not built again.
 */
export const MOVERS = Object.freeze({
  // T-3830 (the owner, 2026-11-28: "like the firemen could be on a loop / So you could stand and see
  // them pass"): a steam fire engine and a hose carriage (fire-engines.js on a town team), their
  // companies riding on them and, beside the carriage, running; toward the fire until the Water
  // Works has burned, and after it toward the river (`engine`: their lane is the river's then,
  // riverLane): "seventeen steam engines, fifty-four hose carts" (A p. 702); "After the Water Works
  // burned, the firemen could do little good with their engines, except on the banks of the river"
  // (A p. 710). Their crews (`crew`: where each rides, vehicle-local; `run`: beside it on foot). A
// phone keeps the engine with its driver and engineer; the hose carriage is the desktop tiers'.
  engine: { team: 'brewery_wagon_canal_1871', body: 'steamer', pace: 4.2, toward: true, engine: true, after: 'A pp. 702, 710',
    crew: [{ key: 'driver', seat: [0.2, 1.49, 1.16] }, { key: 'engineer', seat: [0.22, 0.52, -1.66], pose: 'stand' },
      { key: 'box', seat: [-0.2, 1.49, 1.16], tier: 'desktop' }] },
  hose: { team: 'grocer_wagon_lake_street_1871', body: 'hose_carriage', pace: 4.2, toward: true, engine: true, tier: 'desktop', after: 'A pp. 702, 710',
    crew: [{ key: 'driver', seat: [0, 1.59, 1.04] }, { key: 'step_l', seat: [0.3, 0.5, -1.62], pose: 'stand' },
      { key: 'step_r', seat: [-0.3, 0.5, -1.62], pose: 'stand', tier: 'desktop' }, { key: 'runner', run: [1.6, -2.4], tier: 'desktop' }] },
  express: { team: 'express_wagon_south_clark_1871', load: 'load_household', pace: 3.0, after: 'A p. 729' },
  dray: { team: 'grocer_wagon_twelfth_1871', load: 'load_dry_goods', pace: 1.7, after: 'A pp. 725, 756' },
  burning: { team: 'livery_wagon_south_wabash_1871', load: 'load_household', burning: true, pace: 2.6, tier: 'desktop', after: 'A p. 736' },
  empty: { team: 'milk_wagon_west_madison_1871', pace: 2.6, toward: true, tier: 'desktop', after: 'A pp. 729, 757' },
  rider: { rider: true, pace: 4.2, after: 'A p. 734' },
  runaway: { team: 'livery_wagon_west_lake_1871', pace: 9.5, loose: true, once: true, tier: 'desktop', after: 'A p. 730' },
});
/** The movers by what the street is (and, ahead of the fire, by how near it is). */
export const TRAFFIC = Object.freeze({
  ahead: ['engine', 'hose', 'express', 'dray', 'empty', 'rider'],
  hurry: ['engine', 'hose', 'express', 'burning', 'dray', 'rider', 'empty'],
  fleeing: ['express', 'burning', 'rider', 'runaway'],
  watching: ['engine', 'hose', 'express', 'empty', 'rider'],
});
/** T-3830: the Water Works burned at 3:20 Monday morning (the Board of Public Works' report, A p. 742). */
export const WATER_WORKS_MIN = minutesOf('1871-10-09T03:20');
/** T-3830: the rain that ended the fire, 11 Monday night (A p. 742): no engines after it. */
export const RAIN_MIN = minutesOf('1871-10-09T23:00');
/** T-3830: after the Water Works, engines pass on a street only this near the river (m). */
export const RIVER_NEAR_M = 500;
/** T-3830: after the Water Works, a visitor this near a bridge's end finds an engine drafting there (m). */
export const DRAFT_NEAR_M = 70;
/** T-3830: the firemen's figure and dress. */
export const FIREMAN_DRESS = 'anonymous_working_driver_1904';
export const FIREMAN_WEAR = 'fireman_1871';
/** The movers' stretch: from this far behind the visitor (toward the fire) to this far ahead (m). */
export const TEAM_BACK_M = 70;
export const TEAM_AHEAD_M = 80;
/** A mover's way begins and ends at least this far along from the visitor (m). */
export const TEAM_END_CLEAR_M = 40;
/** Room kept between one mover and the next in a lane, front to back (m): a team and its wagon
 *  are about 7 m long, so a faster one following never runs into the one ahead. */
export const TEAM_GAP_M = 11;
/** A mover is out of sight this long after it reaches the foot of its way (s). */
export const ARRIVE_S = 0.5;
/** The rider: the 1904 working driver's dress (the one figure the riding gate seats for 1871). */
export const RIDER_DRESS = 'anonymous_working_driver_1904';
/** The rider's horse's coat (horse-coats.json: a group palette, or one drawn from its name). */
export const RIDER_COAT = 'fire_roam_rider';

/**
 * The jaunt's own scenes in free roam (the owner, 2026-11-29: "is there anything from the jaunts
 * ... that should also be in the great fire roaming? please add anything"). Each Great Fire stop
 * stages its place at its hour (the barn's neighbours, the Court House's prisoners and runaway,
 * the Sherman House's guests, Field, Leiter's loaders, the goods at the Ogden house and the old
 * cemetery, ...). In free roam, a visitor within STOP_NEAR_M of a stop's stand, from
 * STOP_BEFORE_MIN before its hour (never before the barn catches) to STOP_AFTER_MIN after it, finds that scene played there (the
 * student telling, the-great-fire.json, never the 18+ one), held at its end, and played again when
 * they come back to it. Where the stop's scene takes its own teams (the Court House's runaway and
 * load alight, the Sherman House's wagon, Field, Leiter's express wagon) it is the street's only
 * traffic; elsewhere the street's traffic goes on about it, and the plan's own groups give way.
 */
export const STOP_NEAR_M = 90;
/** Once a stop's scene is playing, it holds until the visitor is this far off (m). */
export const STOP_KEEP_M = 130;
export const STOP_BEFORE_MIN = 10;
export const STOP_AFTER_MIN = 45;

/** The jaunt's stops as free roam plays them: { id, anchor, m, stage, caption, teams }. */
export function stopScenes(jaunt, anchorAt) {
  const out = [];
  for (const st of jaunt?.stops ?? []) {
    const m = minutesOf(`${st.date}T${st.hour}`), a = st.destination?.kind === 'anchor' ? anchorAt(st.destination.id) : null;
    if (!Number.isFinite(m) || !a || !Array.isArray(st.stage?.cast) || !st.stage.cast.length) continue;
    out.push({ id: st.id, anchor: { e: a.local_e ?? a.e, n: a.local_n ?? a.n }, m, stage: st.stage, caption: st.stage.caption ?? null,
      teams: Array.isArray(st.stage.teams) && st.stage.teams.length > 0 });
  }
  return out;
}

/**
 * T-4149 (the owner's 1871 walk, 2026-12-11, at Crosby's at three and the Sherman House at ten
 * past two: "people idle and walk calmly"; the acceptance: "people near the fire front hurry away
 * from it carrying bundles ... and nobody idles beside a burning building"). A stop's scene is the
 * jaunt's own, staged for its hour: a few stood watching the building go, the rest getting away,
 * their walks ending a few metres off where the jaunt's visitor stands. Free roam plays it for
 * STOP_AFTER_MIN after the hour, with the fire come to that very street. So in free roam, where
 * the fire is on a castmate's place (its catch from FRONT_BEHIND_MIN before the roam's minute to
 * FRONT_AHEAD_MIN after it), they watch a moment and go: the watchers after WATCH_S (staggered,
 * a second or two apart), the walkers on from the end of their own walk, each along the street the
 * way the fire reaches later (awayAlong) for LEAVE_M at a hurry, and in at a building's front
 * there (INSIDE_M, T-3553), out of sight. Where the fire passed long since (the Sands, the Tribune,
 * Field, Leiter's at eight, the Ogden house) or never comes (the old cemetery), and anyone the
 * scene gives a part of its own (riding, borne, wading, up on a roof, seated, at a task), the
 * scene stays as the jaunt stages it. Reconstructed (L-1871-fire-night-3814): who goes and when
 * is a seeded choice; that people went from the fire with what they held is the accounts'.
 */
export const WATCH_S = 5;
export const LEAVE_M = 70;
export const FRONT_BEHIND_MIN = 90;
export const FRONT_AHEAD_MIN = 20;

/** When a castmate's own beats are done (s): their last walk's end, or their last beat. */
function beatsEnd(c) {
  let end = 0;
  for (const b of c.beats ?? []) {
    if (!Number.isFinite(b.t)) continue;
    let t = b.t;
    if (Array.isArray(b.walk) && b.walk.length) {
      const way = [castAt(c, b.t), ...b.walk.map((q) => (Array.isArray(q) ? { e: q[0], n: q[1] } : q))];
      let len = 0;
      for (let i = 1; i < way.length; i++) len += Math.hypot(way[i].e - way[i - 1].e, way[i].n - way[i - 1].n);
      const speed = Number.isFinite(b.pace) ? b.pace : STAGE_PACES[b.pace] ?? 1.3;
      t += len / Math.max(0.3, speed);
    }
    end = Math.max(end, t);
  }
  return end;
}

/**
 * The stop's scene as free roam plays it at `minute` (see WATCH_S): the same stop with its
 * stage's cast given their way off where the fire is on them, and `leaves: true` when any is.
 */
export function roamStop(stop, { minute, catchAt = () => null, finder = null } = {}) {
  if (!stop?.stage?.cast || !Number.isFinite(minute) || !finder) return stop;
  const front = (e, n) => { const m = catchAt(e, n); return finite(m) && m >= minute - FRONT_BEHIND_MIN && m <= minute + FRONT_AHEAD_MIN; };
  let goes = 0;
  const cast = stop.stage.cast.map((c) => {
    // A part of the scene's own: kept as the jaunt stages it.
    if (c.person || c.ride || c.bier || c.mount || Number.isFinite(c.wade) || (Number.isFinite(c.up) && c.up > 0.5)
      || (c.pose && c.pose !== 'stand') || (c.beats ?? []).some((b) => b.borne || b.act || b.hands || (b.pose && b.pose !== 'stand'))) return c;
    const end = beatsEnd(c);
    const at = castAt(c, end + 0.01);
    if (at.hidden || !front(at.e, at.n)) return c;
    const near = finder.nearest(at.e, at.n);
    if (!near) return c;
    const { c: ch, s } = near;
    const dir = awayAlong(ch, s, catchAt, towardFire(at.e, at.n, minute, catchAt));
    const s1 = Math.max(1, Math.min(ch.len - 1, s + dir * LEAVE_M));
    if (Math.abs(s1 - s) < 20) return c;
    const k = goes++;
    const off = ch.width / 2 + Math.max(0.9, (ch.walk || 2.4) / 2) + (hash01(`${stop.id}:${c.extra ?? k}:lane`) - 0.5) * 0.8;
    const way = withEnds(ch, s, s1, stretch(ch, s, s1, off), INSIDE_M, ch.walk || 2.4).slice(2).map(([e, n]) => [round2(e), round2(n)]);
    const still = !(c.beats ?? []).some((b) => Array.isArray(b.walk));
    const t = round2(Math.max(end, 0) + (still ? WATCH_S + k * 1.6 + hash01(`${stop.id}:${c.extra ?? k}:watch`) * 2 : 0.6 + hash01(`${stop.id}:${c.extra ?? k}:on`) * 1.2));
    const len = pathLen([[at.e, at.n], ...way]);
    const pace = c.dress && /child/.test(c.dress) ? 'brisk' : 'hurry';
    const speed = STAGE_PACES[pace] ?? 2;
    return { ...c, beats: [...(c.beats ?? []), { t, walk: way, pace }, { t: round2(t + len / speed + 0.8), hide: true }] };
  });
  return goes ? { ...stop, stage: { ...stop.stage, cast }, leaves: true } : stop;
}

/**
 * T-3830 (the owner, 2026-12-04, on Forquer Street): free roam's own fire scenes, the ones that are
 * no stop of the jaunt (data/fire/1871_scenes.json, written by the jaunt's build.py: the "Chicago"
 * No. 5 at its plug at Forquer and Jefferson at 9:35). Each is played as a stop's scene is, from
 * its stand at its hour: the same { id, anchor, m, stage, caption, teams }.
 */
export function roamScenes(doc) {
  const out = [];
  for (const sc of doc?.scenes ?? []) {
    const m = minutesOf(`${sc.date}T${sc.hour}`), at = sc.stand;
    if (!Number.isFinite(m) || !Number.isFinite(at?.e) || !Number.isFinite(at?.n) || !Array.isArray(sc.stage?.cast) || !sc.stage.cast.length) continue;
    out.push({ id: `roam:${sc.id}`, anchor: { e: at.e, n: at.n }, m, stage: sc.stage, caption: sc.stage.caption ?? null,
      teams: Array.isArray(sc.stage.teams) && sc.stage.teams.length > 0 });
  }
  return out;
}

/** The stop whose scene plays for `visitor` at `minute`: the nearest in its hour within reach
 *  (STOP_KEEP_M for the one already playing, `current`), or null. */
export function stopAt(stops, { visitor, minute, current = null } = {}) {
  // Nobody comes out to watch before nine, when the barn is ablaze (free roam opens at 8:50).
  if (!visitor || !Number.isFinite(minute) || minute < FIRE_START_MIN) return null;
  let best = null;
  for (const st of stops ?? []) {
    if (minute < st.m - STOP_BEFORE_MIN || minute > st.m + STOP_AFTER_MIN) continue;
    const d = Math.hypot(visitor.e - st.anchor.e, visitor.n - st.anchor.n);
    if (d > (st.id === current ? STOP_KEEP_M : STOP_NEAR_M)) continue;
    if (!best || d < best.d) best = { st, d };
  }
  return best?.st ?? null;
}

/** What the street is for scenes, `m` minutes until the fire reaches it (null: never). */
export function streetKind(dm, minute) {
  if (!Number.isFinite(minute) || minute < FIRE_START_MIN) return 'none';
  if (dm === null || !Number.isFinite(dm) || dm > AHEAD_MIN) return 'watching';
  if (dm > 0) return 'ahead';
  if (dm > -FLEE_MIN) return 'fleeing';
  return 'none';
}

const deg = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
const round2 = (x) => Math.round(x * 100) / 100;
const finite = (m) => m !== null && m !== undefined && Number.isFinite(m);

/**
 * The street finder over the context's rows: nearest(e, n) → { c, s, d } (the chain, how far
 * along it, how far off), within STREET_NEAR_M, or null.
 */
export function createStreetFinder(rows) {
  const chains = streetChains(rows);
  return {
    chains,
    nearest(e, n) {
      let best = null;
      for (const c of chains) {
        const [e0, n0, e1, n1] = c.box;
        if (e < e0 - STREET_NEAR_M || e > e1 + STREET_NEAR_M || n < n0 - STREET_NEAR_M || n > n1 + STREET_NEAR_M) continue;
        for (let i = 1; i < c.pts.length; i++) {
          const [ax, ay] = c.pts[i - 1], [bx, by] = c.pts[i];
          const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((e - ax) * dx + (n - ay) * dy) / L));
          const d = Math.hypot(ax + t * dx - e, ay + t * dy - n);
          if (d <= STREET_NEAR_M && (!best || d < best.d)) best = { c, s: c.cum[i - 1] + t * Math.sqrt(L), d };
        }
      }
      return best;
    },
  };
}

/**
 * Which way along the chain is away from the fire at `s`: +1 or -1, the way whose stretch (from
 * BACK_M behind to AHEAD_M ahead) ends where the fire comes latest against where it begins
 * (never-burning counts as latest: where the fire crosses a street, its people go off it either
 * way, and this takes the way that gains most); or, where the street gives no way, `toward` (a
 * bearing to the fire) decides; else +1.
 */
export function awayAlong(c, s, catchAt, toward = null) {
  const at = (x) => { const [e, n] = alongChain(c, Math.max(0, Math.min(c.len, x))); const m = catchAt(e, n); return finite(m) ? m : Infinity; };
  const gain = (dir) => {
    const a = at(s - dir * BACK_M), b = at(s + dir * AHEAD_M);
    if (a === b) return 0;
    if (b === Infinity) return 1e6;
    if (a === Infinity) return -1e6;
    return b - a;
  };
  const up = gain(1), down = gain(-1);
  if (up !== down && (up !== 0 || down !== 0)) return up >= down ? 1 : -1;
  if (Number.isFinite(toward)) {
    const [, , de, dn] = alongChain(c, s), t = (toward * Math.PI) / 180;
    return de * Math.sin(t) + dn * Math.cos(t) > 0 ? -1 : 1;
  }
  return 1;
}

/**
 * The bearing from (e, n) toward the fire as it burns at `minute`: the nearest of rings of
 * places about the visitor (150, 300, 600, 1200 m, 16 bearings) that is burning or due within
 * half an hour; null where none is.
 */
export function towardFire(e, n, minute, catchAt) {
  for (const r of [150, 300, 600, 1200]) {
    let best = null;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8, m = catchAt(e + r * Math.sin(a), n + r * Math.cos(a));
      if (!finite(m) || m > minute + 30) continue;
      if (!best || m < best.m) best = { m, deg: k * 22.5 };
    }
    if (best) return best.deg;
  }
  return null;
}

/** T-3830: a way moved `left` m to its left and `along` m on (its first leg's line). */
function offsetWay(way, left, along) {
  const out = [];
  for (let i = 0; i < way.length; i++) {
    const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i === 0 ? 1 : i)];
    const de = b[0] - a[0], dn = b[1] - a[1], L = Math.hypot(de, dn) || 1, fe = de / L, fn = dn / L;
    out.push([round2(way[i][0] - fn * left + fe * along), round2(way[i][1] + fe * left + fn * along)]);
  }
  return out;
}

/** T-3830: how far off the deck's edge onto the quay a drafting engine stands (m), how far short of
 *  the water's edge along the deck (m), and the lengths of line tried back toward the street (m). */
export const QUAY_M = 3.2;
export const DRAFT_BACK_M = 5;
export const DRAFT_LINES_M = [22, 16, 11, 8];

/** A drafting engine's ground plan at `bank` on `side` (1 right of the deck's way out over the
 *  water, -1 left), its line `reach` m long: the engine (facing back from the water), its footprint
 *  and line points, the suction's end and the pipe's aim. Pure. */
function draftPlan(bank, side, reach) {
  const fe = -bank.ax[0], fn = -bank.ax[1];              // the engine faces back from the water
  const re = fn, rn = -fe;                                // its right
  const along = Math.max(0, bank.water - DRAFT_BACK_M), lat = side * (bank.width / 2 + QUAY_M);
  // (The deck's right, looking out over the water, is the engine's left: it faces back.)
  const P = [round2(bank.end[0] + bank.ax[0] * along - re * lat), round2(bank.end[1] + bank.ax[1] * along - rn * lat)];
  const s = -side;                                        // away from the deck, in the engine's frame
  const pt = (f, r) => [round2(P[0] + fe * f + re * r), round2(P[1] + fn * f + rn * r)];
  const foot = [];
  for (const f of [-2, 0, 2, 4, 5.5]) for (const r of [-1.2, 0, 1.2]) foot.push(pt(f, r));
  const line = [pt(-0.2, s * 0.9), pt(1.5, s * 1.4), ...(reach > 12 ? [pt(12, s * 1.4)] : []), pt(reach, s * 1.3)];
  const pipe = line[line.length - 1], hold = pt(reach - 1.7, s * 1.35);
  const W = pt(-(DRAFT_BACK_M + 2.5), 0);
  const aim = { e: round2(pipe[0] + fe * 5 + re * s * 9), n: round2(pipe[1] + fn * 5 + rn * s * 9), y: 5.5 };
  return { P, heading: round2(deg(fe, fn)), hand: s > 0 ? 'r' : 'l', foot, line, pipe, hold, W, aim };
}

/**
 * T-3830: the street bridges' ends where an engine can draw from the river: for each deck end
 * (city-context.js bridgeDecks), the way out over the water (`ax`, unit), how far along it the
 * water begins (`water`, m, found with `isWater(e, n)`), and the deck's widths; then, where
 * `open(e, n)` (no building there) is given, the quay beside the deck an engine stands on (`side`)
 * and the line it can run back (`reach`): an end with no room on either side is left out. Pure.
 */
export function riverBanks(decks, isWater, open = null) {
  const out = [];
  for (const d of decks ?? []) {
    const [p, q] = d.ends ?? [];
    if (!p || !q) continue;
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!(L > 10)) continue;
    for (const [a, b] of [[p, q], [q, p]]) {
      const ax = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      let water = null;
      for (let x = 0; x <= L / 2; x += 1) if (isWater(a[0] + ax[0] * x, a[1] + ax[1] * x)) { water = x; break; }
      if (water === null) continue;
      const bank = { id: d.id, end: [round2(a[0]), round2(a[1])], ax: [round2(ax[0] * 1e4) / 1e4, round2(ax[1] * 1e4) / 1e4], water, y: d.y ?? null,
        width: d.width_m ?? 12, roadway: d.roadway_m ?? 9, side: 1, reach: DRAFT_LINES_M[0] };
      if (typeof open === 'function') {
        const dry = ([e, n]) => open(e, n) && !isWater(e, n);
        let fit = null;
        for (const side of [1, -1]) {
          for (const reach of DRAFT_LINES_M) {
            const g = draftPlan(bank, side, reach);
            if (g.foot.every(dry) && g.line.every(dry) && dry(g.hold) && isWater(g.W[0], g.W[1])) { fit = { side, reach }; break; }
          }
          if (fit) break;
        }
        if (!fit) continue;
        Object.assign(bank, fit);
      }
      out.push(bank);
    }
  }
  return out;
}

/** T-3830: which of a street's lanes leads to the river ('away': head to foot; 'toward': foot to
 *  head), from where its stretch's two ends are to the nearest bridge end; null far from it. */
export function riverLane(c, s, dir, banks) {
  if (!Array.isArray(banks) || !banks.length) return null;
  const near = (e, n) => Math.min(...banks.map((b) => Math.hypot(b.end[0] - e, b.end[1] - n)));
  const [e, n] = alongChain(c, s);
  if (near(e, n) > RIVER_NEAR_M) return null;
  const head = Math.max(1, Math.min(c.len - 1, s - dir * TEAM_BACK_M)), foot = Math.max(1, Math.min(c.len - 1, s + dir * TEAM_AHEAD_M));
  const [he, hn] = alongChain(c, head), [fe, fn] = alongChain(c, foot);
  return near(fe, fn) <= near(he, hn) ? 'away' : 'toward';
}

/**
 * T-3830: an engine at a bridge's end drafting from the river (A p. 710): it stands on the quay
 * beside the deck, facing back from the water, its suction hose over the edge into the river, its
 * line run back toward the street to a pipeman (and a man holding the hose behind him) wetting the
 * fronts across the way. `bank` a riverBanks entry. Returns the stage's { team, cast, hoses, suction }.
 */
export function draftingEngine(bank) {
  const M = MOVERS.engine;
  const g = draftPlan(bank, bank.side ?? 1, bank.reach ?? DRAFT_LINES_M[0]);
  const { P, heading, pipe, hold, aim } = g;
  const face = round2(deg(aim.e - pipe[0], aim.n - pipe[1]));
  const who = (key, name, x) => ({ extra: `fire_roam_draft_${key}`, dress: FIREMAN_DRESS, wear: FIREMAN_WEAR, name, after: M.after, ...x });
  return {
    team: { team: M.team, mover: 'draft', at: P, heading, body: 'steamer', working: 1, after: M.after, beats: [] },
    cast: [
      who('engineer', 'A steam engineer (unnamed)', { at: P, heading, pose: 'stand', ride: { team: M.team, seat: [0.22, 0.52, -1.66], heading: 0 }, beats: [] }),
      who('pipeman', 'A pipeman (unnamed)', { at: pipe, heading: face, hands: 'pipe', beats: [] }),
      who('holder', 'A fireman holding the hose (unnamed)', { at: hold, heading: round2(deg(pipe[0] - hold[0], pipe[1] - hold[1])), hands: 'line', tier: 'desktop', beats: [] }),
    ],
    hoses: [{ team: M.team, side: g.hand, path: g.line, pipe: 'fire_roam_draft_pipeman', holders: ['fire_roam_draft_holder'], aim, stream: 2, laid: 'all' }],
    suction: [{ team: M.team, side: g.hand === 'r' ? 'l' : 'r', to: { e: g.W[0], n: g.W[1], y: 0.1 } }],
  };
}

const pathLen = (p) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };

/**
 * The street's traffic for a plan: `c` the chain, `s` how far along it the visitor is, `dir` the
 * way away from the fire, `kind` and `dm` what the street is, `seed(k)` the plan's draw.
 * Returns { teams, riders } (a jaunt stage's `teams` and `cast` entries), each looping as the
 * people do: shown at the head of its way, driven to its foot, hidden there and placed back.
 * The two lanes are timed one mover after another, so none runs into the one ahead of it: each
 * sets off once the last in its lane is TEAM_GAP_M on, and late enough that it is still that far
 * behind when the one ahead reaches the foot. Empty where the street is too short for a team.
 */
export function planTraffic({ c, s, dir, kind, dm, seed, minute = null, banks = null, skip = [] }) {
  const out = { teams: [], riders: [], crew: [] };
  let list = kind === 'ahead' && finite(dm) && dm <= HURRY_MIN ? TRAFFIC.hurry : TRAFFIC[kind];
  if (!list || !c) return out;
  // T-3830: the engines go toward the fire, and once the Water Works has burned toward the river,
  // on a street near it; none after the rain.
  const river = finite(minute) && minute >= WATER_WORKS_MIN ? riverLane(c, s, dir, banks) : null;
  const engines = !finite(minute) || (minute < RAIN_MIN && (minute < WATER_WORKS_MIN || river));
  list = list.filter((k) => !skip.includes(k) && (!MOVERS[k].engine || engines));
  const head = Math.max(1, Math.min(c.len - 1, s - dir * TEAM_BACK_M)), foot = Math.max(1, Math.min(c.len - 1, s + dir * TEAM_AHEAD_M));
  if (Math.abs(s - head) < TEAM_END_CLEAR_M || Math.abs(foot - s) < TEAM_END_CLEAR_M) return out;
  // The lane on the roadway's right, a quarter of its width out from the middle.
  const lane = Math.max(1.3, Math.min(3, (c.width || 8) / 4));
  const hurry = kind === 'fleeing';
  const ways = { away: stretch(c, head, foot, lane).map(([e, n]) => [round2(e), round2(n)]),
    toward: stretch(c, foot, head, lane).map(([e, n]) => [round2(e), round2(n)]) };
  const L = { away: pathLen(ways.away), toward: pathLen(ways.toward) };
  // Each lane's passes, in order: { t, pace } (their own way's length L).
  const passes = { away: [], toward: [] };
  const free = {};          // when each mover is back at its head, hidden
  const laneOf = (k) => (MOVERS[k].engine && river ? river : MOVERS[k].toward ? 'toward' : 'away');
  const lanes = { away: list.filter((k) => laneOf(k) === 'away'), toward: list.filter((k) => laneOf(k) === 'toward') };
  const beats = {};
  for (const side of ['away', 'toward']) {
    const movers = lanes[side];
    if (!movers.length) continue;
    const len = L[side];
    let t = 2 + seed(`lane:${side}`) * 10, i = 0, guard = 0;
    const onceAt = 50 + seed('runaway') * 160;
    while (t < LOOP_S && guard++ < 200) {
      const k = movers[i % movers.length]; i++;
      const M = MOVERS[k];
      if (M.once && (beats[k]?.length || t < onceAt)) continue;
      const pace = round2(M.pace * (hurry && !M.once && M.pace < 4 ? 1.25 : 1));
      let at = Math.max(t, free[k] ?? 0);
      // Behind every pass still on its way in this lane.
      for (const p of passes[side]) {
        const off = p.t + len / p.pace + ARRIVE_S;          // when it is gone from the foot
        if (off <= at) continue;
        at = Math.max(at, p.t + TEAM_GAP_M / p.pace, off - (len - TEAM_GAP_M) / pace);
      }
      // Driven exactly by the beats (the stage stands the team where castAt has it), so it is
      // gone from the foot as soon as it gets there.
      const walkT = len / pace, end = at + walkT + ARRIVE_S;
      if (end > LOOP_S - 6) break;
      passes[side].push({ t: at, pace });
      (beats[k] ??= []).push({ t: round2(at), pace }, { t: round2(end), hide: true });
      free[k] = end + GAP_S;
      t = at + 3 + seed(`gap:${side}:${i}`) * 9;
    }
  }
  for (const k of list) {
    const M = MOVERS[k], b = beats[k];
    if (!b?.length) continue;
    const way = ways[laneOf(k)];
    const start = way[0], heading = round2(deg(way[1][0] - start[0], way[1][1] - start[1]));
    const seq = [];
    if (b[0].t > 0.5) seq.push({ t: 0, hide: true });
    for (const x of b) seq.push(x.hide ? x : { t: x.t, place: start, heading, show: true, walk: way.slice(1), pace: x.pace });
    const tier = M.tier ? { tier: M.tier } : {};
    if (M.rider) {
      out.riders.push({ extra: `fire_roam_${k}`, dress: RIDER_DRESS, name: 'A man riding out of the fire (unnamed)', at: start, heading,
        mount: { horse: RIDER_COAT }, ...tier, after: M.after, beats: seq });
    } else {
      out.teams.push({ team: M.team, mover: k, at: start, heading, ...(M.load ? { load: M.load } : {}), ...(M.burning ? { burning: true } : {}),
        ...(M.loose ? { loose: b[0].t } : {}), ...(M.body ? { body: M.body, working: 0 } : {}), ...tier, after: M.after, hidden: b[0].t > 0.5, beats: seq });
      // T-3830: its company, shown and hidden with it, riding where they ride or running beside it.
      for (const cr of M.crew ?? []) {
        const who = { extra: `fire_roam_${k}_${cr.key}`, dress: FIREMAN_DRESS, wear: FIREMAN_WEAR, name: `A fireman of the ${k === 'engine' ? 'engine' : 'hose carriage'} (unnamed)`,
          ...(cr.tier ? { tier: cr.tier } : M.tier ? { tier: M.tier } : {}), after: M.after };
        if (cr.run) {
          // On foot beside it: its way, `run[0]` m to its left and `run[1]` m along from its root.
          const runWay = offsetWay(way, cr.run[0], cr.run[1]);
          const rs = [];
          if (b[0].t > 0.5) rs.push({ t: 0, hide: true });
          for (const x of b) rs.push(x.hide ? x : { t: x.t, place: runWay[0], heading, show: true, walk: runWay.slice(1), pace: x.pace });
          out.crew.push({ ...who, at: runWay[0], heading, beats: rs });
          continue;
        }
        const cs = [];
        if (b[0].t > 0.5) cs.push({ t: 0, hide: true });
        for (const x of b) cs.push(x.hide ? x : { t: x.t, show: true });
        out.crew.push({ ...who, at: start, heading, ...(cr.pose ? { pose: cr.pose } : {}), ride: { team: M.team, seat: cr.seat, heading: 0 }, beats: cs });
      }
    }
  }
  return out;
}

/**
 * THE PLAN. `visitor` { e, n }, `minute` the fire's, `catchAt(e, n)`, `finder` a
 * createStreetFinder. `seq` makes each plan's id its own (a stage plans again under a new id).
 * Returns { id, kind, anchor: { e, n }, dm, street, stage } or { kind: 'none', anchor } where
 * nothing is staged.
 */
export function planScenes({ visitor, minute, catchAt = () => null, finder, seq = 0, only = null, banks = null } = {}) {
  const anchor = visitor && Number.isFinite(visitor.e) && Number.isFinite(visitor.n) ? { e: visitor.e, n: visitor.n } : null;
  const none = (why) => ({ id: null, kind: 'none', why, anchor, stage: null, ...(only ? { only } : {}) });
  if (!anchor || !finder) return none('nowhere');
  // A jaunt stop's scene with its own teams plays here: it is the street (stopAt).
  if (only === 'none') return none('a jaunt scene');
  const near = finder.nearest(anchor.e, anchor.n);
  if (!near) return none('no street');
  const { c, s } = near;
  const [se, sn] = alongChain(c, s);
  const here = catchAt(se, sn);
  const dm = finite(here) ? here - minute : null;
  const kind = streetKind(dm, minute);
  // T-3830: after the Water Works has burned, an engine drafting from the river at the bridge's end
  // the visitor stands near (its team is the passing engine's: that one does not pass then). It
  // works on a bank the fire has already crossed too, wetting what still stands.
  const ww = finite(minute) && minute >= WATER_WORKS_MIN;
  const bank = ww && minute < RAIN_MIN && Array.isArray(banks)
    ? banks.map((b) => ({ b, d: Math.hypot(b.end[0] - anchor.e, b.end[1] - anchor.n) })).filter((x) => x.d <= DRAFT_NEAR_M).sort((x, y) => x.d - y.d)[0]?.b ?? null : null;
  const draft = bank ? draftingEngine(bank) : null;
  const draftOnly = () => ({ id: `fire-roam:${c.id}:draft:${bank.id}:${seq}`, kind, anchor, ...(only ? { only } : {}), dm: finite(dm) ? Math.round(dm) : null, street: c.name ?? c.id,
    draft: bank.id, ww, stage: { liberty: 'L-1871-fire-night-3814', cast: draft.cast, props: [], teams: [draft.team], hoses: draft.hoses, suction: draft.suction } });
  if (kind === 'none') return draft && only !== 'traffic' ? draftOnly() : { ...none(minute < FIRE_START_MIN ? 'before the fire' : 'burnt'), dm, ww };
  const toward = towardFire(se, sn, minute, catchAt);
  const dir = awayAlong(c, s, catchAt, toward);
  // The stretch, walked away from the fire: from behind the visitor to ahead of them.
  const head = Math.max(1, Math.min(c.len - 1, s - dir * BACK_M)), foot = Math.max(1, Math.min(c.len - 1, s + dir * AHEAD_M));
  const span = Math.abs(foot - head);
  // Shown and hidden out of the visitor's near view: at a street's end, none here.
  if (span < MIN_STRETCH_M || Math.abs(s - head) < END_CLEAR_M || Math.abs(foot - s) < END_CLEAR_M) {
    // (At a bridge's end the street stops: the engine drafting there is all its scene.)
    if (draft) return draftOnly();
    return { ...none('a short street'), dm, ww };
  }
  const key = `${c.id}:${Math.round(s / 10)}:${kind}`;
  const seed = (k) => hash01(`${key}:${seq}:${k}`);
  const walkOff = c.width / 2 + Math.max(0.9, (c.walk || 2.4) / 2);
  const hurry = kind === 'fleeing' || (kind === 'ahead' && dm <= HURRY_MIN);
  const cast = [], props = [];
  // Beside a jaunt stop's scene, its people are the street's: only the traffic goes on.
  const groups = only === 'traffic' ? [] : WALKING[kind];
  groups.forEach((g, gi) => {
    const spec = GROUPS[g];
    const toward = !!spec.toward;
    const a0 = toward ? foot : head, a1 = toward ? head : foot;
    const pace = round2(spec.pace * (hurry && !toward && spec.pace < 2 ? 1.45 : 1));
    // Out of a front and in at another: the crossings of the walk to and from their line too.
    const walkT = (span + 2 * (INSIDE_M + Math.max(0.5, c.walk || 2.4))) / pace;
    const period = walkT * 1.12 + GAP_S + 2 + seed(`p${gi}`) * 6;
    const offset = (gi / groups.length) * period + seed(`o${gi}`) * 4;
    spec.members.forEach((mb, mi) => {
      const dress = DRESS[mb.who][Math.floor(seed(`d${gi}:${mi}`) * DRESS[mb.who].length)];
      // Each member's own line, beside the group's: the walk on the right of the way they go.
      const off = walkOff + mb.side;
      const b0 = a0 + Math.sign(a1 - a0) * mb.along, b1 = a1 + Math.sign(a1 - a0) * mb.along;
      const path = withEnds(c, b0, b1, stretch(c, b0, b1, off), INSIDE_M, c.walk || 2.4).map(([e, n]) => [round2(e), round2(n)]);
      const start = path[0], heading = round2(deg(path[1][0] - start[0], path[1][1] - start[1]));
      const id = `fire_roam_${g}_${mi}`;
      const beats = [];
      if (mb.borne) beats.push({ t: 0, borne: [`fire_roam_${g}_0`, `fire_roam_${g}_1`] });
      if (offset > 0.5) beats.push({ t: 0, hide: true });
      for (let t = offset; t + walkT * 1.1 + 1 <= LOOP_S - 6; t += period) {
        const at = round2(t);
        if (mb.borne) beats.push({ t: at, show: true });
        else beats.push({ t: at, place: start, heading, show: true, walk: path.slice(1), pace });
        beats.push({ t: round2(t + walkT * 1.1 + 1), hide: true });
      }
      cast.push({ extra: id, dress, name: `${WHO[mb.who]} ${mb.doing} (unnamed)`, at: start, heading,
        ...(mb.carry ? { carry: mb.carry } : {}), ...(mb.borne ? { bier: 'mattress', pose: 'lie' } : {}),
        ...(spec.tier ? { tier: spec.tier } : {}), after: spec.after, beats });
    });
  });
  if (kind === 'ahead' && dm >= REST_MIN && only !== 'traffic') {
    // A mother and child at the walk's edge by their goods, resting, facing the street.
    const [e, n, de, dn] = alongChain(c, Math.max(1, Math.min(c.len - 1, s + dir * 12)));
    const side = dir, edge = c.width / 2 + 0.35;            // their back to the houses, on the walk
    const pe = e + dn * side * edge, pn = n - de * side * edge, face = round2(deg(-dn * side, de * side));
    cast.push({ extra: 'fire_roam_rest_0', dress: WOMEN[Math.floor(seed('r0') * WOMEN.length)], name: 'A woman resting by her goods (unnamed)',
      at: [round2(pe), round2(pn)], heading: face, pose: 'sit', tier: 'desktop', after: 'A p. 746', beats: [] });
    cast.push({ extra: 'fire_roam_rest_1', dress: seed('r1') < 0.5 ? 'child_girl_1904' : 'child_boy_1904', name: 'A child resting by the goods (unnamed)',
      at: [round2(pe + de * dir * 0.9), round2(pn + dn * dir * 0.9)], heading: face, pose: 'sit', tier: 'desktop', after: 'A p. 746', beats: [] });
    props.push({ kind: 'trunk', at: [round2(pe - de * dir * 1.0), round2(pn - dn * dir * 1.0)], heading: round2(deg(de * dir, dn * dir)) });
    props.push({ kind: 'bundle', at: [round2(pe - de * dir * 0.2 + dn * side * 0.6), round2(pn - dn * dir * 0.2 - de * side * 0.6)], heading: face });
  }
  if (kind === 'watching' && only !== 'traffic') {
    // Three at the walk's edge, looking toward the fire.
    const [e, n, de, dn] = alongChain(c, Math.max(1, Math.min(c.len - 1, s + dir * 9)));
    const look = Number.isFinite(toward) ? toward : deg(-de * dir, -dn * dir);
    const edge = c.width / 2 + 0.4;
    for (let i = 0; i < 3; i++) {
      const along = (i - 1) * 1.1, side = i === 1 ? -1 : 1;
      const pe = e + de * along + dn * side * edge, pn = n + dn * along - de * side * edge;
      const who = i === 2 ? 'woman' : 'man';
      cast.push({ extra: `fire_roam_watch_${i}`, dress: DRESS[who][Math.floor(seed(`w${i}`) * DRESS[who].length)], name: `${WHO[who]} watching the fire (unnamed)`,
        at: [round2(pe), round2(pn)], heading: round2((look + (i - 1) * 9 + 360) % 360), after: 'A p. 746', beats: [], ...(i === 2 ? { tier: 'desktop' } : {}) });
    }
  }
  // The street's traffic, in its roadway (T-3816, the last part).
  const traffic = planTraffic({ c, s, dir, kind, dm, seed, minute, banks, skip: draft ? ['engine'] : [] });
  cast.push(...traffic.riders, ...traffic.crew);
  const teams = [...traffic.teams];
  const extra = {};
  if (draft) { teams.push(draft.team); cast.push(...draft.cast); extra.hoses = draft.hoses; extra.suction = draft.suction; }
  // Nothing to put in beside a jaunt scene: held as the street's kind, so it is not planned again each frame.
  if (!cast.length && !teams.length) return { ...none('a jaunt scene'), dm, held: kind, ww };
  return { id: `fire-roam:${key}:${seq}`, kind, anchor, ...(only ? { only } : {}), dm: finite(dm) ? Math.round(dm) : null, street: c.name ?? c.id, ww,
    ...(draft ? { draft: bank.id } : {}), stage: { liberty: 'L-1871-fire-night-3814', cast, props, teams, ...extra } };
}

/**
 * Whether a plan made at `plan` still holds for `visitor` at `minute` with the stage `clock`:
 * false once they have walked REPLAN_M off, the loop has run out, or the street's kind has
 * changed (the fire due, or come).
 */
export function planHolds(plan, { visitor, minute, clock = 0, catchAt = () => null, finder } = {}) {
  if (!plan?.anchor || !visitor) return false;
  if (Math.hypot(visitor.e - plan.anchor.e, visitor.n - plan.anchor.n) > REPLAN_M) return false;
  if (plan.kind !== 'none' && clock >= LOOP_S - 5) return false;
  // T-3830: the Water Works burning sends the engines to the river; the rain sends them home.
  if (finite(minute) && (plan.ww ?? false) !== (minute >= WATER_WORKS_MIN) && plan.ww !== undefined) return false;
  if (finite(minute) && plan.draft && minute >= RAIN_MIN) return false;
  // A jaunt stop's own scene is the street: held while the visitor stays (main.js replans when it ends).
  if (plan.only === 'none') return true;
  const near = finder?.nearest?.(plan.anchor.e, plan.anchor.n);
  let dm = null;
  if (near) { const [e, n] = alongChain(near.c, near.s); const m = catchAt(e, n); dm = finite(m) ? m - minute : null; }
  const kind = near ? streetKind(dm, minute) : 'none';
  if (kind !== (plan.held ?? plan.kind)) return false;
  // Into the last quarter hour: the plan again, to hurry.
  if (kind === 'ahead' && plan.dm > HURRY_MIN && finite(dm) && dm <= HURRY_MIN) return false;
  return true;
}
