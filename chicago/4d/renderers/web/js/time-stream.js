/**
 * T-2611 — the time-stream captions (design doc "Field Navigator Mk II", section 05).
 *
 * As the arrival's ticker rolls down from the present year to the destination, a
 * one-line caption shows for about five seconds as it passes a landmark year:
 * "1966 · A group of architects buys the Glessner House for $35,000 to save it."
 * The deck is data/timestream/<scene>.json, 8 to 12 graded and sourced captions,
 * held by tools/check_timestream.py; this module only decides which to show, when.
 *
 * A deck may also carry a `pool` of more sourced events (hundreds, for 1904). Then each
 * load draws its own set (`drawDeck`): about one event per stretch of years, from the
 * captions and the pool together, ranked at random, so no two trips read alike and the
 * ticker has something to pass from its first years. A pooled deck may show up to
 * POOL_SLOW_LIMIT on a slow load; a fast one still shows at most 3.
 *
 *   - A caption shows only as the ticker passes its year — the frame the ticker first
 *     reads that year or an earlier one. Years crossed while another caption is up are
 *     passed, not queued: a caption never shows after the ticker has left its year.
 *   - One at a time, each for HOLD_MS, and never twice, so a screen reader hears each
 *     at most once (the polite region gets a caption's words once, and is never
 *     cleared, which would be announced too).
 *   - A FAST load shows at most 3, chosen by `importance`; a slow one up to 8. "Slow"
 *     is read off the trip itself: once it has run SLOW_AFTER_MS without landing it is
 *     slow by definition, so a load that lands inside that can never show a fourth.
 *     A forecast that already says the trip will be long widens the choice to the top
 *     8 from the start, so the first captions of a slow trip are not only the top 3.
 *   - Optional, like the loading cards: no deck, a failed fetch or a missing element
 *     shows nothing and never holds the boot. Ready or an essential failure stops it.
 *
 * arrival.js calls `passYear(year)` from its ticker (the `onYear` hook); main.js owns the
 * instance, the fetch and the forecast.
 */

import { gradeTerm } from './strings/terms.js';

export const FAST_LIMIT = 3;
export const SLOW_LIMIT = 8;
// Teen playtest, 2026-12-05 ("the facts scroll past too fast to read"): five seconds a caption.
export const HOLD_MS = 5000;
export const SLOW_AFTER_MS = 8000;
/** A trip forecast at this many seconds or more is treated as slow from the start. */
export const SLOW_FORECAST_S = 12;
/** How far ahead (in years) a lesser caption may give way to a better one: near
 * neighbours only (1861 for 1860), so a fast trip is not left waiting for a caption
 * the landing would cut short. */
export const MAX_REACH = 4;
/** No caption starts when the forecast lands the trip sooner than this: it would be
 * cut off by the landing before it could be read. */
export const LAST_CALL_S = 0.6;
/** How many events a pooled deck draws for one trip, and how many a slow trip may show. */
export const DRAW_COUNT = 28;
export const POOL_SLOW_LIMIT = DRAW_COUNT;

/** Kevin, 2026-12-07 ("make it vary when you run it"): one trip's captions, drawn from the
 * deck's captions and its pool. The trip is cut into DRAW_COUNT equal stretches of TIME,
 * newest first: the ticker eases (arrival.js yearForProgress, a smoothstep), lingering on
 * the first and last years and racing through the middle, so each band is the years the
 * ticker passes in one stretch. Each band gives one event at random (one per year), so a
 * caption is ready as soon as the ticker moves and about one comes up per stretch; bands
 * with nothing in them leave their slot to a random event from the rest. The present
 * year itself is left out: the ticker starts on it, so it is never passed. The picks are ranked at random,
 * every rank unique, so the fast load's three differ from trip to trip too. `random` is
 * a function returning [0, 1), injectable for the tests. */
export function drawDeck({ captions = [], pool = [], target, present, count = DRAW_COUNT, random = Math.random } = {}) {
  const valid = c => Number.isInteger(c?.year) && typeof c.text === 'string' && c.text.trim()
    && (!Number.isFinite(target) || c.year > target) && (!Number.isFinite(present) || c.year < present);
  const all = [...captions, ...pool].filter(valid);
  if (!all.length) return [];
  const hi = Number.isFinite(present) ? present : Math.max(...all.map(c => c.year));
  const lo = Number.isFinite(target) ? target : Math.min(...all.map(c => c.year)) - 1;
  const span = Math.max(1, hi - lo);
  const ease = t => t * t * (3 - 2 * t); // arrival.js easeInOut: the ticker's own curve
  const pickOne = list => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const years = new Set();
  const picks = [];
  const take = c => { years.add(c.year); picks.push(c); };
  for (let b = 0; b < count; b++) {
    const top = hi - span * ease(b / count), bottom = hi - span * ease((b + 1) / count);
    const band = all.filter(c => c.year <= top && c.year > bottom && !years.has(c.year));
    if (band.length) take(pickOne(band));
  }
  while (picks.length < count) {
    const rest = all.filter(c => !years.has(c.year));
    if (!rest.length) break;
    take(pickOne(rest));
  }
  // Rank at random: a shuffle of 1..n, so no two picks share an importance.
  const ranks = picks.map((_, i) => i + 1);
  for (let i = ranks.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [ranks[i], ranks[j]] = [ranks[j], ranks[i]];
  }
  return picks.map((c, i) => ({ ...c, importance: ranks[i] })).sort((a, b) => b.year - a.year);
}


/** The years of the `limit` most important captions. Importance is unique per deck
 * (the gate holds it), so the pick never depends on file order. */
export function eligibleYears(captions, limit) {
  return new Set([...(captions || [])]
    .sort((a, b) => (b.importance || 0) - (a.importance || 0))
    .slice(0, Math.max(0, limit))
    .map(c => c.year));
}

/** The pure decision, for a pass from `from` (the year shown before) down to `to`:
 * the caption to show, or null. `reach` is how many more years the ticker will pass
 * while a caption shown now is still up (its pace times HOLD_MS): a lesser caption is
 * passed over when a more important one lies inside that reach, since showing the
 * lesser would hold the better one off the screen as the ticker went by it. */
export function pickCaption({ captions, from, to, shown, eligible, busy, count, cap, reach = 0 }) {
  if (busy || count >= cap || !(to < from)) return null;
  const open = c => !shown.has(c.year) && eligible.has(c.year);
  let best = null;
  for (const c of captions || []) {
    if (!(c.year >= to && c.year < from) || !open(c)) continue;
    if (!best || (c.importance || 0) > (best.importance || 0)) best = c;
  }
  if (best && reach > 0 && (captions || []).some(d => open(d) && d.year < to && d.year >= to - reach
    && (d.importance || 0) > (best.importance || 0))) return null;
  return best;
}

export function createTimeStream({
  el = null,
  sayEl = null,
  boot = null,
  forecast = null,
  currentYear = new Date().getFullYear(),
  now = () => performance.now(),
  wait = (fn, ms) => setTimeout(fn, ms),
  cancel = id => clearTimeout(id),
  fetcher = typeof fetch === 'function' ? (...a) => fetch(...a) : null,
  // T-2612: told the whole deck once it arrives (the telemetry log takes its `log` lines).
  onDeck = () => {},
  // T-3889: one stream. A caption whose two seconds are up moves onto the tape above it (dimmer,
  // newest last), so the screen reads as one stream running down to the ticker's "now" row rather
  // than a caption that is cut away; and each caption is told to the portal, which swells with it.
  tapeEl = null,
  tapeMax = 4,
  onShow = () => {},
  // The destination year, for drawing a pooled deck (the span the ticker passes).
  target = null,
  random = Math.random,
} = {}) {
  const startedAt = now();
  let captions = [];
  let slowCap = SLOW_LIMIT;
  let lastYear = Math.trunc(Number(currentYear)) || new Date().getFullYear();
  let stopped = false;
  let shownAt = -Infinity;
  let hideTimer = null;
  let current = null;
  const shown = new Set();
  const log = [];
  // The ticker's recent pace, years per millisecond over the last second of passes.
  const trail = [];
  const pace = () => {
    const first = trail[0], last = trail.at(-1);
    return first && last && last.t > first.t ? (first.y - last.y) / (last.t - first.t) : 0;
  };
  const part = key => el?.querySelector?.(`[data-ts="${key}"]`) || null;
  const screen = el?.parentElement || null;

  const elapsed = () => Math.max(0, now() - startedAt);
  const slowForecast = () => {
    try {
      const left = forecast?.remaining?.(now());
      return Number.isFinite(left) && elapsed() / 1000 + left >= SLOW_FORECAST_S;
    } catch { return false; }
  };
  const isSlow = () => elapsed() >= SLOW_AFTER_MS;

  function toTape(c) {
    const doc = tapeEl?.ownerDocument;
    if (!c || !doc) return;
    const li = doc.createElement('li');
    const y = doc.createElement('b');
    y.textContent = String(c.year);
    const text = doc.createElement('span');
    text.textContent = c.text;
    li.append(y, text);
    li.dataset.year = String(c.year);
    tapeEl.append(li);
    while (tapeEl.children.length > tapeMax) tapeEl.firstElementChild.remove();
  }

  function hide() {
    if (hideTimer != null) cancel(hideTimer);
    hideTimer = null;
    if (current) { try { toTape(current); } catch { /* the tape is presentation */ } current = null; }
    if (el) el.dataset.state = 'off';
    if (screen?.dataset) delete screen.dataset.timestream;
  }

  function show(c) {
    if (current) hide();
    current = c;
    shown.add(c.year);
    shownAt = now();
    log.push({ year: c.year, at: Math.round(elapsed()), ticker: c._ticker });
    if (el) {
      const { label, meaning } = gradeTerm(c.grade);
      const year = part('year'), text = part('text'), grade = part('grade');
      if (year) year.textContent = String(c.year);
      if (text) text.textContent = c.text;
      if (grade) { grade.textContent = label; grade.title = meaning; grade.dataset.grade = c.grade || ''; }
      el.dataset.year = String(c.year);
      el.dataset.state = 'on';
    }
    if (screen?.dataset) screen.dataset.timestream = 'on';
    // Once, never cleared: the region speaks each caption a single time.
    if (sayEl) sayEl.textContent = `${c.year}. ${c.text}`;
    if (hideTimer != null) cancel(hideTimer);
    hideTimer = wait(hide, HOLD_MS);
    try { onShow(c); } catch { /* the portal and the music are optional */ }
  }

  function passYear(year) {
    const y = Math.round(Number(year));
    if (!Number.isFinite(y)) return;
    const from = lastYear;
    if (y < lastYear) lastYear = y;
    const t = now();
    trail.push({ t, y: lastYear });
    while (trail.length > 2 && t - trail[0].t > 1000) trail.shift();
    if (stopped || !captions.length) return;
    try { if (forecast && forecast.remaining(t) < LAST_CALL_S) return; } catch { /* no forecast, no last call */ }
    const slow = isSlow();
    const c = pickCaption({
      captions, from, to: y, shown,
      eligible: eligibleYears(captions, slow || slowForecast() ? slowCap : FAST_LIMIT),
      busy: now() - shownAt < HOLD_MS,
      count: shown.size,
      cap: slow ? slowCap : FAST_LIMIT,
      reach: Math.min(MAX_REACH, pace() * HOLD_MS),
    });
    if (c) show({ ...c, _ticker: y });
  }

  function setDeck(deck) {
    const list = Array.isArray(deck?.captions) ? deck.captions : [];
    const pool = Array.isArray(deck?.pool) ? deck.pool : [];
    const t = Number(target ?? deck?.scene);
    if (pool.length) {
      captions = drawDeck({ captions: list, pool, target: Number.isFinite(t) ? t : undefined,
        present: Math.trunc(Number(currentYear)) || new Date().getFullYear(), random });
      slowCap = POOL_SLOW_LIMIT;
    } else {
      captions = list.filter(c => Number.isInteger(c?.year) && typeof c.text === 'string' && c.text.trim());
      slowCap = SLOW_LIMIT;
    }
    try { if (deck) onDeck(deck); } catch { /* the log is optional too */ }
    return captions.length;
  }

  async function load(url) {
    if (!fetcher || !url) return 0;
    try {
      const res = await fetcher(url, { cache: 'no-cache' });
      return res?.ok ? setDeck(await res.json()) : 0;
    } catch { return 0; }
  }

  function stop() {
    stopped = true;
    hide();
  }

  boot?.on?.('ready', stop);
  boot?.on?.('error', event => { if (event?.phase?.essential !== false) stop(); });

  return {
    passYear, setDeck, load, stop,
    get state() {
      return { stopped, count: shown.size, shown: log.map(r => ({ ...r })), slow: isSlow(), deck: captions.length,
        slowCap, drawn: captions.map(c => c.year) };
    },
  };
}
