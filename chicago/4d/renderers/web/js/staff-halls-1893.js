// SPDX-License-Identifier: GPL-3.0-or-later
// T-4615. The Court of Honor's halls were faced in staff, a cast gypsum plaster washed ivory
// (Flinn, Official Guide, pp. 37-38: docs/RESEARCH/worlds-fairs/1893/COURT-SURFACES.md). The
// 1893 photographed surfaces (fair-photo-1893.js, T-4450) choose a surface from a face's
// colour, and the darker creams and shade tones these elevations are drawn in were read as
// ashlar, boards and brick: rough dark stone panels in Manufactures' piers, a brown brick
// stripe across Mines, the Stock Pavilion as rubble masonry (walkthrough audit of 2026-12-24,
// 93-22, 93-27, 93-29). A wall of a hall named here keeps its plaster whatever its tone.
//
// Only buildings whose facing this project has a source for are listed: the great halls of the
// Court, which the guide describes as one staff group, and the Stock Pavilion, white in the
// Field Museum's print (SOUTH-ELEVATIONS.md). The two annexes behind Machinery and
// Agriculture, the state houses and the rest of the Midway, where no source gives the facing or timber,
// brick and stone were real, are left to the colour rules.
export const STAFF_HALLS_1893 = new Set([
  'manufactures_liberal_arts',
  'electricity_building',
  'mines_mining',
  'machinery_hall',
  'agriculture_hall',
  'agricultural_colonnade',
  'exposition_music_hall',
  'exposition_casino',
  'stock_pavilion',
  // T-4953. Midway fronts that a photograph shows in smooth plaster: the Street in Cairo and its
  // neighbour the Persian building (plates 103 and 91 and the 1893 street photograph), the Kilauea
  // drum and the Fire and Guard Station (plate 105).
  'midway_18', 'midway_39', 'midway_10', 'midway_17',
]);

/** The byte a staff hall's otherwise untagged vertex carries in `aFairObject`. Its low three
 *  bits are zero, so the halls' coat still reads kind 0 (plain painted face). */
export const STAFF_TAG = 64;

/** The same coat without the cast joints near the ground. Official Views 3 and 5 show the piers and
 *  pedestals of Manufactures smooth from the foot up. */
export const SMOOTH_TAG = 128;
export const SMOOTH_HALLS_1893 = new Set(['manufactures_liberal_arts', 'midway_18', 'midway_39', 'midway_10', 'midway_17']);

/** Tag the triangles of `runs` ([first, end) in triangles, and the tag if not STAFF_TAG) in a per-vertex byte array, leaving
 *  every vertex that already carries a finish (glass, metal, wood, skylight) alone. */
export function tagStaffRuns(faces, runs) {
  let tagged = 0;
  for (const [first, end, tag = STAFF_TAG] of runs ?? []) {
    for (let v = first * 3; v < end * 3 && v < faces.length; v++) {
      if (faces[v] === 0) { faces[v] = tag; tagged++; }
    }
  }
  return tagged;
}
