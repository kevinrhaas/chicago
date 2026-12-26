#!/usr/bin/env node
/**
 * fleet_fire_shots_1871.mjs — the 1871 port's hulls on the night of the Great Fire, in the real app
 * (Kevin, 2026-12-25: "you can see the fire on all the banks north and south but the boats are not
 * burning?").
 *
 *   bash tools/publish.sh && node tools/fleet_fire_shots_1871.mjs      (run from chicago/4d)
 *   QA_VIEWPORT=desktop|mobile    one viewport only
 *   QA_TAG=before|after           the frames' name prefix (default after)
 *   QA_JS=<dir>                   serve renderer modules from this folder over the mirror's own
 *   QA_OUT=<dir>                  where frames go (default /tmp/fleet-fire)
 *   QA_STANDS=a,b                 only these stands
 *
 * Reads a published mirror; never publishes. At each stand it sets the fire time, runs the drawn
 * fire on so its smoke fills in, and prints which hulls near by burn, are hulks, or lie untouched.
 * Fails on a page error, a failed request, or a hull lying untouched by a quay already alight.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = process.cwd();
const require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const site = path.resolve(process.env.QA_SITE || path.resolve(root, '../../site/4d'));
const js = process.env.QA_JS ? path.resolve(process.env.QA_JS) : null;
const tag = process.env.QA_TAG || 'after';
const out = process.env.QA_OUT || '/tmp/fleet-fire';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let p = path.join(site, url);
  try {
    const own = js && /\/js\/([\w.-]+\.js)$/.exec(url);
    if (own && fs.existsSync(path.join(js, own[1]))) p = path.join(js, own[1]);
    if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

// [name, fire time, eye (E, N, metres above the water), target (E, N, metres above the water)]
const STANDS = [
  ['bark-alight', '1871-10-09T01:58', [888, 92, 5], [951, 111, 15]],
  ['schooner-alight', '1871-10-09T01:45', [462, 58, 5], [514, 89, 11]],
  ['propeller-alight', '1871-10-09T02:58', [1440, 172, 6], [1505, 196, 6]],
  ['river-both-banks', '1871-10-09T03:50', [860, 92, 7], [1000, 118, 8]],
  ['over-the-river', '1871-10-09T03:00', [240, -60, 130], [900, 130, 0]],
  ['hulks', '1871-10-09T09:00', [462, 58, 5], [514, 89, 4]],
].filter(([name]) => !process.env.QA_STANDS || process.env.QA_STANDS.split(',').includes(name));

const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const failed = [];
try {
  for (const [label, viewport, detail] of [['desktop', { width: 1280, height: 800 }, 'full'], ['mobile', { width: 390, height: 780 }, 'light']]) {
    if (process.env.QA_VIEWPORT && process.env.QA_VIEWPORT !== label) continue;
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: label === 'mobile', hasTouch: label === 'mobile', reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(600000);
    page.on('pageerror', (e) => failed.push(`${label}: ${String(e.stack || e).slice(0, 400)}`));
    page.on('console', (m) => { if (/\[fire\]|Shader Error|fleet:/.test(m.text())) failed.push(`${label}: ${m.text().slice(0, 600)}`); });
    page.on('response', (r) => { if (r.status() >= 400) failed.push(`${label}: ${r.url()} ${r.status()}`); });
    await page.goto(`http://127.0.0.1:${server.address().port}/1871/?detail=${detail}&seed=3687`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
    const boot = await page.evaluate(() => String(window.__chicago4d.error ?? ''));
    if (boot) throw Error(boot);
    await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d?.welcome?.state), null, { timeout: 300000, polling: 1000 });
    await page.evaluate(() => {
      const a = window.__chicago4d;
      if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
      document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
      a.renderer.setAnimationLoop(null); a.setAnimationHold(true);
    });
    await page.waitForFunction(() => document.getElementById('gate')?.hidden === true);
    await page.addStyleTag({ content: '#look-tag{display:none!important}' });
    for (const [name, at, eye, target] of STANDS) {
      const seen = await page.evaluate(async ({ at, eye, target }) => {
        const a = window.__chicago4d;
        await a.fire.set(at);
        a.setFly(true);
        a.walker.teleport({ local_e: eye[0], local_n: eye[1], altitude_m: eye[2],
          yaw_deg: Math.atan2(target[0] - eye[0], target[1] - eye[1]) * 180 / Math.PI,
          pitch_deg: Math.atan2(target[2] - eye[2], Math.hypot(target[0] - eye[0], target[1] - eye[1])) * 180 / Math.PI });
        a.step(0.05); await new Promise((r) => setTimeout(r, 500));   // the catch times are learned
        a.step(0.05);
        a.fire.warm(14);
        for (let i = 0; i < 3; i++) a.step(0.05);
        const near = a.vessels.vessels.filter((v) => v.present && v.drawn && v.d < 700 && v.rec.state === 'moored');
        const amid = [];
        for (const v of near) {
          if (v.char > 0 || v.rec.fate === 'burned') continue;
          const q = v.rec.bank ?? [v.pose.e, v.pose.n];
          if (['burning', 'burnt'].includes(a.fire.stateAt(q[0], q[1]).phase)) amid.push(v.id);
        }
        return { burning: near.filter((v) => (v.burn?.heat ?? 0) > 0.05).map((v) => v.rec.name), charred: near.filter((v) => v.char > 0.5).map((v) => v.rec.name),
          untouched: near.filter((v) => !(v.char > 0)).length, amid, flames: a.fire.snapshot()?.fx?.flames, triangles: a.stats().triangles, calls: a.stats().drawCalls ?? a.stats().calls };
      }, { at, eye, target });
      await page.screenshot({ path: path.join(out, `${tag}-${label}-${name}.jpg`), type: 'jpeg', quality: 88 });
      console.log(label, name, at, JSON.stringify(seen));
      if (seen.amid.length) failed.push(`${label} ${name}: untouched at a quay already alight: ${seen.amid.join(', ')}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (failed.length) { console.error(`FAIL ${failed.length}\n${failed.slice(0, 12).join('\n')}`); process.exit(1); }
console.log('fleet_fire_shots_1871: PASS');
