#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// node tools/encounter_coverage.mjs [--pack index.json] [--reach rows.json] [--batch script.json]
// --complete requires all reusable takes in the exercised branches and implies --check.
// --check requires all four opening times, delivery cues and at least one ordinary answer
// per speaker. --greetings limits it to first meetings. --reach lists missing short takes
// by default. --all includes packaged takes. --common limits the list to reusable lines.
// --batch appends missing reusable lines to --script (defaults to encounter_voices.json).
// Use a full source checkout. No rendering or network access.
// Reach counts distinct scene/speaker pairs in the exercised branches. It does not
// predict visit frequency, count the entire moving crowd or prove audible playback.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { personModel } from '../renderers/web/js/person-card.js';
import { lifeFacts } from '../renderers/web/js/life-story.js';
import { dialogueTurn } from '../renderers/web/js/encounter-dialogue.js';
import { STREETS, TRADES } from '../renderers/web/js/encounter-repertoire.js';
import { fairVisit } from '../renderers/web/js/encounter-fairs.js';
import { speakerContext } from '../renderers/web/js/encounter.js';
import { hash } from '../renderers/web/js/tales.js';
import { encounterVoice, packClip } from '../renderers/web/js/encounter-voices.js';
import { personVoice, ownGreeter } from '../renderers/web/js/street-talk.js';
import { fairUshers1933 } from '../renderers/web/js/fair-ushers-1933.js';
import { fairVendors1933 } from '../renderers/web/js/fair-vendors-1933.js';

const root = path.resolve(import.meta.dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.resolve(root, file), 'utf8'));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
const scenes = ['1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933'];
const hasTales = scene => ['1812', '1835', '1871', '1904'].includes(scene);
const common = new Set(['chat', 'thanks', 'help', 'local']);
const cues = ['talk', 'whisper', 'shout', 'yell'];
const details = new Set(TRADES.map(row => row[2]));
const hours = [10.5, 14, 20, null];

// The directory points to six different folders in 1835. Include the youngest
// children with a stated age even though they have no teller row of their own.
function cards(scene, lib) {
  const out = new Map(), files = new Map();
  if (!lib) return out;
  const dir = read('data/sidecars/' + scene + '/people.json');
  const folder = dir.residents_root ?? 'data/residents';
  const own = scene === '1812' ? read(folder + '/own_words.json').words : {};
  for (const row of dir.people) {
    if (!row.file || (row.present === 'absent' && !lib.tellers[row.id])) continue;
    if (!files.has(row.file)) files.set(row.file, read(folder + '/' + row.file));
    const household = files.get(row.file);
    const person = household.persons?.find(p => p.id === row.id);
    if (!person) continue;
    const model = personModel({ person, sceneYear: scene, row, household, ownWords: own[row.id] });
    const age = lifeFacts(model).age;
    if (lib.tellers[row.id] || (age != null && age < 5)) out.set(row.id, model);
  }
  for (const id of Object.keys(lib.tellers)) assert(out.has(id), 'Missing card ' + scene + '/' + id);
  return out;
}
function sample(scene) {
  const ids = ['m', 'f', 'mc', 'fc'].flatMap(kind => [1, 2, 3, 4].map(n => 'extra:' + kind + ':visitor-' + n));
  if (scene === '1893') ids.push('extra:m:fair1893-chair-attendant-2', 'extra:m:fair1893-guard-1.1.1', 'extra:m:fair1893-chair-rider-2');
  if (scene === '1893_downtown') ids.push('extra:m:downtown-car-1', 'extra:f:downtown-car-2');
  if (scene === '1933') for (const row of [...fairUshers1933, ...fairVendors1933]) ids.push('extra:' + row.sex + ':fair1933-' + row.id);
  return ids;
}

// In tests the index can be projected in memory. The CLI always reads the
// selected on-disk pack and verifies the existence of matched audio files.
export function audit(args, pack, packURL) {
  assert(!(args.complete && args.greetings), '--complete must exercise the whole survey');
  const check = args.check || args.complete, greetings = args.greetings;
  const totals = {}, takes = new Map(), gaps = [];
  function observe(scene, profile, turn, tag, eligible, seen) {
    const { delivery, emotion } = turn;
    let complete = !!turn.lines.length;
    for (const line of turn.lines) {
      const text = line.trim();
      if (!text || text.length > 180) { complete = false; continue; }
      const key = JSON.stringify([profile, delivery, emotion, text]);
      let item = takes.get(key);
      if (!item) {
        const clip = packClip(pack, packURL, text, { profile, delivery, emotion });
        if (check && clip && packURL.protocol === 'file:') assert(fs.statSync(new URL(clip.url)).size > 0, clip.file);
        item = { profile, delivery, emotion, text, reach: 0, scenes: {}, intents: [], byIntent: {}, eligible: false, packed: !!clip };
        takes.set(key, item);
      }
      if (!seen.has(key)) {
        item.reach++;
        item.scenes[scene] = (item.scenes[scene] ?? 0) + 1;
        seen.add(key);
      }
      if (!item.intents.includes(tag)) item.intents.push(tag);
      const tagged = tag + key;
      if (!seen.has(tagged)) {
        item.byIntent[tag] = (item.byIntent[tag] ?? 0) + 1;
        seen.add(tagged);
      }
      item.eligible ||= eligible;
      complete &&= item.packed;
    }
    return complete;
  }

  for (const scene of scenes) {
    const lib = hasTales(scene) ? read('data/tales/' + scene + '.json') : null;
    const street = lib || scene === '1893_downtown' ? read('data/narration/street/' + scene + '.json') : null;
    const date = read('data/scenes/' + scene + '.json').target_date;
    const models = cards(scene, lib);
    // Real appearance ids matter when a person shares a rig with another
    // age group. The roster alone cannot exercise the costume fallback.
    const placed = new Map(), dir = 'data/humans/instances/' + scene;
    if (lib) {
      for (const row of read('data/humans/inside_' + scene + '.json').people)
        placed.set(row.person, { instance: { appearance: { asset_id: row.asset_id } } });
      for (const name of read(dir + '/index.json').instances) {
        const instance = read(dir + '/' + name + '.json');
        if (instance.person_id) placed.set(instance.person_id, { instance });
      }
    }
    const ids = new Set([...models.keys(), ...Object.keys(street?.people ?? {}), ...street?.own ?? []]);
    const stats = totals[scene] = { tellers: Object.keys(lib?.tellers ?? {}).length, cards: models.size, roster: ids.size,
      infants: 0, samples: 0, profiles: {}, openings: 0, cues: 0, common: 0, byIntent: {} };
    const witnesses = [], objects = new Map();
    for (const id of sample(scene)) ids.add(id);
    stats.samples = ids.size - stats.roster;
    for (const personId of ids) {
      const model = models.get(personId);
      const actor = placed.get(personId);
      const who = speakerContext({ thing: { personId, actor }, scene, date, hour: hours[0], lib, model });
      const voice = (personVoice(street, personId) ?? ownGreeter(street, personId))?.voice;
      const casting = encounterVoice(personId, { ...who, voice, actor });
      const { profile } = casting;
      stats.profiles[profile] = (stats.profiles[profile] ?? 0) + 1;
      const seen = new Set(), covered = new Set();
      let opened = true, allCues = true;
      function take(turn, tag = turn.intent, eligible = true) {
        // Mirror the guard in street-talk.js. A declined line never counts.
        const allowed = !casting.toddler || (who.child && turn.lines.every(t => t.length <= 48));
        if (args.complete && eligible && !allowed) gaps.push(scene + '/' + personId + ' blocked ' + tag);
        const hit = allowed && observe(scene, profile, turn, tag, eligible, seen);
        if (tag === 'opening' || tag === 'fire') opened &&= hit;
        if (cues.includes(tag)) allCues &&= hit;
        if (hit && common.has(tag)) covered.add(tag);
        return turn;
      }
      const ask = (question, after, props) => dialogueTurn(props ? { ...who, ...props } : who, after?.state, question);
      const first = take(ask('greet'), 'opening');
      if (who.age != null && who.age < 2) {
        stats.infants++;
        assert(first.young && profile.startsWith('c') && first.text === 'Ah!', scene + '/' + personId);
      }
      for (const hour of hours.slice(1)) take(ask('greet', null, { hour }), 'opening');
      if (scene === '1871') take(ask('greet', null, { fire: true }), 'fire');
      stats.openings += +opened;
      if (!opened) gaps.push(scene + '/' + personId + ' opening');
      if (greetings) continue;
      for (const cue of [...cues, ...common]) {
        const reply = take(ask(cue, first));
        assert.equal(reply.intent, cue, scene + '/' + personId + ' ' + cue);
        if (cues.includes(cue)) assert.equal(reply.delivery, cue);
      }
      stats.cues += +allCues;
      if (!allCues) gaps.push(scene + '/' + personId + ' delivery cue');
      for (const intent of covered) stats.byIntent[intent] = (stats.byIntent[intent] ?? 0) + 1;
      stats.common += +(covered.size > 0);
      if (!covered.size) gaps.push(scene + '/' + personId + ' common reply');
      if (!args.complete && !args.batch && !args.reach) continue;
      for (const cue of ['no', 'Can you fetch me water?']) {
        take(ask(cue, first, { orders: [] }));
      }
      for (const cue of ['Are you afraid?', 'Are you sad?', 'Are you angry?', 'Are you happy?', 'Can you laugh?']) {
        take(ask(cue, first), 'mood');
      }
      let next = first;
      for (let i = 0; i < 3; i++) next = take(ask('greet', next), 'revisit');
      next = first;
      for (let i = 0; i < 3; i++) next = take(ask('?', next), 'unknown');
      take(ask('guide', first), 'no-route');
      take(ask('collect', first), 'early');
      const streetText = STREETS[scene], fair = fairVisit(scene, personId, date, who.child);
      const reusable = t => first.young || details.has(t.text) || streetText.stories.includes(t.text)
        || t.text === streetText.child || t.text === fair?.job?.story || t.text === fair?.job?.work;
      const story = ask('story', first);
      take(story, 'story', reusable(story));
      next = story;
      while (next.state.next) {
        next = ask('more', next);
        take(next, 'more', reusable(next));
      }
      if (fair) for (const row of fair.asks) {
        const question = take(ask('ask:' + row.id, first), 'fair');
        for (const choice of question.choices.filter(c => c.id.startsWith('follow:'))) take(ask(choice.id, question), 'fair');
      }
      take(ask('collect', story), 'early');
      const hint = take(ask('help', story));
      const gift = take(ask('collect', hint));
      if (!gift.young) {
        witnesses.push({ personId, profile });
        if (!objects.has(gift.state.mark)) objects.set(gift.state.mark, { item: gift.item, from: new Set() });
        objects.get(gift.state.mark).from.add(personId);
        take(ask('greet', hint), 'clued');
        take(ask('greet', gift), 'carrying');
        take(ask('collect', gift), 'repeat');
        take(ask('help', gift), 'show');
        const errand = { id: personId, state: gift.state, clue: gift.clue, item: gift.item, witness: { id: 'another' } };
        take(ask('help', gift, { errand }), 'witnessed');
        take(ask('help', gift, { errand: { ...errand, complete: true } }), 'returned');
        take(ask('greet', gift, { errand }), 'rejoin');
        take(ask('greet', gift, { errand: { ...errand, complete: true } }), 'completed');
        // An available order is a scenario, not evidence that this particular person has the job.
        take(ask('Fetch water', first, { orders: [{ id: 'activity:water', label: 'Fetch water' }] }), 'order');
      }
      for (const input of ['work','family','home','roots','name','age','household']) {
        const reply = ask(input, first);
        take(reply, input, (input === 'work' && reusable(reply)) || reply.gesture === 'refuse'
          || reply.text === 'Me!' || reply.text === 'Just someone passing through. What can I do for you?');
      }
      if (scene === '1871') for (const input of ['story','chat','local']) take(ask(input, first, { fire: true }), 'fire-' + input);
    }
    // As in encounter.js exchange(), the second speaker reads the object's
    // actual reply. Only marks obtainable from someone else in this scene fit.
    for (const witness of witnesses) {
      const seen = new Set();
      for (const { item, from } of objects.values()) {
        if (from.size === 1 && from.has(witness.personId)) continue;
        observe(scene, witness.profile, { lines: [item.reply], delivery: 'talk', emotion: 'concentration' }, 'witness', true, seen);
      }
    }

  }
  const weights = { opening: 6, order: 2, request: 1, help: 4, collect: 3, chat: 4, local: 3, thanks: 2, mood: .45,
    revisit: 1.5, show: .7, rejoin: .3, completed: .3, returned: 1.5, witnessed: .3, repeat: .1, early: .15, decline: .15,
    unknown: .1, witness: .4, carrying: .3, 'no-route': .1, clued: .4 };
  const ranked = [...takes.values()].filter(t => (!t.packed || args.all) && (!args.common || t.eligible));
  for (const item of ranked) {
    const weight = Math.max(...item.intents.map(name => weights[name] ?? 1));
    const sceneReach = Object.entries(item.scenes).reduce((n, [s, count]) => n + count / (totals[s].roster + totals[s].samples), 0);
    item.priority = item.eligible ? +(weight * (sceneReach + item.reach / 2000)).toFixed(5) : 0;
  }
  ranked.sort((a, b) => b.priority - a.priority || b.reach - a.reach || a.text.localeCompare(b.text, 'en'));
  if (args.reach) write(args.reach, ranked);
  const missing = ranked.filter(t => t.eligible && !t.packed);
  for (const [scene, stat] of Object.entries(totals)) {
    const count = stat.roster + stat.samples;
    const absent = missing.filter(t => t.scenes[scene]);
    console.log(scene + ' • ' + count + ' speakers (' + stat.tellers + ' tellers, ' + stat.infants
      + ' infants, ' + stat.samples + ' samples). All first meetings ' + stat.openings
      + (greetings ? '' : ', all cues ' + stat.cues + ', ordinary replies ' + stat.common + ' ' + JSON.stringify(stat.byIntent))
      + ', missing reusable takes ' + absent.length);
    if (check) for (const t of absent.slice(0, 2)) console.log('  ', t.profile, t.delivery, t.emotion, t.text);
  }
  console.log('Missing reusable takes in the sampled branches', missing.length);
  if (args.batch) {
    const script = read(args.script ? path.resolve(args.script) : 'tools/encounter_voices.json');
    const directions = { talk: 'Conversational', whisper: 'Very soft, close whisper',
      shout: 'Strong, projecting across the street', yell: 'Loud and urgent' };
    const moods = { neutral: 'matter of fact', concentration: 'thoughtful', smile: 'warm and pleased',
      laugh: 'amused', mad: 'cross', scared: 'frightened', indifferent: 'reserved', surprise: 'surprised', sad: 'sad' };
    const next = new Map(), ids = new Set(script.lines.map(l => l.id));
    for (const { profile, delivery, emotion, text } of missing) {
      if (script.lines.some(l => l.text === text && l.delivery === delivery && (!l.emotion || l.emotion === emotion)
        && (!l.profiles || l.profiles.includes(profile)))) continue;
      const key = JSON.stringify([delivery, emotion, text]);
      if (!next.has(key)) {
        const id = 'common-' + hash(key).toString(36);
        assert(!ids.has(id), 'Duplicate generated clip id ' + id);
        ids.add(id);
        next.set(key, { id, text, delivery, emotion, direction: directions[delivery] + ', ' + moods[emotion] + ', American English', profiles: [] });
      }
      next.get(key).profiles.push(profile);
    }
    write(args.batch, { ...script, lines: [...script.lines, ...next.values()] });
  }
  if (check && gaps.length) throw Error('Uncovered visits or answers ' + gaps.length + ' (' + gaps.slice(0, 6).join(', ') + ')');
  if (args.complete && missing.length) throw Error('Missing reusable takes ' + missing.length);
  return { totals, missing };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: args } = parseArgs({ options: {
    check: { type: 'boolean' }, complete: { type: 'boolean' }, greetings: { type: 'boolean' }, all: { type: 'boolean' }, common: { type: 'boolean' },
    reach: { type: 'string' }, pack: { type: 'string' }, batch: { type: 'string' }, script: { type: 'string' },
  } });
  const packURL = pathToFileURL(args.pack || path.join(root, 'renderers/web/encounter-voices/index.json'));
  const pack = JSON.parse(fs.readFileSync(packURL, 'utf8'));
  audit(args, pack, packURL);
}
