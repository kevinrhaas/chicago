#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4621: the 1893 fair's surfaces, after the walkthrough audit of 2026-12-24.
//   93-07  the plazas and the Midway's roadway show their stones underfoot and the crowd's tread
//   93-11  the flat windows have a sash, lights, blinds; the halls' doors have pulls and hinges
//   93-12  a photographed wall does not break into speckle at arm's length
//   93-15  the clear sky round the sun is not a round hole
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root).href;
const vendor = web + 'vendor/three-0.185.1/';
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { PANE, isGlass, paneLights, paneQuads, paneGlsl, paneHead, paneVertex, paneProject } = await import(web + 'js/fair-openings-1893.js');
const { STONE_M, TROD, TREAD_DARK, trodShare, treadGlsl, treadLibrary } = await import(web + 'js/fair-paving-1893.js');
const { NEAR_RELIEF_FLOOR, NEAR_GRAIN } = await import(web + 'js/fair-photo-1893.js');
const read = (p) => readFileSync(new URL(p, root), 'utf8');

// ---- windows --------------------------------------------------------------------------------
// A wall facing +z with windows in it, built as the fair's builders build: four corners a
// face, two triangles, vertex colours.
function wall(faces) {
  const pos = [], col = [], idx = [];
  for (const { x, y, w, h, c, z = 0, turn = false } of faces) {
    const base = pos.length / 3;
    const p = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    for (const [u, v] of p) { turn ? pos.push(z, v, -u) : pos.push(u, v, z); col.push(...c); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const GLASS = [0.03, 0.05, 0.09], BRICK = [0.4, 0.14, 0.09], BLIND = [0.127, 0.107, 0.08];
assert.ok(isGlass(...GLASS) && !isGlass(...BRICK) && !isGlass(...BLIND), 'the shader\'s own test for glass');
{
  const g = wall([
    { x: 0, y: 0, w: 12, h: 9, c: BRICK },                    // the wall
    { x: 1, y: 1, w: 1.0, h: 1.8, c: GLASS, z: 0.01 },        // three windows of one size
    { x: 3, y: 1, w: 1.0, h: 1.8, c: GLASS, z: 0.01 },
    { x: 5, y: 1, w: 1.0, h: 1.8, c: GLASS, z: 0.01 },
    { x: 7, y: 1, w: 1.0, h: 1.8, c: BLIND, z: 0.01 },        // a fourth with its blind drawn
    { x: 9, y: 1, w: 1.3, h: 1.1, c: BLIND, z: 0.01 },        // a dark panel that is no window
    { x: 1, y: 4, w: 0.2, h: 1.8, c: GLASS, z: 0.01 },        // a sliver of glass
    { x: 3, y: 4, w: 9.0, h: 0.7, c: GLASS, z: 0.01 },        // a strip too wide to be a window
  ]);
  assert.equal(paneQuads(g), 4, 'three glass windows and the one with its blind drawn');
  const a = g.attributes.aFairPane;
  assert.ok(a && a.itemSize === 4 && a.array instanceof Int16Array, 'eight bytes a vertex');
  const row = (i) => [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)];
  assert.deepEqual(row(0), [0, 0, 0, 0], 'the wall carries no pane');
  // corner order in wall(): low left, low right, high right, high left
  const where = [[0, 0], [1000, 0], [1000, 1800], [0, 1800]];
  for (let f = 1; f <= 3; f++) for (let v = 0; v < 4; v++)
    assert.deepEqual(row(f * 4 + v), [...where[v], 1000, 1800], 'where the corner is in its pane, and the pane\'s size, in mm');
  assert.equal(row(16)[2], -1000, 'a drawn blind is marked by a negative width');
  assert.deepEqual(row(20), [0, 0, 0, 0], 'a dark panel of another size is left alone');
  assert.deepEqual(row(24), [0, 0, 0, 0], 'too narrow');
  assert.deepEqual(row(28), [0, 0, 0, 0], 'too wide for its height');
  assert.equal(paneQuads(g), 0, 'tagged once');
}
{
  for (const turn of [false, true]) {
    const g = wall([{ x: 2, y: 3, w: 0.9, h: 1.6, c: GLASS, turn }]);
    assert.equal(paneQuads(g), 1);
    // u = dot(p, normalize(cross(up, n))) - (the pane's u) is one value over the pane: its seed
    const n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0);
    const t = new THREE.Vector3(0, 1, 0).cross(n).normalize();
    const seeds = [0, 1, 2, 3].map((i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).dot(t) - g.attributes.aFairPane.getX(i) / 1000);
    assert.ok(Math.max(...seeds) - Math.min(...seeds) < 2e-3, 'measured along the shader\'s own axis');
    assert.deepEqual([0, 1, 2, 3].map((i) => g.attributes.aFairPane.getY(i)), [0, 0, 1600, 1600], 'height from the sill');
  }
  // a floor light, a sloping roof light and a triangle are not windows
  const flat = wall([{ x: 0, y: 0, w: 1, h: 1.5, c: GLASS }]);
  flat.rotateX(-Math.PI / 2);
  assert.equal(paneQuads(flat), 0, 'glass lying flat');
  // glass that shares its corners with the wall round it is part of a larger face
  const shared = wall([{ x: 0, y: 0, w: 1, h: 1.5, c: GLASS }]);
  shared.setIndex([0, 1, 2, 0, 2, 3, 1, 2, 3]);
  assert.equal(paneQuads(shared), 0, 'corners used by another face');
  // the material's tint counts: a pale tint on dark vertex colour is still glass
  const tinted = wall([{ x: 0, y: 0, w: 1, h: 1.5, c: [0.3, 0.5, 0.9] }]);
  assert.equal(paneQuads(tinted, { r: 0.1, g: 0.1, b: 0.1 }), 1, 'tint multiplies the vertex colour');
  assert.equal(paneQuads(wall([{ x: 0, y: 0, w: 1, h: 1.5, c: [0.3, 0.5, 0.9] }])), 0, 'bright blue is paint');
}
assert.deepEqual(paneLights(0.6, 1.5), { across: 1, up: 2 }, 'a narrow sash: one over one');
assert.deepEqual(paneLights(1.0, 1.8), { across: 2, up: 2 }, 'a house window: two over two');
assert.ok(paneLights(2.4, 3.6).across >= 3 && paneLights(2.4, 3.6).up >= 4, 'a large window is a grid of lights');
assert.ok(PANE.frame > PANE.rail && PANE.rail > PANE.bar && PANE.bar >= 0.008, 'frame, rail and bar in order of weight');
for (const s of [paneVertex, paneProject, paneHead, paneGlsl]) assert.equal(typeof s, 'string');
assert.match(paneVertex, /attribute vec4 aFairPane/);
assert.match(paneProject, /vFairPane = aFairPane \* 0\.001/);
assert.match(paneGlsl, /fairPaneOn/);
assert.match(paneGlsl, /fairShut/, 'the drawn blind has its own branch');
{
  const photo = read('renderers/web/js/fair-photo-1893.js');
  assert.match(photo, /if \(fairPaneOn > 0\.5\) fairLayer = -1;/, 'no photograph is laid over a window');
  assert.match(photo, /if \(bump && !mesh\.isBatchedMesh && [^\n]*!hallCoat\(material\)\) \{\n\s*panes \+= paneQuads/, 'full detail only, never a batch, and not the halls (they draw their own sash)');
  assert.match(photo, /fwidth\(vFairPane\.xy\)/, 'the footprint is taken before any branch');
}

// ---- the halls' doors -----------------------------------------------------------------------
{
  const coat = read('renderers/web/js/fair-materials-1893.js');
  assert.match(coat, /T-4621: hardware/);
  assert.match(coat, /vec2 perM=footprint\/max\(px,vec2\(1e-5\)\)/, 'hardware is sized in metres, not in the atlas\'s texels');
  assert.match(coat, /hand-vec2\(stile\*\.5,1\.08\)/, 'the pull is at hand height on the meeting stile');
  assert.match(coat, /fair-finish-1893-3:/, 'a new program key for the changed shader');
}

// ---- close up -------------------------------------------------------------------------------
{
  assert.ok(NEAR_RELIEF_FLOOR > 0 && NEAR_RELIEF_FLOOR < 0.3, 'the photograph\'s relief nearly gone when one texel fills many pixels');
  assert.ok(NEAR_GRAIN > 0.1 && NEAR_GRAIN < 0.4, 'and a finer grain in its place');
  const photo = read('renderers/web/js/fair-photo-1893.js');
  assert.match(photo, /fairTf \* fairTf \* \(3\.0 - 2\.0 \* fairTf\)/, 'smooth between texels: no facet a texel');
  assert.match(photo, /1\.0 \/ \(1\.0 \+ fairNear\)/, 'relief falls as the texel grows on screen');
  assert.match(photo, /fair-photo-1893-2:/, 'a new program key');
}

// ---- the ground -----------------------------------------------------------------------------
{
  const throng = read('renderers/web/js/fair-throng-1893.js');
  for (const z of TROD) {
    assert.ok(z.w > 1, 'only the places busier than the fair at large are trodden');
    const line = new RegExp(`id: '${z.id}', box: \\[${z.box.join(', ')}\\], w: ${z.w}`);
    assert.match(throng, line, `${z.id}: the tread lies where the crowd is (fair-throng-1893.js DENSITY)`);
  }
  const busy = [...throng.matchAll(/\{ id: '(\w+)', box: \[[^\]]+\], w: ([\d.]+) \}/g)].filter((m) => Number(m[2]) > 1).map((m) => m[1]);
  assert.deepEqual(TROD.map((z) => z.id).sort(), busy.sort(), 'every busy place, and no other');
  assert.equal(trodShare(1), 0);
  assert.equal(trodShare(3.2), 1);
  assert.ok(trodShare(1.9) > 0.3 && trodShare(1.9) < trodShare(3.0));
  assert.ok(TREAD_DARK.every((v) => v > 0.1 && v < 0.35), 'darker, never black');
  assert.ok(TREAD_DARK[2] > TREAD_DARK[0], 'the tread is warmer than the clean stone: blue falls most');
  assert.ok(STONE_M.asphalt < STONE_M.gravel && STONE_M.gravel < STONE_M.macadam && STONE_M.macadam < STONE_M.worn, 'sand, gravel, broken stone, the worn road\'s stones');
  assert.ok(STONE_M.macadam >= 0.015 && STONE_M.macadam <= 0.05, 'macadam: stone of an inch or so');
  const full = treadGlsl('macadam', false), light = treadGlsl('macadam', true);
  assert.match(full, /fairStoneNear/);
  assert.doesNotMatch(light, /fairStoneNear/, 'light detail draws the tread and not the stones');
  assert.match(light, /fairTrod = fairBusy/);
  for (const z of TROD) assert.ok(full.includes(`vec4(${z.box[0]}.0, ${z.box[1]}.0, ${z.box[2]}.0, ${z.box[3]}.0)`), z.id);
  const road = treadGlsl('macadam', false, 'fairEn', 'fairEnPx');
  assert.ok(!road.includes('vFairEN') && road.includes('fairBox(fairEn,'), 'the same tread on another coordinate');
  assert.match(treadLibrary, /float fairTrod = 0\.0;/);
  assert.doesNotMatch(treadLibrary, /varying/, 'the library declares no varying of its own');
  const photo = read('renderers/web/js/fair-photo-1893.js');
  assert.match(photo, /int\(vFairFamily \+ 0\.5\) == 5 && abs\(normalize\(vFairWN\)\.y\) > 0\.9/, 'the roadway (ground family, lying flat) is trodden too');
  const paving = read('renderers/web/js/fair-paving-1893.js');
  assert.doesNotMatch(paving.slice(paving.indexOf('export const treadGlsl'), paving.indexOf('export const treadLibrary')), /joint|flag|slab/i, 'no joints: the courts were jointless (T-4417)');
}

// ---- the sky --------------------------------------------------------------------------------
{
  const { SUN_GAP } = await import(web + 'js/sky-clouds.js');
  assert.ok(SUN_GAP.clear < 1 && SUN_GAP.far > 1, 'the gap\'s edge comes nearer in places and stands off in others');
  assert.ok(SUN_GAP.clear >= 0.5, 'the disc itself is never covered: the gap keeps at least half its reach');
  const sky = read('renderers/web/js/sky-clouds.js');
  assert.match(sky, /smoothstep\(uHoleR, uHoleR \* 2\.0, gap \* reach\)/, 'the edge follows the cloud field');
  assert.match(sky, /gap < uHoleR \* 6\.0/, 'and costs a lookup only near the sun');
}

console.log('T-4621 surfaces: ok');
