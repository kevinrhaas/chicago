// SPDX-License-Identifier: GPL-3.0-or-later
// Park Haven pier. Local x runs out to the lake, z points right toward
// La Rábida. Only the fixed deck is a walking surface. See LANDING-PIER.md.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';
import { whaleback } from './whaleback-1893.js';

const WOOD='#ac8b69', PALE='#dcbf91', DARK='#5d4534', IRON='#40423f', CREAM='#fff1d0';
const {sin,cos,PI}=Math;
const sides=[-1,1];

// The near curve is drawn at the Casino end in plate 83. The Official
// Directory specifies a second return at the outer end. Both share one
// section through slow platform, seated platform, posts and barrel roof.
function sidewalk(g,light,loop,length,block) {
  const radius=15.5, throat=loop+29, outer=length-42;
  const path=[];
  function add(x,z) {
    // Carry the same post spacing through the diagonal transition bays.
    if (path.length) {
      const [u,v]=path.at(-1);
      const n=Math.ceil(Math.hypot(x-u,z-v)/4.5);
      for(let j=1;j<n;j++)path.push([u+(x-u)*j/n,v+(z-v)*j/n]);
    }
    path.push([x,z]);
  }
  const count=light?20:48;
  function bend(x,sign) {
    for (let i=0;i<=count;i++) {
      const a=PI*(.25+1.5*i/count);
      add(x+sign*radius*cos(a),sign*radius*sin(a));
    }
  }
  bend(loop,1);
  add(throat,-2.65);
  add(outer-29,-2.65);
  bend(outer,-1);
  add(outer-29,2.65);
  add(throat,2.65);
  add(...path[0]);
  path.pop();
  const direction=path.map(([x,z],i)=>{
    const [u,v]=path[(i+1)%path.length];
    const l=Math.hypot(u-x,v-z);
    return [(u-x)/l,(v-z)/l];
  });
  // Offset each vertex along the bisector. This keeps roof sections and
  // platform edges flush even where the line narrows into the neck.
  const sections=path.map(([x,z],i)=>{
    const [a,b]=direction.at(i-1),[c,d]=direction[i], f=1+a*c+b*d;
    return (r,y)=>[x+(b+d)*r/f,y,z-(a+c)*r/f];
  });
  const profile=[[-2.32,0],[-2.32,.39],[.82,.39],[.82,.30],[2.32,.30],[2.32,0]];
  const roof=[[-2.64,3.16],[-2.64,3.28],[-1.5,3.66],[0,3.82],[1.5,3.66],[2.64,3.28],[2.64,3.16]];
  for (let i=0;i<path.length;i++) {
    const p=sections[i], q=sections[(i+1)%path.length];
    const [x,z]=path[i], [u,v]=path[(i+1)%path.length];
    const [dx,dz]=direction[i], angle=-Math.atan2(dz,dx);
    const l=Math.hypot(x-u,z-v);
    for (const [profileRows,colors] of [
      [profile,[IRON,WOOD,IRON,PALE,DARK]],
      [roof,[CREAM,'#656c69','#727975','#767e7c','#6b736f',CREAM]]
    ]) {
      for (let k=1;k<profileRows.length;k++) {
        const a=profileRows[k-1],b=profileRows[k];
        g.quad(p(...a),q(...a),q(...b),p(...b),colors[k-1]);
      }
    }
    g.quad(p(-2.64,3.16),p(2.64,3.16),q(2.64,3.16),q(-2.64,3.16),'#c2b18e');
    for (const r of [-2.13,.88]) g.rod(p(r,.30),p(r,3.23),.078,.071,DARK,5,false);
    if (!light) g.box([x,3.13,z],[.1,.13,5.24],WOOD,angle);
    const rows=Math.ceil(l/(light?2.35:1.28));
    for (let k=0;k<rows;k++) {
      const t=(k+.5)/rows;
      const seat=(d,y,r)=>[x+(u-x)*t+dx*d+dz*r,y,z+(v-z)*t+dz*d-dx*r];
      // Cross-benches face the direction of travel. The outer lane stays
      // clear between the seated cars and the stationary deck.
      g.box(seat(0,.82,-.64),[.45,.092,2.46],PALE,angle);
      g.box(seat(-.19,1.06,-.64),[.08,.46,2.46],WOOD,angle);
      if (light) g.box(seat(0,.58,-.64),[.22,.40,1.76],DARK,angle);
      else for (const r of [-1.56,.28]) g.box(seat(0,.58,r),[.21,.4,.08],IRON,angle);
    }
  }
  // Continuous outside edge, simplified to convex pieces for the walker.
  // The parallel tracks enclose a narrow service gap.
  for (const [centre,sign] of [[loop,1],[outer,-1]]) {
    const ring=[];
    for(let j=0;j<=32;j++) {
      const a=PI*(.25+1.5*j/32);
      ring.push([centre+sign*17.85*cos(a),sign*17.85*sin(a)]);
    }
    ring.push([centre+sign*29,sign*-5],[centre+sign*29,sign*5]);
    block(ring,3.82);
  }
  block([[throat,-5],[outer-29,-5],[outer-29,5],[throat,5]],3.82);
}

function landing(g,light,L,H,block) {
  const rectangle=(x,z,w,d,h)=>block([[x-w/2,z-d/2],[x+w/2,z-d/2],
    [x+w/2,z+d/2],[x-w/2,z+d/2]],h);
  // Quarter-sawn deck boards grouped in longer courses at a distance.
  g.box([L/2,-.26,0],[L,.32,H*2],DARK);
  const boards=light?570:2250;
  const width=L/boards;
  for(let i=0;i<boards;i++) {
    const x=i*width,u=x+width;
    const tint=['#b29a7c','#b9a386','#b6a183','#b0987a','#b9a285'][(i*73+Math.floor(i/7))%5];
    const seam=light?x:x+.009;
    g.quad([seam,0,-H],[seam,0,H],[u,0,H],[u,0,-H],tint);
    if (!light) g.quad([x,0,-H],[x,0,H],[seam,0,H],[seam,0,-H],DARK);
  }
  for (const s of sides) g.box([L/2,-.16,s*H],[L,.32,.22],WOOD);
  for (const x of [.08,L-.08]) g.box([x,-.16,0],[.16,.32,H*2],WOOD);
  const spans=Math.ceil(L/7.2);
  for(let i=0;i<spans;i++) {
    const x=(i+.5)*L/spans;
    g.box([x,-.56,0],[.4,.32,H*2],DARK);
    for (const s of sides) {
      for (const r of light?[H-.4,14]:[H-.4,26,14,3]) {
        g.rod([x,-4.9,s*r],[x,-.68,s*r],.24,.22,'#584339',light?4:7,false);
      }
      if(!light && i+1<spans) {
        g.rod([x,-2.03,s*(H-.22)],[x+L/spans,-.57,s*(H-.22)],.1,.1,WOOD,4,false);
      }
    }
  }
  function rail(x,z,u,v) {
    const n=Math.ceil(Math.hypot(u-x,v-z)/(light?6:3));
    const p=(j,y)=>[x+(u-x)*j/n,y,z+(v-z)*j/n];
    for (const y of light?[1.13]:[.27,.70,1.13]) g.rod(p(0,y),p(n,y),.045,.045,IRON,5,false);
    for(let i=0;i<=n;i++) {
      g.box(p(i,.64),[.15,1.28,.15],PALE);
      if(!light) g.box(p(i,1.31),[.21,.085,.21],CREAM);
    }
    rectangle((x+u)/2,(z+v)/2,Math.abs(u-x)+.16,Math.abs(v-z)+.16,1.32);
  }
  // The landward rail stops at the dry promenade beside the Casino.
  rail(.19,-25,.19,H-.25);
  rail(L-.19,-H+.25,L-.19,H-.25);
  for(const s of sides) {
    rail(.19,s*(H-.25),L-.19,s*(H-.25));
    for(let x=24;x<L;x+=24) {
      const z=s*(H-.42);
      g.lathe([x,0,z],[[0,.23],[.54,.18],[.61,.255],[.72,.255],[.76,0]],IRON,light?5:8);
      if(x%48) continue;
      g.lathe([x,0,z],[[0,.18],[.38,.18],[.56,.094],[4.72,.061],[4.89,.22]],IRON,6);
      g.lathe([x,0,z],[[4.89,.19],[5.26,.24],[5.52,0]],CREAM,6);
    }
    // Landing shelters, gates and ticket offices along the two flanks.
    for(let j=0;j<19;j++) {
      const x=116+j*27,z=s*(H-2.9),ticket=j===0||j===9;
      const w=ticket?6:14;
      for(const d of sides) {
        const e=x+d*(w/2-.34);
        for(const r of sides)g.box([e,1.46,z+r*1.45],[.135,2.92,.135],CREAM);
        const r=z+d*1.91;
        g.quad([x-w/2,2.78,r],[x+w/2,2.78,r],[x+w/2,3.38,z],[x-w/2,3.38,z],CREAM);
        g.box([x,2.63,r],[w,.32,.10],DARK);
      }
      if(ticket) {
        g.box([x,.56,z],[w-1,1.12,2.82],WOOD);
        g.box([x,1.72,z],[w-1,1.20,2.76],'#38434a');
        g.box([x,2.48,z],[w-1,.31,2.82],PALE);
        for(let k=-2;k<=2;k++)g.box([x+k,1.72,z],[.09,1.28,2.84],CREAM);
        rectangle(x,z,w-.44,3.08,3.38);
      } else {
        for(const d of sides)rectangle(x+d*(w/2-.34),z,.16,3.10,3.38);
      }
      if(!light&&(ticket||j===8||j===10)) {
        const paint=(color,...pts)=>g.quad(...pts.map(([u,y,r])=>[x-s*u,y,z-s*r]),color);
        lettering(paint,ticket?'TICKET OFFICE':'STEAMBOATS',0,2.51,1.97,4.1,.235,CREAM);
      }
    }
  }
}

export function landingPier(spec,water,detail,confidence) {
  const L=spec.length_ft*.3048,H=spec.width_ft*.1524, light=detail==='light';
  const y=water+spec.deck_above_water_m;
  const a=THREE.MathUtils.degToRad(90-spec.bearing), c=cos(a), s=sin(a);
  const world=([x,z])=>[spec.e+x*c+z*s,spec.n+x*s-z*c];
  const deck={id:spec.id,kind:'bridge',y,pts:[[0,-H],[L,-H],[L,H],[0,H]].map(world)};
  const footprints=[], pieces=[];
  function block(pts,height) {
    footprints.push({id:spec.id+':'+footprints.length,pts:pts.map(world),top:y+height});
  }
  function piece(g,owner) {
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.79,side:THREE.DoubleSide});
    confidence?.patch(material);
    const mesh=new THREE.Mesh(g.geometry(),material);
    mesh.name='context:fair:'+owner.id;
    mesh.position.set(spec.e,y,-spec.n);
    mesh.rotation.y=a;
    mesh.receiveShadow=true;
    mesh.castShadow=!light;
    pieces.push({mesh,owner});
  }
  const pier=sculpture();
  landing(pier,light,L,H,block);
  sidewalk(pier,light,spec.landward_loop_m,L,block);
  piece(pier,spec);
  const ship=sculpture();
  whaleback(ship,spec.vessel,light,H,-spec.deck_above_water_m);
  piece(ship,spec.vessel);
  return {deck,footprints,pieces};
}
