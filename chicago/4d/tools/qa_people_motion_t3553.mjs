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
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { classifyTrace } from './people_motion_classify.mjs';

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

// Thresholds (see the header). A run is 3.4 m/s in the fire night's crowd (crowd.js RUN_M_S);
// a frame of 1/30 s at 6 m/s is 0.2 m, so JUMP_M is well clear of any gait.
const TH = { JUMP_M: 0.45, RISE_M: 0.2, SPIN_DEG: 20, SPIN_NEAR_M: 60, POP_NEAR_M: 90, INSIDE_PROBE_M: 0.5, OVERLAP_M: 0.34,
  GLIDE_M_S: 0.45, GLIDE_FRAMES: 8, TREAD_M_S: 0.08, TREAD_FRAMES: 30 };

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
await context.addInitScript((detail) => {
  try { localStorage.setItem('chicago4d.reading.ages', JSON.stringify(['18+'])); } catch { /* none */ }
  // QA_DETAIL=light|balanced|full: the scene detail the visitor would have chosen in Settings.
  if (detail) try { localStorage.setItem('chicago4d.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('chicago4d.settings') || '{}'), detail })); } catch { /* none */ }
}, process.env.QA_DETAIL || '');
const page = await context.newPage(); page.setDefaultTimeout(BOOT_MS);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const report = { scene: SCENE, frame_s: FRAME_S, detail: process.env.QA_DETAIL || null, thresholds: TH, runs: [] };

// The in-page half: a scripted clock, the loop stopped, and a recorder that keeps each drawn
// person's last frame and writes an event when the next one breaks a rule.
const install = ([TH, FPS, CLASSIFY, POSE_N]) => {
  const a = window.__chicago4d;
  // T-4329: the face pages' own counter, from the very module the page loaded (same URL, same instance).
  const skinURL = performance.getEntriesByType('resource').map((x) => x.name).find((n) => /\/human-skin\.js(\?|$)/.test(n));
  const pages = skinURL ? import(skinURL).then((m) => m.photoFaceTextureStats ?? null, () => null) : Promise.resolve(null);
  return Promise.all([import('three'), pages]).then(([THREE, pageStats]) => {
    const C = THREE.Clock.prototype;
    if (!C.__qaPatched) {
      C.__qaPatched = true; C.__qaDt = 0;
      C.getDelta = function () { const d = C.__qaDt; C.__qaDt = 0; this.elapsedTime += d; return d; };
      C.getElapsedTime = function () { return this.elapsedTime; };
    }
    a.renderer.setAnimationLoop(null);
    const deg = (r) => (r * 180) / Math.PI;
    const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
    const blocked = (e, n) => !!a.router?.built && !!a.router.blockedAt(e, n);
    const deep = (e, n) => { const r = TH.INSIDE_PROBE_M; return blocked(e, n) && blocked(e + r, n) && blocked(e - r, n) && blocked(e, n + r) && blocked(e, n - r); };
    const water = (e, n) => { try { return !!a.terrain?.isWater?.(e, n); } catch { return false; } };
    const rec = { last: new Map(), seen: new Map(), pairs: new Map(), events: [], frame: 0, label: '', quiet: 0, hour: null, eye: null, cuts: 0, tr: [] };
    const r5 = (x) => (Number.isFinite(x) ? +x.toFixed(5) : null);
    // A cut (the hour set, the eye carried more than 40 m: crowd.js CUT_M / CUT_H) re-places the town
    // on purpose; motion and pops are not read for CUT_QUIET frames after one.
    const CUT_QUIET = 4;
    const ev = (kind, id, extra) => {
      if (!rec.recording) return;
      if (rec.quiet > 0 && kind !== 'inside' && kind !== 'water' && kind !== 'overlap') return;
      if (rec.events.length < 4000) rec.events.push({ kind, id, f: rec.frame, at: rec.label, ...extra });
    };
    a.__qaMotion = {
      // Only the frames a run plays are read (never the travel to a stop or the wait for its bodies),
      // and each run starts from the town as it stands then.
      reset(label) { rec.last.clear(); rec.seen.clear(); rec.pairs.clear(); rec.events.length = 0; rec.frame = 0; rec.label = label; rec.cuts = 0; rec.recording = true; rec.quiet = 0; rec.tr = []; },
      takeTrace() { return rec.tr.splice(0); },
      get cuts() { return rec.cuts; },
      take() { rec.recording = false; const e = rec.events.splice(0); return e; },
      trace(keys) { rec.trace = keys?.length ? keys : null; rec.traced = []; },
      traced() { return rec.traced.splice(0); },
      frames(n, drawEvery) {
        const eye = () => ({ e: a.walker.state.e, n: a.walker.state.n });
        let drawn = 0, peak = 0;
        for (let i = 0; i < n; i++) {
          C.__qaDt = 1 / FPS;
          const r = a.renderer, render = r.render;
          if ((rec.frame % drawEvery) !== 0) r.render = () => {};
          try { a.step(); } finally { r.render = render; }
          rec.frame++;
          const v = eye();
          const hr = a.days?.when?.hour ?? null;
          if (rec.quiet > 0) rec.quiet--;
          if ((rec.hour != null && hr != null && Math.abs(hr - rec.hour) > 0.05) || (rec.eye && Math.hypot(v.e - rec.eye.e, v.n - rec.eye.n) > 40)) { rec.quiet = CUT_QUIET; rec.cuts++; }
          rec.hour = hr; rec.eye = v;
          // Whole figures: the town's (humans) and the stage's cast, by person.
          const now = new Map();
          const figs = [...(a.humans?.actors ?? []), ...(a.jauntStage?.cast ?? [])];
          for (const x of figs) {
            if (!x?.root || x.disposed) continue;
            const id = String(x.personId ?? x.id ?? x.instance?.id ?? '');
            if (!id) continue;
            const on = !!x.root.visible && !!x.root.parent && !x.indoors && !!x.body && x.inRange !== false;
            const p = x.root.getWorldPosition ? x.root.getWorldPosition(new THREE.Vector3()) : x.root.position;
            const e = p.x, nn = -p.z, y = p.y;
            const q = new THREE.Quaternion(); x.root.getWorldQuaternion?.(q);
            const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
            const hd = deg(Math.atan2(fwd.x, fwd.z));
            const d = Math.hypot(e - v.e, nn - v.n);
            const prev = now.get(id);
            if (prev && prev.on && !on) continue;
            now.set(id, { on, e, n: nn, y, hd, d, w: on ? 1 : 0, kind: 'figure', wade: !!x.wade || !!x.posture?.wade, seated: !!x.posture || !!x.seat, state: x.state ?? null,
              gait: x.gait?.bound ? x.gait.mode : null, carried: !!(x.seated || x.riding || x.mounted || x.ride || x.tow),
              tier: Number.isFinite(x.lod) && x.lod >= 0 ? `figure.lod${x.lod}` : 'figure', look: x.instance?.appearance?.asset_id ?? null,
              gp: x.gait?.bound ? { mode: x.gait.mode, phase: r5(x.gait.phase), weight: r5(x.gait.weight), run: r5(x.gait.run ?? 0) } : null, actor: x });
          }
          // The crowd's middle bodies and cards, by person (a built one is drawn by its figure).
          for (const c of (a.crowd?.sample?.(400) ?? [])) {
            const id = String(c.key), w = (c.wm ?? 0) + (c.wf ?? 0);
            const f = now.get(id);
            if (f?.on) continue;
            now.set(id, { on: w > 0.5, e: c.e, n: c.n, y: c.y ?? NaN, hd: NaN, d: c.d, w: Math.min(1, w), kind: 'crowd', going: c.going, tier: 'crowd' });
          }
          for (const [id, s] of now) {
            const p = rec.last.get(id);
            if (s.on) drawn++;
            if (p) {
              const step = Math.hypot(s.e - p.e, s.n - p.n);
              if (p.on && s.on && step > TH.JUMP_M) ev('jump', id, { m: +step.toFixed(2), from: [+p.e.toFixed(1), +p.n.toFixed(1)], to: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), tier: s.kind, was: p.kind });
              if (p.on && s.on && s.kind === 'figure' && p.kind === 'figure' && Math.abs(s.y - p.y) > TH.RISE_M) ev('rise', id, { m: +(s.y - p.y).toFixed(2), at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1) });
              if (p.on && s.on && s.kind === 'figure' && p.kind === 'figure' && s.d < TH.SPIN_NEAR_M) {
                const t = Math.abs(wrap(s.hd - p.hd));
                if (t > TH.SPIN_DEG) ev('spin', id, { deg: Math.round(t), at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), state: s.state });
              }
              // Feet and ground disagree: gliding (moving with the idle's feet still) or
              // treading (the walk's legs going with the body still), for GLIDE_FRAMES running.
              if (p.on && s.on && s.kind === 'figure' && p.kind === 'figure' && s.gait && !s.carried && !s.seated && s.d < TH.SPIN_NEAR_M) {
                const vel = step * FPS;
                s.glide = s.gait === 'idle' && vel > TH.GLIDE_M_S ? (p.glide ?? 0) + 1 : 0;
                s.tread = s.gait === 'walk' && vel < TH.TREAD_M_S ? (p.tread ?? 0) + 1 : 0;
                if (s.glide === TH.GLIDE_FRAMES) ev('glide', id, { m_s: +vel.toFixed(2), at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), state: s.state });
                if (s.tread === TH.TREAD_FRAMES) ev('tread', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), state: s.state });
              }
              if (s.d < TH.POP_NEAR_M && ((p.w >= 0.8 && s.w <= 0.1) || (p.w <= 0.1 && s.w >= 0.8))) ev(s.w > p.w ? 'pop-in' : 'pop-out', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), tier: `${p.kind}>${s.kind}`, going: !!s.going });
            } else if (rec.frame > 1 && s.w >= 0.8 && s.d < TH.POP_NEAR_M) {
              ev('pop-in', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), tier: `none>${s.kind}`, fresh: true });
            }
            if (s.on && s.kind === 'figure' && (rec.frame % 5) === 0) {
              if (deep(s.e, s.n)) { const k = `in:${id}`; if (!rec.seen.has(k)) { rec.seen.set(k, 1); ev('inside', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1), state: s.state }); } }
              if (!s.wade && water(s.e, s.n)) { const k = `w:${id}`; if (!rec.seen.has(k)) { rec.seen.set(k, 1); ev('water', id, { at_en: [+s.e.toFixed(1), +s.n.toFixed(1)], d: +s.d.toFixed(1) }); } }
            }
          }
          // Vanished outright from every list while seen.
          for (const [id, p] of rec.last) if (!now.has(id) && p.w >= 0.8 && p.d < TH.POP_NEAR_M) ev('pop-out', id, { at_en: [+p.e.toFixed(1), +p.n.toFixed(1)], d: +p.d.toFixed(1), tier: `${p.kind}>none` });
          // Overlaps between drawn whole figures (each pair reported once per run of frames).
          const on = [...now].filter(([, s]) => s.on && s.kind === 'figure' && s.d < 60);
          const open = new Set();
          for (let i2 = 0; i2 < on.length; i2++) for (let j = i2 + 1; j < on.length; j++) {
            const [ia, sa] = on[i2], [ib, sb] = on[j];
            const g = Math.hypot(sa.e - sb.e, sa.n - sb.n);
            if (g < TH.OVERLAP_M && Math.abs(sa.y - sb.y) < 1) {
              const k = ia < ib ? `${ia}|${ib}` : `${ib}|${ia}`; open.add(k);
              const r = rec.pairs.get(k);
              if (!r) { rec.pairs.set(k, { from: rec.frame, n: 1, gap: g, at: [+sa.e.toFixed(1), +sa.n.toFixed(1)], states: [sa.state, sb.state], seated: sa.seated || sb.seated }); }
              else { r.n++; r.gap = Math.min(r.gap, g); }
            }
          }
          for (const [k, r] of rec.pairs) if (!open.has(k)) { if (r.n >= 3) ev('overlap', k, { frames: r.n, gap: +r.gap.toFixed(2), at_en: r.at, states: r.states, seated: r.seated }); rec.pairs.delete(k); }
          if (rec.trace) {
            const c = a.crowd?.census?.() ?? {};
            const row = { f: rec.frame, reads: c.reads, cuts: c.cuts ?? 0, kept: a.humans?.crowdKept?.length ?? null, area: a.humans?.crowdArea ?? null, hour: a.days?.when?.hour, date: a.days?.when?.date, eye: [+v.e.toFixed(1), +v.n.toFixed(1)] };
            for (const k of rec.trace) { const s = now.get(k); row[k] = s ? [+s.e.toFixed(2), +s.n.toFixed(2), +s.w.toFixed(2), s.kind] : null; }
            rec.traced.push(row);
          }
          if (CLASSIFY && rec.recording) {
            // T-4329: one trace frame for tools/people_motion_classify.mjs (actors are not kept).
            const people = [], contacts = [];
            for (const [id, s] of now) {
              // Crowd bodies and cards nearer 60 m (hundreds a frame otherwise); whole figures to POP_NEAR_M.
              if (!(s.w > 0) || !(s.d < (s.kind === 'crowd' ? 60 : TH.POP_NEAR_M))) continue;
              people.push({ id, on: s.on, w: r5(s.w), d: r5(s.d), e: r5(s.e), n: r5(s.n), tier: s.tier ?? s.kind, look: s.look ?? null, gait: s.gp ?? null, state: s.state ?? null });
            }
            const near = [...now].filter(([, s]) => s.on && s.kind === 'figure' && s.actor && s.d < 30).sort((p, q) => p[1].d - q[1].d).slice(0, POSE_N);
            for (const [id, s] of near) {
              try {
                const bones = s.actor.body?.meshes?.find?.((m) => m.skeleton?.bones?.length)?.skeleton.bones ?? [];
                const pose = {};
                for (const b of bones) if (b.name) pose[b.name] = [r5(b.quaternion.x), r5(b.quaternion.y), r5(b.quaternion.z), r5(b.quaternion.w)];
                const row = people.find((r) => r.id === id);
                if (row && bones.length) row.pose = pose;
              } catch { /* a body mid-swap: no pose this frame */ }
            }
            const figs = [...now].filter(([, s]) => s.on && s.kind === 'figure' && s.d < 60);
            for (let i2 = 0; i2 < figs.length; i2++) for (let j = i2 + 1; j < figs.length; j++) {
              const [ia, sa] = figs[i2], [ib, sb] = figs[j];
              const g = Math.hypot(sa.e - sb.e, sa.n - sb.n);
              if (g < 1 && Math.abs(sa.y - sb.y) < 1) contacts.push({ a: ia, b: ib, kind: 'body', gap_m: r5(g - TH.OVERLAP_M), allowed: !!(sa.seated || sb.seated) });
            }
            let page = null;
            try { page = pageStats ? pageStats().page ?? null : null; } catch { /* none */ }
            rec.tr.push({ f: rec.frame, t: r5(rec.frame / FPS), cut: rec.quiet > 0, page, people, contacts });
          }
          for (const s of now.values()) delete s.actor;
          rec.last = now;
          peak = Math.max(peak, now.size);
        }
        return { drawn: Math.round(drawn / Math.max(1, n)), tracked: peak };
      },
      flush() { for (const [k, r] of rec.pairs) if (r.n >= 3) ev('overlap', k, { frames: r.n, gap: +r.gap.toFixed(2), at_en: r.at, states: r.states, seated: r.seated, open: true }); rec.pairs.clear(); },
    };
    return true;
  });
};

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
  const tally = events.reduce((o, e) => { o[e.kind] = (o[e.kind] ?? 0) + 1; return o; }, {});
  console.log(`  ${label}: ${seconds} s in ${Math.round((Date.now() - w0) / 1000)} s; drawn ~${stats.drawn}, tracked ${stats.tracked}, cuts ${stats.cuts}; ${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(', ') || 'clean'}`);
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
    classes = { counts: r.counts, digest: r.digest, errors: r.errors.slice(0, 200), review: r.review.slice(0, 200), truncated: r.errors.length > 200 || r.review.length > 200 };
    const line = (k) => Object.entries(r.counts[k]).filter(([, n]) => n).map(([c, n]) => `${c} ${n}`).join(', ') || 'none';
    console.log(`    classes: errors ${line('errors')}; review ${line('review')}`);
    if (TRACE_OUT) fs.writeFileSync(path.join(out, `${SCENE}-${label.replace(/[^a-z0-9-]+/gi, '_')}-trace.json`), JSON.stringify(trace));
  }
  report.runs.push({ label, ...stats, tally, events, ...(classes ? { classes } : {}), ...(traced ? { traced } : {}) });
  fs.writeFileSync(path.join(out, `${SCENE}-motion.json`), JSON.stringify(report, null, 1));
};
// Walk the jaunt on to the next stop: the legs want frames, so step until the visitor is there.
const reach = async (label) => {
  for (let i = 0; i < 400; i++) {
    const phase = await page.evaluate(() => {
      const a = window.__chicago4d; const C = a.__qaClock;
      if (a.jaunts.state?.phase !== 'atStop') { a.jaunts.straight(); a.__qaMotion.frames(3, 1000); }
      return a.jaunts.state?.phase;
    });
    if (phase === 'atStop') return true;
    if (['closing', 'outcome', 'ended', 'complete'].includes(phase)) return false;
    if (i % 80 === 79) console.log(`  ${label}: ${phase}`);
  }
  return false;
};
// Let the bodies near the eye load (their GLBs come in over real time, not the scripted clock).
const load = async () => {
  for (let i = 0; i < 60; i++) {
    const waiting = await page.evaluate(() => {
      const a = window.__chicago4d; a.__qaMotion.frames(1, 1000);
      const figs = [...(a.humans?.actors ?? []), ...(a.jauntStage?.cast ?? [])];
      const town = (a.humans?.actors ?? []).filter((x) => x?.root && !x.disposed && !x.indoors && x.inRange && !x.body && (x.distance ?? 0) < 40).length;
      // A stage's cast, as tools/qa_jaunt_stage_t3553.mjs waits for it: every body in the scene made.
      const cast = (a.jauntStage?.cast ?? []).filter((x) => !(x.body || !x.root?.parent || x.indoors || (x.distance ?? 0) > 135)).length;
      return town + cast;
    });
    if (!waiting) break;
    await settle(1000);
  }
  // The stage played from its beginning, with its bodies made (the visitor's travel builds them).
  await page.evaluate(() => { const a = window.__chicago4d; if (a.jauntStage?.cast?.length) a.jaunts.replay?.(); });
};

try {
  const url = published ? `/${SCENE}/` : `/renderers/web/index.html?year=${SCENE}`;
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${server.address().port}${url}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: BOOT_MS, polling: 1000 });
  const bootErr = await page.evaluate(() => window.__chicago4d.error);
  if (bootErr) throw new Error(`boot: ${bootErr}`);
  await page.evaluate(async () => { const a = window.__chicago4d; for (let i = 0; i < 40 && a.welcome.state !== 'world'; i++) { a.welcome.enter('spawn'); await new Promise((r) => setTimeout(r, 500)); } });
  console.log(`booted ${SCENE} in ${Math.round((Date.now() - t0) / 1000)} s; ${want.length} jaunts`);
  await page.evaluate(install, [TH, FPS, CLASSIFY, POSE_N]);
  if (TRACE.length) await page.evaluate((k) => window.__chicago4d.__qaMotion.trace(k), TRACE);
  for (const h of TOWN) {
    await page.evaluate((h) => window.__chicago4d.timeOfDay?.set?.(h), h);
    await load(); await runFrames(`town@${h}`, SECONDS);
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
        await load(); await runFrames(`${id}#${s}:${stopId}`, staged ? Math.min(STAGE_MAX_S, Math.max(SECONDS, staged + 8)) : SECONDS);
        for (const [k, v] of VIEWS.filter(([k]) => k === `${id}#${s}`)) {
          const url = await page.evaluate((v) => {
            const a = window.__chicago4d, w = a.walker, back = { local_e: w.state.e, local_n: w.state.n, yaw_deg: w.bearingDeg, pitch_deg: ((w.state.pitch ?? 0) * 180) / Math.PI };
            w.teleport({ local_e: v[0], local_n: v[1], yaw_deg: v[2], pitch_deg: v[3] ?? 0 });
            a.__qaMotion.frames(2, 1);
            const shot = a.renderer.domElement.toDataURL('image/jpeg', 0.85);
            w.teleport(back); a.__qaMotion.frames(1, 1000);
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
