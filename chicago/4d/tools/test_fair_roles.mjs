// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import peopleApp from '../renderers/web/js/apps/people.js';
import { roles, roleNote } from '../renderers/web/js/fair-roles.js';
import { createFairRoleCards } from '../renderers/web/js/fair-role-cards.js';
import { extraId } from '../renderers/web/js/stand-ins.js';
import { fairCard } from '../renderers/web/js/fair-cards-1893.js';

const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,next){
  if (s === 'three') return { url: '${three}', shortCircuit:true };
  return next(s,c);
}`), import.meta.url);
const { createFairPeople } = await import('../renderers/web/js/fair-people-1893.js');
const { createFairPeople1933 } = await import('../renderers/web/js/fair-people-1933.js');
const load = async path => JSON.parse(await readFile(new URL('../data/' + path + '.json', import.meta.url), 'utf8'));
const clock = { day: '1893-10-09', hour: 14.5 };
assert.equal(peopleApp.when({ scene: { id: '1904' } }), false);
assert.equal(peopleApp.when({ hasPeople: true, scene: { id: '1904' } }), true);
for (const id of ['1893', '1893_downtown', '1933']) {
  const scene = await load('scenes/' + id);
  assert.ok(peopleApp.when({ scene, hasPeople: false }));
  const rows = roles[id];
  assert.ok(rows.length >= 4);
  assert.equal(new Set(rows.map(r => r.key)).size, rows.length);
  for (const row of rows) {
    assert.ok(scene.anchors.some(a => a.id === row.anchor), row.anchor);
    const source = await load('sources/' + row.source);
    assert.equal(source.id, row.source);
    assert.equal(new URL(row.url).protocol, 'https:');
    assert.ok(row.cite && row.title && row.question && row.answer && row.view);
    assert.ok(!row.person && !row.name);
  }
  if (id === '1893_downtown') continue;
  const { people } = id === '1893' ? createFairPeople(() => 14) : createFairPeople1933(() => 14, undefined, () => 2);
  const cards = createFairRoleCards(id, people);
  assert.ok(people.length);
  for (const p of people) {
    const card = cards.fairCard(extraId(p.person, p.asset_id), clock);
    assert.ok(card, p.person + ' ' + p.role);
    assert.equal(card.fallbackBasis, roleNote);
    assert.equal(card.title, rows.find(r => r.key === p.role).title);
    assert.equal(cards.fairCard(p.person, clock), null);
    assert.equal(cards.fairCard(p.asset_id, clock), null);
  }
  const guard = 'extra:m:fair1893-guard-17';
  assert.deepEqual(cards.fairCard(guard, clock), id === '1893' ? fairCard(guard, clock) : null);
  assert.equal(cards.fairCard('extra:f:other', clock), null);
  console.log(id, people.length, 'actors checked');
}
console.log('Fair roles, sources and anchors PASS');
