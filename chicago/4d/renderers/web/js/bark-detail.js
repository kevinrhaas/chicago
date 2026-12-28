import { patchLeafLight } from './leaf-light.js';
import { seasonUniforms } from './season.js';
import { WET_UNIFORMS } from './rain-wet.js';

// Modulate the species atlas with a photograph's fine relief. Stem-local
// metres keep grain stationary while the branch bends. No texture work on
// distant timber, the flat flower texel, or a device without the sheet.
export function patchBark(material, grain, {
  barkRelief = globalThis.__chicago4d?.streetRealism?.barkRelief, confidence = null,
} = {}) {
  if (!grain) return;
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material,shader,renderer);
    Object.assign(shader.uniforms, { barkGrain: { value: grain },
      barkRain: WET_UNIFORMS.chiWetP,
      barkIce: seasonUniforms.uChiGlaze });
    if (barkRelief) shader.uniforms.chiBarkDetail = { get value() {
      return !confidence?.enabled && !renderer?.xr?.isPresenting;
    } };
    shader.vertexShader = '#define CHI_BARK_LOAD\nvarying vec3 stemLocal; varying float chiPetal, chiBarkLoad;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        stemLocal = position;
        chiBarkLoad = 0.;
        // Only petals use the texel beside tile 5's centre. Test at
        // vertices, so a bark triangle crossing that texel never lights.
        chiPetal = float(all(lessThan(abs(uv-vec2(.375+1./2048.,.25)),vec2(.00001))));
      `);
    shader.fragmentShader = `
      varying vec3 stemLocal; varying float chiPetal, chiBarkLoad;
      uniform sampler2D barkGrain;
      uniform vec4 barkRain;
      uniform float barkIce;
      ${barkRelief ? 'uniform bool chiBarkDetail;' : ''}
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 barkSmooth = normal;
      #include <normal_fragment_maps>
      #ifdef USE_MAP
      vec2 tile = vMapUv * vec2(4.,2.);
      float distanceWood = length(vViewPosition);
      float nearWood = 1.-smoothstep(7.,22.,distanceWood);
      // Blob fruit and petals have a single constant map coordinate.
      if (nearWood>0. && chiPetal<.5 && dot(abs(fract(tile)-.5),vec2(1.))>.0001) {
        // Undo the six-pixel gutter before wrapping the grain. Adjacent
        // sides of the atlas seam then sample the same part of the photo.
        float turn = (fract(tile.x)*512.-6.)/500.;
        float drift = .019*sin(3.7*stemLocal.y+stemLocal.x)+.013*sin(stemLocal.y*7.1+stemLocal.z);
        vec2 st = vec2(2.*turn+drift, stemLocal.y*.99+.037*sin(12.56637*turn));
        vec3 photo = texture2D(barkGrain,st).rgb;
        // Local XZ measures distance from the tree axis. A leaning
        // trunk can cross that axis, so keep relief on its inside too.
        float age = .66+.34*smoothstep(.025,.22,length(stemLocal.xz));
        float base = 1.-smoothstep(.27,1.52,stemLocal.y);
        vec3 worldNormal = normal*mat3(viewMatrix);
        float up = smoothstep(.35,.93,worldNormal.y);
        const vec3 luma = vec3(.3,.59,.11);
        float ridge = dot(photo, luma);
        float shelter = .5+.5*worldNormal.z;
        float moss = 0., lichen = 0.;
        float closeWood = 1.-smoothstep(4.,11.,distanceWood);
        // Long bole segments can span several repeats of the older
        // atlas. Recover metre-scale contrast without bleaching burnt wood.
        float rough = 1.-step(1.,tile.x)*step(tile.x,2.)*step(tile.y,1.);
        float detail = nearWood*rough*(.23+.77*age);
        vec3 pigment = vec3(ridge*ridge)*vec3(.99,.91,.81);
        vec3 colour = mix(diffuseColor.rgb, pigment*vColor.rgb,.78*detail);
        normal = normalize(mix(normal,barkSmooth,.69*detail));
        if (closeWood>0.) {
          // Colonies run across multiple ridges. Vary their outlines with
          // the same photograph at a different scale, fixed to the trunk.
          vec2 patchUV = vec2(stemLocal.x-.73*stemLocal.z, stemLocal.y)*vec2(.63,.48);
          vec3 colony = texture2D(barkGrain,patchUV+vec2(.37,.17)).rgb;
          float stain = dot(colony,luma);
          float pocket = .16*shelter+.22*base;
          float green = max(photo.g-photo.r, colony.g-colony.r);
          moss = smoothstep(.36,.59, .28-stain*.47+green*3.+pocket+.14*ridge);
          float islands = stain+.35*ridge+.042*shelter;
          lichen = smoothstep(.67,.79,islands)*(1.-moss);
          // Sample the actual relief in the bark's circumferential frame.
          // A reflected V in the older atlas must not flip the grain.
          #ifdef USE_NORMALMAP_TANGENTSPACE
            float dx = dot(texture2D(barkGrain,st+vec2(.002,0.)).rgb,luma)-ridge;
            float dy = dot(texture2D(barkGrain,st+vec2(0.,.002)).rgb,luma)-ridge;
            vec3 along = mat3(viewMatrix)*vec3(0.,1.,0.);
            along -= normal*dot(normal,along);
            normal = normalize(normal-(tbn[0]*dx+along*dy)*1.84*detail*closeWood);
          #endif
          vec3 crustose = mix(vec3(.25,.265,.195),vec3(.133,.15,.097),smoothstep(.76,.82,islands));
          colour = mix(colour,crustose,.48*lichen*closeWood*rough);
          colour = mix(colour,vec3(.043,.077,.019)*(.49+1.4*ridge),moss*.79*closeWood*rough);
          ${barkRelief ? `
          // T-4708. Compare each ridge with the bark around it, not a
          // single threshold for the whole tree. The same fourth mip
          // follows the wood through the wind and across the UV seam.
          // Pale, weathered ridges scatter more sky light than cracks.
          if (chiBarkDetail && rough > .5 && distanceWood < 6.) {
            vec3 local = textureLod(barkGrain, st, 4.).rgb;
            float heightDelta = ridge - dot(local, luma);
            float hollow = smoothstep(.015,.16,-heightDelta);
            float lip = smoothstep(.005,.135,heightDelta);
            float damp = clamp(barkRain.x + .3*base, 0., 1.);
            vec3 dry = vec3(1.49,1.57,1.68);
            vec3 fresh = vec3(1.26,1.12,.94);
            vec3 edge = mix(dry, fresh, damp);
            // Keep the species' palette. Restore some of the photograph's
            // local hue on pale and olive patches without tinting shadows.
            vec3 hue = clamp(1.+3.5*(photo-ridge),vec3(.79),vec3(1.22));
            vec3 patina = mix(vec3(.91,1.,1.18),hue,.62);
            vec3 tint = mix(patina,edge,lip) * (1.-.46*hollow);
            float weight = (1.-smoothstep(2.5,6.,distanceWood))*detail;
            colour *= mix(vec3(1.),tint,weight);
          }
          ` : ''}
          // Soil clings higher on the upward-facing toes of mature
          // roots. Reuse the bark samples so the edge breaks up along
          // fissures and stays fixed as the light moves.
          float toe = smoothstep(.125,.29,length(stemLocal.xz))*closeWood*rough;
          float soilNoise = sin(93.*stemLocal.x+8.*stain)*cos(107.*stemLocal.z+11.*ridge);
          float height = stemLocal.y + .22*(ridge-.5) + .15*(stain-.5) + .043*soilNoise;
          float earth = 1.-smoothstep(.21,.33+.09*up,height);
          vec3 crust = vec3(.114,.066,.033)*(.32+ridge+.44*stain+.26*soilNoise);
          colour = mix(colour,crust,earth*toe);
        }
        // Water remains darkest in fissures. Exposed high points catch
        // highlights, with a smoother glaze under freezing rain.
        float wet = barkRain.x*(1.+.27*base+.32*(1.-ridge));
        float ice = barkIce*smoothstep(.08,.83,ridge+.49*up);
        colour *= (1.-.32*wet)*(1.-.22*base);
        colour = mix(colour,vec3(.31,.39,.47),.25*ice);
        // The first powder sits on ridges and the upper sides of limbs.
        // Fissures and the shelter of the bole remain visible underneath.
        float crust = smoothstep(.15,.83,ridge+up*.47-.16*wet);
        // Keep deposited powder in register with the bending field, even
        // across adjacent limbs of separately instanced trees.
        float deposit = min(1.,chiBarkLoad*(.61+.72*crust));
        colour = mix(colour,vec3(.72,.78,.83),deposit*up);
        diffuseColor.rgb = mix(diffuseColor.rgb,colour,nearWood*(.32+.68*age));
        roughnessFactor = clamp(roughnessFactor-nearWood*(.28*wet+.13*ridge+.40*ice),.25,1.);
      }
      #endif
    `);
  };
  material.customProgramCacheKey = () => key+'|grain-contour'+(barkRelief?'|bark-relief':'');
  patchLeafLight(material, { mask: 'chiPetal' });
}
