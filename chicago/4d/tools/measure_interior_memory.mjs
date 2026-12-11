/**
 * WHAT ONE EMPTY WALKABLE INTERIOR COSTS IN THE BROWSER — T-4056.
 *
 *   node tools/measure_interior_memory.mjs [--root ../../site/4d] [--only mobile,desktop]
 *        [--building context1871_core_0108_006_n_r03] [--anchors a,b] [--no-control]
 *        [--gate] [--json out.json]
 *
 * The ticket: "Ceilings for the shared interior kit, one building's pack, draw calls and
 * triangles inside, at each device tier, argued in numbers before any interior ships." Its
 * acceptance: "A measured empty-interior reading at 390 x 780 and 1280 x 800." The interiors
 * (T-4066 to T-4072) were priced without a browser; this reads them in one, with the meter the
 * memory ceilings are held by (tools/measure_memory.mjs, T-2546), on the published 1871 door
 * with `?interiors=1` (T-4068's switch).
 *
 * WHAT IS READ, per viewport (the phone 390 x 780 at its own boot tier, Light, and a desktop
 * 1280 x 800 at Full, as measure_memory.mjs reads them):
 *
 *   spawn ....... after the welcome is entered at spawn and residency has settled, two forced
 *                 GCs, as the memory gate reads it: the figure `memory_ceilings.json` holds.
 *   street ...... the eye 8 m before the building's front door, looking at it, once the
 *                 building is prepared (40 m out, interior-entry.js) and its light baked and lit
 *                 (T-4072): read as it stands (no GC: iOS kills on what is resident, garbage
 *                 and all, as the walks read) and again after two forced GCs.
 *   inside ...... the front door opened, the eye stood at the critic anchors
 *                 (interiors/critic/anchors-1871.json, the slice's fixed indoor cameras), on
 *                 their own floors, looking as they look; a second and a half of frames for the
 *                 street's pictures to go or come back (T-4070), then read both ways.
 *   out again ... back at the street stand, the door left open, the pictures given back.
 *   control ..... the same build booted with `?interiors=0` (on by default since 2026-12-11): spawn and the street stand, read
 *                 the same way. The difference is what the interiors cost with nothing entered.
 *
 * At every stand the interiors' own share is read three ways:
 *   draws ....... what the GL draws while one of the prepared buildings' meshes is being drawn
 *                 (each marked in its onBeforeRender and onAfterRender): draws (every multi-draw
 *                 entry a draw, as the driver sees it), GL calls (a multi-draw one call) and
 *                 triangles. On the phone also frames with every prepared building's rooms shown
 *                 less frames with them hidden, read in pairs side by side (T-4126), and the
 *                 gate holds the larger. Counted at the GL by an init script, as
 *                 measure_pose_draws.mjs counts (T-2927), not by three.
 *   bytes ....... an inventory of each prepared building as the page holds it: the typed arrays
 *                 its plan, walk, mesh and light keep on the CPU (each buffer once), the GPU
 *                 bytes its batched meshes and their data textures upload, and the light's own
 *                 count of its GPU textures (lit.mjs `bytes`).
 *   totals ...... the four resident components (JS heap, ArrayBuffer backing, GPU buffers, GPU
 *                 textures) with and without the switch, at spawn and at the street stand.
 *
 * WHAT THE FIGURES ARE AND ARE NOT: headless Chromium through SwiftShader. Bytes are bytes; times
 * are not read here. The GL meter counts what the page asked of WebGL, so the totals are a floor
 * on what a phone pays, as the memory gate's are. Nothing here is a real phone.
 *
 * T-4114: WHAT THE INTERIORS ADD, AT THE SAME STAND. On the phone the control stands where the visit
 * stood: the street for as long as the visit held it while the building prepared (the town goes
 * on streaming round a stand, so a three-second control reads low), each anchor's eye, flown
 * there, its bearing and pitch, and out again. Each stand's after-GC difference is what the
 * interiors add there; and at the last stand they are let go on the page itself (released,
 * the walker given back) and read again, the same street history either side. The phone's
 * gate holds the most of these to the ceilings' own allowance: held x building + kit.
 *
 * THE DESKTOP'S PACE (T-4056). Software GL at 1280 x 800 Full takes about 20 s a frame, and the first
 * pass, paced as the phone, was cancelled at 150 minutes after 8 of 9 anchors. The desktop reads
 * the same stands (with the control at the same stands, as the phone's) in fewer frames: one
 * frame's draws by attribution, an anchor held 1.5 s and 4 frames (what goes and comes by the
 * clock has gone by then), the light baked between frames to the end the page reaches 1 ms a
 * frame, and three anchors, one a floor (VIEWPORTS `pace`, `anchors`). Bytes are not paced: every
 * reading is still after the town has settled and after two forced GCs.
 *
 * `--gate` fails only on the interiors' own figures against `memory_ceilings.json` `interiors`
 * (one building's bytes, draws and triangles in view), on a building that never prepares, on
 * an anchor the eye cannot stand in, and on a page error. The whole tab's total is held by the
 * memory gate's own jobs; it is printed here beside its ceiling, not gated twice.
 *
 * The publish ships `interiors/` since T-4124; this server still answers `/interiors/` from the
 * source tree when the mirror lacks it (a mirror from before then).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT4D = path.resolve(HERE, '..');
const argAt = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };
const has = (name) => process.argv.includes(name);
const MB = (b) => (b / 1048576).toFixed(1);
const KB = (b) => (b / 1024).toFixed(0);

const ONLY = (argAt('--only') || 'mobile,desktop').split(',').filter(Boolean);
const GATE = has('--gate');
const CONTROL = !has('--no-control');
const jsonOut = argAt('--json');
const ANCHORS_DOC = JSON.parse(fs.readFileSync(path.join(ROOT4D, 'interiors/critic/anchors-1871.json'), 'utf8'));
const BUILDING = argAt('--building') || ANCHORS_DOC.building;
const ANCHOR_IDS = (argAt('--anchors') || '').split(',').filter(Boolean);
const ANCHORS = ANCHORS_DOC.anchors.filter((a) => !ANCHOR_IDS.length || ANCHOR_IDS.includes(a.id));
const CEILINGS = JSON.parse(fs.readFileSync(path.join(HERE, 'memory_ceilings.json'), 'utf8'));
const STREET_M = 8;   // the street stand: this far out from the front door, looking at it

// How each reading is paced, in the page's own frames. The phone at Light draws a frame in well
// under a second under software GL; the desktop at Full draws 4 to 6 million triangles a frame and
// SwiftShader takes about 20 s over each (CI run 48215954182: the boot and spawn reading 17 min,
// each anchor 9 to 16 min, cancelled at 150 min after 8 of 9). So on the desktop (T-4056):
//   drawFrames/hidden . one frame's draws, the interiors' own counted by attribution (drawn while
//                       one of their meshes is being drawn: installProbe attribute), with no
//                       hidden frames to subtract: the difference of shown and hidden frames
//                       read noise both ways there (-13 to 38 draws) as the town kept streaming;
//                       on the phone the shown and hidden frames are read in pairs and the
//                       median pair's difference kept (T-4126: draws() in installProbe), five
//                       pairs, so one pair the town disturbs does not decide it;
//   standFrames ....... an anchor held 1.5 s and at least this many frames (the outlook and the
//                       pictures go by the clock, visualDt; 20 frames is a phone's 1.5 s);
//   hurryLight ........ the light baked and relit between frames by the probe, to the end the
//                       page reaches a slice a frame (light.mjs SLICE_MS, 1 ms a frame: some
//                       thousand frames at 20 s each); the same bytes, sooner;
//   anchors ........... three representative stands, one a floor: the first through the door
//                       (the phone's most added), the stair hall (the most rooms in view, the
//                       most draws on the phone), the upper front (the most read inside on both);
// and the control stands where the visit stood, as the phone's does (T-4114).
const PACE_PHONE = { drawFrames: 5, hidden: true, standFrames: 20, outFrames: 0, prepTail: 10, letGoFrames: 10, hurryLight: false };
const PACE_DESKTOP = { drawFrames: 1, hidden: false, standFrames: 4, outFrames: 3, prepTail: 2, letGoFrames: 2, hurryLight: true };
const VIEWPORTS = [
  // T-4114: `sameStands` has the control stand where the visit stood (the street for as long as the
  // building took to prepare, each anchor's eye, out again), so "what the interior adds" is read at
  // the same stand
  { id: 'mobile', label: 'phone 390x780 dpr3', width: 390, height: 780, dsf: 3, mobile: true, tier: null, device: 'mobile', sameStands: true,
    pace: PACE_PHONE, anchors: null },
  { id: 'desktop', label: 'desktop 1280x800', width: 1280, height: 800, dsf: 1, mobile: false, tier: 'full', device: 'desktop', sameStands: true,
    pace: PACE_DESKTOP, anchors: ['sales_from_door', 'stair_hall_first', 'upper_front'] },
].filter((v) => ONLY.includes(v.id));
/** The anchors a viewport stands at: `--anchors` for every viewport, else its own, else all. */
function anchorsFor(vp) {
  if (ANCHOR_IDS.length || !vp.anchors) return ANCHORS;
  const out = vp.anchors.map((id) => ANCHORS_DOC.anchors.find((a) => a.id === id));
  if (out.some((a) => !a)) throw new Error(`${vp.id}: no anchor ${vp.anchors.filter((id, i) => !out[i]).join(', ')} in anchors-1871.json`);
  return out;
}

// ---------------------------------------------------------------- the meters

/**
 * The memory gate's own GL meter, read out of measure_memory.mjs (installGlMeter) rather than
 * copied, so this reading and the ceilings' are counted by the same lines.
 */
function glMeterSource() {
  const src = fs.readFileSync(path.join(HERE, 'measure_memory.mjs'), 'utf8');
  const start = src.indexOf('function installGlMeter() {');
  const end = src.indexOf('\n}\n', start);
  if (start < 0 || end < 0) throw new Error('measure_memory.mjs has no installGlMeter() to read');
  return `${src.slice(start, end + 2)}\ninstallGlMeter();\n`;
}

/**
 * The GL's draws, counted at the context (T-2927's reason: three counts a BatchedMesh's whole
 * multi-draw as one call, the driver issues one draw an entry). `calls` counts each draw entry
 * point once, `draws` each entry of a multi-draw, `tris` the triangles drawn (x instances).
 */
function installDrawMeter() {
  // `own*`: what was drawn while one of the interiors' meshes was being drawn (`own(+1)` in its
  // onBeforeRender, `own(-1)` in its onAfterRender: installProbe attribute)
  const c = { calls: 0, draws: 0, tris: 0, ownCalls: 0, ownDraws: 0, ownTris: 0 };
  let depth = 0;
  const add = (calls, draws, t) => {
    c.calls += calls; c.draws += draws; c.tris += t;
    if (depth > 0) { c.ownCalls += calls; c.ownDraws += draws; c.ownTris += t; }
  };
  const tris = (mode, count, inst = 1) => {
    if (mode === 4) return Math.floor(count / 3) * inst;            // TRIANGLES
    if (mode === 5 || mode === 6) return Math.max(0, count - 2) * inst;   // STRIP, FAN
    return 0;
  };
  const wrapOn = (P, name, count) => {
    const orig = P?.[name];
    if (!orig || orig.__drawMeter) return;
    const w = function wrapped(...args) {
      try { count(args); } catch { /* the meter never breaks the page */ }
      return orig.apply(this, args);
    };
    w.__drawMeter = true;
    P[name] = w;
  };
  for (const Ctx of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!Ctx) continue;
    const P = Ctx.prototype;
    wrapOn(P, 'drawArrays', ([m, , n]) => add(1, 1, tris(m, n)));
    wrapOn(P, 'drawElements', ([m, n]) => add(1, 1, tris(m, n)));
    wrapOn(P, 'drawRangeElements', ([m, , , n]) => add(1, 1, tris(m, n)));
    wrapOn(P, 'drawArraysInstanced', ([m, , n, k]) => add(1, 1, tris(m, n, k)));
    wrapOn(P, 'drawElementsInstanced', ([m, n, , , k]) => add(1, 1, tris(m, n, k)));
    const getExtension = P.getExtension;
    P.getExtension = function getExt(name, ...rest) {
      const ext = getExtension.call(this, name, ...rest);
      try {
        if (ext && /multi_draw/i.test(String(name))) {
          const E = Object.getPrototypeOf(ext) ?? ext;
          const sum = (counts, off, n, insts, ioff, mode) => {
            let t = 0;
            for (let i = 0; i < n; i++) t += tris(mode, counts[off + i], insts ? insts[ioff + i] : 1);
            add(1, n, t);
          };
          wrapOn(E, 'multiDrawArraysWEBGL', ([m, , , cs, co, n]) => sum(cs, co, n, null, 0, m));
          wrapOn(E, 'multiDrawElementsWEBGL', ([m, cs, co, , , , n]) => sum(cs, co, n, null, 0, m));
          wrapOn(E, 'multiDrawArraysInstancedWEBGL', ([m, , , cs, co, is, io, n]) => sum(cs, co, n, is, io, m));
          wrapOn(E, 'multiDrawElementsInstancedWEBGL', ([m, cs, co, , , , is, io, n]) => sum(cs, co, n, is, io, m));
        }
      } catch { /* as above */ }
      return ext;
    };
  }
  window.__drawMeter = {
    // read between two of the page's frames, when nothing is being drawn: a depth left over by a
    // throw between the two hooks is put right here
    take() { const out = { ...c }; for (const k of Object.keys(c)) c[k] = 0; depth = 0; return out; },
    own(d) { depth = Math.max(0, depth + d); },
  };
}

// ---------------------------------------------------------------- the page's side

/**
 * Everything read inside the page, installed once per page as `window.__interiorProbe`: frames,
 * residency, the stand, the inventory and the shown/hidden draw frames.
 */
function installProbe() {
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = () => window.__chicago4d;
  async function settle(maxMs = 60_000) {
    const t0 = Date.now();
    await frame();
    while ((api().residency?.pending ?? 0) > 0 && Date.now() - t0 < maxMs) await frame();
    await frame();
    return { residencyPending: api().residency?.pending ?? 0, ms: Date.now() - t0 };
  }
  /** One page frame's GL draws: the meter's count between two of our own frame callbacks. */
  async function frameDraws() {
    await frame();
    window.__drawMeter.take();
    await frame();
    return window.__drawMeter.take();
  }
  const groups = () => [...(api().interiorEntry?.entries?.values?.() ?? [])].map((x) => x.group);
  /**
   * Every mesh of the prepared buildings marks what the GL draws while it is drawn (three calls
   * onBeforeRender just before an object's draw and onAfterRender just after; batched.mjs's own
   * hook is kept inside ours). Their batches and masks cast no shadow (interior-entry.js), so a
   * frame's main pass is all they draw. Marked again at each reading: the sun's patches come later.
   */
  function attribute() {
    let marked = 0;
    for (const g of groups()) {
      g.traverse((o) => {
        if (o.__ownMeter || !(o.isMesh || o.isLine || o.isPoints)) return;
        o.__ownMeter = true;
        marked++;
        const before = o.onBeforeRender, after = o.onAfterRender;
        o.onBeforeRender = function ownBefore(...a) { window.__drawMeter.own(1); return before.apply(this, a); };
        o.onAfterRender = function ownAfter(...a) { try { return after.apply(this, a); } finally { window.__drawMeter.own(-1); } };
      });
    }
    return marked;
  }
  /**
   * The median of `frames` frames with the prepared buildings shown and, with `hidden`, of as many
   * with them hidden; the interiors' own draws counted in the shown frames by attribution.
   *
   * T-4126: the shown and hidden frames are read in pairs, side by side (shown then hidden, then
   * hidden then shown, and so on), and what the interiors add is the median of each pair's
   * difference. Read as three shown frames and then three hidden, the town went on streaming
   * between the two runs and the difference moved with it: 69 at one stand whose own draws were 39
   * (+16,125 triangles), a stand apart from run to run. A pair is two frames apart, so what the
   * town brings in or lets go between them is one frame's, and the order swaps each pair so a
   * steady arrival or departure weighs on both sides alike.
   */
  async function draws({ frames = 3, hidden = true } = {}) {
    const med = (xs, k) => xs.map((x) => x[k]).sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const shown = [], hid = [], diff = [];
    const gs = groups();
    const show = (v) => { for (const g of gs) g.visible = v; };
    const hiddenFrame = async () => { show(false); try { return await frameDraws(); } finally { show(true); } };
    attribute();
    try {
      for (let i = 0; i < frames; i++) {
        if (!hidden) { shown.push(await frameDraws()); continue; }
        let a, b;
        if (i % 2 === 0) { a = await frameDraws(); b = await hiddenFrame(); }
        else { b = await hiddenFrame(); a = await frameDraws(); }
        shown.push(a); hid.push(b);
        diff.push({ calls: a.calls - b.calls, draws: a.draws - b.draws, tris: a.tris - b.tris });
      }
    } finally { show(true); }
    if (hidden) await frame();
    const s = { calls: med(shown, 'calls'), draws: med(shown, 'draws'), tris: med(shown, 'tris') };
    const h = hidden ? { calls: med(hid, 'calls'), draws: med(hid, 'draws'), tris: med(hid, 'tris') } : null;
    const own = { calls: med(shown, 'ownCalls'), draws: med(shown, 'ownDraws'), tris: med(shown, 'ownTris') };
    const st = api().stats?.() ?? {};
    const census = api().interiorEntry?.census ?? {};
    return { frame: s, without: h, interior: h ? { calls: med(diff, 'calls'), draws: med(diff, 'draws'), tris: med(diff, 'tris') } : null,
      pairs: hidden ? diff.map((d) => d.draws) : null, own,
      page: { drawCalls: st.drawCalls ?? null, rendererCalls: st.rendererCalls ?? null, triangles: st.triangles ?? null, multiDraw: st.multiDraw ?? null },
      census: { drawnMax: census.drawnMax ?? null, street: census.street ? { ...census.street } : null } };
  }
  /** What each prepared building holds: CPU typed arrays (each buffer once), GPU uploads, its light. */
  function inventory() {
    const out = [];
    for (const x of api().interiorEntry?.entries?.values?.() ?? []) {
      const bufs = new Set(), seen = new WeakSet();
      let cpu = 0;
      const walk = (o, depth) => {
        if (!o || typeof o !== 'object' || depth > 12) return;
        if (ArrayBuffer.isView(o)) { if (!bufs.has(o.buffer)) { bufs.add(o.buffer); cpu += o.buffer.byteLength; } return; }
        if (o instanceof ArrayBuffer) { if (!bufs.has(o)) { bufs.add(o); cpu += o.byteLength; } return; }
        if (seen.has(o) || o.isObject3D || o.isMaterial || o.isTexture || o.isBufferGeometry) return;
        seen.add(o);
        for (const k of Object.keys(o)) walk(o[k], depth + 1);
      };
      walk(x.res, 0);
      walk(x.walk, 0);
      walk(x.light?.bake, 0);
      walk(x.light?.value, 0);
      let planJson = 0;
      try { planJson = JSON.stringify(x.res?.plan ?? null).length; } catch { /* none */ }
      let gpuGeometry = 0, gpuData = 0, triangles = 0, meshes = 0, threeCpu = 0;
      const texSeen = new Set(), geoSeen = new Set();
      x.group.traverse((o) => {
        if (!o.geometry || geoSeen.has(o.geometry)) return;
        geoSeen.add(o.geometry);
        meshes++;
        const g = o.geometry;
        for (const a of Object.values(g.attributes ?? {})) {
          const n = a.array?.byteLength ?? 0;
          gpuGeometry += n;
          if (a.array && !bufs.has(a.array.buffer)) { bufs.add(a.array.buffer); threeCpu += a.array.buffer.byteLength; }
        }
        if (g.index?.array) {
          gpuGeometry += g.index.array.byteLength;
          if (!bufs.has(g.index.array.buffer)) { bufs.add(g.index.array.buffer); threeCpu += g.index.array.buffer.byteLength; }
          triangles += g.index.count / 3;
        } else if (g.attributes?.position) triangles += g.attributes.position.count / 3;
        // a BatchedMesh's own data textures (matrices, indirect ids, colours)
        for (const v of Object.values(o)) {
          if (v?.isDataTexture && !texSeen.has(v)) { texSeen.add(v); gpuData += v.image?.data?.byteLength ?? 0; }
        }
      });
      const lightGpu = x.light?.draw?.bytes ?? 0;
      out.push({ id: x.id, kit: x.r?.t?.id ?? null, levels: x.res?.plan?.levels?.length ?? null,
        rooms: x.res?.plan?.rooms?.length ?? null, meshes, triangles,
        cpu: { arrays: cpu, threeArrays: threeCpu, planJsonChars: planJson },
        gpu: { geometry: gpuGeometry, dataTextures: gpuData, light: lightGpu },
        lit: !!x.light?.draw?.lit, baked: !!x.light?.bake?.done,
        total: cpu + threeCpu + planJson + gpuGeometry + gpuData + lightGpu });
    }
    return out;
  }
  async function door() { return import(new URL('../interiors/lib/door.mjs', document.baseURI).href); }
  /**
   * The desktop's pace (T-4056): each held building's light baked, and any relighting run, to the
   * end between two frames, where the page gives it 1 ms a frame (light.mjs SLICE_MS). The page's
   * own relight() then finds the bake done and the job finished, and goes on as it would have.
   */
  function hurryLight() {
    let worked = 0;
    for (const x of api().interiorEntry?.entries?.values?.() ?? []) {
      const L = x.light;
      if (!L) continue;
      if (!L.bake.done) { L.bake.step(Infinity); worked++; }
      if (L.job && !L.job.done) { L.job.step(Infinity); worked++; }
    }
    return worked;
  }
  window.__interiorProbe = { frame, sleep, settle, draws, inventory, door, groups, attribute, hurryLight };
}

// ---------------------------------------------------------------- the browser

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const root = (process.env.NODE_PATH || execSync('npm root -g', { encoding: 'utf8' })).trim().split(path.delimiter)[0];
    ns = await import(path.join(root, 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}

const root = argAt('--root') ? path.resolve(argAt('--root')) : path.resolve(ROOT4D, '../../site/4d');
if (!fs.existsSync(path.join(root, '1871', 'index.html'))) {
  console.error(`no published mirror at ${root} — run tools/publish.sh first`);
  process.exit(2);
}
let build = 'unknown';
try { const b = JSON.parse(fs.readFileSync(path.join(root, 'build.json'), 'utf8')); build = b.version || b.sha || JSON.stringify(b).slice(0, 60); } catch { /* none */ }
const interiorsServed = fs.existsSync(path.join(root, 'interiors', 'lib', 'door.mjs')) ? 'mirror' : 'source tree';

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.md': 'text/markdown', '.woff2': 'font/woff2', '.ktx2': 'image/ktx2',
};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let base = root;
  if (url.startsWith('/interiors/') && interiorsServed === 'source tree') base = ROOT4D;
  let file = path.join(base, url);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(base) || !fs.existsSync(file)) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end(`not found: ${url}`); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined });
const GL_METER = glMeterSource();

/** The four resident components, as the memory gate sums them; `gc` forces two collections first. */
async function resident(page, cdp, gc) {
  if (gc) { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); }
  const heap = await cdp.send('Runtime.getHeapUsage');
  const gl = await page.evaluate(() => window.__memoryMeter());
  const t = { jsHeap: heap.usedSize, arrayBuffers: heap.backingStorageSize ?? 0, gpuBuffers: gl.gpuBuffers,
    gpuTextures: gl.gpuTextures + gl.gpuRenderbuffers };
  t.total = t.jsHeap + t.arrayBuffers + t.gpuBuffers + t.gpuTextures;
  return t;
}
const line = (t) => `${MB(t.total)} MB = heap ${MB(t.jsHeap)} + arraybuffers ${MB(t.arrayBuffers)} + gpu buffers ${MB(t.gpuBuffers)} + gpu textures ${MB(t.gpuTextures)}`;

async function boot(vp, interiors) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dsf, isMobile: vp.mobile, hasTouch: vp.mobile });
  await ctx.addInitScript({ content: GL_METER });
  await ctx.addInitScript(installDrawMeter);
  await ctx.addInitScript(installProbe);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/1871/${interiors ? '?interiors=1' : '?interiors=0'}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 600_000 });
  if (vp.tier) {
    const now = await page.evaluate(() => window.__chicago4d.detail);
    if (now !== vp.tier) await page.evaluate((t) => window.__chicago4d.setDetail(t), vp.tier);
  }
  await page.evaluate(async () => {
    const w = window.__chicago4d.welcome;
    const deadline = Date.now() + 90_000;
    while (w && w.state !== 'world' && Date.now() < deadline) {
      if (w.state === 'welcome') w.enter('spawn');
      if (w.state !== 'world') await new Promise((r) => setTimeout(r, 100));
    }
    for (let i = 0; i < 3; i += 1) await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => setTimeout(r, 1000));
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  return { ctx, page, cdp, errors, bootS: Math.round((Date.now() - t0) / 1000) };
}

/**
 * The building's frame (as interior-entry.js places it, door.mjs contextFrame) and the stand 8 m
 * before its front door, looking at it. Read here from the source tree's 1871 context town, so the
 * page is not made to parse 20 MB of JSON between two readings.
 */
async function standOf() {
  const D = await import(new URL('../interiors/lib/door.mjs', import.meta.url).href);
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT4D, 'data/context/1871.json'), 'utf8'));
  const b = (doc.buildings ?? doc).find((x) => x.id === BUILDING);
  if (!b) return { error: `no building ${BUILDING} in data/context/1871.json` };
  const frame = D.contextFrame(b);
  const [fe, fn] = D.toWorld(frame, 0, -b.depth_m / 2 - STREET_M);
  const [de, dn] = D.toWorld(frame, 0, -b.depth_m / 2);
  const bearing = (Math.atan2(de - fe, dn - fn) * 180 / Math.PI + 360) % 360;
  return { building: { id: b.id, kit: b.kit, e: b.e, n: b.n, width_m: b.width_m, depth_m: b.depth_m, base_m: b.base_m },
    frame, street: { local_e: fe, local_n: fn, yaw_deg: bearing } };
}
const WHERE = await standOf();
if (WHERE.error) { console.error(WHERE.error); process.exit(2); }

async function readStand(page, cdp, label, { interiors, draws = interiors, pace }) {
  const t0 = Date.now();
  const settle = await page.evaluate(() => window.__interiorProbe.settle());
  const natural = await resident(page, cdp, false);
  const d = draws ? await page.evaluate((o) => window.__interiorProbe.draws(o), { frames: pace.drawFrames, hidden: pace.hidden }) : null;
  const inv = interiors ? await page.evaluate(() => window.__interiorProbe.inventory()) : null;
  const gc = await resident(page, cdp, true);
  const r = { stand: label, settle, natural, gc, draws: d, inventory: inv, seconds: Math.round((Date.now() - t0) / 1000) };
  console.log(`  ${label}: natural ${line(natural)}; after GC ${line(gc)} [read in ${r.seconds} s, settled in ${(settle.ms / 1000).toFixed(0)} s]`);
  if (d) console.log(`    frame ${d.frame.draws} draws (${d.frame.calls} GL calls) ${d.frame.tris} triangles; the interiors' own ${d.own.draws} draws (${d.own.calls} calls) `
    + `${d.own.tris} triangles${d.interior ? ` (shown less hidden, the median of pairs ${d.pairs.join(', ')}: ${d.interior.draws} draws, ${d.interior.calls} calls, ${d.interior.tris} triangles)` : ''}; page meter ${d.page.drawCalls} draws, drawnMax ${d.census.drawnMax}`);
  for (const x of inv ?? []) {
    console.log(`    ${x.id} (${x.kit}, ${x.rooms} rooms): ${KB(x.total)} KiB = CPU arrays ${KB(x.cpu.arrays)} + three's arrays ${KB(x.cpu.threeArrays)}`
      + ` + plan ${KB(x.cpu.planJsonChars)}K chars + GPU geometry ${KB(x.gpu.geometry)} + data textures ${KB(x.gpu.dataTextures)} + light ${KB(x.gpu.light)}${x.lit ? '' : ' (not lit yet)'}`);
  }
  return r;
}

const rows = [];
const started = Date.now();
for (const vp of VIEWPORTS) {
  const row = { viewport: vp.id, label: vp.label, building: BUILDING, stands: [], control: null, errors: [], problems: [] };
  rows.push(row);
  const pace = vp.pace;
  const vpStarted = Date.now();
  const since = () => Math.round((Date.now() - vpStarted) / 1000);
  console.log(`\n/1871/?interiors=1 ${vp.label}`);
  const { ctx, page, cdp, errors, bootS } = await boot(vp, true);
  row.seconds = { boot: bootS };
  row.pace = pace;
  let anchors = [];
  try {
    anchors = anchorsFor(vp);
    row.anchors = anchors.map((a) => a.id);
    console.log(`  booted in ${bootS} s; anchors ${row.anchors.join(', ')}; pace ${JSON.stringify(pace)}`);
    row.tier = await page.evaluate(() => window.__chicago4d.detail);
    row.pixelRatio = await page.evaluate(() => window.__chicago4d.renderer?.getPixelRatio?.() ?? null);
    row.switchOn = await page.evaluate(() => !!window.__chicago4d.interiorEntry);
    if (!row.switchOn) {
      const why = await page.evaluate(() => (window.__chicago4d.problems ?? []).filter((p) => /interior/i.test(String(p))).slice(-3));
      throw new Error(`?interiors=1 did not load the interiors: ${JSON.stringify(why)}`);
    }
    const spawnHeld = await page.evaluate(() => [...(window.__chicago4d.interiorEntry?.entries?.keys?.() ?? [])]);
    row.stands.push({ ...(await readStand(page, cdp, 'spawn', { interiors: true, pace })), held: spawnHeld });
    const where = WHERE;
    row.where = where;
    // to the street stand; wait for the building to be prepared, installed, baked and lit
    const prep = await page.evaluate(async ({ at, id, tail, hurry }) => {
      const a = window.__chicago4d, P = window.__interiorProbe;
      a.walker.teleport(at);
      const t0 = Date.now();
      let x = null, frames = 0, hurried = 0;
      while (Date.now() - t0 < 300_000) {
        await P.frame();
        frames++;
        if (hurry) hurried += P.hurryLight();
        x = a.interiorEntry.entries.get(id);
        if (x && x.light?.draw?.lit && !x.light.job) break;
      }
      for (let i = 0; i < tail; i++) { await P.frame(); frames++; if (hurry) hurried += P.hurryLight(); }
      return { installed: !!x, lit: !!x?.light?.draw?.lit, ms: Date.now() - t0, frames, hurried, held: [...a.interiorEntry.entries.keys()],
        census: { jobs: a.interiorEntry.census.jobs, installed: a.interiorEntry.census.installed, failed: a.interiorEntry.census.failed,
          jobMs: a.interiorEntry.census.jobMs, installMs: a.interiorEntry.census.installMs, light: { ...a.interiorEntry.census.light, sliceMs: undefined } } };
    }, { at: where.street, id: BUILDING, tail: pace.prepTail, hurry: pace.hurryLight });
    row.prepare = prep;
    row.visit = [];
    console.log(`  prepared ${BUILDING}: installed ${prep.installed}, lit ${prep.lit}, in ${(prep.ms / 1000).toFixed(1)} s, ${prep.frames} frames`
      + `${pace.hurryLight ? ` (the light run out between frames ${prep.hurried} times)` : ''}; held ${prep.held.join(', ')} [${since()} s in]`);
    if (!prep.installed) throw new Error(`${BUILDING} was not prepared from the street stand`);
    row.stands.push({ ...(await readStand(page, cdp, 'street', { interiors: true, pace })), held: prep.held });
    // the front door opened (the leaf swung full), then each anchor
    const opened = await page.evaluate(async ({ id, at }) => {
      const x = window.__chicago4d.interiorEntry.entries.get(id);
      let best = null, bd = Infinity;
      for (const [portal, d] of x.doors) {
        const dd = Math.hypot(d.thing.at[0] - at.local_e, d.thing.at[1] - at.local_n);
        if (dd < bd) { bd = dd; best = { portal, d }; }
      }
      best.d.setSwing(1);
      best.d.thing.state = 'open';
      return { portal: best.portal, m: bd };
    }, { id: BUILDING, at: where.street });
    row.door = opened;
    for (const anchor of anchors) {
      const stood = await page.evaluate(async ({ id, anchor, minFrames, hurry }) => {
        const a = window.__chicago4d, P = window.__interiorProbe;
        const D = await P.door();
        const x = a.interiorEntry.entries.get(id);
        const level = x.res.plan.levels.find((l) => l.index === anchor.level);
        const room = x.res.plan.rooms.find((r) => r.id === anchor.room);
        const floorY = x.frame.y + (level?.floor_m ?? 0) - (room?.sunk_m ?? 0);
        const [e, n] = D.toWorld(x.frame, anchor.at[0], anchor.at[1]);
        const y = anchor.yaw_deg * Math.PI / 180;
        const [e2, n2] = D.toWorld(x.frame, anchor.at[0] + Math.sin(y), anchor.at[1] - Math.cos(y));
        const bearing = (Math.atan2(e2 - e, n2 - n) * 180 / Math.PI + 360) % 360;
        a.walker.state.groundY = floorY + 0.05;
        a.walker.teleport({ local_e: e, local_n: n, yaw_deg: bearing, pitch_deg: anchor.pitch_deg ?? 0 });
        // a second and a half of frames: the near outlook decides, pictures go after a second (T-4070)
        const t0 = Date.now();
        let frames = 0;
        while (Date.now() - t0 < 1500 || frames < minFrames) { await P.frame(); frames++; if (hurry) P.hurryLight(); }
        const s = a.walker.state;
        return { e, n, bearing, floorY, groundY: s.groundY, ms: Date.now() - t0, inRoom: D.inRoom(x.res, x.frame, s.e, s.n, s.groundY),
          off: Math.hypot(s.e - e, s.n - n), frames, view: x.view ? { rooms: [...(x.view.rooms ?? [])], all: !!x.view.all } : null,
          outlook: a.interiorEntry.outlook?.street ?? null };
      }, { id: BUILDING, anchor, minFrames: pace.standFrames, hurry: pace.hurryLight });
      const r = await readStand(page, cdp, `inside:${anchor.id}`, { interiors: true, pace });
      r.anchor = { id: anchor.id, room: anchor.room, level: anchor.level, ...stood };
      row.stands.push(r);
      row.visit.push({ stand: r.stand, e: stood.e, n: stood.n, bearing: stood.bearing, pitch: anchor.pitch_deg ?? 0, rise: stood.floorY - where.frame.y });
      console.log(`    stood in ${anchor.room} (level ${anchor.level}): in a room ${stood.inRoom}, ${stood.off.toFixed(2)} m off, floor ${(stood.groundY - stood.floorY).toFixed(2)} m off; `
        + `rooms in view ${stood.view?.rooms?.length ?? '?'}, street ${stood.outlook}; held ${stood.frames} frames in ${(stood.ms / 1000).toFixed(0)} s [${since()} s in]`);
    }
    // out again: back on the street, the pictures given back
    await page.evaluate(async ({ at, minFrames, hurry }) => {
      const a = window.__chicago4d, P = window.__interiorProbe;
      a.walker.state.groundY = at.groundY;
      a.walker.teleport(at);
      const t0 = Date.now();
      let frames = 0;
      while (Date.now() - t0 < 3000 || frames < minFrames) { await P.frame(); frames++; if (hurry) P.hurryLight(); }
    }, { at: { ...where.street, groundY: where.frame.y }, minFrames: pace.outFrames, hurry: pace.hurryLight });
    row.stands.push(await readStand(page, cdp, 'out-again', { interiors: true, pace }));
    // T-4114: the same stand, the same street history, the interiors let go (every building
    // released, the walker's subsurface given back, the pictures back): what they held there
    await page.evaluate(async (n) => {
      const a = window.__chicago4d, P = window.__interiorProbe, x = a.interiorEntry;
      a.interiorEntry = null;
      x?.dispose();
      for (let i = 0; i < n; i++) await P.frame();
    }, pace.letGoFrames);
    row.stands.push(await readStand(page, cdp, 'out-again, interiors let go', { interiors: false, draws: false, pace }));
    row.problems = await page.evaluate(() => (window.__chicago4d.problems ?? []).filter((p) => /interior/i.test(String(p))).slice(0, 20));
  } catch (error) {
    row.failure = String(error?.message ?? error);
    console.log(`::error::interior reading ${vp.id}: ${row.failure}`);
  }
  row.errors = errors;
  row.seconds.read = since();
  console.log(`  the visit read in ${row.seconds.read} s`);
  await ctx.close();
  if (CONTROL) {
    console.log(`/1871/?interiors=0 ${vp.label} (control, interiors off)`);
    const c = await boot(vp, false);
    try {
      const control = { stands: [], errors: c.errors, seconds: { boot: c.bootS } };
      control.stands.push(await readStand(c.page, c.cdp, 'spawn', { interiors: false, pace }));
      {
        // the street stand, held as long as the visit held it while the building prepared (T-4114:
        // the town goes on streaming round a stand, so a short control reads low)
        const holdMs = vp.sameStands ? Math.max(3000, row.prepare?.ms ?? 0) : 3000;
        control.streetHoldMs = holdMs;
        await c.page.evaluate(async ({ at, holdMs }) => {
          const a = window.__chicago4d, P = window.__interiorProbe;
          a.walker.teleport(at);
          const t0 = Date.now();
          while (Date.now() - t0 < holdMs) await P.frame();
        }, { at: WHERE.street, holdMs });
        control.stands.push(await readStand(c.page, c.cdp, 'street', { interiors: false, pace }));
      }
      if (vp.sameStands && row.visit?.length) {
        // each anchor's eye, without the interiors: flown there (the town's own push-out keeps a
        // walker out of the footprint), its bearing and pitch, the same second and a half
        for (const v of row.visit) {
          await c.page.evaluate(async ({ v, minFrames }) => {
            const a = window.__chicago4d, P = window.__interiorProbe;
            a.walker.teleport({ local_e: v.e, local_n: v.n, yaw_deg: v.bearing, pitch_deg: v.pitch, altitude_m: Math.max(0, v.rise) + 1.6 });
            const t0 = Date.now();
            let frames = 0;
            while (Date.now() - t0 < 1500 || frames < minFrames) { await P.frame(); frames++; }
          }, { v, minFrames: pace.standFrames });
          control.stands.push(await readStand(c.page, c.cdp, v.stand, { interiors: false, pace }));
        }
        await c.page.evaluate(async ({ at, minFrames }) => {
          const a = window.__chicago4d, P = window.__interiorProbe;
          a.walker.teleport(at);
          const t0 = Date.now();
          let frames = 0;
          while (Date.now() - t0 < 3000 || frames < minFrames) { await P.frame(); frames++; }
        }, { at: WHERE.street, minFrames: pace.outFrames });
        control.stands.push(await readStand(c.page, c.cdp, 'out-again', { interiors: false, pace }));
      }
      control.seconds.read = since() - row.seconds.read;
      console.log(`  the control read in ${control.seconds.read} s (booted in ${c.bootS} s)`);
      row.control = control;
    } catch (error) {
      row.control = { failure: String(error?.message ?? error) };
      console.log(`::warning::control reading ${vp.id}: ${row.control.failure}`);
    }
    await c.ctx.close();
  }
}
await browser.close();
server.close();

// ---------------------------------------------------------------- what it says against the ceilings

const ceil = CEILINGS.interiors ?? null;
let red = 0;
for (const row of rows) {
  const tierCeil = ceil?.tiers?.[row.viewport] ?? null;
  const device = CEILINGS.ceilings?.['1871']?.[row.viewport];
  const at = (s) => row.stands.find((x) => x.stand === s);
  const ctl = (s) => row.control?.stands?.find((x) => x.stand === s);
  const inside = row.stands.filter((s) => s.stand.startsWith('inside:'));
  const slice = (s) => s.inventory?.find((x) => x.id === BUILDING);
  row.summary = {
    spawnGc: at('spawn')?.gc?.total ?? null, spawnGcControl: ctl('spawn')?.gc?.total ?? null,
    streetGc: at('street')?.gc?.total ?? null, streetGcControl: ctl('street')?.gc?.total ?? null,
    streetNatural: at('street')?.natural?.total ?? null, streetNaturalControl: ctl('street')?.natural?.total ?? null,
    insideGcMax: inside.length ? Math.max(...inside.map((s) => s.gc.total)) : null,
    insideNaturalMax: inside.length ? Math.max(...inside.map((s) => s.natural.total)) : null,
    // the interiors' own, counted by attribution in the shown frames
    insideOwnDrawsMax: inside.length ? Math.max(...inside.map((s) => s.draws?.own?.draws ?? 0)) : null,
    insideOwnCallsMax: inside.length ? Math.max(...inside.map((s) => s.draws?.own?.calls ?? 0)) : null,
    insideOwnTrianglesMax: inside.length ? Math.max(...inside.map((s) => s.draws?.own?.tris ?? 0)) : null,
    // shown less hidden frames, where hidden frames were read (the phone)
    insideDiffDrawsMax: inside.some((s) => s.draws?.interior) ? Math.max(...inside.map((s) => s.draws?.interior?.draws ?? -Infinity)) : null,
    insideDiffTrianglesMax: inside.some((s) => s.draws?.interior) ? Math.max(...inside.map((s) => s.draws?.interior?.tris ?? -Infinity)) : null,
    frameTrianglesInsideMax: inside.length ? Math.max(...inside.map((s) => s.draws?.frame?.tris ?? 0)) : null,
    frameDrawsInsideMax: inside.length ? Math.max(...inside.map((s) => s.draws?.frame?.draws ?? 0)) : null,
    buildingBytes: slice(at('street') ?? {})?.total ?? null,
    heldBytes: (at('street')?.inventory ?? []).reduce((a, x) => a + x.total, 0),
    deviceCeiling: device?.total_bytes ?? null,
  };
  const s = row.summary;
  // what the gate holds: the larger of the two counts where both were read
  s.insideDrawsMax = s.insideOwnDrawsMax === null ? null : Math.max(s.insideOwnDrawsMax, s.insideDiffDrawsMax ?? -Infinity);
  s.insideTrianglesMax = s.insideOwnTrianglesMax === null ? null : Math.max(s.insideOwnTrianglesMax, s.insideDiffTrianglesMax ?? -Infinity);
  s.insideCallsMax = s.insideOwnCallsMax;
  // T-4114: what the interiors add, after GC, over the control at the same stand (the control
  // stood where the visit stood: VIEWPORTS sameStands), and what they held at the last stand,
  // read on the page itself by letting them go there
  {
    const added = [];
    for (const st of row.stands) {
      const c = ctl(st.stand);
      if (c?.gc && st.gc) {
        added.push({ stand: st.stand, bytes: st.gc.total - c.gc.total,
          parts: Object.fromEntries(['jsHeap', 'arrayBuffers', 'gpuBuffers', 'gpuTextures'].map((k) => [k, st.gc[k] - c.gc[k]])) });
      }
    }
    const of = (pre) => added.filter((a) => a.stand.startsWith(pre));
    const most = (list) => (list.length ? list.reduce((a, b) => (b.bytes > a.bytes ? b : a)) : null);
    const letGo = at('out-again, interiors let go'), out = at('out-again');
    s.added = added;
    s.addedStreet = most(of('street'))?.bytes ?? null;
    s.addedInsideMax = most(of('inside:'))?.bytes ?? null;
    s.addedInsideMaxAt = most(of('inside:'))?.stand ?? null;
    s.addedOutAgain = added.find((a) => a.stand === 'out-again')?.bytes ?? null;
    s.heldOutAgain = out?.gc && letGo?.gc ? out.gc.total - letGo.gc.total : null;
    s.sameStands = !!row.control?.stands?.some((x) => x.stand.startsWith('inside:'));
    s.allowance = tierCeil ? (ceil.held ?? 1) * tierCeil.building_bytes + tierCeil.kit_bytes : null;
    s.allowanceOne = tierCeil ? tierCeil.building_bytes + tierCeil.kit_bytes : null;
    s.addedMost = Math.max(...[s.addedStreet, s.addedInsideMax, s.addedOutAgain, s.heldOutAgain].filter(Number.isFinite));
    const mb = (b) => (Number.isFinite(b) ? MB(b) : '?');
    console.log(`  T-4114 added over the same stand without interiors (after GC): street ${mb(s.addedStreet)} MB, inside at most `
      + `${mb(s.addedInsideMax)} (${s.addedInsideMaxAt ?? '?'}), out again ${mb(s.addedOutAgain)}; held at out-again, let go on the page: `
      + `${mb(s.heldOutAgain)} MB; the ceilings' allowance ${mb(s.allowance)} MB (${ceil?.held ?? 1} x building + kit; one building + kit ${mb(s.allowanceOne)})`);
    for (const a of added) {
      console.log(`    ${a.stand}: ${mb(a.bytes)} MB = heap ${mb(a.parts.jsHeap)} + arraybuffers ${mb(a.parts.arrayBuffers)} + gpu buffers ${mb(a.parts.gpuBuffers)} + gpu textures ${mb(a.parts.gpuTextures)}`);
    }
    const c = ctl('street');
    if (c?.gc && device?.total_bytes) {
      console.log(`  T-4114 the street itself, without interiors: ${line(c.gc)} after GC at the street stand (held ${((row.control?.streetHoldMs ?? 0) / 1000).toFixed(0)} s), `
        + `${MB(c.gc.total - device.total_bytes)} MB ${c.gc.total > device.total_bytes ? 'over' : 'under'} the device's 1871 ceiling of ${MB(device.total_bytes)}`);
      const worst = (row.control?.stands ?? []).filter((x) => x.gc).reduce((a, b) => (b.gc.total > a.gc.total ? b : a), c);
      s.streetControlMost = worst.gc.total;
      s.streetControlMostAt = worst.stand;
      console.log(`  T-4114 the street itself, without interiors, at most ${line(worst.gc)} after GC (${worst.stand}), `
        + `${MB(worst.gc.total - device.total_bytes)} MB ${worst.gc.total > device.total_bytes ? 'over' : 'under'} the device's 1871 ceiling`);
    }
    // the whole reading in the log, compact (the artifact host is not reachable from every reader)
    const compact = (list) => (list ?? []).map((x) => ({ stand: x.stand, natural: x.natural?.total ?? null,
      gc: x.gc ? { total: x.gc.total, heap: x.gc.jsHeap, ab: x.gc.arrayBuffers, gpub: x.gc.gpuBuffers, gput: x.gc.gpuTextures } : null,
      held: (x.inventory ?? []).map((i) => ({ id: i.id, kit: i.kit, total: i.total, cpu: i.cpu?.arrays })) }));
    console.log(`T4114-READING ${JSON.stringify({ viewport: row.viewport, with: compact(row.stands), without: compact(row.control?.stands),
      prepare: row.prepare ? { ms: row.prepare.ms, held: row.prepare.held } : null, streetHoldMs: row.control?.streetHoldMs ?? null })}`);
  }
  console.log(`\n${row.viewport}: spawn ${MB(s.spawnGc ?? 0)} MB with the switch, ${MB(s.spawnGcControl ?? 0)} without; `
    + `street ${MB(s.streetGc ?? 0)} with, ${MB(s.streetGcControl ?? 0)} without (after GC); inside at most ${MB(s.insideGcMax ?? 0)} after GC, `
    + `${MB(s.insideNaturalMax ?? 0)} as it stands; the device's 1871 ceiling ${MB(s.deviceCeiling ?? 0)} MB`);
  console.log(`  the slice building ${KB(s.buildingBytes ?? 0)} KiB, the buildings held ${KB(s.heldBytes)} KiB; `
    + `inside at most ${s.insideOwnDrawsMax} draws (${s.insideOwnCallsMax} GL calls), ${s.insideOwnTrianglesMax} triangles of its own`
    + `${s.insideDiffDrawsMax === null ? '' : ` (shown less hidden at most ${s.insideDiffDrawsMax} draws, ${s.insideDiffTrianglesMax} triangles)`}; `
    + `the frame inside at most ${s.frameDrawsInsideMax} draws, ${s.frameTrianglesInsideMax} triangles`);
  if (!GATE) continue;
  const fail = (m) => { red++; console.log(`::error::${row.viewport}: ${m}`); };
  if (row.failure) fail(row.failure);
  if (row.errors.length) fail(`${row.errors.length} page error(s): ${row.errors[0]}`);
  for (const st of inside) if (!st.anchor?.inRoom) fail(`the eye could not stand in ${st.anchor?.room} (${st.stand})`);
  if (!tierCeil) { fail('memory_ceilings.json has no interiors ceiling for this viewport'); continue; }
  if (s.buildingBytes > tierCeil.building_bytes) fail(`the slice building holds ${KB(s.buildingBytes)} KiB, over its ceiling of ${KB(tierCeil.building_bytes)} KiB`);
  if (s.insideDrawsMax > tierCeil.draws_inside) fail(`${s.insideDrawsMax} draws inside, over the ceiling of ${tierCeil.draws_inside}`);
  if (s.insideTrianglesMax > tierCeil.triangles_inside) fail(`${s.insideTrianglesMax} triangles inside, over the ceiling of ${tierCeil.triangles_inside}`);
  // T-4114: where the control stood where the visit stood, what the interiors add is held to the
  // ceilings' own allowance (held x one building + the kit); the town's own total is the memory gate's
  if (s.sameStands && Number.isFinite(s.addedMost) && s.addedMost > s.allowance) {
    fail(`the interiors add ${MB(s.addedMost)} MB over the same stand without them, over the ceilings' allowance of ${MB(s.allowance)} MB (${ceil.held} x building + kit)`);
  }
}

const reading = {
  ticket: 'T-4056',
  measured: { on: new Date().toISOString(), build, interiors: interiorsServed, seconds: Math.round((Date.now() - started) / 1000),
    machine: `${(await import('node:os')).cpus()[0]?.model ?? 'unknown'} x${(await import('node:os')).cpus().length}`,
    method: 'published 1871 door with ?interiors=1 against the same build without it; GL meter from measure_memory.mjs; draws counted at the GL' },
  building: BUILDING, rows,
};
if (jsonOut) { fs.writeFileSync(jsonOut, `${JSON.stringify(reading, null, 1)}\n`); console.log(`wrote ${jsonOut}`); }
if (GATE && red) { console.log(`${red} interior ceiling(s) broken`); process.exit(1); }
