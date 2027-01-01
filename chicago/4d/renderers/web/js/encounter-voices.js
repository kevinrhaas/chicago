// SPDX-License-Identifier: GPL-3.0-or-later
// Reconstructed performances. No accent is inferred. Read only the dialogue supplied by
// the caller, first from local assets, then optionally via the owner's renderer or browser model.
import { extraClass } from './stand-ins.js';
import { hash } from './tales.js';
import { timingTrack, poseAt, SAY_DEG } from './human-visemes.js';
import { naturalVoice, naturalVoiceEnabled } from './encounter-reader.js';
export { naturalVoiceEnabled };

// Pitch, pace and gain. Recorded whispers already carry their own delivery.
const DELIVERY = {
  talk: [0, 1, 1], whisper: [-.09, .88, .76], shout: [.13, 1.06, 1.11], yell: [.19, 1.13, 1.17],
};
const AFFECT = {
  neutral: [0, 1], smile: [.05, 1.03], laugh: [.09, 1.09], surprise: [.12, 1.05],
  mad: [-.04, 1.07], scared: [.09, 1.12], sad: [-.06, .87],
  indifferent: [-.035, .97], concentration: [-.015, .91],
};
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** A stable *casting choice*, never a claim about someone's historical voice.
 * Children have two separate synthetic performances and a lighter device register. */
export function encounterVoice(personId, { actor, age, child, toddler, sex, delivery, emotion, voice } = {}) {
  const person = actor?.person ?? actor?.identity?.person;
  const extra = extraClass(personId), seed = hash(String(personId));
  // An explicit null withholds an uncertain age from the resident card.
  const years = age === undefined ? person?.age : age;
  const asset = actor?.instance?.appearance?.asset_id ?? actor?.assetId ?? '';
  const kind = [voice, asset].filter(Boolean).join('_');
  const young = child || extra?.child || person?.child || (years != null && years < 16)
    || /(^|_)(girl|boy|toddler|child|baby)(_|$)/i.test(kind);
  const sexKey = sex ?? person?.sex ?? extra?.sex;
  const register = /^f(emale)?$/i.test(sexKey) ? 'f' : /^m(ale)?$/i.test(sexKey) ? 'm'
    : /woman|lady|girl|maid|cook|wife/i.test(kind) ? 'f'
    : /man|gent|boy|soldier|settler/i.test(kind) ? 'm' : seed & 1 ? 'm' : 'f';
  const mature = years != null ? years >= 45 : /elder|old_gent/.test(kind) || !!(seed & 2);
  const profile = young ? (register === 'f' ? 'c1' : 'c2') : register + (mature ? '2' : '1');
  if (!Object.hasOwn(DELIVERY, delivery)) delivery = 'talk';
  if (!Object.hasOwn(AFFECT, emotion)) emotion = 'neutral';
  const [pitch, pace, gain] = DELIVERY[delivery], [inflection, speed] = AFFECT[emotion];
  // Consecutive crowd IDs can change only the low bits of the casting hash.
  // Mix the suffix through a few more rounds without changing anyone's cast.
  // Carry a person's higher or lower register over to the device reader.
  const variation = hash(`${personId}:vocal-range`);
  const range = ((variation >>> 16) & 255) / 127.5 - 1;
  const cadence = ((variation >>> 8) & 255) / 127.5 - 1;
  return {
    profile, seed, register, delivery, emotion, gain,
    // Media playback shifts both pitch and tempo. Keep the shift under a semitone.
    timbre: 2 ** (range * (young ? .6 : .85) / 12),
    toddler: years != null ? years < 4 : toddler ?? /(^|_)(toddler|baby|infant)(_|$)/i.test(asset),
    rate: clamp((.99 + .04 * cadence + .02 * range - (mature && !young ? .04 : 0)) * pace * speed, .72, 1.28),
    pitch: clamp(1 + .08 * range + (young ? .22 : mature ? -.05 : 0) + pitch + inflection, .75, 1.42),
  };
}

const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i;
const READERS = {
  f: /\b(ava|allison|samantha|susan|victoria|zoe|zira|kate|aria|jenny|karen|moira|serena|siri female)\b/i,
  m: /\b(alex|aaron|daniel|david|evan|james|mark|nathan|tom|oliver|guy|siri male)\b/i,
};
export function chooseReader(voices, casting) {
  const eligible = voices.filter(v => v.localService === true && /^en([-_]|$)/i.test(v.lang) && !NOVELTY.test(v.name));
  if (!eligible.length) return null;
  // Browsers can replace voice objects and expand the list after speech starts.
  // Keep this person's previous reader only while it still qualifies as local.
  const previous = casting.reader;
  const retained = previous && eligible.find(v => v.voiceURI === previous.voiceURI
    && v.name === previous.name && v.lang === previous.lang);
  if (retained) return retained;
  const same = eligible.filter(v => READERS[casting.register].test(v.name));
  const pool = same.length ? same : eligible;
  const domestic = pool.filter(v => /^en[-_]us$/i.test(v.lang));
  const sorted = (domestic.length ? domestic : pool).sort((a, b) => String(a.voiceURI || a.name).localeCompare(String(b.voiceURI || b.name)));
  return sorted[(casting.seed >>> 3) % sorted.length];
}

// A browser can announce remote voices before installed ones. Wait once for a
// usable list, then recheck it immediately on every turn, even after a timeout.
const readerProbed = new WeakSet();
export async function deviceReader(casting, signal) {
  try {
    const synth = globalThis.speechSynthesis;
    if (!synth?.getVoices || !globalThis.SpeechSynthesisUtterance || signal.aborted) return null;
    const read = () => chooseReader(synth.getVoices(), casting);
    const current = read();
    if (current || readerProbed.has(synth) || !synth.addEventListener) return current;
    await new Promise(resolve => {
      const done = () => {
        clearTimeout(timeout);
        synth.removeEventListener('voiceschanged', changed);
        signal.removeEventListener('abort', done);
        if (!signal.aborted) readerProbed.add(synth);
        resolve();
      };
      const changed = () => {
        try { if (read()) done(); } catch { done(); }
      };
      const timeout = setTimeout(done, 1500);
      synth.addEventListener('voiceschanged', changed);
      signal.addEventListener('abort', done);
    });
    return signal.aborted ? null : read();
  } catch { return null; }
}

/** Keep each utterance below browser speech limits while preserving every word.
 * When a sentence is too long, let the speaker breathe at a clause boundary. */
export function speechPieces(text, conversational = false) {
  const pieces = [];
  // For slower local synthesis, start a substantial first sentence while
  // the next one renders. Avoid turning a short introduction into a long pause.
  while (text.length > (conversational ? 74 : 180)) {
    const cut = text.slice(0, 181);
    let sentence = 0, clause = 0, early = 0;
    for (const mark of cut.matchAll(/[.!?,;:—–]["’”]?(?=\s)/g)) {
      const end = mark.index + mark[0].length;
      if (mark[0] === '.' && /\b(?:Mr|Mrs|Ms|Dr|Rev|St|Capt|Col|Gen|Lt|[A-Z])\.$/.test(cut.slice(0, end))) continue;
      if (/^[.!?]/.test(mark[0])) {
        sentence = end;
        if (conversational && !early && end >= 36 && end >= Math.min(70, text.length * .44)
            && text.length - end > 14) early = end;
      }
      else if (end >= 60) clause = end;
    }
    if (!early && text.length <= 180) break;
    const space = cut.lastIndexOf(' ', 179);
    const n = early || sentence || clause || (space > 0 ? space + 1 : 180);
    pieces.push(text.slice(0, n));
    text = text.slice(n);
  }
  if (text) pieces.push(text);
  return pieces;
}

export function packClip(pack, url, text, { profile, delivery, emotion }) {
  if (!profile || !url || pack?.version !== 1 || !Array.isArray(pack.clips)) return null;
  const fits = c => c?.profile === profile && c.text === text && c.delivery === delivery
    && /^[a-z0-9-]+\.mp3$/.test(c.file) && c.seconds > 0;
  const match = pack.clips.find(c => fits(c) && c.emotion === emotion)
    ?? pack.clips.find(c => fits(c) && !c.emotion);
  if (!match) return null;
  const track = timingTrack(match.alignment);
  return { ...match, url: new URL(match.file, url).href, source: 'pack', track: track.error ? null : track };
}

// Word boundary events, where supplied by the installed reader, re-anchor these estimated
// shapes. SpeechSynthesis exposes no waveform. Keep this separate from recorded timings.
export function deviceMouth(text, rate) {
  const phones = [], offsets = [];
  let at = 0;
  for (const m of text.toLowerCase().matchAll(/th|ch|sh|oo|ee|./gs)) {
    const char = m[0];
    const phone = ({ oo: 'UW', ee: 'IY', c: 'K', q: 'K', x: 'S', y: 'IY', j: 'JH' })[char]
      ?? (/^[a-z]/.test(char) ? char : 'sil');
    offsets[m.index] = at;
    const next = at + (/[.!?,]/.test(char) ? .18 : /[aeiou]/.test(char) ? .102 : char === ' ' ? .038 : .056) / rate;
    phones.push([at, next, phone]);
    at = next;
  }
  const track = timingTrack({ lang: 'en', reviewed: false, phones });
  const pose = new Float32Array(9);
  let correction = 0;
  return {
    duration: at,
    anchor(index, seconds) { if (Number.isFinite(offsets[index])) correction = offsets[index] - seconds; },
    drive(mouth, seconds) {
      if (track.error) return { level: null, lips: null };
      poseAt(track, seconds + correction, pose);
      const level = pose[0] / SAY_DEG;
      mouth?.say?.(level, { exact: true });
      mouth?.articulate?.(pose);
      return { level, lips: pose };
    },
  };
}

// A generated clip belongs to its turn, even while it waits in a queue.
// Free chat accepts only in-memory audio from the browser model.
async function renderClip(render, { profile, delivery, emotion }, text, signal) {
  if (!profile || signal.aborted) return null;
  let owned;
  function release() {
    if (!owned) return;
    signal.removeEventListener('abort', release);
    URL.revokeObjectURL(owned);
    owned = null;
  }
  try {
    const take = await render({ profile, text, delivery, emotion, signal });
    if (!take?.url) return null;
    const url = new URL(take.url, globalThis.location?.href);
    if (url.protocol === 'blob:') owned = url.href;
    else if (render === naturalVoice || !/^https?:$/.test(url.protocol) || url.origin !== globalThis.location?.origin) return null;
    if (signal.aborted || !Number.isFinite(take.seconds) || take.seconds <= 0) {
      release();
      return null;
    }
    const fit = take.alignment && timingTrack(take.alignment);
    if (owned) signal.addEventListener('abort', release, { once: true });
    return { source: 'synthesis', url: url.href, seconds: take.seconds, track: fit && !fit.error ? fit : null, release };
  } catch {
    release();
    return null;
  }
}

export function naturalClip(casting, text, signal) {
  return naturalVoiceEnabled() ? renderClip(naturalVoice, casting, text, signal) : null;
}

/** Scripted answers may also use the explicitly selected local VoxCPM renderer.
 * Leave the captions up if neither a recording nor a natural voice is available. */
export async function fillVoice({ casting, text, pack, packUrl, synthesize, signal }) {
  if (signal.aborted) return null;
  const fresh = packClip(pack, packUrl, text, casting);
  if (fresh) return fresh;
  return synthesize ? renderClip(synthesize, casting, text, signal) : null;
}
