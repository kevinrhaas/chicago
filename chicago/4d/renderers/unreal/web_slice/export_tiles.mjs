#!/usr/bin/env node
/**
 * export_tiles.mjs: one year's town as 200 m tiles an engine can import and update (T-3910).
 *
 *   node export_tiles.mjs --year 1835 --out <dir> [--tiles i0,j0,i1,j1] [--layers a,b]
 *        [--flora e0,n0,e1,n1,width] [--source <chicago/4d>] [--settle 20] [--bake-px 1024] [--force] [--check]
 *
 *   node export_tiles.mjs --year 1835 --out <dir> --plants <minutes>      its ground plants (plants_export.mjs)
 *
 * It serves a source tree, opens it in Chromium as a visitor does, and has
 * tile_capture.js read the scene the renderer built. Contract: docs/unreal/TILES.md.
 *
 * THE STAMPS ARE THE SCENE BUNDLE'S (tools/scene_bundle.py, docs/unreal/SCENE-BUNDLE.md):
 * a file is { path, bytes, sha256 }, and a set of files is named by the sha256 of its sorted
 * `sha256  path` lines. There is no second scheme.
 *
 * UNCHANGED DATA WRITES NOTHING. Every file the page read is listed in the manifest with its
 * hash (`inputs`, and `absent` for what it asked for and did not find). The next export
 * hashes that list first; if all of it is as it was, it says so and stops before a browser
 * opens. If something did change, the town is read again, every tile is compared by content,
 * and only the files that differ are written. A tile's stamp holds no commit and no clock,
 * so a commit that does not touch a tile does not touch its stamp.
 *
 * Exit: 0 written or unchanged; 1 failed (nothing written); with --check, 3 when stale; with --plants, 3 when tiles are left to pack;
 *   3 also when the year has packed plants and this export could not take them: pack them again (--plants), or say --drop-plants.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { RECORDER, judge, table as webShaders } from './web_shaders.mjs';
import { fileURLToPath } from 'node:url';
import { clockAhead, dayFaults, FAIRS } from './scene_day.mjs';
import { packer, join as joinPlants } from './plants_export.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => {
  if (/^--[\w-]+=/.test(v)) a.push([v.slice(2, v.indexOf('=')), v.slice(v.indexOf('=') + 1)]); else if (v.startsWith('--')) a.push([v.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return a;
}, []));
export const SCHEMA = 'chicago4d-tiles/1';
const YEAR = args.year, T = 200, FAIR = FAIRS.has(YEAR);
if (!YEAR || !args.out) { console.error('usage: export_tiles.mjs --year <year> --out <dir>'); process.exit(1); }
const ROOT = path.resolve(args.source || path.join(HERE, '../../..'));
const OUT = path.resolve(args.out);
const t0 = Date.now(), secs = () => Math.round((Date.now() - t0) / 100) / 10;
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
/** scene_bundle.py payload_digest(), the same lines. */
const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
export const payloadDigest = (entries) => sha256([...entries].sort(byPath).map((e) => `${e.sha256}  ${e.path}\n`).join(''));
/** Where a fair's own records stand things: [e, n], a spot every 8 m, for the eye to be stood by. */
const recordSpots = (root, year) => { const doc = JSON.parse(fs.readFileSync(path.join(root, `data/context/${year}.json`))), at = new Map(); const add = (e, n) => { if (Number.isFinite(e) && Number.isFinite(n)) { const k = `${Math.floor(e / 8)},${Math.floor(n / 8)}`; if (!at.has(k)) at.set(k, [e, n]); } };
  for (const r of doc.fair_furnishings ?? []) add(r[1], r[2]); const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { add(v.e, v.n); Object.values(v).forEach(walk); } }; walk(doc); return [...at.values()]; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1))) : x));

const options = { tile_m: T, tiles: args.tiles ?? null, layers: args.layers ?? null, bake_px: Number(args['bake-px'] ?? 1024), ...(args.flora ? { flora: args.flora } : {}), ...(args.day ? { day: args.day } : {}) };
// For the test only: leave a layer out of the bakes, bring back the page's draw skipping, or ask for another season.
const sabotage = args.sabotage ?? null; if (sabotage) options.sabotage = sabotage; const fixture = args.fixture ?? null; if (fixture) options.fixture = fixture;
const walks = args.flora?.split(';').map((w) => w.split(',').map(Number));
if (walks?.some((w) => w.length !== 5 || !w.every(Number.isFinite))) { console.error('--flora is e0,n0,e1,n1,width in metres; several are parted by a semicolon'); process.exit(1); }
const scene = JSON.parse(fs.readFileSync(path.join(ROOT, `data/scenes/${YEAR}.json`), 'utf8'));
// The 1893 pages open on a day of the fair's own calendar (fair-calendar-1893.js), not on the scene file's date: both are written down.
const asked = args.day && args.day !== scene.target_date ? { scene_file: scene.target_date, shown: args.day, why: args['day-why'] ?? null } : null;
if (args.day) { if (!/^\d{4}-\d\d-\d\d$/.test(args.day)) { console.error('--day is YYYY-MM-DD'); process.exit(1); } if (asked && !asked.why) { console.error("--day differs from the scene file's date: say why with --day-why"); process.exit(1); } scene.target_date = args.day; }
const ahead = clockAhead(scene);
const fieldMeta = `data/terrain/epochs/${scene.terrain_epoch}/heightfield.json`, fieldBin = fieldMeta.replace('.json', '.bin');
const hashOf = (rel) => { const b = fs.readFileSync(path.join(ROOT, rel)); return { path: rel, bytes: b.length, sha256: sha256(b) }; };
const exporterFiles = ['export_tiles.mjs', 'tile_capture.js', 'web_drawing.js', 'web_sky.js', 'texture_positions.js', 'still_layers.js', 'scene_day.mjs', 'tile_capture_fairs.js', 'tile_capture_1893.js', 'tile_capture_fair33.js', 'web_shaders.mjs', 'web_shaders.json', ...(args.flora ? ['flora_corridor.js'] : [])].map((f) => { const b = fs.readFileSync(path.join(HERE, f)); return { path: `renderers/unreal/web_slice/${f}`, bytes: b.length, sha256: sha256(b) }; });
const exporterDigest = payloadDigest(exporterFiles);

/* ---- is anything different? ---- */
const manifestPath = path.join(OUT, 'MANIFEST.json');
const prev = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : null;
if (prev && prev.schema !== SCHEMA) { console.error(`${OUT} holds ${prev.schema}, not ${SCHEMA}`); process.exit(1); }
if (prev && prev.scene.id !== YEAR) { console.error(`${OUT} holds ${prev.scene.id}, not ${YEAR}`); process.exit(1); }
function staleness() {
  if (!prev) return ['no export yet'];
  const why = [];
  if (canon(prev.options) !== canon(options)) why.push('the options');
  if (prev.exporter.digest !== exporterDigest) why.push('the exporter');
  for (const e of prev.inputs) { const f = path.join(ROOT, e.path); if (!fs.existsSync(f)) why.push(`${e.path} (gone)`); else if (fs.statSync(f).size !== e.bytes || hashOf(e.path).sha256 !== e.sha256) why.push(e.path); }
  for (const p of prev.absent) if (fs.existsSync(path.join(ROOT, p))) why.push(`${p} (new)`);
  for (const e of prev.files) { const f = path.join(OUT, e.path); if (!fs.existsSync(f) || fs.statSync(f).size !== e.bytes) why.push(`output ${e.path} (missing or cut short)`); }
  return why;
}
const why = staleness();
if (args.plants) {   // they go with a finished export of the same web: its own code may have changed since
  const other = prev ? why.filter((w) => w !== 'the exporter') : why; if (other.length) { console.error(`PLANTS REFUSED: export the year first (${other.slice(0, 4).join('; ')})`); process.exit(1); }
}
// A year does not lose its ground plants without a word: they were packed for this folder, or its last export had them.
const hadPlants = !args['drop-plants'] && !!(prev?.plants || fs.existsSync(`${OUT}.plants`));
const withoutPlants = (said) => { console.error(`THE PLANTS ARE NOT IN THIS EXPORT: ${said}`); return 3; };
if (!why.length && !args.force && !args.plants) { console.log(JSON.stringify({ year: YEAR, unchanged: true, inputs: prev.inputs.length, payload_digest: prev.payload_digest, seconds: secs() })); process.exit(hadPlants && !prev.plants ? withoutPlants('it was written without them: run --plants') : 0); }
if (!args.plants) console.log(`stale: ${why.slice(0, 6).join('; ')}${why.length > 6 ? ` and ${why.length - 6} more` : ''}${args.force ? ' (forced)' : ''}`);
if (args.check) process.exit(3);

/* ---- serve and open ---- */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const read = new Set(), absent = new Set(), got = new Map(), coming = new Map();
// Every file goes to a staging folder beside the export first: a failed run changes nothing.
const STAGE = `${OUT}.staging-${process.pid}`;
const safe = /^((tiles\/(e-?\d+_n-?\d+|outer)|prototypes|materials)\/[A-Za-z0-9_-]+\.(glb|json)|plants\/e-?\d+_n-?\d+\.bin|sward\/ground\.bin|sky\/web\.gz)$/;
const plants = args.plants && packer({ here: HERE, out: OUT, manifest: prev, minutes: Number(args.plants) || 5, only: prev.partial ? new Set(Object.keys(prev.tiles)) : null });
if (plants && !plants.left().length) { const done = joinPlants(HERE, OUT, payloadDigest); console.log(JSON.stringify({ year: YEAR, plants: done, seconds: secs() })); process.exit(done.joined ? 0 : 1); }
let victim = null, opened = 0, planted = null;
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url.startsWith('/__tiles/stored/')) {   // the last export's own pictures, to tell a change from rounding
    const name = url.slice('/__tiles/stored/'.length), f = path.join(OUT, name); if (!safe.test(name) || !fs.existsSync(f)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': 'model/gltf-binary' }); fs.createReadStream(f).pipe(res); return;
  }
  if (url.startsWith('/__tiles/put/') && req.method === 'POST') {
    const name = url.slice('/__tiles/put/'.length); if (!safe.test(name)) { res.writeHead(400).end(); return; }
    if (!coming.has(name)) coming.set(name, []); const parts = coming.get(name); req.on('data', (d) => parts.push(d)); req.on('end', () => {
      if (req.headers['x-last'] !== '1') { res.writeHead(204).end(); return; } coming.delete(name);
      if (plants) { plants.take(name, Buffer.concat(parts)); res.writeHead(204).end(); return; }
      const b = Buffer.concat(parts), e = { path: name, bytes: b.length, sha256: sha256(b) }; got.set(name, e);
      const old = prev?.files.find((f) => f.path === name);
      if (!old || old.sha256 !== e.sha256 || !fs.existsSync(path.join(OUT, name))) { const f = path.join(STAGE, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); e.changed = true; }
      res.writeHead(204).end();
    });
    return;
  }
  const own = url.match(/^\/__tiles\/(tile_capture|tile_capture_fairs|tile_capture_1893|tile_capture_fair33|web_drawing|web_sky|texture_positions|still_layers|flora_corridor|plants_year|plants_pack)\.js$/);
  if (own) { res.writeHead(200, { 'content-type': 'text/javascript' }); fs.createReadStream(path.join(HERE, `${own[1]}.js`)).pipe(res); return; }
  if (url === '/renderers/web/index.html') opened++;
  let file = path.join(ROOT, url);
  if (file.startsWith(ROOT + path.sep) && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
  const rel = path.relative(ROOT, file);
  if (!fs.existsSync(file)) { absent.add(rel); res.writeHead(404).end(); return; }
  if (/^model/.test(sabotage ?? '') && /^assets\/.*\.glb$/.test(rel) && (victim ??= rel) === rel && (sabotage === 'model-gone' || opened < 2)) { res.destroy(); return; }   // --sabotage model, model-gone
  if (rel.endsWith('/three.core.js')) { read.add(rel); res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' }).end(fs.readFileSync(file, 'utf8') + RECORDER); return; }   // web_shaders.mjs
  read.add(rel); res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { chromium } = createRequire(path.join(HERE, 'x.js'))('playwright');
const browser = await chromium.launch({ headless: false, args: [
  // Canvas-drawn textures (signboards, garden soil) rasterised on the GPU or not, as Chromium
  // sees fit, differ by a few levels from run to run: always in software, they do not.
  '--disable-accelerated-2d-canvas',
  '--use-angle=metal', '--ignore-gpu-blocklist', '--window-position=-3000,-3000',
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--js-flags=--max-old-space-size=16384'] });
const fail = async (m) => { console.error('EXPORT REFUSED:', m); fs.rmSync(STAGE, { recursive: true, force: true }); await browser.close().catch(() => {}); process.exit(1); };
const rss = () => { try { return execFileSync('ps', ['-axo', 'rss=,ppid=,args='], { maxBuffer: 1 << 26 }).toString().split('\n').filter((l) => /--type=(renderer|gpu-process)/.test(l) && l.includes('ms-playwright')).map((l) => Number(l.trim().split(/\s+/)[0]) / 1024).reduce((a, b) => Math.max(a, b), 0); } catch { return 0; } };
let peak = 0; const watch = setInterval(() => { peak = Math.max(peak, rss()); }, 2000);
try {
  const openedAgain = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('crash', () => fail(`the page crashed after ${secs()} s, the largest browser process at ${Math.round(peak)} MB`));
  // Full detail, and the scene's own season and hour: no season is asked for, so the page takes its date's.
  await page.addInitScript((season) => localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', timeOfDay: 'daytime', ...(season ? { season } : {}) })), sabotage === 'season' ? (/-0[678]-/.test(scene.target_date) ? 'winter' : 'summer') : null);
  // warm=0: the page otherwise leaves out of a draw whatever has no program for the target yet
  // (program-warm.js), and a bake from above came back without its streets.
  // device=strong: the page otherwise times the GPU for a second, and on a busy Mac it took itself
  // for a weak computer: half-size pictures, and no wood on the woodpiles.
  // The page calls itself ready without a model that did not arrive: it asks twice, a quarter of a second apart, and goes on
  // without the building. It is opened again then, and the export says why.
  const open = new Map(), own = `http://127.0.0.1:${server.address().port}/`, name = (q) => decodeURIComponent(q.url().slice(own.length).split('?')[0]); let dropped = new Set();
  page.on('request', (q) => { if (q.url().startsWith(own)) open.set(q, Date.now()); });
  page.on('requestfinished', (q) => { open.delete(q); dropped.delete(name(q)); }); page.on('requestfailed', (q) => { if (open.delete(q)) dropped.add(name(q)); });
  for (let n = 1; ; n++) {
    open.clear(); dropped = new Set();
    await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${YEAR}&device=${sabotage === 'weak' ? 'weak' : 'strong'}&keep-geometry=1&residency=0&readback=0${args.day ? `&day=${args.day}` : ''}${sabotage === 'warm' ? '' : '&warm=0'}`);
    await page.waitForFunction(() => window.__chicago4d?.ready === true || window.__chicago4d?.error, null, { timeout: 900_000 });
    const err = await page.evaluate(() => window.__chicago4d.error && String(window.__chicago4d.error)); if (err) await fail(err);
    const lost = await page.evaluate(() => [...window.__chicago4d.registry].flatMap(([id, r]) => (r.loadFailed ? [`${id}: its model did not arrive (${r.loadFailed})`] : r.texturesLost?.length ? [`${id}: ${r.texturesLost.length} of its pictures did not arrive (${r.texturesWhy?.[0] ?? 'no reason given'})`] : [])));
    if (!lost.length) break;
    const nowhere = [...absent].filter((f) => /^assets\/.*\.glb$/.test(f));   // no use in asking again
    if (nowhere.length) await fail(`${nowhere.join(', ')} is not in this source tree. Git leaves Glessner House's large models out: tools/recover_glessner_v4.py --materialize puts them together`);
    if (n === 3) await fail(`the page was opened ${n} times and is still without ${lost.length} thing(s): ${lost.slice(0, 5).join('; ')}`);
    console.log(`opened again, because the page was ready without ${lost.length} thing(s): ${lost.slice(0, 5).join('; ')}`); openedAgain.push(...lost);
  }
  const choice = await page.evaluate(() => window.__chicago4d.device?.choice ?? null);
  if (choice?.textures !== 'full' || choice.lowMemory) await fail(`the page chose less than full detail for this computer: ${JSON.stringify(choice)}`);
  // A fair's trains, boats and wheels start from one place, so held from the first frame they stand where the next export finds them.
  if (FAIR) await page.evaluate(() => { if (window.__chicago4d.setAnimationHold(true) !== true) throw new Error('the page would not hold its clock'); });
  await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
  await page.evaluate(() => window.__chicago4d.welcome.enter('spawn'));
  await page.waitForTimeout(Number(args.settle ?? 20) * 1000);
  // Layers go on loading after "ready": nothing is read while a file is still on its way.
  const since = Date.now(), was = [...open.keys()].map(name); let still = 0;
  while (still < 4) { await page.waitForTimeout(250); still = open.size ? 0 : still + 1; if (Date.now() - since > 120_000) await fail(`after two minutes the page still waits for ${[...open.keys()].map(name).slice(0, 5).join(', ')}`); }
  if (was.length) console.log(`waited ${Math.round((Date.now() - since) / 100) / 10} s more for ${was.length} file(s): ${was.slice(0, 5).join(', ')}`);
  if (dropped.size) await fail(`${dropped.size} file(s) the page asked for never arrived: ${[...dropped].slice(0, 5).join(', ')}`);
  const shown = await page.evaluate(async () => { const a = window.__chicago4d, w = a.weather?.current, { leavesNow } = await import('/__tiles/tile_capture.js'); return { date: a.world.sunDate, season: a.season?.current ?? null, season_date: a.season?.date ?? null, hour: a.timeOfDay?.current?.hhmm ?? null, sun: a.world.direction.toArray(), leaves: await leavesNow(),
    weather: w ? { cloud: w.cloud, precip: w.precip, haze: w.haze, basis: w.basis, record: w.record?.id ?? null, wind_mps: w.windMps, wind_from: w.windFrom } : null }; });
  const wrongDay = dayFaults(scene, shown); if (wrongDay.length) await fail(`not the scene's own day: ${wrongDay.join('; ')}`);
  const bootS = secs(), box = JSON.parse(fs.readFileSync(path.join(ROOT, fieldMeta))).box_local_enu_m;
  const bounds = { i0: Math.floor(box.e[0] / T), i1: Math.ceil(box.e[1] / T) - 1, j0: Math.floor(box.n[0] / T), j1: Math.ceil(box.n[1] / T) - 1 };
  console.log(`town ready in ${bootS} s; ${(bounds.i1 - bounds.i0 + 1) * (bounds.j1 - bounds.j0 + 1)} tiles in the measured field`);
  if (plants) {
    const left = await plants.run(page, (s) => console.log(s)), done = left ? { joined: false, why: `${left} tiles are not packed yet` } : joinPlants(HERE, OUT, payloadDigest);
    if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 5));
    console.log(JSON.stringify({ year: YEAR, plants: done, seconds: secs() })); clearInterval(watch); await browser.close(); server.close(); process.exit(left ? 3 : 0);
  }
  const result = await page.evaluate(async ({ T, bounds, tiles, layers, bakePx, spawn, walks, sabotage, fixture, stored, fair }) => {
    const m = await import('/__tiles/tile_capture.js'), { shownSky, skyPicture, packed } = await import('/__tiles/web_sky.js'); let only = null;
    if (tiles) { const [i0, j0, i1, j1] = tiles.split(',').map(Number); only = new Set(); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) only.add(`e${i}_n${j}`); }
    await m.hold(); const shown = shownSky();
    const took = await m.capture({ tile: T, tiles: only, bounds, layers: layers?.split(',') ?? null, bakePx, spawn, sabotage, fixture, stored, fair, corridors: walks?.map((w) => ({ from: w.slice(0, 2), to: w.slice(2, 4), width_m: w[4] })) });
    const at = performance.now(), { px, ...sky } = skyPicture({ spawn, sabotage }); await m.put('sky/web.gz', await packed(px, sky.size));   // last: the bakes need the page's own clouds
    return { ...took, sky: { ...sky, shown }, skyMs: performance.now() - at };
  }, { T, bounds, tiles: options.tiles, layers: options.layers, bakePx: options.bake_px, spawn: scene.spawn, walks, sabotage, fixture, fair: FAIR ? { day: scene.target_date, eyes: recordSpots(ROOT, YEAR) } : null, stored: (prev?.files ?? []).map((f) => f.path.match(/^tiles\/(.+)\/ground\.glb$/)?.[1]).filter(Boolean) });
  if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 5));
  if (result.notes.badBakes.length) await fail(`${result.notes.badBakes.length} bakes from above are not whole: ${result.notes.badBakes.slice(0, 5).join('; ')}`);
  // Nothing the page draws may go missing without a word: each layer is carried or named as left out.
  const named = new Set([...result.layers, ...result.notes.layersSkipped.map((l) => l.replace(/ \(hidden\)$/, ''))]), silent = result.notes.layersDrawn.filter((l) => !named.has(l));
  if (silent.length) await fail(`the page draws ${silent.join(', ')}, which this neither carries nor names as left out`);
  if (!Object.keys(result.tiles).length) await fail('no tile came back');
  if (!got.has('sky/web.gz')) await fail("the picture of the web's sky did not come back");
  // What the web draws in a shader is carried, or named as missing with its area; a file nobody has spoken about stops it here.
  const { unknown, ...shaders } = judge(result.shaders, webShaders());
  if (unknown.length) { fs.writeFileSync(`${path.resolve(args.out)}.unspoken.json`, JSON.stringify({ unknown, covered: result.shaders }, null, 1)); await fail(`${unknown.length} shader change(s) of the web that web_shaders.json does not speak of: ${unknown.slice(0, 12).join('; ')}`); }

  /* ---- the manifest ---- */
  const files = [...got.values()].map(({ path: p, bytes, sha256: s }) => ({ path: p, bytes, sha256: s })).sort(byPath);
  const by = new Map(files.map((f) => [f.path, f]));
  const field = fs.readFileSync(path.join(ROOT, fieldBin)), meta = JSON.parse(fs.readFileSync(path.join(ROOT, fieldMeta)));
  const cut = (i, j) => {   // the tile's own samples, so a stamp moves only with its own ground
    const c0 = Math.max(0, Math.floor((i * T - meta.origin_e) / meta.cell_m)), c1 = Math.min(meta.cols - 1, Math.ceil(((i + 1) * T - meta.origin_e) / meta.cell_m));
    const r0 = Math.max(0, Math.floor((j * T - meta.origin_n) / meta.cell_m)), r1 = Math.min(meta.rows - 1, Math.ceil(((j + 1) * T - meta.origin_n) / meta.cell_m));
    const h = createHash('sha256').update(`${meta.scale} ${meta.offset}\n`); for (let r = r0; r <= r1; r++) h.update(field.subarray((r * meta.cols + c0) * 2, (r * meta.cols + c1 + 1) * 2)); return h.digest('hex');
  };
  const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { maxBuffer: 1 << 28 }).toString().trim();
  let commit = null, dirty = []; try { commit = git('rev-parse', 'HEAD'); const pre = git('rev-parse', '--show-prefix'); dirty = git('status', '--porcelain', '--untracked-files=no').split('\n').map((l) => l.slice(3).replace(pre, '')).filter((p) => read.has(p)); } catch { /* an unpacked bundle */ }
  const inputs = [...read].sort().map(hashOf);
  const under = (re) => payloadDigest(inputs.filter((e) => re.test(e.path)));
  const tiles = {}; let changedTiles = [];
  for (const [k, r] of Object.entries(result.tiles)) {
    const own = files.filter((f) => f.path.startsWith(`tiles/${k}/`));
    const stands = new Set();   // the building masters placed here: a changed one changes its tile
    const deps = new Set(r.meshes.map((m) => m.material).filter((m) => by.has(`materials/${m}.glb`)).map((m) => `materials/${m}.glb`));
    const placed = by.has(`tiles/${k}/instances.json`) ? JSON.parse(fs.readFileSync([path.join(STAGE, `tiles/${k}/instances.json`), path.join(OUT, `tiles/${k}/instances.json`)].find((f) => fs.existsSync(f)))) : { instances: [], structures: [] };
    for (const s of placed.structures) stands.add(`assets/${s.asset}`);
    for (const i of placed.instances) { deps.add(`prototypes/${i.prototype}.glb`); for (const m of result.prototypes[i.prototype].materials) deps.add(`materials/${m}.glb`); }
    const m = k.match(/^e(-?\d+)_n(-?\d+)$/);
    const bounds_m = m ? { e: [+m[1] * T, (+m[1] + 1) * T], n: [+m[2] * T, (+m[2] + 1) * T] } : null;
    const stamp = { heightfield_sha256: m ? cut(+m[1], +m[2]) : null, content: payloadDigest(own), uses: payloadDigest([...deps].map((d) => by.get(d))), masters: payloadDigest(inputs.filter((e) => stands.has(e.path))) };
    const digest = sha256(canon(stamp)), old = prev?.tiles[k];
    if (old?.stamp.digest !== digest) changedTiles.push(k);
    tiles[k] = { bounds_m, stamp: { ...stamp, digest }, changed_in: old?.stamp.digest === digest ? old.changed_in : commit, uses: [...deps].sort(), ...r };
  }
  const gone = Object.keys(prev?.tiles ?? {}).filter((k) => !tiles[k]);
  const { ms, rounded, ...notes } = result.notes;
  const manifest = { schema: SCHEMA, scene: { id: YEAR, title: scene.title, target_date: scene.target_date, ...(asked ? { day_asked: asked } : {}), ...(ahead ? { clock: { ahead_of_local_mean_solar_min: ahead, why: 'the web keeps Central daylight time (renderers/web/js/fair-air-1933.js); the scene file says local mean solar time', scene_file_note: scene.lighting?.note ?? null } } : {}), terrain_epoch: scene.terrain_epoch, spawn: scene.spawn, lighting: scene.lighting ?? null, shown: { date: shown.date, season: shown.season, hour: shown.hour, weather: shown.weather, leaves: shown.leaves }, sun: result.sun, places: result.places },
    source: { repository: 'kevinrhaas/chicago', commit, modified: dirty.sort(), inputs_digest: payloadDigest(inputs), heightfield_sha256: sha256(field), records_sha256: under(/^data\/(?!terrain\/)/), code_sha256: under(/^renderers\//), assets_sha256: under(/^assets\//) },
    exporter: { files: exporterFiles, digest: exporterDigest }, options, partial: !!(options.tiles || options.layers), frame: 'renderer world: x=east, y=up, z=-north, metres; a tile\'s geometry is relative to its origin',
    grid: { tile_m: T, ...bounds }, totals: { tiles: Object.keys(tiles).length, prototypes: Object.keys(result.prototypes).length, materials: Object.keys(result.materials).length, bytes: files.reduce((n, f) => n + f.bytes, 0), web_scene: result.census },
    payload_digest: payloadDigest(files), layers: result.layers, unsupported: { shader_patches_not_carried: shaders.gaps, omitted: notes.omitted, layers_not_tiled: notes.layersSkipped }, notes, tiles, web_shaders: { files: shaders.files, claims: shaders.claims }, prototypes: result.prototypes, materials: result.materials, far_layer: result.far_layer ?? null, sky: { file: 'sky/web.gz', ...result.sky }, files, inputs, absent: [...absent].sort() };
  /* ---- write: only what changed, the manifest last ---- */
  let wrote = 0, bytes = 0; const keep = new Set(files.map((f) => f.path));
  for (const e of got.values()) if (e.changed) { const to = path.join(OUT, e.path); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(path.join(STAGE, e.path), to); wrote++; bytes += e.bytes; }
  let removed = 0; for (const f of prev?.files ?? []) if (!keep.has(f.path)) { fs.rmSync(path.join(OUT, f.path), { force: true }); removed++; }
  for (const k of gone) fs.rmSync(path.join(OUT, 'tiles', k), { recursive: true, force: true });
  fs.writeFileSync(manifestPath + '.tmp', JSON.stringify(manifest, null, 1) + '\n'); fs.renameSync(manifestPath + '.tmp', manifestPath);
  planted = joinPlants(HERE, OUT, payloadDigest); if (planted) console.log(`plants: ${JSON.stringify(planted)}`);
  peak = Math.max(peak, rss());
  // Times, sizes and the clock are a receipt, never part of the export's identity.
  const receipt = { year: YEAR, ...(openedAgain.length ? { opened_again_without: openedAgain } : {}), tiles: Object.keys(tiles).length, tiles_changed: changedTiles.length, tiles_retired: gone.length, changed: changedTiles.slice(0, 40), pictures_kept_but_for_rounding: Object.keys(rounded).length, most_pixels_off_by_one: Math.max(0, ...Object.values(rounded)), files_written: wrote, bytes_written: bytes, files_removed: removed, files: files.length, bytes: manifest.totals.bytes, payload_digest: manifest.payload_digest, seconds: secs(), boot_seconds: bootS, capture_ms: ms, sky_ms: Math.round(result.skyMs), largest_browser_process_mb: Math.round(peak), at: new Date().toISOString() };
  fs.writeFileSync(args.receipt ? path.resolve(args.receipt) : `${OUT}.receipt.json`, JSON.stringify(receipt, null, 1));
  console.log(JSON.stringify(receipt));
} catch (e) { await fail(e.stack || e.message); }
clearInterval(watch); fs.rmSync(STAGE, { recursive: true, force: true }); await browser.close(); server.close(); process.exit(hadPlants && !planted?.joined ? withoutPlants(planted?.why ?? 'they are not packed') : 0);
