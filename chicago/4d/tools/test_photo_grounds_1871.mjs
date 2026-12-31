#!/usr/bin/env node
// T-4388. Check all eight park waters and the cuts for the island and decks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const ROOT = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', ROOT).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const { createLandmarks, createLandmarksSliced } = await import('../renderers/web/js/landmarks.js');
const T = await import('three');
const {createConfidenceView} = await import('../renderers/web/js/confidence.js');
const {PHOTO_LAYER} = await import('../renderers/web/js/photo-surfaces-1871.js');
const {uGustClock, uTownWind} = await import('../renderers/web/js/wind-gust.js');
const doc = JSON.parse(fs.readFileSync(new URL('data/landmarks/1871.json', ROOT)));
for (const key of Object.keys(doc)) if (Array.isArray(doc[key]) && key !== 'grounds') doc[key] = [];
doc.grounds = doc.grounds.filter(g => g.polys.some(p => p.kind === 'pond'));
const polygons = kind => doc.grounds.flatMap(g => g.polys.filter(p => p.kind === kind));
const wet = polygons('pond');
assert.equal(wet.length, 8);
const terrain = {surfaceHeight: () => 3.2, isWater: () => false};
const water = m => m?.name.endsWith(':pond');
const camera = new T.PerspectiveCamera(45, 1, .05, 100);
for (const detail of ['full', 'balanced', 'light']) {
  const conf = createConfidenceView();
  const options = {doc, terrain, detail, confidence: conf};
  const layer = detail === 'light' ? await createLandmarksSliced(options, async () => {}) : createLandmarks(options);
  const cells = layer.group.children.filter(m => m.name.startsWith('grounds:'));
  const waters = cells.filter(water);
  assert.ok(waters.length > 0 && waters.length <= (detail === 'light' ? 5 : 3));
  const triangles = waters.reduce((n,m) => n + m.geometry.index.count / 3, 0);
  // 11,000 until 2026-12-24 (9,696 drawn). The smooth sweep's third round draws the banks as curves
  // (curve-line-1871.js), 13,472: the railway's straight rails gave up 148,000 for it in the same change.
  assert.ok(triangles < 13500);
  const mat = waters[0].material;
  for (const m of waters) {
    assert.equal(m.material, mat);
    const distance = m.geometry.attributes.aPhoto.array;
    assert.equal(Math.max(...distance), -2, 'starts at bank');
    assert.ok(Math.min(...distance) < -50, 'has deeper water');
  }
  const shader = {...T.ShaderLib.standard, uniforms: {}};
  mat.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uGustClock, uGustClock);
  assert.equal(shader.uniforms.uTownWind, uTownWind);
  assert.equal('uCloudA' in shader.uniforms, detail !== 'light');
  assert.ok(shader.uniforms.uChiSnow && shader.uniforms.uHideLevel);
  const haze = new T.Color(0x938baa);
  terrain.waterMaterial = {userData: {chiSkyUniform: {value:haze}}};
  mat.onBeforeRender(null, {});
  assert.ok(shader.uniforms.uPondSky.value.equals(haze));
  delete terrain.waterMaterial;

  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0,-1,0));
  function hits(x, n) {
    ray.ray.origin.set(x, 10, -n);
    return ray.intersectObjects(cells, false);
  }
  const center = p => p.pts.reduce(([x,y],[a,b]) => [x+a/p.pts.length,y+b/p.pts.length], [0,0]);
  // Clipped triangles keep their original park for Inspect.
  for (const g of doc.grounds) for (const p of g.polys.filter(p => p.kind === 'pond')) {
    const [cx,cn] = center(p);
    const sample = p.pts.map(([x,n]) => [x*.7 + cx*.3, n*.7 + cn*.3])
      .find(([x,n]) => water(hits(x,n)[0]?.object));
    assert.ok(sample, g.id);
    camera.position.set(sample[0],10,-sample[1]);
    camera.rotation.x = -Math.PI/2;
    camera.updateMatrixWorld();
    assert.equal(layer.pickAt(new T.Vector2(), camera)?.id, 'ground:1871:' + g.id);
  }
  for (const p of [...polygons('bridge'), ...polygons('island')]) {
    const [e,n] = center(p);
    const over = hits(e,n);
    assert.ok(over.length && over.every(h => !water(h.object)), 'solid above cut water');
    if (p.kind === 'bridge') assert.equal(over[0].object.geometry.attributes.aPhoto.getX(over[0].face.a), PHOTO_LAYER.boards);
  }
  if (detail === 'light') {
    camera.position.set(0,5,0);
    layer.update(camera);
    assert.ok(waters.every(m => !m.visible), 'out of reach');
  }
  let released = 0;
  mat.addEventListener('dispose', () => released++);
  layer.dispose();
  assert.equal(released, 1);
  console.log(detail, waters.length, 'culled water cells,', triangles, 'triangles');
}
const other = createLandmarks({doc:{...doc,scene:'1904'},terrain});
assert.ok(!other.group.children.some(water));
other.dispose();
console.log('PASS: 1871 pond banks, island, decks, picks, weather and reach');
