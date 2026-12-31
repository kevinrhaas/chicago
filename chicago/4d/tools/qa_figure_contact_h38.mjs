#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4323 (People H38) — the ground under the people (figure-contact.js): a person stood to at given
// distances, drawn with the contact layer on and off in the same held frame (matched pair), with the
// draw calls and the layer's own counts. Boots the source tree.
//   QA_YEAR=1835 QA_TIME=14:00 QA_DIST="8,40,70" QA_DESKTOP=1 QA_OUT=/tmp/fc node tools/qa_figure_contact_h38.mjs
// QA_VIEWS="e,n,yaw,pitch;…" stands at given views instead of choosing people. QA_TIER=light|balanced.
// QA_WHO=crowd|built picks whom QA_DIST stands to (default: whoever is nearest that distance).
// QA_PAIR=1 stands a step behind a crowd walker (on a street) and looks QA_DIST m on from there.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'figure-contact-4323');
fs.mkdirSync(out, { recursive: true });
const YEAR = process.env.QA_YEAR || '1835', TIME = process.env.QA_TIME || '14:00';
const VIEWS = process.env.QA_VIEWS ? process.env.QA_VIEWS.split(';').map((v) => v.split(',').map(Number)) : null;
const DIST = (process.env.QA_DIST || '8,40,70').split(',').map(Number);
const STAND = process.env.QA_STAND ? process.env.QA_STAND.split(',').map(Number) : null;
const desktop = !!process.env.QA_DESKTOP, TIER = process.env.QA_TIER || null, WHO = process.env.QA_WHO || 'any';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let p = path.join(root, url);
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
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && /shader|program|glsl|figure|contact/i.test(m.text())) { errors.push(m.text().slice(0, 800)); console.log('CONSOLE', m.text().slice(0, 1500)); } });
const tag = `${YEAR}-${TIME.replace(':', '')}-${desktop ? 'desktop' : 'phone'}${TIER ? `-${TIER}` : ''}`;
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const steps = async (n) => { for (let i = 0; i < n; i++) { await page.evaluate(() => { const a = window.__chicago4d; for (let j = 0; j < 4; j++) a.step(); }); await settle(400); } };
const shot = async (file) => {
  const url = await page.evaluate(() => { const a = window.__chicago4d; for (let i = 0; i < 2; i++) a.step(); return a.renderer.domElement.toDataURL('image/jpeg', 0.86); });
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
};
const report = { year: YEAR, time: TIME, tag, views: [] };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${YEAR}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.evaluate(async () => { const a = window.__chicago4d; for (let i = 0; i < 40 && a.welcome.state !== 'world'; i++) { a.welcome.enter('spawn'); await new Promise((r) => setTimeout(r, 500)); } });
  if (TIER) await page.evaluate((t) => window.__chicago4d.setDetail?.(t) ?? window.__chicago4d.detail?.set?.(t), TIER);
  await page.evaluate((t) => window.__chicago4d.timeOfDay.set(t, { transient: true }), TIME);
  if (STAND) await page.evaluate((s) => { const a = window.__chicago4d; a.setFly?.(false); a.walker.teleport({ local_e: s[0], local_n: s[1], yaw_deg: s[2] ?? 0, pitch_deg: 0 }); }, STAND);
  await steps(Number(process.env.QA_BOOT_WAIT) || 20);
  const plan = VIEWS ? VIEWS.map((v) => ({ view: v })) : DIST.map((d) => ({ dist: d }));
  for (const [k, item] of plan.entries()) {
    let v = item.view;
    if (!v) {
      // From the stand (QA_STAND "e,n", default where the visitor is), look at the person drawn
      // nearest `dist` m off (crowd or built), their feet a little below the middle of the frame.
      v = await page.evaluate(({ d, who, stand, pair }) => {
        const a = window.__chicago4d, at = [];
        let se = stand ? stand[0] : a.camera.position.x, sn = stand ? stand[1] : -a.camera.position.z;
        if (who !== 'crowd') for (const x of a.humans?.actors ?? []) if (x.body && x.root.visible && x.foot) at.push({ x: x.foot.x, y: x.foot.y, z: x.foot.z, kind: 'built' });
        if (who !== 'built') for (const p of a.crowd?.sample?.(1500) ?? []) if (p.wm + p.wf > 0.5) at.push({ x: p.e, y: p.yd ?? p.y ?? 0, z: -p.n, kind: 'crowd' });
        if (!at.length) return null;
        let dist = (p) => Math.hypot(p.x - se, -p.z - sn);
        if (pair) {
          // QA_PAIR: stand where a crowd walker walks (so on a street, not in a wall), a step behind
          // them, and look at whoever is nearest `d` m on from there along the same street.
          const walkers = at.filter((p) => p.kind === 'crowd' && Math.hypot(p.x - se, -p.z - sn) < 260);
          let best = null;
          for (const s0 of walkers) for (const t0 of at) {
            const dd = Math.hypot(t0.x - s0.x, t0.z - s0.z);
            if (dd < 2) continue;
            const err = Math.abs(dd - d);
            if (!best || err < best.err) best = { err, s0, t0, dd };
          }
          if (!best) return null;
          const ux = (best.s0.x - best.t0.x) / best.dd, uz = (best.s0.z - best.t0.z) / best.dd;
          se = best.s0.x + ux * 1.2; sn = -(best.s0.z + uz * 1.2);
          dist = (p) => Math.hypot(p.x - se, -p.z - sn);
          at.sort((p, q) => (p === best.t0 ? -1 : q === best.t0 ? 1 : 0));
        } else at.sort((p, q) => Math.abs(dist(p) - d) - Math.abs(dist(q) - d));
        const t = at[0];
        const yaw = (Math.atan2(t.x - se, -t.z - sn) * 180 / Math.PI + 360) % 360;
        const pitch = -Math.atan2(1.0, Math.max(2, dist(t))) * 180 / Math.PI;
        return [+se.toFixed(1), +sn.toFixed(1), +yaw.toFixed(1), +pitch.toFixed(1), t.kind, +dist(t).toFixed(1), +t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2)];
      }, { d: item.dist, who: WHO, stand: STAND, pair: !!process.env.QA_PAIR });
      if (!v) { console.log('  nobody to stand to'); continue; }
    }
    await page.evaluate((v) => { const a = window.__chicago4d; a.setFly?.(false); a.walker.teleport({ local_e: v[0], local_n: v[1], yaw_deg: v[2], pitch_deg: v[3] ?? 0 }); }, v);
    await steps(Number(process.env.QA_WAIT) || 4);
    await page.evaluate(() => { const a = window.__chicago4d; a.setAnimationHold?.(true); a.step(); a.step(); });
    const row = await page.evaluate(() => {
      const a = window.__chicago4d, c = a.figureContact;
      const r = {};
      a.renderer.info.reset?.(); if (c) c.enabled = false; a.step(); a.step(); r.drawsOff = a.renderer.info.render.calls;
      if (c) c.enabled = true; a.step(); a.step(); r.drawsOn = a.renderer.info.render.calls;
      r.contact = c ? { ...c.stats, fade: c.fade } : null;
      const cs = a.crowd?.census?.() ?? {}; r.crowd = { mid: cs.mid, far: cs.far };
      r.built = (a.humans?.actors ?? []).filter((x) => x.body && x.root.visible).length;
      r.casting = (a.humans?.actors ?? []).filter((x) => x.body && x.root.visible && x.casting).length;
      return r;
    });
    // Where the person stands in the frame (for a close crop of the pair).
    if (v.length >= 9) row.screen = await page.evaluate((t) => {
      const a = window.__chicago4d, THREE_V = a.camera.position.clone().set(t[0], t[1], t[2]).project(a.camera);
      const c = a.renderer.domElement;
      return [Math.round((THREE_V.x + 1) / 2 * c.width), Math.round((1 - THREE_V.y) / 2 * c.height)];
    }, v.slice(6, 9));
    const name = `${tag}-${item.dist != null ? `d${item.dist}` : `view${k}`}`;
    await page.evaluate(() => { window.__fcAo = window.__chicago4d.figureContact.mesh.material.userData.contact.uContactAo.value.toArray(); });
    await shot(path.join(out, `${name}-after.jpg`));
    await page.evaluate(() => { window.__chicago4d.figureContact.enabled = false; });
    await shot(path.join(out, `${name}-before.jpg`));
    if (process.env.QA_DEBUG) {
      // What the layer holds and what the program got: instances against the eye, uniforms, and a
      // frame with the shade made huge, to tell "drawn but hidden" from "drawn faint".
      row.debug = await page.evaluate(() => {
        const a = window.__chicago4d, c = a.figureContact, m = c.mesh, u = m.material.userData.contact;
        const at = [], M = new m.matrixWorld.constructor();
        for (let i = 0; i < Math.min(m.count, 6); i++) { m.getMatrixAt(i, M); at.push([M.elements[12], M.elements[13], M.elements[14]].map((x) => +x.toFixed(2))); }
        const attr = m.geometry.getAttribute('aContact');
        return { inScene: !!m.parent, parent: m.parent?.type, parentIdentity: m.parent ? m.parent.matrixWorld.equals(new m.matrixWorld.constructor()) : null,
          visible: m.visible, count: m.count, at, aContact: Array.from(attr.array.slice(0, 9)).map((x) => +x.toFixed(2)),
          eye: a.camera.position.toArray().map((x) => +x.toFixed(2)), sun: u.uContactSun.value.toArray(), shape: u.uContactShape.value.toArray(),
          ao: u.uContactAo.value.toArray(), layers: m.layers.mask, camLayers: a.camera.layers.mask, renderOrder: m.renderOrder,
          programs: (a.renderer.info.programs ?? []).filter((p) => /figure_contact/.test(p.cacheKey ?? '')).length };
      });
      await page.evaluate(() => { const c = window.__chicago4d.figureContact; c.enabled = true; c.mesh.material.userData.contact.uContactAo.value.set(1, 0.6, 0, 1); });
      await shot(path.join(out, `${name}-debug.jpg`));
      await page.evaluate(() => { window.__chicago4d.figureContact.mesh.renderOrder = 100000; });
      await shot(path.join(out, `${name}-debug-last.jpg`));
      row.debug.transparentAbove = await page.evaluate(() => {
        const a = window.__chicago4d, hits = [];
        a.figureContact.mesh.parent?.traverse?.((o) => { if (o.isMesh && o.visible && o.material && !Array.isArray(o.material) && o.material.transparent && o.renderOrder > 12) hits.push([o.name || o.material.name || o.type, o.renderOrder]); });
        return hits.slice(0, 20);
      });
      await page.evaluate(() => { window.__chicago4d.figureContact.mesh.renderOrder = 12; });
      await page.evaluate(() => { const m = window.__chicago4d.figureContact.mesh.material; m.depthTest = false; m.needsUpdate = true; window.__chicago4d.figureContact.mesh.material.userData.contact.uContactAo.value.set(1, 0.6, 0, 1); });
      await shot(path.join(out, `${name}-debug-nodepth.jpg`));
      await page.evaluate(() => { const m = window.__chicago4d.figureContact.mesh.material; m.depthTest = true; m.needsUpdate = true; m.userData.contact.uContactAo.value.set(...window.__fcAo); });
      row.debug.ground = await page.evaluate(async (t) => {
        const THREE = await import('/renderers/web/vendor/three-0.185.1/three.module.js');
        const a = window.__chicago4d, ray = new THREE.Raycaster(new THREE.Vector3(t[0] + 0.3, t[1] + 3, t[2] + 0.3), new THREE.Vector3(0, -1, 0), 0, 8);
        const hits = [];
        a.figureContact.mesh.parent.traverse((o) => { if (!o.isMesh || !o.visible || o === a.figureContact.mesh) return; try { hits.push(...ray.intersectObject(o, false)); } catch {} });
        hits.sort((p, q) => q.point.y - p.point.y);
        return hits.slice(0, 8).map((h) => [h.object.name || h.object.material?.name || h.object.type, +h.point.y.toFixed(3), h.object.renderOrder, !!h.object.material?.transparent, h.object.material?.polygonOffset ? [h.object.material.polygonOffsetFactor, h.object.material.polygonOffsetUnits] : 0]);
      }, v.slice(6, 9));
      // Depth variants: polygon offset (factor, units) and an extra lift, each a frame.
      for (const [f, u, dy] of (process.env.QA_VARIANTS || '-1,-1,0;-4,-16,0;-1,-1,0.06;-4,-16,0.06;-2,-8,0.12').split(';').map((x) => x.split(',').map(Number))) {
        await page.evaluate(([f, u, dy]) => {
          const m = window.__chicago4d.figureContact.mesh, M = new m.matrixWorld.constructor();
          m.material.polygonOffsetFactor = f; m.material.polygonOffsetUnits = u;
          window.__fcBase ??= Array.from({ length: m.count }, (_, i) => { m.getMatrixAt(i, M); return M.elements[13]; });
          for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.elements[13] = window.__fcBase[i] + dy; m.setMatrixAt(i, M); }
          m.instanceMatrix.needsUpdate = true;
        }, [f, u, dy]);
        await shot(path.join(out, `${name}-var${f}_${u}_${dy}.jpg`));
      }
      await page.evaluate(() => {
        const m = window.__chicago4d.figureContact.mesh, M = new m.matrixWorld.constructor();
        m.material.polygonOffsetFactor = -1; m.material.polygonOffsetUnits = -1;
        for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.elements[13] = window.__fcBase[i]; m.setMatrixAt(i, M); }
        m.instanceMatrix.needsUpdate = true;
      });
      row.debug.cam = await page.evaluate(() => { const c = window.__chicago4d.camera; return [c.near, c.far, c.type]; });
      row.debug.program = await page.evaluate(() => {
        const a = window.__chicago4d, gl = a.renderer.getContext(), out = {};
        for (const p of a.renderer.info.programs ?? []) {
          if (!/figure_contact/.test(p.cacheKey ?? '')) continue;
          const sh = gl.getAttachedShaders(p.program);
          const [vs, fs] = sh.map((x) => gl.getShaderSource(x));
          out.vsHasPatch = /cOff/.test(vs); out.fsHasPatch = /cAo/.test(fs);
          out.vsTail = vs.slice(vs.indexOf('void main'), vs.indexOf('void main') + 1600);
          out.fsTail = fs.slice(fs.indexOf('void main'), fs.indexOf('void main') + 1600);
          out.defines = (vs.match(/#define [A-Z_]+/g) ?? []).join(' ');
        }
        return out;
      });
      await page.evaluate(() => { const u = window.__chicago4d.figureContact.mesh.material.userData.contact; u.uContactAo.value.set(...window.__fcAo); });
    }
    await page.evaluate(() => { window.__chicago4d.figureContact.enabled = true; window.__chicago4d.setAnimationHold?.(false); });
    console.log(`  ${name} ${v.join(',')}: ${JSON.stringify(row)}`);
    report.views.push({ name, view: v, ...row });
  }
} catch (e) { errors.push(String(e?.stack || e)); }
report.errors = errors;
fs.writeFileSync(path.join(out, `${tag}.json`), JSON.stringify(report, null, 1));
console.log(errors.length ? `ERRORS ${errors.length}\n${errors.slice(0, 5).join('\n')}` : 'no page errors');
await browser.close(); server.close();
process.exit(errors.length ? 1 : 0);
