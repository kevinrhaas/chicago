#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Walking and high comparisons in SKYLINE-VIEWS.md. Exercise the original
// map bearings and terrain so that mirrored details must fit both banks.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {loadHeightfield} from './measure_anchors.mjs';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`
export function resolve(s,c,next) {
  if (s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if (s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`),import.meta.url);
const {Vector3,Raycaster}=await import('three');
const {WALK}=await import('../renderers/web/js/walker.js');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const read=async file=>JSON.parse(await readFile(new URL('../data/'+file+'.json',import.meta.url)));
const field=await loadHeightfield((await read('scenes/1933')).terrain_epoch);
const doc=await read('context/1933');
const sites=doc.fair_districts.flatMap(d=>d.buildings);
const site=sites.find(b=>b.id==='sky_ride_1933');
const centres=site.parts.map(({pts})=>new Vector3(
  pts.reduce((sum,[e])=>sum+e,0)/pts.length,
  Math.min(...pts.map(([e,n])=>field.sample(e,n))),
  -pts.reduce((sum,[,n])=>sum+n,0)/pts.length));
const east=centres[1].clone().sub(centres[0]).setY(0).normalize();
const north=new Vector3(east.z,0,-east.x);
const up=new Vector3(0,1,0);
const span=centres[1].clone().sub(centres[0]).dot(east);
const close=(a,b,tolerance=.002)=>assert.ok(Math.abs(a-b)<tolerance,[a,b].join(' vs '));
close(span,559.314);

// T-4384. Cast from the promenade toward the actual facades in isolation.
// Other district meshes must not mask a missing pane or close a railing.
const {facadeFrame}=await import('../renderers/web/js/exhibition-facades-1933.js');
for (const tier of ['light','full']) {
  for (const id of ['general_exhibits','federal_building']) {
    const hall=sites.find(b=>b.id===id);
    const layer=await createFairDistricts([{year:'1933',buildings:[hall]}],field.sample,null,tier);
    assert.equal(layer.pieces.length,1);
    const {piece}=layer.pieces[0];
    if (id==='general_exhibits') {
      const base=layer.footprints[2].top-hall.parts[2].height_m;
      const across=h=>new Raycaster(new Vector3(1960,base+h,3197.5),
        new Vector3(-1,0,0),0,4).intersectObject(piece)[0];
      close(across(3.24).distance,1.845); // overhanging shade
      close(across(4.31).distance,3.015); // parapet
      for (const h of [4.60,4.853]) close(across(h).distance,3.095);
      for (const h of [4.47,4.72]) assert.equal(across(h),undefined,'open terrace rail');
      // Compare the collision plane with the actual sloping face near
      // both ends and the centre of each ramp, in both render tiers.
      for(let i=1;i<=4;i++) {
        const deck=layer.decks.find(d=>d.id==='general_exhibits:ramp:'+i);
        const [a,b,c,d]=deck.pts;
        for(const t of [.04,.5,.96]) {
          const [e,n]=a.map((x,k)=>((x+b[k])*(1-t)+(c[k]+d[k])*t)/2);
          const y=deck.heightAt(e,n);
          const ray=new Raycaster(new Vector3(e,y+1,-n),new Vector3(0,-1,0));
          close(ray.intersectObject(piece)[0].distance,1);
          close(y,base+.035+3.875*(1-t),.006);
        }
      }
      // The curved viaduct and its first-court flight share the roof
      // datum. Check the actual upper faces as well as the underside
      // at the Avenue crossing, where a street-level walk passes below.
      const stairs=layer.decks.filter(d=>d.id.startsWith('general_exhibits:north-stair:'));
      assert.equal(stairs.length,24);
      for(const [i,d] of stairs.entries()) {
        const e=d.pts.reduce((s,p)=>s+p[0]/4,0),n=d.pts.reduce((s,p)=>s+p[1]/4,0);
        const ray=new Raycaster(new Vector3(e,d.y+.17,-n),new Vector3(0,-1,0));
        close(d.y,base+3.91*(24-i)/24);
        close(ray.intersectObject(piece)[0].distance,.17);
      }
      for (const [e,n] of [[1947,-3193],[1906.5,-3157],[1906.2,-3146],
        [1911.58,-3128.91],[1917.8,-3122.87],[1928.6,-3118.6]]) {
        const ray=new Raycaster(new Vector3(e,base+4.91,-n),new Vector3(0,-1,0));
        close(ray.intersectObject(piece)[0].distance,1);
      }
      const below=new Raycaster(new Vector3(1911.58,base,3128.91),new Vector3(0,1,0));
      close(below.intersectObject(piece)[0].distance,3.52);
      // Independent of walking collisions, the rail itself must stop
      // at the ramp head and at the terrace, with a guard between them.
      const east=n=>new Raycaster(new Vector3(1911,base+4.22,-n),
        new Vector3(1,0,0),0,5).intersectObject(piece)[0];
      assert.equal(east(-3225.29),undefined,'ramp head');
      assert(east(-3245),'arcade guard');
      assert.equal(east(-3263),undefined,'terrace connection');
    } else {
      const base=Math.max(...hall.parts.flatMap(b=>b.pts).map(p=>field.sample(...p)));
      const gate=facadeFrame(0,{})(...hall.parts[3].pts.slice(2,4));
      const center=gate.w*.68;
      function projection(dx,h) {
        const [e,n]=gate.xy(center+dx,8);
        const [x,y]=gate.xy(center+dx);
        const ray=new Raycaster(new Vector3(e,base+h,-n),new Vector3(x-e,0,n-y).normalize());
        return 8-ray.intersectObject(piece)[0].distance;
      }
      close(projection(4,2),.12); // side light
      close(projection(4.57,2),.29); // projecting mullion
      close(projection(2.77,2),.71); // gold reveal
      close(projection(1.97,8.52),.33);
      close(projection(3.23,8.52),tier==='full'?.18:.055);
    }
    piece.geometry.dispose();
    piece.material.dispose();
  }
}

for (const tier of ['light','full']) {
  const layer=await createFairDistricts([{year:'1933',buildings:[site]}],field.sample,null,tier);
  assert.deepEqual(layer.footprints.map(f=>f.pts),site.parts.map(p=>p.pts));
  // Both towers share one static draw. The moving cars each have a
  // shell and share a separate instanced window draw.
  assert.equal(layer.pieces.length,12);
  assert.equal(layer.pieces.filter(({piece})=>piece.name.includes(':rocket:')).length,10);
  assert.equal(layer.pieces.find(({piece})=>piece.name.endsWith(':glazing')).piece.count,10);
  const [{piece,pick}]=layer.pieces;
  const {position,normal,aFairFinish}=piece.geometry.attributes;
  const tops=[0,0],p=new Vector3();
  let clearance=Infinity;
  for(let i=0;i<position.count;i++) {
    p.fromBufferAttribute(position,i).sub(centres[0]);
    const x=p.dot(east);
    assert.ok(Number.isFinite(p.lengthSq()));
    close(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i)),1);
    if (x>26 && x<span-26) clearance=Math.min(clearance,p.y);
    const k=+(x>span/2);
    tops[k]=Math.max(tops[k],position.getY(i)-centres[k].y);
  }
  assert.ok(clearance>57);
  for (const [i,centre] of centres.entries()) {
    close(tops[i],628*.3048);
    const sign=i===0?1:-1;
    const point=(u,v,h)=>centre.clone().addScaledVector(east,u*sign)
      .addScaledVector(north,v*sign).addScaledVector(up,h);
    function hit(from,to) {
      const dir=to.clone().sub(from);
      const ray=new Raycaster(from,dir.clone().normalize(),0,dir.length());
      const [contact]=ray.intersectObject(piece);
      assert.ok(contact,'missed tower '+i+' at '+from.toArray());
      assert.equal(pick(contact.faceIndex).id,site.id);
      const finish=aFairFinish.getX(contact.faceIndex*3);
      return {distance:contact.distance,paint:finish&15,lighting:finish>>4};
    }

    // Look across the waiting rail toward each recessed leaf and header.
    for(let j=0;j<4;j++) {
      const u=(j-1.5)*1.74;
      const bank=(dx,h)=>hit(point(u+dx,6.4,h),point(u+dx,2,h));
      const leaf=bank(.32,1.52),frame=bank(.77,1.52),lintel=bank(0,2.71);
      assert.equal(leaf.paint,7);
      assert.ok(leaf.distance-frame.distance>.11);
      assert.ok(leaf.distance-lintel.distance>.17);
      assert.equal(lintel.lighting,9);
    }
    // A ray passes through the entrance above its fence. The queue rails
    // below it and the pale fascia with raised letters above it remain.
    const across=(v,h)=>hit(point(11,v,h),point(-8,v,h));
    const lane=new Raycaster(point(11,4.56,2.1),east.clone().multiplyScalar(-sign),0,19);
    assert.equal(lane.intersectObject(piece).length,0);
    assert.ok(across(4.56,1.06).distance<5.3);
    const letters=[];
    for (let j=0;j<62;j++) letters.push(across(3.65+j*.11,5.34));
    const strokes=letters.filter(h=>h.paint===7);
    const board=letters.filter(h=>h.lighting===9);
    assert.ok(strokes.length>=7 && board.length>=14);
    assert.ok(board[0].distance-strokes[0].distance>.046);

    // The entrance plate gives about 0.54 at either end. Measure the
    // sign against the nearby barrier in the mesh, independently of zoom.
    const heightSign=6-hit(point(7.67,6.3,6),point(7.67,6.3,4.3)).distance;
    const gate=3-hit(point(7.56,7,3),point(7.56,7,1)).distance;
    const floor=1-hit(point(7.45,7,1),point(7.45,7,-1)).distance;
    const eave=3+hit(point(7.67,6.3,3),point(7.67,6.3,5)).distance;
    assert.ok(eave>4);
    // Use the exposed end of the roof band to find its upper edge.
    const roof=6-hit(point(7.67,2,6),point(7.67,2,4.3)).distance;
    close((heightSign-roof)/(gate-floor),.54,.03);

    // Cross sections through the centre bay distinguish tilted glazing
    // from an upright glass box with leaning trim in front of it.
    const crown=h=>hit(point(13,.26,tops[i]-4.3+h),point(8,.26,tops[i]-4.3+h));
    const sill=crown(-2.15),upper=crown(-.72);
    assert.equal(sill.paint,6);
    assert.equal(upper.lighting,9);
    close(sill.distance-upper.distance,1.43*.58/1.86);
    const truss=hit(point(6.45,13,tops[i]-11.6),point(6.45,9,tops[i]-11.6));
    // T-4444: truss members under 2 m across stay dark steel at night (NIGHT.md, the Sky Ride).
    assert.equal(truss.lighting,0);
  }
  // All three public views must actually intersect the intended mesh.
  for (const [e,n,yaw,pitch] of [[1878,-2893,239,9],[2404,-2916,58,8],[2420,-2982,0,38]]) {
    const yawRad=yaw*Math.PI/180, pitchRad=pitch*Math.PI/180;
    const grade=field.sample(e,n);
    assert.ok(grade>field.meta.water_surface_m);
    const dir=new Vector3(Math.sin(yawRad),Math.tan(pitchRad),-Math.cos(yawRad)).normalize();
    const ray=new Raycaster(new Vector3(e,grade+WALK.eyeHeight,-n),dir,0,150);
    const [contact]=ray.intersectObject(piece);
    assert.ok(contact,'missed public view at '+[e,n]);
    assert.equal(pick(contact.faceIndex).id,site.id);
  }
  console.log(tier,position.count/3,'triangles, eight lifts, two signs, two sloping observation galleries and clear span');
  piece.geometry.dispose();
  piece.material.dispose();
}
