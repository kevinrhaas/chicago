/**
 * test_own_question.mjs — Ask your own question (T-3929; renderers/web/js/own-question.js).
 *
 * Holds: the answer to a typed question is made only of the person's record, in its own words
 * (every sentence it gives is found word for word in the household record or the written story;
 * every fact is a fact the card shows); a question the record cannot answer says so and names
 * what it can; the questions a teacher would expect land on the right lines for real people in
 * 1812 and 1904; an empty or over-long question is refused; the box draws, answers on submit
 * and on a suggested question, keeps typing out of the walk keys, and the person card and the
 * ask card carry it.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { personModel } from '../renderers/web/js/person-card.js';
import { answerOwn, recordLines, sentencesOf, suggestedQuestions, ownQuestionBox, QUESTION_MAX } from '../renderers/web/js/own-question.js';
import { t } from '../renderers/web/js/strings/index.js';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const scenes = {};
function scene(year) {
  if (scenes[year]) return scenes[year];
  const dir = read(`data/sidecars/${year}/people.json`);
  const rr = String(dir.residents_root ?? `data/residents_${year}`);
  let stories = {};
  try { stories = read(`${rr}/stories.json`).stories ?? {}; } catch { /* a scene without written stories */ }
  return (scenes[year] = { dir, rr, stories, files: new Map() });
}
function modelOf(year, id) {
  const s = scene(year);
  const row = s.dir.people.find((r) => r.id === id);
  if (!row?.file) return null;
  let household = s.files.get(row.file);
  if (household === undefined) {
    try { household = read(`${s.rr}/${row.file}`); } catch { household = null; }
    s.files.set(row.file, household);
  }
  const person = household?.persons?.find((p) => p.id === id);
  if (!person) return null;
  const told = s.stories[id] ?? null;
  return { m: personModel({ row, person, household, sceneYear: Number(year), told }), household, told };
}
/** Every string the record holds for a person: its household file and its written story. */
function strings(x, out = []) {
  if (typeof x === 'string') out.push(x.replace(/\s+/g, ' '));
  else if (Array.isArray(x)) x.forEach((v) => strings(v, out));
  else if (x && typeof x === 'object') Object.values(x).forEach((v) => strings(v, out));
  return out;
}
function assertFromTheRecord(got, a, label) {
  const corpus = strings([got.household, got.told]).join('\n');
  const facts = new Set([`Name: ${got.m.name}.`.replace(/\.\.$/, '.'), ...got.m.facts.map((f) => `${f.label}: ${f.value}.`.replace(/\.\.$/, '.'))]);
  for (const l of a.lines) {
    if (l.from === 'fact') {
      assert.ok(facts.has(l.text) || l.text.startsWith('In the household: ') || corpus.includes(l.text.replace(/\.$/, '')) || l.text.startsWith('On 15 August 1812: '),
        `${label}: the fact line is a fact the card shows: ${l.text}`);
      continue;
    }
    if (l.from === 'household' && l.text.startsWith('In the household record: ')) {
      const name = l.text.slice('In the household record: '.length).split(',')[0];
      assert.ok(got.household.persons.some((p) => p.name === name), `${label}: the household lists ${name}`);
      continue;
    }
    if (l.from === 'census' && /^The \d{4} census, as written: /.test(l.text)) {
      const q = l.text.match(/“(.*)”/)?.[1];
      assert.ok(q && corpus.includes(q), `${label}: the census line as written is in the record: ${l.text}`);
      continue;
    }
    if (l.from === 'blue-book' || l.from === 'why') continue;   // said as the card says them
    if (l.from === 'lead') { assert.ok(String(got.m.lead).replace(/\s+/g, ' ').includes(l.text), `${label}: the card's own census lead`); continue; }
    assert.ok(corpus.includes(l.text.replace(/\s+/g, ' ')), `${label}: a sentence of the record, word for word: ${l.text}`);
  }
}

// ---- sentences: initials and page references do not end one ----------------------------------
assert.deepEqual(sentencesOf('In 1885 he asked H. H. Richardson for a house. The family slept here (HABS data p. 4). Then more.'),
  ['In 1885 he asked H. H. Richardson for a house.', 'The family slept here (HABS data p. 4).', 'Then more.']);
assert.deepEqual(sentencesOf(''), []);

// ---- John J. Glessner, 1904 -----------------------------------------------------------------
const jj = modelOf('1904', 'glessner_john_j');
assert.ok(jj, 'John J. Glessner has a record');
const ask = (got, q) => { const a = answerOwn(q, got.m); assertFromTheRecord(got, a, q); return a; };
let a = ask(jj, 'When was he born?');
assert.equal(a.kind, 'answer');
assert.ok(a.lines.some((l) => l.text === 'Born: 1843.'), 'born: the Born fact');
a = ask(jj, 'What did he do for a living?');
assert.ok(a.lines.some((l) => /Farm machinery/i.test(l.text)), 'work: his work');
a = ask(jj, 'Who was his wife?');
assert.deepEqual(a.lines.map((l) => l.text), ['In the household record: Frances M. Glessner, wife.'], 'wife: the household entry alone');
a = ask(jj, 'Did he have children?');
assert.ok(a.lines.some((l) => /, son\.$/.test(l.text)) && a.lines.some((l) => /, daughter\.$/.test(l.text)), 'children: the son and the daughter');
assert.ok(!a.lines.some((l) => /, wife\.$/.test(l.text)), 'children: not the wife');
a = ask(jj, 'When did he die?');
assert.ok(a.lines.some((l) => /1936/.test(l.text)), 'death: the year he died');
a = ask(jj, 'Did he have servants?');
assert.ok(a.lines.length && a.lines.every((l) => /servant/.test(l.text)), 'staff: the household staff');
a = ask(jj, 'Who designed his house?');
assert.ok(a.lines.some((l) => /Richardson/.test(l.text)), 'the house: the sentence that names its architect');
a = ask(jj, 'What was his favorite food?');
assert.equal(a.kind, 'none', 'a question the record cannot answer');
assert.equal(a.lines.length, 0, 'nothing invented');
assert.ok(a.can.includes('their work') && a.can.includes('when they were born'), 'and it says what the record can tell');
a = ask(jj, '¿Cuándo nació?');
assert.ok(a.lines.some((l) => l.text === 'Born: 1843.'), 'a question in Spanish finds the same line');
assert.equal(answerOwn('', jj.m).kind, 'empty');
assert.equal(answerOwn('   ', jj.m).kind, 'empty');
assert.equal(answerOwn('x'.repeat(QUESTION_MAX + 1), jj.m).kind, 'long');
assert.equal(answerOwn('When was he born?', null).kind, 'none', 'no record: nothing to answer from');
assert.ok(suggestedQuestions(jj.m).length > 0 && suggestedQuestions(jj.m).every((q) => answerOwn(q, jj.m).kind === 'answer'),
  'every suggested question is one the record answers');

// ---- Charles Nelson, the Glessners' coachman (a census reading, inferred) ---------------------
const cn = modelOf('1904', 'pa1904_glessner_john_j_c1900_charles_nelson');
a = ask(cn, 'Where are you from?');
assert.ok(a.lines.some((l) => /Sweden/.test(l.text)), 'from: Sweden');
assert.ok(a.lines.every((l) => l.grade), 'each line carries its grade');
a = ask(cn, 'When did you come to America?');
assert.ok(a.lines.some((l) => /1871/.test(l.text)), 'came over: 1871');
assert.ok(!a.lines.some((l) => /John Glessner had come/.test(l.text)), "not the household's own arrival");
a = ask(cn, 'What was your job?');
assert.ok(a.lines.some((l) => /Coachman/i.test(l.text)));

// ---- Nathan Heald, 1812 ---------------------------------------------------------------------
const nh = modelOf('1812', 'heald_nathan');
a = ask(nh, 'Were you hurt?');
assert.ok(a.lines.some((l) => /shot in the thigh/.test(l.text)), 'the day: his wounds, as the record has them');
a = ask(nh, 'Who was your wife?');
assert.ok(a.lines.some((l) => /Rebekah/.test(l.text)));

// ---- a sweep: whatever is asked of anyone, every line is the record's own ---------------------
const QUESTIONS = ['When were you born?', 'Where are you from?', 'What was your work?', 'Where did you live?',
  'Who was in your family?', 'Who worked in the house?', 'When did you die?', 'What is your name?', 'How do we know?',
  'What happened on 15 August?', 'Did you like the lake?', 'How much were you paid?'];
let people = 0, answered = 0, lines = 0;
for (const year of ['1812', '1835', '1904']) {
  const rows = scene(year).dir.people;
  const step = Math.max(1, Math.floor(rows.length / 140));
  for (let i = 0; i < rows.length; i += step) {
    const got = modelOf(year, rows[i].id);
    if (!got) continue;
    people++;
    const all = recordLines(got.m);
    assert.equal(new Set(all.map((l) => l.text)).size, all.length, `${rows[i].id}: no line twice`);
    for (const q of QUESTIONS) {
      const r = answerOwn(q, got.m);
      assert.ok(['answer', 'none'].includes(r.kind));
      assert.ok(r.lines.length <= 3, 'three lines at most');
      if (r.kind === 'answer') answered++;
      lines += r.lines.length;
      assertFromTheRecord(got, r, `${year} ${rows[i].id} "${q}"`);
    }
  }
}
assert.ok(people > 300, `swept ${people} people`);
console.log(`own question: ${people} people swept, ${answered} answers, ${lines} lines, every one from the record`);

// ---- the box -------------------------------------------------------------------------------
const make = (tag) => ({
  tagName: tag.toUpperCase(), children: [], dataset: {}, attributes: {}, listeners: {}, className: '', textContent: '', value: '', hidden: false,
  append(...k) { this.children.push(...k.map((x) => (typeof x === 'string' ? { text: x } : x))); },
  replaceChildren(...k) { this.children = []; this.append(...k); },
  setAttribute(k, v) { this.attributes[k] = v; }, addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
});
const doc = { createElement: make };
const box = ownQuestionBox(doc, { model: () => jj.m });
const find = (n, fn) => (fn(n) ? n : (n.children ?? []).map((k) => find(k, fn)).find(Boolean) ?? null);
const form = find(box, (n) => n.tagName === 'FORM');
const input = find(box, (n) => n.tagName === 'INPUT');
const out = find(box, (n) => n.className === 'own-question-answer');
assert.equal(out.attributes.role, 'status', 'the answer is said as it arrives');
assert.equal(input.maxLength, QUESTION_MAX);
assert.equal(input.type, 'search');
assert.equal(input.autocomplete, 'off');
assert.equal(input.attributes.enterkeyhint, 'search');
const askButton = find(form, n => n.type === 'submit');
askButton.focus = opts => { assert.equal(opts.preventScroll, true); doc.activeElement = askButton; };
doc.activeElement = input;
for (const fn of form.listeners.submit) fn({ preventDefault() {} });
assert.equal(doc.activeElement, input, 'an empty search is still editable');
await new Promise(r => setTimeout(r, 0));
assert.ok(find(box, (n) => n.tagName === 'LABEL')?.htmlFor === input.id, 'the field has its label');
const text = (n) => (n.text ?? n.textContent ?? '') + (n.children ?? []).map(text).join('');
input.value = 'When was he born?';
let stopped = false;
for (const fn of form.listeners.submit) fn({ preventDefault() {}, stopPropagation() { stopped = true; } });
await new Promise((r) => setTimeout(r, 0));
assert.ok(stopped, 'the submit stays in the box');
assert.equal(doc.activeElement, askButton, 'successful submission moves out of editing');
assert.ok(text(out).includes(t('own-question.said')) && text(out).includes('Born: 1843.'), 'the record says, quoted');
assert.ok(text(out).includes(t('own-question.youAsked', { q: 'When was he born?' })));
input.value = 'What was his favourite colour?';
for (const fn of form.listeners.submit) fn({ preventDefault() {}, stopPropagation() {} });
await new Promise((r) => setTimeout(r, 0));
assert.ok(text(out).includes(t('own-question.none')), "the record doesn't say");
let walked = false;
for (const fn of input.listeners.keydown) fn({ key: 'w', stopPropagation() { walked = true; } });
assert.ok(walked, 'typing w in the box does not walk');
await new Promise((r) => setTimeout(r, 0));
const tries = find(box, (n) => n.className === 'own-question-tries');
const first = tries.children.find((k) => k.tagName === 'BUTTON');
assert.ok(first, 'suggested questions are drawn');
for (const fn of first.listeners.click) fn({ stopPropagation() {} });
await new Promise((r) => setTimeout(r, 0));
assert.equal(input.value, first.textContent);
assert.ok(text(out).includes(t('own-question.said')), 'a suggested question is answered');

// The card drawn again keeps the question; the box's clicks stay in the box.
const k1 = ownQuestionBox(doc, { model: () => jj.m, key: 'glessner_john_j' });
await k1.ownQuestion.ask('When did he die?');
const k2 = ownQuestionBox(doc, { model: () => jj.m, key: 'glessner_john_j' });
assert.equal(k2.ownQuestion.input.value, 'When did he die?', 'redrawn, the question is still there');
await new Promise((r) => setTimeout(r, 0));
assert.ok(text(find(k2, (n) => n.className === 'own-question-answer')).includes('1936'), 'and its answer');
let bubbled = true;
for (const fn of k2.listeners.click) fn({ stopPropagation() { bubbled = false; } });
assert.equal(bubbled, false, 'a click in the box does not reach the card under it');

// ---- where it sits --------------------------------------------------------------------------
const js = (f) => fs.readFileSync(path.join(root, 'renderers/web/js', f), 'utf8');
assert.match(js('person-card.js'), /if \(m\.read\) \{\s*const sec = ownQuestionBox/, 'the person card carries the box once the record is read');
assert.match(js('ask-card.js'), /ownQuestionBox\(doc, \{ model: \(\) => m/, 'the ask card carries it under the five');
assert.match(js('main.js'), /record: \(id\) => personRecordModel\(id\)/, 'the town hands the ask card the record');
assert.doesNotMatch(js('own-question.js'), /fetch\(|localStorage|sendBeacon|XMLHttpRequest/, 'the question is never sent or kept');
console.log('test_own_question: ok');
