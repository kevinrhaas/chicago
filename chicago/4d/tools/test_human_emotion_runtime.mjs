#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3902: exercise the actual HumanActor, its queued preparation, and its layer's pool.
// C4D_EMOTION_ROOT may point a sparse test worktree at the integration tree under review.
import { createServer } from 'node:http';
import { execSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.C4D_EMOTION_ROOT ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,">
<script type="importmap">{"imports":{"three":"../renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"../renderers/web/vendor/three-0.185.1/addons/"}}</script></head><body>
<script type="module">
import * as THREE from 'three';
import { createHumanLayer, pendingBuilds } from '../renderers/web/js/humans.js';
const results = [], check = (name, ok, got = null) => results.push({ name, ok: !!ok, got });
const run = window.__emotionCheck = { ready: false, results };
let renderer, layer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setSize(390, 480); document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 390 / 480, .1, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2));
  camera.position.set(3, 1.4, 0); camera.lookAt(0, 1, 0); camera.updateMatrixWorld(true);
  let prepares = 0;
  layer = createHumanLayer({ assetBase: new URL('../assets/', location.href), tier: 'full',
    maxTextureSize: renderer.capabilities.maxTextureSize,
    prepare: async next => { prepares++; await renderer.compileAsync(next, camera, scene); } });
  scene.add(layer.group);
  const instance = { id: 'hi_emotion_runtime_otis', person_id: 'rc_bardwell_otis', contract_version: 1, scene: '1835',
    appearance: { asset_id: 'bardwell_otis_1835' }, placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' },
    animation: { clip: 'idle', loop: true, phase: 0 }, behaviour: { state: 'standing' },
    interaction: { selectable: false, radius_m: 0, opens: 'none' }, lod: { policy: 'fixed', fixed: 0 }, display: 'shown', review_required: false,
    provenance: { grade: 'reconstructed', basis: 'T-3902 unpublished runtime test', liberty: null } };
  const actor = layer.add(instance);
  run.actor = actor; run.layer = layer;
  const update = (dt = 1 / 30) => layer.update(dt, camera, null, dt);
  const tick = (seconds, dt = 1 / 30) => { for (let t = 0; t < seconds - 1e-9; t += dt) update(Math.min(dt, seconds - t)); };
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const until = async (test, label) => {
    const start = performance.now();
    while (!test()) { if (performance.now() - start > 20000) throw new Error('Timeout: ' + label + ' ' + JSON.stringify(actor.emotion.snapshot())); update(0); await frame(); }
  };
  const admitted = async () => { update(); await until(() => actor.emotion.admitted || !!actor.emotion.snapshot().error, 'expression admission'); check('expression preparation succeeds', !actor.emotion.snapshot().error, actor.emotion.snapshot().error); };
  const meshes = () => { let n = 0; actor.root.traverse(o => { if (o.isMesh) n++; }); return n; };
  const faceState = () => actor.body.faces.map(m => ({ weights: [...m.morphTargetInfluences], jaw: m.skeleton.bones.find(b => b.name === 'jaw')?.quaternion.toArray() }));
  const wrappers = body => body.meshes.filter(m => m.geometry.userData.chiExpressionOwned).length;
  const noReservations = () => layer.expressionStats.heads === 0 && layer.expressionStats.bytes === 0;
  const drawCalls = () => { renderer.render(scene, camera); return renderer.info.render.calls; };
  update(); await until(() => !!actor.body && !actor.pending, 'initial actor');
  tick(.2);
  check('actual HumanActor loads its real LOD0 face', actor.lod === 0 && actor.body.faces.length > 0 && actor.emotion.bound, { lod: actor.lod, faces: actor.body.faces.length });
  check('neutral face reserves no expression geometry', noReservations(), layer.expressionStats);
  const count = meshes(), calls = drawCalls(), programs = prepares;
  check('setEmotion accepts a named expression', actor.setEmotion('smile', { intensity: .6, transition_s: .25 }));
  check('setEmotion refuses an unknown expression', !actor.setEmotion('unknown'));
  await admitted(); tick(.8);
  let state = actor.emotion.snapshot();
  check('queued expression reaches the actual skin', state.admitted && state.manual && state.weights.some(w => Math.abs(w) > .1) && wrappers(actor.body) > 0, state);
  check('new expression shaders are prepared', prepares > programs, { before: programs, after: prepares });
  check('expression creates no extra body or mesh draws', meshes() === count && drawCalls() === calls, { meshes: meshes(), beforeMeshes: count, calls: drawCalls(), beforeCalls: calls });
  check('Full uses the shared byte cap', layer.expressionStats.heads === 1 && layer.expressionStats.bytes > 0 && layer.expressionStats.bytes <= 32 * 1024 ** 2, layer.expressionStats);

  const held = JSON.stringify(faceState()), heldExpression = JSON.stringify(actor.emotion.snapshot());
  for (let i = 0; i < 12; i++) update(0);
  check('zero-dt HumanActor updates hold face and jaw', held === JSON.stringify(faceState()) && heldExpression === JSON.stringify(actor.emotion.snapshot()));
  const blink = Object.getOwnPropertyDescriptor(actor.life, 'blink');
  Object.defineProperty(actor.life, 'blink', { configurable: true, get: () => 1 });
  update(0);
  const lidWeights = Object.fromEntries(['eyeBlinkLeft', 'eyeBlinkRight'].map(name => [name,
    actor.body.faces.filter(m => m.morphTargetDictionary[name] !== undefined).map(m => m.morphTargetInfluences[m.morphTargetDictionary[name]])]));
  check('a full natural blink closes both expressive lids', Object.values(lidWeights).every(weights => weights.length && weights.every(w => w === 1)), lidWeights);
  Object.defineProperty(actor.life, 'blink', blink);

  actor.setEmotion('neutral', { transition_s: 0 }); tick(3);
  let nods = 0; const nod = actor.life.nod;
  actor.life.nod = function() { nods++; return nod.call(this); };
  actor.actions.greet(); update();
  state = actor.emotion.snapshot();
  check('real greeting requests a nod and a subtle smile', nods === 1 && state.expression === 'smile' && state.intensity === .28 && !state.manual, { nods, expression: state });
  actor.life.nod = nod;
  await admitted(); tick(.7);
  check('greeting smile reaches the real face', actor.emotion.snapshot().weights.some(w => w > .05), actor.emotion.snapshot());

  actor.setEmotion('sad', { intensity: .7, transition_s: .2 }); tick(.6);
  const old = actor.body;
  instance.lod.fixed = 1; await actor.setLod(1);
  check('LOD rebind releases old expression wrappers first', actor.body !== old && wrappers(old) === 0 && noReservations(), { oldWrappers: wrappers(old), pool: layer.expressionStats });
  check('LOD rebind retains the requested emotion', actor.emotion.snapshot().expression === 'sad' && actor.emotion.snapshot().manual);
  await admitted(); tick(.4);
  check('LOD rebind reserves one new face', layer.expressionStats.heads === 1 && actor.lod === 1, layer.expressionStats);

  layer.setShown(false);
  check('hiding the layer releases its reservations immediately', noReservations() && !actor.emotion.admitted, layer.expressionStats);
  tick(.2); check('hidden updates do not reacquire geometry', noReservations(), layer.expressionStats);
  layer.setShown(true); await admitted(); tick(.3);
  camera.position.set(0, 1.4, 90); camera.updateMatrixWorld(true); update();
  check('far actor releases expression geometry', noReservations() && !actor.emotion.admitted, layer.expressionStats);
  camera.position.set(3, 1.4, 0); camera.updateMatrixWorld(true); await admitted(); tick(.3);

  // A standing depiction transferred to a vehicle is no longer updated by this layer.
  const restore = layer.withhold(actor.personId);
  check('withholding the standing depiction releases its reservation', noReservations() && !actor.emotion.admitted, layer.expressionStats);
  restore(); await admitted(); tick(.3);
  const hidden = layer.hideAtEye(actor.root.position.clone().add(new THREE.Vector3(0, 1, 0)));
  check('eye-intersection hide releases its reservation', hidden === 1 && noReservations(), { hidden, pool: layer.expressionStats });
  await admitted(); tick(.3);

  layer.setTier('balanced');
  check('Balanced configures the shared 16 MiB cap', layer.expressionStats.max_bytes === 16 * 1024 ** 2 && layer.expressionStats.bytes <= 16 * 1024 ** 2, layer.expressionStats);
  layer.setTier('light');
  check('Light releases and disables all expressive geometry', noReservations() && layer.expressionStats.max_heads === 0 && layer.expressionStats.max_bytes === 0 && wrappers(actor.body) === 0, layer.expressionStats);
  actor.setEmotion('surprise'); tick(.1);
  check('near expressions cannot allocate on Light', noReservations(), layer.expressionStats);
  layer.setTier('full'); instance.lod.fixed = 1; await actor.setLod(1); await admitted(); tick(.3);
  actor.setIndoors(true); update();
  check('indoor actor releases expression geometry', noReservations(), layer.expressionStats);
  actor.setIndoors(false); await admitted(); tick(.3);

  actor.emotion.release(); update();
  check('actor uses the normal build queue for preparation', actor.emotion.snapshot().preparing && pendingBuilds() > 0, { expression: actor.emotion.snapshot(), pending: pendingBuilds() });
  layer.remove(actor.id);
  await until(() => pendingBuilds() === 0, 'cancelled expression build');
  check('dispose during preparation cancels the admission', actor.disposed && noReservations(), layer.expressionStats);
  layer.dispose();
  check('layer disposal leaves zero expression bytes', noReservations(), layer.expressionStats);
} catch (error) {
  run.error = error.stack ?? String(error);
} finally {
  layer?.dispose(); renderer?.dispose(); run.ready = true;
}
</script></body></html>`;

const server = createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pathname === '/tools/human_emotion_runtime.html') return res.writeHead(200, { 'content-type': 'text/html' }).end(html);
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + '/')) return res.writeHead(403).end();
  try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
let failed = 0;
try {
  let playwright;
  try { playwright = await import('playwright'); }
  catch { const modules = (process.env.NODE_PATH || execSync('npm root -g', { encoding: 'utf8' })).trim().split(path.delimiter)[0]; playwright = await import(path.join(modules, 'playwright', 'index.js')); }
  const { chromium } = playwright.default ?? playwright;
  browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 480 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('http://127.0.0.1:' + server.address().port + '/tools/human_emotion_runtime.html');
  await page.waitForFunction(() => window.__emotionCheck?.ready, null, { timeout: 180000 });
  const run = await page.evaluate(() => ({ results: window.__emotionCheck.results, error: window.__emotionCheck.error }));
  for (const result of run.results) { if (!result.ok) failed++; console.log((result.ok ? 'ok ' : 'FAIL ') + result.name + (result.ok ? '' : ': ' + JSON.stringify(result.got))); }
  for (const error of [...errors, ...(run.error ? [run.error] : [])]) { failed++; console.log('FAIL ' + error); }
  if (run.results.length < 20) { failed++; console.log('FAIL too few runtime checks completed: ' + run.results.length); }
} finally {
  await browser?.close();
  server.close();
}
console.log(failed ? 'human emotion runtime: ' + failed + ' finding(s)' : 'human emotion runtime: PASS');
process.exitCode = failed ? 1 : 0;
