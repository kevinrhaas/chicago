/**
 * split-long-edges.js — cut a mesh's over-long triangles into shorter ones,
 * crack-free, so the GPU can hold their depth steady (Kevin 2026-12-10).
 *
 * WHY. The lake and river were one two-triangle sheet 50 km across, and the
 * decimated ground keeps kilometre-long triangles where the land is flat (the
 * IC yard north of the ball grounds, the lake fill). A rasterizer works out a
 * triangle's depth from its three corners; when those corners are kilometres
 * off (or clipped far behind the eye) the depth it interpolates near the
 * visitor wanders by centimetres from frame to frame. The waterline then saws
 * along every hull and bank as you walk, and a working ground laid 15 mm over
 * such a triangle flashes through it. Making the near triangles short makes
 * the depth exact again; nothing else about the surface changes.
 *
 * HOW. Every EDGE decides for itself whether it is split: longer than the
 * limit asked for at its midpoint. Both triangles that share an edge therefore
 * agree, and they share the midpoint vertex too (cached by the edge's two
 * vertex numbers), so the result has no T-junctions and no cracks. A triangle
 * with one, two or three of its edges split is cut into two, three or four, and
 * the pieces are tested again until no edge is over its limit. Every attribute
 * is carried to a midpoint as the mean of the edge's two ends (normals are
 * renormalised), so a flat triangle's pieces read exactly what it read.
 */

const PAIR = 0x4000000; // 2^26: two vertex numbers below it make one exact key

/**
 * @param {import('three').BufferGeometry} geometry  indexed or not; not interleaved
 * @param {(x: number, y: number, z: number, yLow: number, yHigh: number) => number} limit
 *        the longest edge allowed with its midpoint at (x, y, z), in the geometry's
 *        own frame, its ends' heights spanning yLow..yHigh; Infinity where nothing
 *        need be split
 * @param {{ maxTriangles?: number }} [options]  a ceiling on the output, after
 *        which the remaining triangles are left whole (a safety, not a budget)
 * @returns {{ geometry: import('three').BufferGeometry, added: number }} a new
 *        geometry of the same class, or the same one (added 0) when no edge was
 *        over its limit
 */
export function splitLongEdges(geometry, limit, { maxTriangles = 4e6 } = {}) {
  const pos = geometry.attributes.position;
  if (!pos || pos.isInterleavedBufferAttribute || Object.keys(geometry.morphAttributes ?? {}).length) {
    return { geometry, added: 0 };
  }
  const p = pos.array;
  const srcIndex = geometry.index ? geometry.index.array : null;
  const triCount = srcIndex ? srcIndex.length / 3 : pos.count / 3;
  const names = Object.keys(geometry.attributes);
  for (const name of names) {
    if (geometry.attributes[name].isInterleavedBufferAttribute) return { geometry, added: 0 };
  }
  if (pos.count >= PAIR) return { geometry, added: 0 };

  // Vertices made here: their positions (for later lengths) and, per attribute,
  // their values, appended after the source's own.
  const extraPos = [];
  const extra = Object.fromEntries(names.map((n) => [n, []]));
  let vertexCount = pos.count;
  const px = (v) => (v < pos.count ? p[v * 3] : extraPos[(v - pos.count) * 3]);
  const py = (v) => (v < pos.count ? p[v * 3 + 1] : extraPos[(v - pos.count) * 3 + 1]);
  const pz = (v) => (v < pos.count ? p[v * 3 + 2] : extraPos[(v - pos.count) * 3 + 2]);
  const value = (name, v, k) => {
    const a = geometry.attributes[name];
    return v < pos.count ? a.array[v * a.itemSize + k] : extra[name][(v - pos.count) * a.itemSize + k];
  };

  const splits = new Map(); // edge key -> midpoint vertex, or -1 for "not split"
  const key = (a, b) => (a < b ? a * PAIR + b : b * PAIR + a);
  /** The edge's midpoint vertex if it is to be split, else -1. */
  const mid = (a, b) => {
    const k = key(a, b);
    const known = splits.get(k);
    if (known !== undefined) return known;
    // Always from the lower-numbered end, so the two triangles that share the
    // edge would compute the same bits even if the cache were not there.
    const [i, j] = a < b ? [a, b] : [b, a];
    const dx = px(j) - px(i), dy = py(j) - py(i), dz = pz(j) - pz(i);
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const mx = (px(i) + px(j)) * 0.5, my = (py(i) + py(j)) * 0.5, mz = (pz(i) + pz(j)) * 0.5;
    if (!(len > limit(mx, my, mz, Math.min(py(i), py(j)), Math.max(py(i), py(j))))) { splits.set(k, -1); return -1; }
    const m = vertexCount++;
    for (const name of names) {
      const a = geometry.attributes[name];
      const size = a.itemSize;
      const out = extra[name];
      if (name === 'position') { out.push(mx, my, mz); continue; }
      let n2 = 0;
      for (let c = 0; c < size; c += 1) {
        let v = (value(name, i, c) + value(name, j, c)) * 0.5;
        // An integer array keeps whole numbers.
        if (!(a.array instanceof Float32Array || a.array instanceof Float64Array)) v = Math.round(v);
        out.push(v);
        n2 += v * v;
      }
      if (name === 'normal' && size === 3 && n2 > 0) {
        const s = 1 / Math.sqrt(n2);
        for (let c = 1; c <= 3; c += 1) out[out.length - c] *= s;
      }
    }
    extraPos.push(mx, my, mz);
    splits.set(k, m);
    return m;
  };

  const ranges = geometry.groups?.length
    ? geometry.groups.map((g) => ({ start: g.start, count: Math.min(g.count, triCount * 3 - g.start), mat: g.materialIndex }))
    : [{ start: 0, count: triCount * 3, mat: undefined }];
  const out = [];
  const groups = [];
  let added = 0;
  const len2 = (a, b) => {
    const dx = px(b) - px(a), dy = py(b) - py(a), dz = pz(b) - pz(a);
    return dx * dx + dy * dy + dz * dz;
  };
  const stack = [];
  for (const range of ranges) {
    const first = out.length;
    for (let s = range.start; s < range.start + range.count; s += 3) {
      const a0 = srcIndex ? srcIndex[s] : s;
      stack.push(a0, srcIndex ? srcIndex[s + 1] : s + 1, srcIndex ? srcIndex[s + 2] : s + 2);
      while (stack.length) {
        const c = stack.pop(), b = stack.pop(), a = stack.pop();
        if (out.length / 3 + stack.length / 3 >= maxTriangles) { out.push(a, b, c); continue; }
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        const n = (ab >= 0) + (bc >= 0) + (ca >= 0);
        if (n === 0) { out.push(a, b, c); continue; }
        added += n;
        if (n === 3) {
          stack.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
        } else if (n === 1) {
          if (ab >= 0) stack.push(a, ab, c, ab, b, c);
          else if (bc >= 0) stack.push(b, bc, a, bc, c, a);
          else stack.push(c, ca, b, ca, a, b);
        } else {
          // Two split: turn the triangle so the whole edge is (z, x) and the
          // split ones are (x, y) at m1 and (y, z) at m2.
          let x, y, z, m1, m2;
          if (ca < 0) { x = a; y = b; z = c; m1 = ab; m2 = bc; }
          else if (ab < 0) { x = b; y = c; z = a; m1 = bc; m2 = ca; }
          else { x = c; y = a; z = b; m1 = ca; m2 = ab; }
          stack.push(m1, y, m2);
          // The quad x, m1, m2, z across its shorter diagonal.
          if (len2(x, m2) <= len2(m1, z)) stack.push(x, m1, m2, x, m2, z);
          else stack.push(x, m1, z, m1, m2, z);
        }
      }
    }
    groups.push({ start: first, count: out.length - first, mat: range.mat });
  }
  if (vertexCount === pos.count) return { geometry, added: 0 };

  const G = geometry.constructor;
  // T-3728 (low-end PC run on dev, 2026-12-10): the base BufferAttribute class, never the
  // position's own. A sinkGeometry position is a Float32BufferAttribute, whose constructor makes
  // whatever it is given a Float32Array: the 1871 yard ground's index went to the GPU as FLOAT
  // (GL_INVALID_ENUM on every draw, the ground never drawn) and any Uint8 colour lost its type.
  let A = pos.constructor;
  while (typeof Object.getPrototypeOf(A)?.prototype?.copyArray === 'function') A = Object.getPrototypeOf(A);
  const g = new G();
  g.name = geometry.name;
  g.userData = { ...geometry.userData };
  for (const name of names) {
    const a = geometry.attributes[name];
    const size = a.itemSize;
    const arr = new a.array.constructor(vertexCount * size);
    arr.set(a.array.subarray(0, pos.count * size));
    arr.set(extra[name], pos.count * size);
    g.setAttribute(name, new A(arr, size, a.normalized));
  }
  g.setIndex(new A(vertexCount <= 65535 ? Uint16Array.from(out) : Uint32Array.from(out), 1));
  if (geometry.groups?.length) for (const gr of groups) g.addGroup(gr.start, gr.count, gr.mat);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return { geometry: g, added: vertexCount - pos.count };
}
