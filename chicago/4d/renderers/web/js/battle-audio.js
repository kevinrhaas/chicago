// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * battle-audio.js — the 18+ jaunts' gunshots, heard where they are fired.
 *
 * The owner, 2026-11-30 (the 18+ Battle of Fort Dearborn on his iPhone: "there was no battle
 * shooting or blood"): the 18+ tellings stage the shots with a flash and powder smoke
 * (human-fight.js createFightFx); now each shot is heard as well, from the muzzle it leaves.
 *
 * The sound is one recording, a real musket fired outdoors (Freesound 538795, CC0, catalogued as
 * `musket-outdoors`, placement mode `battle-shot`); the muskets, rifle and pistols of 1812 all
 * use it, a little off pitch each time so a volley is not one sound repeated. Reconstructed
 * (liberty L-1812-adult-jaunts): the recording is not of these guns, and its distance is ours.
 *
 * Only the stage plays it (jaunt-stage.js `hear`), and the stage shoots only in an 18+ telling
 * (tools/compile_jaunts.py refuses `act` anywhere else), so no student telling ever hears it.
 *
 *   createBattleAudio({ sound })  `sound()` is the page's sound (sound.js: `nodes`, `state`)
 *     prepare()                   fetch and decode the recording once (a gun is put in a hand)
 *     shot(at, eye)               one shot at a world point, heard from `eye`; false when not heard
 *     state                       { ready, voices, failed }
 */
import { AUDIO_BASE } from './recorded-audio.js';
import { wallsHeard } from './sound-walls.js';

export const SHOT_MODE = 'battle-shot';
/** At most this many shots sound at once (a volley of 30 is 6 voices, the rest heard in them). */
export const SHOT_LIMITS = Object.freeze({ voices: 6, sourceSeconds: 6 });

const finite = (x) => Number.isFinite(x);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** The catalogued shot: runtime-enabled, approved for 1812, placed as `battle-shot`; or null. */
export function shotPlacement(catalog) {
  for (const a of catalog?.assets ?? []) {
    const p = a?.scene_placement;
    if (a.runtime_enabled === true && a.approved_eras?.includes('1812') && p?.mode === SHOT_MODE && typeof a.url === 'string') {
      return { asset: a, gain: finite(p.gain) ? p.gain : 0.5, half_m: p.half_m ?? 40, max_distance_m: p.max_distance_m ?? 900,
        lowpass_hz: p.lowpass_hz ?? [14000, 1500], lowpass_far_m: p.lowpass_far_m ?? 500 };
    }
  }
  return null;
}

/** How a shot `d` metres off is heard: { gain, lowpassHz }, or null past its reach. */
export function shotHeard(p, d) {
  if (!p || !finite(d) || d < 0 || d > p.max_distance_m) return null;
  const reach = p.max_distance_m;
  const gain = p.gain / (1 + d / p.half_m) * (1 - smooth((d - reach * 0.6) / (reach * 0.4)));
  if (gain < 0.002) return null;
  const [near, far] = p.lowpass_hz;
  return { gain, lowpassHz: Math.round(near * (far / near) ** smooth(d / p.lowpass_far_m)) };
}

export function createBattleAudio({ sound = () => null, fetcher = globalThis.fetch?.bind(globalThis), base = AUDIO_BASE,
  random = Math.random } = {}) {
  let placement = null, buffer = null, loading = null, failed = false, ctxOf = null;
  const voices = new Set();
  function prepare() {
    if (buffer || loading || failed || !fetcher) return loading;
    const s = sound(), ctx = s?.nodes ? s.speech?.ctx ?? null : null;
    if (!ctx) return null; // no context yet (sound never turned on): asked again at the next gun
    loading = (async () => {
      try {
        const r = await fetcher(new URL('catalog.json', base));
        if (!r.ok) throw Error(`HTTP ${r.status}`);
        placement = shotPlacement(await r.json());
        if (!placement) throw Error('no battle-shot recording');
        const media = await fetcher(new URL(placement.asset.url, base));
        if (!media.ok) throw Error(`HTTP ${media.status}`);
        const decoded = await ctx.decodeAudioData(await media.arrayBuffer());
        if (decoded.duration > SHOT_LIMITS.sourceSeconds) throw Error('shot exceeds its length budget');
        buffer = decoded; ctxOf = ctx;
      } catch (err) {
        failed = true; console.warn('[4D Chicago] battle audio', err?.message ?? err);
      } finally { loading = null; }
    })();
    return loading;
  }
  function shot(at, eye = null) {
    const s = sound(), nodes = s?.nodes, ctx = s?.speech?.ctx;
    if (!at || !nodes?.effects || !ctx) return false;
    if (!buffer || ctx !== ctxOf) { if (ctx !== ctxOf) buffer = null; void prepare(); return false; }
    if (s.state?.silent || !(s.state?.levels?.effects > 0)) return false;
    const d = eye && finite(eye.x) ? Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) : placement.half_m;
    const heard = shotHeard(placement, d);
    if (!heard) return false;
    if (voices.size >= SHOT_LIMITS.voices) {
      // The faintest gives way to a nearer one; otherwise this shot is heard in the others.
      let faint = null;
      for (const v of voices) if (!faint || v.gain < faint.gain) faint = v;
      if (!faint || heard.gain < 1.5 * faint.gain) return false;
      try { faint.source.stop(); } catch { /* ended */ }
      voices.delete(faint);
    }
    const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter(), pan = ctx.createPanner();
    source.buffer = buffer; source.playbackRate.value = 0.9 + 0.2 * random();
    // T-4037: a shot beyond the walls (the stockade, a house) is heard through them.
    const through = wallsHeard(s.walls ?? null, at);
    gain.gain.value = heard.gain * through.gain;
    filter.type = 'lowpass'; filter.Q.value = Math.SQRT1_2; filter.frequency.value = Math.min(heard.lowpassHz, through.hz);
    // Distance is authored above; the panner gives the direction only.
    pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
    pan.positionX.value = at.x; pan.positionY.value = at.y; pan.positionZ.value = at.z;
    source.connect(filter); filter.connect(gain); gain.connect(pan); pan.connect(nodes.effects);
    const v = { source, gain: heard.gain };
    voices.add(v);
    source.onended = () => { voices.delete(v); for (const n of [source, filter, gain, pan]) n.disconnect(); };
    // A shot far off is heard after it is seen: sound takes about 3 ms a metre.
    source.start(ctx.currentTime + 0.01 + d / 343);
    return true;
  }
  return { prepare, shot, get state() { return { ready: !!buffer, voices: voices.size, failed }; } };
}
