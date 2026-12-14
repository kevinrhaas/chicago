// SPDX-License-Identifier: GPL-3.0-or-later
// The 1893 Official Guide (pp. 41–42, 166) describes 96 columns and a
// triumphal arch 20 feet above the promenade. The map supplies the two
// bearing lines. Their inner ends stop short of the mapped water channel.
import * as THREE from 'three';
import { addQuadriga } from './quadriga-1893.js';
import { addDedications } from './peristyle-inscriptions-1893.js';
import { addFigure } from './peristyle-figures-1893.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const stone = 0xf1e6d0;
const trim = 0xfff5de;
const shadow = 0xc5b293;
const recess = 0xab9b82;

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
  // Level the superstructure on the dry bank. The footing continues
  // down the channel slope beneath the inner ends of the two bases.
  const grades = [...north, ...south].map(([e, n]) => ground(e, n));
  const groundY = Math.max(...grades) - 0.08;
  const footing = groundY - Math.min(...grades) + 0.08;
  // The standard tips give the overall height in Flinn p. 166.
  // Account for the 8 cm sunk footing and the group above the coping.
  const cap = building.parts[0].height_m + 0.08 - 8.844;
  const attic = 29.7;
  const walk = attic - 20 * 0.3048 - 2; // promenade below the pierced parapet
  const upper = walk - 3.6;
  // Jambs, opening and attic measured against the 39-foot pedestal
  // in Official Views 12 and 13 and Jackson’s view from the south.
  const spring = 10.7;
  const crown = spring + radius;
  const pier = 10.5;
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

  // The bell flares into a square abacus above a tapered, fluted shaft.
  // Keep the taper of the 96 promenade supports for the shared staff finish.
  function shaft(x, z, base, top, r, count) {
    const h = top - base;
    add(new THREE.CylinderGeometry(r - h * 0.01452, r, h, count, 1, true),
      x, base + h / 2, z, stone);
    add(new THREE.CylinderGeometry(r + 0.12, r - h * 0.01452, 1.12, light ? 5 : 8, 1, true),
      x, top - 0.36, z, shadow);
    if (!light) box(x, top - 0.1, z, 2 * r + 0.34, 0.24, 2 * r + 0.34, trim);
  }

  // Plate 13 and Jackson show a dark round-headed doorway between two
  // ornaments on the inside of each pier. Represent its recess in the
  // masonry finish. Keep the trim inside the bank margins, clear of the 8 m channel.
  function innerPortal(side) {
    const edge = -side * Math.PI / 2;
    const arch = (r, lift, tint) => {
      const outline = new THREE.Shape();
      outline.moveTo(-r, 0);
      outline.lineTo(-r, 5.7);
      outline.absarc(0, 5.7, r, Math.PI, 0, true);
      outline.lineTo(r, 0);
      outline.closePath();
      add(new THREE.ShapeGeometry(outline, light ? 4 : 9).rotateY(edge),
        side * (radius - lift), 0, 0, tint);
    };
    if (!light) arch(1.88, 0.013, recess);
    if (!light) arch(1.71, 0.025, trim);
    arch(1.49, 0.039, 0x5e554a);
    if (light) return;
    const jamb = (z, y, width, height, tint) =>
      box(side * (radius - 0.052), y, z, 0.048, height, width, tint);
    jamb(0, 5.57, 2.93, 0.19, shadow);
    jamb(0, 2.77, 0.09, 5.52, 0x382e29);
    for (const s of [-1, 1]) {
      jamb(1.7 * s, 5.52, 0.53, 0.3, trim);
      jamb(3.82 * s, 5.78, 1.2, 2.24, shadow);
      add(new THREE.TorusGeometry(0.61, 0.105, 4, 12).scale(1, 1.36, 1).rotateY(edge),
        side * (radius - 0.085), 5.81, s * 3.82, trim);
    }
  }

  // Seen from the Basin, a winged figure stands above two seated figures
  // between the columns. The smaller reliefs recline along the archivolt.
  function pierGroup(side, x) {
    const limb = (a, b, r, end, tint = trim) => {
      const start = new THREE.Vector3(side * a[0], a[1], a[2]);
      const delta = new THREE.Vector3(side * b[0], b[1], b[2]).sub(start);
      const g = new THREE.CylinderGeometry(end, r, delta.length(), light ? 4 : 6);
      if (light) g.scale(1, 1, 0.81);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
      add(g, side * (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, tint);
    };
    const head = (u, y, z) => add(new THREE.IcosahedronGeometry(0.275, 1).scale(1,1.29,1.09),
      side * u, y, z, trim);
    box(x, 4.12, 6.47, 4.45, 1.13, 1.76, stone);
    box(x, 4.68, 6.52, 4.75, 0.19, 1.89, trim);
    const u = Math.abs(x);
    if (light) {
      limb([u,4.75,6.72], [u,6.38,6.71], 1.35, 0.9, stone);
      limb([u,6.35,6.63], [u,8.87,6.81], 0.64, 0.46);
      limb([u,8.85,6.79], [u,9.49,6.85], 0.34, 0.23);
      for (const s of [-1,1]) {
        limb([u,8.42,6.7], [u+s*1.48,10.28,6.3], 0.53, 0.09);
        limb([u+s*1.17,4.75,7.02], [u+s*1.52,6.05,7.21], 0.61, 0.42);
        limb([u+s*1.52,6.01,7.21], [u+s*1.52,6.62,7.21], 0.26, 0.21);
      }
      return;
    }
    // Contours measured from the front. Pull the skirt hem out into folds
    // and carry those folds through the hips, flattening above the waist.
    const robe = (center, z, rows) => {
      const g = new THREE.LatheGeometry(rows.map(([y,r]) => new THREE.Vector2(r,y)), 18);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const j = i % rows.length, a = Math.floor(i/rows.length) * Math.PI/9;
        const [,r,shift,pleat] = rows[j], width = r + Math.sin(6*a + j/2)*pleat;
        p.setXYZ(i, side*shift + width*Math.sin(a), p.getY(i), 0.82*width*Math.cos(a));
      }
      g.computeVertexNormals();
      add(g, side*center, 0, z, trim);
    };
    robe(u,6.76,[
      [4.7,1.13,0,0.09],[5.76,0.83,0.09,0.15],[6.21,0.75,0.11,0.11],
      [6.32,0.84,0.06,0.12],[6.98,0.43,0.14,0.09],[7.65,0.48,-0.18,0.05],
      [7.98,0.34,-0.16,0.035],[8.52,0.46,-0.1,0.05],[8.83,0.4,0,0.03],
      [8.94,0.17,-0.07,0],[9.12,0.17,-0.08,0]
    ]);
    head(u-0.12,9.17,6.87);
    add(new THREE.IcosahedronGeometry(0.67,1).scale(1,1.08,0.44),x,5.59,7.46,stone);
    add(new THREE.TorusGeometry(0.56,0.07,4,16),x,5.59,7.64,trim);
    for (const s of [-1, 1]) {
      const at = u + s * 1.21;
      robe(at,7.01,[
        [4.71,0.45,0,0.06],[5.23,0.53,0,0.045],[5.43,0.38,0.1*s,0.04],
        [5.8,0.49,0.2*s,0.03],[5.96,0.37,0.23*s,0.02],[6.08,0.16,0.23*s,0]
      ]);
      head(at+s*0.23,6.27,7.13);
      for (const k of [-0.22,0.22]) {
        const knee = [at+k-0.35*s,5.17+k,7.56];
        limb([at+k,5.05,6.79], knee, 0.26, 0.18, stone);
        const ankle = [at+k-0.16*s,4.21+k,7.61];
        limb(knee, ankle, 0.2, 0.115);
        limb(ankle, [ankle[0]-0.19*s,4.12+k,7.86], 0.13, 0.11);
        const bend = [at+k*2+s*0.2,5.44-k,7.37];
        limb([at+k+s*0.18,5.86,7.14], bend, 0.19, 0.137);
        limb(bend, [at+1.6*k-0.47*s,5.61-k,7.52], 0.138, 0.09);
      }
      const elbow = [u+s*0.78,8.65-s*0.26,7.02];
      limb([u+s*0.25,8.76,6.79], elbow, 0.2, 0.135);
      limb(elbow, [u+s*1.29,9.06-s*0.34,7.09], 0.14, 0.11);
      for (let i=0; i<5; i++) {
        limb([u+s*0.13,8.45-i*0.12,6.5],
          [u+s*(1.48-i*0.08),10.51-i*0.29,6.31], 0.22, 0.055, i%2 ? stone : trim);
      }
    }
    // Follow the shoulders of the arch. Keep the relief above the mouldings.
    const t = radius / 6.5;
    limb([7.48*t,14.61,6.18],[6.55*t,16.24,6.22],0.29,0.54,stone);
    limb([6.65*t,16.11,6.22],[5.66*t,17.76,6.25],0.42,0.47);
    limb([7.51*t,15.75,6.25],[6.4*t,16.85,6.29],0.12,0.29);
    limb([6.89*t,15.03,6.27],[6.22*t,16.11,6.35],0.11,0.25);
    head(5.37*t,18.14,6.34);
    for (let i=0; i<4; i++) {
      limb([5.83*t,17.39,6.24],[7.68*t,18.95-i*0.3,6.19],0.32,0.11);
      limb([6.52*t+i*0.16,16.23,6.41],[7.1*t+i*0.22,14.29+i*0.3,6.34],0.18,0.085);
    }
    limb([5.44*t,17.64,6.34],[3.95*t,18.31,6.31],0.2,0.12);
    limb([3.95*t,18.31,6.31],[1.26*t,18.86,6.28],0.085,0.052,stone);
  }

  // Light keeps the front of each tablet at its measured offset. Omit
  // the backs buried in the pier and the sides of the shallow reveals.
  function tablet(face, x, y, z, w, h, depth, color) {
    if (!light) return box(x, y, face * z, w, h, depth, color);
    const g = new THREE.PlaneGeometry(w, h);
    if (face < 0) g.rotateY(Math.PI);
    add(g, x, y, face * (z + depth / 2), color);
  }

  const lengths = [left.distanceTo(start), right.distanceTo(end)];
  // The present shoreline leaves unequal runs. Divide the guide's 96
  // shafts into two facing ranks, with similar spacing on the two banks.
  const first = Math.round(48 * (lengths[0] - pier) / (lengths[0] + lengths[1] - pier * 2));
  for (const [side, length, bays] of [[-1, lengths[0], first], [1, lengths[1], 48 - first]]) {
    const run = length - pier;
    const centreX = side * (radius + pier + run / 2);
    box(centreX, 0.65, 0, run, 1.3, 12, shadow);
    box(centreX, 1.43, 0, run, 0.3, 11.8, stone);
    box(centreX, upper + 1.45, 0, run, 2.9, 11.8, stone);
    box(centreX, upper + 0.18, 0, run, 0.36, 12.2, trim);
    box(centreX, walk - 0.91, 0, run, 0.5, 12.24, shadow);
    box(centreX, walk - 0.35, 0, run, 0.7, 12.5, trim);
    const pierX = side * (radius + pier / 2);
    box(pierX, (attic - footing) / 2, 0, pier, attic + footing, 12.2, stone);
    box(pierX, spring - 0.34, 0, pier, 0.68, 12.88, trim);
    box(pierX, 1.735, 0, pier - 0.04, 3.41, 12.6, stone);
    box(pierX, 3.44, 0, pier - 0.02, 0.38, 13, trim);
    box(pierX, walk - 0.33, 0, pier, 0.84, 13.08, trim);
    box(pierX, walk - 0.83, 0, pier, 0.22, 12.98, shadow);
    box(pierX, walk + 0.2, 0, pier, 0.37, 13.2, recess);

    innerPortal(side);
    pierGroup(side, pierX);

    // The facing rank in plate 12 has a figure over every other bay.
    // The Republic hides part of the north rank. Repeat the spacing.
    for (let i = 0; i < bays; i += 2) {
      const x = side * (radius + pier + run * (i + 0.5) / bays);
      addFigure(add, x, walk + 1.26, 5.25, i / 2 + (side < 0 ? 3 : 0), light);
    }
    // Plate 13 gives the paired engaged columns, tablet and dark line
    // beneath the parapet rail. The return towards the lake is inferred.
    for (const face of [-1, 1]) {
      box(centreX, walk + 1.14, face * 5.25, run, 0.24, 0.73, trim);
      if (light) box(centreX, walk + 0.5, face * 5.25, run, 1.04, 0.38, shadow);
      tablet(face, pierX, 14.1, 6.12, 4.15, 6.62, 0.11, shadow);
      tablet(face, pierX, 14.07, 6.18, 3.81, 6.29, 0.1, stone);
      box(pierX, 10.86, face * 6.26, 4.55, 0.22, 0.35, trim);
      if (!light) {
        add(new THREE.CylinderGeometry(0.86, 0.86, 0.32, 12).rotateX(Math.PI / 2),
          pierX, 17.48, face * 6.14, trim);
        add(new THREE.RingGeometry(0.54, 0.76, 12).rotateY(face > 0 ? 0 : Math.PI),
          pierX, 17.48, face * 6.31, shadow);
      }
      for (const edge of [-1, 1]) {
        shaft(pierX + edge * 3.48, face * 5.84, 3.56, walk - 1.20, 1.06, light ? 8 : 12);
      }
      for (let i = 0; i < bays; i++) {
        const x = side * (radius + pier + run * (i + 0.5) / bays);
        shaft(x, face * 4.8, 1.48, upper, 0.69, light ? 6 : 10);
        if (!light) {
          box(x, 1.8, face * 4.8, 1.62, 0.6, 1.62, trim);
          for (const dx of [-0.25, 0.25]) {
            add(new THREE.CylinderGeometry(0.12, 0.22, 1.08, 4, 1, true),
              x + dx * run / bays, walk + 0.51, face * 5.25, stone);
          }
          if (i % 2 === 0) box(x, walk + 0.72, face * 5.25, 0.64, 1.46, 0.83, trim);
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
  // Raised archivolt above the measured opening. On the soffit,
  // fit the ribs to the chords of the mesh so no part hangs in the air.
  const band = (inner, outer, depth, tint, z = 0) => {
    const profile = new THREE.Shape();
    for (const r of [inner, outer]) {
      for (let i = 0; i <= steps; i++) {
        const angle = Math.PI * (r === inner ? i : steps - i) / steps;
        const x = -(radius + r) * Math.cos(angle);
        const y = spring + (crown - spring + r) * Math.sin(angle);
        if (r === inner && !i) profile.moveTo(x, y);
        else profile.lineTo(x, y);
      }
    }
    profile.closePath();
    add(new THREE.ExtrudeGeometry(profile, { depth, bevelEnabled: false }), 0, 0, z - depth / 2, tint);
  };
  band(0.08, 1.12, 12.55, light ? trim : shadow);
  if (!light) band(0.15, 0.51, 12.8, trim);
  if (!light) band(0.89, 1.14, 12.72, trim);
  for (let i = 1; i < steps; i++) {
    const a = Math.PI * i / steps;
    box(-radius * Math.cos(a), spring + (crown - spring) * Math.sin(a), 0,
      0.24, 0.31, 12.17, trim);
  }
  for (const z of light ? [0] : [-3, 0, 3]) band(-0.12, 0.08, 0.26, trim, z);

  // Cornice, tablet surrounds and recessed panels of the central attic.
  const span = 2 * (radius + pier);
  for (const [h, w, depth, thickness, tint] of [
    [walk - 1.8, 0.1, 12.63, 0.48, shadow],
    [walk - 0.15, 0.5, 13.1, 0.27, trim],
    [attic - 5.88, 0.76, 13.34, 0.62, trim],
    [attic - 5.48, 0.2, 12.85, 0.19, recess],
    [attic - 0.6, 0.2, 12.76, 0.42, shadow],
    [attic - 0.21, 0.66, 13.12, 0.52, trim]
  ]) box(0, h, 0, span + w, thickness, depth, tint);
  for (const face of [-1, 1]) {
    box(0, crown + 0.84, face * 6.32, 1.38, 1.92, 0.49, trim);
    for (const offset of [-1, 0, 1]) {
      const w = offset ? 4.28 : 15.9, x = offset * 12.25;
      tablet(face, x, attic - 3, 6.14, w + 0.36, 3.85, 0.12, recess);
      tablet(face, x, attic - 3, 6.2, w, 3.5, 0.1, stone);
    }
    for (const x of [-15.76, -9, 9, 15.76]) {
      box(x, attic - 3.01, face * 6.21, 1.16, 4.66, 0.56, trim);
      box(x, attic - 5.27, face * 6.28, 1.56, 0.57, 0.98, stone);
    }
    if (!light) {
      for (let i = -36; i <= 36; i++) {
        box(i * 0.46, attic - 0.85, face * 6.32, 0.23, 0.32, 0.32, trim);
      }
    }
  }
  const width = 39 * 0.3048;
  box(0, attic + 0.32, 0, span - 3, 0.64, 11.92, stone);
  box(0, attic + 1.78, 0, 19.6, 2.45, 11.6, stone);
  box(0, attic + 3, 0, 19.85, 0.28, 11.97, trim);
  box(0, cap - 2.6, 0, width + 0.52, 0.3, width + 0.52, trim);
  box(0, cap - 1.33, 0, width, 2.66, width, stone);
  box(0, cap - 0.18, 0, width + 0.42, 0.36, width + 0.42, trim);
  if (!light) addDedications(add, attic);
  for (const [pose, x] of [-15.76, -9, 9, 15.76].entries()) {
    box(x, attic - 5.12, 6.75, 1.7, 0.4, 1.58, trim);
    addFigure(add, x, attic - 4.92, 6.94, pose, light);
  }
  addQuadriga(add, cap, light);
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
