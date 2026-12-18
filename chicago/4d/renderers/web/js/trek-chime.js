// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * trek-chime.js — T-4153, the soft bell when a trek's goal is reached.
 *
 * The owner, 2026-12-11: "when i hit a goal there should be some kind of achievement visual and
 * audio notification ... dont get to shouty". The card plays the moment (trek-view.js `reached`);
 * this is its sound: one small bell, quiet, on the Effects level under Master, so it is silent
 * whenever sound is off (the default) or Effects is down.
 *
 * No synthesized tone (T-3532: recorded sound only). The bell is the catalogued recording
 * `bell-strike-1871` (Freesound 438222, CC0), the Court House bell's one strike that the fire
 * night already rings, played back faster so the deep strike becomes a small hand bell's ting,
 * short and soft, with a lowpass and a quick fade. Not a sound of 1871 the trek claims; a game cue.
 *
 *   createTrekChime({ sound })   `sound()` is the page's sound (sound.js: `nodes`, `state`, `speech`)
 *     prepare()                  fetch and decode the recording once (a trek starts)
 *     ring()                     the bell now; false when it is not heard
 */
import { AUDIO_BASE } from './recorded-audio.js';

export const CHIME = Object.freeze({ asset: 'bell-strike-1871', year: '1871', rate: 2.6, gain: 0.16, lowpassHz: 5200, fadeS: 0.85, sourceSeconds: 4 });

/** The catalogued bell: runtime-enabled and approved for the year; or null. */
export function chimeAsset(catalog, { id = CHIME.asset, year = CHIME.year } = {}) {
  const a = (catalog?.assets ?? []).find((x) => x?.id === id);
  return a && a.runtime_enabled === true && a.approved_eras?.includes(year) && typeof a.url === 'string' ? a : null;
}

export function createTrekChime({ sound = () => null, fetcher = globalThis.fetch?.bind(globalThis), base = AUDIO_BASE, tuning = CHIME } = {}) {
  let buffer = null, ctxOf = null, loading = null, failed = false;
  function prepare() {
    if (buffer || loading || failed || !fetcher) return loading;
    const s = sound(), ctx = s?.nodes ? s.speech?.ctx ?? null : null;
    if (!ctx) return null; // sound never turned on: asked again at the next goal
    loading = (async () => {
      try {
        const r = await fetcher(new URL('catalog.json', base));
        if (!r.ok) throw Error(`HTTP ${r.status}`);
        const asset = chimeAsset(await r.json(), tuning);
        if (!asset) throw Error('no trek bell recording');
        const media = await fetcher(new URL(asset.url, base));
        if (!media.ok) throw Error(`HTTP ${media.status}`);
        const decoded = await ctx.decodeAudioData(await media.arrayBuffer());
        if (decoded.duration > tuning.sourceSeconds) throw Error('bell exceeds its length budget');
        buffer = decoded; ctxOf = ctx;
      } catch (err) {
        failed = true; console.warn('[4D Chicago] trek bell', err?.message ?? err);
      } finally { loading = null; }
    })();
    return loading;
  }
  function ring() {
    const s = sound(), nodes = s?.nodes, ctx = s?.speech?.ctx;
    if (!nodes?.effects || !ctx) return false;
    if (!buffer || ctx !== ctxOf) { if (ctx !== ctxOf) buffer = null; void prepare(); return false; }
    if (s.state?.silent || !(s.state?.levels?.effects > 0)) return false;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    source.buffer = buffer; source.playbackRate.value = tuning.rate;
    filter.type = 'lowpass'; filter.frequency.value = tuning.lowpassHz; filter.Q.value = Math.SQRT1_2;
    const t0 = ctx.currentTime + 0.01, len = Math.min(buffer.duration / tuning.rate, tuning.fadeS + 0.4);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(tuning.gain, t0 + 0.008);
    gain.gain.setTargetAtTime(0, t0 + 0.05, tuning.fadeS / 3);
    source.connect(filter); filter.connect(gain); gain.connect(nodes.effects);
    source.onended = () => { for (const n of [source, filter, gain]) n.disconnect(); };
    source.start(t0);
    source.stop(t0 + len);
    return true;
  }
  return { prepare, ring, get state() { return { ready: !!buffer, failed }; } };
}
