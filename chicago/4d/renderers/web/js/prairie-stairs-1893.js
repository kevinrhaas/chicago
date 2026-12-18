// SPDX-License-Identifier: GPL-3.0-or-later
// Only called by the July 1893 downtown scene. Every model is already
// filtered for successful loading and historical eligibility by the caller.
import { grids } from './prairie-stair-grids-1893.js';

// The three short landings on East Twentieth extend back to the door
// leaves. A 34 cm shoulder radius cannot stand on the outer 30 cm alone.
// Front plane, face of closed leaf, first and last jamb in GLB plan metres.
const reveals = {
  house_213_e20th: [15.89, 15.775, 3.1, 4.3],
  house_215_e20th: [11.43, 11.13, 5.3, 6.7],
  house_217_e20th: [14.6, 14.485, 5, 6.2],
};

export function prairieFloors(rows, registry, footprints, toWorld) {
  // A grid supplied by the common inventory takes precedence if it grows.
  const floors = new Map();
  for (const {structure, floor} of rows) {
    if (floor && registry.has(structure)) floors.set(structure, floor);
  }
  for (const [id, floor] of Object.entries(grids)) {
    if (registry.has(id) && !floors.has(id)) floors.set(id, floor);
  }
  for (const [id, [front, back, left, right]] of Object.entries(reveals)) {
    const sc = registry.get(id)?.sidecar;
    const poly = sc?.footprint?.polygon;
    const fp = footprints.find(f => f.id === id);
    if (!fp || poly?.length !== 4 || poly[1][0] !== front || poly[2][0] !== front) continue;
    const notch = [[front,left],[back,left],[back,right],[front,right]];
    fp.pts = [...poly.slice(0,2),...notch,...poly.slice(2)].map(toWorld(sc.placement));
  }
  return Array.from(floors, ([structure, floor]) => ({ structure, floor }));
}
