// T-4440: a 1904 Prairie Avenue house walked into, from the published tree. Usage after tools/publish.sh:
// node tools/shoot_house_interior_1904.mjs OUT [mobile|desktop] [house id] [views]
// (T-4583: or the Glessner House, glessner_house, by its hung front door.)
// Views: street_shut (the front door shut, from the walk below its stoop), street_open (open, the hall
// behind it), then one per room kind of the principal floor (parlor, library, dining_room, hall, ...)
// or a room id; "rooms" for every room of the principal floor. `QUERY=interiors=0` takes the
// street views of the town as it was (the door with its dark vestibule, nothing behind it).
// `at:<piece>` (T-4588) is a view of the first piece of that kind in the house, from in front of it.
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
const [out, size = 'mobile', house = 'kimball_house_1801_prairie', names = 'street_shut,street_open,rooms'] = process.argv.slice(2);
assert(out && ['desktop', 'mobile'].includes(size), 'supply OUT and optionally desktop or mobile');
fs.mkdirSync(out, { recursive: true });
const viewport = size === 'desktop' ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const query = process.env.QUERY ?? '';
// VIEWS is either T-4583's list of views in the plan's frame, written inline (it opens with '['), or T-4588's views file
const PLAN_VIEWS = (process.env.VIEWS ?? '').trim().startsWith('[') ? JSON.parse(process.env.VIEWS) : null;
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
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 300)); });
  const t0 = Date.now();
  await page.goto(origin + '/1904/?seed=4440' + (query ? '&' + query : ''), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { polling: 1000 });
  await page.evaluate(() => {
    const a = window.__chicago4d;
    if (a.error) throw Error(a.error);
    a.renderer.setAnimationLoop(null);
    a.setAnimationHold(true);
  });
  console.log('Ready', size, Math.round((Date.now() - t0) / 1000), 's');
  await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d.welcome?.state));
  const how = await page.evaluate(async (id) => {
    const a = window.__chicago4d, ie = a.interiorEntry;
    if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
    document.getElementById('control-help-gotit')?.click();
    document.exitPointerLock?.();
    for (let el = a.renderer.domElement; el && el !== document.body; el = el.parentElement)
      for (const sib of el.parentElement.children) if (sib !== el) sib.style.setProperty('visibility', 'hidden', 'important');
    // T-4583: a passage's way, or a hung door's (the Glessner House's Prairie Avenue door) walk up to it
    const p = a.houseDoors.passage(id + ':front') ?? a.houseDoors.get?.(id + ':front');
    if (!p) throw Error('no front door for ' + id);
    const way = p.way ? p.way() : Object.assign(p.path({ inside: 0 }), { leaf: { e: p.at[0], n: p.at[1] } });
    window.__shoot = { id, way, door: p.id };
    return { rows: ie?.landmarks?.length ?? 0, held: !!ie, way: way.length, problems: a.problems.filter((q) => /interior/i.test(q)) };
  }, house);
  console.log('house', house, how);
  const settle = async () => page.evaluate(async () => {
    const a = window.__chicago4d, ie = a.interiorEntry;
    for (let i = 0; i < 20; ++i) { a.houseDoors.update(0.1); a.interactions.update?.(0.1); ie?.update(0.25); await new Promise(r => setTimeout(r, 0)); }
  });
  /** Stand at a world point (e, n, ground y) looking at another, and take the picture. */
  const shoot = async (name, view) => {
    const reading = await page.evaluate(async (view) => {
      const a = window.__chicago4d, ie = a.interiorEntry;
      a.walker.state.groundY = view.y;
      a.walker.teleport({ local_e: view.e, local_n: view.n, yaw_deg: Math.atan2(view.te - view.e, view.tn - view.n) * 180 / Math.PI, pitch_deg: view.pitch ?? -4 });
      a.step();
      for (let i = 0; i < 30; ++i) { a.houseDoors.update(0.1); ie?.update(0.5); await new Promise(r => setTimeout(r, 0)); }
      if (ie) ie.census.drawnMax = 0;
      ie?.update(0);
      a.step();
      a.renderer.getContext().finish();
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const entry = ie?.entries.get(window.__shoot.id);
      return { rooms: entry?.view?.rooms?.size ?? null, draws: ie?.census?.drawnMax ?? null, held: !!entry,
        problems: a.problems.filter(p => /interior/i.test(p)) };
    }, view);
    console.log(name, reading);
    await page.screenshot({ path: path.join(out, name + '.png') });
    return reading;
  };
  const want = names.split(',');
  // the street: from the walk, below the stoop, facing the door
  const street = await page.evaluate(() => {
    const { way } = window.__shoot, a = window.__chicago4d;
    const w0 = way[0], L = way.leaf, d = Math.hypot(L.e - w0.e, L.n - w0.n);
    const back = 3;
    const e = w0.e - (L.e - w0.e) / d * back, n = w0.n - (L.n - w0.n) / d * back;
    return { e, n, y: a.terrain?.surfaceHeight?.(e, n) ?? w0.y ?? 0, te: L.e, tn: L.n, pitch: 6 };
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
  const inside = await page.evaluate(async () => {
    const a = window.__chicago4d, ie = a.interiorEntry, { way, door } = window.__shoot;
    if (!a.interactions.act(door, 'open').ok) throw Error('the door would not open');
    for (let i = 0; i < 40; ++i) { a.houseDoors.update(0.1); a.interactions.update?.(0.1); }
    // walk up the way and on through the door
    const top = way[way.length - 1], L = way.leaf;
    a.walker.teleport({ local_e: way[0].e, local_n: way[0].n, yaw_deg: Math.atan2(L.e - way[0].e, L.n - way[0].n) * 180 / Math.PI });
    const intent = { forward: 1, strafe: 0, sprint: false, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
    let k = 1;
    for (let i = 0; i < 400; i++) {
      const s = a.walker.state, aim = way[Math.min(k, way.length - 1)];
      if (Math.hypot(aim.e - s.e, aim.n - s.n) < 0.25 && k < way.length - 1) k++;
      const goal = k < way.length - 1 ? aim : { e: L.e + (top.e - L.e) * 6, n: L.n + (top.n - L.n) * 6 };
      s.yaw = -Math.atan2(goal.e - s.e, goal.n - s.n);   // walker.js yaw: angles.js bearingToYaw
      a.walker.update(0.08 / a.walkBudget.speed, { ...intent, yawDelta: 0 });
      if (i % 10 === 0) { ie?.update(0.08); a.houseDoors.update(0.08); }
    }
    const s = a.walker.state, entry = ie?.entries.get(window.__shoot.id);
    return { e: s.e, n: s.n, y: s.groundY, inRoom: entry ? (await import(new URL('../interiors/lib/door.mjs', location.href))).inRoom(entry.res, entry.frame, s.e, s.n, s.groundY) : false };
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
      const principal = plan.rooms.find((r) => front?.rooms?.includes(r.id))?.level ?? 1;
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
      // T-4588: `at:<piece>` stands in front of the first piece of that kind (any floor), 2.4 m off, looking at it
      const pack = entry.res.inspect;
      for (const w of want.filter((q) => q.startsWith('at:'))) {
        const kind = w.slice(3), pi = pack?.names.indexOf(kind) ?? -1;
        let b = -1;
        for (let k = 0; k < (pack?.n ?? 0) && b < 0; ++k) if (pack.piece[k] === pi && pack.room[k] < plan.rooms.length) b = k;
        if (b < 0) { console.log('no piece ' + kind); continue; }
        const [bx, by, bz, ux, uz] = pack.box.subarray(b * 9, b * 9 + 5), ri = pack.room[b], r = plan.rooms[ri];
        const l = bake.layers.find((q) => q.level === r.level && q.room.some((k) => k === ri)), free = l && seen.get(l.key);
        if (!l || !free) continue;
        const gx = bx - uz * 2.4, gz = bz + ux * 2.4;   // the piece's front: n = [-u.z, u.x] turned back from u = [n.z, -n.x]
        let best = Infinity, view = null;
        for (let j = 0; j < l.room.length; ++j) {
          if (!free[j] || l.room[j] !== ri) continue;
          const x = bake.x0 + (j % bake.columns + 0.5) * bake.cell, z = bake.z0 + (Math.floor(j / bake.columns) + 0.5) * bake.cell;
          const off = Math.hypot(x - bx, z - bz), d = Math.hypot(x - gx, z - gz) + (off < 1.6 ? 10 : 0);
          if (d < best) { best = d; view = [x, z]; }
        }
        if (!view) continue;
        const [e, n] = D.toWorld(entry.frame, ...view), [te, tn] = D.toWorld(entry.frame, bx, bz);
        const dist = Math.hypot(view[0] - bx, view[1] - bz), eye = 1.68, mid = by - l.floor_m;
        out[`at-${kind}-${r.kind}`] = { e, n, y: entry.frame.y + l.floor_m, te, tn, pitch: Math.atan2(mid - eye, dist) * 180 / Math.PI };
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
    // T-4588: the views are kept beside the pictures, and `VIEWS=<that file>` takes the same ones again
    // (a "before" from where a piece will stand, in a tree that does not place it yet)
    // (a VIEWS that opens with '[' is T-4583's list of plan-frame views below, not a file)
    const taken = process.env.VIEWS && !PLAN_VIEWS ? JSON.parse(fs.readFileSync(process.env.VIEWS, 'utf8')) : views;
    fs.writeFileSync(path.join(out, `views-${house}.json`), JSON.stringify(taken, null, 1) + '\n');
    for (const [name, v] of Object.entries(taken)) await shoot(name, v);
  }
  // T-4583: VIEWS='[{"name", "at": [x, z], "to": [x, z], "floor": m over the base, "pitch"}]' in the plan's frame
  if (PLAN_VIEWS) {
    const spec = PLAN_VIEWS;
    const views = await page.evaluate(async (spec) => {
      const a = window.__chicago4d, ie = a.interiorEntry, entry = ie.entries.get(window.__shoot.id);
      const D = await import(new URL('../interiors/lib/door.mjs', location.href));
      const light = entry.light;
      for (let k = 0; k < 4000 && light && (!light.draw.lit || light.job); ++k) ie.update(1 / 60);
      return spec.map((v) => { const [e, n] = D.toWorld(entry.frame, ...v.at), [te, tn] = D.toWorld(entry.frame, ...v.to);
        return [v.name, { e, n, y: entry.frame.y + v.floor, te, tn, pitch: v.pitch ?? -4 }]; });
    }, spec);
    for (const [name, v] of views) await shoot(name, v);
  }
  console.log('pageerrors', errors.length);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
