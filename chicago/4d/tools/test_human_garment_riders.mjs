// SPDX-License-Identifier: GPL-3.0-or-later
// People H22 (T-4308), the Mac check of 2026-12-24: at the 1812 fort the white crossbelts of the
// two soldiers nearest the camera at Full were torn into jagged edges at the shoulder, the coat
// showing through. Those two are the ones wearing live cloth (humans.js moveGarments: two figures
// within 5 m at Full). The crossbelts are a rider (human-layover.js): they stay on the skeleton,
// laid GAP_M over the coat at dress time, while the coat under them is simulated
// (human-garments.js). Where the cut left the coat free, its back bellied out through the belts.
//
// This dresses the real 1812 private with humans.js dress()'s own passes in its own order (and
// the page's lapel and sack passes after them), wears him as a real HumanActor with a live cloth
// slot, and runs his idle and a turning walk at 60 Hz, at lod0 and lod1 (the levels at the Full
// tier's near bands) and with Joseph Bowen's own build (the private in the evidence picture).
// Every coat point within UNDER_M of a strap at rest (in the bind pose) must stay within GAP_M of
// its skinned place, so it cannot rise through the strap laid GAP_M over it. Before the fix the
// coat's back under the crossing stood 3.7 mm out at idle. The coat must still move clear of the
// straps (FREE_MIN_M), so the hold is not a frozen coat.
//
// What this does not do: draw anything. Whether the belts read as whole at 1 m on the Mac is a
// look on a real build.
//
// node tools/test_human_garment_riders.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(id, context, next) {
  if (id === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (id.startsWith('three/addons/')) return { url: new URL(id.slice(6), vendor).href, shortCircuit: true };
  return next(id, context);
} });
const THREE = await import('three');
const web = new URL('renderers/web/js/', root);
const { HumanActor } = await import(new URL('humans.js', web));
const { overRank, GAP_M } = await import(new URL('human-layover.js', web));
const { garmentCut } = await import(new URL('human-garment-cuts.js', web));
const { RIDER_HOLD_M, RIDER_EASE_M } = await import(new URL('human-garments.js', web));
const { frameOf } = await import(new URL('human-frockcoat.js', web));
const { kit } = await import(new URL('human-drape.js', web));
const V = await import(new URL('human-variation.js', web));
const MW = await import(new URL('human-menswear.js', web));

// ---- the page's dress(), pass for pass (as tools/test_human_neckwear_motion.mjs reads it) ----
const humansSrc = await readFile(new URL('humans.js', web), 'utf8');
const bodyOf = (src, head) => {
  const at = src.indexOf(head);
  let depth = 0, i = src.indexOf('{', at);
  const s = i;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(s, i + 1);
};
const PASSES = [...bodyOf(humansSrc, 'async function dress(gltf').matchAll(/\b([A-Za-z0-9]+)\(gltf\.scene\b/g)].map((m) => m[1]);
const imported = new Map();
for (const m of humansSrc.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/([\w.-]+\.js)'/g))
  for (const name of m[1].split(',').map((s) => s.trim().split(/\s+as\s+/).pop())) imported.set(name, m[2]);
const PASS = {};
for (const p of PASSES) {
  assert(imported.has(p), `humans.js imports ${p}`);
  PASS[p] = (await import(new URL(imported.get(p), web)))[p];
  assert.equal(typeof PASS[p], 'function', p);
}
assert(PASSES.includes('layOverSteps'), 'dress() lays the riders over the coat');
hooks.deregister();

const ASSET = 'private_first_infantry_1812';
/** Coat points this near a strap at rest (reference metres) are under it. */
const UNDER_M = 0.008;
/** The coat must still move at least this far somewhere clear of the straps. */
const FREE_MIN_M = 0.002;

const loader = await gltfLoader();
const header = JSON.parse(await readFile(new URL('assets/humans/web/hm08_variation_kit.json', root)));
const bin = await readFile(new URL('assets/humans/web/hm08_variation_kit.bin', root));
const varKit = V.parseVariationKit(header, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const persons = JSON.parse(await readFile(new URL('assets/humans/web/hm08_variation_persons.json', root))).persons;

async function dressed(lod, person) {
  const g = await loader.parseAsync(geometryOnly(await readFile(new URL(`assets/humans/web/${ASSET}.lod${lod}.glb`, root))), '');
  for (const p of PASSES) {
    const r = p === 'tuckPitsSteps' ? PASS[p](g.scene, g.animations, THREE) : PASS[p](g.scene, { sceneId: '1812' });
    if (r && typeof r.next === 'function') for (;;) if (r.next().done) break;
  }
  MW.splitLapelSilk(g.scene);
  MW.cutSackSkirts(g.scene);
  if (person) {
    assert(persons[person], person);
    V.applyVariation(g.scene, varKit, V.personVariation({ kit: varKit, key: person, record: persons[person], assetId: ASSET, sceneYear: 1812 }));
  }
  return g;
}

function run({ lod, clip: clipName, person = null, turn = false, frames = 180 }) {
  return dressed(lod, person).then(({ scene, animations }) => {
    const label = `${ASSET} lod${lod} ${clipName}${turn ? ' turning' : ''}${person ? ' as ' + person : ''}`;
    const meshes = [];
    scene.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
    const straps = meshes.filter((m) => m.visible && overRank(m) === 5 && !garmentCut(m));
    assert(straps.some((m) => /crossbelts/.test(m.name)), label + ': crossbelts are a rider');
    const cloth = meshes.filter((m) => m.visible && garmentCut(m)?.kind === 'coat');
    assert(cloth.some((m) => /coat_body/.test(m.name)), label + ': the coat is live cloth');
    const scale = frameOf(cloth[0].skeleton).scale;
    // The straps' points in the bind pose, and each coat point's distance to the nearest.
    const v = new THREE.Vector3(), points = [];
    for (const m of straps) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix).toArray(points, points.length);
    }
    const P = Float64Array.from(points), near = kit.pointGrid(P, 0.02);
    const pieces = cloth.map((mesh) => {
      const g = mesh.geometry, pos = g.attributes.position, gap = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix);
        const j = 3 * near(v.x, v.y, v.z, 4);
        gap[i] = j < 0 ? Infinity : Math.hypot(P[j] - v.x, P[j + 1] - v.y, P[j + 2] - v.z) / scale;
      }
      return { mesh, g, gap };
    });
    const under = pieces.reduce((n, p) => n + p.gap.filter((d) => d < UNDER_M).length, 0);
    assert(under > 20, label + ': coat points under the straps (' + under + ')');

    const actor = Object.assign(Object.create(HumanActor.prototype), {
      personId: 'resident:' + (person ?? 'private'), body: { scene }, root: new THREE.Group(), tier: 'full', garmentPool: new Set(),
    });
    actor.root.add(scene);
    actor.root.position.set(1145.88, 2, 214.33);
    actor.root.updateMatrixWorld(true);
    const mixer = new THREE.AnimationMixer(scene);
    const clip = animations.find((c) => c.name === clipName);
    assert(clip, label + ': clip');
    mixer.clipAction(clip).play();
    const frame = (dt) => actor.moveGarments(dt, 2);   // within 5 m at Full: a live cloth slot
    frame(0);
    for (let i = 0; i < 4000 && !actor.garments?.ready; i++) frame(0);
    assert(actor.garments?.ready, label + ': live cloth ready');

    const a = new THREE.Vector3(), b = new THREE.Vector3();
    let worst = 0, worstAt = null, ring = 0, free = 0;
    for (let f = 1; f <= frames; f++) {
      if (turn) actor.root.rotation.y = Math.sin(f * 0.03);
      if (clipName === 'walk') actor.root.position.x += 0.022;
      actor.root.updateMatrixWorld(true);
      mixer.update(1 / 60);
      frame(1 / 60);
      if (f % 30) continue;
      for (const { mesh, g, gap } of pieces) {
        const live = mesh.geometry;
        if (live === g) continue;
        const base = g.attributes.position, now = live.attributes.position;
        for (let i = 0; i < base.count; i++) {
          // The same point skinned as drawn and as the skeleton alone would carry it.
          mesh.applyBoneTransform(i, a.fromBufferAttribute(base, i));
          mesh.applyBoneTransform(i, b.fromBufferAttribute(now, i));
          const d = a.distanceTo(b) / scale;
          if (gap[i] < UNDER_M) { if (d > worst) { worst = d; worstAt = [mesh.name, i, f]; } }
          else if (gap[i] < RIDER_HOLD_M + RIDER_EASE_M) ring = Math.max(ring, d);
          else free = Math.max(free, d);
        }
      }
    }
    actor.releaseGarments();
    const mm = (x) => (x * 1000).toFixed(1);
    console.log(`  ${label}: under the straps ${under} coat points, furthest ${mm(worst)} mm from their skinned place (bound ${mm(GAP_M)}); ${mm(ring)} mm where the hold eases; ${mm(free)} mm clear of the straps`);
    assert(worst <= GAP_M, `${label}: coat under a strap moved ${mm(worst)} mm (${worstAt?.join(' ')}), more than the strap's ${mm(GAP_M)} mm gap: it comes through the strap`);
    assert(free >= FREE_MIN_M, `${label}: coat clear of the straps moved only ${mm(free)} mm: the cloth is frozen`);
  });
}

for (const c of [
  { lod: 0, clip: 'idle' },
  { lod: 0, clip: 'walk', turn: true },
  { lod: 1, clip: 'idle' },
  { lod: 0, clip: 'idle', person: 'bowen_joseph' },
]) await run(c);
console.log('PASS the 1812 private\'s live coat stays under his crossbelts at lod0 and lod1, idle and a turning walk, and as Joseph Bowen');
