#!/usr/bin/env node
/**
 * T-4631: look at the Great Fire from the walkthrough audit's own camera positions.
 *
 * node tools/qa_fire_look_t4631.mjs --out /tmp/fire-look                    (desktop, every scene)
 * node tools/qa_fire_look_t4631.mjs --viewport mobile --scenes court,burnt_air
 * node tools/qa_fire_look_t4631.mjs --js /path/to/other/renderers/web/js    (another tree's code)
 * node tools/qa_fire_look_t4631.mjs --self-test
 *
 * Reads an already-published mirror (tools/publish.sh). Each scene is one spot at one fire
 * time seen on four bearings, as the audit of 2026-12-24 shot it (local metres, bearing 0 is
 * north), written as one four-view JPEG per scene and a reading of each view's picture:
 * how bright and how blue the sky's cloud is, how much of the frame is lit, how hard the
 * sky's lower edge is. `--js` serves another checkout's renderer code over the mirror's, so
 * the same mirror shoots a before and an after.
 * Headless software rendering: pictures are for the look, frame times are not a claim.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

/** The audit's scenes (T-4631 § Scenes): e, n in local metres; `up` metres over the ground, or null at eye height. */
export const SCENES = [
  { id: 'court', label: 'Court House, 1:30 am on 9 October', at: '1871-10-09T01:30', e: 586, n: -399, up: null, pitch: 5, bearings: [0, 90, 180, 270] },
  { id: 'water', label: 'Water Works, 3:30 am', at: '1871-10-09T03:30', e: 1090, n: 1100, up: null, pitch: 8, bearings: [0, 90, 180, 270] },
  { id: 'air_dekoven', label: 'DeKoven Street from the air, 9:45 pm on 8 October', at: '1871-10-08T21:45', e: -319, n: -2150, up: 80, pitch: -15, bearings: [0, 30, 330, 60] },
  { id: 'air_downtown', label: 'Downtown from the air, 1:30 am', at: '1871-10-09T01:30', e: 900, n: -200, up: 220, pitch: -22, bearings: [225, 180, 270, 135] },
  { id: 'burnt_air', label: 'The burnt district from the air, 3:30 am', at: '1871-10-09T03:30', e: -100, n: -1900, up: 120, pitch: -25, bearings: [0, 270, 45, 315] },
  { id: 'burnt_ground', label: 'DeKoven Street at 3:30 am', at: '1871-10-09T03:30', e: -319, n: -1975, up: null, pitch: 5, bearings: [0, 90, 180, 270] },
  { id: 'oleary', label: 'DeKoven Street, 9:45 pm: the fire from the ground', at: '1871-10-08T21:45', e: -319, n: -1975, up: null, pitch: 5, bearings: [0, 45, 315, 90] },
  { id: 'lake_night', label: 'Lake Street on an ordinary night, 10 pm', at: null, hour: '22:00', e: 585, n: -110, up: null, pitch: 5, bearings: [0, 90, 180, 270] },
];

export function parseArgs(args) {
  const opts = { root: path.resolve(ROOT, '../../site/4d'), viewport: 'desktop', out: path.join(os.tmpdir(), `chicago-fire-look-${Date.now()}`),
    scenes: SCENES.map((s) => s.id), warm: 24, detail: null, js: null, size: null, tag: '' };
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!['--root', '--viewport', '--out', '--scenes', '--warm', '--detail', '--js', '--size', '--tag'].includes(key) || !args[i + 1]) throw Error(`Unknown or incomplete option ${key}`);
    const value = args[++i];
    if (key === '--scenes') {
      opts.scenes = value.split(',');
      for (const id of opts.scenes) if (!SCENES.some((s) => s.id === id)) throw Error(`Unknown scene ${id}`);
    } else if (key === '--warm') opts.warm = Number(value);
    else if (key === '--size') { const m = /^(\d+)x(\d+)$/.exec(value); if (!m) throw Error('--size is WxH'); opts.size = [Number(m[1]), Number(m[2])]; }
    else opts[key.slice(2)] = value;
  }
  if (!['mobile', 'desktop'].includes(opts.viewport)) throw Error('--viewport is mobile or desktop');
  opts.root = path.resolve(opts.root); opts.out = path.resolve(opts.out);
  if (opts.js) opts.js = path.resolve(opts.js);
  return opts;
}

/**
 * What a view's picture says, from its pixels (sRGB bytes, rows from the top): the sky is the
 * frame's upper part down to the first row that is mostly dark.
 *   whiteSky  share of the frame's upper part as bright as a daylit cloud and not orange (a daytime cloud)
 *   edge      the largest row-to-row drop in mean brightness across the frame's width, 0..1
 *             (a straight horizon line where the sky's glow stops)
 *   lit       share of the frame's lower half brighter than a dark street
 */
export function readPicture(px, w, h) {
  const lum = (i) => (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
  const rows = new Float64Array(h);
  let white = 0, sky = 0, lit = 0, low = 0;
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, L = lum(i);
      s += L;
      if (y < h * 0.45) {
        sky++;
        // Bright, and not the fire's orange (blue well up beside red): a moonlit or daylit cloud,
        // white or pink-white, never the glow.
        if (L > 0.6 && px[i + 2] >= px[i] * 0.62) white++;
      } else { low++; if (L > 0.16) lit++; }
    }
    rows[y] = s / w;
  }
  let edge = 0;
  for (let y = 2; y < h - 2; y++) edge = Math.max(edge, rows[y - 1] - rows[y + 1]);
  return { whiteSky: +(white / Math.max(1, sky)).toFixed(4), edge: +edge.toFixed(4), lit: +(lit / Math.max(1, low)).toFixed(4) };
}

export function selfTest() {
  assert.equal(new Set(SCENES.map((s) => s.id)).size, SCENES.length);
  for (const s of SCENES) {
    assert.ok(s.bearings.length === 4 && s.bearings.every((b) => b >= 0 && b < 360), `${s.id}: four bearings`);
    assert.ok(s.at === null ? /^\d\d:\d\d$/.test(s.hour) : /^1871-10-(08|09)T\d\d:\d\d$/.test(s.at), `${s.id}: its hour`);
  }
  assert.deepEqual(parseArgs(['--scenes', 'court,water', '--size', '640x360']).size, [640, 360]);
  assert.throws(() => parseArgs(['--scenes', 'nowhere']), /Unknown scene/);
  // A night sky with a white cloud in it reads as one; an orange sky does not.
  const w = 8, h = 8, mk = (fn) => { const a = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set(fn(x, y), (y * w + x) * 4); return a; };
  assert.ok(readPicture(mk((x, y) => (y < 3 ? [235, 238, 250, 255] : [10, 10, 12, 255])), w, h).whiteSky > 0.5);
  assert.equal(readPicture(mk((x, y) => (y < 3 ? [240, 150, 90, 255] : [10, 10, 12, 255])), w, h).whiteSky, 0);
  assert.ok(readPicture(mk((x, y) => (y < 3 ? [255, 228, 216, 255] : [10, 10, 12, 255])), w, h).whiteSky > 0.5, 'a pink-white cloud over the glow is still a daytime cloud');
  assert.ok(readPicture(mk((x, y) => (y < 4 ? [200, 110, 60, 255] : [8, 8, 8, 255])), w, h).edge > 0.3, 'a straight bright band over a dark city is a hard edge');
  assert.ok(readPicture(mk((x, y) => { const v = 200 - y * 24; return [v, v * 0.6, v * 0.4, 255]; }), w, h).edge < 0.2, 'a glow that falls away has none');
  console.log(`FIRE LOOK QA SELF-TEST PASS — ${SCENES.length} scenes, four bearings each`);
}

async function serverFor(root, js) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2',
    '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://local');
      const rel = decodeURIComponent(url.pathname);
      let file = path.resolve(root, `.${rel}`);
      if (file !== root && !file.startsWith(`${root}${path.sep}`)) throw Error('outside mirror');
      // Another tree's renderer code, by its path under /walk/js/ (never by basename: strings/index.js).
      if (js && rel.startsWith('/walk/js/')) {
        const other = path.resolve(js, rel.slice('/walk/js/'.length));
        if (other.startsWith(`${js}${path.sep}`) && fs.existsSync(other) && fs.statSync(other).isFile()) file = other;
      }
      if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(404); res.end('missing'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

function standAt({ e, n, up, pitch, bearing }) {
  const a = window.__chicago4d;
  a.setFly(up !== null);
  a.walker.teleport({ local_e: e, local_n: n, yaw_deg: bearing, pitch_deg: pitch, ...(up !== null ? { altitude_m: up } : {}) });
  a.step(); a.step();
}

async function run(opts) {
  if (!fs.existsSync(path.join(opts.root, '1871/index.html'))) throw Error(`Publish first: ${opts.root}/1871/index.html does not exist`);
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  fs.mkdirSync(opts.out, { recursive: true });
  const report = { date: new Date().toISOString(), root: opts.root, js: opts.js, scenes: [], errors: [], failures: [] };
  const server = await serverFor(opts.root, opts.js);
  const launch = { args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] };
  const executablePath = process.env.PW_EXECUTABLE || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  if (executablePath) launch.executablePath = executablePath;
  const browser = await chromium.launch(launch);
  try {
    const mobile = opts.viewport === 'mobile';
    const [vw, vh] = opts.size ?? (mobile ? [390, 780] : [800, 450]);
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
    const page = await ctx.newPage(); page.setDefaultTimeout(900_000);
    page.on('pageerror', (error) => report.errors.push(error.message));
    // The fire's own complaints, and the renderer's (a shader that will not link, a material past the GPU's texture units).
    page.on('console', (msg) => { if (/\[fire\]|texture units|THREE\.WebGLProgram|Shader Error/i.test(msg.text())) report.errors.push(msg.text().slice(0, 600)); });
    const detail = opts.detail ?? (mobile ? 'light' : 'full');
    await page.goto(`http://127.0.0.1:${server.address().port}/1871/?detail=${detail}&seed=4631`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 600_000 });
    const bootError = await page.evaluate(() => window.__chicago4d?.error);
    if (bootError) throw Error(bootError);
    await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d?.welcome?.state), null, { timeout: 120_000 });
    await page.evaluate(() => {
      const a = window.__chicago4d;
      if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
      document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
      a.renderer.setAnimationLoop(null); a.setAnimationHold(true);
    });
    await page.waitForFunction(() => document.getElementById('gate')?.hidden === true, null, { timeout: 60_000 });
    await page.addScriptTag({ content: `window.__lookStand = ${standAt.toString()};` });
    // The picture is the town's: no pointer hint, no clock bar, no panels.
    await page.addStyleTag({ content: '#look-tag,#navigator,#nav-hint,.tn-dock,.fire-clock,#hud,.hud,#minimap,.minimap,#toast,.toast{display:none!important}' });
    const sheet = await ctx.newPage();
    for (const id of opts.scenes) {
      const spec = SCENES.find((s) => s.id === id);
      const t0 = Date.now();
      const snap = await page.evaluate(async ({ spec, warm }) => {
        const a = window.__chicago4d;
        if (spec.at) {
          await a.fire.set(spec.at);
          window.__lookStand({ ...spec, bearing: spec.bearings[0] });
          a.fire.warm(warm);
          a.step();
          return a.fire.snapshot();
        }
        await a.fire.set(null);
        await a.timeOfDay.set(spec.hour, { transient: true });
        return null;
      }, { spec, warm: opts.warm });
      // The night's ruins are loaded on the first frame that wants them (a tree before T-4631 has none).
      if (spec.at) await page.waitForFunction(() => { const f = window.__chicago4d.fire; return !f.look || f.look().ruins !== null; }, null, { timeout: 20_000 }).catch(() => {});
      const views = [];
      for (const bearing of spec.bearings) {
        await page.evaluate(({ spec, bearing }) => {
          const a = window.__chicago4d;
          window.__lookStand({ ...spec, bearing });
          for (let i = 0; i < 6; i++) { a.fire.update(1 / 30, a.camera); a.step(); }
        }, { spec, bearing });
        const buf = await page.screenshot({ type: 'png' });
        const reading = await sheet.evaluate(async (b64) => {
          const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          const g = c.getContext('2d'); g.drawImage(img, 0, 0);
          (window.__views ??= []).push(c);
          const d = g.getImageData(0, 0, c.width, c.height);
          return { w: c.width, h: c.height, data: Array.from(d.data) };
        }, buf.toString('base64'));
        views.push({ bearing, ...readPicture(Uint8Array.from(reading.data), reading.w, reading.h) });
      }
      const jpeg = await sheet.evaluate(() => {
        const v = window.__views; window.__views = [];
        const w = v[0].width, h = v[0].height, c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
        const g = c.getContext('2d');
        v.forEach((im, i) => g.drawImage(im, (i % 2) * w, Math.floor(i / 2) * h));
        return c.toDataURL('image/jpeg', 0.9).split(',')[1];
      });
      const file = path.join(opts.out, `${opts.viewport}-${spec.id}${opts.tag ? `-${opts.tag}` : ''}.jpg`);
      fs.writeFileSync(file, Buffer.from(jpeg, 'base64'));
      const look = await page.evaluate(() => window.__chicago4d.fire.look?.() ?? null);
      const row = { id: spec.id, label: spec.label, at: spec.at ?? spec.hour, file: path.basename(file), views, look,
        fire: snap && { burning: snap.burning, burnt: snap.burnt, flames: snap.fx?.flames, smoke: snap.fx?.smoke, lights: snap.lights, columns: snap.columns, lots: snap.ground, sky: snap.sky } };
      report.scenes.push(row);
      console.log(`${opts.viewport} ${spec.id} ${row.at}: ${views.map((v) => `${v.bearing}° white ${v.whiteSky} edge ${v.edge} lit ${v.lit}`).join(' | ')} (${Math.round((Date.now() - t0) / 1000)} s)`);
    }
    await page.evaluate(async () => { await window.__chicago4d.fire.set(null); await window.__chicago4d.timeOfDay.restore(); });
    if (report.errors.length) report.failures.push(`page errors: ${report.errors.slice(0, 3).join(' | ')}`);
    await ctx.close();
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  fs.writeFileSync(path.join(opts.out, `report-${opts.viewport}${opts.tag ? `-${opts.tag}` : ''}.json`), `${JSON.stringify(report, null, 1)}\n`);
  console.log(`${report.failures.length ? 'FIRE LOOK QA FAIL' : 'FIRE LOOK QA DONE'} — ${opts.out}`);
  for (const f of report.failures) console.error(`FAIL ${f}`);
  if (report.failures.length) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--self-test')) selfTest();
  else run(parseArgs(process.argv.slice(2))).catch((error) => { console.error(error); process.exit(1); });
}
