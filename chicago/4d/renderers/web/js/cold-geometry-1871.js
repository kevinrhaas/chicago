/**
 * T-4009. Light starts with most of the city outside the camera. Its static
 * geometry needs a page copy until its first upload, sometimes for the whole
 * walk. Store repeated 32-bit words once while the mesh is cold. The first
 * reader (renderer, fire or picker) gets an ordinary writable typed array.
 * Upload release and GPU readback continue to own the subsequent lifetime.
 *
 * Work on bits so positions, signed zero and even NaN payloads survive. Each
 * nonzero byte refers to a slot. A zero introduces a literal, which replaces
 * that slot. A collision costs space only. In an index buffer it is usually
 * the difference between words that repeats.
 */
function slot(word) {
  return (Math.imul(word, 0x9e3779b1) >>> 24) || 1;
}

function pack(words, delta, table, dst) {
  table.fill(0);
  let n = 0, prev = 0;
  for (let i = 0; i < words.length; i++) {
    const word = (words[i] - prev) >>> 0;
    if (delta) prev = words[i];
    const key = slot(word);
    if (table[key] === word) dst[n++] = key;
    else {
      table[key] = word;
      dst[n++] = 0;
      dst[n++] = word;
      dst[n++] = word >>> 8;
      dst[n++] = word >>> 16;
      dst[n++] = word >>> 24;
    }
    if (n > words.byteLength * 0.75) return null;
  }
  return dst.slice(0, n);
}

function unpack(bytes, Type, length, delta) {
  const array = new Type(length);
  const words = new Uint32Array(array.buffer);
  const table = new Uint32Array(256);
  let prev = 0;
  for (let i = 0, j = 0; i < words.length; i++) {
    const key = bytes[j++];
    let word = table[key];
    if (!key) {
      word = bytes[j++] | bytes[j++] << 8 | bytes[j++] << 16 | bytes[j++] << 24;
      table[slot(word)] = word;
    }
    words[i] = word + prev;
    if (delta) prev = words[i];
  }
  return array;
}

// Keep the source array and the scratch table out of the getter's closure.
function defer(attr, bytes, Type, length, delta, stats) {
  function replace(value) {
    Object.defineProperty(attr, 'array', { configurable: true, enumerable: true, writable: true, value });
    stats.packed -= bytes.byteLength;
    stats.original -= length * Type.BYTES_PER_ELEMENT;
    stats.restored++;
    return value;
  }
  Object.defineProperty(attr, 'array', {
    configurable: true, enumerable: true,
    get() { return replace(unpack(bytes, Type, length, delta)); },
    set: replace,
  });
}

export async function packColdGeometry(group, pause) {
  const stats = { packed: 0, original: 0, restored: 0, arrays: 0 };
  const table = new Uint32Array(256);
  let scratch = new Uint8Array(0);
  function hold(attr, delta) {
    if (!attr?.userData?.uploadReleased || attr.userData.readBack) return;
    // Don't invoke a getter, keep shared slices intact and skip tiny arrays.
    const a = Object.getOwnPropertyDescriptor(attr, 'array')?.value;
    if (!a || a.byteLength < 4096 || a.byteLength % 4 || a.byteLength !== a.buffer.byteLength) return;
    if (scratch.length < a.byteLength) scratch = new Uint8Array(a.byteLength);
    const bytes = pack(new Uint32Array(a.buffer), delta, table, scratch);
    if (!bytes) return;
    defer(attr, bytes, a.constructor, a.length, delta, stats);
    stats.arrays++;
    stats.original += a.byteLength;
    stats.packed += bytes.byteLength;
  }
  const meshes = [];
  group.traverse(o => {
    if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh && o.geometry.userData.uploadReleased) meshes.push(o);
  });
  for (const { geometry } of meshes) {
    hold(geometry.index, true);
    for (const attr of Object.values(geometry.attributes)) hold(attr, false);
    const turn = pause();
    if (turn) await turn;
  }
  return stats;
}
