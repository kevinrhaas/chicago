#!/usr/bin/env node
// test_scene_persons_table.mjs — T-3873: a scene with its own persons table fetches that table alone.
//
// The main persons table (assets/humans/web/hm08_variation_persons.json) is 1812's and 1904's people
// and was 0.26 MB on the wire of every 1835 first visit, which draws none of them. Now a SCENE_PERSONS
// scene's own table also carries the scene's other people (tools/human_variation_kit.py), and
// humans.js `variation()` fetches only it. This holds both halves:
//   1. every row the main table files under an own-table scene is in that scene's table, the same
//      row, so nobody drawn there loses their face, age, looks or dress;
//   2. the store fetches the main table in a scene without its own table, never in one with it,
//      and falls back to it only when the scene's own table cannot be read.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createGeometryShare, variedCopiesOf, forgetVariedCopies } from '../renderers/web/js/human-shared-geometry.js';

const here = new URL('../', import.meta.url);
const read = async (p) => JSON.parse(await fs.readFile(new URL(p, here), 'utf8'));
const humans = await fs.readFile(new URL('renderers/web/js/humans.js', here), 'utf8');
const SCENE_PERSONS = JSON.parse(humans.match(/export const SCENE_PERSONS = Object\.freeze\((\[[^\]]*\])\)/)[1].replaceAll("'", '"'));
assert.ok(SCENE_PERSONS.includes('1835'), 'the 1835 town keeps its own table');

// 1. The tables.
const main = (await read('assets/humans/web/hm08_variation_persons.json')).persons;
for (const scene of SCENE_PERSONS) {
  const own = (await read(`assets/humans/web/hm08_variation_persons_${scene}.json`)).persons;
  const filed = Object.entries(main).filter(([, r]) => String(r.scene) === scene);
  assert.ok(filed.length > 0, `${scene}: the main table files some of its people (the test would prove nothing otherwise)`);
  for (const [id, row] of filed) assert.deepEqual(own[id], row, `${scene}/${id}: the scene's own table carries the main table's row`);
  for (const [id, row] of Object.entries(own)) {
    if (row.scene != null) assert.equal(String(row.scene), scene, `${scene}/${id}: only the scene's own people`);
    if (main[id]) assert.deepEqual(row, main[id], `${scene}/${id}: a copied row is the main table's row`);
  }
  console.log(`ok ${scene}: its own table carries all ${filed.length} of the scene's main-table rows beside its ${Object.keys(own).length - filed.length} townspeople`);
}

// 2. The store, its fetches stubbed.
const begin = humans.indexOf('export function createHumanAssets(');
const end = humans.indexOf('/** Hit proxy:', begin);
const code = humans.slice(begin, end).replace(/^export /gm, '');
const deps = {
  SCENE_PERSONS, THREE: {}, GLTFLoader: class {}, registerKTX2: (l) => l, globalThis: {},
  loadVariationKit: async () => ({ kit: true }),
  createGeometryShare, variedCopiesOf, forgetVariedCopies,
};
const make = new Function(...Object.keys(deps), `${code}\nreturn createHumanAssets;`)(...Object.values(deps));
const tables = {
  'hm08_variation_persons.json': { persons: { adams_george: { scene: '1812' }, cook_thomas: { scene: '1835' } } },
  'hm08_variation_persons_1835.json': { looks_basis: 'b', persons: { cook_thomas: { scene: '1835' }, a_townsman: { looks: {} } } },
};
async function fetched(sceneId, { failOwn = false } = {}) {
  const asked = [];
  const store = make({
    assetBase: new URL('https://fixture.invalid/assets/'), sceneId, loader: {},
    fetchImpl: async (href) => {
      const name = String(href).split('/').pop();
      asked.push(name);
      const doc = failOwn && name !== 'hm08_variation_persons.json' ? null : tables[name];
      return doc ? { ok: true, json: async () => structuredClone(doc) } : { ok: false };
    },
  });
  const v = await store.variation();
  assert.equal(await store.variation(), v, 'fetched once');
  return { asked, persons: v.persons };
}
{
  const { asked, persons } = await fetched('1835');
  assert.deepEqual(asked, ['hm08_variation_persons_1835.json'], '1835 fetches its own table alone');
  assert.ok(persons.cook_thomas && persons.a_townsman && !persons.adams_george, '1835 holds its own people and no other year\'s');
  assert.equal(persons.a_townsman.looks.basis, 'b', 'a townsman takes the table\'s looks basis');
}
{
  const { asked, persons } = await fetched('1904');
  assert.deepEqual(asked, ['hm08_variation_persons.json'], 'a year without its own table fetches the main one');
  assert.ok(persons.adams_george);
}
{
  const { asked, persons } = await fetched('1835', { failOwn: true });
  assert.deepEqual(asked, ['hm08_variation_persons_1835.json', 'hm08_variation_persons.json'], 'the main table comes only when the own table fails');
  assert.ok(persons.cook_thomas, 'and still carries the scene\'s named people');
}
console.log('ok: a scene with its own persons table fetches it alone, the main table only in its place when it fails, and every other year the main table as before');
