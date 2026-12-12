#!/usr/bin/env node
// Kevin, 2026-11-30 (iPhone, 1812 dev preview): "I was on settings someone walked in frame
// their card came up but i can't swipe to exit". A card the visitor walks into never covers
// a screen they opened, and on a phone it goes with a swipe down or its own close key.
// Gate step; tools/walkup_card_shots.mjs takes the pictures.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const mainSource = fs.readFileSync(new URL('../renderers/web/js/main.js', import.meta.url), 'utf8');
const slice = (head, next) => {
  const a = mainSource.indexOf(head);
  const b = mainSource.indexOf(next, a + head.length);
  assert(a >= 0 && b > a, `main.js has ${head}`);
  return mainSource.slice(a, b);
};

// 1. Who blocks a walked-into card.
const blockedSrc = slice('  function walkUpBlocked() {', '\n  window.addEventListener(\'pointerdown\', claimApproachCard');
const blocked = (s) => new Function('hud', 'popup', 'document', 'navigatorUi', 'inspectingByHand', 'handInspect', 'PHONE_MAX_PX', 'globalThis',
  `${blockedSrc}\nreturn walkUpBlocked();`)(
  { panelOpen: () => !!s.drawer }, { openId: s.card ?? null }, { querySelector: () => (s.dialog ? {} : null) },
  s.nav === null ? null : { level: s.level ?? 0, app: s.app ?? 'home' }, () => !!s.held, s.hand ?? null, 620,
  { matchMedia: () => ({ matches: !!s.phone }) });
const cases = [
  [{ phone: true, level: 0 }, false, 'phone, Navigator docked: the card opens'],
  [{ phone: true, level: 1, app: 'settings' }, true, 'phone, Settings open (Kevin\'s case): no card over it'],
  [{ phone: true, level: 2, app: 'jaunts' }, true, 'phone, Jaunts open full: no card'],
  [{ phone: true, level: 1, app: 'home' }, true, 'phone, sheet raised on Home: no card'],
  [{ phone: false, level: 1, app: 'home' }, false, 'desktop, panel open on Home: the card opens as before'],
  [{ phone: false, level: 0 }, false, 'desktop, rail only: the card opens as before'],
  [{ phone: false, level: 1, app: 'settings' }, true, 'desktop, Settings open: no card over it'],
  [{ phone: false, level: 1, app: 'inspect', held: true }, true, 'desktop, a building held in Inspect: no card over it'],
  [{ phone: false, level: 1, app: 'inspect', hand: { approach: 'p1' } }, false, 'desktop, a walked-into card showing: not blocked here (personCardOpen keeps it)'],
  [{ phone: true, level: 0, drawer: true }, true, 'the drawer open: no card'],
  [{ phone: false, level: 0, card: 'b1' }, true, 'a building\'s floating card open: no card'],
  [{ phone: true, level: 0, dialog: true }, true, 'a dialog open: no card'],
  [{ phone: true, nav: null }, false, 'no Navigator yet: not blocked'],
];
for (const [s, want, why] of cases) assert.equal(blocked(s), want, why);
const openHandler = slice("api.humans.on('open', ({ personId, approach }) => {", "api.humans.on('role_open'");
assert(openHandler.includes('if (approach && walkUpBlocked()) return;'), 'the walk-up open asks walkUpBlocked first');
assert(openHandler.indexOf('walkUpBlocked()') < openHandler.indexOf('openPersonCard('), '…before any card opens');
// Proximity must be quiet unless the visitor has explicitly enabled automatic cards.
assert.match(openHandler, /approach && hud.settings.walkUpCards !== true/);
const roles = slice("api.humans.on('role_open',", '// T-3887: the Man at the Crib');
assert.match(roles, /approach && \(hud.settings.walkUpCards !== true/);
assert.match(roles, /nearbyMenu.role\(roleCard[,)]/); // with the figure since Kevin 2026-12-11
console.log(`walk-up cards never cover a screen the visitor opened (${cases.length} cases) PASS`);

// 1b. A card left in a docked Navigator (its × pressed) is not one showing.
const cardOpenSrc = slice('  function personCardOpen() {', '\n  async function openPersonCard');
const cardOpen = (level, inNavigator) => new Function('navigatorUi', 'document', `${cardOpenSrc}\nreturn personCardOpen();`)(
  { level }, { querySelectorAll: () => [{ closest: () => (inNavigator ? {} : null), checkVisibility: () => true }] });
assert.equal(cardOpen(0, true), false, 'docked: the next walk-up still opens');
assert.equal(cardOpen(1, true), true, 'sheet up on a card: it stays');
assert.equal(cardOpen(0, false), true, 'the 1835 drawer\'s card counts docked or not');
console.log('a card left in a docked Navigator does not block the next walk-up PASS');

// 2. A swipe or the close key puts the card away even after the touch made it the visitor's own.
const dismissSrc = slice('  function dismissWalkUpCard() {', '\n  /** Kevin, 2026-11-30: a card the visitor walks into');
for (const hand of [{ id: 'house', approach: 'p1' }, { id: 'house', approach: null }]) {
  const seen = [];
  const r = new Function('handInspect', 'releaseInspect', `${dismissSrc}\nreturn dismissWalkUpCard();`)(hand, () => { seen.push({ ...hand }); return true; });
  assert.equal(r, true);
  assert(seen[0].approach, 'released as a walked-away card (back without focus, docked if it was docked)');
}
assert.equal(new Function('handInspect', 'releaseInspect', `${dismissSrc}\nreturn dismissWalkUpCard();`)(null, () => true), false, 'nothing open: nothing to put away');
assert(/dismissWalkUp: \(\) => dismissWalkUpCard\(\)/.test(mainSource), 'Inspect is handed the dismiss action');
console.log('a swiped or closed walk-up card goes back to where the Navigator was PASS');

// 3. Walked up to with no house to show them on: no People list raised and left up.
const openBegin = mainSource.indexOf('async function openSceneDirectoryPerson(id');
const openEnd = mainSource.indexOf('\n  async function findSceneDirectoryPerson', openBegin);
const selected = [], cards = [];
const openSrc = mainSource.slice(openBegin, openEnd);
assert(openSrc.includes("import('./apps/people-view.js')"), 'the opener reads the People screen\'s own card route');
const openPerson = new Function('peopleDirectory', 'loaded', 'openBuilding', 'navigatorUi', 'peopleView',
  `${openSrc.replace("import('./apps/people-view.js')", 'peopleView()')}\nreturn openSceneDirectoryPerson;`)(
  { load: async () => ({ people: [{ id: 'p_camp', lives_at: null }] }) }, { registry: new Map() }, () => true,
  { select: (id) => { selected.push(id); return true; } },
  async () => ({ openDirectoryPerson: (id) => { cards.push(id); return true; } }));
assert.equal(await openPerson('p_camp', { approach: true }), false);
assert.deepEqual(selected, [], 'no People screen for a walk-up');
assert.deepEqual(cards, [], 'and no card for a walk-up');
assert.equal(await openPerson('p_camp'), true);
assert.deepEqual(selected, ['people'], 'a click still opens People');
// Kevin 2026-12-09 (1871, Cornelius Potter: Examine "thinks and just returns" to the People list):
// someone with no house in the registry opens their own card there, not the list.
assert.deepEqual(cards, ['p_camp'], 'a click on someone with no house opens their own card');
cards.length = 0; selected.length = 0;
assert.equal(await openPerson('p_nobody'), true);
assert.deepEqual(cards, [], 'someone no directory row names gets the list alone');
console.log('a walk-up with no house opens nothing; a click opens People on their own card PASS');

// 4. Inspect: the swipe rule, and the close key only on a walked-into card.
const { _test } = await import('../renderers/web/js/apps/inspect-view.js');
const swipe = _test.walkUpSwipe;
assert.equal(swipe({ dx: 4, dy: 120, top: 0 }), true, 'a pull down at the top closes');
assert.equal(swipe({ dx: 10, dy: 50, top: 0 }), false, 'a short pull does not');
assert.equal(swipe({ dx: 110, dy: 90, top: 0 }), false, 'a sideways sweep does not');
assert.equal(swipe({ dx: 0, dy: -150, top: 0 }), false, 'a push up (reading on) does not');
assert.equal(swipe({ dx: 0, dy: 150, top: 40 }), false, 'a pull while scrolled down only scrolls back');
const viewSource = fs.readFileSync(new URL('../renderers/web/js/apps/inspect-view.js', import.meta.url), 'utf8');
assert(viewSource.includes('dataset.walkupClose') && viewSource.includes("closest('[data-walkup-close]')"), 'a walked-into card carries its close key, and the key dismisses');
const css = fs.readFileSync(new URL('../renderers/web/css/inspect.css', import.meta.url), 'utf8');
assert(/@media \(min-width: 621px\)\s*\{\s*\.insp-walkup-close\s*\{\s*display: none/.test(css), 'the desktop keeps its card as it was (no close key)');
console.log('walk-up swipe rule and phone-only close key PASS');
