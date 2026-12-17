#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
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
const { createContext } = await import('../renderers/web/js/context.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const { spotTarget, comparisonNote } = await import('../renderers/web/js/photos-tab.js');
const pictures = JSON.parse(await readFile(new URL('pictures/1893.json', dataBase)));
const paths = new Map();
for (const district of ['honor','north','midway']) {
  const source = new URL('traces/fairgrounds/1893/' + district + '-walks.json', dataBase);
  for (const f of JSON.parse(await readFile(source)).features) if (f.line) paths.set(f.name,f.line);
}

const station = 'Transportation Annex Elevated approach';
const routes = [
  station, 'Gallery garden terrace', 'Colorado and Michigan', 'New South Wales',
  'Illinois east walk', 'Illinois crescent', 'Horticulture north court', 'Horticulture south court',
  'Polish Café approach', 'Annex and track displays', 'Transportation Annex trackside walk',
  'West subway entrance approach from 60th Street', 'North compound passage',
  'Java Village twin entrances', 'Java Village east entrance', 'Java Village inner court',
  'Windmills and French Colonies walk', 'Outdoor exhibits to Anthropology',
  'Ho-o-den north path', 'Ho-o-den east path', 'Ho-o-den east stair',
  'Hunters’ Camp path', 'Hunters’ Camp cabin', 'Hunters’ Camp bridge landing',
];
const idle = { ...move, forward: 0 };

for (const detail of ['light', 'full']) {
  const original = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href,new URL('context/1893.json',dataBase).href);
      return new Response(await readFile(url),{headers:{'content-type':'application/json'}});
    };
    city = await createContext({sceneId:'1893',dataBase,terrain,detail});
  } finally {
    globalThis.fetch = original;
  }
  const camera = new THREE.PerspectiveCamera(65,1,.1,5000);
  const walker = createWalker({camera,terrain,spawn:scene.spawn,decks:city.decks});
  walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
  const s = walker.state;
  const dist = (e,n) => Math.hypot(e-s.e,n-s.n);

  // Teleport alone cannot detect a stand inside another exhibit. The
  // first idle frame resolves collisions even when no key is held.
  function stand(e,n,label) {
    assert.ok(dry(e,n),label+' on wet ground');
    walker.teleport({local_e:e,local_n:n});
    walker.update(.05,idle);
    assert.ok(!s.flying && dist(e,n)<.01,label+' displaced from '+[e,n]);
  }

  // Turn at the bends, never jump to them. Walk back without resetting
  // between the last bend and the return. Include the station climb.
  function walk(path,label) {
    let metres=0;
    for (const [e,n] of path) {
      walker.teleport({yaw_deg:Math.atan2(e-s.e,n-s.n)*180/Math.PI});
      while (dist(e,n)>.16) {
        const before=dist(e,n), y=s.groundY;
        walker.update(.05,move);
        const progress=before-dist(e,n);
        assert.ok(progress>.02 && !s.flying && dry(s.e,s.n) && Math.abs(s.groundY-y)<=.35,
          label+' blocked near '+[s.e,s.n]);
        metres+=progress;
      }
    }
    return metres;
  }
  let metres=0;
  for (const name of routes) {
    const line=paths.get(name);
    assert.ok(line?.length>=2,name);
    stand(...line[0],name);
    metres+=walk(line.slice(1),name);
    if (name===station) {
      const grade=s.groundY;
      const floor=city.decks.find(d=>d.id==='rail:station-concourse');
      const target=[0,1].map(i=>floor.pts.reduce((sum,p)=>sum+p[i],0)/floor.pts.length);
      metres+=walk([target],name);
      assert.ok(Math.abs(s.groundY-grade-14.54)<.03,'concourse rise');
      metres+=walk([line.at(-1)],name);
      assert.ok(Math.abs(s.groundY-grade)<.03,'back at station entrance');
    }
    metres+=walk(line.slice(0,-1).reverse(),name);
  }

  // T-4383. Close views of photographed details from outside the buildings.
  // Keep these independent of the registered historic camera positions.
  const approaches = [
    ['cold_storage_house',4246,-12036,180,30],
    ['forestry_building',5529.15,-12282.95,141.99,14],
    ['dairy_1893',5447.4,-12334.4,48.6,14],
    ['anthropology',5468,-12352,140,22],
    ['us_government',4665,-11234.5,67.8,19],
    // T-4385. Midway courts and shopfronts seen from the public walks.
    ['midway_7',3021.89,-11148.79,89.61,16],
    ['midway_7',3026.39,-11148.76,89.61,15],
    ['midway_18',3296.1,-11042.5,180,24],
    ['midway_20',3484.72,-11115.8,180,13],
    ['midway_24',3700.27,-11090.51,329.41,14.46],
    ['midway_24',3693.2,-11096,0,26],
    ['midway_37',3825.85,-11096,0,10],
    ['midway_37',3826,-11067,58,-7],
    ['midway_29',3881.5,-11098,0,16],
    ['midway_29',3896.75,-11088,319,42],
    // T-4394. State houses from their public approaches.
    ['state_new_york',4530.68,-10609,359.6,17],
    ['state_new_york',4514.6,-10589,0,28],
    ['state_new_york',4527.98,-10592.2,0,-12],
    ['state_washington',4294,-10680,264,15],
    ['state_washington',4298,-10665,246,32],
    ['state_michigan',4288.5,-10769,35,22],
    ['state_michigan',4290.6,-10740.92,90,37],
    ['state_ohio',4374.8,-10763.7,289.46,13],
    ['state_ohio',4380.42,-10755.53,259,12],
    ['state_iowa',4689,-10507,325,20],
    ['state_iowa',4684,-10512,350,16],
  ];
  for (const [id,e,n,yaw,pitch] of approaches) {
    stand(e,n,id);
    camera.position.set(s.e,s.groundY+1.65,-s.n);
    camera.rotation.set(pitch*Math.PI/180,-yaw*Math.PI/180,0,'YXZ');
    camera.updateMatrixWorld();
    assert.equal(city.pickAt({x:0,y:0},camera)?.id,id,detail+' approach to '+id);
  }

  let spots=0;
  const gallery=new Set(['fair-1893-agriculture']);
  const comparisons=new Map([
    ['fair-1893-anthropology',6], ['fair-1893-cairo',22],
    ['fair-1893-cairo-minaret',10], ['fair-1893-libbey-field',29],
  ]);
  for (const [id,photos] of Object.entries(pictures.by_structure)) {
    const placement=city.exhibitRecord(id).sidecar.placement;
    for (const photo of photos) {
      const pose=spotTarget(photo,placement);
      if (gallery.delete(photo.id)) assert.ok(!pose && photo.view_note,photo.id);
      if (comparisons.has(photo.id)) {
        const metres=comparisons.get(photo.id);
        assert.ok(pose,photo.id);
        assert.equal(photo.spot.closer_m,metres);
        assert.equal(comparisonNote(photo),metres+' m closer than the estimated camera position');
        comparisons.delete(photo.id);
      }
      if (!pose) continue;
      spots++;
      stand(pose.e,pose.n,photo.id);
      if (id==='anthropology') {
        assert.equal(photo.spot.closer_m,6);
        camera.position.set(s.e,s.groundY+1.65,-s.n);
        camera.rotation.set(pose.pitch*Math.PI/180,-pose.yaw*Math.PI/180,0,'YXZ');
        camera.updateMatrixWorld();
        assert.equal(city.pickAt({x:0,y:0},camera)?.id,id);
        // Reach the spot from the adjoining promenade on foot as well.
        const approach=[5403.65,-12400.4];
        stand(...approach,photo.id);
        metres+=walk([[pose.e,pose.n],approach],photo.id);
      }
    }
  }
  assert.equal(gallery.size,0);
  assert.equal(comparisons.size,0);
  assert.ok(spots>=19);
  city.dispose();
  console.log('1893',detail,routes.length,'walks out and back,',metres.toFixed(1),'m,',spots,'photo stands');
}
