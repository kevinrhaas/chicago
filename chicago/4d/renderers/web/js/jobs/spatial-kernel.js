/**
 * spatial-batch.js's triangle partition as a pure typed-array kernel (T-2599, the
 * first piece of T-2556's job system).
 *
 * It imports nothing, so a module worker can run it without the page's import map,
 * which some browsers do not apply inside a worker. Arrays in, arrays out: the main
 * thread wraps the result in `BufferGeometry` and the worker never sees three.
 *
 * **It is the partition `spatialPieces` always made, byte for byte**, and both
 * paths call it, so there is one partition and not two to keep in step. Whole
 * triangles go to a cell by their centre — the centre summed in corner order and
 * divided by three, exactly as before — cells come out in the order their first
 * triangle appears, an indexed piece keeps each vertex where it first appears in
 * the cell, and a piece's index is 16-bit unless a local index reaches 65535
 * (three's own `setIndex` rule). `tools/check_spatial_batch.mjs` holds it to the
 * implementation it replaced, on fixtures and on random geometry.
 */

// three's `denormalize` divisors; a signed type also clamps at -1.
const DENORMALIZE = new Map([
  [Uint32Array, [4294967295.0, false]], [Uint16Array, [65535.0, false]], [Uint8Array, [255.0, false]],
  [Int32Array, [2147483647.0, true]], [Int16Array, [32767.0, true]], [Int8Array, [127.0, true]],
]);

/** three's `denormalize`, so a normalized position is read as `getX` reads it. */
function reader(array, normalized) {
  if (!normalized || array.constructor === Float32Array) return (v) => v;
  const entry = DENORMALIZE.get(array.constructor);
  if (!entry) throw new Error('partitionTriangles: unsupported normalized position type');
  const [divisor, signed] = entry;
  return signed ? (v) => Math.max(v / divisor, -1) : (v) => v / divisor;
}

/**
 * @param {object} job
 * @param {{name: string, array: ArrayLike<number>, itemSize: number}[]} job.attributes
 * @param {number} job.positionAt   which of `attributes` is the position
 * @param {boolean} [job.positionNormalized]
 * @param {Uint16Array|Uint32Array|null} job.index
 * @param {number} job.count         index count, or position count when unindexed
 * @param {number} job.cellM
 * @param {number} job.heightM
 * @returns {{pieces: {arrays: ArrayLike<number>[], index: Uint16Array|Uint32Array|null}[]}}
 *          each piece's `arrays` in the order of `attributes`
 */
export function partitionTriangles({ attributes, positionAt, positionNormalized = false,
  index = null, count, cellM, heightM }) {
  const { array: pos, itemSize: ps } = attributes[positionAt];
  const read = reader(pos, positionNormalized);
  const chunks = new Map();
  for (let i = 0; i < count; i += 3) {
    const a = index ? index[i] : i;
    const b = index ? index[i + 1] : i + 1;
    const c = index ? index[i + 2] : i + 2;
    const x = (((0 + read(pos[a * ps])) + read(pos[b * ps])) + read(pos[c * ps])) / 3;
    const z = (((0 + read(pos[a * ps + 2])) + read(pos[b * ps + 2])) + read(pos[c * ps + 2])) / 3;
    const y = (((0 + read(pos[a * ps + 1])) + read(pos[b * ps + 1])) + read(pos[c * ps + 1])) / 3;
    const key = `${Math.floor(x / cellM)}:${Math.floor(z / cellM)}:${Math.floor(y / heightM)}`;
    let chunk = chunks.get(key);
    if (!chunk) { chunk = []; chunks.set(key, chunk); }
    chunk.push(a, b, c);
  }

  // An indexed piece takes each vertex once, where it first appears in the cell.
  // `seen` stamps a vertex with the cell that last took it, so no per-cell reset.
  const vertices = index ? Math.ceil(pos.length / ps) : 0;
  const seen = index ? new Int32Array(vertices).fill(-1) : null;
  const local = index ? new Uint32Array(vertices) : null;
  const pieces = [];
  let cell = 0;
  for (const ids of chunks.values()) {
    let unique = ids;
    let pieceIndex = null;
    if (index) {
      unique = [];
      for (const id of ids) {
        if (seen[id] !== cell) { seen[id] = cell; local[id] = unique.length; unique.push(id); }
      }
      pieceIndex = new (unique.length - 1 >= 65535 ? Uint32Array : Uint16Array)(ids.length);
      for (let i = 0; i < ids.length; i++) pieceIndex[i] = local[ids[i]];
    }
    const arrays = attributes.map(({ array, itemSize }) => {
      const data = new array.constructor(unique.length * itemSize);
      for (let i = 0; i < unique.length; i++) {
        const from = unique[i] * itemSize;
        for (let k = 0; k < itemSize; k++) data[i * itemSize + k] = array[from + k];
      }
      return data;
    });
    pieces.push({ arrays, index: pieceIndex });
    cell++;
  }
  return { pieces };
}

/**
 * T-4163 follow-up (2026-12-13, the 32-bit browser check, 1871): THE SAME PARTITION, PACKED.
 * `partitionTriangles` answers with one small set of arrays per cell, and 1871's distant ground
 * is 61,379 cells: the worker built it from a string key and a JS array of numbers per triangle,
 * and the page then held 61,379 geometries' worth of arrays and objects beside the ground they
 * were cut from and the batch they were copied into, the tallest moment of the load on Bill's
 * 32-bit browser. This answers with ONE array per attribute (and one index) holding every piece
 * end to end, in the same order, with each piece's start and count: the pieces `partitionTriangles`
 * makes, value for value (a piece's index values are its own local ones, as there), laid out
 * contiguously. Its working memory is typed arrays, a few bytes a triangle and a vertex. The index
 * is 16-bit unless some piece's local index reaches 65535, as a piece's own would be.
 * `tools/check_spatial_batch.mjs` holds the batch made from it to the batch made from the pieces.
 *
 * @returns {{cells: number, arrays: ArrayLike<number>[], index: Uint16Array|Uint32Array|null,
 *   vStart: Uint32Array, vCount: Uint32Array, iStart: Uint32Array|null, iCount: Uint32Array|null}}
 */
export function partitionTrianglesPacked({ attributes, positionAt, positionNormalized = false,
  index = null, count, cellM, heightM }) {
  const { array: pos, itemSize: ps } = attributes[positionAt];
  const read = reader(pos, positionNormalized);
  const tris = count / 3;
  // A triangle's cell, numbered in the order cells first appear (the Map order above). Nested
  // maps on the three integer coordinates group exactly as the joined string key does: equal
  // floors, -0 with 0, and NaN with NaN (SameValueZero), as `${}` prints them.
  const triCell = new Uint32Array(tris);
  const cellOf = new Map();
  let cells = 0;
  for (let t = 0; t < tris; t++) {
    const i = t * 3;
    const a = index ? index[i] : i;
    const b = index ? index[i + 1] : i + 1;
    const c = index ? index[i + 2] : i + 2;
    const x = (((0 + read(pos[a * ps])) + read(pos[b * ps])) + read(pos[c * ps])) / 3;
    const z = (((0 + read(pos[a * ps + 2])) + read(pos[b * ps + 2])) + read(pos[c * ps + 2])) / 3;
    const y = (((0 + read(pos[a * ps + 1])) + read(pos[b * ps + 1])) + read(pos[c * ps + 1])) / 3;
    const ix = Math.floor(x / cellM), iz = Math.floor(z / cellM), iy = Math.floor(y / heightM);
    let byZ = cellOf.get(ix);
    if (!byZ) { byZ = new Map(); cellOf.set(ix, byZ); }
    let byY = byZ.get(iz);
    if (!byY) { byY = new Map(); byZ.set(iz, byY); }
    let cell = byY.get(iy);
    if (cell === undefined) { cell = cells++; byY.set(iy, cell); }
    triCell[t] = cell;
  }
  cellOf.clear();
  // The triangles grouped by cell, each cell's in their own order (a stable counting sort).
  const first = new Uint32Array(cells + 1);
  for (let t = 0; t < tris; t++) first[triCell[t] + 1]++;
  for (let k = 0; k < cells; k++) first[k + 1] += first[k];
  const order = new Uint32Array(tris);
  {
    const at = first.slice(0, cells);
    for (let t = 0; t < tris; t++) order[at[triCell[t]]++] = t;
  }
  const vCount = new Uint32Array(cells);
  const vStart = new Uint32Array(cells);
  const iCount = index ? new Uint32Array(cells) : null;
  const iStart = index ? new Uint32Array(cells) : null;
  const vertices = index ? Math.ceil(pos.length / ps) : 0;
  const seen = index ? new Int32Array(vertices).fill(-1) : null;
  let totalV = 0, totalI = 0, widest = 0;
  for (let k = 0; k < cells; k++) {
    let n = 0;
    if (index) {
      for (let j = first[k]; j < first[k + 1]; j++) {
        const i = order[j] * 3;
        for (let m = 0; m < 3; m++) { const id = index[i + m]; if (seen[id] !== k) { seen[id] = k; n++; } }
      }
      iStart[k] = totalI; iCount[k] = (first[k + 1] - first[k]) * 3; totalI += iCount[k];
    } else n = (first[k + 1] - first[k]) * 3;
    vStart[k] = totalV; vCount[k] = n; totalV += n;
    if (n > widest) widest = n;
  }
  const arrays = attributes.map(({ array, itemSize }) => new array.constructor(totalV * itemSize));
  const outIndex = index ? new (widest - 1 >= 65535 ? Uint32Array : Uint16Array)(totalI) : null;
  const local = index ? new Uint32Array(vertices) : null;
  if (seen) seen.fill(-1);
  const copy = (id, to) => {
    for (let a = 0; a < attributes.length; a++) {
      const { array, itemSize } = attributes[a];
      const out = arrays[a], from = id * itemSize, at = to * itemSize;
      for (let s = 0; s < itemSize; s++) out[at + s] = array[from + s];
    }
  };
  for (let k = 0; k < cells; k++) {
    let u = 0, w = index ? iStart[k] : 0;
    const base = vStart[k];
    for (let j = first[k]; j < first[k + 1]; j++) {
      const i = order[j] * 3;
      for (let m = 0; m < 3; m++) {
        const id = index ? index[i + m] : i + m;
        if (index) {
          if (seen[id] !== k) { seen[id] = k; local[id] = u; copy(id, base + u); u++; }
          outIndex[w++] = local[id];
        } else { copy(id, base + u); u++; }
      }
    }
  }
  return { cells, arrays, index: outIndex, vStart, vCount, iStart, iCount };
}

/**
 * A packed partition (above) as `partitionTriangles` answers it: one piece per cell, its arrays
 * views on the packed ones and its index typed as that piece's own would be. For the tools that
 * read a partition piece by piece (prebuild_layers.mjs keeps the yards' pieces in a file).
 */
export function piecesOfPacked({ cells, arrays, index, vStart, vCount, iStart, iCount }, itemSizes) {
  const pieces = [];
  for (let k = 0; k < cells; k++) {
    const own = arrays.map((a, i) => a.subarray(vStart[k] * itemSizes[i], (vStart[k] + vCount[k]) * itemSizes[i]));
    let pieceIndex = null;
    if (index) {
      const span = index.subarray(iStart[k], iStart[k] + iCount[k]);
      pieceIndex = vCount[k] - 1 >= 65535 ? Uint32Array.from(span) : Uint16Array.from(span);
    }
    pieces.push({ arrays: own, index: pieceIndex });
  }
  return { pieces };
}
