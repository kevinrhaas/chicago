// Capture Crosby’s from the published tree. Usage after tools/publish.sh:
// node tools/shoot_landmark_interior_1871.mjs OUT [mobile|desktop] [parquet,box,...]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { standInNarrationIndex } from './audio_smoke_replay.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(process.env.SMOKE_ROOT || fileURLToPath(new URL('../../../site/4d/', import.meta.url))) + path.sep;
const [out, size = 'mobile', names] = process.argv.slice(2);
assert(out && ['desktop', 'mobile'].includes(size), 'supply OUT and optionally desktop or mobile');
fs.mkdirSync(out, { recursive: true });
const viewport = size === 'desktop' ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const id = 'crosbys_opera_house_1871';
// Camera and target in plan metres, then floor height and pitch.
const shots = {
  parquet: [0, 0, 0, 13, 0, 13],
  aisle: [0, -6, 0, 13, 0, -21],
  dome: [0, 0, 0, 13, 0, 64],
  circle: [0, -6.7, -12, -3, 0, -9],
  engraving: [5.8, 1, -8, 11, 0, 16],
  house_back: [0, 11, 0, -6, 0, 18],
  balcony: [0, -3, 0, 13, 5.6, -3],
  box: [10, 11, -3, 0, 5.6, -9],
  stage: [0, 14, 0, -6, 1.1, 12],
  hall: [0, -24, 0, -6, 0, 2],
  gallery: [0, -11, 4, -27, 14.5, -4],
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path.resolve(root, '.' + p);
    if (!file.startsWith(root)) throw Error('outside mirror');
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    const stream = fs.createReadStream(file);
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    stream.on('error', () => res.writeHead(404).end()).pipe(res);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE, args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  // The narration host accepts the public app origin only, as in smoke_renderer.
  const origin = 'http://127.0.0.1:' + server.address().port;
  await standInNarrationIndex(page.context(), { origin });
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 300)); });
  await page.goto(origin + '/1871/?seed=4086', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { polling: 250 });
  await page.evaluate(() => {
    const a = window.__chicago4d;
    if (a.error) throw Error(a.error);
    a.renderer.setAnimationLoop(null);
    a.setAnimationHold(true);
  });
  console.log('Ready', size);
  await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d.welcome?.state));
  await page.evaluate(async id => {
    const a = window.__chicago4d, ie = a.interiorEntry;
    if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
    document.getElementById('control-help-gotit')?.click();
    const row = ie?.landmarks.find(r => r.id === id);
    if (!row) throw Error('Missing landmark ' + JSON.stringify(a.problems));
    const D = await import(new URL('../interiors/lib/door.mjs', location.href));
    const f = D.contextFrame(row.landmark), [e, n] = D.toWorld(f, 0, -row.d / 2 - 1.5);
    a.walker.teleport({ local_e: e, local_n: n, yaw_deg: Math.atan2(row.e - e, row.n - n) * 180 / Math.PI });
    const start = performance.now();
    while (!ie.entries.has(id)) {
      if (performance.now() - start > 300000) throw Error('Preparation failed ' + JSON.stringify(a.problems));
      ie.update(0.25);
      await new Promise(r => setTimeout(r, 50));
    }
    const door = ie.doors().find(d => d.building === id);
    if (!a.interactions.act(door.id, 'open').ok) throw Error('Door failed to open');
    for (let i = 0; i < 30; ++i) a.interactions.update(0.1);
    const intent = { forward: 1, strafe: 0, sprint: false, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
    for (let i = 0; i < 30; i++) a.walker.update(0.16 / a.walkBudget.speed, intent);
    const s = a.walker.state, entry = ie.entries.get(id);
    if (!D.inRoom(entry.res, entry.frame, s.e, s.n, s.groundY)) throw Error('Could not walk in');
    for (let el = a.renderer.domElement; el && el !== document.body; el = el.parentElement)
      for (const sib of el.parentElement.children) if (sib !== el) sib.style.setProperty('visibility', 'hidden', 'important');
  }, id);
  console.log('Walked in');
  // Lighting is baked a slice per frame. The render loop is held for these
  // captures, so run the slices here before metering any of the views.
  await page.waitForFunction(id => {
    const ie = window.__chicago4d.interiorEntry, light = ie.entries.get(id)?.light;
    if (!light) throw Error('Missing room lighting');
    for (let n = 0; n < 12 && (!light.draw.lit || light.job); ++n) ie.update(1 / 60);
    return light.draw.lit && !light.job;
  }, id, { polling: 20 });
  console.log('House lit');
  for (const name of names?.split(',') ?? Object.keys(shots)) {
    assert(Object.hasOwn(shots, name), name);
    const reading = await page.evaluate(async ({ id, shot: [x, z, tx, tz, floor, pitch] }) => {
      const a = window.__chicago4d, ie = a.interiorEntry, entry = ie.entries.get(id);
      const D = await import(new URL('../interiors/lib/door.mjs', location.href));
      const [e, n] = D.toWorld(entry.frame, x, z), [te, tn] = D.toWorld(entry.frame, tx, tz);
      a.walker.state.groundY = entry.frame.y + floor;
      a.walker.teleport({ local_e: e, local_n: n, yaw_deg: Math.atan2(te - e, tn - n) * 180 / Math.PI, pitch_deg: pitch });
      a.step();
      for (let i = 0; i < 35; ++i) { ie.update(0.5); await new Promise(r => setTimeout(r, 0)); }
      ie.census.drawnMax = 0;
      ie.update(0);
      a.step();
      return { rooms: entry.view.rooms.size, draws: ie.census.drawnMax, problems: a.problems.filter(p => /interior/i.test(p)) };
    }, { id, shot: shots[name] });
    console.log(name, reading);
    await page.screenshot({ path: path.join(out, name + '.png') });
    assert.deepEqual(reading.problems, []);
    assert(reading.rooms > 0 && reading.draws > 0 && reading.draws <= 60);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
