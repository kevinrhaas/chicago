#!/usr/bin/env node
/** The 1871 jump stalled on dev (owner's iPhone and every reading, 2026-12-08): T-4102's size
 * variants name their kit nodes `<kit>.<variant>__near`, and GLTFLoader strips the `.` from a
 * node's name (three's PropertyBinding.sanitizeNodeName), so `brick_rowhouse.two__near` loaded as
 * `brick_rowhousetwo__near` and the city threw "missing portable mesh" at boot. Every node the
 * real kit.json names must be found, by city-context.js's own lookup, among the real kit.glb's
 * nodes named as three names them. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { kitNode } = await import('../renderers/web/js/city-context.js');

const root = new URL('../data/context/1871/', import.meta.url);
const definition = JSON.parse(fs.readFileSync(new URL('kit.json', root), 'utf8'));
const glb = fs.readFileSync(new URL('kit.glb', root));
assert.equal(glb.readUInt32LE(0), 0x46546c67, 'kit.glb is a GLB');
const jsonLength = glb.readUInt32LE(12);
assert.equal(glb.readUInt32LE(16), 0x4e4f534a, 'kit.glb opens with its JSON chunk');
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));

// The kit's nodes as GLTFLoader names them: sanitized, and made unique in load order.
const scene = new THREE.Group();
const used = new Map();
for (const node of gltf.nodes ?? []) {
  const base = THREE.PropertyBinding.sanitizeNodeName(node.name ?? '');
  const n = used.get(base);
  used.set(base, n === undefined ? 0 : n + 1);
  const o = new THREE.Object3D();
  o.name = n === undefined ? base : `${base}_${n + 1}`;
  scene.add(o);
}

const wanted = new Set();
for (const t of definition.templates ?? []) {
  for (const name of Object.values(t.nodes ?? {})) wanted.add(name);
  for (const v of t.variants ?? []) for (const name of Object.values(v.nodes ?? {})) wanted.add(name);
}
if (definition.fronts?.node) wanted.add(definition.fronts.node);
assert.ok(wanted.size > 0, 'kit.json names its nodes');

const missing = [...wanted].filter((name) => !kitNode(scene, name));
assert.deepEqual(missing, [], `kit.json names nodes city-context.js cannot find in kit.glb: ${missing.join(', ')}`);

// The case that stalled the jump: a variant's dotted name is not on the loaded kit as written.
const dotted = [...wanted].filter((name) => /[[\].:/]/.test(name));
assert.ok(dotted.length > 0, 'the kit still has a dotted variant node to prove the lookup on');
assert.equal(scene.getObjectByName(dotted[0]), undefined, `three renames ${dotted[0]} on load`);
assert.ok(kitNode(scene, dotted[0]), `kitNode finds ${dotted[0]} as three named it`);
assert.equal(kitNode(scene, ''), undefined);

console.log(`ok: ${wanted.size} kit nodes found as three loads them (${dotted.length} renamed by the loader)`);
