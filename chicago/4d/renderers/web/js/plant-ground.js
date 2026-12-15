// Small, ground-following patches for nearby stems. One shared grid in a
// single draw per forest. Every sample follows the planter's surface, and
// all of the pattern coordinates are anchored to the plant, never the eye.
import * as THREE from 'three';
import { uGustClock, uTownWind } from './wind-gust.js';
import { seasonUniforms } from './season.js';

const LIMIT = 64;
const patch = 4;
export function plantGround(group, groundAt, confidence, level, name) {
  if (!groundAt || level==='light') return null;
  const geometry = new THREE.PlaneGeometry(1,1,patch,patch).rotateX(-Math.PI/2);
  const gridSize = (patch+1)**2;
  const stride = gridSize+4; // one tumbling leaf uses the same draw
  const positions = [], local = [], indices = [];
  for(let j=0;j<LIMIT;j++) {
    for(let i=0;i<gridSize;i++) {
      const attr=geometry.attributes.position;
      positions.push(0,0,0); local.push(attr.getX(i),attr.getZ(i));
    }
    for(const index of geometry.index.array) indices.push(j*stride+index);
    const b=j*stride+gridSize;
    positions.push(...Array(12).fill(0));
    local.push(2,-1,4,-1,4,1,2,1);
    indices.push(b,b+1,b+2,b,b+2,b+3);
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
    shader.uniforms.driftClock=uGustClock;
    shader.uniforms.driftWind=uTownWind;
    shader.uniforms.groundFall=seasonUniforms.uChiLitter;
    shader.uniforms.groundBloom=seasonUniforms.uChiBloom;
    shader.uniforms.groundSnow=seasonUniforms.uChiSnow;
    shader.vertexShader='uniform float driftClock,groundFall,groundBloom; uniform vec4 driftWind; attribute vec4 petals; varying vec2 patchUv; varying vec4 petal; varying float reach;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        patchUv=uv;
        petal=petals;
        reach=1.-smoothstep(8.,15.,distance(position.xz,cameraPosition.xz));
        if(uv.x>1.) {
          // One event per 20 seconds per stem. Start and finish at zero
          // opacity. The phase wraps with the shared 240-second gust clock.
          float t=fract(driftClock/20.+abs(petal.a));
          float f=clamp(t*3.,0.,1.);
          bool flower = petal.y<0.;
          reach*=(flower ? .67*groundBloom : groundFall)*step(.0,petal.a)*smoothstep(.0,.09,f)*(1.-smoothstep(.88,1.,f));
          float a=petal.a+f*16.;
          float size=flower ? .36 : 1.;
          transformed.y+=petal.x*(1.-f)+size*.043*uv.y*cos(a);
          if (flower) petal.rgb=vec3(-petal.y,petal.z,.067);
          transformed.xz+=driftWind.xy*(.38+.88*f*driftWind.z)+.22*vec2(cos(a*.4),sin(a*.4));
          transformed.xz+=size*vec2(.055*(uv.x-3.),.025*uv.y)*mat2(cos(a),sin(a),-sin(a),cos(a));
        }
      `);
    shader.fragmentShader='uniform float groundFall,groundSnow; varying vec2 patchUv; varying vec4 petal; varying float reach;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        if (patchUv.x>1.) {
          if (reach<.001 || length(patchUv-vec2(3.,0.))>1.) discard;
          diffuseColor=vec4(petal.z>0. ? petal.rgb : vec3(.49,.21,.023),.95);
        } else {
        float r=length(patchUv)*2.;
        if(r>1. || reach<.001) discard;
        float k=1.-smoothstep(.1,1.,r);
        diffuseColor=vec4(.021,.015,.007,.46*k*k);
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
          if(rand.y<.49*k) diffuseColor=mix(diffuseColor,vec4(dye*(.62+.43*rand.y+.31*rib+.27*p.y),.92),cover*fall);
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
      for(let i=b;i<b+4;i++) {
        position.setXYZ(i,s.x,s.y+.05,s.z);
        petals.setXYZW(i,s.h*.6,dye ? -Math.max(.001,dye.r) : 0,dye?.g??0,phase);
        _confidence.setX(i,spec.conf??.5);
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
    geometry.setDrawRange(0,count*(patch*patch+1)*6);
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
