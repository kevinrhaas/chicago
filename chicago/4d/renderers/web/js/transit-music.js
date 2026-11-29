/**
 * T-3889 — the music of the trip (owner, 2026-11-29: "time travel music … fade in and out music
 * themes from time period but keep it all consistent … time it with the music").
 *
 * No new audio: the trip is played from the project's own score (audio/catalog.json, the same
 * owner-selected cues the town and the jaunts use, every one cut from the one main theme, so the
 * whole trip stays in one voice — and T-3532 stands: nothing here is synthesised). It opens on the
 * destination's own jaunt opening while the ticker is in the present, and as the ticker enters each
 * era (js/time-portal.js ERA_BANDS) that era's theme fades in over the last: ragtime through the
 * Prairie Avenue years, the wooden city before the fire, the river town, the fort. A caption
 * passing swells it, as the portal swells; landing lets it go over a few seconds, and the town's
 * own music takes over when the visitor starts to roam (T-3544).
 *
 * Opt-in, as all of the town's sound is: it plays only when Sound is on with Music above zero, or
 * when the visitor had the launch page's music playing as they left it (that page's own switch).
 * Nothing is fetched otherwise. A browser that will not play before a tap starts it on the first.
 */

/** Each era's theme. `now` is the destination's own opening, so every trip begins in its key. */
export function trackFor(era, targetYear) {
  if (era === 'now') return `score-jaunt-opening-${targetYear}`;
  // The liveliest cue each era has (owner, 2026-11-29: "dramatic and exciting … based on year"):
  // a driving ragtime, the frontier fiddle ballad and reel. 1871 has only its underscore so far.
  return ({ 1904: 'ragtime-trolley-hop', 1871: 'score-bed-1871-city', 1835: '1-border-ballad', 1812: '7-reel-of-the-frontier-3' })[era] ?? null;
}

/** An era must hold this long before the next one takes over: a fast trip that crosses three eras in
 * a second plays the latest of them, not a stutter of all three. */
export const MIN_HOLD_MS = 2200;
export const FADE_MS = 1400;
export const LAND_FADE_MS = 3200;
/** A caption's swell: up by this factor and back over SWELL_MS. */
export const SWELL = 1.45;
export const SWELL_MS = 1600;

/** What the visitor chose, from the town's settings and the launch page's switch. 0 = silent. */
export function transitLevel({ settings = null, launchMusic = null, launchVolume = null } = {}) {
  const n = (v, d) => { const x = Number(v); return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : d; };
  const master = n(settings?.soundMaster, 0), music = n(settings?.soundMusic, 0.4);
  if (master > 0 && music > 0) return Math.min(1, master * music * 1.6);
  if (launchMusic === 'on') return n(launchVolume, 0.6) * 0.8;
  return 0;
}

export function createTransitMusic({
  targetYear = 1835,
  catalogUrl = null,
  audioBase = null,
  level = () => 0,
  makeAudio = () => new Audio(),
  fetcher = typeof fetch === 'function' ? (...a) => fetch(...a) : null,
  now = () => performance.now(),
  every = (fn, ms) => setInterval(fn, ms),
  cancelEvery = id => clearInterval(id),
  wait = (fn, ms) => setTimeout(fn, ms),
  doc = globalThis.document ?? null,
} = {}) {
  let catalog = null, loading = null, wanted = null, playing = null, lastSwitch = -Infinity, pending = null;
  let landed = false, stopped = false, swellUntil = 0, ticker = null, armed = false;
  const voices = []; // { id, el, gain, target }
  const opus = (() => { try { return !!makeAudio().canPlayType?.('audio/ogg; codecs="opus"'); } catch { return false; } })();

  async function urlFor(id) {
    if (!catalogUrl || !fetcher) return null;
    loading ??= fetcher(catalogUrl, { cache: 'force-cache' }).then(r => (r?.ok ? r.json() : null)).catch(() => null);
    catalog ??= await loading;
    const a = (catalog?.assets || []).find(x => x.id === id && x.runtime_enabled !== false);
    if (!a) return null;
    const file = opus && a.opus ? a.opus : a.aac || a.opus;
    try { return file ? new URL(file, audioBase || catalogUrl).href : null; } catch { return null; }
  }

  // One gentle loop moves every voice towards its target, so fades need no audio graph and work on
  // any browser; a swell multiplies the playing voice for a moment.
  function step() {
    const base = level();
    const t = now();
    const swell = t < swellUntil ? 1 + (SWELL - 1) * Math.sin(Math.PI * (1 - (swellUntil - t) / SWELL_MS)) : 1;
    let busy = false;
    for (const v of [...voices]) {
      const goal = v.target * base * (v.id === playing ? swell : 1);
      const rate = (landed ? 1 / LAND_FADE_MS : 1 / FADE_MS) * 50;
      v.gain += Math.max(-rate, Math.min(rate, goal - v.gain));
      try { v.el.volume = Math.max(0, Math.min(1, v.gain)); } catch { /* iOS keeps its own volume */ }
      if (v.target === 0 && v.gain <= 0.001) {
        try { v.el.pause(); v.el.removeAttribute('src'); v.el.load?.(); } catch { /* gone */ }
        voices.splice(voices.indexOf(v), 1);
      } else busy = true;
    }
    if (!busy && (landed || stopped) && ticker != null) { cancelEvery(ticker); ticker = null; }
  }
  const run = () => { ticker ??= every(step, 50); };

  async function play(id) {
    if (!id || id === playing || stopped || landed) return;
    playing = id;
    lastSwitch = now();
    for (const v of voices) if (v.id !== id) v.target = 0;
    let v = voices.find(x => x.id === id);
    if (!v) {
      const src = await urlFor(id);
      if (!src || playing !== id || stopped || landed) return;
      const el = makeAudio();
      el.preload = 'auto'; el.loop = true; el.volume = 0; el.src = src;
      v = { id, el, gain: 0, target: 1 };
      voices.push(v);
      try { await el.play(); } catch { armOnGesture(); }
    }
    v.target = 1;
    run();
  }

  // A browser that refused to play before a tap: the first tap or key starts the voices.
  function armOnGesture() {
    if (armed || !doc?.addEventListener) return;
    armed = true;
    const go = () => {
      doc.removeEventListener('pointerdown', go, true); doc.removeEventListener('keydown', go, true);
      armed = false;
      for (const v of voices) if (v.target > 0) v.el.play?.().catch?.(() => {});
    };
    doc.addEventListener('pointerdown', go, true); doc.addEventListener('keydown', go, true);
  }

  function era(e) {
    wanted = e;
    if (landed || stopped || level() <= 0) return;
    const id = trackFor(e, targetYear);
    const since = now() - lastSwitch;
    if (pending != null) return; // the switch already queued will read `wanted` when it runs
    if (since >= MIN_HOLD_MS) { void play(id); return; }
    pending = wait(() => { pending = null; if (!landed && !stopped) void play(trackFor(wanted, targetYear)); }, MIN_HOLD_MS - since);
  }

  return {
    era,
    /** Sound was just turned on (or off) mid-trip: start on the era the ticker is in, or let go. */
    sync() {
      if (level() > 0) { if (wanted && !playing) era(wanted); run(); }
      else run();
    },
    swell() { if (playing && !landed) { swellUntil = now() + SWELL_MS; run(); } },
    land() { if (landed) return; landed = true; for (const v of voices) v.target = 0; run(); },
    stop() { stopped = true; for (const v of voices) v.target = 0; run(); },
    get state() { return { playing, wanted, landed, voices: voices.map(v => ({ id: v.id, target: v.target, gain: +v.gain.toFixed(3) })) }; },
  };
}
