// SPDX-License-Identifier: GPL-3.0-or-later
// T-4568. Run from chicago/4d. Bake once from the same posed and clothed
// people as the fair trains. No GL context, Blender or per-visitor skinning.
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { gzipSync } from 'node:zlib';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
const web = new URL('../renderers/web/', import.meta.url);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const T = await import('three');
const { bakeFigure, RIDER_DRESSES } = await import(new URL('js/fair-figures-1893.js',web));
const { reach, layHand } = await import(new URL('js/cab-passenger.js',web));
hooks.deregister();
const loader = await gltfLoader();
const load = async id => loader.parseAsync(geometryOnly(await fs.readFile(new URL('../assets/humans/web/'+id+'.lod3.glb',import.meta.url))), '');
const driver = await load('anonymous_working_driver_1904');
const sit = driver.animations.find(c => c.name === 'sit_drive_look_v2');
const walk = driver.animations.find(c => c.name === 'walk');
if (!sit || !walk) throw Error('Missing audience clips');
const parts = [Buffer.from('ST04')];
const put = a => parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
const v = () => new T.Vector3();
const bone = (root, name) => root.getObjectByName(name);
const point = (root, name) => bone(root,name).getWorldPosition(v());
const wear = name => /^skin/.test(name) ? 1 : /^hair/.test(name) ? 2 :
  /headwear|plumes/.test(name) ? 3 : /shirt/.test(name) ? 4 :
  /garment_lower/.test(name) ? 5 : /garment_outer/.test(name) ? 6 :
  /basket/.test(name) ? 7 : /sclera/.test(name) ? 8 : 0;
// Each of the 8 directions shares one silhouette for all palettes. The
// high nibble is the clothing region, the low nibble a diffuse light level.
function pictures(pos, indices, region) {
  const w=72,h=120, tiles=new Uint8Array(w*h*8);
  for (let k=0;k<8;k++) {
    const z=new Float32Array(w*h).fill(-Infinity);
    const yaw=k*Math.PI/4, sn=Math.sin(yaw),cs=Math.cos(yaw);
    const pts=region.map((_,i)=>{
      const [x,y,d]=pos.slice(i*3,i*3+3);
      return [w/2+54*(x*cs-(d-.23)*sn), 28.5+54*y, x*sn+(d-.23)*cs];
    });
    for(let j=0;j<indices.length;j+=3){
      const [a,b,c]=indices.slice(j,j+3).map(i=>pts[i]);
      const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;
      if(Math.abs(det)<.001)continue;
      const normal=new T.Vector3(dx,dy,54*(b[2]-a[2])).cross(new T.Vector3(ex,ey,54*(c[2]-a[2]))).normalize();
      const light=Math.round(9+5*normal.y+normal.z);
      for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(h-1,Math.max(a[1],b[1],c[1]));y++){
        for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min(w-1,Math.max(a[0],b[0],c[0]));x++){
          const u=((x+.5-a[0])*ey-(y+.5-a[1])*ex)/det, t=((y+.5-a[1])*dx-(x+.5-a[0])*dy)/det;
          if(u<0||t<0||u+t>1)continue;
          const depth=a[2]*(1-u-t)+u*b[2]+t*c[2], i=y*w+x;
          if(depth>z[i]){z[i]=depth;tiles[k*w*h+i]=region[indices[j]]*16+light;}
        }
      }
    }
  }
  put(tiles);
}
for (const id of RIDER_DRESSES) {
  const g=await load(id);
  // No market baskets in the rows.
  const dress=root=>root.traverse(o=>{if(/basket/.test(o.material?.name))o.visible=false;});
  const bake=(opts={},seated=true)=>bakeFigure(g,sit,seated,{dress,...opts});
  const hand=[];
  const track=root=>{
    const at=point(root,'middle_01_r').lerp(point(root,'hand_r'),.22);
    hand.push(at);
  };
  const rest=bake({pose:track});
  const poses=[rest];
  for(const side of [-1,1])poses.push(bake({pose(root){
    bone(root,'spine_03').rotateY(side*.14);
    bone(root,'head').rotateY(side*.54);
  }}));
  // The wrist travels with a bent elbow. Store the actual palm position
  // at both ends for a cup or a piece of bread in the same instance.
  poses.push(bake({pose(root){
    const upper=bone(root,'upperarm_r'),lower=bone(root,'lowerarm_r'),palm=bone(root,'hand_r');
    const sign=Math.sign(point(root,'upperarm_r').x);
    const target=point(root,'head').add(new T.Vector3(.115*sign,-.055,.175));
    reach(upper,lower,palm,target,new T.Vector3(sign,-1,-.35));
    layHand(palm,bone(root,'middle_01_r'),bone(root,'index_01_r'),bone(root,'pinky_01_r'),
      new T.Vector3(-sign,.45,-.16).normalize(),new T.Vector3(0,0,-1));
    root.updateMatrixWorld(true);
    track(root);
  }}));
  for (const rise of [.33,.67,1]) poses.push(bake({rise}));
  for(let f=0;f<8;f++)poses.push(bake({walk,time:f*walk.duration/8},false));
  // Weld within a piece in the ORIGINAL standing pose. Welding after
  // seating would glue the hands to the lap or join crossing legs.
  const ref=bake({},false).geometry.attributes.position;
  const {geometry,materials}=rest;
  const base=geometry.attributes.position;
  // As in the live wardrobe, cull the skin under the clothes. The
  // skirt and coat are animated shells, so hidden legs can otherwise
  // cut through them as a sitter bends at the hip.
  let body;
  g.scene.traverse(o=>{if(o.material?.name==='skin') body=o;});
  const exposed=[];
  for(let i=0;i<body.geometry.attributes.position.count;i++) {
    const bone=body.skeleton.bones[body.geometry.attributes.skinIndex.getX(i)].name;
    exposed.push(/^(neck|head|jaw|eye|hand|thumb|index|middle|ring|pinky)/.test(bone));
  }
  const hairline=id.startsWith('glessner_john')?1.661:id.startsWith('glessner_frances')?1.571:
    id.startsWith('nelson')?1.598:Infinity;
  const table=new Map(), remap=new Map(), reps=[], region=[], indices=[];
  for(const group of geometry.groups){
    const part=wear(materials[group.materialIndex].name);
    const name=materials[group.materialIndex].name;
    const eye=name.startsWith('eyes');
    const first=Math.min(...geometry.index.array.subarray(group.start,group.start+group.count));
    const sample=i=>{
      if(remap.has(i))return remap.get(i);
      const cell=eye?.003:part===1 && ref.getY(i)>1.32 ? .009 : part===3?.014:.031;
      const p=v().fromBufferAttribute(ref,i).divideScalar(cell).round();
      const key=[group.materialIndex,p.x,p.y,p.z].join('/');
      if(!table.has(key)){ table.set(key,reps.length); reps.push(i);region.push(part===8?4:part); }
      remap.set(i,table.get(key)); return table.get(key);
    };
    for(let j=group.start;j<group.start+group.count;j+=3){
      const triangle=[0,1,2].map(k=>geometry.index.getX(j+k));
      if(part===1 && !triangle.some(i=>exposed[i-first]))continue;
      if((part===1 || part===2) && triangle.some(i=>ref.getY(i)>hairline))continue;
      // A shirt under a fitted coat only shows at the opening.
      if(part===4 && id.startsWith('glessner') &&
        triangle.every(i=>Math.abs(ref.getX(i))>.063 || ref.getZ(i)<.01 || ref.getY(i)<1.18)) continue;
      const [a,b,c]=triangle.map(sample);
      if(a!==b && b!==c && a!==c) indices.push(a,b,c);
    }
  }
  // Keep the same origin through the entire stand/turn/walk blend.
  const pos=pose=>reps.flatMap(i=>{
    const p=v().fromBufferAttribute(pose.geometry.attributes.position,i);
    if(poses.indexOf(pose)>=7) { p.z+=.40; p.y-=.42; }
    return p.toArray();
  });
  const quant=a=>new Int16Array(a.map(x=>Math.round(x*1000)));
  put(new Uint16Array([reps.length,indices.length]));
  put(quant(hand.flatMap((p,i)=>p.sub(v().copy(poses[i?3:0].fit)).toArray())));
  const restPos=pos(rest);
  put(quant(restPos));
  // Constant UV topology across all poses. Store only displacement from
  // the preceding frame, sharing bytes for the still portions of a figure.
  let prev=quant(restPos);
  for(const pose of poses.slice(1)){
    if(pose.geometry.attributes.position.count!==base.count)throw Error('Pose changed vertex order');
    const next=quant(pos(pose));
    put(next.map((x,i)=>x-prev[i]));
    prev=next;
  }
  // Bake lighting normals offline too. Three can use a normalized byte
  // attribute for both the base mesh and each absolute morph target.
  const mesh=new T.BufferGeometry().setIndex(indices);
  for(const pose of poses) {
    mesh.setAttribute('position',new T.Float32BufferAttribute(pos(pose),3));
    mesh.computeVertexNormals();
    put(Int8Array.from(mesh.attributes.normal.array,n=>Math.round(127*n)));
  }
  put(new Uint16Array(indices));
  put(new Uint8Array(region));
  for(const f of [0,5,7,9,11,13,1,2]) pictures(pos(poses[f]),indices,region);
  console.log(id,reps.length,indices.length/3);
}
const bytes=gzipSync(Buffer.concat(parts),{level:9});
console.log(bytes.length,'bytes');
await fs.writeFile(new URL('js/stand-poses.bin',web),bytes);
