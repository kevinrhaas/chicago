// SCRATCH (critic/t4177-diag, never merged): diagnose T-4177 / T-4178 on the 1871 critic stations.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decodePng } from './critic_metrics.mjs';

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const root = (process.env.NODE_PATH || execSync('npm root -g', { encoding: 'utf8' })).trim().split(path.delimiter)[0];
    ns = await import(path.join(root, 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');
const ROOT = path.resolve(APP, '../../site/4d');
const OUT = path.resolve(process.argv[2] || '/tmp/diag');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.md': 'text/markdown', '.geojson': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(ROOT, url);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404).end('nf'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(4191, r));
const base = 'http://127.0.0.1:4191/walk/?year=1871';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.setDefaultTimeout(240_000);
await page.addInitScript(() => { localStorage.setItem('chicago4d.detail', 'full'); localStorage.setItem('chicago4d.help.seen', '1'); });
await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => { const a = window.__chicago4d; if (typeof a?.setAnimationHold !== 'function') return false; a.setAnimationHold(true); return true; }, null, { polling: 'raf', timeout: 240_000 });
await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 240_000 });
const gate = await page.$('#home-roam');
if (gate) await page.click('#home-roam');
await page.evaluate(() => {
  for (const b of document.querySelectorAll('button')) if (/got it|dismiss|close/i.test(b.textContent ?? '')) b.click();
  const style = document.createElement('style'); style.textContent = 'body > *:not(#view) { visibility: hidden !important; }'; document.head.append(style);
});
const canvas = (await page.$('#view')) ?? (await page.$('canvas'));
const log = (...a) => console.log('DIAG', ...a);
async function shot(name) { const png = await canvas.screenshot({ path: path.join(OUT, `${name}.png`) }); return png; }
async function frames(n = 4) { await page.evaluate(async (k) => { for (let i = 0; i < k; i++) await window.__chicago4d.capture(4); }, n); }
const state = () => page.evaluate(() => {
  const a = window.__chicago4d; const c = a.crowd?.census?.() ?? null;
  let tt = null; try { tt = a.townTransport?.snapshot?.()?.map((s) => ({ id: s.id, mode: s.mode, state: s.state })) ?? null; } catch (e) { tt = String(e); }
  let dist = null; try { dist = a.townTransport?.distant?.(a.camera.position)?.length ?? null; } catch { /* */ }
  return { tier: a.crowd?.tier, crowd: c && { reads: c.reads, cuts: c.cuts, outdoors: c.outdoors, paths: c.paths, walkersNow: c.walkersNow, bodiesReady: c.bodiesReady, bodyStates: c.bodyStates, drawnMid: c.mid, drawnFar: c.far, keys: Object.keys(c).join(',') },
    sample: a.crowd?.sample?.(6), town: a.townCrowd?.stats, transportBuilt: tt, transportDistant: dist,
    horse: a.horseRailway ? Object.keys(a.horseRailway).join(',') : null, player: { e: a.player.e, n: a.player.n } };
});
function redAt(png, x, y) { const im = decodePng(png); const i = (y * im.width + x) * 4; const r = im.data[i], g = im.data[i + 1], b = im.data[i + 2]; return { red: r > 30 && r > 2 * g && r > 2 * b, rgb: [r, g, b] }; }

async function bisect(x, y) {
  await page.evaluate(() => { window.__diagObjs = new Map(); });
  const kids = (uuid) => page.evaluate((u) => {
    const a = window.__chicago4d; const root = u ? window.__diagObjs.get(u) : a.scene3d;
    return root.children.filter((o) => o.visible).map((o) => { window.__diagObjs.set(o.uuid, o); return { uuid: o.uuid, name: o.name, type: o.type, kids: o.children.length }; });
  }, uuid);
  const hide = (uuids, on) => page.evaluate(async ([us, v]) => { for (const u of us) window.__diagObjs.get(u).visible = v; for (let i = 0; i < 2; i++) await window.__chicago4d.capture(4); }, [uuids, on]);
  let cands = await kids(null);
  const chain = [];
  for (let guard = 0; guard < 80 && cands.length; guard++) {
    if (cands.length === 1) {
      const c = cands[0]; chain.push(`${c.type}:${c.name}`);
      if (c.kids) { cands = await kids(c.uuid); continue; }
      break;
    }
    const half = cands.slice(0, Math.ceil(cands.length / 2)), rest = cands.slice(half.length);
    await hide(half.map((c) => c.uuid), false); const a = redAt(await canvas.screenshot(), x, y); await hide(half.map((c) => c.uuid), true);
    if (!a.red) { cands = half; continue; }
    await hide(rest.map((c) => c.uuid), false); const b = redAt(await canvas.screenshot(), x, y); await hide(rest.map((c) => c.uuid), true);
    if (!b.red) { cands = rest; continue; }
    log('bisect: neither half removes the red', JSON.stringify(cands.map((c) => c.name)).slice(0, 400)); break;
  }
  log('bisect chain', chain.join(' > '));
  const last = cands.length === 1 ? cands[0].uuid : null;
  if (last) {
    const info = await page.evaluate((u) => {
      const o = window.__diagObjs.get(u); const anc = []; for (let p = o; p; p = p.parent) anc.push(`${p.type}:${p.name}`);
      const mats = [].concat(o.material ?? []).map((m) => ({ name: m.name, type: m.type, color: m.color?.getHexString?.(), map: !!m.map, vc: m.vertexColors }));
      o.geometry?.computeBoundingBox?.(); const bb = o.geometry?.boundingBox; const e = o.matrixWorld.elements;
      const inst = [];
      if (o.isInstancedMesh) { const m = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) { const x = m[i * 16 + 12] + e[12], z = m[i * 16 + 14] + e[14]; if (Math.abs(x - 905) < 30 && Math.abs(-z + 480) < 100) inst.push([i, +x.toFixed(1), +(-z).toFixed(1), +m[i * 16 + 13].toFixed(1)]); } }
      return { anc: anc.join(' < '), type: o.type, name: o.name, mats, ud: JSON.stringify(o.userData).slice(0, 1500), geomUd: JSON.stringify(o.geometry?.userData ?? {}).slice(0, 600),
        bb: bb && [bb.min.x + e[12], bb.min.y + e[13], -(bb.max.z + e[14]), bb.max.x + e[12], bb.max.y + e[13], -(bb.min.z + e[14])].map((v) => +v.toFixed(1)),
        count: o.count ?? null, inst: inst.slice(0, 40), verts: o.geometry?.attributes?.position?.count };
    }, last);
    log('culprit', JSON.stringify(info));
  }
}

const anchors = ['downtown', 'sunday_court_house', 'sunday_state_street', 'sunday_lake_street', 'start_crosbys', 'start_palmer_house'];
const poses = [
  ['ch_A', { local_e: 578, local_n: -375, yaw_deg: 305, pitch_deg: 8 }],
  ['ch_B', { local_e: 576, local_n: -340, yaw_deg: 280, pitch_deg: 12 }],
  ['ch_C', { local_e: 582, local_n: -300, yaw_deg: 235, pitch_deg: 8 }],
  ['ch_D', { local_e: 584, local_n: -330, yaw_deg: 270, pitch_deg: 10 }],
  ['ch_E', { local_e: 580, local_n: -318, yaw_deg: 250, pitch_deg: 9 }],
];
for (const id of anchors) {
  await page.evaluate((s) => window.__chicago4d.goTo(s), id);
  await frames(8);
  await shot(`${id}_held`);
  log(id, 'held', JSON.stringify(await state()));
  if (id === 'downtown') { try { await bisect(235, 300); } catch (e) { log('bisect failed', e.message); } }
}
for (const [id, pose] of poses) {
  await page.evaluate((p) => { const a = window.__chicago4d; a.setFly(false); a.walker.teleport(p); }, pose);
  await frames(8);
  await shot(id);
  log(id, JSON.stringify(await page.evaluate(() => ({ e: window.__chicago4d.player.e, n: window.__chicago4d.player.n, y: window.__chicago4d.player.y }))));
}
// Now let the clock run, as a visitor's does, and look again.
for (const id of anchors) {
  await page.evaluate((s) => window.__chicago4d.goTo(s), id);
  await page.evaluate(() => window.__chicago4d.setAnimationHold(false));
  await page.waitForTimeout(12000);
  await page.evaluate(() => window.__chicago4d.setAnimationHold(true));
  await frames(4);
  await shot(`${id}_free`);
  log(id, 'free', JSON.stringify(await state()));
}
await browser.close();
server.close();
