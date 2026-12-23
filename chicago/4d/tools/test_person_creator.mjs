// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * test_person_creator.mjs — the character creator (T-3553; Kevin, 2026-11-27: "much more rich with
 * more preview simpler buttons and graphics ... best practice build your character style
 * interfaces from aaa games").
 *
 * In a browser, the real You tab, creator, catalog and face library, with a stand-in portrait (no
 * 3D world: the drawing is person-portrait.js's, held to its rules here by its source): the tab
 * opens the creator; every category draws its choices; a choice is the person's at once, Undo
 * takes it back, Randomize keeps the body style, Esc closes; the option pictures are drawn for
 * the open category only, the person's own from their own figure; on a phone (390 x 780) nothing
 * runs off the side and the foot's buttons are a finger wide.
 *
 * The gate runs it bare: the rules by the source, and the creator's own pure parts in node (the
 * gate's runners have no browser). `--browser` adds the walk-through in a real browser, desktop
 * and phone: run it by hand before a creator change ships.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import http from 'node:http';
import { createRequire, registerHooks } from 'node:module';

const root = path.resolve(import.meta.dirname, '..');
const web = path.join(root, 'renderers/web');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// --- the drawing's rules, by its source (the browser here has no people layer to draw)
const pp = read('renderers/web/js/person-portrait.js');
ok(/PIXEL_PACK_BUFFER/.test(pp) && /fenceSync/.test(pp) && /clientWaitSync/.test(pp) && !/readRenderTargetPixelsAsync/.test(pp),
  'the portrait reads its pixels through a pack buffer behind a fence (crowd.js readLater), never three\'s async read');
ok(/gl\.bindBuffer\(gl\.PIXEL_PACK_BUFFER, null\);\s*const fence/.test(pp), 'the pack buffer is unbound before the fence (gpu-pick reads after it)');
ok(/targets\.get\(size\)/.test(pp) && (pp.match(/new THREE\.WebGLRenderTarget/g) ?? []).length === 1, 'one render target a size, made once');
ok(/PREVIEW_PERSON_ID = `\$\{VISITOR_PERSON_ID\}:preview`/.test(pp) && /personId: PREVIEW_PERSON_ID/.test(pp),
  'a preview is built under a row of its own, never the visitor\'s');
ok(/function forget\(\) \{\s*gen\+\+;/.test(pp) && /if \(g !== gen \|\| held \|\| closed \|\| tier !== detail\(\)( \|\| level !== levelOf\(\))?\) \{ await retire\(actor\);/.test(pp),
  'a figure built for a choice changed while it built is let go, not kept as the person (Randomize pressed twice)');
// Kevin 2026-12-07 ("i have mustache selected in the character builder and i dont see a mustache in
// preview"): the stage's figure leaves the town's hair budget before its body (and so its strand hair:
// the cut's strands and the whiskers) is built, or its hair is grown switched off and never admitted.
ok(/actor\.hairBudget\?\.unregister\(actor\);\s*actor\.hairBudget = null;[\s\S]{0,200}await actor\.setLod\(level\)/.test(pp),
  'the portrait\'s figure is out of the town\'s hair budget before it is built: its strands and whiskers are drawn');
ok(/function bareHead\(actor, bare\)/.test(pp) && (pp.match(/bareHead\(actor, /g) ?? []).length >= 3 && /rehat\?\.\(\)/.test(pp),
  'the portrait can draw the head bare, the strands under the hat looked for again');
const pcs = read('renderers/web/js/person-creator.js');
ok(/const bare = \(\) => tab === 'hair';/.test(pcs) && /`cut:\$\{c\.id\}`[^\n]*bare: true/.test(pcs) && /`facial:\$\{f\.id\}`[^\n]*bare: true/.test(pcs),
  'on Hair the person, the cuts and the whiskers are drawn with the hat off');
ok(/function turnTo/.test(pp) && /while \(wanted\)/.test(pp), 'a drag draws only the newest turn');
ok(!/<link[^>]+person-creator\.css/.test(read('renderers/web/index.html')), 'the creator\'s styles load with it, not with the page');
const pc = read('renderers/web/js/person-creator.js');
ok(pc.includes('faceGroups(') && pc.includes("role: 'tablist'") && pc.includes('pc-band'), 'the creator shows the face library by type, in bands');
ok(!/\b(men|women|man|woman|male|female|masculine|feminine|gender)\b/i.test(pc.match(/CREATOR_TABS = [\s\S]*?\]\);/)[0]), 'no category named for a sex');

// --- in node: the creator's pure parts, on the real catalog
{
  const C = await import('../renderers/web/js/person-creator.js');
  const P = await import('../renderers/web/js/visitor-person.js');
  const catalog = JSON.parse(read('data/humans/visitor_person.json'));
  ok(C.CREATOR_TABS.length === 5 && C.CREATOR_TABS.every((t) => t.id && t.label && C.CREATOR_ICONS.includes(t.icon)), 'five categories, each with its icon');
  const man = P.normalChoice({ sex: 'male' }, catalog);
  const navy = P.patchedChoice(man, { outfit: 'working', look: 'navy' }, '1904', catalog);
  const line = C.summaryOf(catalog, navy, P.yearChoice(navy, '1904', catalog));
  ok(/Shirt and waistcoat, navy/.test(line) && !/\b(male|female)\b/i.test(line), `the summary names the outfit and its colouring, never a sex (${line})`);
  const first = P.outfitLooks(P.yearChoice(man, '1904', catalog).outfit)[0].id;
  ok(C.choiceKey(P.patchedChoice(man, { look: first }, '1904', catalog), '1904', catalog) === C.choiceKey(man, '1904', catalog),
    'a choice drawn alike keys alike (an outfit\'s first colouring, named or not): its picture is the person\'s own figure');
  ok(C.choiceKey(navy, '1904', catalog) !== C.choiceKey(man, '1904', catalog), 'and a colouring drawn otherwise keys otherwise');
  ok(C.choiceKey({ ...navy, saved: 'later' }, '1904', catalog) === C.choiceKey(navy, '1904', catalog), 'when a choice was kept is not how it is drawn');
  ok(catalog.hair_colours.every((h) => /^rgb\(\d+, \d+, \d+\)$/.test(C.hairSwatch(h.id) ?? '')), 'every hair colour has its swatch');
}

// Actual portrait lifecycle without a GPU: real Three scene/targets and real visitorActor,
// with a renderer that reads pixels synchronously. Readiness and retirement are observable.
{
  const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
  const hooks = registerHooks({ resolve: (spec, context, next) => spec === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
    : spec.startsWith('three/addons/') ? { url: vendor + 'addons/' + spec.slice(13), shortCircuit: true } : next(spec, context) });
  const THREE = await import('three');
  const { createPersonPortrait } = await import('../renderers/web/js/person-portrait.js');
  const { createVisitorPerson } = await import('../renderers/web/js/visitor-person.js');
  hooks.deregister();
  const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const wasImageData = globalThis.ImageData, wasBitmap = globalThis.createImageBitmap;
  globalThis.ImageData = class { constructor(data, width, height) {
    this.data = typeof data === 'number' ? new Uint8ClampedArray(data * width * 4) : data;
    this.width = typeof data === 'number' ? data : width; this.height = typeof data === 'number' ? width : height;
  } };
  let painted = 0, draws = 0, targetDisposed = 0, nextLod = null, nextSettled = null;
  const actors = [], loaded = deferred();
  const humans = { tier: 'balanced', assets: { variation: async () => ({ persons: {} }) }, createActor() {
    const root = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.6, 0.2), new THREE.MeshBasicMaterial());
    root.add(mesh);
    const lod = nextLod, settled = nextSettled; nextLod = nextSettled = null;
    const layers = [];
    const layer = name => ({ bound: true, apply(dt, opts) {
      assert.equal(dt, 0);
      assert.equal(opts.state, 'standing');
      assert.equal(opts.root, root);
      assert.equal(opts.cloth, actor.skirt.depth);
      assert.equal(opts.busy, true);
      layers.push(name);
    } });
    const actor = { root, body: { meshes: [mesh] }, disposed: 0, layers,
      life: layer('life'), actions: { ...layer('hands'), carrying: 'l' },
      skirt: { ...layer('skirt'), depth() {} }, joints: { bound: true, apply() { layers.push('joints'); } },
      async setLod() { await lod?.promise; }, play() {},
      dispose() { actor.disposed++; root.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); },
      whenSettled() { return settled?.promise ?? Promise.resolve(); } };
    actors.push(actor); return actor;
  } };
  let target = null;
  const watched = new WeakSet();
  const renderer = { getRenderTarget: () => target, getClearColor: c => c.set(0), getClearAlpha: () => 0,
    setRenderTarget(value) { target = value; if (value && !watched.has(value)) { watched.add(value); value.addEventListener('dispose', () => targetDisposed++); } },
    setClearColor() {}, clear() {}, render() { draws++; }, getContext: () => ({}), readRenderTargetPixels(rt, x, y, w, h, pixels) { pixels.fill(128); } };
  const canvas = { width: 8, height: 12, getContext: () => ({ putImageData() { painted++; }, clearRect() {}, drawImage() { painted++; } }) };
  const catalog = JSON.parse(read('data/humans/visitor_person.json'));
  const person = createVisitorPerson({ catalog });
  const portrait = createPersonPortrait({ renderer, humans: () => humans, person, ready: () => loaded.promise });
  try {
    const first = portrait.draw(canvas, { year: '1904' });
    await tick();
    ok(actors.length === 1 && draws === 0 && painted === 0, 'the actual portrait builds but never paints before likeness maps are ready');
    loaded.resolve();
    ok(await first && painted === 1, 'the actual portrait paints after readiness completes');
    await portrait.turnTo(canvas, { year: '1904', turn: 30 });
    ok(actors.length === 1 && painted === 2, 'turning retains the already-built figure');
    assert.deepEqual(actors[0].layers, ['life', 'hands', 'skirt', 'joints'], 'T-4560: one standing pose, held through a turn');
    const pending = deferred(); actors[0].whenSettled = () => pending.promise;
    const forgotten = portrait.forget();
    const replacing = portrait.draw(canvas, { year: '1904' });
    await tick();
    ok(actors[0].disposed === 1 && actors.length === 1, 'replacement waits for the old figure pending work after disposing it');
    pending.resolve(); await forgotten; await replacing;
    ok(actors.length === 2 && actors[1].disposed === 0, 'the replacement is built after the retirement barrier');
    humans.tier = 'light'; await portrait.draw(canvas, { year: '1904' });
    ok(actors.length === 3 && actors[1].disposed === 1, 'a detail-tier change replaces the portrait rather than retaining the old tier skin');

    // Forget during asynchronous bitmap readback must skip the stale canvas write, and must
    // retain the old actor/maps until that read has completed.
    const bitmap = deferred(); let bitmapClosed = 0;
    globalThis.createImageBitmap = () => bitmap.promise;
    const count = painted;
    const reading = portrait.draw(canvas, { year: '1904' });
    await tick();
    const retiring = portrait.forget(); await tick();
    ok(actors[2].disposed === 0, 'forget waits while a pixel read is still using the figure');
    bitmap.resolve({ close() { bitmapClosed++; } });
    ok(await reading === false && painted === count && bitmapClosed === 1, 'a stale bitmap is closed without painting over the replacement');
    await retiring;
    ok(actors[2].disposed === 1, 'the figure retires after the pending read');
    globalThis.createImageBitmap = undefined;

    const lod = nextLod = deferred(), work = nextSettled = deferred();
    const building = portrait.draw(canvas, { year: '1904' }); await tick();
    const closing = portrait.dispose();
    ok(portrait.dispose() === closing, 'portrait close returns one idempotent retirement barrier');
    lod.resolve(); await tick();
    ok(actors.at(-1).disposed === 1 && targetDisposed === 0, 'close disposes a late LOD build while retaining targets until actor work settles');
    work.resolve();
    ok(await building === false, 'a build completed after close is not shown');
    await closing;
    ok(targetDisposed === 1 && await portrait.draw(canvas, { year: '1904' }) === false, 'close releases the cached target after settlement and rejects further drawing');
  } finally { await portrait.dispose(); await person.dispose(); globalThis.ImageData = wasImageData; globalThis.createImageBitmap = wasBitmap; }
}

if (!process.argv.includes('--browser')) {
  console.log(`person creator (T-3553): ${n} checks PASS (source and node; the browser walk-through runs with --browser)`);
  process.exit(0);
}

// --- in a browser
// A tiny real PNG package exercises the browser decoder and local IndexedDB via the UI.
// Its flat pixels are a test input only; the UI walk-through still uses the stand-in portrait.
const testImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGNcUJ/yn4GBgYGJAQoAJpQChlBxNTUAAAAASUVORK5CYII=', 'base64');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const views = ['front', 'left45', 'left', 'right45', 'right', 'back'].map(view => ({ view, sha256: hash(view), size_px: [10, 10],
  crop_px: [0, 0, 10, 10], kind: view === 'front' ? 'observed' : 'reconstructed', derived_from: view === 'front' ? [] : [hash('front')] }));
const manifest = JSON.stringify({ version: 1, label: 'Visitor face test', sex: 'female', base_body: 'glessner_frances_m_1904', reference_age: 25.5,
  provenance: { source_id: 'private_self', citation: 'The visitor supplied their own photographs.', url: '', rights: 'own_photos', grade: 'reconstructed', views },
  face: { values: { nose_width: 0.2 } },
  skins: Object.fromEntries(['full', 'balanced', 'light'].map(tier => [tier, { map: 'skin', size_px: [2, 2],
    rects: [{ uv: [0, 0, 1, 1], px: [0, 0, 2, 2] }], mask: { px: [0, 0], scale: 0.25 }, tint: [1, 1, 1] }])),
  files: { skin: { mime: 'image/png', size_px: [2, 2], sha256: hash(testImage) } },
  quality: { profile_fitted: false, limits: ['Unpictured depth remains reconstructed.'] } });
const faceInput = JSON.stringify({ format: 'chicago4d_photo_template_v1', manifest, sha256: hash(manifest), files: { skin: testImage.toString('base64') } });
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const page = `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/renderers/web/css/walk.css"><link rel="stylesheet" href="/renderers/web/css/navigator.css">
<script type="importmap">{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js"}}</script>
<style>body{margin:0;padding:12px;background:var(--panel-solid)}</style></head>
<body><div class="settings-group" data-set-pane="show" hidden></div><script type="module">
import { loadVisitorPerson } from '/renderers/web/js/visitor-person.js';
import { createPhotoTemplateVault } from '/renderers/web/js/photo-template.js';
import { wirePersonSettings } from '/renderers/web/js/person-settings.js';
import { COMPLEXION_TINT, EYE_COLOUR } from '/renderers/web/js/human-looks.js';
const photoVault = createPhotoTemplateVault({ name: 'chicago4d.creator-test' });
const person = await loadVisitorPerson({ photoVault, dataBase: new URL('/data/', location.href), assetBase: new URL('/assets/', location.href), storage: localStorage });
const calls = [];
const fill = (c) => { const x = c.getContext('2d'); x.fillStyle = '#888'; x.fillRect(c.width * .4, c.height * .1, c.width * .2, c.height * .8); };
const portrait = {
  draw(c, o) { calls.push({ kind: 'draw', w: c.width, ...o }); fill(c); return Promise.resolve(true); },
  preview(c, who, o) { calls.push({ kind: 'preview', w: c.width, record: who.record(o.year), asset: who.asset(o.year), ...o }); fill(c); return Promise.resolve(true); },
  turnTo(c, o) { return this.draw(c, o); }, forget() { calls.push({ kind: 'forget' }); },
};
window.t = { person, calls, ui: wirePersonSettings({ person, year: '1904', portrait, tints: COMPLEXION_TINT, eyes: EYE_COLOUR }) };
document.querySelector('[data-set-pane="you"]').hidden = false;
document.body.dataset.ready = '1';
</script></body></html>`;
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(page); }
  const f = path.join(root, path.normalize(u));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); res.end(b); });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: process.env.T3932_LAYOUT_ONLY ? ['--disable-gpu', '--disable-software-rasterizer'] : [] });
try {
  for (const [name, width, height] of [['desktop', 1280, 800], ['phone', 390, 780]]) {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base);
    await p.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
    const summary = await p.textContent('#s-person .person-summary');
    ok(/Style 1/.test(summary) && !/male|female/i.test(summary), `${name}: the You tab says what the person is (${summary})`);
    ok(await p.locator('#s-person select').count() === 0, `${name}: the You tab has no lists to scroll: one button opens the creator`);
    await p.click('#s-person .person-edit');
    await p.waitForSelector('dialog.person-creator[open]');
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('dialog.person-creator')).position === 'fixed'), `${name}: the creator is full screen, its styles loaded with it`);
    ok(await p.locator('.pc-tab[role="tab"]').count() === 5, `${name}: five categories, each a tab`);
    const tiles = {};
    for (const tab of ['body', 'face', 'skin', 'hair', 'clothes']) {
      await p.click(`.pc-tab[data-tab="${tab}"]`);
      await p.waitForTimeout(150);
      tiles[tab] = await p.locator('.pc-panel [role="radio"]').count();
      const wide = await p.evaluate(() => { const d = document.querySelector('dialog.person-creator'); return Math.max(d.scrollWidth, document.querySelector('.pc-panel').scrollWidth) - innerWidth; });
      ok(wide <= 0, `${name}/${tab}: nothing runs off the side (${wide} px over)`);
    }
    ok(tiles.body === 6 && tiles.skin >= 14 && tiles.hair >= 13 && tiles.clothes >= 2 && tiles.face > 20,
      `${name}: every category is picture choices (${Object.entries(tiles).map(([k, v]) => `${k} ${v}`).join(', ')})`);
    // Colourings (Kevin, 2026-11-27: "provide better coloring and more options"): the outfit's,
    // drawn, under the outfits; one picked is worn at once.
    await p.click('.pc-tab[data-tab="clothes"]');
    await p.waitForTimeout(150);
    const colours = p.locator('.pc-panel [role="radiogroup"][aria-label="Colour"] [role="radio"]');
    ok(await colours.count() >= 4 && await p.locator('.pc-panel [role="radiogroup"][aria-label="Colour"] canvas.pc-pic').count() === await colours.count(),
      `${name}: the working clothes' colourings, each drawn (${await colours.count()})`);
    const look = await p.evaluate(() => t.person.year('1904').look?.id);
    await p.click('.pc-panel [role="radiogroup"][aria-label="Colour"] [role="radio"][aria-checked="false"] >> nth=0');
    ok(await p.evaluate((l) => t.person.year('1904').look?.id !== l && t.person.record('1904').dress?.look === t.person.year('1904').look?.id, look),
      `${name}: a colouring picked is the person's at once`);
    await p.click('.pc-undo');
    // The pictures: the open category's only; the person's own from their own figure.
    const seen = await p.evaluate(() => t.calls.filter((c) => c.kind === 'preview').map((c) => c.record.looks?.face_pick ?? c.record.sex));
    ok(seen.length > 0, `${name}: option pictures are drawn (${seen.length})`);
    const own = await p.evaluate(() => t.calls.filter((c) => c.kind === 'preview' && c.asset === t.person.asset('1904')
      && JSON.stringify(c.record) === JSON.stringify(t.person.record('1904'))).length);
    ok(own === 0, `${name}: the person as they are is drawn from their own figure, never built again`);
    // A choice, Undo, Randomize.
    await p.click('.pc-tab[data-tab="hair"]');
    const was = await p.evaluate(() => t.person.choice.hair_colour);
    await p.click('.pc-swatch[aria-checked="false"] >> nth=0');
    const now = await p.evaluate(() => t.person.choice.hair_colour);
    ok(now !== was && await p.locator('.pc-swatch[aria-checked="true"]').count() === 1, `${name}: a swatch is the person's at once (${was} to ${now})`);
    await p.click('.pc-undo');
    ok(await p.evaluate(() => t.person.choice.hair_colour) === was, `${name}: Undo takes it back`);
    ok(await p.locator('.pc-undo').isDisabled(), `${name}: and has nothing more to undo`);
    const sex = await p.evaluate(() => t.person.choice.sex);
    await p.click('.pc-roll');
    ok(await p.evaluate((s) => t.person.choice.sex === s, sex), `${name}: Randomize keeps the body style`);
    if (name === 'phone') {
      const foot = await p.evaluate(() => [...document.querySelectorAll('.pc-foot-btn')].map((b) => { const r = b.getBoundingClientRect(); return [r.height, r.right <= innerWidth, r.bottom <= innerHeight]; }));
      ok(foot.length === 4 && foot.every(([h, inX, inY]) => h >= 44 && inX && inY), `${name}: the foot's four buttons are a finger tall and on the screen (${JSON.stringify(foot)})`);
      const pad = await p.evaluate(() => innerWidth - document.querySelector('.pc-done').getBoundingClientRect().right);
      ok(pad >= 6, `${name}: Done sits clear of the screen's edge (${pad} px)`);
      const view = await p.evaluate(() => document.querySelector('.pc-view').getBoundingClientRect().height);
      ok(view >= 200, `${name}: the person stands ${Math.round(view)} px tall over the choices`);
    }
    // Turning: the arrows draw the same figure turned, no build.
    const before = await p.evaluate(() => t.calls.filter((c) => c.kind === 'forget').length);
    await p.click('.pc-turn-right');
    await p.waitForTimeout(450);
    ok(await p.evaluate((b) => t.calls.filter((c) => c.kind === 'forget').length === b && t.calls.some((c) => c.kind === 'draw' && c.turn > 0), before),
      `${name}: a turn draws the figure turned, nothing built again`);
    // The face up close is looked at from the front, whatever the turn.
    await p.click('.pc-seg [data-frame="face"]');
    await p.waitForTimeout(200);
    ok(await p.evaluate(() => { const d = t.calls.filter((c) => c.kind === 'draw' && c.w === 480).at(-1); return d.frame === 'face' && d.turn === 0; }), `${name}: the face zoom turns to the front`);
    const portraitLayout = await p.evaluate(() => {
      const stage = document.querySelector('.pc-stage'), canvas = document.querySelector('.pc-view'), tools = document.querySelector('.pc-stage-tools');
      const rect = n => { const r = n.getBoundingClientRect(); return { left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:r.width, height:r.height }; };
      const css = getComputedStyle(canvas);
      return { stage:rect(stage), canvas:rect(canvas), tools:rect(tools), computedCanvas:{width:css.width,height:css.height,alignSelf:css.alignSelf,aspectRatio:css.aspectRatio,maxWidth:css.maxWidth}, shellRows:getComputedStyle(document.querySelector('.pc-shell')).gridTemplateRows, stageRows:getComputedStyle(stage).gridTemplateRows,
        layoutOnly:true, actorRendered:false, viewport:[innerWidth,innerHeight] };
    });
    if (name === 'phone') {
      const {stage,canvas,tools} = portraitLayout;
      ok(canvas.top >= stage.top && canvas.bottom <= tools.top && canvas.left >= stage.left && canvas.right <= stage.right,
        `${name}: the entire face canvas fits above the view controls (${JSON.stringify(portraitLayout)})`);
    }
    if (process.env.T3932_LAYOUT_EVIDENCE) {
      fs.mkdirSync(process.env.T3932_LAYOUT_EVIDENCE, { recursive:true });
      fs.writeFileSync(path.join(process.env.T3932_LAYOUT_EVIDENCE, `${name}-layout.json`), JSON.stringify(portraitLayout,null,2)+'\n');
    }
    // Prepared face file: import does not apply; body mismatch refuses; preview is isolated;
    // Use applies the ID only, and Remove restores the library and releases local URLs.
    await p.click('.pc-tab[data-tab="face"]');
    await p.locator('input[type="file"]').setInputFiles({ name: 'visitor.chicagoface.json', mimeType: 'application/json', buffer: Buffer.from(faceInput) });
    await p.waitForSelector('[data-photo-id]');
    ok(await p.evaluate(() => !t.person.choice.photo_template) && await p.locator('[data-photo-action="use"]').isDisabled(), `${name}: importing is a draft and a body mismatch disables Use`);
    ok(/Choose a matching body style/.test(await p.textContent('.pc-panel')), `${name}: the mismatch names a matching body style`);
    await p.click('.pc-tab[data-tab="body"]');
    await p.click('.pc-tile[title="Style 2"]');
    await p.click('.pc-tab[data-tab="face"]');
    await p.click('[data-photo-action="preview"]');
    await p.waitForFunction(() => t.calls.some(call => call.kind === 'preview' && call.record?.photo_template));
    ok(await p.evaluate(() => !t.person.choice.photo_template && t.calls.some(call => call.record?.face?.values.nose_width === 0.2 && call.record?.skin?.map.startsWith('blob:'))), `${name}: Preview draws the fitted row without changing the chosen person`);
    await p.click('[data-view="side"]'); await p.waitForTimeout(450);
    ok(await p.evaluate(() => t.calls.some(call => call.kind === 'preview' && call.record?.photo_template && call.turn > 30)), `${name}: an imported preview can be turned for review`);
    await p.click('[data-photo-action="use"]');
    await p.waitForFunction(() => t.person.photoTemplate?.state === 'ready');
    const flushed = await p.evaluate(async () => {
      const before = t.calls.filter(c => c.kind === 'draw' && c.w === 480).length;
      t.person.set({ hair_colour: t.person.choice.hair_colour });
      await t.ui.creator.settle();
      return t.calls.filter(c => c.kind === 'draw' && c.w === 480).length > before && document.querySelector('.pc-busy').hidden;
    });
    ok(flushed, `${name}: settle flushes and waits for a debounced post-choice portrait draw`);
    ok(await p.evaluate(() => t.person.choice.photo_template?.length === 64 && !/blob:|nose_width|base64/.test(localStorage.getItem(t.person.catalog.storage_key))), `${name}: Use keeps the ID only in the visitor choice`);
    ok(/25.5/.test(await p.textContent('.pc-panel')) && /Saved on this device/.test(await p.textContent('.pc-panel')), `${name}: reference age and cross-device storage are visible`);
    if (name === 'phone') ok(await p.evaluate(() => {
      const canvas=document.querySelector('.pc-view').getBoundingClientRect(),stage=document.querySelector('.pc-stage').getBoundingClientRect(),tools=document.querySelector('.pc-stage-tools').getBoundingClientRect();
      return canvas.top >= stage.top && canvas.bottom <= tools.top && canvas.left >= stage.left && canvas.right <= stage.right;
    }), `${name}: an imported face uses the same complete, unobscured canvas`);
    const overflow = await p.evaluate(() => document.querySelector('.pc-panel').scrollWidth - document.querySelector('.pc-panel').clientWidth);
    ok(overflow <= 0, `${name}: the prepared-face controls fit the panel (${overflow} px over)`);
    if (process.env.T3932_EVIDENCE) {
      fs.mkdirSync(process.env.T3932_EVIDENCE, { recursive: true });
      await p.screenshot({ path: path.join(process.env.T3932_EVIDENCE, `${name}-creator-ui-standin.png`) });
    }
    await p.locator('input[type="file"]').setInputFiles({ name: 'broken.chicagoface.json', mimeType: 'application/json', buffer: Buffer.from('{broken') });
    await p.waitForFunction(() => document.querySelector('[data-photo-status]')?.textContent.includes('JSON'));
    ok(await p.evaluate(id => t.person.choice.photo_template === id && t.person.record('1904').face.values.nose_width === 0.2, hash(manifest)), `${name}: a rejected import preserves the selected fitted face`);
    await p.click('[data-photo-action="remove"]');
    await p.waitForFunction(() => !t.person.choice.photo_template && document.querySelectorAll('[data-photo-id]').length === 0);
    ok(await p.evaluate(() => !t.person.record('1904').skin && t.person.photoVault.stats().active_urls === 0 && t.person.photoVault.persistent), `${name}: Remove restores the library and frees all fitted URLs from the real persistent vault`);
    await p.keyboard.press('Escape');
    ok(await p.evaluate(() => !document.querySelector('dialog.person-creator').open), `${name}: Esc closes it`);
    const after = await p.evaluate(() => t.calls.length);
    await p.waitForTimeout(300);
    ok(await p.evaluate((a) => t.calls.filter((c, i) => i >= a && c.kind === 'preview').length === 0, after), `${name}: closed, no more pictures are drawn`);
    ok(errors.length === 0, `${name}: no page errors (${errors.join('; ')})`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`person creator (T-3553): ${n} checks PASS`);
