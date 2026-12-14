#!/usr/bin/env node
/** Fairground map, movement and renderer checks in both published detail tiers. */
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
for (const [sceneId, jaunt] of [['1893','columbian-exposition-fairgrounds'], ['1933','century-of-progress-fairgrounds']]) {
  const scene = JSON.parse(await readFile(new URL('scenes/'+sceneId+'.json',dataBase)));
  const tour = JSON.parse(await readFile(new URL('jaunts/'+jaunt+'.json',dataBase)));
  const field = await loadHeightfield(scene.terrain_epoch);
  const dry = (e,n) => field.contains(e,n) && field.sample(e,n) > field.meta.water_surface_m;
  const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e,n) => !dry(e,n) };
  let full;
  for (const detail of ['full','light']) {
    const original = globalThis.fetch;
    let city;
    try {
      globalThis.fetch = async url => {
        assert.equal(url.href, new URL('context/'+sceneId+'.json',dataBase).href);
        return new Response(await readFile(url),{headers:{'content-type':'application/json'}});
      };
      city = await createContext({sceneId, dataBase, terrain, detail});
    } finally { globalThis.fetch = original; }
    assert.equal(city.doc.fair_districts.length,3);
    const sites = city.doc.fair_districts.flatMap(d=>d.buildings);
    const count = sites.length + 1 + (city.doc.background_massing?.masses?.length ?? 0);
    assert.equal(city.census.buildings,count);
    assert.ok(sites.length >= (sceneId==='1893'?200:110));
    const custom = sites.filter(b=>b.custom);
    assert.ok(custom.length >= (sceneId==='1893'?2:4));
    const footprints = city.routeFeatures({e0:-1e5,n0:-1e5,e1:1e5,n1:1e5}).footprints;
    assert.deepEqual(city.mapFootprints(),footprints.map(f=>f.pts));
    const ids = new Set(footprints.map(f=>f.id));
    assert.equal(ids.size,footprints.length);
    for (const b of sites) {
      for (const [i,p] of b.parts.entries()) {
        if (!p.base_m) assert.ok(ids.has(b.id+':'+(i+1)));
      }
    }
    for (const mesh of city.group.children) {
      const positions = mesh.geometry.getAttribute('position');
      assert.ok(positions.array.every(Number.isFinite),mesh.name);
      if (mesh.name.startsWith('context:fair:district:')) {
        assert.equal(positions.count,mesh.geometry.getAttribute('_confidence').count);
        assert.equal(positions.count,mesh.geometry.getAttribute('color').count);
      }
    }
    city.group.updateMatrixWorld(true);
    const paving = city.group.children.filter(m=>m.name.startsWith('context:fair:walk:'));
    assert.equal(paving.length,5);
    for (const {geometry,material} of paving) {
      const pos=geometry.getAttribute('position');
      assert.equal(pos.count,geometry.getAttribute('uv').count);
      assert.equal(pos.count,geometry.getAttribute('_confidence').count);
      assert.ok(geometry.index.array.every(i=>i<pos.count));
      assert.ok(material.map?.isDataTexture);
      assert.equal(material.map.image.width,detail==='light'?128:256);
      for (let v=0;v<pos.count;v++) {
        const x=pos.getX(v), n=-pos.getZ(v);
        assert.ok(dry(x,n),'walk on dry ground');
      }
    }
    const surfaces=[...paving,...city.group.children.filter(m=>city.doc.batches.some(
      b=>b.map_street && m.name==='context:fair:'+b.id))];
    const camera = new THREE.PerspectiveCamera(65,1,.1,5000);
    const walker = createWalker({camera,terrain,spawn:scene.spawn});
    walker.setContextFootprints((e,n)=>city.footprintsNear(e,n));
    assert.equal(tour.stops.length,10);
    for (const stop of [scene.spawn,...tour.stops.map(s=>scene.anchors.find(a=>a.id===s.destination.id))]) {
      assert.ok(dry(stop.local_e,stop.local_n),stop.id);
      const down = new THREE.Raycaster(new THREE.Vector3(stop.local_e,100,-stop.local_n),
        new THREE.Vector3(0,-1,0));
      assert.ok(down.intersectObjects(stop===scene.spawn ? paving : surfaces,false).length,
        'visible walk or street at '+(stop.id??'arrival'));
      walker.teleport(stop);
      assert.ok(Math.hypot(walker.state.e-stop.local_e,walker.state.n-stop.local_n)<.1);
    }
    // These are reproducible viewpoints for comparing the exterior with a plate.
    const surveys = sceneId==='1893' ? ['honor','midway','north'] : ['burnham','lagoon','south'];
    for (const district of surveys) {
      const url = new URL('traces/fairgrounds/'+sceneId+'/'+district+'-details.json',dataBase);
      const {views, references} = JSON.parse(await readFile(url));
      assert.ok(views.length>=3);
      for (const {e,n,yaw,pitch,label,ref} of views) {
        assert.ok(references[ref]?.url && [e,n,yaw,pitch].every(Number.isFinite),label);
        assert.ok(dry(e,n),label);
        walker.teleport({local_e:e, local_n:n, yaw_deg:yaw, pitch_deg:pitch});
        assert.ok(Math.hypot(walker.state.e-e,walker.state.n-n)<.1,label);
      }
    }
    walker.teleport(scene.spawn);
    camera.updateMatrixWorld();
    assert.equal(city.pickAt({x:0,y:.1},camera)?.id,city.doc.fair_landmark.id);
    const details = city.group.children.filter(m=>m.name.startsWith('context:fair:furnishing:'));
    const instances=()=>details.reduce((sum,m)=>sum+m.count,0);
    assert.ok(details.length>5);
    const all=instances();
    assert.ok(city.treeStems().length>0);
    assert.equal(city.treeStems().length+all,city.doc.fair_furnishings.length);
    city.update(.016,camera);
    assert.ok(instances()>0 && instances()<all);
    for (const mesh of details) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    camera.position.set(1e6,10,1e6);
    city.update(.016,camera);
    assert.equal(instances(),0);
    walker.teleport(scene.spawn);
    city.update(.016,camera);
    assert.ok(instances()>0);
    // A downward ray through one exposed roof per district must identify that building,
    // even when many other structures are carried in the same mesh.
    for (const district of city.doc.fair_districts) {
      const example = district.buildings.find(b=>!b.custom && b.parts[0].pts.length===4);
      const p=example.parts[0].pts;
      camera.position.set(p.reduce((s,q)=>s+q[0]/4,0),500,-p.reduce((s,q)=>s+q[1]/4,0));
      camera.rotation.set(-Math.PI/2,0,0);
      camera.updateMatrixWorld();
      assert.equal(city.pickAt({x:0,y:0},camera)?.id,example.id);
    }
    if (sceneId==='1893') {
      // Check the twelve exhibition elevations without a neighbouring roof
      // catching the ray. Keep each mapped building in one pickable tile.
      const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
      const { halls } = await import('../renderers/web/js/exhibition-halls-1893.js');
      const landmarks = [
        'manufactures_liberal_arts', 'electricity_building', 'agriculture_hall',
        'machinery_hall', 'mines_mining', 'transportation_building',
        'horticulture', 'palace_fine_arts', 'womans_building',
        'illinois_building', 'us_government', 'foreign_japan',
      ];
      const down = new THREE.Vector3(0,-1,0);
      for (const id of landmarks) {
        assert.ok(halls.has(id),id);
        const b=sites.find(s=>s.id===id);
        const layer=await createFairDistricts([{year:sceneId,buildings:[b]}],()=>0,null,detail);
        assert.equal(layer.pieces.length,1,id);
        assert.deepEqual(layer.footprints.map(x=>x.pts),
          b.parts.filter(p=>!p.base_m && !p.walkable).map(p=>p.pts),id);
        const [{ piece, pick }]=layer.pieces;
        const g=piece.geometry;
        g.computeBoundingBox();
        const height=g.boundingBox.max.y;
        assert.ok(height >= .8*Math.max(...b.parts.map(p=>p.height_m)),id+' skyline '+height);
        const pts=b.parts[0].pts;
        const origin=new THREE.Vector3(
          pts.reduce((s,p)=>s+p[0],0)/pts.length,200,
          -pts.reduce((s,p)=>s+p[1],0)/pts.length);
        const [hit]=new THREE.Raycaster(origin,down).intersectObject(piece);
        assert.ok(hit && hit.point.y>1,id+' roof');
        assert.equal(pick(hit.faceIndex).id,id);
        g.dispose();
        piece.material.dispose();
      }
    }
    if (detail==='full') full=city.census.triangles;
    else assert.ok(city.census.triangles<full);
    console.log(sceneId,detail,sites.length,'district entries,',footprints.length,'map pieces,',city.census.meshes,'meshes,',city.census.triangles,'triangles');
    city.dispose();
  }
}
