#!/usr/bin/env node
/** T-4258. Match the 1933 walker to the actual treads of the reused web GLB. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const id = 'shortall_gregory_house_1638_prairie_front';
const json = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));

// The Hall of Science probe already registered the local Three.js imports.
// Load just the building for these rays. Its stair is absent from context.
export async function shortallModel(ground) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { asset, placement } = await json('data/sidecars/1933/' + id + '.json');
  const { local_e:e, local_n:n, rotation_deg } = placement;
  const bytes = await readFile(new URL('assets/' + asset.replace(/^gltf\//, 'web/'), root));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  scene.position.set(e, ground(e,n), -n);
  scene.rotation.y = -rotation_deg * Math.PI / 180;
  scene.updateMatrixWorld(true);
  return scene;
}

async function test() {
  const vendor = new URL('renderers/web/vendor/three-0.185.1/', root).href;
  register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
    if (s === 'three') return { url:'${vendor}three.module.js', shortCircuit:true };
    if (s.startsWith('three/addons/')) return { url:'${vendor}addons/'+s.slice(13), shortCircuit:true };
    return next(s,c);
  }`), import.meta.url);
  const THREE = await import('three');
  const { createWalker } = await import('../renderers/web/js/walker.js');
  const { WALK } = await import('../renderers/web/js/travel-settings.js');
  const { houseFrame } = await import('../renderers/web/js/prairie-frame-1933.js');
  const { house1933 } = await import('../renderers/web/js/shortall-1933.js');
  const { loadHeightfield } = await import('./measure_anchors.mjs');
  const scene = await json('data/scenes/1933.json');
  assert.ok(scene.structure_ids.includes(id));
  const { footprint } = await json('data/sidecars/1933/' + id + '.json');
  const field = await loadHeightfield(scene.terrain_epoch);
  const ground = field.sample;
  const terrain = { surfaceHeight:ground, walkHeight:ground,
    isWater:(e,n)=>!field.contains(e,n) || ground(e,n)<=field.meta.water_surface_m };
  const frame = houseFrame(id, ground);
  const { xy, base } = frame;
  const model = await shortallModel(ground);
  const down = new THREE.Vector3(0,-1,0);
  const move = { forward:1, strafe:0, yawDelta:0, pitchDelta:0, flying:false, clearLook(){} };
  for (const detail of ['full','light']) {
    const { footprints, decks } = house1933({ ground, frame, detail });
    const walls = [{ id, pts:footprint.polygon.map(p=>xy(...p)) }];
    const walker = createWalker({ camera:new THREE.PerspectiveCamera(), terrain, footprints:walls, decks, spawn:scene.spawn });
    walker.setContextFootprints(()=>footprints);
    const state = walker.state;
    const climbed = [];
    // Probe the centre of each deck and both sides of every tread. The
    // original stair stops at the upper landing beside the entrance doors.
    for (let k=0; k<10; k++) {
      const step = decks.find(d=>d.id==='prairie_shortall:'+(k+3));
      assert.equal(step?.kind,'step');
      const h = base + (k+1)*.155;
      assert.ok(Math.abs(step.y-h)<.001, step.id);
      const [e,n] = step.pts.reduce(([x,y],[a,b])=>[x+a/4,y+b/4],[0,0]);
      for (const [x,y] of [[e,n], ...[6.06,7].map(v=>xy(k===9?.82:5.02-(k+.5)*.36,v))]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(x,h+.05,-y),down,0,.1);
        const hit = ray.intersectObject(model,true)[0];
        assert.ok(hit && Math.abs(hit.point.y-h)<.003,step.id+' drawn height');
        assert.equal(walker.surfaceAt(x,y),step.y,step.id+' walking height');
      }
      climbed.push([e,n,h]);
    }
    const front = [[14.25,.4475],[10.51,.4475],[9.17,.4475],[9.17,6.53],[5.1,6.53]].map(p=>xy(...p));
    const rear = [[9.17,6.53],[6.32,6.53],[6.32,-3.68],[-24.91,-3.68],[-28,-2.38],[-45,-2.38]].map(p=>xy(...p));
    const next = [[14.23,14.465],[5.32,14.465],[2.12,14.465]].map(p=>xy(...p));
    for (const sprint of [false,true]) {
      const speed = sprint ? WALK.sprintSpeed : WALK.speed;
      const stairs = sprint ? [climbed.at(-1)] : climbed;
      const approach = [...front,...stairs,[...xy(.42,6.53),base+1.55]];
      for (const route of [approach,rear,next]) for (const path of [route,[...route].reverse()]) {
        walker.teleport({ local_e:path[0][0], local_n:path[0][1], yaw_deg:0 });
        for (const [e,n,h] of path.slice(1)) {
          const distance = ()=>Math.hypot(e-state.e,n-state.n);
          while (distance()>.03) {
            const before = distance();
            state.yaw = Math.atan2(state.e-e,n-state.n);
            walker.update(Math.min(.05,before/speed),{...move,sprint});
            assert.ok(distance()<before-.001,'blocked approaching '+[e,n]);
          }
          if (h!==undefined) assert.ok(Math.abs(state.groundY-h)<.003,'wrong step underfoot');
        }
      }
    }
    for (const v of [-2,4]) {
      const [e,n] = xy(13,v);
      walker.teleport({ local_e:e, local_n:n, yaw_deg:270-frame.theta*180/Math.PI });
      for (let i=0; i<60; i++) walker.update(.05,move);
      assert.ok(state.e>xy(10.8,v)[0] && state.e<xy(11.25,v)[0],'iron fence');
    }
    console.log(detail,'1638 Prairie, ten GLB levels, gate, porch, service drive and 1636 stair passed');
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) await test();
