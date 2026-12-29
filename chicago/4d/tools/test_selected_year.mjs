import assert from 'node:assert/strict';
import fs from 'node:fs';
import { yearForProgress, createArrival } from '../renderers/web/js/arrival.js';
import { createBoot } from '../renderers/web/js/boot-phases.js';
import { civilYearFromSceneId, scenePresentation, arrivalTitles } from '../renderers/web/js/scene-presentation.js';
import { createTimePortal } from '../renderers/web/js/time-portal.js';
for (const year of [1812, 1835, 1871, 1893, 1904, 1920, 1933]) {
  let prior = 2026;
  for (let i = 0; i <= 100; i++) {
    const value = yearForProgress(i / 100, 2026, false, year);
    assert(value <= prior && value >= year + 1); prior = value;
  }
  assert.equal(yearForProgress(1, 2026, true, year), year);
  const boot = createBoot({ now: () => 0 });
  const arrival = createArrival({ boot, targetYear: year, reducedMotion: true, requestFrame: null });
  for (const p of boot.phases.filter(p => p.essential)) { boot.start(p.id); boot.end(p.id); }
  boot.frameRendered(); boot.finish();
  assert.equal(arrival.state.year, year);
  assert(scenePresentation(year).welcomeTitle.includes(String(year)));
}
const district = '1893_downtown';
assert.equal(civilYearFromSceneId(district), 1893);
assert.equal(civilYearFromSceneId('1893broken'), null);
const downtown = scenePresentation(district, '1893-07-01');
assert.match(downtown.welcomeTitle, /summer 1893/);
assert.match(downtown.announce, /1 July 1893/);
assert.equal(downtown.place, 'Downtown Chicago');
assert.match(downtown.intro, /return to the fair/);
assert.equal(scenePresentation('1893', '1893-07-08').place, 'Jackson Park Fairgrounds');
assert.equal(scenePresentation('1933', '1933-07-01').place, 'A Century of Progress');
const eras = [];
const portal = createTimePortal({ music: { era: value => eras.push(value) } });
const districtBoot = createBoot({ now: () => 0 });
const announceEl = {};
const districtArrival = createArrival({ boot: districtBoot, targetYear: district, reducedMotion: true,
  announceEl, targetDate: () => '1893-10-09',
  requestFrame: null, onYear: value => portal.year(value) });
for (const phase of districtBoot.phases.filter(phase => phase.essential)) {
  districtBoot.start(phase.id);
  districtBoot.end(phase.id);
}
districtBoot.frameRendered();
districtBoot.finish();
assert.equal(districtArrival.state.year, 1893);
assert.match(announceEl.textContent, /Downtown Chicago, 9 October 1893/);
assert.equal(eras.at(-1), '1904');
assert(!eras.includes('1835'));
const prefire = scenePresentation('1871', '1871-10-08');
assert.equal(prefire.place, 'The Great Fire');
assert.equal(prefire.welcomeTitle, 'The Great Fire: Chicago, 1871.');
assert.equal(prefire.eyebrow, 'Chicago before the fire');
// Teen playtest (2026-12-06): plain words, still saying most houses are typical, not the real ones.
assert(prefire.intro.includes('8 October 1871') && prefire.intro.includes('typical buildings of the period, not the real ones'));
assert(!prefire.welcomeTitle.includes('summer'));
const prairie = scenePresentation('1904', '1904-07-01');
assert(prairie.intro.includes('1 July 1904'));
assert(prairie.entries.every(e => !/1835|Thompson|Hathaway|prairie$/i.test(e.text)));
for (const e of prairie.entries) for (const source of e.source_ids || []) {
  assert(fs.existsSync(new URL(`../data/sources/${source}.json`, import.meta.url)));
  assert(e.locator);
}
// T-0472: the 1812 welcome names its fort, and every quote on its cards resolves.
const fort = scenePresentation('1812', '1812-08-14');
assert.equal(fort.eyebrow, 'The first Fort Dearborn');
assert(fort.intro.includes('Fort Dearborn, 14 August 1812'));
const scene1812 = JSON.parse(fs.readFileSync(new URL('../data/scenes/1812.json', import.meta.url)));
assert(scene1812.cards.length && !scene1812.released);
for (const card of scene1812.cards) for (const q of card.quotes || []) {
  assert(fs.existsSync(new URL(`../data/sources/${q.source_id}.json`, import.meta.url)));
  assert(q.cite && q.locator);
}
assert.equal(arrivalTitles(1904).length, 8);
assert(arrivalTitles(1904).includes('Approaching Chicago, 1904'));
for (const year of ['1835', '1904']) {
  const catalog = JSON.parse(fs.readFileSync(new URL(`../data/sidecars/${year}/jaunts/catalog.json`, import.meta.url)));
  assert.equal(catalog.scene, year); assert(catalog.jaunts.length);
  for (const row of catalog.jaunts) {
    const content = JSON.parse(fs.readFileSync(new URL(`../data/sidecars/${year}/jaunts/${row.id}.json`, import.meta.url)));
    assert.equal(content.scene, year);
  }
}
console.log('SELECTED YEAR PASS — rollback, actual readiness, dated copy, source references and isolated catalogs');
for (const reducedMotion of [false, true]) {
  let clock = 0, callback;
  const titleEl = { textContent: '' }, phaseEl = { hidden: true, setAttribute() {} };
  const boot = createBoot({ now: () => clock });
  const arrival = createArrival({ boot, targetYear: 1904, titleEl, phaseEl, reducedMotion,
    now: () => clock, requestFrame: fn => { callback = fn; return 1; }, cancelFrame() {} });
  clock = 3001; callback();
  assert.equal(titleEl.textContent, reducedMotion ? 'Preparing your arrival' : 'Setting the time dial');
  arrival.fail(new Error('test failure'));
  const title = titleEl.textContent; clock = 7000; callback();
  assert.equal(titleEl.textContent, title); assert.equal(phaseEl.hidden, false);
}
console.log('TITLE PASS — paced rotation, reduced-motion stability and error stop');
