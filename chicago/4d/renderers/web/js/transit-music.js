/**
 * T-3889 — the music of the trip (owner, 2026-11-29: "time travel music … fade in and out music
 * themes from time period but keep it all consistent … time it with the music").
 *
 * The trip has its own five cues in the project's score (audio/catalog.json `score-portal-*`,
 * T-3889: the owner asked for "dramatic and exciting music for the time travel sequences based on
 * year", chose to have them made and kept all five). Each is the main theme's Portage hook driven
 * hard in one era's band, so the whole trip stays in one voice while the period changes under it;
 * recorded, as T-3532 requires: nothing here is synthesised. It opens on the present's cue, and as
 * the ticker enters each era (js/time-portal.js ERA_BANDS) that era's cue crossfades in over the
 * last. Every cue loops seamlessly (tools/prepare_audio.py crossfades its tail into its head), so
 * a load that outlasts a cue's minute just keeps going (owner, 2026-11-29: "fade them into each
 * other so they will sound seamless if it goes longer than 60sec"). A caption passing swells it,
 * as the portal swells; landing lets it go over a few seconds, and the town's own music takes over
 * when the visitor starts to roam (T-3544).
 *
 * Opt-in, as all of the town's sound is: it plays only when Sound is on with Music above zero, or
 * when the visitor had the launch page's music playing as they left it (that page's own switch).
 * Nothing is fetched otherwise. A browser that will not play before a tap starts it on the first.
 *
 * Silence is a pause, not a volume of 0: an iPhone ignores a page's volume, so the speaker "did not
 * work when i tried to mute on my phone or on screen" (Kevin, 2026-12-26). And while the trip's cues
 * play, the page asks for the `ambient` audio session where there is one, which the phone's own
 * silent switch quiets; a plain audio element otherwise plays on past that switch.
 */

/** Each era's cue. Every destination's trip passes through the same cues, so a trip to 1835 and
 * a trip to 1904 sound alike for the stretch they share. */
export function trackFor(era) {
  return ['now', '1904', '1871', '1835', '1812'].includes(era) ? `score-portal-${era}` : null;
}

/** An era must hold this long before the next one takes over: a fast trip that crosses three eras in
 * a second plays the latest of them, not a stutter of all three. */
export const MIN_HOLD_MS = 3000;
/** One era's cue handing over to the next: long enough to read as a hand-off, not a cut. */
export const FADE_MS = 2800;
export const LAND_FADE_MS = 3200;
/** A caption's swell: up by this factor and back over SWELL_MS. */
export const SWELL = 1.45;
export const SWELL_MS = 1600;

/**
 * What the visitor chose, from the town's settings and the launch page's switch. 0 = silent.
 * With Sound on, the town's own levels rule (Music at 0 is silence, never the launch page's).
 * With Sound off, the launch page's music carries on into the trip unless the visitor pressed
 * the arrival's speaker during it (`tripMuted`): Kevin, 2026-12-14, "the volume on off button
 * did not seem to work during loading" — the launch page's music played on whatever it said.
 */
export function transitLevel({ settings = null, launchMusic = null, launchVolume = null, tripMuted = false } = {}) {
  const n = (v, d) => { const x = Number(v); return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : d; };
  const master = n(settings?.soundMaster, 0), music = n(settings?.soundMusic, 0.4);
  if (master > 0) return music > 0 ? Math.min(1, master * music * 1.6) : 0;
  if (launchMusic === 'on' && !tripMuted) return n(launchVolume, 0.6) * 0.8;
  return 0;
}

/** True while the trip's music is the launch page's (Sound off, its switch on, not muted here):
 *  the arrival's speaker then reads as sounding, and a press silences it. */
export function launchCarries({ settings = null, launchMusic = null, tripMuted = false, landed = false } = {}) {
  const master = Number(settings?.soundMaster);
  return !landed && !tripMuted && launchMusic === 'on' && !(Number.isFinite(master) && master > 0);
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
  session = globalThis.navigator?.audioSession ?? null,
} = {}) {
  let catalog = null, loading = null, wanted = null, playing = null, lastSwitch = -Infinity, pending = null;
  let landed = false, stopped = false, swellUntil = 0, ticker = null, armed = false;
  const voices = []; // { id, el, gain, target, held }
  let sessionWas = null;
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

  function askSession() {
    if (sessionWas != null || !session || session.type !== 'auto') return;
    try { session.type = 'ambient'; sessionWas = 'auto'; } catch { /* the browser keeps its own */ }
  }
  function giveBackSession() {
    if (sessionWas == null) return;
    try { if (session.type === 'ambient') session.type = sessionWas; } catch { /* the browser's */ }
    sessionWas = null;
  }

  /** At level 0 every voice stops where it is; above it, the ones still wanted go on from there. */
  function hold(base) {
    for (const v of voices) {
      if (base <= 0 && !v.held) {
        v.held = true; v.gain = 0;
        try { v.el.muted = true; v.el.pause(); } catch { /* gone */ }
      } else if (base > 0 && v.held) {
        v.held = false;
        if (v.target <= 0) continue;
        try { v.el.muted = false; v.el.play()?.catch?.(() => { if (!v.held) armOnGesture(); }); } catch { /* gone */ }
      }
    }
  }

  // One gentle loop moves every voice towards its target, so fades need no audio graph and work on
  // any browser; a swell multiplies the playing voice for a moment.
  function step() {
    const base = level();
    hold(base);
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
    if (!busy && (landed || stopped) && ticker != null) { cancelEvery(ticker); ticker = null; giveBackSession(); }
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
      v = { id, el, gain: 0, target: 1, held: level() <= 0 };
      voices.push(v);
      askSession();
      if (!v.held) { try { await el.play(); } catch { if (!v.held) armOnGesture(); } }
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
      for (const v of voices) if (v.target > 0 && !v.held) v.el.play?.().catch?.(() => {});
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
      hold(level()); // inside the press itself: a phone lets a tap start sound, not a timer
      if (level() > 0) { if (wanted && !playing) era(wanted); run(); }
      else run();
    },
    swell() { if (playing && !landed) { swellUntil = now() + SWELL_MS; run(); } },
    land() { if (landed) return; landed = true; for (const v of voices) v.target = 0; run(); },
    stop() { stopped = true; for (const v of voices) v.target = 0; run(); },
    get state() { return { playing, wanted, landed, voices: voices.map(v => ({ id: v.id, target: v.target, gain: +v.gain.toFixed(3), held: v.held })) }; },
  };
}
