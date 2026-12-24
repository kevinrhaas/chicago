// SPDX-License-Identifier: GPL-3.0-or-later
// T-4545. In the bind pose, carry a facing, bib or apron strap on the
// same curve as its bodice. Use the adult pelvis frame (0.85 m leg) so
// different triangulations of the same pieces agree at all four levels.
import * as THREE from 'three';
import { kit } from './human-drape.js';
import { frameOf } from './human-frockcoat.js';

const JACKET = /_(lady_jacket_body|lady_jacket_revers|lady_shirtwaist_collar)_lod\d+$/;
// The uniform bodices (maid_bodice and cook_bodice) already have fitted
// bibs and rebuilt trim. Gathering the foundation again pulls the frill
// through the strap on a cross-body reach. Only fit the plain dresses here.
const BODICE = /_(short_gown_body|calico_shirt_body|calico_blouse|plain_closed_bodice|errand_shirtwaist)_lod\d+$/;
const TRIM = /_(neck_kerchief|apron_bib|apron_straps)_lod\d+$/;
const ramp = (x, a, b) => THREE.MathUtils.smoothstep((x - a) / (b - a), 0, 1);

// The high points of the wool jacket are to either side of the revers.
// Bridge *between* them above and let the curved side fronts descend to
// the waist. A uniform push on the centre front still leaves a deep ledge
// below each side of the chest. This curve adds room without pressing
// the lapels into their foundation or pulling the basque off the waist.
function jacketFront(x, y) {
  const middle = ramp(x, .112, .020) * ramp(y, .27, .39) * ramp(y, .50, .39);
  const sides = ramp(x, .018, .108) * ramp(y, .19, .29) * ramp(y, .395, .31);
  return .006 + .028 * middle + .034 * sides;
}

export function fitBodices(root) {
  const pieces = [];
  root.traverse(mesh => {
    if (mesh.isSkinnedMesh && mesh.geometry.index && !mesh.geometry.userData.bodiceFit) pieces.push(mesh);
  });
  const bodice = pieces.find(mesh => BODICE.test(mesh.name));
  for (const mesh of pieces) {
    const jacket = JACKET.test(mesh.name);
    if (!jacket && !(bodice && (mesh === bodice || TRIM.test(mesh.name)))) continue;
    const straps = /_apron_straps_lod/.test(mesh.name);
    const f = frameOf(mesh.skeleton);
    if (!f) continue;
    const w = kit.weldMeshes([mesh]);
    const v = new THREE.Vector3();
    // The coarsest export loses a row from the front of the straps.
    let end = .46;
    if (straps) for (let g = 0; g < w.G; g++) {
      v.fromArray(w.P, 3 * g).sub(f.O).divideScalar(f.scale);
      if (v.dot(f.F) > .1) end = Math.min(end, v.dot(f.U));
    }
    for (let g = 0; g < w.G; g++) {
      v.fromArray(w.P, 3 * g).sub(f.O).divideScalar(f.scale);
      const x = Math.abs(v.dot(f.L)), y = v.dot(f.U), z = v.dot(f.F);
      // Leave the skirt join, arms, cuffs and collar exactly as cut.
      const free = ramp(y, .18, .26) * ramp(y, .50, .415) * ramp(x, .18, .125) * ramp(z, .035, .12);
      if (!free) continue;
      // Shallow vertical folds rising above the waistband. A smooth centre
      // strip leaves space for riding-habit buttons and the shirt placket.
      const gather = ramp(y, .425, .255) * ramp(x, .025, .062);
      const give = jacket ? jacketFront(x, y) : .005 + .006 * gather * (1 + Math.cos(87 * x + 8 * y));
      v.fromArray(w.P, 3 * g).addScaledVector(f.F, f.scale * free * give);
      // The exported straps just touch the bib. Allow a sewn overlap
      // so rounding their ends and bending the spine cannot expose a gap.
      if (straps && end < .46) v.addScaledVector(f.U, (.345 - end) * f.scale * free * ramp(y, .46, end));
      v.toArray(w.P, 3 * g);
    }
    kit.writeBack(w, kit.graphNormals(w.P, w.tris, w.G));
    mesh.geometry.userData.bodiceFit = true;
  }
}
