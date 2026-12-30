#!/usr/bin/env node
// T-3578: jaunt narration. The words the app shows are the words voiced (one shared script
// function, keyed by SHA-256); only changed words or voices are sent to ElevenLabs; the index
// only gains clips; and the player follows the outing, queues behind a voice still speaking,
// ducks the other buses, and stops when narration is muted.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { narrationScripts, openingScript, textKey, clipFor, clipKey, silentWav, createNarration, NARRATOR, NARRATORS, DEFAULT_NARRATOR, normalNarrator, VOICE, voiceLevel } from '../renderers/web/js/narration.js';
import { echoOf } from '../renderers/web/js/asks.js';
import { loadConfig, scriptsFor, voiceFor, plan, voice, synthesize, verify, ROOT, spokenWords, sameWords, loadDirection, directionProblems, styleProblems, loadDirectionFile, quota, quotaLine, jauntEntries, jauntIds, takeWithin, cutMp3, trimClips, loadTrims, streetTag, streetVariants, talesToVoice, said, respeaks, pronounce, SAY } from './narrate_jaunts.mjs';
import { speakNumbers, misreadNumbers, paired, ordinal } from './speak_numbers.mjs';

const sha = s => createHash('sha256').update(s).digest('hex');
const jaunt = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sidecars/1904/jaunts/glessner-household-tour.json'), 'utf8'));

// ---- the scripts -----------------------------------------------------------------------
{
  const scripts = narrationScripts(jaunt);
  assert.deepEqual(scripts.map(s => `${s.part}:${s.id}`),
    ['opening:opening', ...jaunt.stops.map(s => `stop:${s.id}`), ...jaunt.endings.map(e => `ending:${e.id}`), ...jaunt.stops.map(s => `onward:${s.id}`), 'invite:opening']);
  assert.equal(scripts[1].speaker, 'glessner_john_j', 'a stop is read by its first host');
  assert.equal(scripts[0].speaker, NARRATOR); assert.equal(scripts.at(-1).speaker, NARRATOR);
  assert.equal(scripts[1].text, jaunt.stops[0].text, 'a stop is read as the panel shows it');
  assert.ok(openingScript(jaunt).startsWith('The Glessner Household.\n\nA spring morning'), 'the opening reads its title, not "JAUNT: …"');
  assert.ok(!openingScript(jaunt).includes('JAUNT:'));
  const timed = narrationScripts({ stops: [{ id: 'a', since: 'Four hours later', text: 'Noon.' }, { id: 'b', text: '  ' }] });
  assert.deepEqual(timed.filter(s => s.part !== 'onward'), [{ part: 'stop', id: 'a', speaker: NARRATOR, text: 'Four hours later. Noon.' }], 'a since is read with its stop; an empty script is none');
  assert.deepEqual(timed.filter(s => s.part === 'onward').map(s => s.id), ['a'], 'T-3755: a stop with words closes with a line; an empty one has none');
  assert.equal(await textKey('abc'), sha('abc'), 'the app\'s key is SHA-256 of the words');
  assert.equal(await textKey('x', null), null, 'no Web Crypto: no key, no narration');
}

// A local voice may read the five single-edition fair walks when they
// don't have a clip. Nothing is sent to a voice provider or the clip host.
{
  const fair = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sidecars/1933/jaunts/century-of-progress-fairgrounds.json')));
  const spoken = [], ducks = [], local = { lang: 'en-US', localService: true };
  const doc = new EventTarget(); doc.hidden = false;
  let audible = true, requests = 0;
  const player = createNarration({ doc, voiced: () => false, fetcher: () => { requests++; },
    speech: () => ({ audible, volume: .4 }), duck: value => ducks.push(value) });
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.speechSynthesis = { speak: u => spoken.push(u), cancel() {},
    getVoices: () => [{ lang: 'es-MX', localService: false }, local] };
  try {
    for (const [id, scene] of [['columbian-exposition-fairgrounds', '1893'], ['midway-meeting', '1893'],
      ['congress-to-state', '1893_downtown'], ['flags-to-the-lagoon', '1933'], [fair.id, '1933']]) {
      const j = { ...fair, id, scene };
      await player.prepare(j);
      for (const s of narrationScripts(j)) assert.equal(player.clip(j, s.part, s.id).text, s.text);
    }
    await player.prepare(jaunt);
    assert.equal(player.clip(jaunt, 'opening', 'opening'), null, 'no new voices for other walks');
    const stop = fair.stops[0].id;
    player.at(fair, 'stop', stop);
    assert.equal(spoken[0].voice, local); assert.equal(spoken[0].volume, .4);
    assert.equal(ducks.at(-1), true); assert.equal(player.buffering, false);
    player.pause(); assert.equal(ducks.at(-1), false);
    player.setRate(1.25); player.resume();
    assert.equal(spoken[1].rate, 1.25); assert.equal(spoken[1].text, spoken[0].text);
    spoken[0].onend(); assert.equal(spoken.length, 2, 'canceled speech cannot start another sentence');
    doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
    assert(player.paused); assert.equal(ducks.at(-1), false);
    doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange'));
    assert.equal(spoken.length, 3); assert(!player.paused);
    audible = false;
    await new Promise(resolve => setTimeout(resolve, 180));
    assert.equal(player.state.playing, null); assert.equal(ducks.at(-1), false);
    audible = true;
    const ending = fair.endings[0].id;
    player.at(fair, 'ending', ending);
    let words = '';
    while (player.state.playing && spoken.length < 100) {
      const u = spoken.at(-1); words += u.text; u.onend();
    }
    assert.equal(words, player.clip(fair, 'ending', ending).text);
    assert(player.ended(fair, 'ending', ending)); assert.equal(ducks.at(-1), false);
    await player.prepare({ ...fair, lang: 'es' });
    assert.equal(player.clip(fair, 'stop', stop), null, 'a remote or wrong-language voice is never used');
    assert.equal(requests, 0);
  } finally {
    player.end();
    delete globalThis.speechSynthesis; delete globalThis.SpeechSynthesisUtterance;
  }
}

// ---- T-3755: every stop closes with a varied line sending you on -------------------------
{
  const { onwardLines, sendsOn, ONWARD_LINES, DIRECT_LINES, INVITE_LINES, EXPLORE_SPOTS, INVITING_STOPS, inviteLine } = await import('../renderers/web/js/narration.js');
  const all = [ONWARD_LINES, DIRECT_LINES, INVITE_LINES].flatMap(set => Object.values(set).flatMap(r => (Array.isArray(r) ? r : Object.values(r).flat())))
    .concat(EXPLORE_SPOTS.flatMap(s => [s.general, s.young]));
  const byWords = new Map(all.map(l => [l[0], l])); const unique = [...byWords.values()];
  assert.ok(unique.every(l => all.filter(m => m[0] === l[0]).every(m => m[1] === l[1])), 'a line said in two sets is the same line in Spanish too (one recording)');
  assert.ok(all.every(l => l.length === 2 && l.every(t => typeof t === 'string' && t.trim() === t && /[.!?]$/.test(t))), 'every line has its English and its Spanish');
  assert.ok(all.every(([en]) => !/\b(?:tap|click|button|menu|screen)\b|\bpress\b(?! on)/i.test(en)), 'the words stay in the walk: no keys or buttons');
  const lines = onwardLines(jaunt), scripts = narrationScripts(jaunt);
  assert.equal(lines.size, jaunt.stops.length, 'every stop of the household tour closes with a line');
  for (const stop of jaunt.stops) {
    const s = scripts.find(x => x.part === 'onward' && x.id === stop.id);
    assert.equal(s.speaker, NARRATOR, 'the narrator reads a closing line, after any host');
    assert.equal(s.text, lines.get(stop.id));
  }
  assert.ok(ONWARD_LINES.general.final.some(l => l[0] === lines.get(jaunt.stops.at(-1).id)), 'the last stop takes a last-stop line');
  // A long jaunt: no line twice until its kind's list has run out, and none twice running.
  const stops = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, text: 'A plain stop of facts.', next: i < 11 ? `s${i + 1}` : '$end' }));
  const long = { id: 'long-walk', grade_band: '6-8', stops };
  const got = [...onwardLines(long).values()];
  assert.equal(INVITING_STOPS, 2);
  assert.ok(got.slice(0, 2).every(t => ONWARD_LINES.general.onward.some(l => l[0] === t)), 'round 2: the first two stops keep their invitations to look around');
  assert.ok(got.slice(2, 11).every(t => DIRECT_LINES.general.onward.some(l => l[0] === t)), 'round 2: after them, a direct line');
  assert.equal(new Set(got.slice(2, 10)).size, 8, 'no direct line twice until the list has run out');
  assert.ok(got.every((t, i) => !i || t !== got[i - 1]), 'none twice running');
  assert.ok(ONWARD_LINES.general.final.some(l => l[0] === got[11]));
  assert.deepEqual([...onwardLines(long).values()], got, 'the same jaunt always picks the same lines (the voicer and the app agree)');
  const young = [...onwardLines({ ...long, grade_band: '3-5' }).values()];
  assert.ok(young.every(t => [...Object.values(ONWARD_LINES.young).flat(), ...Object.values(DIRECT_LINES.young).flat()].some(l => l[0] === t)), 'ages 8-10 take the simpler lines');
  const es = [...onwardLines({ ...long, lang: 'es' }).values()];
  assert.ok(es.every((t, i) => byWords.get(got[i])?.[1] === t), 'a jaunt read in Spanish takes the same lines in Spanish');
  assert.ok(sendsOn('The lake is grey. Walk north to the brother\'s house next door.'));
  assert.ok(sendsOn('Mrs. Glessner is in the yard. To find her, walk through the tunnel under the house.'));
  assert.ok(!sendsOn('Quaife doubts the romance, not the rescue.'));
  const sent = onwardLines({ id: 'x', grade_band: '6-8', stops: [{ id: 'a', text: 'Facts. Walk north to the gate.', next: 'b' }, { id: 'b', text: 'More facts.', choices: [{ id: 'c', next: 'd' }], next: 'd' }, { id: 'd', text: 'End.', next: '$end' }] });
  assert.ok(ONWARD_LINES.general.linger.some(l => l[0] === sent.get('a')), 'a stop that already sends you on is told to look round first');
  assert.ok(ONWARD_LINES.general.choice.some(l => l[0] === sent.get('b')), 'a stop asking a choice is told to choose');

  // Round 2 (the owner, 2026-12-03): later stops are direct; a stop that sends you on says nothing more.
  const plain = (id, text = 'Facts.') => ({ id, text });
  const later = onwardLines({ id: 'y', grade_band: '6-8', stops: [plain('a'), plain('b'), { ...plain('c', 'Facts. Walk north to the gate.') }, { ...plain('d'), choices: [{ id: 'x', next: 'e' }] }, plain('e')].map((s, i, a) => ({ ...s, next: s.next ?? a[i + 1]?.id ?? '$end' })) });
  assert.equal(later.has('c'), false, 'a later stop that already sends you on closes with nothing more');
  assert.ok(DIRECT_LINES.general.choice.some(l => l[0] === later.get('d')), 'a later choice is asked directly');
  // A place with more to do names it, the first time a jaunt stops there, early or late.
  const fort = EXPLORE_SPOTS.find(s => s.id === 'fort-1812');
  const at = (id, dest, text = 'Facts.') => ({ id, text, destination: { kind: 'anchor', id: dest } });
  const walk = onwardLines({ id: 'z', scene: '1812', grade_band: '6-8', stops: [at('a', 'kinzie_yard'), at('b', 'first_fort_gate'), at('c', 'first_fort_parade'), at('d', 'nowhere')].map((s, i, a) => ({ ...s, next: a[i + 1]?.id ?? '$end' })) });
  assert.equal(walk.get('b'), fort.general[0], 'the fort is named at its first stop');
  assert.ok(DIRECT_LINES.general.onward.some(l => l[0] === walk.get('c')), 'and not again at the next stop in it');
  assert.equal(onwardLines({ id: 'z', scene: '1835', stops: [at('b', 'first_fort_gate')] }).get('b') === fort.general[0], false, 'a spot is of its own scene only');
  for (const s of EXPLORE_SPOTS) assert.ok(s.at.length && /^\d{4}$/.test(s.scene), `${s.id}: a scene and its places`);
  // Every destination a spot names is a stop's somewhere, so no spot is dead.
  const dests = new Set(fs.readdirSync(path.join(ROOT, 'data/jaunts')).filter(f => f.endsWith('.json')).flatMap(f => (JSON.parse(fs.readFileSync(path.join(ROOT, 'data/jaunts', f), 'utf8')).stops ?? []).map(s => s.destination?.id)));
  for (const s of EXPLORE_SPOTS) assert.ok(s.at.some(d => dests.has(d)), `${s.id}: some jaunt stops at it`);
  // The opening is followed by the invitation, in the jaunt's register and language.
  assert.ok(INVITE_LINES.general.some(l => l[0] === inviteLine(jaunt)));
  assert.ok(INVITE_LINES.young.some(l => l[1] === inviteLine({ ...jaunt, grade_band: '3-5' }, 'es')));
  assert.equal(narrationScripts(jaunt).find(s => s.part === 'invite').text, inviteLine(jaunt));
}

// ---- the index -------------------------------------------------------------------------
{
  const k = sha('words');
  const index = { version: 1, clips: { [k]: { text_sha256: k, file: 'narration/f.mp3' }, bad: { text_sha256: 'other', file: 'x.mp3' } } };
  assert.equal(clipFor(index, k).file, 'narration/f.mp3');
  assert.equal(clipFor(index, 'bad'), null, 'an entry must name the words it was made for');
  assert.equal(clipFor(index, sha('changed words')), null, 'changed words have no clip');
  // T-3578: two narrators; the visitor's choice, else the default (the essayist).
  const w = sha('narrated');
  const two = { version: 1, clips: { [`${w}~essayist`]: { text_sha256: w, file: 'narration/e.mp3' }, [`${w}~storyteller`]: { text_sha256: w, file: 'narration/s.mp3' } } };
  assert.equal(DEFAULT_NARRATOR, 'essayist');
  assert.equal(clipFor(two, w, NARRATOR, 'storyteller').file, 'narration/s.mp3', 'the chosen narrator reads');
  assert.equal(clipFor(two, w, NARRATOR).file, 'narration/e.mp3', 'the essayist is the default');
  assert.equal(clipFor({ clips: { [`${w}~essayist`]: two.clips[`${w}~essayist`] } }, w, NARRATOR, 'storyteller').file, 'narration/e.mp3', 'a narrator not yet voiced falls back to the default');
  assert.equal(clipFor(two, w, 'glessner_john_j'), null, 'a person never reads with a narrator\'s clip');
  assert.equal(clipKey(w, NARRATOR, 'nobody'), `${w}~essayist`);
  const real = loadConfig();
  assert.deepEqual(Object.keys(real.narrators), NARRATORS.map(n => n.id), 'voices.json voices every narrator the Settings choice offers');
  assert.deepEqual(Object.values(real.narrators).map(n => n.label), NARRATORS.map(n => n.label));
  // T-3627: Settings offers the narrators from narrators.js, so the boot never loads this player.
  const settingsCopy = await import('../renderers/web/js/narrators.js');
  assert.deepEqual(settingsCopy.NARRATORS, NARRATORS, 'narrators.js offers the narrators narration.js voices');
  assert.equal(settingsCopy.DEFAULT_NARRATOR, DEFAULT_NARRATOR, 'narrators.js defaults to the same narrator');
  for (const v of ['essayist', 'storyteller', 'nobody', undefined]) assert.equal(settingsCopy.normalNarrator(v), normalNarrator(v));
  const html = fs.readFileSync(path.join(ROOT, 'renderers/web/index.html'), 'utf8');
  for (const n of NARRATORS) assert.ok(html.includes(`<option value="${n.id}">${n.label}</option>`), `Settings › Sound offers ${n.label}`);
  // 2026-12-03: the children's street voices wait for the owner's choice; every other voice is chosen.
  for (const [k, v] of Object.entries(real.voices)) assert.ok(v || /^street:(?:boy|girl)2?$/.test(k), `${k}: chosen (owner, 2026-11-13)`);
  const wav = silentWav();
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF'); assert.equal(wav.length, 844);
}

// ---- the plan: only what changed ---------------------------------------------------------
{
  const config = { ...loadConfig(), narrators: { essayist: { voice: 'AAAAAAAAAAAAAAAAAAAA', label: 'Cultivated Essayist' }, storyteller: { voice: null, label: 'Midwestern Storyteller' } },
    voices: { glessner_john_j: { voice: 'BBBBBBBBBBBBBBBBBBBB', voice_settings: { style: 0.3 } }, glessner_frances_m: 'Frances Voice' } };
  const every = await scriptsFor(config, { only: 'glessner-household-tour' });
  // T-3755: and each stop's closing line, the narrator's, once for each narrator.
  assert.equal(every.filter(s => s.part === 'onward').length, 14, 'seven closing lines, once for each narrator');
  {
    const twice = [...every, ...every.filter(s => s.part === 'onward').map(s => ({ ...s, jaunt: 'another-jaunt' }))];
    const once = plan(twice, config, { version: 1, clips: {} });
    assert.equal(once.todo.filter(s => s.part === 'onward').length, 7, 'T-3755: a line two jaunts share is voiced once in a run');
    assert.equal(new Set(once.todo.map(s => s.key)).size, once.todo.length, 'no clip is planned twice');
  }
  assert.equal(every.filter(s => s.part === 'invite').length, 2, 'round 2: the invitation after the opening, once for each narrator');
  const scripts = every.filter(s => s.part !== 'onward' && s.part !== 'invite');
  assert.equal(scripts.length, 11, 'the opening and the ending once for each narrator, each stop once (seven stops since T-3590)');
  const first = plan(scripts, config, { version: 1, clips: {} });
  assert.deepEqual(first.todo.map(s => s.id), ['opening', 'john', 'finish'], 'every chosen voice with no clip is voiced');
  assert.deepEqual(first.todo.map(s => s.key.slice(64)), ['~essayist', '', '~essayist']);
  assert.equal(first.skipped.length, 8);
  assert.match(first.skipped.find(s => s.id === 'frances').reason, /needs ELEVENLABS_API_KEY/, 'a voice name needs the key to resolve');
  assert.equal(first.chars, first.todo.reduce((n, s) => n + s.spoken.length, 0), 'what is sent (the performed words) is what is counted');
  const named = plan(scripts, config, { version: 1, clips: {} }, new Map([['frances voice', 'CCCCCCCCCCCCCCCCCCCC']]));
  assert.equal(named.todo.find(s => s.id === 'frances').voice.params.voice_id, 'CCCCCCCCCCCCCCCCCCCC', 'a name resolves to its id');
  assert.equal(voiceFor(config, 'glessner_john_j').params.voice_settings.style, 0.3, 'a speaker may override the settings');
  // Voice it (with a stand-in ElevenLabs), then plan again: nothing to do.
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'narration-'));
  const calls = [];
  const fake = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), key: init.headers['xi-api-key'] });
    return new Response(Buffer.alloc(4000, calls.length), { status: 200 });
  };
  const old = { version: 1, clips: { keep: { text_sha256: 'keep', file: 'narration/old.mp3' } } };
  const { index, made } = await voice(first.todo, old, out, 'test-key', { fetcher: fake, now: () => '2026-11-13T00:00:00Z' });
  assert.equal(calls.length, 3);
  assert.match(calls[0].url, /\/v1\/text-to-speech\/AAAAAAAAAAAAAAAAAAAA\?output_format=mp3_44100_64$/);
  assert.equal(calls[0].body.text, scripts[0].spoken, 'the performance is sent'); assert.equal(calls[0].body.model_id, config.model_id);
  assert.ok(scripts[0].directed && scripts[0].spoken !== scripts[0].text && sameWords(scripts[0].spoken, speakNumbers(scripts[0].text)), 'performed from its direction, with the same words (its figures written as said)');
  assert.equal(calls[0].key, 'test-key');
  assert.ok(index.clips.keep, 'the index only gains clips: an older build still finds its own');
  for (const file of made) assert.ok(fs.existsSync(path.join(out, file)));
  const john = index.clips[scripts.find(s => s.id === 'john').text_sha256];
  assert.equal(john.file, `narration/${john.sha256}.mp3`, 'a clip is named by its bytes');
  assert.equal(clipFor(index, await textKey(narrationScripts(jaunt)[1].text), 'glessner_john_j'), john, 'the app finds the clip the tool made');
  assert.equal(clipFor(index, await textKey(narrationScripts(jaunt)[0].text), NARRATOR, 'storyteller').narrator, 'essayist', 'and the essayist\'s opening for a storyteller listener until the storyteller is voiced');
  assert.deepEqual(plan(scripts, config, index).todo, [], 'unchanged words and voices cost nothing');
  const revoiced = plan(scripts, { ...config, narrators: { ...config.narrators, storyteller: { voice: 'DDDDDDDDDDDDDDDDDDDD' } } }, index);
  assert.deepEqual(revoiced.todo.map(s => `${s.id}~${s.narrator}`), ['opening~storyteller', 'finish~storyteller'], 'a newly chosen narrator voices only its own scripts');
  const edited = scripts.map(s => s.id === 'john' ? { ...s, text: s.text + ' Good day.', text_sha256: sha(s.text + ' Good day.'), key: sha(s.text + ' Good day.') } : s);
  assert.deepEqual(plan(edited, config, index).todo.map(s => s.id), ['john'], 'changed words re-voice only that stop');
  const redirected = scripts.map(s => s.id === 'john' ? { ...s, spoken: s.spoken.replace('[chuckles]', '[laughs]'), spoken_sha256: sha(s.spoken.replace('[chuckles]', '[laughs]')) } : s);
  assert.deepEqual(plan(redirected, config, index).todo.map(s => s.id), ['john'], 'a changed direction re-voices only that stop');
  const plainIndex = { ...index, clips: Object.fromEntries(Object.entries(index.clips).map(([k, c]) => [k, { ...c, spoken_sha256: undefined }])) };
  assert.ok(plan(scripts, config, plainIndex).todo.length > 0, 'a clip read from the plain words is re-voiced once its script is directed');
  // Verify reads the public host: the bytes and the index must both be served.
  const served = new Map([...made.map(f => [f, fs.readFileSync(path.join(out, f))]), ['narration/index.json', fs.readFileSync(path.join(out, 'narration/index.json'))]]);
  const host = async url => { const key = new URL(url).pathname.slice(1); return served.has(key) ? new Response(served.get(key)) : new Response('', { status: 404 }); };
  assert.deepEqual(await verify(out, 'https://media.test/', host), []);
  served.delete(made[0]);
  assert.match((await verify(out, 'https://media.test/', host))[0], /HTTP 404/);
  // A busy ElevenLabs is retried; a refusal is reported with its status.
  let n = 0;
  const busy = async () => (++n < 3 ? new Response('busy', { status: 429 }) : new Response(Buffer.alloc(2000), { status: 200 }));
  assert.equal((await synthesize('k', first.todo[0], busy, { wait: async () => {} })).length, 2000);
  await assert.rejects(synthesize('k', first.todo[0], async () => new Response('no', { status: 401 }), { wait: async () => {} }), /HTTP 401/);
}

// ---- direction: the same words, performed ----------------------------------------------
{
  assert.deepEqual(spokenWords("[warmly] Good morning... I'm John — 1887!"), ['good', 'morning', 'i', 'm', 'john', '1887']);
  assert.ok(sameWords("Hello! I'm here.", "[cheerfully] Hello... [laughs] I'm — here!"), 'tags, pauses and punctuation are the performance');
  assert.ok(!sameWords('Hello there.', '[cheerfully] Hello over there.'), 'a word added is refused');
  const scripts = [{ jaunt: 'j', part: 'stop', id: 'a', text: 'One two.' }, { jaunt: 'j', part: 'stop', id: 'b', text: 'Three.' }];
  assert.deepEqual(directionProblems(scripts, { j: { 'stop:a': '[sighs] One... two.' } }), []);
  assert.match(directionProblems(scripts, { j: { 'stop:a': 'One two three.' } })[0], /words differ/);
  assert.match(directionProblems(scripts, { j: { 'stop:z': 'Four.' } })[0], /does not have/);
  assert.match(directionProblems([{ jaunt: 'j', part: 'onward', id: 'a', text: 'Go on.' }], { j: { 'onward:a': '[warmly] Go on.' } })[0], /no direction of its own/, 'T-3755: a shared closing line is never directed per jaunt');
  // Every voiced jaunt's direction still matches the words its panel shows. A script edited
  // without its direction fails here: bring the direction along (same words, tags kept).
  const config = loadConfig(), all = await scriptsFor(config);
  const production = productionScripts(all, config);
  const made = new Set(production.map(s => s.jaunt));
  const scheduled = new Set(jauntIds(config));
  for (const id of scheduled) {
    const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/jaunts', id + '.json'), 'utf8'));
    const adult = doc.audience === 'adults';
    const single = !doc.version_of && !scheduled.has(id + '-adults') && doc.grade_band === '6-8';
    assert.equal(made.has(id), adult || single, 'only the standard edition is eligible to record: ' + id);
  }
  assert.deepEqual(production.filter(s => !scheduled.has(s.jaunt)), all.filter(s => !scheduled.has(s.jaunt)));
  for (const id of ['glessner-household-tour', 'glessner-household-tour-grades-3-5']) {
    const one = all.filter(s => s.jaunt === id);
    assert.ok(one.length);
    assert.deepEqual(productionScripts(one, config), [], 'manual selection cannot queue an alternate edition');
  }
  const problems = directionProblems(all, Object.fromEntries(jauntIds(config).map(id => [id, loadDirection(id)])));
  assert.deepEqual(problems, [], `data/narration/direction/ is out of step with the jaunts:\n${problems.join('\n')}`);
  assert.equal(config.model_id, 'eleven_v3', 'directions carry v3 audio tags, which only eleven_v3 performs');
  // T-3696: the smooth style. A file marked "style": "smooth" breathes between subjects and keeps
  // laughter and whispering down; every direction written from now on is marked so.
  const twenty = 'one two three four five six seven eight nine ten '.repeat(6);
  assert.deepEqual(styleProblems('j', { scripts: { 'stop:a': `[whispers] ${twenty}` } }), [], 'an unmarked (older) file is not held to it');
  const bad = styleProblems('j', { style: 'smooth', scripts: { 'stop:a': `[whispers] ${twenty} [laughs] [chuckles]` } });
  assert.equal(bad.length, 3, bad.join('; '));
  assert.deepEqual(styleProblems('j', { style: 'smooth', scripts: { 'stop:a': `${twenty.slice(0, 120)} [short pause] ${twenty.slice(120)}... [laughs] done.` } }), []);
  for (const id of jauntIds(config)) {
    const problems = styleProblems(id, loadDirectionFile(id));
    assert.deepEqual(problems, [], `data/narration/direction/${id}.json is marked smooth but:\n${problems.join('\n')}`);
  }
  assert.equal(loadDirectionFile('glessner-household-tour-grades-3-5')?.style, 'smooth', 'the 3rd-grade Glessner Household is performed in the smooth style (owner, 2026-11-19)');
  assert.ok([0, 0.5, 1].includes(config.voice_settings.stability), 'eleven_v3 takes stability 0, 0.5 or 1');
}

import { productionScripts } from './narrate_jaunts.mjs';
// Only the five existing default fair and downtown walks, in the Essayist's voice.
{
  const config = loadConfig();
  for (const [scene, id, count] of [
    ['1893', 'columbian-exposition-fairgrounds', 12], ['1893', 'midway-meeting', 5],
    ['1893_downtown', 'congress-to-state', 5], ['1933', 'century-of-progress-fairgrounds', 12],
    ['1933', 'flags-to-the-lagoon', 6],
  ]) {
    assert.deepEqual(jauntEntries(config).filter(j => j.id === id), [{ id, narrators: ['essayist'] }]);
    assert(!config.held?.some(j => j.id === id));
    const scripts = await scriptsFor(config, { only: id });
    assert.deepEqual(productionScripts(scripts, config), scripts, 'one existing fair edition');
    const file = loadDirectionFile(id);
    assert.equal(file.style, 'smooth');
    assert.deepEqual(directionProblems(scripts, { [id]: file.scripts }), []);
    assert.deepEqual(styleProblems(id, file), []);
    const parts = scripts.filter(s => ['opening', 'stop', 'ending'].includes(s.part));
    assert.equal(parts.filter(s => s.narrator === 'essayist').length, count, 'opening, all stops and closing');
    assert(parts.every(s => s.directed));
    const rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sidecars', scene, 'jaunts/catalog.json'), 'utf8')).jaunts;
    assert.equal(rows.find(row => row.id === id).narrated, true, 'eligible to look up the recorded clips');
    const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sidecars', scene, 'jaunts', id + '.json'), 'utf8'));
    const clips = Object.fromEntries(scripts.map(s => [s.key, { text_sha256: s.text_sha256, file: 'narration/' + s.key + '.mp3' }]));
    const player = () => createNarration({ location: new URL('https://media.test/narration/index.json'),
      fetcher: async () => Response.json({ version: 1, clips }), narrator: () => 'storyteller' });
    const complete = player();
    assert.equal(await complete.recorded(doc), true, 'all the current words, with Essayist fallback');
    await complete.prepare(doc);
    assert.equal(complete.clip(doc, 'opening', 'opening').file, clips[parts[0].key].file);
    delete clips[parts[1].key];
    assert.equal(await player().recorded(doc), false, 'no badge while a stop awaits delivery');
  }
}

// ---- narrators per jaunt (T-3696: Essayist only first, the owner 2026-11-19) ----------------
{
  const cfg = { narrators: { essayist: {}, storyteller: {} }, jaunts: ['a', { id: 'b', narrators: ['essayist'] }, { id: 'c' }] };
  assert.deepEqual(jauntEntries(cfg), [{ id: 'a', narrators: ['essayist', 'storyteller'] }, { id: 'b', narrators: ['essayist'] }, { id: 'c', narrators: ['essayist', 'storyteller'] }]);
  const config = loadConfig(), all = await scriptsFor(config);
  for (const j of jauntEntries(config)) {
    const told = new Set(all.filter(s => s.jaunt === j.id && s.narrator).map(s => s.narrator));
    assert.deepEqual([...told].sort(), [...j.narrators].sort(), `${j.id}: narrator scripts are voiced in exactly its narrators`);
  }
}

// ---- the quota (T-3696) ----------------------------------------------------------------
{
  const ok = async () => new Response(JSON.stringify({ tier: 'creator', character_count: 40000, character_limit: 100000, next_character_count_reset_unix: 1796083200 }), { status: 200 });
  const q = await quota('k', ok);
  assert.deepEqual(q, { tier: 'creator', used: 40000, limit: 100000, resets: new Date(1796083200 * 1000).toISOString() });
  assert.match(quotaLine(q, 'now'), /40000 of 100000 credits used this period \(60000 left, plan creator, resets /);
  const denied = await quota('k', async () => new Response('no', { status: 401 }));
  assert.equal(denied.error, 'HTTP 401');
  assert.match(quotaLine(denied, 'now'), /not readable/);
  assert.equal((await quota('k', async () => { throw Error('offline'); })).error, 'offline', 'a failed quota read never fails the run');
  const todo = [{ text: 'a'.repeat(400) }, { spoken: 'b'.repeat(500), text: 'b' }, { text: 'c'.repeat(100) }];
  assert.deepEqual(takeWithin(todo, 1000).chars, 1000, 'everything fits');
  const part = takeWithin(todo, 850);
  assert.equal(part.batch.length, 1, 'stops at the first clip that does not fit, keeping the order');
  assert.equal(part.rest.length, 2);
  assert.equal(takeWithin(todo, 0).batch.length, 0, 'no credits left: nothing voiced, nothing fails');
}
{
  // A refusal part way (credits run out) keeps and indexes what was already voiced.
  const config = loadConfig(), all = await scriptsFor(config);
  const names = new Map([...Object.values(config.voices).filter(Boolean).map(v => (typeof v === 'string' ? v : v.voice)), ...Object.values(config.narrators).map(n => n.voice)].map((v, i) => [v.replace(/\s+/g, ' ').trim().toLowerCase(), `v${String(i).padStart(19, '0')}`]));
  const work = plan(all, config, { version: 1, clips: {} }, names).todo.slice(0, 3);
  assert.equal(work.length, 3);
  {
    let n = 0;
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'narr-stop-'));
    const twoThenBroke = async () => (++n <= 2 ? new Response(Buffer.alloc(2000 + n), { status: 200 }) : new Response('{"detail":{"status":"quota_exceeded"}}', { status: 401 }));
    const r = await voice(work, { version: 1, clips: {} }, out, 'k', { fetcher: twoThenBroke });
    assert.equal(r.made.length, 2, 'the two voiced clips are kept');
    assert.match(r.stopped.error, /HTTP 401/);
    assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(out, 'narration/index.json'), 'utf8')).clips).length, 2, 'and indexed for the upload');
    fs.rmSync(out, { recursive: true, force: true });
  }
  {
    // T-3553: several clips asked for at once, never more than `concurrency`, indexed in plan order.
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'narr-wide-'));
    let open = 0, most = 0;
    const slow = async () => { open++; most = Math.max(most, open); await new Promise(r => setTimeout(r, 5)); open--; return new Response(Buffer.alloc(2000), { status: 200 }); };
    const r = await voice(work, { version: 1, clips: {} }, out, 'k', { fetcher: slow, concurrency: 2 });
    assert.equal(most, 2, 'two at a time');
    assert.equal(r.voiced, 3);
    assert.equal(r.chars, work.reduce((n, s) => n + (s.spoken ?? s.text).length, 0), 'the characters sent');
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(out, 'narration/index.json'), 'utf8')).clips), work.map(s => s.key), 'in plan order');
    fs.rmSync(out, { recursive: true, force: true });
  }
}

// ---- the player ------------------------------------------------------------------------
{
  const k = await textKey(narrationScripts(jaunt)[1].text), k2 = await textKey(narrationScripts(jaunt)[2].text);
  const index = { version: 1, clips: { [k]: { text_sha256: k, file: 'narration/a.mp3' }, [k2]: { text_sha256: k2, file: 'narration/b.mp3' } } };
  const fetcher = async () => new Response(JSON.stringify(index));
  class FakeAudio extends EventTarget { constructor() { super(); this.src = ''; this.paused = true; this.plays = []; }
    play() { this.paused = false; this.plays.push(this.src); return Promise.resolve(); } pause() { this.paused = true; }
    removeAttribute(n) { if (n === 'src') this.src = ''; } load() {} }
  let el, audible = true, ducked = [], routedTo = null;
  const ctx = { createMediaElementSource: e => ({ connect: bus => { routedTo = bus; }, disconnect() {} }) };
  globalThis.URL.createObjectURL ??= () => 'blob:silence'; globalThis.URL.revokeObjectURL ??= () => {};
  const n = createNarration({ fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
    media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible }), duck: on => ducked.push(on) });
  let changes = 0; n.on(() => changes++);
  await n.prepare(jaunt);
  assert.ok(n.clip(jaunt, 'stop', 'john')); assert.equal(n.clip(jaunt, 'stop', 'kate'), null, 'an unvoiced stop offers nothing');
  assert.ok(changes > 0, 'finding clips repaints the panel');
  n.at(jaunt, 'stop', 'john');
  assert.equal(el.src, 'https://media.test/narration/a.mp3', 'arriving with narration audible plays the stop');
  assert.equal(routedTo, 'bus', 'through the Narration bus'); assert.deepEqual(ducked, [true]);
  assert.ok(n.isPlaying(jaunt, 'stop', 'john'));
  n.at(jaunt, null); assert.ok(n.isPlaying(jaunt, 'stop', 'john'), 'travelling on does not cut a voice off');
  n.at(jaunt, 'stop', 'frances');
  assert.equal(n.state.queued, `${jaunt.id}:stop:frances`, 'the next stop waits for the voice still speaking');
  el.dispatchEvent(new Event('ended'));
  assert.equal(el.src, 'https://media.test/narration/b.mp3', 'and starts when it ends');
  await n.toggle(jaunt, 'stop', 'frances'); assert.equal(n.state.playing, null, 'Listen again stops it'); assert.equal(ducked.at(-1), false);
  n.at(jaunt, 'stop', 'frances'); assert.equal(n.state.playing, null, 'arriving where you already are does not restart it');
  audible = false; n.at(jaunt, 'stop', 'john'); assert.equal(n.state.playing, null, 'with narration muted nothing starts by itself');
  // T-3735 (the owner, 2026-11-23): a telling for another age, with the very same words, plays
  // nothing unless that telling is voiced itself: never another telling's recording.
  {
    audible = true;
    const other = { ...jaunt, id: `${jaunt.id}-grades-11-12` };
    let asked = [];
    const t = createNarration({ fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible }),
      voiced: async j => { asked.push(j.id); return j.id === jaunt.id; } });
    await t.prepare(jaunt); await t.prepare(other);
    assert.deepEqual(asked, [jaunt.id, other.id], 'each telling is asked whether it is voiced');
    assert.ok(t.clip(jaunt, 'stop', 'john'), 'the voiced telling keeps its clips');
    for (const s of narrationScripts(other)) assert.equal(t.clip(other, s.part, s.id), null, `${s.part}:${s.id}: an unvoiced telling offers no clip, though its words match`);
    t.at(other, 'opening', 'opening'); t.at(other, 'stop', 'john');
    assert.equal(t.state.playing, null, 'arriving in an unvoiced telling plays nothing');
    assert.equal(t.seconds(other, 'stop', 'john'), null, 'and times no voice');
    assert.equal(await t.toggle(other, 'stop', 'john'), false, 'a Listen tap there plays nothing either');
    // T-3735 (the owner, 2026-11-23): "when you switch tabs to an age that has its own recording,
    // it should start playing that recording": a part shown in a voiced telling's words is read
    // in that telling's voice, at once; one shown in an unvoiced telling's words, in none.
    {
      const younger = { ...jaunt, id: `${jaunt.id}-grades-3-5`, stops: jaunt.stops.map((s, i) => (i === 1 ? { ...s, text: 'Frances says hello.' } : s)) };
      const ks = narrationScripts(younger).find(s => s.part === 'stop' && s.id === younger.stops[1].id);
      const ky = await textKey(ks.text);
      const both = { version: 1, clips: { ...index.clips, [ky]: { text_sha256: ky, file: 'narration/y.mp3' } } };
      const r = createNarration({ fetcher: async () => new Response(JSON.stringify(both)), location: Promise.resolve(new URL('https://media.test/narration/index.json')),
        media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible }), voiced: async j => j.id !== other.id });
      audible = true;
      await r.prepare(jaunt);
      const sid = jaunt.stops[1].id;
      r.at(jaunt, 'stop', sid); assert.match(el.src, /b\.mp3$/, 'its own words: its own voice');
      await r.retell(jaunt, 'stop', sid, { jaunt: younger, part: 'stop', id: sid });
      assert.match(el.src, /y\.mp3$/, 'another age with its own recording: that recording plays at once');
      assert.equal(r.state.playing, `${jaunt.id}:stop:${sid}`, 'as this stop (Pause, the meter and the mouths follow it)');
      const plays = el.plays.length;
      await r.retell(jaunt, 'stop', sid, { jaunt: younger, part: 'stop', id: sid });
      assert.equal(el.plays.length, plays, 'the same age again restarts nothing');
      await r.retell(jaunt, 'stop', sid, { jaunt: { ...other }, part: 'stop', id: sid });
      assert.equal(r.state.playing, null, 'an age whose telling is not voiced: the voice stops'); assert.equal(r.clip(jaunt, 'stop', sid), null, 'and offers no Listen');
      await r.retell(jaunt, 'stop', sid, false);
      assert.equal(r.clip(jaunt, 'stop', sid), null, 'words no telling says: no voice');
      await r.retell(jaunt, 'stop', sid, null);
      assert.match(el.src, /b\.mp3$/, 'back to its own age: its own voice again');
      r.stop(); audible = false;
    }
    const u = createNarration({ fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible }), voiced: () => { throw Error('no catalog'); } });
    await u.prepare(jaunt);
    assert.equal(u.clip(jaunt, 'stop', 'john'), null, 'a telling whose voicing cannot be known stays silent');
    audible = false;
  }
  let woke = 0;
  const m = createNarration({ fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
    media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible }), wake: () => { woke++; audible = true; } });
  await m.prepare(jaunt);
  await m.toggle(jaunt, 'stop', 'john');
  assert.equal(woke, 1, 'a Listen tap wakes sound'); assert.match(el.plays[0], /^blob:/, 'and primes the element inside the tap');
  assert.ok(m.isPlaying(jaunt, 'stop', 'john'));
  audible = false; el.dispatchEvent(new Event('timeupdate'));
  assert.equal(m.state.playing, null, 'muting narration ends the voice');
  // The first Start: the panel names the opening before the index has loaded. The opening
  // still plays once its clip is known, and the first stop's voice waits behind it.
  {
    const k0 = await textKey(narrationScripts(jaunt)[0].text);
    const first = { version: 1, clips: { ...index.clips, [`${k0}~${DEFAULT_NARRATOR}`]: { text_sha256: k0, file: 'narration/o.mp3' } } };
    audible = true;
    const f = createNarration({ fetcher: async () => new Response(JSON.stringify(first)), location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible }) });
    let repaint = () => {}; f.on(() => repaint());
    const ready = f.prepare(jaunt);
    f.at(jaunt, 'opening', 'opening');
    assert.equal(f.state.playing, null, 'nothing to play before the index is read');
    repaint = () => f.at(jaunt, 'opening', 'opening');      // what jaunt-panel.js does on a narration change
    await ready;
    assert.equal(f.state.playing, `${jaunt.id}:opening:opening`, 'the opening speaks once its clip is known');
    assert.equal(el.src, 'https://media.test/narration/o.mp3');
    repaint = () => {};
    f.at(jaunt, null); f.at(jaunt, 'stop', 'john');
    assert.equal(f.state.queued, `${jaunt.id}:stop:john`, 'landing at the first stop queues its host behind the opening');
    el.dispatchEvent(new Event('ended'));
    assert.equal(f.state.playing, `${jaunt.id}:stop:john`, 'and John speaks when the narrator finishes');
    f.at(jaunt, 'stop', 'john'); el.dispatchEvent(new Event('ended'));
    f.at(jaunt, 'stop', 'john'); assert.equal(f.state.playing, null, 'a repaint after he finishes does not start him again');
  }
  // A flight shorter than the index's load: the outing has landed at John before any clip is
  // known. The narrator still reads the opening first, and John follows.
  {
    const k0 = await textKey(narrationScripts(jaunt)[0].text);
    const first = { version: 1, clips: { ...index.clips, [`${k0}~${DEFAULT_NARRATOR}`]: { text_sha256: k0, file: 'narration/o.mp3' } } };
    audible = true;
    const g = createNarration({ fetcher: async () => new Response(JSON.stringify(first)), location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible }) });
    let shown = ['opening', 'opening']; g.on(() => g.at(jaunt, ...shown));
    const ready = g.prepare(jaunt);
    g.at(jaunt, 'opening', 'opening'); g.at(jaunt, null);
    shown = ['stop', 'john']; g.at(jaunt, 'stop', 'john');
    await ready;
    assert.equal(g.state.playing, `${jaunt.id}:opening:opening`, 'landing before the index loads still plays the opening first');
    assert.equal(g.state.queued, `${jaunt.id}:stop:john`, 'with John after it');
    el.dispatchEvent(new Event('ended'));
    assert.equal(g.state.playing, `${jaunt.id}:stop:john`);
    // Next Stop during the opening passes over it: the opening is not played again later.
    const h = createNarration({ fetcher: async () => new Response(JSON.stringify(first)), location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible }) });
    await h.prepare(jaunt);
    h.at(jaunt, 'opening', 'opening'); assert.equal(h.state.playing, `${jaunt.id}:opening:opening`);
    h.stop(); h.at(jaunt, 'stop', 'john');
    assert.equal(h.state.playing, `${jaunt.id}:stop:john`, 'after Next the stop speaks, the opening does not come back');
    h.stop(); assert.equal(h.state.playing, null, 'Next Stop cuts the voice off'); assert.equal(h.state.queued, null);
  }
  // T-3553: who is speaking now and how loud, for their mouth (jaunt-hosts.js `speak`). The
  // level is listened for on the voice itself, before the bus's volume; a stop's voice is its
  // first host's, the opening's the narrator's.
  {
    // The figures the liberty states (L-host-speaks-3553: "0.012 and under is shut, 0.3 is the
    // widest", "about a fiftieth of a second"): a change here is a change to say there.
    assert.deepEqual({ ...VOICE }, { window: 1024, floor: 0.012, full: 0.3, deaf_s: 2 });
    const wave = amp => Uint8Array.from({ length: VOICE.window }, (_, i) => 128 + Math.round(127 * amp * Math.sin(i / 3)));
    const still = new Uint8Array(VOICE.window).fill(128), loud = wave(0.6);
    assert.equal(voiceLevel(still), 0, 'silence is a shut mouth');
    assert.equal(voiceLevel(loud), 1, 'a full voice is a full level');
    const soft = voiceLevel(wave(0.19));   // a root mean square of 0.13: the middle of the recorded voices
    assert(soft > 0.3 && soft < 0.5, `a voice at its middle opens the jaw part of the way (${soft})`);
    assert(voiceLevel(wave(0.1)) < soft && voiceLevel(wave(0.3)) > soft, 'louder is wider');
    assert.equal(voiceLevel(new Uint8Array(0)), 0);
    // "0.012 and under is shut": a hiss at the floor moves nothing, and the level is counted from there.
    const rms = amp => Math.sqrt(wave(amp).reduce((a, x) => a + ((x - 128) / 128) ** 2, 0) / VOICE.window);
    assert(rms(0.016) > 0.008 && rms(0.016) <= VOICE.floor && voiceLevel(wave(0.016)) === 0, `a sound at the floor is a shut mouth (${rms(0.016)})`);
    assert(Math.abs(voiceLevel(wave(0.19)) - (rms(0.19) - VOICE.floor) / (VOICE.full - VOICE.floor)) < 1e-9, 'and a level is what the sound is over the floor');
    const k0 = await textKey(narrationScripts(jaunt)[0].text);
    const withOpening = { version: 1, clips: { ...index.clips, [`${k0}~${DEFAULT_NARRATOR}`]: { text_sha256: k0, file: 'narration/o.mp3' } } };
    const media = () => { el = new FakeAudio(); el.currentTime = 0; return el; };
    const where = Promise.resolve(new URL('https://media.test/narration/index.json'));
    let heard = still, ears = 0, fed = [], cut = 0;
    const hearing = () => ({ createMediaElementSource: () => ({ connect: to => fed.push(to), disconnect() { cut++; } }),
      createAnalyser: () => { ears++; return { fftSize: 0, getByteTimeDomainData: out => out.set(heard) }; } });
    let context = hearing();
    audible = true;
    const v = createNarration({ fetcher: async () => new Response(JSON.stringify(withOpening)), location: where, media, speech: () => ({ ctx: context, bus: 'bus', audible }) });
    await v.prepare(jaunt);
    assert.equal(v.voice(), null, 'nobody speaks before a clip plays');
    // The usual first minute: the narrator's opening plays, John's stop is shown and queued behind it.
    v.at(jaunt, 'opening', 'opening');
    v.at(jaunt, 'stop', 'john');
    assert.deepEqual([v.state.playing, v.state.queued, v.state.at], ['glessner-household-tour:opening:opening', 'glessner-household-tour:stop:john', 'glessner-household-tour:stop:john']);
    heard = loud;
    assert.deepEqual(v.voice(), { speaker: NARRATOR, level: 1 }, 'the voice is the clip that sounds, not the part shown or the one queued: the opening is the narrator\'s');
    assert.equal(ears, 1, 'one ear on the voice');
    assert.deepEqual([fed[0], fed[1].fftSize], ['bus', VOICE.window], 'the voice goes to the bus as before, and to the ear beside it');
    heard = still;
    el.dispatchEvent(new Event('ended'));
    assert.equal(v.state.playing, 'glessner-household-tour:stop:john');
    assert.deepEqual(v.voice(), { speaker: 'glessner_john_j', level: 0 }, 'then the stop\'s voice is its first host\'s; nothing heard of it yet, the level is none');
    assert.deepEqual([ears, fed.length, cut], [1, 2, 0], 'the next clip is heard by the same ear: none is added, nothing re-wired');
    heard = loud;
    assert.deepEqual(v.voice(), { speaker: 'glessner_john_j', level: 1 });
    // Held paused from outside (a media key, a call): nobody's voice, and theirs again when it sounds.
    el.paused = true;
    assert.equal(v.voice(), null, 'a clip that is not sounding is nobody\'s voice');
    assert.equal(v.state.playing, 'glessner-household-tour:stop:john', 'the player still has it');
    el.paused = false;
    assert.equal(v.voice()?.speaker, 'glessner_john_j');
    // A clip whose data stops arriving waits, unpaused and silent: nobody's voice until it plays
    // again (by the element's word, or by its time moving with data in hand).
    el.dispatchEvent(new Event('waiting'));
    assert.deepEqual([v.voice(), el.paused, v.state.playing], [null, false, 'glessner-household-tour:stop:john'], 'a clip waiting for data is nobody\'s voice, and the player still has it');
    el.dispatchEvent(new Event('playing'));
    assert.deepEqual(v.voice(), { speaker: 'glessner_john_j', level: 1 }, 'and theirs again when it plays');
    el.dispatchEvent(new Event('waiting'));
    for (const state of [0, 1, 2]) {
      el.readyState = state; el.dispatchEvent(new Event('timeupdate'));
      assert.equal(v.voice(), null, `time told with no data for the next moment in hand (${state}) is still waiting`);
    }
    el.readyState = 3; el.dispatchEvent(new Event('timeupdate'));
    assert.equal(v.voice()?.speaker, 'glessner_john_j', 'time moving with data for the next moment in hand (3) is playing');
    el.dispatchEvent(new Event('waiting'));
    assert.equal(v.voice(), null);
    el.readyState = 4; el.dispatchEvent(new Event('timeupdate'));
    assert.equal(v.voice()?.speaker, 'glessner_john_j', 'and so is time moving with data enough to play through (4)');
    el.dispatchEvent(new Event('waiting'));
    v.stop(); v.at(jaunt, 'stop', 'frances'); v.toggle(jaunt, 'stop', 'john'); await Promise.resolve(); await Promise.resolve();
    assert.equal(v.voice()?.speaker, 'glessner_john_j', 'a clip begun afresh is not held to the last one\'s wait');
    v.stop();
    assert.equal(v.voice(), null, 'a stopped voice is nobody\'s');
    // The page's sound made anew (another context): the old wiring is cut and a new ear listens.
    context = hearing();
    v.toggle(jaunt, 'stop', 'john'); await new Promise(r => setTimeout(r));
    assert.deepEqual([ears, cut, v.voice()?.speaker], [2, 1, 'glessner_john_j']);
    v.end();
    // An ear that hears nothing at all (every sample at rest) while the clip plays cannot listen:
    // the mouth is shut for the clip's first moments, then the level is not known. What it hears
    // later counts, and each clip is judged afresh.
    heard = still;
    v.toggle(jaunt, 'stop', 'john'); await new Promise(r => setTimeout(r));
    el.currentTime = VOICE.deaf_s - 0.5;
    assert.deepEqual(v.voice(), { speaker: 'glessner_john_j', level: 0 });
    el.currentTime = VOICE.deaf_s + 0.5;
    assert.deepEqual(v.voice(), { speaker: 'glessner_john_j', level: null }, 'an ear that has heard nothing this far in is deaf: the mouth keeps its own run of syllables');
    heard = wave(0.19);
    assert(v.voice().level > 0.3, 'what it hears after all is the level');
    heard = still;
    assert.deepEqual(v.voice(), { speaker: 'glessner_john_j', level: 0 }, 'and a pause in a voice it has heard is a shut mouth, however late');
    v.stop();
    v.toggle(jaunt, 'stop', 'john'); await new Promise(r => setTimeout(r));
    el.currentTime = VOICE.deaf_s + 0.5;
    assert.equal(v.voice().level, null, 'the next clip is judged afresh');
    v.end();
    // A page whose audio has no analyser: the speaker is known, the level is not.
    const deaf = createNarration({ fetcher, location: where, media, speech: () => ({ ctx, bus: 'bus', audible }) });
    await deaf.prepare(jaunt);
    deaf.at(jaunt, 'stop', 'john');
    assert.deepEqual(deaf.voice(), { speaker: 'glessner_john_j', level: null }, 'with no ear the mouth keeps its own run of syllables');
    // ...one whose analyser cannot be made is the same, and so is one whose read throws: the
    // frame that asks is never thrown out of.
    for (const ear of [() => { throw Error('no'); }, () => ({ fftSize: 0, getByteTimeDomainData() { throw Error('no'); } })]) {
      const b = createNarration({ fetcher, location: where, media, speech: () => ({ ctx: { createMediaElementSource: () => ({ connect() {}, disconnect() {} }), createAnalyser: ear }, bus: 'bus', audible }) });
      await b.prepare(jaunt);
      b.at(jaunt, 'stop', 'john');
      assert.deepEqual(b.voice(), { speaker: 'glessner_john_j', level: null });
    }
  }
  const none = createNarration({ fetcher: async () => new Response('', { status: 404 }), location: Promise.resolve(new URL('https://media.test/narration/index.json')) });
  await none.prepare(jaunt);
  assert.equal(none.clip(jaunt, 'stop', 'john'), null); assert.equal(none.state.index, 'unavailable', 'no index: nothing offered, nothing thrown');
}

// ---- T-3755: the player reads a stop's closing line straight after the stop -------------
{
  const scripts = narrationScripts(jaunt);
  const said = (part, id) => scripts.find(s => s.part === part && s.id === id).text;
  const clips = {};
  for (const [part, id] of [['opening', 'opening'], ['invite', 'opening'], ['stop', 'john'], ['onward', 'john'], ['stop', 'frances'], ['onward', 'frances']]) {
    const sha = await textKey(said(part, id));
    clips[clipKey(sha, part === 'stop' ? 'x' : NARRATOR)] = { text_sha256: sha, file: `narration/${part}-${id}.mp3`, bytes: 8000, output_format: 'mp3_44100_64' };
  }
  class FakeAudio extends EventTarget { constructor() { super(); this.src = ''; this.paused = true; } play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; } removeAttribute(n) { if (n === 'src') this.src = ''; } load() {} }
  let el, loud = true;
  const ctx = { createMediaElementSource: () => ({ connect() {}, disconnect() {} }) };
  const p = createNarration({ fetcher: async () => new Response(JSON.stringify({ version: 1, clips })), location: Promise.resolve(new URL('https://media.test/narration/index.json')),
    media: () => (el = new FakeAudio()), speech: () => ({ ctx, bus: 'bus', audible: loud }) });
  await p.prepare(jaunt);
  // Round 2: the opening goes on into its invitation to explore, then the first stop.
  p.at(jaunt, 'opening', 'opening');
  assert.equal(el.src, 'https://media.test/narration/opening-opening.mp3');
  el.dispatchEvent(new Event('ended'));
  assert.equal(el.src, 'https://media.test/narration/invite-opening.mp3', 'the opening heard to its end goes on into the invitation');
  el.dispatchEvent(new Event('ended'));
  assert.equal(p.state.playing, null);
  p.end();
  // A short flight: the first stop plays the unheard opening, its invitation, then its own voice.
  loud = false; p.at(jaunt, 'opening', 'opening'); loud = true;   // sound not yet awake at the start
  p.at(jaunt, 'stop', 'john');
  assert.equal(el.src, 'https://media.test/narration/opening-opening.mp3');
  el.dispatchEvent(new Event('ended'));
  assert.equal(el.src, 'https://media.test/narration/invite-opening.mp3', 'the invitation still follows the opening');
  el.dispatchEvent(new Event('ended'));
  assert.equal(el.src, 'https://media.test/narration/stop-john.mp3', 'and the stop follows it');
  p.end();
  p.at(jaunt, 'stop', 'john');
  assert.equal(el.src, 'https://media.test/narration/stop-john.mp3');
  el.dispatchEvent(new Event('ended'));
  assert.equal(el.src, 'https://media.test/narration/onward-john.mp3', 'the stop heard to its end goes on into its closing line');
  assert.ok(p.isPlaying(jaunt, 'onward', 'john'));
  assert.equal(p.voice().speaker, NARRATOR, 'read by the narrator, so the host\'s mouth stops');
  el.dispatchEvent(new Event('ended'));
  assert.deepEqual(p.position(jaunt, 'stop', 'john'), { done: true }, 'the stop\'s meter stays full after its closing line');
  assert.equal(p.state.playing, null, 'and nothing after it');
  // Moving on while the stop speaks: its closing line is not read at the next stop.
  p.at(jaunt, 'stop', 'frances');
  assert.equal(el.src, 'https://media.test/narration/stop-frances.mp3');
  p.stop(); p.at(jaunt, null);
  assert.equal(p.state.playing, null);
  // A stop whose voice the visitor moved away from (a Listen replay elsewhere) does not trail its line.
  await p.toggle(jaunt, 'stop', 'john');
  assert.equal(el.src, 'https://media.test/narration/stop-john.mp3');
  el.dispatchEvent(new Event('ended'));
  assert.equal(p.state.playing, null, 'heard away from its stop, no closing line follows');
}

// ---- T-3922: an iPhone back from another app -----------------------------------------------
// The owner, 2026-11-30: "if I move to an app and back the audio ends … I can click listen and it
// still does not work". Out of sight the voice is held where it was and goes on on return; a
// voice the system paused offers Resume; Listen on a silent voice revives it rather than stopping
// it; a new context (gesture-gate.js renew) moves the voice to a new element at the same moment.
{
  const k = await textKey(narrationScripts(jaunt)[1].text);
  const index = { version: 1, clips: { [k]: { text_sha256: k, file: 'narration/a.mp3' } } };
  class FakeAudio extends EventTarget { constructor() { super(); this.src = ''; this.paused = true; this.ended = false; this.currentTime = 0; this.readyState = 4; this.plays = 0; this.refuse = false; }
    play() { if (this.refuse) { const e = Error('no'); e.name = 'NotAllowedError'; return Promise.reject(e); } this.paused = false; this.plays++; return Promise.resolve(); }
    pause() { this.paused = true; this.dispatchEvent(new Event('pause')); }
    removeAttribute(n) { if (n === 'src') this.src = ''; } load() {} }
  const doc = new EventTarget(); doc.hidden = false; doc.visibilityState = 'visible';
  const show = (hidden) => { doc.hidden = hidden; doc.visibilityState = hidden ? 'hidden' : 'visible'; doc.dispatchEvent(new Event('visibilitychange')); };
  const els = [], bound = new Map();
  const context = () => ({ state: 'running', createMediaElementSource(e) {
    assert.ok(!bound.has(e) || bound.get(e) === this, 'a media element is never bound to a second context');
    bound.set(e, this); return { connect() {}, disconnect() {} }; } });
  let ctx = context(), wakes = 0;
  const n = createNarration({ fetcher: async () => new Response(JSON.stringify(index)), location: Promise.resolve(new URL('https://media.test/narration/index.json')),
    media: () => { const e = new FakeAudio(); els.push(e); return e; }, doc,
    speech: () => ({ ctx, bus: 'bus', audible: !doc.hidden }), wake: () => { wakes++; } });
  await n.prepare(jaunt);
  n.at(jaunt, 'stop', 'john');
  const first = els.at(-1); first.currentTime = 31;
  assert.ok(n.state.sounding, 'the stop speaks');
  // Another app: held where it was, not ended.
  show(true); first.dispatchEvent(new Event('timeupdate'));
  assert.equal(n.state.playing, `${jaunt.id}:stop:john`, 'leaving the page holds the voice'); assert.ok(n.state.held); assert.ok(first.paused);
  show(false);
  assert.ok(!n.state.held && n.state.sounding, 'back on the page it goes on'); assert.equal(first.currentTime, 31, 'from where it was');
  // A call: the system pauses it while the page shows; the panel offers Resume.
  first.pause(); assert.ok(n.paused, 'a pause the system made is shown as paused');
  assert.ok(n.resume() && n.state.sounding, 'and Resume brings it back');
  // iOS left the context stuck and the tap made a new one: Listen revives the voice on a new
  // element at the same moment, rather than stopping it.
  first.currentTime = 40; ctx.state = 'interrupted';
  assert.ok(!n.state.sounding, 'a voice on a stopped context is not being heard');
  ctx = context();
  assert.equal(await n.toggle(jaunt, 'stop', 'john'), true, 'Listen on a silent voice revives it');
  const second = els.at(-1);
  assert.notEqual(second, first, 'a new element for the new context'); assert.equal(second.src, 'https://media.test/narration/a.mp3');
  assert.equal(second.currentTime, 40, 'at the same moment in the clip'); assert.ok(n.state.sounding); assert.equal(wakes, 1);
  first.dispatchEvent(new Event('ended')); assert.ok(n.state.sounding, 'the old element says nothing more');
  // Listen on a voice being heard still stops it.
  assert.equal(await n.toggle(jaunt, 'stop', 'john'), false); assert.equal(n.state.playing, null);
  // A new context with nothing speaking: renew() primes a new element for the next voice.
  ctx = context(); n.renew(); assert.notEqual(els.at(-1), second, 'renew primes a new element'); assert.ok(n.state.primed);
  // A revive the browser refuses leaves the voice paused, for Listen or Resume to try again.
  assert.equal(await n.toggle(jaunt, 'stop', 'john'), true); const third = els.at(-1); assert.ok(n.state.sounding, 'Listen starts it');
  show(true); third.refuse = true; show(false); await new Promise(r => setTimeout(r));
  assert.ok(n.paused, 'a refused play on return leaves it paused'); assert.match(n.state.error, /Tap Listen/);
  third.refuse = false; assert.equal(await n.toggle(jaunt, 'stop', 'john'), true); assert.ok(n.state.sounding, 'and Listen brings it back');
  // Muted while away (the Navigator's mute): the voice ends on return, as it would have.
  show(true); const audibleNow = n.state; assert.ok(audibleNow.held);
  n.stop(); show(false); assert.equal(n.state.playing, null);
}

// ---- T-3812: street talk -----------------------------------------------------------------
{
  const ST = await import('../renderers/web/js/street-talk.js');
  const B = await import('./build_street_talk.mjs');
  // The built file is the source's: an edit to the lines (or to who speaks) is rebuilt.
  for (const scene of B.SCENES) {
    const { problems, doc } = B.build(scene);
    assert.deepEqual(problems, [], `street talk ${scene}`);
    assert.equal(fs.readFileSync(B.outPath(scene), 'utf8'), B.body(doc), `data/narration/street/${scene}.json is stale: node tools/build_street_talk.mjs`);
    for (const id of Object.keys(loadConfig().voices)) assert.ok(!doc.people[id], `${id} speaks in their own voice, never a stock one`);
    for (const l of doc.lines) assert.ok(l.text.length <= B.MAX_CHARS && !/\[/.test(l.text), `${l.id}: short, plain words`);
  }
  assert.equal(B.voiceOf(B.readTeller('child/m/a9')), 'boy', '2026-12-03: the Avenue\'s children are voiced');
  assert.equal(B.voiceOf(B.readTeller('young_lady,child/f/a13')), 'girl');
  assert.equal(B.voiceOf(B.readTeller('toddler/f/a3')), null, 'toddlers are not');
  assert.equal(B.voiceOf(B.readTeller('cook,maid/f/a45/oirish')), 'cook');
  assert.equal(B.voiceOf(B.readTeller('maid/f/a50')), 'cook', 'an older maid speaks in the older voice');
  assert.equal(B.voiceOf(B.readTeller('maid/f/a21/oirish')), 'maid');
  assert.equal(B.voiceOf(B.readTeller('groom,coachman,manservant/m/a30')), 'manservant');
  assert.equal(B.parseLines('gent greet | Hi.\ngent greet | Hi.').problems.length, 1, 'one voice says the same words once');
  assert.deepEqual(B.parseLines('gent greet | Hi.\nlady greet | Hi.').problems, [], 'two voices may say the same words');
  assert.match(B.parseLines('gent remark | In 1912 we shall see.').problems[0], /after 1904/);
  // Keyed by words AND voice: "Good morning." in two voices is two recordings.
  const k = await textKey('Good morning.');
  assert.notEqual(ST.streetKey(k, 'gent'), ST.streetKey(k, 'lady'));
  // The voicer lists each line once, in its voice, when voices.json lists the scene's street talk.
  const config = { ...loadConfig(), street: ['1904'], street_variants: [] };
  const street = (await scriptsFor(config, { only: 'street-1904' }));
  const doc = JSON.parse(fs.readFileSync(B.outPath('1904'), 'utf8'));
  // Kevin 2026-12-07 (Greet on Charles Nelson said nothing): the Glessner household, who speak in
  // voices of their own, say their kind's greetings in them too (street `own_greet`), and nothing else.
  const owns = street.filter(s => !s.speaker.startsWith('street:'));
  assert.equal(street.length - owns.length, doc.lines.length);
  assert.ok(street.every(s => s.part === 'street' && s.key.endsWith(`@${s.speaker}`)));
  assert.equal(new Set(street.map(s => s.key)).size, street.length, 'every line its own clip');
  assert.ok(doc.own.includes('pa1904_glessner_john_j_c1900_charles_nelson') && doc.own_greet.pa1904_glessner_john_j_c1900_charles_nelson === 'manservant/swedish');
  assert.deepEqual(Object.keys(doc.own_greet).sort(), [...doc.own].sort(), 'everyone with a voice of their own greets in it');
  assert.ok(owns.length > 0 && owns.every(s => doc.own.includes(s.speaker) && doc.lines.find(l => `${l.id}@${s.speaker}` === s.id)?.kind === 'greet'));
  {
    const charles = owns.filter(s => s.speaker === 'pa1904_glessner_john_j_c1900_charles_nelson');
    const want = doc.lines.filter(l => l.kind === 'greet' && l.voice === 'manservant' && (!l.origin || l.origin === 'swedish'));
    assert.equal(charles.length, want.length); assert.ok(charles.length > 0);
    assert.equal(charles[0].key, ST.sayKey(await textKey(charles[0].text), 'pa1904_glessner_john_j_c1900_charles_nelson'));
    assert.deepEqual(ST.ownGreeter(doc, 'pa1904_glessner_john_j_c1900_charles_nelson'), { voice: 'manservant', origin: 'swedish', own: 'pa1904_glessner_john_j_c1900_charles_nelson' });
    assert.equal(ST.personVoice(doc, 'pa1904_glessner_john_j_c1900_charles_nelson'), null, 'never cast in a stock voice: no conversations');
  }
  // T-3553 (1904 accents): each line of a voice with variants is voiced again in each, keyed by
  // the variant; who speaks in which follows their birthplace, else a second voice by id.
  {
    const cv = { ...loadConfig(), street: ['1904'] };
    const all = await scriptsFor(cv, { only: 'street-1904' });
    const doc = JSON.parse(fs.readFileSync(B.outPath('1904'), 'utf8'));
    const extra = doc.lines.reduce((n, l) => n + streetVariants(cv, l.voice).length, 0);
    const ownGreets = all.filter(s => !s.speaker.startsWith('street:')).length;
    assert.ok(extra > 0); assert.equal(all.length, doc.lines.length + extra + ownGreets);
    assert.deepEqual(streetVariants(cv, 'manservant'), ['british', 'german', 'irish', 'swedish']);
    const ir = all.find(s => s.speaker === 'street:maid@irish');
    assert.equal(ir.spoken, `[Irish accent] ${ir.text}`); assert.equal(ir.key, ST.streetKey(await textKey(ir.text), 'maid@irish'));
    const rec = cv.voices;
    assert.equal(B.variantOf('1904', 'x', 'maid', 'irish', rec), 'irish');
    assert.equal(B.variantOf('1904', 'x', 'manservant', 'scottish', rec), 'british');
    assert.equal(B.variantOf('1904', 'x', 'maid', 'french', rec), null, 'no French recording: the kind\'s own voice');
    assert.equal(B.variantOf('1871', 'x', 'maid', 'irish', rec), null, '1871 has its own Irish voices instead');
    const ladies = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => B.variantOf('1904', id, 'lady', 'american', rec));
    assert.ok(ladies.includes('b') && ladies.includes(null), 'ladies are dealt one of two voices');
    assert.deepEqual(ST.personVoice({ people: { p: 'maid/irish/irish', q: 'gent//b' } }, 'p'), { voice: 'maid', origin: 'irish', variant: 'irish' });
    assert.deepEqual(ST.personVoice({ people: { q: 'gent//b' } }, 'q'), { voice: 'gent', origin: null, variant: 'b' });
  }
  // T-3553: 1871's Irish and German voices are stock voices with an eleven_v3 accent tag said first;
  // the clip is still found by the plain words, and a voice without a tag is performed as written.
  {
    const c71 = { ...loadConfig(), street: ['1871'] };
    const s71 = await scriptsFor(c71, { only: 'street-1871' });
    const irish = s71.find(s => s.speaker === 'street:irish_man'), gent = s71.find(s => s.speaker === 'street:gent');
    assert.equal(streetTag(c71, 'irish_man'), '[Irish accent]'); assert.equal(streetTag(c71, 'gent'), null);
    assert.equal(irish.spoken, `[Irish accent] ${irish.text}`); assert.ok(irish.directed);
    assert.equal(irish.key, ST.streetKey(await textKey(irish.text), 'irish_man'), 'keyed by the words the app shows');
    assert.equal(gent.spoken, gent.text);
    assert.equal(B.voiceOf(B.readTeller('workman,irish/m/a38/oirish'), B.VOICES_1871), 'irish_man');
    assert.equal(B.voiceOf(B.readTeller('woman,german/f/a40/ogerman'), B.VOICES_1871), 'german_woman');
    assert.equal(B.voiceOf(B.readTeller('gentleman/m/a60/oamerican'), B.VOICES_1871), 'old_gent');
    assert.equal(B.voiceOf(B.readTeller('woman/f/a50/oamerican'), B.VOICES_1871), 'cook');
    assert.equal(B.voiceOf(B.readTeller('youth,irish/m/a14/oirish'), B.VOICES_1871), 'mannered_boy', 'children speak as children, not in an accent');
    assert.match(B.parseLines('irish_man greet | Hi.').problems[0], /no voice irish_man/, '1904 has no Irish voice');
    assert.deepEqual(B.parseLines('irish_man greet | Hi.', 'x', B.voiceIdsOf('1871')).problems, []);
  }
  // The early towns keep their full story casts. The new adult exchanges are recorded once.
  {
    for (const scene of ['1812', '1835', '1893_downtown']) {
      const doc = JSON.parse(fs.readFileSync(B.outPath(scene), 'utf8'));
      const scripts = await scriptsFor(loadConfig(), { only: 'street-' + scene });
      assert.equal(scripts.length, doc.lines.length);
      assert.ok(doc.conversations.length >= 4 && doc.lines.every(l => !/boy|girl/.test(l.voice)));
      if (scene !== '1893_downtown') assert.ok(Object.keys(doc.people).length > 500, `${scene}: its people are cast`);
      const clips = Object.fromEntries(scripts.map(s => [s.key, { file: 'narration/' + s.id + '.mp3' }]));
      const first = doc.conversations[0];
      const actors = [first.a, first.b].map((v, i) => ({
        personId: Object.keys(doc.people).filter(id => doc.people[id].split('/')[0] === v)[i && first.a === first.b ? 1 : 0],
        e: i + 1, n: 0,
      }));
      const ctx = { createMediaElementSource: () => ({ connect() {} }), createGain: () => ({ gain: {}, connect() {} }) };
      const el = Object.assign(new EventTarget(), { play() {}, pause() {}, removeAttribute() {} });
      let audible = false;
      const talk = ST.createStreetTalk({ scene, base: new URL('https://data.test/street/'),
        location: new URL('https://media.test/narration/index.json'), random: () => 0,
        fetcher: async url => Response.json(url.hostname === 'data.test' ? doc : { version: 1, clips }),
        humans: { actors }, visitor: () => ({ e: 0, n: 0 }), media: () => el, speech: () => ({ audible, ctx, bus: {} }) });
      await talk.load();
      talk.update(3); assert.equal(talk.state.talk, null, 'muted');
      audible = true; talk.update(3); talk.update(1);
      assert.equal(talk.state.speaking.line, first.turns[0].line, scene);
      el.dispatchEvent(new Event('ended')); talk.update(1);
      assert.equal(talk.state.speaking.line, first.turns[1].line, 'the second adult answers');
      audible = false; talk.update(1);
      assert.equal(talk.state.speaking, null, 'mute stops the exchange');
      assert.equal(talk.state.talk, null);
      for (const p of Object.values(doc.people)) assert.ok(`street:${p.split('/')[0]}` in loadConfig().voices, `${p}: a recording voice (or one waiting to be chosen)`);
    }
    const V12 = B.VOICES_1812, V35 = B.VOICES_1835;
    assert.equal(B.voiceOf(B.readTeller('potawatomi_child/f'), V12), 'mannered_girl');
    assert.equal(B.voiceOf(B.readTeller('toddler/m'), V12), null, 'toddlers are not voiced');
    assert.equal(B.voiceOf(B.readTeller('potawatomi_elder,potawatomi_man/m'), V12), 'native_elder');
    assert.equal(B.voiceOf(B.readTeller('miami/m'), V12), 'native_man');
    assert.equal(B.voiceOf(B.readTeller('engage,settler_man/m'), V12), 'canadien_man');
    assert.equal(B.voiceOf(B.readTeller('militia,settler_man/m'), V12), 'soldier');
    assert.equal(B.voiceOf(B.readTeller('youth,townsman/m/a14'), V35), 'mannered_boy', 'a youth under sixteen is a boy');
    assert.equal(B.voiceOf(B.readTeller('youth,townsman/m/a18'), V35), 'young_man');
    assert.equal(B.voiceOf(B.readTeller('irish,townsman,labourer/m/a30'), V35), 'irish_man');
    assert.equal(B.voiceOf(B.readTeller('mechanic,canadien/m'), V35), 'canadien_man');
    assert.equal(B.voiceOf(B.readTeller('townsman,labourer/m/a40'), V35), 'townsman');
    assert.equal(B.voiceOf(B.readTeller('child/m/a9'), B.VOICES_1871), 'mannered_boy', '2026-12-03: 1871 children as 1812\'s');
    const cv = loadConfig();
    assert.equal(streetTag(cv, 'native_man'), null, 'no accent is put on a Potawatomi or Miami voice');
    assert.equal(streetTag(cv, 'canadien_man'), '[French accent]');
    const men = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => B.variantOf('1812', id, 'native_man', null, cv.voices));
    assert.ok(men.includes('b') && men.includes(null), 'the commonest kinds are dealt one of two voices');
  }
  // Voice Design (2026-12-03): a design the account lacks is designed and saved under its name; one it has is left.
  {
    const { designVoices } = await import('./narrate_jaunts.mjs');
    const calls = [];
    const fetcher = async (url, o = {}) => {
      calls.push(String(url).replace(/^.*\/v1/, ''));
      if (String(url).endsWith('/v1/voices')) return new Response(JSON.stringify({ voices: [{ name: 'Street - Girl', voice_id: 'g', category: 'generated' }] }));
      if (String(url).endsWith('/design')) return new Response(JSON.stringify({ previews: [{ generated_voice_id: 'tmp1' }] }));
      return new Response(JSON.stringify({ voice_id: 'newboy' }));
    };
    const lines = await designVoices('k', { 'Street - Boy': { description: 'a boy', text: 'Hello.' }, 'Street - Girl': { description: 'a girl', text: 'Hi.' } }, fetcher);
    assert.deepEqual(calls, ['/voices', '/text-to-voice/design', '/text-to-voice']);
    assert.match(lines[0], /Street - Boy: designed and saved as newboy/); assert.match(lines[1], /already in the account/);
    for (const [name, d] of Object.entries(loadConfig().designs ?? {})) assert.ok(d.description && d.text.length >= 100, `${name}: a description and enough words to hear it by`);
    const { addLibraryVoices } = await import('./narrate_jaunts.mjs');
    const asked = [];
    const lib = await addLibraryVoices('k', { 'Street - Boy': { owner: 'o1', voice_id: 'v1' }, 'Street - Girl': { owner: 'o2', voice_id: 'v2' } },
      async (url, o = {}) => { asked.push(new URL(url).pathname.replace(/^\/v1/, '') + (o.body ? ` ${o.body}` : ''));
        return new Response(JSON.stringify(String(url).endsWith('/v1/voices') ? { voices: [{ name: 'Street - Girl', voice_id: 'g' }] } : { voice_id: 'acct1' })); });
    assert.deepEqual(asked, ['/voices', '/voices/add/o1/v1 {"new_name":"Street - Boy"}']); assert.match(lib[0], /added as acct1/);
    // Samples: every voice says its kind's lines in every direction, the tag said first.
    const { sampleVoices } = await import('./narrate_jaunts.mjs');
    const sampleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'samples-'));
    const sent = [];
    const smp = await sampleVoices('k', loadConfig(), { voices: { boy: { voice: 'Street - Boy', kind: 'boy' } },
      directions: [{ label: 'a' }, { label: 'b', tag: '[old-fashioned]', voice_settings: { stability: 1 } }], lines: { boy: ['Hello.', 'Good day.'] } },
      sampleDir, { names: new Map([['street - boy', 'v1']]), fetcher: async (url, o) => { sent.push(JSON.parse(o.body)); return new Response(Buffer.alloc(2000)); } });
    assert.equal(fs.readdirSync(sampleDir).length, 4);
    assert.deepEqual(sent.map(b => b.text), ['Hello.', 'Good day.', '[old-fashioned] Hello.', '[old-fashioned] Good day.']);
    assert.equal(sent[2].voice_settings.stability, 1); assert.equal(sent[0].voice_settings.stability, loadConfig().voice_settings.stability);
    assert.equal(smp.chars, 'Hello.Good day.'.length * 1 + '[old-fashioned] Hello.[old-fashioned] Good day.'.length);
    const samplesFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/narration/samples.json'), 'utf8'));
    for (const v of Object.values(samplesFile.voices)) assert.ok(loadConfig().library[v.voice], `${v.voice} is taken from the library`);
    const { patient } = await import('./narrate_jaunts.mjs');
    let tries = 0;
    const busy = patient(async () => new Response('', { status: ++tries < 3 ? 429 : 200 }), [1, 1, 1]);
    assert.equal((await busy('x')).status, 200); assert.equal(tries, 3, 'a 429 is asked again');
  }
  // The echo: a question said back gently, in the teller's person, then a breath.
  {
    const { echoOf, ECHO_AS } = await import('../renderers/web/js/asks.js');
    assert.equal(echoOf("What's your favourite colour?").replace(/ \w+\.$/, ''), "What's my favourite colour?");
    assert.equal(echoOf('Do your children know you are here?').replace(/ \w+\.$/, ''), 'Do my children know I am here?');
    assert.equal(echoOf('Can you read?').replace(/ \w+\.$/, ''), 'Can I read?');
    assert.equal(echoOf('Who taught you?').replace(/ \w+\.$/, ''), 'Who taught me?');
    assert.match(echoOf('Can you read?'), /\? (?:Oh|Well|Hmm|Ah)\.$/, 'and a breath before the answer');
    assert.equal(echoOf('Can you read?'), echoOf('Can you read?'), 'the same each time (one recording)');
    for (const [q, said] of Object.entries(ECHO_AS)) assert.equal(echoOf(q).replace(/ \w+\.$/, ''), said);
  }
  // Picking: their voice, the hour, the season and where they come from.
  const lib = { lines: [
    { id: 'a', voice: 'maid', kind: 'greet', time: 'morning', text: 'Morning.' },
    { id: 'b', voice: 'maid', kind: 'greet', time: 'evening', text: 'Evening.' },
    { id: 'c', voice: 'maid', kind: 'remark', season: 'winter', text: 'Cold.' },
    { id: 'd', voice: 'maid', kind: 'remark', origin: 'irish', text: 'Mayo.' },
    { id: 'e', voice: 'cook', kind: 'remark', text: 'Soup.' }], people: { p1: 'maid/swedish', p2: 'maid/irish' } };
  const maid = ST.personVoice(lib, 'p1'), irish = ST.personVoice(lib, 'p2');
  assert.deepEqual(maid, { voice: 'maid', origin: 'swedish' }); assert.equal(ST.personVoice(lib, 'nobody'), null);
  assert.deepEqual(ST.linesFor(lib, maid, 'greet', { hour: 8 }).map(l => l.id), ['a']);
  assert.deepEqual(ST.linesFor(lib, maid, 'greet', { hour: 21 }).map(l => l.id), ['b']);
  assert.deepEqual(ST.linesFor(lib, maid, 'remark', { season: 'summer' }).map(l => l.id), [], 'winter talk is not had in summer; Mayo is not hers');
  assert.deepEqual(ST.linesFor(lib, irish, 'remark', { season: 'winter' }).map(l => l.id), ['c', 'd']);
  assert.deepEqual(ST.linesFor(lib, irish, 'remark', { season: 'winter', heard: new Set(['c']) }).map(l => l.id), ['d'], 'what was heard waits');
  // T-3812 round 4: full level passing them on the walk, then level × (1 − (d − near)/(hear − near))^2.5.
  assert.equal(ST.gainAt(0), ST.STREET.level); assert.equal(ST.gainAt(ST.STREET.near_m), ST.STREET.level, 'beside them on the walk');
  assert.ok(ST.gainAt(3) > ST.gainAt(6) && ST.gainAt(6) > ST.gainAt(9));
  assert.equal(ST.gainAt(ST.STREET.hear_m), 0); assert.equal(ST.gainAt(40), 0, 'out of earshot is silent');
  const mid = (ST.STREET.near_m + ST.STREET.hear_m) / 2;
  assert.ok(Math.abs(ST.gainAt(mid) - ST.STREET.level * 0.5 ** ST.STREET.falloff) < 1e-9);
  assert.ok(ST.STREET.level <= 0.6 * 0.8 && ST.STREET.level >= 0.6 * 0.75, 'a fifth to a quarter quieter than round 2 at their side (owner 2026-11-29)');
  assert.ok(ST.gainAt(8) < ST.gainAt(1) / 10, 'from the roadway\'s middle, barely heard');
  // Conversations: parsed in alternating turns, a recorded line's words reuse its recording, two of
  // one voice are two voices, and a conversation is had by the two voices it is written for.
  {
    const src = 'cook remark | The milk has turned.\n## conversations\n### milk cook+maid\nA | The milk has turned.\nB | Again?\nA | Again.\nB | I will run to the dairy.\n'
      + '### stairs maid+maid\nA | My knees.\nB | Mine too.\nA | Every day.\nB | Every single day.\n';
    const { lines, conversations, problems } = B.parseLines(src);
    assert.deepEqual(problems, []);
    assert.equal(conversations.length, 2); assert.equal(conversations[0].turns[0].line, lines[0].id, 'a recorded remark opens the talk, no new recording');
    assert.equal(lines.filter((l) => l.kind === 'talk').length, 7);
    assert.deepEqual(conversations[1].turns.map((t) => lines.find((l) => l.id === t.line).voice), ['maid', 'maid2', 'maid', 'maid2']);
    assert.match(B.parseLines('## c\n### x cook+maid\nA | a\nA | b\nB | c\nA | d\n').problems[0], /alternate/);
    assert.match(B.parseLines('## c\n### x cook+maid\nA | a\nB | b\n').problems[0], /fewer than 4/);
    const lib2 = { lines, conversations, people: { c: 'cook', m: 'maid', m2: 'maid', g: 'gent' } };
    const who = (id) => ({ id, who: ST.personVoice(lib2, id) });
    assert.deepEqual(ST.talksFor(lib2, [who('m'), who('c')]).map((x) => [x.talk.id, x.a]), [['milk', 1]], 'the cook is A whichever stands first');
    assert.deepEqual(ST.talksFor(lib2, [who('m2'), who('m')]).map((x) => [x.talk.id, x.a]), [['stairs', 1]], 'of two maids, the first id is A');
    assert.deepEqual(ST.talksFor(lib2, [who('g'), who('c')]), [], 'nothing written for a gentleman and a cook');
  }
  // T-3553 (1904 accents): a person whose row names a variant answers in that recording where it
  // is made, and in the kind's own voice where it is not.
  {
    const line = { id: 'g', voice: 'maid', kind: 'greet', text: 'Good day.' };
    const k = await textKey(line.text);
    const mkFiles = (withVariant) => ({ 'https://data.test/street/1904.json': { lines: [line], conversations: [], people: { a: 'maid/irish/irish', b: 'maid/french' } },
      'https://media.test/narration/index.json': { version: 1, clips: { [ST.streetKey(k, 'maid')]: { file: 'narration/plain.mp3' },
        ...(withVariant ? { [ST.streetKey(k, 'maid@irish')]: { file: 'narration/irish.mp3' } } : {}) } } });
    for (const [withVariant, who, want] of [[true, 'a', 'irish'], [true, 'b', 'plain'], [false, 'a', 'plain']]) {
      const files = mkFiles(withVariant);
      const fetcher = async (u) => new Response(JSON.stringify(files[String(u)] ?? null), { status: files[String(u)] ? 200 : 404 });
      let el = null;
      const actor = { id: who, personId: who, e: 1, n: 0, actions: {} };
      const ctx = { createMediaElementSource: () => ({ connect() {}, disconnect() {} }), createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }) };
      const t = ST.createStreetTalk({ scene: '1904', base: new URL('https://data.test/street/'), fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
        humans: { actors: [actor], get: () => actor }, visitor: () => ({ e: 0, n: 0 }), speech: () => ({ ctx, bus: 'bus', audible: true }),
        media: () => (el = { src: '', paused: true, addEventListener() {}, play() { return Promise.resolve(); }, pause() {} }), random: () => 0 });
      await t.load(); t.greet(who);
      assert.equal(el.src, `https://media.test/narration/${want}.mp3`, `${who} (${withVariant ? 'accent recorded' : 'no accent recording'})`);
    }
  }
  // T-3553 (the owner, 2026-11-30: "voice answers and stories from everyone"): whom a person's
  // words are recorded as; which stories and answers are recorded in which voice, the most heard
  // first; and a story told aloud paragraph by paragraph while its card is open, only when all of
  // it is recorded in one voice of theirs.
  {
    const street = { people: { a: 'maid/irish/irish', b: 'maid/american', c: 'gent//b', d: 'maid/american' }, own: ['h'] };
    assert.deepEqual(ST.speakersOf(street, 'a'), ['street:maid@irish', 'street:maid']);
    assert.deepEqual(ST.speakersOf(street, 'b'), ['street:maid']);
    assert.deepEqual(ST.speakersOf(street, 'h'), ['h'], 'a person with a voice of their own speaks in it');
    assert.deepEqual(ST.speakersOf(street, 'zz'), [], 'nobody the street talk does not voice');
    assert.equal(ST.sayKey('abc', 'street:maid'), ST.streetKey('abc', 'maid'));
    const lib = {
      tellers: { a: 'maid/f/oirish', b: 'maid/f', c: 'gentleman/m', d: 'maid/f/a70', h: 'cook/f' },
      fallback: { m: 'gentleman', f: 'lady' },
      tales: [{ id: 'sweep', roles: ['maid'], text: ['We sweep.', 'Every day.'] },
        { id: 'young', roles: ['maid'], age: [null, 30], text: ['I am new here.'] },
        { id: 'club', roles: ['gentleman'], text: ['The club.'] }],
      personal: { h: [{ id: 'mine', roles: [], text: ['My own story.'] }] },
      asks: [{ id: 'q', roles: ['maid'], q: 'Work?', a: ['Hard.'], more: [{ q: 'Why?', a: ['Stairs.'] }] }],
      ask_wider: {}, personal_asks: {},
    };
    const got = talesToVoice(lib, street);
    const find = (item, speaker) => got.filter((t) => t.item === item && t.speaker === speaker);
    assert.equal(find('sweep', 'street:maid').length, 2, 'every paragraph, keyed by its own words');
    assert.equal(find('sweep', 'street:maid')[0].tellers, 3, "the kind's voice counts everyone of the kind, accent or not");
    assert.equal(find('sweep', 'street:maid@irish')[0].tellers, 1);
    assert.equal(find('young', 'street:maid')[0].tellers, 2, 'a story is recorded only for those it suits (d is seventy)');
    assert.equal(find('q.more0', 'street:maid')[0].text, 'Stairs.', 'a follow-up answer too');
    // 2026-12-03 ("gently restate the question and then answer"): each answer's question said back, its own clip.
    assert.equal(find('q.q', 'street:maid')[0].text, echoOf('Work?'));
    assert.equal(find('q.more0.q', 'street:maid')[0].text, echoOf('Why?'));
    assert.equal(find('sweep.q', 'street:maid').length, 0, 'a story has no question to say back');
    assert.ok(find('club', 'street:gent@b').length && find('club', 'street:gent').length);
    assert.equal(find('mine', 'h')[0].text, 'My own story.', 'their own stories in their own voice');
    assert.equal(find('sweep', 'h').length, 0, 'a cook is not told the maids\' stories');
    assert.ok(got.every((t, i) => !i || got[i - 1].tellers >= t.tellers), 'the most heard first');
    assert.deepEqual(talesToVoice(lib, street), got, 'stable');
    // T-3553 (Kevin 2026-12-11, "Go for it!"): Tell me your story, voiced as the composer tells
    // it: each segment of a person's own story in their first voice only, so every clip of one
    // story is in one voice (street-talk speak plays a story only whole); `voice: later` is not.
    {
      const life = { ...lib, life: [{ id: 'l-roots', slot: 'roots', text: ['From Cork.'] },
        { id: 'l-work', slot: 'work', text: ['I scrub.'] }, { id: 'l-held', slot: 'hopes', voice: 'later', text: ['Some day.'] }] };
      const said = { a: ['l-roots', 'l-work', 'l-held'], c: ['l-roots'] };
      const all = talesToVoice(life, street, 'first', said);
      const of = (item) => all.filter((t) => t.item === item).map((t) => t.speaker).sort();
      assert.deepEqual(of('l-roots'), ['street:gent@b', 'street:maid@irish'], "in each teller's first voice");
      assert.deepEqual(of('l-work'), ['street:maid@irish']);
      assert.deepEqual(of('l-held'), [], 'a held segment is not voiced');
      assert.deepEqual(talesToVoice(life, street, ['street:gent'], said).filter((t) => t.item.startsWith('l-')).map((t) => t.speaker), ['street:gent'], 'or only in the listed voices');
    }
    // The player tells it.
    const keys = {};
    for (const w of ['We sweep.', 'Every day.', 'I am new here.']) keys[w] = await textKey(w);
    const index = { version: 1, clips: {
      [ST.sayKey(keys['We sweep.'], 'street:maid')]: { file: 'narration/s1.mp3' },
      [ST.sayKey(keys['Every day.'], 'street:maid')]: { file: 'narration/s2.mp3' },
      [ST.sayKey(keys['We sweep.'], 'street:maid@irish')]: { file: 'narration/i1.mp3' } } };
    const files = { 'https://data.test/street/1904.json': { lines: [], conversations: [], ...street }, 'https://media.test/narration/index.json': index };
    const fetcher = async (u) => new Response(JSON.stringify(files[String(u)] ?? null), { status: files[String(u)] ? 200 : 404 });
    class FakeAudio extends EventTarget { constructor() { super(); this.src = ''; this.paused = true; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } }
    let el = null, cardOpen = true;
    const actor = { id: 'a', personId: 'a', e: 1, n: 0, actions: { setTalk() {}, mouth: { say() {}, hush() {} } } };
    const ctx = { createMediaElementSource: () => ({ connect() {}, disconnect() {} }), createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }) };
    const t = ST.createStreetTalk({ scene: '1904', base: new URL('https://data.test/street/'), fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      humans: { actors: [actor], get: () => actor }, visitor: () => ({ e: 0, n: 0 }), speech: () => ({ ctx, bus: 'bus', audible: true }),
      busy: (kind) => kind !== 'tell' && cardOpen, media: () => (el = new FakeAudio()), random: () => 0 });
    assert.equal(await t.speak('a', ['We sweep.', 'Every day.']), true, 'told in the kind\'s voice: the accent has only half of it');
    t.update(0);
    assert.equal(el.src, 'https://media.test/narration/s1.mp3');
    assert.deepEqual(t.state.telling, { person: 'a', paragraph: 0, of: 2 });
    el.dispatchEvent(new Event('ended'));
    t.update(0.3);
    assert.equal(el.src, 'https://media.test/narration/s1.mp3', 'a breath between paragraphs');
    t.update(0.4);
    assert.equal(el.src, 'https://media.test/narration/s2.mp3', 'then the next, with the card still open');
    el.dispatchEvent(new Event('ended'));
    t.update(1);
    assert.equal(t.state.telling, null, 'told through');
    // An answer opens on its question said back where that is recorded in the voice, and goes
    // straight to the answer where it is not (answers recorded before the echo keep playing).
    const lead = 'Do I sweep? Hmm.'; const kl = await textKey(lead);
    assert.equal(await t.speak('a', ['We sweep.', 'Every day.'], { lead }), true, 'an unrecorded echo does not stop the answer');
    assert.deepEqual(t.state.telling, { person: 'a', paragraph: 0, of: 2 }, 'the answer alone');
    t.stop();
    index.clips[ST.sayKey(kl, 'street:maid')] = { file: 'narration/q.mp3' };
    const t2 = ST.createStreetTalk({ scene: '1904', base: new URL('https://data.test/street/'), fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      humans: { actors: [actor], get: () => actor }, visitor: () => ({ e: 0, n: 0 }), speech: () => ({ ctx, bus: 'bus', audible: true }),
      busy: () => false, media: () => (el = new FakeAudio()), random: () => 0 });
    assert.equal(await t2.speak('a', ['We sweep.', 'Every day.'], { lead }), true);
    t2.update(0);
    assert.equal(el.src, 'https://media.test/narration/q.mp3', 'the question said back first');
    assert.deepEqual(t2.state.telling, { person: 'a', paragraph: 0, of: 3 });
    t2.stop(); delete index.clips[ST.sayKey(kl, 'street:maid')];
    assert.equal(await t.speak('a', ['I am new here.']), false, 'words not recorded are not said');
    assert.equal(await t.speak('zz', ['We sweep.']), false, 'nor by anyone the street talk does not voice');
    const pending = t.speak('a', ['We sweep.', 'Every day.']);
    t.stop();
    assert.equal(await pending, false, 'a card closed while its telling loads is not told after');
    assert.equal(t.state.telling, null);
    // Only an explicitly requested 1904 story can fall back to a local voice.
    const utterances = [];
    let cancelled = 0, audible = true;
    const local = { lang: 'en-US', localService: true };
    globalThis.speechSynthesis = { getVoices: () => [{ lang: 'en-US', localService: false }, local],
      speak(u) { utterances.push(u); }, cancel() { cancelled++; } };
    globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    try {
      const tell = ST.createStreetTalk({ scene: '1904', base: new URL('https://data.test/street/'), fetcher,
        location: new URL('https://media.test/narration/index.json'), humans: { get: () => actor },
        speech: () => ({ ctx, bus: 'bus', audible, volume: .5 }), media: () => (el = new FakeAudio()) });
      const full = { readFull: true };
      const wedding = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/reading/1904.json'))).entries
        .filter(e => e.card === 'tales:s04-md-wedding').map(e => e.levels['8-10']);
      assert.equal(wedding.length, 2);
      assert.equal(await tell.speak('a', wedding), false, 'unrecorded answers stay silent');
      assert(await tell.speak('a', wedding, full));
      tell.update(0);
      assert.equal(utterances[0].voice, local);
      assert.equal(utterances[0].volume, .5 * ST.STREET.greet_level);
      utterances[0].onend(); tell.update(1);
      assert.deepEqual(utterances.map(u => u.text), wedding);
      assert(await tell.speak('a', ['We sweep.', 'Every day.'], full));
      tell.update(0);
      assert.equal(cancelled, 1, 'a change of words cancels the old reader');
      utterances[1].onend();
      assert.equal(tell.state.telling.paragraph, 0, 'a late callback cannot advance the new story');
      assert.equal(el.src, 'https://media.test/narration/s1.mp3', 'matching recordings take priority');
      assert(await tell.speak('a', wedding, full)); tell.update(0);
      audible = false; tell.update(0);
      assert.equal(cancelled, 2, 'mute stops the local voice');
      assert.equal(await tell.speak('a', wedding, full), false);
      audible = true;
      const pendingStory = tell.speak('a', wedding, full);
      tell.stop();
      assert.equal(await pendingStory, false, 'closing cancels a pending reader');
      assert.equal(tell.state.telling, null);
    } finally {
      delete globalThis.speechSynthesis;
      delete globalThis.SpeechSynthesisUtterance;
    }
    cardOpen = false;
  }
  // The player. Nobody speaks to the visitor unasked; two people chatting near them talk a
  // conversation through, turn by turn, each from their own place, quieter further off; and a
  // greeting is answered.
  {
    const kg = await textKey('Morning.');
    const lines = [{ id: 'g', voice: 'maid', kind: 'greet', time: 'morning', text: 'Morning.' },
      { id: 'r', voice: 'maid', kind: 'remark', text: 'Cold.' },
      { id: 't1', voice: 'cook', kind: 'talk', text: 'Soup?' }, { id: 't2', voice: 'maid', kind: 'talk', text: 'Soup.' },
      { id: 't3', voice: 'cook', kind: 'talk', text: 'Hot?' }, { id: 't4', voice: 'maid', kind: 'talk', text: 'Hot.' }];
    const lib3 = { lines, conversations: [{ id: 'soup', a: 'cook', b: 'maid', turns: ['t1', 't2', 't3', 't4'].map((line, i) => ({ who: i % 2 ? 'b' : 'a', line })) }],
      people: { m: 'maid', c: 'cook' } };
    const clips = {};
    for (const l of lines) { const k = await textKey(l.text); clips[ST.streetKey(k, l.voice)] = { text_sha256: k, file: `narration/${l.id}.mp3` }; }
    const files = { 'https://data.test/street/1904.json': lib3, 'https://media.test/narration/index.json': { version: 1, clips } };
    const fetcher = async (u) => new Response(JSON.stringify(files[String(u)] ?? null), { status: files[String(u)] ? 200 : 404 });
    class FakeAudio extends EventTarget { constructor() { super(); this.src = ''; this.paused = true; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } }
    let el = null, audible = true, busy = false, captions = [], voiced = [], chats = [];
    const mk = (id, e) => ({ id, personId: id, e, n: 0, talk: [], said: [],
      actions: { setTalk(on) { this.owner.talk.push(on); }, mouth: { say: () => {}, hush: () => {} } } });
    const m = mk('m', 4), c = mk('c', 5); m.actions.owner = m; c.actions.owner = c;
    const gain = { gain: { value: 1 }, connect() {}, disconnect() {} };
    const pan = { connect() {}, disconnect() {}, positionX: { value: 0 }, positionY: { value: 0 }, positionZ: { value: 0 } };
    const ctx = { createMediaElementSource: () => ({ connect() {}, disconnect() {} }), createGain: () => gain, createPanner: () => pan };
    const at = { e: 0, n: 0 };
    const t = ST.createStreetTalk({ scene: '1904', base: new URL('https://data.test/street/'), fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      humans: { actors: [m, c], get: (id) => ({ m, c })[id] ?? null }, days: { chats: () => chats, voiceChat: (id, s) => voiced.push([id, s]) },
      visitor: () => at, hour: () => 8, season: () => 'summer',
      speech: () => ({ ctx, bus: 'bus', audible }), busy: () => busy, media: () => (el = new FakeAudio()), random: () => 0, onCaption: (x) => captions.push(x.text) });
    await t.load();
    c.e = 12;
    for (let i = 0; i < 40; i++) t.update(1);
    assert.equal(t.state.said, 0, 'nobody near speaks to the visitor unasked, nor alone');
    c.e = 5; chats = [{ id: 7, members: [m, c], since: 0 }];
    t.update(3);
    assert.deepEqual(t.state.talk, { chat: 7, id: 'soup', turn: 0, of: 4 }, 'two chatting take up a conversation for their voices');
    assert.ok(voiced[0][0] === 7 && voiced[0][1] > 0, 'and the day keeps them at it');
    t.update(0.1);
    assert.equal(el.src, 'https://media.test/narration/t1.mp3', 'the cook (A) begins');
    assert.equal(pan.positionX.value, 5, 'from where the cook stands');
    const near = gain.gain.value;
    assert.ok(Math.abs(near - ST.gainAt(5)) < 1e-9, 'as loud as the street\'s sounds are at 5 m');
    await Promise.resolve(); assert.deepEqual(captions, ['Soup?'], 'near enough: the words are shown');
    for (const want of ['t2', 't3', 't4']) {
      el.dispatchEvent(new Event('ended')); assert.equal(t.state.speaking, null);
      t.update(1); assert.equal(el.src, `https://media.test/narration/${want}.mp3`, `then ${want}, turn about`);
    }
    assert.equal(pan.positionX.value, 4, 'the maid answers from where she stands');
    at.e = -12; t.update(0.1); assert.ok(gain.gain.value < near, 'stepping away, the talk grows quieter');
    el.dispatchEvent(new Event('ended'));
    assert.equal(t.state.talk, null, 'the conversation is over');
    assert.deepEqual(voiced.at(-1), [7, null], 'and the day lets them part');
    t.update(3); assert.equal(t.state.talk, null, 'the same chat is not talked over twice');
    assert.deepEqual(m.talk.filter(Boolean).length, 2); assert.deepEqual(c.talk.filter(Boolean).length, 2);
    busy = true; chats = [{ id: 8, members: [m, c], since: 0 }]; t.update(3); assert.equal(t.state.talk, null, 'nobody talks over a jaunt\'s voice'); busy = false;
    // Two standing together out of doors, with no chat of the day's, are talking too.
    chats = []; at.e = 0;
    const m2 = mk('m', 4), c2 = mk('c', 5); m2.actions.owner = m2; c2.actions.owner = c2;
    t.dispose(); const el1 = el;
    const t2 = ST.createStreetTalk({ scene: '1904', base: new URL('https://data.test/street/'), fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      humans: { actors: [m2, c2], get: (id) => ({ m: m2, c: c2 })[id] ?? null }, visitor: () => at, hour: () => 8,
      speech: () => ({ ctx, bus: 'bus', audible: true }), media: () => (el = new FakeAudio()), random: () => 0 });
    await t2.load(); t2.update(3);
    assert.equal(t2.state.talk?.id, 'soup', 'two standing side by side talk it over'); t2.update(1);
    assert.equal(el.src, 'https://media.test/narration/t1.mp3');
    el.dispatchEvent(new Event('ended')); c2.e = 9; t2.update(1);
    assert.equal(t2.state.talk, null, 'and stop when one walks off');
    // With the day there (the owner, 2026-11-28: "standing together and chatting and not
    // walking around aimlessly"): the two are stood still to talk first, or not voiced.
    const m3 = mk('m', 4), c3 = mk('c', 5); m3.actions.owner = m3; c3.actions.owner = c3;
    const ups = [], voiced3 = []; let upId = null;
    t2.dispose();
    const t3 = ST.createStreetTalk({ scene: '1904', base: new URL('https://data.test/street/'), fetcher, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
      humans: { actors: [m3, c3], get: (id) => ({ m: m3, c: c3 })[id] ?? null }, visitor: () => at, hour: () => 8,
      days: { chats: () => [], pairUp: (a, b, sec) => { ups.push([a, b, sec]); return upId; }, voiceChat: (id, sec) => voiced3.push([id, sec]) },
      speech: () => ({ ctx, bus: 'bus', audible: true }), media: () => (el = new FakeAudio()), random: () => 0 });
    await t3.load(); t3.update(3);
    assert.equal(t3.state.talk, null, 'two the day cannot stand still to talk are not voiced');
    assert.ok(ups.length === 1 && ups[0][2] > 0, 'it was asked to stand them still for the talk');
    upId = 21; t3.update(400);
    assert.equal(t3.state.talk?.chat, 21, 'stood still, they talk it over as a chat of the day\'s');
    assert.equal(voiced3.length, 0, 'held already for the whole conversation');
    t3.update(1); assert.equal(el.src, 'https://media.test/narration/t1.mp3');
    c3.path = { arrived: false }; t3.update(0.1);
    assert.equal(t3.state.talk, null, 'the moment one sets off walking, the conversation stops');
    assert.deepEqual(voiced3.at(-1), [21, null], 'and the day lets them go');
    c3.path = null; t3.update(3);
    assert.equal(t3.state.talk, null, 'the two are not taken up again straight away');
    t3.dispose();
    at.e = 0;
    audible = false; assert.equal(t.greet('m'), false, 'with Narration off nobody answers aloud'); audible = true;
    assert.equal(t.greet('m'), true, 'a greeting is answered');
    assert.equal(el1.src, 'https://media.test/narration/g.mp3');
    // Kevin 2026-12-07 (Greet on Charles Nelson said nothing): someone with a voice of their own
    // greets in it, with their kind's greetings, even where the actor their day registered is not
    // the figure greeted (a coachman drawn by his team); a greeting the visitor asked for is asked
    // of busy() as 'greet' (main.js answers it beside an open card).
    {
      const own = { ...lib3, own: ['o'], own_greet: { o: 'maid' } };
      const ownClips = { ...clips, [ST.sayKey(kg, 'o')]: { text_sha256: kg, file: 'narration/g-o.mp3' } };
      const files2 = { 'https://data.test/street/1904.json': own, 'https://media.test/narration/index.json': { version: 1, clips: ownClips } };
      const fetch2 = async (u) => new Response(JSON.stringify(files2[String(u)] ?? null), { status: files2[String(u)] ? 200 : 404 });
      const hidden = { ...mk('o', 2), root: { visible: false } }, drawn = { ...mk('anon', 2), root: { visible: true } };
      hidden.actions.owner = hidden; drawn.actions.owner = drawn;
      const asked = []; let el4 = null;
      const t4 = ST.createStreetTalk({ scene: '1904', base: new URL('https://data.test/street/'), fetcher: fetch2, location: Promise.resolve(new URL('https://media.test/narration/index.json')),
        humans: { actors: [hidden], get: (id) => (id === 'o' ? hidden : null) }, visitor: () => at, hour: () => 8,
        speech: () => ({ ctx, bus: 'bus', audible: true }), busy: (kind) => { asked.push(kind); return kind !== 'greet'; },
        media: () => (el4 = new FakeAudio()), random: () => 0 });
      await t4.load();
      assert.equal(t4.greet('o'), false, 'the hidden actor of their day does not answer');
      assert.equal(t4.greet('o', drawn), true, 'the figure greeted answers, beside a card (busy for anything but a greeting)');
      assert.equal(el4.src, 'https://media.test/narration/g-o.mp3', 'in their own voice, not the maid\'s');
      assert.ok(asked.includes('greet'));
      t4.update(0.1); assert.notEqual(t4.state.speaking, null, 'and is not hushed by the card while saying it');
      chats = []; t4.update(5); assert.equal(t4.state.talk, null);
      t4.dispose();
    }
  }
}

// ---- trims (the owner, 2026-11-30: the battle ends before the Wau-Bun sentence) ---------------
{
  // A 64 kbit/s, 44.1 kHz mono MPEG-1 Layer III frame is 208 or 209 bytes and 1152 samples.
  const frame = (pad, fill) => { const f = Buffer.alloc(208 + pad, fill); f[0] = 0xff; f[1] = 0xfb; f[2] = 0x50 | (pad << 1); f[3] = 0xc4; return f; };
  const info = frame(0, 0); info.write('Info', 4 + 17, 'latin1');
  const id3 = Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 5, 1, 2, 3, 4, 5]);
  const frames = Array.from({ length: 100 }, (_, i) => frame(i % 2, i + 1));
  const whole = Buffer.concat([id3, info, ...frames]);
  const cut = cutMp3(whole, 1.0);
  const keep = Math.ceil(1.0 * 44100 / 1152);
  assert.equal(cut.length, frames.slice(0, keep).reduce((n, f) => n + f.length, 0), 'cut on whole frames, the tag and the Info frame dropped');
  assert.equal(cut[3], 0xc4); assert.equal(cut[4], 1, 'the first audio frame leads');
  assert.throws(() => cutMp3(whole, 10), /shorter/, 'a cut past the end is refused');
  assert.throws(() => cutMp3(Buffer.from('not an mp3 at all'), 1), /not an MPEG-1/);

  const trims = loadTrims();
  for (const [k, t] of trims) {
    const [jid] = k.split('/');
    const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/jaunts', `${jid}.json`), 'utf8'));
    const side = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sidecars', doc.scene, 'jaunts', `${jid}.json`), 'utf8'));
    const s = narrationScripts(side).find(s => `${s.part}:${s.id}` === t.part);
    assert.ok(s, `${k}: the trimmed script exists`);
    assert.notEqual(sha(s.text), t.from_text_sha256, `${k}: a trim stands for new words, not the old ones`);
  }
  for (const id of ['battle-of-fort-dearborn', 'battle-of-fort-dearborn-grades-3-5', 'battle-of-fort-dearborn-grades-9-10', 'battle-of-fort-dearborn-grades-11-12', 'battle-of-fort-dearborn-adults']) {
    const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sidecars/1812/jaunts', `${id}.json`), 'utf8'));
    assert.ok(!/Wau-Bun|Heald 'grave injustice'|unfair to Captain Heald/.test(doc.endings.map(e => e.text).join(' ')),
      `${id}: the closing ends on the story, before the Wau-Bun sentence (the owner, 2026-11-30)`);
  }

  // A listed script is cut from its source clip, never voiced; no source, no spend.
  const config = { version: 1, model_id: 'm', output_format: 'mp3_44100_64', voice_settings: {}, narrators: { essayist: { voice: 'AAAAAAAAAAAAAAAAAAAA' } }, voices: {}, jaunts: [] };
  const v = voiceFor(config, NARRATOR, null, 'essayist');
  const oldWords = 'Old words. And a last line.', newWords = 'Old words.';
  const script = { part: 'ending', id: 'e', speaker: NARRATOR, text: newWords, jaunt: 'j', scene: '1812', text_sha256: sha(newWords),
    spoken: newWords, spoken_sha256: sha(newWords), directed: false, narrator: 'essayist', key: clipKey(sha(newWords), NARRATOR, 'essayist') };
  const map = new Map([['j/ending:e', { jaunt: 'j', part: 'ending:e', from_text_sha256: sha(oldWords), end_s: 1 }]]);
  const none = plan([script], config, { version: 1, clips: {} }, null, map);
  assert.deepEqual([none.todo.length, none.trim.length, none.chars], [0, 0, 0], 'no source clip: skipped, nothing voiced');
  assert.match(none.skipped[0].reason, /source clip/);
  const source = { text_sha256: sha(oldWords), file: 'narration/old.mp3', bytes: whole.length, sha256: sha(whole), settings_sha256: v.settings_sha256,
    voice_id: 'AAAAAAAAAAAAAAAAAAAA', voice: 'AAAAAAAAAAAAAAAAAAAA', model_id: 'm', output_format: 'mp3_44100_64', speaker: NARRATOR, narrator: 'essayist', generated: 'then' };
  const index = { version: 1, clips: { [clipKey(sha(oldWords), NARRATOR, 'essayist')]: source } };
  const p = plan([script], config, index, null, map);
  assert.deepEqual([p.todo.length, p.trim.length, p.chars], [0, 1, 0], 'a source clip: one trim, no characters');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'trim-'));
  const served = async url => ({ ok: String(url).endsWith('narration/old.mp3'), status: 200, arrayBuffer: async () => whole });
  const { index: next, made } = await trimClips(p.trim, index, out, { fetcher: served, base: 'https://media.test/', now: () => 'now' });
  const clip = next.clips[script.key];
  assert.equal(made.length, 1); assert.equal(clip.text_sha256, sha(newWords)); assert.equal(clip.trimmed_from, 'narration/old.mp3');
  assert.equal(clip.bytes, fs.readFileSync(path.join(out, clip.file)).length);
  assert.equal(clipFor(next, sha(newWords), NARRATOR, 'essayist'), clip, 'the app finds the cut clip by the new words');
  assert.deepEqual(plan([script], config, next, null, map).trim, [], 'once made, it is current');
  fs.rmSync(out, { recursive: true, force: true });
}

// ---- the owner, 2026-12-07: figures said as an American of the time said them ---------------
{
  const cases = [
    ['This is 1800 Prairie, the house.', 'This is eighteen hundred Prairie, the house.'],
    ['since 1 December 1887.', 'since December first, eighteen eighty-seven.'],
    ['On December 16, 1904, she', 'On December sixteenth, nineteen oh four, she'],
    ['in the 1880s', 'in the eighteen eighties'],
    ['[short pause] 16 August, morning,', '[short pause] August sixteenth, morning,'],
    ['225 East Eighteenth Street', 'two twenty-five East Eighteenth Street'],
    ['at No. 137 stands', 'at number one thirty-seven stands'],
    ['2115 Prairie and 1801 Prairie', 'twenty-one fifteen Prairie and eighteen oh one Prairie'],
    ['the 19th of May', 'the nineteenth of May'],
    ['In 1900 Martha', 'In nineteen hundred Martha'],
    // Counts, money, clock times and tags are left as written.
    ['about 1500 men came', 'about 1500 men came'],
    ['$10,000 a month and 17,450 buildings', '$10,000 a month and 17,450 buildings'],
    ['11:20 at night', '11:20 at night'],
    ['[measured] 130 feet high', '[measured] 130 feet high'],
  ];
  for (const [text, want] of cases) assert.equal(speakNumbers(text), want, text);
  assert.equal(paired(1904), 'nineteen oh four'); assert.equal(paired(2007), 'two thousand seven'); assert.equal(ordinal(22), 'twenty-second');
  assert.ok(misreadNumbers('at 1800 Prairie') && misreadNumbers('on 1 December') && !misreadNumbers('in 1833 and December 16, 1904'));
  assert.ok(sameWords(speakNumbers('[warmly] At 1800 Prairie'), '[warmly] At 1800 Prairie') === false, 'the voice is sent words, not figures');
  // A clip voiced from the figures stays current until voices.json asks for it again.
  const config = { ...loadConfig(), narrators: { essayist: { voice: 'AAAAAAAAAAAAAAAAAAAA', label: 'Cultivated Essayist' }, storyteller: { voice: null, label: 'Midwestern Storyteller' } } };
  const text = 'Welcome to 1800 Prairie, since 1 December 1887.', k = sha(text);
  const s = { part: 'opening', id: 'opening', speaker: NARRATOR, narrator: 'essayist', jaunt: 'j', text, text_sha256: k, key: clipKey(k, NARRATOR, 'essayist'), ...said(text) };
  assert.equal(s.spoken, 'Welcome to eighteen hundred Prairie, since December first, eighteen eighty-seven.');
  const v = voiceFor(config, NARRATOR, null, 'essayist');
  const index = { version: 1, clips: { [s.key]: { text_sha256: k, settings_sha256: v.settings_sha256, spoken_sha256: s.spoken_plain_sha256 } } };
  assert.deepEqual(plan([s], config, index).todo, [], 'a clip voiced from the figures is not re-voiced unasked');
  assert.equal(plan([s], { ...config, respeak_numbers: true }, index).todo.length, 1, 'respeak_numbers: true voices it again');
  assert.equal(plan([s], { ...config, respeak_numbers: 'misread' }, index).todo.length, 1, 'and "misread" takes this one');
  assert.equal(plan([s], { ...config, respeak_numbers: ['other'] }, index).todo.length, 0, 'a list names the jaunts');
  assert.ok(respeaks({ misread: true, jaunts: ['j'] }, s) && !respeaks({ misread: true, jaunts: ['x'] }, s));
  const fresh = plan([s], config, { version: 1, clips: {} }).todo[0];
  assert.equal(fresh.spoken, s.spoken, 'a new clip is voiced with its figures written as said');
  const re = { ...index, clips: { [s.key]: { ...index.clips[s.key], spoken_sha256: s.spoken_sha256 } } };
  assert.deepEqual(plan([s], { ...config, respeak_numbers: true }, re).todo, [], 'once said right, it is current');
}
{
  // The owner, 2026-12-07: Ouilmette is said the French way. say.json respells it for the voice
  // only, and a line it changes is voiced again without asking (its plain performance changed).
  assert.equal(SAY.Ouilmette, 'Wilmette');
  assert.equal(pronounce("[warmly] Antoine Ouilmette's cabin; the Ouilmettes came in 1790."), "[warmly] Antoine Wilmette's cabin; the Wilmettes came in 1790.");
  assert.equal(pronounce('Ouilmettesque'), 'Ouilmettesque', 'whole words only');
  const config = { ...loadConfig(), narrators: { essayist: { voice: 'AAAAAAAAAAAAAAAAAAAA', label: 'Cultivated Essayist' } } };
  const text = 'Antoine Ouilmette kept the house north of the river.', k = sha(text);
  const s = { part: 'opening', id: 'opening', speaker: NARRATOR, narrator: 'essayist', jaunt: 'j', text, text_sha256: k, key: clipKey(k, NARRATOR, 'essayist'), ...said(text) };
  const v = voiceFor(config, NARRATOR, null, 'essayist');
  const old = { version: 1, clips: { [s.key]: { text_sha256: k, settings_sha256: v.settings_sha256, spoken_sha256: sha(text) } } };
  assert.equal(plan([s], config, old).todo.length, 1, 'a clip that said oily-met is voiced again');
  assert.ok(Object.keys(SAY).every(name => /^[A-Z][\w' -]+$/.test(name)), 'say.json keys are names');
}

{
  // The narration workflow checks out only what the voicer needs (sparse). Everything
  // narrate_jaunts.mjs imports, however deep, must be in that list, or every run on dev fails
  // at its first import (2026-12-07: street-talk.js began importing sound-walls.js, T-4037).
  const flow = fs.readFileSync(path.join(ROOT, '../../.github/workflows/chicago-4d-narration.yml'), 'utf8');
  const sparse = new Set([...flow.matchAll(/^\s+\/chicago\/4d\/(\S+)$/gm)].map(m => m[1]));
  const seen = new Set();
  const walk = file => {
    if (seen.has(file)) return; seen.add(file);
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const m of src.matchAll(/^\s*(?:import|export)[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/gm)) walk(path.posix.normalize(path.posix.join(path.posix.dirname(file), m[1] ?? m[2])));
  };
  walk('tools/narrate_jaunts.mjs');
  const covered = f => sparse.has(f) || [...sparse].some(d => d.endsWith('/') && f.startsWith(d));
  const missing = [...seen].filter(f => !covered(f));
  assert.deepEqual(missing, [], `chicago-4d-narration.yml sparse-checkout lacks ${missing.join(', ')}`);
}

console.log('NARRATION PASS — one script for app and voicer, keyed by its words; only changed words or voices are voiced; the index only grows; the player follows, queues, ducks and stops on mute, and says who is speaking and how loud');
