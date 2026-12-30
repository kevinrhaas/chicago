// SPDX-License-Identifier: GPL-3.0-or-later
// The Union News sheet labels the crossing VIADUCT. Arnold & Higinbotham,
// Official Views 98, shows the three lower bays, west stalls, white fascia
// and high plank screen. Rand McNally's Handy Guide, p.198, puts visitors
// beneath Woodlawn Avenue between the Turkish Village and Moorish Palace.
import * as THREE from 'three';
import { lettering } from './fair-signs-1893.js';

const west=3371.22, north=-11108.85;
const de=-.02975, dn=Math.sqrt(1-de*de);
const clear=12.45, southEnd=-86.35, northEnd=94.05;
const half=3.96;
const pt=(t,z)=>[west+de*t+dn*z,north+dn*t-de*z];
const along=(e,n)=>(e-west)*de+(n-north)*dn;
const rect=(x,u,z,v)=>[pt(x,z),pt(u,z),pt(u,v),pt(x,v)];
const stone=0xd7cbb3, pale=0xf1e9d6, edge=0xad9c84;
const trim=0xb68b5b, dark=0x4a3a32, black=0x302822;

export function addWoodlawnViaduct(out,ground,confidence,detail) {
  const id='woodlawn_viaduct_1893', full=detail!=='light';
  const base=ground(west,north);
  const y=base+5.88, soffit=base+4.41;
  const surfaces=[[southEnd,ground(...pt(southEnd,0))+.095],[-clear,y],
    [clear,y],[northEnd,ground(...pt(northEnd,0))+.095]];
  const record={id,label:'Woodlawn Avenue viaduct',e:west,n:north,confidence:'reconstructed',
    source_ids:['union_news_jackson_park_1893'],
    note:'Visitors walked under Woodlawn Avenue between the Turkish Village and the Moorish Palace. A view east from the Ferris Wheel shows three openings. Beside them, vendors advertised photographs of the Midway and official catalogues. The street grades and colours are estimates.'};
  out.sites.push(record);
  const positions=[],colors=[],palette=new Map();
  function face(color,a,b,c,d) {
    if (!palette.has(color)) palette.set(color,new THREE.Color(color));
    const {r,g,b:blue}=palette.get(color);
    for (const [t,h,z] of [a,b,c,a,c,d]) {
      const [e,n]=pt(t,z);
      positions.push(e,h,-n);
      colors.push(r,g,blue);
    }
  }
  function slope(x,u,h,k,d,z,v,color) {
    const a=[x,h,z],b=[u,k,z],c=[u,k,v],f=[x,h,v];
    const p=[x,h+d,z],q=[u,k+d,z],r=[u,k+d,v],s=[x,h+d,v];
    face(color,a,b,c,f);
    face(color,p,s,r,q);
    face(color,a,p,q,b);
    face(color,c,r,s,f);
    face(color,a,f,s,p);
    face(color,b,q,r,c);
  }
  const box=(x,u,h,k,z,v,color)=>slope(x,u,h,h,k-h,z,v,color);
  let serial=0;
  function obstacle(x,u,z,v,top,guardDeck) {
    const fp={id:id+':'+(++serial),pts:rect(x,u,z,v),top};
    if (guardDeck) fp.guardDeck=guardDeck;
    out.footprints.push(fp);
    return fp;
  }

  for (let j=1;j<surfaces.length;j++) {
    const [x,h]=surfaces[j-1], [u,k]=surfaces[j];
    const level=t=>h+(k-h)*(t-x)/(u-x);
    const center=j===2;
    const deck={id:id+':road:'+j,pts:rect(x,u,-half,half),y:h,noFall:true,kind:'bridge'};
    // Only the centre can clear a walker. Closed retaining walls on the
    // ramps keep a ground-level visitor out of the embankments.
    // The crowd follows the three east-west bays. Only the visitor can
    // arrive on the upper road from its ramps and keep that level.
    if (center) { deck.allowUnder=true; deck.figuresBelow=true; }
    else deck.heightAt=(e,n)=>level(along(e,n));
    out.decks.push(deck);
    out.streets.push({a:pt(x,0),b:pt(u,0),width_m:2*half,name:'Woodlawn Avenue'});
    slope(x,u,h-.21,k-.21,.21,-half,half,0x968069);
    if (center) box(x,u,soffit,y-.21,-half,half,0x988d7d);
    else {
      for (const side of [-1,1]) {
        const z=side*(half-.09);
        face(stone,[x,base-.21,z],[u,base-.21,z],[u,k-.17,z],[x,h-.17,z]);
      }
      const stop=j===1 ? u : x;
      box(stop-.049,stop+.049,base-.21,y-.18,-half+.09,half-.09,stone);
    }
    // Dark joints in the roadway and shallow tracks of worn boards.
    const joints=Math.ceil((u-x)/(full?.37:.86));
    for (let i=0;i<joints;i++) {
      const a=x+(u-x)*i/joints,b=x+(u-x)*(i+1)/joints;
      const z=half-.19;
      face(i%3===1 ? 0xb99f7d : 0xb29575,[a,level(a)+.005,-z],[b-.012,level(b-.012)+.005,-z],
        [b-.012,level(b-.012)+.005,z],[a,level(a)+.005,z]);
    }
    for (const side of [-1,1]) {
      const z=side*(half-.095);
      const guard=center ? deck : undefined;
      const rail=obstacle(x,u,z-.097,z+.097,Math.max(h,k)+1.72,guard);
      // T-4812: leave sight of the opening beside the solid ramp walls.
      // The three bays below the central deck stay open at full width.
      if (!center) rail.standoff=2;
      slope(x,u,h-.01,k-.01,1.72,z-.068,z+.068,dark);
      slope(x,u,h+1.71,k+1.71,.067,z-.121,z+.121,edge);
      const count=Math.ceil((u-x)/(full?.224:.63));
      for (let i=0;i<count;i++) {
        const a=x+(u-x)*i/count, b=x+(u-x)*(i+1)/count-.012;
        const shade=[0x715342,0x795d49,0x735945,0x816451,0x775743][i%5];
        slope(a,b,level(a),level(b),1.72,z-.081,z+.081,shade);
      }
      for (let j=0;j<2;j++) {
        const p=side*(half-.2);
        slope(x,u,h+.4+j*.86,k+.4+j*.86,.105,p-.049,p+.049,dark);
      }
      const v=side*half;
      slope(x,u,h-.34,k-.34,.35,v-.13,v+.13,pale);
      slope(x,u,h-.85,k-.85,.48,v-.092,v+.092,stone);
      slope(x,u,h-1.4,k-1.4,.51,v-.047,v+.047,pale);
    }
  }

  // Open the main avenue through three portals. The long lintels rest
  // on posts on both faces, with a free passage across the middle.
  for (const t of [-clear,-4.16,4.16,clear]) for (const side of [-1,1]) {
    const z=side*(half-.085);
    obstacle(t-.19,t+.19,z-.233,z+.233,y);
    box(t-.117,t+.117,base-.09,y-.19,z-.16,z+.16,pale);
    box(t-.182,t+.182,base-.11,base+.387,z-.206,z+.206,edge);
    box(t-.194,t+.194,soffit-.219,soffit+.086,z-.198,z+.198,stone);
  }
  for (const t of [-4.16,4.16]) box(t-.139,t+.139,soffit-.118,soffit,-half,half,edge);

  // Plate 98. The left booth reads OFFICIAL / MIDWAY PLAISANCE /
  // PHOTOGRAPHS. The tiny connecting words on the right are unclear.
  for (const s of [-1,1]) {
    const t=s*(clear+3.11), z=-half-.18;
    const caption=(text,y,w,h,style='sans')=>lettering((color,...quad)=>
      face(color,...quad.map(([x,h,v])=>[t-x,h,v])),text,0,base+y,z-.084,w,h,black,style);
    box(t-2.97,t+2.97,base-.06,base+4.168,z-.047,z+.38,pale);
    box(t-3.081,t+3.081,base+4.167,base+4.3,z-.17,z+.34,stone);
    obstacle(t-3,t+3,z-.228,z+.04,base+4.3);
    const span=s>0 ? 2.06 : 1.05;
    box(t-span,t+span,base+.925,base+2.31,z-.128,z-.048,0x302d2c);
    box(t-span-.09,t+span+.09,base+.91,base+1.019,z-.294,z-.055,trim);
    caption('OFFICIAL',3.6,2.19,.296,'roman');
    if (s>0) {
      caption('MIDWAY PLAISANCE',3.093,4.961,.34);
      caption('PHOTOGRAPHS',2.469,4.5,.483);
      caption('PHOTOGRAPHS',.375,4.071,.35);
    } else {
      caption('CATALOGUES',3.071,3.12,.395,'roman');
      caption('EXPOSITION',2.548,3.141,.351,'roman');
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('_confidence',new THREE.BufferAttribute(new Float32Array(positions.length/3).fill(.5),1));
  geo.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide});
  confidence?.patch(material);
  const piece=new THREE.Mesh(geo,material);
  piece.name='context:fair:woodlawn-viaduct-1893';
  piece.receiveShadow=true;
  out.pieces.push({piece,pick:()=>record});
}
