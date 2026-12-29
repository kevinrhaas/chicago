#!/usr/bin/env node
/**
 * T-3578 — voice jaunt scripts with ElevenLabs, only where the words or the voice changed.
 *
 *   node tools/narrate_jaunts.mjs --plan                 what would be voiced, and its characters
 *   node tools/narrate_jaunts.mjs --list-voices          the owner's ElevenLabs voices and their ids
 *   node tools/narrate_jaunts.mjs --design-voices        design and save voices.json `designs` not yet in the account
 *   node tools/narrate_jaunts.mjs --add-voices           take voices.json `library` voices into the account
 *   node tools/narrate_jaunts.mjs --sample-voices --out DIR   voice data/narration/samples.json's lines in each
 *                                                        of its directions into DIR, to hear before choosing
 *   node tools/narrate_jaunts.mjs --voice --out DIR      voice what changed into DIR/narration/
 *   node tools/narrate_jaunts.mjs --verify DIR           check DIR's upload on the public media host
 *   node tools/narrate_jaunts.mjs --quota                the account's ElevenLabs credits used, limit, reset
 *
 *   --jaunt ID        only this jaunt (it must be listed in data/narration/voices.json), or street-<scene>
 *   --max-chars N     refuse a run that would spend more characters (default: the config's)
 *   --index PATH|URL  the current narration index (default: the media host's)
 *
 * TRIMS (data/narration/trims.json, the owner 2026-11-30): a script whose words are an earlier
 * voiced script's with its end cut off is made by cutting that recording on a whole MP3 frame
 * inside a pause (`cutMp3`), not voiced again: no ElevenLabs characters. A listed script is never
 * sent to ElevenLabs; a missing source clip skips it with a reason.
 *
 * Reads the COMPILED jaunts (data/sidecars/<scene>/jaunts/<id>.json), the files the app shows,
 * through renderers/web/js/narration.js's own narrationScripts/textKey, so the clip the tool
 * makes is the one the app finds. A clip is up to date when the index holds one for these
 * words (by SHA-256) made with the same voice, model, format and settings; nothing else is
 * sent, so an unchanged jaunt costs nothing. The index only ever gains entries: an older
 * build (production, before a promote) still finds the clip for the words it shows.
 *
 * ELEVENLABS_API_KEY comes from the environment (a repository secret in CI) and is never
 * written anywhere. The tool never uploads: .github/workflows/chicago-4d-narration.yml does
 * that with the R2 keys, media first and the index last, then runs --verify.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { narrationScripts, textKey, clipKey, INDEX_PATH, NARRATOR, NARRATORS, DEFAULT_NARRATOR } from '../renderers/web/js/narration.js';
import { streetKey, STREET_SPEAKER, sayKey, speakersOf } from '../renderers/web/js/street-talk.js';
import { readTeller, suits } from '../renderers/web/js/tales.js';
import { echoOf } from '../renderers/web/js/asks.js';
import { speakNumbers, misreadNumbers } from './speak_numbers.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.elevenlabs.io';
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const looksLikeId = v => /^[A-Za-z0-9]{20}$/.test(v);

export function loadConfig(root = ROOT) {
  const config = read(path.join(root, 'data/narration/voices.json'));
  if (config.version !== 1 || !Array.isArray(config.jaunts) || typeof config.voices !== 'object' || typeof config.narrators !== 'object') throw Error('voices.json: unknown shape');
  const ids = Object.keys(config.narrators).join(), app = NARRATORS.map(n => n.id).join();
  if (ids !== app) throw Error(`voices.json narrators (${ids}) differ from the app's choices in narration.js (${app})`);
  for (const j of jauntEntries(config)) {
    if (!j.id) throw Error('voices.json: a jaunts entry has no id');
    for (const n of j.narrators) if (!config.narrators[n]) throw Error(`voices.json: ${j.id} names narrator "${n}", which is not in narrators`);
  }
  return config;
}
/** The voiced jaunts and the narrators each is voiced in. An entry is a jaunt id (every narrator)
 *  or { id, narrators: [...] }. The owner, 2026-11-19 (T-3696): new jaunts are voiced in the
 *  Cultivated Essayist only, the Storyteller later, to keep inside the ElevenLabs budget; the app
 *  plays the default narrator's clip when the chosen one has none (narration.js clipFor). */
export function jauntEntries(config, which = 'all') {
  // T-3553 (the owner, 2026-11-30: "cover as much ground as you can ... 1835 jaunts can be last and
  // the balance of 1904 jaunts are second to last"): `jaunts_later` are voiced after the street talk
  // and the stories, in their order; `jaunts` before them.
  const list = which === 'first' ? config.jaunts : which === 'later' ? config.jaunts_later ?? []
    : [...config.jaunts, ...(config.jaunts_later ?? [])];
  return list.map(j => (typeof j === 'string' ? { id: j, narrators: Object.keys(config.narrators) }
    : { id: j.id, narrators: j.narrators ?? Object.keys(config.narrators) }));
}
export const jauntIds = config => jauntEntries(config).map(j => j.id);
/** The words of a text, and nothing else: what a performance copy must keep unchanged. Tags in
 *  square brackets are directions; case, punctuation and spacing are the performance's. */
export function spokenWords(text) {
  return String(text).replace(/\[[^\]]*\]/g, ' ').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
export const sameWords = (a, b) => spokenWords(a).join(' ') === spokenWords(b).join(' ');

/** A jaunt's direction (data/narration/direction/<jaunt>.json): for a part, the words as they are
 *  performed: the same words as the panel shows, with ElevenLabs v3 audio tags ([laughs],
 *  [whispers], [short pause] ...) and punctuation for pauses. Keyed `<part>:<id>`. */
export function loadDirection(id, root = ROOT) {
  const file = path.join(root, 'data/narration/direction', `${id}.json`);
  return fs.existsSync(file) ? read(file).scripts ?? {} : {};
}

/** A direction that no longer matches its script is set aside (the plain words are voiced) and
 *  reported: tools/test_narration.mjs fails on one, so the gate catches an edit to a script
 *  whose direction was not brought along. */
export function directionProblems(scripts, directions) {
  const problems = [], seen = new Set();
  for (const s of scripts) {
    const k = `${s.part}:${s.id}`, d = directions[s.jaunt]?.[k];
    seen.add(`${s.jaunt}/${k}`);
    if (d != null && !sameWords(d, s.text)) problems.push(`${s.jaunt}/${k}: the direction's words differ from the script's`);
    if (d != null && (s.part === 'onward' || s.part === 'invite')) problems.push(`${s.jaunt}/${k}: a closing line is shared by every jaunt and has no direction of its own (T-3755)`);
  }
  for (const [jaunt, map] of Object.entries(directions))
    for (const k of Object.keys(map)) if (!seen.has(`${jaunt}/${k}`)) problems.push(`${jaunt}/${k}: direction for a part the jaunt does not have`);
  return [...new Set(problems)];
}

/** The smooth style (owner, 2026-11-19, T-3696: "not a lot of transition between topics and also
 *  pauses between subjects"; "the parts where they whisper and laugh could be toned down"; "that
 *  smoother narration rule applies for all the jaunts"). A direction file marked
 *  `"style": "smooth"` is held to it: no whispering, at most one laugh in a script, and a pause
 *  ([short pause], [long pause] or an ellipsis) at least every SMOOTH.words_per_pause words, so
 *  a speaker breathes between subjects. docs/AUDIO.md § Narration style. Every new or re-made
 *  direction is written in it; older files say nothing, and are brought to it when next voiced. */
export const SMOOTH = { words_per_pause: 50, laughs: 1 };
const LAUGH = /\[(?:laughs?|laughing|chuckles?|chuckling|giggles?|giggling|snickers?)[^\]]*\]/gi;
const WHISPER = /\[(?:whispers?|whispering)[^\]]*\]/gi;
const PAUSE = /\[(?:short |long )?pause\]|\.\.\.|…/gi;
export function styleProblems(id, file) {
  if (file?.style !== 'smooth') return [];
  const out = [];
  for (const [k, text] of Object.entries(file.scripts ?? {})) {
    const words = spokenWords(text).length, pauses = (text.match(PAUSE) ?? []).length;
    if ((text.match(WHISPER) ?? []).length) out.push(`${id}/${k}: whispers (the smooth style has none)`);
    const laughs = (text.match(LAUGH) ?? []).length;
    if (laughs > SMOOTH.laughs) out.push(`${id}/${k}: ${laughs} laughs (the smooth style allows ${SMOOTH.laughs})`);
    const need = Math.floor(words / SMOOTH.words_per_pause);
    if (pauses < need) out.push(`${id}/${k}: ${pauses} pause(s) in ${words} words (the smooth style wants ${need})`);
  }
  return out;
}
export function loadDirectionFile(id, root = ROOT) {
  const file = path.join(root, 'data/narration/direction', `${id}.json`);
  return fs.existsSync(file) ? read(file) : null;
}

export function publicBase(root = ROOT) {
  return new URL(read(path.join(root, 'tools/audio-hosting.json')).public_base).href;
}

/** A street voice's accent tag (voices.json `street:<voice>` given as {voice, tag}), or null. */
export function streetTag(config, voice) {
  const entry = config?.voices?.[STREET_SPEAKER(voice)];
  return entry && typeof entry === 'object' && typeof entry.tag === 'string' && /^\[[^\]]+\]$/.test(entry.tag) ? entry.tag : null;
}

/** The variants voices.json records for a street voice (`street:<voice>@<variant>`), sorted. */
export function streetVariants(config, voice) {
  const at = `${STREET_SPEAKER(voice)}@`;
  return Object.keys(config?.voices ?? {}).filter((k) => k.startsWith(at)).map((k) => k.slice(at.length)).sort();
}

/**
 * The owner, 2026-12-07 ("he says 1-800 prarire avenue and he would likely have said
 * eighteen-hundred prarie avenue ... and he says 1 december, would he not have said december
 * first?"): what is sent to the voice has its figures written as they are said
 * (speak_numbers.mjs); the panel keeps the figures. `spoken_plain_sha256` is the performance
 * before that, so plan() can tell a clip voiced from the figures (still up to date until
 * voices.json `respeak_numbers` asks for them again) from one whose words changed.
 */
export function said(performed, words = SAY) {
  const plain = pronounce(performed, words);
  const spoken = speakNumbers(plain);
  return { spoken, spoken_sha256: sha(spoken), spoken_plain_sha256: sha(plain) };
}

/** data/narration/say.json: names respelled for the voice (the owner, 2026-12-07: Ouilmette said
 *  the French way). A respelled line's plain performance changes, so it is voiced again. */
export const SAY = (() => { try { return read(path.join(ROOT, 'data/narration/say.json')).words ?? {}; } catch { return {}; } })();
export function pronounce(text, words = SAY) {
  let out = text;
  for (const [name, as] of Object.entries(words)) out = out.replace(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=s?\\b)`, 'g'), as);
  return out;
}

/** Every script of the configured jaunts, with its words' key and its clip's index key. A
 *  narrator script is listed once for each narrator (`narrator` names which). */
export async function scriptsFor(config, { root = ROOT, only = null } = {}) {
  const out = [];
  await jauntScripts(config, jauntEntries(config, 'first'), out, { root, only });
  await talkScripts(config, out, { root, only });
  await jauntScripts(config, jauntEntries(config, 'later'), out, { root, only });
  if (only && !out.length) throw Error(`${only}: not a jaunt listed in data/narration/voices.json`);
  return out;
}

// Leave the entire back catalogue available for playback, verification and
// direction checks. Only the public edition may enter the production queue,
// including a manually selected --jaunt. Resolve against the whole catalogue
// so filtering the run to a single school edition cannot promote it.
export function productionScripts(scripts, config, root = ROOT) {
  const active = new Set(jauntIds(config));
  const selected = new Map();
  return scripts.filter(s => {
    if (!active.has(s.jaunt)) return true; // street talk, tales and resident voices
    if (!selected.has(s.scene)) {
      const rows = read(path.join(root, 'data/sidecars', s.scene, 'jaunts/catalog.json')).jaunts;
      const replaced = new Set(rows.filter(r => r.audience === 'adults' && r.version_of).map(r => r.version_of));
      selected.set(s.scene, new Set(rows.filter(r => r.audience === 'adults' ||
        (!r.version_of && !replaced.has(r.id) && r.grade_band === '6-8')).map(r => r.id)));
    }
    return selected.get(s.scene).has(s.jaunt);
  });
}

async function jauntScripts(config, entries, out, { root, only }) {
  for (const { id, narrators } of entries) {
    if (only && id !== only) continue;
    const source = read(path.join(root, 'data/jaunts', `${id}.json`));
    const jaunt = read(path.join(root, 'data/sidecars', source.scene, 'jaunts', `${id}.json`));
    const direction = loadDirection(id, root);
    for (const script of narrationScripts(jaunt)) {
      const text_sha256 = await textKey(script.text);
      // T-3755: a stop's closing line is one clip shared by every jaunt that says it, so it is
      // always read from its plain words: a jaunt's own performance of it would re-voice it per jaunt.
      const directed = script.part === 'onward' || script.part === 'invite' ? null : direction[`${script.part}:${script.id}`];
      const performed = directed != null && sameWords(directed, script.text) ? directed : script.text;
      const { spoken, spoken_sha256, spoken_plain_sha256 } = said(performed);
      for (const narrator of script.speaker === NARRATOR ? narrators : [null]) {
        out.push({ ...script, jaunt: id, scene: source.scene, text_sha256, spoken, spoken_sha256, spoken_plain_sha256, directed: performed !== script.text, narrator,
          key: clipKey(text_sha256, script.speaker, narrator ?? DEFAULT_NARRATOR) });
      }
    }
  }
}

async function talkScripts(config, out, { root, only }) {
  // T-3812: the street talk of each scene voices.json `street` lists, once per line in its voice.
  for (const scene of config.street ?? []) {
    const id = `street-${scene}`;
    if (only && id !== only) continue;
    const doc = read(path.join(root, 'data/narration/street', `${scene}.json`));
    for (const line of doc.lines) {
      const text_sha256 = await textKey(line.text);
      // T-3553 (1871): a street voice may be performed with an accent, an eleven_v3 audio tag said
      // before its words (voices.json `street:<voice>` {voice, tag}, "[Irish accent]"). The app finds
      // the clip by the plain words, as ever; the tag only changes how they are said.
      const tag = streetTag(config, line.voice);
      const { spoken, spoken_sha256, spoken_plain_sha256 } = said(tag ? `${tag} ${line.text}` : line.text);
      out.push({ part: 'street', id: line.id, speaker: STREET_SPEAKER(line.voice), text: line.text, jaunt: id, scene,
        text_sha256, spoken, spoken_sha256, spoken_plain_sha256, directed: !!tag, narrator: null,
        key: streetKey(text_sha256, line.voice) });
      // T-3553 (1904, the owner 2026-11-30: "different accents historically appropriate to the person"):
      // in a scene `street_variants` lists, each line of a voice is voiced again in each of its
      // variants voices.json names (`street:<voice>@<variant>`: an accent, or a second voice).
      if (!(config.street_variants ?? []).includes(scene)) continue;
      for (const v of streetVariants(config, line.voice)) {
        const vt = streetTag(config, `${line.voice}@${v}`);
        const variant = said(vt ? `${vt} ${line.text}` : line.text);
        out.push({ part: 'street', id: `${line.id}@${v}`, speaker: STREET_SPEAKER(`${line.voice}@${v}`), text: line.text, jaunt: id, scene,
          text_sha256, ...variant, directed: !!vt, narrator: null,
          key: streetKey(text_sha256, `${line.voice}@${v}`) });
      }
    }
    // Kevin 2026-12-07 (Greet on Charles Nelson said nothing): someone with a voice of their own
    // (the Glessner household) says their kind's greetings in it (street `own_greet`; street-talk.js
    // greet). Only greetings, each once in each such voice.
    for (const [personId, row] of Object.entries(doc.own_greet ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
      const [voice, origin = null] = String(row).split('/');
      for (const line of doc.lines) {
        if (line.kind !== 'greet' || line.voice !== voice || (line.origin && line.origin !== origin)) continue;
        const text_sha256 = await textKey(line.text);
        out.push({ part: 'street', id: `${line.id}@${personId}`, speaker: personId, text: line.text, jaunt: id, scene,
          text_sha256, ...said(line.text), directed: false, narrator: null,
          key: sayKey(text_sha256, personId) });
      }
    }
  }
  // T-3553 (the owner, 2026-11-30: "voice answers and stories from everyone"): the stories and
  // answers of each scene voices.json `tales` lists, each paragraph in the voice of everyone who may
  // tell it (talesToVoice), the most often heard first, so a run short of credits leaves the rarest.
  for (const scene of config.tales ?? []) {
    const id = `tales-${scene}`;
    if (only && id !== only) continue;
    const lib = read(path.join(root, 'data/tales', `${scene}.json`));
    const street = read(path.join(root, 'data/narration/street', `${scene}.json`));
    const saidFile = path.join(root, 'data/narration/life', `${scene}.json`);
    const lifeSaid = fs.existsSync(saidFile) ? read(saidFile).people : null;
    for (const t of talesToVoice(lib, street, config.life?.[scene] ?? [], lifeSaid)) {
      const text_sha256 = await textKey(t.text);
      const tag = t.speaker.startsWith(STREET_SPEAKER('')) ? streetTag(config, t.speaker.slice(STREET_SPEAKER('').length)) : null;
      const { spoken, spoken_sha256, spoken_plain_sha256 } = said(tag ? `${tag} ${t.text}` : t.text);
      out.push({ part: 'tale', id: `${t.item}:${t.paragraph}@${t.speaker}`, speaker: t.speaker, text: t.text, jaunt: id, scene,
        text_sha256, spoken, spoken_sha256, spoken_plain_sha256, directed: !!tag, narrator: null, tellers: t.tellers,
        key: sayKey(text_sha256, t.speaker) });
    }
  }
}

/**
 * T-3553: every paragraph of a scene's stories and answers (data/tales/<scene>.json), once for each
 * voice it may be said in: for each person the street talk voices (data/narration/street/<scene>.json
 * `people`), what they may tell as tales.js pickTale and asks.js pickAsks choose it (their own; their
 * roles' that suit them; the fallback's or the kindred roles' where short), in their first voice
 * (street-talk.js speakersOf: their own; else their accent or second voice, and their kind's, which
 * the app falls back to). `tellers` counts the people who would say it in that voice, the kind's
 * voice counting everyone of the kind; the list is sorted by it, the most heard first, and is
 * stable. So a run short of credits records each story first in the voice that serves everyone who
 * tells it, and the accents after.
 * @returns {{ item: string, paragraph: number, speaker: string, text: string, tellers: number }[]}
 */
export function talesToVoice(lib, street, lifeVoices = [], lifeSaid = null) {
  const byKey = new Map();
  const add = (item, paragraphs, speaker) => paragraphs.forEach((text, i) => {
    const words = String(text ?? '').trim(); if (!words) return;
    const k = `${speaker}\n${words}`;
    const got = byKey.get(k);
    if (got) got.tellers++;
    else byKey.set(k, { item, paragraph: i, speaker, text: words, tellers: 1 });
  });
  // An answer opens on its question said back (asks.js echoOf; the owner, 2026-12-03).
  const said = (item, speaker) => {
    if (item.q) add(`${item.id}.q`, [echoOf(item.q)], speaker);
    add(item.id, item.text ?? item.a ?? [], speaker);
    for (const [j, m] of (item.more ?? []).entries()) {
      if (m.q) add(`${item.id}.more${j}.q`, [echoOf(m.q)], speaker);
      add(`${item.id}.more${j}`, m.a ?? [], speaker);
    }
  };
  const fits = (item, roles) => item.roles?.some((r) => roles.includes(r));
  const lifeById = new Map((lib.life ?? []).map((x) => [x.id, x]));
  for (const personId of [...new Set([...Object.keys(street?.people ?? {}), ...(street?.own ?? [])])].sort()) {
    const speakers = speakersOf(street, personId);
    if (!speakers.length) continue;
    const row = lib.tellers?.[personId];
    const who = row ? readTeller(row) : { ...readTeller(''), roles: [lib.fallback?.m].filter(Boolean) };
    // `voice: later` (build_tales.py): text only until the owner approves voicing it.
    const may = (item) => suits(item, who) && item.meet?.person !== personId && item.voice !== 'later';
    const own = lib.personal?.[personId] ?? [];
    let tales = (lib.tales ?? []).filter((t) => fits(t, who.roles) && may(t));
    if (!tales.length) tales = (lib.tales ?? []).filter((t) => fits(t, [lib.fallback?.[who.sex]]) && may(t));
    const ownAsks = lib.personal_asks?.[personId] ?? [];
    let asks = (lib.asks ?? []).filter((a) => fits(a, who.roles) && may(a));
    if (ownAsks.length + asks.length < 5) {
      const wider = who.roles.flatMap((r) => lib.ask_wider?.[r]?.[who.sex] ?? []);
      asks = [...asks, ...(lib.asks ?? []).filter((a) => !asks.includes(a) && fits(a, wider) && may(a))];
    }
    for (const item of [...own, ...tales, ...ownAsks, ...asks]) for (const speaker of speakers) said(item, speaker);
    // Tell me your story (Kevin 2026-12-09): every segment that may fall to them in a slot, but
    // only in the voices voices.json `life` names for the scene (the pilot: the 1871 gentleman's,
    // Kevin 2026-12-10), so the library is recorded voice by voice as he approves each.
    // Kevin 2026-12-11 ("Go for it!"): where the composer's picks are written down (lifeSaid,
    // data/narration/life/<scene>.json, tools/build_life_said.mjs), every segment the person's own story uses, in their first voice (voices.json `life` "first"), or in
    // the listed voices; every clip of one story is in one voice, as street-talk speak() needs.
    if (lifeSaid) {
      const lifeSpeakers = lifeVoices === 'first' ? speakers.slice(0, 1) : speakers.filter((sp) => lifeVoices.includes(sp));
      for (const segId of lifeSaid[personId] ?? []) {
        const seg = lifeById.get(segId);
        if (!seg || seg.voice === 'later') continue;
        for (const speaker of lifeSpeakers) add(seg.id, seg.text ?? [], speaker);
      }
      continue;
    }
    const classes = String(lib.life_of?.[personId] ?? '').split(',');
    const lifeSpeakers = speakers.filter((sp) => lifeVoices.includes(sp));
    if (lifeSpeakers.length && classes.length === (lib.life_slots ?? []).length) {
      for (const [i, slot] of lib.life_slots.entries()) {
        for (const seg of (lib.life ?? []).filter((x) => x.slot === slot && x.fits === classes[i] && x.voice !== 'later')) {
          for (const speaker of lifeSpeakers) add(seg.id, seg.text ?? [], speaker);
        }
      }
    }
  }
  return [...byKey.values()].sort((a, b) => b.tellers - a.tellers || a.item.localeCompare(b.item) || a.paragraph - b.paragraph || a.speaker.localeCompare(b.speaker));
}

/** A speaker's voice and settings, resolved to an id; `names` maps the owner's voice names to ids.
 *  The narrator's voice is the named narrator's. */
export function voiceFor(config, speaker, names = null, narrator = DEFAULT_NARRATOR) {
  const raw = speaker === NARRATOR ? config.narrators[narrator] ?? null : config.voices[speaker] ?? null;
  const entry = typeof raw === 'string' ? { voice: raw } : raw;
  if (!entry?.voice) return { missing: 'no voice chosen' };
  let id = entry.voice;
  if (!looksLikeId(id)) {
    if (!names) return { missing: `voice "${id}" is a name; resolving it needs ELEVENLABS_API_KEY` };
    const hit = names.get(id.replace(/\s+/g, ' ').trim().toLowerCase());
    if (!hit) return { missing: `no voice named "${id}" in this ElevenLabs account` };
    id = hit;
  }
  const params = { voice_id: id, model_id: config.model_id, output_format: config.output_format,
    voice_settings: { ...config.voice_settings, ...(entry.voice_settings ?? {}) } };
  return { params, settings_sha256: sha(JSON.stringify(params)), voice_name: entry.voice };
}

/** The trims (data/narration/trims.json), keyed `<jaunt>/<part>:<id>`. */
export function loadTrims(root = ROOT) {
  const file = path.join(root, 'data/narration/trims.json');
  if (!fs.existsSync(file)) return new Map();
  const doc = read(file);
  if (doc.version !== 1 || !Array.isArray(doc.trims)) throw Error('trims.json: unknown shape');
  const out = new Map();
  for (const t of doc.trims) {
    if (!t.jaunt || !/^[a-z]+:.+$/.test(t.part ?? '') || !/^[0-9a-f]{64}$/.test(t.from_text_sha256 ?? '') || !(t.end_s > 0))
      throw Error(`trims.json: ${JSON.stringify(t)} needs jaunt, part, from_text_sha256 and end_s`);
    out.set(`${t.jaunt}/${t.part}`, t);
  }
  return out;
}

/** voices.json `respeak_numbers`: which clips voiced from their figures are voiced again with them
 *  written as said. `true`: all; `"misread"`: those a house number or a day-first date was misread
 *  in (speak_numbers.mjs misreadNumbers); a list: those jaunt ids (or street-/tales- scene ids);
 *  `{ "misread": true, "jaunts": [...] }`: both conditions. Absent or false: none. */
export function respeaks(rule, s) {
  if (rule === true) return true;
  if (!rule) return false;
  if (rule === 'misread') return misreadNumbers(s.text);
  if (Array.isArray(rule)) return rule.includes(s.jaunt);
  if (typeof rule === 'object') return (!Array.isArray(rule.jaunts) || rule.jaunts.includes(s.jaunt)) && (!rule.misread || misreadNumbers(s.text));
  return false;
}

/** What to voice: scripts whose words have no clip, or a clip made with other settings or another
 *  performance of them (a clip from before direction was performed from the plain words). A script
 *  `trims` names is cut from its source clip instead (`trim`), or skipped when there is none. */
export function plan(scripts, config, index, names = null, trims = new Map()) {
  const todo = [], current = [], skipped = [], trim = [], seen = new Set();
  for (const s of scripts) {
    // T-3755: one clip for one set of words (a stop's closing line is shared by many jaunts):
    // voiced once in a run, not once per jaunt that says it.
    if (seen.has(s.key)) continue;
    seen.add(s.key);
    const v = voiceFor(config, s.speaker, names, s.narrator ?? DEFAULT_NARRATOR);
    if (v.missing) { skipped.push({ ...s, reason: v.missing }); continue; }
    const have = index?.clips?.[s.key];
    const performed = have ? have.spoken_sha256 ?? sha(s.text) : null;
    // A clip voiced from the figures before speak_numbers.mjs (the plain performance) stays up to
    // date until voices.json `respeak_numbers` asks for it again: re-voicing is spending the owner approves.
    const asSaid = performed === (s.spoken_sha256 ?? sha(s.text))
      || (!respeaks(config.respeak_numbers, s) && s.spoken_plain_sha256 != null && performed === s.spoken_plain_sha256);
    const upToDate = have?.settings_sha256 === v.settings_sha256 && asSaid;
    const t = trims.get(`${s.jaunt}/${s.part}:${s.id}`);
    if (upToDate) current.push({ ...s, voice: v });
    else if (!t) todo.push({ ...s, voice: v });
    else {
      const source = index?.clips?.[clipKey(t.from_text_sha256, s.speaker, s.narrator ?? DEFAULT_NARRATOR)];
      if (!source || source.text_sha256 !== t.from_text_sha256) skipped.push({ ...s, reason: 'trim: its source clip is not in the index' });
      else if (source.settings_sha256 !== v.settings_sha256) skipped.push({ ...s, reason: 'trim: its source clip was voiced with other settings' });
      else trim.push({ ...s, voice: v, source, end_s: t.end_s });
    }
  }
  return { todo, current, skipped, trim, chars: todo.reduce((n, s) => n + (s.spoken ?? s.text).length, 0) };
}

/** An MPEG-1 Layer III recording cut to its first `seconds`, on a whole frame: no re-encoding. The
 *  ID3 tag and the encoder's Info/Xing frame (whose counts would be stale) are dropped, so a
 *  constant-bitrate clip's length reads true from its bytes (narration.js clipSeconds). */
export function cutMp3(bytes, seconds) {
  let at = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    at = 10 + ((bytes[6] & 127) << 21 | (bytes[7] & 127) << 14 | (bytes[8] & 127) << 7 | (bytes[9] & 127)) + (bytes[5] & 0x10 ? 10 : 0);
  }
  const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], RATE = [44100, 48000, 32000];
  const frames = [];
  let kept = 0, rate = 0;
  while (at + 4 <= bytes.length) {
    const [b0, b1, b2] = [bytes[at], bytes[at + 1], bytes[at + 2]];
    if (b0 !== 0xff || (b1 & 0xfe) !== 0xfa) throw Error(`cutMp3: not an MPEG-1 Layer III frame at byte ${at}`);
    const kbps = KBPS[b2 >> 4], sr = RATE[(b2 >> 2) & 3];
    if (!kbps || !sr) throw Error(`cutMp3: unsupported frame header at byte ${at}`);
    if (rate && sr !== rate) throw Error('cutMp3: the sample rate changes inside the clip');
    rate = sr;
    const len = Math.floor(144000 * kbps / sr) + ((b2 >> 1) & 1);
    const frame = bytes.subarray(at, at + len);
    const side = (bytes[at + 3] >> 6) === 3 ? 17 : 32;
    const tag = Buffer.from(frame.subarray(4 + side, 8 + side)).toString('latin1');
    at += len;
    if (!frames.length && !kept && (tag === 'Info' || tag === 'Xing')) continue;
    if (kept * 1152 / sr >= seconds) break;
    frames.push(frame); kept++;
  }
  if (kept * 1152 / rate < seconds) throw Error(`cutMp3: the clip is shorter than ${seconds} s`);
  return Buffer.concat(frames);
}

/** Make the trims: fetch each source clip from the media host and cut it. */
export async function trimClips(work, index, out, { fetcher = fetch, base = publicBase(), now = () => new Date().toISOString() } = {}) {
  const dir = path.join(out, 'narration');
  fs.mkdirSync(dir, { recursive: true });
  const clips = { ...index.clips }, made = [];
  for (const s of work) {
    const r = await fetcher(new URL(s.source.file, base), { cache: 'no-store' });
    if (!r.ok) throw Error(`trim ${s.jaunt}/${s.part}:${s.id}: source ${s.source.file} HTTP ${r.status}`);
    const source = Buffer.from(await r.arrayBuffer());
    if (sha(source) !== s.source.sha256) throw Error(`trim ${s.jaunt}/${s.part}:${s.id}: source bytes differ from the index`);
    const bytes = cutMp3(source, s.end_s), digest = sha(bytes), file = `narration/${digest}.mp3`;
    fs.writeFileSync(path.join(out, file), bytes);
    const { generated, file: _f, bytes: _b, sha256: _s, ...from } = s.source;
    clips[s.key] = { ...from, text_sha256: s.text_sha256, file, bytes: bytes.length, sha256: digest,
      jaunt: s.jaunt, scene: s.scene, part: s.part, part_id: s.id, chars: (s.spoken ?? s.text).length,
      spoken_sha256: s.spoken_sha256 ?? sha(s.text), directed: !!s.directed,
      trimmed_from: s.source.file, end_s: s.end_s, provider: 'ElevenLabs text to speech, its end cut off', generated: now() };
    made.push(file);
    console.log(`trimmed ${s.jaunt}/${s.part}:${s.id} from ${s.source.file} at ${s.end_s} s → ${file} ${bytes.length} bytes`);
  }
  return { index: { ...index, clips }, made };
}

/** The longest start of the plan (in its order) that fits `budget` characters; a clip is never
 *  split, and one that does not fit ends the batch so the order is kept. */
export function takeWithin(todo, budget) {
  let chars = 0, i = 0;
  for (; i < todo.length; i++) {
    const n = (todo[i].spoken ?? todo[i].text).length;
    if (chars + n > budget) break;
    chars += n;
  }
  return { batch: todo.slice(0, i), rest: todo.slice(i), chars };
}

async function readIndex(where, fetcher = fetch) {
  if (where && !/^https?:/.test(where)) return fs.existsSync(where) ? read(where) : { version: 1, clips: {} };
  const url = where ?? new URL(INDEX_PATH, publicBase()).href;
  const r = await fetcher(url, { cache: 'no-store' });
  if (r.status === 404 || r.status === 403) return { version: 1, clips: {} };   // nothing voiced yet
  if (!r.ok) throw Error(`narration index: HTTP ${r.status} from ${url}`);
  const index = await r.json();
  if (index?.version !== 1 || typeof index.clips !== 'object') throw Error('narration index: unknown shape');
  return index;
}

export async function listVoices(key, fetcher = fetch) {
  const r = await fetcher(`${API}/v1/voices`, { headers: { 'xi-api-key': key } });
  if (!r.ok) throw Error(`ElevenLabs voices: HTTP ${r.status} ${await r.text().catch(() => '')}`.trim());
  return (await r.json()).voices.map(v => ({ name: v.name, id: v.voice_id, category: v.category }));
}

/**
 * Voices designed (ElevenLabs Voice Design) from a written description, voices.json `designs`
 * {"<voice name>": {description, text}}, and saved to the account under that name, which voices.json
 * may then name. A name the account already has is left alone, so a design is made once. Returns a
 * line per design. (2026-12-03: Voice Design refuses a child's voice, so the children speak in
 * the youngest stock voices.)
 */
export async function designVoices(key, designs, fetcher = fetch) {
  const have = new Set((await listVoices(key, fetcher)).map(v => v.name.trim().toLowerCase()));
  const out = [];
  for (const [name, d] of Object.entries(designs ?? {})) {
    if (have.has(name.trim().toLowerCase())) { out.push(`  ${name}: already in the account`); continue; }
    try {
      const r = await fetcher(`${API}/v1/text-to-voice/design`, { method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_description: d.description, text: d.text, model_id: d.model_id ?? 'eleven_multilingual_ttv_v2' }) });
      if (!r.ok) throw Error(`design HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 400)}`);
      const preview = (await r.json()).previews?.[0];
      if (!preview?.generated_voice_id) throw Error('design: no preview came back');
      const c = await fetcher(`${API}/v1/text-to-voice`, { method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_name: name, voice_description: d.description, generated_voice_id: preview.generated_voice_id }) });
      if (!c.ok) throw Error(`save HTTP ${c.status} ${(await c.text().catch(() => '')).slice(0, 400)}`);
      out.push(`  ${name}: designed and saved as ${(await c.json()).voice_id}`);
    } catch (e) { out.push(`  ${name}: FAILED ${e.message}`); }
  }
  return out;
}

/** The shared Voice Library, searched (the owner, 2026-12-03: "help me find the children voices"):
 *  each term once, the voices found, most used first, with what the library says of them. */
export async function searchLibrary(key, terms, fetcher = fetch) {
  const seen = new Map();
  for (const term of terms) {
    const u = new URL(`${API}/v1/shared-voices`);
    u.searchParams.set('page_size', '100'); u.searchParams.set('search', term);
    const r = await fetcher(u, { headers: { 'xi-api-key': key } });
    if (!r.ok) throw Error(`shared voices "${term}": HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 300)}`);
    for (const v of (await r.json()).voices ?? []) if (!seen.has(v.voice_id)) seen.set(v.voice_id, { ...v, term });
  }
  return [...seen.values()].sort((a, b) => (b.cloned_by_count ?? 0) - (a.cloned_by_count ?? 0));
}

/** Voices taken from the shared Voice Library into the account (voices.json `library`:
 *  {"<name in the account>": {owner, voice_id}}), once each: a name the account has is left. */
export async function addLibraryVoices(key, library, fetcher = fetch) {
  const have = new Set((await listVoices(key, fetcher)).map(v => v.name.trim().toLowerCase()));
  const out = [];
  for (const [name, v] of Object.entries(library ?? {})) {
    if (have.has(name.trim().toLowerCase())) { out.push(`  ${name}: already in the account`); continue; }
    const r = await fetcher(`${API}/v1/voices/add/${encodeURIComponent(v.owner)}/${encodeURIComponent(v.voice_id)}`, { method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ new_name: name }) });
    out.push(r.ok ? `  ${name}: added as ${(await r.json()).voice_id}` : `  ${name}: FAILED HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 300)}`);
  }
  return out;
}

/** Samples to hear before choosing a direction (data/narration/samples.json; the owner, 2026-12-03:
 *  "is there anything we can do in direction etc to make them sound less modern"): each voice says
 *  its kind's lines once in every direction ({label, tag?, voice_settings?}), written as
 *  <voice>-<direction>-<n>.mp3 into `out`. Nothing is indexed or uploaded to the media host. */
export async function sampleVoices(key, config, samples, out, { fetcher = fetch, names = null } = {}) {
  fs.mkdirSync(out, { recursive: true });
  const made = [];
  let chars = 0;
  for (const [label, v] of Object.entries(samples.voices ?? {})) {
    for (const d of samples.directions ?? [{ label: 'plain' }]) {
      const entry = { voice: v.voice, voice_settings: d.voice_settings };
      const resolved = voiceFor({ ...config, voices: { sample: entry } }, 'sample', names);
      if (resolved.missing) { made.push(`  ${label} ${d.label}: skipped, ${resolved.missing}`); continue; }
      const lines = samples.lines?.[v.kind] ?? [];
      for (const [i, line] of lines.entries()) {
        const spoken = d.tag ? `${d.tag} ${line}` : line;
        const bytes = await synthesize(key, { jaunt: 'sample', id: `${label}-${d.label}-${i + 1}`, voice: resolved, spoken }, fetcher);
        const file = `${label}-${d.label}-${i + 1}.mp3`;
        fs.writeFileSync(path.join(out, file), bytes);
        chars += spoken.length;
        made.push(`  ${file} · ${d.tag ?? '(no tag)'} · ${JSON.stringify(d.voice_settings ?? {})} · "${line}"`);
      }
    }
  }
  return { made, chars };
}

/** The account's ElevenLabs quota (T-3696): credits used this billing period, its limit and when it
 *  resets. A key without the user_read permission gets null, and the run says so; it never fails a
 *  run, which still voices. Asked before and after voicing, the difference is what the run spent. */
export async function quota(key, fetcher = fetch) {
  try {
    const r = await fetcher(`${API}/v1/user/subscription`, { headers: { 'xi-api-key': key } });
    if (!r.ok) return { error: `HTTP ${r.status}` };
    const q = await r.json();
    if (!Number.isFinite(q.character_count) || !Number.isFinite(q.character_limit)) return { error: 'unknown shape' };
    return { tier: q.tier ?? null, used: q.character_count, limit: q.character_limit,
      resets: Number.isFinite(q.next_character_count_reset_unix) ? new Date(q.next_character_count_reset_unix * 1000).toISOString() : null };
  } catch (e) { return { error: e.message }; }
}
export const quotaLine = (q, when) => (q.error ? `ElevenLabs quota ${when}: not readable (${q.error}; the key needs the user_read permission)`
  : `ElevenLabs quota ${when}: ${q.used} of ${q.limit} credits used this period (${q.limit - q.used} left${q.tier ? `, plan ${q.tier}` : ''}${q.resets ? `, resets ${q.resets}` : ''})`);

export async function synthesize(key, script, fetcher = fetch, { tries = 4, wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const { voice_id, output_format, ...body } = script.voice.params;
  for (let attempt = 1; ; attempt++) {
    const r = await fetcher(`${API}/v1/text-to-speech/${encodeURIComponent(voice_id)}?output_format=${encodeURIComponent(output_format)}`, {
      method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text: script.spoken ?? script.text, ...body }) });
    if (r.ok) {
      const bytes = Buffer.from(await r.arrayBuffer());
      if (bytes.length < 1000) throw Error(`${script.jaunt}/${script.id}: ElevenLabs returned ${bytes.length} bytes`);
      return bytes;
    }
    const detail = await r.text().catch(() => '');
    if ((r.status === 429 || r.status >= 500) && attempt < tries) { await wait(2000 * 2 ** attempt); continue; }
    throw Error(`${script.jaunt}/${script.id}: ElevenLabs HTTP ${r.status} ${detail.slice(0, 300)}`.trim());
  }
}

/** Voice the plan into out/narration/, and write the index the upload ends with. */
export async function voice(work, index, out, key, { fetcher = fetch, now = () => new Date().toISOString(), narrators = null, made: before = [], concurrency = 1 } = {}) {
  const dir = path.join(out, 'narration');
  fs.mkdirSync(dir, { recursive: true });
  const next = { version: 1, updated: now(), clips: { ...index.clips } }, made = [...before];
  if (narrators) next.narrators = narrators;
  let stopped = null;
  // T-3553 (the owner, 2026-11-30: "cover all this in parallel"): up to `concurrency` clips are
  // asked for at once (voices.json `concurrency`, under the plan's limit), each indexed in the
  // plan's order. T-3696: a clip ElevenLabs refuses (out of credits, most likely) ends the run: no
  // more are asked for, but what was already voiced is paid for, and is kept, indexed and uploaded.
  const got = new Array(work.length).fill(null);
  let at = 0;
  const lane = async () => {
    while (!stopped && at < work.length) {
      const i = at++, s = work[i];
      try { got[i] = await synthesize(key, s, fetcher); } catch (e) { stopped ??= { at: `${s.jaunt}/${s.part}:${s.id}`, error: e.message }; }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, Math.floor(concurrency) || 1)) }, lane));
  let chars = 0;
  for (const [i, s] of work.entries()) {
    const bytes = got[i];
    if (!bytes) continue;
    const digest = sha(bytes), file = `narration/${digest}.mp3`;
    fs.writeFileSync(path.join(out, file), bytes);
    next.clips[s.key] = { text_sha256: s.text_sha256, file, bytes: bytes.length, sha256: digest,
      jaunt: s.jaunt, scene: s.scene, part: s.part, part_id: s.id, speaker: s.speaker, ...(s.narrator ? { narrator: s.narrator } : {}), chars: (s.spoken ?? s.text).length,
      spoken_sha256: s.spoken_sha256 ?? sha(s.text), directed: !!s.directed,
      voice_id: s.voice.params.voice_id, voice: s.voice.voice_name, model_id: s.voice.params.model_id,
      output_format: s.voice.params.output_format, settings_sha256: s.voice.settings_sha256,
      provider: 'ElevenLabs text to speech', generated: now() };
    made.push(file);
    chars += (s.spoken ?? s.text).length;
    console.log(`voiced ${s.jaunt}/${s.part}:${s.id} (${s.narrator ? `narrator ${s.narrator}` : s.speaker}, ${(s.spoken ?? s.text).length} chars${s.directed ? ', directed' : ''}) → ${file} ${bytes.length} bytes`);
  }
  fs.writeFileSync(path.join(out, INDEX_PATH), JSON.stringify(next, null, 1) + '\n');
  fs.writeFileSync(path.join(out, 'made.json'), JSON.stringify(made) + '\n');
  return { index: next, made, stopped, voiced: made.length - before.length, chars };
}

/** After upload: every made clip and the index are served, whole, from the public host. */
/** The public host turns a burst away with 429 now and then (2026-12-03: the index, after 1,940
 *  clips): a fetch that meets 429 or a 5xx waits and asks again, four more times. */
export const patient = (fetcher, waits = [2000, 5000, 15000, 30000]) => async (url, o) => {
  for (let i = 0; ; i++) {
    const r = await fetcher(url, o);
    if (!(r.status === 429 || r.status >= 500) || i >= waits.length) return r;
    await new Promise(res => setTimeout(res, waits[i]));
  }
};

export async function verify(out, base = publicBase(), fetch0 = fetch) {
  const fetcher = patient(fetch0);
  const made = read(path.join(out, 'made.json')), local = read(path.join(out, INDEX_PATH)), errors = [];
  // T-3553: sixteen fetched at once (one at a time took 9 minutes for 2,027 clips).
  let at = 0;
  const lane = async () => {
    while (at < made.length) {
      const file = made[at++];
      const r = await fetcher(new URL(file, base), { cache: 'no-store' });
      const bytes = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      if (!bytes) errors.push(`${file}: HTTP ${r.status}`);
      else if (sha(bytes) !== path.basename(file, '.mp3')) errors.push(`${file}: served bytes differ`);
    }
  };
  await Promise.all(Array.from({ length: 16 }, lane));
  const served = await readIndex(new URL(INDEX_PATH, base).href, fetcher);
  for (const k of Object.keys(local.clips)) if (served.clips[k]?.file !== local.clips[k].file) errors.push(`index: ${k} not served`);
  return errors;
}

function report(p, scripts, config) {
  const name = s => (s.narrator ? `Narrator (${config.narrators[s.narrator]?.label ?? s.narrator})` : config.speaker_names?.[s.speaker] ?? s.speaker);
  const voiceOf = s => (s.voice ? ` · voice "${s.voice.voice_name}"` : '');
  const lines = [`Narration plan: ${scripts.length} scripts in ${new Set(scripts.map(s => s.jaunt)).size} jaunt(s);`
    + ` ${p.current.length} already voiced, ${(p.trim ?? []).length} to trim, ${p.todo.length} to voice (${p.chars} characters), ${p.skipped.length} skipped.`];
  for (const s of p.trim ?? []) lines.push(`  trim    ${s.jaunt}/${s.part}:${s.id}  ${name(s)}  cut from ${s.source.file} at ${s.end_s} s, 0 characters`);
  for (const s of p.todo) lines.push(`  voice   ${s.jaunt}/${s.part}:${s.id}  ${name(s)}${voiceOf(s)}  ${(s.spoken ?? s.text).length} chars${s.directed ? ' (directed)' : ''}`);
  for (const s of p.current) lines.push(`  have    ${s.jaunt}/${s.part}:${s.id}  ${name(s)}${voiceOf(s)}`);
  for (const s of p.skipped) lines.push(`  skip    ${s.jaunt}/${s.part}:${s.id}  ${name(s)}: ${s.reason}`);
  return lines.join('\n');
}

async function main(argv) {
  const has = f => argv.includes(f), arg = f => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
  const key = process.env.ELEVENLABS_API_KEY || null, summary = process.env.GITHUB_STEP_SUMMARY;
  // The step summary holds 1 MB: a long plan is cut there (the log keeps it whole).
  const note = text => { console.log(text); if (summary) fs.appendFileSync(summary, '```\n' + (text.length > 60000 ? `${text.slice(0, 60000)}\n… (cut; the run log has it all)` : text) + '\n```\n'); };
  if (has('--list-voices')) {
    if (!key) throw Error('--list-voices needs ELEVENLABS_API_KEY');
    const voices = await listVoices(key);
    note(['Your ElevenLabs voices (name · id · kind):', ...voices.map(v => `  ${v.name} · ${v.id} · ${v.category}`)].join('\n'));
    return;
  }
  if (has('--design-voices')) {
    if (!key) throw Error('--design-voices needs ELEVENLABS_API_KEY');
    const lines = await designVoices(key, loadConfig().designs);
    note(['Designed voices:', ...lines].join('\n'));
    if (lines.some(l => l.includes('FAILED'))) throw Error('a voice design failed (above)');
    return;
  }
  if (has('--add-voices')) {
    if (!key) throw Error('--add-voices needs ELEVENLABS_API_KEY');
    const lines = await addLibraryVoices(key, loadConfig().library);
    note(['Voices from the library:', ...lines].join('\n'));
    if (lines.some(l => l.includes('FAILED'))) throw Error('a library voice was not added (above)');
    return;
  }
  if (has('--sample-voices')) {
    if (!key) throw Error('--sample-voices needs ELEVENLABS_API_KEY');
    const out = arg('--out'); if (!out) throw Error('--sample-voices needs --out DIR');
    const config = loadConfig();
    note(['Voices from the library:', ...await addLibraryVoices(key, config.library)].join('\n'));
    const names = new Map((await listVoices(key)).map(v => [v.name.replace(/\s+/g, ' ').trim().toLowerCase(), v.id]));
    const { made, chars } = await sampleVoices(key, config, read(path.join(ROOT, 'data/narration/samples.json')), out, { names });
    note([`Samples (${chars} characters):`, ...made].join('\n'));
    return;
  }
  if (has('--search-voices')) {
    if (!key) throw Error('--search-voices needs ELEVENLABS_API_KEY');
    const terms = (arg('--search-voices') ?? 'child').split(',').map(t => t.trim()).filter(Boolean);
    const found = await searchLibrary(key, terms);
    const row = v => [`  ${v.name} · ${v.voice_id} · owner ${v.public_owner_id} · ${v.gender ?? '?'}/${v.age ?? '?'}/${v.accent ?? '?'} · ${v.language ?? ''} · ${v.descriptive ?? ''} · ${v.use_case ?? ''} · ${v.category ?? ''} · used by ${v.cloned_by_count ?? 0} · free ${v.free_users_allowed} · term "${v.term}"`,
      `      ${String(v.description ?? '').replace(/\s+/g, ' ').slice(0, 300)}`, `      preview ${v.preview_url ?? ''}`].join('\n');
    note([`Voice Library (${found.length} voices for ${terms.join(', ')}):`, ...found.map(row)].join('\n'));
    return;
  }
  if (has('--quota')) {
    if (!key) throw Error('--quota needs ELEVENLABS_API_KEY');
    note(quotaLine(await quota(key), 'now'));
    return;
  }
  if (has('--verify')) {
    const errors = await verify(arg('--verify'));
    if (errors.length) throw Error(`NARRATION VERIFY FAIL\n${errors.join('\n')}`);
    note('NARRATION VERIFY PASS — every new clip and the index are served from the media host');
    return;
  }
  const config = loadConfig();
  const scripts = await scriptsFor(config, { only: arg('--jaunt') });
  const stale = directionProblems(scripts, Object.fromEntries(jauntIds(config).map(id => [id, loadDirection(id)])));
  if (stale.length) note(['Direction set aside (the plain words are voiced instead):', ...stale.map(x => `  ${x}`)].join('\n'));
  const index = await readIndex(arg('--index'));
  const names = key && [...Object.values(config.voices), ...Object.values(config.narrators)].some(v => (typeof v === 'string' ? v : v?.voice) && !looksLikeId(typeof v === 'string' ? v : v.voice))
    ? new Map((await listVoices(key)).map(v => [v.name.replace(/\s+/g, ' ').trim().toLowerCase(), v.id])) : null;
  const production = productionScripts(scripts, config);
  if (production.length !== scripts.length) note('Existing alternate editions are playback only.');
  const p = plan(production, config, index, names, loadTrims());
  note(report(p, production, config));
  const before = key ? await quota(key) : null;
  if (before) note(quotaLine(before, 'before this run'));
  const max = Number(arg('--max-chars') ?? config.max_chars_per_run);
  if (has('--voice')) {
    const out = arg('--out'); if (!out) throw Error('--voice needs --out DIR');
    let start = index, trimmed = [];
    if (p.trim.length) {
      ({ index: start, made: trimmed } = await trimClips(p.trim, index, out));
      note(`Trimmed ${trimmed.length} clip(s) from clips already voiced, 0 characters.`);
    }
    const narrators = { default: DEFAULT_NARRATOR, choices: Object.fromEntries(Object.entries(config.narrators).map(([id, n]) => [id, n.label ?? id])) };
    const writeOnly = async () => { await voice([], start, out, key, { narrators, made: trimmed }); };
    if (!p.todo.length) {
      fs.mkdirSync(out, { recursive: true });
      if (trimmed.length) await writeOnly(); else fs.writeFileSync(path.join(out, 'made.json'), '[]\n');
      note('Nothing to voice.'); return;
    }
    if (!key) throw Error('--voice needs ELEVENLABS_API_KEY');
    // T-3696 (the owner, 2026-11-19: "work towards the full budget"): a run voices the plan in
    // order (voices.json's jaunt order, which is the budget plan's) up to the per-run cap and what
    // the quota has left above its reserve; the rest waits for the next run, which takes up
    // where this one stopped. A run never fails for want of credits.
    const left = before && !before.error ? before.limit - before.used - (config.quota_reserve ?? 0) : Infinity;
    const { batch, rest, chars } = takeWithin(p.todo, Math.min(max, left));
    if (rest.length) note(`Over ${Math.min(max, left) === max ? `the ${max}-character cap per run` : `what the quota has left (${Math.max(0, left)} above the ${config.quota_reserve ?? 0} reserve)`}: `
      + `${rest.length} clip(s), ${rest.reduce((n, s) => n + (s.spoken ?? s.text).length, 0)} characters, wait for the next run:\n`
      + [...new Set(rest.map(s => s.jaunt))].map(j => `  ${j}`).join('\n'));
    if (!batch.length) {
      fs.mkdirSync(out, { recursive: true });
      if (trimmed.length) await writeOnly(); else fs.writeFileSync(path.join(out, 'made.json'), '[]\n');
      note('Nothing voiced this run.'); return;
    }
    const { voiced, stopped, chars: spent } = await voice(batch, start, out, key, { narrators, made: trimmed, concurrency: config.concurrency ?? 1 });
    note(`Voiced ${voiced} clip(s), ${spent} characters.`);
    if (stopped) {
      note(`Stopped at ${stopped.at}: ${stopped.error}. The ${voiced} clip(s) voiced before it are kept and uploaded; the other ${batch.length - voiced} wait for the next run.`);
      if (!voiced && !trimmed.length) throw Error(`nothing voiced: ${stopped.error}`);
      console.log(`::warning::narration stopped early at ${stopped.at} (${stopped.error.slice(0, 160)})`);
    }
    const after = await quota(key);
    note(quotaLine(after, 'after this run'));
    if (!before.error && !after.error) note(`This run used ${after.used - before.used} ElevenLabs credits (${spent} characters sent).`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
}
