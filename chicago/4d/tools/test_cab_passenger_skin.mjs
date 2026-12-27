#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4311 round 11 (People H26). Kevin's MacBook (Metal, dev def443d47, 2026-12-27) found Mr.
 * Glessner in the brougham with no skin: his skin program failed to compile, "'_confidence' :
 * redefinition", "'vConfidence' : redefinition". Here, in Node, the shader source three would
 * compile for him is built the way the app builds it, and each confidence declaration counted:
 *
 *   - his figure as dressSkin leaves it: the skin and, beside it, his drawn teeth, a second
 *     skinned mesh in the SAME skin material (human-skin.js drawnTeethMesh), hidden until he
 *     speaks;
 *   - pressOnCushion (cab-passenger.js) as driven-assembly-loader.js calls it, then the
 *     assembly's own pass (town-transport.js createDrivenAssembly), which confidence-patches the
 *     material of every mesh under the coach, the teeth's shared one included;
 *   - and the same with the material already patched before he sat down.
 *
 * Then each material's onBeforeCompile is run on three's own physical shader source, and the
 * declarations of `_confidence` and `vConfidence` counted in the vertex and fragment source: once
 * each, or the GPU refuses the program. The program keys are checked too: two materials whose
 * hooks write different source must never share a key (three would hand one the other's program).
 *
 * Node evidence only: shader source text, no GPU compile, no device, no picture.
 */
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createConfidenceView, programKeyOf } = await import('../renderers/web/js/confidence.js');
const { pressOnCushion } = await import('../renderers/web/js/cab-passenger.js');

let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) failures++; };
const count = (s, re) => (s.match(re) ?? []).length;
const DECL = {
  vertexAttr: /attribute\s+float\s+_confidence\s*;/g,
  vertexVary: /varying\s+float\s+vConfidence\s*;/g,
  fragVary: /varying\s+float\s+vConfidence\s*;/g,
};

/** The source three would compile for `material`: its hooks run over the physical shader. */
function source(material) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader, defines: {} };
  material.onBeforeCompile(shader, null);
  return { v: shader.vertexShader, f: shader.fragmentShader, key: programKeyOf(material) };
}
function decls(material) {
  const s = source(material);
  return { attr: count(s.v, DECL.vertexAttr), vary: count(s.v, DECL.vertexVary), fvary: count(s.f, DECL.fragVary), cushion: count(s.v, /uniform\s+mat4\s+cushionIn\s*;/g), s };
}

/** A figure as dressSkin leaves it: a skinned skin with a skin hook of its own, and drawn teeth in the same material. */
function figure() {
  const skin = new THREE.MeshStandardMaterial({ name: 'skin' });
  // The skin's own chain (human-skin.js chain): prior first, then its own; its key a snapshot.
  skin.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n// skin-light'); };
  skin.customProgramCacheKey = () => '|skin-test';
  const bones = [new THREE.Bone()], skeleton = new THREE.Skeleton(bones);
  const geo = () => { const g = new THREE.BoxGeometry(0.1, 0.1, 0.1); const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).fill(0.25), 4)); return g; };
  const body = new THREE.SkinnedMesh(geo(), skin); body.add(bones[0]); body.bind(skeleton);
  const teeth = new THREE.SkinnedMesh(geo(), skin); teeth.name = 'teeth'; teeth.userData.chiTeeth = true; teeth.visible = false; teeth.bind(skeleton);
  const scene = new THREE.Group(); scene.add(body, teeth);
  return { scene, body, teeth, skin, meshes: [body] /* HumanActor body.meshes: collected before the teeth are drawn */ };
}
const cushion = { top_m: 0.5, depth_m: 0.2, x_m: [-0.4, 0.4], z_m: [-0.3, 0.3] };

/** The assembly's pass: every mesh under the coach, its material confidence-patched in place. */
function assemble(view, scene) {
  scene.traverse((node) => {
    if (!node.isMesh || node.material?.visible === false) return;
    for (const m of [].concat(node.material)) view.patch(m);
  });
}

const cases = [
  ['patched by the assembly after he sits', false],
  ['patched before he sits (an earlier view of him)', true],
];
const stats = [];
for (const [label, before] of cases) {
  const view = createConfidenceView();
  const f = figure();
  if (before) view.patch(f.skin);
  const coach = new THREE.Group(); coach.add(f.scene); coach.updateMatrixWorld(true);
  const press = pressOnCushion({ meshes: f.meshes, frame: () => coach, cushion, root: f.scene });
  ok(!!press, `${label}: the cushion press is made`);
  assemble(view, coach);
  const body = decls(f.body.material), teeth = decls(f.teeth.material);
  stats.push({ label, body: { attr: body.attr, vary: body.vary, fvary: body.fvary }, teeth: { attr: teeth.attr, vary: teeth.vary, fvary: teeth.fvary } });
  ok(body.attr === 1 && body.vary === 1, `${label}: his skin's vertex source declares _confidence ${body.attr}x and vConfidence ${body.vary}x (want 1, 1)`);
  ok(body.fvary === 1, `${label}: his skin's fragment source declares vConfidence ${body.fvary}x (want 1)`);
  ok(body.cushion === 1, `${label}: his skin is still pressed onto the cushion (cushion uniforms ${body.cushion}x)`);
  ok(teeth.attr === 1 && teeth.vary === 1 && teeth.fvary === 1, `${label}: his teeth declare _confidence ${teeth.attr}x, vConfidence ${teeth.vary}x / ${teeth.fvary}x (want 1)`);
  ok(f.teeth.material === f.body.material, `${label}: his teeth wear the same pressed copy as his skin`);
  // Keys: no two different sources under one key.
  const plain = view.patch(new THREE.MeshStandardMaterial({ name: 'skin' }));
  const sources = [body.s, teeth.s, source(plain)];
  const byKey = new Map();
  let clash = 0;
  for (const s of sources) { const was = byKey.get(s.key); if (was && (was.v !== s.v || was.f !== s.f)) clash++; byKey.set(s.key, s); }
  ok(clash === 0, `${label}: no program key is shared by two different sources (${clash} clashes)`);
  press.dispose();
  ok(f.body.material === f.skin && f.teeth.material === f.skin, `${label}: dispose puts his own skin material back on skin and teeth`);
}

// The patch itself, on any material: chained over a copy that already carries it, it adds nothing.
{
  const view = createConfidenceView();
  const m = view.patch(new THREE.MeshStandardMaterial());
  const c = m.clone(); const inner = m.onBeforeCompile;
  c.onBeforeCompile = (shader, r) => inner.call(c, shader, r);
  view.patch(c);
  const d = decls(c);
  ok(d.attr === 1 && d.vary === 1 && d.fvary === 1, `any material: a copy chained over a patched hook and patched again declares each once (${d.attr}, ${d.vary}, ${d.fvary})`);
  // The hair caps', close-up's and program warm-up's copies take the hook itself (human-hair.js,
  // human-closeup.js, program-warm.js): patched again, still once.
  const h = m.clone(); h.onBeforeCompile = m.onBeforeCompile; h.customProgramCacheKey = m.customProgramCacheKey;
  view.patch(h);
  const hd = decls(h);
  ok(hd.attr === 1 && hd.vary === 1 && hd.fvary === 1, `any material: a copy that took a patched hook, patched again, declares each once (${hd.attr}, ${hd.vary}, ${hd.fvary})`);
  // cloneChained reads the hook once: what is put on the original after it is copied stays off the copy.
  const { cloneChained } = await import('../renderers/web/js/confidence.js');
  const o = new THREE.MeshStandardMaterial(); const copy = cloneChained(o, () => {}, 'test');
  const before = source(copy);
  view.patch(o);
  const after = source(copy);
  ok(before.v === after.v && before.key === after.key, 'cloneChained: patching the original after it is copied changes neither the copy\'s source nor its key');
  const twice = view.patch(view.patch(new THREE.MeshStandardMaterial()));
  const t = decls(twice);
  ok(t.attr === 1 && t.vary === 1 && t.fvary === 1, 'any material: patching the same material twice declares each once');
}

console.log(JSON.stringify({ stats }));
if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log('cab passenger skin: every confidence declaration once');
