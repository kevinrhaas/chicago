#!/usr/bin/env node
// T-4452: round 1893 pieces shade round. A turned piece of ten sides or more, and a small one
// of six or eight, gets smoothed lighting normals in their own attribute; a deliberate octagon
// metres across, a box and a steep gable keep their corners; the face normal itself is never
// touched, because the fair's coats and fair-photo-1893.js read it.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root).href;
const three = web + 'vendor/three-0.185.1/three.module.js';
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${three}',shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const THREE = await import(three);
const { roundNormals, smoothRoundPieces1893 } = await import(web + 'js/round-normals-1893.js');

const soup = (g) => { const s = g.index ? g.toNonIndexed() : g; s.computeVertexNormals(); return s; };
const sideVerts = (g) => { let k = 0; const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (Math.abs(n.getY(i)) < .5) k++; return k; };

// A column of 24 sides, a metre round: every side vertex smoothed.
const column = soup(new THREE.CylinderGeometry(1, 1, 6, 24));
const c = roundNormals(column);
assert.ok(c && c.smoothed === sideVerts(column), `a 24-sided column shades round: ${c?.smoothed} of ${sideVerts(column)}`);
// ... and its smoothed normal is the radial one, the cap's is still straight up.
{
  const p = column.attributes.position, n = column.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const s = [c.normals[3 * i] / 127, c.normals[3 * i + 1] / 127, c.normals[3 * i + 2] / 127];
    if (Math.abs(n.getY(i)) > .5) { assert.ok(s[1] * Math.sign(n.getY(i)) > .99, 'the cap keeps its own normal'); continue; }
    const r = Math.hypot(p.getX(i), p.getZ(i));
    const dot = (s[0] * p.getX(i) + s[2] * p.getZ(i)) / r;
    assert.ok(dot > .99, `side vertex ${i} faces out from the axis (${dot.toFixed(3)})`);
  }
}
// A small eight-sided turning (an urn's neck, a baluster) is a round thing too.
const neck = soup(new THREE.CylinderGeometry(.25, .25, 1, 8));
assert.ok(roundNormals(neck)?.smoothed === sideVerts(neck), 'a small octagonal turning shades round');
// A deliberate octagon metres across (a kiosk, a bandstand) keeps its faces.
assert.equal(roundNormals(soup(new THREE.CylinderGeometry(3, 3, 4, 8))), null, 'an octagonal building keeps its corners');
// A box and a steep gable roof keep their edges.
assert.equal(roundNormals(soup(new THREE.BoxGeometry(2, 3, 4))), null, 'a box keeps its edges');
{
  const g = new THREE.BufferGeometry();
  const ridge = 3, eave = 0, half = 5, len = 12;
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0, ridge, 0, -half, eave, 0, -half, eave, len, 0, ridge, 0, -half, eave, len, 0, ridge, len,
    0, ridge, 0, 0, ridge, len, half, eave, len, 0, ridge, 0, half, eave, len, half, eave, 0], 3));
  g.computeVertexNormals();
  assert.equal(roundNormals(g), null, 'a gable roof keeps its ridge');
}
// In a scene: the attribute goes on the round piece's geometry only, the face normal is
// untouched, and the material reads the smoothed normal for light alone.
{
  const group = new THREE.Group();
  const urn = new THREE.Mesh(soup(new THREE.CylinderGeometry(.4, .3, 1, 12)), new THREE.MeshStandardMaterial());
  urn.name = 'context:fair:furnishing:urn';
  const crate = new THREE.Mesh(soup(new THREE.BoxGeometry(1, 1, 1)), new THREE.MeshStandardMaterial());
  crate.name = 'context:fair:furnishing:crate';
  const tree = new THREE.Mesh(soup(new THREE.CylinderGeometry(.4, .3, 1, 12)), new THREE.MeshStandardMaterial());
  tree.name = 'context:fair:trees';
  group.add(urn, crate, tree);
  const before = Float32Array.from(urn.geometry.attributes.normal.array);
  const r = await smoothRoundPieces1893(group);
  assert.equal(r.geometries, 1, 'one round geometry smoothed: ' + JSON.stringify(r));
  assert.ok(urn.geometry.attributes.aRoundNormal?.normalized, 'the urn carries its round normals');
  assert.ok(!crate.geometry.attributes.aRoundNormal && !tree.geometry.attributes.aRoundNormal, 'a box and a tree carry none');
  assert.deepEqual(Array.from(urn.geometry.attributes.normal.array), Array.from(before), 'the face normal is untouched');
  const shader = { vertexShader: '#include <common>\nvoid main(){\n#include <beginnormal_vertex>\n#include <begin_vertex>\n}', fragmentShader: '', uniforms: {} };
  urn.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /attribute vec3 aRoundNormal;/);
  assert.match(shader.vertexShader, /#include <beginnormal_vertex>\s*\n\s*if \(dot\(aRoundNormal, aRoundNormal\) > 0\.25\) objectNormal = normalize\(aRoundNormal\);/);
  assert.match(urn.material.customProgramCacheKey(), /round-normals-1893-1$/);
  assert.ok(!crate.material.userData.roundNormals1893, 'the crate\'s material is left alone');
}
console.log('round normals 1893: turned pieces shade round, octagonal buildings, boxes and ridges keep their edges, face normals untouched');
