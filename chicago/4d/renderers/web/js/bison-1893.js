// SPDX-License-Identifier: GPL-3.0-or-later
// T-4633. The Wild West's buffalo. The 1893 programme's item 17 is "the buffalo hunt"
// (data/sources/wild_west_programme_1893.json), and Hornaday's 1889 report lists the show's
// own herd: "a herd of live buffaloes of all ages. At present this herd contains eighteen
// head" (data/sources/hornaday_1889_extermination_bison.json). The body is lofted from that
// report's plate "Bull Buffalo in National Museum Group" (drawn by Ernest E. Thompson) and
// its table for the old bull: 5 ft 8 in at the shoulders to the skin and 6 ft to the top of
// the hair, 10 ft 2 in from nose to the root of the tail, the chest 3 ft 10 in deep, the
// tail's bones 15 in; the forehead's hair 16 in, the chin beard 11½ in, the fore-leg tuft
// 10½ in. The coat is his text's: Vandyke brown above, shading to black below and on the
// fore-arms, the shoulders paler, the head a dark burnt sienna, the horns black. The same
// rig as the 1871 town's cattle moves it (town-animals-1871.js). How many stood at Chicago
// in 1893, where they were penned and each animal's size are ours
// (L-1893-wild-west-company-4633).
import * as THREE from 'three';
import { shapeGeometry, shapeRig, shapeMaterial, MODE, triangles } from './town-animals-1871.js';
import { PEN } from './wild-west-props-1893.js';

const BLACK = [.07, .055, .045, .9], DARK = [.1, .07, .05, .7], UNDER = [.08, .06, .05, .55];
const HEAD = [.17, .095, .055, .8], PALE = [.5, .4, .26, .4], HOOF = [.08, .07, .06, 1], HORN = [.06, .055, .05, 1];
const MUZZLE = [.07, .06, .055, .95], EYE = [.03, .03, .03, 1], TUFT = [.06, .045, .04, .95], MANE = [.11, .065, .04, .85];

// A ring between each pair of stations, on a smooth curve through them (Catmull-Rom), so the
// hump and the head read as round and not as a string of facets.
function smoothed(stations) {
  const out = [];
  for (let i = 0; i < stations.length; i++) {
    out.push(stations[i]);
    if (i + 1 === stations.length) break;
    const p0 = stations[Math.max(0, i - 1)], p1 = stations[i], p2 = stations[i + 1], p3 = stations[Math.min(stations.length - 1, i + 2)];
    const mid = [0, 1, 2, 3, 4, 5].map((k) => {
      const a = p0[k] ?? 0, b = p1[k] ?? 0, c = p2[k] ?? 0, d = p3[k] ?? 0, v = (-a + 9 * b + 9 * c - d) / 16;
      return k > 1 ? Math.max(Math.min(b, c) * .9, v) : v;
    });
    mid[5] = Math.min(1, Math.max(0, mid[5]));
    // The tone between two rings is the mean of theirs (a ring with none is the coat itself).
    const ta = p1[6], tb = p2[6], t = ta ?? tb;
    out.push([...mid, t ? [0, 1, 2].map((k) => ((ta ?? tb)[k] + (tb ?? ta)[k]) / 2).concat(((ta?.[3] ?? 0) + (tb?.[3] ?? 0)) / 2) : null]);
  }
  return out;
}

/** The bull, in the frame of town-animals-1871.js SHAPES: +z the nose, +y up, metres. */
const RAW = Object.freeze({
  kind: 'bison', picture: 'hornaday_1889_extermination_bison', exp: 2.1,
  // From the root of the tail forward: the low hind quarters, the back climbing to the hump
  // over the shoulders, the deep chest, the short heavy neck.
  body: [[-1.3, 1.27, .07, .09, .11], [-1.27, 1.25, .17, .17, .25], [-1.14, 1.21, .25, .25, .36], [-.82, 1.17, .29, .3, .36],
    [-.42, 1.19, .31, .33, .4], [-.02, 1.21, .33, .42, .46], [.3, 1.25, .34, .52, .56, 0, PALE], [.58, 1.25, .34, .6, .6, 0, PALE],
    [.84, 1.19, .3, .54, .54, 0, DARK], [1.02, 1.1, .26, .43, .47, 0, DARK]],
  // The head hangs low from the hump, the forehead broad and deep in hair.
  head: [[1.02, 1.1, .26, .43, .47, 0, DARK], [1.14, 1.07, .24, .33, .41, .3, HEAD], [1.27, 1.03, .23, .27, .36, .6, HEAD],
    [1.38, .98, .21, .21, .3, .9, HEAD], [1.47, .92, .17, .16, .2, 1, HEAD], [1.55, .85, .13, .115, .13, 1, HEAD],
    [1.61, .79, .1, .08, .09, 1, MUZZLE], [1.64, .75, .07, .05, .05, 1, MUZZLE]],
  legs: [ // front left, front right, hind left, hind right; the fore-arms in their long black hair
    [[.2, 1.0, .62, .15, 0, BLACK], [.2, .72, .63, .125, 0, BLACK], [.2, .5, .65, .1, .5, BLACK], [.2, .42, .65, .06, .8, DARK], [.2, .2, .65, .05, 1, DARK], [.2, .08, .66, .058, 1, HOOF], [.2, 0, .67, .062, 1, HOOF]],
    [[-.2, 1.0, .62, .15, 0, BLACK], [-.2, .72, .63, .125, 0, BLACK], [-.2, .5, .65, .1, .5, BLACK], [-.2, .42, .65, .06, .8, DARK], [-.2, .2, .65, .05, 1, DARK], [-.2, .08, .66, .058, 1, HOOF], [-.2, 0, .67, .062, 1, HOOF]],
    [[.19, 1.1, -.98, .16, 0], [.19, .8, -.92, .12, 0, UNDER], [.18, .52, -1.08, .07, .6, DARK], [.18, .22, -1.03, .052, 1, DARK], [.18, .08, -1.01, .058, 1, HOOF], [.18, 0, -1.0, .062, 1, HOOF]],
    [[-.19, 1.1, -.98, .16, 0], [-.19, .8, -.92, .12, 0, UNDER], [-.18, .52, -1.08, .07, .6, DARK], [-.18, .22, -1.03, .052, 1, DARK], [-.18, .08, -1.01, .058, 1, HOOF], [-.18, 0, -1.0, .062, 1, HOOF]],
  ],
  knees: [.5, .5, .52, .52],
  tail: [[0, 1.36, -1.3, .04, 0], [0, 1.16, -1.37, .028, .35], [0, .98, -1.38, .024, .7], [0, .82, -1.37, .05, 1, TUFT], [0, .62, -1.36, .028, 1, TUFT]],
  extras: [
    // the short black horns, out of the hair and up
    { part: 1, pts: [[.19, 1.07, 1.3, .045, 1, HORN], [.3, 1.1, 1.3, .036, 1, HORN], [.345, 1.2, 1.32, .022, 1, HORN], [.32, 1.29, 1.33, .008, 1, HORN]] },
    { part: 1, pts: [[-.19, 1.07, 1.3, .045, 1, HORN], [-.3, 1.1, 1.3, .036, 1, HORN], [-.345, 1.2, 1.32, .022, 1, HORN], [-.32, 1.29, 1.33, .008, 1, HORN]] },
    // the mop of hair on the forehead and crown
    { part: 1, pts: [[0, 1.26, 1.14, .12, .5, MANE], [0, 1.22, 1.24, .17, .8, MANE], [0, 1.17, 1.35, .17, 1, MANE], [0, 1.07, 1.45, .12, 1, MANE]] },
    // the dark mane from the poll back over the neck to the top of the hump
    { part: 0, pts: [[0, 1.44, 1.0, .13, 0, MANE], [0, 1.64, .82, .15, 0, MANE], [0, 1.73, .6, .13, 0, MANE], [0, 1.72, .34, .06, 0, MANE]] },
    // the chin beard
    { part: 1, pts: [[0, .74, 1.52, .085, 1, TUFT], [0, .6, 1.48, .07, 1, TUFT], [0, .46, 1.44, .028, 1, TUFT]] },
    // ears, small in the hair behind the horns
    { part: 1, pts: [[.2, 1.0, 1.22, .03, 1, HEAD], [.27, .985, 1.2, .04, 1, HEAD], [.31, .965, 1.18, .018, 1, HEAD]] },
    { part: 1, pts: [[-.2, 1.0, 1.22, .03, 1, HEAD], [-.27, .985, 1.2, .04, 1, HEAD], [-.31, .965, 1.18, .018, 1, HEAD]] },
    // eyes
    { part: 1, near: true, pts: [[.165, .97, 1.43, .02, 1, EYE], [.18, .965, 1.455, .017, 1, EYE]] },
    { part: 1, near: true, pts: [[-.165, .97, 1.43, .02, 1, EYE], [-.18, .965, 1.455, .017, 1, EYE]] },
  ],
  neck: [0, 1.3, .84], tailRoot: [0, 1.36, -1.3],
  gait: { cycle_m: 1.9, swing: .3, flex: .5 }, graze: { depth: .34, rate: .08 },
  lieDrop: .62, sit: null, length: 2.95,
});
export const BISON = Object.freeze({ ...RAW, body: smoothed(smoothed(RAW.body)), head: smoothed(smoothed(RAW.head)) });
/** The same bull with fewer rings, for the light level. */
export const BISON_FAR = Object.freeze({ ...RAW, body: smoothed(RAW.body), head: smoothed(RAW.head) });

/** The pen (arena metres: x east, z south) and the herd in it. `size` scales Hornaday's old bull. */
export { PEN };
const row = (x, z, yaw, size, mode = MODE.stand) => Object.freeze({ x, z, yaw, size, mode });
export const HERD = Object.freeze([
  row(89, 96, .4, 1), row(93.5, 99.5, 1.9, .8), row(96, 95.5, -.7, .78), row(99.5, 101, 2.6, .92), row(102, 96.5, .1, .76, MODE.lie),
  row(105.5, 100, -1.4, .8), row(108, 96, 2.2, .96), row(91, 105, -2.3, .78, MODE.lie), row(96.5, 106, .9, .58), row(101, 106.5, -.3, .8),
  row(106, 105.5, 1.3, .56), row(109, 103, -2.8, .82),
]);

// Linear: Vandyke brown, darker and warmer by the animal; the young of the year are redder.
const COATS = [[.075, .042, .022], [.06, .034, .019], [.09, .05, .026], [.068, .04, .024], [.1, .052, .024]];
const CALF = [.2, .1, .045];

/** The herd in its pen: one instanced draw, the town cattle's rig. */
export function createBisonHerd({ detail = 'full' } = {}) {
  const level = detail === 'light' ? 'far' : 'near';
  const shared = { time: { value: 0 } };
  const geometry = shapeGeometry(detail === 'light' ? BISON_FAR : BISON, level, 'bison');
  const material = shapeMaterial({ S: BISON, R: shapeRig(BISON, 0), kind: 'bison', pattern: [0, -1, 99, 3.2], roughness: .95 }, 'near', shared);
  const add = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(HERD.length * size), size);
    geometry.setAttribute(name, a);
    return a;
  };
  const anim = add('aAnim', 4), coat = add('aCoat', 4), base = add('aBase', 3);
  const mesh = new THREE.InstancedMesh(geometry, material, HERD.length);
  mesh.name = 'wild-west-1893:buffalo';
  mesh.frustumCulled = false;
  mesh.castShadow = detail !== 'light';
  mesh.receiveShadow = true;
  const one = new THREE.Object3D();
  for (const [i, b] of HERD.entries()) {
    one.position.set(b.x, 0, b.z);
    one.rotation.set(0, b.yaw, 0);
    one.scale.setScalar(b.size);
    one.updateMatrix();
    mesh.setMatrixAt(i, one.matrix);
    const c = b.size < .6 ? CALF : COATS[i % COATS.length];
    anim.setXYZW(i, (i * .618034) % 1, b.mode, 0, 1);
    coat.setXYZW(i, c[0], c[1], c[2], 0);
    base.setXYZ(i, c[0], c[1], c[2]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  const group = new THREE.Group();
  group.name = 'Buffalo Bill’s Wild West · the buffalo herd';
  group.add(mesh);
  return {
    group, triangles: triangles(geometry) * HERD.length,
    update(seconds) { shared.time.value = seconds; },
    dispose() { group.removeFromParent(); geometry.dispose(); material.dispose(); mesh.dispose(); },
  };
}
