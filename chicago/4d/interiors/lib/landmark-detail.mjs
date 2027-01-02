// T-4912. Reduced furniture for the 1871 landmarks. A level references the
// original vertices, so the kit's placement, height fit and surface still apply.
// The source geometry may already have been rotated and scaled by the kit.
const NONE = () => [];
const KEEP_UV = 0xffff;
let request;

/** Fetch once when the detailed landmark kit needs it. A missing or stale
 * sidecar leaves selection of the ordinary full and procedural pieces intact. */
export async function loadLandmarkDetail() {
  return request ??= (async () => {
    try {
      const res = await fetch(new URL('../furniture/landmark-detail.bin', import.meta.url));
      if (res.ok) return parseLandmarkDetail(await res.arrayBuffer());
    } catch { /* The detailed model is independently usable. */ }
    return NONE;
  })();
}

/** Binary layout in tools/build_landmark_detail.mjs. Check every offset and
 * index before exposing a lookup. A corrupt file cannot suppress a chair. */
export function parseLandmarkDetail(buffer) {
  const bytes = ArrayBuffer.isView(buffer)
    ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength) : new Uint8Array(buffer);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let at = 0;
  const check = ok => { if (!ok) throw new Error('Invalid landmark detail data'); };
  const word = () => {
    check(at + 2 <= bytes.length);
    const n = data.getUint16(at, true);
    at += 2;
    return n;
  };
  // Reuse the fetched buffer when the platform can read the little-endian words directly.
  const native = bytes.byteOffset % 2 === 0 && new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
  const list = (length, limit, allowKeep = false) => {
    check(at + 2 * length <= bytes.length);
    const out = native ? new Uint16Array(bytes.buffer, bytes.byteOffset + at, length) : new Uint16Array(length);
    if (!native) for (let i = 0; i < length; i++) out[i] = data.getUint16(at + i * 2, true);
    for (let i = 0; i < length; i++) {
      if (out[i] >= limit && !(allowKeep && out[i] === KEEP_UV)) throw new Error('Invalid landmark detail data: index out of bounds');
    }
    at += length * 2;
    return out;
  };
  check(bytes.length >= 6 && data.getUint32(0, false) === 0x4c4f4431); // LOD1
  at = 4;
  const count = word(), records = new Map();
  check(count > 0);
  for (let i = 0; i < count; i++) {
    check(at + 32 <= bytes.length);
    const media = 'media/' + Array.from(bytes.subarray(at, at + 32), n => n.toString(16).padStart(2, '0')).join('') + '.glb';
    at += 32;
    const vertices = word(), triangles = word(), depth = word(), levels = [];
    check(!records.has(media) && vertices >= 3 && triangles > 0 && depth > 0 && depth <= 4);
    let previous = triangles;
    for (let l = 0; l < depth; l++) {
      const n = word();
      check(n > 0 && n < previous);
      const indices = list(3 * n, vertices);
      indices.faces = list(n, triangles, true);
      levels.push(indices);
      previous = n;
    }
    records.set(media, { vertices, triangles, levels });
  }
  check(at === bytes.length);
  return (spec, geometry) => {
    const r = records.get(spec?.glb?.media);
    if (!r || geometry?.attributes?.position?.count !== r.vertices || geometry.attributes.uv?.count !== r.vertices
        || geometry.index?.count !== 3 * r.triangles) return [];
    return r.levels;
  };
}

/** Each new triangle keeps its source chart or borrows one contiguous
 * triangle's UVs. Corners thus need independent UVs, even at a shared
 * position. All buffers belong to the result and are safe to dispose. */
export function makeLandmarkGeometry(THREE, base, indices) {
  const geometry = new THREE.BufferGeometry();
  const { position, normal, uv } = base.attributes;
  const n = indices.length, p = new Float32Array(n * 3), t = new Float32Array(n * 2);
  const normals = normal && new Float32Array(n * 3);
  for (let j = 0; j < n; j++) {
    const v = indices[j], face = indices.faces[Math.floor(j / 3)];
    const tex = face === KEEP_UV ? v : base.index.getX(3 * face + j % 3);
    p[j * 3] = position.getX(v);
    p[j * 3 + 1] = position.getY(v);
    p[j * 3 + 2] = position.getZ(v);
    t[j * 2] = uv.getX(tex);
    t[j * 2 + 1] = uv.getY(tex);
    if (normal) {
      normals[j * 3] = normal.getX(v);
      normals[j * 3 + 1] = normal.getY(v);
      normals[j * 3 + 2] = normal.getZ(v);
    }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(t, 2));
  if (normal) geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.boundingBox = base.boundingBox?.clone() ?? null;
  geometry.boundingSphere = base.boundingSphere?.clone() ?? null;
  geometry.name = base.name + ':detail:' + n / 3;
  geometry.userData.sharedKit = true;
  return geometry;
}
