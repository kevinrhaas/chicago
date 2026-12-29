// SPDX-License-Identifier: GPL-3.0-or-later
// Shared by the Peristyle mesh and its night lighting. The Guide's overall
// height includes the group above the Water Gate. The two wings carry their
// own, lower cornice under the parapet (Official Views 12 and 13).
import * as THREE from 'three';

export function peristyleFrame(building, ground) {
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
  const attic = 29.7;
  const walk = attic - 20 * 0.3048 - 2; // promenade below the pierced parapet
  const pier = 10.5;
  const lengths = [left.distanceTo(start), right.distanceTo(end)];
  const wingTrim = { y: walk - 0.35, depth: 12.5 };
  const gateTrim = { y: attic - 0.21, depth: 13.12, overhang: 0.66 };
  return { along, centre, radius, groundY, footing, lengths, pier, walk, attic, wingTrim, gateTrim };
}

// Two unequal colonnades and the higher gate, viewed from the Basin and
// from the lake. Stand each bulb just outside its moulding on the same
// level datum and rotated axes as the mesh.
export function peristyleLampLines(building, ground) {
  const { along, centre, radius, groundY, lengths, pier, wingTrim, gateTrim } = peristyleFrame(building, ground);
  const lines = [];
  for (const face of [-1, 1]) {
    const row = (from, to, trim) => {
      const z = face * (trim.depth / 2 + 0.06);
      lines.push([from, to].map(x => [centre.x + x * along.x - z * along.y,
        groundY + trim.y, centre.y + x * along.y + z * along.x]));
    };
    const edge = radius + pier + gateTrim.overhang / 2;
    row(-radius - lengths[0], -edge, wingTrim);
    row(-edge, edge, gateTrim);
    row(edge, radius + lengths[1], wingTrim);
  }
  return lines;
}
