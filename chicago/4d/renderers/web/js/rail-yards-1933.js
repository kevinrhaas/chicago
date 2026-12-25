/** The fair's Illinois Central and inland yards. Steel heads sit above a
 * repeating sleeper and ballast surface. The active motor and trailer run
 * on the east road. See approaches-1933.js for the stationary coaches. */
import * as THREE from 'three';
import {electricService} from './rail-service-1933.js';
import {applySurface1933,GRAVEL} from './ground-materials-1933.js';

// T-4571. One track's width of bed, eight ties long: crushed stone ballast
// with the ties bedded in it. Every stone is drawn once from a seeded roll,
// so the bed carries no lattice; the stones wrap at the tile's edges. The
// ballast is darker with oil and brake dust between the rails and rusty
// beside them. Stone sizes, tones and staining are estimates.
function bedTexture(spec,light) {
  const width=light ? 256 : 512, height=width/2, count=width*height;
  const [length,breadth,spacing]=spec.tie_m, across=spec.pitch_m, along=spacing*8;
  const mx=across/width, my=along/height; // metres per pixel
  let seed=19330601;
  const roll=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const top=new Float32Array(count).fill(-1), tone=new Float32Array(count), tint=new Float32Array(count);
  // 25 to 60 mm stone, packed: the tallest stone at a pixel shows.
  const stones=Math.round(across*along/(.045*.045)*2.2);
  for (let n=0;n<stones;n++) {
    const cx=roll()*across, cy=roll()*along, r1=.014+.02*roll()**1.5, r2=r1*(.6+.4*roll());
    const turn=Math.PI*roll(), c=Math.cos(turn), si=Math.sin(turn), power=1.4+roll();
    const lift=.5+.5*roll(), shade=.8+.36*roll(), warm=.5*(roll()-.5);
    const rx=Math.ceil(r1/mx)+1, ry=Math.ceil(r1/my)+1;
    const px=Math.floor(cx/mx), py=Math.floor(cy/my);
    for (let dy=-ry;dy<=ry;dy++) for (let dx=-rx;dx<=rx;dx++) {
      const ux=(px+dx+.5)*mx-cx, uy=(py+dy+.5)*my-cy;
      const u=(ux*c+uy*si)/r1, v=(uy*c-ux*si)/r2;
      const d=Math.abs(u)**power+Math.abs(v)**power;
      if (d>=1) continue;
      const k=((py+dy)%height+height)%height*width+((px+dx)%width+width)%width;
      const h=lift*Math.sqrt(1-d);
      if (h>top[k]) { top[k]=h; tone[k]=shade*(.82+.18*Math.sqrt(1-d)); tint[k]=warm; }
    }
  }
  // Each tie its own tone and its own slightly ragged edge.
  const ties=Array.from({length:8},()=>({shade:.82+.34*roll(),skew:(roll()-.5)*.03,
    shift:(roll()-.5)*.05,split:roll()<.4 ? roll() : -1}));
  const fibre=Float32Array.from({length:8*64},()=>roll()-.5);
  const pixels=new Uint8Array(count*4);
  for (let y=0;y<height;y++) {
    const v=(y+.5)/height*8, row=Math.floor(v), tie=ties[row];
    for (let x=0;x<width;x++) {
      const k=y*width+x, i=k*4;
      const sx=((x+.5)/width-.5)*across; // metres from the track's centre
      const dx=Math.abs(sx-tie.shift), dy=Math.abs((v-row-.5)*spacing-tie.skew*sx);
      const speck=roll()-.5;
      // Stain: dark between the rails, rust beside each rail, dust beyond.
      const off=Math.abs(Math.abs(sx)-spec.gauge_m/2);
      const oil=Math.max(0,1-Math.abs(sx)/(spec.gauge_m*.42));
      const rust=Math.max(0,1-off/.22);
      let r,g,b;
      if (dx<length/2 && dy<breadth/2) {
        const plate=off<.1;
        // The grain runs the tie's length; a check or two splits the end.
        const line=Math.floor((dy/breadth+.5)*7.99);
        const grain=fibre[row*64+line*8+Math.floor((sx/across+.5)*7.99)]+.6*fibre[(row*64+line+Math.floor((sx/across+.5)*63.9))%512];
        const check=tie.split>=0 && Math.abs(dy/breadth-(tie.split-.5)*.6)<.035 && dx>length/2-.5 ? .55 : 1;
        const edge=Math.min(length/2-dx,breadth/2-dy)<.012 ? .78 : 1;
        const s=tie.shade*(1+.22*grain+.1*speck)*check*edge*(1-.25*oil);
        if (plate) { r=62*s+14*rust; g=53*s+5*rust; b=48*s; }
        else { r=97*s+10*rust; g=76*s+3*rust; b=58*s; }
      } else {
        const stone=top[k]>-1;
        // Deep shadow between stones, and against a tie's side.
        const beside=dx<length/2+.03 && dy<breadth/2+.035 ? .8 : 1;
        const s=(stone ? tone[k]*(1+.1*speck) : .58+.1*speck)*beside*(1-.3*oil);
        r=(124+16*(stone ? tint[k] : 0))*s+22*rust*(stone ? 1 : .5);
        g=120*s+8*rust*(stone ? 1 : .5);
        b=(113-14*(stone ? tint[k] : 0))*s;
      }
      pixels[i]=Math.max(0,Math.min(255,r));
      pixels[i+1]=Math.max(0,Math.min(255,g));
      pixels[i+2]=Math.max(0,Math.min(255,b));
      pixels[i+3]=255;
    }
  }
  const texture=new THREE.DataTexture(pixels,width,height);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.anisotropy=light ? 2 : 8;
  texture.needsUpdate=true;
  return texture;
}

// The map gives a few readings per group. Ease each corner inside the
// three-metre reserve around that polyline. Otherwise the outer rails of
// the 26th Street sidings make abrupt turns at the survey points.
function easedTrack(line,detail) {
  const points=line.map(([x,y])=>new THREE.Vector2(x,y));
  const path=[line[0]];
  for (let i=1;i<points.length-1;i++) {
    const centre=points[i];
    const back=points[i-1].clone().sub(centre);
    const ahead=points[i+1].clone().sub(centre);
    const limit=.42*Math.min(back.length(),ahead.length());
    back.normalize();
    ahead.normalize();
    const bend=back.clone().add(ahead).length();
    if (bend<.035) {
      path.push(line[i]);
      continue;
    }
    // At the midpoint of the quadratic the offset is trim*bend/4.
    const trim=Math.min(limit,11/bend);
    const arc=new THREE.QuadraticBezierCurve(
      centre.clone().addScaledVector(back,trim),centre,
      centre.clone().addScaledVector(ahead,trim));
    for (const p of arc.getPoints(detail==='light' ? 4 : 8)) path.push([p.x,p.y]);
  }
  path.push(line.at(-1));
  return path;
}

// LOC ds.05672 (1933 fair panorama). Chainages run south from the
// north end of the reconstructed IC route. Omit bridge sites, the station
// throat and all places where the schematic yard fans run into this bed.
// Four central roads share these portals. The working electric pair uses
// an outboard contact wire on the lake side. Leave the sidings bare.
function suburbanWire(sections,pitch,ground,light) {
  const vertices=[];
  const runs=[
    [238,1230], [1304,1420],       // 12th to 18th and the station platforms
    [2790,3230],[3330,3430],       // 26th Street fan to 31st
    [3595,3755],[4070,5130],[5380,5460], // south of 31st, clear of Oakwood
  ];
  const up=new THREE.Vector3(0,1,0), east=new THREE.Vector3(1,0,0);
  const quad=(a,b,c,d)=>{
    for (const v of [a,b,c,a,c,d]) vertices.push(v.x,v.y,v.z);
  };
  // Narrow two-sided steel webs. Cross the webs on the primary members
  // so that the silhouette holds up both at eye level and from the air.
  function bar(a,b,width,cross=width>=.1) {
    const axis=b.clone().sub(a).normalize();
    const web=new THREE.Vector3().crossVectors(axis,Math.abs(axis.y)>.97 ? east : up).normalize();
    const strip=offset=>{
      offset.multiplyScalar(width/2);
      quad(a.clone().add(offset),a.clone().sub(offset),b.clone().sub(offset),b.clone().add(offset));
    };
    strip(new THREE.Vector3().crossVectors(axis,web));
    if (cross) strip(web);
  }
  function frame(s) {
    const j=sections.findIndex(p=>p.distance>=s);
    const a=sections[j-1], b=sections[j], t=(s-a.distance)/(b.distance-a.distance);
    const at=(x,h)=>{
      const v=new THREE.Vector3(...a.point(x,0)).lerp(new THREE.Vector3(...b.point(x,0)),t);
      v.y+=h;
      return v;
    };
    const half=2*pitch;
    for (const sign of [-1,1]) {
      const x=sign*half, base=at(x,0);
      base.y=ground(base.x,-base.z);
      bar(base,at(x,8.25),.24);
      if (!light) bar(base,at(x,.43),.5);
      bar(at(x,6.24),at(x-sign*1.32,7.42),.12);
    }
    for (const h of [7.42,8.25]) bar(at(-half,h),at(half,h),.135);
    const bays=light?10:16;
    for (let i=0;i<bays;i++) {
      const x=(i/bays*2-1)*half, next=x+half*2/bays;
      bar(at(x,i%2?8.25:7.42),at(next,i%2?7.42:8.25),.075);
    }
    return [-1.5,-.5,.5,1.5].map(k=>{
      const x=k*pitch, top=at(x,7.08), contact=at(x,5.73);
      bar(top,at(x,7.42),.105);
      bar(top,contact,.035);
      if (!light) {
        for (const h of [7.14,7.22,7.30]) bar(at(x-.1,h),at(x+.1,h),.044);
        bar(at(x+.63,7.42),at(x+.045,5.86),.045);
      }
      return {contact,top};
    });
  }
  for (const [start,end] of runs) {
    let prev=frame(start);
    const spans=Math.ceil((end-start)/58);
    for (let j=1;j<=spans;j++) {
      const next=frame(start+(end-start)*j/spans);
      for (let k=0;k<4;k++) {
        const a=prev[k], b=next[k];
        bar(a.contact,b.contact,.027,true);
        let last=a.top;
        const parts=light?2:4;
        for (let i=1;i<=parts;i++) {
          const t=i/parts, v=a.top.clone().lerp(b.top,t);
          v.y-=1.84*t*(1-t);
          bar(last,v,.021,!light);
          if (i<parts) bar(a.contact.clone().lerp(b.contact,t),v,.016);
          last=v;
        }
      }
      prev=next;
    }
  }
  return vertices;
}

export function railYards(spec,ground,confidence,detail) {
  const bed=[],uv=[],rails=[],cinders=[],main=[];
  // Dark fill continues between the parallel tracks. Keep the 1933 street
  // surfaces visible above the fill at schematic crossings.
  for (const ring of spec.ballast) {
    const contour=ring.map(([x,y])=>new THREE.Vector2(x,y));
    // Long, narrow triangles can cut through a change in the terrain.
    const drape=(a,b,c)=>{
      const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a);
      const edge=Math.max(ab,bc,ca);
      if (edge>48*48) {
        const [x,y,z]=edge===ab ? [a,b,c] : edge===bc ? [b,c,a] : [c,a,b];
        const mid=x.clone().lerp(y,.5);
        drape(x,mid,z);
        drape(mid,y,z);
      } else {
        for (const {x,y} of [a,b,c]) cinders.push(x,ground(x,y)+.022,-y);
      }
    };
    for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(contour,[])) {
      drape(contour[a],contour[b],contour[c]);
    }
  }
  for (const [index,group] of spec.groups.entries()) {
    const {count}=group;
    const line=easedTrack(group.line,detail);
    const half=count*spec.pitch_m/2;
    const normals=line.slice(1).map(([e,n],i)=>{
      const de=e-line[i][0], dn=n-line[i][1];
      const length=Math.hypot(de,dn);
      return [dn/length,-de/length,length];
    });
    let last=null, distance=0;
    for (let i=0;i<line.length;i++) {
      const [e,n]=line[i];
      const prev=normals[Math.max(i-1,0)], next=normals[Math.min(i,normals.length-1)];
      const divisor=1+prev[0]*next[0]+prev[1]*next[1];
      const dx=(prev[0]+next[0])/divisor, dn=(prev[1]+next[1])/divisor;
      if (i) distance+=prev[2];
      const point=(across,lift)=>{
        const x=e+dx*across, z=n+dn*across;
        return [x,ground(x,z)+.087+index*.003+lift,-z];
      };
      const t=distance/(spec.tie_m[2]*8);
      if (last) {
        const strip=(out,a,b,lift)=>{
          const p=last.point(a,lift), q=last.point(b,lift), r=point(b,lift), s=point(a,lift);
          out.push(...p,...q,...r,...p,...r,...s);
        };
        strip(bed,-half,half,0);
        uv.push(0,last.t,count,last.t,count,t,0,last.t,count,t,0,t);
        for (let j=0;j<count;j++) for (const side of [-1,1]) {
          const [width,height]=spec.rail_m;
          const head=side*(spec.gauge_m+width)/2 + (j+.5)*spec.pitch_m-half;
          const a=head-width/2, b=head+width/2;
          strip(rails,a,b,height);
          if (detail!=='light') for (const edge of [a,b]) {
            const p=last.point(edge,0),q=point(edge,0),r=point(edge,height),s=last.point(edge,height);
            rails.push(...p,...q,...r,...p,...r,...s);
          }
        }
      }
      if (!index && group.name==='Illinois Central' && count===6) main.push({point,distance});
      last={point,t};
    }
  }
  function mesh(name,positions,params,coords) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    if (name==='steel' && detail!=='light') {
      // Each rail starts with a polished head quad and two oxidized sides.
      const color=new Uint8Array(positions.length);
      for (let i=0;i<color.length;i+=54) {
        color.fill(255,i,i+18);
        for (let j=i+18;j<i+54;j+=3) { color[j]=127; color[j+1]=76; color[j+2]=53; }
      }
      geo.setAttribute('color',new THREE.BufferAttribute(color,3,true));
      params.vertexColors=true;
    }
    if (coords) geo.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
    geo.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
    geo.computeVertexNormals();
    // Aerial views lose centimetre-scale depth separation at the far end
    // of the yard. Give each layer its own depth bias, in surface order.
    const order={cinders:1,ties:2,steel:3}[name]??0;
    const material=new THREE.MeshStandardMaterial({
      side:THREE.DoubleSide,polygonOffset:order>0,
      polygonOffsetUnits:-order,polygonOffsetFactor:-order*.15,...params,
    });
    if (material.map) material.addEventListener('dispose',()=>material.map.dispose());
    confidence?.patch(material);
    // T-4451: the cinder bed between and beside the tracks, as loose stone.
    if (name==='cinders') applySurface1933(material,{layer:GRAVEL,light:detail==='light',wear:true,strength:.9,crack:0,seam:0,oil:.25});
    // T-4571: a slow change of tone and a second, finer grain in the world's
    // own metres, so one track's bed does not read as the next one's copy.
    if (name==='ties') applySurface1933(material,{layer:GRAVEL,light:detail==='light',strength:.3,relief:.6,rough:.3,broad:.22});
    const piece=new THREE.Mesh(geo,material);
    piece.name='context:fair:railway:'+name;
    piece.receiveShadow=true;
    return piece;
  }
  const pieces=[mesh('cinders',cinders,{color:0x625c55,roughness:1}),
    mesh('ties',bed,{map:bedTexture(spec,detail==='light'),roughness:1},uv),
    mesh('steel',rails,{color:0x979591,roughness:.43,metalness:.36})];
  if (main.at(-1)?.distance>=5460) {
    const wire=suburbanWire(main,spec.pitch_m,ground,detail==='light');
    pieces.push(...electricService(main,spec,ground,confidence,detail));
    pieces.push(mesh('catenary',wire,{color:0x3c3935,roughness:.78,metalness:.19}));
  }
  return pieces;
}

/** The 1904 swatches are reusable approximations of the surfaces. Keep
 * plain-colour fallbacks for headless checks and unavailable image files. */
export async function prairieSurfaces(meshes) {
  const surfaces=[
    ['streets','pbr/roadway/sheet_asphalt',4],
    ['south-side-sidewalks','pbr/walk/portland_cement_walk',3.048],
    ['railway:cinders','rail/ground/trodden_cinders',4],
  ];
  const loader=typeof document==='undefined' ? null : new THREE.TextureLoader();
  const base=loader && (await import('./scene-loader.js')).resolveBases().assetBase;
  await Promise.all(surfaces.map(async ([name,dir,span])=>{
    const {geometry,material}=meshes.find(m=>m.name==='context:fair:'+name);
    if (name==='south-side-sidewalks') {
      material.polygonOffset=true;
      material.polygonOffsetUnits=-1;
      material.polygonOffsetFactor=-.45;
    }
    const position=geometry.getAttribute('position');
    const uv=new Float32Array(position.count*2);
    for (let i=0;i<position.count;i++) {
      uv[i*2]=position.getX(i)/span;
      uv[i*2+1]=-position.getZ(i)/span;
    }
    geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    if (!loader) return;
    const file=dir.slice(dir.lastIndexOf('/')+1)+'_basecolor_web.jpg';
    const url=new URL('textures/prairie_1904_'+dir+'/'+file,base);
    const map=await loader.loadAsync(url.href).catch(()=>null);
    if (!map) return;
    map.colorSpace=THREE.SRGBColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.anisotropy=4;
    material.color.set(0xffffff);
    material.map=map;
    material.needsUpdate=true;
    material.addEventListener('dispose',()=>map.dispose());
  }));
}
