/** The fair's Illinois Central and inland yards. Steel heads sit above a
 * repeating sleeper and ballast surface. No rolling stock or 1904 shoreline. */
import * as THREE from 'three';

function bedTexture(spec) {
  const width=256, height=128, pixels=new Uint8Array(width*height*4);
  const [length,breadth]=spec.tie_m;
  for (let y=0;y<height;y++) {
    for (let x=0;x<width;x++) {
      const dx=Math.abs((x+.5)/width-.5)*spec.pitch_m;
      const dy=Math.abs(((y+.5)/height*8)%1-.5)*spec.tie_m[2];
      const tie=dx<length/2 && dy<breadth/2;
      const grain=((x*1151+y*391+x*y*7)%47)-23;
      const shade=tie ? grain*.44 : grain;
      const tint=tie ? [87,67,51] : [95,89,83];
      const i=(y*width+x)*4;
      for (let c=0;c<3;c++) pixels[i+c]=tint[c]+shade;
      pixels[i+3]=255;
    }
  }
  const texture=new THREE.DataTexture(pixels,width,height);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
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

export function railYards(spec,ground,confidence,detail) {
  const bed=[],uv=[],rails=[],cinders=[];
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
      last={point,t};
    }
  }
  function mesh(name,positions,params,coords) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    if (coords) geo.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
    geo.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3).fill(1),1));
    geo.computeVertexNormals();
    // Aerial views lose centimetre-scale depth separation at the far end
    // of the yard. Give each layer its own depth bias, in surface order.
    const order={cinders:1,ties:2,steel:3}[name];
    const material=new THREE.MeshStandardMaterial({
      side:THREE.DoubleSide,polygonOffset:true,
      polygonOffsetUnits:-order,polygonOffsetFactor:-order*.15,...params,
    });
    if (material.map) material.addEventListener('dispose',()=>material.map.dispose());
    confidence?.patch(material);
    const piece=new THREE.Mesh(geo,material);
    piece.name='context:fair:railway:'+name;
    piece.receiveShadow=true;
    return piece;
  }
  return [mesh('cinders',cinders,{color:0x625c55,roughness:1}),
    mesh('ties',bed,{map:bedTexture(spec),roughness:1},uv),
    mesh('steel',rails,{color:0x706a66,roughness:.55,metalness:.25})];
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
