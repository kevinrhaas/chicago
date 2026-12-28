#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * build_lip_timings.mjs — the timed sounds of every recorded line a person of the town says
 * (T-4301, People H15), as the files renderers/web/js/human-lip-timings.js reads:
 * data/lips/<set>.json, one for each set of recordings.
 *
 *   node tools/build_lip_timings.mjs --index index.json --clips DIR --list lines.json   the lines, for a second listener
 *   v/bin/python tools/lips/word_times.py lines.json words.json                         when it hears each word
 *   node tools/build_lip_timings.mjs --index index.json --clips DIR --words words.json  build them (--jobs 4)
 *   node tools/build_lip_timings.mjs --check                                      check what is there
 *
 * `--index` is the narration index and `--clips` a folder of its recordings (both are on the
 * media host, tools/audio-hosting.json, not in the repository). Each person's own line (not the
 * narrator's, nor a street voice shared by many) is aligned to the words that were sent to the
 * voice for it (tools/align_line.mjs, tools/narrate_jaunts.mjs) and written under the SHA-256 of
 * its recording: { version, how, lang, sounds, lines: { sha256: text } } (decodeTiming says how
 * the text is read; times are to a hundredth of a second). Each word is held to where the second
 * listener, a speech recogniser, hears it (WORDS), so a line cannot slip by a word.
 *
 * Nobody has listened to them line by line, so a line must pass these or it is left out, and its
 * speaker's mouth goes on following the voice's loudness:
 *   score     how well the recording fits its words (align_line.mjs) at least BAR.score
 *   words     at least 1 - BAR.off of its words begin where the second listener hears them
 *   dips      its p and b closures are quiet beside their vowels, at least BAR.dips of them (lines
 *             with BAR.min or more)
 */
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { align, phonesOf, readAudio } from './align_line.mjs';
import { timingTrack } from '../renderers/web/js/human-visemes.js';
import { LIP_DIGITS, LIP_SETS, LIP_TIMING, decodeTiming } from '../renderers/web/js/human-lip-timings.js';

const DIR = fileURLToPath(new URL('../data/lips/', import.meta.url));
export const BAR = Object.freeze({ score: -9.5, off: .05, dips: .5, min: 5 });
/** The second listener hears a word's first letter `late_s` after its sound begins (the middle of
 *  9,626 words); a word it is at least `sure` of begins within `give_s` of that, and one that ends
 *  up more than `off_s` from it is off. */
export const WORDS = Object.freeze({ late_s: .05, sure: .5, give_s: .12, off_s: .15 });
const TICK = LIP_TIMING.tick_s;
const HOW = 'Found by machine from each recording and its words (tools/align_line.mjs); not checked line by line by a person listening.';

/** A `timing`'s sounds as text: every sound and pause a letter and its length in ticks. */
export function encodeTiming(phones, sounds) {
  const letter = (p) => { let i = sounds.indexOf(p); if (i < 0) { i = sounds.length; sounds.push(p); } if (i >= LIP_DIGITS.length) throw Error('too many sounds'); return LIP_DIGITS[i]; };
  let out = '', at = 0;
  const put = (s, to) => { for (let n = to - at; n > 0; n -= 64) out += letter(s) + LIP_DIGITS[Math.min(64, n) - 1]; at = Math.max(at, to); };
  for (const [s, e, phone] of phones) {
    const p = String(phone).toUpperCase().replace(/[012]$/, '');
    put('SIL', Math.round(s / TICK));
    put(p === 'SP' ? 'SIL' : p, Math.max(at + 1, Math.round(e / TICK)));
  }
  return out;
}

/**
 * The share of a line's p and b closures that are quiet: their first 50 ms under half as loud as
 * the vowel beside them. (An m is left out: hummed through shut lips, it is as loud as a vowel.)
 * Over one line in four of these recordings 82 in 100 are quiet; the same places read 120 ms
 * early or late, 16 in 100. BAR.dips is half way between the two.
 */
export function dips(pcm, rate, phones) {
  const rms = (a, b) => { let s = 0, n = 0; for (let i = Math.max(0, Math.round(a * rate)); i < Math.min(pcm.length, Math.round(b * rate)); i++) { s += pcm[i] ** 2; n++; } return Math.sqrt(s / Math.max(1, n)); };
  let n = 0, hit = 0;
  for (let i = 1; i + 1 < phones.length; i++) {
    const [a, b, phone] = phones[i], vowels = [phones[i - 1], phones[i + 1]].filter(p => /^[AEIOUaeiou]/.test(p[2]));
    if (!/^[PBpb]$/.test(phone) || !vowels.length) continue;
    n++; if (rms(a, Math.min(b, a + .05)) < .5 * Math.max(...vowels.map(v => rms(v[0], v[1])))) hit++;
  }
  return { n, share: n ? hit / n : 1 };
}

/** How far each word anchored begins from its anchor (s), in a timing of `words` (align_line.mjs phonesOf). */
export function wordsOff(phones, words, anchors) {
  const spoken = phones.filter(p => p[2] !== 'SIL' && p[2] !== 'sil'), out = [];
  let i = 0;
  words.forEach((w, k) => { if (anchors[k] && spoken[i]) out.push(Math.abs(spoken[i][0] - anchors[k].at)); i += w.phones.length; });
  return out;
}

/** What is wrong with the files in data/lips, as a list (empty: nothing). */
export function checkLips(dir = DIR) {
  const bad = [], have = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
  if (have.join() !== [...LIP_SETS].sort().join()) bad.push(`the files (${have.join(', ')}) are not LIP_SETS`);
  let lines = 0;
  for (const set of have) {
    const f = JSON.parse(fs.readFileSync(path.join(dir, `${set}.json`), 'utf8'));
    if (f.version !== LIP_TIMING.version || f.sounds?.[0] !== 'SIL' || !f.how) { bad.push(`${set}: not a version ${LIP_TIMING.version} file`); continue; }
    for (const [sha, text] of Object.entries(f.lines)) {
      const timing = decodeTiming(text, f.sounds, f.lang), track = timing && timingTrack(timing);
      if (!/^[0-9a-f]{64}$/.test(sha) || !track || track.error) bad.push(`${set} ${sha.slice(0, 12)}: ${track?.error ?? 'does not read'}`);
      lines++;
    }
  }
  return { bad, lines, sets: have.length };
}

if (!isMainThread && workerData?.lips) {
  for (const { file, text, lang, heard, ...line } of workerData.lips) {
    try {
      const { pcm, rate } = readAudio(file), anchors = heard?.map(w => (w && w[2] >= WORDS.sure ? { at: Math.max(0, w[0] - WORDS.late_s), give: WORDS.give_s } : null));
      const r = align(pcm, rate, text, { lang, anchors });
      parentPort.postMessage({ ...line, lang, error: r.error, score: r.score, phones: r.timing?.phones,
        words: r.error || !anchors ? null : wordsOff(r.timing.phones, phonesOf(text, lang), anchors), dips: r.error ? null : dips(pcm, rate, r.timing.phones) });
    } catch (e) { parentPort.postMessage({ ...line, error: e.message }); }
  }
}

async function main() {
  const arg = (name, or) => { const i = process.argv.indexOf(name); return i < 0 ? or : process.argv[i + 1]; };
  if (process.argv.includes('--check')) {
    const { bad, lines, sets } = checkLips();
    if (bad.length) { console.error(`FAIL lip timings:\n  ${bad.slice(0, 20).join('\n  ')}`); process.exit(1); }
    console.log(`PASS lip timings: ${lines} lines in ${sets} files, every one reads as a track`);
    return;
  }
  const index = arg('--index'), clips = arg('--clips');
  if (!index || !clips) { console.log('usage: build_lip_timings.mjs --index index.json --clips DIR [--jobs 4] | --check'); process.exit(2); }
  const N = await import('./narrate_jaunts.mjs');
  const scripts = new Map((await N.scriptsFor(N.loadConfig(), {})).map(s => [s.key, s])), todo = [];
  for (const [key, c] of Object.entries(JSON.parse(fs.readFileSync(index, 'utf8')).clips)) {
    const s = scripts.get(key);
    if (!s || !c.speaker || c.speaker === 'narrator' || c.speaker.startsWith('street:')) continue;
    todo.push({ set: c.jaunt, sha: c.sha256, file: path.join(clips, path.basename(c.file)), text: s.spoken ?? s.text, lang: s.lang ?? 'en' });
  }
  if (arg('--list')) {
    fs.writeFileSync(arg('--list'), JSON.stringify(todo.map(l => ({ sha: l.sha, file: path.resolve(l.file), words: phonesOf(l.text, l.lang).map(w => String(w.word)) }))));
    console.log(`${todo.length} lines listed`); return;
  }
  const words = arg('--words') ? JSON.parse(fs.readFileSync(arg('--words'), 'utf8')) : {};
  for (const l of todo) l.heard = words[l.sha] ?? null;
  const jobs = Math.max(1, Number(arg('--jobs', 4))), done = [];
  await Promise.all(Array.from({ length: jobs }, (_, k) => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { lips: todo.filter((_, i) => i % jobs === k) } });
    w.on('message', m => done.push(m)); w.on('error', reject); w.on('exit', resolve);
  })));
  const sets = new Map(), left = [];
  for (const r of done.sort((a, b) => (a.sha < b.sha ? -1 : 1))) {
    const why = r.error ?? (r.score < BAR.score ? `score ${r.score}`
      : r.words?.length && r.words.filter(x => x > WORDS.off_s).length > BAR.off * r.words.length ? `${r.words.filter(x => x > WORDS.off_s).length} of ${r.words.length} words not where they are heard` : r.dips.n >= BAR.min && r.dips.share < BAR.dips ? `quiet at ${(r.dips.share * 100).toFixed(0)}% of ${r.dips.n} closures` : null);
    if (why) { left.push(`${r.set} ${r.sha.slice(0, 12)}: ${why}`); continue; }
    const f = sets.get(r.set) ?? { version: LIP_TIMING.version, how: HOW, lang: r.lang, sounds: ['SIL'], lines: {} };
    if (f.lang !== r.lang) throw Error(`${r.set}: two languages in one set`);
    sets.set(r.set, f);
    f.lines[r.sha] = encodeTiming(r.phones, f.sounds);
  }
  fs.mkdirSync(DIR, { recursive: true });
  for (const [set, f] of sets) fs.writeFileSync(path.join(DIR, `${set}.json`), `${JSON.stringify(f).replace(/("[0-9a-f]{64}":)/g, '\n$1')}\n`);
  const dip = done.filter(r => r.dips?.n >= BAR.min).map(r => r.dips.share).sort((a, b) => a - b);
  console.log(`${done.length - left.length} of ${done.length} lines written to ${sets.size} files; quiet at their p and b closures: lowest line ${(dip[0] * 100).toFixed(0)}%, middle ${(dip[dip.length >> 1] * 100).toFixed(0)}%`);
  const off = done.flatMap(r => r.words ?? []).sort((a, b) => a - b), q = x => `${Math.round(off[Math.floor((off.length - 1) * x)] * 1000)} ms`;
  if (off.length) console.log(`${off.length} words against the second listener: middle ${q(.5)}, 95 in 100 within ${q(.95)}, 99 within ${q(.99)}`);
  for (const l of left) console.log(`  left on loudness: ${l}`);
}
if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
