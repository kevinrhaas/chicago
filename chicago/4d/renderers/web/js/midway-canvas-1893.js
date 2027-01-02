// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * midway-canvas-1893.js — two white marquees and a boarded kiosk on the Midway before the Persian
 * concession (1893).
 *
 * Official Views of the World's Columbian Exposition, plate 91, shows them past the Ferris Wheel's
 * east tower: two long canvas roofs side by side on posts, arched at the ends, with people and dark
 * counters under them, and a round boarded kiosk with a white domed cap and a white sign in front of
 * the Moorish Palace. Their places come from the plate's solved camera; what was sold there, the
 * counters and the sign's words are not known, so the sign is left blank.
 */
import * as THREE from 'three';

const TENTS = [[3257.2, 3269.4], [3275.4, 3287.6]], SOUTH = -11106.2, NORTH = -11100.7, EAVE = 2.55, CROWN = 4.35;
const KIOSK = { e: 3277.5, n: -11117.6, r: 1.6 };

export function midwayCanvas(record, datum, bottom, api) {
  const { light, strip, vertex, ground, addService } = api, base = (e, n) => ground?.(e, n) ?? datum;
  const p = [], c = [], tint = new THREE.Color();
  const tri = (hex, ...q) => { tint.set(hex); for (const o of [q, [q[0], q[2], q[1]]]) for (const [e, y, n] of o) { p.push(e, y, -n); c.push(tint.r, tint.g, tint.b); } };
  const quad = (hex, a, b, d, e) => { tri(hex, a, b, d); tri(hex, a, d, e); };
  const post = (e, n, r, y0, y1, hex) => { const q = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => [e + x, n + y]); q.forEach((a, i) => strip(a, q[(i + 1) % 4], y0, y1, hex)); };
  const box = (e0, e1, n0, n1, y0, y1, hex) => {
    const q = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]]; q.forEach((a, i) => strip(a, q[(i + 1) % 4], y0, y1, hex));
    for (const i of [0, 1, 2, 0, 2, 3]) vertex(q[i], y1, hex);
  };
  for (const [W, E] of TENTS) {
    const y = base((W + E) / 2, (SOUTH + NORTH) / 2), M = (SOUTH + NORTH) / 2, H = (NORTH - SOUTH) / 2;
    const bays = 5, rows = light ? 4 : 10, cuts = light ? 1 : 3;
    // the roof's section across: a round arch from eave to eave, sagging a little between the hoops
    const at = (x, k) => {
      const t = -1 + 2 * k / rows, bay = (x - W) / (E - W) * bays, sag = .1 * Math.sin(Math.PI * (bay % 1)) * (1 - t * t);
      return [x, y + EAVE + (CROWN - EAVE) * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.2)) - sag, M + H * t];
    };
    for (let i = 0; i < bays * cuts; i++) for (let k = 0; k < rows; k++) {
      const a = W + (E - W) * i / (bays * cuts), b = W + (E - W) * (i + 1) / (bays * cuts);
      quad((i + k) % 7 === 3 ? '#ebe5d8' : '#f3eee3', at(a, k), at(b, k), at(b, k + 1), at(a, k + 1));
    }
    for (const n of [SOUTH, NORTH]) {                       // a scalloped hem along each eave
      const m = light ? 5 : 30;
      for (let i = 0; i < m; i++) { const a = W + (E - W) * i / m, b = W + (E - W) * (i + 1) / m, q = (a + b) / 2; tri('#e4dccb', [a, y + EAVE + .01, n], [b, y + EAVE + .01, n], [q, y + EAVE - .24, n]); }
    }
    for (const x of [W, E]) for (let k = 0; k < rows; k++) {  // striped canvas in the arch of each end
      const a = at(x, k), b = at(x, k + 1); quad(k % 2 ? '#cfc4ae' : '#ece5d6', [x, y + EAVE, a[2]], [x, y + EAVE, b[2]], b, a);
    }
    for (let i = 0; i <= bays; i++) for (const n of [SOUTH + .08, NORTH - .08]) post(Math.min(E - .06, Math.max(W + .06, W + (E - W) * i / bays)), n, .05, y, y + EAVE + .02, '#8b7a61');
    // trestle counters down the middle, left open at the ends
    for (const [a, b] of [[W + 1.6, M0(W, E) - .7], [M0(W, E) + .7, E - 1.6]]) {
      box(a, b, M - .38, M + .38, y + .86, y + .93, '#8f7b5f'); box(a + .1, b - .1, M - .3, M + .3, y, y + .86, '#6d5c48');
    }
  }
  { // the kiosk: upright boards, a dark louvred band, a white dome and a blank white sign
    const { e, n, r } = KIOSK, y = base(e, n), m = light ? 10 : 20;
    const ring = (q, h) => Array.from({ length: m + 1 }, (_, i) => [e + q * Math.cos(2 * Math.PI * i / m), h, n + q * Math.sin(2 * Math.PI * i / m)]);
    const rows = [[r, 0, '#7d6a53'], [r, 2.35, '#5b4c3d'], [r + .16, 2.4, '#5b4c3d'], [r + .16, 2.52, '#5b4c3d'], [r - .55, 2.6, '#37302a'], [r - .55, 3.02, '#f1ece0'], [r - .3, 3.04, '#f1ece0'], [r - .42, 3.4, '#f1ece0'], [r - .85, 3.66, '#f1ece0'], [0.02, 3.76, null]];
    for (let j = 0; j + 1 < rows.length; j++) {
      const a = ring(rows[j][0], y + rows[j][1]), b = ring(rows[j + 1][0], y + rows[j + 1][1]);
      for (let i = 0; i < m; i++) {
        if (rows[j][2] === '#f1ece0') quad('#f1ece0', a[i], a[i + 1], b[i + 1], b[i]);
        else strip([a[i][0], a[i][2]], [a[i + 1][0], a[i + 1][2]], a[i][1], b[i][1], j === 0 && i % 2 ? '#75634d' : rows[j][2], [b[i + 1][0], b[i + 1][2]], [b[i][0], b[i][2]]);
      }
    }
    const s = n - r - .03; quad('#f1ece0', [e - 1, y + 1.3, s], [e + 1, y + 1.3, s], [e + 1, y + 1.78, s], [e - 1, y + 1.78, s]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3).fill(1), 1)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94, metalness: 0 }));
  mesh.name = 'context:fair:midway-canvas'; mesh.castShadow = mesh.receiveShadow = true;
  addService({ stops: [], cars: () => [], waitFor() {}, hold() {}, update() {} }, [mesh]);
}
const M0 = (a, b) => (a + b) / 2;
