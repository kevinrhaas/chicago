// SPDX-License-Identifier: GPL-3.0-or-later
// The White City's "staff" was a cast, painted facing on a temporary
// frame. Use low relief and a few scored courses rather than masonry
// blocks on every surface. Official Views 13, 23, 26 and 36 show the base,
// deep reveals, horizontal rustication, sash and bandstand panels.
import * as THREE from 'three';
import { pigmentKey, pigments } from './fair-pigments.js';
import { tagStaffRuns } from './staff-halls-1893.js';
import { hallBehindGlsl } from './fair-openings-1893.js';

// The custom elevations build the skylights, metalwork and joinery from
// solid faces, outside the sash atlas. Use the builders' own swatches so
// that white staff, deep recesses and matte painted trim remain distinct.
const crystal=pigments([0x9db4ac,0xadc2ba,0x92ada6,0xb3c7c1]); // Horticulture
const panes=pigments([
  0x98aaa8,0x9fb7be,0x9ca9ab,0x67787c,0xa7b5b1,0x668088,0x6d8183,0x69767c,
  0x788f90,0x7d9b9b,0x3c413e,0x3d4548,0x83999e,0xa7ccd1,0x93afb8,0x839eaa,
]);
const wood=pigments([
  0x5d4a3d,0x46372e,0xa58a6c, // Ho-o-den cedar, beams and oak
  0x583c2b,0x382920,0x865c3a,0x603826,0x654437,0x77503c, // German and Austrian timber
  0x8d5a41,0x7e4f2c,0x533729,0x72382c,0x695746,0x977654,0x584733,
]);
const metal=pigments([
  0x906e41,0x827361,0x997444,0x88693e,0x796747,0xaf844b,0xa37541,0x7c623d,
  0x826b4f,0x634132,0x514334,0xc29349,0xad6b24,0x65746c,0x73493f,0x47675f,
  0x566469,0x565959,0x4b665f,0x668476,0x5a615d,0x6d7067,0xb2b5a9,0x343c3c,
  0xe9b341,0xffdf81,0xdfad55,0xd8b162,0xd3a34d,0xac7936,
]);

// A single lookup per untextured triangle, with one byte per vertex.
const finishes=new Map();
for (const [colors,kind] of [[panes,1],[metal,2],[wood,3],[crystal,5]]) {
  for (const swatch of colors) finishes.set(swatch,kind);
}
function hallFinishes(geometry) {
  const {position,color,uv}=geometry.attributes;
  const faces=new Uint8Array(position.count);
  const p=position.array, rgb=color.array;
  for (let i=0;i<faces.length;i+=3) {
    if (uv.array[2*i]<.875) continue;
    const j=3*i;
    const paint=pigmentKey(rgb[j],rgb[j+1],rgb[j+2]);
    let kind=finishes.get(paint);
    if (!kind) continue;
    if (kind===3) {
      const dx=Math.max(p[j],p[j+3],p[j+6])-Math.min(p[j],p[j+3],p[j+6]);
      const dy=Math.max(p[j+1],p[j+4],p[j+7])-Math.min(p[j+1],p[j+4],p[j+7]);
      const dz=Math.max(p[j+2],p[j+5],p[j+8])-Math.min(p[j+2],p[j+5],p[j+8]);
      kind=dy*dy>dx*dx+dz*dz ? 4 : 3;
    } else if (kind===5) {
      // horticulture-1893.js uses strip(a,b,c,d) for both the narrow
      // dome chords and long gallery roofs. Pack each corner alongside
      // the kind to keep the secondary bars on the actual taper.
      if (i+5<faces.length && p[j]===p[j+9] && p[j+1]===p[j+10] && p[j+2]===p[j+11]) {
        const length=Math.hypot(p[j+3]-p[j],p[j+5]-p[j+2]);
        kind=length>20 ? 6 : 5;
        faces.set([kind,kind+8,kind+24,kind,kind+24,kind+16],i);
        i+=3;
        continue;
      }
      kind=1; // Unpaired face, retain plain glass.
    }
    faces[i]=faces[i+1]=faces[i+2]=kind;
  }
  // T-4615: the walls of the staff halls, so no masonry photograph is laid on their plaster.
  tagStaffRuns(faces,geometry.userData.staffRuns1893);
  geometry.setAttribute('aFairObject',new THREE.BufferAttribute(faces,1));
}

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
varying float vFairStaffHall; // 1 on a hall faced in staff (staff-halls-1893.js)
`;
const project=/* glsl */`
{
  vec3 p=position;
  float kind=0.0, glass=0.0, wood=0.0, gold=0.0;
  float pale=smoothstep(.31,.65,color.r)*smoothstep(.34,.64,color.b/max(.01,color.r));
  vFairStaffHall=0.0;
  #ifdef FAIR_FURNITURE
    kind=aFairObject;
    p*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    // Glazed bays below the music platform, between the apron and sill.
    if(kind>3.5) {
      if(position.y>.09 && position.y<.22
         && color.g>.052 && color.g<.068 && color.b>.047) glass=1.;
      // The apron below the sill sits at .986 and .990 of the wall
      // apothem. Skip the projecting columns and sides of the steps.
      if(position.y<.07 && abs(dot(position.xz,normal.xz)-.451)<.002) kind=5.;
      // Dark oak of the 17 treads and risers only.
      if(color.g>.061 && color.g<.065 && color.b<.035) wood=1.;
    }
    if(kind<2.5) {
      // Bench slats and the stained wood of the awning stands.
      wood=step(.09,color.r);
      pale=0.0;
    }
  #elif defined(FAIR_SHOPS)
    // Single sheets of plate glass, tagged independently of the sky gradient.
    glass=aFairObject;
    pale=0.;
    gold=float(color.r>.79 && color.g>.57 && color.b<.29);
    wood=(1.-glass)*(1.-gold);
  #elif defined(FAIR_HALL)
    // The opening atlas assigns the first 112 texels to glass, the
    // next 112 to door panels and the final white strip to solid faces.
    glass=1.0-step(.4375,uv.x);
    wood=step(.4375,uv.x)*(1.0-step(.875,uv.x));
    pale*=step(.875,uv.x);
    kind=mod(aFairObject,8.);
    vFairStaffHall=step(63.5,aFairObject)+step(127.5,aFairObject); // 2: no cast joints
    if(kind>.5) {
      pale=0.;
      if(kind<1.5 || kind>4.5) glass=1.;
      else if(kind<2.5) gold=1.;
      else wood=1.;
    }
    p.xz-=vec2(4500.,11500.);
  #elif defined(FAIR_RIDE)
    // Local metres on the rotating batches keep the grain attached as
    // the cars move. The viaduct alone uses Chicago coordinates.
    if(p.x>1000.) p.xz-=vec2(3371.,11109.);
    pale*=step(.004,length(color-vec3(.7454,.7157,.6240))); // whitewashed boards and canvas (ferris-station-1893.js)
    glass=1.-step(.003,length(color-vec3(.0382,.0630,.0931)));
    wood=float(color.r>.074 && color.r>color.g*1.27 && color.g>color.b*1.33);
    gold=1.-step(.007,length(color-vec3(.4678,.2582,.0612)));
  #elif defined(FAIR_ADMIN)
    // The Administration builder uses uniform swatches per face.
    // Only its plaster is coursed: columns, sashes and mouldings are smooth trim.
    pale*=1.-smoothstep(.93,.97,color.r);
    // Match its three gray window panes and the deeply recessed entry.
    glass=float(color.g>.043 && color.g<.13 && abs(color.r-color.b)<.019);
    float depth=abs(dot(position.xz,normal.xz));
    if(color.g<.02 && abs(depth-26.72)<.04) {
      kind=1.0;
      glass=.135;
    } else if(depth<16.) kind=2.;
    if(depth>25.8 && depth<25.95 && color.r<.09 && color.g>.022) wood=1.;
    gold=float(color.r>.59 && color.g>.29 && color.b<.31);
  #elif defined(FAIR_STONE)
    // Tapered shafts in peristyle-1893.js have a 0.24 m change in
    // radius over 16.524 m. Flat walls and piers use the usual courses.
    if(uv.y>900.) {
      kind=2.;
      pale=0.;
    } else if(position.y<26. && abs(normal.y-.01452)<.001) {
      kind=1.;
      pale=0.;
    }
    p.xz-=vec2(4500.,11500.);
  #endif
  vec2 st=abs(normal.y)>.74?p.xz:vec2(dot(p.xz,vec2(normal.z,-normal.x)),p.y);
  #ifdef FAIR_HALL
    // Align the grain with tall posts and the secondary lights with
    // each of the 21 gallery bays or 24 main dome chords (plate 43).
    if(kind>4.5) {
      float corner=floor(aFairObject/8.);
      st=vec2(mod(corner,2.),floor(corner/2.));
      st.x*=kind>5.5 ? 21.*6. : 6.;
    } else if(kind>3.5) st=st.yx;
  #endif
  #ifdef FAIR_STONE
    if(kind>1.5) st=uv-vec2(0.,1000.);
    else if(kind>.5) st=vec2(uv.x*4.398,position.y);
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
  float tone=castField.r*.40+tool.r*.25;
  float shade=1.;
  fairBump=.105*castField.gb+.17*vec2(-tool.b,tool.g);
  #ifdef FAIR_RIDE
    // Wear at the foot of the lining and a fine horizontal joint on
    // the pale painted panels. Keep these off tread tops and glazing.
    float seam=fairRepeat(h,.263);
    float joint=fairGroove(seam,.006,px.y);
    shade-=.22*joint*staff+.09*wood*(1.-smoothstep(.0,.61,abs(h)));
    fairBump.y+=sign(seam)*staff*.124*joint;
  #elif defined(FAIR_FURNITURE)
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
      // Plate 26. The board edges sit under a pale nosing.
      float edge=fairRepeat(h,.278/17.);
      shade-=wood*.56*fairGroove(edge+.003,.002,fwidth(h));
      // Give the apron panels and their raised lower lip a raking light.
      if(kind>4.5) {
        float nearSill=smoothstep(.04,.078,h);
        float stepDown=fairGroove(h-.061,.002,fwidth(h));
        float ledge=fairGroove(h-.026,.002,fwidth(h));
        shade+=.38*ledge-.51*stepDown-.39*nearSill;
      }
      shade-=.25*(1.-smoothstep(.0,.043,abs(h-.25)));
    }
  #elif defined(FAIR_SHOPS)
    // A raking shadow beneath the projecting sign and rain-darkened sills.
    shade-=.18*(1.-smoothstep(.0,.18,h));
    shade-=.31*(1.-smoothstep(.0,.26,abs(h-3.20)));
    shade-=.14*(1.-smoothstep(.0,.09,abs(h-.34)));
  #else
    #ifdef FAIR_ADMIN
      // The four pavilions have a 3.4 m basement. The 0.7 m courses
      // line up with the joints cut into the corner piers.
      float course=fairRepeat(h-5.064,.6994);
      float stagger=floor((h-5.064)/.6994);
      float trim=min(abs(h-17.9),abs(h-3.5));
      shade-=.23*(1.-smoothstep(.02,.59,trim));
      shade-=.17*(1.-smoothstep(.0,.76,abs(h-37.6)));
      staff*=1.-smoothstep(16.2,16.35,h);
    #else
      h-=1.72;
      #ifdef FAIR_STONE
        h+=.08;
        // Plate 13 shows vertical grooves ending below the capitals.
        // Assume 24 flutes, using the cylinder UV seam for the join.
        if(vFairFace.w>1.5) {
          // Staggered paving with a recessed edge and worn shoulders.
          float row=floor(st.y/.5);
          float u=st.x+.5*mod(row,2.);
          vec2 d=vec2(fairRepeat(u,1.),fairRepeat(st.y,.5));
          vec2 seam=vec2(fairGroove(d.x,.006,px.x),fairGroove(d.y,.006,px.y));
          float block=fract(52.982*fract(dot(vec2(floor(u),row),vec2(.06711,.00584))));
          shade+=.079*(block-.5)*(1.-smoothstep(.06,.32,max(px.x,px.y)));
          shade-=.41*max(seam.x,seam.y);
          shade-=.14*(1.-smoothstep(.3,.9,4.5-abs(st.y-30.)))*step(25.5,st.y)*step(st.y,34.5);
          tone*=2.9;
          fairBump+=.29*sign(d)*seam;
        } else if(vFairFace.w>.5) {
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
      #ifdef FAIR_HALL
        staff*=1.-step(1.5,vFairStaffHall);
      #endif
    #endif
    float foot=1.-smoothstep(0.,1.38,h);
    shade-=foot*(.235-.22*castField.r);
    float line=fairGroove(course,.022,px.y);
    float lip=fairGroove(course-.041,.019,px.y);
    float joint=fairRepeat(st.x+stagger*1.43,2.86);
    float vertical=fairGroove(joint,.011,px.x);
    // Bevel below each bed, a narrow shadow under its projecting edge
    // and light washing down the face of the next cast.
    float bevel=fairGroove(course+.049,.032,px.y);
    shade+=staff*(bevel*.16-line*.39-lip*.16-vertical*.18);
    fairBump.y+=staff*(bevel-lip)*.31;
    fairBump.x+=staff*vertical*sign(joint)*.19;
  #endif
  float finish=mix(.4,1.,max(staff,wood));
  #ifdef FAIR_FURNITURE
    finish=1.;
  #endif
  #if defined(FAIR_HALL) && defined(USE_MAP)
    // Read the existing 112 x 256 opening strip in atlas texels.
    // Keep the recessed door panels and glazing bars aligned with
    // openingAtlas() even on the arched tops and partial openings.
    // T-4776. The postal panels expand the map to 768 x 512. The
    // transform has already divided by the actual atlas dimensions.
    vec2 atlas=vMapUv*vec2(textureSize(map,0));
    vec2 footprint=fwidth(atlas);
    bool door=wood>.0 && vFairFace.w<.5;
    vec2 pitch=vec2(door?56.:112./3.,40.);
    if(door) atlas.x-=112.;
    vec2 grid=(atlas-vec2(0.,1.))/pitch;
    if(door) {
      // Two recessed kick panels and the darker lights above.
      vec2 cell=vec2(mod(atlas.x,56.)-28.,atlas.y-33.);
      vec2 panel=vec2(21.,23.)-abs(cell);
      float rim=min(panel.x,panel.y);
      float pxDoor=max(footprint.x,footprint.y);
      float rebate=fairGroove(rim,2.7,pxDoor);
      float lower=step(panel.y,panel.x)*step(cell.y,0.);
      float frame=fairGroove(rim+3.5,2.2,pxDoor);
      shade+=frame*.57+rebate*(lower*1.18-.53)
        -.43*fairGroove(atlas.x-56.,.9,footprint.x);
      fairBump-=.32*sign(cell)*rebate*step(panel,panel.yx);
      st=mix(st,st.yx,step(21.,abs(cell.x)));
      glass=.52*smoothstep(62.,65.,atlas.y);
      // T-4621: hardware. A pull on a plate on each meeting stile at hand height, and the
      // knuckles of three hinges on each hanging stile, sized in metres whatever the
      // opening's size (the atlas stretches with the door; the wall's own metres do not).
      vec2 perM=footprint/max(px,vec2(1e-5));
      if(pxDoor<1.2 && perM.x>4. && perM.y>4.) {
        float leaf=mod(atlas.x,112.);
        vec2 hand=vec2(abs(leaf-55.5)/perM.x,atlas.y/perM.y);
        // Keep the projections under the modelled grips, 13 cm either
        // side of centre. The UV range runs from 1 to 110 atlas texels.
        float stile=.26;
        float blurM=pxDoor/perM.y;
        vec2 plate=vec2(min(.045,stile*.36),.17)-abs(hand-vec2(stile*.5,1.08));
        float onPlate=smoothstep(-blurM,blurM,min(plate.x,plate.y));
        vec2 pull=vec2(min(.014,stile*.12),.11)-abs(hand-vec2(stile*.5,1.08));
        float onPull=smoothstep(-blurM,blurM,min(pull.x,pull.y));
        float hang=min(leaf,112.-leaf)/perM.x;
        float knuckle=min(min(abs(hand.y-.24),abs(hand.y-1.12)),abs(hand.y-2.0));
        float onHinge=smoothstep(-blurM,blurM,min(.016-abs(hang-.016),.06-knuckle));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.085,.06),max(onPlate,onHinge)*.9);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.36,.15),onPull);
        glass*=1.-max(onPlate,onHinge);
        wood*=1.-onPull;
      }
    }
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
    float oblique=1.-abs(dot(v,n));
    float visibility=1.-smoothstep(.12,.65,max(px.x,px.y));
    #ifdef FAIR_ADMIN
      // Snap variation to the sash grid. Outer pavilions have a pair
      // of bays per face. The inner returns have one bay per face.
      float bay=abs(abs(st.x)-27.)-4.26;
      if(vFairFace.w>1.5) bay=abs(st.x)-33.08;
      // Rail heights follow arch() and the semicircular fan.
      float low=min(abs(h-6.1),abs(h-7.95));
      float high=min(abs(h-10.1),abs(h-12.42));
      float rail=min(min(low,high),abs(h-14.35));
      float row=step(6.1,h)+step(7.95,h)+step(10.1,h)
        +step(12.42,h)+step(14.35,h);
      vec2 pane=vec2(floor(bay/1.345),row);
      if(h<2.8) pane=vec2(step(0.,bay),-1.);
      if(vFairFace.w>.5 && vFairFace.w<1.5) pane=floor(vec2(st.x/3.81,(h-.28)/1.905));
    #elif defined(FAIR_HALL) && defined(USE_MAP)
      vec2 pane=floor(grid);
      vec2 reveal=min(min(atlas-vec2(4.,door?62.:5.),vec2(108.,250.)-atlas),
        abs(fract(grid+.5)-.5)*pitch-vec2(1.5,1.));
      float margin=min(reveal.x,reveal.y);
      float blur=max(.6,max(footprint.x,footprint.y));
      visibility*=1.-smoothstep(4.,18.,blur);
      float bars=1.-smoothstep(-blur*.55,blur*.55,margin);
      float relief=1.-smoothstep(.0,5.,margin);
      vec3 sash=diffuseColor.rgb*(.81+.43*bars);
      if(vFairFace.w>.5) {
        // The white strip has no painted bars. Preserve the framing
        // modelled in the hall builders. Plate 43 also shows fine
        // divisions and bands of reflected light on the crystal roof.
        pane=vec2(0.);
        bars=0.;
        relief=0.;
        if(vFairFace.w>4.5) {
          pane=floor(st);
          float bar=fairGroove(fairRepeat(st.x,1.),.027,px.x);
          float lap=fairGroove(fairRepeat(st.y,1.),.021,px.y);
          bars=max(bar,lap);
          sash=vec3(.11,.16,.14);
        }
      } else {
        glass*=1.-mix(smoothstep(.56,.72,sampledDiffuseColor.r),bars,visibility);
      }
    #elif defined(FAIR_FURNITURE)
      // All seven faces on each 10.5 m stand have the same three
      // windows. The strips are .273 of a face apart at .978 radius.
      float pitch=.273*.978*.3781*10.5;
      vec2 pane=vec2(floor(st.x/pitch+.5),0.);
    #elif defined(FAIR_RIDE)
      vec2 pane=vec2(floor(st.x/1.622+.5),step(-.63,h));
    #else
      vec2 pane=vec2(0.);
    #endif
    // A dark interior seen behind sheet glass. Small differences in
    // tilt and rolled surfaces break the reflected horizon at each bar.
    // Both light and shadow continue through the normal lighting pass.
    float sheet=(fract(dot(pane,vec2(.487,.683)))-.5)*visibility;
    float angle=sky+castField.r*.052+sheet*.067;
    float field=smoothstep(.02,.19,angle);
    float paleSky=field*(1.-smoothstep(.19,.68,angle));
    float gleam=oblique*oblique;
    vec3 tint=mix(vec3(.056,.070,.078),vec3(.081,.135,.174),field)
      +paleSky*vec3(.109,.108,.092);
    tint*=(.96+gleam*.88+sheet*.57)*(.78+.22*smoothstep(.3,4.,h));
    #ifdef FAIR_SHOPS
      // HABS IL-1062, photograph 1. Across the deep display cases the
      // pale sky grows brighter along the row at grazing angles. Use the
      // reflected elevation so the horizon moves with the observer.
      float aboveStreet=smoothstep(-.024,.105,sky+castField.r*.083);
      float wash=(.21+.79*aboveStreet)*(.165+.61*gleam)*visibility;
      tint=mix(tint,vec3(.82,.875,.91),wash);
    #endif
    #ifdef FAIR_FURNITURE
      // Light from across the Court, strongest at eye level. Narrow
      // shadows on either side and behind the projecting head.
      float jamb=.47*pitch-abs(st.x-pane.x*pitch);
      float edge=min(jamb,10.5*min(.196-h,h-.110));
      float reveal=1.-smoothstep(.0,.11,edge);
      // Approximate the bright walls over a dark band of ground.
      // A 9.4 m rhythm at about 60 m echoes the pavilion bays. The
      // return varies with the observer, fading toward the side faces.
      float horizon=sky+castField.r*.011+sheet*.025;
      float bearing=dot(v,cross(viewMatrix[1].xyz,n))+castField.g*.009;
      float bay=abs(fairRepeat(bearing+sheet*.02,9.4/60.));
      float light=smoothstep(-.072,.017,horizon)*(1.-smoothstep(.16,.34,horizon));
      float openings=1.-smoothstep(.038,.054,bay);
      light*=1.-.62*openings*smoothstep(.012,.034,horizon);
      light*=(1.-smoothstep(.12,.40,oblique))*visibility;
      tint+=vec3(.86,.86,.80)*light*(.83+.5*sheet);
      tint*=1.-.85*reveal*visibility;
    #endif
    #ifdef FAIR_HALL
      // Keep the colour and lightness of the custom roof glass.
      if(vFairFace.w>.5) {
        tint=diffuseColor.rgb*(.63+.38*field+.49*gleam+.23*sheet)
          +paleSky*vec3(.11,.105,.09);
        if(vFairFace.w>4.5) {
          float glint=1.-smoothstep(.02,.21,abs(angle-.48));
          tint+=glint*vec3(.21,.20,.17);
        }
      } else if(abs(dot(n,viewMatrix[1].xyz))<.3) {
        // T-4621: the hall behind its wall glass (fair-openings-1893.js HALL_BEHIND).
${hallBehindGlsl}
        // T-4777. Glancing daylight on the upper glass, cut by the
        // recessed sash. The return falls away with the pane's footprint.
        float air=smoothstep(-.12,.18,angle)*(1.-smoothstep(.2,.65,angle));
        tint+=vec3(.056,.085,.115)*air*(1.-relief)*visibility;
      }
    #endif
    #ifdef FAIR_ADMIN
      // T-4621: and behind the Administration Building's lights above the basement.
      if(h>2.8 && glass>.8 && abs(dot(n,viewMatrix[1].xyz))<.3) {
${hallBehindGlsl}
      }
    #endif
    diffuseColor.rgb=mix(diffuseColor.rgb,tint,glass*.86);
    fairBump=mix(fairBump,vec2(castField.r*.029,castField.r*.04+sheet*.036),glass);
    fairGloss=max(fairGloss,.84*glass);
    #if defined(FAIR_HALL) && defined(USE_MAP)
      diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.51*relief*visibility),sash,bars*visibility);
    #endif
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
        float sash=abs(fairRepeat(bay,1.345));
        float arch=2.69-length(vec2(bay,max(0.,h-12.9)));
        float inset=min(min(sash,rail),min(arch,h-4.52));
        if(abs(st.x)<6.) inset=1.;
        float shadow=1.-smoothstep(.07,.24,inset);
        float bead=fairGroove(inset-.08,.017,max(px.x,px.y));
        diffuseColor.rgb*=1.-shadow*.63*visibility;
        diffuseColor.rgb+=bead*vec3(.14,.12,.09);
        fairGloss*=1.-shadow*visibility;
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
  #if defined(FAIR_HALL) && !defined(CHI_ROUGH_LIGHT_3748)
    // A partial metallic response retains the colour of aged bronze
    // and painted iron even under an overcast environment.
    metalnessFactor=mix(metalnessFactor,.31,vFairFinish.w);
  #endif
}
`;

function coat(material,mode,tile) {
  const prior=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  const define='#define '+mode+'\n';
  material.onBeforeCompile=function(shader,renderer) {
    prior.call(this,shader,renderer);
    shader.uniforms.uFairFinish={value:tile};
    const tagged=mode==='FAIR_FURNITURE'||mode==='FAIR_SHOPS'||mode==='FAIR_HALL';
    shader.vertexShader=define+varyings+(tagged?'attribute float aFairObject;\n':'')
      +shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+project);
    shader.fragmentShader=define+varyings+library+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>'+surfaces)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>'+bump);
  };
  material.customProgramCacheKey=()=>key+'|fair-finish-1893-4:atlas:'+mode;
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
    else if(name==='context:fair:peristyle-1893' || name.startsWith('context:fair:crossing:stone:')) mode='FAIR_STONE';
    else if(name.startsWith('context:fair:ferris-') || name==='context:fair:woodlawn-viaduct-1893') mode='FAIR_RIDE';
    else if(name.startsWith('context:fair:district:')) {
      hallFinishes(mesh.geometry);
      mode='FAIR_HALL';
    }
    else if(name==='context:fair:shops_57th_1893') {
      mesh.material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.85});
      confidence?.patch(mesh.material);
      mode='FAIR_SHOPS';
    } else if(name.startsWith('context:fair:furnishing:')) {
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
