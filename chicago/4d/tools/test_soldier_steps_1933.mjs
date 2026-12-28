#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Soldier Field. Start on real ground, take a radial aisle up, cross
// the concourse into a gallery and come back down to the field on foot.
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
const { createWalker, WALK } = await import('../renderers/web/js/walker.js');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const read = async path => JSON.parse(await readFile(new URL('../data/' + path, import.meta.url)));
const scene = await read('scenes/1933.json');
const data = await read('context/1933.json');
const field = await loadHeightfield(scene.terrain_epoch);
const terrain = {surfaceHeight:field.sample, walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n) || field.sample(e,n) <= field.meta.water_surface_m};
const stadium = data.fair_districts.flatMap(d=>d.buildings).find(r=>r.id === 'soldier_field');
const [bowl,east,west] = stadium.parts;
const datum = Math.min(...bowl.pts.map(([e,n]) => field.sample(e,n)));
const top = datum + bowl.height_m;
const half = bowl.pts.length / 2;
const inside = bowl.pts.slice(1,half+1);
const outside = [bowl.pts[0],...bowl.pts.slice(half+1).reverse()];
const mix = (a,b,u) => a.map((v,i)=>v+(b[i]-v)*u);
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const close = (a,b) => Math.abs(a-b) < .002;

// First and last straight stretches run in opposite directions.
// Sample one open and one colonnaded section each, plus the south curve.
function aisle(j,u) {
  const at = rim => mix(rim[j-1],rim[j],u);
  const front = at(inside), back = at(outside), depth = distance(front, back);
  return m => mix(front,back,m/depth);
}

for (const detail of ['full','light']) {
  const {pieces,decks,footprints} = await createFairDistricts(
    [{year:'1933',buildings:[stadium]}],field.sample,null,detail);
  const meshes = pieces.map(p=>p.piece);
  assert.equal(meshes.length,1);
  const triangles=meshes[0].geometry.attributes.position.count/3;
  console.log(detail, triangles, 'triangles and', decks.length, 'walking surfaces');
  // A crossed roof quad showed the pale entablature through the tiles.
  // Sample both halves of each slope, including the short cross roofs.
  const above = ([e,n]) => new THREE.Raycaster(new THREE.Vector3(e,datum+40,-n),
    new THREE.Vector3(0,-1,0)).intersectObjects(meshes,false)[0];
  for(const {pts:[a,b,c,d],height_m:h} of [east,west]) {
    const at=(u,v)=>mix(mix(a,d,u),mix(b,c,u),v);
    const length=distance(a,d)>distance(b,c)?distance(a,d):distance(b,c);
    for(const v of [.18,.37,.63,.82]) {
      for(const u of [.17,.35,.52,.69,.84]) {
        const hit=above(at(u,v));
        const expected=datum+h+2.4*Math.min(v,1-v);
        assert.ok(Math.abs(hit?.point.y-expected)<.035,detail+' long roof '+[u,v,hit?.point.y,expected]);
      }
      for(const u of [3.5,9.5,length-3.5,length-9.5]) {
        const hit=above(at(u/length,v));
        assert.ok(Math.abs(hit?.point.y-(datum+h+1.45*(1-3/7.2)))<.07,'pavilion roof '+u);
      }
    }
  }
  for(const [e,n,turf] of [[1746,-2728,true],[1782,-2728,false],[1710,-2728,false],[1753,-2815,false]]) {
    const hit=above([e,n]);
    assert.ok(close(hit?.point.y,datum+.045),'track and infield meet at grade '+[e,n]);
    const paint=hit.object.geometry.attributes.color;
    assert.equal(paint.getY(hit.face.a)>paint.getX(hit.face.a),turf,'grass inside the cinders');
  }
  for(let n=-2660;n<=-2530;n+=10)assert.ok((above([1736,n])?.point.y ?? datum)<datum+.05,'open north end '+n);
  assert.deepEqual(footprints.map(f=>f.pts),stadium.parts.map(p=>p.pts),'retain the traced map');
  assert.ok(footprints.every(f=>Array.isArray(f.walls)), 'the stairs replace the solid footprint');
  assert.ok(decks.length < 150, 'index a flight together rather than every riser');
  assert.ok(decks.every(d=>d.noFall && Number.isFinite(d.y)));
  assert.equal(new Set(decks.map(d=>d.id)).size,decks.length);
  const walker = createWalker({camera:new THREE.PerspectiveCamera(),terrain,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const {state} = walker;
  const here = () => [state.e,state.n];
  const input = {forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
  const checkFloor = () => {
    const {e,n,groundY:y} = state;
    const ray = new THREE.Raycaster(new THREE.Vector3(e,y+.15,-n),new THREE.Vector3(0,-1,0),0,.3);
    assert.ok(ray.intersectObjects(meshes,false).some(h=>close(h.point.y,y)),
      detail+' feet on the visible tread at '+here()+' height '+y);
  };
  function walk(goal, direction=0) {
    const levels = new Set();
    for(let i=0;i<800 && distance(here(),goal)>.09;i++) {
      state.yaw = -Math.atan2(goal[0]-state.e,goal[1]-state.n);
      const before = state.groundY;
      walker.update(.02,input);
      const change = state.groundY-before;
      assert.ok(Math.abs(change)<=WALK.stepUp+.001 && change*direction>=-.001,'no high step or fall at '+here());
      if(change) levels.add(state.groundY);
      if(direction && state.groundY>datum+.1 && i%157===100) checkFloor();
    }
    assert.ok(distance(here(),goal)<.1,detail+' stalled at '+here()+' going to '+goal);
    if(direction) assert.ok(levels.size>70,'climb the individual steps at '+goal);
    return levels;
  }
  function trip(at,reach,gallery=[]) {
    const start = at(-4), crest = at(reach);
    walker.teleport({local_e:start[0],local_n:start[1]});
    assert.ok(Math.abs(state.groundY-datum)<.25,'accessible from field level');
    walk(crest,1);
    assert.ok(close(state.groundY,top),'reach the rear concourse at '+crest);
    checkFloor();
    if(gallery.length) {
      for(const p of gallery) walk(p);
      assert.ok(close(state.groundY,top+.2),'reach the open colonnade');
      checkFloor();
      for(const p of gallery.slice().reverse()) walk(p);
      walk(crest);
    }
    walk(start,-1);
    assert.ok(Math.abs(state.groundY-datum)<.25,'descend back to the field');
  }
  // Move along the inside of the gallery before going between two columns.
  function gallery(part,along) {
    const [a,b,c,d] = part.pts;
    const at = t => mix(mix(a,d,along),mix(b,c,along),t);
    return [at(part===east ? .98 : .02),at(.5),at(.75)];
  }
  // Sample every radial path. A missing tread on a narrow bank must not
  // disappear between the representative journeys below.
  function checkFlight(at) {
    let h = datum, rises = 0;
    for(let d=-.25; d<56 && h<top-.002; d+=.09) {
      const y = walker.surfaceAt(...at(d));
      assert.ok(y>=h-.002 && y-h<=WALK.stepUp,'broken flight at '+at(d));
      if(y>h+.01) rises++;
      h = y;
    }
    assert.ok(close(h,top) && rises===95, 'seven approach steps and two treads per row at '+at(0));
  }
  for(const j of [1,26]) for(let i=0;i<16;i++) checkFlight(aisle(j,(i+.5)/16));
  for(let j=2;j<26;j+=2) checkFlight(aisle(j,.99));

  const open = aisle(1,3.5/16);
  trip(open,47);
  trip(aisle(1,11.5/16),35,gallery(east,.5));
  trip(aisle(26,3.5/16),36.8,gallery(west,.5));
  trip(aisle(26,11.5/16),48.7);
  trip(aisle(12,.99),51.5);
  // Enter along the mid-level crosswalk, then return by the next aisle.
  const begin = open(-4), next = aisle(1,4.5/16);
  walker.teleport({local_e:begin[0],local_n:begin[1]});
  walk(open(17));
  assert.equal(walk(next(16.6)).size,0,'level passage between the banks');
  walk(next(-4));
  assert.ok(close(state.groundY,datum));

  // The front of a timber bench is higher than a single permitted step.
  const row = aisle(1,4/16), foot = row(2.3), bench = row(2.7);
  assert.ok(walker.surfaceAt(...bench)-walker.surfaceAt(...foot)>WALK.stepUp);
  for(const [e,n] of [foot,bench]) {
    walker.teleport({local_e:e,local_n:n});
    checkFloor();
  }
  // A sprint at 20 frames/s crosses several thin treads per update.
  // Make it all the way up and stop safely against the rear parapet.
  const crest = open(47);
  walker.teleport({local_e:begin[0],local_n:begin[1]});
  state.yaw = -Math.atan2(crest[0]-state.e,crest[1]-state.n);
  for(let i=0;i<140;i++) walker.update(.05,{...input,sprint:true});
  assert.ok(state.blocked && distance(crest,here())<.5 && close(state.groundY,top));
  console.log(detail,'Soldier Field: 44 profiles, five climbs and returns, both colonnades, crosswalk and sprint');
}
