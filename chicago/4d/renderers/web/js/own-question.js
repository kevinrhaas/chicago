// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3929: "Ask your own question". A visitor types a question to someone from history, and the
 * answer is made ONLY of lines the person's record already holds, in the record's own words,
 * each with its grade and the sources the record cites. Where nothing in the record answers it,
 * the answer says so ("The record doesn't say.") and names what the record can tell instead.
 *
 * The owner, 2026-11-30, of the educators' list: "and ask your own questions too is good".
 *
 * NOTHING HERE WRITES A SENTENCE ABOUT A PERSON. A line is one of:
 *   - a fact the card already shows (Work, Born, Born in, Came to America, Lived here, ...),
 *     said as its label and its value;
 *   - one sentence of their story, their research notes, their reconstructed history, the
 *     census line as the enumerator wrote it, the Blue Book line, the grounds of their name;
 *   - one entry of their household's record (a name and its place in the household), or the
 *     household's own note on when it came to the house.
 * Matching is by topic (born, from, work, home, family, staff, death, name, how we know) and by
 * the words the question and a line share. No model, no network: the question never leaves the
 * page (it is not stored or sent anywhere).
 *
 * `recordLines(m)` and `answerOwn(question, m)` are pure (tools/test_own_question.mjs reads
 * them); `ownQuestionBox(doc, {...})` draws the box the person card and the ask card share.
 */

import { t } from './strings/index.js';
import './strings/own-question.js';

export const QUESTION_MAX = 160;
const MAX_LINES = 3;

/** Topics a question can be about, in English and in Spanish (the language setting). */
const TOPIC_WORDS = {
  born: /\b(born|birth|birthday|how old|old|age|aged|young|nac[ií]\w*|naci\w*|edad|a[nñ]os)\b/i,
  from: /\b(from|birthplace|country|countries|immigra\w*|emigra\w*|(?:came|come|coming|arrive[ds]?) (?:to|over|here)|america|united states|homeland|native of|where .*born|ireland|irish|sweden|swedish|germany|german|norway|england|scotland|canada|ohio|origin|d[oó]nde naci\w*|de d[oó]nde|pa[ií]s|lleg\w*)\b/i,
  work: /\b(work|works|worked|working|job|jobs|for a living|occupation|trade|business|company|firm|employ\w*|career|profession|do all day|duties|trabaj\w*|oficio|empleo|negocio)\b/i,
  home: /\b(live|lives|lived|living in|house|home|address|street|avenue|move|moved|moving|built|stay|stayed|room|rooms|viv\w*|casa|hogar|calle|direcci[oó]n)\b/i,
  family: /\b(family|wife|husband|married|marry|marriage|children|child|son|sons|daughter|daughters|kids|baby|brother|sister|parents?|mother|father|grand\w*|familia|esposa|esposo|marido|hij[oa]s?|casad[oa]|padres?|madre)\b/i,
  staff: /\b(servants?|staff|maids?|cook|cooks|coachman|butler|helper|laundress|nurse|employees|help|sirvientes?|criad[oa]s?|cociner[oa])\b/i,
  death: /\b(die|died|dies|death|dead|buried|funeral|grave|muri\w*|muerte)\b/i,
  name: /\b(name|names|named|called|spell\w*|nombre|llama\w*)\b/i,
  known: /\b(how do (we|you) know|how sure|sure|source|sources|proof|evidence|census|record|records|true|really|real person|exist|fuente|prueba|censo|seguro)\b/i,
  day: /\b(15 august|august 15|fifteenth|massacre|battle|fight|fighting|that day|the day|hurt|wound\w*|injur\w*|kill\w*|captiv\w*|captur\w*|prisoners?|ransom\w*|surviv\w*|escap\w*|fire|burn\w*)\b/i,
};
const TOPIC_ORDER = Object.keys(TOPIC_WORDS);
const KIN_WORDS = [['children', ['son', 'daughter']], ['child', ['son', 'daughter']], ['kids', ['son', 'daughter']],
  ['parent', ['mother', 'father']], ['married', ['wife', 'husband']], ['spouse', ['wife', 'husband']],
  ['servant', ['cook', 'maid', 'coachman', 'helper']], ['staff', ['servant']]];
/** Words so common in a record (every household has a house) that sharing one says little. */
const GENERIC = new Set(['house', 'home', 'live', 'lived', 'street', 'family', 'year', 'work']);
const SHARP = new Set(['born', 'death', 'from', 'family', 'staff', 'day', 'name']);
const TOPIC_SAID = { born: 'when they were born', from: 'where they came from', work: 'their work',
  home: 'where they lived', family: 'their family', staff: 'who worked in the house', death: 'when they died',
  name: 'their name', known: 'how we know', day: 'the day itself' };

const FAMILY = new Set(['head', 'wife', 'husband', 'son', 'daughter', 'mother', 'father', 'brother', 'sister',
  'grandson', 'granddaughter', 'grandmother', 'grandfather', 'son_in_law', 'daughter_in_law', 'niece', 'nephew',
  'aunt', 'uncle', 'cousin', 'stepson', 'stepdaughter', 'mother_in_law', 'father_in_law', 'sister_in_law', 'brother_in_law']);
const STAFF = new Set(['servant', 'boarder', 'lodger', 'employee', 'household_member']);
const STOP = new Set(('a an the of to in on at for and or but is was were are be been do did does what when where who whom '
  + 'whose why how which that this these those it its he she they them his her their him you your i me my we our '
  + 'there here have has had with by from as about into than then so if not no yes can could would will shall '
  + 'tell me please much many any some ever also just very more most').split(' '));

/** A word reduced the same way on both sides: lower case, diacritics off, a plain ending off. */
function stem(w) {
  let s = String(w).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (s.length > 5) s = s.replace(/(ings?|ed|es|s)$/, '');
  return s;
}
function contentWords(text) {
  return new Set(String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .split(/[^a-z0-9']+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem));
}
/** Sentences, kept whole: a full stop inside "H. H." or "p. 4" does not end one. */
export function sentencesOf(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return [];
  const out = [];
  let from = 0;
  const re = /([.!?])["'’”)]*\s+(?=["'‘“(]?[A-Z0-9])/g;
  let m;
  while ((m = re.exec(s))) {
    const before = s.slice(Math.max(0, m.index - 4), m.index + 1);
    // Initials, "p." "pp." "St." "Mr." "Mrs." "Dr." "No." "ca." "c." are not ends.
    if (/(\b[A-Z]|\bpp?|\bSt|\bMrs?|\bDr|\bNo|\bca|\bc|\bJr|\bSr|\bvol|\bed)\.$/.test(before)) continue;
    out.push(s.slice(from, m.index + 1).trim());
    from = m.index + m[0].length;
  }
  out.push(s.slice(from).trim());
  return out.filter(Boolean);
}
const topicsOf = (text) => TOPIC_ORDER.filter((k) => TOPIC_WORDS[k].test(text));
const FACT_TOPICS = { Work: ['work'], Born: ['born'], 'Born in': ['from', 'born'], 'Came to America': ['from'],
  'Lived here': ['home'] };
const words = (s) => String(s ?? '').replace(/_/g, ' ');

/**
 * Every line the record holds for this person, as `{ text, topics, grade, from }`, from a
 * person-card model (person-card.js personModel).
 */
export function recordLines(m) {
  if (!m) return [];
  const lines = [];
  const seen = new Set();
  const add = (text, grade, from, topics = null) => {
    const s = String(text ?? '').trim();
    if (!s || seen.has(s)) return;
    seen.add(s);
    lines.push({ text: s, grade: grade ?? m.grade ?? null, from, topics: [...new Set(topics ?? topicsOf(s))] });
  };
  if (m.name) add(`Name: ${m.name}.`.replace(/\.\.$/, '.'), m.grade, 'fact', ['name']);
  for (const f of m.facts ?? []) {
    const topics = FACT_TOPICS[f.label] ?? (/^Age in /.test(f.label) ? ['born'] : /^In \d{4}$|On the scene date/.test(f.label) ? ['home'] : topicsOf(`${f.label} ${f.value}`));
    add(`${f.label}: ${f.value}.`.replace(/\.\.$/, '.'), f.grade, 'fact', topics);
  }
  // Their place in the house, where it says more than that they head it.
  if (m.place && !/^Head of/.test(m.place)) add(`In the household: ${m.place}.`, m.grade, 'fact', /staff|servant/i.test(m.place) ? ['staff', 'work'] : ['family']);
  if (m.household) add(`${m.household}.`.replace(/\.\.$/, '.'), m.grade, 'fact', ['home']);
  // The card's opening said from the enumerator's line (person-card.js censusLead), as the card says it.
  if (m.lead) for (const s of sentencesOf(m.lead)) add(s, m.grade, 'lead');
  // The card's line on the work in general (what any coachman did) is not about them: left out.
  for (const p of (m.story ?? []).filter((x) => x !== m.roleText)) for (const s of sentencesOf(p)) add(s, m.storyMark?.grade ?? m.grade, 'story');
  if (m.history && !m.historyIsStory) for (const p of m.history.paragraphs ?? []) for (const s of sentencesOf(p)) add(s, m.history.grade, 'history');
  for (const n of m.notes ?? []) for (const s of sentencesOf(n)) add(s, m.grade, 'notes');
  for (const n of m.sheetNotes ?? []) add(n.text, n.grade, 'census', ['known', ...topicsOf(n.text)]);
  if (m.census?.asWritten) add(`The ${m.census.year ?? 1900} census, as written: “${m.census.asWritten}”${m.census.relation ? `, ${m.census.relation}` : ''}.`, 'attested', 'census', ['known', 'name', ...topicsOf(m.census.asWritten)]);
  if (m.census?.reading) add(m.census.reading, m.grade, 'census', ['known', ...topicsOf(m.census.reading)]);
  if (m.printedAs?.text) add(`Printed in the ${m.printedAs.edition ? `${m.printedAs.edition} ` : ''}Blue Book as “${m.printedAs.text}”.`, 'attested', 'blue-book', ['known', 'name', 'home']);
  if (m.nameBasis?.text) for (const s of sentencesOf(m.nameBasis.text)) add(s, m.nameBasis.grade, 'name', ['name', ...topicsOf(s)]);
  if (m.fifteenth?.value) {
    add(`On 15 August 1812: ${m.fifteenth.value}.`.replace(/\.\.$/, '.'), m.fifteenth.grade, 'fact', ['day', ...topicsOf(m.fifteenth.value)]);
    for (const s of sentencesOf(m.fifteenth.note)) add(s, m.fifteenth.grade, 'notes', ['day', ...topicsOf(s)]);
  }
  for (const c of m.caveats ?? []) add(c, m.grade, 'notes', ['known', ...topicsOf(c)]);
  if (m.why?.text) add(`${m.why.title}. ${m.why.text}`.replace(/\.\. /, '. '), m.why.grade, 'why', ['known']);
  if (m.arrival?.text) for (const s of sentencesOf(m.arrival.text)) add(s, m.arrival.grade, 'household', ['home']);
  for (const k of m.kin ?? []) {
    if (!k?.name || k.id === m.id) continue;
    const rel = String(k.relationship ?? '');
    const topic = FAMILY.has(rel) ? 'family' : STAFF.has(rel) ? 'staff' : 'family';
    add(`In the household record: ${k.name}, ${words(rel) || 'of the household'}${k.occupation ? `, ${words(k.occupation)}` : ''}.`, k.grade, 'household', [topic, 'home']);
  }
  return lines;
}

/**
 * The record's answer to `question`, from the person-card model `m`.
 * @returns {{ kind: 'answer'|'none'|'empty'|'long', question: string, topics: string[],
 *   lines: {text: string, grade: string|null, from: string}[], sources: {title: string, url: string}[],
 *   can: string[] }}
 *   `can` names, in words, what the record can tell when it cannot answer (TOPIC_SAID).
 */
export function answerOwn(question, m) {
  const q = String(question ?? '').replace(/\s+/g, ' ').trim();
  const lines = recordLines(m);
  const can = TOPIC_ORDER.filter((k) => k !== 'known' && lines.some((l) => l.topics.includes(k))).map((k) => TOPIC_SAID[k]);
  const base = { question: q, topics: [], lines: [], sources: m?.sources ?? [], can };
  if (!q) return { ...base, kind: 'empty' };
  if (q.length > QUESTION_MAX) return { ...base, kind: 'long' };
  const topics = topicsOf(q);
  const asked = contentWords(q);
  // A relation asked for by its group word finds the entries that name it singly.
  for (const [w, also] of KIN_WORDS) if (asked.has(w)) for (const x of also) asked.add(x);
  // The person's own name is in most questions and in most lines: it says nothing.
  for (const w of contentWords(m?.name)) asked.delete(w);
  const scored = lines.map((l, i) => {
    const onTopic = l.topics.filter((k) => topics.includes(k)).length;
    let shared = 0;
    for (const w of contentWords(l.text)) if (asked.has(w)) shared += GENERIC.has(w) ? 0.4 : w.length >= 6 ? 1.5 : 1;
    // A fact answers its topic straight; a sentence must share a word or two besides.
    // The household's own entries answer who was in it before any sentence that names a family.
    const kinBonus = l.from === 'household' && l.text.startsWith('In the household record:') && (topics.includes('family') || topics.includes('staff')) && onTopic ? 1.5 : 0;
    const score = onTopic * (l.from === 'fact' ? 4 : 2.5) + shared + kinBonus;
    // A topic said in words few lines use (born, died, from, family, the day) is an answer by
    // itself; work and home are in too many sentences to be one without a shared word.
    const sharp = l.topics.some((k) => topics.includes(k) && SHARP.has(k));
    return { l, i, onTopic, shared, score, sharp };
  });
  const asksHow = topics.includes('known');
  const pool = scored.filter((s) => (topics.length ? (s.onTopic > 0 && (s.l.from === 'fact' || s.sharp || s.shared > 0 || s.onTopic > 1 || (asksHow && s.l.topics.includes('known'))))
    || s.shared >= 3 : s.shared >= 2.5));
  // Where some line shares the question's own words, a sentence that only shares its topic gives way.
  const sharing = pool.some((s) => s.shared > 0);
  const keep = pool.filter((s) => !sharing || s.shared > 0 || s.l.from === 'fact')
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, MAX_LINES)
    .sort((a, b) => a.i - b.i);
  if (!keep.length) return { ...base, kind: 'none', topics };
  return { ...base, kind: 'answer', topics, lines: keep.map(({ l }) => ({ text: l.text, grade: l.grade, from: l.from })) };
}

/** The suggested questions shown under the box: ones this record can answer. */
export function suggestedQuestions(m, n = 3) {
  const lines = recordLines(m);
  const ask = { work: 'suggest.work', born: 'suggest.born', from: 'suggest.from', home: 'suggest.home',
    family: 'suggest.family', death: 'suggest.death', known: 'suggest.known' };
  return Object.keys(ask).filter((k) => lines.some((l) => l.topics.includes(k))).slice(0, n).map((k) => t(`own-question.${ask[k]}`));
}

const GRADE_WORD = { attested: 'Attested', inferred: 'Inferred', reconstructed: 'Reconstructed' };

/**
 * The box: a heading, one line on how it answers, a text field and Ask, suggested questions,
 * and the answer under them (a live region).
 * @param {Document} doc
 * @param {object} o
 * @param {() => (object|null|Promise<object|null>)} o.model   the person-card model, when read
 * @param {(doc: Document, grade: string) => Node} [o.dot]      a grade's dot, as the card draws it
 * @param {string} [o.cls]                                     extra class for where it sits
 */
export function ownQuestionBox(doc, { model, dot = null, cls = '', heading = 'h3', key = null, onAnswer = null } = {}) {
  const make = (tag, c, text) => { const n = doc.createElement(tag); if (c) n.className = c; if (text != null) n.textContent = text; return n; };
  const box = make('section', `own-question${cls ? ` ${cls}` : ''}`);
  box.dataset.ownQuestion = '';
  const h = make(heading, 'insp-h own-question-h', t('own-question.title'));
  const how = make('p', 'own-question-how', t('own-question.how'));
  const form = make('form', 'own-question-form');
  form.setAttribute('novalidate', '');
  form.setAttribute('autocomplete', 'off');
  const id = `own-question-${++seq}`;
  const label = make('label', 'visually-hidden', t('own-question.label'));
  label.htmlFor = id;
  const input = make('input', 'own-question-input');
  // T-4809. This searches the local record, like the People search.
  // Keep it out of personal-data completion even when the card redraws.
  input.type = 'search';
  input.id = id;
  input.maxLength = QUESTION_MAX;
  input.autocomplete = 'off';
  input.setAttribute('enterkeyhint', 'search');
  input.placeholder = t('own-question.placeholder');
  const go = make('button', 'setting-button own-question-go', t('own-question.ask'));
  go.type = 'submit';
  form.append(label, input, go);
  const tries = make('div', 'own-question-tries');
  const out = make('div', 'own-question-answer');
  out.setAttribute('role', 'status');
  out.setAttribute('aria-live', 'polite');
  box.append(h, how, form, tries, out);
  // The box's own clicks are its own: a card's pane that opens a person on any click inside it
  // (Inspect's People tab) would otherwise draw the card again under the visitor's question.
  box.addEventListener('click', (e) => { e?.stopPropagation?.(); });

  const markOf = (grade) => {
    if (!grade) return null;
    if (dot) return dot(doc, grade);
    const s = make('span', `own-question-grade grade-${grade}`, GRADE_WORD[grade] ?? grade);
    return s;
  };
  async function ask(text) {
    if (key) { kept.delete(key); kept.set(key, String(text ?? '')); while (kept.size > 20) kept.delete(kept.keys().next().value); }
    const m = await model();
    const a = answerOwn(text, m);
    onAnswer?.(a);
    const parts = [];
    if (a.kind === 'empty') { shown(make('p', 'own-question-none', t('own-question.empty'))); return a; }
    if (a.kind === 'long') { shown(make('p', 'own-question-none', t('own-question.long', { n: QUESTION_MAX }))); return a; }
    parts.push(make('p', 'own-question-you', t('own-question.youAsked', { q: a.question })));
    if (a.kind === 'answer') {
      parts.push(make('p', 'nav-k own-question-said', t('own-question.said')));
      const list = make('ul', 'own-question-lines');
      for (const l of a.lines) {
        const li = make('li', 'own-question-line');
        li.dataset.from = l.from;
        if (l.grade) li.dataset.grade = l.grade;
        const mark = markOf(l.grade);
        const q = make('q', null, l.text);
        if (mark) li.append(mark, ' ');
        li.append(q);
        if (l.grade) li.append(make('span', 'visually-hidden', ` (${GRADE_WORD[l.grade] ?? l.grade})`));
        list.append(li);
      }
      parts.push(list);
      if (a.sources.length) {
        const from = make('p', 'own-question-sources');
        from.append(t(a.sources.length === 1 ? 'own-question.sourceOne' : 'own-question.sources', { n: a.sources.length }), ' ');
        a.sources.forEach((s, i) => {
          if (i) from.append('; ');
          if (s.url) { const link = make('a', null, s.title); link.href = s.url; link.target = '_blank'; link.rel = 'noopener'; from.append(link); }
          else from.append(s.title);
        });
        parts.push(from);
      }
    } else {
      parts.push(make('p', 'own-question-none', t('own-question.none')));
      if (a.can.length) parts.push(make('p', 'own-question-can', t('own-question.can', { list: listWords(a.can) })));
    }
    shown(...parts);
    return a;
  }
  /**
   * Kevin 2026-12-07 ("When were they born?" on the ask card showed only "You asked: ..."): the
   * box sits under the five questions in a card body that scrolls, so the answer was drawn below
   * the fold and looked like none. The answer is brought into view as it is shown.
   */
  function shown(...parts) {
    out.replaceChildren(...parts);
    try { out.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); } catch { /* a document without layout */ }
  }
  // A tap on a button need not move focus in WebKit. End the edit before
  // scrolling the answer into view. Keep empty submissions ready to type.
  function submitQuestion(text) {
    if (text.trim() && doc.activeElement === input) {
      // Move to a real, non-editing control within the gesture. Don't wait
      // for the record or take focus back from a different control.
      go.focus({ preventScroll: true });
      if (doc.activeElement === input) input.blur();
    }
    void ask(text);
  }
  form.addEventListener('submit', (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    submitQuestion(input.value);
  });
  // Typing in the box is typing, not walking: keys stay in the field.
  input.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation?.(); });
  input.addEventListener('keyup', (e) => { if (e.key !== 'Escape') e.stopPropagation?.(); });

  // The card drawn again (its record read, a story loaded) keeps the question asked on it.
  if (key && kept.has(key)) { input.value = kept.get(key); if (input.value) void ask(input.value); }
  Promise.resolve(model()).then((m) => {
    const sug = m ? suggestedQuestions(m) : [];
    if (!sug.length) return;
    tries.append(make('span', 'nav-k', t('own-question.try')));
    for (const s of sug) {
      const b = make('button', 'own-question-try', s);
      b.type = 'button';
      b.addEventListener('click', (e) => { e?.stopPropagation?.(); input.value = s; submitQuestion(s); });
      tries.append(b);
    }
  }).catch(() => {});
  return Object.assign(box, { ownQuestion: { ask, input } });
}
let seq = 0;
/** The last question asked of each person on this page (never stored or sent), a few at most. */
const kept = new Map();
function listWords(xs) {
  if (xs.length < 2) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}
