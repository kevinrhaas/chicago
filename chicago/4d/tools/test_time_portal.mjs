#!/usr/bin/env node
/**
 * T-3889 — the arrival as a time portal: js/time-portal.js (era bands off the ticker, the NOW row,
 * the caption swell, landing), js/transit-music.js (the era themes from the score, opt-in, held
 * against a fast trip's stutter, let go on landing), time-stream.js's tape (one stream), and the
 * pages that carry them (the arrival's portal and stream, the launch page's departure veil).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '../renderers/web');
const load = rel => import(pathToFileURL(path.join(web, rel)).href);
const { eraFor, ERA_BANDS, createTimePortal } = await load('js/time-portal.js');
const { trackFor, transitLevel, launchCarries, createTransitMusic, MIN_HOLD_MS, FADE_MS } = await load('js/transit-music.js');
const { createTimeStream } = await load('js/time-stream.js');

// Era bands: newest first, every year in exactly one, the four towns each in their own.
assert.equal(eraFor(2026), 'now');
assert.equal(eraFor(1946), 'now');
assert.equal(eraFor(1945), '1904');
assert.equal(eraFor(1904), '1904');
assert.equal(eraFor(1871), '1871');
assert.equal(eraFor(1835), '1835');
assert.equal(eraFor(1812), '1812');
assert.equal(eraFor('x'), 'now');
assert.deepEqual(ERA_BANDS.map(b => b.era), ['now', '1904', '1871', '1835', '1812']);
const css = readFileSync(path.join(web, 'css/time-portal.css'), 'utf8');
for (const b of ERA_BANDS.filter(b => b.era !== 'now')) assert.match(css, new RegExp(`\\.time-portal\\[data-era="${b.era}"\\]`), `era ${b.era} has a palette`);
assert.match(css, /prefers-reduced-motion: reduce[\s\S]*\.time-portal > i[\s\S]*animation: none/, 'reduced motion stills the portal');
assert.match(css, /\.gate\[data-state="welcome"\] > \.time-portal \{[^}]*opacity: 0/, 'the portal lets go on Home');
assert.match(css, /:not\(\[data-landing\]\)/, "the device's entry never overrides the landing flip");

// The portal: one clock. The NOW row is the ticker's year; the era changes once per band.
{
  const node = () => ({ textContent: '', dataset: {}, offsetWidth: 0 });
  const el = node(), now = node(), eras = [], calls = [];
  const music = { era: e => eras.push(e), swell: () => calls.push('swell'), land: () => calls.push('land') };
  const timers = [];
  const portal = createTimePortal({ el, nowYearEl: now, music, wait: (fn, ms) => { timers.push(fn); return timers.length; } });
  for (const y of [2026, 2001, 1946, 1945, 1910, 1880, 1879, 1871]) portal.year(y);
  assert.equal(now.textContent, '1871');
  assert.equal(el.dataset.era, '1871');
  assert.deepEqual(eras, ['now', '1904', '1871'], 'each era once, in order');
  portal.caption({ year: 1909 });
  assert.equal(el.dataset.pulse, '1909');
  timers.shift()();
  assert.equal(el.dataset.pulse, undefined, 'the swell ends');
  portal.land();
  assert.equal(el.dataset.phase, 'landing');
  portal.caption({ year: 1871 });
  assert.deepEqual(calls, ['swell', 'land'], 'no swell after landing');
  // Optional: no elements and no music is no throw.
  const bare = createTimePortal();
  bare.year(1900); bare.caption({}); bare.land();
  assert.equal(bare.state.era, '1904');
}

// The score: the trip's own cues (T-3889), one per era, the same on every destination's trip.
for (const b of ERA_BANDS) assert.equal(trackFor(b.era, 1835), `score-portal-${b.era}`);
assert.equal(trackFor('1904', 1812), trackFor('1904', 1871), 'a shared stretch sounds alike');
assert.equal(trackFor('1950s'), null);
{
  const catalog = JSON.parse(readFileSync(path.join(web, 'audio/catalog.json'), 'utf8'));
  for (const b of ERA_BANDS) {
    const id = trackFor(b.era);
    const a = catalog.assets.find(x => x.id === id);
    assert.ok(a && a.kind === 'music' && a.runtime_enabled !== false && a.playlist === false, `${id} is a playable score cue, off the era playlists`);
    assert.equal(a.loop, true, `${id} loops seamlessly for a long load`);
    assert.ok(a.duration_s > 40 && a.opus && a.aac, `${id} has its deliveries`);
    assert.match(a.rights, /\S/, `${id} carries its rights`);
    assert.match(a.provenance, /T-3889/);
    assert.doesNotMatch(a.provenance, /cut from the owner's fixed recording, never/, `${id} claims no cut of the fixed recording`);
  }
}
assert.ok(FADE_MS >= 2000 && FADE_MS < MIN_HOLD_MS, 'eras hand over in a long crossfade, finished before the next may start');

// Opt-in: silent by default; Sound with Music on plays; the launch page's music carries over.
assert.equal(transitLevel({}), 0);
assert.equal(transitLevel({ settings: { soundMaster: 0, soundMusic: 0.4 } }), 0);
assert.ok(transitLevel({ settings: { soundMaster: 1, soundMusic: 0.4 } }) > 0);
assert.equal(transitLevel({ settings: { soundMaster: 1, soundMusic: 0 } }), 0);
assert.ok(transitLevel({ launchMusic: 'on', launchVolume: '0.5' }) > 0);
assert.equal(transitLevel({ launchMusic: 'off' }), 0);
// Kevin, 2026-12-14: the speaker silences the launch page's music during the trip, and Sound on
// with Music at 0 is silence, not the launch page's music.
assert.equal(transitLevel({ launchMusic: 'on', launchVolume: '0.5', tripMuted: true }), 0);
assert.equal(transitLevel({ settings: { soundMaster: 1, soundMusic: 0 }, launchMusic: 'on' }), 0);
assert.ok(transitLevel({ settings: { soundMaster: 0.8, soundMusic: 0.4 }, launchMusic: 'on', tripMuted: true }) > 0);
assert.equal(launchCarries({ settings: { soundMaster: 0 }, launchMusic: 'on' }), true);
assert.equal(launchCarries({ settings: { soundMaster: 0 }, launchMusic: 'on', tripMuted: true }), false);
assert.equal(launchCarries({ settings: { soundMaster: 0 }, launchMusic: 'on', landed: true }), false);
assert.equal(launchCarries({ settings: { soundMaster: 0.8 }, launchMusic: 'on' }), false);
assert.equal(launchCarries({ settings: { soundMaster: 0 }, launchMusic: 'off' }), false);

// The music: nothing fetched when silent; a fast trip plays the latest era, not a stutter of all.
{
  let clock = 0, fetched = 0, level = 0;
  const made = [];
  const pending = [];
  const catalog = { assets: ['score-portal-now', 'score-portal-1904', 'score-portal-1871'].map(id => ({ id, kind: 'music', opus: `score/${id}.ogg`, aac: `score/${id}.m4a` })) };
  const music = createTransitMusic({ targetYear: 1871, catalogUrl: 'https://x.test/walk/audio/catalog.json', level: () => level,
    fetcher: async () => { fetched++; return { ok: true, json: async () => catalog }; },
    makeAudio: () => { const a = { canPlayType: () => 'probably', play: async () => {}, pause() {}, removeAttribute() {}, volume: 1 }; made.push(a); return a; },
    now: () => clock, every: () => 1, cancelEvery: () => {}, wait: (fn) => { pending.push(fn); return pending.length; } });
  music.era('now');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(fetched, 0, 'silent: nothing fetched');
  level = 0.5;
  music.sync();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(music.state.playing, 'score-portal-now');
  assert.match(made.at(-1).src, /score\/score-portal-now\.ogg$/);
  clock += 300; music.era('1904');
  clock += 300; music.era('1871');
  assert.equal(music.state.playing, 'score-portal-now', 'held inside MIN_HOLD_MS');
  assert.equal(pending.length, 1, 'one switch queued, not two');
  clock += MIN_HOLD_MS; pending.shift()();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(music.state.playing, 'score-portal-1871', 'the queued switch plays the latest era');
  assert.ok(!music.state.voices.some(v => v.id === 'score-portal-1904'), 'the era passed in a blink never played');
  music.land();
  assert.ok(music.state.voices.every(v => v.target === 0), 'landing lets every voice go');
  clock += MIN_HOLD_MS * 2; music.era('1812');
  assert.equal(music.state.playing, 'score-portal-1871', 'nothing starts after landing');
}

// Kevin, 2026-12-26 (iPhone): the speaker must silence the trip where a page's volume is ignored, so
// silence is a pause; unmuting goes on inside the press; a late refusal never restarts a held voice.
// The trip asks for the ambient session (the phone's silent switch) and gives it back on landing.
{
  let clock = 0, level = 0.5, tick = null;
  const made = [], gestures = {}, session = { type: 'auto' };
  const music = createTransitMusic({ targetYear: 1871, catalogUrl: 'https://x.test/walk/audio/catalog.json', level: () => level, session,
    fetcher: async () => ({ ok: true, json: async () => ({ assets: [{ id: 'score-portal-now', kind: 'music', aac: 'now.m4a' }] }) }),
    makeAudio: () => { const a = { paused: true, muted: false, canPlayType: () => '', play: async () => { a.paused = false; }, pause() { a.paused = true; },
      removeAttribute() {}, get volume() { return 1; }, set volume(v) { /* an iPhone keeps 1 */ } }; made.push(a); return a; },
    doc: { addEventListener: (k, fn) => { gestures[k] = fn; }, removeEventListener: (k) => { delete gestures[k]; } },
    now: () => clock, every: (fn) => { tick = fn; return 1; }, cancelEvery: () => { tick = null; }, wait: () => 1 });
  music.era('now');
  await new Promise(r => setTimeout(r, 0));
  const el = made.at(-1);
  assert.equal(el.paused, false); assert.equal(session.type, 'ambient', 'the silent switch quiets the trip');
  level = 0; music.sync();
  assert.equal(el.paused, true, 'mute pauses at once, no volume needed'); assert.equal(el.muted, true);
  gestures.pointerdown?.();
  for (let i = 0; i < 80; i++) { clock += 50; tick(); }
  assert.equal(el.paused, true, 'and it stays silent'); assert.equal(music.state.voices.length, 1, 'kept, to go on from there');
  level = 0.5; music.sync();
  assert.equal(el.paused, false, 'unmute plays inside the press'); assert.equal(el.muted, false);
  level = 0; tick();
  assert.equal(el.paused, true, 'a hidden page is silent too');
  music.land(); for (let i = 0; i < 80 && tick; i++) { clock += 50; tick(); }
  assert.equal(session.type, 'auto', 'the town gets the session back'); assert.equal(music.state.voices.length, 0);
}
{
  const main = readFileSync(path.join(web, 'js/main.js'), 'utf8');
  assert.match(main, /if \(key === MUTE_KEYS\.all && \(launchPlaying \|\| current\.soundMaster > 0\)\) tripMuted = true;/, 'muting Sound never hands the trip to the launch page\'s music');
}

// One stream: a caption whose time is up moves onto the tape; the tape keeps the newest few.
{
  const mk = (tag) => {
    const kids = [];
    const e = { tag, textContent: '', dataset: {}, children: kids, title: '',
      append: (...xs) => { for (const x of xs) { x.parentElement = e; kids.push(x); } },
      querySelector: () => null, remove() { kids.splice(kids.indexOf(this), 1); } };
    Object.defineProperty(e, 'firstElementChild', { get: () => kids[0] });
    return e;
  };
  const doc = { createElement: t => { const x = mk(t); x.remove = () => { const p = x.parentElement; p.children.splice(p.children.indexOf(x), 1); }; return x; } };
  const tape = mk('ol'); tape.ownerDocument = doc;
  const timers = [];
  const shownCaptions = [];
  let clock = 0;
  const ts = createTimeStream({ tapeEl: tape, tapeMax: 2, currentYear: 2026, now: () => clock,
    wait: (fn) => { timers.push(fn); return timers.length; }, cancel: () => {}, onShow: c => shownCaptions.push(c.year) });
  ts.setDeck({ captions: [1976, 1933, 1909, 1893].map((year, i) => ({ year, text: `c${year}`, importance: 10 - i })) });
  for (const y of [1976, 1933, 1909]) { clock += 5000; ts.passYear(y); timers.shift()?.(); }
  assert.deepEqual(shownCaptions, [1976, 1933, 1909], 'each caption told to the portal');
  assert.deepEqual(tape.children.map(li => li.dataset.year), ['1933', '1909'], 'the tape keeps the newest, in order');
  assert.equal(tape.children[1].children[1].textContent, 'c1909');
}

// The pages.
{
  const index = readFileSync(path.join(web, 'index.html'), 'utf8');
  assert.match(index, /href="\.\/css\/time-portal\.css"/);
  assert.match(index, /<div id="gate"[^>]*>\s*<!--[\s\S]*?-->\s*<div id="time-portal" class="time-portal" aria-hidden="true">/, 'the portal is the gate\'s first layer');
  assert.match(index, /class="arrival-screen"[\s\S]*id="arrival-tape"[\s\S]*id="arrival-timestream"[\s\S]*id="arrival-now-year"[\s\S]*id="arrival-headline"/, 'one stream: tape, caption, NOW');
  assert.match(index, /class="arrival-crt"[\s\S]*id="arrival-log"[\s\S]*id="arrival-card"[\s\S]*id="arrival-readout"[\s\S]*id="arrival-device"/, 'the measurements on the green screen');
  const launch = readFileSync(path.join(web, 'portal/index.html'), 'utf8');
  assert.match(launch, /href="walk\/css\/time-portal\.css"/);
  assert.match(launch, /id="launching"[^>]*hidden><div class="time-portal" aria-hidden="true">/, 'the departure veil is the portal');
  const main = readFileSync(path.join(web, 'js/main.js'), 'utf8');
  assert.match(main, /onYear: year => \{ api\.portal\?\.year\(year\);/, 'the ticker drives the portal');
}

console.log('TIME PORTAL PASS — one clock: era colours and the portal’s own cues off the ticker, NOW row, one stream, opt-in music held and let go');
