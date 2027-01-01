#!/usr/bin/env node
// T-4118 (Kevin's testing notes, 2026-12-09): the Pack, a Navigator app (SCR 47) of things picked
// up in town and used. This proves:
//   1. every item rests on what the project holds: its source in data/sources, its posted paper
//      in data/readables (a newspaper, at its own office), its trade a located firm in the 1871
//      directory catalogue; and every item has its words, with no item in a year without them;
//   2. the store: arrival hands over the year's map once, items persist per year, Leave it;
//   3. offersAt: a Take row only near the paper's sheet or a listed shop of the trade, nearest
//      first, none for an item already held;
//   4. the screen on a fake page: each Use does what it says (the Map, Go to's Businesses, the
//      reader card, the 1871 paper's honest reading), Leave it, Still to find; and its manifest.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeDoc, mem } from './fake_nav_dom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'renderers', 'web');
const DATA = path.join(ROOT, 'data');
const json = (p) => JSON.parse(fs.readFileSync(path.join(DATA, p), 'utf8'));
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
{
  const src = code(fs.readFileSync(path.join(WEB, 'js/pack-items.js'), 'utf8'));
  const imports = [...src.matchAll(/^\s*import\b[^;]*?['"]([^'"]+)['"]/gm)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['./strings/index.js', './strings/pack.js'], 'pack-items.js imports only its words');
  assert.equal(src.match(/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b|\bimport\s*\(|\bhttps?:/), null, 'and names no network door');
}
globalThis.localStorage = mem();
const P = await import('../renderers/web/js/pack-items.js');
const { t } = await import('../renderers/web/js/strings/index.js');

// ---- 1. what each item rests on.
const catalog = json('context/1871/business_catalog.json').firms;
for (const [id, it] of Object.entries(P.ITEMS)) {
  if (it.source) assert.ok(fs.existsSync(path.join(DATA, 'sources', `${it.source}.json`)), `${id}: its source ${it.source} is in data/sources`);
  if (it.readable) {
    const r = json(`readables/${it.year}.json`).readables.find((x) => x.id === it.readable);
    assert.ok(r, `${id}: its paper is a readable of ${it.year}`);
    assert.equal(r.kind, 'newspaper', `${id}: a newspaper`);
    assert.match(r.place.structure, /_office$/, `${id}: posted at its own office`);
    assert.ok(Array.isArray(r.at_enu), `${id}: placed`);
    assert.ok(fs.existsSync(path.join(DATA, 'sources', `${r.source_id}.json`)), `${id}: the paper's source is held`);
  }
  if (it.trade) {
    assert.equal(it.year, '1871', `${id}: the shops are the 1871 directory's`);
    const firms = catalog.filter((f) => it.trade.test(String(f.trade ?? '').trim()) && f.location_status === 'located');
    assert.ok(firms.length >= 1, `${id}: at least one located firm of the trade is listed`);
    assert.ok(firms.every((f) => f.source_id === 'edwards_chicago_directory_1871'), `${id}: each from Edwards' 1871`);
  }
  assert.ok(it.readable || it.trade || it.given === 'arrival', `${id}: it is had somewhere`);
  const w = P.itemWords(id);
  assert.ok(w.title && w.about && t(`pack.item.${id.replace(/-/g, '')}.where`), `${id}: its title, what it is, and where it is had`);
  if (it.readable || it.trade) assert.ok(w.take, `${id}: its Take row's words`);
  if (it.uses.includes('reading')) assert.ok(w.reading, `${id}: its reading`);
  for (const use of it.uses) assert.ok(t(`pack.use.${use}`), `${id}: the ${use} key's words`);
}
assert.deepEqual(P.itemsOf('1812'), [], '1812 holds nothing yet');
assert.deepEqual(P.itemsOf('1871'), ['paper-1871', 'directory-1871', 'map-1871', 'fare-1871']);
// T-4170: the horse-car fare, five cents by the 1858 ordinance, spent on a horse car.
assert.equal(P.ITEMS['fare-1871'].spent, 'horse-car');
assert.match(fs.readFileSync(path.join(DATA, 'sources', 'blair_v_chicago_1906_horse_railway_fares.json'), 'utf8'), /shall not exceed five cents/, 'the fare\'s ordinance words are held');
assert.equal(t('pack.use.stops'), 'Find a car stop');
// T-4407: five cents for the 1893 Moving Sidewalk (Flinn's guide), spent once a boarding.
assert.deepEqual(P.itemsOf('1893'), ['fare-1893']);
assert.equal(P.ITEMS['fare-1893'].spent, 'moving-sidewalk');
assert.match(t('pack.spent.sidewalk'), /five cents/);
assert.match(P.itemWords('paper-1871').reading, /none of this issue/, 'the 1871 paper says it holds none of the issue\'s words');
assert.ok(catalog.some((f) => /^news depots?$/i.test(f.trade ?? '')), 'a news depot is in the 1871 directory');

// ---- 2. the store.
const storage = mem();
const pack = P.createPack({ storage, day: () => '2026-12-10' });
assert.deepEqual(pack.arrive('1871'), ['map-1871', 'fare-1871'], 'arrival hands over the city map and a horse-car fare');
assert.deepEqual(pack.arrive('1871'), [], 'once');
assert.deepEqual(pack.arrive('1812'), []);
assert.equal(pack.add('directory-1871', 'H. A. Porter, 87 Clark'), true);
assert.equal(pack.add('directory-1871', 'again'), false, 'one of each');
assert.equal(pack.add('no-such-thing'), false);
assert.deepEqual(pack.held('1871').map((h) => [h.id, h.from]), [['directory-1871', 'H. A. Porter, 87 Clark'], ['map-1871', 'Handed to you on arrival'], ['fare-1871', 'Handed to you on arrival']]);
assert.deepEqual(P.createPack({ storage }).held('1871').map((h) => h.id), ['directory-1871', 'map-1871', 'fare-1871'], 'kept in this browser');
assert.equal(pack.drop('fare-1871'), true, 'the conductor takes the fare');
assert.deepEqual(pack.arrive('1871'), ['fare-1871'], 'and the next arrival hands over another');
assert.equal(pack.drop('directory-1871'), true);
assert.equal(pack.has('directory-1871'), false, 'Leave it');
const broken = mem();
broken.setItem(P.PACK_KEY, '{"version":1,"years":{"1871":{"map-1904":{"d":"2026-12-10","from":""}}}}');
const bp = P.createPack({ storage: broken });
assert.equal(bp.error, 'damaged', 'an item filed under the wrong year is a damaged copy');
bp.arrive('1871');
assert.match(broken.getItem(P.PACK_KEY), /map-1904/, 'left as it was');
assert.equal(bp.has('map-1871'), true, 'this visit keeps its own');

// ---- 3. what can be taken where.
const readables = json('readables/1835.json').readables;
const american = readables.find((r) => r.id === 'american_1835_06_27');
const [ae, an] = american.at_enu;
let offers = P.offersAt({ year: '1835', e: ae + 2, n: an, readables });
assert.deepEqual(offers.map((o) => [o.item, o.title, o.detail]), [['paper-american-1835', 'Take a copy of The Chicago American', 'The Chicago American’s office']], 'beside the American\'s sheet: its copy');
assert.deepEqual(P.offersAt({ year: '1835', e: ae + 30, n: an, readables }), [], 'across the street: nothing');
assert.deepEqual(P.offersAt({ year: '1835', e: ae + 2, n: an, readables, has: () => true }), [], 'held: no second copy');
const shops = [
  { label: 'H. A. Porter', e: 0, n: 0, directory: { trade: 'Booksellers and Stationers', address: '87 Clark' } },
  { label: 'Cobb Brothers', e: 5, n: 0, directory: { trade: 'booksellers and stationers', address: '81 and 83 Lake' } },
  { label: 'Tzschucke & Hansen', e: 1, n: 0, directory: { trade: 'bookbinders and paper box makers', address: '136 Lake' } },
  { label: 'McNallv & Co.', mapE: 8, mapN: 0, directory: { trade: 'News Depots', address: '81 Dearborn' } },
  { label: 'Blanchard Rufus', e: 40, n: 0, directory: { trade: 'map publisher', address: '144 Lake' } },
];
offers = P.offersAt({ year: '1871', e: 4, n: 0, businesses: shops });
assert.deepEqual(offers.map((o) => [o.item, o.detail]), [['directory-1871', 'Cobb Brothers, 81 and 83 Lake'], ['paper-1871', 'McNallv & Co., 81 Dearborn']],
  'the nearest bookseller\'s directory and the news depot\'s paper; a bookbinder sells neither, the map publisher is too far');
assert.deepEqual(P.offersAt({ year: '1871', e: 38, n: 0, businesses: shops }).map((o) => o.item), ['map-1871'], 'at the map publisher\'s: a map');

// ---- 4. the screen.
const { createPackView, useItem } = await import('../renderers/web/js/apps/pack-view.js');
const calls = [];
const doc = fakeDoc();
const chip = doc.createElement('button');
chip.setAttribute('aria-pressed', 'false');
chip.addEventListener('click', () => calls.push(['chip', 'business']));
const stopChip = doc.createElement('button');
stopChip.setAttribute('aria-pressed', 'false');
stopChip.addEventListener('click', () => calls.push(['chip', 'stop']));
doc.querySelector = (sel) => (sel === '#welcome-kinds [data-kind="business"]' ? chip : sel === '#welcome-kinds [data-kind="stop"]' ? stopChip : null);
const tribune = { id: 'tribune_1871_01_28_white_stockings', kind: 'newspaper', title: 'Grounds for the White Stockings' };
const ctx = {
  scene: { id: '1871' },
  navigator: { select: (id) => { calls.push(['select', id]); return Promise.resolve(true); } },
  api: { readables: { list: [tribune], open: (r) => calls.push(['read', r.id]) } },
};
const store = P.createPack({ storage: mem(), day: () => '2026-12-10' });
store.arrive('1871');
store.add('directory-1871', 'H. A. Porter, 87 Clark');
store.add('paper-1871', 'McNallv & Co., 81 Dearborn');
const el = doc.createElement('section');
el.ownerDocument = doc;
const view = createPackView(el, ctx, { store });
const cards = () => el.find((n) => n.className === 'pk-item');
assert.deepEqual(cards().map((c) => c.dataset.item), ['paper-1871', 'directory-1871', 'map-1871', 'fare-1871'], 'each thing held, in the catalogue\'s order');
assert.ok(el.text().includes('Got 10 December 2026 · H. A. Porter, 87 Clark'), 'when and where it was got');
const key = (item, words) => cards().find((c) => c.dataset.item === item).find((n) => n.tag === 'button' && n.textContent === words)[0];
key('map-1871', 'Open the Map').click();
key('directory-1871', 'Find a business').click();
await new Promise((r) => setTimeout(r, 0));
assert.deepEqual(calls.splice(0), [['select', 'map'], ['select', 'goto'], ['chip', 'business']], 'the map opens the Map; the directory, Go to on Businesses');
key('fare-1871', 'Find a car stop').click();
await new Promise((r) => setTimeout(r, 0));
assert.deepEqual(calls.splice(0), [['select', 'goto'], ['chip', 'stop']], 'the fare: Go to on Stops');
key('paper-1871', 'Read it').click();
assert.ok(el.text().includes('The project holds none of this issue’s words'), 'the 1871 paper reads honestly');
key('paper-1871', 'Read the Tribune item posted in town').click();
assert.deepEqual(calls.splice(0), [['read', tribune.id]], 'and offers the Tribune item the town holds');
key('directory-1871', 'Leave it').click();
assert.equal(store.has('directory-1871'), false, 'Leave it puts it back');
const left = el.find((n) => n.className === 'pk-left-item').map((li) => li.dataset.item);
assert.deepEqual(left, ['directory-1871'], 'and it is on Still to find again');
assert.ok(el.text().includes('Left behind.'), 'and says so');
// 1835's paper is read in its reader card; in another year it is not here.
const s35 = P.createPack({ storage: mem() });
s35.add('paper-american-1835', 'The Chicago American’s office');
assert.equal(useItem('paper-american-1835', 'read', { api: { readables: { list: [], open: () => {} } } }), false, 'not in this town: not read');
assert.equal(useItem('paper-american-1835', 'read', { api: { readables: { list: [{ id: 'american_1835_06_27' }], open: (r) => calls.push(['read', r.id]) } } }), true);
assert.deepEqual(calls.splice(0), [['read', 'american_1835_06_27']]);
const v1812 = createPackView(doc.createElement('section'), { scene: { id: '1812' } }, { store: s35 });
assert.ok(v1812.el.text().includes('Talk to people in 1812'), 'the pack explains how to get a clue without a seller');
const { journalFor } = await import('../renderers/web/js/encounter-journal.js');
const visitor = { name: 'A boatman', personId: 'test-boatman' };
const clue = { id: 'test-clue', label: 'A loop', reply: 'Pull on the end.' };
const item = { id: 'test-cord', label: 'A bit of cord', reply: 'Pull on the end.' };
journalFor('1812').record(visitor, { state: { story: true, collected: true }, clue, item,
  effects: [{ type: 'clue' }, { type: 'collect' }] });
assert.ok(v1812.el.text().includes(item.label), 'real conversation items appear in an open Pack');
assert.ok(!el.text().includes(item.label), 'another year receives no item');
const near = { name: 'A dock worker', personId: 'test-dock' };
let moved = false;
const atDocks = { scene: { id: '1812' }, api: { streetVisits: {
  list: year => year === '1812' && !moved ? [{ id: near.personId, name: near.name, metres: 4 }] : [],
  meet: (year, id, from) => { calls.push([year, id, from]); return !moved; },
} } };
v1812.refresh(atDocks);
const findKey = label => v1812.el.find(n => n.tag === 'button' && n.text().startsWith(label))[0];
assert.match(v1812.el.text(), /Ask a witness/);
findKey('Choose a witness').click();
await Promise.resolve();
const dockHand = findKey(near.name);
assert(dockHand);
moved = true;
dockHand.click();
await Promise.resolve();
assert.match(v1812.el.text(), /moved on/);
assert(!journalFor('1812').get(visitor.personId).witness);
moved = false;
findKey('Choose a witness').click();
findKey('Choose a witness').click();
await Promise.resolve();
findKey(near.name).click();
assert.deepEqual(calls.splice(0), Array(2).fill(['1812', near.personId, visitor.personId]));
assert(!journalFor('1812').get(visitor.personId).witness, 'choosing someone does not show an object');
journalFor('1812').record(near, { state: {} });
journalFor('1812').acknowledge(visitor.personId, near.personId);
assert.match(v1812.el.text(), /Bring word back/);
findKey('Return to').click();
assert.deepEqual(calls.splice(0), [['1812', visitor.personId, visitor.personId]]);
assert(!journalFor('1812').get(visitor.personId).complete);
journalFor('1812').returnTo(visitor.personId);
assert.match(v1812.el.text(), /Errand complete/);
assert(!findKey('Return to'));
assert.match(v1812.el.text(), /People met · 2/);
findKey('Meet again').click();
assert.deepEqual(calls.splice(0), [['1812', near.personId, undefined]]);
for (let i = 1; i <= 9; i++) journalFor('1812').record({ personId: 'person-' + i, name: 'Walker ' + i }, { state: {} });
assert(!v1812.el.text().includes('Walker 1'));
findKey('Show more people').click();
assert(v1812.el.text().includes('Walker 1'));
v1812.refresh({ scene: { id: '1933' } });
assert(!v1812.el.text().includes('Walker 1'));
assert.ok(!v1812.el.text().includes(item.label), 'refresh changes the active journal');
journalFor('1933').record(visitor, { state: { story: true }, clue, effects: [{ type: 'clue' }] });
assert.ok(v1812.el.text().includes(clue.label), 'the open Pack follows new clues in its current scene');
const brokenKey = 'chicago4d.encounters.v1.1904';
globalThis.localStorage.setItem(brokenKey, '{');
v1812.refresh({ scene: { id: '1904' } });
assert.ok(v1812.el.text().includes(t('pack.journal.damaged')), 'an unreadable journal is visible in Pack');
assert.equal(globalThis.localStorage.getItem(brokenKey), '{');
view.destroy(); v1812.destroy();

const { APPS, appsForScene } = await import('../renderers/web/js/apps/index.js');
for (const id of ['1812', '1893_downtown', '1933']) {
  assert.deepEqual(P.itemsOf(id), []);
  assert.deepEqual(appsForScene(id), APPS, 'clues and keepsakes make the Pack available in ' + id);
}
for (const id of ['1835', '1871', '1893', '1904']) assert.deepEqual(appsForScene(id), APPS);
const fair = P.createPack({ storage });
assert.deepEqual(fair.arrive('1893_downtown'), []);
assert(!fair.has('fare-1893'));
assert.deepEqual(fair.arrive('1893'), ['fare-1893']);
const saved = storage.getItem(P.PACK_KEY);
const downtown = P.createPack({ storage });
const downtownCtx = { scene: { id: '1893_downtown', target_date: '1893-08-01' }, navigator: { select: () => assert.fail('wrong district') } };
assert.deepEqual(downtown.arrive('1893_downtown'), []);
assert.deepEqual(downtown.held('1893_downtown'), []);
assert.equal(useItem('fare-1893', 'stops', downtownCtx), false);
const hidden = createPackView(doc.createElement('section'), downtownCtx, { store: downtown });
assert.ok(!hidden.el.text().includes(P.itemWords('fare-1893').title));
hidden.destroy();
assert.equal(storage.getItem(P.PACK_KEY), saved, 'visiting downtown preserves the entire stored Pack');
assert.deepEqual(P.createPack({ storage }).held('1893').map(h => h.id), ['fare-1893']);
assert.equal(downtown.drop('fare-1893'), true);
assert.deepEqual(downtown.arrive('1893_downtown'), [], 'downtown cannot replace a spent fair fare');
const app = APPS.find((a) => a.id === 'pack');
assert.deepEqual([app.label, app.code, app.order], ['Pack', 'SCR 47 · PACK', 47]);
assert.equal(typeof (await app.load()).mount, 'function', 'loaded the first time it opens');
console.log('PACK PASS — every item rests on a held record, taken only beside its seller or sheet, each Use does what it says');
