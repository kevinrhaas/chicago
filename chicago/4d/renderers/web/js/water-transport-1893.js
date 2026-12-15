// SPDX-License-Identifier: GPL-3.0-or-later
// Flinn, pp. 20, 81, 123 and 169. The guide's east-facing landings use
// the same hulls and waterline as the boats beside the Marine Café.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';
import { drawBoats, waterGlints } from './marine-landing-1893.js';

const wood=0x976e46, oak=0x654933, stone=0xe3d6b9, cream=0xfff3d5, green=0x38514a;

function boardingPlace(g,site,level,out,light) {
  const {id,n,landing}=site;
  const a=landing.head_e,b=landing.slope_e,c=site.e-5.2,d=site.e-2.2;
  const high=level+landing.terrace_m, low=level+.72;
  const point=(x,y,z)=>[x,y,z-n];
  const box=(x,y,z,w,h,t,tint)=>g.box(point(x,y,z),[w,h,t],tint);
  const rect=(x,u,z,v)=>[[x,n-v],[u,n-v],[u,n-z],[x,n-z]];
  function floor(name,start,end,w,y,depth,color,heightAt) {
    const left=heightAt?.(start)??y,right=heightAt?.(end)??y;
    out.decks.push({id:id+':'+name,pts:rect(start,end,-w,w),y,heightAt});
    const top=[point(start,left,w),point(end,right,w),point(end,right,-w),point(start,left,-w)];
    const bottom=top.map(([x,h,z])=>[x,h-depth,z]);
    g.quad(...top,color);
    g.quad(...bottom.slice().reverse(),color===wood?oak:stone);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      g.quad(bottom[i],bottom[j],top[j],top[i],color===wood?oak:stone);
    }
  }
  function rail(name,x,u,z,y) {
    out.footprints.push({id:id+':'+name+':'+z,pts:rect(x,u,z-.08,z+.08),top:y});
  }
  const end=landing.steps?b-3:a;
  if(landing.steps) {
    // Keep the existing pair of quay lamps and flower tub clear of the
    // short climb from the east entrance to the six-foot terrace.
    floor('threshold',a,a+.5,1.27,high-.15,.38,stone);
    floor('approach',a+.5,end,1.27,high,.83,stone);
  }
  floor('terrace',end,b,5.4,high,1.76,stone);
  for(const side of [-1,1]) {
    const z=side*5.19;
    box((end+b)/2,high+.32,z,b-end,.64,.28,stone);
    box((end+b)/2,high+.71,z,b-end+.11,.14,.42,cream);
    rail('parapet',end,b,z,high+.78);
    for(const x of [end+.28,b-.28]) {
      box(x,high+.52,z,.54,1.04,.54,stone);
      g.oval(point(x,high+1.21,z),[.23,.23,.23],cream);
    }
  }
  // Painted tariff board above the path. Text follows the round trip
  // fare, while the typography and structure are reconstructed.
  const x=b-1.28;
  for(const sign of [-1,1]) {
    box(x,high+1.63,sign*2.13,.18,3.26,.18,green);
    rail('sign',x-.11,x+.11,sign*2.13,high+3.26);
  }
  box(x,high+2.79,0,.18,.76,4.53,green);
  box(x,high+3.24,0,.37,.14,4.78,cream);
  const face=(color,...pts)=>g.quad(...pts.map(([u,y,z])=>point(x-.103-z,y,u)),color);
  lettering(face,'ELECTRIC BOATS',0,high+2.83,0,3.67,.254,cream,'roman');
  lettering(face,'ROUND TRIP 50¢',0,high+2.52,0,2.23,.18,cream);

  const slope=u=>high+(low-high)*(u-b)/(c-b);
  const count=landing.steps?7:1;
  if(landing.steps) {
    const start=c-4.2;
    floor('head',b,start,3.18,high,.51,stone);
    for(let i=0;i<count;i++)
      floor('stair'+i,start+i*.6,start+(i+1)*.6,3.18,high+(low-high)*i/count,.51,stone);
  } else {
    floor('ramp',b,c,2,low,.32,wood,slope);
    if(!light)for(let i=1;i<36;i++) {
      const x=b+(c-b)*i/36;
      box(x,slope(x),0,.018,.005,3.94,oak);
    }
  }
  for(const sign of [-1,1]) {
    const z=sign*(landing.steps?3.08:1.9);
    rail('rail',b,c,z,high+.95);
    const rise=u=>landing.steps?high+(low-high)*Math.max(0,1-(c-u)/4.2):slope(u);
    for(let j=0;j<=8;j++) {
      const u=b+(c-b)*j/8,h=rise(u)+.93;
      box(u,(h-2)/2,z,.16,h+2,.16,oak);
    }
    // Longitudinal stringers and pile caps support the gangway and stair.
    for(let j=0;j<=4;j++) {
      const x=b+(c-b)*j/4;
      if(sign===1)box(x,rise(x)-.34,0,.21,.22,2*Math.abs(z)+.22,oak);
      if(!light&&j<4) {
        const u=x+(c-b)/4;
        g.rod(point(x,rise(x)-.41,z),point(u,level-.29,z),.08,.08,oak,5);
      }
    }
    const stops=landing.steps?[b,c-4.2,c]:[b,c];
    for(let j=1;j<stops.length;j++) {
      const beam=t=>point(t,rise(t)-.36,z*.72);
      g.rod(beam(stops[j-1]),beam(stops[j]),.145,.145,oak,6);
      const at=t=>point(t,rise(t)+.9,z);
      g.rod(at(stops[j-1]),at(stops[j]),.068,.068,green,7);
    }
  }
  floor('float',c,d,9,low,.43,wood);
  // The enclosed timber floats extend below the static waterline.
  for(const offset of [-.74,.74])
    box((c+d)/2+offset,level-.025,0,1.12,.72,17.8,oak);
  if(!light)for(let j=1;j<12;j++)box(c+j*.25,low,0,.014,.004,18,oak);
  for(const sign of [-1,1]) {
    for(const u of [c+.18,d-.18]) {
      for(const z of [7,8.73])box(u,(low-1.46)/2,sign*z,.19,low+2.54,.19,oak);
      g.rod(point(u,low+.54,sign*7),point(u,low+.61,sign*7),.14,.14,cream,10);
    }
    rail('end',c,d,sign*8.8,low+.86);
    box((c+d)/2,low+.52,sign*8.73,d-c,.14,.14,oak);
  }
}

export function inlandBoats(sites,level,detail,confidence) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82});
  confidence?.patch(material);
  const light=detail==='light';
  const out={pieces:[],footprints:[],decks:[]};
  for(const site of sites) {
    const g=sculpture(), angle=site.heading*Math.PI/180;
    const c=Math.cos(angle),s=Math.sin(angle);
    const at=(x,z)=>[site.e+c*x-s*z,site.n-s*x-c*z];
    const world=([x,y,z])=>{
      const [e,n]=at(x,z);
      return [e,y,-n];
    };
    const box=(x,z,w,d,b,t,color)=>g.box(world([x,(b+t)/2,z]),[w,t-b,d],color,-angle);
    // Reversing the local north axis also reverses face winding.
    const face=(color,...pts)=>g.quad(...pts.reverse().map(world),color);
    const boat={x:0,z:0,length:site.length_m,width:site.width_m,launch:site.kind==='launch',wake:!site.landing};
    if(site.landing) {
      boardingPlace(g,site,level,out,light);
      boat.moor={side:-1,x:-2.38,z:0,span:7,y:1.05};
    }
    drawBoats({face,box,light,water:level},[boat]);
    const mesh=new THREE.Mesh(g.geometry(),material);
    mesh.name='context:fair:boat:'+site.id;
    mesh.castShadow=mesh.receiveShadow=true;
    const glints=waterGlints(at,[boat],level,light);
    glints.mesh.name=mesh.name+':ripples';
    out.pieces.push({mesh,site,glints});
  }
  return out;
}
