// SPDX-License-Identifier: GPL-3.0-or-later
// T-4498. Barrett, Electricity at the Columbian Exposition, pp. 30–33.
// Forty-foot overhead supply poles in the south grounds. Photograph 2160
// shows an independent timber line alongside the lower ornamental arc posts.
// The three reconstructed spans of the network stay outside stock courts
// and clear of the Intramural, ground-level entrances and walk surfaces.
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';

export const POLE_HEIGHT = 40 * .3048;
// [first easting, first northing, step east, step north, pole count]
export const SOUTH_LINES = [
  [4588, -12414, 42, 18.25, 8], // boiler house service walk
  [4217, -12320, 0, -41, 7],   // west fence by the kitchens
  [5312, -12413, 30, 0, 5],    // west approach to Anthropology
];

const TIMBER = '#765941', DARK = '#4b392c', IRON = '#373837', GLASS = '#507974', BRAID = '#292624';
const PIN = .74, CONTACT = POLE_HEIGHT - .38;

function buildLine(row, ground, light) {
  const g = sculpture();
  const [e, n, de, dn, count] = row, length = Math.hypot(de, dn);
  // The rail of insulators runs across the line. Local X is the crossarm.
  const angle = Math.atan2(-de, dn);
  const u = dn / length, v = de / length;
  let previous;
  for (let i = 0; i < count; i++) {
    const east = e + i * de, north = n + i * dn, base = ground(east, north);
    const at = (x, y, z = 0) => [east + x * u - z * v, base + y, -north + x * v + z * u];
    const top = POLE_HEIGHT;
    g.rod(at(0, -.09), at(0, top), .17, .102, TIMBER, light ? 6 : 9);
    g.rod(at(0, -.04), at(0, .66), .174, .17, DARK, 7);
    g.box(at(0, top - .58, .146), [1.89, .154, .123], DARK, angle);
    const pair = [];
    for (const side of [-1, 1]) {
      const x = side * PIN;
      g.rod(at(0, top - 1.19, .095), at(side * .57, top - .62, .146), .024, .024, IRON, 4, false);
      // Pin and bell-shaped glass insulator with the wire in its neck.
      const pin = (y) => at(x, CONTACT + y, .146);
      g.rod(pin(-.131), pin(-.018), .026, .026, DARK, 5, false);
      g.lathe(pin(0), light ? [[-.07,.065],[.048,.04],[.055,0]]
        : [[-.075,.065],[-.04,.065],[-.018,.044],[.01,.044],[.023,.053],[.047,.043],[.055,0]], GLASS, light ? 5 : 7);
      pair.push(pin(0));
      // Short riser at each end. The supply below grade is implicit.
      if (i === 0 || i === count - 1) {
        const elbow = at(side * .112, top - .84, .106);
        g.rod(pin(0), elbow, .016, .016, BRAID, 4, false);
        g.rod(elbow, at(side * .15, -.04, .104), .02, .02, BRAID, 4, false);
      }
    }
    if (!light) {
      // Through-bolts and bands around the foot and the crossarm joint.
      for (const y of [.67, top - .57]) {
        const r = y < 1 ? .173 : .11;
        g.rod(at(0, y - .026), at(0, y + .026), r, r, IRON, 9);
      }
      g.rod(at(0, top - .58, -.138), at(0, top - .58, .24), .036, .036, IRON, 6);
    }
    if (previous) {
      // Parabolic approximation of a lightly sagging line. Continuous
      // section rings keep the wire joined even on the reduced mesh.
      const steps = light ? 6 : 10;
      pair.forEach(([x, y, z], k) => {
        const [a, b, c] = previous[k];
        const rings = Array.from({length: steps + 1}, (_, j) => {
          const t = j / steps;
          const h = b + (y - b) * t - .071 * length * t * (1 - t);
          return [[.015,0],[0,.015],[-.015,0],[0,-.015]].map(([w, dh]) =>
            [a + (x - a) * t + u * w, h + dh, c + (z - c) * t + v * w]);
        });
        g.loft(rings, BRAID);
      });
    }
    previous = pair;
  }
  return g.geometry();
}

export function createOverheadLamps1893({ ground, confidence, detail }) {
  const light = detail === 'light';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, side: THREE.DoubleSide });
  confidence?.patch(mat);
  const meshes = SOUTH_LINES.map((row, i) => {
    const mesh = new THREE.Mesh(buildLine(row, ground, light), mat);
    mesh.name = 'context:fair:overhead-supply:' + i;
    mesh.castShadow = !light;
    mesh.receiveShadow = true;
    mesh.geometry.computeBoundingSphere();
    return mesh;
  });
  const site = {
    id: 'south_overhead_supply', label: 'South grounds electric lines', confidence: 'reconstructed',
    source_ids: ['barrett_1894_electricity'],
    note: 'Most of the fair’s lighting cables ran underground. South of Machinery Hall, west of Anthropology and along the perimeter, engineers used overhead wiring on forty-foot poles. The pole positions, wire spacing and sag here are reconstructed.',
  };
  return { meshes, site };
}
