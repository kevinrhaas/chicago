// T-4579: the 1835 town's buildings opened to walk into from the street (Kevin, 2026-12-24, "Run all
// ten", stream 7), the way T-4440 opened 1904's Prairie Avenue houses. Written for both early towns:
// 1812's buildings are planned by the same generator from the same kind of file.
//
// The buildings are planned by early.mjs (and compound.mjs, a building of several parts) from what
// their archetype generators draw, interiors/exteriors/<year>.json (T-4099, T-4108). This module
// puts those plans where buildings.js draws each building, so interior-entry.js prepares, walks
// and enters them as it does the 1871 landmarks and the 1904 houses.
//
// THE FRAME. tools/interiors_exteriors.py writes a building in the interior plan's frame: x across
// the width, z from the front wall at -depth/2 to the back, from the archetype's own coordinates
// (x_a, y_a), whose front is the footprint's max-y edge: x = x_a - cx, z = cy - y_a, (cx, cy) the
// footprint box's middle, which the file gives as `footprint.centre_uv` (T-4579). The structure's
// GLB carries x = x_a, -z = y_a (u east, v north before its rotation: landmark.mjs), and
// buildings.js places it by its sidecar with a turn about the vertical. So a plan point (x, z) is
// the GLB point (cx + x, -(cy - z)): translated, never mirrored (1904's shells had to be mirrored;
// these do not), and the plan's front faces the GLB's -z. A building of several parts keeps one
// frame for all of them (the parts' polygons and rooms are in it); its `plan.footprint` is its
// main body's, so the record is sized by the whole box and the entry reads the parts' own outlines.
//
// Pure: no three.js, no file access, no bare imports.

import { generateEarlyPlan } from './early.mjs';

/** The towns whose buildings are planned here, by their scene year. */
export const EARLY_YEARS = Object.freeze(['1812', '1835']);

/** Where the plan's centre stands in the record's own (u, v): `footprint.centre_uv`, or null. */
export const centreOf = (ex) => {
  const c = ex?.footprint?.centre_uv;
  return Array.isArray(c) && c.length === 2 && c.every(Number.isFinite) ? c : null;
};

/** The GLB point (u, v) (u east, v north, before the building's turn) of a plan point (x, z). */
export const planToGlb = (ex, x, z) => { const [cx, cy] = centreOf(ex); return [cx + x, cy - z]; };

/** Whether a building record of the exteriors file has a street door a visitor can walk through. */
export function walkable(ex) {
  if (!ex?.id || !centreOf(ex) || !(ex.footprint?.width_m > 0 && ex.footprint?.depth_m > 0)) return false;
  if (ex.function === 'hotel_under_construction') return false;   // early.mjs prepare: no walls yet
  // a fort kind that is no building (the parade, a flagstaff: early.mjs NOT_WALKED) has no street
  // door; a root house or the lighthouse drawn with its door is walked into (T-4108)
  return (ex.openings ?? []).some((o) => o.portal === 'street_door' && o.floor != null && Array.isArray(o.edge));
}

/**
 * The building record a building's rooms are placed by (walk.mjs contextFrame: e, n the plan's
 * centre, bearing_deg the way its front faces, base_m the world height of its walls' base), from
 * the matrix buildings.js draws its GLB with (`m`, a column-major 4x4's 16 numbers: three.js
 * Matrix4.elements). Null where the matrix is not a turn about the vertical (a mirrored or tipped
 * building would put its rooms inside out) or the record has no centre.
 */
export function earlyRecord(ex, m) {
  if (!Array.isArray(m) && !(m && typeof m.length === 'number')) return null;
  const c = centreOf(ex), W = ex?.footprint?.width_m, D = ex?.footprint?.depth_m;
  if (!c || !(W > 0 && D > 0) || m.length < 16 || ![...m].every(Number.isFinite)) return null;
  const at = (x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]];
  const [X, Y, Z] = at(c[0], 0, -c[1]);
  // the plan's front faces the GLB's -z, and its x is the GLB's x; each in the world, east and north
  const fe = -m[8], fn = m[10], xe = m[0], xn = -m[2];
  const fl = Math.hypot(fe, fn), xl = Math.hypot(xe, xn);
  if (!(fl > 1e-6) || !(xl > 1e-6) || Math.abs(m[9]) > 1e-3 * fl || Math.abs(m[1]) > 1e-3 * xl) return null;
  const bearing = (Math.atan2(fe, fn) * 180) / Math.PI;
  // the plan's x must be the front turned a quarter clockwise seen from above (walk.mjs toWorld)
  const B = (bearing * Math.PI) / 180;
  if (Math.hypot(xe / xl - Math.cos(B), xn / xl + Math.sin(B)) > 1e-3) return null;
  return { id: ex.id, landmark: true, early: true, e: X, n: -Z, base_m: Y,
    bearing_deg: ((bearing % 360) + 360) % 360, width_m: W, depth_m: D, eave_m: ex.wall_height_m ?? undefined };
}

/**
 * One building's plan for the page (door.mjs prepareEntry, on the worker): early.mjs on its record,
 * with the year's room library. { ok, plan } or { ok: false, errors }.
 */
export function earlyPlan(ex, library) {
  let got;
  try { got = generateEarlyPlan(ex, library, { year: library?.year }); } catch (err) { return { ok: false, errors: [`plan: ${err?.message ?? err}`] }; }
  if (!got?.ok) return { ok: false, errors: got?.drawn ? [got.drawn] : got?.errors?.length ? got.errors : ['no plan'] };
  return { ok: true, plan: got.plan };
}
