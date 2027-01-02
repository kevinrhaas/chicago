// SPDX-License-Identifier: GPL-3.0-or-later
// The draft horse and the garlanded bull of the Court of Honor, as Official Views (1893), plates 12,
// 15, 16, 17 and 115, show them: used at the landings and on the Colonnade. Length, height and stance
// follow the plates; the modelling between them is ours.
import { skin, limb } from './peristyle-figures-1893.js';

const STAFF = 0xf1eadb, PALE = 0xfbf6ea, DUSK = 0xd6ccb8, LEAF = 0xb9ae97;

export function beast(add, kind, light) {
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
