// SPDX-License-Identifier: GPL-3.0-or-later
// T-4317 (People H32): the far card of a maid who set her market basket down, drawn. The real crowd
// layer (crowd.js createCrowd) on a real WebGL renderer, the real 1904 errand body and people
// tables: a maid (basket set down) and a carrier (basket kept) side by side past the middle tier's
// far edge, so both are cards, seen through a telephoto lens so the 32 x 64 picture is readable.
//
//   node tools/qa_crowd_card_basket.mjs [--root <a 4d checkout>] [--phone] [--out file.png]
//
// --root serves another checkout's renderer (a dev worktree, for the before picture).
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const root = path.resolve(arg('--root', path.join(import.meta.dirname, '..')));
const phone = process.argv.includes('--phone');
const out = path.resolve(arg('--out', `crowd-card-basket-${phone ? 'phone' : 'desktop'}.png`));
const { chromium } = createRequire(import.meta.url)('playwright');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };

const page = `<!doctype html><html><head><style>html,body{margin:0;background:#000;overflow:hidden}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script>
</head><body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createCrowd } from '/renderers/web/js/crowd.js';
import { parseVariationKit } from '/renderers/web/js/human-variation.js';
const H = '/assets/humans/web/';
const ASSET = 'nelson_christine_1904_errand';
try {
  const json = async (n) => (await fetch(H + n)).json();
  const persons = { ...(await json('hm08_variation_persons_1871.json')).persons, ...(await json('hm08_variation_persons.json')).persons };
  const kit = parseVariationKit(await json('hm08_variation_kit.json'), await (await fetch(H + 'hm08_variation_kit.bin')).arrayBuffer());
  const maid = Object.keys(persons).filter((k) => (persons[k].dress?.hide ?? []).includes('market_basket')).sort()[0];
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(H + ASSET + '.lod3.glb');
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9bccb);
  scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x6b5b45, 1.6));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2); sun.position.set(-30, 60, 40); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x8a8170 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const problems = [];
  const humans = { shown: true, actors: [], season: 'summer',
    assets: { async acquire() { return gltf; }, release() {}, async variation() { return { kit, persons }; } } };
  const layer = createCrowd({ humans, problems, renderer, tier: 'full', scene: '1904', assetIds: [ASSET] });
  scene.add(layer.group);
  const D = 140;
  // Two people standing D m out, side by side, facing a quarter-turn from the eye (the basket's side).
  const list = [
    { person: 'qa:maid', asset_id: ASSET, dress_of: maid, path: [[-0.7, D], [-0.7, D + 0.001]], minute: 1, pace: 0, d: D, far: true, heading: 270 },
    { person: 'qa:carrier', asset_id: ASSET, path: [[0.7, D], [0.7, D + 0.001]], minute: 1, pace: 0, d: D, far: true, heading: 270 },
  ];
  layer.addSource({ outdoors: () => list });
  // About 3.2 m across at D on any screen (a phone's narrow one too): the eye at the origin,
  // looking north (world -z) at the pair.
  const aspect = innerWidth / innerHeight;
  const camera = new THREE.PerspectiveCamera(1.1 * Math.max(1, 1.6 / aspect), aspect, 1, 3000);
  camera.position.set(0, 1.0, 0);
  camera.lookAt(0, 0.95, -D); camera.updateMatrixWorld();
  let cards = 0;
  for (let k = 0; k < 600 && cards < 2; k++) {
    layer.update(1 / 30, camera);
    renderer.render(scene, camera);
    cards = layer.group.getObjectByName('crowd_cards')?.geometry.instanceCount ?? 0;
    if (k % 20 === 19) await new Promise((r) => setTimeout(r, 50));
  }
  for (let k = 0; k < 40; k++) { layer.update(1 / 30, camera); renderer.render(scene, camera); }
  window.__qa = { maid, cards, problems, mid: layer.group.getObjectByName('crowd_mid')?.count ?? 0 };
} catch (e) { window.__qa = { error: String(e?.stack ?? e) }; }
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (url === '/__qa.html') { res.setHeader('Content-Type', 'text/html'); res.end(page); return; }
  try {
    const file = path.resolve(root, '.' + url);
    if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile()) throw Error();
    res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] });
try {
  const p = await browser.newPage(phone ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.error('pageerror', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await p.goto(`http://127.0.0.1:${server.address().port}/__qa.html`);
  await p.waitForFunction(() => window.__qa, null, { timeout: 300000, polling: 500 });
  const qa = await p.evaluate(() => window.__qa);
  console.log(JSON.stringify(qa));
  await p.screenshot({ path: out });
} finally { await browser.close(); server.close(); }
