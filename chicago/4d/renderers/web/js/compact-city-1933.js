/**
 * compact-city-1933.js — a phone or tablet holds 1933's shapes once, in the room they need.
 *
 * The owner's log of 2026-12-28 (1933, Light, 1194 x 802): iOS took the graphics away 12 minutes
 * into a walk, with no error before it. Replayed, the fair's geometry was 290 MB of the 370 MB
 * the page had asked of the graphics chip: every normal, colour and grade a 32-bit float, two
 * attributes two bytes wide (which Safari's Metal copies again to reach a four-byte stride,
 * compact-attributes.js), and 5 million corners laid three to a triangle, a third of them the
 * same corner written again.
 *
 * Nothing drawn changes. Before the city is first drawn, on a memory-saving device:
 *   normal       Int8 x 4 normalized and
 *   color        Uint16 x 4 normalized, as compact-streams.js writes the other years';
 *   _confidence  a channel of one value is one buffer, shared by every mesh of that value;
 *   aFairFinish, aFairFrame   one Uint8 x 4 attribute (fair-materials-1933.js FAIR_PAIR);
 *   corners      shared through an index where every byte of every attribute agrees.
 * The triangles keep their order, so a draw range (reach-1933.js nearRange), a face number (a
 * tap) and a group mean what they did. A geometry anything rewrites (a dynamic attribute) or
 * draws in instances of its own is left as it is.
 */
import * as THREE from 'three';
import { compactStreams } from './compact-streams.js';

const { compactNormals, compactColors } = compactStreams(THREE);
const plain = (a, Type, size) => a?.array instanceof Type && a.itemSize === size
  && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && !a.normalized;
/** The attribute's own values: an array may be a longer one shared with others. */
const own = (a) => a.array.subarray(0, a.count * a.itemSize);

/** A geometry whose every array is written once and read by the vertex alone. */
function still(g) {
  const n = g.attributes.position?.count;
  if (!n || g.isInstancedBufferGeometry || Object.keys(g.morphAttributes).length) return false;
  if (g.userData.uploadReleased || g.userData.rereadBeforeRelease) return false;
  return [...Object.values(g.attributes), ...(g.index ? [g.index] : [])].every((a) => a.array
    && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && a.usage === THREE.StaticDrawUsage
    && (a === g.index || a.count >= n));
}

const PAIR = ['aFairFinish', 'aFairFrame'];
const paired = (g) => PAIR.every((name) => plain(g.attributes[name], Uint8Array, 2));

/** The materials every one of whose meshes can carry the pair: the shader reads one or the other. */
function pairMaterials(meshes) {
  const can = new Map();
  for (const mesh of meshes) {
    const ok = paired(mesh.geometry) && still(mesh.geometry);
    for (const m of [mesh.material].flat()) can.set(m, (can.get(m) ?? true) && ok);
  }
  // A geometry goes one way for all its materials, and a material one way for all its geometries.
  for (let again = true; again;) {
    again = false;
    for (const mesh of meshes) {
      const mats = [mesh.material].flat();
      if (mats.some((m) => can.get(m)) && mats.some((m) => !can.get(m))) {
        for (const m of mats) can.set(m, false);
        again = true;
      }
    }
  }
  return can;
}

/**
 * Share the corners whose bytes agree in every attribute. Returns the new corner of each old one,
 * or null where sharing them would not make the geometry smaller.
 */
function shareCorners(g, scratch) {
  const n = g.attributes.position.count;
  const lanes = Object.entries(g.attributes).map(([name, a]) => {
    const bytes = a.itemSize * a.array.BYTES_PER_ELEMENT;
    return { name, a, size: bytes / 4, words: bytes % 4 || a.array.byteOffset % 4 ? null
      : new Uint32Array(a.array.buffer, a.array.byteOffset, n * bytes / 4) };
  });
  if (lanes.some((l) => !l.words)) return null;
  // T-4808: compact one geometry at a time. Reuse the tables across the
  // city instead of leaving the last mesh's scratch to garbage collection.
  let slots = 1;
  while (slots < n * 2) slots *= 2;
  if (!scratch.table || scratch.table.length < slots) {
    scratch.table = new Int32Array(slots);
    scratch.first = new Uint32Array(slots / 2);
    scratch.hashes = new Uint32Array(slots / 2);
  }
  const { table, first, hashes } = scratch;
  table.fill(-1, 0, slots);
  hashes.fill(0, 0, n);
  for (const { words, size } of lanes) {
    for (let i = 0, k = 0; i < n; i++) {
      let h = hashes[i];
      for (let j = 0; j < size; j++) h = Math.imul(h ^ words[k++], 16777619);
      hashes[i] = h ^ (h >>> 15);
    }
  }
  const same = (i, j) => {
    for (const { words, size } of lanes) {
      for (let k = 0; k < size; k++) if (words[i * size + k] !== words[j * size + k]) return false;
    }
    return true;
  };
  // Each hash is consumed once. Its slot can then hold the new corner.
  const to = hashes.subarray(0, n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    let s = (hashes[i] ^ (hashes[i] >>> 16)) & (slots - 1);
    while (table[s] !== -1 && !same(i, first[table[s]])) s = (s + 1) & (slots - 1);
    if (table[s] === -1) { first[count] = i; table[s] = count++; }
    to[i] = table[s];
  }
  const stride = lanes.reduce((sum, l) => sum + l.size * 4, 0), Index = count > 65535 ? Uint32Array : Uint16Array;
  if (count * stride + n * Index.BYTES_PER_ELEMENT >= n * stride) return null;
  for (const { name, a, words, size } of lanes) {
    const out = new Uint32Array(count * size);
    for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) out[i * size + k] = words[first[i] * size + k];
    g.setAttribute(name, new THREE.BufferAttribute(new a.array.constructor(out.buffer), a.itemSize, a.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(Index.from(to), 1));
  // Another mesh can use the same geometry later. Its far view must
  // rebase against the permanent index, never the next mesh's scratch.
  return g.index.array;
}

/**
 * Compact every still mesh under `group`, in place, before its first draw.
 * `pause()` may return a promise when the loader is due a frame.
 */
export async function compactCity1933(group, pause = () => null) {
  const meshes = [], stats = { geometries: 0, before: 0, after: 0, shared: 0 };
  group.traverse((o) => { if (o.isMesh && !o.isBatchedMesh && !o.isSkinnedMesh) meshes.push(o); });
  const size = (g) => [...Object.values(g.attributes), g.index].reduce((sum, a) => sum + (a ? a.count * a.itemSize * a.array.BYTES_PER_ELEMENT : 0), 0);
  // A builder's own closures (reach-1933.js) keep the attributes they were made with, and Safari keeps
  // a closure's whole scope: an attribute replaced here lets its array go, unless another geometry has it.
  const uses = new Map();
  for (const g of new Set(meshes.map((mesh) => mesh.geometry))) for (const a of Object.values(g.attributes)) uses.set(a, (uses.get(a) ?? 0) + 1);
  const pairs = pairMaterials(meshes), done = new Map(), grades = new Map(), scratch = {};
  for (const mesh of meshes) {
    const g = mesh.geometry;
    if (done.has(g)) { if (done.get(g)) mesh.userData.farPieces?.rebase(done.get(g)); continue; } // several cars of one train
    if (!still(g)) continue;
    const n = g.attributes.position.count, { normal, color, _confidence: grade } = g.attributes, was = Object.values(g.attributes);
    stats.before += size(g);
    if (plain(normal, Float32Array, 3)) g.setAttribute('normal', compactNormals(own(normal)));
    if (plain(color, Float32Array, 3)) g.setAttribute('color', compactColors(own(color)));
    if (paired(g) && pairs.get([mesh.material].flat()[0])) {
      const [a, b] = PAIR.map((name) => g.attributes[name].array), both = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { both[4 * i] = a[2 * i]; both[4 * i + 1] = a[2 * i + 1]; both[4 * i + 2] = b[2 * i]; both[4 * i + 3] = b[2 * i + 1]; }
      for (const name of PAIR) g.deleteAttribute(name);
      g.setAttribute('aFairPair', new THREE.BufferAttribute(both, 4));
    }
    // One grade throughout: set aside, and given the shared buffer below.
    if (plain(grade, Float32Array, 1) && own(grade).every((v) => v === grade.array[0])) {
      g.deleteAttribute('_confidence');
      const v = grade.array[0];
      if (!grades.has(v)) grades.set(v, []);
      grades.get(v).push(g);
    }
    const to = g.index ? null : shareCorners(g, scratch);
    if (to) { stats.shared += n - g.attributes.position.count; mesh.userData.farPieces?.rebase(to); }
    for (const a of was) if (uses.get(a) === 1 && !Object.values(g.attributes).includes(a)) a.array = new a.array.constructor(0);
    done.set(g, to);
    stats.geometries += 1; stats.after += size(g);
    const turn = pause();
    if (turn) await turn;
  }
  for (const m of new Set(meshes.map((mesh) => mesh.material).flat())) {
    if (pairs.get(m)) { m.defines = { ...m.defines, FAIR_PAIR: 1 }; m.needsUpdate = true; }
  }
  for (const [value, list] of grades) {
    const most = list.reduce((max, g) => Math.max(max, g.attributes.position.count), 0);
    const one = new THREE.BufferAttribute(new Float32Array(most).fill(value), 1);
    // Its page copy stays: a geometry that goes takes the buffer with it, and the next draw sends it again.
    one.userData = { uploadReleased: true };
    for (const g of list) { g.setAttribute('_confidence', one); g.userData.confidenceRange = [value, value]; }
    stats.after += one.array.byteLength;
  }
  return stats;
}
