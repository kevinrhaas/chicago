// SPDX-License-Identifier: GPL-3.0-or-later
// T-4329 (People H44). LOCKSTEP: what makes a recorded people-motion run repeatable.
//
// The Mac check of 2026-12-24 ran glessner-household-tour stops 1 and 2 three times in the
// browser recorder (tools/qa_people_motion_t3553.mjs) and got 6, 1 and 1 pose errors at stop 1
// and 0, 0 and 1 at stop 2, three digests. Its clock was already scripted (THREE.Clock), but
// four things still came from the machine and the moment, not from the run:
//
//   1. WHEN WORK LANDS. A figure's level is fetched, parsed, worked as cloth in a worker and
//      built in turns of the build queue (humans.js pumpBuilds, a requestAnimationFrame and
//      BUILD_SLICE_MS of performance.now() a turn); route jobs (route.js planLater) and face
//      pages run between frames too. The recorder played 30 frames per page.evaluate, so a
//      body swapped in, or a host's way was found, at whichever frame the real clock reached
//      first. A new body or a walk started a frame later is a different pose stream.
//   2. WALL-CLOCK BUDGETS INSIDE A FRAME. human-days.js lets people enter their next span only
//      for ENTER_BUDGET_MS of performance.now(), crowd.js and route.js slice their work by it,
//      takeSteps learns step costs from it, and jaunt-stage.js asks for a horse again every 2 s
//      of Date.now(). The same frame did different work on a busy or an idle machine.
//   3. WAITING ON REAL TIME. Before each stop the recorder's load() stepped one frame a REAL
//      second until the near bodies were in, so the town had moved on 3 frames in one run and
//      9 in the next before the stop was sampled; the world was entered with the app's own
//      loop still running at the machine's rate.
//   4. Math.random() was the browser's own (39 modules use it: talk, tales, audio, drift).
//
// So, in the page (installLockstep is handed to context.addInitScript as it stands, and is
// called directly by tools/test_people_motion_lockstep.mjs in Node), from hold() on:
//   - performance.now() and Date.now() are a VIRTUAL clock: frame k reads base + k * frameMs,
//     plus EPS_MS for every read within the frame (so any loop that spins on the clock ends,
//     and a budget is a count of reads, not of microseconds). The recorder advances it.
//   - Math.random() is a seeded generator (mulberry32 over FNV-1a of a label); seed(label)
//     restarts it, so each recorded run draws the same numbers.
//   - requestAnimationFrame() callbacks are held and delivered by the recorder: once per frame
//     and while it waits, never on the display's clock.
//   - settle(busy) waits, on the real event loop, until busy() says nothing is in flight (the
//     recorder's busy(): levels being made, builds queued, route jobs, face pages), delivering
//     held animation frames as it goes. The recorder calls it after every frame it steps, so
//     everything a frame asked for is in before the next frame runs: on any machine, the same.
// What it cannot hold: a page error, a GPU's own rasterisation, and anything still loading
// when settle gives up (maxMs). Each give-up is counted (stats.unsettled) and printed with the
// run, so a run that was not held is never mistaken for one that was.

/**
 * Install the lockstep kit on `options.target` (default globalThis) as `__qaLockstep`. Dormant
 * until hold(). SELF-CONTAINED: it is serialised into the page by addInitScript, so it may not
 * close over anything in this module.
 */
export function installLockstep(options) {
  const g = (options && options.target) || globalThis;
  if (g.__qaLockstep) return g.__qaLockstep;
  const EPS_MS = (options && options.epsMs) || 0.001;
  const perf = g.performance;
  const real = {
    now: perf && typeof perf.now === 'function' ? perf.now.bind(perf) : () => g.Date.now(),
    ownNow: !!perf && Object.prototype.hasOwnProperty.call(perf, 'now'), perfNow: perf && perf.now,
    date: g.Date.now.bind(g.Date), dateNow: g.Date.now,
    random: g.Math.random,
    raf: typeof g.requestAnimationFrame === 'function' ? g.requestAnimationFrame : null,
    caf: typeof g.cancelAnimationFrame === 'function' ? g.cancelAnimationFrame : null,
    timeout: g.setTimeout.bind(g),
  };
  const hash = (text) => {
    let h = 0x811c9dc5;
    const s = String(text);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  };
  let seedState = 0;
  const random = () => {
    seedState = (seedState + 0x6d2b79f5) >>> 0;
    let t = seedState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const L = {
    held: false, frameMs: 1000 / 30, k: 0, base: 0, dateBase: 0, reads: 0, seedText: null,
    rafs: [], rafId: 0, errors: [],
    stats: { frames: 0, settles: 0, loops: 0, unsettled: 0, delivered: 0, lastWhy: null },
  };
  const vnow = () => L.base + L.k * L.frameMs + (L.reads++) * EPS_MS;
  L.realNow = real.now;
  /** The virtual time at the start of frame k, ms (what an animation frame is handed). */
  L.frameTime = () => L.base + L.k * L.frameMs;
  L.seed = (text) => { L.seedText = String(text); seedState = hash(text); return L.seedText; };
  /** Begin: from now on time, chance and animation frames are the recorder's. */
  L.hold = ({ fps = 30, seed = 'lockstep' } = {}) => {
    L.seed(seed);
    if (L.held) return L;
    L.frameMs = 1000 / fps;
    L.base = real.now(); L.dateBase = real.date(); L.k = 0; L.reads = 0;
    perf.now = vnow;
    g.Date.now = () => L.dateBase + (vnow() - L.base);
    g.Math.random = random;
    g.requestAnimationFrame = (fn) => { const id = ++L.rafId; L.rafs.push([id, fn]); return id; };
    g.cancelAnimationFrame = (id) => { const i = L.rafs.findIndex((r) => r[0] === id); if (i >= 0) L.rafs.splice(i, 1); };
    L.held = true;
    return L;
  };
  /** End: the machine's clock, chance and frames again; held frames go to the real one. */
  L.release = () => {
    if (!L.held) return L;
    if (real.ownNow) perf.now = real.perfNow; else delete perf.now;
    g.Date.now = real.dateNow; g.Math.random = real.random;
    if (real.raf) g.requestAnimationFrame = real.raf; else delete g.requestAnimationFrame;
    if (real.caf) g.cancelAnimationFrame = real.caf; else delete g.cancelAnimationFrame;
    const left = L.rafs.splice(0);
    if (real.raf) for (const [, fn] of left) real.raf.call(g, fn);
    L.held = false;
    return L;
  };
  /** Frame k (default the next): the virtual clock to its start, its reads from zero. */
  L.frame = (k) => { L.k = Number.isFinite(k) ? k : L.k + 1; L.reads = 0; L.stats.frames++; return L.k; };
  /** The animation frames held so far, run now (each once, as a display frame runs them). */
  L.deliver = () => {
    const due = L.rafs.splice(0), t = L.frameTime();
    for (const [, fn] of due) {
      try { fn(t); } catch (e) { if (L.errors.length < 20) L.errors.push(String(e && e.stack || e)); }
    }
    L.stats.delivered += due.length;
    return due.length;
  };
  /**
   * Wait on the real event loop until `busy()` returns nothing (falsy) on `calm` checks running,
   * delivering held animation frames between checks. `busy` names what is still in flight (a
   * string) or returns falsy. Gives up after `maxMs` of real time: { ok: false, why }.
   */
  L.settle = async (busy, { maxMs = 30000, calm = 2 } = {}) => {
    const t0 = real.now();
    let quiet = 0, loops = 0, why = null;
    L.stats.settles++;
    for (;;) {
      loops++;
      L.deliver();
      await new Promise((resolve) => real.timeout(resolve, 0));
      try { why = busy ? busy() : null; } catch (e) { why = `busy() threw: ${e && e.message}`; }
      if (!why) { if (++quiet >= calm) break; } else quiet = 0;
      if (real.now() - t0 > maxMs) { L.stats.unsettled++; L.stats.lastWhy = String(why); break; }
    }
    L.stats.loops += loops;
    return { ok: !why, why: why || null, loops };
  };
  g.__qaLockstep = L;
  return L;
}

/** A fingerprint of a recorded trace's frames, every field in order (FNV-1a of its JSON), hex. */
export function traceDigest(frames) {
  const text = JSON.stringify(frames);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
