#!/usr/bin/env node
/**
 * T-3857 — WHAT EACH PER-FRAME PASS COSTS, ON A REAL GPU, IN FRAMES A SECOND.
 *
 *   node tools/measure_frame_costs.mjs [--years 1904,1871,1812] [--only desktop|phone]
 *        [--seconds 5] [--min-ms 0.25] [--toggles a,b] [--headless] [--json f]
 *        [--detail full|balanced|light|auto] [--quality 2|1.5|1|auto] [--pacing fixed|fast|adaptive]
 *        [--desktop-size 1280x800@2] [--weather rain|snow]
 *        (T-4161: rain also soaks the ground and thickens the haze; switches `splash`, `wet`)
 *
 * The view-occlusion filter was kept on for months from triangle counts and was about 40 % of
 * every frame (T-3855, 2026-11-29). This asks the same question of everything else the frame
 * does, the honest way: the same turn at the same place with one pass left out, read in
 * frames a second against the same turn with it in.
 *
 * It must run on a machine with a GPU (Kevin's Mac, his weak PC): a SwiftShader runner's frame
 * rate says nothing about one. The browser is started with vsync and the frame-rate limit off,
 * so a frame is drawn as soon as the last one is done and a pass's cost shows as fps (a 60 Hz
 * cap would hide every saving on a machine that already makes 60). Frame pacing is Fixed, so
 * the governor's resolution changes never move a reading.
 *
 * For each year and viewport it:
 *   1. turns the eye 45° a second at the year's stand, under the JavaScript profiler, and
 *      prints the frame (median ms, fps), the animation-loop CPU per frame, the GPU's own ms
 *      per frame where the browser has EXT_disjoint_timer_query_webgl2, the busiest functions,
 *      and every pass's own ms per frame (each pass is wrapped in performance.now);
 *   2. turns again with each pass that costs at least --min-ms left out, and with each render
 *      switch (shadows every other frame, shadows off, the occlusion filter, the planar covers,
 *      the shadow casters' cull, the far merge, one sharpness step down), a baseline taken
 *      again after every few, and prints the fps each one buys.
 * Leaving a pass out freezes what it moves; a reading is a cost, never a proposal to drop it
 * (people, horses and carriages are never dropped on any device: chicago-memory rule).
 *
 * It serves the SOURCE tree (renderers/web/index.html), so no publish is needed.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes(`--${k}`);
const YEARS = arg('years', '1904,1871,1812').split(',');
const ONLY = arg('only', null);
const SECONDS = Number(arg('seconds', 5));
const MIN_MS = Number(arg('min-ms', 0.25));
const ONLY_TOGGLES = arg('toggles', null)?.split(',') ?? null;
const JSON_OUT = arg('json', null);
const PORT = Number(process.env.FRAME_COSTS_PORT || 4207);
// `--detail auto --quality auto` reads a computer as it boots itself (a weak PC: Balanced, Low).
const DESKTOP_DETAIL = arg('detail', 'full');
const DESKTOP_QUALITY = arg('quality', '2');
// `--pacing fast` keeps a weak computer's own Fast pacing (shadows every other frame, lower scale).
const PACING = arg('pacing', 'fixed');
// T-4035: `--weather rain` or `--weather snow`: it falls at full strength through every reading.
const WEATHER = arg('weather', null);
// `--desktop-size 1920x1080@1`: the desktop window as a weak PC's monitor is.
const [DW, DH, DS] = (arg('desktop-size', '1280x800@2').match(/^(\d+)x(\d+)@([\d.]+)$/) ?? [0, 1280, 800, 2]).slice(1).map(Number);

/** Where each year is read: its busiest everyday stand, and for 1871 the fire night downtown. */
const STANDS = {
  1904: { anchor: 'glessner_house' },
  1871: { anchor: 'fire_court_house', fire: '1871-10-09T01:30' },
  1812: { anchor: 'first_fort_parade' },
};
const VIEWPORTS = [
  // Kevin's "High": Full detail, Sharpness High (2x).
  { id: 'desktop', width: DW, height: DH, scale: DS, touch: false, mobile: false, detail: DESKTOP_DETAIL === 'auto' ? null : DESKTOP_DETAIL,
    quality: DESKTOP_QUALITY === 'auto' ? null : Number(DESKTOP_QUALITY) },
  // A phone as the town treats one: touch, its own detail and sharpness choice.
  { id: 'phone', width: 390, height: 780, scale: 3, touch: true, mobile: true, detail: null, quality: null },
].filter((v) => !ONLY || v.id === ONLY);

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2', '.txt': 'text/plain', '.md': 'text/markdown',
};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(ROOT, url);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

/** Runs in the page once the town is up: wraps every pass and the draw, and returns nothing. */
function install() {
  const a = window.__chicago4d;
  const P = () => a.framePasses();
  // name: [owner, method]. Owners are read again at every wrap, so a detail change is followed.
  const PASSES = {
    terrain: [() => a.terrain, 'update'], groundReach: [() => a.terrain, 'updateGroundReach'],
    nightLights: [() => P().nightLights, 'update'], interactions: [() => P().interactions, 'update'],
    figureLight: [() => a.figureLight, 'update'],
    worldFollow: [() => a.world, 'follow'], worldAim: [() => a.world, 'aim'],
    contextCity: [() => P().contextCity, 'update'], flora: [() => a.flora, 'update'],
    trees: [() => a.trees, 'update'], streetTrees: [() => P().streetTrees, 'update'],
    streetFurniture: [() => P().streetFurniture, 'update'], frontYards: [() => P().frontYards, 'update'],
    backYards: [() => P().backYards, 'update'], gardens: [() => P().gardens, 'update'],
    railway: [() => P().railway, 'update'], flags: [() => P().flags, 'update'],
    crossings: [() => P().crossings, 'update'], vessels: [() => P().vessels, 'update'],
    parkedTransport: [() => P().parkedTransport, 'update'],
    townTransportNear: [() => a.townTransport, 'ensureNear'], townTransport: [() => a.townTransport, 'update'],
    townTransportCards: [() => a.townTransport, 'refreshInteractions'], trafficCards: [() => a.trafficCards, 'update'],
    standingHorses: [() => P().standingHorses, 'update'], residency: [() => P().residency, 'tick'],
    humans: [() => a.humans, 'update'], crowd: [() => a.crowd, 'update'], duties: [() => a.duties, 'update'],
    days: [() => a.days, 'update'], jauntHosts: [() => a.jauntHosts, 'update'], jauntStage: [() => a.jauntStage, 'update'],
    fire: [() => a.fire, 'update'], houseDoors: [() => a.houseDoors, 'update'], spacing: [() => a.spacing, 'update'],
    hideAtEye: [() => a.humans, 'hideAtEye'], nameCards: [() => a.nameCards, 'update'],
    workActivity: [() => a.workActivity, 'update'], soundTransport: [() => a.sound, 'transportFrame'],
    soundWork: [() => a.sound, 'workFrame'], navigation: [() => a.navigation, 'update'],
    todayView: [() => a.todayView, 'update'], gaze: [() => a.target, 'tick'],
    navigator: [() => P().navigatorUi, 'update'], interactKey: [() => P().interactKey, 'refresh'],
    hudAltitude: [() => a.hud, 'setAltitude'],
    weather: [() => a.weather, 'update'],   // T-4035: the weather's CPU per frame
  };
  const fc = window.__fc = { ms: {}, off: new Set(), frames: [], offscreen: { n: 0, ms: 0 }, gpu: [], names: Object.keys(PASSES) };
  for (const [name, [owner, key]] of Object.entries(PASSES)) {
    const obj = owner();
    if (!obj || typeof obj[key] !== 'function' || obj[key].__fc) continue;
    const orig = obj[key];
    const wrapped = function (...args) {
      if (fc.off.has(name)) return undefined;
      const t = performance.now();
      try { return orig.apply(this, args); } finally { fc.ms[name] = (fc.ms[name] ?? 0) + performance.now() - t; }
    };
    wrapped.__fc = true;
    obj[key] = wrapped;
  }
  // The loop's own span: governor.setTier opens a drawn frame's callback, frameDrawn closes it.
  const g = P().governor;
  const setTier = g.setTier, frameDrawn = g.frameDrawn;
  let open = null;
  g.setTier = function (...x) { open = performance.now(); fc.frameN++; return setTier.apply(this, x); };
  g.frameDrawn = function (...x) {
    const r = frameDrawn.apply(this, x);
    if (open !== null && fc.render) { fc.frames.push([open, performance.now() - open, fc.render]); fc.render = 0; }
    open = null; return r;
  };
  // Shadows every other frame: the governor's own switch, held.
  fc.shadowEvery = 1;
  // The getter is read more than once a frame, so the frame is counted where it opens.
  fc.frameN = 0;
  const fresh = Object.getOwnPropertyDescriptor(g, 'shadowFresh').get;
  Object.defineProperty(g, 'shadowFresh', { configurable: true, get() {
    if (fc.shadowEvery === 0) return false;
    return fc.shadowEvery === 1 ? fresh.call(g) : (fc.frameN % fc.shadowEvery) === 0; } });
  // The draw, on screen only (gpu-pick's one-pixel passes are offscreen and counted apart).
  const r = a.renderer, gl = r.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  fc.timer = !!ext;
  const pending = [];
  const render = r.render;
  r.render = function (...args) {
    const off = r.getRenderTarget() !== null;
    const t = performance.now();
    let q = null;
    if (!off && ext && !fc.queryOpen) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); fc.queryOpen = true; }
    try { return render.apply(this, args); } finally {
      if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); fc.queryOpen = false; pending.push(q); }
      const ms = performance.now() - t;
      if (off) { fc.offscreen.n++; fc.offscreen.ms += ms; } else fc.render = (fc.render ?? 0) + ms;
      for (let i = pending.length - 1; i >= 0; i--) {
        const p = pending[i];
        if (!gl.getQueryParameter(p, gl.QUERY_RESULT_AVAILABLE)) continue;
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) fc.gpu.push(gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(p); pending.splice(i, 1);
      }
    }
  };
}

/** Runs in the page: one turn of `seconds` at the stand, and what it cost. */
async function turn({ seconds, pose }) {
  const a = window.__chicago4d, fc = window.__fc;
  if (a.framePasses().gateOpen || a.welcome?.state !== 'world') throw new Error(`the town is held under the gate (welcome ${a.welcome?.state})`);
  fc.ms = {}; fc.frames = []; fc.gpu = []; fc.offscreen = { n: 0, ms: 0 };
  const t0 = performance.now();
  await new Promise((resolve) => {
    const f = () => {
      const el = (performance.now() - t0) / 1000;
      if (el >= seconds) { resolve(); return; }
      a.walker.teleport({ ...pose, yaw_deg: (pose.yaw_deg ?? 0) + 45 * el });
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const fr = fc.frames.slice(3);
  const n = fr.length || 1;
  const iv = []; for (let i = 1; i < fr.length; i++) iv.push(fr[i][0] - fr[i - 1][0]);
  const med = (xs) => { const s = xs.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  const wall = fr.length > 1 ? fr[fr.length - 1][0] - fr[0][0] : null;
  const passes = Object.fromEntries(Object.entries(fc.ms).map(([k, v]) => [k, v / n]).sort((x, y) => y[1] - x[1]));
  const s = a.stats?.() ?? {};
  return {
    frames: fr.length, fps: wall ? (fr.length - 1) * 1000 / wall : null, frameMs: med(iv),
    p90Ms: iv.length ? iv.slice().sort((x, y) => x - y)[Math.floor(iv.length * 0.9)] : null,
    loopCpuMs: med(fr.map((x) => x[1])), renderCpuMs: med(fr.map((x) => x[2])), gpuMs: med(fc.gpu),
    offscreenPerFrame: fc.offscreen.n / n, offscreenMsPerFrame: fc.offscreen.ms / n,
    passes, ratio: a.renderer.getPixelRatio(), drawCalls: s.drawCalls ?? s.rendererCalls, triangles: s.triangles,
  };
}

/** Runs in the page: put one switch in force (on = the town as it ships). */
async function setSwitch({ name, on }) {
  const a = window.__chicago4d, fc = window.__fc;
  if (name.startsWith('pass:')) { const p = name.slice(5); if (on) fc.off.delete(p); else fc.off.add(p); return true; }
  switch (name) {
    case 'shadowsEveryOther': fc.shadowEvery = on ? 1 : 2; return true;
    case 'shadowsFrozen': fc.shadowEvery = on ? 1 : 0; return true;
    case 'shadowsOff': a.renderer.shadowMap.enabled = on; a.scene3d.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); return true;
    // These return the state now in force, so `off` answers false when it worked.
    case 'viewOcclusion': if (!('occluders' in a.glessnerOcclusionStats())) return false;
      return a.setGlessnerOcclusion(on) === on;
    case 'planarCovers': if (!('occluders' in a.glessnerOcclusionStats())) return false;
      return a.setPlanarCovers(on) === on;
    // three's BatchedMesh culls and sorts every instance on every pass (camera and shadow).
    case 'batchCull': case 'batchSort': {
      const key = name === 'batchCull' ? 'perObjectFrustumCulled' : 'sortObjects';
      fc[key] ??= [];
      if (!on) { a.scene3d.traverse((o) => { if (o.isBatchedMesh && o[key]) { o[key] = false; fc[key].push(o); } }); return fc[key].length > 0; }
      for (const o of fc[key]) o[key] = true; fc[key] = []; return true;
    }
    case 'shadowsEveryThird': fc.shadowEvery = on ? 1 : 3; return true;
    // T-3857: the ground's pieces culled from cached bounds (off = three's own per-piece cull).
    case 'groundCull': a.framePasses().fastCull.spatial = on; return true;
    // The clouds' per-frame look-up (sky-clouds.js), and the background march at its worst:
    // `cloudMarch` off is the march kept running every frame (`churn`), so its reading is
    // what a frame pays while a new sky picture is being marched.
    // T-3921: `cloudShade` is the clouds' shadow look-up in every lit material alone.
    case 'clouds': if (!a.world?.clouds) return false; a.world.clouds.enabled = on; return true;
    case 'cloudShade': if (!a.world?.clouds) return false; a.world.clouds.shadows = on; return true;
    case 'cloudMarch': if (!a.world?.clouds) return false; a.world.clouds.churn = !on; return true;
    // T-4035: `--weather rain|snow` makes it fall at full strength for the whole reading;
    // `precip` off is the same frame with nothing falling: what the falling box costs.
    case 'precip': if (!a.weather?.precipitation || !window.__fcWeather) return false;
      a.weather.precipitation.set({ kind: on ? window.__fcWeather : 'none', intensity: 1, windMps: 6, windFromDeg: 225 }); return true;
    // T-4161: in rain, `splash` off is the frame without the splashes round the eye, and `wet` off
    // the frame with the ground dry (the wet patch's look-ups skipped at zero): what each costs.
    case 'splash': if (!a.weather?.precipitation || window.__fcWeather !== 'rain') return false;
      a.weather.precipitation.splashes = on; return true;
    case 'wet': if (!a.weather?.wetness || window.__fcWeather !== 'rain') return false;
      a.weather.wetness.set(on ? { wet: 1, puddles: 1, rain: 1, snap: true } : { snap: true }); return true;
    default: return false;
  }
}
const RENDER_SWITCHES = ['shadowsEveryOther', 'shadowsEveryThird', 'shadowsFrozen', 'shadowsOff', 'viewOcclusion', 'planarCovers',
  'castersTowardView', 'farMerge', 'sharpnessDown', 'batchCull', 'batchSort', 'groundCull', 'clouds', 'cloudMarch', 'cloudShade', 'precip', 'splash', 'wet'];

const out = { when: new Date().toISOString(), seconds: SECONDS, runs: [] };
const save = () => { if (JSON_OUT) fs.writeFileSync(JSON_OUT, `${JSON.stringify(out, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v), 2)}\n`); };
const fmt = (x, d = 1) => (x === null || x === undefined || Number.isNaN(x) ? '—' : Number(x).toFixed(d));

const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  headless: flag('headless'),
  args: ['--disable-gpu-vsync', '--disable-frame-rate-limit', '--ignore-gpu-blocklist',
    '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required'],
});
for (const year of YEARS) for (const vp of VIEWPORTS) {
  const stand = STANDS[year];
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.scale,
    hasTouch: vp.touch, isMobile: vp.mobile });
  await ctx.addInitScript(({ quality, pacing }) => {
    try {
      const k = 'chicago4d.settings';
      const s = JSON.parse(localStorage.getItem(k) || '{}');
      s.pacing = pacing; if (quality) s.quality = quality;
      localStorage.setItem(k, JSON.stringify(s));
    } catch { /* first visit */ }
  }, { quality: vp.quality, pacing: PACING });
  const page = await ctx.newPage();
  page.setDefaultTimeout(1_500_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/renderers/web/index.html?year=${year}&anchor=${stand.anchor}`);
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 1_500_000 });
  // The arrival's year card plays out on its own clock and then shows the welcome, which holds
  // the town again: so wait for that welcome before entering, or the reading lands under it.
  await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
  // Into the town as a visitor goes: the welcome, then its Free roam. Under
  // the gate the walk and the people are held and every frame is fingerprinted (gate-frame.js),
  // so a reading taken there is not a reading of the town.
  const boot = await page.evaluate(async ({ detail, stand, pacing }) => {
    const a = window.__chicago4d;
    if (a.welcome?.state !== 'welcome') a.welcome.show();
    a.welcome.enter('spawn');
    if (a.welcome?.state !== 'world') throw new Error(`still under the gate: welcome ${a.welcome?.state}`);
    document.getElementById('control-help-gotit')?.click();
    document.exitPointerLock?.();
    if (detail) await a.setDetail(detail);
    if (pacing === 'fixed') a.setGovernor(false);
    a.goTo(stand.anchor);
    a.setFly(false);
    if (stand.fire) await a.fire.set(stand.fire, { rate: 0 });
    const gl = a.renderer.getContext(); const d = gl.getExtension('WEBGL_debug_renderer_info');
    return { detail: a.detail, gpu: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?', dpr: devicePixelRatio,
      pose: { local_e: a.player.e, local_n: a.player.n, yaw_deg: a.player.bearingDeg } };
  }, { detail: vp.detail, stand, pacing: PACING });
  // Let what the stand brings in arrive: people, teams, the fire's smoke, textures.
  await page.waitForTimeout(stand.fire ? 15_000 : 10_000);
  await page.evaluate(install);
  if (WEATHER) await page.evaluate((kind) => { window.__fcWeather = kind;
    const a = window.__chicago4d;
    a.weather?.precipitation.set({ kind, intensity: 1, windMps: 6, windFromDeg: 225 });
    // T-4161: and the town soaked through, with rain's haze, as a downpour leaves it.
    if (kind === 'rain') { a.weather?.wetness?.set({ wet: 1, puddles: 1, rain: 1, snap: true }); a.world?.setWeatherHaze?.({ density: 2.4, grey: 0.6 }); }
    if (kind === 'snow') a.world?.setWeatherHaze?.({ density: 3.6, grey: 0.55 }); }, WEATHER);
  const run = { year, viewport: vp.id, bootS: Math.round((Date.now() - t0) / 1000), ...boot, readings: {} };
  out.runs.push(run);
  console.log(`\n== ${year} ${vp.id} (${vp.width}x${vp.height} @${vp.scale}) — detail ${boot.detail}, ${boot.gpu}, booted in ${run.bootS} s`);
  await page.evaluate(turn, { seconds: 2, pose: boot.pose }); // warm
  // 1. The turn as the town ships, under the profiler.
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
  await cdp.send('Profiler.start');
  const base = await page.evaluate(turn, { seconds: SECONDS, pose: boot.pose });
  const { profile } = await cdp.send('Profiler.stop');
  const nodes = new Map(profile.nodes.map((nd) => [nd.id, nd]));
  const dt = profile.timeDeltas ?? [];
  const self = new Map(), byFile = new Map();
  let total = 0;
  (profile.samples ?? []).forEach((id, i) => {
    const f = nodes.get(id).callFrame; const ms = (dt[i] ?? 0) / 1000; total += ms;
    const file = f.url ? f.url.split('/').pop() : `(${f.functionName || 'native'})`;
    const key = `${f.functionName || '(anonymous)'} ${file}:${f.lineNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + ms); byFile.set(file, (byFile.get(file) ?? 0) + ms);
  });
  const top = (m, k) => [...m].sort((x, y) => y[1] - x[1]).slice(0, k).map(([name, ms]) => [name, 100 * ms / (total || 1)]);
  run.base = base; run.profileByFile = top(byFile, 20); run.profileSelf = top(self, 30);
  console.log(`as shipped: ${fmt(base.fps)} fps, frame ${fmt(base.frameMs)} ms (p90 ${fmt(base.p90Ms)}), loop CPU ${fmt(base.loopCpuMs)} ms` +
    ` (draw call CPU ${fmt(base.renderCpuMs)}), GPU ${base.gpuMs === null ? 'no timer' : `${fmt(base.gpuMs)} ms`}, ratio ${base.ratio},` +
    ` ${base.drawCalls} draws, ${base.triangles} triangles, ${fmt(base.offscreenPerFrame, 2)} offscreen renders/frame (${fmt(base.offscreenMsPerFrame, 2)} ms)`);
  console.log('main thread by file (% of samples):');
  for (const [k, p] of run.profileByFile) console.log(`  ${fmt(p).padStart(5)} %  ${k}`);
  console.log('busiest functions (self):');
  for (const [k, p] of run.profileSelf.slice(0, 20)) console.log(`  ${fmt(p).padStart(5)} %  ${k}`);
  console.log('passes, ms per frame:');
  for (const [k, ms] of Object.entries(base.passes)) if (ms >= 0.05) console.log(`  ${fmt(ms, 2).padStart(6)}  ${k}`);
  // The clouds' whole sky picture marched at once (an hour or a season changed), to the GPU's finish.
  run.cloudBuildMs = await page.evaluate(() => {
    const a = window.__chicago4d, c = a.world?.clouds;
    if (!c || !a.camera) return null;
    c.timeBuild(a.camera);
    return [0, 1, 2].map(() => c.timeBuild(a.camera));
  });
  if (run.cloudBuildMs) console.log(`clouds: a whole sky picture marched in ${run.cloudBuildMs.map((v) => fmt(v)).join(', ')} ms`);
  // 2. On/off.
  const switches = [...RENDER_SWITCHES, ...Object.entries(base.passes).filter(([, ms]) => ms >= MIN_MS).map(([k]) => `pass:${k}`)]
    .filter((s) => !ONLY_TOGGLES || ONLY_TOGGLES.includes(s.replace(/^pass:/, '')));
  let ref = base;
  console.log('on/off (fps with it off vs the nearest baseline):');
  for (let i = 0; i < switches.length; i++) {
    const name = switches[i];
    if (i && i % 4 === 0) ref = await page.evaluate(turn, { seconds: SECONDS, pose: boot.pose });
    const took = await page.evaluate(setSwitch, { name, on: false });
    if (!took) { console.log(`  ${name}: not available here`); await page.evaluate(setSwitch, { name, on: true }); continue; }
    await page.evaluate(turn, { seconds: 1.5, pose: boot.pose }); // settle (a recompile, a re-cull)
    const off = await page.evaluate(turn, { seconds: SECONDS, pose: boot.pose });
    await page.evaluate(setSwitch, { name, on: true });
    await page.evaluate(turn, { seconds: 1, pose: boot.pose });
    const gain = ref.fps && off.fps ? 100 * (off.fps / ref.fps - 1) : null;
    run.readings[name] = { onFps: ref.fps, offFps: off.fps, gainPct: gain, onLoopMs: ref.loopCpuMs, offLoopMs: off.loopCpuMs,
      onGpuMs: ref.gpuMs, offGpuMs: off.gpuMs, onFrameMs: ref.frameMs, offFrameMs: off.frameMs };
    console.log(`  ${name.padEnd(26)} ${fmt(ref.fps)} -> ${fmt(off.fps)} fps (${gain === null ? '—' : `${gain >= 0 ? '+' : ''}${fmt(gain)} %`}),` +
      ` loop ${fmt(ref.loopCpuMs)} -> ${fmt(off.loopCpuMs)} ms, GPU ${fmt(ref.gpuMs)} -> ${fmt(off.gpuMs)} ms`);
    save();
  }
  run.end = await page.evaluate(turn, { seconds: SECONDS, pose: boot.pose });
  console.log(`baseline again at the end: ${fmt(run.end.fps)} fps (drift ${fmt(100 * (run.end.fps / base.fps - 1))} %)`);
  run.errors = errors.slice(0, 5);
  if (errors.length) console.log(`page errors: ${errors.length} (first: ${errors[0].slice(0, 160)})`);
  save();
  await ctx.close();
}
await browser.close();
server.close();
