// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * island-lamps-1893.js — T-4441: the Wooded Island's incandescent lamp posts and their coloured globes.
 *
 * Kevin, 2026-12-19 ("Keep going", on what NIGHT.md left out: "the Wooded Island's 130 coloured globes").
 * Barrett, Electricity at the Columbian Exposition (1894), p. 8: the island was reserved for an exhibit of
 * outside incandescent lighting and lit by Siemens & Halske with 130 lamps of 25 candle-power; 101 posts
 * "set at an average distance of thirty feet apart in main paths"; the other 29 lamps stand on the same posts
 * along the island's lesser paths (where they burned is not said; Kevin, 2026-12-20). Each post had "an ornamental triangular
 * base eighteen inches high, in which was fitted a wooden column about 5 ft. 6 in. long. This was
 * surmounted by a circular cap to which were attached three ornaments. The lamp stood perpendicularly on
 * top of cap and was covered by an ornamental colored glass globe." The posts' places along the paths
 * (tools/lay_island_lamps_1893.py), their paint and the globes' colours are reconstructed
 * (L-1893-island-lamps-4441). Lit with the rest of the grounds (fair-lighting-1893.js).
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { ISLAND_LAMP_POSTS_1893 } from './island-lamps-1893-data.js';

const IN = 0.0254;
/** The post's measures (m): base 18 in, column 5 ft 6 in, the cap, and the globe's centre over the ground. */
export const ISLAND_POST = Object.freeze({ base: 18 * IN, column: 66 * IN, cap: 0.07, globe: 0.15,
  get top() { return this.base + this.column + this.cap; }, get lamp() { return this.top + 0.05 + this.globe; } });
/** The glasses, in turn along the paths: ruby, emerald, amber, opal and cobalt (the colours are ours). */
export const ISLAND_GLASS = Object.freeze([[0.95, 0.24, 0.2], [0.3, 0.88, 0.42], [1.0, 0.7, 0.26], [1.0, 0.95, 0.86], [0.36, 0.52, 1.0]]);

function drawPost(g, light) {
  const P = ISLAND_POST, iron = '#3b3f3a', wood = '#5d4a36', gilt = '#a88a4a';
  // the triangular base: three faces round a short prism, a little narrower at the top
  const r0 = 0.2, r1 = 0.13, k = [0, 1, 2].map((i) => (i * 2 * Math.PI) / 3 + Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const a = k[i], b = k[(i + 1) % 3];
    g.quad([Math.cos(a) * r0, 0, Math.sin(a) * r0], [Math.cos(b) * r0, 0, Math.sin(b) * r0],
      [Math.cos(b) * r1, P.base, Math.sin(b) * r1], [Math.cos(a) * r1, P.base, Math.sin(a) * r1], iron);
  }
  g.tri([Math.cos(k[2]) * r1, P.base, Math.sin(k[2]) * r1], [Math.cos(k[1]) * r1, P.base, Math.sin(k[1]) * r1], [Math.cos(k[0]) * r1, P.base, Math.sin(k[0]) * r1], iron);
  g.rod([0, P.base, 0], [0, P.base + P.column, 0], 0.055, 0.045, wood, light ? 6 : 8);
  g.lathe([0, P.base + P.column, 0], [[0, 0.06], [0.03, 0.11], [P.cap, 0.1]], iron, light ? 8 : 12);
  // the cap's three ornaments
  if (!light) for (const a of k) g.oval([Math.cos(a) * 0.1, P.base + P.column + 0.07, Math.sin(a) * 0.1], [0.03, 0.045, 0.03], gilt, 6, 4);
  g.rod([0, P.top, 0], [0, P.top + 0.06, 0], 0.025, 0.025, iron, 6);
}

/** The island's posts and globes, and where each lamp is (for the night): { meshes, lamps: [[x, y, z]], tints, site }. */
export function createIslandLamps({ ground = () => 0, confidence = null, detail = 'full', posts = ISLAND_LAMP_POSTS_1893 } = {}) {
  const light = detail === 'light';
  const g = sculpture(); drawPost(g, light);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .1, side: THREE.DoubleSide });
  confidence?.patch(material);
  const post = new THREE.InstancedMesh(g.geometry(), material, posts.length);
  post.name = 'context:fair:island-lamp-posts';
  const gg = sculpture(); gg.oval([0, 0, 0], [ISLAND_POST.globe, ISLAND_POST.globe * 1.12, ISLAND_POST.globe], '#ffffff', light ? 8 : 12, light ? 5 : 8);
  const glassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, metalness: 0, transparent: true, opacity: .82 });
  confidence?.patch(glassMat);
  const globe = new THREE.InstancedMesh(gg.geometry(), glassMat, posts.length);
  globe.name = 'context:fair:island-lamp-globes';
  const m = new THREE.Matrix4(), c = new THREE.Color(), lamps = [], tints = [];
  posts.forEach(([e, n, glass], i) => {
    const y = ground(e, n), base = Number.isFinite(y) ? y : 0;
    post.setMatrixAt(i, m.makeRotationY(i * 1.3).setPosition(e, base, -n));
    globe.setMatrixAt(i, m.makeTranslation(e, base + ISLAND_POST.lamp, -n));
    const t = ISLAND_GLASS[glass % ISLAND_GLASS.length];
    // by day the glass is a deep tint; lit, the lamp shines through it (the night points)
    globe.setColorAt(i, c.setRGB(t[0] * .75, t[1] * .75, t[2] * .75));
    lamps.push([e, base + ISLAND_POST.lamp, -n]); tints.push(t);
  });
  for (const mesh of [post, globe]) {
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = !light; mesh.receiveShadow = true; mesh.computeBoundingSphere();
  }
  globe.castShadow = false;
  if (globe.instanceColor) globe.instanceColor.needsUpdate = true;
  const site = { id: 'wooded_island_lamps', label: 'Lamp post, Wooded Island', confidence: 'reconstructed',
    source_ids: ['barrett_1894_electricity'],
    note: 'One of the Wooded Island\u2019s 130 incandescent lamps, 101 of them on posts set about thirty feet apart along its main paths, an exhibit of outdoor electric lighting by Siemens & Halske: a triangular base, a wooden column, a cap with three ornaments and a lamp under a coloured glass globe. The posts\u2019 places, the other 29 lamps\u2019 posts and the globes\u2019 colours are reconstructed.' };
  return { meshes: [post, globe], lamps, tints, site };
}
