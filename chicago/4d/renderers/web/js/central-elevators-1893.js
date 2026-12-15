// SPDX-License-Identifier: GPL-3.0-or-later
// Rand McNally pp. 158–159, drawing 3. The iron and brick elevators face
// the slips on the west. The crib wing on B follows Greeley-Carlson plate 6.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

function elevator(site, ground, light) {
  const g=sculpture();
  const {e,n,w,d,h,annex}=site;
  const half=w/2, end=d/2, start=4-end, span=end-start, mid=(start+end)/2;
  const brick=annex?'#996249':'#b27853', header='#ca9269', masonry='#846e56';
  const steel='#464644', sheet='#807d73', lip='#a69f8b', dark='#392f29', glass='#2b393c';
  const box=(x,y,z,a,b,c,tint)=>g.box([x,y,z],[a,b,c],tint);
  const yaw=-site.bearing_deg*Math.PI/180, cos=Math.cos(yaw), sin=Math.sin(yaw);
  const base=ground(e,n);
  const level=(x,z)=>ground(e+x*cos+z*sin,n+x*sin-z*cos)-base;

  // Foundations descend through the eight-metre bank transition. The
  // rail doors and headhouse remain level across each whole building.
  const bottom=Math.min(...site.pts.map(([x,y])=>ground(x,y)-base))-.42;
  function foundation(x,z,a,c) {
    box(x,(bottom+.74)/2,z,a,.74-bottom,c,masonry);
  }
  foundation(0,mid,w,span);
  foundation(0,start-2,12,4);
  const gallery=annex?14.7:15.5;
  const low=annex?12.7:9.6, middle=annex?29.7:30.5, eave=41.6;
  box(0,(middle+.7)/2,mid,w-7.2,middle-.7,span,brick);
  box(0,(middle+.7)/2,start-2,12,middle-.7,4,brick);
  box(0,middle,start-2,12.38,.32,4.41,sheet);
  box(0,(middle+eave)/2,mid,gallery,eave-middle,span,header);

  function roof(x1,y1,x2,y2,z0,z1) {
    g.quad([x1,y1,z0],[x1,y1,z1],[x2,y2,z1],[x2,y2,z0],sheet);
    for(const z of [z0,z1])g.tri([x1,y1,z],[x2,y2,z],[x2,y1,z],brick);
    if(!light) {
      const ribs=Math.ceil((z1-z0)/3);
      for(let i=0;i<=ribs;i++) {
        const z=z0+(z1-z0)*i/ribs;
        g.rod([x1,y1+.03,z],[x2,y2+.03,z],.046,.046,lip,4,false);
      }
    }
  }
  for (const side of [-1,1]) {
    const x=side*half, core=side*(half-3.6), wall=side*gallery/2;
    box(x-side*1.8,(low+.7)/2,mid,3.6,low-.7,span,brick);
    roof(x,low,core,low+3,start,end);
    roof(core,middle,wall,middle+2.4,start,end);
    roof(wall,eave,0,h,start,end);
    box(x,low-.1,mid,.23,.31,span+.3,lip);
    box(core,middle-.35,mid,.28,.64,span+.28,header);
    box(wall,eave-.17,mid,.34,.36,span+.45,steel);
    const count=annex?22:15, step=span/count;
    for(let j=0;j<count;j++) {
      const z=start+(j+.5)*step;
      for(const y of [34.6,38.63]) {
        box(wall,y,z,.19,2.3,1.44,steel);
        box(wall+.1*side,y,z,.046,1.95,1.17,glass);
        if (!light) box(wall+.16*side,y,z,.064,.1,1.13,lip);
      }
      if(!light) {
        box(core,low+8.6,z,.13,10.8,.078,header);
        for(const y of [low+4,low+8,low+12])box(core+.09*side,y,z,.11,.25,.22,steel);
      }
      if (j%2!==0 || (side>0 && annex && z>10-end-1.8)) continue;
      // Hooded loading apertures below inclined pipes on the slip side.
      box(x,2.8,z,.13,4.71,3.18,dark);
      box(x+.084*side,2.79,z,.073,4.49,2.92,'#69513c');
      box(x+.13*side,4.98,z,.27,.22,3.52,steel);
      if (side===-1) {
        g.rod([core,low+8,z],[x-2.2,low-.8,z],.41,.33,steel,8);
        g.rod([core,low+10,z],[x-2.05,low-.48,z],.045,.045,lip,5);
      }
    }
  }
  // Plate 6 shows twin sidings west of A's centre and one east on B.
  const sidings=annex?[8.5]:[-7.7,-2.4];
  // Small lights on the terminal walls and paired rail doors at the south.
  for(const [z,side] of [[start,-1],[end,1]]) {
    for(let i=-1;i<=1;i++) for(const y of [34.6,38.63]) {
      box(i*3.92,y,z,1.33,2.19,.21,steel);
      box(i*3.92,y,z+.13*side,1.13,1.93,.058,glass);
    }
    for(const dx of (side<0?[-8,0,8]:sidings)) {
      const door=z+(side<0 && !dx?-4:0);
      box(dx,3.19,door,4.8,5.83,.22,dark);
      for(const s of [-1,1]) box(dx+s*1.08,3.22,door+.13*side,2.09,5.47,.1,'#715745');
      box(dx,6.24,door+.27*side,5.01,.21,.94,steel);
    }
    for(let i=-2;i<=2;i++) for(const y of [17,21,25]) {
      box(i*2,y,z+(side<0?-4:0),1.07,1.85,.18,glass);
    }
  }
  if(annex) {
    const x=half+annex/2, bay=(d-10)/3;
    for(let i=0;i<3;i++) {
      const z=end-(i+.5)*bay;
      foundation(x,z,annex,bay);
      box(x,8.53,z,annex,15.64,bay-.01,'#977454');
      roof(x+annex/2,16.35,x-annex/2,18.5,z-bay/2+.015,z+bay/2-.015);
      box(half,17.39,z,.1,2.18,bay-.01,steel);
      const lines=light?4:13;
      for(let j=0;j<lines;j++) {
        box(x+annex/2,8.59,z+bay*((j+.5)/lines-.5),.22,15.67,.135,'#6a523e');
      }
      for(const y of [1.6,8.1,15.56]) box(x+annex/2,y,z,.29,.23,bay,steel);
    }
  }
  // Short sections of the sidings actually drawn into the south doors.
  for(const dx of sidings) for(let j=0;j<45;j++) {
    const z=end+j+.5;
    box(dx,level(dx,z)+.035,z,2.48,.138,.235,'#604d3c');
    for(const x of [dx-.718,dx+.718]) {
      g.rod([x,level(dx,z-.5)+.142,z-.5],[x,level(dx,z+.5)+.142,z+.5],.073,.073,steel,5,false);
    }
  }
  return g.geometry();
}

export function createCentralElevators(sites,ground,confidence,detail) {
  const pieces=[], footprints=[];
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,side:THREE.DoubleSide});
  confidence?.patch(material);
  for(const site of sites) {
    const piece=new THREE.Mesh(elevator(site,ground,detail==='light'),material);
    piece.name='context:fair:'+site.id;
    piece.position.set(site.e,ground(site.e,site.n),-site.n);
    piece.rotation.y=-site.bearing_deg*Math.PI/180;
    piece.castShadow=piece.receiveShadow=true;
    pieces.push({piece,pick:()=>site});
    footprints.push({id:site.id,pts:site.pts,top:piece.position.y+site.h});
  }
  return {pieces,footprints,buildings:sites.length,decks:[]};
}
