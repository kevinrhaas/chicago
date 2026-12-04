// T-3993: Go to's places drawn by layers, in the published 1871 app: the list for a search
// (tunnel, dock, depot), every place resolved to a stand the router calls open, and arrivals.
//   node tools/qa_goto_places_t3993.mjs            (after tools/publish.sh)
//   QA_PHONE=1 for 390x780 (touch). QA_BEFORE=1 serves no places file (dev before T-3993).
//   QA_SCENE=1904, QA_ARRIVE="id,id" (place ids to go to instantly), QA_SEARCH="tunnel,dock".
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('/opt/node-tools/node_modules/playwright/index.mjs')); }
const site = path.resolve(root, process.env.QA_SITE || '../../site/4d');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'goto-places-3993');
const PHONE = !!process.env.QA_PHONE, BEFORE = !!process.env.QA_BEFORE, SCENE = process.env.QA_SCENE || '1871';
const tag = `${SCENE}-${PHONE ? 'phone' : 'desktop'}-${BEFORE ? 'before' : 'after'}`;
const SEARCH = (process.env.QA_SEARCH ?? 'tunnel').split(',').filter(Boolean);
const ARRIVE = (process.env.QA_ARRIVE ?? '').split(',').filter(Boolean);
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (BEFORE && url.includes('/data/goto/')) { res.writeHead(404); res.end('missing'); return; }
  let p = path.join(site, url);
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, proxy, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-certificate-errors'] });
const shot = async (page, name) => { await page.screenshot({ path: path.join(out, `${tag}-${name}.jpg`), quality: 82, timeout: 300000 }); console.log(`shot ${tag}-${name}`); };
let failed = false;
try {
  const context = await browser.newContext(PHONE ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, ignoreHTTPSErrors: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
  const page = await context.newPage(); page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/${SCENE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 900000, polling: 1000 });
  await page.evaluate(() => { const a = __chicago4d; a.welcome.enter('spawn'); document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click(); a.renderer.setAnimationLoop(null); a.step(); });
  // Every place: resolved to a stand, and the router calls it open.
  const audit = await page.evaluate(() => {
    const a = __chicago4d, d = a.destinations;
    const rows = d.targets.filter((t) => t.kind === 'place');
    const bad = [], nudged = [];
    for (const t of rows) {
      const r = d.resolve(t);
      if (!r) { bad.push(`${t.id}: no stand`); continue; }
      if (a.router?.blockedAt?.(r.standOff.e, r.standOff.n)) bad.push(`${t.id}: router-blocked`);
      const moved = Math.hypot(r.standOff.e - t.e, r.standOff.n - t.n);
      // Something the router draws since (a tree, a lamp, a pier's crib) moves a stand to the
      // nearest open spot; a few metres is that working, further is a stand worth rebuilding.
      if (moved > 4) bad.push(`${t.id}: nudged ${moved.toFixed(1)} m`); else if (moved > 0.01) nudged.push(`${t.id}: ${moved.toFixed(1)} m`);
    }
    return { places: rows.length, bad, nudged };
  });
  console.log('audit', JSON.stringify(audit));
  const openGoTo = async (q) => page.evaluate(async (q) => {
    const a = __chicago4d; await a.navigator.select('jaunts'); a.jauntsApp.segment('goto');
    const s = document.getElementById('welcome-search'); s.value = q; s.dispatchEvent(new Event('input', { bubbles: true }));
    document.activeElement?.blur?.(); a.step();
    return [...document.querySelectorAll('.welcome-destination')].slice(0, 12).map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  }, q);
  for (const q of SEARCH) {
    const rows = await openGoTo(q);
    console.log(`search "${q}"`, JSON.stringify(rows.slice(0, 8)), await page.evaluate(() => document.getElementById('welcome-message')?.textContent ?? ''));
    await page.waitForTimeout(300);
    await shot(page, `list-${q}`);
  }
  for (const id of ARRIVE) {
    const res = await page.evaluate((id) => {
      const a = __chicago4d; a.setTravelMode('instantly');
      const row = a.destinations.byId('place', id);
      const ok = a.goToTarget({ kind: 'place', id });
      for (let i = 0; i < 6; i++) { a.streetTrees?.update?.(0, a.camera); a.step(); }
      const p = a.player;
      return { ok, label: row?.label, at: [Math.round(p.e * 10) / 10, Math.round(p.n * 10) / 10], want: row ? [row.e, row.n] : null,
        blocked: !!a.router?.blockedAt?.(p.e, p.n), bearing: Math.round(p.bearingDeg) };
    }, id);
    console.log('arrive', JSON.stringify(res));
    if (!res.ok || res.blocked) failed = true;
    await page.evaluate(async () => { const a = __chicago4d; a.hud?.setPanel?.(false); document.getElementById('nav-close')?.click(); await a.navigator?.collapse?.(); for (let i = 0; i < 30; i++) { a.step(); await new Promise((r) => setTimeout(r, 30)); } });
    await shot(page, `at-${id.replace(/[^a-z0-9]+/gi, '-')}`);
  }
  // A walked ride: from the LaSalle tunnel's south entrance to a place on the same bank (QA_WALK_TO,
  // St. Mary's by default). A ride south past Washington Street stalls at the tunnel's cut for a
  // structure too (Parmelee's stables, 2026-12-04), so it is not a place's to pass.
  if (SCENE === '1871' && !BEFORE && process.env.QA_WALK) {
    // QA_WALK_CMP names a structure to walk to the same way, to tell a place's ride from a ride's.
    const walks = [{ kind: 'place', id: process.env.QA_WALK_TO || 'landmark:st_marys_madison_wabash_1871' }];
    if (process.env.QA_WALK_CMP) walks.push({ kind: 'structure', id: process.env.QA_WALK_CMP });
    for (const target of walks) {
      const walked = await page.evaluate(async (target) => {
        const a = __chicago4d; a.setTravelMode('instantly');
        a.goToTarget({ kind: 'place', id: 'lasalle_street_tunnel_1871:south_entrance' }); a.step();
        a.setTravelMode('walk');
        const ok = a.goToTarget(target);
        const to = a.travel?.destinationOf?.(a.destinations.resolve(a.destinations.byId(target.kind, target.id)) ?? target) ?? null;
        // The route is planned off the frame, so step a second at a time and yield between.
        let moving = false; const phases = [];
        for (let i = 0; i < 900; i++) {
          const phase = a.travelState.phase;
          if (phases.at(-1) !== phase) phases.push(phase);
          if (phase !== 'idle') moving = true; else if (moving) break;
          a.travelSimulate(1, 1 / 30);
          await new Promise((r) => setTimeout(r, 0));
        }
        a.step();
        const p = a.walker?.state ?? a.player;
        return { target, ok, flew: phases.includes('ascending'), phases, said: document.getElementById('hint')?.textContent ?? null,
          at: [Math.round(p.e), Math.round(p.n)], off: to ? Math.round(Math.hypot(p.e - to.e, p.n - to.n) * 10) / 10 : null };
      }, target);
      console.log('walked', JSON.stringify(walked));
      if (target.kind === 'place' && (!walked.ok || walked.flew || !(walked.off <= 6))) failed = true;
    }
  }
  if (audit.bad.length && !BEFORE) failed = true;
  console.log('pageerrors', JSON.stringify(errors));
  if (errors.length) failed = true;
} finally {
  await browser.close(); server.close();
}
if (failed) { console.error('QA FAIL'); process.exit(1); }
