// SPDX-License-Identifier: GPL-3.0-or-later
// T-4786. Check the near bridge house finish in local coordinates.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';

const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three' ? {url:'${three}',shortCircuit:true} : next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { bridgeHouses } = await import('../renderers/web/js/bridge-houses-1871.js');

for (const light of [false, true]) test('fitted glass and boarding on ' + (light ? 'light' : 'full'), () => {
  const mesh = bridgeHouses([new THREE.Matrix4()], light);
  const g = mesh.geometry, {position, color, normal} = g.attributes;
  assert(mesh.isInstancedMesh && !Array.isArray(mesh.material));
  assert(g.index.count / 3 <= (light ? 400 : 520));
  const close = (a,b) => Math.abs(a-b) < .0001;
  const corners = Array.from({length:position.count}, (_,i) => i);
  const pane = corners.filter(i => close(position.getZ(i), 1.221));
  assert.equal(pane.length, 12);
  const edges = [-.5,-.165,.165,.5];
  for (let j = 0; j < 3; j++) {
    const [a,b,c,d] = pane.slice(j*4,j*4+4);
    for (const i of [a,b,c,d]) {
      assert(normal.getZ(i) > .99);
      assert(close(position.getX(i), edges[j + Number(i===b || i===c)]));
      assert(close(position.getY(i), i===a || i===b ? 1.1 : 1.9));
    }
    assert(color.getZ(c) > color.getZ(b));
  }
  const rows = light ? 10 : 20;
  for (const side of [-1,1]) {
    const laps = corners.filter(i => close(position.getZ(i), side*1.216));
    assert.equal(laps.length, 2*(rows + (side > 0 ? rows*2/5 : 0)));
    for (const i of laps) {
      assert(normal.getZ(i)*side > .98 && normal.getY(i) > 0);
      const y = position.getY(i);
      if (side > 0 && y < 1.9 && y + 2.5/rows > 1.1) {
        assert(Math.abs(position.getX(i)) >= .5);
      }
    }
    const gable = corners.filter(i => close(position.getX(i),side*1.512));
    assert.equal(gable.length,20);
    assert(gable.every(i => normal.getX(i)*side > .99));
  }
  const lining = corners.filter(i => close(position.getY(i),3.49));
  assert.equal(lining.length,4);
  assert(lining.every(i => normal.getY(i) < -.8));
  g.dispose();
  mesh.material.dispose();
  mesh.dispose();
});
