#!/usr/bin/env node
/** View the shared exposition elevations through the published district
 * mesh. A panel pasted over a solid wall must fail even if its UVs match. */
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const { Raycaster, Vector3 } = await import('three');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');

for (const year of ['1893','1933']) for (const detail of ['light','full']) {
  const modern=year==='1933', full=detail==='full';
  const bay=modern ? 4.5 : 6;
  const site=(id,start)=>({
    id, parts:[{style:modern ? 'artdeco' : 'hall',height_m:6.5,
      pts:[[start,0],[start+3*bay,0],[start+3*bay,8],[start,8]]}]
  });
  const buildings=[site('west',0),site('east',25)];
  buildings[1].parts[0].pts.reverse();
  const {pieces,footprints}=await createFairDistricts([{year,buildings}],()=>0,null,detail);
  assert.deepEqual(footprints.map(f=>f.pts),buildings.map(b=>b.parts[0].pts));
  assert.equal(pieces.length,1);
  const [{piece,pick}]=pieces;
  const {position,uv,normal}=piece.geometry.attributes;
  assert.equal(position.count,uv.count);
  assert.ok(position.array.every(Number.isFinite));
  assert.equal(normal.count,position.count);
  const hit=(x,y,z=1,dir=[0,0,-1])=>{
    const ray=new Raycaster(new Vector3(x,y,z),new Vector3(...dir),0,2);
    const [first]=ray.intersectObject(piece);
    assert.ok(first,`${year} ${detail} gap at ${x}, ${y}, ${z}`);
    assert.equal(pick(first.faceIndex),buildings[x>=25 ? 1 : 0]);
    return first;
  };
  const close=(n,want)=>assert.ok(Math.abs(n-want)<.001,`${n} expected ${want}`);
  const x=.5*bay, door=1.5*bay, back=modern ? -.12 : -.2;
  const left=x-bay*(modern ? .445 : .295);
  const pane=hit(x+.3,2);
  assert.ok(pane.uv.x<112/256);
  close(pane.point.z,back);
  close(hit(25+x+.3,2).point.z,back);
  const leaf=hit(door+.5,1);
  assert.ok(leaf.uv.x>112/256 && leaf.uv.x<224/256);
  close(leaf.point.z,-.27);
  assert.ok(hit(door+.5,3).uv.x<112/256,'independent transom');
  close(hit(door+.5,.22).point.z,-.27); // No plinth across the entrance.
  close(hit(x+.3,2,-.08,[0,-1,0]).point.y,6.5*.22);
  close(hit(left+.7,2,-.08,[-1,0,0]).point.x,left);
  close(hit(door,.8,-.08,[0,-1,0]).point.y,.035);
  const cap=6.5*(1-1.55*.09);
  const head=hit(x+.45,cap-.6,-.08,[0,1,0]);
  assert.ok(head.face.normal.y<-.8,'underside of lintel or arch');
  if (!modern && full) {
    assert.ok(head.point.y<cap-.01);
    close(hit(left+.18,cap-.08).point.z,0); // Arch haunch, outside the fanlight.
    close(hit(x+.3,cap-.2).point.z,back);
    for(let i=0;i<37;i++) for(let j=0;j<12;j++)
      hit(left+.011+i*.097,cap-1.18+j*.112); // No cracks around the arch.
  } else close(head.point.y,cap);
  if (full) {
    assert.ok(hit(x+.3,6.5*.22-.02).point.z>0,'projecting sill');
    assert.ok(hit(door+.13,1.06).point.z>leaf.point.z+.06,'door pull');
    assert.ok(hit(door+1.35,1).uv.x<112/256,'sidelight');
    assert.ok(hit(modern ? x : x+bay*.295/3,2).point.z>back+.02,'raised mullion');
  }
  piece.geometry.dispose();
  piece.material.dispose();
  console.log(year,detail,'exposition opening depths, surfaces and picks passed');
}
