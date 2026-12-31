// SPDX-License-Identifier: GPL-3.0-or-later
// T-4417. Fences round the Woodlawn and Hyde Park lots outside the fair:
// pickets at the sidewalk, plain iron rails before the brick flats, board
// fences between the back yards. tools/fair_neighbors_1893.py lays the runs
// (gaps where a walk or a wall meets them). Every run, height, spacing and
// paint colour is a reconstruction (L-1893-woodlawn-lots-4417).
import * as THREE from 'three';

const BAY = 2.4;
// Height above grade, texture recipe and a few paint or weathering tones.
const styles = {
  picket:{h:1.02, tones:['#e6e0d2','#d9d4c6','#cfc6b2','#b9ae98','#e9e6dc']},
  iron:{h:.92, tones:['#2f2d2a','#3a3631','#2a2b2c']},
  board:{h:1.62, tones:['#8f8068','#9d8b70','#7d705d','#a39177','#86796a']},
};

// One bay drawn in a 256 x 64 RGBA tile, alpha-tested. The rails sit
// behind the boards; the posts close each end.
function bayTexture(style) {
  const w=256, h=64, data=new Uint8Array(w*h*4);
  let seed=style.length*977;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const u=x/w, v=y/h, k=4*(y*w+x);
    let solid=false, shade=1;
    const post=u<.025||u>.975;
    if (style==='picket') {
      // 24 pickets of 6 cm on 10 cm centres, pointed, two rails.
      const p=(u*24)%1, cell=Math.abs(p-.5);
      const top=.93-Math.max(0,cell-.05)*.9;
      solid=post&&v<.98 || cell<.3&&v<top || Math.abs(v-.22)<.035 || Math.abs(v-.78)<.035;
      shade=cell<.3?1-.1*(cell/.3):.82;
    } else if (style==='iron') {
      const p=(u*20)%1;
      solid=post&&v<1 || Math.abs(p-.5)<.09&&v<.97 || Math.abs(v-.9)<.03 || Math.abs(v-.12)<.03;
      shade=.9+.1*rand();
    } else {
      // Boards of about 15 cm with narrow shrinkage gaps and a top cap.
      const p=(u*16)%1;
      solid=v<.985 && (Math.abs(p-.5)<.47 || post) || v>.95;
      shade=.82+.18*Math.sin(u*16*7.3)*.5+.12*rand()+(Math.floor(u*16)%3)*.04;
    }
    const grain=.92+.08*rand();
    data[k]=data[k+1]=data[k+2]=Math.min(255,235*shade*grain);
    data[k+3]=solid?255:0;
  }
  const map=new THREE.DataTexture(data,w,h);
  map.wrapS=THREE.ClampToEdgeWrapping;
  map.wrapT=THREE.ClampToEdgeWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.colorSpace=THREE.SRGBColorSpace;
  map.needsUpdate=true;
  return map;
}

/** Instanced bays along each run, on the ground at the bay's centre. */
export function woodlawnFences(fences,ground,light,pieces,confidence) {
  if (!fences?.length) return {meshes:[],update:()=>{}};
  const runs={picket:[],iron:[],board:[]};
  for (const row of fences) {
    const [e0,n0,e1,n1,style]=row;
    const length=Math.hypot(e1-e0,n1-n0), count=Math.max(1,Math.ceil(length/BAY));
    for (let i=0;i<count;i++) {
      const a=i/count, b=(i+1)/count;
      runs[style]?.push([e0+(e1-e0)*a,n0+(n1-n0)*a,e0+(e1-e0)*b,n0+(n1-n0)*b]);
    }
  }
  const meshes=[];
  const transform=new THREE.Object3D(), tint=new THREE.Color();
  for (const [style,bays] of Object.entries(runs)) {
    if (!bays.length) continue;
    const {h,tones}=styles[style];
    // From 12 cm below grade, so a bay on a slope never shows daylight.
    const geometry=new THREE.PlaneGeometry(1,h+.12);
    geometry.translate(0,(h+.12)/2-.12,0);
    const map=bayTexture(style);
    const material=new THREE.MeshStandardMaterial({map,alphaTest:.5,side:THREE.DoubleSide,
      roughness:style==='iron'?.7:.95,metalness:style==='iron'?.3:0});
    material.addEventListener('dispose',()=>map.dispose());
    confidence?.patch(material);
    const mesh=new THREE.InstancedMesh(geometry,material,bays.length);
    mesh.name='context:fair:fences:'+style;
    mesh.receiveShadow=true;
    mesh.castShadow=!light;
    bays.forEach(([a,b,c,d],i)=>{
      const e=(a+c)/2, n=(b+d)/2;
      transform.position.set(e,ground(e,n),-n);
      transform.rotation.set(0,Math.atan2(d-b,c-a),0);
      transform.scale.set(Math.hypot(c-a,d-b),1,1);
      transform.updateMatrix();
      mesh.setMatrixAt(i,transform.matrix);
      // Neighbouring lots paint their own fence. Seed by position.
      const pick=Math.abs(Math.floor(Math.sin(e*.37+n*.71)*1e4))%tones.length;
      mesh.setColorAt(i,tint.set(tones[pick]));
    });
    mesh.computeBoundingSphere();
    const record={id:'woodlawn_fences_1893_'+style,
      label:{picket:'Picket fence',iron:'Iron railing',board:'Board fence'}[style]+' · Woodlawn lot',
      confidence:'reconstructed', source_ids:['sanborn_1895_woodlawn_volume16'],
      note:'The 1895 map gives the lot lines. Fences, gates and paint are reconstructed from period photographs of the district\u2019s streets.'};
    pieces.push({mesh,owner:()=>record});
    meshes.push(mesh);
  }
  return {meshes,update:light ? fencesInReach(meshes) : ()=>{}};
}

/** T-4620: on Light a fence bay is drawn within FENCE_REACH_M of the eye (a four-foot picket
 * fence past it is under three pixels on a phone), dealt again when the eye has moved FENCE_STEP_M. */
const FENCE_REACH_M=320, FENCE_CELL_M=160, FENCE_STEP_M=24;
function fencesInReach(meshes) {
  const sets=meshes.map((mesh)=>{
    const matrix=mesh.instanceMatrix.array.slice(), color=mesh.instanceColor.array.slice(), cells=new Map();
    for (let i=0;i<mesh.count;i++) {
      const key=Math.floor(matrix[i*16+12]/FENCE_CELL_M)+','+Math.floor(matrix[i*16+14]/FENCE_CELL_M);
      if (!cells.has(key)) cells.set(key,[]);
      cells.get(key).push(i);
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    return {mesh,matrix,color,cells};
  });
  const last=new THREE.Vector3(Infinity,Infinity,Infinity);
  return (eye)=>{
    if (Math.hypot(last.x-eye.x,last.z-eye.z)<FENCE_STEP_M) return;
    last.copy(eye);
    const x0=Math.floor((eye.x-FENCE_REACH_M)/FENCE_CELL_M), x1=Math.floor((eye.x+FENCE_REACH_M)/FENCE_CELL_M);
    const z0=Math.floor((eye.z-FENCE_REACH_M)/FENCE_CELL_M), z1=Math.floor((eye.z+FENCE_REACH_M)/FENCE_CELL_M);
    for (const {mesh,matrix,color,cells} of sets) {
      const to=mesh.instanceMatrix.array, paint=mesh.instanceColor.array;
      let count=0;
      for (let x=x0;x<=x1;x++) for (let z=z0;z<=z1;z++) for (const i of cells.get(x+','+z) ?? []) {
        for (let k=0;k<16;k++) to[count*16+k]=matrix[i*16+k];
        for (let k=0;k<3;k++) paint[count*3+k]=color[i*3+k];
        count++;
      }
      mesh.count=count;
      mesh.visible=count>0;
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
    }
  };
}
