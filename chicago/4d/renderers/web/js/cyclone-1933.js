// The steel coaster of the Koss panorama, on the course Sanborn 3 draws. CYCLONE.md has the
// readings: each hill and turn is set on the line of sight to where the photograph shows it.
import * as THREE from 'three';
import { smoothRuns } from './smooth-normals.js';
import { applyFairFinish } from './fair-materials-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { coasterTrain } from './turns-service-1933.js';

const C=.94051894,S=.33974126;
const en=(x,y)=>[2115.93+x*C+y*S,-4117.57+x*S-y*C];
const steel='#42454a',iron='#30373c',ivory='#f6e8c7',wood='#976742',paint='#aa3324',brass='#d79c47';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const BENTS=124;
const up=V(0,0,1);

// Local x goes lakeward, y down the Midway, z up. From the platform the train climbs the north
// side, drops round the high turn by the lake, runs back along the south side and up round the
// wide loop above the Midway, then weaves inside: the plan's nested ovals and figures of eight.
function track(){
  const path=[
    [-5,-.5,.32],[-5,-3.5,.32],[-4.9,-6.2,.33],[-3.9,-9,.38],[-1.6,-10.4,.62],
    [2,-10.5,2.2],[6.5,-10.5,4.4],[13,-10.5,7.35],[28,-10.5,13],[39,-10.5,17.1],[43.5,-10.5,18.24],
    [48,-10.2,18.15],[55,-8.6,16.6],[60.8,-4.6,14.2],[63.2,1,11.9],[61.4,6.8,9.6],[56.6,10.2,8.4],[51.5,11.2,8],
    [44.5,11.2,9.6],[38,11.2,9.9],[29.5,11.2,5.7],[24.5,11.2,6.9],[18,11.2,11],[11,11.3,13.7],[4.5,11.2,14.8],
    [-3,10.4,14.4],[-9.8,7.6,12.7],[-14,2.2,10.6],[-13.2,-3.8,8.9],[-8,-7.3,7.5],[-1,-7.6,5.9],[8,-7,4.1],
    [16,-4.2,3.1],[23,.4,2.8],[30,4.8,3.4],[37,6.6,4.7],[44,6.4,6],[50,4.4,7.1],[52.4,0,7.4],[50,-4.4,6.9],[43,-6.2,6.2],[36,-5.9,6.1],
    [30,-4,6.5],[23.5,.2,6.7],[17,4,6.1],[10,5.8,7.1],[3,6,8.1],[-3.6,4.8,8.3],[-7.6,.4,8],[-5,-3.8,7],
    [1,-4,5.7],[7,-1.6,4.4],[12,1.6,3],[15.8,5,1.95],[15,8.3,1.4],[10,8.9,1.05],[3,8.9,.62],[-1.6,8.3,.38],[-4.3,5.6,.33],[-5,2.6,.32],
  ];
  const curve=new THREE.CatmullRomCurve3(path.map(p=>V(...p)),true);
  curve.arcLengthDivisions=2048;
  return curve;
}
function bank(p,bend){
  return -Math.atan(.4*bend*THREE.MathUtils.smoothstep(p.z,.35,2.7));
}

// Bake all the steelwork, running boards and lettering into one static mesh.
function model(light){
  const xyz=[],rgb=[],c=new THREE.Color();
  function vertex([x,y],z,tint){
    xyz.push(x,z,y);
    c.set(tint);rgb.push(c.r,c.g,c.b);
  }
  function face(a,b,d,e,tint){
    c.set(tint);
    for(const p of [a,b,d,a,d,e]){xyz.push(p.x,p.z,p.y);rgb.push(c.r,c.g,c.b);}
  }
  function beam(a,b,w,h,tint,axis=up){
    const v=b.clone().sub(a).normalize();
    const across=v.clone().cross(Math.abs(v.dot(axis))>.999?V(0,1,0):axis).normalize();
    const normal=across.clone().cross(v).multiplyScalar(h*.5);
    across.multiplyScalar(w*.5);
    const ring=p=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>p.clone().addScaledVector(across,s).addScaledVector(normal,t));
    const r=ring(a),q=ring(b);
    for(let i=0;i<4;i++)face(r[i],r[(i+1)%4],q[(i+1)%4],q[i],tint);
    face(...r,tint);face(...q,tint);
  }
  function box(x,y,z,w,d,h,tint){beam(V(x-w/2,y,z),V(x+w/2,y,z),d,h,tint);}
  function finish(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3).fill(1),1));
    g.computeVertexNormals();
    smoothRuns(g,[[0,g.getAttribute('position').count,32]]); // T-4447: round parts shade smooth
    return g;
  }
  return {beam,box,face,word:signWriter(0,{vertex,light}),finish};
}

function rails(curve,draw,light,block){
  const {beam,box}=draw;
  const length=curve.getLength(),n=light?224:416;
  const at=s=>curve.getPointAt((s+length)%length/length);
  function frame(s){
    const p=at(s),a=at(s-length/96),b=at(s+length/96);
    const u=b.x-a.x,v=b.y-a.y;
    const bend=Math.tanh(44*(u*(b.y+a.y-2*p.y)-v*(b.x+a.x-2*p.x))/Math.hypot(u,v)**3);
    const tangent=at(s+.73).sub(at(s-.73)).normalize();
    const r=up.clone().cross(tangent).normalize().applyAxisAngle(tangent,bank(p,bend));
    const z=tangent.clone().cross(r);
    return {p,z,pt:(i,h)=>p.clone().addScaledVector(r,i).addScaledVector(z,h)};
  }
  const spans=Array.from({length:n},(_,i)=>frame(i*length/n));
  for(let i=0;i<n;i++){
    const a=spans[i],b=spans[(i+1)%n];
    for(const side of [-1,1]){
      const rail=(offset,y,w,h,tint)=>beam(a.pt(offset*side,y),b.pt(offset*side,y),w,h,tint,a.z);
      rail(.574,-.128,.18,.218,ivory);
      rail(.733,-.45,.115,.249,steel);
      if(!light)rail(.574,-.011,.076,.028,iron);
    }
    beam(a.pt(-.96,-.28),a.pt(.96,-.28),.155,.123,wood,a.z);
    if(a.p.y < -10.3 && a.p.x>1.5 && a.p.x<43){
      beam(a.pt(0,-.142),b.pt(0,-.142),.195,.17,iron,a.z);
      beam(a.pt(-1.25,-.24),b.pt(-1.25,-.24),.57,.1,wood,a.z);
      beam(a.pt(-1.49,.78),b.pt(-1.49,.78),.05,.06,iron,a.z);
      if(i%2===0){
        beam(a.pt(-1.49,-.28),a.pt(-1.49,.78),.06,.06,iron);
        if(!light)beam(a.pt(-1.51,-.3),a.pt(-.89,-.3),.1,.082,steel,a.z);
      }
    }
  }
  // Longitudinal girders carry the track across the path and the lower
  // turnaround. Keep the full footpath clear and don't put a leg through a
  // lower car. Gaps between piers are checked independently in the route test.
  const bents=[];
  for(let i=0;i<BENTS;i++){
    const {p,pt}=frame(i*length/BENTS);
    if(p.z<.91)continue;
    const cap=[pt(-.84,-.58),pt(.84,-.58)];
    const clear=cap.every(q=>{
      // The lakeside walk, then the platform and its way in from the Midway.
      if(Math.abs(q.x-.278*q.y-65.75)<4.06)return false;
      if(q.x>-10.6&&q.x<-3.2&&Math.abs(q.y+.5)<7||q.x<-10&&Math.abs(q.y+.5)<1.7)return false;
      return !spans.some(({p:t})=>t.z+1<q.z && Math.hypot(q.x-t.x,q.y-t.y)<1.37);
    });
    if(!clear)continue;
    beam(cap[0],cap[1],.175,.15,steel);
    const feet=cap.map(({x,y})=>V(x,y,.2));
    for(const k of [0,1]){
      const {x,y}=feet[k];
      box(x,y,.068,.41,.41,.306,'#aca393');
      beam(feet[k],cap[k],.113,.113,steel);
      block(x,y,.45,.45,cap[k].z);
    }
    const tiers=Math.ceil(p.z/4);
    for(let t=0;t<tiers;t++){
      const point=(k,i)=>feet[k].clone().lerp(cap[k],i/tiers);
      if(t)beam(point(0,t),point(1,t),.077,.074,steel);
      if(p.z>1.85){
        beam(point(0,t),point(1,t+1),.073,.065,iron);
        if(!light)beam(point(1,t),point(0,t+1),.066,.056,steel);
      }
    }
    const last=bents.at(-1);
    if(last && i-last.i<=1 && p.z>2.25 && last.z>2.25){
      for(const k of [0,1]){
        const rows=Math.ceil(Math.max(last.z,p.z)/4);
        for(let t=0;t<rows;t++){
          const a=last.feet[k].clone().lerp(last.cap[k],t/rows);
          const b=feet[k].clone().lerp(cap[k],(t+1)/rows);
          beam(a,b,.053,.06,steel);
          if(t)beam(a,feet[k].clone().lerp(cap[k],t/rows),.061,.069,steel);
        }
      }
    }
    bents.push({i,cap,feet,z:p.z});
  }
}

// The station is laid out along its own track, x with the train and y away from the platform,
// then turned a quarter to stand across the Midway end of the ride.
const turned=(x,y)=>[y+5.5,10.5-x];
function station(model,light,setBlock,setDeck){
  const at=p=>V(...turned(p.x,p.y),p.z);
  const beam=(a,b,w,h,tint,axis)=>model.beam(at(a),at(b),w,h,tint,axis);
  const box=(x,y,z,w,d,h,tint)=>beam(V(x-w/2,y,z),V(x+w/2,y,z),d,h,tint);
  const word=(face,...rest)=>model.word({xy:(x,d)=>turned(...face.xy(x,d))},...rest);
  const block=(x,y,w,d,h)=>setBlock(...turned(x,y),d,w,h), deck=(x,y,w,d,h)=>setDeck(...turned(x,y),d,w,h);
  // The pale horizontal canopy below the western turn in the panorama.
  box(11,-11.62,3.31,12.8,5.14,.19,ivory);
  box(11,-11.62,3.44,12.97,5.24,.088,iron);
  box(11,-14.19,3.14,12.8,.08,.175,paint);
  for(const x of [5,8,14,17]){
    for(const y of x===5?[-13.54]:[-9.13,-13.54]){
      box(x,y,1.62,.124,.124,3.32,steel);
      box(x,y,.49,.211,.211,.98,paint);
      beam(V(x,y,2.5),V(x,y < -10 ? y+.69 : y-.69,3.2),.088,.078,ivory);
    }
    box(x,-11.34,3.146,.141,4.57,.15,ivory);
  }
  box(11,-12.55,.219,12.42,2.39,.495,wood);
  box(11,-12.55,.499,12.45,2.42,.09,'#bc8954');
  deck(11,-12.55,12.45,2.42,.544);
  // Two public treads and the platform edge form three 18 cm rises.
  for(let i=1;i<3;i++){
    const h=.544*i/3,y=-14.66+i*.36;
    box(11,y,h/2-.036,2.05,.36,h+.072,wood);
    box(11,y-.155,h-.015,2.05,.05,.03,ivory);
    deck(11,y,2.05,.362,h);
  }
  for(const x of [4.86,17.14]){
    block(x,-12.55,.18,2.45,1.54);
    for(const y of [-11.48,-12.17,-12.92])box(x,y,.99,.06,.05,.99,steel);
    for(const z of [.66,1.5])box(x,-12.55,z,.091,2.33,.083,ivory);
  }
  if(!light)for(let x=4.9;x<17.2;x+=.22)box(x,-12.55,.545,.012,2.42,.006,'#805536');
  for(const start of [4.84,12.08]){
    block(start+2.556,-13.69,5.21,.21,1.56);
    for(let x=start;x<start+5.18;x+=.465)box(x,-13.71,.99,.04,.06,1.01,steel);
    for(const z of [.66,1.5])box(start+2.556,-13.71,z,5.14,.098,.08,ivory);
  }
  box(11,-14.21,3.8,6.21,.145,.96,paint);
  for(const z of [3.33,4.27])box(11,-14.22,z,6.26,.202,.062,brass);
  word({xy:(x,d)=>[11-x,-14.29-d]},'CYCLONE',-2.69,3.49,.636,ivory,{width:5.38,gap:.188,depth:.064});
}

// The dark arch inside the high turn. It stands along the ride, where the panorama shows its
// letters square on, and reads SAFETY COASTER.
function arch(draw){
  const {beam,word}=draw, X=48.6, Y=-3.6, high=x=>14.9-.043*(x-X)**2, half=7.2, n=12;
  for(let i=0;i<n;i++){
    const a=X-half+2*half*i/n, b=X-half+2*half*(i+1)/n;
    for(const h of [0,1.11])beam(V(a,Y,high(a)+h),V(b,Y,high(b)+h),.17,.092,steel);
    if(i%2===0)beam(V(a,Y,high(a)),V(a,Y,high(a)+1.11),.082,.082,steel);
  }
  beam(V(X+half,Y,high(X+half)),V(X+half,Y,high(X+half)+1.11),.082,.082,steel);
  const label='SAFETY COASTER';
  for(let i=0;i<label.length;i++){
    const x=X-(i-6.5)*.98;
    if(label[i]!==' ')word({xy:(s,d)=>[x+.4-s,Y-.1-d]},label[i],0,high(x)+.08,.96,iron,{width:.8,gap:0,depth:.155});
  }
}

// Two wide bench seats in a short painted body, banded upper panels,
// steel axles and flanged wheels. The passenger is in the left front seat.
function carriage(light){
  const draw=model(light);
  const {box,beam}=draw;
  box(0,0,.236,1.24,1.88,.127,iron);
  box(0,0,.31,1.32,1.914,.067,wood);
  for(const z of [-.48,.415]){
    box(0,z,.417,1.142,.542,.154,'#7f4835');
    box(0,z,.52,1.135,.522,.074,'#553228');
    box(0,z+.264,.71,1.146,.105,.503,'#71352c');
    box(0,z+.264,.985,1.149,.119,.06,brass);
    box(0,z-.34,.79,1.204,.047,.052,iron);
    for(const x of [-.56,.56])box(x,z-.34,.588,.041,.052,.419,steel);
    if(!light)for(let i=-4;i<=4;i++)box(.121*i,z+.202,.73,.108,.046,.39,'#844533');
  }
  for(const s of [-1,1]){
    box(0,s*.907,.607,1.342,.093,.524,paint);
    for(const [h,tint] of [[.427,brass],[.741,ivory],[.858,brass]]){
      box(0,s*.961,h,1.368,.019,.041,tint);
      box(s*.676,0,h,.02,1.93,.041,tint);
    }
    box(s*.642,0,.607,.061,1.9,.524,paint);
    box(s*.642,0,.901,.099,1.931,.064,ivory);
    for(const z of [-.663,.664]){
      beam(V(0,z,.14),V(.549*s,z,.14),.081,.081,steel);
      const ring=(x,r,a)=>V(s*x,z+Math.cos(a)*r,.14+Math.sin(a)*r);
      const segments=light?8:14;
      for(let i=0;i<segments;i++){
        const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;
        for(const [x1,r1,x2,r2,color] of [[.506,.14,.632,.14,iron],[.632,.14,.635,.048,steel],[.635,.048,.649,0,brass]]){
          draw.face(ring(x1,r1,a),ring(x2,r2,a),ring(x2,r2,b),ring(x1,r1,b),color);
        }
      }
    }
  }
  return draw.finish();
}

export function addCyclone1933(result,ground,confidence,detail){
  const light=detail==='light';
  const record={id:'cyclone_1933',label:'Cyclone Coaster',confidence:'reconstructed',
    note:'The 1933 guide names the Cyclone. The Sanborn plan shows timber rails on steelwork up to 60 feet high. The crest, lower turns and open framework follow the Koss panorama. The station, course, lettering, colors and running time are estimates. Operation at a specific hour on July 1 is unverified.',
    source_ids:['century_of_progress_1933_official_guide','sanborn_1933_century_progress','koss_century_progress_panorama_1933']};
  const [e,n]=en(...turned(11,-15.06)),datum=ground(e,n);
  const stop={id:'cyclone_1933_gate',name:'Cyclone Coaster entrance',e,n,y:datum+.04};
  const car={id:'cyclone_1933_train',name:record.label,word:'coaster car',seated:true,halfWidth:.69,
    height:1.03,nextStop:stop,body:{length:1.95}};
  let index=0;
  function block(x,y,w,d,h,angle=0){
    const c=Math.cos(angle),s=Math.sin(angle);
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>en(x+(u*w*c-v*d*s)/2,y+(u*w*s+v*d*c)/2));
    result.footprints.push({id:record.id+':'+index++,pts,top:datum+h});
  }
  const draw=model(light),curve=track();
  function deck(x,y,w,d,h){
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>en(x+u*w/2,y+v*d/2));
    (result.decks??=[]).push({id:record.id+':station:'+index++,pts,y:datum+h,kind:'step'});
  }
  station(draw,light,block,deck);
  arch(draw);
  rails(curve,draw,light,block);
  for(let i=0;i<BENTS;i++){
    const a=curve.getPointAt(i/BENTS),b=curve.getPointAt((i+1)/BENTS);
    if(Math.min(a.z,b.z)<2.85)block((a.x+b.x)/2,(a.y+b.y)/2,a.distanceTo(b)+.1,2,Math.max(a.z,b.z)+1,Math.atan2(b.y-a.y,b.x-a.x));
  }
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.67,side:THREE.DoubleSide});
  const geometry=draw.finish();
  applyFairFinish(geometry,material,record.id);
  confidence?.patch(material);
  const piece=new THREE.Mesh(geometry,material);
  const [X,N]=en(0,0);
  piece.position.set(X,datum,-N);
  piece.rotation.y=Math.atan2(S,C);
  piece.name='context:fair:cyclone';
  piece.castShadow=piece.receiveShadow=true;
  result.pieces.push({piece,pick:()=>record});
  const moving=coasterTrain({curve,xy:(x,y)=>en(x,-y),datum,stop,car,bank,geometry:carriage(light),finish:record.id,
    centre:en(24,0),radius:47,seat:[-.27,.35,-.43],tag:'cyclone-cars'});
  for(const mesh of moving.meshes)confidence?.patch(mesh.material);
  result.services.push({...moving,record});
  return [record];
}
