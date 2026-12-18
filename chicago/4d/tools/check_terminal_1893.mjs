// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import * as THREE from 'three';

export function checkTerminal(city,field,go,walk) {
  const mesh=name=>city.group.getObjectByName('context:fair:rail:'+name);
  const sheds=mesh('terminal-sheds'), display=mesh('vanderbilt');
  for(const item of [sheds,display]){
    item.updateMatrixWorld();
    for(const key of ['position','normal','color'])
      assert.ok(item.geometry.attributes[key].array.every(Number.isFinite),item.name+' '+key);
  }
  const down=new THREE.Vector3(0,-1,0);
  function heights(item,[e,n]){
    return new THREE.Raycaster(new THREE.Vector3(e,30,-n),down)
      .intersectObject(item).map(hit=>hit.point.y-field.sample(e,n));
  }
  // Measure the curved platform centrelines independently from the renderer.
  const platforms=city.decks.filter(f=>f.id.startsWith('rail:terminal-platform:'));
  assert.equal(platforms.length,13);
  const tracks=sheds.userData.sheds.flatMap(({first})=>[first,first+1]);
  assert.equal(new Set(tracks).size,26);
  for(const {id,pts} of platforms) {
    const axis=pts.slice(0,pts.length/2).map(([e,n],i)=>{
      const [x,y]=pts.at(-1-i);
      return [(e+x)/2,(n+y)/2];
    });
    const length=axis.slice(1).reduce((sum,[e,n],i)=>sum+Math.hypot(e-axis[i][0],n-axis[i][1]),0);
    assert.ok(Math.abs(length-500*.3048)<.23,id+' length');
    const sample=axis[4].map((q,i)=>(q+axis[5][i])/2);
    const hit=heights(sheds,sample);
    assert.ok(hit.some(h=>Math.abs(h-.295)<.01),id+' platform');
    assert.ok(hit.some(h=>h>4.5&&h<5.57),id+' canopy');
  }
  const siding=city.doc.fair_rail.lines.find(l=>l.id==='vanderbilt_display');
  const [[e,n],[x,y]]=siding.points,angle=Math.atan2(y-n,x-e);
  const c=Math.cos(angle),s=Math.sin(angle);
  const at=(u,v)=>[e+c*u+s*v,n+s*u-c*v];
  const top=(u,v)=>Math.max(...heights(display,at(u,v)));
  assert.ok(top(56,9)>11,'arch crown');
  assert.ok(top(15,4.63)>2,'historic locomotive');
  for(const u of [23.52,27.73])assert.ok(top(u,4.63)>2.8,'historic coach');
  assert.ok(top(6.1,0)>5.51,'display canopy');
  // A continuous route through the open arch, between the two exhibit rooms.
  const entry=at(60,17),court=at(60,3.7);
  go(entry);
  walk(court,'Vanderbilt gate');
  walk(entry,'Vanderbilt return');
}
