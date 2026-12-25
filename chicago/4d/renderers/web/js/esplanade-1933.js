/** Kaufmann & Fabry, 1933. One photograph looking east resolves the
 * western snowflake and the next branching design. The later compositions
 * are unreadable, so the other bays show the terrazzo field and its joints.
 * See the Adler esplanade study for the estimates of scale and colour. */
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
        float stem=adlerBand(ray.y,.116,aa)*adlerBand(ray.x,2.15,aa);
        float arm=ray.x+.62*ray.y;
        float diagonal=adlerBand(arm-1.53,.064,aa)+adlerBand(arm-1.79,.064,aa)
                      +adlerBand(arm-2.05,.064,aa);
        return max(stem,diagonal*adlerBand(ray.y,.68,aa));
      }
      float adlerBranch(vec2 p,float aa) {
        float stem=adlerBand(p.y,.158-.018*p.x,aa)*adlerBand(p.x,5.62,aa);
        vec2 branch=vec2(p.x,abs(p.y));
        for(int i=0;i<2;i++){
          vec2 q=branch-vec2(float(i)*2.3-1.25,1.14-float(i)*.42);
          float radius=1.14-float(i)*.42;
          float curl=adlerBand(length(q)-radius,.094,aa);
          stem=max(stem,curl*smoothstep(-.25,.15,q.x)*(1.-smoothstep(.51,.96,q.y)));
        }
        return stem;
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
        if(vAdler.z<.5){
          vec2 snow=p-vec2(1.55,0.);
          float r=length(snow);
          stone=mix(stone,black,adlerBand(abs(p.y)-1.19,.35,aa));
          stone=mix(stone,vec3(.19,.221,.228),adlerBand(r,2.21,aa));
          // The pale stems cross the dark central stone.
          stone=mix(stone,black,adlerBand(r,.48,aa));
          stone=mix(stone,ivory,adlerFlake(snow,aa));
          // The ivory stripe bends around a narrow central tongue.
          float chevron=p.x+1.08+max(0.,abs(p.y)-.48)*.99;
          chevron+=min(.38,abs(p.y))*1.15;
          stone=mix(stone,ivory,adlerBand(chevron,.27,aa));
        } else if(vAdler.z<1.5) {
          stone=mix(stone,black,adlerBranch(p,aa*.65));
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
