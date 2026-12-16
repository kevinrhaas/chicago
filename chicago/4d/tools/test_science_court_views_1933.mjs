#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Hall of Science, July 1933. See SCIENCE-VIEWS.md for the two elevations.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createHallOfScience } = await import('../renderers/web/js/hall-of-science-1933.js');
const { fair_landmark: hall } = JSON.parse(await readFile(new URL('../data/context/1933.json', import.meta.url)));
const part = id => hall.footprints.find(p => p.id === id);
const ring = i => part('ring_' + i).pts;
const deck = hall.terrace_height_m;
const point = ([e,n], y = 0) => new THREE.Vector3(e, y, -n);
const middle = (a,b) => point(a).lerp(point(b), .5);
const centre = middle(ring(0)[0], ring(16)[0]);

for (const tier of ['light', 'full']) {
  const [mesh] = createHallOfScience(hall, () => 0, null, tier);
  function distance(eye, direction, expected, name) {
    const [hit] = new THREE.Raycaster(eye, direction, 0, expected + .2).intersectObject(mesh);
    assert.ok(hit && Math.abs(hit.distance - expected) < .001,
      tier + ' ' + name + ' distance ' + hit?.distance + ', expected ' + expected);
    return new THREE.Color().fromBufferAttribute(mesh.geometry.attributes.color, hit.face.a).getHex();
  }
  // All eleven balcony fascias should stand clear of the glazed doors
  // below. All six slots in each apron should show the blue wall behind.
  for (let i = 19; i <= 29; i++) {
    const inward = centre.clone().sub(point(ring(i)[0])).normalize();
    const tangent = new THREE.Vector3(inward.z, 0, -inward.x);
    const chord = (point(ring(i)[0]).distanceTo(centre) - 2.8) * Math.cos(Math.PI / 32);
    const eye = centre.clone().addScaledVector(inward, 1.4 - chord);
    const outward = inward.clone().negate();
    const probe = (x,h,depth,label) => distance(eye.clone().addScaledVector(tangent, x).setY(deck + h),
      outward, 1.4 - depth, 'bay ' + i + ' ' + label);
    probe(.25, 1.12, .027, 'recessed glass');
    assert.equal(probe(0, 3.1, .92, 'apron'), 0xbf4333, 'red balcony face');
    probe(0, 4.23, .92, 'baluster');
    for (const x of [-1.965, -1.18, -.39, .39, 1.18, 1.965])
      assert.equal(probe(x, 4.23, 0, 'open slot'), 0x1f4270, 'blue through the rail');
    probe(.21, 4.49, .92, 'rail');
    distance(eye.clone().addScaledVector(outward, .84).setY(deck + 2), new THREE.Vector3(0,1,0),
      .84, 'soffit');
  }
  // Test the middle and both ends of every coping stone around the well.
  for (let i = 0; i < 32; i++) {
    const [, , c, d] = ring(i);
    for (const t of [.001, .5, .999]) {
      const edge = point(c).lerp(point(d), t);
      const radial = edge.clone().sub(centre).normalize();
      distance(edge.addScaledVector(radial, .17).setY(deck + 2), new THREE.Vector3(0,-1,0),
        .81, 'well cap ' + i);
    }
  }
  // Check both planes of the wall on the court. The narrow inner fork
  // must remain in Light. Only Full extrudes the long red uprights.
  for (const [id, start, rows] of [['west', 6.95, 3], ['great_hall', part('west').height_m, 2]]) {
    const {pts: [a,b], height_m} = part(id);
    const tangent = point(a).sub(point(b)).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
    const step = (height_m - .17 - start) / rows;
    for (const i of [1, 6, 12]) {
      const n = -3078 + i * 5.97;
      const wall = point(a).lerp(point(b), (n - a[1]) / (b[1] - a[1]));
      for (let j = 0; j < rows; j++) {
        const probe = (x,y,depth) => distance(wall.clone().addScaledVector(tangent, x)
          .addScaledVector(normal, 1).setY(start + (j + y) * step), normal.clone().negate(),
          1 - depth, id + ' fork ' + i + '/' + j);
        probe(-.52, .65, tier === 'light' ? .37 : .485);
        probe(-.16, .54, .37);
        probe(-.16, .82, .33);
        probe(.47, .53, .37);
      }
    }
  }
  // Four door banks below the inner terrace, two on each side
  // of the rostrum. Measure the frame, jamb, transom and glazing.
  const court = part('court').pts;
  for (const i of [0, 2]) {
    const a = point(court[i + 1]), b = point(court[i]);
    const along = b.clone().sub(a).normalize();
    const out = new THREE.Vector3(-along.z, 0, along.x);
    for (const t of [.25, .75]) {
      const eye = a.clone().lerp(b, t).addScaledVector(out, 1);
      const check = (x,y,d,label) => distance(eye.clone().addScaledVector(along, x).setY(y),
        out.clone().negate(), 1 - d, label);
      check(6.37, 1.25, .64, 'deep jamb');
      check(1.24, 1.25, tier === 'full' ? .33 : .22, 'frame between pairs');
      check(.65, 2.3, tier === 'full' ? .37 : .20, 'transom');
      check(.65, 1.32, .173, 'glaze');
    }
  }
  console.log(tier, 'Hall of Science, eleven open balcony rails, continuous well, five relief tiers and four door banks');
}
