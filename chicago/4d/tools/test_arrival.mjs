import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bootProgress, createArrival, easeInOut, reducedProgress, settleDurationMs, yearForProgress,
} from '../renderers/web/js/arrival.js';
import { createBoot } from '../renderers/web/js/boot-phases.js';

// T-4817: direct picks and Nearby can offer different people.
import { t } from '../renderers/web/js/strings/index.js';
assert.match(t('arrival.tip.meet.touch'), /tapping a person directly.*Interact.*Nearby.*Greet if offered.*no actions/);
assert.match(t('arrival.tip.meet.text'), /Click a person.*Press R.*Nearby.*no actions/);
assert.doesNotMatch(t('arrival.tip.meet.title'), /anyone/i);

assert.equal(easeInOut(0), 0);
assert.equal(easeInOut(1), 1);

let previous = 2026;
for (let i = 0; i <= 100; i++) {
  const y = yearForProgress(i / 100, 2026, false);
  assert.ok(y <= previous + 1e-9, `year rolled forward at ${i}%: ${y} > ${previous}`);
  assert.ok(y >= 1836, `pre-ready year crossed 1836: ${y}`);
  previous = y;
}
assert.equal(yearForProgress(1, 2026, false), 1836);
assert.equal(yearForProgress(0.6, 2026, true), 1835);

const phases = [
  { id: 'scene', essential: true, startedAt: 0, endedAt: 1000, units: 10, unitsDone: 10, error: null },
  { id: 'flora', essential: true, startedAt: 1000, endedAt: null, units: null, unitsDone: 0, error: null },
  { id: 'people', essential: false, startedAt: 0, endedAt: null, units: null, unitsDone: 0, error: null },
];
const expected = { scene: 1, flora: 10, people: 99 };
const early = bootProgress(phases, expected, 2000);
const late = bootProgress(phases, expected, 20000);
assert.ok(late >= early, 'elapsed progress must be monotone');
assert.ok(late < 1, 'an overrunning active phase must not claim completion');
assert.ok(late <= (1 + 10 * 0.92) / 11 + 1e-9, 'elapsed phase must ease only to 92% of its weight');

const unitPhases = [
  { id: 'scene', essential: true, startedAt: 0, endedAt: null, units: 100, unitsDone: 50, error: null },
];
assert.equal(bootProgress(unitPhases, { scene: 2 }, 999999), 0.5);

assert.equal(settleDurationMs({ reducedMotion: true, bootDurationMs: 9000 }), 0);
assert.equal(settleDurationMs({ reducedMotion: false, bootDurationMs: 1499 }), 0);
assert.equal(settleDurationMs({ reducedMotion: false, bootDurationMs: 1500 }), 300);

const reduced = new Set([0, .1, .24, .26, .49, .51, .74, .9, .999].map(reducedProgress));
assert.ok(reduced.size <= 4, `reduced motion produced ${reduced.size} pre-ready updates`);

console.log('ARRIVAL PASS — monotone, bounded, honest readiness and reduced-motion pacing');

const here = path.dirname(fileURLToPath(import.meta.url));
const index = readFileSync(path.join(here, '../renderers/web/index.html'), 'utf8');
assert.match(index, /id="arrival-year"[^>]*aria-hidden="true"/,
  'the changing year must stay out of the accessibility tree');
assert.match(index, /id="gate-sub"[^>]*aria-live="polite"/,
  'the phase/arrival line is the gate\'s one live announcement');
assert.match(index, /id="arrival-card"/, 'the source/status card slot must exist');

assert.match(index, /id="gate-observatory"[^>]*href="\.\.\/"[^>]*hidden/, 'the way back to the Observatory waits, hidden, for a failure');
assert.match(index, /<details id="gate-details"[^>]*hidden><summary[^>]*>Details for your teacher<\/summary><p id="gate-detail"><\/p><\/details>/,
  'the failure detail is folded under "Details for your teacher"');
console.log('ARRIVAL A11Y PASS — year hidden, phase line polite, card slot present');

// T-2610: two lines. The small line names where you are going from first paint (the
// inline script, before any module arrives); the big ticker is the present year, rolling
// down. The old "Destination year" label over the present year was the bug.
assert.doesNotMatch(index, /Destination year/, 'the "Destination year" label over the ticker is gone');
assert.match(index, /id="arrival-destination"[\s\S]*id="arrival-year"/, 'the destination line sits above the ticker');
{
  const script = index.match(/<script>(\(function \(\) \{ var h = document\.getElementById\('arrival-year'\)[\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'the first-paint script that writes the ticker is present');
  const { runInNewContext } = await import('node:vm');
  const node = () => ({ children: [], dataset: {}, textContent: '', className: '', innerHTML: '',
    appendChild(c) { this.children.push(c); return c; },
    get text() { return this.textContent + this.children.map(c => c.text ?? c.textContent).join(''); } });
  const firstPaint = (pathname, search = '') => {
    const els = { 'arrival-year': node(), 'arrival-destination': node() };
    runInNewContext(script, {
      document: { getElementById: id => els[id], createElement: node,
        createTextNode: t => ({ textContent: t }), body: { classList: { add() {} } } },
      location: { pathname, search }, URLSearchParams, navigator: { maxTouchPoints: 0 }, innerWidth: 1440,
      window: {}, Date,
    });
    return { line: els['arrival-destination'].text.replace(/^Destination /, 'DESTINATION '), year: els['arrival-year'].dataset.year };
  };
  const present = String(new Date().getFullYear());
  for (const [where, search, line] of [
    ['/4d/1904/', '', 'DESTINATION 1904 · Prairie Ave'],
    ['/4d/dev/1835/', '', 'DESTINATION 1835 · River settlement'],
    ['/4d/1812/index.html', '', 'DESTINATION 1812 · Fort Dearborn'],
    ['/walk/', '?year=1904&detail=light', 'DESTINATION 1904 · Prairie Ave'],
    ['/walk/', '', 'DESTINATION 1835 · River settlement'],
    ['/4d/1880/', '', 'DESTINATION 1880 · Chicago'],
  ]) {
    const got = firstPaint(where, search);
    assert.equal(got.line, line, `${where}${search}: the destination line from first paint`);
    assert.equal(got.year, present, `${where}${search}: the ticker starts at the present year`);
  }
}
console.log('ARRIVAL READOUT PASS — destination line from first paint per year, ticker starts at the present');

// Exercise the real event controller, including writes that the pure mapping
// tests cannot see (failure followed by phaseend, and reduced phase announcements).
function fixture(reducedMotion = false) {
  let clock = 0, id = 0, reloaded = false;
  const frames = new Map();
  const phaseEl = { textContent: '', setAttribute() {} };
  const buttonEl = { disabled: true, dataset: {}, addEventListener(_, fn) { this.click = fn; } };
  const barEl = { setAttribute(_, v) { this.percent = v; }, firstElementChild: { style: {} }, classList: { add() {} } };
  const detailEl = { textContent: '' }, detailsEl = { hidden: true, open: true }, observatoryEl = { hidden: true };
  const boot = createBoot({ now: () => clock });
  // Fixed phase weights make the controller scenarios independent of device benchmarks.
  for (const p of boot.phases) boot.expected[p.id] = 1;
  const arrival = createArrival({ boot, phaseEl, buttonEl, barEl, detailEl, detailsEl, observatoryEl, currentYear: 2026, reducedMotion,
    now: () => clock, requestFrame: fn => { frames.set(++id, fn); return id; },
    cancelFrame: id => frames.delete(id), reload: () => { reloaded = true; } });
  const step = ms => { clock += ms; const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn()); };
  const complete = () => { for (const p of boot.phases.filter(p => p.essential)) { boot.start(p.id); boot.end(p.id); } boot.frameRendered(); assert.ok(boot.finish()); };
  return { boot, arrival, phaseEl, buttonEl, barEl, detailEl, detailsEl, observatoryEl, frames, step, complete, get reloaded() { return reloaded; } };
}
const slow = fixture();
slow.boot.start('scene');
const years = [slow.arrival.state.year];
for (let i = 0; i < 20; i++) { slow.step(100); years.push(slow.arrival.state.year); }
assert.ok(new Set(years).size > 2, 'elapsed phases animate between boot events');
assert.ok(years.every((y, i) => y >= 1836 && (!i || y <= years[i - 1])));
slow.boot.progress('scene', 0, 1000); // newly counted work must never roll forward
slow.step(100);
assert.ok(slow.arrival.state.year <= years.at(-1));
slow.complete();
slow.step(200);
assert.ok(slow.arrival.state.year >= 1836);
assert.doesNotMatch(slow.phaseEl.textContent, /arrived/);
slow.step(100);
assert.equal(slow.arrival.state.year, 1835);
// T-2613: no Tap to enter — on success #gate-btn is never offered; Home opens instead.
assert.equal(slow.buttonEl.disabled, true, 'the gate button is not offered on a successful landing');
assert.notEqual(slow.buttonEl.dataset.arrivalRetry, 'true');
assert.equal(slow.barEl.percent, '100');
assert.equal(slow.frames.size, 0, 'no ticker remains after arrival');
const arrived = slow.phaseEl.textContent;
slow.boot.fail('people', 'optional failure');
assert.equal(slow.phaseEl.textContent, arrived);

const fast = fixture(); fast.boot.start('scene'); fast.step(100); fast.complete();
assert.equal(fast.arrival.state.year, 1835);
assert.equal(fast.frames.size, 0, 'fast boot has no cosmetic delay');
assert.match(fast.phaseEl.textContent, /You have arrived/);

const reducedFixture = fixture(true);
reducedFixture.boot.start('scene');
const reducedYears = new Set([reducedFixture.arrival.state.year]);
for (const p of reducedFixture.boot.phases.filter(p => p.essential)) {
  reducedFixture.boot.start(p.id); reducedFixture.step(350); reducedFixture.boot.end(p.id);
  reducedYears.add(reducedFixture.arrival.state.year);
  assert.equal(reducedFixture.phaseEl.textContent, p.label);
}
reducedFixture.complete(); reducedYears.add(reducedFixture.arrival.state.year);
assert.ok(reducedYears.size <= 5);
assert.equal(reducedFixture.frames.size, 0);

const failed = fixture(); failed.boot.start('terrain'); failed.step(2000);
failed.boot.fail('terrain', 'ground unavailable');
const stopped = failed.arrival.state.year;
failed.step(10000);
assert.equal(failed.arrival.state.year, stopped);
assert.ok(stopped >= 1836);
// T-2616: the visitor reads where the jump stalled, at the ticker's own year; what
// failed sits in the details, folded, beside TRY AGAIN and the way home.
assert.equal(failed.phaseEl.textContent, `The jump stalled somewhere around ${stopped}.`);
assert.doesNotMatch(failed.phaseEl.textContent, /ground unavailable|arrived/);
assert.match(failed.detailEl.textContent, /ground unavailable/);
assert.equal(failed.detailsEl.hidden, false);
assert.equal(failed.detailsEl.open, false, 'the details start folded');
assert.equal(failed.observatoryEl.hidden, false, 'the way back to the Observatory shows');
assert.equal(failed.buttonEl.textContent, 'Try again');
assert.equal(failed.frames.size, 0);
failed.buttonEl.click({ preventDefault() {}, stopImmediatePropagation() {} });
assert.ok(failed.reloaded);
assert.ok(!failed.boot.finish());
// A later, more specific report (main.js's catch) replaces the detail, never the stall year;
// a headline replaces the stall sentence only when the failure is not a stall.
failed.arrival.fail(new Error('404 Not Found: data/scenes/1835.json'), { message: 'Could not load the scene — 404 Not Found: data/scenes/1835.json' });
assert.equal(failed.phaseEl.textContent, `The jump stalled somewhere around ${stopped}.`);
assert.match(failed.detailEl.textContent, /scenes\/1835\.json/);
failed.arrival.fail(null, { message: 'x', headline: '1880 has not been reconstructed yet.' });
assert.equal(failed.phaseEl.textContent, '1880 has not been reconstructed yet.');
console.log('ARRIVAL CONTROLLER PASS — real events, smooth ticks, monotone corrections, instant fast/reduced, optional/essential failure and retry');


/* Real-controller integration: an elapsed-only essential phase keeps moving
 * between boot events, while optional work never steals the essential status. */
let clock = 0;
let scheduled = null;
let frameId = 0;
const phaseEl = {
  textContent: '',
  attrs: {},
  setAttribute(name, value) { this.attrs[name] = value; },
};
const buttonEl = {
  disabled: true,
  textContent: '',
  dataset: {},
  addEventListener() {},
};
const boot = createBoot({
  device: 'desktop',
  detail: 'full',
  now: () => clock,
});
const integrated = createArrival({
  boot,
  phaseEl,
  buttonEl,
  currentYear: 2026,
  now: () => clock,
  reducedMotion: false,
  requestFrame(cb) { scheduled = cb; return ++frameId; },
  cancelFrame() { scheduled = null; },
});

boot.start('scene');
assert.equal(phaseEl.textContent, 'Reading the scene…');
const initialYear = integrated.state.year;
assert.equal(typeof scheduled, 'function', 'an active essential phase schedules elapsed progress');

clock = boot.expected.scene * 1000 * 0.92;
const elapsedFrame = scheduled;
elapsedFrame();
assert.ok(integrated.state.year < initialYear,
  'the year advances between boot events from elapsed/expected progress');

const essentialLabel = phaseEl.textContent;
boot.start('people');
assert.equal(phaseEl.textContent, essentialLabel,
  'an optional phase start must not replace the essential phase announcement');
boot.fail('people', new Error('optional unavailable'));
assert.equal(integrated.state.failed, false, 'an optional phase failure must not stop arrival');
assert.equal(phaseEl.textContent, essentialLabel,
  'an optional phase failure/end must not replace the essential phase announcement');

boot.fail('scene', new Error('essential unavailable'));
assert.equal(integrated.state.failed, true, 'an essential failure stops arrival');
assert.equal(buttonEl.textContent, 'Try again');
assert.match(phaseEl.textContent, /^The jump stalled somewhere around \d{4}\.$/);
assert.equal(buttonEl.disabled, false);

const main = readFileSync(path.join(here, '../renderers/web/js/main.js'), 'utf8');
assert.doesNotMatch(main, /present:\s*progress/,
  'arrival.js must be the sole gate presenter; legacy progress cannot compete');
assert.doesNotMatch(main, /gateBtn\.disabled\s*=\s*false[^\n]*Tap to enter/,
  'main.js must not enable entry before the arrival ready/settle path');

console.log('ARRIVAL CONTROLLER PASS — elapsed tick, optional isolation, failure and sole presenter');


/* T-2613: the journey and the landing. Every transition once, in order; the device
 * flashes, turns over to Home at the flip's midpoint, and lands inside 900 ms. */
{
  const { createJourney, JOURNEY_STATES } = await import('../renderers/web/js/journey.js');
  assert.deepEqual(JOURNEY_STATES, ['observatory', 'locking', 'jumping', 'time-stream', 'landing', 'landed',
    'exploring', 'inspecting', 'on-jaunt', 'touring', 'recall']);
  const root = { dataset: {} };
  const j = createJourney({ root });
  const seen = [];
  j.on(({ from, to }) => seen.push(`${from}>${to}`));
  assert.equal(j.state, 'time-stream'); assert.equal(root.dataset.journey, 'time-stream');
  assert.equal(j.landed(), false, 'landed before landing is refused');
  assert.equal(j.explore(), false, 'exploring before landing is refused');
  assert.ok(j.land()); assert.ok(j.land(), 'the same state again is a no-op');
  assert.ok(j.landed()); assert.ok(j.go('on-jaunt')); assert.ok(j.explore()); assert.ok(j.go('inspecting'));
  assert.ok(j.explore()); assert.equal(j.go('landing'), false, 'no landing twice');
  assert.ok(j.recall()); assert.equal(j.explore(), false, 'nothing after recall');
  assert.deepEqual(seen, ['time-stream>landing', 'landing>landed', 'landed>on-jaunt', 'on-jaunt>exploring',
    'exploring>inspecting', 'inspecting>exploring', 'exploring>recall']);
  assert.equal(root.dataset.journey, 'recall');
  assert.throws(() => j.go('nowhere'));

  for (const reducedMotion of [false, true]) {
    let clock = 0;
    const timers = [];
    const wait = (fn, ms) => timers.push({ at: clock + ms, fn });
    const run = () => { timers.sort((a, b) => a.at - b.at); const t = timers.shift(); clock = t.at; t.fn(); };
    const journey = createJourney({ root: null });
    const states = []; journey.on(({ to }) => states.push(to));
    const deviceEl = { dataset: {} }, destinationEl = { textContent: 'Destination 1904 · Prairie Ave' };
    const announceEl = { textContent: '' };
    let welcomedAt = null, buzz = 0;
    const steps = [];
    const boot = createBoot({ now: () => clock });
    for (const p of boot.phases) boot.expected[p.id] = 1;
    createArrival({ boot, journey, deviceEl, destinationEl, announceEl, wait, targetYear: 1904,
      targetDate: () => '1904-07-01', currentYear: 2026, reducedMotion, now: () => clock, requestFrame: null,
      vibrate: () => { buzz++; }, onWelcome: () => { welcomedAt = clock; steps.push(`home@${deviceEl.dataset.landing}`); } });
    for (const p of boot.phases.filter(p => p.essential)) { boot.start(p.id); boot.end(p.id); }
    boot.frameRendered(); assert.ok(boot.finish());
    const readyAt = clock;
    assert.equal(destinationEl.textContent, 'Arrived · 1904.07.01');
    assert.equal(announceEl.textContent, 'Arrived: Prairie Avenue, 1 July 1904');
    assert.equal(buzz, 1, 'the last digit lands with one buzz');
    steps.push(deviceEl.dataset.landing);
    while (timers.length) { run(); steps.push(deviceEl.dataset.landing ?? 'done'); }
    assert.deepEqual(states, ['landing', 'landed']);
    assert.deepEqual(steps, reducedMotion
      ? ['fade-out', 'home@fade-out', 'fade-in', 'done']
      : ['flash', 'flip-out', 'home@flip-out', 'flip-in', 'done']);
    assert.ok(welcomedAt - readyAt <= 900, `Home takes taps ${welcomedAt - readyAt} ms after ready`);
    assert.equal(clock - readyAt, reducedMotion ? 240 : 700, 'flash 180 ms + turn 520 ms (crossfade 240 ms)');
  }
  // The pieces the landing writes to are in the page, and the gate button is retry-only.
  assert.match(index, /id="arrival-announce"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(index, /id="home-roam"[^>]*><strong>Free roam<\/strong>/);
  assert.match(index, /id="gate-btn"[^>]*>Try again</);
  assert.doesNotMatch(index, /Tap to enter/);
}
console.log('JOURNEY PASS — every transition once and in order; landing flash, flip to Home, inside 900 ms; reduced-motion crossfade');

/* T-2614 (§14 "Gesture gating without a gate"): audio waits for the first trusted tap
 * after landing on a Home choice, the scene or a Navigator control; the CLICK TO ENGAGE
 * LOOK tag shows on the desktop backend only, in the town, until the pointer first locks. */
{
  const { createGestureGate, lookTagVisible, GESTURE_EVENTS } = await import('../renderers/web/js/gesture-gate.js');
  const { createJourney } = await import('../renderers/web/js/journey.js');
  const made = [];
  class FakeContext {
    constructor() { this.state = 'suspended'; this.played = 0; this.resumes = 0; this.destination = {}; made.push(this); }
    createBuffer() { return {}; }
    createBufferSource() { const ctx = this; return { connect() {}, start() { ctx.played++; } }; }
    resume() { this.resumes++; this.state = 'running'; return Promise.resolve(); }
  }
  const listeners = {};
  const target = { addEventListener(type, fn) { (listeners[type] ??= []).push(fn); }, removeEventListener(type) { delete listeners[type]; } };
  const fire = (type, el, { isTrusted = true, key } = {}) => { for (const fn of listeners[type] ?? []) fn({ type, isTrusted, key, target: el }); };
  // An element stand-in: closest() answers for the one place it sits.
  const at = place => ({ closest: sel => (sel.split(', ').some(s => s.startsWith(place)) ? {} : null) });
  const home = at('#welcome'), scene = at('#view'), navigator = at('#navigator'), elsewhere = at('#gate-observatory');
  const journey = createJourney({ root: null });
  const tagEl = { hidden: true };
  let firsts = 0;
  const gate = createGestureGate({ target, journey, AudioContext: FakeContext, tagEl, onGesture: () => firsts++ });
  assert.deepEqual(Object.keys(listeners).filter(t => GESTURE_EVENTS.includes(t)).sort(), [...GESTURE_EVENTS].sort(), 'the gate hears every activating event');
  // In the time-stream nothing is a gesture yet: no context is even made.
  fire('click', home); fire('touchend', scene);
  assert.equal(gate.audio, null); assert.equal(made.length, 0);
  journey.land(); journey.landed();
  // A synthetic click, a tap on something that is not Home/scene/Navigator, a stray key: none count.
  fire('click', home, { isTrusted: false }); fire('click', elsewhere); fire('keydown', home, { key: 'w' });
  assert.equal(gate.audio, null, 'no AudioContext before a real gesture on Home, the scene or the Navigator');
  // The first tap on a Home choice (iOS: touchend) makes and resumes the context.
  fire('touchend', home);
  assert.equal(made.length, 1); assert.equal(gate.audio.state, 'running'); assert.equal(made[0].played, 1, 'iOS unlock: one silent sample');
  assert.equal(firsts, 1); assert.ok(gate.gestured);
  // A context iOS suspends again is resumed by the next qualifying tap, and not remade.
  gate.audio.state = 'suspended'; fire('pointerup', scene);
  assert.equal(gate.audio.state, 'running'); assert.equal(made.length, 1); assert.equal(firsts, 1);
  fire('keydown', navigator, { key: 'Enter' }); assert.equal(made[0].resumes, 2, 'a running context is not resumed again');
  // The look tag: desktop, in the town, until first lock — and never on touch.
  assert.equal(lookTagVisible({ inWorld: true, backend: 'touch' }), false);
  assert.equal(lookTagVisible({ inWorld: false, backend: 'pointerlock' }), false);
  gate.setLook({ backend: 'pointerlock' }); assert.equal(tagEl.hidden, true, 'not on Home');
  gate.setLook({ inWorld: true }); assert.equal(tagEl.hidden, false, 'CLICK TO ENGAGE LOOK in the town');
  gate.setLook({ backend: 'touch' }); assert.equal(tagEl.hidden, true, 'a touch backend never shows it');
  gate.setLook({ backend: 'pointerlock' }); assert.equal(tagEl.hidden, false);
  // The owner, 2026-11-27: a Jaunt under way never has the tag in front of it, and the tag
  // comes back after the Jaunt for a visitor who has still not clicked the scene.
  assert.equal(lookTagVisible({ inWorld: true, backend: 'pointerlock', onJaunt: true }), false);
  gate.setLook({ onJaunt: true }); assert.equal(tagEl.hidden, true, 'no look tag over a Jaunt');
  gate.setLook({ inWorld: true }); assert.equal(tagEl.hidden, true, 'entering the town on a Jaunt keeps it away');
  gate.setLook({ onJaunt: false }); assert.equal(tagEl.hidden, false, 'back after the Jaunt, until the first lock');
  gate.setLook({ locked: true }); assert.equal(tagEl.hidden, true, 'gone once the pointer locks');
  gate.setLook({ locked: false }); assert.equal(tagEl.hidden, true, 'and it does not come back after Esc');
  assert.ok(gate.engaged);
  // No audio API at all (an old browser) is not an error.
  const silent = createGestureGate({ target: null, journey: null, AudioContext: null });
  assert.equal(silent.unlockAudio(), null);
  // The page carries the tag, and main.js makes no AudioContext of its own any more.
  assert.match(index, /id="look-tag"[^>]*hidden>Click to look around</);
  assert.doesNotMatch(main, /new Ctx\(\)|new (window\.)?(webkit)?AudioContext/, 'main.js must not make audio outside the gesture gate');
}
console.log('GESTURE GATE PASS — audio only on the first real tap after landing; look tag desktop-only until lock');

/* T-3922 (the owner, 2026-11-30, iPhone, 18+ Fort Dearborn jaunt: "if I move to an app and back
 * the audio ends … I can click listen and it still does not work"): after the first gesture any
 * tap wakes sound; a context iOS leaves stuck is replaced inside the tap; coming back to the page
 * asks the context to run again without one. */
{
  const { createGestureGate, STUCK_MS } = await import('../renderers/web/js/gesture-gate.js');
  const made = [];
  class StuckContext {
    constructor() { this.state = 'suspended'; this.played = 0; this.resumes = 0; this.closed = false; this.hang = false; this.destination = {}; this.events = {}; made.push(this); }
    addEventListener(type, fn) { (this.events[type] ??= []).push(fn); }
    set(state) { this.state = state; for (const fn of this.events.statechange ?? []) fn(); }
    createBuffer() { return {}; }
    createBufferSource() { const ctx = this; return { connect() {}, start() { ctx.played++; } }; }
    resume() { this.resumes++; if (this.hang) return new Promise(() => {}); this.state = 'running'; return Promise.resolve(); }
    close() { this.closed = true; this.state = 'closed'; return Promise.resolve(); }
  }
  const listeners = {}, docListeners = {};
  const target = { addEventListener(type, fn) { (listeners[type] ??= []).push(fn); }, removeEventListener(type) { delete listeners[type]; } };
  const doc = { hidden: false, visibilityState: 'visible', addEventListener(type, fn) { (docListeners[type] ??= []).push(fn); }, removeEventListener(type) { delete docListeners[type]; } };
  const fire = (type, el, { isTrusted = true, key } = {}) => { for (const fn of listeners[type] ?? []) fn({ type, isTrusted, key, target: el }); };
  const show = (hidden) => { doc.hidden = hidden; doc.visibilityState = hidden ? 'hidden' : 'visible'; for (const fn of docListeners.visibilitychange ?? []) fn(); };
  const at = place => ({ closest: sel => (sel.split(', ').some(s => s.startsWith(place)) ? {} : null) });
  const scene = at('#view'), panel = at('#jaunt-panel');
  const timers = []; const later = (fn, ms) => timers.push({ fn, ms });
  const runTimers = () => { while (timers.length) timers.shift().fn(); };
  let renewed = [], wakes = 0;
  const gate = createGestureGate({ target, doc, journey: null, AudioContext: StuckContext, later,
    onRenew: (next, old) => renewed.push([next, old]), onWake: () => wakes++ });
  // The jaunt panel is not a first gesture…
  fire('touchend', panel); assert.equal(gate.audio, null, 'the first gesture is still Home, the scene or the Navigator');
  fire('touchend', scene); assert.equal(gate.audio.state, 'running'); assert.equal(wakes, 0);
  // …but once sound has woken, a tap anywhere wakes it again (the panel's Listen, Next stop, a card).
  gate.audio.set('suspended'); assert.equal(gate.audio.state, 'running', 'a context stopped while the page shows is asked to run again at once');
  gate.audio.hang = true; gate.audio.set('suspended');
  fire('click', panel); assert.equal(wakes, 1, 'every later tap tells sound to wake (music a refused play left waiting)');
  assert.equal(made.length, 1, 'a suspended context is resumed first, not replaced');
  runTimers(); assert.ok(gate.state.stale, `a resume still pending after ${STUCK_MS} ms is stuck`);
  fire('touchend', panel);
  assert.equal(made.length, 2, 'the next tap makes a new context'); assert.ok(made[0].closed, 'and closes the stuck one');
  assert.equal(made[1].played, 1, 'unlocked in the tap with one silent sample'); assert.equal(made[1].state, 'running');
  assert.deepEqual(renewed, [[made[1], made[0]]], 'the players are told inside the tap'); assert.equal(gate.audio, made[1]);
  // iOS: another app, then back. Hidden, nothing is replaced; shown again, it is asked to run without a tap.
  show(true); made[1].set('interrupted'); fire('touchend', scene);
  assert.equal(made.length, 2, 'no context is replaced while the page is out of sight');
  made[1].state = 'interrupted'; const before = made[1].resumes; show(false);
  assert.equal(made[1].resumes, before + 1, 'coming back asks the context to run again'); assert.equal(made[1].state, 'running');
  // Back, and still "interrupted" at the first tap (the iPhone case): replaced inside that tap.
  made[1].hang = true; made[1].set('interrupted'); fire('touchend', panel);
  assert.equal(made.length, 3, 'a context still interrupted when tapped on a shown page is replaced');
  assert.equal(gate.audio.state, 'running'); assert.equal(gate.state.renewals, 2);
  // Taps with sound running do not remake or resume anything.
  const resumes = made[2].resumes; fire('click', scene); fire('keydown', panel, { key: 'w' });
  assert.equal(made.length, 3); assert.equal(made[2].resumes, resumes);
  gate.dispose(); assert.equal(listeners.touchend, undefined); assert.equal(docListeners.visibilitychange, undefined);
}
console.log('AUDIO WAKE PASS — any tap after the first wakes sound; a stuck context is replaced in the tap; coming back resumes it');
