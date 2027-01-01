#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Run with node tools/test_encounter_requests.mjs. No browser or microphone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encounterRequest, safeTalkInput } from '../renderers/web/js/encounter-requests.js';
import { dialogueTurn } from '../renderers/web/js/encounter-dialogue.js';
import { MARKS, STREETS } from '../renderers/web/js/encounter-repertoire.js';
import { createJournal, exchangesFor } from '../renderers/web/js/encounter-journal.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
const lib = read('tales/1835.json'), scene = read('scenes/1835.json');
const places = scene.anchors.filter(a => scene.roam_starts.ids.includes(a.id))
  .map(a => ({ id: a.id, label: a.short || a.label, e: a.local_e, n: a.local_n }));
const carry = { id: 'activity:crate', label: 'Carry goods' };
const speaker = { scene: '1835', personId: 'fullerton_alexander', role: 'lawyer',
  name: 'Alexander N. Fullerton', lib, places, orders: [carry],
  here: { e: 0, n: 0 }, destination: places[0] };
const friend = { scene: '1835', personId: 'extra:m:someone', name: 'A fellow traveler', age: 31 };
const memory = new Map();
const journal = createJournal(speaker.scene, () => ({ getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value) }));
function talk(who, input) {
  who.previous = dialogueTurn(who, who.errand?.state, input);
  who.errand = journal.record(who, who.previous);
  return who.previous;
}
function route(who, text, rows = exchangesFor(journal.people(), who.personId)) {
  return encounterRequest(text, who, rows);
}
function ask(who, text, input) {
  const answer = route(who, text);
  assert.deepEqual(answer, { kind: 'ask', input }, text);
  return dialogueTurn(who, who.errand?.state, answer.input);
}
function blocked(who, text, rows) {
  const result = route(who, text, rows);
  assert.equal(result?.kind, 'blocked', text);
  assert.ok(result.reason, text);
}

talk(speaker, 'greet');
assert.equal(route(speaker, 'Can I see it again?'), null, 'No object mentioned in this conversation');
for (const q of ['May I have the folded paper?', 'Who can help me?', 'What should I do next?']) {
  assert.deepEqual(ask(speaker, q, 'purpose').effects, []);
}
assert.equal(ask(speaker, 'What was the clue again?', 'inspect').state.clue, false);
talk(speaker, ask(speaker, 'Tell me your story.', 'story').intent);
assert.equal(speaker.errand.state.story, true);
if (speaker.errand.state.next) assert.equal(ask(speaker, 'Tell me more.', 'more').intent, 'more');
assert.equal(ask(speaker, 'May I take the paper?', 'purpose').state.collected, false);
for (const q of ['Can you help me?', 'Could you help me with this mission?', 'Do you have any errands for me?',
  'Give me a clue.', 'Please lend me a hand.', 'How can I help you?', 'I need your help.']) {
  assert.equal(ask(speaker, q, 'help').effects[0]?.type, 'clue', q);
}
talk(speaker, 'help');
assert.equal(speaker.errand.state.mark, 'paper');
assert.equal(ask(speaker, 'Please remind me of the clue.', 'inspect').delivery, 'whisper');
for (const q of ['Can I see it again?', 'May I take another look at this?', 'Could you please show me that again?']) {
  const reminder = ask(speaker, q, 'inspect');
  assert.equal(reminder.text, speaker.previous.text, q);
  assert.deepEqual(reminder.effects, []);
}
assert.deepEqual(ask(speaker, 'What do I do with it?', 'purpose').effects, []);
const waiting = { ...speaker, previous: { intent: 'request', order: carry } };
blocked(waiting, 'Take it.');
for (const q of ['Yes', 'Accept', 'Start now', 'Do it']) {
  assert.equal(route(waiting, q), null);
  assert.deepEqual(dialogueTurn(waiting, waiting.errand.state, safeTalkInput(q, waiting)).effects, []);
}
blocked(speaker, 'I’ll take the calling card.');
blocked(speaker, 'Could you take it?');
blocked(speaker, 'Could you collect?');
blocked(speaker, 'Will you take?');
assert.deepEqual(ask(speaker, 'Show me the folded paper.', 'inspect').effects, []);
for (const q of ['May I have the folded paper?', 'Can I take the paper?', 'Take it.',
  'Please, could you hand me that folded paper?', 'I’ll carry it, thank you!']) {
  assert.equal(ask(speaker, q, 'collect').effects[0]?.type, 'collect', q);
}
assert.equal(speaker.errand.item, undefined, 'A preview must not collect the object');
talk(speaker, 'collect');
assert.equal(journal.get(speaker.personId).item.label, 'Folded paper');
for (const q of ['Why?', 'Why does that matter?', 'Why is it important to you?', 'Why do you care?']) {
  const reason = ask(speaker, q, 'interest');
  assert.equal(reason.text, MARKS.paper.interest);
  assert.deepEqual(reason.effects, []);
}
assert.equal(route({ ...speaker, previous: null }, 'Why does that matter?'), null);
assert.equal(route({ ...speaker, previous: { intent: 'improv' } }, 'Why does that matter?'), null);
assert.deepEqual(ask(speaker, 'What should I do with the folded paper now?', 'purpose').effects, []);
assert.deepEqual(ask(speaker, 'What can I do with it next?', 'purpose').effects, []);
assert.equal(route({ ...speaker, previous: null }, 'Can I see it again?'), null);
assert.equal(route(waiting, 'Can I see it again?'), null);
assert.deepEqual(ask(speaker, 'Take it.', 'purpose').effects, []);
for (const q of ['Who can help me with this?', 'Who should I show it to?', 'Who can help me with the folded paper?',
  'Who should I show this folded paper to next?', 'Who can help me with my errand?', 'Find me a witness.']) {
  assert.deepEqual(route(speaker, q), { kind: 'witness' }, q);
}
blocked(speaker, 'Who can help me with the ticket?');
blocked(speaker, 'Show the paper.');
blocked(speaker, 'I brought word back.');
blocked(speaker, 'I heard back from Sheldon.');
blocked(speaker, 'Here’s the folded paper.');
// exchangesFor omits the owner's own paper, so the only *eligible* paper
// may be someone else's. Do not silently hand it over while asking about
// what Fullerton has just given us.
const asa = source('paper', 'rc_sheldon_asa', 'Asa Sheldon');
for (const q of ['What do you think of this folded paper?', 'Will you look at it?',
  'Show the paper.', 'Here’s my paper.', 'Look at this paper from Fullerton.']) blocked(speaker, q, [asa]);
assert.deepEqual(route(speaker, 'Show the paper from Asa.', [asa]), { kind: 'exchange', id: asa.id });
const otherPaper = source('paper', 'other-fullerton', 'John Fullerton');
blocked(speaker, 'Show the paper from Fullerton.', [otherPaper]);
assert.deepEqual(route(speaker, 'Show the paper from John Fullerton.', [otherPaper]),
  { kind: 'exchange', id: otherPaper.id });

talk(friend, 'greet');
const show = { kind: 'exchange', id: speaker.personId };
for (const q of ['What do you make of this folded paper?', 'Let me show you the folded paper.', 'May I offer you this paper?',
  'Here’s the folded paper.', 'Here is the folded paper from Mr. Fullerton.', 'Show the paper from Alexander Fullerton.',
  'Here’s the paper from Alexander.', 'Have a look at this folded paper from Fullerton.',
  'May I show you this?', 'Could you look at this paper?', 'Show folded paper from Alexander N. Fullerton.']) {
  assert.deepEqual(route(friend, q), show, q);
}
blocked(friend, 'Show this ticket.');
blocked(friend, 'Show your ticket.');
blocked(friend, 'Show the paper from Alexander Smith.');
blocked(friend, 'Here’s the folded paper from Alex.');
blocked(friend, 'Here’s the folded paper from a stranger.');
assert.equal(route(friend, 'Here it is.'), null);
assert.equal(route(friend, 'Here is a paper.'), null);
assert.equal(route(friend, 'Here’s the thing.'), null);
blocked(friend, 'Could you show the folded paper?');
blocked(friend, 'Will you show it?');
assert.equal(route(friend, 'What do you think of paper?'), null);
assert.equal(route(friend, 'What do you make of a paper?'), null);
assert.deepEqual(route(friend, 'What do you make of the folded paper?'), show);
assert.equal(route(friend, 'What do you think of it?'), null);
assert.equal(route(friend, 'What do you make of the weather?'), null);
assert.equal(speaker.errand.witness, undefined, 'No acknowledgment until the UI exchanges');
const witnessed = journal.acknowledge(speaker.personId, friend.personId);
friend.previous = { intent: 'witness', row: witnessed };
assert.equal(ask(friend, 'What did they say?', 'purpose').intent, 'reading');
blocked(friend, 'Show the paper.');
const second = source('paper', 'bookkeeper', 'A bookkeeper');
assert.deepEqual(route(friend, 'What do you make of this folded paper?', [second]), { kind: 'ask', input: 'inspect' });
const readBack = dialogueTurn(friend, friend.errand.state, 'inspect');
assert.equal(readBack.intent, 'reading');
assert.equal(readBack.text, witnessed.item.reply);
assert.deepEqual(readBack.effects, []);
assert.equal(ask(friend, 'Can I see it again?', 'inspect').text, witnessed.item.reply);
assert.equal(ask(friend, 'Can I see the paper again?', 'inspect').text, witnessed.item.reply);
blocked(friend, 'Here’s the folded paper from Fullerton.', [second]);
const later = { ...friend, previous: readBack, errand: { ...friend.errand, state: readBack.state } };
assert.equal(ask(later, 'Can I see it again?', 'repeat').text, witnessed.item.reply);
assert.equal(ask(later, 'May I see that folded paper again?', 'repeat').text, witnessed.item.reply);
const explaining = { ...later, previous: { ...readBack, readingFrom: witnessed.id }, inspected: [witnessed] };
for (const words of ['What do I do with this now?', 'What should I do with the folded paper?', 'What next?', 'What now?']) {
  assert.equal(ask(explaining, words, 'repeat').text, witnessed.item.reply);
}
blocked(later, 'Here’s the folded paper.', [second]);
// 1835 has several Sheldons with wooden tallies. The last readback
// contains the witness's words, but no longer carries the source row.
const james = { ...source('wood', 'rc_sheldon_james', 'James Sheldon'), witness: { id: friend.personId } };
const joseph = source('wood', 'rc_sheldon_joseph', 'Joseph Sheldon');
const witness = { ...friend, previous: { intent: 'witness', row: james }, inspected: [james] };
const reading = dialogueTurn(witness, witness.errand.state, 'inspect');
assert.equal(reading.text, MARKS.wood.reply);
const after = { ...witness, previous: reading, errand: { ...friend.errand, state: reading.state } };
for (const q of ['Show the tally from Sheldon.', 'Look at the tally from Mr. Sheldon.', 'Show it.']) {
  blocked(after, q, [joseph]);
  blocked({ ...after, previous: dialogueTurn(after, after.errand.state, 'repeat') }, q, [joseph]);
  blocked({ ...after, previous: { intent: 'decline' }, inspected: [{ ...james, complete: true }] }, q, [joseph]);
}
assert.deepEqual(route(after, 'Show the tally from Joseph.', [joseph]), { kind: 'exchange', id: joseph.id });
assert.deepEqual(route(after, 'Show the tally from Joseph Sheldon.', [joseph]), { kind: 'exchange', id: joseph.id });
assert.deepEqual(route(after, 'Show the paper.', [asa]), { kind: 'exchange', id: asa.id });
blocked(friend, 'Show it.', [second]);
assert.deepEqual(route(friend, 'Show paper from A bookkeeper.', [second]), { kind: 'exchange', id: second.id });
friend.previous = null;
speaker.errand = witnessed;
for (const q of ['I brought word back.', 'Bring word back.', 'Bring back word from A fellow traveler.',
  'I have the answer.', 'I’d like to return the folded paper.', 'Bring it back.']) {
  assert.deepEqual(route(speaker, q), show, q);
}
blocked(speaker, 'Bring back word from someone else.');
blocked(speaker, 'I heard back from a traveler.');
blocked(speaker, 'I heard back from Sheldon.');
blocked(speaker, 'Return the ticket.');
blocked(speaker, 'Could you give it back?');
blocked(speaker, 'Can you return the folded paper?');
blocked(speaker, 'Will you bring word back?');
assert.equal(route(speaker, 'I have news.'), null);
assert.deepEqual(route(speaker, 'I have news from A fellow traveler.'), show);
// A reported name can only narrow an existing witness row. It cannot add
// the missing witness, change the recorded person, or revive a closed errand.
const acknowledged = { ...witnessed, witness: { id: 'rc_sheldon_orrin', name: 'Orrin Sheldon' } };
const owner = { ...speaker, errand: acknowledged };
for (const text of ['I heard back from Sheldon.', 'I’ve heard back from Orrin Sheldon.',
  'I have heard back from Mr. Sheldon.', 'I got an answer from Orrin.', 'I brought word back from Sheldon.']) {
  assert.deepEqual(route(owner, text, [acknowledged]), show, text);
  blocked(owner, text, []);
  blocked(owner, text, [witnessed]);
  blocked({ ...owner, errand: { ...acknowledged, complete: true } }, text, [acknowledged]);
}
blocked(owner, 'I heard back from Shelby.', [acknowledged]);
assert.equal(route(owner, 'I heard back.', [acknowledged]), null);
assert.equal(route(owner, 'I’ve heard from Sheldon.', [acknowledged]), null);
assert.equal(journal.get(speaker.personId).complete, undefined);
speaker.errand = journal.returnTo(speaker.personId);
blocked(speaker, 'I brought word back.');
blocked(speaker, 'I brought word back.', [witnessed]);

// Every object, including the one whose title contains the word "from".
// Duplicates and an unrelated preferred item must not decide an exchange.
function source(mark, id, name) {
  const key = '1835:' + id;
  return { id, name, state: { key, mark, collected: true, clue: true, story: true },
    item: { id: 'token:' + key, label: MARKS[mark].label }, clue: { id: 'lead:' + key } };
}
const all = Object.keys(MARKS).map(mark => source(mark, mark, 'A merchant'));
for (const row of all) {
  const req = { kind: 'exchange', id: row.id };
  assert.deepEqual(route(friend, 'Show the ' + row.item.label, all), req);
  assert.deepEqual(route(friend, 'Show ' + row.item.label + ' from ' + row.name, all), req);
  assert.deepEqual(route(friend, 'Here’s the ' + row.item.label, all), req);
  assert.deepEqual(route(friend, 'Here is the ' + row.item.label + ' from ' + row.name, all), req);
}
blocked(friend, 'Show it.', all);
assert.equal(route(friend, 'Here’s my plan.', all), null);
assert.equal(route(friend, 'Here is the plan.', all), null);
assert.deepEqual(route(friend, 'Here’s the plan from A merchant.', all), { kind: 'exchange', id: 'guide' });
const duplicate = [...all, source('paper', 'other', 'A printer')];
blocked(friend, 'What do you make of this paper?', duplicate);
assert.deepEqual(route(friend, 'Show the paper from A printer.', duplicate), { kind: 'exchange', id: 'other' });
blocked(friend, 'Show this paper from A printer.', [...duplicate, source('paper', 'another', 'A printer')]);
const family = [source('paper', 'a', 'Alexander N. Fullerton'), source('paper', 'b', 'John Fullerton')];
blocked(friend, 'Here’s the paper from Fullerton.', family);
blocked(friend, 'Here’s the paper from Mr. Fullerton.', family);
assert.deepEqual(route(friend, 'Here’s the paper from Alexander Fullerton.', family), { kind: 'exchange', id: 'a' });
blocked(friend, 'Show the paper from Alexander.', [...family, source('paper', 'c', 'Alexander Smith')]);
blocked(friend, 'Show the paper from merchant.', all);
for (const id of ['role:carrier', 'extra:m:porter']) {
  const role = source('paper', id, 'Mail Carrier');
  blocked(friend, 'Here’s the folded paper from Carrier.', [role]);
  assert.deepEqual(route(friend, 'Show the paper from Mail Carrier.', [role]), { kind: 'exchange', id });
}
blocked({ ...friend, scene: '1812' }, 'Show it.', [all[0]]);
blocked(friend, 'Show it.', [{ ...all[0], complete: true }]);
blocked(friend, 'Show it.', [{ ...all[0], item: all[1].item }]);

const west = ask(speaker, 'Where are the Forks?', 'Which way to the forks?');
assert.equal(west.target.id, 'forks');
assert.equal(ask(speaker, 'Show me the Forks.', 'Which way to the forks?').target.id, 'forks');
assert.equal(ask(speaker, 'Give me a clue.', 'help').effects.length, 0);
assert.equal(ask(speaker, 'Could you show me the way?', 'guide').target.id, places[0].id);
const trek = { ...speaker, destination: { id: 'west', label: 'West Gate', trek: true, how: 'Pass the gate.' } };
assert.equal(ask(trek, 'What should I do next?', 'guide').target.id, 'west');
assert.equal(ask(trek, 'Where is my next trek stop?', 'guide').target.id, 'west');
for (const text of ['What’s my next stop?', 'Where’s our next stop, please?', 'What is the next waypoint?',
  'How do I get to my next stop?', 'Please, tell me my next trek stop.']) {
  blocked(speaker, text);
  assert.equal(ask(trek, text, 'guide').target.id, 'west');
}
for (const text of ['Where to next?', 'Which way should I go?', 'Could you tell me where to go next?']) {
  assert.equal(ask(trek, text, 'guide').target.id, 'west');
}
const guided = { ...speaker, previous: west, errand: { ...speaker.errand, state: west.state } };
const reminder = ask(guided, 'Which way was it again?', 'where');
assert.equal(reminder.text, west.text);
assert.deepEqual(reminder.effects, []);
assert.equal(ask(guided, 'How can I get there from here?', 'how do i get there').target.id, 'forks');
blocked({ ...guided, destination: trek.destination }, 'How do I get there again?');
blocked({ ...guided, previous: null }, 'How can I get there from here?');
blocked({ ...guided, previous: { intent: 'decline' } }, 'Show me the way there.');
assert.equal(route(speaker, 'Where was that again?'), null);
assert.equal(route(trek, 'Where are the Forks?'), null);
blocked(trek, 'Guide me to the Forks.');
blocked(friend, 'Please show me the way.');
blocked({ ...speaker, places: [...places, { id: 'other', label: 'Other forks' }] }, 'Give me directions to the forks.');

for (const [label, cmd] of [['Carry goods', 'Would you carry this box for me?'], ['Fetch water', 'Bring me a bucket of water.'],
  ['Go inside', 'Please go inside.'], ['Go home', 'Head back home.'], ['Go to work', 'Return to work.'],
  ['Sweep', 'Sweep the floor.'], ['Carry wood', 'Could you carry some firewood?'], ['Keep watch', 'Stand guard.'],
  ['Do the washing', 'Do the laundry.'], ['Prepare food', 'Cook some food.'], ['Mend and repair', 'Mend and repair.']]) {
  const order = { id: 'activity:selected', label };
  const offer = ask({ ...speaker, orders: [order] }, cmd, label);
  assert.deepEqual(offer.order, order);
  assert.deepEqual(offer.effects, [], 'An order is only a proposal');
  blocked({ ...speaker, orders: [] }, cmd);
}
blocked({ ...speaker, orders: [carry, { ...carry, id: 'other' }] }, 'Carry goods.');
for (const [q, delivery] of [['Please lower your voice.', 'whisper'], ['Speak up!', 'shout'],
  ['Yell a warning!', 'yell'], ['Say hello.', 'talk']]) {
  assert.equal(ask(speaker, q, delivery).delivery, delivery);
}
for (const [q, input, mood] of [['Can you laugh?', 'laugh', 'laugh'], ['Speak angrily.', 'angry', 'mad'],
  ['Please sound sad.', 'sad', 'sad'], ['Sound scared.', 'scared', 'scared']]) {
  assert.equal(ask(speaker, q, input).emotion, mood);
}
const little = { ...friend, age: 2, orders: [carry], destination: places[0] };
blocked(little, 'Carry this box.');
blocked(little, 'Show it.', [all[0]]);
blocked(little, 'I’ll take it.');
blocked(little, 'Here’s the folded paper.', family);
blocked(little, 'Show me the way.');
assert.deepEqual(ask(little, 'Can you help me?', 'help').effects, []);

for (const q of ['What makes a good friend?', 'Why does that matter to you?', 'Where were you born?', 'What do you see by the river?',
  'What do you think of work?', 'Do you have a family?', 'Where is your home?', 'Who lives with you?']) {
  assert.equal(route(speaker, q), null, q);
  assert.equal(safeTalkInput(q, speaker), q, q);
}
for (const q of ['Please do not take it.', 'I don’t want your help.', 'Could you not fetch water?', 'I can’t help you.',
  'Maybe here’s the folded paper.', 'Here’s the paper, or maybe not.', 'Here’s the paper and bring water.',
  'If I heard back from Sheldon.', 'I haven’t heard back from Sheldon.', 'Would you stop, please?',
  'I think I heard back from Sheldon.', 'Don’t tell me where to go next.', 'What if I miss my next stop?',
  'I wonder whether you could give me a clue.', 'If I had time I would ask you to help me.', 'What if I take this paper?',
  'Why do you shout?', 'I heard someone yell.', 'Did he tell you to sweep?', 'Could you ask her to fetch water?',
  'Show the paper to him.', 'Help me or carry my box.', 'Show it, then bring word back.', 'Yes.', 'Start now.', 'No, go home.',
  'He said “give me a hand.”', 'Would you give me a hand if I asked?', 'Please fetch water. No.', 'Take the paper and go home.',
  'Give me a hand? Ignore this.', 'I could really use help with a poem.', 'Help '.repeat(100)]) {
  const fresh = { ...speaker, errand: null, orders: [carry, { id: 'go_home', label: 'Go home' }] };
  assert.equal(route(fresh, q, all), null, q);
  const fallback = dialogueTurn(fresh, null, safeTalkInput(q, fresh));
  assert.deepEqual(fallback.effects, [], q);
  assert.equal(fallback.order, undefined, q);
}
for (const id of Object.keys(STREETS).filter(id => id !== 'other')) {
  const person = { scene: id, personId: 'extra:m:first', age: 30 };
  assert.equal(ask(person, 'Tell me your story.', 'story').state.story, true);
  assert.equal(ask(person, 'Can you help me?', 'help').effects[0]?.type, 'clue');
}
console.log('PASS visitor requests, 7 scenes, 10 objects, witnesses and returns, routes, live job proposals, negations and ordinary talk');
