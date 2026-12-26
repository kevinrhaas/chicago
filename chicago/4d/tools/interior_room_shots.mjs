#!/usr/bin/env node
/**
 * T-4079: standalone pictures of interiors, built, furnished and lit the way the page's door
 * builds them (tools/interior_view.html: interior-entry.js with world.js's light), with no town.
 *
 *   node tools/interior_room_shots.mjs --spec SPEC.json --out DIR [--size 1280x800]
 *
 * SPEC is a list: { "name", "building": <context record> | "building_id": <id in
 * data/context/1871.json>, "hour"?: "HH:MM", "shots": [ { "name", "x", "z", "level", "yaw",
 * "pitch"?, "fov"? } | { "name", "room": <room kind or id>, "level"?, "corner"?, "look"?, "dist"?, "fov"? } ] }. A shot that
 * names a room stands in it (standIn: a corner looking across, or its centre) and looks along it;
 * with "look" (a piece-name pattern) it stands "dist" m off that piece and looks at it. Writes
 * DIR/<name>-<shot>.png and DIR/report.json (each building's census and plan rooms).
 * "generated": false (or --generated 0) draws every piece procedurally (the period-furniture collection's "before").
 * "cloth": false (or --cloth 0) draws the cloth and paper in flat colours (T-4581's "before"); "cloth": 128 as a phone draws them.
 * Run from chicago/4d. Playwright's Chromium, software GL: a building takes about a minute.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, l) => (i % 2 ? a : [...a, [v.replace(/^--/, ''), l[i + 1]]]), []));
if (!args.spec || !args.out) { console.error('usage: --spec SPEC.json --out DIR [--size WxH]'); process.exit(2); }
const [W, H] = (args.size ?? '1280x800').split('x').map(Number);
const spec = JSON.parse(fs.readFileSync(args.spec, 'utf8'));
fs.mkdirSync(args.out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.resolve(ROOT, `.${p}`);
    if (!file.startsWith(ROOT)) throw Error('outside');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).on('error', () => res.end()).pipe(res);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)('playwright')); }
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

let buildings = null;
const byId = (id) => {
  buildings ??= (() => { const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/context/1871.json'), 'utf8')); return d.buildings ?? d; })();
  return buildings.find((b) => b.id === id);
};

/**
 * A stand in a room, in the plan's frame: `corner` k (0..3) stands 0.7 m in from that corner of
 * the room's bounds and looks across to the opposite one; otherwise the centre, toward one end,
 * looking along its longest way.
 */
function standIn(plan, room, corner = null) {
  const p = room.polygon;
  if (corner !== null) {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    const x0 = Math.min(...xs) + 0.7, x1 = Math.max(...xs) - 0.7, z0 = Math.min(...zs) + 0.7, z1 = Math.max(...zs) - 0.7;
    const [x, z] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]][corner % 4];
    const tx = x === x0 ? x1 : x0, tz = z === z0 ? z1 : z0;
    // yaw 0 looks toward -Z (the front), 90 toward +X
    return { x, z, yaw: Math.atan2(tx - x, -(tz - z)) * 180 / Math.PI };
  }
  let cx = 0, cz = 0;
  for (const [x, z] of p) { cx += x; cz += z; }
  cx /= p.length; cz /= p.length;
  const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
  const wx = Math.max(...xs) - Math.min(...xs), wz = Math.max(...zs) - Math.min(...zs);
  // stand toward one end and look to the other
  if (wx >= wz) return { x: cx - wx * 0.3, z: cz, yaw: 90 };
  return { x: cx, z: cz + wz * 0.3, yaw: 0 };
}

/**
 * A stand that looks at a placed piece: the first thing in the room whose piece name matches
 * `look`, seen from `dist` m off the first of its four sides whose stand keeps inside the room's
 * bounds (0.5 m clear), else the side that, pulled back inside, leaves the most room; looking at
 * its middle.
 */
function standAt(plan, things, room, look, dist = 3.2) {
  const ri = plan.rooms.indexOf(room), re = new RegExp(look);
  const t = things.find((q) => q.room === ri && re.test(q.piece ?? ''));
  if (!t) return null;
  const xs = room.polygon.map((q) => q[0]), zs = room.polygon.map((q) => q[1]);
  const x0 = Math.min(...xs) + 0.5, x1 = Math.max(...xs) - 0.5, z0 = Math.min(...zs) + 0.5, z1 = Math.max(...zs) - 0.5;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const [ux, uz] = t.u, nx = -uz, nz = ux;
  const tries = [[nx, nz, t.hd], [-nx, -nz, t.hd], [ux, uz, t.hw], [-ux, -uz, t.hw]];
  // the first side whose stand fits inside; failing that, each pulled back inside and the farthest
  for (const [dx, dz, h] of tries) {
    const x = t.c[0] + dx * (dist + h), z = t.c[2] + dz * (dist + h);
    if (x > x0 && x < x1 && z > z0 && z < z1) return { x, z, yaw: Math.atan2(t.c[0] - x, -(t.c[2] - z)) * 180 / Math.PI, piece: t.piece };
  }
  let best = null;
  for (const [dx, dz, h] of tries) {
    const x = clamp(t.c[0] + dx * (dist + h), x0, x1), z = clamp(t.c[2] + dz * (dist + h), z0, z1);
    const d = Math.hypot(x - t.c[0], z - t.c[2]);
    if (!best || d > best.d + 0.3) best = { d, x, z };
  }
  if (!best) return null;
  const { x, z } = best;
  return { x, z, yaw: Math.atan2(t.c[0] - x, -(t.c[2] - z)) * 180 / Math.PI, piece: t.piece };
  return null;
}

const report = [];
for (const item of spec) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/tools/interior_view.html`);
  await page.waitForFunction(() => window.viewReady, null, { timeout: 120000 });
  const building = item.building ?? byId(item.building_id);
  if (!building) { report.push({ name: item.name, error: 'no such building' }); await page.close(); continue; }
  const t0 = Date.now();
  const loaded = await page.evaluate(async (a) => { const r = await window.view.load(a); return { census: r.census, plan: window.view.plan, things: window.view.things, business: window.view.business }; },
    { building, hour: item.hour ?? null, plain: !!(item.plain ?? args.plain === '1'), generated: (item.generated ?? args.generated) !== '0' && item.generated !== false,
      cloth: typeof item.cloth === 'number' ? item.cloth : (item.cloth ?? args.cloth) !== '0' && item.cloth !== false }).catch((e) => ({ error: String(e) }));
  const out = { name: item.name, building: building.id, kit: building.kit, ms: Date.now() - t0, errors, shots: [] };
  if (loaded.error || !loaded.plan) { out.error = loaded.error ?? 'no plan installed'; out.census = loaded.census; report.push(out); await page.close(); continue; }
  out.census = loaded.census;
  out.business = loaded.business;
  out.rooms = loaded.plan.rooms.map((r, i) => ({ id: r.id, kind: r.kind, level: r.level,
    pieces: [...new Set(loaded.things.filter((t) => t.room === i).map((t) => t.piece))] }));
  for (const s of item.shots ?? []) {
    let pose = s;
    if (s.room) {
      const room = loaded.plan.rooms.find((r) => r.id === s.room) ?? loaded.plan.rooms.find((r) => r.kind === s.room && (s.level === undefined || r.level === s.level));
      if (!room) { out.shots.push({ name: s.name, error: `no room ${s.room}` }); continue; }
      const near = s.look ? standAt(loaded.plan, loaded.things, room, s.look, s.dist ?? 3.2) : null;
      if (s.look && !near) { out.shots.push({ name: s.name, error: `no ${s.look} in ${room.id}` }); continue; }
      pose = { ...(near ?? standIn(loaded.plan, room, s.corner ?? null)), level: room.level, fov: s.fov ?? 75, pitch: s.pitch ?? 0,
        eye: s.eye ?? 1.6, room: room.id, ...(s.at ?? {}) };
    }
    const url = await page.evaluate((p) => window.view.shoot(p), pose);
    const file = path.join(args.out, `${item.name}-${s.name}.png`);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    out.shots.push({ name: s.name, file, pose, stops: await page.evaluate(() => window.view.stops) });
  }
  report.push(out);
  console.log(`${item.name}: ${out.shots.length} shots, ${errors.length} page errors, ${(out.ms / 1000).toFixed(0)} s to build`);
  await page.close();
}
fs.writeFileSync(path.join(args.out, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
server.close();
