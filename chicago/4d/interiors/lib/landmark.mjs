// T-4086: a landmark's authored interior placed where the town draws the landmark.
//
// The generated interiors stand in the context town's rows (interior-entry.js recordOfRow); a
// landmark is a structure of its own (data/structures/<id>.json, drawn from its GLB by
// buildings.js), placed by its sidecar: `placement` {local_e, local_n, rotation_deg} and a
// `footprint.polygon` in the structure's own metres (u east, v north before the rotation, the
// GLB's frame: buildings.js groundUnder). Its rooms are authored (interiors/landmarks/<year>.json
// names a plan file for each) in the interior plan's frame (docs/INTERIORS.md): x across the
// front, z from the front wall at -depth/2 to the back. `front` says which side of the footprint
// the plan's front is: 'S' (the v = least side), 'N', 'E' (the u = most side) or 'W'.
//
// landmarkRecord answers the building record walk.mjs contextFrame reads (centre, bearing, base),
// so a landmark's rooms are placed, walked, lit and entered exactly as a generated building's.

const FRONTS = ['S', 'N', 'E', 'W'];

/** The footprint's bounds, or null where it is not an upright rectangle in its own frame. */
export function footprintBox(polygon) {
  if (!Array.isArray(polygon) || polygon.length !== 4) return null;
  if (!polygon.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return null;
  const us = polygon.map((p) => p[0]), vs = polygon.map((p) => p[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  // Four adjacent axis-aligned edges, alternating horizontal and vertical. This also
  // rejects repeated corners and the two crossing diagonals of a bow-tie.
  const horizontal = polygon.map(([u, v], i) => {
    const [x, y] = polygon[(i + 1) % 4];
    const du = Math.abs(u - x), dv = Math.abs(v - y);
    if (du > 1e-6 && dv < 1e-6) return true;
    if (dv > 1e-6 && du < 1e-6) return false;
    return null;
  });
  if (horizontal.some((h, i) => h === null || h === horizontal[(i + 1) % 4])) return null;
  return { u0, u1, v0, v1 };
}

/**
 * The building record of a landmark (walk.mjs contextFrame: e, n the plan's centre, bearing_deg,
 * base_m the world height of its walls' base) from its sidecar, the world height buildings.js
 * placed it at (`baseY`), the side its plan fronts, and how far inside the exterior's walls its
 * rooms stand (`inset_m`, the plan's footprint is the landmark's less that on every side). Null where the footprint is not a
 * rectangle or the front is not one of FRONTS.
 */
export function landmarkRecord({ id, sidecar, baseY = 0, front = 'S', eave_m = null, inset_m = 0 }) {
  const p = sidecar?.placement ?? {}, box = footprintBox(sidecar?.footprint?.polygon);
  if (!box || !FRONTS.includes(front)) return null;
  if (![p.local_e ?? 0, p.local_n ?? 0, p.rotation_deg ?? 0, baseY, inset_m].every(Number.isFinite) || inset_m < 0) return null;
  const rot = p.rotation_deg ?? 0, th = (-rot * Math.PI) / 180;
  const cu = (box.u0 + box.u1) / 2, cv = (box.v0 + box.v1) / 2;
  const e = (p.local_e ?? 0) + cu * Math.cos(th) - cv * Math.sin(th);
  const n = (p.local_n ?? 0) + cu * Math.sin(th) + cv * Math.cos(th);
  const across = box.u1 - box.u0, along = box.v1 - box.v0;
  const ns = front === 'S' || front === 'N';
  const bearing = { S: rot - 180, N: rot, E: rot + 90, W: rot - 90 }[front];
  // the rooms stand `inset_m` inside the exterior's walls on every side (interiors/landmarks/<year>.json wall_m)
  if (Math.min(across, along) <= 2 * inset_m) return null;
  return { id, landmark: true, e, n, bearing_deg: ((bearing % 360) + 360) % 360, base_m: baseY,
    width_m: (ns ? across : along) - 2 * inset_m, depth_m: (ns ? along : across) - 2 * inset_m, eave_m: eave_m ?? undefined };
}

/** Where on the landmark's own footprint (u, v) a point of its plan (x, z) falls: for the tests. */
export function planToFootprint({ sidecar, front = 'S' }, x, z) {
  const box = footprintBox(sidecar?.footprint?.polygon);
  if (!box || !FRONTS.includes(front)) return null;
  const cu = (box.u0 + box.u1) / 2, cv = (box.v0 + box.v1) / 2;
  return { S: [cu - x, cv + z], N: [cu + x, cv - z], E: [cu - z, cv - x], W: [cu + z, cv + x] }[front];
}
