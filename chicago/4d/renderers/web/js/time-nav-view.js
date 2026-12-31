/**
 * time-nav-view.js — the time navigator, docked bottom right (T-3893).
 *
 * The owner, 2026-11-29, after the first pictures: "moving the time navigator to the lower right
 * and then integrating the roam-specific controls and items and jaunt specific controls and items
 * together so its a universal control window". So the panel is one window at the bottom right:
 * free roam's clock when the chip (or T) opens it; the Great Fire's and the days after's, with
 * their bar's places, moments and standing line hosted inside it (`slot`) and Leave on its head;
 * and in a jaunt it sits inside the jaunt's own panel, between the story and its keys, as the
 * jaunt's clock and its stops (`Read` folds it to one line). It folds to one line (▾).
 *
 * One clock, drawn for whoever holds it (time-nav.js navMode): in free roam the visitor's own hour
 * (Run / Hold, back and on a quarter hour, the speed, a slider over the day, the named hours, the Season,
 * Other years); in a jaunt the jaunt's stops as the timeline, the Season the jaunt's; in the Great
 * Fire roam or the days after, that roam's clock (the same clock its bar drives), within its night
 * or its days. It draws nothing in the town itself: `ctx` reads and sets everything (main.js).
 * Built on first open; refreshed four times a second while open.
 */
import { t } from './strings/index.js';
import './strings/time-nav.js';
import { TOWN_RATES, STEP_MIN, DAY_MIN, DAY_TICKS, nudge, clockText, timelinePlaces } from './time-nav.js';

export const REFRESH_MS = 250;
const SEASONS = ['spring', 'summer', 'fall', 'winter'];
const NS = 'http://www.w3.org/2000/svg';

/** Single-colour icons (currentColor), 24-unit boxes: the player's keys and the seasons. */
const ICONS = {
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pause: '<rect x="6.5" y="5.5" width="4" height="13" rx="1" fill="currentColor"/><rect x="13.5" y="5.5" width="4" height="13" rx="1" fill="currentColor"/>',
  back15: '<path d="M5.6 8.5A8 8 0 1 1 4 13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M5.6 3.8v4.9h4.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><text x="12.6" y="16.4" text-anchor="middle" font-size="7.4" font-weight="700" font-family="system-ui,sans-serif" fill="currentColor">15</text>',
  on15: '<path d="M18.4 8.5A8 8 0 1 0 20 13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M18.4 3.8v4.9h-4.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><text x="11.4" y="16.4" text-anchor="middle" font-size="7.4" font-weight="700" font-family="system-ui,sans-serif" fill="currentColor">15</text>',
  up: '<path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  down: '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  spring: '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-9"/><path d="M12 14c-4.5 0-7-2.5-7-7 4.5 0 7 2.5 7 7z"/><path d="M12 12c0-4.5 2.5-7 7-7 0 4.5-2.5 7-7 7z"/></g>',
  summer: '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></g>',
  fall: '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19C5 10.5 10.5 5 19 5c0 8.5-5.5 14-14 14z"/><path d="M5 19l9-9M10 14h3.5M10 14v-3.5"/></g>',
  winter: '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5"/><path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/></g>',
};
/** A skip key's arrow round its step ('15', '1h'). */
function skipIcon(doc, dir, label) {
  const svg = icon(doc, dir < 0 ? 'back15' : 'on15');
  const text = svg.querySelector('text'); if (text) text.textContent = label;
  return svg;
}
function icon(doc, kind, cls = 'tn-icon') {
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', cls);
  svg.innerHTML = ICONS[kind] ?? '';
  return svg;
}

/** The speed's words: '×60' and its plain reading. */
export function rateWords(rate) {
  return { mark: `${rate}×`, words: t(`timenav.rate${rate}`, `${rate}×`) };
}

/**
 * @param {HTMLElement} host  where the window is placed (the page's body)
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
  root.classList.add('tn-dock');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', t('timenav.title'));
  root.hidden = true;

  // Head: the title; fold (▾), Leave in a fire roam, × in free roam.
  const head = make('div', 'tn-head');
  const title = make('h2', 'tn-label tn-title', t('timenav.title')); title.tabIndex = -1;
  const ends = make('div', 'tn-ends');
  const foldKey = button('tn-x tn-fold', '', () => setFolded(true), t('timenav.fold'));
  foldKey.append(icon(doc, 'down')); foldKey.setAttribute('aria-expanded', 'true');
  const leaveKey = button('tn-leave', t('timenav.leave'), () => ctx.seq?.leave?.(), t('timenav.leaveLong'));
  const x = button('tn-x', '×', () => close(), t('timenav.close'));
  ends.append(foldKey, leaveKey, x);
  head.append(title, ends);

  // Folded: one line, the clock, Run / Hold and the way back open.
  const mini = make('div', 'tn-mini');
  const miniLed = make('button', 'tn-mini-led'); miniLed.type = 'button';
  const miniTime = make('b'), miniSub = make('span');
  miniLed.append(miniTime, miniSub);
  miniLed.addEventListener('click', (e) => { e.stopPropagation(); setFolded(false); });
  const miniPlay = button('tn-play tn-mini-play', '', () => runHold('compact'));
  const miniLeave = button('tn-leave', t('timenav.leave'), () => ctx.seq?.leave?.(), t('timenav.leaveLong'));
  const unfold = button('tn-x tn-unfold', '', () => setFolded(false), t('timenav.unfold'));
  unfold.append(icon(doc, 'up')); unfold.setAttribute('aria-expanded', 'false');
  mini.append(miniLed, miniPlay, miniLeave, unfold);

  // The LED well: the clock, the day, and the state.
  const well = make('div', 'tn-well');
  const clock = make('output', 'tn-clock');
  const clockTime = make('span', 'tn-clock-time'), clockAmpm = make('small', 'tn-clock-ampm');
  clock.append(clockTime, clockAmpm);
  const dateLine = make('div', 'tn-date');
  const status = make('span', 'tn-status');
  well.append(clock, dateLine, status);

  // The ordinary town clock owns the day. The fair, fire and jaunts have their own calendars.
  const day = ctx.viewingDate;
  const dayRow = make('label', 'tn-line tn-view-day');
  const dayInput = make('input', 'tn-date-input');
  if (day) {
    dayInput.type = 'date';
    dayInput.required = true;
    dayInput.min = day.min;
    dayInput.max = day.max;
    dayRow.append(make('span', 'tn-label', t('timenav.viewingDate')), dayInput);
    dayInput.addEventListener('change', () => {
      if (dayInput.validity.valid && dayInput.value !== day.current() && ctx.mode() === 'town') {
        day.set(dayInput.value);
        refresh();
      }
    });
    dayInput.addEventListener('blur', () => { dayInput.value = day.current(); });
  }

  // Transport: −¼h, Run / Hold, +¼h, «, the speed, ».
  // The owner, 2026-11-29: back and on a quarter hour as a music player's skip keys, and the speed
  // as a small key that opens its list, as a video player's does.
  const transport = make('div', 'tn-row tn-transport');
  const back = button('tn-skip', '', () => step(-1), t('timenav.back'));
  const play = button('tn-play', '', () => runHold('panel'));
  const on = button('tn-skip', '', () => step(1), t('timenav.ahead'));
  // The owner, 2026-11-29: say they are minutes ("15 min"; an hour in the days after the fire).
  function paintSkips() {
    const hour = (ctx.seq?.step ?? STEP_MIN) >= 60 && mode !== 'town';
    for (const [b, dir] of [[back, -1], [on, 1]]) {
      b.replaceChildren(skipIcon(doc, dir, hour ? '1h' : '15'), make('span', 'tn-skipcap', t(hour ? 'timenav.hour1' : 'timenav.min15')));
      const words = t(hour ? (dir < 0 ? 'timenav.backHour' : 'timenav.aheadHour') : (dir < 0 ? 'timenav.back' : 'timenav.ahead'));
      b.setAttribute('aria-label', words); b.title = words;
    }
  }
  const speedKey = button('tn-speedkey', '', () => setMenu(speedMenu.hidden), t('timenav.speed'));
  speedKey.setAttribute('aria-haspopup', 'menu'); speedKey.setAttribute('aria-expanded', 'false');
  const speedMark = make('b');
  speedKey.append(speedMark, doc.createTextNode(' ▾'));
  const player = make('div', 'tn-player');
  player.append(back, play, on);
  const speedMenu = make('div', 'tn-speedmenu');
  transport.append(player, speedKey, speedMenu);
  // The fire roam's 'how long the fire takes to burn through the city at this speed' (the fire
  // bar's own words, seq.note), under the speed it goes by.
  const noteLine = make('p', 'tn-through');
  noteLine.hidden = true;
  speedMenu.setAttribute('role', 'menu'); speedMenu.setAttribute('aria-label', t('timenav.speed'));
  speedMenu.hidden = true;
  speedMenu.id = 'time-nav-speeds'; speedKey.setAttribute('aria-controls', speedMenu.id);
  function setMenu(on) {
    speedMenu.hidden = !on; speedKey.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { paintMenu(); speedMenu.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }); }
  }
  function paintMenu() {
    const c = clockOf(), now = c && c.rate() > 0 ? c.rate() : speedWanted;
    speedMenu.replaceChildren(...ratesOf().map((r) => {
      const b = make('button', 'tn-speedopt'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.dataset.rate = String(r);
      b.setAttribute('aria-checked', r === now ? 'true' : 'false');
      const w = rateWords(r);
      b.append(make('b', null, w.mark), make('span', null, w.words));
      b.addEventListener('click', (e) => { e.stopPropagation(); pickSpeed(r); setMenu(false); speedKey.focus({ preventScroll: true }); refresh(); });
      return b;
    }));
  }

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
  // A fire roam's bar, hosted: its standing line, places and moments (main.js mounts it here).
  const slot = make('div', 'tn-slot');
  // The moments of the night, marked along the slider.
  const marks = make('div', 'tn-marks');
  scale.append(marks);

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
  // In a jaunt: a head with Read (the owner, 2026-11-29: "collapsible so you could read the full
  // text easier"), which folds the clock and the stops to one line; and the line itself.
  const jhead = make('div', 'tn-line tn-jhead');
  const jlabel = make('span', 'tn-label', t('timenav.titleJaunt'));
  const readKey = button('tn-read', '', () => setReading(root.dataset.reading !== 'yes'));
  jhead.append(jlabel, readKey);
  const jline = make('button', 'tn-jline'); jline.type = 'button';
  // The teen playtest, 2026-12-05 ("the time box takes about a third of the panel"): in a jaunt
  // the window starts folded to this one line (the hour and the stop), and opens on a tap.
  const jlineLabel = make('span', 'tn-jline-k', t('timenav.title')), jlineTime = make('b'), jlineStop = make('span');
  const jlineMore = make('i', 'tn-jline-more', '▾'); jlineMore.setAttribute('aria-hidden', 'true');
  jline.append(jlineLabel, jlineTime, jlineStop, jlineMore);
  jline.addEventListener('click', (e) => { e.stopPropagation(); setReading(false); });
  const ownNote = make('p', 'tn-note tn-own');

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
    const b = make('button', 'tn-segkey'); b.type = 'button'; b.dataset.season = s;
    const name = make('span', 'tn-segname');
    name.append(icon(doc, s, 'tn-icon tn-season-icon'), make('span', null, t(`timenav.${s}`)));
    // The owner, 2026-11-29: each season's button shows the day it shows.
    b.append(name, make('span', 'tn-segdate', ctx.season.day?.(s) ?? ''));
    b.setAttribute('role', 'radio');
    b.addEventListener('click', (e) => { e.stopPropagation(); if (!ctx.season.locked()) { ctx.season.set(s); refresh(); } });
    seg.append(b); return b;
  });
  seasonSect.append(seasonHead, seg);

  // T-4398: the 1893 fair's day (any day it was open). Picking one shows that day's words;
  // Go builds the fair again for it (main.js ctx.fairDay.go), so it asks first.
  const fair = ctx.fairDay ?? null;
  const fairSect = make('div', 'tn-sect tn-fair');
  let fairWanted = null;
  const fairHead = make('div', 'tn-line');
  const fairLabel = make('span', 'tn-label', t('timenav.fairDay'));
  const fairShown = make('span', 'tn-tag tn-fair-now');
  fairHead.append(fairLabel, fairShown);
  const fairRow = make('div', 'tn-row tn-fair-row');
  const fairBack = button('tn-fair-step', '‹', () => wantFair(fair.step(fairWanted ?? fair.current(), -1)));
  const fairOn = button('tn-fair-step', '›', () => wantFair(fair.step(fairWanted ?? fair.current(), 1)));
  fairBack.setAttribute('aria-label', t('timenav.fairBack')); fairOn.setAttribute('aria-label', t('timenav.fairOn'));
  const fairInput = make('input', 'tn-fair-date');
  fairInput.type = 'date';
  fairInput.setAttribute('aria-label', t('timenav.fairPick'));
  fairInput.addEventListener('change', () => { if (fairInput.value) wantFair(fairInput.value); });
  fairInput.addEventListener('click', (e) => e.stopPropagation());
  fairRow.append(fairBack, fairInput, fairOn);
  const fairKeys = make('div', 'tn-row tn-fair-keys');
  const fairPresetKeys = (fair?.presets ?? []).map((p) => {
    const b = button('tn-fair-key', p.label, () => wantFair(p.day));
    b.dataset.day = p.day; return b;
  });
  fairKeys.append(...fairPresetKeys);
  const fairNotes = make('ul', 'tn-fair-notes');
  const fairAsk = make('div', 'tn-confirm');
  fairAsk.setAttribute('role', 'group'); fairAsk.hidden = true;
  const fairLeave = make('p', 'tn-confirm-from'), fairTo = make('p', 'tn-confirm-to', t('timenav.fairRebuild'));
  const fairAskKeys = make('div', 'tn-row tn-confirm-keys');
  const fairStay = button('tn-confirm-stay', t('timenav.stay'), () => wantFair(null));
  const fairGo = button('tn-confirm-go', t('timenav.go'), () => { const d = fairWanted; if (d && !fair.locked()) { fairGo.disabled = true; fairTo.textContent = t('timenav.fairGoing'); fair.go(d); } });
  fairAskKeys.append(fairStay, fairGo);
  fairAsk.append(fairLeave, fairTo, fairAskKeys);
  fairSect.append(fairHead, fairRow, fairKeys, fairNotes, fairAsk);
  function wantFair(day) {
    if (!fair) return;
    fairWanted = day && day >= fair.min && day <= fair.max && day !== fair.current() ? day : null;
    paintFair();
  }
  function paintFair() {
    if (!fair) return;
    const now = fair.current(), shown = fairWanted ?? now;
    fairShown.textContent = fair.words(now);
    fairInput.min = fair.min; fairInput.max = fair.max;
    if (doc.activeElement !== fairInput) fairInput.value = shown;
    fairBack.disabled = shown <= fair.min; fairOn.disabled = shown >= fair.max;
    for (const b of fairPresetKeys) b.setAttribute('aria-pressed', b.dataset.day === shown ? 'true' : 'false');
    const lines = fair.notes(shown);
    if (fairNotes.dataset.day !== shown) {
      fairNotes.dataset.day = shown;
      fairNotes.replaceChildren(...lines.map((l) => make('li', null, l)));
    }
    fairAsk.hidden = !fairWanted;
    if (fairWanted) fairLeave.textContent = t('timenav.fairLeave', { from: fair.words(now), to: fair.words(fairWanted) });
  }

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
    const b = button('tn-roam', t(key), () => askRoam(id)); b.dataset.roam = id; return b;
  });
  roamRow.append(...roamKeys);
  const roamNote = make('p', 'tn-note');
  // The owner, 2026-11-29: a check before going to another roam, saying the day and hour being
  // left and where and when the visitor will be.
  const roamAsk = make('div', 'tn-confirm');
  roamAsk.setAttribute('role', 'group'); roamAsk.hidden = true;
  const roamLeave = make('p', 'tn-confirm-from'), roamTo = make('p', 'tn-confirm-to');
  const roamKeysAsk = make('div', 'tn-row tn-confirm-keys');
  const roamStay = button('tn-confirm-stay', t('timenav.stay'), () => { roamAsk.hidden = true; roamWanted = null; });
  const roamGo = button('tn-confirm-go', t('timenav.go'), () => { const id = roamWanted; roamAsk.hidden = true; roamWanted = null; if (id) ctx.roams?.open?.(id); refresh(); });
  roamKeysAsk.append(roamStay, roamGo);
  roamAsk.append(roamLeave, roamTo, roamKeysAsk);
  roamSect.append(roamLabel, roamRow, roamAsk, roamNote);
  let roamWanted = null;
  const roamNow = () => (mode === 'fire' ? 'fire' : mode === 'after' ? 'after' : 'before');
  const roamName = (id) => t(id === 'fire' ? 'timenav.great' : id === 'after' ? 'timenav.afterFire' : 'timenav.before');
  function askRoam(id) {
    if (id === roamNow() || !ctx.roams) { roamAsk.hidden = true; roamWanted = null; return; }
    const here = ctx.roams.here?.() ?? {}, there = ctx.roams.where?.(id) ?? {};
    roamWanted = id;
    roamAsk.setAttribute('aria-label', roamName(id));
    roamLeave.textContent = t('timenav.roamLeave', { from: roamName(roamNow()), when: here.when ?? '' });
    roamTo.textContent = t('timenav.roamTo', { to: roamName(id), when: there.when ?? '', place: there.place ?? '' });
    roamAsk.hidden = false;
    roamGo.focus({ preventScroll: true });
  }

  root.append(head, mini, jhead, jline, well, dayRow, transport, noteLine, scale, names, stops, ownNote, slot, moments, fairSect, seasonSect, yearSect, roamSect);
  host.append(root);
  const home = host;

  const onKey = (event) => {
    if (root.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      if (!speedMenu.hidden) { setMenu(false); speedKey.focus({ preventScroll: true }); return; }
      if (!root.contains(doc.activeElement) && doc.activeElement !== ctx.chip?.()) return;
      if (mode === 'town') close(); else if (mode !== 'jaunt') setFolded(true);
    }
  };
  doc.addEventListener('keydown', onKey, true);
  // A click away closes the speed list (the window itself stays: it is docked).
  const onDown = (event) => {
    if (speedMenu.hidden || speedMenu.contains(event.target) || speedKey.contains(event.target)) return;
    setMenu(false);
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
    const timed = mode !== 'jaunt', hosted = (mode === 'fire' || mode === 'after') && !!slot.firstElementChild;
    transport.hidden = !timed; scale.hidden = !timed; stops.hidden = timed;
    head.hidden = !timed; jhead.hidden = timed; ownNote.hidden = timed;
    names.hidden = mode !== 'town';
    // A hosted bar carries the night's moments itself.
    moments.hidden = hosted || !(mode === 'fire' && ctx.seq?.moments?.length);
    slot.hidden = !(mode === 'fire' || mode === 'after');
    seasonSect.hidden = mode === 'jaunt' || mode === 'fire' || mode === 'after';
    roamSect.hidden = !ctx.roams || mode === 'jaunt';
    fairSect.hidden = !fair || mode !== 'town';
    dayRow.hidden = !day || mode !== 'town';
    yearSect.hidden = mode !== 'town';
    leaveKey.hidden = miniLeave.hidden = !(mode === 'fire' || mode === 'after');
    x.hidden = mode !== 'town';
    miniPlay.hidden = !timed;
    paintSkips();
    marks.replaceChildren();
    if (mode === 'fire' && ctx.seq?.moments?.length) {
      for (const mo of ctx.seq.moments) {
        if (!Number.isFinite(mo.minute)) continue;
        const i = make('i'); i.title = mo.label;
        i.style.left = `${Math.max(0, Math.min(1, (mo.minute - ctx.seq.from) / Math.max(1, ctx.seq.to - ctx.seq.from))) * 100}%`;
        marks.append(i);
      }
    }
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
    // One window, one clock: the bar's places live inside it, so there is no second clock to name.
    roamNote.hidden = true;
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
    place();
    build();
    const c = clockOf();
    dateLine.textContent = ctx.dateLine();
    // The clock repaints four times a second. Leave a partially typed date alone.
    if (!dayRow.hidden && doc.activeElement !== dayInput && dayInput.value !== day.current()) dayInput.value = day.current();
    const running = !!c && c.rate() > 0;
    if (c) {
      const m = c.minute();
      if (Number.isFinite(m)) {
        if (!dragging) { slider.value = String(Math.round(m)); paintClock(m); }
      }
      if (running) speedWanted = c.rate();
      const r = running ? c.rate() : speedWanted;
      const w = rateWords(r);
      speedMark.textContent = w.mark;
      const note = (mode === 'fire' || mode === 'after') && Number.isFinite(c.minute()) ? (ctx.seq?.note?.(c.minute(), r) ?? '') : '';
      noteLine.hidden = !note;
      if (noteLine.textContent !== note) noteLine.textContent = note;
      speedKey.setAttribute('aria-label', `${t('timenav.speed')}: ${w.words}`); speedKey.title = w.words;
      if (play.dataset.running !== String(running)) {
        play.dataset.running = String(running);
        play.replaceChildren(icon(doc, running ? 'pause' : 'play'));
        const words = t(running ? 'timenav.pause' : 'timenav.play');
        play.setAttribute('aria-label', words); play.title = words;
      }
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
      b.lastChild.textContent = ctx.season.day?.(b.dataset.season) ?? '';
    }
    seg.dataset.locked = locked ? 'yes' : 'no';
    seasonTag.replaceChildren();
    if (locked) { seasonTag.append(icon(doc, 'lock'), doc.createTextNode(t(mode === 'jaunt' ? 'timenav.seasonLocked' : 'timenav.seasonFire'))); seasonTag.dataset.kind = 'lock'; }
    else delete seasonTag.dataset.kind;
    seasonLabel.textContent = t('timenav.season');
    if (fair && !fairSect.hidden) paintFair();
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
    for (const b of roamKeys) b.setAttribute('aria-pressed', b.dataset.roam === roamNow() ? 'true' : 'false');
    if (roamWanted === roamNow()) { roamAsk.hidden = true; roamWanted = null; }
    // Folded: the one line.
    miniTime.replaceChildren(doc.createTextNode(clockTime.textContent), make('small', null, clockAmpm.textContent));
    const sub = mode === 'town' ? `${dateLine.textContent} · ${running ? `${speedMark.textContent} · ${t('timenav.running')}` : t('timenav.held')}`
      : `${t(mode === 'fire' ? 'timenav.great' : 'timenav.afterFire')} · ${dateLine.textContent}`;
    if (miniSub.textContent !== sub) miniSub.textContent = sub;
    miniLed.setAttribute('aria-label', `${clockTime.textContent} ${clockAmpm.textContent}, ${sub}. ${t('timenav.unfold')}`);
    if (miniPlay.dataset.running !== String(running)) {
      miniPlay.dataset.running = String(running);
      miniPlay.setAttribute('aria-pressed', String(running));
      miniPlay.replaceChildren(icon(doc, running ? 'pause' : 'play'));
      const words = t(running ? 'timenav.pause' : 'timenav.play');
      miniPlay.setAttribute('aria-label', words); miniPlay.title = words;
    }
    // In a jaunt: the one line Read leaves, and the hour the visitor gets back.
    if (mode === 'jaunt') {
      const j = ctx.jaunt?.current?.(), list = j?.stops ?? [], here = list.findIndex((st) => st.state === 'here');
      jlineTime.replaceChildren(doc.createTextNode(clockTime.textContent), make('small', null, clockAmpm.textContent));
      jlineStop.textContent = here >= 0 ? t('timenav.stop', { n: here + 1, of: list.length }) : '';
      jline.setAttribute('aria-label', `${clockTime.textContent} ${clockAmpm.textContent}, ${jlineStop.textContent}. ${t('timenav.showClock')}`);
      const own = ctx.jaunt?.own?.();
      const words = own ? `${t('timenav.seasonOf', { season: t(`timenav.${season}`, season) })} ${t('timenav.ownBack', { time: own.time, season: t(`timenav.${own.season}`, own.season) })}` : '';
      if (ownNote.textContent !== words) ownNote.textContent = words;
      const reading = root.dataset.reading === 'yes';
      readKey.textContent = reading ? t('timenav.less') : t('timenav.read');
      readKey.setAttribute('aria-pressed', reading ? 'true' : 'false');
    }
  }

  // Where the window stands, by who holds the clock: in a jaunt, inside the jaunt's panel between
  // its story and its keys; otherwise docked on its own at the bottom right.
  let shownBy = null;   // 'visitor' (the chip, T) or 'roam' (a fire roam opened it)
  function place() {
    const into = mode === 'jaunt' ? ctx.jaunt?.host?.() : null;
    if (into?.panel) {
      if (root.parentNode !== into.panel || root.nextSibling !== into.before) into.panel.insertBefore(root, into.before ?? null);
      root.classList.add('tn-embedded'); root.classList.remove('tn-dock');
    } else {
      if (root.parentNode !== home) home.append(root);
      root.classList.remove('tn-embedded'); root.classList.add('tn-dock');
    }
    // A jaunt whose panel is not up (ended into the menu, between outings) leaves the window out of
    // sight rather than docked over whatever comes next; it shows again inside the next panel.
    root.dataset.parked = mode === 'jaunt' && !into?.panel ? 'yes' : 'no';
  }
  let lastMode = null;
  /** Called by main.js a few times a second: follows who holds the clock. */
  function sync() {
    const now = ctx.mode();
    if (now === lastMode) return;
    const was = lastMode; lastMode = now; mode = now;
    if (now === 'jaunt' || now === 'fire' || now === 'after') {
      if (root.hidden) { shownBy = 'roam'; open({ focus: false }); } else { place(); refresh(); }
    } else if (was && was !== 'town') {
      if (shownBy === 'roam') close({ focus: false }); else { place(); refresh(); }
    }
  }
  const FOLD_KEY = 'chicago4d.timenav.folded';
  function setFolded(on, { keep = true } = {}) {
    root.dataset.folded = on ? 'yes' : 'no';
    foldKey.setAttribute('aria-expanded', on ? 'false' : 'true');
    if (on) setMenu(false);
    if (keep) { try { win?.localStorage?.setItem(FOLD_KEY, on ? '1' : '0'); } catch { /* kept for this page only */ } }
    if (keep) (on ? unfold : foldKey).focus({ preventScroll: true });
    refresh();
  }
  try { root.dataset.folded = win?.localStorage?.getItem(FOLD_KEY) === '1' ? 'yes' : 'no'; } catch { root.dataset.folded = 'no'; }
  root.dataset.reading = 'yes';
  function setReading(on) {
    root.dataset.reading = on ? 'yes' : 'no';
    (on ? jline : readKey).focus({ preventScroll: true });
    refresh();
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
  function runHold(source) {
    const c = clockOf(); if (!c) return;
    if (c.rate() > 0) c.setRate(0); else c.setRate(speedWanted);
    // T-4818: record which control the page received and the resulting rate.
    ctx.onClockKey?.(source, c.rate());
  }
  function pickSpeed(r) {
    const c = clockOf(); if (!c) return;
    speedWanted = r;
    if (c.rate() > 0) c.setRate(r);
  }
  function setMinute(m) { const c = clockOf(); if (c) c.set(m); }
  function step(dir) {
    const c = clockOf(); if (!c) return;
    const m = c.minute(); if (!Number.isFinite(m)) return;
    if (mode === 'town') c.set(nudge(m, dir * STEP_MIN));
    else c.set(Math.max(ctx.seq.from, Math.min(ctx.seq.to, m + dir * (ctx.seq.step ?? STEP_MIN))));
  }

  function open({ focus = true } = {}) {
    if (!root.hidden) { if (root.dataset.folded === 'yes') setFolded(false, { keep: false }); return; }
    root.hidden = false;
    shownBy ??= 'visitor';
    lastMode = mode = ctx.mode();
    builtFor = '';
    // The teen playtest (2026-12-05): on a phone an open fire or after-fire bar covered a good
    // part of the town, so with no choice kept a roam's bar starts folded there (a chip).
    let kept = null;
    try { kept = win?.localStorage?.getItem(FOLD_KEY) ?? null; } catch { kept = null; }
    if (kept === null && (mode === 'fire' || mode === 'after') && win?.matchMedia?.('(max-width: 560px)')?.matches) setFolded(true, { keep: false });
    refresh();
    timer = win?.setInterval ? win.setInterval(refresh, REFRESH_MS) : null;
    ctx.onToggle?.(true);
    if (focus) (root.dataset.folded === 'yes' ? unfold : mode === 'jaunt' ? readKey : title).focus({ preventScroll: true });
  }
  function close({ focus = true } = {}) {
    if (root.hidden) return;
    root.hidden = true;
    shownBy = null;
    setMenu(false);
    if (root.parentNode !== home) home.append(root);
    if (timer !== null) { win.clearInterval(timer); timer = null; }
    ctx.onToggle?.(false);
    if (focus) ctx.chip?.()?.focus?.({ preventScroll: true });
  }
  /** The chip and T: free roam opens and closes the window; a fire roam folds and unfolds it; a
   *  jaunt folds and unfolds its own panel (main.js ctx.jaunt.toggle). */
  function toggle(o = {}) {
    // The teen playtest, 2026-12-05: after a jaunt the chip "did nothing". The window the jaunt
    // opened was still counted open inside its hidden panel until the next tick; catch up first.
    sync();
    const m = ctx.mode();
    if (m === 'jaunt') { ctx.jaunt?.toggle?.(); if (root.hidden) open(o); return; }
    if (m === 'fire' || m === 'after') { if (root.hidden) open(o); else setFolded(root.dataset.folded !== 'yes'); return; }
    if (root.hidden) open(o); else close(o);
  }
  return {
    root, slot, open, close, refresh, sync, toggle,
    fold: (on) => setFolded(!!on, { keep: false }),
    get folded() { return root.dataset.folded === 'yes'; },
    get isOpen() { return !root.hidden; },
    destroy() { close({ focus: false }); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('pointerdown', onDown, true); root.remove(); },
  };
}
