// A bounded subset of ordinary single-disk MatterPak ZIPs, shared by the launcher and CPU service.
export const archiveLimit = 16 * 1024 * 1024;
const expandedLimit = 32 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });
const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  for (let n = 0; n < 8; n++) byte = byte & 1 ? 0xedb88320 ^ (byte >>> 1) : byte >>> 1;
  return byte >>> 0;
});
function requireValue(ok, message) { if (!ok) throw new Error(message); }
function pathOK(name) {
  return name.length <= 240 && name.split('/').every(part => /^[A-Za-z0-9_ -][A-Za-z0-9_. -]*$/.test(part) && part.trim() === part);
}
function zipDirectory(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = pos => view.getUint16(pos, true);
  const u32 = pos => view.getUint32(pos, true);
  let end = bytes.length - 22;
  for (; end >= Math.max(0, bytes.length - 65557); end--) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length) break;
  }
  requireValue(end >= 0 && end >= bytes.length - 65557 && !u16(end + 4) && !u16(end + 6), 'Choose one complete, standard MatterPak ZIP.');
  const count = u16(end + 10);
  requireValue(count === u16(end + 8) && count > 0 && count <= 256, 'Choose a ZIP with 1–256 entries.');
  let pos = u32(end + 16), expanded = 0;
  const directory = pos;
  requireValue(pos + u32(end + 12) === end, 'Re-export the ZIP. Its directory is incomplete.');
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    requireValue(pos + 46 <= end && u32(pos) === 0x02014b50, 'Re-export the ZIP. Its directory is damaged.');
    const flags = u16(pos + 8), method = u16(pos + 10), length = u16(pos + 28);
    const packed = u32(pos + 20), size = u32(pos + 24), crc = u32(pos + 16), local = u32(pos + 42);
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + length));
    requireValue(pathOK(name.replace(/\/$/, '')) && !entries.has(name), 'Use unique relative file paths inside the ZIP.');
    requireValue(!(flags & ~0x080e) && [0, 8].includes(method) && (u32(pos + 38) >>> 28) !== 10,
      'Use an unencrypted ZIP with regular stored or deflated files.');
    requireValue(local + 30 <= directory && u32(local) === 0x04034b50 && u16(local + 6) === flags && u16(local + 8) === method,
      'Re-export the ZIP. A file header is inconsistent.');
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    requireValue(start + packed <= directory && decoder.decode(bytes.subarray(local + 30, local + 30 + u16(local + 26))) === name,
      'Re-export the ZIP. A file is incomplete.');
    expanded += size;
    requireValue(expanded <= expandedLimit, 'Use a smaller ZIP (32 MiB expanded limit).');
    entries.set(name, { name, start, packed, size, method, crc });
    pos += 46 + length + u16(pos + 30) + u16(pos + 32);
  }
  requireValue(pos === end, 'Re-export the ZIP. Its file count is inconsistent.');
  return entries;
}
async function readEntry(bytes, entry) {
  const data = bytes.subarray(entry.start, entry.start + entry.packed);
  let stream = new Blob([data]).stream();
  if (entry.method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader(), result = new Uint8Array(entry.size);
  let offset = 0, crc = -1;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (offset + value.length > result.length) { await reader.cancel(); throw new Error('Re-export the ZIP. A file exceeds its declared size.'); }
    result.set(value, offset);
    offset += value.length;
    for (const byte of value) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  }
  requireValue(offset === result.length && ((~crc) >>> 0) === entry.crc, 'Re-export the ZIP. A referenced file failed its integrity check.');
  return result;
}
function dependency(entries, source, name, suffix) {
  const path = source.slice(0, source.lastIndexOf('/') + 1) + name;
  requireValue(pathOK(name) && suffix.test(name), 'Use relative OBJ, MTL and JPEG/PNG dependencies with ordinary filenames.');
  requireValue(entries.has(path), 'Add the missing file to the ZIP: ' + path);
  return path;
}
// Check dimensions before a browser or Blender allocates decoded pixels.
function texturePixels(data, name) {
  const bad = 'Replace the incomplete or mislabeled image: ' + name;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let width, height;
  if (/\.png$/i.test(name)) {
    requireValue(data.length >= 45 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a
      && view.getUint32(8) === 13 && view.getUint32(12) === 0x49484452 && view.getUint32(data.length - 8) === 0x49454e44, bad);
    width = view.getUint32(16); height = view.getUint32(20);
  } else {
    requireValue(data.length >= 12 && view.getUint16(0) === 0xffd8 && view.getUint16(data.length - 2) === 0xffd9, bad);
    let pos = 2;
    while (pos + 4 <= data.length && data[pos] === 255) {
      const marker = data[pos + 1];
      if (marker === 255) { pos++; continue; }
      const length = view.getUint16(pos + 2);
      requireValue(length >= 2 && pos + 2 + length <= data.length, bad);
      if ([0xc0, 0xc1, 0xc2].includes(marker)) {
        requireValue(length >= 8, bad);
        height = view.getUint16(pos + 5); width = view.getUint16(pos + 7); break;
      }
      if (marker === 0xda) break;
      pos += 2 + length;
    }
  }
  requireValue(width > 0 && height > 0 && width <= 8192 && height <= 8192, bad + ' (8192 px per side maximum).');
  return width * height;
}
function* fields(text) {
  let start = 0, count = 0;
  while (start < text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline;
    requireValue(end - start <= 8192 && ++count <= 800000, 'Use a smaller mesh with ordinary OBJ and MTL lines.');
    const line = text.slice(start, end).split('#', 1)[0].trim();
    if (line) yield line.split(/\s+/);
    start = end + 1;
  }
}
export async function checkMatterPak(file) {
  requireValue(file && file.size > 0 && file.size <= archiveLimit, 'Choose one nonempty MatterPak ZIP up to 16 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let entries;
  try { entries = zipDirectory(bytes); } catch (err) {
    if (err instanceof RangeError || err instanceof TypeError) throw new Error('Re-export the MatterPak as a complete UTF-8 ZIP.');
    throw err;
  }
  const meshes = [...entries.keys()].filter(name => /\.obj$/i.test(name));
  requireValue(meshes.length === 1, 'Include exactly one OBJ mesh and its referenced MTL and texture files.');
  const [mesh] = meshes, materials = new Set(), images = new Set();
  async function lines(name) {
    const content = await readEntry(bytes, entries.get(name));
    try { return fields(decoder.decode(content)); }
    catch { throw new Error('Save ' + name + ' as UTF-8 text and re-export the ZIP.'); }
  }
  let vertices = 0, uvs = 0, normals = 0, faces = 0, diffuse = 0;
  const defined = new Set(), used = new Set();
  const simpleName = /^[\w.-]+$/;
  for (const [key, ...args] of await lines(mesh)) {
    if (key === 'mtllib') materials.add(dependency(entries, mesh, args.join(' '), /\.mtl$/i));
    else if (['o','g','usemtl','s'].includes(key)) {
      requireValue(args.length === 1 && simpleName.test(args[0]), 'Use simple OBJ group and material names.');
      if (key === 'usemtl') used.add(args[0]);
    } else if (['v','vt','vn'].includes(key)) {
      requireValue(args.length >= (key === 'vt' ? 2 : 3) && args.length <= 4 && args.every(n => Number.isFinite(Number(n)) && Math.abs(Number(n)) < 1e6), 'Correct invalid vertex coordinates in the OBJ.');
      if (key === 'v') vertices++;
      if (key === 'vt') uvs++;
      if (key === 'vn') normals++;
    } else if (key === 'f') {
      requireValue(args.length >= 3 && args.length <= 64 && args.every(n => {
        const indices = n.split('/');
        const counts = [vertices, uvs, normals];
        return /^-?\d+(?:\/-?\d*)?(?:\/-?\d+)?$/.test(n) && indices.every((v, i) => v === '' || (Number(v) !== 0 && Math.abs(Number(v)) <= counts[i]));
      }), 'Correct invalid face indices in the OBJ.');
      faces += args.length - 2;
    } else throw new Error('Unsupported OBJ directive: ' + key.slice(0, 40));
  }
  requireValue(vertices && faces && vertices <= 250000 && faces <= 250000, 'Include a mesh with 1–250,000 vertices and triangles.');
  requireValue(materials.size > 0, 'Add an mtllib reference to the OBJ and include its MTL file.');
  for (const name of materials) {
    for (const [key, ...args] of await lines(name)) {
      if (key === 'newmtl' && args.length === 1 && simpleName.test(args[0])) defined.add(args[0]);
      else if (key === 'map_Kd') { images.add(dependency(entries, name, args.join(' '), /\.(png|jpe?g)$/i)); diffuse++; }
      else requireValue(['Ka','Kd','Ks','Ke','Ns','Ni','d','Tr','illum'].includes(key)
        && args.length > 0 && args.length <= 3 && args.every(n => Number.isFinite(Number(n))),
        'For this preview, export diffuse JPEG/PNG materials. Unsupported material line: ' + key.slice(0, 40));
    }
  }
  requireValue(used.size && [...used].every(n => defined.has(n)), 'Define each used OBJ material in the MTL file.');
  requireValue(diffuse, 'Add a map_Kd color texture to the material library.');
  let pixels = 0;
  for (const name of images) {
    const data = await readEntry(bytes, entries.get(name));
    pixels += texturePixels(data, name);
    requireValue(pixels <= 32000000, 'Use JPEG or PNG textures totalling 32 megapixels or less.');
    if (typeof createImageBitmap === 'function') {
      try { (await createImageBitmap(new Blob([data]))).close(); }
      catch { throw new Error('Replace the unreadable image: ' + name); }
    }
  }
  return { mesh, vertices, triangles: faces, textures: images.size };
}
