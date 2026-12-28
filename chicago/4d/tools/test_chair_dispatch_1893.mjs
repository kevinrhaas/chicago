#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4684. Check the approach and the working faces of the five hire desks.
import assert from 'node:assert/strict';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const T = await import('three');
const { createChairStations } = await import('../renderers/web/js/chair-stations-1893.js');
for (const detail of ['light', 'full']) {
  const { meshes, site } = createChairStations({ detail });
  assert.equal(meshes[0].count, 5);
  assert.match(site.note, /75 cents.*40 cents.*telephone/);
  const mesh = new T.Mesh(meshes[0].geometry, meshes[0].material);
  const ray = new T.Raycaster();
  function first(start, direction) {
    ray.set(new T.Vector3(...start), new T.Vector3(...direction).normalize());
    return ray.intersectObject(mesh, false)[0]?.point;
  }
  function near(got, want, feature) {
    assert.ok(Math.abs(got - want) < .004, feature + ' at ' + got + ' expected ' + want);
  }
  // Along the gap in the rank to the cashier. No desk floating above the plinth.
  for (let x = -.23; x <= .23; x += .11) {
    near(first([x, .185, 3], [0, 0, -1])?.z, -.32, 'counter foot');
  }
  const top = (x,z) => first([x, 1.6, z], [0, -1, 0])?.y;
  near(top(-.18, -.52), 1.09, 'cashier shelf');
  near(top(-.48, -.52), 1.14, 'book');
  near(top(.07, -.52), 1.098, 'change dish');
  for (const [x,y,z] of [[-.43,1.835,-1.555], [-.516,2.105,-1.75], [-.344,2.105,-1.75]]) {
    near(first([x, y, 3], [0, 0, -1])?.z, z, 'telephone');
  }
  // Both lines of the price board must be visible from the walk, over the chairs.
  for (const y of [1.72, 1.918]) {
    for (const x of [0, .45, .97]) {
      near(first([0, 1.58, 4], [x, y-1.58, -5.828])?.z, -1.828, 'prices');
    }
  }
  for (const x of [-2.1, -.7, .7, 2.1]) {
    near(top(x, 1.65), .552, 'seat');
    near(top(x, 2.05), .2495, 'footboard');
    near(top(x, 1.1), 1.019, 'push bar');
    for (const side of [-1, 1]) near(top(x + .37 * side, 1.53), .657, 'large wheel');
  }
  console.log(detail, 'five chair stations, counter and dispatch equipment, four chairs each');
}
