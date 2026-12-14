import { applyFairFinish } from './fair-materials-1933.js';
/** 1933 Sky Ride. Two map anchors, one mesh and a clear span for passage.
 * The visitor guide gives 628 ft overall and a 200 ft ride level. Truss
 * proportions and observation decks follow the Kaufmann & Fabry view.
 * Crossed stays and the lattice over the tracks follow the profile in
 * the 1933 Official Guide, p. 120, credited to Robinson & Steinman.
 * Cable spacing, detailing and rocket car locations are illustrative. */
import * as THREE from 'three';

export function createCustom(building, ground, confidence, detail) {
  const light = detail === 'light';
  const [west, east] = building.parts.map(({ pts, height_m: height }) => {
    const e = pts.reduce((t, p) => t + p[0], 0) / pts.length;
    const n = pts.reduce((t, p) => t + p[1], 0) / pts.length;
    return { e, n, height, base: Math.min(...pts.map(([x, y]) => ground(x, y))) };
  });
  const span = Math.hypot(east.e - west.e, east.n - west.n);
  const de = (east.e - west.e) / span, dn = (east.n - west.n) / span;
  const positions = [], colors = [], color = new THREE.Color();
  const steel = 0x4a5662, pale = 0x98a3ae, cable = 0x373e47;
  const trim = 0xf4edd7, red = 0xb32f29, glass = 0x26405a;

  // Local axes along the ride, across it and up. Each strut has its own
  // cross-section, so the open steelwork stays visible from the lagoon.
  function face(p, i, j, k, l) {
    for (const id of [i, j, k, i, k, l]) {
      const { x, y, z } = p[id];
      positions.push(west.e + x * de - y * dn, z, -(west.n + x * dn + y * de));
      colors.push(color.r, color.g, color.b);
    }
  }
  function beam(a, b, width, depth, tint, ends = false) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const d = end.clone().sub(start).normalize();
    const u = (Math.abs(d.z) > .98 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1))
      .cross(d).normalize();
    const v = d.clone().cross(u).multiplyScalar(depth * .5);
    u.multiplyScalar(width * .5);
    const p = [];
    for (const c of [start, end]) {
      p.push(c.clone().sub(u).sub(v), c.clone().add(u).sub(v),
        c.clone().add(u).add(v), c.clone().sub(u).add(v));
    }
    color.setHex(tint);
    for (let i = 0; i < 4; i++) face(p, i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4);
    if (ends) {
      face(p, 0, 3, 2, 1);
      face(p, 4, 5, 6, 7);
    }
  }
  function box(x, y, z, length, width, height, tint) {
    beam([x - length / 2, y, z], [x + length / 2, y, z], width, height, tint, true);
  }

  const ride = 200 * .3048;
  function tower(x, { base, height }) {
    const crown = base + height;
    const ring = z => {
      const r = 1 - .19 * z / height;
      return [[-6.2, -9], [6.2, -9], [6.2, 9], [-6.2, 9]].map(([i, j]) => [x + i * r, j * r, base + z]);
    };
    box(x, 0, base + 2.6, 15.3, 23, 6.6, steel);
    box(x, 0, base + 6.1, 15.9, 23.6, .65, trim);
    box(x, 0, base + height / 2, 3.5, 3.7, height - 2, steel);
    const bays = light ? 9 : 12;
    const foot = ring(5), head = ring(height - 7);
    for (let i = 0; i < 4; i++) beam(foot[i], head[i], .8, .8, steel);
    for (let j = 0; j < bays; j++) {
      const lo = ring(5 + j * (height - 12) / bays);
      const hi = ring(5 + (j + 1) * (height - 12) / bays);
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) % 4;
        beam(lo[i], lo[k], .36, .5, pale);
        beam(lo[i], hi[k], .39, .4, steel);
        if (!light) beam(lo[k], hi[i], .33, .32, steel);
      }
    }
    box(x, 0, base + ride - 1.2, 24, 26, 2.4, steel);
    box(x, 0, base + ride + .15, 24.5, 26.5, .38, trim);
    box(x, 0, base + ride + 6.8, 23, 24, .55, pale);
    if (!light) for (const side of [-1, 1]) {
      for (let i = -4; i <= 4; i++) {
        box(x + i * 2.6, side * 11, base + ride + 3.5, .22, .22, 6.3, steel);
      }
    }
    box(x, 0, crown - 7.6, 15, 20, 1.7, pale);
    box(x, 0, crown - 5.6, 14.3, 19.3, 2.3, glass);
    box(x, 0, crown - 4.2, 15.1, 20.1, .65, trim);
    box(x, 0, crown - 3.6, 14.2, 19.2, .6, red);
    box(x, 0, crown - 1.65, 7.4, 8, 3.3, trim);
    if (!light) for (const side of [-1, 1]) {
      for (let i = -4; i <= 4; i++) {
        box(x + side * 7.17, i * 2.14, crown - 5.6, .2, .18, 2.3, trim);
        box(x + i * 1.57, side * 9.67, crown - 5.6, .18, .2, 2.3, trim);
      }
    }
  }
  tower(0, west);
  tower(span, east);

  function rocket(x, y, z, dir) {
    for (const s of [-1, 1]) {
      beam([x + s * 2.5, y, z], [x + s * 2, y, z - 1.4], .22, .2, steel);
    }
    box(x, y, z - 1.4, 8, 2.5, .38, trim);
    box(x, y, z - 2.4, 8.7, 2.65, 1.65, glass);
    box(x, y, z - 3.5, 9.1, 2.8, 1.05, red);
    box(x, y, z - 4.5, 8.2, 2.65, 1.05, glass);
    box(x, y, z - 5.2, 8.5, 2.8, .75, trim);
    beam([x + dir * 3.6, y, z - 2], [x + dir * 5.7, y, z - 3.8], 2.55, .8, red, true);
    beam([x - dir * 3.5, y, z - 4], [x - dir * 5.2, y, z - 1.5], .36, 1.45, red, true);
    if (!light) for (let j = -3; j <= 3; j++) box(x + j, y, z - 3.3, .12, 2.75, 3.8, trim);
  }
  for (const side of [-1, 1]) {
    const cableAt = t => [span * t, side * 5.5,
      west.base + (east.base - west.base) * t + ride + 6 - 4 * 3.6 * t * (1 - t)];
    const sections = light ? 12 : 24;
    for (let i = 0; i < sections; i++) {
      beam(cableAt(i / sections), cableAt((i + 1) / sections), .29, .29, cable);
    }
    // The two long diagonal stays meet over midspan. The smaller
    // crossed members below them taper toward the two stations.
    const westTop = west.base + west.height - 7;
    const eastTop = east.base + east.height - 7;
    const upperChord = t => {
      const [x, y] = cableAt(t);
      const fromWest = westTop + (east.base + ride + 6 - westTop) * t;
      const fromEast = west.base + ride + 6 + (eastTop - west.base - ride - 6) * t;
      return [x, y, Math.min(fromWest, fromEast)];
    };
    beam([0, side * 5.5, westTop], cableAt(1), .35, .35, steel);
    beam([span, side * 5.5, eastTop], cableAt(0), .35, .35, steel);
    const panels = light ? 12 : 20;
    for (let i = 0; i < panels; i++) {
      const t0 = i / panels, t1 = (i + 1) / panels;
      if (i > 0) beam(upperChord(t0), cableAt(t1), .21, .21, pale);
      if (i + 1 < panels) beam(upperChord(t1), cableAt(t0), .21, .21, pale);
    }
    for (const source of [0, 1]) {
      const start = [source * span, side * 5.5, source ? eastTop : westTop];
      for (const ratio of light ? [.10, .25, .40] : [.08, .11, .22, .25, .32, .39, .44]) {
        beam(start, upperChord(source ? 1 - ratio : ratio), .21, .21, steel);
      }
    }
    for (const t of side > 0 ? [.19, .58] : [.37, .81]) rocket(...cableAt(t), side);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
    new Float32Array(positions.length / 3).fill(1), 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .76 });
  applyFairFinish(geometry, material, building.id);
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:sky-ride-1933';
  mesh.castShadow = mesh.receiveShadow = true;
  return [mesh];
}
