import { applyFairFinish } from './fair-materials-1933.js';
import { smoothRuns } from './smooth-normals.js';
/** The 1933 concrete horseshoe. Sanborn image 1 supplies the outline, heights and
 * colonnade limits. Rows, entrances, piers, colors and shadow gaps are reconstructed.
 * One opaque batch. The pitch stays open all the way to the north end. */
import * as THREE from 'three';

export function createCustom(building, ground, confidence, detail) {
  const [bowl, ...colonnades] = building.parts;
  const light = detail === 'light';
  const position = [], color = [], paint = new THREE.Color();
  const shafts = []; // T-4447: column runs shaded round (smooth-normals.js)
  const stone = 0xd4cab6, lightStone = 0xeee5d1, baseStone = 0xb9ab95;
  const trim = 0xc1b7a3, shade = 0x4a4741, under = 0x817665;
  const rise = Math.min(...bowl.pts.map(([e, n]) => ground(e, n)));
  const floor = -1.2;
  const mix = ([e, n], [f, m], k) => [e + (f - e) * k, n + (m - n) * k];
  const len = ([e, n], [f, m]) => Math.hypot(f - e, m - n);

  function vertex([e, n], y, tint) {
    position.push(e, rise + y, -n);
    paint.setHex(tint).toArray(color, color.length);
  }
  // In local east/north, a counterclockwise roof faces upward.
  function lid(a, b, c, d, y, tint) {
    vertex(a, y, tint); vertex(b, y, tint); vertex(c, y, tint);
    vertex(a, y, tint); vertex(c, y, tint); vertex(d, y, tint);
  }
  function wall(a, b, bottom, top, tint) {
    vertex(a, bottom, tint); vertex(b, bottom, tint); vertex(b, top, tint);
    vertex(a, bottom, tint); vertex(b, top, tint); vertex(a, top, tint);
  }
  function box([a, b, c, d], bottom, top, tint, cap = tint) {
    lid(a, b, c, d, top, cap);
    wall(a, b, bottom, top, tint); wall(b, c, bottom, top, tint);
    wall(c, d, bottom, top, tint); wall(d, a, bottom, top, tint);
  }

  // One straight run of the outer wall, seen from outside on the right of a -> b:
  // a dark entrance and a recessed upper opening in each bay of about 8.5 m, a
  // pier between bays, a plinth and a string course. All reconstructed
  // (BURNHAM.md). T-4591 carries them under the colonnades, whose base was one
  // blank face 116 m long, and gives a phone the piers too.
  function arcade(a, b) {
    const length = len(a, b), bays = Math.max(1, Math.round(length / 8.5));
    const side = (u, offset) => {
      const [e, n] = mix(a, b, u);
      return [e + (b[1] - a[1]) * offset / length, n - (b[0] - a[0]) * offset / length];
    };
    for (let k = 0; k < bays; ++k) {
      const l = (k + .18) / bays, r = (k + .82) / bays;
      // Deep shade in the entrances, so the concrete's grain does not carry across them.
      wall(side(l, .065), side(r, .065), floor, 4.5, 0x24221f);
      wall(side(l, .065), side(r, .065), 6.8, 9.2, shade);
      // A lintel over the entrance and a sill under the upper opening catch the light.
      wall(side(l - .02, .1), side(r + .02, .1), 4.5, 4.86, lightStone);
      wall(side(l, .1), side(r, .1), 6.52, 6.8, trim);
      const p = (k + .06) / bays;
      box([side(k / bays, .26), side(p, .26), side(p, -.15), side(k / bays, -.15)],
        floor, top - 1.4, lightStone);
    }
    box([side(0, .16), side(1, .16), side(1, -.05), side(0, -.05)], floor, 1.05, baseStone, trim);
    if (!light) box([side(0, .11), side(1, .11), side(1, -.05), side(0, -.05)], 5.5, 5.74, lightStone);
  }
  const middle = bowl.pts.reduce(([x, y], [e, n]) => [x + e / bowl.pts.length, y + n / bowl.pts.length], [0, 0]);

  // The trace begins at the outer NE corner, then runs along the inside
  // of the bowl, then back along the outside. Pair corresponding stations.
  const half = bowl.pts.length / 2;
  const inside = bowl.pts.slice(1, half + 1);
  const outside = [bowl.pts[0], ...bowl.pts.slice(half + 1).reverse()];
  const levels = light ? 7 : 15;
  const top = bowl.height_m;
  for (let j = 1; j < half; ++j) {
    const from = k => mix(inside[j - 1], outside[j - 1], k);
    const to = k => mix(inside[j], outside[j], k);
    let bottom = floor;
    for (let row = 0; row < levels; ++row) {
      const lo = row / levels, hi = (row + 1) / levels;
      const y = 1.219 + (top - 1.219) * row / (levels - 1);
      wall(from(lo), to(lo), bottom, y, row === 0 ? stone : under);
      lid(from(lo), to(lo), to(hi), from(hi), y, row % 2 ? baseStone : trim);
      if (j === 1) wall(from(hi), from(lo), floor, y, stone);
      if (j === half - 1) wall(to(lo), to(hi), floor, y, stone);
      bottom = y;
    }
    // Rear of the stands. The upper rim is separated by a narrow reveal.
    const a = to(1), b = from(1);
    wall(a, b, floor, top - 1.4, stone);
    wall(a, b, top - 1.4, top - 1, under);
    wall(a, b, top - 1, top, lightStone);
    arcade(a, b);
  }
  for (const { pts: [a, b, c, d], height_m: height } of colonnades) {
    const at = (u, v) => mix(mix(a, d, u), mix(b, c, u), v);
    const block = (l, r, front, back, base, y, tint) =>
      box([at(l, front), at(l, back), at(r, back), at(r, front)], base, y, tint);
    block(0, 1, 0, 1, floor, top, baseStone);
    // The long face away from the pitch is the stadium's outer wall here.
    const outer = len(mix(a, d, .5), middle) > len(mix(b, c, .5), middle) ? [d, a] : [b, c];
    const [p, q] = outer, mid = mix(p, q, .5);
    const right = [(q[1] - p[1]), -(q[0] - p[0])];
    const out = right[0] * (mid[0] - middle[0]) + right[1] * (mid[1] - middle[1]) > 0;
    arcade(out ? p : q, out ? q : p);
    block(0, 1, 0, 1, top, top + .6, lightStone);
    block(0, 1, 0, 1, height - 1.8, height - .72, stone);
    block(-.004, 1.004, -.02, 1.02, height - .72, height - .52, under);
    block(-.006, 1.006, -.032, 1.032, height - .52, height, lightStone);
    for (const [l, r] of [[0, .065], [.935, 1]]) {
      block(l, r, 0, 1, top + .6, height - 1.8, stone);
      block(l - .002, r + .002, -.01, 1.01, height - 2.35, height - 1.8, lightStone);
    }
    // Open paired ranks of tapered shafts, with the sky visible between them.
    const columns = Math.round(len(a, d) * .87 / 4.1);
    // T-4447: round shafts, eight sides on a phone and twelve on a desktop
    // (were five and eight), shaded smooth below.
    const sides = light ? 8 : 12;
    for (const v of [.10, .90]) for (let i = 0; i < columns; i++) {
      const u = .065 + (i + .5) * .87 / columns;
      const [e, n] = at(u, v);
      const base = top + .6, cap = height - 2.2;
      const foot = r => Array.from({ length: sides }, (_, j) =>
        [e + r * Math.cos(2 * Math.PI * j / sides), n + r * Math.sin(2 * Math.PI * j / sides)]);
      const lower = foot(.83), upper = foot(.68);
      shafts.push([position.length / 3, position.length / 3 + sides * 6, 50]);
      for (let j = 0; j < sides; ++j) {
        const k = (j + 1) % sides;
        vertex(lower[j], base, lightStone); vertex(lower[k], base, lightStone);
        vertex(upper[k], cap, lightStone); vertex(lower[j], base, lightStone);
        vertex(upper[k], cap, lightStone); vertex(upper[j], cap, lightStone);
      }
      block(u - .009, u + .009, v - .05, v + .05, cap, cap + .4, lightStone);
      if (!light) block(u - .009, u + .009, v - .05, v + .05, base, base + .43, stone);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(position.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  smoothRuns(geometry,[[0,geometry.getAttribute('position').count,32],...shafts]); // T-4447: round parts shade smooth
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 });
  applyFairFinish(geometry, material, building.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:soldier-field-1933';
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}
