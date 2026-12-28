/** Adler’s Cascades of the Months. Two views by Kaufmann & Fabry and
 * the caption on Newberry COP1016 place December at the west end.
 * Only parts of four patterns can be read. See the divider count and
 * estimates in docs/RESEARCH/worlds-fairs/1933/ADLER.md. */
import * as THREE from 'three';
import {fairLight,fountainPhase} from './fair-lighting-1933.js';

export function adlerLamp({pole,taper,light}) {
  const n=light?12:16;   // T-4572: was 8 on Light
  pole(0,0,0,.45,.085,'#77786e',.87,n);
  pole(0,0,.45,.025,.081,'#878579',.91,n);
  taper(0,0,.475,.352,.061,.061,1.98,'#faedcf',n,0,0,false);
  if(!light)for(let i=0;i<8;i++) {
    const a=(i+.5)*Math.PI/4,x=.061*Math.cos(a),z=.061*Math.sin(a);
    taper(x,z,.475,.351,.005,.005,1,'#aaa99a',4,x,z,false);
  }
  pole(0,0,.827,.019,.224,'#f7edd2',1,n);
  pole(0,0,.846,.014,.229,'#74746c',1,n);
  pole(0,0,.86,.133,.229,'#b7b8a8',.043,n);
  pole(0,0,.993,.007,.011,'#8c836f',.65,n);
}

export function adlerBasin({quad,box,light}) {
  // The field is a single opaque water surface. Half of each divider is
  // carried by its neighbour. The coping stones overhang the basin.
  const top=.70;
  quad([-.493,top,-.45],[-.493,top,.45],[.493,top,.45],[.493,top,-.45],'#87a59d');
  for(const side of [-1,1]) {
    const edge=.475*side;
    box(0,0,edge,1,.92,.05,'#af9f89');
    const blocks=light?1:7;
    for(let k=0;k<blocks;k++) {
      box((k+.5)/blocks-.5,.91,edge,1/blocks-.0008,.09,.055,
        k%3===1?'#d9cdb6':'#e5dac5');
    }
    box(side*.4965,0,0,.007,.84,.90,'#9a998e');
    box(side*.4965,.84,0,.007,.05,.90,'#cdc9bc');
    for(const s of [-1,1])box(side*.4965,.89,.23*s,.007,.035,.05,'#716756');
  }
}

// The reflection is computed from the eye line and repeated lamp positions.
// No capture pass or texture atlas. World offsets keep water continuous
// when distant instances are culled and the instance buffer is compacted.
export function terrazzoWater(confidence) {
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.75,side:THREE.DoubleSide});
  mat.customProgramCacheKey=()=>'adler-esplanade-1933';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uFairLight=fairLight;
    shader.uniforms.uFountain=fountainPhase;
    const varying='varying vec4 vAdler; varying vec3 vAdlerEye;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      vec3 eye=origin+mat3(instanceMatrix)*position-cameraPosition;
      vAdlerEye=eye*mat3(normalize(instanceMatrix[0].xyz),vec3(0.,1.,0.),normalize(instanceMatrix[2].xyz));
      float water=abs(position.y-.70)<.001?1.:0.;
      vAdler=vec4(position.xz*vec2(13.75,5.4),floor((origin.x-2329.)/13.75),water);
    `);
    shader.fragmentShader=varying+`
      uniform float uFairLight;
      uniform float uFountain;
      float adlerBand(float value,float radius,float aa) {
        return 1.-smoothstep(radius-aa,radius+aa,abs(value));
      }
      float adlerFlake(vec2 p,float aa) {
        // Six radial stems, each carrying three pairs of barbs.
        float a=atan(p.y,p.x+.00001);
        float t=mod(a+.523599,1.047198)-.523599;
        vec2 ray=length(p)*vec2(cos(t),abs(sin(t)));
        float stem=adlerBand(ray.y,.105,aa)*adlerBand(ray.x,2.15,aa);
        float arm=ray.x+.62*ray.y;
        float diagonal=adlerBand(arm-1.53,.064,aa)+adlerBand(arm-1.79,.064,aa)
                      +adlerBand(arm-2.05,.064,aa);
        return max(stem,diagonal*adlerBand(ray.y,.68,aa));
      }
      float adlerBranch(vec2 p,float aa) {
        // November. A tapered trunk, a flat cap and two pairs of forks.
        float u=abs(p.y);
        float stem=adlerBand(u,.18-.012*p.x,aa)*adlerBand(p.x+2.25,4.14,aa);
        float cap=adlerBand(u,.33,aa)*adlerBand(p.x-2.78,1.04,aa);
        float ink=max(stem,cap);
        for(int i=0;i<2;i++) {
          // The lower arm reaches almost to the coping. Each turns up
          // and divides again at its tip.
          vec2 q=vec2(p.x+3.35-1.87*float(i),u/(1.74-.94*float(i)));
          float arm=adlerBand(q.x-.47*smoothstep(.43,.98,q.y),.116,aa)
                    *adlerBand(q.y-.50,.50,aa);
          float v=clamp((q.x-.43)/2.28,0.,1.);
          float split=.34*v+.068*sin(6.28318*v);
          float fork=abs(q.y-.96)-split;
          float tip=adlerBand(fork,.081,aa)*adlerBand(q.x-1.55,1.15,aa);
          ink=max(ink,max(arm,tip));
        }
        return ink;
      }
      float adlerSteps(vec2 p,float aa) {
        // October. The near inset and the two pale keys interrupting
        // the dark transverse band resolve in the daytime photograph.
        float u=abs(p.y);
        float sides=adlerBand(u-1.24,.206,aa)*adlerBand(p.x+1.46,3.82,aa);
        float base=adlerBand(p.x+3.19,.36,aa)*adlerBand(u,.87,aa);
        float key=adlerBand(p.x+2.,1.57,aa)*adlerBand(u-.44,.132,aa);
        return max(sides,max(base,key)*(1.-adlerBand(u-.44,.045,aa)));
      }
      float adlerRibbons(vec2 p,float aa) {
        // September. The full night print shows only the eastern end.
        // Leave the unphotographed part of the floor bare.
        float u=abs(p.y);
        float t=clamp((u-.12)/1.06,0.,1.);
        float sweep=1.31*t+.206*sin(6.28318*t);
        float ink=0.;
        for(int i=0;i<3;i++) {
          float band=p.x-2.27-1.28*float(i)-sweep;
          ink=max(ink,adlerBand(band,.32-.046*float(i),aa));
        }
        float side=adlerBand(u-1.52+.033*(p.x-2.8)*(p.x-2.8),.113,aa)
                   *adlerBand(p.x-3.54,2.09,aa);
        return max(side,ink*adlerBand(u-.646,.504,aa));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 adlerGlow=vec3(0.);
      vec2 bay=vAdler.xy;
      float aa=clamp(length(fwidth(bay)),.002,.18);
      vec2 seed=floor(bay*240.);
      float fleck=(fract(52.982*fract(dot(seed,vec2(.06711,.005837))))-.5)
                 *(1.-smoothstep(.002,.016,aa));
      if(vAdler.w>.99) {
        vec3 sight=normalize(vAdlerEye);
        float wave=.012*sin(17.*bay.x+7.*bay.y+3.*uFountain)
                  +.006*sin(31.*bay.y-9.*bay.x+5.*uFountain);
        wave*=1.-smoothstep(.06,.18,aa);
        vec2 p=bay+vec2(wave,-wave);
        vec3 stone=vec3(.42,.46,.43);
        vec3 black=vec3(.019,.021,.022);
        vec3 ivory=vec3(.96,.91,.79);
        // The index follows the physical pool center, independent of
        // instance ordering. The months run east to west from January.
        float month=12.-floor(vAdler.z+.5);
        if(month==12.) {
          // December. The axial stretch follows the photographed extent
          // of the snowflake between the stripe and the first crossbar.
          vec2 snow=vec2((p.x-2.72)*.608,p.y);
          float r=length(snow);
          float u=abs(p.y);
          float panel=adlerBand(p.x+3.88+1.29*u,.91,aa);
          stone=mix(stone,vec3(.237,.253,.228),panel);
          float tongue=adlerBand(u,.087,aa)*adlerBand(p.x+4.38,2.62,aa);
          stone=mix(stone,vec3(.177,.181,.165),tongue);
          float flank=adlerBand(u-.685,.183,aa)*adlerBand(p.x+2.04,1.33,aa);
          stone=mix(stone,black,flank);
          stone=mix(stone,vec3(.225,.248,.244),adlerBand(r,2.21,aa));
          stone=mix(stone,black,adlerBand(r,.555,aa));
          stone=mix(stone,ivory,adlerFlake(snow,aa));
          // The longer crop of COP1357 shows the vertical returns
          // joining the pale point to the two diagonal shoulders.
          float point=adlerBand(p.x+1.47+2.26*u,.245,aa)*adlerBand(u,.31,aa);
          float neck=adlerBand(u-.226,.086,aa)*adlerBand(p.x+2.37,.518,aa);
          float shoulder=adlerBand(p.x+2.58+1.29*u,.25,aa)
                        *adlerBand(u-1.235,1.09,aa);
          stone=mix(stone,ivory,max(point,max(neck,shoulder)));
        } else if(month==11.) {
          stone=mix(stone,black,adlerBranch(p,aa*.65));
        } else if(month==10.) {
          stone=mix(stone,black,adlerSteps(p,aa));
        } else if(month==9.) {
          stone=mix(stone,black,adlerRibbons(p,aa));
        }
        vec2 seams=abs(fract(p/vec2(2.71,1.62)+.5)-.5)*vec2(2.71,1.62);
        stone*=1.-.45*adlerBand(min(seams.x,seams.y),.006,aa);
        stone+=fleck*.22;
        // Schlick approximation at the air/water boundary (n = 1.33).
        float grazing=pow(1.-min(abs(sight.y),1.),5.);
        vec3 water=mix(stone,vec3(.074,.24,.255),.08);
        float t=(3.10-sign(sight.z)*p.y)/max(.002,abs(sight.z));
        float height=-t*sight.y;
        float offset=p.x+t*sight.x+wave*4.;
        float lamp=floor(offset/13.75+.5);
        float span=offset-lamp*13.75;
        float visible=step(0.,lamp+vAdler.z)*step(lamp+vAdler.z,11.);
        // Flared lamp glass and the wider underside of the conical shade,
        // scaled to the modeled 1.53 m standard above the shallow basin.
        float flare=smoothstep(.55,1.10,height);
        float glass=adlerBand(span,.093+.092*flare,.05+aa)*adlerBand(height-.835,.27,.075);
        float shade=adlerBand(span,.343,.065+aa)*adlerBand(height-1.12,.027,.045+aa);
        float post=visible*max(glass,shade);
        float edge=1.-smoothstep(.32,.52,height);
        vec3 reflected=mix(vec3(.27,.42,.51),vec3(.07,.115,.063),edge);
        diffuseColor.rgb=mix(water,reflected,.02+.98*grazing)+wave+.16*post;
        adlerGlow=post*vec3(.92,.81,.59)*uFairLight;
      } else diffuseColor.rgb*=1.+.19*fleck;
    `).replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance+=adlerGlow;');
  };
  confidence?.patch(mat);
  return mat;
}
