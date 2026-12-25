#!/usr/bin/env node
// T-4294 (People H08): the paired close-up rig for John J. Glessner and Mary Reynolds.
//
//   node tools/closeup_pair_h08.mjs <out-dir> [--only john|mary] [--seed <n>] [--sheets-only]
//
// Serves this tree (chicago/4d) on a loopback port and stands each of the pair on
// tools/people_match_stage.html (the people match's stage: humans.js as the town draws a person,
// a perspective camera at the town's 72 degree lens, a standing visitor's eye height), once as
// today (no switch) and once as the candidate (?closeup=h08, renderers/web/js/human-closeup.js),
// on desktop (1280x800) and phone (390x780). For each it writes:
//
//   <who>/<mode>-<viewport>-<light>-<d>m.jpg   the town's lens at 1.5 m and 3 m, in sun and in shade
//   <who>/<mode>-<viewport>-<light>-<d>m-head.jpg   the head cropped from that frame (no upscaling)
//   <who>/<mode>-detail-<light>.jpg            a 20 degree lens at 1.5 m: front, three-quarter, profile
//   <who>/<mode>-turntable.jpg                 eight bearings at 1.5 m, the light kept by the camera
//   <who>/<mode>-talking.jpg                   six frames of speech's lip shapes at 1.5 m
//   pairs/<who>-<shot>.jpg                     today | candidate, side by side, labelled
//   blind/<nn>.jpg + blind/key.json            ten unlabelled A/B pairs for the owner's blind review
//                                              (A and B drawn by --seed; the key says which is which)
//   rig.json                                   build, tree, settings and the candidate's own summary
//
// A software renderer (SwiftShader) draws every frame: deterministic for comparison, not a
// hardware claim. Exits 1 on a page error or a shader error.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const out = path.resolve(args.find(a => !a.startsWith('--') && !/^\d+$/.test(a) && !['john', 'mary'].includes(a)) ?? 'closeup-h08');
const flag = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const only = flag('--only');
const seed = Number(flag('--seed', 4294));

async function loadPlaywright() {
  try { return await import('playwright'); } catch {
    const require = createRequire(path.join(execFileSync('npm', ['root', '-g']).toString().trim(), 'x'));
    return require('playwright');
  }
}
const { chromium } = await loadPlaywright();

export const PEOPLE = Object.freeze({
  john: { asset: 'glessner_john_j_1904', instance: 'hi_glessner_john_j_1904', label: 'John J. Glessner' },
  mary: { asset: 'reynolds_mary_1904_maid', instance: 'hi_pa1904_glessner_john_j_c1900_mary_reynolds_1904', label: 'Mary Reynolds' },
});
export const MODES = Object.freeze({ today: '', candidate: 'closeup=h08' });
export const VIEWPORTS = Object.freeze({ desktop: [1280, 800], phone: [390, 780] });
export const LIGHTS = Object.freeze(['sun', 'shade']);
export const DISTANCES = Object.freeze([1.5, 3]);
const EYE_M = 1.62, AIM = { 1.5: 0.25, 3: 0.55 };
const TURN = [0, 45, 90, 135, 180, 225, 270, 315];
const TALK = [0, 0.55, 0.2, 0.8, 0.35, 0.05];

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
const server = createServer(async (req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try { const body = await readFile(file); res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const git = (...a) => { try { return execFileSync('git', a, { cwd: root }).toString().trim(); } catch { return ''; } };

async function stage(who, mode, [w, h]) {
  const p = PEOPLE[who];
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', e => errors.push(`${who}/${mode}: ${e}`));
  page.on('console', m => { if (m.type() === 'error' || /THREE\.WebGLProgram/.test(m.text())) errors.push(`${who}/${mode}: ${m.text().slice(0, 400)}`); });
  await page.goto(`http://127.0.0.1:${port}/tools/people_match_stage.html?asset=${p.asset}&instance=${p.instance}&year=1904&lod=0&w=${w}&h=${h}&${MODES[mode]}`);
  await page.waitForFunction(() => window.__stage && (window.__stage.actor || window.__stage.error), null, { timeout: 300_000 });
  const ready = await page.evaluate(() => window.__stage.ready.then(r => r, e => ({ error: String(e?.message ?? e) })));
  if (ready.error) throw Error(`${who}/${mode}: ${ready.error}`);
  await page.evaluate(() => window.__stage.pose({ pose: 'stand', at_s: 2 }));
  return page;
}
const shoot = (page, o) => page.evaluate(o => window.__stage.shoot(o), o);
const head = (page, up = 0.12, down = 0.42) => page.evaluate(({ up, down }) => window.__stage.box(up, down), { up, down });
async function crop(page, file, box, [w, h]) {
  let [x, y, bw, bh] = box;
  bw = Math.round(bh * 0.8); x = Math.round(x + (box[2] - bw) / 2);
  x = Math.max(0, x); y = Math.max(0, y); bw = Math.min(bw, w - x); bh = Math.min(bh, h - y);
  await page.screenshot({ path: file, type: 'jpeg', quality: 92, clip: { x, y, width: bw, height: bh } });
}

const record = { ticket: 'T-4294', date: new Date().toISOString().slice(0, 10), tree: git('rev-parse', '--short=9', 'HEAD'),
  dirty: git('status', '--porcelain', '--', 'renderers/web/js', 'tools').split('\n').filter(Boolean).length,
  renderer: 'Chromium headless, SwiftShader (software)', stage: 'tools/people_match_stage.html', lens_deg: 72, eye_m: EYE_M,
  viewports: VIEWPORTS, lights: { sun: 'stage sun 2.4 + sky', shade: 'sky alone (sun off)' }, distances_m: DISTANCES, people: {} };

for (const who of Object.keys(PEOPLE).filter(k => !only || k === only)) {
  if (args.includes('--sheets-only')) { record.people[who] = {}; continue; }
  await mkdir(path.join(out, who), { recursive: true });
  record.people[who] = {};
  for (const mode of Object.keys(MODES)) {
    for (const [vp, wh] of Object.entries(VIEWPORTS)) {
      const page = await stage(who, mode, wh);
      record.people[who][mode] ??= { closeup: await page.evaluate(() => window.__stage.closeup()) };
      for (const light of LIGHTS) {
        await page.evaluate(l => window.__stage.light(l), light);
        for (const d of DISTANCES) {
          const base = path.join(out, who, `${mode}-${vp}-${light}-${d}m`);
          await shoot(page, { distance_m: d, bearing_off_heading_deg: 20, eye_m: EYE_M, aim_below_head_m: AIM[d] });
          await page.screenshot({ path: `${base}.jpg`, type: 'jpeg', quality: 90 });
          await crop(page, `${base}-head.jpg`, await head(page), wh);
        }
      }
      if (vp === 'desktop') {
        // Detail: a 20 degree lens, front, three-quarter and profile, in each light.
        await page.evaluate(() => window.__stage.fov(20));
        for (const light of LIGHTS) {
          await page.evaluate(l => window.__stage.light(l), light);
          for (const [k, b] of [['front', 0], ['quarter', 35], ['profile', 80]]) {
            await shoot(page, { distance_m: 1.5, bearing_off_heading_deg: b, eye_m: EYE_M, aim_below_head_m: 0.1 });
            await crop(page, path.join(out, who, `${mode}-detail-${light}-${k}.jpg`), await head(page, 0.12, 0.27), wh);
          }
        }
        // Turntable: the camera goes round at 1.5 m, the light kept 40 degrees to its left.
        await page.evaluate(() => window.__stage.light('sun'));
        for (const b of TURN) {
          await shoot(page, { distance_m: 1.5, bearing_off_heading_deg: b, eye_m: EYE_M, aim_below_head_m: 0.1, sun_follow_deg: -40 });
          await crop(page, path.join(out, who, `${mode}-turn-${String(b).padStart(3, '0')}.jpg`), await head(page, 0.12, 0.27), wh);
        }
        // Talking: speech's lip shapes, a syllable a frame, the figure's own time running.
        for (const [i, open] of TALK.entries()) {
          await page.evaluate(([o, r]) => window.__stage.speak({ upper: o * 0.6, lower: o, round: r }), [open, i % 3 === 2 ? 0.6 : 0.1]);
          await page.evaluate(() => window.__stage.step(0.12));
          await shoot(page, { distance_m: 1.5, bearing_off_heading_deg: 15, eye_m: EYE_M, aim_below_head_m: 0.1 });
          await crop(page, path.join(out, who, `${mode}-talk-${i}.jpg`), await head(page, 0.12, 0.27), wh);
        }
        await page.evaluate(() => window.__stage.speak(null));
        await page.evaluate(() => window.__stage.fov(72));
      }
      await page.close();
    }
  }
}

// ---- sheets: drawn in a page from the files just written (no image library needed) ----
const sheetPage = await browser.newPage({ viewport: { width: 400, height: 300 } });
async function sheet(file, rows, { title = '', cell = 360, label = true } = {}) {
  const imgs = [];
  for (const row of rows) for (const c of row) imgs.push(c ? `data:image/jpeg;base64,${(await readFile(c.file)).toString('base64')}` : null);
  const cols = Math.max(...rows.map(r => r.length));
  const html = `<html><body style="margin:0;background:#1b1b1b;font:14px sans-serif;color:#eee">
    ${title ? `<div style="padding:8px 10px">${title}</div>` : ''}
    <div style="display:grid;grid-template-columns:repeat(${cols},${cell}px);gap:6px;padding:6px">
    ${rows.flat().map((c, i) => c ? `<figure style="margin:0"><img src="${imgs[i]}" style="width:${cell}px;display:block">${label && c.caption ? `<figcaption style="padding:3px 2px">${c.caption}</figcaption>` : ''}</figure>` : '<div></div>').join('')}
    </div></body></html>`;
  await sheetPage.setViewportSize({ width: cols * (cell + 6) + 6, height: 300 });
  await sheetPage.setContent(html);
  await sheetPage.waitForFunction(() => [...document.images].every(i => i.complete));
  await sheetPage.screenshot({ path: file, type: 'jpeg', quality: 88, fullPage: true });
}
await mkdir(path.join(out, 'pairs'), { recursive: true });
await mkdir(path.join(out, 'blind'), { recursive: true });
const f = (who, name) => path.join(out, who, name);
const cmp = [];
for (const who of Object.keys(record.people)) {
  const L = PEOPLE[who].label;
  for (const light of LIGHTS) {
    await sheet(path.join(out, 'pairs', `${who}-detail-${light}.jpg`), ['today', 'candidate'].map(m =>
      ['front', 'quarter', 'profile'].map(k => ({ file: f(who, `${m}-detail-${light}-${k}.jpg`), caption: `${m === 'today' ? 'Before' : 'After'}: ${k}, 1.5 m, ${light}` }))),
      { title: `${L}, detail lens (20 degrees) at 1.5 m in ${light}. Top: before. Bottom: after (?closeup=h08).`, cell: 300 });
    for (const vp of Object.keys(VIEWPORTS)) {
      await sheet(path.join(out, 'pairs', `${who}-${vp}-${light}.jpg`), ['today', 'candidate'].map(m =>
        DISTANCES.map(d => ({ file: f(who, `${m}-${vp}-${light}-${d}m.jpg`), caption: `${m === 'today' ? 'Before' : 'After'}: ${vp}, ${d} m, ${light}` }))),
        { title: `${L} through the town's 72 degree lens, ${vp}, ${light}. Top: before. Bottom: after.`, cell: vp === 'phone' ? 220 : 420 });
    }
  }
  await sheet(path.join(out, 'pairs', `${who}-turntable.jpg`), ['today', 'candidate'].map(m =>
    TURN.map(b => ({ file: f(who, `${m}-turn-${String(b).padStart(3, '0')}.jpg`), caption: `${m === 'today' ? 'Before' : 'After'} ${b} deg` }))),
    { title: `${L}, turntable at 1.5 m, light kept by the camera. Top: before. Bottom: after.`, cell: 170 });
  await sheet(path.join(out, 'pairs', `${who}-talking.jpg`), ['today', 'candidate'].map(m =>
    TALK.map((o, i) => ({ file: f(who, `${m}-talk-${i}.jpg`), caption: `${m === 'today' ? 'Before' : 'After'} frame ${i + 1}` }))),
    { title: `${L}, talking at 1.5 m (six frames). Top: before. Bottom: after.`, cell: 200 });
  for (const light of LIGHTS) for (const d of DISTANCES) cmp.push({ who, shot: `desktop-${light}-${d}m-head`, caption: `${L}, ${d} m, ${light}` });
  cmp.push({ who, shot: 'turntable', caption: `${L}, turntable`, sheet: true });
}
// Ten blind pairs (8 stills + a turntable each): A and B by a seeded draw; the key is separate.
let a = seed >>> 0;
const rand = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const key = [];
for (const [n, c] of cmp.slice(0, 10).entries()) {
  const flip = rand() < 0.5, order = flip ? ['candidate', 'today'] : ['today', 'candidate'];
  const id = String(n + 1).padStart(2, '0');
  if (c.sheet) {
    await sheet(path.join(out, 'blind', `${id}.jpg`), order.map(m => TURN.map(b => ({ file: f(c.who, `${m}-turn-${String(b).padStart(3, '0')}.jpg`) }))),
      { title: `Pair ${id}: ${c.caption}. Which row looks more like a photograph of a real person, A (top) or B (bottom)?`, cell: 170, label: false });
  } else {
    await sheet(path.join(out, 'blind', `${id}.jpg`), [order.map((m, k) => ({ file: f(c.who, `${m}-${c.shot}.jpg`), caption: k ? 'B' : 'A' }))],
      { title: `Pair ${id}: ${c.caption}. Which looks more like a photograph of a real person?`, cell: 360 });
  }
  key.push({ pair: id, subject: c.caption, A: order[0], B: order[1] });
}
await writeFile(path.join(out, 'blind', 'key.json'), JSON.stringify({ seed, note: 'Open only after the review is answered.', key }, null, 2) + '\n');
if (!args.includes('--sheets-only')) await writeFile(path.join(out, 'rig.json'), JSON.stringify(record, null, 2) + '\n');
await browser.close(); server.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`closeup_pair_h08: ${Object.keys(record.people).join(', ')} -> ${out}`);
