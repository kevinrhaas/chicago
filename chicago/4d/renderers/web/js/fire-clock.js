/**
 * fire-clock.js — the Great Fire in free roam, on a clock the visitor runs (T-3816, second part).
 *
 * The owner, 2026-11-28: free roam "starting at the O'Leary barn at the start of the fire", to
 * "watch [and] follow the burn/spread across the city in real time and or ... jump forward to a
 * specific time", "jump to an area in the city just outside the burning area", and "speed up
 * the city burn speed so it is not real time but you can walk through the city".
 *
 * This module is the clock's arithmetic, kept apart from the page (fire-clock-view.js is the bar,
 * main.js wires it to the fire, the sky and the walker):
 *   - the clock's span, the fire's own (data/fire/1871.json start/end) with a quarter hour before;
 *   - the speeds offered, in fire seconds to the real second;
 *   - the moments to jump to, the Great Fire jaunt's stops at their hours (its places are the
 *     scene's `fire_*` anchors, built to their photographs);
 *   - the clock's words (weekday, date, time of day) from the accounts' local clock;
 *   - the fire's edge: a place on the 1871 streets the front reaches a few minutes from now,
 *     nearest the visitor, facing the way it comes from.
 */
import { minutesOf, isoOf } from './fire-map.js';
import { streetChains, alongChain } from './fire-crowd.js';

export const FIRE_START = '1871-10-08T21:00';
export const FIRE_END = '1871-10-10T04:00';
/** The rain, about eleven on Monday night (Andreas v2 p. 757; data/fire/1871.json `rain`): after it
 *  nothing new catches, so the fire has burned through the city. */
export const FIRE_SPREAD_END = '1871-10-09T23:00';
/**
 * How long, in real seconds, the fire takes to burn through the city from `minute` at `rate`
 * (fire seconds to the real second), or null once it has (the owner, 2026-11-29: "would be nice
 * to have a 'the fire will burn through the city in xx mins' based on what you select").
 */
export function burnThroughSeconds(minute, rate) {
  const left = minutesOf(FIRE_SPREAD_END) - Math.max(minutesOf(FIRE_START), Number.isFinite(minute) ? minute : minutesOf(FIRE_START));
  if (!(left > 0) || !(rate > 0)) return null;
  return (left * 60) / rate;
}
/** The clock runs from a quarter hour before the barn catches to the end of the fire. */
export const CLOCK_FROM = '1871-10-08T20:45';
export const CLOCK_TO = FIRE_END;

/** The speeds, fire seconds to the real second. Real time first: the owner's "in real time". */
export const RATES = Object.freeze([1, 10, 60, 300, 900]);
/**
 * The speed free roam opens at: a minute a second, so the fire burns through the city in about
 * 26 minutes, not 26 hours (the 2026-12-05 playtest: at real time the barn and its street hardly
 * change while a visitor watches). Real time stays one step away; a jaunt runs its own clock.
 */
export const DEFAULT_RATE = 60;
/**
 * When the barn is drawn catching: the fire's own clock starts at nine (FIRE_START), and the barn
 * is pinned ablaze then (data/fire/1871.json structures.oleary_barn_1871.burning_by, T-3751), so
 * its frame rise (model.frame.rise_min, 5) begins at 8:55, inside Andreas's "At 8:45 the
 * incipient blaze began". The clock's "The barn catches in N minutes" counts to this, so the
 * words and the flames agree. tools/test_fire_clock.mjs holds it to the data.
 */
export const BARN_CATCH = '1871-10-08T20:55';

/**
 * The moments: the Great Fire jaunt's twelve stops at their hours, each at its anchor (the view
 * the jaunt stands at). tools/test_fire_clock.mjs holds them to data/jaunts/the-great-fire.json.
 */
export const MOMENTS = Object.freeze([
  { id: 'oleary-barn', at: '1871-10-08T21:00', anchor: 'fire_oleary_barn' },
  { id: 'st-pauls', at: '1871-10-08T22:30', anchor: 'fire_st_pauls' },
  { id: 'parmelee', at: '1871-10-08T23:30', anchor: 'fire_parmelee_stables' },
  { id: 'court-house', at: '1871-10-09T01:30', anchor: 'fire_court_house' },
  { id: 'sherman-house', at: '1871-10-09T02:05', anchor: 'fire_sherman_house' },
  { id: 'crosbys', at: '1871-10-09T02:20', anchor: 'fire_crosbys' },
  { id: 'north-side', at: '1871-10-09T02:30', anchor: 'fire_state_kinzie' },
  { id: 'water-works', at: '1871-10-09T03:20', anchor: 'fire_water_works' },
  { id: 'the-sands', at: '1871-10-09T07:00', anchor: 'fire_the_sands' },
  { id: 'tribune', at: '1871-10-09T07:30', anchor: 'fire_tribune' },
  { id: 'state-street', at: '1871-10-09T08:00', anchor: 'fire_field_leiter' },
  { id: 'harrison-street', at: '1871-10-09T10:00', anchor: 'fire_harrison_wabash' },
  { id: 'ogden-house', at: '1871-10-09T12:00', anchor: 'fire_ogden_house' },
  { id: 'old-cemetery', at: '1871-10-09T18:30', anchor: 'fire_old_cemetery' },
]);
export const BARN = MOMENTS[0];

/** The clock's minutes (from 1871-10-08T00:00), held to its span. */
export function clampMinute(m) {
  const lo = minutesOf(CLOCK_FROM), hi = minutesOf(CLOCK_TO);
  return Math.max(lo, Math.min(hi, Number.isFinite(m) ? m : lo));
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday'];
/**
 * The clock's words, as keys and numbers for the string table: { day: 'sunday'|'monday'|'tuesday',
 * date: 8..10, h12: 1..12, mm: '05', pm: bool }. The accounts' local clock, as the fire data's.
 */
export function clockParts(m) {
  const iso = isoOf(Math.floor(clampMinute(m)));
  const date = Number(iso.slice(8, 10)), hh = Number(iso.slice(11, 13)), mm = iso.slice(14, 16);
  return { day: WEEKDAYS[date - 8] ?? 'sunday', date, h12: ((hh + 11) % 12) + 1, mm, pm: hh >= 12, iso };
}

/** The next speed up or down the ladder from `rate` (held at its ends). */
export function stepRate(rate, by) {
  let i = RATES.indexOf(rate);
  if (i < 0) i = RATES.findIndex((r) => r >= rate);
  if (i < 0) i = RATES.length - 1;
  return RATES[Math.max(0, Math.min(RATES.length - 1, i + by))];
}

/** The fire's edge is a place the front reaches this many minutes from now. */
export const EDGE_AHEAD_MIN = Object.freeze([8, 30]);
/**
 * The edge for a clock running at `rate`: far enough ahead that the front comes in about half a
 * minute of the visitor's own time or more (8 to 30 fire minutes at real time; at a minute a
 * second, half an hour on), never more than an hour and a half.
 */
export function edgeAhead(rate = 1) {
  const lo = Math.max(EDGE_AHEAD_MIN[0], Math.min(90, (Number(rate) || 0) * 0.5));
  return [lo, lo + (EDGE_AHEAD_MIN[1] - EDGE_AHEAD_MIN[0])];
}
/** Places on the streets, every so many metres, the edge is picked from. */
export const EDGE_STEP_M = 15;
/** The edge is on a street at least this wide (roadway), where there is one ahead of the fire. */
export const EDGE_MIN_WIDTH_M = 12;

/**
 * The fire's edge finder over the 1871 streets (`rows`, the context's street rows) and the fire
 * map (`catchAt(e, n)` minutes, or null where it never burned). `edge(v, minute)` is the place
 * nearest `v` whose catch is EDGE_AHEAD_MIN from `minute`, turned to face the fire (the way the
 * catch falls), or null when no street ahead of the front is in the city (before the barn
 * catches, or once the fire is out).
 */
export function createEdgeFinder({ rows = [], catchAt = () => null } = {}) {
  const pts = [];
  for (const c of streetChains(rows)) {
    // The edge is a street you can stand in and look along: none of the narrow places.
    const wide = (c.width ?? 0) >= EDGE_MIN_WIDTH_M;
    for (let s = 0; s <= c.len; s += EDGE_STEP_M) {
      const [e, n, te, tn] = alongChain(c, s);
      const m = catchAt(e, n);
      // Saturday's burnt ground (negative minutes) is not this night's edge.
      if (m !== null && Number.isFinite(m) && m >= 0) pts.push({ e, n, m, te, tn, wide });
    }
  }
  const deg = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
  const facing = (p) => {
    // Along the street, the way the fire comes up it (its catch falls that way); else the way
    // the catch falls fastest of eight bearings 25 m out.
    const fwd = catchAt(p.e + 25 * p.te, p.n + 25 * p.tn), back = catchAt(p.e - 25 * p.te, p.n - 25 * p.tn);
    const f = fwd !== null && Number.isFinite(fwd) ? fwd : Infinity, b = back !== null && Number.isFinite(back) ? back : Infinity;
    if (Math.min(f, b) < p.m) return Math.round(f <= b ? deg(p.te, p.tn) : deg(-p.te, -p.tn));
    let best = null;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4, m = catchAt(p.e + 25 * Math.sin(a), p.n + 25 * Math.cos(a));
      if (m === null || !Number.isFinite(m)) continue;
      if (!best || m < best.m) best = { m, deg: k * 45 };
    }
    return best && best.m < p.m ? best.deg : 0;
  };
  const pick = (v, minute, ahead, wideOnly) => {
    let best = null, bestD = Infinity;
    for (const p of pts) {
      if (wideOnly && !p.wide) continue;
      const dm = p.m - minute;
      if (dm < ahead[0] || dm > ahead[1]) continue;
      const d = Math.hypot(p.e - v.e, p.n - v.n);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best ? { p: best, d: bestD } : null;
  };
  return {
    get size() { return pts.length; },
    /**
     * `fireAt(e, n)`, where given, is the burning building to face from the place ({ e, n }, the
     * drawn fire's: city-fire.js nearestAlightAt), or null: the 2026-12-05 playtest landed facing a
     * dark factory, the catch map's fall pointing off the hull at the barn's first minutes. With
     * nothing alight in reach, the way the catch falls.
     */
    edge(v, minute, ahead = EDGE_AHEAD_MIN, { fireAt = null } = {}) {
      if (!v || !Number.isFinite(minute)) return null;
      const got = pick(v, minute, ahead, true) ?? pick(v, minute, ahead, false);
      if (!got) return null;
      const { p, d } = got;
      let yaw = null;
      if (typeof fireAt === 'function') {
        const f = fireAt(p.e, p.n);
        if (f && Number.isFinite(f.e) && Number.isFinite(f.n) && Math.hypot(f.e - p.e, f.n - p.n) > 1) yaw = Math.round(deg(f.e - p.e, f.n - p.n)) % 360;
      }
      return { e: p.e, n: p.n, yaw_deg: yaw ?? facing(p), minutes: Math.round(p.m - minute), d: Math.round(d), faces: yaw === null ? 'catch' : 'flames' };
    },
  };
}

/**
 * Where the visitor stands against the fire, for the bar's line, from the fire's own state there
 * (city-fire.js stateAt: { phase: 'none'|'before'|'burning'|'burnt', minutesToFront }):
 * 'before' the barn catches, 'safe' (the fire never comes, or more than an hour off), 'ahead'
 * (it comes within the hour: `minutes`), 'burning' (it is here now), 'burnt' (it has passed),
 * 'out' (the clock past the fire's end).
 */
/** "In the fire": a building alight within this (m) of the visitor. */
export const IN_FIRE_M = 12;
/** Where the front has come, buildings alight within this are named by their distance. */
export const CLOSE_M = 150;
/** Where nothing beside the visitor burns, ground the fire has been over within this (m) is named. */
export const BURNT_NEAR_M = 250;
export function standing(state, minute, { alightM = null, goodsM = null, burntM = null } = {}) {
  if (!Number.isFinite(minute)) return { kind: 'safe' };
  if (minute < minutesOf(BARN_CATCH)) return { kind: 'before', minutes: Math.max(1, Math.round(minutesOf(BARN_CATCH) - minute)) };
  if (minute >= minutesOf(FIRE_END)) return { kind: 'out' };
  const phase = state?.phase ?? 'none';
  // The owner, 2026-11-28 (in a yard by the barn at 9:27, told he was in the fire with only a glow
  // in sight): the map's front passes over yards and streets, but what burns is the buildings.
  // With their distance known, "in the fire" is a building alight beside the visitor; otherwise
  // how far off the nearest is, where the front has come.
  // The owner, 2026-11-29, beside a heap of furniture burning on the old cemetery at 6:45 on the
  // Monday, told "The fire is not near you": the families' goods are fire too (fire-goods.js).
  const goods = Number.isFinite(goodsM) && goodsM <= CLOSE_M && !(Number.isFinite(alightM) && alightM <= goodsM);
  if (Number.isFinite(alightM) || alightM === Infinity) {
    if (alightM <= IN_FIRE_M) return { kind: 'burning' };
    if (goods) return goodsM <= IN_FIRE_M ? { kind: 'goodsBeside' } : { kind: 'goods', metres: Math.max(IN_FIRE_M, Math.round(goodsM)) };
    if (alightM <= CLOSE_M && phase !== 'before') return { kind: 'close', metres: Math.max(IN_FIRE_M, Math.round(alightM)) };
    // The front has come but nothing near is alight (a yard, a street; or between one building
    // burning out and the next catching): said so, not "in the fire", not "burnt".
    if (phase === 'burning') return { kind: 'front' };
  } else if (phase === 'burning') return { kind: 'burning' };
  if (phase === 'burning' || phase === 'burnt') return { kind: 'burnt' };
  const dm = state?.minutesToFront;
  if (phase === 'before' && Number.isFinite(dm) && dm <= 60) return { kind: 'ahead', minutes: Math.max(1, Math.round(dm)) };
  // Out of its way (a park it never crossed, a street it passed by), the ruins in sight: said so.
  if (Number.isFinite(burntM) && burntM <= BURNT_NEAR_M) return { kind: 'burntNear', metres: Math.max(IN_FIRE_M, Math.round(burntM)) };
  return { kind: 'safe' };
}

/** Rings and bearings `burntWithin` looks over (m; twelve bearings a ring). */
const BURNT_RINGS = [15, 35, 70, 120, 180, BURNT_NEAR_M];
/**
 * How far (m, to the nearest ring) the nearest ground the fire has already been over lies from
 * `at` ({ e, n }) at `minute`, by `catchAt(e, n)` (city-fire.js catchMinute), or Infinity past
 * BURNT_NEAR_M. 0 where the visitor stands on it.
 */
export function burntWithin(catchAt, at, minute) {
  if (!at || !Number.isFinite(minute)) return Infinity;
  const gone = (e, n) => { const m = catchAt(e, n); return Number.isFinite(m) && m <= minute; };
  if (gone(at.e, at.n)) return 0;
  for (const r of BURNT_RINGS) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      if (gone(at.e + r * Math.cos(a), at.n + r * Math.sin(a))) return r;
    }
  }
  return Infinity;
}
