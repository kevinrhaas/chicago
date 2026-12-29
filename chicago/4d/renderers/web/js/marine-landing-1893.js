// SPDX-License-Identifier: GPL-3.0-or-later
// Plate 52: a black gondola, high ends and a framed passenger shelter.
// Plate 67: the longer open boats have a continuous pale awning. The
// individual craft positions are reconstructed.
import * as THREE from 'three';

const wood='#976e46', oak='#654933', dark='#322920', trim='#eadcb8', green='#38514a';

// Half of the centre bay sets the gangboard axis at both landings.
export const launchBoardingOffset=length=>length*.69/12;

// Both the lake study and the inland register use this hull. Local -Z is
// forward. Map through world for the two different scene conventions.
export function drawBoat(g,world,yaw,water,light,{length,width,launch,moor,doubleSided=false,working=false}) {
  const face=(color,...pts)=>g.quad(...pts.reverse().map(world),color);
  const box=(x,z,w,d,b,t,color)=>g.box(world([x,(b+t)/2,z]),[w,t-b,d],color,yaw);
  const rod=(a,b,r0,r1,color)=>g.rod(world(a),world(b),r0,r1,color,light?4:6,false);
  const sheet=(c,...pts)=>{
    face(c,...pts);
    if(!doubleSided)face(c,...pts.reverse());
  };
  // T-4772. The planking, dark sewn edge and rub rail are reconstructed.
  // Keep the original side profile and floor level. Fit boards to the
  // changing beam of the hull, without a second surface for their seams.
  const boards=light ? [wood,'#af8050',wood] :
    ['#875e3f',wood,'#ad8055','#91663e','#b28458',wood,'#875e3f'];
  const count=light?12:24;
  const rail=launch?wood:dark;
  const h=launch ? .77 : .37;
  // Narrow the section to a post at either end. The gondola has a
  // much sharper kick to its gunwale and a curved prow.
  function row(side,t,k,rise) {
    const widthAt=.025+(width*.5-.025)*Math.pow(1-Math.pow(Math.abs(t),launch?3:2),.72);
    return [side*widthAt*k,water+rise+(launch ? .24 : 1.06)*Math.pow(t,8),t*length/2];
  }
  for(let i=0;i<count;i++) {
    const t=i*2/count-1,s=(i+1)*2/count-1;
    for (const side of [-1,1]) {
      const a=side===1?t:s,b=side===1?s:t;
      const strake=(c,y0,y1,k0,k1)=>{
        face(c,row(side,a,k0,y0),row(side,b,k0,y0),row(side,b,k1,y1),row(side,a,k1,y1));
      };
      strake(launch?'#692f23':dark,-.52,.065,.45,.82);
      // Build the painted stripe into the skin. An offset strip previously
      // hovered clear at the beam and fought the paint at the stems.
      const scale=y=>1-.18*(h-y)/(h-.065);
      const body=launch?trim:dark;
      strake(body,.065,h-.13,.82,scale(h-.13));
      strake(launch?green:trim,h-.13,h-.095,scale(h-.13),scale(h-.095));
      strake(body,h-.095,h,scale(h-.095),1);
      strake(rail,h,h+.036,1,1);
      strake(launch?'#b18356':dark,h+.036,h+.06,1,.91);
      strake(oak,h+.06,.16,.91,.69);
    }
    const plank=(j,z)=>row(1,z,.69*(2*j/boards.length-1),.16);
    for(let j=0;j<boards.length;j++) {
      face(boards[j],plank(j,t),plank(j+1,t),plank(j+1,s),plank(j,s));
    }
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
        rod(a,b,.021,.021,oak);
      }
    }
  }
  // Form the awning over transverse bows. Valances hang off both
  // edges, with a dark hem following the cutouts in plate 52.
  const hem=launch ? .026 : .046, binding=launch?green:dark;
  const bays=launch?6:2;
  const span=launch?2*bays*launchBoardingOffset(length):3.25,w=width*(launch ? .414 : .43);
  const cap=span/2+.27,top=water+(launch?2.58:1.57);
  const roof=(t,z)=>[w*t,top+.19*(1-t*t),z];
  const panels=light?4:8;
  const rim=(t,end)=>roof(t,end*(cap+(launch ? .28*(1-t*t) : 0)));
  for(let i=0;i<panels;i++) {
    const t=2*i/panels-1,u=2*(i+1)/panels-1;
    face(trim,rim(t,-1),rim(u,-1),rim(u,1),rim(t,1));
    if(!doubleSided)face('#aa8c68',rim(t,1),rim(u,1),rim(u,-1),rim(t,-1));
    // Match the rounded end of a launch roof in plate 67. Gondolas
    // have a single arch across each end, edged like the side cloth.
    for(const end of [-1,1]) {
      const endCloth=(v,hem)=>{
        const [x,y,z]=rim(v,end);
        const depth=launch ? .115+.068*((v===t?i:i+1)%2) : .42-.25*(1-v*v);
        return [x,y-depth+hem,z];
      };
      sheet(trim,rim(t,end),rim(u,end),endCloth(u,hem),endCloth(t,hem));
      sheet(binding,endCloth(t,hem),endCloth(u,hem),endCloth(u,0),endCloth(t,0));
    }
  }
  for(const side of [-1,1]) {
    // Line up the outboard supports with the narrowing gunwales.
    for(let i=0;i<=bays;i++) {
      const z=(i/bays-.5)*span;
      const foot=row(side,z*2/length,.96,h+.02);
      // The bows sit beneath the cloth. Stop the struts within the bow.
      const head=roof(.86*side,z);
      if(!light)head[1]-=.044;
      rod(foot,head,.04,.031,rail);
      if(!light && side===1)for(let j=0;j<panels;j++) {
        const a=2*j/panels-1;
        const rib=t=>[t*(w-.022),roof(t,z)[1]-.044,z];
        rod(rib(a),rib(a+2/panels),.032,.032,oak);
      }
      if(i===bays || (moor && side===moor.side && i===bays/2))continue;
      const seat=z+span/(2*bays),len=span/bays-.06;
      box(side*w*.58,seat,w*.25,len-.1,water+.15,water+.43,oak);
      box(side*w*.58,seat,w*.49,len,water+.43,water+.5,wood);
      if(!light) {
        box(side*w*.78,seat,.04,len,water+.5,water+.82,oak);
        for(const y of [.54,.71])box(side*(w*.78-.024),seat,.036,len,water+y,water+y+.078,wood);
      }
    }
    const lobes=launch?18:3,steps=launch?(light?2:5):(light?4:8);
    for(let i=0;i<lobes;i++) for(let j=0;j<steps;j++) {
      const p=(k,h)=>{
        const t=k/steps,z=cap*(2*(i+t)/lobes-1);
        const cut=Math.sin(Math.PI*t);
        const depth=launch ? .115+.073*cut : .42-.29*cut;
        return [side*w,h==null?top:top-depth+h,z];
      };
      sheet(trim,p(j),p(j+1),p(j+1,hem),p(j,hem));
      sheet(binding,p(j,hem),p(j+1,hem),p(j+1,0),p(j,0));
    }
  }
  if(moor) {
    // Steps from the raised gangboard to the inset floor, in the
    // open seating bay. Keep the centre aisle free.
    const bay=launchBoardingOffset(length);
    for(let i=0;i<3;i++) {
      const x=moor.side*(width/2-.36-i*.25),t=water+.93-(i+1)*(.93-.16)/4;
      box(x,bay,.25,1.12,water+.16,t-.04,oak);
      box(x,bay,.25,1.14,t-.04,t,wood);
    }
  }
  if(launch)return;
  // Raised metal nose and counter at the stern. A pair of oars lie
  // across rests on opposite sides of the passenger shelter.
  const end=length/2;
  const blade=(y,z)=>[0,water+y,z-end];
  sheet('#b9b9ac',blade(1.32,.07),blade(1.39,-.06),blade(1.96,-.11),blade(1.91,.04));
  sheet(trim,blade(1.91,.04),blade(1.96,-.11),blade(2.14,-.24),blade(2.06,.055));
  rod([0,water+1.37,end-.01],[0,water+1.78,end+.13],.055,.018,dark);
  for(const side of [-1,1]) {
    const foot=row(side,.58*side,.95,h+.03);
    const rest=[foot[0],water+.85,foot[2]];
    rod(foot,rest,.05,.034,oak);
    // T-4434: a worked gondola's after oar is her gondolier's (fair-boats-1893.js), not laid in its rest.
    if(working&&side>0)continue;
    const oar=(t,b=0)=>[rest[0]+side*1.56*t+b,rest[1]-.87*t,rest[2]+1.94*t-.8*side*b];
    rod(oar(-.52),oar(.78),.026,.042,wood);
    sheet(wood,oar(.72,-.035),oar(.72,.035),oar(1,.096),oar(1,-.096));
  }
}

// Slender glints and broken dark bands around the hulls. The terrain owns the water.
export function waterGlints(at,boats,level,light) {
  const vertices=[], colors=[], motion=[];
  const slabs=light?5:11;
  for (const {x,z,length,width,wake,moor,ripples=true} of boats) for (const side of [-1,1]) {
    // T-4407: a launch under way draws its wake as a mesh of its own, shown only with way on.
    if (ripples) for (let i=0;i<slabs;i++) {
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
  const near=new THREE.Vector3();
  function update(dt,camera) {
    if (!(dt>0)) return;
    clock+=dt;
    // T-4407: a boat that moves carries its ripples in its own frame; measure from where it is.
    const centre=mesh.matrixWorld ? near.copy(geometry.boundingSphere.center).applyMatrix4(mesh.matrixWorld) : geometry.boundingSphere.center;
    if (camera?.position?.isVector3 && camera.position.distanceToSquared(centre)>220*220) return;
    for (let i=0;i<pos.count;i+=6) {
      const drift=.18*Math.sin(motion[i]+1.6*clock);
      for (let j=i;j<i+6;j++) pos.setX(j,vertices[3*j]+drift);
    }
    pos.needsUpdate=true;
  }
  return {mesh,update};
}
