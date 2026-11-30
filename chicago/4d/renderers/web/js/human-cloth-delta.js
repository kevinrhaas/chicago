// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-cloth-delta.js — a source's cloth work carried from a worker to the page (T-3553).
 *
 * The owner, 2026-11-29, on a MacBook on the 1800 block of Prairie: "people still appear to be
 * blocky in 1904". Every source (an asset at a level) is worked as cloth once before anyone
 * wears it (humans.js `createHumanAssets`, rounds 5-8: drape, fit, fair, trim, settle, lay
 * over, tuck, bind, cull), and that work ran on the page's own thread, 6 ms a frame, one
 * source at a time: a close level is 1.2-1.4 s of it, so a street of new people waited tens of
 * seconds as the crowd's coarse stand-ins, and the town, already bound by that one thread,
 * lost frames meanwhile. human-cloth-worker.js now does the same work on the same file in a
 * worker, and this module carries the result over: what the work changes is each mesh's
 * geometry (its attributes, index, groups and morphs), a few materials' plain values (a
 * collar whitened, its flat picture let go; trade silver), and the userData the passes leave
 * reports in. Nothing else may change; `takeCloth` refuses (throws) when something it cannot
 * carry did (a new texture, a shader hook, the skeleton or a clip), and the page then does the
 * work itself as before.
 *
 * Both sides parse the same bytes with the same loader, so their objects stand in the same
 * traversal order; every table here is keyed by that order.
 */
import * as THREE from 'three';

const COLOURS = ['color', 'emissive', 'specularColor', 'sheenColor', 'attenuationColor'];
const VALUES = ['metalness', 'roughness', 'opacity', 'alphaTest', 'side', 'transmission', 'clearcoat',
  'clearcoatRoughness', 'sheen', 'sheenRoughness', 'emissiveIntensity', 'envMapIntensity', 'bumpScale',
  'ior', 'thickness', 'specularIntensity', 'aoMapIntensity', 'transparent', 'depthWrite', 'depthTest',
  'visible', 'vertexColors', 'flatShading', 'wireframe', 'toneMapped', 'alphaToCoverage', 'name', 'shadowSide',
  'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits'];
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap',
  'displacementMap', 'lightMap', 'specularMap', 'clearcoatMap', 'clearcoatNormalMap', 'sheenColorMap', 'transmissionMap'];

const slotsOf = (mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);
const json = (v) => { try { return JSON.stringify(v ?? null); } catch { return '\u0000'; } };

function propsOf(m) {
  const out = { colours: {}, values: {}, maps: {}, userData: json(m.userData), hook: m.onBeforeCompile, defines: json(m.defines), normalScale: m.normalScale ? [m.normalScale.x, m.normalScale.y] : null };
  for (const k of COLOURS) if (m[k]?.isColor) out.colours[k] = [m[k].r, m[k].g, m[k].b];
  for (const k of VALUES) if (k in m) out.values[k] = m[k];
  for (const k of MAPS) if (k in m) out.maps[k] = m[k] ?? null;
  return out;
}

/** Worker side, BEFORE the work: who wears what, and what every material and bone says now. */
export function clothBefore(gltf) {
  const objects = [], materials = new Map(), bones = [];
  gltf.scene.traverse((o) => objects.push(o));
  for (const o of objects) if (o.isMesh) for (const m of slotsOf(o)) if (m && !materials.has(m)) materials.set(m, propsOf(m));
  for (const o of objects) if (o.isBone) bones.push([o, o.position.toArray().concat(o.quaternion.toArray(), o.scale.toArray())]);
  const skins = objects.filter((o) => o.isSkinnedMesh).map((o) => [o, o.bindMatrix.toArray(), o.skeleton?.boneInverses.map((b) => b.toArray()).flat() ?? []]);
  const clips = (gltf.animations ?? []).map((c) => [c, c.tracks.map((t) => [t.times, t.values, t.times.length, t.values.length])]);
  const wear = objects.map((o) => (o.isMesh ? slotsOf(o) : null));
  const userData = objects.map((o) => json(o.userData));
  const visible = objects.map((o) => o.visible);
  return { objects, materials, bones, skins, clips, wear, userData, visible, geometries: objects.map((o) => o.geometry ?? null) };
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function plain(attr) {
  if (!attr.isInterleavedBufferAttribute) return { array: attr.array, itemSize: attr.itemSize, normalized: attr.normalized, name: attr.name ?? '' };
  // The stored values themselves (a quantized, normalized attribute stays as it was stored).
  const n = attr.count, k = attr.itemSize, src = attr.data.array, stride = attr.data.stride, off = attr.offset;
  const array = new src.constructor(n * k);
  for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) array[i * k + c] = src[i * stride + off + c];
  return { array, itemSize: k, normalized: attr.normalized, name: attr.name ?? '' };
}

/**
 * Worker side, AFTER the work: the delta and the buffers to transfer. Throws when the work
 * changed something a delta cannot carry (the page then works the source itself).
 */
export function takeCloth(gltf, before) {
  const objects = [];
  gltf.scene.traverse((o) => objects.push(o));
  if (objects.length !== before.objects.length || objects.some((o, i) => o !== before.objects[i])) throw new Error('cloth: the scene graph changed');
  for (const [b, was] of before.bones) if (!same(b.position.toArray().concat(b.quaternion.toArray(), b.scale.toArray()), was)) throw new Error(`cloth: bone ${b.name} moved`);
  for (const [o, bind, inv] of before.skins) {
    if (!same(o.bindMatrix.toArray(), bind) || !same(o.skeleton?.boneInverses.map((b) => b.toArray()).flat() ?? [], inv)) throw new Error(`cloth: ${o.name} rebound`);
  }
  for (const [c, tracks] of before.clips) {
    if (c.tracks.length !== tracks.length || c.tracks.some((t, i) => t.times !== tracks[i][0] || t.values !== tracks[i][1] || t.times.length !== tracks[i][2] || t.values.length !== tracks[i][3])) throw new Error(`cloth: clip ${c.name} changed`);
  }
  const transfer = new Set();
  const take = (a) => { const p = plain(a); if (p.array.buffer && !transfer.has(p.array.buffer)) transfer.add(p.array.buffer); return p; };
  const geometries = [], geometryIndex = new Map();
  const materials = [], materialIndex = new Map();
  const nodes = objects.map((o, i) => {
    const node = {};
    const ud = json(o.userData);
    if (ud !== before.userData[i]) { if (ud === '\u0000') throw new Error(`cloth: ${o.name} userData cannot be carried`); node.userData = JSON.parse(ud); }
    if (o.visible !== before.visible[i]) node.visible = o.visible;
    if (o.isMesh) {
      const g = o.geometry;
      if (!geometryIndex.has(g)) {
        geometryIndex.set(g, geometries.length);
        const morph = {};
        for (const [k, list] of Object.entries(g.morphAttributes ?? {})) morph[k] = list.map(take);
        const gud = json(g.userData);
        if (gud === '\u0000') throw new Error(`cloth: ${o.name} geometry userData cannot be carried`);
        geometries.push({
          name: g.name, attributes: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, take(a)])),
          index: g.index ? take(g.index) : null, groups: g.groups.map((x) => ({ ...x })), drawRange: { ...g.drawRange },
          morph, morphRelative: g.morphTargetsRelative, userData: JSON.parse(gud),
          sphere: g.boundingSphere ? [...g.boundingSphere.center.toArray(), g.boundingSphere.radius] : null,
          box: g.boundingBox ? [...g.boundingBox.min.toArray(), ...g.boundingBox.max.toArray()] : null,
        });
      }
      node.geometry = geometryIndex.get(g);
      const was = before.wear[i];
      node.wear = slotsOf(o).map((m, k) => {
        if (!materialIndex.has(m)) {
          // A material is carried as the one it was made from (the slot's own, or a clone of
          // it) and the plain values that differ from that.
          const from = was[k];
          const base = before.materials.get(before.materials.has(m) ? m : from);
          if (!base) throw new Error(`cloth: ${o.name} wears a material from nowhere`);
          const now = propsOf(m), diff = { colours: {}, values: {}, maps: [] };
          if (now.hook !== base.hook || now.defines !== base.defines) throw new Error(`cloth: ${m.name} given a shader hook`);
          for (const [k2, v] of Object.entries(now.colours)) if (!same(v, base.colours[k2] ?? [])) diff.colours[k2] = v;
          for (const [k2, v] of Object.entries(now.values)) if (v !== base.values[k2]) diff.values[k2] = v;
          for (const [k2, v] of Object.entries(now.maps)) if (v !== base.maps[k2]) { if (v) throw new Error(`cloth: ${m.name}.${k2} given a new picture`); diff.maps.push(k2); }
          if (now.userData !== base.userData) { if (now.userData === '\u0000') throw new Error(`cloth: ${m.name} userData cannot be carried`); diff.userData = JSON.parse(now.userData); }
          if (now.normalScale && !same(now.normalScale, base.normalScale ?? [])) diff.normalScale = now.normalScale;
          // `of`: the before-slot this material was, or was cloned from; `clone`: a new one.
          const known = before.materials.has(m);
          let of = null;
          if (known) for (let j = 0; j < before.wear.length && !of; j++) { const w = before.wear[j]; if (w) { const s = w.indexOf(m); if (s >= 0) of = [j, s]; } }
          materialIndex.set(m, materials.length);
          materials.push({ of: of ?? [i, k], clone: !known, diff });
        }
        return materialIndex.get(m);
      });
    }
    return node;
  });
  return { delta: { nodes, geometries, materials, count: objects.length }, transfer: [...transfer] };
}

function attribute(p) {
  const a = new THREE.BufferAttribute(p.array, p.itemSize, p.normalized);
  if (p.name) a.name = p.name;
  return a;
}

/** Page side: the delta laid onto the page's own parse of the same file. */
export function applyCloth(gltf, delta) {
  const objects = [];
  gltf.scene.traverse((o) => objects.push(o));
  if (objects.length !== delta.count || delta.nodes.length !== objects.length) throw new Error('cloth: the delta is for another file');
  for (let i = 0; i < objects.length; i++) if (!!objects[i].isMesh !== (delta.nodes[i].geometry != null)) throw new Error('cloth: the delta is for another file');
  const was = objects.map((o) => (o.isMesh ? slotsOf(o) : null));
  const made = delta.geometries.map((d) => {
    const g = new THREE.BufferGeometry();
    g.name = d.name;
    for (const [k, p] of Object.entries(d.attributes)) g.setAttribute(k, attribute(p));
    if (d.index) g.setIndex(attribute(d.index));
    for (const x of d.groups) g.addGroup(x.start, x.count, x.materialIndex);
    g.setDrawRange(d.drawRange.start, d.drawRange.count);
    for (const [k, list] of Object.entries(d.morph)) g.morphAttributes[k] = list.map(attribute);
    g.morphTargetsRelative = d.morphRelative;
    g.userData = d.userData ?? {};
    if (d.sphere) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.sphere[0], d.sphere[1], d.sphere[2]), d.sphere[3]);
    if (d.box) g.boundingBox = new THREE.Box3(new THREE.Vector3(d.box[0], d.box[1], d.box[2]), new THREE.Vector3(d.box[3], d.box[4], d.box[5]));
    return g;
  });
  const mats = delta.materials.map((d) => {
    const [j, s] = d.of;
    const base = was[j]?.[s];
    if (!base) throw new Error('cloth: the delta is for another file');
    const m = d.clone ? Object.assign(base.clone(), { name: base.name }) : base;
    for (const [k, v] of Object.entries(d.diff.colours)) m[k].setRGB(v[0], v[1], v[2]);
    for (const [k, v] of Object.entries(d.diff.values)) m[k] = v;
    for (const k of d.diff.maps) m[k] = null;
    if (d.diff.userData !== undefined) m.userData = d.diff.userData;
    if (d.diff.normalScale) m.normalScale.set(d.diff.normalScale[0], d.diff.normalScale[1]);
    m.needsUpdate = true;
    return m;
  });
  const old = new Set();
  for (let i = 0; i < objects.length; i++) {
    const o = objects[i], n = delta.nodes[i];
    if (n.userData !== undefined) o.userData = n.userData;
    if (n.visible !== undefined) o.visible = n.visible;
    if (!o.isMesh) continue;
    old.add(o.geometry);
    o.geometry = made[n.geometry];
    // A pass that gave a mesh its first morph (human-pits.js PIT_OPEN) set the worker's own
    // influences and names; the page's mesh takes them from the geometry, named as it was.
    const targets = Object.values(o.geometry.morphAttributes ?? {})[0]?.length ?? 0;
    if (targets && (o.morphTargetInfluences?.length ?? 0) !== targets) o.updateMorphTargets();
    const wear = n.wear.map((k) => mats[k]);
    o.material = Array.isArray(o.material) ? wear : wear[0];
  }
  for (const g of old) if (!made.includes(g)) g.dispose();
  return gltf;
}
