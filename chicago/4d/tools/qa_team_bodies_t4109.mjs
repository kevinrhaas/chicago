#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4109 (the owner, 2026-12-08: "a person walks through a horse ... fix people walking through
// horses overall"): film a street where a team drives through people on foot, with the rule off
// (the before: the same town, team-bodies.js `enabled = false`) and on, and count every frame
// where a drawn body overlaps a horse, its pole or the vehicle it draws.
//
//   QA_OUT=/tmp/t4109 QA_YEAR=1871 node tools/qa_team_bodies_t4109.mjs        (QA_DESKTOP=1 for 1280x720)
//   QA_YEAR=1904 for a Prairie Avenue carriage pass. QA_SECONDS (default 12), QA_FPS (default 24).
//
// Time is virtual (performance.now advances 1/fps a frame), so the teams and people move at their
// true pace however long a frame takes to draw. A body "overlaps" when its centre is within
// BODY_M of a team's envelope (the row's own: horses, pole and vehicle, no margin): a body's
// half-width less a little, so a coat brushing a flank is not counted and a body inside it is.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 't4109');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP, YEAR = process.env.QA_YEAR || '1871';
const SECONDS = +(process.env.QA_SECONDS || 12), FPS = +(process.env.QA_FPS || 24);
const PASSES = (process.env.QA_PASSES || 'before,after').split(',');
const BODY_M = 0.22;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try {
    if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...a);
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const viewport = desktop ? { width: 1280, height: 720 } : { width: 390, height: 780 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(1_800_000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${YEAR}-${desktop ? 'desktop' : 'phone'}`;
await page.addInitScript(() => {
  localStorage.setItem('chicago4d.entered', '1');
  localStorage.setItem('chicago4d.help.seen', '1');
  localStorage.setItem('chicago4d.tour.done', '1');
  localStorage.setItem('chicago4d.hintsSeen', JSON.stringify(['jaunt', 'jump', 'reconstructed', 'interact', 'follow']));
  const realNow = performance.now.bind(performance);
  let frozen = null, offset = 0;
  performance.now = () => (frozen ?? realNow() + offset);
  window.__film = { freeze() { frozen = realNow() + offset; }, advance(ms) { frozen += ms; },
    release() { if (frozen != null) { offset = frozen - realNow(); frozen = null; } } };
});
const frames = (n, ms = 1000 / FPS) => page.evaluate(({ n, ms }) => { for (let i = 0; i < n; i++) { window.__film.advance(ms); window.__chicago4d.step(); } }, { n, ms });
const look = (e, n, te, tn, pitch = -6) => page.evaluate(({ e, n, te, tn, pitch }) => {
  const yaw = ((Math.atan2(te - e, tn - n) * 180) / Math.PI + 360) % 360;
  window.__chicago4d.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: pitch });
}, { e, n, te, tn, pitch });

/** In the page: every drawn body near a team, and which overlap one (centre within r of its envelope). */
const MEASURE = `(() => {
  const api = window.__chicago4d, r = ${BODY_M};
  const teams = [...(api.townTransport?.bodies?.() ?? []), ...(api.horseRailway?.bodies?.() ?? []), ...(api.riding?.bodies?.() ?? [])];
  const people = [];
  const seen = new Set();
  const drawn = (a) => a && !a.disposed && !a.indoors && a.root?.visible !== false && (a.inRange ?? true);
  for (const a of [...(api.humans?.actors ?? []), ...(api.fireScenes?.cast ?? []), ...(api.jauntStage?.cast ?? [])]) {
    if (!drawn(a) || seen.has(a) || a.standY != null || a.tow || a.state === 'seated' || a.mounted) continue;
    if (api.humans?.external?.(a.personId) === a) continue;
    seen.add(a);
    people.push({ id: a.id, e: a.e + (a.spaceE ?? 0), n: a.n + (a.spaceN ?? 0), kind: 'figure' });
  }
  for (const t of teams) for (const p of api.crowd?.near?.(t.e, t.n, 12) ?? []) if (p.fade > 0.5) people.push({ id: p.key, e: p.e, n: p.n, kind: 'crowd' });
  const hits = [];
  const ids = new Set();
  for (const t of teams) {
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw), [x0, z0, x1, z1] = t.env;
    for (const p of people) {
      const de = p.e - t.e, dn = p.n - t.n;
      if (Math.abs(de) > 12 || Math.abs(dn) > 12) continue;
      const x = c * de + s * dn, z = s * de - c * dn;
      if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) { const k = p.id + '|' + t.id; if (!ids.has(k)) { ids.add(k); hits.push({ who: p.id, kind: p.kind, team: t.id, x: +x.toFixed(2), z: +z.toFixed(2) }); } }
    }
  }
  const near = people.filter((p) => teams.some((t) => Math.hypot(p.e - t.e, p.n - t.n) < 10)).length;
  return { teams: teams.length, moving: api.teamBodies?.stats?.moving ?? null, near, hits };
})()`;

/** In the page: a staged crossing. Before the first frame, the free people on foot of the town's own
 * figures (not a stage's; at most 8) are set down beside the road ahead of the followed team, each
 * where a walk across at 1.3 m/s brings them to its middle as the team gets there, on alternate
 * sides, and sent across. With the rule off they walk through it; on, they wait or step aside. The
 * same people, places and instants in both passes (virtual time). */
const INJECT = (teamJs) => `(() => { const api = window.__chicago4d; const b = ${teamJs}; if (!b) return 0;
  const W = window.__t4109cross ??= { sent: new Map(), k: 0, prev: null }; W.k++;
  if (W.prev && Math.hypot(b.e - W.prev.e, b.n - W.prev.n) < 6) W.v = Math.hypot(b.e - W.prev.e, b.n - W.prev.n) * ${FPS};
  W.prev = { e: b.e, n: b.n };
  if (W.k !== 2) return 0;
  const v = Math.max(1, W.v ?? 3);
  const fe = Math.sin(b.yaw), fn = -Math.cos(b.yaw), se = -fn, sn = fe;
  const fixedish = (a) => a.tow || a.mounted || a.state === 'seated' || a.disposed || a.posture?.motion || a.borne;
  // The town's own figures first, then (the fire night) the street scene's people on foot.
  const pool = [...(api.humans?.actors ?? []), ...(api.fireScenes?.cast ?? [])];
  const free = [...new Set(pool)].filter((a) => !fixedish(a) && a.standY == null && !a.indoors && api.humans?.external?.(a.personId) !== a).slice(0, 8);
  let sent = 0;
  free.forEach((a, i) => {
    const A = 7 + i * 2.2, t = A / v, side = i % 2 ? 1 : -1;
    const start = Math.min(14, Math.max(2.5, 1.3 * t));
    const pe = b.e + fe * A, pn = b.n + fn * A;
    a.indoors = false; a.standY = null; a.spaceE = 0; a.spaceN = 0;
    a.e = pe + se * side * start; a.n = pn + sn * side * start;
    if (a.walkPath([{ e: a.e, n: a.n }, { e: pe - se * side * 7, n: pn - sn * side * 7 }])) { W.sent.set(a.id, i); sent++; }
  });
  W.staged = sent;
  return sent; })()`;

async function film(name, pose, { track = null, team = null } = {}) {
  const dir = path.join(out, `${tag}-${name}`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const n = Math.round(SECONDS * FPS);
  const rows = [];
  let overlapFrames = 0, nearMax = 0;
  for (let k = 0; k < n; k++) {
    if (track) await page.evaluate(track);
    else await look(...pose);
    if (team) await page.evaluate(INJECT(team));
    if (process.env.QA_TRACE) { const tr = await page.evaluate((key) => { const api = window.__chicago4d;
      const all = [...(api.humans?.actors ?? []), ...(api.fireScenes?.cast ?? [])].filter((a) => String(a.id).includes(key));
      const tb = api.teamBodies;
      return all.map((a) => ({ id: a.id, e: +a.e.toFixed(2), n: +a.n.toFixed(2), se: +(a.spaceE ?? 0).toFixed(2), sn: +(a.spaceN ?? 0).toFixed(2), st: a.state, wf: a.waitingFor ?? null, gw: !!a.givingWay, staged: !!a.staged, sy: a.standY,
        clear: tb?.clearOf?.(a.e + (a.spaceE ?? 0), a.n + (a.spaceN ?? 0), 0.25)?.map((q) => [+q.e.toFixed(1), +q.n.toFixed(1)]) ?? null,
        stuck: (api.spacing?.inTeamsWay?.() ?? []).some((x) => x.id === a.id),
        teams: (tb?.list ?? []).filter((b) => Math.hypot(b.e - a.e, b.n - a.n) < 12).map((b) => ({ id: b.id, v: +b.v.toFixed(2), m: b.moving })) })); }, process.env.QA_TRACE);
      if (tr.length) log('  trace', k, JSON.stringify(tr)); }
    if (team && k % 48 === 0) log('  probe', JSON.stringify(await page.evaluate((teamJs) => { const api = window.__chicago4d; const b = eval(teamJs);
      const as = api.humans?.actors ?? [];
      const rows = as.map((a) => ({ id: a.id, d: b ? Math.round(Math.hypot(a.e - b.e, a.n - b.n)) : null, st: a.state, vis: !!a.root?.visible, inR: a.inRange, ind: !!a.indoors, sy: a.standY })).sort((p, q) => p.d - q.d).slice(0, 6);
      return { b: b && { id: b.id, e: Math.round(b.e), n: Math.round(b.n) }, actors: as.length, rows, sent: window.__t4109cross?.sent?.size }; }, team)));
    const res = await page.evaluate(({ ms, MEASURE }) => {
      window.__film.advance(ms); window.__chicago4d.step();
      const m = eval(MEASURE);
      return { m, img: window.__chicago4d.renderer.domElement.toDataURL('image/jpeg', 0.9) };
    }, { ms: 1000 / FPS, MEASURE });
    fs.writeFileSync(path.join(dir, `${String(k).padStart(4, '0')}.jpg`), Buffer.from(res.img.split(',')[1], 'base64'));
    rows.push({ k, ...res.m });
    if (res.m.hits.length) overlapFrames++;
    nearMax = Math.max(nearMax, res.m.near);
    if (k % 48 === 0) log(`  ${name}: frame ${k}/${n}, teams ${res.m.teams}, people near ${res.m.near}, overlaps so far ${overlapFrames}`);
  }
  let mp4 = null;
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-an', '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p', '-crf', '24', '-preset', 'medium', '-movflags', '+faststart', path.join(out, `${tag}-${name}.mp4`)]);
    mp4 = path.join(out, `${tag}-${name}.mp4`);
  } catch (e) { log('  ffmpeg:', String(e).slice(0, 120)); }
  fs.writeFileSync(path.join(out, `${tag}-${name}.json`), JSON.stringify({ name, frames: n, overlapFrames, nearMax, rows }, null, 1));
  log(`${name}: ${n} frames, ${overlapFrames} with a body in a team (people within 10 m of a team at most ${nearMax}) → ${mp4}`);
  return { overlapFrames, nearMax, rows };
}

const summary = { tag, passes: {} };
let wantSet = false;
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${YEAR}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1_800_000, polling: 2000 });
  log('ready');
  if (YEAR === '1871') {
    await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
    await page.click('#welcome-fire');
    await page.waitForSelector('.fire-clock', { timeout: 600000, state: 'attached' });
  } else {
    await page.evaluate(async () => { const api = window.__chicago4d;
      for (let i = 0; i < 40 && api.welcome?.state !== 'world'; i++) { try { api.welcome?.enter?.('spawn'); } catch {} await new Promise(r => setTimeout(r, 500)); } });
  }
  await page.evaluate(() => { document.exitPointerLock?.(); window.__chicago4d.renderer.setAnimationLoop(null);
    const st = document.createElement('style'); st.textContent = 'body > *:not(#view):not(canvas) { visibility: hidden !important; }'; document.head.append(st); });
  await page.evaluate(() => window.__film.freeze());
  for (const pass of PASSES) {
    await page.evaluate((on) => { if (window.__chicago4d.teamBodies) window.__chicago4d.teamBodies.enabled = on; window.__t4109pick = null; window.__t4109cross = null; }, pass !== 'before');
    if (YEAR === '1871') {
      // The fire night's street ahead of the front (T-3816, T-3830): at half past eleven an engine
      // and its hose carriage come down Franklin Street by Parmelee's stables through the people
      // fleeing and the sightseers, as the site's firemen film had them (T-4104). The camera
      // rides beside the steamer, a little ahead of its horses, off the ground (so no team waits
      // for the visitor), looking back at its team.
      await page.evaluate(() => { const s = document.querySelector('.fire-clock-moments'); s.value = 'parmelee'; s.dispatchEvent(new Event('change', { bubbles: true }));
        const b = document.querySelector('.fire-clock'); if (b?.dataset.running === 'yes') b.querySelector('.fire-clock-play').click(); });
      const V = { e: 212.8, n: -950.4 };
      await look(V.e, V.n, V.e, V.n + 40, -3);
      // The street's teams (fire-scenes.js MOVERS: an engine, an express wagon, a runaway, a loaded
      // cart): the first one under way near the visitor is followed, an engine first.
      const steamer = `(() => { const s = window.__chicago4d.fireRoam?.scenes; const ts = (s?.teams ?? []).filter((t) => !t.hidden && Number.isFinite(t.e) && Number.isFinite(t.heading));
        const pick = window.__t4109pick; const held = pick ? ts.find((t) => (t.team ?? t.mover) === pick) : null;
        if (held) return held;
        const want = window.__t4109want;
        const best = ts.filter((t) => !want || t.mover === want).map((t) => ({ t, d: Math.hypot(t.e - ${V.e}, t.n - ${V.n}) - (t.body === 'steamer' ? 40 : 0) })).sort((a, b) => a.d - b.d)[0]?.t ?? null;
        return best; })()`;
      let found = null;
      for (let i = 0; i < 600 && !found; i++) {
        // A quarter second a frame while waiting (a drawn frame is seconds in software).
        await frames(4, 250);
        const t = await page.evaluate((js) => eval(js), steamer);
        // The after pass follows the same kind of team as the before pass did (the same street, later).
        if (t && Math.hypot(t.e - V.e, t.n - V.n) < 150 && (t.body === 'steamer' || i > 30 || wantSet)) found = t;
        if (i % 10 === 9) log(`${pass}: waiting for an engine`, JSON.stringify(t), JSON.stringify(await page.evaluate(() => { const s = window.__chicago4d.fireRoam?.scenes; return { plan: s?.plan, clock: s?.clock, teams: (s?.teams ?? []).map((t) => [t.body, t.mover, t.e, t.n]) }; })));
      }
      log(`${pass}: team at`, JSON.stringify(found));
      await page.evaluate((f) => { window.__t4109pick = f ? (f.team ?? f.mover) : null; if (f) window.__t4109want = f.mover; }, found);
      if (found) wantSet = true;
      const track = `(() => { const api = window.__chicago4d; const t = ${steamer}; if (!t) return;
        const h = (t.heading ?? 0) * Math.PI / 180, fe = Math.sin(h), fn = Math.cos(h), re = fn, rn = -fe;
        const e = t.e + fe * 10 + re * 4.2, n = t.n + fn * 10 + rn * 4.2;
        const te = t.e + fe * 3.5, tn = t.n + fn * 3.5;
        api.setFly(true);
        api.walker.teleport({ local_e: e, local_n: n, altitude_m: 2.4, yaw_deg: ((Math.atan2(te - e, tn - n) * 180) / Math.PI + 360) % 360, pitch_deg: -5 }); })()`;
      const team = `(() => { const t = ${steamer}; if (!t) return null; const all = [...(api.townTransport?.bodies?.() ?? []), ...(api.horseRailway?.bodies?.() ?? [])];
        return all.map((x) => ({ x, d: Math.hypot(x.e - t.e, x.n - t.n) })).sort((p, q) => p.d - q.d)[0]?.x ?? null; })()`;
      summary.passes[pass] = await film(pass, null, { track, team });
    } else {
      // 1904: the Pullman carriage's north loop along Prairie Avenue, the camera on the walk beside it.
      // The team followed is the one that moved furthest in two seconds (a carriage under way).
      for (let i = 0; i < 60; i++) {
        await frames(4, 250);
        const ok = await page.evaluate(() => (window.__chicago4d.townTransport?.bodies?.() ?? []).length);
        if (ok) { await frames(8, 250); break; }
      }
      const before = await page.evaluate(() => Object.fromEntries((window.__chicago4d.townTransport?.bodies?.() ?? []).map((b) => [b.id, [b.e, b.n]])));
      await frames(Math.round(FPS * 2));
      const pick = await page.evaluate((before) => { const all = window.__chicago4d.townTransport?.bodies?.() ?? [];
        const best = all.map((b) => ({ b, d: before[b.id] ? Math.hypot(b.e - before[b.id][0], b.n - before[b.id][1]) : 0 })).sort((p, q) => q.d - p.d)[0];
        window.__t4109pick = best?.b.id ?? null; return best ? { id: best.b.id, moved: best.d, of: all.length } : null; }, before);
      log(`${pass}: following`, JSON.stringify(pick));
      const body = `((api.townTransport?.bodies?.() ?? []).find((x) => x.id === window.__t4109pick) ?? null)`;

      const track = `(() => { const api = window.__chicago4d; const b = ${body}; if (!b) return;
        const fe = Math.sin(b.yaw), fn = -Math.cos(b.yaw);
        const e = b.e + fe * 9 + fn * 5, n = b.n + fn * 9 - fe * 5;
        api.setFly(true);
        api.walker.teleport({ local_e: e, local_n: n, altitude_m: 2.4, yaw_deg: ((Math.atan2(b.e - e, b.n - n) * 180) / Math.PI + 360) % 360, pitch_deg: -4 }); })()`;
      summary.passes[pass] = await film(pass, null, { track, team: body });
    }
  }
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
summary.errors = errors;
fs.writeFileSync(path.join(out, `${tag}-summary.json`), JSON.stringify({ ...summary, passes: Object.fromEntries(Object.entries(summary.passes).map(([k, v]) => [k, { overlapFrames: v.overlapFrames, nearMax: v.nearMax }])) }, null, 1));
log(JSON.stringify({ tag, passes: Object.fromEntries(Object.entries(summary.passes).map(([k, v]) => [k, v.overlapFrames])), errors: errors.slice(0, 4) }));
process.exit(errors.length ? 1 : 0);
