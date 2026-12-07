/**
 * qa_sound_walls_t4037.mjs — T-4037: walk into each year's enterable places with sound on and read
 * what the walls do to what is heard (renderers/web/js/sound-walls.js), shut and open, and the
 * same stand with the walls taken away (as dev hears it), with a picture of each stand.
 *
 *   node tools/qa_sound_walls_t4037.mjs <site-root> <out-dir> [--years 1812,1835,1871,1904]
 *        [--viewport desktop|mobile]
 *
 * A diagnostic, not a gate. It serves a PUBLISHED mirror (tools/publish.sh writes site/4d) the way
 * tunnel_shots_1871.mjs does and prints one JSON row per stand and condition.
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
const argv = process.argv.slice(2), flags = {}, positional = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) flags[argv[i]] = argv[++i]; else positional.push(argv[i]); }
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/sound-walls');
const YEARS = (flags['--years'] ?? '1812,1835,1871,1904').split(',');
const VP = flags['--viewport'] === 'mobile' ? { width: 390, height: 780 } : { width: 1280, height: 800 };
const VPN = flags['--viewport'] === 'mobile' ? 'mobile' : 'desktop';
mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ktx2': 'image/ktx2', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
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
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

// In the page: the stands of a year, each { name, inside: [e, n, y?], toggle: thing id, street: [e, n], back: [e, n], look }.
const STANDS_IN_PAGE = `(() => {
  const api = window.__chicago4d, year = api.year ?? new URLSearchParams(location.search).get('year');
  const things = api.interactions?.list ?? [];
  const W = api.soundWalls;
  const placeAt = (e, n, y) => { W.tick({ x: e, y, z: -n }); return W.state.place; };
  const ground = (e, n) => api.terrain.surfaceHeight(e, n);
  const out = [];
  // A door or gate: the point 'deep' metres in from it that the walls read as inside its structure.
  const into = (t, deep) => {
    const [e0, n0] = Array.isArray(t.at) ? t.at : [t.at.e, t.at.n];
    for (let a = 0; a < 360; a += 15) {
      const r = a * Math.PI / 180, e = e0 + Math.sin(r) * deep, n = n0 + Math.cos(r) * deep;
      const p = placeAt(e, n, ground(e, n) + 1.6);
      if (p?.id === t.structureId) {
        const de = e - e0, dn = n - n0, L = Math.hypot(de, dn);
        return { inside: [e, n], out: [-de / L, -dn / L], at: [e0, n0] };
      }
    }
    return null;
  };
  if (year === '1812' || year === '1835') {
    const gate = things.find((t) => t.kind === 'gate' && /palisade|stockade|fort/i.test(t.structureId ?? ''));
    const w = gate && into(gate, 9);
    if (w) out.push({ name: 'fort-gate', toggle: gate.id, inside: w.inside, street: [w.at[0] + w.out[0] * 30, w.at[1] + w.out[1] * 30],
      back: [w.inside[0] - w.out[0] * 60, w.inside[1] - w.out[1] * 60], look: w.out });
  }
  if (year === '1904') {
    const door = things.find((t) => t.kind === 'door' && t.structureId === 'glessner_house' && /front/i.test(t.name ?? ''));
    const w = door && into(door, 1.3);
    if (w) out.push({ name: 'glessner-vestibule', toggle: door.id, door: true, inside: w.inside, street: [w.at[0] + w.out[0] * 22, w.at[1] + w.out[1] * 22],
      back: [w.inside[0] - w.out[0] * 50, w.inside[1] - w.out[1] * 50], look: w.out });
    const coach = things.find((t) => t.kind === 'door' && /coach/i.test(t.name ?? '') && !/:man$/.test(t.id));
    const c = coach && into(coach, 6);
    if (c) out.push({ name: 'coach-house', toggle: coach.id, door: true, inside: c.inside, street: [c.at[0] + c.out[0] * 20, c.at[1] + c.out[1] * 20],
      back: [c.inside[0] - c.out[0] * 40, c.inside[1] - c.out[1] * 40], look: c.out });
  }
  if (year === '1871') {
    const tw = api.tunnels1871?.walk, r = tw?.rivers?.[1];
    if (r) {
      const f = r.f, mid = (r.p0 + r.p1) / 2;
      const y = (s) => tw.floorAt(...f.world(s, r.lanes?.[0] ?? 0), -5) + 1.6;
      out.push({ name: 'lasalle-covered-way', inside: [...f.world(mid, r.lanes?.[0] ?? 0), y(mid)], street: f.world(mid, 30), back: f.world(r.p0 - 40, 0), look: [f.ue, f.un] });
      out.push({ name: 'lasalle-portal', inside: [...f.world(r.p0 + 3, r.lanes?.[0] ?? 0), y(r.p0 + 3)], street: f.world(r.p0 - 40, 0), back: f.world(mid, 30), look: [-f.ue, -f.un] });
    }
  }
  W.tick(api.camera.position);
  return out;
})()`;

const report = {};
for (const year of YEARS) {
  const page = await browser.newPage({ viewport: VP, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { /* fresh */ }
    localStorage.setItem('chicago4d.settings', JSON.stringify({ ...saved, detail: 'balanced', soundChosen: true, soundMaster: 1, soundAmbience: 1, soundEffects: 1, soundMusic: 0, soundNarration: 0 }));
    localStorage.setItem('chicago4d.entered', '1');
  });
  page.setDefaultTimeout(240000);
  const t0 = Date.now();
  await page.goto(`${base}/4d/walk/?year=${year}&time=11:00`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 600000 });
  await page.evaluate(async () => {
    const a = window.__chicago4d;
    for (let i = 0; i < 40 && a.welcome?.state !== 'world'; i++) { a.welcome?.enter?.('spawn'); await new Promise((r) => setTimeout(r, 500)); }
    for (const b of document.querySelectorAll('button')) if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
  });
  await page.waitForTimeout(1500);
  // A tap on the scene: the gesture sound needs.
  await page.mouse.click(VP.width / 2, VP.height / 2);
  await page.waitForFunction(() => !!window.__chicago4d?.sound && !!window.__chicago4d?.soundWalls, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
  const stands = await page.evaluate(STANDS_IN_PAGE);
  const rows = [];
  for (const s of stands) {
    const go = async () => page.evaluate((st) => {
      const api = window.__chicago4d, tw = api.tunnels1871?.walk;
      api.setFly?.(false);
      const yaw = (Math.atan2(st.look[0], st.look[1]) * 180) / Math.PI;
      if (Number.isFinite(st.inside[2]) && tw) tw.arriveAt(st.inside[2] - 1.6);
      api.walker.teleport({ local_e: st.inside[0], local_n: st.inside[1], yaw_deg: yaw, pitch_deg: 0 });
      tw?.arriveAt(null);
    }, s);
    const read = async (label) => {
      await page.waitForTimeout(3500);
      return page.evaluate(([st, label]) => {
        const api = window.__chicago4d, W = api.soundWalls, rec = api.sound?.state?.recorded ?? {};
        const g = (e, n) => ({ x: e, y: api.terrain.surfaceHeight(e, n) + 1.6, z: -n });
        const eye = api.camera.position;
        const r3 = (m) => ({ gain: +m.gain.toFixed(3), hz: Math.round(m.hz) });
        return { label, eye: [+eye.x.toFixed(1), +(-eye.z).toFixed(1), +eye.y.toFixed(1)], walls: W?.state ?? null,
          street: W ? r3(W.heard(g(...st.street))) : null, behind: W ? r3(W.heard(g(...st.back))) : null,
          beds: rec.beds ?? null, city: rec.city ? { gains: rec.city.gains, tops: rec.city.tops } : null,
          context: api.sound?.state?.context ?? null, silent: api.sound?.state?.silent ?? null, errors: rec.errors ?? null };
      }, [s, label]);
    };
    await go();
    const swing = async (id) => { await page.evaluate((i) => window.__chicago4d.interactions.act(i), id);
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false)); await page.waitForTimeout(4500);
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true)); };
    if (s.toggle && s.door) {
      // A house's door: the walk lets the visitor past the leaf only while it is open.
      if ((await page.evaluate((id) => window.__chicago4d.interactions.get(id)?.state, s.toggle)) !== 'open') await swing(s.toggle);
      await go();
      rows.push({ stand: s.name, ...(await read('door open, standing inside')) });
    } else if (s.toggle) {
      const state = await page.evaluate((id) => window.__chicago4d.interactions.get(id)?.state, s.toggle);
      if (state === 'open') { await page.evaluate((id) => window.__chicago4d.interactions.act(id), s.toggle); await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false)); await page.waitForTimeout(4000); await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true)); }
      await go();
      rows.push({ stand: s.name, ...(await read('shut')) });
      await page.evaluate((id) => window.__chicago4d.interactions.act(id), s.toggle);
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false)); await page.waitForTimeout(4000); await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
      await go();
      rows.push({ stand: s.name, ...(await read('open')) });
    } else rows.push({ stand: s.name, ...(await read('inside')) });
    // As dev hears it: no walls.
    const keep = await page.evaluate(() => { const a = window.__chicago4d; a.__walls = a.soundWalls; a.soundWalls = null; return true; });
    rows.push({ stand: s.name, ...(await read('no-walls (dev)')) });
    await page.evaluate(() => { const a = window.__chicago4d; a.soundWalls = a.__walls; });
    const file = path.join(OUT, `${year}-${s.name}-${VPN}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
    for (const r of rows.filter((x) => x.stand === s.name)) console.log(year, JSON.stringify(r));
  }
  // The cost: one tick and eight sources, a hundred times, where the listener stands.
  const cost = await page.evaluate(() => {
    const api = window.__chicago4d, W = api.soundWalls, p = api.camera.position;
    if (!W) return null;
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) { W.tick(p); for (let k = 0; k < 8; k++) W.heard({ x: p.x + 7 * k - 25, y: p.y, z: p.z + 31 - 9 * k }); }
    return { msPerTickWithEightSources: +((performance.now() - t0) / 100).toFixed(3), buckets: W.state.buckets };
  });
  console.log(year, 'cost', JSON.stringify(cost), 'load s', ((Date.now() - t0) / 1000).toFixed(0), 'errors', errors.length);
  report[year] = { rows, cost, errors };
  await page.close();
}
await writeFile(path.join(OUT, `report-${VPN}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
