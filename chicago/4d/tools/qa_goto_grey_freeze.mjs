// Repro: 1904, stand by 2011 Prairie, walk Go to the Grey house (2010 Prairie). Detect a main-thread hang
// and pause in the debugger to print the stack.
import fs from 'node:fs'; import os from 'node:os'; import http from 'node:http'; import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('/opt/node-tools/node_modules/playwright/index.mjs')); }
const site = path.resolve(root, process.env.QA_SITE || '../../site/4d');
const FROM = process.env.QA_FROM || 'house_2011_prairie', TO = process.env.QA_TO || 'house_2010_prairie', KIND = process.env.QA_KIND || 'structure';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = path.join(site, decodeURIComponent(req.url.split('?')[0]));
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const HEADED = !!process.env.QA_HEADED;
const browser = await chromium.launch({ proxy, headless: !HEADED, channel: process.env.PW_CHANNEL || undefined, executablePath: process.env.PW_EXECUTABLE || undefined,
  args: HEADED ? ['--ignore-certificate-errors'] : ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-certificate-errors'] });
let failed = false;
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
  const page = await context.newPage(); page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (/error|warn/i.test(m.type())) console.log('console', m.type(), m.text().slice(0, 300)); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Debugger.enable');
  await page.goto(`http://127.0.0.1:${server.address().port}/1904/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 900000, polling: 1000 });
  console.log('ready');
  const pre = await page.evaluate(async ({ FROM, TO, KIND }) => {
    const a = __chicago4d; a.welcome.enter('spawn'); document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
    await a.timeOfDay.set('10:30', { date: '1904-07-01' });
    a.setTravelMode('instantly');
    const ok0 = a.goToTarget({ kind: 'structure', id: FROM });
    for (let i = 0; i < 4; i++) a.step();
    const p = a.walker?.state ?? a.player;
    const row = a.destinations.byId(KIND, TO);
    return { ok0, at: [p.e, p.n], row: row && { label: row.label, sub: row.sub, e: row.e, n: row.n }, time: a.timeOfDay.current };
  }, { FROM, TO, KIND });
  console.log('pre', JSON.stringify(pre));
  const TARGETS = (process.env.QA_TARGETS || `${KIND}:${TO}`).split(',');
  for (const TGT of TARGETS) for (const MODE of (process.env.QA_MODES || 'walk').split(',')) {
  const [KIND, TO] = TGT.split(':');
  console.log('=== mode', MODE, KIND, TO);
  await page.evaluate(({ FROM }) => { const a = __chicago4d; a.setTravelMode('instantly'); a.goToTarget({ kind: 'structure', id: FROM }); for (let i = 0; i < 4; i++) a.step(); }, { FROM });
  await page.waitForTimeout(3000);
  // Start the walk on the real animation loop.
  await page.evaluate(({ TO, KIND, MODE }) => {
    const a = __chicago4d; a.setTravelMode(MODE);
    window.__qaDest = a.travel?.destinationOf?.(a.destinations.resolve(a.destinations.byId(KIND, TO)) ?? { kind: KIND, id: TO }) ?? null;
    window.__qaPhases = []; window.__qaBeat = performance.now();
    const row = a.destinations.byId(KIND, TO); window.__qaRow = row && { label: row.label, sub: row.sub, group: row.group };
    const ok = a.goToTarget(row ? { ...row } : { kind: KIND, id: TO });
    window.__qaOk = ok;
    const tick = () => { window.__qaBeat = performance.now(); const ph = a.travelState?.phase; if (window.__qaPhases.at(-1) !== ph) window.__qaPhases.push(ph); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }, { TO, KIND, MODE });
  const t0 = Date.now(); let walking = false;
  for (let i = 0; i < 90; i++) {
    const r = await Promise.race([
      page.evaluate(() => ({ ok: window.__qaOk, row: window.__qaRow, dest: window.__qaDest && [window.__qaDest.e, window.__qaDest.n], phases: window.__qaPhases, beatAgo: performance.now() - window.__qaBeat, at: (() => { const p = __chicago4d.walker?.state ?? __chicago4d.player; return [Math.round(p.e*10)/10, Math.round(p.n*10)/10]; })() })),
      new Promise((r) => setTimeout(() => r('HUNG'), Number(process.env.QA_HANG_S || 20) * 1000)),
    ]);
    console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(r));
    if (r === 'HUNG') {
      failed = true;
      const paused = new Promise((res) => cdp.once('Debugger.paused', res));
      await cdp.send('Debugger.pause');
      const ev = await Promise.race([paused, new Promise((r) => setTimeout(() => r(null), 30000))]);
      if (!ev) { console.log('could not pause'); break; }
      for (const f of ev.callFrames.slice(0, 30)) console.log('  at', f.functionName || '(anon)', f.url.split('/').slice(-2).join('/') + ':' + (f.location.lineNumber + 1) + ':' + (f.location.columnNumber + 1));
      // sample a few more times
      for (let k = 0; k < 3; k++) {
        await cdp.send('Debugger.resume'); await new Promise((r) => setTimeout(r, 1500));
        const p2 = new Promise((res) => cdp.once('Debugger.paused', res)); await cdp.send('Debugger.pause');
        const e2 = await Promise.race([p2, new Promise((r) => setTimeout(() => r(null), 30000))]);
        if (!e2) break; console.log('  -- sample', k);
        for (const f of e2.callFrames.slice(0, 12)) console.log('  at', f.functionName || '(anon)', f.url.split('/').slice(-2).join('/') + ':' + (f.location.lineNumber + 1) + ':' + (f.location.columnNumber + 1));
      }
      break;
    }
    if (MODE === 'instantly' && process.env.QA_KEY && i === 2 && !walking) {
      walking = true;
      console.log('cards', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.insp-person-card, .popup, #panel')].filter((n) => n.checkVisibility?.()).map((n) => n.className).slice(0, 5))));
      const look = () => page.evaluate(() => { const a = __chicago4d; const ae = document.activeElement; return { active: ae ? `${ae.tagName}#${ae.id}.${String(ae.className).slice(0, 60)}` : null,
        visible: [...document.querySelectorAll('.insp-person-card, .people-card-name, #navigator, .tale-card, #jaunt-panel, .nearby-menu, dialog[open]')].filter((n) => n.checkVisibility?.()).map((n) => `${n.tagName}#${n.id}.${String(n.className).slice(0, 50)}`),
        follow: a.follow?.active ?? a.follow?.state ?? null, travel: a.travelState?.phase, held: a.walker?.state?.held ?? null, flying: a.walker?.state?.flying ?? null, gate: a.framePasses?.().gateOpen ?? null }; });
      console.log('before click', JSON.stringify(await look()));
      if (!process.env.QA_NOCLICK) await page.mouse.click(640, 500).catch(() => {});
      console.log('after click', JSON.stringify(await look()));
      await page.keyboard.down(process.env.QA_KEY || 'w');
      console.log('holding', process.env.QA_KEY || 'w');
      if (process.env.QA_SHOT) await page.screenshot({ path: `${process.env.QA_SHOT}-1-arrived.jpg`, quality: 80 });
    }
    if (MODE === 'instantly' && i > (process.env.QA_KEY ? 25 : 3)) {
      if (process.env.QA_SHOT) await page.screenshot({ path: `${process.env.QA_SHOT}-2-after-w.jpg`, quality: 80 });
      await page.keyboard.up(process.env.QA_KEY || 'w'); console.log('walked without a hang'); break; }
    if (MODE !== 'instantly' && r.phases.length > 1 && r.phases.at(-1) === 'idle') { console.log('arrived/idle', JSON.stringify(await page.evaluate(() => { const p = __chicago4d.walker?.state; return [p.e, p.n]; }))); break; }
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (failed) break;
  }
  console.log('pageerrors', JSON.stringify(errors));
} finally { await browser.close().catch(() => {}); server.close(); }
if (failed) { console.error('QA FAIL: hang'); process.exit(1); }
