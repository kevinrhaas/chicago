// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import * as THREE from 'three';

export function checkIntramural(city,field,detail) {
  const line=city.group.getObjectByName('context:fair:rail:intramural');
  assert.ok(line);
  const {length,double,stops,trains,bents}=line.userData.railway;
  const survey=city.doc.intramural;
  const map=city.transitMap();
  const routes=map.lines.filter(l=>l.name===survey.label);
  assert.equal(routes.length,3);
  assert.equal(map.key.filter(k=>k.label===survey.label).length,1);
  assert.deepEqual(routes[0].pts,survey.main);
  for(const [i,t] of [[1,0],[2,-1]]) {
    assert.deepEqual(routes[i].pts[0],survey.main.at(t));
    assert.deepEqual(routes[i].pts.at(-1),survey.main.at(t));
  }
  assert.equal(stops.length,11);
  assert.deepEqual(stops.map(s=>s.site),survey.stations.map(s=>s.site));
  assert.equal(trains.length,4);
  assert.ok(Math.abs(length-6.22*1609.344)<150,'round trip within 1.5% of Barrett');
  assert.ok(Math.abs((length-double)/bents-25*.3048)<.3,'support spacing');
  assert.ok(line.geometry.attributes.position.array.every(Number.isFinite));
  const vertical=new THREE.Vector3(0,-1,0);
  const stations=city.group.getObjectByName(line.name+'-stations');
  const stock=trains.map((_,i)=>city.group.getObjectByName(line.name+'-train'+(i?'-'+i:'')));
  for(const mesh of [line,stations,...stock]){
    mesh.updateMatrixWorld();
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  }
  function levels([e,h,z],mesh) {
    return new THREE.Raycaster(new THREE.Vector3(e,h+6,z),vertical)
      .intersectObject(mesh).map(hit=>hit.point.y-h);
  }
  // Probe actual station decks and canopies. The four trains each have
  // four separate raised roofs above their sequence of seats.
  for(const {site,point} of stops) {
    const hits=levels(point,stations);
    assert.ok(hits.some(d=>Math.abs(d)<.065),site+' deck');
    assert.ok(hits.some(d=>d>2.8&&d<3.7),site+' shelter');
  }
  for(const [j,train] of trains.entries()) {
    assert.equal(train.length,4);
    for(const point of train)assert.ok(levels(point,stock[j]).some(d=>d>.1&&d<.31),'car roof');
  }
  const {footprints}=city.routeFeatures({e0:4100,e1:5700,n0:-12600,n1:-10300});
  const rail=footprints.filter(f=>f.id.startsWith('rail:intramural-post:') ||
    f.id.startsWith('intramural:') && f.id.endsWith(':stairs'));
  const stairs=rail.filter(f=>f.id.includes('stair'));
  assert.equal(stairs.length,21);
  assert.ok(rail.length>1000);
  // Every marked approach needs a clear capsule-width passage. Check
  // against the entire centreline segment, even between survey vertices.
  const centre=([x,y],[u,v])=>[(x+u)/2,(y+v)/2];
  const cull=survey.walks.map(([x,y,e,n])=>[x,y,e-x,n-y]);
  for(const f of rail) {
    const [a,b,c,d]=f.pts;
    const stair=f.id.includes('stair');
    const [e,n]=centre(a,c);
    if(stair)assert.ok(field.sample(e,n)>field.meta.water_surface_m,'wet station stair');
    else assert.ok(f.top-field.sample(e,n)>3.6,'headroom under track');
    const [l,m]=stair?centre(a,b):[e,n], [r,t]=stair?centre(c,d):[e,n];
    const steps=stair?24:1;
    for(let j=0;j<=steps;j++){
      const u=l+(r-l)*j/steps,v=m+(t-m)*j/steps;
      for(const [x,y,dx,dy] of cull) {
        const w=Math.max(0,Math.min(1,((u-x)*dx+(v-y)*dy)/(dx*dx+dy*dy)));
        const d2=(x+dx*w-u)**2+(y+dy*w-v)**2;
        if(stair && d2<=1.42**2) {
          // The walking surface and both rails allow passage under the
          // high end. The lower, grounded approach must stay clear.
          const deck=f.guardDeck, E=x+dx*w,N=y+dy*w;
          assert.ok(deck?.allowUnder && deck.heightAt(E,N)-field.sample(E,N)>2.18,
            'low stair over walk '+f.id+' at '+[E,N]);
        } else {
          assert.ok(d2>.85**2,'walk blocked by '+f.id);
        }
      }
    }
  }
  console.log('1893',detail,'Intramural',length.toFixed(1),'m round trip,',bents,'bents,',stairs.length,'stairways');
}
