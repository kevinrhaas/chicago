// SPDX-License-Identifier: GPL-3.0-or-later
// Gibbs's one-storey ranges. HABS IL-1062 photo 061344p shows the
// recessed central doors, tall lights and fretwork against the sky.
// The 1895 survey supplies the returns and yards. See STONY-ISLAND-MASSING.md.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { lettering } from './fair-signs-1893.js';

const pixel = 15.24/295; // metres per pixel on Sanborn 1895, volume 16, sheet 10
const numbers = [218,216,214,212,210,208,206,204,202,5702,5704,5706,5708];
const wood = ['#69543d','#4e574a','#724837','#635748','#485650'];
const boards = ['#957557','#9d8362','#a4896b','#927451'];
const glass = ['#657479','#455d67','#5c6869','#4c6065'];
const shadow='#302922', lead='#585552', brass='#c59752';

function front(g, w, h, i, light) {
  const paint=wood[i%5], trim=i%3 ? '#c8ac80':'#c3ad8f';
  const block=(x,y,z,a,b,c,color)=>g.box([x,y,z],[a,b,c],color);
  const mid=w/2, half=.65+(i%3)*.06;
  const depth=.65+.11*(i%4);
  // Fascia over paired display lights. The two inner returns reveal the
  // depth of each doorway. The light reflected in the glazing is estimated.
  block(mid,h-.34,.14,w-.02,.68,.3,paint);
  block(mid,h-.33,-.022,w-.28,.35,.042,trim);
  block(mid,h-.025,-.02,w-.014,.112,.26,paint);
  block(mid,h-.594,-.041,w-.042,.079,.188,trim);
  const top=h-.68, sill=.36;
  for (const s of [-1,1]) {
    const outer=mid+s*(mid-.091), inner=mid+s*half;
    const x=(outer+inner)/2, span=Math.abs(outer-inner);
    block(x,(top+sill)/2,.112,span,top-sill,.074,glass[(i+(s+1)/2)%4]);
    block(x,.15,.096,span,.454,.173,paint);
    block(x,sill,.047,span,.077,.237,trim);
    block(inner,(top+sill)/2,depth/2,.061,top-sill,depth,glass[(i+1)%4]);
    block(inner,.17,depth/2,.126,.372,depth,paint);
    for (const u of [inner,outer]) {
      block(u,top/2,.017,.151,top,.174,paint);
      block(u,.18,.014,.194,.36,.208,trim);
      if (!light) {
        block(u,top-.072,.01,.196,.144,.218,trim);
        block(u,top*.5,-.077,.043,top-.44,.028,trim);
      }
    }
    if (!light) {
      block(x,.198,-.002,span-.29,.165,.045,shadow);
      block(x,.196,-.027,span-.37,.114,.021,paint);
      // Diagonal sheen and a dark band beneath the eave give each light depth.
      const left=x-span/2+.086, right=x+span/2-.086;
      g.quad([left,1.92,.072],[right,2.25,.072],[right,top,.072],[left,top,.072],'#879391','#475057');
    }
  }
  block(mid,1.49,depth+.054,2*half,3,.12,shadow);
  block(mid,1.41,depth-.022,2*half-.14,2.51,.068,paint);
  block(mid,1.69,depth-.061,2*half-.34,1.69,.022,'#374951');
  block(mid,.47,depth-.062,2*half-.39,.39,.037,trim);
  block(mid,.067,depth/2,2*half,.176,depth,boards[i%4]);
  block(mid,2.76,depth-.037,2*half-.16,.226,.028,'#879292');
  if (!light) {
    block(mid+.49,1.21,depth-.1,.065,.255,.056,brass);
    block(mid,1.72,depth-.089,2*half-.28,.045,.051,trim);
  }
  // Only the period address goes on the fascia. No tenant is identified.
  const number=String(numbers[i]);
  lettering((color,...points)=>g.quad(...points.map(([x,y,z])=>[w-x,y,z]),color),
    number,mid,h-.46,-.047,number.length*.231,.259,shadow,'roman');

  // The pierced triangular crown rises above a level spindle rail.
  const stroke=(x,y,X,Y,r,color=paint)=>g.rod([x,y,.06],[X,Y,.06],r,r,color,5,false);
  const apex=h+.98;
  for (const s of [-1,1]) {
    const a=mid+s*(mid-.092), b=mid+s*1.19;
    block(a,h+.343,.06,.148,.74,.179,paint);
    block(a,h+.73,.06,.22,.079,.247,trim);
    stroke(b,h,mid,apex,.062);
    stroke(a,h+.532,mid,h+.532,.043);
    for (let j=1; j<7; j++) {
      const x=a+(mid+s*.493-a)*j/7;
      stroke(x,h,x,h+.53,.026);
      if(!light) block(x,h+.25,.06,.079,.135,.067,paint);
    }
    if (light) continue;
    // Open scrolls diminish toward the center of the paired brackets.
    for (const [u,y,r] of [[.204,.251,.192],[.607,.136,.104],[.089,.651,.075]]) {
      let prev;
      for (let k=0;k<=14;k++) {
        const theta=Math.PI*k/5.5, radius=r*(1-k/21);
        const p=[mid+s*(u+radius*Math.cos(theta)),h+y+radius*Math.sin(theta)];
        if(prev)stroke(...prev,...p,.017,trim);
        prev=p;
      }
    }
  }
}

// Coordinates are local to each street front. +X goes along the sequence of
// doors, +Z into the lot, and the Stony Island sequence turns 90 degrees.
export function gibbsShops(shops,ground,material,light) {
  if (shops.masses.length!==numbers.length) throw new Error('Check the two Gibbs ranges against sheet 10');
  const pieces=[], footprints=[];
  const title='The 1895 plan and the later HABS photograph guide this reconstruction. The July 1893 finish, signs and rear buildings are estimates.';
  function place(g, pose, plan, id, label) {
    const mesh=new THREE.Mesh(g.geometry(),material);
    mesh.name='context:fair:'+id;
    mesh.position.copy(pose.position);
    mesh.rotation.y=pose.angle;
    mesh.updateMatrix();
    mesh.castShadow=!light;
    mesh.receiveShadow=true;
    const pts=plan.map(([x,z])=>{
      const p=new THREE.Vector3(x,0,z).applyMatrix4(mesh.matrix);
      return [p.x,-p.z];
    });
    mesh.geometry.computeBoundingBox();
    footprints.push({id,pts,top:mesh.position.y+mesh.geometry.boundingBox.max.y});
    pieces.push({mesh,owner:{...shops,id,label,note:title}});
  }
  shops.masses.forEach((m,i)=>{
    const turn=i>=9;
    const [width,d]=turn?[m.d,m.w]:[m.w,m.d];
    const inset=i===0?6*pixel:0, w=width-inset;
    const angle=(180-m.bearing_deg-(turn?90:0))*Math.PI/180;
    const position=new THREE.Vector3(-width/2+inset,0,-d/2)
      .applyAxisAngle(new THREE.Vector3(0,1,0),angle)
      .add(new THREE.Vector3(m.e,ground(m.e,m.n),-m.n));
    const g=sculpture(), h=m.height_m;
    // On the alley end of 218 the street line starts six pixels east
    // of the survey box and the rear corner is 52 pixels to its west.
    const left=0, rear=i===0?-58*pixel:0;
    const plan=[[left,0],[w,0],[w,d],[rear,d]];
    const wall=wood[(i+2)%wood.length];
    const y=h-.39;
    g.quad([left,y,0],[rear,y-.29,d],[w,y-.29,d],[w,y,0],lead);
    for (let j=1;j<4;j++) {
      const [x,z]=plan[j], [u,v]=plan[(j+1)%4];
      const a=x===w?w-.012:x+.012, b=u===w?w-.012:u+.012;
      g.quad([a,-.16,z],[b,-.16,v],[b,y-v/d*.29,v],[a,y-z/d*.29,z],wall);
    }
    front(g,w,h,i,light);
    if (i===0) {
      // The two detached rear sheds share 218's local orientation.
      // Survey origin for their offsets is the front corner (3624,488).
      const sheds = [
        [[3539,1017],[3800,1017],[3800,1076],[3528,1076]],
        [[3924,1014],[4037,1014],[4037,1076],[3924,1076]],
      ];
      sheds.forEach((points,k)=>{
        const outline=points.map(([x,z])=>[(x-3624)*pixel,(z-488)*pixel]);
        const shed=sculpture();
        const roof=outline.map(([x,z],j)=>[x,j<2?2.79:2.42,z]);
        shed.quad(...roof.slice().reverse(),lead);
        for(let j=0;j<4;j++){
          const [x,,z]=roof[j], [u,,v]=roof[(j+1)%4];
          shed.quad([x,-.08,z],[u,-.08,v],roof[(j+1)%4],roof[j],boards[2]);
        }
        const [lo] = outline, length=outline[1][0]-lo[0];
        for (let j=0;j<(k?1:2);j++) {
          const x=lo[0]+(j+.5)*length/(k?1:2);
          shed.box([x,1.07,lo[1]],[2.24,2.2,.12],shadow);
          for (const s of [-1,1]) {
            shed.box([x+s*.54,1.06,lo[1]-.06],[1.047,2.09,.056],wood[k+1]);
            if(!light)shed.rod([x+s,.14,lo[1]-.1],[x,2.01,lo[1]-.1],.05,.05,boards[2],4,false);
          }
        }
        place(shed,{angle,position},outline,shops.id+':shed'+(k+1),'Rear shed on 57th Street');
      });
    }
    // The corner shop also presents its long wall to Stony Island.
    if (i===8) {
      g.box([w,3.219,d/2],[.193,.604,d],wood[3]);
      for (let j=0;j<4;j++) {
        const z=1.48+2.63*j;
        g.box([w+.046,1.62,z],[.145,2.47,2.21],boards[j]);
        g.box([w+.124,1.68,z],[.031,2.18,1.99],glass[j]);
        g.box([w+.15,1.68,z],[.046,2.21,.062],wood[3]);
        g.box([w+.151,.498,z],[.14,.12,2.27],boards[1]);
      }
    }
    if (i<6 || i>=10) {
      const x=(rear+w)/2;
      g.box([x,1.12,d+.016],[1.09,2.27,.065],shadow);
      g.box([x,1.078,d+.052],[.93,2.17,.041],boards[i%4]);
      if (!light) for(let k=0;k<4;k++) {
        g.box([x-.312+.208*k,1.053,d+.08],[.016,2.1,.019],wall);
      }
    }
    // Timber walk laid across the storefront, with tight joints between planks.
    function walk(x,z,span,length) {
      g.box([x+span/2,.019,z+length/2],[span,.13,length],shadow);
      const count=Math.ceil(span/(light?.44:.206));
      for(let j=0;j<count;j++) {
        g.box([x+span*(j+.5)/count,.107,z+length/2],[span/count-.007,.049,length],boards[(i+3*j+Math.floor(j/4))%4]);
      }
    }
    walk(left,-2.08-(i<6?.207:0),w-left,2.08+(i<6?.207:0));
    if(i===8)walk(w,-2.08,2.08,d+2.08);
    place(g,{angle,position},plan,shops.id+':'+(i+1),numbers[i]+(turn?' Stony Island Avenue':' 57th Street'));
  });
  return {pieces,footprints};
}
