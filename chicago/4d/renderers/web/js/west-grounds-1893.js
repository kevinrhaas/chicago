// SPDX-License-Identifier: GPL-3.0-or-later
// Two off-site groups, each fitted to the 1893 Raymond & Whitcomb street
// grid. See WEST-GROUNDS.md for dated evidence and registration limits.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

const stone='#a99d87', trim='#dfd4bb', slate='#625e55', recess='#443e39', glass='#33444a';
const wood='#815a39', fascia='#b89664', felt='#6c6354', canvas='#e3d3b5';
const foot=.3048;

// The first campus frontage runs south from 58th, facing east. +Z is south.
// Lengths in feet, with the dormitory total split in proportion to capacity.
const range=[
  ['cobb_lecture','Cobb Lecture Hall',160,80,4,5],
  ['graduate','Graduate Hall',67.5,60,4,4],
  ['middle_divinity','Middle Divinity Hall',135,60,5,3],
  ['south_divinity','South Divinity Hall',67.5,60,4,4],
];

function campus(g,walk,length,width,levels,bays,cobb,light) {
  const a=width/2, b=length/2, tall=cobb||levels===5;
  const h=cobb?18.6:levels===5?17.5:13.4, peak=h+(cobb?7.8:5.7);
  const box=(x,y,z,w,d,l,c)=>g.box([x,y,z],[w,d,l],c);
  box(0,h/2,0,width,h,length,stone);
  box(0,.48,0,width+.39,1.27,length,slate);
  for(const y of [1.19,h-.28]) box(0,y,0,width+.43,.3,length,trim);
  for(const s of [-1,1]) {
    const x=s*a;
    g.quad([x,h,-b],[0,peak,-b],[0,peak,b],[x,h,b],slate);
    g.tri([-a,h,s*b],[a,h,s*b],[0,peak,s*b],stone);
    if(!light) for(let i=-1;i<=1;i++) {
      for(let j=0;j<levels;j++) box(i*2.15,(j+.56)*h/levels,s*b,1.18,1.84,.13,glass);
    }
  }
  const pitch=length/bays;
  function pair(x,z,y,s) {
    box(x,y,z,.14,2.18,2.43,recess);
    box(x+s*.08,y,z,.1,1.9,2.17,glass);
    box(x+s*.16,y,z,.11,2.16,.12,trim);
    if(!light) {
      box(x+s*.16,y+.35,z,.1,.1,2.24,trim);
      box(x+s*.17,y-1.14,z,.31,.17,2.64,trim);
    }
  }
  for(let i=0;i<bays;i++) {
    const z=-b+(i+.5)*pitch, central=tall&&i===Math.floor(bays/2);
    const half=pitch*.45, face=a+(central?1.76:.69);
    const cap=h+(central?1.3:0), tip=cap+half*1.05;
    const n=central?3:tall?2:1;
    box((face+a)/2,cap/2,z,face-a,cap,2*half,stone);
    g.tri([face,cap,z-half],[face,tip,z],[face,cap,z+half],stone);
    for(const s of [-1,1]) {
      const edge=z+s*half;
      g.quad([face,cap,edge],[face,tip,z],[0,tip,z],[0,cap,edge],slate);
      if(central)box((face+a)/2,h+.65,edge,face-a,1.3,.17,stone);
      g.rod([face+.07,cap,edge],[face+.07,tip,z],.15,.15,trim,5);
      box(face,cap/2,edge,.35,cap,.31,trim);
    }
    box(face,cap-.25,z,.4,.29,half*2,trim);
    if(cobb) {
      // Paired stone pinnacles and the tall tracery window in the
      // projection shown in the plate opposite Goodspeed p. 222.
      const r=central?.77:.41;
      for(const s of [-1,1]) {
        const edge=z+s*(half-.11), x=face-.17;
        const mast=(a,b,r0,r1,c)=>g.rod([x,a,edge],[x,b,edge],r0,r1,c,8);
        mast(cap-4,cap+1.54,r,r,stone);
        mast(cap-.35,cap-.11,r+.12,r+.12,trim);
        for(let j=0;j<3;j++)box(x+r,cap+.62,edge+(j-1)*r*.55,.1,1.22,r*.29,recess);
        mast(cap+1.52,cap+1.73,r+.09,r+.09,trim);
        mast(cap+1.73,cap+(central?4.7:3.45),r+.06,.04,trim);
      }
      if(central) {
        const x=face+.18, y=cap-4.65;
        box(face+.1,y-2.56,z,.16,5.12,4.32,glass);
        g.tri([x,y,z-2.16],[x,y+3.23,z],[x,y,z+2.16],glass);
        box(x,y-5.26,z,.48,.32,5.1,trim);
        for(const s of [-1,1]) {
          const edge=z+s*2.16;
          box(x,y-2.56,edge,.21,5.12,.26,trim);
          g.rod([x,y,edge],[x,y+3.23,z],.17,.17,trim,6);
        }
        for(let j=-2;j<=2;j++) {
          const rise=3.23-Math.abs(j)*1.07;
          box(x,y+(rise-5.12)/2,z+j*.72,.13,rise+5.12,.11,trim);
        }
      }
    }
    if(tall) {
      box(face+.12,tip+.34,z,.16,.95,.17,trim);
      box(face+.12,tip+.55,z,.19,.19,.65,trim);
    }
    for(let j=0;j<levels;j++) {
      const y=(j+.56)*h/levels;
      pair(-a,z,y,-1);
      if(cobb&&central&&j>=2)continue;
      for(let k=0;k<n;k++) {
        const dz=(k-(n-1)/2)*2.88;
        if(central && j===0 && k===1) {
          for(const s of [-1,1]) {
            box(face+.16,1.62,z+s*1.35,.42,3.25,.26,trim);
            g.rod([face+.15,3.24,z+s*1.35],[face+.15,4.21,z],.16,.16,trim,6);
          }
          box(face,1.62,z,.21,3.24,2.53,recess);
          for(const s of [-1,1])box(face+.11,1.37,z+s*.55,.11,2.74,1.04,wood);
          g.tri([face+.09,3.24,z-1.25],[face+.09,4.06,z],[face+.09,3.24,z+1.25],glass);
        } else pair(face,z+dz,y,1);
      }
    }
    for(let j=tall?-1:0;j<=(tall?1:0);j++)
      box(face,cap+half*.35,z+j*.95,.16,Math.min(half*.5,1.9),.78,glass);
    if(central) {
      // One eastward board walk for each main entrance.
      const length=14-1.14;
      const count=light?1:42;
      for(let j=0;j<count;j++) {
        const a=face+j*length/count, b=a+length/count;
        walk.quad([a,.05,z-1.14],[a,.05,z+1.14],[b,.05,z+1.14],[b,.05,z-1.14],j%2?fascia:'#b08d5e');
      }
    }
    if(central) for(const s of [-1,1]) {
      box(0,peak-1,z+s*half,1.29,6,.88,stone);
      box(0,peak+2,z+s*half,1.55,.36,1.09,trim);
    }
  }
}

// Horse-shoe plan opens to the north. Each pair gives the inner and
// outer ends of a radial bent, shared by adjoining bays of timber seating.
function grounds(g,earth,light,block) {
  const edge=[], radius=82, depth=17;
  function bent(x,z,dx,dz) {
    edge.push((r,y)=>[x+r*dx,y,z+r*dz]);
  }
  for(let i=10;i>0;i--) bent(-radius,-9*i,-1,0);
  for(let i=0;i<=30;i++) {
    const t=i*Math.PI/30, x=-Math.cos(t), z=Math.sin(t);
    bent(radius*x,radius*z,x,z);
  }
  for(let i=1;i<=10;i++) bent(radius,-9*i,1,0);
  const beam=(p,q,r=.14)=>g.rod(p,q,r,r,wood,4,false);
  for(const [i,a] of edge.entries()) {
    for(const r of [0,depth])beam(a(r,-.23),a(r,r?11:8.5),.21);
    beam(a(0,8.5),a(depth,11));
    if(!light)beam(a(0,6),a(4,9));
    if(!i)continue;
    const b=edge[i-1];
    block([a(0),b(0),b(depth),a(depth)],i%5?11.4:14.5);
    g.quad(a(-.6,8.46),b(-.6,8.46),b(depth+.34,11.14),a(depth+.34,11.14),felt);
    g.quad(a(-.6,8.46),a(-.6,7.92),b(-.6,7.92),b(-.6,8.46),fascia);
    g.quad(a(depth,0),a(depth,8.7),b(depth,8.7),b(depth,0),wood);
    beam(a(depth,10.85),b(depth,10.85));
    if(!light) {
      beam(a(depth,.17),b(depth,8.64));
      beam(a(depth,8.64),b(depth,.17));
    }
    beam(a(0,1.1),b(0,1.1),.084);
    const steps=light?9:18;
    for(let j=0;j<steps;j++) {
      const r=j*depth/steps, next=(j+1)*depth/steps;
      const y=.55+6.32*j/steps;
      g.quad(a(r,y),b(r,y),b(next,y),a(next,y),i%6?fascia:wood);
      g.quad(a(r,y),a(r,y-6.32/steps),b(r,y-6.32/steps),b(r,y),wood);
    }
    if(i%5===0) {
      beam(a(depth,11),a(depth,14.42),.064);
      g.tri(a(depth,14.42),a(depth,13.16),a(depth+3.83,13.32),i%10?'#9b4037':canvas);
    }
    if(i===1||i===edge.length-1) {
      const end=i===1?b:a;
      g.quad(end(0,0),end(depth,0),end(depth,6.85),end(0,.55),wood);
    }
  }
  // Arena earth grade and the adjoining canvas camp. Leave the northern
  // approach clear of both tents and collision polygons.
  for(let i=1;i<edge.length;i++)earth.tri([0,.038,0],edge[i-1](0,.038),edge[i](0,.038),'#c6a373');
  earth.tri([0,.038,0],edge.at(-1)(0,.038),edge[0](0,.038),'#c6a373');
  for(const side of [-1,1]) for(let j=0;j<12;j++) {
    const x=side*(111+(j%2)*6), z=-74+j*14;
    const tint=j%3?canvas:'#c8bda3';
    if(j%3) {
      g.rod([x,-.16,z],[x,1.14,z],3.4,3.4,tint,10);
      g.rod([x,1.14,z],[x,5.36,z],3.5,.17,tint,10);
      beam([x,4.85,z],[x,5.96,z],.07);
      g.tri([x-side*3.55,0,z-.88],[x-side*3.55,0,z+.88],[x-side*2.52,2.24,z],recess);
    } else {
      g.box([x,1,z],[7,2.2,10],tint);
      for(const s of [-1,1]) {
        g.quad([x,4.6,z-5],[x,4.6,z+5],[x+s*3.59,2.1,z+5],[x+s*3.59,2.1,z-5],canvas);
        g.tri([x,4.6,z+s*5],[x-3.5,2.1,z+s*5],[x+3.5,2.1,z+s*5],tint);
      }
      g.box([x-side*3.51,1,z],[.05,2,1.8],recess);
    }
    const d=j%3?3.45:5;
    block([[x-3.5,0,z-d],[x+3.5,0,z-d],[x+3.5,0,z+d],[x-3.5,0,z+d]],j%3?6:4.6);
  }
}

export function addWestGrounds(pieces,footprints,ground,material,light) {
  function add(g,owner,x,n) {
    const mesh=new THREE.Mesh(g.geometry(),material);
    mesh.name='context:fair:'+owner.id;
    mesh.position.set(x,ground(x,n),-n);
    mesh.castShadow=!light;
    mesh.receiveShadow=true;
    pieces.push({mesh,owner});
    return mesh;
  }
  // Give the board walks and arena the same depth bias as street ribbons.
  const paving=material.clone();
  paving.onBeforeCompile=material.onBeforeCompile;
  paving.customProgramCacheKey=material.customProgramCacheKey;
  paving.polygonOffset=true;
  paving.polygonOffsetFactor=-1;
  paving.polygonOffsetUnits=-2;
  function pave(g,owner,e,n) {
    const surface=add(g,owner,e,n);
    surface.name+=':grade';
    surface.material=paving;
    surface.castShadow=false;
  }
  let north=-10829;
  for(const [name,label,feet,across,levels,bays] of range) {
    const g=sculpture(), length=feet*foot, width=across*foot;
    const e=3010-width/2, n=north-length/2;
    const walk=sculpture();
    campus(g,walk,length,width,levels,bays,name==='cobb_lecture',light);
    if(name==='cobb_lecture') {
      // Connect the two entrance spurs to the north edge of 59th Street.
      const lane=3025.76-e, end=11009.28+n;
      const count=light?1:Math.ceil((end+1.14)/.45);
      for(let j=0;j<count;j++) {
        const a=-1.14+j*(end+1.14)/count, b=a+(end+1.14)/count;
        walk.quad([lane-1.14,.05,a],[lane-1.14,.05,b],[lane+1.14,.05,b],[lane+1.14,.05,a],j%2?fascia:'#b08d5e');
      }
      // Young trees in the open ground east of the Ellis frontage.
      for(let j=0;j<15;j++) {
        const x=lane+7+1.3*Math.cos(j*3), z=8+j*9.85;
        const y=4.75+1.3*Math.sin(j*2);
        g.rod([x,-.16,z],[x,y,z],.17,.1,wood,6);
        for(let k=0;k<(light?1:3);k++) {
          const c=k===0?'#557643':k===1?'#678349':'#4f673a';
          g.oval([x+(k===0?0:k===1?1.1:-1.1),y+.69-k*.45,z+Math.sin(k)],
            [1.94,2.76,2.02],c,7,4);
        }
      }
    }
    const owner={id:name+'_hall_1893',label:'University of Chicago · '+label,
      source_ids:['goodspeed_university_1916','raymond_whitcomb_jackson_park_1893'],
      confidence:'reconstructed',
      note:'Part of the 430-foot Ellis Avenue range occupied in 1892. The gables follow the 1893 Ferris Wheel view. Setback, internal divisions, heights and stone colours are estimates.'};
    const mesh=add(g,owner,e,n);
    if(levels===5||name==='cobb_lecture')pave(walk,owner,e,n);
    mesh.geometry.computeBoundingBox();
    footprints.push({id:owner.id,pts:[[3010-width,north],[3012,north],[3012,north-length],[3010-width,north-length]],
      top:mesh.position.y+mesh.geometry.boundingBox.max.y});
    north-=length;
  }
  const g=sculpture(), e=4049, n=-11683, y=ground(e,n);
  const owner={id:'wild_west_1893',label:'Buffalo Bill’s Wild West · grandstand and camp',
    source_ids:['tribune_wild_west_1893','raymond_whitcomb_jackson_park_1893'],confidence:'reconstructed',
    note:'An independent show outside the exposition. The May 8 Tribune describes the wooden pavilion. A promotional map places the arena between 62nd and 63rd Streets. Dimensions, roofing and tent arrangement are estimates.'};
  let i=0;
  const earth=sculpture();
  grounds(g,earth,light,(points,h)=>footprints.push({id:owner.id+':'+(++i),
    pts:points.map(([x,,z])=>[e+x,n-z]),top:y+h}));
  add(g,owner,e,n);
  pave(earth,owner,e,n);
  return range.length+1;
}
