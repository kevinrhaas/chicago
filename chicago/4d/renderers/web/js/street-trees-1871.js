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
 *  - CANOPY (`leafScaleK`, `mottle`). An October crown keeps full-size leaves (tree-phenology.js
 *    datedTreeCrown draws the fall's at 0.9); the sprays here are drawn a little larger, so the
 *    mid level's cards close up into a crown with sky in its gaps rather than cards with sky
 *    between them. And each mass of leaves leans toward a second palette (the summer's green
 *    still on the inside of an October crown; in July, a yellower green), so the one spray the
 *    atlas paints, drawn on many cards, is not one colour repeated across the crown. Same
 *    cards, same triangles, the same draw calls.
 *
 * A reconstruction, as the planting is (docs/LIBERTIES.md L-1871-streetscape): no record measures
 * the 1871 trees' girth or crowns.
 */

/** The girth the wood is drawn at against the girth its skeleton grows at. */
export const GIRTH_K_1871 = Object.freeze({ ulmus_americana: 0.7, acer_saccharinum: 0.6, populus_deltoides: 0.6 });
/** Circumferences of wood one bark tile runs along (tree-model.js tube draws 1.5). */
export const BARK_RUN_1871 = Object.freeze({ ulmus_americana: 3.5, acer_saccharinum: 3.0, populus_deltoides: 3.5 });
/** The leaf sprays' size against the dated crown's, in leaf (spring's tufts and winter are left alone). */
export const LEAF_SCALE_K_1871 = 1.15;
/** How far a mass of leaves may lean toward the second palette (0 none, 1 all the way). */
export const MOTTLE_K_1871 = Object.freeze({ summer: 0.45, fall: 0.6 });
/** July's second palette: a yellower, sun-faded green. */
const SUMMER_MOTTLE = Object.freeze({ dark: 0x56662e, light: 0xa3ad5c });

/**
 * The 1871 street tree's spec, from the spec street-trees.js grows for `mode` (`summer`, `spring`,
 * `fall`, `winter`). Returns a new spec; `spec` is not changed. A species not in the tables keeps
 * its own wood and bark.
 */
export function streetHabit1871(spec, mode) {
  if (!spec) return spec;
  const id = spec.speciesId;
  const out = { ...spec };
  const girth = GIRTH_K_1871[id];
  if (girth) out.woodK = girth;
  const run = BARK_RUN_1871[id];
  if (run) out.barkRun = run;
  if (mode === 'summer' || mode === 'fall') {
    out.leafScaleK = LEAF_SCALE_K_1871;
    // fall: toward the summer's own green, which an October crown still holds inside; summer: a yellower green
    const second = mode === 'fall' ? (spec.summerPalette ?? null) : SUMMER_MOTTLE;
    if (second && Number.isFinite(second.dark) && Number.isFinite(second.light)) {
      out.mottle = { dark: second.dark, light: second.light, k: MOTTLE_K_1871[mode] };
    }
  }
  return out;
}
