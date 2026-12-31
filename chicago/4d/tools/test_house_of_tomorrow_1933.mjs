#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4334. Test the curtain wall from the deck and the entrance path.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
const root=new URL('../',import.meta.url);
const vendor=new URL('renderers/web/vendor/three-0.185.1/',root).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next){
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const THREE=await import('three');
const {loadHeightfield}=await import(new URL('tools/measure_anchors.mjs',root));
const {createFairDistricts}=await import(new URL('renderers/web/js/fair-districts.js',root));
const sites=JSON.parse(fs.readFileSync(new URL('data/context/1933.json',root))).fair_districts.flatMap(d=>d.buildings);
const terrain=await loadHeightfield('e1933_burnham_park');

const id='house_of_tomorrow';
const record=sites.find(b=>b.id===id);
const [main,solarium,hangar]=record.parts;
const {Raycaster,Vector3}=THREE;
const datum=Math.min(...record.parts.flatMap(p=>p.pts.map(q=>terrain.sample(...q))));
for (const tier of ['light','full']) {
  const {pieces,decks}=await createFairDistricts([{year:'1933',buildings:[record]}],terrain.sample,null,tier);
  const [shell,wall]=pieces.map(p=>p.piece);
  const stats=pieces.map(({piece})=>{
    const {position,color,normal,aFairFinish}=piece.geometry.attributes;
    assert.equal(position.count,color.count);
    assert.equal(position.count,aFairFinish.count);
    assert(position.array.every(Number.isFinite));
    for(let i=0;i<normal.count;i++) assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1)<.001);
    return position.count/3;
  });
  assert.equal(pieces.length,2);
  assert.ok(stats[0]<(tier==='light' ? 4600 : 5600) && stats[1]<=70);
  assert.equal(shell.material.transparent,false);
  assert.equal(wall.material.transparent,true);
  assert.equal(wall.material.depthWrite,false);
  assert.ok(wall.material.opacity>.1 && wall.material.opacity<.5);
  assert.equal(pieces[1].pick(0).id,id);
  // Measure depth perpendicular to each surveyed face. Positive is
  // behind that face. Test the pane and the visible object separately.
  function inspect(part,index,frac,y,both=true) {
    const [a,b]=[part.pts[index],part.pts[(index+1)%part.pts.length]];
    const dir=new Vector3(b[0]-a[0],0,a[1]-b[1]);
    const out=new Vector3(-dir.z,0,dir.x).normalize();
    const eye=new Vector3(a[0],datum+y,-a[1]).addScaledVector(dir,frac).addScaledVector(out,1.8);
    const ray=new Raycaster(eye,out.negate());
    const depth=mesh=>{
      const [hit]=ray.intersectObject(mesh,false);
      assert.ok(hit,mesh.name+' at '+[index,frac,y]);
      return hit.distance-1.8;
    };
    return [depth(shell),both ? depth(wall) : null];
  }
  const [jamb,door]=inspect(main,0,.35,1.52);
  assert.ok(door>.6 && door<.7 && jamb>door+.4,'recessed door glass');
  assert.ok(inspect(main,0,.47,1.1)[0]<door-.1,'pull stands proud');
  // T-4624: the sitting porch. Its boarded wall stands a metre behind the traced face, the
  // white rods cross in front of it, and the glazed door is lamplit.
  const wide=main.pts.length-1, [boards]=inspect(main,wide,.09,2.3,false), [boss]=inspect(main,wide,.344,1.42,false);
  assert.ok(boards>.9 && boards<1.05,'porch wall '+boards);
  assert.ok(boss>.7 && boss<.85,'crossed rods '+boss);
  const [screen,ribbon]=inspect(main,9,.35,1.65);
  assert.ok(ribbon>.05 && screen>ribbon+.25,'ribbon reveal');
  const [blind,pane]=inspect(main,11,.36,4.71);
  assert.ok(blind>pane+.09 && blind<.21,'blind behind living room glass');
  const [chair]=inspect(main,4,.2,3.84);
  const [wardrobe]=inspect(main,4,.42,4.48);
  assert.ok(chair>1.4 && chair<1.7 && wardrobe>3.7 && wardrobe<3.9,'interior parallax');
  for(let i=0;i<12;i++) {
    const [inner,glass]=inspect(solarium,i,.5,7.81);
    assert.ok(0<glass && glass<.05);
    if(i===11) assert.ok(inner>.12 && inner<.19,'upper blind');
    else assert.ok(inner>2.8 && inner<2.9,'mast visible through upper face '+i);
  }
  // The outer rail follows the long hangar edge, leaving the roof open.
  const [a,b]=hangar.pts, point=new Vector3((a[0]+b[0])/2,datum+hangar.height_m+2,-(a[1]+b[1])/2);
  const [rail]=new Raycaster(point,new Vector3(0,-1,0)).intersectObject(shell,false);
  assert.ok(rail && Math.abs(rail.distance-1.05)<.006,'upper terrace rail');
  assert.equal(decks.filter(d=>d.id.startsWith(id+':stair:')).length,16);
  for(const {piece} of pieces) {
    piece.geometry.dispose();
    piece.material.dispose();
  }
  console.log(tier,'House of Tomorrow entrance, terrace and both rooms',stats[0],'+',stats[1],'triangles');
}
