// SPDX-License-Identifier: GPL-3.0-or-later
// Hotel Ingram. The Tribune supplies overall dimensions, material and
// storeys. The oriels and glass court follow the later Sanborn sheet 22.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { exteriorStairs } from './fair-stairs-1893.js';

export function ingramHotel(site,ground,material,light,corners,decks) {
  const {id,e,n,w,d}=site;
  const g=sculpture(), datum=ground(e,n), hw=w/2, hd=d/2;
  const footprint={id,pts:corners(e,n,w,d,0)};
  const brick='#985d49', base='#836b5c', trim='#d6c09c', terra='#bc8059';
  const slate='#565754', shadow='#513d31', sash='#e7d2af', copper='#756344';
  const glass=['#52646c','#364651','#354042','#645c50','#3c5060'];
  const plinth=.9, level=3.63, roof=plinth+6*level;
  const east=hw-1.20, north=-hd+1.20;
  const box=(x,y,z,a,b,c,color)=>g.box([x,y,z],[a,b,c],color);

  // A face runs clockwise from above. Positive offset is outdoors.
  function face(x,z,X,Z) {
    const len=Math.hypot(X-x,Z-z), u=(X-x)/len,v=(Z-z)/len;
    const p=(t,y,o)=>[x+u*t+v*o,y,z+v*t-u*o];
    const panel=(t,y,o,w,h,color)=>g.quad(p(t+w/2,y,o),p(t-w/2,y,o),
      p(t-w/2,y+h,o),p(t+w/2,y+h,o),color);
    const block=(t,y,o,w,h,b,color)=>g.box(p(t,y,o),[w,h,b],color,Math.atan2(-v,u));
    const belt=(y,o,h,b,color)=>block(len/2,y,o,len,h,b,color);
    return {len,p,panel,block,belt};
  }
  function sashWindow(f,t,k,width,seed,detail) {
    const y=plinth+k*level+.64, h=k===5?1.93:2.23;
    f.panel(t,y-.08,.018,width+.17,h+.18,shadow);
    f.panel(t,y,.037,width,h,glass[seed%glass.length]);
    if(!detail) return;
    f.panel(t,y+h*.51,.065,width,.083,sash);
    f.block(t,y-.11,.083,width+.29,.15,.24,trim);
    if(!light) {
      for(const u of [-1,1])f.block(t+u*width/2,y+h/2,.08,.07,h,.109,sash);
      f.block(t,y+h+.175,.058,width+.23,.18,.18,terra);
      if(seed%3)f.panel(t,y+h-.14-seed%4*.113,.054,width,.14+seed%4*.113,trim);
    }
  }

  // Split the east wall at the two doors, retaining the full six-storey
  // brick elevation everywhere else and the cellar lights below its sill.
  const entries=[-.204*d,.16*d], half=1.66, recess=1.07;
  function wall(f,holes=[],street=false) {
    const {len,panel,belt,block}=f;
    panel(len/2,4.12,0,len,roof-3.51,brick);
    let lo=0;
    for(const hi of [...holes,len]) {
      const w=hi-lo,t=(lo+hi)/2;
      panel(t,-.5,0,w,4.62,street?terra:brick);
      panel(t,-.5,.012,w,1.34,base);
      block(t,.90,.048,w,.21,.19,trim);
      lo=hi+2*half;
    }
    belt(4.36,.06,.34,.31,trim);
    belt(roof-.32,.065,.24,.33,terra);
    belt(roof+.54,.09,.22,.36,trim);
    if(!street) {
      const count=Math.floor(len/3.27);
      for(let i=0;i<count;i++) for(let k=0;k<6;k++)
        sashWindow(f,len*(i+.5)/count,k,1.18,i+k,false);
    } else if(!light) {
      belt(roof-.09,.125,.12,.32,trim);
      const count=Math.floor(len/.55);
      for(let i=0;i<count;i++)block(len*(i+.5)/count,roof-.55,.067,.24,.28,.21,terra);
    }
  }
  const facade=face(east,north,east,hd), front=face(-hw,north,east,north);
  wall(facade,entries.map(t=>t-north-half),true);
  wall(front,[],true);
  wall(face(east,hd,-hw,hd));
  wall(face(-hw,hd,-hw,north));

  function oriel(f,t,width) {
    const corners=[[-.5,0],[-.24,1],[.24,1],[.5,0]].map(([a,b])=>f.p(t+a*width,0,b));
    for(const y of [plinth,roof])g.quad(...corners.map(([x,,z])=>[x,y,z]),slate);
    for(let i=0;i<3;i++) {
      const [x,,z]=corners[i],[X,,Z]=corners[i+1], b=face(x,z,X,Z);
      b.panel(b.len/2,plinth,0,b.len,roof-plinth,i===1?terra:brick);
      for(let k=0;k<6;k++) {
        b.belt(plinth+k*level,.045,.17,.18,trim);
        sashWindow(b,b.len/2,k,b.len*.69,i+k+Math.round(t),true);
      }
      b.belt(roof-.13,.061,.27,.22,trim);
    }
    f.panel(t,.15,.032,1.33,.48,shadow);
    if(!light)for(const u of [-1,1]) {
      g.rod(f.p(t+u*.89,.1,.017),f.p(t+u*.89,.88,.89),.12,.17,base,5,false);
    }
  }
  for(const t of [3.28,7.62,20.31,24.81,36.81,41.35])oriel(facade,t,3.71);
  for(const t of [2.92,7.02,11.12,20.45,27.16])oriel(front,t,3.51);
  for(const [f,spacings] of [[front,[14.83,17.24,23.85]],[facade,[9.98,16.55,28.02,32.85,44.74]]]) {
    for(const t of spacings)for(let k=0;k<6;k++)sashWindow(f,t,k,1.16,Math.round(t)+k,true);
  }

  // Five risers at each Washington entrance. Recess the landings within
  // the measured limit and use the very same profile for collision.
  const treads=Array.from({length:5},(_,i)=>[i*.29,plinth*(i+1)/5]);
  for(const z of entries) {
    const xy=(t,v)=>[e+hw-v,n-t], end=hw-east+recess-.08;
    exteriorStairs(decks,footprint,datum,xy,{left:z-half+.22,right:z+half-.22,end,treads});
    const t=z-north;
    treads.forEach(([v,h],i)=>{
      const b=treads[i+1]?.[0]??end+.12;
      box(hw-(b+v)/2,h/2-.12,z,b-v,h+.24,2*half,base);
      box(hw-(b+v)/2,h-.034,z,b-v+.055,.068,2*half,trim);
    });
    facade.block(t,2.39,-recess,2*half,3.81,.18,shadow);
    facade.block(t,4.12,-recess/2,2*half,.19,recess,base);
    facade.block(t,4.39,.34,2*half+.79,.22,.98,trim);
    for(const u of [-1,1]) {
      facade.block(t+u*(half-.09),2.38,-recess/2,.21,3.51,recess,base);
      facade.block(t+u*(half-.09),2.55,.074,.32,3.39,.39,trim);
      facade.panel(t+u*.64,1.64,.107-recess,1.06,1.54,'#283948');
      facade.panel(t+u*.64,3.3,.107-recess,1.06,.48,'#5c6f73');
      facade.block(t+u*.14,1.97,.16-recess,.067,.39,.09,copper);
      if(!light)g.rod(facade.p(t+u*(half-.07),3.47,.19),
        facade.p(t+u*(half-.07),4.31,.75),.047,.047,copper,6);
    }
    for(let k=1;k<6;k++)for(const u of [-1,1])sashWindow(facade,t+u*.78,k,1.04,k,true);
  }

  // Plan labels a glass roof in the court. Leave an actual light well
  // between the flat roofs, with a shallow pitched skylight at its foot.
  const a=-hw+7.6, b=east-14.5, l=north+16.3, r=hd-6.24;
  for(const [x,X,z,Z] of [[-hw,a,north,hd],[b,east,north,hd],[a,b,north,l],[a,b,r,hd]]) {
    box((x+X)/2,roof-.079,(z+Z)/2,X-x,.158,Z-z,slate);
  }
  for(const f of [face(a,l,a,r),face(a,r,b,r),face(b,r,b,l),face(b,l,a,l)]) {
    f.panel(f.len/2,4,0,f.len,roof-4,brick);
    const count=Math.floor(f.len/3.38);
    if(!light)for(let j=0;j<count;j++)for(let k=1;k<6;k++)sashWindow(f,f.len*(j+.5)/count,k,1.13,j+k,false);
  }
  for(const x of [a,b]) {
    const mid=(a+b)/2;
    g.quad([x,4.46,l],[mid,5.91,l],[mid,5.91,r],[x,4.46,r],x===a?'#93a29f':'#63787a');
    if(!light)for(let i=0;i<=13;i++) {
      const z=l+(r-l)*i/13;
      g.rod([x,4.46,z],[mid,5.91,z],.05,.05,slate,4,false);
    }
  }
  box((a+b)/2,5.92,(l+r)/2,.19,.12,r-l,slate);

  const mesh=new THREE.Mesh(g.geometry(),material);
  mesh.name='context:fair:'+site.id;
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  mesh.position.set(e,datum,-n);
  mesh.geometry.computeBoundingBox();
  footprint.top=datum+mesh.geometry.boundingBox.max.y;
  return {piece:{mesh,owner:site},footprint};
}
