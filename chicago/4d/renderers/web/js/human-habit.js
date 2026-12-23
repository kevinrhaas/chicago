// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The visitor's riding habits (T-3644). Mary Flynn's plain dress and Christine
 * Nelson's market clothes still belong to their own wearers. Only the rider
 * gets a jacket, eased over the shirt, and extra cloth at the back of the skirt.
 * The 1835 cut has a short, high fastening and a fuller skirt. In 1904 the
 * revers roll lower and the fitted jacket extends down over the hips.
 * The cuts and trimmings are reconstructions, not individual wardrobe records.
 */
import * as THREE from 'three';
import { frameOf } from './human-frockcoat.js';
import { kit } from './human-drape.js';

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const PIECES = {
  1835: /_(plain_closed_bodice|gathered_ankle_skirt)_lod\d+$/,
  1904: /_(errand_shirtwaist|walking_skirt)_lod\d+$/,
};

/**
 * Lapels, shirt opening, placket, buttons and the lower jacket seam. Draw
 * in the wearer's bind frame so these lines follow the folds and animation
 * without attaching little rigid parts. y is above the hip joint in metres
 * per 85 cm of leg. The longer jacket continues on the skirt below the belt.
 */
function facings(material, frame, late) {
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    prior.call(this, shader, renderer);
    shader.uniforms.chiHabitFrame = { value: frame };
    shader.vertexShader = 'uniform mat4 chiHabitFrame; varying vec3 vHabit;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHabit = (chiHabitFrame * vec4(position, 1.)).xyz;');
    shader.fragmentShader = 'varying vec3 vHabit;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float x = abs(vHabit.x), y = vHabit.y, z = vHabit.z;
        float aa = clamp(fwidth(y)*0.65, .001, .012);
        float front = smoothstep(.018,.060,z) * (1.-smoothstep(.125,.175,x));
        float hem = ${late ? '-.013' : '.131'} + front * .048 * (1.-smoothstep(.0,.060,x));
        float upper = smoothstep(hem-aa,hem+aa,y);
        float seam = 1.-smoothstep(.002,.006+aa,abs(y-hem));
        diffuseColor.rgb *= (1. + .23 * upper) * (1. - .68 * seam);
        if (front > .0 && y > hem) {
          float start = ${late ? '.360' : '.462'};
          float rise = clamp((y-start)/(.578-start),0.,1.);
          float inside = .047 * rise;
          float fold = inside + .064 * sin(2.05*rise);
          float collar = 1.-smoothstep(.556,.589,y);
          float shirt = (1.-smoothstep(inside-aa,inside+aa,x)) * smoothstep(.0,.16,rise);
          float roll = smoothstep(inside-aa,inside+aa,x) * (1.-smoothstep(fold-aa,fold+aa,x)) * collar;
          float join = (1.-smoothstep(.001,.004+aa,x)) * (1.-smoothstep(start,start+.012,y));
          float edge = (1.-smoothstep(.001,.004+aa,abs(x-fold))) * collar * rise;
          float buttonY = mod(y-start+.025,.050)-.025;
          float button = (1.-smoothstep(.006-aa,.009+aa,length(vec2(vHabit.x-.011,buttonY)))) *
              step(.185,y) * step(y,start+.014);
          vec3 cloth = diffuseColor.rgb * (1. + 1.45 * roll) * (1. - .66 * max(join,edge));
          cloth = mix(cloth,vec3(.54,.48,.39),shirt);
          cloth = mix(cloth,vec3(.20,.16,.10),button);
          diffuseColor.rgb = mix(diffuseColor.rgb,cloth,front);
        }
      }`);
  };
  material.customProgramCacheKey = () => 'chi-habit-' + (late ? '1904' : '1835');
  material.needsUpdate = true;
}

function cut(mesh, fr, late, skirt) {
  const w = kit.weldMeshes([mesh]), v = new THREE.Vector3();
  const { L, U, F, O, scale } = fr;
  for (let g = 0; g < w.G; g++) {
    v.fromArray(w.P, 3 * g).sub(O);
    const x = v.dot(L) / scale, y = v.dot(U) / scale, z = v.dot(F) / scale;
    if (skirt) {
      // Fullness falls from the waist into vertical gathers, moving with the
      // hanging panels. Leave the waist seam where the bodice meets it.
      const fall = smooth((.173 - y) / .46), back = smooth((.025 - z) / .15);
      const gather = .012 * Math.cos(10 * Math.atan2(x, z));
      const ease = fall * ((late ? .021 : .040) + gather);
      v.addScaledVector(L, scale * Math.sign(x) * smooth(Math.abs(x) / .16) * ease);
      v.addScaledVector(F, -scale * back * fall * ((late ? .061 : .106) + gather));
    } else {
      // Ease the shoulders and hold the front out from the shirt, keeping
      // the collar, cuffs and waist in place. Give the lapel roll some depth.
      const chest = smooth((y - .16) / .16) * smooth((.61 - y) / .13) * smooth((.29 - Math.abs(x)) / .12);
      const ridge = 1 - smooth(Math.abs(Math.abs(x) - .070) / .065);
      v.addScaledVector(F, scale * chest * (z > 0 ? .012 + .010 * ridge : -.012));
    }
    v.add(O).toArray(w.P, 3 * g);
  }
  kit.writeBack(w, kit.graphNormals(w.P, w.tris, w.G));
}

/** Run on a figure's own clone, after the visitor's cloth colours were set.
 * Return the resources that go with this level to the actor's disposal list. */
export function fitRidingHabit(root, year) {
  const pieces = PIECES[year], owned = [];
  if (!pieces) return owned;
  const late = Number(year) === 1904;
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.skeleton || mesh.userData.habit) return;
    if (late && /_errand_belt_lod\d+$/.test(mesh.name)) mesh.visible = false;
    if (!pieces.test(mesh.name) || !mesh.material?.isMeshStandardMaterial) return;
    const fr = frameOf(mesh.skeleton);
    if (!fr) return;
    mesh.geometry = mesh.geometry.clone();
    mesh.material = mesh.material.clone();
    owned.push(mesh.geometry, mesh.material);
    const frame = new THREE.Matrix4().makeBasis(fr.L, fr.U, fr.F)
      .scale(new THREE.Vector3().setScalar(fr.scale)).setPosition(fr.O).invert().multiply(mesh.bindMatrix);
    cut(mesh, fr, late, /_skirt_lod/.test(mesh.name));
    facings(mesh.material, frame, late);
    mesh.userData.habit = year;
  });
  return owned;
}
