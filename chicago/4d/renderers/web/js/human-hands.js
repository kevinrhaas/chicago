// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3903: skin hidden by a closed glove cannot show through it when fingers bend.
 *
 * The general clothing cull keeps a 20 mm band beside uncovered skin. On fingers,
 * that band leaves skin beneath an opaque glove, and it emerges at the joints.
 * Here a glove must prove that each hand is one connected surface, that its only
 * boundary is one loop up the wrist, and that it reaches past every skin fingertip.
 * Only then is the skin inside that closed hand left out. A band of skin remains
 * inside the cuff, and skin outside it is kept. Open, fingerless and transparent
 * gloves are left alone.
 *
 * Run once on a loaded source, before cloning/rendering, after the sleeve fitting
 * and general cull. As cullHiddenSteps does, this replaces only that source's index
 * attribute in its existing geometry. The loaded asset owns and disposes it; no
 * geometry wrapper is made and no shared vertex attribute is disposed or copied.
 */
import * as THREE from 'three';

const SIDES = ['l', 'r'], DIGITS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const ARM = /^(?:lowerarm|hand|(?:thumb|index|middle|ring|pinky)_0[123])_([lr])$/;
const TIP = /^(thumb|index|middle|ring|pinky)_03_([lr])$/;
const WELD_M = 0.00005;
// One tenth of the wrist-to-middle-knuckle length stays under the cuff (about 11 mm
// on the coachman). The opening must itself be behind the wrist, never on a finger.
const CUFF_SHARE = 0.1, WRIST_SHARE = 0.02;

function framesOf(mesh) {
  const sk = mesh.skeleton, names = sk.bones.map(b => b.name), out = {};
  for (const s of SIDES) {
    const hand = names.indexOf(`hand_${s}`), middle = names.indexOf(`middle_01_${s}`);
    if (hand < 0 || middle < 0) continue;
    const inverse = sk.boneInverses[hand];
    const length = new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[middle].clone().invert()).applyMatrix4(inverse).length();
    if (length > 0.02) out[s] = { inverse, length, bone: sk.bones[hand] };
  }
  return out;
}

/** Bind positions, arm ownership and the five distal tips, through quantisation. */
function* survey(mesh) {
  const g = mesh.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const names = mesh.skeleton.bones.map(b => b.name), P = new Float64Array(p.count * 3), side = new Uint8Array(p.count);
  const tips = Object.fromEntries(SIDES.map(s => [s, Object.fromEntries(DIGITS.map(f => [f, -Infinity]))]));
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    if ((i & 511) === 511) yield;
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.bindMatrix); v.toArray(P, i * 3);
    let l = 0, r = 0;
    for (let k = 0; k < 4; k++) {
      const j = si.getComponent(i, k), w = sw.getComponent(i, k), n = names[j], arm = ARM.exec(n), tip = TIP.exec(n);
      if (arm?.[1] === 'l') l += w; else if (arm?.[1] === 'r') r += w;
      if (tip && w > 0.5) tips[tip[2]][tip[1]] = Math.max(tips[tip[2]][tip[1]], q.copy(v).applyMatrix4(mesh.skeleton.boneInverses[j]).y);
    }
    side[i] = l > 0.75 ? 1 : r > 0.75 ? 2 : 0;
  }
  return { mesh, P, side, tips, frames: framesOf(mesh) };
}

/** Prove a connected closed hand with one wrist opening, separately on each side. */
function* closedHands(info, skin) {
  const { mesh, P, side, frames, tips } = info, ix = mesh.geometry.index;
  const groups = new Int32Array(side.length), first = [], keys = new Map(), bad = new Set();
  for (let i = 0; i < side.length; i++) {
    if ((i & 511) === 511) yield;
    const key = [0, 1, 2].map(k => Math.round(P[i * 3 + k] / WELD_M)).join(',');
    let g = keys.get(key);
    if (g === undefined) { g = first.length; keys.set(key, g); first.push(i); }
    else if (side[first[g]] !== side[i]) { bad.add(side[first[g]]); bad.add(side[i]); }
    groups[i] = g;
  }
  const edges = new Map(), active = [new Set(), new Set(), new Set()];
  for (let t = 0; t < ix.count; t += 3) {
    if (t % 1536 === 0) yield;
    const ids = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)], s = side[ids[0]], gs = ids.map(i => groups[i]);
    if (!s || !ids.every(i => side[i] === s)) { for (const i of ids) bad.add(side[i]); continue; }
    if (new Set(gs).size < 3) continue;
    for (const g of gs) active[s].add(g);
    for (let k = 0; k < 3; k++) {
      const a = Math.min(gs[k], gs[(k + 1) % 3]), b = Math.max(gs[k], gs[(k + 1) % 3]), key = a * first.length + b;
      const e = edges.get(key); if (e) e.count++; else edges.set(key, { a, b, s, count: 1 });
    }
  }
  const neighbors = first.map(() => []), rims = [new Map(), new Map(), new Map()];
  let edgeCount = 0;
  for (const { a, b, s, count } of edges.values()) {
    if (++edgeCount % 1024 === 0) yield;
    neighbors[a].push(b); neighbors[b].push(a);
    if (count > 2) bad.add(s);
    if (count !== 1) continue;
    for (const [x, y] of [[a, b], [b, a]]) { const n = rims[s].get(x) ?? []; n.push(y); rims[s].set(x, n); }
  }
  const connected = (start, next) => {
    const seen = new Set([start]), todo = [start];
    for (let i = 0; i < todo.length; i++) for (const n of next(todo[i])) if (!seen.has(n)) { seen.add(n); todo.push(n); }
    return seen;
  };
  const out = [], v = new THREE.Vector3();
  for (const [k, s] of SIDES.entries()) {
    yield;
    const code = k + 1, fr = frames[s], rim = rims[code];
    if (bad.has(code) || !fr || fr.bone !== skin.frames[s]?.bone || rim.size < 3) continue;
    if ([...rim.values()].some(n => n.length !== 2)) continue;
    const start = rim.keys().next().value;
    if (connected(start, g => rim.get(g) ?? []).size !== rim.size) continue;
    if (connected(start, g => neighbors[g]).size !== active[code].size) continue;
    let min = Infinity, max = -Infinity;
    for (const g of rim.keys()) { const y = v.fromArray(P, first[g] * 3).applyMatrix4(fr.inverse).y; min = Math.min(min, y); max = Math.max(max, y); }
    if (max >= -fr.length * WRIST_SHARE) continue;
    if (!DIGITS.every(f => Number.isFinite(tips[s][f]) && Number.isFinite(skin.tips[s][f]) && tips[s][f] >= skin.tips[s][f])) continue;
    out.push({ side: s, inverse: fr.inverse, bone: fr.bone, from: max + fr.length * CUFF_SHARE,
      glove: mesh.name, rimVertices: rim.size, rimMin: min, rimMax: max, cuffKeep: fr.length * CUFF_SHARE,
      fingertipMargin: Math.min(...DIGITS.map(f => tips[s][f] - skin.tips[s][f])) });
  }
  return out;
}

/** Before source cloning/rendering; no work at all on an ungloved body. */
export function* coverGlovedHandsSteps(root) {
  // A source without gloves may receive a driver's livery later. A successful
  // cover is stable; an empty reading is retried when that later layer is built.
  if (root.userData.chicagoHands?.closed?.length) return root.userData.chicagoHands;
  const meshes = [];
  root.traverse(o => { if (o.isSkinnedMesh && o.geometry?.index && o.geometry.attributes.skinWeight && o.geometry.attributes.skinIndex) meshes.push(o); });
  const report = { closed: [], culled: [] }, gloves = meshes.filter(m => /^accessory__.*glove/.test(m.material?.name ?? '')
    && !m.material.transparent && !(m.material.alphaTest > 0) && m.material.opacity === 1);
  if (!gloves.length) { root.userData.chicagoHands = report; return report; }
  for (const body of meshes.filter(m => m.material?.name === 'skin')) {
    // A loaded source owns its geometry. A mesh sharing that object inside this root
    // might serve a different skeleton/material, so leave that exceptional case alone.
    if (meshes.some(m => m !== body && m.geometry === body.geometry)) continue;
    const skin = yield* survey(body), covers = [];
    for (const glove of gloves) {
      const info = yield* survey(glove);
      covers.push(...yield* closedHands(info, skin));
    }
    if (!covers.length) continue;
    const hide = new Uint8Array(skin.side.length), v = new THREE.Vector3();
    for (let i = 0; i < hide.length; i++) {
      if ((i & 511) === 511) yield;
      for (const cover of covers) if (skin.side[i] === SIDES.indexOf(cover.side) + 1
        && v.fromArray(skin.P, i * 3).applyMatrix4(cover.inverse).y > cover.from) { hide[i] = 1; break; }
    }
    const old = body.geometry.index, out = [];
    for (let t = 0; t < old.count; t += 3) {
      if (t % 3072 === 0) yield;
      const a = old.getX(t), b = old.getX(t + 1), c = old.getX(t + 2);
      if (!hide[a] || !hide[b] || !hide[c]) out.push(a, b, c);
    }
    if (out.length !== old.count) {
      body.geometry.setIndex(new THREE.BufferAttribute(new old.array.constructor(out), 1));
      report.culled.push({ mesh: body.name, before: old.count / 3, after: out.length / 3 });
    }
    for (const { inverse, bone, from, ...proof } of covers) report.closed.push({ ...proof, skinFrom: from });
  }
  root.userData.chicagoHands = report;
  return report;
}

/**
 * Late livery belongs to one actor, whose body may still share its source's
 * buffers. Give only the body's index a private geometry wrapper. Its disposal
 * hides borrowed vertex/morph attributes from WebGLGeometries' dispose listener,
 * so retiring this livery cannot delete another actor's vertex buffers.
 * `dispose` restores the original geometry/report before the actor is released.
 */
export function createLiveryHandCover(body) {
  const root = body.scene, previous = root.userData.chicagoHands, records = [];
  let disposed = false, prepared = false, report = previous, work = null;
  function restore(record) {
    if (record.mesh.geometry === record.wrapper) record.mesh.geometry = record.source;
    record.wrapper.dispose();
  }
  function* steps() {
    if (disposed || prepared || previous?.closed?.length) return report;
    if (!body.meshes.some(mesh => /^accessory__.*glove/.test(mesh.material?.name ?? '') && !mesh.material.transparent
      && !(mesh.material.alphaTest > 0) && mesh.material.opacity === 1)) { prepared = true; return report; }
    for (const mesh of body.meshes) {
      if (mesh.material?.name !== 'skin' || !mesh.geometry?.index) continue;
      const source = mesh.geometry, wrapper = new THREE.BufferGeometry();
      wrapper.name = source.name;
      for (const [name, attribute] of Object.entries(source.attributes)) wrapper.setAttribute(name, attribute);
      wrapper.morphAttributes = source.morphAttributes;
      wrapper.morphTargetsRelative = source.morphTargetsRelative;
      wrapper.setIndex(source.index);
      wrapper.groups = source.groups.map(group => ({ ...group }));
      wrapper.drawRange = { ...source.drawRange };
      wrapper.boundingBox = source.boundingBox; wrapper.boundingSphere = source.boundingSphere;
      wrapper.userData = { ...source.userData, chiHandsIndexOwned: true };
      let retired = false;
      wrapper.dispose = () => {
        if (retired) return;
        retired = true;
        const attributes = wrapper.attributes, morphs = wrapper.morphAttributes, index = wrapper.index;
        wrapper.attributes = {}; wrapper.morphAttributes = {};
        if (index === source.index) wrapper.index = null;
        try { THREE.BufferGeometry.prototype.dispose.call(wrapper); }
        finally { wrapper.attributes = attributes; wrapper.morphAttributes = morphs; wrapper.index = index; }
      };
      mesh.geometry = wrapper;
      records.push({ mesh, source, wrapper });
    }
    work = coverGlovedHandsSteps(root);
    for (;;) {
      const next = work.next();
      if (next.done) { report = next.value; break; }
      yield;
      if (disposed) { work.return(); return null; }
    }
    // A transparent/open/uncertain glove borrowed no index of its own.
    for (let i = records.length - 1; i >= 0; i--) if (records[i].wrapper.index === records[i].source.index) restore(records.splice(i, 1)[0]);
    prepared = true;
    return report;
  }
  return {
    steps,
    dispose() {
      if (disposed) return;
      disposed = true;
      work?.return();
      for (const record of records.splice(0)) restore(record);
      if (previous === undefined) delete root.userData.chicagoHands;
      else root.userData.chicagoHands = previous;
    },
  };
}
