#!/usr/bin/env node
/**
 * loco_views_1871.mjs — T-4121: the 1871 engine, tender and cars on a plain stand of track, seen from the
 * angles the reference photographs of the 4-4-0 No. 119 (Golden Spike NHP) are taken from, so the model
 * can be judged against them: the side, three-quarters front and rear, the front, the cab, the motion,
 * and a train of cars. A diagnostic, not a gate. Renders the stock of renderers/web/js/train-stock-1871.js
 * (`after`) and, given `--before <file>`, the stock of an older renderers/web/js/trains-1871.js (`before`)
 * from the same eyes, at the same light.
 *
 *   node tools/loco_views_1871.mjs <out-dir> [--before <old trains-1871.js>] [--fuel coal|wood]
 *        [--viewport desktop|mobile|both] [--roll <m>]
 *
 * Writes <out-dir>/<label>-<view>-<viewport>.png. Needs Playwright's Chromium (SwiftShader is enough).
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const root = execSync('npm root -g').toString().trim();
    ns = await import(path.join(root, 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();

const FLAGS = new Set(['--before', '--fuel', '--viewport', '--roll']);
const argv = process.argv.slice(2), positional = [], flags = {};
for (let i = 0; i < argv.length; i++) { if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; } positional.push(argv[i]); }
const OUT = path.resolve(positional[0] ?? '/tmp/loco-views-1871');
const WEB = path.resolve(new URL('../renderers/web/', import.meta.url).pathname);
const BEFORE = flags['--before'] ? path.resolve(flags['--before']) : null;
const FUEL = flags['--fuel'] ?? 'coal';
const ROLL = Number(flags['--roll'] ?? 0.9);
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'desktop') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport'] ?? 'desktop'];
mkdirSync(OUT, { recursive: true });

// the eyes, in the engine's frame (x its left, y up from the rail head, z forward), the engine's middle at z 0;
// `fov` vertical degrees. The side is the reference photographs' (the fireman's, left side, a long lens).
const VIEWS = {
  side: { eye: [34, 1.9, -4.2], at: [0, 1.9, -4.2], fov: 24 },
  'three-quarter-front': { eye: [13, 3.2, 15], at: [0, 2.0, 0.5], fov: 30 },
  front: { eye: [0.8, 2.2, 22], at: [0, 2.0, 0], fov: 22 },
  'three-quarter-rear': { eye: [-11, 4.6, -19], at: [0, 1.9, -6], fov: 32 },
  cab: { eye: [3.4, 3.1, -7.2], at: [0, 2.6, -3.9], fov: 38 },
  motion: { eye: [5.2, 1.3, -0.6], at: [0, 0.9, -1.4], fov: 40 },
  train: { eye: [16, 6, 14], at: [0, 1.5, -18], fov: 34 },
};

const page = (label) => `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { weather } from '/js/weathering.js';
const label = ${JSON.stringify(label)}, FUEL = ${JSON.stringify(FUEL)}, ROLL = ${ROLL};
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(window.devicePixelRatio); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
// the sky: a gradient dome, and the same dome (a sun patch on it) as the light the metals reflect
const sky = new THREE.Scene();
{
  const g = new THREE.SphereGeometry(100, 32, 16), col = [], p = g.getAttribute('position');
  const top = new THREE.Color('#8fb0d6'), hor = new THREE.Color('#e9e1cf'), gnd = new THREE.Color('#6b5f4e'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 100; c.copy(y > 0 ? hor.clone().lerp(top, Math.pow(y, 0.6)) : hor.clone().lerp(gnd, Math.min(1, -y * 4))); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  sky.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(9, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 5) }));
  sun.position.set(55, 60, 40); sky.add(sun);
}
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(sky, 0.02).texture;
scene.background = new THREE.Color('#c9d3dc');
scene.fog = new THREE.Fog('#c9d3dc', 80, 260);
scene.add(new THREE.HemisphereLight('#dfe8f0', '#6b5f4e', 0.9));
const sun = new THREE.DirectionalLight('#fff4e0', 2.6);
sun.position.set(30, 40, 22); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 }); sun.shadow.bias = -0.0004;
scene.add(sun);
// the stand: ground, ballast, ties and rails
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: '#8a8064', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.36; ground.receiveShadow = true; scene.add(ground);
const ballast = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 200), new THREE.MeshStandardMaterial({ color: '#6c655b', roughness: 1 }));
ballast.position.set(0, -0.28, -40); ballast.receiveShadow = true; scene.add(ballast);
const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.15, 0.2), new THREE.MeshStandardMaterial({ color: '#4a3d30', roughness: 0.95 }), 260);
for (let i = 0; i < 260; i++) ties.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, -0.13, 55 - i * 0.75));
ties.receiveShadow = true; scene.add(ties);
for (const s of [-1, 1]) {
  const r = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.12, 200), new THREE.MeshStandardMaterial({ color: '#4a4440', roughness: 0.4, metalness: 0.6 }));
  r.position.set(s * 0.7175, -0.06, -40); r.castShadow = r.receiveShadow = true; scene.add(r);
}

const IC = { loco: '#3b4a2c', coach: '#43502f', freight: '#6b3524' };
const one = (geometry, material, matrix, color) => {
  const m = new THREE.InstancedMesh(geometry, material, 1);
  m.setMatrixAt(0, matrix); m.setColorAt(0, new THREE.Color(color ?? '#ffffff'));
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m;
};
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RX = (a) => new THREE.Matrix4().makeRotationX(a);
const RY = (a) => new THREE.Matrix4().makeRotationY(a);
const S = (x, y, z) => new THREE.Matrix4().makeScale(x, y, z);

if (label === 'after') {
  const K = await import('/js/train-stock-1871.js');
  const mat = K.stockMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 }));
  weather(mat, 'rolling');
  const L = K.LOCO.length, Tl = 6.8;
  const zTender = -(L / 2 + Tl / 2), zCoach = zTender - Tl / 2 - 16.4 / 2, zBox = zCoach - 16.4 / 2 - 9.6 / 2, zFlat = zBox - 9.6;
  const loco = K.locoGeometry({ fuel: FUEL, round: K.ROUND.near });
  one(loco, mat, T(0, 0, 0), IC.loco);
  const tender = K.tenderGeometry({ fuel: FUEL, round: K.ROUND.near });
  one(tender, mat, T(0, 0, zTender), IC.loco);
  const coach = K.coachGeometry({ length: 16.4, round: K.ROUND.near }), box = K.boxGeometry({ round: K.ROUND.near }), flat = K.flatGeometry('lumber', { round: K.ROUND.near });
  one(coach, mat, T(0, 0, zCoach), IC.coach); one(box, mat, T(0, 0, zBox), IC.freight); one(flat, mat, T(0, 0, zFlat), IC.freight);
  const ws = K.wheelsetGeometry();
  for (const [g, z0] of [[loco, 0], [tender, zTender], [coach, zCoach], [box, zBox], [flat, zFlat]]) {
    g.userData.axles.forEach((z, i) => { const r = g.userData.axleR[i]; one(ws, mat, T(0, r, z0 + z).multiply(S(1, r / 0.42, r / 0.42)).multiply(RX(ROLL / r))); });
  }
  const mo = K.locoMotion(ROLL), drv = K.driverGeometry(), side = K.sideRodGeometry(), main = K.mainRodGeometry(), xh = K.crossheadGeometry();
  for (const o of mo.sides) {
    const s = o.s, xw = s * (K.GAUGE_HALF + 0.03);
    for (const z of K.DRIVERS_Z) { const m = T(xw, K.DRIVER_R, z); if (s < 0) m.multiply(RY(Math.PI)); m.multiply(RX(s > 0 ? o.a : -o.a)); one(drv, mat, m); }
    one(side, mat, T(s * K.LOCO.sideX, o.pinY, o.pinZR));
    one(main, mat, T(s * K.LOCO.mainX, K.LOCO.cylY, o.zc).multiply(RX(-o.tilt)));
    one(xh, mat, T(s * K.LOCO.cylX, K.LOCO.cylY, o.zc));
  }
} else {
  const B = await import('/js/trains-1871.before.js');
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\\nattribute float aLivery;')
      .replace('#include <color_vertex>', THREE.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;', 'vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aLivery);'));
  };
  mat.customProgramCacheKey = () => 'trains1871-livery';
  weather(mat, 'rolling');
  const L = 10.6, Tl = 7.2;
  const zTender = -(L / 2 + Tl / 2), zCoach = zTender - Tl / 2 - 16.4 / 2, zBox = zCoach - 16.4 / 2 - 9.6 / 2, zFlat = zBox - 9.6;
  const loco = B.locoGeometry(), tender = B.tenderGeometry(), coach = B.coachGeometry({ length: 16.4 }), box = B.boxGeometry(), flat = B.flatGeometry('lumber');
  one(loco, mat, T(0, 0, 0), IC.loco); one(tender, mat, T(0, 0, zTender), IC.loco);
  one(coach, mat, T(0, 0, zCoach), IC.coach); one(box, mat, T(0, 0, zBox), IC.freight); one(flat, mat, T(0, 0, zFlat), IC.freight);
  const ws = B.wheelsetGeometry();
  for (const [g, z0] of [[loco, 0], [tender, zTender], [coach, zCoach], [box, zBox], [flat, zFlat]]) for (const z of g.userData.axles ?? []) one(ws, mat, T(0, 0.42, z0 + z).multiply(RX(ROLL / 0.42)));
  const drv = B.driverGeometry();
  for (const z of B.DRIVERS_Z) for (const s of [-1, 1]) one(drv, mat, T(s * (0.7175 + 0.03), 0.76, z).multiply(RX(ROLL / 0.76 + (s > 0 ? 0 : Math.PI / 2))));
}

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 800);
window.shoot = (v) => {
  camera.fov = v.fov * (innerWidth < innerHeight ? 1.9 : 1); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  camera.position.set(...v.eye); camera.lookAt(...v.at);
  renderer.render(scene, camera);
  return true;
};
window.ready = true;
</script></body></html>`;

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    if (u.startsWith('/__views/')) { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page(u.slice(9))); return; }
    const file = u === '/js/trains-1871.before.js' && BEFORE ? BEFORE : path.join(WEB, path.normalize(u).replace(/^([/\\])+/, ''));
    if (!file.startsWith(WEB) && file !== BEFORE) throw new Error('outside');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const written = [];
for (const label of BEFORE ? ['before', 'after'] : ['after']) {
  for (const vp of WANT_VP) {
    const ctx = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: 2 });
    const pg = await ctx.newPage();
    const errors = [];
    pg.on('pageerror', e => errors.push(e.message));
    await pg.goto(`${base}/__views/${label}`);
    await pg.waitForFunction(() => window.ready === true || false, null, { timeout: 120000 }).catch(() => {});
    if (errors.length) { console.error(`${label} ${vp}: ${errors.join('; ')}`); process.exitCode = 1; await ctx.close(); continue; }
    for (const [name, v] of Object.entries(VIEWS)) {
      await pg.evaluate(v => window.shoot(v), v);
      const file = path.join(OUT, `${label}-${name}-${vp}.png`);
      await pg.screenshot({ path: file });
      written.push(file);
    }
    await ctx.close();
  }
}
await browser.close();
server.close();
console.log(`loco_views_1871: ${written.length} views in ${OUT}`);
