// SPDX-License-Identifier: GPL-3.0-or-later
// Plate 52: a black gondola, high ends and a framed passenger shelter.
// Plate 67: the longer open boats have a continuous pale awning. The
// relative position of the two boats and the landing is reconstructed.
import * as THREE from 'three';
import { lettering } from './fair-signs-1893.js';

const wood='#976e46', oak='#654933', dark='#322920', trim='#eadcb8', green='#38514a';
const craft=[
  {x:-40.18,z:1.7,length:14.8,width:3.07,launch:true,moor:{side:1,x:-37.85,z:2,span:6.93,y:.33+.72}},
  {x:-50,z:-8,length:10.8,width:1.44,launch:false},
];

export function cafeFrame(part) {
  const [,rear,a,b]=part.pts;
  return (x,z)=>[0,1].map(i=>a[i]+(b[i]-a[i])*x/38.1+(rear[i]-a[i])*z/21.87);
}

export function marineLanding({at,face,box,datum,decks,light}) {
  // The 1893 terrace stands 1.525 m above the basin. Keep the decks,
  // gunwales and float on that same relative datum.
  const water=-1.525, low=water+.72;
  const ramp=x=>low+(x+35)*(.13-low)/14;
  const [e,n]=at(0,0), [u,v]=at(0,1), [p,q]=at(1,0);
  const det=(p-e)*(v-n)-(q-n)*(u-e);
  const heightAt=(east,north)=>datum+ramp(((east-e)*(v-n)-(north-n)*(u-e))/det);
  function deck(id,a,b,c,d,h,heightAt) {
    const pts=[[a,c],[b,c],[b,d],[a,d]].map(t=>at(...t));
    decks.push({id:'marine_cafe:'+id,pts,y:datum+h,heightAt});
  }
  // Start just clear of the Fisheries promenade. The deck follows the
  // bank down to a timber float. The landing does not lead onto a boat.
  deck('head',-21,-11,1,5,.13);
  deck('ramp',-35,-21,1,5,low,heightAt);
  deck('float',-38,-35,-5,9,low);
  for(const [a,b,c,d,h] of [[-21,-11,1,5,()=>.13],[-35,-21,1,5,ramp],[-38,-35,-5,9,()=>low]]) {
    const pt=(x,z,y=0)=>[x,h(x)+y,z];
    const count=light?1:Math.ceil((b-a)*3.2);
    for(let i=0;i<count;i++) {
      const x=a+(b-a)*i/count,t=a+(b-a)*(i+1)/count;
      face(i%2?wood:'#b49165',pt(x,c),pt(t,c),pt(t,d),pt(x,d));
    }
    for (const [x,z,r,s] of [[a,c,b,c],[b,c,b,d],[b,d,a,d],[a,d,a,c]]) {
      if (x===r && (x===-21 || x===-35)) continue;
      face(oak,pt(x,z,-.29),pt(r,s,-.29),pt(r,s),pt(x,z));
    }
  }
  for(const [a,b] of [[-5,1],[5,9]]) {
    face(oak,[-35,low-.29,a],[-35,low-.29,b],[-35,low,b],[-35,low,a]);
  }
  for (const z of [1.1,4.9]) for (let i=0;i<=7;i++) {
    const x=-21-i*2;
    box(x,z,.17,.17,-2.6,ramp(x)+.56,oak,trim);
  }
  for(const z of [-4.93,-2,1,5,8.93]) for (const x of [-37.85,-35.16])
    box(x,z,.23,.23,-3.48,low+.53,oak,trim);
  // The canopy marks the place to wait. The blades leave a through
  // opening down the middle, including under the lake-facing sign.
  for(const x of [-17.6,-12.4]) for (const z of [1.23,4.77]) box(x,z,.15,.15,.09,3.06,green);
  for (const z of [.69,5.31]) {
    const a=[-18,2.93,z], b=[-12,2.93,z], c=[-12,3.91,3], d=[-18,3.91,3];
    const panel=z<3?[a,b,c,d]:[d,c,b,a];
    face(green,...panel);
    face(trim,...panel.reverse());
  }
  const sign=(color,...pts)=>face(color,...pts.map(([x,y,z])=>[-12.28-z,y,3+x]));
  sign(green,[-1.86,2.43,0],[1.86,2.43,0],[1.86,3,0],[-1.86,3,0]);
  if (!light) lettering(sign,'BOATS',0,2.55,-.018,1.98,.34,trim);

  // The waterline bends around the south side of the approach. Short
  // groups of reeds follow the wet edge, leaving the slip itself clear.
  const bank=[[-28.5,-2],[-22.7,-10],[-17.2,-18],[-13.5,-25],[-12.6,-31]];
  for(let i=1;i<bank.length;i++) {
    const [a,b]=bank[i-1], [c,d]=bank[i];
    const count=light?10:32;
    for(let j=0;j<count;j++) {
      const t=(j+.5)/count, angle=(j+i*7)*2.4;
      const x=a+(c-a)*t+.39*Math.sin(angle), z=b+(d-b)*t;
      const h=.61+.25*Math.sin(1.7*x)+.18*Math.cos(2.6*z);
      for(let k=0;k<(light?3:7);k++) {
        const u=Math.cos(angle+k*2.4),v=Math.sin(angle+k*2.4);
        const p=[x-.064*v,water-.42,z+.064*u], q=[x+.064*v,water-.42,z-.064*u];
        const r=[x+.31*u,water+h*(1+k*.06),z+.31*v];
        face(k%2?'#786d38':'#556539',p,q,r);
        face('#607439',r,q,p);
      }
    }
  }

  drawBoats({face,box,water,light},craft);
}

export function drawBoats({face,box,water,light},boats) {
  for (const {x,z,length,width,launch,moor} of boats) {
    const count=light?10:24;
    const rail=launch?wood:dark;
    const h=launch ? .77 : .37;
    // Narrow the section to a post at either end. The gondola has a
    // much sharper kick to its gunwale and a curved prow.
    function row(side,t,k,rise) {
      const widthAt=.025+(width*.5-.025)*Math.pow(1-Math.pow(Math.abs(t),launch?3:2),.72);
      return [x+side*widthAt*k,water+rise+(launch ? .24 : 1.06)*Math.pow(t,8),z+t*length/2];
    }
    for(let i=0;i<count;i++) {
      const t=i*2/count-1,s=(i+1)*2/count-1;
      for (const side of [-1,1]) {
        const a=side===1?t:s,b=side===1?s:t;
        const strake=(c,y0,y1,k0,k1)=>{
          face(c,row(side,a,k0,y0),row(side,b,k0,y0),row(side,b,k1,y1),row(side,a,k1,y1));
        };
        strake(launch?'#692f23':dark,-.52,.065,.45,.82);
        strake(launch?trim:dark,.065,h,.82,1);
        strake(rail,h,h+.06,1,.91);
        strake(oak,h+.06,.16,.91,.69);
        if(!light) strake(launch?green:trim,h-.13,h-.095,.97,.986);
      }
      face(oak,row(-1,t,.69,.16),row(1,t,.69,.16),row(1,s,.69,.16),row(-1,s,.69,.16));
    }
    for (const side of [-1,1]) {
      const t=side;
      face(rail,row(side,t,.45,-.52),row(-side,t,.45,-.52),
        row(-side,t,.91,h+.06),row(side,t,.91,h+.06));
      if (moor) {
        // A sagging line between the gunwale and each end post.
        const start=row(moor.side,t*.75,1,h), end=[moor.x,water+moor.y,moor.z+side*moor.span];
        function rope(u) {
          const p=start.map((v,i)=>v+(end[i]-v)*u);
          p[1]-=.54*u*(1-u);
          return p;
        }
        for(let j=0;j<6;j++) {
          const a=rope(j/6),b=rope((j+1)/6);
          const offset=([x,y,z])=>[x,y+.036,z];
          face(dark,a,b,offset(b),offset(a));
          face(dark,b,a,offset(a),offset(b));
        }
      }
    }
    const span=launch?10.25:3.25,w=launch?2.54:1.24,top=water+(launch?2.58:1.57);
    const bays=launch?6:2;
    for(let i=0;i<=bays;i++) for(const side of [-1,1]) {
      const v=z+(i/bays-.5)*span;
      box(x+side*w*.43,v,.065,.07,water+.16,top,rail);
      if(i<bays && !light) box(x+side*w*.32,v+span/(2*bays),w*.24,span/bays-.07,water+.23,water+.49,wood);
    }
    for(const side of [-1,1]) {
      const a=x+side*w/2,f=z-span/2-.27,g=z+span/2+.27;
      const A=[a,top,f],B=[a,top,g],C=[x,top+.19,g],D=[x,top+.19,f];
      const panel=side>0?[A,B,C,D]:[D,C,B,A];
      face(trim,...panel);
      face(oak,...panel.reverse());
      box(a,z,.041,span+.54,top-.15,top,launch?trim:dark);
    }
  }
}

// Slender glints and broken dark bands around the moored hulls. No
// scripted departures or moving visitors. The terrain owns the water.
export function hullRipples(part,level,light) {
  return waterGlints(cafeFrame(part),craft,level,light);
}

export function waterGlints(at,boats,level,light) {
  const vertices=[], colors=[], motion=[];
  const slabs=light?5:11;
  for (const {x,z,length,width,wake,moor} of boats) for (const side of [-1,1]) {
    for (let i=0;i<slabs;i++) {
      const t=i*1.84/slabs-.92;
      const r=.5*width*(1-t*t)+.37;
      for (let k=0;k<(moor?.side===side?1:3);k++) {
        const phase=i*1.8+side*3+k*2.5;
        const a=x+side*(r+k*.42), b=z+t*length*.5;
        const size=length/slabs*(.29+.16*Math.sin(phase));
        const c=new THREE.Color(k===0?'#302f24':k===1?'#a2ac91':'#d7cfac');
        function put(u,v) {
          const [e,n]=at(a+side*u,b+v);
          vertices.push(e,level+.024,-n);
          colors.push(c.r,c.g,c.b);
          motion.push(phase);
        }
        put(0,-size);put(k ? .074 : .26,0);put(0,size);
        put(0,-size);put(0,size);put(-.12,.09);
      }
    }
    // Short, broken diverging wakes behind the craft depicted in transit.
    if(wake)for(let i=0;i<slabs;i++) {
      const u=i/slabs, phase=i*.7+side;
      const start=length*.31+u*7;
      const r=width*.45+u*3.6+.07*Math.sin(phase*3.71);
      function put(t,b) {
        const [e,n]=at(x+side*(r+t*.47+b),z+start+t);
        vertices.push(e,level+.027,-n);
        colors.push(.78,.82,.71);
        motion.push(phase);
      }
      const l=(3.6+.82*Math.sin(phase))/slabs, breadth=(1-u)*.14+.035;
      put(-l,0);put(0,breadth);put(l,0);
      put(-l,0);put(l,0);put(0,-breadth);
    }
  }
  const geometry=new THREE.BufferGeometry();
  const pos=new THREE.Float32BufferAttribute(vertices,3);
  geometry.setAttribute('position',pos);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,
    opacity:.39,depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='context:fair:marine-ripples';
  mesh.frustumCulled=true;
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.3;
  pos.setUsage(THREE.DynamicDrawUsage);
  let clock=0;
  function update(dt,camera) {
    if (!(dt>0)) return;
    clock+=dt;
    if (camera?.position?.isVector3 && camera.position.distanceToSquared(geometry.boundingSphere.center)>220*220) return;
    for (let i=0;i<pos.count;i+=6) {
      const drift=.18*Math.sin(motion[i]+1.6*clock);
      for (let j=i;j<i+6;j++) pos.setX(j,vertices[3*j]+drift);
    }
    pos.needsUpdate=true;
  }
  return {mesh,update};
}
