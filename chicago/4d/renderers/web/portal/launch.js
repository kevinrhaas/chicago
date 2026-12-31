/**
 * T-3798: the /4d/ launch page. Four parts, each optional to the others:
 *
 *   years     the page opens on Chicago 4D with no year chosen. The year tiles are the one
 *             picker (T-3849): choosing a tile sets the hero (its still, date, marker and words)
 *             and opens that year's way in on the tile itself, Play here or the cloud (Play from
 *             the cloud, or the waitlist). A second click on the tile, Play here, or Enter plays
 *             here, the same on every computer (teen playtest, 2026-12-05). The links are plain hrefs, so the page works without
 *             this script.
 *   check     the System check runs by itself on arrival: the town's own device profile
 *             (graphics, cores, memory, the short draw test), a download timing, then one
 *             verdict in plain words (launch-check.js). It never writes the town's cache.
 *   music     one looping bed from the score, off until the player turns it on; the choice
 *             is remembered, and a remembered "on" starts at the first click or key (browsers
 *             allow no sound before one).
 *   account   the same Firebase sign-in the years use, so a player signed in here is signed
 *             in there; no visit is recorded for this page. Rights by sign-in address
 *             (cloud play, admin) come from launch-access.js (T-3797).
 *
 * Settings write the keys the town already reads: the skin (skin.js), the language
 * (chicago.lang), and Scene detail and town sound inside chicago4d.settings.
 */
import { watchVisitHistory } from '../js/visit-navigation.js';
import { createGamepadBackend } from '../js/controls/gamepad.js';
import { controller } from '../js/controls/controller-profile.js';
import { mountControllerSetup } from '../js/controls/controller-ui.js';
import { verdictFor, checkRows, DETAIL_WORD } from './launch-check.js';
import { askCloud, hereNote, langHere } from './cloud-ask.js';

watchVisitHistory();

const $ = (s) => document.querySelector(s);
const placesCatalog = document.documentElement.dataset.places === 'catalog';
const $$ = (s) => [...document.querySelectorAll(s)];
const store = {
  get(k, d = null) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const MUSIC_KEY = 'chicago4d.launch.music';
export const MUSIC_VOLUME_KEY = 'chicago4d.launch.musicVolume';
export const MUSIC_ASSET = 'score-bed-1904-places';
const SETTINGS_KEY = 'chicago4d.settings';
const LANG_KEY = 'chicago.lang';

const state = { year: '', reading: null, device: null, verdict: null, failed: false, cloud: { offered: false, ready: false }, waiting: false, account: null, rights: [], preview: { waiting: false, builds: null } };

// ---- Years ---------------------------------------------------------------------------------
// The page opens on Chicago 4D itself, with no year chosen (owner, 2026-11-27: the page should
// not decide a year for the player). Calm by design (same day: "not jumpy and busy"):
//   - with nothing chosen, the backdrop drifts slowly through the years' stills;
//   - a mouse resting on a tile fades only the backdrop to that year; the words stay put;
//   - choosing a year (click, tap, or keyboard focus) crossfades the hero's words, which sit in
//     space reserved for the longest of them, so nothing below moves;
//   - a click on the chosen year, a double click, or its Play here goes there; Escape goes back
//     to none.
// T-3849 (owner, 2026-11-28: the cloud button above the years was "awkward"): each tile carries
// its own two ways in, shown on the chosen tile and to the keyboard (no longer under a resting
// mouse: teen playtest, 2026-12-05, below).
const tiles = $$('.year-tile');
const faceOf = (tile) => tile.querySelector('.tile-face');
const stills = $$('.backdrop-still');
const hero = $('.hero-words');
const home = { coord: $('#hero-coord').textContent, state: $('#hero-state').textContent, title: [...$('#hero-year').childNodes].map((n) => n.cloneNode(true)),
  name: $('#hero-name').textContent, lede: $('#hero-lede').textContent };
let chosen = '';
let backdrop = '';
function showStill(year) {
  if (!year || year === backdrop) return;
  backdrop = year;
  const [a, b] = stills;
  const on = a.classList.contains('is-on') ? a : b, off = on === a ? b : a;
  const src = `walk/portal/stills/${year}.webp`;
  off.srcset = `walk/portal/stills/${year}-800.webp 800w, ${src} 1600w`; off.sizes = '100vw'; off.src = src;
  const show = () => { if (backdrop !== year) return; off.classList.add('is-on'); on.classList.remove('is-on'); };
  if (off.complete && off.naturalWidth) show(); else off.addEventListener('load', show, { once: true });
}
function writeHero(year) {
  const tile = tiles.find((t) => t.dataset.year === year);
  const st = $('#hero-state');
  if (tile) {
    $('#hero-coord').textContent = `DESTINATION ${tile.dataset.index} · ${tile.dataset.date}`;
    st.textContent = tile.dataset.state; st.classList.toggle('nominal', tile.dataset.state === 'OPEN');
    $('#hero-year').replaceChildren(year);
    $('#hero-name').textContent = tile.querySelector('.tile-name').textContent;
    $('#hero-lede').textContent = tile.dataset.lede;
  } else {
    $('#hero-coord').textContent = home.coord;
    st.textContent = home.state; st.classList.add('nominal');
    $('#hero-year').replaceChildren(...home.title.map((n) => n.cloneNode(true)));
    $('#hero-name').textContent = home.name;
    $('#hero-lede').textContent = home.lede;
  }
  document.body.dataset.selected = tile ? year : '';
}
// The words fade out, change, and fade back in; a quick second choice just retargets.
let heroTimer = 0;
function crossfadeHero(year) {
  clearTimeout(heroTimer);
  if (reduced.matches) { writeHero(year); return; }
  hero.classList.add('is-changing');
  heroTimer = setTimeout(() => { writeHero(year); requestAnimationFrame(() => hero.classList.remove('is-changing')); }, 200);
}
function choose(year, { now = false } = {}) {
  if (year === chosen) return;
  chosen = year;
  state.year = year;
  for (const t of tiles) { const on = t.dataset.year === year; t.classList.toggle('is-selected', on); if (on) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current'); }
  if (now) { clearTimeout(heroTimer); writeHero(year); } else crossfadeHero(year);
  if (year) showStill(year);
}
// A resting mouse previews a year in the backdrop only, after a short pause so a sweep across
// the rail does not flicker; leaving the rail settles back.
let hoverTimer = 0;
const preview = (year) => { clearTimeout(hoverTimer); hoverTimer = setTimeout(() => showStill(year || chosen || backdrop), year ? 140 : 260); };
// With nothing chosen and nothing under the mouse, the backdrop drifts from year to year.
let hovering = false;
let drift = 0;
if (tiles.length && !reduced.matches) {
  setInterval(() => {
    if (chosen || hovering || document.hidden) return;
    drift = (drift + 1) % tiles.length;
    showStill(tiles[drift].dataset.year);
  }, 9000);
}
// The page opens on 1835's still (index.html), which is no longer the first tile now the years
// run in order: read the year off the still itself, or hovering that year would not show it.
backdrop = document.querySelector('.backdrop-still.is-on')?.getAttribute('src')?.match(/(\d{4})\.webp$/)?.[1] || tiles[0]?.dataset.year || '';
drift = Math.max(0, tiles.findIndex((t) => t.dataset.year === backdrop));
// T-3889 (owner, 2026-11-29: "some nice animation tile swirl spin"): the chosen tile spins away
// and the time portal opens from where it was (walk/css/time-portal.css), the page behind it falls
// back, and the year opens on the same portal, so the trip reads as one shot. The transfer stamp is
// the one the Observatory's jump leaves (js/skin.js): the year knows it was arrived at, and may let
// its sound start without another tap.
const DEPART_MS = 820;
function openPortal(tile) {
  const veil = $('#launching');
  const r = tile?.getBoundingClientRect?.();
  if (r) { veil.style.setProperty('--tp-x', `${Math.round(r.left + r.width / 2)}px`); veil.style.setProperty('--tp-y', `${Math.round(r.top + r.height / 2)}px`); }
  veil.classList.remove('is-closing');
  veil.hidden = false;
  if (!reduced.matches) { veil.classList.remove('is-opening'); void veil.offsetWidth; veil.classList.add('is-opening'); }
}
function closePortal() {
  const veil = $('#launching');
  if (veil.hidden) return;
  if (reduced.matches) { veil.hidden = true; return; }
  veil.classList.add('is-closing');
  setTimeout(() => { veil.hidden = true; veil.classList.remove('is-closing', 'is-opening'); }, 450);
}
function launch(href, year) {
  const veil = $('#launching');
  if (!veil.hidden) return;
  const tile = tiles.find((t) => t.dataset.year === year);
  $('#launching-year').textContent = year;
  try { sessionStorage.setItem('chicago4d.transfer', String(Date.now())); } catch { /* private mode */ }
  if (!reduced.matches && tile) { tile.classList.add('is-departing'); document.body.classList.add('is-departing'); }
  // The tile is half-way round before the portal opens out of it.
  setTimeout(() => openPortal(tile), reduced.matches ? 0 : 260);
  musicFade(0, DEPART_MS);
  setTimeout(() => location.assign(href), reduced.matches ? 0 : DEPART_MS + 180);
}
// A tap focuses the tile too, so a focus only chooses when it came from the keyboard
// (:focus-visible), or the first tap would launch.
// Teen playtest, 2026-12-05: on one computer the first click launched, on another it only chose
// the year. Two things made a first click land on a chosen tile: a focus some browsers count as
// :focus-visible choosing the year between the press and the click, and a resting mouse raising
// Play here under the pointer (.is-peek). Now one rule holds everywhere: a press on a tile that
// was not already chosen when the press BEGAN only chooses it; Play here, a second click, a
// double click or Enter plays. A resting mouse fades the backdrop only.
const plain = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.button);
for (const tile of tiles) {
  const face = faceOf(tile), year = tile.dataset.year;
  let chosenAtPress = null;
  face.addEventListener('pointerdown', () => { chosenAtPress = chosen; });
  face.addEventListener('click', (e) => {
    if (!plain(e)) return;
    e.preventDefault();
    // A click with no press before it (detail 0: Enter, or a script) reads the year as it is now.
    const was = e.detail === 0 || chosenAtPress === null ? chosen : chosenAtPress;
    chosenAtPress = null;
    if (year === was) launch(face.getAttribute('href'), year);
    else choose(year);
  });
  face.addEventListener('dblclick', (e) => { e.preventDefault(); launch(face.getAttribute('href'), year); });
  face.addEventListener('focus', () => { if (face.matches(':focus-visible')) choose(year); });
  const here = tile.querySelector('.depart-here');
  here.addEventListener('click', (e) => { if (!plain(e)) return; e.preventDefault(); if (year !== chosen) choose(year); launch(here.getAttribute('href'), year); });
  tile.querySelector('.depart-cloud')?.addEventListener('click', () => { if (year !== chosen) choose(year); void cloudClick(tile); });
  tile.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hovering = true; preview(year); } });
}
// T-3934: the public site's "Request teacher access" comes here as /4d/#teach: once the page knows
// who is signed in, the Account sheet opens (on sign-in if needed) and stays open on Ask to teach.
let teachAsked = false;
// T-3912 (owner, 2026-11-30: "everyone should go through the launcher"): the public site's year
// links come here as /4d/#1904 instead of into the year. That year arrives already chosen, its
// ways in open on its tile, nothing launched: the visitor picked it on the site, so the page
// still never picks a year by itself. The hash leaves the address at once, so a reload or a
// later visit opens on no year, as before.
{
  const asked = decodeURIComponent(location.hash.slice(1));
  if (tiles.some((t) => t.dataset.year === asked)) {
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* sandboxed */ }
    choose(asked, { now: true });
  } else if (asked === 'teach') {
    // T-3934: "Request teacher access" on the public site. The Account sheet, after first paint.
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* sandboxed */ }
    teachAsked = true;
  }
}
for (const link of $$('[data-place-entry]')) {
  const query = new URLSearchParams(location.search);
  const href = new URL(link.href);
  for (const key of ['skin', 'signin', 'utm_source', 'utm_medium', 'utm_campaign']) {
    if (query.has(key)) href.searchParams.set(key, query.get(key));
  }
  link.href = href.href;
}
$('#year-rail').addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { hovering = false; preview(''); } });
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !chosen || document.querySelector('dialog[open]') || !$('#launching').hidden) return;
  document.activeElement?.blur?.();
  choose('');
});
// Back from a year with the browser's Back button: the page comes from the cache, veiled.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  const veil = $('#launching'); veil.hidden = true; veil.classList.remove('is-opening', 'is-closing');
  document.body.classList.remove('is-departing'); for (const t of tiles) t.classList.remove('is-departing');
});

// ---- Music ---------------------------------------------------------------------------------
let audio = null, audioSrc = null;
const musicOn = () => store.get(MUSIC_KEY) === 'on';
const musicVolume = () => { const v = Number(store.get(MUSIC_VOLUME_KEY, '0.6')); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.6; };
async function musicURL() {
  if (audioSrc) return audioSrc;
  const base = new URL('walk/audio/', document.baseURI);
  const catalog = await fetch(new URL('catalog.json', base)).then((r) => r.json());
  const asset = (catalog.assets || []).find((a) => a.id === MUSIC_ASSET);
  if (!asset) throw new Error('no launch music in the catalogue');
  const opus = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"');
  audioSrc = new URL(opus && asset.opus ? asset.opus : asset.aac, base).href;
  return audioSrc;
}
let fadeTimer = 0;
function musicFade(to, ms = 900) {
  if (!audio) return;
  clearInterval(fadeTimer);
  const from = audio.volume, t0 = performance.now();
  fadeTimer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    audio.volume = from + (to - from) * k;
    if (k >= 1) { clearInterval(fadeTimer); if (to === 0) audio.pause(); }
  }, 40);
}
let musicMaking = null; // one element only, however many taps arrive while its address is fetched
async function musicStart() {
  try {
    if (!audio) {
      musicMaking ??= musicURL().then((src) => { const a = new Audio(); a.loop = true; a.preload = 'auto'; a.volume = 0; a.src = src; musicHooks(a); audio = a; return a; }).finally(() => { musicMaking = null; });
      await musicMaking;
    }
    await audio.play();
    musicFade(musicVolume());
    return true;
  } catch (err) { console.warn('[launch] music', err); return false; }
}
function paintMusic() {
  const on = musicOn();
  $('#music-toggle').setAttribute('aria-pressed', String(on));
  $('#music-state').textContent = on ? 'On' : 'Off';
  $('#set-music').checked = on;
}
async function setMusic(on) {
  store.set(MUSIC_KEY, on ? 'on' : 'off');
  paintMusic();
  if (on) await musicStart(); else musicFade(0, 400);
}
$('#music-toggle').addEventListener('click', () => void setMusic(!musicOn()));
paintMusic();
// Kevin 2026-12-01: on a phone the music stopped now and then and stayed stopped. A phone pauses
// a page's audio by itself (a notification, the lock screen, another app's sound, a stream that
// stalls) and nothing here ever asked it back. Now the music is "wanted" whenever it is on, the
// page is in view and no year is being entered (the veil is down); while it is wanted, a pause
// the page did not make is answered at once, a stall is nudged, and any later tap or key brings
// it back. iPhones count touchend and click as a tap for sound, not pointerdown.
const musicWanted = () => musicOn() && !document.hidden && $('#launching').hidden;
function musicResume() {
  if (!musicWanted()) return;
  if (!audio) { void musicStart(); return; }
  if (!audio.paused) return;
  audio.play().then(() => { if (musicWanted()) musicFade(musicVolume()); }).catch(() => { /* the next tap brings it back */ });
}
for (const type of ['touchend', 'click', 'keydown']) addEventListener(type, () => { if (musicWanted() && (!audio || audio.paused)) void musicStart(); }, true);
if (musicOn()) void musicStart(); // a remembered "on": some browsers allow it after an earlier visit
let musicLast = -1, musicStuck = 0;
function musicWatch() {
  if (!audio || !musicWanted()) { musicStuck = 0; return; }
  if (audio.paused || audio.ended) { musicResume(); return; }
  // Playing but not moving (a stalled stream on a phone): jump in place to restart the fetch.
  musicStuck = audio.currentTime === musicLast ? musicStuck + 1 : 0;
  musicLast = audio.currentTime;
  if (musicStuck >= 2) { musicStuck = 0; try { audio.currentTime = audio.currentTime; } catch { /* not seekable yet */ } }
}
setInterval(musicWatch, 2000);
function musicHooks(a) {
  a.addEventListener('pause', () => setTimeout(musicResume, 250));
  a.addEventListener('ended', () => { if (musicWanted()) { a.currentTime = 0; musicResume(); } });
}
document.addEventListener('visibilitychange', () => { if (!audio || !musicOn()) return; if (document.hidden) audio.pause(); else musicResume(); });
addEventListener('pageshow', () => musicResume());

// ---- Settings ------------------------------------------------------------------------------
const settingsDialog = $('#settings');
const readTown = () => { try { return JSON.parse(store.get(SETTINGS_KEY, '{}')) || {}; } catch { return {}; } };
const writeTown = (patch) => store.set(SETTINGS_KEY, JSON.stringify({ ...readTown(), ...patch }));
function paintSettings() {
  const town = readTown();
  $('#set-music-volume').value = String(Math.round(musicVolume() * 100));
  $('#set-town-sound').checked = town.soundChosen === true && Number(town.soundMaster) > 0;
  $('#set-detail').value = DETAIL_WORD[town.detail] ? town.detail : '';
  $('#set-lang').value = store.get(LANG_KEY) === 'es' ? 'es' : 'en';
  paintMusic();
}
// T-4540. The wardrobe picker never changes the destination on the launch page.
const character = $('#set-character');
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const dev = (local || location.hostname === 'dev.chicago.polecat.live') && /^\/4d\/dev\/(?:index\.html)?$/.test(location.pathname);
if (!placesCatalog && tiles.length && dev) {
  const year = $('#character-year'), edit = $('#character-edit'), note = $('#character-note');
  const intro = note.textContent;
  for (const tile of tiles) year.add(new Option(tile.dataset.year, tile.dataset.year));
  character.hidden = false;
  let revision = 0;
  const reset = () => {
    revision++;
    edit.disabled = year.disabled = false;
    note.textContent = intro;
  };
  $('#settings-open').addEventListener('click', () => { year.value = chosen || '1835'; reset(); });
  settingsDialog.addEventListener('close', reset);
  year.addEventListener('change', reset);
  edit.addEventListener('click', async () => {
    const request = ++revision;
    edit.disabled = year.disabled = true;
    note.textContent = 'Loading your character…';
    try {
      const [{ editCharacter }] = await Promise.all([import('./launch-person.js'), restoreSession()]);
      const account = state.account;
      const current = () => settingsDialog.open && revision === request && state.account === account;
      if (!current()) return;
      const tier = readTown().detail || state.verdict?.detail || 'balanced';
      const result = await editCharacter({ year: year.value, account, settings: settingsDialog, current, tier });
      if (revision === request) note.textContent = result || intro;
    } catch (error) {
      if (revision === request) note.textContent = 'Could not open the editor. Try again or edit your character in town.';
      console.warn('[launch] character setup', error);
    } finally {
      if (revision === request) { edit.disabled = year.disabled = false; edit.focus(); }
    }
  });
}
$('#settings-open').addEventListener('click', () => { paintSettings(); settingsDialog.showModal(); });
$('#set-music').addEventListener('change', (e) => void setMusic(e.target.checked));
$('#set-music-volume').addEventListener('input', (e) => { const v = Number(e.target.value) / 100; store.set(MUSIC_VOLUME_KEY, String(v)); if (audio && !audio.paused) { clearInterval(fadeTimer); audio.volume = v; } });
$('#set-town-sound').addEventListener('change', (e) => writeTown(e.target.checked ? { soundMaster: 0.8, soundChosen: true } : { soundMaster: 0, soundChosen: true }));
$('#set-detail').addEventListener('change', (e) => { const v = e.target.value; const town = readTown(); if (v) town.detail = v; else delete town.detail; store.set(SETTINGS_KEY, JSON.stringify(town)); paintVerdict(); });
$('#set-lang').addEventListener('change', (e) => { store.set(LANG_KEY, e.target.value); paintHere(); });
for (const d of $$('dialog')) {
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  for (const c of d.querySelectorAll('[data-close]')) c.addEventListener('click', () => d.close());
}

// ---- System check --------------------------------------------------------------------------
const check = $('#check');
const row = (name, words, warn = false) => { const li = check.querySelector(`[data-row="${name}"]`); if (!li) return; li.querySelector('b').textContent = words; li.classList.add('is-read'); li.classList.toggle('warn', warn); };
const segs = [...check.querySelectorAll('.check-meter i')];
function paintMeter(score, grade) {
  const lit = Math.max(1, Math.min(segs.length, Math.round(score / (100 / segs.length))));
  segs.forEach((s, i) => s.classList.toggle('on', i < lit));
  const m = $('#check-meter');
  m.dataset.grade = grade; m.setAttribute('aria-valuenow', String(score)); m.setAttribute('aria-valuetext', `${score} of 100, ${grade}`);
}
async function measureDownload() {
  const c = navigator.connection;
  // Chrome and Edge report a downlink estimate; elsewhere a ~350 KB file is timed.
  if (c && Number.isFinite(c.downlink) && c.downlink > 0) return c.downlink;
  try {
    const t0 = performance.now();
    const r = await fetch(new URL(`walk/audio/wind.mp3?check=${Date.now()}`, document.baseURI), { cache: 'no-store' });
    const bytes = (await r.arrayBuffer()).byteLength;
    const s = (performance.now() - t0) / 1000;
    return bytes > 50000 && s > 0 ? (bytes * 8) / s / 1e6 : NaN;
  } catch { return NaN; }
}
// T-3884: the check's result is also the note under every Play here, and cloud play's sheet
// waits on it; `settled` resolves when a run ends either way.
let settle = () => {};
let settled = Promise.resolve();
function paintHere() {
  const words = hereNote(state.verdict, state.reading || {}, langHere(), { failed: state.failed });
  for (const small of $$('.depart-here small')) small.textContent = words;
}
async function runCheck() {
  settled = new Promise((r) => { settle = r; });
  state.reading = null; state.verdict = null; state.device = null; state.failed = false;
  paintHere();
  check.dataset.state = 'running';
  $('#check-phase').textContent = 'SCANNING';
  $('#verdict-title').textContent = 'Checking this computer…';
  $('#verdict-advice').textContent = 'This takes a few seconds and changes nothing.';
  for (const li of check.querySelectorAll('.check-log li')) { li.classList.remove('is-read', 'warn'); li.querySelector('b').textContent = 'reading…'; }
  segs.forEach((s) => s.classList.remove('on'));
  const dp = await import('../js/device-profile.js');
  const touch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && innerWidth < 900);
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 250)));
  row('draw', 'running…');
  const [profile, mbps] = await Promise.all([
    dp.profileDevice({ touch, storage: null, search: location.search, verifyDrawing: true }),
    measureDownload(),
  ]);
  const { score, grade } = dp.scoreProfile(profile);
  const shared = !touch && dp.sharesSystemMemory(profile.signals?.renderer);
  const rows = checkRows(profile, { mbps, shared });
  const pace = reduced.matches ? 0 : 260;
  const precision = profile.signals?.precision;
  const draw = precision === false ? 'unavailable' : `${score} / 100 · ${grade.label}`;
  const steps = [['gpu', rows.gpu, shared || precision === false], ['cpu', rows.cpu], ['memory', rows.memory], ['draw', draw, precision === false || score < 40], ['network', rows.network, Number.isFinite(mbps) && mbps < 5]];
  for (const [name, words, warn] of steps) { row(name, words, !!warn); await new Promise((r) => setTimeout(r, pace)); }
  $('#check-meter').hidden = precision === false;
  if (precision !== false) paintMeter(score, grade.id);
  state.reading = { precision, score, grade: grade.id, detail: profile.choice?.detail || 'full', webgl2: !!profile.signals?.webgl2, software: /software rasteriser/.test(profile.why || ''), touch, mbps };
  state.device = { score, grade: grade.label, gpu: rows.gpu };
  check.dataset.state = 'done';
  $('#check-phase').textContent = 'COMPLETE';
  paintVerdict();
  settle();
}
function paintVerdict() {
  if (!state.reading) return;
  const chosen = DETAIL_WORD[readTown().detail] ? readTown().detail : '';
  const v = verdictFor(state.reading, state.cloud, chosen, { places: placesCatalog });
  $('#verdict-title').textContent = v.title;
  $('#verdict-advice').textContent = v.advice;
  check.dataset.verdict = v.kind;
  state.verdict = v;
  paintHere();
  const chip = $('#hero-verdict'); chip.dataset.state = v.kind; $('#hero-verdict-text').textContent = v.title;
  cloudRecommended = !!(v.cloud || (!state.cloud.offered && (v.kind === 'lower' || v.kind === 'blocked')));
  paintCloud();
  // When the check lands on a lower level than the town would pick by itself, it says so;
  // the town already boots at the profile's level, so no setting needs to be written.
  $('#check-apply').hidden = true;
}
$('#check-again').addEventListener('click', () => void runCheck().catch(failCheck));
function failCheck(err) {
  console.warn('[launch] system check', err);
  check.dataset.state = 'done';
  $('#check-phase').textContent = 'NO READING';
  $('#verdict-title').textContent = 'This computer could not be read';
  $('#verdict-advice').textContent = placesCatalog ? 'You can still explore Places and change texture detail in Settings.'
    : 'You can still play. The town picks its own detail level when it opens.';
  state.failed = true;
  paintHere();
  settle();
}
void runCheck().catch(failCheck);

// ---- Cloud play ----------------------------------------------------------------------------
// The cloud buttons start a machine at their year for players with access;
// without it, it puts the player on the waitlist (owner, 2026-11-27), signing them in first if
// they are not. What it has to say is said on the tile, under its words (T-3849).
const CLOUD_WORDS = {
  play: ['Play from the cloud', 'Smooth on any computer'],
  join: ['Join the cloud waitlist', 'Smooth on any computer'],
  waiting: ['On the cloud waitlist', 'Play here until you are let in'],
};
let cloudRecommended = false;
function paintCloud() {
  const mode = state.cloud.offered ? 'play' : state.waiting ? 'waiting' : 'join';
  const [title, note] = CLOUD_WORDS[mode];
  for (const btn of $$('.depart-cloud')) {
    btn.dataset.mode = mode;
    btn.querySelector('b').textContent = title;
    btn.querySelector('small').textContent = note;
    btn.classList.toggle('is-recommended', cloudRecommended);
    delete btn.dataset.said;
  }
}
// One line on the tile's cloud row, until the next paint.
// (Waitlist rows show their second line only while it says something: the owner, 2026-12-03.)
const tileSay = (tile, words) => { const btn = tile.querySelector('.depart-cloud'); btn.querySelector('small').textContent = words; btn.dataset.said = ''; };
let joinAfterSignIn = null;
async function joinWaitlist(tile) {
  const access = await loadAccess();
  const r = access?.joinWaitlist ? await access.joinWaitlist({ account: state.account, config, year: tile?.dataset.year || state.year, check: $('#hero-verdict-text').textContent }).catch(() => null) : null;
  if (r?.ok) { state.waiting = true; paintCloud(); }
  else if (tile) tileSay(tile, r?.why === 'sign in' ? 'Sign in first, then try again' : 'Could not join · try again');
}
async function cloudClick(tile) {
  const btn = tile.querySelector('.depart-cloud'), year = tile.dataset.year;
  const mode = btn.dataset.mode;
  if (mode === 'waiting') return;
  if (mode === 'join') {
    if (!state.account) { joinAfterSignIn = tile; $('#account-note').textContent = 'Sign in to join the cloud play waitlist.'; $('#account-open').click(); return; }
    await joinWaitlist(tile); return;
  }
  // T-3884 (the owner, 2026-11-29): a cloud machine costs the Polecat team money, so the player
  // is asked first, shown this computer's reading, and asked once more when it plays well here.
  if (config?.streamStarter) {
    const answer = await askCloud({ dialog: $('#cloud-ask'), year, settled,
      device: () => (state.device && state.verdict ? { ...state.device, verdict: state.verdict, reading: state.reading } : state.failed ? { failed: true } : null) });
    if (answer === 'here') { const here = tile.querySelector('.depart-here'); launch(here.getAttribute('href'), year); return; }
    if (answer !== 'cloud') return;
  }
  const access = await loadAccess();
  const veil = $('#launching'), line = $('#launching-line');
  $('#launching-year').textContent = year;
  // The veil only when there is a starter to wait on; otherwise the tile's line says why not.
  const live = !!config?.streamStarter;
  line.textContent = 'REQUESTING A CLOUD MACHINE';
  // The portal opens out of the tile first; the cloud machine's own start-up fades in over it
  // (cloud-boot.js), and fades back into it when the stream is ready, so nothing cuts.
  if (live) { openPortal(tile); musicFade(0, 500); }
  const r = access?.startCloud ? await access.startCloud({ year, account: state.account, config,
    progress: (s) => { line.textContent = `STARTING A CLOUD MACHINE · ${s} S · USUALLY ABOUT A MINUTE`; } }).catch(() => null) : null;
  if (r?.ok) {
    // Long enough to read what they were given before the stream takes the page.
    line.textContent = `CLOUD MACHINE READY · ${r.machine || 'CONNECTING'}`;
    try { sessionStorage.setItem('chicago4d.transfer', String(Date.now())); } catch { /* private mode */ }
    if (veil.hidden) openPortal(tile);
    setTimeout(() => document.querySelector('.cboot')?.classList.add('is-leaving'), 1500);
    setTimeout(() => location.assign(r.link), 2200);
    return;
  }
  closePortal();
  line.textContent = 'ON OUR WAY · LOADING THE TOWN';
  tileSay(tile, r?.title || 'Cloud play did not start · try again');
}
paintCloud();

// ---- T-3956: the Mac and PC preview --------------------------------------------------------
// Without the preview right: one Ask button (signing in first), then "asked". With it (or as an
// admin): a Download button for each year published for a platform, or one that says there is none. A download is an
// hour-long link from the download function; the page never has a file's address.
const PREVIEW_PLATFORMS = { mac: 'Mac', pc: 'PC' };
const previewWords = (b) => (b ? [b.version && `Version ${b.version}`, b.bytes ? `${b.bytes >= 1024 ** 3 ? (b.bytes / 1024 ** 3).toFixed(1) + ' GB' : Math.round(b.bytes / 1024 ** 2) + ' MB'}` : '', b.signed ? '' : 'early test build'].filter(Boolean).join(' · ') : 'Not published yet');
let askAfterSignIn = false;
function paintPreview() {
  const has = state.rights.includes('preview') || state.rights.includes('admin');
  const mode = has ? 'download' : state.preview.waiting ? 'waiting' : 'ask';
  const strip = $('#preview');
  if (!strip) return;
  strip.dataset.mode = mode;
  const askBtn = $('#preview-ask');
  askBtn.hidden = has;
  // The same words as the cloud waitlist's (CLOUD_WORDS): join, then on the waitlist.
  askBtn.querySelector('b').textContent = mode === 'waiting' ? 'On the preview waitlist' : 'Join the preview waitlist';
  askBtn.querySelector('small').textContent = mode === 'waiting' ? 'You get an email when you are let in' : 'The town as an app for Mac and PC';
  for (const [p, word] of Object.entries(PREVIEW_PLATFORMS)) {
    const first = $(`#preview-${p}`);
    for (const more of document.querySelectorAll(`.preview-btn[data-more="${p}"]`)) more.remove();
    let after = first;
    for (const [i, build] of (state.preview.builds?.[p]?.length ? state.preview.builds[p] : [null]).entries()) {
      const b = i ? first.cloneNode(true) : first;
      if (i) { b.id = `preview-${p}-${build.year}`; b.dataset.more = p; after.after(b); after = b; }
      b.hidden = !has;
      b.disabled = has && !build;
      b.dataset.build = build?.id || '';
      b.querySelector('b').textContent = build ? `Download ${build.year} for ${word}` : `Download for ${word}`;
      b.querySelector('small').textContent = state.preview.builds ? previewWords(build) : 'Reading…';
    }
  }
}
async function loadPreviewBuilds() {
  if (!$('#preview') || !(state.rights.includes('preview') || state.rights.includes('admin'))) return;
  const access = await loadAccess();
  const r = access?.previewBuilds ? await access.previewBuilds({ account: state.account, config }).catch(() => null) : null;
  state.preview.builds = r?.ok ? r.builds : { mac: [], pc: [] };
  paintPreview();
}
async function askForPreview() {
  const note = $('#preview-note');
  if (!state.account) { askAfterSignIn = true; $('#account-note').textContent = 'Sign in to join the preview waitlist.'; $('#account-open').click(); return; }
  const access = await loadAccess();
  const r = access?.askPreview ? await access.askPreview({ account: state.account, config }).catch(() => null) : null;
  if (r?.ok) { state.preview.waiting = true; note.textContent = 'You are on the preview waitlist. You get an email when an admin lets you in.'; paintPreview(); }
  else note.textContent = r?.why === 'sign in' ? 'Sign in with Google or Microsoft first, then try again.' : 'Could not join · try again';
}
const PREVIEW_WHY = {
  'sign in': 'Sign in again, then press Download.', blocked: 'This account cannot download the preview.',
  'no preview': 'Your account does not have the preview yet. Join the preview waitlist.', 'no build': 'There is no build for this computer yet.',
  'too many': 'Ten downloads today is the most. Try again tomorrow.', offline: 'Could not reach the download service. Try again.',
  'not set': 'Downloads are not switched on on this copy of the site.',
};
async function downloadPreview(build) {
  const note = $('#preview-note');
  note.textContent = 'Getting your download link…';
  const access = await loadAccess();
  const r = access?.previewLink ? await access.previewLink({ account: state.account, config, build }).catch(() => null) : null;
  if (!r?.ok) { note.textContent = PREVIEW_WHY[r?.why] || 'The download did not start. Try again.'; return; }
  note.textContent = `Downloading ${r.name || 'the preview'}. The link works for one hour.${r.sha256 ? ` SHA-256 ${r.sha256.slice(0, 16)}…` : ''}`;
  location.assign(r.url);
}
$('#preview-ask')?.addEventListener('click', () => { if ($('#preview').dataset.mode === 'ask') void askForPreview(); });
// Early access's cloud button is the tiles' cloud button without a year: it joins the same
// waitlist (painted by paintCloud with the tiles'), and with cloud play it points at the years.
$('#early-cloud')?.addEventListener('click', () => {
  const holder = $('.early-cloud');
  if ($('#early-cloud').dataset.mode === 'play') { $('#years').scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth' }); tileSay(holder, 'Choose a year above, then Play from the cloud'); return; }
  void cloudClick(holder);
});
// The public site's home page links here as /4d/#early-access (or #preview, #cloud).
if (['#early-access', '#preview', '#cloud'].includes(location.hash)) {
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* sandboxed */ }
  requestAnimationFrame(() => $('#preview')?.scrollIntoView({ block: 'center' }));
}
$('#preview')?.addEventListener('click', (e) => { const id = e.target.closest?.('.preview-btn')?.dataset.build; if (id) void downloadPreview(id); });
paintPreview();

// ---- Account -------------------------------------------------------------------------------
const accountDialog = $('#account');
let signIn = null, config = null, accessMod = null;
async function loadSignIn() {
  if (!signIn) [signIn, { SIGN_IN: config }] = await Promise.all([import('../js/sign-in.js'), import('../js/sign-in-config.js')]);
  return signIn;
}
async function loadAccess() {
  if (accessMod !== null) return accessMod;
  try { accessMod = await import('./launch-access.js'); } catch { accessMod = false; }
  return accessMod;
}
const gateModeHere = () => signIn.gateMode({ config, hostname: location.hostname, search: location.search, webdriver: !!navigator.webdriver });
let sessionVersion = 0;
let importPanel, invitationState = 'join', invitationVersion = 0, joinImportAfterSignIn = false;
const importContext = () => ({ account: state.account, projectId: config?.firebase?.projectId, endpoint: config?.streamStarter });
async function refreshInvitation(join = false) {
  if (!placesCatalog) return;
  const version = ++invitationVersion, context = importContext(), button = $('#import-open');
  invitationState = 'loading'; button.disabled = true;
  let result;
  try {
    const { invitation } = await import('./places-invitations.js');
    result = await invitation(context, join);
  } catch { result = 'error'; }
  if (version !== invitationVersion || context.account !== state.account) return;
  invitationState = result;
  button.textContent = ({ ready: 'Import Model', pending: 'Import request pending', offline: 'Check importer availability',
    setup: 'Join the import waitlist', error: 'Retry import access check', verify: 'Verified sign-in required' })[result] || 'Join the import waitlist';
  button.disabled = ['setup', 'pending', 'verify'].includes(result);
  $('#import-invitation').textContent = ({ offline: 'Approved. The private importer is currently unavailable.',
    setup: 'The import waitlist is not open on this site yet.', pending: 'Your request is waiting for admin approval.', error: 'Could not confirm your import access.',
    verify: 'Use a verified account to request import access.' })[result] || '';
}
if (placesCatalog) {
  $('#import-open').addEventListener('click', async () => {
    if (!state.account) { joinImportAfterSignIn = true; $('#account-open').click(); return; }
    if (invitationState !== 'ready') { await refreshInvitation(invitationState === 'join'); return; }
    const { mountImport } = await import('./places-import.js');
    if (invitationState !== 'ready') return;
    importPanel ??= mountImport(importContext);
    importPanel.open();
  });
}
function paintAccount() {
  const a = state.account;
  const label = $('#account-label');
  $('#account-open').classList.toggle('is-in', !!a);
  label.textContent = a ? (a.name || a.email || 'Signed in') : 'Sign in';
  $('#account-who').hidden = !a;
  if (a) $('#account-email').textContent = a.email || 'this device';
  $('#account-rights').textContent = state.rights.length ? `Rights: ${state.rights.map((r) => ({ cloud: 'cloud play', admin: 'admin', preview: 'Mac and PC preview', teacher: 'teacher' }[r] || r)).join(' · ')}` : '';
  $('#admin-open').hidden = !state.rights.includes('admin');
  $('#account-note').hidden = !!a;
}
async function afterSignIn(account) {
  // The launcher's idle session restore can finish while the account sheet signs in.
  if (placesCatalog && account?.uid && account.uid === state.account?.uid && !joinImportAfterSignIn) return;
  sessionVersion++;
  const arrived = account?.uid && state.account?.uid !== account.uid;
  if (state.account && account?.uid !== state.account.uid) {
    importPanel?.dispose(); importPanel = null;
    $('#admin-body').replaceChildren();
    if ($('#admin').open) $('#admin').close();
  }
  state.account = account || null;
  const joinImport = joinImportAfterSignIn && !!account;
  joinImportAfterSignIn = false;
  void refreshInvitation(joinImport);
  importPanel?.refresh();
  if (arrived && gateModeHere() === 'on') {
    void signIn.recordSignedInVisitor(account, { projectId: config.firebase.projectId });
  }
  const access = account ? await loadAccess() : null;
  const r = access?.myRights ? await access.myRights({ account, config }).catch(() => null) : null;
  if (state.account !== (account || null)) return;
  state.rights = r?.rights ?? [];
  state.cloud = { offered: state.rights.includes('cloud'), ready: !!r?.cloudReady };
  state.waiting = !!r?.waiting;
  state.preview = { waiting: !!r?.previewWaiting, latest: null };
  paintAccount();
  paintCloud();
  paintPreview();
  void loadPreviewBuilds();
  if (askAfterSignIn && account && !state.preview.waiting && !state.rights.includes('preview')) { askAfterSignIn = false; await askForPreview(); }
  paintVerdict();
  if (joinAfterSignIn && account && !state.cloud.offered && !state.waiting) { const tile = joinAfterSignIn; joinAfterSignIn = null; await joinWaitlist(tile); }
  if (state.rights.includes('admin')) access?.mountAdmin?.({ account, config, body: $('#admin-body') });
  // T-3934: Ask to teach (or "you can make classes") in the Account sheet.
  await access?.mountTeach?.({ account, config, host: $('#account-teach'), focus: teachAsked && !!account });
  if (!account) $('#account-teach').hidden = true;
}
$('#admin-open').addEventListener('click', () => { $('#admin').showModal(); void accessMod?.refreshAdmin?.(); });
// Closing the sheet without signing in drops a waitlist join that was waiting on the sign-in.
accountDialog.addEventListener('close', () => { joinImportAfterSignIn = false; joinAfterSignIn = null; askAfterSignIn = false; teachAsked = false; });
$('#account-open').addEventListener('click', async () => {
  if (!joinAfterSignIn) $('#account-note').textContent = teachAsked ? 'Sign in with your school Google or Microsoft account to ask for teacher access.' : 'One sign-in opens every year.';
  if (!accountDialog.open) accountDialog.showModal();
  await loadSignIn();
  const mode = gateModeHere();
  const gateEl = $('#gate');
  if (state.account) { gateEl.replaceChildren(); paintAccount(); if (teachAsked) $('#account-teach-school, #account-teach-withdraw')?.focus(); return; }
  if (mode === 'off' || mode === 'robot') {
    gateEl.replaceChildren();
    $('#account-note').textContent = 'Sign-in is off on this copy of the site. On chicago.polecat.live it opens every year.';
    return;
  }
  if (gateEl.dataset.signin === 'open') return;
  const r = await signIn.signInGate({ year: '', gate: gateEl, config, record: false });
  gateEl.replaceChildren(); delete gateEl.dataset.signin;
  if (r.account) { await afterSignIn(r.account); if (!teachAsked) accountDialog.close(); }
});
$('#account-sign-out').addEventListener('click', async () => {
  try { await state.account?.signOut?.(); }
  catch {
    const note = $('#account-note');
    note.textContent = 'Could not sign out. Try again.';
    note.hidden = false;
    return;
  }
  sessionVersion++;
  importPanel?.dispose(); importPanel = null;
  $('#admin-body').replaceChildren();
  state.account = null; state.rights = []; state.cloud = { offered: false, ready: false }; state.waiting = false; state.preview = { waiting: false, latest: null }; paintCloud(); paintPreview();
  void refreshInvitation();
  paintAccount(); paintVerdict();
  accountDialog.close();
});
// The editor may open before idle. Both paths await the same account restore.
let restoreTask;
function restoreSession() { return restoreTask ??= restoreAccount(); }
async function restoreAccount() {
  try {
    await loadSignIn();
    if (gateModeHere() !== 'on') return;
    const restoreVersion = sessionVersion;
    const r = await signIn.signedInUser(config);
    if (r?.account && !state.account && sessionVersion === restoreVersion) await afterSignIn(r.account);
    if (placesCatalog && r?.authMod?.onAuthStateChanged) {
      r.authMod.onAuthStateChanged(r.auth, user => {
        if (state.account && state.account.uid !== user?.uid) void afterSignIn(null);
      });
    }
  } catch (err) { console.warn('[launch] account', err); }
  // T-3934: /4d/#teach, once the page knows who is signed in.
  if (teachAsked) $('#account-open').click();
}
(window.requestIdleCallback || ((f) => setTimeout(f, 1200)))(restoreSession);
paintAccount();

// The launch page uses the same focus, Back and assignment handling as a year.
mountControllerSetup($('[data-controller-setup]'));
const launchPad = createGamepadBackend({ gateOpen: () => true });
let padFrame = 0, lastPadTime = 0;
function pollLaunchPad(time) {
  padFrame = 0;
  if (!launchPad.connected || document.hidden) return;
  launchPad.poll(Math.min(0.1, (time - lastPadTime) / 1000));
  lastPadTime = time; padFrame = requestAnimationFrame(pollLaunchPad);
}
function wakePad() {
  if (!padFrame && launchPad.connected && !document.hidden) padFrame = requestAnimationFrame(pollLaunchPad);
}
addEventListener('gamepadconnected', wakePad);
document.addEventListener('visibilitychange', wakePad);
$('#settings').addEventListener('close', () => controller.cancel());
wakePad();
