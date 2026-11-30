#!/usr/bin/env node
/**
 * T-3553 (owner, 2026-11-30, 1729 Prairie at 10:30: a man "overlaid" on people talking, his coat
 * in shards, still standing there after they walked away): WHO IS DRAWN HOW, NEAR ONE PLACE, on a
 * real GPU.
 *   node tools/probe_people_at.mjs [--year 1904] [--minute 630] [--from e,n] [--to e,n] [--yaw 16]
 *        [--walk 20] [--seconds 90] [--detail full] [--out dir] [--headless]
 * Serves the SOURCE tree (no publish), boots the year, enters the town as a visitor does, sets
 * the town clock, walks from `from` to `to` in `walk` seconds and stands there facing `yaw`.
 * Every second it records each person within 30 m: their own figure (level drawn, level wanted,
 * a level under way, an interim, shown or not) and every crowd drawing (crowd.sample: who, at
 * what weight, built or handed over or refused). Screenshots at 10, 30, 60 and 90 s.
 * The default place is the Pullman house front (1729 Prairie); the default hour 10:30.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes(`--${k}`);
const pair = (s) => s.split(',').map(Number);
const YEAR = arg('year', '1904'), MINUTE = Number(arg('minute', 630)), DETAIL = arg('detail', 'full');
const FROM = pair(arg('from', '1400,-3214')), TO = pair(arg('to', '1411,-3186')), YAW = Number(arg('yaw', 16));
const WALK_S = Number(arg('walk', 20)), SECONDS = Number(arg('seconds', 90));
const OUT = path.resolve(arg('out', path.join(ROOT, 'people-at')));
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const swift = !!process.env.PEOPLE_AT_SWIFTSHADER;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, headless: flag('headless') || swift,
  args: swift ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: swift ? 1 : 2 })).newPage();
page.setDefaultTimeout(1_800_000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${YEAR}&anchor=glessner_house`);
await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 1_800_000 });
await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
const boot = await page.evaluate(async ({ detail, minute, from, yaw }) => {
  const a = window.__chicago4d;
  if (a.welcome?.state !== 'welcome') a.welcome?.show?.();
  a.welcome?.enter?.('spawn');
  document.getElementById('control-help-gotit')?.click();
  document.exitPointerLock?.();
  await a.setDetail(detail);
  a.setFly(false);
  a.timeNav?.set?.(minute);
  a.walker.teleport({ local_e: from[0], local_n: from[1], yaw_deg: yaw, pitch_deg: -4 });
  window.__frames = 0; const tick = () => { window.__frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const gl = a.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info');
  return { gpu: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?', detail: a.detail, minute: a.timeNav?.town?.minute ?? null };
}, { detail: DETAIL, minute: MINUTE, from: FROM, yaw: YAW });
console.log(JSON.stringify(boot));
const rows = [];
const t0 = Date.now();
for (let s = 0; s <= SECONDS; s++) {
  const k = Math.min(1, ((Date.now() - t0) / 1000) / WALK_S);
  const at = { local_e: FROM[0] + (TO[0] - FROM[0]) * k, local_n: FROM[1] + (TO[1] - FROM[1]) * k, yaw_deg: YAW, pitch_deg: -4 };
  const r = await page.evaluate((at) => {
    const a = window.__chicago4d;
    a.walker.teleport(at);
    const actors = [];
    for (const x of a.humans.actors) {
      if (!(x.distance < 30) || x.disposed) continue;
      actors.push({ id: x.id, person: x.personId, d: +x.distance.toFixed(1), e: +x.e.toFixed(1), n: +x.n.toFixed(1), indoors: !!x.indoors,
        inRange: !!x.inRange, lod: x.body ? x.body.lod : -1, wanted: x.wanted ?? null, pending: !!x.pending, interim: x.interim ?? null,
        shown: x.root?.visible ?? null, state: x.state ?? null, space: [+(x.spaceE ?? 0).toFixed(2), +(x.spaceN ?? 0).toFixed(2)] });
    }
    const crowd = (a.crowd?.sample?.(120) ?? []).filter((p) => p.d < 30 && (p.wm > 0 || p.wf > 0));
    // Who each near crowd drawing is for: handed to a vehicle (a driver on his box), and where.
    for (const p of crowd) {
      const ext = a.humans.external?.(p.key);
      p.transferred = a.humans.transferred?.(p.key) ?? null;
      p.driver = ext ? { id: ext.id, e: +ext.e?.toFixed?.(1), n: +ext.n?.toFixed?.(1) } : null;
    }
    return { frames: window.__frames, minute: a.timeNav?.town?.minute ?? null, actors, crowd, cloth: a.humans.assets?.cloth ?? null,
      problems: (a.problems ?? []).slice?.(-8) ?? null,
      drivers: a.humans.actors.filter((x) => x.personId && a.humans.external?.(x.personId) === x).map((x) => ({ person: x.personId, e: +x.e.toFixed(1), n: +x.n.toFixed(1) })) };
  }, at);
  r.t = +((Date.now() - t0) / 1000).toFixed(1);
  rows.push(r);
  if ([10, 30, 60, 90].includes(s)) await page.screenshot({ path: path.join(OUT, `at-${String(s).padStart(2, '0')}s.jpg`), type: 'jpeg', quality: 85 });
  await page.waitForTimeout(Math.max(0, (s + 1) * 1000 - (Date.now() - t0)));
}
// Crowd drawings within 12 m that are not a figure waiting for its body: what the owner saw.
const last = rows.at(-1);
const suspects = last.crowd.filter((p) => p.d < 12 && p.wm > 0.5);
const report = { boot, seconds: SECONDS, fps: +(last.frames / last.t).toFixed(1), errors, suspects, drivers: last.drivers, last, rows };
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, rows: undefined, last: undefined }));
await browser.close();
server.close();
