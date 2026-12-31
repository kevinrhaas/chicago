#!/usr/bin/env node
// T-3910: what does the web town draw only near its visitor?
//
//   node dealt_round_visitor.mjs <year> <e,n> <e,n> [<e,n> ...]
//
// Stands the visitor at each place and compares every mesh of the page. Prints, by layer, the meshes
// whose CONTENTS change with the place (the exporter must read those from their records or stand at
// each of them: tile_capture.js) and those that are only shown or hidden. Opens a browser window.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { chromium } from 'playwright';
const ROOT = path.resolve(import.meta.dirname, '../../..'), [YEAR, ...PLACES] = process.argv.slice(2);
const EYES = PLACES.map((s) => s.split(',').map(Number));
if (!/^\d{4}$/.test(YEAR ?? '') || EYES.length < 2 || EYES.flat().some((v) => !Number.isFinite(v))) { console.error('usage: dealt_round_visitor.mjs <year> <e,n> <e,n> [...]'); process.exit(2); }
const T = { '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise((k) => srv.listen(0, '127.0.0.1', k));
const b = await chromium.launch({ headless: false, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--window-position=-3000,-3000', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto(`http://127.0.0.1:${srv.address().port}/renderers/web/index.html?year=${YEAR}&keep-geometry=1&residency=0&readback=0&warm=0`);
await p.waitForFunction(() => window.__chicago4d?.ready === true || window.__chicago4d?.error, null, { timeout: 900000 });
await p.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120000 }).catch(() => {});
await p.evaluate(() => window.__chicago4d.welcome.enter('spawn')); await p.waitForTimeout(20000);
const shot = () => p.evaluate(() => {
  const a = window.__chicago4d, out = {}, M = a.camera.matrixWorld.clone(); a.scene3d.updateMatrixWorld(true);
  const vis = (o) => { for (let q = o; q && q !== a.scene3d; q = q.parent) if (!q.visible) return false; return true; };
  for (const top of a.scene3d.children) { const L = top.name || top.type, seen = {};
    top.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      const base = `${L}|${o.name || o.type}`, n = seen[base] = (seen[base] ?? -1) + 1, id = `${base}|${n}`; let pts = null;
      if (o.isInstancedMesh) { pts = []; for (let k = 0; k < o.count; k++) { const m = o.instanceMatrix.array, b = k * 16; pts.push(`${m[b + 12].toFixed(1)},${m[b + 14].toFixed(1)}`); } }
      else if (o.isBatchedMesh) { pts = []; o._instanceInfo.forEach((r, k) => { if (r.active) { o.getMatrixAt(k, M); pts.push(`${M.elements[12].toFixed(1)},${M.elements[14].toFixed(1)}`); } }); }
      out[id] = { v: vis(o), n: pts ? pts.length : 1, h: pts ? pts.sort().join(';') : '' }; }); }
  return Object.fromEntries(Object.entries(out).map(([k, r]) => { let h = 5381; for (let i = 0; i < r.h.length; i++) h = ((h * 33) ^ r.h.charCodeAt(i)) >>> 0; return [k, [r.v, r.n, h]]; }));
});
const all = [];
for (const [e, n] of EYES) { await p.evaluate(([e, n]) => window.__chicago4d.walker.teleport({ local_e: e, local_n: n, yaw_deg: 0, pitch_deg: 0 }), [e, n]); await p.waitForTimeout(12000); all.push(await shot()); }
const ids = [...new Set(all.flatMap((s) => Object.keys(s)))], layers = {};
for (const id of ids) { const r = all.map((s) => s[id] ?? null), key = r.map((x) => JSON.stringify(x)); if (new Set(key).size === 1) continue;
  const [L, name] = id.split('|'), moved = new Set(r.map((x) => x && x[2])).size > 1 || r.some((x) => !x), g = `${name.replace(/[-\d,.]+/g, '#')} ${moved ? 'CONTENTS' : 'shown'}`; ((layers[L] ??= {})[g] ??= []).push(r.map((x) => x ? `${x[0] ? '' : '-'}${x[1]}` : 'x').join('/')); }
for (const [L, g] of Object.entries(layers)) for (const [k, v] of Object.entries(g)) console.log(`${L} | ${k} | ${v.length} meshes | ${v.slice(0, 2).join('  ')}`);
await b.close(); srv.close();
