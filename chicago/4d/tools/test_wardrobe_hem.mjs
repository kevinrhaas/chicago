// SPDX-License-Identifier: GPL-3.0-or-later
// Dress inspection on the portable bodies. Run with node tools/test_wardrobe_hem.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const base = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url);
registerHooks({ resolve(name, ctx, next) {
  if (name === 'three') return { url: new URL('three.module.js', base).href, shortCircuit: true };
  if (name.startsWith('three/addons/')) return { url: new URL(name.slice(6), base).href, shortCircuit: true };
  return next(name, ctx);
} });
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { hemSkirts } = await import('../renderers/web/js/human-hem.js');
const { cullHidden, kit } = await import('../renderers/web/js/human-drape.js');
const { fairOuter } = await import('../renderers/web/js/human-fair.js');
const { frameOf } = await import('../renderers/web/js/human-frockcoat.js');
const { layOver } = await import('../renderers/web/js/human-layover.js');
const { fitPrints, dressFinery } = await import('../renderers/web/js/human-finery.js');
const { clothHuman } = await import('../renderers/web/js/fabric.js');
const { createHumanSkirt } = await import('../renderers/web/js/human-skirt.js');
globalThis.self ??= globalThis;
await MeshoptDecoder.ready;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register((parser) => {
  const get = parser.getDependency.bind(parser);
  parser.getDependency = (type, index) => type === 'texture' ? Promise.resolve(new THREE.Texture()) : get(type, index);
  return { name: 'blank_pictures' };
});
async function load(asset, lod = 1) {
  const bytes = await readFile(new URL(`../assets/humans/web/${asset}.lod${lod}.glb`, import.meta.url));
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  gltf.scene.updateMatrixWorld(true);
  const part = name => gltf.scene.getObjectByName(`${asset}_${name}_lod${lod}`);
  return { ...gltf, part };
}

// T-4545. The same waistband is worn above the bell, walking and shortened
// day skirts. Probe all the way around at both portrait and street detail.
for (const [year, lod] of [[1893, 0], [1904, 1], [1933, 1]]) {
  const { scene, part } = await load('nelson_christine_1904_errand', lod);
  hemSkirts(scene, { sceneId: year });
  fairOuter(scene);
  layOver(scene);
  const skirt = kit.weldMeshes([part('walking_skirt')]), belt = part('errand_belt');
  const cast = kit.triangleGrid(skirt.P, skirt.tris, .03);
  const { O, U, scale } = frameOf(belt.skeleton);
  const p = new THREE.Vector3(), radial = new THREE.Vector3();
  const P = kit.bindPositions(belt);
  let count = 0;
  for (let i = 0; i < P.length; i += 3) {
    p.fromArray(P, i).sub(O);
    const y = p.dot(U);
    if (y > .17 * scale) continue;
    assert(y < .15 * scale, 'belt overlaps the top of the skirt');
    radial.copy(p).addScaledVector(U, -y).normalize();
    p.add(O);
    const gap = cast(p.x, p.y, p.z, -radial.x, -radial.y, -radial.z, .016 * scale);
    assert(Number.isFinite(gap), year + ' lower rim lies just outside the skirt');
    count++;
  }
  assert(count > 40, 'sampled the lower rim');
}

for (const lod of [0, 1]) {
  const { scene, part } = await load('glessner_frances_m_1904', lod);
  const skin = part('body_0'), skirt = part('gored_skirt');
  // T-4390: from the body as it was drawn, for the hem's own cut of the hidden leg as well.
  const before = skin.geometry.index.array;
  hemSkirts(scene, { sceneId: '1933' });
  const P = kit.bindPositions(skin), S = kit.bindPositions(skirt);
  let hem = Infinity;
  for (const i of skirt.geometry.index.array) hem = Math.min(hem, S[i * 3 + 1]);
  cullHidden(scene);
  // Every vertex across the exposed band must still be drawn, including the
  // skin just inside the opening. The covered thigh must still be trimmed.
  const kept = new Set(skin.geometry.index.array);
  const calves = new Set();
  for (const i of before) if (P[i * 3 + 1] < hem + 0.015 && P[i * 3 + 1] > hem - 0.10) {
    calves.add(Math.sign(P[i * 3]));
    assert(kept.has(i), 'no breaks in the exposed calf');
  }
  assert.equal(calves.size, 2);
  assert(before.some(i => P[i * 3 + 1] < -0.29 && P[i * 3 + 1] > -0.41 && !kept.has(i)), 'hidden thigh trimmed');
}

// T-4390: no leg skin is left well up inside any 1933 skirt, whatever pose folds the cloth at the hip
// (a visitor seated on Time-Fortune's terrace showed a thigh); hands hanging beside it stay whole.
for (const [asset, piece] of [['nelson_christine_1904_errand', 'walking_skirt'], ['ryan_kate_1904_cook', 'cook_skirt'], ['reynolds_mary_1904_maid', 'maid_skirt'], ['teen_girl_1904', 'child_frock_skirt']])
  for (const lod of [0, 1, 2, 3]) {   // the farther levels' few long triangles run past the line
    const { scene, part } = await load(asset, lod);
    const skin = part('body_0'), skirt = part(piece);
    const bones = skin.skeleton.bones.map((b) => b.name), si = skin.geometry.attributes.skinIndex, sw = skin.geometry.attributes.skinWeight;
    const main = (i) => { let k = 0; for (let q = 1; q < 4; q++) if (sw.getComponent(i, q) > sw.getComponent(i, k)) k = q; return bones[si.getComponent(i, k)]; };
    const was = new Set(skin.geometry.index.array);
    hemSkirts(scene, { sceneId: '1933' });
    const now = new Set(skin.geometry.index.array), { O, U, scale } = frameOf(skin.skeleton), P = kit.bindPositions(skin), S = kit.bindPositions(skirt), p = new THREE.Vector3();
    const up = (A, i) => p.fromArray(A, i * 3).sub(O).dot(U);
    let hem = Infinity;
    for (const i of skirt.geometry.index.array) hem = Math.min(hem, up(S, i));
    let hidden = 0;
    for (const i of was) {
      const y = up(P, i), bone = main(i);
      if (/^(hand|lowerarm|index|thumb|middle|ring|pinky)/.test(bone)) assert(now.has(i), `${asset} lod${lod}: a hand is whole`);
      if (/^(thigh|calf)/.test(bone) && y < hem + .1 * scale) assert(now.has(i), `${asset} lod${lod}: the leg below the hem is whole`);
      if (/^thigh/.test(bone) && y < 0 && y > hem + .24 * scale) { hidden++; if (lod < 2) assert(!now.has(i), `${asset} lod${lod}: thigh left inside the skirt`); }
    }
    assert(hidden > 3 || !lod, `${asset} lod${lod}: a thigh to hide`);
  }

for (const [asset, key] of [['glessner_frances_m_1904', 'gored_skirt'], ['nelson_christine_1904_errand', 'walking_skirt']]) {
  const { scene, part } = await load(asset);
  const skirt = part(key);
  hemSkirts(scene, { sceneId: '1933' });
  dressFinery(scene, { [key]: { pattern: { kind: 'dot', rgb: [1, 1, 1], repeat_m: 0.02 } } });
  clothHuman(scene);
  fitPrints(scene);
  const mat = skirt.material, hook = mat.onBeforeCompile;
  fitPrints(scene);
  assert.equal(mat.onBeforeCompile, hook);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  mat.onBeforeCompile(shader, null);
  const axis = shader.uniforms.chiPrintWrap.value;
  assert(Math.abs(2 * Math.PI * axis.z - Math.round(2 * Math.PI * axis.z)) < 1e-6, 'pattern closes around the back');
  assert(Math.abs(axis.x - skirt.geometry.boundingBox.getCenter(new THREE.Vector3()).x) < 1e-5, 'print centred on the skirt');
  assert(shader.fragmentShader.includes('atan( axis.x, axis.y ) * chiPrintWrap.z'));
  assert(shader.fragmentShader.includes('vec2( stretch, 1.0 )'));
}

for (const [asset, kind] of [['reynolds_mary_1904_maid', 'maid'], ['ryan_kate_1904_cook', 'cook']]) {
  const { scene, animations, part } = await load(asset);
  hemSkirts(scene, { sceneId: '1933' });
  const under = part(kind + '_skirt'), over = part(kind + '_apron_skirt');
  const initial = kit.bindPositions(over);
  layOver(scene);
  const adjusted = kit.bindPositions(over);
  let checked = 0;
  for (let i = 0; i < initial.length; i += 3) {
    if (Math.abs(initial[i]) < 0.12 && Math.abs(initial[i + 1] + 0.14) < 0.13) {
      assert(adjusted[i + 2] > initial[i + 2] + 0.005, 'clearance over the upper hip');
      checked++;
    }
  }
  assert(checked > 0);
  const mixer = new THREE.AnimationMixer(scene);
  const cloth = createHumanSkirt({ scene });
  const cast = (mesh) => {
    const p = mesh.geometry.attributes.position, v = new THREE.Vector3(), P = new Float64Array(3 * p.count);
    for (let i = 0; i < p.count; i++) {
      mesh.applyBoneTransform(i, v.fromBufferAttribute(p, i));
      v.applyMatrix4(mesh.matrixWorld).toArray(P, 3 * i);
    }
    return kit.triangleGrid(P, mesh.geometry.index.array, 0.03);
  };
  for (const name of ['walk', 'idle']) {
    const clip = animations.find(c => c.name === name);
    assert(clip, `${asset} has a ${name} animation`);
    mixer.stopAllAction();
    mixer.clipAction(clip).play();
    for (const phase of [0, 0.25, 0.5, 0.75]) {
      mixer.setTime(clip.duration * phase);
      scene.updateMatrixWorld(true);
      cloth.apply(0.1, { state: clip.name === 'idle' ? 'standing' : 'walking', root: scene });
      scene.updateMatrixWorld(true);
      const front = cast(over), behind = cast(under);
      for (let i = -5; i <= 5; i++) for (let j = 0; j < 8; j++) {
        const ray = [0.02 * i, 0.60 + j * 0.03, 0.65, 0, 0, -1, 1];
        assert(front(...ray) < behind(...ray), `${asset} ${clip.name} ${phase} apron remains outside the skirt`);
      }
    }
  }
  cloth.dispose();
}
for (const [asset, key] of [['reynolds_mary_1904_maid', 'maid_skirt'], ['williamson_mattie_1904_cook_study', 'gathered_ankle_skirt']]) {
  for (const lod of [1, 2]) {
    const { scene, part } = await load(asset, lod);
    hemSkirts(scene, { sceneId: '1904' });
    layOver(scene);
    const back = mesh => {
      const P = kit.bindPositions(mesh), heights = [];
      for (const i of mesh.geometry.index.array) if (P[i * 3 + 2] < 0) heights.push(P[i * 3 + 1]);
      return heights;
    };
    assert(Math.min(...back(part('apron_straps'))) < Math.max(...back(part(key))), 'straps reach the back waist');
  }
}
// T-4390: bent to a low table, a waiter showed the skin of his hips through his trousers. No skin is left
// under them from the seat to over the knee in a scene of 1933, while 1904 keeps the body as it was.
for (const asset of ['glessner_john_j_1904', 'anonymous_working_driver_1904']) for (const lod of [0, 1, 2, 3]) {
  const left = {};
  for (const year of [1904, 1933]) {
    const { scene, part } = await load(asset, lod), skin = part('body_0');
    hemSkirts(scene, { sceneId: year });
    const { O, U, scale, knee } = frameOf(skin.skeleton), g = skin.geometry, p = new THREE.Vector3();
    left[year] = 0;
    for (let t = 0; t < g.index.count; t += 3) {
      const inside = [0, 1, 2].every((k) => {
        const i = g.index.getX(t + k), y = p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(skin.bindMatrix).sub(O).dot(U);
        const bone = skin.skeleton.bones[g.attributes.skinIndex.getX(i)].name;
        return y < 0 && y > knee + .2 * scale && /^(pelvis|thigh)/.test(bone) && g.attributes.skinWeight.getX(i) > .7;
      });
      if (inside) left[year]++;
    }
  }
  assert(left[1904] > 20 && left[1933] === 0, `${asset} lod${lod}: hip skin under trousers ${JSON.stringify(left)}`);
}
console.log('Wardrobe OK: calf coverage, print projection, straps and apron clearance during idle and walk.');
