// Run after compile_pictures.py and compile_jaunts.py. This is a catalogue
// and navigation check. Hosted media and physical input still need a live visit.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ROUTE_YEARS } from '../renderers/web/js/teacher-route.js';
import { DESTINATIONS } from '../renderers/web/js/apps/jump-view.js';
import { DEFAULT_AGES, showReadingOptions, createReadingChoice } from '../renderers/web/js/reading-level.js';
import { listTellings } from '../renderers/web/js/jaunt-menu.js';
import { sourceRows, matchingRows } from '../renderers/web/js/source-browser.js';
import { highlights, comparisons, studyPair } from '../renderers/web/js/visit-guide.js';
import { supportsDeviceReading } from '../renderers/web/js/narration.js';
import { scenePresentation } from '../renderers/web/js/scene-presentation.js';
import { current } from '../renderers/web/js/jaunt-language.js';
const file = p => new URL('../data/' + p + '.json', import.meta.url);
const read = p => JSON.parse(readFileSync(file(p), 'utf8'));
const scenes = ['1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933'];
assert.deepEqual(ROUTE_YEARS, scenes);
assert.deepEqual(DESTINATIONS.map(r => String(r.year)), scenes.filter(s => !s.includes('_')));
assert.deepEqual(DEFAULT_AGES, ['18+']);
const choice = createReadingChoice({ storage: null, fallback: DEFAULT_AGES });
assert.equal(showReadingOptions(choice), false);
const columns = ['Scene', 'Roam starts', 'Jaunts', 'Adult editions', 'Narrated', 'Music', 'Treks', 'Image associations', 'References'];
console.log(columns.join(','));
for (const scene of scenes) {
  const config = read('scenes/' + scene);
  assert.equal(new Set(highlights[scene]).size, 3);
  for (const id of highlights[scene]) assert.ok(config.anchors.some(a => a.id === id), scene + ': missing highlight ' + id);
  if (comparisons[scene]) {
    const pair = studyPair(read('pictures/' + scene), scene);
    assert.deepEqual(pair.map(r => r.id), comparisons[scene].slice(1));
    assert.ok(pair.every(r => r.url?.startsWith('https://')) && pair[0].held?.t);
  }
  if (!['1835', '1904'].includes(scene)) {
    const cards = scenePresentation(scene).entries;
    assert.equal(cards.filter(r => r.kind === 'fact' && r.source_ids?.length && r.locator).length, 2);
  }
  const starts = config.roam_starts;
  assert.ok(starts.ids.includes(starts.default), scene + ': missing default start');
  for (const id of starts.ids) assert.ok(config.anchors.some(a => a.id === id), scene + ': invalid start ' + id);
  const base = 'sidecars/' + scene + '/jaunts/';
  const rows = read(base + 'catalog').jaunts.filter(j => j.availability === 'available');
  const tours = listTellings(rows, { bands: DEFAULT_AGES });
  assert.equal(tours.length, new Set(rows.map(r => r.version_of || r.id)).size, scene + ': one edition per tour');
  for (const row of tours) {
    const key = scene + '/' + row.id;
    const id = row.version_of || row.id;
    const adult = rows.find(r => r.audience === 'adults' && (r.version_of || r.id) === id);
    assert.equal(row.id, adult?.id ?? id, key);
    assert.equal(row.grade_band, '6-8', key + ': check language level');
    const doc = read(base + row.id);
    assert.ok(doc.citations?.length && doc.stops.length === row.stop_count, key);
    const { passages } = read(base + 'es/' + row.id);
    const localized = await current(doc, passages);
    assert.ok(localized.title && localized.opening && doc.stops.every(stop => localized['stop ' + stop.id]), key + ': missing Spanish');
    assert.equal(Object.keys(localized).length, Object.keys(passages).length, key + ': stale translation');
    assert.ok(row.music, key + ': missing music');
    if (comparisons[scene]) assert.ok(supportsDeviceReading(doc), key + ': missing device reading');
    else if (adult) assert.ok(row.narrated, key + ': missing narration');
  }
  const treks = existsSync(file('treks/' + scene)) ? read('treks/' + scene).treks : [];
  assert.ok(tours.length, scene + ': no Jaunts');
  assert.ok(treks.length, scene + ': no Treks');
  const images = sourceRows(read('pictures/' + scene));
  const held = images.filter(r => r.thumb);
  assert.ok(held.length && held.every(r => r.credit && r.place), scene + ': missing display credit or label');
  assert.ok(matchingRows(images, held[0].place, 'images').includes(held[0]), scene + ': search');
  console.log([scene, starts.ids.length, tours.length, tours.filter(r => r.audience === 'adults').length,
    tours.filter(r => r.narrated).length, tours.filter(r => r.music).length, treks.length,
    held.length, images.length - held.length].join(','));
}
