/** Pack the distant terrain's already sorted ghost indices into one submission.
 * Terrain's static spatial pieces all have identity instance transforms and no
 * instance paint. The sorted index stream keeps the winding, interpolated
 * grade, blend order and coverage of every triangle, including overlapping hills.
 * The ordinary/shadow lists and all other BatchedMeshes keep their own path.
 */
import * as THREE from 'three';

export function registerGhostGround(batch, sceneId) {
  if (String(sceneId) !== '1835' || !batch?.isBatchedMesh || !batch.userData.spatialBatch || batch._colorsTexture) return;
  const state = { geometry: batch.geometry, matrixVersion: batch._matricesTexture.version };
  batch.userData.useGhostGround = () => useGhostGround(batch, state);
}

function packedGround(state, index, batch) {
  const geometry = new THREE.BufferGeometry();
  const source = state.geometry;
  for (const [name, attr] of Object.entries(source.attributes)) geometry.setAttribute(name, attr);
  geometry.boundingBox = source.boundingBox;
  geometry.boundingSphere = source.boundingSphere;
  geometry.setIndex(new THREE.BufferAttribute(new index.array.constructor(index.count), 1)
    .setUsage(THREE.DynamicDrawUsage));
  // Positions and all other vertex attributes belong to the source geometry.
  // Dispose only the auxiliary element buffer and its VAOs.
  source.addEventListener('dispose', () => {
    geometry.attributes = {};
    geometry.dispose();
    delete batch.userData.useGhostGround;
  });
  return { geometry, starts: new Int32Array(batch._multiDrawStarts.length),
    counts: new Int32Array(batch._multiDrawCounts.length), n: -1, version: -1 };
}

function gather(packed, index, batch) {
  const n = batch._multiDrawCount;
  if (!n) return;
  const starts = batch._multiDrawStarts, counts = batch._multiDrawCounts;
  let same = n === packed.n && packed.version === index.version;
  for (let i = 0; same && i < n; i++) same = starts[i] === packed.starts[i] && counts[i] === packed.counts[i];
  if (!same) {
    const out = packed.geometry.index;
    const bpe = index.array.BYTES_PER_ELEMENT;
    let written = 0;
    for (let i = 0; i < n; i++) {
      const start = starts[i] / bpe, count = counts[i];
      // Most cells contain only a handful of triangles. Copy the indices without
      // allocating a typed-array view for every visible cell on a moving frame.
      for (let j = start, end = start + count; j < end; j++) out.array[written++] = index.array[j];
    }
    packed.starts.set(starts.subarray(0, n));
    packed.counts.set(counts.subarray(0, n));
    packed.n = n;
    packed.version = index.version;
    packed.written = written;
    out.clearUpdateRanges();
    out.addUpdateRange(0, written);
    out.needsUpdate = true;
  }
  starts[0] = 0;
  counts[0] = packed.written;
  batch._multiDrawCount = 1;
}

/** Called only while the ghost scene is drawn. Released phone CPU indices,
 * recoloured or moved instances and replaced geometries use the original path. */
function useGhostGround(batch, state) {
  if (state.geometry !== batch.geometry || state.matrixVersion !== batch._matricesTexture.version
      || batch._colorsTexture || batch.material.wireframe || !batch.sortObjects || !batch.perObjectFrustumCulled) return;
  const index = state.geometry.index;
  if (!index?.count || !index.array || index.array.length !== index.count) return;
  const packed = state.packed ??= packedGround(state, index, batch);
  const prepare = batch.onBeforeRender;
  let packedDrawList = false;
  batch.geometry = packed.geometry;
  batch.onBeforeRender = function(renderer, scene, camera, geometry, material, group) {
    prepare.call(this, renderer, scene, camera, state.geometry, material, group);
    packedDrawList = batch._multiDrawCount > 0;
    gather(packed, index, batch);
  };
  return () => {
    if (packedDrawList) {
      batch._multiDrawStarts[0] = packed.starts[0];
      batch._multiDrawCounts[0] = packed.counts[0];
      batch._multiDrawCount = packed.n;
    }
    batch.geometry = state.geometry;
    batch.onBeforeRender = prepare;
    batch._visibilityChanged = true;
  };
}
