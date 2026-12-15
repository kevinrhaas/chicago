#!/usr/bin/env node
// General Exhibits and the public walks between Science and Twenty-third Street.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { WALK } = await import('../renderers/web/js/travel-settings.js');
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');

const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, yawDelta: 0, pitchDelta: 0, flying: false, clearLook() {} };

const routes=JSON.parse(await readFile(new URL('traces/fairgrounds/1933/lagoon-walks.json',dataBase),'utf8')).features;
const paths=[
  "West pavilion promenade",
  "South wing to General Exhibits",
  "Court of Honor north portico walk",
  "Hall of Science south entrance",
  "General Exhibits lagoon promenade",
  "Walk from the Hall of Science to Religion",
  "Concession and publishers link",
  "Monitor pavilion approach",
  "Hall of Religion rear walk",
  "Hall of Religion lagoon garden",
  "Hall of Religion auditorium walk",
  "Hall of Religion tower path",
  "Hall of Religion south garden walk",
  "General Exhibits gallery walk 1",
  "General Exhibits gallery walk 2",
  "General Exhibits gallery walk 3",
  "General Exhibits gallery walk 4",
  "General Exhibits gallery walk 5",
  "General Exhibits western gallery",
  "Garden of Comfort link",
  "Garden of Comfort kiosk row",
  "Garden of Comfort rear path",
  "Sinclair and Firestone promenade",
  "Diorama and restaurant walk",
  "Lunch room entrance",
  "Walgreen garden path",
  "Twenty-third Street main gate",
  "Firestone arcade approach",
  "Firehouse and workshops",
  "Storehouse passage",
  "Carpenter shop passage"
];
for (const detail of ['full', 'light']) {
  const originalFetch = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1933.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId: '1933', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const walker=createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks:city.decks,spawn:scene.spawn});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const {state}=walker;
  let metres=0;
  for(const name of paths) {
    const line=routes.find(r=>r.name===name)?.line;
    assert(line?.length>1,name);
    // Reverse the walk and change pace. Turn at the corners, without
    // teleporting to the other side of a wall or stepping over a pool.
    for(const sprint of [false,true]) {
      const [start,...points]=sprint?[...line].reverse():line;
      walker.teleport({local_e:start[0],local_n:start[1]});
      for(const [e,n] of points) {
        let left=Math.hypot(e-state.e,n-state.n);
        if(!sprint)metres+=left;
        const speed=sprint?WALK.sprintSpeed:WALK.speed;
        while(left>.002) {
          const yawDelta=-Math.atan2(e-state.e,n-state.n)-state.yaw;
          walker.update(Math.min(.05,left/speed),{...move,sprint,yawDelta});
          const after=Math.hypot(e-state.e,n-state.n);
          assert(dry(state.e,state.n)&&!state.blocked&&after<left-.001&&Math.abs(after-(left-Math.min(.05*speed,left)))<.001,
            name+' blocked at '+state.e+', '+state.n+' approaching '+[e,n]);
          left=after;
        }
      }
    }
  }
  city.dispose();
  console.log(detail,paths.length,'lagoon routes,',metres.toFixed(1),'metres walked both ways');
}
