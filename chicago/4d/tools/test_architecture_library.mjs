// node --test tools/test_architecture_library.mjs
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog, matches } from '../renderers/web/architecture/library.js';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const kit = read('interiors/furniture/models.json');
const plans = JSON.parse(gunzipSync(readFileSync(new URL('../renderers/web/architecture/rooms.json.gz', import.meta.url))));
const sheet = read('renderers/web/architecture/pieces.json');
const data = {
  houses: [{ id: 'kimball_house_1801_prairie', name: '1801 Prairie Avenue', year: '1904',
    aka: ['Kimball'], kits: ['K06'], parts: { K06: ['sash_round'] } }],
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
