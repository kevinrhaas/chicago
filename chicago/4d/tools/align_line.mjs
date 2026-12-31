#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * align_line.mjs — the timed sounds of a recorded line, from its audio and its words
 * (T-4301, People H15).
 *
 * renderers/web/js/human-visemes.js moves a host's lips and jaw sound by sound where a clip in
 * the narration index carries `timing` ({ lang, reviewed, phones: [[start_s, end_s, phone]] }),
 * but nothing made those timings: no recorded host line had any. This finds them, with no
 * model to download and nothing to install (ffmpeg decodes a clip that is not already a WAV):
 *
 *   phonesOf(text, lang)       the line's words as sounds: English from tools/lips/lexicon_en.txt
 *                              (CMUdict through Flite, every word of the English jaunts) with
 *                              letter rules for a word it lacks; Spanish by its spelling rules.
 *                              Figures are said as words first (speak_numbers.mjs), as they were
 *                              to the voice, and [tags] of direction are not words.
 *   features(pcm, rate)        every 10 ms: loudness (relative to the line's own speech), how
 *                              much of it is above 2.5 kHz (hiss) and below 350 Hz (a voice bar,
 *                              a nasal hum), whether it is voiced, and how fast loudness changes.
 *   align(pcm, rate, text)     a left-to-right hidden Markov model of the line's sounds (a stop
 *                              is a closure and its release; a pause may come between any two
 *                              words and is likely at punctuation), each sound's kind a Gaussian
 *                              over those features, found by Viterbi and re-estimated on the line
 *                              itself three times, so it fits this voice and this recording.
 *                              Returns a `timing` (reviewed false: see below) and a score.
 *
 * What it is good for, and what it is not. The kinds of sound it tells apart are the ones the
 * mouth shows: silence, a closure, a burst, hiss, a hum, a vowel. A lip closure (p, b, m) is
 * a fall in loudness or a hum, which it places well (tools/test_lip_alignment.mjs: against
 * Flite's own segment times, median and 95th-percentile closure error held under 50 and 90 ms).
 * It does not recognise speech: a voice that says other words than the text, or reads a
 * figure another way, is aligned to the text anyway. So what it writes is `reviewed: false`,
 * and human-visemes.js uses only a reviewed timing: a person listens to the line against its
 * mouth (or reads the closures it lists) and marks it reviewed.
 *
 * CLI:
 *   node tools/align_line.mjs --audio clip.mp3 --text "…" [--lang en]          prints the timing
 *   node tools/align_line.mjs --index narration/index.json --clips DIR [--jaunt id] [--keys k1,k2]
 *        [--texts JSON] [--write]
 *                      aligns each host's clip of the index (speaker a person, not the narrator)
 *                      whose file is in DIR, to the words tools/narrate_jaunts.mjs sent the voice
 *                      for it (or --texts {key: words}), and with --write puts its `timing` in the
 *                      index, tied to the clip's sha256: never marked reviewed, and an already
 *                      reviewed timing is kept.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { speakNumbers } from './speak_numbers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RATE = 16000;
export const HOP_S = 0.01;
const WIN = 400, NFFT = 512, HOP = RATE * HOP_S;

// ---------------------------------------------------------------- audio in

/** A WAV's samples as mono Float32 at its own rate: PCM 8/16/24/32, float 32, mu-law and A-law. */
export function readWav(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), tag = (o) => String.fromCharCode(...u8.subarray(o, o + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw Error('not a WAV');
  let fmt = null, data = null;
  for (let o = 12; o + 8 <= u8.length;) {
    const id = tag(o), n = v.getUint32(o + 4, true);
    if (id === 'fmt ') fmt = { code: v.getUint16(o + 8, true), ch: v.getUint16(o + 10, true), rate: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) };
    if (id === 'data') data = u8.subarray(o + 8, o + 8 + n);
    o += 8 + n + (n & 1);
  }
  if (!fmt || !data) throw Error('WAV without fmt or data');
  const { code, ch, rate, bits } = fmt, bps = bits / 8, frames = Math.floor(data.length / (bps * ch));
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength), out = new Float32Array(frames);
  const ulaw = (b) => { b = ~b & 0xff; const t = (((b & 0x0f) << 3) + 0x84) << ((b & 0x70) >> 4); return (b & 0x80 ? 0x84 - t : t - 0x84) / 32768; };
  const alaw = (b) => { b ^= 0x55; let t = (b & 0x0f) << 4; const s = (b & 0x70) >> 4; t = s ? (t + 0x108) << (s - 1) : t + 8; return (b & 0x80 ? t : -t) / 32768; };
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < ch; c++) {
      const o = (i * ch + c) * bps;
      sum += code === 7 ? ulaw(dv.getUint8(o)) : code === 6 ? alaw(dv.getUint8(o)) : code === 3 ? dv.getFloat32(o, true)
        : bits === 8 ? (dv.getUint8(o) - 128) / 128 : bits === 16 ? dv.getInt16(o, true) / 32768
        : bits === 24 ? ((dv.getUint8(o) | (dv.getUint8(o + 1) << 8) | (dv.getInt8(o + 2) << 16)) / 8388608) : dv.getInt32(o, true) / 2147483648;
    }
    out[i] = sum / ch;
  }
  return { pcm: out, rate };
}

/** Any audio file as mono Float32 at RATE: a WAV read here, anything else decoded by ffmpeg. */
export function readAudio(file) {
  const buf = fs.readFileSync(file);
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF') { const w = readWav(buf); return w.rate === RATE ? w : { pcm: resample(w.pcm, w.rate, RATE), rate: RATE }; }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw Error(`ffmpeg could not decode ${file}: ${String(r.stderr || r.error).slice(0, 200)}`);
  const b = r.stdout;
  return { pcm: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength - (b.byteLength % 4))), rate: RATE };
}

/** Linear resampling (only for a WAV at another rate; ffmpeg resamples the rest). */
export function resample(x, from, to) {
  if (from === to) return x;
  const n = Math.floor(x.length * to / from), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * from / to, k = Math.floor(p), f = p - k; y[i] = (x[k] ?? 0) * (1 - f) + (x[k + 1] ?? x[k] ?? 0) * f; }
  return y;
}

// ---------------------------------------------------------------- words to sounds

/** ARPAbet sounds and the kind of sound each makes (what the aligner listens for). */
const KIND = {
  AA: 'V', AE: 'V', AH: 'V', AO: 'V', AW: 'V', AY: 'V', EH: 'V', ER: 'V', EY: 'V', IH: 'V', IY: 'V', OW: 'V', OY: 'V', UH: 'V', UW: 'V', AX: 'V',
  W: 'A', Y: 'A', R: 'A', L: 'A', M: 'N', N: 'N', NG: 'N', S: 'S', Z: 'S', SH: 'S', ZH: 'S', F: 'F', V: 'F', TH: 'F', DH: 'F', HH: 'H',
  P: 'stop', B: 'stop', T: 'stop', D: 'stop', K: 'stop', G: 'stop', CH: 'affricate', JH: 'affricate',
};
/** Spanish (IPA-like symbols human-visemes.js reads) and their kinds. */
const KIND_ES = { a: 'V', e: 'V', i: 'V', o: 'V', u: 'V', j: 'A', w: 'A', l: 'A', 'ʎ': 'A', 'ɾ': 'A', r: 'A', m: 'N', n: 'N', 'ɲ': 'N', s: 'S', f: 'F', x: 'H', 'β': 'A', 'ð': 'A', 'ɣ': 'A',
  p: 'stop', b: 'stop', t: 'stop', d: 'stop', k: 'stop', g: 'stop', 'tʃ': 'affricate', 'ʝ': 'A' };

let LEXICON = null;
/** tools/lips/lexicon_en.txt as a Map word -> [ARPAbet]. */
export function lexicon() {
  if (LEXICON) return LEXICON;
  LEXICON = new Map();
  try {
    for (const line of fs.readFileSync(path.join(HERE, 'lips/lexicon_en.txt'), 'utf8').split('\n')) {
      if (!line || line[0] === '#') continue;
      const [w, p] = line.split('\t');
      if (w && p) LEXICON.set(w, p.split(' '));
    }
  } catch { /* letter rules alone */ }
  return LEXICON;
}

/** English letter rules for a word the lexicon lacks: rough, but the kinds of sound (above all
 *  where the lips meet) come out right far more often than the vowels do. */
const EN_RULES = [
  ['tch', ['CH']], ['ch', ['CH']], ['sh', ['SH']], ['th', ['TH']], ['ph', ['F']], ['gh', []], ['ck', ['K']], ['ng', ['NG']], ['qu', ['K', 'W']], ['wh', ['W']],
  ['mb$', ['M']], ['mn$', ['M']], ['^pn', ['N']], ['^ps', ['S']], ['^kn', ['N']], ['^wr', ['R']], ['bt', ['T']],
  ['ee', ['IY1']], ['ea', ['IY1']], ['oo', ['UW1']], ['ou', ['AW1']], ['ow', ['OW1']], ['ai', ['EY1']], ['ay', ['EY1']], ['oi', ['OY1']], ['oy', ['OY1']], ['au', ['AO1']], ['aw', ['AO1']], ['ie', ['IY1']],
  ['e$', []], ['es$', ['Z']], ['ed$', ['D']], ['x', ['K', 'S']], ['c(?=[eiy])', ['S']], ['g(?=[eiy])', ['JH']],
  ['a', ['AE1']], ['e', ['EH1']], ['i', ['IH1']], ['o', ['AA1']], ['u', ['AH1']], ['y$', ['IY0']], ['y', ['Y']],
  ['b', ['B']], ['c', ['K']], ['d', ['D']], ['f', ['F']], ['g', ['G']], ['h', ['HH']], ['j', ['JH']], ['k', ['K']], ['l', ['L']], ['m', ['M']], ['n', ['N']],
  ['p', ['P']], ['q', ['K']], ['r', ['R']], ['s', ['S']], ['t', ['T']], ['v', ['V']], ['w', ['W']], ['z', ['Z']],
].map(([re, ps]) => [new RegExp(`^(?:${re.replace('$', '(?![a-z])').replace(/^\^/, '')})`), ps, re.startsWith('^')]);
export function letterSounds(word) {
  const out = [];
  for (let i = 0; i < word.length;) {
    const rest = word.slice(i);
    const hit = EN_RULES.find(([re, , first]) => (!first || i === 0) && re.test(rest));
    if (!hit) { i++; continue; }
    out.push(...hit[1]); i += rest.match(hit[0])[0].length || 1;
  }
  return out;
}

/** Spanish spelling to sounds (Latin American seseo: c before e, i and z are s). */
export function spanishSounds(word) {
  const w = word.normalize('NFC').toLowerCase(), out = [];
  const V = 'aeiouáéíóúü';
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = w[i + 1] ?? '', prev = out.at(-1);
    const between = prev && KIND_ES[prev] === 'V';
    if (c === 'c' && n === 'h') { out.push('tʃ'); i++; }
    else if (c === 'l' && n === 'l') { out.push('ʝ'); i++; }
    else if (c === 'r' && n === 'r') { out.push('r'); i++; }
    else if (c === 'q' && n === 'u') { out.push('k'); i++; }
    else if (c === 'g' && n === 'u' && 'eéií'.includes(w[i + 2] ?? '')) { out.push(between ? 'ɣ' : 'g'); i++; }
    else if (c === 'c') out.push('eéií'.includes(n) ? 's' : 'k');
    else if (c === 'g') out.push('eéií'.includes(n) ? 'x' : between ? 'ɣ' : 'g');
    else if (c === 'z') out.push('s');
    else if (c === 'j') out.push('x');
    else if (c === 'h') { /* silent */ }
    else if (c === 'ñ') out.push('ɲ');
    else if (c === 'y') out.push(V.includes(n) ? 'ʝ' : 'i');
    else if (c === 'x') out.push('k', 's');
    else if (c === 'v' || c === 'b') out.push(between ? 'β' : 'b');
    else if (c === 'd') out.push(between ? 'ð' : 'd');
    else if (c === 'r') out.push(i === 0 || prev === 'n' || prev === 'l' || prev === 's' ? 'r' : 'ɾ');
    else if ('áa'.includes(c)) out.push('a'); else if ('ée'.includes(c)) out.push('e'); else if ('íi'.includes(c)) out.push('i');
    else if ('óo'.includes(c)) out.push('o'); else if ('úuü'.includes(c)) out.push('u');
    else if (KIND_ES[c]) out.push(c);
  }
  return out;
}

/**
 * A line's words as sounds: [{ word, phones, pause }] where `pause` is how likely a pause after
 * the word is (punctuation). The text is what was sent to the voice: figures said as words.
 */
export function phonesOf(text, lang = 'en') {
  const spoken = speakNumbers(String(text ?? '')).replace(/\[[^\]]*\]/g, ' ');
  const words = [];
  for (const m of spoken.matchAll(/([\p{L}][\p{L}'’-]*)([^\p{L}]*)/gu)) {
    const raw = m[1].toLowerCase().replace(/’/g, "'"), after = m[2];
    const pause = /[.!?;:]/.test(after) ? 'stop' : /[,—–()"]/.test(after) || /\s-\s/.test(after) ? 'comma' : 'space';
    for (const part of raw.split('-').filter(Boolean)) {
      const w = part.replace(/^'+|'+$/g, '');
      if (!w) continue;
      let phones;
      if (lang === 'es') phones = spanishSounds(w);
      else phones = lexicon().get(w) ?? lexicon().get(w.replace(/'s$/, '')) ?.concat(['Z']) ?? letterSounds(w.replace(/'/g, ''));
      if (phones.length) words.push({ word: w, phones: [...phones], pause: 'space' });
    }
    if (words.length) words.at(-1).pause = pause;
  }
  return words;
}

/** The kind of sound a phone makes, for `lang`. */
export function kindOf(phone, lang = 'en') {
  if (lang === 'es') return KIND_ES[phone] ?? 'V';
  return KIND[String(phone).toUpperCase().replace(/[012]$/, '')] ?? 'V';
}

// ---------------------------------------------------------------- features

const FEATS = ['loud_db', 'hiss_db', 'hum_db', 'voiced', 'slope_db', 'b350_db', 'b900_db', 'b1800_db', 'b3000_db'];
/** The bands (Hz) of the spectrum each frame is described by, as dB of its whole: hum, four between, hiss. */
const BANDS = [[60, 350], [350, 900], [900, 1800], [1800, 3000], [3000, 4000], [4000, 8000]];
/** Twiddle-factor FFT (radix 2, in place) of `re`/`im` of length NFFT. */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** Every HOP_S of `pcm` (at RATE): [loud_db, hiss_db, hum_db, voiced, slope_db] (FEATS). */
export function features(pcm, rate = RATE) {
  if (rate !== RATE) pcm = resample(pcm, rate, RATE);
  const n = Math.max(1, Math.floor((pcm.length - WIN) / HOP) + 1), win = new Float32Array(WIN);
  for (let i = 0; i < WIN; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1));
  const re = new Float64Array(NFFT), im = new Float64Array(NFFT), bin = RATE / NFFT, raw = [];
  for (let f = 0; f < n; f++) {
    const o = f * HOP;
    re.fill(0); im.fill(0);
    let mean = 0; for (let i = 0; i < WIN; i++) mean += pcm[o + i] ?? 0; mean /= WIN;
    for (let i = 0; i < WIN; i++) re[i] = ((pcm[o + i] ?? 0) - mean) * win[i];
    // voicing: the strongest normalised autocorrelation at a pitch of 70 to 400 Hz
    let e0 = 0; for (let i = 0; i < WIN; i++) e0 += re[i] * re[i];
    let best = 0;
    if (e0 > 1e-9) for (let lag = 40; lag <= 228; lag += 2) {
      let s = 0, e1 = 0, e2 = 0;
      for (let i = 0; i + lag < WIN; i++) { s += re[i] * re[i + lag]; e1 += re[i] * re[i]; e2 += re[i + lag] * re[i + lag]; }
      const r = s / Math.sqrt(e1 * e2 + 1e-12); if (r > best) best = r;
    }
    // the spectrum of the pre-emphasised frame, so a voice's own low-frequency weight does not
    // make a closure's voice bar or a nasal hum as loud as a vowel
    re.fill(0);
    for (let i = 0; i < WIN; i++) re[i] = (((pcm[o + i] ?? 0) - .97 * (pcm[o + i - 1] ?? 0))) * win[i];
    fft(re, im);
    let total = 1e-10;
    const band = BANDS.map(() => 1e-10);
    for (let k = 1; k < NFFT / 2; k++) {
      const p = re[k] * re[k] + im[k] * im[k], hz = k * bin;
      if (hz < 60) continue;
      total += p;
      for (let b = 0; b < BANDS.length; b++) if (hz >= BANDS[b][0] && hz < BANDS[b][1]) band[b] += p;
    }
    const rel = band.map(x => 10 * Math.log10(x / total));
    raw.push([10 * Math.log10(total), rel[5], rel[0], Math.max(0, best), rel[1], rel[2], rel[3], rel[4]]);
  }
  // loudness relative to the line's own speech (its 90th percentile frame)
  const sorted = raw.map(r => r[0]).sort((a, b) => a - b), ref = sorted[Math.floor(.9 * (sorted.length - 1))];
  const floor = ref - 70;
  return raw.map((r, f) => {
    const L = (k) => Math.max(floor, raw[Math.min(n - 1, Math.max(0, k))][0]) - ref;
    return [Math.max(floor - ref, r[0] - ref), r[1], r[2], r[3], (L(f + 2) - L(f - 2)) / 4, r[4], r[5], r[6], r[7]];
  });
}

// ---------------------------------------------------------------- the model

/**
 * The kinds of sound as diagonal Gaussians over FEATS (mean, sd), the first guess the line
 * then re-estimates; and their durations: `min` frames at the least, `mean` seconds usually.
 *   sil a pause; V a vowel; A r, l, w, y; N a hum (m, n, ng); S hiss (s, z, sh); F weak hiss
 *   (f, v, th); H h; C a stop's closure; R its release.
 */
const KINDS = {
  sil: { mean: [-50, -12, -10, .25, 0], sd: [12, 10, 10, .25, 3], min: 3, dur: .25 },
  V: { mean: [-5, -24, -10, .85, 0], sd: [6, 8, 7, .15, 3], min: 3, dur: .085 },
  A: { mean: [-10, -26, -6, .8, 0], sd: [7, 8, 7, .18, 3], min: 2, dur: .06 },
  N: { mean: [-16, -32, -2, .8, 0], sd: [7, 8, 5, .2, 3], min: 2, dur: .065 },
  S: { mean: [-20, -3, -25, .3, 0], sd: [8, 5, 10, .3, 3], min: 3, dur: .1 },
  F: { mean: [-30, -8, -15, .35, 0], sd: [9, 9, 10, .3, 3], min: 2, dur: .075 },
  H: { mean: [-24, -12, -15, .3, 0], sd: [8, 9, 9, .3, 3], min: 2, dur: .055 },
  C: { mean: [-38, -15, -6, .35, -2], sd: [11, 11, 9, .3, 4], min: 2, dur: .055 },
  R: { mean: [-24, -8, -16, .35, 2], sd: [10, 10, 10, .3, 4], min: 1, dur: .025 },
};
/** An unstressed vowel's usual length (s); and the least share of its usual length any sound takes. */
const UNSTRESSED_S = .05, LEAST = .3;
/** How likely a stop before another stop goes unreleased. */
const UNRELEASED = .5;
/** How much a frame's sound counts against a sound's usual length (frames overlap, so their
 *  scores are not independent), and how widely lengths spread (log-normal sigma). */
const EMIT_WEIGHT = .3, DUR_SIGMA = { sound: .45, pause: .9 };
/** A pause between words: how likely, by what follows the word. */
const PAUSE_P = { space: .04, comma: .5, stop: .85 };
/** How much the first guess weighs against a line's own frames when re-estimating (frames). */
const PRIOR_FRAMES = 30;

/** The states of a line: the sounds in order, stops as closure + release, optional pauses. */
function statesOf(words, lang, anchors = null) {
  const states = [{ kind: 'sil', optional: true, skip: .5, phone: null, start: true }];
  const all = words.flatMap(w => w.phones);
  let at = 0;
  words.forEach((w, wi) => {
    const own = states.length;
    for (const p of w.phones) {
      const k = kindOf(p, lang), next = all[++at] ? kindOf(all[at], lang) : null;
      // a stop before another stop is often not released (an "and played", a "keep bees"): its
      // release may be skipped, the two closures one silence
      if (k === 'stop') states.push({ kind: 'C', phone: p, first: true }, { kind: 'R', phone: p, ...(next === 'stop' || next === 'affricate' ? { optional: true, skip: UNRELEASED } : {}) });
      else if (k === 'affricate') { states.push({ kind: 'C', phone: p, first: true }, { kind: 'S', phone: p, dur: .06 }); }
      else states.push({ kind: k, phone: p, first: true, ...(k === 'V' && /0$/.test(p) ? { dur: UNSTRESSED_S } : {}) });
    }
    if (anchors?.[wi] && states[own]) states[own].anchor = anchors[wi];
    const last = wi === words.length - 1;
    states.push({ kind: 'sil', optional: true, skip: last ? .5 : 1 - PAUSE_P[w.pause], phone: null, dur: last ? .3 : w.pause === 'space' ? .08 : .25, min: last ? 1 : undefined });
  });
  return states;
}

/** The time of a line's first frame edge (s): frame t begins at T0_S + t * HOP_S. */
const T0_S = (WIN / 2 - HOP / 2) / RATE;
const LOG2PI = Math.log(2 * Math.PI);
function emission(model, x) {
  let s = 0;
  for (let d = 0; d < x.length; d++) { const z = (x[d] - model.mean[d]) / model.sd[d]; s += -.5 * z * z - Math.log(model.sd[d]) - .5 * LOG2PI; }
  return s;
}

/**
 * The best path through the line's states (a hidden semi-Markov model: each state holds for a
 * whole number of frames, scored by how usual that length is for it as well as by how its
 * frames sound). Returns, for each frame, the index of the line state it is in, and the
 * path's mean score a frame. Two sounds that sound alike (a closure running into the next
 * closure) are split where their usual lengths put the split, not wherever a tie falls.
 */
function viterbi(states, feats, models, pace) {
  const S = states.length, T = feats.length, kinds = Object.keys(models);
  // each kind's frames' log-likelihoods, summed: a stretch's score is a difference
  const cum = {};
  for (const k of kinds) {
    const c = new Float64Array(T + 1);
    for (let t = 0; t < T; t++) c[t + 1] = c[t] + EMIT_WEIGHT * emission(models[k], feats[t]);
    cum[k] = c;
  }
  // each state's lengths: log-normal about its usual length; the line's edges may run long
  const span = states.map((st, si) => {
    const usual = Math.max(1, ((st.dur ?? KINDS[st.kind].dur) * pace) / HOP_S);
    const edge = st.start || si === S - 1, pause = st.kind === 'sil';
    const sigma = pause ? DUR_SIGMA.pause : DUR_SIGMA.sound;
    const min = st.optional ? 1 : Math.max(1, Math.round(usual * LEAST)), max = edge ? T : Math.min(T, Math.ceil(usual * (pause ? 8 : 4)) + 2);
    const lp = new Float64Array(max + 1).fill(-Infinity);
    for (let d = min; d <= max; d++) { const z = Math.log(d / usual) / sigma; lp[d] = edge ? 0 : -.5 * z * z - Math.log(d); }
    return { min, max, lp };
  });
  const enter = si => (states[si].optional ? Math.log(1 - states[si].skip) : 0);
  const skip = si => Math.log(states[si].skip);
  const best = Array.from({ length: S }, () => new Float64Array(T + 1).fill(-Infinity));
  const fromLen = Array.from({ length: S }, () => new Int32Array(T + 1));
  const fromState = Array.from({ length: S }, () => new Int32Array(T + 1).fill(-2));
  // where the states before `si` may end, for `si` to begin at t: the previous state, or (where
  // it is optional) the one before it; -1 is the line's beginning
  const before = (si, t) => {
    let v = -Infinity, w = -2;
    if (si === 0) return t === 0 ? [0, -1] : [v, w];
    if (best[si - 1][t] > v) { v = best[si - 1][t]; w = si - 1; }
    if (states[si - 1].optional) {
      if (si - 2 >= 0) { const x = best[si - 2][t] + skip(si - 1); if (x > v) { v = x; w = si - 2; } }
      else if (t === 0 && skip(si - 1) > v) { v = skip(si - 1); w = -1; }
    }
    return [v, w];
  };
  for (let si = 0; si < S; si++) {
    const k = states[si].kind, c = cum[k], { min, max, lp } = span[si], own = enter(si);
    const prevAt = new Float64Array(T + 1), prevFrom = new Int32Array(T + 1);
    for (let t = 0; t <= T; t++) { const [v, w] = before(si, t); prevAt[t] = v + own; prevFrom[t] = w; }
    // a word heard elsewhere (align `anchors`) begins there, or near it
    const held = states[si].anchor;
    if (held) for (let t = 0; t <= T; t++) if (Math.abs(T0_S + t * HOP_S - held.at) > held.give) prevAt[t] = -Infinity;
    for (let t = min; t <= T; t++) {
      let bv = -Infinity, bd = 0;
      const dMax = Math.min(max, t);
      for (let d = min; d <= dMax; d++) {
        const p = prevAt[t - d];
        if (p === -Infinity) continue;
        const v = p + lp[d] + c[t] - c[t - d];
        if (v > bv) { bv = v; bd = d; }
      }
      best[si][t] = bv; fromLen[si][t] = bd; fromState[si][t] = bd ? prevFrom[t - bd] : -2;
    }
  }
  let end = S - 1, score = best[S - 1][T];
  if (states[S - 1].optional && best[S - 2][T] + skip(S - 1) > score) { end = S - 2; score = best[S - 2][T] + skip(S - 1); }
  if (!Number.isFinite(score)) return null;
  const path = new Int32Array(T);
  for (let t = T, si = end; t > 0;) {
    const d = fromLen[si][t], from = fromState[si][t];
    if (!d) return null;
    for (let u = t - d; u < t; u++) path[u] = si;
    t -= d; si = from;
    if (si < 0 && t > 0) return null;
  }
  return { path, score: score / T };
}

/** Re-estimate each kind's Gaussian from the frames assigned to it, pulled toward the first guess. */
/** The first guess for every kind: KINDS' own five features, and for the four bands between hum
 *  and hiss the line's own spread (they are learned from the line). */
function firstGuess(feats) {
  const D = FEATS.length, m = [], sd = [];
  for (let d = 0; d < D; d++) {
    const xs = feats.filter(f => f[0] > -35).map(f => f[d]), mu = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    m.push(mu); sd.push(Math.sqrt(xs.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, xs.length)) * 1.5 || 10);
  }
  return Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, { mean: [...v.mean, ...m.slice(v.mean.length)], sd: [...v.sd, ...sd.slice(v.sd.length)] }]));
}

function reestimate(states, path, feats, init) {
  const D = FEATS.length, models = {};
  for (const [k, guess] of Object.entries(init)) {
    const xs = [];
    for (let t = 0; t < feats.length; t++) if (states[path[t]].kind === k) xs.push(feats[t]);
    const n = xs.length, w = PRIOR_FRAMES / (PRIOR_FRAMES + n), mean = [], sd = [];
    for (let d = 0; d < D; d++) {
      const m = n ? xs.reduce((s, x) => s + x[d], 0) / n : guess.mean[d];
      const v = n ? xs.reduce((s, x) => s + (x[d] - m) ** 2, 0) / n : guess.sd[d] ** 2;
      mean.push(w * guess.mean[d] + (1 - w) * m);
      sd.push(Math.max(guess.sd[d] * .35, Math.sqrt(w * guess.sd[d] ** 2 + (1 - w) * v)));
    }
    models[k] = { mean, sd };
  }
  return models;
}

/**
 * The timed sounds of a line: { timing: { lang, reviewed: false, source, phones }, score,
 * words, closures } or { error }. `pcm` is mono Float32 at `rate`. `anchors`, where another
 * listener has heard the words (tools/lips/word_times.py): one a word, { at, give } to have it
 * begin within `give` seconds of `at`, or null to leave it to the sounds.
 */
export function align(pcm, rate, text, { lang = 'en', iterations = 3, anchors = null } = {}) {
  const words = phonesOf(text, lang);
  if (!words.length) return { error: 'no words' };
  const feats = features(pcm, rate), states = statesOf(words, lang, anchors);
  // the speaking rate: the line's sounds share its voiced length
  const speech = feats.filter(f => f[0] > -35).length * HOP_S;
  const usual = states.reduce((s, st) => s + (st.optional ? 0 : (st.dur ?? KINDS[st.kind].dur)), 0);
  const pace = Math.min(2, Math.max(.5, speech / usual));
  const guess = firstGuess(feats);
  let models = guess;
  let best = null;
  for (let it = 0; it <= iterations; it++) {
    const r = viterbi(states, feats, models, pace);
    if (!r) return { error: 'the line is too short for its words' };
    best = r;
    if (it < iterations) models = reestimate(states, r.path, feats, guess);
  }
  // the states' frames as sounds: a stop's closure and release are one sound, starting at the closure
  const phones = [], t0 = T0_S;
  let open = null;
  for (let t = 0; t <= feats.length; t++) {
    const si = t < feats.length ? best.path[t] : -1, st = states[si];
    const begins = t === feats.length || si !== best.path[t - 1];
    if (!begins) continue;
    const at = +(t0 + t * HOP_S).toFixed(3);
    if (open && (t === feats.length || st.first || st.kind === 'sil')) { phones.push([open.at, at, open.phone]); open = null; }
    if (st && st.first && st.phone) open = { at, phone: st.phone };
  }
  const closures = phones.filter(p => /^(P|B|M|p|b|m)[012]?$/.test(p[2])).map(p => p[0]);
  return {
    timing: { lang, reviewed: false, source: 'tools/align_line.mjs', phones },
    score: +best.score.toFixed(3), pace: +pace.toFixed(3), words: words.length, closures,
  };
}

// ---------------------------------------------------------------- CLI

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const has = (name) => process.argv.includes(name);

async function main() {
  if (arg('--audio')) {
    const text = arg('--text') ?? (arg('--text-file') ? fs.readFileSync(arg('--text-file'), 'utf8') : null);
    if (!text) throw Error('--audio needs --text or --text-file');
    const { pcm, rate } = readAudio(arg('--audio'));
    const r = align(pcm, rate, text, { lang: arg('--lang') ?? 'en' });
    if (r.error) throw Error(r.error);
    console.log(JSON.stringify(r, null, has('--pretty') ? 1 : 0));
    return;
  }
  if (arg('--index')) {
    const file = arg('--index'), dir = arg('--clips');
    if (!dir) throw Error('--index needs --clips DIR (the clips, by their index file names)');
    // the words each clip says, as they were sent to the voice (tools/narrate_jaunts.mjs)
    // (or, with --texts '{"key": "words"}', those words)
    const given = arg('--texts') ? JSON.parse(arg('--texts')) : null, jaunt = arg('--jaunt');
    const scripts = given ? new Map(Object.entries(given).map(([k, text]) => [k, { key: k, text }]))
      : await (async () => { const N = await import('./narrate_jaunts.mjs'); return new Map((await N.scriptsFor(N.loadConfig(), { only: jaunt })).map(s => [s.key, s])); })();
    const index = JSON.parse(fs.readFileSync(file, 'utf8')), keys = arg('--keys')?.split(',') ?? null;
    let done = 0, kept = 0;
    for (const [key, clip] of Object.entries(index.clips ?? {})) {
      const script = scripts.get(key);
      // a host's own line (not the narrator's), of the jaunt asked for, or the keys named
      if (keys ? !keys.includes(key) : !script || !clip.speaker || clip.speaker === 'narrator') continue;
      if (clip.timing?.reviewed === true) { kept++; continue; }
      const text = script?.spoken ?? script?.text;
      const local = path.join(dir, path.basename(clip.file ?? ''));
      if (!text || !fs.existsSync(local)) { console.warn(`skip ${key}: ${text ? 'no clip at ' + local : 'no script says these words now'}`); continue; }
      const { pcm, rate } = readAudio(local);
      const r = align(pcm, rate, text, { lang: arg('--lang') ?? script?.lang ?? 'en' });
      if (r.error) { console.warn(`skip ${key}: ${r.error}`); continue; }
      console.log(`${key}  ${clip.jaunt ?? ''} ${clip.part_id ?? ''}  ${r.timing.phones.length} sounds, ${r.closures.length} closures, score ${r.score}`);
      if (has('--write')) clip.timing = { ...r.timing, clip_sha256: clip.sha256 ?? null };
      done++;
    }
    if (has('--write')) fs.writeFileSync(file, JSON.stringify(index, null, 1) + '\n');
    console.log(`${done} aligned${has('--write') ? ' and written (reviewed: false)' : ''}; ${kept} already reviewed, kept`);
    return;
  }
  console.log('usage: align_line.mjs --audio FILE --text "…" [--lang en|es] | --index index.json --clips DIR [--jaunt id] [--keys k,…] [--texts JSON] [--write]');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
