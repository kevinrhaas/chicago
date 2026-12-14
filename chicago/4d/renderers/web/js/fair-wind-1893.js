// SPDX-License-Identifier: GPL-3.0-or-later
// 1893 flags share the town's travelling gust and compass direction. Only
// the cloth vertices carry a hoist. A mast, finial or untagged batch stays
// fixed. The street instances, rotated roofs and district tiles all keep
// their original geometry, picking ranges and draw calls.
import { BufferAttribute, MeshDepthMaterial, RGBADepthPacking } from 'three';
import { GUST_GLSL, WIND_FRAME_GLSL, TOWN_WIND, uGustClock, uTownWind } from './wind-gust.js';

const units = 2048;

/**
 * A row is [hoist X, hoist Z, distance along the cloth, full length] in
 * mesh coordinates before instancing. A negative length marks a banner
 * suspended from a crossbar. Each column then has its own attachment.
 * Position Y gives the stripe level at full extension or at rest for a
 * banner. Store offsets from position, never the 12 km scene coordinates.
 */
export function tagFairCloth(geometry, rows) {
  if (!rows?.length) return geometry;
  const position = geometry.getAttribute('position');
  const data = new Int16Array(position.count * 4);
  let extent = 0;
  rows.forEach((row,i) => {
    if (!row) return;
    const [x,z,run,span] = row;
    const dx = x-position.getX(i), dz = z-position.getZ(i);
    const reach = Math.max(Math.abs(dx),Math.abs(dz),Math.abs(span));
    if (!(i < position.count && reach < 16 && run >= 0 && run <= Math.abs(span)+.001 && Math.abs(span) >= .001)) {
      throw new Error('Invalid fair flag attachment at vertex '+i);
    }
    data[4*i] = Math.round(units*dx);
    data[4*i+1] = Math.round(units*dz);
    data[4*i+2] = Math.round(units*run);
    data[4*i+3] = Math.round(units*span);
    extent = Math.max(extent,Math.hypot(dx,dz)+Math.abs(span)*1.08);
  });
  if (extent) {
    geometry.setAttribute('aFairCloth',new BufferAttribute(data,4));
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += extent;
    geometry.boundingBox?.expandByScalar(extent);
  }
  return geometry;
}

// Full-length runoff and lift are reconstructions. At calm the fly drops
// under its own weight, with a small fold clear of the pole. At speed two
// travelling waves billow out from the hoist. Using only the attachment
// and run keeps both faces, adjoining stripes and the canton together.
const cloth = /* glsl */ `
#define FAIR_CLOTH_1893
attribute vec4 aFairCloth;
uniform float uGustClock;
uniform float uFairBeat;
uniform float uFairAir;
${GUST_GLSL}
${WIND_FRAME_GLSL}

vec3 chiFairFly(mat4 frame, inout vec3 clothNormal) {
  vec4 data = aFairCloth * ${(1/units).toFixed(13)};
  bool hanging = data.w < 0.0;
  float span = abs(data.w);
  float u = clamp(data.z / span, 0.0, 1.0);
  vec3 pole = position + vec3(data.x,0.0,data.y);
  vec3 root = (frame * vec4(pole,1.0)).xyz;
  float gust = chiTownGust(root);
  float flow = uFairAir * (0.36 + 0.64 * gust / uTownWind.z);
  float lift = flow * inversesqrt(0.076 + flow * flow);
  vec2 wind = chiWindDirection;
  vec2 crosswind = vec2(-wind.y,wind.x);

  // Phases advance continuously as the speed changes. Both frequencies
  // complete whole cycles at the wrap. Never vary by instance index.
  float seed = dot(root.xz,vec2(.237,.141));
  float a = 6.4*u - uFairBeat + seed;
  float b = 11.5*u - 1.75*uFairBeat - .42*seed;
  float fold = sin(a) + .28*sin(b);
  float ripple = lift * (.04 + .045 * min(1.0,gust));
  float reach = .105 + .823*lift;
  float fall = sqrt(max(0.0,1.0-lift*lift)) * (.80+.15*u) + .023*lift*sin(b);
  float drift = ripple*fold;

  // Keep a vertical banner under its crossbar. Its lower edge kicks out
  // downwind while the top hem remains exactly where the builder put it.
  if (hanging) {
    reach = (.18+.23*u)*lift;
    drift *= .57;
    fall = sqrt(max(0.0,1.0-reach*reach)) - 1.0;
  }
  float size = length(frame[0].xyz);
  vec2 planar = wind*reach + crosswind*drift;
  vec3 delta = vec3(planar.x,-fall,planar.y) * (size*span*u);
  if (!hanging) {
    float slope = ripple*(fold + u*(6.4*cos(a) + 3.22*cos(b)));
    vec2 tangent = reach*wind + slope*crosswind;
    clothNormal = normalize(vec3(-tangent.y,0.0,tangent.x) * mat3(frame));
  } else {
    vec3 d = chiWindToLocal(delta,mat3(frame));
    clothNormal.y = dot(clothNormal.xz,d.xz) / max(.0001,data.z-d.y);
  }
  return pole + chiWindToLocal(delta,mat3(frame));
}
`;

const move = /* glsl */ `
  vec3 fairPosition = position;
  if (aFairCloth.w != 0.0) {
    mat4 fairFrame = modelMatrix;
    #ifdef USE_INSTANCING
      fairFrame = fairFrame * instanceMatrix;
    #endif
    fairPosition = chiFairFly(fairFrame,objectNormal);
  }
`;

function patch(material,uniforms,depth=false) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  // Some district tiles sharing this material have no flags at all.
  material.defaultAttributeValues = { ...material.defaultAttributeValues, aFairCloth:[0,0,0,0] };
  material.onBeforeCompile = function(shader,renderer) {
    prior.call(this,shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    let v = cloth + shader.vertexShader;
    if (depth) {
      v = v.replace('#include <begin_vertex>',`
        vec3 objectNormal = vec3(0.0);
        ${move}
        vec3 transformed = fairPosition;`);
    } else {
      v = 'varying float vFairCloth;\n' + v
        .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
          vFairCloth = abs(aFairCloth.w);
          ${move}`)
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          transformed = fairPosition;`);
      // The same tangent serves builds with duplicated back faces and
      // those using DoubleSide. Turn the visible cloth normal to the eye.
      shader.fragmentShader = 'varying float vFairCloth;\n' + shader.fragmentShader
        .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
          if (vFairCloth > 0.0 && dot(normal,vViewPosition) < 0.0) normal = -normal;`);
    }
    shader.vertexShader = v;
  };
  material.customProgramCacheKey = () => key+'|fair-cloth-1893';
  material.needsUpdate = true;
}

/** Install once on the completed fair. The town clock remains the sole
 * source of gusts. The separate phase follows flag speed without jumping
 * when Weather changes. Unlike trees, cloth needs true zero for calm. */
export function installFairWind(meshes) {
  const uniforms = { uGustClock,uTownWind,uFairAir:{value:1},uFairBeat:{value:0} };
  const patched = new Set();
  let shadow;
  for (const mesh of meshes) {
    if (!mesh.geometry?.hasAttribute('aFairCloth')) continue;
    if (!patched.has(mesh.material)) {
      patch(mesh.material,uniforms);
      patched.add(mesh.material);
    }
    if (mesh.castShadow) {
      if (!shadow) {
        shadow = new MeshDepthMaterial({depthPacking:RGBADepthPacking});
        patch(shadow,uniforms,true);
      }
      mesh.customDepthMaterial = shadow;
    }
  }
  return {
    update(dt,windMps) {
      const air = Number.isFinite(windMps)
        ? Math.max(0,Math.min(3,windMps/TOWN_WIND.baseMps))
        : uTownWind.value.z <= TOWN_WIND.minSway ? 0 : uTownWind.value.z;
      uniforms.uFairAir.value = air;
      if (dt > 0 && Number.isFinite(dt) && air > 0) {
        const phase = uniforms.uFairBeat.value + Math.min(dt,.1)*7.3*Math.sqrt(air);
        uniforms.uFairBeat.value = phase % (Math.PI*32);
      }
    },
    dispose() { shadow?.dispose(); },
  };
}
