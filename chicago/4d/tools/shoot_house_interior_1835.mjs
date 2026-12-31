// T-4579: an 1835 building walked into, from the published tree. Usage after tools/publish.sh:
// node tools/shoot_house_interior_1835.mjs OUT [mobile|desktop] [building id] [views]
// Views: street_shut (its front door shut, from the street), street_open (open, the room behind it),
// then one per room kind of the ground floor (hall, parlor, kitchen, store, bar_room, ...) or a room id;
// "rooms" for every room of the ground floor. `QUERY=interiors=0` takes the street views of the town as
// it was (the drawn door, nothing behind it); `QUERY=generated=0` the rooms with the procedural pieces.
// YEAR=1812 for the 1812 settlement (the same planner and entry, T-4579).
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
const [out, size = 'mobile', house = 'recon_1835_blk_washington_dearborn_h2_05', names = 'street_shut,street_open,rooms'] = process.argv.slice(2);
const YEAR = process.env.YEAR ?? '1835';
assert(out && ['desktop', 'mobile'].includes(size), 'supply OUT and optionally desktop or mobile');
fs.mkdirSync(out, { recursive: true });
const viewport = size === 'desktop' ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const query = process.env.QUERY ?? '';
// the hour the pictures are taken at (local solar time); morning light reads the street and the rooms
const HOUR = process.env.HOUR ?? '10:30';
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
    stream.on('error', () => { if (process.env.LOG404) console.log('404', req.url); res.writeHead(404).end(); }).pipe(res);
  } catch { if (process.env.LOG404) console.log('404', req.url); res.writeHead(404).end(); }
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
  page.setDefaultTimeout(1500000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('console', m => { if (m.type() === 'error' || (process.env.DEBUG && m.type() === 'warning')) console.error(m.text().slice(0, 300)); });
  const t0 = Date.now();
  await page.goto(origin + `/${YEAR}/?seed=4579` + (query ? '&' + query : ''), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { polling: 1000 });
  await page.evaluate(() => {
    const a = window.__chicago4d;
    if (a.error) throw Error(a.error);
    a.renderer.setAnimationLoop(null);
    a.setAnimationHold(true);
  });
  await page.evaluate((hour) => window.__chicago4d.timeOfDay?.set(hour, { transient: true }), HOUR);
  console.log('Ready', size, Math.round((Date.now() - t0) / 1000), 's');
  await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d.welcome?.state));
  const how = await page.evaluate(async (id) => {
    await window.__chicago4d.wakeInteriors?.();   // 1835's rooms wait for the visitor's first steps (main.js)
    const a = window.__chicago4d, ie = a.interiorEntry;
    if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
    document.getElementById('control-help-gotit')?.click();
    document.exitPointerLock?.();
    for (let el = a.renderer.domElement; el && el !== document.body; el = el.parentElement)
      for (const sib of el.parentElement.children) if (sib !== el) sib.style.setProperty('visibility', 'hidden', 'important');
    if (!ie) {
      // the town as it was (QUERY=interiors=0): the building's record read here, for the street view only
      const EE = await import(new URL('../interiors/lib/early-entry.mjs', location.href));
      const doc = await (await fetch(new URL(`../interiors/exteriors/${a.year ?? location.pathname.split('/').filter(Boolean).pop()}.json`, location.href))).json();
      const ex = doc.buildings.find((b) => b.id === id), m = a.buildings?.matrixOf?.(id);
      window.__shoot = { id, record: ex && m ? EE.earlyRecord(ex, m.elements) : null };
      if (!window.__shoot.record) throw Error('no record for ' + id);
      return { rows: 0, record: window.__shoot.record };
    }
    const row = (ie?.landmarks ?? []).find((r) => r.id === id);
    if (!row) throw Error('no walkable row for ' + id + ': ' + JSON.stringify(a.problems.filter((q) => /interior/i.test(q)).slice(0, 5)));
    window.__shoot = { id };
    return { rows: ie.landmarks.length, record: row.landmark, problems: a.problems.filter((q) => /interior/i.test(q)).slice(0, 5) };
  }, house);
  console.log('house', house, how);
  const settle = async () => page.evaluate(async () => {
    const a = window.__chicago4d, ie = a.interiorEntry;
    for (let i = 0; i < 20; ++i) { a.interactions.update?.(0.1); ie?.update(0.25); await new Promise(r => setTimeout(r, 0)); }
  });
  /** Stand at a world point (e, n, ground y) looking at another, and take the picture. */
  const shoot = async (name, view) => {
    const reading = await page.evaluate(async ([view, DEBUG, DEBUG_HIDE]) => {
      const process = { env: { DEBUG } };
      const a = window.__chicago4d, ie = a.interiorEntry;
      if (DEBUG_HIDE) for (const o of a.scene3d.children) if (new RegExp(DEBUG_HIDE).test(o.name || o.type)) o.visible = false;
      a.walker.state.groundY = view.y;
      a.walker.teleport({ local_e: view.e, local_n: view.n, yaw_deg: Math.atan2(view.te - view.e, view.tn - view.n) * 180 / Math.PI, pitch_deg: view.pitch ?? -4 });
      a.step();
      for (let i = 0; i < 30; ++i) { a.houseDoors?.update?.(0.1); a.interactions.update?.(0.1); ie?.update(0.5); await new Promise(r => setTimeout(r, 0)); }
      if (ie) ie.census.drawnMax = 0;
      ie?.update(0);
      a.step();
      a.renderer.getContext().finish();
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const entry = ie?.entries.get(window.__shoot.id);
      const D = await import(new URL('../interiors/lib/door.mjs', location.href)), w = a.walker.state;
      const inside = !!entry && D.inRoom(entry.res, entry.frame, w.local_e ?? view.e, w.local_n ?? view.n, view.y);
      const meter = entry?.light?.value?.meter, start = entry?.view?.start?.[0];
      return { rooms: entry?.view?.rooms?.size ?? null, draws: ie?.census?.drawnMax ?? null, held: !!entry, inside,
        start: start ?? null, stops: ie?.census?.light?.stops ?? null, key: meter && start != null ? meter[start]?.key : null,
        ...(process.env.DEBUG ? { yards: (() => { const out = []; a.yards?.group?.traverse((o) => { if (!o.isMesh) return; const m = [].concat(o.material)[0]; const u = a.renderer.properties.get(m)?.uniforms; out.push(`${m.name}:${o.visible}:${u?.uHoldN?.value ?? 'none'}`); }); return out.slice(0, 12).join(' ') + ' hc=' + typeof a.yards?.holdCut; })(), top: a.scene3d.children.map((o) => (o.name || o.type) + (o.visible ? '' : '-')).join(' '), entries: ie?.entries?.size, order: [...(ie?.entries?.keys() ?? [])].indexOf(window.__shoot.id), lit: entry?.light?.draw?.lit, job: !!entry?.light?.job, value: !!entry?.light?.value, viewKeys: Object.keys(entry?.view ?? {}),
          light: JSON.stringify(Object.fromEntries(Object.entries(ie?.census?.light ?? {}).filter(([, v]) => typeof v !== 'object'))),
          meter: meter ? JSON.stringify(meter.map((m) => m && [+(m.key?.toFixed?.(3) ?? m.key), +(m.window?.toFixed?.(3) ?? 0)])) : null } : {}),
        problems: a.problems.filter(p => /interior/i.test(p)) };
    }, [view, process.env.DEBUG ?? '', process.env.DEBUG_HIDE ?? '']);
    console.log(name, reading);
    await page.screenshot({ path: path.join(out, name + '.png') });
    return reading;
  };
  const want = names.split(',');
  // the street: from the walk, below the stoop, facing the door
  const street = await page.evaluate(async () => {
    const a = window.__chicago4d, ie = a.interiorEntry;
    const rec = ie ? ie.landmarks.find((r) => r.id === window.__shoot.id).landmark : window.__shoot.record;
    const D = await import(new URL('../interiors/lib/door.mjs', location.href));
    const f = D.contextFrame(rec), d = rec.depth_m;
    const [e, n] = D.toWorld(f, 0, -d / 2 - 5), [te, tn] = D.toWorld(f, 0, 0);
    return { e, n, y: a.terrain?.surfaceHeight?.(e, n) ?? 0, te, tn, pitch: 4 };
  });
  // the house prepared from out on the walk (40 m prefetch), as a visitor arriving would have it
  await page.evaluate(async ({ e, n }) => {
    const a = window.__chicago4d, ie = a.interiorEntry;
    a.walker.teleport({ local_e: e, local_n: n });
    const t = performance.now();
    while (ie && !ie.entries.has(window.__shoot.id)) {
      if (performance.now() - t > 600000) throw Error('not prepared: ' + JSON.stringify(a.problems.filter(p => /interior/i.test(p))));
      ie.update(0.25);
      await new Promise(r => setTimeout(r, 50));
    }
  }, street);
  console.log('Prepared');
  if (want.includes('street_shut')) await shoot('street_shut', street);
  if (!(await page.evaluate(() => !!window.__chicago4d.interiorEntry))) {
    // the town as it was: nothing to open or walk into
    console.log('pageerrors', errors.length);
    assert.deepEqual(errors, []);
    process.exit(0);
  }
  const inside = await page.evaluate(async () => {
    const a = window.__chicago4d, ie = a.interiorEntry, entry = ie.entries.get(window.__shoot.id);
    const D = await import(new URL('../interiors/lib/door.mjs', location.href));
    // the front door: the street door on the front, else the first street door
    const doors = [...entry.doors.values()];
    const portalOf = (x) => entry.res.plan.portals.find((q) => `interior:${entry.id}:${q.id}` === x.thing.id || entry.doors.get(q.id) === x);
    const door = doors.find((x) => portalOf(x)?.exterior?.side === 'front') ?? doors[0];
    if (!door) throw Error('no street door hung');
    // T-4585: a door the house-doors layer hangs (1812's log houses, doors_1812.json) is bound, not hung:
    // it opens by its passage's own Interact key, and swings with that layer
    const r = a.interactions.act(door.passage ? door.passage.id : door.thing, 'open');
    if (!r?.ok) throw Error('the door would not open: ' + JSON.stringify(r));
    for (let i = 0; i < 40; ++i) { a.houseDoors?.update?.(0.1); a.interactions.update?.(0.1); ie.update(0.1); }
    const p = portalOf(door), bd = entry.res.bake.doors.find((q) => q.portal === p.id);
    const mx = (p.edge[0][0] + p.edge[1][0]) / 2, mz = (p.edge[0][1] + p.edge[1][1]) / 2, [nx, nz] = bd.normal;
    const [e0, n0] = D.toWorld(entry.frame, mx + nx * 1.5, mz + nz * 1.5), [e1, n1] = D.toWorld(entry.frame, mx - nx * 2.5, mz - nz * 2.5);
    a.walker.teleport({ local_e: e0, local_n: n0, yaw_deg: Math.atan2(e1 - e0, n1 - n0) * 180 / Math.PI });
    const intent = { forward: 1, strafe: 0, sprint: false, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
    for (let i = 0; i < 120; i++) {
      const s = a.walker.state;
      if (Math.hypot(e1 - s.e, n1 - s.n) < 0.2) break;
      s.yaw = -Math.atan2(e1 - s.e, n1 - s.n);
      a.walker.update(0.08 / a.walkBudget.speed, { ...intent, yawDelta: 0 });
      if (i % 10 === 0) { ie.update(0.08); a.houseDoors?.update?.(0.08); }
    }
    const s = a.walker.state;
    window.__shoot.door = door.thing.id;
    return { e: s.e, n: s.n, y: s.groundY, inRoom: D.inRoom(entry.res, entry.frame, s.e, s.n, s.groundY), door: door.thing.id };
  });
  console.log('walked', inside);
  if (want.includes('street_open')) await shoot('street_open', street);
  if (want.includes('rooms') || want.some(w => !w.startsWith('street'))) {
    const views = await page.evaluate(async (want) => {
      const a = window.__chicago4d, ie = a.interiorEntry, entry = ie.entries.get(window.__shoot.id);
      const plan = entry.res.plan, bake = entry.res.bake;
      const D = await import(new URL('../interiors/lib/door.mjs', location.href));
      const { reach } = await import(new URL('../interiors/lib/walk.mjs', location.href));
      const { seen } = reach(bake);
      // the principal floor: the level of the room the front door opens into
      const front = plan.portals.filter((q) => q.kind === 'street_door').sort((a, b) => Math.min(a.edge[0][1], a.edge[1][1]) - Math.min(b.edge[0][1], b.edge[1][1]))[0];
      const principal = plan.rooms.find((r) => front?.rooms?.includes(r.id))?.level ?? 0;
      const rooms = plan.rooms.map((r, i) => [r, i]).filter(([r]) => want.includes('rooms') ? r.level === principal : want.includes(r.id) || want.includes(r.kind));
      const out = {};
      for (const [r, i] of rooms) {
        const l = bake.layers.find((q) => q.level === r.level && q.room.some((k) => k === i)), free = l && seen.get(l.key);
        if (!l || !free) continue;
        const [tx, tz] = [0, 1].map((axis) => { const v = r.polygon.map((p) => p[axis]); return (Math.min(...v) + Math.max(...v)) / 2; });
        const [cx, cz] = r.polygon[0];
        let best = Infinity, view = null;
        for (let j = 0; j < l.room.length; ++j) {
          if (!free[j] || l.room[j] !== i) continue;
          const x = bake.x0 + (j % bake.columns + 0.5) * bake.cell, z = bake.z0 + (Math.floor(j / bake.columns) + 0.5) * bake.cell;
          const d = Math.hypot(x - 0.75 * cx - 0.25 * tx, z - 0.75 * cz - 0.25 * tz);
          if (d < best) { best = d; view = [x, z]; }
        }
        if (!view) continue;
        const [e, n] = D.toWorld(entry.frame, ...view), [te, tn] = D.toWorld(entry.frame, tx, tz);
        out[`${r.kind}-${r.id}`] = { e, n, y: entry.frame.y + l.floor_m, te, tn, pitch: -6 };
      }
      // and the front room's window, from inside: the street through it, the house's own walls given way
      const fr = plan.rooms.map((r, i) => [r, i]).filter(([r]) => r.level === principal && r.id !== front?.rooms?.find((q) => q !== 'outside'))
        .map(([r, i]) => [r, i, r.polygon.reduce((a, q) => a + q[1], 0) / r.polygon.length]).sort((a, b) => a[2] - b[2])[0];
      if (fr && (want.includes('rooms') || want.includes('window'))) {
        const [r] = fr, cx = r.polygon.reduce((a, q) => a + q[0], 0) / r.polygon.length;
        const zs = r.polygon.map((q) => q[1]), z1 = Math.max(...zs) - 0.8;
        const [e, n] = D.toWorld(entry.frame, cx, z1), [te, tn] = D.toWorld(entry.frame, cx, Math.min(...zs) - 5);
        const l = bake.layers.find((q) => q.level === r.level);
        out[`window-${r.id}`] = { e, n, y: entry.frame.y + l.floor_m, te, tn, pitch: 0 };
      }
      // let the rooms' light bake before the pictures (the loop is held)
      const light = entry.light;
      for (let k = 0; k < 4000 && light && (!light.draw.lit || light.job); ++k) ie.update(1 / 60);
      return out;
    }, want);
    for (const [name, v] of Object.entries(views)) await shoot(name, v);
  }
  console.log('pageerrors', errors.length);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
