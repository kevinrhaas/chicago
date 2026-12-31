// SPDX-License-Identifier: GPL-3.0-or-later
// Jackson's Water Gate and Peristyle and Official Views 13. The two map
// interruptions constrain the decks. Grades and the arch section are estimates.
import * as THREE from 'three';

export const outerBridge = { z: 30, halfWidth: 4.5, halfLength: 22, rail: 4.25 };
const bay = 1.3;
const crown = Array.from({ length: 9 }, (_, i) => (i - 4) * bay);
export const outerStations = [-outerBridge.halfLength, ...crown, outerBridge.halfLength];

// Interpolate the actual chords of the paving for pedestrian support.
export function crossingHeight(x, inner = false) {
  const u = Math.abs(x);
  if (!inner && u > 4 * bay) {
    return 0.08 + 1.66 * Math.max(0, outerBridge.halfLength - u) / (outerBridge.halfLength - 4 * bay);
  }
  const t = Math.min(inner ? 5 : 4, u / bay);
  const i = Math.floor(t);
  return 2 - (inner ? 0.52 / 25 : 0.26 / 16) * (i * i + (2 * i + 1) * (t - i));
}

export function addCrossings(add, light) {
  const ivory = 0xfff5df, staff = 0xeee0c7, shade = 0xc6b497;
  const metal = 0x63513b, brass = 0xcda363;
  const groups = new Map();
  function face(tint, a, b, c, d) {
    if (!groups.has(tint)) groups.set(tint, []);
    groups.get(tint).push(...a, ...b, ...c, ...d);
  }

  // Shear each rail section so its ends stay vertical on the slopes.
  function strip(a, b, z, r, bottom, top, tint, ends = false, paving = false) {
    const lo = z - r, hi = z + r;
    const A = [a, bottom(a), lo], B = [b, bottom(b), lo];
    const C = [b, top(b), lo], D = [a, top(a), lo];
    const E = [a, bottom(a), hi], F = [b, bottom(b), hi];
    const G = [b, top(b), hi], H = [a, top(a), hi];
    face(tint, E, F, G, H);
    face(tint, B, A, D, C);
    if (paving) {
      // A cooler walking course within the light coping and warmer margins.
      const cuts = [0, 0.055, 0.28, 0.72, 0.945, 1];
      const tones = [tint, 0xdbcdb5, 0xded4bf, 0xdbcdb5, tint];
      for (let i = 0; i < tones.length; i++) {
        const near = lo + 2 * r * cuts[i], far = lo + 2 * r * cuts[i + 1];
        face(tones[i], [a, top(a), far], [b, top(b), far], [b, top(b), near], [a, top(a), near]);
      }
    } else {
      face(tint, H, G, C, D);
    }
    face(tint, A, B, F, E);
    if (ends) {
      face(tint, A, E, H, D);
      face(tint, F, B, C, G);
    }
  }

  for (const inner of [false, true]) {
    const { z, halfWidth, halfLength, rail } = inner ?
      { z: 0, halfWidth: 2.7, halfLength: 6.5, rail: 2.45 } : outerBridge;
    const height = x => crossingHeight(x, inner);
    const soffit = x => 1.28 - 0.028 * x * x;
    const edge = 4 * bay;
    const stations = inner ? [-halfLength, ...crown, halfLength] : outerStations;
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1], b = stations[i];
      const arch = a >= -edge && b <= edge;
      const below = arch ? soffit : () => -2.1;
      strip(a, b, z, light ? halfWidth : halfWidth - 0.04, below, light ? height : x => height(x) - 0.12,
        arch ? (i % 2 ? staff : 0xe4d5ba) : shade, !arch);
      if (!light) strip(a, b, z, halfWidth, x => height(x) - 0.12, height, ivory, false, true);
      for (const sign of [-1, 1]) {
        const line = z + sign * rail;
        const beam = (base, depth, width, tint) => strip(a, b, line, width / 2,
          x => height(x) + base, x => height(x) + base + depth, tint, !arch);
        if (arch || inner) {
          beam(0.91, 0.19, 0.43, ivory);
          if (!light) beam(0, 0.18, 0.39, staff);
          // Fit five spindles clear of the newels in each 2.6 m interval.
          if (light || (arch && i % 2)) continue;
          const count = arch ? 5 : 2;
          for (let j = 0; j < count; j++) {
            const x = arch ? a + 0.46 + j * 0.42 : Math.sign(a) * (edge + 0.5 + j * 0.46);
            const profile = [[0.15, 0.105], [0.39, 0.172], [0.78, 0.066], [0.95, 0.125]];
            const geo = new THREE.LatheGeometry(profile.map(([h, r]) => new THREE.Vector2(r, h)), 3);
            add(geo, x, height(x), line, staff);
          }
        } else {
          // T-4615: the approaches carry the bridge's own balustrade down to the plaza
          // (Official Views, plate 13: a staff balustrade with pedestals rises with the
          // slope beside the arch). A thin metal pipe rail stood here (audit finding 93-28).
          beam(0.91, 0.19, 0.43, ivory);
          if (!light) beam(0, 0.18, 0.39, staff);
          const run = halfLength - edge, newels = Math.round(run / 2.8), side = Math.sign(a);
          for (let j = 1; j <= newels; j++) {
            const x = side * (edge + run * j / newels - (j === newels ? 0.21 : 0));
            add(new THREE.BoxGeometry(0.42, 1.04, 0.42), x, height(x) + 0.52, line, staff);
            if (!light) add(new THREE.BoxGeometry(0.5, 0.1, 0.5), x, height(x) + 1.14, line, ivory);
          }
          if (light) continue;
          const profile = [[0.15, 0.105], [0.39, 0.172], [0.78, 0.066], [0.95, 0.125]];
          const pitch = run / newels, spindles = 5;
          for (let j = 0; j < newels; j++) for (let k = 1; k <= spindles; k++) {
            const x = side * (edge + pitch * (j + k / (spindles + 1)));
            const geo = new THREE.LatheGeometry(profile.map(([h, r]) => new THREE.Vector2(r, h)), 3);
            add(geo, x, height(x), line, staff);
          }
        }
      }
    }

    for (const sign of [-1, 1]) {
      const line = z + sign * rail;
      const box = (x, y, w, h, depth, tint) =>
        add(new THREE.BoxGeometry(w, h, depth), x, y, line, tint);
      for (let i = -2; i <= 2; i++) {
        const x = i * 2 * bay, y = height(x);
        box(x, y + 0.565, 0.49, 1.19, 0.5, staff);
        if (light) continue;
        box(x, y + 1.19, 0.59, 0.1, 0.57, ivory);
        for (const side of [-1, 1]) {
          const panel = (w, h, d, tint) => {
            const p = line + d * side;
            face(tint, [x - w * side, y + 0.57 - h, p], [x + w * side, y + 0.57 - h, p],
              [x + w * side, y + 0.57 + h, p], [x - w * side, y + 0.57 + h, p]);
          };
          panel(0.17, 0.295, 0.256, shade);
          panel(0.13, 0.245, 0.264, ivory);
        }
        add(new THREE.CylinderGeometry(0.036, 0.087, 0.82, 4, 1, true), x, y + 1.64, line, metal);
        add(new THREE.OctahedronGeometry(0.093), x, y + 2.09, line, brass);
      }
      if (light) continue;
      for (let j = -9; j <= 9; j++) {
        if (!j) continue;
        const x = j * 0.55;
        // Short projecting dentils below the coping.
        const y = height(x) - 0.26;
        const p = line + sign * 0.20, q = line + sign * 0.29;
        const l = x - sign * 0.09, r = x + sign * 0.09;
        face(staff, [l, y, q], [r, y, q], [r, y + 0.16, q], [l, y + 0.16, q]);
        face(staff, [l, y, p], [l, y, q], [l, y + 0.16, q], [l, y + 0.16, p]);
        face(staff, [r, y, q], [r, y, p], [r, y + 0.16, p], [r, y + 0.16, q]);
        face(staff, [l, y, p], [r, y, p], [r, y, q], [l, y, q]);
        face(staff, [l, y + 0.16, q], [r, y + 0.16, q], [r, y + 0.16, p], [l, y + 0.16, p]);
        // The repeated joints in Jackson's view fan out from the arch.
        const joint = line + sign * 0.215;
        const foot = x * 0.974, low = soffit(foot) + 0.01, high = height(x) - 0.22;
        const w = sign * 0.012;
        face(shade, [foot - w, low, joint], [foot + w, low, joint],
          [x + w, high, joint], [x - w, high, joint]);
      }
      add(new THREE.CylinderGeometry(0.48, 0.28, 0.82, 4).rotateY(Math.PI / 4),
        0, 1.55, line + sign * 0.29, ivory);
      add(new THREE.OctahedronGeometry(0.16), 0, 1.58, line + sign * 0.55, shade);
    }
  }

  for (const [tint, coords] of groups) {
    const geo = new THREE.BufferGeometry();
    const count = coords.length / 3;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2 * count), 2));
    const indices = [];
    for (let i = 0; i < count; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    geo.setIndex(indices);
    geo.computeVertexNormals();
    add(geo, 0, 0, 0, tint);
  }
}
