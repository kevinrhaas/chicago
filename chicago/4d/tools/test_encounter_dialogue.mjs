// SPDX-License-Identifier: GPL-3.0-or-later
// node tools/test_encounter_dialogue.mjs [--cards]
// The optional household pass exercises every matching personModel in a full
// checkout. The ordinary test runs on the small tales + scenes + treks slice.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dialogueTurn } from '../renderers/web/js/encounter-dialogue.js';
import { MARKS, STREETS, TRADES, ASK_TERMS } from '../renderers/web/js/encounter-repertoire.js';
import { fairUshers1933 } from '../renderers/web/js/fair-ushers-1933.js';
import { fairVendors1933 } from '../renderers/web/js/fair-vendors-1933.js';

const root = path.resolve(import.meta.dirname, '../data');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const libraries = Object.fromEntries(['1812', '1835', '1871', '1904'].map(s => [s, read('tales/' + s + '.json')]));
const destination = { id: 'west', label: 'West Gate', how: 'Turn left at the gate.' };
const ask = (ctx, text, last = null) => dialogueTurn(ctx, last?.state, text);
const prompt = (turn, id) => turn.choices.some(x => x.id === id);
const forPerson = (scene, personId) => ({ scene, personId, lib: libraries[scene], destination });
const speaker = forPerson('1904', 'glessner_frances_m');

const emotions = new Set(['smile', 'laugh', 'surprise', 'mad', 'scared', 'sad', 'indifferent', 'concentration', 'neutral']);
const gestures = new Set(['greet', 'beckon', 'offer', 'point', 'explain', 'refuse']);
const deliveries = new Set(['talk', 'whisper', 'shout', 'yell']);
function check(turn) {
  const id = turn.state.key;
  assert.equal(turn.grade, 'reconstructed');
  assert.ok(emotions.has(turn.emotion) && deliveries.has(turn.delivery) && gestures.has(turn.gesture), id);
  assert.ok(turn.text && turn.text === turn.lines.join(' '), id);
  assert.doesNotMatch(turn.text, /undefined|\[object Object\]|an at home|\[\?\]/, id);
  assert.ok(turn.choices.length > 0 && turn.choices.length <= 5, id);
  assert.equal(new Set(turn.choices.map(x => x.id)).size, turn.choices.length, id);
}

function exchange(ctx) {
  const first = ask(ctx, 'greet');
  check(first);
  assert.ok(prompt(first, 'story') && prompt(first, 'help'), first.state.key);
  const story = ask(ctx, 'story', first);
  check(story);
  assert.ok(story.state.story);
  assert.equal(story.effects.length, 0);
  const lead = ask(ctx, 'help', story);
  check(lead);
  assert.equal(lead.effects.length, first.young ? 0 : 1);
  assert.equal(prompt(lead, 'collect'), !first.young);
  const gift = ask(ctx, 'collect', lead);
  check(gift);
  if (first.young) {
    assert.deepEqual(gift.effects, []);
    assert.ok(!gift.state.collected);
  } else {
    assert.equal(lead.effects[0].type, 'clue');
    assert.equal(lead.clue.id, 'lead:' + first.state.key);
    assert.equal(gift.effects[0].type, 'collect');
    assert.equal(gift.item.id, 'token:' + first.state.key);
    assert.equal(gift.item.reply, lead.clue.reply);
    assert.equal(gift.gesture, 'offer');
    assert.ok(gift.item.thanks);
    assert.ok(gift.state.collected && !prompt(gift, 'collect'));
    assert.equal(gift.item.label, MARKS[gift.state.mark].label);
  }
  return { first, story, lead, gift };
}

// The same player can ask and visit in any order. Merely seeing a clue,
// trying to take something early, or replaying the turn grants no object.
const lead = ask(speaker, 'Could you give me a hand?');
assert.equal(lead.intent, 'help');
assert.deepEqual(ask(speaker, 'collect', lead).effects, []);
const heard = ask(speaker, 'Tell me your story', lead);
assert.ok(prompt(heard, 'collect'));
const title = speaker.lib.personal[speaker.personId][0];
assert.equal(heard.text, title.text[0], 'recorded paragraph preserved verbatim');
assert.equal(ask(speaker, 'Tell me more', heard).text, title.text[1]);
const saved = JSON.parse(JSON.stringify(heard));
const gift = ask(speaker, 'May I have it?', saved);
assert.equal(gift.effects[0].type, 'collect');
assert.deepEqual(heard, saved, 'turn inputs are never mutated');
for (const [mark, prop] of Object.entries(MARKS)) {
  const offer = { state: { ...heard.state, mark } };
  for (const words of ['Can I take the ', 'Could you hand me your ', 'Please give me the ', 'Take the ']) {
    assert.equal(ask(speaker, words + prop.label + '?', offer).effects[0].type, 'collect', mark);
  }
  for (const words of ['No, do not give me the ', 'Can I take the wrong ', 'Tell me about the ']) {
    assert.deepEqual(ask(speaker, words + prop.label, offer).effects, [], mark);
  }
}
const errand = { id: speaker.personId, state: gift.state, item: gift.item, witness: { id: 'other' } };
const pending = ask({ ...speaker, errand }, 'help', gift);
assert.match(pending.text, /what they said/);
const returned = ask({ ...speaker, errand: { ...errand, complete: true } }, 'help', gift);
assert.equal(returned.text, gift.item.thanks);
assert.deepEqual(returned.effects, []);
for (const q of ['collect', 'help', 'Can I have it?', 'show me your clue']) assert.deepEqual(ask(speaker, q, gift).effects, []);
for (const q of ['no', 'No thanks', 'do not give me that', 'don’t show me the way', 'give me a house', 'Can I take a walk?', 'Who used this guide?', 'Which way to Mars?', 'help '.repeat(90)]) {
  assert.deepEqual(ask(speaker, q, saved).effects, [], q);
}
for (const ctx of [forPerson('1904', 'glessner_john_j'), forPerson('1835', speaker.personId), forPerson('1893_downtown', speaker.personId)]) {
  assert.equal(ask(ctx, 'collect', saved).effects.length, 0, 'no sharing progress across people or scenes');
}
const anonymous = { scene: '1835', personId: 'guest' };
assert.equal(ask(anonymous, 'guide').effects.length, 0, 'no destination, no navigation');
const typed = ask(speaker, 'My secret visitor question 377EFD');
assert.ok(!JSON.stringify(typed).includes('377EFD'));
assert.equal(typed.intent, 'unknown');
assert.deepEqual(ask(speaker, 'Which way to West Gate?').effects, [{ type: 'guide', id: 'west', label: 'West Gate' }]);
assert.equal(ask(speaker, 'Show me the way').text, destination.how);
assert.equal(ask(speaker, 'How are you feeling?').intent, 'chat');
for (const [q, mood] of [['Are you sad?', 'sad'], ['Are you angry?', 'mad'], ['Are you afraid?', 'scared']]) {
  assert.equal(ask(speaker, q).emotion, mood);
}
for (const [mode, words] of Object.entries({ talk: 'Good day to you.', whisper: 'A little closer, if you please.', shout: 'Over here!', yell: 'Look out!' })) {
  const t = ask(speaker, mode);
  assert.equal(t.delivery, mode);
  assert.equal(t.text, words, 'short voice cues retain exact clip text');
}

// A person can answer only their own questions. Even a stale follow-up
// button must not name a different person or a different historical day.
const personal = speaker.lib.personal_asks[speaker.personId][0];
const answer = ask(speaker, personal.q);
assert.deepEqual(answer.lines, personal.a);
const follow = answer.choices.find(c => c.id.startsWith('follow:'));
assert.ok(follow);
assert.deepEqual(ask(speaker, follow.id, answer).lines, personal.more[0].a);
assert.equal(ask(speaker, follow.id).intent, 'unknown');
assert.equal(ask(forPerson('1904', 'glessner_john_j'), 'ask:' + personal.id, answer).intent, 'unknown');
assert.equal(ask({ ...speaker, date: '1904-03-01' }, follow.id, answer).intent, 'unknown');
const name = 'The unknown visitor';
assert.doesNotMatch(ask({ ...anonymous, name }, 'What is your name?').text, /unknown visitor/);
assert.doesNotMatch(ask({ ...speaker, personId: 'extra:f:wardrobe', model: { id: speaker.personId, name: 'Frances' } }, 'name').text, /Frances/);
const specific = { ...anonymous, model: { id: 'guest', name: 'M. Cole', age: 32, facts: [{ label: 'Work', value: 'Tailor' }] } };
assert.match(ask(specific, 'What is your occupation?').text, /tailor/);
assert.match(ask(specific, 'Who are you?').text, /M\. Cole/);
assert.match(ask(specific, 'How old are you?').text, /32/);
assert.doesNotMatch(ask({ ...specific, model: { ...specific.model, ageSpan: 9 } }, 'age').text, /32/);
assert.equal(ask(specific, 'help').item.label, 'Cloth sample');
assert.equal(ask(anonymous, 'collect', exchange(specific).lead).item.label, 'Cloth sample', 'reconnecting without a record keeps an issued clue');
const toddler = { ...anonymous, age: 3, child: true };
assert.ok(exchange(toddler).first.young);
const baby = { ...toddler, age: 1 };
assert.equal(ask(baby, 'story').text, 'Ah!');
assert.equal(ask(toddler, 'guide').effects.length, 0);
const fort = forPerson('1812', 'black_jim');
assert.notEqual(ask({ ...fort, date: '1812-04-01' }, 'story').text, fort.lib.personal.black_jim[0].text[0]);
const fire = { ...forPerson('1871', 'extra:m:visitor'), date: '1871-10-08' };
assert.doesNotMatch(ask(fire, 'story').text, /before the fire/);
assert.match(ask({ ...fire, fire: true }, 'story').text, /before the fire/);
assert.match(ask({ ...fire, date: '1871-10-10' }, 'story').text, /before the fire/);
const future = { ...specific, model: { ...specific.model, ownWords: ['I came here in 1926.'] } };
assert.doesNotMatch(ask(future, 'story').text, /1926/);
const districts = ['1893', '1893_downtown'].map(scene => exchange(forPerson(scene, 'extra:f:fair')).story);
assert.notEqual(districts[0].text, districts[1].text);
assert.notEqual(districts[0].item.id, districts[1].item.id);
// Questions follow the chosen day at Jackson Park. An old button cannot
// offer a wheel ride before its first passengers, or on a closed day.
const attendant = { ...forPerson('1893', 'extra:m:fair1893-chair-attendant-2'), date: '1893-07-08' };
assert.match(ask(attendant, 'Who are you?').text, /push a rolling chair/);
assert.match(ask(attendant, 'story').text, /ripples/);
const chair = ask(attendant, 'How much to hire a chair?');
assert.match(chair.text, /Seventy-five cents/);
assert.match(ask(attendant, 'Tell me more', chair).text, /Forty cents/);
const wheel = ask(attendant, 'How much is the Ferris Wheel?');
assert.match(wheel.text, /Fifty cents/);
assert.match(ask(attendant, 'Tell me more', wheel).text, /north side/);
for (const date of ['1893-06-20', '1893-07-23', '1893-11-01']) {
  assert.equal(ask({ ...attendant, date }, 'ask:wheel').intent, 'unknown');
  assert.equal(ask({ ...attendant, date }, 'follow:wheel:0', wheel).intent, 'unknown');
}
assert.equal(ask({ ...attendant, date: '1893-06-21' }, 'ask:wheel').intent, 'ask:wheel');
assert.match(ask(forPerson('1893', 'extra:m:fair1893-guard-0.0.1'), 'work').text, /Columbian Guard/);
const passenger = forPerson('1893_downtown', 'extra:f:downtown-car-1');
assert.equal(ask(passenger, 'ask:wheel').intent, 'unknown');
assert.match(ask(passenger, 'What is the train fare?').text, /Five cents/);
assert.match(ask(passenger, 'Tell me about the tugs').text, /mouth of the river/);
const jobs = { ticket: /sell tickets/, usher: /an usher/, operator: /one of the rides/, police: /fair police/,
  guide: /a guide/, vendor: /tend a stand/, waiter: /wait on tables/ };
let workers = 0;
for (const row of [...fairUshers1933, ...fairVendors1933]) {
  const ctx = forPerson('1933', 'extra:' + row.sex + ':fair1933-' + row.id);
  const work = ask(ctx, 'What do you do?');
  if (row.role === 'visitor') {
    assert.equal(work.gesture, 'refuse', 'customers at the stand do not work there');
  } else {
    assert.match(work.text, jobs[row.role], row.id);
    assert.notEqual(ask(ctx, 'story').text, work.text);
    assert.equal(ask({ ...ctx, date: '1934-07-01' }, 'work').gesture, 'refuse');
    workers++;
  }
}
assert.ok(workers);
assert.match(ask(forPerson('1933', 'extra:m:visitor'), 'I’m thirsty').text, /drinking fountains/);
assert.doesNotMatch(ask(forPerson('1933', 'extra:fc:fair1933-post_toy_west'), 'work').text, /a guide/);
for (const [, mark] of TRADES) assert.ok(Object.hasOwn(MARKS, mark));

for (const id of Object.keys(ASK_TERMS)) {
  assert.ok(Object.values(libraries).some(lib => [...lib.asks, ...Object.values(lib.personal_asks).flat()].some(q => q.id === id)), id);
}

// Named residents in 1835. The same words lead to different answers for
// different tellers, and "tell me more" follows their current question.
const mark = forPerson('1835', 'beaubien_mark');
const inn = ask(mark, 'Tell me about the Sauganash.');
assert.match(inn.text, /Billy Caldwell/);
assert.equal(inn.meet.id, 'caldwell_billy');
assert.match(ask(mark, 'Tell me more.', inn).text, /guests sleep/);
const ferry = ask(mark, 'Did you run a ferry?');
assert.match(ferry.text, /scow/);
assert.equal(ferry.meet.id, 'beaubien_jean_baptiste');
assert.match(ask(mark, 'What do you do?').text, /keeping tavern/);
assert.equal(ask(forPerson('1835', 'couch_ira'), 'Did you run a ferry?').intent, 'unknown');
const allen = forPerson('1835', 'allen_lieut_james');
assert.match(ask(allen, 'What is wrong with the harbor?').text, /sand south/);
assert.match(ask(allen, 'Your trade?').text, /engineer/);
const mary = forPerson('1835', 'rc_flynn_mary');
assert.match(ask(mary, 'Where did you come from?').text, /County Cork/);
assert.match(ask(mary, 'What about your brothers?').text, /Galena/);
const juliette = { ...forPerson('1835', 'kinzie_juliette'), model: {
  id: 'kinzie_juliette', roots: { side: 'north' },
  kin: [{ id: 'kinzie_john_h', name: 'John Harris Kinzie', relationship: 'head' },
    { id: 'kinzie_juliette', name: 'Juliette Kinzie', relationship: 'wife' }],
} };
assert.match(ask(juliette, 'Tell me about your husband').text, /John Harris Kinzie/);
assert.match(ask(juliette, 'Do you know John?').text, /same household/);
assert.match(ask(juliette, 'Where do you live?').text, /north side/);
assert.match(ask(juliette, 'Who comes to supper?').text, /venison/);
assert.equal(ask(juliette, 'How is the harbor?').intent, 'unknown');
const places = [{ id: 'hotel', label: 'Sauganash Hotel', e: 0, n: 10 },
  { id: 'tavern', label: 'Green Tree Tavern', e: -30, n: 0 }];
const routes = { ...mark, here: { e: 0, n: 0 }, places };
assert.equal(ask(routes, 'Where is the Sauganash?').target.id, 'hotel');
assert.match(ask(routes, 'Show me the way to the Green Tree').text, /west/);
assert.equal(ask({ ...routes, places: [...places, { id: 'second', label: 'Green Tree Inn' }] }, 'Where is the Green Tree?').target, undefined);
assert.equal(ask({ ...routes, destination: { ...destination, trek: true } }, 'Where is the Green Tree?').target, undefined);
assert.equal(ask(routes, 'Don’t show me the way to the Green Tree').target, undefined);

let tellers = 0, trekGoals = 0, extras = 0, routesAsked = 0;
for (const [scene, street] of Object.entries(STREETS)) {
  if (scene === 'other') continue;
  const district = read('scenes/' + scene + '.json');
  assert.equal(street.date, district.target_date);
  const places = district.anchors.filter(a => district.roam_starts.ids.includes(a.id))
    .map(a => ({ id: a.id, label: a.short || a.label, e: a.local_e, n: a.local_n }));
  for (const place of places) {
    const ctx = { ...forPerson(scene, 'person'), places, here: { e: 0, n: 0 } };
    for (const prompt of ['Where is ', 'Can you help me find ']) {
      assert.equal(ask(ctx, prompt + place.label + '?').target?.id, place.id, place.label);
    }
    routesAsked++;
  }
  for (const mark of street.marks) assert.ok(Object.hasOwn(MARKS, mark));
  for (const kind of ['m', 'f', 'mc', 'fc']) {
    const ctx = forPerson(scene, 'extra:' + kind + ':visitor');
    exchange(ctx);
    extras++;
  }
  for (const trek of read('treks/' + scene + '.json').treks) {
    for (const goal of [{ ...trek.start, id: trek.id }, ...trek.goals]) {
      if (!goal.label || !goal.id || !goal.at) continue;
      const ctx = { ...forPerson(scene, 'person'), destination: { ...goal, e: goal.at[0], n: goal.at[1] }, here: { e: 0, n: 0 } };
      const guided = ask(ctx, 'guide');
      assert.equal(guided.target.id, goal.id);
      assert.doesNotMatch(guided.text, /Interact|route arrow|the marker|undefined/);
      if (!goal.how) assert.match(guided.text, /of here|already/);
      else if (!/Interact|route arrow|the marker/.test(goal.how)) assert.equal(guided.text, goal.how.trim().replace(/\s+/g, ' '));
      trekGoals++;
    }
  }
  for (const id of Object.keys(libraries[scene]?.tellers ?? {})) {
    exchange(forPerson(scene, id));
    tellers++;
  }
}
assert.ok(tellers && trekGoals && extras && routesAsked);
console.log('PASS —', tellers, 'tellers,', extras, 'crowd class/scene pairs,', trekGoals, 'trek directions,', routesAsked, 'named destinations');

if (process.argv.includes('--cards')) {
  const { personModel } = await import('../renderers/web/js/person-card.js');
  for (const [scene, lib] of Object.entries(libraries)) {
    const folder = scene === '1835' ? 'residents' : 'residents_' + scene;
    const own = scene === '1812' ? read(folder + '/own_words.json').words : {};
    let records = 0;
    for (const file of fs.readdirSync(path.join(root, folder, 'households'))) {
      if (!file.endsWith('.json')) continue;
      const household = read(folder + '/households/' + file);
      for (const person of household.persons ?? []) {
        if (!lib.tellers[person.id]) continue;
        const model = personModel({ person, sceneYear: scene, row: {}, household, ownWords: own[person.id] });
        const ctx = { ...forPerson(scene, person.id), model };
        const { first } = exchange(ctx);
        if (scene === '1835' && person.id === 'fullerton_alexander') {
          const answer = ask({ ...ctx, model: { ...model, roots: { ...model.roots, community: 'English' } } }, 'story').text;
          assert.match(answer, /1833/);
          assert.doesNotMatch(answer, /England|English|professional practice/);
          assert.equal(model.roots.from, 'England', 'the original reconstruction stays intact');
        }
        for (const choice of first.choices) {
          const t = ask(ctx, choice.id, first);
          check(t);
          assert.notEqual(t.intent, 'unknown', choice.label);
          assert.notEqual(t.gesture, 'refuse', choice.label);
        }
        records++;
      }
    }
    assert.ok(records, 'household files must exist for --cards');
    console.log('PASS —', scene, records, 'household cards');
  }
}
