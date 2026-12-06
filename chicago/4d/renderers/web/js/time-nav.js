/**
 * time-nav.js — the time navigator's arithmetic (T-3893). Pure: no DOM, no three.js.
 *
 * The owner, 2026-11-29: the top-left chip should "show the date and time in a clean and compact
 * way and make that clear as a time navigator menu", where the visitor can set the time of day,
 * "play real time" and "accelerate time" as the Great Fire clock does, without confusing the
 * jaunts; and "it would be the same time, right? if you changed it on one or the other? ... it
 * should be constrained within the constraints of the jaunt or time sequence you are in".
 *
 * So there is one clock, and who holds it decides what the navigator offers (`navMode`):
 *   - 'town'  free roam: the visitor's own hour (Settings › Time of day is the same state), run
 *             or held, at the fire clock's speeds, over the scene's day;
 *   - 'jaunt' a jaunt holds the hour and the season stop by stop: its stops are the timeline;
 *   - 'fire'  the Great Fire roam: the fire clock itself (the fire bar drives the same clock);
 *   - 'after' the days after the fire: that roam's day clock, the same way.
 * main.js wires it (api.timeNav); time-nav-view.js draws the panel.
 */
import { minutesOf, hhmmOf } from './time-of-day.js';

/** The speeds, in clock seconds to the real second: the fire clock's (fire-clock.js RATES). */
export const TOWN_RATES = Object.freeze([1, 10, 60, 300, 900]);
export const TOWN_DEFAULT_RATE = 1;
/** −¼h / +¼h. */
export const STEP_MIN = 15;
export const DAY_MIN = 1440;
/**
 * The sky is relit as the clock runs (a relight is a sky bake: too dear for every frame), as the
 * fire roam does it: when the clock has moved RELIGHT_MIN (RELIGHT_SLOW_MIN at real time, where
 * ten minutes would be ten real minutes of a stale sun), and never sooner than RELIGHT_MS apart.
 */
export const RELIGHT_MIN = 10;
export const RELIGHT_SLOW_MIN = 2;
export const RELIGHT_MS = 2000;

/** Who holds the clock now. */
export function navMode({ jaunt = false, fire = false, after = false } = {}) {
  if (jaunt) return 'jaunt';
  if (after) return 'after';
  if (fire) return 'fire';
  return 'town';
}

/** The next speed up (by +1) or down (by −1), clamped to `rates`. */
export function stepRate(rate, by, rates = TOWN_RATES) {
  let i = rates.indexOf(rate);
  if (i < 0) i = rates.findIndex((r) => r >= rate);
  if (i < 0) i = rates.length - 1;
  return rates[Math.max(0, Math.min(rates.length - 1, i + by))];
}

/** A minute of the day moved on by `dt` real seconds at `rate`, wrapped into the day. */
export function advance(minute, dt, rate) {
  const m = minute + (Math.max(0, dt) * Math.max(0, rate)) / 60;
  return ((m % DAY_MIN) + DAY_MIN) % DAY_MIN;
}

/** A minute of the day moved by `by` minutes (−¼h, +¼h), wrapped. */
export function nudge(minute, by) {
  return ((Math.round(minute + by) % DAY_MIN) + DAY_MIN) % DAY_MIN;
}

/** Whether the running clock has moved far enough, and long enough ago, to relight the sky. */
export function relightDue({ minute, litMinute, now, litAt, rate }) {
  if (!(rate > 0) || !Number.isFinite(minute)) return false;
  if (Number.isFinite(litAt) && now - litAt < RELIGHT_MS) return false;
  if (!Number.isFinite(litMinute)) return true;
  let d = Math.abs(minute - litMinute);
  d = Math.min(d, DAY_MIN - d);
  return d >= (rate <= 1 ? RELIGHT_SLOW_MIN : RELIGHT_MIN);
}

/** { h12, mm, pm } of a minute of the day. */
export function clockParts(minute) {
  const m = ((Math.floor(minute) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  const h = Math.floor(m / 60);
  return { h12: h % 12 === 0 ? 12 : h % 12, mm: String(m % 60).padStart(2, '0'), pm: h >= 12, h24: h };
}

/** '4:20' and 'PM' for a minute of the day (the chip's LED reading). */
export function clockText(minute) {
  const p = clockParts(minute);
  return { time: `${p.h12}:${p.mm}`, ampm: p.pm ? 'PM' : 'AM' };
}

/** 'HH:MM' for a minute of the day (what api.timeOfDay takes). */
export const hhmm = (minute) => hhmmOf(Math.floor(minute));
export { minutesOf };

/**
 * A jaunt's timeline: each stop of its route (jaunts.js routeStops) with the hour it is shown
 * at, as minutes of the day. `hourOf(stop)` resolves a stop's hour (a name or 'HH:MM') on its
 * date; a stop with none keeps the jaunt's own (`ambience.hour`).
 */
export function jauntTimeline(route, jaunt, hourOf) {
  const byId = new Map((jaunt?.stops ?? []).map((s) => [s.id, s]));
  return (route?.stops ?? []).map((r, i) => {
    const stop = byId.get(r.id);
    const value = stop?.hour || jaunt?.ambience?.hour || null;
    const at = value ? minutesOf(hourOf(value, stop?.hour ? stop?.date : undefined)) : null;
    return { id: r.id, index: i, state: r.state, minute: at, date: stop?.hour ? stop?.date ?? null : null };
  });
}

/**
 * Where each stop's dot stands along the timeline, 0..1: by its hour where the stops' hours
 * differ (so a morning stop and an evening stop stand apart), else evenly spaced. Stops whose
 * hours go backwards (another day) fall back to even spacing too.
 */
export function timelinePlaces(stops) {
  const n = stops.length;
  if (!n) return [];
  const even = stops.map((_, i) => (n === 1 ? 0.5 : i / (n - 1)));
  const mins = stops.map((s) => s.minute);
  if (mins.some((m) => !Number.isFinite(m))) return even;
  for (let i = 1; i < n; i++) if (mins[i] < mins[i - 1] || stops[i].date !== stops[0].date) return even;
  const lo = mins[0], hi = mins[n - 1];
  if (hi - lo < 30) return even;
  return mins.map((m) => (m - lo) / (hi - lo));
}

/** The day's slider ticks: [minute, label]. */
export const DAY_TICKS = Object.freeze([[0, '12A'], [360, '6A'], [720, 'NOON'], [1080, '6P'], [1440, '12A']]);

/**
 * 'SAT · 1 JULY 1904' for a date ('YYYY-MM-DD…'), in the visitor's language: the LED well's day
 * line. Weekdays are the proleptic Gregorian calendar's, which every scene's year keeps.
 */
export function dayLine(iso, lang = 'en') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const loc = lang === 'es' ? 'es' : 'en-GB';
  try {
    const wd = new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' }).format(d).replace(/\.$/, '');
    const rest = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d).replace(/ de /g, ' ');
    return `${wd} · ${rest}`.toUpperCase();
  } catch { return `${m[1]}.${m[2]}.${m[3]}`; }
}

/** 'Sunday 8 October' ('Domingo 8 de octubre') for a date: a roam's day under its name. */
export function dayWords(iso, lang = 'en') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  try {
    const s = new Intl.DateTimeFormat(lang === 'es' ? 'es' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
      .format(d).replace(/,/g, '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  } catch { return `${m[3]}.${m[2]}`; }
}

/** '9:12 PM, Sun 8 October 1871' for a date and time ('YYYY-MM-DDTHH:MM'): the roam check's words. */
export function whenWords(iso, lang = 'en') {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(iso ?? ''));
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  let day;
  try {
    day = new Intl.DateTimeFormat(lang === 'es' ? 'es' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(d).replace(/,/g, '').replace(/ de /g, ' ');
  } catch { day = `${m[1]}-${m[2]}-${m[3]}`; }
  if (m[4] == null) return day;
  const c = clockText(Number(m[4]) * 60 + Number(m[5]));
  return `${c.time} ${c.ampm}, ${day}`;
}

/** '15 APR' for a date: the day each Season button shows. */
export function shortDay(iso, lang = 'en') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  try {
    return new Intl.DateTimeFormat(lang === 'es' ? 'es' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
      .format(d).replace(/\.$/, '').replace(/ de /g, ' ').toUpperCase();
  } catch { return `${m[3]}.${m[2]}`; }
}

/** Ticks for a roam's span (minutes on the fire map's clock): its start, middle and end, each
 *  as a short day and hour ('SUN 9P'), read by `isoAt(minute)`. */
export function spanTicks(from, to, isoAt, lang = 'en') {
  const label = (m) => {
    const iso = isoAt(m);
    const day = dayLine(iso, lang).split(' · ')[0];
    const p = clockParts(Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16)));
    return `${day} ${p.h12}${p.pm ? 'P' : 'A'}`;
  };
  return [[from, label(from)], [Math.round((from + to) / 2), label(Math.round((from + to) / 2))], [to, label(to)]];
}
