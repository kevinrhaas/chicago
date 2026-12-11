#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4018: every mesh a dressed landmark draws carries its confidence grade.
 *
 * A landmark dressed to its photograph (renderers/web/js/landmark-dress.js, T-3879) draws its
 * own meshes in place of its plain parts: stone, trim, joinery, glass, the yard's goods, and,
 * on the 1871 Union Depot, a telegraph pole and its insulators. Each one says
 * `userData.confidence: 'reconstructed'`, and the confidence view (confidence.js) can only
 * tint, dither or hide it if (a) its geometry has a `_confidence` channel and (b) its material
 * went through the view's patch. On dev e485fe1656 the pole and its insulators had no channel at
 * all three tiers and the insulators' material was never patched, so the evidence controls
 * could neither show nor hide them. #2683 fixed both; this holds the fix.
 *
 * For every dressed landmark of every scene (data/landmarks/<year>.json), at full, balanced
 * and light, built by the real buildDress with the real confidence view:
 *
 *   - every mesh's geometry has `_confidence`, one value per vertex, and every value reads
 *     (confidence.js levelOf) as the grade the mesh declares in userData.confidence;
 *   - every mesh's material went through the view's patch: its compile hook, run on a shader
 *     stub, binds the view's own uniforms and reads `_confidence` in the vertex shader;
 *   - so hiding the grade reaches every mesh: setHidden('reconstructed') flips the one
 *     uHideLevel uniform those materials share, and restoring it flips it back;
 *   - the Union Depot builds its seven meshes at each tier, the pole and insulators among them.
 *
 *   node tools/test_landmark_dress_confidence.mjs [--self-test]
 *
 * --self-test is the negative control: it rebuilds the depot, takes the channel off the pole
 * and the insulators and gives the insulators an unpatched material (dev e485fe1656's state),
 * and requires exactly those three findings at every tier, then requires a grade that reads
 * the wrong level to be caught. Exit 0 pass, 1 fail.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const { buildDress } = await import('../renderers/web/js/landmark-dress.js');
const { createConfidenceView, levelOf } = await import('../renderers/web/js/confidence.js');

const SELF_TEST = process.argv.includes('--self-test');
const TIERS = ['full', 'balanced', 'light'];
const DEPOT = 'union_depot_west_side_1871';
const DEPOT_MESHES = ['stone', 'trim', 'joinery', 'glass', 'goods', 'pole', 'insulators'];

/** Every dressed landmark of every scene file. */
function dressed() {
  const dir = new URL('data/landmarks/', here);
  const out = [];
  for (const f of readdirSync(dir).filter((x) => /^\d{4}\.json$/.test(x)).sort()) {
    const doc = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    for (const L of doc.landmarks ?? []) if (L.dress) out.push({ year: f.slice(0, 4), L });
  }
  return out;
}

/** A shader as three hands it to onBeforeCompile, cut to the anchors confidence.js edits. */
const stub = () => ({
  uniforms: {},
  vertexShader: 'void main() {\n#include <begin_vertex>\n}',
  fragmentShader: 'void main() {\n#include <clipping_planes_fragment>\n#include <color_fragment>\n#include <opaque_fragment>\n}',
});

/** The findings for one built landmark: [] when every mesh is graded and patched. */
function check(meshes, view, label) {
  const fails = [];
  for (const mesh of meshes) {
    const part = mesh.name.split(':').pop();
    const want = mesh.userData?.confidence;
    const pos = mesh.geometry.getAttribute('position');
    const ch = mesh.geometry.getAttribute('_confidence');
    if (!want) fails.push(`${label} ${part}: the mesh declares no confidence`);
    if (!ch) fails.push(`${label} ${part}: no _confidence channel (${pos.count} vertices ungraded)`);
    else if (ch.count !== pos.count || ch.itemSize !== 1) fails.push(`${label} ${part}: _confidence holds ${ch.count}x${ch.itemSize} for ${pos.count} vertices`);
    else if (want) {
      let wrong = 0;
      for (let i = 0; i < ch.count; i++) if (levelOf(ch.getX(i)) !== want) wrong++;
      if (wrong) fails.push(`${label} ${part}: ${wrong} of ${ch.count} vertices read other than ${want}`);
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const hook = m.onBeforeCompile;
      if (typeof hook !== 'function' || hook === THREE.Material.prototype.onBeforeCompile) { fails.push(`${label} ${part}: material ${m.name || '(unnamed)'} is not patched by the confidence view`); continue; }
      const s = stub(); hook.call(m, s, null);
      if (s.uniforms.uHideLevel !== view.uniforms.uHideLevel) fails.push(`${label} ${part}: material ${m.name} does not bind the view's uHideLevel`);
      if (!/_confidence/.test(s.vertexShader)) fails.push(`${label} ${part}: material ${m.name}'s vertex shader never reads _confidence`);
    }
  }
  return fails;
}

/** Hide the reconstructed grade, see it reach every material's bound uniform, restore it. */
function hideRestore(meshes, view, label) {
  const fails = [];
  const bound = meshes.flatMap((mesh) => [mesh.material].flat().map((m) => { const s = stub(); m.onBeforeCompile.call(m, s, null); return [mesh.name.split(':').pop(), s.uniforms.uHideLevel]; }));
  view.setHidden('reconstructed', true);
  for (const [part, u] of bound) if (u?.value?.z !== 1) fails.push(`${label} ${part}: hiding the reconstructed grade does not reach it`);
  view.setHidden('reconstructed', false);
  for (const [part, u] of bound) if (u?.value?.z !== 0) fails.push(`${label} ${part}: restoring the reconstructed grade does not reach it`);
  return fails;
}

const build = (L, detail, view) => buildDress(L, { base: 0, sheets: {}, detail, terrain: null, confidence: view }).meshes;

const all = dressed();
const fails = [];
const lines = [];
if (!all.some(({ L }) => L.id === DEPOT)) fails.push(`${DEPOT}: no longer a dressed landmark in data/landmarks/1871.json — this test needs re-aiming, not deleting`);
for (const { year, L } of all) {
  for (const detail of TIERS) {
    const view = createConfidenceView();
    const meshes = build(L, detail, view);
    const label = `${year} ${L.id} ${detail}`;
    fails.push(...check(meshes, view, label));
    if (!fails.length) fails.push(...hideRestore(meshes, view, label));
    const verts = meshes.reduce((s, m) => s + m.geometry.getAttribute('position').count, 0);
    lines.push(`${label}: ${meshes.length} meshes, ${verts} vertices graded`);
    if (L.id === DEPOT) {
      const parts = meshes.map((m) => m.name.split(':').pop());
      if (parts.join() !== DEPOT_MESHES.join()) fails.push(`${label}: builds ${parts.join(', ')}; expected ${DEPOT_MESHES.join(', ')}`);
    }
  }
}

if (SELF_TEST) {
  const depot = all.find(({ L }) => L.id === DEPOT)?.L;
  if (!depot) fails.push('self-test: no depot to break');
  else for (const detail of TIERS) {
    // dev e485fe1656: the pole and insulators ungraded, the insulators' material unpatched
    const view = createConfidenceView();
    const meshes = build(depot, detail, view);
    for (const m of meshes) {
      const part = m.name.split(':').pop();
      if (part === 'pole' || part === 'insulators') m.geometry.deleteAttribute('_confidence');
      if (part === 'insulators') m.material = new THREE.MeshStandardMaterial({ name: 'landmark-dress-insulators' });
    }
    const got = check(meshes, view, detail);
    const want = [/pole: no _confidence/, /insulators: no _confidence/, /insulators: material .* not patched/];
    if (got.length !== want.length || !want.every((re) => got.some((f) => re.test(f))))
      fails.push(`self-test ${detail}: the e485fe1656 state should give exactly the pole's and insulators' missing channels and the unpatched insulators; got ${got.length}: ${got.join(' | ') || 'nothing'}`);
    // and a channel present but at the wrong grade
    const view2 = createConfidenceView();
    const again = build(depot, detail, view2);
    const pole = again.find((m) => m.name.endsWith(':pole'));
    pole.geometry.getAttribute('_confidence').array.fill(0);
    const wrong = check(again, view2, detail);
    if (wrong.length !== 1 || !/pole: \d+ of \d+ vertices read other than reconstructed/.test(wrong[0]))
      fails.push(`self-test ${detail}: a pole graded attested should be the one finding; got ${wrong.join(' | ') || 'nothing'}`);
  }
}

for (const l of lines) console.log('  ' + l);
if (fails.length) {
  for (const f of fails) console.log('FAIL ' + f);
  process.exit(1);
}
console.log(`landmark dress confidence: ${all.length} dressed landmark(s) x ${TIERS.length} tiers, every mesh graded, patched, and hidden/restored by the view${SELF_TEST ? '; self-test: the e485fe1656 state and a wrong grade both caught' : ''}`);
