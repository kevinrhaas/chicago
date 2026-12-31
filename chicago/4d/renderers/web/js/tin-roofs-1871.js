/**
 * tin-roofs-1871.js — T-4613: the 1871 landmarks' painted tin roofs, as a smoky town wore them.
 *
 * The walkthrough audit of 2026-12-24 (finding 71-06): from the air "1871 roofs ... are flat
 * slabs, many in bright crimson". Of the 296 landmark buildings in the 1871 scene, 176 carry a
 * roof material named `tin` (generators/archetypes/landmark_1871.py MATERIALS), and every one
 * of them wears one sheet: the 1904 parkway's freshly painted standing-seam tin
 * (assets/textures/prairie_1904_roofs/tin_standing_seam_painted, mean sRGB 120, 55, 43). Under
 * the afternoon sun 176 roofs of one clean red read as crimson slabs across the business
 * district, the Court House's wings among them.
 *
 * WHAT IS KNOWN AND WHAT IS NOT. The records say `tin` and nothing about its paint; no
 * photograph of 1871 is in colour. The practice is on record: tin roofs "were kept
 * well-painted, usually red", or in a green to imitate copper's patina (National Park Service
 * Preservation Brief 4; docs/RESEARCH/tin-roofs-1871-4613.md gives the reference and what it
 * does and does not say). So red stays the commonest and a green is dealt to a few. What this
 * module adds is ours and recorded (docs/LIBERTIES.md L-1871-tin-roof-paint-4613): the paint
 * dulled and darkened by the soft-coal soot the same town's walls already wear
 * (city-weather-1871.js), the shares, and which building wears which.
 *
 * HOW. A multiply on the material's colour at load, before buildings.js moves that colour into
 * the batch's per-vertex albedo (the route glessner-stone.js and keith-stone.js take). No
 * texture, no shader, no draw call; the seams the sheet draws stay.
 */
import * as THREE from 'three';

/** The sheet's own mean colour, linear (sRGB 120, 55, 43). */
export const TIN_SHEET_LINEAR = Object.freeze([0.188, 0.038, 0.024]);

/**
 * The paints, as multiples of the sheet (linear), with the share of roofs each takes:
 * red oxide gone dull under soot, the same paint older and browner, and a sooted green.
 */
export const TIN_PAINTS_1871 = Object.freeze([
  Object.freeze({ id: 'red-oxide-sooted', share: 0.56, k: Object.freeze([0.60, 1.50, 0.62]) }),
  Object.freeze({ id: 'brown-oxide', share: 0.30, k: Object.freeze([0.44, 1.45, 0.70]) }),
  Object.freeze({ id: 'patina-green-sooted', share: 0.14, k: Object.freeze([0.26, 2.20, 1.50]) }),
]);

/** A building's own draw, 0..1, from its record id; the same on every load and every detail. */
export function tinDraw(id) {
  let h = 2166136261;
  for (const ch of String(id ?? '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10007) / 10007;
}

/** The paint a record's tin roof wears, with its own lightness (0.88 to 1.1 of the paint's). */
export function tinPaint1871(id) {
  const d = tinDraw(id);
  let acc = 0;
  let paint = TIN_PAINTS_1871[TIN_PAINTS_1871.length - 1];
  for (const p of TIN_PAINTS_1871) { acc += p.share; if (d < acc) { paint = p; break; } }
  const tone = 0.88 + 0.22 * tinDraw(`${id}:tone`);
  return { id: paint.id, k: paint.k.map((v) => v * tone) };
}

/** Retints an 1871 landmark's `tin` roof material in place, once. Returns the paint's id, or null. */
export function tintTinRoof1871(material, record) {
  if (record?.sidecar?.archetype !== 'landmark_1871' || material?.name !== 'tin') return null;
  if (material.userData.tinPaint1871) return material.userData.tinPaint1871;
  const paint = tinPaint1871(record.id);
  material.userData.tinPaint1871 = paint.id;
  material.color = (material.color ?? new THREE.Color(1, 1, 1)).clone().multiply(new THREE.Color(...paint.k));
  return paint.id;
}
