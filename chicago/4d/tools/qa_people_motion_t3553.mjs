#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 — a motion audit of the people a visitor sees: every jaunt stop of a scene (and the
// free town at a few hours), played frame by frame on a fixed clock, with each drawn person
// checked for the things a real person does not do.
//
//   jump    moved further in one frame than a running person can (MAX_M_S, plus a margin)
//   rise    went up or down more than RISE_M in one frame while drawn (a hop, a sink)
//   spin    turned more than SPIN_DEG in one frame while drawn and within SPIN_NEAR_M
//   pop     appeared or vanished in one frame (seen weight >= 0.8 to <= 0.1, or back),
//           within POP_NEAR_M of the eye: a whole figure, a middle-tier body or a card
//   inside  drawn standing deep inside a building's footprint (the router's walls, at the
//           figure and all four points INSIDE_PROBE_M round it)
//   water   drawn standing in open water (unless the stage wades them)
//   overlap two drawn whole figures nearer than OVERLAP_M (each pair once a run of frames)
//   glide   moving faster than GLIDE_M_S with the standing feet (gait idle) for GLIDE_FRAMES
//   tread   walking legs (gait walk) with the body all but still for TREAD_FRAMES (a treadmill)
//
// The app's own animation loop is stopped and THREE.Clock is scripted, so every frame is
// exactly FRAME_S long and only this harness advances time; the canvas is drawn only every
// DRAW_EVERY frames (motion does not depend on it), which is what makes a whole scene's
// jaunts fit in a run on a software GPU.
//
//   QA_SCENE=1835 QA_JAUNTS=all QA_OUT=/tmp/motion node tools/qa_people_motion_t3553.mjs
//   QA_JAUNTS=an-evening-stroll,letter-home   QA_STOPS=1,2   QA_SECONDS=10   QA_TOWN=10.5,15
//   SMOKE_ROOT=../../site/4d  (the published tree instead of the source tree)
//   QA_DETAIL=light  QA_FPS=15  (a heavy scene on a software GPU: fewer, longer frames)
//
// Writes <out>/<scene>-motion.json (every event, with where and when) and prints one line a
// stop. Exit 1 on page errors only: the events are findings to read, not a gate.
//
// T-4329 (People H44): each run also records a trace (every drawn person within POP_NEAR_M:
// place, seen weight, tier and LOD, look, gait phase; the bones of the QA_POSE_N nearest whole
// figures; the signed gap of every near pair; the resident face page) and sorts it with
// tools/people_motion_classify.mjs into the six phase-aware classes (slip, contact, pose,
// churn, substitution, timing), deterministic errors apart from art review, each with its
// failing frame and neighbours: run.classes in the report. QA_CLASSIFY=0 turns it off;
// QA_TRACE_OUT=1 also writes each run's trace beside the report. Shoes are not probed here
// (no shoe slip in a browser run); tools/qa_people_motion_cpu.mjs walks them on the CPU and is
// the gate. The clock is scripted, so `timing` here reads only gait phase, not frame pacing.
//
// T-4329, REPEATABLE (the Mac check, 2026-12-24: three identical runs of glessner-household-tour
// stops 1 and 2 gave 6, 1, 1 and 0, 0, 1 pose errors and different digests). A scripted
// THREE.Clock was not enough: levels, builds, route jobs and face pages landed at whichever frame
// the real clock reached first; human-days, crowd, route and the build queue budget their frame
// by performance.now(); load() stepped a frame each REAL second while bodies came in; and
// Math.random() was the browser's. So the run is now held in LOCKSTEP
// (tools/people_motion_lockstep.mjs, put in the page before it loads): from the moment the
// recorder takes over (before the world is entered, the people still held by the welcome),
// performance.now() and Date.now() are a virtual clock the recorder advances a frame at a time,
// Math.random() is seeded (the scene, then each run's label), requestAnimationFrame is delivered
// by the recorder, and after EVERY frame it steps the recorder waits until nothing it asked for is
// in flight (bodies being made or queued, prefetches, route jobs, face pages and skin sheets)
// before stepping the next. A frame's requests are therefore always answered before the next
// frame, on any machine. Each run reports `lockstep` (frames that could not be settled within
// QA_SETTLE_MS, what was still busy) and `classes.trace_digest` (the whole trace's fingerprint,
// besides the classifier's digest); identical runs must give identical digests.
//   QA_REPEAT=3   the whole run three times, in three browsers, and the digests compared per run
//                 (exit 1 when any differ)
//   QA_LOCKSTEP=0 the old free-running recorder, to compare   QA_SEED=<text> (default the scene)
// The cost of holding it: a frame now waits for its bodies, so a run reads motion as a machine
// that builds instantly draws it. A slow build's late swap is not what this measures
// (tools/measure_people_ready.mjs does that on a real GPU).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { classifyTrace } from './people_motion_classify.mjs';
import { installLockstep, traceDigest } from './people_motion_lockstep.mjs';
import { install, TH } from './people_motion_recorder.mjs';

const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const published = !!process.env.SMOKE_ROOT;
const site = published ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'people-motion-3553');
fs.mkdirSync(out, { recursive: true });
const SCENE = process.env.QA_SCENE || '1835';
const SECONDS = Number(process.env.QA_SECONDS) || 12;
const FPS = Number(process.env.QA_FPS) || 30, FRAME_S = 1 / FPS, DRAW_EVERY = Number(process.env.QA_DRAW_EVERY) || 15;
const BOOT_MS = Number(process.env.QA_BOOT_MS) || 900000;
const STOP_FILTER = process.env.QA_STOPS ? new Set(process.env.QA_STOPS.split(',').map(Number)) : null;
const TOWN = (process.env.QA_TOWN ?? '').split(',').filter(Boolean).map(Number);
const SHOTS = !!process.env.QA_SHOTS;
// QA_VIEWS="jaunt#stop=e,n,yaw,pitch;..." : after that stop's run, a picture from each view too
// (the eye moved there and back; the stop's figures as the run left them).
const VIEWS = (process.env.QA_VIEWS ?? '').split(';').filter(Boolean).map((x) => { const [k, v] = x.split('='); return [k, v.split(',').map(Number)]; });
// QA_TRACE=person,person: every frame's place, weight and tier of those people (and the crowd's read count, the day's hour).
const TRACE = (process.env.QA_TRACE ?? '').split(',').filter(Boolean);
// T-4329: the classifier's trace (on unless QA_CLASSIFY=0), and how many near figures' bones it keeps.
const CLASSIFY = process.env.QA_CLASSIFY !== '0', POSE_N = Number(process.env.QA_POSE_N ?? 4), TRACE_OUT = !!process.env.QA_TRACE_OUT;
// T-4329: lockstep (see the header) unless QA_LOCKSTEP=0; a frame's wait for its work gives up after QA_SETTLE_MS.
const LOCK = process.env.QA_LOCKSTEP !== '0', SEED = process.env.QA_SEED || SCENE, SETTLE_MS = Number(process.env.QA_SETTLE_MS) || 30000;
const REPEAT = Number(process.env.QA_REPEAT) || 1;

// T-4329: QA_REPEAT=n runs the whole recording n times, each in a browser of its own, and compares
// every run's digests (the classifier's and the trace's): a repeatable recorder gives one of each.
if (REPEAT > 1) {
  const reports = [];
  for (let i = 1; i <= REPEAT; i++) {
    const dir = path.join(out, `repeat-${i}`);
    console.log(`repeat ${i} of ${REPEAT} -> ${dir}`);
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { stdio: 'inherit', cwd: root, env: { ...process.env, QA_REPEAT: '1', QA_OUT: dir } });
    if (r.status !== 0) console.log(`  repeat ${i} exited ${r.status}`);
    try { reports.push(JSON.parse(fs.readFileSync(path.join(dir, `${SCENE}-motion.json`), 'utf8'))); } catch { reports.push(null); }
  }
  let differ = 0;
  const labels = [...new Set(reports.flatMap((r) => (r?.runs ?? []).map((x) => x.label)))];
  for (const label of labels) {
    const got = reports.map((r) => r?.runs?.find((x) => x.label === label)?.classes ?? null);
    const key = (c) => (c ? `${c.digest}/${c.trace_digest}` : 'missing');
    const same = new Set(got.map(key)).size === 1;
    if (!same) differ++;
    const pose = got.map((c) => c?.counts?.errors?.pose ?? '-').join(', ');
    console.log(`${same ? 'same' : 'DIFFERENT'}  ${label}: ${got.map(key).join('  ')}  (pose errors ${pose})`);
  }
  const summary = { scene: SCENE, repeats: REPEAT, lockstep: LOCK, runs: labels.length, differ };
  fs.writeFileSync(path.join(out, `${SCENE}-repeat.json`), JSON.stringify(summary, null, 1));
  console.log(`${SCENE}: ${labels.length} runs x ${REPEAT}: ${differ ? `${differ} DIFFER` : 'every digest the same'}`);
  process.exit(differ || reports.some((r) => !r) ? 1 : 0);
}

const jauntsDir = path.join(root, 'data/jaunts');
const allJaunts = fs.readdirSync(jauntsDir)
  .filter((f) => f.endsWith('.json') && !/-(adults|grades-[0-9-]+)\.json$/.test(f))
  .map((f) => { try { return JSON.parse(fs.readFileSync(path.join(jauntsDir, f), 'utf8')); } catch { return null; } })
  .filter((d) => d && String(d.scene) === SCENE && d.id);
const STAGE_MAX_S = Number(process.env.QA_STAGE_MAX_S) || 60;
const byId = new Map(allJaunts.map((d) => [d.id, d]));
/** The last beat's time of a stop's stage (s), or 0 when it has none. */
const stageSpan = (jaunt, stop) => {
  const d = byId.get(jaunt) ?? (() => { try { return JSON.parse(fs.readFileSync(path.join(jauntsDir, `${jaunt}.json`), 'utf8')); } catch { return null; } })();
  const st = d?.stops?.find((x) => x.id === stop)?.stage;
  if (!st) return 0;
  return Math.max(1, ...(st.cast ?? []).flatMap((c) => (c.beats ?? []).map((b) => Number(b.t) || 0)));
};
const want = (process.env.QA_JAUNTS ?? 'all') === 'all' ? allJaunts.map((d) => d.id)
  : process.env.QA_JAUNTS === 'none' ? [] : process.env.QA_JAUNTS.split(',');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  let p = path.join(site, decodeURIComponent(req.url.split('?')[0]));
  try {
    if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 1 });
// T-4329: the lockstep kit, dormant until the recorder holds it (install, below).
await context.addInitScript(installLockstep);
await context.addInitScript((detail) => {
  try { localStorage.setItem('chicago4d.reading.ages', JSON.stringify(['18+'])); } catch { /* none */ }
  // QA_DETAIL=light|balanced|full: the scene detail the visitor would have chosen in Settings.
  if (detail) try { localStorage.setItem('chicago4d.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('chicago4d.settings') || '{}'), detail })); } catch { /* none */ }
}, process.env.QA_DETAIL || '');
const page = await context.newPage(); page.setDefaultTimeout(BOOT_MS);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const report = { scene: SCENE, frame_s: FRAME_S, detail: process.env.QA_DETAIL || null, thresholds: TH,
  lockstep: LOCK ? { seed: SEED, settle_ms: SETTLE_MS } : null, runs: [] };


const settle = (ms) => new Promise((r) => setTimeout(r, ms));
const runFrames = async (label, seconds) => {
  const w0 = Date.now();
  await page.evaluate((l) => window.__chicago4d.__qaMotion.reset(l), label);
  const total = Math.round(seconds / FRAME_S);
  let stats = { drawn: 0, tracked: 0 };
  for (let k = 0; k < total; k += 30) {
    const s = await page.evaluate(([n, de]) => window.__chicago4d.__qaMotion.frames(n, de), [Math.min(30, total - k), DRAW_EVERY]);
    stats = { drawn: Math.max(stats.drawn, s.drawn), tracked: Math.max(stats.tracked, s.tracked) };
  }
  await page.evaluate(() => window.__chicago4d.__qaMotion.flush());
  const events = await page.evaluate(() => window.__chicago4d.__qaMotion.take());
  stats.cuts = await page.evaluate(() => window.__chicago4d.__qaMotion.cuts);
  // T-4329: frames held in lockstep, and any the recorder could not settle (then the run is not repeatable).
  const lockstep = await page.evaluate(() => window.__chicago4d.__qaMotion.lockstep);
  const tally = events.reduce((o, e) => { o[e.kind] = (o[e.kind] ?? 0) + 1; return o; }, {});
  console.log(`  ${label}: ${seconds} s in ${Math.round((Date.now() - w0) / 1000)} s; drawn ~${stats.drawn}, tracked ${stats.tracked}, cuts ${stats.cuts}; ${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(', ') || 'clean'}`);
  if (lockstep) console.log(`    lockstep: ${lockstep.frames} frames held${lockstep.unsettled ? `, ${lockstep.unsettled} NOT SETTLED (last: ${lockstep.why}); not repeatable` : ', every one settled'}`);
  if (SHOTS) {
    const url = await page.evaluate(() => { const a = window.__chicago4d; a.step(); return a.renderer.domElement.toDataURL('image/jpeg', 0.8); });
    fs.writeFileSync(path.join(out, `${SCENE}-${label.replace(/[^a-z0-9-]+/gi, '_')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  const traced = TRACE.length ? await page.evaluate(() => window.__chicago4d.__qaMotion.traced()) : null;
  // T-4329: the run's trace, classified phase-aware; errors apart from art review, each with its neighbours.
  let classes = null;
  if (CLASSIFY) {
    const frames = await page.evaluate(() => window.__chicago4d.__qaMotion.takeTrace());
    const trace = { hz: FPS, source: `${SCENE} ${label}${published ? ' (published)' : ''}`, frames };
    const r = classifyTrace(trace);
    classes = { counts: r.counts, digest: r.digest, trace_digest: traceDigest(frames), errors: r.errors.slice(0, 200), review: r.review.slice(0, 200), truncated: r.errors.length > 200 || r.review.length > 200 };
    const line = (k) => Object.entries(r.counts[k]).filter(([, n]) => n).map(([c, n]) => `${c} ${n}`).join(', ') || 'none';
    console.log(`    classes: errors ${line('errors')}; review ${line('review')}; digest ${classes.digest}, trace ${classes.trace_digest}`);
    if (TRACE_OUT) fs.writeFileSync(path.join(out, `${SCENE}-${label.replace(/[^a-z0-9-]+/gi, '_')}-trace.json`), JSON.stringify(trace));
  }
  report.runs.push({ label, ...stats, tally, events, ...(lockstep ? { lockstep } : {}), ...(classes ? { classes } : {}), ...(traced ? { traced } : {}) });
  fs.writeFileSync(path.join(out, `${SCENE}-motion.json`), JSON.stringify(report, null, 1));
};
// Walk the jaunt on to the next stop: the legs want frames, so step until the visitor is there.
const reach = async (label) => {
  for (let i = 0; i < 400; i++) {
    const phase = await page.evaluate(async () => {
      const a = window.__chicago4d;
      if (a.jaunts.state?.phase !== 'atStop') { a.jaunts.straight(); await a.__qaMotion.frames(3, 1000); }
      return a.jaunts.state?.phase;
    });
    if (phase === 'atStop') return true;
    if (['closing', 'outcome', 'ended', 'complete'].includes(phase)) return false;
    if (i % 80 === 79) console.log(`  ${label}: ${phase}`);
  }
  return false;
};
// Let the bodies near the eye load. Free-running, their GLBs came in over real time and a frame
// was stepped each real second meanwhile; in lockstep every frame already waits for what it asked
// for, so this steps frames (the same number on any machine) only until nobody near is unbuilt.
const load = async (label) => {
  for (let i = 0; i < 60; i++) {
    const waiting = await page.evaluate(async () => {
      const a = window.__chicago4d; await a.__qaMotion.frames(1, 1000);
      const figs = [...(a.humans?.actors ?? []), ...(a.jauntStage?.cast ?? [])];
      const town = (a.humans?.actors ?? []).filter((x) => x?.root && !x.disposed && !x.indoors && x.inRange && !x.body && (x.distance ?? 0) < 40).length;
      // A stage's cast, as tools/qa_jaunt_stage_t3553.mjs waits for it: every body in the scene made.
      const cast = (a.jauntStage?.cast ?? []).filter((x) => !(x.body || !x.root?.parent || x.indoors || (x.distance ?? 0) > 135)).length;
      return town + cast;
    });
    if (!waiting) break;
    if (!LOCK) await settle(1000);
  }
  // The stage played from its beginning, with its bodies made (the visitor's travel builds them);
  // T-4329: the chance it draws from begins again too.
  await page.evaluate((l) => { const a = window.__chicago4d; a.__qaMotion.seed(`stage:${l}`); if (a.jauntStage?.cast?.length) a.jaunts.replay?.(); }, label ?? '');
};

try {
  const url = published ? `/${SCENE}/` : `/renderers/web/index.html?year=${SCENE}`;
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${server.address().port}${url}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: BOOT_MS, polling: 1000 });
  const bootErr = await page.evaluate(() => window.__chicago4d.error);
  if (bootErr) throw new Error(`boot: ${bootErr}`);
  // T-4329: in lockstep the recorder takes the page over BEFORE the world is entered (the welcome
  // holds the people until then), so no frame of the town runs at the machine's own rate; the
  // welcome is then tried every 15 held frames instead of every half second.
  const args = [TH, FPS, CLASSIFY, POSE_N, LOCK, SEED, SETTLE_MS];
  if (LOCK) await page.evaluate(install, args);
  await page.evaluate(async (lock) => {
    const a = window.__chicago4d;
    for (let i = 0; i < 40 && a.welcome.state !== 'world'; i++) {
      a.welcome.enter('spawn');
      if (a.welcome.state === 'world') break;
      if (lock) await a.__qaMotion.frames(15, 1000); else await new Promise((r) => setTimeout(r, 500));
    }
  }, LOCK);
  console.log(`booted ${SCENE} in ${Math.round((Date.now() - t0) / 1000)} s; ${want.length} jaunts${LOCK ? `; lockstep, seed ${SEED}` : ''}`);
  if (!LOCK) await page.evaluate(install, args);
  if (TRACE.length) await page.evaluate((k) => window.__chicago4d.__qaMotion.trace(k), TRACE);
  for (const h of TOWN) {
    await page.evaluate((h) => window.__chicago4d.timeOfDay?.set?.(h), h);
    await load(`town@${h}`); await runFrames(`town@${h}`, SECONDS);
  }
  for (const id of want) {
    const ok = await page.evaluate((id) => { try { window.__chicago4d.jaunts.start(id, { mode: 'instantly' }); return true; } catch (e) { return String(e); } }, id);
    if (ok !== true) { console.log(`  ${id}: did not start (${ok})`); report.runs.push({ label: id, error: String(ok) }); continue; }
    if (!(await reach(`${id} start`))) { report.runs.push({ label: id, error: 'never reached the first stop' }); continue; }
    const count = await page.evaluate(() => window.__chicago4d.jaunts.state?.stops?.length ?? window.__chicago4d.jaunts.state?.visited?.length ?? 0);
    for (let s = 1; ; s++) {
      const stopId = await page.evaluate(() => { const st = window.__chicago4d.jaunts.state; return st?.visited?.[st.stopIndex]?.id ?? null; });
      // A staged stop is played until its last beat has had time to finish (its walks), up to STAGE_MAX_S.
      const staged = stageSpan(id, stopId);
      if (!STOP_FILTER || STOP_FILTER.has(s)) {
        await load(`${id}#${s}:${stopId}`); await runFrames(`${id}#${s}:${stopId}`, staged ? Math.min(STAGE_MAX_S, Math.max(SECONDS, staged + 8)) : SECONDS);
        for (const [k, v] of VIEWS.filter(([k]) => k === `${id}#${s}`)) {
          const url = await page.evaluate(async (v) => {
            const a = window.__chicago4d, w = a.walker, back = { local_e: w.state.e, local_n: w.state.n, yaw_deg: w.bearingDeg, pitch_deg: ((w.state.pitch ?? 0) * 180) / Math.PI };
            w.teleport({ local_e: v[0], local_n: v[1], yaw_deg: v[2], pitch_deg: v[3] ?? 0 });
            await a.__qaMotion.frames(2, 1);
            const shot = a.renderer.domElement.toDataURL('image/jpeg', 0.85);
            w.teleport(back); await a.__qaMotion.frames(1, 1000);
            return shot;
          }, v);
          const file = path.join(out, `${SCENE}-${k.replace(/[^a-z0-9-]+/gi, '_')}-view.jpg`);
          fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
          console.log(`  wrote ${file}`);
        }
      }
      const more = await page.evaluate(() => {
        const a = window.__chicago4d, done = (p) => !p || ['ended', 'closing', 'outcome', 'complete', 'completed', 'idle', 'menu'].includes(p);
        const st = a.jaunts.state;
        if (!st || done(st.phase) || st.stopIndex >= (st.jaunt?.stops?.length ?? Infinity) - 1) return false;
        const before = st.stopIndex; a.jaunts.next();
        return !done(a.jaunts.state?.phase) && (a.jaunts.state.stopIndex !== before || a.jaunts.state.phase !== 'atStop');
      });
      if (!more) break;
      if (!(await reach(`${id} stop ${s + 1}`))) { console.log(`  ${id} stop ${s + 1}: never reached`); report.runs.push({ label: `${id}#${s + 1}`, error: 'never reached' }); break; }
      if (s > 60) break;
    }
    void count;
    await page.evaluate(() => { try { window.__chicago4d.jaunts.exit?.(); } catch { /* none */ } try { window.__chicago4d.jaunts.stop?.(); } catch { /* none */ } });
  }
} catch (e) { console.log(`FAIL ${e.stack ?? e}`); report.fail = String(e); }
report.errors = errors;
fs.writeFileSync(path.join(out, `${SCENE}-motion.json`), JSON.stringify(report, null, 1));
await browser.close(); server.close();
const all = report.runs.flatMap((r) => r.events ?? []);
const tally = all.reduce((o, e) => { o[e.kind] = (o[e.kind] ?? 0) + 1; return o; }, {});
console.log(`${SCENE}: ${report.runs.length} runs; ${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(', ') || 'clean'}; ${errors.length} page errors`);
if (errors.length) console.log(`  first: ${errors[0]}`);
process.exit(errors.length || report.fail ? 1 : 0);
