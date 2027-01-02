#!/usr/bin/env node
// people_review_shots.mjs — close-ups and short motion strips of the town's people, for a reviewer
// who judges the people-realism tickets by eye (the owner, 2026-12-26: "one workflow file and its
// runs for the people review. Keep the runs to what the review needs").
//
//   node tools/people_review_shots.mjs --leg stage|1904|1871|1835|1812 --out DIR [--groups a,b] [--w 1600 --h 1000]
//   node tools/people_review_shots.mjs --merge DIR          (writes DIR/shots.json from DIR/shots-<leg>.json)
//   node tools/people_review_shots.mjs --list               (the built-in shot list, and which leg draws it)
//   node tools/people_review_shots.mjs --leg L [--groups a,b] --has-work   (true when that leg draws a selected group)
//
// Run from chicago/4d. It serves this tree on a loopback port and draws in headless Chromium with
// software WebGL (SwiftShader), at the Full tier, on a 1600x1000 viewport. Two kinds of page:
//
//   STAGE  the repo's own test pages, which draw one or a few people through humans.js exactly as the
//          town does, on open ground in a stage light: tools/people_match_stage.html (the people
//          match's stage), tools/human_task_strip.html (a body at a kind of work) and
//          tools/human_fabric_sheet.html (a recorded person dressed as the town dresses them).
//   TOWN   the walk app itself (renderers/web/index.html?year=Y). Its animation loop is stopped and
//          the app is stepped by hand, 0.05 s of scene time a step with drawing suppressed (as
//          tools/qa_town_tasks_t3553.mjs does), and each saved frame is drawn once from a camera set
//          for that shot. Scene times in shots.json are those steps, so they are exact.
//
// Every shot is a group's (skin, eyes, hair, collars, materials, riders, feet, doorways, groups,
// finger, clothing, encounter: the review's look checks). A shot that cannot be found or drawn is
// written into shots.json as a failure with its reason, and the rest go on. Where an exact person or
// place is not in the town, the nearest equivalent is drawn and `substitution` says so.
//
// It judges nothing: what each picture shows is described, and whether it looks right is the
// reviewer's call. A software renderer draws every frame: deterministic, not a hardware claim.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] != null && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const has = (k) => args.includes(k);

export const GROUPS = Object.freeze({
  skin: { tickets: ['H11'], looks_for: 'Close faces (1 m) of three people of different ages, in daylight, overcast and lamplight or backlight.' },
  eyes: { tickets: ['H12', 'H13'], looks_for: 'Eyes at 1 m and 3 m: gaze to either side and down, and mid-blink.' },
  hair: { tickets: ['H17'], looks_for: 'Hair and hats on a walking person, as a frame strip.' },
  collars: { tickets: ['H22'], looks_for: "Men's collars and ties through a turn, women's apron bibs, soldiers' crossbelts at the 1812 fort." },
  materials: { tickets: ['H24'], looks_for: 'Wool, cotton, silk, felt and leather close up, under one light.' },
  riders: { tickets: ['H26'], looks_for: 'Riders on horseback and the Glessner carriage passenger, side views at saddle height; each riding year\'s ridden horse\'s hooves against the ground from the flat side at road level (T-4739).' },
  feet: { tickets: ['H28', 'H30'], looks_for: 'Walking feet on plank walks and on steps, as frame strips from a low camera.' },
  doorways: { tickets: ['H36'], looks_for: 'A 1904 Prairie Avenue door up steps with a person going in, as a frame strip.' },
  groups: { tickets: ['H37'], looks_for: '1871 State Street on a Sunday afternoon: parties walking together, as a frame strip; a 1904 household walking (the Fields); an 1835 doorstep at noon (talk at the door, children at play); the 1933 23rd Street ticket queue over 30 s.' },
  finger: { tickets: ['H44'], looks_for: "The maid at work with a broom: her hand close up, as a frame strip." },
  clothing: { tickets: ['T-3553'], looks_for: 'The six-role wardrobe from the front, the side, the back and seated.' },
  encounter: { tickets: ['H45'], looks_for: 'One Prairie Avenue street encounter, walking up to a person, as a frame strip.' },
});
// Which leg (one CI job each) draws which group's shots. A group may span legs.
export const LEGS = Object.freeze({
  stage: ['skin', 'eyes', 'hair', 'collars', 'materials', 'finger', 'clothing'],
  1904: ['riders', 'doorways', 'feet', 'encounter', 'groups'],
  1871: ['groups'],
  1835: ['feet', 'riders', 'groups'],
  1812: ['collars', 'groups', 'clothing', 'riders'],
});

// ---- merge mode ----------------------------------------------------------------------------
if (has('--merge')) {
  const dir = path.resolve(opt('--merge'));
  const parts = fs.readdirSync(dir).filter((f) => /^shots-.+\.json$/.test(f)).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const merged = { tool: 'chicago/4d/tools/people_review_shots.mjs', merged_from: parts.map((p) => p.leg), tree: parts[0]?.tree ?? null,
    renderer: parts[0]?.renderer ?? null, viewport: parts[0]?.viewport ?? null, tier: parts[0]?.tier ?? null, legs: {}, groups: {}, failures: [] };
  for (const [g, def] of Object.entries(GROUPS)) merged.groups[g] = { ...def, shots: [] };
  for (const p of parts) {
    merged.legs[p.leg] = { seconds: p.seconds, url: p.url ?? null, build: p.build ?? null, page_errors: p.page_errors ?? [], missing_404: p.missing_404 ?? [], notes: p.notes ?? [] };
    for (const s of p.shots) merged.groups[s.group]?.shots.push(s);
    merged.failures.push(...p.failures);
  }
  for (const g of Object.values(merged.groups)) {
    g.stills = g.shots.filter((s) => s.kind === 'still').length;
    g.strips = g.shots.filter((s) => s.kind === 'strip').length;
    g.images = g.shots.reduce((k, s) => k + (s.kind === 'strip' ? s.frames.length : 1), 0);
  }
  fs.writeFileSync(path.join(dir, 'shots.json'), JSON.stringify(merged, null, 1) + '\n');
  for (const [g, v] of Object.entries(merged.groups)) console.log(`${g.padEnd(10)} ${v.stills} stills, ${v.strips} strips, ${v.images} images`);
  if (merged.failures.length) console.log(`failures (${merged.failures.length}):\n  ${merged.failures.map((f) => `${f.group}/${f.shot}: ${f.error}`).join('\n  ')}`);
  process.exit(0);
}
if (has('--list')) {
  for (const [leg, gs] of Object.entries(LEGS)) console.log(`${leg}: ${gs.join(', ')}`);
  process.exit(0);
}

const LEG = opt('--leg');
if (!LEGS[LEG]) { console.error(`--leg must be one of ${Object.keys(LEGS).join(', ')}`); process.exit(2); }
const OUT = path.resolve(opt('--out', 'people-review'));
const PREVIEWS = opt('--previews') ? path.resolve(opt('--previews')) : null;   // 960-pixel JPEG copies, for a log
const W = Number(opt('--w', 1600)), H = Number(opt('--h', 1000));
const wanted = (opt('--groups', '') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
for (const g of wanted) if (!GROUPS[g]) { console.error(`no group "${g}" (groups: ${Object.keys(GROUPS).join(', ')})`); process.exit(2); }
const groups = LEGS[LEG].filter((g) => !wanted.length || wanted.includes(g));
if (has('--has-work')) { console.log(groups.length ? 'true' : 'false'); process.exit(0); }
fs.mkdirSync(OUT, { recursive: true });
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; } };
const record = { leg: LEG, tool: 'chicago/4d/tools/people_review_shots.mjs', tree: git('rev-parse', 'HEAD') || null,
  date: new Date().toISOString(), renderer: 'Chromium headless, SwiftShader (software WebGL)', viewport: [W, H], tier: 'full',
  groups, shots: [], failures: [], page_errors: [], missing_404: [], notes: [], seconds: 0 };
const writeRecord = () => fs.writeFileSync(path.join(OUT, `shots-${LEG}.json`), JSON.stringify(record, null, 1) + '\n');
if (!groups.length) { console.log(`leg ${LEG}: no selected group is drawn here`); writeRecord(); process.exit(0); }

async function loadPlaywright() {
  try { return await import('playwright'); } catch {
    const require = createRequire(path.join(execFileSync('npm', ['root', '-g']).toString().trim(), 'x'));
    return require('playwright');
  }
}
const { chromium } = await loadPlaywright();

// ---- static server (this tree, read only) ----------------------------------------------------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.geojson': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const missing = new Map();
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(ROOT, url);
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch { /* 404 below */ }
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
    missing.set(url, (missing.get(url) ?? 0) + 1);
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(0);
const log = (...a) => console.log(`[${LEG} ${secs()}s]`, ...a);

const r2 = (v) => (typeof v === 'number' ? +v.toFixed(2) : v);
const round = (o) => (Array.isArray(o) ? o.map(round) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v)])) : r2(o));
function fileFor(group, name) {
  fs.mkdirSync(path.join(OUT, group), { recursive: true });
  return path.join(group, `${name}.png`);
}
async function grab(page, rel) { await page.screenshot({ path: path.join(OUT, rel), timeout: 900_000 }); return rel; }
function addShot(s) { record.shots.push(round(s)); writeRecord(); log(`${s.group}/${s.id}: ${s.kind === 'strip' ? `${s.frames.length} frames` : 'still'}`); }
async function attempt(group, id, fn) {
  if (!groups.includes(group)) return;
  const s0 = Date.now();
  try { await fn(); } catch (e) {
    const error = String(e?.message ?? e).split('\n').slice(0, 3).join(' | ').slice(0, 600);
    record.failures.push({ group, shot: id, leg: LEG, error });
    writeRecord();
    log(`${group}/${id}: FAILED ${error}`);
  }
  log(`${group}/${id} took ${((Date.now() - s0) / 1000).toFixed(0)} s`);
}
function watch(page, tag) {
  page.on('pageerror', (e) => { if (record.page_errors.length < 60) record.page_errors.push(`${tag}: ${String(e.message ?? e).slice(0, 300)}`); });
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource') && record.page_errors.length < 60) record.page_errors.push(`${tag}: console: ${m.text().slice(0, 300)}`); });
  page.setDefaultTimeout(900_000);
}

// =============================================================================================
// STAGE: tools/people_match_stage.html (one body, the town's humans.js, open ground, stage light)
// =============================================================================================
async function stagePage(asset, instance, year, tag) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  watch(page, tag);
  const q = new URLSearchParams({ asset, year: String(year), lod: '0', w: String(W), h: String(H) });
  if (instance) q.set('instance', instance);
  await page.goto(`${BASE}/tools/people_match_stage.html?${q}`, { waitUntil: 'domcontentloaded', timeout: 300_000 });
  await page.waitForFunction(() => !!window.__stage?.ready, null, { timeout: 300_000, polling: 500 });
  const ready = await page.evaluate(() => Promise.race([window.__stage.ready.then((r) => r, (e) => ({ error: String(e?.message ?? e) })),
    new Promise((r) => setTimeout(() => r({ error: 'the stage did not come ready in 10 minutes' }), 600_000))]));
  if (ready.error) throw Error(`stage ${asset}: ${ready.error}`);
  // The review's own lights and helpers, added to the page's stage (nothing on disk changes).
  await page.evaluate(() => {
    const S = window.__stage, T = S.THREE;
    const hemi = S.scene.children.find((o) => o.isHemisphereLight);
    const lamp = new T.PointLight(0xffb46a, 0, 0, 2);
    lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024);
    S.scene.add(lamp);
    const bg = S.scene.background.clone(), fog = S.scene.fog.color.clone();
    const person = () => S.actor;
    S.review = {
      hemi, lamp,
      /** Daylight | overcast | backlight | lamplight, placed about the face and the camera. */
      light(kind) {
        const [hx, hy, hz] = S.head(), c = S.camera.position;
        const toCam = Math.atan2(c.x - hx, c.z - hz);   // the camera's bearing from the head, three's xz
        const put = (bearing, elev, dist) => { S.sun.position.set(hx + Math.sin(bearing) * Math.cos(elev) * dist, hy + Math.sin(elev) * dist, hz + Math.cos(bearing) * Math.cos(elev) * dist); S.sun.target.position.set(hx, hy, hz); S.sun.target.updateMatrixWorld(); };
        S.scene.background.copy(bg); S.scene.fog.color.copy(fog);
        hemi.intensity = 1.6; hemi.color.set(0xeef0f2); lamp.intensity = 0; S.sun.castShadow = true;
        let says;
        if (kind === 'daylight') { S.sun.intensity = 2.4; put(toCam - 0.7, 0.75, 8); says = 'stage sun 2.4 from 40 degrees to the camera\'s side and 43 degrees up, sky 1.6'; }
        else if (kind === 'eyes') { S.sun.intensity = 2.4; put(toCam - 0.6, 0.3, 8); says = 'stage sun 2.4, 35 degrees to the camera\'s side and 17 degrees up, sky 1.6'; }
        else if (kind === 'overcast') { S.sun.intensity = 0; S.sun.castShadow = false; hemi.intensity = 2.4; hemi.color.set(0xdfe3e8); says = 'no sun; a brighter, cooler sky (hemisphere 2.4) only'; }
        else if (kind === 'backlight') { S.sun.intensity = 3; put(toCam + Math.PI + 0.35, 0.42, 8); hemi.intensity = 1.1; says = 'stage sun 3.0 behind the person, 24 degrees up, sky 1.1'; }
        else if (kind === 'lamplight') {
          S.sun.intensity = 0; S.sun.castShadow = false; hemi.intensity = 0.12;
          S.scene.background.set(0x15171c); S.scene.fog.color.set(0x15171c);
          const b = toCam - 0.8; lamp.intensity = 2.2; lamp.position.set(hx + Math.sin(b) * 0.85, hy + 0.3, hz + Math.cos(b) * 0.85);
          says = 'night: sky 0.12, one warm lamp (2.2 cd, 0xffb46a) 0.85 m from the face to the camera\'s side, 0.3 m above it';
        }
        S.render();
        return says;
      },
      /** Step the figure's own time without drawing, every 1/60 s, until pred(life snapshot) or max_s. */
      scan(pred, maxS) {
        const a = person(); let t = 0;
        for (; t < maxS; t += 1 / 60) {
          S.layer.update(1 / 60, S.camera, null, 1 / 60);
          const snap = a.life?.snapshot?.() ?? null;
          if (pred(snap, a)) return { t, snap, blinkClock: a.blinkClock ?? null };
        }
        return { t, snap: a.life?.snapshot?.() ?? null, timedOut: true };
      },
      variation() { const v = person().variation ?? {}; return { age: v.age ?? null, keys: Object.keys(v).slice(0, 30), complexion: v.complexion ?? v.skin ?? v.photoFace?.skin ?? null }; },
    };
  });
  return page;
}
const shootStage = (page, o) => page.evaluate((o) => {
  const S = window.__stage; if (o.fov) S.fov(o.fov);
  const [, hy] = S.head();
  const cam = S.shoot({ distance_m: o.distance_m, bearing_off_heading_deg: o.bearing_deg ?? 0, eye_m: o.eye_m ?? hy + (o.eye_above_head_m ?? 0), aim_below_head_m: o.aim_below_head_m ?? 0 });
  return { ...cam, fov_deg: S.camera.fov };
}, o);

// =============================================================================================
// TOWN: the walk app, stepped by hand
// =============================================================================================
async function bootTown(year, date, time) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  watch(page, `town ${year}`);
  await page.addInitScript(() => {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { /* none */ }
    localStorage.setItem('chicago4d.settings', JSON.stringify({ ...saved, detail: 'full' }));
    localStorage.setItem('chicago4d.help.seen', '1');
  });
  const url = `${BASE}/renderers/web/index.html?year=${year}`;
  record.url = url;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 300_000 });
  await page.waitForFunction(() => window.__chicago4d?.ready === true || !!window.__chicago4d?.error, null, { timeout: 1_500_000, polling: 1000 });
  const err = await page.evaluate(() => window.__chicago4d.error ? String(window.__chicago4d.error) : null);
  if (err) throw Error(`the ${year} app reported an error at boot: ${err}`);
  await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d?.welcome?.state), null, { timeout: 300_000, polling: 1000 }).catch(() => null);
  const info = await page.evaluate(({ date, time }) => {
    const a = window.__chicago4d;
    try { if (a.welcome.state !== 'world') a.welcome.enter('spawn'); } catch { /* already in */ }
    document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
    try { a.setDetail('full'); } catch { /* boot tier stays */ }
    try { a.setGovernor?.(false); } catch { /* none */ }
    try { a.setSharpness?.(1); } catch { /* none */ }
    a.renderer.setAnimationLoop(null);
    const real = performance.now.bind(performance);
    window.__skew = { ms: 0 };
    performance.now = () => real() + window.__skew.ms;
    a.world.setSun({ date, time });
    window.__rv = {
      frames: 0,
      /** n app frames of 0.05 s each, drawing nothing to the canvas; the page's loads run between
       *  them. Draws into a render target still run (the sky's cloud picture is marched that way,
       *  and a sky never marched after the visitor moves far draws black). */
      async step(n) {
        const draw = a.renderer.render;
        a.renderer.render = function (scene, camera) { if (a.renderer.getRenderTarget() !== null) return draw.call(this, scene, camera); };
        try { for (let i = 0; i < n; i++) { window.__skew.ms += 50; a.step(); window.__rv.frames++; if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0)); } }
        finally { a.renderer.render = draw; }
        return window.__rv.frames;
      },
      ground(e, n) { return a.walker?.surfaceAt?.(e, n) ?? a.terrain.surfaceHeight(e, n); },
      /** Draw once from a camera at (e, n, y) looking at (le, ln, ly), fov degrees. */
      draw(c) {
        const cam = a.camera, fov0 = cam.fov;
        cam.position.set(c.e, c.y, -c.n);
        cam.up.set(0, 1, 0);
        cam.fov = c.fov ?? fov0; cam.updateProjectionMatrix();
        cam.lookAt(c.le, c.ly, -c.ln);
        cam.updateMatrixWorld(true);
        a.renderer.render(a.scene3d, cam);
        const yaw = ((Math.atan2(c.le - c.e, c.ln - c.n) * 180 / Math.PI) + 360) % 360;
        const pitch = Math.atan2(c.ly - c.y, Math.hypot(c.le - c.e, c.ln - c.n)) * 180 / Math.PI;
        cam.fov = fov0; cam.updateProjectionMatrix();
        let room = null; try { room = a.interiorEntry?.room ?? null; } catch { /* none */ }
        const s = a.walker.state;
        return { e: c.e, n: c.n, y: c.y, ground_y: this.ground(c.e, c.n), yaw_deg: yaw, pitch_deg: pitch, fov_deg: c.fov ?? fov0,
          visitor_at: { e: s.e, n: s.n }, visitor_room: room ? `${room.building}:${room.id}` : null, exposure: a.renderer.toneMappingExposure };
      },
      /** The visitor (walker) to (e, n) on foot, facing (le, ln): the town's near people load about them. */
      stand(e, n, le, ln) {
        a.setFly(false);
        a.walker.teleport({ local_e: e, local_n: n, yaw_deg: ((Math.atan2(le - e, ln - n) * 180 / Math.PI) + 360) % 360, pitch_deg: -4 });
      },
      head(root) {
        let h = null;
        root?.traverse?.((o) => { if (!h && o.isBone && o.name === 'head') h = o.getWorldPosition(new o.position.constructor()); });
        return h ? { e: h.x, n: -h.z, y: h.y } : null;
      },
      bone(root, name) {
        let h = null;
        root?.traverse?.((o) => { if (!h && o.isBone && o.name === name) h = o.getWorldPosition(new o.position.constructor()); });
        return h ? { e: h.x, n: -h.z, y: h.y } : null;
      },
      /** Built, drawn, outdoor people of the human layer near (e, n). */
      near(e, n, r) {
        return (a.humans?.actors ?? []).filter((x) => !x.disposed && !x.indoors && x.body && x.root?.visible !== false && Math.hypot(x.e - e, x.n - n) < r)
          .map((x) => ({ id: x.id, person: x.personId ?? null, name: x.person?.name ?? null, asset: x.instance?.appearance?.asset_id ?? null,
            e: x.e, n: x.n, heading: x.heading ?? 0, state: x.state ?? null, task: x.task ?? null, d: Math.hypot(x.e - e, x.n - n) }))
          .sort((p, q) => p.d - q.d);
      },
      /** Is the line from (c) to (t) clear of the town's drawn meshes, but for `keep` m at the
       *  subject's end? Returns the first thing in the way (its name) or null. */
      async blocked(c, t, keep = 1.0) {
        const THREE = window.__rvTHREE ??= await import('three');
        const from = new THREE.Vector3(c.e, c.y, -c.n), to = new THREE.Vector3(t.e, t.y, -t.n);
        const d = from.distanceTo(to); if (d <= keep) return null;
        const ray = new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0.05, d - keep);
        const shown = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
        for (const h of ray.intersectObject(a.scene3d, true)) {
          const o = h.object;
          if (!o.isMesh || !shown(o) || o.material?.transparent && (o.material.opacity ?? 1) < 0.5) continue;
          if (o.isSkinnedMesh) continue;   // people and horses: the subject's own, or a passer-by
          return `${o.name || o.type}@${h.distance.toFixed(1)}m`;
        }
        return null;
      },
      /** The town's whole figures: the human layer's, and the crowd's route walkers (crowd-walkers.js),
       *  which live outside humans.actors. */
      figures() { return [...(a.humans?.actors ?? []), ...(a.crowd?.spacingActors?.() ?? [])].filter((x) => x && !x.disposed); },
      actor(id) { return this.figures().find((x) => x.id === id) ?? null; },
      at(id) {
        const x = this.actor(id); if (!x) return null;
        return { e: x.e, n: x.n, heading: x.heading ?? 0, state: x.state ?? null, indoors: !!x.indoors, body: !!x.body, head: this.head(x.root) };
      },
    };
    return { version: a.version ?? null, year: a.year ?? null, build: document.getElementById('gate-build')?.textContent?.trim() || null, detail: a.detail ?? null };
  }, { date, time });
  await page.addStyleTag({ content: 'body > *:not(#view) { visibility: hidden !important; }' });
  record.build = info;
  await page.evaluate(() => window.__rv.step(20));
  log(`town ${year} ready (${JSON.stringify(info)}) at ${date} ${time}`);
  return page;
}
const step = (page, n) => page.evaluate((n) => window.__rv.step(n), n);
/** Step the app 2 frames (0.1 s of scene time) every quarter second of wall time, so the page's
 *  loads (which take wall time, not scene time) come in, until test() is true or maxS of wall
 *  time has gone. test is a page function of `arg`. Returns its last value and the frames spent. */
async function settle(page, maxS, test = null, arg = null) {
  const end = Date.now() + maxS * 1000;
  let v = null, frames = 0;
  while (Date.now() < end) {
    await step(page, 2); frames += 2;
    if (test) { v = await page.evaluate(test, arg); if (v) break; }
    await page.waitForTimeout(250);
  }
  return { v, frames };
}
const note = (s) => { record.notes.push(s); for (let i = 0; i < s.length; i += 1500) log(`note${i ? ` (cont ${i / 1500})` : ''}: ${s.slice(i, i + 1500)}`); };
/** H37 (round 12): who stands near the camera as drawn (whole figures with their spacing step, and
 *  the crowd's far ones), their party, gaze and gait phase, and every two nearer than 0.7 m. */
async function whoNear(page, label, r = 14, all = false) {
  const s = await page.evaluate(({ r, all }) => {
    const a = window.__chicago4d, cam = a.camera.position, ce = cam.x, cn = -cam.z, out = [];
    for (const x of window.__rv.figures()) {
      if (!all && (x.disposed || x.indoors || !x.body || x.root?.visible === false)) continue;
      const e = x.e + (x.spaceE ?? 0), n = x.n + (x.spaceN ?? 0), d = Math.hypot(e - ce, n - cn);
      if (d > r) continue;
      let g = null; try { g = x.life?.snapshot?.()?.gaze ?? null; } catch { /* none */ }
      out.push({ id: x.id, asset: x.instance?.appearance?.asset_id ?? null, dress: x.instance?.appearance?.dress_of ?? null, e: +e.toFixed(2), n: +n.toFixed(2),
        h: Math.round(x.heading ?? 0), st: x.state ?? null, party: x.party ?? null, gaze: g, d: +d.toFixed(1), ph: Number.isFinite(x.phase) ? +x.phase.toFixed(2) : null,
        ...(all ? { flags: `${x.body ? 'body' : 'nobody'}${x.indoors ? ' indoors' : ''}${x.root?.visible === false ? ' hidden' : ''}`, raw: [+(+x.e).toFixed(2), +(+x.n).toFixed(2)],
          world: x.root ? [+x.root.position.x.toFixed(2), +(-x.root.position.z).toFixed(2)] : null } : {}) });
    }
    const pairs = [];
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const d = Math.hypot(out[i].e - out[j].e, out[i].n - out[j].n); if (d < 0.7) pairs.push(`${out[i].id}~${out[j].id}:${d.toFixed(2)}`); }
    let far = [];
    try { far = (a.crowd?.sample?.(400) ?? []).filter((p) => !p.gone && (all || p.walker !== 'shown') && Math.hypot(p.e - ce, p.n - cn) < r).map((p) => `${p.key}@${p.e},${p.n}${all ? ` ${p.walker ?? ''}/${p.lod ?? p.tier ?? ''}` : ''}`); } catch { /* none */ }
    // Every drawn mesh tree that looks like a person (a skinned mesh under it) within r, by world position.
    const meshes = [];
    if (all) a.scene3d?.traverse?.((o) => { if (!(o.isSkinnedMesh || o.isInstancedMesh) || !o.visible) return; if (o.isInstancedMesh) { if (/crowd|people|human|body|card|walker|figure/i.test(`${o.name} ${o.parent?.name}`)) meshes.push(`inst:${(o.name || o.parent?.name || "?").slice(0, 30)}x${o.count}`); return; } const w = o.getWorldPosition(new o.position.constructor()); const d = Math.hypot(w.x - ce, -w.z - cn); if (d < r) meshes.push(`${(o.parent?.name || o.name || '?').slice(0, 40)}@${w.x.toFixed(1)},${(-w.z).toFixed(1)}`); });
    return { cam: [+ce.toFixed(1), +cn.toFixed(1)], out, pairs, far: far.slice(0, 40), ...(all ? { meshes: [...new Set(meshes)].slice(0, 60) } : {}) };
  }, { r, all }).catch((e) => ({ error: String(e?.message ?? e) }));
  note(`${label}: ${JSON.stringify(s)}`);
}
const draw = (page, c) => page.evaluate((c) => window.__rv.draw(c), c);
const setSun = (page, date, time) => page.evaluate(({ date, time }) => window.__chicago4d.world.setSun({ date, time }), { date, time });
const toRad = (d) => d * Math.PI / 180;
/** Of the bearings (degrees) round a subject point, the first from which a camera `dist` m off,
 *  `up` m above the ground, sees it with nothing built in between; else the first, with why. */
async function clearBearing(page, subj, bearings, dist, up) {
  const tried = [];
  for (const b of bearings) {
    const c = around(subj, ((b % 360) + 360) % 360, dist);
    const g = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), c);
    const why = await page.evaluate(({ c, t }) => window.__rv.blocked(c, t), { c: { ...c, y: g + up }, t: subj }).catch((e) => `raycast failed: ${e.message}`);
    if (!why) return { bearing: ((b % 360) + 360) % 360, tried };
    tried.push(`${Math.round(b)}: ${why}`);
  }
  return { bearing: ((bearings[0] % 360) + 360) % 360, tried, blocked: true };
}
/** A camera `dist` m from a point at a compass bearing `bearing` (degrees) from it. */
const around = (p, bearing, dist) => ({ e: p.e + Math.sin(toRad(bearing)) * dist, n: p.n + Math.cos(toRad(bearing)) * dist });

// ---- T-4297/T-4298 round 12 diagnostics (h11h12): what the Full tier actually draws ----------
async function installDiag(page) {
  await page.evaluate(() => {
    const S = window.__stage, T = S.THREE, R = S.renderer, gl = R.getContext();
    const figure = () => S.actor.body.scene;
    const lin = (c) => c ? [c.r, c.g, c.b].map((x) => +x.toFixed(4)) : null;
    const src = (m) => { try { const p = R.properties.get(m)?.currentProgram; return p ? gl.getShaderSource(p.fragmentShader) : null; } catch (e) { return 'ERR ' + e.message; } };
    const vsrc = (m) => { try { const p = R.properties.get(m)?.currentProgram; return p ? gl.getShaderSource(p.vertexShader) : null; } catch (e) { return 'ERR ' + e.message; } };
    const saved = new Map();
    S.dx = {
      meshes(markers = []) {
        const out = [];
        figure().traverse((o) => {
          if (!o.isMesh) return;
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          const f = src(m) ?? '', v = vsrc(m) ?? '';
          out.push({ name: o.name, mat: m?.name, type: m?.type, vis: o.visible, ro: o.renderOrder, tr: m?.transparent, at: m?.alphaTest, a2c: m?.alphaToCoverage,
            dw: m?.depthWrite, side: m?.side, col: lin(m?.color), map: m?.map ? `${m.map.image?.width}x${m.map.image?.height}` : null, amap: !!m?.alphaMap,
            env: m?.envMapIntensity, rough: m?.roughness, key: (() => { try { return String(m?.customProgramCacheKey?.()).slice(0, 300); } catch { return null; } })(),
            ud: Object.keys(m?.userData ?? {}), oud: Object.keys(o.userData ?? {}), defines: m?.defines ? Object.keys(m.defines) : null,
            verts: o.geometry?.attributes?.position?.count, attrs: Object.keys(o.geometry?.attributes ?? {}).join(','),
            morphs: o.morphTargetInfluences && o.morphTargetDictionary ? Object.entries(o.morphTargetDictionary).filter(([, i]) => Math.abs(o.morphTargetInfluences[i]) > 0.02).map(([k, i]) => `${k}=${o.morphTargetInfluences[i].toFixed(3)}`).slice(0, 40) : null,
            fragLen: f.length, has: Object.fromEntries(markers.map((k) => [k, f.includes(k) || v.includes(k)])) });
        });
        return out;
      },
      hide(test) { figure().traverse((o) => { if (o.isMesh && test(o)) { if (!saved.has(o)) saved.set(o, { vis: o.visible, mat: o.material }); o.visible = false; } }); },
      swap(test, make) { figure().traverse((o) => { if (o.isMesh && test(o)) { if (!saved.has(o)) saved.set(o, { vis: o.visible, mat: o.material }); o.material = make(o); } }); },
      restore() { for (const [o, s] of saved) { o.visible = s.vis; o.material = s.mat; } saved.clear();
        for (const [obj, k, v] of (this._kept ?? []).reverse()) { obj[k] = v; if (obj.isMaterial) obj.needsUpdate = true; } this._kept = []; },
      each(test, fn) { figure().traverse((o) => { if (o.isMesh && test(o)) fn(o); }); },
      keep(obj, k, v) { (this._kept ??= []).push([obj, k, v]); },
      /** Lightness of every pixel; the first call (id 'ref-…') is kept as the reference; later ones are read against it. */
      paleAgainst(id) {
        const { w, h, px } = this.read(), L = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) L[i] = 0.2126 * px[4 * i] + 0.7152 * px[4 * i + 1] + 0.0722 * px[4 * i + 2];
        if (id.startsWith('ref')) { this._ref = L; return { w, h, ref: true }; }
        const R0 = this._ref; if (!R0) return null;
        let changed = 0, pale = 0, pale20 = 0, sumUp = 0, top = [];
        for (let i = 0; i < w * h; i++) {
          const d = L[i] - R0[i];
          if (Math.abs(d) > 3) changed++;
          if (d > 8) { pale++; sumUp += d; } if (d > 20) pale20++;
        }
        return { w, h, changed, pale, pale20, mean_up: pale ? +(sumUp / pale).toFixed(1) : 0, share: changed ? +(pale / changed).toFixed(4) : 0 };
      },
      flat(o, rgb) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        return new T.MeshBasicMaterial({ color: new T.Color().setRGB(...rgb, T.SRGBColorSpace), map: null, alphaMap: m?.alphaMap ?? null, alphaTest: m?.alphaTest ?? 0, transparent: !!m?.transparent, side: m?.side ?? 0, toneMapped: false });
      },
      flatMapAlpha(o, rgb) {
        // A flat colour with the original map's alpha (its outline), alpha-tested as the original.
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        const b = new T.MeshBasicMaterial({ color: new T.Color().setRGB(...rgb, T.SRGBColorSpace), map: m?.map ?? null, alphaTest: m?.alphaTest ?? 0, transparent: !!m?.transparent, side: m?.side ?? 0, toneMapped: false });
        b.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor.a *= texture2D( map, vMapUv ).a;\n#endif'); };
        return b;
      },
      albedo(o) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        return new T.MeshBasicMaterial({ map: m?.map ?? null, color: 0xffffff, alphaTest: m?.alphaTest ?? 0, side: m?.side ?? 0, toneMapped: false });
      },
      uvMat() {
        if (!this._uv) {
          const n = 512, d = new Uint8Array(n * n * 4);
          for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = Math.round(x / (n - 1) * 255); d[i + 1] = Math.round(y / (n - 1) * 255); d[i + 2] = 255; d[i + 3] = 255; }
          const t = new T.DataTexture(d, n, n); t.flipY = false; t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; t.colorSpace = T.NoColorSpace; t.needsUpdate = true;
          this._uv = new T.MeshBasicMaterial({ map: t, toneMapped: false });
        }
        return this._uv;
      },
      read() { S.render(); const w = R.domElement.width, h = R.domElement.height, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { w, h, px }; },
      screen(name) { const b = S.head(name); if (!b) return null; const p = new T.Vector3(...b).project(S.camera); const w = R.domElement.width, h = R.domElement.height; return [Math.round((p.x + 1) / 2 * w), Math.round((1 - p.y) / 2 * h), +p.z.toFixed(5)]; },
      lights() { return S.scene.children.filter((o) => o.isLight).map((l) => ({ type: l.type, i: l.intensity, pos: l.position.toArray().map((x) => +x.toFixed(2)), tgt: l.target ? l.target.position.toArray().map((x) => +x.toFixed(2)) : null, shadow: l.castShadow })); },
    };
  });
}
const dlog = (tag, v) => { const s = JSON.stringify(v); for (let i = 0; i < s.length; i += 3000) console.log(`DIAG ${tag} ${i / 3000} ${s.slice(i, i + 3000)}`); };
async function diagStill(page, group, id, extra = {}) {
  const rel = await grab(page, fileFor(group, id));
  addShot({ group, id, kind: 'still', file: rel, diagnostic: true, ...extra });
}
const MARKERS = ['CHI_HAIR_SOLID', 'chiH08Edge', 'chiH08', 'chiFaceLib', 'chiFaceLibGain', 'float sock', 'chiSkinThrough', 'chiEyeLid', 'chiEnvironmentScale', 'chiEyeDome', 'chiIris', 'CHI_'];
async function diagPageExtras(page) {
  await page.evaluate(() => {
    const S = window.__stage, T = S.THREE, dx = S.dx;
    const mn = (o) => (Array.isArray(o.material) ? o.material[0] : o.material)?.name ?? '';
    Object.assign(dx, {
      mn,
      env(on, k = 1) {
        if (on) {
          if (!this._env) {
            const sc = new T.Scene();
            const mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false,
              vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
              fragmentShader: 'varying vec3 vP; void main(){ float y = vP.y; vec3 sky = mix(vec3(0.30,0.34,0.40), vec3(0.12,0.22,0.42), clamp(y, 0.0, 1.0)); vec3 gr = vec3(0.045,0.035,0.022); gl_FragColor = vec4(y > 0.0 ? sky : mix(gr, vec3(0.30,0.34,0.40), smoothstep(-0.04, 0.0, y)), 1.0); }' });
            sc.add(new T.Mesh(new T.SphereGeometry(40, 48, 24), mat));
            const pm = new T.PMREMGenerator(S.renderer);
            this._env = pm.fromScene(sc, 0.0).texture;
          }
          S.scene.environment = this._env; S.scene.environmentIntensity = k;
          if (S.review?.hemi) S.review.hemi.intensity = 0;
        } else { S.scene.environment = null; }
        S.render();
      },
      hairParts() {
        const out = { cards: [], cap: [], under: [], other: [] };
        S.actor.body.scene.traverse((o) => {
          if (!o.isMesh) return;
          if (/^hair_cards/.test(o.name)) out.cards.push(o.name); else if (o.name === 'hair_undercoat') out.under.push(o.name);
          else if (/^hair($|__)/.test(mn(o))) out.cap.push(`${o.name}:${mn(o)}`); else out.other.push(`${o.name}:${mn(o)}`);
        });
        return out;
      },
      /** Classify the pixels round `at` (a screen point): pink ones by what draws them. */
      eyeStats(at, r = 140) {
        const isEye = (o) => /^eyes/.test(mn(o));
        const A = this.read();
        this.swap((o) => /^skin($|__)/.test(mn(o)), () => this.uvMat());
        this.swap((o) => isEye(o), (o) => this.flat(o, [0, 0, 0]));
        this.hide((o) => !isEye(o) && !/^skin($|__)/.test(mn(o)));
        const B = this.read(); this.restore();
        this.swap((o) => /sclera/.test(mn(o)), (o) => this.flat(o, [0, 0, 1]));
        this.swap((o) => /__iris$/.test(mn(o)), (o) => this.flat(o, [0, 1, 0]));
        this.swap((o) => /__pupil$/.test(mn(o)), (o) => this.flat(o, [1, 0, 0]));
        this.swap((o) => /^eyes$/.test(mn(o)), (o) => this.flat(o, [1, 1, 0]));
        const C = this.read(); this.restore(); S.render();
        const dec = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
        const E = [[0.0443, 0.4093], [0.1187, 0.4093]], H2 = [0.0326, 0.0423], G2 = 1.1 * 1.1;
        const { w, h } = A; const st = { box: [at[0] - r, at[1] - r, at[0] + r, at[1] + r], pink: 0, pinkSocket: 0, pinkSkinOther: 0, pinkEye: 0, pinkOther: 0, pinkCls: {}, pinkUV: [9, 9, -9, -9], pinkMean: [0, 0, 0],
          socketPx: 0, socketMean: [0, 0, 0], cls: { sclera: 0, iris: 0, pupil: 0, eyesOther: 0 }, irisMean: [0, 0, 0], pupilMean: [0, 0, 0], scleraMean: [0, 0, 0], pupilBox: [1e9, 1e9, -1, -1], irisBox: [1e9, 1e9, -1, -1], bright: 0 };
        const add = (acc, px, i) => { acc[0] += px[i]; acc[1] += px[i + 1]; acc[2] += px[i + 2]; };
        for (let y = Math.max(0, at[1] - r); y < Math.min(h, at[1] + r); y++) for (let x = Math.max(0, at[0] - r); x < Math.min(w, at[0] + r); x++) {
          const i = ((h - 1 - y) * w + x) * 4;
          const ar = A.px[i], ag = A.px[i + 1], ab = A.px[i + 2];
          const c = C.px[i] > 200 && C.px[i + 1] < 60 && C.px[i + 2] < 60 ? 'pupil' : C.px[i + 1] > 200 && C.px[i] < 60 && C.px[i + 2] < 60 ? 'iris' : C.px[i + 2] > 200 && C.px[i] < 60 && C.px[i + 1] < 60 ? 'sclera' : C.px[i] > 200 && C.px[i + 1] > 200 && C.px[i + 2] < 60 ? 'eyesOther' : null;
          if (c) { st.cls[c]++; if (c === 'iris') { add(st.irisMean, A.px, i); st.irisBox = [Math.min(st.irisBox[0], x), Math.min(st.irisBox[1], y), Math.max(st.irisBox[2], x), Math.max(st.irisBox[3], y)]; } if (c === 'pupil') { add(st.pupilMean, A.px, i); st.pupilBox = [Math.min(st.pupilBox[0], x), Math.min(st.pupilBox[1], y), Math.max(st.pupilBox[2], x), Math.max(st.pupilBox[3], y)]; } if (c === 'sclera') add(st.scleraMean, A.px, i); if ((c === 'iris' || c === 'pupil') && ar + ag + ab > 450) st.bright++; }
          const skin = B.px[i + 2] >= 254;
          let sock = false, u = null, v = null;
          if (skin) { u = dec(B.px[i]); v = dec(B.px[i + 1]); sock = E.some(([cu, cv]) => ((u - cu) / H2[0]) ** 2 + ((v - cv) / H2[1]) ** 2 <= G2); }
          if (sock) { st.socketPx++; add(st.socketMean, A.px, i); }
          const pink = ar > 70 && ar > ag * 1.28 && ar > ab * 1.3;
          if (!pink) continue;
          st.pink++; add(st.pinkMean, A.px, i);
          if (sock) st.pinkSocket++; else if (skin) { st.pinkSkinOther++; st.pinkUV = [Math.min(st.pinkUV[0], u), Math.min(st.pinkUV[1], v), Math.max(st.pinkUV[2], u), Math.max(st.pinkUV[3], v)]; }
          else if (B.px[i] < 8 && B.px[i + 1] < 8 && B.px[i + 2] < 8) { st.pinkEye++; st.pinkCls[c ?? 'none'] = (st.pinkCls[c ?? 'none'] ?? 0) + 1; } else st.pinkOther++;
        }
        const div = (a, n) => a.map((x) => +(x / Math.max(1, n)).toFixed(1));
        st.pinkMean = div(st.pinkMean, st.pink); st.socketMean = div(st.socketMean, st.socketPx); st.irisMean = div(st.irisMean, st.cls.iris); st.pupilMean = div(st.pupilMean, st.cls.pupil); st.scleraMean = div(st.scleraMean, st.cls.sclera);
        st.pinkUV = st.pinkUV.map((x) => +x.toFixed(4));
        return st;
      },
      idPass() {
        this.swap((o) => /sclera/.test(mn(o)), (o) => this.flat(o, [0, 0, 1]));
        this.swap((o) => /__iris$/.test(mn(o)), (o) => this.flat(o, [0, 1, 0]));
        this.swap((o) => /__pupil$/.test(mn(o)), (o) => this.flat(o, [1, 0, 0]));
        this.swap((o) => /^eyes$/.test(mn(o)), (o) => this.flat(o, [1, 1, 0]));
        S.render();
      },
      eyeState() {
        const a = S.actor, out = { snap: a.life?.snapshot?.() ?? null, bones: {} };
        for (const n of ['eye_l', 'eye_r', 'head']) { let b = null; a.body.scene.traverse((o) => { if (!b && o.isBone && o.name === n) b = o; }); if (b) out.bones[n] = { q: b.quaternion.toArray().map((x) => +x.toFixed(4)), e: [b.rotation.x, b.rotation.y, b.rotation.z].map((x) => +(x * 180 / Math.PI).toFixed(2)) }; }
        const ud = a.body.scene.userData; out.lidLines = ud.chiEyeLidLines ?? null; out.globe = ud.chiEyeGlobe ?? null; out.yawLimits = ud.chiEyeYawLimits ?? null;
        return out;
      },
    });
  });
}

// =============================================================================================
// The shot list
// =============================================================================================
const STAGE_PEOPLE = {
  john: { asset: 'glessner_john_j_1904', instance: 'hi_glessner_john_j_1904', year: 1904, label: 'John J. Glessner (1904)' },
  frances: { asset: 'glessner_frances_m_1904', instance: 'hi_glessner_frances_m_1904', year: 1904, label: 'Frances M. Glessner (1904)' },
  mary: { asset: 'reynolds_mary_1904_maid', instance: 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', year: 1904, label: 'Mary Reynolds, the Glessners\' maid (1904)' },
  kate: { asset: 'ryan_kate_1904_cook', instance: null, year: 1904, label: 'Kate Ryan, the Glessners\' cook (1904; her own figure, no instance record, so drawn without a person record)' },
  christine: { asset: 'nelson_christine_1904_errand', instance: 'hi_pa1904_glessner_john_j_c1900_christine_nelson_1904', year: 1904, label: 'Christine Nelson (1904)' },
  peck: { asset: 'peck_philip_1835', instance: 'hi_peck_philip_1835', year: 1835, label: 'Philip Peck, merchant (1835)' },
  mahoney: { asset: 'mahoney_patrick_1835', instance: 'hi_rc_mahoney_patrick_1835', year: 1835, label: 'Patrick Mahoney, labourer (1835)' },
  private: { asset: 'private_first_infantry_1812', instance: 'hi_heald_company_private_1812', year: 1812, label: 'A private of the First Infantry (1812)' },
  potawatomi_woman: { asset: 'potawatomi_woman_1812', instance: 'hi_camp_gathering_1812_middle_012', year: 1812, label: 'A Potawatomi woman (1812)' },
  isabella: { asset: 'child_girl_1812', instance: 'hi_town_cooper_isabella_1812', year: 1812, label: 'Isabella Cooper, a child (1812)' },
};
const stagePlace = 'tools/people_match_stage.html: open level ground of packed earth, a stage light, no town';

async function legStage() {
  // ---- skin (H11): three people, three lights each, the face at 1 m -----------------------------
  for (const who of ['john', 'potawatomi_woman', 'isabella']) {
    await attempt('skin', `${who}`, async () => {
      const p = STAGE_PEOPLE[who];
      const page = await stagePage(p.asset, p.instance, p.year, `skin ${who}`);
      try {
        const pose = await page.evaluate(() => window.__stage.pose({ pose: 'stand', at_s: 2 }));
        const variation = await page.evaluate(() => window.__stage.review.variation());
        for (const light of ['daylight', 'overcast', who === 'isabella' ? 'lamplight' : who === 'john' ? 'lamplight' : 'backlight']) {
          const cam = await shootStage(page, { distance_m: 1, bearing_deg: 15, eye_above_head_m: 0.07, aim_below_head_m: -0.07, fov: 30 });
          const says = await page.evaluate((l) => window.__stage.review.light(l), light);
          const rel = await grab(page, fileFor('skin', `${who}-${light}`));
          addShot({ group: 'skin', id: `${who}-${light}`, kind: 'still', file: rel, year: p.year, place: stagePlace, person: p.label,
            asset: p.asset, instance: p.instance, variation, pose: { pose: 'stand', clip: pose.clip, at_s: 2 },
            camera: { ...cam, distance_m: 1, bearing_off_heading_deg: 15, note: '1 m from the head bone, level with the face; a 30 degree lens (the same perspective as the town\'s 72 degree lens at 1 m, cropped)' },
            time_of_day: light === 'lamplight' ? 'night (stage)' : 'day (stage)', light: says });
        }
        // ---- h11h12 diagnostics ----
        await installDiag(page); await diagPageExtras(page);
        dlog(`${who}-parts`, await page.evaluate(() => window.__stage.dx.hairParts()));
        dlog(`${who}-meshes`, await page.evaluate((mk) => window.__stage.dx.meshes(mk), MARKERS));
        if (who === 'isabella') {
          const hl = { distance_m: 1, bearing_deg: 15, eye_above_head_m: 0.07, aim_below_head_m: -0.06, fov: 13 };
          const shots = [
            ['diag-hl-normal', null],
            ['diag-hl-nocards', `dx.hide((o) => /^hair_cards/.test(o.name))`],
            ['diag-hl-nohair', `dx.hide((o) => /^hair_cards/.test(o.name) || o.name === 'hair_undercoat' || /^hair($|__)/.test(dx.mn(o)))`],
            ['diag-hl-id', `dx.swap((o) => /^hair_cards/.test(o.name), (o) => dx.flatMapAlpha(o, [0, 1, 0])); dx.swap((o) => o.name === 'hair_undercoat', (o) => dx.flat(o, [0, 1, 1])); dx.swap((o) => !/^hair_cards/.test(o.name) && o.name !== 'hair_undercoat' && /^hair($|__)/.test(dx.mn(o)), (o) => dx.flatMapAlpha(o, [1, 0, 1]))`],
            ['diag-hl-capid-nocards', `dx.hide((o) => /^hair_cards/.test(o.name)); dx.swap((o) => o.name === 'hair_undercoat', (o) => dx.flat(o, [0, 1, 1])); dx.swap((o) => !/^hair_cards/.test(o.name) && o.name !== 'hair_undercoat' && /^hair($|__)/.test(dx.mn(o)), (o) => dx.flatMapAlpha(o, [1, 0, 1]))`],
            ['diag-hl-skinalbedo', `dx.hide((o) => /^hair_cards/.test(o.name) || o.name === 'hair_undercoat' || /^hair($|__)/.test(dx.mn(o))); dx.swap((o) => /^skin($|__)/.test(dx.mn(o)), (o) => dx.albedo(o))`],
          ];
          for (const light of ['daylight', 'lamplight']) {
            for (const [id, js] of shots) {
              if (light === 'lamplight' && !['diag-hl-normal', 'diag-hl-nocards', 'diag-hl-nohair'].includes(id)) continue;
              await shootStage(page, hl);
              await page.evaluate((l) => window.__stage.review.light(l), light);
              if (js) await page.evaluate((js) => { const dx = window.__stage.dx; new Function('dx', js)(dx); window.__stage.render(); }, js);
              await diagStill(page, 'skin', `${id}-${light}`, { person: p.label, camera: hl, note: js ?? 'as drawn' });
              await page.evaluate(() => { window.__stage.dx.restore(); window.__stage.render(); });
            }
          }
          // Round 12, run 2: which part of the cards makes the pale dots. Each variant against the
          // same view with no hair at all: pixels where hair is drawn lighter than the skin it covers.
          const zoom = { distance_m: 1, bearing_deg: 15, eye_above_head_m: 0.07, aim_below_head_m: -0.075, fov: 6 };
          const cardsU = `const U = (o) => window.__stage.renderer.properties.get(Array.isArray(o.material) ? o.material[0] : o.material)?.uniforms ?? {};`;
          const variants = [
            ['ref-nohair', `dx.hide((o) => /^hair_cards/.test(o.name) || o.name === 'hair_undercoat' || /^hair($|__)/.test(dx.mn(o)))`],
            ['normal', null],
            ['nocards', `dx.hide((o) => o.name === 'hair_cards')`],
            ['noface', `dx.hide((o) => o.name === 'hair_cards_face')`],
            ['nolobes', `${cardsU} dx.each((o) => o.name === 'hair_cards', (o) => { const u = U(o); if (u.chiHair) { dx.keep(u.chiHair, 'value', u.chiHair.value.clone()); u.chiHair.value.x = 0; u.chiHair.value.y = 0; } })`],
            ['nospec', `${cardsU} dx.each((o) => o.name === 'hair_cards', (o) => { const u = U(o); if (u.chiHair) { dx.keep(u.chiHair, 'value', u.chiHair.value.clone()); u.chiHair.value.x = 0; u.chiHair.value.y = 0; } dx.keep(o.material, 'roughness', o.material.roughness); dx.keep(o.material, 'metalness', o.material.metalness); o.material.roughness = 1; })`],
            ['halfdiffuse', `dx.each((o) => o.name === 'hair_cards', (o) => { dx.keep(o.material, 'color', o.material.color.clone()); o.material.color.multiplyScalar(0.5); })`],
            ['noa2c', `dx.each((o) => o.name === 'hair_cards', (o) => { dx.keep(o.material, 'alphaToCoverage', o.material.alphaToCoverage); o.material.alphaToCoverage = false; o.material.needsUpdate = true; })`],
            ['flatcards', `dx.swap((o) => o.name === 'hair_cards', (o) => { const m = new window.__stage.THREE.MeshBasicMaterial({ color: o.material.color.clone(), side: 2, toneMapped: true }); return m; })`],
            ['unlitcap', `dx.hide((o) => /^hair_cards/.test(o.name)); dx.swap((o) => !/^hair_cards/.test(o.name) && o.name !== 'hair_undercoat' && /^hair($|__)/.test(dx.mn(o)), (o) => dx.flatMapAlpha(o, [1, 0, 1]))`],
          ];
          for (const light of ['daylight', 'overcast']) {
            for (const [id, js] of variants) {
              await shootStage(page, zoom);
              await page.evaluate((l) => window.__stage.review.light(l), light);
              if (js) await page.evaluate((js) => { const dx = window.__stage.dx; new Function('dx', js)(dx); window.__stage.render(); }, js);
              const m = await page.evaluate((id) => window.__stage.dx.paleAgainst(id), id);
              dlog(`hlv-${id}-${light}`, m);
              if (light === 'daylight' || id === 'normal' || id === 'ref-nohair') await diagStill(page, 'skin', `diag-hlv-${id}-${light}`, { person: p.label, camera: zoom, note: js ?? 'as drawn', pale: m });
              await page.evaluate(() => { window.__stage.dx.restore(); window.__stage.render(); });
            }
          }
          await shootStage(page, { distance_m: 1, bearing_deg: 15, eye_above_head_m: 0.07, aim_below_head_m: -0.07, fov: 30 });
          await page.evaluate(() => window.__stage.review.light('daylight'));
          await page.evaluate(() => window.__stage.dx.env(true, 1));
          await diagStill(page, 'skin', 'diag-isabella-daylight-skyenv', { person: p.label, note: 'daylight with a sky environment in place of the hemisphere light (as the town lights)' });
          await page.evaluate(() => window.__stage.dx.env(false));
        }
        if (who === 'potawatomi_woman') {
          for (const [id, cam] of [['diag-backlight-profile', { distance_m: 1, bearing_deg: 75, eye_above_head_m: 0.05, aim_below_head_m: -0.04, fov: 24 }], ['diag-backlight-ear', { distance_m: 1, bearing_deg: 100, eye_above_head_m: 0.03, aim_below_head_m: 0.0, fov: 10 }], ['diag-backlight-front', { distance_m: 1, bearing_deg: 15, eye_above_head_m: 0.07, aim_below_head_m: -0.07, fov: 30 }]]) {
            await shootStage(page, cam);
            const says = await page.evaluate(() => window.__stage.review.light('backlight'));
            dlog(`${id}-lights`, { says, lights: await page.evaluate(() => window.__stage.dx.lights()), head: await page.evaluate(() => window.__stage.head()), cam: await page.evaluate(() => window.__stage.camera.position.toArray()), heading: await page.evaluate(() => window.__stage.heading()) });
            await diagStill(page, 'skin', id, { person: p.label, camera: cam, note: says });
            await page.evaluate(() => window.__stage.dx.env(true, 1));
            await diagStill(page, 'skin', `${id}-skyenv`, { person: p.label, camera: cam, note: 'backlight with a sky environment in place of the hemisphere light' });
            await page.evaluate(() => window.__stage.dx.env(false));
            // Round 12, run 2: the sun alone (no sky), and the skin as a plain standard material under it.
            await page.evaluate(() => { window.__stage.review.light('backlight'); window.__stage.review.hemi.intensity = 0; window.__stage.render(); });
            await diagStill(page, 'skin', `${id}-sunonly`, { person: p.label, camera: cam, note: 'backlight sun alone, the sky light off' });
            await page.evaluate(() => { const S = window.__stage, T = S.THREE; S.dx.swap((o) => /^skin($|__)/.test(S.dx.mn(o)), (o) => { const m = o.material; return new T.MeshStandardMaterial({ map: m.map, color: m.color.clone(), roughness: 0.55 }); }); S.render(); });
            await diagStill(page, 'skin', `${id}-sunonly-plain`, { person: p.label, camera: cam, note: 'backlight sun alone; the skin a plain standard material (no skin shader)' });
            await page.evaluate(() => { window.__stage.dx.restore(); window.__stage.review.light('backlight'); window.__stage.render(); });
          }
        }
      } finally { await page.close(); }
    });
  }

  // ---- eyes (H12, H13): 1 m gaze left / right / down and mid-blink, 3 m open and mid-blink ---------
  await attempt('eyes', 'mary', async () => {
    // Mary Reynolds: no spectacles or hat brim over the eyes.
    const p = STAGE_PEOPLE.mary;
    const page = await stagePage(p.asset, p.instance, p.year, 'eyes');
    try {
      await page.evaluate(() => window.__stage.pose({ pose: 'stand', at_s: 2 }));
      await page.evaluate(() => window.__stage.review.light('daylight'));
      const life = await page.evaluate(() => !!window.__stage.actor.life?.bound);
      await installDiag(page); await diagPageExtras(page);
      const eyeDiag = async (id, d) => {
        dlog(`eyes-${id}-state`, await page.evaluate(() => window.__stage.dx.eyeState()));
        dlog(`eyes-${id}-meshes`, (await page.evaluate((mk) => window.__stage.dx.meshes(mk), MARKERS)).filter((m) => /^(eyes|skin)/.test(m.mat ?? '')));
        const scr = await page.evaluate(() => ({ l: window.__stage.dx.screen('eye_l'), r: window.__stage.dx.screen('eye_r') }));
        const near = scr.l && scr.r ? (scr.l[2] < scr.r[2] ? scr.l : scr.r) : (scr.l ?? scr.r);
        const far = near === scr.l ? scr.r : scr.l;
        const rad = d <= 1 ? 150 : 60;
        dlog(`eyes-${id}-near`, { scr, stats: await page.evaluate(({ at, r }) => window.__stage.dx.eyeStats(at, r), { at: near, r: rad }) });
        if (far) dlog(`eyes-${id}-far`, { stats: await page.evaluate(({ at, r }) => window.__stage.dx.eyeStats(at, r), { at: far, r: rad }) });
        await page.evaluate(() => window.__stage.dx.idPass());
        await diagStill(page, 'eyes', `diag-${id}-id`, { person: p.label, note: 'sclera blue, iris green, pupil red, rest as drawn' });
        await page.evaluate(() => { window.__stage.dx.restore(); window.__stage.dx.swap((o) => /^skin($|__)/.test(window.__stage.dx.mn(o)), (o) => window.__stage.dx.albedo(o)); window.__stage.render(); });
        await diagStill(page, 'eyes', `diag-${id}-skinalbedo`, { person: p.label, note: 'the skin drawn as its raw map (no shading, no photo face)' });
        await page.evaluate(() => { window.__stage.dx.restore(); window.__stage.dx.env(true, 1); });
        await diagStill(page, 'eyes', `diag-${id}-skyenv`, { person: p.label, note: 'with a sky environment in place of the hemisphere light (as the town lights)' });
        dlog(`eyes-${id}-near-skyenv`, { stats: await page.evaluate(({ at, r }) => window.__stage.dx.eyeStats(at, r), { at: near, r: rad }) });
        await page.evaluate(() => { window.__stage.dx.env(false); window.__stage.review.light('eyes'); });
      };
      const take = async (id, d, pred, maxS, what) => {
        const near = { distance_m: d, bearing_deg: 10, eye_above_head_m: 0.04, aim_below_head_m: -0.04, fov: d <= 1 ? 12 : 5 };
        await shootStage(page, near);
        const found = await page.evaluate(({ pred, maxS }) => window.__stage.review.scan(new Function('s', 'a', `return (${pred})`), maxS), { pred, maxS });
        const cam = await shootStage(page, near);
        await page.evaluate(() => window.__stage.review.light('eyes'));
        const rel = await grab(page, fileFor('eyes', id));
        dlog(`eyes-${id}-moment`, { figure_time_s: +(2 + found.t).toFixed(3), timed_out: !!found.timedOut, snap: found.snap, camera: cam });
        if (['1m-gaze-left', '3m-open', '1m-gaze-right', '3m-open-level'].includes(id)) await eyeDiag(id, d).catch((e) => log(`eyeDiag ${id} failed: ${e.message}`));
        addShot({ group: 'eyes', id, kind: 'still', file: rel, year: p.year, place: stagePlace, person: p.label, asset: p.asset, instance: p.instance,
          camera: { ...cam, distance_m: d, bearing_off_heading_deg: 10, note: `${d} m from the head bone, level with the eyes; a ${near.fov} degree lens (a crop of the town's lens at that distance)` },
          time_of_day: 'day (stage)', light: 'stage sun 2.4 from 35 degrees to the camera\'s side and 17 degrees up (low, so no brim shades the eyes), sky 1.6', moment: { wanted: what, figure_time_s: +(2 + found.t).toFixed(3), life_layer: life, life_snapshot: found.snap, timed_out: !!found.timedOut,
            note: 'the figure\'s own gaze and blinks (human-life.js), stepped every 1/60 s until the moment was reached; yaw > 0 is toward the figure\'s left' } });
      };
      // Each wait starts from where the last one stopped, on the figure's own clock.
      await take('1m-gaze-left', 1, 's && s.yaw_deg > 9 && s.blink < 0.1', 40, 'gaze turned to the figure\'s left');
      await take('1m-gaze-right', 1, 's && s.yaw_deg < -9 && s.blink < 0.1', 40, 'gaze turned to the figure\'s right');
      await take('1m-gaze-down', 1, 's && s.pitch_deg < -9 && s.blink < 0.1', 40, 'gaze down');
      await take('1m-mid-blink', 1, 's ? s.blink > 0.45 && s.blink < 0.9 : (a.blinkClock % 4) > 0.06 && (a.blinkClock % 4) < 0.09', 30, 'mid-blink, lids about half shut');
      await take('3m-open', 3, 's && s.blink < 0.05', 10, 'eyes open');
      await take('3m-mid-blink', 3, 's ? s.blink > 0.45 && s.blink < 0.9 : (a.blinkClock % 4) > 0.06 && (a.blinkClock % 4) < 0.09', 30, 'mid-blink, lids about half shut');
      // T-4725 round 14 (h12r14 worker's copy, after h11h12r13's): the same distance with the gaze level
      // and ahead, so the open eye is judged at a level look as well as at whatever '3m-open' catches.
      // h12r14b: taken last, so the takes before it keep the figure-clock moments of the base runs
      // (drawn before it, '3m-mid-blink' waited on from t=57 caught a glance aside, the head 46 deg off the camera).
      await take('3m-open-level', 3, 's && s.blink < 0.05 && Math.abs(s.pitch_deg) < 5 && Math.abs(s.yaw_deg) < 12', 60, 'eyes open, gaze level and ahead');
    } finally { await page.close(); }
  });

  // ---- hair (H17): a hatted walker as a strip; two more heads walking ----------------------------
  const walkStrip = async (group, id, who, o) => {
    const p = STAGE_PEOPLE[who];
    const page = await stagePage(p.asset, p.instance, p.year, `${group} ${who}`);
    try {
      const pose = await page.evaluate((at) => window.__stage.pose({ pose: 'walk', at_s: at }), o.at_s ?? 1.5);
      await page.evaluate(() => window.__stage.review.light('daylight'));
      const frames = [];
      for (let i = 0; i < o.frames; i++) {
        if (i) await page.evaluate((dt) => window.__stage.step(dt), o.dt);
        const cam = await shootStage(page, o.cam);
        await page.evaluate(() => window.__stage.review.light('daylight'));
        frames.push({ file: await grab(page, fileFor(group, `${id}-f${String(i).padStart(2, '0')}`)), figure_time_s: +((o.at_s ?? 1.5) + i * o.dt).toFixed(3), camera: cam });
      }
      addShot({ group, id, kind: 'strip', frames, frame_interval_s: o.dt, year: p.year, place: stagePlace, person: p.label, asset: p.asset, instance: p.instance,
        pose: { pose: 'walk', clip: pose.clip, state: pose.state }, camera: { ...o.cam, note: o.note }, time_of_day: 'day (stage)', light: 'stage daylight' });
    } finally { await page.close(); }
  };
  await attempt('hair', 'peck-walk', () => walkStrip('hair', 'peck-walk', 'peck', { frames: 8, dt: 0.15, at_s: 1.5,
    cam: { distance_m: 1.8, bearing_deg: 35, eye_above_head_m: 0, aim_below_head_m: 0.12, fov: 34 },
    note: 'followed at 1.8 m, 35 degrees off his heading, level with the head; a 34 degree lens; 8 frames 0.15 s apart (about one stride)' }));
  for (const [who, b] of [['christine', 120], ['john', 200]]) {
    await attempt('hair', `${who}-walk-head`, async () => {
      const p = STAGE_PEOPLE[who];
      const page = await stagePage(p.asset, p.instance, p.year, `hair ${who}`);
      try {
        const pose = await page.evaluate(() => window.__stage.pose({ pose: 'walk', at_s: 2.2 }));
        const cam = await shootStage(page, { distance_m: 1.4, bearing_deg: b, eye_above_head_m: 0.05, aim_below_head_m: 0, fov: 30 });
        await page.evaluate(() => window.__stage.review.light('daylight'));
        const rel = await grab(page, fileFor('hair', `${who}-walk-head`));
        addShot({ group: 'hair', id: `${who}-walk-head`, kind: 'still', file: rel, year: p.year, place: stagePlace, person: p.label, asset: p.asset, instance: p.instance,
          pose: { pose: 'walk', clip: pose.clip, at_s: 2.2 }, camera: { ...cam, distance_m: 1.4, bearing_off_heading_deg: b, note: `the head from ${b} degrees off the heading, mid-walk, 1.4 m; 30 degree lens` },
          time_of_day: 'day (stage)', light: 'stage daylight' });
      } finally { await page.close(); }
    });
  }

  // ---- collars (H22): John through a turn; Mary's and Kate's apron bibs ---------------------------
  await attempt('collars', 'john-turn', async () => {
    const p = STAGE_PEOPLE.john;
    const page = await stagePage(p.asset, p.instance, p.year, 'collars john');
    try {
      // East 2.4 m, then a right-angle turn south: the camera stands off the corner and keeps him framed.
      await page.evaluate(() => { const S = window.__stage; S.actor.walkPath([{ e: 0, n: 0 }, { e: 2.4, n: 0 }, { e: 2.4, n: -4 }], {}); S.step(1.1); S.review.light('daylight'); });
      const frames = [];
      const CAM = { e: 3.6, n: 1.3, y: 1.62 };
      for (let i = 0; i < 8; i++) {
        if (i) await page.evaluate(() => window.__stage.step(0.2));
        const cam = await page.evaluate((C) => {
          const S = window.__stage; const [hx, hy, hz] = S.head();
          S.fov(16); S.camera.position.set(C.e, C.y, -C.n); S.camera.lookAt(hx, hy - 0.22, hz); S.camera.updateMatrixWorld(true);
          S.review.light('daylight');
          return { e: C.e, n: C.n, y: C.y, fov_deg: 16, head_enu: [hx, -hz, hy], heading_deg: S.heading(), state: S.actor.state };
        }, CAM);
        frames.push({ file: await grab(page, fileFor('collars', `john-turn-f${String(i).padStart(2, '0')}`)), figure_time_s: +(1.1 + i * 0.2).toFixed(2), camera: cam });
      }
      addShot({ group: 'collars', id: 'john-turn', kind: 'strip', frames, frame_interval_s: 0.2, year: p.year, place: stagePlace, person: p.label, asset: p.asset, instance: p.instance,
        pose: { pose: 'walk', path: 'east 2.4 m, then a right-angle turn to the south (HumanActor.walkPath)' },
        camera: { note: 'a fixed camera off the outside of the corner at eye height, turned each frame to his collar and tie (aimed 0.22 m under the head bone); 16 degree lens; 8 frames 0.2 s apart' },
        time_of_day: 'day (stage)', light: 'stage daylight' });
    } finally { await page.close(); }
  });
  for (const [who, views] of [['mary', [['front', 0], ['three-quarter', 35]]], ['kate', [['front', 0]]]]) {
    await attempt('collars', `${who}-apron-bib`, async () => {
      const p = STAGE_PEOPLE[who];
      const page = await stagePage(p.asset, p.instance, p.year, `collars ${who}`);
      try {
        const pose = await page.evaluate(() => window.__stage.pose({ pose: 'stand', at_s: 2 }));
        for (const [v, b] of views) {
          const cam = await shootStage(page, { distance_m: 1.3, bearing_deg: b, eye_above_head_m: -0.1, aim_below_head_m: 0.38, fov: 34 });
          await page.evaluate(() => window.__stage.review.light('daylight'));
          const rel = await grab(page, fileFor('collars', `${who}-apron-bib-${v}`));
          addShot({ group: 'collars', id: `${who}-apron-bib-${v}`, kind: 'still', file: rel, year: p.year, place: stagePlace, person: p.label, asset: p.asset, instance: p.instance,
            pose: { pose: 'stand', clip: pose.clip, at_s: 2 }, camera: { ...cam, distance_m: 1.3, bearing_off_heading_deg: b, note: `${v}, 1.3 m, aimed at the collar and apron bib (0.38 m under the head bone); 34 degree lens` },
            time_of_day: 'day (stage)', light: 'stage daylight' });
        }
      } finally { await page.close(); }
    });
  }

  // ---- materials (H24): tools/human_fabric_sheet.html, one recorded person a garment ---------------
  await attempt('materials', 'sheet', async () => {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    watch(page, 'materials');
    try {
      await page.goto(`${BASE}/tools/human_fabric_sheet.html?year=1904&season=fall&w=${W}&h=${H}&dpr=1&tier=full&lod=0`, { waitUntil: 'domcontentloaded', timeout: 300_000 });
      await page.waitForFunction(() => window.__sheet?.ready, null, { timeout: 600_000, polling: 500 });
      const LIST = [
        ['wool', 'pa1904_kimball_william_w', 'glessner_john_j_1904', 'coat', 'W. W. Kimball (1904), whose dress record is "charcoal coat and trousers": his coat front'],
        ['cotton', 'pa1904_glessner_john_j_c1900_kate_ryan', 'ryan_kate_1904_cook', 'coat', 'Kate Ryan, cook (1904), dress record "a grey sprigged print working dress, a brown-and-white checked apron": bodice and apron bib'],
        ['silk', 'pa1904_armour_mrs_philip_d', 'glessner_frances_m_1904', 'coat', 'Mrs. Philip D. Armour (1904), dress record "a grey figured silk dress worked with jet beads at the bodice, wrists and hem": the bodice'],
        ['felt', 'pa1904_kimball_william_w', 'glessner_john_j_1904', 'hat', 'W. W. Kimball (1904): his hat (fall)'],
        ['leather', 'pa1904_otis_f_r_c1900_hans_johnson', 'nelson_charles_1904_coachman', 'boots', 'Hans Johnson, coachman (1904), dress record "dark green coachman working clothes": his boots'],
      ];
      for (const [mat, pid, asset, view, label] of LIST) {
        await attempt('materials', mat, async () => {
          await page.evaluate(([p, a]) => window.__sheet.show(p, a), [pid, asset]);
          const materials = (await page.evaluate(() => window.__sheet.materials())).slice(0, 40);
          await page.evaluate((v) => window.__sheet.frame(v, 35), view);
          const rel = await grab(page, fileFor('materials', mat));
          addShot({ group: 'materials', id: mat, kind: 'still', file: rel, year: 1904, place: 'tools/human_fabric_sheet.html: plain ground, a stage sun swung 35 degrees off the front, no town',
            person: label, person_id: pid, asset, wanted_material: mat, sheet_view: view, materials_drawn: materials,
            camera: { note: `the sheet's own "${view}" framing (human_fabric_sheet.html VIEWS), 22 degree lens` }, time_of_day: 'day (stage), season fall', light: 'stage sun 2.4 at 35 degrees, sky 1.5' });
        });
      }
      // T-4309 round 12 (H24 worker's copy): the same moving light on wool and silk (the sun swung
      // round), and a slow pan across the wool coat (the camera's bearing a half degree a frame),
      // for the acceptance's "moving light" and "no weave flicker during a slow pan".
      for (const [mat, pid, asset] of [['wool', 'pa1904_kimball_william_w', 'glessner_john_j_1904'], ['silk', 'pa1904_armour_mrs_philip_d', 'glessner_frances_m_1904']]) {
        await attempt('materials', `${mat}-sun`, async () => {
          await page.evaluate(([p, a]) => window.__sheet.show(p, a), [pid, asset]);
          for (const sunDeg of [-30, 80]) {
            await page.evaluate((d) => window.__sheet.frame('coat', d), sunDeg);
            const rel = await grab(page, fileFor('materials', `${mat}-sun${sunDeg < 0 ? 'm' : ''}${Math.abs(sunDeg)}`));
            addShot({ group: 'materials', id: `${mat}-sun${sunDeg}`, kind: 'still', file: rel, year: 1904, place: 'tools/human_fabric_sheet.html', person_id: pid, asset, wanted_material: mat, sheet_view: 'coat',
              camera: { note: 'the sheet\'s "coat" framing' }, time_of_day: 'day (stage), season fall', light: `stage sun 2.4 at ${sunDeg} degrees, sky 1.5` });
          }
          if (mat === 'wool') {
            const frames = [];
            for (let i = 0; i < 6; i++) {
              await page.evaluate((y) => window.__sheet.frame('coat', 35, y), 16 + 0.5 * i);
              frames.push({ file: await grab(page, fileFor('materials', `wool-pan-f${String(i).padStart(2, '0')}`)), camera_bearing_deg: 16 + 0.5 * i });
            }
            addShot({ group: 'materials', id: 'wool-pan', kind: 'strip', frames, year: 1904, place: 'tools/human_fabric_sheet.html', person_id: pid, asset, wanted_material: 'wool',
              camera: { note: 'the sheet\'s "coat" framing, its bearing 16 to 18.5 degrees in half-degree steps (a slow pan)' }, time_of_day: 'day (stage), season fall', light: 'stage sun 2.4 at 35 degrees, sky 1.5' });
          }
        });
      }
    } finally { await page.close(); }
  });
  // T-4309 round 12 (H24 worker's copy): brass. A gentleman of 1835 in the Peck body (Lieut. James
  // Allen, inside_1835.json), whose tailcoat's gilt buttons fabric.js draws as metal (metalFor).
  await attempt('materials', 'brass', async () => {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    watch(page, 'materials');
    try {
      await page.goto(`${BASE}/tools/human_fabric_sheet.html?year=1835&season=fall&w=${W}&h=${H}&dpr=1&tier=full&lod=0&sky=town`, { waitUntil: 'domcontentloaded', timeout: 300_000 });
      await page.waitForFunction(() => window.__sheet?.ready, null, { timeout: 600_000, polling: 500 });
      await page.evaluate(([p, a]) => window.__sheet.show(p, a), ['allen_lieut_james', 'peck_philip_1835']);
      const materials = (await page.evaluate(() => window.__sheet.materials())).slice(0, 40);
      for (const sunDeg of [35, 80]) {
        await page.evaluate((d) => window.__sheet.frame('coat', d), sunDeg);
        const rel = await grab(page, fileFor('materials', sunDeg === 35 ? 'brass' : `brass-sun${sunDeg}`));
        addShot({ group: 'materials', id: sunDeg === 35 ? 'brass' : `brass-sun${sunDeg}`, kind: 'still', file: rel, year: 1835, place: 'tools/human_fabric_sheet.html', person: 'Lieut. James Allen (1835), Peck body: tailcoat with gilt buttons',
          person_id: 'allen_lieut_james', asset: 'peck_philip_1835', wanted_material: 'brass', sheet_view: 'coat', materials_drawn: materials,
          camera: { note: 'the sheet\'s "coat" framing' }, time_of_day: 'day (stage), season fall', light: `stage sun 2.4 at ${sunDeg} degrees, the town's sky fill (sheet ?sky=town: a PMREM sky, as world.js)` });
      }
    } finally { await page.close(); }
  });
  // and the silk and the wool under that same town sky (a silk's look where it is seen)
  await attempt('materials', 'town-sky', async () => {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    watch(page, 'materials');
    try {
      await page.goto(`${BASE}/tools/human_fabric_sheet.html?year=1904&season=fall&w=${W}&h=${H}&dpr=1&tier=full&lod=0&sky=town`, { waitUntil: 'domcontentloaded', timeout: 300_000 });
      await page.waitForFunction(() => window.__sheet?.ready, null, { timeout: 600_000, polling: 500 });
      for (const [id, pid, asset] of [['silk-town', 'pa1904_armour_mrs_philip_d', 'glessner_frances_m_1904'], ['wool-town', 'pa1904_kimball_william_w', 'glessner_john_j_1904']]) {
        await page.evaluate(([p, a]) => window.__sheet.show(p, a), [pid, asset]);
        await page.evaluate(() => window.__sheet.frame('coat', 35));
        const rel = await grab(page, fileFor('materials', id));
        addShot({ group: 'materials', id, kind: 'still', file: rel, year: 1904, place: 'tools/human_fabric_sheet.html', person_id: pid, asset, wanted_material: id.split('-')[0], sheet_view: 'coat',
          camera: { note: 'the sheet\'s "coat" framing' }, time_of_day: 'day (stage), season fall', light: 'stage sun 2.4 at 35 degrees, the town\'s sky fill (sheet ?sky=town)' });
      }
    } finally { await page.close(); }
  });
  // T-4732 round 14 (H24 worker's copy): the lapel notch and the sleeve seam close, on the same sheet;
  // John's coat (Kimball's pinstripe), August Billings's shirt, and a driver's body dealt a hickory-striped
  // work shirt by a made-up id (no record: wornDress deals it by the id alone, as Node showed).
  for (const [tag, pid, asset] of [['wool', 'pa1904_kimball_william_w', 'glessner_john_j_1904'], ['shirt', 'pa1904_glessner_john_j_c1900_august_billings', 'billings_august_1904_stable_helper'], ['stripeshirt', 'r14_shirt_anonymous_8', 'anonymous_working_driver_1904']]) {
    await attempt('materials', `r14-${tag}`, async () => {
      const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      watch(page, 'materials');
      try {
        await page.goto(`${BASE}/tools/human_fabric_sheet.html?year=1904&season=fall&w=${W}&h=${H}&dpr=1&tier=full&lod=0`, { waitUntil: 'domcontentloaded', timeout: 300_000 });
        await page.waitForFunction(() => window.__sheet?.ready, null, { timeout: 600_000, polling: 500 });
        await page.evaluate(([p, a]) => window.__sheet.show(p, a), [pid, asset]);
        note(`r14 ${tag} patterned: ${JSON.stringify(await page.evaluate(() => { const out = []; window.__sheet.actor().root.traverse((o) => { if (!o.isMesh || !o.visible) return; for (const m of [].concat(o.material)) { const u = window.__sheet.uniforms(m); out.push([o.name, m.name, u?.chiFinPat?.value?.toArray?.(), u?.chiFinArm?.value?.toArray?.()]); } }); return out; }))}`);
        const shoot = async (name, view, yaw = null) => {
          await page.evaluate(([v, y]) => window.__sheet.frame(v, 35, y), [view, yaw]);
          const rel = await grab(page, fileFor('materials', name));
          addShot({ group: 'materials', id: name, kind: 'still', file: rel, year: 1904, place: 'tools/human_fabric_sheet.html', person_id: pid, asset, wanted_material: tag, sheet_view: view, camera_bearing_deg: yaw });
        };
        if (tag === 'wool') { await shoot('wool-r14-lapel', 'lapel'); await shoot('wool-r14-lapel-yawm16', 'lapel', -16); }
        await shoot(`${tag}-r14-coat`, 'coat'); await shoot(`${tag}-r14-shoulder-yaw60`, 'lapel', 60); await shoot(`${tag}-r14-shoulder-yawm60`, 'lapel', -60); await shoot(`${tag}-r14-side-yaw90`, 'coat', 90);
      } finally { await page.close(); }
    });
  }

  // ---- finger (H44): the maid sweeping, her hand close (tools/human_task_strip.html) ---------------
  await attempt('finger', 'mary-sweep', async () => {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    watch(page, 'finger');
    try {
      await page.goto(`${BASE}/tools/human_task_strip.html?asset=reynolds_mary_1904_maid&lod=0&w=${W}&h=${H}&task=sweep&year=1904`, { waitUntil: 'domcontentloaded', timeout: 300_000 });
      await page.waitForFunction(() => window.__tasks && (window.__tasks.error || window.__tasks.actor?.body), null, { timeout: 600_000, polling: 500 });
      await page.addStyleTag({ content: '#hud { display: none !important; }' });
      const err = await page.evaluate(() => window.__tasks.error ?? null);
      if (err) throw Error(err);
      const cycle = await page.evaluate(async () => { const { TASKS } = await import('../renderers/web/js/human-tasks.js'); window.__tasks.step(1.2, { render: false }); return TASKS.sweep?.cycle ?? 1.6; });
      const frames = [];
      for (let i = 0; i < 8; i++) {
        if (i) await page.evaluate((s) => window.__tasks.step(s, { render: false }), cycle / 8);
        const t = await page.evaluate(() => { const T = window.__tasks; T.cam = { aim: 'hand_r', dir: [1, 0.12, -0.3], dist: 0.55 }; T.render(); return { task: T.actor.task }; });
        frames.push({ file: await grab(page, fileFor('finger', `mary-sweep-hand-f${String(i).padStart(2, '0')}`)), work_time_s: +(1.2 + i * cycle / 8).toFixed(3), task: t.task });
      }
      addShot({ group: 'finger', id: 'mary-sweep-hand', kind: 'strip', frames, frame_interval_s: +(cycle / 8).toFixed(3), year: 1904,
        place: 'tools/human_task_strip.html: flat ground, a stage light, no town', person: STAGE_PEOPLE.mary.label, asset: 'reynolds_mary_1904_maid',
        task: 'sweep (human-tasks.js), a broom in both hands', camera: { note: 'aimed at her right hand bone (hand_r) from 0.55 m, in front and a little to the side (the qa_arms_hands_t3553 "front" hand view); the strip page\'s 32 degree lens; 8 frames over one sweep cycle' },
        time_of_day: 'day (stage)', light: 'the strip page\'s stage sun and sky' });
      for (const [id, cam, note] of [
        ['mary-sweep-left-hand', { aim: 'hand_l', dir: [1, 0.1, 0.3], dist: 0.55 }, 'her left hand from 0.55 m, front and to her left'],
        ['mary-sweep-whole', { aim: 'actor', y: 0.95, dir: [0.75, 0.3, 0.65], dist: 2.6 }, 'the whole figure at work from 2.6 m, three-quarter'],
      ]) {
        await page.evaluate((c) => { const T = window.__tasks; T.cam = c; T.render(); }, cam);
        addShot({ group: 'finger', id, kind: 'still', file: await grab(page, fileFor('finger', id)), year: 1904, place: 'tools/human_task_strip.html', person: STAGE_PEOPLE.mary.label,
          asset: 'reynolds_mary_1904_maid', task: 'sweep', work_time_s: +(1.2 + 7 * cycle / 8).toFixed(3), camera: { ...cam, note }, time_of_day: 'day (stage)', light: 'stage' });
      }
    } finally { await page.close(); }
  });

  // ---- clothing (T-3553): the six roles in a row, front, side, back and seated --------------------
  await attempt('clothing', 'six-roles', async () => {
    const ROLES = ['john', 'frances', 'mary', 'peck', 'mahoney', 'private'];
    const first = STAGE_PEOPLE[ROLES[0]];
    const page = await stagePage(first.asset, first.instance, first.year, 'clothing');
    try {
      const placed = await page.evaluate(async (list) => {
        const S = window.__stage;
        const actors = [S.actor];
        const out = [{ asset: list[0].asset, n: 0, ok: true }];
        for (let i = 1; i < list.length; i++) {
          const p = list[i], n = -i * 1.0;
          const rec = p.instance ? await fetch(`../data/humans/instances/${p.year}/${p.instance}.json`).then((r) => (r.ok ? r.json() : null)) : null;
          const inst = { id: rec?.id ?? `hi_review_${p.asset}`, contract_version: 1, scene: String(p.year), person_id: rec?.person_id ?? undefined,
            appearance: { asset_id: p.asset }, placement: { local_e: 0, local_n: n, heading_deg: 90, anchor: 'terrain' },
            animation: { clip: rec?.animation?.clip ?? 'idle', loop: true, phase: rec?.animation?.phase ?? 0 }, behaviour: { state: 'standing' },
            interaction: { selectable: false, radius_m: 0, opens: 'none' }, lod: { policy: 'fixed', fixed: 0 }, display: 'shown', review_required: false,
            provenance: { grade: 'reconstructed', basis: 'people review line-up: a test page, never published', liberty: rec?.provenance?.liberty ?? null } };
          const a = S.layer.add(inst, { person: null });
          S.layer.update(0, S.camera, null, 0);
          try { await a.pending; } catch { /* reported below */ }
          S.layer.update(0, S.camera, null, 0);
          actors.push(a);
          out.push({ asset: p.asset, n, ok: !!a.body });
        }
        S.lineup = actors;
        S.step(2);
        return out;
      }, ROLES.map((k) => STAGE_PEOPLE[k]));
      // T-3553 round 12: the seated row also from the side and the back (coat tails over the seat's edge),
      // from above as a standing visitor sees a sitter (the lap; at 1.05 m the lap is seen edge on), and
      // close: John Glessner from the front and above, Philip Peck and the private from behind and the side.
      const ROW = { e: 8.6, y: 1.05, n: 2.5, fov: 25, aim: null };
      const views = [['front', 90, 'stand'], ['side', 0, 'stand'], ['back', 270, 'stand'], ['seated', 90, 'seated'],
        ['seated-side', 0, 'seated'], ['seated-back', 270, 'seated'],
        ['seated-above', 90, 'seated', { e: 6.2, y: 3.0, n: 2.5, fov: 30, aim: [0, 0.6, 2.5] }],
        ['seated-john-close', 90, 'seated', { e: 2.3, y: 1.55, n: 0.35, fov: 32, aim: [0, 0.62, 0] }],
        ['seated-frances-close', 90, 'seated', { e: 2.3, y: 1.55, n: 1.35, fov: 32, aim: [0, 0.62, 1] }],
        // T-4743 (round 14): Frances Glessner seated, from the front at a sitter's eye height and from her side.
        ['seated-frances-front-low', 90, 'seated', { e: 2.6, y: 0.9, n: 1.0, fov: 34, aim: [0, 0.55, 1] }],
        ['seated-frances-side-close', 0, 'seated', { e: 2.4, y: 0.95, n: 1.0, fov: 34, aim: [0, 0.55, 1] }],
        ['seated-frances-back-quarter', 225, 'seated', { e: 2.0, y: 1.2, n: 2.6, fov: 34, aim: [0, 0.55, 1] }],
        ['seated-tails-close', 240, 'seated', { e: 3.0, y: 1.35, n: 4.0, fov: 40, aim: [0, 0.5, 4.0] }]];
      for (const [v, heading, posture, view = ROW] of views) {
        const cam = await page.evaluate(({ heading, posture, view }) => {
          const S = window.__stage, T = S.THREE;
          for (const a of S.lineup) { a.heading = heading; a.place?.(); if (posture === 'seated') a.setPosture?.('bench_feet', { seconds: 0, seat: { side: 0.25 } }); } // T-4743: the box's side edges (0.5 m across), for the skirts
          S.step(posture === 'seated' ? 1.5 : 0.5);
          if (posture === 'seated') {
            // A plain box under each sitter, a seat's stand-in: its top a little under the pelvis bone, its depth
            // along the sitter's heading (round 12: set again for each view, turned with the figures).
            S.seats ??= [];
            const h = heading * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
            S.lineup.forEach((a, i) => {
              let pel = null; a.root.traverse((o) => { if (!pel && o.isBone && o.name === 'pelvis') pel = o.getWorldPosition(new T.Vector3()); });
              if (!pel) return;
              const top = Math.max(0.25, pel.y - 0.1);
              let box = S.seats[i];
              if (!box) { box = new T.Mesh(new T.BoxGeometry(0.42, 1, 0.5), new T.MeshLambertMaterial({ color: 0x6b5a45 })); box.castShadow = box.receiveShadow = true; S.scene.add(box); S.seats[i] = box; }
              box.scale.set(1, top, 1); box.rotation.set(0, Math.atan2(-fz, fx), 0);
              box.position.set(pel.x - 0.06 * fx, top / 2, pel.z - 0.06 * fz);
            });
            S.step(0.2);
          } else for (const b of S.seats ?? []) b.visible = false;
          for (const b of S.seats ?? []) if (posture === 'seated') b.visible = true;
          S.fov(view.fov); S.camera.position.set(view.e, view.y, view.n);
          if (view.aim) S.camera.lookAt(...view.aim); else S.camera.lookAt(0, posture === 'seated' ? 0.75 : 0.95, 2.5);
          S.camera.updateMatrixWorld(true);
          S.sun.position.set(6, 9, -1); S.sun.target.position.set(0, 0.9, 2.5); S.sun.target.updateMatrixWorld();
          Object.assign(S.sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); S.sun.shadow.camera.updateProjectionMatrix();
          S.render();
          return { e: view.e, n: -view.n, y: view.y, fov_deg: view.fov, looking: view.aim ? `at (${view.aim.join(', ')}) in three's frame` : 'west, at the middle of the row' };
        }, { heading, posture, view });
        const rel = await grab(page, fileFor('clothing', `six-roles-${v}`));
        addShot({ group: 'clothing', id: `six-roles-${v}`, kind: 'still', file: rel, year: 'mixed (1904, 1835, 1812)', place: stagePlace,
          person: 'Left to right as seen: ' + ROLES.map((k) => STAGE_PEOPLE[k].label).reverse().join('; ') + '. (Six figures in one row, 1.0 m apart.)',
          lineup: placed, view: v, figures_heading_deg: heading, posture: posture === 'seated' ? 'bench_feet (human-life.js POSTURES), each on a plain brown box standing in for a seat' : 'standing, each record\'s own idle',
          camera: { ...cam, note: view === ROW ? `8.6 m from the row, 1.05 m up, a 25 degree lens; the figures are turned (heading ${heading}) and the camera stays put` : `a closer or higher camera for the seated cloth (T-3553 round 12); the figures are turned (heading ${heading})` },
          time_of_day: 'day (stage)', light: 'stage sun 2.4 from behind the camera\'s right, sky 1.6' });
      }
    } finally { await page.close(); }
  });
  if (groups.includes('clothing')) await potawatomiStage();
}

// ---- clothing (T-4745, round 14): the Potawatomi woman whole, front, side, back and three-quarter ----
async function potawatomiStage() {
  await attempt('clothing', 'potawatomi-woman', async () => {
    const p = STAGE_PEOPLE.potawatomi_woman;
    const page = await stagePage(p.asset, p.instance, p.year, 'clothing potawatomi_woman');
    try {
      for (const [v, heading, cam] of [['front', 90, [3.4, 1.05, 0]], ['side', 0, [3.4, 1.05, 0]], ['back', 270, [3.4, 1.05, 0]], ['three-quarter', 130, [3.4, 1.05, 0]],
        ['blanket-close', 110, [1.9, 1.3, 0]]]) {
        const got = await page.evaluate(({ heading, cam }) => {
          const S = window.__stage, a = S.actor; a.heading = heading; a.place?.(); S.step(0.6);
          S.fov(cam[0] < 2.5 ? 34 : 30); S.camera.position.set(...cam); S.camera.lookAt(0, cam[0] < 2.5 ? 1.15 : 0.9, 0); S.camera.updateMatrixWorld(true);
          S.sun.position.set(6, 9, -1); S.sun.target.position.set(0, 0.9, 0); S.sun.target.updateMatrixWorld();
          S.render();
          return { e: cam[0], y: cam[1], n: cam[2], heading };
        }, { heading, cam });
        addShot({ group: 'clothing', id: `potawatomi-woman-${v}`, kind: 'still', file: await grab(page, fileFor('clothing', `potawatomi-woman-${v}`)), year: 1812, place: stagePlace,
          person: p.label, asset: p.asset, camera: { ...got, note: 'stage camera level at the waist, the figure turned to the heading; light stage ground and sky behind' },
          time_of_day: 'day (stage)', light: 'stage sun from behind the camera\'s right, sky' });
      }
    } finally { await page.close(); }
  });
}

// ---- town legs ---------------------------------------------------------------------------------
async function personStills(page, group, idBase, who, list, meta) {
  for (const [v, bearing, dist, aimBelow, eyeAbove, fov, note] of list) {
    const at = await page.evaluate((id) => window.__rv.at(id), who.id);
    if (!at?.head) throw Error(`${who.id}: no head bone to aim at`);
    const c = around(at.head, (at.heading + bearing) % 360, dist);
    await page.evaluate(({ c, h }) => window.__rv.stand(c.e, c.n, h.e, h.n), { c, h: at.head });
    await settle(page, 3);
    const at2 = await page.evaluate((id) => window.__rv.at(id), who.id);
    const h = at2?.head ?? at.head;
    const c2 = around(h, ((at2?.heading ?? at.heading) + bearing) % 360, dist);
    const cam = await draw(page, { e: c2.e, n: c2.n, y: h.y + eyeAbove, le: h.e, ln: h.n, ly: h.y - aimBelow, fov });
    const id = `${idBase}-${v}`;
    addShot({ group, id, kind: 'still', file: await grab(page, fileFor(group, id)), ...meta, person_state: at2, camera: { ...cam, distance_m: dist, bearing_off_heading_deg: bearing, note } });
  }
}


/** H37 (round 12): the 1933 23rd Street gate's west ticket queue over 30 s (drawn in the 1812 leg's job). */
async function leg1933Queue() {
  const page = await bootTown(1933, '1933-07-15', '10:30');
  try {
    await attempt('groups', 'ticket-queue-1933', async () => {
      const file = { e: 1976.8, n: -3842.6 };
      const cam = { e: 1984.5, n: -3846.5 };
      await page.evaluate(({ c, d }) => window.__rv.stand(c.e, c.n, d.e, d.n), { c: cam, d: file });
      await settle(page, 45);
      note(`1933 queue people: ${JSON.stringify(await page.evaluate(({ e, n }) => window.__rv.near(e, n, 12).map((x) => `${x.id}:${x.state}:${x.d.toFixed(1)}`), file))}`);
      await watchStrip(page, 'groups', 'ticket-queue-1933', cam, file, { n: 10, stepN: 60, fov: 50, aim: 1.0, r: 12 },
        { year: 1933, place: 'A Century of Progress, the 23rd Street gate forecourt: the west ticket booth and its file of buyers (gate-arrivals-1933.js)',
          person: 'the buyers in the file, the one at the window served in turn', camera: { note: 'standing 8.6 m east-south-east of the file at eye height, aimed 1 m above the ground at its middle; 50 degree lens; 10 frames 3 s apart (30 s)' },
          time_of_day: '1933-07-15 10:30 (sun clock)', light: 'the town\'s sun and sky' });
    });
  } finally { await page.close(); }
}

async function leg1812() {
  if (groups.includes('groups')) await leg1933Queue();
  if (!groups.includes('collars') && !groups.includes('clothing') && !groups.includes('riders')) return;
  const page = await bootTown(1812, '1812-08-10', '10:00');
  try {
    if (groups.includes('clothing')) await potawatomiTown(page);
    if (groups.includes('collars')) await attempt('collars', 'soldier-crossbelts-1812', async () => {
      await page.evaluate(() => window.__chicago4d.goTo('first_fort_parade'));
      await settle(page, 30);
      const sol = await page.evaluate(() => {
        const a = window.__chicago4d, p = a.player ?? {};
        const e = a.walker.state.e, n = a.walker.state.n;
        const all = window.__rv.near(e, n, 120);
        return { all: all.slice(0, 40).map((x) => `${x.id}:${x.asset}:${x.state}:${x.d.toFixed(1)}`), pick: all.find((x) => /private|infantry|corporal|sergeant|musician|soldier/i.test(`${x.asset} ${x.id}`)) ?? null };
      });
      note(`1812 people near first_fort_parade after 10 s: ${sol.all.join(', ')}`);
      if (!sol.pick) throw Error('no soldier figure drawn within 120 m of the parade');
      await personStills(page, 'collars', 'soldier-crossbelts-1812', sol.pick, [
        ['front', 0, 1.6, 0.35, -0.05, 38, 'in front, 1.6 m, aimed at the chest where the crossbelts cross'],
        ['back', 180, 1.6, 0.35, -0.05, 38, 'behind, 1.6 m, aimed at the crossbelts on the back'],
        ['three-quarter', 40, 2.2, 0.5, -0.1, 40, 'three-quarter front, 2.2 m'],
        // T-4729 (round 14): the belts' ends at each hip and their edges at the shoulder, close.
        ['side-90', 90, 1.5, 0.55, -0.1, 38, 'side (heading + 90), 1.5 m, aimed at the hip where the belt ends'],
        ['side-270', 270, 1.5, 0.55, -0.1, 38, 'side (heading + 270), 1.5 m, aimed at the hip where the belt ends'],
        ['hip-back-140', 140, 1.1, 0.62, -0.2, 36, 'back quarter (heading + 140), 1.1 m, aimed at the belt end over the box'],
        ['hip-back-220', 220, 1.1, 0.62, -0.2, 36, 'back quarter (heading + 220), 1.1 m, aimed at the belt end over the scabbard'],
        ['shoulders-front', 20, 1.0, 0.22, -0.05, 36, 'front, a little to one side, 1.0 m, aimed at the shoulders by the collar'],
        ['shoulders-back', 200, 1.0, 0.22, -0.05, 36, 'behind, a little to one side, 1.0 m, aimed at the shoulders by the collar'],
      ], { year: 1812, place: 'Fort Dearborn, about the parade (scene anchor first_fort_parade)', person: `${sol.pick.id} (${sol.pick.asset}${sol.pick.name ? `, ${sol.pick.name}` : ''})`,
        time_of_day: '1812-08-10 10:00 (sun clock)', light: 'the town\'s sun and sky at that hour' });
    });
    await attempt('riders', 'rider-hooves-1812', () => hoofShots(page, 1812, '1812-08-10 10:00 (sun clock)'));
  } finally { await page.close(); }
}

/** T-4745 (round 14): a Potawatomi woman of the middle camp in the town at 1280x800 and at a phone's 390x780, her
 *  blanket seen against the light: low cameras with the sky and the open ground behind her. */
async function potawatomiTown(page) {
  await attempt('clothing', 'potawatomi-woman-town-1812', async () => {
    const camp = { e: 765.3, n: -182.6 };
    // The middle camp's women are in the town from 12 August (their presence rows); at 10:00 the first pounds corn at her yard.
    await setSun(page, '1812-08-12', '10:00');
    await page.evaluate(({ c }) => window.__rv.stand(c.e + 8, c.n - 6, c.e, c.n), { c: camp });
    await settle(page, 150, (c) => window.__rv.near(c.e, c.n, 150).some((x) => x.asset === 'potawatomi_woman_1812'), camp);
    const near = await page.evaluate(({ e, n }) => window.__rv.near(e, n, 150), camp);
    const all = await page.evaluate(() => (window.__chicago4d.humans?.actors ?? []).length);
    note(`1812 people near the middle camp (of ${all} actors): ${near.slice(0, 30).map((x) => `${x.id}:${x.asset}:${x.state}:${x.d.toFixed(1)}`).join(', ')}`);
    const pick = near.find((x) => x.asset === 'potawatomi_woman_1812' && x.state !== 'seated') ?? near.find((x) => x.asset === 'potawatomi_woman_1812');
    if (!pick) throw Error('no Potawatomi woman drawn within 150 m of the middle camp at 10:00 on 12 August');
    // cloth14b: the name tags hidden (they covered her head and shoulders), eight bearings close in, the
    // camera at her knee aimed at her chest so the sky, not a wall, stands behind the blanket.
    await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
    const list = [
      ['front', 0, 3.0, 0.35, -1.05, 40, 'in front, 3 m, the camera at her knee looking up at her chest: the sky behind her shoulders'],
      ['front-left', 45, 3.0, 0.35, -1.05, 40, 'front and her left, 3 m, low, looking up'],
      ['side', 90, 3.0, 0.35, -1.05, 40, 'her left side, 3 m, low, looking up'],
      ['back-left', 135, 3.0, 0.35, -1.05, 40, 'behind and her left, 3 m, low, looking up'],
      ['back', 180, 3.0, 0.35, -1.05, 40, 'behind, 3 m, low, looking up'],
      ['back-right', 225, 3.0, 0.35, -1.05, 40, 'behind and her right, 3 m, low, looking up'],
      ['side-right', 270, 3.0, 0.35, -1.05, 40, 'her right side, 3 m, low, looking up'],
      ['front-right', 315, 3.0, 0.35, -1.05, 40, 'front and her right, 3 m, low, looking up'],
    ];
    const meta = { year: 1812, place: 'the middle Potawatomi camp (about e 765, n -183)', person: `${pick.id} (${pick.asset})`, time_of_day: '1812-08-12 10:00 (sun clock)', light: 'the town\'s sun and sky at that hour' };
    for (const [size, w, h] of [['phone', 390, 780], ['desktop', 1280, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      await step(page, 6);
      await personStills(page, 'clothing', `potawatomi-woman-town-${size}`, pick, list, { ...meta, viewport: `${w}x${h}` });
    }
    await page.setViewportSize({ width: W, height: H });
    await setSun(page, '1812-08-10', '10:00');
    await step(page, 4);
  });
}

async function followStrip(page, group, id, pid, o, meta) {
  const frames = [];
  for (let i = 0; i < o.frames; i++) {
    if (i) await step(page, o.step);
    const at = await page.evaluate((id) => window.__rv.at(id), pid);
    if (!at) throw Error(`${pid} went out of the human layer at frame ${i}`);
    const c = around(at, (at.heading + o.bearing) % 360, o.dist);
    await page.evaluate(({ c, at }) => window.__rv.stand(c.e, c.n, at.e, at.n), { c, at });
    const g = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), at);
    const ahead = around(at, at.heading, o.lead ?? 0);
    const cam = await draw(page, { e: c.e, n: c.n, y: (await page.evaluate(({ e, n }) => window.__rv.ground(e, n), c)) + o.eye, le: ahead.e, ln: ahead.n, ly: g + o.aim, fov: o.fov });
    frames.push({ file: await grab(page, fileFor(group, `${id}-f${String(i).padStart(2, '0')}`)), scene_time_s: +(i * o.step * 0.05).toFixed(2), camera: cam, person_state: { e: at.e, n: at.n, heading: at.heading, state: at.state, ground_y: g } });
  }
  addShot({ group, id, kind: 'strip', frames, frame_interval_s: +(o.step * 0.05).toFixed(2), ...meta, camera: { note: o.note } });
}

async function riderShots(page, year, label, hourWords) {
  const r = await page.evaluate(() => {
    const R = window.__chicago4d.riding;
    if (!R) return { error: 'the scene has no riding layer (api.riding)' };
    const now = R.ridersNow();
    return { now, pick: now.find((x) => x.out) ?? null };
  });
  if (r.error) throw Error(r.error);
  note(`${year} riders now: ${JSON.stringify(r.now)}`);
  if (!r.pick) throw Error(`no rider of ${year} is out at ${hourWords}`);
  const id = r.pick.id;
  // Stand 14 m off his line, ahead of him, until he is built.
  let pose = r.pick;
  const riderNow = (id) => ({ ...window.__chicago4d.riding.ridersNow().find((x) => x.id === id), seated: !!window.__chicago4d.riding.riders.find((x) => x.row.id === id)?.built?.rider });
  for (let k = 0; k < 40; k++) {
    // Stand 14 m off his line, ahead of him, and give the horse and rider wall time to load.
    // The visitor waits on the rider's own road, 10 m behind (a side step off a street can be a
    // step into a building, where the app draws a room and no sky).
    const c = around(pose, (pose.bearing + 180) % 360, 10);
    await page.evaluate(({ c, p }) => window.__rv.stand(c.e, c.n, p.e, p.n), { c, p: pose });
    await settle(page, 3);
    pose = await page.evaluate(riderNow, id);
    if (pose?.built && pose.seated) break;
  }
  if (!pose?.built || !pose.seated) throw Error(`rider ${id} was not built near the camera (last ${JSON.stringify(pose)})`);
  const out = [];
  for (const [v, off0, dist] of [['side', 90, 4.2], ['side-far', -90, 4.2], ['three-quarter', 40, 5]]) {
    await settle(page, 2);
    const p0 = await page.evaluate((id) => window.__chicago4d.riding.ridersNow().find((x) => x.id === id), id);
    const h0 = await page.evaluate((id) => { const r = window.__chicago4d.riding.riders.find((x) => x.row.id === id); return r?.built?.rider ? window.__rv.head(r.built.rider.actor.root) : null; }, id);
    const alts = v === 'three-quarter' ? [40, -40, 140, -140] : [off0, off0 + 15, off0 - 15];
    const cb = h0 ? await clearBearing(page, { ...h0, y: h0.y - 0.75 }, alts.map((o) => p0.bearing + o), dist, 1.45) : { bearing: p0.bearing + off0, tried: [] };
    const off = ((cb.bearing - p0.bearing) % 360 + 360) % 360;
    pose = await page.evaluate((id) => window.__chicago4d.riding.ridersNow().find((x) => x.id === id), id);
    const w = around(pose, (pose.bearing + 180) % 360, 3);
    await page.evaluate(({ c, p }) => window.__rv.stand(c.e, c.n, p.e, p.n), { c: w, p: pose });
    await settle(page, 1.5);
    pose = await page.evaluate((id) => window.__chicago4d.riding.ridersNow().find((x) => x.id === id), id);
    const head = await page.evaluate((id) => { const r = window.__chicago4d.riding.riders.find((x) => x.row.id === id); return r?.built?.rider ? window.__rv.head(r.built.rider.actor.root) : null; }, id);
    const g = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), pose);
    const c2 = around(pose, (pose.bearing + off) % 360, dist);
    const sid = `${year}-${id.replace(/^rider_/, '').replace(/_\d{4}$/, '')}-${v}`;
    const cam = await draw(page, { e: c2.e, n: c2.n, y: g + 1.45, le: head?.e ?? pose.e, ln: head?.n ?? pose.n, ly: (head ? head.y : g + 2.4) - 0.75, fov: 50 });
    addShot({ group: 'riders', id: sid, kind: 'still', file: await grab(page, fileFor('riders', sid)), year, place: label, person: `${id} (data/transport/riding/saddle_horses.json)`,
      rider_state: pose, rider_head: head, view_checks: cb.tried, view_blocked: !!cb.blocked, camera: { ...cam, distance_m: dist, bearing_off_rider_deg: off, note: `${v}: ${dist} m off the rider, camera 1.45 m above the ground (saddle height), aimed 0.75 m under his head bone; 50 degree lens` },
      time_of_day: hourWords, light: 'the town\'s sun and sky at that hour' });
    out.push(sid);
  }
  return out;
}

// ---- T-4739 (round 15, h26r15): each ridden horse's hooves against the ground ------------------
// The round 14 review could not judge the 1904 horse's float: no frame showed its hooves at road
// level, and the dappled tree shade hid any contact shadow. These shots follow one town rider in
// each riding year (1812, 1835, 1904) and draw: a strip through a stride from the flat side with
// the camera 1.5 cm over the highest drawn ground (water included) between it and the hooves (a gap under a hoof shows
// the far road or sky through it, a sunk hoof loses its sole under the ground line); one frame a
// side from 0.5 m up; and a diagnosis with everything but the horse, its rider and the ground under
// the hooves hidden, so the horse's own shadow is the only one on that ground. Before the strip the
// rider is followed (up to 20 s of scene time) until all four hooves stand in sunlight, so the
// horse's shadow can fall on open ground. Each frame records every hoof's clearance over the drawn
// ground, measured in the page: the hoof's own skinned vertices (SkinnedMesh.getVertexPosition, the
// CPU twin of the drawn skinning) against a ray cast straight down onto the town's drawn, unskinned
// meshes. Close crops of the fore and hind pair go into the previews (<frame>-fore-hq, -hind-hq).
const HQ = {};
async function installHooves(page) {
  await page.evaluate(async () => {
    if (window.__rv.hooves) return;
    const THREE = window.__rvTHREE ??= await import('three');
    const a = window.__chicago4d;
    const shown = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
    const under = (o, roots) => { for (let x = o; x; x = x.parent) if (roots.includes(x)) return true; return false; };
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), v = new THREE.Vector3();
    ray.camera = a.camera;   // a Sprite's raycast reads the camera
    const matOf = (h) => { const m = [].concat(h.object.material); return m[h.face?.materialIndex ?? 0] ?? m[0]; };
    // The field's mesh is discarded in its shader where a layer draws its own, lower surface (terrain.js
    // T-2474 cut mask: the 1904 roadway below its curbs; T-2976 passage quads): such a hit is not drawn.
    // Likewise the field's base level near the camera, where the detail tiles draw (terrain.js uChiNearHole).
    const cutAway = (m, p) => {
      const hole = a.renderer.properties.get(m)?.uniforms?.uChiNearHole?.value;
      if (typeof hole === 'number' && p.distanceTo(a.camera.position) < hole) return true;
      const cut = m?.userData?.cut;
      if (cut?.on?.value > 0.5 && cut.tex?.value?.image?.data) {
        const img = cut.tex.value.image, b = cut.box.value, u = (p.x - b.x) * b.z, w = (p.z - b.y) * b.w;
        if (u > 0 && w > 0 && u < 1 && w < 1) {
          const x = u * img.width - 0.5, y = w * img.height - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
          const at = (i, j) => img.data[Math.max(0, Math.min(img.height - 1, j)) * img.width + Math.max(0, Math.min(img.width - 1, i))];
          const r = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
          if (r / 255 > 0.5) return true;
        }
      }
      const pass = m?.userData?.passCut;
      if (pass?.count?.value > 0) {
        const B = pass.box.value;
        if (p.x >= B.x && p.x <= B.z && p.z >= B.y && p.z <= B.w) for (let i = 0; i < pass.count.value; i++) {
          const q = pass.quads.value, P = [[q[2 * i].x, q[2 * i].y], [q[2 * i].z, q[2 * i].w], [q[2 * i + 1].x, q[2 * i + 1].y], [q[2 * i + 1].z, q[2 * i + 1].w]];
          const c = P.map((A, k) => { const Bq = P[(k + 1) % 4]; return (Bq[0] - A[0]) * (p.z - A[1]) - (Bq[1] - A[1]) * (p.x - A[0]); });
          if (c.every((v) => v >= 0) || c.every((v) => v <= 0)) return true;
        }
      }
      return false;
    };
    const skip = (h, roots) => { const o = h.object, m = matOf(h);
      return !o.isMesh || o.isSkinnedMesh || !shown(o) || under(o, roots) || m?.visible === false || m?.colorWrite === false
        || (m?.transparent && ((m.opacity ?? 1) < 0.5 || m.depthWrite === false)) || cutAway(m, h.point); };
    // The town's shown meshes along a ray, nearest first. Each mesh is tried on its own: a mesh whose
    // geometry arrays were let go after upload cannot be ray-tested, and is passed over, not fatal.
    const hitsOf = (r) => {
      const out = [];
      a.scene3d.traverseVisible((o) => {
        if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes?.position?.array || (o.geometry.index && !o.geometry.index.array)) return;
        try { o.raycast(r, out); } catch { /* not testable */ }
      });
      return out.sort((p, q) => p.distance - q.distance);
    };
    const rider = (id) => a.riding?.riders?.find((r) => r.row.id === id) ?? null;
    const rootsOf = (r) => [r?.built?.root, r?.built?.rider?.actor?.root].filter(Boolean);
    /** The drawn ground at (e, n): the first shown, opaque, unskinned mesh straight down from `top`, not the rider's. */
    const drawnGround = (e, n, top, roots = [], any = false) => {
      ray.set(new THREE.Vector3(e, top, -n), down); ray.near = 0; ray.far = 60;
      for (const h of hitsOf(ray)) {
        // `any`: water and other see-through surfaces count (where a camera must not stand under them).
        if (any ? (under(h.object, roots) || matOf(h)?.visible === false || cutAway(matOf(h), h.point)) : skip(h, roots)) continue;
        const o = h.object;
        return { y: h.point.y, obj: o, what: `${o.name || o.type}${o.parent?.name ? `<${o.parent.name}` : ''}`.slice(0, 70) };
      }
      return null;
    };
    // Each hoof's vertices on the drawn (shown) skinned meshes: skin weight of at least half on a *_hoof bone.
    const hoofVerts = (root) => {
      const out = new Map();
      root.traverse((m) => {
        if (!m.isSkinnedMesh || !shown(m)) return;
        const { skinIndex, skinWeight } = m.geometry.attributes;
        for (let i = 0; i < skinIndex.count; i++) for (let c = 0; c < 4; c++) {
          const bone = m.skeleton.bones[skinIndex.getComponent(i, c)];
          if (skinWeight.getComponent(i, c) >= 0.5 && bone?.name.endsWith('_hoof')) {
            if (!out.has(bone.name)) out.set(bone.name, []);
            out.get(bone.name).push([m, i]); break;
          }
        }
      });
      return out;
    };
    window.__rv.rider = rider;
    /** The first built thing (not skinned, not the sky) between camera `c` and point `t`, but for `keep` m at t's end, else null. */
    window.__rv.hoofBlocked = (c, t, keep = 1.0) => {
      const from = new THREE.Vector3(c.e, c.y, -c.n), to = new THREE.Vector3(t.e, t.y, -t.n), d = from.distanceTo(to);
      if (d <= keep) return null;
      const r2 = new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0.05, d - keep); r2.camera = a.camera;
      const h = hitsOf(r2).find((q) => !skip(q, []) && matOf(q)?.side !== THREE.BackSide);
      return h ? `${h.object.name || h.object.type}@${h.distance.toFixed(1)}m` : null;
    };
    window.__rv.drawnGroundAt = (e, n, top, id, any = false) => { const g = drawnGround(e, n, top, rootsOf(rider(id)), any); return g ? { y: g.y, what: g.what } : null; };
    /** Every hoof of rider `id`'s horse as drawn now: its lowest point, its tread (points within 1 cm of
     *  that), and its clearance over the drawn ground under the tread (negative: into it). */
    window.__rv.hooves = (id) => {
      const r = rider(id), root = r?.built?.root;
      if (!root) return null;
      const roots = rootsOf(r);
      root.updateMatrixWorld(true);
      for (const x of roots) x.updateMatrixWorld(true);
      const verts = hoofVerts(root);
      const hooves = [...verts].map(([name, list]) => {
        const pts = list.map(([m, i]) => m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone());
        const low = Math.min(...pts.map((p) => p.y));
        const tread = pts.filter((p) => p.y <= low + 0.01);
        const every = Math.max(1, Math.floor(tread.length / 10));
        let clear = Infinity, on = null, gy = null;
        for (let k = 0; k < tread.length; k += every) {
          const p = tread[k], g = drawnGround(p.x, -p.z, p.y + 1.0, roots);
          if (!g) continue;
          if (p.y - g.y < clear) { clear = p.y - g.y; on = g.what; gy = g.y; }
        }
        const ce = tread.reduce((s, p) => s + p.x, 0) / tread.length, cn = -tread.reduce((s, p) => s + p.z, 0) / tread.length;
        return { hoof: name, front: /^fore|front/.test(name), e: ce, n: cn, sole_y: low, ground_y: gy, clear_mm: Number.isFinite(clear) ? clear * 1000 : null, on,
          tread: tread.filter((p, k) => k % every === 0).map((p) => [p.x, p.y, p.z]) };
      });
      const g = r.built.gait;
      return { hooves, gait: !g.moving ? 'standing' : g.name ?? null, pose: { e: r.pose.e, n: r.pose.n, bearing: r.pose.bearing, y: r.pose.y }, speed: r.speed };
    };
    /** Is the drawn ground under each hoof in the sun? A ray from it toward the sun light, clear of all but the rider. */
    window.__rv.sunlit = (id) => {
      const r = rider(id), h = window.__rv.hooves(id), L = a.world?.light;
      if (!h || !L) return { lit: 0, why: !L ? 'no sun light (world.light)' : 'rider not built' };
      const dir = L.position.clone().sub(L.target.position).normalize(), roots = rootsOf(r);
      let lit = 0; const by = [];
      for (const x of h.hooves) {
        ray.set(new THREE.Vector3(x.e, (x.ground_y ?? x.sole_y) + 0.03, -x.n), dir); ray.near = 0.05; ray.far = 150;
        const hit = hitsOf(ray).find((q) => !skip(q, roots) && matOf(q)?.side !== THREE.BackSide && !/sky/i.test(`${q.object.name} ${q.object.parent?.name ?? ''}`));
        if (!hit) lit++; else by.push(`${hit.object.name || hit.object.type}@${hit.distance.toFixed(1)}`);
      }
      let casts = 0, meshes = 0; r.built.root.traverse((m) => { if (m.isMesh) { meshes++; if (m.castShadow) casts++; } });
      return { lit, by: by.slice(0, 4), sun: { intensity: +L.intensity.toFixed(3), castShadow: !!L.castShadow, elevation_deg: +(Math.asin(dir.y) * 180 / Math.PI).toFixed(1),
        azimuth_deg: +(((Math.atan2(dir.x, -dir.z) * 180 / Math.PI) + 360) % 360).toFixed(1) }, shadowMap: !!a.renderer.shadowMap.enabled, horse_meshes_cast: `${casts}/${meshes}` };
    };
    /** Draw from camera `c` with a fresh shadow map, and where each hoof pair's tread falls in a 960-wide preview. */
    window.__rv.drawHooves = (c, id) => {
      a.renderer.shadowMap.needsUpdate = true;
      const cam = window.__rv.draw(c), h = window.__rv.hooves(id);
      const pc = a.camera.clone(); pc.fov = c.fov; pc.updateProjectionMatrix(); pc.updateMatrixWorld(true);
      const W = 960, H = Math.round(960 * a.camera.aspect ** -1);
      const box = (front) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const x of h?.hooves ?? []) if (x.front === front) for (const [px, py, pz] of x.tread) {
          const p = new THREE.Vector3(px, py, pz).project(pc);
          if (p.z > 1) continue;
          const sx = (p.x + 1) / 2 * W, sy = (1 - p.y) / 2 * H;
          x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
        }
        if (!Number.isFinite(x0)) return null;
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.max(240, x1 - x0 + 90), hh = Math.max(150, y1 - y0 + 90, w * 0.62);
        const bx0 = Math.max(0, Math.round(cx - w / 2)), by0 = Math.max(0, Math.round(cy - hh * 0.6));
        return [bx0, by0, Math.min(W, Math.round(bx0 + w)), Math.min(H, Math.round(by0 + hh))];
      };
      return { cam, fore: box(true), hind: box(false) };
    };
    /** Diagnosis: hide everything but the rider, his horse and the ground meshes under its hooves (and the lights). */
    window.__rv.isolateHorse = (id, on) => {
      if (!on) { for (const o of window.__rvHidH ?? []) o.visible = true; window.__rvHidH = []; return null; }
      const r = rider(id), h = window.__rv.hooves(id), roots = rootsOf(r), keep = [...roots];
      for (const x of h.hooves) { const g = drawnGround(x.e, x.n, x.sole_y + 1.0, roots); if (g && !keep.includes(g.obj)) keep.push(g.obj); }
      const chain = new Set(); for (const k of keep) for (let x = k; x; x = x.parent) chain.add(x);
      window.__rvHidH = [];
      // (The rider sits inside the horse's tree: nothing within a kept tree is hidden, its bones' siblings included.)
      for (const k of keep) for (let p = k; p.parent; p = p.parent) for (const sib of p.parent.children)
        if (!chain.has(sib) && !under(sib, keep) && sib.visible && !sib.isLight && !sib.isCamera) { sib.visible = false; window.__rvHidH.push(sib); }
      return keep.map((o) => o.name || o.type).slice(0, 8);
    };
  });
}

/** `worst` ({ id, at: [e, n], why }): that rider is put on his round 3 m short of the spot where
 *  tools/test_saddle_hoof_ground.mjs finds its year's worst hoof (Node), and drawn there without waiting for sun. */
async function hoofShots(page, year, hourWords, worst = null) {
  await installHooves(page);
  const now = await page.evaluate(() => window.__chicago4d.riding?.ridersNow?.() ?? null);
  if (!now) throw Error('the scene has no riding layer (api.riding)');
  let pick = worst ? now.find((x) => x.id === worst.id && x.out) : now.find((x) => x.out && x.built) ?? now.find((x) => x.out);
  if (!pick) throw Error(worst ? `${worst.id} is not out at ${hourWords}` : `no rider of ${year} is out at ${hourWords}`);
  const id = pick.id;
  const putAt = (short) => page.evaluate(({ id, at, short }) => {
    const r = window.__rv.rider(id); let best = 0, bd = Infinity;
    for (let d = 0; d < r.route.length; d += 0.25) { const p = r.route.at(d), k = Math.hypot(p.e - at[0], p.n - at[1]); if (k < bd) { bd = k; best = d; } }
    r.distance = ((best - short) % r.route.length + r.route.length) % r.route.length;
    return { distance: r.distance, off_m: bd };
  }, { id, at: worst.at, short });
  if (worst) {
    const put = await putAt(3);
    note(`T-4739 ${year} worst spot: ${id} put at ${put.distance.toFixed(1)} m of his round, 3 m short of (${worst.at}) (route passes ${put.off_m.toFixed(2)} m from it): ${worst.why}`);
    await step(page, 1);
    pick = await page.evaluate((id) => window.__chicago4d.riding.ridersNow().find((x) => x.id === id), id);
  }
  const riderNow = (id) => ({ ...window.__chicago4d.riding.ridersNow().find((x) => x.id === id), seated: !!window.__rv.rider(id)?.built?.rider });
  let pose = pick;
  for (let k = 0; k < 40; k++) {
    const c = around(pose, (pose.bearing + 180) % 360, 10);
    await page.evaluate(({ c, p }) => window.__rv.stand(c.e, c.n, p.e, p.n), { c, p: pose });
    await settle(page, 3);
    pose = await page.evaluate(riderNow, id);
    if (pose?.built && pose.seated) break;
  }
  if (!pose?.built || !pose.seated) throw Error(`rider ${id} was not built near the camera (last ${JSON.stringify(pose)})`);
  if (worst) {
    // Built: put him back 1.5 m short of the spot (the approach took scene time), the visitor 10 m behind.
    await putAt(1.5);
    await step(page, 1);
    pose = await page.evaluate(riderNow, id);
    const c = around(pose, (pose.bearing + 180) % 360, 10);
    await page.evaluate(({ c, p }) => window.__rv.stand(c.e, c.n, p.e, p.n), { c, p: pose });
    await step(page, 1);
  }
  // Follow him (the visitor 4 m behind) until the ground under all four hooves is in the sun.
  let sun = null, seek = 0;
  for (; seek < (worst ? 1 : 40); seek++) {
    sun = await page.evaluate((id) => window.__rv.sunlit(id), id);
    if (sun.lit === 4 || !(sun.sun?.intensity > 0.05)) break;
    pose = await page.evaluate(riderNow, id);
    const c = around(pose, (pose.bearing + 180) % 360, 4);
    await page.evaluate(({ c, p }) => window.__rv.stand(c.e, c.n, p.e, p.n), { c, p: pose });
    await step(page, 10);
  }
  note(`T-4739 ${year} ${id}: sun after ${(seek * 0.5).toFixed(1)} s of following: ${JSON.stringify(sun)}`);
  const sidBase = `${year}-${id.replace(/^rider_/, '').replace(/_\d{4}$/, '')}-hooves${worst ? '-worst' : ''}`;
  const meta = { year, place: worst ? `on the rider's round at the Node test's worst spot (${worst.at}): ${worst.why}` : 'on the rider\'s round (lay_town_riders.mjs), where the hooves first stood in sunlight', person: `${id} (data/transport/riding/saddle_horses.json)`,
    time_of_day: hourWords, light: 'the town\'s sun and sky at that hour', sun };
  const mm = (h) => h.hooves.map((x) => `${x.hoof.replace(/_hoof$/, '')} ${x.clear_mm == null ? 'no ground' : `${x.clear_mm >= 0 ? '+' : ''}${x.clear_mm.toFixed(1)}`}`).join(', ');
  /** One frame from the flat side (`side` 90 the rider's right, -90 his left), `up` m over the highest drawn ground between. */
  const frame = async (file, side, up, o = {}) => {
    const h = await page.evaluate((id) => window.__rv.hooves(id), id);
    if (!h) throw Error(`rider ${id} went out of the riding layer`);
    const mid = { e: h.hooves.reduce((s, x) => s + x.e, 0) / h.hooves.length, n: h.hooves.reduce((s, x) => s + x.n, 0) / h.hooves.length };
    const gs = h.hooves.map((x) => x.ground_y).filter(Number.isFinite), gy = gs.length ? gs.reduce((s, y) => s + y, 0) / gs.length : h.pose.y;
    // The camera where the ground between it and the hooves is level with theirs (not across a kerb
    // onto a raised lawn or walk, or over a crown) and nothing built stands between: the first such of
    // the distances tried, else the lowest. Its height: `up` over its own ground, and high enough that
    // the line of sight to the hooves' ground clears every drawn surface between by 8 mm (water too).
    const tries = [];
    for (const d of o.dist ? [o.dist] : [4.5, 3.5, 2.8, 6]) {
      const cc = around(mid, (h.pose.bearing + side + 360) % 360, d);
      let cy = -Infinity, own = gy;
      for (let k = 0; k <= 8; k++) {
        const f = k / 8 * (d - 0.6) / d, q = { e: cc.e + (mid.e - cc.e) * f, n: cc.n + (mid.n - cc.n) * f };
        const g = await page.evaluate(({ q, top, id }) => window.__rv.drawnGroundAt(q.e, q.n, top, id, true), { q, top: gy + 0.6, id });
        if (!g || !Number.isFinite(g.y)) continue;
        if (k === 0) own = g.y;
        cy = Math.max(cy, (g.y + 0.008 - gy * f) / (1 - f));
      }
      cy = Math.max(cy, own + up, gy + up);
      const w = await page.evaluate(({ c, t }) => window.__rv.hoofBlocked(c, t, 1.2), { c: { ...cc, y: cy }, t: { ...mid, y: gy + 0.15 } }).catch((e) => `raycast failed: ${e.message}`);
      tries.push({ d, c: cc, y: cy, own, why: w });
      if (!w && cy - gy < up + 0.03) break;
    }
    const best = tries.find((t) => !t.why && t.y - gy < up + 0.03) ?? tries.filter((t) => !t.why).sort((p, q) => p.y - q.y)[0] ?? tries[0];
    const { c, why } = best, dist = best.d, line = best.own;
    const y = best.y, aimUp = o.aim ?? 0.45;
    const got = await page.evaluate(({ c, id }) => window.__rv.drawHooves(c, id), { c: { e: c.e, n: c.n, y, le: mid.e, ln: mid.n, ly: gy + aimUp, fov: o.fov ?? 26 }, id });
    const rel = await grab(page, fileFor('riders', file));
    if (o.crops !== false) HQ[rel] = [['-fore-hq', got.fore], ['-hind-hq', got.hind]].filter(([, b]) => b);
    note(`T-4739 ${year} ${file}: clearance mm over the drawn ground ${mm(h)}; gait ${h.gait}; camera ${(y - gy).toFixed(3)} m over the hooves' ground (its own ground ${(line - gy).toFixed(3)}), ${dist} m off${why ? `, view blocked: ${why}` : ''}; on ${[...new Set(h.hooves.map((x) => x.on))].join(' | ')}`);
    return { file: rel, camera: { ...got.cam, distance_m: dist, side_deg: side, up_m: up, own_ground_y: line, hooves_ground_y: gy, blocked: why }, hooves: h.hooves.map(({ tread, ...x }) => x), gait: h.gait, rider_pose: h.pose };
  };
  // Two strips at road level, his right side and then his left, 4 frames 0.3 s apart each (a walk's stride is about 1.1 s).
  for (const [v, side] of worst ? [['right', 90]] : [['right', 90], ['left', -90]]) {
    const frames = [];
    for (let i = 0; i < (worst ? 3 : 4); i++) {
      if (i) await step(page, 6);
      frames.push({ ...(await frame(`${sidBase}-road-${v}-f${String(i).padStart(2, '0')}`, side, 0.015)), scene_time_s: +(i * 0.3).toFixed(2) });
    }
    addShot({ group: 'riders', id: `${sidBase}-road-${v}`, kind: 'strip', frames, frame_interval_s: 0.3, ...meta,
      camera: { note: `his ${v} side (bearing ${side > 0 ? '+' : '-'} 90), 4.5 m off the middle of his four hooves (3.5, 2.8 or 6 m where the ground between rises over theirs or something built stands between), the camera 1.5 cm over its own ground and high enough that its line of sight to the hooves' ground clears every drawn surface between (water included) by 8 mm, aimed 0.45 m over their ground; 26 degree lens; 4 frames 0.3 s apart. A gap under a hoof shows what is beyond through it; a sunk sole is cut by the ground line.` } });
  }
  for (const [v, side] of [['low-right', 90], ['low-left', -90]]) {
    const f = await frame(`${sidBase}-${v}`, side, 0.5, { aim: 0.2, fov: 32, crops: false });
    addShot({ group: 'riders', id: `${sidBase}-${v}`, kind: 'still', ...f, ...meta, camera: { ...f.camera, note: `${v}: 0.5 m over the ground, aimed 0.2 m over the hooves' ground, 32 degree lens: the ground and any shadow about the hooves` } });
  }
  if (worst) return;
  // Diagnosis: only the horse, the rider and the ground under the hooves; the sun's shadow of the horse alone.
  const kept = await page.evaluate((id) => window.__rv.isolateHorse(id, true), id);
  try {
    const f = await frame(`${sidBase}-diag-isolate-road`, 90, 0.015);
    addShot({ group: 'riders', id: `${sidBase}-diag-isolate-road`, kind: 'still', ...f, ...meta, kept,
      camera: { ...f.camera, note: 'diagnosis: all hidden but the rider, the horse and the ground meshes under its hooves; as the right-side road frame' } });
    const g = await frame(`${sidBase}-diag-isolate-above`, 135, 2.6, { aim: 0, fov: 40, dist: 4.5, crops: false });
    addShot({ group: 'riders', id: `${sidBase}-diag-isolate-above`, kind: 'still', ...g, ...meta, kept,
      camera: { ...g.camera, note: 'diagnosis: as isolate-road; from behind his right, 2.6 m up, looking down at the hooves and the horse\'s own shadow' } });
  } finally { await page.evaluate((id) => window.__rv.isolateHorse(id, false), id); }
}

/** The walking person of the town's human layer nearest the walker, the walker taken to 6 m off
 *  them and left there until their body is drawn. */
async function walkerToWalking(page, year, where) {
  const read = () => {
    const s = window.__chicago4d.walker.state, crowd = new Set(window.__chicago4d.crowd?.spacingActors?.() ?? []);
    return window.__rv.figures().filter((x) => !x.indoors && (x.state === 'walking' || (x.path && !x.path.arrived)))
      .map((x) => ({ id: x.id, e: x.e, n: x.n, body: !!x.body, crowd: crowd.has(x), asset: x.instance?.appearance?.asset_id ?? null, name: x.person?.name ?? null, d: Math.hypot(x.e - s.e, x.n - s.n) }))
      .sort((p, q) => p.d - q.d);
  };
  let all = await page.evaluate(read);
  if (!all.length) { await settle(page, 30, () => window.__rv.figures().some((x) => !x.indoors && (x.state === 'walking' || (x.path && !x.path.arrived)))); all = await page.evaluate(read); }
  note(`${year} walking people (nearest ${where} first, ${all.length} in all): ${all.slice(0, 15).map((x) => `${x.id}${x.crowd ? ' (crowd walker)' : ''}:${x.body ? 'drawn' : 'not drawn'}:${x.d.toFixed(0)}m`).join(', ')}; crowd census ${JSON.stringify(await page.evaluate(() => { const c = window.__chicago4d.crowd?.census?.(); return c ? { walkersNow: c.walkersNow, bodiesReady: c.bodiesReady, tier: c.tier } : null; }))}`);
  for (const w of all.slice(0, 6)) {
    await page.evaluate((w) => window.__rv.stand(w.e + 6, w.n, w.e, w.n), w);
    const r = await settle(page, 30, (id) => !!window.__rv.at(id)?.body && !!window.__rv.at(id)?.head, w.id);
    if (r.v) return { ...w, state: 'walking' };
  }
  // Nobody walking here now: the nearest drawn person outdoors is sent along the street with the
  // app's own HumanActor.walkPath (shots.json says so).
  const sent = await page.evaluate(() => {
    const s = window.__chicago4d.walker.state;
    const x = window.__rv.figures().filter((x) => !x.indoors && x.body && x.root?.visible !== false && Math.hypot(x.e - s.e, x.n - s.n) < 80)
      .sort((p, q) => Math.hypot(p.e - s.e, p.n - s.n) - Math.hypot(q.e - s.e, q.n - s.n))[0];
    if (!x) return null;
    x.walkPath([{ e: x.e, n: x.n }, { e: x.e + 18, n: x.n }], {});
    return { id: x.id, e: x.e, n: x.n, asset: x.instance?.appearance?.asset_id ?? null, name: x.person?.name ?? null, sent: true };
  });
  if (sent) { note(`${year}: nobody walking; ${sent.id} sent 18 m east with walkPath for the strip`); await step(page, 10); return { ...sent, state: 'walking' }; }
  throw Error(`no walking person of ${year} could be drawn near the camera (${all.length} walking in the layer)`);
}


/** H37 (round 12): a fixed camera watching a place: `n` frames, `stepN` app frames (0.05 s) apart. */
async function watchStrip(page, group, id, c, look, o, meta) {
  const frames = [];
  for (let i = 0; i < o.n; i++) {
    if (i) await step(page, o.stepN);
    const g = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), c);
    const gl = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), look);
    const cam = await draw(page, { e: c.e, n: c.n, y: g + (o.eye ?? 1.62), le: look.e, ln: look.n, ly: gl + (o.aim ?? 1.0), fov: o.fov ?? 50 });
    await whoNear(page, `${id} f${String(i).padStart(2, '0')}`, o.r ?? 12);
    frames.push({ file: await grab(page, fileFor(group, `${id}-f${String(i).padStart(2, '0')}`)), scene_time_s: +(i * o.stepN * 0.05).toFixed(2), camera: cam });
  }
  addShot({ group, id, kind: 'strip', frames, frame_interval_s: +(o.stepN * 0.05).toFixed(2), ...meta });
}

async function leg1835() {
  const page = await bootTown(1835, '1835-07-01', '10:00');
  try {
    await attempt('feet', 'plank-walk-1835', async () => {
      // Lake Street at the Green Tree: the town's plank walks are along its business street.
      let pick = null, where = null;
      const why = [];
      for (const anchor of ['green_tree', 'lake_market', 'sauganash', 'south_water']) {
        await page.evaluate((id) => window.__chicago4d.goTo(id), anchor);
        await settle(page, 20);
        note(`1835 at ${anchor}: ${JSON.stringify(await page.evaluate(() => { const f = window.__rv.figures(); const s = window.__chicago4d.walker.state;
          return { figures: f.length, drawn: f.filter((x) => x.body).length, outdoorsDrawnWithin60m: f.filter((x) => x.body && !x.indoors && Math.hypot(x.e - s.e, x.n - s.n) < 60).length,
            records: window.__chicago4d.humans?.records?.length ?? null, states: [...new Set(f.slice(0, 200).map((x) => x.state))] }; }))}`);
        try { pick = await walkerToWalking(page, 1835, anchor); where = anchor; break; } catch (e) { why.push(`${anchor}: ${e.message}`); }
      }
      if (!pick) throw Error(why.join(' | '));
      await followStrip(page, 'feet', 'plank-walk-1835', pick.id, { frames: 8, step: 5, bearing: 90, dist: 2.1, eye: 0.32, aim: 0.12, lead: 0.35, fov: 48,
        note: 'from his right side, 2.1 m off, the camera 0.32 m above the ground, aimed 0.12 m above the ground at his feet, 0.35 m ahead of his centre; 48 degree lens; 8 frames 0.25 s apart (5 app frames of 0.05 s)' },
      { year: 1835, place: `near the scene anchor ${where} (Lake Street at the Green Tree was tried first), where the person was walking;`, place_note: ' the surface under the feet is whatever the town has there (see the picture)',
        person: `${pick.id} (${pick.asset}${pick.name ? `, ${pick.name}` : ''})`, time_of_day: '1835-07-01 10:00 (sun clock)', light: 'the town\'s sun and sky',
        substitution: pick.sent ? 'nobody was walking there at 10:00, so the nearest person drawn outdoors was sent 18 m east (HumanActor.walkPath) for this strip' : null });
    });
    await attempt('riders', 'rider-1835', () => riderShots(page, 1835, 'on a rider\'s round about the 1835 town (lay_town_riders.mjs)', '1835-07-01 10:00 (sun clock)'));
    // ---- groups (H37, round 12): an 1835 doorstep at noon: a household of 24 (labourers, wives and
    // children) out at one door on Washington Street, the men talking, the children at play -------
    await attempt('groups', 'doorstep-noon-1835', async () => {
      await setSun(page, '1835-07-01', '12:20');
      const door = { e: -167.07, n: -408.0 };
      const cam = { e: door.e + 9.5, n: door.n - 3.0 };
      await page.evaluate(({ c, d }) => window.__rv.stand(c.e, c.n, d.e, d.n), { c: cam, d: door });
      await settle(page, 40);
      note(`1835 doorstep people: ${JSON.stringify(await page.evaluate(({ e, n }) => window.__rv.near(e, n, 14).map((x) => `${x.id}:${x.state}:${x.d.toFixed(1)}`), door))}`);
      await watchStrip(page, 'groups', 'doorstep-noon-1835', cam, door, { n: 10, stepN: 20, fov: 55, aim: 1.0, r: 14 },
        { year: 1835, place: 'Washington Street, the door of the house at the Washington and Clinton block (recon_1835_blk_washington_clinton_h2_01: 24 people, labourers, their wives and children)',
          person: 'the household out at its door: men at a pipe after dinner, wives talking, children playing near home',
          camera: { note: 'standing 9.5 m east and 3 m south of the door at eye height (1.62 m), aimed 1 m above the ground at the door; 55 degree lens; 10 frames 1 s apart' },
          time_of_day: '1835-07-01 12:20 (sun clock)', light: 'the town\'s sun and sky' });
    });
    await attempt('riders', 'rider-hooves-1835', () => hoofShots(page, 1835, '1835-07-01 10:00 (sun clock)'));
    // The Node test's 1835 worst spots (dev 1962d787d1, --report): a planted hoof 37.5 mm clear, and a hoof 31.3 mm in.
    await attempt('riders', 'rider-hooves-1835-worst-planted', () => hoofShots(page, 1835, '1835-07-01 10:00 (sun clock)',
      { id: 'rider_engage_1835', at: [-164.3, -138.9], why: 'Node: a planted hoof 37.5 mm clear at a walk (the worst of 1835)' }));
    await attempt('riders', 'rider-hooves-1835-worst-sink', () => hoofShots(page, 1835, '1835-07-01 10:00 (sun clock)',
      { id: 'rider_trader_1835', at: [571.5, -122.6], why: 'Node: a hoof 31.3 mm into the ground at a walk (the worst of 1835)' }));
  } finally { await page.close(); }
}

async function leg1871() {
  const page = await bootTown(1871, '1871-10-01', '15:30');
  try {
    await attempt('groups', 'state-street-sunday-1871', async () => {
      await page.evaluate(() => window.__chicago4d.goTo('sunday_state_street'));
      await settle(page, 45);
      const view = await page.evaluate(() => { const s = window.__chicago4d.walker.state; return { e: s.e, n: s.n, ground: window.__rv.ground(s.e, s.n), crowd: window.__chicago4d.crowd?.census?.() ?? null }; });
      note(`1871 crowd census at State and Madison after 20 s: ${JSON.stringify(view.crowd)?.slice(0, 400)}`);
      const frames = [];
      const look = around(view, 4, 40);
      for (let i = 0; i < 8; i++) {
        if (i) await step(page, 10);
        const cam = await draw(page, { e: view.e, n: view.n, y: view.ground + 1.62, le: look.e, ln: look.n, ly: view.ground + 1.1, fov: 55 });
        await whoNear(page, `1871 State Street f${String(i).padStart(2, '0')}`);
        frames.push({ file: await grab(page, fileFor('groups', `state-street-sunday-1871-f${String(i).padStart(2, '0')}`)), scene_time_s: +(i * 0.5).toFixed(2), camera: cam });
      }
      addShot({ group: 'groups', id: 'state-street-sunday-1871', kind: 'strip', frames, frame_interval_s: 0.5, year: 1871,
        place: 'State Street at Madison, looking north (scene anchor sunday_state_street)', person: 'the street\'s passers-by (crowd.js, town-crowd-1871.js) and the town\'s own people',
        camera: { note: 'standing at the anchor at eye height (1.62 m), looking north along State Street (bearing 4); 55 degree lens; 8 frames 0.5 s apart' },
        time_of_day: 'Sunday 1871-10-01 15:30 (sun clock)', light: 'the town\'s sun and sky' });
      // And a nearer look at the walk: the nearest walking party member, from the side.
      const near = await page.evaluate(() => { const s = window.__chicago4d.walker.state; return window.__rv.near(s.e, s.n, 60).filter((x) => x.state === 'walking'); });
      const back = around(view, 184, 40);
      const cam2 = await draw(page, { e: view.e, n: view.n, y: view.ground + 1.62, le: back.e, ln: back.n, ly: view.ground + 1.1, fov: 55 });
      await whoNear(page, '1871 State Street south', 25, true);
      addShot({ group: 'groups', id: 'state-street-sunday-1871-south', kind: 'still', file: await grab(page, fileFor('groups', 'state-street-sunday-1871-south')), year: 1871,
        place: 'State Street at Madison, looking south', person: 'the street\'s passers-by', walking_people_built_within_60m: near.length,
        camera: { ...cam2, note: 'the same spot, turned to look south (bearing 184), after the strip' }, time_of_day: 'Sunday 1871-10-01 15:34 (sun clock)', light: 'the town\'s sun and sky' });
    });
  } finally { await page.close(); }
}

async function leg1904() {
  const page = await bootTown(1904, '1904-06-15', '15:00');
  try {
    // ---- riders: the afternoon coachman's round, and the Glessner brougham's passenger -------------
    await attempt('riders', 'rider-1904', () => riderShots(page, 1904, 'on the afternoon coachman\'s round south of Prairie Avenue (lay_town_riders.mjs)', '1904-06-15 15:00 (sun clock)'));
    await attempt('riders', 'glessner-brougham-passenger', async () => {
      await page.evaluate(() => window.__rv.stand(1393.5, -3232, 1399, -3215));
      // The brougham is on call (it waits at its stand as a parked carriage until a person card
      // summons it): summon it as town-transport-scene.js does, and wait for its team to build.
      const summoned = await page.evaluate(() => {
        const tt = window.__chicago4d.townTransport;
        if (!tt?.summon) return 'no townTransport.summon';
        window.__rvSummon = { done: false, error: null };
        tt.summon('prairie_driven_brougham_glessner_1904').then((a) => { window.__rvSummon.done = !!a; }, (e) => { window.__rvSummon.error = String(e?.message ?? e); });
        return 'asked';
      });
      await settle(page, 120, () => !!window.__chicago4d.townTransport?.actorById?.('prairie_driven_brougham_glessner_1904') || !!window.__rvSummon?.error);
      note(`Glessner brougham summon: ${summoned}; ${JSON.stringify(await page.evaluate(() => ({ s: window.__rvSummon, st: window.__chicago4d.townTransport?.stageState?.('prairie_driven_brougham_glessner_1904') })))}`);
      let got = null;
      for (let k = 0; k < 10 && !got?.head; k++) {
        await settle(page, 2);
        got = await page.evaluate(() => {
          const tt = window.__chicago4d.townTransport;
          const act = tt?.actorById?.('prairie_driven_brougham_glessner_1904');
          if (!act) return { built: false };
          const keys = Object.keys(act).slice(0, 40);
          const asm = [act, act.assembly, act.built, act.driven, act.vehicle].find((x) => x?.passengers?.length) ?? null;
          const P = asm?.passengers?.[0] ?? null;
          let head = P ? window.__rv.head(P.root ?? P.actor?.root) : null;
          const heads = [];
          (act.root ?? asm?.root ?? tt.group)?.traverse?.((o) => { if (o.isBone && o.name === 'head') { const v = o.getWorldPosition(new o.position.constructor()); heads.push({ e: v.x, n: -v.z, y: v.y }); } });
          const at = act.at ?? null, yaw = act.snapshot?.().yaw_rad ?? null;
          if (!head && at) {
            // Fallback: of the heads on this team within 4 m of it, the one below the box (the cab seat).
            const mine = heads.filter((h) => Math.hypot(h.e - at[0], h.n - at[1]) < 4).sort((a, b) => a.y - b.y);
            if (mine.length >= 2) head = mine[0];
          }
          return { built: true, keys, passengers: asm?.passengers?.length ?? 0, head, heads: heads.slice(0, 8), at, yaw };
        });
      }
      note(`Glessner brougham: ${JSON.stringify(got)?.slice(0, 700)}`);
      if (!got?.head) throw Error(`the Glessner brougham's passenger was not found (${JSON.stringify(got)?.slice(0, 300)})`);
      const yawDeg = got.yaw != null ? ((Math.atan2(Math.sin(got.yaw), -Math.cos(got.yaw)) * 180 / Math.PI) + 360) % 360 : 180;   // the team's compass heading (town-transport.js)
      for (const [v, off] of [['kerbside', -90], ['streetside', 90]]) {
        const c = around(got.head, (yawDeg + off + 360) % 360, 2.3);
        await page.evaluate(({ c, h }) => window.__rv.stand(c.e, c.n, h.e, h.n), { c, h: got.head });
        await step(page, 2);
        const g = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), c);
        const cam = await draw(page, { e: c.e, n: c.n, y: got.head.y, le: got.head.e, ln: got.head.n, ly: got.head.y - 0.2, fov: 40 });
        const sid = `glessner-brougham-passenger-${v}`;
        addShot({ group: 'riders', id: sid, kind: 'still', file: await grab(page, fileFor('riders', sid)), year: 1904,
          place: 'Prairie Avenue by the Glessner house, the brougham summoned from its stand (row prairie_driven_brougham_glessner_1904)',
          person: 'Mr. Glessner (hi_glessner_john_j_1904) seated in the brougham\'s cab, Charles Nelson on the box', passenger_head: got.head, team_heading_deg: yawDeg,
          camera: { ...cam, distance_m: 3.2, note: `${v} of the carriage, 2.3 m from the passenger's head bone, the camera level with his head (as if standing on the step), aimed 0.2 m under it; 40 degree lens` },
          time_of_day: '1904-06-15 15:00 (sun clock)', light: 'the town\'s sun and sky' });
      }
      // H26 round 12 diagnosis (added by the h26 worker): which surface each pixel of those two
      // frames is. The same two cameras, with the coach's own materials swapped for flat colours
      // (`flat`), for its drawn shading normals (`normals`), and as drawn but with its glass hidden
      // (`noglass`); then a camera inside the cab, at the front glass, on the passenger's hip and seat.
      const info = await page.evaluate(async (h) => {
        const a = window.__chicago4d, THREE = window.__rvTHREE ??= await import('three');
        const doors = [], bodies = [];
        a.scene3d.traverse((o) => {
          if (o.name === 'cab_door_right' && o.parent) { const p = o.parent.getWorldPosition(new THREE.Vector3()); doors.push({ o, d: Math.hypot(p.x - h.e, -p.z - h.n) }); }
          if (o.isMesh && o.name === 'surface_vehicle_body_0') { const p = o.getWorldPosition(new THREE.Vector3()); bodies.push(+Math.hypot(p.x - h.e, -p.z - h.n).toFixed(1)); }
        });
        doors.sort((x, y) => x.d - y.d);
        let root = doors.length && doors[0].d < 6 ? doors[0].o.parent : null, fallback = null;
        if (!root) {
          let best = null;
          a.scene3d.traverse((o) => { if (o.isMesh && /^surface_vehicle_body/.test(o.name)) { const p = o.getWorldPosition(new THREE.Vector3()); const d = Math.hypot(p.x - h.e, -p.z - h.n); if (!best || d < best.d) best = { o, d }; } });
          if (!best) return { error: 'no coach body near the passenger', doors: doors.map((x) => x.d), bodies };
          let r = best.o; while (r.parent && /^(vehicle|surface)/.test(r.parent.name)) r = r.parent;
          root = r.parent ?? r; fallback = { nearest: best.o.name, d: best.d, chain: (() => { const c = []; for (let x = best.o; x && c.length < 8; x = x.parent) c.push(x.name || x.type); return c; })() };
        }
        const door = root.getObjectByName('cab_door_right');
        window.__rvCoach = root;
        const meshes = []; root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
        const mats = meshes.map((o) => ({ n: o.name, m: [].concat(o.material).map((m) => `${m.name}|${m.type}|side${m.side}|t${m.transparent ? 1 : 0}|o${m.opacity}|cc${m.clearcoat ?? '-'}|r${m.roughness?.toFixed?.(2)}|vis${m.visible}`) }));
        root.updateMatrixWorld(true);
        const toW = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(root.matrixWorld); return { e: v.x, n: -v.z, y: v.y }; };
        return { fallback, doors: doors.map((x) => +x.d.toFixed(1)), bodies, root: root.name || root.type, rootKids: root.children.map((c) => c.name).slice(0, 20), door: door ? { rot_y_deg: door.rotation.y * 180 / Math.PI } : null,
          mats, eye: toW(-0.25, 1.5, 0.38), seat: toW(0.2, 1.15, -0.85), hip: toW(0.2, 1.2, -0.80) };
      }, got.head);
      note(`H26 diag: ${JSON.stringify(info).slice(0, 6000)}`);
      if (!info.error) {
        const paint = (mode) => page.evaluate(async (mode) => {
          const THREE = window.__rvTHREE, root = window.__rvCoach;
          const orig = window.__rvOrig ??= new Map();
          root.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh) return; if (!orig.has(o)) orig.set(o, { m: o.material, v: o.visible }); });
          for (const [o, s] of orig) { o.material = s.m; o.visible = s.v; }
          if (mode === 'restore') return 'restored';
          const flat = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
          const nm = new THREE.MeshNormalMaterial();
          for (const [o, s] of orig) {
            const list = [].concat(s.m), door = /:door/.test(o.name);
            if (mode === 'noglass') { if (list.some((m) => /glass/.test(m.name))) o.visible = false; continue; }
            const pick = (m, i) => {
              if (/glass/.test(m.name)) return mode === 'normals' ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false })
                : new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.15, depthWrite: false });
              if (mode === 'normals') { const n = nm.clone(); n.side = m.side; return n; }
              let c;
              if (/lining/.test(m.name)) c = i === 0 ? (door ? [1, .55, .55] : [1, 0, 0]) : (door ? [.55, 1, .55] : [0, 1, 0]);
              else if (/lacquer/.test(m.name)) c = door ? [.5, .6, 1] : [0, 0, 1];
              else if (/trim/.test(m.name)) c = [1, 1, 0];
              else if (/timber/.test(m.name)) c = [1, 0, 1];
              else if (/leather|upholstery/.test(m.name)) c = [1, .5, 0];
              else c = [.5, .5, .5];
              const f = flat(...c); f.side = m.side; return f;
            };
            o.material = Array.isArray(s.m) ? s.m.map(pick) : pick(s.m, 0);
          }
          return mode;
        }, mode);
        for (const mode of ['flat', 'normals', 'noglass']) {
          await paint(mode);
          for (const [v, off] of [['kerbside', -90], ['streetside', 90]]) {
            const c = around(got.head, (yawDeg + off + 360) % 360, 2.3);
            const cam = await draw(page, { e: c.e, n: c.n, y: got.head.y, le: got.head.e, ln: got.head.n, ly: got.head.y - 0.2, fov: 40 });
            const sid = `glessner-brougham-diag-${mode}-${v}`;
            addShot({ group: 'riders', id: sid, kind: 'still', file: await grab(page, fileFor('riders', sid)), year: 1904,
              place: 'as glessner-brougham-passenger-' + v, person: 'Mr. Glessner in the brougham', camera: { ...cam, note: `diagnosis: the coach drawn ${mode}` },
              time_of_day: '1904-06-15 15:00 (sun clock)', light: mode === 'noglass' ? 'the town\'s sun and sky' : 'unlit' });
          }
        }
        await paint('restore');
        // What lies under the waist line's pixels, whatever it belongs to: every hit of the town's
        // scene along the pixel's line of sight, the HTML elements there, and the frame drawn with
        // one plain material over everything (scene.overrideMaterial) and with only the coach shown.
        for (const [v, off, rows, cols] of [['kerbside', -90, [636, 646], [167, 583, 1000]], ['streetside', 90, [702, 714], [583, 750, 917]]]) {
          const c = around(got.head, (yawDeg + off + 360) % 360, 2.3);
          const probe = await page.evaluate(async ({ c, h, rows, cols, W, H }) => {
            const a = window.__chicago4d, THREE = window.__rvTHREE, root = window.__rvCoach;
            const cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 200);
            cam.position.set(c.e, h.y, -c.n); cam.up.set(0, 1, 0); cam.lookAt(h.e, h.y - 0.2, -h.n); cam.updateMatrixWorld(true);
            const ray = new THREE.Raycaster();
            const shown = (o) => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
            const inRoot = (o) => { for (let x = o; x; x = x.parent) if (x === root) return true; return false; };
            const out = [];
            for (const px of cols) for (let py = rows[0]; py <= rows[1]; py++) {
              ray.setFromCamera(new THREE.Vector2((px + 0.5) / W * 2 - 1, 1 - (py + 0.5) / H * 2), cam); ray.far = 60;
              const hits = ray.intersectObject(a.scene3d, true).filter((x) => shown(x.object)).slice(0, 4);
              out.push(`${px},${py}: ` + hits.map((x) => { const m = [].concat(x.object.material)[x.face?.materialIndex ?? 0] ?? [].concat(x.object.material)[0];
                return `${x.object.type}:${x.object.name || '-'}${inRoot(x.object) ? '' : '(NOT coach)'}[${m?.name ?? '-'}|${m?.type}|t${m?.transparent ? 1 : 0}] d${x.distance.toFixed(3)} y${x.point.y.toFixed(3)}`; }).join(' || '));
            }
            const els = [];
            for (const px of cols) { const r = document.elementsFromPoint(px, rows[0] + 5); els.push(`${px}: ${r.slice(0, 5).map((e) => `${e.tagName}#${e.id}.${String(e.className).slice(0, 30)}`).join(' > ')}`); }
            return { out, els };
          }, { c, h: got.head, rows, cols, W, H });
          note(`H26 probe ${v}: ${JSON.stringify(probe).slice(0, 7000)}`);
        }
        for (const mode of ['override', 'isolate']) {
          await page.evaluate(async (mode) => {
            const a = window.__chicago4d, THREE = window.__rvTHREE, root = window.__rvCoach;
            if (mode === 'override') { a.scene3d.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 }); return; }
            window.__rvHid = [];
            const keep = new Set(); for (let x = root; x; x = x.parent) keep.add(x);
            for (let p = root; p.parent; p = p.parent) for (const sib of p.parent.children) if (!keep.has(sib) && sib.visible && !sib.isLight && !sib.isCamera) { sib.visible = false; window.__rvHid.push(sib); }
          }, mode);
          for (const [v, off] of [['kerbside', -90], ['streetside', 90]]) {
            const c = around(got.head, (yawDeg + off + 360) % 360, 2.3);
            const cam = await draw(page, { e: c.e, n: c.n, y: got.head.y, le: got.head.e, ln: got.head.n, ly: got.head.y - 0.2, fov: 40 });
            const sid = `glessner-brougham-diag-${mode}-${v}`;
            addShot({ group: 'riders', id: sid, kind: 'still', file: await grab(page, fileFor('riders', sid)), year: 1904,
              place: 'as glessner-brougham-passenger-' + v, person: 'Mr. Glessner in the brougham', camera: { ...cam, note: `diagnosis: ${mode}` },
              time_of_day: '1904-06-15 15:00 (sun clock)', light: mode });
          }
          await page.evaluate((mode) => { const a = window.__chicago4d; if (mode === 'override') a.scene3d.overrideMaterial = null; else for (const o of window.__rvHid ?? []) o.visible = true; }, mode);
        }
        for (const mode of ['asdrawn', 'flat']) {
          await paint(mode === 'asdrawn' ? 'restore' : 'flat');
          const cam = await draw(page, { e: info.eye.e, n: info.eye.n, y: info.eye.y, le: info.hip.e, ln: info.hip.n, ly: info.hip.y, fov: 60 });
          const sid = `glessner-brougham-cab-hip-${mode}`;
          addShot({ group: 'riders', id: sid, kind: 'still', file: await grab(page, fileFor('riders', sid)), year: 1904,
            place: 'inside the brougham cab, at the front glass on the door side', person: 'Mr. Glessner seated', camera: { ...cam, note: `diagnosis: from inside the cab toward his hip and the seat, coach ${mode}` },
            time_of_day: '1904-06-15 15:00 (sun clock)', light: mode });
        }
        await paint('restore');
      }
    });

    // ---- doorways (H36) and feet on steps (H28, H30): someone going in at a Prairie Avenue door -----
    await attempt('doorways', 'prairie-door-1904', async () => {
      await setSun(page, '1904-06-15', '15:30');
      await page.evaluate(() => window.__chicago4d.goTo('kimball_house'));
      await settle(page, 25);
      // Everyone the 1904 days hold who is outdoors now, nearest Prairie Avenue first: someone a
      // few metres to a minute's walk from their own front door (not a back or service door).
      const finder = () => {
        const a = window.__chicago4d, D = a.days;
        if (!D) return { error: 'no human-days (api.days)' };
        const P = { e: 1398, n: -3230 };
        const out = (D.people ?? []).filter((p) => p.actor && !p.actor.disposed && !p.actor.indoors)
          .map((p) => ({ p, d: Math.hypot(p.actor.e - P.e, p.actor.n - P.n) })).sort((x, y) => x.d - y.d).slice(0, 40);
        const tried = [];
        for (const { p, d: dP } of out) {
          const x = p.actor, person = p.entry?.person ?? x.personId;
          if (!person) continue;
          const door = D.doorFor(person, { e: x.e, n: x.n });
          const d = door?.step ? Math.hypot(door.step.e - x.e, door.step.n - x.n) : null;
          tried.push(`${x.id}@${dP.toFixed(0)}m:${door ? `${door.id}@${d?.toFixed(0)}m` : 'no door'}`);
          if (!door?.step || /back|service|rear|kitchen|area|basement/i.test(door.id ?? '') || d < 3 || d > 70) continue;
          const asked = D.request(person, null, { inside: 'home' });
          if (!asked?.ok) { tried.push(`  refused: ${asked?.why}`); continue; }
          return { x: { id: x.id, person, name: x.person?.name ?? null, asset: x.instance?.appearance?.asset_id ?? null, e: x.e, n: x.n }, person,
            door: { id: door.id, step: { e: door.step.e, n: door.step.n }, leaf: door.leaf ? { e: door.leaf.e, n: door.leaf.n } : null, outward_deg: door.outward_deg }, asked: { ok: !!asked.ok }, tried };
        }
        return { error: 'nobody outdoors in 1904 could be sent in at a front door', tried };
      };
      let pick = await page.evaluate(finder);
      if (pick.error) { await settle(page, 20); pick = await page.evaluate(finder); }
      note(`1904 doorway pick: ${JSON.stringify(pick)?.slice(0, 900)}`);
      if (pick.error) throw Error(`${pick.error}: ${JSON.stringify(pick.tried ?? pick.near ?? '').slice(0, 300)}`);
      const door = pick.door, out = door.outward_deg ?? 0;
      // A camera on the walk, out from the door and off to one side, sees the steps and the doorway.
      const cDoor = around(around(door.step, out, 6.5), (out + 90) % 360, 3.2);
      await settle(page, 2);
      const cFeet = around(around(door.step, out, 1.6), (out - 90 + 360) % 360, 2.4);
      // The visitor stands well off (16 m out along the walk): people turn to a visitor close by,
      // and the cameras do not need the visitor where they are.
      const away = around(door.step, out, 16);
      await page.evaluate(({ c, s }) => window.__rv.stand(c.e, c.n, s.e, s.n), { c: away, s: door.step });
      // Wait for them to come within 7 m of the door's step.
      let at = null, waited = 0;
      for (; waited < 900; waited += 10) {
        await step(page, 10);
        at = await page.evaluate((id) => window.__rv.at(id), pick.x.id);
        if (!at || at.indoors || Math.hypot(at.e - door.step.e, at.n - door.step.n) < 7) break;
      }
      if (!at) throw Error(`${pick.x.id} left the human layer on the way to the door`);
      const frames = [], feet = [];
      const gStep = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), door.step);
      const leaf = door.leaf ?? door.step;
      for (let i = 0; i < 10; i++) {
        if (i) await step(page, 30);
        const now = await page.evaluate((id) => window.__rv.at(id), pick.x.id);
        const gd = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), cDoor);
        const cam = await draw(page, { e: cDoor.e, n: cDoor.n, y: gd + 1.62, le: (door.step.e + leaf.e) / 2, ln: (door.step.n + leaf.n) / 2, ly: gStep + 1.0, fov: 50 });
        frames.push({ file: await grab(page, fileFor('doorways', `prairie-door-1904-f${String(i).padStart(2, '0')}`)), scene_time_s: +((waited + i * 30) * 0.05).toFixed(2), camera: cam, person_state: now });
        if (groups.includes('feet')) {
          const gf = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), cFeet);
          const tgt = { e: (door.step.e + leaf.e) / 2, n: (door.step.n + leaf.n) / 2 };
          const camF = await draw(page, { e: cFeet.e, n: cFeet.n, y: gf + 0.35, le: tgt.e, ln: tgt.n, ly: gStep + 0.4, fov: 60 });
          feet.push({ file: await grab(page, fileFor('feet', `steps-1904-f${String(i).padStart(2, '0')}`)), scene_time_s: +((waited + i * 30) * 0.05).toFixed(2), camera: camF, person_state: now });
        }
      }
      const meta = { year: 1904, place: `a front door near the W. W. Kimball house on Prairie Avenue (door ${door.id}, its step at ${door.step.e.toFixed(1)}, ${door.step.n.toFixed(1)}, facing ${out} degrees)`,
        person: `${pick.x.id} (${pick.x.asset}${pick.x.name ? `, ${pick.x.name}` : ''}), sent home with api.days.request(person, null, { inside: 'home' }) as a person card's "go inside" does`,
        time_of_day: '1904-06-15 15:30 (sun clock)', light: 'the town\'s sun and sky' };
      addShot({ group: 'doorways', id: 'prairie-door-1904', kind: 'strip', frames, frame_interval_s: 1.5, ...meta,
        camera: { note: 'on the walk 6.5 m out from the door\'s step and 3.2 m to one side, eye height, aimed 1 m above the step at the doorway; 50 degree lens; 10 frames 1.5 s apart, from when the person came within 7 m of the step; the visitor (walker) stood 16 m out along the walk' } });
      if (feet.length) addShot({ group: 'feet', id: 'steps-1904', kind: 'strip', frames: feet, frame_interval_s: 1.5, ...meta,
        camera: { note: 'a second, low camera at the same moments: 1.6 m out from the foot of the steps and 2.4 m to the other side, 0.35 m above the ground, aimed up the steps (midway from their foot to the door leaf, 0.4 m above the foot); 60 degree lens' } });
    });

    // ---- encounter (H45): walking up to John Glessner on the Prairie Avenue walk -------------------
    await attempt('encounter', 'prairie-encounter-1904', async () => {
      await setSun(page, '1904-06-15', '19:10');
      await page.evaluate(() => window.__chicago4d.goTo('glessner_tour_door'));
      await settle(page, 25);
      const who = await page.evaluate(() => {
        const s = window.__chicago4d.walker.state;
        const near = window.__rv.near(s.e, s.n, 70);
        const john = near.find((x) => x.person === 'glessner_john_j' || x.id === 'hi_glessner_john_j_1904');
        return { john, other: near.find((x) => x.state !== 'walking') ?? near[0] ?? null, near: near.slice(0, 20).map((x) => `${x.id}:${x.person}:${x.state}:${x.d.toFixed(0)}`) };
      });
      note(`1904 encounter candidates at 19:10: ${who.near.join(', ')}`);
      const subject = who.john ?? who.other;
      if (!subject) throw Error('nobody outdoors near the Glessner front door at 19:10');
      const at0 = await page.evaluate((id) => window.__rv.at(id), subject.id);
      // Start across Prairie Avenue (to the east) and walk up to conversation distance.
      const START = 16, END = 1.8, N = 10, frames = [];
      // From across the avenue (east) where the 16 m line to the person is clear, else the clearest other side.
      const ap = at0?.head ? await clearBearing(page, at0.head, [90, 70, 110, 45, 135, 0, 180, 270, 225, 315], START, 1.62) : { bearing: 90, tried: [] };
      note(`encounter approach bearing ${ap.bearing}${ap.blocked ? ' (every bearing blocked)' : ''}; tried ${ap.tried.join('; ')}`);
      for (let i = 0; i < N; i++) {
        if (i) await step(page, 12);
        const now = await page.evaluate((id) => window.__rv.at(id), subject.id);
        if (!now?.head) throw Error(`${subject.id} lost at frame ${i}`);
        const d = START - (START - END) * (i / (N - 1));
        const c = around(now.head, ap.bearing, d);
        await page.evaluate(({ c, h }) => window.__rv.stand(c.e, c.n, h.e, h.n), { c, h: now.head });
        await step(page, 1);
        const g = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), c);
        const cam = await draw(page, { e: c.e, n: c.n, y: g + 1.62, le: now.head.e, ln: now.head.n, ly: now.head.y - (d < 4 ? 0.2 : 0.6), fov: d < 4 ? 40 : 55 });
        frames.push({ file: await grab(page, fileFor('encounter', `prairie-encounter-1904-f${String(i).padStart(2, '0')}`)), scene_time_s: +(i * 0.65).toFixed(2), distance_m: +d.toFixed(2), camera: cam, person_state: now });
      }
      addShot({ group: 'encounter', id: 'prairie-encounter-1904', kind: 'strip', frames, frame_interval_s: 0.65, year: 1904,
        place: 'Prairie Avenue before the Glessner house (scene anchor glessner_tour_door); approach_bearing_deg says from which side the visitor came',
        person: who.john ? 'John J. Glessner (hi_glessner_john_j_1904), out on his evening walk (his record: 19:00-20:00 "talk with the household on the evening walk")' : `${subject.id} (${subject.asset})`,
        substitution: who.john ? null : `John J. Glessner was not drawn outdoors near his door at 19:10, so the nearest person outdoors there (${subject.id}) is the one walked up to`,
        start_state: at0, approach_bearing_deg: ap.bearing, approach_checks: ap.tried, camera: { note: `the visitor (walker) and the camera walk from ${START} m (bearing ${ap.bearing} from the person, 90 = east) to ${END} m in ${N} frames, 0.65 s of scene time apart, at eye height, aimed at the head (a 55 degree lens, 40 inside 4 m)` },
        time_of_day: '1904-06-15 19:10 (sun clock), a June evening', light: 'the town\'s sun and sky' });
    });
    // ---- groups (H37, round 12): a household walking: Mr. and Mrs. Stanley Field out on their
    // afternoon walks before 1808 Prairie Avenue -----------------------------------------------------
    await attempt('groups', 'household-walk-1904', async () => {
      await setSun(page, '1904-06-15', '16:20');
      await page.evaluate(() => window.__rv.stand(1399, -3245.5, 1390, -3245.5));
      await settle(page, 40, () => window.__rv.figures().filter((x) => /field_(mrs_)?stanley/.test(`${x.personId ?? ''} ${x.id}`) && x.body && !x.indoors).length >= 2);
      const who = await page.evaluate(() => window.__rv.figures().filter((x) => /field_(mrs_)?stanley/.test(`${x.personId ?? ''} ${x.id}`) && !x.indoors)
        .map((x) => ({ id: x.id, e: x.e, n: x.n, body: !!x.body, state: x.state ?? null })));
      note(`1904 the Fields: ${JSON.stringify(who)}`);
      const mid = who.length ? { e: who.reduce((t, x) => t + x.e, 0) / who.length, n: who.reduce((t, x) => t + x.n, 0) / who.length } : { e: 1392, n: -3245.5 };
      const gm = await page.evaluate(({ e, n }) => window.__rv.ground(e, n), mid);
      const ap = await clearBearing(page, { ...mid, y: gm + 1.5 }, [0, 340, 20, 315, 45, 180], 8, 1.62);
      const cam = around(mid, ap.bearing, 8);
      await page.evaluate(({ c, d }) => window.__rv.stand(c.e, c.n, d.e, d.n), { c: cam, d: mid });
      await watchStrip(page, 'groups', 'household-walk-1904', cam, mid, { n: 10, stepN: 20, fov: 55, aim: 1.0, r: 12 },
        { year: 1904, place: 'Prairie Avenue before 1808 (keith_house_1808_prairie), the Fields\' frontage', person: `Mr. and Mrs. Stanley Field (${who.map((x) => x.id).join(', ') || 'not found: the frontage'})`,
          camera: { note: `standing 8 m off their middle at the start (bearing ${ap.bearing}) at eye height, aimed 1 m above the ground there; 55 degree lens; 10 frames 1 s apart` },
          time_of_day: '1904-06-15 16:20 (sun clock): his and her afternoon walks', light: 'the town\'s sun and sky' });
    });
    await attempt('riders', 'rider-hooves-1904', () => hoofShots(page, 1904, '1904-06-15 15:00 (sun clock)'));
  } finally { await page.close(); }
}

// =============================================================================================
try {
  if (LEG === 'stage') await legStage();
  else if (LEG === '1904') await leg1904();
  else if (LEG === '1871') await leg1871();
  else if (LEG === '1835') await leg1835();
  else if (LEG === '1812') await leg1812();
} catch (e) {
  record.failures.push({ group: '(leg)', shot: LEG, leg: LEG, error: String(e?.message ?? e).slice(0, 600) });
  log(`leg FAILED: ${e?.stack ?? e}`);
} finally {
  if (PREVIEWS) {
    // Small JPEG copies of this leg's pictures, scaled in the browser (the runner has no image tool).
    try {
      const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
      const files = record.shots.flatMap((x) => (x.kind === 'strip' ? x.frames.map((f) => f.file) : [x.file]));
      for (const rel of files) {
        const b64 = fs.readFileSync(path.join(OUT, rel)).toString('base64');
        const jpg = await page.evaluate(async (b64) => {
          const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
          const c = document.createElement('canvas'); c.width = 960; c.height = Math.round(img.height * 960 / img.width);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          return c.toDataURL('image/jpeg', 0.74).split(',')[1];
        }, b64);
        const dest = path.join(PREVIEWS, rel.replace(/\.png$/, '.jpg'));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(jpg, 'base64'));
      }
      // T-4725 round 14 (h12r14, after h11h12r13): close crops of the eyes at near-full JPEG quality,
      // three times over by nearest pixel (box in 960 space).
      const CROPS = { 'eyes/3m-open.png': [300, 270, 660, 450], 'eyes/3m-open-level.png': [300, 250, 660, 370], 'eyes/3m-mid-blink.png': [300, 270, 660, 450], 'eyes/1m-gaze-down.png': [0, 0, 960, 600] };
      const jobs = [];
      for (const rel of files) {
        if (CROPS[rel]) jobs.push([rel, '-hq', CROPS[rel]]);
        for (const [suffix, box] of HQ[rel] ?? []) jobs.push([rel, suffix, box]);
      }
      for (const [rel, suffix, box] of jobs) {
        const b64 = fs.readFileSync(path.join(OUT, rel)).toString('base64');
        const jpg = await page.evaluate(async ([b64, box]) => {
          const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
          const k = img.width / 960, [x0, y0, x1, y1] = box, z = Math.max(1, Math.min(3, Math.floor(1440 / (x1 - x0))));
          const c = document.createElement('canvas'); c.width = (x1 - x0) * z; c.height = (y1 - y0) * z;
          const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
          g.drawImage(img, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, 0, 0, c.width, c.height);
          return c.toDataURL('image/jpeg', 0.97).split(',')[1];
        }, [b64, box]);
        const dest = path.join(PREVIEWS, rel.replace(/\.png$/, `${suffix}.jpg`));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(jpg, 'base64'));
      }
      await page.close();
    } catch (e) { log(`previews: ${e?.message ?? e}`); }
  }
  record.seconds = (Date.now() - t0) / 1000;
  record.missing_404 = [...missing.keys()].slice(0, 60);
  writeRecord();
  await browser.close().catch(() => {});
  server.close();
}
log(`done: ${record.shots.length} shots, ${record.failures.length} failures, ${record.seconds.toFixed(0)} s`);
process.exit(0);
