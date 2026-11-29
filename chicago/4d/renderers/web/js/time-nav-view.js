/**
 * time-nav-view.js — the time navigator's panel under the year chip (T-3893).
 *
 * One clock, drawn for whoever holds it (time-nav.js navMode): in free roam the visitor's own hour
 * (Run / Hold, −¼h / +¼h, slower and faster, a slider over the day, the named hours, the Season,
 * Other years); in a jaunt the jaunt's stops as the timeline, the Season the jaunt's; in the Great
 * Fire roam or the days after, that roam's clock (the same clock its bar drives), within its night
 * or its days. It draws nothing in the town itself: `ctx` reads and sets everything (main.js).
 * Built on first open; refreshed four times a second while open.
 */
import { t } from './strings/index.js';
import './strings/time-nav.js';
import { TOWN_RATES, STEP_MIN, DAY_MIN, DAY_TICKS, stepRate, nudge, clockText, timelinePlaces } from './time-nav.js';

export const REFRESH_MS = 250;
const SEASONS = ['spring', 'summer', 'fall', 'winter'];
const NS = 'http://www.w3.org/2000/svg';

function icon(doc, kind) {
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 12 12'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'tn-icon');
  const add = (tag, attrs) => { const el = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); svg.append(el); };
  if (kind === 'play') add('path', { d: 'M3 2 L10 6 L3 10 Z', fill: 'currentColor' });
  else if (kind === 'pause') { add('rect', { x: 2.5, y: 2, width: 2.6, height: 8, fill: 'currentColor' }); add('rect', { x: 7, y: 2, width: 2.6, height: 8, fill: 'currentColor' }); }
  else if (kind === 'lock') { add('rect', { x: 2, y: 5.5, width: 8, height: 5.5, rx: 1, fill: 'currentColor' }); add('path', { d: 'M4 5.5 V4 a2 2 0 0 1 4 0 V5.5', stroke: 'currentColor', 'stroke-width': 1.3, fill: 'none' }); }
  return svg;
}

/** The speed's words: '×60' and its plain reading. */
export function rateWords(rate) {
  return { mark: `×${rate}`, words: t(`timenav.rate${rate}`, `×${rate}`) };
}

/**
 * @param {HTMLElement} host  where the panel is placed (the HUD's chip column)
 * @param {object} ctx  see main.js api.timeNav: mode(), dateLine(), town, jaunt, seq, season, year, roams, onClose
 */
export function mountTimeNav(host, ctx) {
  const doc = host.ownerDocument, win = doc.defaultView;
  const make = (tag, cls, text) => { const el = doc.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };
  const button = (cls, text, action, label) => {
    const b = make('button', `tn-key ${cls || ''}`.trim(), text); b.type = 'button';
    if (label) { b.setAttribute('aria-label', label); b.title = label; }
    b.addEventListener('click', (e) => { e.stopPropagation(); action(); refresh(); });
    return b;
  };
  const root = make('section', 'time-nav');
  root.id = 'time-nav';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', t('timenav.title'));
  root.hidden = true;

  // Head: the title, and × to close.
  const head = make('div', 'tn-head');
  const title = make('h2', 'tn-label tn-title', t('timenav.title')); title.tabIndex = -1;
  const x = button('tn-x', '×', () => close(), t('timenav.close'));
  head.append(title, x);

  // The LED well: the clock, the day, and the state.
  const well = make('div', 'tn-well');
  const clock = make('output', 'tn-clock');
  const clockTime = make('span', 'tn-clock-time'), clockAmpm = make('small', 'tn-clock-ampm');
  clock.append(clockTime, clockAmpm);
  const dateLine = make('div', 'tn-date');
  const status = make('span', 'tn-status');
  well.append(clock, dateLine, status);

  // Transport: −¼h, Run / Hold, +¼h, «, the speed, ».
  const transport = make('div', 'tn-row tn-transport');
  const back = button('', '−¼h', () => step(-STEP_MIN), t('timenav.back'));
  const play = button('tn-primary tn-play', '', () => toggle());
  const on = button('', '+¼h', () => step(STEP_MIN), t('timenav.ahead'));
  const slower = button('tn-narrow', '«', () => setSpeed(-1), t('timenav.slower'));
  const speed = make('div', 'tn-speed');
  const speedMark = make('b'), speedWords = make('span');
  speed.append(speedMark, speedWords);
  const faster = button('tn-narrow', '»', () => setSpeed(1), t('timenav.faster'));
  transport.append(back, play, on, slower, speed, faster);

  // The slider over the day (or the roam's span), its ticks, the named hours.
  const scale = make('div', 'tn-scale');
  const slider = make('input', 'tn-slider');
  slider.type = 'range'; slider.step = '1';
  let dragging = false;
  slider.addEventListener('input', () => { dragging = true; paintClock(Number(slider.value)); });
  slider.addEventListener('change', () => { dragging = false; setMinute(Number(slider.value)); refresh(); });
  const ticks = make('div', 'tn-ticks');
  scale.append(slider, ticks);
  const names = make('div', 'tn-names');

  // A jaunt's stops.
  const stops = make('div', 'tn-stops');
  const stopRow = make('div', 'tn-row tn-stoprow');
  const stopBack = button('', '', () => goStop(-1));
  const stopHere = make('div', 'tn-speed tn-stophere');
  const stopHereB = make('b'), stopHereS = make('span');
  stopHere.append(stopHereB, stopHereS);
  const stopAhead = button('', '', () => goStop(1));
  stopRow.append(stopBack, stopHere, stopAhead);
  const stopLine = make('div', 'tn-stopline');
  const stopNote = make('p', 'tn-note', t('timenav.jauntNote'));
  stops.append(stopRow, stopLine, stopNote);

  // Moments of the fire night.
  const moments = make('label', 'tn-line tn-moments');
  const momentsLabel = make('span', 'tn-label', t('timenav.moments'));
  const momentSel = make('select', 'tn-select');
  momentSel.setAttribute('aria-label', t('timenav.moments'));
  momentSel.addEventListener('change', () => { if (momentSel.value) ctx.seq?.moment?.(momentSel.value); momentSel.value = ''; refresh(); });
  moments.append(momentsLabel, momentSel);

  // The Season.
  const seasonSect = make('div', 'tn-sect');
  const seasonHead = make('div', 'tn-line');
  const seasonLabel = make('span', 'tn-label', t('timenav.season'));
  const seasonTag = make('span', 'tn-tag');
  seasonHead.append(seasonLabel, seasonTag);
  const seg = make('div', 'tn-seg');
  seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', t('timenav.season'));
  const segKeys = SEASONS.map((s) => {
    const b = make('button', 'tn-segkey', t(`timenav.${s}`)); b.type = 'button'; b.dataset.season = s;
    b.setAttribute('role', 'radio');
    b.addEventListener('click', (e) => { e.stopPropagation(); if (!ctx.season.locked()) { ctx.season.set(s); refresh(); } });
    seg.append(b); return b;
  });
  seasonSect.append(seasonHead, seg);

  // The year (free roam) or your own time (in a jaunt).
  const yearSect = make('div', 'tn-sect');
  const yearHead = make('div', 'tn-line');
  const yearLabel = make('span', 'tn-label');
  const yearLink = make('button', 'tn-link'); yearLink.type = 'button';
  yearLink.addEventListener('click', (e) => { e.stopPropagation(); if (mode === 'jaunt') ctx.jaunt?.end?.(); else { close({ focus: false }); ctx.year?.open?.(); } refresh(); });
  yearHead.append(yearLabel, yearLink);
  const yearNote = make('p', 'tn-note');
  yearSect.append(yearHead, yearNote);

  // 1871: the three roams.
  const roamSect = make('div', 'tn-sect tn-roams');
  const roamLabel = make('span', 'tn-label', t('timenav.sequences'));
  const roamRow = make('div', 'tn-row tn-roamrow');
  const roamKeys = [['before', 'timenav.before'], ['fire', 'timenav.great'], ['after', 'timenav.afterFire']].map(([id, key]) => {
    const b = button('tn-roam', t(key), () => ctx.roams?.open?.(id)); b.dataset.roam = id; return b;
  });
  roamRow.append(...roamKeys);
  const roamNote = make('p', 'tn-note');
  roamSect.append(roamLabel, roamRow, roamNote);

  root.append(head, well, transport, scale, names, stops, moments, seasonSect, yearSect, roamSect);
  host.append(root);

  const onKey = (event) => {
    if (root.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
  };
  doc.addEventListener('keydown', onKey, true);
  const onDown = (event) => {
    if (root.hidden) return;
    const chip = ctx.chip?.();
    if (root.contains(event.target) || chip?.contains(event.target)) return;
    close({ focus: false });
  };
  doc.addEventListener('pointerdown', onDown, true);

  let mode = null, timer = null, speedWanted = 1, builtFor = '';
  const clockOf = () => (mode === 'fire' || mode === 'after' ? ctx.seq : mode === 'town' ? ctx.town : null);
  const ratesOf = () => (mode === 'fire' || mode === 'after' ? ctx.seq?.rates ?? TOWN_RATES : TOWN_RATES);

  function build() {
    const key = `${mode}|${ctx.seq?.id ?? ''}`;
    if (key === builtFor) return;
    builtFor = key;
    root.dataset.mode = mode;
    title.textContent = t(mode === 'jaunt' ? 'timenav.titleJaunt' : mode === 'fire' ? 'timenav.titleFire' : mode === 'after' ? 'timenav.titleAfter' : 'timenav.title');
    const timed = mode !== 'jaunt';
    transport.hidden = !timed; scale.hidden = !timed; stops.hidden = timed;
    names.hidden = mode !== 'town';
    moments.hidden = !(mode === 'fire' && ctx.seq?.moments?.length);
    roamSect.hidden = !ctx.roams;
    yearSect.hidden = mode === 'fire' || mode === 'after';
    // The slider's span and its ticks.
    ticks.replaceChildren();
    if (timed) {
      const span = mode === 'town' ? { from: 0, to: DAY_MIN - 1, ticks: DAY_TICKS } : { from: ctx.seq.from, to: ctx.seq.to, ticks: ctx.seq.ticks ?? [] };
      slider.min = String(span.from); slider.max = String(span.to);
      slider.setAttribute('aria-label', t(mode === 'town' ? 'timenav.slider' : 'timenav.sliderFire'));
      for (const [m, label] of span.ticks) {
        const s = make('span', null, label);
        const at = (m - span.from) / Math.max(1, span.to - span.from);
        s.style.left = `${Math.max(0, Math.min(1, at)) * 100}%`;
        if (at <= 0.02) s.dataset.edge = 'start'; else if (at >= 0.98) s.dataset.edge = 'end';
        ticks.append(s);
      }
    }
    // The named hours (free roam).
    names.replaceChildren();
    if (mode === 'town') {
      for (const n of ctx.town.names) {
        const b = button('tn-name', n.label, () => ctx.town.named(n.id)); b.dataset.name = n.id;
        names.append(b);
      }
    }
    // The fire night's moments.
    momentSel.replaceChildren();
    if (!moments.hidden) {
      const first = make('option', null, t('timenav.momentPick')); first.value = ''; momentSel.append(first);
      for (const m of ctx.seq.moments) { const o = make('option', null, m.label); o.value = m.id; momentSel.append(o); }
    }
    if (ctx.roams) roamNote.textContent = mode === 'fire' ? t('timenav.sameClock') : mode === 'after' ? t('timenav.sameDayClock') : '';
    roamNote.hidden = !roamNote.textContent;
  }

  function paintClock(m) {
    const c = clockOf();
    const text = c?.text ? c.text(m) : clockText(m);
    clockTime.textContent = text.time; clockAmpm.textContent = text.ampm;
    if (text.date) dateLine.textContent = text.date;
  }

  function refresh() {
    if (root.hidden) return;
    mode = ctx.mode();
    build();
    const c = clockOf();
    dateLine.textContent = ctx.dateLine();
    const running = !!c && c.rate() > 0;
    if (c) {
      const m = c.minute();
      if (Number.isFinite(m)) {
        if (!dragging) { slider.value = String(Math.round(m)); paintClock(m); }
      }
      if (running) speedWanted = c.rate();
      const r = running ? c.rate() : speedWanted;
      const w = rateWords(r);
      speedMark.textContent = w.mark; speedWords.textContent = w.words;
      const rates = ratesOf();
      slower.disabled = r <= rates[0]; faster.disabled = r >= rates[rates.length - 1];
      play.replaceChildren(icon(doc, running ? 'pause' : 'play'), doc.createTextNode(t(running ? 'timenav.pause' : 'timenav.play')));
      play.setAttribute('aria-pressed', running ? 'true' : 'false');
    } else {
      const j = ctx.jaunt?.current?.();
      const now = j?.minute;
      if (Number.isFinite(now)) paintClock(now);
      paintStops(j);
    }
    let state = mode === 'jaunt' ? t('timenav.jaunt') : t(running ? 'timenav.running' : 'timenav.held');
    if (mode === 'fire' || mode === 'after') state = `${t(mode === 'fire' ? 'timenav.fire' : 'timenav.after')} · ${state}`;
    if (status.textContent !== state) status.replaceChildren(make('span', null, state));
    status.dataset.on = running ? 'yes' : 'no';
    root.dataset.running = running ? 'yes' : 'no';
    // The named hour in force.
    const named = mode === 'town' ? ctx.town.namedNow?.() : null;
    for (const b of names.children) b.setAttribute('aria-pressed', b.dataset.name === named && !running ? 'true' : 'false');
    // The Season.
    const season = ctx.season.current(), locked = ctx.season.locked();
    for (const b of segKeys) {
      const on = b.dataset.season === season;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.disabled = locked && !on;
    }
    seg.dataset.locked = locked ? 'yes' : 'no';
    seasonTag.replaceChildren();
    if (locked) { seasonTag.append(icon(doc, 'lock'), doc.createTextNode(t(mode === 'jaunt' ? 'timenav.seasonLocked' : 'timenav.seasonFire'))); seasonTag.dataset.kind = 'lock'; }
    else { seasonTag.textContent = `⟳ ${t('timenav.seasonNote')}`; seasonTag.dataset.kind = 'reload'; }
    seasonLabel.textContent = t('timenav.season');
    // The year, or your own time.
    if (mode === 'jaunt') {
      yearLabel.textContent = t('timenav.own');
      yearLink.textContent = `${t('timenav.endJaunt')} ›`;
      const own = ctx.jaunt?.own?.();
      yearNote.textContent = own ? t('timenav.ownBack', { time: own.time, season: t(`timenav.${own.season}`, own.season) }) : '';
    } else {
      yearLabel.textContent = t('timenav.year');
      yearLink.textContent = `${ctx.year?.label ?? ''} · ${t('timenav.otherYears')} ›`;
      yearNote.textContent = `⟳ ${t('timenav.yearNote')}`;
    }
    for (const b of roamKeys) b.setAttribute('aria-pressed', b.dataset.roam === (mode === 'fire' ? 'fire' : mode === 'after' ? 'after' : 'before') ? 'true' : 'false');
  }

  function paintStops(j) {
    const list = j?.stops ?? [];
    const here = list.findIndex((s) => s.state === 'here');
    stopHereB.textContent = here >= 0 ? t('timenav.stop', { n: here + 1, of: list.length }) : '';
    const hereTime = here >= 0 && Number.isFinite(list[here].minute) ? clockText(list[here].minute) : null;
    stopHereS.textContent = hereTime ? `${hereTime.time} ${hereTime.ampm}` : '';
    stopBack.textContent = here > 0 ? `‹ ${t('timenav.stopBack', { n: here })}` : '‹';
    stopAhead.textContent = here >= 0 && here < list.length - 1 ? `${t('timenav.stopAhead', { n: here + 2 })} ›` : '›';
    stopBack.disabled = !(here > 0); stopAhead.disabled = !(here >= 0 && here < list.length - 1);
    const key = list.map((s) => `${s.id}:${s.state}:${s.minute}`).join('|');
    if (stopLine.dataset.key === key) return;
    stopLine.dataset.key = key;
    stopLine.replaceChildren(make('i', 'tn-track'));
    const places = timelinePlaces(list);
    list.forEach((s, i) => {
      const b = make('button', 'tn-stop'); b.type = 'button'; b.dataset.state = s.state;
      b.style.left = `${places[i] * 100}%`;
      const when = Number.isFinite(s.minute) ? (({ time, ampm }) => `${time} ${ampm}`)(clockText(s.minute)) : '';
      const words = when ? t('timenav.stopAt', { n: i + 1, time: when }) : t('timenav.stopBack', { n: i + 1 });
      b.setAttribute('aria-label', words); b.title = words;
      if (s.state === 'here') b.setAttribute('aria-current', 'step');
      b.addEventListener('click', (e) => { e.stopPropagation(); ctx.jaunt?.jump?.(s.id); refresh(); });
      stopLine.append(b);
    });
    const firstTime = list.find((s) => Number.isFinite(s.minute)), lastTime = [...list].reverse().find((s) => Number.isFinite(s.minute));
    for (const [s, edge] of [[firstTime, 'start'], [lastTime, 'end']]) {
      if (!s || (edge === 'end' && s === firstTime)) continue;
      const { time, ampm } = clockText(s.minute);
      const l = make('span', 'tn-stoptime', `${time}${ampm[0]}`); l.dataset.edge = edge;
      stopLine.append(l);
    }
  }

  function goStop(by) {
    const j = ctx.jaunt?.current?.();
    const list = j?.stops ?? [];
    const here = list.findIndex((s) => s.state === 'here');
    const to = list[here + by];
    if (to) ctx.jaunt?.jump?.(to.id);
  }
  function toggle() {
    const c = clockOf(); if (!c) return;
    if (c.rate() > 0) c.setRate(0); else c.setRate(speedWanted);
  }
  function setSpeed(by) {
    const c = clockOf(); if (!c) return;
    speedWanted = stepRate(c.rate() > 0 ? c.rate() : speedWanted, by, ratesOf());
    if (c.rate() > 0) c.setRate(speedWanted);
  }
  function setMinute(m) { const c = clockOf(); if (c) c.set(m); }
  function step(by) {
    const c = clockOf(); if (!c) return;
    const m = c.minute(); if (!Number.isFinite(m)) return;
    if (mode === 'town') c.set(nudge(m, by));
    else c.set(Math.max(ctx.seq.from, Math.min(ctx.seq.to, m + by)));
  }

  function open({ focus = true } = {}) {
    if (!root.hidden) return;
    root.hidden = false;
    const r = ctx.chip?.()?.getBoundingClientRect?.();
    if (r && r.height) root.style.top = `${Math.round(r.bottom + 8)}px`;
    builtFor = '';
    refresh();
    timer = win?.setInterval ? win.setInterval(refresh, REFRESH_MS) : null;
    ctx.onToggle?.(true);
    if (focus) title.focus({ preventScroll: true });
  }
  function close({ focus = true } = {}) {
    if (root.hidden) return;
    root.hidden = true;
    if (timer !== null) { win.clearInterval(timer); timer = null; }
    ctx.onToggle?.(false);
    if (focus) ctx.chip?.()?.focus?.({ preventScroll: true });
  }
  return {
    root, open, close, refresh,
    toggle: (o) => (root.hidden ? open(o) : close(o)),
    get isOpen() { return !root.hidden; },
    destroy() { close({ focus: false }); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('pointerdown', onDown, true); root.remove(); },
  };
}
