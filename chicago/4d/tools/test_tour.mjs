#!/usr/bin/env node
// T-2663 (NAV-801): Tour mode, the Field Check. Drives the real engine (js/tour.js) over a
// fake page: each of the ten steps completes only on its own action, taken during it;
// progress survives a reload (QA-16: resume at 4, skip at 6, replay); bubbles are 14 words
// or fewer. T-2954 made it the basics: select a building and release it, open Move, open
// Settings; no Confidence view step. T-3445 added People and the card's tabs. T-3642 put
// Interact (the town's one use key) and Jaunts in People's place; the count names only the
// steps that apply. T-3742 named stories, questions, mysteries, Language, Reading age and
// Graphics, and Ready points at Home's three ways in; the tour never leaves the year it is
// taken in (the owner, 2026-11-23). The smoke (part 13) runs it in a page by touch and by mouse.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTour, STEPS, TOUR_KEY, YAW_DEG, WALK_M, theName, shortName, tourTurnSeconds } from '../renderers/web/js/tour.js';
import GUIDE from '../renderers/web/js/apps/guide.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const html0 = () => read('renderers/web/index.html');
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

// Camera timing follows angular distance, independent of the frame rate.
assert.equal(tourTurnSeconds(359, 0, false), null, 'already facing the subject');
assert.equal(tourTurnSeconds(350, 10, false), tourTurnSeconds(10, 350, false));
assert.ok(tourTurnSeconds(350, 10, false) < 0.4, 'a short glance through north');
assert.ok(tourTurnSeconds(0, 180, false) > 0.9, 'a half turn takes longer');
assert.equal(tourTurnSeconds(0, 180, true), 0, 'Reduce faces the subject immediately');

// The page, as the probe reads it.
const page = { yawDeg: 0, e: 0, n: 0, opens: 0, selected: false, apps: {}, touch: false, level: 0, scene: '1904', front: 'Glessner House' };
const views = [];
let finished = 0;
const storage = store();
// Teen playtest, 2026-12-05: a step about the town turns the visitor to it (`act`), and the
// Meet someone step's way on after 45 s reads the clock.
const acted = [];
let clock = 0;
const make = () => createTour({ probe: () => ({ ...page, apps: { ...page.apps } }), render: (v) => views.push(v), onFinish: () => finished++, storage,
  act: (aim) => acted.push(aim), now: () => clock });
const openApp = (id) => { page.apps[id] = (page.apps[id] ?? 0) + 1; page.level = 1; };

// ---- the ten steps, and their words -----------------------------------------------------
assert.equal(STEPS.length, 11);
assert.deepEqual(STEPS.map((s) => s.task), ['Your device', 'Look around', 'Walk', 'Select a building', 'Release it', 'Meet someone', 'Jaunts', 'Go to', 'Settings', 'Report a bug', 'Ready']);
assert(!STEPS.some((s) => /confidence/i.test(s.task + s.bubble({}))), 'no Confidence view step (T-2954)');
const words = (s) => s.split(/\s+/).filter(Boolean).length;
for (const scene of ['1904', '1835', '1812', '1871']) {
  for (const touch of [false, true]) {
    for (const level of [0, 1]) {
      for (const s of STEPS) {
        // Teen playtest, 2026-12-05: with the longest names a bubble can carry, and its held words.
        for (const extra of [{}, { aim: { name: 'Kinzie & Hunter warehouse and store' }, person: { name: 'Jean Baptiste Beaubien de Chicago', away: '120 ft' } }]) {
          const p = { scene, touch, level, front: scene === '1904' ? null : 'Fort Dearborn Commandant\'s Quarters', ...extra };
          for (const b of [s.bubble(p), s.held?.(p)].filter(Boolean)) {
            assert(words(b) <= 14, `${scene}: "${b}" is ${words(b)} words`);
            assert(!/[a-z0-9]+_[a-z0-9]+/i.test(b), b);
            assert(!/\b(rail|key on)\b/.test(s === STEPS[9] ? '' : b), `"${b}": the design's "rail" and "key" are not a visitor's words`);
          }
        }
      }
    }
  }
}
assert.equal(STEPS[3].bubble({ scene: '1904' }), 'Click the Glessner House. Its card opens: Overview, People, Photos, Sources.', 'step 04 in 1904, with a mouse');
assert.equal(STEPS[3].bubble({ scene: '1904', touch: true }), 'Tap the Glessner House. Its card opens: Overview, People, Photos, Sources.', 'and on touch');
assert.equal(STEPS[3].bubble({ scene: '1835', front: 'Sauganash Hotel', touch: true }), 'Tap the Sauganash Hotel. Its card opens: Overview, People, Photos, Sources.', 'in 1835, the building in front of you');
// Teen playtest, 2026-12-05 ("Click the building in front of you." I was facing the river): the
// step turns the visitor to a building and names that one, whatever the eye is on.
assert.equal(STEPS[3].aim, 'building', 'Select a building turns the visitor to one first');
assert.equal(STEPS[3].bubble({ scene: '1835', front: 'Chicago River', aim: { name: 'Green Tree Tavern' } }), 'Click the Green Tree Tavern. Its card opens: Overview, People, Photos, Sources.');
assert.equal(theName('1736 Prairie Avenue — the Ingraham/McBirney house, its veranda front from the c. 1890 photograph'), '1736 Prairie Avenue', 'a modelling note after the dash is left off');
assert.equal(theName("John Kinzie's house"), "John Kinzie's house");
assert.equal(theName('The Sauganash'), 'the Sauganash');
assert.equal(theName('A very long name of a building here'), null, 'a name over five words is not said');
assert.equal(STEPS[3].bubble({ scene: '1835', aim: { name: 'A very long name of a building here' } }), 'Click the building in front of you. Its card opens: Overview, People, Photos, Sources.');
assert.equal(shortName('Jean Baptiste Beaubien de Chicago'), 'Jean Chicago');
assert.equal(shortName('John Murphy'), 'John Murphy');
assert.match(STEPS[0].bubble({}), /^This is your Navigator\. Each button down its side opens a menu\.$/, 'step 01 in plain words (no "key on its rail")');
assert.equal(STEPS[3].held({}), 'Take your time with its card. Press Next when you are done.', 'the card it opens is held to be read');
assert.equal(STEPS[3].hold({ selected: true }), true);
assert.match(STEPS[4].bubble({}), /Esc/, 'release names Esc on a keyboard');
assert.match(STEPS[4].bubble({ touch: true, card: true }), /Tap Close/, 'and the card\'s Close on touch');
assert.match(STEPS[4].bubble({ touch: true }), /Tap Back/, 'and Inspect\'s Back where the building opened in Inspect (T-3022)');
assert(!/Esc/.test(STEPS[4].bubble({ touch: true })), 'a phone has no Esc key');
assert.equal(STEPS[4].target({ card: true }), '#popup:not([hidden]) .pop-close', 'release rings the card\'s Close');
assert.equal(STEPS[4].target({}), '#nav-app-inspect .insp-back', 'or Inspect\'s Back (T-3022)');
// T-3642: Look and Walk say how on each device, and how to run.
assert.match(STEPS[1].bubble({}), /Click the scene, then move the mouse/, 'look: click to look, with a mouse');
assert.match(STEPS[1].bubble({ touch: true }), /Drag the right side/, 'and a drag on touch');
assert.match(STEPS[2].bubble({}), /W A S D\. Hold Shift to run/, 'walk names W A S D and Shift');
assert.match(STEPS[2].bubble({ touch: true }), /left thumb\. Push it all the way to run/, 'and the thumb on touch');
// T-3642: Interact, the town's one use key. Teen playtest, 2026-12-05 ("Walk up to someone,
// press R." Nobody was near the start, yet the step counted as done): Meet someone names the
// nearest person and how far, and passes only on a person met (a card, or a talk).
assert.equal(STEPS[5].aim, 'person', 'Meet someone turns the visitor towards the nearest person');
assert.equal(STEPS[5].bubble({ scene: '1835', person: { name: 'John Murphy', away: '40 ft' } }), 'Walk up to John Murphy, 40 ft away. Click them, or press R.');
assert.equal(STEPS[5].bubble({ scene: '1904', touch: true, person: { name: 'Frances Glessner', away: '20 m' } }), 'Walk up to Frances Glessner, 20 m away. Tap them, or tap Interact.');
assert.equal(STEPS[5].bubble({ scene: '1835' }), 'No one is out nearby. Press Next to go on.', 'with no one about, it says so and offers Next');
assert.equal(STEPS[5].target, '#btn-interact', 'Interact rings its key');
assert.equal(STEPS[5].done({ meets: 1 }, { meets: 0 }), true, 'a person met during the step');
assert.equal(STEPS[5].done({ meets: 1 }, { meets: 1 }), false, 'not one before it');
assert.equal(STEPS[5].done({ acts: 3, meets: 0 }, { acts: 0, meets: 0 }), false, 'a press of the key with nobody in reach is not meeting anyone');
assert.equal(STEPS[5].held({}), 'You met them! Read their card, then press Next.');
// Jaunts: on the rail; T-3742: read aloud, mysteries (Make your case), parts to play.
assert.equal(STEPS[6].target({ touch: true, level: 0 }), '#navigator', 'on a docked phone, Jaunts rings the dock first');
assert.equal(STEPS[6].target({ touch: true, level: 1 }), '#navigator .nav-app[data-app="jaunts"]', 'then its rail key');
assert.equal(STEPS[6].bubble({}), 'Click Jaunts in the Navigator: stories read aloud, mysteries to solve, parts to play.');
// T-3897 (the owner, 2026-11-30: "this does not follow on the tour"): the simple Navigator's
// Home has no Move tile; step 08 is Home's Go to, rung at the dock, the Home key, then the choice.
assert.equal(STEPS[7].target({ touch: true, level: 0 }), '#navigator', 'on a docked phone, Go to rings the dock first');
assert.equal(STEPS[7].target({ touch: true, level: 1 }), '#navigator .nav-app[data-app="home"]', 'then the Home key');
assert.equal(STEPS[7].target({ touch: true, level: 1, app: 'home' }), '#nav-home [data-segment="goto"]', 'then Home\'s Go to');
assert.equal(STEPS[7].bubble({}), 'Open Go to on Home: a house, a person, a shop.');
assert.equal(STEPS[7].bubble({ touch: true, level: 0 }), 'Open the Navigator, then Go to on Home: a house, a person, a shop.');
assert.equal(STEPS[7].done({ gotos: 1 }, { gotos: 0 }), true, 'Go to opened during the step');
assert.equal(STEPS[7].done({ gotos: 1 }, { gotos: 1 }), false, 'not before it');
assert(!STEPS.some((s) => [false, true].some((touch) => [0, 1].some((level) => /\bMove\b|fly\b/.test(s.bubble({ scene: '1904', touch, level }))))),
  'no step names Move, gone from the simple Navigator (T-3897)');
assert.equal(STEPS[8].target({ touch: false, level: 0 }), '#navigator .nav-app[data-app="settings"]', 'the desktop rail is always out');
assert.equal(STEPS[8].bubble({ touch: true, level: 0 }), 'Open the Navigator, then Settings: language, reading age, graphics, sound.',
  'Settings names Language, Reading age and Graphics (T-3742); name cards are Expert mode\'s Show tab (T-3897)');
// T-3742 (the owner, 2026-11-23): the tour stays in the year it is taken in — loading another
// takes too long — and Ready sends the visitor on: a Jaunt, Home's Go to, or Free roam.
assert(!STEPS.some((s) => [false, true].some((touch) => /\b(1812|1835|1871|1904|jump)\b/i.test(s.bubble({ scene: '1904', touch })))), 'no step sends the visitor to another year');
// T-3743 (the owner, 2026-11-24): the Report a bug key, rung where it shows, passed over where
// Settings has hidden it.
assert.equal(STEPS[9].bubble({}), 'Something wrong? Click the bug key to tell us.');
assert.equal(STEPS[9].bubble({ touch: true }), 'Something wrong? Tap the bug key to tell us.');
assert.equal(STEPS[9].target, '#bug-key');
assert.equal(STEPS[9].action, 'next', 'it waits for Next, not for a report');
assert.equal(STEPS[9].when({ bugKey: false }), false, 'a hidden key is passed over');
assert.equal(STEPS[9].when({ bugKey: true }), true);
assert.equal(STEPS[10].bubble({}), 'Ready. Pick a Jaunt, Go to someone, or Free roam.');
assert.match(html0(), /class="nav-choice" type="button" data-segment="goto"><strong>Go to…<\/strong>/, 'Home has Go to…');
assert.match(html0(), /class="nav-choice" type="button" data-segment="roam"><strong>Free roam<\/strong>/, 'and Free roam');

// ---- each step waits for its own action -----------------------------------------------------
let tour = make();
tour.start();
assert.equal(tour.step, 0);
assert.equal(views.at(-1).bubble, 'This is your Navigator. Each button down its side opens a menu.');
assert.equal(views.at(-1).action, 'next');
assert.equal(views.at(-1).target, '#navigator', 'step 01 rings the Navigator');
tour.tick(); assert.equal(tour.step, 0, 'step 01 waits for Next');
tour.press(); assert.equal(tour.step, 1, 'Next moves on');
assert.equal(tour.press(), false, 'a waiting step has no Next');

// 02: a turn of 60 degrees, in small pieces and either way.
for (const yaw of [15, 30, 20, 5]) { page.yawDeg = yaw; tour.tick(); }
assert.equal(tour.step, 1, `a ${15 + 15 + 10 + 15}° wander is not yet ${YAW_DEG}°`);
page.yawDeg = 350; tour.tick();
assert.equal(tour.step, 2, 'the turn adds up across the north line');

// 03: five metres.
page.e = 3; page.n = 3; tour.tick(); assert.equal(tour.step, 2, `${Math.hypot(3, 3).toFixed(1)} m is short of ${WALK_M}`);
page.e = 4; page.n = 4; tour.tick(); assert.equal(tour.step, 3, 'walked five metres');

// 04: Inspect or a card opening on a structure, during the step.
page.yawDeg = 120; page.e = 40; tour.tick(); assert.equal(tour.step, 3, 'turning and walking do not select');
page.touch = true; tour.tick();
assert.equal(views.at(-1).bubble, 'Tap the Glessner House. Its card opens: Overview, People, Photos, Sources.', 'a finger on the glass repaints the bubble');
assert.equal(acted.at(-1), 'building', 'step 04 turned the visitor to a building as it began');
page.opens++; page.selected = true; tour.tick(); assert.equal(tour.step, 3, 'a record opened: held, not swept on');
assert.equal(tour.held, true);
assert.deepEqual([views.at(-1).bubble, views.at(-1).action, views.at(-1).target, views.at(-1).waiting], ['Take your time with its card. Tap Next when you are done.', 'next', null, false],
  'held: the card is read, nothing is rung or dimmed, Next moves on');
tour.tick(); assert.equal(tour.step, 3, 'still held while the card is open');
tour.press(); assert.equal(tour.step, 4, 'Next moves on to Release it');

// Reload at step 4 (QA-16): a fresh engine over the same storage resumes there.
const saved = JSON.parse(storage.m.get(TOUR_KEY));
assert.deepEqual([saved.active, saved.step], [true, 4]);
tour = make();
assert.equal(tour.running, false, 'nothing runs before the town is entered');
assert.equal(tour.resume(), true);
assert.equal(tour.step, 4, 'resumed at the same step');

// 05: released — the card closed (Esc, Close, or the scene touched).
tour.tick(); assert.equal(tour.step, 4, 'held while the card is open');
page.selected = false; tour.tick(); assert.equal(tour.step, 5, 'released');

// 06: a person met during the step (teen playtest, 2026-12-05).
assert.equal(views.at(-1).task, 'Meet someone');
assert.equal(views.at(-1).of, 11, 'eleven steps');
assert.equal(acted.at(-1), 'person', 'step 06 turned the visitor towards someone');
page.person = { name: 'John Murphy', away: '40 ft' }; clock += 1000; tour.tick();
assert.equal(views.at(-1).bubble, 'Walk up to John Murphy, 40 ft away. Tap them, or tap Interact.');
assert.equal(views.at(-1).action, null, 'someone is about: no Next yet');
page.level = 1; openApp('people'); tour.tick(); assert.equal(tour.step, 5, 'opening a menu is not meeting anyone');
page.acts = (page.acts ?? 0) + 1; tour.tick(); assert.equal(tour.step, 5, 'nor is a press of the key');
page.meets = (page.meets ?? 0) + 1; page.personCard = true; tour.tick();
assert.equal(tour.step, 5, 'their card opened: held to be read'); assert.equal(views.at(-1).bubble, 'You met them! Read their card, then tap Next.');
page.personCard = false; tour.tick(); assert.equal(tour.step, 6, 'closing the card moves on');

// 07: Jaunts, opened during the step.
assert.equal(views.at(-1).target, '#navigator .nav-app[data-app="jaunts"]');
openApp('people'); tour.tick(); assert.equal(tour.step, 6, 'another app is not Jaunts');
openApp('jaunts'); tour.tick(); assert.equal(tour.step, 7, 'Jaunts opened');

// 08: Go to on Home (T-3897); on a docked phone the ring is on the dock, then the Home key.
page.level = 0; tour.tick();
assert.equal(views.at(-1).target, '#navigator');
page.level = 1; tour.tick();
assert.equal(tour.step, 7, 'opening the Navigator is not opening Go to');
assert.equal(views.at(-1).target, '#navigator .nav-app[data-app="home"]', 'the ring moves to the Home key, where Go to is');
page.app = 'home'; tour.tick();
assert.equal(views.at(-1).target, '#nav-home [data-segment="goto"]', 'then to Home\'s Go to');
openApp('jaunts'); tour.tick(); assert.equal(tour.step, 7, 'Jaunts on its own segment is not Go to');
page.gotos = (page.gotos ?? 0) + 1; tour.tick(); assert.equal(tour.step, 8, 'Go to opened');

// 09: Settings, opened during the step (another app does not count).
openApp('people'); tour.tick(); assert.equal(tour.step, 8, 'another app is not Settings');
openApp('settings'); tour.tick(); assert.equal(tour.step, 9, 'Settings opened');

// 10: Report a bug, Next.
tour.tick(); assert.equal(tour.step, 9, 'step 10 waits for Next');
assert.equal(views.at(-1).target, '#bug-key', 'and rings the key');
assert.equal(views.at(-1).action, 'next');
tour.press(); assert.equal(tour.step, 10, 'Next moves on');

// 11: Finish.
tour.tick(); assert.equal(tour.step, 10, 'step 11 waits for Finish');
assert.equal(views.at(-1).action, 'finish');
tour.press();
assert.equal(tour.running, false); assert.equal(finished, 1, 'Finish ends the tour');
assert.equal(views.at(-1), null, 'and the overlay goes');
assert.equal(tour.finished, true);
assert.equal(make().resume(), false, 'a finished tour does not resume');

// An app open before its step began does not complete it.
tour = make(); tour.start();
tour.press(); page.yawDeg += 90; tour.tick(); page.e += 10; tour.tick(); page.opens++; page.selected = true; tour.tick();
page.selected = false; tour.tick();
assert.equal(tour.step, 5, 'a card closed by hand while held has released it: Release it is passed');
page.meets += 1; tour.tick(); assert.equal(tour.step, 6, 'a talk with no card moves straight on');
openApp('settings'); tour.tick(); assert.equal(tour.step, 6, 'Settings during the Jaunts step is not Jaunts');

// Skip at 6 (QA-16): ends cleanly, nothing resumes, and it can be replayed.
assert.equal(tour.skip(), true);
assert.equal(tour.running, false);
assert.equal(views.at(-1), null);
assert.equal(make().resume(), false, 'a skipped tour does not come back on reload');
assert.equal(make().start(), true, 'Replay starts it again from 01');

// Teen playtest, 2026-12-05: nobody is stuck on Meet someone. With no one out nearby Next is
// there at once; with someone about but never met, after 45 seconds.
{
  const p = { ...page, person: null, meets: 0, personCard: false, apps: {} };
  let t = 0;
  const at5 = store(); at5.setItem(TOUR_KEY, JSON.stringify({ active: true, step: 5 }));
  const lone = createTour({ probe: () => ({ ...p }), render: (v) => views.push(v), storage: at5, now: () => t });
  lone.resume();
  assert.equal(lone.step, 5, 'on Meet someone');
  assert.equal(lone.view().action, 'next', 'no one out: Next at once');
  p.person = { name: 'Ann Hogan', away: '300 ft' }; lone.tick();
  assert.equal(lone.view().action, null, 'someone about: they are to be met');
  assert.equal(lone.press(), false);
  t += 45_000; lone.tick();
  assert.equal(lone.view().action, 'next', 'after 45 s Next is there anyway');
  assert.equal(lone.press(), true); assert.equal(lone.step, 6, 'and moves on');
}

// T-3642: every step applies everywhere but Report a bug, which Settings can hide (T-3743).
assert.deepEqual(STEPS.filter((x) => x.when).map((x) => x.task), ['Report a bug'], 'only the bug key\u2019s step can be passed over');
{
  const hidden = createTour({ probe: () => ({ ...page, bugKey: false }), render: (v) => views.push(v), storage: store() });
  hidden.start();
  assert.equal(views.at(-1).of, 10, 'with the key hidden the tour is ten steps');
}

// Storage refused: the tour still runs, for this page.
const refusing = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
const bare = createTour({ probe: () => ({ ...page }), render() {}, storage: refusing });
assert.equal(bare.start(), true); assert.equal(bare.step, 0);

// ---- the page ----------------------------------------------------------------------------------
const html = read('renderers/web/index.html');
for (const id of ['tour', 'tour-count', 'tour-skip', 'tour-task', 'tour-bubble', 'tour-status', 'tour-next', 'tour-start']) {
  assert(html.includes(`id="${id}"`), `#${id} is on the page`);
}
// T-3021: the tour can be taken any time — its block leads Guide, whatever became of the offer.
assert(/id="guide-tour"[\s\S]{0,400}id="tour-start"[^>]*>Take the tour/.test(html), 'Guide\u2019s tour block carries Take the tour');
// Mount the real Guide: additional lazy sections must not change the tour's position.
// Reparenting keeps the existing tour element (and its bound start listener) intact.
const guideDoc = {
  createElement() {
    return {
      ownerDocument: guideDoc, children: [], parentElement: null, className: '', dataset: {},
      setAttribute(key, value) { this[key] = value; },
      addEventListener() {},
      replaceChildren(...children) { this.children = []; this.append(...children); },
      classList: { toggle() {} },
      append(...children) {
        for (const node of children) {
          const child = typeof node === 'string' ? { textContent: node } : node;
          if (child.parentElement) {
            const siblings = child.parentElement.children;
            siblings.splice(siblings.indexOf(child), 1);
          }
          this.children.push(child);
          child.parentElement = this;
        }
      },
    };
  },
  getElementById(id) { return ({ 'guide-tour': tourBlock, panel: guidePanel })[id] ?? null; },
  querySelectorAll() { return []; },
  querySelector() { return null; },
};
const tourBlock = guideDoc.createElement('div');
const guidePanel = guideDoc.createElement('div');
guidePanel.append(tourBlock);
const guideHost = guideDoc.createElement('div');
const guideScreen = GUIDE.load();
const guideContext = { api: { hud: { tab: 'controls', panelOpen: () => true } } };
try {
  guideScreen.mount(guideHost, guideContext);
  guideScreen.shown(guideHost, guideContext);
  assert.equal(guideHost.children[0], tourBlock, 'the existing tour block leads Guide');
  assert.equal(guideHost.children.filter(child => child === tourBlock).length, 1, 'the tour is moved exactly once');
  assert(!guidePanel.children.includes(tourBlock), 'the tour leaves the legacy panel');
  const controls = guideHost.children.filter(child => child.className === 'nav-guide-sheet');
  assert.equal(controls.length, 1, 'Guide mounts one controls sheet');
  assert(guideHost.children.indexOf(controls[0]) > 0, 'the controls sheet follows the tour');
  assert(guideHost.children.indexOf(guidePanel) > guideHost.children.indexOf(controls[0]), 'the hosted sections follow the controls sheet');
} finally {
  // Invalidate pending lazy imports before they try to paint this minimal DOM.
  guideScreen.hidden(guideHost, { api: {} });
  guideScreen.unmount();
}
const main = read('renderers/web/js/main.js');
assert(/if \(firstEntry && !api\.tour\?\.running\) api\.tour\?\.resume\(\);/.test(main), 'a reload resumes once back in the town');
assert(/tourCounts\.apps\[now\] = \(tourCounts\.apps\[now\] \?\? 0\) \+ 1/.test(main), 'each Navigator app opening is counted');
assert(/selected: !!popup\.openId/.test(main), 'the card on screen is the selection the release step waits on');
const css = read('renderers/web/css/tour.css');
assert(/rgb\(0 0 0 \/ 55%\)/.test(css), 'the rest of the screen dims to 55 %');
assert(/prefers-reduced-motion: reduce/.test(css), 'and keeps still with reduced motion');
assert(/\.tour \{[^}]*pointer-events: none/.test(css) && /\.tour-card \{[^}]*pointer-events: auto/.test(css), 'only the card takes the pointer');

console.log('test_tour: eleven steps, each on its own action (select, release, meet someone, Jaunts, Go to, Settings), the bug key passed over where hidden; a building turned to and named, a person named with the distance, cards held to be read, Next when no one is about; resume at 4, skip at 6, replay; bubbles of 14 words or fewer');
