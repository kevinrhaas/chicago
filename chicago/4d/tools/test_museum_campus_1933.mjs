#!/usr/bin/env node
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
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const {createFairDistricts} = await import('../renderers/web/js/fair-districts.js');
const data = JSON.parse(await readFile(new URL('context/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const terrain = {surfaceHeight:field.sample, walkHeight:field.sample,
  isWater:(e,n)=>!field.contains(e,n)||field.sample(e,n)<=field.meta.water_surface_m};
const mid = pts => pts.reduce(([e,n],[x,y])=>[e+x/pts.length,n+y/pts.length],[0,0]);
const close = (a,b,tol=.001)=>Math.abs(a-b)<tol;
const move = {forward:1,strafe:0,yawDelta:0,pitchDelta:0,flying:false,clearLook(){}};
const ids = ['field_museum_natural_history','john_g_shedd_aquarium','adler_planetarium'];
const museums = ids.map(id=>data.fair_districts.flatMap(d=>d.buildings).find(b=>b.id===id));

for (const tier of ['full','light']) {
  const {pieces,decks,footprints} = await createFairDistricts(
    [{year:'1933',buildings:museums}],field.sample,null,tier);
  const meshes = pieces.map(p=>p.piece);
  assert.deepEqual(footprints.map(f=>f.pts),museums.flatMap(m=>m.parts.map(p=>p.pts)));
  for (const mesh of meshes) {
    const {position, normal} = mesh.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite));
    for (let i=0;i<normal.count;i+=3) {
      const length=Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      assert.ok(close(length,1),mesh.name+' triangle '+i/3);
    }
  }
  const down = ([e,n],y)=>new THREE.Raycaster(new THREE.Vector3(e,y,-n),
    new THREE.Vector3(0,-1,0)).intersectObjects(meshes,false)[0]?.point.y;
  // Check the stepped crown above the mapped 60 ft octagon, including
  // its projecting ledge and the inward sloping faces of the tent.
  const shedd=museums[1], drum=shedd.parts[2], centre=mid(drum.pts);
  const cornice=footprints.find(f=>f.id===shedd.id+':3').top+2.05+3.58;
  assert.ok(close(down(centre,cornice+14)-cornice,11.55,.01),'Shedd finial');
  drum.pts.forEach((p,i)=>{
    const edge=mid([p,drum.pts[(i+1)%8]]);
    const roof=k=>down(centre.map((x,j)=>x+k*(edge[j]-x)),cornice+14)-cornice;
    assert.ok(roof(1.03)>=0 && roof(1.03)<.15,'Shedd cornice');
    assert.ok(roof(.72)>3.1 && roof(.72)<roof(.45) && roof(.45)>4.9,'Shedd roof pitch');
  });

  // In the 1933 aerial, four dark bars cross the pitch of the translucent
  // lantern. Check that the glass neither reflects like the clear windows
  // nor covers the joints. The other museum windows keep their own finishes.
  const courses=new Map();
  for(const mesh of meshes){
    const {position,color,aFairFinish}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i+=3){
      if(aFairFinish.getX(i)!==6+16*15)continue;
      const y=position.getY(i)-cornice;
      assert.ok(y>=2.49 && y<=7.39,'diffusing pane outside Shedd skylight');
      assert.ok(Math.max(color.getX(i),color.getY(i),color.getZ(i))<.08,'dark glass under the trident');
      const row=Math.floor((y-2.49)/(4.88/5));
      courses.set(row,(courses.get(row)??0)+1);
    }
  }
  assert.equal(courses.size,5,'five courses of glass above the drum');
  for(const count of courses.values())assert.equal(count,8*(tier==='full'?16:4)*2);

  const steps=decks.filter(d=>d.kind==='step');
  assert.equal(steps.length,89);
  const forecourt=steps.filter(d=>d.id.startsWith(shedd.id+':forecourt:'));
  const west=steps.filter(d=>d.id.startsWith(shedd.id+':west:'));
  assert.equal(forecourt.length,14);
  assert.equal(west.length,24);
  assert.ok(close(west.at(-1).y-forecourt.at(-1).y,3.58));
  for (const step of steps) step.noFall=true;
  const camera=new THREE.PerspectiveCamera();
  const walker=createWalker({camera,terrain,decks,spawn:scene.spawn});
  walker.setContextFootprints(()=>footprints);
  const {state}=walker;
  for (const {pts,id,y} of decks) {
    const p=mid(pts);
    assert(!terrain.isWater(...p),id);
    assert(close(down(p,y+.05),y) && close(walker.surfaceAt(...p),y),id);
  }
  // Walk straight across the open landing between the lower and upper
  // Shedd flights. Check the return both walking and at sprint speed.
  for(const sprint of [false,true]) {
    const foot=mid(forecourt[0].pts);
    walker.teleport({local_e:foot[0]-2,local_n:foot[1],yaw_deg:90});
    const ground=state.groundY, dt=sprint?.05:.026;
    let landing=false;
    for(let i=0;i<650 && state.e<1919.92;i++) {
      walker.update(dt,{...move,sprint});
      if(state.e>1901 && state.e<1907 && close(state.groundY-ground,2.05))landing=true;
    }
    assert.ok(landing && close(state.groundY-ground,5.63),'Shedd terrace to portico');
    for(let i=0;i<650 && state.e>foot[0]-1;i++)walker.update(dt,{...move,sprint,forward:-1});
    assert.ok(state.e<=foot[0]-1 && close(state.groundY,ground),'Shedd return to grade');
    walker.teleport({local_e:1967,local_n:-2181,yaw_deg:180});
    for(let i=0;i<145;i++)walker.update(dt,{...move,sprint});
    assert.ok(close(state.groundY-ground,2.05) && close(state.n,-2187+WALK.radius,.02),
      'Shedd south terrace to balustrade');
  }
  // The central pier stays solid. Visitors can climb from the pavement to
  // either recessed entrance at Adler, stop against the door and walk back.
  const doors=decks.filter(d=>d.id.startsWith('adler_planetarium:porch:'));
  assert.equal(doors.length,2);
  for (const door of [...doors,null]) {
    const [a,b,,d]=doors[0].pts;
    const depth=Math.hypot(d[0]-a[0],d[1]-a[1]);
    const de=(d[0]-a[0])/depth, dn=(d[1]-a[1])/depth;
    const [e,n]=mid(door ? door.pts.slice(0,2) : [b,doors[1].pts[0]]);
    const along=()=>de*(state.e-e)+dn*(state.n-n);
    for (const sprint of [false,true]) {
      walker.teleport({local_e:e-de*8.5,local_n:n-dn*8.5,yaw_deg:Math.atan2(de,dn)*180/Math.PI});
      const step=sprint ? .05 : .032;
      const ground=state.groundY;
      for(let i=0;i<120;i++)walker.update(step,{...move,sprint});
      assert.ok(close(state.groundY-ground,1.94));
      assert.ok(close(along()+WALK.radius,door ? depth : 0,.02),door?.id??'pier');
      for(let i=0;i<120 && along()>-8.35;i++)walker.update(step,{...move,sprint,forward:-1});
      assert.ok(along()<=-8.35 && close(state.groundY,ground),'return to pavement');
    }
  }
  console.log('1933 '+tier+': Shedd crown, 89 museum treads and both Adler doors passed');
}
