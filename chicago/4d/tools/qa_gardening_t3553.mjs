#!/usr/bin/env node
// T-3553 — the owner, 2026-12-07, of Frances Glessner in her court: "she is apparently gardening but is just all
// over the grass. if you have people gardening they should garden. she can walk around and inspect the house".
// Forked from qa_work_tools_t3553.mjs: also reads the people's days from data/humans/instances/<scene>/, and
// QA_AT=e,n stands the visitor there first. Boots the app from the source tree in QA_SCENE at QA_DATE QA_TIME, lets the town's day run, and photographs
// each of QA_PEOPLE (person ids) at their work QA_FRAMES times QA_GAP seconds apart, from QA_DIST metres. A QA
// tool, not a gate step.
//   QA_PEOPLE=pa1904_ream_norman_b_c1900_carrie_louis QA_DATE=1904-03-15 QA_TIME=09:40 node tools/qa_work_tools_t3553.mjs
//   QA_DESKTOP=1 QA_OUT=/tmp/x QA_TAG=after QA_FRAMES=3 QA_GAP=0.6 ...
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'work-tools-3553');
fs.mkdirSync(out, { recursive: true });
const SCENE = process.env.QA_SCENE || '1904', DATE = process.env.QA_DATE || '1904-03-15', TIME = process.env.QA_TIME || '09:40';
const PEOPLE = (process.env.QA_PEOPLE || 'pa1904_ream_norman_b_c1900_carrie_louis').split(',');
const FRAMES = Number(process.env.QA_FRAMES ?? 3), GAP = Number(process.env.QA_GAP ?? 0.6), DIST = Number(process.env.QA_DIST ?? 3.4);
const desktop = !!process.env.QA_DESKTOP, TAG = process.env.QA_TAG || 'shot', TURN = Number(process.env.QA_TURN ?? 35);
// QA_BEARING: the camera stands at this bearing (degrees) from the person, whichever way they face.
const BEARING = process.env.QA_BEARING ? Number(process.env.QA_BEARING) : null;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2',
  '.mp3': 'audio/mpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const gpu = process.env.QA_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', ...gpu, '--ignore-gpu-blocklist'] });
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(1500000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e.stack || e)));
const tag = desktop ? 'desktop' : 'phone';
// The town's frame reads the real clock (at most 0.05 s a frame): the clock is skewed 50 ms a frame, nothing drawn.
const step = async (s) => {
  for (let t = 0; t < s; t += 1) await page.evaluate(() => {
    const a = __chicago4d;
    if (!window.__skew) { const real = performance.now.bind(performance); window.__skew = { ms: 0 }; performance.now = () => real() + window.__skew.ms; }
    const draw = a.renderer.render; a.renderer.render = () => {};
    try { for (let i = 0; i < 20; i++) { window.__skew.ms += 50; a.step(); } } finally { a.renderer.render = draw; }
  });
};
const stepShort = (s) => page.evaluate((n) => {
  const a = __chicago4d;
  const draw = a.renderer.render; a.renderer.render = () => {};
  try { for (let i = 0; i < n; i++) { window.__skew.ms += 50; a.step(); } } finally { a.renderer.render = draw; }
}, Math.max(1, Math.round(s * 20)));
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
  await step(4);
  // Where each is at work by their day record: the visitor goes there first, so they are drawn.
  const spots = {};
  const walk = (o, pid) => { if (Array.isArray(o)) o.forEach((x) => walk(x, pid)); else if (o && typeof o === 'object') {
    if (o.person === pid && Array.isArray(o.day)) for (const d of o.day) for (const s of d.spans ?? []) if (!s.indoors && s.at && !spots[pid]) spots[pid] = s.at;
    Object.values(o).forEach((x) => walk(x, pid)); } };
  const days = JSON.parse(fs.readFileSync(path.join(root, `data/humans/inside_${SCENE}.json`), 'utf8'));
  for (const pid of PEOPLE) walk(days, pid);
  const dir = path.join(root, `data/humans/instances/${SCENE}`);
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (PEOPLE.includes(r.person_id) && !spots[r.person_id]) walk({ person: r.person_id, day: r.behaviour?.day ?? [] }, r.person_id);
  }
  if (process.env.QA_AT) { const [e, n] = process.env.QA_AT.split(',').map(Number); for (const pid of PEOPLE) spots[pid] = { local_e: e, local_n: n }; }
  for (const pid of PEOPLE) {
    if (spots[pid]) {
      await page.evaluate(({ e, n }) => { const a = __chicago4d; a.walker.teleport({ local_e: e + 5, local_n: n + 5, yaw_deg: 225, pitch_deg: -8 }); a.step(); }, { e: spots[pid].local_e, n: spots[pid].local_n });
      await step(6);
    }
    const find = () => page.evaluate((pid) => { const x = __chicago4d.humans.actors.find((q) => q.personId === pid); return x ? { id: x.id, e: x.e, n: x.n, heading: x.heading, task: x.task, state: x.state, indoors: x.indoors, body: !!x.body, w: x.taskState?.w ?? 0, load: x.taskState?.haul?.load ?? null, piles: x.taskState?.piles?.map((p) => p.pile.count) ?? null } : null; }, pid);
    let at = await find();
    if (!at) { console.log(pid, 'not in the town'); continue; }
    // Stand the visitor near so they come out and their body loads.
    const place = (who, d) => page.evaluate(({ who, d, TURN }) => {
      const a = __chicago4d, h = ((who.heading ?? 0) + TURN) * Math.PI / 180;
      const ve = who.e + Math.sin(h) * d, vn = who.n + Math.cos(h) * d;
      a.setFly?.(false);
      a.walker.teleport({ local_e: ve, local_n: vn, yaw_deg: Math.atan2(who.e - ve, who.n - vn) * 180 / Math.PI, pitch_deg: -8 });
      a.step();
    }, { who, d, TURN });
    await place(at, 6);
    // Bodies load between frames in real time: step a little, then let the page breathe.
    for (let k = 0; k < 120; k++) { await stepShort(0.5); await page.waitForTimeout(1000); at = await find(); if (at?.body && !at.indoors && at.w > 0.9) break; }
    await page.evaluate(() => document.querySelectorAll('#look-tag').forEach((n) => { n.style.display = 'none'; }));
    console.log(pid, JSON.stringify(at));
    console.log('day', await page.evaluate((pid) => JSON.stringify({ date: __chicago4d.world.sunDate, row: __chicago4d.days?.snapshot?.().find((r) => r.person === pid) ?? null, job: (() => { const q = __chicago4d.days?.people?.find((x) => x.actor.personId === pid); return q ? { job: q.job, cur: q.cur ?? null, social: !!q.social, attending: !!q.attending, passing: !!q.passing, hosted: !!q.hosted } : null; })() }), pid));
    for (let f = 0; f < FRAMES; f++) {
      if (f) await stepShort(GAP);
      at = await find();
      await page.evaluate(({ at, DIST, TURN, BEARING }) => {
        const a = __chicago4d, h = (BEARING ?? ((at.heading ?? 0) + TURN)) * Math.PI / 180;
        const g = (E, N) => (a.walker?.surfaceAt?.(E, N) ?? a.terrain.surfaceHeight(E, N));
        const ve = at.e + Math.sin(h) * DIST, vn = at.n + Math.cos(h) * DIST;
        a.navigator?.dock?.();
        a.camera.position.set(ve, g(ve, vn) + 1.6, -vn);
        a.camera.lookAt(at.e, g(at.e, at.n) + 0.75, -at.n);
        a.camera.updateMatrixWorld();
        a.renderer.render(a.scene3d, a.camera);
      }, { at, DIST, TURN, BEARING });
      const file = path.join(out, `${tag}-${TAG}-${pid.split('_').slice(-2).join('-')}-${f}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 600000 });
      console.log('shot', file, JSON.stringify({ task: at.task, state: at.state, load: at.load, piles: at.piles }));
    }
  }
} catch (e) { console.error('FAIL', e); }
console.log('errors', errors.length, errors.slice(0, 5).join('\n'));
await browser.close(); server.close();
