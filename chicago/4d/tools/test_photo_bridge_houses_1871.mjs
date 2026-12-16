// SPDX-License-Identifier: GPL-3.0-or-later
// T-4388. Read the actual pane, roof and body vertices of the city bridge asset.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import test from 'node:test';

const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  return s==='three' ? {url:'${three}',shortCircuit:true} : next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { bridgeHouses, collectHouseFrames } = await import('../renderers/web/js/bridge-houses-1871.js');
const load = name => readFileSync(new URL('../data/context/1871' + name, import.meta.url));
const data = load('/bridges.glb'), size = data.readUInt32LE(12);
const doc = JSON.parse(data.toString('utf8',20,20+size));
const decks = JSON.parse(load('.json')).walk_decks.filter(d => d.kind === 'bridge');
const frames = [], roofs = [], walls = [];
function vec3(index) {
  const a = doc.accessors[index], b = doc.bufferViews[a.bufferView];
  assert.equal(a.componentType,5126);
  return new THREE.BufferAttribute(new Float32Array(data.buffer,
    data.byteOffset+28+size+(b.byteOffset??0)+(a.byteOffset??0),a.count*3),3);
}
for (const node of doc.nodes.filter(n => n.extras?.layer === 'bridge_tender')) {
  for (const part of doc.meshes[node.mesh].primitives) {
    const position = vec3(part.attributes.POSITION);
    const material = doc.materials[part.material].name;
    if (material === '1871_iron') {
      collectHouseFrames({attributes:{position,normal:vec3(part.attributes.NORMAL)}},frames);
    } else for (let i = 0; i < position.count; i++) {
      (material === '1871_timber' ? walls : roofs).push(new THREE.Vector3().fromBufferAttribute(position,i));
    }
  }
}

test('each iron pane locates one actual tender wall and roof, with street door toward the deck', () => {
  const found = new Set();
  assert.equal(frames.length,22);
  for (const frame of frames) {
    assert(Math.abs(frame.determinant()-1) < .001);
    const xyz = (x,y,z) => new THREE.Vector3(x,y,z).applyMatrix4(frame);
    const foot = xyz(0,0,0), street = xyz(0,0,-1.45);
    for (const x of [-1,1]) {
      const ridge = xyz(x*1.7,3.5,0);
      assert(roofs.some(v => v.distanceTo(ridge)<.002));
      for (const z of [-1,1]) {
        const corner = xyz(x*1.5,2.5,z*1.2);
        assert(walls.some(v => v.distanceTo(corner)<.002));
      }
    }
    const deck = decks.find(d => {
      const [a,b] = d.pts.slice(0,2).map(([e,n])=>new THREE.Vector3(e,d.y,-n));
      const [c] = d.pts.slice(3).map(([e,n])=>new THREE.Vector3(e,d.y,-n));
      const closest = new THREE.Line3(a,c).closestPointToPoint(street,true,new THREE.Vector3());
      return closest.distanceTo(street)<.01 && b.distanceTo(foot)>a.distanceTo(foot);
    });
    assert(deck, 'the doorway must meet its own street edge');
    found.add(deck.id);
  }
  assert.equal(found.size,decks.length);
  assert.equal(bridgeHouses([],false),null);
});

for (const light of [false,true]) test('one fixed batch, bounded geometry and visible set on '+(light?'light':'full'), () => {
  const mesh = bridgeHouses(frames,light), g = mesh.geometry;
  assert.equal(mesh.count,frames.length);
  assert.deepEqual(mesh.userData.layers,['bridge_tender']);
  assert.equal(mesh.castShadow,false);
  assert(g.attributes._confidence.allOnes);
  assert(g.attributes.position.array.every(Number.isFinite));
  console.log((light?"light":"full")+" triangles per house",g.index.count/3);
  assert(g.index.count/3 <= (light ? 400 : 520));
  const positions = g.attributes.position;
  g.computeBoundingBox();
  assert(g.boundingBox.max.y <= 3.54 && g.boundingBox.min.y >= -.001);
  assert(g.boundingBox.max.z <= 1.5 && g.boundingBox.min.z >= -1.65);
  assert(g.boundingBox.max.x < 1.8 && g.boundingBox.min.x > -1.8);
  const has = (x,y,z) => {
    for (let i=0;i<positions.count;i++) if (Math.abs(positions.getX(i)-x)<.001 &&
      Math.abs(positions.getY(i)-y)<.001 && Math.abs(positions.getZ(i)-z)<.001) return true;
    return false;
  };
  assert(has(.48,2.1,-1.262),'street door');
  assert(has(.5,1.523,1.2575),'sash middle rail');
  const eye = new THREE.Vector3().setFromMatrixPosition(frames[2]);
  const visible = {intersectsSphere: () => true};
  mesh.selectHouses(visible, eye.clone().setY(900), 430);
  assert.equal(mesh.count,0,'distant overview keeps the original GLB without tiny details');
  mesh.selectHouses(visible, eye, 430);
  assert(mesh.count > 0 && mesh.count < frames.length,'only nearby houses need trim');
  const select = n => mesh.selectHouses({intersectsSphere: s =>
    s.center.distanceTo(new THREE.Vector3().setFromMatrixPosition(frames[n])) < 3}, eye.setFromMatrixPosition(frames[n]), 430);
  select(2);
  assert.equal(mesh.count,1);
  const rev = mesh.instanceMatrix.version;
  select(2);
  assert.equal(mesh.instanceMatrix.version,rev);
  mesh.selectHouses({intersectsSphere:()=>false}, eye, 430);
  assert.equal(mesh.visible,false);
  select(0);
  assert.equal(mesh.visible,true);
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(0,matrix);
  assert(matrix.elements.every((value,i)=>Math.abs(value-frames[0].elements[i])<.001));
  mesh.dispose(); g.dispose(); mesh.material.dispose();
});
