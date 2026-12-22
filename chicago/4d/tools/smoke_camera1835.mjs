#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4523, T-4541. Run from chicago/4d with the development source or published mirror.
// PW_EXECUTABLE=/usr/bin/chromium node tools/smoke_camera1835.mjs [--published] [--year ID] [--ring] [--fixture | --logic-only] [--weak] [--light] [desktop|mobile] [--out DIR]
// SMOKE_ROOT overrides the source or mirror directory. Defaults to 1835. Use --year ID and --ring to test the map shortcut.
// Report observed frame intervals, not a hardware frame-rate certification.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const year = args.includes('--year') ? args[args.indexOf('--year') + 1] : '1835';
assert(['1812','1835','1871','1893','1893_downtown','1904','1933'].includes(year));
assert(!args.includes('--fixture') || year === '1835', 'The Western Hotel fixture depicts 1835');
const visitor = 'human:visitor:' + year.split('_')[0] + ':on-foot';
const ring = args.includes('--ring');
const logic = args.includes('--logic-only');
assert(!logic || !args.includes('--fixture'), 'Choose either the rendered fixture or the full-scene logic check');
const published = args.includes('--published');
assert(!published || !args.includes('--fixture'), 'The isolated scene requires the development checkout');
const root = path.resolve(process.env.SMOKE_ROOT || fileURLToPath(new URL(published ? '../../../site/4d/' : '../', import.meta.url)));
const prefix = published ? '/4d/dev/' : '/';
const entry = published ? 'walk/index.html' : 'renderers/web/index.html';
assert(fs.existsSync(path.join(root, entry)), 'Walkthrough missing from ' + root);
const out = args.includes('--out') && args[args.indexOf('--out') + 1];
if (out) fs.mkdirSync(out, { recursive: true });
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    if (!url.startsWith(prefix)) throw Error();
    let file = path.resolve(root, url.slice(prefix.length));
    if (!file.startsWith(root + path.sep)) throw Error();
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    const size = fs.statSync(file).size;
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream', 'Content-Length': size });
    if (req.method === 'HEAD') res.end();
    else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port + prefix + entry + '?year=' + year + '&seed=4523&look=drag';
const query = args.includes('--weak') ? '&device=weak' : '';
const screens = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const only = args.find(x => x in screens);

async function sample(page) {
  return page.evaluate(async () => {
    const a = window.__chicago4d, times = [], draws = [];
    let lastFrame = -1;
    for (let i = 0; i < 80 && times.length < 10; i++) {
      await new Promise(requestAnimationFrame);
      const frame = a.renderer.info.render.frame;
      if (frame === lastFrame) continue;
      lastFrame = frame;
      times.push(performance.now());
      draws.push(a.stats().drawCalls);
    }
    if (times.length < 4) throw Error('Too few rendered frames');
    const gaps = times.slice(2).map((t, i) => t - times[i + 1]).sort((a, b) => a - b);
    const { geometries, textures, programs, triangles, rendererCalls } = a.stats();
    const gl = a.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    return { detail: a.detail, gpu: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], samples: gaps.length,
      medianMs: gaps[Math.floor(gaps.length / 2)], maxMs: gaps.at(-1),
      drawCalls: draws.sort((a, b) => a - b)[Math.floor(draws.length / 2)], rendererCalls,
      triangles, geometries, textures, programs, jsHeapBytes: performance.memory?.usedJSHeapSize ?? null };
  });
}

async function verify(device) {
  const mobile = device === 'mobile', viewport = screens[device];
  const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
    args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  const report = { year, ring, device, viewport, published, logicOnly: logic, views: [], errors: [] };
  try {
    const page = await browser.newPage({ viewport, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1, reducedMotion: 'reduce' });
    page.setDefaultTimeout(180000);
    if (args.includes('--light')) await page.addInitScript(() => {
      localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'light', quality: 1 }));
    });
    // For software-only hosts, isolate the town's real menu and frame loop from
    // GPU throughput. Never use this path for timings or screenshot evidence.
    if (logic) await page.addInitScript(() => {
      const proto = WebGL2RenderingContext.prototype;
      const getExtension = proto.getExtension;
      proto.getExtension = function (name) {
        return name.toLowerCase() === 'webgl_multi_draw' ? null : getExtension.call(this, name);
      };
      for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
        proto[method] = () => {};
      }
    });
    page.on('pageerror', e => report.errors.push(e.message));
    page.on('console', m => { if (/Walk camera|walking visitor/.test(m.text())) console.log(device, m.text()); });
    const boot = Date.now();
    console.log(device, 'loading', url + query);
    await page.goto(url + query, { waitUntil: 'domcontentloaded' });
    const status = setInterval(async () => {
      try {
        console.log(device, 'loading', await page.evaluate(() => ({
          phase: performance.getEntriesByType('measure').at(-1)?.name,
          bytes: performance.getEntriesByType('resource').length,
          progress: document.querySelector('#gate')?.innerText?.slice(0, 130),
          problems: window.__chicago4d?.problems?.slice(-2),
        })));
      } catch { /* the browser may be closing */ }
    }, 30000);
    try {
      await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { polling: 1000, timeout: 900000 });
    } finally { clearInterval(status); }
    if (logic) await page.evaluate(() => {
      const renderer = window.__chicago4d.renderer;
      if (renderer) renderer.render = () => {};
    });
    report.bootMs = Date.now() - boot;
    console.log(device, 'boot', report.bootMs, 'ms');
    await page.evaluate(year => {
      const a = window.__chicago4d;
      if (a.error) throw Error(a.error);
      if (a.year !== year || String(a.scene.id) !== year) throw Error('Wrong scene');
      if (document.querySelector('#s-camera-1835')?.checked !== false || document.querySelector('#camera1835')) throw Error('Expected opt-in off');
      if (performance.getEntriesByType('resource').some(r => /\/camera1835[^/]*\.js/.test(r.name))) throw Error('Camera loaded before opt-in');
      if (document.getElementById('ring-camera')?.dataset.cameraMode !== 'first') throw Error('Missing default camera key');
    }, year);
    await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d.welcome?.state));
    await page.evaluate(() => {
      const a = window.__chicago4d;
      if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
    });
    await page.waitForFunction(() => document.getElementById('gate').hidden);
    report.baseline = await page.evaluate(year => {
      const a = window.__chicago4d;
      document.exitPointerLock?.();
      document.getElementById('control-help-gotit')?.click();
      a.hud.setPanel(false);
      a.navigator?.dock();
      document.activeElement?.blur?.();
      a.setFly(false);
      // The west prairie station in smoke_renderer.mjs gives all six views room.
      a.walker.teleport(year === '1835' ? { local_e: -250, local_n: -150, yaw_deg: 90, pitch_deg: 0 } : { ...a.scene.spawn, pitch_deg: 0 });
      a.step();
      return { position: a.camera.position.toArray(), fov: a.camera.fov, e: a.walker.state.e, n: a.walker.state.n };
    }, year);
    report.off = logic ? { drawSuppressed: true } : await sample(page);
    console.log(device, 'off', report.off);
    const started = Date.now();
    const key = page.locator('#ring-camera');
    const cycle = () => mobile ? key.tap({ timeout: 30000 }) : key.click({ timeout: 30000 });
    if (ring) {
      for (const mode of ['shoulder', 'close', 'follow']) {
        await cycle();
        await page.waitForFunction(mode => document.querySelector('#ring-camera')?.dataset.cameraMode === mode, mode,
          { timeout: 30000 });
      }
    } else await page.evaluate(() => document.querySelector('#s-camera-1835').click());
    await page.waitForFunction(() => document.querySelector('#camera1835')?.hidden === false);
    await page.waitForFunction(visitor => window.__chicago4d.scene3d.getObjectByName(visitor)?.visible, visitor,
      { polling: 500, timeout: 900000 });
    report.activationMs = Date.now() - started;
    console.log(device, 'visitor ready', report.activationMs, 'ms');
    report.follow = logic ? { drawSuppressed: true } : await sample(page);
    console.log(device, 'follow', report.follow);
    const capture = async name => {
      if (!logic && out) await page.screenshot({ path: path.join(out, device + '-' + name + '.jpg'), quality: 85 });
    };
    await capture('follow');
    const bar = page.locator('#camera1835');
    if (!ring) await bar.locator('[data-open]').click();
    const select = bar.locator('[data-mode]');
    const sequence = ring ? ['follow', 'high', 'orbit', 'first', 'shoulder', 'close'] :
      ['follow', 'first', 'shoulder', 'close', 'high', 'orbit'];
    for (const mode of sequence) {
      if (!ring) await select.selectOption(mode);
      else if (mode !== 'follow') await cycle();
      assert.equal(await key.getAttribute('data-camera-mode'), mode);
      assert.equal(await select.inputValue(), mode);
      const result = await page.evaluate(visitor => {
        const a = window.__chicago4d, w = a.walker.state;
        a.step();
        const actors = a.scene3d.children.filter(o => o.name === visitor);
        return { e: w.e, n: w.n, fov: a.camera.fov, position: a.camera.position.toArray(),
          arm: Math.hypot(a.camera.position.x - w.e, a.camera.position.y - w.eyeY, a.camera.position.z + w.n),
          visible: actors.filter(x => x.visible).length, count: actors.length };
      }, visitor);
      report.views.push({ mode, ...result });
      assert.equal(result.e, report.baseline.e);
      assert.equal(result.n, report.baseline.n);
      assert.equal(result.count, 1);
      assert.equal(result.visible, mode === 'first' ? 0 : 1, mode + ' visitor visibility');
      assert(mode === 'first' ? result.arm < .01 : result.arm > .6, mode + ' camera distance');
    }
    assert.equal(new Set(report.views.map(x => x.arm.toFixed(2))).size, 6, 'Each view changes framing');
    if (ring) await bar.locator('[data-open]').click();
    await bar.locator('[data-angle="180"]').click();
    await page.evaluate(() => window.__chicago4d.step());
    await capture('front');
    await bar.locator('[data-open]').click();
    await bar.locator('[data-off]').click();
    report.restored = await page.evaluate(() => {
      const a = window.__chicago4d;
      a.step();
      return { position: a.camera.position.toArray(), fov: a.camera.fov, e: a.walker.state.e, n: a.walker.state.n };
    });
    assert.deepEqual(report.restored, report.baseline, 'Normal eye returns on disable');
    assert.equal(await key.getAttribute('data-camera-mode'), 'first');
    assert.equal(await page.evaluate(visitor => !document.querySelector('#camera1835') && !document.querySelector('#s-camera-1835').checked &&
      !window.__chicago4d.scene3d.getObjectByName(visitor), visitor), true);
    report.disabled = logic ? { drawSuppressed: true } : await sample(page);
    assert.deepEqual(report.errors, []);
    console.log(device, 'passed', JSON.stringify(report));
  } catch (e) {
    report.failure = e.message;
    console.error(device, JSON.stringify(report));
    throw e;
  } finally {
    if (logic) {
      delete report.bootMs;
      delete report.activationMs;
    }
    if (out) fs.writeFileSync(path.join(out, device + (logic ? '-logic' : '') + '.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }
}

// Draw just the visitor and Western Hotel on level ground for a framing check.
async function fixture(device) {
  const viewport = screens[device];
  const browser = await chromium.launch({
    executablePath: process.env.PW_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport, hasTouch: device === 'mobile', reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 170));
    });
    const base = new URL('/renderers/web/', url);
    await page.route('**/isolated.html', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: `<!doctype html>
      <style>body{margin:0;font:14px system-ui;--panel-solid:#fffff8;--edge:#444;--ink:#24251e;--r:6px}canvas{display:block}</style>
      <canvas id="view"></canvas><div id="hud"></div><script type="importmap">{"imports":{"three":"./vendor/three-0.185.1/three.module.js","three/addons/":"./vendor/three-0.185.1/addons/"}}</script>`,
      })
    );
    await page.goto(new URL('isolated.html', base).href);
    await page.evaluate(async () => {
      const T = await import('three');
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const { createCamera1835 } = await import('./js/camera1835.js');
      const { createWalker } = await import('./js/walker.js');
      const { createIntent } = await import('./js/controls/intent.js');
      const { normalChoice, personAsset } = await import('./js/visitor-person.js');
      const { createHumanLayer } = await import('./js/humans.js');
      const catalog = await (await fetch('../../data/humans/visitor_person.json')).json();
      const me = {
        catalog,
        choice: normalChoice({ years: { 1835: { male: { outfit: 'labourer' } } } }, catalog),
        asset(year) {
          return personAsset(this.choice, year, catalog);
        },
        onChange() {
          return () => {};
        },
      };
      const { loadMeshoptDecoder } = await import('./js/scene-loader.js');
      const loader = new GLTFLoader().setMeshoptDecoder(await loadMeshoptDecoder());
      const humans = createHumanLayer({
        assets: {
          acquire(name, lod) {
            return loader.loadAsync('../../assets/humans/web/' + name + '.lod' + lod + '.glb');
          },
          release() {},
          async variation() {
            return { persons: {} };
          },
          dispose() {},
        },
        tier: 'balanced',
        sceneId: '1835',
        heightAt: () => 0,
      });
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(60, innerWidth / innerHeight, 0.06, 150);
      const renderer = new T.WebGLRenderer({ canvas: document.querySelector('#view'), antialias: true });
      renderer.setSize(innerWidth, innerHeight);
      const sky = 0xc4def2;
      scene.background = new T.Color(sky);
      scene.fog = new T.Fog(sky, 28, 95);
      const ground = new T.Mesh(new T.PlaneGeometry(220, 220), new T.MeshLambertMaterial({ color: 0x9da272 }));
      ground.rotation.x = -Math.PI / 2;
      scene.add(ground, new T.HemisphereLight(0xfff6e7, 0xded5bb, 1.9));
      const light = new T.DirectionalLight(0xffeed3, 2);
      light.position.set(8, 14, 10);
      scene.add(light);
      const house = (await loader.loadAsync('../../assets/web/western_hotel__frame_1834.glb')).scene;
      const bounds = new T.Box3().setFromObject(house),
        mid = bounds.getCenter(new T.Vector3());
      house.position.set(2 - mid.x, -bounds.min.y, -12 - bounds.max.z);
      scene.add(house);
      const terrain = { walkHeight: () => 0, surfaceHeight: () => 0 };
      const walker = createWalker({ camera, terrain, spawn: { local_e: 0, local_n: 0 } });
      const intent = createIntent(),
        dt = 1 / 30;
      const trial = createCamera1835({
        walker,
        camera,
        scene,
        person: () => me,
        humans: () => humans,
        obstacles: { terrain },
        selected: () => null,
        pick: () => ({ hit: { distance: 15 } }),
        motionReduced: () => true,
        onDisable: () => trial.dispose(),
      });
      window.frame = (render = true) => {
        trial.before({ intent, dt, travelling: { phase: 'idle' } });
        walker.update(dt, intent);
        trial.after({ dt, carried: false, showPeople: true });
        if (render) renderer.render(scene, camera);
        const w = walker.state,
          actors = scene.children.filter((o) => o.name === 'human:visitor:1835:on-foot');
        return {
          position: camera.position.toArray(),
          arm: camera.position.distanceTo(new T.Vector3(w.e, w.eyeY, -w.n)),
          visible: actors.some((o) => o.visible),
          count: actors.length,
          draws: renderer.info.render.calls,
        };
      };
      window.frame(false);
    });
    await page.waitForFunction(() => window.frame(false).visible, null, { timeout: 60000, polling: 200 });
    const bar = page.locator('#camera1835');
    const results = [];
    const capture = async (view) => {
      if (out) await page.screenshot({ path: path.join(out, device + '-' + view + '.jpg'), quality: 90 });
    };
    for (const mode of ['follow', 'first', 'shoulder', 'close', 'high', 'orbit']) {
      await bar.locator('[data-open]').click();
      await bar.locator('[data-mode]').selectOption(mode);
      await bar.locator('[data-done]').click();
      const result = await page.evaluate(() => window.frame());
      assert.equal(result.visible, mode !== 'first');
      assert.equal(result.count, 1);
      results.push({ mode, ...result });
      await capture(mode);
    }
    assert.equal(new Set(results.map((v) => v.arm.toFixed(2))).size, 6);
    await bar.locator('[data-open]').click();
    await bar.locator('[data-angle="180"]').click();
    assert.ok((await page.evaluate(() => window.frame())).position[2] < 0);
    await capture('front');
    await bar.locator('[data-open]').click();
    await bar.locator('[data-off]').click();
    assert.equal(await bar.count(), 0);
    assert.deepEqual(errors, []);
    console.log(device, 'isolated controls and 1835 assets passed', JSON.stringify(results));
  } finally {
    await browser.close();
  }
}

try {
  for (const device of only ? [only] : Object.keys(screens)) {
    if (args.includes('--fixture')) await fixture(device);
    else await verify(device);
  }
} finally { server.close(); server.closeAllConnections(); }
