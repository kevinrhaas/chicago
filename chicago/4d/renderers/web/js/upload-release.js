/**
 * upload-release.js — a phone keeps the town on the GPU, not twice.
 *
 * T-2158. Every vertex three.js draws is held twice: once in the page, in the
 * typed array the layer built, and once on the GPU, where `bufferData` copied
 * it. The page copy is only read again by code that re-reads geometry — a
 * pick, the far merge, a layer that rewrites its own colours — and on 1835 it
 * came to about 360 MB of a phone tab that iOS kills at the end of the load.
 *
 * So on a phone, each listed layer lets go of the page copy the moment three
 * has uploaded it (`BufferAttribute.onUpload`, the hook three provides for
 * exactly this). Nothing on screen changes: the GPU buffer is the one that was
 * always drawn. What is kept is what something still reads:
 *
 *  - `position` (and the index) of a layer that answers a tap by raycasting
 *    the chunk's own triangles (and the uv and normal three would interpolate
 *    at the hit are set aside for the raycast — no pick reads them). Today no
 *    layer listed here does: the plank walks, fences and yard goods (T-2572)
 *    and the buildings' batches (T-2573) are picked by a one-pixel id pass on
 *    the GPU instead (gpu-pick.js), so they keep nothing;
 *  - any attribute uploaded as DYNAMIC, because its layer rewrites it (the
 *    frontage's far walk index, the horizon's timber), and the whole geometry
 *    of anything whose position is dynamic;
 *  - every bounding volume, computed before the position can go, so the
 *    frustum never needs it again — for a BatchedMesh that is each of its
 *    geometries' box and sphere too, which three computes lazily off the
 *    positions the first time an instance is culled or sorted, and which are
 *    then kept as float32 figures rather than objects (batch-bounds.js, T-3173);
 *  - a BatchedMesh index's element size, which three reads on every draw that
 *    culls: its array is swapped for an empty one of the same type, not dropped;
 *  - a geometry flagged `userData.rereadBeforeRelease`, which its layer will
 *    rebuild from its own arrays after this upload — the terrain's far base,
 *    which `batchDistantGround()` cuts into pieces once the frontage has
 *    protected it (T-2180). Its replacement is not flagged, so the next pass
 *    lets that one go as usual.
 *
 * The far merge reads chunk arrays to build a cluster; a cluster of released
 * chunks refuses and stays chunked (far-merge.js), which at `light` — the
 * phone's tier — never merges anything anyway.
 *
 * A lost WebGL context would need the page copies to re-upload. iOS drops a
 * context under memory pressure, so if one is lost after anything was let go,
 * the page reloads on restore rather than drawing nothing — once a session, and
 * never in a loop: crash-guard.js owns the context events (T-2547) and reads
 * `uploadReleaseState().attributes` to know whether a reload is needed.
 */

import * as THREE from 'three';
import { isSharedImage, retireSharedImage, sourceTextureSlots } from './shared-images.js';
import { compactBatchBounds } from './batch-bounds.js';

/** Layer → attributes it must keep for a tap. Unlisted layers keep nothing. */
export const RELEASE_KEEP = {
  terrain: [],
  trees: [],
  'street-trees': [],
  'yard-ground': [],
  streets: [],
  // Street-grid CPU ray picks keep positions and indices; other uploaded lanes can go.
  'street-grid': ['position', 'index'],
  // Front yards pick analytically; keep triangles for ordinary raycast compatibility.
  'front-yards': ['position', 'index'],
  // T-2572: picked on the GPU (gpu-pick.js), so their triangles go too.
  frontage: [],
  enclosures: [],
  yard: [],
  // T-2573: picked on the GPU too. The weathering handle rewrites the
  // buildings' INSTANCE colours, which are not vertex attributes (T-2568), and
  // no vertex colour reaches a batch (T-2570), so nothing is kept for it either.
  structures: [],
  // T-2775: the 1904 lakefront railway. Its pick marches the ray to the ground and
  // tests the strips' stations (railway.js), so no triangle is read back.
  railway: [],
  // Context streets have no triangle pick: context.js raycasts only its building meshes.
  'context:streets': [],
  // T-3407: the 1812 officers' garden picks its beds on their planes (gardens.js pickAt) and
  // swaps its plants' levels by geometry id, so no array is read back after upload.
  gardens: [],
  // T-3488: the 1904 back yards pick on their surfaces' planes, their doors' and posts' boxes
  // (back-yards.js pickAt), and swap their crop rows' levels by geometry id: nothing is read back.
  'back-yards': [],
  // T-3510: the 1812 crossing boats answer a tap by raycasting their merged hulls
  // (crossings.js pickAt), so their positions stay; colour, uv, normal and grade go.
  crossings: ['position'],
  // T-4001 (the owner's phone downtown in 1871, 2026-12-04): the 1871 city's page copies were
  // all kept (147 MB at spawn on a phone), because city-fire.js reads and writes the far forms',
  // fronts' and landmarks' positions and colours as the fire burns them (and reads the fronts'
  // normals), and a tap raycasts their triangles. Those four stay; the uvs, grades and photo
  // layers, which only the shaders read, go once uploaded.
  // T-4013: the shop-sign meshes keep their uvs too (KEEP_ONLY_WHERE below): the sign close-ups
  // (sign-closeups-1871.js) hide a board under its repaint by rewriting its uvs, and copy them.
  'context:1871': ['position', 'index', 'color', 'normal', 'uv'],
};

function dropArray() { this.array = null; }
/** A BatchedMesh reads `index.array.BYTES_PER_ELEMENT` to place its multi-draw. */
function emptyArray() { this.array = new this.array.constructor(0); }

/**
 * HARNESS ONLY: `?keep-geometry=1` uploads exactly as a phone does but keeps
 * the page arrays, because the smoke's probes read vertices back to check what
 * was laid. `tools/check_upload_release.mjs` boots without it and holds the
 * release itself to account: the arrays go, and picking and walking still work.
 */
const KEEP_ARRAYS = (() => {
  try { return new URLSearchParams(window.location.search).get('keep-geometry') === '1'; } catch { return false; }
})();

const census = { geometries: 0, attributes: 0, bytes: 0, keptForHarness: KEEP_ARRAYS,
  // T-2548: the buildings' source glTF geometry, and their decoded images.
  sources: 0, sourceBytes: 0, images: 0, imageBytes: 0,
  // T-2828: a GLB KTX2's transcoded levels, let go by texture residency once uploaded.
  compressed: 0, compressedBytes: 0,
  // T-3173: BatchedMesh geometry bounds moved into typed arrays (batch-bounds.js).
  boundsRows: 0, boundsBytes: 0,
  // T-4009: arrays let go and read back from the GPU when something asks (readBackLater).
  readBack: { held: 0, heldBytes: 0, reads: 0, readBytes: 0, dropped: 0, pinned: false, readers: {} } };

/** T-2828: texture-residency.js let go of one source's transcoded levels (`bytes`). */
export function noteReleasedLevels(bytes) {
  census.compressed += 1;
  census.compressedBytes += bytes;
}

/**
 * T-4036: canvas-release.js let go of one painted canvas (`bytes`) after its upload. Counted
 * as a let-go picture, so a lost context reloads the page on restore (crash-guard.js).
 */
export function noteReleasedPicture(bytes) {
  census.images += 1;
  census.imageBytes += bytes;
}

function release(attr, drop = dropArray) {
  if (!attr || !attr.array || attr.userData?.uploadReleased) return;
  if (attr.usage !== THREE.StaticDrawUsage) return;
  if (attr.isInterleavedBufferAttribute || attr.isInstancedBufferAttribute) return;
  attr.userData = attr.userData || {};
  attr.userData.uploadReleased = true;
  // What the GPU holds once the array is gone, at its own layout: a compact
  // attribute (T-2569) is not the float32 the meter would otherwise assume.
  attr.userData.uploadBytes = attr.array.byteLength;
  census.attributes += 1;
  census.bytes += attr.array.byteLength;
  if (!KEEP_ARRAYS) attr.onUpload(drop);
}

/**
 * T-4009 (the owner's phone, 1871, 2026-12-10: dead 24-76 s after ready, at the Water Tower and at
 * Clark & Lake, with no lost context). WHAT A LAYER KEEPS FOR A RARE READER IS READ BACK, NOT KEPT.
 * The 1871 city kept every position, index and colour (about 140 MB of a phone's page at spawn)
 * because the fire rewrites them when it burns (city-fire.js) and a tap raycasts its triangles —
 * a fire that a free walk never starts, and a tap that reads a handful of meshes. On a phone the
 * page copy now goes at upload like the rest, and the attribute's `array` becomes a getter: the
 * first read copies the buffer back off the GPU (WebGL2 getBufferSubData), whole and exact, and
 * from then on it is an ordinary array again. A tap's raycast lets its read-backs go again when
 * it returns (pickWithoutReleased); once the fire is lit, `pinReadBacks()` keeps every one read.
 * The context the buffers live in is handed over by `setReadBackContext(gl)` before anything
 * uploads; without one (a WebGL1 context, the harness's ?keep-geometry=1) arrays are kept as before.
 * Readers that only ask how big an array is go through `heldArray()`, which never reads back.
 */
let readBackGl = null;
let signBudget = 0;
let heldSigns = new WeakSet();
const readBackDebug = (() => {
  try { return new URLSearchParams(window.location.search).get('readback-debug') === '1'; } catch { return false; }
})();

/** The WebGL2 context the layers upload to; read-back is off without one. */
export function setReadBackContext(gl, { signBytes = 0 } = {}) {
  signBudget = signBytes;
  heldSigns = new WeakSet();
  readBackGl = gl && typeof gl.getBufferSubData === 'function' && typeof gl.COPY_READ_BUFFER === 'number' ? gl : null;
}

/** The fire has started: every array read back from here on stays read (the fire writes them). */
export function pinReadBacks() { census.readBack.pinned = true; }

/** An attribute's page array if it holds one now, without reading anything back. */
export function heldArray(attr) {
  const lazy = attr?.userData?.readBack;
  return lazy ? lazy.arr : (attr?.array ?? null);
}

function readerOf() {
  const stack = new Error().stack?.split('\n').slice(3, 7).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+/, '')) ?? [];
  return stack.join(' < ');
}

function readBackNow(lazy) {
  const gl = readBackGl;
  const out = new lazy.ctor(lazy.length);
  if (gl && !gl.isContextLost()) {
    gl.bindBuffer(gl.COPY_READ_BUFFER, lazy.buffer);
    gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, out);
    gl.bindBuffer(gl.COPY_READ_BUFFER, null);
  }
  const rb = census.readBack;
  rb.reads += 1; rb.readBytes += lazy.bytes;
  if (readBackDebug) { const who = readerOf(); rb.readers[who] = (rb.readers[who] ?? 0) + lazy.bytes; }
  return out;
}

function readBackLater(attr, isIndex) {
  if (!attr || attr.userData?.uploadReleased || !attr.array) return false;
  if (!readBackGl || KEEP_ARRAYS) return false;
  if (attr.usage !== THREE.StaticDrawUsage) return false;
  if (attr.isInterleavedBufferAttribute || attr.isInstancedBufferAttribute) return false;
  attr.userData = attr.userData || {};
  attr.userData.uploadReleased = true;
  attr.userData.uploadBytes = attr.array.byteLength;
  attr.onUpload(function readLater() {
    const gl = readBackGl;
    const buffer = gl?.getParameter(isIndex ? gl.ELEMENT_ARRAY_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING);
    const array = this.array;
    if (!buffer || !array) return;
    const lazy = { buffer, ctor: array.constructor, length: array.length, bytes: array.byteLength, arr: null };
    this.userData.readBack = lazy;
    Object.defineProperty(this, 'array', {
      configurable: true, enumerable: true,
      get() { if (lazy.arr === null) lazy.arr = readBackNow(lazy); return lazy.arr; },
      set(v) { lazy.arr = v; },
    });
    census.attributes += 1; census.bytes += lazy.bytes;
    census.readBack.held += 1; census.readBack.heldBytes += lazy.bytes;
  });
  // Already on the GPU (a layer uploaded before it was marked), the hook above would never run:
  // one element re-sent on the next draw runs it, with the attribute's buffer bound as it does.
  attr.addUpdateRange(0, Math.min(attr.itemSize || 1, attr.array.length));
  attr.needsUpdate = true;
  return true;
}

/** Let go again of what a short reader (a tap) read back; never once the fire is lit. */
function dropReadBacks(attrs) {
  if (census.readBack.pinned) return;
  for (const a of attrs) {
    const lazy = a.userData?.readBack;
    if (lazy && lazy.arr !== null) { lazy.arr = null; census.readBack.dropped += 1; }
  }
}

/**
 * T-4738: three's InstancedMesh.raycast reads every instance's matrix off the
 * page copy once a ray crosses the mesh's sphere (and it tests no far limit), so
 * after the release a ray cast over the whole scene threw in Matrix4.fromArray
 * (the review tool's waist-line probe beside Mr. Glessner's brougham crossed the
 * 1904 railway's). The railway answers a tap by marching to the ground
 * (railway.js pickAt), never by these matrices, so a released mesh meets no ray.
 */
function releasedMatrixRaycast(raycaster, intersects) {
  if (this.instanceMatrix?.array) THREE.InstancedMesh.prototype.raycast.call(this, raycaster, intersects);
}

/** Railway alone opts in after its last matrix write. Shared near/far users
 * must all have full-capacity bounds before the shared upload array can go. */
function markRailwayStaticMatrices(layer) {
  if (layer.name !== 'railway') return;
  const users = new Map();
  layer.traverse(o => {
    const a = o.instanceMatrix;
    if (!o.isInstancedMesh || !a?.array
      || a.itemSize !== 16 || a.usage !== THREE.StaticDrawUsage
      || !(a.array instanceof Float32Array) || !a.count || a.userData?.uploadReleased) return;
    if (!users.has(a)) users.set(a, []);
    users.get(a).push(o);
  });
  for (const [a, meshes] of users) {
    if (!meshes.every(m => m.userData.railwayStaticMatrix === true)) continue;
    a.userData = a.userData || {};
    a.userData.uploadReleased = true; a.userData.uploadBytes = a.array.byteLength;
    census.attributes += 1; census.bytes += a.array.byteLength;
    if (KEEP_ARRAYS) continue;
    const previousUpload = a.onUploadCallback;
    a.onUpload(function releaseRailwayMatrix() {
      // No future tier/count increase may lazily read a discarded matrix.
      const box = new THREE.Box3(), sphere = new THREE.Sphere();
      for (const mesh of meshes) {
        const count = mesh.count, oldBox = mesh.boundingBox, oldSphere = mesh.boundingSphere;
        if (oldBox) box.union(oldBox);
        if (oldSphere) sphere.union(oldSphere);
        try {
          mesh.count = this.count; mesh.boundingBox = null; mesh.boundingSphere = null;
          mesh.computeBoundingBox(); mesh.computeBoundingSphere();
          box.union(mesh.boundingBox); sphere.union(mesh.boundingSphere);
        } finally { mesh.count = count; mesh.boundingBox = oldBox; mesh.boundingSphere = oldSphere; }
      }
      // Preserve near/far's shared sphere and never shrink any previous bound.
      const sharedSphere = meshes.find(m => m.boundingSphere)?.boundingSphere ?? new THREE.Sphere();
      sharedSphere.copy(sphere);
      for (const mesh of meshes) {
        if (mesh.boundingBox) mesh.boundingBox.copy(box); else mesh.boundingBox = box.clone();
        mesh.boundingSphere = sharedSphere;
      }
      previousUpload.call(this);
      this.array = null;
      this.onUploadCallback = previousUpload;
      for (const mesh of meshes) mesh.raycast = releasedMatrixRaycast;
    });
  }
}

/** A geometry this pass will let go of; the others keep their arrays and are passed over. */
function releasable(o) {
  const geo = o.geometry;
  if (!geo || o.isInstancedMesh || geo.userData.uploadReleased) return false;
  if (geo.userData.rereadBeforeRelease) return false;
  const pos = geo.attributes.position;
  return !!pos && pos.usage === THREE.StaticDrawUsage;
}

/**
 * T-2646: the Confidence view's ghost pass reads which grades a geometry holds off its
 * `_confidence` channel; once the channel's page copy is gone, it reads the range kept here.
 */
function readConfidenceRange(geo, keep) {
  const conf = geo.attributes._confidence;
  if (!conf?.array || conf.itemSize !== 1 || keep.includes('_confidence')) return;
  // T-4164: a view on shared-ones.js's 1s says so (allOnes): its range is known unscanned.
  if (conf.count && conf.allOnes && conf.array?.length >= conf.count) { geo.userData.confidenceRange = [1, 1]; return; }
  let lo = Infinity, hi = -Infinity;
  if (!conf.isInterleavedBufferAttribute && !conf.normalized) {
    // T-4164: the plain array read straight (getX per value was ~0.9 s of 1871's first frame).
    const a = conf.array, end = Math.min(a.length, conf.count);
    for (let i = 0; i < end; i += 1) {
      const v = a[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  } else {
    for (let i = 0; i < conf.count; i += 1) {
      const v = conf.getX(i);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (conf.count && Number.isFinite(lo) && Number.isFinite(hi)) geo.userData.confidenceRange = [lo, hi];
}

/** T-4163: every attribute of the geometry is kept, read back off the GPU when asked (a desktop). */
const KEEP_ALL = Object.freeze({ includes: () => true, filter: () => KEEP_ALL });

function markObject(o, layerKeep, lazyKeep = false) {
  if (!releasable(o)) return;
  const geo = o.geometry;
  // T-4001: a geometry can keep less than its layer (the 1871 landmark grounds keep only
  // what their pick reads, though the fire needs the rest of the city's colours).
  const own = layerKeep === KEEP_ALL ? null : geo.userData.releaseKeep;
  const keep = own ? layerKeep.filter((a) => own.includes(a)) : layerKeep;
  geo.userData.uploadReleased = true;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  if (!geo.boundingBox) geo.computeBoundingBox();
  if (o.isBatchedMesh) batchBounds(o);
  census.geometries += 1;
  if (!geo.userData.confidenceRange) readConfidenceRange(geo, keep === KEEP_ALL ? [] : keep);
  // Close-up signs are read as the walker turns, even before the fire.
  // Getting their arrays back from a busy Intel GPU blocked whole frames.
  // Charge each source once, across all passes. Other geometry stays lazy.
  if (lazyKeep && signBudget > 0 && signMesh(o) && !heldSigns.has(geo)) {
    const arrays = new Set();
    for (const [name, attr] of [...Object.entries(geo.attributes), ['index', geo.index]]) {
      if (attr && keep.includes(name)) arrays.add(heldArray(attr.isInterleavedBufferAttribute ? attr.data : attr));
    }
    const bytes = [...arrays].reduce((n, a) => n + (a?.byteLength ?? 0), 0);
    if (bytes && bytes <= signBudget) {
      heldSigns.add(geo);
      signBudget -= bytes;
    }
  }
  const later = lazyKeep && !heldSigns.has(geo);
  for (const [attrName, attr] of Object.entries(geo.attributes)) {
    if (!keep.includes(attrName)) release(attr);
    else if (later) readBackLater(attr, false);
  }
  if (geo.index && !keep.includes('index')) release(geo.index, o.isBatchedMesh ? emptyArray : dropArray);
  else if (geo.index && later && !o.isBatchedMesh) readBackLater(geo.index, true);
  if (keep.includes('position')) pickWithoutReleased(o);
}

/**
 * T-4009: the phone's rolling stock and hulls. These templates belong to a single mount,
 * picked by car or vessel pose and never read back. Prepare the bare geometry before the
 * instance attributes go on. Later draws and tier changes rewrite the instances alone.
 */
export function prepareStaticTemplate(geometry) {
  const n = geometry.attributes.position.count;
  const attrs = Object.entries(geometry.attributes);
  if (geometry.index || !n || n > 65535 || geometry.userData.rereadBeforeRelease || geometry.userData.uploadReleased) return;
  if (attrs.some(([, a]) => a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute
    || a.usage !== THREE.StaticDrawUsage || a.count !== n || !(a.array instanceof Float32Array))) return;
  indexStaticCorners(geometry, attrs, n);
  markObject({ geometry }, []);
}

// Keep the builder's order of triangles, sharing a corner only where every float of
// every attribute agrees bit for bit, including the surface finish and face normal.
function indexStaticCorners(g, attrs, n) {
  const lanes = attrs.map(([name, a]) => ({ name, size: a.itemSize, normalized: a.normalized,
    words: new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length) }));
  // Hash the words into an open-addressed table as in landmarks.js indexedGround. Collisions
  // only cost an extra comparison. No tolerance or conversion through decimal strings.
  const hashes = new Uint32Array(n);
  for (const { words, size } of lanes) {
    for (let i = 0, k = 0; i < n; i++) {
      let h = hashes[i];
      for (let j = 0; j < size; j++) h = Math.imul(h ^ words[k++], 16777619);
      hashes[i] = h;
    }
  }
  const same = (i, j) => {
    for (const { words, size } of lanes) {
      for (let k = 0; k < size; k++) if (words[i * size + k] !== words[j * size + k]) return false;
    }
    return true;
  };
  let slots = 1;
  while (slots < n * 2) slots *= 2;
  const table = new Int32Array(slots).fill(-1);
  const first = new Uint16Array(n), index = new Uint16Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const h = hashes[i];
    let s = (h ^ (h >>> 16)) & (slots - 1);
    while (table[s] !== -1 && !same(i, first[table[s]])) s = (s + 1) & (slots - 1);
    if (table[s] === -1) { first[count] = i; table[s] = count++; }
    index[i] = table[s];
  }
  const stride = lanes.reduce((sum, a) => sum + 4 * a.size, 0);
  if (count * stride + index.byteLength >= n * stride) return;
  for (const { name, words, size, normalized } of lanes) {
    const dst = new Uint32Array(count * size);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < size; k++) dst[i * size + k] = words[first[i] * size + k];
    }
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(dst.buffer), size, normalized));
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
}

/** Mark one layer's geometries to let go of their page arrays once uploaded. */
/**
 * T-4009 (the owner's phone, 1871, 2026-12-06): an attribute a layer keeps for only some
 * of its objects. The fire reads a detail front's normals to cut its walls (city-fire.js
 * placeDetail) and no other 1871 normal: the far forms, landmarks, river front and
 * infrastructure kept 20-odd MB of normals on a phone for nothing.
 */
const signMesh = (o) => o.userData?.signRanges?.length > 0;
const KEEP_ONLY_WHERE = {
  // T-4013 (the formal 1871 city smoke, phone): the close-ups also copy a sign mesh's normals and
  // rewrite its uvs, so a sign mesh keeps both, read back off the GPU only when a board is near
  // (READ_BACK_LAYERS). Before this a phone threw at the first board and switched them off.
  'context:1871': {
    normal: (o) => o.userData?.contextTier === 'detail' || signMesh(o),
    uv: signMesh,
  },
};

/** T-4009: layers whose kept arrays are read back off the GPU when asked, not kept. */
const READ_BACK_LAYERS = new Set(['context:1871']);

function markLayer(layer, keep) {
  markRailwayStaticMatrices(layer);
  const only = KEEP_ONLY_WHERE[layer?.name];
  const lazy = READ_BACK_LAYERS.has(layer?.name);
  layer.traverse((o) => markObject(o, only ? keep.filter((a) => !only[a] || only[a](o)) : keep, lazy));
}

const _box = new THREE.Box3();
const _sphere = new THREE.Sphere();

/**
 * Every geometry of a batch has its box and sphere cached before its positions
 * can go: three computes them off the positions on first use (a cull, a sort,
 * the sun's cast test), and an instance first shown after the release would
 * otherwise read an array that is not there.
 */
function batchBounds(batch) {
  const n = batch._geometryCount ?? batch._geometryInfo?.length ?? 0;
  for (let id = 0; id < n; id += 1) {
    if (batch._geometryInfo?.[id]?.active === false) continue;
    batch.getBoundingBoxAt(id, _box);
    batch.getBoundingSphereAt(id, _sphere);
  }
  // T-3173: and then kept as figures in two typed arrays rather than a Box3 and a
  // Sphere apiece — about 20 MB of a phone's JS heap on /1904/ (batch-bounds.js).
  const rows = compactBatchBounds(batch);
  if (rows) { census.boundsRows += rows; census.boundsBytes += batch.userData.compactBounds.bytes; }
}

/** What three's raycast interpolates at a hit when the geometry carries it. */
const HIT_ATTRIBUTES = ['uv', 'uv1', 'uv2', 'uv3', 'normal'];

/**
 * A tap raycasts the chunk's own triangles, and three then interpolates the uv
 * and normal at the hit if the geometry carries them — reading arrays a phone
 * has let go of. No `pickAt` reads either (they resolve a hit by face and
 * point), so for the length of the raycast those attributes are set aside,
 * and put back before anything can draw.
 */
function pickWithoutReleased(o) {
  if (o.userData.uploadReleasedPick) return;
  o.userData.uploadReleasedPick = true;
  const raycast = o.raycast;
  o.raycast = function raycastReleased(raycaster, intersects) {
    const geo = this.geometry;
    const attrs = geo?.attributes;
    const aside = [];
    if (attrs) {
      for (const name of HIT_ATTRIBUTES) {
        if (attrs[name] && heldArray(attrs[name]) === null && !attrs[name].userData?.readBack) { aside.push([name, attrs[name]]); delete attrs[name]; }
      }
    }
    // T-4009: what this raycast reads back off the GPU is let go again when it returns.
    const unread = [];
    for (const a of [attrs?.position, geo?.index, ...HIT_ATTRIBUTES.map((n) => attrs?.[n])]) {
      if (a?.userData?.readBack && a.userData.readBack.arr === null) unread.push(a);
    }
    try {
      return raycast.call(this, raycaster, intersects);
    } finally {
      for (const [name, attr] of aside) attrs[name] = attr;
      if (unread.length) dropReadBacks(unread);
    }
  };
}

/**
 * T-4163 (the 1871 desktop memory row, 2026-12-12: 1,923 MB on dev against its 1,675 MB
 * ceiling). A DESKTOP READS BACK THE 1871 TOWN TOO, AND DROPS NOTHING. The desktop never let
 * go of a page array (only a memory-saving device does, above): at Full the 1871 context city,
 * the buildings' batches, the street trees and the ground held about 230 MB of them at spawn
 * that the GPU already had, read again only by a tap, the fire and a season change. A phone
 * lets all four go outright (RELEASE_KEEP), so nothing a desktop draws needs them every frame. Here every attribute and index of the listed layers goes to the read-back path
 * (`readBackLater`): its page copy is let go once uploaded and the first read copies the GPU's
 * buffer back, whole and exact, so whatever reads it (the fire, a pick, the season) gets the
 * same numbers as before. Nothing is released outright, so a desktop's frame is unchanged; a
 * geometry not yet drawn keeps its arrays until it is. Needs `setReadBackContext(gl)` first
 * (WebGL2); without it nothing is marked. `?readback=0` turns it off.
 */
export const DESKTOP_READ_BACK = ['context:1871', 'structures', 'street-trees', 'terrain'];

export function readBackAfterUpload(scene, names = DESKTOP_READ_BACK) {
  if (!readBackGl || KEEP_ARRAYS) return { ...census };
  for (const name of names) {
    const layer = scene.getObjectByName(name);
    if (layer) layer.traverse((o) => markObject(o, KEEP_ALL, true));
  }
  return { ...census };
}

/**
 * Mark every listed layer under `scene` to let go of its page arrays once they
 * are uploaded. Idempotent: a layer built later (the trees) is picked up by
 * calling it again, and a geometry already marked is passed over.
 */
export function releaseAfterUpload(scene, keepByLayer = RELEASE_KEEP) {
  for (const [name, keep] of Object.entries(keepByLayer)) {
    const layer = scene.getObjectByName(name);
    if (layer) markLayer(layer, keep);
  }
  return { ...census };
}

const _scissor = new THREE.Vector4();

const DRAWS = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'];
const MULTI_DRAWS = ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL',
  'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL'];
const noDraw = () => {};

/** Hold the context's draw calls (an own property over each); the returned call lifts them. */
function holdDraws(gl) {
  const held = [];
  const hold = (target, names) => {
    for (const name of names) {
      if (!target || typeof target[name] !== 'function') continue;
      held.push([target, name, Object.prototype.hasOwnProperty.call(target, name), target[name]]);
      target[name] = noDraw;
    }
  };
  hold(gl, DRAWS);
  hold(gl.getExtension('WEBGL_multi_draw'), MULTI_DRAWS);
  return () => {
    for (const [target, name, own, fn] of held.reverse()) {
      if (own) target[name] = fn; else delete target[name];
    }
  };
}

/**
 * HAND A LAYER TO THE GPU AS SOON AS IT IS BUILT, on a phone, so its page
 * arrays go while the next layer is still being laid rather than all at once
 * under the first frame — where every layer's page copy and its GPU copy were
 * alive together, which is the moment iOS killed the tab.
 *
 * The layer is rendered once, alone (siblings hidden, the lights kept, so the
 * programs are the ones the real frame uses), into one scissored pixel of the
 * canvas the loader still covers, with frustum culling off so every chunk that
 * is shown is uploaded, and with the sun's pass held so nothing else is drawn.
 * `hide(o)` keeps back what this tier never shows (the cross-street walks and
 * the woodpiles at `light`), so the GPU is not handed what it will never draw.
 * Everything touched is put back exactly as it was.
 *
 * T-2824. THE PASS UPLOADS AND DOES NOT DRAW. Every upload it exists for — the
 * buffers, the textures, the programs — happens before three's draw call, and the
 * draw itself never ran: with the sun's pass held, no shadow map exists yet, three
 * binds a colour texture to the `sampler2DShadow`, and every draw was refused
 * (GL_INVALID_OPERATION, 267 on a 1904 phone boot). Lending the sun a 1×1
 * comparing map let those draws through, and drawing every chunk unculled cost
 * +67-74 MB in the GPU process (SwiftShader, 1904 phone), still held once the
 * town had settled (docs/measurements/t-2824-boot-upload-pass.json). So the draw
 * calls are held for the length of the pass: the same uploads as before, no errors.
 */
export function uploadLayerNow(renderer, scene, camera, layer, { hide = () => false, only = null, lights = null, marked = false } = {}) {
  const keep = RELEASE_KEEP[layer?.name];
  if (!keep || !layer.visible) return;
  if (!marked) markLayer(layer, keep);
  const restore = [];
  // T-3728: a piece of the layer only (`uploadLayerSliced`), picked by a layer bit the
  // camera alone tests for this pass; the lights take the bit too, so the programs are
  // still the ones the real frame uses.
  const tagged = [];
  const mask = camera.layers.mask;
  if (only) {
    for (const o of [...only, ...(lights ?? [])]) {
      if (!o.layers.isEnabled(PIECE_LAYER)) { o.layers.enable(PIECE_LAYER); tagged.push(o); }
    }
    camera.layers.set(PIECE_LAYER);
  }
  for (const c of scene.children) {
    if (c !== layer && !c.isLight && !c.userData?.uploadLightRig && c.visible) { restore.push([c, 'visible', true]); c.visible = false; }
  }
  layer.traverse((o) => {
    if (o !== layer && o.visible && hide(o)) { restore.push([o, 'visible', true]); o.visible = false; }
    if (o.frustumCulled) { restore.push([o, 'frustumCulled', true]); o.frustumCulled = false; }
    if (o.isBatchedMesh && o.perObjectFrustumCulled) {
      restore.push([o, 'perObjectFrustumCulled', true]); o.perObjectFrustumCulled = false;
    }
  });
  const shadow = renderer.shadowMap;
  const auto = shadow.autoUpdate;
  const needs = shadow.needsUpdate;
  const scissorTest = renderer.getScissorTest();
  renderer.getScissor(_scissor);
  shadow.autoUpdate = false;
  shadow.needsUpdate = false;
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, 1, 1);
  const lift = holdDraws(renderer.getContext());
  try {
    renderer.render(scene, camera);
  } finally {
    lift();
    renderer.setScissor(_scissor);
    renderer.setScissorTest(scissorTest);
    shadow.autoUpdate = auto;
    shadow.needsUpdate = needs;
    for (const [o, key, value] of restore) o[key] = value;
    for (const o of tagged) o.layers.disable(PIECE_LAYER);
    camera.layers.mask = mask;
  }
}

/**
 * T-3728 (Bill's PC, 2026-11-23). ONE LAYER'S UPLOAD WAS ONE TASK: 2.55 s on the UHD 630,
 * 1.44 s of it the bounds `markLayer` computes off the positions before they can go, and
 * 0.97 s the pass above handing every buffer and texture to the driver at once. Nothing
 * can paint while either runs, so the boot stood still.
 *
 * So first the bounds, worked out in slices (`pause()` returns a promise when a yield is
 * due): the same box and sphere three would compute, figure for figure — a box is the
 * least and greatest of each axis whatever the order, and the sphere is centred on the box
 * and reaches the farthest vertex, as `computeBoundingSphere` has it (a geometry with
 * morph targets is left to three). A batch's geometries are each three's own, a few at a
 * time. Then the pass above runs once per piece of the layer, a piece being the drawables
 * whose page arrays come to about `pieceBytes`, re-sized so each takes about `pieceMs`,
 * with a yield between pieces. The same objects are uploaded, with the same programs, as
 * in one pass; every piece puts back everything it touched before the yield.
 */
export async function uploadLayerSliced(renderer, scene, camera, layer, {
  hide = () => false, pause = () => null, pieceBytes = 4 << 20, pieceMs = 40,
  maxPieceBytes = 64 << 20, afterPiece = pause,
} = {}) {
  const keep = RELEASE_KEEP[layer?.name];
  if (!keep || !layer.visible) return;
  const wait = async () => { const p = pause(); if (p) await p; };
  const objects = [];
  layer.traverse((o) => { if (releasable(o)) objects.push(o); });
  for (const o of objects) {
    if (!releasable(o)) continue;
    await sliceBounds(o.geometry, wait);
    if (o.isBatchedMesh) await sliceBatchBounds(o, wait);
    if (!o.geometry.userData.confidenceRange) readConfidenceRange(o.geometry, keep);
    await wait();
  }
  if (!layer.visible) return;
  markLayer(layer, keep);
  // What the pass would draw: shown, not held back by `hide`, and a drawable.
  const pieces = [];
  const walk = (o) => {
    if (!o.visible || (o !== layer && hide(o))) return;
    if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.geometry && o.layers.test(camera.layers)) pieces.push(o);
    for (const c of o.children) walk(c);
  };
  walk(layer);
  const lights = [];
  scene.traverse((o) => { if (o.isLight) lights.push(o); });
  // A single mesh is indivisible, so this caps the target, not the mesh.
  let budget = Math.min(maxPieceBytes, pieceBytes);
  // The Intel driver also receives instance buffers and pictures. Count
  // shared maps once for the layer, including any mesh carried to the next
  // piece. A single large mesh must still be admitted on its own.
  const maps = new Set();
  let pendingBytes = 0;
  for (let i = 0; i < pieces.length;) {
    const only = [];
    let bytes = 0;
    while (i < pieces.length && (only.length === 0 || bytes < budget)) {
      if (!pendingBytes) pendingBytes = pageBytes(pieces[i], maps);
      if (only.length && bytes + pendingBytes > maxPieceBytes) break;
      bytes += pendingBytes;
      pendingBytes = 0;
      only.push(pieces[i]);
      i += 1;
    }
    if (!layer.visible) return;
    const t0 = performance.now();
    // The full layer was marked once above, before its first piece.
    uploadLayerNow(renderer, scene, camera, layer, { hide, only, lights, marked: true });
    const ms = performance.now() - t0;
    if (bytes > 0 && ms > 0) budget = Math.min(maxPieceBytes, Math.max(Math.min(1 << 20, pieceBytes), bytes * pieceMs / ms));
    if (i < pieces.length) await afterPiece();
  }
}

/**
 * T-3728 (Bill's PC, 2026-11-23, second profile): the town's first frame still stood for
 * 1.0 s, handing the textures it was the first to draw to the driver (0.53 s of them) in
 * the frame. This is that frame's upload, made ahead while the loader covers the canvas:
 * one layer of the scene at a time, as the camera stands, culled as the frame culls it —
 * so what goes up is what the first frame would have sent, nothing more — drawn into one
 * held pixel as `uploadLayerNow` draws, with a yield between layers. A layer's programs
 * must be built already (main.js compiles them just before); nothing is let go here that
 * the settle passes did not already mark.
 */
export async function uploadSceneSliced(renderer, scene, camera, {
  pause = () => null, slicedLayer = null, maxPieceBytes = Infinity,
} = {}) {
  const gl = renderer.getContext();
  for (const layer of [...scene.children]) {
    // A dark fire rig still contributes to the shader key. Hiding it while
    // staging another layer built a second set of programs (1871, UHD 630).
    if (layer.isLight || layer.userData?.uploadLightRig || !layer.visible) continue;
    const pieces = layer === slicedLayer && maxPieceBytes > 0 && Number.isFinite(maxPieceBytes)
      ? viewPieces(layer, camera, maxPieceBytes) : null;
    for (let i = 0; i < (pieces?.length ?? 1); i++) {
      if (!layer.visible) break;
      uploadView(renderer, scene, camera, gl, layer, pieces, i);
      const p = pause(); if (p) await p;
    }
  }
}

// T-4833: the whole city is one layer. Price each shared picture once and
// let an indivisible mesh through on its own. Keep three's frustum tests,
// including per-instance culling, exactly as in the ordinary first frame.
function viewPieces(layer, camera, limit) {
  const maps = new Set(), pieces = [];
  let bytes = 0;
  layer.traverseVisible(o => {
    if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite) || !o.geometry || !o.layers.test(camera.layers)) return;
    const size = pageBytes(o, maps);
    if (!pieces.length || bytes + size > limit) {
      pieces.push([]);
      bytes = 0;
    }
    pieces.at(-1).push({ object: o, mask: 0 });
    bytes += size;
  });
  return pieces;
}

function uploadView(renderer, scene, camera, gl, layer, pieces, index) {
  const restore = [], masked = [];
  const shadow = renderer.shadowMap;
  const auto = shadow.autoUpdate, needs = shadow.needsUpdate, scissorTest = renderer.getScissorTest();
  renderer.getScissor(_scissor);
  let lift;
  try {
    for (const c of scene.children) {
      if (c !== layer && !c.isLight && !c.userData?.uploadLightRig && c.visible) { restore.push(c); c.visible = false; }
    }
    // A mesh can parent another mesh. Mask only its own draw, never its
    // children, the camera, or the lights that determine the shader key.
    if (pieces) for (const piece of pieces) {
      if (piece === pieces[index]) continue;
      for (const entry of piece) {
        entry.mask = entry.object.layers.mask;
        masked.push(entry);
        entry.object.layers.mask = 0;
      }
    }
    shadow.autoUpdate = false; shadow.needsUpdate = false;
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1);
    lift = holdDraws(gl);
    renderer.render(scene, camera);
  } finally {
    lift?.();
    for (const { object, mask } of masked) object.layers.mask = mask;
    for (const c of restore) c.visible = true;
    shadow.autoUpdate = auto; shadow.needsUpdate = needs;
    renderer.setScissor(_scissor); renderer.setScissorTest(scissorTest);
  }
}

// T-4808. The ordinary checkpoint can skip a paint when a submission
// returns quickly. On the River Settlement and fair arrivals that left
// several pieces in flight together, then a whole first view on one frame.
// Use a short, bounded GPU wait per piece. One mesh can exceed the target.
export function touchArrivalUploads(year, coarse, gl, paint) {
  if (!coarse || (year !== '1835' && year !== '1933')) return null;
  return {
    maxPieceBytes: 4 << 20,
    afterPiece: () => waitForGpu(gl, paint, 100),
  };
}

/**
 * Give uploads a chance to finish without blocking the page. A zero-timeout
 * probe after the paint usually suffices. Bound the wait if the driver stops
 * signalling, and always allow the paint even on a lost context.
 */
export async function waitForGpu(gl, paint, limitMs = 1500) {
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return paint();
  const deadline = performance.now() + limitMs;
  try {
    gl.flush();
    await paint();
    while (performance.now() < deadline && !gl.isContextLost()
        && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
      await new Promise(resolve => setTimeout(resolve, 8));
    }
  } finally {
    gl.deleteSync(fence);
  }
}

/** A layer bit no other pass sets (the Confidence view's ghosts are on 31). */
const PIECE_LAYER = 30;

/** What a drawable still holds in the page, priced for a piece; a small floor for each. */
function pageBytes(object, maps) {
  const geo = object.geometry;
  let bytes = 4096;
  const seen = new Set();
  for (const attr of [...Object.values(geo.attributes), geo.index, object.instanceMatrix, object.instanceColor]) {
    const array = heldArray(attr?.isInterleavedBufferAttribute ? attr.data : attr);
    if (array && !seen.has(array)) { seen.add(array); bytes += array.byteLength; }
  }
  for (const material of [].concat(object.material)) {
    if (!material) continue;
    for (const map of [material.map, material.normalMap, material.roughnessMap, material.alphaMap]) {
      if (!map || maps.has(map)) continue;
      maps.add(map);
      const image = map.image;
      if (map.isCompressedTexture) {
        for (const level of map.mipmaps ?? []) bytes += level.data?.byteLength ?? 0;
      } else if (image?.width && image.height) {
        bytes += image.data?.byteLength ?? image.width * image.height * 4;
      }
    }
  }
  return bytes;
}

const SLICE_VERTICES = 32768;
const _sv = new THREE.Vector3();

/** `computeBoundingBox` and `computeBoundingSphere`, the same figures, with a yield due now and then. */
async function sliceBounds(geo, wait) {
  if (geo.boundingBox && geo.boundingSphere) return;
  const pos = geo.attributes.position;
  if (!pos || pos.isGLBufferAttribute || geo.morphAttributes?.position || pos.count < SLICE_VERTICES) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    if (!geo.boundingBox) geo.computeBoundingBox();
    return;
  }
  const box = new THREE.Box3();
  for (let i = 0, n = pos.count; i < n; i += 1) {
    box.expandByPoint(_sv.fromBufferAttribute(pos, i));
    if (i % SLICE_VERTICES === SLICE_VERTICES - 1) await wait();
  }
  if (!geo.boundingSphere) {
    const center = box.getCenter(new THREE.Vector3());
    let maxRadiusSq = 0;
    for (let i = 0, n = pos.count; i < n; i += 1) {
      maxRadiusSq = Math.max(maxRadiusSq, center.distanceToSquared(_sv.fromBufferAttribute(pos, i)));
      if (i % SLICE_VERTICES === SLICE_VERTICES - 1) await wait();
    }
    // A frame drawn under a yield may have asked three for it meanwhile: the same figures.
    if (!geo.boundingSphere) geo.boundingSphere = new THREE.Sphere(center, Math.sqrt(maxRadiusSq));
  }
  if (!geo.boundingBox) geo.boundingBox = box;
}

/** Each geometry of a batch has three's own box and sphere cached, a few at a time. */
async function sliceBatchBounds(batch, wait) {
  if (batch.userData.compactBounds) return;
  const n = batch._geometryCount ?? batch._geometryInfo?.length ?? 0;
  for (let id = 0; id < n; id += 1) {
    if (batch._geometryInfo?.[id]?.active === false) continue;
    batch.getBoundingBoxAt(id, _box);
    batch.getBoundingSphereAt(id, _sphere);
    if (id % 64 === 63) await wait();
  }
}

/**
 * T-2548. A PHONE LETS GO OF EACH BUILDING'S SOURCE GEOMETRY ONCE ITS BATCH HOLDS
 * A COPY. `createBuildings` normalises every source mesh into a float32 copy in
 * the batch, and the source — the GLB's quantized, interleaved arrays — was then
 * kept in the registry for nothing but a detail rebuild: about 49 MB of the 1904
 * phone's ArrayBuffers, 12.5 MB of it Glessner's. The scene graph, materials and
 * textures stay (the batch draws with those textures, and the card reads the
 * record); the attributes and the index go. A released row is marked
 * `sourceReleased`, and a rebuild re-reads its GLB first (main.js, from the HTTP
 * cache). Idempotent: a row already released is passed over.
 */
export function releaseSources(registry) {
  for (const row of registry.values()) releaseSourceRow(row);
}

/**
 * One registry row's source geometry let go (releaseSources, one row). T-4132: the
 * buildings' build calls it as it finishes with each GLB, on a memory-saving device, so the
 * 1904 load never holds every source model beside its batches' copies. A GLB shared by
 * several rows must be let go only after the last of them is built (buildings.js counts).
 */
export function releaseSourceRow(row) {
  if (!row?.gltf || row.sourceReleased) return;
  const buffers = new Set();
  row.gltf.scene?.traverse((o) => {
    const geo = o.geometry;
    if (!geo) return;
    for (const attr of [...Object.values(geo.attributes), geo.index]) {
      const array = attr?.isInterleavedBufferAttribute ? attr.data.array : attr?.array;
      if (array?.buffer) buffers.add(array.buffer);
    }
    for (const name of Object.keys(geo.attributes)) geo.deleteAttribute(name);
    geo.setIndex(null);
    geo.dispose();
  });
  collapseScene(row);
  row.sourceReleased = true;
  census.sources += 1;
  for (const buffer of buffers) census.sourceBytes += buffer.byteLength;
}

/**
 * T-3173. A RELEASED ROW KEEPS ITS MATERIALS, NOT ITS NODE TREE. With the geometry
 * gone, the GLB's Object3D tree was still held twice per building (`gltf.scene`,
 * `gltf.scenes`, and `record.node` inside them): every node's matrices, children
 * arrays and `extras` userData, about 9 MB of the 1904 phone's JS heap for 411
 * structures. Nothing reads the tree once the batch is built — the card reads the
 * record's sidecar, and a detail rebuild re-reads a released row's GLB first
 * (main.js `rereadReleased`). What a retired gltf still owes is disposal of its
 * materials and the textures they reach (`disposeLoadedAsset`, which walks the
 * scene for them; the batches draw with those same materials). So the scene becomes
 * one plain node carrying the list — not an Object3D apiece, each of which is three
 * matrices and more — with a `traverse` that visits it: the same disposal, none of
 * the tree.
 */
function collapseScene(row) {
  const scene = row.gltf.scene;
  if (!scene || scene.collapsed) return;
  const requiredTextureSlots = [...sourceTextureSlots(scene)];
  const materials = new Set();
  scene.traverse((o) => {
    for (const material of (Array.isArray(o.material) ? o.material : [o.material])) if (material) materials.add(material);
  });
  const carrier = { material: [...materials] };
  const collapsed = { name: scene.name, collapsed: true, requiredTextureSlots, traverse(visit) { visit(carrier); } };
  row.gltf.scene = collapsed;
  if (Array.isArray(row.gltf.scenes)) row.gltf.scenes = [collapsed];
  row.node = null;
}

/**
 * T-2548. A PHONE CLOSES A BUILDING'S DECODED IMAGE ONCE THE GPU HOLDS IT. Three
 * keeps every `texture.image` (an ImageBitmap) after upload, so each picture a
 * house is painted with was held twice, decoded in the page and again on the GPU.
 *
 * Only an image that came out of a GLB through the shared-image cache is closed
 * (shared-images.js), and only when EVERY texture of the structures batch that
 * draws from it has its GPU texture and the source is uploaded — three uploads
 * once per source and sampler setup, and a second sampler on a source would
 * otherwise read a closed bitmap. The image also leaves the cache, so a GLB
 * parsed later (a detail rebuild) decodes its own copy rather than being handed
 * this closed one. Anything not yet uploaded is left open: nothing re-uploads a
 * building texture after the build, and a restored context needs the page back,
 * which crash-guard.js reloads for when the census counts a closed image.
 */
export function closeUploadedImages(group, renderer) {
  const bySource = new Map();
  group.traverse((o) => {
    // A shadow's own depth material can sample the same map with its own sampler.
    for (const material of [].concat(o.material ?? [], o.customDepthMaterial ?? [],
      o.customDistanceMaterial ?? [])) {
      for (const value of Object.values(material)) {
        if (!value?.isTexture || !value.source) continue;
        if (!bySource.has(value.source)) bySource.set(value.source, new Set());
        bySource.get(value.source).add(value);
      }
    }
  });
  const props = renderer.properties;
  for (const [source, textures] of bySource) {
    const image = source.data;
    if (typeof ImageBitmap === 'undefined' || !(image instanceof ImageBitmap)) continue;
    if (!isSharedImage(image)) continue;
    const uploaded = props.get(source).__version === source.version
      && [...textures].every((t) => props.get(t).__webglTexture !== undefined);
    if (!uploaded) continue;
    retireSharedImage(image);
    census.images += 1;
    census.imageBytes += image.width * image.height * 4;
    image.close();
  }
}

/** What has been marked so far — read by the harness, never by the scene. */
export function uploadReleaseState() { return { ...census }; }

/** One pixel stands in for a picture let go: a texture re-uploaded later draws flat, never fails. */
let stubPicture = null;

/**
 * THE 1871 PHONE LETS GO OF A LAYER'S PAINTED AND DECODED PICTURES ONCE THE GPU HOLDS THEM
 * (the owner's phone, 2026-12-02). The context city's facade kit, its sign atlases and stone
 * sheets, the railway's, lots' and trains' maps were each held twice, as a canvas or bitmap in
 * the page and as a texture on the GPU: about 80 MB in 1871, which no reading counted. Like
 * closeUploadedImages, a source goes only once every texture drawing from it is uploaded, its
 * picture is swapped for one pixel without a version bump (so nothing re-uploads), and the
 * census counts it, so a lost context reloads the page on restore (crash-guard.js).
 */
export function freeUploadedPictures(group, renderer) {
  if (!group || typeof document === 'undefined') return 0;
  const bySource = new Map();
  group.traverse((o) => {
    for (const material of [].concat(o.material ?? [], o.customDepthMaterial ?? [], o.customDistanceMaterial ?? [])) {
      for (const value of Object.values(material)) {
        if (!value?.isTexture || !value.source) continue;
        if (!bySource.has(value.source)) bySource.set(value.source, new Set());
        bySource.get(value.source).add(value);
      }
    }
  });
  const props = renderer.properties;
  let n = 0;
  for (const [source, textures] of bySource) {
    const image = source.data;
    const canvas = typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement;
    const bitmap = typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap && !isSharedImage(image);
    if ((!canvas && !bitmap) || image === stubPicture || image.width * image.height <= 1) continue;
    const uploaded = props.get(source).__version === source.version
      && [...textures].every((t) => props.get(t).__webglTexture !== undefined);
    if (!uploaded) continue;
    if (!stubPicture) { stubPicture = document.createElement('canvas'); stubPicture.width = 1; stubPicture.height = 1; }
    census.images += 1;
    census.imageBytes += image.width * image.height * 4;
    source.data = stubPicture;
    if (bitmap) image.close(); else { image.width = 1; image.height = 1; }
    n += 1;
  }
  return n;
}
