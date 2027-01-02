// SPDX-License-Identifier: GPL-3.0-or-later
// T-4726: the eyes on nine gaze targets at 1 m and 3 m, a shut blink, shade, and a light that moves.
// Draws tools/people_match_stage.html (one body through the town's own humans.js) in headless
// Chromium and writes one PNG a view plus views.json. It judges nothing. By hand:
//   node tools/eye_gaze_sheet.mjs --out /tmp/eyes [--who mary,peck] [--only near,far,light]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('--out', '/tmp/eyes'));
const PEOPLE = {
  mary: ['reynolds_mary_1904_maid', 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', 1904],
  peck: ['peck_philip_1835', 'hi_peck_philip_1835', 1835],
  john: ['glessner_john_j_1904', 'hi_glessner_john_j_1904', 1904],
};
const who = arg('--who', 'mary').split(','), only = arg('--only', 'near,far,light').split(',');
/** Nine targets, degrees from the figure's own front: across, then up. */
export const TARGETS = [12, 0, -14].flatMap((p) => [25, 0, -25].map((y) => [y, p]));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css' };
const { chromium } = createRequire(import.meta.url)('playwright');
fs.mkdirSync(OUT, { recursive: true });
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const W = 640, H = 300, views = [];
try {
  for (const name of who) {
    const [asset, instance, year] = PEOPLE[name];
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => console.log('page error:', String(e.message).slice(0, 200)));
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/people_match_stage.html?${new URLSearchParams({ asset, instance, year: String(year), lod: '0', w: String(W), h: String(H) })}`, { timeout: 120_000 });
    await page.waitForFunction(() => !!window.__stage?.ready, null, { timeout: 120_000 });
    const ready = await page.evaluate(() => window.__stage.ready.then(() => null, (e) => String(e?.message ?? e)));
    if (ready) throw Error(ready);
    await page.evaluate(() => {
      const S = window.__stage, T = S.THREE, hemi = S.scene.children.find((o) => o.isHemisphereLight);
      S.pose({ pose: 'stand', at_s: 2 });
      window.__eyes = {
        /** Look toward (yaw, pitch) until the eyes settle with the lids up, or shut; then draw. */
        draw({ yaw, pitch, d, fov, shut, sun, sky }) {
          const a = S.actor, [hx, hy, hz] = S.head(), D = Math.PI / 180;
          const r = a.root.rotation.y + yaw * D;
          const p = new T.Vector3(hx + Math.sin(r) * Math.cos(pitch * D) * 4, hy + Math.sin(pitch * D) * 4, hz + Math.cos(r) * Math.cos(pitch * D) * 4);
          let snap = null, t = 0;
          for (; t < 30; t += 1 / 60) {
            a.life.attend(p, 30);   // every tick: the layer lets go of a look it did not start
            S.layer.update(1 / 60, S.camera, null, 1 / 60); snap = a.life.snapshot();
            if (t > 2.5 && (shut ? snap.blink > 0.98 : snap.blink < 0.02)) break;
          }
          S.fov(fov); const [, y] = S.head();
          S.shoot({ distance_m: d, bearing_off_heading_deg: 0, eye_m: y + 0.04, aim_below_head_m: -0.045 });
          const c = S.camera.position, [x2, y2, z2] = S.head(), b = Math.atan2(c.x - x2, c.z - z2) + (sun?.[0] ?? -35) * D, e = (sun?.[1] ?? 20) * D;
          S.sun.position.set(x2 + Math.sin(b) * Math.cos(e) * 8, y2 + Math.sin(e) * 8, z2 + Math.cos(b) * Math.cos(e) * 8);
          S.sun.target.position.set(x2, y2, z2); S.sun.target.updateMatrixWorld();
          S.sun.intensity = sun === null ? 0 : 2.4; hemi.intensity = sky ?? 1.6;
          S.render();
          return { waited_s: +t.toFixed(2), snap };
        },
      };
    });
    const shoot = async (id, o) => {
      const got = await page.evaluate((v) => window.__eyes.draw(v), o);
      await page.screenshot({ path: path.join(OUT, `${name}-${id}.png`) });
      views.push({ who: name, id, ...o, ...got });
      console.log(name, id, `blink ${got.snap.blink} yaw ${got.snap.yaw_deg} pitch ${got.snap.pitch_deg} after ${got.waited_s} s`);
    };
    for (const [part, d, fov] of [['near', 1, 7], ['far', 3, 2.4]]) if (only.includes(part)) {
      for (const [yaw, pitch] of TARGETS) await shoot(`${d}m_y${yaw}_p${pitch}`, { yaw, pitch, d, fov });
    }
    if (only.includes('light')) {
      await shoot('shut', { yaw: 0, pitch: 0, d: 1, fov: 7, shut: true });
      await shoot('shade', { yaw: 0, pitch: 0, d: 1, fov: 7, sun: null, sky: 1.1 });
      for (const s of [-60, -20, 20, 60]) await shoot(`sun${s}`, { yaw: 0, pitch: 0, d: 1, fov: 7, sun: [s, 25] });
    }
    await page.close();
  }
} finally { fs.writeFileSync(path.join(OUT, 'views.json'), JSON.stringify(views, null, 1)); await browser.close(); server.close(); }
