// SPDX-License-Identifier: GPL-3.0-or-later
/** T-4935: the 1893 Prairie Avenue houses leave a street view 1.5 km off, and stay near by and from the air. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,n){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return n(s,c);}`));
const THREE = await import('three');
const { farHouses, HIDE_BEYOND_M, OVER_ROOFS_M } = await import('../renderers/web/js/far-houses-1893.js');

const far = farHouses(), eye = (e, n, y = 5.7) => new THREE.Vector3(e, y, -n);
assert.equal(far.update(eye(0, 0)), true, 'nothing measured yet: drawn');
const house = new THREE.Mesh(new THREE.BoxGeometry(20, 15, 20)); house.position.copy(eye(1300, -2900, 10)); house.updateMatrixWorld();
far.home.add(house); far.measure();
assert.equal(far.update(eye(454.3, -804.6)), false, 'LaSalle and Adams from the street');
assert.equal(far.update(eye(454.3, -804.6, OVER_ROOFS_M + 30)), true, 'the same place from the air');
assert.equal(far.update(eye(1300, -2900 + HIDE_BEYOND_M - 50)), true, 'inside the reach');
assert.equal(far.update(eye(1300, -2850)), true, 'at the door');
const main = fs.readFileSync(new URL('../renderers/web/js/main.js', import.meta.url), 'utf8');
assert.match(main, /prairieFar\?\.update\(camera\.position\)/);
console.log('far houses 1893: 5 stands ok');
