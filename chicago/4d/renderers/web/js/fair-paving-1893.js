// SPDX-License-Identifier: GPL-3.0-or-later
// Eight metres in the walk's survey frame. RGB stores the stone colour in
// linear light. A fourth channel carries *only* the continuous mineral
// grain, so the second scale cannot introduce another set of joints.
import * as THREE from 'three';

function field(n, rand) {
  const values = Float32Array.from({length:n*n},rand);
  const mix = (a,b,t) => a+(b-a)*t*t*(3-2*t);
  return (u,v) => {
    const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y);
    const a=j*n,b=(j+1)%n*n,r=(i+1)%n;
    return mix(mix(values[a+i],values[a+r],x-i),mix(values[b+i],values[b+r],x-i),y-j);
  };
}

export function finish1893(finish,light,material) {
  const size=light?128:256, length=size*size;
  const stone=finish!=='path', columns=finish==='edging'?12:8, rows=finish==='court'?8:12;
  let seed=1893+columns*rows+finish.charCodeAt(0);
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
  const stains=field(5,rand), veins=field(19,rand), grit=field(61,rand);
  const shades=Float32Array.from({length:columns*rows},rand);
  const tint=Float32Array.from({length:columns*rows},rand);
  const data=new Uint8ClampedArray(4*length);
  const height=new Float32Array(length);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const u=(x+.5)/size,v=(y+.5)/size,k=y*size+x;
    const b=v*rows,j=Math.floor(b),a=u*columns+(j%2)*.5,i=Math.floor(a);
    const slab=j*columns+i%columns;
    const dust=stains(u,v), grain=grit(u,v), cloud=veins(u,v);
    const sand=rand(), fleck=sand<-.467?-34:sand>.474?26:0;
    // Worn arrises collect grit. Resolve a joint even when its width
    // projects to less than one texel on the smaller atlas.
    const dist=Math.min(Math.abs(a-Math.round(a))/columns,Math.abs(b-Math.round(b))/rows)*8;
    const edge=stone?Math.max(0,1-(dist+.017*grain+.009*sand)/(light?.066:.041)):0;
    const dirt=stone?Math.max(0,1-dist/.131)*(.6+cloud):0;
    const hue=stone?tint[slab]*15+cloud*10:dust*17;
    // The narrow seam is integrated in the shader. Keep this atlas wash
    // shallow so a distant court reads pale, as in Official Views 26 / 28.
    const value=211+dust*30+cloud*24+grain*26+fleck+
      (stone?shades[slab]*36+sand*29-edge*69-dirt*19:sand*77);
    data[4*k]=value+hue;
    data[4*k+1]=value;
    data[4*k+2]=value-hue*1.6;
    data[4*k+3]=128+grain*96+cloud*68+dust*99+sand*75+fleck;
    height[k]=stone?grain*.25+sand*.14+fleck*.007-edge:grain*.48+sand*.41;
  }
  const normal=new Uint8ClampedArray(length*4);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const k=y*size+x;
    normal[4*k]=128+74*(height[y*size+(x+size-1)%size]-height[y*size+(x+1)%size]);
    normal[4*k+1]=128+74*(height[(k+length-size)%length]-height[(k+size)%length]);
    normal[4*k+2]=normal[4*k+3]=255;
  }
  function texture(bytes) {
    const map=new THREE.DataTexture(new Uint8Array(bytes.buffer),size,size);
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.generateMipmaps=true;
    map.minFilter=THREE.LinearMipmapLinearFilter;
    map.magFilter=THREE.LinearFilter;
    map.anisotropy=light?2:4;
    map.needsUpdate=true;
    material.addEventListener('dispose',()=>map.dispose());
    return map;
  }
  material.map=texture(data);
  material.normalMap=texture(normal);
  material.normalScale.setScalar(light?.56:.78);
  // Swept patches on hard paving catch a little more light than loose
  // aggregate. Tie sheen to the existing dust field, not a repeating decal.
  material.roughness=stone?.86:.98;
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.a = opacity;
      float dust = texture2D(map, mat2(.27, .13, -.13, .27)*vMapUv).a - .5;
      float grit = texture2D(map, mat2(4.3,-3.1,3.1,4.3)*vMapUv).a - .5;
      diffuseColor.rgb *= 1.035 + dust*vec3(.41,.47,.54) + grit*.54;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .26*dust + .08*grit, .68, 1.);
    `);
  };
}
