// SPDX-License-Identifier: GPL-3.0-or-later
// Flinn, Official Guide, pp. 43–45. The drawing on p. 44 supplies the
// subdivisions. Measurements come from the registered context record.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const quarter = Math.PI / 2;
const plaster = 0xefe4ce;
const trim = 0xfff7e3;
const cornice = 0xc8b69b;
const glazing = 0x394046;
const recess = 0x252627;
const gilt = 0xd49b39;
const highlight = 0xffdc87;
const bronze = 0x97703c;

export function createAdministrationBuilding(spec, ground, confidence, detail) {
  const light = detail === 'light';
  const dimensions = spec.dimensions_m;
  const half = spec.span_m / 2;
  const wing = dimensions.pavilion;
  const core = dimensions.rotunda / 2;
  const parapet = dimensions.lower_stage;
  const terrace = parapet + dimensions.upper_stage;
  const spring = terrace + dimensions.drum_height;
  const radius = dimensions.dome_diameter / 2;
  const crown = dimensions.total_height;
  const pieces = [];
  // The four elevations repeat. Build once in local metres, facing +Z,
  // and turn each face about the rotunda. A common batch keeps one draw.
  let turn = 0;
  function add(geometry, color, x, y, z) {
    geometry.translate(x, y, z);
    geometry.rotateY(turn);
    const count = geometry.getAttribute('position').count;
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(geometry);
  }
  function block(x, y, z, w, h, d, color) {
    add(new THREE.BoxGeometry(w, h, d), color, x, y, z);
  }
  function cylinder(x, y, z, r, h, color, segments = 8) {
    add(new THREE.CylinderGeometry(r, r, h, segments), color, x, y, z);
  }
  function arch(x, base, z, width, height, entrance = false) {
    const r = width / 2;
    const straight = height - r;
    const mid = base + straight / 2;
    const top = base + straight;
    const frame = entrance ? 0.65 : 0.32;
    const divisions = light ? 8 : 16;
    const glass = entrance ? recess : glazing;
    block(x, mid, z, width, straight, 0.12, glass);
    add(new THREE.CircleGeometry(r, divisions, 0, Math.PI), glass, x, top, z + 0.06);
    add(new THREE.RingGeometry(r, r + frame, divisions, 1, 0, Math.PI), trim, x, top, z + 0.09);
    for (const side of [-1, 1]) {
      block(x + side * (r + frame / 2), mid, z, frame, straight, 0.38, trim);
    }
    block(x, top, z + 0.1, width, 0.24, 0.12, cornice);
    if (!light || entrance) {
      for (const fraction of [-0.5, 0, 0.5]) {
        const h = straight + r * Math.sqrt(1 - fraction * fraction);
        block(x + r * fraction, base + h / 2, z + 0.11, 0.14, h, 0.12, cornice);
      }
      block(x, mid, z + 0.1, width, 0.16, 0.1, cornice);
    }
  }

  block(0, parapet / 2, 0, 2 * core, parapet, 2 * core, plaster);
  const rotunda = core - dimensions.colonnade_depth;
  block(0, (parapet + terrace) / 2, 0, rotunda * 2, terrace - parapet, rotunda * 2, glazing);
  block(0, terrace - 1.5, 0, 2 * core, 3, 2 * core, plaster);
  block(0, terrace - 2.7, 0, 2 * core + 1, 0.45, 2 * core + 1, cornice);
  block(0, terrace, 0, 2 * core + 0.6, 0.55, 2 * core + 0.6, trim);

  for (let face = 0; face < 4; face++) {
    turn = face * quarter;
    const center = half - wing / 2;
    // One corner pavilion per turn, with a continuous course below its attic.
    block(center, parapet / 2, center, wing, parapet, wing, plaster);
    block(center, 1.4, center, wing + 0.4, 2.8, wing + 0.4, cornice);
    block(center, parapet - 1.1, center, wing + 1.2, 0.7, wing + 1.2, trim);
    block(center, parapet - 1.75, center, wing + 0.8, 0.6, wing + 0.8, cornice);
    for (const side of [-1, 1]) {
      const x = side * center;
      for (const offset of [-4.7, 4.7]) {
        arch(x + offset, 3.1, half + 0.08, 7.32, 13.4);
        block(x + offset, 2.95, half + 0.23, 8.1, 0.35, 0.5, trim);
      }
      for (const offset of [-10.55, 0, 10.55]) {
        block(x + offset, 10.25, half + 0.25, 1.16, 14.9, 0.55, trim);
        block(x + offset, parapet + 1.15, half - 0.5, 1.5, 2.3, 1.5, plaster);
      }
      block(x, parapet + 1.7, half - 0.55, wing, 0.36, 0.9, trim);
      if (!light) {
        for (let post = -9; post <= 9; post++) {
          block(x + post * 1.08, parapet + 0.8, half - 0.55, 0.38, 1.6, 0.45, plaster);
        }
      }
      // The narrow returns of the bay look into the entrance recess.
      turn += side * -quarter;
      arch(side * (half + core) / 2, 3.1, -(half - wing) + 0.08, 7.32, 13.4);
      turn = face * quarter;
    }

    arch(0, 0.28, core + 0.08, dimensions.entrance, dimensions.entrance, true);
    for (const side of [-1, 1]) {
      const x = side * 10.35;
      cylinder(x, 9.1, core + 0.55, 0.91, 16.6, trim, 12);
      block(x, 17.3, core + 0.55, 2.6, 1.25, 2.6, trim);
      block(x, 0.72, core + 0.55, 2.55, 1.45, 2.55, cornice);
    }
    block(0, 18.35, core + 0.8, half, 1, 2.3, trim);
    // The second order stands clear of its dark backing.
    const colonnadeBase = terrace - 3 - dimensions.column_height;
    block(0, (colonnadeBase + parapet) / 2, core - 2.9, core * 2, colonnadeBase - parapet, 6, plaster);
    block(0, colonnadeBase, core - 2.9, core * 2, 0.6, 6.8, trim);
    for (let i = -4; i <= 4; i++) {
      const x = i * 4.75;
      cylinder(x, colonnadeBase + dimensions.column_height / 2, core - 1.2,
        dimensions.column_diameter / 2, dimensions.column_height, trim, light ? 6 : 10);
      block(x, terrace - 3.5, core - 1.2, 1.9, 1, 1.9, trim);
      block(x, colonnadeBase + 0.5, core - 1.2, 1.65, 1, 1.65, cornice);
    }
    for (const side of [-1, 1]) {
      block(side * (core - 2.45), (terrace + colonnadeBase - 3) / 2, core - 2.45,
        4.9, dimensions.column_height, 4.9, plaster);
    }
  }

  // A paneled drum and flaring gold ribs. The crown is truncated in the guide.
  turn = 0;
  const sides = 32;
  cylinder(0, (terrace + spring) / 2, 0, radius + 1.4, dimensions.drum_height, plaster, sides);
  cylinder(0, spring - 0.6, 0, radius + 1.9, 1.2, cornice, sides);
  cylinder(0, spring, 0, radius + 1.65, 0.6, trim, sides);
  const domeHeight = crown - spring - 1.5;
  const bands = light ? 6 : 12;
  const profile = [];
  for (let band = 0; band <= bands; band++) {
    const angle = 1.35 * band / bands;
    profile.push(new THREE.Vector2(radius * Math.cos(angle), domeHeight * Math.sin(angle) / Math.sin(1.35)));
  }
  add(new THREE.LatheGeometry(profile, sides), gilt, 0, spring, 0);
  for (let rib = 0; rib < sides; rib++) {
    turn = rib * 2 * Math.PI / sides;
    const path = profile.map(point => new THREE.Vector3(0, point.y, point.x));
    const curve = new THREE.CatmullRomCurve3(path);
    add(new THREE.TubeGeometry(curve, bands, rib % 4 === 0 ? 0.38 : 0.19, 5), highlight, 0, spring, 0);
    turn += Math.PI / sides;
    const y = (spring + terrace) / 2;
    const z = (radius + 1.4) * Math.cos(Math.PI / sides);
    block(0, y, z, 3.35, 4.3, 0.3, cornice);
    add(new THREE.CircleGeometry(1.05, 10), bronze, 0, y, z + 0.18);
    add(new THREE.RingGeometry(1.05, 1.32, 10), trim, 0, y, z + 0.2);
  }
  cylinder(0, crown - 1.2, 0, radius * 0.25, 0.7, bronze, sides);
  cylinder(0, crown - 0.5, 0, radius * 0.24, 1, highlight, sides);

  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  const count = geometry.getAttribute('position').count;
  // Reconstructed exterior on the confidence channel, separately from its
  // attested building identity. No textures or additional render passes.
  geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'context:fair:administration-building-1893';
  mesh.rotation.y = -THREE.MathUtils.degToRad(spec.bearing_deg);
  const base = Math.min(...spec.footprints[0].pts.map(([e, n]) => ground(e, n)));
  mesh.position.set(spec.e, base - 0.04, -spec.n);
  mesh.receiveShadow = true;
  return [mesh];
}
