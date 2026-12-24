// The Florida Show's arena, A Century of Progress, 1933 (T-4411).
// The April 1933 Sanborn plan (sheet 3) draws a U of stands open to the
// east behind the show's thatched front, round an arena. The guide has
// "daring youths dive into tanks and wrestle with alligators" (p. 123)
// and lists the Seminole Indian village and alligator wrestling show
// (p. 185). The stands' rows, the tank, the sand and the alligators'
// bodies and movement are reconstructed: docs/LIBERTIES.md
// L-1933-florida-arena-4411.
import * as THREE from 'three';
import { heldPose } from './florida-show-1933.js';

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
  const boards=['#a4865e','#b09066','#a28660','#aa8961'];
  const riser='#7d6448', back='#8a7052', sand='#c9b48a', curb='#b7ad98', water='#4f6f6a', rail='#e5d6b4';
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
    for(const [id,pts] of [['n'+k,north],['w'+k,west],['s'+k,south]]){flat(pts,h,boards[k%boards.length]);step(id,pts,h);}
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
  // T-4462. The U on the visitor map is one open structure. Its outside
  // guard and the animal pen are the only barriers. The aisle between
  // the rail and each first row stays open from the east.
  const rear=[at(outer.x1,z0-edge),at(x0-edge,z0-edge),at(x0-edge,z1+edge),at(outer.x1,z1+edge)];
  const pen=box(10.11,x1,10.2,21.36);
  pen.push(pen[0]);
  api.walkEdges(record.parts[2],rear,pen);
  function fence(path,base,ringSide){
    for(let i=1;i<path.length;i++){
      const a=path[i-1], b=path[i];
      const span=Math.hypot(b[0]-a[0],b[1]-a[1]), posts=Math.ceil(span/2.55);
      const point=d=>[a[0]+(b[0]-a[0])*d/span,a[1]+(b[1]-a[1])*d/span];
      for(let j=0;j<=posts;j++){
        const mid=j*span/posts;
        wall(point(mid-.05),point(mid+.05),base,base+1.01,back);
      }
      if(ringSide) wall(a,b,base,base+.27,riser);
      if(!light) wall(a,b,base+.54,base+.60,back);
      wall(a,b,base+.91,base+.99,rail);
    }
  }
  fence(rear,top,false);
  flat(box(x0,x1,z0,z1),.035,sand);
  fence(pen,.035,true);
  // Two faces to the kerb so it meets both the sand and the water.
  const t=TANK, lip=.22;
  for(const inset of [0,lip]) {
    const rim=box(t.x0-inset,t.x1+inset,t.z0-inset,t.z1+inset);
    for(let i=0;i<4;i++)wall(rim[i],rim[(i+1)%4],0,t.curb,curb);
  }
  for(const [p0,p1,q0,q1] of [[t.x0-lip,t.x1+lip,t.z0-lip,t.z0],[t.x0-lip,t.x1+lip,t.z1,t.z1+lip],[t.x0-lip,t.x0,t.z0,t.z1],[t.x1,t.x1+lip,t.z0,t.z1]])
    flat(box(p0,p1,q0,q1),t.curb,curb);
  flat(box(t.x0,t.x1,t.z0,t.z1),t.water,water);
  const service=alligators(datum,light);
  addService?.(service.service,service.meshes);
  return service;
}

// T-4462. Seven instanced parts share five animals. A ring stores z, full
// width, underside, crown and optional lateral offset in joint coordinates.
// Build from nose toward tail (+Z), with separate normals on the end caps.
function skin(){
  const p=[],c=[],faces=[],paint=new THREE.Color();
  function point(x,y,z,tint,gain=1){
    paint.set(tint);
    c.push(paint.r*gain,paint.g*gain,paint.b*gain);
    return p.push(x,y,z)/3-1;
  }
  function loft(rows,n,tint,boxy=1,turn=0){
    const ct=Math.cos(turn),st=Math.sin(turn);
    const shape=u=>Math.sign(u)*Math.abs(u)**boxy;
    function put([z,w,lo,hi,x=0],u,v,color,gain){
      x+=w*.5*shape(u);
      return point(x*ct+z*st,(lo+hi+(hi-lo)*shape(v))*.5,z*ct-x*st,color,gain);
    }
    const rings=rows.map((row,j)=>Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n,v=Math.sin(a);
      const color=typeof tint==='function'?tint(v,j,i):tint;
      return put(row,Math.cos(a),v,color,1+.19*Math.sin(i*43+j*17));
    }));
    for(let j=1;j<rings.length;j++){
      const a=rings[j-1],b=rings[j];
      for(let i=0;i<n;i++){
        const k=(i+1)%n;
        faces.push(a[i],a[k],b[k],a[i],b[k],b[i]);
      }
    }
    for(const j of [0,rows.length-1]){
      const color=typeof tint==='function'?tint(0,j,0):tint;
      const mid=put(rows[j],0,0,color);
      const rim=rings[j].map(i=>point(p[i*3],p[i*3+1],p[i*3+2],color));
      if(!j)rim.reverse();
      rim.forEach((a,i)=>faces.push(mid,a,rim[(i+1)%n]));
    }
  }
  // A low four-sided keel. Its foot sits under the skin, including
  // where the back tapers toward the neck and the tail bends away.
  function keel(x,y,z,w,l,h,color,slope=0){
    const top=point(x,y+h,z+l*.46,color,1.32);
    const rim=[[w,0],[0,-l],[-w,0],[0,l]].map(([dx,dz])=>point(x+dx,y-.018+dx*slope,z+dz,color,.56));
    rim.forEach((a,i)=>faces.push(top,a,rim[(i+1)%4]));
  }
  // Small tapered claws lying forward and upper teeth pointing down.
  function tip(x,y,z,w,h,l,claw){
    const end=point(x,y-h,z-l,claw?0xc0ad86:0xdfd3a7);
    const rim=[[w,0],[0,w],[-w,0],[0,-w]].map(([dx,d])=>
      point(x+dx,y+(claw?d:0),z+(claw?0:d),claw?0x46472c:0x9b855d));
    if(claw)rim.reverse();
    rim.forEach((a,i)=>faces.push(end,a,rim[(i+1)%4]));
  }
  // Reptile eyes face forward and to either side. The amber iris and
  // narrow pupil follow the same domed surface, with a darker outer rim.
  function eye(side,n){
    const ring=(width,height,depth,color)=>Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n,dx=width*Math.cos(a);
      return point(side*(.127+.8*depth-.6*dx),.218+height*Math.sin(a),-.153-.6*depth-.8*dx,color);
    });
    const rings=[ring(.027,.024,0,0x262a1a),ring(.018,.016,.007,0xd0a148),ring(.005,.014,.011,0x17150f)];
    const center=point(side*.137,.218,-.161,0x0b0c08);
    for(let i=0;i<n;i++){
      const k=(i+1)%n;
      for(const [a,b] of [[rings[0],rings[1]],[rings[1],rings[2]]]){
        if(side>0)faces.push(a[i],a[k],b[k],a[i],b[k],b[i]);
        else faces.push(a[k],a[i],b[i],a[k],b[i],b[k]);
      }
      faces.push(center,rings[2][side>0?i:k],rings[2][side>0?k:i]);
    }
  }
  function geometry(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(p.length/3).fill(1),1));
    g.setIndex(faces);
    g.computeVertexNormals();
    return g;
  }
  return {loft,keel,eye,tip,geometry};
}

function pieces(light){
  const trunk=skin(),head=skin(),jaw=skin();
  const n=light?8:12;
  const hide=(v,j,i)=>{
    if(v<-.55)return 0xb9ab7c;
    if(v<.1)return (i+j)%3?0x6b6947:0x3d4936;
    if(v<.65)return j%3?0x475036:0x333b2c;
    return (i+j)%4?0x38412e:0x2a3124;
  };
  // Tuck the shoulders into the neck, the thighs under the hips. These
  // same cross sections locate the rows of keeled dorsal scales.
  const body=[[-1.22,.20,.11,.27],[-1.1,.335,.07,.328],[-.91,.46,.036,.345],
    [-.69,.494,.014,.351],[-.43,.52,.002,.355],[-.20,.49,.014,.352],
    [-.02,.44,.028,.33],[.12,.35,.055,.275],[.19,.26,.078,.245]];
  trunk.loft(light?body.filter((_,j)=>j!==3&&j!==5):body,n,hide);
  for(let i=0;i<11;i++){
    const z=-1.047+.106*i+.008*Math.sin(i*3);
    const j=body.findIndex(row=>row[0]>z);
    const [az,aw,al,ah]=body[j-1],[bz,bw,bl,bh]=body[j],k=(z-az)/(bz-az);
    const w=aw+(bw-aw)*k,lo=al+(bl-al)*k,hi=ah+(bh-ah)*k;
    const ridges=light?[.16]:[.093,.285];
    for(const s of [-1,1])for(const d of ridges){
      const y=(lo+hi+(hi-lo)*Math.sqrt(1-4*d*d))*.5;
      const offset=.015*Math.sin(6*d+i*2);
      trunk.keel(s*w*d,y,z+offset,.046,.074,.015+.006*Math.sin(i+d*9),
        i%3?0x3c4831:0x515a40,-s*d*1.34);
    }
  }
  for(const s of [-1,1])for(const front of [true,false]){
    // Turn the loft outward. Elbow and knee bend in opposite directions.
    const z=front?-.875:-.085,d=front?1:-1;
    const leg=[[.13,.155,.072,.228,-s*z],[.26,.15,.046,.17,-s*(z+.074*d)],
      [.355,.115,.036,.13,-s*(z+.112*d)],[.414,.087,.005,.072,-s*z],
      [.465,.107,.001,.04,-s*(z-.026)]];
    trunk.loft(light?[leg[0],leg[2],leg[4]]:leg,light?5:6,hide,1,s*Math.PI/2);
    if(!light)for(const digit of [-1,0,1]){
      trunk.tip(s*(.43+.027*digit),.021,z-.032,.018,.019,.128-.026*Math.abs(digit),true);
    }
  }
  // Round nose and broad cheek plates. The neck extends back through
  // the pitch joint so the head remains seated during the high hold.
  const skull=[[-.56,.064,.079,.131],[-.536,.137,.069,.16],[-.467,.161,.064,.164],
    [-.366,.183,.071,.174],[-.265,.218,.061,.204],[-.177,.275,.066,.233],
    [-.09,.312,.055,.235],[.012,.316,.012,.198],[.10,.286,-.075,.14],[.2,.173,-.078,.089]];
  head.loft(light?skull.filter((_,j)=>j!==2&&j!==6):skull,n,
    (v,j,i)=>v<-.66?0x342822:v<-.1?0x989365:hide(v,j,i),.6);
  const chin=[[-.552,.071,.041,.081],[-.515,.131,.026,.076],[-.47,.157,.022,.071],
    [-.36,.179,.018,.076],[-.26,.218,.009,.067],[-.14,.264,-.004,.074],
    [-.03,.281,-.019,.085],[.084,.198,-.042,.068]];
  jaw.loft(light?chin.filter((_,j)=>j!==2&&j!==4&&j!==6):chin,light?6:10,
    (v,j)=>v>.82?0x593e33:v>.1?0x352c20:j%2?0x9e936a:0xc3b68b,.56);
  for(const s of [-1,1]){
    head.loft([[-.221,.026,.17,.209,.082*s],[-.153,.104,.167,.261,.086*s],
      [-.091,.096,.165,.266,.088*s],[-.034,.035,.166,.222,.093*s]],light?4:6,hide);
    head.eye(s,light?6:8);
    if(!light)for(let i=0;i<10;i++){
      const z=-.514+.031*i,j=skull.findIndex(r=>r[0]>z);
      const [a,w,y]=skull[j-1],[b,width,low]=skull[j],k=(z-a)/(b-a);
      head.tip(s*.46*(w+(width-w)*k),y+(low-y)*k+.027,z,.007,.026+.007*Math.cos(i*2.5),0,false);
    }
    head.loft([[-.546,.018,.129,.169,s*.036],[-.524,.044,.134,.184,s*.039],
      [-.49,.021,.14,.163,s*.04]],light?4:6,(v,j)=>j===1&&v>.2?0x171a11:0x424a2d);
  }
  const widths=[.34,.26,.18,.103,.022],heights=[.22,.19,.15,.10,.05];
  const tails=Array.from({length:4},(_,j)=>{
    const tail=skin();
    // Overlap neighbouring joints by a few centimetres. Taper each
    // end inside the next segment so a bend cannot open a light leak.
    const section=(z,scale)=>{
      const k=z/.38,w=widths[j]*(1-k)+widths[j+1]*k,h=heights[j]*(1-k)+heights[j+1]*k;
      const y=.16-.03*(j+k);
      return [z,w*scale,y-h*.42*scale,y+h*.55*scale];
    };
    tail.loft([section(-.04,.81),section(.014,1),section(.344,1),section(j===3?.38:.416,.87)],light?4:6,hide);
    for(let i=0;i<4;i+=light?2:1){
      const z=.053+i*.094,[,w,,hi]=section(z,1);
      for(const side of j<2&&!light?[-1,1]:[0]){
        tail.keel(side*w*.186,hi-Math.abs(side)*.008,z,Math.min(.042,w*.45),.062,.042-.006*j,i===2?0x555d3f:0x404b34);
      }
    }
    return tail.geometry();
  });
  return {trunk:trunk.geometry(),head:head.geometry(),jaw:jaw.geometry(),tails};
}

function alligators(datum,light){
  const t=TANK;
  // Two sunning on the sand, one swimmer along either long side and
  // the animal in the demonstration. Keep the middle of the tank free
  // for its approach, the turn of its tail and the performer.
  const cast=[
    {x:13.7,z:11.09,yaw:0,y:.035,mood:'bask'},
    {x:15.1,z:20.5,yaw:180,y:.035,mood:'bask'},
    {x:13.85,z:13.38,yaw:0,y:t.water-.22,mood:'swim'},
    {x:15.9,z:18.22,yaw:180,y:t.water-.22,mood:'swim'},
    {mood:'held'},
  ];
  const parts=pieces(light);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.57});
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
      const held=g.mood==='held' ? heldPose(time) : null;
      const animal=held ?? g;
      const [e,n]=at(animal.x,animal.z);
      const k=i*1.7;
      // Heading in the plan frame: yaw 0 faces +x (east along the stands).
      const swim=g.mood==='swim' ? .18*Math.sin(time*.25+k) : 0;
      const bearing=planYaw+(animal.yaw*Math.PI/180)+swim;
      const bob=g.mood==='swim' ? .03*Math.sin(time*1.3+k) : 0;
      base.makeTranslation(e,datum+animal.y+bob,-n).multiply(r.makeRotationY(-bearing));
      trunk.setMatrixAt(i,base);
      // The performer and the held animal share a single clock and pose.
      const lift=held ? held.lift : g.mood==='bask' ? .05 : .02;
      const gape=held ? held.gape : g.mood==='bask' ? .32*Math.max(0,Math.sin(time*.18+k))**6 : 0;
      chain.copy(base).multiply(m.makeTranslation(0,.17,-1.15)).multiply(r.makeRotationX(lift));
      head.setMatrixAt(i,chain);
      jaw.setMatrixAt(i,m.copy(chain).multiply(r.makeRotationX(-gape)));
      // The tail: a travelling wave, a thrash when held.
      const amp=held ? held.amp : g.mood==='swim' ? .28 : .06;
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
  const service={stops:[],cars:()=>[],hold(){},get showTime(){return time;},get showDatum(){return datum;},update(dt){
    if(!Number.isFinite(dt) || dt<=0)return;
    time+=Math.min(dt,1);
    pose();
  }};
  return {service,meshes};
}
