#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Usage: node tools/test_encounter_voices.mjs [path/to/voice-pack/index.json]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { useNaturalVoice } from '../renderers/web/js/encounter-reader.js';
import { createReplyVoice } from '../renderers/web/js/encounter-stream.js';
import { pathToFileURL } from 'node:url';
import { createStreetTalk, speakersOf, personVoice, sayKey, STREET } from '../renderers/web/js/street-talk.js';
import { textKey } from '../renderers/web/js/narration.js';
import { speakerContext, turnPlayer } from '../renderers/web/js/encounter.js';
import { dialogueTurn } from '../renderers/web/js/encounter-dialogue.js';
import { personModel } from '../renderers/web/js/person-card.js';
import { readTeller } from '../renderers/web/js/tales.js';
import { chooseReader, deviceReader, encounterVoice, packClip, speechPieces } from '../renderers/web/js/encounter-voices.js';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const root = new URL('../', import.meta.url);
const packPath = process.argv[2] ? pathToFileURL(process.argv[2]) : new URL('renderers/web/encounter-voices/index.json', root);
const pack = read(packPath), voicePack = new URL('https://test.local/voices/index.json');
const base = new URL('https://test.local/street/'), location = new URL('https://test.local/narration/index.json');
const script = read(new URL('encounter_voices.json', import.meta.url));
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

class Media extends EventTarget {
  paused = true;
  currentTime = 0;
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  end() { this.pause(); this.dispatchEvent(new Event('ended')); }
}
function player(options = {}) {
  const starts = [], ends = [], poses = [], requests = [], media = new Media();
  const ctx = { createMediaElementSource: () => ({ connect() {}, disconnect() {} }),
    createGain: () => ({ gain: { value: 0 }, connect() {}, disconnect() {} }) };
  const mix = { audible: true, volume: .7, ctx, bus: {} };
  const actor = { e: 1, n: 0, actions: { setTalk(v) { this.talking = v; }, mouth: {
    say() {}, hush() {}, articulate(v) { poses.push([...v]); },
  } } };
  const events = { actor, onStart: e => starts.push(e), onEnd: e => ends.push(e.reason) };
  const talk = createStreetTalk({ scene: '1933', base, location, interactive: true, library: false, voicePack,
    media: () => media, visitor: () => ({ e: 0, n: 0 }), speech: () => mix,
    fetcher: async url => { requests.push(String(url)); return Response.json(pack); }, ...options });
  return { talk, starts, ends, poses, events, media, actor, mix, requests };
}

// Free chat borrows the same media element and spatial mix, including
// across sentences. Reject a replaced audio context until the next turn.
{
  let narration = true;
  const { talk, actor, media, mix } = player({ busy: kind => narration && kind === 'tell' });
  assert.equal(talk.replyOutput(actor, () => {}), null);
  narration = false;
  let interrupted = 0;
  const first = talk.replyOutput(actor, () => { first.release(); interrupted++; });
  assert.equal(first.media, media);
  assert(first.place(1, true));
  narration = true;
  assert(!first.place(1));
  narration = false;
  assert.equal(talk.replyOutput(actor, () => {}), null);
  talk.stop();
  assert.equal(interrupted, 1);
  const second = talk.replyOutput(actor, () => second.release());
  assert.equal(second.media, media);
  first.release();
  assert(second.place(.8));
  mix.ctx = {};
  assert.equal(second.place(1), false);
  second.release();
  talk.dispose();
}

// Nearby crowd members often share a numeric prefix. They used to have the
// exact same pitch. Their registers now carry across media and local speech.
{
  const group = Array.from({ length: 10 }, (_, i) => 'extra:m:visitor-' + i);
  const cast = group.map(id => encounterVoice(id, { sex: 'm', age: 32 }));
  assert.ok(new Set(cast.map(c => c.timbre)).size >= 8);
  for (const [i, c] of cast.entries()) {
    assert.equal(c.profile, 'm1');
    assert.ok(Math.abs(Math.log2(c.timbre) * 12) < 1);
    assert.equal(Math.sign(c.timbre - 1), Math.sign(c.pitch - 1));
    assert.equal(c.timbre, encounterVoice(group[i], { sex: 'm', age: 32, delivery: 'yell' }).timbre);
  }
  const clause = 'The path follows the river from the landing to the houses along the south bank,';
  const line = clause + ' where Mr. Smith and his family ' + 'often go out to look at the boats '.repeat(6);
  const parts = speechPieces(line);
  assert.equal(parts[0], clause);
  assert.equal(parts.join(''), line);
  assert.ok(parts.every(s => s.trim() && s.length <= 180));
}

// A sampled age of zero is not a verified infant. The card can withhold it.
{
  const actor = { person: { sex: 'f', age: 0 } };
  assert.equal(encounterVoice('a', { actor, child: true, age: null }).toddler, false);
  assert.equal(encounterVoice('a', { actor }).toddler, true);
}

// Eight 1812 children share one rig. Both stated ages and the teller's
// child role must survive the complete turn player, including long answers.
// An unclassified toddler still cannot borrow an adult's line.
{
  const scene = '1812', lib = read(new URL('data/tales/1812.json', root));
  const dir = new URL('data/humans/instances/1812/', root);
  const { talk, media, actor } = player({ scene });
  const seen = new Set();
  for (const id of read(new URL('index.json', dir)).instances) {
    const instance = read(new URL(id + '.json', dir));
    if (instance.appearance?.asset_id !== 'child_toddler_1812') continue;
    const personId = instance.person_id;
    actor.instance = instance;
    const who = speakerContext({ scene, lib, thing: { personId, actor } });
    const visit = turnPlayer(actor, talk, who, false);
    for (const intent of ['chat', 'help', 'local']) {
      const states = [], turn = dialogueTurn(who, null, intent);
      await visit.play(turn, state => states.push(state));
      talk.update(0); await tick();
      assert.equal(states.at(-1), 'speaking', personId + ' ' + intent);
      media.end();
      assert.equal(states.at(-1), 'done');
    }
    visit.end();
    seen.add(personId);
  }
  for (const id of ['kinzie_maria_indiana', 'kinzie_robert_allen', 'burns_child_b']) assert.ok(seen.has(id));
  assert.ok(encounterVoice('unknown', { actor }).toddler);
  assert.equal(await talk.speak('unknown', ['Good day to you.'], { actor }), false);
  talk.dispose();
}

// A missing tale or card must not turn a borrowed costume into a grown-up
// script or a long, unplayable answer. A fire warning stays age appropriate.
{
  const thing = (personId, asset_id) => ({ personId, actor: { instance: { appearance: { asset_id } } } });
  const child = speakerContext({ thing: thing('rc_bacon_phebe_3', 'flynn_mary_1835_dress_study'),
    scene: '1835', routine: 'girl' });
  assert.equal(child.child, true);
  assert.match(dialogueTurn(child, null, 'chat').text, /guessing game/);
  const small = speakerContext({ thing: thing('unknown', 'child_toddler_1812'), scene: '1871',
    date: '1871-10-08', fire: true });
  const warning = dialogueTurn(small, null, 'local');
  assert.equal(warning.young, true);
  assert.deepEqual([warning.text, warning.delivery], ['Look!', 'yell']);
  assert.equal(dialogueTurn(small, null, 'help').effects.length, 0);
}

// Every packaged line must be playable for its intended speaker and delivery.
for (const c of pack.clips) {
  const bytes = fs.readFileSync(new URL(c.file, packPath));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), c.sha256, c.file);
  const selected = packClip(pack, voicePack, c.text, c);
  assert.equal(selected.file, c.file);
  if (c.emotion) assert.notEqual(packClip(pack, voicePack, c.text, { ...c, emotion: 'unspecified' })?.file, c.file);
  if (c.alignment) assert.ok(selected.track && !c.alignment.reviewed);
  assert.equal(packClip(pack, voicePack, c.text + '?', c), null);
}
for (const profile of Object.keys(script.profiles)) for (const row of script.lines) {
  if (!row.profiles || row.profiles.includes(profile))
    assert.ok(packClip(pack, voicePack, row.text, { ...row, profile }), profile + ' ' + row.id);
}

// The Sauganash Hotel demonstration must work on a static mirror with no
// speech service, device voice or hosted library. Derive the lines from the
// resident cards and the actual puzzle, so a wording or casting change fails.
{
  const scene = read(new URL('data/scenes/1835.json', root));
  const lib = read(new URL('data/tales/1835.json', root));
  const resident = (personId, file) => {
    const household = read(new URL('data/residents/' + file + '.json', root));
    const person = household.persons.find(p => p.id === personId);
    const model = personModel({ person, sceneYear: '1835', row: {}, household });
    return speakerContext({ thing: { personId }, scene: '1835', model, lib, hour: 14 });
  };
  const fullerton = resident('fullerton_alexander', 'households/hh_fullerton_alexander');
  const sheldon = resident('rc_sheldon_orrin', 'lodgers/hh_lodging_sauganash_hotel');
  fullerton.here = { e: 106.39, n: -116.55 }; // Find stand outside the hotel
  fullerton.places = scene.anchors.filter(a => scene.roam_starts.ids.includes(a.id))
    .map(a => ({ id: a.id, label: a.short || a.label, e: a.local_e, n: a.local_n }));
  fullerton.orders = [{ id: 'goods', label: 'Carry goods' }];
  const { talk, media, events, starts, requests } = player({ scene: '1835' });
  const files = new Set();
  async function play(who, { text, emotion, delivery = 'talk' }) {
    assert.ok(await talk.speak(who.personId, [text], { ...events, age: who.age, sex: who.sex, delivery, emotion }), text);
    talk.update(0); await tick();
    assert.equal(starts.at(-1)?.source, 'pack');
    files.add(media.src);
    media.end();
  }
  let turn;
  async function ask(input) {
    turn = dialogueTurn(fullerton, turn?.state, input);
    await play(fullerton, turn);
  }
  for (const choice of ['greet', 'story', 'help', 'collect']) await ask(choice);
  await play(sheldon, dialogueTurn(sheldon));
  await play(sheldon, { text: turn.item.reply, emotion: 'concentration' });
  fullerton.errand = { id: fullerton.personId, state: turn.state, witness: { id: sheldon.personId } };
  await ask('greet');
  await play(fullerton, { text: turn.item.thanks, emotion: 'smile' });
  await ask('Where are the Forks?');
  await ask('Would you carry this box for me?');
  assert.equal(files.size, 10);
  assert.deepEqual(requests, [voicePack.href]);
  talk.dispose();
  console.log('PASS 1835 static speech, 10 distinct replies from the pack');
}

// Resolve a real queued greeting for every teller, including people absent from street talk.
// This tests selection and playback wiring against the real pack, using a mock audio element.
let total = 0, unmapped = 0;
for (const scene of ['1812', '1835', '1871', '1893_downtown', '1904']) {
  const street = read(new URL('data/narration/street/' + scene + '.json', root));
  const tellers = scene === '1893_downtown' ? {} : read(new URL('data/tales/' + scene + '.json', root)).tellers;
  const ids = new Set([...Object.keys(tellers), ...Object.keys(street.people), ...street.own ?? []]);
  const { talk, actor, media } = player({ scene, library: true, fetcher: async url => Response.json(
    String(url) === location.href ? { clips: {} } : String(url) === voicePack.href ? pack : street) });
  let missing = 0;
  for (const id of ids) {
    const hints = tellers[id] ? readTeller(tellers[id]) : {};
    hints.child ||= hints.roles?.includes('toddler') || hints.roles?.includes('child') || (hints.age != null && hints.age < 16);
    const who = encounterVoice(id, { ...hints, voice: personVoice(street, id)?.voice });
    if (!speakersOf(street, id).length) missing++;
    const little = hints.roles?.includes('toddler') || (hints.age != null && hints.age < 5);
    const text = little ? 'Hello!' : 'Good day to you.';
    assert.ok(await talk.speak(id, [text], { actor, ...hints }), scene + '/' + id);
    talk.update(0);
    await Promise.resolve();
    assert.equal(media.src, packClip(pack, voicePack, text, who)?.url, scene + '/' + id);
    assert.equal(media.playbackRate, who.timbre);
    assert.equal(media.preservesPitch, false);
    media.end();
    assert.equal(talk.state.telling, null);
  }
  console.log(scene, ids.size, 'cast,', missing, 'without a street mapping');
  total += ids.size; unmapped += missing;
  talk.dispose();
}
console.log(total, 'speaker rows,', unmapped, 'newly covered');

// The 1835 street roster omits some school-age tellers. Their role answers
// and follow-ups already exist in the shared boy's voice. Match exact words
// without changing the speaker of personal stories or the ambient roster.
{
  const scene = '1835', personId = 'rc_bourassa_madeleine_1';
  const lib = read(new URL('data/tales/1835.json', root));
  const street = read(new URL('data/narration/street/1835.json', root));
  assert.deepEqual(speakersOf(street, personId), []);
  const who = speakerContext({ scene, thing: { personId }, lib, date: '1835-07-01' });
  const clips = {}, turns = [];
  for (const id of ['a35-tm-auction', 'a35-tm-surveyor', 'a35-tm-fur']) {
    const first = dialogueTurn(who, null, 'ask:' + id);
    const follow = dialogueTurn({ ...who, previous: first }, first.state, 'follow:' + id + ':0');
    for (const [turn, suffix] of [[first, ''], [follow, '.more0']]) {
      assert.ok(turn.intent.endsWith(id + (suffix ? ':0' : '')));
      const sha = await textKey(turn.text), speaker = 'street:boy';
      clips[sayKey(sha, speaker)] = { scene, speaker, text_sha256: sha, part: 'tale',
        part_id: id + suffix + ':0@' + speaker, file: 'narration/' + id + suffix + '.mp3' };
      turns.push(turn);
    }
  }
  const word = turns[0].text, sha = await textKey(word);
  clips[sayKey(sha, 'street:mannered_boy')] = { file: 'narration/own.mp3' };
  street.people.mapped = 'mannered_boy';
  const unrelated = 'This is a personal story.', key = await textKey(unrelated);
  clips[sayKey(key, 'street:boy')] = { ...clips[sayKey(sha, 'street:boy')], text_sha256: key, part_id: 'personal:0@street:boy' };
  const { talk, events, media, starts } = player({ scene, library: true, voicePack: null,
    fetcher: async url => Response.json(String(url) === location.href ? { clips } : street) });
  const options = { ...who, ...events, delivery: 'talk', emotion: 'concentration' };
  for (const turn of turns) {
    assert.ok(await talk.speak(personId, turn.lines, options));
    talk.update(0); await tick();
    assert.equal(starts.at(-1).source, 'recording');
    assert.equal(starts.at(-1).text, turn.text);
    media.end();
  }
  assert.ok(await talk.speak('mapped', [word], options));
  talk.update(0); await tick();
  assert.match(media.src, /\/own\.mp3$/);
  media.end();
  for (const hint of [{ age: 2 }, { age: 24 }, { child: false }, { sex: 'f' }, { delivery: 'whisper' }]) {
    assert.equal(await talk.speak(personId, [word], { ...options, ...hint }), false);
  }
  for (const text of [unrelated, word + ' More.']) assert.equal(await talk.speak(personId, [text], options), false);
  talk.dispose();
}

{
  // The matching complete recording wins over a partial variant or a new take.
  const lines = ['Good day to you.', 'Is that so?'], clips = {};
  for (const [i, line] of lines.entries()) clips[sayKey(await textKey(line), 'street:lady')] = { file: 'narration/' + i + '.mp3' };
  clips[sayKey(await textKey(lines[0]), 'street:lady@b')] = { file: 'narration/partial.mp3' };
  let packed = false;
  const { talk, events, media, starts, ends } = player({ scene: '1835', library: true, fetcher: async url => {
    if (String(url) === voicePack.href) packed = true;
    return Response.json(String(url) === location.href ? { clips } : { people: { a: 'lady//b' }, lines: [] });
  } });
  assert.ok(await talk.speak('a', lines, events));
  for (const i of [0, 1]) {
    talk.update(1); await tick();
    assert.equal(media.src, 'https://test.local/narration/' + i + '.mp3');
    assert.equal(media.playbackRate, 1);
    assert.equal(media.preservesPitch, true);
    media.end();
  }
  assert.deepEqual(starts.map(r => r.source), ['recording', 'recording']);
  assert.deepEqual(ends, ['ended']); assert.equal(packed, false);
}

// One fully recorded pack performance beats a partial or unreachable
// recording. When no complete reading exists, keep what can be heard.
for (const unavailable of ['partial', 'offline']) {
  const first = 'Good day to you.';
  const second = pack.clips.find(c => c.profile === 'm1' && c.delivery === 'talk' && c.emotion === 'smile').text;
  const clips = { [sayKey(await textKey(first), 'street:gent')]: { file: 'narration/first.mp3' } };
  if (unavailable === 'offline') clips[sayKey(await textKey(second), 'street:gent')] = { file: 'narration/second.mp3' };
  const { talk, events, media, starts, ends } = player({ library: true, fetcher: async url => Response.json(
    String(url) === location.href ? { clips } : String(url) === voicePack.href ? pack : { people: { a: 'gent' }, lines: [] }) });
  const options = { ...events, sex: 'm', age: 31, emotion: 'smile' };
  assert.ok(await talk.speak('a', [first, second], options));
  if (unavailable === 'offline') {
    media.play = () => Promise.reject(Error('offline'));
    talk.update(0); await tick();
    assert.match(media.src, /narration\/first\.mp3$/);
    media.play = Media.prototype.play;
  }
  for (const line of [first, second]) {
    talk.update(1); await tick();
    assert.equal(starts.at(-1).text, line);
    assert.equal(starts.at(-1).source, 'pack');
    media.end();
  }
  assert.ok(await talk.speak('a', [first, 'An unrecorded paragraph.'], options));
  talk.update(1); await tick();
  assert.equal(starts.at(-1).source, 'recording');
  media.end(); talk.update(1);
  assert.deepEqual(ends, ['ended', 'unavailable']);
  talk.dispose();
}

// A temporary loss of connectivity must not silence a whole session.
{
  let attempts = 0;
  const { talk, events, starts, media } = player({ fetcher: async () => {
    if (!attempts++) throw Error('offline');
    return Response.json(pack);
  } });
  assert.equal(await talk.speak('a', ['Good day to you.'], events), false);
  assert.ok(await talk.speak('a', ['Good day to you.'], events));
  talk.update(0); await tick();
  assert.equal(attempts, 2);
  assert.equal(starts[0].source, 'pack');
  media.end();
}

// An exact, long take must play whole even if a live reader is configured.
{
  const text = 'There was a time when I could tell you every name on this street. '.repeat(5).trim();
  const takes = pack.clips.filter(c => c.text === 'Good day to you.').map(c => ({ ...c, text }));
  let calls = 0;
  const { talk, events, starts, media } = player({
    fetcher: async () => Response.json({ version: 1, clips: takes }),
    synthesize: async () => { calls++; },
  });
  assert.ok(await talk.speak('a', [text], events));
  talk.update(0); await tick();
  assert.equal(starts[0].source, 'pack');
  assert.equal(starts[0].text, text);
  assert.equal(calls, 0);
  media.end();
}

// A reply replaced during load resolves false promptly. Late audio must not
// resume talking, take over the next turn, or strand an object URL.
{
  let resolve, signal;
  const { talk, starts, ends, events, media, requests } = player({
    synthesize: r => { signal = r.signal; return new Promise(done => { resolve = done; }); },
  });
  const pending = talk.speak('a', ['New line.'], events);
  for (let i = 0; !resolve && i < 50; i++) await tick();
  assert.ok(resolve);
  talk.stop();
  assert.ok(signal.aborted);
  assert.equal(await pending, false);
  assert.ok(await talk.speak('b', ['Over here!'], { ...events, delivery: 'shout' }));
  talk.update(0);
  const blob = URL.createObjectURL(new Blob(['test']));
  resolve({ url: blob, seconds: 1 });
  await tick();
  await assert.rejects(fetch(blob));
  assert.deepEqual(starts.map(x => x.source), ['pack']);
  assert.equal(requests.length, 1);
  talk.stop(); media.end();
  assert.deepEqual(ends, ['stopped']);
}
{
  let release;
  const { talk, media, actor } = player({ library: true, fetcher: () => new Promise(resolve => { release = resolve; }) });
  talk.greet('a', actor);
  talk.stop();
  release(new Response(null, { status: 404 }));
  await tick(); talk.update(1);
  assert.equal(media.src, undefined);
}
{
  const blob = URL.createObjectURL(new Blob(['test']));
  const { talk, events, media, starts, ends } = player({ synthesize: async () => ({ url: blob, seconds: 2 }) });
  assert.ok(await talk.speak('a', ['New line.'], events));
  talk.update(0); await tick();
  assert.equal(media.src, blob);
  assert.equal(starts[0].source, 'synthesis'); media.end();
  assert.deepEqual(ends, ['ended']); await assert.rejects(fetch(blob));
}

{
  // A hosted file that was indexed but cannot be played falls back locally.
  const text = 'Good day to you.';
  const clips = { [sayKey(await textKey(text), 'street:lady')]: { file: 'narration/unreachable.mp3' } };
  const { talk, media, events, starts, ends } = player({ library: true, fetcher: async url => {
    if (String(url) === voicePack.href) return Response.json(pack);
    return Response.json(String(url) === location.href ? { clips } : { lines: [], people: { a: 'lady' } });
  } });
  media.play = () => media.src.endsWith('unreachable.mp3') ? Promise.reject(Error('offline')) : Promise.resolve();
  assert.ok(await talk.speak('a', [text], events));
  talk.update(0); await tick(); talk.update(0); await tick();
  assert.deepEqual(starts.map(r => r.source), ['pack']);
  media.end(); assert.deepEqual(ends, ['ended']);
}
{
  const calls = [], urls = [];
  const { talk, events, media, starts, ends } = player({ synthesize: async ({ text }) => {
    calls.push(text);
    const url = URL.createObjectURL(new Blob(['test']));
    urls.push(url);
    return { url, seconds: 2 };
  } });
  const long = 'One more turn along the bank, just there at the edge of the water. '.repeat(9).trim();
  assert.ok(await talk.speak('a', [long], events));
  assert.equal(calls.length, 1, 'the first section can begin alone');
  for (const i of speechPieces(long).keys()) {
    talk.update(.2); await tick();
    assert.equal(talk.state.telling.of, 1);
    assert.ok(calls.length <= i + 2);
    assert.equal(media.src, urls[i]);
    media.end();
  }
  assert.equal(calls.join(''), long);
  assert.ok(calls.every(s => s.length <= 180));
  assert.ok(starts.every(r => r.paragraph === 0));
  assert.deepEqual(ends, ['ended']);
  for (const url of urls) await assert.rejects(fetch(url));
}
for (const failure of ['rejected', 'stalled']) {
  // The remote index may be cached when a recording is not. Its full paragraph
  // must still fit the local renderer, and a later line cannot take its place.
  const words = 'There is another bend in the river beyond the point. '.repeat(7).trim();
  const next = 'Follow me.';
  const clips = { [sayKey(await textKey(words), 'street:lady')]: { file: 'narration/offline.mp3' } };
  const calls = [];
  const { talk, media, events, starts, ends } = player({
    library: true,
    fetcher: async url => Response.json(String(url) === location.href ? { clips }
      : String(url) === voicePack.href ? pack : { lines: [], people: { a: 'lady' } }),
    synthesize: async ({ text }) => {
      calls.push(text);
      if (text.length > 240) return null;
      return { url: URL.createObjectURL(new Blob(['test'])), seconds: 2 };
    },
  });
  let reject;
  media.play = () => media.src.endsWith('/offline.mp3')
    ? new Promise((_, fail) => { reject = fail; }) : Promise.resolve();
  assert.ok(await talk.speak('a', [words, next], events));
  talk.update(0); await tick();
  assert.equal(media.src, 'https://test.local/narration/offline.mp3');
  assert.deepEqual(calls, [], 'do not queue a later question ahead of an unresolved recording');
  if (failure === 'stalled') talk.update(13);
  else reject(Error('offline'));
  await tick();
  const pieces = speechPieces(words);
  for (const i of [...pieces, next].keys()) {
    talk.update(1); await tick();
    assert.equal(talk.state.telling?.of, 2);
    assert.equal(starts[i].paragraph, i < pieces.length ? 0 : 1);
    assert.equal(starts[i].source, 'synthesis');
    media.end();
  }
  assert.deepEqual(calls, [...pieces, next]);
  assert.deepEqual(ends, ['ended']);
}
const voices = [{ lang: 'en-US', localService: false, name: 'Remote' },
  { lang: 'en-US', localService: true, name: 'Bubbles' }, { lang: 'en-GB', localService: true, name: 'Daniel' },
  { lang: 'en-US', localService: true, name: 'Samantha' }];
const utterances = [];
let cancelled = 0;
globalThis.document = new EventTarget();
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
// Some browsers report online voices first, then several partial lists.
// Cancelling a turn must leave the next turn free to discover a local reader.
{
  const casting = encounterVoice('a', { sex: 'm' });
  const synth = globalThis.speechSynthesis = new EventTarget();
  let installed = voices.slice(0, 1);
  synth.getVoices = () => installed;
  const cancel = new AbortController(), { signal } = new AbortController();
  const stopped = deviceReader(casting, cancel.signal);
  cancel.abort();
  assert.equal(await stopped, null);
  const delayed = deviceReader(casting, signal);
  installed = voices.slice(0, 2);
  synth.dispatchEvent(new Event('voiceschanged'));
  await Promise.resolve();
  installed = voices;
  synth.dispatchEvent(new Event('voiceschanged'));
  assert.equal(await delayed, voices[2]);

  // A permanently remote list costs one bounded wait. A later install
  // must still be picked up. Advance the timer without delaying the gate.
  globalThis.speechSynthesis = Object.assign(new EventTarget(), { getVoices: synth.getVoices });
  installed = voices.slice(0, 1);
  const timer = globalThis.setTimeout, waits = [];
  try {
    globalThis.setTimeout = (done, ms) => { waits.push(ms); queueMicrotask(done); };
    assert.equal(await deviceReader(casting, signal), null);
    assert.equal(await deviceReader(casting, signal), null);
    installed = voices;
    assert.equal(await deviceReader(casting, signal), voices[2]);
    assert.deepEqual(waits, [1500]);
  } finally { globalThis.setTimeout = timer; }
}
globalThis.speechSynthesis = { getVoices: () => voices, speak(u) { utterances.push(u); u.onstart(); }, cancel() { cancelled++; } };
try {
  // The legacy full reading of a 1904 card remains independent of Talk.
  const { talk, events, poses, starts, ends, mix } = player({ scene: '1904', interactive: false });
  const line = 'It was a long walk home. '.repeat(18).trim();
  const options = { ...events, sex: 'm', delivery: 'whisper', emotion: 'sad', readFull: true };
  const casting = encounterVoice('a', options);
  assert.equal(chooseReader(voices, casting), voices[2]);
  assert.equal(chooseReader([...voices].reverse(), casting), voices[2]);
  assert.equal(chooseReader(voices.slice(0, 2), casting), null);
  assert.ok(await talk.speak('a', [line], options)); talk.update(0);
  const quiet = utterances[0];
  assert.equal(quiet.voice, voices[2]);
  quiet.onboundary({ charIndex: 3 }); talk.update(.05);
  assert.ok(poses.length && poses[0].every(Number.isFinite));
  quiet.onend();
  assert.equal(utterances.map(u => u.text).join(''), line);
  assert.equal(starts.length, 1); assert.deepEqual(ends, ['ended']);
  assert.ok(await talk.speak('a', ['Stop!'], { ...options, delivery: 'yell', emotion: 'mad' }));
  talk.update(0); const loud = utterances.at(-1);
  assert.ok(loud.pitch > quiet.pitch && loud.rate > quiet.rate && loud.volume > quiet.volume);
  quiet.onend(); assert.ok(talk.state.speaking);
  document.hidden = true; document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(cancelled, 1); assert.equal(talk.state.speaking, null);
  document.hidden = false; mix.audible = false;
  assert.equal(await talk.speak('a', ['Stop!'], options), false);
  assert.equal(utterances.at(-1), loud);

  // With interactive voices off, a missing line or broken recording must
  // never send a resident's words to even a locally installed OS reader.
  const spoken = utterances.length;
  const missing = player({ scene: '1904' });
  const direct = { ...missing.events, sex: 'm', age: 31, readFull: true, conversation: true };
  assert.equal(await missing.talk.speak('a', [line], direct), false);
  assert.equal(await missing.talk.speak('a', ['Good day to you.', line], direct), false);
  assert.deepEqual(missing.starts, []);
  missing.media.play = () => Promise.reject(new Error('playback refused'));
  assert.ok(await missing.talk.speak('a', ['Good day to you.'], direct));
  missing.talk.update(0); await tick();
  assert.deepEqual(missing.ends, ['error']);
  assert.equal(utterances.length, spoken);
  missing.talk.dispose();

  // A legacy file-only entry still works for a story card. Talk needs
  // speaker, performer and text metadata even if the card already played it.
  const id = 'pa1904_glessner_john_j_c1900_charles_nelson';
  const greeting = 'Good day to you.', hosted = 'An answer from the narration library.';
  const clips = {};
  for (const text of [greeting, hosted]) clips[sayKey(await textKey(text), id)] = { file: 'narration/charles.mp3' };
  const saved = player({ scene: '1904', library: true, fetcher: async url => Response.json(
    String(url) === location.href ? { clips } : String(url) === voicePack.href ? pack : { own: [id], lines: [] }) });
  const card = { ...saved.events, age: 56, sex: 'm', readFull: true };
  for (const text of [greeting, hosted]) {
    assert.ok(await saved.talk.speak(id, [text], card));
    saved.talk.update(0); await tick();
    assert.equal(saved.starts.at(-1).source, 'recording');
    saved.media.end();
  }
  const session = turnPlayer(saved.actor, saved.talk, { personId: id, age: 56, sex: 'm' }, false);
  const states = [];
  for (const text of [greeting, hosted, greeting]) {
    await session.play({ text, lines: [text], delivery: 'talk' }, state => states.push(state));
    saved.talk.update(0); await tick();
    if (text === hosted) assert.equal(states.at(-1), 'caption');
    else {
      assert.equal(states.at(-1), 'speaking');
      assert.match(saved.media.src, /\/m2-/);
      saved.media.end();
      assert.equal(states.at(-1), 'done');
    }
  }
  assert.deepEqual(states, ['waiting', 'speaking', 'done', 'waiting', 'caption', 'waiting', 'speaking', 'done']);
  assert.equal(utterances.length, spoken);
  session.end(); saved.talk.dispose();

  // Exercise the Talk panel with the actual 1904 question and follow-up.
  // Only the hosted audio files and their index are fixtures.
  {
    const personId = 'pa1904_young_lawrence_a_c1900_katie_lyden';
    const lib = read(new URL('data/tales/1904.json', root));
    const street = read(new URL('data/narration/street/1904.json', root));
    const who = speakerContext({ scene: '1904', thing: { personId }, lib, date: '1904-07-01' });
    const ask = dialogueTurn(who, null, 'ask:a04-md-bells');
    const follow = dialogueTurn({ ...who, previous: ask }, ask.state, 'follow:a04-md-bells:0');
    assert.equal(ask.intent, 'ask:a04-md-bells');
    assert.equal(follow.intent, 'follow:a04-md-bells:0');
    const [speaker, baseSpeaker] = speakersOf(street, personId);
    assert.equal(speaker, 'street:maid@irish');
    const takes = {};
    async function add(text, part, partId, cast = speaker, overrides = {}) {
      const hash = await textKey(text);
      takes[sayKey(hash, cast)] = { file: 'narration/' + hash + '.mp3', scene: '1904',
        text_sha256: hash, speaker: cast, voice_id: 'katie-original', part, part_id: partId, ...overrides };
      return 'https://test.local/narration/' + hash + '.mp3';
    }
    const answer = await add(ask.text, 'tale', 'a04-md-bells:0@' + speaker);
    const more = await add(follow.text, 'tale', 'a04-md-bells.more0:0@' + speaker);
    const morning = street.lines.find(l => l.voice === 'maid' && l.kind === 'greet' && l.text === 'Good morning.');
    const hello = await add(morning.text, 'street', morning.id);
    const afternoon = await add('Good afternoon.', 'tale', 'salutation');
    const evening = await add('Good evening!', 'street', 'salutation-evening');
    let hour = 10;
    const untrusted = [
      ['Another performer.', speaker, { voice_id: 'other' }],
      ['Another accent.', baseSpeaker],
      ['Wrong person.', speaker, { speaker: id }],
      ['Different words.', speaker, { text_sha256: await textKey(ask.text) }],
      ['Anonymous.', speaker, { voice_id: '' }],
      ['Narrator.', speaker, { part: 'bio' }],
    ];
    for (const [text, cast, overrides] of untrusted) await add(text, 'tale', 'obsolete', cast, overrides);
    const { talk, actor, media } = player({ scene: '1904', hour: () => hour, library: true, fetcher: async url => Response.json(
      String(url) === location.href ? { clips: takes } : String(url) === voicePack.href ? pack
        : { people: street.people, lines: [morning] }) });
    const changes = [], captions = [], states = [];
    const open = recording => turnPlayer(actor, talk, who, false, undefined, undefined, {
      recording,
      alternative(value) { changes.push(value); }, greeting(text) { captions.push(text); },
    });
    const castChoice = {};
    let panel = open(castChoice);
    const reply = (...lines) => ({ text: lines.join(' '), lines, delivery: 'talk', emotion: 'smile' });
    async function play(turn, change) {
      states.length = 0;
      await panel.play(turn, state => states.push(state), change);
      talk.update(0); await tick();
    }
    const opening = { ...reply(greeting), intent: 'greet', state: { visits: 1 } };
    await play(opening);
    assert.deepEqual(captions, [morning.text]);
    assert.deepEqual(opening.lines, [morning.text]);
    assert.equal(media.src, hello);
    media.end();
    panel.end();
    panel = open(castChoice);
    hour = 14;
    await play({ ...reply('There you are again!'), intent: 'greet', state: { visits: 2 } });
    assert.equal(media.src, afternoon);
    assert.equal(captions.at(-1), 'Good afternoon.');
    media.end();
    hour = 20;
    await play({ ...reply('Good evening. I’m ' + who.name + '.'), intent: 'greet', state: { visits: 1 } });
    assert.equal(media.src, evening);
    assert.equal(captions.at(-1), 'Good evening!');
    media.end();
    hour = 10;
    await play(reply('No such recording.'), 'pack');
    assert.equal(castChoice.source, 'original', 'failed switch does not change the remembered performer');
    for (const [turn, url] of [[ask, answer], [follow, more], [ask, answer]]) {
      await play(turn);
      assert.equal(media.src, url);
      assert.equal(media.playbackRate, 1);
      assert.equal(media.preservesPitch, true);
      media.end();
      assert.deepEqual(states, ['waiting', 'speaking', 'done']);
    }
    for (const [text] of untrusted) {
      await play(reply(text));
      assert.deepEqual(states, ['waiting', 'caption'], text);
      assert.equal(changes.at(-1), null);
    }
    await play(reply(ask.text, greeting));
    assert.deepEqual(states, ['waiting', 'caption'], 'never splice a pack line into an original answer');
    assert.equal(changes.at(-1), null);
    await play(reply(greeting));
    assert.deepEqual(states, ['waiting', 'caption']);
    assert.equal(changes.at(-1), 'pack');
    await play(reply(greeting), 'pack');
    assert.match(media.src, /\/f1-/);
    media.end();
    await play(follow);
    assert.deepEqual(states, ['waiting', 'caption']);
    assert.equal(changes.at(-1), 'original');
    await play(follow, 'original');
    assert.equal(media.src, more);
    media.end();
    panel.end();

    // Both sources have this line. A failed start may select the complete
    // pack take. A failure after the first word must not restart the answer.
    panel = open();
    await play(reply(morning.text));
    assert.equal(media.src, hello);
    media.dispatchEvent(new Event('error'));
    talk.update(1); await tick();
    assert.deepEqual(states, ['waiting', 'speaking', 'caption']);
    assert.equal(talk.state.telling, null);
    panel.end();
    panel = open();
    media.play = () => media.src === hello ? Promise.reject(Error('offline')) : Promise.resolve();
    panel.end();
    panel = open(castChoice);
    await play(reply(morning.text));
    talk.update(1); await tick();
    assert.equal(changes.at(-1), 'pack', 'a pinned original that fails can be switched explicitly');
    assert.equal(castChoice.source, 'original');
    assert.deepEqual(states, ['waiting', 'caption']);
    panel.end();
    panel = open();
    await play(reply(morning.text));
    talk.update(1); await tick();
    assert.match(media.src, /\/f1-/);
    media.end();
    assert.deepEqual(states, ['waiting', 'speaking', 'done']);
    assert.equal(utterances.length, spoken);
    panel.end(); talk.dispose();
  }

  // An interrupted shout cannot leak its gain into a whisper.
  const visit = player({ walls: { heard: () => ({ gain: .5, hz: 2100 }) } });
  const man = { ...visit.events, sex: 'm', age: 31 };
  const gain = { setValueAtTime(v) { this.onset = v; }, setTargetAtTime(v) { this.moving = v; } };
  visit.mix.ctx.createGain = () => ({ gain, connect() {}, disconnect() {} });
  visit.mix.ctx.createBiquadFilter = () => ({ Q: {}, frequency: { setTargetAtTime() {} }, connect() {}, disconnect() {} });
  assert.ok(await visit.talk.speak('same', ['Look out!'], { ...man, delivery: 'yell' }));
  visit.talk.update(0); await tick();
  const yell = gain.onset;
  visit.actor.e = 8;
  const whisper = { ...man, delivery: 'whisper' };
  assert.ok(await visit.talk.speak('same', ['A little closer, if you please.'], whisper));
  visit.talk.update(0); await tick();
  const distant = gain.onset;
  assert.ok(yell > distant && Math.abs(distant - STREET.greet_level * .42 * .5) < 1e-6);
  visit.talk.update(.1);
  assert.equal(gain.moving, distant);
  visit.media.end();
  assert.equal(utterances.length, spoken);
  visit.talk.dispose();

  // Exercise the real opt-in switch and blob lifetime without a model or
  // network. Even an exact packed match uses the selected browser cast.
  const hooks = registerHooks({ resolve(spec, parent, next) {
    if (spec === './encounter-neural.js') return { shortCircuit: true,
      url: 'data:text/javascript,export const renderNeural = x => globalThis.testRender(x)' };
    return next(spec, parent);
  } });
  const rendered = [], urls = [];
  globalThis.testRender = request => {
    rendered.push(request);
    const url = URL.createObjectURL(new Blob(['voice']));
    urls.push(url);
    return { url, seconds: 2 };
  };
  useNaturalVoice(true);
  try {
    const first = 'Good day to you.', second = 'Another story.';
    const voice = player({ library: true, scene: '1904' });
    const id = 'pa1904_young_lawrence_a_c1900_katie_lyden';
    const person = { ...voice.events, sex: 'f', age: 30, conversation: true };
    for (const [text, delivery] of [[first, 'talk'], [second, 'whisper'], [first, 'shout'], [second, 'yell']]) {
      assert.ok(await voice.talk.speak(id, [text], { ...person, delivery }));
      voice.talk.update(0); await tick();
      assert.equal(voice.media.src, urls.at(-1));
      assert.equal(voice.starts.at(-1).source, 'synthesis');
      assert.equal(rendered.at(-1).text, text);
      assert.equal(rendered.at(-1).delivery, delivery);
      assert.equal(rendered.at(-1).profile, 'f1');
      voice.media.end();
      assert.equal(voice.ends.at(-1), 'ended');
      await assert.rejects(fetch(urls.at(-1)));
    }
    // The next paragraph can render while this one plays. Closing the card
    // releases both and the stale end callback cannot resume a microphone.
    assert.ok(await voice.talk.speak(id, [first, second], person));
    voice.talk.update(0); await tick();
    assert.equal(rendered.length, 6);
    voice.talk.stop(); voice.media.end();
    assert.equal(voice.ends.at(-1), 'stopped');
    for (const url of urls.slice(-2)) await assert.rejects(fetch(url));
    voice.talk.greet(id, voice.actor, async () => ({ sex: 'f', age: 30 }));
    for (let i = 0; i < 10 && !voice.talk.state.telling; i++) await tick();
    voice.talk.update(0); await tick();
    assert.equal(rendered.at(-1).profile, 'f1');
    assert.equal(rendered.at(-1).text, 'Good day to you.');
    assert.equal(voice.media.src, urls.at(-1));
    voice.media.end();
    assert.ok(await voice.talk.speak(id, [second], { ...person, conversation: false, questionCard: true }));
    voice.talk.update(0); await tick();
    assert.equal(voice.starts.at(-1).source, 'synthesis');
    assert.equal(rendered.at(-1).profile, 'f1');
    voice.media.end();
    // A long biography uses Katie's Talk and Free chat cast for every
    // sentence. Card progress still counts paragraphs, including the last.
    const biography = { ...person, conversation: false, biography: true, readFull: true };
    const offset = rendered.length;
    const paragraphs = ['', ''];
    assert.ok(await voice.talk.speak(id, [line, second], biography));
    for (let i = 0; voice.talk.state.telling; i++) {
      assert.ok(i < 32, 'biography must finish');
      voice.talk.update(1); await tick();
      assert.equal(voice.media.src, urls[offset + i]);
      const { paragraph } = voice.starts.at(-1);
      assert.equal(voice.talk.state.telling.of, 2);
      assert.equal(voice.starts.at(-1).source, 'synthesis');
      paragraphs[paragraph] += rendered[offset + i].text;
      assert.equal(rendered[offset + i].profile, 'f1');
      assert.equal(voice.media.playbackRate, encounterVoice(id, person).timbre);
      voice.media.end();
    }
    assert.ok(rendered.length - offset > 2);
    assert.deepEqual(paragraphs, [line, second]);
    assert.equal(voice.ends.at(-1), 'ended');
    for (const url of urls.slice(offset)) await assert.rejects(fetch(url));
    const rate = voice.media.playbackRate, chatStates = [];
    voice.media.removeAttribute = name => { delete voice.media[name]; };
    const chat = createReplyVoice({ who: { ...person, personId: id }, actor: voice.actor,
      speech: voice.talk, onState: state => chatStates.push(state) });
    chat.push('Yes, that was the library bell.'); chat.finish(); await tick();
    assert.equal(voice.media.src, urls.at(-1));
    assert.equal(voice.media.playbackRate, rate);
    assert.equal(rendered.at(-1).profile, 'f1');
    voice.media.onplaying(); voice.media.onended();
    assert.deepEqual(chatStates, ['speaking', 'done']);
    await assert.rejects(fetch(urls.at(-1)));
    assert.ok(await voice.talk.speak(id, [first], person));
    useNaturalVoice(false);
    voice.talk.update(0);
    assert.equal(voice.ends.at(-1), 'stopped', 'disabling voices discards pending audio');
    await assert.rejects(fetch(urls.at(-1)));
    useNaturalVoice(true);
    voice.media.play = () => Promise.reject(new Error('playback refused'));
    assert.ok(await voice.talk.speak(id, [first], person));
    voice.talk.update(0); await tick();
    assert.equal(voice.ends.at(-1), 'error');
    await assert.rejects(fetch(urls.at(-1)));
    globalThis.testRender = () => null;
    assert.equal(await voice.talk.speak(id, [first], person), false);
    assert.deepEqual(voice.requests, [], 'no pack, ambient roster or hosted lookup');
    assert.equal(utterances.length, spoken, 'no system fallback');
    voice.talk.dispose();
  } finally {
    useNaturalVoice(false);
    hooks.deregister();
    delete globalThis.testRender;
  }
} finally {
  delete globalThis.speechSynthesis; delete globalThis.SpeechSynthesisUtterance; delete globalThis.document;
}
console.log('PASS encounter voices, stable cast, interactive captions, recordings, mute and cancellation');
