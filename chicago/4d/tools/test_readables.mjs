#!/usr/bin/env node
/**
 * T-4033 — documents a visitor can read where they lie, in every year.
 *
 *     node tools/test_readables.mjs
 *
 * Headless, on the committed data/readables/<scene>.json, a made-up placement for every
 * structure they name (a turn and a shift each), and a canvas that paints nothing:
 *
 *   drawn     every readable is one sheet in ONE paper mesh (one material, one atlas), and the
 *             boards and posts are one more: two draws a scene at most, a few hundred triangles;
 *   placed    a wall sheet goes through the structure's own placement (buildings.js `matrixOf`),
 *             so it lands on the wall the model draws and faces out of it; a board and a paper
 *             on the walk stand on the ground under their derived spot;
 *   worked    each one is an ordinary Interact thing (kind `readable`, one action, Read, its
 *             mesh as `object` for a use-outline), and working it opens its card;
 *   picked    the crosshair on a sheet answers that sheet's record, and nothing past PICK_M;
 *   read      the card shows the excerpt's words exactly as the record holds them, marked
 *             untranslatable, with its citation, its picture and the liberty; the reading-level
 *             table carries its retellings; Escape and the close key put it away;
 *   inert     no data base and no list: an empty group, nothing fetched.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { createReadables, sheetFrame, atlasCells, bearingVector, REACH_M, PICK_M } = await import('../renderers/web/js/readables.js');
const { createReadableCard, levelEntries, dateWords } = await import('../renderers/web/js/readable-card.js');
const { createInteractions } = await import('../renderers/web/js/interact.js');
const { lookup, clearTables } = await import('../renderers/web/js/reading-level.js');

let passed = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); passed++; };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

// A canvas whose context draws nothing and measures text at half its size.
const ctx = new Proxy({ measureText: (s) => ({ width: String(s).length * 8 }) }, {
  get: (t, k) => (k in t ? t[k] : (typeof k === 'string' ? (() => {}) : undefined)), set: () => true });
const fakeCanvasDoc = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const scenes = ['1812', '1835', '1871', '1904'];
const docs = Object.fromEntries(scenes.map((s) => [s, JSON.parse(fs.readFileSync(new URL(`../data/readables/${s}.json`, import.meta.url)))]));

// A made-up placement for every structure: a turn and a shift of its own.
const matrices = new Map();
const buildings = { matrixOf(id) {
  if (!matrices.has(id)) {
    const k = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const m = new THREE.Matrix4().makeRotationY((k % 360) * Math.PI / 180).setPosition(k % 97, 1.5, -(k % 53));
    matrices.set(id, m);
  }
  return matrices.get(id);
} };
const groundAt = () => 2;

for (const scene of scenes) {
  const doc = docs[scene];
  const opened = [];
  const layer = await createReadables({ doc, sceneId: scene, buildings, groundAt, read: (r, how) => opened.push([r.id, how.by]), document: fakeCanvasDoc });
  const n = doc.readables.length;
  ok(n >= 2, `${scene}: a few documents to read (${n})`);
  ok(layer.list.length === n && layer.things.length === n, `${scene}: every readable is drawn and is a thing`);
  const meshes = layer.group.children;
  ok(meshes.length <= 2 && layer.census.draws === meshes.length, `${scene}: at most two draws (${layer.census.draws})`);
  ok(layer.census.triangles < 600, `${scene}: a few hundred triangles (${layer.census.triangles})`);
  const paper = meshes.find((m) => m.name === 'readables');
  ok(paper && paper.geometry.getAttribute('position').count === n * 6, `${scene}: one quad of paper each, in one mesh`);
  ok(paper.material.map && layer.census.atlas === 1024, `${scene}: one atlas, 1024 px on a desktop`);
  const boards = doc.readables.filter((r) => r.place.mount === 'board').length;
  ok(!!meshes.find((m) => m.name === 'readable-boards') === boards > 0, `${scene}: a board mesh only where a board stands`);

  // Placed: the wall sheets through their structure's placement, the rest on the ground.
  doc.readables.forEach((r, i) => {
    const f = sheetFrame(r, buildings, groundAt);
    if (r.place.mount === 'wall') {
      const want = new THREE.Vector3(...r.at).applyMatrix4(buildings.matrixOf(r.place.structure));
      ok(f.centre.distanceTo(want) < 0.02, `${scene} ${r.id}: on the wall its building's placement puts it on`);
      const nm = new THREE.Matrix3().getNormalMatrix(buildings.matrixOf(r.place.structure));
      const out = new THREE.Vector3(...r.normal).applyMatrix3(nm).normalize();
      ok(f.face.dot(out) > 0.99, `${scene} ${r.id}: facing out of its wall`);
      ok(near(f.h, r.place.size[1]) && near(f.w, r.place.size[0]), `${scene} ${r.id}: at its own size`);
    } else if (r.place.mount === 'board') {
      ok(near(f.centre.y, 2 + 1.45, 0.05), `${scene} ${r.id}: on its board at reading height`);
      const [x, , z] = bearingVector(r.facing_deg);
      ok(near(f.face.x, x) && near(f.face.z, z), `${scene} ${r.id}: facing the way the tool derived`);
    } else {
      ok(near(f.centre.y, 2.025, 0.01) && f.face.y === 1, `${scene} ${r.id}: lying face up on the ground`);
    }

    // Read the right way round: from in front of it, the sheet's u runs to the reader's right, its
    // v up the page (for a paper on the walk, toward the house), and its face is lit from the front.
    const pos = paper.geometry.getAttribute('position'), uv = paper.geometry.getAttribute('uv'), nor = paper.geometry.getAttribute('normal');
    const v0 = new THREE.Vector3().fromBufferAttribute(pos, i * 6), v1 = new THREE.Vector3().fromBufferAttribute(pos, i * 6 + 1), v2 = new THREE.Vector3().fromBufferAttribute(pos, i * 6 + 2);
    const readerForward = f.kind === 'flat' ? f.up.clone() : f.face.clone().multiplyScalar(-1);
    const readerRight = new THREE.Vector3().crossVectors(readerForward, new THREE.Vector3(0, 1, 0)).normalize();
    ok(uv.getX(i * 6 + 1) > uv.getX(i * 6) && v1.clone().sub(v0).dot(readerRight) > 0, `${scene} ${r.id}: its lines run left to right as its reader sees them`);
    const upPage = f.kind === 'flat' ? readerForward : new THREE.Vector3(0, 1, 0);
    ok(uv.getY(i * 6 + 2) > uv.getY(i * 6 + 1) && v2.clone().sub(v1).dot(upPage) > 0, `${scene} ${r.id}: its head is at the top of the page`);
    const lit = f.kind === 'flat' ? new THREE.Vector3(0, 1, 0) : f.face;
    ok(new THREE.Vector3().fromBufferAttribute(nor, i * 6).dot(lit) > 0.99, `${scene} ${r.id}: its face is the one turned to its reader`);

    // Worked: an ordinary Interact thing, reachable from in front of it.
    const thing = layer.things[i];
    ok(thing.kind === 'readable' && thing.state === 'shown' && thing.reach === REACH_M, `${scene} ${r.id}: an Interact thing`);
    ok(thing.object === paper, `${scene} ${r.id}: its mesh is there for a use-outline`);
    ok(Math.hypot(thing.at[0] - f.centre.x, thing.at[1] + f.centre.z) <= 1.01, `${scene} ${r.id}: worked from a step in front of it`);

    // Picked: the crosshair from a step in front of the sheet answers it.
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
    const eye = f.kind === 'flat' ? f.centre.clone().add(new THREE.Vector3(0, 1.6, 0)) : f.centre.clone().addScaledVector(f.face, 1.5);
    camera.position.copy(eye);
    camera.lookAt(f.centre);
    camera.updateMatrixWorld(true);
    paper.updateMatrixWorld(true);
    const hit = layer.pickAt(new THREE.Vector2(0, 0), camera);
    ok(hit?.readable?.id === r.id && hit.distance < 2, `${scene} ${r.id}: the crosshair on it answers it`);
    const far = f.kind === 'flat' ? f.centre.clone().add(new THREE.Vector3(0, PICK_M + 5, 0)) : f.centre.clone().addScaledVector(f.face, PICK_M + 5);
    camera.position.copy(far); camera.lookAt(f.centre); camera.updateMatrixWorld(true);
    ok(layer.pickAt(new THREE.Vector2(0, 0), camera) === null, `${scene} ${r.id}: too far to read, it is not picked`);
  });

  const interactions = createInteractions();
  for (const thing of layer.things) interactions.add(thing);
  const first = layer.things[0];
  const res = interactions.act(first.id);
  interactions.update(0.1);
  ok(res.ok && opened.length === 1 && opened[0][0] === first.readable.id, `${scene}: Read opens its card, once`);
  ok(interactions.get(first.id).state === 'shown', `${scene}: and it stays where it lies`);
  layer.dispose();
}

// Low spec: half the atlas.
{
  const layer = await createReadables({ doc: docs['1835'], sceneId: '1835', buildings, groundAt, lowSpec: true, document: fakeCanvasDoc });
  ok(layer.census.atlas === 512, 'a phone letters the sheets on a 512 px atlas');
}
// The atlas cells never overlap and keep each sheet's shape.
{
  const cells = atlasCells([[0.3, 0.42], [0.45, 0.6], [0.4, 0.52]], 1024);
  for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) {
    const a = cells[i], b = cells[j];
    ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `atlas cells ${i} and ${j} do not overlap`);
  }
  ok(Math.abs(cells[0].w / cells[0].h - 0.3 / 0.42) < 0.02, 'a sheet keeps its shape in the atlas');
}
// T-4172 (L14): a sheet on a building the fire burns goes with it, and comes back if the fire is put back.
{
  const doc = docs['1871'];
  const gone = new Map();
  const layer = await createReadables({ doc, sceneId: '1871', buildings, groundAt, document: fakeCanvasDoc,
    gone: (thing, g) => gone.set(thing.id, g) });
  const target = layer.things[0];
  const [tx, tz] = [target.sheet.centre.x, -target.sheet.centre.z];
  const at = (phase, extra = {}) => (e, n) => (Math.hypot(e - tx, n - tz) < 0.5 ? { phase, ...extra } : { phase: 'none' });
  const paper = layer.group.children.find((m) => m.name === 'readables');
  const area = (i) => { const p = paper.geometry.getAttribute('position').array; const a = i * 18;
    return Math.hypot(p[a + 3] - p[a], p[a + 4] - p[a + 1], p[a + 5] - p[a + 2]); };
  const w0 = area(0);
  ok(layer.burn(at('before', { minutesToFront: 30 })) === 0 && area(0) === w0 && !gone.size, 'before the fire reaches it, a sheet is as it was');
  layer.burn(at('burning', { char: 0.1, heat: 0.5 }));
  const c = paper.geometry.getAttribute('color').array;
  ok(area(0) === w0 && c[0] < 1 && c[0] > 0.05 && gone.get(target.id) === false, 'catching, the paper browns and can still be read');
  ok(layer.burn(at('burning', { char: 0.5, heat: 1 })) === 1 && area(0) === 0 && gone.get(target.id) === true, 'burning, the paper is gone and no longer read');
  ok(layer.pickAt(null, null) === null, 'a gone sheet is not picked');
  layer.burn(at('burnt', { char: 1, heat: 0 }));
  const boards = layer.group.children.find((m) => m.name === 'readable-boards');
  if (boards && doc.readables[0].place.mount === 'board') {
    const p = boards.geometry.getAttribute('position').array;
    ok(p[0] === p[3] && p[1] === p[4] && p[2] === p[5], 'burnt out, its board and post are gone too');
  }
  ok(layer.burn(() => ({ phase: 'none' })) === 0 && area(0) === w0 && gone.get(target.id) === false, 'the fire put back, the sheet is back and read again');
  layer.burn(at('burnt', { char: 1, heat: 0 }));
  ok(area(0) === 0 && area(1) > 0, 'a sheet the fire never reached is untouched');
}
// Inert.
{
  const layer = await createReadables({});
  ok(layer.group.children.length === 0 && layer.things.length === 0 && layer.pickAt() === null, 'no data base: nothing drawn, nothing fetched');
}

// ── The card ──────────────────────────────────────────────────────────────────────────
class Node {
  constructor(tag) { this.tagName = tag; this.children = []; this.hidden = false; this.attrs = {}; this.listeners = {}; this._text = ''; this.className = ''; this.title = ''; this.innerHTML = ''; }
  append(...n) { this.children.push(...n); }
  replaceChildren(...n) { this.children = n; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return k in this.attrs; }
  addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); }
  click() { for (const fn of this.listeners.click ?? []) fn({}); }
  focus() { doc.activeElement = this; }
  contains(n) { return n === this || this.children.some((c) => c.contains?.(n)); }
  set textContent(v) { this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  all(cls, out = []) { if (this.className.split(' ').includes(cls)) out.push(this); for (const c of this.children) c.all?.(cls, out); return out; }
  find(cls) { return this.all(cls)[0] ?? null; }
}
const doc = { body: new Node('body'), activeElement: null, createElement: (t) => new Node(t), createTextNode: (t) => { const n = new Node('#text'); n.textContent = t; return n; },
  listeners: {}, addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); } };
const escape = () => { for (const fn of doc.listeners.keydown ?? []) fn({ key: 'Escape', stopPropagation() {}, preventDefault() {} }); };
{
  let closedWith = null;
  const plates = [];
  const card = createReadableCard({ doc, imageBase: 'https://example.test/data/readables/',
    pictureOf: async (r) => { plates.push(r.picture.structure); return { src: 'house.jpg', alt: 'The house', credit: 'A holder' }; },
    closed: (r) => { closedWith = r; } });
  ok(card.el.className.split(' ').includes('tale-card'), 'the card wears the story card\'s frame (Escape, the Nearby menu and a phone sheet know it)');
  ok(card.el.getAttribute('role') === 'dialog' && card.el.hidden, 'a dialog, closed until a document is read');
  for (const scene of scenes) for (const r of docs[scene].readables) {
    card.show(r);
    ok(card.open && card.showing === r, `${scene} ${r.id}: opens`);
    ok(card.el.find('tale-title').textContent === r.title, `${scene} ${r.id}: its title`);
    const body = card.el.find('readable-text');
    ok(body.getAttribute('translate') === 'no', `${scene} ${r.id}: the document's own words are never machine-translated`);
    const quotes = body.all('readable-quote');
    ok(quotes.length === r.excerpt.length, `${scene} ${r.id}: every passage we hold`);
    r.excerpt.forEach((p, i) => {
      const shown = p.lines ? quotes[i].children.map((c) => c.textContent).join('\n') : quotes[i].textContent;
      const want = p.lines ? p.text : p.text.replace(/\s+/g, ' ').trim();
      ok(shown === want, `${scene} ${r.id} passage ${i + 1}: shown exactly as held`);
    });
    ok(card.el.find('readable-cite').textContent.includes(r.cite), `${scene} ${r.id}: its citation`);
    ok(/liberties/.test(card.el.find('readable-note').textContent), `${scene} ${r.id}: its place is named a liberty`);
    ok(card.el.find('tale-who').textContent.includes(dateWords(r.date)), `${scene} ${r.id}: its date`);
    await new Promise((res) => setTimeout(res, 0));
    const fig = card.el.find('readable-pic');
    if (r.picture?.file) ok(!fig.hidden && fig.children[0].src === `https://example.test/data/readables/${r.picture.file}` && fig.textContent.includes(r.picture.credit), `${scene} ${r.id}: its own picture, credited`);
    else if (r.picture?.structure) ok(!fig.hidden && fig.children[0].src === 'house.jpg' && fig.textContent.includes('A holder'), `${scene} ${r.id}: its house's held picture, credited`);
    else ok(fig.hidden, `${scene} ${r.id}: no picture where we hold none`);
  }
  ok(plates.length === docs['1904'].readables.length, 'a house\'s picture is asked for only where a document names its house');
  escape();
  ok(!card.open && closedWith, 'Escape puts it away');
  card.show(docs['1812'].readables[0]);
  card.el.find('tale-close').click();
  ok(!card.open, 'and so does its close key');

  // The reading level: each retelling is in the table, keyed on the words as held.
  clearTables();
  const all = scenes.flatMap((s) => docs[s].readables);
  card.addLevels(all);
  const entries = levelEntries(all);
  ok(entries.length >= scenes.length, `every year has a retelling for a younger reader (${entries.length})`);
  for (const e of entries) ok(lookup(e.text)?.levels?.['8-10'] === e.levels['8-10'], `the reading table carries "${e.text.slice(0, 30)}…" at 8-10`);
}

// The Spanish interface dates a document in Spanish, and its Read action is in the page's text table.
ok(dateWords('1835-06-27', 'es') === '27 de junio de 1835' && dateWords('1835-06-27', 'en') === '27 June 1835', 'a document is dated in the page\'s language');
{
  const es = (await import('../renderers/web/js/strings/es/text.js')).default;
  ok(es.Read === 'Leer', 'the Read action is Leer in Spanish');
}

console.log(`READABLES PASS — ${passed} checks: drawn in two draws, placed on their walls, boards and walks, worked and picked as things, read word for word with their citations`);
