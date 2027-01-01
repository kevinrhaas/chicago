#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { createJournal, destinationFor, nextStep, contactsFor, exchangesFor, errandStage } from '../renderers/web/js/encounter-journal.js';
import { nearbyWitnesses, speakerContext, turnPlayer } from '../renderers/web/js/encounter.js';
import { dialogueTurn } from '../renderers/web/js/encounter-dialogue.js';
import { MARKS } from '../renderers/web/js/encounter-repertoire.js';
import { OFFER_MARKS } from '../renderers/web/js/human-offer.js';

const storage = new Map();
const provider = () => ({ getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) });
const open = (s = '1893') => createJournal(s, provider);
const people = ['visitor-1', 'visitor-2', 'child'].map((id, i) => speakerContext({
  thing: { name: 'Passerby ' + i, actor: { extraId: 'extra:' + ['m', 'f', 'mc'][i] + ':' + id,
    person: { age: i === 2 ? 3 : 28 } } }, scene: '1893',
}));
const [a, b, toddler] = people;
assert.equal(a.sex, 'm');
assert.equal(toddler.child, true);
assert.equal(toddler.age, 3);
const childCard = fields => speakerContext({ thing: { personId: 'sam', actor: { person: { age: 0 } } },
  scene: '1835', model: { id: 'sam', ...fields } });
const infant = childCard({ facts: [{ label: 'Age in 1835', value: '1 year' }] });
assert.equal(infant.age, 1);
assert.equal(infant.child, true);
assert.equal(dialogueTurn(infant, null, 'greet').text, 'Ah!');
const broad = childCard({ age: 0, ageSpan: 9 });
assert.equal(broad.age, null);
assert.equal(broad.child, true);
assert.equal(dialogueTurn(broad, null, 'greet').young, false);
const little = childCard({ age: 0, ageSpan: 4 });
assert.equal(little.age, null);
assert.equal(dialogueTurn(little, null, 'greet').young, true);
// A borrowed costume can't identify either an under-five on an older rig
// or a school-age band on the smallest rig. The shortlist and Talk agree.
const children = ['young', 'older', 'band'].map((id, i) => ({ id, name: id, metres: i + 1,
  actor: { instance: { appearance: { asset_id: i ? 'child_toddler_1812' : 'potawatomi_boy_1812' } } } }));
const witnesses = await nearbyWitnesses({ scene: '1812', contacts: children, row: { id: 'source' },
  lib: { tellers: { young: 'child/m/c/a4', older: 'child/m/c/a9', band: 'child/f/c/a4' } },
  loadModel: id => id === 'band' ? { id, age: 0, ageSpan: 9 } : null });
assert.deepEqual(witnesses.map(p => p.id), ['older', 'band']);
assert.notEqual(dialogueTurn(little, null, 'greet').text, 'Ah!');
const adult = childCard({ age: 20, ageSpan: 9 });
assert.equal(adult.age, 20, 'adult bands retain their voice register');
assert.equal(adult.child, false);
assert.doesNotMatch(dialogueTurn(adult, null, 'age').text, /20/, 'the band is not a spoken age');
assert.deepEqual(Object.keys(MARKS).sort(), [...OFFER_MARKS].sort());
let book = open(), count = 0;
const off = book.subscribe(() => count++);
function turn(who, input) {
  const errand = book.get(who.personId);
  const reply = dialogueTurn({ ...who, errand }, errand?.state, input);
  book.record(who, reply);
  return reply;
}
const secret = 'personal words not meant to be saved';
const oldWindow = open();
const lateGreeting = dialogueTurn(a, oldWindow.get(a.personId)?.state, 'greet');
turn(a, secret);
assert(!JSON.stringify([...storage.values()]).includes(secret));
assert.equal(turn(a, 'collect').gesture, 'refuse');
turn(a, 'story');
turn(a, 'help');
off();
assert.equal(count, 4);
assert.match(nextStep(book.get(a.personId)), /take/i);
const callers = [{ id: a.personId, name: 'Original speaker', metres: 1 },
  { id: b.personId, name: 'Neighbour', metres: 6 }, { id: b.personId, name: 'Neighbour', metres: 3 },
  { id: 'other', name: 'Neighbour', metres: 2 }, { id: 'distant', name: 'Out of reach', metres: 8.01 },
  { id: 'gone', name: 'Gone', metres: NaN }, { id: toddler.personId, young: true, name: 'Child', metres: 1 }];
const before = book.get(a.personId);
assert.equal(errandStage(before).step, 1);
assert.deepEqual(contactsFor(before, callers), [callers[0]]);
assert.deepEqual(contactsFor(before, callers, a.personId), []);
assert.equal(turn(a, 'collect').effects[0].type, 'collect');
const carrying = book.get(a.personId);
assert.equal(errandStage(carrying).step, 2);
assert.deepEqual(contactsFor(carrying, callers), [callers[3], callers[2]]);
assert.deepEqual(contactsFor(carrying, callers, 'other'), [callers[2]]);
assert.deepEqual(exchangesFor([carrying], a.personId), []);
assert.deepEqual(exchangesFor([carrying], b.personId), [carrying]);
assert(!book.get(a.personId).witness);
const item = book.get(a.personId).item;
assert(item.thanks);
assert.equal(count, 4);
assert.equal(open('1893_downtown').people().length, 0);
book = open();
assert.deepEqual(book.get(a.personId).item, item);
assert.deepEqual(turn(a, 'collect').effects, []);
assert.equal(book.acknowledge(a.personId, a.personId), null);
assert.equal(book.acknowledge(a.personId, b.personId), null);
assert.equal(book.returnTo(a.personId), null);
turn(toddler, 'greet');
assert.equal(book.acknowledge(a.personId, toddler.personId), null);
turn(b, 'greet');
assert.equal(book.acknowledge(a.personId, b.personId).witness.name, b.name);
assert.equal(book.acknowledge(a.personId, b.personId), null);
book = open();
assert(nextStep(book.get(a.personId)).includes(a.name));
const delivery = book.get(a.personId);
assert.equal(errandStage(delivery).step, 3);
assert.deepEqual(contactsFor(delivery, callers), [callers[0]]);
assert.deepEqual(exchangesFor([delivery], b.personId), []);
const other = { ...carrying, id: 'other' };
assert.deepEqual(exchangesFor([delivery, other], a.personId), [delivery, other]);
assert.deepEqual(exchangesFor([delivery, other], a.personId, 'other'), [other, delivery]);
assert(book.returnTo(a.personId).complete);
assert.equal(book.returnTo(a.personId), null);
assert.equal(turn(a, 'help').effects.length, 0);
assert.equal(open().get(a.personId).complete, true);
// A tab reading an older turn may write after the other window has finished
// the errand. Reloading must retain the item, the witness and everyone else.
const beforeGreeting = structuredClone(book.get(a.personId));
oldWindow.record(a, lateGreeting);
book = open();
assert.equal(book.people().length, 3);
assert.equal(book.error, null);
const completed = book.get(a.personId);
assert(completed.state.story && completed.state.clue && completed.state.collected && completed.complete);
assert.deepEqual(completed.item, item);
assert.equal(errandStage(completed).step, 4);
assert.deepEqual(contactsFor(completed, callers), []);
assert.deepEqual(exchangesFor([completed], b.personId), []);
assert.deepEqual(completed, beforeGreeting, 'a late greeting does not roll back a visit');
assert.equal(completed.witness.id, b.personId);
assert.equal(lateGreeting.state.collected, false, 'the original turn remains immutable');
assert.equal(book.record(b, lateGreeting), null, 'wrong speaker');
assert.equal(open('1893_downtown').record(a, lateGreeting), null, 'wrong district');
// Two tabs can start the same turn. A delayed greeting must not interrupt
// a story already in progress, even when both turns have the same number.
const interrupted = open('1904');
const artist = { scene: '1904', personId: 'speaker', name: 'Neighbour' };
const arrival = dialogueTurn(artist, null, 'greet');
const tale = { ...arrival.state, story: true, last: 'story', tale: 'second', next: 1, answered: ['ask:trade'] };
interrupted.record(artist, { ...arrival, state: tale });
open('1904').record(artist, arrival);
assert.deepEqual(open('1904').get(artist.personId).state, tale);
// A small child showing a pebble is not issuing a clue. Losing metadata
// on the next visit must not create a collectible or unlock witness work.
turn(toddler, 'story');
assert.equal(turn(toddler, 'help').state.clue, false);
const noAge = { ...toddler, age: undefined };
book = open();
assert(turn(noAge, 'greet').young);
assert.deepEqual(turn(noAge, 'collect').effects, []);
assert.equal(open().people().length, 3);
const orphan = dialogueTurn(b, { ...book.get(b.personId).state, story: true, clue: true }, 'collect');
assert.equal(orphan.effects[0].type, 'collect');
assert.equal(book.record(b, orphan).item, undefined, 'a delayed collection cannot orphan an item');
assert.equal(open().get(b.personId).state.collected, false);
const [key, raw] = [...storage][0];
const corrupt = JSON.parse(raw);
corrupt.people[0].witness.id = a.personId;
for (const broken of ['{', JSON.stringify(corrupt), raw.replace('"1893"', '"1904"')]) {
  storage.set(key, broken);
  book = open();
  assert.equal(book.people().length, 0);
  assert.equal(book.error, 'damaged');
  turn(b, 'greet');
  assert.equal(storage.get(key), broken);
}
book = createJournal('1893', () => { throw Error('Private mode'); });
turn(b, 'story');
assert.equal(book.error, 'storage');
assert(book.get(b.personId).state.story);
const here = { e: 10, n: 8 };
const scene = { roam_starts: { ids: ['one', 'two'] }, anchors: [
  { id: 'one', label: 'Nearby', local_e: 12, local_n: 13 },
  { id: 'hidden', label: 'Hidden', local_e: 23, local_n: 8 },
  { id: 'two', label: 'Pier', local_e: 30, local_n: 8 },
] };
const trek = { id: 'lake', start: { label: 'Start', at: [80, 2] },
  goals: [{ id: 'g1', label: 'The bank', at: [2, 5], how: 'Take the first street.' }] };
const treks = { list: [trek], state: { id: 'lake', phase: 'getting-there' } };
assert.equal(destinationFor(null, scene, here).id, 'two');
assert.equal(destinationFor(treks, scene, here).label, 'Start');
treks.state = { id: 'lake', goal: 'g1' };
assert.equal(destinationFor(treks, scene, here).how, trek.goals[0].how);
assert.equal(destinationFor(treks, scene, here).trek, true);
const carry = { id: 'activity:3', label: 'Carry goods' };
const worker = { ...a, orders: [carry] };
assert.deepEqual(dialogueTurn(worker, null, 'Can you carry this box for me?').order, carry);
assert.equal(dialogueTurn(worker, null, 'Fetch me a pail of water').gesture, 'refuse');
assert.equal(dialogueTurn(worker, null, 'Please do not carry goods.').order, undefined);
assert.equal(dialogueTurn(worker, null, 'What do you do for work?').intent, 'work');
assert.equal(dialogueTurn({ ...toddler, orders: [carry] }, null, 'Carry goods').order, undefined);
const pending = [], events = [];
const player = turnPlayer(null, { stop() {}, speak(id, lines, opts) {
  return new Promise(ok => pending.push({ opts, ok }));
} }, a);
const line = dialogueTurn(a, null, 'talk');
const first = player.play(line, x => events.push(x));
const second = player.play(line, x => events.push(x));
pending[0].opts.onStart({ text: 'stale' });
pending[0].opts.onEnd();
pending[0].ok(false);
pending[1].opts.onStart({ text: line.text, duration: 1 });
player.end();
pending[1].opts.onEnd();
pending[1].ok(true);
await Promise.all([first, second]);
assert.deepEqual(events, ['waiting', 'waiting', 'speaking']);
await turnPlayer(null, null, a).play(line, x => events.push(x));
assert.equal(events.at(-1), 'caption');
console.log('PASS encounter journal, ten props, returns, reload, privacy, guide and interruption');
