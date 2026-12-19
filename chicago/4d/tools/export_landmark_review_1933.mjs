// SPDX-License-Identifier: GPL-3.0-or-later
// T-4426. Export one 1933 building the app draws from data/context/1933.json and never ships
// as a committed GLB (a South Side landmark, south-landmarks-1933.js, or any fair-district
// record, through fair-districts.js as T-4203 does for 1893) as a review GLB for
// tools/photo_match.mjs, in the frame its reference camera names:
//
//   node tools/export_landmark_review_1933.mjs data/reference_views/<id>/<view>.json
//   node tools/photo_match.mjs data/reference_views/<id>/<view>.json --glb .landmark-review/<id>.glb
//
// The camera's `origin_en` [e, n] (local metres) is the frame's origin; u runs east, v north,
// y up from the building's lowest grade, as the app draws it on a level site. The GLB is
// derived, so it is written to the untracked .landmark-review/ and never committed; the match
// record's glb_sha256 is reproducible from the module and the context as they stand.
import fs from 'node:fs';
import {register} from 'node:module';
import {deflateSync, crc32} from 'node:zlib';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const camFile = process.argv[2];
if (!camFile) throw Error('Usage: node tools/export_landmark_review_1933.mjs <camera.json>');
const cam = JSON.parse(fs.readFileSync(camFile, 'utf8'));
if (!Array.isArray(cam.origin_en) || cam.origin_en.length !== 2 || !cam.origin_en.every(Number.isFinite))
  throw Error(camFile + ': needs origin_en [e, n], the review frame origin in local metres');
const {fair_districts} = JSON.parse(fs.readFileSync('data/context/1933.json', 'utf8'));
const b = fair_districts.flatMap(d => d.buildings).find(r => r.id === cam.structure_id);
if (!b) throw Error('No record ' + cam.structure_id + ' in data/context/1933.json');
let mesh;
if (b.custom === 'south_side_landmark') {
  const {createCustom} = await import('../renderers/web/js/south-landmarks-1933.js');
  [mesh] = createCustom(b, () => 0, null, 'full');
} else {
  const {createFairDistricts} = await import('../renderers/web/js/fair-districts.js');
  const {pieces} = await createFairDistricts([{year: '1933', buildings: [b]}], () => 0, null, 'full');
  if (pieces.length !== 1) throw Error(`${b.id}: ${pieces.length} pieces, expected one`);
  mesh = pieces[0].piece;
}
const attrs = mesh.geometry.attributes, [E0, N0] = cam.origin_en;
const pos = attrs.position.array;
// the app's world is (e, y, -n); the frame's glTF is (u, y, -v)
for (let i = 0; i < pos.length; i += 3) { pos[i] -= E0; pos[i + 2] += N0; }
const bin = [], bufferViews = [], accessors = [], attributes = {};
let size = 0;
const add = buf => {
  bufferViews.push({buffer: 0, byteOffset: size, byteLength: buf.length});
  bin.push(buf, Buffer.alloc((4 - buf.length % 4) % 4)); size += buf.length + bin.at(-1).length;
  return bufferViews.length - 1;
};
const map = mesh.material.map?.image;
const keys = {POSITION: 'position', NORMAL: 'normal', COLOR_0: 'color', ...(map && attrs.uv ? {TEXCOORD_0: 'uv'} : {})};
for (const [tag, key] of Object.entries(keys)) {
  const {array, itemSize: n, count} = attrs[key];
  const min = Array(n).fill(Infinity), max = Array(n).fill(-Infinity);
  array.forEach((x, i) => { min[i % n] = Math.min(x, min[i % n]); max[i % n] = Math.max(x, max[i % n]); });
  const view = add(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
  attributes[tag] = accessors.push({bufferView: view, componentType: 5126, type: 'VEC' + n, count, min, max}) - 1;
}
// A fair piece's shared finish texture (a DataTexture) goes in as an RGBA PNG.
const word = n => { const x = Buffer.alloc(4); x.writeUInt32BE(n); return x; };
const block = (type, bytes) => { const data = Buffer.concat([Buffer.from(type), bytes]); return Buffer.concat([word(bytes.length), data, word(crc32(data))]); };
let texture = null;
if (keys.TEXCOORD_0) {
  const {width: w, height: h, data} = map;
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), block('IHDR', Buffer.concat([word(w), word(h), Buffer.from([8, 6, 0, 0, 0])])),
    block('IDAT', deflateSync(Buffer.concat(Array.from({length: h}, (_, i) => Buffer.concat([Buffer.alloc(1), Buffer.from(data.buffer, data.byteOffset + i * 4 * w, 4 * w)]))))), block('IEND', Buffer.alloc(0))]);
  texture = add(png);
}
const doc = {asset: {version: '2.0'}, scene: 0, scenes: [{nodes: [0]}], nodes: [{mesh: 0, name: b.id}],
  meshes: [{primitives: [{attributes, material: 0}]}],
  materials: [{pbrMetallicRoughness: {metallicFactor: 0, roughnessFactor: .86, ...(texture !== null ? {baseColorTexture: {index: 0}} : {})}}],
  ...(texture !== null ? {images: [{bufferView: texture, mimeType: 'image/png'}], textures: [{source: 0}]} : {}),
  buffers: [{byteLength: size}], bufferViews, accessors};
let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
const le = n => { const x = Buffer.alloc(4); x.writeUInt32LE(n); return x; };
const glb = Buffer.concat([Buffer.from('glTF'), le(2), le(28 + json.length + size), le(json.length), Buffer.from('JSON'), json,
  le(size), Buffer.from('BIN\0'), ...bin]);
fs.mkdirSync('.landmark-review', {recursive: true});
const out = `.landmark-review/${b.id}.glb`;
fs.writeFileSync(out, glb);
console.log(out, pos.length / 9, 'triangles');
