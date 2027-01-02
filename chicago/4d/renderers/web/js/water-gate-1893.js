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

  // The blocks that close the arch's balustrade: a square field of relief, a broad cap, and a pier
  // carried down to the water, its second cap level with the quay's (Campbell, vol. 1, p. 316).
  function endBlock(x, y, line, sign) {
    const box = (dx, h, w, k, d, tint, out = 0) => add(new THREE.BoxGeometry(w, k, d), x + dx, h, line + sign * out, tint);
    box(0, y + 0.59, 1.24, 1.3, 0.66, staff);
    box(0, y + 1.3, 1.46, 0.13, 0.84, ivory); box(0, y + 0.03, 1.36, 0.16, 0.78, ivory);
    const low = -2.1, cap = 1.3;
    box(0, (low + y) / 2, 1.3, y - low, 0.7, staff);
    if (light) return;
    box(0, cap, 1.46, 0.14, 0.84, ivory); box(0, 0.2, 1.42, 0.12, 0.8, ivory);
    const face = sign * 0.33, at = (dx, h, d, w, k, t, tint = ivory, turn = 0) =>
      add(new THREE.SphereGeometry(1, 10, 6).scale(w, k, t).rotateZ(turn), x + dx, y + h, line + face + sign * d, tint);
    for (const [dx, h, w, k] of [[0, 0.3, 0.98, 0.05], [0, 1.0, 0.98, 0.05], [-0.47, 0.65, 0.05, 0.7], [0.47, 0.65, 0.05, 0.7]]) box(dx, y + h, w, k, 0.06, ivory, 0.34);
    // A shield between two fishes, with shells under it.
    at(0, 0.62, 0.02, 0.15, 0.2, 0.07);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) { const t = -0.5 + i * 0.62, r = 0.085 * (1 - i * 0.1); at(s * (0.33 - 0.1 * Math.cos(t)), 0.47 + i * 0.075, 0.02, r, r * 1.15, 0.055); }
      at(s * 0.3, 0.4, 0.02, 0.13, 0.05, 0.05, ivory, s * 0.4); at(s * 0.12, 0.38, 0.02, 0.11, 0.06, 0.05, ivory, -s * 0.3); at(s * 0.13, 0.9, 0.02, 0.12, 0.035, 0.04, ivory, s * 0.3);
    }
  }
  // An eagle with half-raised wings holds the crown of the arch on each face.
  function eagle(face, sign) {
    const part = (x, y, d, w, k, t, turn = 0, tint = ivory, rings = light ? 4 : 8) =>
      add(new THREE.SphereGeometry(1, light ? 5 : 10, rings).scale(w, k, t).rotateZ(turn), x, y, face + sign * d, tint);
    part(0, 1.3, 0.12, 0.2, 0.42, 0.2); part(0, 1.72, 0.24, 0.12, 0.15, 0.15); part(0.02, 1.66, 0.38, 0.045, 0.1, 0.08);
    part(0, 0.98, 0.08, 0.13, 0.17, 0.09, 0, staff);
    for (const s of [-1, 1]) {
      part(s * 0.25, 1.52, 0.06, 0.24, 0.13, 0.1, s * 0.75);
      const n = light ? 3 : 8;
      for (let i = 0; i < n; i++) { const t = i / (n - 1), l = 0.42 - 0.13 * t;
        part(s * (0.5 - 0.24 * t), 1.5 - 0.34 * t, 0.03 + 0.05 * t, 0.055 + (light ? 0.05 : 0), l, 0.035, s * (-0.16 + 0.34 * t), i % 2 ? staff : ivory); }
      if (!light) for (let i = 0; i < 5; i++) part(s * (0.42 - 0.07 * i), 1.6 - 0.05 * i, 0.1, 0.045, 0.19, 0.035, s * (0.05 + 0.12 * i), i % 2 ? ivory : staff);
      part(s * 0.1, 0.97, 0.17, 0.045, 0.11, 0.05, 0, staff);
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
          // Official Views 13 and Campbell's view from the gate agree: beyond the carved end blocks the
          // approach has a white coping, white posts with domed heads and two dark pipe rails.
          const side = Math.sign(a), from = side * 5.72, to = side * (halfLength - 0.16);
          beam(0, 0.16, 0.42, ivory);
          const run = Math.abs(to - from), posts = Math.round(run / 2.5);
          for (let j = 0; j <= posts; j++) {
            const x = from + (to - from) * j / posts, h = height(x);
            if (j) add(new THREE.LatheGeometry([[0.13, 0.12], [0.13, 0.26], [0.1, 0.3], [0.1, 0.9], [0.125, 0.92], [0.125, 0.98], [0.06, 1.06], [0, 1.08]]
              .map(([r, k]) => new THREE.Vector2(r, k)), light ? 4 : 10), x, h, line, ivory);
            if (j === posts) break;
            const u = from + (to - from) * (j + 1) / posts, k = height(u), l = Math.hypot(u - x, k - h);
            for (const at of [0.46, 0.84]) add(new THREE.CylinderGeometry(0.032, 0.032, l, light ? 3 : 7, 1, true).rotateZ(Math.atan2(k - h, u - x) - Math.PI / 2),
              (x + u) / 2, (h + k) / 2 + at, line, 0x3b352d);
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
        if (!inner && Math.abs(i) === 2) { endBlock(Math.sign(x) * 5, y, line, sign); continue; }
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
        if (!inner) continue;          // Campbell shows nothing on the blocks of the outer bridge
        add(new THREE.CylinderGeometry(0.036, 0.087, 0.82, 4, 1, true), x, y + 1.64, line, metal);
        add(new THREE.OctahedronGeometry(0.093), x, y + 2.09, line, brass);
      }
      if (light) continue;
      for (let j = -9; j <= 9; j++) {
        if (!j) continue;
        const x = j * 0.55;
        // Short projecting dentils below the coping.
        const y = height(x) - 0.26;
        const p = line + sign * 0.20, q = line + sign * (inner ? 0.29 : 0.4);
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
      if (!inner) { eagle(line + sign * 0.3, sign); continue; }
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
