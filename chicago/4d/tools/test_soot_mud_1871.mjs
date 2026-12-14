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

// T-4179, the street trees: slimmer wood, bark run along it, a mottled crown, at no cost.
test('the 1871 street trees keep every triangle and draw call while their wood slims and their bark runs long', async () => {
  const { buildTreeTemplate } = await import(new URL('renderers/web/js/tree-model.js', here).href);
  const { SPECIES } = await import(new URL('renderers/web/js/trees.js', here).href);
  const { streetHabit1871 } = await import(new URL('renderers/web/js/street-trees-1871.js', here).href);
  const { datedTreeCrown } = await import(new URL('renderers/web/js/tree-phenology.js', here).href);
  const specs = [
    { ...SPECIES.ulmus_americana, speciesId: 'ulmus_americana', arch: 'ulmus_americana_vase', conf: 1, form: 'gallery',
      h: [20, 20], dbh: [0.45, 0.70], spreadK: 0.85, boleK: 0.48 },
    { ...SPECIES.acer_saccharinum, speciesId: 'acer_saccharinum', conf: 1, form: 'gallery', h: [19, 19] },
    { ...SPECIES.populus_deltoides, speciesId: 'populus_deltoides', conf: 1, form: 'gallery', h: [23, 23] },
  ].map((s) => ({ ...s, summerPalette: { dark: s.dark, light: s.light } }));
  // the wood's bark area: a tube's is its girth times its length, so it scales with the girth drawn
  const bark = (g) => {
    const p = g.wood.attributes.position.array, ix = g.wood.index.array;
    const v = (k) => new THREE.Vector3(p[3 * k], p[3 * k + 1], p[3 * k + 2]);
    let area = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const a = v(ix[i]), b = v(ix[i + 1]), c = v(ix[i + 2]);
      area += b.sub(a).cross(c.sub(a)).length() / 2;
    }
    return area;
  };
  const span = (g) => { const u = g.wood.attributes.uv.array; let lo = 1, hi = 0; for (let i = 1; i < u.length; i += 2) { lo = Math.min(lo, u[i]); hi = Math.max(hi, u[i]); } return hi - lo; };
  for (const mode of ['summer', 'fall', 'winter']) {
    const season = { name: mode, date: mode === 'fall' ? '1871-10-08' : mode === 'summer' ? '1871-07-15' : '1871-02-15' };
    for (const base of specs) {
      const habit = streetHabit1871(base, mode);
      const plainBefore = buildTreeTemplate(base, 77, 'near', { conf: 1, ...datedTreeCrown(base, 77, season), season });
      for (const coarse of [false, true]) {
        const o = { conf: 1, ...datedTreeCrown(base, 77, season), coarse, season };
        const a0 = buildTreeTemplate(base, 77, coarse ? 'mid' : 'near', o);
        const b0 = buildTreeTemplate(habit, 77, coarse ? 'mid' : 'near', o);
        for (const lod of ['near', 'mid', 'far', 'distant']) {
          const a = buildTreeTemplate(base, 77, lod, { ...o, skeleton: a0.skeleton });
          const b = buildTreeTemplate(habit, 77, lod, { ...o, skeleton: b0.skeleton });
          for (const part of ['wood', 'leaves']) {
            assert.equal(b[part].index.count, a[part].index.count, `${base.speciesId} ${mode} ${lod} ${part}: triangles`);
          }
          if (lod === 'near' && !coarse) {
            const k = bark(b) / bark(a);
            assert.ok(k < 0.75 && k > 0.5, `${base.speciesId} ${mode}: the wood slims (bark area x${k.toFixed(3)})`);
          }
        }
      }
      // the habit's state does not stay behind for the next tree built
      const plainAfter = buildTreeTemplate(base, 77, 'near', { conf: 1, ...datedTreeCrown(base, 77, season), season });
      assert.deepEqual([...plainAfter.wood.attributes.position.array], [...plainBefore.wood.attributes.position.array]);
      assert.deepEqual([...plainAfter.wood.attributes.uv.array], [...plainBefore.wood.attributes.uv.array]);
      assert.deepEqual([...plainAfter.leaves.attributes.color.array], [...plainBefore.leaves.attributes.color.array]);
    }
  }
  // the bark no longer folds back on itself every metre and a half of trunk: fewer, longer repeats
  const elm = specs[0], season = { name: 'summer', date: '1871-07-15' };
  const o = { conf: 1, ...datedTreeCrown(elm, 77, season), season };
  assert.ok(span(buildTreeTemplate(streetHabit1871(elm, 'winter'), 77, 'near', o)) > 0.2);
  assert.equal(streetHabit1871(elm, 'winter').barkRun, 3.5);
  for (const m of ['summer', 'fall', 'spring', 'winter']) assert.equal(streetHabit1871(elm, m).leafScaleK, undefined, 'the sprays keep the dated size (the 1.15x cut for memory)');
  assert.ok(streetHabit1871(elm, 'fall').mottle.k > 0, 'an October crown is mottled');
});
