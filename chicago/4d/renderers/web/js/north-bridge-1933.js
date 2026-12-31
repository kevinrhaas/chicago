import { walkBias } from './paving-depth-1933.js';
import { photoStore } from './photo-stores-1933.js';
import { venetianCounter } from './venetian-counters-1933.js';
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
  // T-4435: the walks lie 82 mm over the levelled grade, so a deck 130 mm
  // over it stood 48 mm proud of the paving (more where the Science apron
  // runs out over the falling bank) and showed its dark timber as a step.
  // Sit the planks 8 mm over the walk and ramp each end down to the paving.
  const y = Math.max(...ends.map(p=>ground(...p))) + .09;
  const deck = {id:spec.id, kind:'bridge', y, pts:ring(-half,half)};
  const rails = [];
  const full = detail !== 'light';
  const positions = [], colors = [];
  const unit = new THREE.BoxGeometry().toNonIndexed();
  const v = new THREE.Vector3(), color = new THREE.Color();
  function vertex(x,h,z) {
    const [east,north]=point(x,z);
    positions.push(east,y+h,-north);
    colors.push(color.r,color.g,color.b);
  }
  function quad(a,b,c,d,tint) {
    color.set(tint);
    vertex(...a); vertex(...b); vertex(...c);
    vertex(...a); vertex(...c); vertex(...d);
  }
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
      vertex(u,h+v.y*t*a-v.z*d*b,r);
    }
  }

  // A solid underside, with longitudinal stringers carried on braced pile bents.
  timber(span/2,-.1525,0,span,.295,half*2,0x76533c);
  for (const z of [-1,-.5,0,.5,1]) {
    timber(span/2,-.47,z*(half-.23),span,.34,.32,0x604631);
  }
  for (let i=0;i<=spec.bays;i++) {
    const x = at[1]+(at.at(-2)-at[1])*i/spec.bays;
    timber(x,-.79,0,.46,.3,half*2,0x856246);
    for (const k of [-1,-.5,0,.5,1]) timber(x,-3.6,k*(half-.45),.35,5.4,.35,0x644c39);
    if (full) for (const sign of [-1,1]) {
      // The two braces bear on opposite faces of each 350 mm pile.
      timber(x+sign*.245,-2.05,0,.14,.2,Math.hypot(half*2-.9,2.3),0x927253,
        sign*Math.atan2(2.3,half*2-.9));
    }
  }
  // The Keystone view from the Court of Honor shows close open work
  // below the longitudinal edge girder. Split the diagonals at miters.
  for (const sign of [-1,1]) {
    timber(span/2,-.457,sign*(half-.052),span,.33,.102,0xb89874);
    const bay=(at.at(-2)-at[1])/spec.bays;
    for(let i=0;i<spec.bays;i++){
      const a=at[1]+i*bay,b=a+bay,z=sign*(half-.45);
      if (spec.id==='science_bridge_1933') {
        // Leave one bay for the guide's trips through both lagoons.
        // Retain the main pile bents and the continuous stringers over
        // the channel. The opening's position is inferred.
        if(i===Math.floor(spec.bays/2))continue;
        timber(a+bay/2,-3.6,z,.31,5.4,.35,0x604631);
      }
      if(!full)continue;
      for(const dir of [-1,1]){
        const p=z+dir*.235, h=x=>-2.12+dir*2.38*((x-a)/bay-.5);
        let x=a;
        for(const u of [...at.filter(t=>t>a+.001&&t<b-.001),b]){
          const lo=h(x)-.112, hi=h(u)-.112;
          for (const r of [-.06,.06]){
            const q=[[x,lo,p+r],[u,hi,p+r],[u,hi+.224,p+r],[x,lo+.224,p+r]];
            quad(...(r<0 ? q.reverse() : q),0x927253);
          }
          quad([x,lo+.224,p-.06],[x,lo+.224,p+.06],[u,hi+.224,p+.06],[u,hi+.224,p-.06],0x856246);
          quad([x,lo,p+.06],[x,lo,p-.06],[u,hi,p-.06],[u,hi,p+.06],0x604631);
          x=u;
        }
        // The two adjacent lengths meet end to end over each upright.
        if (dir===sign) for (const end of [a,b]) {
          const seat=end+(end===a ? .09 : -.09);
          timber(seat,h(seat),p+dir*.07,.09,.09,.024,0x453a31);
        }
      }
    }
  }
  // Transverse planks meet over the stringers. Close the seams with
  // shallow V cuts, so there are no deep, flickering slits at a distance.
  // The underside is already solid. Only the exposed faces need drawing.
  const tones = [0xb89874,0xc5ad90,0xbfa181,0xb49b7e,0xc1a88a,0xc9b198];
  function board(a,b,i) {
    const l=a+.006, r=b-.006;
    const strip=(x,h,u,k,lo,hi,tint)=>quad([x,h,lo],[x,h,hi],[u,k,hi],[u,k,lo],tint);
    const tone=(i*13+Math.floor(i/7))%tones.length;
    strip(a,-.005,l,0,-half,half,0x977857);
    strip(r,0,b,-.005,-half,half,0x8e7359);
    if (full) {
      const joint=(half-.23)*[-.5,0,.5,0][i%4];
      strip(l,0,r,0,-half,joint-.004,tones[tone]);
      strip(l,0,r,0,joint-.004,joint+.004,0x785d44);
      strip(l,0,r,0,joint+.004,half,tones[(tone+2)%tones.length]);
      // Two small square spike heads astride the butt.
      for (const side of [-1,1]) {
        const x=(a+b)/2, z=joint+side*.065;
        strip(x-.009,.002,x+.009,.002,z-.009,z+.009,0x89705a);
      }
    } else strip(l,0,r,0,-half,half,tones[tone]);
    for (const z of [-half,half]) {
      const [x,u,v,w]=z<0 ? [a,l,r,b] : [b,r,l,a];
      quad([x,-.005,z],[u,0,z],[v,0,z],[w,-.005,z],0x917153);
    }
  }
  // Adjust pitch at each bend so no plank straddles a miter or
  // leaves a short offcut. Keep one board centred on each reach.
  let plank=0;
  for (let k=1;k<at.length;k++) {
    const start=at[k-1], length=at[k]-start;
    const count=2*Math.floor(length/(full ? .46 : .92))+1, pitch=length/count;
    for (let i=0;i<count;i++) board(start+i*pitch,start+(i+1)*pitch,plank++);
  }

  // The Science apron runs out over a descending bank. Close off the
  // openings between the stringers and turn the nosing down to paving.
  for(const end of [0,span]){
    const dir=end?-1:1;
    timber(end+dir*.09,-.50,0,.17,.43,half*2,0x604631);
    timber(end+dir*.082,-.025,0,.164,.065,half*2,0x81969e);
    timber(end-dir*.006,-.068,0,.012,.151,half*2,0x89705a);
    if(full)for(let i=-Math.floor(half);i<=Math.floor(half);i++)
      timber(end+dir*.08,.01,i,.027,.008,.027,0x453a31);
  }

  // T-4435: a bevelled threshold board at each end meets the paving, sampled
  // across the width so a falling bank gets its own slope, never a step.
  for(const end of [0,span]){
    const dir=end?1:-1, steps=Math.ceil(half*2/1.5);
    for(let i=0;i<steps;i++){
      const z0=-half+.16+(half*2-.32)*i/steps, z1=-half+.16+(half*2-.32)*(i+1)/steps;
      const drop=z=>Math.min(-.004,ground(...point(end+dir*.75,z))+.084-y);
      // Wound as the boards are: low x to high x, so the face looks up.
      const [xa,ha,xb,hb]=dir<0?[end-.75,null,end,.002]:[end,.002,end+.75,null];
      const h=(x,hh,z)=>hh??drop(z);
      quad([xa,h(xa,ha,z0),z0],[xa,h(xa,ha,z1),z1],[xb,h(xb,hb,z1),z1],[xb,h(xb,hb,z0),z0],0xa88d6e);
    }
  }

  // A shallow crown on the post cap sheds water. The iron washer
  // seats against the face of each horizontal plank with a raised head.
  function crown(x,z) {
    const corner=(i,r,h)=>[x+[-1,-1,1,1][i]*r,top+h,z+[-1,1,1,-1][i]*r];
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(corner(i,.12,.03),corner(j,.12,.03),corner(j,.073,.056),corner(i,.073,.056),0xf3ead8);
    }
    quad(...[0,1,2,3].map(i=>corner(i,.073,.056)),0xf8f1e1);
  }
  function fastening(x,h,z,side) {
    timber(x,h,z-side*.002,.054,.054,.008,0x453a31);
    const rim=i=>[x+.019*Math.cos(i*Math.PI/3),h-side*.019*Math.sin(i*Math.PI/3),z-side*.006];
    color.set(0x89705a);
    for (let i=0;i<6;i++) {
      vertex(...rim(i)); vertex(...rim(i+1)); vertex(x,h,z-side*.014);
    }
  }
  // The bank path passes across the dry end of the Science Bridge apron.
  const railStart=spec.open_approach_m ?? 0;
  const railLength=span-railStart, railMid=railStart+railLength/2;
  const top = spec.rail_height_m;
  // The 23rd Street illustration resolves the groups but not the fittings.
  // Flared opal lights with projecting shades recall the plaza lamps.
  function standard(x,z) {
    const iron=0x453a31, steel=0x81969e;
    timber(x,top+.12,z,.19,.24,.19,iron);
    timber(x,top+1.155,z,.09,1.85,.09,steel);
    timber(x,top+2.105,z,.91,.07,.10,iron);
    if(full) for(const h of [.25,2.05]) timber(x,top+h,z,.146,.055,.146,steel);
    for (const dx of [-.37,0,.37]) {
      const base=top+2.14+(dx===0?.148:0);
      if(dx===0)timber(x,base-.074,z,.09,.148,.09,iron);
      timber(x+dx,base+.018,z,.17,.036,.17,iron);
      const low=base+.036, high=base+.27;
      const rim=(i,h,r)=>[x+dx+[-1,-1,1,1][i]*r,h,z+[-1,1,1,-1][i]*r];
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        quad(rim(i,low,.08),rim(j,low,.08),rim(j,high,.119),rim(i,high,.119),0xfaedcf);
      }
      timber(x+dx,high+.02,z,.304,.04,.304,steel);
      if(full)timber(x+dx,high+.055,z,.178,.03,.178,iron);
    }
  }
  for (const side of [-1,1]) {
    const z = side*(half-.16);
    rails.push({id:spec.id+':rail:'+side,pts:ring(z-.15,z+.15,railStart),top:y+top});
    timber(railMid,.022,z,railLength,.044,.277,0x694e3c);
    timber(railMid,.127,z,railLength,.166,.29,0x957654);
    // The cap projects over the bolted boards, which run on the
    // walkway side of the uprights. Keep inside the original rail line.
    timber(railMid,top-.081,z-side*.045,railLength,.078,.19,0xd7cdb6);
    timber(railMid,top-.021,z-side*.03,railLength,.042,.24,0xf4edd9);
    for (const h of [.42,.74]) timber(railMid,h,z-side*.112,railLength,.113,.048,0xe6dec9);
    const posts = Math.ceil(railLength/2.65);
    for (let i=0;i<=posts;i++) {
      const x = railStart+.12+(railLength-.24)*i/posts;
      // Clustered lights appear on open reaches of the 23rd Street
      // bridge postcard. Keep the standards over rail posts, clear of shops.
      if(i%8===3 && !(spec.shop_runs??[]).some(([s,a,b])=>s===side && x>a-1&&x<b+1)) standard(x,z);
      timber(x,.21+(top-.252)/2,z,.18,top-.252,.18,0xe2d8c2);
      if (full) {
        if(i>0&&i<posts)timber(x,.246,z,.205,.072,.205,0xc6b9a2);
        timber(x,top+.015,z-side*.03,.24,.03,.24,0xe5d9c2);
        crown(x,z-side*.03);
        for (const h of [.42,.74]) fastening(x,h,z-side*.136,side);
      }
      if(i===0||i===posts){
        // Retain a flush end on the open Science apron, where the path
        // crosses at right angles. The shoe sits within the rail boundary.
        timber(x,.312,z,.223,.204,.235,0x81969e);
        if(full)fastening(x,.312,z-side*.1175,side);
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
      const paint=[0x17767b,0xb44030,0xe3a639,0x325273][start%4];
      const cream=0xf5eacb, metal=0xb7c6c7;
      const part=(dx,h,z,w,t,d,tint)=>timber(x+dx,h,side*(front+z),w,t,d,tint);
      // Keep the shop behind its surveyed line. Leave a half-metre-deep
      // bay between the display backing and the street-side mullions.
      // Complete frontages on straight reaches. The guide specifies
      // the trades but leaves the order along the bridge uncertain.
      const right=spec.id==='venetian_bridge_1933' && side===1;
      const photo=right && ((start===6 && i===10)||(start===169 && i===1));
      const service=photo || (right && start===6 && (i===4||i===5));
      if(!service) part(0,1.65,1.75,width-.01,3.3,2.38,cream);
      part(0,3.48,1.45,width,.36,3.52,paint);
      part(0,3.7,1.45,width,.09,3.62,cream);
      part(0,2.83,-.27,width,.14,.77,cream);
      part(0,2.7,-.61,width,.17,.08,paint);
      // Stepped fascia and shadow under the eaves, after the 1933
      // Keystone approach. Use one continuous color per run.
      part(0,3.105,.245,width-.02,.43,.64,paint);
      part(0,2.91,-.395,width-.01,.044,.60,metal);
      if (!i||i===count-1) {
        const sign=!i?-1:1;
        part(sign*(width/2-.84),3.96,1.46,1.66,.43,3.5,paint);
        part(sign*(width/2-.84),4.2,1.46,1.72,.06,3.58,cream);
      }
      // The reflected sky is on the dark back of the case. Its face
      // remains open to the eye, so goods sit behind the frame without
      // a transparent pass or a second draw for each curved frontage.
      const left=-width/2, door=left+.67, center=.59, caseWidth=width-1.5;
      const glass=[0x52717b,0x456271,0x3c5461][i%3];
      part(door,1.11,.404,1.02,2.10,.32,glass);
      part(door,.036,.263,1.02,.072,.51,metal);
      part(door,.293,.218,1.02,.442,.060,paint);

      part(0,2.455,.336,width-.32,.497,.46,0x86adbc);

      for (const dx of [left+.08,left+1.26,-left-.08]) {
        part(dx,1.43,.284,.16,2.86,.562,cream);
        part(dx,1.37,-.012,.071,2.74,.042,metal);
      }

      part(0,2.188,.242,width-.30,.075,.59,cream);
      part(0,2.69,.266,width-.29,.145,.59,paint);
      if (full) {
        part(door,1.314,.211,.048,1.65,.072,metal);
        part(door+.39,1.04,.134,.038,.34,.042,0xbf9952);
        for (const h of [.91,1.17]) part(door+.39,h,.188,.062,.047,.128,0x89674b);
      }
      if(service) {
        const face=(a,b,c,d,tint)=>quad(...[a,b,c,d].map(([u,h,z])=>[x+u,h,front+z]),tint);
        const bay={part,face,full,center,width:caseWidth,paint,cream,metal};
        if(photo) photoStore(bay,start===169);
        else venetianCounter({...bay,flowers:i===5});
        continue;
      }
      part(center,1.412,.525,caseWidth,1.50,.08,glass);
      part(center,.311,.31,caseWidth,.622,.52,paint);
      part(center,.646,.26,caseWidth,.068,.59,cream);
      part(center,1.673,.044,.063,2.00,.087,metal);
      // Official Guide, pp. 123–124: drug store, gifts, candy and men's
      // furnishings on the concourse. Individual tenants are unknown.
      const display=(start+i)%4, shelf=i%2 ? 1.38 : 1.49;
      part(center,shelf,.298,caseWidth,.04,.384,metal);
      const goods=full ? 6 : 4;
      for (let j=0;j<goods;j++) {
        const u=center+caseWidth*((j+.5)/goods-.5);
        const tint=[0xb44030,0x17767b,0x325273,0xd2a65a,cream][(j+i*2)%5];
        const h=.215+((i+j*3)%5)*.071;
        if(full && display===0) {
          part(u,.68+h/2,.294,.175,h,.174,j%2?0x406852:0x985329);
          part(u,.68+h+.041,.294,.08,.082,.08,metal);
          part(u,.68+h*.48,.20,.132,.091,.015,cream);
        } else if(full && display===1) {
          for(let k=0;k<3+j%3;k++)
            part(u,.724+k*.088,.303,.43,.088,.248,k%2?cream:tint);
        } else {
          part(u,.68+h/2,.307,caseWidth*.104,h,.255,tint);
          if(full)part(u,.68+h*.5,.175,.053,h,.018,cream);
        }
        if(!full||(i+j)%3===0)continue;
        const rise=.18+((2*i+j)%4)*.051;
        part(u,shelf+.02+rise/2,.282,.264,rise,.19,j%2?paint:cream);
        part(u,shelf+.04+rise,.282,.292,.04,.209,metal);
      }
    }
  }
  unit.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(.5),1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91,...walkBias});
  applyFairFinish(geometry, material, spec.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = 'context:fair:'+spec.id;
  mesh.receiveShadow = mesh.castShadow = true;
  const streets=path.slice(1).map((b,i)=>({a:path[i],b,width_m:spec.width_m,name:spec.label}));
  return {mesh,deck,rails,streets:spec.ends_m ? streets :
    [{a:ends[0],b:ends[1],width_m:spec.width_m,name:spec.label}]};
}
