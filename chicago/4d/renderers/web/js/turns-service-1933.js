// Flying Turns at A Century of Progress. RCDB 3469 supplies the formation
// and tandem seating. Bodywork, train dynamics and dispatch are reconstructed.
// See docs/RESEARCH/worlds-fairs/1933/TURNS-SERVICE.md.
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import { applyFairFinish } from './fair-materials-1933.js';

const count=5, pitch=2.23, dwell=12, rad=Math.PI/180;
const iron='#453a31', shell='#aa3928', liner='#724031', piping='#f0b653';
const seat='#482d27', tyre='#26242a', cream='#f9e9c5';

// Local -Z is forward, with the origin on the trough bed. A tapered shell,
// rolled gunwales and close-set cushions leave the forward view open.
function sled(light) {
  const xyz=[],rgb=[],color=new THREE.Color();
  function face(a,b,c,d,tint){
    color.set(tint);
    for(const p of [a,b,c,a,c,d]){
      xyz.push(...p);
      rgb.push(color.r,color.g,color.b);
    }
  }
  function join(a,b,paints){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      face(a[i],a[j],b[j],b[i],paints[i%paints.length]);
    }
  }
  function box(x,y,z,w,h,d,paint,top=paint){
    const ring=dy=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>[x+i*w/2,y+dy,z+j*d/2]);
    const a=ring(0),b=ring(h);
    join(a,b,[paint]);
    face(...a.reverse(),paint);
    face(...b,top);
  }
  // Low rolled edge at the centre and rising ends, with a fine belt line.
  const stations=[[-.97,.18,.57],[-.9,.31,.65],[-.77,.38,.61],[-.53,.4,.52],
    [-.22,.4,.49],[.44,.4,.49],[.73,.38,.59],[.88,.34,.68],[.96,.25,.69]];
  for(const sign of [-1,1]){
    let last;
    for(const [z,r,h] of stations){
      const row=[[r*.74,.15],[r*.97,.23],[r,h-.117],[r,h-.094],[r,h-.053],
        [r+.008,h-.046],[r+.008,h],[r-.053,h],[r-.053,h-.055],[r-.082,.19]]
        .map(([x,y])=>[x*sign,y,z]);
      if(last)join(last,row,[iron,shell,piping,cream,shell,cream,piping,liner,liner,iron]);
      last=row;
    }
  }
  for(const [z,r,h] of [stations[0],stations.at(-1)]){
    // Cap the end boards and return both contrasting bands around them.
    const sign=Math.sign(z);
    box(0,.16,z,2*r,h-.16,.042,shell);
    box(0,h-.117,z+.022*sign,2*r,.024,.005,piping);
    box(0,h-.093,z+.022*sign,2*r,.04,.005,cream);
    box(0,h-.047,z+.022*sign,2*r+.014,.047,.009,cream);
    box(0,h,z,2*r+.014,.009,.055,piping);
    if(!light){
      for(const side of [-1,1]){
        box(side*(r-.023),.216,z+.024*sign,.024,h-.36,.01,iron);
        for(const y of [.24,h-.171])box(side*(r-.023),y,z+.032*sign,.015,.014,.012,piping);
      }
    }
  }
  // Close the floor all the way to the curved sides and nose.
  for(let i=1;i<stations.length;i++){
    const [a,r]=stations[i-1],[b,t]=stations[i];
    const edge=(z,w,y,side)=>[side*w*(y>.2?.84:.75),y,z];
    const cross=(z,w)=>[edge(z,w,.156,-1),edge(z,w,.156,1),
      edge(z,w,.22,1),edge(z,w,.22,-1)];
    join(cross(a,r),cross(b,t),[iron,liner,'#805539',liner]);
  }
  for(const z of [-.52,0,.52]){
    box(0,.21,z,.4,.115,.505,seat,'#774032');
    box(0,.32,z,.39,.036,.482,'#683126','#914b36');
    if(!light){
      const seam='#9c6248';
      for(const d of [-.212,.212])box(0,.355,z+d,.373,.005,.009,seam);
      for(const d of [-.126,0,.126])box(0,.355,z+d,.368,.003,.009,'#7a3d30');
    }
    if(!light){
      for(const sign of [-1,1]){
        box(sign*.186,.354,z,.009,.007,.462,'#b9875b');
        box(sign*.288,.423,z,.035,.025,.215,piping);
        for(const d of [-.108,.108])box(sign*.404,.335,z+d,.008,.025,.025,'#b97839');
        for(const d of [-.11,.11])box(sign*.302,.386,z+d,.055,.059,.025,iron);
      }
    }
  }
  box(0,.24,.815,.55,.384,.085,seat,'#8c543d');
  if(!light)for(let j=-2;j<=2;j++)box(.102*j,.35,.754,.097,.24,.025,'#7c3c30');
  box(0,.265,-.846,.58,.315,.06,liner,cream);
  box(0,.338,-.882,.484,.153,.04,shell);
  for(const z of [-.61,.61])box(0,.094,z,.57,.096,.094,iron);
  // Four small wheels sit below the floor. The hubs and rubber tyres are
  // concentric to avoid a sliding spoke when seen from the Midway.
  for(const sign of [-1,1])for(const z of [-.61,.61]){
    // T-4589: 12 sides on Light (8 turned 45 degrees a side, past the 32 the smoothing joins).
    const ring=(x,r)=>Array.from({length:light?12:14},(_,i)=>{
      const a=i*Math.PI*2/(light?12:14);
      return [sign*x,.113+r*Math.cos(a),z+r*Math.sin(a)];
    });
    const rim=ring(.322,.109);
    join(ring(.245,.109),rim,[tyre]);
    join(rim,ring(.322,.062),[tyre]);
    join(ring(.322,.062),ring(.331,0),[iron]);
    if(!light)join(ring(.328,.03),ring(.346,0),[piping]);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  smoothRuns(g,[[0,g.getAttribute('position').count,32]]); // T-4447: round parts shade smooth
  return g;
}

// Use the same arc-length parametrization as the 96 timber frames. Evaluate
// the change in potential energy of the whole train, so the first cars don't
// run away as the rear is still being lifted over the summit.
function timetable(curve){
  const length=curve.getLength(), intervals=768, step=length/intervals;
  // The middle sled rests 0.9 m beyond the first control under the shed.
  const point=(s,p)=>curve.getPointAt(((s+.9+length)%length)/length,p);
  const heights=[],limits=[];
  let summit=0;
  for(let i=0;i<intervals;i++){
    let h=0;
    for(let j=-2;j<=2;j++)h+=point(i*step+j*pitch).z/count;
    heights.push(h);
    // Approximate the horizontal radius over the wheelbase. Limit the
    // outside load in the short reverse turns before interpolating time.
    const a=point(i*step-.73), p=point(i*step), b=point(i*step+.73);
    const u=b.x-a.x,v=b.y-a.y;
    const k=4*Math.abs(u*(b.y+a.y-2*p.y)-v*(b.x+a.x-2*p.x))/Math.hypot(u,v)**3;
    limits.push(Math.sqrt(14/Math.max(k,.01)));
    if(h>heights[summit])summit=i;
  }
  const times=[0],speeds=[];
  for(let i=0;i<=intervals;i++){
    const s=i*step;
    const fall=heights[summit]-heights[i%intervals];
    // Lift at 2.35 m/s. Estimate rolling and side losses as an energy
    // drop per metre, reserving the last run for the brake into the shed.
    const drag=.026*Math.max(0,s-summit*step);
    const coast=Math.sqrt(2.35**2+2*9.81*Math.max(0,fall-drag));
    const v=Math.min(Math.sqrt(2*1.25*s),i<=summit ? 2.35 : coast,Math.sqrt(2*1.75*(length-s)));
    speeds.push(Math.min(v,limits[i%intervals]));
  }
  // All five cars share a speed. Start easing before a close turn and
  // allow a gradual recovery instead of accelerating in a single frame.
  for(let i=intervals-1;i>=0;i--)speeds[i]=Math.min(speeds[i],Math.sqrt(speeds[i+1]**2+2*step*1.95));
  for(let i=1;i<=intervals;i++){
    speeds[i]=Math.min(speeds[i],Math.sqrt(speeds[i-1]**2+2*step*1.75));
    times.push(times[i-1]+2*step/(speeds[i-1]+speeds[i]));
  }
  function location(t){
    let i=0,j=intervals;
    while(j-i>1){
      const m=(i+j)>>1;
      if(times[m]<=t)i=m;else j=m;
    }
    const dt=t-times[i], speed=THREE.MathUtils.lerp(speeds[i],speeds[j],dt/(times[j]-times[i]));
    return {s:i*step+.5*dt*(speeds[i]+speed),speed};
  }
  return {point,location,length,period:times.at(-1)+dwell};
}

export function turnsService(curve,xy,datum,mid,light) {
  const [e,n]=xy(mid-2.84,-4.61);
  const stop={id:'flying_turns_gate',name:'Flying Turns entrance',e,n,y:datum+.04};
  const car={id:'flying_turns_train',name:'Flying Turns',word:'bobsled',
    halfWidth:.4,height:.71,seated:true,nextStop:stop,body:{length:1.98}};
  const smooth=THREE.MathUtils.smoothstep;
  function bank(p,bend){
    // Ease the transition to the flat loading island over the length of a sled.
    const flat=(1-smooth(p.z,1,1.45))*smooth(p.x,15.3,16.5)*smooth(p.y,46,48)*(1-smooth(p.y,55.6,57.6));
    return Math.atan((1-flat)*bend*Math.min(.21,(p.z-.12)*.58));
  }
  return coasterTrain({curve,xy,datum,stop,car,bank,geometry:sled(light),finish:'flying_turns_entrance',
    centre:xy(12,-37),radius:36,seat:[0,.22,-.43],tag:'flying-turns-sleds'});
}

// The two Midway coasters share dispatch, energy estimates and articulated
// drawbars. Each supplies its own track, cross slope, car and riding position.
export function coasterTrain({curve,xy,datum,stop,car,bank,geometry,finish,centre,radius,seat,tag}){
  const {point,location,length,period}=timetable(curve);
  const cars=[car];
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58,side:THREE.DoubleSide});
  applyFairFinish(geometry,material,finish);
  const links=new THREE.BoxGeometry(.068,.064,1);
  const bars=new THREE.MeshStandardMaterial({color:iron,roughness:.6});
  const train=new THREE.InstancedMesh(geometry,material,count);
  const couplings=new THREE.InstancedMesh(links,bars,count-1);
  const meshes=[train,couplings];
  const [x,z]=centre;
  for(const mesh of meshes){
    const vertices=mesh.geometry.attributes.position.count;
    mesh.geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(vertices).fill(1),1));
    mesh.name='context:fair:'+(mesh===train?tag:tag.replace(/-[^-]+$/, '-couplings'));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(x,datum+5,-z),radius);
    mesh.castShadow=mesh.receiveShadow=true;
  }
  const p=new THREE.Vector3(),a=p.clone(),b=p.clone();
  const [X0,Y0]=xy(0,0);
  const body=new THREE.Object3D(),rod=new THREE.Object3D(),hitch=p.clone(),nose=p.clone();
  let time=0,held=false;
  function place(){
    const {s,speed}=location(Math.max(0,time-dwell));
    car.stop=time<dwell ? stop : null;
    car.speed=speed;
    for(let i=0;i<count;i++){
      const d=s+(2-i)*pitch;
      point(d,p);
      point(d-.73,a);point(d+.73,b);
      const [E,N]=xy(p.x,-p.y), [X,Y]=xy(b.x-a.x,-(b.y-a.y));
      const heading=Math.atan2(X-X0,Y-Y0);
      const incline=Math.atan2(b.z-a.z,Math.hypot(b.x-a.x,b.y-a.y));
      // Bank over one timber span on either side, as in the trough.
      point(d-length/96,a);point(d+length/96,b);
      const u=b.x-a.x,v=b.y-a.y;
      const bend=Math.tanh(44*(u*(b.y+a.y-2*p.y)-v*(b.x+a.x-2*p.x))/Math.hypot(u,v)**3);
      body.position.set(E,datum+p.z,-N);
      const tilt=bank(p,bend);
      body.rotation.set(incline,-heading,tilt,'YXZ');
      body.updateMatrix();
      train.setMatrixAt(i,body.matrix);
      if(i===2){
        const seatPoint=nose.set(...seat).applyMatrix4(body.matrix);
        car.e=seatPoint.x;car.n=-seatPoint.z;car.y=seatPoint.y;
        car.body.e=E;car.body.n=N;car.body.y=datum+p.z+seat[1];
        car.heading=(heading/rad+360)%360;
        car.pitch=incline/rad;
        car.roll=-tilt/rad;
      }
      if(i){
        nose.set(0,.23,-.84).applyMatrix4(body.matrix);
        rod.position.lerpVectors(hitch,nose,.5);
        rod.scale.z=hitch.distanceTo(nose);
        rod.lookAt(hitch);
        rod.updateMatrix();
        couplings.setMatrixAt(i-1,rod.matrix);
      }
      hitch.set(0,.23,.84).applyMatrix4(body.matrix);
    }
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
  }
  place();
  const service={
    stops:[stop],cars:()=>cars,
    waitFor(id){if(id===stop.id && !car.stop){time=0;place();}},
    hold(id,on){if(id===car.id)held=!!(on && car.stop);},
    update(dt){
      if(held||!Number.isFinite(dt)||dt<=0)return;
      const prior=time;
      time=(time+dt)%period;
      if(time<dwell && prior<dwell)return;
      place();
    },
  };
  return {service,meshes};
}
