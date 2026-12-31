#!/usr/bin/env node
// T-4369. Read back the pylons and showroom glazing from the built Chrysler mesh.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';

const vendor=new URL('../renderers/web/vendor/three-0.185.1/',import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`,import.meta.url);
const {Raycaster,Vector3}=await import('three');
const {createFairDistricts}=await import('../renderers/web/js/fair-districts.js');
const doc=JSON.parse(await readFile(new URL('../data/context/1933.json',import.meta.url)));
const car=doc.fair_districts.flatMap(d=>d.buildings).find(b=>b.id==='chrysler_motors');
const ground=4;
for (const tier of ['full','light']) {
  const {pieces,footprints}=await createFairDistricts([{year:'1933',buildings:[car]}],()=>ground,null,tier);
  assert.deepEqual(footprints.map(f=>f.pts),car.parts.filter(p=>!p.base_m).map(p=>p.pts));
  // T-4446: the showroom panes are one transparent mesh beside the batch.
  assert.equal(pieces.length,2);
  const [{piece,pick},panes]=pieces, pane=panes.piece;
  assert.ok(pane.material.transparent && !pane.material.depthWrite);
  const {position,aFairFinish}=piece.geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));

  // Distances are signed outwards from the normal of a traced wall.
  function probe(part,j,anchor) {
    const pts=car.parts[part].pts;
    const a=pts[j],b=pts[(j+1)%pts.length];
    const [e,n]=anchor ?? a;
    const de=b[0]-a[0],dn=b[1]-a[1],w=Math.hypot(de,dn);
    const inward=new Vector3(-dn/w,0,-de/w);
    return (x,h)=>{
      const eye=new Vector3(e+x*de/w,ground+h,-n-x*dn/w).addScaledVector(inward,-1);
      const [hit]=new Raycaster(eye,inward,0,2).intersectObjects([piece,pane]);
      if (!hit) return null;
      assert.equal((hit.object===pane ? panes.pick : pick)(hit.faceIndex).id,car.id);
      return {depth:1-hit.distance,glass:hit.object===pane || (aFairFinish.getX(hit.face.a)&15)===6};
    };
  }
  function near(surface,depth) {
    assert.ok(surface && Math.abs(surface.depth-depth)<.003,
      tier+' expected relief '+depth+' m, got '+surface?.depth);
  }

  // T-4594. Beside each 116 foot blade the Elmhurst prints show a plain wall
  // as high as the blade, standing just proud of the name wall and sweeping
  // into the blade's side, with a lower bowed bay of four slots in the corner
  // (CHRYSLER-VIEWS.md, "The towers in four prints"). The flat three-slot
  // return at the blade's tip that this test pinned before was that bay read
  // from one stereo pair without the wall behind it.
  for (const [wall,j,pylon,k,sign] of [[20,1,24,1,-1],[21,3,25,0,1],[22,1,26,2,1],[23,3,27,3,-1]]) {
    const a=car.parts[wall].pts[j], b=car.parts[wall].pts[(j+1)%4];
    const w=Math.hypot(b[0]-a[0],b[1]-a[1]), de=(b[0]-a[0])/w, dn=(b[1]-a[1])/w;
    const inward=new Vector3(-dn,0,-de);
    // s runs from the wall's outer end; the answer is metres out from its face.
    const along=x=>sign===1 ? w-x : x;
    const out=(s,h)=>{
      const x=along(s);
      const eye=new Vector3(a[0]+x*de,ground+h,-a[1]-x*dn).addScaledVector(inward,-14);
      const [hit]=new Raycaster(eye,inward,0,17).intersectObjects([piece,pane]);
      return hit ? 14-hit.distance : null;
    };
    const about=(value,want,slack,what)=>assert.ok(value!==null && Math.abs(value-want)<slack,
      tier+' '+what+': expected '+want+' m out, got '+value);
    // The blades are traced a little out of square: allow for it below.
    const tip=car.parts[pylon].pts[k], foot=car.parts[pylon].pts[k^1];
    const place=p=>[along((p[0]-a[0])*de+(p[1]-a[1])*dn),(p[0]-a[0])*dn-(p[1]-a[1])*de];
    const [tipS,tipOut]=place(tip), [footS,footOut]=place(foot);
    // The blade's side where the bay meets it, 3.8 m out from the name wall.
    const side=footS+(tipS-footS)*(3.8-footOut)/(tipOut-footOut);
    const top=car.parts[pylon].height_m;
    for (const s of [21.5,24]) {
      about(out(s,20),1.8,.01,'plain wall');
      about(out(s,top-.5),1.8,.01,'wall as high as the blade');
      assert.equal(out(s,top+.6),null);
    }
    about(out(19.85,20),0,.01,'name wall beyond the return');
    assert.equal(out(19.85,car.parts[wall].height_m+1),null,'the skyline steps down to the name wall');
    about(out(side-.5,top-.6),2.6,.12,'concave sweep into the blade');
    // The bay bows on a 5.2 m radius about a point behind the blade's side,
    // and its slots are cut along that radius: look at it down the radius.
    const radius=(angle,h)=>{
      const t=angle*Math.PI/180, place=(s,o)=>{
        const x=along(s);
        return new Vector3(a[0]+x*de+o*dn,ground+h,-(a[1]+x*dn-o*de));
      };
      const eye=place(side-20*Math.sin(t),-1.4+20*Math.cos(t));
      const aim=place(side,-1.4).sub(eye).normalize();
      const [hit]=new Raycaster(eye,aim,0,20).intersectObjects([piece,pane]);
      return hit ? 20-hit.distance : null;
    };
    for (const angle of [8.75,19.75,30.75,41.75]) {
      about(radius(angle,18),5.2-.41,.08,'slot at '+angle);
      about(radius(angle,top-2.45-.6),5.2,.08,'solid head over the slot at '+angle);
      assert.ok(radius(angle,top-1.2)<4.4,'the wall rises behind the bay');
    }
    for (const angle of [2.75,14.25,25.25,36.25]) about(radius(angle,18),5.2,.08,'pier at '+angle);
    const outer=probe(wall,j,sign===1 ? b : a);
    for (let i=0;i<6;i++) near(outer(-sign*(15.05+i*.84),29),.58);
    const letter=outer(-sign*(sign===1 ? 1.98 : .99),28.6);
    assert.ok(letter.depth>.10 && letter.depth<.2,'raised lettering just below the coping');
  }

  // Both axial entrances have a pair of dark glazed leaves. Check a
  // neighboring bay too, so solid plinth and metal threshold stay distinct.
  for (const i of [4,12]) {
    const face=probe(i,0);
    for (const x of [8.99,10.05]) {
      const pane=face(x,1.68);
      near(pane,-.22);
      assert.ok(pane.glass);
      near(face(x,2.36),.04);
    }
    near(face(9.53,1),.04);
    near(face(6.4,.17),0);
    assert.ok(face(6.4,5).glass);
    near(face(6.4,4.33),.04);
    assert.ok(face(6.4,3.46).depth>.8,'continuous ledge across the display windows');
    near(face(8.99,.16),.04);
  }
  // A letter in each of the three names follows the north drum.
  for (const [side,x] of [[7,1.69],[11,.91],[12,1.43]]) {
    const drum=probe(1,side);
    near(drum(x,5.8),0);
    assert.ok(drum(x,6.63).depth>.1,'letter stands clear of the curved drum');
  }
  // T-4446. Through the round showroom's glass: a lit room 9 m deep all
  // round, and a car in each bay between the doors (every other on Light).
  // No car stands in a pylon; the terrace bays and court windows hold cars too.
  const {Color}=await import('three');
  const lit=hit=>hit && hit.object===piece && [4,10].includes(aFairFinish.getX(hit.face.a)>>4);
  function look(part,j,x,h,reach=14) {
    const pts=car.parts[part].pts, a=pts[j], b=pts[(j+1)%pts.length];
    const de=b[0]-a[0], dn=b[1]-a[1], w=Math.hypot(de,dn);
    const inward=new Vector3(-dn/w,0,-de/w);
    const eye=new Vector3(a[0]+x*de,ground+h,-a[1]-x*dn).addScaledVector(inward,-1);
    return new Raycaster(eye,inward,0,reach).intersectObjects([piece,pane]);
  }
  let cars=0;
  for (let i=0;i<16;i++) {
    // A pylon blade crosses some bays; one of three looks reaches the back wall.
    const backs=[.26,.44,.7].map(x=>{
      const [first,...rest]=look(4+i,0,x,5.2);
      assert.ok(first?.object===pane,tier+' clear upper pane on bay '+i);
      return rest.find(h=>h.object===piece);
    });
    assert.ok(backs.some(h=>lit(h) && h.distance>8),tier+' lit room behind bay '+i);
    const low=[.3,.36,.42,.5,.58,.64,.7].map(x=>look(4+i,0,x,1.25).find(h=>h.object===piece));
    if (i%4 && low.some(h=>lit(h) && h.distance<8)) cars++;
  }
  assert.equal(cars,tier==='light' ? 8 : 12,tier+' cars seen through the round showroom glass');
  for (const i of [0,12]) {
    const [glass,...rest]=look(4+i,2,.3,5);
    assert.ok(glass.object===pane && lit(rest.find(h=>h.object===piece)),tier+' court window '+i);
  }
  let bays=0;
  for (const j of [0,4]) {
    const pts=car.parts[2].pts, w=Math.hypot(pts[j+1][0]-pts[j][0],pts[j+1][1]-pts[j][1]);
    for (let k=0;k<Math.round(w/6.35);k++) {
      const hit=look(2,j,(k+.5)/Math.round(w/6.35),1.1,4)[0];
      if (lit(hit) && hit.distance>1.3 && hit.distance<3.5) bays++;
    }
  }
  assert.equal(bays,tier==='light' ? 11 : 21,tier+' cars in the terrace bays: '+bays);
  const skip=new Set(['#b8a88f','#4a3b30','#6e5f4f','#c9bda7','#fff4dc'].map(c=>new Color(c).getHex()));
  const {color}=piece.geometry.attributes, tint=new Color();
  const insidePoly=(pts,[e,n])=>pts.reduce((c,[x0,y0],i)=>{const [x1,y1]=pts[(i+1)%pts.length];
    return (y0>n)!==(y1>n) && e<x0+(n-y0)*(x1-x0)/(y1-y0) ? !c : c;},false);
  for (let i=0;i<position.count;i++) {
    if (![4,10].includes(aFairFinish.getX(i)>>4)) continue;
    tint.fromBufferAttribute(color,i);
    if (skip.has(tint.getHex())) continue;
    const p=[position.getX(i),-position.getZ(i)];
    for (let k=20;k<28;k++) assert.ok(!insidePoly(car.parts[k].pts,p),tier+' a car inside pylon '+k);
  }
  for (const p of [piece,pane]) { p.geometry.dispose(); p.material.dispose(); }
  console.log(tier,position.count/3,'triangles, four bowed four-slot bays under full-height walls, 24 fins, both axial entrances and three northern names');
}
