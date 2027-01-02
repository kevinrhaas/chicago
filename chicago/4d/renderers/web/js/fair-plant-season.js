import { Vector3 } from 'three';
import { WET_UNIFORMS } from './rain-wet.js';
import { seasonUniforms } from './season.js';
import { GUST_GLSL, WIND_FRAME_GLSL, uGustClock, uTownWind } from './wind-gust.js';

// Fill a turned pot with a low, broken mound. The perimeter is the actual
// inner rim so there is no bright crack when the bedding is removed. Keep
// the relief fixed all year and independent of the random flower stream.
export function potSoil(rim, height, detail, face, petal) {
  const n = rim.length, centre = [.018,height,-.032];
  // These vertices touch the vessel but do not share its normals.
  rim=rim.map(p=>p.slice());
  const inner = rim.map(([x,,z],i) => {
    const r = .62+.11*Math.sin(i*13.8);
    return [r*x, height-.007+.008*Math.sin(i*7.9), r*z];
  });
  for (const v of [...rim,...inner,centre]) v.soil=true;
  for (let i=0;i<n;i++) {
    const j=(i+1)%n;
    if (!detail) { face(rim[i],centre,rim[j],[.51,1,.51]); continue; }
    const k=.87+.061*Math.cos(i*4.8), v=.87+.061*Math.cos(j*4.8);
    face(rim[i],inner[i],inner[j],[.42,k,v]);
    face(rim[i],inner[j],rim[j],[.42,v,.42]);
    face(inner[i],centre,inner[j],[k,.81,v]);
    // A dropped petal rests on a single soil triangle. Interpolate
    // its exact incline, raising only the lip and the central fold.
    if (petal && i%5===2) {
      const start=.11+.27*(1+Math.sin(8*i)), length=.18+.055*Math.cos(i);
      const at=(t,x,y)=>{
        const mix=start+length*t, side=(x+1)*.5;
        const pos=rim[i].map((a,k)=>(a*side+rim[j][k]*(1-side))*(1-mix)+inner[j][k]*mix);
        pos[1]+=y;
        return [...pos,x,t];
      };
      const foot=at(0,0,.0009), left=at(.54,-1,.001), right=at(.54,1,.0017);
      const fold=at(.61,.02,.003), tip=at(1,.18,.004);
      petal(foot,left,fold); petal(foot,fold,right);
      petal(left,tip,fold); petal(fold,tip,right);
    }
  }
}

// Pack XYZ displacement from the floret centre and a cohort into two
// floats on the existing garden attribute. A 10-bit signed coordinate
// covers ±.5 local units. Preserve zero offsets exactly at the stem join.
// Stems, pots and the older two-component leaf attribute all have z=0.
export function petalOffset(out, p, centre, advance=0, width=1, height=1, depth=1) {
  // A negative day slot on fixed geometry denotes exposed soil.
  if (!centre) { out.push(0,p.soil?-1:0); return; }
  const x = Math.round(1024*(p[0]-centre[0])/width)+512;
  const y = Math.round(1024*(p[1]-centre[1])/height)+512;
  const z = Math.round(1024*(p[2]-centre[2])/depth)+512;
  const cohort = 128+Math.round(125*Math.sin(centre[0]*44+centre[1]*57+centre[2]*71));
  // Ten bits for height, eight for cohort and six for the form's
  // seasonal offset in days. Their sum still fits exactly in a float.
  out.push(x+1024*z, y+1024*cohort+262144*(32+advance));
}

// fairPlant.x identifies fixed supports (0), shoots (1), long-lived flowers
// (2) and summer flowers (3). The second coordinate is flex above the root.
// Both expositions use the town clock and keep the vessel immobile.
export function fairPlantSeason(shader, { blades = false, hedge = false, shadow = false } = {}) {
  Object.assign(shader.uniforms,{uGustClock,uTownWind, fairDay:seasonUniforms.uChiPlantDay, fairFresh:seasonUniforms.uChiSpringView,
    fairHeat:seasonUniforms.uChiWilt, fairDew:seasonUniforms.uChiDew,
    fairFall:seasonUniforms.uChiLitter, fairRain:WET_UNIFORMS.chiWetP,
    fairBeds:seasonUniforms.uChiBeds, fairBloom:seasonUniforms.uChiBloom, fairWinter:seasonUniforms.uChiBare, fairSnow:seasonUniforms.uChiSnow});
  const tags = hedge ? '' : 'attribute vec2 fairPlant;';
  const outline = blades ? 'attribute vec4 gardenLeaf;' : hedge ? '' : 'attribute vec4 garden;';
  const offset = blades ? 'gardenLeaf.zw' : hedge ? 'vec2(0.)' : 'garden.zw';
  shader.vertexShader = `${tags} ${outline} varying vec2 fairUv; varying vec4 fairPetal;
    uniform float uGustClock, fairDay, fairHeat, fairFresh, fairFall, fairSnow, fairWinter, fairBloom, fairBeds;
    uniform vec4 fairRain;
    varying vec2 fairPart;
    ${GUST_GLSL}
    ${WIND_FRAME_GLSL}
  `+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    fairPart = ${hedge ? 'vec2(1.,.4*clamp(position.y,0.,1.))' : 'fairPlant'};
    fairPetal = vec4(0.);
    fairUv = ${blades ? 'gardenLeaf.xy' : 'vec2(0.,-1.)'};
    bool bedding = ${blades ? 'fairUv.x>2.' : hedge ? 'false' : 'fairPart.x>.5'};
    if (fairUv.x>2.) fairUv.x-=4.;
    // T-4286. Upper geranium petals occupy a second four-unit band
    // within the tender bedding. Clear both flags before contouring.
    float upper = fairUv.x>2. ? 1. : 0.;
    fairUv.x-=4.*upper;
    // Packed day code 63 marks a petunia. The seed capsule stays on
    // the shoot when the corolla is spent, until the bedding comes out.
    vec2 encoded = ${offset};
    if (encoded.y<0.) fairUv=position.xz+vec2(4.,-1.);
    bool capsule = encoded.y>=63.*262144.;
    ${blades||hedge?'':`
    if (garden.y>5.5) fairUv=(uv-vec2(.25,.5))/vec2(.121,.21)-vec2(0.,17.);
    `}
    // Collapse whole flowers (including centres) in both colour and shadow passes.
    float rank = fract(dot(instanceMatrix[3].xz, vec2(.581,.793)));
    // Fallen petals lie still. Clear them with their own vessel.
    if (fairUv.y < -15.) {
      if (fairDay<167.+17.*rank || fairBeds<.1+.76*rank || fairSnow>.5) transformed=vec3(0.);
    } else if (bedding && fairBeds<.1+.76*rank) {
      transformed=vec3(0.);
    } else if (fairPart.x>1.5 && (fairWinter>.5 || fairFresh>.5 || fairSnow>.5 ||
        (!capsule && fairPart.x>2.5 && (fairFall>.5 || fairBloom<rank*.82)))) {
      transformed = vec3(0.);
    } else if (fairPart.x > .0 && fairSnow < .5) {
      float headLag=0.;
      if (encoded.x<0.) {
        fairUv = encoded+vec2(2.,0.);
        ${blades||hedge?'':'fairPetal.w=(garden.y-1.)/.48;'}
      }
      if (encoded.x>0.) {
        ${blades||hedge?'':`
        if (garden.y>4.5) {
          fairUv=vec2(0.,-2.);
        } else if (garden.y>1.5) {
          fairUv=(uv-vec2(.25,.5))/vec2(.121,.21);
          fairUv.y-=garden.y<2.5 ? 5. : garden.y<3.5 ? 13. : 9.;
        }`}
        vec3 local = (vec3(mod(encoded,1024.),floor(encoded.x/1024.))-512.)/1024.;
        // Stagger flowering within each cluster as well as between planters.
        // The autumn cohort flowers later. Retain a smaller, dry receptacle.
        float cohort = fract(floor(encoded.y/1024.)/256.);
        float advance = capsule ? 0. : floor(encoded.y/262144.)-32.;
        float day = fairDay + advance + (fract(cohort+rank)-.5)*59. - (fairPart.x<2.5 ? 11. : 0.);
        // Keep spent and just-opened neighbours in the summer flush.
        float bud = 1.-smoothstep(143.,178.,day);
        float wilt = smoothstep(202.,242.,day);
        float seed = smoothstep(233.,274.,day);
        float reach = length(local);
        // Keep the capsule full as the trumpet dries. All vertices at
        // the throat share the transform, including the green calyx.
        float mature = capsule ? seed : 0.;
        transformed.xz -= local.xz*(.68*bud+.21*wilt+.54*seed-.58*mature);
        transformed.y += reach*(.61*bud-.41*wilt)*(1.-seed)-local.y*(.62*seed-.79*mature);
        // Heat bends open corollas first. Their outer lips wither sooner
        // than the receptacle. Neither deformation displaces the stem.
        float lip = 0.;
        if (fairUv.y < -11.) lip=smoothstep(.48,1.,length(fairUv+vec2(0.,13.)));
        else if (fairUv.y < -3. && fairUv.y > -7.) lip=smoothstep(.46,.99,fairUv.y+5.);
        transformed.y -= reach*lip*(.23*fairHeat+.13*wilt)*(1.-bud)*(1.-seed);
        // Once tissue has browned, the next unit measures seed set.
        // Leave the ovary in place as the free edge tears inward.
        // In a trumpet the spare component carries flower variation
        // instead of the flag for a geranium's upper petals.
        fairPetal = vec4(bud,wilt+seed,smoothstep(.008,.058,reach),fairUv.y < -11. ? cohort : upper);
        fairPetal.y += lip*wilt*(1.-wilt)*.7;
        // Water-laden open heads trail the shoot by up to a fifth of a
        // second. Zero at the attachment keeps every filament connected.
        headLag = (.27+.17*clamp(fairRain.x,0.,1.))*smoothstep(.0,.061,reach)
          *(1.-.68*bud)*(1.-.61*seed);
      }
      // Blade coordinates start at the petiole, including palmate leaves.
      if (fairUv.y>=0. && fairUv.y<9.) {
        float blade = fairUv.y>1.5 ? length(fairUv-vec2(0.,3.)) : fairUv.y;
        float wilt = max(fairHeat,.73*fairFall);
        float edge = fairUv.y>1.5 ? 0. : abs(fairUv.x);
        transformed.y -= wilt*((.019+.04*fairPetal.w)*blade*blade+.009*edge*edge);
      }
      vec3 gardenP = (instanceMatrix * vec4(position,1.)).xyz;
      float phase = dot(gardenP.xz,vec2(1.4,.9))-headLag;
      transformed.y -= .035*fairRain.x*fairPart.y*fairPart.y;
      float sway = sin(uGustClock*2.199114858+phase) + .32*sin(uGustClock*4.398229715+phase*2.);
      float bend = .03*fairPart.y*fairPart.y*chiTownGust(gardenP)*sway;
      transformed += chiWindToLocal(vec3(uTownWind.x,-.12,uTownWind.y)*bend,mat3(instanceMatrix));
    }
  `);
  // Use the same margins in daylight, depth and distance passes.
  const margin = `
    // The packed blade plane is local to a single petal. Cut each
    // rounded tip separately, even where it overlaps its neighbour.
    float shedding=max(.0,fairPetal.y-1.);
    if (fairUv.y < -15.) {
      vec2 p=fairUv+vec2(0.,17.);
      if (abs(p.x)>.82*sin(3.141593*p.y)) discard;
    } else if (fairUv.y < -11.) {
      vec2 p=fairUv+vec2(0.,13.);
      float a=atan(p.y,p.x+.00001);
      // Five overlapping lobes with rounded shoulders and narrow sinuses.
      // Offset their folds on each corolla, keeping the outline inside
      // the support ring in both the colour and shadow passes.
      float phase=6.283185*fairPetal.w;
      float sinus=.5-.5*cos(5.*a+.21*sin(3.*a+phase));
      float edge=.966-.131*sinus*sinus+.016*cos(3.*a+phase)+.007*sin(17.*a+phase);
      float split=.91+.09*sin(a*7.);
      edge=mix(edge,.14,smoothstep(.0,split,shedding));
      if (length(p)>edge) discard;
    } else if (fairUv.y < -7.) {
      vec2 p=fairUv+vec2(0.,9.);
      if (shedding>.1 || dot(p,p)>.92-.22*(1.-smoothstep(.0,.32,abs(p.x)))) discard;
    } else if (fairUv.y < -3.) {
      vec2 p=fairUv+vec2(0.,5.);
      float t=min(1.,p.y/.59);
      float width=.94*pow(max(0.,sin(1.570796*t)),1.025);
      float cap=1.-.052*exp(-23.*p.x*p.x)+.011*cos(14.*p.x)+.009*sin(21.*p.x);
      float y=max(0.,p.y-.59)/(cap-.59);
      if (p.x*p.x+y*y>width*width) discard;
      if (shedding>.0 && p.y>mix(1.06,.0,shedding)+.09*sin(17.*p.x)*shedding) discard;
    } else if (fairUv.y < -1.5) {
      if (shedding>.1) discard;
    } else if (fairUv.y>9.) {
      // A leafy spray on one card (T-4953): some sixty small leaves, staggered in rows
      // and leaning out from the twig. Past a pixel they close up, so a far bank keeps
      // its ragged edge without sparkling.
      vec2 p=fairUv-vec2(0.,20.);
      vec2 cell=vec2(p.x*6.5+.5*mod(floor(p.y*10.),2.),p.y*10.), d=fract(cell)-.5;
      float pick=fract(sin(dot(floor(cell),vec2(12.99,78.23)))*437.585);
      d+=.3*vec2(pick-.5,fract(pick*7.3)-.5);
      float turn=(p.x<0. ? .75 : -.75)+(pick-.5)*1.5, far=smoothstep(.1,.55,10.*max(fwidth(p.x),fwidth(p.y)));
      d=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*d;
      // broad low down and ragged at the rim, with finer breaks than one card's outline
      vec2 tuft=floor(vec2(p.x*3.3+.5*mod(floor(p.y*4.3),2.),p.y*4.3));
      float gap=fract(sin(dot(tuft,vec2(41.3,17.9)))*271.83);
      float spray=1.05*pow(max(0.,sin(3.1416*(.16+.82*p.y))),.55)-abs(p.x)-.3*pick-.42*gap*smoothstep(.15,.8,abs(p.x)+.5*p.y);
      if (spray<0. || length(d/vec2(.3,.66))>1.+.7*far && abs(p.x)>.03) discard;
    } else if (fairUv.y>1.5) {
      vec2 p=fairUv-vec2(0.,3.);
      float a=atan(p.y,p.x+.00001);
      // Nine scalloped lobes split at the petiole, with smaller crenations.
      float wave=cos(9.*a+.28*sin(3.*a));
      float edge=.882+.038*wave+.009*cos(36.*a)+.017*sin(4.*a);
      edge-=.35*smoothstep(.90,1.,-cos(a));
      if (length(p)>edge) discard;
    } else if (fairUv.y>=0. && fairUv.y<=1.5) {
      float t=fairUv.y;
      float width=.88+.22*(fairPetal.w-.5)*(.56-t)+.045*cos(6.283185*t+fairPetal.w);
      float outline=width*pow(max(.0,sin(3.141593*t)),.79)+.008*sin(t*56.);
      // A small minority of leaves have a bite on one shoulder.
      if (fairPetal.w>.88) {
        float nick=length(vec2(fairUv.x-.87,2.7*(t-.47-(fairPetal.w-.9))));
        if (nick<.195) discard;
      }
      if (abs(fairUv.x)>outline) discard;
    }
  `;
  if (shadow) {
    shader.fragmentShader = 'varying vec2 fairUv; varying vec4 fairPetal;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n'+margin);
    return;
  }
  shader.fragmentShader = `varying vec2 fairPart; varying vec2 fairUv; varying vec4 fairPetal;
    uniform float fairFresh, fairFall, fairSnow, fairBloom, fairDew, fairHeat;
    uniform vec4 fairRain;
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    ${margin}
    if (fairUv.x>3.) {
      // Keep clods fixed in the pot as the bedding comes out. Filter
      // the fine grains away before individual fragments undersample.
      vec2 p=fairUv-vec2(4.,-1.);
      float fine=1.-smoothstep(.003,.012,max(fwidth(p.x),fwidth(p.y)));
      vec3 cell=fract(floor(p.xyx*191.)*vec3(.1031,.11369,.13787));
      cell+=dot(cell,cell.yzx+19.19);
      float seed=fract((cell.x+cell.y)*cell.z);
      float clod=sin(81.*p.x+1.7*sin(63.*p.y))*cos(72.*p.y+56.*p.x);
      float soil=(1.+.13*clod+.67*(seed-.5)*fine)*(1.-.37*fairRain.x);
      diffuseColor.rgb*=mix(soil,1.,fairSnow);
    } else if (fairUv.y < -15.) {
      diffuseColor.rgb*=mix(vec3(1.),vec3(.58,.32,.24),.23+.77*fairFall);
    } else if (fairUv.y < -11.) {
      vec2 p=fairUv+vec2(0.,13.);
      float r=length(p), a=atan(p.y,p.x+.00001);
      // Five main veins fork at the lip of the petunia trumpet. Keep
      // the mouth dark between them as it recedes below a pixel.
      float phase=6.283185*fairPetal.w;
      float side=fract(.795775*a+.5+.033*r*sin(3.*a+phase))-.5;
      float branch=.027+.26*smoothstep(.29,.92,r);
      float vein=min(abs(side),abs(abs(side)-branch)+.012);
      float grain=1.-smoothstep(.006,.053,vein);
      float fine=1.-smoothstep(.025,.15,fwidth(r));
      float rim=smoothstep(.76,.96,r-.058*cos(5.*a));
      float cleft=.042*cos(12.56637*side+2.3*r+.5*sin(phase));
      diffuseColor.rgb*=mix(vec3(.83,.67,.9),vec3(1.05,1.11,.94),fairPetal.w);
      diffuseColor.rgb*=.69+.39*smoothstep(.27,.94,r)+fine*(cleft-.34*grain)+.13*rim;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.129,.044),rim*fairHeat*.27);
    } else if (fairUv.y < -7.) {
      vec2 p=fairUv+vec2(0.,9.);
      float ridge=1.-smoothstep(.0,.18,abs(p.x));
      diffuseColor.rgb*=1.58-.73*dot(p,p)-.58*ridge;
    } else if (fairUv.y < -3.) {
      vec2 p=fairUv+vec2(0.,5.);
      // Fine forked guides fan out of the throat. Fade them below a pixel.
      float x=p.x/(.23+p.y);
      float resolved=1.-smoothstep(.018,.15,fwidth(x));
      float vein=abs(fract(2.64*x+.54+.09*sin(7.*p.y+5.*x))-.5);
      float guide=(1.-smoothstep(.016,.081,vein))*(1.-smoothstep(.17,.86,p.y));
      float rib=.041*cos(19.*x+2.*p.y)+.024*sin(39.*x);
      float rim=smoothstep(.64,1.,p.y);
      float shoulder=smoothstep(.48,.94,abs(p.x));
      diffuseColor.rgb*=1.-.12*shoulder;
      diffuseColor.rgb*=mix(vec3(.93,.57,.64),vec3(1.04,1.03,1.),smoothstep(.0,.56,p.y));
      diffuseColor.rgb*=1.+resolved*(rib-.34*guide)+.1*rim;
      if (fairPetal.w>.5) {
        // Only the two larger petals carry the dark basal blotch.
        float spot=1.-smoothstep(.3,.63,length(vec2(.72*x,p.y-.29)));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.28,.46),spot);
      }
      float worn=smoothstep(.71,.97,p.y+.062*sin(9.*p.x));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.92,.63,.42),worn*min(1.,fairPetal.y));
    } else if (fairUv.y>9.) {
      vec2 p=fairUv-vec2(0.,20.);
      vec2 cell=vec2(p.x*6.5+.5*mod(floor(p.y*10.),2.),p.y*10.);
      float pick=fract(sin(dot(floor(cell),vec2(12.99,78.23)))*437.585);
      float fine=1.-smoothstep(.1,.5,10.*fwidth(p.y));
      diffuseColor.rgb*=.66+.24*p.y+.16*abs(p.x)+mix(.1,.34*pick,fine);
    } else if (fairUv.y>1.5) {
      vec2 p = fairUv-vec2(0.,3.);
      float r=length(p), angle=atan(p.y,p.x);
      // Primary veins radiate from the petiole. Shorter oblique veins
      // branch alternately from each side and fade before the next lobe.
      float sector=angle*1.4324+.045*sin(3.*angle);
      float side=fract(sector+.5)-.5;
      float rib=abs(side)*r;
      float branch=9.*r-6.2*rib+.22*sin(5.*angle)+.53*step(0.,side);
      float vein=abs(fract(branch+.052*sin(44.*rib+19.*r))-.5);
      float resolution=1.-smoothstep(.012,.072,fwidth(r));
      float band=1.-smoothstep(.025,.125,abs(r-.627-.046*cos(9.*angle+.28*sin(3.*angle))));
      float primary=1.-smoothstep(.001,.018-.011*r,rib);
      float secondary=(1.-smoothstep(.0,.078,vein))*(1.-smoothstep(.22,.48,abs(side)));
      float textureGrain=.042*sin(p.x*83.+3.6*cos(p.y*47.))*cos(61.*p.y+5.*p.x);
      float tissue=.55*primary+.33*secondary+textureGrain+.21*smoothstep(.78,.92,r);
      diffuseColor.rgb*=vec3(.99,1.09,.81)*(.98+.18*r-.34*band+resolution*tissue);
      float dryRim=smoothstep(.72,.94,r+.037*sin(14.*angle)+textureGrain);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.32,.83,.52),fairHeat*dryRim);
    } else if (fairUv.y>=0.) {
      float x=abs(fairUv.x), t=fairUv.y;
      float rib=1.-smoothstep(.0,.063-.042*t,x);
      float rachis=7.*t-(1.45+.65*t)*x+.52*x*x+.43*step(.0,fairUv.x);
      float veins=(1.-smoothstep(.008,.09,abs(fract(rachis+.5)-.5)))*(1.-.78*x);
      float detail=1.-smoothstep(.018,.13,fwidth(t));
      float ripple=.053*sin(42.*t-11.*x+4.*x*x);
      diffuseColor.rgb *= (.75+.29*t+.06*x+detail*(.46*rib+.23*veins+ripple));
      diffuseColor.rgb *= mix(vec3(.97,1.02,.91),vec3(1.31,.94,.69),fairPetal.w*fairPetal.w*.65);
      float worn=smoothstep(.67,1.,t+.23*x+.067*sin(32.*t+9.*x));
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.46,.76,.45),worn*max(fairHeat,fairFall));
    }
    if (fairPart.x > .5) {
      if (fairPart.x < 1.5) {
        diffuseColor.rgb *= vec3(1.) + fairFresh * vec3(.18,.24,.02);
        float wear = fairUv.y>=0. && fairUv.y<=1.5 ? .23+.55*fairPetal.w : .47;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.22,.135,.039),fairFall*wear);
      }
      if (fairPart.x>1.5) {
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.204,.042),fairPetal.x*.64);
        vec3 dry=vec3(.38,.22,.092)*(.54+dot(diffuseColor.rgb,vec3(.3,.59,.11)));
        diffuseColor.rgb=mix(diffuseColor.rgb,dry,max(.54*(1.-fairBloom),.93*min(1.,fairPetal.y)));
      }
      float exposure = smoothstep(.2,.88,(vNormal*mat3(viewMatrix)).y);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.77,.81,.85),fairSnow*exposure);
    }
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    if (fairPart.x>.5) {
      float thin=smoothstep(.0,.82,fairPart.y);
      float upward=max(.0,(normal*mat3(viewMatrix)).y);
      roughnessFactor=clamp(.86-.19*thin-.35*fairRain.x*upward,.24,.95);
      diffuseColor.rgb*=.73+.31*thin+.08*upward;
    }
    if (fairUv.y < -11. && fairUv.y > -15.) {
      // Roll the lip out over the veins. The angular tangent rotates
      // around the throat, including when a trailing bloom faces down.
      vec2 p=fairUv+vec2(0.,13.);
      vec2 dx=dFdx(p),dy=dFdy(p);
      float a=atan(p.y,p.x+.00001), r=length(p);
      vec3 tangent=dFdy(vViewPosition)*dot(dx,p)-dFdx(vViewPosition)*dot(dy,p);
      tangent*=sign(dx.x*dy.y-dx.y*dy.x)/max(1.e-8,length(tangent));
      float fold=.14*sin(5.*a)+.051*sin(15.*a+6.283185*fairPetal.w);
      normal=normalize(normal+tangent*fold*smoothstep(.24,.82,r)*(1.-smoothstep(.05,.18,fwidth(r))));
      roughnessFactor=.64-.16*fairRain.x;
    }
    if (fairUv.y < -3. && fairUv.y > -7.) {
      // Perturb the surface along the petal's local lateral direction,
      // preserving its orientation through tilt, wind and unfolding.
      vec2 p=fairUv+vec2(0.,5.);
      vec2 dx=dFdx(p), dy=dFdy(p);
      vec3 tangent=dFdy(vViewPosition)*dx.y-dFdx(vViewPosition)*dy.y;
      tangent*=sign(dx.x*dy.y-dx.y*dy.x)/max(1.e-8,length(tangent));
      float u=p.x/(.23+p.y);
      float fold=.073*sin(11.*u+1.7*p.y)+.042*sin(24.*u);
      normal=normalize(normal+tangent*fold*(1.-smoothstep(.05,.22,fwidth(u))));
      roughnessFactor=.63-.17*fairRain.x;
    }
    if (fairUv.y>9.) normal=normalize(normalize(vNormal)*faceDirection+mat3(viewMatrix)*vec3(0.,.85,0.));
    else if (fairUv.y>=.0) {
      vec3 outward=normalize(vNormal)*faceDirection;
      vec3 sky=mat3(viewMatrix)*vec3(0.,1.,0.);
      // Give broad blades a slightly raised midrib and side veins.
      // In grazing views the screen footprint damps the perturbation.
      vec2 p=fairUv;
      if (p.y>1.5) p-=vec2(0.,3.);
      vec2 dx=dFdx(p), dy=dFdy(p);
      vec3 along=dFdx(vViewPosition)*dy.y-dFdy(vViewPosition)*dx.y;
      along*=sign(dx.x*dy.y-dx.y*dy.x)/max(1.e-8,length(along));
      float wave=sin(42.*p.y-11.*abs(p.x)+4.*p.x*p.x);
      float fold=.23*sign(p.x)*exp(-10.*abs(p.x))+.083*wave;
      if (fairUv.y>1.5) {
        float a=atan(p.y,p.x+.00001);
        // The ribs on a palmate blade run radially, rather than along
        // the x-axis of the blade like the petunia's lateral veins.
        along=dFdy(vViewPosition)*dot(dx,p)-dFdx(vViewPosition)*dot(dy,p);
        along*=sign(dx.x*dy.y-dx.y*dy.x)/max(1.e-8,length(along));
        fold=.19*sin(9.*a+.28*sin(3.*a))+.031*wave;
      }
      float detail=1.-smoothstep(.035,.18,max(length(dx),length(dy)));
      normal=normalize(outward+sky*.48+along*fold*detail);
    }
    if (fairDew>.001 && (fairUv.y>=0. || fairUv.y < -3.)) {
      // Minute beads on upward-facing tissue. They only tighten the
      // specular highlight and vanish as their footprint goes subpixel.
      vec2 uv=fairUv*16.;
      vec2 cell=floor(uv);
      vec2 offset=fract(vec2(.75488,.56984)*dot(cell,vec2(8.73,4.91)));
      vec2 drop=fract(uv)-.18-.64*offset;
      float bead=1.-smoothstep(.005,.021,dot(drop,drop));
      float detail=1.-smoothstep(.09,.42,max(fwidth(uv.x),fwidth(uv.y)));
      float dew=fairDew*max(0.,(normal*mat3(viewMatrix)).y);
      roughnessFactor=mix(roughnessFactor,.16,dew*(.24+.76*detail*bead));
    }
  `).replace('#include <opaque_fragment>',`
    #if NUM_DIR_LIGHTS > 0
      // The petal margins transmit warm light from the back. Dry tissue
      // and tightly furled buds transmit much less than open petals.
      float membrane=fairPetal.z*(1.-fairPetal.x)*max(.0,1.-fairPetal.y);
      float through=max(0.,-dot(normal,directionalLights[0].direction));
      outgoingLight += diffuseColor.rgb*directionalLights[0].color*vec3(.152,.095,.079)*through*membrane;
      if (fairUv.y>=.0) {
        float r=fairUv.y>1.5 ? length(fairUv-vec2(0.,3.)) : abs(fairUv.x);
        float edge=smoothstep(.18,.91,r);
        outgoingLight += diffuseColor.rgb*directionalLights[0].color*vec3(.122,.139,.058)*through*(.23+.77*edge);
      }
    #endif
    #include <opaque_fragment>
  `);
}

// Sweep the existing three-sided stalk along the actual leaf nodes.
// Bisect each bend, sharing one cross-section between the two internodes
// so their cut ends cannot open up. Carry the radial normal through the
// turn instead of averaging three faces whose normals are 120° apart.
export function fairShoot(path, radii, quad) {
  let previous, incoming;
  const side = new Vector3();
  for (let i=0;i<path.length;i++) {
    const p=new Vector3(...path[i]);
    const outgoing=i+1<path.length && new Vector3(...path[i+1]).sub(p).normalize();
    const tangent=incoming && outgoing ? incoming.clone().add(outgoing).normalize() : incoming || outgoing;
    if (!previous || Math.abs(side.dot(tangent))>.98) {
      if (Math.abs(tangent.x)<.9) side.set(1,0,0);
      else side.set(0,0,1);
    }
    side.addScaledVector(tangent,-side.dot(tangent)).normalize();
    const across=new Vector3().crossVectors(tangent,side);
    const ring=Array.from({length:3},(_,j)=>{
      const angle=j*Math.PI*2/3;
      const radial=side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across,Math.sin(angle));
      const v=p.clone().addScaledVector(radial,radii[i]).toArray();
      v.radial=radial;
      return v;
    });
    if (previous) for (let j=0;j<3;j++) {
      const k=(j+1)%3;
      quad(previous[j],previous[k],ring[k],ring[j],i);
    }
    previous=ring;
    incoming=outgoing;
  }
}

// Smooth only faces sharing a folded blade, petal or stem vertex.
// The pots, stamens and adjoining plants retain distinct normals.
export function smoothFlowerFolds(normal, folds) {
  const sum=new Vector3(), face=new Vector3(), axis=new Vector3();
  for (const [p,group] of folds) {
    if (p.soil) {
      // A thin layer of snow accentuates the long triangle seams.
      // Follow the broad mound instead of its individual wedges.
      sum.set(.32*p[0],1,.32*p[2]).normalize();
      for (const i of group) normal.setXYZ(i,sum.x,sum.y,sum.z);
      continue;
    }
    if (p.radial) {
      for (const i of group) normal.setXYZ(i,p.radial.x,p.radial.y,p.radial.z);
      continue;
    }
    if (group.length<2) continue;
    // Mirrored halves can have opposite winding. Keep the face sign
    // for double-sided lighting while averaging into a common frame.
    axis.fromBufferAttribute(normal,group[0]);
    sum.set(0,0,0);
    for(const i of group) {
      face.fromBufferAttribute(normal,i);
      sum.addScaledVector(face,face.dot(axis)<0 ? -1 : 1);
    }
    sum.normalize();
    for(const i of group) {
      face.fromBufferAttribute(normal,i);
      face.addScaledVector(sum,face.dot(sum)<0 ? -10 : 10).normalize();
      normal.setXYZ(i,face.x,face.y,face.z);
    }
  }
  folds.clear();
}
