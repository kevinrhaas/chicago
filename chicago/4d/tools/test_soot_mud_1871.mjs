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

// T-4179, the landmarks: their soot rides the instance colour buildings.js already writes, so no
// program, texture or draw is added (the shader patch stalled the critic run at the Palmer House).
const L = await import(new URL('renderers/web/js/landmark-soot-1871.js', here).href);

test('the CPU reads the soot field as laid, and its watchers hear of it', () => {
  let heard = 0;
  const unwatch = W.onSootField(() => { heard += 1; });
  const before = heard;
  const tex = W.setSootField(ctx.buildings, ctx.extent);
  assert.equal(heard, before + 1, 'a watcher hears the field laid');
  let late = 0;
  const unwatchLate = W.onSootField(() => { late += 1; });
  assert.equal(late, 1, 'a watcher added after the field is laid hears it at once');
  unwatch(); unwatchLate();
  W.setSootField(ctx.buildings, ctx.extent);
  assert.equal(late, 1, 'an unwatched watcher hears no more');
  const mean = (district) => {
    const rows = ctx.buildings.filter((b) => b.district === district);
    return rows.reduce((s, b) => s + W.sootAt(b.e, b.n), 0) / rows.length;
  };
  assert.ok(mean('central_business') > mean('south_residential') + 0.2);
  for (const v of [W.sootAt(ctx.extent.e[0] - 1e4, 0), W.sootAt(0, ctx.extent.n[1] + 1e4)]) assert.ok(v >= 0 && v <= 1);
  tex.dispose();
});

test('an 1871 landmark\'s walls grey and darken with the district; glass and other years are left alone', () => {
  assert.equal(L.landmarkSootKind({ sidecar: { scene: '1871' } }, 'brick_wall'), 'masonry');
  assert.equal(L.landmarkSootKind({ sidecar: { scene: '1871' } }, 'glass'), null);
  assert.equal(L.landmarkSootKind({ sidecar: { scene: '1904' } }, 'brick_wall'), null);
  const brick = [0.6, 0.3, 0.2], lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const drawn = (d, kind = 'masonry', base = brick) => L.landmarkSootFactor(kind, d, base).map((f, j) => f * base[j]);
  assert.ok(lum(drawn(1)) < lum(drawn(0.28)) && lum(drawn(0.28)) < lum(brick), 'darker downtown than on the avenues');
  const sat = (c) => Math.max(...c) - Math.min(...c);
  assert.ok(sat(drawn(1)) < sat(brick) * 0.75, 'the brick greys');
  for (const kind of ['masonry', 'paint', 'iron']) {
    for (const f of L.landmarkSootFactor(kind, 1, [0.8, 0.75, 0.6])) assert.ok(f > 0.4 && f <= 1.2);
  }
  assert.deepEqual(L.landmarkSootFactor(null, 1, brick), [1, 1, 1]);
  // buildings.js carries it on the colour it writes, not in a shader of its own
  const src = fs.readFileSync(new URL('renderers/web/js/landmark-soot-1871.js', here), 'utf8');
  assert.ok(!/onBeforeCompile|customProgramCacheKey|ShaderMaterial/.test(src));
  const bsrc = fs.readFileSync(new URL('renderers/web/js/buildings.js', here), 'utf8');
  assert.match(bsrc, /watchLandmarkSoot\(sootRows, sootRow\)/);
  assert.match(bsrc, /unwatchSoot\(\);/);
  // the soot holds when the facade tone is wound off, so a documented paint reads the same either way
  assert.match(bsrc, /const soot = sootOf\.get\(k\);/);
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

// T-4180: the 1871 light and air: coal-smoke haze over the soot field (coal-smoke-1871.js, world.js),
// contact darkening and the street in the glass (city-weather-1871.js).
const C = await import(new URL('renderers/web/js/coal-smoke-1871.js', here).href);
const read = (p) => fs.readFileSync(new URL(p, here), 'utf8');
const hazed = (density, m) => 1 - Math.exp(-((density * m) ** 2));

test('no smoke is every identity; more smoke is thicker, greyer, dimmer and softer', () => {
  const none = C.smokeLook({ k: 0 });
  assert.deepEqual([none.density, none.tintK, none.veil, none.band, none.sun, none.fill, none.shadow], [0, 0, 0, 0, 1, 1, 1]);
  const lo = C.smokeLook({ k: 0.3 }), hi = C.smokeLook({ k: 1 });
  for (const f of ['density', 'tintK', 'veil', 'band', 'fill']) assert.ok(hi[f] > lo[f] && lo[f] > 0, f);
  for (const f of ['sun', 'shadow']) assert.ok(hi[f] < lo[f] && lo[f] < 1, f);
  // the business district's haze thickens with distance: a little across a street, much at a few blocks
  const air = 0.00012, d = C.combinedDensity(air, hi.density);
  assert.ok(hazed(d, 25) < 0.01, 'across the street stays clear');
  assert.ok(hazed(d, 400) > 0.25 && hazed(d, 400) < 0.5, `400 m hazed ${hazed(d, 400).toFixed(2)}`);
  assert.ok(hazed(d, 1200) > 0.9, 'the far end of the town is lost in it');
  assert.ok(hazed(C.combinedDensity(air, lo.density), 800) < hazed(d, 800) - 0.3, 'the residential edge is thinner');
  // the sky's cover weakens the shadow too, never below its floor
  const cloudy = C.smokeLook({ k: 1, cover: 0.96 });
  assert.ok(cloudy.shadow < hi.shadow && cloudy.shadow >= C.SMOKE.shadowMin);
  assert.ok(C.smokeLook({ k: 0.2, cover: 0.96 }).shadow < C.smokeLook({ k: 0.2, cover: 0.3 }).shadow);
  // from the air the smoke is a layer under the eye
  const air1k = C.smokeLook({ k: 1, altitude: 1200 });
  assert.ok(air1k.density <= hi.density * 0.11 && air1k.veil < hi.veil * 0.11);
  assert.equal(C.combinedDensity(air, 0), air);
});

test('the smoke round the eye is heaviest over the business district, from the soot field', () => {
  const state = { field: { value: null }, box: { value: { x: 0, y: 0, z: 0, w: 0 } } };
  assert.equal(C.smokeAt(state, 0, 0), null, 'no field, no smoke');
  const tex = W.setSootField(ctx.buildings, ctx.extent);
  const at = (district) => {
    const rows = ctx.buildings.filter((b) => b.district === district);
    return rows.reduce((s, b) => s + C.smokeAt(W.sootState, b.e, b.n), 0) / rows.length;
  };
  const cbd = at('central_business'), south = at('south_residential'), north = at('north_residential');
  assert.ok(cbd > 0.75 && cbd > south + 0.2 && cbd > north + 0.15, `cbd ${cbd.toFixed(2)} south ${south.toFixed(2)} north ${north.toFixed(2)}`);
  const k = C.smokeAt(W.sootState, 735, -399);
  assert.ok(Math.abs(k / C.SMOKE.step - Math.round(k / C.SMOKE.step)) < 1e-9, 'stepped, so the look is written only when it moves');
  tex.dispose();
});

test('the world wires the smoke into the haze, the sky, the key and the shadow, in 1871 only', () => {
  const w = read('renderers/web/js/world.js');
  assert.match(w, /uniform float uHazeVeil/);
  assert.match(w, /setCoalSmoke\(look\)/);
  assert.match(w, /scene\.fog\.density = hazeDensityNow\(\);[\s\S]*hazeBand = a > 0/, 'from the air');
  assert.match(w, /if \(scene\.fog\) scene\.fog\.density = hazeDensityNow\(\);\n      hazeSlot = -1;   \/\/ the next aim\(\) writes the greyed colour/, 'in the weather');
  assert.match(w, /flashLift\(\) \* coal\.fill;/);
  assert.match(w, /light\.intensity = keyIntensity \* coal\.sun;/);
  assert.match(w, /light\.shadow\.intensity = coal\.shadow;/);
  // the shadow's kernel stays the unit radius batch-frustum-box.js culls casters for
  assert.doesNotMatch(w, /shadow\.radius\s*=/);
  const main = read('renderers/web/js/main.js');
  assert.match(main, /const updateCoalSmoke = \(\) => \{\n    if \(YEAR !== '1871'\) return;/);
  assert.match(main, /api\.fire\?\.active \? 0 :/, 'none during the fire roam');
  assert.match(main, /updateCoalSmoke\(\);[^\n]*\n    if \(world\.aim\(camera\)\)/, 'before aim writes the colour');
});

test('walls darken where they meet the street and in recesses; glass mirrors the street', () => {
  const full = THREE.ShaderLib.standard;
  for (const opts of [{ atlas: true }, { atlas: false, family: 'brick' }, { atlas: false, parts: true }]) {
    const m = W.weatherCity(new THREE.MeshStandardMaterial(), opts);
    const shader = { uniforms: {}, vertexShader: full.vertexShader, fragmentShader: full.fragmentShader };
    m.onBeforeCompile(shader, null);
    const f = shader.fragmentShader;
    assert.match(m.customProgramCacheKey(), /city-weather-4179-4180/);
    assert.match(f, /float cwAo = 1\.0;/);
    assert.match(f, /cwAo = [^\n]*CW_AO|cwAo = [^\n]*0\.50, 1\.0, smoothstep\(0\.0, 1\.2/);
    // after three's own ambient occlusion, before the totals
    assert.match(f, /#include <aomap_fragment>\s*#if defined\( STANDARD \) && defined\( RE_IndirectDiffuse \)[\s\S]*reflectedLight\.indirectDiffuse \*= cwAo;[\s\S]*vec3 totalDiffuse/);
    assert.match(f, /cwStreetRefl\(vCwP, cwNw, irradiance \+ iblIrradiance, cwHit\)/);
    // nothing clamps the glass: a lamplit room and a white street still show (the owner's rule)
    assert.doesNotMatch(f, /min\(\s*outgoingLight|clamp\(\s*outgoingLight/);
  }
  assert.ok(W.CW_AO.foot < W.CW_AO.reveal && W.CW_AO.door < 1 && W.CW_ACROSS_M > 10);
});
