// SPDX-License-Identifier: GPL-3.0-or-later
// Thomas No. 1. Sanborn volume 16 sheet 22, north up. See HOTEL-SURVEY.md.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { exteriorStairs } from './fair-stairs-1893.js';

const stone='#c4b9a4', pale='#e8dfc8', trim='#a4957d', plinth='#817565';
const brick='#995d47', oak='#5e3928', slate='#524f4c', iron='#3b3633';
const glass=['#354558','#52616c','#454954','#2f3c47','#4c565e'];
const floor=.85, pitch=3.55, roof=floor+4*pitch;

export function thomasHotel(site,ground,material,light,corners,decks) {
  const {e,n,w,d,id}=site;
  const g=sculpture(), datum=ground(e,n);
  const box=(x,y,z,dx,dy,dz,c)=>g.box([x,y,z],[dx,dy,dz],c);
  // Coordinates measured from the northwest limit, east and south positive.
  // The two masonry ranges make an L. Preserve the service court on the east.
  const west=1.98, north=1.3, back=w*.754, elbow=d*.478;
  const xy=(x,z)=>[e-w/2+x,n+d/2-z];
  const [ne,nw,sw]=corners(e,n,w,d,0);
  const footprint={id,pts:[ne,nw,sw,xy(back,d),xy(back,elbow),xy(w,elbow)]};
  const frontEnd=w-.34, rearEnd=d-.33;
  for(const [x0,x1,z0,z1] of [[west,frontEnd,north,elbow],[west,back,elbow,rearEnd]]) {
    const fill=(y,h,c)=>box((x0+x1)/2,y,(z0+z1)/2,x1-x0,h,z1-z0,c);
    fill((roof-.68)/2,roof+.68,brick);
    fill(roof+.055,.11,slate);
  }

  // The street elevations use the same sashes and granite courses. The
  // Madison stoops coincide with the two stair marks beside the south range.
  function wall(a,b,dx,dz,length,entries,projections,windows) {
    const pt=(t,y,out)=>[a+t*dx-dz*out,y,b+t*dz-dx*out];
    const block=(t,y,o,width,height,depth,color)=>
      g.box(pt(t,y,o),dx?[width,height,depth]:[depth,height,width],color);
    const pane=(t,y,o,width,height,color)=>{
      const l=t-width/2,r=t+width/2;
      g.quad(pt(l,y,o),pt(l,y+height,o),pt(r,y+height,o),pt(r,y,o),color);
    };
    const start=dx?west:north, span=length-start;
    const band=(y,o,h,r,c)=>block(start+span/2,y,o,span,h,r,c);
    band((roof-.66)/2,.035,roof+.66,.09,stone);
    band(.11,.093,1.48,.06,plinth);
    band(floor,.16,.22,.18,pale);
    for(let i=1;i<=4;i++) band(floor+i*pitch,.135,.16,.19,trim);
    band(roof+.23,.1,.73,.27,stone);
    band(roof+.65,.13,.13,.42,pale);
    band(roof-.16,.17,.16,.31,pale);
    if(!light) {
      for(let i=1;i<span/.53;i++) block(start+i*.53,roof-.36,.185,.18,.25,.18,trim);
      for(let i=1;i<16;i++) pane(start+span/2,floor+i*pitch/4,.084,span,.023,trim);
    }
    function window(t,y,o,width,color) {
      pane(t,y-.07,o,width+.24,2.38,plinth);
      pane(t,y,o+.025,width,2.14,color);
      block(t,y-.08,o+.018,width+.42,.13,.25,pale);
      block(t,y+2.26,o+.03,width+.29,.16,.16,stone);
      pane(t,y+1.06,o+.04,width,.067,oak);
      if(!light) {
        for(const s of [-1,1]) block(t+s*(width*.5+.033),y+1.07,o+.062,.08,2.19,.11,pale);
        pane(t,y,o+.049,.067,2.13,oak);
      }
    }
    for(const t of windows) {
      for(let i=0;i<4;i++) window(t,floor+i*pitch+.66,.11,1.23,glass[(i+Math.round(t))%5]);
      pane(t,.16,.14,1.05,.36,iron);
    }
    for(const [t,size] of projections) {
      // Three facets with a wider central light and oblique returns.
      const depth=dx ? .91 : 1.39;
      const path=[[t-size/2,.11],[t-size*.29,depth],[t+size*.29,depth],[t+size/2,.11]];
      const cap=(y,color)=>g.quad(...path.map(([p,o])=>pt(p,y,o)),color);
      for(let j=0;j<3;j++) {
        const [l,o]=path[j],[r,k]=path[j+1];
        const p=(u,y,dr=0)=>pt(l+u*(r-l),y,o+u*(k-o)+dr);
        const panel=(y,h,inset,offset,c)=>g.quad(p(inset,y,offset),p(inset,y+h,offset),
          p(1-inset,y+h,offset),p(1-inset,y,offset),c);
        panel(.6,roof-.6,0,0,j===1?stone:trim);
        panel(.62,.35,0,.035,pale);
        for(let i=0;i<4;i++) {
          const y=floor+i*pitch;
          panel(y+.57,2.31,.095,.025,plinth);
          panel(y+.67,2.11,.14,.049,glass[(i+2*j+Math.round(t))%5]);
          panel(y+1.72,.064,.12,.065,oak);
          if(j===1) panel(y+.67,2.11,.477,.07,oak);
          panel(y+3.37,.17,0,.058,pale);
        }
      }
      cap(.61,plinth);
      cap(roof,slate);
    }
    for(const t of entries) {
      const stairs=[];
      for(let i=0;i<5;i++) {
        const h=(i+1)*floor/5;
        const from=.28*i, to=i===4?west-.08:from+.28;
        stairs.push([from,h]);
        block(t,(h-.3)/2,west-(from+to)/2,2.12,h+.3,to-from,pale);
      }
      exteriorStairs(decks,footprint,datum,(u,v)=>xy(v,u),
        {left:t-1.06,right:t+1.06,end:west-.08,treads:stairs});
      pane(t,floor,.15,2.1,2.7,oak);
      for(const sign of [-1,1]) {
        pane(t+sign*.47,floor+.76,.171,.77,1.64,glass[3]);
        block(t+sign*.13,floor+1,.209,.045,.28,.077,'#cfaf70');
        block(t+sign*1.21,1.96,.21,.34,3.4,.35,trim);
        block(t+sign*1.18,.29,1.04,.22,1.52,1.88,stone);
        block(t+sign*1.18,1.08,1.04,.27,.11,1.88,pale);
      }
      block(t,3.68,.34,3.04,.27,.64,pale);
      block(t,3.92,.27,2.83,.22,.4,trim);
      for(let i=1;i<4;i++) window(t,floor+i*pitch+.66,.11,1.35,glass[i]);
    }
  }
  wall(0,north,1,0,frontEnd,[],[[9.6,3.48],[15.65,3.65],[21.48,3.51]],
    [5.09,6.99,12.66,18.67,24.62,26.42]);
  wall(west,0,0,1,rearEnd,[28.61,34.73],
    [[6.78,3.63],[10.78,3.64],[14.91,3.61],[17.99,2.29],[31.67,3.55],[37.95,3.48]],
    [4,20.05,25.9,40.62,42.68]);

  // Round corner bays at 322 and 314 on 60th and at both ends of the
  // southern Madison range. Dark roof caps meet the parapet coping.
  for(const [x,z,r] of [[2.18,1.96,1.76],[28.68,1.84,1.47],[2.02,23.2,1.46],[2.07,44.02,1.53]]) {
    const sides=12;
    g.lathe([x,0,z],[[-.64,r],[roof+.65,r],[roof+.65,0]],stone,sides);
    for(let i=0;i<4;i++) {
      const y=floor+i*pitch;
      const edge=(j,h)=>[x+(r+.03)*Math.sin(j*Math.PI/6),h,z+(r+.03)*Math.cos(j*Math.PI/6)];
      for(let j=0;j<sides;j+=2) {
        const p=(f,h)=>edge(j+f,y+h);
        g.quad(p(0,.68),p(1,.68),p(1,2.78),p(0,2.78),glass[(i+j)%5]);
      }
      g.lathe([x,0,z],[[y-.12,r],[y-.12,r+.12],[y+.12,r+.12],[y+.12,r]],pale,sides);
    }
    g.lathe([x,0,z],[[roof+.46,r],[roof+.46,r+.08],[roof+.68,r+.08],[roof+.68,0]],trim,sides);
  }
  // Light-well positions and service stacks come from the later flats.
  for(const [x,z,width,depth] of [[6.5,7.7,2.42,3.3],[12.55,7.7,1.74,3.3],[18.56,7.7,1.82,3.3],
    [24.61,7.7,1.87,3.3],[9.64,28.45,4.73,1.4],[11.65,33.85,7.12,1.79],[9.64,39.95,4.73,1.4]]) {
    box(x,roof+.23,z,width+.33,.31,depth+.33,plinth);
    box(x,roof+.395,z,width,.052,depth,glass[3]);
    if(!light) for(let u=1;u<width/.72;u++) box(x-width/2+u*.72,roof+.45,z,.067,.09,depth,iron);
  }
  for(const [x,z] of [[20.77,15.66],[5.47,28.47],[5.47,34],[5.47,40.11]]) {
    box(x,roof+.87,z,1.18,1.69,1.02,brick);
    box(x,roof+1.71,z,1.34,.18,1.2,trim);
  }
  // Plain service sides, with smaller windows on the yard.
  for(const [x,z,l,side] of [[frontEnd,north,elbow-north,true],[back,elbow,rearEnd-elbow,true],
    [west,rearEnd,back-west,false],[back,elbow,frontEnd-back,false]]) {
    for(let t=1.68;t<l-.7;t+=2.84) for(let i=0;i<4;i++) {
      box(x+(side ? .04 : t),floor+1.68+i*pitch,z+(side ? t : .04),side ? .1 : 1.03,1.95,side ? 1.03 : .1,glass[(i+1)%5]);
    }
  }
  const mesh=new THREE.Mesh(g.geometry(),material);
  mesh.name='context:fair:'+id;
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  mesh.position.set(e-w/2,datum,-d/2-n);
  mesh.geometry.computeBoundingBox();
  footprint.top=datum+mesh.geometry.boundingBox.max.y;
  return {piece:{mesh,owner:site},footprint};
}
