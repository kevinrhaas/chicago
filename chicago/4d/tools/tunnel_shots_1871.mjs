/**
 * tunnel_shots_1871.mjs — the fixed stands T-3887 judges the 1871 river tunnels, the Lake Tunnel
 * and the crib from: down each open approach from the street and from above, at a portal's
 * arches, inside a covered way, at the Lake Tunnel's marble block, riding the tunnel railway, at
 * the shore shaft and over the crib.
 *
 *   node tools/tunnel_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b]
 *        [--before-from DIR] [--time HH:MM]
 *
 * `--before-from DIR` serves DIR/main.js, DIR/walker.js and DIR/crowd.js (the base branch's,
 * from `git show`) in place of the published ones and refuses data/tunnels, so a BEFORE frame
 * is shot from the same published mirror as the AFTER one. Only the stands above ground mean
 * anything before (`above: true`).
 *
 * A diagnostic, not a gate. It serves a PUBLISHED mirror (tools/publish.sh writes site/4d) the way
 * street_dress_shots_1871.mjs does, 1280x800 and 390x780 at device scale 1, and prints the
 * renderer's stats and the tunnel layer's at every stand.
 */
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { mkdirSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTunnelWalk } from '../renderers/web/js/tunnels-1871-walk.js';
import { routeFor } from '../renderers/web/js/transport-loop.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const root = execSync('npm root -g').toString().trim();
    ns = await import(path.join(root, 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label', '--before-from', '--time']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/tunnels-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// The stands, worked out in each tunnel's own frame from the generated document.
const doc = JSON.parse(readFileSync(path.join(HERE, '../data/tunnels/1871.json'), 'utf8'));
const walk = createTunnelWalk(doc);
const [wash, lasalle] = walk.rivers;
const bearingOf = (f, dir = 1) => ((Math.atan2(f.ue * dir, f.un * dir) * 180) / Math.PI + 360) % 360;
const at = (r, s, x) => r.f.world(s, x);
const stand = (name, [e, n], yaw, pitch, extra = {}) => ({ name, local_e: +e.toFixed(2), local_n: +n.toFixed(2), yaw_deg: +yaw.toFixed(1), pitch_deg: pitch, ...extra });
const lt = walk.lake;
const STANDS = [
  // Down LaSalle Street's south approach from the street, and from over it.
  stand('lasalle-south-street', at(lasalle, -14, 2.2), bearingOf(lasalle.f), -9, { above: true }),
  stand('lasalle-south-above', at(lasalle, -34, 0), bearingOf(lasalle.f), -30, { above: true, altitude_m: 20 }),
  // At the portal's two arches, on the ramp.
  stand('lasalle-portal', at(lasalle, lasalle.p0 - 26, -1.2), bearingOf(lasalle.f), 4, { y: walk.floorAt(...at(lasalle, lasalle.p0 - 26, -1.2), 0) }),
  // In the covered way, the east roadway, the gas lamps along it.
  stand('lasalle-covered-way', at(lasalle, 205, lasalle.lanes[0]), bearingOf(lasalle.f), 0, { y: walk.floorAt(...at(lasalle, 205, lasalle.lanes[0]), -5) }),
  // Washington Street's east approach, the Andreas engraving's view from Franklin Street.
  stand('washington-east-street', at(wash, -10, -2.5), bearingOf(wash.f), -8, { above: true }),
  stand('washington-east-above', at(wash, -30, -10), bearingOf(wash.f) + 10, -22, { above: true, altitude_m: 18 }),
  // The shore shaft's headframe at the water works.
  stand('lake-shore-shaft', [walk.shafts[0].at[0] - 9, walk.shafts[0].at[1] - 7], 52, -4, { above: true }),
  // In the Lake Tunnel at the marble block, and riding the car with its mule ahead.
  stand('lake-tunnel-keystone', lt.frame.world(doc.lake_tunnel.keystone_s - 3.2, 0.18), bearingOf(lt.frame) + 22, -2, { y: lt.floor(doc.lake_tunnel.keystone_s - 3.2) }),
  stand('lake-tunnel-ride', lt.frame.world(1500, 0), bearingOf(lt.frame), -6, { ride: 1500 }),
  // The crib from the water, and on its deck.
  stand('crib-from-lake', [walk.crib.at[0] - 70, walk.crib.at[1] - 38], 61, -2, { above: true, altitude_m: 6 }),
  stand('crib-above', [walk.crib.at[0] - 55, walk.crib.at[1] - 50], 45, -20, { above: true, altitude_m: 32 }),
  // On the crib's deck at its door, the house and cupola over it.
  // In the deck's lakeward angle, looking back along one side past the house's corner.
  ((b) => stand('crib-deck', [walk.crib.at[0] + 13.2 * Math.sin(b), walk.crib.at[1] + 13.2 * Math.cos(b)], (b * 180) / Math.PI + 180 + 30, -2, { y: doc.crib.top_y }))((doc.crib.angle_bearing_deg * Math.PI) / 180),
  // Washington Street's foot passage: its stair's house on the Market Street walk, down the
  // winding stair, and along the passage under the river.
  ...walk.passages.flatMap((p) => {
    const [east] = p.stairs, f = p.r.f;
    const out = [];
    const [he, hn] = f.world(east.s - 9, p.side * (p.xc + 1.6));
    out.push(stand('washington-stair-head', [he, hn], bearingOf(f) - 8 * p.side, -6, { above: true }));
    const a = east.door + east.hand * Math.PI * 1.2, rad = 1.0;
    const sp = [east.at[0] + (Math.cos(a) * f.ue + Math.sin(a) * f.we) * rad, east.at[1] + (Math.cos(a) * f.un + Math.sin(a) * f.wn) * rad];
    const ty = walk.stairFloor(east, a, east.yTop - east.pitch * 0.6);
    // Looking down the stair: across the newel, turned the way the stair winds on.
    const toC = [east.at[0] - sp[0], east.at[1] - sp[1]];
    const look = ((Math.atan2(toC[0], toC[1]) * 180) / Math.PI + east.hand * 50 + 360) % 360;
    out.push(stand('washington-stair-down', sp, look, -38, { y: ty }));
    const sm = (p.s0 + p.s1) / 2 + 30;
    out.push(stand('washington-foot-passage', f.world(sm, p.side * (p.xc - 0.5)), bearingOf(f, -1), 0, { y: p.floor(sm) }));
    return out;
  }),
  // The Man at the Crib, by the house door, from the deck.
  ((k) => {
    if (!k) return null;
    // Looking at him, the house beside him.
    const eye = walk.house.frame.world(-walk.house.d / 2 - 4.9, -3.2), p = k.placement;
    const yaw = (Math.atan2(p.local_e - eye[0], p.local_n - eye[1]) * 180) / Math.PI + 12;
    return stand('crib-keeper', eye, (yaw + 360) % 360, -3, { y: doc.crib.top_y, people: true });
  })(walk.keeperInstance()),
  // The hotel baggage wagon coming down LaSalle Street's south approach into the arches (its
  // round put there for the picture: `team`).
  stand('team-lasalle-cut', at(lasalle, lasalle.p0 - 12, 2.4), bearingOf(lasalle.f, -1) - 6, -5, { y: walk.floorAt(...at(lasalle, lasalle.p0 - 12, 2.4), 0), team: lasalle.p0 - 34 }),
  // The fire night at 1:40 a.m.: the crowd down LaSalle Street's approach and into the arches.
  stand('lasalle-fire-night', at(lasalle, lasalle.p0 - 40, 2.2), bearingOf(lasalle.f), 0, { y: walk.floorAt(...at(lasalle, lasalle.p0 - 40, 2.2), 0), fire: '1871-10-09T01:40' }),
];
const only = flags['--stands'] ? new Set(flags['--stands'].split(',')) : null;
const ALL = STANDS.filter(Boolean);
let shots = only ? ALL.filter((s) => only.has(s.name)) : ALL;
if (flags['--before-from']) shots = shots.filter((s) => s.above);

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.gz': 'application/gzip',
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
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });

const report = { label: LABEL, detail: DETAIL, stands: shots, viewports: {} };
for (const vp of WANT_VP) {
  const page = await browser.newPage({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && /tunnel/i.test(m.text())) errors.push(m.text()); });
  await page.addInitScript((d) => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { /* fresh */ }
    localStorage.setItem('chicago4d.settings', JSON.stringify({ ...saved, detail: d }));
    localStorage.setItem('chicago4d.entered', '1');
  }, DETAIL);
  if (flags['--before-from']) {
    const dir = path.resolve(flags['--before-from']);
    for (const f of ['main.js', 'walker.js', 'crowd.js']) {
      const body = await readFile(path.join(dir, f));
      await page.route(`**/walk/js/${f}*`, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body }));
    }
    await page.route('**/data/tunnels/**', (route) => route.fulfill({ status: 404, body: 'nope' }));
  }
  // A team stand: the tunnel team's round starts at that place in its approach (northbound).
  const teamStand = shots.find((s) => s.team);
  if (teamStand && !flags['--before-from']) {
    const loops = JSON.parse(readFileSync(path.join(HERE, '../data/transport/driven/loops.json'), 'utf8'));
    const row = loops.rows.find((r) => r.scene === '1871' && r.tunnel_floor);
    const route = routeFor(row.route);
    let best = 0, bd = Infinity;
    for (let d = 0; d < route.length; d += 0.5) {
      const q = route.at(d), { s, x } = lasalle.f.local(q.e, q.n);
      const north = Math.sin(q.yaw) * lasalle.f.ue - Math.cos(q.yaw) * lasalle.f.un > 0;
      if (north && Math.abs(x) < 4 && Math.abs(s - teamStand.team) < bd) { bd = Math.abs(s - teamStand.team); best = d; }
    }
    row.initial_distance_m = best;
    const body = JSON.stringify(loops);
    await page.route('**/data/transport/driven/loops.json*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body }));
  }
  page.setDefaultTimeout(240000);
  const time = flags['--time'] ? `&time=${flags['--time']}` : '';
  await page.goto(`${base}/4d/walk/?year=1871${time}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 600000 });
  // Into the town past the welcome (as tools/qa_fire_crowd_t3816.mjs does): until then the town
  // is held, and the crowd never reads where the visitor is.
  await page.evaluate(async () => {
    const a = window.__chicago4d;
    for (let i = 0; i < 40 && a.welcome?.state !== 'world'; i++) { a.welcome?.enter?.('spawn'); await new Promise((r) => setTimeout(r, 500)); }
    for (const b of document.querySelectorAll('button')) if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.__chicago4d.setAnimationHold?.(true);
    const style = document.createElement('style');
    style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
    document.head.appendChild(style);
  });
  const rows = [];
  for (const t of shots) {
    if (t.fire) {
      await page.evaluate(async (iso) => { await window.__chicago4d.fire?.set?.(iso); window.__chicago4d.fire?.warm?.(8); }, t.fire);
      await page.waitForTimeout(6000);
    }
    const where = await page.evaluate((s) => {
      const api = window.__chicago4d, tw = api.tunnels1871?.walk;
      api.setFly?.(false);
      if (tw && !s.ride) tw.ride.active = false;
      if (s.ride && tw) {
        tw.startRide('shore'); tw.ride.s = s.ride; tw.stepRide(0.001);
        api.walker.teleport({ local_e: tw.ride.seat[0], local_n: tw.ride.seat[1], yaw_deg: s.yaw_deg, pitch_deg: s.pitch_deg });
      } else {
        if (Number.isFinite(s.y) && tw) tw.arriveAt(s.y);
        api.walker.teleport(s);
        tw?.arriveAt(null);
      }
      api.tunnels1871?.update?.(0.016, api.camera ?? null);
      return { y: api.walker.state.groundY, flying: api.walker.state.flying };
    }, t);
    if (t.team) {
      // The team is built near the visitor and drives on: run frames until it is there.
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false));
      for (let i = 0; i < 90; i++) {
        const built = await page.evaluate(() => { const a = window.__chicago4d; for (let j = 0; j < 3; j++) a.step?.();
          return (a.townTransport?.actors ?? []).length || !!a.townTransport?.actorById?.('hotel_baggage_wagon_wells_1871'); });
        await page.waitForTimeout(700);
        if (built && i > 12) break;
      }
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
    }
    if (t.people) {
      // A figure is only placed in range and dressed over some frames (held, nobody is updated).
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false));
      // Until every figure in range has its body (its cloth is worked in turn), up to 3 minutes.
      for (let i = 0; i < 360; i++) {
        const dressed = await page.evaluate(() => { const a = window.__chicago4d; for (let j = 0; j < 4; j++) a.step?.();
          return (a.humans?.actors ?? []).every((x) => !x.inRange || !!x.body); });
        await page.waitForTimeout(500);
        if (dressed && i >= 8) break;
      }
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
    }
    if (t.fire) {
      // The crowd reads its sources, loads its bodies and bakes its cards over some frames: run
      // them (as tools/qa_fire_crowd_t3816.mjs does), then hold.
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false));
      for (let i = 0; i < 40; i++) {
        await page.evaluate(() => { const a = window.__chicago4d; for (let j = 0; j < 4; j++) a.step?.(); });
        await page.waitForTimeout(500);
      }
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
    }
    await page.waitForTimeout(4000);
    const stats = await page.evaluate(() => {
      const api = window.__chicago4d, s = api.stats?.() ?? {};
      return { triangles: s.triangles, drawCalls: s.drawCalls, tunnels: api.tunnels1871?.stats ?? null };
    });
    const file = path.join(OUT, `${t.name}-${vp}-${LABEL}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 240000 });
    rows.push({ stand: t.name, file, ground: where, ...stats });
    console.log(`${vp} ${t.name}: ground ${where.y?.toFixed?.(2)} tris ${stats.triangles} calls ${stats.drawCalls} tunnels ${JSON.stringify(stats.tunnels)}`);
  }
  if (shots.some((s) => s.ride)) await page.evaluate(() => { const tw = window.__chicago4d.tunnels1871?.walk; if (tw) tw.ride.active = false; });
  report.viewports[vp] = { stands: rows, errors };
  if (errors.length) console.log(`${vp} pageerrors:`, errors.slice(0, 5));
  await page.close();
}
await writeFile(path.join(OUT, `report-${LABEL}-${DETAIL}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
