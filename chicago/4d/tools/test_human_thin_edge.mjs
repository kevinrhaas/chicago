// SPDX-License-Identifier: GPL-3.0-or-later
// T-4324 (People H39, round 2): the spectacle-rim and lace edge switches (renderers/web/js/
// human-thin-edge.js) and the deterministic model that sizes them (tools/measure_thin_edge_flicker.mjs).
// It must: leave today's spectacles and lace exactly as they are unless the page asks for
// `?rimedge=filtered` or `?laceedge=filtered`; in rim mode keep the wire's geometry, add only its radius,
// widen a wire under a pixel about its own skinned centre line on the multisampled canvas only (no
// target, no canvas without samples) at the opacity that keeps its coverage, leave the lens and shadows
// alone and keep one shared program; in lace mode touch only lace-trimmed garments, replace fabric.js's
// lace lines exactly as fabric.js writes them (fabric.js itself unedited), take the pixel's footprint
// before the band loop's non-uniform `continue`, and reduce to today's arithmetic exactly where the
// footprint is under today's edges; keep no frame history; and the model, on the shaders' own
// arithmetic, must cut the changed cases' tracked edge flicker by 30 % at 1440p and 4K for rims and lace
// without blurring or thickening them, leave every other case (fingers included) bit-identical.
// This is a model and a shader check, not a hardware reading: see the tool's header.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const THREE = await import(threeURL);
const edge = await import(new URL('renderers/web/js/human-thin-edge.js', here));
const { dressSpectacles, PEOPLE_SPECTACLES } = await import(new URL('renderers/web/js/human-spectacles.js', here));
const { patchFabric } = await import(new URL('renderers/web/js/fabric.js', here));
const model = await import(new URL('tools/measure_thin_edge_flicker.mjs', here));
const src = async (p) => fs.readFile(new URL(p, here), 'utf8');

// --- the switches' addresses ---
assert.equal(edge.resolveRimEdgeMode(''), 'filtered', 'filtered by default (T-4324 round 3, the rendered pans)');
assert.equal(edge.resolveLaceEdgeMode(''), 'filtered', 'filtered by default (T-4324 round 3, the rendered pans)');
assert.equal(edge.resolveRimEdgeMode('?rimedge=today'), 'today', 'today\'s rims by address');
assert.equal(edge.resolveLaceEdgeMode('?laceedge=today'), 'today', 'today\'s lace by address');
assert.equal(edge.resolveRimEdgeMode('?rimedge=filtered'), 'filtered');
assert.equal(edge.resolveLaceEdgeMode('?laceedge=filtered&x=1'), 'filtered');
assert.equal(edge.resolveRimEdgeMode('?laceedge=today'), 'filtered', 'each switch is its own');
assert.equal(edge.resolveLaceEdgeMode(new URLSearchParams('laceedge=yes')), 'filtered');
assert.throws(() => edge.setRimEdgeMode('temporal'));
assert.equal(edge.RIM_MIN_PX, model.RIM_MIN_PX, 'the shader and the model share the rims\' pixel floor');

// --- a synthetic head on the contract's bones (as test_human_strand_edge.mjs builds it) ---
const C = new THREE.Vector3(0, 1.66, .02), FACE = new THREE.Vector3(0, 1.62, .06), R_HEAD = .095, UNIT = .9;
function figure() {
  const root = new THREE.Group(); root.position.set(30, 1, -12);
  const names = ['root', 'head', 'jaw', 'eye_l', 'eye_r'];
  const at = { root: [0, 0, 0], head: [0, 1.6, .03], jaw: [0, 1.61, .045], eye_l: [.03, 1.64, .114], eye_r: [-.03, 1.64, .114] };
  const bones = names.map(n => Object.assign(new THREE.Bone(), { name: n }));
  for (const b of bones.slice(1)) bones[0].add(b);
  for (const b of bones) { b.position.fromArray(at[b.name]); if (b !== bones[0]) b.position.sub(bones[0].position); }
  root.add(bones[0]); root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld), unit = new THREE.Matrix4().makeScale(UNIT, UNIT, UNIT);
  const skeleton = new THREE.Skeleton(bones, bones.map(b => new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(toRoot).multiply(unit)));
  const g = new THREE.SphereGeometry(R_HEAD, 48, 32);
  const pos = g.attributes.position, joints = [], weights = [], q = [];
  for (let i = 0; i < pos.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i).add(FACE);
    q.push(p.x / UNIT, p.y / UNIT, p.z / UNIT); joints.push(1, 0, 0, 0); weights.push(1, 0, 0, 0);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name: 'skin' }));
  root.add(m); m.bind(skeleton, new THREE.Matrix4());
  root.updateMatrixWorld(true);
  return root;
}
const compile = (material) => {
  const shader = { uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
    vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, {});
  return shader;
};
const expand = (s) => s.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_, name) => expand(THREE.ShaderChunk[name] ?? `/*missing ${name}*/`));
const braces = (text) => [...text.replace(/\/\/.*$/gm, '')].reduce((n, ch) => n + (ch === '{') - (ch === '}'), 0);
function balanced(s, label) {
  const text = expand(s);
  assert(!text.includes('/*missing'), `${label}: every include resolves`);
  let depth = 0;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (/^#if/.test(t)) depth++;
    else if (/^#endif/.test(t)) { depth--; assert(depth >= 0, `${label}: #endif without #if`); }
  }
  assert.equal(depth, 0, `${label}: preprocessor blocks close`);
  return text;
}
const person = 'glessner_john_j', spec = PEOPLE_SPECTACLES[person];

// --- today's spectacles, kept by ?rimedge=today ---
edge.setRimEdgeMode('today');
const today = dressSpectacles(figure(), { lod: 0, person });
assert.equal(today?.meshes.length, 2, 'a pair is dressed');
const [tWire, tLens] = today.meshes;
assert.deepEqual(Object.keys(tWire.geometry.attributes).sort(), ['normal', 'position', 'skinIndex', 'skinWeight'], 'no attribute added for today\'s rims');
assert.equal(tWire.material.transparent, false); assert.equal(tWire.material.userData.chiRimEdge, undefined);
assert.equal('radius' in today.fit.wire, false, 'no radius is kept for today\'s rims');
assert(!compile(tWire.material).vertexShader.includes('chiWire'), "today's wire keeps three's shader");

// --- the rim switch ---
edge.setRimEdgeMode('filtered');
const a = dressSpectacles(figure(), { lod: 0, person }), b = dressSpectacles(figure(), { lod: 1, person });
const [aWire, aLens] = a.meshes, [bWire] = b.meshes;
assert.equal(aLens.material, tLens.material, 'the lens is left as it is');
assert.notEqual(aWire.material, tWire.material, 'the wire takes the filtered twin');
assert.equal(aWire.material, bWire.material, 'one twin a metal, as the wire material is');
assert.equal(aWire.material.name, 'spectacles_wire');
assert.equal(aWire.material.transparent, true); assert.equal(aWire.material.depthWrite, true);
assert.equal(aWire.material.color.getHex(), tWire.material.color.getHex()); assert.equal(aWire.material.metalness, tWire.material.metalness);
assert.equal(aWire.material.roughness, tWire.material.roughness);
assert.equal(aWire.material.customProgramCacheKey(), edge.RIM_EDGE_KEY, 'one shared program');
assert.equal(aWire.castShadow, true, 'it still casts its shadow (three\'s depth material, unpatched)');
for (const k of ['position', 'normal', 'skinIndex', 'skinWeight'])
  assert.deepEqual(aWire.geometry.attributes[k].array, tWire.geometry.attributes[k].array, `the wire's ${k} is today's`);
assert.deepEqual(aWire.geometry.index.array, tWire.geometry.index.array, "the wire's triangles are today's");
const R = aWire.geometry.attributes.chiWireR, P = aWire.geometry.attributes.position, Nn = aWire.geometry.attributes.normal;
assert.equal(R.count, P.count, 'a radius a vertex');
const wire = spec.wire_mm / 2000;
for (let i = 0; i < R.count; i++) assert(Math.abs(R.getX(i) - wire) < 1e-9 || Math.abs(R.getX(i) - wire * .9) < 1e-9, 'rims and bridge at the wire, temples at .9 of it');
// Every cross-section's vertices share one centre: position - normal * radius (rims 6 sides, temples 5).
const centreOf = (i) => new THREE.Vector3().fromBufferAttribute(P, i).addScaledVector(new THREE.Vector3().fromBufferAttribute(Nn, i), -R.getX(i));
let i = 0, sections = 0;
while (i < P.count) {
  const sides = Math.abs(R.getX(i) - wire) < 1e-9 ? 6 : 5, c = centreOf(i);
  for (let s = 1; s < sides; s++) assert(centreOf(i + s).distanceTo(c) < 2e-6, `section ${sections}: one centre line`);
  i += sides; sections++;
}
assert.equal(i, P.count);
const shader = compile(aWire.material), vert = shader.vertexShader, frag = shader.fragmentShader;
assert.equal(shader.uniforms.chiWireMinPx, aWire.material.userData.chiRimEdge.minPx, 'the uniform the draw sets is the one compiled');
assert.equal((vert.match(/attribute float chiWireR;/g) ?? []).length, 1);
const at = (s) => { const k = vert.indexOf(s); assert(k > 0, `vertex has ${s.trim().slice(0, 40)}`); return k; };
assert(at('#include <begin_vertex>') < at('vec3 chiWireC = transformed - normal * chiWireR;'), 'the centre from the bind-pose vertex');
assert(at('#include <skinning_vertex>') < at('chiWireC = ( bindMatrixInverse * chiSkinnedC ).xyz;'), 'skinned after the vertex is');
assert(at('#include <project_vertex>') < at('chiWireFade = 1.0;') && at('chiWireFade = 1.0;') < at('vViewPosition = - mvPosition.xyz;'), 'widened before the view position is passed on');
assert(vert.includes('if ( chiR > 0.0 && chiR < chiMinR ) {'), 'a wire at the floor or wider is not moved at all');
assert(frag.includes(edge.RIM_FADE.trim()) && frag.indexOf('diffuseColor.a *= chiWireFade;') > frag.indexOf('#include <color_fragment>'));
assert(!/uniform[^;]*(prev|history|previous)/i.test(vert + frag), 'no frame history: a frame cannot double an image');
balanced(vert, 'rim vertex'); balanced(frag, 'rim fragment');
assert.equal(braces(edge.RIM_WIDEN), 0); assert.equal(braces(edge.RIM_SKIN_CENTRE), 0);
// Which draws take it.
const gl = (antialias, samples) => ({ SAMPLES: 0x80a9, getContextAttributes: () => ({ antialias }), getParameter: (p) => (p === 0x80a9 ? samples : 0) });
const renderer = (ctx, target = null) => ({ getContext: () => ctx, getRenderTarget: () => target, getCurrentViewport: (v) => v.set(0, 0, 2560, 1440) });
const u = aWire.material.userData.chiRimEdge;
aWire.material.onBeforeRender(renderer(gl(true, 4)));
assert.equal(u.minPx.value, edge.RIM_MIN_PX, 'the multisampled canvas takes the floor'); assert.equal(u.viewportH.value, 1440);
aWire.material.onBeforeRender(renderer(gl(true, 4), { samples: 4 }));
assert.equal(u.minPx.value, 0, 'a target keeps today\'s wire');
aWire.material.onBeforeRender(renderer(gl(false, 0)));
assert.equal(u.minPx.value, 0, 'a canvas without multisampling keeps today\'s wire');
// The widening's arithmetic, read from three's own projection: a wire D across at depth z.
const cam = new THREE.PerspectiveCamera(35, 16 / 9, .1, 500), e = cam.projectionMatrix.elements, H = 1440;
for (const z of [1, 3, 8, 20]) {
  const D = spec.wire_mm / 1000, w = e[11] * -z + e[15]; // projectionMatrix[2][3] * c.z + [3][3], c.z = -z
  const minR = .5 * edge.RIM_MIN_PX * 2 * w / (e[5] * H);
  const px = (len) => len * e[5] * H / (2 * z); // a view length at depth z in pixels
  const k = D / 2 < minR ? minR / (D / 2) : 1, widePx = px(D * k), fade = 1 / k;
  if (px(D) < edge.RIM_MIN_PX) {
    assert(Math.abs(widePx - edge.RIM_MIN_PX) < 1e-9, `at ${z} m the wire is drawn at the floor`);
    assert(Math.abs(widePx * fade - px(D)) < 1e-9, `at ${z} m its coverage is kept`);
  } else assert.equal(k, 1, `at ${z} m a wire a pixel or wider is not touched`);
}
edge.setRimEdgeMode(null);

// --- lace ---
const fabricSrc = await src('renderers/web/js/fabric.js');
for (const s of [edge.LACE_FOOTPRINT_AFTER, edge.LACE_LINES, edge.LACE_FUNCTIONS_BEFORE]) assert(fabricSrc.includes(s), `fabric.js still writes: ${s.trim().slice(0, 60)}`);
assert(fabricSrc.indexOf(edge.LACE_FOOTPRINT_AFTER) < fabricSrc.indexOf('if ( inside <= 0.0 ) continue;'), 'the footprint is read before the non-uniform continue');
assert(fabricSrc.indexOf(edge.LACE_FOOTPRINT_AFTER) < fabricSrc.indexOf(edge.LACE_LINES));
const lace = (kind = 2, from = 1, name = 'garment_upper__lady_shirtwaist_white') => {
  const m = new THREE.MeshStandardMaterial({ name });
  m.userData.chiFinery = { fin: [0, 1.4, 1, 0], pat: [0, 0, 0, 0], patRgb: [0, 0, 0], bands: [[1.3, .095, kind + 16 * from, 0]], bandRgb: [[1, .96, .8]] };
  assert(patchFabric(m), 'fabric.js clothes it');
  return m;
};
const plainLace = lace(), keyToday = plainLace.customProgramCacheKey(), fragToday = compile(plainLace).fragmentShader;
assert(!fragToday.includes('chiLace') && fragToday.includes(edge.LACE_LINES), "today's lace is fabric.js's own");
const ribbon = lace(1);
assert.equal(edge.applyFilteredLace(ribbon), false, 'a ribbon is not lace'); assert(!compile(ribbon).fragmentShader.includes('chiLace'));
assert.equal(edge.applyFilteredLace(new THREE.MeshStandardMaterial({ name: 'skin' })), false, 'a material without finery is left alone');
assert.equal(edge.hasLace(lace(2, 2)), true, 'a lace cuff is lace');
const filtered = lace();
assert.equal(edge.applyFilteredLace(filtered), true);
assert.equal(edge.applyFilteredLace(filtered), false, 'applying twice changes nothing');
assert.equal(filtered.customProgramCacheKey(), `${keyToday}|${edge.LACE_EDGE_KEY}`, 'only the lace is added to the key');
const lf = compile(filtered).fragmentShader;
assert(filtered.userData.chiLaceEdge.applied, 'every lace line was found');
assert(lf.includes(edge.LACE_FILTERED) && !lf.includes(edge.LACE_LINES), "fabric.js's lace lines are replaced");
const footprint = lf.indexOf('float chiLaceFwD = ');
assert(footprint > lf.indexOf('float upm = ') && footprint > lf.indexOf('vec2 ru = ') && footprint > lf.indexOf('float axis = '), 'after what it reads');
assert(footprint < lf.indexOf('if ( inside <= 0.0 ) continue;'), "before the loop's non-uniform continue");
assert(!/fwidth\( lq\./.test(lf), 'no derivative left inside the lace branch');
assert(lf.indexOf('float chiLaceFlower(') > lf.indexOf('float chiFabricHash(') && lf.indexOf('float chiLaceFlower(') < lf.indexOf('void main()'), 'its functions follow the hash, before main');
assert(!/uniform[^;]*(prev|history|previous)/i.test(lf));
balanced(lf, 'lace');
assert.equal(braces(expand(lf)) - braces(expand(fragToday)), 0, 'the filtered lace adds balanced braces');
assert.equal(edge.stabiliseLace(Object.assign(new THREE.Group(), {}).add(new THREE.Mesh(new THREE.BufferGeometry(), lace()))), 1, 'stabiliseLace walks a person');
const humans = await src('renderers/web/js/humans.js');
assert(/clothHuman\(scene\);\n[^\n]*\n\s*if \(laceEdgeMode\(\) === 'filtered'\) stabiliseLace\(scene\);/.test(humans), 'humans.js filters lace only by its switch, after fabric.js');
const spectaclesSrc = await src('renderers/web/js/human-spectacles.js');
assert(/const rimEdge = rimEdgeMode\(\) === 'filtered';/.test(spectaclesSrc), 'human-spectacles.js widens only by its switch');
edge.setLaceEdgeMode(null);

// --- the model is the shaders' arithmetic ---
const L = model.LACE;
for (const [needle, why] of [[`0.04 - hx, hi = 0.11 + hx`, 'net edges'], ['0.5 * chiLaceFwD - 0.035', 'net widening'], ['0.15 * chiLaceFw - 0.03', 'flower widening'],
  ['chiLaceHx / 0.035', 'union weight'], ['edge + 0.03 + ex, edge - 0.03 - ex', 'flower edges'], ['size * 0.3 + ex, size * 0.18 - ex', 'eye edges'],
  ['net * 0.6, motif', 'thread'], ['1.5 - chiLaceFw * 1.5', 'fade']])
  assert((edge.LACE_FUNCTIONS + edge.LACE_FILTERED).includes(needle), `the shader holds the model's ${why}: ${needle}`);
assert.deepEqual([L.net_lo, L.net_hi, L.net_half, L.flower_half, L.flower_scale, L.fade_to], [.04, .11, .035, .03, .3, .62]);
assert(fabricSrc.includes('thread = mix( 0.62, thread, fadeL );'), 'fabric.js fades to the model\'s 0.62');
// At no widening the model's filtered thread is fabric.js's thread exactly.
const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const fr = (x) => x - Math.floor(x);
for (let k = 0; k < 4000; k++) {
  const lx = k * .0137 - 7.3, ly = k * .0291 - 13.1;
  const net = 1 - ss(.04, .11, Math.min(Math.abs(fr(lx + ly) - .5), Math.abs(fr(lx - ly) - .5)));
  const motif = Math.max(model.flower(lx * .3 + .25, ly * .3 + .25, 6, .36), model.flower(lx * .3 + .75, ly * .3 + .75, 5, .2));
  assert.equal(model.laceThread(lx, ly, 0, 0), Math.min(1, Math.max(0, Math.max(net * .6, motif))), 'unwidened lace is today\'s exactly');
}

const rows = model.measureAll();
assert.equal(rows.length, 3 * 3 * 4 * 2, 'three subjects, three turns, four framings, two resolutions');
const fails = model.gate(rows);
assert.deepEqual(fails, [], `the model's gates hold:\n${fails.join('\n')}`);
for (const t of model.totals(rows)) {
  if (t.subject === 'fingers') console.log(`  fingers ${t.resolution}: no switch; excess tracked flicker under 4x ${t.today_all.toFixed(4)} (without multisampling ${t.nomsaa_all.toFixed(4)})`);
  else console.log(`  ${t.subject} ${t.resolution}: ${t.changed}/${t.cases} cases changed, excess tracked flicker ${t.today.toFixed(4)} -> ${t.filtered.toFixed(4)} (cut ${(100 * t.cut).toFixed(1)} %)`);
}
assert(rows.filter(r => r.subject === 'fingers').every(r => !r.widened), 'no finger case is changed');
const again = model.measureCase(model.caseFor('rims', 'street', '4K', 25));
assert.deepEqual(again, rows.find(r => r.subject === 'rims' && r.framing === 'street' && r.resolution === '4K' && r.angle === 25), 'the model is deterministic');
console.log('test_human_thin_edge: ok');
