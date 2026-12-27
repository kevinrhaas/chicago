// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-lip-timings.js — the timed sounds of the recorded lines the people of the town say
 * (T-4301, People H15).
 *
 * human-visemes.js moves a speaker's lips and jaw sound by sound where the clip sounding has a
 * track of its sounds. The narration index carries none, so every recorded voice moved its
 * speaker's jaw by loudness alone. These files carry them: data/lips/<jaunt>.json, one for each
 * set of recordings (LIP_SETS), written by tools/build_lip_timings.mjs from the recordings and
 * the words they were made from.
 *
 *   timings.prepare(clip)   fetch the file of a clip's set, once
 *   timings.track(clip)     the clip's track, or null: the mouth then follows the voice's
 *                           loudness, as it did
 *   decodeTiming(text, sounds, lang)   one line's text as a `timing` (human-visemes.js)
 *
 * What they are. Found by a machine (tools/align_line.mjs), not marked by a person listening, and
 * they say so (`how`, and a track's `reviewed` false). A line that failed the builder's checks is
 * left out of the file and stays on loudness. A line is found by the SHA-256 of its recording, so
 * one that is voiced again goes back to loudness until the file is built again: never the old
 * timing on a new recording. A timing marked reviewed in the narration index itself comes first.
 *
 * The off switch: `?lips=loudness` in the address (lipMode), or LIP_TIMING.on false for everyone.
 */
import { timingTrack, trackOf } from './human-visemes.js';

export const LIP_TIMING = Object.freeze({ on: true, version: 1, tick_s: .01 });
/** The sets of recordings that have a file, by the index's own name for them (a clip's `jaunt`). */
export const LIP_SETS = Object.freeze(['glessner-household-tour', 'glessner-household-tour-adults',
  'glessner-household-tour-grades-3-5', 'glessner-household-tour-grades-9-10',
  'glessner-household-tour-grades-11-12', 'street-1904', 'tales-1904']);

/** 'timed', or 'loudness' where the address asks for the mouths as they were. */
export function lipMode(search = globalThis.location?.search ?? '') {
  try {
    if (new URLSearchParams(search).get('lips') === 'loudness') return 'loudness';
  } catch { /* an address that does not parse asks for nothing */ }
  return LIP_TIMING.on ? 'timed' : 'loudness';
}

/** A length in ticks, one character each, 1 to 64; and the sounds, one letter each, in the file's
 *  own order. A sound longer than 64 ticks is written as that sound again, which reads the same. */
export const LIP_DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** One line's sounds: pairs of characters, the sound (its place in `sounds`, whose first is
 *  silence) and its length. Null where the text is not one. */
export function decodeTiming(text, sounds, lang = 'en') {
  if (typeof text !== 'string' || !text.length || text.length % 2 || !Array.isArray(sounds)) return null;
  const phones = [];
  let at = 0;
  for (let i = 0; i < text.length; i += 2) {
    const s = LIP_DIGITS.indexOf(text[i]), n = LIP_DIGITS.indexOf(text[i + 1]) + 1;
    if (s < 0 || s >= sounds.length || n < 1) return null;
    if (s > 0) phones.push([at * LIP_TIMING.tick_s, (at + n) * LIP_TIMING.tick_s, sounds[s]]);
    at += n;
  }
  return { lang, reviewed: false, source: 'aligned', phones };
}

export function createLipTimings({ base, fetcher = globalThis.fetch?.bind(globalThis), mode = lipMode() } = {}) {
  const sets = new Map();        // set → its file, or null while it is on its way or could not be had
  const tracks = new WeakMap();  // clip → its track or null, once its set's file is in
  const api = {
    get mode() { return mode; },
    /** Resolves once the clip's set is in, or cannot be had (one try: loudness serves). */
    prepare(clip) {
      const set = clip?.jaunt;
      if (mode !== 'timed' || !LIP_SETS.includes(set)) return Promise.resolve();
      let entry = sets.get(set);
      if (!entry) {
        entry = { file: null, done: null };
        sets.set(set, entry);
        entry.done = (async () => {
          try {
            const r = await fetcher(new URL(`lips/${set}.json`, base));
            const value = r.ok ? await r.json() : null;
            if (value?.version === LIP_TIMING.version && value.lines && Array.isArray(value.sounds)) entry.file = value;
          } catch { /* the mouths stay on loudness */ }
        })();
      }
      return entry.done;
    },
    track(clip) {
      if (!clip || mode !== 'timed') return null;
      const reviewed = trackOf(clip);
      if (reviewed) return reviewed;
      if (tracks.has(clip)) return tracks.get(clip);
      void api.prepare(clip);
      const file = sets.get(clip.jaunt)?.file;
      if (!file) return null;
      const line = Object.hasOwn(file.lines, clip.sha256 ?? '') ? decodeTiming(file.lines[clip.sha256], file.sounds, file.lang) : null;
      const track = line ? timingTrack(line) : null, ok = track && !track.error ? track : null;
      tracks.set(clip, ok);
      return ok;
    },
  };
  return api;
}
