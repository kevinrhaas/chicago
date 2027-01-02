#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4271. Exercise the real loader, geometry batches and picks without a GPU.
// Pass --stairs to walk both kinds of stoop in the same loaded district.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { loadScene, resolveBases } = await import('../renderers/web/js/scene-loader.js');
const { createConfidenceView } = await import('../renderers/web/js/confidence.js');
const { createBuildings, assetPhase } = await import('../renderers/web/js/buildings.js');
const { createContext, placedPrairieModels, prairieLandings } = await import('../renderers/web/js/context.js');
const { prairieFloors } = await import('../renderers/web/js/prairie-stairs-1893.js');
const { footprintsFrom, footprintToWorld } = await import('../renderers/web/js/walker.js');
const sceneId = '1893_downtown';
const location = new URL('../renderers/web/index.html?walls=flat', import.meta.url);
const bases = resolveBases(location);
const read = async path => JSON.parse(await readFile(new URL(path+'.json', bases.dataBase)));

async function localFiles(run) {
  // Node can decode the GLB geometry, but doesn't have the browser image
  // decoder or canvas used by texture relief. No assertions about pixels.
  const {fetch, window, self, location: loc, createImageBitmap} = globalThis;
  try {
    globalThis.window = { location };
    globalThis.self = globalThis;
    globalThis.location = location;
    globalThis.createImageBitmap = async () => ({width:1, height:1, close() {}});
    globalThis.fetch = async (url, options) => {
      const u = new URL(url);
      if (u.protocol === 'blob:') return fetch(url, options);
      assert.equal(u.protocol, 'file:');
      return new Response(await readFile(u));
    };
    return await run();
  } finally {
    Object.assign(globalThis, {fetch, window, self, location: loc, createImageBitmap});
  }
}

export async function loadPrairie() {
  return localFiles(async () => {
    const {scene, registry, problems} = await loadScene(sceneId, bases, {pool:4, keepAssetBytes:false});
    assert.deepEqual(problems, []);
    assert.equal(scene.terrain_epoch, 'e1893_downtown');
    const field = await loadHeightfield(scene.terrain_epoch);
    const terrain = {surfaceHeight:field.sample, walkHeight:field.sample,
      isWater:(e,n) => !field.contains(e,n) || field.sample(e,n)<=field.meta.water_surface_m};
    const buildings = await createBuildings({registry, terrain, confidence:createConfidenceView()});
    assert.equal(buildings.roll.indexed, 165);
    assert.equal(buildings.roll.standing, 165, buildings.roll.missing.join(', '));
    assert.deepEqual(buildings.problems.filter(x => x.includes('GLB is phase')), []);
    const footprints = footprintsFrom(registry);
    const doors = await read('humans/doors_1904');
    const stairRows = prairieFloors([...doors.structures,...doors.barriers],registry,footprints,footprintToWorld);
    prairieLandings(footprints,registry,footprintToWorld);
    return {scene, registry, buildings, terrain, footprints, stairRows};
  });
}

export async function makeDistrict({terrain, registry, footprints, buildings}, detail, missing = buildings.missing) {
  const placedModels = placedPrairieModels(registry,missing);
  return localFiles(() => createContext({
    sceneId, dataBase:bases.dataBase, terrain, footprints, detail, placedModels,
  }));
}

const retained = [
  'sears_meeker_house_1815_prairie',
  ...[1613,1615,1702,1919,2013,2126].map(n => 'prairie_1893_earlier_'+n),
  ...[1600,1619,2003,2120].map(n => 'prairie_1893_address_'+n),
];

// Pick every recessed carriage entrance
// from the lane side to check batching, winding, plan and grade together.
function checkYards(city,terrain) {
  const rows=city.doc.prairie_yards, camera=new THREE.PerspectiveCamera(60,1,.1,20);
  const pieces=city.group.children.filter(m=>m.name.startsWith('prairie-yards-1893:'));
  assert.equal(pieces.length,7);
  assert.equal(rows.length,107);
  assert.equal(new Set(rows.map(y=>y.id)).size,rows.length);
  for(const row of rows) {
    const {id,e,n,rotation_deg,pts,kind}=row;
    assert.equal(city.fairRecord(id).sidecar.name,row.label);
    const nearby=city.footprintsNear(e,n);
    if(kind==='lane') {
      assert.ok(!nearby.some(f=>f.id===id));
      continue;
    }
    const wall=nearby.find(f=>f.id===id);
    assert.deepEqual(wall.pts,pts);
    const angle=rotation_deg*Math.PI/180;
    const bay=row.width>12 ? -row.width/4 : 0;
    const x=e+Math.cos(angle)*(bay+.3), z=-n-Math.sin(angle)*(bay+.3);
    const y=terrain.surfaceHeight(e,n)+1.8;
    camera.position.set(x+2.5*Math.sin(angle),y,z+2.5*Math.cos(angle));
    camera.lookAt(x,y,z);
    camera.updateMatrixWorld();
    assert.equal(city.pickAt({x:0,y:0},camera)?.id,id);
  }
}

function checkShells(city, houses, expected, terrain) {
  // A successful loan must suppress the generated geometry, route wall,
  // map record and pick target together, including address-only aliases.
  const meshes = city.group.children.filter(m => m.name.startsWith('prairie-1893:'));
  assert.deepEqual(meshes.map(m => m.name.slice('prairie-1893:'.length)).sort(),[...expected].sort());
  assert.deepEqual(city.doc.prairie_houses.map(m => m.id).sort(),[...expected].sort());
  assert.equal(city.doc.downtown_fronts.length,470);
  assert.equal(city.doc.south_fronts.length,739);
  // Congress terminal, Central Station, grain elevators and the Auditorium.
  const other = 2+4+city.doc.central_elevators.length+city.doc.background_massing.masses.length;
  // T-4936: the blocks west of Dearborn and the city buildings matched to photographs.
  assert.equal(city.doc.west_fronts.length,609);
  const west = city.doc.west_fronts.length+city.doc.city_places.filter((p) => p.parts?.length).length;   // the Van Buren viaduct is no building
  // T-4958: the houses and stores on Michigan Avenue down to the Lexington Hotel.
  const avenue=city.doc.district.buildings.filter(b=>b.use!=='porch').length;
  assert.equal(avenue,180);
  assert.equal(city.census.buildings,470+739+100+other+west+avenue+expected.length);
  city.group.updateMatrixWorld(true);
  checkYards(city,terrain);
  const camera = new THREE.PerspectiveCamera(60,1,.1,80);
  for (const h of houses) {
    const remains = expected.includes(h.id);
    const walls = city.footprintsNear(h.e,h.n).filter(f => f.id===h.id || f.id.startsWith(h.id+':'));
    assert.equal(Boolean(city.fairRecord(h.id)),remains,h.id);
    assert.equal(city.decks.some(d => d.id===h.id+':stoop'),remains,h.id);
    assert.equal(walls.length>0,remains,h.id);
    if (!remains) continue;
    const mesh = city.group.getObjectByName('prairie-1893:'+h.id);
    const local = (x,y) => new THREE.Vector3(x,y,-h.width/2).applyMatrix4(mesh.matrixWorld);
    camera.position.copy(local(h.depth+6,2));
    camera.lookAt(local(h.depth,5));
    camera.updateMatrixWorld();
    assert.equal(city.pickAt({x:0,y:0},camera)?.id,h.id);
  }
}

async function test() {
  const loaded = await loadPrairie();
  const {scene, registry, buildings} = loaded;
  const index = await read('sidecars/'+sceneId+'/index');
  const {models} = await read('traces/fairgrounds/1893/prairie-models');
  assert.equal(models.length, 161);
  assert.equal(index.context_models.length, 161);
  assert.equal(index.structures.length, 4);
  assert.deepEqual(new Set(scene.structure_ids), new Set(index.structures.map(s => s.id)));
  assert.equal(scene.target_date, '1893-07-01');
  for (const row of index.structures) {
    const sc = registry.get(row.id).sidecar;
    assert.deepEqual(sc, JSON.parse(await readFile(new URL(row.sidecar,bases.dataBase))));
    assert.equal(sc.model_reuse, undefined);
    assert.ok(sc.documented_range.from<=scene.target_date && scene.target_date<=sc.documented_range.to);
  }
  for (const {id, phase, address, source_ids} of models) {
    const sc = registry.get(id).sidecar;
    assert.equal(sc.scene, sceneId);
    assert.equal(sc.target_date, scene.target_date);
    assert.equal(sc.phase, 'reconstructed_1893');
    assert.equal(sc.grade.value,'reconstructed');
    assert.equal(sc.model_reuse.scene,'1904');
    assert.equal(sc.model_reuse.address,address);
    assert.equal(assetPhase(sc),phase);
    assert.equal(sc.residents?.length ?? 0,0);
    assert.deepEqual(sc.citations.map(c => c.source_id),sc.citation_ids);
    for (const key of source_ids) assert.ok(sc.citation_ids.includes(key),id+' missing '+key);
  }
  assert.deepEqual(new Set(registry.keys()), new Set([...scene.structure_ids,...models.map(m => m.id)]));
  buildings.group.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(55,1,.1,200);
  camera.up.set(0,0,-1);
  const bounds = buildings.instanceBounds();
  for (const [id, record] of registry) {
    // Header identity and phase come from the loaded GLB, not its path.
    assert.equal(record.node.userData.structure_id,id);
    assert.equal(record.node.userData.phase_id,assetPhase(record.sidecar),id);
    const box = bounds[id];
    assert.ok(box.size.every(n => n>0 && Number.isFinite(n)),id);
    // A winding plan need not occupy its bounding-box centre. Probe
    // the centre and the four quarters for a roof owned by this record.
    // The conservatory stands on the Field house's stone bow, inside
    // the taller house's bounding box. A vertical box probe sees the
    // parent roof. Check the actual glass roof and the exposed south face.
    if (id==='marshall_field_house_1905_prairie_conservatory') {
      const place = buildings.matrixOf(id);
      // Sample the panes either side of the central glazing seam.
      for (const x of [-1,1]) for (const eye of [[x,18,1.5],[x,4,6]]) {
        const aim = new THREE.Vector3(x,4,1.5).applyMatrix4(place);
        camera.up.set(0,eye[1]===4 ? 1 : 0,eye[1]===4 ? 0 : -1);
        camera.position.set(...eye).applyMatrix4(place);
        camera.lookAt(aim);
        camera.updateMatrixWorld();
        const roof = buildings.pickAtRaycast({x:0,y:0},camera);
        assert.equal(roof?.id,id);
        assert.equal(roof.record,record);
        const coarse = buildings.pickAtBox({x:0,y:0},camera);
        assert.ok([id,'marshall_field_house_1905_prairie'].includes(coarse?.id),coarse?.id);
      }
      camera.up.set(0,0,-1);
      continue;
    }
    let hit;
    for (const [u,v] of [[.5,.5],[.25,.25],[.25,.75],[.75,.25],[.75,.75]]) {
      const target = new THREE.Vector3(box.min[0]+u*box.size[0],0,box.min[2]+v*box.size[2])
        .applyMatrix4(buildings.matrixOf(id));
      camera.position.copy(target);
      camera.position.y += 70;
      camera.lookAt(target);
      camera.updateMatrixWorld();
      hit = buildings.pickAtBox({x:0,y:0},camera);
      if (hit?.id===id) break;
    }
    assert.equal(hit?.id,id);
    assert.ok(hit.record===record,id+' resolved to another record');
    // Exercise triangle picking on a directly named plan and an
    // address-only plan whose rendered ID differs from the fallback.
    if (id==='house_1609_prairie' || id==='house_1608_prairie' ||
        id==='dexter_house_1721_prairie_frame_house' || id==='pullman_glasshouse_1800_calumet_pavilion') {
      // The garden model's bounds include a long drive. Target the dome
      // itself, above the glasshouse, rather than a patch of lawn.
      if (id==='pullman_glasshouse_1800_calumet_pavilion') {
        const target=new THREE.Vector3(4.5,0,4.17).applyMatrix4(buildings.matrixOf(id));
        camera.position.copy(target);
        camera.position.y+=70;
        camera.lookAt(target);
        camera.updateMatrixWorld();
      }
      assert.equal(buildings.pickAtRaycast({x:0,y:0},camera)?.id,id);
    }
  }
  const stable = 'pullman_house_1729_prairie_ranges';
  const record = registry.get(stable).sidecar;
  const rings = [record.footprint,...record.footprint.additional_polygons];
  assert.equal(rings.length,3);
  assert.deepEqual(loaded.footprints.filter(f=>f.id===stable).map(f=>f.pts),
    rings.map(r=>r.polygon.map(footprintToWorld(record.placement))));
  const {prairie_houses:houses} = await read('context/'+sceneId);
  assert.equal(houses.length,64);
  const placed = placedPrairieModels(registry,buildings.missing);
  assert.ok([...registry.keys()].every(id => placed.has(id)));
  assert.deepEqual(houses.filter(h => !placed.has(h.id)).map(h => h.id).sort(),[...retained].sort());
  for (const detail of ['full','light']) {
    const city = await makeDistrict(loaded,detail);
    checkShells(city,houses,retained,loaded.terrain);
    if (process.argv.includes('--stairs')) {
      const { walkStairs } = await import('./test_prairie_model_stairs.mjs');
      await walkStairs(loaded,city);
    }
    city.dispose();
  }
  // A failed asset and a loaded GLB which produced no triangles each
  // need a fallback. Low-memory release after a successful batch does not.
  const copy = new Map(registry);
  const alter = (id,patch) => copy.set(id,{...registry.get(id),...patch});
  alter('house_1609_prairie',{gltf:null,loadFailed:'fixture'});
  alter('marshall_field_house_1905_prairie',{gltf:null,loadFailed:'fixture'});
  alter('house_1611_prairie',{gltf:null,sourceReleased:true});
  // Missing models cannot leave invisible new stair decks or cutaways.
  // A later shared floor at the same address takes precedence over the supplement.
  const testRegistry = new Map(registry);
  testRegistry.delete('house_213_e20th');
  const trialFootprints = footprintsFrom(testRegistry);
  const trial = prairieFloors([{structure:'house_1619_indiana', floor:{fixture:true}}],
    testRegistry, trialFootprints, footprintToWorld);
  assert.ok(!trial.some(r => r.structure==='house_213_e20th'));
  assert.deepEqual(trial.filter(r => r.structure==='house_1619_indiana'),
    [{structure:'house_1619_indiana',floor:{fixture:true}}]);
  const fallback = await makeDistrict({...loaded,registry:copy},'light',new Set(['house_1608_prairie']));
  checkShells(fallback,houses,[...retained,'marshall_field_house_1905_prairie','house_1609_prairie','prairie_1893_address_1608'],loaded.terrain);
  fallback.dispose();
  console.log('165 structures picked, 53 duplicate shells suppressed, 11 retained, 3 failure fallbacks restored');
}

if (import.meta.url===pathToFileURL(process.argv[1]).href) await test();
