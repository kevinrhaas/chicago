// Small, ground-following patches for nearby stems. One shared grid in a
// single draw per forest. Every sample follows the planter's surface, and
// all of the pattern coordinates are anchored to the plant, never the eye.
import * as THREE from 'three';
import { LEAF_SKY } from './time-of-day.js';
import { uGustClock, uTownWind } from './wind-gust.js';
import { WET_UNIFORMS } from './rain-wet.js';
import { seasonUniforms } from './season.js';

const LIMIT = 64;
const patch = 4;
export function plantGround(group, groundAt, confidence, level, name) {
  if (!groundAt || level==='light') return null;
  const geometry = new THREE.PlaneGeometry(1,1,patch,patch).rotateX(-Math.PI/2);
  const gridSize = (patch+1)**2;
  // Two phased leaves (or petals) and one drip, in the same ground draw.
  const events = level === 'full' ? 3 : 2;
  const stride = gridSize + 4 * events;
  const positions = [], local = [], indices = [];
  for(let j=0;j<LIMIT;j++) {
    for(let i=0;i<gridSize;i++) {
      const attr=geometry.attributes.position;
      positions.push(0,0,0); local.push(attr.getX(i),attr.getZ(i));
    }
    for(const index of geometry.index.array) indices.push(j*stride+index);
    for (let k=0;k<events;k++) {
      const b=j*stride+gridSize+4*k;
      const u=k===events-1 ? 6 : 3;
      positions.push(...Array(12).fill(0));
      local.push(u-1,-1,u+1,-1,u+1,1,u-1,1);
      indices.push(b,b+1,b+2,b,b+2,b+3);
    }
  }
  geometry.setIndex(indices);
  geometry.deleteAttribute('normal');
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(local,2));
  geometry.setAttribute('petals',new THREE.Float32BufferAttribute(new Float32Array(stride*LIMIT*4),4));
  geometry.setAttribute('_confidence',new THREE.Float32BufferAttribute(new Float32Array(stride*LIMIT),1));
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  material.onBeforeCompile=shader=>{
    shader.uniforms.driftRain=WET_UNIFORMS.chiWetP;
    shader.uniforms.driftClock=uGustClock;
    shader.uniforms.driftWind=uTownWind;
    shader.uniforms.patchSky=LEAF_SKY;
    shader.uniforms.patchTurn=seasonUniforms.uChiTurn;
    shader.uniforms.patchBare=seasonUniforms.uChiBare;
    shader.uniforms.groundFall=seasonUniforms.uChiLitter;
    shader.uniforms.groundBloom=seasonUniforms.uChiBloom;
    shader.uniforms.groundSnow=seasonUniforms.uChiSnow;
    shader.vertexShader='uniform float driftClock,groundFall,groundBloom; uniform vec4 driftWind, driftRain; attribute vec4 petals; varying vec2 patchUv; varying vec4 petal; varying float reach;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        patchUv=uv;
        petal=petals;
        reach=1.-smoothstep(8.,15.,distance(position.xz,cameraPosition.xz));
        if(uv.x>1.) {
          // Each quad is anchored at a sampled landing point. At rest
          // the gust term vanishes, so a fallen leaf stays on the ground.
          // The periods divide the 240 s town clock, including paused tours.
          float phase=abs(petal.a);
          bool rain=uv.x>4.5;
          bool flower=petal.y<0.;
          float seconds=rain ? 4. : 20.;
          float t=fract(driftClock/seconds+phase)*seconds;
          float height=petal.x;
          float duration=rain ? sqrt(2.*height/9.81) : clamp(height/1.7,1.5,11.);
          float f=min(1.,t/duration);
          float a=phase+min(t,duration)*4.;
          float width=flower ? .021 : .063;
          vec2 wind=driftWind.xy*min(1.55,driftWind.z);
          if (rain) {
            // Accelerate out of the canopy. Let lingering wet branches
            // drip after the downpour has stopped.
            reach*=smoothstep(.3,.95,driftRain.x)*smoothstep(.0,.06,f)*(1.-smoothstep(.93,1.,f));
            transformed.y+=height*(1.-f*f)+uv.y*mix(.009,.042,f);
            transformed.xz+=wind*.16*(f-1.)+.006*(uv.x-6.)*vec2(cos(phase),sin(phase));
            petal.rgb=vec3(.48,.62,.73);
          } else {
            float sit=clamp((t-duration)*1.7,0.,1.);
            reach*=(flower ? .67*groundBloom : groundFall)*step(.0,petal.a)
              *smoothstep(.0,.08,f)*(1.-smoothstep(duration+2.,duration+6.,t));
            float theta=a*.59;
            float swing=sin(phase+3.1*t)*.22+sin(a*1.6)*.075;
            float roll=cos(a)*1.23*(1.-sit);
            transformed.y+=height*(1.-f*(.62+.38*f))+.026*sin(3.141593*sit)
               +width*.5*(1.-sit)*(1.+uv.y*sin(roll));
            transformed.xz+=wind*(f-1.)*min(height*.12,1.25)
              +vec2(-wind.y,wind.x)*swing*sin(f*3.141593);
            transformed.xz+=width*vec2(uv.x-3.,.52*uv.y*cos(roll))
                *mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
            petal.rgb=flower ? vec3(-petal.y,petal.z,.067) :
              mix(vec3(.26,.062,.008),vec3(.65,.35,.039),fract(phase));
          }
        }
      `);
    shader.fragmentShader='uniform vec4 driftRain; uniform float patchSky,patchTurn,patchBare,groundFall,groundSnow; varying vec2 patchUv; varying vec4 petal; varying float reach;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        if (patchUv.x>1.) {
          vec2 q=patchUv-vec2(patchUv.x>4.5 ? 6. : 3.,0.);
          float body=patchUv.x>4.5 ? length(q) : abs(q.y)+q.x*q.x;
          if (reach<.001 || body>1.) discard;
          diffuseColor=vec4(petal.rgb*(.92+.23*q.y+.17*(1.-smoothstep(.0,.1,abs(q.y)))),.91);
        } else {
        float r=length(patchUv)*2.;
        if(r>1. || reach<.001) discard;
        float k=1.-smoothstep(.1,1.,r);
        // Soil between the root ridges traps water. Irregular lobes
        // keep the contact patch from reading as a circular decal.
        float turn=atan(patchUv.y,patchUv.x+.00001)+abs(petal.a);
        float ridge=pow(.5+.5*cos(5.*turn+.83*sin(3.*turn+4.*r)),3.);
        float foot=1.-smoothstep(.06,.32+.24*ridge,r);
        float damp=driftRain.x*(1.-.68*ridge);
        float canopy=petal.a<0.?1.:1.-max(patchBare,groundSnow);
        // The filtered light here is an estimate of canopy tint. The
        // shadow map still supplies the actual sun visibility below.
        vec3 filterLight=mix(vec3(.009,.024,.006),vec3(.052,.023,.004),patchTurn);
        vec3 soil=mix(vec3(.022,.013,.006),filterLight,canopy*k*.82);
        float day=clamp(patchSky/.22,.0,1.);
        diffuseColor=vec4(soil*(.23+.77*day)*(1.-.58*damp),
          clamp(.31*k*k+.23*foot+.16*damp*k+.10*canopy*k,.0,.83));
        // Density falls off toward the drip line. Alternate colours and
        // rotate each silhouette in its own cell. Negative w is evergreen.
        if (groundSnow<.5) {
          vec2 uv0=patchUv*14.+abs(petal.a);
          vec3 h=fract(floor(uv0).xyx*vec3(.1031,.1030,.0973));
          h+=dot(h,h.yzx+33.33);
          vec2 rand=fract((h.xx+h.yz)*h.zy);
          vec2 p=fract(uv0)-.5+(rand-.5)*.29;
          float a=rand.x*6.283;
          p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
          // Fallen leaves curl to one side of a pale midrib. Sparse,
          // weathered twigs stay between seasons, beneath the litter.
          float curl=abs(p.y+.037*sin(10.*p.x+rand.y*5.));
          float twig=abs(p.y+.042*abs(p.x))*36.+.84*abs(p.x);
          float leaf=curl*5.8+9.*p.x*p.x+.096*cos(46.*p.x);
          float shape=petal.r>0.?length(p*vec2(3.3,4.5)):leaf;
          float cover=1.-smoothstep(.78,1.02,shape);
          float rib=1.-smoothstep(.003,.016,curl);
          vec3 dye=petal.r>0.?petal.rgb:mix(vec3(.19,.06,.01),vec3(.56,.31,.04),rand.x);
          float fall=petal.r>0.?1.:(petal.a>=.0?groundFall:0.);
          if (rand.x<.14*k && petal.r==0.)
            diffuseColor=mix(diffuseColor,vec4(.072,.034,.014,.78),1.-smoothstep(.62,1.,twig));
          if(rand.y<.49*k) diffuseColor=mix(diffuseColor,vec4(dye*(.62+.43*rand.y+.31*rib+.27*p.y)
            *(.17+.83*day)*(1.-.42*damp),.92),cover*fall);
          // Flakes of old bark in the hollows. Keep them close to the
          // trunk and leave blooms and snow alone.
          if(petal.r==0. && rand.y>.68 && r<.58) {
            float chip=abs(p.y+.1*p.x)*13.+abs(p.x)*3.7;
            diffuseColor=mix(diffuseColor,vec4(vec3(.074,.045,.022)*day*(1.-.52*damp),.8),
              (1.-smoothstep(.68,1.,chip))*k);
          }
        }
        }
        diffuseColor.a*=reach;
        #include <color_fragment>
      `);
  };
  confidence?.patch(material);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name+'-root-shade';
  mesh.frustumCulled=false; mesh.raycast=()=>{}; mesh.visible=false;
  group.add(mesh);
  let near=[];
  function draw() {
    const {position,uv,petals,_confidence}=geometry.attributes;
    let count=0;
    for(const {s} of near) {
      if(s.parked||s.bare) continue;
      const spec=s.kind.spec;
      const width=Math.min(3,Math.max(.32,s.h*.46));
      const rgb=seasonUniforms.uChiSpringView.value || seasonUniforms.uChiLitter.value ? null : spec.bloom?.rgb;
      const dye=rgb?new THREE.Color().setRGB(...rgb.map(c=>c/255), THREE.SRGBColorSpace):null;
      const phase=(spec.evergreen?-1:1)*(1+s.pick*81);
      const y0=groundAt(s.x,-s.z);
      const b=count*stride+gridSize;
      for (let k=0;k<events;k++) {
        const turn=phase+k*2.399963;
        const radius=width*(.18+.20*Math.abs(Math.sin(turn)));
        const x=s.x+radius*Math.cos(turn), z=s.z+radius*Math.sin(turn);
        const landing=s.y+.009+Math.max(-.32,Math.min(.32,groundAt(x,-z)-y0));
        for(let i=b+4*k;i<b+4*k+4;i++) {
          position.setXYZ(i,x,landing,z);
          petals.setXYZW(i,s.h*(.54+.065*k),dye ? -Math.max(.001,dye.r) : 0,dye?.g??0,
            phase+Math.sign(phase)*k*.427);
          _confidence.setX(i,spec.conf??.5);
        }
      }
      for(let i=count*stride;i<b;i++) {
        const x=s.x+width*uv.getX(i), z=s.z+width*uv.getY(i);
        const dy=groundAt(x,-z)-y0;
        position.setXYZ(i,x,s.y+.005+Math.max(-.25,Math.min(.25,dy)),z);
        petals.setXYZW(i,dye?.r??0,dye?.g??0,dye?.b??0,phase);
        _confidence.setX(i,spec.conf??.5);
      }
      if(++count===LIMIT)break;
    }
    mesh.visible=count>0;
    geometry.setDrawRange(0,count*(patch*patch+events)*6);
    for(const attr of [position,petals,_confidence]) attr.needsUpdate=true;
  }
  return {
    begin(){near=[];},
    consider(s,d2){
      if(d2>400 || s.h<.3 || s.kind.spec.form?.startsWith('vine') || s.kind.spec.dead || s.raised) return;
      if(s.h<2 && !s.kind.spec.bloom)return;
      near.push({s,d2});
    },
    finish(){near.sort((a,b)=>a.d2-b.d2);draw();},
    draw,
    get triangles(){return mesh.visible ? geometry.drawRange.count/3 : 0;},
    dispose(){group.remove(mesh);geometry.dispose();material.dispose();near=[];},
  };
}
