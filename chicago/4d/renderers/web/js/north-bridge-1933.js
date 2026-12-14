import { applyFairFinish } from './fair-materials-1933.js';
/** Lagoon bridges. Local x follows the walk from the mainland, z runs to the right. */
import * as THREE from 'three';

export function lagoonBridge(spec, ground, confidence, detail) {
  // x is distance along the centreline. Offset both edges of each turn
  // through the same miter, so the timber, rail and deck meet without cracks.
  const axis = spec.axis;
  const extend = (a,b,m) => {
    const factor=m/Math.hypot(a[0]-b[0],a[1]-b[1]);
    return a.map((v,i)=>v+(v-b[i])*factor);
  };
  const ends = spec.ends_m ?? [extend(axis[0],axis[1],spec.apron_m[0]),
    extend(axis.at(-1),axis.at(-2),spec.apron_m[1])];
  const path=[ends[0],...axis,ends[1]];
  const at=[0], normals=[];
  for (let i=1;i<path.length;i++) {
    const de=path[i][0]-path[i-1][0], dn=path[i][1]-path[i-1][1];
    const d=Math.hypot(de,dn);
    normals.push([dn/d,-de/d]);
    at.push(at.at(-1)+d);
  }
  const offsets=path.map((_,i)=>{
    const [a,b]=normals[Math.max(i-1,0)], [c,d]=normals[Math.min(i,normals.length-1)];
    const scale=1+a*c+b*d;
    return [(a+c)/scale,(b+d)/scale];
  });
  const x0=0, x1=at.at(-1), span=x1, half=spec.width_m/2;
  function point(x,z) {
    let i=1;
    while (i<at.length-1 && at[i]<x) i++;
    const u=(x-at[i-1])/(at[i]-at[i-1]);
    return [0,1].map(k=>(path[i-1][k]+offsets[i-1][k]*z)*(1-u)+(path[i][k]+offsets[i][k]*z)*u);
  }
  function ring(a,b,start=x0,end=x1) {
    const xs=[start,...at.filter(x=>x>start&&x<end),end];
    return [...xs.map(x=>point(x,a)),...xs.reverse().map(x=>point(x,b))];
  }
  const y = Math.max(...ends.map(p=>ground(...p))) + .13;
  const deck = {id:spec.id, kind:'bridge', y, pts:ring(-half,half)};
  const rails = [];
  const full = detail !== 'light';
  const positions = [], colors = [];
  const unit = new THREE.BoxGeometry().toNonIndexed();
  const v = new THREE.Vector3(), color = new THREE.Color();
  function timber(x,h,z,w,t,d,tint,angle=0) {
    // Split long members at bends before converting the box corners.
    const left=x-w/2, right=x+w/2;
    const cut=at.find(t=>t>left+1e-5 && t<right-1e-5);
    if (cut!==undefined) {
      timber((left+cut)/2,h,z,cut-left,t,d,tint,angle);
      timber((cut+right)/2,h,z,right-cut,t,d,tint,angle);
      return;
    }
    color.set(tint);
    const a = Math.cos(angle), b = Math.sin(angle);
    const pos = unit.getAttribute('position');
    for (let i=0;i<pos.count;i++) {
      v.fromBufferAttribute(pos,i);
      const u = x + v.x*w, r = z + v.z*d*a + v.y*t*b;
      const [east,north]=point(u,r);
      positions.push(east, y+h+v.y*t*a-v.z*d*b, -north);
      colors.push(color.r,color.g,color.b);
    }
  }

  // A solid underside, with longitudinal stringers carried on braced pile bents.
  timber(span/2,-.19,0,span,.22,half*2,0x76533c);
  for (const z of [-1,-.5,0,.5,1]) {
    timber(span/2,-.47,z*(half-.23),span,.34,.32,0x604631);
  }
  for (let i=0;i<=spec.bays;i++) {
    const x = at[1]+(at.at(-2)-at[1])*i/spec.bays;
    timber(x,-.79,0,.46,.3,half*2,0x856246);
    for (const k of [-1,-.5,0,.5,1]) timber(x,-3.6,k*(half-.45),.35,5.4,.35,0x644c39);
    if (full) for (const sign of [-1,1]) {
      timber(x+sign*.26,-2.05,0,.14,.2,Math.hypot(half*2-.9,2.3),0x927253,
        sign*Math.atan2(2.3,half*2-.9));
    }
  }
  // Transverse boarding with staggered butt joints and subtle tone changes.
  // Keep a board (not a joint) on the centre of the span.
  const count = 2 * Math.ceil(span / (full ? .46 : .92)) + 1;
  const pitch = span/count, tones = [0xb69a78,0xc1a785,0xbfa181,0xbba07c,0xc5ab8c];
  for (let i=0;i<count;i++) {
    const split = full ? ((i*7)%5-2)*.82+.25 : half;
    const cuts = full ? [-half,split,half] : [-half,half];
    for (let j=1;j<cuts.length;j++) {
      const lo=cuts[j-1], hi=cuts[j];
      timber(x0+(i+.5)*pitch,-.04,(hi+lo)/2,pitch-.009,.08,hi-lo-.008,
        tones[(i*13+Math.floor(i/7)+j*3)%tones.length]);
    }
  }

  // The bank path passes across the dry end of the Science Bridge apron.
  const railStart=spec.open_approach_m ?? 0;
  const railLength=span-railStart, railMid=railStart+railLength/2;
  const top = spec.rail_height_m;
  for (const side of [-1,1]) {
    const z = side*(half-.16);
    rails.push({id:spec.id+':rail:'+side,pts:ring(z-.15,z+.15,railStart),top:y+top});
    timber(railMid,.105,z,railLength,.21,.29,0x957654);
    timber(railMid,top-.06,z,railLength,.12,.22,0xf4edd9);
    for (const h of [.42,.74]) timber(railMid,h,z,railLength,.105,.09,0xdacfb7);
    const posts = Math.ceil(railLength/2.65);
    for (let i=0;i<=posts;i++) {
      const x = railStart+.1+(railLength-.2)*i/posts;
      timber(x,top/2,z,.18,top,.18,0xe2d8c2);
      if (full) {
        timber(x,top+.028,z,.235,.056,.235,0xf4edd9);
        for (const h of [.42,.74]) timber(x,h,z-side*.096,.044,.044,.014,0x625646);
      }
    }
  }
  // The guide gives 19 feet per frontage. Keep the open reaches between
  // the shaded rows on the two Sanborn sheets clear for views of the water.
  for (const [side,start,end] of spec.shop_runs ?? []) {
    const front=half-3.25;
    // A frontage on the outside of the curve is longer than the same
    // interval on the centreline. Measure against the shop glass.
    const cuts=[start,...at.filter(x=>x>start&&x<end),end];
    const face=cuts.map(x=>point(x,side*front));
    const lengths=[0];
    for (let i=1;i<face.length;i++) {
      lengths.push(lengths[i-1]+Math.hypot(face[i][0]-face[i-1][0],face[i][1]-face[i-1][1]));
    }
    const count=Math.max(1,Math.round(lengths.at(-1)/(spec.shop_front_ft*.3048)));
    const boundary=i=>{
      const d=lengths.at(-1)*i/count;
      let k=1;
      while (k<lengths.length-1 && lengths[k]<d) k++;
      return cuts[k-1]+(cuts[k]-cuts[k-1])*(d-lengths[k-1])/(lengths[k]-lengths[k-1]);
    };
    rails.push({id:spec.id+':booths:'+start,pts:ring(side*front,side*half,start,end),top:y+3.65});
    for (let i=0;i<count;i++) {
      const a=boundary(i), b=boundary(i+1);
      const width=b-a, x=(a+b)/2;
      const paint=[0x17767b,0xb44030,0xe3a639,0x325273][(i+start)%4];
      const cream=0xf5eacb, metal=0xa8a99a;
      const part=(dx,h,z,w,t,d,tint)=>timber(x+dx,h,side*(front+z),w,t,d,tint);
      part(0,1.65,1.48,width-.01,3.3,2.92,cream);
      part(0,3.48,1.45,width,.36,3.52,paint);
      part(0,3.7,1.45,width,.09,3.62,cream);
      part(0,2.83,-.27,width,.14,.77,cream);
      part(0,2.7,-.61,width,.17,.08,paint);
      part(0,1.45,-.025,width-.32,2.38,.09,0x4f7480);
      part(0,2.41,-.079,width-.32,.41,.02,0x87a1a7);
      part(.53,.38,-.095,width-1.55,.42,.13,paint);
      part(.53,.63,-.15,width-1.5,.08,.24,cream);
      for (const dx of [-width/2+1.26,.45,width/2-.16])
        part(dx,1.46,-.10,.078,2.47,.10,metal);
      part(0,2.19,-.12,width-.25,.065,.095,cream);
      if (full) {
        part(-width/2+.99,1.21,-.16,.042,.41,.06,cream);
        for (let j=0;j<6;j++) {
          const h=.21+((i+j*3)%5)*.082;
          part(-1.03+j*.61,.68+h/2,-.106,.36,h,.07,[cream,paint,0xb28a58][(j+i)%3]);
        }
      }
    }
  }
  unit.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(.5),1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91});
  applyFairFinish(geometry, material, spec.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = 'context:fair:'+spec.id;
  mesh.receiveShadow = mesh.castShadow = true;
  const streets=path.slice(1).map((b,i)=>({a:path[i],b,width_m:spec.width_m,name:spec.label}));
  return {mesh,deck,rails,streets:spec.ends_m ? streets :
    [{a:ends[0],b:ends[1],width_m:spec.width_m,name:spec.label}]};
}
