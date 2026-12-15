// SPDX-License-Identifier: GPL-3.0-or-later
// After tools/publish.sh, run node tools/qa_crowd_walk.mjs [--ultra | --phone].
// The 1893 fair has no crowd source. It is a control for the cost of turning.
// SMOKE_ROOT may point at a second published build to repeat the same route.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = path.resolve(process.env.SMOKE_ROOT || '../../site/4d');
const phone = process.argv.includes('--phone'), ultra = process.argv.includes('--ultra');
const build = JSON.parse(fs.readFileSync(path.join(site, 'build.json'), 'utf8'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  try {
    const file = path.resolve(site, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(site + path.sep) || !fs.statSync(file).isFile()) throw Error();
    res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { res.writeHead(404); res.end(); }
});
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  for (const year of [1871, 1893]) {
    const page = await browser.newPage(phone
      ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(240000);
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    page.on('console', m => { if (m.type() === 'error' && /shader|uncaught|webgl/i.test(m.text())) errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/walk/index.html?year=${year}&ultra=${ultra ? 1 : 0}`);
    console.error(year, 'loading');
    await page.waitForFunction(() => window.__chicago4d?.ready, null, { polling: 500 });
    await page.waitForFunction(async () => {
      const w = window.__chicago4d.welcome;
      if (w?.state !== 'world') await w?.enter?.('spawn');
      return w?.state === 'world';
    }, null, { polling: 1000 });
    await page.waitForFunction(() => {
      const modal = document.getElementById('welcome');
      if (modal?.checkVisibility()) document.getElementById('home-roam')?.click();
      return !modal?.checkVisibility() && !document.getElementById('gate')?.checkVisibility();
    }, null, { polling: 1000 });
    console.error(year, 'entered');
    await page.evaluate(async year => {
      const a = window.__chicago4d;
      a.navigator?.dock?.();
      if (year === 1871) {
        await a.timeOfDay.set('09:15', { date: '1871-07-15' });
        a.walker.teleport({ local_e: 377.9, local_n: -122.6, yaw_deg: 90, pitch_deg: 0 });
      }
    }, year);
    await page.waitForTimeout(6000);
    if (year === 1871) await page.waitForFunction(() => {
      const c = window.__chicago4d.crowd.census();
      return c.bodiesReady > 0 && !c.waiting && c.walkersNow > 0;
    });
    console.error(year, 'walking');
    // Observe the same walker on either side of the shared body / individual
    // rig boundary. Ignore route ends, doorways and genuine departures.
    await page.evaluate(() => {
      const a = window.__chicago4d, last = new Map();
      const rigs = a.crowd?.group.getObjectByName('crowd-walkers');
      const stats = window.walkStats = { frames: [], changes: 0, gaps: 0, closeCards: 0, peakStep: 0, peakRigs: 0 };
      let previous, frame = 0, drawn;
      function tick(now) {
        requestAnimationFrame(tick);
        if (drawn === a.renderer.info.render.frame) return;
        drawn = a.renderer.info.render.frame;
        if (previous != null) stats.frames.push(now - previous);
        previous = now; frame++;
        if (!rigs) return;
        const eye = a.camera.position;
        function track(key, e, n, rig) {
          if (Math.hypot(e - eye.x, n + eye.z) > 28) return;
          const prior = last.get(key);
          if (prior && prior.rig !== rig && frame - prior.frame < 16 && Math.hypot(e - prior.e, n - prior.n) < 2) {
            stats.changes++;
            if (frame > prior.frame + 1) stats.gaps++;
          }
          last.set(key, { frame, e, n, rig });
        }
        for (const node of rigs.children) {
          const actor = node.children.find(o => o.userData.actor)?.userData.actor;
          if (node.visible && actor?.body && !actor.disposed)
            track(node.userData.instanceId.replace(/^(walker|stander):/, ''), actor.e, actor.n, true);
        }
        for (const p of a.crowd.sample(300)) {
          if (p.fade !== 1 || p.gone || p.going || p.built || p.handing || p.walker === 'shown' || p.wm + p.wf <= 0) continue;
          track(p.key, p.e, p.n, false);
          if (p.wf > 0.5 && p.d < 28) stats.closeCards++;
        }
        if (frame % 8 === 1) stats.peakStep = Math.max(stats.peakStep, a.crowd.census().detailStep ?? 0);
        stats.peakRigs = Math.max(stats.peakRigs, rigs.children.length);
      }
      requestAnimationFrame(tick);
    });
    const position = () => page.evaluate(() => {
      const { e, n } = window.__chicago4d.walker.state;
      return [e, n];
    });
    const route = [await position()];
    for (const yaw of [90, 270, 90, 270]) {
      await page.evaluate(yaw => {
        const w = window.__chicago4d.walker;
        w.teleport({ local_e: w.state.e, local_n: w.state.n, yaw_deg: yaw, pitch_deg: 0 });
      }, yaw);
      await page.waitForTimeout(900);
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(2200);
      await page.keyboard.up('KeyW');
      route.push(await position());
    }
    const { frames, ...stats } = await page.evaluate(() => {
      const a = window.__chicago4d, gl = a.renderer.getContext();
      return { ...window.walkStats, detail: a.detail, scale: a.governor?.scale,
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], population: a.crowd?.census().outdoors ?? 0 };
    });
    frames.sort((a, b) => a - b);
    console.log(JSON.stringify({ build: build.version ?? build.sha, year, phone, ultra, route, ...stats, frames: frames.length,
      medianMs: frames[Math.floor(frames.length / 2)], p95Ms: frames[Math.floor(frames.length * 0.95)], errors }));
    if (!frames.length || errors.length || stats.gaps || (year === 1871 && !stats.peakRigs)
      || route.every(([e, n]) => Math.hypot(e - route[0][0], n - route[0][1]) < 1)) process.exitCode = 1;
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
