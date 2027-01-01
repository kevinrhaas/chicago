// SPDX-License-Identifier: GPL-3.0-or-later
// T-4709. Run from chicago/4d with Playwright installed.
// RIVER_OUT writes matched stills. Set RIVER_MOTION=1 as well for 6 seconds at 24 fps.
// RIVER_BEFORE can point to a prior river-water-1871.js. Otherwise compare the switch.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const web = new URL('../renderers/web/', import.meta.url);
const out = process.env.RIVER_OUT;
if (out) await mkdir(out, { recursive: true });
const terrain = await readFile(new URL('js/terrain.js', web), 'utf8');
// Use the renderer's actual material and procedural texture, isolated from the town loader.
function section(start, end) {
  const i = terrain.indexOf(start),
    j = terrain.indexOf(end, i);
  assert(i >= 0 && j > i, start);
  return terrain.slice(i, j + end.length);
}
const material = `
import * as THREE from 'three';
import { cloudSkyUniforms, WATER_CLOUD_GLSL } from './sky-clouds.js';
import { ULTRA_WATER } from './ultra.js';
import { keepDry } from './rain-wet.js';
const paintedOnce = tex => tex;
const HORIZON_HAZE = 0x88a3c0;
const WATER_NIGHT_ROUGH = {value:0};
${section('export const WORLD_POS_VERT =', '\n`;')}
${section('function rippleTexture()', '\n}')}
export ${section('function waterMaterial()', '\n}')}
`;
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/*', (route) => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname !== 'localhost') return route.abort();
    if (pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js"}}</script>',
      });
    if (pathname === '/js/material.js')
      return route.fulfill({ contentType: 'text/javascript', body: material });
    if (pathname === '/js/before.js' && process.env.RIVER_BEFORE)
      return route.fulfill({ path: process.env.RIVER_BEFORE, contentType: 'text/javascript' });
    const u = new URL('.' + pathname, web);
    return u.href.startsWith(web.href) ? route.fulfill({ path: fileURLToPath(u) }) : route.abort();
  });
  await page.goto('http://localhost/');
  await page.evaluate(async (before) => {
    const T = await import('three');
    const { waterMaterial } = await import('/js/material.js');
    const { resolveStreetRealism } = await import('/js/street-realism.js');
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(35, 1.6, 0.1, 400);
    const sun = new T.DirectionalLight();
    const fill = new T.HemisphereLight(0xcbe6ff, 0x886655, 1.1);
    const water = new T.Mesh(new T.PlaneGeometry(2400, 2400));
    water.rotation.x = -Math.PI / 2;
    scene.add(water, sun, fill);
    const confidence = { enabled: false },
      daylight = { value: 1 };
    const modules = await Promise.all([
      import('/js/river-water-1871.js'),
      import(before ? '/js/before.js' : '/js/river-water-1871.js'),
    ]);
    const variants = {};
    let normalMap;
    for (const key of ['before', 'after', 'off']) {
      window.__chicago4d = {
        streetRealism: resolveStreetRealism(new URLSearchParams(key === 'after' ? '' : 'riverGlint=0'), {
          eligible: true,
          detail: 'full',
          year: '1871',
        }),
      };
      const mat = waterMaterial();
      // All comparisons share the same texture and only change the shader.
      normalMap ??= mat.normalMap;
      mat.normalMap = normalMap;
      const river = modules[Number(key === 'before')].patchRiverWater(mat, { confidence, daylight });
      variants[key] = { mat, river };
    }
    window.waterCanvas = renderer.domElement;
    window.render = ({ key, view = 'low', t = 8, control = '', w = 1120, dt = 0 }) => {
      const { mat, river } = variants[key];
      water.material = mat;
      const x = control === 'lake' ? 4400 : 60;
      const low = view === 'low',
        el = low ? 0.29 : 0.62;
      water.position.set(x, 0, -80);
      camera.position.set(x, low ? 2.7 : 7, -80);
      camera.rotation.x = low ? -0.34 : -0.64;
      sun.position.set(low ? 0.04 : -0.11, Math.sin(el), -Math.cos(el));
      sun.color.set(low ? 0xffba75 : 0xffedcc);
      sun.intensity = low ? 2.5 : 3.1;
      fill.intensity = low ? 0.8 : 1.6;
      confidence.enabled = control === 'confidence';
      daylight.value = control === 'night' ? 0 : 1;
      river.setClouds(control !== 'light');
      // Match terrain.update's slow drift. Wind waves run on the river clock.
      normalMap.offset.set((t * 0.011) % 1, (t * 0.0068) % 1);
      river.update(dt);
      river.uniform.value = t;
      const canvas = renderer.domElement;
      if (canvas.width !== w) renderer.setSize(w, (w * 5) / 8);
      renderer.render(scene, camera);
      const { calls, triangles } = renderer.info.render;
      return {
        png: canvas.toDataURL().split(',')[1],
        cost: { calls, triangles, textures: renderer.info.memory.textures },
      };
    };
  }, !!process.env.RIVER_BEFORE);
  const draw = async (opts) => {
    const shot = await page.evaluate((opts) => window.render(opts), opts);
    assert.deepEqual(errors, []);
    return shot;
  };

  for (const view of ['low', 'high']) {
    const frame = {};
    for (const key of ['before', 'after', 'off']) {
      frame[key] = await draw({ view, key });
      if (out) await writeFile(out + '/' + view + '-' + key + '.png', Buffer.from(frame[key].png, 'base64'));
    }
    assert.ok(frame.before.png === frame.off.png, 'disabled matches original');
    assert.ok(frame.after.png !== frame.before.png, 'sunlight changes');
    assert.deepEqual(frame.after.cost, frame.before.cost);
    assert.equal(frame.after.cost.calls, 1);
    console.log(view, frame.after.cost);
  }
  for (const control of ['lake', 'light', 'night', 'confidence']) {
    const a = await draw({ control, key: 'before', w: 480 });
    const b = await draw({ control, key: 'after', w: 480 });
    assert.ok(a.png === b.png, control + ' matches');
  }
  // Hold camera, sun and exposure. How much of the bright path has moved
  // after a quarter second? Count only the previously bright pixels.
  const turnover = await page.evaluate(() => {
    const ctx = new OffscreenCanvas(480, 300).getContext('2d', { willReadFrequently: true });
    function highlights(key, t) {
      window.render({ key, t, w: 480 });
      ctx.drawImage(window.waterCanvas, 0, 0);
      return ctx.getImageData(0, 0, 480, 300).data;
    }
    const bright = (p, i) => 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] > 200;
    return ['before', 'after'].map((key) => {
      const a = highlights(key, 8),
        b = highlights(key, 8.25);
      let total = 0,
        changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (!bright(a, i)) continue;
        total++;
        if (!bright(b, i)) changed++;
      }
      return changed / total;
    });
  });
  assert.deepEqual(errors, []);
  console.log('Glint turnover over 250 ms', turnover);
  assert.ok(turnover[1] > turnover[0] + 0.12, 'daylight highlight follows moving wave facets');
  // T-4942. A fixed bright cloud in a frozen river. Compare the same
  // view on both sides of the switch, including a reversal mid-fade.
  const clouds = await page.evaluate(async () => {
    const T = await import('three');
    const u = (await import('/js/sky-clouds.js')).cloudSkyUniforms();
    const tex = new T.DataTexture(new Uint8Array([230, 222, 220, 30]), 1, 1);
    tex.needsUpdate = true;
    u.uCloudA.value = tex;
    u.uCloudOn.value = 1;
    const take = (on, dt = 0) => window.render({ key: 'off', control: on ? '' : 'light', w: 480, dt });
    const full = take(true), first = take(false);
    take(false, .2);
    const mid = take(false, .2), back = take(true);
    take(true, .2);
    const restored = take(true, .2);
    for (let i = 0; i < 6; i++) take(false, .2);
    const light = take(false);
    u.uCloudOn.value = 0;
    const clear = take(false);
    u.uCloudA.value = null;
    tex.dispose();
    return { full, first, mid, back, restored, light, clear };
  });
  assert.equal(clouds.full.png === clouds.first.png, true, 'no jump out of Full');
  assert.ok(clouds.full.png !== clouds.mid.png && clouds.mid.png !== clouds.light.png, 'intermediate reflection');
  assert.equal(clouds.mid.png === clouds.back.png, true, 'reversal starts mid-fade');
  assert.equal(clouds.full.png === clouds.restored.png, true, 'reversing restores Full');
  assert.equal(clouds.light.png === clouds.clear.png, true, 'settled Light has no cloud contribution');
  assert.deepEqual(clouds.full.cost, clouds.mid.cost);
  if (out) for (const name of ['full', 'first', 'mid', 'light']) {
    await writeFile(out + '/cloud-' + name + '.png', Buffer.from(clouds[name].png, 'base64'));
  }
  if (out && process.env.RIVER_MOTION) {
    await mkdir(out + '/animation', { recursive: true });
    for (let i = 0; i < 144; i++) {
      for (const key of ['before', 'after']) {
        const frame = await draw({ key, w: 768, t: 8 + i / 24 });
        await writeFile(
          out + '/animation/' + key + '-' + String(i).padStart(3, '0') + '.png',
          Buffer.from(frame.png, 'base64'),
        );
      }
    }
  }
  console.log('PASS T-4709. River sunlight and four fallback controls.');
} finally {
  await browser.close();
}
