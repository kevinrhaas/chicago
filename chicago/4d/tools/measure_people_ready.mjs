#!/usr/bin/env node
/**
 * T-3553 (owner, 2026-11-29, a MacBook on the 1800 block of Prairie: "people still appear to be
 * blocky in 1904"): HOW SOON THE PEOPLE YOU WALK UP TO ARE THEMSELVES, on a real GPU.
 *   node tools/measure_people_ready.mjs [--before <git-ref>] [--seconds 60] [--detail full]
 *        [--size 1280x800@2] [--headless] [--out dir]
 * Serves the SOURCE tree (renderers/web/index.html; no publish), boots 1904 at the Glessner
 * house, enters the town as a visitor does (the welcome holds the people until then), and
 * walks the west walk of the 1800 block south at a walking pace, then back. Every second it
 * reads each person within 20 m: drawn as their own figure at the level their distance asks
 * (`ready`), as their figure at a coarser level for now (`coarse`), or not yet a figure at all
 * (drawn as the crowd's shared stand-in: `stand-in`; a figure still waiting for its first level
 * is drawn so too, and counted again as `figureWaiting`). It prints person-seconds of each, the first second
 * everyone within 20 m was ready, and the asset store's cloth counts; it saves a screenshot
 * at 5, 15, 30 and 60 s of the same pose, so before and after can be laid side by side.
 * `--before origin/dev` serves renderers/web/js/humans.js as it is at that ref (the cloth
 * workers' files then go unused): the same walk, before the change.
 * It must run on a machine with a GPU (Kevin's Mac, his weak PC): SwiftShader draws a frame in
 * seconds, and the work this measures is paced by frames.
 * T-4293 (H07): it also reads, each second, the builds waiting their turn (pendingBuilds; p95 and
 * max in the report), and at the end the build turns' cancellations and preemptions
 * (buildTurnStats) and the levels prepared ahead of the camera (humans.prefetchStats), where the
 * build served has them. tools/test_people_approach.mjs is the same walk's reading on a model
 * clock in Node, before and after, with no GPU.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes(`--${k}`);
const BEFORE = arg('before', null);
const SECONDS = Number(arg('seconds', 60));
const DETAIL = arg('detail', 'full');
const OUT = path.resolve(arg('out', path.join(ROOT, `people-ready-${BEFORE ? 'before' : 'after'}`)));
const [W, H, S] = (arg('size', '1280x800@2').match(/^(\d+)x(\d+)@([\d.]+)$/) ?? [0, 1280, 800, 2]).slice(1).map(Number);
const PORT = Number(process.env.PEOPLE_READY_PORT || 4211);
fs.mkdirSync(OUT, { recursive: true });

const swap = new Map();
if (BEFORE) {
  const rel = 'renderers/web/js/humans.js';
  const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: ROOT }).toString().trim();
  const inRepo = path.relative(repo, path.join(ROOT, rel)).split(path.sep).join('/');
  swap.set(`/${rel}`, execFileSync('git', ['show', `${BEFORE}:${inRepo}`], { cwd: repo, maxBuffer: 1 << 26 }));
}
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2', '.txt': 'text/plain', '.md': 'text/markdown',
};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const type = TYPES[path.extname(url).toLowerCase()] || 'application/octet-stream';
  if (swap.has(url)) { res.writeHead(200, { 'content-type': type }); res.end(swap.get(url)); return; }
  let file = path.join(ROOT, url);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

// The west walk of Prairie's 1800 block (the Glessner house to 1834), south and back.
const FROM = [1397, -3210], TO = [1397, -3300], PACE_M_S = 1.3;
const POSE = { local_e: 1399, local_n: -3222, yaw_deg: 196, pitch_deg: -3 };

const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  headless: flag('headless'),
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: S });
const page = await ctx.newPage();
page.setDefaultTimeout(1_500_000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/renderers/web/index.html?year=1904&anchor=glessner_house`);
await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 1_500_000 });
await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
const boot = await page.evaluate(async ({ detail }) => {
  const a = window.__chicago4d;
  if (a.welcome?.state !== 'welcome') a.welcome.show();
  a.welcome.enter('spawn');
  document.getElementById('control-help-gotit')?.click();
  document.exitPointerLock?.();
  if (detail) await a.setDetail(detail);
  a.setFly(false);
  window.__frames = 0;
  const tick = () => { window.__frames++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const gl = a.renderer.getContext(); const d = gl.getExtension('WEBGL_debug_renderer_info');
  return { detail: a.detail, welcome: a.welcome?.state, gpu: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?' };
}, { detail: DETAIL });
console.log(`${BEFORE ? `before (${BEFORE})` : 'after'}: ${boot.gpu}, detail ${boot.detail}, ${boot.welcome}`);

const read = () => page.evaluate(async () => {
  const a = window.__chicago4d, out = { frames: window.__frames, near: [] };
  // The page's own module (the same URL it imported), for the queue it shares.
  const H = await import('/renderers/web/js/humans.js').catch(() => null);
  out.pending = H?.pendingBuilds?.() ?? null;
  for (const x of a.humans.actors) {
    if (!(x.distance < 20) || x.indoors || !x.inRange) continue;
    out.near.push({ id: x.id, d: +x.distance.toFixed(1), lod: x.body ? x.body.lod : -1, wanted: x.wanted ?? null });
  }
  out.standIns = (a.crowd?.sample?.(80) ?? []).filter((p) => p.d < 20 && p.wm > 0).length;
  out.cloth = a.humans.assets?.cloth ?? null;
  return out;
});
const rows = [];
const t0 = Date.now();
const shots = new Set([5, 15, 30, 60]);
let firstAllReady = null;
for (let s = 0; s <= SECONDS; s++) {
  if (shots.has(s)) {
    await page.evaluate((p) => window.__chicago4d.walker.teleport(p), POSE);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `at-${String(s).padStart(2, '0')}s.jpg`), type: 'jpeg', quality: 85 });
  }
  // Where the walk has got to by now (south, then back), in the time actually gone.
  const gone = (Date.now() - t0) / 1000, len = Math.hypot(TO[0] - FROM[0], TO[1] - FROM[1]);
  let k = ((gone * PACE_M_S) / len) % 2; const back = k > 1; if (back) k = 2 - k;
  await page.evaluate((p) => window.__chicago4d.walker.teleport(p),
    { local_e: FROM[0] + (TO[0] - FROM[0]) * k, local_n: FROM[1] + (TO[1] - FROM[1]) * k, yaw_deg: back ? 0 : 180, pitch_deg: -3 });
  const r = await read();
  r.t = +gone.toFixed(1);
  const ready = r.near.filter((x) => x.lod >= 0 && x.lod === x.wanted).length;
  r.ready = ready; r.coarse = r.near.filter((x) => x.lod >= 0 && x.lod !== x.wanted).length;
  r.waiting = r.near.filter((x) => x.lod < 0).length; r.standIn = r.standIns;
  if (firstAllReady == null && r.near.length && !r.coarse && !r.standIn) firstAllReady = r.t;
  rows.push(r);
  await page.waitForTimeout(Math.max(0, (s + 1) * 1000 - (Date.now() - t0)));
}
const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
const queue = rows.map((r) => r.pending).filter((x) => x != null).sort((x, y) => x - y);
const queueAt = (p) => (queue.length ? queue[Math.min(queue.length - 1, Math.floor(p * queue.length))] : null);
const builds = await page.evaluate(async () => {
  const H = await import('/renderers/web/js/humans.js').catch(() => null);
  return { turns: H?.buildTurnStats?.() ?? null, prefetch: window.__chicago4d.humans.prefetchStats ?? null };
});
const report = { before: BEFORE, gpu: boot.gpu, detail: boot.detail, seconds: SECONDS, fps: +(rows.at(-1).frames / rows.at(-1).t).toFixed(1),
  personSeconds: { ready: sum('ready'), coarse: sum('coarse'), standIn: sum('standIn'), figureWaiting: sum('waiting') }, firstAllReady, queue: { p95: queueAt(0.95), max: queue.at(-1) ?? null },
  cancelled: builds.turns?.cancelled ?? null, preempted: builds.turns?.preempted ?? null, prefetch: builds.prefetch, cloth: rows.at(-1).cloth, errors, rows };
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, rows: undefined }));
await browser.close();
server.close();
