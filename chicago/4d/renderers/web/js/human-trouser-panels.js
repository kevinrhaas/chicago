// SPDX-License-Identifier: GPL-3.0-or-later
// T-4553. Cut the independent trouser shell in front and back panels. Both
// meet at the existing inseam and side seam, so we can keep the skin weights,
// UVs, cloth simulation and all four exported levels. Measures in metres per
// .85 m of leg, estimated from the silhouettes cited in L-cloth-fall-4543.
import * as THREE from 'three';
import { kit } from './human-drape.js';
import { frameOf } from './human-frockcoat.js';
import { EASE } from './human-ease.js';
import { patternCut } from './human-pattern.js';

const work = Object.entries(EASE).filter(([, cut]) => cut.fullness);
const ramp = (x, a, b) => THREE.MathUtils.smoothstep((x - a) / (b - a), 0, 1);
const ridge = t => Math.exp(-t * t);

function cutLegs(mesh, fullness) {
  const frame = frameOf(mesh.skeleton);
  if (!frame) return;
  const { O, L, U, F, scale } = frame;
  const w = kit.weldMeshes([mesh]), p = new THREE.Vector3();
  let hem = Infinity;
  for (let i = 0; i < w.P.length; i += 3) {
    hem = Math.min(hem, p.fromArray(w.P, i).sub(O).dot(U) / scale);
  }
  const size = fullness * scale;
  for (let i = 0; i < w.P.length; i += 3) {
    p.fromArray(w.P, i).sub(O).divideScalar(scale);
    const side = Math.sign(p.dot(L)), x = Math.abs(p.dot(L)), y = p.dot(U), z = p.dot(F);
    const above = y - hem;
    if (y >= .012 || above <= .012) continue;

    // Keep the fork lower and more nearly level than the two thigh tubes.
    // The back extends from the fullest part of the seat. The front spans
    // the gap between the pleats, with a little less depth at the fly.
    const hang = ramp(y, .012, -.16) * ramp(y, -.36, -.16);
    const centre = ramp(x, .135, .015);
    const front = ramp(z, -.014, .14), back = ramp(z, .018, -.072);
    const fall = hang * centre * .034;
    const span = hang * ramp(x, .187, .094);
    const seat = span * back * (.007 + .012 * centre);
    const fly = span * front * (.003 + .014 * centre);

    // A long crease falls from each pleat. Let it drift toward the outer
    // seam as the leg narrows. Break it on the instep in two oblique folds,
    // with the short second fold strongest over the front of the boot.
    const free = ramp(y, -.095, -.31) * ramp(above, .021, .144);
    const axle = x - .109;
    const angle = Math.atan2(axle, z);
    const line = .10 + .16 * Math.sin(6 * y + .24 * side);
    const crease = ridge((angle - line) / .33);
    const flute = .5 + .5 * Math.cos(5 * angle + 3 * y + .3 * side);
    const cross = above + .042 * Math.sin(angle) + .01 * side;
    const cuff = (.003 + .009 * front) * ridge((cross - .155) / .049) + .007 * front * ridge((cross - .081) / .029);
    const radial = free * ramp(x, .012, .064) * (.003 + .006 * flute + .013 * crease + cuff);
    p.fromArray(w.P, i).addScaledVector(U, -size * fall)
      .addScaledVector(F, size * (fly - seat + radial * Math.cos(angle)))
      .addScaledVector(L, size * side * radial * Math.sin(angle)).toArray(w.P, i);
  }
  kit.writeBack(w, kit.graphNormals(w.P, w.tris, w.G));
  mesh.geometry.userData.trouserPanels = true;
}

export function fitTrouserPanels(root) {
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.geometry.index || mesh.geometry.userData.trouserPanels || patternCut(mesh)) return;
    const name = mesh.name.replace(/_lod\d+$/, '');
    for (const [asset, cut] of work) {
      if (name === asset + '_' + cut.trousers) cutLegs(mesh, cut.fullness);
    }
  });
}
