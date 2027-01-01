// SPDX-License-Identifier: GPL-3.0-or-later
// node tools/test_encounter_dialogue.mjs [--cards]
// The optional household pass exercises every matching personModel in a full
// checkout. The ordinary test runs on the small tales + scenes + treks slice.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dialogueTurn } from '../renderers/web/js/encounter-dialogue.js';
import { lifeFacts, lifeStory } from '../renderers/web/js/life-story.js';
import { MARKS, STREETS, TRADES, ASK_TERMS, ANSWER_PLACES } from '../renderers/web/js/encounter-repertoire.js';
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
  const offered = ask(speaker, 'collect', offer);
  assert(offered.choices.some(c => c.id === 'interest'));
  const owner = { ...speaker, previous: offered };
  const reason = ask(owner, 'interest', offered);
  assert.equal(reason.intent, 'interest');
  assert.equal(reason.text, prop.interest);
  assert.notEqual(reason.text, prop.reply);
  assert.deepEqual(reason.effects, []);
  assert.equal(reason.state.collected, true);
  const resolved = { id: speaker.personId, state: offered.state, item: offered.item, witness: { id: 'friend' } };
  assert.notEqual(ask({ ...owner, errand: resolved }, 'interest', offered).intent, 'interest');
  assert.notEqual(ask({ ...owner, previous: null }, 'interest', offered).intent, 'interest');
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
// Follow a puzzle through every stage. Asking what to do or reminding
// someone of the mark cannot grant it, reveal a solution or settle a task.
const after = (who, last, words) => ask({ ...who, previous: last }, words, last);
const reminder = (who, last, words, expected) => {
  const turn = after(who, last, words);
  check(turn);
  assert.equal(turn.text, expected, words);
  assert.deepEqual(turn.effects, []);
  assert.equal(turn.order, undefined);
  assert.equal(turn.row, undefined);
  assert.equal(turn.state.collected, last.state.collected);
  return turn;
};
for (const words of ['What is the clue?', 'Tell me about the object', 'What should I do next?']) {
  const unearned = ask(speaker, words);
  assert.deepEqual(unearned.effects, [], words);
  assert.equal(unearned.state.clue, false);
  assert.equal(unearned.state.story, false);
}
assert.ok(prompt(gift, 'purpose'));
assert.match(after(speaker, gift, 'Why?').text, /someone else/);
const step = after(speaker, gift, 'What should I do next?');
assert.equal(step.intent, 'purpose');
assert.ok(prompt(step, 'inspect'));
for (const words of ['Who can I ask?', 'Who do I show it to?', 'What is it for?', 'Tell me more']) {
  reminder(speaker, gift, words, step.text);
}
assert.equal(reminder(speaker, step, 'What was the clue again?', lead.text).delivery, 'whisper');
assert.equal(reminder(speaker, gift, 'Say that again', gift.text).gesture, 'explain');
assert.equal(reminder(speaker, gift, 'Could you explain that mark?', lead.text).intent, 'inspect');
for (const [mark, prop] of Object.entries(MARKS)) {
  const source = { ...errand, state: { ...gift.state, mark }, item: { ...gift.item, ...prop } };
  const owner = { ...speaker, errand: source };
  const markedGift = { ...gift, state: source.state };
  reminder(owner, markedGift, 'Tell me about the ' + prop.label, prop.hint);
  reminder(owner, markedGift, 'What did the witness say?', pending.text);
  const second = { scene: speaker.scene, personId: source.witness.id };
  const initial = ask(second, 'greet');
  const witness = { intent: 'witness', row: source };
  for (const words of ['What did you say?', 'Why?', 'What does that mark mean?']) {
    const response = ask({ ...second, previous: witness }, words, initial);
    assert.equal(response.intent, 'reading');
    assert.equal(response.text, prop.reply);
    assert.deepEqual(response.effects, []);
    assert.equal(response.state.key, initial.state.key);
    assert.equal(response.state.clue || response.state.story || response.state.collected, false);
    assert.ok(!JSON.stringify(response.state).includes(speaker.personId));
  }
  for (const wrong of [{ ...second, personId: 'outsider' }, { ...second, scene: '1835' }]) {
    assert.notEqual(ask({ ...wrong, previous: witness }, 'What did you say?', initial).text, prop.reply);
  }
  const complete = { ...source, complete: true };
  const thanks = ask({ ...owner, errand: complete, previous: { intent: 'returned', row: complete } }, 'What did you say?', markedGift);
  assert.equal(thanks.text, prop.thanks);
  assert.deepEqual(thanks.effects, []);
}
const breakOff = ask(speaker, 'help', heard);
assert.ok(prompt(breakOff, 'resume'));
assert.equal(ask(speaker, 'Continue your story', breakOff).text, title.text[1]);
assert.equal(ask(speaker, 'What else?', breakOff).text, lead.text);
const otherTale = speaker.lib.personal[speaker.personId][1];
assert.ok(prompt(heard, 'another'));
const secondStory = ask(speaker, 'Tell me another story', heard);
assert.equal(secondStory.text, otherTale.text[0]);
assert.equal(ask(speaker, 'And then?', secondStory).text, otherTale.text[1]);
// A missing library must not transfer a paragraph number to a generic
// answer or to this person's first story. The bookmark survives a reload.
const disconnected = { ...speaker, lib: null };
const interrupted = ask(disconnected, 'greet', secondStory);
assert.equal(interrupted.state.tale, otherTale.id);
assert.equal(interrupted.state.next, secondStory.state.next);
assert.ok(!prompt(interrupted, 'resume'));
for (const request of ['resume', 'Tell me more', 'Tell me your story again']) {
  const paused = ask(disconnected, request, secondStory);
  assert.equal(paused.gesture, 'refuse');
  assert.equal(paused.state.tale, otherTale.id);
  assert.equal(paused.state.next, secondStory.state.next);
  assert.ok(!prompt(paused, 'resume') && !prompt(paused, 'more'));
  assert.deepEqual(paused.effects, []);
}
const connected = ask(speaker, 'greet', JSON.parse(JSON.stringify(interrupted)));
assert.ok(prompt(connected, 'resume'));
assert.equal(ask(speaker, 'resume', connected).text, otherTale.text[1]);
const wrongDay = ask({ ...disconnected, date: '1904-07-02' }, 'greet', interrupted);
assert.equal(wrongDay.state.tale, undefined);
assert.equal(wrongDay.state.next, 0);
for (const tale of ['p04-missing', 'p04-glessner-house', 'p04-' + 'x'.repeat(100), {}]) {
  const outdated = { state: { ...secondStory.state, tale } };
  const rejected = ask(speaker, 'resume', outdated);
  assert.equal(rejected.gesture, 'refuse');
  assert.equal(rejected.state.next, 0);
  assert.equal(rejected.state.tale, undefined);
}
const beyond = ask(speaker, 'resume', { state: { ...secondStory.state, next: 999 } });
assert.equal(beyond.gesture, 'refuse');
assert.equal(beyond.state.next, 0);
assert.equal(ask({ ...speaker, date: '1904-03-01' }, 'another', heard).intent, 'unknown');
assert.equal(ask(speaker, 'Why?').state.story, false);
assert.equal(ask(speaker, 'Tell me more', ask(speaker, 'greet')).state.story, false);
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
const today = after(speaker, answer, 'And today?');
assert.deepEqual(today.lines, personal.more[1].a);
assert.deepEqual(after(speaker, today, 'Why?').lines, personal.more[0].a);
const why = after(speaker, answer, 'Why?');
const repeated = reminder(speaker, why, 'Pardon?', why.text);
assert.deepEqual(after(speaker, repeated, 'Go on.').lines, personal.more[1].a);
assert.equal(ask(speaker, follow.id, ask(speaker, 'help', answer)).intent, 'unknown');
assert.equal(after({ ...speaker, date: '1904-03-01' }, answer, 'Say that again').intent, 'unknown');
assert.equal(after({ ...speaker, personId: 'unrelated' }, answer, 'Say that again').intent, 'unknown');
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
assert.match(ask(attendant, 'Where?', wheel).text, /north side/);
assert.match(ask(attendant, 'Tell me more', ask(attendant, 'work')).text, /ripples/);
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
    const anecdote = ask(ctx, 'story');
    const detail = after(ctx, work, 'What’s that like?');
    assert.notEqual(anecdote.text, work.text);
    assert.equal(detail.text, anecdote.text);
    assert.equal(detail.emotion, anecdote.emotion, 'the same words use the same recorded take');
    assert.equal(detail.state.story, false, 'a work detail does not count as a story exchange');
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
// Existing authored exchanges are tied to the teller, their role and the
// scripted day. Each still offers its original answer and follow-up.
for (const [scene, person, words, id] of [
  ['1812', 'adams_george', 'Who plays the fife and drum at reveille?', 'a12-so-drum'],
  ['1835', 'a_l_osborn', 'Do the surveyors measure the land?', 'a35-tm-surveyor'],
  ['1871', 'hh_1871_archer_road_001_1', 'How is business?', 'a71-gm-business'],
  ['1904', 'glessner_john_j', 'Tell me about the Pullman strike.', 'a04-gt-strike'],
]) {
  const ctx = forPerson(scene, person);
  const script = ctx.lib.asks.find(q => q.id === id);
  const answer = ask(ctx, words);
  assert.equal(answer.intent, 'ask:' + id);
  assert.deepEqual(answer.lines, script.a);
  assert.deepEqual(after(ctx, answer, 'Go on.').lines, script.more[0].a);
  assert.equal(ask({ ...ctx, date: scene + '-01-01' }, 'ask:' + id).intent, 'unknown');
  if (scene === '1871') assert.equal(ask({ ...ctx, fire: true }, 'ask:' + id).intent, 'unknown');
}
const driver = forPerson('1871', 'hh_1871_drv_express_wagon_clark_dearborn_1871_1');
const working = ask(driver, 'What do you do?');
const workDetail = after(driver, working, 'What is that like?');
assert.deepEqual(workDetail.lines, driver.lib.life.find(x => x.id === 'l71-work-labor').text);
assert.equal(workDetail.state.story, false);
assert.deepEqual(workDetail.effects, []);
assert.notEqual(after({ ...driver, fire: true }, working, 'What is that like?').text, workDetail.text);
assert.notEqual(after({ ...driver, date: '1871-06-30' }, working, 'Go on.').text, workDetail.text);
const tellersWithTwoStories = Object.entries(libraries)
  .flatMap(([scene, lib]) => Object.entries(lib.personal).filter(([, tales]) => tales.length > 1)
    .map(([personId, tales]) => ({ ctx: forPerson(scene, personId), tales })));
assert.ok(tellersWithTwoStories.length);
for (const { ctx, tales } of tellersWithTwoStories) {
  const a = ask(ctx, 'story');
  const b = after(ctx, a, 'Tell me another story');
  assert.equal(b.text, tales[1].text[0], ctx.personId);
  assert.equal(after(ctx, b, 'Continue').text, tales[1].text[1]);
  assert.equal(after(ctx, b, 'Tell me your story again').text, tales[0].text[0]);
}

// Named residents in 1835. The same words lead to different answers for
// different tellers, and "tell me more" follows their current question.
const mark = forPerson('1835', 'beaubien_mark');
const inn = ask(mark, 'Tell me about the Sauganash.');
assert.match(inn.text, /Billy Caldwell/);
assert.equal(inn.meet.id, 'caldwell_billy');
assert.match(ask(mark, 'Tell me more.', inn).text, /guests sleep/);
assert.match(ask(mark, 'Build a bigger hotel?', inn).text, /Couch brothers/);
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

// By 1904 Nelson was visiting his old stable. His census household and
// occupation still belong to the 1900 record, not to the day of the visit.
const nelsonId = 'pa1904_glessner_john_j_c1900_charles_nelson';
function checkNelson(model) {
  const ctx = { ...forPerson('1904', nelsonId), model, date: '1904-07-01' };
  const work = 'I was the Glessners’ coachman for twenty-four years. I’ve come back to show you the stable.';
  const home = 'Martha and I lived with our five children behind the house at 1800 Prairie Avenue.';
  assert.equal(lifeFacts(model).callingSaid, 'former coachman for the Glessners');
  assert.deepEqual(lifeStory(ctx.lib, model, { date: ctx.date }).text, ['I was born in Sweden about 1848.', work, home]);
  let turn = ask(ctx, 'greet');
  for (const text of ['I’m Charles Nelson. I was born in Sweden about 1848.', work, home,
    'I go over the harness with my fingers. You can feel a weak place in a strap long before you can see it.',
    'There is a stretch of Eighteenth Street where I always slow down. I like to see how a carriage gets through a doorway with inches to spare.']) {
    turn = ask(ctx, turn.intent === 'greet' ? 'Tell me your story' : 'Tell me more', turn);
    assert.deepEqual(turn.lines, [text]);
    assert.equal(turn.delivery, 'talk');
    assert.equal(turn.emotion, 'concentration');
    assert.deepEqual(turn.effects, []);
  }
  assert.equal(ask(ctx, 'What do you do?').text, work);
  for (const question of ['Where do you live?', 'Who lives with you?', 'Tell me about your children.']) {
    const answer = ask(ctx, question);
    assert.equal(answer.text, home);
    assert.equal(answer.emotion, 'concentration');
  }
  assert.notEqual(ask(ctx, 'Do you know John?').intent, 'housemate');
  assert.notEqual(ask({ ...ctx, date: '1900-06-01' }, 'work').text, work);
  assert.notEqual(ask({ ...ctx, personId: 'glessner_john_j' }, 'work').text, work);
}
checkNelson({ id: nelsonId, year: 1904, name: 'Charles Nelson', age: 56,
  facts: [{ label: 'Born in', value: 'Sweden' }, { label: 'Work', value: 'Coachman' }],
  kin: [{ id: nelsonId, relationship: 'servant' }, { id: 'glessner_john_j', name: 'John J. Glessner', relationship: 'head' }] });

const places = [{ id: 'hotel', label: 'Sauganash Hotel', e: 0, n: 10 },
  { id: 'tavern', label: 'Green Tree Tavern', e: -30, n: 0 }];
const routes = { ...mark, here: { e: 0, n: 0 }, places };
assert.equal(ask(routes, 'Where is the Sauganash?').target.id, 'hotel');
assert.match(ask(routes, 'Show me the way to the Green Tree').text, /west/);
assert.equal(ask({ ...routes, places: [...places, { id: 'second', label: 'Green Tree Inn' }] }, 'Where is the Green Tree?').target, undefined);
assert.equal(ask({ ...routes, destination: { ...destination, trek: true } }, 'Where is the Green Tree?').target, undefined);
assert.equal(ask(routes, 'Don’t show me the way to the Green Tree').target, undefined);
const askedWay = ask(routes, 'Where is the Sauganash?');
const changedCourse = { ...routes, destination: { ...destination, trek: true } };
const here = after(routes, askedWay, 'Where exactly?');
assert.equal(here.text, askedWay.text);
assert.deepEqual(here.effects, []);
assert.equal(after(routes, here, 'Could you show me the way there?').target.id, 'hotel');
assert.equal(after(changedCourse, here, 'Show me the way there').target, undefined);
assert.deepEqual(after(changedCourse, here, 'Where exactly?').effects, []);
assert.equal(after(changedCourse, here, 'Where exactly?').gesture, 'refuse');
assert.deepEqual(after(routes, askedWay, 'Say that again').effects, []);
const task = { ...routes, orders: [{ id: 'activity:water', label: 'Fetch water' }] };
const proposal = ask(task, 'Fetch water');
assert.ok(proposal.order);
reminder(task, proposal, 'Can you repeat that?', proposal.text);
const real = read('scenes/1835.json');
const mapped = { ...routes, places: real.anchors.filter(a => real.roam_starts.ids.includes(a.id))
  .map(a => ({ id: a.id, label: a.short || a.label, e: a.local_e, n: a.local_n })) };
for (const [start, place] of [['What are the Forks?', 'forks'], ['Tell me about the Sauganash', 'sauganash']]) {
  const reply = ask(mapped, start);
  const where = after(mapped, reply, 'Where is that?');
  assert.equal(where.state.place, place);
  assert.deepEqual(where.effects, []);
  assert.equal(after(mapped, where, 'Take me there.').target.id, place);
}
const namedAnchors = new Set(Object.keys(STREETS).filter(s => s !== 'other')
  .flatMap(scene => read('scenes/' + scene + '.json').roam_starts.ids));
for (const anchor of Object.values(ANSWER_PLACES)) assert.ok(namedAnchors.has(anchor), anchor);
const trade = { ...specific, model: { ...specific.model, facts: [...specific.model.facts, { label: 'Works at', value: 'South Water Street' }] } };
assert.match(ask(trade, 'Where?', ask(trade, 'work')).text, /South Water Street/);
assert.match(ask(juliette, 'Where?', ask(juliette, 'household')).text, /north side/);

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
        if (person.id === nelsonId) checkNelson(model);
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
