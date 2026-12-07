/**
 * Free roam starting places (1871): render candidate stands in the published app and shoot
 * each, so the list is picked by eye. Also shoots the chosen starts as a visitor arrives
 * (Home > Free roam with a start picked) for the PR.
 *   node tools/qa_roam_starts.mjs <site-root> <out-dir> [--viewport desktop|mobile|both]
 *        [--detail full|balanced|light] [--only name,name] [--mode candidates|starts|home|before|roams] [--year 1871]
 * <site-root> is the folder holding 4d/ (the repo's site/ after tools/publish.sh).
 */
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const root = execSync('npm root -g').toString().trim();
    ns = await import(path.join(root, 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();
const FLAGS = new Set(['--round', '--viewport', '--detail', '--only', '--mode', '--year', '--label']);
const argv = process.argv.slice(2), positional = [], flags = {};
for (let i = 0; i < argv.length; i++) { if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; } positional.push(argv[i]); }
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/roam-starts');
const DETAIL = flags['--detail'] ?? null;
const MODE = flags['--mode'] ?? 'candidates';
const YEAR = flags['--year'] ?? '1871';
const LABEL = flags['--label'] ?? MODE;
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'desktop') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport'] ?? 'desktop'];
mkdirSync(OUT, { recursive: true });

// A candidate is a Go to row ({ target: [kind, id] }, stood where Go to stands) or a stand
// ({ walk: { local_e, local_n, yaw_deg, pitch_deg } }).
const S = (id) => ({ name: id.replace(/_1871$/, ''), target: ['structure', id] });
const P = (id) => ({ name: id.replace(/[:]/g, '-'), target: ['place', id] });
const A = (id) => ({ name: `anchor-${id}`, target: ['anchor', id] });
// `look`: a walker's stand [e, n] and what it looks at [e, n, height m] (pitch from the eye's 1.6 m).
const L = (name, eye, at, id = null) => ({ name, look: { eye, at, id } });
const ROUND2 = [
  L('river-mouth-a', [1450, 40], [1800, 140, 8]),
  L('river-mouth-b', [1300, 60], [1700, 120, 6]),
  L('river-mouth-c', [1600, 60], [1780, 130, 8]),
  L('ball-inside-s', [1190, -320], [1190, -410, 4], 'white_stockings_ball_grounds_1871'),
  L('ball-inside-n', [1190, -375], [1190, -280, 4], 'white_stockings_ball_grounds_1871'),
  L('depot-michigan-lake', [1130, -125], [1290, -110, 12], 'great_central_depot_1871'),
  L('depot-lake-street', [1000, -113], [1290, -113, 10], 'great_central_depot_1871'),
  L('clark-bridge-east', [577, 0], [900, 10, 6]),
  L('state-bridge-east', [827, 10], [1150, 40, 6]),
  L('tremont-nw2', [684, -94], [732, -153, 12], 'tremont_house_1871'),
  L('crosbys-sw2', [712, -405], [768, -357, 15], 'crosbys_opera_house_1871'),
];
const CANDIDATES = [
  L('court-house-se', [586, -399], [520, -329, 16], 'cook_county_court_house_1871'),
  L('court-house-nw', [452, -250], [520, -329, 16], 'cook_county_court_house_1871'),
  L('palmer-se', [848, -905], [807, -857, 14], 'palmer_house_1871'),
  L('field-leiter-s', [836, -470], [867, -372, 14], 'field_leiter_1871'),
  L('crosbys-sw', [735, -399], [768, -357, 15], 'crosbys_opera_house_1871'),
  L('tremont-nw', [690, -100], [732, -153, 12], 'tremont_house_1871'),
  L('sherman-se', [590, -262], [541, -220, 12], 'sherman_house_1871'),
  L('chamber-nw', [455, -398], [489, -435, 14], 'chamber_of_commerce_1871'),
  L('depot-from-park', [1160, -235], [1290, -170, 12], 'great_central_depot_1871'),
  L('ball-grounds-nw', [1128, -260], [1190, -344, 6], 'white_stockings_ball_grounds_1871'),
  L('water-tower-se', [1168, 1080], [1132, 1154, 20], 'chicago_water_tower_1871'),
  L('holy-name-s', [850, 940], [860, 1013, 14], 'holy_name_cathedral_1871'),
  L('terrace-row-park', [1165, -1100], [1105, -1152, 10], 'terrace_row_1871'),
  L('grand-pacific-se', [590, -962], [525, -922, 14], 'grand_pacific_hotel_1871'),
  L('post-office-se', [720, -700], [685, -639, 12], 'post_office_custom_house_1871'),
  L('state-north-madison', [840, -545], [840, -300, 6]),
  ...['landmark:north_pier_1871', 'park:lake_park_1871', 'bridge:state_street_bridge', 'bridge:rush_street_bridge',
    'bridge:clark_street_bridge', 'docks:main_stem_right'].map(P),
  ...['sunday_lake_street', 'sunday_water_tower', 'fire_the_sands', 'sunday_van_buren_bridge'].map(A),
];
const POOL = flags['--round'] === '2' ? ROUND2 : CANDIDATES;
const only = flags['--only'] ? new Set(flags['--only'].split(',')) : null;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm',
  '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  try {
    if (file.endsWith('/')) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('nope'); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const report = { mode: MODE, year: YEAR, viewports: {} };
for (const vp of WANT_VP) {
  const mobile = vp === 'mobile';
  const page = await browser.newPage(mobile ? { viewport: VIEWPORTS.mobile, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: VIEWPORTS.desktop, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((d) => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { /* fresh */ }
    if (d) localStorage.setItem('chicago4d.settings', JSON.stringify({ ...saved, detail: d }));
    localStorage.setItem('chicago4d.entered', '1');
  }, DETAIL);
  page.setDefaultTimeout(600000);
  await page.goto(`${base}/4d/walk/?year=${YEAR}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 900000, polling: 1000 });
  const rows = [];
  if (MODE === 'home') {
    // Home as the visitor sees it, with the starting-place choice.
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(OUT, `home-${vp}-${LABEL}.jpg`), type: 'jpeg', quality: 86 });
    const sel = await page.$('#roam-start');
    if (sel) {
      await sel.click().catch(() => {});
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, `home-${vp}-picker-${LABEL}.jpg`), type: 'jpeg', quality: 86 });
      await page.keyboard.press('Escape').catch(() => {});
    }
    report.viewports[vp] = { errors, starts: await page.evaluate(() => window.__chicago4d.roamStarts?.list?.() ?? null) };
    await page.close();
    continue;
  }
  if (MODE === 'roams') {
    // T-4046: the Great Fire and After the fire from a chosen start, picked on Home's selects
    // as a visitor would (--only fire:court-house,after:tribune).
    const want = [...(only ?? new Set(['fire:court-house', 'after:tribune']))].map((x) => x.split(':'));
    await page.waitForFunction(() => document.getElementById('roam-start-after'), null, { timeout: 120000 }).catch(() => {});
    for (const [roam, id] of want) {
      await page.evaluate(([roam, id]) => {
        const a = window.__chicago4d;
        if (a.welcome.state !== 'welcome') a.welcome.show?.();
        const sel = document.getElementById(`roam-start-${roam}`);
        sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true }));
      }, [roam, id]);
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `home-${roam}-${id}-${vp}-${LABEL}.jpg`), type: 'jpeg', quality: 86 });
      await page.evaluate((roam) => {
        document.getElementById(roam === 'fire' ? 'welcome-fire' : 'welcome-after-fire')?.click();
        for (const b of document.querySelectorAll('button')) if (/got it/i.test(b.textContent ?? '')) b.click();
      }, roam);
      await page.waitForTimeout(25000);
      await page.evaluate(() => { window.__chicago4d.fire?.engine?.setRate?.(0); window.__chicago4d.streetTrees?.settle?.(); });
      await page.waitForTimeout(4000);
      const file = path.join(OUT, `roam-${roam}-${id}-${vp}-${LABEL}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 300000 });
      const at = await page.evaluate(() => ({ e: Math.round(window.__chicago4d.walker.state.e), n: Math.round(window.__chicago4d.walker.state.n) }));
      rows.push({ roam, id, file, at });
      console.log(vp, roam, id, JSON.stringify(at));
      await page.evaluate(() => document.getElementById('btn-start')?.click());
      await page.waitForTimeout(1500);
    }
    report.viewports[vp] = { rows, errors };
    await page.close();
    continue;
  }
  if (MODE === 'before') {
    // Every way in but Home's Free roam keeps the scene's spawn: where Free roam started before.
    await page.evaluate(() => {
      window.__chicago4d.welcome.enter('spawn');
      for (const b of document.querySelectorAll('button')) if (/got it/i.test(b.textContent ?? '')) b.click();
    });
    await page.waitForTimeout(9000);
    await page.evaluate(() => window.__chicago4d.streetTrees?.settle?.());
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, `spawn-${vp}-${LABEL}.jpg`), type: 'jpeg', quality: 86, timeout: 300000 });
    report.viewports[vp] = { errors };
    await page.close();
    continue;
  }
  if (MODE === 'starts') {
    const list = await page.evaluate(() => window.__chicago4d.roamStarts?.list?.() ?? []);
    for (const s of list.filter((s) => !only || only.has(s.id))) {
      const ok = await page.evaluate((id) => {
        const a = window.__chicago4d;
        if (a.welcome.state !== 'welcome') { a.welcome.show?.(); }
        a.roamStarts.pick(id);
        document.getElementById('home-roam')?.click();
        for (const b of document.querySelectorAll('button')) if (/got it/i.test(b.textContent ?? '')) b.click();
        return { state: a.welcome.state, at: { e: Math.round(a.walker.state.e), n: Math.round(a.walker.state.n) } };
      }, s.id);
      await page.waitForTimeout(9000);
      await page.evaluate(() => window.__chicago4d.streetTrees?.settle?.());
      await page.waitForTimeout(1500);
      const file = path.join(OUT, `start-${s.id}-${vp}-${LABEL}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 300000 });
      const stats = await page.evaluate(() => ({ tris: window.__chicago4d.stats?.()?.triangles, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }));
      rows.push({ id: s.id, file, ...ok, ...stats });
      console.log(vp, s.id, JSON.stringify(ok), JSON.stringify(stats));
      await page.evaluate(() => document.getElementById('btn-start')?.click());
      await page.waitForTimeout(800);
    }
    report.viewports[vp] = { rows, errors };
    await page.close();
    continue;
  }
  await page.evaluate(() => {
    window.__chicago4d.welcome?.enter?.('spawn');
    for (const b of document.querySelectorAll('button')) if (/got it/i.test(b.textContent ?? '')) b.click();
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
    document.head.appendChild(style);
  });
  for (const c of POOL.filter((c) => !only || only.has(c.name))) {
    const at = await page.evaluate((c) => {
      const a = window.__chicago4d;
      a.setFly?.(false);
      if (c.walk) { a.walker.teleport(c.walk); return c.walk; }
      if (c.look) {
        const { eye: [e0, n0], at: [te, tn, th], id } = c.look;
        const r = a.router;
        // The nearest open stand (within 20 m) with a clear view of the subject.
        const ok = (x, z) => !r?.blockedAt?.(x, z) && !a.terrain?.isWater?.(x, z) && (r?.clearView?.(x, z, te, tn, id) ?? true);
        let e = e0, n = n0, moved = 0;
        if (!ok(e, n)) {
          search: for (let k = 1; k <= 20; k += 1) for (let q = 0; q < 16; q += 1) {
            const ang = (q / 16) * Math.PI * 2, x = e0 + Math.sin(ang) * k, z = n0 + Math.cos(ang) * k;
            if (ok(x, z)) { e = x; n = z; moved = k; break search; }
          }
        }
        const d = Math.hypot(te - e, tn - n);
        const pose = { local_e: e, local_n: n, yaw_deg: (Math.atan2(te - e, tn - n) * 180 / Math.PI + 360) % 360,
          pitch_deg: Math.atan2(th - 1.6, d) * 180 / Math.PI };
        a.walker.teleport(pose);
        return { ...pose, moved, blocked: !!r?.blockedAt?.(e, n), clear: r?.clearView?.(e, n, te, tn, id) ?? null };
      }
      const [kind, id] = c.target;
      const t = a.destinations.byId(kind, id);
      if (!t) return null;
      const r = a.destinations.resolve(t, { card: false });
      if (!r) return null;
      const s = r.standOff;
      if (Number.isFinite(s.altitude_m) || Number.isFinite(t.altitude_m)) a.setFly?.(true);
      // Go to frames a building (applyFraming); here: face its middle, a little up.
      const faceIt = r.structureId && Number.isFinite(r.e) && Number.isFinite(r.n) && Math.hypot(r.e - s.e, r.n - s.n) > 1;
      const yaw = faceIt ? (Math.atan2(r.e - s.e, r.n - s.n) * 180 / Math.PI + 360) % 360 : (s.yaw_deg ?? r.yaw_deg ?? t.yaw_deg ?? 0);
      const pose = { local_e: s.e, local_n: s.n, yaw_deg: yaw, pitch_deg: faceIt ? 8 : (s.pitch_deg ?? r.pitch_deg ?? t.pitch_deg ?? 0),
        ...(Number.isFinite(t.altitude_m) ? { altitude_m: t.altitude_m } : {}) };
      a.walker.teleport(pose);
      return { ...pose, struct: r.structureId ?? null, ce: r.e, cn: r.n };
    }, c);
    if (!at) { console.log('skip', c.name); continue; }
    await page.waitForTimeout(5000);
    await page.evaluate(() => window.__chicago4d.streetTrees?.settle?.());
    await page.waitForTimeout(800);
    const file = path.join(OUT, `${c.name}-${vp}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 80, timeout: 300000 });
    rows.push({ name: c.name, at, file });
    console.log(vp, c.name, JSON.stringify(at));
  }
  report.viewports[vp] = { rows, errors };
  if (errors.length) console.log(vp, 'pageerrors', errors.slice(0, 3));
  await page.close();
}
await writeFile(path.join(OUT, `report-${LABEL}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
