// Capture a landmark from the published tree. Usage after tools/publish.sh:
// node tools/shoot_landmark_interior_1871.mjs OUT [mobile|desktop] [parquet,box,...] [palmer|sherman|tremont|<landmark id>]
// For a hotel, use room ids or "all" for a view in every room.
// QUERY=generated=0 draws the furniture collection's pieces procedurally (a "before", T-4580).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { standInNarrationIndex } from './audio_smoke_replay.mjs';
import { standInFurnitureMedia } from './furniture_media_stand_in.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(process.env.SMOKE_ROOT || fileURLToPath(new URL('../../../site/4d/', import.meta.url))) + path.sep;
const [out, size = 'mobile', names, hotel] = process.argv.slice(2);
assert(out && ['desktop', 'mobile'].includes(size), 'supply OUT and optionally desktop or mobile');
fs.mkdirSync(out, { recursive: true });
const viewport = size === 'desktop' ? { width: 1280, height: 800 } : { width: 390, height: 780 };
// T-4090: a whole landmark id (cook_county_court_house_1871, chamber_of_commerce_1871) is taken as it is.
const id = hotel ? (hotel.endsWith('_1871') ? hotel : hotel + '_house_1871') : 'crosbys_opera_house_1871';
// Camera and target in plan metres, then floor height and pitch.
let shots = {
  parquet: [0, 0, 0, 13, 0, 13],
  aisle: [0, -6, 0, 13, 0, -21],
  dome: [0, 0, 0, 13, 0, 64],
  circle: [0, -6.7, -12, -3, 0, -9],
  engraving: [5.8, 1, -8, 11, 0, 16],
  house_back: [0, 11, 0, -6, 0, 18],
  balcony: [0, -3, 0, 13, 5.6, -3],
  // Kevin 2026-12-17: the parquet's chairs seen from the dress circle.
  dress_side: [-10.3, 2, 3, 5, 5.6, -32],
  dress_back: [0, -3.1, 0, 6, 5.6, -34],
  box: [10, 11, -3, 0, 5.6, -9],
  stage: [0, 14, 0, -6, 1.1, 12],
  hall: [0, -24, 0, -6, 0, 2],
  gallery: [0, -11, 4, -27, 14.5, -4],
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path.resolve(root, '.' + p);
    if (!file.startsWith(root)) throw Error('outside mirror');
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    const stream = fs.createReadStream(file);
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    stream.on('error', () => res.writeHead(404).end()).pipe(res);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE, args: ['--enable-unsafe-swiftshader'] });
  // T-4090: the phone views are a phone's (a coarse pointer gives the page the phone's 60 draws inside)
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce',
    ...(size === 'mobile' ? { isMobile: true, hasTouch: true } : {}) });
  // The narration host accepts the public app origin only, as in smoke_renderer.
  const origin = 'http://127.0.0.1:' + server.address().port;
  await standInNarrationIndex(page.context(), { origin });
  await standInFurnitureMedia(page.context());   // T-4449: the collection's GLBs from the repo, not the media host
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 300)); });
  await page.goto(origin + '/1871/?seed=4086' + (process.env.QUERY ? '&' + process.env.QUERY : ''), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { polling: 250 });
  await page.evaluate(() => {
    const a = window.__chicago4d;
    if (a.error) throw Error(a.error);
    a.renderer.setAnimationLoop(null);
    a.setAnimationHold(true);
  });
  console.log('Ready', size);
  await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d.welcome?.state));
  const roomViews = await page.evaluate(async id => {
    const a = window.__chicago4d, ie = a.interiorEntry;
    if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
    document.getElementById('control-help-gotit')?.click();
    const row = ie?.landmarks.find(r => r.id === id);
    if (!row) throw Error('Missing landmark ' + JSON.stringify(a.problems));
    const D = await import(new URL('../interiors/lib/door.mjs', location.href));
    // A landmark's principal street entrance can be off the centre line.
    const plan = row.plan || await (await fetch(row.planUrl)).json();
    const mid = p => (p.edge[0][0] + p.edge[1][0]) / 2;
    const doorsOut = plan.portals.filter(p => p.kind === 'street_door');
    const main = doorsOut.filter(p => p.edge.every(q => Math.abs(q[1] + row.d / 2) < 0.001))
      .sort((a, b) => Math.abs(mid(a)) - Math.abs(mid(b)))[0] ?? (doorsOut.length === 1 ? doorsOut[0] : null);
    // T-4091: walk square to the door, whichever way it faces (the bank's door is in its cut-off corner)
    const m = [mid(main), (main.edge[0][1] + main.edge[1][1]) / 2], ex = main.edge[1][0] - main.edge[0][0], ez = main.edge[1][1] - main.edge[0][1];
    const own = plan.rooms.find(r => r.id === main.rooms.find(q => q !== 'outside')), L = Math.hypot(ex, ez);
    const inPoly = ([x, z], poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
    let nv = [-ez / L, ex / L];
    if (!inPoly([m[0] + nv[0] * 0.5, m[1] + nv[1] * 0.5], own.polygon)) nv = [-nv[0], -nv[1]];
    // start on the street beyond any flight up to the door (T-4090: the Court House's portico)
    const out = Math.max(1.5, ...(plan.stoop ?? []).flatMap(t => t.pts.map(([x, z]) => -((x - m[0]) * nv[0] + (z - m[1]) * nv[1]) + 1)));
    const f = D.contextFrame(row.landmark), [e, n] = D.toWorld(f, m[0] - nv[0] * out, m[1] - nv[1] * out);
    const [te, tn] = D.toWorld(f, m[0] + nv[0], m[1] + nv[1]);
    a.walker.teleport({ local_e: e, local_n: n, yaw_deg: Math.atan2(te - e, tn - n) * 180 / Math.PI });
    const start = performance.now();
    while (!ie.entries.has(id)) {
      if (performance.now() - start > 300000) throw Error('Preparation failed ' + JSON.stringify(a.problems));
      ie.update(0.25);
      await new Promise(r => setTimeout(r, 50));
    }
    const door = ie.doors().find(d => d.building === id && d.portal === main.id);
    if (!a.interactions.act(door.id, 'open').ok) throw Error('Door failed to open');
    window.__shootDoor = door.id;
    for (let i = 0; i < 30; ++i) a.interactions.update(0.1);
    const intent = { forward: 1, strafe: 0, sprint: false, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
    for (let i = 0; i < 30 + Math.ceil(out / 0.16); i++) a.walker.update(0.16 / a.walkBudget.speed, intent);
    const s = a.walker.state, entry = ie.entries.get(id);
    // a stair laid along the wall (the O'Leary cottage's): the walk square to the door meets the
    // side of its landing, so go in from the landing itself
    if (!D.inRoom(entry.res, entry.frame, s.e, s.n, s.groundY)) {
      const [le, ln] = D.toWorld(f, m[0] - nv[0] * 0.6, m[1] - nv[1] * 0.6);
      a.walker.teleport({ local_e: le, local_n: ln, yaw_deg: Math.atan2(te - le, tn - ln) * 180 / Math.PI });
      for (let i = 0; i < 12; i++) a.walker.update(0.16 / a.walkBudget.speed, intent);
    }
    if (!D.inRoom(entry.res, entry.frame, s.e, s.n, s.groundY)) throw Error('Could not walk in');
    for (let el = a.renderer.domElement; el && el !== document.body; el = el.parentElement)
      for (const sib of el.parentElement.children) if (sib !== el) sib.style.setProperty('visibility', 'hidden', 'important');
    if (id === 'crosbys_opera_house_1871') return;
    // Frame each room from walkable floor facing its centre, a little off
    // the corner so the long side and its window reveals are visible.
    const { bake } = entry.res;
    const { reach } = await import(new URL('../interiors/lib/walk.mjs', location.href));
    const { seen } = reach(bake);
    return Object.fromEntries(plan.rooms.map((r, i) => {
      const l = bake.layers.find(l => l.level === r.level), free = seen.get(l.key);
      const fl = l.floor_m - (r.sunk_m > 0 ? r.sunk_m : 0);   // a sunk room stands on its own floor (T-4090)
      const [tx, tz] = [0, 1].map(axis => {
        const a = r.polygon.map(p => p[axis]);
        return (Math.min(...a) + Math.max(...a)) / 2;
      });
      const [cx, cz] = r.polygon[0];
      let best = Infinity, view;
      for (let j = 0; j < l.room.length; ++j) {
        if (!free[j] || l.room[j] !== i || Math.abs(l.h[j] - fl) > 0.001) continue;
        const x = bake.x0 + (j % bake.columns + 0.5) * bake.cell;
        const z = bake.z0 + (Math.floor(j / bake.columns) + 0.5) * bake.cell;
        const d = Math.hypot(x - 0.75 * cx - 0.25 * tx, z - 0.75 * cz - 0.25 * tz);
        if (d < best) { best = d; view = [x, z, tx, tz, fl, -6]; }
      }
      if (!view) throw Error('No camera floor in ' + r.id);
      return [r.id, view];
    }));
  }, id);
  if (hotel) shots = roomViews;
  // hand-placed views: EXTRA_SHOTS='{"name":[x,z,tx,tz,floor,pitch]}'
  if (process.env.EXTRA_SHOTS) Object.assign(shots, JSON.parse(process.env.EXTRA_SHOTS));
  console.log('Walked in');
  // Lighting is baked a slice per frame. The render loop is held for these
  // captures, so run the slices here before metering any of the views.
  const settle = () => page.waitForFunction(id => {
    const ie = window.__chicago4d.interiorEntry, light = ie.entries.get(id)?.light;
    if (!light) throw Error('Missing room lighting');
    for (let n = 0; n < 12 && (!light.draw.lit || light.job); ++n) ie.update(1 / 60);
    return light.draw.lit && !light.job;
  }, id, { polling: 20 });
  await settle();
  console.log('House lit');
  let hourNow = null;
  for (const name of names && names !== 'all' ? names.split(',') : Object.keys(shots)) {
    assert(Object.hasOwn(shots, name), name);
    // a hand-placed view may name its hour and put the sun's shafts out: [x, z, tx, tz, floor, pitch, 'HH:MM', true]
    const [, , , , , , hour = process.env.SHOT_TIME, dark = process.env.SHOT_NO_SHAFTS === '1'] = shots[name];
    if (hour && hour !== hourNow) {
      await page.evaluate(h => { const a = window.__chicago4d; a.timeOfDay.set(h, { transient: true }); a.step(); a.interiorEntry.update(1 / 60); }, hourNow = hour);
      await settle();
    }
    const reading = await page.evaluate(async ({ id, name, noShafts, shot: [x, z, tx, tz, floor, pitch] }) => {
      const a = window.__chicago4d, ie = a.interiorEntry, entry = ie.entries.get(id);
      const D = await import(new URL('../interiors/lib/door.mjs', location.href));
      // a view named shut_* is taken with the street door shut, as the street saw it before (T-4090)
      if (name.startsWith('shut_')) { a.interactions.act(window.__shootDoor, 'close'); for (let i = 0; i < 30; ++i) a.interactions.update(0.1); }
      const [e, n] = D.toWorld(entry.frame, x, z), [te, tn] = D.toWorld(entry.frame, tx, tz);
      a.walker.state.groundY = entry.frame.y + floor;
      a.walker.teleport({ local_e: e, local_n: n, yaw_deg: Math.atan2(te - e, tn - n) * 180 / Math.PI, pitch_deg: pitch });
      a.step();
      for (let i = 0; i < 35; ++i) { ie.update(0.5); await new Promise(r => setTimeout(r, 0)); }
      ie.census.drawnMax = 0;
      ie.update(0);
      // the sun in this view: its patches and its shafts, which a view may put out (a before picture)
      let sun = 0, shafts = 0;
      entry.group.traverse(o => {
        const s = o.visible && o.userData?.interiorSun;
        if (!s) return;
        if (s.cls !== 'shaft') return void sun++;
        shafts++;
        const own = (o.userData.shaftLit ??= o.material.color.clone());
        if (noShafts) o.material.color.setScalar(0); else o.material.color.copy(own);
      });
      a.step();
      // The normal render loop is paused. Give the compositor the new view
      // before taking the screenshot, even on a software WebGL renderer.
      a.renderer.getContext().finish();
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      return { rooms: entry.view.rooms.size, draws: ie.census.drawnMax, sun, shafts, problems: a.problems.filter(p => /interior/i.test(p)) };
    }, { id, name, noShafts: !!dark, shot: shots[name] });
    console.log(name, reading);
    await page.screenshot({ path: path.join(out, name + '.png') });
    assert.deepEqual(reading.problems, []);
    // The phone keeps 60 draws inside; a desktop at Full may spend up to 160 (Kevin 2026-12-17).
    assert(name.startsWith('shut_') || (reading.rooms > 0 && reading.draws > 0 && reading.draws <= (size === "mobile" ? 60 : 160)));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
