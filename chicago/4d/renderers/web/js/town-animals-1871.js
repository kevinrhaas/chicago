// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * town-animals-1871.js — the 1871 town's animals: cows by their sheds, pigs in their pens, hens
 * about their coops, the O'Learys' five cows and their calf in the yard before the barn where the
 * fire began, and dogs and cats about the yards and walks (T-3553, item P11).
 *
 * WHY. The audit of 2026-12-14: the lots laid cow sheds, pig pens and hen coops and nothing lived
 * in them. Colbert and Chamberlin (1871, p. 226) give the West Division's blocks as "thickly
 * studded with one-story frame dwellings, cow-stables, pig-sties, corn-cribs, sheds".
 *
 * WHAT IT DRAWS, from `data/lots/1871.animals.json` (tools/lay_1871_animals.py, whose docstring is
 * the contract: every footprint and its roaming room is checked there against every wall, shed,
 * fence, tree and roof of the town, so nothing here can walk through one). Each kind is its own
 * SHAPED BODY, never a box (the owner's rule, PR 2712): a loft of rings along a spine, neck and
 * head, four (or two) tapered legs, tail, ears, horns, udder, comb and beak, its stations measured
 * off a period engraving (`SHAPES`, each naming its picture: Allen's short-horn milch cow, 1868;
 * Harris's Berkshire and old English pigs, 1870; Browne's Dorking hen, 1855; Youatt's sheep-dog,
 * 1871; and a cat whose coat is Currier's grey tabby). The COW is a modelled animal (T-4628, the
 * owner's walk of 2026-12-24: the lofted cows were "blobby low-detail shapes"): a sculpted cow's
 * surface (town-animals-cow-model.js, baked by tools/bake_cow_model.py from a CC BY 4.0 model,
 * assets/authored/animals/cow_milch/), scaled to Allen's short-horn's length and given the same
 * parts and weights, with her short incurved horns and her eyes added here from Allen's plate.
 * Every vertex carries its part (body, neck and head, each leg, tail), a bend weight and how far it
 * follows its part's swing, and the vertex shader is the rig: legs swing from
 * the hip and fold at the knee and hock as the animal walks (its gait advanced by the metres it
 * covers, as the horses' are, horse-rig.js), the head and neck go down to graze, root or peck and
 * come up to look about, the tail swishes or wags, and an animal lies down (legs folded under) or
 * sits (dogs and cats) in place. The coat (piebald, barred, tabby or with white points) is painted
 * in the fragment shader from the body's own position, so it moves with the part.
 *
 * MOTION. The yard dogs, the hens, the O'Learys' herd and the pigs move within the room the data
 * gives them (a box or a line), at a walk, never through one another; a dog on the walk trots its
 * stretch of planks and turns. NO ANIMAL WALKS INTO THE EYE (T-4628: a cow "walked through the
 * camera"): one whose next step would bring its body within EYE_CLEAR_M of a visitor on the ground
 * stops, none chooses a goal there, one a visitor walks up to steps away where its room lets it,
 * and a tethered one the eye is pushed into dissolves rather than be seen from inside. Cows and hens are in their sheds, barn and coops from dusk to dawn
 * (the data's `hours`: none drawn then, fading at the hour), and every animal is gone from a lot
 * the Great Fire has reached.
 *
 * COST. Instanced: one draw a kind at each of two levels (a near body and a far one of the same
 * shape on fewer rings, the cow's the same surface clustered), plus one for the soft shadows under
 * them, about eleven draws; nothing past
 * REACH, caps a kind and level (CAPS) bound every count, so the worst case at each detail is a
 * fixed number of triangles (`budget(detail)`, held by tools/test_town_animals_1871.mjs). The near
 * and far bodies cross-fade by complementary screen-door patterns over a band and the far body
 * dissolves out at the edge of reach, so no animal ever pops in or out of sight. Light (a phone)
 * pulls every ring in and halves the caps, and draws its cows from the far body at every distance
 * (about the triangles of the old lofted cow). The cows' caps are what the town holds: no eye
 * point in it has more than 7 cows within the near reach or 10 within the far (7 within Light's). Agents are dealt from a 100 m cell index only when the
 * eye has moved REDEAL_M; a frame moves the dozens in reach and nothing else.
 *
 * Every animal is reconstructed: docs/LIBERTIES.md L-1871-town-animals-3553.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { figureLightShader } from './figure-light-shader.js';
import { COW_MODEL } from './town-animals-cow-model.js';

export const SPECIES = Object.freeze({ cow: 1, calf: 2, pig: 3, hen: 4, dog: 5, cat: 6 });
const BEHAVIOUR = Object.freeze({ stand: 0, box: 1, line: 2 });
export const MODE = Object.freeze({ stand: 0, walk: 1, lie: 2, sit: 3 });
/** The kinds that have a body of their own (a calf is a cow drawn small). */
export const KINDS = Object.freeze(['cow', 'pig', 'hen', 'dog', 'cat']);
const KIND_OF = { 1: 'cow', 2: 'cow', 3: 'pig', 4: 'hen', 5: 'dog', 6: 'cat' };
const CALF_SCALE = .6;
/** Where each level ends (m): the near body to `near`, the far body to `far`, cross-fading over BAND_M. */
export const REACH = Object.freeze({
  full: Object.freeze({ near: 42, far: 150, henNear: 16, henFar: 46 }),
  balanced: Object.freeze({ near: 32, far: 115, henNear: 12, henFar: 36 }),
  light: Object.freeze({ near: 18, far: 55, henNear: 8, henFar: 20 }),
});
export const BAND_M = 6;
/** The outer fade: the far body dissolves out over the last OUTER_M of its reach. */
export const OUTER_M = 14;
/** At most this many of a kind at a level (the nearest win). */
export const CAPS = Object.freeze({
  full: Object.freeze({ near: { cow: 8, pig: 14, hen: 48, dog: 14, cat: 14 }, far: { cow: 12, pig: 36, hen: 120, dog: 50, cat: 50 } }),
  balanced: Object.freeze({ near: { cow: 6, pig: 8, hen: 24, dog: 8, cat: 8 }, far: { cow: 10, pig: 18, hen: 50, dog: 24, cat: 24 } }),
  light: Object.freeze({ near: { cow: 0, pig: 3, hen: 6, dog: 3, cat: 3 }, far: { cow: 7, pig: 4, hen: 8, dog: 5, cat: 5 } }),
});
const CELL_M = 100;
const REDEAL_M = 10;
/** How far past its reach a cell's expanded animals are kept before they are dropped (m). */
const DROP_M = 120;
/** A data row: species, e and n (dm), heading (deg), seed, behaviour, a and b (dm), count. */
const ROW_LEN = 9;
const DAY_MIN = 1440;
/** How near (m) a visitor's eye may be to an animal's body before it will not step nearer (T-4628). */
export const EYE_CLEAR_M = 1.3;
/** An eye higher than this above an animal's ground is a bird's, not a visitor's (m). */
const EYE_HIGH_M = 2.6;

// ------------------------------------------------------------------------------------------
// THE SHAPES. Model frame: +z forward (the nose), +y up, +x the animal's left; the ground at y 0.
// A station is [z, y, half-width, half-height above, half-height below, bend weight, tone] along
// the body; a limb is a list of [x, y, z, radius, bend weight, tone] points. Tones: null is the
// coat; otherwise [r, g, b, how much of it] over the coat.

const T = {
  hoof: [.11, .09, .08, 1], muzzle: [.3, .22, .21, .85], horn: [.82, .76, .62, 1], udder: [.86, .62, .56, .85],
  comb: [.72, .1, .07, 1], beak: [.86, .7, .28, 1], shank: [.86, .7, .3, 1], nose: [.05, .05, .05, 1],
  catNose: [.62, .36, .36, .85], snout: [.72, .48, .47, .7], eye: [.03, .03, .03, 1], switch: [.12, .1, .09, .7],
  inner: [.75, .55, .5, .45], claw: [.15, .13, .12, 1],
};

/**
 * Each kind: its spine stations, head stations (part 1, bend weights rising to the poll), its
 * limbs and trimmings, the pivots the rig turns them about, and the gait.
 */
export const SHAPES = Object.freeze({
  // Allen, American Cattle (1868), p. 154, Plate 21, "Short-horn Cow, of Milk Stock": withers
  // about 1.32 m, the barrel deep and level, the brisket forward of the forelegs, the head carried
  // sloping down from a short neck, short incurved horns, the tail hanging to the hock. Her body is
  // the modelled surface (COW_MODEL: 2.45 m from nose to rump, 1.32 m at the withers, as Allen's);
  // the horns of the plate and the eyes are lofted onto it at the poll and the eyes it names.
  cow: (() => {
    const { poll: [, py, pz], eyes } = COW_MODEL.rig;
    // short and incurved: out from the poll a hand's breadth, then forward and in to a blunt point
    const horn = (k) => ({ part: 1, pts: [[k * .07, py - .035, pz - .005, .026, 1, T.horn], [k * .125, py - .012, pz + .012, .021, 1, T.horn],
      [k * .158, py + .018, pz + .05, .015, 1, T.horn], [k * .15, py + .04, pz + .092, .007, 1, T.horn]] });
    const eye = ([x, y, z]) => ({ part: 1, pts: [[x * .93, y, z, .021, 1, T.eye], [x * 1.045, y - .002, z + .004, .017, 1, T.eye]] });
    return {
      picture: 'allen_1868_american_cattle',
      model: COW_MODEL,
      extras: [horn(1), horn(-1), ...eyes.map(eye)],
      gait: { cycle_m: 1.55, swing: .32, flex: .55 }, graze: { depth: 1.12, rate: .09 },
      lieDrop: .47, sit: null, length: COW_MODEL.length_m,
    };
  })(),
  // Harris, Harris on the Pig (1870), p. 49, Fig. 8 "Berkshire Pig" and p. 43, Fig. 4 "Original
  // old English pig": the long body low on short legs, the arched back, the long snout, pricked or
  // half-lopped ears and the curled tail. Drawn at a prize hog's size and scaled down per animal.
  pig: {
    picture: 'harris_1870_on_the_pig',
    exp: 2.05, fit: .75,
    body: [[-.64, .52, .07, .08, .08], [-.55, .52, .2, .2, .21], [-.3, .5, .25, .25, .26], [.05, .5, .26, .25, .26],
      [.32, .5, .23, .22, .24], [.45, .5, .18, .19, .2]],
    head: [[.45, .5, .18, .19, .2, 0], [.55, .5, .15, .16, .17, .35], [.66, .48, .12, .12, .13, .75],
      [.78, .43, .08, .08, .08, 1], [.88, .4, .055, .055, .055, 1, T.snout], [.92, .4, .05, .05, .05, 1, T.snout]],
    legs: [
      [[.13, .36, .3, .07, 0], [.13, .2, .31, .05, .3], [.13, .1, .32, .038, 1], [.13, 0, .33, .036, 1, T.hoof]],
      [[-.13, .36, .3, .07, 0], [-.13, .2, .31, .05, .3], [-.13, .1, .32, .038, 1], [-.13, 0, .33, .036, 1, T.hoof]],
      [[.13, .4, -.42, .09, 0], [.13, .22, -.43, .055, .3], [.13, .1, -.41, .038, 1], [.13, 0, -.4, .036, 1, T.hoof]],
      [[-.13, .4, -.42, .09, 0], [-.13, .22, -.43, .055, .3], [-.13, .1, -.41, .038, 1], [-.13, 0, -.4, .036, 1, T.hoof]],
    ],
    knees: [.2, .2, .22, .22],
    tail: [[0, .6, -.63, .018, 0], [0, .64, -.68, .015, .5], [0, .6, -.72, .013, 1], [0, .55, -.7, .01, 1]],
    extras: [
      { part: 1, pts: [[.08, .62, .6, .025, 1], [.12, .68, .66, .05, 1, T.inner], [.13, .66, .74, .02, 1]] },
      { part: 1, pts: [[-.08, .62, .6, .025, 1], [-.12, .68, .66, .05, 1, T.inner], [-.13, .66, .74, .02, 1]] },
      { part: 1, near: true, pts: [[.085, .55, .68, .014, 1, T.eye], [.095, .55, .7, .012, 1, T.eye]] },
      { part: 1, near: true, pts: [[-.085, .55, .68, .014, 1, T.eye], [-.095, .55, .7, .012, 1, T.eye]] },
    ],
    neck: [0, .5, .36], tailRoot: [0, .6, -.63],
    gait: { cycle_m: .75, swing: .38, flex: .4 }, graze: { depth: .55, rate: .14 },
    lieDrop: .26, sit: null, length: 1.56,
  },
  // Browne, The American Poultry Yard (1855), p. 29, "The Dorking Fowl": the hen's full, deep body
  // carried level, the tail raised behind, a small head with a single comb on a short neck.
  hen: {
    picture: 'browne_1855_american_poultry_yard',
    exp: 2, fit: .9,
    body: [[-.17, .31, .04, .05, .05], [-.11, .27, .09, .08, .1], [.01, .25, .1, .09, .11], [.1, .28, .085, .09, .09], [.13, .32, .06, .06, .06]],
    head: [[.13, .32, .06, .06, .06, 0], [.15, .38, .045, .045, .045, .5], [.17, .43, .035, .035, .03, 1], [.19, .44, .028, .028, .025, 1],
      [.215, .435, .01, .008, .008, 1, T.beak]],
    legs: [null, null,
      [[.04, .2, 0, .025, 0], [.04, .1, .005, .013, .6, T.shank], [.04, .01, .02, .011, 1, T.shank], [.04, 0, .05, .008, 1, T.shank]],
      [[-.04, .2, 0, .025, 0], [-.04, .1, .005, .013, .6, T.shank], [-.04, .01, .02, .011, 1, T.shank], [-.04, 0, .05, .008, 1, T.shank]]],
    knees: [0, 0, .11, .11],
    tail: [[0, .3, -.15, .035, 0], [0, .37, -.2, .05, .5], [0, .44, -.23, .035, 1], [0, .48, -.24, .01, 1]],
    tailFlat: .25,
    extras: [
      { part: 1, pts: [[0, .455, .16, .006, 1, T.comb], [0, .48, .175, .012, 1, T.comb], [0, .47, .195, .008, 1, T.comb]] },
      { part: 1, pts: [[0, .41, .19, .01, 1, T.comb], [0, .39, .195, .012, 1, T.comb]] },
      { part: 0, pts: [[.07, .29, .06, .02, 0], [.075, .29, -.03, .035, 0], [.07, .3, -.12, .018, 0]] },   // the folded wings
      { part: 0, pts: [[-.07, .29, .06, .02, 0], [-.075, .29, -.03, .035, 0], [-.07, .3, -.12, .018, 0]] },
    ],
    neck: [0, .31, .11], tailRoot: [0, .3, -.15],
    gait: { cycle_m: .24, swing: .45, flex: .5 }, graze: { depth: 1.05, rate: .5, peck: true },
    lieDrop: .12, sit: null, length: .42,
  },
  // Youatt, The Dog (1871), p. 63, "The Scotch Sheep-Dog" and pp. 65-66, the drover's dog: a
  // medium dog, deep in the chest, tucked up in the loin, pricked or half-dropped ears, a long
  // brushed tail; the common cur of a town yard.
  dog: {
    picture: 'youatt_1871_the_dog',
    exp: 2, fit: .85,
    body: [[-.4, .5, .06, .07, .07], [-.33, .49, .1, .1, .11], [-.1, .48, .1, .09, .08], [.12, .46, .12, .1, .15], [.27, .47, .1, .09, .13]],
    head: [[.27, .47, .1, .09, .13, 0], [.36, .52, .075, .07, .08, .4], [.44, .565, .07, .065, .065, .8],
      [.49, .585, .07, .06, .06, 1], [.56, .57, .05, .045, .045, 1], [.63, .555, .036, .032, .035, 1], [.67, .555, .026, .022, .022, 1, T.nose]],
    legs: [
      [[.07, .42, .24, .045, 0], [.07, .25, .25, .032, .2], [.07, .12, .26, .022, 1], [.07, .02, .28, .025, 1], [.07, 0, .3, .024, 1, T.claw]],
      [[-.07, .42, .24, .045, 0], [-.07, .25, .25, .032, .2], [-.07, .12, .26, .022, 1], [-.07, .02, .28, .025, 1], [-.07, 0, .3, .024, 1, T.claw]],
      [[.07, .46, -.3, .055, 0], [.07, .3, -.25, .045, 0], [.07, .15, -.36, .025, .8], [.07, .02, -.33, .024, 1], [.07, 0, -.31, .024, 1, T.claw]],
      [[-.07, .46, -.3, .055, 0], [-.07, .3, -.25, .045, 0], [-.07, .15, -.36, .025, .8], [-.07, .02, -.33, .024, 1], [-.07, 0, -.31, .024, 1, T.claw]],
    ],
    knees: [.14, .14, .16, .16],
    tail: [[0, .53, -.4, .025, 0], [0, .48, -.5, .035, .4], [0, .38, -.56, .04, .8], [0, .28, -.58, .025, 1], [0, .24, -.57, .01, 1]],
    extras: [
      // half-dropped ears: up from the skull, the tips folded forward
      { part: 1, pts: [[.045, .62, .465, .024, 1], [.062, .665, .475, .022, 1, T.inner], [.07, .67, .51, .006, 1]] },
      { part: 1, pts: [[-.045, .62, .465, .024, 1], [-.062, .665, .475, .022, 1, T.inner], [-.07, .67, .51, .006, 1]] },
      { part: 1, near: true, pts: [[.045, .6, .535, .011, 1, T.eye], [.05, .6, .55, .009, 1, T.eye]] },
      { part: 1, near: true, pts: [[-.045, .6, .535, .011, 1, T.eye], [-.05, .6, .55, .009, 1, T.eye]] },
    ],
    neck: [0, .5, .26], tailRoot: [0, .53, -.4],
    gait: { cycle_m: .95, swing: .5, flex: .6 }, graze: { depth: .9, rate: .12 },
    lieDrop: .33, sit: { rThigh: .14 }, length: 1.06,
  },
  // A house cat (its coat Currier's grey tabby, "The Favorite Cat"): a low supple body, small
  // round head with upright ears, a long tail carried in a curve.
  cat: {
    picture: 'currier_favorite_cat_met_63_550_159',
    exp: 2,
    body: [[-.21, .24, .04, .05, .05], [-.16, .24, .065, .07, .07], [-.02, .23, .065, .06, .065], [.1, .23, .065, .06, .07], [.15, .24, .05, .055, .06]],
    head: [[.15, .24, .05, .055, .06, 0], [.19, .29, .042, .042, .045, .5], [.23, .32, .055, .05, .045, 1], [.27, .31, .045, .04, .035, 1],
      [.3, .3, .026, .022, .022, 1], [.31, .3, .014, .012, .012, 1, T.catNose]],
    legs: [
      [[.04, .2, .1, .026, 0], [.04, .1, .105, .017, .4], [.04, .02, .11, .015, 1], [.04, 0, .125, .016, 1]],
      [[-.04, .2, .1, .026, 0], [-.04, .1, .105, .017, .4], [-.04, .02, .11, .015, 1], [-.04, 0, .125, .016, 1]],
      [[.045, .22, -.15, .035, 0], [.045, .14, -.12, .028, 0], [.045, .07, -.19, .016, .8], [.045, .01, -.17, .015, 1], [.045, 0, -.155, .015, 1]],
      [[-.045, .22, -.15, .035, 0], [-.045, .14, -.12, .028, 0], [-.045, .07, -.19, .016, .8], [-.045, .01, -.17, .015, 1], [-.045, 0, -.155, .015, 1]],
    ],
    knees: [.09, .09, .1, .1],
    tail: [[0, .26, -.21, .018, 0], [0, .29, -.3, .017, .3], [0, .35, -.38, .016, .6], [0, .42, -.42, .015, .85], [0, .46, -.41, .012, 1], [0, .47, -.39, .006, 1]],
    extras: [
      { part: 1, pts: [[.03, .35, .225, .022, 1], [.035, .385, .22, .015, 1, T.inner], [.038, .41, .218, .003, 1]] },
      { part: 1, pts: [[-.03, .35, .225, .022, 1], [-.035, .385, .22, .015, 1, T.inner], [-.038, .41, .218, .003, 1]] },
      { part: 1, near: true, pts: [[.025, .33, .265, .009, 1, T.eye], [.027, .33, .275, .007, 1, T.eye]] },
      { part: 1, near: true, pts: [[-.025, .33, .265, .009, 1, T.eye], [-.027, .33, .275, .007, 1, T.eye]] },
    ],
    neck: [0, .24, .15], tailRoot: [0, .26, -.21],
    gait: { cycle_m: .5, swing: .5, flex: .6 }, graze: { depth: .5, rate: .07 },
    lieDrop: .15, sit: { rThigh: .07 }, length: .74,
  },
});

// ------------------------------------------------------------------------------------------
// Building a body.

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** A lofted tube through `rings` (each { p, hw, top, bot, w, tone }), `segs` around, capped. */
function tube(rings, segs, part, exp, flat = 0) {
  const pos = [], rig = [], tone = [], idx = [];
  const n = rings.length;
  const frames = rings.map((r, i) => {
    const a = rings[Math.max(0, i - 1)].p, b = rings[Math.min(n - 1, i + 1)].p;
    const t = b.clone().sub(a).normalize();
    const ref = Math.abs(t.x) < .8 ? v3(1, 0, 0) : v3(0, 0, 1);
    const side = ref.sub(t.clone().multiplyScalar(ref.dot(t))).normalize();
    const up = t.clone().cross(side).normalize();
    return { t, side, up };
  });
  const push = (p, r) => {
    pos.push(p.x, p.y, p.z);
    rig.push(part, r.w ?? 0, 1);
    const c = r.tone ?? [0, 0, 0, 0];
    tone.push(c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2, c[3]);
  };
  const e = 2 / exp;
  for (let i = 0; i < n; i++) {
    const r = rings[i], f = frames[i];
    for (let j = 0; j < segs; j++) {
      const phi = j / segs * Math.PI * 2;
      const c = Math.cos(phi), s = Math.sin(phi);
      const C = Math.sign(c) * Math.abs(c) ** e, S = Math.sign(s) * Math.abs(s) ** e;
      const hw = r.hw * (1 - flat);
      const p = r.p.clone().addScaledVector(f.side, hw * S).addScaledVector(f.up, (c > 0 ? r.top : r.bot) * C);
      push(p, r);
    }
  }
  for (let i = 0; i + 1 < n; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * segs + j, b = (i + 1) * segs + j, c = i * segs + (j + 1) % segs, d = (i + 1) * segs + (j + 1) % segs;
      idx.push(a, b, c, b, d, c);
    }
  }
  // caps: a point a little beyond each end, so a nose or a tail end is rounded
  for (const [i, out] of [[0, -1], [n - 1, 1]]) {
    const r = rings[i], f = frames[i];
    const k = pos.length / 3;
    push(r.p.clone().addScaledVector(f.t, out * Math.min(r.hw, (r.top + r.bot) / 2) * .45), r);
    for (let j = 0; j < segs; j++) {
      const a = i * segs + j, c = i * segs + (j + 1) % segs;
      if (out > 0) idx.push(c, a, k); else idx.push(a, c, k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRig', new THREE.Float32BufferAttribute(rig, 3));
  g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const station = ([z, y, hw, top, bot, w = 0, tone = null]) => ({ p: v3(0, y, z), hw, top, bot, w, tone });
const limb = ([x, y, z, r, w = 0, tone = null]) => ({ p: v3(x, y, z), hw: r, top: r, bot: r, w, tone });

const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/**
 * A modelled body's level (tools/bake_cow_model.py's packing): positions as 16-bit steps between
 * the level's `min` and `max`, normals as signed bytes, the rig (part, bend, swing) and the tones
 * (as a painter reads them, sRGB) as bytes, 16-bit indices.
 */
function modelGeometry(L) {
  const n = L.points;
  const p = bytesOf(L.position), nb = bytesOf(L.normal), r = bytesOf(L.rig), t = bytesOf(L.tone), ib = bytesOf(L.index);
  if (p.length !== n * 6 || nb.length !== n * 3 || r.length !== n * 3 || t.length !== n * 4 || ib.length !== L.triangles * 6) {
    throw Error('town animals: a modelled body is not the size it says');
  }
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), rig = new Float32Array(n * 3), tone = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const j = i * 3 + k;
      pos[j] = L.min[k] + (p[j * 2] | (p[j * 2 + 1] << 8)) / 65535 * (L.max[k] - L.min[k]);
      nrm[j] = (nb[j] << 24 >> 24) / 127;
      rig[j] = k ? r[j] / 255 : r[j];
      tone[i * 4 + k] = (t[i * 4 + k] / 255) ** 2.2;
    }
    tone[i * 4 + 3] = t[i * 4 + 3] / 255;
    const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) nrm[i * 3 + k] /= l;
  }
  const idx = new Uint16Array(L.triangles * 3);
  for (let i = 0; i < idx.length; i++) idx[i] = ib[i * 2] | (ib[i * 2 + 1] << 8);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('aRig', new THREE.BufferAttribute(rig, 3));
  g.setAttribute('aTone', new THREE.BufferAttribute(tone, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/**
 * One kind's body at a level: `near` (the full rings, eyes) or `far` (fewer rings, no eyes); the
 * cow's is her modelled surface (near) or the same surface clustered (far), horns and eyes on both.
 * Returns a BufferGeometry with position, normal, aRig (part, bend, swing) and aTone.
 */
export function animalGeometry(kind, level = 'near') {
  const S = SHAPES[kind];
  if (!S) throw Error(`town animals: no shape for ${kind}`);
  return shapeGeometry(S, level, kind);
}

/** T-4633: a body lofted from any shape record written as SHAPES' are (bison-1893.js). */
export function shapeGeometry(S, level = 'near', kind = S.kind) {
  const near = level === 'near';
  const segBody = near ? 14 : 8, segHead = near ? 10 : 6, segLimb = near ? 6 : 4, segSmall = near ? 5 : 3;
  const parts = [];
  if (S.model) parts.push(modelGeometry(S.model[near ? 'near' : 'far']));
  else {
    parts.push(tube(S.body.map(station), segBody, 0, S.exp));
    parts.push(tube(S.head.map(station), segHead, 1, S.exp));
    S.legs.forEach((leg, i) => { if (leg) parts.push(tube(leg.map(limb), segLimb, 3 + i, 2)); });
    parts.push(tube(S.tail.map(limb), kind === 'hen' ? (near ? 6 : 4) : segSmall, 7, 2, S.tailFlat ? 0 : 0));
  }
  for (const x of S.extras) {
    if (x.near && !near) continue;
    parts.push(tube(x.pts.map(limb), x.pts[0][3] > .04 ? segLimb : segSmall, x.part, 2));
  }
  if (kind === 'hen') {
    // the hen's tail is a raised fan of feathers: flatten its tube across the body
    const tail = parts[parts.length - 1 - S.extras.length];
    const p = tail.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * .35);
    tail.computeVertexNormals();
  }
  const g = mergeGeometries(parts, false);
  for (const x of parts) x.dispose();
  if (S.fit) g.scale(S.fit, S.fit, S.fit);
  g.computeBoundingSphere();
  g.userData.kind = kind;
  g.userData.level = level;
  return g;
}

/** The triangles of one body at a level. */
export function triangles(geometry) { return geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3; }

/**
 * The rig's constants for a kind: the neck and tail pivots, the hips (with each knee's height),
 * the sitting pitch and drop (so the forefeet stay on the ground and the haunches rest on it).
 */
export function rigOf(kind) { return shapeRig(SHAPES[kind], KINDS.indexOf(kind)); }

/** T-4633: the rig's constants for any shape record; `kindIndex` picks the head's and tail's habits. */
export function shapeRig(S, kindIndex = 0) {
  if (S.model) {
    const R = S.model.rig;
    return { neck: [...R.neck], tail: [...R.tailRoot], hips: R.hips.map((h) => [...h]), lieDrop: S.lieDrop, sitPitch: 0, sitDrop: 0,
      gait: { ...S.gait }, graze: S.graze, kindIndex };
  }
  const hips = S.legs.map((leg, i) => (leg ? [leg[0][0], leg[0][1], leg[0][2], S.knees[i]] : [0, 0, 0, 0]));
  let sitPitch = 0, sitDrop = 0;
  if (S.sit) {
    const front = S.legs[0], hind = S.legs[2];
    const legF = front[0][1], hipY = hind[0][1], Lb = front[0][2] - hind[0][2];
    sitPitch = Math.asin(Math.min(.95, Math.max(0, (legF - S.sit.rThigh) / Lb)));
    sitDrop = hipY + Lb * Math.sin(sitPitch) - legF;
  }
  const f = S.fit ?? 1;
  return { neck: S.neck.map((x) => x * f), tail: S.tailRoot.map((x) => x * f), hips: hips.map((h) => h.map((x) => x * f)),
    lieDrop: S.lieDrop * f, sitPitch, sitDrop: sitDrop * f,
    gait: { ...S.gait, cycle_m: S.gait.cycle_m * f }, graze: S.graze, kindIndex };
}

// ------------------------------------------------------------------------------------------
// The rig and the coat, in the shader.

const DITHER = /* glsl */`
float taDither(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[i] + 0.5) / 16.0;
}`;

const RIG_VERTEX = /* glsl */`
attribute vec3 aRig;    // part, bend weight, how far it follows its part's swing
attribute vec4 aTone;
attribute vec4 aAnim;   // x seed 0..1, y mode, z gait phase (cycles), w fade
attribute vec4 aCoat;   // patch colour, pattern kind + amount
attribute vec3 aBase;   // the coat's colour
uniform float uTaTime;
uniform vec3 uNeck;
uniform vec4 uHip[4];
uniform vec3 uTailRoot;
uniform vec4 uSpec;     // lie drop, sit pitch, sit drop, kind (0 cow 1 pig 2 hen 3 dog 4 cat)
uniform vec4 uMove;     // stride swing, knee flex, graze depth, graze rate
varying vec4 vTaTone;
varying vec4 vTaCoat;
varying vec3 vTaBase;
varying vec3 vTaObj;
varying float vTaFade;
mat3 taRX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 taRY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
`;

const RIG_POSE = /* glsl */`
vec3 taP = position;
vec3 taN = normal;
{
  int part = int(aRig.x + .5);
  float w = aRig.y;
  float mode = aAnim.y;
  float seed = aAnim.x;
  float gait = aAnim.z * 6.2831853;
  float t = uTaTime + seed * 97.0;
  float kind = uSpec.w;
  bool walking = mode > .5 && mode < 1.5;
  bool lying = mode > 1.5 && mode < 2.5;
  bool sitting = mode > 2.5;
  if (part >= 3 && part <= 6) {
    int li = part - 3;
    vec4 hip = uHip[li];
    float lp = li == 0 ? 1.5708 : li == 1 ? 4.7124 : li == 2 ? 0.0 : 3.1416;
    if (kind > 1.5 && kind < 2.5) lp = li == 2 ? 0.0 : 3.1416;
    float swing = 0.0, flex = 0.0;
    if (walking) { swing = uMove.x * sin(gait + lp); flex = uMove.y * max(0.0, cos(gait + lp)); }
    if (lying) { swing = li < 2 ? 1.45 : -1.4; }
    if (sitting) { swing = li < 2 ? uSpec.y : -1.5; flex = li < 2 ? 0.0 : -.4; }
    if (flex != 0.0 && w > .01) {
      vec3 k = vec3(hip.x, hip.w, hip.z);
      mat3 r = taRX(flex * w);
      taP = k + r * (taP - k); taN = r * taN;
    }
    mat3 r = taRX(swing * aRig.z);
    taP = hip.xyz + r * (taP - hip.xyz); taN = r * taN;
  } else if (part == 1) {
    float pitch, yaw;
    if (walking) { pitch = .12 + .05 * sin(gait * 2.0); yaw = .08 * sin(t * .4); }
    else if (lying) { pitch = -.1 + .06 * sin(t * .23); yaw = .45 * sin(t * .11 + seed * 6.0); }
    else if (sitting) { pitch = -uSpec.y * .8 + .05 * sin(t * .3); yaw = .5 * sin(t * .17 + seed * 5.0); }
    else {
      float g = smoothstep(-.25, .35, sin(t * uMove.w + seed * 19.0));
      if (kind > 1.5 && kind < 2.5) {           // a hen pecks: quick strikes while she forages
        float peck = pow(max(0.0, sin(t * 6.5 + seed * 11.0)), 10.0);
        pitch = mix(-.15, uMove.z, max(g * .35, peck * g));
      } else if (kind > 2.5) {                  // a dog or cat sniffs, then looks about
        pitch = mix(-.1, uMove.z, g * .7);
      } else {                                  // a cow grazes, a pig roots; both chew
        pitch = mix(-.05, uMove.z, g) + .035 * sin(t * 5.3) * g;
      }
      yaw = .38 * sin(t * .21 + seed * 7.0) * (1.0 - g);
    }
    mat3 r = taRY(yaw * w) * taRX(pitch * w);
    taP = uNeck + r * (taP - uNeck); taN = r * taN;
  } else if (part == 7) {
    float sw;
    if (kind < .5) sw = .55 * sin(t * 1.4) * smoothstep(.0, .6, sin(t * .23 + seed * 9.0));
    else if (kind < 1.5) sw = .35 * sin(t * 5.0);
    else if (kind < 2.5) sw = .06 * sin(t * 2.0);
    else if (kind < 3.5) sw = walking ? .55 * sin(t * 9.0) : .3 * sin(t * 3.0) * smoothstep(-.2, .6, sin(t * .3));
    else sw = .5 * sin(t * .8 + seed * 3.0);
    if (lying) sw *= .4;
    mat3 r = taRY(sw * w);
    taP = uTailRoot + r * (taP - uTailRoot); taN = r * taN;
  }
  if (lying) taP.y -= uSpec.x;
  if (sitting) {
    vec3 h = vec3(0.0, uHip[2].y, uHip[2].z);
    mat3 r = taRX(-uSpec.y);
    taP = h + r * (taP - h); taN = r * taN;
    taP.y -= uSpec.z;
  }
  if (walking) taP.y += .012 * abs(sin(gait * 2.0)) * uMove.x;
}
vTaTone = aTone; vTaCoat = aCoat; vTaBase = aBase; vTaObj = position; vTaFade = aAnim.w;
`;

const COAT_FRAGMENT = /* glsl */`
varying vec4 vTaTone;
varying vec4 vTaCoat;
varying vec3 vTaBase;
varying vec3 vTaObj;
varying float vTaFade;
uniform float uTaFar;
uniform vec4 uTaPattern;  // stripe frequency, points height, snout z, blotch scale
${DITHER}
float taHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float taNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(taHash(i), taHash(i + vec3(1, 0, 0)), f.x), mix(taHash(i + vec3(0, 1, 0)), taHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(taHash(i + vec3(0, 0, 1)), taHash(i + vec3(1, 0, 1)), f.x), mix(taHash(i + vec3(0, 1, 1)), taHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

const COAT_APPLY = /* glsl */`
{
  float k = floor(vTaCoat.w + .001), amt = fract(vTaCoat.w + .001);
  float m = 0.0;
  vec3 q = vTaObj * uTaPattern.w + vec3(amt * 31.0, k * 7.0, 0.0);
  float nz = taNoise(q) * .65 + taNoise(q * 2.3) * .35;
  if (k > .5 && k < 1.5) m = smoothstep(amt - .06, amt + .06, nz);
  else if (k > 1.5 && k < 2.5) m = smoothstep(.15, .85, sin(vTaObj.z * uTaPattern.x + vTaObj.y * uTaPattern.x * .45 + nz * 3.0) * .5 + .5) * (.55 + amt * .45);
  else if (k > 2.5) m = max(step(vTaObj.y, uTaPattern.y), step(uTaPattern.z, vTaObj.z)) * (.85 + .15 * nz);
  vec3 coat = mix(vTaBase, vTaCoat.rgb, m) * (.88 + .24 * nz);
  diffuseColor.rgb = mix(coat, vTaTone.rgb, vTaTone.a);
}
`;

function rigMaterial(kind, level, shared) {
  const pattern = {
    cow: [0, -1, 99, 3.2], pig: [0, .13, .86, 4], hen: [120, -1, 99, 9], dog: [0, .1, .6, 5], cat: [55, .05, .29, 7],
  }[kind];
  return shapeMaterial({ S: SHAPES[kind], R: rigOf(kind), kind, pattern, roughness: kind === 'hen' ? .8 : .88 }, level, shared);
}

/** T-4633: the rig-and-coat material for any shape record (`kind` names it). */
export function shapeMaterial({ S, R, kind, pattern, roughness = .88 }, level, shared) {
  const m = new THREE.MeshStandardMaterial({ name: `town-animals-${kind}-${level}`, roughness, metalness: 0 });
  const uniforms = {
    uTaTime: shared.time,
    uNeck: { value: new THREE.Vector3(...R.neck) },
    uHip: { value: R.hips.map((h) => new THREE.Vector4(...h)) },
    uTailRoot: { value: new THREE.Vector3(...R.tail) },
    uSpec: { value: new THREE.Vector4(R.lieDrop, R.sitPitch, R.sitDrop, R.kindIndex) },
    uMove: { value: new THREE.Vector4(S.gait.swing, S.gait.flex, S.graze.depth, S.graze.rate) },
    uTaFar: { value: level === 'far' ? 1 : 0 },
    uTaPattern: { value: new THREE.Vector4(...pattern) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = RIG_VERTEX + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `${RIG_POSE}\nvec3 objectNormal = taN;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3( tangent.xyz );\n#endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = taP;');
    shader.fragmentShader = COAT_FRAGMENT + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uTaFar > .5 ? taDither(gl_FragCoord.xy) < 1.0 - vTaFade : taDither(gl_FragCoord.xy) >= vTaFade) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COAT_APPLY}`);
    figureLightShader(shader);
  };
  // One program for every kind and level: what differs is in the uniforms above.
  m.customProgramCacheKey = () => 'town-animals-rig';
  m.userData.taUniforms = uniforms;
  return m;
}

// ------------------------------------------------------------------------------------------
// Coats: the colours each kind is dealt (reconstructed, bounded by the period pictures).
// [base rgb, patch rgb, pattern kind (0 none, 1 blotches, 2 bars/stripes, 3 white points) + amount, weight]

const COATS = {
  // the short-horn's reds, roans and red-and-whites, and a few darker or black-and-white cows of the
  // 'common cows of the country' (Allen, p. 155)
  cow: [[[.55, .26, .12], [.9, .88, .82], 1.62, 3], [[.55, .26, .12], [.55, .26, .12], 0, 3], [[.6, .47, .41], [.8, .74, .7], 1.5, 2],
    [[.86, .83, .76], [.55, .26, .12], 1.45, 1], [[.32, .19, .11], [.16, .1, .07], 2.4, 1], [[.16, .12, .1], [.9, .88, .84], 1.65, 1]],
  pig: [[[.08, .07, .07], [.86, .8, .76], 3.5, 3], [[.86, .72, .66], [.86, .72, .66], 0, 3], [[.7, .5, .34], [.7, .5, .34], 0, 1],
    [[.85, .75, .7], [.1, .09, .09], 1.6, 2]],
  hen: [[[.58, .58, .57], [.2, .2, .22], 2.8, 4], [[.5, .26, .11], [.28, .13, .06], 1.5, 3], [[.92, .9, .84], [.92, .9, .84], 0, 2],
    [[.1, .1, .12], [.18, .2, .16], 1.5, 1], [[.66, .5, .3], [.4, .25, .12], 1.45, 2]],
  dog: [[[.55, .37, .18], [.88, .8, .66], 1.68, 2], [[.1, .09, .08], [.88, .86, .8], 1.7, 2], [[.1, .09, .08], [.55, .35, .17], 3.6, 1],
    [[.85, .82, .76], [.35, .22, .12], 1.5, 1], [[.38, .28, .2], [.12, .1, .08], 2.3, 1], [[.62, .5, .34], [.62, .5, .34], 0, 1]],
  cat: [[[.48, .47, .44], [.16, .16, .16], 2.85, 3], [[.78, .46, .2], [.5, .26, .1], 2.8, 2], [[.07, .07, .07], [.07, .07, .07], 0, 2],
    [[.08, .08, .08], [.9, .9, .86], 1.55, 2], [[.2, .15, .12], [.7, .42, .2], 1.45, 1]],
};

// The coats (and the tones above) are written as a painter reads them, in sRGB; the shader works in
// linear light, so they are converted once here.
const toLinear = (c) => c.map((v) => v ** 2.2);
for (const list of Object.values(COATS)) for (const c of list) { c[0] = toLinear(c[0]); c[1] = toLinear(c[1]); }

function pickCoat(kind, u) {
  const list = COATS[kind];
  const total = list.reduce((s, c) => s + c[3], 0);
  let x = u * total;
  for (const c of list) { x -= c[3]; if (x <= 0) return c; }
  return list[list.length - 1];
}

/** A small deterministic generator per animal (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------------------------------
// The animals, from the data's rows.

const SPEED = { cow: .32, calf: .38, pig: .22, hen: .28, dog: .95, cat: .4 };
const STREET_DOG_SPEED = 1.25;

/**
 * Expand the data's rows into animals (pure: no scene). Each: { kind, body, e, n, h (compass
 * radians), scale, behaviour, box, line, group, rand, coat, mode, ... }.
 */
export function expandAnimals(doc) {
  const out = [];
  const name = speciesNames(doc);
  let groupId = 0;
  for (const r of doc?.rows ?? []) {
    if (!name[r[0]] || !KIND_OF[r[0]]) continue;
    for (const A of expandRow(r, name, groupId++)) out.push(A);
  }
  return out;
}

/** The data's species numbers to their names. */
function speciesNames(doc) {
  return Object.fromEntries(Object.entries(doc?.species ?? SPECIES).map(([k, v]) => [v, k]));
}

/** How far (m) a row's animals can start from the row's own point (a box's corner, a line's end). */
function rowExtent(r) { return Math.hypot(r[6], r[7]) / 10; }

/**
 * One row's animals (its flock, herd or one animal), in `group`. Pure and deterministic: the
 * same row expands to the same animals, so the layer can expand a row only while the eye is near
 * it and drop it again when the eye has gone (COST).
 */
export function expandRow(r, name, group) {
  const out = [];
  const [sp, e10, n10, hd, seed, beh, a10, b10, count] = r;
  const species = name[sp];
  const body = KIND_OF[sp];
  if (!species || !body) return out;
  const e = e10 / 10, n = n10 / 10, h = hd * Math.PI / 180, a = a10 / 10, b = b10 / 10;
  for (let i = 0; i < (count || 1); i++) {
    const rand = rng((seed * 7919 + e10 * 31 + n10 * 17 + i * 1013 + sp * 101) | 0);
    const coat = pickCoat(body, rand());
    let scale = species === 'calf' ? CALF_SCALE : 1;
    if (beh === BEHAVIOUR.line && species === 'pig') scale = (b10 || 100) / 100;
    else if (species === 'dog') scale = .82 + rand() * .3;
    else if (species === 'cat') scale = .92 + rand() * .16;
    else if (species === 'hen') scale = .9 + rand() * .2;
    else if (species === 'cow') scale = .94 + rand() * .1;
    const A = {
      species, body, e, n, h, scale, behaviour: beh, group, rand, coat,
      seed: rand(), mode: MODE.stand, gait: 0, timer: rand() * 6, moving: false, tx: e, tn: n,
      y: null, yAt: [NaN, NaN], catchMin: undefined,
    };
    if (beh === BEHAVIOUR.box) {
      A.box = { e, n, h, a, b };
      // spread the flock over its box, deterministically
      const u = (rand() * 2 - 1) * a, v = (rand() * 2 - 1) * b;
      A.e = e + Math.sin(h) * u + Math.cos(h) * v;
      A.n = n + Math.cos(h) * u - Math.sin(h) * v;
      A.h = h + (rand() < .5 ? 0 : Math.PI) + (species === 'cow' || species === 'calf' ? (rand() - .5) * .5 : (rand() - .5) * 6);
    } else if (beh === BEHAVIOUR.line) {
      A.line = { e, n, h, a, s: species === 'pig' ? a / 2 : rand() * a, dir: rand() < .5 ? 1 : -1 };
      const s = A.line.s;
      A.e = e + Math.sin(h) * s; A.n = n + Math.cos(h) * s;
      if (A.line.dir < 0 && species !== 'pig') A.h = h + Math.PI;
    }
    if (A.box && i > 0) {
      // a flock spreads so that no two bodies overlap (a few deterministic tries, then the last)
      const mates = out;
      for (let k = 0; k < 24 && (!inRoom(A) || mates.some((M) => bodiesClash(A, M, .06))); k++) {
        const u = (rand() * 2 - 1) * a, v = (rand() * 2 - 1) * b;
        A.e = e + Math.sin(h) * u + Math.cos(h) * v;
        A.n = n + Math.cos(h) * u - Math.sin(h) * v;
        if (species === 'cow' || species === 'calf') A.h = h + (rand() < .5 ? 0 : Math.PI) + (rand() - .5) * .5;
      }
    }
    out.push(A);
  }
  return out;
}

/** Shortest distance between segments p1-q1 and p2-q2 (2-D). */
function segDist(p1x, p1y, q1x, q1y, p2x, p2y, q2x, q2y) {
  const d1x = q1x - p1x, d1y = q1y - p1y, d2x = q2x - p2x, d2y = q2y - p2y, rx = p1x - p2x, ry = p1y - p2y;
  const a = d1x * d1x + d1y * d1y, e = d2x * d2x + d2y * d2y, f = d2x * rx + d2y * ry;
  let s, t;
  if (a < 1e-9 && e < 1e-9) return Math.hypot(rx, ry);
  if (a < 1e-9) { s = 0; t = Math.min(1, Math.max(0, f / e)); } else {
    const c = d1x * rx + d1y * ry;
    if (e < 1e-9) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else {
      const b = d1x * d2x + d1y * d2y, den = a * e - b * b;
      s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const x = p1x + d1x * s - (p2x + d2x * t), y = p1y + d1y * s - (p2y + d2y * t);
  return Math.hypot(x, y);
}

const FOOT = { cow: [2.45, .78], calf: [1.5, .5], pig: [1.25, .5], hen: [.42, .22], dog: [1.05, .36], cat: [.75, .24] };

/**
 * Whether an animal's body (nose and tail) at (e, n, h) stays in its box's room: the centres' box
 * grown by half a body length along it, and across it by half a length too, except the O'Learys'
 * herd, whose yard (tools/lay_1871_animals.py) is a cow's half-width and a hand wider than its
 * centres' box; a cow there keeps her length along the yard.
 */
export function inRoom(A, e = A.e, n = A.n, h = A.h) {
  const B = A.box;
  if (!B) return true;
  const [L, W] = FOOT[A.species];
  const half = L * A.scale / 2;
  const across = A.species === 'cow' || A.species === 'calf' ? W / 2 + .1 : L / 2;
  const sb = Math.sin(B.h), cb = Math.cos(B.h);
  for (const k of [-1, 1]) {
    const pe = e + Math.sin(h) * half * k - B.e, pn = n + Math.cos(h) * half * k - B.n;
    const u = pe * sb + pn * cb, v = pe * cb - pn * sb;
    if (Math.abs(u) > B.a + L / 2 + 1e-3 || Math.abs(v) > B.b + across + 1e-3) return false;
  }
  return true;
}

/** Whether two animals' bodies (as capsules along their headings) come closer than `gap`. */
export function bodiesClash(A, B, gap = .08, at = null) {
  const [La, Wa] = FOOT[A.species], [Lb, Wb] = FOOT[B.species];
  const ae = at?.e ?? A.e, an = at?.n ?? A.n, ah = at?.h ?? A.h;
  const ha = (La * A.scale - Wa * A.scale) / 2, hb = (Lb * B.scale - Wb * B.scale) / 2;
  const sa = Math.sin(ah), ca = Math.cos(ah), sb = Math.sin(B.h), cb = Math.cos(B.h);
  const d = segDist(ae - sa * ha, an - ca * ha, ae + sa * ha, an + ca * ha, B.e - sb * hb, B.n - cb * hb, B.e + sb * hb, B.n + cb * hb);
  return d < (Wa * A.scale + Wb * B.scale) / 2 + gap;
}

/**
 * How far (m) a point (the visitor's eye, on the ground plan) is from an animal's body, the body a
 * capsule along its heading; negative inside it. `at` places the body elsewhere ({ e, n, h }).
 */
export function eyeGap(A, eye, at = null) {
  const [L, W] = FOOT[A.species];
  const e = at?.e ?? A.e, n = at?.n ?? A.n, h = at?.h ?? A.h;
  const half = (L - W) * A.scale / 2, sh = Math.sin(h), ch = Math.cos(h);
  const along = Math.max(-half, Math.min(half, (eye.e - e) * sh + (eye.n - n) * ch));
  return Math.hypot(eye.e - e - sh * along, eye.n - n - ch * along) - W * A.scale / 2;
}

/** How near (m) the straight walk from an animal's place to (tx, tn) passes a point. */
function walkGap(A, tx, tn, eye) {
  const dx = tx - A.e, dn = tn - A.n, l2 = dx * dx + dn * dn;
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((eye.e - A.e) * dx + (eye.n - A.n) * dn) / l2)) : 0;
  return Math.hypot(eye.e - A.e - dx * t, eye.n - A.n - dn * t);
}

const LIE_AT_NIGHT = new Set(['pig', 'dog', 'cow', 'calf']);

/** Whether an animal of this kind is out (not shut in its shed or coop) at minute `m` of the day. */
export function outAt(species, m, hours) {
  const span = hours?.[species];
  if (!span) return 1;
  const toMin = (s) => { const [h, mm] = s.split(':').map(Number); return h * 60 + mm; };
  const a = toMin(span[0]), b = toMin(span[1]);
  const ramp = 10;
  return Math.min(1, Math.max(0, (m - a) / ramp + 1)) * Math.min(1, Math.max(0, (b - m) / ramp));
}

/**
 * One animal's step: its behaviour over `dt` seconds. `mates` are the others of its group. `eye`
 * ({ e, n }, or null when no visitor stands on the ground near) is kept clear of (T-4628): no goal
 * is chosen within EYE_CLEAR_M of it nor a walk that passes nearer it than the animal stands now, a
 * step that would bring the body inside that clearance (or nearer than it was when the walk began) is not taken, and an animal
 * standing in its room with the eye that close moves off as soon as it finds somewhere to go, or,
 * hemmed in, sidles straight away from it without turning.
 * Pure but for the animal itself.
 */
export function stepAnimal(A, dt, mates, night = false, eye = null) {
  const R = A.rand;
  const gapNow = eye ? eyeGap(A, eye) : Infinity;
  const [, bodyW] = FOOT[A.species];
  const walkClear = EYE_CLEAR_M + bodyW * A.scale / 2;
  const cycle = SHAPES[A.body].gait.cycle_m * (SHAPES[A.body].fit ?? 1) * A.scale;
  if (A.behaviour === BEHAVIOUR.stand) {
    // tethered or sitting: change of pose now and then
    A.timer -= dt;
    if (A.timer <= 0) {
      if (A.species === 'cat') A.mode = night || R() < .45 ? MODE.lie : R() < .7 ? MODE.sit : MODE.stand;
      else if (A.species === 'cow') A.mode = R() < (night ? .7 : .12) ? MODE.lie : MODE.stand;
      A.timer = 25 + R() * 70;
    }
    return;
  }
  const speed = (A.behaviour === BEHAVIOUR.line && A.species === 'dog' ? STREET_DOG_SPEED : SPEED[A.species]) * Math.sqrt(A.scale);
  if (!A.moving) {
    A.timer -= dt;
    // a visitor has walked right up: an animal on its feet in its room does not wait out its rest
    const crowded = gapNow < EYE_CLEAR_M * .8 && A.box && A.mode !== MODE.lie;
    if (crowded) A.timer = Math.min(A.timer, .4);
    if (A.timer > 0) return;
    if (night && LIE_AT_NIGHT.has(A.species) && R() < .8) { A.mode = MODE.lie; A.timer = 60 + R() * 120; return; }
    // choose where next
    if (A.line) {
      const L = A.line;
      let s1 = A.species === 'pig' ? R() * L.a : (L.dir > 0 ? L.a : 0);
      if (A.species !== 'pig') L.dir = -L.dir;
      A.tx = L.e + Math.sin(L.h) * s1; A.tn = L.n + Math.cos(L.h) * s1;
      // not toward a visitor standing on its line: it waits where it is
      if (eye && walkGap(A, A.tx, A.tn, eye) < Math.min(walkClear, walkGap(A, A.e, A.n, eye) - .02)) {
        if (A.species !== 'pig') L.dir = -L.dir;
        A.tx = A.e; A.tn = A.n; A.timer = 1.5 + R() * 3; return;
      }
    } else {
      const B = A.box;
      let ok = false;
      // (one that has just balked at a turn toward the visitor does not try another: it sidles)
      for (let k = 0; k < 5 && !ok && !(crowded && A.balked); k++) {
        const u = (R() * 2 - 1) * B.a, v = (R() * 2 - 1) * B.b;
        const tx = B.e + Math.sin(B.h) * u + Math.cos(B.h) * v, tn = B.n + Math.cos(B.h) * u - Math.sin(B.h) * v;
        const th = Math.atan2(tx - A.e, tn - A.n);
        // the body standing at the goal, facing the way it walked, must clear every mate
        ok = Math.hypot(tx - A.e, tn - A.n) > .15 && inRoom(A, tx, tn, th)
          && !mates.some((M) => M !== A && bodiesClash(A, M, .1, { e: tx, n: tn, h: th }));
        // and clear of the eye, by a walk that goes no nearer it than she stands now
        if (ok && eye) {
          ok = eyeGap(A, eye, { e: tx, n: tn, h: th }) > EYE_CLEAR_M + .3
            && walkGap(A, tx, tn, eye) >= Math.min(walkClear + .3, walkGap(A, A.e, A.n, eye) - .02);
        }
        if (ok) { A.tx = tx; A.tn = tn; }
      }
      if (!ok && crowded) {
        // hemmed in (a turn would swing her into the visitor, or a mate has the way): she sidles
        // straight away from the eye without turning, as far as her room and her mates let her
        let de = A.e - eye.e, dn = A.n - eye.n;
        if (Math.hypot(de, dn) < .05) { de = Math.cos(A.h); dn = -Math.sin(A.h); }
        const l = Math.hypot(de, dn);
        const inWay = new Set();
        // straight away first, then to either side of that, the longest step that is free
        for (const turn of [0, .7, -.7, 1.25, -1.25]) {
          const ce = (de * Math.cos(turn) + dn * Math.sin(turn)) / l, cn = (dn * Math.cos(turn) - de * Math.sin(turn)) / l;
          for (const step of [1.2, .8, .5, .3]) {
            const tx = A.e + ce * step, tn = A.n + cn * step;
            const u = (tx - B.e) * Math.sin(B.h) + (tn - B.n) * Math.cos(B.h), v = (tx - B.e) * Math.cos(B.h) - (tn - B.n) * Math.sin(B.h);
            if (Math.abs(u) > B.a || Math.abs(v) > B.b || !inRoom(A, tx, tn, A.h)) continue;
            if (eyeGap(A, eye, { e: tx, n: tn, h: A.h }) < gapNow + .15) continue;
            const blocking = mates.filter((M) => M !== A && bodiesClash(A, M, .1, { e: tx, n: tn, h: A.h }));
            if (blocking.length) { for (const M of blocking) inWay.add(M); continue; }
            A.tx = tx; A.tn = tn; A.sidle = true; ok = true;
            break;
          }
          if (ok) break;
        }
        // and a mate standing in her only way out is stirred to go somewhere itself
        if (!ok) for (const M of inWay) if (!M.moving && M.mode !== MODE.lie) M.timer = Math.min(M.timer, .6);
      }
      A.balked = false;
      if (!ok) { A.timer = crowded ? .4 : 1 + R() * 4; return; }
    }
    A.moving = true;
    A.mode = MODE.walk;
    // on this walk the body comes no nearer the eye than the clearance, or than it stands now
    A.eyeFloor = Math.min(gapNow, EYE_CLEAR_M) - .03;
    return;
  }
  // walking: turn toward the goal, then go
  const dx = A.tx - A.e, dn = A.tn - A.n, dist = Math.hypot(dx, dn);
  if (dist < .04) {
    A.moving = false;
    A.sidle = false;
    A.mode = A.species === 'pig' && R() < .3 ? MODE.lie : (A.species === 'dog' || A.species === 'cat') && R() < .35 ? (R() < .5 ? MODE.sit : MODE.lie) : MODE.stand;
    const rest = { cow: [8, 40], calf: [6, 25], pig: [6, 30], hen: [.6, 4], dog: [4, 30], cat: [8, 50] }[A.species];
    A.timer = rest[0] + R() * (rest[1] - rest[0]);
    if (A.line && A.species === 'dog') A.timer = 1 + R() * 5;
    return;
  }
  if (A.sidle || (A.line && A.species === 'pig')) {
    // a pig in its pen shuffles forward and back along its trough without turning (no room to),
    // and an animal making way for a visitor steps aside as it stands
    const go = Math.min(dist, speed * dt * (A.sidle ? 1 : .6));
    const fwd = (dx * Math.sin(A.h) + dn * Math.cos(A.h)) >= 0 ? 1 : -1;
    const at = { e: A.e + dx / dist * go, n: A.n + dn / dist * go, h: A.h };
    if (eye) {
      const g = eyeGap(A, eye, at);
      if (g < (A.eyeFloor ?? EYE_CLEAR_M)) { A.moving = false; A.sidle = false; A.mode = MODE.stand; A.timer = 1 + R() * 3; return; }
    }
    if (A.sidle && mates.some((M) => M !== A && bodiesClash(A, M, .05, at))) {
      A.moving = false; A.sidle = false; A.mode = MODE.stand; A.timer = .4; return;
    }
    A.e = at.e; A.n = at.n;
    A.gait += fwd * go / cycle;
    return;
  }
  const want = Math.atan2(dx, dn);
  let turn = ((want - A.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const rate = { cow: .7, calf: .9, pig: 1.2, hen: 4, dog: 2.6, cat: 2.2 }[A.species];
  const dh = Math.max(-rate * dt, Math.min(rate * dt, turn));
  const nh = A.h + dh;
  // a wide turn is made standing, stepping round (so a dog on the walk keeps to its planks)
  const go = Math.abs(turn) < .5 ? Math.min(dist, speed * dt) * Math.cos(turn) : 0;
  const ne = A.e + Math.sin(nh) * go, nn = A.n + Math.cos(nh) * go;
  // a box keeps its animals' centres in it; a mate in the way stops the step
  if (A.box) {
    const B = A.box, u = (ne - B.e) * Math.sin(B.h) + (nn - B.n) * Math.cos(B.h), v = (ne - B.e) * Math.cos(B.h) - (nn - B.n) * Math.sin(B.h);
    if (Math.abs(u) > B.a + 1e-3 || Math.abs(v) > B.b + 1e-3 || !inRoom(A, ne, nn, nh)) {
      A.moving = false; A.mode = MODE.stand; A.timer = .5; return;
    }
  }
  if (mates.some((M) => M !== A && bodiesClash(A, M, .05, { e: ne, n: nn, h: nh }))) {
    A.moving = false; A.mode = MODE.stand; A.timer = .8 + R() * 2; return;
  }
  // nor a step, or a turn of the head, toward a visitor's eye inside its clearance
  if (eye) {
    const g = eyeGap(A, eye, { e: ne, n: nn, h: nh });
    if (g < (A.eyeFloor ?? EYE_CLEAR_M)) { A.moving = false; A.balked = true; A.mode = MODE.stand; A.timer = .6 + R() * 1.5; return; }
  }
  A.h = nh; A.e = ne; A.n = nn;
  A.gait += go > 0 ? go / cycle : Math.abs(dh) * .35;
}

// ------------------------------------------------------------------------------------------
// The layer.

/** The most triangles the layer can draw at a detail (bodies at their caps, and their shadows). */
export function budget(detail = 'full', geometries = null) {
  const caps = CAPS[detail] ?? CAPS.full;
  let tris = 0, shadows = 0;
  for (const kind of KINDS) {
    for (const level of ['near', 'far']) {
      const g = geometries?.[kind]?.[level] ?? animalGeometry(kind, level);
      tris += triangles(g) * caps[level][kind];
      shadows += caps[level][kind];
      if (!geometries) g.dispose();
    }
  }
  return { triangles: tris + shadows * SHADOW_SEGS, drawCalls: KINDS.length * 2 + 1, bodies: tris, shadows };
}
const SHADOW_SEGS = 10;

function shadowTexture() {
  const N = 32, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot((x + .5) / N * 2 - 1, (y + .5) / N * 2 - 1);
    const a = Math.max(0, 1 - r) ** 1.6;
    const i = (y * N + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 0; data[i + 3] = Math.round(a * 255);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.needsUpdate = true;
  return t;
}

export async function createTownAnimals1871({ dataBase = null, doc = null, terrain = null, floorAt = null, detail = 'full',
  problems = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'town-animals-1871';
  const stats = { animals: 0, rows: 0, expanded: 0, active: 0, drawn: 0, near: 0, far: 0, drawCalls: 0, triangles: 0, deals: 0, gone: 0 };
  const inert = { group, stats, setDetail() {}, setFire() {}, setHour() {}, update() {} };
  if (!doc) {
    if (!dataBase) return inert;
    try {
      const r = await fetch(new URL('lots/1871.animals.json', dataBase));
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      doc = await r.json();
    } catch (err) {
      problems.push(`town animals 1871: ${err.message} — no animals are drawn`);
      return inert;
    }
  }
  const hours = doc.hours ?? {};
  // The rows stay packed, indexed by the cell of their own point; a cell's animals are expanded
  // when the eye comes within reach of it and dropped when it has gone DROP_M past that (a
  // released cell's animals start again where the data lays them, far out of sight). 17,296
  // animals expanded at once held ~12 MB of heap that a phone does not have.
  const name = speciesNames(doc);
  const rows = (doc.rows ?? []).filter((r) => name[r[0]] && KIND_OF[r[0]]);
  const packed = new Int32Array(rows.length * ROW_LEN);
  const cells = new Map();
  stats.rows = doc.rows?.length ?? 0;
  rows.forEach((r, i) => {
    for (let k = 0; k < ROW_LEN; k++) packed[i * ROW_LEN + k] = r[k] | 0;
    stats.animals += r[8] || 1;
    const ce = Math.floor(r[1] / 10 / CELL_M), cn = Math.floor(r[2] / 10 / CELL_M), key = `${ce},${cn}`;
    let c = cells.get(key);
    if (!c) cells.set(key, c = { e: (ce + .5) * CELL_M, n: (cn + .5) * CELL_M, slack: 0, rows: [], list: null });
    c.rows.push(i);
    c.slack = Math.max(c.slack, rowExtent(r));
  });
  doc = null;
  const cellList = [...cells.values()];
  const live = new Set();
  const expand = (c) => {
    c.list = [];
    for (const i of c.rows) {
      const flock = expandRow(packed.subarray(i * ROW_LEN, (i + 1) * ROW_LEN), name, i);
      for (const A of flock) { A.mates = flock; c.list.push(A); }
    }
    live.add(c);
  };
  const release = (c) => { c.list = null; live.delete(c); };
  const ground = (e, n) => {
    const f = floorAt?.(e, n);
    if (Number.isFinite(f)) return f;
    const t = terrain?.surfaceHeight?.(e, n);
    return Number.isFinite(t) ? t : 3.2;
  };

  // ---- meshes ---------------------------------------------------------------------------------
  const shared = { time: { value: 0 } };
  const meshes = {};
  const geometries = {};
  let level = REACH[detail] ? detail : 'full';
  const capOf = (kind, lv) => CAPS[level][lv][kind];
  const maxCap = (kind, lv) => Math.max(...Object.values(CAPS).map((c) => c[lv][kind]));
  for (const kind of KINDS) {
    meshes[kind] = {};
    geometries[kind] = {};
    for (const lv of ['near', 'far']) {
      const g = animalGeometry(kind, lv);
      const cap = maxCap(kind, lv);
      const add = (name, size) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
        return a;
      };
      const attrs = { anim: add('aAnim', 4), coat: add('aCoat', 4), base: add('aBase', 3) };
      const mesh = new THREE.InstancedMesh(g, rigMaterial(kind, lv, shared), cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.name = `town-animals-${kind}-${lv}`;
      mesh.userData.attrs = attrs;
      group.add(mesh);
      meshes[kind][lv] = mesh;
      geometries[kind][lv] = g;
    }
  }
  const shadowCap = Object.values(CAPS).reduce((m, c) => Math.max(m, KINDS.reduce((s, k) => s + c.near[k] + c.far[k], 0)), 0);
  const shadowGeo = new THREE.CircleGeometry(.5, SHADOW_SEGS).rotateX(-Math.PI / 2);
  const shadowFade = new THREE.InstancedBufferAttribute(new Float32Array(shadowCap), 1).setUsage(THREE.DynamicDrawUsage);
  shadowGeo.setAttribute('aFade', shadowFade);
  const shadowMat = new THREE.MeshBasicMaterial({ name: 'town-animals-shadow', color: 0x000000, alphaMap: shadowTexture(), transparent: true,
    opacity: .38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  shadowMat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float aFade;\nvarying float vTaShadow;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTaShadow = aFade;');
    shader.fragmentShader = 'varying float vTaShadow;\n' + shader.fragmentShader
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vTaShadow;');
  };
  shadowMat.customProgramCacheKey = () => 'town-animals-shadow';
  const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, shadowCap);
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadows.count = 0;
  shadows.frustumCulled = false;
  shadows.renderOrder = 3;
  shadows.name = 'town-animals-shadow';
  group.add(shadows);

  // ---- state ----------------------------------------------------------------------------------
  let active = [];
  let lastE = NaN, lastN = NaN;
  let minute = 12 * 60;
  let fire = null;
  let clock = 0;
  const reachOf = (A) => {
    const R = REACH[level];
    return A.body === 'hen' ? [R.henNear, R.henFar] : [R.near, R.far];
  };

  function deal(e, n) {
    stats.deals++;
    const far = REACH[level].far + CELL_M * .72 + 10;
    active = [];
    for (const c of live) {
      const d = Math.max(Math.abs(c.e - e), Math.abs(c.n - n)) - c.slack;
      if (d > far + DROP_M) release(c);
    }
    for (const c of cellList) {
      if (Math.abs(c.e - e) > far + c.slack || Math.abs(c.n - n) > far + c.slack) continue;
      if (!c.list) expand(c);
      for (const A of c.list) active.push(A);
    }
    stats.expanded = 0;
    for (const c of live) stats.expanded += c.list.length;
    lastE = e; lastN = n;
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0);
  const counts = {};
  const order = [];

  function update(dt, camera) {
    if (!camera) return;
    dt = Math.min(Math.max(dt || 0, 0), .1);
    clock += dt;
    shared.time.value = clock;
    const ce = camera.position.x, cn = -camera.position.z;
    if (!(Math.hypot(ce - lastE, cn - lastN) < REDEAL_M)) deal(ce, cn);
    const night = minute < 5 * 60 + 30 || minute > 19 * 60 + 30;
    const eye = { e: ce, n: cn }, eyeY = camera.position.y;
    // the step, for the animals in reach
    order.length = 0;
    for (const A of active) {
      const [, farM] = reachOf(A);
      const d = Math.hypot(A.e - ce, A.n - cn);
      if (d > farM + 2) continue;
      let vis = outAt(A.species, minute, hours);
      if (fire && vis > 0) {
        if (A.catchMin === undefined) {
          const v = fire.catchMinute?.(A.e, A.n);
          A.catchMin = v === null || !Number.isFinite(v) ? Infinity : v;
        }
        const fm = fire.minute;
        if (Number.isFinite(fm)) vis *= Math.min(1, Math.max(0, (A.catchMin - 8 - fm) / 4));
      }
      if (vis <= 0) continue;
      // a visitor on the ground within a few metres is kept clear of (an eye in the air is not one)
      const visitor = d < 8 && (A.y === null || eyeY - A.y < EYE_HIGH_M);
      if (dt > 0) stepAnimal(A, dt, A.mates, night, visitor ? eye : null);
      order.push([d, A, vis, visitor]);
    }
    order.sort((a, b) => a[0] - b[0]);
    for (const kind of KINDS) counts[kind] = { near: 0, far: 0 };
    let sh = 0, tris = 0;
    for (const [d, A, vis0, visitor] of order) {
      // one that could not get out of the way (tethered, lying, penned) is never seen from inside:
      // it dissolves as the eye comes into its body
      const vis = visitor ? vis0 * Math.min(1, Math.max(0, eyeGap(A, eye) / .25)) : vis0;
      if (vis <= 0) continue;
      const [nearM, farM] = reachOf(A);
      // near body to nearM, cross-fading to the far body over BAND_M; the far body fades out over OUTER_M
      const wNear = Math.min(1, Math.max(0, (nearM - d) / BAND_M + .5));
      const outer = Math.min(1, Math.max(0, (farM - d) / OUTER_M));
      const kind = A.body;
      const c = counts[kind];
      let fNear = wNear * vis, fFar = (1 - wNear) * outer * vis;
      // T-4948: near and far cover disjoint dither samples. Transfer a capped
      // body's share to its partner, without extending the near range.
      if (fNear > 0 && c.near >= capOf(kind, 'near')) { fFar += fNear; fNear = 0; }
      if (fFar > 0 && c.far >= capOf(kind, 'far')) {
        if (fNear > 0) fNear += fFar;
        fFar = 0;
      }
      if (fNear <= 0 && fFar <= 0) continue;
      // the ground under it, again when it has moved
      if (A.y === null || Math.hypot(A.e - A.yAt[0], A.n - A.yAt[1]) > .3) { A.y = ground(A.e, A.n); A.yAt = [A.e, A.n]; }
      const sc = A.scale;
      q.setFromAxisAngle(yAxis, Math.PI - A.h);
      m4.compose(p3.set(A.e, A.y, -A.n), q, s3.set(sc, sc, sc));
      for (const [lv, f] of [['near', fNear], ['far', fFar]]) {
        if (f <= 0) continue;
        const mesh = meshes[kind][lv], i = c[lv]++;
        mesh.setMatrixAt(i, m4);
        const at = mesh.userData.attrs;
        at.anim.setXYZW(i, A.seed, A.mode, A.gait, f);
        at.coat.setXYZW(i, A.coat[1][0], A.coat[1][1], A.coat[1][2], A.coat[2]);
        at.base.setXYZ(i, A.coat[0][0], A.coat[0][1], A.coat[0][2]);
        tris += triangles(geometries[kind][lv]);
      }
      if (sh < shadowCap) {
        const [L, W] = FOOT[A.species];
        const lying = A.mode === MODE.lie ? 1.15 : 1;
        m4.compose(p3.set(A.e, A.y + .02, -A.n), q, s3.set(W * sc * 1.5 * lying, 1, L * sc * .95));
        shadows.setMatrixAt(sh, m4);
        shadowFade.setX(sh, fNear + fFar);
        sh++;
      }
    }
    let drawn = 0, draws = 0;
    for (const kind of KINDS) for (const lv of ['near', 'far']) {
      const mesh = meshes[kind][lv], n = counts[kind][lv];
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) {
        draws++;
        drawn += n;
        mesh.instanceMatrix.needsUpdate = true;
        const at = mesh.userData.attrs;
        at.anim.needsUpdate = at.coat.needsUpdate = at.base.needsUpdate = true;
      }
    }
    shadows.count = sh;
    shadows.visible = sh > 0;
    if (sh) { shadows.instanceMatrix.needsUpdate = true; shadowFade.needsUpdate = true; draws++; }
    stats.active = order.length;
    stats.drawn = drawn;
    stats.near = KINDS.reduce((s, k) => s + counts[k].near, 0);
    stats.far = KINDS.reduce((s, k) => s + counts[k].far, 0);
    stats.drawCalls = draws;
    stats.triangles = tris + sh * SHADOW_SEGS;
  }

  return {
    group, stats,
    /** 'full' | 'balanced' | 'light': the reaches and caps. */
    setDetail(d) { if (REACH[d] && d !== level) { level = d; lastE = NaN; } },
    /** The hour in force, 'HH:MM' (cows and hens are shut in from dusk to dawn). */
    setHour(hhmm) {
      const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? ''));
      if (m) minute = Math.min(DAY_MIN - 1, +m[1] * 60 + +m[2]);
    },
    /** city-fire.js's engine, or null: an animal is gone from a lot the fire has reached. */
    setFire(engine) { fire = engine ?? null; if (!fire) for (const c of live) for (const A of c.list) A.catchMin = undefined; },
    update,
    budget: (d = level) => budget(d, geometries),
    dispose() {
      for (const kind of KINDS) for (const lv of ['near', 'far']) { meshes[kind][lv].geometry.dispose(); meshes[kind][lv].material.dispose(); }
      shadowGeo.dispose(); shadowMat.alphaMap?.dispose(); shadowMat.dispose();
      group.removeFromParent();
    },
  };
}
