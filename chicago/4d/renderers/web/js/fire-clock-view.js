/**
 * fire-clock-view.js — the Great Fire's clock bar over the town in free roam (T-3816).
 *
 * The fire time as a clock (weekday, date, hour) with back and on a quarter hour beside it, play /
 * pause, slower and faster (real time up to a quarter hour a second) and how long the fire takes
 * to burn through the city at that speed, a slider over the whole night, the
 * moments of the Great Fire jaunt to jump to (an hour and its place), Go to the barn, Go to the
 * fire's edge, a line saying where the visitor stands against the fire, and Leave, which puts
 * the fire out and gives back the scene's own hour. It draws nothing itself: `clock` runs the
 * fire (main.js api.fire), `go` moves the visitor, `standingNow` reads the fire where they are.
 * Loaded on first use, with its own stylesheet.
 */
import { t } from './strings/index.js';
import './strings/fire-clock.js';
import { RATES, DEFAULT_RATE, MOMENTS, CLOCK_FROM, CLOCK_TO, clockParts, stepRate, clampMinute, burnThroughSeconds } from './fire-clock.js';
import { minutesOf } from './fire-map.js';
import { formatDistance, normalUnitSystem } from './units.js';

export const REFRESH_MS = 250;
export const STEP_MIN = 15;
/** Where the bar's folded or open is kept (this browser only; T-3816). */
export const FOLD_KEY = 'chicago4d.fireclock.folded';

export function clockText(m) {
  const p = clockParts(m);
  return t('fireclock.clock', { day: t(`fireclock.${p.day}`), date: p.date, h: p.h12, mm: p.mm, ampm: t(p.pm ? 'fireclock.pm' : 'fireclock.am') });
}

/** A distance as the visitor's units setting has it (Settings: Imperial or Metric), rounded to read
 *  as an estimate: to 10 ft, or 5 m. */
export function nearText(metres, units = 'imperial') {
  const metric = normalUnitSystem(units) === 'metric';
  const m = metric ? Math.round(metres / 5) * 5 : (Math.round((metres * 3.280839895) / 10) * 10) / 3.280839895;
  return formatDistance(m, units);
}

/** Real seconds as words, rounded to read as an estimate: "40 seconds", "3 minutes", "26 hours". */
export function spanText(seconds) {
  if (seconds < 90) return t('fireclock.secs', { n: Math.max(5, Math.round(seconds / 5) * 5) });
  const m = seconds / 60;
  if (m < 90) return Math.round(m) <= 1 ? t('fireclock.minOne') : t('fireclock.mins', { n: Math.round(m) });
  const h = Math.round(m / 60);
  return h <= 1 ? t('fireclock.hourOne') : t('fireclock.hours', { n: h });
}

/** The line under the speed: how long the fire takes to burn through the city at it. */
export function burnThroughText(minute, rate) {
  const s = burnThroughSeconds(minute, rate);
  return s === null ? t('fireclock.burnedThrough') : t('fireclock.burnThrough', { t: spanText(s) });
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/**
 * The owner, 2026-11-29 ("i think u was confused by the run hold button, like pause play is more
 * intuitive"): the button shows the clock's state as the usual play and pause signs, with its words
 * for a screen reader. Exported for the day clock after the fire (after-fire-view.js) to share.
 */
export function setPlayIcon(b, running, { play, pause }) {
  const doc = b.ownerDocument;
  let svg = b.querySelector('svg');
  if (!svg) {
    svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '22'); svg.setAttribute('height', '22');
    svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    svg.append(doc.createElementNS(SVG_NS, 'path'));
    b.textContent = ''; b.append(svg);
  }
  const shape = running ? 'pause' : 'play';
  if (b.dataset.shape !== shape) {
    svg.firstChild.setAttribute('d', running ? 'M6 4h4.5v16H6zM13.5 4H18v16h-4.5z' : 'M7 4.5v15l12.5-7.5z');
    svg.firstChild.setAttribute('fill', 'currentColor');
    b.dataset.shape = shape;
  }
  const words = running ? pause : play;
  b.setAttribute('aria-label', words); b.title = words;
  b.setAttribute('aria-pressed', running ? 'true' : 'false');
}

export function standingText(s, units = 'imperial') {
  switch (s?.kind) {
    case 'before': return t('fireclock.before', { n: s.minutes });
    case 'ahead': return s.minutes <= 1 ? t('fireclock.aheadOne') : t('fireclock.aheadMany', { n: s.minutes });
    case 'burning': return t('fireclock.burning');
    case 'front': return t('fireclock.front');
    case 'close': return t('fireclock.close', { d: nearText(s.metres, units) });
    case 'burnt': return t('fireclock.burnt');
    case 'goodsBeside': return t('fireclock.goodsBeside');
    case 'goods': return t('fireclock.goods', { d: nearText(s.metres, units) });
    case 'burntNear': return t('fireclock.burntNear', { d: nearText(s.metres, units) });
    case 'out': return t('fireclock.out');
    default: return t('fireclock.safe');
  }
}

/**
 * @param {HTMLElement} host
 * @param {{ clock: { minute: () => number|null, rate: () => number, set: (minute: number, o?: { rate?: number }) => void, setRate: (r: number) => void },
 *   go: { barn: () => void, edge: () => object|null, moment: (id: string) => void },
 *   standingNow: () => object, onLeave?: () => void, win?: Window }} opts
 */
export function mountFireClockBar(host, { clock, go, standingNow = () => ({ kind: 'safe' }), onLeave = () => {}, units = () => 'imperial', win = host?.ownerDocument?.defaultView } = {}) {
  const doc = host.ownerDocument;
  if (doc.head && !doc.getElementById('fire-clock-style')) {
    const css = doc.createElement('link'); css.id = 'fire-clock-style'; css.rel = 'stylesheet';
    css.href = new URL('../css/fire-clock.css', import.meta.url).href;
    doc.head.append(css);
  }
  const make = (tag, cls, text) => {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const button = (cls, text, action, label) => {
    const b = make('button', cls, text); b.type = 'button';
    if (label) { b.setAttribute('aria-label', label); b.title = label; }
    b.addEventListener('click', action); return b;
  };
  let speed = clock.rate() > 0 ? clock.rate() : DEFAULT_RATE;
  const lo = minutesOf(CLOCK_FROM), hi = minutesOf(CLOCK_TO);

  const root = make('section', 'fire-clock');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', t('fireclock.title'));
  const head = make('div', 'fire-clock-head');
  const titles = make('div', 'fire-clock-titles');
  const h = make('h2', null, t('fireclock.title')); h.tabIndex = -1;
  const time = make('output', 'fire-clock-time');
  // The owner, 2026-11-29: "the plus minus changes the time ... they seem like they should be near
  // the time": back and on a quarter hour sit either side of it.
  const back = button('fire-clock-step', '−¼h', () => jump(-STEP_MIN), t('fireclock.back'));
  const on = button('fire-clock-step', '+¼h', () => jump(STEP_MIN), t('fireclock.ahead'));
  const when = make('div', 'fire-clock-when');
  when.append(back, time, on);
  titles.append(h);
  const leave = button('fire-clock-leave', t('fireclock.leaveShort'), () => close(), t('fireclock.leave'));
  // The owner, 2026-11-28: "make that great fire controller collapsible": folded, the bar is its
  // clock and Run / Hold on one line; the choice is kept for the next time (this browser only).
  const fold = button('fire-clock-fold', '', () => setFolded(root.dataset.folded !== 'yes'));
  const quickPlay = button('fire-clock-play fire-clock-quick', '', () => (clock.rate() > 0 ? hold() : run()));
  const ends = make('div', 'fire-clock-ends');
  ends.append(quickPlay, fold, leave);
  head.append(titles, ends);

  const line = make('p', 'fire-clock-line');
  line.setAttribute('role', 'status'); line.setAttribute('aria-live', 'polite');

  const controls = make('div', 'fire-clock-controls');
  const play = button('fire-clock-play', '', () => (clock.rate() > 0 ? hold() : run()));
  const slower = button('fire-clock-step', '«', () => setSpeed(stepRate(speed, -1)), t('fireclock.slower'));
  const speedOut = make('output', 'fire-clock-speed');
  const faster = button('fire-clock-step', '»', () => setSpeed(stepRate(speed, 1)), t('fireclock.faster'));
  controls.append(play, slower, speedOut, faster);
  const through = make('p', 'fire-clock-through');

  const slider = make('input', 'fire-clock-slider');
  slider.type = 'range'; slider.min = String(lo); slider.max = String(hi); slider.step = '1';
  slider.setAttribute('aria-label', t('fireclock.time'));
  let dragging = false;
  slider.addEventListener('input', () => { dragging = true; time.textContent = clockText(Number(slider.value)); });
  slider.addEventListener('change', () => { dragging = false; clock.set(clampMinute(Number(slider.value)), { rate: clock.rate() }); refresh(); });

  const places = make('div', 'fire-clock-places');
  const barn = button('fire-clock-go', t('fireclock.barn'), () => { go.barn(); refresh(); });
  const edge = button('fire-clock-go', t('fireclock.edge'), () => {
    const at = go.edge();
    line.textContent = at ? t('fireclock.edgeAt', { n: at.minutes }) : t('fireclock.noEdge');
    shownEdgeUntil = Date.now() + 4000;
  });
  places.append(barn, edge);
  const moments = make('select', 'fire-clock-moments');
  moments.setAttribute('aria-label', t('fireclock.moment'));
  const first = make('option', null, t('fireclock.momentPick')); first.value = ''; moments.append(first);
  for (const m of MOMENTS) { const o = make('option', null, t(`fireclock.m.${m.id}`)); o.value = m.id; moments.append(o); }
  moments.addEventListener('change', () => { if (moments.value) go.moment(moments.value); moments.value = ''; refresh(); });

  const body = make('div', 'fire-clock-body');
  body.id = `fire-clock-body-${Math.floor(Math.random() * 1e9)}`;
  body.append(line, controls, through, slider, places, moments);
  fold.setAttribute('aria-controls', body.id);
  root.append(head, when, body);
  host.append(root);
  function setFolded(on, { keep = true } = {}) {
    root.dataset.folded = on ? 'yes' : 'no';
    fold.textContent = on ? '▴' : '▾';
    const words = t(on ? 'fireclock.unfold' : 'fireclock.fold');
    fold.setAttribute('aria-label', words); fold.title = words;
    fold.setAttribute('aria-expanded', on ? 'false' : 'true');
    if (keep) { try { win?.localStorage?.setItem(FOLD_KEY, on ? '1' : '0'); } catch { /* not kept: the bar still folds */ } }
  }
  let foldedBefore = false;
  try { foldedBefore = win?.localStorage?.getItem(FOLD_KEY) === '1'; } catch { foldedBefore = false; }
  setFolded(foldedBefore, { keep: false });

  let shownEdgeUntil = 0;
  function run() { clock.setRate(speed); refresh(); }
  function hold() { clock.setRate(0); refresh(); }
  function setSpeed(r) { speed = r; if (clock.rate() > 0) clock.setRate(r); refresh(); }
  function jump(by) { const m = clock.minute(); if (m === null) return; clock.set(clampMinute(m + by), { rate: clock.rate() }); refresh(); }
  function refresh() {
    const m = clock.minute();
    if (m === null) return;
    // Held at the end of the night: the clock stops there.
    if (m >= hi && clock.rate() > 0) clock.setRate(0);
    if (!dragging) { slider.value = String(Math.round(m)); time.textContent = clockText(m); }
    const running = clock.rate() > 0;
    for (const b of [play, quickPlay]) setPlayIcon(b, running, { play: t('fireclock.play'), pause: t('fireclock.pause') });
    speedOut.textContent = t(`fireclock.rate${speed}`);
    const thr = burnThroughText(m, speed);
    if (through.textContent !== thr) through.textContent = thr;
    slower.disabled = speed === RATES[0]; faster.disabled = speed === RATES[RATES.length - 1];
    if (Date.now() > shownEdgeUntil) {
      const words = standingText(standingNow(), units());
      if (line.textContent !== words) line.textContent = words;
    }
    root.dataset.running = running ? 'yes' : 'no';
  }
  const timer = win?.setInterval ? win.setInterval(refresh, REFRESH_MS) : null;
  const onKey = (event) => { if (event.key === 'Escape' && root.contains(doc.activeElement)) { event.preventDefault(); close(); } };
  doc.addEventListener('keydown', onKey);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    if (timer !== null) win.clearInterval(timer);
    doc.removeEventListener('keydown', onKey);
    root.remove();
    try { onLeave(); } catch { /* the bar is gone regardless */ }
  }
  refresh();
  return { root, refresh, close, fold: (on) => setFolded(!!on), get folded() { return root.dataset.folded === 'yes'; },
    get closed() { return closed; }, get speed() { return speed; } };
}
