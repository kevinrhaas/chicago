// July 1893, Jackson Park. Local +Z points out of each sculpture's front.
// The three models share a water datum, even on the projecting terraces.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { drawRepublic } from './republic-1893.js';
import { drawColumbia } from './columbian-fountain-1893.js';
import { drawElectric } from './electric-fountain-1893.js';
import { drawLionFountain, OBELISK } from './lion-fountain-1893.js';
import { illuminatedAt } from './fair-lighting-1893.js';
import { FAMILY } from './fair-photo-1893.js';

const builders = { republic:drawRepublic, columbia:drawColumbia, electric:drawElectric, obelisk:drawLionFountain };

// A narrow stream with a broken edge and a brighter core. Both projections
// and all jets use the same small scrolling texture, without moving the mesh.
function sprayTexture() {
  const w=32, h=128, data=new Uint8Array(w*h*4);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const noise=Math.sin(i*5.63+j*1.26)*Math.cos(i*9.79-j*24.3);
    const x=(2*i+1)/w-1;
    const mist=(1-x*x)**3;
    const core=Math.exp(-30*x*x);
    const alpha=mist*(.33+.31*noise)+core*(.49+.2*Math.sin(j*.42));
    const offset=4*(i+w*j);
    data.fill(255,offset,offset+3);
    data[offset+3]=Math.min(255,Math.round(255*alpha));
  }
  const map=new THREE.DataTexture(data,w,h);
  map.wrapT=THREE.RepeatWrapping;
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// A jet travels ballistically from the pipe to the basin. Crossed ribbons
// follow its tangent so a visitor can walk around the spray. Barrett, p. 72,
// describes a ruby centre, blue inner circle and yellow outer circle.
function streams(jets,light) {
  const points=[], colors=[], uv=[], index=[];
  const steps=light?12:24;
  const tints=[0xff415d,0x688dff,0xffdf52].map(hex=>new THREE.Color(hex));
  const water=new THREE.Color(0xcce9ef);
  const path=new THREE.Vector3(), tangent=new THREE.Vector3(), side=new THREE.Vector3();
  for (const {start,end,height,radius,bank} of jets) {
    const a=new THREE.Vector3(...start), d=new THREE.Vector3(...end).sub(a);
    const color=tints[bank]??water;
    const across=new THREE.Vector3(-d.z,0,d.x);
    if (across.lengthSq()<1e-8) across.set(1,0,0);
    across.normalize();
    for (let sheet=0;sheet<2;sheet++) for(let j=0;j<=steps;j++) {
      const t=j/steps;
      path.copy(a).addScaledVector(d,t);
      path.y+=4*height*t*(1-t);
      tangent.copy(d);
      tangent.y+=4*height*(1-2*t);
      if (sheet) {
        side.crossVectors(across,tangent).normalize();
        if (!side.lengthSq()) side.set(0,0,1);
      } else side.copy(across);
      const width=radius*(1.4+2.5*t);
      const i=points.length/3;
      for (const sign of [-1,1]) {
        points.push(path.x+side.x*width*sign,path.y+side.y*width*sign,path.z+side.z*width*sign);
        uv.push((sign+1)/2,t*(1+height*.09)+start[0]);
        colors.push(color.r,color.g,color.b);
      }
      if (j) index.push(i-2,i-1,i, i,i-1,i+1);
    }
    // The central fountain's sprays land in still water, unlike the
    // electric fountains with their exposed slag beds. Break the mirror
    // at each contact in the existing translucent pass.
    if (bank===undefined) {
      const n=light?8:14;
      const r=Math.min(.72,.18+radius*3.7);
      for (let j=0;j<=n;j++) {
        const a=j*2*Math.PI/n, c=Math.cos(a), s=Math.sin(a);
        const i=points.length/3;
        for (const f of [.22,1]) {
          const reach=f*r*(1+.12*Math.sin(5*a+end[0]));
          points.push(end[0]+reach*s,end[1]+(f===1 ? .016 : .09),end[2]+reach*c);
          colors.push(color.r,color.g,color.b);
          uv.push(f,j/n+end[2]);
        }
        if (j) index.push(i-2,i-1,i, i,i-1,i+1);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(points.length/3).fill(1),1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function grandBasin(plan,detail,confidence) {
  const light=detail==='light', pieces=[], projections=[];
  const solids=new THREE.MeshStandardMaterial({
    side:THREE.DoubleSide, vertexColors:true, roughness:.69, metalness:.06
  });
  const spray=sprayTexture();
  const mist=new THREE.MeshBasicMaterial({map:spray, vertexColors:true, transparent:true,
    side:THREE.DoubleSide, depthWrite:false, toneMapped:false, opacity:.88});
  mist.forceSinglePass=true;
  mist.addEventListener('dispose',()=>spray.dispose());
  confidence?.patch(solids);
  confidence?.patch(mist);
  const models=new Map();
  for (const site of plan.sites) {
    if (!models.has(site.model)) {
      const g=sculpture();
      builders[site.model](g,light);
      const body=g.geometry();
      if (site.model==='obelisk') {
        // Enlarge the work above the waterline and leave the footing at its depth.
        const y=body.attributes.position.array.slice();
        body.scale(OBELISK.scale,OBELISK.tall,OBELISK.scale);
        for (let i=1;i<y.length;i+=3) if (y[i]<0) body.attributes.position.array[i]=y[i];
      }
      if (g.carvedFrom!=null) {
        // T-4570: modelled figures take a carved grain, the basin and columns their stone
        // (fair-photo-1893.js reads this byte in place of the mesh name's family).
        const family=new Uint8Array(body.attributes.position.count).fill(FAMILY.staff);
        family.fill(FAMILY.carved,g.carvedFrom,g.carvedTo);
        if (g.carvedAlso) family.fill(FAMILY.carved,...g.carvedAlso);
        body.setAttribute('aFairFamily',new THREE.BufferAttribute(family,1));
      }
      models.set(site.model,{body,water:g.jets.length?streams(g.jets,light):null});
    }
    const {body,water}=models.get(site.model);
    function place(geo,mat) {
      const mesh=new THREE.Mesh(geo,mat);
      mesh.name='context:fair:basin:'+site.id+(mat===mist?':spray':'');
      mesh.position.set(site.e,plan.water_m,-site.n);
      mesh.rotation.y=THREE.MathUtils.degToRad(180-site.bearing);
      mesh.receiveShadow=mat===solids;
      mesh.castShadow=mat===solids&&!light;
      pieces.push({mesh,site:mat===solids?site:null});
      return mesh;
    }
    place(body,solids);
    if (water) {
      const sprayMesh=place(water,mist);
      if (site.model==='electric') {
        sprayMesh.visible=false;
        projections.push(sprayMesh);
      }
    }
  }
  // A representative evening display, not a claim about a specific
  // performance. Flinn reports that the electric displays were intermittent.
  // T-4416: on the evenings the fair was lit (fair-lighting-1893.js), the same hours as its lamps.
  function update(dt,sun,time,date=null) {
    const on=illuminatedAt(sun,time,date);
    for (const jet of projections) jet.visible=on;
    if (dt>0) spray.offset.y=(spray.offset.y+1-.62*Math.min(dt,.1))%1;
  }
  return {pieces,update};
}
