// SPDX-License-Identifier: GPL-3.0-or-later
// Plate 52: a black gondola, high ends and a framed passenger shelter.
// Plate 67: the longer open boats have a continuous pale awning. The
// individual craft positions are reconstructed.
import * as THREE from 'three';

const wood='#976e46', oak='#654933', dark='#322920', trim='#eadcb8', green='#38514a';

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
