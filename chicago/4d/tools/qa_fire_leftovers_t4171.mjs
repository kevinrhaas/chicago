#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4171 — the Great Fire's leftovers, looked at through the real app (source tree, or SMOKE_ROOT's
// site): the idle engines at the Harrison Street stop (L11), the mattress bearers' hands and the
// express wagon's load at the State Street stop (L13), Smith & Nixon's Hall and the shells'
// shadows after the fire (L21), and the fire front from the air (L22). One page load a view, so
// no view inherits another's roam. A page screenshot and the engine's reading for each.
//   QA_OUT=/tmp/t4171 QA_VIEWS=harrison,mattress node tools/qa_fire_leftovers_t4171.mjs
//   QA_DESKTOP=1 for 1280x800 (default 390x780); QA_TAG=before names the files.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'fire-leftovers-4171');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
const tag = `${desktop ? 'desktop' : 'phone'}${process.env.QA_TAG ? `-${process.env.QA_TAG}` : ''}`;

/** The views: how each is opened, where the eye is ([e, n, metres over the ground] or a function of the stage), and what it looks at. */
export const VIEWS = {
  // L11: the stop's stand at 10:00 Monday, the stage played to just before the blast, and from up Harrison Street.
  harrison: { roam: { at: '1871-10-09T10:00', place: 'fire_harrison_wabash' }, stop: 'harrison-street', until: 18, waitTeams: true,
    shots: [{ id: 'stand', eye: [885, -1384.5, 1.7], target: [905, -1352, 4] }, { id: 'street', eye: [830, -1398, 6], target: [910, -1378, 1] },
      { id: 'engine-west', eye: [862, -1398, 3.2], target: [851, -1388, 1.4] }, { id: 'engine-east', eye: [899, -1393, 3.2], target: [910, -1380.5, 1.4] }] },
  // L13: the sick woman in her mattress at St. Paul's, from beside her bearers.
  mattress: { roam: { at: '1871-10-08T22:30', place: 'fire_st_pauls' }, stop: 'st-pauls', until: 9, waitCast: ['fire_st_pauls_mattress_lead', 'fire_st_pauls_mattress_tail'],
    shots: [{ id: 'bearers', near: ['fire_st_pauls_mattress_lead', 'fire_st_pauls_mattress_tail'], side: 3.6, up: 1.5, look: 0.85 }] },
  // L13: the express wagon at Field & Leiter's at eight, loaded with the store's goods.
  wagon: { roam: { at: '1871-10-09T08:00', place: 'fire_field_leiter' }, stop: 'state-street', until: 20,
    shots: [{ id: 'load', eye: [845.5, -375.5, 2.4], target: [839.4, -371.2, 1.2] }, { id: 'load-low', eye: [844.6, -368.0, 1.6], target: [839.4, -371.0, 1.3] }] },
  // L21: Smith & Nixon's Hall (SW corner of Washington and Clark) on the Wednesday, and the shells' shadows from above.
  snixon: { after: { at: '1871-10-11T10:00', place: 'court-house' },
    shots: [{ id: 'hall', eye: [582, -396, 1.7], target: [556, -423, 9] }, { id: 'shadows', eye: [612, -500, 55], target: [560, -400, 0] }] },
  // L22: the fire from the air, 120 m over the Court House at 2:30 Monday, looking south and south-west.
  front: { fire: '1871-10-09T02:30',
    shots: [{ id: 'air-south', eye: [516, -330, 120], target: [620, -900, 0] }, { id: 'air-southwest', eye: [516, -330, 120], target: [150, -900, 0] }] },
};
const want = (process.env.QA_VIEWS || Object.keys(VIEWS).join(',')).split(',').filter((v) => VIEWS[v]);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2',
  '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };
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
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const report = { tag, views: {}, fail: [], errors: [] };

for (const id of want) {
  const spec = VIEWS[id];
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop, reducedMotion: 'reduce' });
  const page = await context.newPage(); page.setDefaultTimeout(1800000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
  const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
  const row = report.views[id] = { shots: [] };
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871&seed=4171`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
    await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
    await page.evaluate(() => {
      const a = window.__chicago4d;
      if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
      document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
    });
    await page.addStyleTag({ content: '#look-tag,.time-nav{display:none!important}' });
    await frames(4);
    if (spec.roam) {
      await page.evaluate((o) => window.__chicago4d.fireRoam.open({ ...o, rate: 0 }), spec.roam);
      // Hold the fire clock at the stop's hour; the stage runs on its own clock.
      await page.evaluate((at) => window.__chicago4d.fire.set(at, { rate: 0, light: true }), spec.roam.at);
      let r = null;
      for (let i = 0; i < 160; i++) {
        await frames(4); await settle(200);
        r = await page.evaluate(() => { const s = window.__chicago4d.fireRoam?.scenes?.stop; return s ? { id: s.id, clock: s.clock, drawn: s.cast.filter((c) => c.drawn).length, n: s.cast.length } : null; });
        if (r?.id === spec.stop && r.drawn >= Math.min(3, r.n) && r.clock >= spec.until) break;
      }
      // Its people took longer to load than the stage's hold: start the stop again (bodies now
      // loaded) and let it run, in real time, to its moment.
      const restart = async () => {
        // (walk away until the stop lets its stage go, then come back to it)
        const away = await page.evaluate(() => { const a = window.__chicago4d, p = a.walker.position ?? a.camera.position;
          a.walker.teleport({ local_e: p.x + 900, local_n: -p.z, altitude_m: 2 }); return true; }).catch(() => false);
        for (let i = 0; away && i < 60; i++) {
          await frames(2); await settle(200);
          if (!(await page.evaluate(() => window.__chicago4d.fireRoam?.scenes?.stop))) break;
        }
        await page.evaluate((o) => window.__chicago4d.fireRoam.open({ ...o, rate: 0 }), spec.roam);
        await page.evaluate((at) => window.__chicago4d.fire.set(at, { rate: 0, light: true }), spec.roam.at);
        for (let i = 0; i < 600; i++) {
          await settle(250);
          r = await page.evaluate(() => { const s = window.__chicago4d.fireRoam?.scenes?.stop; return s ? { id: s.id, clock: s.clock, drawn: s.cast.filter((c) => c.drawn).length, n: s.cast.length } : null; });
          if (r?.id === spec.stop && r.clock >= spec.until && r.clock < spec.until + 30) break;
        }
      };
      if (r?.id === spec.stop && r.clock > spec.until + 4) await restart();
      // The stage's town teams (the idle steamers) are built on their own clock: wait for them.
      if (spec.waitTeams) {
        let t = null;
        for (let i = 0; i < 240; i++) {
          if (i % 20 === 0 && t) console.log(`${id}: teams wait ${i}`, JSON.stringify(t));
          t = await page.evaluate(() => { const a = window.__chicago4d, s = a.fireRoam?.scenes?.stop;
            return (s?.teams ?? []).map((x) => ({ team: x.team, taken: x.taken, state: x.taken ? null : a.townTransport?.stageState?.(x.team) ?? null })); });
          if (t.length && t.every((x) => x.taken || x.state?.failed)) break;
          await settle(500);
        }
        row.teams = t;
        if (!t?.every((x) => x.taken)) report.fail.push(`${id}: teams not taken ${JSON.stringify(t)}`);
      }
      // The castmates a shot is aimed at (the mattress bearers) are drawn before it is taken.
      const waitCast = async () => {
        let c = null;
        for (let i = 0; i < 40; i++) {
          // stand beside them as they go (a figure out of drawing range is never loaded)
          await page.evaluate((ids) => { const a = window.__chicago4d, s = a.fireRoam?.scenes?.stop;
            const ps = ids.map((x) => (s?.cast ?? []).find((y) => y.extra === x)).filter(Boolean);
            if (!ps.length) return;
            const me = ps.reduce((t, p) => t + p.e, 0) / ps.length, mn = ps.reduce((t, p) => t + p.n, 0) / ps.length;
            a.setFly(true); a.walker.teleport({ local_e: me + 5, local_n: mn, altitude_m: 1.6 }); }, spec.waitCast);
          c = await page.evaluate((ids) => { const a = window.__chicago4d, s = a.fireRoam?.scenes?.stop;
            return ids.map((x) => { const m = (s?.cast ?? []).find((y) => y.extra === x) ?? null;
              if (!m) return { extra: x, missing: true };
              // its figure, found by where it stands: every bone's matrix a number (a NaN hides it)
              const act = (a.humans?.actors ?? []).find((h) => Math.abs(h.e - m.e) < 0.05 && Math.abs(h.n - m.n) < 0.05);
              let finite = null;
              act?.root?.traverse?.((o) => { if (o.isSkinnedMesh) for (const b of o.skeleton.bones) { finite = (finite ?? true) && b.matrixWorld.elements.every(Number.isFinite); } });
              const r3 = (v) => v == null ? v : Math.round(v * 100) / 100;
              const why = act ? { dist: r3(act.distance), inRange: act.inRange, wanted: act.wanted, tier: act.tier, ilod: act.instance?.lod, disposed: act.disposed, indoors: act.indoors, pos: act.root?.position?.toArray?.().map(r3), body: !!act.body } : { act: 'none', e: r3(m.e), n: r3(m.n) };
              return { extra: x, drawn: m.drawn, lod: m.lod, hidden: m.hidden, hands: m.hands ?? null, posture: m.posture, finite, why }; }); }, spec.waitCast);
          if (i % 5 === 0) console.log(`${id}: cast wait ${i}`, JSON.stringify(c));
          if (c.every((x) => x.drawn && x.finite !== false)) break;
          await settle(500);
        }
        row.cast = c;
        console.log(`${id}: cast`, JSON.stringify(c));
      };
      if (spec.waitCast) {
        await waitCast();
        // they took so long to load that they have gone past their moment: start the stop again
        const late = await page.evaluate(() => window.__chicago4d.fireRoam?.scenes?.stop?.clock ?? 0);
        if (late > spec.until + 12) { console.log(`${id}: clock ${late}, starting the stop again`); await restart(); await waitCast(); }
      }
      row.stop = r;
      if (r?.id !== spec.stop) report.fail.push(`${id}: the stop scene is ${r?.id}, not ${spec.stop}`);
    } else if (spec.after) {
      await page.evaluate((o) => window.__chicago4d.postFire.open(o), spec.after);
      for (let i = 0; i < 30; i++) { await frames(3); await settle(300); }
    } else if (spec.fire) {
      await page.evaluate(async (at) => { const a = window.__chicago4d; await a.fire.set(at); a.fire.warm(8); }, spec.fire);
    }
    await page.evaluate(() => { const a = window.__chicago4d; a.renderer.setAnimationLoop(null); a.setAnimationHold(true); });
    // QA_SIDES=1: the shadows shot again with the far landmarks one-sided, then hidden (which tier draws the ruin)
    const shots = process.env.QA_SIDES && id === 'snixon' ? [...spec.shots, { ...spec.shots[1], id: 'shadows-front', far: 'front' }, { ...spec.shots[1], id: 'shadows-nofar', far: 'hidden' }] : spec.shots;
    for (const s of shots) {
      if (s.far) await page.evaluate((how) => { const a = window.__chicago4d, out = [];
        (a.humans?.group?.parent ?? a.camera.parent).traverse((o) => { if (!/^landmark(s|-openings):/.test(o.name ?? '')) return;
          if (how === 'hidden') o.visible = false; else if (o.material) { o.material.side = 0; o.material.needsUpdate = true; } }); }, s.far);
      const cam = await page.evaluate(({ s, stage }) => {
        const a = window.__chicago4d;
        let eye = s.eye, target = s.target;
        if (s.near) {
          const cast = (stage ? a.fireRoam?.scenes?.stop?.cast : []) ?? [];
          const pts = s.near.map((x) => cast.find((c) => c.extra === x)).filter(Boolean);
          if (pts.length === 2) {
            const [p, q] = pts, me = (p.e + q.e) / 2, mn = (p.n + q.n) / 2, de = q.e - p.e, dn = q.n - p.n, L = Math.hypot(de, dn) || 1;
            eye = [me + (dn / L) * s.side, mn - (de / L) * s.side, s.up]; target = [me, mn, s.look];
          }
        }
        if (!eye) return null;
        // The walker's altitude is over the ground under the eye; the target's height is read over the same ground.
        a.setFly(true);
        a.walker.teleport({ local_e: eye[0], local_n: eye[1], altitude_m: eye[2],
          yaw_deg: Math.atan2(target[0] - eye[0], target[1] - eye[1]) * 180 / Math.PI,
          pitch_deg: Math.atan2(target[2] - eye[2], Math.hypot(target[0] - eye[0], target[1] - eye[1])) * 180 / Math.PI });
        return { eye, target };
      }, { s, stage: !!spec.roam });
      // Let what streams in stand, and the fire draw a few frames on its clock.
      for (let i = 0; i < 8; i++) { await page.evaluate(() => { const a = window.__chicago4d; a.fire?.update?.(1 / 30, a.camera); a.step(); }); await settle(250); }
      const file = path.join(out, `${tag}-${id}-${s.id}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 600000 });
      const reading = await page.evaluate(() => { const a = window.__chicago4d; const st = a.fireRoam?.scenes?.stop;
        return { fire: a.fire?.time?.() ?? null, stop: st ? { id: st.id, clock: st.clock, teams: st.teams ?? null } : null }; });
      row.shots.push({ id: s.id, file, cam, reading });
      console.log(`${id}/${s.id}: wrote ${file}`, JSON.stringify(reading).slice(0, 300));
    }
    // QA_PROBE=<landmark id>: what the fire left in that landmark's masses and openings (colour bytes, heights)
    if (process.env.QA_PROBE) {
      row.probe = await page.evaluate((id) => {
        const a = window.__chicago4d, out = [];
        (a.humans?.group?.parent ?? a.camera.parent).traverse((o) => {
          if (!/^landmark(s|-openings):/.test(o.name ?? '')) return;
          const col = o.geometry?.getAttribute('color'), pos = o.geometry?.getAttribute('position'), idx = o.geometry?.index?.array;
          for (const r of o.userData?.ranges ?? []) {
            if (r.row?.landmark?.id !== id) continue;
            let v0 = Infinity, v1 = -1;
            for (let k = r.first * 3; k < (r.first + r.count) * 3; k++) { v0 = Math.min(v0, idx[k]); v1 = Math.max(v1, idx[k]); }
            const cols = [], ys = [];
            for (let v = v0; v <= v1; v += Math.max(1, Math.floor((v1 - v0) / 12))) { cols.push([col.getX(v), col.getY(v), col.getZ(v)].map((x) => +x.toFixed(3))); ys.push(+pos.getY(v).toFixed(1)); }
            out.push({ name: o.name, visible: o.visible, tier: o.userData.contextTier, mat: o.material?.name, key: o.material?.customProgramCacheKey?.()?.slice?.(-160), v0, v1, cols, ys });
          }
        });
        return out;
      }, process.env.QA_PROBE);
      console.log('probe', JSON.stringify(row.probe));
    }
  } catch (e) { errors.push(String(e)); }
  row.errors = errors;
  report.errors.push(...errors.map((e) => `${id}: ${e}`));
  await context.close();
}
await browser.close(); server.close();
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify(report, null, 2));
const bad = [...report.fail, ...report.errors];
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 8).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
