// SPDX-License-Identifier: GPL-3.0-or-later
// T-4030 — the night light on the people, horses and driven vehicles (renderers/web/js/
// figure-light.js, figure-light-shader.js). Without a GPU, it must: draw lit and dark houses with
// the same hash the window shader draws (night-lights.js winHash: integer, in [0, 1), about the
// hour's share lit); fall a light off to exactly 0 at its reach and never write the map's edge
// (so it reads 0 past it); light only the hour's lit houses, round their own plan boxes; add the
// shader code once, to lit shaders only, after the emissive map, behind a uniform branch; patch a
// material once, its key naming the chain over its prior hook; and, end to end, bake nothing and
// leave the strength at 0 by day, light the street by a lit house and by a lamp by night, and
// put the fire's orange round a burning building on the fire night.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const threeURL = process.env.C4D_THREE_MODULE
  ? pathToFileURL(process.env.C4D_THREE_MODULE).href
  : new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
const { register } = await import('node:module');
register('data:text/javascript,' + encodeURIComponent(`
  import { readFile } from 'node:fs/promises';
  export async function resolve(s,c,n) {
    if(s==='three') return {url:${JSON.stringify(threeURL)},shortCircuit:true};
    if(s.startsWith('three/addons/')) return {url:${JSON.stringify(new URL('./addons/', threeURL).href)}+s.slice(13),shortCircuit:true};
    return n(s,c);
  }
  export async function load(u,c,n) {
    if(u.startsWith('file:')&&u.endsWith('.js'))
      return {format:'module',source:await readFile(new URL(u),'utf8'),shortCircuit:true};
    return n(u,c);
  }
`), import.meta.url);

const THREE = await import(threeURL);
const js = (f) => import(new URL(`../renderers/web/js/${f}`, import.meta.url).href);
const fl = await js('figure-light.js');
const { winHash, winWarmth, WINDOW_PATCH } = await js('night-lights.js');
const { publishDaylight, gradeAt } = await js('time-of-day.js');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// ── the lit-house draw ────────────────────────────────────────────────────────────────────────
{
  ok(WINDOW_PATCH === 'night-windows-v3', 'the window patch names the integer hash');
  let lit = 0;
  for (let i = 0; i < 4000; i++) {
    const x = (i * 37.13) % 1700 - 600, z = -((i * 91.7) % 1300) + 200, h = winHash(x, z);
    ok(h >= 0 && h < 1 && h === winHash(x, z), 'a house\'s draw is in [0, 1) and stable');
    if (h < 0.5) lit++;
  }
  ok(Math.abs(lit / 4000 - 0.5) < 0.04, `about half the houses lit at a share of 0.5 (${lit / 4000})`);
  // Read as the GPU reads its frame: 32-bit, quarter-metre cells.
  ok(winHash(10.1, -20.2) === winHash(Math.fround(10.1), Math.fround(-20.2)), 'read as a 32-bit float');
  ok(winHash(10.0, 5.0) === winHash(10.2, 5.1), 'one quarter-metre cell, one draw');
  ok(winWarmth(0.5) >= 0.8 && winWarmth(0.5) <= 1.2, 'a lit house\'s warmth as the shader draws it');
}

// ── falloff, splat, encode ───────────────────────────────────────────────────────────────────
{
  const { falloff, splat, encode, decode, ENCODE_MAX } = fl;
  ok(falloff(0, 3, 16) === 1 && falloff(16, 3, 16) === 0 && falloff(20, 3, 16) === 0, 'whole at the light, none at its reach');
  let prev = 2;
  for (let d = 0; d <= 16; d += 0.25) { const f = falloff(d, 3, 16); ok(f <= prev && f >= 0, 'never brighter further off'); prev = f; }
  ok(Math.abs(falloff(3, 3, 16) - 0.5) < 1e-9, 'halved at its soft distance');
  const W = 64, t = 2, acc = new Float32Array(W * W * 3);
  splat(acc, W, W, 0, 0, t, { cx: 64, cz: 64, rgb: [1, 0.5, 0.25], soft: 3, reach: 16 });
  const at = (x, z) => acc[(Math.floor(z / t) * W + Math.floor(x / t)) * 3];
  ok(at(63, 63) > 0.8 && at(63, 63) > at(71, 63) && at(71, 63) > at(77, 63) && at(83, 63) === 0, 'a point light falls off with distance');
  // A box: its walls carry the light; a rotated box measured in its own frame.
  const box = new Float32Array(W * W * 3);
  const ax = Math.cos(0.5), az = Math.sin(0.5);
  splat(box, W, W, 0, 0, t, { cx: 64, cz: 64, hx: 8, hz: 4, ax, az, rgb: [1, 1, 1], soft: 2.5, reach: 14 });
  const bat = (lx, lz) => { const x = 64 + lx * ax - lz * az, z = 64 + lx * az + lz * ax; return box[(Math.floor(z / t) * W + Math.floor(x / t)) * 3]; };
  ok(bat(0, 0) === 1 && bat(7, 0) === 1 && bat(-7, 3) === 1, 'inside the house its light is whole');
  ok(bat(12, 0) < 0.5 && bat(0, 8) < 0.5 && bat(12, 0) > 0, 'outside it falls off from the walls');
  // The edge is never written, so the clamped map reads 0 past it.
  const edge = new Float32Array(W * W * 3);
  splat(edge, W, W, 0, 0, t, { cx: 1, cz: 1, rgb: [1, 1, 1], soft: 3, reach: 16 });
  let edgeLit = 0;
  for (let i = 0; i < W; i++) edgeLit += edge[i * 3] + edge[(i * W) * 3] + edge[((W - 1) * W + i) * 3] + edge[(i * W + W - 1) * 3];
  ok(edgeLit === 0 && edge[(1 * W + 1) * 3] > 0, 'the map\'s outermost texels stay dark');
  ok(splat(edge, W, W, 0, 0, t, { cx: 900, cz: 900, rgb: [1, 1, 1], soft: 3, reach: 16 }) === 0, 'a light off the map writes nothing');
  ok(encode(0) === 0 && encode(ENCODE_MAX) === 255 && encode(1e9) === 255, 'encoded to its range');
  for (const v of [0.01, 0.1, 0.5, 2, 6]) ok(Math.abs(decode(encode(v)) - v) / v < 0.08, `sqrt encoding keeps ${v}`);
}

// ── lit houses ───────────────────────────────────────────────────────────────────────────────
{
  const house = (x, z, yawDeg) => ({ id: `h${x}`, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawDeg * Math.PI / 180, 0)), new THREE.Vector3(1, 1, 1)),
  min: new THREE.Vector3(-4, 0, -6), max: new THREE.Vector3(6, 7, 6) });
  const glazed = Array.from({ length: 200 }, (_, i) => house(i * 13.7, -i * 7.3, i * 11));
  ok(fl.litHouses(glazed, 0).length === 0, 'none lit at a share of 0');
  ok(fl.litHouses(glazed, 1).length === 200, 'all lit at a share of 1');
  const half = fl.litHouses(glazed, 0.5);
  ok(half.length > 70 && half.length < 130, 'about half lit at 0.5');
  ok(fl.litHouses(glazed, 1, new Set(['h0', 'h13.7'])).length === 198, 'a house not yet built is dark');
  const one = fl.litHouses([house(100, 50, 90)], 1)[0];
  // Its plan box's middle (local x +1) turned 90° about up: local x is world -z, so (100, 49).
  ok(Math.abs(one.cx - 100) < 1e-6 && Math.abs(one.cz - 49) < 1e-6 && one.hx === 5 && one.hz === 6, 'a house\'s box about its own middle, turned with it');
}

// ── the shader and the material patch ────────────────────────────────────────────────────────
{
  const { figureLightShader, lightMaterial, lightFigure, isLit, FIGURE_LIGHT_PATCH } = fl;
  const std = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  ok(figureLightShader(std) === true && std.uniforms.uFigK && std.uniforms.uFigMap, 'added to a lit shader with its uniforms');
  ok(std.fragmentShader.includes('#include <emissivemap_fragment>\n') && /if \( uFigK > 0\.0 \)/.test(std.fragmentShader), 'after the emissive map, behind the strength branch');
  const once = std.fragmentShader;
  ok(figureLightShader(std) === false && std.fragmentShader === once, 'never added twice');
  const basic = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
  ok(figureLightShader(basic) === false && !basic.uniforms.uFigK, 'an unlit shader is left alone');
  const lam = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
  ok(figureLightShader(lam) === true && lam.fragmentShader.includes('uFigK'), 'a Lambert card or load takes it');

  const m = new THREE.MeshStandardMaterial();
  const priorHook = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n// prior'); };
  m.onBeforeCompile = priorHook; m.customProgramCacheKey = () => 'prior-v1';
  lightMaterial(m);
  ok(isLit(m) && m.customProgramCacheKey() === `prior-v1|${FIGURE_LIGHT_PATCH}`, 'the key names the chain');
  const hook = m.onBeforeCompile;
  lightMaterial(m);
  ok(m.onBeforeCompile === hook, 'patched once');
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  m.onBeforeCompile(sh, null);
  ok(sh.fragmentShader.includes('// prior') && sh.fragmentShader.includes('uFigK'), 'the prior hook runs, then ours');
  ok(!isLit(m.clone()), 'a clone carries no marker (clone() copies no hook)');
  const basicM = new THREE.MeshBasicMaterial();
  ok(lightMaterial(basicM) === basicM && !isLit(basicM), 'an unlit material is left alone');
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()), new THREE.Mesh(new THREE.BoxGeometry(), [new THREE.MeshStandardMaterial(), basicM]));
  ok(lightFigure(g) === 2 && lightFigure(g) === 0, 'a figure\'s lit materials, once');
}

// ── end to end: by day nothing, by night the street and the fire ───────────────────────────
{
  const { createFigureLight, FIGURE_LIGHT, decode, SPAN_M } = fl;
  const house = { id: 'a', matrix: new THREE.Matrix4().makeTranslation(40, 0, -30), min: new THREE.Vector3(-5, 0, -5), max: new THREE.Vector3(5, 6, 5) };
  const share = { v: 0 };
  const nightLights = { windowTable: { colour_linear: [1, 0.47, 0.15], intensity: 0.42 }, get state() { return { share: share.v }; },
    lights: [{ id: 'gate', kind: 'lantern', e: -60, n: 0, colour: [1, 0.6, 0.3], poolM: 4.5 }] };
  const buildings = { glazed: () => [house], datedHidden: [] };
  const lamps = { lamps: [{ x: 0, z: 80, colour: [1, 0.8, 0.5] }] };
  const figure = createFigureLight({ buildings: () => buildings, nightLights: () => nightLights, streetLamps: () => lamps, tier: 'light' });
  const camera = { position: new THREE.Vector3(0, 1.6, 0) };
  publishDaylight({ display: 1, grade: gradeAt(40) });
  figure.update(1 / 60, camera);
  ok(FIGURE_LIGHT.uFigK.value === 0 && figure.stats.bakes === 0 && figure.stats.k === 0, 'by day: strength 0, nothing baked');
  ok(figure.stats.bytes === 256 * 256 * 4, 'one 256-texel RGBA8 map at light');
  publishDaylight({ display: 1, grade: gradeAt(-14) });
  share.v = 1;
  figure.update(1 / 60, camera);
  const st = figure.stats;
  ok(FIGURE_LIGHT.uFigK.value > 0.9 && st.bakes === 1 && st.houses === 1 && st.lamps === 2, `by night: baked, a lit house and two lamps (${JSON.stringify(st)})`);
  ok(FIGURE_LIGHT.uFigMap.value === figure.texture(), 'the map is bound');
  const tex = figure.texture(), px = tex.image.width, t = SPAN_M / px, [x0, z0] = st.corner;
  const L = (x, z) => decode(tex.image.data[(Math.floor((z - z0) / t) * px + Math.floor((x - x0) / t)) * 4]);
  // T-4197: windows at 0.25 and lamps at 0.55 of the scene's light (were 1.4 and 1.6)
  ok(L(47, -30) > 0.03 && L(47, -30) > L(52, -30) && L(52, -30) > L(60, -30), 'a lit house lights the street before it, falling off');
  ok(L(-60, 0) > 0.1 && L(0, 80) > 0.1, 'the lantern and the street lamp light their ground');
  ok(L(-200, 200) === 0, 'and nothing far from any light');
  // T-4929: a gas lamp the fire reaches loses its halo, including at a stationary
  // camera. The list of lamp sites never changes. A lantern nearby stays lit.
  const gas = lamps.gasSource = { positions: new Float32Array([0, -1e5, 80]), revision: 1 };
  figure.update(1 / 60, camera);
  ok(L(0, 80) === 0 && L(-60, 0) > 0.1 && figure.stats.lamps === 1, 'the extinguished gas lamp no longer lights figures');
  const darkBakes = figure.stats.bakes;
  figure.update(1 / 60, camera);
  ok(figure.stats.bakes === darkBakes, 'an unchanged lamp state reuses the map');
  gas.positions[1] = 6;
  gas.revision++;
  figure.update(1 / 60, camera);
  ok(L(0, 80) > 0.1 && figure.stats.lamps === 2, 'rewinding the fire restores the gas light');
  // An hour when no house is lit: the house goes dark, the lamps stay.
  share.v = 0; figure.update(1 / 60, camera);
  ok(L(47, -30) === 0 && L(-60, 0) > 0.1, 'the house dark when its windows are');
  // The fire night.
  const burning = { minute: 30, eachLight(fn) { fn(150, 150, 10, 1, 0); } };
  figure.setFire(burning); figure.update(1 / 60, camera);
  const R = (x, z) => tex.image.data[(Math.floor((z - z0) / t) * px + Math.floor((x - x0) / t)) * 4];
  const B = (x, z) => tex.image.data[(Math.floor((z - z0) / t) * px + Math.floor((x - x0) / t)) * 4 + 2];
  ok(figure.stats.fires === 1 && R(150, 165) > 0 && R(150, 165) > B(150, 165), 'a burning building lights the street orange');
  ok(R(150, 165) > R(150, 200) && R(150, 200) >= R(150, 260), 'falling off with distance');
  figure.setFire({ minute: null, eachLight() {} }); figure.update(1 / 60, camera);
  ok(R(150, 165) === 0, 'and dark again when the fire is out');
  // Moving the eye far moves the map (and bakes it there).
  camera.position.set(2000, 0, 0); figure.update(1 / 60, camera);
  ok(figure.stats.corner[0] > 1000 && figure.stats.bakes >= 3, 'the map follows the eye');
  // T-4444: lamps and an area glow a scene module adds itself (the 1933 fair), and taken away.
  const offLamp = fl.addFigureLamps([{ x: 2060, z: 40, colour: [1, 0.75, 0.42] }]);
  const offGlow = fl.addFigureGlow({ x0: 1900, z0: -100, x1: 2000, z1: 100, edge: 20, rgb: [0.3, 0.26, 0.2] });
  figure.update(1 / 60, camera);
  const near = figure.lightAt(2060, 40)?.rgb[0] ?? 0, mid = figure.lightAt(1950, 0)?.rgb[0] ?? 0;
  ok(near > 0.1 && mid > 0.2 && mid < 0.4, 'an added lamp and an added glow light their ground');
  ok((figure.lightAt(1903, 0)?.rgb[0] ?? 0) < mid, 'the glow ramps in at its edge');
  offLamp(); offGlow(); figure.update(1 / 60, camera);
  ok((figure.lightAt(2060, 40)?.rgb[0] ?? 0) === 0 && (figure.lightAt(1950, 0)?.rgb[0] ?? 0) === 0, 'and gone when taken away');
  publishDaylight({ display: 1, grade: gradeAt(40) });
  const before = figure.stats.bakes; figure.update(1 / 60, camera);
  ok(FIGURE_LIGHT.uFigK.value === 0 && figure.stats.bakes === before, 'day again: strength 0, nothing baked');
  figure.dispose();
}

console.log(`test_figure_light: PASS (${checks} checks)`);
