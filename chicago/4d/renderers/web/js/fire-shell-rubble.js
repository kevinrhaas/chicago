// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fire-shell-rubble.js — T-4149: what fell off a named shell lies at its foot while the fire burns.
 *
 * The owner's 1871 walk, 2026-12-11 (Crosby's Opera House at three, a whole black front); the
 * acceptance: "A building whose burning_by time has passed shows as a smoking ruin with fallen
 * pieces". A named structure whose walls stand (city-fire.js namedPlan, fate walls_stand) is
 * broken off part way once it has burned half an hour or so; the stone and brick of its tops lies
 * along its walls in the street and against them: rough stones, sooted, thickest at the wall and
 * thinning out to a couple of metres off, a seeded few to each metre of front. Drawn for the
 * broken shells nearest the eye, within its tier's count (RUBBLE_CAP); none before the fire, none
 * of a shell standing whole.
 *
 * Reconstructed (L-1871-collapse-3891): the photographs of the days after show the brick and
 * stone of the broken walls lying in the streets before them (Andreas vol. 2 plates); how much,
 * and where each stone lies, is a seeded choice.
 */
import * as THREE from 'three';
import { hash01 } from './fire-map.js';

/** Stones drawn at most, by detail tier (a phone keeps the nearest shells' fronts). */
export const RUBBLE_CAP = Object.freeze({ full: 1100, balanced: 700, light: 320 });
/** Stones to a metre of front, and how far out from the wall they lie (m). */
export const PER_M = 0.75;
export const OUT_M = 2.4;
/** The eye moved this far (m) since the stones were laid out: the nearest shells again. */
const RELAY_M = 60;
const SOOT = [0.085, 0.072, 0.062];

/**
 * The stones of one shell: [{ x, y, z, s, h, yaw, k }] in world metres (three's frame: z is
 * south), along the four faces of its footprint box { x0, x1, z0, z1 } at ground `y`, seeded by `key`.
 */
export function stonesOf(key, box, y) {
  const out = [];
  const faces = [
    { a: [box.x0, box.z0], b: [box.x1, box.z0], o: [0, -1] },
    { a: [box.x1, box.z0], b: [box.x1, box.z1], o: [1, 0] },
    { a: [box.x1, box.z1], b: [box.x0, box.z1], o: [0, 1] },
    { a: [box.x0, box.z1], b: [box.x0, box.z0], o: [-1, 0] },
  ];
  faces.forEach((f, fi) => {
    const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    const n = Math.max(3, Math.min(60, Math.round(L * PER_M)));
    for (let i = 0; i < n; i++) {
      const r = (s) => hash01(`${key}:rubble:${fi}:${i}:${s}`);
      const t = (i + r('t')) / n;
      // Thickest at the wall: the square of a uniform draw puts most of them close in.
      const out1 = 0.15 + OUT_M * r('o') * r('o2');
      const s = 0.35 + 0.8 * r('s') * (1 - 0.5 * out1 / OUT_M);
      out.push({ x: f.a[0] + (f.b[0] - f.a[0]) * t + f.o[0] * out1, z: f.a[1] + (f.b[1] - f.a[1]) * t + f.o[1] * out1,
        y, s, h: s * (0.45 + 0.3 * r('h')), yaw: r('y') * Math.PI * 2, k: 0.7 + 0.6 * r('k') });
    }
  });
  return out;
}

export function createShellRubble({ parent, tier = () => 'full' } = {}) {
  let mesh = null, laidAt = null, dirty = false, cap = 0;
  const shells = new Map();   // key -> stones
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  function build() {
    cap = RUBBLE_CAP[tier()] ?? RUBBLE_CAP.full;
    const rock = new THREE.IcosahedronGeometry(0.5, 0);
    const pos = rock.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const k = 0.75 + 0.45 * hash01(`shell-rock:${Math.round(pos.getX(i) * 100)}:${Math.round(pos.getY(i) * 100)}:${Math.round(pos.getZ(i) * 100)}`);
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
    }
    rock.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, metalness: 0, flatShading: true });
    mat.name = 'fire_shell_rubble';
    mesh = new THREE.InstancedMesh(rock, mat, cap);
    mesh.name = 'fire-shell-rubble'; mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    parent?.add?.(mesh);
  }
  /** Lay out the nearest shells' stones about `eye` (a world Vector3), within the cap. */
  function layout(eye) {
    if (!mesh) build();
    const list = [...shells.values()].map((v) => ({ v, d: Math.hypot(v.cx - eye.x, v.cz - eye.z) })).sort((a, b) => a.d - b.d);
    let n = 0;
    for (const { v } of list) {
      if (n + v.stones.length > cap) continue;
      for (const st of v.stones) {
        q.setFromAxisAngle(up, st.yaw);
        mesh.setMatrixAt(n, m4.compose(p.set(st.x, st.y + st.h * 0.3, st.z), q, s3.set(st.s, st.h, st.s * 0.85)));
        c.setRGB(SOOT[0] * st.k, SOOT[1] * st.k, SOOT[2] * st.k);
        mesh.setColorAt(n, c);
        n++;
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    laidAt = eye.clone(); dirty = false;
  }
  return {
    /** A shell broken (`on`) or standing again: `box` its footprint { x0, x1, z0, z1 }, `y` its ground. */
    set(key, on, box = null, y = 0) {
      if (on && !shells.has(key) && box) { shells.set(key, { cx: (box.x0 + box.x1) / 2, cz: (box.z0 + box.z1) / 2, stones: stonesOf(key, box, y) }); dirty = true; }
      else if (!on && shells.delete(key)) dirty = true;
    },
    clear() { if (shells.size) { shells.clear(); dirty = true; } if (mesh) mesh.count = 0; },
    update(eye) {
      if (!eye || !Number.isFinite(eye.x)) return;
      if (!dirty && (!shells.size || (laidAt && Math.hypot(eye.x - laidAt.x, eye.z - laidAt.z) < RELAY_M))) return;
      layout(eye);
    },
    get count() { return mesh?.count ?? 0; },
    get shells() { return shells.size; },
    dispose() { mesh?.removeFromParent(); mesh?.geometry.dispose(); mesh?.material.dispose(); mesh = null; shells.clear(); },
  };
}
