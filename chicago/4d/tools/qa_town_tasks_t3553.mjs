#!/usr/bin/env node
// T-3553 — the owner, 2026-11-29: "they should actually do what they need ... giving everyone there a
// purpose". Boots the app from the source tree in QA_SCENE at QA_DATE QA_TIME, lets the town's day run,
// lists who is out and what work (human-tasks.js) each is at, and photographs up to QA_SHOTS of them
// at their work from a few metres. QA_ASK=<person id>:<activity label regex> first asks that person to
// do one of their outdoor activities (the person card's actions) and photographs them at it.
//   QA_SCENE=1812 QA_DATE=1812-08-10 QA_TIME=09:30 node tools/qa_town_tasks_t3553.mjs
//   QA_DESKTOP=1 QA_OUT=/tmp/x QA_SHOTS=6 ...
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'town-tasks-3553');
fs.mkdirSync(out, { recursive: true });
const SCENE = process.env.QA_SCENE || '1812', DATE = process.env.QA_DATE || '1812-08-10', TIME = process.env.QA_TIME || '09:30';
const SHOTS = Number(process.env.QA_SHOTS ?? 6), desktop = !!process.env.QA_DESKTOP, ASK = process.env.QA_ASK || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2',
  '.mp3': 'audio/mpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(1500000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e.stack || e)));
const tag = desktop ? 'desktop' : 'phone';
// The page's own loads (bodies, levels) finish between frames, so each frame is its own call.
// The town's frame reads the real clock (at most 0.05 s a frame), so the clock is skewed 50 ms a frame,
// and nothing is drawn while it runs: a software renderer takes seconds to draw the town.
const step = async (s) => {
  for (let t = 0; t < s; t += 1) await page.evaluate(() => {
    const a = __chicago4d;
    if (!window.__skew) { const real = performance.now.bind(performance); window.__skew = { ms: 0 }; performance.now = () => real() + window.__skew.ms; }
    const draw = a.renderer.render; a.renderer.render = () => {};
    try { for (let i = 0; i < 20; i++) { window.__skew.ms += 50; a.step(); } } finally { a.renderer.render = draw; }
  });
};
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${SCENE}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome' || window.__chicago4d?.welcome?.state === 'world', null, { polling: 1000 });
  await page.evaluate(async ({ DATE, TIME }) => {
    const a = __chicago4d;
    if (a.welcome.state !== 'world') a.welcome.enter('spawn');
    document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
    a.renderer.setAnimationLoop(null);
    a.world.setSun({ date: DATE, time: TIME });
    a.step();
  }, { DATE, TIME });
  console.log('in the world');
  const census = () => page.evaluate(() => (__chicago4d.humans?.actors ?? []).filter((x) => !x.indoors && !x.disposed)
    .map((x) => ({ id: x.id, person: x.personId, name: x.person?.name ?? null, e: +x.e.toFixed(1), n: +x.n.toFixed(1), heading: x.heading, state: x.state, task: x.task ?? null,
      doing: (x.instance?.behaviour?.day ? null : null) })));
  // Walk the visitor to someone first so residents come out about them.
  const shootAt = async (who, name) => {
    await page.evaluate(({ e, n, heading }) => {
      const a = __chicago4d, h = ((heading ?? 0) + 35) * Math.PI / 180;
      const ve = e + Math.sin(h) * 4.2, vn = n + Math.cos(h) * 4.2;
      a.setFly?.(false);
      a.walker.teleport({ local_e: ve, local_n: vn, yaw_deg: Math.atan2(e - ve, n - vn) * 180 / Math.PI, pitch_deg: -8 });
      a.step();
    }, who);
    const look = () => page.evaluate((id) => { const x = __chicago4d.humans.actors.find((q) => q.id === id); return x ? { e: x.e, n: x.n, heading: x.heading, task: x.task, state: x.state, w: x.taskState?.w ?? 0, body: !!x.body } : null; }, who.id);
    let at = null;
    for (let k = 0; k < 40; k++) { await step(1); at = await look(); if (!at || (at.body && (at.w > 0.95 || !at.task))) break; }
    for (let k = 0; k < 4 && at?.task; k++) { await step(0.5); at = await look(); }
    if (!at) return null;
    await page.evaluate(({ e, n, heading }) => {
      const a = __chicago4d, h = ((heading ?? 0) + 35) * Math.PI / 180;
      const g = (E, N) => (a.walker?.surfaceAt?.(E, N) ?? a.terrain.surfaceHeight(E, N));
      const ve = e + Math.sin(h) * 3.6, vn = n + Math.cos(h) * 3.6;
      a.walker.teleport({ local_e: ve, local_n: vn, yaw_deg: Math.atan2(e - ve, n - vn) * 180 / Math.PI, pitch_deg: -10 });
      a.step();
      a.navigator?.dock?.();
      a.camera.position.set(ve, g(ve, vn) + 1.7, -vn);
      a.camera.lookAt(e, g(e, n) + 0.7, -n);
      a.camera.updateMatrixWorld();
      a.renderer.render(a.scene3d, a.camera);
    }, at);
    await page.screenshot({ path: path.join(out, `${tag}-${SCENE}-${name}.jpg`), type: 'jpeg', quality: 84, timeout: 300000 });
    return at;
  };
  await step(20);
  let people = await census();
  if (ASK) {
    const [pid, re] = ASK.split(':');
    const target = people.find((p) => p.person === pid || p.id === pid);
    if (target) await shootAt(target, `ask-before-${pid}`);
    const r = await page.evaluate(({ pid, re }) => {
      const d = __chicago4d.days, acts = d.outdoorActivities(pid);
      const act = acts.find((x) => new RegExp(re, 'i').test(x.label));
      return { acts: acts.map((x) => x.label), chosen: act?.label ?? null, result: act ? d.request(pid, act.id) : null };
    }, { pid, re });
    console.log('ask', JSON.stringify(r));
    await step(40);
    people = await census();
    const after = people.find((p) => p.person === pid || p.id === pid);
    if (after) console.log('asked', JSON.stringify(await shootAt(after, `ask-after-${pid}`)));
  }
  await step(20);
  people = await census();
  const working = people.filter((p) => p.task);
  console.log(`out ${people.length}, at work with a task ${working.length}, standing ${people.filter((p) => p.state === 'standing').length}`);
  const tasks = {}; for (const p of working) tasks[p.task] = (tasks[p.task] ?? 0) + 1;
  console.log('tasks', JSON.stringify(tasks));
  const seen = new Set(); let k = 0;
  for (const p of working) {
    if (k >= SHOTS || seen.has(p.task)) continue;
    seen.add(p.task); k++;
    const at = await shootAt(p, `${p.task}-${p.person ?? p.id}`.replace(/[^a-z0-9_-]/gi, '_'));
    console.log('shot', p.task, p.person, JSON.stringify(at));
  }
  fs.writeFileSync(path.join(out, `${tag}-${SCENE}-census.json`), JSON.stringify({ people, errors }, null, 1));
} catch (e) { console.error('FAIL', e); }
console.log('errors', errors.length, errors.slice(0, 5).join('\n'));
await browser.close(); server.close();
