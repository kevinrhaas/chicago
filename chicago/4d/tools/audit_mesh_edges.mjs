#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4781. node tools/audit_mesh_edges.mjs [--self-test] [--samples] [file.glb ...]
 * Exact position joins, per mesh, across material seams. Boundary edges (one
 * incident face) may be glass, foliage or hidden backs. Three or more faces
 * on an edge may be touching solids. Report both, never auto-close them.
 * Count once per mesh definition regardless of instance transforms. A mixed
 * edge counts once in the total and once per participating material.
 */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const T = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');

function inspect(name, parts) {
  const points = new Map(), edges = new Map(), materials = new Map();
  const totals = { name, triangles: 0, collapsed: 0, boundary: 0, multiple: 0 };
  for (const { position, index, material } of parts) {
    const count = index?.count ?? position.count;
    assert(position.itemSize === 3 && count > 0 && count % 3 === 0, name + ': expected triangles');
    const ids = new Uint32Array(position.count);
    for (let i = 0; i < position.count; ++i) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      assert(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), name + ': nonfinite position');
      const key = x + ',' + y + ',' + z;
      if (!points.has(key)) points.set(key, points.size);
      ids[i] = points.get(key);
    }
    if (!materials.has(material)) materials.set(material, { material, boundary: 0, multiple: 0 });
    const at = i => ids[index ? index.getX(i) : i];
    for (let i = 0; i < count; i += 3) {
      const a = at(i), b = at(i+1), c = at(i+2);
      assert(a !== undefined && b !== undefined && c !== undefined, name + ': invalid index');
      totals.triangles++;
      if (a === b || b === c || c === a) { totals.collapsed++; continue; }
      for (const [u,v] of [[a,b],[b,c],[c,a]]) {
        const key = u < v ? u + ':' + v : v + ':' + u;
        if (!edges.has(key)) edges.set(key, []);
        edges.get(key).push(material);
      }
    }
  }
  for (const users of edges.values()) {
    if (users.length === 2) continue;
    const kind = users.length === 1 ? 'boundary' : 'multiple';
    totals[kind]++;
    for (const key of new Set(users)) materials.get(key)[kind]++;
  }
  return { ...totals, materials: [...materials.values()] };
}

// Retain only the local embedded geometry. Three decodes interleaved,
// quantized and meshopt accessors. No textures or external buffers are read.
async function glb(bytes) {
  assert(bytes.toString('ascii',0,4) === 'glTF' && bytes.readUInt32LE(4) === 2
    && bytes.readUInt32LE(8) === bytes.length, 'expected GLB 2');
  const end = 20 + bytes.readUInt32LE(12);
  assert(bytes.readUInt32LE(16) === 0x4e4f534a && bytes.readUInt32LE(end+4) === 0x004e4942);
  const doc = JSON.parse(bytes.toString('utf8',20,end));
  assert(doc.meshes?.length && doc.buffers.every(b => b.uri === undefined), 'only embedded geometry supported');
  const minimal = { asset: { version: '2.0' }, buffers: doc.buffers, bufferViews: doc.bufferViews,
    accessors: doc.accessors, extensionsUsed: ['EXT_meshopt_compression'], scenes: [{}] };
  const json = Buffer.from(JSON.stringify(minimal));
  const size = Math.ceil(json.length/4)*4;
  const body = Buffer.concat([bytes.subarray(0,20), json, Buffer.alloc(size-json.length,32), bytes.subarray(end)]);
  body.writeUInt32LE(body.length,8);
  body.writeUInt32LE(size,12);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { parser } = await loader.parseAsync(body.buffer.slice(body.byteOffset, body.byteOffset+body.length),'');
  const accessor = i => parser.getDependency('accessor', i);
  const report = [];
  for (const [i,mesh] of doc.meshes.entries()) {
    const parts = [];
    for (const p of mesh.primitives) {
      assert((p.mode ?? 4) === 4 && !p.extensions?.KHR_draco_mesh_compression,
        'only uncompressed or meshopt triangle primitives supported');
      parts.push({ position: await accessor(p.attributes.POSITION),
        index: p.indices == null ? null : await accessor(p.indices),
        material: p.material == null ? 'default' : p.material + ':' + (doc.materials[p.material].name ?? '') });
    }
    report.push(inspect(i + ':' + (mesh.name ?? ''), parts));
  }
  return report;
}

async function samples() {
  const context = year => JSON.parse(readFileSync(new URL('../data/context/' + year + '.json',import.meta.url)));
  const { swingBridgeRows, buildSpanGeometry } = await import('../renderers/web/js/swing-bridges-1871.js');
  const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
  const reports = [];
  function sample(name, geometry) {
    reports.push(inspect(name, [{position: geometry.attributes.position, index: geometry.index, material: 'vertex colours'}]));
    geometry.dispose();
  }
  const row = swingBridgeRows(context(1871)).find(r => r.id === 'polk_street_bridge');
  sample('1871/' + row.id, buildSpanGeometry(row));
  for (const year of [1893,1933]) {
    const b = context(year).fair_districts.flatMap(d => d.buildings).find(b => !b.custom && b.parts?.[0]?.pts);
    const layer = await createFairDistricts([{year:String(year),buildings:[b]}], () => 0, null, 'light');
    assert(layer.pieces.length);
    for (const {piece} of layer.pieces) sample(year + '/' + b.id, piece.geometry);
  }
  return reports;
}

function selfTest() {
  const position = new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,0,0,1],3);
  const part = (list,material='a') => ({position,index:new T.Uint16BufferAttribute(list,1),material});
  const audit = (...parts) => inspect('fixture',parts);
  const tri = part([0,1,2]);
  assert.equal(audit(tri).boundary,3);
  assert.equal(audit(tri,part([1,0,3,2,1,3,0,2,3],'b')).boundary,0);
  const triple = audit(tri,part([1,0,3],'b'),tri,part([1,1,2]));
  assert.equal(triple.multiple,1);
  assert.equal(triple.collapsed,1);
  assert.deepEqual(triple.materials.map(m => m.multiple),[1,1]);
  assert.throws(() => audit(part([0,1,4])),/invalid index/);
  const flat = new T.PlaneGeometry();
  const soup = flat.toNonIndexed();
  assert.equal(audit({position:soup.attributes.position,material:'sheet'}).boundary,4);
}

const results = {};
const args = process.argv.slice(2);
assert(args.length, 'pass --self-test, --samples or a list of local GLB files');
for (const path of args) {
  if (path === '--self-test') { selfTest(); results.selfTest = 'passed'; }
  else if (path === '--samples') results.samples = await samples();
  else {
    try { results[path] = await glb(readFileSync(path)); }
    catch (err) { results[path] = {error: err.message}; process.exitCode = 1; }
  }
}
console.log(JSON.stringify(results,null,2));
