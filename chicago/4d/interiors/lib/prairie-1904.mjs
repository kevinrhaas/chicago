// T-4440: the 1904 Prairie Avenue houses opened to walk in (Kevin, 2026-12-19).
//
// The houses are planned by mansion.mjs from interiors/shells/1904.json (T-4100), which writes
// what the K01 generator draws. This module puts those plans where buildings.js draws each house,
// so interior-entry.js prepares, walks and enters them as it does the 1871 landmarks.
//
// THE FRAME. The shells give a house in the K01 kit's frame turned so the street front lies at
// z = -depth/2: x = v - W/2, z = D/2 - u (tools/interiors_shells_1904.py), where the kit draws
// u from the rear wall to the street front and v from the south wall to the north, and the GLB
// carries x = u, -z = v. The page's plan frame (walk.mjs toWorld, and an interior's three.js
// group) is three.js's own x and z turned about the vertical, so a plan point is a GLB point
// turned, never mirrored. (u, v) -> (v - W/2, D/2 - u) is turned AND mirrored: placed as it is,
// every house would stand inside out, its front door at the wrong end of its front and its
// wings on the wrong side. planShell() mirrors x (x = W/2 - v), and walks each outline and
// edge the other way round so every ring keeps its winding; then a plan point (x, z) is the GLB
// point (u, v) = (D/2 - z, W/2 - x). All 66 houses plan through it as they do through the file
// (tools/test_interiors_1904_entry.mjs). The one K16 frame house (1720, Walker) is drawn on its
// lot plan, centred on its blocks' bounds, which its shell gives as `centre_uv` (u, v): then
// (u, v) = (uc - z, vc - x).
//
// Pure: no three.js, no file access, no bare imports.

import { generateMansionPlan } from './mansion.mjs';

const flip = ([x, z]) => [-x, z];
const flipRing = (pts) => (Array.isArray(pts) ? pts.map(flip).reverse() : pts);

/** A house's shell with its x mirrored into the page's plan frame (the header). */
export function planShell(shell) {
  const c = structuredClone(shell);
  for (const p of c.parts ?? []) p.outline = flipRing(p.outline);
  for (const o of c.openings ?? []) o.edge = flipRing(o.edge);
  for (const j of c.joins ?? []) j.edge = flipRing(j.edge);
  if (c.back_door?.edge) c.back_door.edge = flipRing(c.back_door.edge);
  c.frame = 'page plan frame (T-4440): x = W/2 - v, z = D/2 - u';
  return c;
}

/** Where the plan's centre stands in the GLB's (u, v): a K01 house's middle, or a K16 house's `centre_uv`. */
export const centreOf = (shell) => (Array.isArray(shell?.centre_uv) && shell.centre_uv.length === 2
  ? shell.centre_uv : [shell.depth_m / 2, shell.width_m / 2]);

/** The GLB point (u, v) of a plan point (x, z) of a planned shell (planShell). */
export const planToKit = (shell, x, z) => { const [uc, vc] = centreOf(shell); return [uc - z, vc - x]; };

/**
 * The building record a house's rooms are placed by (walk.mjs contextFrame: e, n the plan's
 * centre, bearing_deg, base_m), from the matrix buildings.js draws its GLB with (`m`, a
 * column-major 4x4's 16 numbers: three.js Matrix4.elements). The GLB's x is the kit's u (to the
 * street front), its -z the kit's v, its y = 0 the base of the walls. Null where the matrix is
 * not a turn about the vertical (a mirrored or tipped house would put its rooms inside out).
 */
export function houseRecord(shell, m) {
  if (!Array.isArray(m) && !(m && typeof m.length === 'number')) return null;
  if (!(shell?.width_m > 0 && shell?.depth_m > 0) || m.length < 16 || ![...m].every(Number.isFinite)) return null;
  const at = (x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]];
  const [uc, vc] = centreOf(shell);
  if (![uc, vc].every(Number.isFinite)) return null;
  const [X, Y, Z] = at(uc, 0, -vc);
  // the kit's u (the front) and the GLB's z (the plan's x) in the world, east and north
  const fe = m[0], fn = -m[2], xe = m[8], xn = -m[10];
  const fl = Math.hypot(fe, fn), xl = Math.hypot(xe, xn);
  if (!(fl > 1e-6) || !(xl > 1e-6) || Math.abs(m[1]) > 1e-3 * fl || Math.abs(m[9]) > 1e-3 * xl) return null;
  const bearing = (Math.atan2(fe, fn) * 180) / Math.PI;
  // the plan's x must be the front turned a quarter clockwise seen from above (walk.mjs toWorld)
  const B = (bearing * Math.PI) / 180;
  if (Math.hypot(xe / xl - Math.cos(B), xn / xl + Math.sin(B)) > 1e-3) return null;
  return { id: shell.id, landmark: true, house1904: true, e: X, n: -Z, base_m: Y,
    bearing_deg: ((bearing % 360) + 360) % 360, width_m: shell.width_m, depth_m: shell.depth_m,
    eave_m: shell.roof?.eave_m ?? undefined };
}

/** The census of one house (data/humans/inside_1904.json, with prairie_1904.json's roles and ages), as mansion.mjs reads it. */
export function censusOf(inside, roster, id) {
  const roles = roster instanceof Map ? roster : new Map((roster?.people ?? []).map((p) => [p.person, p]));
  return [...(inside?.people ?? []), ...(inside?.care ?? [])].filter((p) => p.home === id).map((p) => ({
    person: p.person, role: roles.get(p.person)?.role ?? null,
    age_1904: roles.get(p.person)?.age_1904 ?? p.age_1904, care_only: !!p.care_only,
  }));
}

/** A house's plan, in the page's frame: mansion.mjs on its mirrored shell (planShell). */
export function housePlan(shell, library, people = [], opts = {}) {
  return generateMansionPlan(planShell(shell), library, people, opts);
}
