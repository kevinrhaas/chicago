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
  edging:{value:168,hue:9,stain:18,cloud:10,grit:14,fleck:.03,height:.3,rough:.95},
  plank_ns:{value:150,hue:7,stain:22,cloud:8,grit:10,fleck:0,height:.3,rough:.93},
  plank_ew:{value:150,hue:7,stain:22,cloud:8,grit:10,fleck:0,height:.3,rough:.93},
};

// T-4621. The walkthrough audit of 2026-12-24 (93-07): "plaza paving is featureless
// near-white with soft blotches: no joints, gravel or wear. The Midway is plain sand."
// The eight-metre texture has three centimetres to a texel, so underfoot it was a blur.
// Two things are added in the fragment, in the walk's own metres:
//  - the aggregate itself at the size it was laid: the broken stone of the macadam's
//    wearing course, the pebbles of a gravel walk, the sand swept over sheet asphalt.
//    Each stone has its own tone and the fines between them are darker; it fades out
//    where a stone is smaller than a pixel, so nothing crawls in the distance;
//  - the tread: where the crowd is thickest (the crowd's own busy places, TROD, which
//    repeat fair-throng-1893.js DENSITY) the surface is packed darker and smoother in
//    long drifts that run with the walks, east and west, and the stones show less.
// The stone sizes, the drifts' shape and how dark they are are estimates
// (L-1893-paving-tread-4621); no joints are added, since the plates show none.
export const STONE_M = Object.freeze({ asphalt: 0.008, macadam: 0.022, gravel: 0.012, worn: 0.03 });
const STONE_K = { asphalt: 0.36, macadam: 0.62, gravel: 0.72, worn: 0.34 };
/** The busy places: [west, south, east, north] in metres and how much busier than a walk. */
export const TROD = Object.freeze([
  { id: 'court', box: [4680, -12160, 5320, -11760], w: 3.2 },
  { id: 'terminal', box: [4300, -12120, 4680, -11940], w: 2.4 },
  { id: 'midway', box: [2552, -11182, 4186, -11030], w: 3.0 },
  { id: 'island', box: [4380, -11560, 4700, -11180], w: 1.9 },
]);
/** How much darker the most trodden ground is (red, green, blue): packed fines and the dirt of boots. */
export const TREAD_DARK = Object.freeze([0.2, 0.22, 0.25]);
/** How much of the full tread a place of this busyness shows, 0..1. */
export const trodShare = (w) => Math.min(1, Math.max(0, (w - 1) / 2.2));
/** The tread and the stones as GLSL, for a fragment whose east/north metres are `en` and
 *  whose footprint (fwidth of `en`, taken before any branch) is `px`. Needs `treadLibrary`. */
export const treadGlsl = (finish, light, en = 'vFairEN', px = 'fairEnPx') => {
  const stone = STONE_M[finish];
  const zones = TROD.map(({ box: [w, s, e, n], w: weight }) => `
      fairBusy = max(fairBusy, ${trodShare(weight).toFixed(3)} * fairBox(${en}, vec4(${w}.0, ${s}.0, ${e}.0, ${n}.0)));`).join('');
  return `
      // T-4621: the tread, and the aggregate at its own size
      float fairBusy = 0.0;${zones}
      float fairDrift = fairVnoise(${en} * vec2(0.05, 0.16) + 3.0) * 0.5 + fairVnoise(${en} * vec2(0.17, 0.5) + 11.0) * 0.36
        + fairVnoise(${en} * vec2(0.45, 1.6) + 23.0) * 0.14;
      fairTrod = fairBusy * smoothstep(0.38, 0.62, fairDrift);
      diffuseColor.rgb *= 1.0 - fairTrod * vec3(${TREAD_DARK.map((v) => v.toFixed(2)).join(', ')});
      // T-4851. Short sweeps of displaced dust in the crowd's tread
      // (L-1893-paving-tread-4621). Rubbed dark in the middle, loose pale
      // fines at the leading edge. Keep them quiet on the sanded asphalt.
      float fairStepPx = max(${px}.x, ${px}.y);
      // The Unreal slice shares this body. Use the same 1.5-stone
      // visibility limit in both shaders, including on the light path.
      float fairFade = ${(stone * 1.5).toFixed(4)};
      vec2 fairChipSlope = vec2(0.0);
      float fairWear = fairBusy * (0.34 + 0.66 * fairTrod) * (1.0 - smoothstep(0.018, 0.065, fairStepPx));
      float fairScuff = 0.0;
      if (fairWear > 0.0) {
        vec2 cell = ${en} * vec2(1.52, 2.21);
        cell.x += 0.29 * cell.y;
        vec2 pick = fairHash2(floor(cell));
        vec2 slide = fairHash2(floor(cell) + 7.3);
        vec2 mark = fract(cell) - 0.5 - (pick - 0.5) * vec2(0.41, 0.46);
        mark.y += mark.x * (0.81 * slide.y - 0.4);
        // Break some sweeps into a rubbed forefoot and a fainter heel.
        vec2 sole = mark * vec2(4.3 + 1.5 * pick.y, 8.0 + 2.0 * pick.x);
        sole.x *= pick.y < 0.5 ? -1.0 : 1.0;
        float toe = length(vec2(1.52 * (sole.x - 0.37), sole.y));
        float heel = length(vec2(3.1 * (sole.x + 0.61), 1.28 * sole.y));
        float d = mix(length(sole), min(toe, heel), smoothstep(0.17, 0.77, slide.x));
        // Sanded asphalt has 8 mm grains. The loose surfaces start at 12 mm.
        float scuffGain = mix(0.44, 1.0, smoothstep(0.012, 0.018, fairFade));
        float amount = fairWear * smoothstep(0.12, 0.84, slide.x) * scuffGain;
        fairScuff = amount * (1.0 - smoothstep(0.46, 1.12, d)) * (0.68 + 0.32 * smoothstep(-.7, .1, sole.x));
        float rim = amount * (1.0 - smoothstep(0.02, 0.30, abs(d - 0.93))) * smoothstep(0.0, 0.66, sole.x);
        diffuseColor.rgb *= 1.0 - fairScuff * vec3(.33, .37, .41) + .23 * rim;
      }
      ${light ? '' : `float fairStep = 1.5 * fairStepPx / fairFade;
      float fairStoneNear = 1.0 - smoothstep(0.45, 1.5, fairStep);
      if (fairStoneNear > 0.0) {
        vec2 fairCell = ${en} / ${stone.toFixed(4)};
        vec2 fairCi = floor(fairCell), fairCf = fairCell - fairCi;
        float fairD1 = 9.0, fairD2 = 9.0;
        vec2 fairId = vec2(0.0), fairRadius = vec2(0.0);
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 o = vec2(float(i), float(j));
          vec2 r = o + fairHash2(fairCi + o) - fairCf;
          float d = dot(r, r);
          if (d < fairD1) { fairD2 = fairD1; fairD1 = d; fairId = fairCi + o; fairRadius = -r; } else if (d < fairD2) fairD2 = d;
        }
        // each stone its own tone, a few of them dark chips; the fines between lie lower and darker
        vec2 fairPick = fairHash2(fairId + 17.0);
        float fairTone = fairPick.x - 0.5 - 0.5 * step(0.9, fairPick.y);
        float fairFines = 1.0 - smoothstep(0.03, 0.3, sqrt(fairD2) - sqrt(fairD1));
        float exposed = fairStoneNear * ${STONE_K[finish].toFixed(2)} * (1.0 - 0.5 * fairTrod) * (1.0 - 0.62 * fairScuff);
        // Pack the chips flatter under traffic. Their faces tip differently
        // and round off toward the fines already found by the colour pass.
        float relief = exposed * (1.0 - smoothstep(0.21, 0.62, fairStep));
        fairChipSlope = relief * (0.56 * (fairPick - 0.5) + 1.25 * fairFines * fairRadius);
        diffuseColor.rgb *= 1.0 + exposed * (fairTone * 0.8 - fairFines * 0.37 + 0.07);
      }`}
`;
};
export const treadLibrary = `
float fairTrod = 0.0;
vec2 fairHash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float fairVnoise(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fairHash2(i).x, fairHash2(i + vec2(1.0, 0.0)).x, u.x),
    mix(fairHash2(i + vec2(0.0, 1.0)).x, fairHash2(i + vec2(1.0, 1.0)).x, u.x), u.y);
}
// 1 inside the box, falling to 0 over 25 m outside it
float fairBox(vec2 p, vec4 b) {
  vec2 d = max(b.xy - p, p - b.zw);
  return 1.0 - smoothstep(0.0, 25.0, max(d.x, d.y));
}
`;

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
        const along=across?v:u, row=(across?u:v)*52, r=Math.floor(row);
        // Board weathering and longitudinal grain live in the tile.
        const streak=Math.sin(along*Math.PI*2*(38+11*boards[r])+boards[(r+7)%52]*40)*.5;
        value=recipe.value+boards[r]*44+streak*14+dust*recipe.stain+grain*recipe.grit;
        hue=recipe.hue+boards[(r+3)%52]*10;
        h=streak*.25+grain*.1;
      } else if (finish==='edging') {
        // Stone setts, close to the gravel: no official view shows a dark kerb.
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
  // T-4621: loose and sheet surfaces take the tread and their stones; brick and plank keep theirs.
  const tread=finish in STONE_M;
  if (plank) material.customProgramCacheKey=()=>'fair-plank-1893';
  if (tread) material.customProgramCacheKey=()=>'fair-tread-1893:'+finish+(light?':light':'');
  if (worn) {
    // Fade only the outer rim of trodden ground into the turf. The rim
    // vertices carry 0 and the solid core 1 (fair-walks.js). Ragged by the
    // grain channel, so no straight polygon edge shows on the lawn.
    material.customProgramCacheKey=()=>'fair-worn-1893-2'+(light?':light':'');
  }
  material.onBeforeCompile=shader=>{
    if (plank) {
      shader.uniforms.fairBoardAxis={value:new THREE.Vector2(across?1:0,across?0:1)};
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nuniform vec2 fairBoardAxis;');
    }
    if (worn) {
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nattribute float fairEdge;\nvarying float vFairEdge;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvFairEdge=fairEdge;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nvarying float vFairEdge;');
    }
    if (tread) {
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nvarying vec2 vFairEN;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvFairEN=vec2(position.x,-position.z);');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nvarying vec2 vFairEN;'+treadLibrary);
      if (!light) shader.fragmentShader=shader.fragmentShader.replace(
        '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * vec3(fairChipSlope.x, 0.0, -fairChipSlope.y));`);
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      ${tread?'vec2 fairEnPx = fwidth(vFairEN);':''}
      #include <map_fragment>
      diffuseColor.a = opacity;
      float dust = texture2D(map, mat2(.27, .13, -.13, .27)*vMapUv).a - .5;
      float grit = texture2D(map, mat2(4.3,-3.1,3.1,4.3)*vMapUv).a - .5;
      diffuseColor.rgb *= 1.035 + dust*vec3(.41,.47,.54) + grit*.54;
      ${worn?`if (vFairEdge < .55 + .9*dust + .35*grit) discard;`:''}
      ${plank?`
        // A texel is 31 or 62 mm. Evaluate the narrow joints and heads in
        // the registered board frame so every board survives at either tier.
        float board = dot(vMapUv,fairBoardAxis)*52.;
        float widthPx = max(fwidth(board),.0001);
        float seam = abs(fract(board+.5)-.5);
        // Coverage of the ~11 mm gap. Blend to its average at a distance.
        float gap = max(0.,min(.035,seam+.5*widthPx)-max(-.035,seam-.5*widthPx))/widthPx;
        gap = mix(gap,.07,smoothstep(.3,.75,widthPx));
        float along = dot(vMapUv,fairBoardAxis.yx)*6.;
        vec2 head = vec2(fract(along+.05)-.5,fract(board)-.5)*vec2(8./6.,8./52.);
        float radiusPx = max(.0001,.5*max(fwidth(along)*8./6.,widthPx*8./52.));
        float nail = (1.-smoothstep(.007-radiusPx,.007+radiusPx,length(head)))
                    * (1.-smoothstep(.007,.025,radiusPx));
        diffuseColor.rgb *= 1.-.54*gap-.28*nail;
      `:''}
      ${tread?treadGlsl(finish,light):''}
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .26*dust + .08*grit${tread?' - .12*fairTrod':''}, .68, 1.);
    `);
  };
}
