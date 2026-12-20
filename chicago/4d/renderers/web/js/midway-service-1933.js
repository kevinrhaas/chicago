// Lindy Loop and Bozo. Local x points along the track, y up, z out toward
// the crowd. Dimensions in metres. RIDES.md and MIDWAY-SERVICE.md give
// the photographs, survey control and limits of the reconstruction.
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import { applyFairFinish } from './fair-materials-1933.js';

const tau=Math.PI*2, degrees=360/tau;
const brass=0xc89c4e, steel=0x81969e, iron=0x343137, lamp=0xfaedcf;
const red=0xab432e, blue=0x135365, wine=0x742e29, ivory=0xf8e8c5;

// Build only one copy of each livery. Both tiers retain the seating,
// wheels, canopy, entrance opening and the interior faces of the hood.
function batch(id, material, light, count, draw) {
  const positions=[], colours=[], colour=new THREE.Color();
  function tri(a,b,c,tint) {
    colour.set(tint);
    for(const p of [a,b,c]) {
      positions.push(...p);
      colours.push(colour.r,colour.g,colour.b);
    }
  }
  function quad(a,b,c,d,tint) {
    tri(a,b,c,tint); tri(a,c,d,tint);
  }
  function box(x,X,y,Y,z,Z,tint,cap=tint) {
    const ring=h=>[[x,h,Z],[X,h,Z],[X,h,z],[x,h,z]];
    const a=ring(y),b=ring(Y);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(a[i],a[j],b[j],b[i],tint);
    }
    quad(...b,cap);
    quad(...a.reverse(),tint);
  }
  draw({tri,quad,box});
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
  geometry.computeVertexNormals();
  smoothRuns(geometry,[[0,geometry.getAttribute('position').count,32]]); // T-4447: round parts shade smooth
  applyFairFinish(geometry,material,id);
  const mesh=new THREE.InstancedMesh(geometry,material,count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow=!light;
  mesh.receiveShadow=true;
  mesh.name='context:fair:midway:'+id;
  return mesh;
}

function coach({tri,quad,box},lindy,light,axle,body) {
  const half=lindy?1.34:1.12;
  box(-half,half,-.135,0,-.81,.81,body,0x6c4d35);
  // Two axles, each with a wheel directly above each rail.
  for(const x of [-axle,axle]) {
    box(x-.04,x+.04,-.171,-.091,-.89,.89,iron);
    for(const z of [-.89,.89]) {
      const wheel=(t,w)=>[x+.12*Math.cos(t),-.13+.12*Math.sin(t),z+w];
      const n=light?8:12;
      for(let i=0;i<n;i++) {
        const t=i*tau/n,u=(i+1)*tau/n;
        quad(wheel(t,-.05),wheel(u,-.05),wheel(u,.05),wheel(t,.05),iron);
        const edge=z<0?-.05:.05;
        tri([x,-.13,z+edge],wheel(t,edge),wheel(u,edge),steel);
        if(!light) {
          const hub=a=>[x+.048*Math.cos(a),-.13+.048*Math.sin(a),z+edge*1.05];
          tri([x,-.13,z+edge*1.17],hub(t),hub(u),brass);
        }
      }
    }
  }
  box(-half,-half+.18,0,.89,-.79,.79,body,brass);
  box(-half+.18,-.29,0,.36,-.74,.74,iron,0x633b32);
  box(half-.16,half,0,.47,-.79,.79,body,brass);
  // The seat opens toward the landing. Keep the aisle ahead of the
  // cushion clear of the side panels and of the canopy supports.
  if(!light)box(-half+.18,-half+.29,.37,.83,-.73,.73,0x65322a);
  for(const side of [-1,1]) {
    const z=side*.775;
    const end=side>0?-.30:half-.16;
    box(-half+.17,end,0,.38,z-.035,z+.035,body,brass);
    box(-half+.17,end,.69,.745,z-.035,z+.035,brass);
    if(side>0)box(.56,half-.16,0,.39,z-.035,z+.035,body,brass);
    if(!light) {
      box(-half,half,-.06,-.03,z*1.073-.012,z*1.073+.012,brass);
      box(-.32,-.265,.38,.69,z-.023,z+.023,steel);
    }
    if(!lindy)for(const x of [-half+.052,half-.052])
      box(x-.042,x+.042,0,1.85,z-.042,z+.042,steel);
  }
  if(lindy) {
    // In the street view the light bands curve inward below the bulb
    // arches. Join each pair of curved bows to the car body on both
    // sides. The lower bend is steeper than the arched roof above it.
    function bow(side,y) {
      const segments=light?3:7;
      const pointOn=(i,u,d)=>{
        const t=Math.PI*i/(2*segments);
        const x=side*(.53+(.81-u)*Math.cos(t));
        return [x,1.45-(1.26-u)*Math.sin(t),y+d];
      };
      for(let i=0;i<segments;i++) {
        const j=i+1, a=pointOn(i,0,0), b=pointOn(j,0,0);
        const c=pointOn(j,.072,0), d=pointOn(i,.072,0);
        // In Light the back row uses a single outward-facing sheet.
        const facing=light && y<0 ? -side : side;
        if(facing===1) quad(a,d,c,b,ivory);
        else quad(a,b,c,d,ivory);
        if(light) continue;
        const e=pointOn(i,0,-.085), f=pointOn(j,0,-.085);
        const g=pointOn(j,.072,-.085), k=pointOn(i,.072,-.085);
        if(side===1) {
          quad(e,f,g,k,steel);
          quad(a,b,f,e,blue);
          quad(d,k,g,c,blue);
        } else {
          quad(k,g,f,e,steel);
          quad(e,f,b,a,blue);
          quad(c,g,k,d,blue);
        }
      }
    }

    for(const side of [-1,1]){
      bow(side,.858);
      bow(side,-.759);
    }
  }
  if(!lindy) {
    // A single pendant hangs from each scallop and travels with it.
    box(-.021,.021,1.42,1.55,.83,.874,steel);
    const rim=i=>[.085*Math.cos(tau*i/6),1.374,.852+.085*Math.sin(tau*i/6)];
    for(let i=0;i<6;i++) for(const y of [1.289,1.459])
      tri(rim(i),rim(i+1),[0,y,.852],lamp);
  }
  const segments=light?(lindy?8:3):lindy?16:6;
  function edge(i,z,dy=0) {
    const u=2*i/segments-1;
    return [half*u,(lindy?1.52+.54*(1-u*u):1.71+.42*u*u)+dy,z];
  }
  for(let i=0;i<segments;i++) {
    const j=i+1;
    quad(edge(i,.86),edge(j,.86),edge(j,-.86),edge(i,-.86),lindy?ivory:body);
    quad(edge(i,.86,-.19),edge(j,.86,-.19),edge(j,.86),edge(i,.86),lindy?blue:body);
    quad(edge(j,-.86,-.19),edge(i,-.86,-.19),edge(i,-.86),edge(j,-.86),lindy?blue:brass);
    if(!light)quad(edge(i,.867,-.025),edge(j,.867,-.025),edge(j,.867),edge(i,.867),brass);
    if(lindy)for(const side of [1,-1]) {
      const [x,y,z]=edge(i+.5,.866*side,-.096),r=.055;
      const m=light?5:8;
      const outline=(j,d=1,h=.02)=>[x+r*d*Math.cos(j*tau/m),y+r*d*Math.sin(j*tau/m),z+h*side];
      for(let k=0;k<m;k++) {
        if(!light)quad(outline(k,1.14,0),outline(k+1,1.14,0),outline(k+1),outline(k),brass);
        tri(outline(k),outline(k+1),[x,y,z+r*side],lamp);
      }
    }
  }
}

// Integral of a cosine speed ramp at either end of the run. The ring
// always stops with the same car at the opening, even after a long frame.
function run(t,duration,turns) {
  const ramp=4, rate=tau*turns/(duration-ramp);
  const u=Math.min(t,duration-t,ramp), a=Math.PI*u/ramp;
  const arc=.5*rate*(u-ramp*Math.sin(a)/Math.PI);
  return {
    angle:t<ramp ? arc : t>duration-ramp ? turns*tau-arc : (t-.5*ramp)*rate,
    omega:.5*rate*(1-Math.cos(a))
  };
}

export function midwayService({record,lindy,light,xy,polar,radius,datum,rise}) {
  const id=record.id, slot=id+':car', count=lindy?10:28, axle=lindy?.90:.76;
  const r=Math.sqrt((radius-2.58)**2-axle**2), delta=Math.atan2(axle,r);
  const [e,n]=xy(0,.56), h=datum+rise(0);
  const stop={id:id+':landing',name:record.label+' landing',e,n,y:h};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68,side:THREE.DoubleSide});
  const train=(lindy?[red]:[wine,blue]).map(body=>batch(id,material,light,lindy?count:count/2,
    draw=>coach(draw,lindy,light,axle,body)));
  if(lindy) {
    // The ten sweeps to the hub share the same yaw as their cars.
    // Their upper ends stay below the axles.
    const sweeps=batch(id,material,light,count,({box})=>box(-.077,.077,-.347,-.229,-r,-.28,iron));
    sweeps.name+=':sweeps';
    train.push(sweeps);
  }
  const gate=batch(id,material,light,2,({box})=>{
    for(const y of [.51,1])box(0,.643,y-.028,y+.028,-.028,.028,y===1?brass:steel);
    box(.60,.643,.49,1,-.025,.025,steel);
  });
  gate.name+=':gate';
  const meshes=[...train,gate];
  const mat=new THREE.Matrix4(), tilt=new THREE.Matrix4();
  const [a,b]=xy(1),[x,z]=xy(0);
  const axis=Math.atan2(b-z,a-x);
  const car={id:slot,name:record.label,word:lindy?'Lindy Loop car':'Bozo car',halfWidth:.81,seated:true,height:lindy?2.06:2.13,
    nextStop:stop,body:{length:lindy?2.68:2.24}};
  const dwell=11, duration=lindy?30:34, period=dwell+duration+2;
  let time=0, held=false;
  function pose() {
    const {angle,omega}=run(Math.min(duration,Math.max(0,time-dwell-1)),duration,lindy?3:2);
    for(let i=0;i<count;i++) {
      const t=angle+tau*i/count, yaw=axis+t;
      const [east,north]=polar(r,t);
      // Pitch follows the chord between the two wheelsets. Each car
      // climbs and descends independently on Bozo's two broad rises.
      const back=rise(t-delta),front=rise(t+delta);
      const pitch=Math.atan2(front-back,2*axle);
      const floor=datum+(back+front)/2+.395;
      mat.makeRotationY(yaw).multiply(tilt.makeRotationZ(pitch)).setPosition(east,floor,-north);
      if(lindy)for(const mesh of train)mesh.setMatrixAt(i,mat);
      else train[i%2].setMatrixAt(i>>1,mat);
      if(!i) {
        // Measure the outer seat in the car frame. Look past the hood
        // ahead toward the Midway while the chassis follows the tangent.
        car.body.e=east; car.body.n=north; car.body.y=floor;
        car.e=east-.465*mat.elements[0]+.32*mat.elements[8];
        car.n=north+.465*mat.elements[2]-.32*mat.elements[10];
        car.y=floor-.465*mat.elements[1];
        car.travel=((90-yaw*degrees)%360+360)%360;
        car.heading=(car.travel+47)%360;
        car.pitch=pitch*degrees*Math.cos(47/degrees);
        car.roll=pitch*degrees*Math.sin(47/degrees);
        car.speed=omega*r/Math.cos(pitch);
        car.stop=time<dwell ? stop : null;
      }
    }
    // Two leaves fold inward in the loading interval. Close them before
    // the first acceleration and open only after the ring comes to rest.
    const f=Math.min(1,Math.max(0,dwell+1-time,time-period+1));
    const swing=Math.PI/2*f*f*(3-2*f);
    for(const side of [-1,1]) {
      const [e,n]=xy(side*.65);
      mat.makeRotationY(axis+(side<0?swing:Math.PI-swing)).setPosition(e,h,-n);
      gate.setMatrixAt(side<0?0:1,mat);
    }
    for(const m of meshes)m.instanceMatrix.needsUpdate=true;
  }
  pose();
  // Frustum culling and picking must include the raised cars even if
  // Three first asks for a bounding sphere when they are at the bottom.
  const [ce,cn]=polar(0,0);
  for(const mesh of meshes)mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(ce,h+2,-cn),radius+1);
  const cars=[car];
  const service={
    stops:[stop], cars:()=>cars,
    waitFor(key) {
      if(key===stop.id && !held && !car.stop){time=0;pose();}
    },
    hold(key,on) {
      if(key===slot)held=!!on&&!!car.stop;
    },
    update(dt) {
      if(held || !Number.isFinite(dt) || dt<=0)return;
      const old=time;
      time=(time+dt)%period;
      if(old>=dwell || time>=dwell)pose();
    }
  };
  return {service,meshes};
}

// Also used by the small park railway on Enchanted Island.
export {batch as rideBatch, run as rideCycle};
