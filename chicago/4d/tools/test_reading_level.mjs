#!/usr/bin/env node
// T-3645 (owner, 2026-11-17: "a person can set a grade level age level in their settings and
// then the cards they read about people etc are targeted at their age level ... there would be
// a tab to read the different levels of all of the cards, the default level is the highest
// level"): the reader's ages, kept on the device and the account; a card's age tabs over a
// small hand-made DOM; a jaunt's other tellings as its table; and the scene table the app
// fetches, as tools/reading_levels.py writes it. No browser: the smoke opens a card in a page.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  LEVELS, LEVEL_IDS, WRITTEN, levelOfGrade, gradeOfLevel, levelOfGroup, createReadingChoice, readerFields, remoteAges, READER_FIELDS,
  syncReading, tableOf, addTable, clearTables, lookup, wordsAt, tellingTable, readingTabs, levelledIn, forgetAge, openingAge, keyOf, slotOf,
} from '../renderers/web/js/reading-level.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const mem = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

// ---- the ages -----------------------------------------------------------------------------
assert.deepEqual(LEVEL_IDS, ['8-10', '11-13', '14-15', '16-17', '18+'], 'the five ages the Jaunts menu offers (T-3640)');
assert.deepEqual(LEVELS.map((l) => l.grade), ['3-5', '6-8', '9-10', '11-12', null]);
assert.equal(levelOfGrade('9-10'), '14-15'); assert.equal(levelOfGrade('K-2'), '8-10'); assert.equal(gradeOfLevel('11-13'), '6-8');

// ---- the choice: one or several, kept on the device, every view told ------------------------
{
  const store = mem();
  const c = createReadingChoice({ storage: store });
  assert.deepEqual(c.get(), [], 'none chosen at first');
  assert.equal(c.top(), WRITTEN, 'none chosen: the words as written');
  const seen = [];
  c.subscribe((ages, from) => seen.push([ages.join(), from]));
  c.toggle('14-15'); c.toggle('8-10');
  assert.deepEqual(c.get(), ['8-10', '14-15'], 'several ages, kept youngest first');
  assert.equal(c.top(), '14-15', 'the highest chosen');
  assert.deepEqual(JSON.parse(store.getItem('chicago4d.reading.ages')), ['8-10', '14-15'], 'kept on this device');
  assert.deepEqual(createReadingChoice({ storage: store }).get(), ['8-10', '14-15'], 'and read back on the next visit');
  c.toggle('8-10');
  assert.deepEqual(c.get(), ['14-15'], 'a second tap lets an age go');
  assert.equal(c.set(['14-15']), false, 'no change, nobody told');
  c.set(['nine', '16-17', '16-17']);
  assert.deepEqual(c.get(), ['16-17'], 'unknown ages and repeats are dropped');
  assert.deepEqual(seen.map((s) => s[1]), ['reader', 'reader', 'reader', 'reader']);
  const refused = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const r = createReadingChoice({ storage: refused });
  r.toggle('11-13');
  assert.deepEqual(r.get(), ['11-13'], 'refused storage: the choice still holds for the visit');
}

// ---- the account: readers/<uid>, its fields the rule allows ----------------------------------
{
  assert.deepEqual(READER_FIELDS, ['ages', 'at']);
  const fields = readerFields(['14-15', '8-10'], new Date('2026-11-17T12:00:00Z'));
  assert.deepEqual(Object.keys(fields), READER_FIELDS, 'only the fields the rule lists');
  assert.deepEqual(remoteAges({ fields }), ['8-10', '14-15']);
  assert.equal(remoteAges({ fields: {} }), null);
  // docs/SIGN-IN.md's rule names exactly these fields, so a new one cannot ship without its rule.
  const rule = read('docs/SIGN-IN.md').match(/match \/readers\/\{uid\}[\s\S]*?hasOnly\(\[([^\]]*)\]\)/);
  assert(rule, 'docs/SIGN-IN.md carries the readers/{uid} rule');
  assert.deepEqual(rule[1].split(',').map((s) => s.trim().replace(/'/g, '')), READER_FIELDS, 'the rule allows exactly the fields written');

  const calls = [];
  const fetchFn = async (url, opts = {}) => {
    calls.push([opts.method ?? 'GET', url, opts.body ? JSON.parse(opts.body) : null, opts.headers?.Authorization]);
    if ((opts.method ?? 'GET') === 'GET') return { ok: true, status: 200, json: async () => ({ fields: readerFields(['11-13']) }) };
    return { ok: true, status: 200 };
  };
  const account = { uid: 'u1', idToken: async () => 'tok' };
  const c = createReadingChoice({ storage: mem() });
  c.set(['8-10']);
  const res = await syncReading({ choice: c, account, projectId: 'p', fetchFn });
  assert.deepEqual(res, { synced: true, from: 'account' });
  assert.deepEqual(c.get(), ['11-13'], 'the account\'s ages win: they were set on another device');
  assert.match(calls[0][1], /\/documents\/readers\/u1$/); assert.equal(calls[0][3], 'Bearer tok');
  c.toggle('16-17');
  await new Promise((r) => setTimeout(r, 0));
  const put = calls.find((x) => x[0] === 'PATCH');
  assert(put, 'a change is written to the account');
  assert.match(put[1], /updateMask\.fieldPaths=ages&updateMask\.fieldPaths=at$/);
  assert.deepEqual(remoteAges(put[2]), ['11-13', '16-17']);

  const none = [];
  const empty = async (url, opts = {}) => { none.push(opts.method ?? 'GET'); return (opts.method ?? 'GET') === 'GET' ? { ok: false, status: 404 } : { ok: true, status: 200 }; };
  const d = createReadingChoice({ storage: mem() }); d.set(['14-15']);
  assert.deepEqual(await syncReading({ choice: d, account, projectId: 'p', fetchFn: empty }), { synced: true, from: 'device' });
  assert.deepEqual(none, ['GET', 'PATCH'], 'an account with none takes this device\'s');
  const warn = console.warn; console.warn = () => {};
  const shut = async () => ({ ok: false, status: 403 });
  const e = createReadingChoice({ storage: mem() }); e.set(['8-10']);
  assert.equal((await syncReading({ choice: e, account, projectId: 'p', fetchFn: shut })).synced, true);
  assert.deepEqual(e.get(), ['8-10'], 'a refused account (the rule not pasted yet) leaves the device\'s choice');
  console.warn = warn;
  assert.equal((await syncReading({ choice: e, account: null, projectId: 'p', fetchFn })).synced, false, 'nobody signed in: device only');
}

// ---- the words at an age ----------------------------------------------------------------------
{
  const entry = { own: '14-15', levels: { '8-10': 'young', '16-17': 'older' } };
  assert.equal(wordsAt(entry, 'own', '14-15'), 'own');
  assert.equal(wordsAt(entry, 'own', '8-10'), 'young');
  assert.equal(wordsAt(entry, 'own', '11-13'), 'own', 'an age not written: the nearest older one written');
  assert.equal(wordsAt(entry, 'own', '18+'), 'older', 'past the oldest written: the nearest younger');
  const t = tableOf([{ text: '  Two  words. ', own: '11-13', levels: { '8-10': 'Two.', '11-13': 'same age: dropped' } }, { text: 'none', levels: {} }]);
  assert.equal(t.size, 1, 'an entry with no other age is not a table row');
  assert.deepEqual(t.get('Two words.'), { own: '11-13', levels: { '8-10': 'Two.' } }, 'keyed with its spaces run together; its own age is not a level');
  const long = 'A long note. '.repeat(20), longer = long + 'And one more.';
  const lt = tableOf([{ text: long, levels: { '8-10': 'Short.' } }, { text: longer, levels: { '8-10': 'Shorter.' } }]);
  assert.ok([...lt.keys()].every((k) => k.startsWith('#') && k.length < 30), 'a long key is held as its hash, not the note');
  assert.equal(lt.get(slotOf(keyOf(long))).levels['8-10'], 'Short.');
  assert.equal(lt.get(slotOf(keyOf(` ${longer}  `))).levels['8-10'], 'Shorter.', 'two long notes keep two rows; spacing does not matter');
}

// ---- the tabs, over a small DOM ----------------------------------------------------------------
function makeDoc() {
  const doc = { createElement: (tag) => element(tag), createTextNode: (t) => text(t) };
  function text(t) { return { nodeType: 3, data: String(t), parentNode: null, get textContent() { return this.data; } }; }
  function element(tag) {
    const fns = {};
    const el = {
      nodeType: 1, tagName: tag.toUpperCase(), childNodes: [], parentNode: null, dataset: {}, attrs: {}, ownerDocument: doc,
      className: '', title: '', type: '', hidden: false, isConnected: true,
      get classList() { const self = this; return { add: (c) => { self.className = `${self.className} ${c}`.trim(); }, contains: (c) => self.className.split(/\s+/).includes(c) }; },
      get textContent() { return this.childNodes.map((c) => c.textContent).join(''); },
      set textContent(v) { this.childNodes = []; this.append(String(v)); },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
      append(...cs) { for (const c of cs) { const n = typeof c === 'string' ? text(c) : c; n.parentNode = el; el.childNodes.push(n); } },
      prepend(...cs) { const old = el.childNodes; el.childNodes = []; el.append(...cs); el.childNodes.push(...old); },
      replaceChildren(...cs) { el.childNodes = []; el.append(...cs); },
      after(n) { const p = el.parentNode; const i = p.childNodes.indexOf(el); n.parentNode = p; p.childNodes.splice(i + 1, 0, n); },
      remove() { const p = el.parentNode; if (p) p.childNodes.splice(p.childNodes.indexOf(el), 1); el.parentNode = null; },
      matches(sel) { return sel.split(',').map((s) => s.trim()).some((s) => (s.startsWith('.') ? el.className.split(/\s+/).includes(s.slice(1)) : s.startsWith('[') ? s.slice(1, -1) in el.attrs : el.tagName === s.toUpperCase())); },
      querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.childNodes) if (c.nodeType === 1) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(el); return out; },
      querySelector(sel) { return el.querySelectorAll(sel)[0] ?? null; },
      addEventListener(t, fn) { (fns[t] ??= []).push(fn); },
      click() { for (const fn of fns.click ?? []) fn({ stopPropagation() {} }); },
    };
    return el;
  }
  return doc;
}
{
  clearTables();
  const doc = makeDoc();
  const card = doc.createElement('article');
  const head = doc.createElement('header'); head.append('Mattie Williamson');
  const p1 = doc.createElement('p'); const dot = doc.createElement('span'); dot.className = 'dot';
  p1.append(dot, 'She came to the Glessners as a maid.');
  const p2 = doc.createElement('p'); p2.append('A line nobody rewrote.');
  const key = doc.createElement('button'); key.append('She came to the Glessners as a maid.');
  card.append(head, p1, p2, key);
  const choice = createReadingChoice({ storage: mem() });
  assert.equal(readingTabs(card, { after: head, choice }), WRITTEN, 'no table: no tabs');
  assert.equal(card.querySelectorAll('.reading-tabs').length, 0);

  const drop = addTable([{ text: 'She came to the Glessners as a maid.', own: '14-15', levels: { '8-10': 'She worked for the Glessners as a maid.', '16-17': 'She entered the Glessners\' service as a maid.' } }]);
  // A table landing redraws every card already open (the scene's file arrives after the first card).
  assert.equal(card.querySelectorAll('.reading-tabs').length, 0, 'no age tabs by default');
  choice.set(['14-15']);
  readingTabs(card, { after: head, choice });
  const row = card.querySelectorAll('.reading-tabs')[0];
  assert(row, 'the table landed: the open card has its age tabs');
  assert.equal(card.childNodes.indexOf(row), 1, 'under the card\'s head');
  const tabs = row.querySelectorAll('.reading-tab');
  assert.deepEqual(tabs.map((t) => t.textContent), ['8–10', '14–15', '16–17'], 'one tab for each age the card is written at, youngest first');
  assert.equal(tabs.find((t) => t.getAttribute('aria-selected') === 'true').dataset.readingAge, '14-15', 'the requested edition is selected');
  assert.equal(p1.childNodes[0], dot, 'the grade dot beside the words stays');
  tabs[0].click();
  assert.equal(p1.textContent, 'She worked for the Glessners as a maid.', 'a tab swaps the words in place');
  assert.equal(p1.childNodes[0], dot, '…and only the words');
  assert.equal(p2.textContent, 'A line nobody rewrote.', 'a line with no other age is left as it is');
  assert.equal(key.textContent, 'She came to the Glessners as a maid.', 'a key\'s own label is never rewritten');
  assert.equal(tabs[0].getAttribute('aria-selected'), 'true');
  tabs[1].click();
  assert.equal(p1.textContent, 'She came to the Glessners as a maid.', 'its own age gives the words as written back');

  forgetAge(card);
  choice.set(['8-10', '11-13']);
  readingTabs(card, { after: head, choice });
  assert.equal(card.querySelectorAll('.reading-tabs').length, 1, 'redrawn: the same row, not a second');
  assert.equal(card.dataset.readingAge, '14-15', 'chosen 8–10 and 11–13: the highest chosen, 11–13, is not written; the nearest older age is');
  assert(card.querySelectorAll('.reading-tab').find((t) => t.dataset.readingAge === '8-10').className.includes('reading-tab-yours'), 'the reader\'s own ages are marked');
  forgetAge(card);
  choice.set(['8-10']);
  readingTabs(card, { after: head, choice });
  assert.equal(p1.textContent, 'She worked for the Glessners as a maid.', 'chosen 8–10: the card opens at 8–10');
  forgetAge(card);
  choice.set(['18+']);
  readingTabs(card, { after: head, choice });
  assert.equal(card.querySelectorAll('.reading-tabs').length, 0, 'Adult hides school options');
  assert.equal(p1.textContent, 'She came to the Glessners as a maid.', 'Adult restores the original');
  assert.equal(openingAge(['8-10', '14-15'], choice), '14-15');
  choice.set(['8-10', '18+']);
  assert.equal(openingAge(['8-10', '14-15', '16-17'], choice), '8-10', 'Adult and 8–10, no Adult words: the next chosen age');
  choice.set(['18+']);
  assert.equal(openingAge(['8-10', '11-13', '16-17', '18+'], choice), '18+', 'Adult words written: Adult');

  // A card retold only for younger readers: its own words are every older reader's too ("11+").
  const drop2 = addTable([{ text: 'A line nobody rewrote.', own: '11-13', levels: { '8-10': 'A plain line.' } }]);
  const p3 = doc.createElement('article'); const q = doc.createElement('p'); q.append('A line nobody rewrote.'); p3.append(q);
  choice.set(['16-17']);
  readingTabs(p3, { choice });
  const t3 = p3.querySelectorAll('.reading-tab');
  assert.deepEqual(t3.map((t) => t.textContent), ['8–10', '11+'], 'the oldest tab, its own words, says every older age reads it');
  assert.equal(t3[1].getAttribute('aria-label'), 'Ages 11 and over');
  assert.equal(p3.dataset.readingAge, '11-13', 'chosen 16–17: the card as written');
  assert(t3[1].className.includes('reading-tab-yours'), '…marked as the reader\'s');
  drop2();
  drop();
  assert.equal(card.querySelectorAll('.reading-tabs').length, 0, 'the table gone: the row goes');
  assert.equal(p1.textContent, 'She came to the Glessners as a maid.', '…and the words as written come back');
  assert.equal(lookup('She came to the Glessners as a maid.'), null);

  // A Design-tab line keeps its last word and grade dot in a span of their own, so the two never
  // part at a wrap (inspect-design.js `tailed`); the tabs read and say the line as one string.
  const dropLine = addTable([{ text: 'Its roof is a hipped roof of Pennsylvania slate.', own: '11-13', levels: { '8-10': 'Its roof slopes on all four sides. It is slate.' } }]);
  const pane = doc.createElement('section');
  const li = doc.createElement('li'); li.dataset.readingLine = '';
  const tail = doc.createElement('span'); tail.className = 'sg-tail'; const gd = doc.createElement('i'); gd.className = 'fact-dot';
  tail.append('slate.', gd); li.append('Its roof is a hipped roof of Pennsylvania ', tail); pane.append(li);
  choice.set(['8-10']);
  readingTabs(pane, { into: pane, choice });
  assert.equal(li.textContent, 'Its roof slopes on all four sides. It is slate.', 'a split line is said at the age as one string');
  assert.equal(tail.childNodes[0].data, 'slate.', '…its last word still in the tail');
  assert.equal(tail.childNodes[1], gd, '…beside its grade dot');
  pane.querySelectorAll('.reading-tab').find((b) => b.dataset.readingAge === '11-13').click();
  assert.equal(li.textContent, 'Its roof is a hipped roof of Pennsylvania slate.', '…and given back as written');
  dropLine();
  assert.equal(levelledIn(card).length, 0);
}

// ---- a jaunt's other tellings ------------------------------------------------------------------
{
  const base = { id: 'tour', grade_band: '6-8', opening: { text: 'JAUNT: THE TOUR. Come in.\n\nSecond.' }, premise: 'A walk.',
    stops: [{ text: 'At the door.' }, { text: 'In the court.', narrative: 'A wind.' }], legs: [{ story: 'Out on the avenue.' }], endings: [{ text: 'The end.' }], keepsake: { text: 'A card.' } };
  const young = { id: 'tour-grades-3-5', version_of: 'tour', grade_band: '3-5', opening: { text: 'JAUNT: THE TOUR. Come on in.\n\nTwo.' }, premise: 'A short walk.',
    stops: [{ text: 'Here is the door.' }, { text: 'Here is the yard.', narrative: 'It is windy.' }], legs: [{ story: 'Now we are outside.' }], endings: [{ text: 'All done.' }], keepsake: { text: 'A little card.' } };
  const grown = { ...young, id: 'tour-adults', audience: 'adults', stops: [{ text: 'Blood.' }, { text: 'More.' }] };
  const odd = { ...young, id: 'tour-grades-9-10', grade_band: '9-10', stops: [{ text: 'Only one stop.' }] };
  const t = tellingTable(base, [young, grown, odd, base]);
  assert.deepEqual(t.get('At the door.'), { own: '11-13', levels: { '8-10': 'Here is the door.' } }, 'stop for stop, the walked telling at its own band');
  assert.equal(t.get('A wind.').levels['8-10'], 'It is windy.');
  assert.equal(t.get('Come in.').levels['8-10'], 'Come on in.', 'the opening as the panel shows it, without its JAUNT: heading');
  assert.equal(t.get('Second.').levels['8-10'], 'Two.');
  assert.equal(t.get('Out on the avenue.').levels['8-10'], 'Now we are outside.', 'the road notes');
  assert.equal(t.get('The end.').levels['8-10'], 'All done.');
  assert(![...t.values()].some((e) => Object.values(e.levels).includes('Blood.')), 'an 18+ telling stages other scenes: never read here');
  assert(![...t.values()].some((e) => e.levels['14-15']), 'a telling whose stops do not line up is left out');
}

// ---- the scene table, as tools/reading_levels.py writes it -------------------------------------
{
  // The cards' readers read the Inspect records and the reader's overlay, both derived and
  // ignored: build them first, so a fresh clone (CI) reads what a working tree does.
  execFileSync('python3', ['tools/reading_levels.py', '--prepare'], { cwd: ROOT, stdio: 'ignore' });
  const prefire = JSON.parse(read('data/reading/1871.json'));
  assert.equal(prefire.scene, '1871');
  assert.deepEqual(prefire.entries, [], '1871 publishes a valid empty age table until its own retellings are authored');
  const doc = JSON.parse(read('data/reading/1904.json'));
  const stories = JSON.parse(read('data/residents_1904/stories.json')).stories;
  assert(doc.entries.length > 0);
  for (const e of doc.entries) {
    assert(LEVEL_IDS.includes(e.own), `${e.card}: an own age`);
    for (const age of Object.keys(e.levels)) assert(LEVEL_IDS.includes(age) && age !== e.own, `${e.card}: ${age}`);
    const [family, id] = e.card.split(':');
    if (family === 'stories') assert(stories[id].map(keyOf).includes(keyOf(e.text)), `${e.card}: its text is a paragraph of the story as written`);
  }
  const mattie = doc.entries.find((e) => e.card === 'stories:glessner_williamson_martha_l');
  assert(mattie && mattie.levels['8-10'], 'Mattie\'s card reads at 8–10');
  // A building's evidence notes and opening lines are keyed by their own words: each is a
  // line the Details tab or the card shows (tools/reading_notes.mjs, tools/reading_leads.mjs).
  const shown = (tool) => JSON.parse(execFileSync('node', [`tools/${tool}.mjs`, '1904'], { cwd: ROOT, encoding: 'utf8' }));
  const notes = new Set(shown('reading_notes').notes.map(keyOf)), leads = new Set(shown('reading_leads').leads.map(keyOf));
  const byFamily = (f) => doc.entries.filter((e) => e.card.startsWith(`${f}:`));
  // A house PR that edits a note leaves its old row in the table until the telling is re-keyed
  // (tools/reading_levels.py lists those); the card then shows the note as written. So a row
  // whose note is gone is let pass, as long as such rows stay a handful.
  let waiting = 0;
  const drawnOr = (has, e, what) => { if (has) return true; waiting += 1; assert(waiting <= 40, `${e.card.slice(0, 60)}: ${what} (and ${waiting - 1} more rows wait for a re-key)`); return false; };
  assert(byFamily('notes').length > 1000, 'the 1904 evidence notes are retold');
  for (const e of byFamily('notes')) drawnOr(notes.has(keyOf(e.text)), e, 'a note the Details tab shows');
  assert(byFamily('leads').length > 0, 'the 1904 opening lines are retold');
  for (const e of byFamily('leads')) drawnOr(leads.has(keyOf(e.text)), e, 'a line a card opens on');
  // 1835's notes are the most and the longest: every one the Details tab shows at 11+ is retold.
  const n35 = JSON.parse(read('data/reading/1835.json')).entries.filter((e) => e.card.startsWith('notes:'));
  const shown35 = new Set(JSON.parse(execFileSync('node', ['tools/reading_notes.mjs', '1835'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 })).notes.map(keyOf));
  assert(n35.length > 1700, 'the 1835 evidence notes are retold');
  for (const e of n35) { assert(e.levels['8-10'], `${e.card.slice(0, 60)}: at 8–10`); drawnOr(shown35.has(keyOf(e.text)), e, 'a note the 1835 Details tab shows'); }
  // Inspect's Design tab lines (every year) and the floating card's folded "why" notes: each is a
  // string that tab or card draws (tools/reading_design.mjs, tools/reading_why.mjs), told at 8–10.
  for (const scene of ['1812', '1835', '1904']) {
    const table = JSON.parse(read(`data/reading/${scene}.json`)).entries;
    for (const [family, tool, key] of [['design', 'reading_design', 'lines'], ['why', 'reading_why', 'notes']]) {
      const rows = table.filter((e) => e.card.startsWith(`${family}:`));
      if (family === 'design' || scene === '1812') assert(rows.length > 10, `${scene}: the ${family} lines are retold`);
      if (!rows.length) continue;
      const drawn = new Set(JSON.parse(execFileSync('node', [`tools/${tool}.mjs`, scene], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }))[key].map(keyOf));
      for (const e of rows) { assert(e.levels['8-10'], `${scene} ${e.card.slice(0, 60)}: at 8–10`); drawnOr(drawn.has(keyOf(e.text)), e, `a line the ${family === 'design' ? 'Design tab' : 'card'} draws`); }
    }
  }
}

// ---- a class holds the choice (the owner, 2026-12-01: "the class can get certain content ... based on their age")
{
  assert.deepEqual(['3', '4', '5', '6', '8', '9', '10', '11', '12', 'adult', '', 'Year 7', null].map(levelOfGroup),
    ['8-10', '8-10', '8-10', '11-13', '11-13', '14-15', '14-15', '16-17', '16-17', '', '', '', ''], 'a year group\'s age; adult and unknown hold none');
  const store = mem();
  const c = createReadingChoice({ storage: store });
  c.set(['14-15', '18+']);
  const told = [];
  c.subscribe((ages, from) => told.push([ages.join(), from]));
  assert.equal(c.setCap('11-13', 'Room 12'), true);
  assert.deepEqual(told.pop(), ['11-13', 'class'], 'a cap tells every view, from the class');
  assert.equal(c.cap(), '11-13'); assert.equal(c.capWhy(), 'Room 12');
  assert.deepEqual(c.get(), ['11-13'], 'none of the reader\'s ages under the cap: the cap itself, never the words as written');
  assert.equal(c.has('18+'), false, 'never 18+ under a cap'); assert.equal(c.top(), '11-13');
  assert.deepEqual(c.own(), ['14-15', '18+'], 'the reader\'s own ages wait');
  assert.equal(c.toggle('18+'), false, 'an age above the cap cannot be picked'); assert.equal(c.allows('16-17'), false); assert.equal(c.allows('8-10'), true);
  c.toggle('8-10');
  assert.deepEqual(c.get(), ['8-10'], 'picking 8–10 leaves 8–10');
  assert.deepEqual(c.own(), ['8-10', '14-15', '18+'], '…and keeps the older ones');
  c.clear();
  assert.deepEqual(c.get(), ['11-13'], 'Any, under a cap, is the cap');
  assert.deepEqual(c.own(), ['14-15', '18+']);
  c.set(['16-17'], 'account');
  assert.deepEqual(c.own(), ['16-17'], 'the account\'s ages are kept whole');
  assert.deepEqual(c.get(), ['11-13'], '…and still held');
  assert.equal(c.setCap('11-13', 'Room 12'), false, 'the same cap: nobody told');
  assert.equal(c.setCap('18+', 'x'), true, '18+ is no cap');
  assert.equal(c.cap(), ''); assert.equal(c.capWhy(), '');
  assert.deepEqual(c.get(), ['16-17'], 'the cap lifted: the reader\'s own ages again');

  // The account is written the reader's own ages, never on a cap.
  const puts = [];
  const fetchFn = async (url, opts = {}) => {
    if ((opts.method ?? 'GET') === 'GET') return { ok: false, status: 404 };
    puts.push(remoteAges(JSON.parse(opts.body))); return { ok: true, status: 200 };
  };
  const d = createReadingChoice({ storage: mem() }); d.set(['14-15']);
  await syncReading({ choice: d, account: { uid: 'u2', idToken: async () => 't' }, projectId: 'p', fetchFn });
  puts.length = 0;
  d.setCap('8-10', 'Grade 4');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(puts, [], 'a cap is not written to the account');
  d.toggle('8-10');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(puts, [['8-10', '14-15']], 'a pick under the cap writes the reader\'s own ages');

  // A card offers only the ages at or under the cap.
  clearTables();
  const doc = makeDoc();
  const card = doc.createElement('article');
  const head = doc.createElement('header'); head.append('Mattie Williamson');
  const p1 = doc.createElement('p'); p1.append('She came to the Glessners as a maid.');
  card.append(head, p1);
  const drop = addTable([{ text: 'She came to the Glessners as a maid.', own: '14-15', levels: { '8-10': 'She worked for the Glessners as a maid.', '16-17': 'She entered the Glessners\' service as a maid.' } }]);
  const e = createReadingChoice({ storage: mem() });
  e.setCap('14-15', 'Room 9');
  readingTabs(card, { after: head, choice: e });
  assert.deepEqual(card.querySelectorAll('.reading-tab').map((t) => t.dataset.readingAge), ['8-10', '14-15'], 'no tab above the cap');
  assert.equal(card.dataset.readingAge, '14-15');
  forgetAge(card);
  e.setCap('11-13', 'Room 9');
  assert.equal(readingTabs(card, { after: head, choice: e }), '8-10', 'one age under the cap: the card reads at it');
  assert.equal(card.querySelectorAll('.reading-tabs').length, 0, '…with no row of one tab');
  assert.equal(p1.textContent, 'She worked for the Glessners as a maid.');
  drop();
}

// ---- the wiring: Settings, the Jaunts menu, the cards ------------------------------------------
{
  // Settings › Display › Reading age is drawn by settings-app.js (readingAgesGroup) above
  // Appearance, so the page published at every year's door stays under the duplicate floor.
  const { readingAgesGroup } = await import('../renderers/web/js/settings-app.js');
  const make = (tag) => {
    const n = { tag, children: [], dataset: {}, attrs: {}, hidden: false, textContent: '', parentNode: null,
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
      append(...c) { for (const x of c) { x.parentNode = this; this.children.push(x); } },
      insertBefore(c, ref) { c.parentNode = this; this.children.splice(this.children.indexOf(ref), 0, c); } };
    return n;
  };
  const body = make('div'); const machine = make('div'); machine.id = 's-machine'; machine.hidden = true; body.append(machine);
  const fakeDoc = { createElement: make, getElementById: (id) => body.children.find((c) => c.id === id)?.children?.find?.((c) => c.id === id) ?? body.children.find((c) => c.id === id) ?? null };
  const seg = readingAgesGroup(fakeDoc);
  const group = body.children[0];
  assert.equal(group.tag, 'details');
  assert.equal(group.children[0].tag, 'summary');
  assert.ok(!group.open, 'reading options start collapsed');
  assert.equal(group.id, 's-reading', 'the Reading age group goes in first, above Appearance');
  assert.equal(group.dataset.setPane, 'display', 'the Reading age group sits on the Display tab');
  assert.equal(group.hidden, true, 'it starts hidden or shown with the Display groups');
  assert.deepEqual(seg.children.map((b) => b.dataset.readingAge), LEVEL_IDS, 'Settings › Display › Reading age has every age');
  assert.equal(readingAgesGroup({ getElementById: (id) => (id === 's-reading-ages' ? seg : null) }), seg, 'drawn once');
  assert(!read('renderers/web/index.html').includes('s-reading-ages'), 'the page itself carries no Reading age markup');

  // Under a class's cap, Settings keeps every age in the row but the ones above it cannot be
  // picked, and says whose rule it is.
  const { wireReadingAges } = await import('../renderers/web/js/settings-app.js');
  await import('../renderers/web/js/strings/settings.js');
  const keyOf2 = (id) => { const k = make('button'); k.dataset.readingAge = id; k.disabled = false;
    k.removeAttribute = (a) => { delete k.attrs[a]; }; k.listeners = []; k.addEventListener = (t, fn) => k.listeners.push(fn); return k; };
  const keys = LEVEL_IDS.map(keyOf2);
  const holder = make('div');
  const row = make('div'); holder.append(row); row.append(...keys);
  row.querySelectorAll = () => keys;
  row.ownerDocument = { createElement: make };
  holder.querySelector = () => holder.children.find((x) => x.className === 'legend-note reading-capped') ?? null;
  row.after = (n) => holder.append(n);
  const capped = createReadingChoice({ storage: mem() });
  capped.set(['16-17']);
  wireReadingAges(row, capped);
  const note = holder.children.find((x) => x.className === 'legend-note reading-capped');
  assert(note && note.hidden, 'no class: no note');
  capped.setCap('11-13', 'Room 12');
  assert.deepEqual(keys.map((k) => k.disabled), [false, false, true, true, true], 'the ages above the class\'s cannot be picked');
  assert.equal(keys[4].getAttribute('aria-disabled'), 'true');
  assert.equal(keys[1].getAttribute('aria-pressed'), 'true', 'the class\'s age is lit');
  assert.equal(note.hidden, false); assert.equal(note.textContent, 'Set by your class, Room 12: ages up to 11–13.');
  capped.setCap('');
  assert.deepEqual(keys.map((k) => k.disabled), [false, false, false, false, false], 'the class gone: every age again');
  assert.equal(keys[3].getAttribute('aria-pressed'), 'true', '…and the reader\'s own');
  assert.equal(note.hidden, true);

  // The class sets the cap from its year group (classes-view.js), and an adults telling is
  // never listed under one (jaunt-preview.js).
  assert.match(read('renderers/web/js/classes-view.js'), /choice\.setCap\(level, level \? m\.className/);
  assert.match(read('renderers/web/js/classes.js'), /group: clsData\.group \|\| ''/);
  assert.match(read('renderers/web/js/jaunt-preview.js'), /audience !== 'adults' \|\| choice\.has\(WRITTEN\)/);
  for (const [file, re] of [
    ['renderers/web/js/apps/inspect-view.js', /readingTabs\(card/], ['renderers/web/js/apps/inspect-view.js', /readingTabs\(pane/],
    ['renderers/web/js/apps/inspect-view.js', /readingTabs\(page/], ['renderers/web/js/apps/people-view.js', /readingTabs\(card/],
    ['renderers/web/js/tale-card.js', /readingTabs\(card/], ['renderers/web/js/ask-card.js', /readingTabs\(card/],
    ['renderers/web/js/jaunt-panel.js', /readingTabs\(body/], ['renderers/web/js/jaunt-preview.js', /tellingTable\(content/],
    ['renderers/web/js/settings-app.js', /wireReadingAges\(readingAgesGroup\(doc\)\)/], ['renderers/web/js/main.js', /syncReading\(\{ account: api\.signIn\.account/],
    ['tools/publish.sh', /data\/reading/], ['renderers/web/js/main.js', /readingTabs\(popupRoot/],
  ]) assert(re.test(read(file)), `${file}: ${re}`);
}

console.log('test_reading_level: ages chosen and kept (device and account), card tabs at each age, a jaunt\'s tellings, the scene table');
