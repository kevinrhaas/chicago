// T-4179: the 1871 city's soot by district (city-weather-1871.js) and the streets' mud and dung in the
// ground's own plane (street-surfaces-1871.js addGroundWear).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const W = await import(new URL('renderers/web/js/city-weather-1871.js', here).href);
const S = await import(new URL('renderers/web/js/street-surfaces-1871.js', here).href);

const ctx = JSON.parse(fs.readFileSync(new URL('data/context/1871.json', here), 'utf8'));

test('every district the 1871 placements name has a soot weight, business and river heaviest', () => {
  const named = new Set(ctx.buildings.map((b) => b.district));
  for (const d of named) assert.ok(W.DISTRICT_SOOT[d] !== undefined, `${d} has no soot weight`);
  const k = W.DISTRICT_SOOT;
  assert.ok(k.central_business >= k.mixed_neighborhood && k.river_industry >= k.mixed_neighborhood);
  assert.ok(k.mixed_neighborhood > k.north_residential && k.west_residential > k.south_residential);
  assert.ok(k.south_residential > k.outer_settlement);
});

test('the soot field is darker over the business district than over the residential streets', () => {
  const grid = W.sootGrid(ctx.buildings, ctx.extent);
  const n = W.SOOT_CELLS;
  assert.equal(grid.length, n * n);
  const at = (e, nn) => {
    const i = Math.floor((e - ctx.extent.e[0]) / (ctx.extent.e[1] - ctx.extent.e[0]) * n);
    const j = Math.floor((nn - ctx.extent.n[0]) / (ctx.extent.n[1] - ctx.extent.n[0]) * n);
    return grid[j * n + i] / 255;
  };
  const mean = (district) => {
    const rows = ctx.buildings.filter((b) => b.district === district);
    return rows.reduce((s, b) => s + at(b.e, b.n), 0) / rows.length;
  };
  const cbd = mean('central_business'), south = mean('south_residential'), north = mean('north_residential');
  assert.ok(cbd > south + 0.25, `business district ${cbd.toFixed(2)} against south residential ${south.toFixed(2)}`);
  assert.ok(cbd > north + 0.2, `business district ${cbd.toFixed(2)} against north residential ${north.toFixed(2)}`);
  // Crosby's on Washington Street and the Palmer House corner are in the business district's soot
  assert.ok(at(735, -399) > 0.75 && at(848, -905) > 0.7);
  // no cell is left unset, and the field is a few kilobytes
  assert.ok(grid.every((v) => v > 0));
  assert.ok(grid.byteLength <= 8192);
});

test('setSootField hands the walls its field and frame, and the walls read it', () => {
  const tex = W.setSootField(ctx.buildings, ctx.extent);
  assert.equal(tex.image.width, W.SOOT_CELLS);
  assert.equal(W.sootState.field.value, tex);
  assert.ok(Math.abs(W.sootState.box.value.z * (ctx.extent.e[1] - ctx.extent.e[0]) - 1) < 1e-9);
  for (const opts of [{ atlas: true }, { atlas: false, family: 'brick' }, { atlas: false, parts: true }]) {
    const m = W.weatherCity(new THREE.MeshStandardMaterial(), opts);
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>' };
    m.onBeforeCompile(shader, null);
    assert.equal(shader.uniforms.uCwSoot, W.sootState.field);
    assert.equal(shader.uniforms.uCwSootBox, W.sootState.box);
    assert.match(shader.fragmentShader, /cwSmokeAt\(vCwP\)/);
    // the street's band, heaviest at the foot of the wall
    assert.match(shader.fragmentShader, /cwBand = 1\.0 - smoothstep\(0\.25,/);
    assert.match(m.customProgramCacheKey(), /city-weather-4179/);
  }
  const wall = W.weatherCity(new THREE.MeshStandardMaterial(), { atlas: false, family: 'stone' });
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' };
  wall.onBeforeCompile(shader, null);
  // what faces up on a wall holds soot
  assert.match(shader.fragmentShader, /else if \(cwN\.y > 0\.6\)/);
  tex.dispose();
});

test('ground wear chains under the street hooks, keys its program, and is laid once', () => {
  const m = new THREE.MeshStandardMaterial();
  m.onBeforeCompile = (sh) => { sh.prior = true; };
  m.customProgramCacheKey = () => 'prior-key';
  S.addGroundWear(m, 'crossing');
  S.addGroundWear(m, 'flags');
  assert.equal(m.userData.groundWear, 'crossing');
  assert.equal(m.customProgramCacheKey(), 'prior-key|ground-wear-4179:crossing');
  const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <map_fragment>' };
  m.onBeforeCompile(shader, null);
  assert.ok(shader.prior);
  assert.ok(shader.uniforms.uGwTile.value.isTexture);
  assert.match(shader.vertexShader, /vGwP = \( modelMatrix \* vec4\( transformed, 1\.0 \) \)\.xz;/);
  assert.match(shader.fragmentShader, /gwMud[\s\S]*gwDung/);
  // a crossing is muddier than the walk beside it; the roadways carry dung
  const G = S.GROUND_WEAR;
  assert.ok(G.crossing.mud > G.plank.mud && G.woodblock.dung > G.flags.dung);
  assert.equal(S.addGroundWear(new THREE.MeshStandardMaterial(), 'dirt').userData.groundWear, undefined);
});

test('an 1871 landmark structure takes the soot by its role, keyed for the batches', async () => {
  const B = await import(new URL('renderers/web/js/batch-material.js', here).href);
  const a = new THREE.MeshStandardMaterial(), b = new THREE.MeshStandardMaterial(), glass = new THREE.MeshStandardMaterial();
  W.sootStructure(a, 'marble_wall'); W.sootStructure(b, 'brick_wall'); W.sootStructure(glass, 'glass');
  W.sootStructure(a, 'marble_wall'); // once only
  assert.match(a.customProgramCacheKey(), /structure-soot-4179:masonry$/);
  assert.equal(glass.onBeforeCompile, THREE.Material.prototype.onBeforeCompile, 'glass is left alone');
  // two masonry materials wear the same patch and may share a batch; painted wood does not
  assert.equal(JSON.stringify(B.captureHooks(a)), JSON.stringify(B.captureHooks(b)));
  const wood = W.sootStructure(new THREE.MeshStandardMaterial(), 'clapboard');
  assert.notEqual(JSON.stringify(B.captureHooks(a)), JSON.stringify(B.captureHooks(wood)));
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' };
  a.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.uCwSoot, W.sootState.field);
  assert.match(shader.vertexShader, /USE_BATCHING[\s\S]*batchingMatrix \* csW/);
  assert.match(shader.fragmentShader, /csBand[\s\S]*smoothstep\(0\.6, 0\.9, csN\.y\)/);
  // every wall role the 1871 structures' generator names is covered
  for (const role of ['brick_wall', 'marble_wall', 'stone_wall', 'stone_trim', 'clapboard', 'iron']) assert.ok(W.STRUCTURE_SOOT_ROLES[role]);
  const src = fs.readFileSync(new URL('renderers/web/js/buildings.js', here), 'utf8');
  assert.match(src, /record\.sidecar\?\.scene === '1871'\) sootStructure\(material, bodyRole\)/);
});
