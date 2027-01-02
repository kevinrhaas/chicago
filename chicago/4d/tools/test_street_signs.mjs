#!/usr/bin/env node
/**
 * T-3906 — the street names on the corner lamps read the right way round, on the right panes,
 * in one small atlas.
 *
 *     node tools/test_street_signs.mjs
 *
 * Headless, on the committed data/street_furniture/<scene>.signs.json and the lantern of each
 * scene's own furniture file:
 *
 *   panes    signBandGeometry lays four bands, one on each pane, just outside the glass and
 *            inside the lantern's height; each pane's text runs left to right for a reader
 *            outside it looking in, and the bands facing along the lamp's own street (local x)
 *            take the cross street's cell (aAxis 1), the two facing across it its own (aAxis 0);
 *   atlas    drawSignAtlas gives every label a cell, four across, and nothing without a DOM;
 *   rows     every row of each scene's file names a corner gas lamp of its furniture file, two
 *            different labels, and the 1871 'own street' is the one the lamp's walk runs along.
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

const { PerspectiveCamera } = await import('three');
const { CHAR_MIN } = await import('../renderers/web/js/fire-ground.js');
const { signBandGeometry, drawSignAtlas, createStreetFurniture } = await import('../renderers/web/js/street-furniture.js');
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n += 1; };

for (const scene of ['1871', '1904']) {
  const furniture = read(`data/street_furniture/${scene}.json`);
  const signs = read(`data/street_furniture/${scene}.signs.json`);
  const lan = furniture.kinds.gas_lamp.model_m.lantern_m;
  const g = signBandGeometry(furniture.kinds.gas_lamp.model_m, signs.sign.model_m);
  const pos = g.getAttribute('position'); const uv = g.getAttribute('uv'); const axis = g.getAttribute('aAxis');
  ok(pos.count === 24, `${scene}: four bands of two triangles`);
  for (let q = 0; q < 4; q += 1) {
    const at = (i) => ({ x: pos.getX(q * 6 + i), y: pos.getY(q * 6 + i), z: pos.getZ(q * 6 + i), u: uv.getX(q * 6 + i), v: uv.getY(q * 6 + i) });
    const vs = [0, 1, 2, 3, 4, 5].map(at);
    // the pane's outward normal, from where the band sits
    const cx = vs.reduce((s, v) => s + v.x, 0) / 6; const cz = vs.reduce((s, v) => s + v.z, 0) / 6;
    const nx = Math.abs(cx) > Math.abs(cz) ? Math.sign(cx) : 0; const nz = nx ? 0 : Math.sign(cz);
    // a reader outside looking in (along -n): their right hand is (-n) x up = (nz, 0, -nx)
    const rx = nz; const rz = -nx;
    const u0 = vs.find((v) => v.u === 0); const u1 = vs.find((v) => v.u === 1);
    ok((u1.x - u0.x) * rx + (u1.z - u0.z) * rz > 0, `${scene} pane ${q}: the name runs left to right for a reader outside`);
    for (const v of vs) {
      ok(v.y > lan.foot && v.y < lan.top + 1e-6, `${scene} pane ${q}: the band is within the lantern's glass`);
      const d = nx ? v.x * nx : v.z * nz;
      const hw = (lan.w_foot + (lan.w_top - lan.w_foot) * (v.y - lan.foot) / (lan.top - lan.foot)) / 2;
      ok(d > hw && d < hw + 0.01, `${scene} pane ${q}: the band lies on the glass, just outside it`);
      const top = vs.filter((w) => w.v === 1); const bottom = vs.filter((w) => w.v === 0);
      ok(Math.min(...top.map((w) => w.y)) > Math.max(...bottom.map((w) => w.y)), `${scene} pane ${q}: the letters stand upright`);
    }
    // facing along local x (the own street): the cross street's cell
    ok(axis.getX(q * 6) === (nx !== 0 ? 1 : 0), `${scene} pane ${q}: the pane facing along a street names the cross street`);
  }
  // rows
  const lamps = new Map(furniture.items.filter((it) => it.kind === 'gas_lamp').map((it) => [it.id, it]));
  for (const [id, a, b] of signs.rows) {
    const it = lamps.get(id);
    ok(it && it.place === 'corner', `${scene}: ${id} is a corner gas lamp`);
    ok(a !== b && signs.labels[a] && signs.labels[b], `${scene}: ${id} carries two different names`);
  }
  // 1871: the own street is the walk's (the lamp's heading runs along it)
  if (scene === '1871') {
    const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    // found by its streets: the lamps' short ids are renumbered whenever one is added or left out (T-4152)
    const st = [...lamps.values()].find((it) => it.place === 'corner' && it.streets?.includes('State Street')
      && it.streets.includes('Washington Street') && signs.rows.some((r) => r[0] === it.id));
    const row = st && signs.rows.find((r) => r[0] === st.id);
    ok(row && st.face.startsWith(slug(signs.labels[row[1]].replace(/ ST\.$/, ''))), '1871: State and Washington: the own street is the walk the lamp stands on');
  }
}

// the atlas: none without a DOM; with one, a cell a name, four across
assert.equal(drawSignAtlas(['STATE ST.'], undefined, null), null);
const calls = [];
const fakeDocument = {
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => new Proxy({ createRadialGradient: () => ({ addColorStop() {} }) }, {
      get: (t, k) => (k === 'measureText' ? (s) => ({ width: s.length * 20 }) : (k in t ? t[k] : (...args) => calls.push([k, ...args]))),
      set: (t, k, v) => { t[k] = v; return true; },
    }),
  }),
};
const labels = read('data/street_furniture/1871.signs.json').labels;
const atlas = drawSignAtlas(labels, [192, 36], fakeDocument);
ok(atlas.canvas.width === 768 && atlas.rows === Math.ceil(labels.length / 4) && atlas.canvas.height === 36 * atlas.rows, 'the atlas is a cell a name, four across');
ok(calls.filter((c) => c[0] === 'fillText').length === labels.length, 'every name is painted once');
// T-4930: let the fire reach just one of two signed lamps at State and Washington.
const doc = read('data/street_furniture/1871.json'), signs = read('data/street_furniture/1871.signs.json');
const items = doc.items.filter(it => it.kind === 'gas_lamp' && it.streets?.includes('State Street')
  && it.streets.includes('Washington Street') && signs.rows.some(row => row[0] === it.id)).slice(0, 2);
const oldFetch = globalThis.fetch, oldDocument = globalThis.document;
globalThis.document = fakeDocument;
globalThis.fetch = async url => Response.json(url.pathname.endsWith('.signs.json') ? signs : { ...doc, items });
try {
  const layer = await createStreetFurniture({
    sceneId: '1871', dataBase: new URL('../data/', import.meta.url), terrain: { surfaceHeight: () => 0 },
  });
  const camera = new PerspectiveCamera();
  camera.position.set(items[0].e, 4, -items[0].n);
  layer.settle(camera);
  const glass = layer.group.getObjectByName('street-furniture-lamp-glass-near');
  const bands = layer.group.getObjectByName('street-furniture-street-names');
  const catchMinute = (e, n) => e === items[0].e && n === items[0].n ? 0 : null;
  for (const detail of ['full', 'light']) {
    layer.setDetail(detail);
    for (const [minute, count] of [[CHAR_MIN, 2], [CHAR_MIN + 1, 1], [60, 1], [-1, 2]]) {
      layer.setFire({ minute, catchMinute });
      ok(glass.count === count && bands.count === count && layer.stats.signsDrawn === count,
        `${detail} minute ${minute}: only intact lanterns carry their street names`);
      if (count === 1) assert.deepEqual(bands.instanceMatrix.array.slice(0, 16), glass.instanceMatrix.array.slice(0, 16));
    }
  }
  layer.dispose();
} finally {
  globalThis.fetch = oldFetch;
  globalThis.document = oldDocument;
}
console.log(`OK street signs: ${n} checks (T-3906)`);
