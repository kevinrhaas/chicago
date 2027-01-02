// SPDX-License-Identifier: GPL-3.0-or-later
// T-4542. The four working waistcoats, dressed as the page dresses them, on
// their own standing and walking skeletons. A real one is one cloth from the
// chest over the shoulder to the back. It ends at the joint of the arm, and
// its armhole is a smooth oval. Everything here is measured on the finished
// mesh, so another way of making it can be held to the same test.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(s, c, next) {
  if (s === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: new URL(s.slice(6), vendor).href, shortCircuit: true };
  return next(s, c);
} });
const THREE = await import('three');
const drape = await import('../renderers/web/js/human-drape.js');
const trim = await import('../renderers/web/js/human-trim.js');
const { dressCollars } = await import('../renderers/web/js/human-collar.js');
const { layOverSteps } = await import('../renderers/web/js/human-layover.js');
const { tuckPitsSteps } = await import('../renderers/web/js/human-pits.js');
hooks.deregister();
const loader = await gltfLoader();
const { triangleGrid, graphNormals } = drape.kit;
const V3 = THREE.Vector3;

// How far the cloth may stand out past the joint, the sharpest turn of an
// armhole's edge over 5 cm, and how far the linen may show through: metres
// and degrees, by level. The far levels have few points to turn on.
const PAST = [0.016, 0.016, 0.02, 0.026], TURN = [50, 50, 65, 80], POKE = [0.0015, 0.002, 0.004, 0.006];
// How much of the shirt seen in an armhole may be creased, in hundredths, from in front and from behind, at the
// three levels seen near enough. With the tucked shirt it was 2.8 to 6.0 from in front (one man's level 2: 2.4).
const CREASED = { front: [3.6, 2.3, 2.5], behind: [1.2, 1.8, 0.8] };

/** The points welded by place, and each triangle that still has three corners. */
function weld(P, index) {
  const ids = new Map(), of = [], at = [];
  for (let i = 0; i < P.length / 3; i++) {
    const key = [0, 1, 2].map(k => Math.round(P[i * 3 + k] * 2e5)).join();
    if (!ids.has(key)) { ids.set(key, at.length); at.push(i); }
    of.push(ids.get(key));
  }
  const tris = [];
  for (let t = 0; t < index.length; t += 3) {
    const q = [of[index[t]], of[index[t + 1]], of[index[t + 2]]];
    if (q[0] !== q[1] && q[1] !== q[2] && q[2] !== q[0]) tris.push(q);
  }
  return { at, tris };
}

/** The separate pieces of a welded mesh, largest first, as lists of triangles. */
function pieces({ at, tris }) {
  const up = at.map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (const [a, b, c] of tris) { up[top(a)] = top(b); up[top(b)] = top(c); }
  const out = new Map();
  for (const t of tris) { const k = top(t[0]); if (!out.has(k)) out.set(k, []); out.get(k).push(t); }
  return [...out.values()].sort((a, b) => b.length - a.length);
}

/** The open edges of a piece as closed lines of points. */
function outlines(tris) {
  const edges = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const a = t[k], b = t[(k + 1) % 3], key = a < b ? a + ',' + b : b + ',' + a;
    edges.set(key, edges.has(key) ? null : [a, b]);
  }
  const next = new Map();
  for (const e of edges.values()) if (e) { if (!next.has(e[0])) next.set(e[0], []); next.get(e[0]).push(e[1]); }
  const loops = [];
  for (const start of next.keys()) {
    const loop = [];
    for (let i = start; next.get(i)?.length; ) { loop.push(i); i = next.get(i).pop(); }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}

/** The sharpest turn of a closed line, in degrees, read over chords of `step`. */
function sharpest(points, step) {
  const line = [], n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n], parts = Math.max(1, Math.ceil(a.distanceTo(b) / 0.002));
    for (let k = 0; k < parts; k++) line.push(a.clone().lerp(b, k / parts));
  }
  let worst = 0;
  const reach = Math.round(step / 0.002), a = new V3(), b = new V3();
  for (let i = 0; i < line.length; i++) {
    a.subVectors(line[i], line.at(i - reach)); b.subVectors(line[(i + reach) % line.length], line[i]);
    worst = Math.max(worst, a.angleTo(b));
  }
  return worst * 180 / Math.PI;
}

/** The distance along a ray to the first triangle, asked of every one of them. */
function firstHit(P, index, o, d) {
  const ray = new THREE.Ray(o, d), q = [new V3(), new V3(), new V3()], at = new V3();
  let best = Infinity;
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) q[k].fromArray(P, index[t + k] * 3);
    if (ray.intersectTriangle(...q, false, at)) best = Math.min(best, at.distanceTo(o));
  }
  return best;
}

function place(mesh, posed) {
  const p = mesh.geometry.attributes.position, out = new Float64Array(p.count * 3), v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (posed) mesh.applyBoneTransform(i, v).applyMatrix4(mesh.matrixWorld); else v.applyMatrix4(mesh.bindMatrix);
    v.toArray(out, i * 3);
  }
  return out;
}

/** How much of the shirt seen in an armhole is creased, in hundredths: the armhole looked into from 45
 * degrees in front of the side (`front` 1) or behind it (-1), on a 4 mm grid. A place is creased where the
 * cloth beside it, no deeper by 12 mm (that is the arm before the chest), is turned 50 degrees from it. */
function creased(P, vest, L, shirt, joint, side, front) {
  const idx = shirt.geometry.index.array, near = [], a = new V3(), b = new V3(), c = new V3(), at = new V3();
  for (let t = 0; t < idx.length; t += 3) if (a.fromArray(L, idx[t] * 3).distanceTo(joint) < 0.3) near.push([0, 1, 2].map(k => new V3().fromArray(L, idx[t + k] * 3)));
  const cloth = triangleGrid(P, Int32Array.from(vest.geometry.index.array), 0.03);
  const d = new V3(-side, 0, -front).normalize(), across = new V3(-side, 0, front).normalize(), ray = new THREE.Ray();
  const grid = new Map();
  for (let i = 0; i <= 30; i++) for (let j = -30; j <= 2; j++) {
    const o = joint.clone().addScaledVector(d, -0.3).addScaledVector(across, 0.004 * i); o.y += 0.004 * j;
    ray.set(o, d);
    let deep = Infinity, face = null;
    for (const q of near) if (ray.intersectTriangle(...q, false, at) && at.distanceTo(o) < deep) { deep = at.distanceTo(o); face = q; }
    if (face && deep < cloth(...o, ...d, 0.5)) grid.set(i + ',' + j, { i, j, deep, n: new V3().crossVectors(b.subVectors(face[1], face[0]), c.subVectors(face[2], face[0])).normalize() });
  }
  let n = 0;
  for (const { i, j, deep, n: here } of grid.values()) {
    if ([[i + 1, j], [i, j + 1]].some(([x, y]) => { const g = grid.get(x + ',' + y); return g && Math.abs(g.deep - deep) < 0.012 && g.n.dot(here) < 0.64; })) n++;
  }
  return 100 * n / Math.max(1, grid.size);
}

const faults = [];
const check = (ok, text) => { if (!ok) faults.push(text); };
for (const id of ['settler_1812', 'mahoney_patrick_1835', 'bardwell_otis_1835', 'anonymous_working_driver_1904']) {
  for (let lod = 0; lod < 4; lod++) {
    const name = id + '.lod' + lod;
    const bytes = await readFile(new URL('assets/humans/web/' + name + '.glb', root));
    const { scene, animations } = await loader.parseAsync(geometryOnly(bytes), '');
    let vest, shirt, braces, scarf;
    scene.traverse(m => {
      if (/_waistcoat_/.test(m.name)) vest = m;
      if (/_shirt_(0|full_sleeves)_lod/.test(m.name)) shirt = m;
      if (/_braces_lod/.test(m.name)) braces = m;
      if (/_neckerchief_/.test(m.name)) scarf = m;
    });
    drape.drapeGarments(scene);
    dressCollars(scene);
    const linen = shirt.geometry;
    const report = trim.refineTrims(scene);
    const closed = /_waistcoat_0_lod/.test(vest.name);
    const buttons = report.buttoned?.find(b => b.mesh === vest.name);
    check((buttons?.buttons ?? 0) === (closed && lod < 2 ? 5 : 0), name + ' cloth buttons');
    assert.equal(shirt.geometry, linen, name + ' the shirt is left as it was');
    if (trim.cutWaistcoat) {
      assert.equal(trim.cutWaistcoat(vest, shirt), null, 'already cut');
      assert.equal(trim.cutWaistcoat(shirt, shirt), null, 'leave shirt alone');
    }
    drape.settleOnBody(scene);
    drape.runSteps(layOverSteps(scene));
    drape.runSteps(tuckPitsSteps(scene, animations, THREE));
    // A check on the shirt runs down the arm from under the waistcoat's edge (fabric.js armOf).
    check(shirt.userData.sleeveFrom > 0.4 && shirt.userData.sleeveFrom < 0.65, name + ' a pattern turns into the sleeve outside the armhole');
    check(!shirt.morphTargetDictionary, name + ' the shirt goes back to its first shape as the hands go behind the back');
    drape.bindLayers(scene);
    drape.cullHidden(scene);

    const { skinWeight, position } = vest.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const w = new THREE.Vector4().fromBufferAttribute(skinWeight, i);
      assert(Math.abs(w.x + w.y + w.z + w.w - 1) < 1e-2, name + ' skin weights');
    }

    // One cloth, besides the buttons: no second layer, no break at the shoulder.
    const rest = place(vest, false), W = weld(rest, vest.geometry.index.array), parts = pieces(W);
    const cloth = parts.slice(0, parts.length - (buttons?.buttons ?? 0));
    check(cloth.length === 1, `${name} the waistcoat is ${cloth.length} pieces of cloth`);
    const at = (i) => new V3().fromArray(rest, W.at[i] * 3);
    // Its edges: the armholes, and the rest in one line (or, buttoned, the hem and the neck).
    const loops = outlines(parts[0]).map(l => l.map(at));
    check(loops.length === (closed ? 4 : 3), `${name} ${loops.length} open edges`);
    const mean = (l) => l.reduce((a, p) => a + p.x, 0) / l.length;
    for (const side of [-1, 1]) {
      const hole = loops.sort((a, b) => side * (mean(b) - mean(a)))[0];
      const turn = sharpest(hole, 0.025);
      check(turn < TURN[lod], `${name} an armhole's edge turns ${turn.toFixed(0)} degrees`);
    }

    // Standing and walking.
    const bones = Object.fromEntries(vest.skeleton.bones.map(b => [b.name, b]));
    const mixer = new THREE.AnimationMixer(scene);
    const S = new V3(), R = new V3(), out = new V3(), p = new V3();
    for (const [clip, phases] of [['idle', [0.2]], ['walk', [0, 0.25, 0.5, 0.75]]]) {
      const motion = animations.find(a => a.name === clip);
      mixer.stopAllAction(); mixer.clipAction(motion).play();
      for (const phase of phases) {
        mixer.setTime(motion.duration * phase);
        scene.updateMatrixWorld(true);
        const P = place(vest, true), L = place(shirt, true);
        let past = 0;
        for (const side of ['l', 'r']) {
          S.setFromMatrixPosition(bones['upperarm_' + side].matrixWorld);
          R.setFromMatrixPosition(bones['upperarm_' + (side === 'l' ? 'r' : 'l')].matrixWorld);
          out.subVectors(S, R).normalize();
          for (let i = 0; i < P.length; i += 3) {
            p.fromArray(P, i).sub(S);
            if (p.y > -0.10) past = Math.max(past, p.dot(out));
          }
        }
        check(past < PAST[lod], `${name} ${clip} ${phase}: the cloth stands ${(past * 1000).toFixed(0)} mm past the joint`);
        // The linen, and the braces on it, stay under the cloth over the shoulders and the back.
        const grid = triangleGrid(P, Int32Array.from(vest.geometry.index.array), 0.03);
        for (const mesh of [shirt, braces]) {
          if (!mesh) continue;
          const Q = mesh === shirt ? L : place(mesh, true), B = place(mesh, false), idx = mesh.geometry.index.array;
          const N = graphNormals(Q, idx, Q.length / 3), used = new Set(idx);
          const joint = new V3().setFromMatrixPosition(mesh.skeleton.boneInverses[mesh.skeleton.bones.findIndex(b => b.name === 'upperarm_l')].clone().invert());
          let worst = 0;
          for (const i of used) {
            if (B[i * 3 + 1] < joint.y - 0.05 || Math.abs(B[i * 3]) > 0.6 * joint.x) continue;
            const h = grid(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2], -N[i * 3], -N[i * 3 + 1], -N[i * 3 + 2], 0.008);
            if (h < 0.008) worst = Math.max(worst, h);
          }
          check(worst < POKE[lod], `${name} ${clip} ${phase}: ${mesh === shirt ? 'linen' : 'braces'} ${(worst * 1000).toFixed(1)} mm through the cloth`);
        }
        // In the armhole the shirt is smooth: no crumpled pocket of it in front of the arm or behind it.
        if (lod < 3 && phase <= 0.2) for (const [side, out] of [['l', 1], ['r', -1]]) for (const view of ['front', 'behind']) {
          S.setFromMatrixPosition(bones['upperarm_' + side].matrixWorld);
          const much = creased(P, vest, L, shirt, S, out, view === 'front' ? 1 : -1);
          check(much < CREASED[view][lod], `${name} ${clip} ${phase}: ${much.toFixed(1)} % of the shirt in the armhole is creased (${side}, ${view})`);
        }
        // Over the shoulder the waistcoat is what is seen, from the chest to the back.
        if (clip === 'idle') {
          const neck = new V3().setFromMatrixPosition(bones.neck_01.matrixWorld), d = new V3();
          let bare = 0, seen = 0;
          for (const side of ['l', 'r']) {
            S.setFromMatrixPosition(bones['upperarm_' + side].matrixWorld);
            for (const t of [0.62, 0.69, 0.76]) for (let a = 60; a <= 150; a += 5) {
              const o = new V3(neck.x + t * (S.x - neck.x), S.y - 0.03, S.z - 0.01);
              d.set(0, Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180));
              o.addScaledVector(d, 0.35); d.negate(); seen++;
              if (!(firstHit(P, vest.geometry.index.array, o, d) < firstHit(L, shirt.geometry.index.array, o, d))) bare++;
            }
          }
          check(bare <= [0, 2, 6, 14][lod], `${name} the shirt shows at ${bare} of ${seen} places over the shoulders`);
        }
        // The neckerchief lies over it: seen from behind, it comes first.
        if (scarf) {
          const Q = place(scarf, true), idx = scarf.geometry.index.array, neck = new V3().setFromMatrixPosition(bones.neck_01.matrixWorld);
          const own = triangleGrid(Q, Int32Array.from(idx), 0.03), c = new V3(), n = new V3(), b = new V3();
          let under = 0;
          for (let t = 0; t < idx.length; t += 3) {
            const q = [0, 1, 2].map(k => new V3().fromArray(Q, idx[t + k] * 3));
            c.copy(q[0]).add(q[1]).add(q[2]).divideScalar(3);
            n.subVectors(q[1], q[0]).cross(b.subVectors(q[2], q[0])).normalize();
            b.subVectors(c, neck).setY(0).normalize();
            if (n.dot(b) < 0.3 || Math.abs(c.x - neck.x) > 0.07 || c.z > neck.z) continue;   // (its inner side, and its sides and front)
            const o = c.clone().addScaledVector(n, 0.03), d = n.clone().negate();
            if (own(...o, ...d, 0.031) > 0.0299 && grid(...o, ...d, 0.031) < 0.0298) under++;
          }
          check(under === 0, `${name} ${clip} ${phase}: ${under} faces of the neckerchief under the cloth behind`);
        }
      }
    }
  }
  if (!faults.some(f => f.startsWith(id))) console.log('ok', id, 'both shoulders at four levels, standing and walking');
}
assert.equal(faults.length, 0, '\n' + faults.join('\n'));
