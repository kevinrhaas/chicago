#!/usr/bin/env node
// T-4309 (People H24): wool, cotton, silk, felt and leather on the people themselves. Draws
// recorded people one at a time on tools/human_fabric_sheet.html, as the town dresses them,
// framed on a part of their dress with the sun swung round them, one picture per sun bearing.
// A QA tool, not a gate step.
//   node tools/qa_fabric_t4309.mjs --persons id:asset,id:asset --year 1904 --views coat,hat,boots
//        [--suns -60,0,60] [--root DIR (a tree to serve, default this one)] [--out DIR]
//        [--w 480 --h 480 --dpr 1 --tier full|light --lod 0]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const here = process.cwd(), require = createRequire(path.join(here, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const root = path.resolve(arg('root', here)), out = arg('out', '/tmp/fabric-4309');
fs.mkdirSync(out, { recursive: true });
const persons = arg('persons', '').split(',').filter(Boolean).map((s) => s.split(':'));
const views = arg('views', 'coat,hat,boots').split(','), suns = arg('suns', '35').split(',').map(Number);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.webp': 'image/webp', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  // The sheet itself is this tree's, so the same page draws both trees.
  if (p.endsWith('tools/human_fabric_sheet.html')) p = path.join(here, 'tools/human_fabric_sheet.html');
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const W = arg('w', '480'), H = arg('h', '480');
const page = await browser.newPage({ viewport: { width: Number(W), height: Number(H) } });
page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/tools/human_fabric_sheet.html?year=${arg('year', '1904')}&season=${arg('season', 'summer')}&w=${W}&h=${H}&dpr=${arg('dpr', '1')}&tier=${arg('tier', 'full')}&lod=${arg('lod', '0')}`);
await page.waitForFunction(() => window.__sheet?.ready);
for (const [pid, asset] of persons) {
  try {
    await page.evaluate(([p, a]) => window.__sheet.show(p, a), [pid, asset]);
    if (process.argv.includes('--materials')) console.log(pid, (await page.evaluate(() => window.__sheet.materials())).join(' '));
    for (const view of views) for (const s of suns) {
      await page.evaluate(([v, d]) => window.__sheet.frame(v, d), [view, s]);
      const data = await page.evaluate(() => window.__sheet.snap());
      fs.writeFileSync(path.join(out, `${pid}.${view}.${s < 0 ? 'm' : ''}${Math.abs(s)}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
    }
    console.log(pid, 'ok');
  } catch (e) { console.log(pid, 'FAILED', String(e).slice(0, 300)); }
}
if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 6).join('\n'));
await browser.close(); server.close();
