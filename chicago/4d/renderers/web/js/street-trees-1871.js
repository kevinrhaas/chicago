/**
 * street-trees-1871.js — T-4179: the 1871 city's street trees as the trees a city planting its
 * streets for twenty years would show, not the 1904 parkway's grown elms.
 *
 * WHY. The owner asked (2026-12-13) to lift the 1871 streets toward 8 of 10; the critic grading the
 * phone's street frames read the trees as "sparse alpha cards with obvious leaf tiling", the bark
 * as "a diamond pattern", and the trunks as "oversized for the street trees". Three changes, each
 * to the spec the street layer hands the grown-tree builder (tree-model.js), so the 1835 timber,
 * the 1904 parkway and every other year's trees are built exactly as before:
 *
 *  - GIRTH (`woodK`). The 1871 file plants its streets as a city twenty years at it
 *    (data/street_trees/1871.json `placement.note`), and a planted elm, maple or cottonwood of
 *    that age is slimmer than the open-grown tree the species record and the 1904 parkway grow:
 *    about 0.3 m at breast height on a 15-18 m tree rather than 0.5-0.8 m. The wood is DRAWN at
 *    that girth, limbs with the bole, over the skeleton grown at the species' own (a skeleton
 *    grown thinner sheds twigs and so leaf), so every limb, clump and triangle stays where it was.
 *  - BARK (`barkRun`). The atlas's interlaced and furrowed tiles are lenses about as tall as wide;
 *    run once per circumference and a half and mirrored at each repeat (tree-model.js tube), they
 *    read as a lattice of diamonds. Run along about three and a half circumferences, the lenses
 *    are the long interlacing ridges of an elm's bark and the deep furrows of a cottonwood's, and
 *    the mirror falls a few metres apart instead of every metre. Same atlas, same UVs' cost.
 *  - CANOPY (`mottle`). Each mass of leaves leans toward a second palette (the summer's green
 *    still on the inside of an October crown; in July, a yellower green), so the one spray the
 *    atlas paints, drawn on many cards, is not one colour repeated across the crown. Same
 *    cards, same triangles, the same draw calls. (The first cut also drew the sprays 1.15x
 *    larger; that was taken out when the 1871 shared phone leg read over its memory ceiling,
 *    as the one part of the change that adds per-frame work: more leaf area to fill.)
 *
 * A reconstruction, as the planting is (docs/LIBERTIES.md L-1871-streetscape): no record measures
 * the 1871 trees' girth or crowns.
 */

/** The girth the wood is drawn at against the girth its skeleton grows at. */
export const GIRTH_K_1871 = Object.freeze({ ulmus_americana: 0.7, acer_saccharinum: 0.6, populus_deltoides: 0.6 });
/** Circumferences of wood one bark tile runs along (tree-model.js tube draws 1.5). */
export const BARK_RUN_1871 = Object.freeze({ ulmus_americana: 3.5, acer_saccharinum: 3.0, populus_deltoides: 3.5 });
/** How far a mass of leaves may lean toward the second palette (0 none, 1 all the way). */
export const MOTTLE_K_1871 = Object.freeze({ summer: 0.45, fall: 0.6 });
/**
 * The sides the bole is drawn with, by level (Kevin, 2026-12-20: "anything that's supposed to be
 * rounded and is faceted blocky, please improve the fidelity of it"). The habit draws a trunk of 10
 * near and 6 at mid, and the phone has no near level, so a walker beside a tree saw a hexagon: a
 * 0.3 m bole of 6 sides is out of round by 20 mm, seven pixels at 3 m. Only the bole: limbs keep
 * the habit's.
 */
export const TRUNK_SIDES_1871 = Object.freeze({ near: 14, mid: 10 });
/** The phone's (`light`: no near level, and its triangle ceiling nearly spent): 8 at mid, 11 mm. */
export const TRUNK_SIDES_1871_LIGHT = Object.freeze({ mid: 8 });
/**
 * T-4613: the planted trees' crowns closed from above at the two coarse levels (tree-model.js
 * `spec.crownCap`): the lower layer's half-width as a share of the crown's radius. From the air
 * (the audit of 2026-12-24, 1871 at 220 m and the 1893 fair at 140 m) the street trees and the
 * fair's young trees read as palms: a few masses round an open middle, the bole down the centre.
 */
export const CROWN_CAP_1871 = 1.15;
/** The 1871 street tree's spec with its crown closed from above (the 1871 streets and the 1893
 *  fair name it; the 1933 fair's trees keep streetHabit1871 as it was). Not at `light` detail:
 *  the phone's floor keeps its triangles, and its far crowns are as they were. */
export const crownCapAt = (detail) => (detail === 'light' ? 0 : CROWN_CAP_1871);
export const cappedHabit1871 = (spec, mode, detail = null) => {
  const out = streetHabit1871(spec, mode, detail);
  const cap = crownCapAt(detail);
  return out && cap > 0 ? { ...out, crownCap: cap } : out;
};
/** July's second palette: a yellower, sun-faded green. */
const SUMMER_MOTTLE = Object.freeze({ dark: 0x56662e, light: 0xa3ad5c });

/**
 * The 1871 street tree's spec, from the spec street-trees.js grows for `mode` (`summer`, `spring`,
 * `fall`, `winter`). Returns a new spec; `spec` is not changed. A species not in the tables keeps
 * its own wood and bark. Given the scene `detail` (street-trees.js, the 1871 streets), the bole
 * takes TRUNK_SIDES_1871 (or the phone's); without it (the fairs' trees) the habit's.
 */
export function streetHabit1871(spec, mode, detail = null) {
  if (!spec) return spec;
  const id = spec.speciesId;
  const out = { ...spec };
  if (detail) out.trunkSides = detail === 'light' ? TRUNK_SIDES_1871_LIGHT : TRUNK_SIDES_1871;
  const girth = GIRTH_K_1871[id];
  if (girth) out.woodK = girth;
  const run = BARK_RUN_1871[id];
  if (run) out.barkRun = run;
  if (mode === 'summer' || mode === 'fall') {
    // fall: toward the summer's own green, which an October crown still holds inside; summer: a yellower green
    const second = mode === 'fall' ? (spec.summerPalette ?? null) : SUMMER_MOTTLE;
    if (second && Number.isFinite(second.dark) && Number.isFinite(second.light)) {
      out.mottle = { dark: second.dark, light: second.light, k: MOTTLE_K_1871[mode] };
    }
  }
  return out;
}
