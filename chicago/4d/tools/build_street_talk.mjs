#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3812 — the street talk: short lines a scene's people say aloud as you pass or greet them.
 * The owner, 2026-11-27: "Let's do great fire plus street talk". Lines are written in
 * docs/RESEARCH/street-talk-3812/<scene>.txt (its header says the format); this writes
 * data/narration/street/<scene>.json for the voicer (tools/narrate_jaunts.mjs, which voices
 * each line once in its kind's stock voice) and the app (renderers/web/js/street-talk.js).
 *
 *   node tools/build_street_talk.mjs            write every scene
 *   node tools/build_street_talk.mjs --check    refuse a stale file (tools/test_narration.mjs runs it)
 *
 * Who says what: the people of the scene, by the roles, sex, age and origin the tales library
 * already holds for them (data/tales/<scene>.json `tellers`, tools/build_tales.py), sorted into
 * one of the voices of VOICES (first rule that fits). Children are voiced (since 2026-12-03), toddlers not. Someone with a
 * voice of their own (data/narration/voices.json `voices`, the Glessner household) is left out:
 * their own voice is the one they speak in.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SCENES = ['1904', '1871', '1812', '1835', '1893_downtown'];
// The two early towns keep their full teller casts. Only these adults have street exchanges.
// Downtown's anonymous cable riders are seated figures with no tales or greeting interaction.
const STREET_CAST = {
  '1812': ['soldier', 'settler', 'native_man', 'native_woman'],
  '1835': ['townsman', 'townswoman', 'irish_man', 'irish_woman', 'gent', 'soldier'],
  '1893_downtown': ['gent', 'lady'],
};
/** A scene whose street talk is made only of another scene's recorded words, in the same voices:
 *  each of its lines must be that scene's line, word for word, so no new recording is asked for.
 *  1871 was one (T-3553, 2026-11-30) until the owner asked the same evening for an hour of its own
 *  talk ("Let's go bigger with up to an hour"); it still says 1904's words where they fit, and
 *  those lines are 1904's recordings, keyed by words and voice. */
export const REUSES = Object.freeze({});
export const KINDS = ['greet', 'remark'];
/** T-3812 round 2 (the owner, 2026-11-28: "they should be conversations not just a one off line"):
 *  two people of the street talking together. When both are of one kind, the second speaks in
 *  that kind's other voice (`<kind>2`), so a chat between two maids is two voices. */
export const TALK = 'talk';
// The early towns already have their second adult voices registered under @b.
export const ALT = (voice) => ['soldier', 'native_man', 'townsman', 'townswoman'].includes(voice)
  ? `${voice}@b` : `${voice}2`;
export const TIMES = ['morning', 'afternoon', 'evening'];
export const SEASONS = ['spring', 'summer', 'fall', 'winter'];
export const MAX_CHARS = 140;
/** First fit wins. `roles`: any of the teller's roles; `min_age`: at least that old. */
export const VOICES = [
  // The owner, 2026-12-03: "children conversations and voices were missing from 1904": the
  // Avenue's children (4 to 15) speak in a boy's or a girl's voice; toddlers never.
  { voice: 'boy', sex: 'm', child: true },
  { voice: 'girl', sex: 'f', child: true },
  { voice: 'cook', sex: 'f', roles: ['cook', 'housekeeper', 'governess', 'companion'] },
  { voice: 'cook', sex: 'f', roles: ['maid', 'laundress', 'nurse', 'nursemaid', 'ladies_maid'], min_age: 45 },
  { voice: 'maid', sex: 'f', roles: ['maid', 'laundress', 'nurse', 'nursemaid', 'ladies_maid'] },
  { voice: 'manservant', sex: 'm', roles: ['coachman', 'groom', 'manservant', 'butler', 'footman', 'valet', 'steward', 'houseman'] },
  { voice: 'young_lady', sex: 'f', roles: ['young_lady'] },
  { voice: 'young_man', sex: 'm', roles: ['young_man'] },
  { voice: 'lady', sex: 'f', roles: ['lady', 'wife', 'widow'] },
  { voice: 'gent', sex: 'm', roles: ['gentleman'] },
];
/** T-3553: the 1871 city's tellers (data/tales/1871.json: tools/build_tales.py roles_1871). The
 *  owner, 2026-11-30: "a nice set of conversations with people in 1871 and some varying voices".
 *  Its Irish-born and German-born people (more than half the grown townspeople) speak in an Irish
 *  or a German voice of their sex, and its older American men in an old gentleman's; the rest in
 *  1904's voices. `origins`: the teller's origin must be one of these. */
export const VOICES_1871 = [
  // The owner, 2026-12-03: "i suppose 1871 children would be like C": voiced as 1812's and 1835's are.
  { voice: 'mannered_boy', sex: 'm', child: true },
  { voice: 'mannered_girl', sex: 'f', child: true },
  { voice: 'irish_woman', sex: 'f', origins: ['irish'], roles: ['servant', 'woman', 'needlewoman', 'lady', 'youth'] },
  { voice: 'irish_man', sex: 'm', origins: ['irish'], roles: ['workman', 'driver', 'tradesman', 'gentleman', 'youth'] },
  { voice: 'german_woman', sex: 'f', origins: ['german'], roles: ['servant', 'woman', 'needlewoman', 'lady', 'youth'] },
  { voice: 'german_man', sex: 'm', origins: ['german'], roles: ['workman', 'driver', 'tradesman', 'gentleman', 'youth'] },
  { voice: 'cook', sex: 'f', roles: ['servant', 'woman', 'needlewoman'], min_age: 45 },
  { voice: 'maid', sex: 'f', roles: ['servant', 'woman', 'needlewoman'] },
  { voice: 'young_lady', sex: 'f', roles: ['youth'] },
  { voice: 'young_man', sex: 'm', roles: ['youth'] },
  { voice: 'old_gent', sex: 'm', roles: ['gentleman', 'tradesman'], min_age: 55 },
  { voice: 'manservant', sex: 'm', roles: ['workman', 'driver'] },
  { voice: 'lady', sex: 'f', roles: ['lady'] },
  { voice: 'gent', sex: 'm', roles: ['gentleman', 'tradesman'] },
];
/** T-3553 (the owner, 2026-11-30: "add more diversity to people's voices ... different accents
 *  historically appropriate to the person people living there"). A person whose recorded origin
 *  has an accent here speaks their kind's lines in that accent (a `<voice>@<accent>` recording,
 *  data/narration/voices.json `street:<voice>@<accent>`); the Avenue's native-born gentlemen and
 *  ladies are dealt one of two voices by their id (`@b`). A variant with no recording falls back
 *  to the kind's own voice. Scenes not listed here have none. */
/** T-3553, 2026-12-03: 1812's people (tools/build_tales.py roles_1812). Potawatomi and Miami
 *  people speak plain English in voices of their own kinds, with no accent put on them: their
 *  words are the tales library's English, and an imitated accent would be a caricature, not a
 *  record (AGENTS.md's standing constraint; docs/LIBERTIES.md L-street-voices-1812-1835). The
 *  engagés, French Canadians, speak in a French accent, as the 1835 Canadiens do. Children are
 *  voiced in this scene, 1835 and 1871 (`child`: a rule for a child, who matches no other); toddlers never.
 *  They speak as `mannered_boy` / `mannered_girl`, not the Avenue's `boy` / `girl`: the same library
 *  voices in another direction (the owner, 2026-12-03: Mid-Atlantic for 1904 only, plain mannered
 *  speech for the children of 1812, 1835 and 1871). */
export const VOICES_1812 = [
  { voice: 'mannered_boy', sex: 'm', roles: ['child', 'potawatomi_child'], child: true },
  { voice: 'mannered_girl', sex: 'f', roles: ['child', 'potawatomi_child'], child: true },
  { voice: 'native_elder', sex: 'm', roles: ['potawatomi_elder'] },
  { voice: 'native_man', sex: 'm', roles: ['potawatomi_man', 'miami'] },
  { voice: 'native_woman', sex: 'f', roles: ['potawatomi_woman', 'potawatomi_elder', 'miami'] },
  { voice: 'canadien_man', sex: 'm', roles: ['engage'] },
  { voice: 'manservant', sex: 'm', roles: ['household_servant'] },
  { voice: 'cook', sex: 'f', roles: ['household_servant'] },
  { voice: 'gent', sex: 'm', roles: ['officer'] },
  { voice: 'soldier', sex: 'm', roles: ['soldier', 'militia'] },
  { voice: 'settler', sex: 'm', roles: ['settler_man'] },
  { voice: 'lady', sex: 'f', roles: ['settler_woman', 'woman'] },
];
/** T-3553, 2026-12-03: 1835's people (tools/build_tales.py roles_1835): the Irish in Irish voices,
 *  the Canadiens and Métis in French-accented ones, the rest in the town's own. */
export const VOICES_1835 = [
  { voice: 'mannered_boy', sex: 'm', roles: ['child', 'youth'], child: true },
  { voice: 'mannered_girl', sex: 'f', roles: ['child', 'youth'], child: true },
  { voice: 'irish_man', sex: 'm', roles: ['irish'] },
  { voice: 'irish_woman', sex: 'f', roles: ['irish'] },
  { voice: 'canadien_man', sex: 'm', roles: ['canadien', 'metis'] },
  { voice: 'canadien_woman', sex: 'f', roles: ['canadien', 'metis'] },
  { voice: 'native_man', sex: 'm', roles: ['potawatomi_man'] },
  { voice: 'native_woman', sex: 'f', roles: ['potawatomi_woman'] },
  { voice: 'soldier', sex: 'm', roles: ['soldier'] },
  { voice: 'young_man', sex: 'm', roles: ['youth'] },
  { voice: 'young_lady', sex: 'f', roles: ['youth'] },
  { voice: 'gent', sex: 'm', roles: ['gentleman', 'merchant', 'professional', 'clerk', 'officer', 'teacher'] },
  { voice: 'lady', sex: 'f', roles: ['lady', 'teacher'] },
  { voice: 'townswoman', sex: 'f', roles: ['townswoman', 'needlewoman', 'laundress', 'domestic', 'boarding_keeper', 'innkeeper', 'black_resident'] },
  { voice: 'townsman', sex: 'm', roles: ['townsman', 'labourer', 'mechanic', 'innkeeper', 'boarding_keeper', 'black_resident'] },
];
export const ACCENT_OF = Object.freeze({ irish: 'irish', swedish: 'swedish', danish: 'swedish', norwegian: 'swedish',
  german: 'german', austrian: 'german', english: 'british', scottish: 'british' });
export const VARIANTS_OF = Object.freeze({ '1904': { accents: ['maid', 'cook', 'manservant'], second: ['gent', 'lady'] },
  // 2026-12-03: the kinds most people of 1812 and 1835 are of speak in one of two voices.
  '1812': { accents: [], second: ['native_man', 'native_woman', 'soldier'] },
  '1835': { accents: [], second: ['townsman', 'townswoman'] } });
/** The variant a person speaks in, or null: their origin's accent for a kind that has one, else
 *  the second voice for half the people of a kind that has two (by a hash of their id). */
export function variantOf(scene, id, voice, origin, recorded = {}) {
  const rule = VARIANTS_OF[scene]; if (!rule) return null;
  const has = (v) => !!recorded[`street:${voice}@${v}`];
  const accent = ACCENT_OF[origin];
  if (rule.accents.includes(voice)) return accent && has(accent) ? accent : null;
  if (rule.second.includes(voice) && !accent && has('b'))
    return createHash('sha1').update(String(id)).digest()[0] % 2 ? 'b' : null;
  return null;
}
export const VOICES_OF = Object.freeze({ '1904': VOICES, '1871': VOICES_1871, '1812': VOICES_1812, '1835': VOICES_1835 });
export const VOICE_IDS = [...new Set(VOICES.map((v) => v.voice))];
/** The voices a scene's lines may be written for. */
export const voiceIdsOf = (scene) => [...new Set((VOICES_OF[scene] ?? VOICES).map((v) => v.voice))];
const CHILD = ['child', 'toddler', 'potawatomi_child'];
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

/** 'role,role/sex[/c][/a<age>][/o<origin>]' (tales.js readTeller). */
export function readTeller(row) {
  const [roles = '', sex = '', ...rest] = String(row).split('/');
  const age = Number(rest.find((x) => /^a\d+$/.test(x))?.slice(1));
  return { roles: roles.split(',').filter(Boolean), sex, age: Number.isFinite(age) ? age : null,
    origin: rest.find((x) => /^o\w+$/.test(x))?.slice(1) ?? null };
}

/** The voice a teller speaks street talk in, or null (a toddler, a child where no rule is for
 *  a child, or nobody's kind). */
export function voiceOf(teller, rules = VOICES) {
  if (!teller || teller.roles.includes('toddler') || (teller.age != null && teller.age < 4)) return null;
  // 1812's voices were cast by role alone: its tellers carry an age only since 2026-12-11, for the
  // tales' wife gate (build_tales.py WED_AGE), and a girl voiced by it would want new recordings.
  const child = teller.roles.some((r) => CHILD.includes(r))
    || (rules !== VOICES_1812 && teller.age != null && teller.age < 16);
  for (const v of rules) {
    if (!!v.child !== child) continue;
    if (v.sex !== teller.sex || (v.roles && !teller.roles.some((r) => v.roles.includes(r)))) continue;
    if (v.min_age && !(teller.age >= v.min_age)) continue;
    if (v.origins && !v.origins.includes(teller.origin)) continue;
    return v.voice;
  }
  return null;
}

export function parseLines(text, file = 'lines', voiceIds = VOICE_IDS) {
  const lines = [], problems = [], seen = new Set(), conversations = [];
  let talk = null;    // the conversation whose turns follow (### header), or null
  const byWords = new Map();    // 'voice|words' → line, so a turn in a recorded line's words is that recording
  const finishTalk = () => {
    if (!talk) return;
    if (talk.turns.length < 4) problems.push(`${talk.where}: ${talk.id} has ${talk.turns.length} turns, fewer than 4`);
    if (talk.turns.some((t, k) => k && t.who === talk.turns[k - 1].who)) problems.push(`${talk.where}: ${talk.id}'s turns do not alternate`);
    delete talk.where; conversations.push(talk); talk = null;
  };
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const where = `${file}:${i + 1}`;
    if (/^##(?!#)/.test(line)) { finishTalk(); return; }
    if (line.startsWith('###')) {
      finishTalk();
      const m = /^###\s+([\w-]+)\s+(\w+)\+(\w+)(?:@(\w+))?((?:\s+\w+)*)\s*$/.exec(line);
      if (!m) { problems.push(`${where}: not "### <id> <voice>+<voice>[@time] [season]"`); return; }
      const [, id, a, b, time, tags] = m;
      talk = { id, a, b, turns: [], where };
      if (time) { talk.time = time; if (!TIMES.includes(time)) problems.push(`${where}: no time ${time}`); }
      for (const tag of tags.trim().split(/\s+/).filter(Boolean)) {
        if (SEASONS.includes(tag)) talk.season = tag; else problems.push(`${where}: unknown tag ${tag}`);
      }
      for (const v of [a, b]) if (!voiceIds.includes(v)) problems.push(`${where}: no voice ${v}`);
      if (conversations.some((c) => c.id === id)) problems.push(`${where}: a second conversation ${id}`);
      return;
    }
    if (talk && /^[AB]\s*\|/.test(line)) {
      const who = line[0] === 'A' ? 'a' : 'b';
      const text = line.slice(line.indexOf('|') + 1).trim();
      const voice = who === 'a' ? talk.a : (talk.a === talk.b ? ALT(talk.b) : talk.b);
      if (text.length > MAX_CHARS) problems.push(`${where}: ${text.length} characters, over ${MAX_CHARS}`);
      if (/\b(19(0[5-9]|[1-9]\d)|20\d\d)\b/.test(text)) problems.push(`${where}: a year after 1904`);
      let row = byWords.get(`${voice}|${text}`);
      if (!row) {
        row = { voice, kind: TALK, id: `${voice}-${TALK}-${createHash('sha1').update(text).digest('hex').slice(0, 6)}`, text };
        lines.push(row); byWords.set(`${voice}|${text}`, row); seen.add(`${voice}|${text}`);
      }
      talk.turns.push({ who, line: row.id });
      return;
    }
    if (!line || line.startsWith('#')) return;
    if (talk) { problems.push(`${where}: a conversation's turns are "A | words" or "B | words"`); return; }
    const m = /^(\w+)\s+(\w+)(?:@(\w+))?((?:\s+[\w:]+)*)\s*\|\s*(.+)$/.exec(line);
    if (!m) { problems.push(`${where}: not "<voice> <kind>[@time] [season] [o:origin] | words"`); return; }
    const [, voice, kind, time, tags, words] = m;
    const row = { voice, kind };
    if (time) row.time = time;
    for (const tag of tags.trim().split(/\s+/).filter(Boolean)) {
      if (SEASONS.includes(tag)) row.season = tag;
      else if (/^o:\w+$/.test(tag)) row.origin = tag.slice(2);
      else problems.push(`${where}: unknown tag ${tag}`);
    }
    if (!voiceIds.includes(voice)) problems.push(`${where}: no voice ${voice}`);
    if (!KINDS.includes(kind)) problems.push(`${where}: no kind ${kind}`);
    if (time && !TIMES.includes(time)) problems.push(`${where}: no time ${time}`);
    const text = words.trim();
    if (text.length > MAX_CHARS) problems.push(`${where}: ${text.length} characters, over ${MAX_CHARS}`);
    if (/\b(19(0[5-9]|[1-9]\d)|20\d\d)\b/.test(text)) problems.push(`${where}: a year after 1904`);
    // A street clip is keyed by its words and its voice (street-talk.js streetKey): each voice says them once.
    if (seen.has(`${voice}|${text}`)) problems.push(`${where}: the same words as another ${voice} line`);
    seen.add(`${voice}|${text}`);
    row.id = `${voice}-${kind}-${createHash('sha1').update(text).digest('hex').slice(0, 6)}`;
    row.text = text;
    lines.push(row); byWords.set(`${voice}|${text}`, row);
  });
  finishTalk();
  return { lines, problems, conversations };
}

export function build(scene, root = ROOT) {
  const src = path.join(root, 'docs/RESEARCH/street-talk-3812', `${scene}.txt`);
  const riders = scene === '1893_downtown';
  const ids = STREET_CAST[scene] ?? voiceIdsOf(scene);
  const { lines, problems, conversations } = parseLines(fs.readFileSync(src, 'utf8'), path.relative(root, src), ids);
  const voiceRows = read(path.join(root, 'data/narration/voices.json')).voices ?? {};
  const own = new Set(Object.keys(voiceRows));
  const talesDoc = riders ? {} : read(path.join(root, 'data/tales', `${scene}.json`));
  const tellers = talesDoc.tellers ?? {};
  const people = {}, ownVoices = [], ownGreet = {};
  if (riders) Object.assign(people, { passenger_m: 'gent', passenger_f: 'lady' });
  for (const [id, row] of Object.entries(tellers).sort(([a], [b]) => a.localeCompare(b))) {
    const t = readTeller(row), voice = voiceOf(t, VOICES_OF[scene] ?? VOICES);
    if (own.has(id)) {
      ownVoices.push(id);
      // Kevin 2026-12-07 (Greet on Charles Nelson and Christine Nelson said nothing): someone with
      // a voice of their own greets in it, with the greetings of the kind they would otherwise be
      // (`own_greet`), voiced again in their own voice (narrate_jaunts.mjs). Only greetings: their
      // own voice never joins a stock conversation.
      if (ids.includes(voice)) ownGreet[id] = t.origin ? `${voice}/${t.origin}` : voice;
      continue;
    }
    if (!voice) continue;
    const variant = variantOf(scene, id, voice, t.origin, voiceRows);
    people[id] = variant ? `${voice}/${t.origin ?? ''}/${variant}` : t.origin ? `${voice}/${t.origin}` : voice;
  }
  // Kevin 2026-12-09: the crowd's stand-ins (data/tales `stand_ins`, build_tales.py), the same
  // lists in the same order, each entry the voice its teller speaks in ('' for none), so a figure
  // of the crowd is heard in the voice of the teller its story borrows (stand-ins.js).
  const standIns = Object.fromEntries(Object.entries(talesDoc.stand_ins ?? {}).map(([cls, list]) => [cls, list.map((id) => people[id] ?? '')]));
  const required = !STREET_CAST[scene] ? KINDS : riders ? [TALK] : ['greet', TALK];
  for (const v of ids) for (const kind of required)
    if (!lines.some((l) => l.voice === v && l.kind === kind)) problems.push(`${scene}: no ${kind} line for ${v}`);
  // T-3553: a scene made of another's recordings says nothing that scene's voices have not said.
  if (REUSES[scene]) {
    const from = REUSES[scene];
    const said = new Set(parseLines(fs.readFileSync(path.join(root, 'docs/RESEARCH/street-talk-3812', `${from}.txt`), 'utf8'), from, voiceIdsOf(from)).lines
      .map((l) => `${l.voice}|${l.text}`));
    for (const l of lines) if (!said.has(`${l.voice}|${l.text}`)) problems.push(`${scene}: ${l.voice} "${l.text}" is not a recorded ${from} line (it would need a new recording)`);
  }
  // Every voice a line is said in has its recording voice (an other voice, `maid2`, too).
  const recorded = read(path.join(root, 'data/narration/voices.json')).voices ?? {};
  for (const v of new Set([...lines.map((l) => l.voice), ...Object.values(people).map((p) => p.split('/')[0])]))
    // A kind listed with null waits for its voice to be chosen (its lines are skipped until then).
    if (!(`street:${v}` in recorded)) problems.push(`${scene}: no voice id for street:${v} in data/narration/voices.json`);
  return { problems, doc: { version: 1, scene,
    about: `T-3812: street talk, written by tools/build_street_talk.mjs from docs/RESEARCH/street-talk-3812/${scene}.txt. ` +
      'Each line is voiced once in its voice (data/narration/voices.json `street:<voice>`); `people` says which voice ' +
      '(and origin, and the variant of it: an accent or a second voice, `voice/origin/variant`) each person speaks in; `conversations` are two people talking, their turns naming lines. ' +
      '`own`: the people who speak in a voice of their own (voices.json `voices`), by id; `own_greet`: the kind whose greetings each of them says, in their own voice. ' +
      '`stand_ins`: for a figure of the crowd no record names, the voice of the teller standing in for it, by class (m, f, mc, fc), in the order of data/tales `stand_ins`. Reconstructed speech, not quotation (L-street-talk-3812).',
    liberty: 'L-street-talk-3812', voices: ids, lines, conversations, people, own: ownVoices, own_greet: ownGreet, stand_ins: standIns } };
}

export const outPath = (scene, root = ROOT) => path.join(root, 'data/narration/street', `${scene}.json`);
export const body = (doc) => JSON.stringify(doc, null, 2) + '\n';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let bad = 0;
  for (const scene of SCENES) {
    const { problems, doc } = build(scene);
    if (problems.length) { console.error(problems.join('\n')); bad = 1; continue; }
    const file = outPath(scene), text = body(doc);
    if (check) {
      if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) { console.error(`${path.relative(ROOT, file)} is stale: run node tools/build_street_talk.mjs`); bad = 1; }
      continue;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    console.log(`street talk ${scene}: ${doc.lines.length} lines (${doc.lines.reduce((n, l) => n + l.text.length, 0)} characters), ${Object.keys(doc.people).length} people`);
  }
  process.exit(bad);
}
