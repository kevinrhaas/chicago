/**
 * THE SAUGANASH X-RAY AT BOTH OF ITS STANDS, BY GRADE AND PASS — T-4020.
 *
 *   node tools/measure_xray_landing.mjs [--root ../../site/4d] [--json out.json]
 *        [--rows N] [--shots <dir>]
 *
 * Desktop stage 2 measures the Full X-RAY budget after the visitor takes the Hiram's
 * helm, goes ashore and frames the Sauganash Hotel. Until T-4020 the pending shore
 * teleport could win a race with that framing, so the gate sometimes read the
 * schooner's LANDING (E 785, N 60, looking south-west across the whole town) instead of
 * the hotel stand. This replays that sequence on the PUBLISHED mirror at 1280x800,
 * ratio 1, Full detail, the visual clock held, and reads both poses:
 *
 *   normal · BY GRADE · X-RAY first frame · X-RAY settled frame · normal again
 *
 * each with the page's own driver-draw meter (`stats()`, the figure the budgets read),
 * renderer calls, triangles, the declared budget, and an attribution of every driver
 * draw to its pass (shadow / ordinary / ghost) and object, taken by wrapping
 * `renderBufferDirect` and reading the meter around each call. `accounted` must equal
 * the meter or the attribution is wrong. A measurement, not a gate.
 *
 * T-4128 added two options. `--rows N` keeps the N heaviest and busiest objects of
 * every reading instead of ten; each row is [key, driver draws, triangles, calls,
 * calls three split into a back-then-front pair (a transparent DoubleSide material)]. `--shots <dir>` writes the canvas of every reading
 * as `<pose>-<mode>.png` (read in the same task as its frame, so the drawing buffer
 * still holds it). Two boots do NOT render the same frame (the water and the rigging
 * move between them), so a before/after is read inside ONE boot: where the confidence
 * API has `ghostSinglePass`, each stand also reads `twoPass` (the ghost drawn back
 * then front, as before T-4128) and `again` (single, to show the frame is repeatable).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const argAt = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : null; };
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(argAt('--root') || path.join(HERE, '../../../site/4d'));
if (!fs.existsSync(path.join(ROOT, 'walk', 'index.html'))) {
  console.error(`no published mirror at ${ROOT} — run tools/publish.sh first`);
  process.exit(2);
}
const jsonOut = argAt('--json');
const ROWS = Math.max(1, Number(argAt('--rows')) || 10);
const shotsDir = argAt('--shots');
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const root = (process.env.NODE_PATH || execSync('npm root -g', { encoding: 'utf8' })).trim().split(path.delimiter)[0];
    ns = await import(path.join(root, 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.webp': 'image/webp' };
const PORT = Number(process.env.POSE_PORT || 4293);
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(ROOT, url);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, r));

const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const t0 = Date.now();
try {
  await page.goto(`http://127.0.0.1:${PORT}/1835/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 420_000 });
  await page.evaluate(async () => {
    const w = window.__chicago4d.welcome; const deadline = Date.now() + 90_000;
    while (w && w.state !== 'world' && Date.now() < deadline) {
      if (w.state === 'welcome') w.enter('spawn');
      if (w.state !== 'world') await new Promise((r) => setTimeout(r, 100));
    }
  });
  console.log(`booted 1835 in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

  const out = await page.evaluate(async ({ ROWS, SHOTS }) => {
    const a = window.__chicago4d, r = a.renderer, c = a.confidence;
    if (a.detail !== 'full') await a.setDetail('full');
    const meter = r.__driverDraws;
    // Attribution: every renderBufferDirect is one object in one pass; the meter's
    // movement across it is that object's driver draws (multi-draw expanded).
    let tally = null;
    const shadowTargets = () => { const set = new Set();
      a.scene3d.traverse((o) => { if (o.shadow?.map) set.add(o.shadow.map); }); return set; };
    const rbd = r.renderBufferDirect;
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (!tally) return rbd.apply(this, arguments);
      const d0 = meter.draws, t0 = r.info.render.triangles;
      const res = rbd.apply(this, arguments);
      const rt = r.getRenderTarget();
      const pass = 'CHICAGO_GHOST_PASS' in (material?.defines ?? {}) ? 'ghost'
        : (material?.isMeshDepthMaterial || material?.isMeshDistanceMaterial || (rt && shadowTargets().has(rt))) ? 'shadow'
        : 'ordinary';
      let top = object; while (top.parent && top.parent !== a.scene3d) top = top.parent;
      const key = `${pass}|${top.name || top.type}|${object.name || object.type}`;
      const e = tally.objects[key] ??= { draws: 0, triangles: 0, calls: 0 };
      e.draws += meter.draws - d0; e.triangles += r.info.render.triangles - t0; e.calls += 1;
      // three's second draw of a transparent DoubleSide material starts with its BackSide one.
      if (material?.transparent && material.side === 1) e.backFirst = (e.backFirst ?? 0) + 1;
      tally.passes[pass] = (tally.passes[pass] ?? 0) + meter.draws - d0;
      tally.passTriangles[pass] = (tally.passTriangles[pass] ?? 0) + r.info.render.triangles - t0;
      return res;
    };
    const read = (mode) => {
      tally = { objects: {}, passes: {}, passTriangles: {} };
      a.step();
      const st = a.stats();
      const t = tally; tally = null;
      const rows = Object.entries(t.objects).map(([k, v]) => [k, v.draws, v.triangles, v.calls, v.backFirst ?? 0]);
      const largest = [...rows].sort((x, y) => y[1] - x[1]).slice(0, ROWS);
      const heaviest = [...rows].sort((x, y) => y[2] - x[2]).slice(0, ROWS);
      const shot = SHOTS ? r.domElement.toDataURL('image/png') : null;
      return { mode, shot, driver: st.drawCalls, renderer: r.info.render.calls, triangles: st.triangles,
        budget: { ...st.budget }, ghosting: c.ghosting, passes: t.passes, passTriangles: t.passTriangles,
        accounted: Object.values(t.passes).reduce((s, v) => s + v, 0), largest, heaviest,
        ghost: c.ghostStats ? { ...c.ghostStats } : null };
    };
    const pose = () => { const { e, n, yaw, pitch } = a.walker.state; return { e, n, yaw, pitch }; };
    const measure = () => {
      a.setAnimationHold(true);
      try {
        const normal = read('normal');
        a.setConfidenceView(true);
        const byGrade = read('bygrade');
        c.setGrade('inferred', { mode: 'ghost', opacity: 0.5 });
        c.setGrade('reconstructed', { mode: 'ghost', opacity: 0.25 });
        const first = read('xray-first');
        const settled = read('xray-settled');
        // T-4128: the same frame with the ghost drawn as two passes, as it was before.
        let twoPass = null;
        if ('ghostSinglePass' in c) {
          c.ghostSinglePass = false;
          try { twoPass = read('xray-two-pass'); } finally { c.ghostSinglePass = true; }
        }
        const again = twoPass ? read('xray-single-again') : null;
        c.resetGrades();
        a.setConfidenceView(false);
        const restored = read('normal-again');
        return { pose: pose(), normal, byGrade, first, settled, twoPass, again, restored };
      } finally { a.setAnimationHold(false); }
    };

    // The stage-2 sequence (smoke_renderer.mjs, the Hiram's helm).
    const craft = a.vessels.craftOf('vessel_schr_hiram');
    const took = (await a.loadPilot()).take(craft);
    a.pilot.drive({ forward: 1, strafe: 0 });
    for (let i = 0; i < 120; i++) a.pilot.update(0.1);
    const said = a.pilot.leave();
    a.step();
    const landing = { took, said, ...measure() };
    // The landing as the original red stood it: the shore pose with the hotel's heading.
    a.walker.teleport({ local_e: 785.211213, local_n: 59.873238, yaw_deg: 215.521665, pitch_deg: 4.691414 });
    a.step();
    const redPose = measure();
    const target = a.framing('sauganash_hotel', { card: false });
    a.frame('sauganash_hotel', { card: false });
    a.step();
    const hotel = { target, ...measure() };
    r.renderBufferDirect = rbd;
    return { build: document.getElementById('gate-build')?.textContent?.trim() ?? null, native: meter.native, landing, redPose, hotel };
  }, { ROWS, SHOTS: !!shotsDir });
  for (const k of ['landing', 'redPose', 'hotel']) {
    for (const m of ['normal', 'byGrade', 'first', 'settled', 'twoPass', 'again', 'restored']) {
      const reading = out[k][m];
      if (!reading) continue;
      if (reading.shot) {
        fs.writeFileSync(path.join(shotsDir, `${k}-${m}.png`), Buffer.from(reading.shot.split(',')[1], 'base64'));
      }
      delete reading.shot;
    }
  }
  out.errors = errors;
  out.booted_s = Math.round((Date.now() - t0) / 1000);
  const line = (k, m) => console.log(`${k.padEnd(10)} ${m.mode.padEnd(13)} driver ${String(m.driver).padStart(6)} / ${m.budget.drawCalls}`
    + `  tris ${String(m.triangles).padStart(8)} / ${m.budget.triangles}  renderer ${m.renderer}`
    + `  passes ${JSON.stringify(m.passes)} accounted ${m.accounted}`);
  console.log(`native multi-draw: ${out.native}`);
  for (const k of ['landing', 'redPose', 'hotel']) {
    const p = out[k];
    console.log(`${k}: E ${p.pose.e.toFixed(2)} N ${p.pose.n.toFixed(2)} yaw ${p.pose.yaw.toFixed(4)}`);
    for (const m of ['normal', 'byGrade', 'first', 'settled', 'twoPass', 'again', 'restored']) if (p[m]) line(k, p[m]);
    console.log('  most draws (settled):', JSON.stringify(p.settled.largest.slice(0, 6)));
    console.log('  most triangles (settled):', JSON.stringify(p.settled.heaviest.slice(0, 6)));
    console.log('  triangles by pass: normal', JSON.stringify(p.normal.passTriangles), 'X-RAY', JSON.stringify(p.settled.passTriangles));
  }
  console.log(`pageerrors: ${errors.length}`);
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1) + '\n');
} finally {
  await browser.close();
  server.close();
}
