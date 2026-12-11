/**
 * THE HIRAM SHORE POSE, NORMAL FRAME ONLY, AND THE WOODPILE CELLS' CULL — T-4129.
 *
 *   node tools/measure_shore_pose_normal.mjs [--root ../../site/4d] [--json out.json]
 *
 * `measure_xray_landing.mjs` (T-4020) replays the Hiram's helm and reads three poses
 * in five modes; on a runner whose 1835 boot takes ~390 s that no longer fits a 600 s
 * foreground call. This reads the one frame T-4127/T-4129 are about: the published
 * mirror at 1280x800, ratio 1, Full, clock held, teleported straight to the original
 * red pose (E 785.21, N 59.87, the hotel's heading), with the same per-object, per-pass
 * attribution through `renderBufferDirect` and the page's own `stats()`.
 *
 * Then the pixel check for T-4129's woodpile cells: the drawing buffer is read back
 * after each of four frames — culled, culled again, every woodpile cell forced to draw
 * (`frustumCulled = false`, what T-1959's single town-wide mesh submitted), culled once
 * more — and compared pixel for pixel. A measurement, not a gate.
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

  const out = await page.evaluate(async () => {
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
      tally.passes[pass] = (tally.passes[pass] ?? 0) + meter.draws - d0;
      tally.passTriangles[pass] = (tally.passTriangles[pass] ?? 0) + r.info.render.triangles - t0;
      return res;
    };
    const read = (mode) => {
      tally = { objects: {}, passes: {}, passTriangles: {} };
      a.step();
      const st = a.stats();
      const t = tally; tally = null;
      const rows = Object.entries(t.objects).map(([k, v]) => [k, v.draws, v.triangles]);
      const largest = [...rows].sort((x, y) => y[1] - x[1]).slice(0, 10);
      const heaviest = [...rows].sort((x, y) => y[2] - x[2]).slice(0, 40);
      return { mode, driver: st.drawCalls, renderer: r.info.render.calls, triangles: st.triangles,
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
        c.resetGrades();
        a.setConfidenceView(false);
        const restored = read('normal-again');
        return { pose: pose(), normal, byGrade, first, settled, restored };
      } finally { a.setAnimationHold(false); }
    };

    a.walker.teleport({ local_e: 785.211213, local_n: 59.873238, yaw_deg: 215.521665, pitch_deg: 4.691414 });
    a.step();
    a.setAnimationHold(true);
    const n1 = read('normal');
    const wood = []; a.scene3d.traverse((o) => { if (o.isMesh && o.parent?.userData?.woodpiles) wood.push(o); });
    window.__woodRead = { read, wood, a, pose };
    const redPose = { pose: pose(), normal: n1, woodMeshes: wood.length,
      woodNames: [...new Set(wood.map((m) => m.name))] };
    return { build: document.getElementById('gate-build')?.textContent?.trim() ?? null, native: meter.native, redPose };
  });
  console.log('first read', out.redPose.normal.triangles, JSON.stringify(out.redPose.normal.passTriangles));
  out.redPose.px = await page.evaluate(() => { const w = window.__woodRead; const r = w.a.renderer;
    const gl = r.getContext();
    const grab = (mode) => { const m = w.read(mode); r.setRenderTarget(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight; const px = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { m, px, W, H }; };
    const diff = (x, y) => { let n = 0, mx = 0, nz = 0; for (let i = 0; i < x.px.length; i += 4) {
      let d = 0; for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(x.px[i + k] - y.px[i + k]));
      if (d) n++; if (d > mx) mx = d; if (x.px[i] || x.px[i+1] || x.px[i+2]) nz++; } return { differing: n, max: mx, nonblack: nz, of: x.px.length / 4 }; };
    const cull = grab('woodpiles-cull');
    const cull2 = grab('woodpiles-cull-again');
    for (const m of w.wood) m.frustumCulled = false;
    const uncull = grab('woodpiles-uncull');
    for (const m of w.wood) m.frustumCulled = true;
    const recull = grab('woodpiles-recull');
    return { size: [cull.W, cull.H], cullVsCull: diff(cull, cull2), cullVsUncull: diff(cull, uncull), cullVsRecull: diff(cull, recull),
      reads: [cull.m, uncull.m, recull.m].map((m) => ({ mode: m.mode, driver: m.driver, triangles: m.triangles, passTriangles: m.passTriangles,
        wood: m.heaviest.filter((x) => x[0].includes('woodpile')) })) }; });
  console.log('pixels', JSON.stringify({ size: out.redPose.px.size, a: out.redPose.px.cullVsCull, b: out.redPose.px.cullVsUncull, c: out.redPose.px.cullVsRecull }));
  for (const m of out.redPose.px.reads) console.log(JSON.stringify(m));
  out.errors = errors;
  out.booted_s = Math.round((Date.now() - t0) / 1000);
  const p = out.redPose;
  console.log('wood meshes', p.woodMeshes, JSON.stringify(p.woodNames));
  for (const m of [p.normal]) console.log(`${m.mode} driver ${m.driver} triangles ${m.triangles} / ${m.budget.triangles} passTri ${JSON.stringify(m.passTriangles)}`);
  console.log('pose', JSON.stringify(p.pose));
  for (const row of p.normal.heaviest) console.log('  ', JSON.stringify(row));
  console.log(`pageerrors: ${errors.length}`);
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1) + '\n');
} finally {
  await browser.close();
  server.close();
}
