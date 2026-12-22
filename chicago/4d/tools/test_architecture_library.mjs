// node --test tools/test_architecture_library.mjs
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateEarlyPlan } from '../interiors/lib/early.mjs';
import { catalog, matches, otherCollections, referenceUrl } from '../renderers/web/architecture/library.js';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const kit = read('interiors/furniture/models.json');
const plans = JSON.parse(gunzipSync(readFileSync(new URL('../renderers/web/architecture/rooms.json.gz', import.meta.url))));
const sheet = read('renderers/web/architecture/pieces.json');
const data = {
  houses: [{ id: 'kimball_house_1801_prairie', name: '1801 Prairie Avenue', year: '1904',
    aka: ['Kimball'], kits: ['K06'], parts: { K06: ['sash_round'] } },
    { id: 'green_tree_tavern', name: 'Green Tree Tavern', year: '1835', grade: 'attested',
      aka: read('data/sidecars/1835/green_tree_tavern.json').aka, kits: [], parts: {} }],
  kits: [{ code: 'K06', name: 'Windows', collections: [
    { key: 'variants', items: [{ id: 'sash_round', params: [['width', 1]] }] },
  ] }],
};
const rows = catalog(data, kit, plans, sheet);
const search = (section, query, saved) => matches(rows, section, new URLSearchParams(query), saved);

test('every furniture model has a unique detail link and a contact sheet tile', () => {
  assert.equal(new Set(rows.map(r => r.path)).size, rows.length);
  assert.deepEqual([...sheet].sort(), Object.keys(kit.models).sort(), 'regenerate with tools/architecture_thumbs.mjs');
  assert.equal(search('furniture', '').length, sheet.length);
});

test('the room index covers the walkable shells and landmarks and links to existing models', () => {
  const records = [...read('interiors/landmarks/1871.json').landmarks, ...read('interiors/shells/1904.json').houses];
  for (const year of [1812, 1835]) {
    const library = read(`interiors/library/rooms-${year}.json`);
    for (const building of read(`interiors/exteriors/${year}.json`).buildings) {
      const result = generateEarlyPlan(building, library);
      if (!result.ok && result.drawn) continue;
      assert.ok(result.ok, building.id);
      if (!read(`data/sidecars/${year}/${building.id}.json`).asset) continue;
      records.push(building);
      assert.equal(plans[building.id]?.rooms.length, result.plan.rooms.length, building.id);
      assert.equal(Number(plans[building.id].year), year);
    }
  }
  assert.deepEqual(Object.keys(plans).sort(), records.map(r => r.id).sort(), 'regenerate with tools/architecture_rooms.mjs');
  for (const plan of Object.values(plans)) {
    assert.ok(plan.rooms.length);
    for (const room of plan.rooms) {
      assert.ok(room.polygon.length >= 3);
      for (const [id, count] of Object.entries(room.pieces)) {
        assert.ok(kit.models[id] && count > 0, id);
      }
    }
  }
});

test('search combines a building, room and object and works in both directions', () => {
  const id = 'kimball_house_1801_prairie';
  const sofa = search('furniture', { house: id, room: 'parlor', q: 'sofa' })[0];
  assert.ok(sofa.places[id].includes('parlor'));
  assert.ok(plans[id].rooms.some(r => r.kind === 'parlor' && r.pieces[sofa.id]));
  assert.equal(search('interiors', { q: '1801', room: 'parlor' })[0].id, id);
  assert.deepEqual(search('saved', {q:'sofa'}, new Set([sofa.path])), [sofa]);
  assert.ok(search('furniture', { year: '1871', source: 'Art Institute of Chicago', q: 'Meeks chair' }).length);
});

test('kit, component and address search survive an unavailable furniture catalogue', () => {
  const architecture = catalog(data, null, {}, []);
  const lookup = (section, q) => matches(architecture, section, new URLSearchParams(q)).map(r => r.path);
  assert.deepEqual(lookup('houses', 'kit=K06&year=1904&q=kimball+sash+round'), ['house/kimball_house_1801_prairie']);
  assert.deepEqual(lookup('parts', 'q=windows+round'), ['kit/K06/sash_round']);
  assert.deepEqual(lookup('houses', 'q=missing'), []);
});

test('museum references link to the original collection and drawings stay labelled', () => {
  for (const r of search('furniture', '')) {
    const source = r.spec.glb?.source;
    const url = referenceUrl(source);
    if (!source || source.startsWith('reconstructed:')) assert.equal(url, null);
    else assert.equal(new URL(url).protocol, 'https:');
  }
  assert.equal(referenceUrl('met:2004'), 'https://www.metmuseum.org/art/collection/search/2004');
  assert.equal(referenceUrl('aic:36520'), 'https://www.artic.edu/artworks/36520');
});

test('each scene year has detailed furniture and comparison links keep the same kind', () => {
  for (const year of ['1812', '1835', '1871', '1893', '1904', '1933']) {
    const found = search('furniture', { year });
    assert.ok(found.length > 0, year);
    assert.ok(found.every(r => r.spec.glb && r.year === year));
  }
  const chair = search('furniture', { year: '1933', q: 'tubular steel chair' })[0];
  const related = otherCollections(rows, chair);
  assert.ok(related.some(r => r.year === '1893' && r.aliases.includes('chair')));
  assert.ok(related.every(r => r.year !== chair.year && r.aliases.some(k => chair.aliases.includes(k))));
  assert.deepEqual(related.map(r => r.year), related.map(r => r.year).sort());
  assert.equal(search('furniture', { year: '1812', q: 'met 2004' })[0].name, 'Chest of drawers');
});

test('the modern studies are searchable by object name, with no invented room links', () => {
  for (const q of ['console radio', 'electric refrigerator', 'soda fountain stool']) {
    const [r] = search('furniture', { year: '1933', q });
    assert.equal(r.name.toLowerCase(), q);
    assert.equal(r.source, 'AI drawing');
    assert.deepEqual(r.places, {});
  }
});

test('early buildings, room types and detailed furniture can be found by historic name', () => {
  const tavern = { year: '1835', q: 'Green Tree House' };
  assert.equal(search('houses', tavern)[0].h.id, 'green_tree_tavern');
  assert.deepEqual(search('interiors', { ...tavern, grade: 'attested', room: 'bar_room' }).map(r => r.id), ['green_tree_tavern']);
  const [bench] = search('furniture', { ...tavern, q: 'Green Tree House bench', room: 'bar_room' });
  assert.ok(bench.spec.glb);
  assert.ok(bench.places.green_tree_tavern.includes('bar_room'));
  const [house] = search('interiors', { year: '1812', q: 'Point du Sable', room: 'cabin_room' });
  assert.equal(house.id, 'kinzie_house_1812');
  assert.ok(search('furniture', { house: house.id, year: '1812', room: 'cabin_room' }).length);
  assert.equal(search('interiors', { year: '1933' }).length, 0);
});
