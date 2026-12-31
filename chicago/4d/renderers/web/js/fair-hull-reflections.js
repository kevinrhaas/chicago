// SPDX-License-Identifier: GPL-3.0-or-later
// T-4283. Reflect the small boats on the terrain's existing water. No extra
// translucent plane at the shoreline, and no second render of the fair.
import {Vector4} from 'three';

const limit = 4;
const installed = new WeakMap();
const hook = 'outgoingLight = mix(outgoingLight, chiSky, clamp(chiF, 0.0, 0.70));';

// Intersect the reflected view ray with an elliptical hull at the waterline.
// The awning sits above an open passenger space. Sampling at its height
// leaves a gap in the reflection between gunwale and roof. chiRd is the
// same moving, distance-filtered ray used for the sky and the 1933 lights.
const reflection = /* glsl */`
    if (uBoatCount > 0 && chiV.y > 0.0 && chiDist < 130.0 && chiPx < 2.0) {
      float shadow = 0.0;
      for (int i = 0; i < ${limit}; i++) {
        if (i >= uBoatCount) break;
        vec4 keel = uBoatKeel[i];
        vec4 hull = uBoatHull[i];
        vec2 delta = vChiWorld.xz - keel.xy;
        if (dot(delta,delta) > 6400.0) continue;
        mat2 basis = mat2(keel.z, -keel.w, keel.w, keel.z);
        vec2 p = (basis * delta) / hull.xy;
        vec2 d = (basis * chiRd.xz) / hull.xy;
        float a = max(dot(d,d), .000001);
        float t = -dot(p,d)/a;
        vec2 closest = p + t*d;
        float disc = 1.0 - dot(closest, closest);
        float wall = t - sqrt(max(0.0, disc)/a);
        float softness = .08 + min(chiPx,.55);
        float body = smoothstep(-softness,softness,disc)
                   * (1.0 - smoothstep(hull.z-.08,hull.z+.08,wall*chiRd.y))
                   * step(0.0,wall);
        // T-4612: the posts, the benches and the people between the gunwale and the awning. Without
        // them the awning's image lay apart from the hull's and read as a shadow adrift of the boat.
        float cabin = 0.0;
        float roof = 0.0;
        if (hull.w > 0.0) {
          cabin = smoothstep(-softness,softness,disc)
                * (1.0 - smoothstep(hull.w-.08,hull.w+.08,wall*chiRd.y))
                * step(0.0,wall);
          vec2 atRoof = abs(p + d*(hull.w/chiRd.y));
          roof = (1.0-smoothstep(.58,.8,atRoof.x)) * (1.0-smoothstep(.66,1.0,atRoof.y));
        }
        float fade = 1.0-smoothstep(85.0,125.0,length(cameraPosition.xz-keel.xy));
        fade *= 1.0-smoothstep(3600.0,6400.0,dot(delta,delta));
        shadow = max(shadow, max(max(.54*body,.24*cabin),.32*roof)*fade);
      }
      // Leave the Ultra screen-space reflection pass in charge when present.
      outgoingLight *= 1.0-shadow*(1.0-uChiUltraWater)*(1.0-smoothstep(.35,2.0,chiPx));
    }
`;

// Detail changes reuse the same water material. Patch it once and let the
// active context supply its uniforms, without holding on to the old meshes.
function uniforms(water) {
  if (installed.has(water)) return installed.get(water);
  const vectors = () => ({value:Array.from({length:limit}, () => new Vector4())});
  const data = {uBoatKeel:vectors(), uBoatHull:vectors(), uBoatCount:{value:0}};
  const prior = water.onBeforeCompile, key = water.customProgramCacheKey();
  water.customProgramCacheKey = () => key + '|fair-hulls';
  water.onBeforeCompile = function(shader, renderer) {
    prior.call(this,shader,renderer);
    Object.assign(shader.uniforms,data);
    shader.fragmentShader = `
uniform int uBoatCount;
uniform vec4 uBoatKeel[${limit}], uBoatHull[${limit}];
` + shader.fragmentShader.replace(hook,hook + reflection);
  };
  installed.set(water,data);
  water.needsUpdate = true;
  return data;
}

export function reflectFairBoats(water, pieces, group, confidence) {
  const boats = [];
  for (const {mesh,site,hulls,moves} of pieces) {
    // Inland craft in 1893 use surveyed world coordinates and local +z
    // along the keel. The 1933 traffic uses mesh-local +x along the keel.
    if (site) {
      const angle = site.heading*Math.PI/180, launch = site.kind === 'launch';
      // T-4407: placed by its mesh (bow on local -z), so a launch under way keeps its reflection.
      boats.push({mesh, fixed:true, posed:!!moves, x:site.e, z:-site.n, dx:-Math.sin(angle), dz:Math.cos(angle),
        length:site.length_m, width:site.width_m, height:launch ? .77 : .37, canopy:launch ? 2.58 : 1.57});
    }
    for (const hull of hulls ?? []) boats.push({mesh, ...hull, offset:hull.z});
  }
  const {uBoatKeel, uBoatHull, uBoatCount} = uniforms(water);
  const nearby = [];
  return camera => {
    uBoatCount.value = 0;
    if (!camera?.position || !group.visible) return;
    const eye = camera.position;
    const hidden = confidence?.uniforms?.uHideLevel?.value;
    nearby.length = 0;
    for (const boat of boats) {
      const {mesh} = boat;
      if (!mesh.visible || (boat.fixed ? hidden?.z : hidden?.y)) continue;
      if (boat.posed) {
        boat.x = mesh.position.x; boat.z = mesh.position.z;
        boat.dx = Math.sin(mesh.rotation.y); boat.dz = Math.cos(mesh.rotation.y);
      } else if (!boat.fixed) {
        boat.dx = Math.cos(mesh.rotation.y);
        boat.dz = -Math.sin(mesh.rotation.y);
        boat.x = mesh.position.x - boat.dz*boat.offset;
        boat.z = mesh.position.z + boat.dx*boat.offset;
      }
      boat.range2 = (eye.x-boat.x)**2 + (eye.z-boat.z)**2;
      if (boat.range2 < 125**2) nearby.push(boat);
    }
    if (nearby.length > limit) nearby.sort((a,b) => a.range2-b.range2);
    uBoatCount.value = Math.min(nearby.length,limit);
    for (let i=0; i<uBoatCount.value; i++) {
      const b = nearby[i];
      uBoatKeel.value[i].set(b.x,b.z,b.dx,b.dz);
      uBoatHull.value[i].set(b.length*.5,b.width*.5,b.height,b.canopy);
    }
  };
}
