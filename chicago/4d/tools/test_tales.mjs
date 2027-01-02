#!/usr/bin/env node
/**
 * T-3553 — "Tell me a story", for everyone in town, in every year.
 *
 *   - (that data/tales/<scene>.json re-derives is the gate's own step for tools/build_tales.py);
 *   - every teller's roles have stories (a toddler at least a few, everyone else many), every
 *     role in the library has a teller, every own story belongs to someone drawn, and
 *     everyone a story sends you to find is someone drawn in that scene;
 *   - no story speaks past its scene's year, uses a word of the machine (json, null, T-1234),
 *     or, in 1812, tells a blow or a wound graphically; ids are unique;
 *   - the picker: a person's own stories first, at random; then forty soldiers tell forty
 *     different stories before any is heard twice; a person never repeats one until they
 *     have told you all theirs; a dated story waits for its dates; the memory survives a
 *     reload and a storage that throws;
 *   - Interact offers Tell me a story straight after Greet, only where Greet is, and the
 *     card shows the story, greys Find for someone not out in town, and closes;
 *   - Ask a question (the owner, 2026-11-16): every question has one or two follow-ups and
 *     speaks no machine words and nothing past its year; everyone drawn is offered five (a
 *     toddler at least three), their own first; the five stay until all are answered, then five
 *     they have not answered; nobody asks you to find themselves; everyone has a persona whose
 *     temperaments are known and whose topics are real, and named people have their own;
 *     the persona leans which questions and stories come; Interact offers Ask a question after
 *     Tell me a story and its card lists, answers, reveals a follow-up and goes back.
 *
 *   node tools/test_tales.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { pickTale, noteTold, readTeller, suits, createTales, personaOf, mannerOf, leaning } = await import('../renderers/web/js/tales.js');
const { withStory, storyAction, askAction, createTaleTeller } = await import('../renderers/web/js/tale-teller.js');
const { pickAsks, noteAsked } = await import('../renderers/web/js/asks.js');
const { createInteractions, actionStyle } = await import('../renderers/web/js/interact.js');

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks += 1; };

const SCENES = ['1812', '1835', '1904'];
const libs = Object.fromEntries(SCENES.map((s) => [s, JSON.parse(fs.readFileSync(`${ROOT}data/tales/${s}.json`, 'utf8'))]));
const MACHINE = /\b(json|null|undefined|NaN|http|www\.|T-\d{3,}|L-[a-z]|sidecar|asset|reconstructed)\b/i;
const GRAPHIC_1812 = /\b(blood\w*|scalp\w*|tomahawk\w*|gore|corpses?|stabb?\w*|throat|severed|guts|bayonet\w*|brains?)\b/i;

for (const scene of SCENES) {
  const lib = libs[scene];
  const all = [...lib.tales, ...Object.values(lib.personal).flat()];
  ok(lib.scene === scene && lib.liberty === 'L-tales-3553', `${scene}: names its scene and liberty`);
  ok(lib.tales.length >= 100, `${scene}: a library of at least 100 stories (${lib.tales.length})`);
  const ids = new Set();
  for (const t of all) {
    ok(!ids.has(t.id), `${scene}: ${t.id} is one story`);
    ids.add(t.id);
    const words = [t.title, ...t.text].join(' ');
    ok(t.title && t.text.length >= 1 && t.text.every((p) => p.length > 20), `${scene}: ${t.id} has a title and a telling`);
    ok(!MACHINE.test(words), `${scene}: ${t.id} speaks no machine words (${words.match(MACHINE)?.[0]})`);
    for (const y of words.match(/\b1[6-9]\d\d\b/g) ?? []) ok(Number(y) <= Number(scene), `${scene}: ${t.id} names ${y}, after its year`);
    if (scene === '1812') ok(!GRAPHIC_1812.test(words), `1812: ${t.id} tells nothing graphically (${words.match(GRAPHIC_1812)?.[0]})`);
    if (t.meet) ok(t.meet.person in lib.tellers && t.meet.name, `${scene}: ${t.id} sends you to ${t.meet.person}, someone drawn in town`);
  }
  for (const pid of Object.keys(lib.personal)) ok(pid in lib.tellers, `${scene}: ${pid}'s own stories belong to someone drawn`);
  // Every teller has stories enough; every role is somebody's.
  const told = new Set();
  for (const [pid, row] of Object.entries(lib.tellers)) {
    const who = readTeller(row);
    const pool = lib.tales.filter((t) => t.roles.some((r) => who.roles.includes(r)) && suits(t, who));
    pool.forEach((t) => told.add(t.id));
    const need = who.roles.includes('toddler') ? 4 : 5;
    ok(pool.length >= need, `${scene}: ${pid} (${row}) has ${pool.length} stories, wants ${need}`);
  }
  // A role nobody drawn holds yet (1835's camp children) keeps its stories for when they are.
  const waiting = lib.tales.filter((t) => !told.has(t.id));
  ok(waiting.length <= lib.tales.length * 0.05, `${scene}: someone in town tells nearly every story (${waiting.map((t) => t.id)})`);
  if (waiting.length) console.log(`  ${scene}: ${waiting.length} stories wait for a teller: ${waiting.map((t) => t.id).join(', ')}`);
  ok(lib.fallback?.m && lib.fallback?.f, `${scene}: a figure the builder did not know still has stories`);
}

// ── the picker ────────────────────────────────────────────────────────────────────────
const seq = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
{
  const lib = libs['1812'];
  const soldiers = Object.entries(lib.tellers).filter(([, r]) => readTeller(r).roles.includes('soldier') && !lib.personal[r]).map(([p]) => p)
    .filter((p) => !lib.personal[p]);
  ok(soldiers.length >= 40, `1812 has forty soldiers or more (${soldiers.length})`);
  const pool = lib.tales.filter((t) => t.roles.some((r) => readTeller(lib.tellers[soldiers[0]]).roles.includes(r)) && suits(t, readTeller(lib.tellers[soldiers[0]])));
  const heard = {};
  const first = soldiers.slice(0, Math.min(soldiers.length, pool.length)).map((p) => {
    const got = pickTale(lib, p, heard, { random: seq(7) });
    noteTold(heard, p, got.tale.id);
    return got.tale.id;
  });
  ok(new Set(first).size === first.length, `${first.length} soldiers asked once tell ${first.length} different stories (${new Set(first).size})`);
  // One soldier asked again and again: nothing twice until all are told.
  const one = soldiers[0];
  const h2 = {};
  const mine = [];
  for (let i = 0; i < pool.length; i += 1) { const g = pickTale(lib, one, h2, { random: seq(3 + i) }); noteTold(h2, one, g.tale.id); mine.push(g.tale.id); }
  ok(new Set(mine).size === pool.length, `one soldier tells all ${pool.length} of his before any again`);
  const again = pickTale(lib, one, h2, { random: seq(5) });
  ok(again.tale.id === mine[0], 'then the one he told longest ago');
}
{
  // Own stories first, at random, then the library.
  const lib = libs['1835'];
  const pid = Object.keys(lib.personal).find((p) => lib.personal[p].length >= 2) ?? Object.keys(lib.personal)[0];
  const own = lib.personal[pid].map((t) => t.id);
  const heard = {};
  const got = [];
  for (let i = 0; i < own.length + 1; i += 1) { const g = pickTale(lib, pid, heard, { random: seq(11 + i) }); noteTold(heard, pid, g.tale.id); got.push(g); }
  ok(got.slice(0, own.length).every((g) => g.own) && new Set(got.slice(0, own.length).map((g) => g.tale.id)).size === own.length,
    `${pid} tells their own ${own.length} first`);
  ok(!got[own.length].own, 'and then one from the library');
}
{
  // A dated story waits for its dates while another is left.
  const lib = { tales: [{ id: 'a', roles: ['x'], title: 'A', text: ['a a a a a a a a a a a a a a a a a'], from: '1812-08-15' },
    { id: 'b', roles: ['x'], title: 'B', text: ['b b b b b b b b b b b b b b b b b'] }], personal: {}, tellers: { p: 'x/m' } };
  ok(pickTale(lib, 'p', {}, { date: '1812-08-14', random: () => 0 }).tale.id === 'b', 'a story from after the day waits');
  ok(pickTale(lib, 'p', {}, { date: '1812-08-16', random: () => 0 }).tale.id === 'a', 'and is told once its day has come');
  const self = { tales: [{ id: 'me', roles: ['x'], title: 'M', text: ['m m m m m m m m m m m m m m m m m'], meet: { person: 'p', name: 'P' } },
    { id: 'b', roles: ['x'], title: 'B', text: ['b b b b b b b b b b b b b b b b b'] }], personal: {}, tellers: { p: 'x/m' } };
  ok([0, 0.6, 0.99].every((r) => pickTale(self, 'p', {}, { random: () => r }).tale.id === 'b'), 'nobody sends you to find themselves');
  ok(pickTale({ ...lib, tellers: {}, fallback: { m: 'x', f: 'x' } }, 'nobody', {}, { random: () => 0.9 }).tale.id === 'b',
    'a figure with no row tells the town\'s stories');
}
{
  // The memory survives a reload, and a storage that throws costs nothing but memory.
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const fetchJson = async () => libs['1904'];
  const a = createTales({ scene: '1904', fetchJson, storage, random: seq(2) });
  const pid = 'glessner_john_j';
  const one = await a.tell(pid);
  const b = createTales({ scene: '1904', fetchJson, storage, random: seq(2) });
  const two = await b.tell(pid);
  ok(one.own && two.own && one.tale.id !== two.tale.id, 'Mr. Glessner does not tell the same story after a reload');
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const c = createTales({ scene: '1904', fetchJson, storage: broken });
  ok((await c.tell(pid))?.tale, 'a storage that throws still tells a story');
}

// ── Interact and the card ────────────────────────────────────────────────────────────
class Node {
  constructor(tag) { this.tagName = tag; this.children = []; this.hidden = false; this.attrs = {}; this.listeners = {}; this._text = ''; this.disabled = false; this.className = ''; this.title = ''; this.innerHTML = ''; }
  append(...n) { this.children.push(...n); }
  replaceChildren(...n) { this.children = n; }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); }
  click() { for (const fn of this.listeners.click ?? []) fn({}); }
  set textContent(v) { this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  find(cls) { if (this.className.split(' ').includes(cls)) return this; for (const c of this.children) { const f = c.find?.(cls); if (f) return f; } return null; }
}
const doc = { body: new Node('body'), createElement: (t) => new Node(t), listeners: {}, addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); } };
{
  const greet = { id: 'greet', label: 'Greet', steps: [{ seconds: 1, run() {} }] };
  const goHome = { id: 'go_home', label: 'Go home', steps: [] };
  const person = { id: 'person:x', kind: 'person', states: ['out'], state: 'out' };
  const list = withStory(person, [greet, goHome], () => {});
  ok(list.map((a) => a.id).join() === 'greet,tale,go_home', 'Tell me a story comes straight after Greet');
  ok(!storyAction({ kind: 'door' }, [greet], () => {}) && !storyAction(person, [goHome], () => {}), 'and only where a person offers Greet');
  ok(actionStyle({ id: 'tale' }).icon === 'story', 'with the story icon');

  const interactions = createInteractions();
  let greeted = 0, talking = null, found = null;
  const spoken = [];
  let hushes = 0;
  const voice = { speak: async (id, texts) => { spoken.push([id, texts]); return true; }, stop: () => { hushes++; } };
  const actor = { personId: 'pa1904_lee_frances_glessner', actions: { setTalk(on) { talking = on; } } };
  interactions.add({ id: 'person:pa1904_lee_frances_glessner', kind: 'person', personId: actor.personId, actor, name: 'Frances Glessner Lee',
    states: ['out'], state: 'out', at: [0, 0], actions: { get out() { return [{ id: 'greet', label: 'Greet', steps: [{ seconds: 1, run(t) { if (t === 0) greeted += 1; } }] }]; } } });
  const teller = createTaleTeller({ interactions, scene: '1904', base: './', doc, fetchJson: async () => libs['1904'], storage: null,
    canFind: (id) => (id === 'pa1904_lee_blewett' ? 'Not out in town now' : true), find: (id) => { found = id; }, voice: () => voice });
  const thing = interactions.get('person:pa1904_lee_frances_glessner');
  ok(interactions.actionsOf(thing).map((a) => a.id).join() === 'greet,life,tale,ask', 'the engine offers it, Tell me your story and Ask a question, on a registered person');
  ok(interactions.act(thing, 'tale').ok, 'and starts it');
  interactions.update(1);
  await new Promise((r) => setTimeout(r, 10));
  ok(greeted === 1, 'the teller greets you first');
  ok(teller.card.open && talking === true, 'the card is open and the teller is talking');
  const tale = teller.card.showing.tale;
  // T-3553 (the owner, 2026-11-30: "voice answers and stories from everyone"): the story is said
  // aloud, its paragraphs as the card shows them.
  ok(JSON.stringify(spoken.at(-1)) === JSON.stringify(['pa1904_lee_frances_glessner', tale.text]), 'the story is handed to her voice, as shown');
  ok(libs['1904'].personal.pa1904_lee_frances_glessner.some((t) => t.id === tale.id), 'she tells one of her own');
  ok(teller.card.el.find('tale-who').textContent === 'Frances Glessner Lee tells you a story', 'the card names her');
  const findKey = teller.card.el.find('tale-find');
  if (tale.meet?.person === 'pa1904_lee_blewett') {
    ok(findKey.disabled && /Not out/.test(findKey.title), 'Find is greyed, and says why, for someone not out in town');
  } else ok(!findKey.hidden || !tale.meet, 'Find is offered for whom the story names');
  teller.card.el.find('tale-again').click();
  await new Promise((r) => setTimeout(r, 10));
  ok(teller.card.showing.tale.id !== tale.id, 'Another story is another story');
  teller.card.el.find('tale-close').click();
  ok(!teller.card.open && talking === false, 'X closes the card and the teller stops talking');
  { const h = hushes; teller.card.show({ teller: 'x', personId: 'pa1904_lee_frances_glessner', tale }); teller.card.close(); ok(hushes > h, 'and closing hushes her voice'); }
  void found;

  // Ask a question on the same person.
  ok(interactions.act(thing, 'ask').ok, 'Ask a question starts');
  interactions.update(1);
  await new Promise((r) => setTimeout(r, 10));
  const ac = teller.askCard;
  ok(ac.open && talking === true, 'the question card is open and she is talking');
  ok(ac.el.find('tale-who').textContent === 'Ask Frances Glessner Lee', 'it names her');
  ok(/Shrewd/.test(ac.el.find('ask-persona').textContent), `and says who she is (${ac.el.find('ask-persona').textContent})`);
  const qs = ac.el.find('ask-list').children;
  ok(qs.length === 5, 'five questions');
  ok(ac.showing.asks[0].id === libs['1904'].personal_asks.pa1904_lee_frances_glessner[0].id, 'her own first');
  qs[0].children[0].click();
  ok(ac.el.find('ask-you').textContent === ac.showing.ask.q && ac.el.find('ask-manner')?.textContent, 'a tap answers, in her manner');
  ok(JSON.stringify(spoken.at(-1)) === JSON.stringify(['pa1904_lee_frances_glessner', ac.showing.ask.a]), 'the answer is said aloud, without the question or her manner');
  const follow = ac.el.find('ask-follow');
  ok(follow, 'with a follow-up to ask');
  follow.click();
  ok(ac.el.find('ask-reveal') && !ac.el.find('ask-more').children.includes(follow), 'which reveals more');
  ok(JSON.stringify(spoken.at(-1)?.[1]) === JSON.stringify(ac.showing.ask.more[0].a), 'and the follow-up\'s answer is said too');
  ac.el.find('ask-back').click();
  ok(ac.el.find('ask-tick'), 'Other questions goes back, the answered one ticked');
  ok(teller.asks.state.by.pa1904_lee_frances_glessner.done[ac.showing.asks[0].id], 'and it is remembered');
  ac.el.find('tale-close').click();
  ok(!ac.open && talking === false, 'X closes it and she stops talking');
}

// A life composed from May Howe's household has no prerecorded segments. In 1904
// the story card must still send the visible words, without stage directions.
{
  const { personModel } = await import('../renderers/web/js/person-card.js');
  const people = JSON.parse(fs.readFileSync(ROOT + 'data/sidecars/1904/people.json'));
  const row = people.people.find(r => r.name === 'May Howe');
  const household = JSON.parse(fs.readFileSync(ROOT + people.residents_root + '/' + row.file));
  const model = personModel({ row, household, person: household.persons.find(p => p.id === row.id), sceneYear: 1900 });
  const heard = [];
  const teller = createTaleTeller({ interactions: createInteractions(), scene: '1904', doc, storage: null,
    fetchJson: async () => libs['1904'], record: () => model, date: () => '1904-07-01',
    voice: () => ({ speak: (id, texts, options) => heard.push({ id, texts, options }) }) });
  const result = await teller.life({ personId: row.id, name: row.name });
  teller.card.close();
  ok(result.life && result.tale.text[0].includes('Ireland'), 'May tells her own story');
  assert.deepEqual(heard[0].texts, result.tale.text);
  ok(heard[0].options.readFull && heard[0].id === row.id, 'read May’s full life in 1904');

  // The Nearby biography uses Talk's casting. A muted visit must wait for a
  // gesture, and a stale player callback must never take over the controls.
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const may = { personId: row.id, name: row.name, actor: { personId: row.id } };
  const cast = { age: model.age, sex: 'f', child: false, toddler: false };
  let sound = false, enables = 0, stops = 0, primed = 0, accepted = true, holdCast = false, releaseCast;
  const calls = [];
  const voice = {
    speak(id, texts, options) { calls.push({ id, texts, options }); return accepted; },
    stop() { stops++; },
    primeReply() { primed++; },
  };
  const reader = createTaleTeller({ interactions: createInteractions(), scene: '1904', doc, storage: null,
    fetchJson: async () => libs['1904'], record: () => model, date: () => '1904-07-01',
    voice: () => voice, soundOn: () => sound, enable: async () => { enables++; sound = true; },
    async cast(thing, record, lib) {
      assert.equal(thing, may);
      assert.equal(record, model);
      assert.equal(lib, libs['1904']);
      if (holdCast) await new Promise(resolve => { releaseCast = resolve; });
      return cast;
    },
  });
  const { card } = reader;
  const key = card.el.find('tale-listen'), status = card.el.find('tale-voice-status');
  await reader.life(may);
  ok(!calls.length && !enables && !primed && key.textContent === 'Enable sound & listen', 'muted biography waits for a tap');
  ok(status.attrs.role === 'status' && key.attrs['aria-describedby'] === status.id, 'the setup message belongs to Listen');
  key.click();
  await tick();
  ok(calls.length === 1 && enables === 1 && primed === 1, 'one tap enables sound and starts one reading');
  const first = calls[0].options;
  assert.deepEqual(calls[0].texts, result.tale.text);
  ok(calls[0].id === row.id && first.actor === may.actor && first.biography && first.readFull
    && Object.entries(cast).every(([k, v]) => first[k] === v), 'the visible paragraphs use the same actor and age hints as Talk');
  first.onStart();
  assert.equal(key.textContent, 'Stop voice');
  const before = stops;
  key.click();
  first.onEnd({ reason: 'ended' });
  ok(stops > before && key.textContent === 'Listen', 'stop cancels the reading and ignores a late end');
  key.click();
  await tick();
  calls.at(-1).options.onEnd({ reason: 'error' });
  assert.equal(key.textContent, 'Try voice again');
  key.click();
  await tick();
  const retry = calls.at(-1);
  assert.deepEqual(retry.texts, result.tale.text);
  retry.options.onStart();
  retry.options.onEnd({ reason: 'ended' });
  ok(calls.length === 3 && key.textContent === 'Hear again', 'a failed reading can be retried to completion');

  holdCast = true;
  const late = reader.life(may);
  await tick();
  assert.equal(typeof releaseCast, 'function');
  holdCast = false;
  await reader.tell(may);
  const replacement = calls.at(-1);
  replacement.options.onStart();
  releaseCast();
  await late;
  ok(!card.showing.life && !replacement.options.biography && calls.at(-1) === replacement, 'a new story supersedes a pending biography');
  card.close();
  replacement.options.onEnd({ reason: 'ended' });
  ok(!card.open && key.textContent !== 'Hear again', 'closing cancels a reading before its completion callback');

  // Intercept the first file request. No network or model is needed to test
  // the consent and cancellation paths.
  const requests = [];
  const globals = {
    Worker: class {}, isSecureContext: true,
    fetch(_url, { signal }) {
      requests.push(signal);
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    },
  };
  const saved = Object.getOwnPropertyDescriptors(globalThis);
  try {
    Object.assign(globalThis, globals);
    await import('../renderers/web/js/encounter-neural.js');
    accepted = false;
    await reader.life(may);
    await tick();
    ok(!requests.length && /Download.*120 MB/.test(key.textContent), 'missing audio offers a download without fetching it');
    key.click();
    await tick();
    ok(requests.length === 1 && !requests[0].aborted, 'only the download button starts the request');
    const count = calls.length;
    card.close();
    await tick();
    ok(requests[0].aborted && calls.length === count, 'closing aborts setup without a late replay');
  } finally {
    card.close();
    for (const k of Object.keys(globals)) {
      if (saved[k]) Object.defineProperty(globalThis, k, saved[k]);
      else delete globalThis[k];
    }
  }
}

// ── Ask a question: the questions, the five, the personas ─────────────────────────────
{
  const person = { id: 'person:x', kind: 'person' };
  const greet = { id: 'greet', label: 'Greet', steps: [{ seconds: 1, run() {} }] };
  ok(withStory(person, [greet], () => {}, () => {}).map((a) => a.id).join() === 'greet,tale,ask', 'Ask a question follows Tell me a story');
  ok(!askAction({ kind: 'door' }, [greet], () => {}), 'only for a person');
  ok(actionStyle({ id: 'ask' }).icon === 'chat', 'with the talk icon');
}
for (const scene of SCENES) {
  const lib = libs[scene];
  const asks = [...lib.asks, ...Object.values(lib.personal_asks).flat()];
  ok(lib.asks.length >= 60, `${scene}: at least 60 questions by role (${lib.asks.length})`);
  const ids = new Set();
  for (const a of asks) {
    ok(!ids.has(a.id), `${scene}: ${a.id} is one question`);
    ids.add(a.id);
    ok(a.q && a.a.length && (a.more.length === 1 || a.more.length === 2) && a.more.every((m) => m.q && m.a.length), `${scene}: ${a.id} has an answer and one or two follow-ups`);
    const words = [a.q, ...a.a, ...a.more.flatMap((m) => [m.q, ...m.a])].join(' ');
    ok(!MACHINE.test(words), `${scene}: ${a.id} speaks no machine words (${words.match(MACHINE)?.[0]})`);
    for (const y of words.match(/\b1[6-9]\d\d\b/g) ?? []) ok(Number(y) <= Number(scene), `${scene}: ${a.id} names ${y}, after its year`);
    if (scene === '1812') ok(!GRAPHIC_1812.test(words), `1812: ${a.id} tells nothing graphically (${words.match(GRAPHIC_1812)?.[0]})`);
    if (a.meet) ok(a.meet.person in lib.tellers && a.meet.name, `${scene}: ${a.id} sends you to someone drawn`);
    ok(Array.isArray(a.k), `${scene}: ${a.id} knows its topics`);
  }
  // Never one answer twice in a scene: no two questions share a paragraph.
  const paras = new Set();
  for (const p of asks.flatMap((a) => [...a.a, ...a.more.flatMap((m) => m.a)])) { ok(!paras.has(p) || p.length < 25, `${scene}: an answer is told once (${p.slice(0, 40)})`); paras.add(p); }
  for (const pid of Object.keys(lib.personal_asks)) ok(pid in lib.tellers, `${scene}: ${pid}'s own questions belong to someone drawn`);
  // Everyone: five questions, a persona.
  const topicsOk = new Set(['trade', 'kin', 'home', 'faith', 'war', 'wild', 'work', 'fun', 'talk', 'past', 'dread']);
  let short = 0;
  for (const pid of Object.keys(lib.tellers)) {
    const state = {};
    const got = pickAsks(lib, pid, state, { random: seq(pid.length) });
    const toddler = readTeller(lib.tellers[pid]).roles.includes('toddler');
    if (got.asks.length < 5) short += 1;
    ok(got.asks.length >= (toddler ? 3 : 5), `${scene}: ${pid} is offered five questions (${got.asks.length})`);
    ok(new Set(got.asks.map((a) => a.id)).size === got.asks.length, `${scene}: ${pid}'s five are five`);
    ok(got.asks.every((a) => a.meet?.person !== pid), `${scene}: ${pid} never sends you to find themselves`);
    const p = personaOf(lib, pid);
    ok(p.tempers.length >= 1 && p.tempers.every((t) => lib.tempers[t]) && p.topics.length >= 2 && p.topics.every((t) => topicsOk.has(t)), `${scene}: ${pid} has a temperament and things to talk about`);
    const m = mannerOf(lib, p, `${pid}:x`);
    ok(m && !/[{}]/.test(m), `${scene}: ${pid} comes to an answer in their manner (${m})`);
  }
  ok(short <= 2, `${scene}: at most two little ones have fewer than five (${short})`);
  const named = Object.keys(lib.personal_asks);
  ok(named.filter((pid) => personaOf(lib, pid).who.length > 30).length >= named.length * 0.8, `${scene}: the named people have their own persona`);
  const whos = new Set(Object.keys(lib.tellers).map((pid) => lib.persona[pid]));
  ok(whos.size >= Object.keys(lib.tellers).length * 0.9, `${scene}: personas are nearly all different (${whos.size})`);
}
{
  // The five stay until answered, then five more never answered before.
  const lib = libs['1835'];
  const pid = Object.keys(lib.tellers).find((p) => readTeller(lib.tellers[p]).roles.join() === 'townsman,labourer');
  const state = {};
  const first = pickAsks(lib, pid, state, { random: seq(3) }).asks.map((a) => a.id);
  ok(pickAsks(lib, pid, state, { random: seq(9) }).asks.map((a) => a.id).join() === first.join(), 'the same five while any is unanswered');
  for (const id of first.slice(0, 4)) noteAsked(state, pid, id);
  ok(pickAsks(lib, pid, state, { random: seq(5) }).asks.map((a) => a.id).join() === first.join(), 'still the same five with one left');
  noteAsked(state, pid, first[4]);
  const next = pickAsks(lib, pid, state, { random: seq(7) }).asks.map((a) => a.id);
  ok(next.length === 5 && next.every((id) => !first.includes(id)), 'then five never answered before');
  // A second labourer is offered ones nobody has answered for you first.
  const other = Object.keys(lib.tellers).filter((p) => readTeller(lib.tellers[p]).roles.join() === 'townsman,labourer')[7];
  const theirs = pickAsks(lib, other, state, { random: seq(11) }).asks.map((a) => a.id);
  ok(theirs.filter((id) => first.includes(id)).length === 0, 'a second labourer is not offered what you already had answered');
  // The persona leans: over many people, what they are offered matches their topics more than chance.
  let lean = 0, base = 0;
  for (const p of Object.keys(lib.tellers).slice(0, 400)) {
    const persona = personaOf(lib, p);
    const got = pickAsks(lib, p, {}, { random: seq(p.length + 1) }).asks;
    lean += got.reduce((s, a) => s + leaning(a, persona), 0) / Math.max(1, got.length);
    const who = readTeller(lib.tellers[p]);
    const pool = lib.asks.filter((a) => a.roles.some((r) => who.roles.includes(r)) && suits(a, who));
    base += pool.reduce((s, a) => s + leaning(a, persona), 0) / Math.max(1, pool.length);
  }
  ok(lean > base * 1.1, `a person's temper and history lean what they are asked (${(lean / 400).toFixed(2)} vs ${(base / 400).toFixed(2)})`);
  // And what they tell.
  const soldiers = Object.keys(libs['1812'].tellers).filter((p) => readTeller(libs['1812'].tellers[p]).roles.join() === 'soldier');
  let tl = 0, tb = 0;
  for (const p of soldiers) {
    const persona = personaOf(libs['1812'], p);
    for (let i = 0; i < 6; i++) tl += leaning(pickTale(libs['1812'], p, { n: 0, told: {}, by: {} }, { random: seq(i * 31 + p.length) }).tale, persona);
    const pool = libs['1812'].tales.filter((t) => t.roles.includes('soldier') && suits(t, readTeller(libs['1812'].tellers[p])));
    tb += 6 * pool.reduce((s, t) => s + leaning(t, persona), 0) / pool.length;
  }
  ok(tl > tb * 1.1, `and which stories they tell (${tl} vs ${tb.toFixed(0)})`);
}

// ── Who may tell it (the owner, 2026-11-26) ──────────────────────────────────────────────
// "Louis Ream ... sounds like a young girl and recounts his World's Fair experience from a female
// perspective ... grade each story to age and gender and situation"; and an 1871 woman who shoved
// lumber. A story or question reaches only a teller of its sex, age and origin.
{
  const t = readTeller('maid,cook/f/c/a9/oirish');
  ok(t.roles.join() === 'maid,cook' && t.sex === 'f' && t.child && t.age === 9 && t.origin === 'irish', 'a teller row carries age and origin');
  const plain = readTeller('soldier/m');
  ok(plain.age === null && plain.origin === null && !plain.child, 'and a row without them reads as before');
  ok(!suits({ sex: 'f' }, plain) && suits({ sex: 'm' }, plain) && suits({}, plain), 'a story for one sex is told by that sex only');
  ok(!suits({ age: [40, null] }, readTeller('x/m/a17')) && suits({ age: [40, null] }, readTeller('x/m/a41')) && suits({ age: [40, null] }, plain),
    'a story for an age is told only at that age, and by a teller of no known age');
  ok(!suits({ origin: ['swedish'] }, readTeller('maid/f/oirish')) && suits({ origin: ['swedish'] }, readTeller('maid/f/oswedish')),
    'a story from somewhere is told by people from there');
  const SAYS_F = /\b(my husband|I was (a |only a )?(little |young )?girl|as a girl|I am (a |an )?(widow|old woman))\b/i;
  const SAYS_M = /\b(my wife|I was (a |only a )?(little |young )?(boy|lad)|as a boy|I was a young man)\b/i;
  const words = (x) => [x.title ?? x.q ?? '', ...(x.text ?? x.a ?? []), ...(x.more ?? []).flatMap((m) => [m.q, ...m.a])].join(' ');
  for (const scene of ['1812', '1835', '1871', '1904']) {
    const lib = scene in libs ? libs[scene] : JSON.parse(fs.readFileSync(`${ROOT}data/tales/${scene}.json`, 'utf8'));
    let wrong = [];
    for (const [pid, row] of Object.entries(lib.tellers)) {
      const who = readTeller(row);
      for (const x of [...lib.tales, ...lib.asks]) {
        if (!x.roles.some((r) => who.roles.includes(r)) || !suits(x, who)) continue;
        const w = words(x);
        if ((who.sex === 'm' && SAYS_F.test(w)) || (who.sex === 'f' && SAYS_M.test(w))) wrong.push(`${pid}:${x.id}`);
        if (who.child && /\bmy (husband|wife)\b/i.test(w)) wrong.push(`${pid}:${x.id} (a child)`);
      }
    }
    ok(!wrong.length, `${scene}: nobody tells a story as the other sex, nor a child as a wife (${wrong.slice(0, 6)})`);
  }
  const l04 = libs['1904'];
  const louis = 'pa1904_ream_norman_b_c1900_louis_m_ream';
  ok(louis in l04.tellers && readTeller(l04.tellers[louis]).sex === 'm', 'Louis Ream tells as a young man');
  const his = pickAsks(l04, louis, {}, { random: seq(4) }).asks;
  ok(his.length >= 5 && his.every((a) => !SAYS_F.test(words(a))), 'Louis Ream is never asked to remember the Fair as a girl');
  const fair = l04.asks.find((a) => a.id === 'a04-md-fair');
  ok(fair && suits(fair, readTeller(l04.tellers[louis])) && !SAYS_F.test(words(fair)), 'and the Fair question is his to answer, told plain');
  const l71 = JSON.parse(fs.readFileSync(`${ROOT}data/tales/1871.json`, 'utf8'));
  const lumber = l71.tales.find((x) => x.id === 's71-wm-lumber');
  const women = Object.values(l71.tellers).map(readTeller).filter((w) => w.sex === 'f');
  ok(lumber && women.length > 100 && women.every((w) => !suits(lumber, w)), '1871: no woman shoves lumber on the South Branch');
  const kil = l71.tales.find((x) => x.id === 's71-ir-kilgubbin');
  const notIrish = Object.values(l71.tellers).map(readTeller).filter((w) => !w.roles.includes('irish'));
  ok(kil && notIrish.every((w) => !kil.roles.some((r) => w.roles.includes(r))), '1871: only the Irish tell of Kilgubbin');
  const mourning = l04.tales.find((x) => x.id === 's04-ld-mourning');
  const wives = Object.values(l04.tellers).map(readTeller).filter((w) => w.roles.includes('wife'));
  ok(mourning && wives.length && wives.every((w) => !mourning.roles.some((r) => w.roles.includes(r))), '1904: a wife never tells of her husband dying');
}

// Kevin 2026-12-09 (1871, "one of these guys you could interact with and one you could not"):
// a figure of the crowd no record names stands in for one of the town's own tellers of its
// class, in both the stories' library and the street voices, the same one in each.
{
  const { extraId, extraLabel, standInOf, isExtra } = await import('../renderers/web/js/stand-ins.js');
  const { tellerRowOf } = await import('../renderers/web/js/tales.js');
  const { personVoice } = await import('../renderers/web/js/street-talk.js');
  for (const scene of ['1812', '1835', '1871', '1904']) {
    const lib = JSON.parse(fs.readFileSync(`${ROOT}data/tales/${scene}.json`, 'utf8'));
    const street = JSON.parse(fs.readFileSync(`${ROOT}data/narration/street/${scene}.json`, 'utf8'));
    for (const cls of ['m', 'f']) {
      ok(lib.stand_ins?.[cls]?.length >= 8, `${scene}: the crowd has stand-ins of class ${cls}`);
      ok(street.stand_ins?.[cls]?.length === lib.stand_ins[cls].length, `${scene}: street voices list the same stand-ins (${cls})`);
    }
    const cases = [['fire_0042', 'man_working_1871'], ['fire_0043', 'woman_1871_shawl'], ['fire_0044', 'girl_1871'], ['fire_0045', 'boy_1871']];
    for (const [key, asset] of cases) {
      const id = extraId(key, asset);
      ok(isExtra(id) && !lib.tellers[id], `${scene}: ${id} is a crowd id, no teller row of its own`);
      const row = tellerRowOf(lib, id);
      ok(row, `${scene}: ${id} borrows a teller row`);
      const who = readTeller(row);
      ok(who.sex === (/woman|girl/.test(asset) ? 'f' : 'm'), `${scene}: ${id} is told as the sex its body is (${row})`);
      const persona = personaOf(lib, id);
      ok(!persona.who, `${scene}: ${id} is given no one's record`);
      ok(pickTale(lib, id, {}, { random: seq(3) }), `${scene}: ${id} has a story to tell`);
      ok(pickAsks(lib, id, {}, { random: seq(3) }).asks.length >= 3, `${scene}: ${id} has questions to answer`);
      // 1871's crowds walk the fire night and the days after: they tell of those, never of the Sunday before.
      for (const [date, adult, child] of scene === '1871' ? [['1871-10-08', 'fire_night', 'fire_child'], ['1871-10-12', 'after_fire', 'after_child']] : []) {
        const role = /:[mf]c:/.test(id) ? child : adult;
        const on = readTeller(tellerRowOf(lib, id, date));
        ok(on.roles.join() === role && on.sex === who.sex, `1871 ${date}: ${id} is one of the crowd (${role})`);
        for (let k = 0; k < 6; k++) {
          const t = pickTale(lib, id, {}, { date, random: seq(k + 2) })?.tale;
          ok(t?.roles.includes(role), `1871 ${date}: ${id} tells of it (${t?.id})`);
        }
        const asks = pickAsks(lib, id, {}, { date, random: seq(5) }).asks;
        ok(asks.length >= 2 && asks.every((a) => a.roles.includes(role)), `1871 ${date}: ${id} answers of it (${asks.map((a) => a.id)})`);
      }
      const donor = standInOf(lib.stand_ins, id), voice = standInOf(street.stand_ins, id);
      ok(!voice || voice === street.people[donor], `${scene}: ${id} speaks in its stand-in's voice`);
      if (voice) ok(personVoice(street, id)?.voice === voice.split('/')[0], `${scene}: ${id} has that voice`);
    }
    ok(extraLabel(extraId('k', 'girl_1871')) === 'A girl in the crowd' && extraLabel('someone') === 'Someone in the crowd', 'crowd figures are named plainly');
  }
}

// T-3553 (the owner 2026-12-09: nothing new is voiced before he approves a budget): an item marked
// `voice: later` is never queued for recording. (Kevin 2026-12-11, "Go for it!", released the 1871
// crowd's stories and the life stories, so the mark is tried here on every queued 1871 item.)
{
  const { talesToVoice } = await import('./narrate_jaunts.mjs');
  for (const scene of ['1871']) {
    const lib0 = JSON.parse(fs.readFileSync(new URL(`../data/tales/${scene}.json`, import.meta.url)));
    const street = JSON.parse(fs.readFileSync(new URL(`../data/narration/street/${scene}.json`, import.meta.url)));
    const before = new Set(talesToVoice(lib0, street).map((t) => t.item.split('.')[0]));
    const lib = { ...lib0, tales: lib0.tales.map((x) => (before.has(x.id) ? { ...x, voice: 'later' } : x)), asks: lib0.asks.map((x) => (before.has(x.id) ? { ...x, voice: 'later' } : x)) };
    const held = new Set([...lib.tales, ...lib.asks].filter((x) => x.voice === 'later').map((x) => x.id));
    ok(held.size >= 30, `${scene}: stories and questions to hold back`);
    const queued = talesToVoice(lib, street).filter((t) => held.has(t.item.split('.')[0]));
    ok(!queued.length, `${scene}: nothing marked voice: later is queued (${queued.slice(0, 3).map((t) => t.item).join(', ')})`);
  }
}

// "Tell me your story" (Kevin 2026-12-09; 2026-12-10: "age and gender dependent ... I doubt a lot of
// old women lumberers"): every story of one's own is cut from segments that fit the teller's sex and
// age, one per slot, the same each time, and the hopes of a city about to burn end with the fire.
{
  const { lifeOf, readTeller } = await import('../renderers/web/js/tales.js');
  const lib = JSON.parse(fs.readFileSync(new URL('../data/tales/1871.json', import.meta.url)));
  const bySeg = new Map(lib.life.map((x) => [x.id, x]));
  const BAND = { young: [16, 29], mid: [30, 49], old: [50, 200] };
  const ids = Object.keys(lib.life_of);
  ok(ids.length >= 1000, `1871: a thousand people or more have a story of their own (${ids.length})`);
  ok(lib.life_slots.join() === 'roots,work,family,hopes', '1871: a story runs roots, work, family, hopes');
  let bad = [];
  for (const id of ids) {
    const who = readTeller(lib.tellers[id] ?? '');
    const story = lifeOf(lib, id, '1871-07-15');
    if (!story || story.segments.length !== 4) { bad.push(`${id}: no whole story`); continue; }
    const band = BAND[lib.life_of[id].split(',')[3]];
    for (const sid of story.segments) {
      const seg = bySeg.get(sid);
      if (seg.sex && seg.sex !== who.sex) bad.push(`${id} (${who.sex}) tells ${sid}`);
      const [lo = null, hi = null] = seg.age ?? [];
      if ((lo != null && lo > band[1]) || (hi != null && hi < band[0])) bad.push(`${id} (${band}) tells ${sid}`);
      if (who.age != null && ((lo != null && who.age < lo) || (hi != null && who.age > hi))) bad.push(`${id} (${who.age}) tells ${sid}`);
    }
    if (who.child) bad.push(`${id} is a child with a grown man's story`);
    if (lifeOf(lib, id, '1871-07-15').id !== story.id) bad.push(`${id} tells it differently twice`);
  }
  ok(!bad.length, `1871: every story of one's own fits its teller's sex and age (${bad.slice(0, 4).join('; ')})`);
  const women = Object.entries(lib.tellers).filter(([, r]) => readTeller(r).sex === 'f').map(([id]) => id);
  ok(women.length > 100 && women.every((id) => !lib.life_of[id]), '1871: no woman is given a man\'s story');
  ok(ids.every((id) => lifeOf(lib, id, '1871-10-12') === null), '1871: after the fire nobody tells the hopes they had before it');
  const varied = new Set(ids.map((id) => lifeOf(lib, id, '1871-07-15').id));
  ok(varied.size >= 100, `1871: the stories vary (${varied.size} different ones)`);
}


// Kevin 2026-12-11: Nils Ward, a newsboy of 14 (1871), told "My wife makes him leave his boots on the
// step". A grown life (a husband or wife of one's own, one's eldest) is never told by anyone under 16
// (build_tales.py WED_AGE), and a carded youth draws no grown trade's stories.
{
  const WED = /\bmy (?:late )?(?:husband|wife)\b|\bthe wife\b|\bmy youngest\b|\bmy (?:eldest|own) (?:boy|girl|son|daughter)\b/i;
  for (const scene of ['1812', '1835', '1871', '1904']) {
    const lib = JSON.parse(fs.readFileSync(`${ROOT}data/tales/${scene}.json`, 'utf8'));
    const items = [...lib.tales, ...Object.values(lib.personal ?? {}).flat(), ...lib.asks, ...Object.values(lib.personal_asks ?? {}).flat()];
    for (const t of items) {
      const words = [...(t.text ?? []), t.q ?? '', ...(t.a ?? []), ...(t.more ?? []).flatMap((m) => [m.q, ...m.a])].join(' ');
      if (WED.test(words)) ok((t.age?.[0] ?? 0) >= 16, `${scene}: ${t.id} speaks of ${words.match(WED)[0]} and is told by nobody under 16`);
    }
  }
  const l71 = JSON.parse(fs.readFileSync(`${ROOT}data/tales/1871.json`, 'utf8'));
  const nils = 'hh_1871_milwaukee_avenue_031_5';
  ok(readTeller(l71.tellers[nils]).roles.join() === 'youth', `1871: Nils Ward (newsboy, 14) is a youth (${l71.tellers[nils]})`);
  const heard = {}, told = new Set();
  for (let i = 0; i < 40; i += 1) {
    const got = pickTale(l71, nils, heard, { date: '1871-07-15', random: seq(i + 3) });
    told.add(got.tale.id); noteTold(heard, nils, got.tale.id);
  }
  ok(!told.has('s71-wm-stockyards') && !told.has('s71-wm-lumber') && told.has('s71-yo-papers'), `1871: Nils tells a newsboy's stories, never the yards or the lumber (${[...told]})`);
  for (const [pid, row] of Object.entries(l71.tellers)) {
    const who = readTeller(row);
    if (who.age != null && who.age < 17 && !who.child) ok(!who.roles.some((r) => ['workman', 'tradesman', 'gentleman', 'woman', 'lady', 'driver'].includes(r)), `1871: ${pid} (${row}) takes no grown role`);
  }
}

// Kevin 2026-12-11 (1871, Dr. William Dunne: "i asked him to tell me his story and it seemed more like it
// was a generic story"; then Delia Drew, "her too"): everyone of 1871 with a record tells their OWN life,
// from that record, never a town story; the library adds colour that fits their sex, age and life; and
// a calling that names its place is not sent to work at a store (a physician "works at a store").
{
  const { personModel } = await import('../renderers/web/js/person-card.js');
  const { lifeStory, lifeFacts } = await import('../renderers/web/js/life-story.js');
  const lib = JSON.parse(fs.readFileSync(new URL('../data/tales/1871.json', import.meta.url)));
  const rows = JSON.parse(fs.readFileSync(new URL('../data/sidecars/1871/people.json', import.meta.url))).people;
  const bySeg = new Map(lib.life.map((x) => [x.id, x]));
  const SELF_F = /\bmy (?:late )?husband\b|\bwhen I was a girl\b|\bI'm a widow\b/i;
  const SELF_M = /\bmy (?:late )?wife\b|\bthe wife\b|\bwhen I was a (?:boy|lad)\b/i;
  const bad = [], stores = [];
  let told = 0, drawn = 0;
  const files = new Map();
  for (const row of rows) {
    if (!files.has(row.file)) files.set(row.file, JSON.parse(fs.readFileSync(new URL(`../data/residents_1871/${row.file}`, import.meta.url))));
    const household = files.get(row.file);
    const person = household.persons.find((p) => p.id === row.id);
    const model = personModel({ row, person, household, sceneYear: 1871 });
    const story = lifeStory(lib, model, { date: '1871-07-15' });
    if (!lib.tellers[row.id]) continue;   // nobody the town draws (a firm's partner, a baby in arms)
    drawn++;
    if (!story || story.text.length < 2) { bad.push(`${row.id}: no story of their own`); continue; }
    told++;
    const f = lifeFacts(model);
    const text = story.text.join(' ');
    if (f.born && !text.includes(f.born) && !f.bornHere && f.born !== 'Illinois') bad.push(`${row.id}: never says where they were born`);
    if (f.sex === 'm' && SELF_F.test(text)) bad.push(`${row.id}, a man, speaks as a woman`);
    if (f.sex === 'f' && SELF_M.test(text)) bad.push(`${row.id}, a woman, speaks as a man`);
    if (f.age != null && f.age < 16 && /\bmy (?:wife|husband)\b/i.test(text)) bad.push(`${row.id}, a child, speaks of a spouse`);
    for (const sid of story.segments) {
      const seg = bySeg.get(sid);
      if (seg.sex && seg.sex !== f.sex) bad.push(`${row.id} (${f.sex}) tells ${sid}`);
      const [lo = null, hi = null] = seg.age ?? [];
      if (f.age != null && ((lo != null && f.age < lo) || (hi != null && f.age > hi))) bad.push(`${row.id} (${f.age}) tells ${sid}`);
    }
    if (lifeStory(lib, model, { date: '1871-07-15' }).id !== story.id) bad.push(`${row.id} tells it differently twice`);
    const after = lifeStory(lib, model, { date: '1871-10-12' });
    if (!after || after.segments.some((sid) => bySeg.get(sid).slot === 'hopes')) bad.push(`${row.id}: after the fire, no story or the old hopes`);
    if (/^(physician|lawyer|dentist|architect|editor|insurance agent|sailor|conductor|coachman|teacher|student)$/.test(f.callingKey)
      && /\bstore\b|\bshop\b|jeweller|\bproduce house\b/i.test(f.worksAt)) stores.push(`${row.id} (${f.callingKey}) works at ${f.worksAt}`);
  }
  ok(drawn > 4000 && told === drawn, `1871: everyone the town draws tells their own story (${told} of ${drawn}; ${bad.slice(0, 3).join('; ')})`);
  ok(!bad.length, `1871: every own story fits its teller (${bad.slice(0, 4).join('; ')})`);
  ok(!stores.length, `1871: no calling that names its place works at a store (${stores.slice(0, 3).join('; ')})`);
  // Dr. William Dunne's household is one the town draws only as the households fall (T-4169 drew
  // him; T-4167's re-laid houses put another directory resident at his hub), so the pin is every
  // physician of the directory the town draws: each tells his own birthplace, his calling and the
  // number he practises or lives at, never a town story.
  const doctors = rows.filter((r) => r.occupation === 'physician' && r.relationship === 'head' && r.grade === 'attested' && lib.tellers[r.id]);
  const wrong = [];
  for (const row of doctors) {
    const hh = JSON.parse(fs.readFileSync(new URL(`../data/residents_1871/${row.file}`, import.meta.url)));
    const model = personModel({ row, person: hh.persons.find((p) => p.id === row.id), household: hh, sceneYear: 1871 });
    const f = lifeFacts(model);
    const doc = lifeStory(lib, model, { date: '1871-07-15' });
    // T-4422: where the book prints no number and the card's place of work is a street, not a
    // door (a physician's office on Washington Street), the story names that street instead.
    const numbered = /\d/.test(`${f.livesAt} ${f.worksAt}`);
    const street = f.worksAt.match(/\bon ([A-Z][\w. ]+)$/)?.[1];
    const said = numbered ? /\b\d+ (?:[NSEW]\. )?[A-Z0-9]/.test(doc.text.join(' ')) : !!street && doc.text.join(' ').includes(street);
    if (!(doc.text[0].includes(f.born) && /physician/.test(doc.text[1]) && said)) wrong.push(`${row.id} ${row.name}`);
  }
  // T-4183: the town drawn to the 1868-9 Sanborn sheets re-lays the houses, and two attested
  // physicians' households are drawn now (three before).
  ok(doctors.length >= 2 && !wrong.length,
    `1871: every drawn directory physician tells his own life: birthplace, calling, number or street (${doctors.length}; ${wrong.slice(0, 3).join('; ')})`);
}

// T-4172 (L18): every year's people tell their own record where it says where they come from and
// two things more (tale-teller.js); 1835's age bands are no ages to tell; a woman named
// by her husband is Mrs. and her surname; a coachman is not the one who minds the children.
{
  const path = await import('node:path');
  const { personModel } = await import('../renderers/web/js/person-card.js');
  const { lifeStory } = await import('../renderers/web/js/life-story.js');
  const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url)));
  const storyOf = (year, civil, id) => {
    const doc = read(`data/sidecars/${year}/people.json`);
    const row = doc.people.find((r) => r.id === id);
    const hh = read(path.posix.join(doc.residents_root ?? 'data/residents', row.file));
    return lifeStory({}, personModel({ row, person: hh.persons.find((p) => p.id === id), household: hh, sceneYear: civil }), { date: `${year}-07-01` });
  };
  const doc = read('data/sidecars/1904/people.json');
  let told = 0;
  for (const row of doc.people) {
    const hh = read(path.posix.join(doc.residents_root, row.file));
    const s = lifeStory({}, personModel({ row, person: hh.persons.find((p) => p.id === row.id), household: hh, sceneYear: 1900 }), { date: '1904-07-01' });
    if (s?.rooted && s.text.length >= 3) told++;
    if (s) ok(!/_|none recorded|\bone years\b/.test(s.text.join(' ')), `1904 ${row.id}: said in words`);
  }
  ok(told >= 250, `1904: most people tell their own record (${told} of ${doc.people.length})`);
  const j = storyOf('1904', 1900, 'glessner_john_j');
  ok(j.rooted && /Zanesville/.test(j.text[0]) && /Frances/.test(j.text.join(' ')) && /1800 Prairie Avenue/.test(j.text.join(' ')), 'John J. Glessner: Zanesville, Frances, 1800 Prairie Avenue');
  ok(!/Kate/.test(j.text.join(' ')), 'the Glessners keep one cook, not Kate Ryan');
  const coach = storyOf('1904', 1900, 'pa1904_armour_mrs_philip_d_c1900_joseph_daniels').text.join(' ');
  ok(/coachman/.test(coach) && !/mind them/.test(coach) && /Armours/.test(coach), 'a coachman works for the Armours and minds no children');
  const keith = storyOf('1904', 1900, 'pa1904_keith_edson_jr_at_1906').text.join(' ');
  ok(/my mother, Mrs\. Keith/.test(keith), `a mother named by her husband is Mrs. Keith (${keith.slice(0, 80)})`);
  const chapin = storyOf('1835', 1835, 'rc_chapin_hannah').text.join(' ');
  ok(!/years old|who is a baby/.test(chapin), '1835: an age band is no age to tell');
}

// T-4186 (Kevin 2026-12-13: "People in 1812 and 1835 still tell a town story, because their records
// are too thin"): 1812's named people tell their written story in their own words, on the days it
// holds; its camp people their reconstructed history in the first person; 1835's households where
// they came from, when and why, their calling, family and side of the river.
{
  const path = await import('node:path');
  const { personModel } = await import('../renderers/web/js/person-card.js');
  const { lifeStory } = await import('../renderers/web/js/life-story.js');
  const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url)));
  const own = read('data/residents_1812/own_words.json');
  const stories = read('data/residents_1812/stories.json').stories;
  ok(Object.keys(stories).every((id) => Array.isArray(own.words[id]) && own.words[id].length), '1812: every written story has its own words');
  const tell = (year, civil, date) => {
    const doc = read(`data/sidecars/${year}/people.json`);
    const root = doc.residents_root ?? 'data/residents';
    const words = year === '1812' ? own.words : {};
    const out = new Map();
    for (const row of doc.people) {
      const hh = read(path.posix.join(root, row.file));
      out.set(row.id, lifeStory({}, personModel({ row, person: hh.persons.find((p) => p.id === row.id), household: hh, sceneYear: civil, ownWords: words[row.id] }), { date }));
    }
    return out;
  };
  const y12 = tell('1812', 1812, '1812-08-14');
  const told12 = [...y12.values()].filter((s) => s?.enough).length;
  ok(told12 >= 820, `1812: nearly everyone tells their own story (${told12} of ${y12.size})`);
  for (const [id, s] of y12) {
    if (!s?.enough) continue;
    const t = s.text.join(' ');
    ok(!/\b(?:He|She) (?:is|came|has|hunts|knows|lives)\b|\bthis child\b|is put with|Governor Edwards described/.test(t), `1812 ${id}: told in the first person (${t.slice(0, 90)})`);
    ok(!/made (?:his|her|my) mark|15 August|on the 15th|captiv|killed (?:him|her|me) /.test(t) || /Lalime/.test(t), `1812 ${id}: nothing of the days after the scene's (${t.slice(0, 90)})`);
  }
  const kinzie = (date) => tell('1812', 1812, date).get('kinzie_john_elder').text.join(' ');
  ok(/Quebec in 1763/.test(kinzie('1812-08-14')) && /twelfth of August/.test(kinzie('1812-08-14')) && !/twelfth of August|Lalime/.test(kinzie('1812-06-01')),
    'John Kinzie tells what had happened by the day asked: Lalime after 17 June, the council after 12 August');
  const camp = y12.get('gathering_1812_south_west_005').text.join(' ');
  ok(/^I'm six years old\. I am Potawatomi, and my family is of Main Poc's band/.test(camp) && /my father, Swims at Dusk/.test(camp), `a child of the camp tells their band and lodge (${camp.slice(0, 120)})`);
  const y35 = tell('1835', 1835, '1835-07-01');
  const told35 = [...y35.values()].filter((s) => s?.enough).length;
  ok(told35 >= 3000, `1835: most people tell their own story (${told35} of ${y35.size})`);
  const mulford = y35.get('mulford_e_h').text.join(' ');
  ok(/^We came to Chicago from England in 1833\. What brought us here was a mechanic's trade/.test(mulford) && /watchmaker/.test(mulford) && /south side of the river/.test(mulford),
    `E. H. Mulford: England in 1833 (a year the record reads), his trade, the south side (${mulford.slice(0, 100)})`);
  const allen = y35.get('rc_allen_lieut_james_child_1').text.join(' ');
  ok(/my father, Lieutenant Allen/.test(allen) && !/Lieut\./.test(allen), 'an officer the record names by his rank is said by it');
  for (const [id, s] of y35) if (s?.enough) ok(!/\bfrom the? ?\.|\bfrom The\b|  |\.\./.test(s.text.join(' ')), `1835 ${id}: said cleanly (${s.text.join(' ').slice(0, 80)})`);
  ok(/sleep in the barracks/.test(y35.get('rc_hastings_hiram').text.join(' ')) && /tent at the landing place/.test(y35.get('rc_chapin_alanson').text.join(' ')),
    "1835's garrison and its strangers of the season say where they sleep");
}

// T-4185 (Kevin 2026-12-13: "Crowd extras still can't tell stories"): a figure of the crowd tells a
// life from its stand-in's kind of life, the same each time, never the stand-in's own record.
{
  const { extraLife } = await import('../renderers/web/js/life-story.js');
  const { extraId } = await import('../renderers/web/js/stand-ins.js');
  const lib = JSON.parse(fs.readFileSync(new URL('../data/tales/1871.json', import.meta.url)));
  let told = 0;
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const id = extraId(`k${i}`, ['hm08_man', 'hm08_woman', 'boy_1871', 'girl_1871'][i % 4]);
    for (const date of ['1871-07-01', '1871-10-09', '1871-10-12']) {
      const s = extraLife(lib, id, { date });
      if (!s) continue;
      told++;
      seen.add(s.id);
      ok(s.enough && s.text.length >= 1 && s.segments.every((sid) => lib.life.some((x) => x.id === sid)), `${id}: a life from the library's segments`);
      ok(JSON.stringify(extraLife(lib, id, { date })) === JSON.stringify(s), `${id}: the same life each time`);
      const kid = /^extra:[mf]c:/.test(id);
      ok(!kid || !s.segments.some((sid) => /-(?:trade|labor|office|house|needle)$|wife|husband/.test(sid)), `${id}: a child tells no grown-up's work (${s.segments})`);
    }
  }
  ok(told >= 1150, `crowd figures tell a life of their own (${told} of 1200)`);
  ok(seen.size >= 40, `and not all the same one (${seen.size})`);
  ok(extraLife(lib, 'hh_1871_someone', {}) === null, 'a carded person is never told as the crowd');
}

console.log(`test_tales: ${checks} checks passed`);
