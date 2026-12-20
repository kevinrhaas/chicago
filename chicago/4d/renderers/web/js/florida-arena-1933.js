// The Florida Show's arena, A Century of Progress, 1933 (T-4411).
// The April 1933 Sanborn plan (sheet 3) draws a U of stands open to the
// east behind the show's thatched front, round an arena. The guide has
// "daring youths dive into tanks and wrestle with alligators" (p. 123)
// and lists the Seminole Indian village and alligator wrestling show
// (p. 185). The stands' rows, the tank, the sand and the alligators'
// bodies and movement are reconstructed: docs/LIBERTIES.md
// L-1933-florida-arena-4411.
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';

// Local frame off the plan: x east along the stands' north edge, z south.
const origin=[2216.66,-4588.55], ux=[.9695,.2457], uz=[.2456,-.9694];
export const at=(x,z)=>[origin[0]+ux[0]*x+uz[0]*z,origin[1]+ux[1]*x+uz[1]*z];
const outer={x1:21.33,z1:32.66}, ring={x0:8.71,x1:20.69,z0:8.71,z1:22.86};
const rows=9, tread=.85, rise=.33;
export const TANK={x0:11.6,x1:18.2,z0:12.2,z1:19.4,curb:.62,water:.48};
export const ARENA=Object.freeze({rows,tread,rise,ring,outer});

/** Draw the stands, the arena's sand, its fence and the tank into the
 *  district batch, register each row as a step, and add the alligators. */
export function floridaArena(record, datum, api) {
  const {light,vertex,decks,addService}=api;
  const y=h=>datum+h;
  const board='#a4865e', riser='#7d6448', back='#8a7052', sand='#c9b48a', curb='#b7ad98', water='#4f6f6a', rail='#e5d6b4';
  const area=(p)=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1];},0);
  // A level quad in plan, wound to face up whatever order it is given in.
  function flat(pts,h,tint){
    const p=area(pts)>0 ? pts : [...pts].reverse();
    for(const i of [0,1,2,0,2,3])vertex(p[i],y(h),tint);
  }
  // An upright quad seen from both hands.
  function wall(a,b,lo,hi,tint){
    for(const [p,q] of [[a,b],[b,a]]){
      vertex(p,y(lo),tint);vertex(q,y(lo),tint);vertex(q,y(hi),tint);
      vertex(p,y(lo),tint);vertex(q,y(hi),tint);vertex(p,y(hi),tint);
    }
  }
  const box=(x0,x1,z0,z1)=>[at(x0,z0),at(x1,z0),at(x1,z1),at(x0,z1)];
  const step=(id,pts,h)=>decks?.push({id:record.id+':florida-stand:'+id,kind:'step',noFall:true,pts,y:y(h)});
  const {x0,x1,z0,z1}=ring;
  for(let k=0;k<rows;k++){
    const h=(k+1)*rise, near=k*tread, far=(k+1)*tread;
    // North bank (front to the south), west bank (front to the east),
    // south bank (front to the north). The corners belong to the long banks.
    const north=box(x0-far,outer.x1,z0-far,z0-near);
    const west=box(x0-far,x0-near,z0-near,z1+near);
    const south=box(x0-far,outer.x1,z1+near,z1+far);
    for(const [id,pts] of [['n'+k,north],['w'+k,west],['s'+k,south]]){flat(pts,h,board);step(id,pts,h);}
    wall(at(x0-near,z0-near),at(outer.x1,z0-near),h-rise,h,riser);
    wall(at(x0-near,z0-near),at(x0-near,z1+near),h-rise,h,riser);
    wall(at(x0-near,z1+near),at(outer.x1,z1+near),h-rise,h,riser);
    // The open east ends show the rows in profile.
    wall(at(outer.x1,z0-far),at(outer.x1,z0-near),0,h,back);
    wall(at(outer.x1,z1+near),at(outer.x1,z1+far),0,h,back);
  }
  const top=rows*rise, edge=rows*tread;
  wall(at(x0-edge,z0-edge),at(outer.x1,z0-edge),0,top,back);
  wall(at(x0-edge,z0-edge),at(x0-edge,z1+edge),0,top,back);
  wall(at(x0-edge,z1+edge),at(outer.x1,z1+edge),0,top,back);
  if(!light){
    // A guard rail along the top row.
    for(const [a,b] of [[at(x0-edge,z0-edge),at(outer.x1,z0-edge)],[at(x0-edge,z0-edge),at(x0-edge,z1+edge)],
      [at(x0-edge,z1+edge),at(outer.x1,z1+edge)]])wall(a,b,top+.92,top+1,rail);
  }
  // The arena floor of sand, its board fence and the tank.
  flat(box(x0,x1,z0,z1),.035,sand);
  for(const [a,b] of [[at(x0,z0),at(x1,z0)],[at(x0,z0),at(x0,z1)],[at(x0,z1),at(x1,z1)]])wall(a,b,0,.95,riser);
  const t=TANK;
  for(const [a,b] of [[at(t.x0,t.z0),at(t.x1,t.z0)],[at(t.x1,t.z0),at(t.x1,t.z1)],[at(t.x1,t.z1),at(t.x0,t.z1)],[at(t.x0,t.z1),at(t.x0,t.z0)]])
    wall(a,b,0,t.curb,curb);
  // The coping all round, and the water inside it.
  const lip=.22;
  for(const [p0,p1,q0,q1] of [[t.x0-lip,t.x1+lip,t.z0-lip,t.z0],[t.x0-lip,t.x1+lip,t.z1,t.z1+lip],[t.x0-lip,t.x0,t.z0,t.z1],[t.x1,t.x1+lip,t.z0,t.z1]])
    flat(box(p0,p1,q0,q1),t.curb,curb);
  flat(box(t.x0,t.x1,t.z0,t.z1),t.water,water);
  const service=alligators(datum,light);
  addService?.(service.service,service.meshes);
  return service;
}

// An alligator in pieces on a spine, a rig: the trunk with its four legs,
// the head and upper jaw, the lower jaw, and four tail segments. Each is a
// loft of elliptical sections, -Z forward, origin at its joint.
const olive='#3b3e2b', flank='#555638', belly='#a49e78', mouth='#c99a86';
function loft(sections,light,{cap=true}={}){
  const p=[],c=[],col=new THREE.Color(), n=light?6:10;
  const ring=([z,w,h,yc])=>Array.from({length:n},(_,i)=>{
    const a=2*Math.PI*i/n;
    // Flattened below, as the animal lies on its belly.
    const yy=Math.sin(a)<0 ? Math.sin(a)*.55 : Math.sin(a);
    return [w/2*Math.cos(a),yc+h/2*yy,z,Math.sin(a)];
  });
  const tint=(s)=>s>.5?olive:s>-.3?flank:belly;
  const put=(v,t)=>{col.set(t);p.push(v[0],v[1],v[2]);c.push(col.r,col.g,col.b);};
  const rs=sections.map(ring);
  // Wind every face outward: away from the loft's axis on the sides, away
  // from its middle on the end caps.
  const zMid=(sections[0][0]+sections.at(-1)[0])/2;
  function tri(a,b,d,t,out){
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];
    const nrm=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const flip=nrm[0]*out[0]+nrm[1]*out[1]+nrm[2]*out[2]<0;
    put(a,t);put(flip?d:b,t);put(flip?b:d,t);
  }
  for(let j=1;j<rs.length;j++){
    const A=rs[j-1],B=rs[j], yc=(sections[j-1][3]+sections[j][3])/2;
    for(let i=0;i<n;i++){
      const k=(i+1)%n, t=tint((A[i][3]+A[k][3])/2);
      const m=[(A[i][0]+B[k][0])/2,(A[i][1]+B[k][1])/2-yc,0];
      tri(A[i],B[i],B[k],t,m);tri(A[i],B[k],A[k],t,m);
    }
  }
  if(cap)for(const [R,z] of [[rs[0],sections[0][0]],[rs.at(-1),sections.at(-1)[0]]]){
    const mid=[0,R.reduce((s,v)=>s+v[1],0)/n,z];
    for(let i=0;i<n;i++)tri(mid,R[i],R[(i+1)%n],flank,[0,0,z-zMid]);
  }
  return {p,c};
}
function merge(...parts){
  const p=[],c=[];
  for(const x of parts){p.push(...x.p);c.push(...x.c);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
  g.computeVertexNormals();
  smoothRuns(g,[[0,g.getAttribute('position').count,32]]); // T-4447: round parts shade smooth
  return g;
}
function shift({p,c},dx,dy,dz,turn=0,tilt=0){
  const out=[];
  for(let i=0;i<p.length;i+=3){
    let x=p[i],y=p[i+1],z=p[i+2];
    // Turn about Y, then tilt about Z (splays a leg out and down).
    const cx=Math.cos(turn),sx=Math.sin(turn);
    [x,z]=[x*cx+z*sx,-x*sx+z*cx];
    const ct=Math.cos(tilt),st=Math.sin(tilt);
    [x,y]=[x*ct-y*st,x*st+y*ct];
    out.push(x+dx,y+dy,z+dz);
  }
  return {p:out,c};
}
function pieces(light){
  // Trunk: hips at z 0, shoulders at -0.9, neck to the head joint at -1.15.
  const trunk=loft([[.12,.34,.22,.17],[0,.44,.28,.19],[-.45,.52,.31,.2],[-.9,.46,.27,.19],[-1.15,.32,.2,.17]],light);
  const leg=loft([[0,.11,.1,0],[-.28,.08,.07,0],[-.36,.1,.04,-.02]],light);
  const legs=[[-.24,-.88,1],[.24,-.88,-1],[-.27,-.05,1],[.27,-.05,-1]].map(([x,z,s])=>
    shift(leg,x,.12,z,s*Math.PI/2.2,s*.35));
  const head=loft([[0,.3,.17,.15],[-.18,.26,.15,.15],[-.38,.17,.1,.13],[-.56,.11,.07,.12]],light);
  const eyes=light?[]:[-1,1].map(s=>shift(loft([[.04,.07,.07,0],[-.04,.06,.05,0]],light),s*.1,.23,-.1));
  const jaw=loft([[0,.27,.08,.05],[-.3,.19,.06,.05],[-.54,.1,.04,.05]],light);
  const tails=[0,1,2,3].map(i=>{
    const w=[.34,.26,.18,.1,.03][i], v=[.34,.26,.18,.1,.03][i+1];
    const h=[.22,.19,.15,.1,.05][i], g=[.22,.19,.15,.1,.05][i+1];
    return loft([[0,w,h,.16-.03*i],[.38,v,g,.16-.03*(i+1)]],light);
  });
  return {trunk:merge(trunk,...legs),head:merge(head,...eyes),jaw:merge(jaw),tails:tails.map(t=>merge(t))};
}

function alligators(datum,light){
  const t=TANK;
  // Two at rest on the sand, two in the tank, one held at the tank's edge.
  const cast=[
    {x:10.2,z:11.0,yaw:160,y:.035,mood:'bask'},
    {x:19.4,z:21.2,yaw:-60,y:.035,mood:'bask'},
    {x:13.6,z:16.8,yaw:75,y:t.water-.22,mood:'swim'},
    {x:16.3,z:14.0,yaw:-115,y:t.water-.22,mood:'swim'},
    {x:t.x1-1.7,z:(t.z0+t.z1)/2,yaw:90,y:t.water-.12,mood:'held'},
  ];
  const parts=pieces(light);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8});
  const make=(geometry,name)=>{
    const mesh=new THREE.InstancedMesh(geometry,material,cast.length);
    mesh.name='context:fair:florida-alligators-'+name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow=mesh.receiveShadow=true;
    const [e,n]=at(14,16);
    mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(e,datum+1,-n),16);
    return mesh;
  };
  const trunk=make(parts.trunk,'trunk'), head=make(parts.head,'head'), jaw=make(parts.jaw,'jaw');
  const tails=parts.tails.map((g,i)=>make(g,'tail'+(i+1)));
  const meshes=[trunk,head,jaw,...tails];
  const base=new THREE.Matrix4(), m=new THREE.Matrix4(), r=new THREE.Matrix4(), chain=new THREE.Matrix4();
  const planYaw=Math.atan2(ux[0],ux[1]);
  let time=0;
  function pose(){
    cast.forEach((g,i)=>{
      const [e,n]=at(g.x,g.z);
      const k=i*1.7;
      // Heading in the plan frame: yaw 0 faces +x (east along the stands).
      const swim=g.mood==='swim' ? .35*Math.sin(time*.25+k) : 0;
      const bearing=planYaw+(g.yaw*Math.PI/180)+swim;
      const bob=g.mood==='swim' ? .03*Math.sin(time*1.3+k) : 0;
      base.makeTranslation(e,datum+g.y+bob,-n).multiply(r.makeRotationY(-bearing));
      trunk.setMatrixAt(i,base);
      // Head: lifted and held shut when held, a slow gape when basking.
      const lift=g.mood==='held' ? .55+.06*Math.sin(time*2.1) : g.mood==='bask' ? .05 : .02;
      const gape=g.mood==='bask' ? .32*Math.max(0,Math.sin(time*.18+k))**6 : 0;
      chain.copy(base).multiply(m.makeTranslation(0,.17,-1.15)).multiply(r.makeRotationX(lift));
      head.setMatrixAt(i,chain);
      jaw.setMatrixAt(i,m.copy(chain).multiply(r.makeRotationX(-gape)));
      // The tail: a travelling wave, a thrash when held.
      const amp=g.mood==='held' ? .55*Math.max(0,Math.sin(time*.7))**2 : g.mood==='swim' ? .28 : .06;
      const freq=g.mood==='held' ? 4.2 : g.mood==='swim' ? 1.6 : .4;
      chain.copy(base).multiply(m.makeTranslation(0,0,.12));
      tails.forEach((tail,j)=>{
        chain.multiply(r.makeRotationY(amp*Math.sin(time*freq-j*.9+k)*(j+1)/3));
        tail.setMatrixAt(i,chain);
        chain.multiply(m.makeTranslation(0,0,.38));
      });
    });
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
  }
  pose();
  const service={stops:[],cars:()=>[],hold(){},update(dt){
    if(!Number.isFinite(dt) || dt<=0)return;
    time+=Math.min(dt,1);
    pose();
  }};
  return {service,meshes};
}
