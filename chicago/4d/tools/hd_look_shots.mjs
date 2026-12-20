/**
 * hd_look_shots.mjs — the WebGPU look test (Kevin 2026-12-19): renderers/web-hd/look.html
 * shot with its effects off and on, from the same stands, at desktop and phone sizes.
 * A diagnostic, not a gate. Serves /4d/hd/* from the source spike and every other /4d/*
 * from the published mirror (run tools/publish.sh first), as measure_hd_spike.mjs does.
 *
 *   node tools/hd_look_shots.mjs --out <dir> [--viewports desktop,phone]
 *        [--stands glessner-spawn,prairie-down,glessner-above] [--fx 0,1] [--webgl] [--query k=v&k=v]
 *
 * Writes <viewport>-<stand>-fx<0|1>.png and look.json (backend, frame times). In the cloud
 * this runs on SwiftShader, so its milliseconds are software and read as ratios only.
 * --webgl adds a run with ?force-webgl=1 on a browser with no WebGPU, the fallback.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT4D = path.resolve(HERE, '..');
const SITE = path.resolve(ROOT4D, '../../site/4d');
const SPIKE = path.join(ROOT4D, 'renderers/web-hd');
const argv = process.argv.slice(2);
const argAt = (flag, dflt = null) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : dflt; };

// WebGPU on SwiftShader. measure_hd_spike.mjs's set (ANGLE on SwiftShader GL) no longer
// presents on Chromium 1243 (Playwright 1.63, 2026-12-19): a 64 px canvas cleared red reads
// back 0,0,0,0 and the device is destroyed. ANGLE on Vulkan, Vulkan on SwiftShader, reads
// back red and keeps its device (probed both ways, headless shell and new headless).
const GPU_ARGS = ['--enable-unsafe-webgpu', '--enable-features=Vulkan,CDPScreenshotNewSurface',
  '--use-angle=vulkan', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader',
  '--enable-unsafe-swiftshader'];
const PLAIN_ARGS = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
const VIEWPORTS = {
  phone: { width: 390, height: 780, mobile: true },
  desktop: { width: 1280, height: 800, mobile: false },
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2' };

const OUT = path.resolve(argAt('--out', '/tmp/hd-look'));
const vps = argAt('--viewports', 'desktop,phone').split(',');
const stands = argAt('--stands', 'glessner-spawn,prairie-down,glessner-above').split(',');
const fxs = argAt('--fx', '0,1').split(',');
const extra = argAt('--query', '');
fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(path.join(SITE, 'data/sidecars/1904/index.json'))) {
  console.error(`no published mirror at ${SITE} — run tools/publish.sh first`);
  process.exit(2);
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = null;
  if (url.startsWith('/4d/hd/')) file = path.join(SPIKE, url.slice('/4d/hd/'.length));
  else if (url.startsWith('/4d/')) file = path.join(SITE, url.slice('/4d/'.length));
  const inside = file && (file.startsWith(SPIKE) || file.startsWith(SITE));
  if (!inside || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const runs = [];
for (const webgl of argv.includes('--webgl') ? [false, true] : [false]) {
  for (const vpId of vps) {
    for (const fx of fxs) {
      const vp = VIEWPORTS[vpId];
      const browser = await chromium.launch({ args: webgl ? PLAIN_ARGS : GPU_ARGS, executablePath: process.env.PW_EXECUTABLE || undefined });
      const run = { viewport: vpId, fx: fx === '1', forceWebgl: webgl, errors: [], shots: [] };
      try {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: vp.mobile, hasTouch: vp.mobile });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => run.errors.push(String(e).slice(0, 400)));
        page.on('console', (m) => { if (m.type() === 'error') run.errors.push(`console: ${m.text().slice(0, 300)}`); });
        run.missing = [];
        page.on('response', (r) => { if (r.status() === 404 && run.missing.length < 8) run.missing.push(r.url().replace(/^http:\/\/[^/]+/, '')); });
        const q = `fx=${fx}${webgl ? '&force-webgl=1' : ''}${extra ? `&${extra}` : ''}`;
        const t0 = Date.now();
        await page.goto(`http://127.0.0.1:${port}/4d/hd/look.html?${q}`, { waitUntil: 'load' });
        await page.waitForFunction(() => window.__look && 'ready' in window.__look, null, { timeout: 480_000 });
        const st = await page.evaluate(() => ({ ready: window.__look.ready, backend: window.__look.backend, loaded: window.__look.loaded, problems: window.__look.problems, error: window.__look.error }));
        Object.assign(run, st, { bootS: Math.round((Date.now() - t0) / 1000) });
        if (!st.ready) { console.log(vpId, fx, 'NOT READY', st.error); continue; }
        await page.evaluate(() => document.body.classList.add('capture'));
        for (const stand of stands) {
          const ts = Date.now();
          const url = await page.evaluate((s) => window.__look.shoot(s), stand);
          const name = `${webgl ? 'webgl-' : ''}${vpId}-${stand}-fx${fx}.png`;
          fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
          const timing = argv.includes('--time') ? await page.evaluate((s) => window.__look.timeFrames(s, 10), stand) : null;
          run.shots.push({ stand, file: name, shootS: Math.round((Date.now() - ts) / 1000), timing });
          console.log(`${name}  ${run.backend}  ${Math.round((Date.now() - ts) / 1000)} s${timing ? `  p50 ${timing.p50.toFixed(0)} ms` : ''}`);
        }
      } catch (err) {
        run.errors.push(String(err).slice(0, 400));
        console.log(vpId, fx, 'ERROR', String(err).slice(0, 300));
      } finally {
        await browser.close();
      }
      runs.push(run);
    }
  }
}
server.close();
fs.writeFileSync(path.join(OUT, 'look.json'), `${JSON.stringify(runs, null, 2)}\n`);
const errs = runs.reduce((n, r) => n + r.errors.length, 0);
console.log(`\n${runs.length} run(s), ${errs} page error(s) → ${OUT}`);
