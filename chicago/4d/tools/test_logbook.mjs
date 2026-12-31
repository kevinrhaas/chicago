#!/usr/bin/env node
// T-4118 (Kevin's testing notes, 2026-12-09): the Log book, a Navigator app (SCR 45) that reviews
// what the visitor did in each year, kept in this browser only. This proves:
//   1. js/logbook.js names no network door and imports nothing (the field log's ruling);
//   2. its store: notes counted once per id, Recognitions idempotent, the treks' event taken,
//      a damaged copy left alone, refused storage kept for the visit;
//   3. gatherYear reads met-found, the Jaunt daybook and the photo hunt without writing them;
//   4. the screen, on a fake page: a year's sections, Go / Find / Open keys that act only in
//      the visitor's own year, another year counted, All years, and its rail manifest.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeDoc, mem } from './fake_nav_dom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'renderers', 'web');
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

// ---- 1. no network door.
{
  const src = code(fs.readFileSync(path.join(WEB, 'js/logbook.js'), 'utf8'));
  assert.ok(!/^\s*import\b/m.test(src), 'logbook.js imports nothing');
  const door = src.match(/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|RTCPeerConnection|importScripts|postMessage|BroadcastChannel|serviceWorker|navigator|location|document|Image|Worker)\b|\bimport\s*\(|\.src\b|\bhttps?:/);
  assert.equal(door, null, `logbook.js names no network door (found ${door?.[0]})`);
  const view = code(fs.readFileSync(path.join(WEB, 'js/apps/logbook-view.js'), 'utf8'));
  assert.equal(view.match(/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b|\bimport\s*\(|\bhttps?:/), null, 'nor does its screen');
}
const trap = (name) => () => { throw new Error(`${name} must never be called by the Log book`); };
globalThis.fetch = trap('fetch');
globalThis.localStorage = mem();

const L = await import('../renderers/web/js/logbook.js');
const { createMetFound, createMetFoundWatch, scenePlaceIndex, sceneTitle, placeTitle } = await import('../renderers/web/js/met-found.js');

// T-4815: use the actual names and ids from the fair, absent from the
// ordinary registry. The hall's court is a camera anchor, not the hall.
{
  const fair = JSON.parse(fs.readFileSync(new URL('../data/context/1933.json', import.meta.url)));
  const sites = [...fair.fair_districts.flatMap(d => d.buildings), fair.fair_landmark];
  const context = { doc: fair, fairRecord(id) {
    const site = sites.find(s => s.id === id);
    return site && { id, fairSite: true, sidecar: { name: site.label } };
  } };
  const storage = mem(), log = L.createLogbook({ storage }), registry = new Map();
  const title = id => placeTitle(sceneTitle(registry, id, context));
  assert.equal(title('jaunt_hall_of_science_court'), null);
  // On foot with Inspect closed: both parts belong to Infant Incubators.
  // No registry footprint, Go To or inspector event is supplied.
  const index = scenePlaceIndex([], registry, context);
  const store = createMetFound({ storage: mem() });
  const pose = { e: 2151, n: -3822, inspecting: true };
  const watch = createMetFoundWatch({ store, year: '1933', walker: () => pose, places: () => index });
  assert.equal(watch.tick(), 0);
  pose.inspecting = false;
  pose.aboard = true;
  assert.equal(watch.tick(), 0);
  pose.aboard = false;
  assert.equal(watch.tick(), 1);
  assert.deepEqual(Object.keys(store.year('1933').found), ['infant_incubators_1933']);
  assert.equal(title('infant_incubators_1933'), 'Infant Incubators');
  pose.n = -3811;
  assert.equal(watch.tick(), 0, 'one place across both parts');
  assert.equal(index.has('hall_of_science_1933'), true);
  watch.dispose();
  assert.equal(title('chinese_lama_temple'), 'Bendix Lama Temple');
  assert.equal(title('hall_of_science_1933'), 'Hall of Science');
  for (const kind of ['arrived', 'inspected']) log.note('1933', kind, 'chinese_lama_temple', title('chinese_lama_temple'));
  log.note('1933', 'inspected', 'hall_of_science_1933', title('hall_of_science_1933'));
  log.note('1933', 'inspected', 'electrical_radio', title('electrical_radio'));
  const { places } = L.gatherYear('1933', { log: L.createLogbook({ storage }), storage });
  assert.equal(places.length, 3);
  assert.deepEqual(places.find(p => p.title === 'Electrical Group, Radio and Communications').how, ['inspected']);
  assert.deepEqual(places.find(p => p.title === 'Bendix Lama Temple').how, ['arrived', 'inspected']);
  assert.deepEqual(places.find(p => p.title === 'Hall of Science').how, ['inspected']);
}

// Downtown shares 1893 records without creating an extra year in the summary.
{
  const storage = mem(), log = L.createLogbook({ storage });
  log.note('1893_downtown', 'arrived', 'station', 'Station');
  assert.equal(log.year('1893_downtown').arrived.station.n, 1);
  assert.ok(log.award({ id: 'test-trip', title: 'One trip', year: '1893_downtown' }).added);
  assert.equal(log.award({ id: 'test-trip', title: 'One trip', year: '1893' }).added, false);
  assert.deepEqual(L.yearsWithRecords({ log, storage, current: '1893_downtown' }), ['1893']);
  assert.equal(L.gatherYear('1893_downtown', { log, storage }).awards.length, 1);
}

// ---- 2. the store.
{
  const storage = mem();
  const log = L.createLogbook({ storage, today: () => '2026-12-10' });
  assert.equal(log.error, null);
  assert.deepEqual(log.note('1835', 'arrived', 'green_tree_tavern', 'Green Tree Tavern'), { ok: true, added: true });
  assert.deepEqual(log.note('1835', 'arrived', 'green_tree_tavern', 'Green Tree Tavern'), { ok: true, added: false }, 'a second note is the same place');
  assert.equal(log.year('1835').arrived.green_tree_tavern.n, 2, 'and is counted');
  assert.equal(log.note('1835', 'bogus', 'x').ok, false, 'an unknown kind is refused');
  assert.equal(log.note('18', 'read', 'x').ok, false, 'so is a year that is not one');
  assert.equal(log.note('1871', 'ride', 'horsecar', 'Chicago City Railway').added, true);
  assert.deepEqual(log.years(), ['1835', '1871']);
  const saved = JSON.parse(storage.getItem(L.LOGBOOK_KEY));
  assert.equal(saved.years['1835'].arrived.green_tree_tavern.t, 'Green Tree Tavern', 'it is saved in this browser');
  assert.ok(L.parseLogbook(storage.getItem(L.LOGBOOK_KEY)), 'in the shape it reads back');
  // Recognitions: by the API and by the event, once each.
  const a = log.award({ id: 'trek:river-1835', title: 'Walked the river trek', year: '1835', at: '2026-12-10' });
  assert.deepEqual([a.ok, a.added], [true, true]);
  assert.equal(log.award({ id: 'trek:river-1835', title: 'Again', year: '1835' }).added, false, 'an award is given once');
  assert.equal(log.award({ id: 'x', title: '', year: '1835' }).ok, false, 'an award needs words');
  assert.equal(log.award({ id: 'x', title: 'T', year: 'soon' }).ok, false, 'and a year');
  const target = new EventTarget();
  const stop = log.listen(target);
  target.dispatchEvent(new CustomEvent(L.LOGBOOK_EVENT, { detail: { award: { id: 'trek:fire-1871', title: 'Followed the fire', year: '1871' } } }));
  assert.deepEqual(log.awards().map((x) => [x.id, x.at]), [['trek:river-1835', '2026-12-10'], ['trek:fire-1871', '2026-12-10']], 'the event awards too; `at` defaults to today');
  stop();
  target.dispatchEvent(new CustomEvent(L.LOGBOOK_EVENT, { detail: { award: { id: 'trek:late', title: 'Late', year: '1871' } } }));
  assert.equal(log.awards().length, 2, 'and stops when told');
  assert.equal(log.clearYear('1871').ok, true);
  assert.deepEqual(log.years(), ['1835'], 'Clear forgets one year');
  assert.equal(log.awards().length, 2, 'but keeps the Recognitions');
}
{
  const storage = mem();
  storage.setItem(L.LOGBOOK_KEY, '{"version":1,"years":{"1835":{"arrived":{"x":{"d":"bad"}}}}}');
  const log = L.createLogbook({ storage });
  assert.equal(log.error, 'damaged', 'a damaged copy is said so');
  log.note('1835', 'read', 'american_1835_06_27', 'The Chicago American');
  assert.match(storage.getItem(L.LOGBOOK_KEY), /"bad"/, 'and left as it was');
  assert.equal(log.year('1835').read.american_1835_06_27.n, 1, 'this visit keeps its own');
  const none = L.createLogbook({ storage: null });
  assert.equal(none.note('1835', 'read', 'a', 'A').ok, true);
  assert.equal(none.error, 'storage', 'no storage: this visit only');
}

// ---- 3. what it reads of the other records.
const storage = mem();
const mf = createMetFound({ storage, today: () => '2026-12-09' });
mf.record('1835', 'found', 'green_tree_tavern');
mf.record('1835', 'found', 'kinzie_house');
mf.record('1835', 'met', 'p_1835_kinzie_john');
mf.record('1871', 'found', 'court_house_1871');
storage.setItem(L.daybookKey('1835'), JSON.stringify({ schema_version: 1, content_version: 'x',
  keepsakes: [{ key: 'river:k1', jaunt: 'river', id: 'k1', family: 'Wayfinding', title: 'A river crossing', text: 'You crossed by the ferry.' }] }));
assert.equal(L.daybookKey('1871'), 'c4d.daybook.v1.1871', 'the daybook key, as jaunt-journal.js names it');
const { huntSet } = await import('../renderers/web/js/photo-hunt.js');
storage.setItem(huntSet('1835').storageKey, JSON.stringify({ version: 1, year: '1835', day: '2026-12-09', cursor: 2,
  answers: [{ id: 'a', e: 1, n: 2, skipped: false }, { id: 'b', skipped: true }] }));
const log = L.createLogbook({ storage, today: () => '2026-12-10' });
log.note('1835', 'arrived', 'green_tree_tavern', 'Green Tree Tavern');
log.note('1835', 'story', 'p_1835_kinzie_john', 'John H. Kinzie');
log.note('1835', 'read', 'american_1835_06_27', 'The Chicago American, 27 June 1835');
const before = JSON.stringify([...storage.m]);
const g = L.gatherYear('1835', { log, metFound: mf, storage, huntSet: huntSet('1835') });
assert.equal(JSON.stringify([...storage.m]), before, 'gathering writes nothing');
assert.deepEqual(g.places.map((x) => [x.id, x.day, x.how.join('+'), x.title]),
  [['green_tree_tavern', '2026-12-09', 'found+arrived', 'Green Tree Tavern'], ['kinzie_house', '2026-12-09', 'found', '']], 'a place once, the earliest day, every way');
assert.deepEqual(g.people.map((x) => [x.id, x.how.join('+'), x.title]), [['p_1835_kinzie_john', 'met+story', 'John H. Kinzie']]);
assert.deepEqual(g.jaunts.map((j) => j.jaunt), ['river'], 'finished jaunts from the daybook');
assert.deepEqual(g.hunt, { day: '2026-12-09', placed: 1, skipped: 1, total: 3 }, 'today\'s photo hunt');
assert.equal(L.yearHasAny(g), true);
assert.deepEqual(L.yearsWithRecords({ log, metFound: mf, storage, current: '1904', huntSetOf: huntSet }), ['1904', '1835', '1871'], 'this year first, then each year with anything');

// ---- 4. the screen.
const { createLogbookView } = await import('../renderers/web/js/apps/logbook-view.js');
const calls = [];
const doc = fakeDoc();
const el = doc.createElement('section');
const ctx = {
  scene: { id: '1835' },
  api: { logbookPlace: (id) => (id === 'kinzie_house' ? 'Kinzie House' : null),
    readables: { list: [{ id: 'american_1835_06_27', title: 'The Chicago American' }], open: (r) => calls.push(['read', r.id]) } },
  navigator: { dock: () => calls.push(['dock']), select: (id) => { calls.push(['select', id]); return Promise.resolve(true); } },
  actions: { goTo: (id) => calls.push(['goTo', id]), openPerson: (id) => calls.push(['openPerson', id]), findPerson: null,
    peopleDirectory: () => Promise.resolve({ people: [{ id: 'p_1835_kinzie_john', name: 'John H. Kinzie' }] }) },
};
const fieldLog = { read: () => ({ counts: { landed: 3, firstInspect: 2, jauntStarted: 1, jauntFinished: 1, showMe: 0 } }) };
// A placeholder saved on a previous Go To must not hide the current
// year's known name. Drawing the list still leaves the saved record alone.
log.note('1835', 'arrived', 'kinzie_house', 'A building');
const view = createLogbookView(el, ctx, { log, metFound: mf, storage, fieldLog });
assert.equal(log.year('1835').arrived.kinzie_house.t, 'A building');
const years = el.find((n) => n.tag === 'button' && n.className?.includes('lb-year')).map((b) => b.dataset.year);
assert.deepEqual(years, ['1835', '1871', 'all'], 'year keys: this year first, then All years');
assert.equal(view.year, '1835');
const heads = el.find((n) => n.className?.includes('lb-head')).map((h) => h.textContent);
assert.deepEqual(heads, ['Places', 'People', 'Jaunts finished', 'Things you read', 'Rides', 'Photo hunt', 'Recognitions']);
const items = () => el.find((n) => n.className === 'lb-item');
const titles = items().map((li) => li.find((n) => n.className === 'lb-title')[0].textContent);
assert.ok(titles.includes('Green Tree Tavern') && titles.includes('Kinzie House'), 'places by the name kept, or the town\'s');
assert.ok(titles.includes('John H. Kinzie') && titles.includes('A river crossing') && titles.includes('The Chicago American, 27 June 1835'));
const press = (title) => items().find((li) => li.find((n) => n.className === 'lb-title')[0].textContent === title).find((n) => n.tag === 'button')[0].click();
press('Kinzie House');
assert.deepEqual(calls.splice(0), [['goTo', 'kinzie_house'], ['dock']], 'a place: Go to it');
press('John H. Kinzie');
assert.deepEqual(calls.splice(0), [['openPerson', 'p_1835_kinzie_john']], 'a person: their card where there is no Find (1835)');
press('The Chicago American, 27 June 1835');
assert.deepEqual(calls.splice(0), [['read', 'american_1835_06_27']], 'a document: read again');
press('A river crossing');
await new Promise((r) => setTimeout(r, 0));
assert.deepEqual(calls.splice(0, 1), [['select', 'jaunts']], 'a jaunt: open it in Jaunts');
assert.ok(el.text().includes('None yet. Treks are on the way'), 'Recognitions waits for the treks');
// Another year: its record's names, the rest counted, nothing to press.
view.choose('1871');
assert.ok(el.text().includes('1 more from 1871. Visit 1871 to see their names.'), 'another year\'s unnamed places are counted');
assert.equal(items().filter((li) => li.find((n) => n.tag === 'button').length).length, 0, 'and nothing there acts from here');
log.award({ id: 'trek:river-1835', title: 'Walked the river trek', year: '1835' });
view.choose('all');
assert.ok(el.text().includes('Walked the river trek'), 'All years lists the Recognitions');
assert.ok(el.text().includes('Landings3'), 'and the field log\'s counts');
view.destroy();

// The rail: its own key, after the Map.
const { APPS } = await import('../renderers/web/js/apps/index.js');
const app = APPS.find((a) => a.id === 'logbook');
assert.deepEqual([app.label, app.code, app.order], ['Log book', 'SCR 45 · LOG BOOK', 45]);
assert.equal(typeof app.load, 'function', 'loaded the first time it opens');
const mod = await app.load();
assert.equal(typeof mod.mount, 'function');
console.log('LOGBOOK PASS — local only, notes and Recognitions kept once, other records read not written, the screen acts in its own year');
