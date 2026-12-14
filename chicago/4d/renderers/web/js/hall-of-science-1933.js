/** Paul Cret's Hall of Science. The plan and heights come from the fair context
 * compiler. See docs/RESEARCH/worlds-fairs/1933/HALL-OF-SCIENCE.md for the
 * distinction between mapped walls and the relief suggested by the photographs.
 * A single opaque mesh keeps the same silhouette in Full and Light. */
import * as THREE from 'three';

const ivory = 0xf9efdb, stone = 0xc8bda9, roof = 0xb1aa99;
const red = 0xbf4333, blue = 0x356185, dark = 0x253749, steel = 0x719197;

export function createHallOfScience(spec, ground, confidence, detail) {
  const positions = [], colors = [];
  const color = new THREE.Color();
  const light = detail === 'light';

  function vertex([e, n], y, tint) {
    positions.push(e, y, -n);
    color.setHex(tint).toArray(colors, colors.length);
  }

  // Counterclockwise in ENU. Omit buried floors and triangulate re-entrant roofs.
  function prism(points, bottom, top, wall, cap = wall) {
    const path = points.map(([e, n]) => new THREE.Vector2(e, n));
    const pts = THREE.ShapeUtils.isClockWise(path) ? points.slice().reverse() : points;
    const triangles = pts.length === 4 && wall === cap
      ? [[0, 1, 2], [2, 3, 0]]
      : THREE.ShapeUtils.triangulateShape(pts.map(([e, n]) => new THREE.Vector2(e, n)), []);
    for (const triangle of triangles) for (const i of triangle) vertex(pts[i], top, cap);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      vertex(a, bottom, wall); vertex(b, bottom, wall); vertex(b, top, wall);
      vertex(a, bottom, wall); vertex(b, top, wall); vertex(a, top, wall);
    }
  }

  // Local coordinates along a facade and outward, relative to its midpoint.
  function facade([e0, n0], [e1, n1]) {
    const length = Math.hypot(e1 - e0, n1 - n0);
    const de = (e1 - e0) / length, dn = (n1 - n0) / length;
    const xy = (x, d) => [(e0 + e1) / 2 + x * de + d * dn, (n0 + n1) / 2 + x * dn - d * de];
    const block = (x, width, d, depth, base, top, tint) => {
      const l = x - width / 2, r = x + width / 2;
      prism([xy(l, d), xy(r, d), xy(r, d - depth), xy(l, d - depth)], base, top, tint);
    };
    return { length, block };
  }

  function carillon(pts, base, height) {
    const shaft = base + height * .77;
    const bell = base + height * .84;
    prism(pts, base - 1, shaft, stone, roof);
    for (let i = 0; i < 4; i++) {
      const { block, length } = facade(pts[(i + 1) % 4], pts[i]);
      const w = length * .5;
      block(0, length, .08, .2, base + 8, shaft, dark);
      for (let j = -3; j <= 3; j++) {
        block(j * w * .22, .77, .68, .76, base + 8, shaft + .32, ivory);
      }
      // Full-height corner blades continue above the recessed belfry.
      block(w - .93, 1.86, .76, 1.6, base + 8, bell + 1.1, ivory);
      block(0, length, 1, 2.1, bell, bell + .42, ivory);
    }
    const e = (pts[0][0] + pts[2][0]) / 2, n = (pts[0][1] + pts[2][1]) / 2;
    const center = facade([e - 1, n], [e + 1, n]).block;
    const layer = (size, start, end, tint) =>
      center(0, size, size / 2, size, base + height * start, base + height * end, tint);
    layer(7.2, .77, .84, dark);
    layer(10.4, .84, .85, ivory);
    layer(5.8, .85, .925, stone);
    for (const h of [.86, .887, .914]) layer(7.6, h, h + .01, ivory);
    layer(.72, .925, 1, steel);
    layer(2, .97, .98, ivory);
  }

  function sides(part, base, top) {
    const { id, pts } = part;
    for (let i = 0; i < pts.length; i++) {
      // The outer wall readings on the plate run clockwise.
      const { length, block } = facade(pts[(i + 1) % pts.length], pts[i]);
      if (length < 4) continue;
      const wing = id === 'north' || id === 'south';
      const east = id === 'court' || id === 'great_hall' || id === 'west' || (wing && i < 2);
      const accent = east ? red : blue;
      block(0, length, .12, .2, base - .2, base + .6, stone);
      block(0, length, .18, .26, top - .42, top, ivory);
      if (length < 9) continue;
      block(0, length, .09, .15, top - 1.12, top - .42, accent);
      if (id === 'great_hall' || id === 'west') {
        // Stepped vertical relief on the high wall behind the court.
        const count = Math.floor(length / 5);
        for (let j = 0; j < count; j++) {
          const x = (j + .5 - count / 2) * length / count;
          block(x, 2.5, .32, .42, base + 4, top - 1.12, red);
          block(x, .47, .48, .28, base + 4, top - 1.12, ivory);
          if (!light) for (let k = 0; k < 3; k++) {
            const y = top - 1.5 - k * 2.4;
            block(x - .58, .44, .52, .3, y - 1.33, y, ivory);
            block(x + .58, .44, .52, .3, y - 1.74, y - .41, ivory);
          }
        }
      } else {
        // Doors are dark painted recesses. The model is exterior only.
        const count = Math.max(1, Math.floor(length / 18));
        for (let j = 0; j < count; j++) {
          const x = (j + .5 - count / 2) * length / count;
          block(x, 5.5, .13, .23, base - .2, base + 3.05, dark);
          block(x, 6.2, .67, .75, base + 3.05, base + 3.36, accent);
          if (!light) for (let k = -1; k <= 1; k++) {
            block(x + k * 1.3, .12, .21, .13, base - .12, base + 3.05, steel);
          }
        }
      }
    }
  }

  for (const part of spec.footprints) {
    const { pts, id, height_m } = part;
    const base = Math.min(...pts.map(([e, n]) => ground(e, n)));
    const top = base + height_m;
    if (id === 'tower') {
      carillon(pts, base, height_m);
    } else if (id.startsWith('ring_')) {
      const deck = base + spec.terrace_height_m;
      prism(pts, base - 1, deck, ivory, stone);
      if (height_m > spec.terrace_height_m) {
        // The southern half of the ring forms the concave north entrance.
        const [a, b] = pts;
        const { block, length } = facade(b, a);
        block(0, length + .1, 2.6, 2.65, deck, top - 2.6, blue);
        block(0, 1.26, 6, 4.4, deck, top, ivory);
        block(0, .34, 6.18, .22, deck, top - .3, steel);
      }
    } else {
      const ramp = id.includes('ramp') || id === 'terrace_base';
      prism(pts, base - 1, top, ramp ? stone : ivory, roof);
      if (!ramp) sides(part, base, top);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:hall-of-science-1933';
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}
