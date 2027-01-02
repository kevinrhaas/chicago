// SPDX-License-Identifier: GPL-3.0-or-later
// The beasts and keepers beside the Grand Basin's landings: two draft horses with their drivers
// before Manufactures, two bulls led by gowned women before Agriculture (Official Views, 1893,
// plates 12, 15, 16, 17 and 115). Every one stands across the quay and looks over the water.
// Length, height, stance and keeper follow the plates; the modelling between them is ours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skin, limb } from './peristyle-figures-1893.js';
import { sculpture } from './basin-mesh.js';
import { beast } from './court-beasts-1893.js';

const STAFF = 0xf1eadb, PALE = 0xfbf6ea, DUSK = 0xd6ccb8;

function keeper(add, kind, light, k) {
  const sub = light ? 1 : 3, n = light ? 6 : 14, x = .35, w = 1.28 * k;
  const mass = (rows, sides = n, options = {}, color = STAFF) => add(skin(rows.map(([v, u, d, a, b = a]) => [[x + u, v, w + d * k], [a, 0, 0], [0, 0, b]]), sides, { sub, dome: .4, poles: 1, ...options }), color);
  const run = (pts, r, color = STAFF, options = {}) => add(limb(pts.map(([u, v, d]) => [x + u, v, w + d * k]), r, light ? 4 : 9, { sub: light ? 1 : 2, dome: .6, poles: 1, ...options }), color);
  if (kind === 'horse') {
    for (const s of [-1, 1]) { run([[s * .17, 1.72, 0], [s * .2, 1, .04], [s * .2, .5, .02], [s * .2, .12, 0]], [.24, .2, .17, .15]); run([[s * .2, .1, -.06], [s * .22, .08, .26]], [.13, .11]); }
    mass([[1.55, 0, 0, .33, .25], [1.95, 0, 0, .33, .24], [2.4, 0, .02, .4, .27], [2.66, 0, 0, .36, .22], [2.78, 0, 0, .14, .13]]);
    mass([[2.76, 0, 0, .12], [2.88, .01, 0, .12], [3.02, .03, .01, .175, .18], [3.2, .02, 0, .18, .19], [3.3, 0, 0, .12]], n, { dome: .6 });
    mass([[3.2, .02, 0, .38, .36], [3.24, .02, 0, .36, .34]], n, { sub: 1, dome: .05 }, PALE); mass([[3.24, 0, 0, .22, .21], [3.42, 0, 0, .18, .17]], n, { sub: 1, dome: .5 }, PALE);
    run([[.36, 2.6, 0], [.62, 2.2, .12], [1.05, 2.35, .05], [1.42, 2.62, -.35]], [.15, .125, .1, .09]);            // hand on the bridle
    run([[-.36, 2.6, 0], [-.52, 2.15, .18], [-.3, 1.95, .42]], [.15, .125, .1]);
    run([[-.28, 2.5, .44], [-.24, 1.2, .46], [-.22, .62, .46]], [.045, .045, .045], DUSK);                         // the spade
    run([[-.22, .66, .46], [-.22, .35, .47], [-.22, .06, .47]], [.16, .19, .13], DUSK, { flat: .2 });
  } else {
    mass([[0, 0, .02, .62, .5], [.5, 0, .02, .46, .38], [1.2, 0, 0, .36, .3], [1.75, 0, 0, .33, .25], [1.95, 0, 0, .24, .2]], light ? 8 : 26, { folds: light ? 4 : 9, depth: .13, dome: .05 });
    mass([[1.8, 0, 0, .27, .22], [2.05, 0, .01, .27, .21], [2.4, 0, .02, .36, .27], [2.66, 0, 0, .33, .2], [2.78, 0, 0, .13, .12]]);
    mass([[2.76, 0, 0, .11], [2.88, .01, 0, .11], [3.02, .03, .01, .165, .17], [3.2, .01, 0, .18, .19], [3.33, -.02, 0, .12]], n, { dome: .7 });
    mass([[3.1, -.14, 0, .14], [3.22, -.18, 0, .13]], light ? 5 : 9, {}, DUSK);
    run([[.33, 2.6, 0], [.55, 2.35, -.1], [.75, 2.75, -.5]], [.13, .11, .085]);                                    // arm over the bull's back
    run([[-.33, 2.6, 0], [-.55, 2.2, .16], [-.35, 2.05, .4]], [.13, .11, .085]);
    run([[-.3, 4.25, .42], [-.32, 2, .42], [-.34, .05, .42]], [.03, .035, .035], DUSK);                            // her tall wand
    run([[.3, 2.55, .2], [0, 2.1, .32], [-.3, 1.5, .34], [-.38, .9, .3]], [.06, .12, .13, .05], PALE, { flat: .6 });
  }
}

/** The four landing groups on their stepped pedestals, and the stags at the ends of the fountain's steps. */
export function courtTeam(frame, plan, top, light, confidence, stag, more = []) {
  const g = sculpture(), parts = [], solids = [], turn = -(frame.bearing - 90) * Math.PI / 180;
  const block = (a, r, h, la, lr, y, c) => { const [e, n] = frame.at(a, r); g.box([e, y + h / 2, -n], [la, h, lr], c, turn); };
  const color = new THREE.Color();
  // [along, across, kind, the way it faces, along, across, where its driver walks]
  const groups = [-1, 1].flatMap((side) => plan.teams.map((a) => [a, side * 51.15, side < 0 ? 'horse' : 'bull', 0, -side, side < 0 || a === plan.teams[0] ? -1 : 1]));
  for (const [a, r, kind, fa, fr, by] of [...groups, ...more.map(([a, r]) => [a, r, 'horse', 1, 0, -1])]) {
    // The pair on Machinery's bank stand smaller, on a lower block (plate 21).
    const k = fa ? .82 : 1, low = fa ? .7 : 1, base = top, turnSize = (la, lr) => (fa ? [lr * k, la * k] : [la, lr]);
    for (const [h, sa, sr, y, c] of [[.34, 4, 8, 0, 0xe2d8c3], [.16, 3.8, 7.8, .34, STAFF], [.62, 3.45, 7.45, .5, 0xe9e0cd], [.2, 3.75, 7.75, 1.12, PALE], [.24, 3.1, 6.9, 1.32, STAFF]]) { const [la, lr] = turnSize(sa, sr); block(a, r, h * low, la, lr, base + y * low, c); }
    const [ha, hr] = turnSize(2, 4);
    solids.push([[a - ha, r - hr], [a + ha, r - hr], [a + ha, r + hr], [a - ha, r + hr]]);
    // Local forward is toward the water; the keeper walks on the side away from the landing.
    const [e, n] = frame.at(a, r), f = frame.at(a + fa, r + fr), s = fa ? frame.at(a, r + 1) : frame.at(a + 1, r), m = new THREE.Matrix4();
    m.makeBasis(new THREE.Vector3(f[0] - e, 0, n - f[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3().crossVectors(new THREE.Vector3(f[0] - e, 0, n - f[1]), new THREE.Vector3(0, 1, 0)));
    m.setPosition(e, base + 1.56 * low, -n);
    const z = new THREE.Vector3().setFromMatrixColumn(m, 2).dot(new THREE.Vector3(s[0] - e, 0, n - s[1])) > 0 ? 1 : -1;
    if (fa) m.scale(new THREE.Vector3(k, k, k));
    const add = (geo, c) => { const p = geo.getAttribute('position').count, rgb = new Float32Array(p * 3); color.set(c);
      for (let i = 0; i < p; i++) color.toArray(rgb, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); geo.applyMatrix4(m); parts.push(geo); };
    beast(add, kind, light);
    keeper(add, kind, light, by * z);
  }
  // Two antlered stags on tall pedestals where the Columbian Fountain's steps end, looking over the
  // water (plates 24, 27 and 28). Both places on the north side were read in plate 24; the south side repeats them.
  for (const side of [-1, 1]) for (const [a, r] of [[114.3, 30.9], [114.2, 44.6]]) {
    for (const [h, la, lr, y, c] of [[.34, 4.5, 3.1, -.04, 0xe2d8c3], [1.1, 4.1, 2.7, .3, STAFF], [.24, 4.5, 3.1, 1.4, PALE], [.16, 3.9, 2.5, 1.64, STAFF]]) block(a, side * r, h, la, lr, top + y, c);
    solids.push([[a - 2.25, side * r - 1.55], [a + 2.25, side * r - 1.55], [a + 2.25, side * r + 1.55], [a - 2.25, side * r + 1.55]]);
    const k = 1.28, at = ([u, y, w]) => { const [e, n] = frame.at(a + u * k, side * r + w * k); return [e, top + 1.8 + y * k, -n]; };
    stag({ full: !light, quad: (c, ...p) => g.quad(...p.map(at), c), x: -.1, h: 0, z: 0, facing: 1, kind: 'stag', turn: side * .25 });
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .78, metalness: .02 });
  confidence?.patch(material);
  const base = new THREE.Mesh(g.geometry(), material), figures = new THREE.Mesh(mergeGeometries(parts), material);
  base.name = 'context:fair:basin:pedestals'; figures.name = 'context:fair:basin:teams';
  for (const mesh of [base, figures]) { mesh.castShadow = !light; mesh.receiveShadow = true; }
  return { meshes: [base, figures], solids };
}
