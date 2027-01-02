// T-4959. Some of the 1933 fair's trees and shrubs stand on its courts and promenades, where
// their trunks came straight out of the slabs. Each now has a planting bed cut into the paving:
// a low brick coping like the walks' own edging, soil, and a ground cover. No picture on file
// shows these beds, so their size and planting are reconstructed (L-awning-porch-4959).
import * as THREE from 'three';
import { pavingData } from './paving-data.js';
import { WALK_LIFT } from './fair-walks.js';

const growing=new Set(['elm','deciduous','poplar','conifer','palm','shrub']);
const planted=new Set(['hedge','flowerbed','border']);
export const COPING_M=.12;   // the coping's width, and its height over the paving
const TREE_M=.78, JOIN_M=1.75;
const random=(a,b)=>{ const v=Math.sin(a*12.9898+b*78.233)*43758.5453; return v-Math.floor(v); };

// Which of these points stand on the paving. Walk the triangles once, past a small grid.
function onPaving(points,walks) {
  const cell=8, grid=new Map(), paved=new Set();
  for(const p of points) {
    const key=Math.floor(p[1]/cell)+':'+Math.floor(p[2]/cell);
    if(!grid.has(key)) grid.set(key,[]);
    grid.get(key).push(p);
  }
  for(const walk of walks) {
    const {coords,indices}=pavingData(walk);
    for(let i=0;i<indices.length;i+=3) {
      const t=[0,1,2].map(k=>[coords[indices[i+k]*2]/100,coords[indices[i+k]*2+1]/100]);
      const xs=t.map(v=>v[0]), ys=t.map(v=>v[1]);
      const x0=Math.floor(Math.min(...xs)/cell), x1=Math.floor(Math.max(...xs)/cell);
      const y0=Math.floor(Math.min(...ys)/cell), y1=Math.floor(Math.max(...ys)/cell);
      for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++) for(const p of grid.get(x+':'+y) ?? []) {
        const side=k=>{ const a=t[k], b=t[(k+1)%3]; return (b[0]-a[0])*(p[2]-a[1])-(b[1]-a[1])*(p[1]-a[0]); };
        const s=[side(0),side(1),side(2)];
        if(s.every(v=>v>=0) || s.every(v=>v<=0)) paved.add(p);
      }
    }
  }
  return paved;
}

// Oriented rectangles {e,n,c,s,w,d}: w along (c,s), d across, both half measures to the
// coping's outer face. Shrubs planted in a row share one long bed.
export function plantingBeds1933(rows,walks) {
  const beds=rows.filter(([kind])=>planted.has(kind));
  const inBed=([,e,n])=>beds.some(([,x,y,,yaw,,w,d])=>{
    const a=yaw*Math.PI/180, u=(e-x)*Math.cos(a)-(n-y)*Math.sin(a), v=(e-x)*Math.sin(a)+(n-y)*Math.cos(a);
    return Math.abs(u)<w/2+.05 && Math.abs(v)<d/2+.05;
  });
  const paved=onPaving(rows.filter(([kind])=>growing.has(kind)),walks);
  const left=rows.filter(r=>paved.has(r) && !inBed(r)), out=[];
  const gap=(a,b)=>Math.hypot(a[1]-b[1],a[2]-b[2]);
  const loose=new Set(left);
  for(const first of left) {
    if(!loose.delete(first)) continue;
    const group=[first];
    for(const g of group) for(const r of [...loose]) if(gap(g,r)<JOIN_M) { loose.delete(r); group.push(r); }
    // Lie along the row: a group's own two ends, or the nearest neighbour of a single plant.
    let pair=null, best=-1;
    for(const a of group) for(const b of group) if(gap(a,b)>best) { best=gap(a,b); pair=[a,b]; }
    if(group.length===1) {
      const next=left.filter(r=>r!==first && gap(r,first)<20).sort((a,b)=>gap(a,first)-gap(b,first))[0];
      pair=next ? [first,next] : null;
    }
    const a=pair ? Math.atan2(pair[1][2]-pair[0][2],pair[1][1]-pair[0][1]) : 0;
    const c=Math.cos(a), s=Math.sin(a);
    const us=group.map(r=>(r[1]-first[1])*c+(r[2]-first[2])*s), vs=group.map(r=>(r[2]-first[2])*c-(r[1]-first[1])*s);
    const reach=Math.max(...group.map(r=>r[0]==='shrub' ? Math.min(.72,.22+r[3]*.34) : TREE_M));
    const u0=Math.min(...us), u1=Math.max(...us), v0=Math.min(...vs), v1=Math.max(...vs);
    const u=(u0+u1)/2, v=(v0+v1)/2;
    out.push({e:first[1]+u*c-v*s, n:first[2]+u*s+v*c, c, s, w:(u1-u0)/2+reach, d:(v1-v0)/2+reach, plants:group});
  }
  return out;
}

export function createPlantingBeds1933(rows,walks,ground,confidence,detail) {
  const beds=plantingBeds1933(rows,walks), light=detail==='light', cells=new Map();
  for(const bed of beds) {
    const key=Math.floor(bed.e/240)+':'+Math.floor(bed.n/240);
    if(!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(bed);
  }
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95,side:THREE.DoubleSide});
  confidence?.patch(material);
  const meshes=[], tone=new THREE.Color();
  for(const [key,list] of cells) {
    const position=[], normal=[], color=[], footing=list[0];
    const y0=ground(footing.e,footing.n);
    for(const bed of list) {
      const {e,n,c,s,w,d}=bed;
      const P=(u,y,v)=>new THREE.Vector3(e+u*c-v*s-footing.e,y-y0,-(n+u*s+v*c)+footing.n);
      const around=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>ground(e+u*c-v*s,n+u*s+v*c));
      const foot=Math.min(...around)-.05, top=Math.max(...around)+WALK_LIFT+COPING_M;
      const tri=(pts,hue)=>{
        const face=new THREE.Vector3().crossVectors(pts[1].clone().sub(pts[0]),pts[2].clone().sub(pts[0])).normalize();
        for(const p of pts) { position.push(p.x,p.y,p.z); normal.push(face.x,face.y,face.z); color.push(...hue); }
      };
      const quad=(a,b,c1,d1,hue)=>{ tri([a,b,c1],hue); tri([a,c1,d1],hue); };
      const hue=(hex,k=1)=>tone.set(hex).multiplyScalar(k).toArray();
      // The coping: its outer face, a worn top edge, its flat top and its face to the soil,
      // laid in lengths with a joint's shade between them.
      const t=COPING_M, b=.018, ring=(k,y)=>[[-w+k,-d+k],[w-k,-d+k],[w-k,d-k],[-w+k,d-k]].map(([u,v])=>[u,y,v]);
      const rings=[ring(0,foot),ring(0,top-b),ring(b,top),ring(t,top),ring(t,top-.09)];
      for(let side=0;side<4;side++) {
        const a=rings.map(r=>r[side]), z=rings.map(r=>r[(side+1)%4]);
        const length=Math.hypot(z[0][0]-a[0][0],z[0][2]-a[0][2]), units=light ? 1 : Math.max(2,Math.round(length/.42));
        for(let j=0;j<units;j++) {
          const at=(i,f)=>P(...a[i].map((q,x)=>q+(z[i][x]-q)*f));
          const shade=.86+.22*random(e+side*3.1+j,n);
          for(let i=0;i<4;i++) quad(at(i,j/units),at(i,(j+1)/units),at(i+1,(j+1)/units),at(i+1,j/units),
            hue('#9a5440',shade*(i===0?.82:i===3?.7:1)));
        }
      }
      // Soil, heaped a little to the middle. Trunks and stems go down through it.
      const inner=ring(t,top-.05).map(q=>P(...q)), middle=P(0,top+.01,0);
      for(let i=0;i<4;i++) tri([inner[i],inner[(i+1)%4],middle],hue('#4a3728',.9+.2*random(i,e)));
      // A low ground cover over it, in leaves near and clumps on phones.
      const iw=w-t-.07, id=d-t-.07, area=4*iw*id, count=Math.round(area*(light ? 11 : 46));
      for(let i=0;i<count;i++) {
        const u=iw*(2*random(i,e)-1), v=id*(2*random(i+.37,n)-1);
        if(bed.plants.some(r=>Math.hypot((r[1]-e)*c+(r[2]-n)*s-u,(r[2]-n)*c-(r[1]-e)*s-v)<.17)) continue;
        const a=2*Math.PI*random(i,n+e), size=(light ? .17 : .095)*(.75+.5*random(e,i)), lift=.025+.075*random(n,i);
        const heap=top-.05+.06*(1-Math.max(Math.abs(u)/iw,Math.abs(v)/id));
        const du=Math.cos(a)*size, dv=Math.sin(a)*size, green=hue(i%3 ? '#4f7238' : '#6b8a48',.78+.4*random(i,7));
        const root=P(u-du,heap+.01,v-dv), tip=P(u+du,heap+lift*.8,v+dv), ridge=heap+lift+.02;
        tri([root,P(u-dv*.62,ridge-.02,v+du*.62),tip],green);
        tri([root,tip,P(u+dv*.62,ridge-.02,v-du*.62)],green.map(q=>q*.86));
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    geometry.setIndex([...Array(position.length/3).keys()]);
    geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='context:fair:planting-beds:'+key;
    mesh.position.set(footing.e,y0,-footing.n);
    mesh.receiveShadow=true;
    meshes.push(mesh);
  }
  return {beds,meshes};
}
