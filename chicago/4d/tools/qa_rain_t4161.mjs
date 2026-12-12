#!/usr/bin/env node
// T-4161 — the rain on the town, photographed. Boots a year from the source tree under
// SwiftShader, stands on a street, sets the weather by hand to heavy rain and takes the same
// held frame twice: as T-4035 drew rain (streaks only: the wet, the haze and the splashes off)
// and as it draws now (wet ground and puddles, splashes, thicker haze), then a lightning flash.
// Writes <out>/<year>-<tag>-{before,after,flash}.jpg and a JSON of the frame's readings.
//   node tools/qa_rain_t4161.mjs 1835 [--at e,n,yaw] [--desktop] [--out dir]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const argv = process.argv.slice(2);
const opt = (k, d = null) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const year = argv.find((a) => /^\d{4}$/.test(a)) ?? '1835';
const desktop = argv.includes('--desktop'), tag = desktop ? 'desktop' : 'phone';
const out = opt('out', '/tmp/t4161/shots');
const at = opt('at')?.split(',').map(Number) ?? null;
const pitch = Number(opt('pitch', '-12'));
const BOOT_MS = Number(process.env.QA_BOOT_MS) || 1500000;
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const page = await (await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop })).newPage();
page.setDefaultTimeout(BOOT_MS);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ' ' + r.url().replace(/^http:\/\/[^/]+/, '')); });
const t0 = Date.now();
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${year}`);
  await page.waitForFunction(() => window.__chicago4d?.ready === true, {}, { timeout: BOOT_MS, polling: 2000 });
  console.log('ready', Math.round((Date.now() - t0) / 1000), 's');
  await page.evaluate(async () => {
    const a = window.__chicago4d;
    for (let i = 0; i < 200 && a.welcome?.state !== 'world'; i++) { try { a.welcome.enter('spawn'); } catch {} await new Promise((r) => setTimeout(r, 250)); }
    document.exitPointerLock?.();
  });
  await page.evaluate(([at, p]) => { const w = window.__chicago4d.walker;
    w.teleport(at ? { local_e: at[0], local_n: at[1], yaw_deg: at[2], pitch_deg: p } : { pitch_deg: p }); }, [at, pitch]);
  // Let the stand stream in.
  for (let i = 0; i < 40; i++) { await page.evaluate(() => window.__chicago4d.step?.()); await page.waitForTimeout(500); }
  // Heavy rain, set by hand, then the town soaked at once.
  const state = await page.evaluate(() => {
    const a = window.__chicago4d, s = a.hud.settings;
    Object.assign(s, { weather: 'manual', weatherFalling: true, weatherPrecip: 'rain', weatherIntensity: 0.9, weatherWind: 4, weatherCloud: 'overcast' });
    a.weather.refresh(); a.weather.wetness.snap();
    return { weather: a.weather.describe(), e: a.walker.state.e, n: a.walker.state.n, groundY: a.walker.state.groundY };
  });
  console.log(JSON.stringify(state));
  for (let i = 0; i < 12; i++) { await page.evaluate(() => window.__chicago4d.step?.()); await page.waitForTimeout(400); }
  const shoot = async (name, setup) => {
    await page.evaluate(setup);
    await page.evaluate(() => { const a = window.__chicago4d; a.world.aim(a.camera); a.renderer.render(a.scene3d, a.camera); });
    const file = path.join(out, `${year}-${tag}-${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 240000 });
    console.log('wrote', file);
  };
  // Hold the clock so the two frames differ only by what T-4161 adds.
  await page.evaluate(() => { const a = window.__chicago4d; a.setAnimationHold?.(true); a.renderer.setAnimationLoop(null); });
  const readings = await page.evaluate(() => {
    const a = window.__chicago4d, u = a.weather.wetness.uniforms.chiWetP.value;
    return { wet: u.x, puddles: u.y, haze: a.world.weatherHaze, fog: a.scene3d.fog?.density, splashes: a.weather.precipitation.stats.splashes };
  });
  await shoot('after', () => {});
  await shoot('before', () => {
    const a = window.__chicago4d, u = a.weather.wetness.uniforms.chiWetP.value;
    window.__held = { x: u.x, y: u.y, haze: a.world.weatherHaze };
    u.x = 0; u.y = 0; a.world.setWeatherHaze({ density: 1, grey: 0 });
    const sp = a.scene3d.getObjectByName('weather:splash'); if (sp) sp.visible = false;
  });
  await shoot('flash', () => {
    const a = window.__chicago4d, u = a.weather.wetness.uniforms.chiWetP.value, h = window.__held;
    u.x = h.x; u.y = h.y; a.world.setWeatherHaze(h.haze);
    const sp = a.scene3d.getObjectByName('weather:splash'); if (sp) sp.visible = true;
    a.world.setFlash(0.8);
  });
  await page.evaluate(() => window.__chicago4d.world.setFlash(0));
  fs.writeFileSync(path.join(out, `${year}-${tag}.json`), JSON.stringify({ year, tag, state, readings, errors, boot_s: Math.round((Date.now() - t0) / 1000) }, null, 2));
  console.log(JSON.stringify(readings));
} catch (e) {
  console.error('FAILED', e.message);
  process.exitCode = 1;
} finally {
  console.log('errors', errors.length, errors.filter((e) => !e.startsWith('console: Failed to load')).slice(0, 30).join('\n'));
  await browser.close(); server.close();
}
