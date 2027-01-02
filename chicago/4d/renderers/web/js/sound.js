/** T-3532: recorded environment and owner-supplied score. No synthesized hum,
 * drone, ticker or relay. Audio remains opt-in; one shared gesture-owned context.
 * Music streams; environmental loops have a bounded decoded cache. */
import { SOUND_DEFAULTS, normalVolume, soundLevelsFrom } from './settings-app.js';
import { createRecordedAudio } from './recorded-audio.js';

export const curve = v => normalVolume(v, 0) ** 2;
export function mayStartEarly({ nav = globalThis.navigator, transfer = false } = {}) {
  try { const p = nav?.getAutoplayPolicy?.('audiocontext'); if (p) return p === 'allowed'; } catch {}
  return !!transfer;
}
export function createSound({ audio = () => null, unlock = null, early = false,
  settings = () => null, scene = () => '', environment = () => ({}), workEnvironment = () => ({}), people = () => null, journey = null,
  jaunt = () => null, closingLeft = () => null, roam = () => null,
  // T-4037: the walls between the listener and the town's sounds (sound-walls.js), a getter.
  walls = null,
  storage = (() => { try { return globalThis.localStorage; } catch { return null; } })(),
  doc = globalThis.document ?? null, recordings = createRecordedAudio,
  every = (fn, ms) => setInterval(fn, ms), cancelEvery = clearInterval } = {}) {
  let ctx = null, master = null, effects = null, bed = null, music = null, speech = null, recorded = null, disposed = false;
  let levels = {}, active = false;
  let resuming = false;   // T-3922: inside a tap that has just asked the context to run (`wake`)
  const stored = () => { try { return soundLevelsFrom(JSON.parse(storage?.getItem?.('chicago4d.settings') || '{}')); } catch { return SOUND_DEFAULTS; } };
  function sync() {
    if (disposed) return state();
    const s = settings() ?? stored();
    levels = { master: normalVolume(s.soundMaster, SOUND_DEFAULTS.soundMaster),
      effects: normalVolume(s.soundEffects, SOUND_DEFAULTS.soundEffects),
      ambience: normalVolume(s.soundAmbience, SOUND_DEFAULTS.soundAmbience),
      music: normalVolume(s.soundMusic, SOUND_DEFAULTS.soundMusic),
      // T-3578: jaunt narration has its own bus under Master (js/narration.js plays into it).
      narration: normalVolume(s.soundNarration, SOUND_DEFAULTS.soundNarration) };
    const next = audio();
    if (next && next !== ctx) {
      recorded?.dispose();
      for (const node of [master, effects, bed, music, speech]) node?.disconnect();
      ctx?.removeEventListener?.('statechange', sync); ctx = next;
      master = ctx.createGain(); effects = ctx.createGain(); bed = ctx.createGain(); music = ctx.createGain(); speech = ctx.createGain();
      master.gain.value = 0; music.gain.value = 0;
      master.connect(ctx.destination); effects.connect(master); bed.connect(master); music.connect(master); speech.connect(master);
      recorded = recordings({ ctx, ambience: bed, effects, music, environment, workEnvironment, people, ...(walls ? { walls } : {}) });
      ctx.addEventListener?.('statechange', sync);
    }
    // T-3922: a tap's resume settles after the tap, so inside it the context counts as running:
    // music refused a moment ago starts while the browser still calls it the visitor's own.
    active = !!ctx && (ctx.state === 'running' || (resuming && ctx.state !== 'closed')) && levels.master > 0 && !doc?.hidden && doc?.visibilityState !== 'hidden';
    if (ctx) {
      master.gain.setTargetAtTime(active ? curve(levels.master) : 0, ctx.currentTime, .08);
      effects.gain.setTargetAtTime(curve(levels.effects), ctx.currentTime, .08);
      bed.gain.setTargetAtTime(curve(levels.ambience), ctx.currentTime, .08);
      speech.gain.setTargetAtTime(curve(levels.narration), ctx.currentTime, .08);
      const inTown = !journey || ['exploring', 'inspecting', 'on-jaunt', 'touring'].includes(journey.state);
      recorded.sync({ active, inTown, ambienceOn: levels.ambience > 0, effectsOn: levels.effects > 0, musicOn: levels.music > 0 && inTown,
        musicLevel: levels.music, year: scene(), jaunt: jauntNow(), roam: roamNow() });
    }
    return state();
  }
  // T-3710: the jaunt under way, for its score (recorded-audio.js § scoreCueFor).
  function jauntNow() {
    try {
      const s = jaunt(); if (!s?.jaunt?.id || (s.restored && s.phase === 'outcome')) return null;
      const stop = s.jaunt.stops?.find?.(x => x.id === s.visited?.[s.stopIndex]?.id)?.id ?? null;
      // T-3923: in the closing scene, how many seconds its last words have left (null: unknown).
      const left = s.phase === 'closing' ? closingLeft() : null;
      return { id: s.jaunt.id, version_of: s.jaunt.version_of ?? null, phase: s.phase, stop, session: s.session ?? null,
        left: Number.isFinite(left) ? left : null };
    } catch { return null; }
  }
  // T-3865: the roam under way ({ kind, at }), for its own bed (recorded-audio.js § roamCueFor).
  function roamNow() { try { return roam() ?? null; } catch { return null; } }
  function state() {
    return { context: ctx?.state ?? 'none', levels: { ...levels }, silent: !active, hum: false,
      ambience: active && levels.ambience > 0 ? String(scene()) : null,
      gains: { master: master?.gain.value ?? null, effects: effects?.gain.value ?? null,
        ambience: bed?.gain.value ?? null, music: music?.gain.value ?? null, narration: speech?.gain.value ?? null },
      recorded: recorded?.state ?? null };
  }
  doc?.addEventListener?.('visibilitychange', sync);
  const offJourney = journey?.on?.(sync);
  const effectsFrameActive = () => !disposed && active && ctx?.state === 'running'
    && levels.effects > 0 && !doc?.hidden && doc?.visibilityState !== 'hidden'
    // T-4956: 'landed' too. A direct link goes into the world while the page still says it is landing, and
    // every hoof, tool and step stayed silent; main.js passes nothing active while the gate is open.
    && (!journey || ['landed', 'exploring', 'inspecting', 'on-jaunt', 'touring'].includes(journey.state));
  if (early && mayStartEarly({ transfer: doc?.documentElement?.dataset?.transfer === 'true' }) && stored().soundMaster > 0) unlock?.();
  sync();
  const timer = every(sync, 250);
  return { sync, apply: sync, setting: key => { if (key == null || /^sound/.test(key)) sync(); },
    transportFrame({ active: visible = true } = {}) {
      recorded?.transportFrame?.({ active: visible && effectsFrameActive() });
    },
    /** T-4956: the visitor's own steps (footsteps.js). */
    stepFrame(footing, dt, camera) {
      recorded?.stepFrame?.(!!footing && effectsFrameActive(), footing ?? null, dt, camera);
    },
    workFrame({ active: visible = true } = {}) {
      recorded?.workFrame?.({ active: visible && effectsFrameActive() });
    },
    // Compatibility with arrival callers; no synthetic replacement is played.
    ticker: () => 0, relay: () => false, land: () => false,
    setSpeechActive: on => recorded?.setSpeechActive(on),
    /** T-3922: called inside a tap (gesture-gate.js `onWake`): bring the buses up on the context
     *  the tap resumed or renewed, and let music a refused play left waiting start in the tap. */
    wake() {
      if (disposed) return state();
      resuming = true;
      try { sync(); recorded?.unblock?.(); } finally { resuming = false; }
      return state();
    },
    get state() { return state(); },
    /** T-4037: the walls, for a layer that plays on these buses itself (battle shots, street talk). */
    get walls() { try { return typeof walls === 'function' ? walls() : walls; } catch { return null; } },
    get nodes() { return ctx ? { master, effects, ambience: bed, music, narration: speech } : null; },
    /** T-3578: the context and bus narration plays into, and whether it would be heard now. */
    // Audible is the visitor's levels and a visible page, not the context's state, which can lag a tap's resume.
    get speech() { return ctx ? { ctx, bus: speech, volume: curve(levels.master) * curve(levels.narration), audible: levels.master > 0 && levels.narration > 0 && !doc?.hidden && doc?.visibilityState !== 'hidden' } : null; },
    dispose() { disposed = true; cancelEvery(timer); offJourney?.(); recorded?.dispose();
      doc?.removeEventListener?.('visibilitychange', sync); ctx?.removeEventListener?.('statechange', sync);
      // Let the environmental fade finish before releasing its destination.
      if (master) master.gain.setTargetAtTime(0, ctx.currentTime, .05);
    },
  };
}
