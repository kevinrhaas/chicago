#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4323 (People H38) — a fixed street for the ground under the people (figure-contact.js): one of
// the town's own figures (bardwell_otis_1835, LOD3, its walk and idle) stood in sun, in a building's
// shade and under a roof from 4 m to 95 m, casting into the sun's map within 30 m as humans.js does
// and not past it; drawn by the real figure-contact.js with the layer off (before) and on (after), at
// noon, late afternoon and by a dim night key. Deterministic: no clock, no town, no crowd, so a pair
// differs only by the layer. The town's own views are tools/qa_figure_contact_h38.mjs.
//   QA_OUT=/tmp/fcx QA_DESKTOP=1 node tools/qa_figure_contact_fixture_h38.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'figure-contact-fixture-4323');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
const page = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script></head><body>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createFigureContact } from '/renderers/web/js/figure-contact.js';
const W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb8d0);
scene.fog = new THREE.FogExp2(0xb8c6d4, 0.0035);
const FILL = [0.3663, 0.7916, 1.5492];
scene.userData.chiSkyFill = FILL;
const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x6b5a44, 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2dc, 3); sun.castShadow = true;
sun.shadow.mapSize.setScalar(4096);
Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 1, far: 700 });
sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.045;
scene.add(sun, sun.target);
// The street: a packed-earth roadway between plank walks, a long brick block to its east casting
// shade across half of it, an open shed (a roof on posts) on the west.
const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#9c8a6c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = 120 + Math.random() * 60 | 0; g.fillStyle = 'rgba(' + v + ',' + (v - 14) + ',' + (v - 38) + ',0.35)'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const walk = new THREE.Mesh(new THREE.BoxGeometry(3, 0.12, 300), new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 0.9 }));
walk.position.set(-7.5, 0.06, -120); walk.receiveShadow = true; scene.add(walk);
const block = new THREE.Mesh(new THREE.BoxGeometry(14, 16, 70), new THREE.MeshStandardMaterial({ color: 0x8a4a36, roughness: 0.85 }));
block.position.set(13, 8, -55); block.castShadow = block.receiveShadow = true; scene.add(block);
const roof = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0x5c4a3a, roughness: 0.9 }));
roof.position.set(-11, 3.4, -14); roof.castShadow = roof.receiveShadow = true; scene.add(roof);
for (const [x, z] of [[-14.8, -9.2], [-7.2, -9.2], [-14.8, -18.8], [-7.2, -18.8]]) {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 0.2), new THREE.MeshStandardMaterial({ color: 0x5c4a3a }));
  post.position.set(x, 1.7, z); post.castShadow = true; scene.add(post);
}
const contact = createFigureContact();
scene.add(contact.mesh);
const camera = new THREE.PerspectiveCamera(${desktop ? 50 : 62}, W / H, 0.1, 1500);
camera.position.set(0, 1.6, 6);
// Where they stand: [x, z, clip, yaw] — in sun down the middle, in the block's shade on the east,
// under the shed on the west, at 4 to 95 m from the eye.
const SPOTS = [[1.2, 2, 'idle', 200], [-2.5, -4, 'walk', 170], [2.2, -10, 'walk', 10], [-1, -20, 'idle', 120],
  [1.5, -32, 'walk', 180], [-2, -48, 'walk', 0], [0.8, -68, 'idle', 90], [-1.2, -90, 'walk', 180],
  [5.2, -14, 'idle', 250], [5.0, -40, 'walk', 0], [5.3, -60, 'idle', 270], [-11, -13, 'idle', 60], [-7.5, -26, 'walk', 0]];
const figs = [];
const loader = new GLTFLoader();
const gltf = await loader.loadAsync('/assets/humans/bardwell_otis_1835.lod3.glb');
for (const [i, [x, z, clip, yaw]] of SPOTS.entries()) {
  const o = SkeletonUtils.clone(gltf.scene);
  const y = Math.abs(x + 7.5) < 1.5 && z > -270 ? 0.12 : 0;
  o.position.set(x, y, z); o.rotation.y = (yaw * Math.PI) / 180;
  o.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.receiveShadow = true; } });
  const mixer = new THREE.AnimationMixer(o);
  const a = mixer.clipAction(gltf.animations.find((c) => c.name === clip) ?? gltf.animations[0]);
  a.play(); mixer.setTime(0.37 * i);
  scene.add(o); figs.push({ o, mixer });
}
const MOODS = {
  noon: { elev: 58, az: 140, key: 3, hemi: 1.0, exposure: 1.0 },
  late: { elev: 24, az: 250, key: 2.6, hemi: 0.8, exposure: 1.05 },
  night: { elev: 35, az: 160, key: 0.12, hemi: 0.05, exposure: 2.6, bg: 0x101622, fog: 0x141a24 },
};
window.draw = (mood, on) => {
  const m = MOODS[mood];
  const el = (m.elev * Math.PI) / 180, az = (m.az * Math.PI) / 180;
  sun.position.set(Math.sin(az) * Math.cos(el) * 300, Math.sin(el) * 300, -Math.cos(az) * Math.cos(el) * 300 - 40);
  sun.target.position.set(0, 0, -40); sun.target.updateMatrixWorld();
  sun.intensity = m.key; hemi.intensity = m.hemi; renderer.toneMappingExposure = m.exposure;
  scene.background.set(m.bg ?? 0x9fb8d0); scene.fog.color.set(m.fog ?? 0xb8c6d4);
  scene.userData.chiSkyFill = FILL.map((v) => v * m.hemi);
  camera.lookAt(0, 0.2, -40);
  contact.enabled = on; contact.begin();
  for (const f of figs) {
    f.o.updateMatrixWorld(true);
    const d = camera.position.distanceTo(f.o.position), casts = d < 30;
    f.o.traverse((x) => { if (x.isMesh) x.castShadow = casts; });
    contact.add(f.o.position.x, f.o.position.y, f.o.position.z, 1, 1, casts);
  }
  contact.end(); contact.setLight(sun, scene.userData.chiSkyFill, true);
  renderer.render(scene, camera); renderer.render(scene, camera);
  const at = figs.map((f) => { const p = f.o.position.clone().project(camera); return [Math.round((p.x + 1) / 2 * W), Math.round((1 - p.y) / 2 * H), +camera.position.distanceTo(f.o.position).toFixed(1)]; });
  return { url: renderer.domElement.toDataURL('image/jpeg', 0.9), at, calls: renderer.info.render.calls, stats: { ...contact.stats } };
};
window.ready = true;
</script></body></html>`;
const types = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/__fixture.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(page); return; }
  const p = path.join(root, url);
  try { fs.statSync(p); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
const pg = await ctx.newPage(); pg.setDefaultTimeout(600000);
const errors = []; pg.on('pageerror', (e) => errors.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 1500)); console.log('CONSOLE', m.text().slice(0, 1500)); } });
await pg.goto(`http://127.0.0.1:${server.address().port}/__fixture.html`);
await pg.waitForFunction(() => window.ready === true, null, { timeout: 600000 });
const tag = desktop ? 'desktop' : 'phone', report = { tag, moods: {} };
for (const mood of (process.env.QA_MOODS || 'noon,late,night').split(',')) {
  for (const on of [false, true]) {
    const r = await pg.evaluate(([m, o]) => window.draw(m, o), [mood, on]);
    fs.writeFileSync(path.join(out, `fixture-${tag}-${mood}-${on ? 'after' : 'before'}.jpg`), Buffer.from(r.url.split(',')[1], 'base64'));
    report.moods[`${mood}-${on ? 'after' : 'before'}`] = { calls: r.calls, stats: r.stats, at: r.at };
  }
  console.log(mood, JSON.stringify(report.moods[`${mood}-after`].stats), 'calls', report.moods[`${mood}-before`].calls, '->', report.moods[`${mood}-after`].calls);
}
report.errors = errors;
fs.writeFileSync(path.join(out, `fixture-${tag}.json`), JSON.stringify(report, null, 1));
console.log(errors.length ? `ERRORS ${errors.length}\n${errors.slice(0, 3).join('\n')}` : 'no page errors');
await browser.close(); server.close();
process.exit(errors.length ? 1 : 0);
