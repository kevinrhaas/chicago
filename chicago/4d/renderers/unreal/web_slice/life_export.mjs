#!/usr/bin/env node
/**
 * life_export.mjs: who is out of doors along a year's walking route, and the dresses they wear (docs/unreal/TILES.md, "The people").
 *
 *   node life_export.mjs --year 1835 --out <dir> [--route routes/lake_street.year-1835.txt] [--reach 250] [--source <chicago/4d>] [--force] [--check]
 *   node life_export.mjs --year 1835 --out <dir> --witness <file.json>      what the running page draws, for test_life_contract.py
 *
 * <dir> can be a finished year export (export_tiles.mjs): the life lies beside it in files of its own, and the town is not read again.
 *   LIFE.json           the stamp: which of the web's files it was made from, and the hash of every file below. Written last.
 *   life/people.json    each person: dress, place, heading, what they do, a walker's round, their own colours, height and build.
 *   life/dresses/       each dress once, with the movements stand, talk and walk. join_people.py takes this folder.
 *
 * Exit: 0 written or unchanged; 1 refused (nothing written); with --check, 3 when stale.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dayFaults } from './scene_day.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SCHEMA = 'chicago4d-life/1';
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => { if (v.startsWith('--')) a.push([v.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']); return a; }, []));
if (!args.year || !args.out) { console.error('usage: life_export.mjs --year <year> --out <dir>'); process.exit(1); }
const YEAR = args.year, ROOT = path.resolve(args.source || path.join(HERE, '../../..')), OUT = path.resolve(args.out), STAMP = path.join(OUT, 'LIFE.json'), t0 = Date.now(), secs = () => Math.round((Date.now() - t0) / 100) / 10;
const refuse = (m) => { console.error('LIFE REFUSED:', m); process.exit(1); };
const sha256 = (b) => createHash('sha256').update(b).digest('hex'), byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
/** The tiles' own digest of a set of files (tools/scene_bundle.py payload_digest). */
const payloadDigest = (entries) => sha256([...entries].sort(byPath).map((e) => `${e.sha256}  ${e.path}\n`).join(''));
const fileOf = (root, rel) => { const b = fs.readFileSync(path.join(root, rel)); return { path: rel, bytes: b.length, sha256: sha256(b) }; };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return refuse(`${f} cannot be read: ${e.message}`); } };

const routeFile = path.resolve(args.route ?? path.join(HERE, 'routes', fs.readdirSync(path.join(HERE, 'routes')).find((f) => f.endsWith(`.year-${YEAR}.txt`)) ?? refuse(`no walking route for ${YEAR} in routes/: name one with --route`)));
const route = fs.readFileSync(routeFile, 'utf8').split('\n').map((l) => l.replace(/#.*/, '').split(',').map((v) => v.trim())).filter((l) => l.length >= 3).map((l) => [Number(l[1]), Number(l[2])]);
if (route.length < 2 || !route.flat().every(Number.isFinite)) refuse(`${routeFile} is not a route: a name, metres east and metres north on each line`);
const options = { reach_m: Number(args.reach ?? 250), detail_level: 1, route: { file: path.basename(routeFile), sha256: sha256(fs.readFileSync(routeFile)) } };
const exporter = ['life_export.mjs', 'life_capture.js', 'life_walk.mjs', 'tile_capture.js', 'scene_day.mjs'].map((f) => ({ ...fileOf(HERE, f), path: `renderers/unreal/web_slice/${f}` }));
const scene = readJson(path.join(ROOT, `data/scenes/${YEAR}.json`));

/** What the tiles lay higher than the web draws it, and by how much: read from the tiles' own text, so that feet and streets cannot part. */
const tiles = fs.readFileSync(path.join(HERE, 'tile_capture.js'), 'utf8'), laid = { sheets: tiles.match(/^const DRAPED = new Set\(\[(.*)\]\);/m)?.[1].split(',').map((s) => s.trim().replace(/'/g, '')), lift_m: Number(tiles.match(/^const DRAPE_LIFT_M = ([\d.]+);/m)?.[1]) };
if (!laid.sheets?.length || !(laid.lift_m > 0)) refuse('tile_capture.js no longer says how high it lays the streets (DRAPED, DRAPE_LIFT_M)');

/* ---- is anything different? ---- */
const prev = fs.existsSync(STAMP) ? readJson(STAMP) : null;
if (prev && prev.schema !== SCHEMA) refuse(`${STAMP} is ${prev.schema}, not ${SCHEMA}`);
if (prev && prev.scene.id !== YEAR) refuse(`${OUT} holds the people of ${prev.scene.id}, not of ${YEAR}`);
const town = fs.existsSync(path.join(OUT, 'MANIFEST.json')) ? readJson(path.join(OUT, 'MANIFEST.json')) : null;
if (town && town.scene?.id !== YEAR) refuse(`${OUT} holds the town of ${town.scene?.id}, not of ${YEAR}`);
/** The ground and the records the town was made from must still be these: else its people would stand on another ground. */
const townMoved = (town?.inputs ?? []).filter((e) => e.path.startsWith('data/') && (!fs.existsSync(path.join(ROOT, e.path)) || fileOf(ROOT, e.path).sha256 !== e.sha256)).map((e) => e.path);
if (townMoved.length && !args.witness) refuse(`the town in ${OUT} was made from other records (${townMoved.slice(0, 4).join(', ')}): export the town again first`);
const why = !prev ? ['no people yet'] : [
  ...(JSON.stringify(prev.options) !== JSON.stringify(options) ? ['the options or the route'] : []), ...(prev.exporter.digest !== payloadDigest(exporter) ? ['the exporter'] : []),
  ...prev.inputs.filter((e) => !fs.existsSync(path.join(ROOT, e.path)) || fileOf(ROOT, e.path).sha256 !== e.sha256).map((e) => e.path), ...prev.absent.filter((p) => fs.existsSync(path.join(ROOT, p))).map((p) => `${p} (new)`),
  ...prev.files.filter((e) => !fs.existsSync(path.join(OUT, e.path)) || fileOf(OUT, e.path).sha256 !== e.sha256).map((e) => `output ${e.path} (missing or changed)`)];
if (!args.witness) {
  if (!why.length && !args.force) { console.log(JSON.stringify({ year: YEAR, unchanged: true, payload_digest: prev.payload_digest, seconds: secs() })); process.exit(0); }
  console.log(`stale: ${why.slice(0, 6).join('; ')}${why.length > 6 ? ` and ${why.length - 6} more` : ''}${args.force ? ' (forced)' : ''}`); if (args.check) process.exit(3);
}

/* ---- serve and open: as export_tiles.mjs does ---- */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const read = new Set(), absent = new Set(), got = new Map(), HELPERS = /^\/__tiles\/((?:life_capture|tile_capture|web_drawing|texture_positions|still_layers)\.js|life_walk\.mjs)$/, TAKES = /^life\/dresses\/figure_[a-z0-9_]+\.glb$/;
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]), put = url.startsWith('/__tiles/put/') && req.method === 'POST' && url.slice('/__tiles/put/'.length), own = url.match(HELPERS);
  if (put) { if (!TAKES.test(put)) { res.writeHead(400).end(); return; } const parts = []; req.on('data', (d) => parts.push(d)); req.on('end', () => { got.set(put, Buffer.concat(parts)); res.writeHead(204).end(); }); return; }
  if (own) { res.writeHead(200, { 'content-type': 'text/javascript' }); fs.createReadStream(path.join(HERE, own[1])).pipe(res); return; }
  let file = path.join(ROOT, url); if (file.startsWith(ROOT + path.sep) && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
  const rel = path.relative(ROOT, file); if (!fs.existsSync(file)) { absent.add(rel); res.writeHead(404).end(); return; }
  read.add(rel); res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(file).pipe(res);
});
await new Promise((k) => server.listen(0, '127.0.0.1', k));
const { chromium } = createRequire(path.join(HERE, 'x.js'))('playwright');
const browser = await chromium.launch({ headless: false, args: ['--disable-accelerated-2d-canvas', '--use-angle=metal', '--ignore-gpu-blocklist', '--window-position=-3000,-3000', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--js-flags=--max-old-space-size=16384'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', timeOfDay: 'daytime' })));
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${YEAR}&device=strong&keep-geometry=1&residency=0&readback=0&warm=0`);
  await page.waitForFunction(() => window.__chicago4d?.ready === true || window.__chicago4d?.error, null, { timeout: 900_000 });
  // Held at once: nobody has gone anywhere yet, and the next export finds them where this one did.
  const state = await page.evaluate(() => { const a = window.__chicago4d, held = a.setAnimationHold?.(true); return { error: a.error && String(a.error), held, people: !!(a.days && a.crowd && a.humans && a.standPlace), choice: a.device?.choice ?? null }; });
  if (state.error) throw new Error(state.error);
  if (!state.people || state.held !== true) throw new Error(`the ${YEAR} page has no day, crowd or clock to read its people from`);
  if (state.choice?.textures !== 'full' || state.choice.lowMemory) throw new Error(`the page chose less than full detail for this computer: ${JSON.stringify(state.choice)}`);
  const call = (name, ...rest) => page.evaluate(async ([name, rest]) => (await import('/__tiles/life_capture.js'))[name](...rest), [name, rest]);

  if (args.witness) {
    const told = readJson(path.join(OUT, 'life/people.json')).people, points = (a, b) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)); return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
    const list = await call('outdoors', route, options.reach_m), rows = new Map(list.town.map((o) => [o.person, o]));
    const ours = await call('amiss', told.map((p) => ({ id: p.id, points: p.path ? points(p.path.from, p.path.to) : [p.place.slice(0, 2)] })));
    const webs = await call('amiss', list.chosen.map((k) => rows.get(k)).map((o) => ({ id: o.person, points: o.to && o.activity === 'walk' ? points([o.at.e, o.at.n], [o.to.e, o.to.n]) : [[o.at.e, o.at.n]] })));
    await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
    await page.evaluate(() => window.__chicago4d.welcome.enter('spawn')); await page.waitForTimeout(5000);
    fs.writeFileSync(path.resolve(args.witness), JSON.stringify({ scene: YEAR, when: list.when, route, reach_m: options.reach_m, days_list: list.chosen.map((k) => rows.get(k)), amiss: { file: ours, web: webs }, timeline: [...await call('timeline', list, route[0]), ...await call('timeline', list, route.reduce((p, q) => (q[0] > p[0] ? q : p)))], drawn: await call('drawn', route) }, null, 1));
    console.log(JSON.stringify({ year: YEAR, witness: path.resolve(args.witness), page_errors: errors.length, seconds: secs() }));
  } else {
    const shown = await page.evaluate(() => { const a = window.__chicago4d; return { date: a.world.sunDate, season: a.season?.current ?? null, season_date: a.season?.date ?? null, hour: a.timeOfDay?.current?.hhmm ?? null, sun: a.world.direction.toArray() }; }), wrong = dayFaults(scene, shown);
    if (wrong.length) throw new Error(`not the scene's own day: ${wrong.join('; ')}`);
    const list = await call('outdoors', route, options.reach_m); if (!list.chosen.length) throw new Error(`nobody is out of doors within ${options.reach_m} m of the route`);
    const { people, lost, problems, pace_m_s, raised, apart } = await call('places', list, route, laid);
    if (lost.length) throw new Error(`the crowd never showed ${lost.length} of them: ${lost.slice(0, 5).join(', ')}`);
    if (problems.length) throw new Error(`the crowd: ${problems.slice(0, 3).map(String).join('; ')}`);
    console.log(`${people.length} people placed after ${secs()} s, ${raised.people} of them raised to what is drawn, at most ${raised.most_m} m; ${apart.moved} set aside from others, at most ${apart.most_m} m`);
    const looks = await call('looks', people), dresses = {};
    for (const p of people) Object.assign(p, { looks: looks.people[p.id] });
    for (const name of Object.keys(looks.dresses)) { dresses[name] = { worn_by: people.filter((p) => p.dress === name).length, ...await call('dress', name, { level: options.detail_level, hair: looks.dresses[name].hair }), ...looks.dresses[name] }; console.log(`${name} after ${secs()} s`); }
    for (const p of people) { const has = dresses[p.dress].movements; p.plays = has[p.does] ? p.does : 'stand'; if (p.does === 'work') p.work_not_recorded = true; }
    // The joiner takes the web's own coarser levels of each dress: they are sources too.
    for (const name of Object.keys(dresses)) for (const k of [2, 3]) { const f = `assets/humans/web/${name}.lod${k}.glb`; if (!fs.existsSync(path.join(ROOT, f))) throw new Error(`${f} is not in this source tree`); read.add(f); }
    got.set('life/people.json', Buffer.from(JSON.stringify({ scene: YEAR, when: list.when, frame: 'place is metres east, metres north, metres up, the feet on the ground as the tiles draw it; world x = east, y = up, z = -north as in the tiles; heading_deg is clockwise from north', clock: 'everybody sets off at nought; start_s is how far into their round a walker is then', people }, null, 1) + '\n'));

    const files = [...got].map(([p, b]) => ({ path: p, bytes: b.length, sha256: sha256(b) })).sort(byPath), inputs = [...read].sort().map((f) => fileOf(ROOT, f)), count = (k) => people.reduce((m, p) => ({ ...m, [p[k]]: (m[p[k]] ?? 0) + 1 }), {});
    let commit = null; try { commit = execFileSync('git', ['-C', ROOT, 'rev-parse', 'HEAD']).toString().trim(); } catch { /* an unpacked bundle */ }
    const stamp = { schema: SCHEMA, scene: { id: YEAR, title: scene.title, target_date: scene.target_date, when: list.when }, source: { repository: 'kevinrhaas/chicago', commit, inputs_digest: payloadDigest(inputs) }, exporter: { files: exporter, digest: payloadDigest(exporter) }, options, route,
      totals: { people: people.length, dresses: Object.keys(dresses).length, does: count('does'), paths: people.filter((p) => p.path).length, bytes: files.reduce((n, f) => n + f.bytes, 0) }, pace_m_s, ground: { ...laid, raised }, apart, left_out: { with_a_team: list.with_a_team }, dresses, payload_digest: payloadDigest(files), files, inputs, absent: [...absent].sort() };
    /* ---- write: the stamp goes first and comes back last, so a half-written export has none ---- */
    fs.rmSync(STAMP, { force: true });
    for (const [p, b] of got) { const to = path.join(OUT, p); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b); }
    for (const f of prev?.files ?? []) if (!got.has(f.path) && /^life\//.test(f.path)) fs.rmSync(path.join(OUT, f.path), { force: true });
    fs.writeFileSync(`${STAMP}.tmp`, JSON.stringify(stamp, null, 1) + '\n'); fs.renameSync(`${STAMP}.tmp`, STAMP);
    console.log(JSON.stringify({ year: YEAR, ...stamp.totals, page_errors: [...new Set(errors)].slice(0, 3), payload_digest: stamp.payload_digest, seconds: secs() }));
  }
} catch (e) { await browser.close().catch(() => {}); refuse(e.stack || e.message); }
await browser.close(); server.close(); process.exit(0);
