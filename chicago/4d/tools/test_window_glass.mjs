// SPDX-License-Identifier: GPL-3.0-or-later
// T-4715. Isolate the 1871 detail parts shader on a fixed test storefront.
// WINDOW_OUT saves pairs. WINDOW_BEFORE may point to an earlier city-weather-1871.js.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { paintAtlas, encodePng, PROJ_BACK } from '../interiors/lib/fake-rooms.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const web = new URL('../renderers/web/', import.meta.url);
const json = async path => JSON.parse(await readFile(new URL('../interiors/' + path, import.meta.url)));
const a = paintAtlas(await json('library/rooms-1871.json'), await json('light/lamps.json'));
const image = encodePng(a.width, a.height, a.rgba, deflateSync);
const out = process.env.WINDOW_OUT;
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', route => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname !== 'localhost') return route.abort();
    if (pathname === '/') return route.fulfill({ contentType:'text/html', body:
      '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>' });
    // Wall photography is unused on glass. Supply a single neutral texel for that shared loader.
    if (pathname.endsWith("/surfaces_strip.jpg")) return route.fulfill({ contentType:"image/png",
      body:Buffer.from(encodePng(1,1,new Uint8Array([128,128,128,255]),deflateSync)) });
    if (pathname === '/rooms.png') return route.fulfill({ body:Buffer.from(image), contentType:'image/png' });
    if (pathname === '/js/old.js' && process.env.WINDOW_BEFORE)
      return route.fulfill({ path:process.env.WINDOW_BEFORE, contentType:'text/javascript' });
    const file = new URL('.' + pathname, web);
    if (!file.href.startsWith(web.href)) return route.abort();
    return route.fulfill({ path:fileURLToPath(file) });
  });
  await page.goto('http://localhost/');
  await page.evaluate(async ({ grid, lamp, compare }) => {
    const T = await import('three');
    const current = await import('/js/city-weather-1871.js');
    const previous = compare ? await import('/js/old.js') : current;
    const { FR, paneBlue, LAMP_K } = await import('/js/fake-rooms-1871.js');
    const { showGreen } = await import('/js/shop-windows-1871.js');
    const { createConfidenceView } = await import('/js/confidence.js');
    const confidence = createConfidenceView();
    const atlas = await new T.TextureLoader().loadAsync('/rooms.png');
    atlas.colorSpace = T.SRGBColorSpace;
    FR.uFrAtlas.value = atlas;
    FR.uFrGrid.value.set(...grid);
    FR.uFrLamp.value.setRGB(...lamp).multiplyScalar(LAMP_K);
    FR.uFrOn.value = 1;
    const renderer = new T.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });
    renderer.setSize(1120, 700);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1.6, 0.1, 80);
    const fill = new T.HemisphereLight(0xfff7ef, 0xaab7d1);
    const sun = new T.DirectionalLight(0xffe5bf);
    sun.position.set(-3, 5, -6);
    scene.add(fill, sun);
    // The first parts cell is dark shop glass. The renderer reads show
    // and room kinds from the same vertex colours as the town's fronts.
    const map = new T.DataTexture(new Uint8Array([5, 8, 11, 255]), 1, 1);
    map.needsUpdate = true;
    const materials = ['before', 'off', 'after'].map(key => {
      globalThis.__chicago4d = { streetRealism: { windowGlass:key === 'after' } };
      const material = new T.MeshStandardMaterial({ vertexColors:true, map });
      (key === 'before' ? previous : current).weatherParts(material, { groundY:0 });
      confidence.patch(material);
      return material;
    });
    if (materials[1].customProgramCacheKey() === materials[2].customProgramCacheKey()) throw Error("Window variants share a cache key");
    const box = (color, x, y, z, w, h, d) => {
      const mesh = new T.Mesh(new T.BoxGeometry(w,h,d), new T.MeshStandardMaterial({ color }));
      mesh.position.set(x,y,z);
      scene.add(mesh);
    };
    const panes = [];
    for (let i = -7; i <= 7; i++) {
      const x = i * 2.3;
      const geo = new T.PlaneGeometry(2.16, 2.72);
      const uv = geo.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, 0.001 + uv.getX(j) * 0.248, 0.249 - uv.getY(j) * 0.248);
      const rgb = [1, showGreen([2,3,6,5,8,2,1][(i+7+3)%7], 0.37 + i * 0.031), paneBlue(0)];
      geo.setAttribute('color', new T.Float32BufferAttribute(Array(4).fill(rgb).flat(), 3));
      geo.setAttribute('_confidence', new T.Float32BufferAttribute([1,1,1,1],1));
      const pane = new T.Mesh(geo, materials[0]);
      pane.position.set(x,1.78,0);
      scene.add(pane);
      panes.push(pane);
      for (const side of [-1,1]) {
        box(0x42342b,x+side*1.11,1.78,0.03,0.09,2.95,0.12);
        box(0xb69868,x+side*1.07,1.78,0.012,0.025,2.72,0.045);
      }
      box(0x584331,x,2.52,0.03,2.16,0.045,0.06);
      box(0x664b34,x,0.2,0.01,2.3,0.4,0.15);
      box(0x372820,x,0.2,0.08,2.05,0.27,0.02);
    }
    box(0x584331,0,3.65,0.05,35,1.05,0.22);
    for (const y of [0.41,3.14,3.25]) box(0x967353,0,y,0.09,35,0.065,0.19);
    box(0x908677,0,-0.05,3,35,0.1,7);
    window.draw = (view, key) => {
      const night = view === 'dusk';
      confidence.set(view === 'confidence');
      FR.uFrGlow.value = night ? 0.63 : 0;
      FR.uFrShare.value = night ? 0.53 : 0;
      scene.background = new T.Color(night ? 0x333345 : 0xaebdce);
      fill.intensity = night ? 0.45 : 2.2;
      sun.intensity = night ? 0.44 : 2.5;
      camera.position.set(night ? -0.9 : -3.8, 1.52, night ? 1.78 : 2.84);
      camera.lookAt(night ? -4.65 : 0, night ? 1.7 : 1.6, 0);
      for (const pane of panes) pane.material = materials[key];
      renderer.render(scene,camera);
      const { calls, triangles } = renderer.info.render;
      return { png:renderer.domElement.toDataURL().split(',')[1], cost:{ calls,triangles,textures:renderer.info.memory.textures } };
    };
  }, { grid:[a.cols,a.rows,a.cell,PROJ_BACK], lamp:a.lamp.rgb, compare:!!process.env.WINDOW_BEFORE });
  // Warm both versions and the shared texture before reading renderer memory.
  for (const key of [0,1,2]) await page.evaluate(k => window.draw("day", k), key);
  for (const view of ['day', 'dusk', 'confidence']) {
    const draw = key => page.evaluate(([v,k]) => window.draw(v,k), [view,key]);
    const before = await draw(0), off = await draw(1), after = await draw(2);
    assert.deepEqual(errors, []);
    assert.ok(before.png === off.png, 'disabled matches prior material');
    assert.deepEqual(before.cost, after.cost);
    assert.equal(before.png === after.png, view === 'confidence', view);
    if (out && view !== 'confidence') {
      for (const [key, frame] of Object.entries({before,after}))
        await writeFile(out + '/' + view + '-' + key + '.png', Buffer.from(frame.png, 'base64'));
    }
    console.log(view, before.cost);
  }
  console.log('PASS T-4715. Glass, rollback, Confidence and draw cost.');
} finally {
  await browser.close();
}
