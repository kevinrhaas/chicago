// SPDX-License-Identifier: GPL-3.0-or-later
// Eight metres in the walk's survey frame. RGB stores the surface colour in
// linear light. A fourth channel carries *only* the continuous mineral
// grain, so the second scale cannot introduce another set of joints.
//
// T-4417. Higinbotham's Report of the President (p. 215) lists the fair's
// roads and walks as "beach, brick, asphalt, plank, macadam". The courts and
// basin terraces are smooth sheet asphalt, swept pale and sanded; the avenues
// and the Midway macadam; the garden walks gravel; the gutter border brick;
// the sidewalks outside the fence plank. Trodden earth is where crowds cut
// corners and in the neighbourhood's lanes and dooryards. Colours, patch
// sizes and board widths are estimates (L-1893-walk-surfaces-4417).
// The older stone finishes remain for any caller that still names them.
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

// Base value, warm-cool hue, and the strength of each texture component.
const recipes = {
  asphalt:{value:176,hue:3,stain:34,cloud:14,grit:18,fleck:.04,height:.18,rough:.9},
  macadam:{value:190,hue:9,stain:24,cloud:18,grit:30,fleck:.16,height:.5,rough:.97},
  gravel:{value:184,hue:13,stain:30,cloud:16,grit:34,fleck:.22,height:.62,rough:.98},
  path:{value:211,hue:17,stain:30,cloud:24,grit:26,fleck:.06,height:.48,rough:.98},
  worn:{value:150,hue:16,stain:40,cloud:22,grit:24,fleck:.08,height:.55,rough:1},
  edging:{value:150,hue:30,stain:18,cloud:10,grit:14,fleck:.03,height:.3,rough:.95},
  plank_ns:{value:150,hue:7,stain:22,cloud:8,grit:10,fleck:0,height:.3,rough:.93},
  plank_ew:{value:150,hue:7,stain:22,cloud:8,grit:10,fleck:0,height:.3,rough:.93},
};

export function finish1893(finish,light,material) {
  const size=light?128:256, length=size*size;
  const recipe=recipes[finish];
  const stone=!recipe;
  const columns=finish==='edging'?12:8, rows=finish==='court'?8:12;
  let seed=1893+columns*rows+finish.charCodeAt(0)+finish.length*7;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
  const stains=field(5,rand), veins=field(19,rand), grit=field(61,rand);
  const shades=Float32Array.from({length:columns*rows},rand);
  const tint=Float32Array.from({length:columns*rows},rand);
  // Boards run across the walk: 52 boards of about 15 cm in eight metres.
  const plank=finish.startsWith('plank'), across=finish==='plank_ew';
  const boards=Float32Array.from({length:52},rand);
  // Sheet asphalt is laid and patched in rectangles. A few darker, fresher
  // patches with crisp edges break the swept surface.
  const patches=finish==='asphalt'?Array.from({length:7},()=>[rand()+.5,rand()+.5,.03+.05*(rand()+.5),.02+.04*(rand()+.5)]):[];
  const data=new Uint8ClampedArray(4*length);
  const height=new Float32Array(length);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const u=(x+.5)/size,v=(y+.5)/size,k=y*size+x;
    const dust=stains(u,v), grain=grit(u,v), cloud=veins(u,v);
    const sand=rand();
    let value, hue, alpha, h;
    if (stone) {
      const b=v*rows,j=Math.floor(b),a=u*columns+(j%2)*.5,i=Math.floor(a);
      const slab=j*columns+i%columns;
      const fleck=sand<-.467?-34:sand>.474?26:0;
      const dist=Math.min(Math.abs(a-Math.round(a))/columns,Math.abs(b-Math.round(b))/rows)*8;
      const edge=finish!=='path'?Math.max(0,1-(dist+.017*grain+.009*sand)/(light?.066:.041)):0;
      const dirt=finish!=='path'?Math.max(0,1-dist/.131)*(.6+cloud):0;
      hue=tint[slab]*15+cloud*10;
      value=211+dust*30+cloud*24+grain*26+fleck+shades[slab]*36+sand*29-edge*69-dirt*19;
      alpha=128+grain*96+cloud*68+dust*99+sand*75+fleck;
      h=grain*.25+sand*.14+fleck*.007-edge;
    } else {
      // Loose aggregate shows single stones: pale limestone and dark chips.
      const chip=sand<-.5+recipe.fleck/2?-1:sand>.5-recipe.fleck/2?1:0;
      value=recipe.value+dust*recipe.stain+cloud*recipe.cloud+grain*recipe.grit+chip*30+sand*16;
      hue=recipe.hue+dust*8;
      h=(grain*.5+sand*.3+chip*.4)*recipe.height;
      if (plank) {
        const along=across?v:u, row=(across?u:v)*52, r=Math.floor(row), f=row-r;
        // Each board weathers on its own. Grain streaks run along it and
        // the gaps between boards are dark.
        const streak=Math.sin(along*Math.PI*2*(38+11*boards[r])+boards[(r+7)%52]*40)*.5;
        const gap=Math.max(0,1-Math.min(f,1-f)/.07);
        const nail=Math.abs(((along*8)%1.333)-.6)<.012&&Math.abs(f-.5)<.3;
        value=recipe.value+boards[r]*44+streak*14+dust*recipe.stain+grain*recipe.grit-gap*80-(nail?40:0);
        hue=recipe.hue+boards[(r+3)%52]*10;
        h=streak*.25-gap*.8+grain*.1;
      } else if (finish==='edging') {
        // Brick: soft red-brown with a few overburnt headers.
        hue=recipe.hue+tint[(x*7+y*3)%tint.length]*6;
      }
      for (const [pu,pv,pw,ph] of patches) {
        const du=Math.abs(((u-pu+1.5)%1)-.5), dv=Math.abs(((v-pv+1.5)%1)-.5);
        if (du<pw&&dv<ph) { value-=24; h-=.05; }
        else if (du<pw+.002&&dv<ph+.002) { value-=38; h-=.2; }
      }
      alpha=128+grain*96+cloud*68+dust*99+sand*75+chip*20;
    }
    data[4*k]=value+hue;
    data[4*k+1]=value;
    data[4*k+2]=value-hue*1.6;
    data[4*k+3]=alpha;
    height[k]=h;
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
  material.roughness=recipe?recipe.rough:finish!=='path'?.86:.98;
  const worn=finish==='worn';
  if (worn) {
    // Fade only the outer rim of trodden ground into the turf. The rim
    // vertices carry 0 and the solid core 1 (fair-walks.js). Ragged by the
    // grain channel, so no straight polygon edge shows on the lawn.
    material.customProgramCacheKey=()=>'fair-worn-1893';
  }
  material.onBeforeCompile=shader=>{
    if (worn) {
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nattribute float fairEdge;\nvarying float vFairEdge;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvFairEdge=fairEdge;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nvarying float vFairEdge;');
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.a = opacity;
      float dust = texture2D(map, mat2(.27, .13, -.13, .27)*vMapUv).a - .5;
      float grit = texture2D(map, mat2(4.3,-3.1,3.1,4.3)*vMapUv).a - .5;
      diffuseColor.rgb *= 1.035 + dust*vec3(.41,.47,.54) + grit*.54;
      ${worn?`if (vFairEdge < .55 + .9*dust + .35*grit) discard;`:''}
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .26*dust + .08*grit, .68, 1.);
    `);
  };
}
