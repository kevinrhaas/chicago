// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-visemes.js — a host's lips and jaw driven by the timed sounds of their recorded line
 * (T-4301, People H15).
 *
 * Until now a tour host's jaw followed the loudness of their voice (narration.js `voice()`,
 * human-mouth.js `say`), or the mouth's own run of syllables where the loudness is not known:
 * the jaw opened and shut, and the lips shaped no word. Here a recorded line that carries a
 * reviewed list of its sounds, each with its start and end in the recording, is read as mouth
 * shapes (visemes) on the recording's own clock:
 *
 *   timingTrack(raw)            a line's timed sounds ({ lang, reviewed, phones: [[start_s, end_s, phone]] })
 *                               as a track, or { error } where it does not parse. ARPAbet (English
 *                               aligners) and IPA-like symbols (Spanish) are both read.
 *   poseAt(track, t, out)       the mouth's pose `t` seconds into the line (POSE_KEYS): the jaw in
 *                               degrees, and the lips' seal, rounding, spread and tuck under the upper
 *                               teeth, how much teeth show, and the tongue's tip, back and protrusion.
 *                               Neighbouring sounds blend: a vowel eases into the next; the lips meet
 *                               for p, b and m by the moment the sound's closure begins (never after,
 *                               and no more than CLOSE.lead_s before), stay shut through it and part
 *                               at its release.
 *   createLipDriver()           one per host: `drive(mouth, { voice, cue, now })` each frame. With a
 *                               cue (narration.js `cue()`: the clip sounding and how far into it) whose
 *                               clip has a reviewed track, the jaw is the track's, given to the mouth
 *                               outright (`say(level, { exact: true })`: the driver has already eased
 *                               it), and the whole pose is offered to `mouth.articulate(pose)` where a
 *                               face has lip, tooth and tongue fields to take it. Otherwise the mouth
 *                               is driven as before: the voice's level, or its own syllables.
 *
 * The recording's clock. A media element's `currentTime` is read each frame but it moves in
 * steps, and it can jump (a seek, a pause and a resume). The driver keeps its own estimate:
 * carried on by the frame's time, brought forward to a reading ahead of it, back to within
 * CLOCK.stale_s of one behind it, snapped to one further than CLOCK.jump_s either way, and never
 * run more than CLOCK.coast_s past the last reading (a stalled clip does not mouth on). Where the cue gives the sound's output latency (Web Audio
 * `outputLatency`), the pose is for the sound being heard, not the sound being decoded.
 *
 * No silent mouthing. Where the level of the voice is known and it has been silent for longer
 * than any closure or breath in a line (QUIET.after_s) while the track still says speech, the
 * track is taken to be out of step with the recording and the jaw is let fall shut.
 *
 * What is reconstructed: the poses in VISEME_POSES are general articulation (the Preston Blair /
 * MPEG-4 viseme families), not measured on any person here. A line's timings are found from its
 * recording and words by tools/align_line.mjs (written into the index unreviewed; a person marks
 * them reviewed after listening), held to the closure bar on real speech by
 * tools/test_lip_alignment.mjs.
 */

/** The pose of a mouth, in this order: jaw degrees open, then 0..1 fields. */
export const POSE_KEYS = Object.freeze(['jaw_deg', 'seal', 'round', 'spread', 'tuck', 'teeth', 'tip', 'back', 'out']);
const K = POSE_KEYS.length, JAW = 0, SEAL = 1;

/**
 * Viseme families and their poses: [jaw_deg, seal, round, spread, tuck, teeth, tip, back, out].
 * The jaw stays inside human-mouth.js `say_deg` (12); a vowel opens it as far as the level of a
 * loud syllable did, so a timed line and a loud one look alike in how far the jaw moves.
 */
export const VISEME_POSES = Object.freeze({
  sil: Object.freeze([0, 1, 0, 0, 0, 0, 0, 0, 0]),         // rest: lips lightly together
  PP: Object.freeze([0, 1, .1, 0, 0, 0, 0, 0, 0]),         // p b m: lips pressed shut
  BB: Object.freeze([1, .6, .1, 0, 0, .1, 0, 0, 0]),       // Spanish β between vowels: lips near, not shut
  FF: Object.freeze([1.5, 0, 0, .2, 1, .8, 0, 0, 0]),      // f v: lower lip tucked under the upper teeth
  TH: Object.freeze([2.5, 0, 0, .2, 0, .7, 1, 0, .7]),     // θ ð: tongue tip between the teeth
  DD: Object.freeze([3, 0, 0, .3, 0, .5, 1, 0, 0]),        // t d n l: tongue tip at the ridge
  kk: Object.freeze([4, 0, 0, .2, 0, .4, 0, 1, 0]),        // k g ŋ: tongue back raised
  CH: Object.freeze([2.5, 0, .6, 0, 0, .8, .7, 0, 0]),     // ʃ ʒ tʃ dʒ: lips forward, teeth close
  SS: Object.freeze([1.5, 0, 0, .5, 0, 1, .8, 0, 0]),      // s z: teeth close, lips spread
  RR: Object.freeze([3, 0, .5, 0, 0, .3, .5, 0, 0]),       // r ɹ ɾ ɝ
  aa: Object.freeze([11, 0, 0, .2, 0, .6, 0, 0, 0]),       // a æ ʌ
  E: Object.freeze([7, 0, 0, .6, 0, .7, 0, 0, 0]),         // e ɛ
  I: Object.freeze([4, 0, 0, 1, 0, .9, 0, 0, 0]),          // i ɪ j
  O: Object.freeze([8, 0, .8, 0, 0, .3, 0, 0, 0]),         // o ɔ
  U: Object.freeze([3, 0, 1, 0, 0, .1, 0, 0, 0]),          // u ʊ w
});
/** The families whose lips must meet: a closure the test times (tools/test_human_visemes.mjs). */
export const CLOSING = Object.freeze(new Set(['PP']));
const TRANSPARENT = '~';   // h: takes the shape of the sound after it

/** ARPAbet (stress digits dropped), as English forced aligners write it. */
const ARPA = {
  P: 'PP', B: 'PP', M: 'PP', F: 'FF', V: 'FF', TH: 'TH', DH: 'TH', T: 'DD', D: 'DD', N: 'DD', L: 'DD',
  K: 'kk', G: 'kk', NG: 'kk', CH: 'CH', JH: 'CH', SH: 'CH', ZH: 'CH', S: 'SS', Z: 'SS', R: 'RR', ER: 'RR',
  AA: 'aa', AE: 'aa', AH: 'aa', AY: 'aa', AW: 'aa', EH: 'E', EY: 'E', IH: 'I', IY: 'I', Y: 'I',
  AO: 'O', OW: 'O', OY: 'O', UH: 'U', UW: 'U', W: 'U', HH: TRANSPARENT,
  SIL: 'sil', SP: 'sil', SPN: 'sil', '': 'sil',
};
/** IPA-like symbols (and the plain letters a Spanish aligner writes for them). */
const IPA = {
  p: 'PP', b: 'PP', m: 'PP', 'β': 'BB', f: 'FF', v: 'FF', 'ɱ': 'FF', 'θ': 'TH', 'ð': 'TH', t: 'DD', d: 'DD', n: 'DD', l: 'DD', 'ɲ': 'DD', 'ʎ': 'I',
  k: 'kk', g: 'kk', 'ɡ': 'kk', x: 'kk', 'ɣ': 'kk', 'ŋ': 'kk', 'tʃ': 'CH', 'dʒ': 'CH', 'ʃ': 'CH', 'ʒ': 'CH', s: 'SS', z: 'SS',
  r: 'RR', 'ɾ': 'RR', 'ɹ': 'RR', 'ɝ': 'RR', 'ɚ': 'RR', a: 'aa', 'æ': 'aa', 'ʌ': 'aa', 'ɑ': 'aa', 'ə': 'E', e: 'E', 'ɛ': 'E',
  i: 'I', 'ɪ': 'I', j: 'I', 'ʝ': 'I', o: 'O', 'ɔ': 'O', u: 'U', 'ʊ': 'U', w: 'U', h: TRANSPARENT, sil: 'sil', sp: 'sil',
};
/** Where a language reads a symbol its own way: Spanish has no labiodental v (vino is [b]ino). */
const BY_LANG = { es: { v: 'PP' } };

/** A sound's viseme family for `lang`, or null for a symbol no table knows. */
export function visemeOf(phone, lang = 'en') {
  if (typeof phone !== 'string') return null;
  const own = BY_LANG[lang]?.[phone];
  if (own) return own;
  if (Object.hasOwn(IPA, phone)) return IPA[phone];
  const arpa = phone.toUpperCase().replace(/[012]$/, '');
  return /^[A-Z]*$/.test(arpa) && Object.hasOwn(ARPA, arpa) ? ARPA[arpa] : null;
}

/**
 * How sounds give way to one another (seconds).
 *   lead_s     the lips start to close for p, b or m this long before its closure (an
 *              anticipatory gesture: lips take about this to travel shut from a vowel)
 *   part_s     and part over this much after its release
 *   blend_s    any other two sounds cross over this window, centred on their boundary
 *   share      no window takes more than this share of a sound's own length, so a short sound
 *              is still reached
 */
export const CLOSE = Object.freeze({ lead_s: .07, part_s: .06, blend_s: .08, share: .5 });
/** The recording's clock: `jump_s` a reading this far from the estimate is a seek; `stale_s` how
 *  far behind the estimate a reading may lag and still be taken for a clock that has not moved
 *  yet; `coast_s` how far past the last reading the estimate may run; `latency_max_s` the most
 *  output latency believed. */
export const CLOCK = Object.freeze({ jump_s: .25, stale_s: .05, coast_s: .25, latency_max_s: .5 });
/** No silent mouthing: a voice silent this long while its track says speech lets the jaw fall
 *  over `fall_s`, and rise again over as long when the voice comes back (a stop's closure lasts
 *  about a tenth of a second; a breath in a line more). */
export const QUIET = Object.freeze({ after_s: .35, fall_s: .12 });
/** A track: at most this many sounds and seconds; a sound at least `min_s` long. */
export const TRACK_LIMITS = Object.freeze({ phones: 20000, seconds: 900, min_s: .005, overlap_s: .002 });

/**
 * A line's timed sounds as a track, or { error } saying why it is not one. Sounds must be in
 * order, not overlap, and each name a known symbol: a track that cannot be trusted whole is not
 * used in part. The track is contiguous: rest before the first sound, in every pause between two
 * and after the last (`start` is each segment's start, the next one's start its end; `pose` its
 * pose, h taking the next sound's; `shut` whether its lips must meet). `duration` is the last
 * sound's end, `closures` the starts of the sounds whose lips meet.
 */
export function timingTrack(raw) {
  if (!raw || typeof raw !== 'object') return { error: 'no track' };
  const lang = typeof raw.lang === 'string' && raw.lang ? raw.lang : null;
  if (!lang) return { error: 'no language' };
  const phones = raw.phones;
  if (!Array.isArray(phones) || !phones.length) return { error: 'no phones' };
  if (phones.length > TRACK_LIMITS.phones) return { error: 'too many phones' };
  const start = [-Infinity], fam = ['sil'];
  let last = 0;
  for (let i = 0; i < phones.length; i++) {
    const p = phones[i];
    if (!Array.isArray(p) || p.length < 3) return { error: `phone ${i} malformed` };
    const s = Number(p[0]), e = Number(p[1]);
    if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e - s < TRACK_LIMITS.min_s || e > TRACK_LIMITS.seconds) return { error: `phone ${i} times` };
    if (s < last - TRACK_LIMITS.overlap_s) return { error: `phone ${i} overlaps or is out of order` };
    const v = visemeOf(p[2], lang);
    if (v === null) return { error: `phone ${i} unknown symbol ${JSON.stringify(p[2]).slice(0, 20)}` };
    if (s > last + TRACK_LIMITS.overlap_s) { start.push(last); fam.push('sil'); }   // a pause
    start.push(Math.max(s, last)); fam.push(v); last = e;
  }
  start.push(last); fam.push('sil');   // and rest after
  const n = start.length, pose = new Array(n), shut = new Uint8Array(n);
  let next = VISEME_POSES.sil;
  for (let i = n - 1; i >= 0; i--) {
    if (fam[i] === TRANSPARENT) pose[i] = next; else next = pose[i] = VISEME_POSES[fam[i]];
    shut[i] = CLOSING.has(fam[i]) ? 1 : 0;
  }
  const closures = [];
  for (let i = 1; i < n; i++) if (shut[i] && !shut[i - 1]) closures.push(start[i]);
  return { lang, reviewed: raw.reviewed === true, source: typeof raw.source === 'string' ? raw.source : null,
    duration: last, start: Float64Array.from(start), fam, pose, shut, closures, at: 0 };
}

const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lenOf = (tr, i) => (i < 0 ? Infinity : i + 1 < tr.start.length ? tr.start[i + 1] - tr.start[i] : Infinity);

/** The segment holding `t`. */
function indexAt(tr, t) {
  const S = tr.start, n = S.length, i = tr.at;
  const inside = k => k >= 0 && k < n && S[k] <= t && (k + 1 >= n || t < S[k + 1]);
  if (inside(i)) return i;
  if (inside(i + 1)) return (tr.at = i + 1);   // the usual cases: the same as last frame, or the next
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m] <= t) lo = m; else hi = m - 1; }
  return (tr.at = lo);
}

/**
 * The window over which segment i-1 gives way to segment i (their boundary is start[i]):
 * [w0, w1]. Into a closure it ends at the boundary, so the lips meet as the closure begins; out
 * of one it begins there, so they part at the release; otherwise it is centred on the boundary.
 * No window takes more than CLOSE.share of either segment, so two never overlap.
 */
function windowAt(tr, i) {
  const b = tr.start[i], before = lenOf(tr, i - 1), after = lenOf(tr, i), share = CLOSE.share;
  if (tr.shut[i] && !tr.shut[i - 1]) return [b - Math.min(CLOSE.lead_s, share * before), b];
  if (tr.shut[i - 1] && !tr.shut[i]) return [b, b + Math.min(CLOSE.part_s, share * after)];
  const half = Math.min(CLOSE.blend_s / 2, share * before, share * after);
  return [b - half, b + half];
}

/** The pose `t` seconds into a track, into `out` (a Float32Array of POSE_KEYS.length). */
export function poseAt(tr, t, out = new Float32Array(K)) {
  if (!Number.isFinite(t)) { out.set(VISEME_POSES.sil); return out; }
  const i = indexAt(tr, t), n = tr.start.length;
  let from = tr.pose[i], to = from, w = 0;
  if (i + 1 < n) {
    const [w0, w1] = windowAt(tr, i + 1);
    if (t >= w0) { to = tr.pose[i + 1]; w = smooth((t - w0) / (w1 - w0)); }
  }
  if (w === 0 && i > 0) {
    const [w0, w1] = windowAt(tr, i);
    if (t < w1) { from = tr.pose[i - 1]; to = tr.pose[i]; w = smooth((t - w0) / (w1 - w0)); }
  }
  for (let k = 0; k < K; k++) out[k] = from[k] + (to[k] - from[k]) * w;
  return out;
}

/**
 * The tracks of clips: a clip from the narration index (narration.js `cue().clip`) carries its
 * reviewed timings as `timing`. Parsed once a clip; a clip without one, or with one that does not
 * parse or was not reviewed, has none.
 */
const parsed = new WeakMap();
export function trackOf(clip) {
  if (!clip || typeof clip !== 'object') return null;
  if (parsed.has(clip)) return parsed.get(clip);
  const tr = clip.timing ? timingTrack(clip.timing) : null;
  const ok = tr && !tr.error && tr.reviewed ? tr : null;
  parsed.set(clip, ok);
  return ok;
}

/**
 * One host's driver. `drive(mouth, { voice, cue, now })` each frame while the host speaks:
 * `voice` narration.js `voice()` ({ speaker, level }); `cue` narration.js `cue()` ({ clip, t,
 * latency }) or null; `now` seconds on any steady clock. Returns the mode it drove the mouth in:
 * 'timed' (the clip's track), 'level' (the voice's loudness) or 'beat' (the mouth's own run).
 * `reset()` when the host stops speaking.
 */
/** human-mouth.js MOUTH.say_deg: a level of 1 turns the jaw this far (held equal by the test). */
export const SAY_DEG = 12;
const CLOSED_DEG = .5;   // already within the contact tolerance of test_human_visemes.mjs

export function createLipDriver({ say_deg = SAY_DEG, track = trackOf } = {}) {
  const pose = new Float32Array(K);
  let clip = null, tr = null, est = 0, read = NaN, then = NaN, quiet = 0, gate = 1, mode = null;
  let heard = NaN, contact = false;
  const api = {
    get pose() { return pose; },
    get mode() { return mode; },
    get time() { return tr ? est : null; },
    reset() { clip = null; tr = null; read = NaN; then = NaN; quiet = 0; gate = 1; mode = null; pose.set(VISEME_POSES.sil); return api; },
    drive(mouth, { voice = null, cue = null, now = 0 } = {}) {
      const level = Number.isFinite(voice?.level) ? voice.level : null;
      const c = cue?.clip ?? null, t = Number(cue?.t);
      const own = c && Number.isFinite(t) ? track(c) : null;
      if (!own) {
        // As before T-4301: the voice's level, or the mouth's own run of syllables.
        if (mode === 'timed') api.reset();
        mouth?.say?.(level);
        return (mode = level === null ? 'beat' : 'level');
      }
      const dt = Number.isFinite(then) ? Math.max(0, Math.min(.25, now - then)) : 0;
      then = now;
      if (c !== clip || own !== tr) {
        // a new clip (the next line, or the same stop in another language): its own clock, from its reading
        clip = c; tr = own; est = t; read = t; quiet = 0; gate = 1;
        heard = NaN; contact = false;
      } else if (t !== read) {
        // A reading is never ahead of the sound, but may be behind it by however long the
        // element's clock takes to move: one ahead of the estimate is taken, one behind it by
        // more than `stale_s` pulls the estimate back, and one much further either way is a seek.
        const predicted = est + dt, d = t - predicted;
        est = Math.abs(d) > CLOCK.jump_s || d > 0 ? t : d < -CLOCK.stale_s ? t + CLOCK.stale_s : predicted;
        read = t;
      } else {
        est = Math.min(est + dt, read + CLOCK.coast_s);   // a reading that does not move: a stalled clip does not mouth on
      }
      const latency = Math.min(CLOCK.latency_max_s, Math.max(0, Number(cue?.latency) || 0));
      const at = est - latency, wasOpen = pose[JAW] > CLOSED_DEG;
      poseAt(tr, at, pose);
      // No silent mouthing: a long silence in the voice while the track speaks shuts the jaw.
      quiet = level === 0 ? quiet + dt : 0;
      const want = quiet > QUIET.after_s ? 0 : 1;
      gate = want < gate ? Math.max(want, gate - dt / QUIET.fall_s) : Math.min(want, gate + dt / QUIET.fall_s);
      pose[JAW] *= gate;
      if (gate < 1) pose[SEAL] = 1 - (1 - pose[SEAL]) * gate;
      // T-4873. At 15 Hz a whole p, b or m can fall between two open
      // frames. Show the missed seal for this sample only, keeping the
      // recording clock intact. Ignore stalls and seeks, hold a paused pose.
      if (at !== heard) {
        contact = false;
        if (wasOpen && pose[JAW] > CLOSED_DEG && dt > 0 && dt <= .07 && at > heard && at - heard <= .07) {
          for (let i = tr.at - 1; i > 0 && tr.start[i] > heard; i--) {
            if (tr.shut[i] && !tr.shut[i - 1]) { contact = true; break; }
          }
        }
        heard = at;
      }
      if (contact) pose.set(VISEME_POSES.PP);
      mouth?.say?.(Math.min(1, pose[JAW] / say_deg), { exact: true });
      mouth?.articulate?.(pose);
      return (mode = 'timed');
    },
  };
  api.reset();
  return api;
}
