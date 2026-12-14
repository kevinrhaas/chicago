/**
 * sign_closeup_shots_1871.mjs — stands a walker's distance from 1871 shop boards (T-4120).
 *
 *   node tools/sign_closeup_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light]
 *        [--stands-from FILE] [--match "WINDOW SHADES,SALOON"]
 *
 * A diagnostic, not a gate. It serves a PUBLISHED mirror (the site root that holds 4d/),
 * opens 1871, holds the clock, hides the HUD, and finds the boards to stand at in the scene
 * itself: the lettered sign quads of the 1871 fronts (city-fronts.js `signRanges`), a board
 * whose lettering contains one of the `--match` words first, then a pier board by a door,
 * then the nearest others round the Randolph Street block Kevin photographed (Wabash to
 * Michigan, 2026-12-09). Each stand is 3.2 m out from its board (2.2 m from a pier board, 12 m from a painted wall), square on.
 * The stands are written to `stands-<label>.json`; `--stands-from` replays another run's,
 * so a BEFORE (a site whose walk/js holds the base branch's renderer) and an AFTER are the
 * same poses. 1280x800 and 390x780 at device scale 1.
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

const FLAGS = new Set(['--viewport', '--detail', '--label', '--stands-from', '--match', '--near']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/sign-closeups-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const MATCH = (flags['--match'] ?? 'WINDOW SHADES,SALOON,GROCERIES').split(',').map(s => s.trim()).filter(Boolean);
// Randolph between Wabash and Michigan (local metres), where the owner's screenshot stood
const NEAR = (flags['--near'] ?? '1030,-256').split(',').map(Number);
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ktx2': 'image/ktx2', '.gz': 'application/gzip', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.geojson': 'application/json', '.webmanifest': 'application/manifest+json',
};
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
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

let stands = flags['--stands-from'] ? JSON.parse(await readFile(path.resolve(flags['--stands-from']), 'utf8')) : null;
const report = { label: LABEL, detail: DETAIL, viewports: {} };
for (const vp of WANT_VP) {
  // T-4013: the mobile pose is a phone (coarse pointer), so the app takes its memory-saving path.
  const page = await browser.newPage({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1,
    ...(vp === 'mobile' ? { isMobile: true, hasTouch: true } : {}) });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((d) => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { /* fresh */ }
    localStorage.setItem('chicago4d.settings', JSON.stringify({ ...saved, detail: d }));
    localStorage.setItem('chicago4d.entered', '1');
  }, DETAIL);
  page.setDefaultTimeout(240000);
  await page.goto(`${base}/4d/walk/?year=1871`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 600000 });
  await page.evaluate(() => {
    window.__chicago4d.welcome?.enter?.();
    for (const b of document.querySelectorAll('button')) if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.__chicago4d.setAnimationHold?.(true);
    const style = document.createElement('style');
    style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
    document.head.appendChild(style);
  });
  if (!stands) {
    // the fronts are built round the eye: go to the block first, then read its boards
    await page.evaluate(([e, n]) => { const api = window.__chicago4d; api.setFly?.(false); api.walker.teleport({ local_e: e, local_n: n, yaw_deg: 0 }); }, NEAR);
    await page.waitForTimeout(6000);
    stands = await page.evaluate(([match, near]) => {
      const scene = window.__chicago4d.scene3d, out = [];
      const boards = [];
      scene.traverse((m) => {
        const ranges = m.userData?.signRanges;
        if (!ranges?.length || !m.geometry?.attributes?.position) return;
        m.updateWorldMatrix(true, false);
        const p = m.geometry.attributes.position, nrm = m.geometry.attributes.normal, e = m.matrixWorld.elements;
        for (const r of ranges) {
          if (r.burnt || r.kind === 'landmark') continue;
          let x = 0, y = 0, z = 0, k = 0, y0 = Infinity, y1 = -Infinity;
          for (let v = r.v0; v <= Math.min(r.v1, r.v0 + 3); v++) {
            const px = p.getX(v), py = p.getY(v), pz = p.getZ(v);
            x += e[0] * px + e[4] * py + e[8] * pz + e[12]; y += e[1] * px + e[5] * py + e[9] * pz + e[13]; z += e[2] * px + e[6] * py + e[10] * pz + e[14];
            y0 = Math.min(y0, py); y1 = Math.max(y1, py); k++;
          }
          x /= k; y /= k; z /= k;
          const nx = nrm.getX(r.v0), nz = nrm.getZ(r.v0);
          const text = (r.sign?.lines ?? []).map(l => l.text).join(' / ') || r.sign?.text || '';
          boards.push({ x, y, z, nx, nz, text, kind: r.kind, vertical: !!r.sign?.vertical, h: y1 - y0, d: Math.hypot(x - near[0], -z - near[1]) });
        }
      });
      boards.sort((a, b) => a.d - b.d);
      const pick = [];
      const take = (b, why) => { if (b && !pick.includes(b)) pick.push(Object.assign(b, { why })); };
      for (const word of match) take(boards.find(b => b.d < 250 && b.text.toUpperCase().includes(word) && !b.vertical && b.kind !== 'hanging' && b.kind !== 'wall'), word);
      take(boards.find(b => b.d < 250 && b.vertical), 'pier board');
      take(boards.find(b => b.d < 250 && b.kind === 'hanging'), 'hanging board');
      for (const b of boards) { if (pick.length >= 6) break; if (b.d < 120 && b.kind !== 'hanging') take(b, 'near'); }
      for (const [k, b] of pick.entries()) {
        const len = Math.hypot(b.nx, b.nz) || 1, nx = b.nx / len, nz = b.nz / len;
        // a painted wall advertisement stands high on a party wall: back off far enough to see it
        const back = b.vertical ? 2.2 : b.kind === 'wall' ? 12 : 3.2;
        const se = b.x + nx * back, sn = -(b.z + nz * back);
        const bearing = (Math.atan2(b.x - (b.x + nx * back), -b.z - sn) * 180 / Math.PI + 360) % 360;
        out.push({ name: `${String(k + 1).padStart(2, '0')}-${b.why.toLowerCase().replace(/[^a-z]+/g, '-')}`, why: b.why, text: b.text, kind: b.kind,
          local_e: +se.toFixed(2), local_n: +sn.toFixed(2), yaw_deg: +bearing.toFixed(1), board_y: +b.y.toFixed(2), back });
      }
      return out;
    }, [MATCH, NEAR]);
    await writeFile(path.join(OUT, `stands-${LABEL}.json`), JSON.stringify(stands, null, 2));
  }
  const rows = [];
  for (const t of stands) {
    await page.evaluate((s) => {
      const api = window.__chicago4d;
      api.setFly?.(false);
      api.walker.teleport({ local_e: s.local_e, local_n: s.local_n, yaw_deg: s.yaw_deg, pitch_deg: 0 });
    }, t);
    await page.waitForTimeout(1500);
    await page.evaluate((s) => {
      const api = window.__chicago4d;
      // look at the board from where the eye now stands
      const cam = api.camera ?? null;
      const eyeY = cam ? cam.position.y : null;
      if (eyeY !== null && Number.isFinite(s.board_y)) {
        const pitch = Math.atan2(s.board_y - eyeY, s.back ?? 3.2) * 180 / Math.PI;
        api.walker.teleport({ local_e: s.local_e, local_n: s.local_n, yaw_deg: s.yaw_deg, pitch_deg: Math.max(-20, Math.min(40, pitch)) });
      }
    }, t);
    await page.waitForTimeout(8000);
    // the software renderer draws a frame every second or two: let the close-ups settle (a before
    // site has none, and moves on at once)
    await page.waitForFunction(() => { const c = window.__chicago4d.contextCity?.census?.signCloseups; return !c || c.waiting === 0; }, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(3000);
    const stats = await page.evaluate(() => {
      const api = window.__chicago4d, s = api.stats?.() ?? {};
      return { detail: api.detail, triangles: s.triangles, drawCalls: s.drawCalls, closeups: { ...(api.contextCity?.census?.signCloseups ?? {}) },
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null };
    });
    const file = path.join(OUT, `${t.name}-${vp}-${LABEL}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 240000 });
    rows.push({ stand: t.name, text: t.text, file, ...stats });
    console.log(`${vp} ${t.name} [${stats.detail}] "${t.text}": tris ${stats.triangles} calls ${stats.drawCalls} closeups ${JSON.stringify(stats.closeups)}`);
  }
  report.viewports[vp] = { stands: rows, errors };
  if (errors.length) console.log(`${vp} pageerrors:`, errors.slice(0, 3));
  await page.close();
}
await writeFile(path.join(OUT, `report-${LABEL}-${DETAIL}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
