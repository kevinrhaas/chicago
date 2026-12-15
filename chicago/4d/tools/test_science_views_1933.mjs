#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createHallOfScience } = await import('../renderers/web/js/hall-of-science-1933.js');
const { fair_landmark: hall } = JSON.parse(await readFile(new URL('../data/context/1933.json', import.meta.url)));
const ring = i => hall.footprints.find(p => p.id === 'ring_' + i).pts;
const rostrum = hall.footprints.find(p => p.id === 'rostrum');
const centre = (a, b) => a.map((x, i) => (x + b[i]) / 2);
const [e, n] = centre(rostrum.pts[1], rostrum.pts[5]);
const base = 1.25, deck = base + hall.terrace_height_m;
const point = ([x, y], height) => new THREE.Vector3(x, base + height, -y);

for (const tier of ['light', 'full']) {
  const [mesh] = createHallOfScience(hall, () => base, null, tier);
  const hit = (eye, dir, far) => new THREE.Raycaster(eye, dir, 0, far).intersectObject(mesh)[0];
  function near(first, distance, name) {
    assert.ok(first && Math.abs(first.distance - distance) < .001, tier + ' ' + name);
  }

  // UIC 44 shows writing on the terrace side. The view from the lawn
  // in the Official Guide, p. 31, has a pale reverse and three open ties.
  const board = (offset, row, side) => hit(
    point([e + side * 4, n - offset * .019], rostrum.height_m + (700 - row) * .019),
    new THREE.Vector3(-side, 0, 0), 6);
  for (const side of [-1, 1]) {
    near(board(0, 50, side), 3.75, 'overhanging cap');
    near(board(side * 130, 290, side), 3.845, 'outboard standard');
    for (const h of [142, 327, 523]) near(board(side * 110, h, side), 3.905, 'bracket');
    for (const h of [202, 395]) assert.equal(board(side * 110, h, side), undefined, 'open return');
    assert.equal(board(0, 548, side), undefined, 'open landing beneath screen');
  }
  near(board(0, 200, 1), 3.84, 'plain back toward lagoon');
  for (let i = 0; i < 4; i++) near(board(-64 + i * 42.5, 236, -1), 3.823, 'signal window');
  const {position} = mesh.geometry.attributes;
  let letters = 0;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getX(i) - e + .21) < .001 &&
        Math.abs(position.getZ(i) + n) < 1.5 &&
        position.getY(i) > base + rostrum.height_m + 4) letters++;
  }
  if (tier === 'full') assert.ok(letters > 250, 'painted sponsor and Arcturus lettering');
  else assert.equal(letters, 0);

  // Check the eleven open balustrades between the twelve fins. Work at
  // mid-chord so that neither a fin nor a side jamb obstructs the cast.
  const [cx, cy] = centre(ring(0)[0], ring(16)[0]);
  const radius = ring(0)[0][0] - cx;
  const head = deck + 52 * .3048;
  for (let i = 19; i <= 29; i++) {
    const t = i * Math.PI / 16;
    const out = new THREE.Vector3(-Math.cos(t), 0, Math.sin(t));
    const anchor = new THREE.Vector3(cx, head, -cy)
      .addScaledVector(out, -(radius - 2.8) * Math.cos(Math.PI / 32));
    const rail = (x, h) => hit(anchor.clone().addScaledVector(out, .8)
      .add(new THREE.Vector3(x * Math.sin(t), h, x * Math.cos(t))), out.clone().negate(), 1.4);
    near(rail(0, -.4), .779, 'baluster');
    near(rail(.215, -.04), .744, 'top rail');
    assert.equal(rail(.215, -.4), undefined, 'light through cap');
    near(rail(.215, -.92), .8, 'blue wall below');
  }

  // Probe both mirrored banks of lower doors beside the stairs.
  for (const i of [3, 4, 11, 12]) {
    const [a,b] = ring(i);
    const right = point(b,0).sub(point(a,0)).normalize();
    const outside = new THREE.Vector3(-right.z, 0, right.x);
    const leaf = h => hit(point(centre(a,b), h).addScaledVector(outside, 1), outside.clone().negate(), 2);
    near(leaf(.035), .76, 'threshold');
    near(leaf(1.27), .851, 'metal bar');
    assert.ok(leaf(1.78).distance > .88, 'recessed door panel');
  }
  console.log(tier, position.count/3, 'triangles, Arcturus display, 11 open rails and four door banks');
}
