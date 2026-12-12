// SPDX-License-Identifier: GPL-3.0-or-later
// The Great Fire's streets (the owner, 2026-12-11; renderers/web/js/fire-ground.js, street-furniture.js setFire).
// Checks:
//  - every 1871 street layer burns as its stuff does: plank walks, crossings and kerb boards as plank (gone to
//    ash), stone kerbs and flags smoked, dirt roadways and gutters dusted and strewn, the yards to cinders, the
//    river's decks and the wood block charred where they lie; nothing else is touched;
//  - the burn texture holds the fire file's own minute at every burnt place (the clock that burns the
//    buildings), within the texture's cell, and nothing outside the district; the spared places stay unburnt;
//  - the shader burns only where the fire has been: off before the fire, the ground untouched ahead of the
//    front, the plank charred then gone after it;
//  - the street furniture: three in ten burnt poles stand as charred sticks, the rest go; the wooden goods on
//    the walks go; iron and stone stand; the wires are cut where the fire went through.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const vendor = pathToFileURL(path.join(web, 'vendor/three-0.185.1/three.module.js')).href;
const THREE = await import(vendor);
const asData = (text) => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const src = fs.readFileSync(path.join(web, 'js/fire-ground.js'), 'utf8').replaceAll("from 'three'", `from ${JSON.stringify(vendor)}`);
const G = await import(asData(src));
const { createFireMap, minutesOf } = await import(pathToFileURL(path.join(web, 'js/fire-map.js')).href);
const doc = JSON.parse(fs.readFileSync(path.join(root, 'data/fire/1871.json'), 'utf8'));
const map = createFireMap(doc);

// 1. which way each street layer burns
const { KIND, groundKind } = G;
const kinds = [
  [['walks'], '1871_plank', KIND.plank], [['crossings'], '1871_plank', KIND.plank], [['walk_edges'], '1871_kerb', KIND.plank],
  [['raised_walks'], '1871_plank_raised', KIND.plank], [['raised_walks'], '1871_kerb_raised', KIND.plank],
  [['raised_walks'], '1871_flags_raised', KIND.stone], [['flags'], '1871_flags', KIND.stone], [['kerbstones'], '1871_kerbstone', KIND.stone],
  [['streets'], '1871_setts', KIND.stone], [['streets'], '1871_samuels', KIND.stone], [['samuels_blocks'], '1871_samuels', KIND.stone],
  [['streets'], '1871_dirt', KIND.road], [['gutters'], '1871_gutter', KIND.road], [['worn_holes'], '1871_worn_holes', KIND.road],
  [['yard_ground'], '1871_yard', KIND.yard], [['streets'], '1871_woodblock', KIND.deck], [['bridges'], '1871_plank', KIND.deck],
  [['quays'], '1871_plank', KIND.deck], [['water'], 'water', null], [[], 'context-landmarks', null],
];
for (const [layers, name, want] of kinds) assert.equal(groundKind(layers, name), want, `${layers.join('+')} ${name} burns as ${want}`);

// 2. the burn texture is the fire file's clock
const ground = G.buildGroundMap(map);
assert.ok(ground && ground.cells > 1000, 'the district fills the burn texture');
assert.ok(ground.bytes < 1024 * 1024, `the burn texture is small (${ground.bytes} bytes)`);
const half = (i) => THREE.DataUtils.fromHalfFloat(ground.texture.image.data[i]);
const cellOf = (e, n) => {
  const x = e, z = -n, i = Math.floor((x - ground.box.x) * ground.box.z * ground.w), j = Math.floor((z - ground.box.y) * ground.box.w * ground.h);
  return (j * ground.w + i) * 2;
};
let checked = 0;
for (let k = 0; k < 400; k++) {
  const z = map.zones[k % map.zones.length];
  const e = z.e0 + (z.e1 - z.e0) * ((k * 0.618034) % 1), n = z.n0 + (z.n1 - z.n0) * ((k * 0.414214) % 1);
  const at = cellOf(e, n), cx = ground.box.x + (Math.floor((e - ground.box.x) / G.GROUND_CELL_M) + 0.5) * G.GROUND_CELL_M;
  const cz = ground.box.y + (Math.floor((-n - ground.box.y) / G.GROUND_CELL_M) + 0.5) * G.GROUND_CELL_M;
  const m = map.catchAt(cx, -cz);
  if (m === null) { assert.equal(half(at + 1), 0, `unburnt cell at ${cx},${-cz} reads unburnt`); continue; }
  assert.equal(half(at + 1), 1, `burnt cell at ${cx},${-cz} reads burnt`);
  assert.ok(Math.abs(half(at) + G.MINUTE_BASE - m) <= 1.01, `cell ${cx},${-cz}: ${half(at) + G.MINUTE_BASE} vs the fire's ${m}`);
  checked++;
}
assert.ok(checked > 100, `${checked} burnt cells read against the fire's clock`);
for (const s of map.spared) {
  if (map.catchAt(s.e, s.n) !== null) continue;
  // a spared ground smaller than a cell may share it with a burnt one; one a cell or more across reads unburnt
  if (s.r >= G.GROUND_CELL_M) assert.equal(half(cellOf(s.e, s.n) + 1), 0, `${s.id} is spared`);
}

// 3. the shared minute: off before the fire, set from MINUTE_BASE once it burns
G.setFireGround(ground, null);
assert.equal(G.FIRE_GROUND.uFgOn.value, 0, 'no fire: the ground is untouched');
const twoThirty = minutesOf('1871-10-09T14:34');
G.setFireGround(ground, twoThirty);
assert.equal(G.FIRE_GROUND.uFgOn.value, 1);
assert.equal(G.FIRE_GROUND.uFgMinute.value, twoThirty - G.MINUTE_BASE);
assert.equal(G.FIRE_GROUND.uFgMap.value, ground.texture);
// Washington and LaSalle (Fry's stereograph): burnt long before; out on the West Side past the fire: never.
const fry = G.groundAt(map, 470, -395, twoThirty);
assert.ok(fry.burnt && fry.since > G.GONE_MIN, `Washington and LaSalle at 14:34 is burnt through (${fry.since} min)`);
assert.equal(G.groundAt(map, -2500, -1500, twoThirty).burnt, false, 'the far West Side never burned');

// 4. the patched program: keyed apart, uniforms shared, each kind's body, chained hooks kept
const material = new THREE.MeshStandardMaterial({ name: '1871_plank' });
let prior = 0;
material.onBeforeCompile = () => { prior++; };
assert.equal(G.patchFireGround(material, KIND.plank), true);
assert.equal(G.patchFireGround(material, KIND.road), false, 'a material is patched once');
assert.match(material.customProgramCacheKey(), /fire-ground-1211:0/);
const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
material.onBeforeCompile(shader);
assert.equal(prior, 1, 'the hook it carried still runs');
assert.equal(shader.uniforms.uFgMinute, G.FIRE_GROUND.uFgMinute, 'every material reads the one minute');
assert.match(shader.vertexShader, /vFgXZ = fgW\.xz/);
assert.match(shader.fragmentShader, /fgGone/);
assert.match(shader.fragmentShader, /uFgOn > 0\.5/);
assert.match(shader.fragmentShader, /outgoingLight \*= fgDim;\n#include <opaque_fragment>/, 'burnt ground is matte: its sheen goes with its colour');
for (const k of Object.values(KIND)) {
  const m = new THREE.MeshStandardMaterial();
  G.patchFireGround(m, k);
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(s);
  assert.ok(s.fragmentShader.includes('fgState()'), `kind ${k} reads the fire`);
}
// GLSL ES 3.00 keeps these words reserved; any of them as a name fails the compile on every GPU
// (the app's own run caught a local called `patch`, 2026-12-11).
{
  const RESERVED = ['coherent', 'volatile', 'restrict', 'readonly', 'writeonly', 'resource',
    'atomic_uint', 'noperspective', 'patch', 'sample', 'subroutine', 'common', 'partition', 'active', 'asm', 'class',
    'union', 'enum', 'typedef', 'template', 'this', 'goto', 'inline', 'noinline', 'public', 'static', 'extern',
    'external', 'interface', 'long', 'short', 'double', 'half', 'fixed', 'unsigned', 'superp', 'input', 'output',
    'filter', 'sizeof', 'cast', 'namespace', 'using'];
  const added = shader.fragmentShader.replace(THREE.ShaderLib.standard.fragmentShader, '') + shader.vertexShader;
  const strip = (src) => src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const ours = strip(shader.fragmentShader).split('\n').filter((l) => /fg|Fg/.test(l)).join('\n') + strip(shader.vertexShader).split('\n').filter((l) => /fg|Fg/.test(l)).join('\n');
  for (const w of RESERVED) assert.ok(!new RegExp(`\\b${w}\\b`).test(ours), `the burn's GLSL names nothing \`${w}\` (reserved in GLSL ES 3.00)`);
  assert.ok(added.length > 0);
}
const wire = new THREE.LineBasicMaterial();
G.patchFireGround(wire, KIND.wire);
const ws = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
wire.onBeforeCompile(ws);
assert.match(ws.fragmentShader, /discard/, 'a wire where the fire went through is cut');

// 5. the street furniture
const sf = fs.readFileSync(path.join(web, 'js/street-furniture.js'), 'utf8');
const stands = Number(/export const FIRE_POLE_STANDS = ([\d.]+)/.exec(sf)?.[1]);
assert.ok(stands > 0.15 && stands < 0.5, `a share of the burnt poles stand (${stands})`);
assert.match(sf, /FIRE_WOOD_DRESS = new Set\(\['packing_case', 'crate', 'barrel', 'sack', 'cellar_door', 'barber_pole'\]\)/, 'the wooden goods go');
assert.match(sf, /patchFireGround\(mats\.wire, GROUND_KIND\.wire\)/, 'the wires are cut by the burn texture');
assert.match(sf, /for \(const k of \['iron', 'tin', 'stone', 'hydrant', 'dress', 'wood'\]\) patchFireGround\(mats\[k\], GROUND_KIND\.soot\)/, 'iron and stone are smoked');
const main = fs.readFileSync(path.join(web, 'js/main.js'), 'utf8');
assert.match(main, /streetFurniture\?\.setFire\?\.\(iso \? \{ minute: engine\.minute, catchMinute: engine\.catchMinute \} : null\)/,
  'the fire hands its minute to the street furniture in every roam and jaunt');
const cc = fs.readFileSync(path.join(web, 'js/city-context.js'), 'utf8');
assert.match(cc, /patchFireGround\(mesh\.material,kind\)/, 'the 1871 streets are taught to burn');
assert.match(fs.readFileSync(path.join(web, 'js/city-fire.js'), 'utf8'), /const landmark = \/\^landmark\(s\|-openings\):\/\.test\(o\.name\);\n\s+if \(landmark\) \{ patchFireGround\(o\.material, GROUND_KIND\.ruin\);/,
  'a burnt landmark keeps the fire\'s black past its weathering');
// 6. the far twins wear their piece's whole colour (its soot flag in the alpha), so a burnt named
// building does not draw three times as light at the distances its twin stands in.
for (const file of ['far-colour.js', 'far-roof-relief.js']) {
  const src = fs.readFileSync(path.join(web, 'js', file), 'utf8');
  assert.match(src, /const _colour = new THREE\.Vector4\(\);/, `${file}: the twin copies RGBA`);
  assert.match(src, /const _colourTwin = new THREE\.Vector4\(\);/, `${file}: the twin compares RGBA`);
  assert.match(src, /if \(!_mTwin\.equals\(_m\)\) batch\.setMatrixAt\((p\.)?twin, _m\);/, `${file}: the twin follows its piece's matrix`);
}
{
  const b = new THREE.BatchedMesh(2, 8, 12, new THREE.MeshBasicMaterial());
  const g = b.addGeometry(new THREE.PlaneGeometry());
  const p = b.addInstance(g), t = b.addInstance(g);
  b.setColorAt(p, new THREE.Vector4(0.03, 0.03, 0.03, 0.999));
  const c = b.getColorAt(p, new THREE.Vector4());
  b.setColorAt(t, c);
  assert.equal(Math.fround(b.getColorAt(t, new THREE.Vector4()).w), Math.fround(0.999), 'a Vector4 carries the soot flag from piece to twin');
}
// 7. the named buildings' soot flag is read where the fragment shader can see it: three defines
// USE_BATCHING_COLOR for the vertex shader only, and USE_COLOR_ALPHA for both (a batch with colours).
{
  const three = fs.readFileSync(path.join(web, 'vendor/three-0.185.1/three.module.js'), 'utf8');
  const frag = three.indexOf('prefixFragment = [', three.indexOf('prefixVertex = [', three.indexOf('prefixFragment = [') + 1));
  const fragPrefix = three.slice(frag, three.indexOf('].filter( filterEmptyLine )', frag));
  assert.ok(!fragPrefix.includes("'#define USE_BATCHING_COLOR'"), 'three keeps USE_BATCHING_COLOR out of the fragment shader');
  assert.match(fragPrefix, /parameters\.batchingColor \? '#define USE_COLOR_ALPHA'/, 'and gives it USE_COLOR_ALPHA');
  const cf = fs.readFileSync(path.join(web, 'js/city-fire.js'), 'utf8');
  const named = cf.slice(cf.indexOf('function teachNamed'), cf.indexOf('function teachNamed') + 2500);
  assert.match(named, /`#ifdef USE_COLOR_ALPHA\n\s*if \(vColor\.a </, 'a burnt named building\'s soot flag compiles into its fragment shader');
}
console.log(`fire ground: ${ground.w}x${ground.h} cells of ${G.GROUND_CELL_M} m, ${ground.cells} burnt, ${checked} read against the fire's clock`);
