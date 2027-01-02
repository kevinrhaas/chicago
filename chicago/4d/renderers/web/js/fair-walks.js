/** Fair promenades. The paving is keyed to the world grid, so a court reads
 * continuously across joins between districts. The 1933 layer adds shared close-up grain. */
import { pavingData } from './paving-data.js';
import { finish1893 } from './fair-paving-1893.js';
import { closeWalkEdge } from './fair-curbs.js';
import * as THREE from 'three';
import {nearRange} from './reach-1933.js';
import { puddleGround } from './rain-wet.js';
import { applySurface1933, ASPHALT, CONCRETE, GRAVEL, CLAY } from './ground-materials-1933.js';

const palette = {
  // T-4417: asphalt, macadam, gravel, brick gutter, plank and trodden earth.
  '1893': { edging:'#a26a52', court:'#e4d6bb', terrace:'#cfb891', promenade:'#dbc39c', path:'#c4aa80',
    asphalt:'#c9c3b7', macadam:'#dcccae', gravel:'#d2b98f', plank_ns:'#b39f84', plank_ew:'#b39f84',
    worn:'#a48d6c' },
  '1933': { edging:'#ac6240', court:'#e2d2b8', terrace:'#dcc5a3', promenade:'#c7bcaa', path:'#c2ad90' }
};

// The southward Midway photographs and the views at the 23rd Street
// entrance show broad, lightly mottled surfaces. Joint spacing and the
// aggregate colours are estimates. Keep the existing eight-metre UV grid.
function paving1933(finish, size) {
  const pixels = new Uint8Array(size * size * 4);
  const path = finish === 'path', edging = finish === 'edging';
  const columns = edging ? 16 : finish === 'terrace' ? 8 : 4;
  const rows = edging ? 32 : finish === 'terrace' ? 8 : 4;
  let seed = 1933 + columns + finish.length;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296) - .5;
  const slabs = Float32Array.from({length: columns*rows}, random);

  // Periodic value noise. Join the last cell to the first so every level
  // tiles at the same world coordinates, including across district seams.
  function grain(count) {
    const grid = Float32Array.from({length: count*count}, random);
    return (x,y) => {
      const u=x*count/size, v=y*count/size, i=u|0, j=v|0;
      const a=i+count*j, b=(i+1)%count+count*j;
      const c=i+count*((j+1)%count), d=(i+1)%count+count*((j+1)%count);
      const top=grid[a]+(grid[b]-grid[a])*(u-i);
      return top+(grid[c]+(grid[d]-grid[c])*(u-i)-top)*(v-j);
    };
  }
  const dust=grain(4), wear=grain(16), grit=grain(64);

  for (let y=0;y<size;y++) {
    const v=(y+.5)*rows/size, j=Math.floor(v);
    const dy=Math.min(v-j,j+1-v)*8/rows;
    const offset=(edging || finish==='terrace') ? (j%2)*.5 : 0;
    for (let x=0;x<size;x++) {
      const u=(x+.5)*columns/size+offset, i=Math.floor(u);
      const dx=Math.min(u-i,i+1-u)*8/columns;
      const a=dust(x,y), b=wear(x,y), c=grit(x,y), fleck=random();
      let tone=226 + 20*a + 22*b + 21*c + fleck*(path ? 44 : 19);
      if (Math.abs(fleck)>.473) tone+=fleck*(path ? 113 : 65);
      if (!path) {
        const edge=Math.min(dx,dy);
        tone+=slabs[j*columns+i%columns]*21;
        tone-=Math.max(0,1-edge/.066)*(15+24*c);
      }
      const k=(y*size+x)*4;
      pixels[k]=Math.min(255,tone+8*b);
      pixels[k+1]=Math.min(255,tone);
      pixels[k+2]=Math.min(255,tone-10*b);
      pixels[k+3]=255;
    }
  }
  return pixels;
}

function finish1933(finish, light, material) {
  const size = light ? 128 : 512;
  const pixels = paving1933(finish, size);
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = light ? 1 : 4;
  map.needsUpdate = true;
  material.map = map;
  material.addEventListener('dispose', () => map.dispose());
}

/** How far the fair's walks are laid above the ground they follow (their top, where feet and wheels go). */
export const WALK_LIFT = 0.082;
/** How hard the walks are pulled toward the eye in the depth buffer (T-4719). A layer laid ON a walk, or
 *  on a band the walks also cover, takes at least this: two layers a centimetre apart are drawn in height
 *  order only near the eye, and from about 8 m on (a centimetre and a factor of 2, on an iPad) the one
 *  pulled forward harder wins, so a weaker upper layer shows only in a band at the walker's feet. */
export const WALK_DEPTH_OFFSET = Object.freeze({ factor: -2, units: -2 });

export function fairWalks(doc, ground, confidence, detail) {
  const year = doc.date.slice(0,4);
  const a = (year === '1893' ? -1 : 2) * Math.PI / 180;
  const c = Math.cos(a)/8, s = Math.sin(a)/8;
  const layers = doc.fair_walks.map(walk => ({finish:walk.finish, ...pavingData(walk)}));
  return layers.map(layer => {
    const { finish, coords, indices } = layer;
    const positions = [], uv = [], normals = [], flags = [];
    for (let i=0; i<coords.length; i+=2) {
      const e = coords[i]/100, n = coords[i+1]/100;
      positions.push(e, ground(e,n) + WALK_LIFT, -n);
      normals.push(0,1,0);
      uv.push(c*e - s*n, s*e + c*n);
      flags.push(1);
    }
    const geometry = new THREE.BufferGeometry();
    if (finish === 'edging') {
      const colors=closeWalkEdge(layers,{coords,indices,positions,normals,uv,flags});
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
    }
    if (finish === 'worn') geometry.setAttribute('fairEdge', new THREE.Float32BufferAttribute(rimFlags(indices,coords.length/2),1));
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(flags, 1));
    geometry.setIndex(indices);
    const material = new THREE.MeshStandardMaterial({
      color:palette[year][finish], roughness:1, vertexColors:finish==='edging',
      polygonOffset:true, polygonOffsetFactor:WALK_DEPTH_OFFSET.factor, polygonOffsetUnits:WALK_DEPTH_OFFSET.units
    });
    if (year === '1893') finish1893(finish, detail === 'light', material);
    else finish1933(finish, detail === 'light', material);
    const bond=year==='1893' ? bond1893[finish] : bond1933[finish];
    if (bond) addJoints(material,bond,year==='1933' && finish!=='edging');
    confidence?.patch(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.name = 'context:fair:walk:' + finish;
    // T-4609: the brick edging, 30 cm wide, in 60,000 triangles from Adler to 39th Street.
    if (year === '1933' && finish === 'edging') nearRange(mesh, detail === 'light' ? 300 : 520, { perAltitude: 6 });
    return mesh;
  });
}

// Trodden ground fades to turf at its outer boundary: an edge used by one
// triangle only. fair_walks.py splits each patch into a rim and a core.
function rimFlags(indices,count) {
  const sides=new Map(), edge=new Float32Array(count).fill(1);
  for (let t=0; t<indices.length; t+=3) for (let k=0; k<3; k++) {
    const a=indices[t+k], b=indices[t+(k+1)%3], key=Math.min(a,b)*count+Math.max(a,b);
    sides.set(key,(sides.get(key)??0)+1);
  }
  for (const [key,used] of sides) if (used===1) {
    edge[Math.floor(key/count)]=0;
    edge[key%count]=0;
  }
  return edge;
}

// The existing eight-metre tiles carry the joints. Vary wear on a much
// broader continuous field, independent of the slab grid and district cuts.
// R = dust, G = swept patches, B = grain displacement, A = contact wear.
function wear1933() {
  const size=128, pixels=new Uint8Array(size*size*4);
  let seed=330723;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
  const noise=(w,h)=>{
    const cells=Float32Array.from({length:w*h},random);
    const mix=(a,b,t)=>a+(b-a)*t*t*(3-2*t);
    return (x,y)=>{
      const u=x*w/size,v=y*h/size,i=u|0,j=v|0,l=(i+1)%w;
      const a=w*j,b=w*((j+1)%h);
      return mix(mix(cells[a+i],cells[a+l],u-i),mix(cells[b+i],cells[b+l],u-i),v-j);
    };
  };
  const cloud=noise(6,6),patch=noise(19,19),small=noise(50,50),sweep=noise(42,12);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const k=(y*size+x)*4;
    pixels[k]=128+137*cloud(x,y)+110*patch(x,y);
    pixels[k+1]=128+141*sweep(x,y)+91*small(x,y);
    pixels[k+2]=128+244*small(x,y);
    pixels[k+3]=128;
  }
  // A broken mixture of pale rubs and darker deposits, across the joins
  // as well as on the slabs. Wrap over the edges of this 128-pixel tile.
  for(let i=0;i<620;i++) {
    const u=(.5+random())*size, v=(.5+random())*size;
    const a=Math.PI*random(), c=Math.cos(a), s=Math.sin(a);
    const length=2.35+2.9*random(), width=.85+.74*random(), gain=219*random();
    const ix=Math.floor(u), iy=Math.floor(v);
    for(let j=-4;j<=4;j++) for(let k=-4;k<=4;k++) {
      const x=ix+j, y=iy+k, dx=x-u, dy=y-v;
      const l=(dx*c+dy*s)/length, t=(dy*c-dx*s)/width+.32*l*l;
      const f=1-l*l-t*t;
      if(f<=0) continue;
      const at=4*((y&(size-1))*size+(x&(size-1)))+3;
      pixels[at]=Math.max(0,Math.min(255,pixels[at]+gain*f*(1+.66*random())));
    }
  }
  const wear=new THREE.DataTexture(pixels,size,size);
  wear.wrapS=wear.wrapT=THREE.RepeatWrapping;
  wear.generateMipmaps=true;
  wear.minFilter=THREE.LinearMipmapLinearFilter;
  wear.magFilter=THREE.LinearFilter;
  wear.needsUpdate=true;
  return wear;
}

// Dimensions in metres, stagger in courses and contrast. Match the tile
// courses in both atlases, using less contrast over the 1893 relief map.
// The photographs do not resolve exact dimensions or individual joints.
// T-4417: the gutter border is brick, 8/36 m by 8/72 m in running bond.
// Asphalt, macadam, gravel and earth have no joints; the plank texture
// draws its own board gaps.
const bond1893={
  edging:[8/36,8/72,.5,.42], terrace:[1,8/12,.5,.28],
  court:[1,1,.5,.28], promenade:[1,8/12,.5,.28]
};
const bond1933={
  edging:[.5,.25,.5,.58], terrace:[1,1,.5,.58], court:[2,2,0,.58], promenade:[2,2,0,.58]
};

// Integrate a 9 mm joint over a pixel so even Light can resolve it at
// visitor height without crawling in the distance. Leave loose paths alone.
function addJoints(material,bond,cement) {
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+(cement?'|fair-cement':'|fair-joints');
  material.onBeforeCompile=function(shader,renderer) {
    prior.call(this,shader,renderer);
    shader.uniforms.fairBond={value:new THREE.Vector4(...bond)};
    // T-4851. These walks already have a bond in survey coordinates. Keep
    // the ground coat's generic street grid from cutting across it.
    if (cement) shader.fragmentShader='#define FAIR_TOOLED_CEMENT\n'+shader.fragmentShader;
    shader.fragmentShader='uniform vec4 fairBond;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
  vec2 paver=vMapUv*8./fairBond.xy;
  vec2 foot=max(fwidth(paver),vec2(.0001));
  paver.x+=mod(floor(paver.y),2.)*fairBond.z;
  vec2 dist=abs(fract(paver+.5)-.5);
  vec2 joint=.0045/fairBond.xy;
  vec2 area=max(vec2(0.),min(joint,dist+.5*foot)-max(-joint,dist-.5*foot))/foot;
  area*=1.-smoothstep(vec2(.23),vec2(.55),foot);
  float contrast=fairBond.w;
  #ifdef FAIR_MIDWAY
    contrast-=.45*apron;
  #endif
  diffuseColor.rgb*=1.-contrast*max(area.x,area.y);
  #if defined(FAIR_TOOLED_CEMENT) && defined(S33_GROUND)
    // L-1933-ground-surfaces-4571. A smooth pass of the edging tool on
    // either side of the cut. Dust catches at its outer lip. Measure the
    // width in metres so the terrace and the larger courts agree.
    float pour=s33Hash(floor(paver)+41.);
    vec2 edgeM=dist*fairBond.xy;
    vec2 edgePx=foot*fairBond.xy;
    float edgeNear=1.-smoothstep(.025,.105,max(edgePx.x,edgePx.y));
    float toolWidth=.054+.018*pour+.009*grain;
    float toolPx=max(.003,max(edgePx.x,edgePx.y)*.66);
    float closest=min(edgeM.x,edgeM.y);
    float tool=1.-smoothstep(toolWidth-toolPx,toolWidth+toolPx,closest);
    float lip=1.-smoothstep(.002,.004+toolPx,abs(closest-toolWidth));
    float wear=edgeNear*(1.-.84*apron);
    diffuseColor.rgb*=1.+.12*(pour-.5)*wear+
      wear*(.095*tool-.21*lip*min(1.,.009/toolPx)-.085*(1.-smoothstep(.0,.04,closest)));
  #endif
`);
    if (cement) shader.fragmentShader=shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  #if defined(S33_GROUND) && !defined(S33_LIGHT)
    // Round the shoulders toward the cut. Rotate the slope back from the
    // walk's two-degree grid to east and north before lighting it.
    vec2 slope=sign(fract(paver)-.5)*(1.-smoothstep(vec2(.004),vec2(.024),edgeM));
    slope*=.31*wear*(1.-smoothstep(vec2(.009),vec2(.036),edgePx));
    vec2 en=mat2(.99939,-.03490,.03490,.99939)*slope;
    normal=normalize(normal+mat3(viewMatrix)*vec3(en.x,0.,-en.y));
  #endif
`);
  };
}

// Street ribbons run left-right-right / left-right-left in context.js.
// Carry the cross-street coordinate through every bend. These are faint
// reconstructed wheel paths on the carriageway, not painted lane lines.
function roadWear1933(geometry) {
  const count=geometry.getAttribute('position').count;
  const across=new Float32Array(count);
  for (let i=0; i<count; i+=6) across.set([-1,1,1,-1,1,-1],i);
  geometry.setAttribute('aAcross',new THREE.BufferAttribute(across,1));
}
const wheelWear=`
  float axle=abs(vAcross+.058*worn.b);
  float track=min(abs(axle-.19),abs(axle-.46));
  float wornTrack=(1.-smoothstep(.01,.105,track))*(.7+.55*worn.g);
  float shoulder=smoothstep(.73,1.,axle);
  diffuseColor.rgb*=1.-.14*wornTrack+shoulder*vec3(.17,.13,.08);
`;

// The Midway street photograph and Newberry 417520 show one broad,
// worn surface across the street and the walk. Keep the estimated changes of
// finish, but narrow their contrast from Flying Turns past the show fronts.
// The warm grey and the exact limits are estimates. Coordinates follow
// the Midway apron and drive on the registered 1933 plan.
const midwayTint={
  promenade:'#c7c1b5', court:'#cdc7bb', path:'#c3bcae',
  edging:'#c7c2b5', leif_eriksen:'#c0baae'
};
const midwayWear=`
  float apron=0., rubbed=0.;
  if(fairTint.r>0.) {
    vec2 midway=mat2(.936,-.352,.352,.936)*(fairEN-vec2(2223.,-4477.));
    vec2 edge=(abs(midway)-vec2(31.,161.))/vec2(18.,35.);
    apron=1.-smoothstep(0.,1.,max(edge.x,edge.y));
    // At the Lincoln Group, Newberry 416716 shows a darker strip
    // along the drive. Fade its edges into the lighter apron.
    float lane=abs(midway.x-1.5+2.*worn.g);
    rubbed=.43*worn.a+.10*worn.b
      -.24*(1.-smoothstep(1.,8.,lane))*(1.-smoothstep(-103.,15.,midway.y));
    #if defined(USE_BUMPMAP) || defined(USE_NORMALMAP)
      // Resolve smaller patches in Full. Take derivatives before the
      // boundary, then skip this lookup everywhere outside the Midway.
      vec2 scuffUv=(midway+.49*worn.gb)/8.7;
      vec2 du=dFdx(scuffUv), dv=dFdy(scuffUv);
      if(apron>0.) {
        vec4 scuff=textureGrad(fairWear,scuffUv,du,dv)-.5;
        rubbed+=.39*scuff.a+.17*scuff.g;
      }
    #endif
    vec3 pavement=fairTint;
    #ifdef USE_MAP
      pavement*=mix(sampledDiffuseColor.rgb,vec3(.887),.41);
    #endif
    diffuseColor.rgb=mix(diffuseColor.rgb,pavement,apron);
  }
`;

// Retain the confidence shader and its material cache key. Ground vertices
// are already in local metres, including along the mapless drive ribbon.
function detail1933(material,wear,grit,span,strength,surface,finish) {
  const road=surface==='road';
  // Only the fine grain folds over the curb. Keep fairEN in registered
  // metres so the Midway tint and contact wear meet the drive correctly.
  const frame=surface==='paving'?'8.*vMapUv':'fairEN';
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
  // A uniform keeps the original shader batches. Black disables the
  // local treatment on the city's streets and sidewalks.
  const tint=new THREE.Color(midwayTint[finish]??0);
  material.customProgramCacheKey=()=>key+'|1933-paving-3:'+surface;
  material.onBeforeCompile=function(shader,renderer) {
    prior.call(this,shader,renderer);
    shader.uniforms.fairTint={value:tint};
    shader.uniforms.fairWear={value:wear};
    shader.uniforms.fairGrit={value:grit};
    shader.uniforms.fairGrain={value:new THREE.Vector2(1/span,grit?strength:0)};
    if (road) {
      shader.vertexShader='attribute float aAcross; varying float vAcross;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n  vAcross=aAcross;');
      shader.fragmentShader='varying float vAcross;\n'+shader.fragmentShader;
    }
    shader.vertexShader='varying vec2 fairEN;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n  fairEN=vec2(position.x,-position.z);');
    shader.fragmentShader=`#define FAIR_MIDWAY
varying vec2 fairEN;
uniform sampler2D fairWear;
uniform sampler2D fairGrit;
uniform vec2 fairGrain;
uniform vec3 fairTint;
`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec4 worn=texture2D(fairWear,fairEN/48.)-.5;
  ${midwayWear}
  vec2 aggregate=(${frame}+.26*worn.gb)*fairGrain.x;
  float grain=texture2D(fairGrit,aggregate).r-.5;
  grain=.79*grain+.48*(texture2D(fairGrit,mat2(1.3,.85,-.85,1.3)*aggregate).r-.5);
  float dust=.34*worn.r+.20*worn.g+apron*rubbed;
  grain*=1.+.33*apron;
  diffuseColor.rgb*=max(vec3(.08*apron),1.+dust*vec3(1.1,1.,.83)+grain*fairGrain.y);
  ${road?wheelWear:''}
`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=clamp(roughnessFactor+worn.g*.21+grain*fairGrain.y*.22
    +apron*rubbed*.44,.50,1.);
  ${road?'roughnessFactor-=.085*wornTrack;':''}
`);
  };
  material.needsUpdate=true;
}

// Camera-scale grain from the project's CC0 Brown Mud Dry high-pass tile.
// The sheet asphalt and cement normal/roughness maps accompany the existing
// 1904 swatches at their original spans. Neither asset dates these finishes.
export async function finish1933Paving(meshes,detail) {
  if (typeof document==='undefined') return;
  const ground=meshes.filter(m=>/^context:fair:(walk:|streets$|south-side-sidewalks$|leif_eriksen$)/.test(m.name));
  if (!ground.length) return;
  const base=(await import('./scene-loader.js')).resolveBases().assetBase;
  const light=detail==='light', loader=new THREE.TextureLoader();
  const wear=wear1933(), owned=[wear];
  async function load(path) {
    const map=await loader.loadAsync(new URL('textures/'+path,base).href).catch(()=>null);
    if (!map) return null;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.anisotropy=light?1:4;
    owned.push(map);
    return map;
  }
  const road='prairie_1904_pbr/roadway/sheet_asphalt/sheet_asphalt';
  const cement='prairie_1904_pbr/walk/portland_cement_walk/portland_cement_walk';
  const [grit,roadNormal,roadOrm,walkNormal,walkOrm]=await Promise.all([
    load('photo_1871_cc0/detail/dirt_detail.jpg'),
    ...(light?[]:[road,cement].flatMap(p=>[load(p+'_normal_gl_web.jpg'),load(p+'_orm_web.jpg')])),
  ]);
  for(const {name,geometry,material:m} of ground) {
    if (name.startsWith('context:fair:walk:')) {
      const finish=name.split(':').at(-1), path=finish==='path';
      m.roughness=path?.97:.87;
      if (!light) {
        m.bumpMap=m.map;
        m.bumpScale=path?.008:.014;
      }
      detail1933(m,wear,grit,path?1.3:.76,path?1.12:.70,'paving',finish);
    } else {
      const walk=name.endsWith('sidewalks');
      if (!light) {
        if (!geometry.hasAttribute('uv')) {
          const pos=geometry.getAttribute('position'), uv=new Float32Array(pos.count*2);
          for(let i=0;i<pos.count;i++) {
            uv[2*i]=pos.getX(i)/4;
            uv[2*i+1]=-pos.getZ(i)/4;
          }
          geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
        }
        m.normalMap=walk?walkNormal:roadNormal;
        m.normalScale.setScalar(walk?.44:.67);
        m.roughnessMap=walk?walkOrm:roadOrm;
      }
      m.roughness=m.roughnessMap?1:walk?.86:.76;
      if (!walk) roadWear1933(geometry);
      detail1933(m,wear,grit,walk?.76:.84,walk?.61:.8,walk?'sidewalk':'road',name.split(':').at(-1));
    }
    // T-4451: the material's own grain underfoot — asphalt aggregate, repairs and
    // cracks on the carriageways, sand and bug holes in the cement, brick in the
    // gutter border, rolled stone on the loose paths. The kind of each finish is
    // a reconstruction (LIBERTIES).
    const finish=name.split(':').at(-1);
    const kind=/streets$|leif_eriksen$/.test(name)?ASPHALT:finish==='sidewalks'||name.endsWith('sidewalks')?CONCRETE
      :finish==='edging'?CLAY:finish==='path'||finish==='worn'?GRAVEL:CONCRETE;
    if(kind===ASPHALT) puddleGround(m);   // the 1933 carriageways hold standing water in the rain (rain-wet.js)
    applySurface1933(m,{layer:kind,light,wear:kind===ASPHALT||kind===CONCRETE,
      strength:kind===ASPHALT?1:.85,relief:kind===ASPHALT?1.1:.8,rough:.6,
      crack:kind===ASPHALT?.5:.32,oil:kind===ASPHALT?.22:.1,seam:kind===ASPHALT?.38:.2});
  }
  // These maps belong to one context, shared across all eight materials.
  ground[0].material.addEventListener('dispose',()=>owned.forEach(map=>map.dispose()));
}
