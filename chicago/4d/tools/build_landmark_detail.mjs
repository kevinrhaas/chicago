// T-4912. Offline detail levels for the 1871 landmark kit. No runtime
// dependency on the simplifier. From chicago/4d:
//   npm install --prefix /tmp/lod --ignore-scripts meshoptimizer@1.2.0
//   node tools/build_landmark_detail.mjs --tools-root /tmp/lod [--check]
// Each source's provenance, dates and credits remain in models.json.
// The output contains no new textures, vertices or material definitions.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { parseLandmarkDetail } from '../interiors/lib/landmark-detail.mjs';

const arg = process.argv.indexOf('--tools-root');
const require = createRequire(arg < 0 ? import.meta.url : resolve(process.argv[arg + 1], 'loader.js'));
const { MeshoptSimplifier: simplify } = require('meshoptimizer');
assert.equal(JSON.parse(fs.readFileSync(resolve(require.resolve('meshoptimizer'), '../package.json'))).version, '1.2.0');
await simplify.ready;

const folder = new URL('../interiors/furniture/', import.meta.url);
const models = JSON.parse(fs.readFileSync(new URL('models.json', folder))).models;
const output = new URL('landmark-detail.bin', folder);
// These seats repeat in hundreds at Crosby's and in the hotel dining rooms.
const seats = new Set(['chair_aic154050.glb', 'settee_aic103857.glb']);

// These thin frames lose rails at 360 triangles (under 75% silhouette
// overlap across three orthographic views at 64 pixels). Keep more at range.
const frames = new Set(['hay_rack_drawn.glb', 'mangle_drawn.glb', 'scales_drawn.glb',
  'cot_met442.glb', 'gasolier_drawn.glb', 'iron_bedstead_drawn.glb']);

function readMesh(spec) {
  const b = fs.readFileSync(new URL('generated/' + spec.glb.file, folder));
  const hash = createHash('sha256').update(b).digest();
  assert.equal(spec.glb.media, 'media/' + hash.toString('hex') + '.glb', spec.glb.file);
  const end = 20 + b.readUInt32LE(12), doc = JSON.parse(b.subarray(20, end));
  const [mesh] = doc.meshes, [prim] = mesh.primitives;
  assert.equal(doc.meshes.length, 1);
  assert.equal(mesh.primitives.length, 1);
  assert.equal(prim.mode ?? 4, 4);
  // Deinterleave, including the two lamp meshes which also have normals.
  function read(number, channels) {
    const a = doc.accessors[number], view = doc.bufferViews[a.bufferView];
    const start = end + 8 + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = view.byteStride ?? channels * 4;
    assert.equal(a.componentType, channels === 1 ? 5125 : 5126);
    const data = channels === 1 ? new Uint32Array(a.count) : new Float32Array(channels * a.count);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < channels; k++) {
      const offset = start + stride * i + k * 4;
      data[i * channels + k] = channels === 1 ? b.readUInt32LE(offset) : b.readFloatLE(offset);
    }
    return data;
  }
  return { hash, pos: read(prim.attributes.POSITION, 3), uv: read(prim.attributes.TEXCOORD_0, 2), idx: read(prim.indices, 1) };
}

// Keep the outer silhouette in 26 directions, including feet and table
// corners. For each axial extreme retain a whole triangle. One locked
// vertex alone may disappear as its incident edges collapse.
function prepare({ pos, idx }) {
  const locks = new Uint8Array(pos.length / 3), bounds = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    const axes = Math.abs(x) + Math.abs(y) + Math.abs(z);
    if (!axes) continue;
    let best = -Infinity, vertex = 0;
    for (let i = 0; i < pos.length; i += 3) {
      const d = x * pos[i] + y * pos[i + 1] + z * pos[i + 2];
      if (d > best) { best = d; vertex = i / 3; }
    }
    locks[vertex] = 1;
    if (axes === 1) {
      bounds.push({ x, y, z, best });
      const j = idx.indexOf(vertex);
      assert.ok(j >= 0);
      const start = j - j % 3;
      for (let i = start; i < start + 3; i++) locks[idx[i]] = 1;
    }
  }
  // Track chart connectivity by indices, never by coincident positions.
  const chart = Uint32Array.from(locks, (_, i) => i);
  function root(i) {
    while (i !== chart[i]) i = chart[i] = chart[chart[i]];
    return i;
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = root(idx[i]);
    chart[root(idx[i + 1])] = a;
    chart[root(idx[i + 2])] = a;
  }
  for (let i = 0; i < chart.length; i++) chart[i] = root(i);
  return { locks, chart, bounds };
}

function face(pos, idx, i) {
  const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
  const x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2];
  const u = pos[c] - pos[a], v = pos[c + 1] - pos[a + 1], w = pos[c + 2] - pos[a + 2];
  const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
  const area = Math.hypot(nx, ny, nz);
  if (area === 0) return null;
  return { i, p: [pos[a] + (x + u) / 3, pos[a + 1] + (y + v) / 3, pos[a + 2] + (z + w) / 3],
    n: [nx / area, ny / area, nz / area], area };
}

// A collapse can bridge unrelated islands in the painted atlas. Reproject
// those triangles onto a nearby source face pointing the same way. Use a
// k-d tree over the original centroids so the search stays offline and cheap.
function donors({ pos, idx }) {
  function tree(list, k) {
    if (!list.length) return null;
    list.sort((a, b) => a.p[k] - b.p[k]);
    const h = Math.floor(list.length / 2), next = (k + 1) % 3;
    return { f: list[h], k, left: tree(list.slice(0, h), next), right: tree(list.slice(h + 1), next) };
  }
  const node = tree(Array.from({ length: idx.length / 3 }, (_, j) => face(pos, idx, j * 3)).filter(Boolean), 0);
  return ({ p, n, area }) => {
    let best = Infinity, donor = -1;
    function visit(t) {
      if (!t) return;
      const { f, k, left, right } = t;
      const d = p[k] - f.p[k];
      const a = n[0] * f.n[0] + n[1] * f.n[1] + n[2] * f.n[2];
      const cost = (p[0] - f.p[0]) ** 2 + (p[1] - f.p[1]) ** 2 + (p[2] - f.p[2]) ** 2 + area * 0.25 * (1 - a) ** 2;
      if (cost < best) { best = cost; donor = f.i; }
      visit(d < 0 ? left : right);
      if (d * d < best) visit(d < 0 ? right : left);
    }
    visit(node);
    return donor;
  };
}

function level({ pos, uv, idx }, { locks, chart, bounds }, donor, target, meeks) {
  // Keep the Meeks chair's carved crest separate from the red upholstery.
  // More regular triangles help across the aisle. At distance give the
  // texture boundary more weight while retaining a light silhouette.
  const weight = meeks && target === 360 ? 0.225 : 0.1;
  const flags = ['Permissive'];
  if (meeks && (target === 1450 || target === 815)) flags.push('RegularizeLight');
  const [kept] = simplify.simplifyWithAttributes(idx, pos, 3, uv, 2, [weight, weight], locks, target * 3, 0.2, flags);
  const vertices = [], faces = [];
  for (let i = 0; i < kept.length; i += 3) {
    const f = face(pos, kept, i);
    if (!f) continue;
    const a = kept[i], b = kept[i + 1], c = kept[i + 2];
    if (chart[a] === chart[b] && chart[a] === chart[c]) {
      vertices.push(a, b, c);
      faces.push(0xffff);
      continue;
    }
    const j = donor(f);
    assert.ok(j >= 0);
    // Rotate the new triangle to best match the donor's orientation. A
    // cyclic shift leaves winding intact and costs no extra storage.
    let best = Infinity, shift = 0;
    for (let r = 0; r < 3; r++) {
      let score = 0;
      for (let k = 0; k < 3; k++) {
        const vi = kept[i + (k + r) % 3] * 3, vj = idx[j + k] * 3;
        for (let t = 0; t < 3; t++) score += (pos[vi + t] - pos[vj + t]) ** 2;
      }
      if (score < best) { best = score; shift = r; }
    }
    for (let k = 0; k < 3; k++) vertices.push(kept[i + (k + shift) % 3]);
    faces.push(j / 3);
  }
  assert.ok(vertices.length > 0 && vertices.length < idx.length);
  for (const { x, y, z, best } of bounds) {
    assert.ok(vertices.some(i => x * pos[i * 3] + y * pos[i * 3 + 1] + z * pos[i * 3 + 2] === best),
      'A reduction lost a source extent');
  }
  return { vertices, faces };
}

// LOD1, number of records, then one record per distinct source in media
// order. 32-byte media id, source vertex/triangle counts, number of levels,
// then for each level its triangle count, three position ids per triangle,
// and one UV donor per triangle (ffff means keep its own chart). Counts and
// indices are unsigned 16-bit little endian.
function words(values) {
  const b = Buffer.alloc(values.length * 2);
  for (let i = 0; i < values.length; i++) b.writeUInt16LE(values[i], i * 2);
  return b;
}

const specs = new Map();
for (const spec of Object.values(models)) if (spec.glb?.file.startsWith('1871/')) specs.set(spec.glb.media, spec);
const records = [];
let before = 0, after = 0;
for (const media of [...specs.keys()].sort()) {
  const spec = specs.get(media), mesh = readMesh(spec);
  const vertices = mesh.pos.length / 3, triangles = mesh.idx.length / 3;
  if (triangles <= 1000) continue;
  assert.ok(vertices <= 0xffff && triangles <= 0xffff && mesh.uv.length === vertices * 2);
  const layout = prepare(mesh), donor = donors(mesh);
  const name = spec.glb.file.slice(5);
  const meeks = name === 'parlor_chair_aic36520.glb';
  const targets = meeks ? [4500, 1450, 815, 360]
    : seats.has(name) ? [4500, 1450, 360] : [1450, frames.has(name) ? 900 : 360];
  const levels = targets.filter(t => t < triangles).map(t => level(mesh, layout, donor, t, meeks));
  const chunks = [mesh.hash, words([vertices, triangles, levels.length])];
  for (const l of levels) chunks.push(words([l.faces.length]), words(l.vertices), words(l.faces));
  records.push(Buffer.concat(chunks));
  before += triangles;
  after += levels.at(-1).faces.length;
}
const data = Buffer.concat([Buffer.from('LOD1'), words([records.length]), ...records]);
parseLandmarkDetail(data);
if (process.argv.includes('--check')) assert.ok(data.equals(fs.readFileSync(output)), 'landmark-detail.bin is stale');
else fs.writeFileSync(output, data);
console.log(records.length + ' detailed models, ' + before + ' full triangles, ' + after + ' at distance, ' + data.length + ' bytes');
