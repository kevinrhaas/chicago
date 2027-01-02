// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * footsteps.js — T-4956: the visitor's own steps, and those of the two people walking nearest.
 *
 * A step is struck by ground covered, never by a timer: the walker's own movement is added up and a
 * foot comes down every `strideOf(speed)` metres, so a step is heard only where one was taken. What it
 * sounds like is what is underfoot (underfoot.js), one short cut of a recorded step (assets/audio,
 * `scene_placement.mode` "footstep") played through a low-pass, never the same cut twice running and
 * each a little different in pace, level and tone. Nothing is heard while the visitor rides, sails,
 * flies, is held, is put somewhere, or stands. Another person's steps fall on their drawn gait.
 *
 * Bounded: one fetch at a time, KEPT surfaces' cuts held (the least used let go), VOICES at once, and
 * nothing fetched until somebody walks with Effects up. A frame with no step allocates nothing.
 */
import { wallsHeard } from './sound-walls.js';

export const STEPS = Object.freeze({
  /** The visitor's steps on the Effects bus; another's beside them at most `near`, gone at `reach_m`. */
  own: .36, near: .5, reach_m: 11, others: 2,
  slowest: .12, still_s: .25, fastest: 15,
  voices: 6, kept: 4, takes: 10, bytes: 4 * 1024 * 1024,
});
/** How each ground is heard: its level, and the top its recording keeps (Hz). Listening choices. */
export const GROUND = Object.freeze({
  earth: { gain: .8, hz: 7000 }, grass: { gain: .62, hz: 5200, wet_hz: 9500 }, plank: { gain: 1, hz: 9000 },
  boards: { gain: .7, hz: 6500 }, stone: { gain: .85, hz: 11000 }, snow: { gain: .75, hz: 9000 }, mud: { gain: .8, hz: 8000 },
});
/** Wood block is played on the stone recording, duller; macadam a little so. */
export const PAVING_HZ = Object.freeze({ woodblock: 3600, macadam: 7000, flags: 11000 });

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** Metres from one footfall to the next at `v` m/s: 0.73 m strolling (1.4 m/s), 1.7 m at a run. */
export const strideOf = v => .3 + .31 * clamp(v, 0, STEPS.fastest);

/** Adds up ground covered and says when a foot comes down. `move` returns 0, or the foot: 1 left, 2 right. */
export function createStepper() {
  let e0 = NaN, n0 = NaN, along = .5, still = 0, foot = 1, v = 0;
  const reset = () => { e0 = n0 = NaN; along = .5; still = 0; v = 0; };
  return {
    reset,
    get speed() { return v; },
    move(e, n, dt, afoot = true) {
      if (!afoot || !(dt > 0) || !Number.isFinite(e) || !Number.isFinite(n)) { reset(); return 0; }
      if (e0 !== e0) { e0 = e; n0 = n; return 0; }
      const d = Math.hypot(e - e0, n - n0), now = d / dt;
      e0 = e; n0 = n;
      // Put somewhere rather than walked there: an arrival, a recall, a seat left.
      if (d > STEPS.fastest * dt + .1) { reset(); e0 = e; n0 = n; return 0; }
      if (now < STEPS.slowest) { if ((still += dt) > STEPS.still_s) { along = .5; v = 0; } return 0; }
      // From a standstill at the pace already reached, then eased, so one long frame is not a sprint.
      v = still > STEPS.still_s || !v ? now : v + (now - v) * (1 - Math.exp(-dt / .15));
      still = 0;
      along += d / strideOf(v);
      if (along < 1) return 0;
      along = Math.min(along - 1, .99); // one foot a frame, however long the frame
      foot = 3 - foot;
      return foot;
    },
  };
}

/** A cut for the next step: any but the last two played. */
export function pickTake(count, last, before, random = Math.random) {
  if (count < 2) return 0;
  const skip = count > 3 ? 2 : 1;
  let i = Math.floor(clamp(random(), 0, .999999) * (count - skip));
  const a = skip === 2 && before !== last ? Math.min(last, before) : last, b = skip === 2 && before !== last ? Math.max(last, before) : Infinity;
  if (a >= 0 && i >= a) i++;
  if (i >= b) i++;
  return Math.min(i, count - 1);
}

/** The step as it is played: { gain, hz, rate } from the ground, the pace and a little chance. */
export function stepVoice(under, v, random = Math.random, out = {}) {
  const g = GROUND[under.surface] ?? GROUND.earth, j = () => 2 * clamp(random(), 0, 1) - 1;
  const top = under.surface === 'stone' ? PAVING_HZ[under.paving] ?? g.hz : under.surface === 'grass' && under.wet > .2 ? g.wet_hz : g.hz;
  out.gain = g.gain * clamp(.62 + .13 * v, .62, 1.3) * 10 ** (1.5 * j() / 20);
  out.hz = top * (1 + .12 * j());
  out.rate = 1 + .05 * j();
  return out;
}

export function createFootsteps({ ctx, output, catalog, walls = null, decodeAudio, people = () => null,
  fetcher = globalThis.fetch?.bind(globalThis), base, random = Math.random, onError = () => {} } = {}) {
  let disposed = false, on = false, year = '', duck = 1, generation = 0, loading = false, controller = null, clock = 0, steps = 0, last = null;
  const sets = new Map(), failed = new Set(), errors = new Set(), voices = new Set(), voice = {};
  const own = createStepper();
  const others = Array.from({ length: STEPS.others }, () => ({ actor: null, d: Infinity, half: -1, stepper: createStepper() }));
  const placement = a => a.runtime_enabled === true && a.scene_placement?.mode === 'footstep' && a.approved_eras?.includes(year.slice(0, 4)) && a.scene_placement.takes?.length;
  const wanted = surface => (catalog()?.assets ?? []).filter(a => placement(a) && a.scene_placement.surface === surface);
  const bytes = () => { let n = 0; for (const s of sets.values()) for (const t of s.takes) n += t.length * 4; return n; };

  async function load(surface) {
    if (loading || sets.get(surface)?.whole) return;
    const asset = wanted(surface).find(a => !failed.has(a.id) && !sets.get(surface)?.from.has(a.id));
    if (!asset) return;
    const from = generation; loading = true; controller = new AbortController();
    try {
      const r = await fetcher(new URL(asset.url, base), { signal: controller.signal });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const whole = await decodeAudio(await r.arrayBuffer());
      if (disposed || from !== generation) return;
      if (whole.numberOfChannels !== 1 || whole.duration > 15 || whole.sampleRate > 48000) throw Error('not a short mono recording of steps');
      const set = sets.get(surface) ?? { takes: [], last: -1, before: -1, used: clock, from: new Set(), whole: false };
      for (const [start, length, gain] of asset.scene_placement.takes) {
        if (set.takes.length >= STEPS.takes) break;
        const cut = cutStep(ctx, whole, start, length, gain); if (cut) set.takes.push(cut);
      }
      set.from.add(asset.id); set.whole = set.takes.length >= STEPS.takes || wanted(surface).every(a => set.from.has(a.id) || failed.has(a.id));
      sets.set(surface, set);
      while (sets.size > STEPS.kept || bytes() > STEPS.bytes) {
        let old = null;
        for (const [k, s] of sets) if (k !== surface && (!old || s.used < sets.get(old).used)) old = k;
        if (!old) break;
        sets.delete(old);
      }
    } catch (e) {
      if (from === generation && e.name !== 'AbortError') { failed.add(asset.id); const m = `${asset.id}: ${e.message}`; errors.add(m); onError(m); }
    } finally { if (from === generation) { loading = false; controller = null; } }
  }
  function play(under, v, foot, actor = null, d = 0) {
    const set = sets.get(under.surface);
    if (!set?.takes.length) { void load(under.surface); return false; }
    set.used = ++clock;
    if (voices.size >= STEPS.voices || (actor && voices.size >= STEPS.voices - 2)) return false;
    const i = pickTake(set.takes.length, set.last, set.before, random); set.before = set.last; set.last = i;
    stepVoice(under, v, random, voice);
    const at = ctx.currentTime, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    let level = voice.gain * duck, hz = voice.hz, pan = null;
    if (actor) {
      const p = { x: actor.e, y: actor.root?.position?.y ?? 0, z: -actor.n }, heard = walls ? wallsHeard(walls, p) : null;
      level *= STEPS.near * (1 - d / STEPS.reach_m) ** 1.5 * (heard?.gain ?? 1); hz = Math.min(hz, heard?.hz ?? hz);
      pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
      pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z;
    } else {
      level *= STEPS.own;
      if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); pan.pan.value = foot === 1 ? -.14 : .14; }
    }
    source.buffer = set.takes[i]; source.playbackRate.value = voice.rate;
    filter.type = 'lowpass'; filter.Q.value = Math.SQRT1_2; filter.frequency.value = hz; gain.gain.value = level;
    source.connect(filter); filter.connect(gain);
    if (pan) { gain.connect(pan); pan.connect(output); } else gain.connect(output);
    const entry = { source, gain };
    voices.add(entry);
    source.onended = () => { voices.delete(entry); source.disconnect(); filter.disconnect(); gain.disconnect(); pan?.disconnect(); };
    source.start(at);
    steps++; last = { surface: under.surface, why: under.why, own: !actor, gain: level, hz, v };
    return true;
  }
  function hush() {
    for (const v of voices) { v.gain.gain.setTargetAtTime(0, ctx.currentTime, .015); }
    own.reset(); for (const o of others) { o.actor = null; o.half = -1; o.stepper.reset(); }
  }
  /** The nearest people out walking, chosen four times a second. */
  function near(e, n) {
    for (const o of others) o.next = null, o.nextD = STEPS.reach_m;
    for (const a of people() ?? []) {
      if (!a?.root?.visible || a.indoors || a.disposed) continue;
      const d = Math.hypot(a.e - e, a.n - n); if (!(d < STEPS.reach_m)) continue;
      if (d < others[0].nextD) { others[1].next = others[0].next; others[1].nextD = others[0].nextD; others[0].next = a; others[0].nextD = d; }
      else if (d < others[1].nextD) { others[1].next = a; others[1].nextD = d; }
    }
    // Keep a slot's person while they are still one of the two, so their stride is not lost.
    if (others[0].next && others[0].next === others[1].actor || others[1].next && others[1].next === others[0].actor) {
      const { next, nextD } = others[0]; others[0].next = others[1].next; others[0].nextD = others[1].nextD; others[1].next = next; others[1].nextD = nextD;
    }
    for (const o of others) if (o.actor !== o.next) { o.actor = o.next; o.half = -1; o.stepper.reset(); }
  }
  return {
    sync({ enabled, year: next } = {}) {
      if (disposed) return;
      if (String(next ?? '') !== year) { this.reset(); year = String(next ?? ''); }
      if (on && !enabled) this.reset();
      on = !!enabled && !!output;
    },
    /** Four times a second while walking is possible: who is near, and the ground's steps made ready. */
    ready(footing) {
      if (!on || !footing) return;
      const e = footing.e, n = footing.n;
      near(e, n);
      if (footing.afoot) void load(footing.under(e, n, footing.y).surface);
      for (const o of others) if (o.actor) void load(footing.underOther(o.actor.e, o.actor.n).surface);
    },
    /** Once a drawn frame: `footing` { afoot, e, n, y, under(e, n, y), underOther(e, n) }. */
    frame(footing, dt) {
      if (!on) return;
      if (!footing || !(dt > 0)) { hush(); return; }
      const foot = own.move(footing.e, footing.n, dt, footing.afoot);
      if (foot) play(footing.under(footing.e, footing.n, footing.y), own.speed, foot);
      for (const o of others) {
        const a = o.actor; if (!a) continue;
        if (!a.root?.visible || a.indoors) { o.actor = null; o.half = -1; continue; }
        const g = a.gait, taken = o.stepper.move(a.e, a.n, dt);
        let down = taken;
        if (g?.bound && Number.isFinite(g.phase)) { const half = Math.floor((((g.phase % 1) + 1) % 1) * 2); down = o.half >= 0 && half !== o.half && o.stepper.speed > .25 ? 1 : 0; o.half = half; }
        if (!down) continue;
        const d = Math.hypot(a.e - footing.e, a.n - footing.n);
        if (d < STEPS.reach_m) play(footing.underOther(a.e, a.n), o.stepper.speed, 1, a, d);
      }
    },
    setDuck(value) { duck = clamp(value, 0, 1); },
    reset() { generation++; controller?.abort(); controller = null; loading = false; hush(); sets.clear(); failed.clear(); },
    get state() { return { voices: voices.size, decodedBytes: bytes(), loading: loading ? 1 : 0, surfaces: [...sets.keys()], steps, last, errors: [...errors] }; },
    dispose() { if (disposed) return; this.reset(); disposed = true; on = false; },
  };
}

/** One step copied out of its recording at its own level, with a 4 ms rise and a 40 ms end. */
export function cutStep(ctx, whole, start, length, gain = 1) {
  const rate = whole.sampleRate, from = Math.round(start * rate), size = Math.min(Math.round(length * rate), whole.length - from);
  if (!(size > .05 * rate)) return null;
  const cut = ctx.createBuffer(1, size, rate), to = cut.getChannelData(0), x = whole.getChannelData(0);
  const rise = Math.round(.004 * rate), fall = Math.round(.04 * rate);
  for (let i = 0; i < size; i++) to[i] = x[from + i] * gain * Math.min(1, i / rise, (size - i) / fall);
  return cut;
}
