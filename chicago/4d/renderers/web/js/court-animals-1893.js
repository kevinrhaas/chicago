// SPDX-License-Identifier: GPL-3.0-or-later
// The beasts and keepers beside the Grand Basin's landings: two draft horses with their drivers
// before Manufactures, two bulls led by gowned women before Agriculture (Official Views, 1893,
// plates 12, 15, 16, 17 and 115). Every one stands across the quay and looks over the water.
// Length, height, stance and keeper follow the plates; the modelling between them is ours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skin, limb } from './peristyle-figures-1893.js';
import { sculpture } from './basin-mesh.js';

const STAFF = 0xf1eadb, PALE = 0xfbf6ea, DUSK = 0xd6ccb8, LEAF = 0xb9ae97;

function beast(add, kind, light) {
  const n = light ? 6 : 16, slim = light ? 4 : 9, sub = light ? 1 : 3;
  // Sections along the body: [forward, height, half height, half width].
  const body = (rows, color = STAFF, sides = n) => add(skin(rows.map(([u, v, h, w]) => [[u, v, 0], [0, h, 0], [0, 0, w]]), sides, { sub, dome: .6, poles: light ? 1 : 3 }), color);
  const run = (pts, r, color = STAFF, sides = slim, options = {}) => add(limb(pts, r, sides, { sub: light ? 1 : 2, dome: .6, poles: 1, ...options }), color);
  const ring = (pts, r, color, sides = light ? 3 : 7) => run([...pts, pts[0]], Array(pts.length + 1).fill(r), color, sides, { dome: 0, sub: light ? 1 : 2 });
  const hoop = (u, v, h, w, r, lean, color) => { const m = light ? 8 : 18; ring(Array.from({ length: m }, (_, i) => { const t = 2 * Math.PI * i / m;
    return [u + lean * Math.cos(t), v + h * Math.cos(t), w * Math.sin(t)]; }), r, color); };
  const leg = (front, k, step) => {
    const w = .36 * k, s = kind === 'horse' ? 1 : .93, pts = front
      ? [[.98, 2.15, w * .9], [1.02, 1.45, w], [1.06 + step * .5, 1.02, w], [1.02 + step, .5, w], [1.03 + step, .3, w], [1.1 + step, .12, w], [1.12 + step, .02, w]]
      : [[-1.5, 2.3, w * .62], [-1.34, 1.72, w * .95], [-1.72 - step * .5, 1.06, w], [-1.64 - step, .5, w], [-1.6 - step, .3, w], [-1.52 - step, .12, w], [-1.5 - step, .02, w]];
    run(pts.map(([u, v, d]) => [u, v * s, d]), front ? [.4, .24, .175, .115, .14, .19, .215] : [.46, .37, .18, .125, .145, .19, .215]);
  };
  for (const k of [-1, 1]) { leg(true, k, .14 * k); leg(false, k, .16 * k); }
  if (kind === 'horse') {
    body([[-2.08, 2.38, .2, .2], [-1.96, 2.38, .56, .5], [-1.55, 2.38, .78, .76], [-.9, 2.3, .74, .7], [-.2, 2.2, .76, .74], [.5, 2.25, .84, .74], [1.02, 2.38, .86, .64], [1.38, 2.42, .58, .46], [1.52, 2.44, .3, .26]]);
    add(skin([[[.78, 2.72, 0], [.5, -.5, 0], [0, 0, .44]], [[1.22, 3.14, 0], [.45, -.36, 0], [0, 0, .33]], [[1.62, 3.5, 0], [.33, -.26, 0], [0, 0, .24]], [[1.92, 3.7, 0], [.24, -.2, 0], [0, 0, .19]]], n, { sub, dome: .5, poles: 1 }), STAFF);
    add(skin([[[1.9, 3.76, 0], [.18, .16, 0], [0, 0, .17]], [[2.16, 3.44, 0], [.27, .2, 0], [0, 0, .2]], [[2.36, 3.06, 0], [.2, .13, 0], [0, 0, .155]], [[2.47, 2.74, 0], [.165, .09, 0], [0, 0, .14]], [[2.5, 2.58, 0], [.12, .06, 0], [0, 0, .11]]], n, { sub, dome: .7, poles: light ? 1 : 3 }), STAFF);
    // Mane, tail tied up, ears and the working harness of plate 16.
    run([[2.02, 3.98, 0], [1.68, 3.9, 0], [1.24, 3.58, 0], [.82, 3.2, 0], [.55, 3.04, 0]], [.05, .13, .16, .14, .05], DUSK, light ? 4 : 8);
    run([[-2.02, 2.85, 0], [-2.3, 2.72, 0], [-2.42, 2.2, 0], [-2.36, 1.72, 0], [-2.3, 1.55, 0]], [.12, .2, .25, .2, .06], DUSK);
    for (const k of [-1, 1]) run([[1.9, 3.88, .11 * k], [1.95, 4.06, .15 * k], [1.99, 4.2, .15 * k]], [.055, .06, .012], STAFF, light ? 3 : 6);
    hoop(.98, 2.72, .76, .6, .12, -.34, PALE);
    if (!light) {
      hoop(.2, 2.23, .84, .8, .045, 0, DUSK); hoop(-.9, 2.3, .78, .74, .045, 0, DUSK);
      for (const k of [-1, 1]) { run([[.9, 2.35, .72 * k], [-.2, 2.2, .79 * k], [-1.5, 2.25, .82 * k], [-2.06, 2.3, .42 * k]], [.05, .05, .05, .05], DUSK, 5);
        run([[2.42, 2.86, .16 * k], [2.2, 3.35, .215 * k], [1.95, 3.82, .18 * k]], [.022, .022, .022], DUSK, 5);
        run([[-1.2, 2.24, .82 * k], [-1.1, 1.6, .84 * k], [-1.18, 1.25, .8 * k]], [.035, .035, .035], DUSK, 5); }
      run([[2.42, 2.86, .16], [2.56, 2.82, 0], [2.42, 2.86, -.16]], [.022, .022, .022], DUSK, 5);
    }
  } else {
    body([[-2.12, 2.42, .16, .16], [-1.98, 2.32, .52, .5], [-1.5, 2.2, .74, .74], [-.8, 2.05, .8, .82], [0, 1.96, .88, .84], [.7, 2.06, .98, .78], [1.2, 2.22, .86, .6], [1.52, 2.32, .46, .38]]);
    add(skin([[[.95, 2.5, 0], [.28, -.74, 0], [0, 0, .5]], [[1.45, 2.68, 0], [.16, -.6, 0], [0, 0, .4]], [[1.9, 2.84, 0], [.08, -.4, 0], [0, 0, .3]], [[2.08, 2.88, 0], [.05, -.3, 0], [0, 0, .25]]], n, { sub, dome: .5, poles: 1 }), STAFF);
    add(skin([[[1.94, 3, 0], [.05, .27, 0], [0, 0, .26]], [[2.24, 2.9, 0], [.1, .33, 0], [0, 0, .28]], [[2.56, 2.7, 0], [.1, .25, 0], [0, 0, .2]], [[2.82, 2.53, 0], [.08, .2, 0], [0, 0, .18]], [[2.94, 2.47, 0], [.05, .13, 0], [0, 0, .13]]], n, { sub, dome: .6, poles: light ? 1 : 3 }), STAFF);
    run([[1.98, 2.34, 0], [1.7, 1.95, 0], [1.42, 1.72, 0], [1.1, 1.6, 0]], [.05, .16, .2, .06], STAFF, slim, { flat: .4 });
    for (const k of [-1, 1]) {
      run([[2, 3.16, .18 * k], [2.02, 3.26, .44 * k], [2.14, 3.42, .6 * k], [2.24, 3.56, .6 * k]], [.085, .075, .05, .01], PALE, light ? 3 : 7);
      run([[1.96, 3.02, .24 * k], [1.9, 2.98, .46 * k], [1.86, 2.9, .62 * k]], [.05, .1, .015], STAFF, light ? 3 : 6, { flat: .5 });
    }
    run([[-1.72, 2.84, 0], [-2.02, 2.8, 0], [-2.24, 2.5, .02], [-2.34, 1.9, .05], [-2.34, 1.1, .08], [-2.36, .72, .08], [-2.36, .45, .08]], [.1, .12, .1, .065, .055, .12, .03], STAFF, light ? 4 : 7);
    // A thick garland of fruit and leaves hangs round the shoulders (plate 12).
    hoop(.78, 2.18, .98, .84, .1, .2, LEAF);
    if (!light) for (let i = 0; i < 30; i++) { const t = 2 * Math.PI * i / 30, u = .78 + .2 * Math.cos(t) + .05 * (i % 3 - 1);
      const c = [u, 2.18 + 1.02 * Math.cos(t), .88 * Math.sin(t)]; add(skin([[[c[0], c[1] - .08, c[2]], [.1, 0, 0], [0, 0, .1]], [[c[0], c[1] + .08, c[2]], [.1, 0, 0], [0, 0, .1]]], 6, { dome: .8, poles: 1 }), i % 2 ? LEAF : DUSK); }
  }
}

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
export function courtTeam(frame, plan, top, light, confidence, stag) {
  const g = sculpture(), parts = [], solids = [], turn = -(frame.bearing - 90) * Math.PI / 180;
  const block = (a, r, h, la, lr, y, c) => { const [e, n] = frame.at(a, r); g.box([e, y + h / 2, -n], [la, h, lr], c, turn); };
  const color = new THREE.Color();
  for (const side of [-1, 1]) for (const a of plan.teams) {
    const kind = side < 0 ? 'horse' : 'bull', r = side * 51.15, base = top;
    for (const [h, la, lr, y, c] of [[.34, 4, 8, 0, 0xe2d8c3], [.16, 3.8, 7.8, .34, STAFF], [.62, 3.45, 7.45, .5, 0xe9e0cd], [.2, 3.75, 7.75, 1.12, PALE], [.24, 3.1, 6.9, 1.32, STAFF]]) block(a, r, h, la, lr, base + y, c);
    solids.push([[a - 2, r - 4], [a + 2, r - 4], [a + 2, r + 4], [a - 2, r + 4]]);
    // Local forward is toward the water; the keeper walks on the side away from the landing.
    const [e, n] = frame.at(a, r), f = frame.at(a, r - side), s = frame.at(a + 1, r), m = new THREE.Matrix4();
    m.makeBasis(new THREE.Vector3(f[0] - e, 0, n - f[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3().crossVectors(new THREE.Vector3(f[0] - e, 0, n - f[1]), new THREE.Vector3(0, 1, 0)));
    m.setPosition(e, base + 1.56, -n);
    const z = new THREE.Vector3().setFromMatrixColumn(m, 2).dot(new THREE.Vector3(s[0] - e, 0, n - s[1])) > 0 ? 1 : -1;
    const add = (geo, c) => { const p = geo.getAttribute('position').count, rgb = new Float32Array(p * 3); color.set(c);
      for (let i = 0; i < p; i++) color.toArray(rgb, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); geo.applyMatrix4(m); parts.push(geo); };
    beast(add, kind, light);
    keeper(add, kind, light, kind === 'horse' ? -z : (a === plan.teams[0] ? -z : z));
  }
  // Two stags stand at each end of the Columbian Fountain's steps (plate 24).
  for (const side of [-1, 1]) for (const [a, r] of side < 0 ? [[120.6, -30.6], [132, -41.5]] : [[115.8, 30.6], [128.2, 45.5]]) {
    block(a, r, .3, 3.9, 2.5, top - .02, 0xe2d8c3); block(a, r, .95, 3.5, 2.1, top + .28, STAFF); block(a, r, .2, 3.8, 2.4, top + 1.23, PALE);
    solids.push([[a - 1.95, r - 1.25], [a + 1.95, r - 1.25], [a + 1.95, r + 1.25], [a - 1.95, r + 1.25]]);
    const at = ([u, y, w]) => { const [e, n] = frame.at(a + u, r + w); return [e, y, -n]; };
    stag({ full: !light, quad: (c, ...p) => g.quad(...p.map(at), c), x: -.1, h: top + 1.43, z: 0, facing: 1, kind: 'stag', turn: side * .25 });
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .78, metalness: .02 });
  confidence?.patch(material);
  const base = new THREE.Mesh(g.geometry(), material), figures = new THREE.Mesh(mergeGeometries(parts), material);
  base.name = 'context:fair:basin:pedestals'; figures.name = 'context:fair:basin:teams';
  for (const mesh of [base, figures]) { mesh.castShadow = !light; mesh.receiveShadow = true; }
  return { meshes: [base, figures], solids };
}
