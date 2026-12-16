/**
 * street-canopy.js — T-3885: the 1871 city's outer street trees, tens of thousands of them,
 * drawn at the cost of a few draws.
 *
 * WHY. The owner, 2026-11-29, against Davis's 1871 and Ruger's 1868 bird's-eye views: the North
 * and West Sides read as streets lined with trees, and the model planted only the core's house
 * streets. tools/lay_1871_street_furniture.py now plants the house streets beyond the core too
 * (`outer_trees` in data/street_trees/1871.json, about 36,000). The core's grown elms
 * (tree-instances.js) cost a CPU pass per stem per frame in three's BatchedMesh cull, about
 * 10 ms a frame at 50,000 stems (measured, T-3885), which a weak PC or a phone cannot pay.
 *
 * HOW. Every outer tree is the street elm, drawn with the very crowns the core's wood grows
 * (`templatesFor`: its `far` and `distant` levels, so a tree reads the same in both):
 *
 *   NEAR THE EYE   the nearest few (`nearest`) are handed to the core's wood as POOL stems
 *                  (street-trees.js), so the tree a visitor walks under is a grown elm with its
 *                  near levels, shadow, dissolve and card;
 *   OUT TO R_FAR   the rest within the street rings' `distant` reach are the `far` crown, the
 *                  trees within it copied into the draw as the eye walks (FAR_CELL_M cells);
 *   BEYOND         the `distant` crown's leaves (a trunk under a crown is a pixel or two that far
 *                  off), one instanced draw per variant, out to the tier's REACH (DISTANT_REACH_M):
 *                  the cells of DISTANT_CELL_M within it are copied into the draw when the eye has
 *                  moved DISTANT_STEP_M, so a phone draws the trees around it and not the city's.
 *
 * A vertex patch puts away an instance that is pooled, burnt bare (its leaves), or on the other
 * side of R_FAR from the eye (`uCanopyEye`, so the sun's pass hides what the view hides); no
 * CPU work is done per tree per frame. The Season grows new crowns (street-trees.js rebuilds
 * the wood and this with it); the fire's bare is a flag per tree.
 */
import * as THREE from 'three';
import { stemOf } from './tree-instances.js';
import { patchLeafSoft, patchTufts } from './leaf-soft.js';

/** The `far` crowns' cells (metres), and how far the eye moves before the far set is refilled. */
export const FAR_CELL_M = 50;
const FAR_STEP_M = 8;
/** The fire's bare is re-read at most this often (ms of wall time): it is tens of thousands of tests. */
const BARE_EVERY_MS = 900;
/**
 * How far from the eye the outer trees are drawn at all, and from where on as a crown's mass of
 * eight faces (`blob`) instead of the `distant` crown's 24 or so, per Sharpness (metres). Measured
 * T-3885 against the ceilings in main.js (Full 3.63M, Balanced 2.75M, Light 1.305M triangles; the
 * busiest 1871 stand, LaSalle and Madison, read 2.29M Full and 1.17M Light before): the city's
 * 71,000 as `distant` crowns were 1.7M, more than Light's whole ceiling. A crown 1.5 km off is a
 * few pixels across, which its mass in its own colour draws the same; Light draws the trees within
 * 1.5 km (Balanced 3 km), past which its haze has the streets anyway.
 */
export const DISTANT_REACH_M = { full: 9000, balanced: 3000, light: 1500 };
export const BLOB_FROM_M = { full: 1500, balanced: 1000, light: 600 };
/** The `distant` crowns' cells, and how far the eye moves before the cells in reach are looked at again. */
const DISTANT_CELL_M = 200;
const DISTANT_STEP_M = 90;

/** A tree's packed code is species * SPECIES_CODE + (yard ? YARD_CODE : 0) + variant
 * (tools/lay_1871_street_furniture.py OUTER_SPECIES_CODE / YARD_VARIANT); the file names both. */
const SPECIES_CODE = 24, YARD_CODE = 12;
/** The packed rows of `outer_trees` as trees: { e, n, y, variant, species, scale, young, yard }. */
export function decodeOuter(outer) {
  const rows = outer?.rows;
  const fields = outer?.fields ?? [];
  if (!Array.isArray(rows) || fields.length !== 4 || rows.length % 4) return [];
  const y = Number(outer.y_m);
  const sc = outer.species_code ?? SPECIES_CODE, yc = outer.yard_code ?? YARD_CODE;
  const n = rows.length / 4;
  const cols = { e: new Float64Array(n), n: new Float64Array(n), s: new Int32Array(n), v: new Int32Array(n),
    y: Number.isFinite(y) ? y : null, sc, yc };
  const out = new Array(n);
  for (let k = 0; k < n; k++) {
    cols.e[k] = rows[k * 4] / 100; cols.n[k] = rows[k * 4 + 1] / 100;
    cols.v[k] = rows[k * 4 + 2]; cols.s[k] = rows[k * 4 + 3];
    out[k] = new OuterTree(cols, k);
  }
  return out;
}

/**
 * One outer street tree, read off its document's columns (T-4009, the owner's iPhone in 1871):
 * as a plain object with its own eight fields and four boxed numbers, the 88,000 outer trees held
 * about 8 MB of a phone's script heap for the life of the page. The same fields, as getters.
 */
class OuterTree {
  constructor(cols, k) { this.c = cols; this.k = k; }
  get e() { return this.c.e[this.k]; }
  get n() { return this.c.n[this.k]; }
  get y() { return this.c.y; }
  get variant() { return (this.c.v[this.k] % this.c.sc) % this.c.yc; }
  get species() { return Math.floor(this.c.v[this.k] / this.c.sc); }
  get scale() { return Math.abs(this.c.s[this.k]) / 100; }
  get young() { return this.c.s[this.k] < 0; }
  get yard() { return (this.c.v[this.k] % this.c.sc) >= this.c.yc; }
}

/** A crown's mass: eight faces spanning the template's own box (a bare crown's a little inside its wood's). */
function blobGeometry(template, stateAttr) {
  const leaves = template.levels.distant.leaves;
  const bare = !leaves || !(leaves.index ? leaves.index.count : leaves.attributes.position?.count);
  const src = bare ? template.levels.distant.wood : leaves;
  let box = src.boundingBox;
  if (!box && src.attributes.position?.array?.length) { src.computeBoundingBox(); box = src.boundingBox; }
  if (!box && src.boundingSphere) box = src.boundingSphere.getBoundingBox(new THREE.Box3());
  if (!box) box = new THREE.Box3(new THREE.Vector3(-5, 6, -5), new THREE.Vector3(5, 20, 5));
  const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(bare ? 0.36 : 0.46);
  const y0 = bare ? c.y : box.min.y + (box.max.y - box.min.y) * 0.52;
  const P = [[c.x + h.x, y0, c.z], [c.x - h.x, y0, c.z], [c.x, y0, c.z + h.z], [c.x, y0, c.z - h.z],
    [c.x, box.max.y - (bare ? h.y * 0.3 : 0), c.z], [c.x, box.min.y + (box.max.y - box.min.y) * (bare ? 0.45 : 0.28), c.z]];
  const F = [[4, 0, 3], [4, 3, 1], [4, 1, 2], [4, 2, 0], [5, 3, 0], [5, 1, 3], [5, 2, 1], [5, 0, 2]];
  const pos = new Float32Array(F.length * 9);
  F.forEach((f, i) => f.forEach((p, j) => pos.set(P[p], i * 9 + j * 3)));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute('aCanopy', stateAttr);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/**
 * A crown's colour seen from far off: its map's mean (where the map is drawn into a canvas; a
 * compressed or missing one falls back) by its vertex colours' mean, so the Season's tint carries.
 */
function massColour(material, geometry, bare) {
  const out = bare ? new THREE.Color(0.36, 0.31, 0.26) : new THREE.Color(0.3, 0.4, 0.17);
  try {
    const img = material?.map?.image;
    const w = img?.width, h = img?.height;
    if (w && h && typeof document !== 'undefined' && !material.map.isCompressedTexture) {
      const cv = document.createElement('canvas');
      cv.width = 16; cv.height = 16;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0, 16, 16);
      const d = cx.getImageData(0, 0, 16, 16).data;
      let r = 0, g = 0, b = 0, a = 0;
      for (let i = 0; i < d.length; i += 4) { const k = d[i + 3] / 255; r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; a += k; }
      if (a > 4) out.setRGB(r / a / 255, g / a / 255, b / a / 255, THREE.SRGBColorSpace);
    }
  } catch { /* the fallback stands */ }
  const col = geometry?.attributes?.color;
  if (col?.array?.length) {
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < col.count; i++) { r += col.getX(i); g += col.getY(i); b += col.getZ(i); }
    out.r *= r / col.count; out.g *= g / col.count; out.b *= b / col.count;
  }
  if (material?.color) out.multiply(material.color);
  // Lit as eight flat faces it reads darker than the crown it stands for (its leaves are lit through
  // and from every side): judged against the `distant` crown at the hand-off, half again lighter.
  if (!bare) out.multiplyScalar(1.5);
  return out;
}

const PARS = `attribute float aCanopy;
uniform vec3 uCanopyEye;
uniform vec2 uCanopyBand;
uniform float uCanopyLeaves;
uniform vec3 uCanopyBare;
`;
/** The instance's own state: bit 1 bare (the fire), bit 2 pooled (drawn by the core's wood). */
const STATE = `float chiCanBare = mod(aCanopy, 2.0);
float chiCanPooled = mod(floor(aCanopy * 0.5), 2.0);`;
const HIDE = `{
  vec3 chiCanAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float chiCanD = distance(chiCanAt.xz, uCanopyEye.xz);
  if (chiCanPooled > 0.5 || chiCanD < uCanopyBand.x || chiCanD >= uCanopyBand.y
    || (uCanopyLeaves > 0.5 && chiCanBare > 0.5)) transformed = vec3(0.0);
}`;

function patchCanopy(material, uniforms, { leaves, depth = false }) {
  const prior = material.onBeforeCompile;
  const isDefaultKey = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey;
  const priorKey = isDefaultKey ? String(prior) : material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms, { uCanopyLeaves: { value: leaves ? 1 : 0 } });
    let v = PARS + shader.vertexShader;
    if (!depth && v.includes('#include <color_vertex>')) {
      v = v.replace('#include <color_vertex>', `#include <color_vertex>
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
vColor.rgb *= mix(vec3(1.0), uCanopyBare, mod(aCanopy, 2.0) * (1.0 - uCanopyLeaves));
#endif`);
    }
    v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
${STATE}
${HIDE}`);
    shader.vertexShader = v;
  };
  material.customProgramCacheKey = () => `${priorKey}|street-canopy-t3885-${leaves ? 'l' : 'w'}${depth ? 'd' : ''}`;
  material.needsUpdate = true;
  return material;
}

/**
 * @param {object} o
 *   rows        decodeOuter's trees
 *   spec        the street elm's spec (street-trees.js elmSpec), as the core's wood was given it
 *   templates   the core wood's kept levels for that spec ([{ H, levels: { far, distant } }])
 *   materials   { woodMat, leafMat } (createGrownTreeMaterials'), whose maps the canopy shares
 *   rings       { far } metres: where the `far` crown gives way to the `distant`
 *   confidence  the Confidence view (its patch), or null
 *   castShadow  the `far` crowns cast (the sun's box reaches 240 m)
 *   lowSpec     the phone's tier: no relief map on the leaf
 *   problems    where a failure is said
 */
export function createStreetCanopy({ rows, spec, templates, materials, rings, reach = 1e9, blobM = 1e9, confidence = null,
  castShadow = true, lowSpec = false, problems = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'street-canopy';
  const stats = { trees: 0, built: 0, drawCalls: 0, pooled: 0, bare: 0, triangles: 0 };
  const empty = { group, stats, update() {}, setBare() {}, nearest: () => [], row: () => null, setPooled() {}, flush() {}, dispose() {} };
  if (!rows?.length || !templates?.length || !templates.every((t) => t.levels?.far && t.levels?.distant)) {
    if (rows?.length) problems.push('street canopy: the street elm\'s far crowns were not kept; the outer trees are not drawn');
    return empty;
  }
  const nv = templates.length;
  const uniforms = {
    uCanopyEye: { value: new THREE.Vector3() },
    uCanopyBand: { value: new THREE.Vector2(0, rings.far) },
    uCanopyBare: { value: new THREE.Vector3(0.16, 0.13, 0.1) },
  };
  const bandFar = { ...uniforms, uCanopyBand: { value: new THREE.Vector2(0, rings.far) } };
  const reachFor = Math.max(Number.isFinite(reach) ? reach : 1e9, rings.far);
  const blobAt = Math.min(Math.max(Number.isFinite(blobM) ? blobM : 1e9, rings.far), reachFor);
  const bandDistant = { ...uniforms, uCanopyBand: { value: new THREE.Vector2(rings.far, blobAt) } };
  const bandBlob = { ...uniforms, uCanopyBand: { value: new THREE.Vector2(blobAt, reachFor) } };
  const { woodMat, leafMat } = materials;
  const own = new Set();
  const make = (base, leaves, band, depth = false) => {
    let m;
    if (depth) {
      m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leaves ? leafMat.map : null,
        alphaTest: leaves ? leafMat.alphaTest : 0, side: leaves ? THREE.DoubleSide : THREE.FrontSide });
    } else {
      m = new THREE.MeshStandardMaterial({ vertexColors: true, map: base.map, roughness: base.roughness, metalness: 0,
        side: base.side, alphaTest: base.alphaTest, bumpMap: leaves && !lowSpec ? base.bumpMap : null, bumpScale: base.bumpScale });
      m.name = `${base.name}-canopy`;
    }
    confidence?.patch(m);
    if (leaves) patchTufts(m);
    if (leaves && !depth) patchLeafSoft(m, { lowSpec });   // T-4147, as the grown trees' own leaves
    patchCanopy(m, band, { leaves, depth });
    own.add(m);
    return m;
  };
  const mats = {
    far: { wood: make(woodMat, false, bandFar), leaves: make(leafMat, true, bandFar),
      woodDepth: make(woodMat, false, bandFar, true), leavesDepth: make(leafMat, true, bandFar, true) },
    distant: { leaves: make(leafMat, true, bandDistant) },
  };
  {
    const leaves = templates[0].levels.distant.leaves;
    const bare = !leaves || !(leaves.index ? leaves.index.count : leaves.attributes.position?.count);
    const mat = new THREE.MeshStandardMaterial({ color: massColour(bare ? woodMat : leafMat,
      bare ? templates[0].levels.distant.wood : leaves, bare), roughness: 1, metalness: 0 });
    mat.name = 'street-canopy-blob';
    confidence?.patch(mat);
    patchCanopy(mat, bandBlob, { leaves: true });
    own.add(mat);
    mats.blob = mat;
  }

  // Each tree's matrix, by the rule the core's wood stands a stem with (tree-instances.js stemOf).
  const sink = spec.sinkM ?? 0.2;
  const items = rows.map((r, i) => ({ r, i, v: ((r.variant ?? 0) % nv + nv) % nv }));
  items.sort((a, b) => a.v - b.v || a.i - b.i);
  const N = items.length;
  const matrices = new Float32Array(N * 16);
  const state = new Float32Array(N);
  const at = new Float32Array(N * 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3(), scl = new THREE.Vector3();
  // T-4009: the slots' rows and variants as two typed arrays, not an object a tree.
  const rowOf = new Int32Array(N), variantOf = new Uint8Array(N);
  items.forEach((it, k) => {
    const { r } = it;
    rowOf[k] = it.i; variantOf[k] = it.v;
    const x = r.e, z = -r.n, y = r.y ?? 0;
    const s = stemOf(spec, x, z, r.scale);
    const k0 = s.h / templates[it.v].H;
    q.setFromAxisAngle(up, s.turn);
    pos.set(x, y - sink * k0, z);
    const w = k0 * (0.92 + s.pick * 0.16);
    scl.set(w, k0, w);
    m.compose(pos, q, scl).toArray(matrices, k * 16);
    at[k * 3] = x; at[k * 3 + 1] = y; at[k * 3 + 2] = z;
    it.k = k;
  });
  // Contiguous runs per variant.
  const byVariant = [];
  for (const it of items) (byVariant[it.v] ??= { start: it.k, count: 0 }).count++;
  items.length = 0;
  stats.trees = N;

  const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  // A geometry the instance attribute is added to: share the template's buffers.
  const withState = (g, stateAttr) => {
    const out = new THREE.BufferGeometry();
    for (const [key, a] of Object.entries(g.attributes)) out.setAttribute(key, a);
    out.setIndex(g.index);
    out.setAttribute('aCanopy', stateAttr);
    out.boundingBox = g.boundingBox; out.boundingSphere = g.boundingSphere;
    return out;
  };
  const sphereOf = (start, count, pad) => {
    const box = new THREE.Box3();
    for (let k = start; k < start + count; k++) box.expandByPoint(pos.set(at[k * 3], at[k * 3 + 1], at[k * 3 + 2]));
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    sphere.radius += pad;
    return sphere;
  };

  // T-4009 (the owner's iPhone, 1871): the cells were a Map of string keys to arrays, with an
  // object a cell, per set and per variant: some 125,000 arrays and 380,000 objects of a phone's
  // script heap for 86,000 trees. Now each index is four typed arrays: the cells in the order they
  // were first met (so every fill copies the same trees in the same order), each cell's slots in a
  // run of `order`, and the cells' keys sorted for a binary search by (i, j).
  const cellIndex = (start, count, cellM) => {
    const keyOf = (k) => (Math.floor(at[k * 3] / cellM) + 32768) * 65536 + (Math.floor(at[k * 3 + 2] / cellM) + 32768);
    const first = new Map();
    const cellOfSlot = new Int32Array(count);
    for (let k = start; k < start + count; k++) {
      const key = keyOf(k);
      let c = first.get(key);
      if (c === undefined) first.set(key, c = first.size);
      cellOfSlot[k - start] = c;
    }
    const n = first.size;
    const keys = new Float64Array(n);
    for (const [key, c] of first) keys[c] = key;
    first.clear();
    const begin = new Int32Array(n + 1);
    for (let t = 0; t < count; t++) begin[cellOfSlot[t] + 1]++;
    for (let c = 0; c < n; c++) begin[c + 1] += begin[c];
    const fillAt = begin.slice(0, n), order = new Int32Array(count);
    for (let t = 0; t < count; t++) order[fillAt[cellOfSlot[t]]++] = start + t;
    const sorted = Int32Array.from({ length: n }, (_, c) => c).sort((a, b) => keys[a] - keys[b]);
    const sortedKeys = Float64Array.from(sorted, (c) => keys[c]);
    const find = (i, j) => {
      const key = (i + 32768) * 65536 + (j + 32768);
      let lo = 0, hi = n - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1, v = sortedKeys[mid];
        if (v === key) return sorted[mid];
        if (v < key) lo = mid + 1; else hi = mid - 1;
      }
      return -1;
    };
    const ci = (c) => Math.floor(keys[c] / 65536) - 32768, cj = (c) => (keys[c] % 65536) - 32768;
    return { n, begin, order, find, x: (c) => (ci(c) + 0.5) * cellM, z: (c) => (cj(c) + 0.5) * cellM };
  };

  // THE SETS. Each level's draws hold their own copy of the matrices and states of the trees within
  // their reach (`slot` says whose), refilled from a grid of `cellM` cells when the eye has moved
  // `step`; a draw draws `count`, so what is counted is what is in reach (the shader trims the band's
  // edges to the metre). `far`: the far crown, wood and leaves, one pair of draws per variant, the
  // sun's pass too; `distant`: its leaves, one draw per variant; `blob`: the mass, one draw.
  // T-4009 (the owner's phone, 1871): each set held room for every tree of its kind, matrices and
  // states, on the page and again on the GPU (86,000 trees, about 30 MB in all), to draw the few
  // hundred in reach. A set now holds room for the most a fill can take: the trees of the cells in
  // the square round any cell the eye can stand in, out to the fill's own radius (a square bounds
  // the fill's disc), counted from above over a coarse summed grid. The same trees are drawn, in the same order.
  const capacityOf = (cells, radius, cellM, step, count) => {
    if (!cells.n) return 1;
    const r = radius + cellM * Math.SQRT1_2 + step;
    const span = Math.ceil(r / cellM) + 1;
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (let c = 0; c < cells.n; c++) {
      const i = Math.round(cells.x(c) / cellM - 0.5), j = Math.round(cells.z(c) / cellM - 0.5);
      if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
    }
    const w = i1 - i0 + 1, h = j1 - j0 + 1;
    // A reach wider than the planted field takes every tree (a desktop's unbounded blob).
    if (2 * span + 1 >= w && 2 * span + 1 >= h) return count;
    // Counted in blocks of about a quarter of the reach, so the grid stays small (a whole-field
    // grid of cells is megabytes a set, thrown away at once): a fill's square of 2 span + 1 cells
    // lies inside K blocks a side, so the most trees in any K x K blocks bounds it from above.
    const B = Math.max(1, Math.floor(span / 4));
    const K = Math.floor((2 * span) / B) + 2;
    const bw = Math.ceil(w / B), bh = Math.ceil(h / B);
    if (bw * bh > 250_000) return count;
    const sum = new Uint32Array((bw + 1) * (bh + 1));
    for (let c = 0; c < cells.n; c++) {
      const i = Math.floor((Math.round(cells.x(c) / cellM - 0.5) - i0) / B);
      const j = Math.floor((Math.round(cells.z(c) / cellM - 0.5) - j0) / B);
      sum[(j + 1) * (bw + 1) + (i + 1)] += cells.begin[c + 1] - cells.begin[c];
    }
    for (let j = 1; j <= bh; j++) for (let i = 1; i <= bw; i++) {
      const k = j * (bw + 1) + i;
      sum[k] += sum[k - 1] + sum[k - (bw + 1)] - sum[k - (bw + 1) - 1];
    }
    const at = (i, j) => sum[Math.min(bh, Math.max(0, j)) * (bw + 1) + Math.min(bw, Math.max(0, i))];
    let most = 0;
    for (let j = 1 - K; j <= bh; j++) for (let i = 1 - K; i <= bw; i++) {
      const v = at(i + K, j + K) - at(i, j + K) - at(i + K, j) + at(i, j);
      if (v > most) most = v;
    }
    return Math.max(1, Math.min(count, most));
  };
  const sets = [];
  const makeSet = (level, start, count, radius, cellM, step) => {
    const cells = cellIndex(start, count, cellM);
    const room = capacityOf(cells, radius, cellM, step, count);
    const set = { level, radius, cellM, step, cells, room,
      matrices: new Float32Array(room * 16), state: new Float32Array(room), slot: new Int32Array(room),
    filled: 0, meshes: [], perTree: 0, last: null };
    set.matrixAttr = new THREE.InstancedBufferAttribute(set.matrices, 16);
    set.stateAttr = new THREE.InstancedBufferAttribute(set.state, 1);
    set.matrixAttr.setUsage(THREE.DynamicDrawUsage); set.stateAttr.setUsage(THREE.DynamicDrawUsage);
    sets.push(set);
    return set;
  };
  const addMesh = (set, geometry, material, name, start, count, cast, depth) => {
    const mesh = new THREE.InstancedMesh(geometry, material, 1);
    mesh.instanceMatrix = set.matrixAttr;
    mesh.name = name;
    mesh.boundingSphere = sphereOf(start, count, 30);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    if (cast && depth) mesh.customDepthMaterial = depth;
    mesh.count = 0; mesh.visible = false;
    mesh.userData.perTree = tris(geometry);
    mesh.userData.triangles = 0;
    set.meshes.push(mesh);
    group.add(mesh);
  };
  const reachM = reachFor, blobFrom = blobAt;
  for (let v = 0; v < nv; v++) {
    const run = byVariant[v];
    if (!run) continue;
    const far = makeSet('far', run.start, run.count, rings.far, FAR_CELL_M, FAR_STEP_M);
    for (const part of ['wood', 'leaves']) {
      addMesh(far, withState(templates[v].levels.far[part], far.stateAttr), mats.far[part], `street-canopy-far-${part}`,
        run.start, run.count, castShadow, mats.far[`${part}Depth`]);
    }
    if (blobFrom > rings.far) {
      const dist = makeSet('distant', run.start, run.count, blobFrom, DISTANT_CELL_M, DISTANT_STEP_M);
      addMesh(dist, withState(templates[v].levels.distant.leaves, dist.stateAttr), mats.distant.leaves,
        'street-canopy-distant-leaves', run.start, run.count, false);
    }
  }
  if (reachM > blobFrom) {
    const set = makeSet('blob', 0, N, reachM, DISTANT_CELL_M, DISTANT_STEP_M);
    addMesh(set, blobGeometry(templates[0], set.stateAttr), mats.blob, 'street-canopy-blob', 0, N, false);
  }

  const fill = (set, eye) => {
    if (set.last && (set.last.x - eye.x) ** 2 + (set.last.z - eye.z) ** 2 < set.step ** 2) return false;
    set.last = { x: eye.x, z: eye.z };
    const r = set.radius + set.cellM * Math.SQRT1_2 + set.step;
    let n = 0;
    const cells = set.cells;
    const take = (c) => {
      for (let t = cells.begin[c], end = cells.begin[c + 1]; t < end && n < set.room; t++) {
        const k = cells.order[t];
        set.matrices.set(matrices.subarray(k * 16, k * 16 + 16), n * 16);
        set.state[n] = state[k]; set.slot[n] = k; n++;
      }
    };
    const span = Math.ceil(r / set.cellM);
    if ((2 * span + 1) ** 2 < cells.n) {
      const ci = Math.floor(eye.x / set.cellM), cj = Math.floor(eye.z / set.cellM);
      for (let i = ci - span; i <= ci + span; i++) {
        for (let j = cj - span; j <= cj + span; j++) {
          const c = cells.find(i, j);
          if (c >= 0 && ((i + 0.5) * set.cellM - eye.x) ** 2 + ((j + 0.5) * set.cellM - eye.z) ** 2 <= r * r) take(c);
        }
      }
    } else {
      for (let c = 0; c < cells.n; c++) if ((cells.x(c) - eye.x) ** 2 + (cells.z(c) - eye.z) ** 2 <= r * r) take(c);
    }
    set.filled = n;
    for (const mesh of set.meshes) {
      mesh.count = n; mesh.visible = n > 0;
      mesh.userData.triangles = mesh.userData.perTree * n;
    }
    // Upload only what is drawn: a whole set is megabytes, its reach a few hundred trees.
    set.matrixAttr.clearUpdateRanges(); set.matrixAttr.addUpdateRange(0, Math.max(1, n) * 16);
    set.stateAttr.clearUpdateRanges(); set.stateAttr.addUpdateRange(0, Math.max(1, n));
    set.matrixAttr.needsUpdate = true; set.stateAttr.needsUpdate = true;
    return true;
  };

  const update = (eye) => {
    if (!eye) return;
    uniforms.uCanopyEye.value.set(eye.x, eye.y, eye.z);
    let moved = false;
    for (const set of sets) moved = fill(set, eye) || moved;
    if (!moved) return;
    let draws = 0, triangles = 0, near = 0;
    for (const mesh of group.children) if (mesh.visible) { draws++; triangles += mesh.userData.triangles ?? 0; }
    for (const set of sets) if (set.level === 'far') near += set.filled;
    stats.drawCalls = draws; stats.triangles = triangles; stats.built = near;
  };

  // The spatial index for `nearest`: 50 m cells of the trees' slots.
  const CELL = 50;
  const cells = cellIndex(0, N, CELL);
  /** The slots of the `limit` trees nearest (x, z) within `radius`, nearest first. */
  const nearest = (x, z, radius, limit) => {
    const found = [];
    const r2 = radius * radius;
    for (let i = Math.floor((x - radius) / CELL); i <= Math.floor((x + radius) / CELL); i++) {
      for (let j = Math.floor((z - radius) / CELL); j <= Math.floor((z + radius) / CELL); j++) {
        const c = cells.find(i, j);
        if (c < 0) continue;
        for (let t = cells.begin[c], end = cells.begin[c + 1]; t < end; t++) {
          const k = cells.order[t];
          const d = (at[k * 3] - x) ** 2 + (at[k * 3 + 2] - z) ** 2;
          if (d <= r2) found.push([d, k]);
        }
      }
    }
    found.sort((a, b) => a[0] - b[0]);
    return found.slice(0, limit).map((f) => f[1]);
  };
  const row = (k) => {
    if (!(k >= 0 && k < N)) return null;
    const r = rows[rowOf[k]];
    return { e: r.e, n: r.n, species: r.species, scale: r.scale, young: r.young, yard: r.yard,
      slot: k, x: at[k * 3], y: at[k * 3 + 1], z: at[k * 3 + 2], variant: variantOf[k] };
  };
  let dirty = false;
  const setPooled = (k, on) => {
    const s = state[k];
    const was = Math.floor(s / 2) % 2 === 1;
    if (was === !!on) return;
    state[k] = s + (on ? 2 : -2);
    stats.pooled += on ? 1 : -1;
    dirty = true;
  };
  const flush = () => {
    if (!dirty) return;
    dirty = false;
    for (const set of sets) {
      for (let n = 0; n < set.filled; n++) set.state[n] = state[set.slot[n]];
      set.stateAttr.clearUpdateRanges(); set.stateAttr.addUpdateRange(0, Math.max(1, set.filled));
      set.stateAttr.needsUpdate = true;
    }
  };

  let bareAt = -Infinity, bareTimer = null, bareTest = null;
  const applyBare = () => {
    bareTimer = null;
    bareAt = performance.now();
    let bare = 0;
    for (let k = 0; k < N; k++) {
      const b = bareTest ? !!bareTest(at[k * 3], -at[k * 3 + 2]) : false;
      const s = state[k], was = s % 2 === 1;
      if (b) bare++;
      if (b !== was) { state[k] = s + (b ? 1 : -1); dirty = true; }
    }
    stats.bare = bare;
    flush();
  };
  /** The fire's bare (street-trees.js setBurnt): `test(e, n)` true where it has been through. */
  const setBare = (test) => {
    bareTest = typeof test === 'function' ? test : null;
    if (!bareTest) { if (bareTimer) clearTimeout(bareTimer); applyBare(); return; }
    const wait = BARE_EVERY_MS - (performance.now() - bareAt);
    if (wait <= 0) applyBare();
    else if (!bareTimer) bareTimer = setTimeout(applyBare, wait);
  };

  const dispose = () => {
    if (bareTimer) clearTimeout(bareTimer);
    for (const set of sets) for (const mesh of set.meshes) { group.remove(mesh); mesh.geometry.dispose(); mesh.dispose?.(); }
    for (const mat of own) mat.dispose();
    group.clear();
  };
  return { group, stats, update, setBare, nearest, row, setPooled, flush, dispose, uniforms };
}
