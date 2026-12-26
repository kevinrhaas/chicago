#!/usr/bin/env node
/**
 * T-4534. A continuous 1871 walk from State and Madison to the State Street
 * bridge and back, recorded on the published city with its own walker, clock,
 * crowd, traffic and renderer.
 *
 *   bash tools/publish.sh
 *   node docs/RESEARCH/T-4534/walk.mjs --out /tmp/t4534 [--passes light,full,switch] [--root ../../site/4d]
 *
 * Passes
 *   light   390 x 780 touch viewport, the native Light tier, out and back.
 *   full    1280 x 800 desktop viewport, Full, out and back.
 *   switch  the same desktop page, warm after `full`: Light out, Full back.
 *           The two switches themselves are recorded from a held pose.
 *
 * Every frame is one `step()` of the app after the walker has walked the frame's
 * real elapsed time (at most 0.25 s, the app's own clamp) toward the next point
 * of the west footway. The clock runs, so people, horse cars and wagons move.
 *
 * Pop finder. After frame k is drawn at pose k, everything that moves on its own
 * clock (people, cards, teams, horse cars, trains, animals, boats, flags, doors) is
 * hidden and the still town is drawn twice: from pose k, kept for the next frame,
 * and from pose k-1, compared with the still town drawn at pose k-1 one frame ago.
 * The camera is the same in both, so walking forward explains nothing in the
 * difference: what remains is whatever the still town changed between the two
 * frames, detail switches, late loads and shadow refits included. Moving things
 * are judged from the clip and the per-frame census instead. Blocks of 8 x 8 pixels whose mean channel change exceeds 24 steps are
 * counted; a frame with a connected run of such blocks over `--area` share of the
 * frame is written out as a finding with both pictures.
 *
 * The clock is not rewound for the second still drawing, so a surface animated by
 * the clock alone (the river's ripples, seen from the bridge in Full) shows as a
 * change too. Those frames are told apart by their place in the picture.
 *
 * Writes frames/*.jpg, clips (ffmpeg, when present), trace.json and findings/.
 * Reads the published mirror; changes no data.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

// The west footway of State Street from Madison to the river, then the bridge's
// west footway to the swing span's pivot line (context/1871.json walk_surfaces
// state_street_0193__5050..5059 walk_1, and the T-4486 bridge offset of 10.30 m).
export const ROUTE = [
  [826.2, -522], [825.7, -513], [823.5, -401.5], [822.2, -324.7], [821.0, -261.7],
  [820.3, -186.9], [819.6, -106], [819.1, -52.8], [818.6, -8.7], [817.2, 11.7],
  [816.9, 16.8], [816.2, 40], [815.8, 68.5],
];
const ROUTE_ID = 'state-madison-to-state-bridge-west-footway';

function args() {
  const o = { out: '/tmp/t4534', passes: ['light', 'full', 'switch'], root: path.resolve(ROOT, '../../site/4d'),
    area: 0.002, seed: '3654', limit: Infinity, jpeg: 0.82, legs: ['out', 'back'], buildSlice: null };
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    const k = a[i], v = a[++i];
    if (k === '--out') o.out = path.resolve(v);
    else if (k === '--passes') o.passes = v.split(',');
    else if (k === '--root') o.root = path.resolve(v);
    else if (k === '--area') o.area = +v;
    else if (k === '--seed') o.seed = v;
    else if (k === '--limit') o.limit = +v;
    else if (k === '--legs') o.legs = v.split(',');
    else if (k === '--build-slice') o.buildSlice = +v;
    else throw Error('Unknown option ' + k);
  }
  return o;
}

function serve(root) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
    '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2' };
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://local');
      let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
      if (file !== root && !file.startsWith(root + path.sep)) throw Error('outside');
      if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ---- in the page ---------------------------------------------------------- //

function install(route) {
  const a = window.__chicago4d, r = a.renderer, gl = r.getContext();
  const THREE_V = a.camera.position.constructor, THREE_Q = a.camera.quaternion.constructor;
  const W = () => gl.drawingBufferWidth, H = () => gl.drawingBufferHeight;
  let prev = null;                 // { pixels, pos, quat } of the last frame
  let last = performance.now();
  let leg = 0, dir = 1, stuck = 0;
  const intent = { forward: 1, strafe: 0, sprint: false, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
  const read = () => { const p = new Uint8Array(W() * H() * 4); gl.readPixels(0, 0, W(), H(), gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  const encode = p => {
    const w = W(), h = H(), c = document.createElement('canvas'); c.width = w; c.height = h;
    const img = new ImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(p.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    c.getContext('2d').putImageData(img, 0, 0);
    return c.toDataURL('image/jpeg', 0.9);
  };
  const BLOCK = 8, LIMIT = 24;
  function diff(A, B) {
    const w = W(), h = H(), bw = Math.floor(w / BLOCK), bh = Math.floor(h / BLOCK);
    const hot = new Uint8Array(bw * bh); let n = 0;
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let s = 0;
      for (let y = by * BLOCK; y < by * BLOCK + BLOCK; y += 2) for (let x = bx * BLOCK; x < bx * BLOCK + BLOCK; x += 2) {
        const i = (y * w + x) * 4;
        s += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
      }
      if (s / 48 > LIMIT) { hot[by * bw + bx] = 1; n++; }
    }
    // Connected runs of hot blocks; the biggest says how big a single change was.
    const seen = new Uint8Array(bw * bh), regions = [];
    for (let i = 0; i < hot.length; i++) {
      if (!hot[i] || seen[i]) continue;
      const stack = [i]; seen[i] = 1; let count = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      while (stack.length) {
        const j = stack.pop(), x = j % bw, y = (j / bw) | 0; count++;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy, k = Y * bw + X;
          if (X >= 0 && Y >= 0 && X < bw && Y < bh && hot[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
        }
      }
      // Image rows are bottom-up in readPixels; report top-down pixel boxes.
      regions.push({ share: count / (bw * bh), box: [x0 * BLOCK, h - (y1 + 1) * BLOCK, (x1 + 1) * BLOCK, h - y0 * BLOCK] });
    }
    regions.sort((p, q) => q.share - p.share);
    return { hotShare: n / (bw * bh), regions: regions.slice(0, 4) };
  }
  function census() {
    const c = a.crowd?.census?.() ?? {};
    const t = a.townTransport;
    return {
      crowd: { tier: c.tier, mid: c.mid, far: c.far, bodies: c.bodies, walkersNow: c.walkersNow, waiting: c.waiting, standIns: c.standIns, detailStep: c.detailStep },
      // a carded figure still waiting for any body is not drawn at all; one changing level keeps its old body
      humans: a.humans?.actors ? { actors: a.humans.actors.length, pending: a.humans.actors.filter(x => x.pending).length,
        bodiless: a.humans.actors.filter(x => !x.body && !x.disposed).length,
        bodilessNear: a.humans.actors.filter(x => !x.body && !x.disposed && x.distance < 40).map(x => [x.instance?.id ?? x.id ?? null, +(x.distance ?? -1).toFixed(1)]) } : null,
      transport: t?.pending ? { pending: t.pending() } : null,
      textures: r.info.memory.textures, geometries: r.info.memory.geometries,
      triangles: r.info.render.triangles,
    };
  }
  // What moves on its own clock. Hidden for the pop finder's second and third draws so
  // that a person taking a step is not read as the town changing; the clip keeps them.
  const MOVING = new Set(['humans', 'crowd', 'Grandstand audiences', 'town-transport', 'name-cards', 'traffic-cards',
    'trains-1871', 'town-animals-1871', 'fleet-1871', 'riding', 'house-doors', 'use-outline', 'flags',
    'parked-transport', 'standing-horses']);
  const MOVING_LIKE = /teamster|team|horse|wagon|carriage|cart|human|crowd|card|rider|driver/i;
  const seenMoving = new Set();
  const movingNow = () => {
    const list = [];
    for (const o of a.scene3d.children) {
      if (o.name === 'horse-railways-1871') { for (const c of o.children) if (!/^horse-railway:(roadbed|track)/.test(c.name)) list.push(c); }
      else if (MOVING.has(o.name) || MOVING_LIKE.test(o.name)) list.push(o);
    }
    for (const o of list) seenMoving.add((o.name || o.type).replace(/:\d+(:.*)?$/, '').replace(/:[a-z_]+$/, ''));
    return list;
  };
  const hideMoving = () => { const list = movingNow(), was = list.map(o => o.visible); for (const o of list) o.visible = false; return [list, was]; };
  const showMoving = ([list, was]) => list.forEach((o, i) => { o.visible = was[i]; });
  function target() { return route[leg]; }
  window.__walk = {
    reset(startLeg, direction) { leg = startLeg; dir = direction; prev = null; last = performance.now(); stuck = 0; },
    // [east, north, ground, standing eye, camera height as drawn (T-3442 eases floor jumps there)]
    pose() { const s = a.walker.state; return [s.e, s.n, s.groundY, s.eyeY, a.camera.position.y]; },
    // One frame: walk the elapsed time toward the route, draw, read, and compare
    // the previous view against the town as it now stands.
    frame(opts) {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.25); last = now;
      let arrived = false, blocked = false;
      const tw = performance.now(), ms = {};
      if (opts.walk) {
        let remain = dt;
        while (remain > 1e-6) {
          const step = Math.min(remain, 0.05); remain -= step;
          const s = a.walker.state, [te, tn] = target();
          const d = Math.hypot(te - s.e, tn - s.n);
          if (d < 0.6) {
            const next = leg + dir;
            if (next < 0 || next >= route.length) { arrived = true; break; }
            leg = next; continue;
          }
          a.walker.teleport({ yaw_deg: Math.atan2(te - s.e, tn - s.n) * 180 / Math.PI, pitch_deg: opts.pitch });
          const e0 = s.e, n0 = s.n;
          a.walker.update(step, intent);
          if (Math.hypot(s.e - e0, s.n - n0) < a.walkBudget.speed * step * 0.2) { stuck += step; blocked = true; }
          else stuck = 0;
          if (stuck > 1) {   // recorded and stepped past, never silently
            const k = Math.min(1, 0.8 / d);
            a.walker.teleport({ local_e: s.e + (te - s.e) * k, local_n: s.n + (tn - s.n) * k, yaw_deg: Math.atan2(te - s.e, tn - s.n) * 180 / Math.PI, pitch_deg: opts.pitch });
            stuck = 0;
          }
        }
      } else if (opts.yaw != null) {
        a.walker.teleport({ yaw_deg: opts.yaw, pitch_deg: opts.pitch });
      }
      const t0 = performance.now(); ms.walk = t0 - tw;
      a.step();
      const stepMs = performance.now() - t0;
      let tk = performance.now();
      const lap = k => { const t = performance.now(); ms[k] = +(t - tk).toFixed(1); tk = t; };
      const jpeg = opts.jpeg ? r.domElement.toDataURL('image/jpeg', opts.jpeg) : null;
      lap('jpeg');
      a.camera.updateMatrixWorld();
      const pos = a.camera.position.clone(), quat = a.camera.quaternion.clone();
      const was = hideMoving();
      r.render(a.scene3d, a.camera);
      const pixels = read();
      lap('still');
      let change = null, againJpeg = null;
      if (prev) {
        a.camera.position.copy(prev.pos); a.camera.quaternion.copy(prev.quat); a.camera.updateMatrixWorld();
        r.render(a.scene3d, a.camera);
        const again = read();
        lap('again');
        change = diff(prev.pixels, again);
        lap('diff');
        if (change.regions[0]?.share >= opts.area) againJpeg = r.domElement.toDataURL('image/jpeg', 0.9);
        a.camera.position.copy(pos); a.camera.quaternion.copy(quat); a.camera.updateMatrixWorld();
      }
      showMoving(was);
      const prevJpeg = againJpeg ? encode(prev.pixels) : null;
      prev = { pixels, pos, quat };
      ms.walk = +ms.walk.toFixed(1);
      return { dt, stepMs, ms, arrived, blocked, leg, pose: this.pose(), sun: a.world.sunTime,
        detail: a.detail, census: census(), change, jpeg, againJpeg, prevJpeg: againJpeg ? prevJpeg : null };
    },
  };
  void THREE_V; void THREE_Q;
  window.__walk.moving = () => [...seenMoving];
  window.__walk.top = () => a.scene3d.children.map(o => o.name || o.type);
  return { detail: a.detail, size: [W(), H()], sun: a.world.sunTime, date: a.world.sunDate,
    speed: a.walkBudget.speed, gpu: (() => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL); })() };
}

// ---- driver --------------------------------------------------------------- //

const dataUrl = (s, file) => fs.writeFileSync(file, Buffer.from(s.split(',')[1], 'base64'));

async function walkLeg(page, opts, dir, name, { startLeg, direction }) {
  const fdir = path.join(dir, 'frames', name), find = path.join(dir, 'findings', name);
  fs.mkdirSync(fdir, { recursive: true }); fs.mkdirSync(find, { recursive: true });
  await page.evaluate(([l, d]) => window.__walk.reset(l, d), [startLeg, direction]);
  const rows = [];
  const started = Date.now();
  for (let i = 0; i < opts.limit; i++) {
    const f = await page.evaluate(o => window.__walk.frame(o), { walk: true, pitch: 2, jpeg: opts.jpeg, area: opts.area });
    const t = rows.length ? rows.at(-1).t + f.dt : 0;
    const stamp = String(rows.length).padStart(5, '0');
    if (f.jpeg) dataUrl(f.jpeg, path.join(fdir, stamp + '.jpg'));
    if (f.againJpeg) {
      dataUrl(f.prevJpeg, path.join(find, stamp + '-before.jpg'));
      dataUrl(f.againJpeg, path.join(find, stamp + '-after.jpg'));
    }
    delete f.jpeg; delete f.againJpeg; delete f.prevJpeg;
    rows.push({ i: rows.length, t: +t.toFixed(3), ...f });
    fs.appendFileSync(path.join(dir, name + '.rows.jsonl'), JSON.stringify(rows.at(-1)) + '\n');   // kept if the page dies
    if (rows.length % 100 === 0) console.log(name, rows.length, f.pose.map(v => v?.toFixed?.(1)).join(' '), `${((Date.now() - started) / 1000).toFixed(0)} s`);
    if (f.arrived) break;
  }
  return rows;
}

async function turn(page, opts, from, to, frames = 12) {
  for (let i = 1; i <= frames; i++) {
    await page.evaluate(o => window.__walk.frame(o), { walk: false, yaw: from + (to - from) * i / frames, pitch: 2, area: opts.area });
  }
}

function clip(dir, name) {
  const frames = path.join(dir, 'frames', name);
  if (!fs.existsSync(frames) || !fs.readdirSync(frames).length) return null;
  const out = path.join(dir, 'clips', name + '.mp4');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '8', '-i', path.join(frames, '%05d.jpg'),
      '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', out]);
    return out;
  } catch { return null; }
}

const sceneNames = page => page.evaluate(() => ({ hidden: window.__walk.moving(), top: window.__walk.top() }));

async function settle(page, ms = 20000) {
  await page.evaluate(async ms => {
    const a = window.__chicago4d, until = performance.now() + ms;
    let stable = 0, prev = '';
    while (performance.now() < until && stable < 8) {
      a.step();
      await new Promise(r => setTimeout(r, 150));
      const key = [a.renderer.info.memory.textures, a.renderer.info.memory.geometries, a.heldStreetsPending?.() ?? 0].join('/');
      stable = key === prev ? stable + 1 : 0; prev = key;
    }
  }, ms);
}

async function session(browser, server, opts, kind) {
  const mobile = kind === 'light';
  const viewport = mobile ? { width: 390, height: 780 } : { width: 1280, height: 800 };
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  page.setDefaultTimeout(600_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // --build-slice: the carded figures are built a few ms each animation frame (humans.js BUILD_SLICE_MS);
  // a software renderer draws a frame every few seconds here, so without a larger slice none of them
  // ever gets a body (T-4107 sets CHICAGO_BUILD_SLICE_MS for the memory walk for the same reason).
  await page.addInitScript(slice => {
    localStorage.setItem('chicago4d.help.seen', '1');
    if (slice) globalThis.CHICAGO_BUILD_SLICE_MS = slice;
  }, opts.buildSlice);
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${server.address().port}/1871/?seed=${opts.seed}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900_000, polling: 500 });
  const bootMs = Date.now() - t0;
  await page.evaluate(() => { window.__chicago4d.renderer.setAnimationLoop(null); });
  if (await page.$('#home-roam')) await page.click('#home-roam').catch(() => {});
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('button')) if (/got it|dismiss/i.test(b.textContent ?? '')) b.click();
    document.exitPointerLock?.();
    const style = document.createElement('style');
    style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
    document.head.append(style);
  });
  const info = await page.evaluate(install, ROUTE);
  return { ctx, page, errors, info: { ...info, bootMs, viewport } };
}

// One page can walk both legs, or (to share a slow software GPU across processes) one of them;
// a back leg walked alone starts settled at the bridge as the out leg ends there.
async function outAndBack(page, opts, dir, label, between) {
  const res = { out: null, back: null };
  const at = async ([e, n], yaw) => {
    await page.evaluate(([e, n, yaw]) => window.__chicago4d.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: 2 }), [e, n, yaw]);
    await settle(page);
  };
  if (opts.legs.includes('out')) {
    await at(ROUTE[0], 0);
    res.out = await walkLeg(page, opts, dir, label + '-out', { startLeg: 1, direction: 1 });
  } else await at(ROUTE.at(-1), 0);
  if (opts.legs.includes('back')) {
    await between?.();
    await turn(page, opts, 0, 180);
    res.back = await walkLeg(page, opts, dir, label + '-back', { startLeg: ROUTE.length - 2, direction: -1 });
  }
  return res;
}

function summarize(rows, area) {
  if (!rows) return null;
  const findings = rows.filter(r => r.change?.regions?.[0]?.share >= area).map(r => ({
    i: r.i, t: r.t, pose: r.pose, share: +r.change.regions[0].share.toFixed(4), box: r.change.regions[0].box,
    hotShare: +r.change.hotShare.toFixed(4), crowd: r.census.crowd }));
  const ms = rows.map(r => r.stepMs).sort((x, y) => x - y);
  const eye = rows.map(r => r.pose[4]);
  let jump = { at: null, m: 0 };
  for (let i = 1; i < rows.length; i++) {
    const d = Math.abs(eye[i] - eye[i - 1]);
    if (d > jump.m) jump = { at: rows[i].t, i, m: +d.toFixed(3) };
  }
  return { frames: rows.length, seconds: rows.at(-1)?.t ?? 0, blockedFrames: rows.filter(r => r.blocked).length,
    stepMs: { median: ms[ms.length >> 1], p95: ms[Math.floor(ms.length * 0.95)] }, largestEyeStep: jump,
    findings };
}

async function main() {
  const opts = args();
  if (!fs.existsSync(path.join(opts.root, '1871/index.html'))) throw Error('Publish first: ' + opts.root);
  fs.mkdirSync(opts.out, { recursive: true });
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const server = await serve(opts.root);
  const browser = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
    executablePath: process.env.PW_EXECUTABLE || undefined });
  const report = { ticket: 'T-4534', route: ROUTE_ID, points: ROUTE, date: new Date().toISOString(), seed: opts.seed,
    area: opts.area, passes: {} };
  const save = () => fs.writeFileSync(path.join(opts.out, 'trace.json'), JSON.stringify(report, null, 1));
  try {
    if (opts.passes.includes('light')) {
      const s = await session(browser, server, opts, 'light');
      const { out, back } = await outAndBack(s.page, opts, opts.out, 'light');
      report.passes.light = { info: s.info, scene: await sceneNames(s.page), errors: s.errors, out: summarize(out, opts.area), back: summarize(back, opts.area), rows: { out, back } };
      save(); await s.ctx.close();
    }
    if (opts.passes.includes('full') || opts.passes.includes('switch')) {
      const s = await session(browser, server, opts, 'full');
      if (opts.passes.includes('full')) {
        const { out, back } = await outAndBack(s.page, opts, opts.out, 'full');
        report.passes.full = { info: s.info, scene: await sceneNames(s.page), errors: [...s.errors], out: summarize(out, opts.area), back: summarize(back, opts.area), rows: { out, back } };
        save();
      }
      if (opts.passes.includes('switch')) {
        // Warm switch: Light out from the start, Full back from the bridge. Each switch is
        // also recorded from a held pose, frame by frame, to time what changes and when.
        const held = async (level, name) => {
          const hdir = path.join(opts.out, 'frames', name); fs.mkdirSync(hdir, { recursive: true });
          const rows = [];
          for (let i = 0; i < 40; i++) {
            if (i === 4) await s.page.evaluate(l => window.__chicago4d.setDetail(l), level);
            const f = await s.page.evaluate(o => window.__walk.frame(o), { walk: false, pitch: 2, jpeg: opts.jpeg, area: 1 });
            dataUrl(f.jpeg, path.join(hdir, String(i).padStart(5, '0') + '.jpg'));
            delete f.jpeg; delete f.againJpeg; delete f.prevJpeg;
            rows.push(f);
            await new Promise(r => setTimeout(r, 120));
          }
          return rows;
        };
        await s.page.evaluate(([e, n]) => window.__chicago4d.walker.teleport({ local_e: e, local_n: n, yaw_deg: 0, pitch_deg: 2 }), ROUTE[0]);
        await settle(s.page);
        const toLight = await held('light', 'switch-held-to-light');
        let toFull;
        const { out, back } = await outAndBack(s.page, opts, opts.out, 'switch', async () => { toFull = await held('full', 'switch-held-to-full'); });
        report.passes.switch = { info: s.info, scene: await sceneNames(s.page), errors: s.errors, out: summarize(out, opts.area), back: summarize(back, opts.area),
          held: { toLight, toFull }, rows: { out, back } };
        save();
      }
      await s.ctx.close();
    }
  } finally {
    save();
    await browser.close();
    server.close();
  }
  for (const name of fs.existsSync(path.join(opts.out, 'frames')) ? fs.readdirSync(path.join(opts.out, 'frames')) : []) {
    const c = clip(opts.out, name);
    if (c) console.log('clip', c);
  }
  for (const [name, p] of Object.entries(report.passes)) {
    for (const leg of ['out', 'back']) {
      const s = p[leg];
      if (!s) continue;
      console.log(name, leg, `${s.frames} frames, ${s.seconds.toFixed(1)} s, step ${s.stepMs.median?.toFixed(0)}/${s.stepMs.p95?.toFixed(0)} ms, blocked ${s.blockedFrames}, eye step ${s.largestEyeStep.m} m, findings ${s.findings.length}`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
