// SPDX-License-Identifier: GPL-3.0-or-later
// Chicago Tribune, June 18, 1893. The wheel lies in the east/west plane,
// carried by one tapering tower on either side of a north/south axle.
// The cars hang vertically from their own pivots, even on the upper arc.
import * as THREE from 'three';

const foot = 0.3048;
const rim = 125 * foot;
const inside = rim - 40 * foot;
const axle = 140 * foot;
const cars = 36;
const step = 2 * Math.PI / cars;
const iron = 0x424346;
const dark = 0x303239;
const edge = 0x635950;
const ocher = 0xc68d4a;
const trim = 0xf6ddad;
const glass = 0x374756;
const side = 15 * foot;

export function createCustom(building, ground, confidence, detail) {
  const light = detail === 'light';
  const feet = building.parts.slice(0, 2).flatMap(part => part.pts);
  const e = feet.reduce((sum, p) => sum + p[0], 0) / feet.length;
  const n = feet.reduce((sum, p) => sum + p[1], 0) / feet.length;
  const base = Math.min(...feet.map(([x, y]) => ground(x, y)));
  const positions = [], colors = [], normals = [], indices = [];
  const unitBox = new THREE.BoxGeometry();
  const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, light ? 12 : 24);
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const rgb = new THREE.Color();
  const turn = new THREE.Quaternion();

  // One indexed, vertex-colored batch. Reuse the two primitives even in
  // Full, where the car mullions alone would otherwise need hundreds.
  function stamp(primitive, tint, x, y, z, w, h, d, rotation) {
    const offset = positions.length / 3;
    const { position, normal } = primitive.attributes;
    rgb.setHex(tint);
    for (let i = 0; i < position.count; i++) {
      v.set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d);
      if (rotation) v.applyQuaternion(rotation);
      positions.push(v.x + x, v.y + y, v.z + z);
      v.fromBufferAttribute(normal, i);
      if (rotation) v.applyQuaternion(rotation);
      normals.push(v.x, v.y, v.z);
      colors.push(rgb.r, rgb.g, rgb.b);
    }
    for (const i of primitive.index.array) indices.push(offset + i);
  }
  function box(x, y, z, w, h, d, tint) {
    stamp(unitBox, tint, x, y, z, w, h, d);
  }
  const span = new THREE.Vector3();
  function beam(a, b, section, tint = iron) {
    span.subVectors(b, a);
    const length = span.length();
    turn.setFromUnitVectors(up, span.normalize());
    stamp(unitBox, tint, (a.x+b.x)/2, (a.y+b.y)/2, (a.z+b.z)/2,
      section, length, section, turn);
  }
  function hub(z, diameter, depth, tint) {
    turn.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    stamp(drum, tint, 0, axle, z, diameter, depth, diameter, turn);
  }
  function point(angle, r, z) {
    return new THREE.Vector3(Math.sin(angle) * r, axle + Math.cos(angle) * r, z);
  }

  // The ground photograph and the colored Picturesque view show an
  // arched passage under the tower and flags above the axle bearings.
  // Span, panel divisions, cloth and matching treatment on the opposite
  // side are reconstructed. Stay within the existing tower footprints.
  function towerTrim(sign) {
    const z = sign * 6.35;
    box(0, axle + 1.95, z, 0.12, 5.9, 0.12, 0xddd1af);
    box(0, axle + 4.98, z, 0.19, 0.19, 0.19, ocher);
    // Striped flags with a dark canton. Dividing the cloth into facets
    // gives a wind-bent silhouette from the Midway as well as overhead.
    const cloth = [[0, 0], [-1.9, 0.26], [-3.3, 0.03], [-4.8, 0.45]];
    const band = 0.194;
    for (let j = 1; j < cloth.length; j++) {
      const [x0, dz0] = cloth[j - 1], [x1, dz1] = cloth[j];
      const section = Math.hypot(x1 - x0, dz1 - dz0);
      turn.setFromAxisAngle(up, Math.atan2(dz1 - dz0, x0 - x1));
      for (let stripe = 0; stripe < 13;) {
        const canton = j === 1 && stripe === 0;
        const size = canton ? 7 : 1;
        stamp(unitBox, canton ? 0x354970 : (stripe % 2 ? 0xf6edda : 0xa33835),
          (x0 + x1) / 2, axle + 4.7 - band * (stripe + size / 2), z + (dz0 + dz1) / 2,
          section + 0.008, band * size, 0.032, turn);
        stripe += size;
      }
    }
    const cover = 0x66817a;
    const steps = light ? 6 : 10;
    for (const direction of [-1, 1]) {
      const x = direction * 5.25;
      for (const d of [5.67, 11.2, 16.65]) {
        box(x, 1.31, sign * d, 0.22, 2.62, 0.22, dark);
      }
      box(x, 2.68, sign * 11.4, 0.34, 0.36, 12, edge);
      box(x, 0.59, sign * 11.4, 0.2, 1.18, 12, cover);
      box(x, 1.19, sign * 11.4, 0.29, 0.09, 12, trim);
    }
    const risers = light ? 4 : 8;
    for (let i = 0; i < risers; i++) {
      const rise = (i + 1) * 1.42 / risers;
      const run = 3.2 / risers;
      box(0, rise / 2, sign * (8.45 - run * (i + 0.5)), 9.9, rise, run, 0x886e50);
    }
    const arc = i => {
      const t = (i / steps - 0.5) * Math.PI;
      return new THREE.Vector3(5.25 * Math.sin(t), 2.74 + 2.56 * Math.cos(t), 11.4 * sign);
    };
    for (let i = 0; i < steps; i++) {
      const a = arc(i), b = arc(i + 1);
      turn.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(b.y - a.y, b.x - a.x));
      stamp(unitBox, cover, (a.x + b.x) / 2, (a.y + b.y) / 2, a.z,
        a.distanceTo(b) + 0.05, 0.14, 12, turn);
      stamp(unitBox, 0xb4bda9, (a.x + b.x) / 2, (a.y + b.y) / 2, 17.46 * sign,
        a.distanceTo(b) + 0.08, 0.56, 0.16, turn);
      if (!light) {
        beam(a.setZ(17.56 * sign), b.setZ(17.56 * sign), 0.08, edge);
        stamp(unitBox, dark, a.x, a.y, 17.57 * sign, 0.08, 0.62, 0.09, turn);
      }
    }
  }

  // The loading deck and exposed ironwork are reconstructed. The engine
  // below grade and the entrance queue are outside this exterior model.
  box(0, 0.65, 0, 36, 1.46, 10.5, 0x765b47);
  box(0, 1.38, 0, 36, 0.08, 10.5, 0xb99466);
  hub(0, 32 * foot / 12, 45 * foot, dark);
  for (const sign of [-1, 1]) {
    towerTrim(sign);
    hub(sign * side, 16 * foot, 0.68, iron);
    hub(sign * (side + 0.41), 12 * foot, 0.18, edge);
    hub(sign * 6.25, 10 * foot, 0.42, iron);

    function post(xSide, outer, t) {
      const half = THREE.MathUtils.lerp(25 * foot, 3 * foot, t);
      const spread = THREE.MathUtils.lerp(40 * foot, 6 * foot, t);
      return new THREE.Vector3(xSide * half, axle * t, sign * (5.25 + outer * spread));
    }
    for (const x of [-1, 1]) {
      for (const outer of [0, 1]) {
        const footPoint = post(x, outer, 0);
        box(footPoint.x, 0.5, footPoint.z, 1.54, 1.22, 1.54, 0x8f8778);
        beam(footPoint, post(x, outer, 1), 0.65, iron);
      }
    }
    const bays = light ? 4 : 7;
    for (let k = 0; k < bays; k++) {
      const bottom = k / bays, top = (k + 1) / bays;
      for (const inner of [0, 1]) {
        beam(post(-1, inner, top), post(1, inner, top), 0.31, edge);
        // Keep the boarding entrance and canopy clear of cross braces.
        if (k === 0) continue;
        beam(post(-1, inner, bottom), post(1, inner, top), 0.19, dark);
        if (!light) beam(post(1, inner, bottom), post(-1, inner, top), 0.19, dark);
      }
      for (const x of [-1, 1]) {
        beam(post(x, 0, top), post(x, 1, top), 0.31, edge);
        beam(post(x, 0, bottom), post(x, 1, top), 0.2, dark);
        if (!light) beam(post(x, 1, bottom), post(x, 0, top), 0.2, dark);
      }
    }
    box(0, axle, sign * 6.16, 2.44, 1.16, 1.83, dark);
  }

  for (let i = 0; i < cars; i++) {
    const angle = (i + 0.5) * step;
    const next = angle + step;
    for (const z of [-side, side]) {
      const outer = point(angle, rim, z);
      const inner = point(angle, inside, z);
      beam(outer, point(next, rim, z), 0.56, edge);
      beam(inner, point(next, inside, z), 0.38, iron);
      beam(inner, outer, 0.31);
      beam(inner, point(next, rim, z), 0.2);
      beam(point(angle, 2.2, z), inner, light ? 0.13 : 0.09, dark);
      if (!light) beam(point(angle + step, 2.2, z), inner, 0.09, dark);
    }
    beam(point(angle, rim, -side), point(angle, rim, side), 0.19, iron);
    beam(point(angle, inside, -side), point(angle, inside, side), 0.23, iron);
    if (!light) beam(point(angle, inside, -side), point(next, inside, side), 0.18);

    const { x, y } = point(angle, rim, 0);
    const w = 13 * foot, d = 27 * foot, h = 9 * foot;
    box(x, y - h + 0.43, 0, w, 0.86, d, ocher);
    box(x, y - 1.09, 0, w - 0.06, 1.57, d - 0.06, glass);
    box(x, y - 0.15, 0, w + 0.12, 0.32, d + 0.14, trim);
    for (const sign of [-1, 1]) {
      if (!light) {
        // Five glazed bays along each long side and a divided end window.
        for (let j = 0; j <= 5; j++) {
          box(x + sign * (w / 2 - 0.05), y - 1.09, (j / 5 - 0.5) * (d - 0.12),
            0.13, 1.59, 0.12, trim);
        }
        box(x, y - 1.09, sign * d / 2, 0.15, 1.57, 0.1, trim);
      } else {
        box(x + sign * w / 2, y - 1.09, 0, 0.15, 1.59, 0.19, trim);
      }
    }
  }

  unitBox.dispose();
  drum.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(positions.length / 3).fill(1), 1));
  geometry.setIndex(indices);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.67 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(e, base, -n);
  mesh.name = 'context:fair:ferris-wheel-1893';
  mesh.receiveShadow = true;
  return [mesh];
}
