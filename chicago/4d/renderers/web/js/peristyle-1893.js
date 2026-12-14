// SPDX-License-Identifier: GPL-3.0-or-later
// The 1893 Official Guide (pp. 41–42, 166) describes 96 columns and a
// triumphal arch 20 feet above the promenade. The map supplies the two
// bearing lines. Their inner ends stop short of the mapped water channel.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const stone = 0xf1e6d0;
const trim = 0xfff5de;
const shadow = 0xc5b293;
const recess = 0xbaa889;

export function createCustom(building, ground, confidence, detail) {
  const light = detail === 'light';
  const [north, south] = building.parts.map(part => part.pts);
  // Pairs 0/3 and 1/2 mark the two short ends. The plan runs from Music
  // Hall to the Casino. Track the real channel width, even on a re-trace.
  const midpoint = (a, b) => new THREE.Vector2((a[0] + b[0]) / 2, -(a[1] + b[1]) / 2);
  const start = midpoint(north[0], north[3]), end = midpoint(south[1], south[2]);
  const left = midpoint(north[1], north[2]), right = midpoint(south[0], south[3]);
  const along = end.clone().sub(start).normalize();
  const centre = left.clone().lerp(right, 0.5);
  const radius = right.clone().sub(left).dot(along) / 2;
  const groundY = Math.min(...[...north, ...south].map(([e, n]) => ground(e, n))) - 0.08;
  const cap = building.parts[0].height_m;
  const attic = cap - 4.8;
  const walk = attic - 20 * 0.3048;
  const upper = walk - 3.6;
  const spring = 9;
  const crown = attic - 3.1;
  const pier = 6.2;
  const pieces = [];

  function add(geo, x, y, z, tint) {
    const count = geo.getAttribute('position').count;
    if (!geo.index) geo.setIndex(Array.from({ length: count }, (_, i) => i));
    const rgb = new THREE.Color(tint), color = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(color, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geo.translate(x, y, z);
    pieces.push(geo);
  }
  function box(x, y, z, w, h, d, tint) {
    add(new THREE.BoxGeometry(w, h, d), x, y, z, tint);
  }

  const lengths = [left.distanceTo(start), right.distanceTo(end)];
  // The present shoreline leaves unequal runs. Divide the guide's 96
  // shafts into two facing ranks, with similar spacing on the two banks.
  const first = Math.round(48 * (lengths[0] - pier) / (lengths[0] + lengths[1] - pier * 2));
  for (const [side, length, bays] of [[-1, lengths[0], first], [1, lengths[1], 48 - first]]) {
    const centreX = side * (radius + length / 2);
    box(centreX, 0.65, 0, length, 1.3, 12, shadow);
    box(centreX, 1.43, 0, length, 0.3, 11.8, stone);
    box(centreX, upper + 1.45, 0, length, 2.9, 11.8, stone);
    box(centreX, upper + 0.26, 0, length, 0.3, 12.2, shadow);
    box(centreX, walk - 0.35, 0, length, 0.7, 12.5, trim);
    box(side * (radius + pier / 2), attic / 2, 0, pier, attic, 12.2, stone);
    for (const face of [-1, 1]) {
      box(centreX, walk + 0.52, face * 5.25, length, 1.04, 0.6, stone);
      const pierX = side * (radius + pier / 2);
      box(pierX, upper / 2 + 1.5, face * 6.12, 3.8, upper - 1, 0.15, recess);
      box(pierX, spring - 0.4, face * 6.23, pier + 0.24, 0.8, 0.44, trim);
      for (let i = 0; i < bays; i++) {
        const x = side * (radius + pier + (length - pier) * (i + 0.5) / bays);
        const z = face * 4.8;
        add(new THREE.CylinderGeometry(0.58, 0.82, upper - 1.48, light ? 6 : 10, 1, true),
          x, (upper + 1.48) / 2, z, stone);
        box(x, upper - 0.3, z, 1.96, 0.6, 1.96, trim);
        if (!light) {
          box(x, 1.95, z, 1.88, 0.86, 1.88, shadow);
          box(x, 2.42, z, 1.81, 0.16, 1.81, trim);
          box(x, walk + 0.62, face * 5.25, 0.79, 1.24, 0.85, trim);
        }
      }
    }
  }

  // Build only above the arch. Nothing solid crosses the water at eye level.
  const steps = light ? 16 : 32;
  const arc = new THREE.Shape();
  arc.moveTo(-radius, attic);
  for (let i = 0; i <= steps; i++) {
    const theta = Math.PI * i / steps;
    arc.lineTo(-radius * Math.cos(theta), spring + (crown - spring) * Math.sin(theta));
  }
  arc.lineTo(radius, attic);
  arc.closePath();
  add(new THREE.ExtrudeGeometry(arc, { depth: 12.2, bevelEnabled: false }), 0, 0, -6.1, stone);
  const span = 2 * (radius + pier);
  box(0, attic - 1.6, 0, span, 0.36, 12.6, shadow);
  box(0, attic - 0.4, 0, span + 0.82, 0.8, 13.2, trim);
  box(0, attic + 0.62, 0, span - 1, 1.24, 11.6, stone);
  box(0, attic + 1.78, 0, span * 0.52, 1.2, 11.4, stone);
  // The quadriga itself is not represented on this 39-foot pedestal.
  const width = 39 * 0.3048;
  box(0, cap - 1.33, 0, width, 2.66, width, stone);
  box(0, cap - 0.18, 0, width + 0.42, 0.36, width + 0.42, trim);
  const geo = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  geo.rotateY(-Math.atan2(along.y, along.x));
  geo.translate(centre.x, groundY, centre.y);
  const count = geo.getAttribute('position').count;
  geo.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'context:fair:peristyle-1893';
  mesh.receiveShadow = true;
  return [mesh];
}
