// SPDX-License-Identifier: GPL-3.0-or-later
// Granite base and Bedford stone above, on the three registered solids.
// See docs/RESEARCH/worlds-fairs/1893/downtown/AUDITORIUM.md.
import * as THREE from 'three';

const stone='#e2d3bb',sand='#c9b89e',brown='#68463a',glass='#70868b';
const iron='#333536',black='#252831',sides=[-1,1],pi=Math.PI;

function storefrontAtlas() {
  const size=512,data=new Uint8Array(size*size*4);
  function rect(x,y,w,h,r,g=r,b=r) {
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++) {
      const at=4*(j*size+(i+size)%size);
      data[at]=r; data[at+1]=g; data[at+2]=b; data[at+3]=255;
    }
  }
  let noise=737;
  function texture(y,height,w,h,spread,base) {
    for(let j=0;j<height;j+=h)for(let i=0;i<size;i+=w) {
      noise=noise*16807%2147483647;
      const n=base-noise%spread;
      rect(i+(j/h%2)*w/2,y+j,w,h,n-36);
      rect(i+(j/h%2)*w/2+1,y+j+1,w-1,h-1,n);
    }
  }
  texture(0,128,32,8,12,253);
  texture(256,128,64,16,21,242);
  for(let i=0;i<4;i++) {
    const x=128*i,a=i%2?9:0;
    // Tall double-hung sash. One lowered shade. Pale reflections at the head.
    rect(x+22,11,84,105,176);
    rect(x+26,14,76,96,85,77,78);
    rect(x+30,18,68,88,48+a,68+a,84+a);
    rect(x+30,64,68,42,65+a,84+a,103+a);
    rect(x+30,99,68,7,43,54,68);
    if(i===1||i===3)rect(x+30,93-i*6,68,13+i*6,200,194,173);
    rect(x+62,18,4,88,195);
    rect(x+27,59,74,5,214);
    rect(x+16,6,96,7,255);
    rect(x+18,112,92,7,243);
  }
  rect(0,496,16,16,255);
  const map=new THREE.DataTexture(data,size,size);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

function batch() {
  const positions=[],colors=[],uv=[],palette=new Map();
  const white=[.014,.984];
  function vertex(a,c,t=white) {
    positions.push(a[0],a[1],-a[2]);
    if(!palette.has(c))palette.set(c,new THREE.Color(c));
    const {r,g,b}=palette.get(c);
    colors.push(r,g,b);
    uv.push(...t);
  }
  function face(c,a,b,d,e,band=-1,count=1,seed=0) {
    if(band<0) {
      vertex(a,c);vertex(b,c);vertex(d,c);
      if(e) { vertex(a,c);vertex(d,c);vertex(e,c); }
      return;
    }
    const l=seed%4*.25,r=l+count*.25,y=band*.25+.006,h=y+.238;
    vertex(a,c,[l,y]);vertex(b,c,[r,y]);vertex(d,c,[r,h]);
    vertex(a,c,[l,y]);vertex(d,c,[r,h]);vertex(e,c,[l,h]);
  }
  function finish(name,material,castShadow) {
    if(!positions.length)return;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setAttribute('_confidence',new THREE.BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh=new THREE.Mesh(geo,material);
    mesh.name='context:fair:downtown:'+name;
    mesh.receiveShadow=true;
    mesh.castShadow=castShadow;
    positions.length=colors.length=uv.length=0;
    return mesh;
  }
  return {face,finish};
}

// The plan runs counterclockwise in east/north. Positive out is toward
// the sidewalk. Heights are absolute above the building's local grade.
function wall(g,a,b,grade) {
  const w=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const u=(b[0]-a[0])/w,v=(b[1]-a[1])/w;
  const xy=(x,out=0)=>[a[0]+u*x+v*out,a[1]+v*x-u*out];
  const p=(x,y,out=0)=>{
    const [e,n]=xy(x,out);
    return [e,grade+y,n];
  };
  function panel(l,r,y,h,o,c,band=-1,count=1,seed=0) {
    g.face(c,p(l,y,o),p(r,y,o),p(r,h,o),p(l,h,o),band,count,seed);
  }
  function ledge(l,r,y,h,o,c,back=0) {
    panel(l,r,y,h,o,c);
    g.face(c,p(l,h,o),p(r,h,o),p(r,h,back),p(l,h,back));
    g.face(c,p(l,y,back),p(r,y,back),p(r,y,o),p(l,y,o));
    g.face(c,p(l,y,back),p(l,y,o),p(l,h,o),p(l,h,back));
    g.face(c,p(r,y,o),p(r,y,back),p(r,h,back),p(r,h,o));
  }
  function arch(x,y,r,o,c,thick=.24,rise=r) {
    const n=r>3?14:8;
    const pt=(j,extra)=>p(x+(r+extra)*Math.cos(j*pi/n),y+(rise+extra)*Math.sin(j*pi/n),o);
    for(let j=0;j<n;j++) {
      g.face(glass,p(x,y,o-.11),pt(j,0),pt(j+1,0));
      g.face(j%2?c:sand,pt(j,0),pt(j,thick),pt(j+1,thick),pt(j+1,0));
    }
  }
  return {w,p,panel,ledge,arch};
}

export function auditorium(spec,ground,corners,confidence,detail) {
  const map=storefrontAtlas();
  const material=new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.91,side:THREE.DoubleSide});
  confidence?.patch(material);
  material.addEventListener('dispose',()=>map.dispose());
  const light=detail==='light';
  const g=batch();
  const [main,wing,tower]=spec.masses.map(m=>{
    const pts=corners(m.e,m.n,m.w,m.d,m.bearing_deg);
    return {pts,y:Math.min(...pts.map(p=>ground(...p)))-.04,h:m.height_m};
  });
  const base='#827e78',rock='#aaa397',ashlar='#d1c6b1';
  const [a,b,c]=main.pts,[d,e,,f]=wing.pts;
  // Looking west from the lake. Nine great arches, doubled above,
  // then groups of three narrow lights just below the cornice.
  function front(p,q,n,entry,hotel) {
    const w=wall(g,p,q,main.y),dx=w.w/n;
    const r=dx*.373;
    w.panel(0,w.w,0,9.8,.04,base,2,n*2);
    w.panel(0,w.w,9.8,13.7,.04,rock,2,n*2);
    w.panel(0,w.w,13.7,main.h,.04,ashlar,2,n*2);
    for(const y of [5.24,9.54,13.42,38.27,42.76]) {
      w.ledge(0,w.w,y,y+.27,.32,y<10?rock:stone);
    }
    w.ledge(-.46,w.w+.46,43.24,main.h,.79,ashlar);
    for(let j=0;j<n;j++) {
      const x=(j+.5)*dx,l=x-r,h=x+r,gate=Math.abs(j-entry)<2;
      if(gate) {
        // Low portals on Congress, loggia over the Michigan hotel entry.
        const half=r+.19;
        w.panel(x-half,x+half,0,2.42,.12,black);
        w.panel(x-r*.8,x+r*.8,.11,2.42,.17,brown);
        for(const k of sides) {
          const z=x+k*r*.39;
          w.panel(z-r*.32,z+r*.32,.51,2.27,.2,glass);
        }
        w.arch(x,2.4,half,.32,rock,.42);
        if(!light)for(let m=1;m<10;m++) {
          const pt=t=>w.p(x+half*Math.cos(pi*t),2.4+half*Math.sin(pi*t),.36);
          g.face(iron,w.p(x,2.4,.36),pt(m*.1-.009),pt(m*.1+.009));
        }
      } else w.panel(l,h,.28,5.18,.12,sand,0,2,j);
      if(gate&&hotel) {
        w.panel(x-dx*.5,x+dx*.5,5.51,9.53,.15,black);
        for(const z of [x-dx*.5,x])w.ledge(z-.22,z+.22,5.51,9.53,.42,rock);
        if(j===entry+1)w.ledge(x+dx*.5-.22,x+dx*.5+.22,5.51,9.53,.42,rock);
      } else w.panel(l,h,5.56,9.5,.13,rock,0,2,j);
      w.panel(l,h,9.91,13.32,.13,ashlar,0,2,j+1);
      for(let i=0;i<3;i++)w.panel(l,h,13.81+i*4,17.81+i*4,.11,ashlar,0,2,j+i);
      w.arch(x,25.81,r,.27,stone,.37);
      w.panel(x-.11,x+.11,25.8,25.81+r,.3,rock);
      for(const z of [l,h])w.ledge(z-.13,z+.13,13.7,25.81,.27,ashlar);
      for(let i=0;i<2;i++)w.panel(l,h,29.35+i*3.79,33.14+i*3.79,.11,ashlar,0,2,j+i);
      for(const k of sides)w.arch(x+k*r*.5,36.93,r*.375,.24,ashlar,.18);
      w.panel(l,h,38.64,42.76,.13,stone,0,3,j);
      if(!light)for(const k of [-1,0,1])
        w.ledge(x+k*dx/3-.14,x+k*dx/3+.14,42.49,43.26,.64,stone);
    }
  }
  front(a,b,8,3,false); // Wabash gallery doors
  front(b,c,18,11,false); // Congress, under the tower
  front(c,f,9,4,true); // Michigan
  for(const [p,q] of [[f,d],[d,e],[e,a]]) {
    const w=wall(g,p,q,main.y);
    for(let i=0;i<10;i++)w.panel(0,w.w,i*4.4,(i+1)*4.4,.05,i<3?rock:ashlar,0,Math.round(w.w/3),i);
    w.ledge(0,w.w,43.24,main.h,.37,stone);
  }
  for(const [i,p] of tower.pts.entries()) {
    const w=wall(g,p,tower.pts[(i+1)%4],tower.y);
    w.panel(0,w.w,main.h-.12,tower.h,.05,ashlar,2,8);
    const span=(w.w-3)/3;
    for(let j=0;j<3;j++) {
      const x=1.5+span*(j+.5),r=span*.384;
      for(let k=0;k<3;k++)w.panel(x-r,x+r,44.81+k*4.37,49.18+k*4.37,.12,ashlar,0,2,j+k);
      w.arch(x,57.92,r,.26,stone,.34);
      w.panel(x-.1,x+.1,57.91,57.92+r,.3,rock);
      for(let k=0;k<2;k++)w.panel(x-r,x+r,60.6+k*4.91,65.51+k*4.91,.12,ashlar,0,2,j+k);
    }
    w.panel(1.75,w.w-1.75,71.6,76.8,.16,sand,0,4);
    w.panel(2,w.w-2,78.15,80.49,.16,stone,0,7);
    for(const y of [60.11,70.7,77.06])w.ledge(0,w.w,y,y+.46,.42,stone);
    w.ledge(-.27,w.w+.27,81.27,tower.h,.64,ashlar);
  }
  return g.finish('auditorium',material,!light);
}
