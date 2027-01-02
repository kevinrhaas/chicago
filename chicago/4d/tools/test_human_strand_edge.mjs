// SPDX-License-Identifier: GPL-3.0-or-later
// T-4324 (People H39): the strand-card edge switch (renderers/web/js/human-strand-edge.js) and the
// deterministic flicker model that sizes it (tools/measure_strand_edge_flicker.mjs). It must:
// leave today's hair exactly as it is unless the page asks for `?hairedge=filtered`; in that mode
// change only the multisampled canvas (no target, no canvas without samples), keep three's own
// chunk as the fallback, keep one shared program for every body, read the strand rate before the
// hat brim's discard and keep no frame history; and the model, run on the shader's own arithmetic,
// must cut resolved strands' tracked edge flicker by 30 % at 1440p and 4K under both sample
// mappings without blurring or thickening them, and leave strands under a pixel unchanged.
// This is a model and a shader check, not a hardware reading: see the tool's header.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const THREE = await import(threeURL);
const edge = await import(new URL('renderers/web/js/human-strand-edge.js', here));
const { dressHair } = await import(new URL('renderers/web/js/human-hair.js', here));
const model = await import(new URL('tools/measure_strand_edge_flicker.mjs', here));

// --- the switch's address ---
assert.equal(edge.resolveStrandEdgeMode(''), 'filtered', 'filtered by default (T-4324 round 3, the rendered pans)');
assert.equal(edge.resolveStrandEdgeMode('?hairedge=sharpened'), 'sharpened', 'today\'s edge by address');
assert.equal(edge.resolveStrandEdgeMode('?hairedge=filtered'), 'filtered');
assert.equal(edge.resolveStrandEdgeMode('?hairedge=yes&x=1'), 'filtered');
assert.equal(edge.resolveStrandEdgeMode(new URLSearchParams('hairedge=filtered')), 'filtered');
assert.throws(() => edge.setStrandEdgeMode('temporal'));

// --- a synthetic head on the contract's bones (as test_human_hair.mjs builds it) ---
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
  const sphere = (keep, material, centre = C) => {
    const g = new THREE.SphereGeometry(R_HEAD, 48, 32);
    const pos = g.attributes.position, joints = [], weights = [], q = [];
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i).add(centre);
      q.push(p.x / UNIT, p.y / UNIT, p.z / UNIT); joints.push(1, 0, 0, 0); weights.push(1, 0, 0, 0);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    if (keep) {
      const idx = g.index.array, kept = [];
      for (let t = 0; t < idx.length; t += 3) if (Math.min(...[idx[t], idx[t + 1], idx[t + 2]].map(i => pos.getY(i))) > .01) kept.push(idx[t], idx[t + 1], idx[t + 2]);
      g.setIndex(kept);
    }
    const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name: material }));
    root.add(m); m.bind(skeleton, new THREE.Matrix4());
    return m;
  };
  const cap = sphere(true, 'hair__makehuman_short04'); cap.material.alphaTest = .4;
  sphere(false, 'skin', FACE);
  root.updateMatrixWorld(true);
  return root;
}
const style = { cut: 'short_side_part_1904', colour: 'dark_brown', facial: [] };
const grow = (person = 'h39-edge-test') => dressHair(figure(), { lod: 1, person, year: 1904, style });
const compile = (material) => {
  const shader = { uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
    vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, {});
  return shader;
};
// Expand #include chunks as three does; preprocessor blocks must close, and the braces the
// filtered edge adds (counted outside every #if alternative's text, i.e. as a whole) must net zero.
const expand = (src) => src.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_, name) => expand(THREE.ShaderChunk[name] ?? `/*missing ${name}*/`));
const braces = (text) => [...text.replace(/\/\/.*$/gm, '')].reduce((n, ch) => n + (ch === '{') - (ch === '}'), 0);
function balanced(src, label) {
  const text = expand(src);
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

// --- today's hair, kept by ?hairedge=sharpened ---
edge.setStrandEdgeMode('sharpened');
const today = grow();
assert(today?.mesh, 'hair grows');
const todayMat = today.mesh.material;
assert.equal(todayMat.alphaToCoverage, true); assert.equal(todayMat.alphaTest, .5); assert.equal(todayMat.alphaHash, false);
assert.equal(todayMat.userData.chiStrandEdge, undefined, 'no edge uniform when sharpened');
assert(!todayMat.customProgramCacheKey().includes(edge.STRAND_EDGE_KEY), 'today keeps its own program key');
const todayFrag = compile(todayMat).fragmentShader;
assert(todayFrag.includes('#include <alphatest_fragment>') && !todayFrag.includes('chiStrandSamples'), "today's fragment keeps three's chunk alone");
balanced(todayFrag, 'today');

// --- the switch ---
edge.setStrandEdgeMode('filtered');
const a = grow(), b = grow();
const ma = a.mesh.material, mb = b.mesh.material;
assert.notEqual(ma, mb, 'bodies keep their own materials');
assert.equal(ma.customProgramCacheKey(), mb.customProgramCacheKey(), 'one shared program');
assert.equal(ma.customProgramCacheKey(), `${todayMat.customProgramCacheKey()}|${edge.STRAND_EDGE_KEY}`, 'only the edge is added to the key');
assert.equal(ma.alphaToCoverage, true); assert.equal(ma.alphaTest, .5); assert.equal(ma.alphaHash, false);
const shader = compile(ma), frag = shader.fragmentShader;
assert.equal(shader.uniforms.chiStrandSamples, ma.userData.chiStrandEdge, 'the uniform the draw sets is the one compiled');
assert.equal((frag.match(/uniform float chiStrandSamples;/g) ?? []).length, 1);
const rateAt = frag.indexOf('float chiStrandRate = fwidth( vChiCard.x * chiCards.x );');
assert(rateAt > 0 && rateAt < frag.indexOf('#include <color_fragment>'), 'the rate is read before the colour');
assert(rateAt < frag.indexOf('if ( vChiSkinP.y > chiCards.z ) discard;'), "the rate is read before the hat brim's non-uniform discard");
assert(rateAt > frag.indexOf('varying vec4 vChiCard;') && rateAt > frag.indexOf('uniform vec3 chiCards;'), 'after its declarations');
assert(frag.includes(edge.STRAND_ALPHATEST_FILTERED), 'the filtered edge replaces the alpha test');
assert.equal((frag.match(/#include <alphatest_fragment>/g) ?? []).length, 1, "three's chunk stays as the one fallback");
assert(frag.indexOf('} else {\n    #include <alphatest_fragment>') > 0, 'without samples the fallback is three\'s chunk');
assert(!/uniform[^;]*(prev|history|previous)/i.test(frag), 'no frame history: a frame cannot double an image');
balanced(frag, 'filtered');
assert.equal(braces(expand(frag)), braces(expand(todayFrag)), 'the filtered edge adds balanced braces');
assert.equal(braces(edge.STRAND_ALPHATEST_FILTERED), 0);
assert.equal(today.mesh.material.customProgramCacheKey().includes(edge.STRAND_EDGE_KEY), false, 'hair grown before the switch is unchanged');

// --- which draws take it ---
let priorCalls = 0;
const gl = (antialias, samples) => ({ SAMPLES: 0x80a9, getContextAttributes: () => ({ antialias }), getParameter: (p) => (p === 0x80a9 ? samples : 0) });
const renderer = (ctx, target = null) => ({ getContext: () => ctx, getRenderTarget: () => target });
const msaa = gl(true, 4), plain = gl(false, 0);
ma.onBeforeRender(renderer(msaa));
assert.equal(ma.userData.chiStrandEdge.value, 4, 'the multisampled canvas takes the filtered edge');
ma.onBeforeRender(renderer(msaa, { samples: 4 }));
assert.equal(ma.userData.chiStrandEdge.value, 0, 'a target (crowd or carriage atlas, portrait) keeps today\'s edge');
ma.onBeforeRender(renderer(plain));
assert.equal(ma.userData.chiStrandEdge.value, 0, 'a canvas without multisampling keeps the 0.5 cut');
assert.equal(edge.applyFilteredStrandEdge(ma), ma.userData.chiStrandEdge, 'applying twice changes nothing');
const fresh = new THREE.MeshStandardMaterial({ alphaTest: .5, alphaToCoverage: true });
fresh.onBeforeRender = () => { priorCalls++; };
edge.applyFilteredStrandEdge(fresh);
fresh.onBeforeRender(renderer(msaa));
assert.equal(priorCalls, 1, "a material's own draw hook still runs");
const untouched = compile(fresh).fragmentShader;
assert(!untouched.includes('chiStrandSamples'), 'a shader the strand patch did not reach is left as it was');
edge.setStrandEdgeMode(null);

// --- the model is the shader's arithmetic ---
const hairSrc = await fs.readFile(new URL('renderers/web/js/human-hair.js', here), 'utf8');
for (const line of ['float rate = fwidth( s );', 'float unresolved = smoothstep( 1.25, 4.5, rate );', 'float tipAt = 1.0 - h * 0.45;',
  'float along = vChiCard.y / mix( tipAt, 0.775, unresolved );',
  'float thin = smoothstep( 0.5, 1.0, along ) * ( 1.6 - edgeX ) + 1.0 - smoothstep( 0.0, 0.18, vChiCard.y );',
  'float w = clamp( 1.08 - thin * 0.8, 0.18, 1.08 );', 'float aa = clamp( rate * 1.5, 0.04, 1.0 );',
  'float cov = ( 1.0 - smoothstep( w - aa, w + aa, f ) ) * ( 1.0 - smoothstep( 0.97, 1.0, along ) );',
  'float tipFade = mix( smoothstep( 0.7, 1.0, along ), smoothstep( 0.55, 1.0, vChiCard.y ), unresolved );',
  'cov = mix( cov, mean, smoothstep( 0.5, 1.5, rate ) );', 'strands: 9,', 'width_mm: 12'])
  assert(hairSrc.includes(line), `the model's strand coverage follows human-hair.js: ${line}`);
assert(edge.STRAND_ALPHATEST_FILTERED.includes('smoothstep( 0.75, 1.0, chiStrandRate )'), 'the model blends where the shader does');
const modelSrc = await fs.readFile(new URL('tools/measure_strand_edge_flicker.mjs', here), 'utf8');
assert(modelSrc.includes('const k = smoothstep(.75, 1, rate);'), 'the shader blends where the model does');

const rows = model.measureAll();
assert.equal(rows.length, 2 * 3 * 4 * 2, 'two mappings, three turns, four framings, two resolutions');
const fails = model.gate(rows);
assert.deepEqual(fails, [], `the model's gates hold:\n${fails.join('\n')}`);
for (const t of model.totals(rows)) console.log(`  resolved strands, ${t.mapping} ${t.resolution}: excess tracked flicker ${t.sharpened.toFixed(4)} -> ${t.filtered.toFixed(4)} (cut ${(100 * t.cut).toFixed(1)} %)`);
// Deterministic: the same run reads the same.
const again = model.measureCase(model.caseFor('portrait', '4K', 25), 'dither');
const first = rows.find(r => r.framing === 'portrait' && r.resolution === '4K' && r.angle === 25 && r.mapping === 'dither');
assert.deepEqual(again, first, 'the model is deterministic');
// T-4799: strands cut by coverage must not leave holes in the canvas the page shows through.
{
  const T = await import('three'), m = edge.keepCanvasOpaque(new T.MeshStandardMaterial({ alphaToCoverage: true }));
  assert.deepEqual([m.transparent, m.blending, m.blendEquation, m.blendSrc, m.blendDst, m.blendEquationAlpha], [false, T.CustomBlending, T.AddEquation, T.OneFactor, T.ZeroFactor, T.MaxEquation],
    'the colour is written as an opaque one, the stored alpha only ever rises');
  const near = await fs.readFile(new URL('renderers/web/js/human-closeup.js', here), 'utf8');
  for (const [name, src] of [['human-hair.js', hairSrc], ['human-closeup.js', near]])
    assert.equal((src.match(/alphaToCoverage(: true| = )/g) ?? []).length, (src.match(/keepCanvasOpaque\(m\)/g) ?? []).length, `${name}: every strand drawn by coverage keeps the canvas opaque`);
}
console.log('test_human_strand_edge: ok');
