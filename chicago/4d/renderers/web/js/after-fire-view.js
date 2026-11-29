/**
 * after-fire-view.js — the day clock over the burnt district in free roam (T-3863).
 *
 * The fire roam's bar (fire-clock-view.js, T-3816) in the days after: the day and hour as a clock
 * (Tuesday 10 to Friday 13 October 1871), Run / Hold, slower and faster (a minute a second up to an
 * hour a second), back and on an hour or a day, a slider over the four days, the places to go to,
 * a line saying where the visitor stands against the burnt district, Fold, and Leave, which gives
 * back the city before the fire. It draws nothing itself: `clock` runs the fire engine's time,
 * `go(id)` moves the visitor, `standingNow()` reads where they are (after-fire.js standingAfter).
 * It wears the fire clock's stylesheet, with its own edge colour (`.after-fire`).
 */
import { t } from './strings/index.js';
import './strings/after-fire.js';
import { AFTER_RATES, AFTER_DEFAULT_RATE, HOUR, DAY, afterClock, afterParts, clampAfter, stepAfterRate } from './after-fire.js';

export const REFRESH_MS = 250;
/** Where the bar's folded or open is kept (this browser only). */
export const FOLD_KEY = 'chicago4d.afterfire.folded';

export function afterClockText(m, clock = afterClock()) {
  const p = afterParts(m, clock);
  return t('afterfire.clock', { day: t(`afterfire.${p.day}`), date: p.date, h: p.h12, mm: p.mm, ampm: t(p.pm ? 'afterfire.pm' : 'afterfire.am') });
}

export function afterStandingText(s) {
  switch (s?.kind) {
    case 'burnt': return s.hours >= 48 ? t('afterfire.burntDays', { n: Math.round(s.hours / 24) }) : t('afterfire.burntHours', { n: s.hours });
    case 'edge': return t('afterfire.edge');
    default: return t('afterfire.outside');
  }
}

/**
 * @param {HTMLElement} host
 * @param {{ clock: { minute: () => number|null, rate: () => number, set: (minute: number, o?: { rate?: number }) => void, setRate: (r: number) => void },
 *   span?: { from: number, to: number, start: number }, places: string[], go: (id: string) => void,
 *   standingNow: () => object, onLeave?: () => void, win?: Window }} opts
 */
export function mountAfterFireBar(host, { clock, span = afterClock(), places = [], go = () => {}, standingNow = () => ({ kind: 'outside' }), onLeave = () => {}, win = host?.ownerDocument?.defaultView } = {}) {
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
  let speed = clock.rate() > 0 ? clock.rate() : AFTER_DEFAULT_RATE;
  const clamp = (m) => clampAfter(m, span);

  const root = make('section', 'fire-clock after-fire');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', t('afterfire.title'));
  const head = make('div', 'fire-clock-head');
  const titles = make('div', 'fire-clock-titles');
  const h = make('h2', null, t('afterfire.title')); h.tabIndex = -1;
  const time = make('output', 'fire-clock-time');
  titles.append(h, time);
  const leave = button('fire-clock-leave', t('afterfire.leaveShort'), () => close(), t('afterfire.leave'));
  const fold = button('fire-clock-fold', '', () => setFolded(root.dataset.folded !== 'yes'));
  const quickPlay = button('fire-clock-play fire-clock-quick', t('afterfire.play'), () => (clock.rate() > 0 ? hold() : run()));
  const ends = make('div', 'fire-clock-ends');
  ends.append(quickPlay, fold, leave);
  head.append(titles, ends);

  const line = make('p', 'fire-clock-line');
  line.setAttribute('role', 'status'); line.setAttribute('aria-live', 'polite');

  const controls = make('div', 'fire-clock-controls');
  const dayBack = button('fire-clock-step after-fire-day', '−1d', () => jump(-DAY), t('afterfire.dayBack'));
  const back = button('fire-clock-step', '−1h', () => jump(-HOUR), t('afterfire.back'));
  const play = button('fire-clock-play', t('afterfire.play'), () => (clock.rate() > 0 ? hold() : run()));
  const on = button('fire-clock-step', '+1h', () => jump(HOUR), t('afterfire.ahead'));
  const dayOn = button('fire-clock-step after-fire-day', '+1d', () => jump(DAY), t('afterfire.dayAhead'));
  controls.append(dayBack, back, play, on, dayOn);
  const speeds = make('div', 'fire-clock-controls after-fire-speeds');
  const slower = button('fire-clock-step', '«', () => setSpeed(stepAfterRate(speed, -1)), t('afterfire.slower'));
  const speedOut = make('output', 'fire-clock-speed');
  const faster = button('fire-clock-step', '»', () => setSpeed(stepAfterRate(speed, 1)), t('afterfire.faster'));
  speeds.append(slower, speedOut, faster);

  const slider = make('input', 'fire-clock-slider');
  slider.type = 'range'; slider.min = String(span.from); slider.max = String(span.to); slider.step = '10';
  slider.setAttribute('aria-label', t('afterfire.time'));
  let dragging = false;
  slider.addEventListener('input', () => { dragging = true; time.textContent = afterClockText(Number(slider.value), span); });
  slider.addEventListener('change', () => { dragging = false; clock.set(clamp(Number(slider.value)), { rate: clock.rate() }); refresh(); });

  const placeSel = make('select', 'fire-clock-moments after-fire-places');
  placeSel.setAttribute('aria-label', t('afterfire.place'));
  const first = make('option', null, t('afterfire.placePick')); first.value = ''; placeSel.append(first);
  for (const id of places) { const o = make('option', null, t(`afterfire.p.${id}`, {}) || id); o.value = id; placeSel.append(o); }
  placeSel.addEventListener('change', () => { if (placeSel.value) go(placeSel.value); placeSel.value = ''; refresh(); });

  const body = make('div', 'fire-clock-body');
  body.id = `after-fire-body-${Math.floor(Math.random() * 1e9)}`;
  body.append(line, controls, speeds, slider, placeSel);
  fold.setAttribute('aria-controls', body.id);
  root.append(head, body);
  host.append(root);
  function setFolded(v, { keep = true } = {}) {
    root.dataset.folded = v ? 'yes' : 'no';
    fold.textContent = v ? '▴' : '▾';
    const words = t(v ? 'afterfire.unfold' : 'afterfire.fold');
    fold.setAttribute('aria-label', words); fold.title = words;
    fold.setAttribute('aria-expanded', v ? 'false' : 'true');
    if (keep) { try { win?.localStorage?.setItem(FOLD_KEY, v ? '1' : '0'); } catch { /* not kept: the bar still folds */ } }
  }
  let foldedBefore = false;
  try { foldedBefore = win?.localStorage?.getItem(FOLD_KEY) === '1'; } catch { foldedBefore = false; }
  setFolded(foldedBefore, { keep: false });

  function run() { clock.setRate(speed); refresh(); }
  function hold() { clock.setRate(0); refresh(); }
  function setSpeed(r) { speed = r; if (clock.rate() > 0) clock.setRate(r); refresh(); }
  function jump(by) { const m = clock.minute(); if (m === null) return; clock.set(clamp(m + by), { rate: clock.rate() }); refresh(); }
  function refresh() {
    const m = clock.minute();
    if (m === null) return;
    if (m >= span.to && clock.rate() > 0) clock.setRate(0);
    if (!dragging) { slider.value = String(Math.round(m)); time.textContent = afterClockText(m, span); }
    const running = clock.rate() > 0;
    for (const b of [play, quickPlay]) {
      b.textContent = running ? t('afterfire.pause') : t('afterfire.play');
      b.setAttribute('aria-pressed', running ? 'true' : 'false');
    }
    speedOut.textContent = t(`afterfire.rate${speed}`);
    slower.disabled = speed === AFTER_RATES[0]; faster.disabled = speed === AFTER_RATES[AFTER_RATES.length - 1];
    back.disabled = m <= span.from; dayBack.disabled = m <= span.from;
    on.disabled = m >= span.to; dayOn.disabled = m >= span.to;
    const words = afterStandingText(standingNow());
    if (line.textContent !== words) line.textContent = words;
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
  return { root, refresh, close, fold: (v) => setFolded(!!v), get folded() { return root.dataset.folded === 'yes'; },
    get closed() { return closed; }, get speed() { return speed; } };
}
