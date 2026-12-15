// T-4272. The tall, continuous earlier avenue gives way to open views.
// Reed's later survey shows rough tufts along a largely bare verge at 1820.
import * as THREE from 'three';
import {patchLeafLight} from './leaf-light.js';
import {fairPlantSeason} from './fair-plant-season.js';
import {approach1933,keithApproaches} from './prairie-links-1933.js';

export function prairieVerges(doc,ground,confidence,detail) {
  const street=doc.batches.find(b=>b.id==='streets');
  const light=detail==='light';
  const gaps=[...(doc.reused_structures??[]),...keithApproaches()].flatMap(row=>{
    const link=approach1933(row,street);
    if(!link)return [];
    const [a,b,c,d]=link.pts;
    const es=[a[0],b[0],c[0],d[0]],ns=[a[1],b[1],c[1],d[1]];
    return [[Math.min(...es)-.38,Math.max(...es)+.38,Math.min(...ns)-.38,Math.max(...ns)+.38]];
  });
  const locations=[];
  let seed=4272;
  const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function tuft(e,n,size){
    if(gaps.some(([x,X,y,Y])=>e>x&&e<X&&n>y&&n<Y))return;
    locations.push([e,ground(e,n),-n,size,roll()*Math.PI*2,roll()]);
  }

  // Grasses stop short of the public paving, drives, intersections, three
  // separate entrance models and the private walks in prairie-links-1933.
  const edge=street.width_m/2+1.9;
  for(const [key,side,from,to] of [
    ['16_18',1,-3153,-3123],['16_18',-1,-3184,-3141],
    ['18_20',-1,-3317,-3265],['18_20',1,-3325,-3270],
    ['18_20',-1,-3450,-3408],['18_20',1,-3448,-3420],
    ['20_22',-1,-3588,-3553],['20_22',1,-3642,-3624],
  ]) {
    const [x,y,X,Y]=street.rows.find(r=>r[4]==='prairie_grid_prairie_'+key);
    for(let z=from;z<to;z+=1+roll()*4.5) {
      const width=.42+1.12*roll();
      for(let j=0;j<10;j++) {
        const n=z+(roll()-.5)*width,e=x+(X-x)*(n-y)/(Y-y)+side*(edge+.29+.24*roll());
        tuft(e,n,.07+.18*roll());
      }
    }
  }
  // The seven inferred deciduous stems are rooted in the same turf.
  for(const [kind,e,n] of doc.fair_furnishings.slice(-doc.mainland_tree_count)) {
    if(kind!=='deciduous')continue;
    for(let i=0;i<27;i++) {
      const angle=i*2.39996,r=.22+.45*roll();
      tuft(e+r*Math.cos(angle),n+r*Math.sin(angle),.07+roll()*.16);
    }
  }
  // Reuse one cluster in the garden wind shader. Anchor both basal
  // vertices and ease the upper blade, keeping the root under the turf.
  const points=[],colours=[],flex=[],uv=[],rgb=new THREE.Color();
  const leaf=[0x959c4e,0x637833,0x758940,0xb79d5a,0x617039,0x879742];
  for(let i=0;i<(light?5:9);i++) {
    const angle=i*2.39996,dx=Math.cos(angle),dz=Math.sin(angle);
    const h=.54+roll()*.54,reach=.23+.45*roll(),w=(light?.089:.057)*(.65+roll());
    const tint=leaf[i%leaf.length];
    function vertex(x,y,width,shade,bend){
      points.push(dx*x-dz*width,y,dz*x+dx*width);
      rgb.set(tint).multiplyScalar(shade).toArray(colours,colours.length);
      flex.push(1,bend);
      uv.push(0,-1,0,0);
    }
    const a=()=>vertex(.045,-.10,-w,.39,0),b=()=>vertex(.045,-.10,w,.39,0);
    const tip=()=>vertex(reach,h,0,1.19,.57);
    if(light) {
      a(); b(); tip();
    } else {
      const c=()=>vertex(reach*.29,h*.68,w*.78,.84,.32);
      const d=()=>vertex(reach*.29,h*.68,-w*.78,.84,.32);
      a(); b(); c(); a(); c(); d(); d(); c(); tip();
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geo.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(points.length/3).fill(1),1));
  geo.setAttribute('fairPlant',new THREE.Float32BufferAttribute(flex,2));
  geo.setAttribute('gardenLeaf',new THREE.Float32BufferAttribute(uv,4));
  geo.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.93});
  material.onBeforeCompile=shader=>fairPlantSeason(shader,{blades:true});
  patchLeafLight(material,{lowSpec:light});
  confidence?.patch(material);
  const mesh=new THREE.InstancedMesh(geo,material,locations.length);
  const matrix=new THREE.Matrix4(),scale=new THREE.Vector3();
  locations.forEach(([x,y,z,size,turn,tint],i)=>{
    matrix.makeRotationY(turn).scale(scale.setScalar(size)).setPosition(x,y,z);
    mesh.setMatrixAt(i,matrix);
    mesh.setColorAt(i,rgb.setRGB(.80+.40*tint,.9+.19*tint,.78+.27*tint));
  });
  mesh.receiveShadow=true;
  mesh.name='context:fair:prairie-verges';
  return mesh;
}
