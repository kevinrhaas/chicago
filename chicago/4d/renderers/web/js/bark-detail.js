import { seasonUniforms } from './season.js';
import { WET_UNIFORMS } from './rain-wet.js';

// Modulate the species atlas with a photograph's fine relief. Stem-local
// metres keep grain stationary while the branch bends. No texture work on
// distant timber, the flat flower texel, or a device without the sheet.
export function patchBark(material, grain) {
  if (!grain) return;
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material,shader,renderer);
    Object.assign(shader.uniforms, { barkGrain: { value: grain },
      barkRain: WET_UNIFORMS.chiWetP, barkSnow: seasonUniforms.uChiBranchSnow });
    shader.vertexShader = 'varying vec3 stemLocal;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        stemLocal = position;
      `);
    shader.fragmentShader = `
      varying vec3 stemLocal;
      uniform sampler2D barkGrain;
      uniform vec4 barkRain;
      uniform float barkSnow;
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 barkSmooth = normal;
      #include <normal_fragment_maps>
      #ifdef USE_MAP
      vec2 tile = vMapUv * vec2(4.,2.);
      float nearWood = 1.-smoothstep(7.,22.,length(vViewPosition));
      // Blob fruit and petals have a single constant map coordinate.
      if (nearWood>0. && dot(abs(fract(tile)-.5),vec2(1.))>.0001) {
        vec2 st = vec2(2.*tile.x+.03*stemLocal.y, stemLocal.y*.99);
        vec3 photo = texture2D(barkGrain,st).rgb;
        float age = smoothstep(.025,.22,length(stemLocal.xz));
        float base = 1.-smoothstep(.27,1.52,stemLocal.y);
        float wet = barkRain.x;
        float up = smoothstep(.35,.93,(normal*mat3(viewMatrix)).y);
        float ridge = dot(photo, vec3(.3,.59,.11));
        float moss = base*smoothstep(.012,.063,photo.g-photo.r+.031*ridge);
        float lichen = smoothstep(.45,.66,ridge)*smoothstep(.32,.51,photo.g);
        // Long bole segments can span several repeats of the older
        // atlas. Recover metre-scale contrast without bleaching burnt wood.
        float rough = 1.-step(1.,tile.x)*step(tile.x,2.)*step(tile.y,1.);
        float detail = nearWood*rough*(.23+.77*age);
        vec3 pigment = vec3(ridge*ridge)*vec3(.99,.91,.81);
        vec3 colour = mix(diffuseColor.rgb, pigment*vColor.rgb,.78*detail);
        normal = normalize(mix(normal,barkSmooth,.69*detail));
        colour = mix(colour,vec3(.17,.185,.12),.32*lichen);
        colour = mix(colour,vec3(.045,.072,.017),moss*.59);
        colour *= (1.-.32*wet)*(1.-.22*base);
        // The first powder sits on ridges and the upper sides of limbs.
        // Fissures and the shelter of the bole remain visible underneath.
        float crust = smoothstep(.15,.83,ridge+up*.47-.16*wet);
        colour = mix(colour,vec3(.72,.78,.83),barkSnow*up*(.41+.59*crust));
        diffuseColor.rgb = mix(diffuseColor.rgb,colour,nearWood*(.32+.68*age));
        roughnessFactor = clamp(roughnessFactor-nearWood*(.36*wet+.13*ridge),.36,1.);
      }
      #endif
    `);
  };
  material.customProgramCacheKey = () => key+'|grain';
}
