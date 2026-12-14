// SPDX-License-Identifier: GPL-3.0-or-later
// The White City's "staff" was a cast, painted facing on a temporary
// frame. Use low relief and a few scored courses rather than masonry
// blocks on every surface. Official Views 13, 23, 26 and 36 show the base,
// deep reveals, horizontal rustication, sash and bandstand panels.
import * as THREE from 'three';

// A seamless linear-data tile. R is the trowelled finish, GB the two
// slopes of the cast surface, A the grain of the booth and bench boards.
// Generate once per fair, not per building. Mips retire small details
// automatically as a camera pulls back over the basin.
function surfaceTile() {
  const n=256, cells=n*n;
  const field=new Float32Array(cells);
  const pore=new Float32Array(cells);
  let seed=1893;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296-.5;
  }
  function layer(count, amplitude) {
    const knots=Float32Array.from({length:count*count},random);
    for(let y=0;y<n;y++) {
      const v=y*count/n, b=Math.floor(v), j=b*count, k=(b+1)%count*count;
      const f=v-b, fy=f*f*(3-2*f);
      for(let x=0;x<n;x++) {
        const u=x*count/n, l=Math.floor(u), r=(l+1)%count;
        const g=u-l, fx=g*g*(3-2*g);
        const s=knots[j+l]+(knots[j+r]-knots[j+l])*fx;
        const t=knots[k+l]+(knots[k+r]-knots[k+l])*fx;
        field[y*n+x]+=(s+(t-s)*fy)*amplitude;
      }
    }
  }
  layer(5,.54);
  layer(12,.34);
  layer(29,.27);
  layer(81,.18);
  for(let i=0;i<cells;i++) pore[i]=field[i]+random()*.12;
  const pack=t=>Math.min(255,Math.max(0,128+Math.round(t*255)));
  const bytes=new Uint8Array(cells*4), tau=2*Math.PI;
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=y*n+x;
    const along=tau*x/n, across=tau*y/n;
    const curl=Math.sin(along+2.4*Math.sin(across));
    const wave=17*across+2.4*curl+field[i]*2.8+1.45*Math.sin(5*across+.7*curl);
    const ring=Math.sin(wave)+.48*Math.sin(2*wave+.4)+.26*Math.sin(5*wave+.8);
    bytes[4*i]=pack(pore[i]);
    bytes[4*i+1]=pack((pore[y*n+(x+1)%n]-pore[y*n+(x+n-1)%n])*1.9);
    bytes[4*i+2]=pack((pore[(i+n)%cells]-pore[(i+cells-n)%cells])*1.9);
    bytes[4*i+3]=pack(.21*ring+field[i]*.55+random()*.12);
  }
  const map=new THREE.DataTexture(bytes,n,n);
  map.name='1893 staff and joinery';
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

const varyings=/* glsl */`
varying vec4 vFairFace; // planar metres, local height, subtype (-1 for cloth)
varying vec4 vFairFinish; // staff, glazing, wood, gilt
`;
const project=/* glsl */`
{
  vec3 p=position;
  float kind=0.0, glass=0.0, wood=0.0, gold=0.0;
  float pale=smoothstep(.31,.65,color.r)*smoothstep(.34,.64,color.b/max(.01,color.r));
  #ifdef FAIR_FURNITURE
    kind=aFairObject;
    p*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    // Glazed bays below the music platform, between the apron and sill.
    if(kind>3.5 && position.y>.09 && position.y<.22
       && color.g>.052 && color.g<.068 && color.b>.047) glass=.75;
    if(kind<2.5) {
      // Bench slats and the stained wood of the awning stands.
      wood=step(.09,color.r);
      pale=0.0;
    }
  #elif defined(FAIR_HALL)
    // The opening atlas assigns the first 112 texels to glass, the
    // next 112 to door panels and the final white strip to solid faces.
    glass=1.0-step(.4375,uv.x);
    wood=step(.4375,uv.x)*(1.0-step(.875,uv.x));
    pale*=step(.875,uv.x);
    p.xz-=vec2(4500.,11500.);
  #elif defined(FAIR_ADMIN)
    // The Administration builder uses uniform swatches per face.
    // Match its three gray window panes and the deeply recessed entry.
    glass=float(color.g>.043 && color.g<.13 && abs(color.r-color.b)<.019);
    float depth=abs(dot(position.xz,normal.xz));
    if(color.g<.02 && abs(depth-26.76)<.04) {
      kind=1.0;
      glass=.135;
    } else if(depth<15.) kind=2.;
    if(depth>26.86 && depth<27. && color.r<.09 && color.g>.022) wood=1.;
    gold=float(color.r>.59 && color.g>.29 && color.b<.31);
  #elif defined(FAIR_STONE)
    // Tapered shafts in peristyle-1893.js have a 0.24 m change in
    // radius over 16.524 m. Flat walls and piers use the usual courses.
    if(abs(normal.y-.01452)<.001) {
      kind=1.;
      pale=0.;
    }
    p.xz-=vec2(4500.,11500.);
  #endif
  vec2 st=abs(normal.y)>.74?p.xz:vec2(dot(p.xz,vec2(normal.z,-normal.x)),p.y);
  #ifdef FAIR_STONE
    if(kind>.5) st=vec2(uv.x*4.398,position.y);
  #endif
  vFairFace=vec4(st,position.y,kind);
  vFairFinish=vec4(pale*(1.0-step(.22,abs(normal.y))),glass,wood,gold);
  #ifdef FAIR_CLOTH_1893
    if(aFairCloth.w!=0.0) vFairFace.w=-1.0;
  #endif
}
`;

// A rounded groove with an anti-aliased edge. At distance it fades
// away rather than turning every course into a one-pixel stripe.
const library=/* glsl */`
uniform sampler2D uFairFinish;
float fairGroove(float d,float radius,float pixel) {
  float width=max(pixel*.66,.0001);
  return (1.0-smoothstep(max(0.,radius-width),radius+width,abs(d)))
    *min(1.,radius/width);
}
float fairRepeat(float p,float pitch) {
  return mod(p+pitch*.5,pitch)-pitch*.5;
}
`;

const surfaces=/* glsl */`
vec2 fairBump=vec2(0.);
float fairGloss=0.;
if(vFairFace.w>=0.) {
  vec2 st=vFairFace.xy;
  float h=vFairFace.z;
  float staff=vFairFinish.x;
  float glass=vFairFinish.y;
  float wood=vFairFinish.z;
  float gilt=vFairFinish.w;
  vec2 px=fwidth(st);
  vec4 castField=texture2D(uFairFinish,st*.173)-.5;
  // The Light material already suppresses the glossy sky lookup.
  // Keep the close wood grain but read only one scale on broad walls.
  #ifdef CHI_ROUGH_LIGHT_3748
    vec4 tool=vec4(0.);
  #else
    vec4 tool=texture2D(uFairFinish,vec2(st.y,-st.x)*.79)-.5;
  #endif
  float tone=castField.r*.38+tool.r*.245;
  float shade=1.;
  fairBump=.105*castField.gb+.17*vec2(-tool.b,tool.g);
  #ifdef FAIR_FURNITURE
    float kind=vFairFace.w;
    float foot=1.-smoothstep(.0,.16,h);
    shade-=foot*.26;
    if(kind<1.5) {
      // The upper and lower edges of each horizontal slat pick up light.
      float slat=fairRepeat(h-.663,.125);
      float edge=fairGroove(abs(slat)-.048,.004,fwidth(h));
      shade+=wood*step(.58,h)*sign(slat)*edge*.28;
    } else if(kind<2.5) {
      // The exposed wood is vertical below the counter. A soft shadow
      // from the sill keeps the framing distinct from the boards.
      float apron=1.-smoothstep(.345,.348,h);
      float ledge=fairGroove(h-.32,.006,fwidth(h))+fairGroove(h-.048,.007,fwidth(h));
      float joint=fairRepeat(st.x,.176);
      float line=fairGroove(joint,.005,px.x);
      float lip=fairGroove(joint-.007,.004,px.x);
      shade+=apron*(lip*.16-line*.51-ledge*.27-.33*smoothstep(.29,.346,h));
      shade-=.23*(1.-smoothstep(.0,.13,abs(h-.691)));
      fairBump.x+=apron*(line-lip)*.22;
      wood*=1.-smoothstep(.57,.616,h);
      if(h<.61 && abs(h-.36)>.019) st=st.yx;
    } else if(kind<3.5) {
      shade-=.18*fairGroove(h-.17,.034,fwidth(h));
      shade-=.26*(1.-smoothstep(.0,.12,abs(h-.815)));
    } else {
      shade-=.25*(1.-smoothstep(.0,.043,abs(h-.25)));
    }
  #else
    #ifdef FAIR_ADMIN
      // The four pavilions have a 2.8 m plinth. The 0.86 m courses
      // continue the rustication already drawn on the projecting piers.
      float course=fairRepeat(h-3.8,.86);
      float stagger=floor((h-3.8)/.86);
      float trim=min(abs(h-17.30),abs(h-2.78));
      shade-=.23*(1.-smoothstep(.02,.59,trim));
      shade-=.17*(1.-smoothstep(.0,.76,abs(h-36.65)));
      staff*=1.-smoothstep(16.9,17.5,h);
    #else
      h-=1.72;
      #ifdef FAIR_STONE
        h+=.08;
        // Plate 13 shows vertical grooves ending below the capitals.
        // Assume 24 flutes, using the cylinder UV seam for the join.
        if(vFairFace.w>.5) {
          float flutes=24./4.398;
          float weight=(1.-smoothstep(.10,.50,px.x*flutes))
            *smoothstep(1.80,1.98,h)*(1.-smoothstep(16.55,16.76,h));
          float phase=6.2831853*st.x*flutes;
          fairBump.x+=.78*weight*sin(phase);
          shade-=.092*weight*(1.-cos(phase));
          shade-=.27*(1.-smoothstep(.0,.96,abs(h-17.45)));
          shade-=.23*fairGroove(h-16.78,.055,px.y);
        }
      #endif
      float course=fairRepeat(h-.32,.76);
      float stagger=floor((h-.32)/.76);
      staff*=1.-smoothstep(2.3,5.2,h);
    #endif
    float foot=1.-smoothstep(0.,1.38,h);
    shade-=foot*.235;
    float line=fairGroove(course,.022,px.y);
    float lip=fairGroove(course-.041,.019,px.y);
    float joint=fairRepeat(st.x+stagger*1.43,2.86);
    float vertical=fairGroove(joint,.011,px.x);
    shade+=staff*(lip*.11-line*.30-vertical*.115);
    fairBump.y+=staff*(line-lip)*.13;
    fairBump.x+=staff*vertical*.13;
  #endif
  float finish=mix(.4,1.,max(staff,wood));
  #ifdef FAIR_FURNITURE
    finish=1.;
  #endif
  #if defined(FAIR_HALL) && defined(USE_MAP)
    // The atlas uses raised values for muntins on the 1893 panes.
    glass*=1.-smoothstep(.56,.72,sampledDiffuseColor.r);
  #endif
  if(wood>.0) {
    float grain=texture2D(uFairFinish,st*vec2(.53,1.83)+castField.rg*.013).a-.5;
    tone+=grain*.60*wood;
    fairBump.y+=grain*.12*wood;
  }
  diffuseColor.rgb*=shade*(1.+tone*finish*vec3(.91,1.,1.09));
  fairBump*=finish;
  fairGloss=max(.55*gilt,.23*wood);
  if(glass>.0) {
    // Pane-to-pane variation and cool sky at grazing angles. Keep
    // reflections in the physical lighting path as light levels change.
    vec3 v=normalize(vViewPosition);
    vec3 n=normalize(vNormal);
    float sky=dot(reflect(-v,n),viewMatrix[1].xyz);
    float ripple=castField.r*.15;
    float reflection=smoothstep(-.13,.37,sky+ripple);
    float oblique=1.-abs(dot(v,n));
    #ifdef FAIR_ADMIN
      // Snap variation to the sash grid. Outer pavilions have a pair
      // of bays per face. The inner returns have one bay per face.
      float bay=abs(abs(st.x)-26.688)-4.7;
      if(vFairFace.w>1.5) bay=abs(st.x)-33.08;
      vec2 pane=floor(vec2(bay/1.83,(h-3.1)/2.435));
      if(h<2.8) pane=vec2(step(0.,bay),-1.);
      if(vFairFace.w>.5 && vFairFace.w<1.5) pane=floor(vec2(st.x/3.81,(h-.28)/1.905));
    #elif defined(FAIR_HALL) && defined(USE_MAP)
      vec2 pane=floor(vMapUv*vec2(768./112.,256./40.));
    #else
      vec2 pane=vec2(0.);
    #endif
    float sheet=fract(dot(pane,vec2(.487,.683)));
    float gain=.33+reflection*.64+oblique*oblique*.41+sheet*.21;
    gain*=.85+smoothstep(.3,4.,h)*.15;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.092,.154,.196)*gain,glass*.82);
    fairBump*=.04;
    fairGloss=max(fairGloss,.84*glass);
    #ifdef FAIR_ADMIN
      // Recess the basement lights behind their painted outer frame.
      // Edges follow the paired 2.7816 x 1.62 m panels in arch().
      if(h<2.8 && glass>.8) {
        vec2 edge=vec2(1.3908,.81)-abs(vec2(abs(bay)-1.7568,h-1.52));
        float inset=min(edge.x,edge.y);
        float blur=clamp(max(px.x,px.y),.002,.12);
        float border=1.-smoothstep(.079-blur,.079+blur,inset);
        float shadow=1.-smoothstep(.08,.28,inset);
        float bead=fairGroove(inset-.047,.012,blur);
        float lower=step(edge.y,edge.x)*step(h,1.52);
        vec3 rim=vec3(.48,.405,.308)*(.67+.46*lower+.32*bead);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.57*shadow),rim,border);
        fairGloss*=1.-max(shadow,border);
      } else if(glass>.8) {
        // An inner shadow just inside the glazing bars.
        float sash=abs(fairRepeat(bay,1.83));
        float rail=min(abs(h-7.7752),abs(h-12.84));
        diffuseColor.rgb*=.65+.35*smoothstep(.07,.26,min(sash,rail));
      }
    #endif
  }
}
`;
const bump=/* glsl */`
if(vFairFace.w>=0.) {
  vec3 up=abs(dot(viewMatrix[1].xyz,normal))>.94?viewMatrix[2].xyz:viewMatrix[1].xyz;
  vec3 side=normalize(cross(up,normal));
  normal=normalize(normal+fairBump.x*side+fairBump.y*cross(normal,side));
  roughnessFactor=mix(roughnessFactor,.14,fairGloss);
}
`;

function coat(material,mode,tile) {
  const prior=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  const define='#define '+mode+'\n';
  material.onBeforeCompile=function(shader,renderer) {
    prior.call(this,shader,renderer);
    shader.uniforms.uFairFinish={value:tile};
    shader.vertexShader=define+varyings+(mode==='FAIR_FURNITURE'?'attribute float aFairObject;\n':'')
      +shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+project);
    shader.fragmentShader=define+varyings+library+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>'+surfaces)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>'+bump);
  };
  material.customProgramCacheKey=()=>key+'|fair-finish-1893:'+mode;
  material.needsUpdate=true;
}

const furniture=new Map([['bench',1],['awning',2],['kiosk',2],['balustrade',3],['bandstand',4]]);

// Called after all 1893 pieces are assembled, before the cloth hook.
// Furnishings otherwise share a material with foliage and free-standing
// flags. Separate the finish without splitting an instance batch.
export function finishFairSurfaces(meshes,confidence) {
  const materials=new Map();
  let goods;
  for(const mesh of meshes) {
    const name=mesh.name;
    let mode;
    if(name==='context:fair:administration-building-1893') mode='FAIR_ADMIN';
    else if(name==='context:fair:peristyle-1893') mode='FAIR_STONE';
    else if(name.startsWith('context:fair:district:')) mode='FAIR_HALL';
    else if(name.startsWith('context:fair:furnishing:')) {
      const kind=furniture.get(name.split(':').pop());
      if(!kind) continue;
      if(!goods) {
        goods=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.85});
        confidence?.patch(goods);
      }
      mesh.material=goods;
      const ids=new Uint8Array(mesh.geometry.attributes.position.count).fill(kind);
      mesh.geometry.setAttribute('aFairObject',new THREE.BufferAttribute(ids,1));
      mode='FAIR_FURNITURE';
    } else continue;
    materials.set(mesh.material,mode);
  }
  if(!materials.size) return;
  const tile=surfaceTile();
  let users=materials.size;
  for(const [material,mode] of materials) {
    coat(material,mode,tile);
    function dispose() {
      material.removeEventListener('dispose',dispose);
      if(!--users) tile.dispose();
    }
    material.addEventListener('dispose',dispose);
  }
}
