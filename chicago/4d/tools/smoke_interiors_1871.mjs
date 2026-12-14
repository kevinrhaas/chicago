#!/usr/bin/env node
/**
 * T-4075: the slice's sign-off smoke, in the real page, at both viewports.
 *
 *   node tools/smoke_interiors_1871.mjs [--root site/4d] [--viewport mobile|desktop|both] [--out DIR]
 *
 * Boots the published /1871/?interiors=1 as a visitor arrives, stands in front of the slice
 * building (interiors/critic/anchors-1871.json: context1871_core_0108_006_n_r03 on Lake Street,
 * which the street restyles to a five-storey commercial_5: critic.mjs asPlaced), waits for interior-entry.js to prepare it 40 m out, opens its
 * front door with Interact, walks the real walker in through it, then stands at each of the
 * critic anchors and asserts (interiors/lib/signoff.mjs judgeRun): the interiors loaded
 * with no problem; the page planned the slice as the critic sheet does; at each anchor the
 * visitor stands on that room's floor, inside, the room drawn, at most 60 room entries drawn
 * (I02's proposal until T-4056 prices it) and a lit frame.
 *
 * It writes, outside the repository by default: each anchor's frame (the canvas, PNG) with its
 * sha256, a score sheet per viewport with those frames written in for an independent critic
 * (critic_interiors.mjs's score check takes it), and report.json with every reading.
 * Memory is read beside it, not gated here: Chromium's JS heap and array buffers at a street
 * stand and at every anchor (the GPU's share is not counted; the memory gate is
 * measure_memory.mjs). Headless software-rasterised timings are reported as such.
 *
 * The interiors' code and data are not in the published mirror yet (publish.sh does not copy
 * chicago/4d/interiors/); where the mirror has none, /interiors/ is served from this checkout
 * and the report says so.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generatePlan } from '../interiors/lib/generate.mjs';
import { standsFor, judgeRun, withFrames } from '../interiors/lib/signoff.mjs';
import { asPlaced, checkAnchors, blankScoresheet } from '../interiors/lib/critic.mjs';
import { asRecorded, placeBusiness } from '../interiors/lib/business.mjs';
import { decodeBuildings } from './smoke_city_1871.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const readRepo = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

function parseArgs(args) {
  const o = { root: path.resolve(ROOT, '../../site/4d'), viewport: 'both', out: path.join(os.tmpdir(), `interiors-1871-${Date.now()}`) };
  for (let i = 0; i < args.length; i += 2) {
    const k = args[i], v = args[i + 1];
    if (!['--root', '--viewport', '--out'].includes(k) || !v) throw Error(`unknown or incomplete option ${k}`);
    o[k.slice(2)] = v;
  }
  if (!['mobile', 'desktop', 'both'].includes(o.viewport)) throw Error('--viewport is mobile, desktop or both');
  o.root = path.resolve(o.root); o.out = path.resolve(o.out);
  return o;
}

async function serve(root, interiorsDir, texturesDir = null) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
    '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
  const server = http.createServer((req, res) => {
    try {
      const p = decodeURIComponent(new URL(req.url, 'http://local').pathname);
      // T-4115: a texture the mirror lacks (the materials library is not published, nor are the
      // masters its image fallback reads) from this checkout's assets/textures/
      const TEX = '/data/textures/';
      const fromCheckout = texturesDir && p.startsWith(TEX) && !fs.existsSync(path.resolve(root, `.${p}`));
      const base = interiorsDir && p.startsWith('/interiors/') ? interiorsDir : fromCheckout ? texturesDir : root;
      const strip = base === interiorsDir ? '/interiors'.length : base === texturesDir ? TEX.length - 1 : 0;
      let file = path.resolve(base, `.${p.slice(strip)}`);
      if (file !== base && !file.startsWith(`${base}${path.sep}`)) throw Error('outside');
      if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(404); res.end('missing'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

/** In the page: frame the clock forward n times (the animation loop is held). */
const STEP = async (page, n = 1) => page.evaluate(async (k) => {
  for (let i = 0; i < k; i++) { window.__chicago4d.step(); await new Promise((r) => setTimeout(r, 0)); }
}, n);

async function heap(cdp) {
  await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
  const h = await cdp.send('Runtime.getHeapUsage');
  return { js_heap_mib: mib(h.usedSize), arraybuffers_mib: mib(h.backingStorageSize ?? 0) };
}
// Points of a stand's frame (x, y from the top left, as fractions) whose drawing layer the
// run reads, for a critic's question on what draws there: critic 3 (2026-12-12) asked about a
// dark panel beside the back store's back door.
const PROBES = { back_store: [[0.58, 0.53], [0.05, 0.715], [0.77, 0.657]] };
const mib = (b) => Math.round((b / 1048576) * 10) / 10;

/**
 * T-4097: in the page, standing in a ground-floor room of the slice: what the walls (sound-walls.js)
 * let through of the street with its front door open and then shut, and the fire (city-fire, by its
 * clock) brought to the building twelve minutes after it catches, at its height, the visitor left where they stand.
 */
async function indoors(page, { id, door, pose }) {
  return page.evaluate(async ({ id, door, pose }) => {
    const a = window.__chicago4d, ie = a.interiorEntry, x = ie.entries.get(id);
    const D = await import(new URL('../interiors/lib/door.mjs', new URL('../data/', location.href)).href);
    const frames = async (k) => { for (let i = 0; i < k; i++) { a.step(); await new Promise((r) => setTimeout(r, 0)); } };
    a.walker.state.groundY = pose.floor_y;
    a.walker.teleport({ local_e: pose.e, local_n: pose.n, yaw_deg: pose.yaw_deg, pitch_deg: 0 });
    await frames(4);
    const out = { walls: null, fire: null };
    for (let i = 0; i < 100 && !a.soundWalls; i++) await new Promise((r) => setTimeout(r, 50));
    const W = a.soundWalls;
    if (W) {
      const hear = () => {
        const s = a.walker.state;
        let st = null;
        for (let i = 0; i < 400; i++) st = W.tick({ x: s.e, y: s.groundY + 1.6, z: -s.n });   // the inside eased in
        return { place: st.place, bed: st.bed };
      };
      if (a.interactions.get(door).state !== 'open') {
        a.interactions.act(door, 'open');
        for (let i = 0; i < 40; i++) { a.interactions.update(0.1); await frames(1); }
      }
      const open = hear();
      const shut = a.interactions.act(door, 'close');
      for (let i = 0; i < 40; i++) { a.interactions.update(0.1); await frames(1); }
      out.walls = { open, shut: hear(), closed: shut?.ok === true && a.interactions.get(door).state === 'closed', why: shut?.why ?? null };
    }
    const F = a.fire;
    if (F?.catchAt) {
      const s0 = a.walker.state, before = { e: s0.e, n: s0.n };
      const caught = await F.catchAt(x.r.e, x.r.n);
      let after = null, glow = [], light = null;
      if (caught) {
        const t = new Date(`${caught}:00Z`);
        t.setUTCMinutes(t.getUTCMinutes() + 12);   // full heat (fire-map.js burnState: frame, 5 to 22 min)
        await F.set(t.toISOString().slice(0, 16), { rate: 0, light: false });
        for (let i = 0; i < 8; i++) { ie.update(0.3); await frames(1); glow.push(ie.fireOf(id)?.glow ?? 0); }
        const s = a.walker.state;
        after = { e: s.e, n: s.n, in_room: D.inRoom(x.res, x.frame, s.e, s.n, s.groundY), installed: ie.entries.has(id) };
        light = x.light?.draw?.fire ?? null;
      }
      out.fire = { caught, before, after, state: caught ? ie.fireOf(id) : null, glow, light, census: ie.census.fire ?? null };
      await F.set(null);
      ie.update(0.3); await frames(2);
    }
    return { indoors: out };
  }, { id, door, pose });
}

/** T-4097: the street muffled through the walls with the door shut, and the fire reaching an occupied room. */
export function judgeIndoors(run) {
  const C = [], add = (name, ok, detail) => C.push({ name, ok: !!ok, detail });
  const w = run.indoors?.walls, f = run.indoors?.fire;
  if (!run.installed) return C;
  add('inside, the visitor is heard in the building, its street door an opening',
    w?.open?.place?.kind === 'building' && w.open.place.id === run.building_id && w.open.place.openings >= 1 && w.open.place.open > 0.9,
    w ? `place ${JSON.stringify(w.open.place)}` : 'no walls on the page');
  add('the street muffled through the walls with the door shut',
    !!w && w.closed && w.shut.place?.open === 0 && w.shut.bed.gain < w.open.bed.gain && w.shut.bed.gain < 0.5 && w.shut.bed.hz < w.open.bed.hz,
    w ? `door ${w.closed ? 'shut' : `not shut (${w.why})`}: open ${JSON.stringify(w.open.bed)}, shut ${JSON.stringify(w.shut.bed)}` : 'no walls on the page');
  const moved = f?.after ? Math.hypot(f.after.e - f.before.e, f.after.n - f.before.n) : null;
  add('the fire reaches the occupied room: it burns there and lights it',
    !!f?.caught && f.state?.phase === 'burning' && f.state.heat > 0 && Math.max(...f.glow) > 0 && (f.light?.rgb?.[0] ?? 0) > 0,
    f?.caught ? `caught ${f.caught}; twelve minutes on ${JSON.stringify(f.state)}; light ${JSON.stringify(f.light)}` : 'the fire never reaches it');
  add('the visitor stays: not moved, still in the room, the building still open',
    !!f?.after && moved < 0.01 && f.after.in_room && f.after.installed,
    f?.after ? `moved ${moved?.toFixed(3)} m, ${f.after.in_room ? 'in the room' : 'not in a room'}, ${f.after.installed ? 'installed' : 'let go'}` : 'not read');
  return C;
}

async function run(o) {
  if (!fs.existsSync(path.join(o.root, '1871/index.html'))) throw Error(`publish first: ${o.root}/1871/index.html does not exist`);
  const anchorsDoc = readRepo('interiors/critic/anchors-1871.json');
  const references = readRepo('interiors/critic/references-1871.json');
  const kit = readRepo('data/context/1871/kit.json');
  const library = readRepo('interiors/library/rooms-1871.json');
  // As the town places it: the street's restyle first, or the sheet plans a building the page never draws.
  const repoBuilding = asPlaced((readRepo('data/context/1871.json').buildings).find((b) => b.id === anchorsDoc.building),
    readRepo('data/context/1871/street_walls.json'));
  const g = generatePlan(repoBuilding, kit.templates.find((t) => t.id === repoBuilding.kit), library);
  if (!g.ok) throw Error(`the slice does not plan: ${g.errors.join('; ')}`);
  const sheetDigest = createHash('sha256').update(JSON.stringify(g.plan)).digest('hex');
  const mirrorBuilding = decodeBuildings(JSON.parse(fs.readFileSync(path.join(o.root, 'data/context/1871.json'), 'utf8')))
    .find((b) => b.id === anchorsDoc.building);
  if (!mirrorBuilding) throw Error(`${anchorsDoc.building} is not in the mirror's data/context/1871.json`);
  const published = fs.existsSync(path.join(o.root, 'interiors/lib/door.mjs'));
  const ceilings = readRepo('tools/memory_ceilings.json').ceilings?.['1871'] ?? {};

  // playwright from this checkout, else the global install CI makes (npm install -g), as
  // smoke_renderer.mjs and measure_interior_memory.mjs resolve it
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch {
    const root = (process.env.NODE_PATH || execSync('npm root -g', { encoding: 'utf8' })).trim().split(path.delimiter)[0];
    ({ chromium } = createRequire(import.meta.url)(path.join(root, 'playwright')));
  }
  fs.mkdirSync(o.out, { recursive: true });
  // T-4115: the materials library's textures, from this checkout where the mirror lacks them
  const server = await serve(o.root, published ? null : path.join(ROOT, 'interiors'), path.join(ROOT, 'assets/textures'));
  const launch = { args: ['--no-sandbox', '--enable-unsafe-swiftshader'] };
  const exe = process.env.PW_EXECUTABLE || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  if (exe) launch.executablePath = exe;
  const browser = await chromium.launch(launch);
  const report = { date: new Date().toISOString(), root: o.root, building: anchorsDoc.building,
    interiors_from: published ? 'the mirror' : `this checkout (${path.join(ROOT, 'interiors')}): the mirror does not publish them`,
    method: 'Published /1871/?interiors=1, the real walker, Interact and interior-entry.js; frames read from the canvas. '
      + 'Memory: Chromium JS heap and array buffers after a forced GC, the GPU not counted. Timings are a software rasteriser\'s.',
    viewports: {}, failures: [] };
  let failed = false;
  try {
    for (const vp of [{ name: 'mobile', width: 390, height: 780 }, { name: 'desktop', width: 1280, height: 800 }]
      .filter((v) => o.viewport === 'both' || o.viewport === v.name)) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1,
        isMobile: vp.name === 'mobile', hasTouch: vp.name === 'mobile', reducedMotion: 'reduce' });
      const page = await ctx.newPage(); page.setDefaultTimeout(120_000);
      const cdp = await ctx.newCDPSession(page);
      const row = { errors: [], failed_requests: [], memory: {}, frames: {} };
      report.viewports[vp.name] = row;
      page.on('pageerror', (e) => row.errors.push(e.message));
      page.on('response', (r) => { if (r.status() >= 400 && /\/interiors\//.test(r.url())) row.failed_requests.push(`${r.status()} ${r.url()}`); });
      const runRec = { problems: [], stands: [], sheet_digest: sheetDigest, building_id: anchorsDoc.building };
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/1871/?interiors=1&seed=4075`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 300_000, polling: 250 });
        const bootError = await page.evaluate(() => window.__chicago4d?.error);
        if (bootError) throw Error(bootError);
        await page.evaluate(() => { const a = window.__chicago4d; a.renderer.setAnimationLoop(null); a.setAnimationHold(true); });
        await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d?.welcome?.state), null, { timeout: 90_000, polling: 250 });
        await page.evaluate(() => {
          const a = window.__chicago4d;
          if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
          document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
        });

        // In front of the slice, 8 m off its front wall, facing it: within the 40 m prefetch.
        const b = mirrorBuilding, r = (-(b.bearing_deg ?? 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
        const z = -b.depth_m / 2 - 8;
        const street = { e: b.e + s * z, n: b.n - c * z, yaw_deg: ((b.bearing_deg ?? 0) + 180) % 360 };
        await page.evaluate((p) => window.__chicago4d.walker.teleport({ local_e: p.e, local_n: p.n, yaw_deg: p.yaw_deg }), street);
        await STEP(page, 2);
        row.memory.street = await heap(cdp);
        // As long as measure_interior_memory.mjs gives it (300 s): under software GL the phone took
        // 95 s and 41 frames to prepare and install the slice (T-4056's gate), a desktop frame ~20 s.
        const PREPARE_MS = 300_000;
        const t0 = Date.now();
        let installed = false;
        while (!installed && Date.now() - t0 < PREPARE_MS) {
          await STEP(page, 4);
          await page.waitForTimeout(100);
          installed = await page.evaluate((id) => !!window.__chicago4d.interiorEntry?.entries?.has(id), b.id);
        }
        runRec.installed = installed;
        runRec.why = installed ? null : await page.evaluate((ms) => (window.__chicago4d.interiorEntry ? `not prepared in ${ms / 1000} s` : 'no interiorEntry on the page'), PREPARE_MS);
        // what the prefetch did meanwhile: its census, the buildings it holds and whether a job waits
        runRec.prefetch = await page.evaluate(() => {
          const ie = window.__chicago4d.interiorEntry;
          if (!ie) return null;
          const { jobMs, installMs, ...c } = ie.census ?? {};
          return { census: c, job_ms: jobMs, install_ms: installMs, held: [...(ie.entries?.keys?.() ?? [])], pending: !!ie.pending };
        });
        runRec.problems = await page.evaluate(() => [...(window.__chicago4d.problems ?? [])].map(String));
        if (installed) {
          const at = await page.evaluate((id) => {
            const a = window.__chicago4d, x = a.interiorEntry.entries.get(id);
            const front = a.interiorEntry.doors().filter((d) => d.building === id).map((d) => a.interactions.get(d.id))
              .find((t) => t?.name === 'Front door');
            return { frame: x.frame, plan: JSON.stringify(x.res.plan), door: front ? { id: front.id, at: front.at } : null };
          }, b.id);
          runRec.plan_digest = createHash('sha256').update(at.plan).digest('hex');
          const plan = JSON.parse(at.plan);
          // T-4083: the page puts the slice to its business's use; the sheet's plan is put to the same one
          if (plan.business) {
            const trades = readRepo('interiors/library/trades-1871.json');
            const used = placeBusiness(g.plan, asRecorded(plan.business, trades), trades, { kit: repoBuilding.kit });
            runRec.sheet_digest = createHash('sha256').update(JSON.stringify(used)).digest('hex');
          }
          if (at.door) {
            // stand 1.5 m out from the door, open it, and walk in 3 m past it
            const out = [at.door.at[0] - at.frame.e, at.door.at[1] - at.frame.n], ol = Math.hypot(...out);
            const u = [out[0] / ol, out[1] / ol];
            const yaw = (Math.atan2(-u[0], -u[1]) * 180) / Math.PI;
            await page.evaluate(({ e, n, yaw }) => window.__chicago4d.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw }),
              { e: at.door.at[0] + u[0] * 1.5, n: at.door.at[1] + u[1] * 1.5, yaw });
            await STEP(page, 2);
            const acted = await page.evaluate((id) => window.__chicago4d.interactions.act(id, 'open'), at.door.id);
            runRec.door_act = acted;
            // The page is held (setAnimationHold) so the frames are read still, and a held page hands
            // its interactions no time (main.js tick: frameDt 0); the swing is given its time here,
            // a tenth of a second a frame, as the visitor's own frames would.
            for (let i = 0; i < 120; i++) {
              await page.evaluate(() => window.__chicago4d.interactions.update(0.1));
              await STEP(page, 1);
              const st = await page.evaluate((id) => { const t = window.__chicago4d.interactions.get(id); return { state: t.state, running: !!t.running }; }, at.door.id);
              runRec.door_state = st.state;
              if (st.state === 'open' && !st.running) break;
            }
            runRec.door_open = acted?.ok === true && runRec.door_state === 'open';
            const walked = await page.evaluate(async ({ target, id }) => {
              const a = window.__chicago4d, x = a.interiorEntry.entries.get(id);
              const D = await import(new URL('../interiors/lib/door.mjs', new URL('../data/', location.href)).href);
              const intent = { forward: 1, strafe: 0, sprint: false, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
              const dt = 0.16 / a.walkBudget.speed;
              for (let i = 0; i < 40; i++) {
                const s = a.walker.state;
                a.walker.teleport({ yaw_deg: (Math.atan2(target[0] - s.e, target[1] - s.n) * 180) / Math.PI });
                a.walker.update(dt, intent);
              }
              a.step();
              const s = a.walker.state;
              return { inside: D.inRoom(x.res, x.frame, s.e, s.n, s.groundY), e: s.e, n: s.n, ground: s.groundY };
            }, { target: [at.door.at[0] - u[0] * 3, at.door.at[1] - u[1] * 3], id: b.id });
            runRec.walked_in = walked.inside;
            runRec.walked_in_detail = `stood at ${walked.e.toFixed(2)}, ${walked.n.toFixed(2)} on ${walked.ground.toFixed(2)} m, ${walked.inside ? 'in a room' : 'not in a room'}`;
          } else runRec.door_state = 'no front door hung';

          // the anchors, in the frame the page placed the building with
          const frameDir = path.join(o.out, 'frames', vp.name);
          fs.mkdirSync(frameDir, { recursive: true });
          const anchorsChecked = checkAnchors(plan, anchorsDoc, references);
          // Frames are what the critic scores, so they hold the room alone: every element beside the
          // canvas's own line of ancestors (the HUD, the "click to look around" veil) is hidden while
          // the stands are shot, then shown again.
          await page.evaluate(() => {
            const hidden = [];
            for (let el = window.__chicago4d.renderer.domElement; el && el !== document.body; el = el.parentElement)
              for (const sib of el.parentElement?.children ?? []) if (sib !== el && sib.style.visibility !== 'hidden') { hidden.push([sib, sib.style.visibility]); sib.style.setProperty('visibility', 'hidden', 'important'); }
            window.__shotHidden = hidden;
          });
          for (const stand of standsFor(plan, anchorsDoc)) {
            const rec = { stand, pose: null, reading: null };
            runRec.stands.push(rec);
            if (stand.missing) continue;
            const f = at.frame, [x, zz] = stand.at;
            const pose = { e: f.e + f.cos * x + f.sin * zz, n: f.n + f.sin * x - f.cos * zz,
              floor_y: f.y + stand.floor_m, yaw_deg: (((b.bearing_deg ?? 0) + stand.yaw_deg) % 360 + 360) % 360, pitch_deg: stand.pitch_deg };
            rec.pose = pose;
            rec.reading = await page.evaluate(async ({ pose, id, room, probes }) => {
              const a = window.__chicago4d, ie = a.interiorEntry, x = ie.entries.get(id);
              const D = await import(new URL('../interiors/lib/door.mjs', new URL('../data/', location.href)).href);
              a.walker.state.groundY = pose.floor_y;   // the floor the teleport lands on (refY)
              a.walker.teleport({ local_e: pose.e, local_n: pose.n, yaw_deg: pose.yaw_deg, pitch_deg: pose.pitch_deg });
              for (let i = 0; i < 6; i++) { a.step(); await new Promise((r) => setTimeout(r, 0)); }
              // the eye adapts to a room over light.mjs ADAPT_S of the page's visual time, which the
              // held animation stops (step() hands the interiors a dt of 0): give the interiors that
              // time here, half a second a call, until the metered stops hold still, or the frame is
              // shot at the stops the eye had on coming in, with this room's shadows lifted for its own
              for (let i = 0, still = 0, was = NaN; i < 40 && still < 2; i++) {
                ie.update(0.5); a.step();
                const now = ie.census.light?.stops;
                still = Number.isFinite(now) && Math.abs(now - was) < 0.01 ? still + 1 : 0;
                was = now;
              }
              ie.census.drawnMax = 0;
              const t0 = performance.now(); ie.update(0); const interiorMs = performance.now() - t0;
              a.step(); a.step();
              const gl = a.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
              const px = new Uint8Array(w * h * 4);
              gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
              let lit = 0;
              for (let i = 0; i < px.length; i += 4) if ((px[i] + px[i + 1] + px[i + 2]) / 3 > 3) lit++;
              const s = a.walker.state, st = a.stats();
              return { ground_y: s.groundY, flying: !!s.flying, in_room: D.inRoom(x.res, x.frame, s.e, s.n, s.groundY),
                rooms_in_view: x.view ? [...x.view.rooms].map((i) => x.graph.rooms[i].id) : [],
                interior_draws: ie.census.drawnMax, lit_share: lit / (w * h), interior_ms_unthrottled: interiorMs,
                draw_calls: st.drawCalls, triangles: st.triangles, outlook: ie.outlook?.street ?? null, room,
                stops: ie.census.light?.stops ?? null,
                // what the eye stands over: the drawn surfaces straight down within 0.5 m of the
                // floor, nearest first (which layer of the page draws the floor the frame shows)
                under_eye: await (async () => {
                  try {
                    const T = await import('three');
                    let sc = x.group ?? null;
                    while (sc?.parent) sc = sc.parent;
                    if (!sc) return null;
                    const eye = a.camera.position.clone();
                    const rc = new T.Raycaster(eye, new T.Vector3(0, -1, 0), 0, 2.5);
                    const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
                    // one object at a time: a single mesh the raycaster cannot read (it threw
                    // "reading '0'" on the whole scene) must not hide what the others show
                    const hits = [], unread = [];
                    sc.traverse((o) => {
                      if (!o.isMesh || !shown(o)) return;
                      try { hits.push(...rc.intersectObject(o, false)); } catch (error) { unread.push(o.name || o.type); }
                    });
                    hits.sort((p, q) => p.distance - q.distance);
                    if (unread.length) hits.unshift({ distance: -1, object: { name: `unread: ${[...new Set(unread)].slice(0, 6).join(', ')}`, type: '', renderOrder: null } });
                    return hits.slice(0, 7).map((h) => ({
                      d: Math.round(h.distance * 1000) / 1000, name: h.object.name || h.object.type,
                      parent: h.object.parent?.name || h.object.parent?.type || null,
                      material: [].concat(h.object.material ?? []).map((m) => m?.name || m?.type).join(','),
                      order: h.object.renderOrder }));
                  } catch (error) { return `error: ${error.message}`; }
                })(),
                // which layer draws the floor at the visitor's feet, on a ground floor: the pixel low in
                // the frame, drawn again with each layer of the scene left out in turn, then each material
                // of a layer that changed it (a raycast cannot see a shader's discard nor read the
                // batched ground, and the page sets each mesh's visibility again every frame, so a
                // material is left out by its colour and depth writes)
                floor_by: room && x.res?.plan?.rooms?.find((q) => q.id === room)?.level === 0 ? await byLayer([0.5, 0.92]) : null,
                // the same, at points of the frame a critic asked about (PROBES, by stand)
                points_by: probes.length ? await (async () => {
                  const out = [];
                  for (const at of probes) out.push({ at, ...(await byLayer(at)) });
                  return out;
                })() : null };
              async function byLayer([fx, fy]) {
                return await (async () => {
                  try {
                    let sc = x.group ?? null;
                    while (sc?.parent) sc = sc.parent;
                    if (!sc) return null;
                    const gl = a.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
                    const px = new Uint8Array(4);
                    // (fx, fy) from the frame's top left; readPixels counts rows from the bottom
                    const look = () => { a.step(); gl.readPixels(Math.floor(w * fx), Math.floor(h * (1 - fy)), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [px[0], px[1], px[2]]; };
                    const off = (mats, fn) => {
                      const was = mats.map((m) => [m, m.colorWrite, m.depthWrite]);
                      for (const m of mats) { m.colorWrite = false; m.depthWrite = false; }
                      try { return fn(); } finally { for (const [m, c, d] of was) { m.colorWrite = c; m.depthWrite = d; } }
                    };
                    const matsOf = (root) => {
                      const set = new Set();
                      root.traverse((o) => { if (o.isMesh || o.isLine || o.isPoints || o.isSprite) for (const m of [].concat(o.material ?? [])) if (m) set.add(m); });
                      return [...set];
                    };
                    const moved = (c, base) => Math.abs(c[0] - base[0]) + Math.abs(c[1] - base[1]) + Math.abs(c[2] - base[2]) > 6;
                    const base = look(), layers = [];
                    for (const g of sc.children) {
                      const mats = matsOf(g);
                      if (!mats.length) continue;
                      const c = off(mats, look);
                      if (!moved(c, base)) continue;
                      const each = [];
                      if (mats.length <= (fx === 0.5 && fy === 0.92 ? 60 : 200)) for (const m of mats) {
                        const cm = off([m], look);
                        if (!moved(cm, base)) continue;
                        const by = [];
                        g.traverse((o) => { if (by.length < 3 && [].concat(o.material ?? []).includes(m)) by.push(o.name || o.type); });
                        each.push({ material: m.name || m.type, to: cm, meshes: by });
                      }
                      layers.push({ layer: g.name || g.type, materials: mats.length, to: c, each });
                    }
                    a.step();
                    return { pixel: base, layers: sc.children.length, by: layers };
                  } catch (error) { return { error: error.message }; }
                })();
              }
            }, { pose, id: b.id, room: stand.room, probes: PROBES[stand.id] ?? [] });
            const shot = await (await page.evaluateHandle(() => window.__chicago4d.renderer.domElement)).asElement().screenshot({ type: 'png' });
            const png = path.join(frameDir, `${stand.id}.png`);
            fs.writeFileSync(png, shot);
            row.frames[stand.id] = { png: path.relative(o.out, png), sha256: createHash('sha256').update(shot).digest('hex') };
            row.memory[stand.id] = await heap(cdp);
          }
          await page.evaluate(() => { for (const [el, v] of window.__shotHidden ?? []) v ? el.style.setProperty('visibility', v) : el.style.removeProperty('visibility'); window.__shotHidden = null; });
          const sheet = blankScoresheet({ plan, building: { ...b, base_m: at.frame.y }, anchorsDoc, references,
            readings: anchorsChecked.anchors, planDigest: runRec.plan_digest, viewport: vp.name, harness: 'tools/smoke_interiors_1871.mjs' });
          if (plan.business) sheet.business = plan.business;   // T-4083: critic_interiors.mjs --score plans with it
          fs.writeFileSync(path.join(o.out, `scores.blank.${vp.name}.json`), `${JSON.stringify(withFrames(sheet, row.frames, vp.name), null, 2)}\n`);
          // T-4097, after the frames (the fire chars the rooms): the street through the walls, and the fire arriving
          // the lowest floor's, the one farthest from the street door, clear of the leaf's sweep (the
          // five-storey slice puts sales_from_door 1.25 m behind the door, where Interact will not shut it)
          const placed = runRec.stands.filter((r) => r.pose && !r.stand.missing);
          const lowest = Math.min(...placed.map((r) => r.stand.floor_m));
          const fromDoor = (r) => (at.door ? Math.hypot(r.pose.e - at.door.at[0], r.pose.n - at.door.at[1]) : 0);
          const stand0 = placed.filter((r) => r.stand.floor_m === lowest)
            .sort((p, q) => fromDoor(q) - fromDoor(p))[0]?.pose ?? null;
          if (stand0 && at.door) Object.assign(runRec, await indoors(page, { id: b.id, door: at.door.id, pose: stand0 }));
        }
        runRec.problems = await page.evaluate(() => [...(window.__chicago4d.problems ?? [])].map(String));
      } catch (error) {
        runRec.problems.push(`interiors smoke: ${error.message}`);
      }
      if (row.errors.length) runRec.problems.push(...row.errors.map((e) => `interior page error: ${e}`));
      if (row.failed_requests.length) runRec.problems.push(...row.failed_requests.map((e) => `interiors request: ${e}`));
      const judged = judgeRun(runRec);
      judged.checks.push(...judgeIndoors(runRec));   // T-4097
      row.run = runRec; row.checks = judged.checks;
      const ceiling = ceilings[vp.name]?.total_bytes;
      row.memory.ceiling_mib = ceiling ? mib(ceiling) : null;
      row.memory.note = 'JS heap and array buffers only; the GPU\'s share is not counted here';
      for (const ch of judged.checks) {
        console.log(`${ch.ok ? 'PASS' : 'FAIL'} ${vp.name}: ${ch.name} — ${ch.detail}`);
        if (!ch.ok) { failed = true; report.failures.push(`${vp.name}: ${ch.name}: ${ch.detail}`); }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
    fs.writeFileSync(path.join(o.out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  }
  console.log(`interiors 1871 slice ${failed ? 'FAIL' : 'PASS'} — ${o.viewport} — ${o.out}/report.json`);
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run(parseArgs(process.argv.slice(2)));
