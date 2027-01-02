/**
 * tree-model.js — one tree of a species, grown as wood and leaf, built ONCE as
 * a template and stood wherever the planters put it (T-2743).
 *
 * WHY A GROWN TREE. The timber was a bole, a few straight limbs and a handful of
 * spray balls (`trees.js` addTree): from forty metres it read as a tree, from
 * ten it read as green clouds on a pole, and every species drew the same
 * architecture at a different size. A tree a visitor can name is named by its
 * ARCHITECTURE first — the elm's vase, the bur oak's low crooked horizontals,
 * the cottonwood's few massive ascending limbs, the willow's leaning stems —
 * and by its bark second; the leaf is the last thing the eye resolves.
 * So each species here carries an architecture (`ARCH`), and the tree is grown
 * from it: a trunk with its root flare, scaffold limbs at the species' angle,
 * branches off those toward the species' crown envelope, and foliage clumped
 * at the ends of the branches the way leaves are carried, with sky between the
 * clumps.
 *
 * WHAT IS EVIDENCE AND WHAT IS NOT. Nothing here is a source about a particular
 * tree of 1812 or 1835. The species, the height and crown bands and the July
 * colours stay the zone records' (`data/flora/zones/`); this file only decides
 * how a tree of that species is put together, from the species' ordinary
 * botanical habit (the `ARCH` table below), and it is recorded as a liberty
 * (docs/LIBERTIES.md L-tree-architecture-2743).
 *
 * THREE DETAIL LEVELS of one grown tree, never three different trees: `near`
 * draws every branch to the third order and a leaf clump per twig; `mid` drops
 * the third order and carries the same foliage on fewer, larger cards; `far`
 * keeps the trunk and scaffolds and a few broad cards that hold the crown's
 * silhouette. The skeleton and the clump centres are grown once, so the three
 * agree on where the tree's mass is and the swap between them is a change of
 * grain, not of shape.
 */

import * as THREE from 'three';
import { datedLeafColour, flowerStage } from './tree-phenology.js';
import { blossom } from './blossom.js';

/** T-2784: the open plain's shrubs draw their stems with fewer sides at the
 *  near level (the trunk's, the stems', the twigs'), since a cane is a few
 *  millimetres to a centimetre thick; the coarser levels are the shared ones. */
const PRAIRIE_SIDES = { near: [5, 4, 3, 0] };

/* -------------------------------------------------------------------------- */
/* the species' habits                                                         */
/* -------------------------------------------------------------------------- */

/**
 * The architecture of each species, as an open-grown or stand-grown tree of the
 * Chicago lake plain would carry it. Every number is a reconstruction bounded
 * by the species' ordinary habit; none is a measurement of a tree that stood.
 *
 *   crown     envelope: 'oval' | 'vase' | 'spread' | 'round' | 'column' | 'cone' | 'spire' | 'irregular'
 *   crownBase where the crown begins, as a fraction of height (the clear bole)
 *   fork      'decurrent' (the trunk breaks into scaffolds) | 'excurrent' (a
 *             leader runs to the top and carries laterals)
 *   stems     [min, max] co-dominant stems from the ground (willows, silver maple);
 *             `stemSplay` their lean out of the clump, degrees (10 unless the species says)
 *   scaffolds [min, max] major limbs at the fork
 *   limbAngle degrees from vertical of a scaffold leaving the trunk
 *   rise      how the limb turns as it grows: > 0 climbs (cottonwood, elm),
 *             < 0 sags (bur oak, white oak); per metre of limb
 *   twist     tortuosity: 0 straight, 1 the bur oak's elbows
 *   order2    [count per limb, angle from the limb] for the second order
 *   order3    the same for the third
 *   droop     how far the twig ends hang (elm, willow)
 *   clump     foliage clump radius as a fraction of crown radius (`clumpMin`
 *             its floor in metres, 0.7 unless the species says)
 *   density   clumps per metre of terminal branch
 *   leaf      the leaf-atlas family; bark the bark tile
 *   core      a SHEARED plant's dense inner foliage, as a share of the crown's
 *             envelope (T-1934; the arborvitae cone, ball and standard): see clippedFoliage
 */
export const ARCH = {
  populus_deltoides: {
    crown: 'irregular', crownBase: 0.34, fork: 'decurrent', stems: [1, 2], scaffolds: [3, 5],
    limbAngle: 32, rise: 0.05, twist: 0.45, order2: [5, 42], order3: [3, 46], droop: 0.10,
    clump: 0.17, density: 0.80, gaps: 0.40, leaf: 'poplar', bark: 'furrowed',
  },
  populus_deltoides_dune: {
    crown: 'irregular', crownBase: 0.14, fork: 'decurrent', stems: [1, 3], scaffolds: [3, 4],
    limbAngle: 48, rise: 0.02, twist: 0.65, order2: [4, 48], order3: [2, 50], droop: 0.06,
    clump: 0.20, density: 0.85, gaps: 0.42, leaf: 'poplar', bark: 'furrowed',
  },
  salix_nigra: {
    crown: 'irregular', crownBase: 0.18, fork: 'decurrent', stems: [2, 4], scaffolds: [2, 3],
    limbAngle: 30, rise: 0.02, twist: 0.50, order2: [5, 38], order3: [3, 40], droop: 0.35,
    clump: 0.18, density: 1.0, gaps: 0.32, leaf: 'willow', bark: 'furrowed_dark',
  },
  salix_amygdaloides: {
    crown: 'irregular', crownBase: 0.20, fork: 'decurrent', stems: [1, 3], scaffolds: [2, 4],
    limbAngle: 34, rise: 0.02, twist: 0.45, order2: [5, 40], order3: [3, 42], droop: 0.30,
    clump: 0.18, density: 1.0, gaps: 0.32, leaf: 'willow', bark: 'furrowed_dark',
  },
  acer_saccharinum: {
    crown: 'vase', crownBase: 0.18, fork: 'decurrent', stems: [1, 3], scaffolds: [3, 5],
    limbAngle: 24, rise: 0.04, twist: 0.25, order2: [6, 40], order3: [4, 42], droop: 0.12,
    clump: 0.15, density: 1.15, gaps: 0.28, leaf: 'maple', bark: 'shaggy',
  },
  ulmus_americana: {
    crown: 'vase', crownBase: 0.32, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 6],
    limbAngle: 22, rise: 0.02, twist: 0.20, order2: [6, 44], order3: [4, 48], droop: 0.42,
    clump: 0.14, density: 1.20, gaps: 0.26, leaf: 'elm', bark: 'interlaced',
  },
  // T-3017 — THE OPEN-GROWN AMERICAN ELM, the 1904 parkway's (`spec.arch`). The
  // owner, 2026-10-22, with two photographs of street elms: the grown crowns read
  // "as fans of leaves and not branches with variation". An open-grown elm is the
  // fountain everyone knows it by: a clear bole to about a third of its height,
  // with two to four unevenly spaced ascending limbs that fork
  // again, and arch outward, the outer branches long and the twigs hanging in a
  // fringe below them, so the crown is widest near its top, flat-domed, and open
  // underneath where the limbs show. `elm` switches growSkeleton to growElm;
  // its numbers are the habit's, reconstructed (docs/LIBERTIES.md
  // L-elm-vase-3017).
  ulmus_americana_vase: {
    crown: 'elm', crownBase: 0.30, fork: 'decurrent', stems: [1, 1], scaffolds: [2, 4],
    limbAngle: 20, rise: 0.02, twist: 0.18, order2: [5, 46], order3: [4, 0], droop: 0.55,
    clump: 0.10, clumpMin: 0.62, density: 1.0, gaps: 0.30, leaf: 'elm', bark: 'interlaced',
    // Distant wood budgets for stems over 16 cm. T-4278 keeps the fork
    // even when a slender tree would otherwise be left with no arms.
    // T-3032: full wood down to 4.5 cm at mid, tapering tips below it.
    // Three-sided wood down to 10 cm at far, 12 cm on the phone.
    farBins: [8, 3], sides: { near: [10, 7, 4, 3], far: [3, 3, 0, 0], distant: [3, 3, 0, 0] },
    minRad: { mid: 0.045, far: 0.1, distant: 0.16 }, minRadCoarse: { far: 0.12 }, elm: true,
  },
  // T-3164 — A YOUNG PARKWAY ELM'S HEAD, before it vases. The 1894 Inland
  // conservatory plate and Lowe's c. 1897 print both show the parkway tree before
  // the 1800 Calumet gate as one straight leader running up through its crown, its
  // limbs leaving it from about 3 m and spreading wide and low in an open head
  // over the walk: the habit of an elm still on its central leader, not the
  // forked fountain of the grown street elm above. The habit is read off the two
  // pictures; these numbers are reconstructed (docs/LIBERTIES.md
  // L-pullman-18th-street-trees-1934). Only a pictured tree that names
  // `form: 'broad_head'` grows on it (street-trees.js).
  ulmus_americana_young: {
    crown: 'round', crownBase: 0.30, fork: 'excurrent', stems: [1, 1], scaffolds: [6, 8],
    limbAngle: 52, rise: 0.03, twist: 0.22, order2: [5, 46], order3: [3, 48], droop: 0.14,
    clump: 0.08, clumpMin: 0.45, density: 0.70, gaps: 0.50, leaf: 'elm', bark: 'interlaced',
    winter: 'fringe',
  },
  // T-4953. The thin young trees of the 1893 fair (Official Views plates 49 and 105): small
  // separate tufts on light limbs, with sky and buildings showing between them.
  fair_young_open: {
    crown: 'irregular', crownBase: 0.28, fork: 'excurrent', stems: [1, 1], scaffolds: [7, 10],
    limbAngle: 46, rise: 0.03, twist: 0.34, order2: [5, 46], order3: [3, 48], droop: 0.10,
    clump: 0.085, clumpMin: 0.42, density: 0.85, gaps: 0.36, leaf: 'elm', bark: 'interlaced',
  },
  // T-1934 — THE SAME YOUNG ELM, LIMBED UP. Taylor's 16555, at 16 m, draws the tree at
  // 18th Street's Calumet corner as one slender leader clear to about 5 m before its
  // first limbs, and 16554 sees its crown start as high; the head above is the young
  // elm's. Only the crown base differs (docs/LIBERTIES.md
  // L-pullman-18th-street-trees-1934). A pictured tree names it as `form: 'limbed_head'`.
  ulmus_americana_young_limbed: {
    crown: 'round', crownBase: 0.44, fork: 'excurrent', stems: [1, 1], scaffolds: [6, 8],
    limbAngle: 52, rise: 0.03, twist: 0.22, order2: [5, 46], order3: [3, 48], droop: 0.14,
    clump: 0.08, clumpMin: 0.45, density: 0.70, gaps: 0.50, leaf: 'elm', bark: 'interlaced',
    winter: 'fringe',
  },
  // T-1881 — THE PARKWAY ELM DRAWN UP TALL ON ITS LEADER. The Detroit print (1897-1901) and
  // Taylor's no. 1445 draw the trees before 1729 Prairie and along its 18th Street flank as
  // one straight leader clear to about the second storey (8-12 m), then a narrow head only
  // 5-6 m across on a tree 15-20 m tall: a tree grown up in a file, not the open-grown
  // elm's low fork. The young elm's habit, its crown base raised and its limbs steeper
  // (docs/LIBERTIES.md L-pullman-18th-street-trees-1934). A pictured tree names it as
  // `form: 'high_head'`.
  ulmus_americana_high: {
    crown: 'round', crownBase: 0.45, fork: 'excurrent', stems: [1, 1], scaffolds: [8, 11],
    limbAngle: 44, rise: 0.05, twist: 0.22, order2: [6, 44], order3: [4, 46], droop: 0.12,
    clump: 0.08, clumpMin: 0.45, density: 0.70, gaps: 0.50, leaf: 'elm', bark: 'interlaced',
    winter: 'fringe',
  },
  fraxinus_pennsylvanica: {
    crown: 'oval', crownBase: 0.36, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 5],
    limbAngle: 34, rise: 0.06, twist: 0.20, order2: [5, 44], order3: [3, 44], droop: 0.10,
    clump: 0.17, density: 0.95, gaps: 0.34, leaf: 'compound', bark: 'interlaced',
  },
  fraxinus_nigra: {
    crown: 'column', crownBase: 0.42, fork: 'excurrent', stems: [1, 1], scaffolds: [5, 8],
    limbAngle: 48, rise: 0.08, twist: 0.20, order2: [4, 44], order3: [2, 44], droop: 0.08,
    clump: 0.20, density: 0.85, gaps: 0.36, leaf: 'compound', bark: 'corky',
  },
  quercus_bicolor: {
    crown: 'round', crownBase: 0.30, fork: 'decurrent', stems: [1, 1], scaffolds: [4, 6],
    limbAngle: 58, rise: -0.02, twist: 0.65, order2: [6, 48], order3: [4, 52], droop: 0.20,
    clump: 0.15, density: 1.10, gaps: 0.30, leaf: 'oak_round', bark: 'plated',
  },
  celtis_occidentalis: {
    crown: 'oval', crownBase: 0.34, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 5],
    limbAngle: 38, rise: 0.03, twist: 0.40, order2: [5, 48], order3: [3, 50], droop: 0.22,
    clump: 0.16, density: 1.0, gaps: 0.32, leaf: 'elm', bark: 'warty',
  },
  juglans_nigra: {
    crown: 'round', crownBase: 0.45, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 4],
    limbAngle: 42, rise: 0.02, twist: 0.35, order2: [4, 46], order3: [2, 48], droop: 0.12,
    clump: 0.20, density: 0.75, gaps: 0.42, leaf: 'compound', bark: 'blocky',
  },
  platanus_occidentalis: {
    crown: 'irregular', crownBase: 0.30, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 5],
    limbAngle: 46, rise: 0.0, twist: 0.70, order2: [5, 50], order3: [3, 52], droop: 0.14,
    clump: 0.18, density: 0.85, gaps: 0.38, leaf: 'maple', bark: 'sycamore',
  },
  salix_interior: {
    crown: 'irregular', crownBase: 0.05, fork: 'decurrent', stems: [6, 11], scaffolds: [0, 0],
    limbAngle: 14, rise: 0.08, twist: 0.30, order2: [3, 30], order3: [0, 0], droop: 0.25,
    clump: 0.30, density: 1.2, gaps: 0.22, leaf: 'willow', bark: 'smooth',
  },
  tilia_americana: {
    crown: 'oval', crownBase: 0.26, fork: 'excurrent', stems: [1, 2], scaffolds: [7, 10],
    limbAngle: 58, rise: 0.06, twist: 0.20, order2: [5, 46], order3: [3, 46], droop: 0.12,
    clump: 0.14, density: 1.30, gaps: 0.22, leaf: 'heart', bark: 'ridged',
  },
  acer_saccharum: {
    crown: 'oval', crownBase: 0.30, fork: 'decurrent', stems: [1, 1], scaffolds: [4, 6],
    limbAngle: 32, rise: 0.06, twist: 0.25, order2: [6, 44], order3: [4, 44], droop: 0.08,
    clump: 0.14, density: 1.30, gaps: 0.22, leaf: 'maple', bark: 'shaggy',
  },
  quercus_rubra: {
    crown: 'round', crownBase: 0.36, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 5],
    limbAngle: 42, rise: 0.02, twist: 0.45, order2: [5, 48], order3: [3, 50], droop: 0.10,
    clump: 0.16, density: 1.05, gaps: 0.30, leaf: 'oak_pointed', bark: 'ridged',
  },
  ostrya_virginiana: {
    crown: 'oval', crownBase: 0.30, fork: 'excurrent', stems: [1, 1], scaffolds: [6, 9],
    limbAngle: 58, rise: 0.0, twist: 0.30, order2: [4, 44], order3: [2, 44], droop: 0.20,
    clump: 0.20, density: 1.1, gaps: 0.28, leaf: 'elm', bark: 'shaggy',
  },
  quercus_macrocarpa: {
    crown: 'spread', crownBase: 0.24, fork: 'decurrent', stems: [1, 1], scaffolds: [4, 6],
    limbAngle: 66, rise: -0.03, twist: 0.90, order2: [6, 52], order3: [4, 56], droop: 0.12,
    clump: 0.14, density: 0.95, gaps: 0.36, leaf: 'oak_round', bark: 'blocky',
  },
  quercus_alba: {
    crown: 'spread', crownBase: 0.26, fork: 'decurrent', stems: [1, 1], scaffolds: [4, 6],
    limbAngle: 62, rise: -0.02, twist: 0.70, order2: [6, 50], order3: [4, 52], droop: 0.10,
    clump: 0.14, density: 1.0, gaps: 0.32, leaf: 'oak_round', bark: 'plated',
  },
  // T-4629 — THE SMALL OAK ON A CLEAR STEM. The owner's audit of 1871 (2026-12-24) found the old
  // cemetery's small oaks standing as crowns "on the ground with no trunk": at sapling size the
  // open-grown white oak's low crown base (0.26 of its height) left under a metre of stem. A young
  // oak in rank grass carries its head higher: the white oak's habit, its crown base raised
  // (docs/LIBERTIES.md L-1871-landmarks-4629). street-trees.js FORMS.small_oak names it.
  quercus_alba_small: {
    crown: 'spread', crownBase: 0.44, fork: 'decurrent', stems: [1, 1], scaffolds: [4, 6],
    limbAngle: 62, rise: -0.02, twist: 0.70, order2: [6, 50], order3: [4, 52], droop: 0.10,
    clump: 0.14, density: 1.0, gaps: 0.32, leaf: 'oak_round', bark: 'plated',
  },
  quercus_velutina: {
    crown: 'irregular', crownBase: 0.30, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 5],
    limbAngle: 52, rise: 0.0, twist: 0.75, order2: [5, 50], order3: [3, 52], droop: 0.10,
    clump: 0.15, density: 0.95, gaps: 0.36, leaf: 'oak_pointed', bark: 'blocky',
  },
  carya_ovata: {
    crown: 'column', crownBase: 0.44, fork: 'excurrent', stems: [1, 1], scaffolds: [6, 9],
    limbAngle: 46, rise: 0.06, twist: 0.30, order2: [4, 44], order3: [2, 44], droop: 0.10,
    clump: 0.18, density: 0.90, gaps: 0.36, leaf: 'compound', bark: 'shaggy_strips',
  },
  populus_tremuloides: {
    crown: 'column', crownBase: 0.45, fork: 'excurrent', stems: [1, 1], scaffolds: [6, 9],
    limbAngle: 48, rise: 0.08, twist: 0.25, order2: [3, 44], order3: [2, 44], droop: 0.06,
    clump: 0.22, density: 0.85, gaps: 0.40, leaf: 'aspen', bark: 'aspen',
  },
  populus_balsamifera: {
    crown: 'column', crownBase: 0.40, fork: 'excurrent', stems: [1, 1], scaffolds: [6, 9],
    limbAngle: 42, rise: 0.10, twist: 0.25, order2: [3, 40], order3: [2, 40], droop: 0.06,
    clump: 0.22, density: 0.85, gaps: 0.38, leaf: 'poplar', bark: 'smooth',
  },
  // T-2768 — THE SAND HILLS' CONIFERS. "Low cedar trees, ground pine, and sand
  // cherry bushes" (Clarke 1890, south of the town); "stunted cedars, pines, and
  // dwarf-willow trees" (Wau-Bun 1856, north of it). The eastern red cedar of
  // an open dune: a dense cone foliated almost to the sand, the leader often
  // lost to wind so the top is blunt and the cone lopsided; shredding stringy
  // bark. Scale-leaf sprays, so `density` is the highest here and `gaps` low:
  // a cedar is a dark solid, not a lattice.
  juniperus_virginiana: {
    crown: 'cone', crownBase: 0.04, fork: 'excurrent', stems: [1, 1], scaffolds: [18, 26],
    limbAngle: 58, rise: 0.10, twist: 0.35, order2: [4, 42], order3: [2, 40], droop: 0.04,
    clump: 0.22, clumpMin: 0.26, density: 1.45, gaps: 0.10, leaf: 'scale', bark: 'shaggy_strips',
    farBins: [3, 2],
  },
  // The pine neither witness names. Jack pine is the pine of the established
  // Lake Michigan dune ridges (Cowles 1899), and "stunted" fits it: an open,
  // irregular crown of crooked whorled limbs carried low on the stem, needles in
  // brushes at the shoot ends, dark scaly bark.
  pinus_banksiana: {
    crown: 'irregular', crownBase: 0.14, fork: 'excurrent', stems: [1, 1], scaffolds: [11, 15],
    limbAngle: 70, rise: 0.03, twist: 0.85, order2: [4, 50], order3: [2, 46], droop: 0.03,
    clump: 0.17, clumpMin: 0.40, density: 0.80, gaps: 0.50, leaf: 'needle', bark: 'blocky',
    farBins: [4, 2],
  },
  // T-2807 — THE THICKET AT THE WOODS' EDGE. Where the North Side wood and the
  // river woods meet the prairie the fire stops, and the shrubs that resprout
  // after it stand in a band: hazel (the land survey's own undergrowth for the
  // township), wild plum, hawthorn and gray dogwood. Each is a clump of stems
  // from the ground, not a small tree, so `stems` carries the count and
  // `scaffolds` is empty: each stem runs on as its own leader (the sandbar
  // willow's habit, above). `stemSplay` is how far the outer stems lean out of
  // the clump, degrees from vertical; hazel's arch out, dogwood's stand up.
  corylus_americana: {
    crown: 'round', crownBase: 0.08, fork: 'decurrent', stems: [7, 12], scaffolds: [0, 0],
    stemSplay: 24, limbAngle: 18, rise: 0.02, twist: 0.30, order2: [4, 44], order3: [0, 0],
    droop: 0.16, clump: 0.24, clumpMin: 0.34, density: 1.30, gaps: 0.18, leaf: 'elm', bark: 'smooth',
    farBins: [4, 2],
  },
  // Wild plum suckers into thickets but each stem is a small crooked tree: a few
  // stems, a short bole, a round head of zigzag twigs, dark lenticelled bark.
  prunus_americana: {
    crown: 'round', crownBase: 0.28, fork: 'decurrent', stems: [2, 4], scaffolds: [3, 5],
    stemSplay: 16, limbAngle: 48, rise: 0.0, twist: 0.65, order2: [4, 50], order3: [0, 0],
    droop: 0.08, clump: 0.26, clumpMin: 0.36, density: 1.15, gaps: 0.30, leaf: 'elm', bark: 'smooth',
    farBins: [4, 2],
  },
  // Hawthorn: a low, flat-topped, spreading head on one to three crooked stems,
  // the limbs held out nearly level, scaly grey bark; small lobed leaves.
  crataegus_spp: {
    crown: 'spread', crownBase: 0.24, fork: 'decurrent', stems: [1, 3], scaffolds: [4, 6],
    stemSplay: 14, limbAngle: 62, rise: -0.02, twist: 0.75, order2: [4, 56], order3: [0, 0],
    droop: 0.06, clump: 0.24, clumpMin: 0.34, density: 1.20, gaps: 0.30, leaf: 'maple', bark: 'blocky',
    farBins: [4, 2],
  },
  // Gray dogwood: many upright grey stems in a dense colony, a rounded top of
  // opposite, entire leaves.
  cornus_racemosa: {
    crown: 'round', crownBase: 0.10, fork: 'decurrent', stems: [8, 13], scaffolds: [0, 0],
    stemSplay: 12, limbAngle: 14, rise: 0.04, twist: 0.25, order2: [3, 38], order3: [0, 0],
    droop: 0.06, clump: 0.24, clumpMin: 0.32, density: 1.30, gaps: 0.16, leaf: 'heart', bark: 'smooth',
    farBins: [4, 2],
  },
  populus_nigra_italica: {
    crown: 'column', crownBase: 0.06, fork: 'excurrent', stems: [1, 1], scaffolds: [16, 22],
    limbAngle: 16, rise: 0.12, twist: 0.10, order2: [3, 22], order3: [0, 0], droop: 0.0,
    clump: 0.62, density: 1.6, gaps: 0.18, leaf: 'poplar', bark: 'furrowed',
  },
  // T-2809 — THE FORT'S AND DR. HARMON'S YOUNG FRUIT TREES, and the currants
  // beside them. Nursery stock headed low: a short clear stem, three to five
  // scaffold limbs held wide, a round open head. Apple carries oval toothed
  // leaves on scaly grey wood; sour cherry is more upright, on smooth banded
  // bark; peach is the most open, a vase of a few limbs with long narrow
  // leaves (the willow sprays). The currant is a clump of arching stems from
  // the ground with lobed leaves (the maple sprays, at its own small size).
  malus_domestica: {
    crown: 'round', crownBase: 0.30, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 5],
    limbAngle: 54, rise: 0.0, twist: 0.55, order2: [4, 48], order3: [2, 50], droop: 0.10,
    clump: 0.24, clumpMin: 0.30, density: 1.15, gaps: 0.30, leaf: 'elm', bark: 'plated',
    farBins: [4, 2],
  },
  prunus_cerasus: {
    crown: 'round', crownBase: 0.30, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 5],
    limbAngle: 42, rise: 0.04, twist: 0.40, order2: [4, 44], order3: [2, 46], droop: 0.14,
    clump: 0.24, clumpMin: 0.28, density: 1.15, gaps: 0.30, leaf: 'elm', bark: 'smooth',
    farBins: [4, 2],
  },
  prunus_persica: {
    crown: 'vase', crownBase: 0.22, fork: 'decurrent', stems: [1, 1], scaffolds: [3, 4],
    limbAngle: 40, rise: 0.04, twist: 0.35, order2: [4, 42], order3: [2, 44], droop: 0.12,
    clump: 0.24, clumpMin: 0.28, density: 1.05, gaps: 0.36, leaf: 'willow', bark: 'smooth',
    farBins: [4, 2],
  },
  ribes_spp: {
    crown: 'round', crownBase: 0.06, fork: 'decurrent', stems: [6, 10], scaffolds: [0, 0],
    stemSplay: 26, limbAngle: 16, rise: 0.02, twist: 0.30, order2: [3, 40], order3: [0, 0],
    droop: 0.18, clump: 0.26, clumpMin: 0.20, density: 1.30, gaps: 0.20, leaf: 'maple', bark: 'smooth',
    farBins: [4, 2],
  },
  // T-2784 — THE OPEN PLAIN'S SHRUBS. The prairie's own are knee- to waist-high
  // and resprout from the root after every fire, so each is a low clump of
  // canes rather than a bush with a stem: wild rose a loose colony of thin
  // arching canes with pinnate leaves; New Jersey tea a tight dome of many
  // slender stems off a woody crown; leadplant a few grey wands. The slough
  // edge's are taller: pussy willow a clump of upright stems that branch, the
  // slender willow a sheaf of thin straight wands, buttonbush a rounded bush of
  // crooked spreading stems with broad glossy leaves, meadowsweet a stand of
  // upright wands. Small clumps (`clumpMin`) so a knee-high shrub's leaf is not
  // a tree's. Habits, not measurements (docs/LIBERTIES.md L-prairie-woody-2784).
  // `sides` (PRAIRIE_SIDES): a cane a centimetre thick is a few pixels at any
  // range a visitor stands from it, so the near level's wood is cut sides.
  rosa_spp: {
    cane: 0.95, crown: 'round', crownBase: 0.12, fork: 'decurrent', stems: [5, 8], scaffolds: [0, 0],
    stemSplay: 28, limbAngle: 20, rise: 0.0, twist: 0.35, order2: [3, 46], order3: [0, 0],
    droop: 0.22, clump: 0.30, clumpMin: 0.12, density: 1.20, gaps: 0.26, leaf: 'compound', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES,
  },
  ceanothus_americanus: {
    crown: 'round', crownBase: 0.16, fork: 'decurrent', stems: [7, 11], scaffolds: [0, 0],
    stemSplay: 20, limbAngle: 18, rise: 0.03, twist: 0.25, order2: [3, 42], order3: [0, 0],
    droop: 0.06, clump: 0.30, clumpMin: 0.12, density: 1.30, gaps: 0.18, leaf: 'elm', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES,
  },
  amorpha_canescens: {
    crown: 'round', crownBase: 0.20, fork: 'decurrent', stems: [4, 7], scaffolds: [0, 0],
    stemSplay: 16, limbAngle: 14, rise: 0.04, twist: 0.20, order2: [2, 40], order3: [0, 0],
    droop: 0.04, clump: 0.32, clumpMin: 0.10, density: 1.20, gaps: 0.24, leaf: 'compound', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES,
  },
  salix_discolor: {
    crown: 'irregular', crownBase: 0.10, fork: 'decurrent', stems: [4, 7], scaffolds: [0, 0],
    stemSplay: 16, limbAngle: 16, rise: 0.06, twist: 0.30, order2: [4, 36], order3: [0, 0],
    droop: 0.12, clump: 0.24, clumpMin: 0.30, density: 1.15, gaps: 0.24, leaf: 'willow', bark: 'smooth',
    farBins: [4, 2], sides: PRAIRIE_SIDES,
  },
  salix_petiolaris: {
    crown: 'round', crownBase: 0.08, fork: 'decurrent', stems: [8, 12], scaffolds: [0, 0],
    stemSplay: 13, limbAngle: 12, rise: 0.06, twist: 0.20, order2: [3, 30], order3: [0, 0],
    droop: 0.14, clump: 0.26, clumpMin: 0.24, density: 1.25, gaps: 0.20, leaf: 'willow', bark: 'smooth',
    farBins: [4, 2], sides: PRAIRIE_SIDES,
  },
  cephalanthus_occidentalis: {
    crown: 'round', crownBase: 0.14, fork: 'decurrent', stems: [3, 6], scaffolds: [0, 0],
    stemSplay: 24, limbAngle: 30, rise: 0.0, twist: 0.60, order2: [4, 50], order3: [0, 0],
    droop: 0.08, clump: 0.26, clumpMin: 0.28, density: 1.20, gaps: 0.26, leaf: 'heart', bark: 'smooth',
    farBins: [4, 2], sides: PRAIRIE_SIDES,
  },
  spiraea_alba: {
    crown: 'column', crownBase: 0.14, fork: 'decurrent', stems: [8, 13], scaffolds: [0, 0],
    stemSplay: 10, limbAngle: 10, rise: 0.04, twist: 0.15, order2: [2, 36], order3: [0, 0],
    droop: 0.04, clump: 0.28, clumpMin: 0.12, density: 1.30, gaps: 0.20, leaf: 'willow', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES,
  },
  // T-3223 — THE 1904 FRONT YARDS' GARDEN PLANTS (front-yards.js). The nursery
  // shrubs a Prairie Avenue yard was planted from in the 1890s: lilac, a tall
  // clump of grey upright stems with broad heart leaves; Van Houtte's spiraea,
  // a fountain of thin canes arching to the ground; the smooth hydrangea, a
  // low dome of soft stems carrying its white July heads; the garden rose; and
  // the American arborvitae, sheared to a cone or a ball. The bedding plants of
  // the round beds are grown on the same path at their own small size: the
  // scarlet geranium's mound of round leaves and umbels, and coleus. Habits, not measurements of a plant that
  // grew (docs/LIBERTIES.md L-prairie-front-yards-3203).
  syringa_vulgaris: {
    crown: 'irregular', crownBase: 0.16, fork: 'decurrent', stems: [6, 10], scaffolds: [0, 0],
    stemSplay: 13, limbAngle: 12, rise: 0.05, twist: 0.30, order2: [4, 34], order3: [2, 38],
    droop: 0.05, clump: 0.20, clumpMin: 0.26, density: 1.35, gaps: 0.16, leaf: 'heart', bark: 'smooth',
    farBins: [4, 2], sides: PRAIRIE_SIDES, stemK: 0.7,
  },
  spiraea_vanhouttei: {
    cane: 1.14, crown: 'round', crownBase: 0.04, fork: 'decurrent', stems: [12, 18], scaffolds: [0, 0],
    stemSplay: 38, limbAngle: 26, rise: -0.05, twist: 0.20, order2: [4, 42], order3: [0, 0],
    droop: 0.42, clump: 0.20, clumpMin: 0.13, density: 1.55, gaps: 0.10, leaf: 'elm', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES, stemK: 0.75,
  },
  hydrangea_arborescens: {
    cane: 0.82, crown: 'round', crownBase: 0.05, fork: 'decurrent', stems: [10, 15], scaffolds: [0, 0],
    stemSplay: 22, limbAngle: 18, rise: 0.02, twist: 0.20, order2: [3, 40], order3: [0, 0],
    droop: 0.10, clump: 0.26, clumpMin: 0.16, density: 1.55, gaps: 0.08, leaf: 'heart', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES, shellK: 6, stemK: 0.7,
  },
  rosa_garden: {
    cane: 0.86, crown: 'round', crownBase: 0.10, fork: 'decurrent', stems: [6, 9], scaffolds: [0, 0],
    stemSplay: 22, limbAngle: 18, rise: 0.01, twist: 0.35, order2: [3, 46], order3: [0, 0],
    droop: 0.14, clump: 0.26, clumpMin: 0.12, density: 1.45, gaps: 0.14, leaf: 'compound', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES, stemK: 0.7,
  },
  thuja_occidentalis: {
    crown: 'cone', crownBase: 0.02, fork: 'excurrent', stems: [1, 1], scaffolds: [30, 40],
    limbAngle: 62, rise: 0.10, twist: 0.20, order2: [3, 40], order3: [0, 0], droop: 0.0,
    clump: 0.26, clumpMin: 0.18, density: 2.0, gaps: 0.02, leaf: 'scale', bark: 'shaggy_strips',
    farBins: [3, 2], shellK: 22, core: 0.8,
  },
  // T-1934: arborvitae clipped to a column, as the Pullman palm house's terrace grows four
  // in Taylor's 16554 (and three in 16555): a dense dark shape near its full width up to about
  // two fifths of its height, then tapering to a blunt point, where the yard's cone is widest
  // at its foot. The same plant as the cone, sheared to another shape.
  thuja_column: {
    crown: 'spire', crownBase: 0.02, fork: 'excurrent', stems: [1, 1], scaffolds: [30, 40],
    limbAngle: 62, rise: 0.10, twist: 0.20, order2: [3, 40], order3: [0, 0], droop: 0.0,
    clump: 0.26, clumpMin: 0.18, density: 2.0, gaps: 0.02, leaf: 'scale', bark: 'shaggy_strips',
    farBins: [3, 2], shellK: 22, core: 0.8,
  },
  thuja_globe: {
    crown: 'round', crownBase: 0.03, fork: 'decurrent', stems: [5, 8], scaffolds: [0, 0],
    stemSplay: 30, limbAngle: 30, rise: 0.04, twist: 0.20, order2: [4, 44], order3: [0, 0], droop: 0.0,
    clump: 0.26, clumpMin: 0.15, density: 1.8, gaps: 0.02, leaf: 'scale', bark: 'shaggy_strips',
    farBins: [3, 2], sides: PRAIRIE_SIDES, shellK: 26, stemK: 0.6, core: 0.8,
  },
  // T-1934: an evergreen sheared to a ball on one clear stem, the tubbed standard of the
  // Pullman palm house's terrace in the 1894 Inland plate: the stem bare to about half the
  // plant's height, then a dense clipped head.
  standard_ball: {
    crown: 'ball', crownBase: 0.42, fork: 'decurrent', stems: [1, 1], scaffolds: [6, 8],
    limbAngle: 38, rise: 0.04, twist: 0.15, order2: [4, 44], order3: [0, 0], droop: 0.0,
    clump: 0.26, clumpMin: 0.15, density: 1.9, gaps: 0.02, leaf: 'scale', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES, shellK: 26, stemK: 0.5, core: 0.8, headK: 1.0,
  },
  // T-1934: a palm house's palm set out in its tub for the summer, as Taylor's 16555 shows
  // one on the Pullman terrace before the drum: a short stout stem and a head of long
  // pinnate fronds that leave it steeply and arch over (`rise` < 0 sags each frond), the
  // leaf carried along the fronds themselves, no twigs and no clipped shell.
  phoenix_tub: {
    crown: 'spread', crownBase: 0.04, fork: 'decurrent', stems: [1, 1], scaffolds: [18, 22],
    limbAngle: 60, rise: -0.42, twist: 0.04, order2: [0, 0], order3: [0, 0], droop: 0.0,
    clump: 0.09, clumpMin: 0.08, density: 4.2, gaps: 0.02, leaf: 'compound', bark: 'shaggy',
    farBins: [3, 2], sides: PRAIRIE_SIDES, shellK: 0, stemK: 0.3,
  },
  pelargonium_bed: {
    crown: 'round', crownBase: 0.06, fork: 'decurrent', stems: [6, 9], scaffolds: [0, 0],
    stemSplay: 28, limbAngle: 30, rise: 0.02, twist: 0.30, order2: [2, 46], order3: [0, 0],
    droop: 0.04, clump: 0.2, clumpMin: 0.07, density: 1.4, gaps: 0.04, leaf: 'heart', bark: 'smooth',
    farBins: [3, 2], sides: PRAIRIE_SIDES, shellK: 5, stemK: 0.55,
  },
};

/** A species with no habit of its own grows as the form its record names. */
const ARCH_OF_FORM = {
  gallery: 'fraxinus_pennsylvanica', open: 'quercus_alba', lean: 'salix_nigra',
  sub: 'ostrya_virginiana', columnar: 'populus_balsamifera', thicket: 'salix_interior',
};

export function archFor(spec) {
  // T-3017: a planter may name a habit outright (the parkway elm's vase).
  if (spec.arch && ARCH[spec.arch]) return ARCH[spec.arch];
  const id = spec.speciesId ?? '';
  // The dune cottonwood is the gallery tree's binomial on another habit. Asked of
  // the cottonwood only: the sand hills' red cedar is a "dune form" too (T-2768).
  if (id === 'populus_deltoides' && /dune form/.test(spec.common ?? '') && ARCH.populus_deltoides_dune) {
    return ARCH.populus_deltoides_dune;
  }
  return ARCH[id] ?? ARCH[ARCH_OF_FORM[spec.form]] ?? ARCH.fraxinus_pennsylvanica;
}

/* -------------------------------------------------------------------------- */
/* atlases: which tile a leaf family and a bark draw from                      */
/* -------------------------------------------------------------------------- */

/** Leaf atlas: 4 x 5 tiles of 512 px (the fifth row since T-2768). Each family has a `sun` spray (the outer
 *  shell: smaller, denser, more leaves) and a `clump` (a broad mass of sprays the
 *  mid and far cards carry). */
export const LEAF_TILES = {
  poplar: [0, 1], willow: [2, 3], elm: [4, 5], maple: [6, 7],
  oak_round: [8, 9], oak_pointed: [10, 11], compound: [12, 13], heart: [14, 15],
  aspen: [0, 1],
  // T-2768: the fifth row (tools/generate_tree_atlas.py CONIFERS).
  scale: [16, 17], needle: [18, 19],
};
/** Bark atlas: 4 x 2 tiles of 512 px. */
export const BARK_TILES = {
  furrowed: 0, furrowed_dark: 0, interlaced: 1, blocky: 2, plated: 3, ridged: 3,
  shaggy: 4, shaggy_strips: 4, smooth: 5, aspen: 5, sycamore: 6, corky: 7, warty: 7,
};
const LEAF_GRID = [4, 6];
// Scale/needle foliage starts in row four. The sixth row holds bare twig tiles;
// both keep their own colour rather than receiving a deciduous autumn/winter tint.
export const EVERGREEN_BELOW_V = 1 - Math.floor(LEAF_TILES.scale[0] / LEAF_GRID[0]) / LEAF_GRID[1];
/**
 * T-3017 — EACH LEAF TILE'S OPAQUE BOX: [u0, u1, v0, v1] in the tile's own units
 * (atlasUV's), measured from the committed atlas with 8 px to spare and printed
 * by `python3 tools/generate_tree_atlas.py --crops` (re-run it whenever the atlas
 * is regenerated). A spray fills about 60 % of its square tile's width, so a card
 * cut to this box covers about 30 % less area (measured over every species and
 * level), and the GPU shades and alpha-tests that many fewer fragments in the
 * colour pass and in the shadow map, for the same leaves in the same place.
 */
export const LEAF_CROP = [
  [0.148, 0.794, 0.002, 1.000], [0.088, 0.858, 0.138, 0.944], [0.224, 0.846, 0.002, 1.000], [0.000, 1.000, 0.124, 0.850],
  [0.198, 0.830, 0.002, 1.000], [0.010, 1.000, 0.108, 0.838], [0.200, 0.832, 0.002, 1.000], [0.060, 1.000, 0.138, 0.902],
  [0.106, 0.782, 0.002, 1.000], [0.000, 1.000, 0.106, 0.920], [0.164, 0.828, 0.002, 1.000], [0.000, 1.000, 0.098, 0.964],
  [0.190, 0.824, 0.002, 1.000], [0.000, 0.930, 0.012, 0.982], [0.204, 0.958, 0.002, 1.000], [0.066, 0.994, 0.084, 0.954],
  [0.378, 0.972, 0.000, 0.902], [0.000, 1.000, 0.100, 0.908], [0.204, 0.808, 0.002, 0.902], [0.102, 0.942, 0.094, 0.816],
  [0.226, 0.718, 0.000, 0.968], [0.136, 0.920, 0.168, 0.918], [0.000, 1.000, 0.000, 1.000], [0.000, 1.000, 0.000, 1.000],
];
const FULL_TILE = [0, 1, 0, 1];
const BARK_GRID = [4, 2];

function atlasUV(grid, tile, u, v, padPx = 6, tilePx = 512) {
  const [gx, gy] = grid;
  const pad = padPx / tilePx;
  const cx = tile % gx;
  const cy = Math.floor(tile / gx);
  return [(cx + pad + u * (1 - 2 * pad)) / gx, 1 - (cy + pad + (1 - v) * (1 - 2 * pad)) / gy];
}

/* -------------------------------------------------------------------------- */
/* a growable buffer                                                           */
/* -------------------------------------------------------------------------- */

class Buf {
  constructor() {
    this.pos = []; this.nrm = []; this.col = []; this.uv = []; this.flex = []; this.idx = [];
  }
  get count() { return this.pos.length / 3; }
  vert(p, n, c, uv, flex) {
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.col.push(c[0], c[1], c[2]);
    this.uv.push(uv[0], uv[1]);
    this.flex.push(flex);
    return this.count - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  build(leaf, conf) {
    const g = new THREE.BufferGeometry();
    const n = this.count;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    // Normals in a byte each: a template's vertices are repeated across every
    // instance's level, and a byte is as fine as lighting a leaf card needs.
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.nrm, (v) => Math.round(v * 127)), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aFlex', new THREE.BufferAttribute(new Float32Array(this.flex), 1));
    g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(n).fill(conf), 1));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/* -------------------------------------------------------------------------- */
/* small vector maths, on plain arrays so a grown tree is cheap to hold        */
/* -------------------------------------------------------------------------- */

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1e-6; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** A direction at `angle` (radians) from `axis`, turned `azimuth` around it. */
function deflect(axis, angle, azimuth) {
  const a = norm(axis);
  const ref = Math.abs(a[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(a, ref));
  const v = cross(a, u);
  const s = Math.sin(angle);
  return norm(add(mul(a, Math.cos(angle)), add(mul(u, s * Math.cos(azimuth)), mul(v, s * Math.sin(azimuth)))));
}

function randUnit(rnd) {
  const z = rnd() * 2 - 1;
  const t = rnd() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(t), z, r * Math.sin(t)];
}

/* -------------------------------------------------------------------------- */
/* the crown envelope                                                          */
/* -------------------------------------------------------------------------- */

/**
 * The crown's outline as a radius at each height: the envelope a branch may not
 * leave and the shell the foliage clumps are carried in. `t` runs 0 at the
 * crown's base to 1 at its top.
 */
function envelopeRadius(shape, t) {
  if (t < 0 || t > 1) return 0;
  switch (shape) {
    case 'vase': return Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.78 + 0.18)), 0.7) * (0.35 + 0.65 * Math.sqrt(t));
    case 'spread': return Math.pow(Math.sin(Math.PI * (0.10 + t * 0.85)), 0.55);
    case 'column': return Math.pow(Math.sin(Math.PI * (0.04 + t * 0.94)), 0.8);
    case 'cone': return Math.pow(1 - t, 0.85);
    // T-1934: arborvitae clipped to a column: near its full width from a little over the
    // foot to about two fifths up, then drawn in to a blunt point (Taylor's 16554).
    case 'spire': return Math.pow(Math.min(1, (1 - t) / 0.6), 0.75) * (0.8 + 0.2 * Math.min(1, t / 0.2));
    case 'round': return Math.pow(Math.sin(Math.PI * (0.03 + t * 0.95)), 0.6);
    // T-1881: a head sheared to a true ball (a standard's), as round at its foot as at its top.
    case 'ball': return Math.sqrt(Math.max(0, 1 - (2 * t - 1) * (2 * t - 1))) * 0.98 + 0.02;
    case 'irregular': return Math.pow(Math.sin(Math.PI * (0.06 + t * 0.92)), 0.62);
    default: return Math.pow(Math.sin(Math.PI * (0.02 + t * 0.96)), 0.75);
  }
}

/* -------------------------------------------------------------------------- */
/* growing the skeleton                                                        */
/* -------------------------------------------------------------------------- */

/** T-3362: the point on a rising stem's axis at height `y` (its foot below it, its tip above). */
function onStemAt(b, y) {
  const p = b.pts;
  if (y <= p[0][1]) return p[0];
  for (let k = 0; k + 1 < p.length; k++) {
    if (p[k + 1][1] < y) continue;
    const f = (y - p[k][1]) / Math.max(1e-6, p[k + 1][1] - p[k][1]);
    return add(p[k], mul(sub(p[k + 1], p[k]), f));
  }
  return p[p.length - 1];
}

/**
 * T-3362: nearest wood. A grid of every segment of `branches`, by cell of `cell` metres;
 * the returned lookup gives the point on the nearest segment's axis to `p` (`at`), the
 * wood's radius there (`r`), and the distances to the axis (`d`) and to the bark (`gap`),
 * or null when no wood is within `maxRing` cells.
 */
function woodIndex(branches, cell, maxRing = 6) {
  const grid = new Map();
  // a crown is well inside a thousand cells each way of its stem
  const key = (i, j, k) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  const cellOf = (v) => Math.floor(v / cell);
  for (const b of branches) {
    for (let k = 0; k + 1 < b.pts.length; k++) {
      const a = b.pts[k]; const c = b.pts[k + 1];
      const seg = { parent:b, k, a, ab: sub(c, a), r0: b.rad[k], r1: b.rad[k + 1] };
      for (let i = cellOf(Math.min(a[0], c[0])); i <= cellOf(Math.max(a[0], c[0])); i++) {
        for (let j = cellOf(Math.min(a[1], c[1])); j <= cellOf(Math.max(a[1], c[1])); j++) {
          for (let q = cellOf(Math.min(a[2], c[2])); q <= cellOf(Math.max(a[2], c[2])); q++) {
            const kk = key(i, j, q);
            if (grid.has(kk)) grid.get(kk).push(seg); else grid.set(kk, [seg]);
          }
        }
      }
    }
  }
  return (p) => {
    const [ci, cj, cq] = p.map(cellOf);
    const seen = new Set();
    let best = null;
    // Ring by ring outward. Wood first met in ring m is no nearer than (m - 1) cells, so
    // once the best is within m cells, no further ring can hold a nearer twig.
    for (let m = 0; m <= maxRing; m++) {
      if (best && best.d <= (m - 1) * cell) break;
      for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) for (let q = -m; q <= m; q++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(q)) !== m) continue;
        for (const s of grid.get(key(ci + i, cj + j, cq + q)) ?? []) {
          if (seen.has(s)) continue;
          seen.add(s);
          const t = clamp01(dot(sub(p, s.a), s.ab) / Math.max(1e-9, dot(s.ab, s.ab)));
          const at = add(s.a, mul(s.ab, t));
          const d = len(sub(p, at));
          const r = lerp(s.r0, s.r1, t);
          if (!best || d - r < best.gap) best = { at, parent:s.parent, k:s.k, f:t, r, d: Math.max(d, 1e-6), gap: d - r };
        }
      }
    }
    return best;
  };
}

// A stool of flexible canes, carrying its own laterals. The ordinary tree
// model would fork twice into near-vertical poles, then attach half-metre
// branches thicker than the shoots of a metre-tall shrub. Keep the basal
// curve in the buried stock and bend the old canes out toward the light.
function growCane(arch, H, R, dbh, ground, az, light, rnd, branches, terminal) {
  const age = rnd();
  const bow = arch.cane;
  const height = H*(.76 + .22*rnd())*(1 - .16*age*bow);
  const spread = R*(.31 + .24*rnd() + age*.25)*bow;
  const twist = (rnd()-.5)*.63;
  const radius = Math.min(.011, dbh*(.29+.17*age));
  const pts = [], rad = [];
  for (let i=0; i<=7; ++i) {
    const t = Math.max(0,(i-1)/6);
    const angle = az + twist*t*t;
    const reach = i ? .052*R + spread*t*(.30+.70*t) : 0;
    const y = i ? ground + height*t*(1 + (.36+.37*age)*bow*(1-t)) : 0;
    const sun = .085*R*t*t;
    pts.push([reach*Math.cos(angle)+sun*Math.cos(light), y, reach*Math.sin(angle)+sun*Math.sin(light)]);
    rad.push(i===7 ? 0 : radius*(i===0 ? 1.32 : 1-.71*t*t));
  }
  const cane = {pts, rad, order:0, pointTip:true};
  branches.push(cane);
  // Place every fork ON a span of the drawn cane. Alternate around it
  // toward the open sky. A lateral first extends the parent, then arches.
  const count = 4 + (rnd()<.42 ? 1 : 0);
  for (let j=0;j<count;j++) {
    const location = 1.9 + (j+.18+.58*rnd())/count*4.7;
    const k = Math.floor(location);
    const delta = sub(pts[k+1],pts[k]);
    const at = add(pts[k],mul(delta,location-k));
    const parent = norm(delta);
    const angle = az + (j%2 ? -1 : 1)*(.46+1.53*rnd());
    const lateral = [Math.cos(angle), 0, Math.sin(angle)];
    const vigor = rnd();
    const length = Math.min(.43*H, R*(.47+.31*vigor));
    const base = lerp(rad[k],rad[k+1],location-k)*(.56+.15*vigor);
    const shoot = [at];
    for (let m=1;m<=3;m++) {
      const t = m/3;
      const aim = add(mul(parent,1-.54*t),mul(lateral,.46+.62*t));
      const p = shoot[m-1];
      // Competition near the crown edge turns the bud upward gradually.
      const edge = clamp01((Math.hypot(p[0],p[2])/R-.54)*2.35);
      aim[0] -= p[0]/R*edge*.78;
      aim[2] -= p[2]/R*edge*.78;
      aim[1] += .46*vigor + .32*edge - t*t*(.36+arch.droop);
      shoot.push(add(p,mul(norm(aim), length/3)));
    }
    const b = {pts:shoot, rad:[base,base*.80,base*.52,0], order:2, pointTip:true};
    branches.push(b);
    terminal.push(b);
  }
}

// Record interpolation on the parent only while a crown is growing.
// The lightward bend is nonlinear. Re-applying it to a twig's starting
// point independently of the parent can open gaps at thin forks.
function attachment(joints, parent, k, f) {
  const p = parent.pts[k];
  const at = add(p,mul(sub(parent.pts[k+1],p),f));
  joints?.set(at, {parent,k,f});
  return at;
}

/**
 * Grow one tree's skeleton: a list of branches, each a polyline with a radius
 * at every node and an order (0 the trunk), plus the foliage clumps.
 */
function growSkeleton(spec, arch, rnd, joints) {
  if (arch.elm) return growElm(spec, arch, rnd, joints);
  const H = lerp(spec.h[0], spec.h[1], 0.5 + (rnd() - 0.5) * 0.6);
  const dbh = lerp(spec.dbh?.[0] ?? H * 0.025, spec.dbh?.[1] ?? H * 0.035, rnd());
  const crownW = spec.crownW
    ? lerp(spec.crownW[0], spec.crownW[1], rnd())
    : H * (spec.spreadK ?? 0.6) * (0.88 + rnd() * 0.24);
  const R = crownW / 2;
  // A clipped standard's head is a ball (`headK`, its height over its width): the 1894 Inland
  // plate prints both of Pullman's boxed standards' heads as wide as they are tall, where a
  // fixed share of the plant's height drew the taller one's head half again as tall as wide.
  const baseY = arch.headK ? Math.max(H * 0.25, H - crownW * arch.headK)
    : H * arch.crownBase * (0.85 + rnd() * 0.3);
  const crownH = arch.headK || arch.core ? H - baseY : Math.max(1, H - baseY);
  const centreY = baseY + crownH * 0.5;
  // The crown drifts a little off the trunk, as an open-grown crown does toward
  // its open side; a leaning tree throws it further.
  const leanA = rnd() * Math.PI * 2;
  const lean = (spec.lean ?? 0) * (0.5 + rnd() * 0.5);
  const off = [Math.cos(leanA) * (lean * baseY * 0.8 + R * 0.06), 0, Math.sin(leanA) * (lean * baseY * 0.8 + R * 0.06)];
  // Irregular crowns are lumpy: the envelope's radius varies by bearing.
  const lobes = [rnd(), rnd(), rnd(), rnd()].map((v) => v * Math.PI * 2);
  const lumpK = arch.crown === 'irregular' ? 0.22 : arch.crown === 'spread' ? 0.14 : 0.08;
  const envR = (p) => {
    const t = (p[1] - baseY) / crownH;
    const az = Math.atan2(p[2] - off[2], p[0] - off[0]);
    const lump = 1 + lumpK * (Math.sin(az * 2 + lobes[0]) * 0.6 + Math.sin(az * 3 + lobes[1]) * 0.4);
    return R * envelopeRadius(arch.crown, t) * lump;
  };
  const inside = (p, k = 1) => {
    const dx = p[0] - off[0];
    const dz = p[2] - off[2];
    return Math.hypot(dx, dz) <= envR(p) * k && p[1] <= H * 1.02;
  };
  // T-3930: sheared foliage grows over an interior framework. Projecting every
  // woody node onto the outer clipped face made the small globes into cages.
  // Stop a growing shoot at its first crossing instead; children then leave
  // the retained parent, not the former, unpruned branch. The clear foot of a
  // standard is kept below the head's first foliage band.
  const woodInside = (p) => p[1] <= baseY + crownH * 0.08 || inside(p, 0.7);

  const branches = [];
  const clumps = [];

  /** Grow a branch from `start` heading `dir`, `length` metres, radius r0 -> r1. */
  function branch(start, dir, length, r0, r1, order, opts = {}) {
    const stepMin = arch.core ? Math.min(0.6, Math.max(0.08, Math.min(H, crownW) * 0.16)) : 0.6;
    const steps = Math.max(2, Math.min(9, Math.round(length / Math.max(stepMin, r0 * 7))));
    const segL = length / steps;
    const pts = [start];
    const rad = [r0];
    let d = norm(dir);
    let p = start;
    let pruned = false;
    const rise = opts.rise ?? arch.rise;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      // Tortuosity: the bur oak's elbows, the elm's clean sweep.
      const kink = mul(randUnit(rnd), arch.twist * (order === 0 ? 0.10 : 0.34));
      // Gravitropism, signed by the species: climbing limbs, sagging limbs, and
      // the twig ends hanging under their own leaves.
      const hang = order >= 2 ? -arch.droop * t * 0.9 : 0;
      // Side shoots seek light along the open crown axis. The instancer
      // aligns that side to gaps between neighbouring trees and buildings.
      const seek = order > 0 && !arch.core && H > 3 ? .06*t : 0;
      d = norm(add(d, add(kink, [seek*Math.cos(leanA),
        rise*segL + hang*.5 + seek*.46, seek*Math.sin(leanA)])));
      // Keep inside the crown: a branch that would leave the envelope turns back
      // along it rather than poking a stick into the sky.
      let next = add(p, mul(d, segL));
      if (arch.core && !woodInside(next)) {
        let lo = 0, hi = 1;
        for (let j = 0; j < 12; j++) {
          const f = (lo + hi) * 0.5;
          if (woodInside(add(p, mul(sub(next, p), f)))) lo = f; else hi = f;
        }
        next = add(p, mul(sub(next, p), lo));
        if (len(sub(next, p)) > 1e-6) { pts.push(next); rad.push(r1); }
        pruned = true;
        break;
      }
      if (!arch.core && order > 0 && !inside(next, 1.04)) {
        const out = norm([next[0] - off[0], 0, next[2] - off[2]]);
        d = norm(add(d, mul(out, -0.8)));
        next = add(p, mul(d, segL * 0.7));
      }
      p = next;
      pts.push(p);
      rad.push(lerp(r0, r1, Math.pow(t, 0.9)));
    }
    if (pruned && pts.length > 1) {
      let total = 0;
      const along = [0];
      for (let i = 1; i < pts.length; i++) { total += len(sub(pts[i], pts[i - 1])); along.push(total); }
      for (let i = 1; i < rad.length; i++) rad[i] = lerp(r0, r1, Math.pow(along[i] / total, 0.9));
    }
    const b = { pts, rad, order };
    if (pts.length > 1) branches.push(b);
    return b;
  }

  /** Children off a branch, at the species' angle, phyllotaxis turning. */
  function children(parent, order, count, angleDeg, lengthK) {
    if (count <= 0 || parent.pts.length < 2) return [];
    const out = [];
    const az0 = rnd() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const t = lerp(0.28, 0.94, (i + 0.3 + rnd() * 0.4) / count);
      const seg = t * (parent.pts.length - 1);
      const k = Math.min(parent.pts.length - 2, Math.floor(seg));
      const f = seg - k;
      const at = attachment(joints, parent, k, f);
      const pr = lerp(parent.rad[k], parent.rad[k + 1], f);
      const axis = norm(sub(parent.pts[k + 1], parent.pts[k]));
      const ang = (angleDeg + (rnd() - 0.5) * 22) * Math.PI / 180;
      const dir = deflect(axis, ang, az0 + i * 2.39996 + (rnd() - 0.5) * 0.6);
      // A child's reach is what is left of the crown in its direction.
      const toEdge = Math.max(arch.core ? Math.min(0.4, R * 0.18) : 0.4,
        envR(at) - Math.hypot(at[0] - off[0], at[2] - off[2]));
      const L = Math.max(arch.core ? Math.min(0.5, H * 0.1, R * 0.25) : 0.5,
        lengthK * (0.55 + rnd() * 0.45) * Math.min(R * 0.9, toEdge * 1.35 + R * 0.25));
      const r0 = Math.min(arch.core ? pr : Infinity,
        Math.max(arch.core ? Math.min(0.006, dbh * 0.025) : 0.006, pr * (0.55 + rnd() * 0.15)));
      out.push(branch(at, dir, L, r0, r0 * 0.28, order));
    }
    return out;
  }

  /* the stems and the trunk */
  const nStems = arch.stems[0] + Math.floor(rnd() * (arch.stems[1] - arch.stems[0] + 1));
  const r0 = dbh / 2;
  const scaffolds = [];
  const second = [];
  const stemAngle = nStems > 1 ? (arch.stemSplay ?? 10) + (spec.lean ?? 0) * 40 : 0;
  for (let s = 0; s < nStems; s++) {
    const az = leanA + (s / nStems) * Math.PI * 2 + (rnd() - 0.5) * 0.8;
    if (arch.cane) {
      growCane(arch,H,R,dbh,spec.sinkM ?? .2,az,leanA,rnd,branches,second);
      continue;
    }
    const dir0 = nStems > 1 ? deflect([0, 1, 0], (stemAngle + rnd() * 10) * Math.PI / 180, az)
      : norm(add([0, 1, 0], [Math.cos(leanA) * lean, 0, Math.sin(leanA) * lean]));
    const sr = nStems > 1 ? r0 * (0.62 + rnd() * 0.25) / Math.sqrt(nStems * 0.6) : r0;
    if (arch.fork === 'excurrent') {
      // A leader to the top, laterals filed up it.
      const leader = branch([0, 0, 0], dir0, H * 0.97, sr, sr * 0.12, 0, { rise: 0.02 });
      const n = arch.scaffolds[0] + Math.floor(rnd() * (arch.scaffolds[1] - arch.scaffolds[0] + 1));
      for (let i = 0; i < n; i++) {
        const t = lerp(baseY / H, 0.94, (i + rnd() * 0.6) / n);
        const seg = t * (leader.pts.length - 1);
        const k = Math.min(leader.pts.length - 2, Math.floor(seg));
        const at = attachment(joints, leader, k, seg - k);
        const pr = lerp(leader.rad[k], leader.rad[k + 1], seg - k);
        const ang = (arch.limbAngle + (1 - t) * 18 + (rnd() - 0.5) * 14) * Math.PI / 180;
        const dir = deflect([0, 1, 0], ang, i * 2.39996 + rnd() * 0.5);
        const reach = Math.max(0.6, envR(at)) * (0.85 + rnd() * 0.25);
        scaffolds.push(branch(at, dir, reach, Math.max(0.012, pr * 0.42), pr * 0.08, 1));
      }
    } else {
      // A clear bole to the fork, then the scaffolds. The trunk does not stop
      // at the fork: it runs on as the strongest scaffold (the leader), so the
      // limbs leave a tapering stem rather than the cut top of a post.
      // T-3223: a garden shrub's stems run up through its crown (`stemK` of its height),
      // where the wild shrubs' stop at 0.8 m and branch, and a bedding plant is shorter than that.
      // A standard's clear stem runs on into the foot of its head, so no bare fork shows under it.
      const forkY = arch.headK ? baseY + crownH * 0.2
        : arch.stemK ? H * arch.stemK : Math.max(0.8, baseY * (nStems > 1 ? 0.55 : 0.92));
      const trunk = branch([0, 0, 0], dir0, forkY / Math.max(0.3, dir0[1]), sr, sr * 0.86, 0, { rise: 0.01 });
      const top = trunk.pts[trunk.pts.length - 1];
      const topR = trunk.rad[trunk.rad.length - 1];
      const n = arch.scaffolds[0] + Math.floor(rnd() * (arch.scaffolds[1] - arch.scaffolds[0] + 1));
      const count = Math.max(1, Math.round(n / Math.sqrt(nStems)));
      const azBase = rnd() * Math.PI * 2;
      let leader = null;
      for (let i = 0; i < count; i++) {
        const lead = i === 0;
        // Scaffolds leave over the top of the bole and up the leader, not from one point.
        const drop = lead ? topR * 1.5 : (rnd() * 0.18) * forkY - rnd() * crownH * 0.12;
        // One that leaves above the bole's top leaves from the leader at that height: the
        // leader leans off the bole's axis, and a limb started on the axis above the bole
        // stood up to 0.7 m off any wood (the bare 1835 snags showed it, T-3362).
        const at = !lead && drop < 0 && leader ? onStemAt(leader, top[1] - drop) : add(top, [0, -drop, 0]);
        const ang = (lead ? arch.limbAngle * 0.35 : arch.limbAngle + (rnd() - 0.5) * 16) * Math.PI / 180;
        const az = azBase + (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.9;
        const dir = deflect(nStems > 1 ? dir0 : [0, 1, 0], ang, az);
        // Long enough to carry foliage to the crown's far side and top.
        const reachH = (H - at[1]) * (lead ? 0.92 : 0.62 + rnd() * 0.3);
        const reachR = R * (lead ? 0.3 : 0.70 + rnd() * 0.25);
        const L = Math.hypot(reachH * Math.cos(ang) * 0.9, reachR * Math.sin(ang) * 1.1) + crownH * 0.18;
        // Pipe model, roughly: the limbs' cross-sections sum to the stem's.
        const lr = lead ? topR * 0.80 : topR * (0.55 + rnd() * 0.15) / Math.sqrt(Math.max(1, (count - 1) / 2.4));
        const limb = branch(at, dir, L, lr, lr * (lead ? 0.12 : 0.16), lead ? 0 : 1);
        // A leaning bole is not directly below its tip.
        if (!lead && drop >= 0 && !arch.core) limb.pts[0] = onStemAt(trunk,at[1]);
        if (lead) {
          leader = limb;
          if (limb.pts.length > 1 && topR > .055) trunk.leader = limb;
        }
        scaffolds.push(limb);
      }
      if (arch.scaffolds[1] === 0) scaffolds.push(trunk);
    }
  }

  /* the second and third orders */
  for (const s of scaffolds) {
    const n = Math.round(arch.order2[0] * (0.75 + rnd() * 0.5));
    second.push(...children(s, 2, n, arch.order2[1], 0.62));
  }
  const third = [];
  for (const s of second) {
    const n = Math.round(arch.order3[0] * (0.6 + rnd() * 0.6));
    third.push(...children(s, 3, n, arch.order3[1], 0.55));
  }

  /* the foliage: clumps carried along the outer reach of the finest branches */
  const terminal = (third.length ? [...third, ...second.filter(() => rnd() < 0.5)] : second.length ? second : scaffolds)
    .filter((b) => b.pts.length > 1);
  // A clump is never smaller than a near card can carry a spray on (0.7 m), except
  // for the small dune conifers, whose whole crown is a few metres (`clumpMin`).
  const clumpR = Math.max(arch.clumpMin ?? 0.7, R * arch.clump);
  // Keep a comparable number of buds on the shorter, naturally arched
  // rose laterals. The long sprays of spiraea need less compensation.
  const budDensity = arch.cane ? (arch.droop > .3 ? 1.17 : arch.leaf === 'compound' ? 1.49 : 1.27) : 1;
  for (const b of terminal) {
    let L = 0;
    for (let i = 1; i < b.pts.length; i++) L += len(sub(b.pts[i], b.pts[i - 1]));
    const n = Math.max(1, Math.round(budDensity * L * arch.density * FOLIAGE_K / Math.max(0.6, clumpR * 0.9)));
    for (let i = 0; i < n; i++) {
      const t = lerp(0.35, 1.0, (i + rnd()) / n);
      const seg = t * (b.pts.length - 1);
      const k = Math.min(b.pts.length - 2, Math.floor(seg));
      const at = attachment(joints, b, k, seg - k);
      // Gaps: a fraction of clumps are never grown, so sky shows between them.
      if (rnd() < arch.gaps * 0.5) continue;
      const dir = norm(sub(b.pts[k + 1], b.pts[k]));
      clumps.push({ at, dir, r: clumpR * (0.7 + rnd() * 0.5) });
    }
  }
  // Fill the crown's shell where branching left it bare, on the nearest wood.
  // T-3223: a sheared or massed plant (the front yards' arborvitae, a bed's geraniums) is
  // all shell, so its habit asks for more of it (`shellK`).
  const shellN = Math.round((R * R * 0.9 + crownH * R * 0.3) * arch.density * 0.18 * SHELL_K * (arch.shellK ?? 1));
  const shell = [];
  for (let i = 0; i < shellN; i++) {
    const t = rnd();
    const az = rnd() * Math.PI * 2;
    const y = baseY + crownH * (0.15 + 0.82 * t);
    const er = envR([off[0] + Math.cos(az), y, off[2] + Math.sin(az)]) * (0.72 + rnd() * 0.24);
    const at = [off[0] + Math.cos(az) * er, y, off[2] + Math.sin(az) * er];
    if (rnd() < arch.gaps) continue;
    shell.push({ at, dir: norm([Math.cos(az), 0.3, Math.sin(az)]), r: clumpR * (0.7 + rnd() * 0.4), shell: true });
  }
  // T-3362: ON the nearest wood. The shell was laid on the crown's envelope with no wood
  // under it, a median 1.8 of its own widths from the nearest twig and up to 7.6 (Kevin's
  // 1812 shot: leaf clusters hanging in the sky off a crown's side). Each is drawn in along
  // the line to its nearest twig until its sprays reach that twig, so it still fills the
  // shell where it is thin and none hangs apart from the crown.
  if (shell.length) {
    const near = woodIndex(branches.filter((b) => b.order > 0), clumpR * 2);
    for (const c of shell) {
      const w = near(c.at);
      if (w) {
        c.seat = w.at;
        joints?.set(c.seat, {parent:w.parent, k:w.k, f:w.f});
      }
      if (w && w.gap > c.r * SHELL_REACH) c.at = add(w.at, mul(sub(c.at, w.at), (w.r + c.r * SHELL_REACH) / w.d));
      clumps.push(c);
    }
  }
  // THE SHEARS (T-1881): keep leaf centres inside the clipped face so their
  // sprays do not hang loose beyond it. Supporting wood has already stopped
  // inside the foliage while growing (T-3930); never wrap it onto the surface.
  if (arch.core) {
    const clip = (p, k) => {
      const y = Math.min(H, Math.max(baseY + crownH * 0.04, p[1]));
      const dx = p[0] - off[0]; const dz = p[2] - off[2];
      const r = Math.hypot(dx, dz); const lim = envR([p[0], y, p[2]]) * k;
      const f = r > lim ? lim / r : 1;
      return [off[0] + dx * f, y, off[2] + dz * f];
    };
    for (const c of clumps) c.at = clip(c.at, 0.86);
  }
  return { H, dbh, R, baseY, crownH, centreY, off, branches, clumps, envR, cane: arch.cane };
}

/**
 * T-3017 — THE OPEN-GROWN ELM (`ARCH.ulmus_americana_vase`). Grown as the habit
 * is drawn in every field guide and in the owner's two photographs: a clear bole,
 * a fork into two to four co-dominant stems that climb in a V and fork again,
 * every limb ARCHING (its angle from the vertical grows along it, so it leaves
 * the fork steep and ends reaching out), branches off the limbs that sweep out
 * and down, and twigs that HANG from them. The leaf is carried on the hanging
 * twigs and the branch ends, so the crown is a dome of foliage over an open
 * interior where the limbs show, fringed below by hanging sprays, and widest
 * near its top. Every child starts on its parent's own polyline inside the
 * parent's radius and no thicker, so no limb is cut off or hangs in the air.
 * The returned skeleton is the shape growSkeleton returns.
 */
function growElm(spec, arch, rnd, joints) {
  const H = lerp(spec.h[0], spec.h[1], 0.5 + (rnd() - 0.5) * 0.6);
  const dbh = lerp(spec.dbh?.[0] ?? H * 0.025, spec.dbh?.[1] ?? H * 0.035, rnd());
  const R = H * (spec.spreadK ?? 0.8) * (0.9 + rnd() * 0.2) / 2;
  const forkY = H * arch.crownBase * (0.8 + rnd() * 0.35);
  // The leaf's own base: the hanging fringe comes down to about two fifths of
  // the height at the crown's edge. The far levels bin and shade from here.
  const baseY = Math.max(forkY + 0.5, H * 0.40);
  const crownH = Math.max(1, H - baseY);
  const centreY = baseY + crownH * 0.55;
  const leanA = rnd() * Math.PI * 2;
  const lean = (spec.lean ?? 0) * (0.5 + rnd() * 0.5);
  const off = [Math.cos(leanA) * R * 0.05, 0, Math.sin(leanA) * R * 0.05];
  const lobes = [rnd(), rnd()].map((v) => v * Math.PI * 2);
  // The envelope: narrow at the fork, widest about seven tenths up the crown,
  // a flattened dome over it.
  const envR = (p) => {
    const t = (p[1] - forkY) / Math.max(1, H - forkY);
    if (t < -0.05 || t > 1.02) return 0;
    const tt = clamp01(t);
    const r = tt <= 0.72 ? 0.18 + 0.82 * Math.pow(Math.sin((tt / 0.72) * Math.PI / 2), 0.8)
      : Math.sqrt(Math.max(0, 1 - ((tt - 0.72) / 0.31) ** 2));
    const az = Math.atan2(p[2] - off[2], p[0] - off[0]);
    return R * r * (1 + 0.10 * (Math.sin(az * 2 + lobes[0]) * 0.6 + Math.sin(az * 3 + lobes[1]) * 0.4));
  };
  const branches = [];
  const clumps = [];
  const LIM = R * 1.06;

  /** A limb that arches: its angle from the vertical runs a0 -> a1 along it
   *  (`bend` > 1 keeps it steep longer), its bearing wandering a little. */
  function arc(start, az, a0, a1, L, r0, r1, order, { bend = 1.4, wander = arch.twist } = {}) {
    // A twig is two strokes, a branch up to six, a limb up to ten.
    const n = Math.max(2, Math.min(order >= 3 ? 2 : order === 2 ? 6 : 10, Math.round(L / Math.max(0.45, r0 * 6))));
    const pts = [start];
    const rad = [r0];
    let p = start;
    let b = az;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      // An old arm sweeps away from its socket, recovers upward under
      // the next fork, then bows under the weight of its finer wood.
      const sweep = order === 1 ? Math.sin(t*6.28 + az)*.17 : 0;
      const a = a0 + (a1 - a0) * Math.pow((i - 0.5) / n, bend) + sweep;
      b += (rnd() - .5)*wander*(order===1 ? 1.25 : .6) + .055*t*Math.sin(leanA-b);
      const d = norm(add([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)],
        mul(randUnit(rnd), wander * 0.10)));
      p = add(p, mul(d, L / n));
      // The crown's reach: a limb running past it slows its outward run and
      // bows down, as a long elm limb does under its own leaf, rather than
      // stopping at a wall; nothing grows over the top.
      const dx = p[0] - off[0];
      const dz = p[2] - off[2];
      const rr = Math.hypot(dx, dz);
      if (rr > LIM) {
        const k = (LIM + (rr - LIM) * 0.35) / rr;
        p = [off[0] + dx * k, p[1] - (rr - LIM) * 0.25, off[2] + dz * k];
      }
      if (p[1] > H) p = [p[0], H - rnd() * 0.25, p[2]];
      pts.push(p);
      rad.push(lerp(r0, r1, Math.pow(t, 0.85)));
    }
    const br = { pts, rad, order, az, a0, a1, L };
    if (order===1 || order===2) br.socket = joints?.get(start);
    branches.push(br);
    return br;
  }
  /** Where a branch is at `t` of its length: the point, radius, direction, and
   *  that direction's angle from the vertical and bearing. */
  function along(br, t) {
    const seg = clamp01(t) * (br.pts.length - 1);
    const k = Math.min(br.pts.length - 2, Math.floor(seg));
    const f = seg - k;
    const at = attachment(joints, br, k, f);
    const dir = norm(sub(br.pts[k + 1], br.pts[k]));
    return { at, r: lerp(br.rad[k], br.rad[k + 1], f), dir,
      theta: Math.acos(Math.max(-1, Math.min(1, dir[1]))), az: Math.atan2(dir[2], dir[0]) };
  }
  /** A limb's length for its tip to rise `dy`, given how it arches. */
  function lengthFor(dy, a0, a1, bend) {
    let c = 0;
    for (let i = 0; i < 8; i++) c += Math.cos(a0 + (a1 - a0) * Math.pow((i + 0.5) / 8, bend));
    return dy / Math.max(0.25, c / 8);
  }
  const D = Math.PI / 180;

  /* the bole, to the fork */
  const r0 = dbh / 2;
  const trunk = arc([0, 0, 0], leanA, lean * 0.5, lean, forkY / Math.cos(lean), r0, r0 * 0.80, 0, { bend: 1, wander: 0.04 });
  const top = trunk.pts[trunk.pts.length - 1];
  const topR = r0 * 0.80;

  // A leader, a lower shoulder on the bole and later forks at
  // different heights up the leader. Carry the sockets through releaseCrown.
  const nLead = arch.scaffolds[0] + Math.floor(rnd() * (arch.scaffolds[1] - arch.scaffolds[0] + 1));
  const azBase = rnd() * Math.PI * 2;
  const limbs = [];
  for (let i = 0; i < nLead; i++) {
    const az = azBase + i*2.4 + (rnd() - .5)*.87;
    const a0 = (i ? 22 + rnd()*17 : 5 + rnd()*10)*D;
    const a1 = (i ? 68 + rnd()*24 : 43 + rnd()*27)*D;
    const start = !i ? top : i===1 ? along(trunk,.74 + rnd()*.19).at
      : along(limbs[0],.09 + (i-2)*.17 + rnd()*.11).at;
    const L = lengthFor(H * ((i ? .70 : .87) + rnd()*.11) - start[1], a0, a1, 1.8);
    const lr = topR * (!i ? .85 : (.52 + rnd()*.16)/Math.sqrt(Math.max(1,(nLead-1)/1.7)));
    limbs.push(arc(start,az,a0,a1,L,lr,lr*.16,1,{bend:1.8,wander:.35}));
  }
  trunk.leader = limbs[0];
  const forks = (lb, t0, t1, p, spread, k, climbP) => {
    if (rnd() > p) return null;
    const t = lerp(t0, t1, rnd());
    const w = along(lb, t);
    const side = rnd() < 0.5 ? -1 : 1;
    // Half the forks climb steeper than their limb, into the middle of the vase,
    // and arch over it; the rest run out wider. So the crown is one dome, not
    // a mass on each arm of a Y.
    const climb = rnd() < climbP;
    const a0 = climb ? Math.max(3 * D, w.theta - (14 + rnd() * 14) * D) : Math.min(w.theta + (6 + rnd() * 10) * D, 70 * D);
    const a1 = climb ? (34 + rnd() * 26) * D : Math.max(a0 + 8 * D, lb.a1 + (rnd() * 14) * D);
    const L = lb.L * (1 - t) * (0.85 + rnd() * 0.25);
    const az = w.az + side * spread * (1.2 + rnd());
    return arc(w.at, az, a0, a1, L, w.r * k, w.r * k * 0.2, 1, { bend: 1.3, wander: 0.32 });
  };
  // The first fork on each stem climbs (the middle of the vase is filled from
  // the start); later ones go either way.
  for (const [t0, t1, p, spread, k, climbP] of [[0.18, 0.41, 1, 1.05, 0.80, 1], [0.48, 0.66, 0.75, 0.55, 0.72, 0.4],
    [0.68, 0.84, 0.45, 0.50, 0.66, 0.4]]) {
    for (const lb of [...limbs]) {
      const f = forks(lb, t0, t1, p, spread, k, climbP);
      if (f) limbs.push(f);
    }
  }

  /* the branches: out and down off every limb's upper reach */
  const second = [];
  for (const lb of limbs) {
    const n = Math.max(2, Math.min(9, Math.round((lb.L / 1.6) * (0.8 + rnd() * 0.4) * arch.order2[0] / 5)));
    for (let i = 0; i < n; i++) {
      const t = lerp(0.21, 0.97, (i + 0.2 + rnd() * 0.6) / n);
      const w = along(lb, t);
      // Mostly to the limb's outer side and its flanks; a few climb inward to
      // fill the dome.
      const inward = rnd() < 0.28;
      const az = w.az + (inward ? Math.PI + (rnd() - 0.5) * 1.2 : (rnd() - 0.5) * 2.6);
      const a0 = inward ? (10 + rnd() * 25) * D : Math.min(w.theta + (arch.order2[1] - 16 + rnd() * 18) * D, 75 * D);
      const a1 = (inward ? 70 + rnd() * 20 : 100 + rnd() * 28) * D;
      const L = R * (0.34 + rnd() * 0.28) * (inward ? 0.8 : 1.0) * (0.75 + 0.35 * t);
      const br0 = Math.min(w.r * 0.55, 0.10);
      second.push(arc(w.at, az, a0, a1, L, br0, Math.max(0.008, br0 * 0.18), 2, { bend: 1.7 }));
    }
  }
  /* the hanging twigs */
  const third = [];
  for (const b of second) {
    const n = Math.round(arch.order3[0] * (0.7 + rnd() * 0.6));
    for (let i = 0; i < n; i++) {
      const t = lerp(0.25, 1.0, (i + rnd()) / n);
      const w = along(b, t);
      const az = b.az + (rnd() - 0.5) * 1.8;
      const a0 = (75 + rnd() * 30) * D;
      const a1 = (140 + rnd() * 30) * D;
      const L = (0.9 + rnd() * 1.4) * (0.7 + 0.5 * t) * arch.droop / 0.55;
      third.push(arc(w.at, az, a0, a1, L, Math.max(0.006, Math.min(w.r * 0.6, 0.022)), 0.005, 3, { bend: 1.2, wander: 0.2 }));
    }
  }

  /* the leaf: on the hanging twigs and the outer half of each branch */
  const clumpR = Math.max(arch.clumpMin ?? 0.7, R * arch.clump);
  const carry = (b, t0, hang) => {
    const n = Math.max(1, Math.round(b.L * arch.density * ELM_FOLIAGE_K / Math.max(0.5, clumpR)));
    for (let i = 0; i < n; i++) {
      if (rnd() < arch.gaps * 0.5) continue;
      const w = along(b, lerp(t0, 1.0, (i + rnd()) / n));
      clumps.push({ at: w.at, dir: w.dir, r: clumpR * (0.7 + rnd() * 0.5), hang });
    }
  };
  for (const b of third) carry(b, 0.35, true);
  for (const b of second) carry(b, 0.55, false);
  for (const b of limbs) carry(b, 0.78, false);
  // The dome: short upright twigs off the upper wood, each carrying its leaf,
  // fill the top of the crown where the hanging sprays leave it thin. They
  // grow from the wood, so no leaf floats free of a branch.
  const upper = [...limbs, ...second].filter((b) => b.pts[b.pts.length - 1][1] > forkY + (H - forkY) * 0.45);
  const shellN = Math.round(R * R * arch.density * ELM_DOME_K);
  for (let i = 0; i < shellN && upper.length; i++) {
    const b = upper[Math.floor(rnd() * upper.length)];
    const w = along(b, 0.45 + rnd() * 0.55);
    if (w.at[1] < forkY + (H - forkY) * 0.4) continue;
    const out = Math.atan2(w.at[2] - off[2], w.at[0] - off[0]);
    const tw = arc(w.at, out + (rnd() - 0.5) * 1.6, (15 + rnd() * 35) * D, (50 + rnd() * 40) * D,
      0.8 + rnd() * 1.2, Math.max(0.006, Math.min(w.r * 0.5, 0.02)), 0.005, 3, { bend: 1.2, wander: 0.2 });
    if (rnd() < arch.gaps) continue;
    const e = along(tw, 0.7 + rnd() * 0.3);
    clumps.push({ at: e.at, dir: e.dir, r: clumpR * (0.8 + rnd() * 0.4), shell: true });
  }
  return { H, dbh, R, baseY, crownH, centreY, off, branches, clumps, envR, elm: true };
}

/** T-3017: the elm's leaf per metre of carrying wood, and the dome's fill per
 *  square metre of crown. */
const ELM_FOLIAGE_K = 2.3;
const ELM_DOME_K = 1.4;

/* -------------------------------------------------------------------------- */
/* meshing                                                                     */
/* -------------------------------------------------------------------------- */

/** How much foliage the skeleton carries. A crown is mostly leaf from outside:
 *  its shell area over a near card's area (a 24 m cottonwood: ~740 m2 of shell,
 *  ~1.7 m cards) wants several hundred clumps, three times the first growth. */
const FOLIAGE_K = 4.2;
/** The leaf atlas is painted at its own value (a lit leaf ~0.45, a shaded one
 *  ~0.06 linear, mean ~0.3), and the zone records' July colours are the
 *  foliage's reflectance; the vertex colour carries the record's colour over
 *  the atlas's mean so the two multiply back to the record. */
const LEAF_GAIN = 2.0;
/** T-2784: the leaf atlas's mean opaque texel is a pale green (sRGB 145, 165,
 *  125, measured over all twenty tiles, alpha over half), and a flower drawn
 *  on a leaf tile multiplies that cast in. This is its mean over each channel,
 *  so a bloom's vertex colour comes back to the record's. */
const BLOOM_CAST = [1.02, 0.77, 1.40];
const SHELL_K = 7.0;
/** T-3362: a shell clump stands no further from its nearest twig's bark than this share of
 *  its radius: its two near sprays (1.5 r, jittered 0.55 r) then reach over the twig. */
const SHELL_REACH = 0.6;
/** T-3223 — the solid garden blooms (`bloom.shape`): how many florets make one, how far it
 *  stands up off its clump (in radii), how squat it is, its sphere's segments near, and the
 *  share of the upper clumps that carry one. */
const BLOOM_SHAPES = {
  umbel: { florets: 3, lift: 1.4, squash: 0.9, segs: [4, 3], share: 0.6 },
  head: { florets: 6, lift: 0.5, squash: 0.8, segs: [5, 3], share: 0.5 },
  cup: { florets: 3, lift: 0.3, squash: 0.7, segs: [5, 3], share: 0.75 },
};
/** The pale bark texel a solid bloom is drawn off is about this dark (linear), so its
 *  vertex colour is lifted by this much to come back to the flower's. */
const BLOOM_FLAT_GAIN = 2.6;
/** Inner sprays of a sheared plant: [bearings, layers]. Separate overlapping
 *  leaf masks give a healthy clipped crown depth without an opaque body. Tall
 *  near columns add bands, rather than stretching one sparse spray over a metre.
 *  Far keeps its twenty triangles; a `distant` shrub is not drawn at all. */
const CORE_SPRAYS = { near: [16, 8], mid: [10, 5], far: [5, 2] };

/**
 * T-1934 — A BARE CROWN'S TWIGS AT THE COARSE LEVELS. The `mid` and `far` levels leave
 * out the wood a summer crown covers (the third order, and anything thinner than the
 * level's `minRad`), because their leaf cards stand where it is. A winter crown has no
 * cards, so it was left a trunk and a few long limbs: Taylor's 16554 prints the parkway
 * elms at 15-70 m as dense fringes of fine twig, and the render drew them as poles and
 * sticks. So a bare crown at those levels draws the wood it was missing, as single
 * three-sided strokes held to at least `floor` metres of radius (a twig the level's ring
 * would otherwise show at under a pixel, so the antialiased fringe greys in as the
 * print's does), skipped limbs first, then branches, then a share of the twigs taken
 * evenly round the crown. `perClump` is its triangle budget per summer clump, which keeps
 * the bare tree at or under what the same level draws in leaf (measured over the elms,
 * oaks, ash, maple, cottonwood and willow: mid's leaf is 1.0-1.25 triangles a clump,
 * far's 0.04-0.22), so winter costs no more than summer.
 */
const BARE_TWIGS = { mid: { floor: 0.010, perClump: 1.0, segs: 2 }, far: { floor: 0.04, perClump: 0.04, segs: 1 } };

function bareTwigs(buf, sk, { floor, perClump, segs, budget: given }, drawn, barkTile, tint, flexOf, rnd) {
  let budget = given ?? Math.floor(sk.clumps.length * perClump);
  // A shrub's small budget used to select loose secondary twigs while
  // omitting their canes. First spend it on whole stems from the ground.
  // Only draw forks whose parent survived, seated on its simplified arc.
  if (sk.cane) {
    const sockets = [];
    const radius = Math.min(.007, .0055*sk.H);
    for (const b of sk.branches) {
      if (b.order !== 0 || drawn(b) || budget < 3) continue;
      const tip = b.pts.at(-1);
      const bend = budget >= 9;
      const pts = bend ? [b.pts[0], b.pts[4], tip] : [b.pts[0], tip];
      const rad = bend ? [radius, .71*radius, 0] : [radius, 0];
      tube(buf, {pts,rad,order:0,pointTip:true}, 3,barkTile,tint,flexOf);
      budget -= bend ? 9 : 3;
      sockets.push(pts);
    }
    if (budget >= 3 && sockets.length) {
      const forks = sk.branches.filter(b => b.order === 2);
      const step = Math.max(1,forks.length / Math.floor(budget/3));
      for (let i=0;i<forks.length && budget>=3;i+=step) {
        const b = forks[Math.floor(i)];
        const p = b.pts[0];
        let closest, gap = Infinity;
        for (const pts of sockets) {
          const at = onStemAt({pts},p[1]), dist = len(sub(at,p));
          if (dist < gap) { closest = at; gap = dist; }
        }
        if (gap > sk.R*.26) continue;
        tube(buf,{pts:[closest,b.pts.at(-1)],rad:[radius*.64,0],order:2,pointTip:true},3,barkTile,tint,flexOf);
        budget -= 3;
      }
    }
    return budget;
  }
  const byOrder = [[], [], [], []];
  for (const b of sk.branches) if (b.order > 0 && !b.fringe && !drawn(b)) byOrder[Math.min(3, b.order)].push(b);
  // The twigs are taken evenly round the crown (shuffled once from the template's seed),
  // the rising ones first: a twig hangs under its leaf, and a bare one, seen as a single
  // chord from its foot to its tip, would cross the crown as a downward slash.
  const shuffled = (list) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const rises = (b) => b.pts[b.pts.length - 1][1] >= b.pts[0][1];
  const twigs = [...shuffled(byOrder[3].filter(rises)), ...shuffled(byOrder[3].filter((b) => !rises(b)))];
  for (const b of [...byOrder[1], ...byOrder[2], ...twigs]) {
    const n = Math.min(b.pts.length - 1, b.order >= 3 ? 1 : segs);
    if (n < 1 || budget < n * 6) continue;
    const pts = [];
    const rad = [];
    for (let i = 0; i <= n; i++) {
      const k = Math.round((i / n) * (b.pts.length - 1));
      pts.push(b.pts[k]);
      rad.push(Math.max(floor, b.rad[k]));
    }
    tube(buf, { ...b, pts, rad }, 3, barkTile, tint, flexOf);
    budget -= n * 6;
  }
  return budget;
}

/**
 * T-1934 — THE GROWN ELM'S WINTER HABIT. growElm grows the summer crown: its branches run
 * out and droop under their leaf, and the twigs off them hang, because they carry the
 * hanging sprays. Bare, that skeleton drew as long straight strokes at the drooping angles
 * crossing one another, with a few hundred hanging twigs, where Taylor's winter 16554 prints
 * the elms on both parkways as limbs that fork again and again into fine ascending twig, a
 * dense fringe at each crown's rim; the young elms on their leaders (`winter: 'fringe'`, the
 * nearest trees in that print) drew the same way. So a bare elm (Season: winter) is drawn on its winter
 * skeleton: the bole, the stems or leader and their forks as summer's; each branch only as far as it
 * rises (its drooping tail is where the summer leaf hung); none of the summer's hanging
 * twigs; and, off every limb's tip and along every branch's kept run, a sprout that forks
 * `depth` times into short ascending twig (`angle` degrees off the vertical, each fork
 * `forkK` of its parent's length), held inside the crown's reach (a young elm's leader sprouts
 * at its top too). The habit is read off the
 * print; the numbers are reconstructed (docs/LIBERTIES.md L-tree-architecture-2743).
 * Summer, spring and fall never see it: it is built only when no clump is in leaf.
 */
const ELM_WINTER = { droopDeg: 82, along: [0.45, 0.75, 1.0], depth: 3, rootL: [1.0, 1.8], forkK: 0.64,
  angle: [14, 40], twigR: 0.004 };

function winterElm(sk, rnd) {
  const D = Math.PI / 180;
  const W = ELM_WINTER;
  const kept = [];
  const groups = [];
  const lim = sk.R * 1.12;
  const inCrown = (p) => {
    const dx = p[0] - sk.off[0];
    const dz = p[2] - sk.off[2];
    const rr = Math.hypot(dx, dz);
    const k = rr > lim ? lim / rr : 1;
    return [sk.off[0] + dx * k, Math.min(p[1], sk.H + 0.4), sk.off[2] + dz * k];
  };
  const dirOf = (theta, az) => [Math.sin(theta) * Math.cos(az), Math.cos(theta), Math.sin(theta) * Math.sin(az)];
  // One twig: two strokes curling a little upward, then its forks off its tip.
  const twig = (group, at, az, theta, L, r, level, sideBud = false) => {
    // A twig stops short of the crown's top and its reach rather than bending along them.
    const room = Math.min(sk.H + 0.4 - at[1], lim - Math.hypot(at[0] - sk.off[0], at[2] - sk.off[2]) + 0.6);
    L = Math.min(L, room / Math.max(0.5, Math.cos(theta)));
    if (L < 0.25) return;
    const curl = Math.max(4 * D, theta - (3 + rnd() * 9) * D);
    const mid = inCrown(add(at, mul(norm(add(dirOf(theta, az), mul(randUnit(rnd), 0.10))), L * 0.5)));
    const end = inCrown(add(mid, mul(dirOf(curl, az + (rnd() - 0.5) * 0.3), L * 0.5)));
    const rEnd = Math.max(W.twigR, r * 0.6);
    group.push({ pts: [at, mid, end], rad: [r, (r + rEnd) / 2, rEnd], order: 3, az, a0: theta, a1: curl, L,
      fringe: true, level, sideBud });
    if (level >= W.depth) return;
    const n = rnd() < 0.3 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      // A V: one arm a little steeper than its parent, one a little wider, a third between.
      const side = i === 0 ? -1 : i === 1 ? 1 : (rnd() - 0.5) * 0.6;
      const cth = Math.min(W.angle[1] * 1.4 * D, Math.max(6 * D, curl + side * (6 + rnd() * 12) * D));
      // One continuation and alternating side buds, rather than a star
      // of equal-length shoots issuing from every tip.
      const lateral = i===1 && Math.sin(at[0]*55+at[2]*19+level) > -.62;
      const turn = side*(.30 + rnd()*.45) + (lateral ? .42*Math.cos(az*7) : 0);
      twig(group, lateral ? mid : end, az+turn, cth, L*W.forkK*(.85+rnd()*.3)*(lateral ? .85 : 1),
        Math.max(W.twigR, rEnd * 0.8), level + 1, lateral);
    }
  };
  const sprout = (w, az, socket) => {
    const group = [];
    // The first shoot continues the carrying limb before each fork
    // turns skyward. Older, flatter arms spread their tips wider.
    const parentPitch = Math.acos(Math.max(0,w.dir[1]));
    const theta = (.55*W.angle[0] + rnd()*(W.angle[1]-W.angle[0]))*D + .44*parentPitch;
    const a = Math.atan2(w.dir[2]+Math.sin(az),w.dir[0]+Math.cos(az));
    twig(group, w.at, a+(rnd()-.5)*1.6, theta, W.rootL[0] + rnd() * (W.rootL[1] - W.rootL[0]),
      Math.max(W.twigR, Math.min(w.r * 0.72, 0.024)), 0);
    if (group.length) {
      group[0].socket = socket;
      groups.push(group);
    }
  };
  const tip = (b) => {
    const n = b.pts.length - 1;
    const d = norm(sub(b.pts[n], b.pts[n - 1]));
    return { at: b.pts[n], r: b.rad[n], dir: d };
  };
  // A branch's bearing: growElm keeps it; the generic skeleton's, off its foot and tip.
  const bearing = (b) => b.az ?? Math.atan2(b.pts[b.pts.length - 1][2] - b.pts[0][2], b.pts[b.pts.length - 1][0] - b.pts[0][0]);
  for (const b of sk.branches) {
    if (b.order >= 3) continue;
    if (b.order < 2) {
      kept.push(b);
      // Every limb's tip, and a leader's that runs up into the crown (the young elm's).
      if (b.order === 1 || b.pts[b.pts.length - 1][1] > sk.baseY) sprout(tip(b), b.order === 0 ? rnd() * Math.PI * 2 : bearing(b));
      continue;
    }
    // A branch as far as it rises: cut where a stroke first turns past `droopDeg`.
    let k = b.pts.length - 1;
    for (let i = 1; i < b.pts.length; i++) {
      if (norm(sub(b.pts[i], b.pts[i - 1]))[1] < Math.cos(W.droopDeg * D)) { k = Math.max(1, i - 1); break; }
    }
    const run = { ...b, pts: b.pts.slice(0, k + 1), rad: b.rad.slice(0, k + 1) };
    if (run.pts.length < 2) continue;
    kept.push(run);
    for (const t of W.along) {
      const seg = t * (run.pts.length - 1);
      const j = Math.min(run.pts.length - 2, Math.floor(seg));
      const f = seg - j;
      sprout({ at: attachment(null,run,j,f), dir: norm(sub(run.pts[j+1],run.pts[j])),
        r: lerp(run.rad[j],run.rad[j+1],f) }, bearing(b), {parent:run,k:j,f});
    }
  }
  return { ...sk, branches: [...kept, ...groups.flat()], fringe: groups };
}

// Spend the near budget on every arm before adding the fine ends.
// Selecting entire sprays left bare cuts beside tufts of vertical twigs.
const ELM_FRINGE = { near: { segs: 2, floor: .007 } };

/**
 * T-3429 — THE BARE ELM IS ROUND WOOD AT THE MID RING. T-1934 spent part of a bare elm's
 * budget at the mid and far rings on cards of a painted twig spray and drew the rest of its
 * twig as three-sided spikes. The owner, walking 1904 Prairie in winter (2026-11-06), saw
 * the cards as "odd brown fans", and asked for branches whose bases join, with bark on them,
 * that are not flat. So no bare elm draws a twig card at any ring now. At the mid ring
 * (10-44 m, and every elm on the phone's tier, whose crowns stand there from the foot of the
 * walk) its winter wood is drawn as tubes: every kept limb and branch down to `minRad` in
 * the main pass, so a branch stands on its limb and not on a gap the level left out, then
 * the fringe twig, sprout by sprout and fork by fork, each a three-sided tube rooted on its
 * parent's tip at the parent's own girth and tapering out, `floor` metres across at least
 * so it still greys in against the sky. `perClump` is the template's whole triangle budget
 * per summer clump: a grown parkway elm about 5,300 triangles against its summer crown's
 * 2,558 at mid (winter only; street-trees.js WINTER_LEVELS shortens the far ring to pay for
 * it), the phone's tier about 3,900 against 1,726.
 * The far ring draws its branches seated on its limbs (ELM_BARE_FAR, below).
 */
const ELM_BARE_MID = { minRad: 0, floor: 0.009, segs: 1, perClump: 3.0, perClumpCoarse: 2.2 };

/** T-3429: the winter elm's fringe as round twig, level by level: every sprout's first
 *  twig (each rooted on drawn wood), then every fork of those, and so on, in an order taken
 *  evenly round the crown, while `budget` triangles last. A twig is drawn only when the
 *  twig it forks from was, so none floats; each tapers from its parent's tip radius. */
function drawFringeTubes(buf, groups, budget, { floor, segs }, barkTile, tint, flexOf, rnd, socket) {
  // A twig's parent: the last twig one level up before it in its group (winterElm pushes
  // a twig and then its forks, depth first).
  const rows = [];
  for (const group of groups) {
    const last = [];
    for (const b of group) {
      const level = b.level;
      const item = { b, parent:last[level-1], key:rnd(), pointTip:true };
      last[level] = item;
      (rows[level] ??= []).push(item);
    }
  }
  // Reserve three triangles for a tip. When a child grows from it,
  // restore the full end ring to support that child. A budget that
  // runs out halfway through a level never leaves an open cylinder.
  const shoots = [];
  for (const row of rows) {
    row.sort((x,y)=>x.key-y.key);
    for (const item of row) {
      const { b, parent } = item;
      if (parent && !parent.pts) continue;
      const extend = parent?.pointTip && !b.sideBud;
      const cost = 6*segs - (extend ? 0 : 3);
      if (budget<cost) continue;
      budget -= cost;
      if (extend) parent.pointTip = false;
      const start = b.socket ? socket(b) : b.pts[0];
      if (segs===1) {
        // The discarded elbow can sit well away from a short chord.
        const seat = b.sideBud ? mul(add(parent.pts[0],parent.pts[1]),.5) : start;
        item.pts = [seat,b.pts.at(-1)];
        item.rad = [b.rad[0],b.rad.at(-1)];
      } else {
        item.pts = [start,b.pts[1],b.pts[2]];
        item.rad = b.rad;
      }
      shoots.push(item);
    }
  }
  for (const {pts,rad,pointTip} of shoots) {
    const radii = rad.map((r,i)=>pointTip && i===rad.length-1 ? 0 : Math.max(floor,r));
    tube(buf, { pts, rad:radii, pointTip, order:3 }, 3, barkTile, tint, flexOf);
  }
}

/** T-3429 — a bare elm at the far ring (44 m out to the ring's end, which winter draws in:
 *  street-trees.js WINTER_LEVELS): its trunk and limbs as the main pass drew them, then the
 *  kept run of each branch, stoutest first, then the first twig of each winter sprout, each
 *  one three-sided stroke at least `floor` metres across, its foot moved onto the nearest wood
 *  already drawn (the far limbs are a few strokes, so a true foot can stand off their chord)
 *  and dropped when none is within `seat` metres, so no stroke floats. No card: the cards
 *  T-1934 drew here read as fans. `perClump` (at least `min`) is the template's triangles. */
const ELM_BARE_FAR = { minRad: 0.03, perClump: 0.36, min: 320, floor: 0.025, seat: 0.6 };

function seatedBranches(buf, sk, drawnWood, budget, { floor, seat }, barkTile, tint, flexOf) {
  const segs = [];
  const addSegs = (w) => {
    for (let i = 0; i < w.pts.length - 1; i++) segs.push({ a: w.pts[i], b: w.pts[i + 1], ra: w.rad[i], rb: w.rad[i + 1] });
  };
  for (const w of drawnWood) addSegs(w);
  const nearestOn = (p) => {
    let best = null;
    let bestD = Infinity;
    for (const g of segs) {
      const ab = sub(g.b, g.a);
      const t = clamp01(dot(sub(p, g.a), ab) / Math.max(1e-9, dot(ab, ab)));
      const q = add(g.a, mul(ab, t));
      const d = len(sub(p, q));
      if (d < bestD) { bestD = d; best = { q, r: lerp(g.ra, g.rb, t) }; }
    }
    return bestD <= seat ? best : null;
  };
  const stroke = (b) => {
    const at = nearestOn(b.pts[0]);
    if (!at) return;
    const tip = b.pts[b.pts.length - 1];
    const w = { ...b, pts: [at.q, tip], rad: [Math.max(floor, Math.min(b.rad[0], at.r)), Math.max(floor * 0.6, b.rad[b.rad.length - 1])] };
    tube(buf, w, 3, barkTile, tint, flexOf);
    addSegs(w);
    budget -= 6;
  };
  const runs = sk.branches.filter((b) => b.order === 2 && !b.fringe && b.pts.length > 1)
    .sort((x, y) => y.rad[0] - x.rad[0]);
  for (const b of runs) { if (budget < 6) return budget; stroke(b); }
  for (const level of [0, 1]) {
    for (const g of sk.fringe ?? []) {
      for (const b of g) {
        if (b.level !== level) continue;
        if (budget < 6) return budget;
        stroke(b);
      }
    }
  }
  return budget;
}

// `distant` (T-2808): the trunk alone, three-sided, under a crown of a few masses.
const SIDES ={ near: [10, 7, 5, 3], mid: [6, 4, 3, 0], far: [4, 3, 0, 0], distant: [3, 0, 0, 0] };

function linearRGB(hex) {
  const c = new THREE.Color().setHex(hex);
  return [c.r, c.g, c.b];
}

/** Every `k`th node of a limb, keeping its ends. */
function decimate(b, k) {
  const pts = [];
  const rad = [];
  for (let i = 0; i < b.pts.length; i += k) { pts.push(b.pts[i]); rad.push(b.rad[i]); }
  if ((b.pts.length - 1) % k) { pts.push(b.pts[b.pts.length - 1]); rad.push(b.rad[b.rad.length - 1]); }
  return { ...b, pts, rad };
}

/** T-4179: the circumferences of wood one bark tile runs along (`spec.barkRun`), and the girth
 *  the wood is drawn at against its skeleton's (`spec.woodK`), for the template being built by
 *  buildTreeTemplate; 1.5 and 1 for every tree that names neither. The skeleton is grown at its
 *  own girth either way, so its limbs, its leaf and which limbs a level draws do not move. */
let barkRun = 1.5;
let woodK = 1;
/**
 * The lower trunk itself becomes a fluted root collar. Each point in the
 * first three rings belongs to both neighbouring sectors. Compared with a
 * 10-sided plain trunk this costs 70 faces, replacing six intersecting wedges
 * (72 faces). No extra batch or depth material. Heights are relative to the
 * instance's buried foot, so even the projecting roots return below grade.
 */
function rootCollar(buf, flare, top, sides, barkTile, tint, flexOf) {
  const { radius, ground, limit, seed } = flare;
  const rnd = mulberry32(seed ^ 0x3bbd);
  // Three samples across a root and one in the hollow. Uniform sampling
  // used to catch a narrow crest in just one vertex, leaving a triangular
  // fin from the trunk to the soil. Gather the shoulders towards that crest
  // as they turn down into the ground, keeping the same 16 vertices.
  let count = 16;
  const step = 2 * Math.PI / count;
  const peak = Math.floor(rnd()*4);
  const knots = Array.from({length: 4}, () => ({
    turn: (rnd()-.5)*.29, length: .51+.49*rnd(), curl: (rnd()-.5)*.19,
  }));
  const rise = top.p[1] - ground;
  const extent = Math.max(0, Math.min(limit, 3.8 * radius) - radius * 1.28);
  const bearing = Math.atan2(top.u[2], top.u[0]);
  // Keep only this small frame once the batch releases its geometry.
  buf.rootFoot = { bearing: bearing-peak*step, radius };
  let rows = [[], [], []], crests = [];
  for (let row = 0; row < rows.length; row++) {
    for (let s = 0; s < count; s++) {
      const slot = (s-peak+count+2)%count;
      const knot = knots[Math.floor(slot/4)], offset = slot%4-2;
      const valley = offset === -2;
      // Bend and narrow each tip. The two shoulders run out at different
      // distances, so the line where they meet the dirt isn't a straight bar.
      const twist = knot.turn + (2-row)*knot.curl;
      const a = bearing - s*step + (valley ? 0 : twist + offset*(.304-.089*row));
      const shoulder = .84-.09*row+offset*knot.turn*.64;
      const strength = valley ? .01 : knot.length*(offset ? shoulder : 1);
      if (row === 1) crests.push(strength);
      // Bury the trough between the toes before the last ring. The
      // longer roots lie nearly level before they disappear below grade.
      const y = ground + (row === 0 ? -.14 - .09*extent*strength
        : row === 1 ? Math.min(.26*rise, radius*(valley ? -.24 : .52*strength-.10))
        : Math.min(.70*rise, radius*(.32+.84*strength)));
      const d = radius * [1.16, 1.055, 1.01][row] + extent * strength * [1, .45, .075][row];
      const base = mul(top.p, y / top.p[1]);
      const p = add(base, [Math.cos(a) * d, 0, Math.sin(a) * d]);
      // Clamp the actual toe, not the reach measured from a leaning bole.
      const k = Math.min(1, limit / Math.hypot(p[0], p[2]));
      rows[row].push([p[0]*k, y, p[2]*k]);
    }
  }
  if (flare.rounded) {
    // T-4694. Refine all three rings together. A convex stencil stays inside
    // the planting circle even on a leaning stem. Pull the hollows inward
    // before relaxing the shoulders so a constrained root still has relief.
    const refine = (row, blend) => row.flatMap((p, j) => {
      const left = row[(j + count - 1) % count], right = row[(j + 1) % count];
      return [blend(p, blend(left, right, .5), .22), blend(p, right, .5)];
    });
    rows = rows.map((row, i) => refine(row.map(([x, y, z], j) => {
      const scale = 1 + [.34, .21, .065][i] * crests[j] - [.06, .13, .04][i] * (1 - crests[j]);
      const k = Math.min(scale, limit / Math.max(1e-6, Math.hypot(x, z)));
      return [k * x, y, k * z];
    }), (a, b, t) => add(mul(a, 1 - t), mul(b, t))));
    crests = refine(crests, lerp);
    count *= 2;
  }
  const start = buf.count;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (let s = 0; s <= count; s++) {
      const j = s % count, p = row[j];
      const around = sub(row[(j+1) % count], row[(j+count-1) % count]);
      const high = i === 2 ? add(top.p, mul(norm([p[0], 0, p[2]]), top.r)) : rows[i+1][j];
      const slope = sub(high, i ? rows[i-1][j] : p);
      const normal = norm(cross(around, slope));
      const valley = (1 - crests[j]) * (i === 1 ? .29 : .1);
      const occlusion = (.39 + .18 * i + .07 * normal[1]) * (1 - valley);
      // Follow the height along the trunk, including the first shared ring.
      // A fixed UV interval across uneven shoulders folds grain at the toes.
      const v = flare.rounded ? top.v * clamp01((p[1] + .18) / (top.p[1] + .18))
        : .04 + .15 * i + .048 * crests[j];
      buf.vert(p, normal, mul(tint, occlusion),
        atlasUV(BARK_GRID, barkTile, s / count, v),
        i === 2 ? flexOf(p) : 0);
    }
  }
  // Stitch the three rings to the trunk's next ring. Referencing that ring
  // directly keeps the shoulder watertight, even for a leaning trunk.
  for (let i = 0; i < rows.length; i++) {
    const n = i === 2 ? sides : count;
    const a = start + i * (count + 1), b = a + count + 1;
    // Across a hollow, run the diagonal into the shorter side of
    // the root. This avoids a wide planar skirt spanning adjacent roots.
    if (i===2) joinRings(buf, a, count, b, n);
    else for (let j=0;j<count;j++) {
      const u=a+j, v=b+j;
      if (crests[j]>crests[(j+1)%count]) {
        buf.tri(u,u+1,v); buf.tri(u+1,v+1,v);
      } else {
        buf.tri(u,u+1,v+1); buf.tri(u,v+1,v);
      }
    }
  }
}

// Both rings have a duplicate vertex for their UV seam. Advance the
// nearer angle first so the root and fork can change resolution in place.
function joinRings(buf, a, m, b, n) {
  let u = 0, v = 0;
  while (u < m || v < n) {
    if ((u+1) * n <= (v+1) * m) { buf.tri(a+u, a+u+1, b+v); u++; }
    else { buf.tri(a+u, b+v+1, b+v); v++; }
  }
}

/** A load-bearing limb swells as it leaves the parent. One cross-section
 * just past its foot turns the bark up into the crotch, without changing
 * any of the skeleton's attachment points or downstream leaf seeds. */
function branchCollar(b, rounded = false) {
  const r = b.rad[0];
  const v = sub(b.pts[1], b.pts[0]);
  const d = len(v);
  if (r < .045 || d < r * 1.5) return b;
  const f = Math.min(.54, 2.4 * r / d);
  const p = add(b.pts[0], mul(v, f));
  p[1] -= r * .24 * Math.hypot(v[0], v[2]) / d;
  // Add the lower lip of a load-bearing limb only on the close elm.
  // Preserve the first and last attachment and the angle of the leader.
  if (rounded && r > .075 && f * d >= 1.6 * r) {
    const lip = add(b.pts[0], mul(sub(p, b.pts[0]), .62));
    lip[1] -= .08 * r;
    return { ...b, pts: [b.pts[0], lip, p, ...b.pts.slice(1)],
      rad: [.76 * r, lerp(r, b.rad[1], .62 * f) * 1.16, lerp(r, b.rad[1], f) * 1.11, ...b.rad.slice(1)] };
  }
  // The first ring sits inside the parent. An oversized open end
  // protrudes like a saw cut, especially on the slim 1871 elms.
  return { ...b, pts: [b.pts[0], p, ...b.pts.slice(1)],
    rad: [.76 * r, lerp(r, b.rad[1], f) * 1.11, ...b.rad.slice(1)] };
}

/** A tube along a branch polyline. Bark v runs along the wood at the bark's own
 *  scale: one tile per circumference and a half (`barkRun`), so a trunk and a twig carry
 *  furrows of the same size. */
function tube(buf, b, sides, barkTile, tint, flexOf, closeWood = false, flare = null, elmPhase = null) {
  if (sides < 3) return;
  const n = b.pts.length;
  // A frame per node, carried along the polyline so the seams do not twist.
  const tangents = b.pts.map((p, i) => norm(sub(b.pts[Math.min(n - 1, i + 1)], b.pts[Math.max(0, i - 1)])));
  let u = norm(cross(tangents[0], Math.abs(tangents[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  let barkY = 0, direction = 1;
  const rings = [];
  for (let i = 0; i < n; i++) {
    const t = tangents[i];
    u = norm(sub(u, mul(t, dot(u, t))));
    const w = cross(t, u);
    let r = b.rad[i] * woodK;
    // The root flare: the bottom of a trunk widens into its buttresses.
    if (b.order === 0 && i === 0) r *= closeWood ? (b.pts[0][1] === 0 ? 1.14 : 1.24) : 1.55;
    else if (b.order === 0 && i === 1) r *= 1.08;
    else if (closeWood && b.order > 0 && i === 0) r *= 1.12;
    else if (closeWood && b.order > 0 && i === 1) r *= 1.035;
    // Mirror at a ring, never midway through a polygon. Folding both
    // endpoints of a long span independently could give them the same V
    // and stretch a single line of bark over several metres of trunk.
    if (i > 0) {
      const run = len(sub(b.pts[i], b.pts[i-1])) / Math.max(.05, 2 * Math.PI * r * barkRun);
      const room = direction > 0 ? 1 - barkY : barkY;
      if (room < Math.min(.49, run * .72)) direction *= -1;
      barkY = clamp01(barkY + direction * run);
    }
    const count = b.limbSides && i > b.forkRing ? b.limbSides : sides;
    rings.push({ p: b.pts[i], u, w, r, v: barkY, count });
  }
  if (flare) rootCollar(buf, flare, rings[1], sides, barkTile, tint, flexOf);
  for (let i = flare ? 1 : 0; i < n - 1; i++) {
    const A = rings[i];
    const B = rings[i + 1];
    const base = buf.count;
    for (const ring of [A, B]) {
      const flex = flexOf(ring.p);
      const sides = ring.count;
      const bleached = b.dieback ? clamp01(((ring===A ? i : i+1)/(n-1)-.4)/.6) : 0;
      const bark = bleached ? tint.map((v,j)=>lerp(v,[.56,.48,.36][j],bleached*.67)) : tint;
      for (let s = 0; s <= sides; s++) {
        // Slow spiral in large stems. Use the ring's own coordinate so
        // adjoining segments share every vertex, even at the seam.
        const age = closeWood && b.order === 0 ? clamp01((ring.r-.035)*4) : 0;
        const a = (s / sides) * Math.PI * 2 + age*.19*Math.sin(.76*ring.p[1]);
        const nrm = add(mul(ring.u, Math.cos(a)), mul(ring.w, Math.sin(a)));
        // Full's close bole has uneven buttresses; the second ring eases back
        // into the trunk. Root positions and the rest of the skeleton stay put.
        const buttress = closeWood && b.order === 0 && i < 2
          ? 1 + (ring === rings[0] ? 0.12 : ring === rings[1] ? 0.035 : 0)
            * (Math.sin(a * 3 + 0.4) + Math.sin(a * 5 - 0.7) * 0.45) : 1;
        const grain = 1 + age*(.042*Math.sin(3*a+.37*ring.p[1])+.026*Math.cos(5*a));
        // T-4794. At walking distance the elm's long furrows should catch
        // raking light even on Light, which has no bark normal map. Use the
        // existing ring, with fewer folds on the phone's six or eight sides.
        // Tilt the normal by the radial profile's derivative. Phase belongs
        // to the stem so both faces of a joint agree through the seasons.
        let relief = 0, normal = nrm;
        if (elmPhase !== null && ring.p[1] < 4.5) {
          const y = ring.p[1], depth = clamp01((4.5 - y) / 2.2);
          const folds = sides >= 10 ? 3 : 2;
          const broad = folds*a + elmPhase + .28*y;
          const fine = (folds+1)*a - .65*elmPhase - .17*y;
          relief = depth * (.055*Math.sin(broad) + .032*Math.sin(fine));
          const slope = depth * (.055*folds*Math.cos(broad) + .032*(folds+1)*Math.cos(fine));
          const across = sub(mul(ring.w, Math.cos(a)), mul(ring.u, Math.sin(a)));
          normal = norm(sub(nrm, mul(across, slope / (1 + relief))));
        }
        // The simplified foot already flares into the planter. Cut
        // into it without widening that footprint on the plank walk.
        const offset = ring.p[1] === 0 ? Math.min(0, relief) : relief;
        const p = add(ring.p, mul(nrm, ring.r * buttress * (grain + offset)));
        // Darker low on the bole and on the underside of a limb.
        const rootShade = closeWood && b.order===0 ? .62 + .38*clamp01(p[1]/1.35)
          : elmPhase !== null ? .35 + .65*clamp01(p[1]/1.35) : 1;
        const ao = (.72 + .28 * clamp01((p[1]+1.5)/6)*(.80+.20*(nrm[1]*.5+.5)))*rootShade;
        buf.vert(p, normal, mul(bark, ao * (1 + 5*relief)), atlasUV(BARK_GRID, barkTile, s / sides, ring.v), flex);
      }
    }
    if (b.pointTip && i === n - 2 && B.r === 0) {
      // A fine supporting shoot ends at one point.
      for (let s = 0; s < A.count; s++) buf.tri(base+s, base+s+1, base+s+A.count+1);
    } else joinRings(buf, base, A.count, base+A.count+1, B.count);
  }
}

/**
 * Clipped evergreens need foliage under their outer sprays, but the former
 * closed body sampled a single bark texel in the opaque WOOD batch. At a walk
 * that was a faceted green ball, and removing leaves could leave the ball.
 * Fill the same clipped envelope with separate scale-leaf sprays at varied
 * depths and turns instead. Every face has a real leaf mask, including sun and
 * point shadows; there is no closed surface or green material in the wood.
 * Its own random stream preserves the existing supporting branches and sprays.
 */
function clippedFoliage(buf, sk, k, colour, [sectors, layers], seed, tile, leafCover, leafScale) {
  const rnd = mulberry32(seed ^ 0x3866c);
  const [u0, u1, v0, v1] = LEAF_CROP[tile] ?? FULL_TILE;
  const y0 = sk.baseY + sk.crownH * 0.02;
  const y1 = sk.baseY + sk.crownH * 0.97;
  for (let j = 0; j < layers; j++) {
    for (let i = 0; i < sectors; i++) {
      const keep = rnd() < leafCover;
      const up = (j + rnd()) / layers;
      const y = lerp(y0, y1, up);
      const ph = ((i + rnd() * 0.45) / sectors) * Math.PI * 2 + j * 2.39996;
      const radial = [Math.cos(ph), 0, Math.sin(ph)];
      const r = sk.envR([sk.off[0] + radial[0], y, sk.off[2] + radial[2]]) * k * (0.62 + rnd() * 0.35);
      const at = [sk.off[0] + radial[0] * r, y, sk.off[2] + radial[2] * r];
      const turn = ph + (rnd() - 0.5) * 0.8;
      const across = [-Math.sin(turn), 0, Math.cos(turn)];
      const lean = 0.15 + rnd() * 0.35;
      const upright = norm([Math.cos(turn) * lean, 1, Math.sin(turn) * lean]);
      const roll = (rnd() - 0.5) * 1.3;
      const side = add(mul(across, Math.cos(roll)), mul(upright, Math.sin(roll)));
      const along = add(mul(upright, Math.cos(roll)), mul(across, -Math.sin(roll)));
      const width = Math.max(sk.R * 0.5, 2 * Math.PI * r / sectors * 1.5) * (0.85 + rnd() * 0.3);
      const height = Math.max((y1 - y0) / layers * 1.6, width * 0.8) * (0.85 + rnd() * 0.3);
      const tint = 0.78 + rnd() * 0.22;
      if (!keep) continue;
      const base = buf.count;
      for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) {
        let p = add(at, add(mul(side, (u - 0.5) * width * leafScale), mul(along, (v - 0.5) * height * leafScale)));
        const py = Math.max(y0, Math.min(y1, p[1]));
        const delta = [p[0] - sk.off[0], 0, p[2] - sk.off[2]];
        const reach = len(delta);
        const limit = sk.envR([p[0], py, p[2]]) * 0.98;
        if (reach > limit) p = [sk.off[0] + delta[0] * limit / reach, py, sk.off[2] + delta[2] * limit / reach];
        else p[1] = py;
        const n = norm(add(radial, [side[0] * (u - 0.5) * 0.3, 0.2 + (v - 0.5) * 0.3, side[2] * (u - 0.5) * 0.3]));
        buf.vert(p, n, mul(colour, tint * (0.82 + 0.18 * up)), atlasUV(LEAF_GRID, tile, u, v), 0.45 + 0.4 * up + v * 0.18);
      }
      buf.tri(base, base + 1, base + 2);
      buf.tri(base, base + 2, base + 3);
    }
  }
}

/** T-3223: a solid bloom, a small low sphere squashed by `sy`, drawn with the wood off one
 *  flat texel of the smooth bark tile. */
function blob(buf, at, r, sy, colour, [seg, rings], flex) {
  const uv = atlasUV(BARK_GRID, BARK_TILES.smooth, 0.5, 0.5);
  const base = buf.count;
  for (let j = 0; j <= rings; j++) {
    const th = (j / rings) * Math.PI;
    for (let i = 0; i <= seg; i++) {
      const ph = (i / seg) * Math.PI * 2;
      const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      const shade = 0.78 + 0.22 * (n[1] * 0.5 + 0.5);
      buf.vert([at[0] + n[0] * r, at[1] + n[1] * r * sy, at[2] + n[2] * r], n, mul(colour, shade), uv, flex);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i;
      const b = a + seg + 1;
      buf.tri(a, a + 1, b);
      buf.tri(a + 1, b + 1, b);
    }
  }
}

/** A close leaf has its own plane, rolled edge and arcing central vein.
 * The five-point fan leaves the blade's base on the shoot and the midrib
 * above the margins. Replacing two planar strips in garden leaves costs
 * no extra faces. Negative U retains the species outline in every pass. */
function lamina(buf, family, root, axis, across, outward, height, turn, pitch, colour, flex) {
  // Vary the blade, never the site's RNG stream or the next surviving spray.
  const phase = root[0] * 131 + root[2] * 31 + root[1] * 17;
  const roll = Math.sin(phase);
  const scale = .89 + .11 * Math.sin(phase * 3);
  const length = Math.min(height * .62, [0,.078,.16,.10,.145,.124,.164,.132,.15][family]) * scale;
  const width = length * [0,.57,.72,1.08,.72,.94,.64,.21,1.07][family];
  const heading = norm(add(add(axis, mul(across, turn * 1.8)), [0,pitch,0]));
  const lightward = norm(add([0,1,0], mul(outward,.82)));
  let side = cross(heading, lightward);
  if (len(side) < .01) side = cross(heading, [0,0,1]);
  const right = norm(add(side, mul(cross(side, heading), .4 * roll)));
  const up = norm(cross(right, heading));
  const arch = length * (.094 + .035 * Math.cos(phase));
  const sag = length * (family === 7 ? .38 : .17 + .08 * roll);
  const twist = .41 * roll;
  const base = buf.count;
  for (const [u,v] of [[0,0],[1,0],[1,1],[0,1],[.5,.48]]) {
    const x = u - .5;
    const p = add(add(root, mul(heading, length*v)), mul(right, width * x));
    // Several projected corners sit outside the alpha cutout. Lower them
    // into a shallow V so the crease follows the actual central vein.
    const fold = width * (.09+.05*Math.sin(phase*2));
    const lift = 4 * arch * v * (1 - v) + width*x*twist*v - fold*Math.abs(x)*v;
    p[1] -= sag * v * v;
    const normal = norm(add(up, add(mul(right, .65*x - twist*v),
      mul(heading, (2*sag*v*up[1] - 4*arch*(1-2*v) - width*x*twist) / Math.max(.001,length)))));
    buf.vert(add(p, mul(up, lift)), normal, mul(colour, (.36+.3*v) * (.97+.09*roll)),
      [u-family*2,v], flex+.13*v);
  }
  for (let i = 0; i < 4; i++) buf.tri(base+i, base+(i+1)%4, base+4);
}

/** T-4613: the level layers that close a coarse crown from above (see grownTemplate): [height
 *  in the crown, half-width as a share of `k`], and `k` the widest layer's half-width as a share
 *  of the crown's radius. Each is a six-sided dome of the species' whole mass tile, its centre
 *  raised: the tile's own ragged edge is the layer's rim, so from the walk it is a spray of
 *  leaves and never a straight-edged plate. */
export const CROWN_CAP_LAYERS = Object.freeze([Object.freeze([0.52, 1.0]), Object.freeze([0.84, 0.62])]);
export const CROWN_CAP_SIDES = 6;
function crownCap(buf, sk, centre, k, tile, shade, rnd) {
  const [u0, u1, v0, v1] = LEAF_CROP[tile] ?? FULL_TILE;
  const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, ur = (u1 - u0) * 0.48, vr = (v1 - v0) * 0.48;
  for (const [hk, rk] of CROWN_CAP_LAYERS) {
    const half = k * rk * sk.R;
    if (!(half > 0)) continue;
    const at = [centre[0], sk.baseY + sk.crownH * hk, centre[2]];
    const yaw = rnd() * Math.PI * 2;
    const tip = [0.14 * (rnd() - 0.5), 0.14 * (rnd() - 0.5)];
    const { colour, flex } = shade(at);
    // `shade` reads the crown's middle as its dark inside; a layer open to the sky is not
    const lit = mul(colour, 1.0 + 0.3 * hk);
    const base = buf.count;
    buf.vert(add(at, [0, half * 0.2, 0]), [0, 1, 0], mul(lit, 1.08), atlasUV(LEAF_GRID, tile, uc, vc), flex);
    for (let i = 0; i < CROWN_CAP_SIDES; i++) {
      const a = yaw + (i / CROWN_CAP_SIDES) * Math.PI * 2;
      const x = Math.cos(a), z = Math.sin(a), r = half * (0.9 + 0.2 * rnd());
      // tipped a little, and the rim uneven, so no eye is exactly in its plane and no two match
      const p = add(at, [x * r, r * (tip[0] * x + tip[1] * z) - half * 0.06 * rnd(), z * r]);
      buf.vert(p, norm([x * 0.6, 1, z * 0.6]), mul(lit, 0.9 + 0.12 * rnd()),
        atlasUV(LEAF_GRID, tile, uc + ur * Math.cos(a - yaw), vc + vr * Math.sin(a - yaw)), flex);
    }
    // wound to face up
    for (let i = 0; i < CROWN_CAP_SIDES; i++) buf.tri(base, base + 1 + ((i + 1) % CROWN_CAP_SIDES), base + 1 + i);
  }
}

/** T-4953: `count` sprays through the outer half of a crown (see grownTemplate), spaced by the
 *  golden angle. Lower and inner ones are darker, as the underside of a closed head is. */
function crownFill(buf, sk, centre, count, leafScale, tile, shade, rnd) {
  const half = sk.crownH * .5, size = Math.min(sk.R, half) * .74 * leafScale;
  const turn = rnd() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const v = .92 - 1.7 * (i + .5) / count, a = turn + i * 2.399963, k = .5 + .32 * Math.sqrt(rnd());
    const y = sk.baseY + half * (1 + v * (.62 + .3 * k));
    const r = Math.max(.35 * sk.R * Math.sqrt(1 - v * v), Math.min(sk.R, sk.envR([centre[0], y, centre[2]])) * k);
    const out = norm([Math.cos(a) * Math.sqrt(1 - v * v), v, Math.sin(a) * Math.sqrt(1 - v * v)]);
    const at = [centre[0] + Math.cos(a) * r, y, centre[2] + Math.sin(a) * r];
    const { colour, flex } = shade(at);
    card(buf, at, norm(add([0, .7, 0], mul(out, .6))), size * (.85 + .3 * rnd()), tile, mul(colour, .84 + .16 * v), out, flex, rnd, out);
  }
}

/** One foliage card: a quad of the species' spray, turned the way the twig
 *  carries it. Its normal is bent toward the crown's outside, so a crown shades
 *  as a volume (lit cap, darker interior) while each card keeps its own cut-out
 *  silhouette. */
function card(buf, at, dir, size, tile, colour, outward, flex, rnd, facing = null, seat = at, fork = null) {
  // On shrubs and evergreens, facing turns the card toward the
  // outside of the crown. A broadleaf uses this same random draw as
  // the offset of its close shoot, retaining its roll around the axis.
  let t = norm(add(dir, mul(randUnit(rnd), 0.6)));
  let side;
  if (facing && !buf.broad) {
    const along = sub(t, mul(facing, dot(t, facing)));
    t = len(along) > 0.2 ? norm(along) : norm(sub([0, 1, 0], mul(facing, facing[1])));
    side = norm(cross(t, facing));
  } else side = norm(cross(t, randUnit(rnd)));
  const w = size * (0.85 + rnd() * 0.3);
  const h = size * (1.0 + rnd() * 0.35);
  const flip = rnd() < 0.5;
  // T-3017: the quad is cut to the tile's opaque box (LEAF_CROP), in the tile's
  // own units, so every leaf stands exactly where the whole tile put it and the
  // GPU no longer shades and alpha-tests the empty margin round each spray.
  const [u0, u1, v0, v1] = LEAF_CROP[tile] ?? FULL_TILE;
  let cardN = norm(cross(side, t));
  if (buf.broad && facing) {
    // Follow the first near shoot below, including some of its offset,
    // while keeping the base on the bud. Rebuild its frame after tilting.
    const tip = add(mul(t,h*.48),add(mul(side,w*.18),mul(cardN,w*.14)));
    t = norm(add(tip,mul(facing,w*.32)));
    cardN = norm(cross(side,t));
    side = cross(t,cardN);
  }
  const n = norm(add(mul(outward, 0.78), mul(cardN, 0.22 * (rnd() < 0.5 ? 1 : -1))));
  // T-4286. Give each broadleaf spray its own handedness, including
  // the mid crowns previously drawn on flat outward-facing rectangles.
  // Hold the base of the masked spray and its wind weight on the wood.
  const broad = buf.broad;
  const roll = broad ? (flip ? -1 : 1)*(.36+.22*Math.sin(5*at[0]+8*at[2])) : 0;
  const quad = (root, across, width, height, along = t, anchor = flex) => {
    const base = buf.count;
    const faceN = buf.sprays
      ? norm(add(mul(outward, 0.78), mul(norm(cross(across, along)), 0.22))) : n;
    // Twist the tip in opposite directions on either side. Retain four
    // corners and a real crease along the diagonal on every close spray.
    const bladeN = norm(cross(across, along));
    const curl = broad ? (facing ? Math.sign(roll)*(.46+Math.abs(roll)*.7) : roll) : buf.sprays ? .19 : buf.elm ? .68 : 0;
    const stagger = broad && facing ? .16*Math.sin(11*at[0]+5*at[1]) : 0;
    // Centre a dense mid-distance mass where its tile is actually
    // leafy. Its two triangles interpolate the twist across a diagonal.
    // Subtract that displacement too so the socket lies on the face.
    const dense = broad && facing && (tile & 1);
    const inset = dense ? .38-v0 : 0;
    // The round oak has a cleft down the middle of the mass tile.
    const centre = dense && tile===LEAF_TILES.oak_round[1] ? .41 : .5;
    const u = (centre-u0)/(u1-u0), v = inset/(v1-v0);
    const socket = (flip ? -1 : 1)*(u1-u0)*(v1-v0)*(Math.min(u,v)-u*v);
    const sag = broad ? (broad==='willow' ? .32 : .095) : curl*.55;
    for (const [tu, tv] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) {
      const cu = flip ? centre-tu : tu-centre;
      const cv = tv - (broad ? v0 : .15);
      const offset = cu*cv-socket;
      const p = add(root, add(mul(across, (cu - Math.abs(stagger)*offset)*width), mul(along, (cv-inset)*height)));
      p[1] += width * stagger * offset;
      const lift = curl * offset;
      const cornerN = norm(add(faceN, add(mul(across, cu * .36 - curl * cv),
        mul(along, (tv - .5) * .28 - curl * cu))));
      p[1] -= height * sag * (cv*cv - inset*(v1-v0));
      buf.vert(add(p, mul(bladeN, width * lift)), cornerN, colour,
        atlasUV(LEAF_GRID, tile, tu, tv), anchor + (broad ? cv-inset : tv) * .18);
    }
    // Mirroring a spray must not reverse the lit side of the leaf.
    if (broad && flip) {
      buf.tri(base, base + 2, base + 1);
      buf.tri(base, base + 3, base + 2);
    } else {
      buf.tri(base, base + 1, base + 2);
      buf.tri(base, base + 2, base + 3);
    }
  };
  if (!buf.sprays) { quad(at, side, w, h); return; }
  // Full's close crown carries smaller sprays at successive nodes.
  // One tapered shoot carries their roots along its length. Its random
  // stream is local to this clump and independent of the viewing date.
  const shoot = add(mul(t, h * 0.48), add(mul(side, w * 0.18), mul(cardN, w * 0.14)));
  const tip = add(at, shoot);
  // A lateral leaves partway up the first shoot, with the same motion
  // as the supporting stem at that point. Shell buds may be offset from
  // the wood so the first shoot starts at the skeleton's actual seat.
  if (fork) seat = fork.at;
  // The card centre may be jittered into a gap. Its stalk begins on
  // actual wood and spans that gap. Close rose and hydrangea shoots bow
  // at the opposite pair of leaflets and taper to the terminal blade.
  const paired = buf.sprays.blade === 1 || buf.sprays.blade === 2;
  const elbow = paired ? add(add(seat,mul(sub(tip,seat),.54)),[0,.075*h,0]) : null;
  // Leave a narrow socket beneath a rose's terminal leaflet. A cone
  // ending exactly at its alpha-cut tip vanishes a few pixels too soon.
  const rose = buf.sprays.blade === 1;
  const radius = rose ? Math.min(.0025, size*.012) : Math.min(.008, size*.006);
  const twig = { pts: paired ? [seat,elbow,tip] : [seat,tip],
    rad: paired ? [radius,radius*.74,rose ? radius*.54 : 0] : [radius,0], pointTip:!rose };
  const startFlex = fork?.flex ?? buf.sprays.flexOf(seat);
  const endFlex = flex+.027;
  tube(buf.sprays.wood, twig, 3, buf.sprays.barkTile, buf.sprays.tint,
    p => p===seat ? startFlex : p===elbow ? lerp(startFlex,endFlex,.54) : endFlex);
  if (broad && buf.sprays.blade >= 4) {
    // One woody fork per bud, four lateral sprays and a scale blade at
    // the end of its smaller shoot. The same twelve leaf triangles carry
    // both the clustered foliage and the arch of the individual blade.
    const axis = norm(sub(tip,seat));
    const face = norm(cross(axis,side));
    const right = cross(face,axis);
    const maple = broad==='maple';
    const down = broad==='willow' ? -.44 : .08;
    // The two small side shoots are rarely level across the stem.
    // Keep the paired maple sockets opposite but let one leaflet rise.
    const tilt = .23 + .19*Math.sin(7*seat[0]+11*seat[2]);
    const spread = broad==='willow' ? .38 : broad==='elm' ? .70 : .86;
    // The two lateral pairs turn about the shoot. Vary this angle
    // along a branch so a row of shoots cannot form a common plane.
    const turn = .52 + .58*Math.sin(11*tip[1]-6*tip[2]);
    for (const hand of [-1,1]) {
      // Opposite leaves on a maple. Stagger the others along the shoot.
      const f = maple ? .54 : hand < 0 ? .21 : .69;
      const root = add(seat,mul(sub(tip,seat),f));
      const angle = maple ? 0 : hand*turn*.55;
      const flank = add(mul(right,Math.cos(angle)),mul(face,Math.sin(angle)));
      const dir = norm(add(add(axis,mul(flank,spread*hand)),[0,down+tilt*hand,0]));
      const edge = norm(cross(dir,add(face,mul(right,hand*(.6+turn*.53)))));
      const reach = (broad==='elm' ? .89 : .67)*(1+hand*tilt*.38);
      quad(root,edge,w*reach,h*reach,dir,lerp(startFlex,endFlex,f));
    }
    if (fork) {
      lamina(buf,buf.sprays.blade,tip,axis,right,outward,h,roll,down,colour,endFlex);
    } else {
      const f = .37+.55*roll;
      return {at:add(seat,mul(sub(tip,seat),f)),flex:lerp(startFlex,endFlex,f)};
    }
    return;
  }
  const nodes = paired ? [[.54,-.8,-.17],[.54,.8,.09],[1,-.04,.13]]
    : [[.12,-.55,-.38],[.55,.48,.32],[1,-.24,-.16]];
  for (const [along, turn, pitch] of nodes) {
    const root = along===1 ? tip : elbow ?? add(seat,mul(sub(tip,seat),along));
    const anchorFlex = lerp(startFlex,endFlex,along);
    const across = norm(add(side, mul(cardN, turn)));
    // A single scale leaf at selected shoot ends. Other sprays carry
    // the mass of the canopy. Reserve the arched fan for these terminals.
    const blade = buf.sprays.blade;
    if (!blade || (blade >= 4 && (along !== 1 || !flip || Math.sin(87*at[0]+19*at[2])<.68))) {
      quad(root, across, w * .62, h * .62, norm(add(t, mul(cardN, pitch))));
      continue;
    }
    lamina(buf, blade, root, t, across, outward, h, turn, pitch, colour, anchorFlex);
  }
}

// T-4278. Keep the gaps between arms when fine shoots become too
// small to draw. Split the summer crown along its widest dimension,
// then follow the mean twig direction inside each group. Never sort
// the skeleton itself: its bud order belongs to every season and level.
function crownGroups(clumps, count) {
  const groups = [];
  function split(row,n) {
    const lo = [...row[0].at], hi = [...lo];
    for (const c of row) for (let i=0;i<3;i++) {
      if (c.at[i]<lo[i]) lo[i]=c.at[i];
      if (c.at[i]>hi[i]) hi[i]=c.at[i];
    }
    const span = sub(hi,lo);
    if (n>1) {
      const axis = span.indexOf(Math.max(...span));
      const left = n>>1, cut = Math.round(row.length*left/n);
      row.sort((a,b)=>a.at[axis]-b.at[axis]);
      split(row.slice(0,cut),left);
      split(row.slice(cut),n-left);
      return;
    }
    let at=[0,0,0], dir=[0,0,0];
    for (const c of row) {
      at=add(at,c.at);
      dir=add(dir,c.dir);
    }
    groups.push({at:mul(at,1/row.length),dir:norm(dir),span:len(span),row});
  }
  split(clumps.slice(),Math.min(count,clumps.length));
  return groups;
}

// Choose among complete summer groups. Prefer the ones that add
// the most missing silhouette from several bearings, breaking ties
// toward groups with more of their actual buds still open.
function thinCrown(buf,buds,limit,seated) {
  const want = Math.min(limit,Math.ceil(buds.reduce((n,v)=>n+v,0)));
  if (want>=buds.length) return;
  const edges = Array.from({length:12},(_,i)=> {
    const x=Math.cos(i*Math.PI/6), z=Math.sin(i*Math.PI/6);
    return buds.map((_,k)=>{
      let edge=0;
      for(let j=k*12;j<k*12+12;j+=3) edge=Math.max(edge,buf.pos[j]*x+buf.pos[j+2]*z);
      return edge;
    });
  });
  const extent=edges.map(()=>0);
  const keep=new Set();
  while(keep.size<want) {
    let best=-1, gain=-1;
    for (let j=0;j<buds.length;j++) {
      if (!buds[j] || keep.has(j)) continue;
      let score=0;
      for (let i=0;i<edges.length;i++) score+=Math.max(0,edges[i][j]-extent[i]);
      score=(score+.5)*(.65+buds[j]);
      // Prefer a live bud on an exposed main arm as the crown thins.
      if (seated?.has(j)) score*=2.75;
      if (score>gain) { best=j; gain=score; }
    }
    if (best<0) break;
    keep.add(best);
    for (let i=0;i<edges.length;i++) extent[i]=Math.max(extent[i],edges[i][best]);
  }
  // All tufts use the same four-vertex topology.
  for (const [a,stride] of [[buf.pos,12],[buf.nrm,12],[buf.col,12],[buf.uv,8],[buf.flex,4]]) {
    let to=0;
    for(let i=0;i<buds.length;i++) if(keep.has(i)) {
      a.copyWithin(to,i*stride,(i+1)*stride);
      to+=stride;
    }
    a.length=to;
  }
  buf.idx.length=keep.size*6;
}

// Give each reduced arm an overlapping spray before any buds shed.
// The atlas carries most of its leaves a third of the way to a wing.
function seatElmArms(leaves,branches,radius) {
  const p=leaves.pos;
  const used=new Set();
  for(const arm of branches) {
    if (!arm.pointTip) continue;
    // Use the last third of the arm, where the wood still has
    // enough width to meet the leaves even when seen side on.
    let best=Infinity, move, start;
    const end=arm.pts.at(-1), ax=sub(arm.pts.at(-2),end);
    for(let i=0;i<p.length;i+=12) {
      if (used.has(i/12)) continue;
      const mid=mul(add(p.slice(i+3,i+6),p.slice(i+6,i+9)),.5);
      for(const j of [i,i+9]){
        const target=add(mid,mul(sub(p.slice(j,j+3),mid),.28));
        const f=Math.max(.12,Math.min(.34,dot(sub(target,end),ax)/Math.max(1e-6,dot(ax,ax))));
        const d=sub(add(end,mul(ax,f)),target);
        const err=len(d)+.44*len(ax)*f;
        if (err<best) {best=err;move=d;start=i;}
      }
    }
    if (!move) break;
    // Limit the correction so a lone outlying arm cannot drag a
    // cluster over the open centre of the vase.
    const k=Math.min(1,.245*radius/Math.max(.01,len(move)));
    for(let j=start;j<start+12;j++)p[j]+=move[(j-start)%3]*k;
    used.add(start/12);
  }
  return used;
}

// T-4387. Aim the elm's small forks at the most isolated low shoots.
// In other broadleaf trees, leaf fall exposes the missing secondary
// wood. Only spend spare triangles within that date's canopy budget.
function supportCrown(wood, leaves, drawnWood, budget, radius, barkTile, tint, flexOf, pendant=false, exposed=false) {
  if (budget<3 || !drawnWood.length) return;
  const nearest = woodIndex(drawnWood,Math.max(1,radius),3);
  const shoots = [];
  for (let i=0;i<leaves.pos.length;i+=12) {
    // The middle of the painted ridge, after fitting the crown.
    const p = leaves.pos;
    const mid = mul(add(p.slice(i+3,i+6),p.slice(i+6,i+9)),.5);
    const j = i/3;
    let tip = mid, flex = (leaves.flex[j+1]+leaves.flex[j+2])*.5;
    if (pendant) {
      // On pendant elm shoots the low wing is often clear of both
      // the crown and its limb. Support it inside the painted part.
      const wing = p[i+1]<p[i+10] ? i : i+9;
      tip = add(mid,mul(sub(p.slice(wing,wing+3),mid),.305));
      flex = lerp(flex,leaves.flex[wing/3],.305);
    }
    const base = nearest(sub(tip,[0,radius*.34,0]));
    if (!base) continue;
    const gap = len(sub(tip,base.at));
    if (gap>radius*(pendant ? .10 : .24)) {
      let air=gap;
      if (exposed) {
        // A shoot may already rest on a limb at its high side. Use
        // the smaller clearance so we spend this twig on a wider gap.
        for(const j of [i,i+9]){
          const anchor=add(mid,mul(sub(p.slice(j,j+3),mid),.28));
          air=Math.min(air,nearest(anchor)?.gap ?? gap);
        }
      }
      shoots.push({base,tip,gap,air,flex});
    }
  }
  // Prefer gaps low on the skyline. A shoot beside another can share
  // its apparent support from most bearings.
  for (const shoot of shoots) {
    let d2=shoot.gap*shoot.gap;
    for (const other of shoots) if (other!==shoot) {
      const x=other.tip[0]-shoot.tip[0], y=other.tip[1]-shoot.tip[1], z=other.tip[2]-shoot.tip[2];
      d2=Math.min(d2,x*x+y*y+z*z);
    }
    const reach = Math.hypot(shoot.tip[0],shoot.tip[2]);
    shoot.supportPriority = exposed
      ? shoot.air + .55*Math.sqrt(d2) - .16*shoot.tip[1] + .06*reach
      : Math.sqrt(d2) - .28*shoot.tip[1] + (pendant ? .28*reach : 0);
  }
  shoots.sort((a,b)=>b.supportPriority-a.supportPriority);
  for (const {base,tip,gap,flex} of shoots) {
    const r = pendant ? Math.min(.117, Math.max(.065,base.r*.93), .035+gap*.024) : Math.min(base.r*.8, gap*.017);
    if (r<.008) continue;
    // Carry a visible thickness through the first leaf. Extrapolate
    // its wind weight over the small hidden length beyond the join.
    const over = exposed ? Math.min(.18,.84/gap) : 0;
    const end = add(tip,mul(sub(tip,base.at),over));
    const rootFlex = flexOf(base.at);
    tube(wood,{pts:[base.at,end],rad:[r,0],pointTip:true},3,barkTile,tint,
      p => p===end ? lerp(rootFlex,flex,1+over) : rootFlex);
    budget-=3;
    if (budget<3) break;
  }
}

// T-4345. Gather the leaves around a ridge through the cluster. Each
// side recedes independently, so a view along one still sees the other.
function crownTuft(buf, at, group, size, tile, colour, outward, flex, rnd, willow=false, support=null) {
  const {dir,row} = group;
  if (!(size>0)) return;
  const skew = (rnd()<.5 ? -1 : 1)*(.08+.16*rnd());
  const hand = Math.sign(skew);
  // On an outer branch, put the ridge toward the nearest inner
  // cluster so both shoots stay attached when we omit the twig.
  const aim = support ? norm(sub(support,at)) : outward;
  const a = Math.atan2(aim[2],aim[0]) + (rnd()-.5)*(support ? .54 : 1.6);
  const front = norm([Math.cos(a), .15+.28*outward[1], Math.sin(a)]);
  const across = norm(cross([0,1,0],front));
  const up = cross(front,across);
  const tilt = support ? hand*(.24+aim[1])*.55 + (rnd()-.5)*.78
    : .7*dot(dir,across) + (rnd()-.5)*1.45;
  const run = norm(add(up,mul(across,tilt)));
  const side = cross(run,front);
  const width = size*(.92+.18*rnd());
  const height = size*(willow ? .83 : .51+.22*rnd());
  const depth = width*(.86+.35*rnd());
  const k = buf.count;
  const vertex = (x,y,z,s,t) => {
    const p = add(at,add(mul(run,y),add(mul(side,x),mul(front,z))));
    // Shade the rounded envelope of the sprays, keeping the interior
    // crease in shade and the outward tips in the light.
    const n = norm(add(outward,add(mul(side,x/size*.67),mul(run,y/size*.55))));
    const light = 1 + .16*dot(outward,sub(p,at))/size;
    // Mark these paired sprays in the positive U range above the atlas.
    // The ridge has a single wind weight and position on both faces.
    const uv = atlasUV(LEAF_GRID,tile,s,t);
    uv[0] += 2;
    buf.vert(p,n,mul(colour,light),uv,flex+.07*(1+y/height));
  };
  // Follow the slope of the actual summer terminals. One side of an
  // arch can trail far below the other. Small groups without a clear
  // slope follow the twig instead. A willow trails on both sides.
  let run2=0, rise=0;
  for (const bud of row) {
    const d=sub(bud.at,group.at);
    const x=dot(d,side);
    run2+=x*x;
    rise+=x*dot(d,run);
  }
  const slope = Math.tanh(rise/(run2+.01*size*size));
  const wing = (sign) => {
    const reach = 1+sign*skew;
    const tip = .57*sign*slope + (willow ? -.52 : dir[1]*.30) + (rnd()-.5)*.85;
    vertex(sign*width*reach,tip*height,depth*(.26-reach),.99,.34+.32*rnd());
  };
  wing(-1);
  // Keep the join inside the leafy part of the tile. Skew the sampled
  // midrib independently of the twig slope to vary the outline.
  vertex(0,-height,depth*.26,.14+.14*rnd(),.01);
  vertex(0,height,depth*.26,.14+.14*rnd(),.99);
  wing(1);
  buf.tri(k,k+1,k+2);
  buf.tri(k+2,k+1,k+3);
}

// T-4391. Two buds which overlap on the same limb can share a
// support. Spend the next twig in the largest remaining gap.
function spreadSupports(gaps,limit) {
  const chosen=[];
  while (chosen.length<limit && gaps.length) {
    let best=0;
    for (let i=1;i<gaps.length;i++) if (gaps[i].gap>gaps[best].gap) best=i;
    const [next]=gaps.splice(best,1);
    chosen.push(next);
    const p=next.c.at;
    for (const other of gaps) {
      const q=other.c.at;
      const dx=p[0]-q[0], dy=p[1]-q[1], dz=p[2]-q[2];
      const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
      other.gap=Math.min(other.gap,d-.42*other.c.r);
    }
  }
  return chosen;
}

// T-4381. At street distance the four triangles at each bud make
// two distinct shoots, just as in the close crown with woody forks.
// The second follows the first for a short way, then turns out and
// down. Mid keeps the longer one, complete with its twist.
function elmCards(buf,c,lod,{outward,colour,flex},scale,sun,mass,rnd,share=1) {
  const size = c.r*scale*(.95 + rnd()*.56);
  const axis = norm(add(c.dir,mul(randUnit(rnd),.55)));
  const side = norm(cross(axis,randUnit(rnd)));
  // Short twigs on top of the dome carry a single terminal spray.
  // Keep consuming its random draw so the fork retains its bearing.
  const tile = rnd()<(c.shell ? 0 : c.hang ? .13 : .51) ? mass : sun;
  const hand = rnd()<.5 ? -1 : 1;
  const pitch = c.hang ? -.35 : .31;
  const forkDir = norm(add(add(axis,mul(side,hand*(.85+.45*rnd()))),[0,pitch,0]));
  if (buf.sprays) {
    const fork = card(buf,c.at,axis,size,tile,colour,outward,flex,rnd,null,c.seat ?? c.at);
    card(buf,c.at,forkDir,size,sun,colour,outward,flex,rnd,null,c.seat ?? c.at,fork);
    return;
  }
  // Mid has only one of the two near sprays. Let it spread across
  // the gap with a stronger twist, keeping a shorter upright apex.
  const mid = lod==='mid';
  const h = size*(mid && c.shell ? 1.09 : tile===mass ? 1.05 : 1.24)/Math.sqrt(share);
  const w = h*(.80 + rnd()*.38)*(mid ? 1.24 : 1);
  const shoot = (root,dir,edge,reach,mask,twist,anchor,joint) => {
    const [u,v,lo,hi] = LEAF_CROP[mask];
    const face = cross(edge,dir);
    // Outer leaflets finish at unequal heights. Keep the centre vein
    // and the fork on the same triangle through both detail levels.
    const bias = Math.sin(3*root[0]+7*root[1]+11*root[2]);
    const end = mul(add(mul(edge,Math.cos(twist)),mul(face,Math.sin(twist))),.89+.18*bias);
    end[1] += .31*bias;
    const tip = add(root,mul(dir,h*reach));
    tip[1]-=h*reach*(c.hang ? .2 : .08);
    const k = buf.count;
    const facing = dot(face,outward)<0 ? -1 : 1;
    for (const top of [false,true]) {
      const across = top ? end : edge;
      const n = norm(add(mul(outward,facing),mul(cross(across,dir),.43)));
      for (const a of [u,v]) {
        const pos = add(top ? tip : root,mul(across,(a-.5)*w*reach));
        buf.vert(pos,n,colour,atlasUV(LEAF_GRID,mask,a,top ? hi : lo),anchor+(top ? .14 : 0));
      }
    }
    buf.tri(k,k+1,k+2);
    buf.tri(k+2,k+1,k+3);
    // The centre vein crosses the first triangle at this height.
    // Interpolate on that triangle, including the wind weight, so
    // even a tightly twisted spray has no gap at the fork.
    if (joint) {
      const left = add(root,mul(edge,(u-.5)*w));
      const upper = add(tip,mul(end,(u-.5)*w));
      return add(root,mul(sub(upper,left),joint));
    }
  };
  const twist = hand*(.43+.46*rnd()+(mid ? .25 : 0));
  const joint = lod==='near' ? .22+.18*rnd() : buf.tips?.has(c) ? .39 : 0;
  const at = shoot(c.at,axis,side,1,tile,twist,flex,joint);
  if (mid && joint) buf.tip(c,at,flex+joint*.14);
  else if (joint) {
    const edge = norm(cross(forkDir,add(side,mul(cross(side,axis),hand*.46))));
    shoot(at,forkDir,edge,.74+.19*rnd(),sun,-hand*(.48+.61*rnd()),flex+joint*.14);
  }
}
/** The share of an elm's clumps each level draws (T-3017); `coarse`, the
 *  phone's tier, draws fewer, larger sprays, the same leaf area on fewer cards.
 *  Far is 0.02, not 0.05 (T-3032): the 1904 spawn sees 500 far elms, and at 0.05
 *  they took its frame to 4,603,239 triangles, over the 4.6M ceiling. */
const ELM_SHARE = { near: 1, mid: 0.51, far: 0.02 };
const ELM_SHARE_COARSE = { near: 1, mid: 0.33, far: 0.02 };

/**
 * Build a species template at one level of detail. The skeleton is grown from
 * `seed`, so the same seed gives the same tree at every level.
 *
 * @returns {{ wood: THREE.BufferGeometry, leaves: THREE.BufferGeometry, height: number,
 *             crownR: number, trunkR: number }}
 */
export function buildTreeTemplate(spec, seed, lod = 'near', options = {}) {
  // T-4179: a planter may draw its trees' wood slimmer than they grew (`woodK`) and their bark
  // longer along the wood (`barkRun`). A spec naming neither is built exactly as before.
  const prior = [barkRun, woodK];
  barkRun = Number.isFinite(spec.barkRun) && spec.barkRun > 0 ? spec.barkRun : 1.5;
  woodK = Number.isFinite(spec.woodK) && spec.woodK > 0 ? spec.woodK : 1;
  try {
    return grownTemplate(spec, seed, lod, options);
  } finally {
    [barkRun, woodK] = prior;
  }
}

/** Continue bare terminal branches with tapering winter shoots. Each fork
 * costs 18 faces from the missing summer leaf cards (four faces per clump).
 * The elm's separate winter skeleton and the two coarse levels retain their
 * own silhouette budgets. */
function terminalForks(wood, sk, arch, seed, barkTile, tint, flexOf) {
  // A thick leader ending in a square cut reads as a pollard. Taper those
  // tips first, then sample the finer wood evenly round the whole crown.
  const ends = sk.branches.filter(b => b.order < 3 && b.pts.at(-1)[1] > sk.baseY &&
    (b.order > 0 || b.pts.at(-1)[1] > sk.centreY));
  const tips = sk.branches.filter(b => b.order === 3);
  if (!tips.length) return;
  const rnd = mulberry32(seed ^ 0x26db);
  const n = Math.min(ends.length + tips.length, 128, Math.floor(sk.clumps.length * 3 / 18));
  const willow = arch.leaf === 'willow';
  const oak = arch.leaf.startsWith('oak');
  const shoot = (from, to, r) => tube(wood,
    { pts: [from, to], rad: [r, 0], pointTip: true }, 3, barkTile, tint, flexOf);
  for (let i = 0; i < n; i++) {
    const b = i < ends.length ? ends[i]
      : tips[Math.floor((i-ends.length+rnd()) * tips.length / (n-ends.length))];
    const at = b.pts.at(-1);
    const dir = norm(sub(at, b.pts.at(-2)));
    const axis = deflect(norm(add(dir, [0, willow ? -.54 : .46, 0])), .16, 2*Math.PI*rnd());
    const length = Math.min(sk.H*.065, 1.05) * (.63 + .37*rnd()) * (b.order < 2 ? 1.35 : 1);
    const fork = add(at, mul(axis, length*.44));
    const az = rnd() * 2 * Math.PI;
    const radius = Math.max(.008, Math.min(.026, b.rad.at(-1)));
    for (const hand of [-1,1]) {
      const angle = (oak ? .65 : willow ? .28 : .48) * (.7 + .55*rnd());
      const d = deflect(axis, angle, az + (hand > 0 ? Math.PI*.88 : 0));
      const run = length * (.54 + .19*rnd());
      const end = add(fork, mul(d, run));
      // Sweep the dominant twig right through its fork. Stagger the
      // two smaller laterals along the run, within the same 18 faces.
      if (hand < 0) tube(wood,{pts:[at,fork,end],rad:[radius,radius*.68,0],pointTip:true},
        3,barkTile,tint,flexOf);
      else shoot(fork,end,radius*.63);
      const bud = add(fork, mul(d, run*(hand < 0 ? .56 : .31)));
      const lateral = deflect(d, .57, az + hand*1.35);
      shoot(bud, add(bud, mul(lateral, run*.61)), radius*.38);
    }
  }
}

// The stand turns the crown's heavy side toward its gap (crown-exposure.js).
// Grow a lighter, shorter shaded flank and carry more of the old lateral
// wood into that opening. Apply the same field to every junction and bud,
// only once, before any seasonal pruning or level of detail is chosen.
// Girth is a maturity proxy, not a date assigned to a historical planting.
function releaseCrown(sk, arch, seed, joints) {
  const { H, R, off, dbh, baseY } = sk;
  const reach = Math.hypot(off[0], off[2]);
  if (!reach || H <= 4 || !R || arch.core || arch.headK) return;
  const x = off[0] / reach, z = off[2] / reach;
  const rnd = mulberry32(seed ^ 0x71932);
  const maturity = clamp01((dbh - .11) / .47);
  // A cottonwood carries a leader further skyward. Spreading oaks and
  // willows put more growth into the horizontal arms, elms into the fan.
  const lateral = { poplar: .085, maple: .14, elm: .13, willow: .21,
    oak_round: .20, oak_pointed: .16, compound: .12 }[arch.leaf] ?? .11;
  const gain = lateral * (.43 + .57*maturity) * (.73 + .5*rnd());
  const skew = (rnd() - .5) * gain;
  const fork = Math.max(1.6, baseY * .66);
  const lift = gain * R * (arch.leaf === 'elm' ? .85 : .58) / (H - fork);
  function grow([px, py, pz]) {
    const axial = px*x + pz*z, across = pz*x - px*z;
    const push = gain * (.65*Math.abs(axial) - .34*axial)
      + Math.max(0, py - fork)*lift + across*skew;
    return [px + x*push, py, pz + z*push];
  }
  const anchor = p => {
    const joint = joints?.get(p);
    return joint ? attachment(null,joint.parent,joint.k,joint.f) : grow(p);
  };
  // T-4341. Each fork inherits the height of its socket. Then its own
  // weight and reach carry it higher or lower than the neighbouring arm.
  // Use a separate seed so moving the wood never changes the bud ranks.
  const elevations = mulberry32(seed ^ 0x434167);
  const slope = sk.elm ? .38 : arch.leaf==='elm' ? .32 : .21;
  const crownFloor = Math.max(1.8,baseY*.56);
  // Skeletons are in parent-first order, so every socket already knows
  // the new position of the two nodes it sits between.
  for (const b of sk.branches) {
    const root = anchor(b.pts[0]);
    const inherited = root[1] - b.pts[0][1];
    const limb = sk.elm && b.order===1 && b.socket;
    const lateral = b.order>=2 && joints?.has(b.pts[0]);
    let pitch = 0, arching = 0;
    if (limb || lateral) {
      const tip = b.pts.at(-1);
      const run = Math.hypot(tip[0]-b.pts[0][0], tip[2]-b.pts[0][2]);
      const reach = Math.min(R*.69,run);
      const swing = .41+.59*elevations();
      pitch = reach * (limb ? .23 : slope) * swing * (elevations()<.5 ? -1 : 1);
      // Retain the willow’s droop and the poplar’s upright habit.
      // A steep shoot can still bend without reversing its direction.
      const rise = tip[1] - b.pts[0][1];
      if (!sk.elm && pitch*rise<0 && Math.abs(rise)>.2) {
        pitch = Math.sign(pitch)*Math.min(Math.abs(pitch),.35*Math.abs(rise));
      }
      arching = reach * (.035 + .085*elevations());
    }
    b.pts = b.pts.map((p,i) => {
      if (!i) return root;
      const q = grow(p);
      const t = i/(b.pts.length-1);
      const dy = inherited + t*pitch + 4*t*(1-t)*arching;
      // Ease into the crown envelope instead of shearing its top flat.
      const room = Math.max(0,dy>0 ? H-p[1] : p[1]-crownFloor);
      if (room>0) q[1] += dy*room/(room+Math.abs(dy));
      return q;
    });
    // Round abrupt changes of direction within the existing nodes.
    // The neighbouring lengths weight the local tangent, keeping short
    // internodes short. Children and buds are seated AFTER this pass.
    if (b.order && b.order<=2 && joints && b.pts.length>2) {
      const pull = .52 - .23*arch.twist;
      const last = b.pts.length-1;
      b.pts = b.pts.map((p,i,pts)=>{
        if (!i || i===last) return p;
        const a=pts[i-1], c=pts[i+1];
        const left=len(sub(p,a)), right=len(sub(p,c));
        const chord=add(a,mul(sub(c,a),left/Math.max(1e-6,left+right)));
        return add(p,mul(sub(chord,p),pull));
      });
    }
    // A few shaded terminal twigs die back on older trees. Use their
    // actual sockets to lose just the distal buds, consistently all year.
    if (joints && b.order===3 && maturity>.32 && arch.leaf!=='needle' && arch.leaf!=='scale') {
      const tip = b.pts.at(-1);
      const shade = clamp01(.5 - (tip[0]*x + tip[2]*z)/(2*R));
      if (rnd() < .095*maturity*shade) b.dieback = true;
    }
  }
  for (const c of sk.clumps) {
    const joint = joints?.get(c.at);
    if (joint?.parent.dieback && joint.k+joint.f > (joint.parent.pts.length-1)*.48) c.spent = true;
    const exposure = Math.max(-1, Math.min(1, (c.at[0]*x + c.at[2]*z) / R));
    c.r *= 1 + gain * exposure * .63;
    c.at = anchor(c.at);
    if (joint) {
      const pts = joint.parent.pts;
      c.dir = norm(sub(pts[joint.k+1],pts[joint.k]));
    }
    if (c.seat) {
      const seat = anchor(c.seat);
      c.at[1] += seat[1]-c.seat[1];
      c.seat = seat;
    }
  }
  // Keep the crown's shading and winter fringe centred over the new fan.
  const centre = grow([off[0], sk.centreY, off[2]]);
  off[0] = centre[0];
  off[2] = centre[2];
}

// A short branch socket. The base disappears into the bole. A rolled rim
// turns inward to a dark recess, or a level cut on maintained street trees.
// Five sides, 25 faces including the recess, only on the closest full tier.
function branchSocket(buf, b, seed, pruned, tile, tint, flexOf) {
  const rnd = mulberry32(seed ^ 0x813);
  const y = Math.min(2.1 + rnd()*1.15, b.pts.at(-1)[1] - .32);
  if (y < 1.75) return;
  const k = b.pts.findIndex(p => p[1] >= y);
  if (k < 1) return;
  const f = (y - b.pts[k-1][1]) / (b.pts[k][1] - b.pts[k-1][1]);
  const r = lerp(b.rad[k-1], b.rad[k], f)*woodK;
  if (r < .08) return;
  const p = onStemAt(b, y);
  const a = rnd() * Math.PI * 2;
  const axis = norm([Math.cos(a), .14 + .28*rnd(), Math.sin(a)]);
  const u = norm(cross(axis, [0,1,0])), v = cross(axis, u);
  const hollow = !pruned && r > .16 && rnd() < .64;
  // The collar rolls over the cut unevenly as the tree thickens.
  // An old cut has a taller rim and a smaller patch of exposed wood.
  const heal = pruned ? clamp01((r-.055)*2.4 + rnd()*.50) : 0;
  const length = pruned ? 1.45-.26*heal : hollow ? 1.39 : 1.51 + rnd()*.32;
  const base = buf.count;
  const burr = Array.from({ length: 5 }, () => pruned ? 0 : (rnd() - .5)*(hollow ? .16 : .52));
  const width = (hollow ? .41 : .36)*(.85+.29*rnd());
  const oval = .08+.20*rnd();
  for (let ring = 0; ring < 3; ++ring) {
    for (let side = 0; side <= 5; ++side) {
      const i = side % 5, az = i * Math.PI * .4;
      const spoke = add(mul(u, Math.cos(az)), mul(v, Math.sin(az)));
      const radius = width * [1.41, .79, .57-.32*heal][ring];
      const lip = ring===1 ? heal*(.05+.035*Math.sin(az)) : 0;
      const depth = ring === 0 ? .61 : length + burr[i] + lip - (ring === 2 && hollow ? .07 : 0);
      const form = add(spoke,mul(v,oval*Math.sin(az)));
      const at = add(p, add(mul(axis, depth*r), mul(form, radius*r)));
      const normal = norm(add(mul(spoke, [1, .71, hollow ? -.76 : 0][ring]), mul(axis, [.35, .82, 1][ring])));
      const colour = mul(tint, [.78, 1.13, hollow ? .48 : 2.1-.93*heal][ring]);
      const uv = atlasUV(BARK_GRID, tile, .35+.3*side/5, [.08, .29, .32][ring]);
      buf.vert(at, normal, colour, uv, flexOf(at));
    }
  }
  const bottom = add(p, mul(axis, r*(hollow ? 1.12 : length - .025)));
  const cap = buf.vert(bottom, axis, mul(tint, hollow ? .045 : 1.4), atlasUV(BARK_GRID, tile, .5, .36), flexOf(bottom));
  for (let i = 0; i < 5; ++i) {
    const a = base+i, next = a+1;
    for (const j of [0, 6]) {
      buf.tri(a+j, next+j, a+j+6);
      buf.tri(next+j, next+j+6, a+j+6);
    }
    buf.tri(a+12, next+12, cap);
  }
}

// T-4366. Estimate sky obstruction once on the summer skeleton. Each column
// stores its highest shoot, including shoots still in bud. Using the surviving
// leaves here would reshuffle bud order as the viewer scrubs the calendar.
// All levels sample this same field, including a far group's centre.
const crownFields = new WeakMap();
function crownField(sk) {
  if (crownFields.has(sk)) return crownFields.get(sk);
  const {off, baseY, R, crownH} = sk;
  const unit = 1 / Math.max(.5, R);
  const top = new Float32Array(81).fill(baseY);
  const cell = x => Math.min(8, Math.max(0, Math.floor(4.5 + 4*x*unit)));
  const index = p => cell(p[0]-off[0]) + 9*cell(p[2]-off[2]);
  for (const c of sk.clumps) {
    const k = index(c.at);
    top[k] = Math.max(top[k], c.at[1]);
  }
  const bias = .38*unit / Math.max(.01, Math.hypot(off[0],off[2]));
  const exposure = at => {
    const depth = clamp01((top[index(at)]-at[1]) / (.42*crownH));
    const flank = (at[0]-off[0])*off[0] + (at[2]-off[2])*off[2];
    return clamp01(.36 + .42*(at[1]-baseY)/crownH + bias*flank - .48*depth);
  };
  crownFields.set(sk,exposure);
  return exposure;
}

// T-4391. Keep a group on each exposed leader before filling the gaps
// between boughs. Give each willow stem its own nearest spray so the
// more upright neighbours do not all claim the centre of the tree.
function crownLeaders(groups, drawnWood, radius) {
  for (const b of drawnWood) {
    if (b.leader || !b.pointTip) continue;
    const tip = b.pts.at(-1);
    let match, closest = radius*.85;
    for (const group of groups) {
      if (group.tip) continue;
      const d = len(sub(tip,group.at));
      if (d<closest) { closest=d; match=group; }
    }
    if (match) match.tip = tip;
  }
}

const rootDetail = new URLSearchParams(globalThis.location?.search ?? '').get('rootDetail') === '1';

function grownTemplate(spec, seed, lod = 'near', { conf = 0.5, skeleton = null, leafCover = 1, leafScale = 1,
  coarse = false, fullSprays = false, rootLimit = 0, season = null, roundedRoots = globalThis.__chicago4d?.streetRealism?.rootDetail ?? rootDetail } = {}) {
  if (spec.form === 'vine_drape') return buildVineTemplate(spec, seed, lod, { conf, leafCover, leafScale, season });
  if (spec.form === 'vine_wall') return buildWallVineTemplate(spec, seed, lod, { conf, leafCover });
  const rnd = mulberry32(seed);
  const arch = archFor(spec);
  // T-2810: a dead tree is its species' skeleton, grown whole and then broken.
  const joints = !skeleton && !spec.dead && !spec.evergreen && !arch.core && spec.h[1]>4 ? new Map() : null;
  const sk = skeleton ?? (spec.dead
    ? deadSkeleton(growSkeleton(spec, arch, rnd), spec.dead, mulberry32(seed ^ 0x2810))
    : growSkeleton(spec, arch, rnd, joints));
  if (!skeleton && !spec.dead && !spec.evergreen) releaseCrown(sk, arch, seed, joints);
  // T-1934: a bare elm stands on its winter skeleton (winterElm), grown once per skeleton
  // and shared by its levels; every other crown, and every elm in leaf, on its own.
  const wintry = leafCover <= 0 && (sk.elm || arch.winter === 'fringe') && !spec.dead && sk.clumps.length > 0;
  const wsk = wintry ? (sk.winter ??= winterElm(sk, mulberry32(seed ^ 0x1934e))) : sk;
  let lrnd = mulberry32(seed ^ 0x9e3779b9);
  const wood = new Buf();
  const leaves = new Buf();
  leaves.elm = sk.elm || (spec.arch ?? spec.speciesId ?? '').startsWith('ulmus_');
  const broadleaf = sk.H>4 && !spec.dead && !arch.core && !spec.evergreen
    && arch.leaf!=='scale' && arch.leaf!=='needle';
  leaves.broad = broadleaf && (lod==='near' || lod==='mid') ? arch.leaf : null;
  const habitSides = arch.cane && lod === 'near' ? [3, 3, 3, 0]
    : arch.sides?.[lod] ?? SIDES[lod] ?? SIDES.near;
  // `spec.trunkSides` (street-trees-1871.js): a layer may draw its trees' bole (order 0) with more
  // sides than the habit's at a level; every tree that names none is built as before.
  const trunkSides = spec.trunkSides?.[lod];
  const sides = trunkSides > habitSides[0] ? [trunkSides, ...habitSides.slice(1)] : habitSides;
  const barkTile = BARK_TILES[arch.bark] ?? 0;
  const barkTint = barkLinear(spec.bark ?? 0x5a5246, arch.bark);
  const barkUpper = spec.barkUpper != null ? barkLinear(spec.barkUpper, arch.bark) : barkTint;
  // Dead wood does not sway in the wind as a leafy crown does, and a log on the
  // ground does not move at all (T-2810).
  const stiff = spec.dead === 'log' ? 0 : spec.dead ? 0.35 : 1;
  const flexOf = (p) => clamp01((p[1] / Math.max(1, sk.H)) * 0.55 + Math.hypot(p[0], p[2]) / Math.max(1, sk.R) * 0.25) * 0.6 * stiff;
  if (fullSprays && !coarse && lod === 'near') leaves.sprays = { wood, barkTile, tint: barkUpper, flexOf,
    blade: {rosa_garden:1,hydrangea_arborescens:2,pelargonium_bed:3}[spec.arch ?? spec.speciesId]
      ?? {ulmus:4,populus:5,quercus:6,salix:7,acer:8}[(spec.arch ?? spec.speciesId ?? '').split('_')[0]] };
  const closeWood = rootLimit > 0 && !!leaves.sprays;
  const rounded = roundedRoots && closeWood && spec.arch === 'ulmus_americana_vase';
  const rooted = lod === 'near' && !coarse && sk.H > 3 && !arch.core && !spec.dead;
  // Coppiced trees share a root stock. Grow it on the stoutest stem only.
  let stem = null;
  if (rooted && closeWood) {
    for (const b of wsk.branches) {
      if (b.order === 0 && b.pts[0][1] === 0 && (!stem || stem.rad[0] < b.rad[0])) stem = b;
    }
  }
  // Coarser levels walk every second (mid) or fourth (far) node of a limb:
  // the same limb, in fewer, longer segments.
  const stride = lod === 'near' ? 1 : lod === 'mid' ? 2 : lod === 'far' ? 4 : 8;
  let minRad = spec.minRad?.[lod] ?? (coarse ? arch.minRadCoarse?.[lod] : null) ?? arch.minRad?.[lod]
    ?? (lod === 'near' ? 0 : lod === 'mid' ? 0.03 : 0.07);
  // T-3429: a bare elm at the mid ring draws its winter wood whole, as tubes.
  const bareMid = wintry && lod === 'mid';
  if (bareMid) minRad = Math.min(minRad, ELM_BARE_MID.minRad);
  if (wintry && lod === 'far') minRad = Math.min(minRad, ELM_BARE_FAR.minRad);
  // A shrub's stems are all thinner than that, which would leave its coarse
  // levels with no wood at all: a batch geometry of zero vertices, which the
  // drawn-timber census cannot read back. Its stoutest stem stays.
  let keep = null;
  if (minRad > 0 && !wsk.branches.some((b) => sides[Math.min(3, b.order)] && b.rad[0] >= minRad)) {
    for (const b of wsk.branches) if (b.order === 0 && (!keep || b.rad[0] > keep.rad[0])) keep = b;
  }
  // The triangles the main pass spends on a skeleton's wood (the winter elm's fringe is
  // drawn apart, within its budget, below).
  const woodTris = (branches) => branches.reduce((n, b) => {
    const s = sides[Math.min(3, b.order)];
    if (!s || b.fringe || (b.rad[0] < minRad && b !== keep)) return n;
    return n + (b.pts.length - 1) * s * 2;
  }, 0);
  // T-3429: the wood as drawn (decimated), which a bare far elm's branches are seated on.
  const drawnWood = [];
  // After skipping nodes, the point of a fork lies on the chord we
  // actually draw, including on the opposite side of a winter street.
  const chords = (sk.elm && stride>1) || bareMid ? new Map() : null;
  function socket(b) {
    const link = b.socket, parent = chords?.get(link?.parent);
    if (!parent) return b.pts[0];
    const {pts,step} = parent;
    const i = Math.floor(link.k/step);
    const span = Math.min(step,link.parent.pts.length-1-i*step);
    return attachment(null,{pts},i,(link.k+link.f-i*step)/span);
  }
  // Distant wood sometimes stopped at the top of the bole. Keep
  // the leader and low shoulder even on a slender tree, paying for
  // their tapered tips out of the same triangle allocation.
  let forkAllowance = 0, livePairs = Infinity;
  let coarseBuds, coarseLimit = Infinity;
  const coarseElm = sk.elm && !spec.dead && (lod==='far' || lod==='distant') && !wintry;
  const bole = sk.branches[0];
  let extraWoodTris = 0;
  let forks = 0;
  let joined = null;
  for (const b of wsk.branches) {
    if (b === joined) continue;
    const s = sides[Math.min(3, b.order)];
    if (!s || b.fringe) continue;
    if (coarseElm && b.order===1) {
      // Measure against the old straight, open-ended tubes. Reinvest
      // the last ring in a bend on each main arm and in thinner forks.
      const main = b===bole.leader || b.socket?.parent===bole;
      if (b.rad[0]>=minRad) extraWoodTris -= 2*s*Math.ceil((b.pts.length-1)/(stride*2));
      if (!main && b.rad[0]<minRad) {
        if (chords.has(b.socket?.parent)) forks++;
        continue;
      }
      const segments = main && lod==='far' ? 2 : 1;
      const step = Math.ceil((b.pts.length-1)/segments);
      const arm = decimate(b,step);
      arm.pts[0] = socket(b);
      arm.rad[arm.rad.length-1] = 0;
      arm.pointTip = true;
      chords.set(b,{pts:arm.pts,step});
      tube(wood,arm,s,barkTile,barkUpper,flexOf);
      drawnWood.push(arm);
      extraWoodTris += s*(2*arm.pts.length-3);
      continue;
    }
    // Thin wood a far tree cannot resolve is not drawn at all.
    if (b.rad[0] < minRad && b !== keep) {
      // Spend part of the mid foliage budget on the actual secondary
      // branches. Keep the arc through the middle of each long shoot.
      if (sk.elm && !wintry && lod==='mid' && b.order===2
          && chords.has(b.socket?.parent)) {
        const i = b.pts.length>>1;
        const arc = {pts:[socket(b),b.pts[i],b.pts.at(-1)],rad:[Math.max(.032,b.rad[0]),Math.max(.024,b.rad[i]),.016]};
        tube(wood,arc,3,barkTile,barkUpper,flexOf);
        drawnWood.push(arc);
      }
      continue;
    }
    // A far tree's limbs are a few strokes against the sky: twice the trunk's stride.
    // (T-3429: a bare elm's far limbs keep the far stride, so its branches seat on them.)
    const k = (lod === 'far' || lod === 'distant') && b.order > 0 && !(wintry && lod === 'far') ? stride * 2 : stride;
    // The coarser shrub stands on the same single supporting cane
    // as before. Its tip stays in the crown, never partway up a pole.
    let drawnB = arch.cane && k>1 ? decimate(b, 7) : k > 1 ? decimate(b, k) : b;
    if (chords && (b.order<=1 || bareMid)) chords.set(b,{pts:drawnB.pts,step:k});
    if (chords && b.socket) drawnB.pts[0] = socket(b);
    // Carry the same bark rings through the fork. The leader starts
    // inside the bole for coarse views. At arm's length that overlap
    // left two open rims on opposite sides of a leaning stem.
    if (rooted && sk.elm && b.leader && k === 1) {
      joined = b.leader;
      // Keep the elm's seven-sided leading limb. Blend the ten-sided
      // trunk straight into its collar, sharing the last ring all round.
      const limb = branchCollar(joined, rounded);
      const rad = [...b.rad, ...limb.rad.slice(1)];
      rad[b.pts.length-1] *= 1.08;
      drawnB = { order: 0, forkRing: b.pts.length-1, limbSides: sides[1],
        pts: [...b.pts, ...limb.pts.slice(1)], rad };
    } else if (rooted && wsk === sk && b.leader && k === 1) {
      joined = b.leader;
      const top = b.pts.at(-1), run = sub(joined.pts[1], top);
      const transition = add(top, mul(run, .35));
      drawnB = { order: 0, pts: [...b.pts, transition, ...joined.pts.slice(1)],
        rad: [...b.rad, joined.rad[0]*1.06, ...joined.rad.slice(1)] };
    }
    const ground = spec.sinkM ?? .2;
    const flare = b === stem && b.pts.length > 2 && b.pts[1][1] > ground + .12
      ? { radius: .5 * sk.dbh * woodK, limit: rootLimit, ground, seed, rounded } : null;
    // As in the mid crown, keep a faintly legible stroke where the
    // thinnest bare twig would otherwise break up into isolated pixels.
    const limb = rooted && b.order === 1 ? branchCollar(drawnB, rounded)
      : rooted && !wintry && leafCover <= 0 && b.order > 1
      ? { ...drawnB, rad: drawnB.rad.map(r => Math.max(.008,r)) } : drawnB;
    // Taper each terminal branch under the canopy. These levels
    // decimate into private arrays, leaving the summer skeleton intact.
    // Each discarded end ring pays for a three-sided supporting fork.
    if (broadleaf && !sk.elm && leafCover>0 && (lod==='distant'||lod==='far')
        && !b.leader && !limb.pointTip && s>=3) {
      limb.rad[limb.rad.length-1] = 0;
      limb.pointTip = true;
      forkAllowance += 3;
    }
    const elmPhase = b.order === 0 && spec.arch === 'ulmus_americana_vase' && !spec.dead
      && (lod === 'near' || lod === 'mid') ? 2*Math.PI*mulberry32(seed ^ 0x4794)() : null;
    tube(wood, limb, s, barkTile, b.order === 0 ? barkTint : barkUpper, flexOf, closeWood, flare, elmPhase);
    if (b === stem && sk.H > 8 && sk.dbh > .24 && seed%3 !== 0 && b.pts.length > 2) {
      const pruned = spec.arch === 'ulmus_americana_vase' || spec.form?.startsWith('parkway_');
      branchSocket(wood, b, seed, pruned, barkTile, barkTint, flexOf);
    }
    drawnWood.push(drawnB);
  }
  // Reserve the same small-fork allowance. Aim it at the most
  // isolated groups after the summer crown has been fitted.
  const forkBudget = 3*Math.min(forks,lod==='far' ? 3 : 1);
  extraWoodTris += forkBudget;

  const dark = linearRGB(spec.dark ?? 0x3d5a2c);
  const light = linearRGB(spec.light ?? 0x86a252);
  const [sunTile, clumpTile] = LEAF_TILES[arch.leaf] ?? LEAF_TILES.elm;
  const mottle = spec.mottle && Number.isFinite(spec.mottle.k) && spec.mottle.k > 0
    ? { dark: linearRGB(spec.mottle.dark), light: linearRGB(spec.mottle.light), k: Math.min(1, spec.mottle.k) } : null;
  const centre = [sk.off[0], sk.centreY, sk.off[2]];
  const exposure = broadleaf ? crownField(sk) : null;
  const phase = broadleaf ? datedLeafColour(season?.name, season?.date) : null;
  const summer = phase?.turn && spec.summerPalette;
  const greenDark = summer && linearRGB(summer.dark);
  const greenLight = summer && linearRGB(summer.light);
  const shade = (at) => {
    const rel = sub(at, centre);
    const outward = norm(add(norm([rel[0], rel[1] * 0.6, rel[2]]), [0, 0.35, 0]));
    // Light across the crown: the cap and the sun side bright, the inside dark.
    const shell = clamp01(Math.hypot(rel[0], rel[2]) / Math.max(0.5, sk.envR(at)));
    const up = clamp01((at[1] - sk.baseY) / sk.crownH);
    const sky = exposure ? exposure(at) : .5;
    const lit = clamp01(0.20 + 0.45 * shell + 0.40 * up + (sky-.5)*.30);
    const tint = 0.86 + lrnd() * 0.26;
    // T-4179: a mottled crown (`spec.mottle`): each mass leans its own way toward a second
    // palette, so one spray drawn on many cards is not one colour repeated across the crown.
    const m = mottle ? mottle.k * lrnd() ** 1.5 : 0;
    const d0 = m ? dark.map((v, j) => lerp(v, mottle.dark[j], m)) : dark;
    const l0 = m ? light.map((v, j) => lerp(v, mottle.light[j], m)) : light;
    const colour = d0.map((v, j) => lerp(v, l0[j], 0.25 + lit * 0.70) * lerp(0.72, 1, lit) * tint * LEAF_GAIN);
    if (exposure) {
      // A shaded pocket receives cooler light. The thinning canopy lets
      // that fill back in. Keep the open side's transmitted light warm.
      const pocket = (1-sky)*leafCover;
      colour[0] *= 1-.24*pocket;
      colour[1] *= 1-.13*pocket;
      if (phase?.turn) {
        // The street and yard trees already carry a dated palette. Recover
        // some of their own summer green under late-turning boughs.
        const delay = clamp01((.66-sky)*1.7) * (1-phase.turn**5);
        if (summer) for (let j=0;j<3;j++) {
          const green = lerp(greenDark[j],greenLight[j],.25+.7*lit)*tint*LEAF_GAIN;
          colour[j] = lerp(colour[j],green*lerp(.65,1,lit),delay);
        }
        const bronze = phase.turn*clamp01((sky-.52)*2);
        colour[0] *= 1+.35*bronze;
        colour[1] *= 1-.25*bronze;
        colour[2] *= 1-.30*bronze;
      }
    }
    return { outward, colour, flex: 0.45 + 0.4 * up };
  };
  // A season's crown (the 1904 Season setting): `leafCover` is the share of the
  // summer clumps in leaf and `leafScale` their size; 0 is a bare winter tree.
  // A bud's rank and spray orientation belong to that bud. Changing the date
  // must not consume another random prefix and reshuffle every surviving leaf.
  const buds = mulberry32(seed ^ 0x3834b);
  const leafSeeds = new Map();
  const clumps = sk.clumps.filter((c, i) => {
    leafSeeds.set(c, (seed ^ Math.imul(i + 1, 0x45d9f3b)) >>> 0);
    // The exposed side opens and sheds first. Modulate a fixed bud rank,
    // never the random stream. Both endpoints remain exactly 0 and 1.
    let rank = buds();
    if (phase && (season.name === 'spring' || season.name === 'fall')) {
      rank += (season.name === 'fall' ? 1 : -1) * (exposure(c.seat ?? c.at)-.5)*1.72*rank*(1-rank);
    }
    return rank < leafCover && !c.spent;
  });
  const elmShare = !sk.elm ? {near:1,mid:.50} : coarse ? ELM_SHARE_COARSE : ELM_SHARE;
  const keepMid = c => (leafSeeds.get(c) & (leaves.broad ? 3 : 1)) !== 1;
  // Reconnect exposed buds on the actual mid-distance scaffold. Use
  // the summer sockets through leaf fall so wind cannot open a gap.
  if (leaves.broad && !leaves.elm && lod==='mid' && leafCover>0) {
    const nearest = woodIndex(drawnWood,Math.max(1,sk.R*.4));
    const gaps = [];
    for (const c of sk.clumps) {
      if (c.spent || !keepMid(c)) continue;
      const foot = nearest(c.at);
      if (!foot || foot.gap<.35*c.r) continue;
      // Spend the small twig allowance where the gap exceeds the
      // painted foliage, especially on a narrow terminal shoot.
      const gap = foot.gap - c.r*((leafSeeds.get(c) & 12) ? .64 : 0);
      gaps.push({c,foot,gap});
    }
    for (const {foot,c} of spreadSupports(gaps,Math.min(48,Math.ceil(sk.clumps.length/9)))) {
      const radius = Math.min(.039,.019+.009*foot.gap);
      tube(wood,{pts:[foot.at,c.at],rad:[radius,0],pointTip:true},3,barkTile,barkUpper,flexOf);
    }
  }
  // A dome bud sits on an upright twig omitted at mid distance. Keep a
  // tapered stem from the wood that actually survives decimation. Derive
  // these from the whole summer scaffold so they persist through leaf fall.
  if (sk.elm && lod==='mid' && !wintry && !spec.dead && leafCover>0) {
    const nearest = woodIndex(drawnWood,Math.max(1,sk.R*.4));
    // Taper a dome shoot down to one point. Its remaining three
    // triangles can carry the tip of an omitted arm. Keep the root
    // on its parent's drawn chord, including when both arms are thin.
    const dome=[], hanging=[];
    for (const c of sk.clumps) {
      if (c.spent || mulberry32(leafSeeds.get(c))()>elmShare.mid) continue;
      if (!c.shell) {
        if (c.hang) {
          const x=c.at[0]-sk.off[0], z=c.at[2]-sk.off[2];
          hanging.push({c,gap:Math.sqrt(x*x+z*z)+(sk.H-c.at[1])*.38});
        }
        continue;
      }
      const foot = nearest(c.at);
      if (!foot || foot.gap<.18) continue;
      const radius = Math.min(.058,.041+.009*foot.gap);
      tube(wood,{pts:[foot.at,c.at],rad:[radius,0],pointTip:true},3,barkTile,barkUpper,flexOf);
      dome.push(c);
    }
    let spare=dome.length;
    for (const arm of sk.branches) {
      if (!spare) break;
      if (arm.order!==1 || chords.has(arm) || !chords.has(arm.socket?.parent)) continue;
      const pts = [socket(arm),arm.pts.at(-1)];
      const radius = Math.max(.026,arm.rad[0]);
      tube(wood,{pts,rad:[radius,0],pointTip:true},3,barkTile,barkUpper,flexOf);
      chords.set(arm,{pts,step:arm.pts.length-1});
      spare--;
    }
    // Give up to half the remaining allowance to low, outlying
    // sprays. Each needs one twig to the bud and one into its leaves.
    const tips = new Set();
    for (const {c} of spreadSupports(hanging,Math.floor(spare/4))) {
      const foot=nearest(c.at);
      if (!foot || foot.gap<.36) continue;
      tube(wood,{pts:[foot.at,c.at],rad:[.046,0],pointTip:true},3,barkTile,barkUpper,flexOf);
      tips.add(c);
      spare-=2;
    }
    // Inside the highest sprays, continue the twig to the actual
    // centre vein of the twisted face. Match its interpolated sway.
    dome.sort((a,b)=>b.at[1]-a.at[1]);
    for (let i=0;i<spare;i++) tips.add(dome[i]);
    leaves.tips = tips;
    leaves.tip = (c,at,flex) => {
      tube(wood,{pts:[c.at,at],rad:[Math.min(.031,c.r*.039),0],pointTip:true},3,barkTile,barkUpper,
        p=>p===at ? flex : flexOf(c.at));
    };
  }
  if (!clumps.length) {
    if (rooted && !wintry && sk.clumps.length && sides[3] && !spec.evergreen) {
      terminalForks(wood, sk, arch, seed, barkTile, barkUpper, flexOf);
    }
    // bare: the wood alone, and at the coarse levels the twigs the leaf hid (T-1934)
    if (sk.clumps.length && !spec.dead && !arch.core && (BARE_TWIGS[lod] || (wintry && ELM_FRINGE[lod]))) {
      const brnd = mulberry32(seed ^ 0x1934);
      // T-1934 cut a winter elm's branches to their rising run (winterElm); T-3429 draws the
      // bare elm at mid and far as round wood seated on round wood, with no twig card.
      if (bareMid) {
        // T-3429: the fringe in round twig, in what the template's budget leaves after the
        // winter wood the main pass drew.
        const budget = Math.floor(sk.clumps.length * (coarse ? ELM_BARE_MID.perClumpCoarse : ELM_BARE_MID.perClump))
          - wood.idx.length / 3;
        drawFringeTubes(wood, wsk.fringe, budget, ELM_BARE_MID, barkTile, barkUpper, flexOf, brnd, socket);
      } else if (wintry && lod === 'far') {
        // T-3429: the branches seated on the limbs as drawn, stoutest first, no fringe.
        const budget = Math.max(ELM_BARE_FAR.min, Math.floor(sk.clumps.length * ELM_BARE_FAR.perClump)) - wood.idx.length / 3;
        seatedBranches(wood, wsk, drawnWood, budget, ELM_BARE_FAR, barkTile, barkUpper, flexOf);
      } else {
        let left = BARE_TWIGS[lod] ? bareTwigs(wood, wsk, wintry ? { ...BARE_TWIGS[lod], segs: 1 } : BARE_TWIGS[lod],
          (b) => sides[Math.min(3, b.order)] && (b.rad[0] >= minRad || b === keep), barkTile, barkUpper, flexOf, brnd) : 0;
        // The winter elm's fringe near, in the near leaf's own triangles (two sprays a clump)
        // and the wood the winter skeleton gave up (the hanging twigs, the branches' tails).
        if (wintry && ELM_FRINGE[lod]) {
          // (less the one empty leaf triangle a bare template still carries)
          if (lod === 'near') left = sk.clumps.length * 4 * elmShare.near + woodTris(sk.branches) - woodTris(wsk.branches) - 1;
          drawFringeTubes(wood, wsk.fringe, left, ELM_FRINGE[lod], barkTile, barkUpper, flexOf, brnd, socket);
        }
      }
    }
  } else if (coarseElm) {
    // Use the same ranked buds across the year. The other leaf clusters
    // determine each representative's shape even before their buds open.
    const far = lod==='far';
    // At the outermost level, up to 13 pairs of triangles replace
    // the old crossed masses. The wood takes its share first.
    const count = far ? sk.clumps.reduce((n,c)=>n+(mulberry32(leafSeeds.get(c))()<=elmShare.far),0)
      : Math.min(13,sk.clumps.length);
    const limit = Math.max(1,count-Math.ceil(Math.max(0,extraWoodTris)/2));
    const groups = crownGroups(sk.clumps,limit);
    for (const g of groups) g.reach = len(sub(centre,g.at));
    groups.sort((a,b)=>a.reach-b.reach);
    const open = new Set(clumps);
    coarseBuds = [];
    const size = sk.R*(far ? .55 : .63);
    for (const g of groups) {
      // Build the whole form before shedding any leaf groups, so that
      // losing one group never moves another.
      coarseBuds.push(g.row.reduce((n,c)=>n+open.has(c),0)/g.row.length);
      const bud = g.row[0];
      g.r = Math.min(size*1.18, size*.61 + g.span*.33);
      lrnd = mulberry32(leafSeeds.get(bud));
      const {outward,colour,flex} = shade(g.at);
      // Long pendant shoots lose their supporting twig at this distance.
      // Draw their leaf mass back along the arch toward the nearest group
      // inside it, using the summer centres even after some leaves fall.
      let support = centre;
      let gap = g.reach;
      for (const other of groups) {
        if (other===g) break;
        const d = len(sub(other.anchor,g.at));
        if (d<gap) { gap=d; support=other.anchor; }
      }
      const pull = gap > g.r*.53 ? Math.min(.53,1-g.r*.53/gap) : 0;
      g.anchor = add(g.at,mul(sub(support,g.at),pull));
      crownTuft(leaves,g.anchor,g,g.r*leafScale,clumpTile,colour,outward,flex,lrnd,false,
        gap>g.r*.33 ? support : null);
    }
  } else if (lod === 'far' || lod === 'distant') {
    // Count the leaf area by bearing and height. A broadleaf tree
    // spends this allowance on groups of neighbouring buds below.
    const bins = new Map();
    const open = broadleaf ? new Set(clumps) : null;
    if (broadleaf) {
      coarseBuds = [];
      if (leafCover<1 || leafScale<1) coarseLimit = 0;
    }
    for (const c of broadleaf ? sk.clumps : clumps) {
      if (c.spent) continue;
      const rel = sub(c.at, centre);
      // A crown a few metres high is held by fewer masses (`farBins`, the dune
      // conifers): at the far ring it is a handful of pixels either way.
      // `distant` (T-2808): half the bearings and one band fewer.
      const [fSec, fBand] = arch.farBins ?? [6, 3];
      const [nSec, nBand] = lod === 'distant' ? [Math.max(3, fSec >> 1), Math.max(1, fBand - 1)] : [fSec, fBand];
      const sector = Math.floor(((Math.atan2(rel[2], rel[0]) + Math.PI) / (2 * Math.PI)) * nSec) % nSec;
      const band = Math.min(nBand - 1, Math.floor(clamp01((c.at[1] - sk.baseY) / sk.crownH) * nBand));
      const key = band === nBand - 1 && Math.hypot(rel[0], rel[2]) < sk.R * 0.35 ? 'cap' : `${sector}:${band}`;
      const g = bins.get(key) ?? { at: [0, 0, 0], area: 0, n: 0, row: broadleaf ? [] : null };
      g.at = add(g.at, c.at);
      if (broadleaf) g.row.push(c);
      g.area += c.r * c.r * (broadleaf ? 1 : leafScale * leafScale);
      g.n++;
      bins.set(key, g);
    }
    const roomAt = at => Math.max(sk.R * 0.35, (sk.R * 1.1 - Math.hypot(at[0], at[2])) / 0.6);
    let pairs=0;
    for (const g of bins.values()) {
      const at = mul(g.at, 1 / g.n);
      // A card reaches about 0.6 of its size past its centre, so a big bin's
      // card is held inside the crown's own spread (1.1 R): a far tree is no
      // wider than its near self, and a bank tree hangs no further over the
      // water. What the cap takes off the one card, a second, crossed card
      // gives back.
      const want = Math.sqrt(g.area) * 1.45;
      const room = roomAt(at);
      // T-1934: a sheared plant's masses are its body's texture, not its outline: held to
      // its own clipped face, so no spray stands out of the shape the shears left.
      const size = arch.core ? Math.min(want, room, sk.R * 0.7) : Math.min(want, room);
      if (broadleaf) {
        // Keep the existing seasonal budget. Only the size and position
        // of open buds determine how many pairs this bin can afford.
        if (Number.isFinite(coarseLimit)) {
          let sum=[0,0,0], n=0, area=0;
          for (const c of g.row) if (open.has(c)) {
            sum=add(sum,c.at);
            area+=c.r*c.r*leafScale*leafScale;
            n++;
          }
          if (n) coarseLimit += roomAt(mul(sum,1/n)) < .7*1.45*Math.sqrt(area) ? 2 : 1;
        }
        pairs += size < want*.7 && g.n>1 ? 2 : 1;
        continue;
      }
      const { outward, colour, flex } = shade(at);
      // The remaining plants keep the outward-facing mass centred on
      // its bin. The cap faces up and clipped foliage stays in bounds.
      const d1 = norm(add(outward, [0, 0.35, 0]));
      card(leaves, sub(at, mul(d1, size * 0.35)), d1, size, clumpTile, colour, outward, flex, lrnd);
      if (size < want * 0.7 && !arch.core) card(leaves, sub(at, mul(d1, size * 0.35)), d1, size, clumpTile, colour, outward, flex, lrnd);
    }
    if (broadleaf) {
      // Use the bin count to fix the triangle budget. Grow the actual
      // groups around contiguous buds so the bends in one branch no
      // longer disappear into a level band across the tree.
      const summer = sk.clumps.filter(c=>!c.spent);
      const groups = crownGroups(summer,pairs);
      livePairs = Math.max(1,Math.round(pairs*clumps.length/summer.length));
      const willow = arch.leaf==='willow';
      const size = sk.R*(lod==='distant' ? .76 : .64);
      crownLeaders(groups,drawnWood,sk.R);
      for (const group of groups) {
        const anchor = group.tip ? add(group.at,mul(sub(group.tip,group.at),.54)) :
          add(group.at,mul(sub(centre,group.at),.07));
        // Lift the centre of the mass toward the sunlit terminals.
        anchor[1] += sk.crownH*(willow ? .057 : .08);
        let area=0, count=0;
        for (const c of group.row) {
          area+=c.r*c.r;
          if (open.has(c)) count++;
        }
        const extent = Math.min(1.8*Math.sqrt(area),size*1.33,size*.86+group.span*.34)*leafScale;
        if (!(extent>0)) continue;
        coarseBuds.push(count/group.row.length);
        lrnd = mulberry32(leafSeeds.get(group.row[0]));
        const {outward,colour,flex} = shade(anchor);
        const support = group.tip && !willow && lod==='distant' ? add(anchor,outward) : null;
        crownTuft(leaves,anchor,group,extent,clumpTile,colour,outward,flex,lrnd,willow,support);
        // Soften the extremes, retaining the willow's longer fall.
        const p=leaves.pos;
        const lo=Math.max(sk.baseY+sk.crownH*.15,anchor[1]-extent*(willow ? .79 : .41));
        const hi=Math.min(sk.H+sk.crownH*.045,anchor[1]+extent*.74);
        for (let i=p.length-11;i<p.length;i+=3) {
          if (p[i]<lo) p[i]=lerp(lo,p[i],.37);
          if (p[i]>hi) p[i]=lerp(hi,p[i],.56);
        }
      }
    }
  } else {
    // Near carries paired shoots. Mid keeps one larger spray on
    // selected buds, with the same orientation as the near growth.
    for (const c of clumps) {
      lrnd = mulberry32(leafSeeds.get(c));
      const scale = phase?.fresh
        ? leafScale*(1+.54*(exposure(c.seat ?? c.at)-.5)*(1-leafScale)) : leafScale;
      if (leaves.elm) {
        // Select buds independently of the stream that orients each
        // shoot. Reuse its near tilt and mask on the surviving half.
        const rank = lrnd();
        if (lod === 'mid' && rank > elmShare.mid) continue;
        const light = shade(c.at);
        if (sk.elm && !leaves.sprays) light.flex = flexOf(c.at);
        elmCards(leaves, c, lod, light, scale, sunTile, clumpTile, lrnd, elmShare[lod]);
        continue;
      }
      if (lod === 'mid' && !keepMid(c)) continue;
      const { outward, colour, flex } = shade(c.at);
      // T-1934: a sheared plant's sprays are smaller, so they stay on its clipped face
      // over its inner foliage and do not make it shaggy.
      const ks = arch.core ? 0.65 : 1;
      if (lod === 'mid') {
        // Open some of the larger masses into leafy terminal shoots.
        // Use the bud identity, so neither date nor pruning rerolls it.
        const jit = randUnit(lrnd);
        const facing = leaves.broad ? jit : norm(add(outward,mul(jit,.35)));
        const open = leaves.broad && (leafSeeds.get(c) & 12) === 0;
        // Cap the reach of a lone spray on a mature tree. Its
        // transparent stem otherwise spans an obvious strip of sky.
        const size = (open ? Math.min(1.7,1.85*c.r) : c.r*(leaves.broad ? 2.03 : 2.2)) * scale * ks;
        card(leaves, c.at, c.dir, size, open ? sunTile : clumpTile, colour, outward,
          leaves.broad ? flexOf(c.at) : flex, lrnd, facing);
      } else {
        // Look up under a mature oak. Its largest clusters become
        // separate sprays as they unfold. Use summer size to select
        // the mask so a bud keeps the same pattern through leaf-out.
        const openOak = leaves.sprays?.blade===6 && c.r>.9;
        let fork;
        for (let i = 0; i < 2; i++) {
          const jit = mul(randUnit(lrnd), leaves.sprays?.blade <= 3 ? 0 : c.r * 0.55 * ks);
          fork = card(leaves, add(c.at, jit), c.dir, c.r * 1.5 * scale * ks,
            i === 0 && !openOak ? clumpTile : sunTile, colour, outward, flex, lrnd, null, c.seat ?? c.at, fork);
        }
      }
    }
  }
  // Keep the coarse sprays inside the lateral spread of this date's
  // actual twigs, even when the sparse crown has only a few leaves.
  // Fit along both axes to retain the longer reach on the lit side.
  if (broadleaf && (lod==='far' || lod==='distant') && leaves.count>4) {
    const p = leaves.pos;
    for (const axis of [0,2]) {
      let lo=Infinity, hi=-Infinity, min=Infinity, max=-Infinity;
      for (const c of coarseBuds ? sk.clumps : clumps) {
        const reach = c.r*leafScale*(sk.elm ? 1.48 : .92);
        lo=Math.min(lo,c.at[axis]-reach);
        hi=Math.max(hi,c.at[axis]+reach);
      }
      for (let i=axis;i<p.length;i+=3) {
        let edge=p[i];
        if (!sk.elm) {
          // Only the inner part of each wing is painted. Fit to
          // the leaf margins, excluding the clear outer corners.
          const j = i - 3*(Math.floor(i/3)%4);
          const ridge=(p[j+3]+p[j+6])*.5;
          edge=lerp(ridge,edge,.56);
        }
        min=Math.min(min,edge);
        max=Math.max(max,edge);
      }
      const k=Math.max(.81,Math.min(1.26,(hi-lo)/Math.max(.01,max-min)));
      const shift=Math.max(-sk.R*.2,Math.min(sk.R*.2,(lo+hi-min-max)*.5));
      const at=(min+max)*.5;
      for (let i=axis;i<p.length;i+=3) p[i]=at+shift+(p[i]-at)*k;
    }
    if (!sk.elm) {
      // A wide fork can put its transparent outer tip well beyond
      // the bank. Shorten that wing toward the centre of the fold,
      // preserving both face angles and the position of the branch.
      const limit = 1.25*sk.R;
      for (let i=0;i<p.length;i+=12) {
        for (const j of [i,i+9]) {
          const reach=Math.hypot(p[j]-sk.off[0],p[j+2]-sk.off[2]);
          if (reach<=limit) continue;
          const mid=axis=>(p[i+3+axis]+p[i+6+axis])*.5;
          const base=Math.hypot(mid(0)-sk.off[0],mid(2)-sk.off[2]);
          // Keep at least the fraction the tuft shader can paint
          // even on a trailing shoot whose fold is itself outside.
          const k=Math.max(.65, (limit-base)/Math.max(.01,reach-base));
          for (let a=0;a<3;a++) p[j+a]=lerp(mid(a),p[j+a],k);
        }
      }
    }
  }
  const seats = coarseElm && coarseBuds && lod==='distant' ? seatElmArms(leaves,drawnWood,sk.R) : null;
  if (coarseBuds && (forkAllowance || leafCover<1 || leafScale<1) && leaves.count) {
    const budget = 2*Math.min(coarseLimit,coarseBuds.length);
    thinCrown(leaves,coarseBuds,Math.min(coarseLimit,livePairs),seats);
    if (!coarseElm) {
      // Save one triangle for wood per pair shed. The tapered
      // summer tips already pay for their own forks.
      const spare = (budget-leaves.idx.length/3)*.5;
      supportCrown(wood,leaves,drawnWood,forkAllowance+spare,sk.R,barkTile,barkUpper,flexOf);
    }
  }
  if (coarseElm && coarseBuds && leaves.count) {
    // In a thinning elm spend the missing leaf triangles on shoots
    // that reach the remaining leaves. This replaces the unrelated
    // spring fringe at far and keeps both levels inside summer cost.
    const spares = coarseBuds.length*2 - leaves.idx.length/3;
    supportCrown(wood,leaves,drawnWood,forkBudget+spares,sk.R,barkTile,barkUpper,flexOf,true,spares>0 || lod==='distant');
  }
  // A crown still leafing out (a spring date: few clumps in leaf, and small) has not hidden the
  // twigs the coarse levels leave out to the leaf, so its sprays stood off the drawn wood on
  // nothing (the 2026-12-05 playtest, flying over 1904 Prairie on 15 April: "bare sticks with
  // leaves floating loose"). The bare tree's twigs are drawn under them, the more the smaller
  // the leaf still is (an autumn crown's leaves are full-size, and it stays as it was).
  const sparse = clamp01((0.85 - leafScale) / 0.6);
  if (!coarseElm && clumps.length && sparse > 0 && BARE_TWIGS[lod] && !arch.core && !spec.dead && !wintry) {
    const spec0 = BARE_TWIGS[lod];
    bareTwigs(wood, sk, { ...spec0, budget: Math.floor(sk.clumps.length * spec0.perClump * sparse) },
      (b) => sides[Math.min(3, b.order)] && (b.rad[0] >= minRad || b === keep), barkTile, barkUpper, flexOf, mulberry32(seed ^ 0x1934));
  }
  const coreSprays = CORE_SPRAYS[lod];
  if (arch.core && clumps.length && coreSprays) {
    const cc = dark.map((v, j) => lerp(v, light[j], 0.5) * LEAF_GAIN * 0.82);
    const grid = lod === 'near'
      ? [coreSprays[0], Math.max(coreSprays[1], Math.min(12, Math.ceil(sk.crownH / (sk.R * 0.7))))]
      : coreSprays;
    clippedFoliage(leaves, sk, arch.core, cc, grid, seed, clumpTile, leafCover, leafScale);
  }
  // T-2784 — A PRAIRIE SHRUB IN FLOWER (`bloom`, its record's July
  // inflorescence: the rose's pink, New Jersey tea's and meadowsweet's white,
  // the leadplant's violet, the buttonbush's cream balls), hung on the outer
  // clumps of the upper crown at the two near levels, blossoms a few
  // centimetres across that the far levels could not resolve. The leaf atlas
  // is a pale green, so the colour is set against its cast (`BLOOM_CAST`) to
  // come out the record's and not a green-grey.
  // A native zone's inflorescence is its July record. The yard's separately
  // chosen spring/fall heads and hips have no such restriction (front-yards.js).
  // Pollinators can land on open flowers at these template-local points.
  const flowerTips = [];
  const bloom = inViewingSeason(spec.bloom, season) ? spec.bloom : null;
  if (bloom && Array.isArray(bloom.rgb) && (lod === 'near' || lod === 'mid') && clumps.length) {
    const brnd = mulberry32(seed ^ 0x2784b);
    const [br, bg, bb] = bloom.rgb;
    const bc = linearRGB((br << 16) | (bg << 8) | bb).map((v, j) => v * LEAF_GAIN * BLOOM_CAST[j]);
    const low = clamp01((bloom.height_frac ?? 0.8) - 0.35);
    const size = ((bloom.size_m?.[0] ?? 0.04) + (bloom.size_m?.[1] ?? 0.08)) * (lod === 'near' ? 1.3 : 2.2);
    let alt = 0;
    // T-3223: a garden flower with a shape of its own is a solid bloom, not a leaf spray
    // tinted: a geranium's umbel of florets on its stalk, a hydrangea's round white head,
    // a rose. They are drawn with the wood (no cut-out), off one flat texel of the pale
    // bark tile, so the vertex colour is the flower's.
    const shaped = BLOOM_SHAPES[bloom.shape];
    const share = shaped?.share ?? 0.55;
    for (const c of clumps) {
      if (c.at[1] < sk.H * low || brnd() > share) continue;
      if (lod === 'mid' && (alt++ & 1)) continue;
      const rel = sub(c.at, centre);
      const outward = norm(add(norm([rel[0], rel[1] * 0.6, rel[2]]), [0, 0.6, 0]));
      const at = add(c.at, mul(outward, c.r * 0.55));
      if (!shaped) {
        card(leaves, at, outward, size, sunTile, bc, outward, 0.5, brnd, outward);
        continue;
      }
      const r = (bloom.size_m[0] + (bloom.size_m[1] - bloom.size_m[0]) * brnd()) / 2;
      const fc = linearRGB((br << 16) | (bg << 8) | bb).map((v) => v * BLOOM_FLAT_GAIN * (0.85 + brnd() * 0.3));
      const top = add(at, [0, shaped.lift * r, 0]);
      if (shaped === BLOOM_SHAPES.head) top[1] += .44*r;
      // Spend the close head's sphere budget on folded petals. The small
      // autumn rose hips remain fruit. A separate seed keeps other heads
      // and the branch skeleton fixed when this plant changes detail.
      const hip = bloom.shape === 'cup' && bloom.size_m[1] <= .03;
      const stage = hip ? {open:1, spent:1} : flowerStage(bloom.shape, season?.date, mulberry32(leafSeeds.get(c) ^ 0x582a)());
      const cup = bloom.shape === 'cup';
      // Carry the heavy cup out over the cane as the petals unfurl.
      // Keep insect landing points and both detail levels on the same tip.
      const load = cup ? (hip ? .3 : stage.open*(1-.64*stage.spent)) : 0;
      top[1] -= load*r*.53;
      if (stage.open>.45 && stage.spent<.5 && flowerTips.length<6) flowerTips.push(top);
      if (lod === 'near' || cup) {
        const rank = bloom.shape === 'head' ? .18+.82*stage.open : stage.open;
        const petal = hip ? fc : fc.map((v,i)=>lerp(v,[.58,.34,.13][i],.69*stage.spent));
        const uv = atlasUV(BARK_GRID, BARK_TILES.smooth, .5, .5);
        // A single adjacent texel tags the transparent tissue for patchBark.
        const petalUV = [uv[0]+1/2048, uv[1]];
        const axis = norm(add(outward, [0, .4 + rank * .75 - stage.spent - load*.91, 0]));
        // Outer buds may sit beyond the woody axis. Trace their stalk
        // back to its actual seat and through the base of the calyx.
        const seat = c.seat ?? c.at;
        const stalkFlex = flexOf(seat);
        // The closed hip is about a quarter of blossom width. The
        // autumn recipe already measures fruit, not the original flower.
        const radius = hip ? r*3.8 : r;
        const neck = cup ? add(top,mul(axis,-.12*radius)) : null;
        const stem = neck ? {pts:[seat,neck,top],rad:[radius*.051,radius*.041,radius*.061]}
          : {pts:[seat,top],rad:[r*.047,r*.065]};
        tube(wood,stem,3,barkTile,cup ? barkUpper : mul(dark,4.5),p => p === seat ? stalkFlex : stalkFlex+.11);
        blossom(bloom.shape, top, axis, radius, rank,
          (p,n,k,pollen) => wood.vert(p,n,pollen === 'sepal' ? mul(dark,4) : pollen ? [1.92,.97,.08] : mul(petal,k),pollen ? uv : petalUV,stalkFlex+.11),
          (a,b,d) => wood.tri(a,b,d), true, stage.spent, lod === 'mid' && !hip);
        // Consume the same sequence as the coarse rosette.
        for (let f=0; f<shaped.florets; f++) randUnit(brnd);
        continue;
      }
      const segs = lod === 'near' ? shaped.segs : [4, 3];
      if (shaped.florets) {
        for (let f = 0; f < shaped.florets; f++) {
          const o = mul(randUnit(brnd), r * 0.55);
          blob(wood, add(top, [o[0], Math.abs(o[1]) * 0.5, o[2]]), r * 0.55, 0.9, fc, segs, 0.55);
        }
      } else blob(wood, top, r, shaped.squash, fc, segs, 0.55);
    }
  }
  // T-4613 — A CROWN SEEN FROM ABOVE (`spec.crownCap`, a share of the crown's radius; the fairs'
  // and the 1871 streets' planted trees name it, no other tree does). The walkthrough audit of
  // 2026-12-24, from 140 to 220 m: "young trees ... read as palms from above". A coarse crown is
  // a handful of masses hung where the limbs end, each turned to be seen from the walk; from
  // overhead they are edge on round an open middle, and the bole shows down the centre like a
  // palm's. Two level layers of the species' own leaf lie across the crown, the wider at half
  // its height and a smaller one near the top, each a shallow six-sided dome: twelve triangles
  // a tree, at the two coarse levels only, where the masses stand in for the leaves. From the
  // walk they are seen at a glancing angle among the masses; from the air they close the crown.
  if (spec.crownCap > 0 && broadleaf && (lod === 'far' || lod === 'distant') && !wintry && leafCover > 0 && leaves.count > 4) {
    crownCap(leaves, sk, centre, spec.crownCap * leafScale * Math.sqrt(Math.min(1, leafCover)), clumpTile, shade,
      mulberry32(seed ^ 0x4613));
  }
  // `spec.crownFill` closes a small crown from the side. A tree planted for the 1893 fair stands
  // five to nine metres high, so the sprays of the 20 m tree it is scaled from hang apart on bare
  // limbs where the plates show one round head of leaf. More sprays of the same leaf go round the
  // crown inside its own outline, the same ones near and far, so nothing changes as the eye comes up.
  if (spec.crownFill > 0 && broadleaf && !wintry && leafCover > 0 && leaves.count > 4) {
    crownFill(leaves, sk, centre, Math.round(spec.crownFill * (lod === 'distant' ? .3 : 1) * Math.min(1, leafCover)),
      leafScale * (lod === 'distant' ? 1.7 : 1), clumpTile, shade, mulberry32(seed ^ 0x4953));
  }
  // A bare template (a dead tree, a winter crown) still hands the leaf batch
  // one triangle, of no area, at its foot: a batch entry of no vertices is one
  // the drawn-timber census cannot read back (tools/drawn_timber_census.mjs).
  if (!leaves.count) {
    for (let i = 0; i < 3; i++) leaves.vert([0, 0.05, 0], [0, 1, 0], [0, 0, 0], [0.5, 0.5], 0);
    leaves.tri(0, 1, 2);
  }
  return {
    wood: wood.build(0, conf),
    leaves: leaves.build(1, conf),
    height: sk.H,
    crownR: sk.R,
    trunkR: sk.dbh / 2,
    rootFoot: wood.rootFoot,
    clumps: sk.clumps.length,
    flowerTips,
    skeleton: sk,
  };
}

/* -------------------------------------------------------------------------- */
/* dead wood and vines (T-2810)                                                */
/* -------------------------------------------------------------------------- */

/**
 * T-2810 — A DEAD TREE, STANDING (`snag`) OR DOWN (`log`), from its species'
 * own grown skeleton: the twigs gone, most of the small limbs gone, the big
 * limbs broken off short, and the stem snapped below its top. A log is the same
 * wreck laid along +X on the ground, its root end at the origin, with the limbs
 * that would have gone into the ground broken off by the fall. What a dead tree
 * of 1812 or 1835 looked like is no witness's; the breakage is this file's
 * (docs/LIBERTIES.md L-deadwood-vines-2810).
 *
 * The skeleton's `H` is the height the template is scaled by: the snapped
 * stem's top for a snag, and the length on the ground for a log.
 */
function deadSkeleton(sk, kind, rnd) {
  const fallen = kind === 'log';
  const cutY = sk.H * (fallen ? lerp(0.45, 0.70, rnd()) : lerp(0.55, 0.85, rnd()));
  // How much of a limb is left, by order: a snag keeps stubs of its scaffolds
  // and a few of their branches; a log keeps short stubs only.
  const keepOf = { 1: fallen ? [0.15, 0.40] : [0.30, 0.75], 2: [0.35, 0.70] };
  const branches = [];
  for (const b of sk.branches) {
    if (b.order >= 3) continue;
    if (b.order === 2 && (fallen || rnd() > 0.30)) continue;
    let n = b.pts.length;
    if (b.order > 0) {
      const [lo, hi] = keepOf[b.order];
      n = Math.max(2, Math.round(n * lerp(lo, hi, rnd())));
    }
    // Nothing stands above the break, and what reaches it ends AT it (T-3362: cut at
    // the last node under it, a stem lost up to a segment's length, two metres on a
    // cottonwood, and the limbs that left it there hung free).
    const over = b.pts.findIndex((p, i) => i < n && p[1] > cutY);
    if (over === 0) continue;
    const pts = b.pts.slice(0, over > 0 ? over : n);
    const rad = b.rad.slice(0, pts.length);
    if (over > 0) {
      const p0 = b.pts[over - 1]; const p1 = b.pts[over];
      const f = (cutY - p0[1]) / Math.max(1e-6, p1[1] - p0[1]);
      pts.push(add(p0, mul(sub(p1, p0), f)));
      rad.push(lerp(b.rad[over - 1], b.rad[over], f));
    }
    branches.push({ ...b, pts, rad });
  }
  // T-3362: a limb stands only on wood that is left. The breakage above shortens or drops
  // a scaffold and keeps branches it carried past the break: about four a snag, up to 8 m
  // out in the air (Kevin's 1835 shot by South Water Street). Kept order by order, so a
  // branch whose limb is gone goes with it.
  const kept = branches.filter((b) => b.order === 0);
  for (let order = 1; order <= 2; order++) {
    const on = woodIndex(kept.filter((b) => b.order < order), Math.max(1, sk.dbh * 4));
    const here = branches.filter((b) => b.order === order && (on(b.pts[0])?.gap ?? Infinity) <= 0.02);
    kept.push(...here);
  }
  branches.length = 0;
  branches.push(...kept);
  // `H` stays the living tree's height: the planter scales a stem by its height
  // over the template's, and a snag of a 20 m tree is that tree's girth, not a
  // 14 m tree's stretched to 20.
  if (!fallen) return { ...sk, branches, clumps: [] };
  // Down: the stem's axis (+Y) laid along +X, lifted so the trunk rests on the
  // ground, and every limb that would now be under it broken off in the fall.
  const lift = sk.dbh * 0.42;
  const down = [];
  for (const b of branches) {
    const pts = b.pts.map((p) => [p[1], lift - p[0], p[2]]);
    if (b.order > 0 && pts.some((p) => p[1] < -0.15)) continue;
    down.push({ ...b, pts });
  }
  return { ...sk, branches: down, clumps: [] };
}

/** Per level of detail: how many anchors to step over, and the card's size
 *  against the anchor spacing. Coarser levels carry the same curtain on fewer,
 *  larger cards, as a tree's levels do. */
const VINE_LOD = { near: [1, 1.5], mid: [2, 2.6], far: [4, 4.6], distant: [8, 8.6] };
/** T-3223: the wall ivy's leaf spacing at each level, metres. */
const VINE_SPACING = { near: 0.16, mid: 0.26, far: 0.5, distant: 1.0 };
/** T-1881: a `mantle_ring` strip's largest spray, as a fraction of the strip's width. */
const RING_LEAF_FRAC = 0.8;

/** A decoration with no seasonal restriction is already the caller's chosen
 * look. An undated/legacy build keeps the source season, as it always did. */
function inViewingSeason(decoration, season) {
  return !decoration?.season || !season?.name || decoration.season === season.name;
}

// Walk the same card recipe for a shed leaf without allocating its vertices.
// This consumes its original random draws, so opening a bud cannot rotate the
// leaves that were already there, and a full summer curtain is byte-identical.
const OMITTED_VINE_CARD = { count: 0, vert() {}, tri() {} };

/**
 * T-2810 — A VINE ON AN EDGE TREE, built in the tree's frame with its open
 * side to +X (trees.js turns +X toward the water or the shade).
 *
 * `habit` 'curtain' is the riverbank grape (z05: "heavy curtain vine on the
 * river-facing edge trees"): a sheet of leaf hung over the crown's edge from
 * near the top to a ragged hem, curving back into the crown at its sides.
 * 'trunk' is the Virginia creeper ("climbing the trunks on the shaded side"):
 * a narrow column on the bole. The anchors are laid out once from the seed, so
 * every level hangs the same curtain and only the grain changes.
 */
export function buildVineTemplate(spec, seed, lod = 'near', { conf = 0.5, leafCover = 1, leafScale = 1,
  season = null } = {}) {
  const rnd = mulberry32(seed);
  const lrnd = mulberry32(seed ^ 0x9e3779b9);
  const curtain = spec.habit !== 'trunk';
  const H = (spec.h[0] + spec.h[1]) / 2;
  const W = curtain ? H * (0.42 + rnd() * 0.20) : Math.max(1.0, H * 0.10);
  const s0 = curtain ? 0.75 : 0.45;
  const cols = Math.max(2, Math.round(W / s0));
  // The hem, a smooth random walk across the curtain: festoons and gaps, never
  // a ruled bottom edge.
  const hem = [];
  let hv = rnd();
  for (let c = 0; c <= cols; c++) { hv = clamp01(hv + (rnd() - 0.5) * 0.45); hem.push(hv); }
  const anchors = [];
  for (let c = 0; c <= cols; c++) {
    const u = (c / cols) * 2 - 1;
    const z = u * W * 0.5;
    const x = curtain ? -u * u * W * 0.32 : 0;
    const yTop = H * (curtain ? 1 - 0.20 * u * u : 0.62 + 0.10 * rnd());
    const yBot = curtain ? lerp(0.5, H * 0.50, hem[c]) : lerp(0.3, H * 0.20, hem[c]);
    const rows = Math.max(1, Math.round((yTop - yBot) / s0));
    for (let r = 0; r <= rows; r++) {
      const y = yTop - (r / rows) * (yTop - yBot);
      // Alternate rows sit half a column over, so the sheet has no vertical slots.
      const zr = z + (r % 2 ? s0 * 0.5 : 0) + (rnd() - 0.5) * s0 * 0.4;
      anchors.push({ c, r, at: [x + (rnd() - 0.5) * 0.35, y, zr], up: (y - yBot) / Math.max(0.5, yTop - yBot) });
    }
  }
  const [stride, k] = VINE_LOD[lod] ?? VINE_LOD.near;
  const leaves = new Buf();
  const wood = new Buf();
  const [sunTile, clumpTile] = LEAF_TILES[spec.leaf] ?? LEAF_TILES.heart;
  const dark = linearRGB(spec.dark ?? 0x56763c);
  const light = linearRGB(spec.light ?? 0x7f9b5a);
  const buds = mulberry32(seed ^ 0x3866b);
  for (const a of anchors) {
    // Rank every anchor before choosing the LOD, so coarse levels shed the
    // same leaves as their near counterpart; the supporting ropes never move.
    const keep = buds() < leafCover;
    if (a.c % stride || a.r % stride) continue;
    // Brighter high on the curtain and on its outer face, as a crown's shell is.
    // A curtain is one leaf deep and hangs in its host's shade: it takes less of
    // the light colour than a crown's shell does.
    const lit = clamp01(0.15 + 0.45 * a.up);
    const tint = 0.86 + lrnd() * 0.26;
    const colour = dark.map((v, j) => lerp(v, light[j], 0.25 + lit * 0.7) * lerp(0.72, 1, lit) * tint * LEAF_GAIN);
    const facing = norm([1, (lrnd() - 0.5) * 0.3, (lrnd() - 0.5) * 0.5]);
    const tile = lod === 'near' && lrnd() < 0.5 ? sunTile : clumpTile;
    // Hung from the anchor: the card's length runs down, the way the sprays fall.
    card(keep ? leaves : OMITTED_VINE_CARD, a.at, [0, -1, 0], s0 * k * leafScale, tile,
      colour, norm([1, 0.25, 0]), 0.25 + 0.35 * a.up, lrnd, facing);
  }
  // The record's July fruit (the grape's "hard green fruit"), hung in its band
  // of the curtain at the two near levels: clusters a hand long, which the far
  // levels could not resolve.
  const bunch = leafCover > 0 && inViewingSeason(spec.berries, season) ? spec.berries : null;
  if (bunch && Array.isArray(bunch.rgb) && (lod === 'near' || lod === 'mid')) {
    const frnd = mulberry32(seed ^ 0x2810f);
    const [fr, fg, fb] = bunch.rgb;
    const fc = linearRGB((fr << 16) | (fg << 8) | fb).map((v) => v * LEAF_GAIN);
    const band = bunch.height_frac ?? 0.6;
    const fs = ((bunch.size_m?.[0] ?? 0.06) + (bunch.size_m?.[1] ?? 0.12)) * (lod === 'near' ? 1.4 : 2.4);
    for (const a of anchors) {
      if (a.c % stride || a.r % stride) continue;
      if (Math.abs(a.at[1] / H - band) > 0.17 || frnd() > 0.45) continue;
      card(leaves, add(a.at, [0.12, -0.2, 0]), [0, -1, 0], fs, clumpTile, fc, [1, 0, 0], 0.3, frnd, [1, 0, 0]);
    }
  }
  // The vine's own stems: a few ropes hung from the top of the curtain (one at
  // the coarse levels, so the wood batch is never empty).
  const strands = lod === 'near' ? 4 : lod === 'mid' ? 2 : 1;
  const barkTile = BARK_TILES.shaggy_strips;
  const barkTint = barkLinear(spec.bark ?? 0x6b5a48, 'shaggy');
  for (let i = 0; i < strands; i++) {
    const c = Math.round(((i + 0.5) / strands) * cols);
    const u = (c / cols) * 2 - 1;
    const z = u * W * 0.5;
    const x0 = curtain ? -u * u * W * 0.32 : 0;
    const yTop = H * (curtain ? 0.92 - 0.20 * u * u : 0.6);
    const yBot = curtain ? Math.max(0.2, lerp(0.5, H * 0.5, hem[c]) - 0.6) : 0.1;
    const pts = [];
    const rad = [];
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      // A slack rope bellies out from the curtain.
      // Hung just behind the leaf, so the ropes show through the gaps, not as poles.
      pts.push([x0 - 0.2 + Math.sin(t * Math.PI) * 0.45, lerp(yTop, yBot, t), z + Math.sin(t * Math.PI * 2) * 0.3]);
      rad.push(lerp(0.035, 0.025, t));
    }
    tube(wood, { pts, rad, order: 1 }, lod === 'near' ? 5 : 3, barkTile, barkTint, () => 0.2);
  }
  // Match the common grown-tree batch contract for a leafless winter vine.
  if (!leaves.count) {
    for (let i = 0; i < 3; i++) leaves.vert([0, 0.05, 0], [0, 1, 0], [0, 0, 0], [0.5, 0.5], 0);
    leaves.tri(0, 1, 2);
  }
  return {
    wood: wood.build(0, conf),
    leaves: leaves.build(1, conf),
    height: H,
    crownR: W / 2,
    trunkR: 0.035,
    clumps: anchors.length,
    skeleton: { vine: true },
  };
}

/**
 * T-3223 — IVY ON A HOUSE WALL (front-yards.js): Boston ivy as the Detroit Publishing
 * views of the Pullman house show it, a mat of three-lobed leaves held flat against
 * the wall, thick at the foot, thinning upward to a ragged top, its edges loose, with a
 * few woody stems climbing out of the ground under it. Built in the wall's frame: the
 * wall is the plane x = 0, the leaves stand off it toward +x (the instance's yaw turns
 * +x out of the wall), z runs along it; `crownW` is its width and `h` its height.
 * T-1881: `arch: 'mantle'` is a stretch a picture shows wholly clothed (Pullman's ground
 * storey under its balcony in LC-D4-12551): the same mat, its top held near `h` with only
 * short tongues, so a row of overlapping patches reads as one level-topped mantle;
 * `mantle_sill` is the same mat kept under a window's sill in such a stretch, and
 * `mantle_head` the same mat over a window's head, standing on it: no stems climb out of
 * its foot, which is the head's ring, not the ground; `mantle_ring` the same over an arch's
 * ring, a narrow strip standing on the intrados, likewise with no stems.
 */
export function buildWallVineTemplate(spec, seed, lod = 'near', { conf = 0.5, leafCover = 1 } = {}) {
  const rnd = mulberry32(seed);
  const lrnd = mulberry32(seed ^ 0x3223);
  const H = (spec.h[0] + spec.h[1]) / 2;
  const W = spec.crownW ? (spec.crownW[0] + spec.crownW[1]) / 2 : Math.max(1.2, H * 0.4);
  // The top edge, a smooth random walk: tongues of ivy climbing ahead of the mat.
  const TOP_COLS = 12;
  const mantle = spec.arch === 'mantle' || spec.arch === 'mantle_sill' || spec.arch === 'mantle_head'
    || spec.arch === 'mantle_ring';
  const [topFloor, edgeFloor] = mantle ? [0.88, 0.9] : [0.6, 0.7];
  const top = [];
  let tv = rnd();
  for (let c = 0; c <= TOP_COLS; c++) { tv = clamp01(tv + (rnd() - 0.5) * 0.55); top.push(tv); }
  const topAt = (u) => {
    const f = ((u + 1) / 2) * TOP_COLS; const c = Math.min(TOP_COLS - 1, Math.floor(f));
    return lerp(top[c], top[c + 1], f - c);
  };
  const [sunTile, clumpTile] = LEAF_TILES[spec.leaf] ?? LEAF_TILES.maple;
  const dark = linearRGB(spec.dark ?? 0x2f4a22);
  const light = linearRGB(spec.light ?? 0x6d8f3e);
  const sp = VINE_SPACING[lod] ?? VINE_SPACING.near;
  const leaves = new Buf();
  const wood = new Buf();
  // Two layers, as a wall of Boston ivy is seen: a dense, shaded under-mat of massed leaf
  // close on the brick, and over it the sunlit leaves held out on their stalks, shingled,
  // each turned its own way, so the mat has no rows and the wall shows only at the edges.
  const layers = lod === 'near' || lod === 'mid'
    ? [{ step: sp * 1.7, size: sp * 3.2, off: [0.02, 0.05], tile: clumpTile, lit: [0.05, 0.3], keep: 1 },
      { step: sp, size: sp * 2.3, off: [0.06, 0.16], tile: sunTile, lit: [0.3, 0.75], keep: 0.9 }]
    : [{ step: sp, size: sp * 2.6, off: [0.04, 0.12], tile: clumpTile, lit: [0.15, 0.6], keep: 1 }];
  // T-1881: a `mantle_ring` strip is half a metre wide, but the wall's sprays (0.4-0.8 m,
  // turned any way up) reached up to a metre past it, so the strips over Pullman's east arch
  // grew down into its mouth and closed half of it (the Detroit print det 4a08066 shows the
  // mouth dark and clear under the leaves). A ring strip keeps every leaf inside itself:
  // sprays no bigger than RING_LEAF_FRAC of its width, set more closely to make up the cover,
  // held in from its sides and off its foot, and always turned up the wall, never hanging.
  const ring = spec.arch === 'mantle_ring';
  for (const L0 of layers) {
    const L = ring ? { ...L0, size: Math.min(L0.size, W * RING_LEAF_FRAC), step: Math.min(L0.step, W * RING_LEAF_FRAC * 0.6) } : L0;
    const cols = Math.max(2, Math.round(W / L.step));
    const rows = Math.max(2, Math.round(H / L.step));
    for (let c = 0; c <= cols; c++) {
      for (let r = 0; r <= rows; r++) {
        const u = clamp01((c + (lrnd() - 0.5) * 0.9) / cols) * 2 - 1;
        const y = ((r + (lrnd() - 0.5) * 0.9) / rows) * H;
        const edge = 1 - Math.pow(Math.abs(u), 5);
        const yTop = H * (topFloor + (1 - topFloor) * topAt(u)) * (edgeFloor + (1 - edgeFloor) * edge);
        if (y < 0 || y > yTop) continue;
        const up = y / H;
        // Thinner toward the ragged top and the loose side edges.
        const fringe = Math.min(1, (yTop - y) / (L.step * 2.5));
        if (lrnd() > L.keep * (0.35 + 0.65 * fringe) * (0.5 + 0.5 * edge) * leafCover) continue;
        const at = ring
          ? [lerp(L.off[0], L.off[1], lrnd()), Math.max(y, L.size * 0.3), u * Math.max(0, W * 0.5 - L.size * 0.7)]
          : [lerp(L.off[0], L.off[1], lrnd()), y, u * W * 0.5];
        const lit = clamp01(lerp(L.lit[0], L.lit[1], lrnd()) + 0.15 * up);
        const tint = 0.86 + lrnd() * 0.28;
        const colour = dark.map((v, j) => lerp(v, light[j], 0.15 + lit * 0.75) * lerp(0.7, 1, lit) * tint * LEAF_GAIN);
        // A leaf's stalk is below its blade; each turned its own way in the wall's plane
        // (a ring strip's within a fifth of a turn of upright, so none hangs below its foot).
        const th = (lrnd() - 0.5) * Math.PI * (ring ? 0.42 : 1.4);
        const facing = norm([1, (lrnd() - 0.3) * 0.5, (lrnd() - 0.5) * 0.5]);
        card(leaves, at, [0.25, Math.cos(th), Math.sin(th)], L.size * (0.85 + lrnd() * 0.35), L.tile, colour,
          [1, 0.15, 0], 0.12 + 0.2 * up, lrnd, facing);
      }
    }
  }
  const strands = spec.arch === 'mantle_head' || spec.arch === 'mantle_ring' ? 0 : lod === 'near' ? 3 : 1;
  const barkTile = BARK_TILES.shaggy_strips;
  const barkTint = barkLinear(spec.bark ?? 0x6b5a48, 'shaggy');
  for (let i = 0; i < strands; i++) {
    const z0 = ((i + 0.5) / strands - 0.5) * W * 0.6;
    const pts = [];
    const rad = [];
    for (let j = 0; j <= 4; j++) {
      const t = j / 4;
      pts.push([0.03, t * H * 0.45, z0 + Math.sin(t * 5 + i) * 0.12]);
      rad.push(lerp(0.025, 0.01, t));
    }
    tube(wood, { pts, rad, order: 1 }, lod === 'near' ? 4 : 3, barkTile, barkTint, () => 0);
  }
  if (!wood.count) {
    for (let i = 0; i < 3; i++) wood.vert([0, 0.05, 0], [0, 1, 0], [0, 0, 0], [0.5, 0.5], 0);
    wood.tri(0, 1, 2);
  }
  if (!leaves.count) {
    for (let i = 0; i < 3; i++) leaves.vert([0, 0.05, 0], [0, 1, 0], [0, 0, 0], [0.5, 0.5], 0);
    leaves.tri(0, 1, 2);
  }
  // T-3383: the owner, 2026-11-05, of Pullman's ivy: "when they blow they disappear into
  // the building". A leaf held 2-16 cm off the wall swung two ways by up to 19 cm, so
  // every leaf's flex is turned negative, the mark patchTreeWind (tree-surface.js) reads
  // as "held on a wall": the gust lifts it off the stone and along it, never into it.
  leaves.flex = leaves.flex.map((f) => -Math.max(f, 0.001));
  return {
    wood: wood.build(0, conf),
    leaves: leaves.build(1, conf),
    height: H,
    crownR: W / 2,
    trunkR: 0.025,
    clumps: layers.length,
    skeleton: { vine: true },
  };
}

/** Bark is tinted by the species' colour over a near-neutral tile. The tile
 *  carries its own furrow shading, so the tint is lifted to the bark's
 *  reflectance rather than the old dark placeholder pole (barkColour). */
function barkLinear(hex, kind) {
  const rgb = linearRGB(hex);
  const lum = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  // The tile carries the bark's value; the species colour only turns its hue,
  // so the tint is normalised to a luminance near one.
  const gain = 0.95 / Math.max(0.001, lum);
  const k = kind === 'sycamore' ? 1.1 : 1;
  // Two parts grey to one part the species' hue: the painted tile already
  // carries a bark's own brown-grey, and a full tint double-counts it.
  return rgb.map((v) => Math.min(1.6, (v * gain * 0.4 + 0.95 * 0.6) * k));
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
