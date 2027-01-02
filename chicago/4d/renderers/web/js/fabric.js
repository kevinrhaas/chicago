// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Cloth for the portable humans' plain-coloured garments (T-2804).
 *
 * Kevin, 2026-11-05, of Hans on his brougham: "his clothing has no texture or
 * anything". The exported garments are flat base colours, and 1904's phone
 * memory is at its ceiling, so this adds NO texture: a shader patch
 * that reads the garment's own bind-pose position and draws, at the surface:
 *
 *  - the weave: a 2/2 twill's diagonal wales on wool and on the trousers'
 *    cloth, a plain over-under on linen; a coarse cloth's pitch, faded out by
 *    its screen-space rate before it can alias, so it shows only up close;
 *    linen's slubs, thick places in its thread, as faint streaks;
 *  - heathering: the uneven take-up of dye in spun yarn, a three-octave
 *    value noise of a few percent of the colour;
 *  - wear: a slightly shinier, slightly greyer cloth where it is rubbed
 *    smooth, and soft rumples at the scale of a hand;
 *  - a cloth's sheen: a little more light at grazing angles.
 *
 * The weave and the rumples tip the shading normal (no geometry changes),
 * so the folds of the seated clip catch light like cloth.
 * Everything is a reconstructed authoring choice; no surviving garment or
 * photograph of these people's clothes is claimed (liberty L-driven-town-circuits-2804).
 *
 * T-3553 (finery): the owner, 2026-11-14, of the Prairie Avenue ladies: *"when i see shows like
 * gilded age they are very fancy and lots of details and you don't have that ... give the women
 * some variation in their clothing appearance"*. A garment may also carry, in the same program:
 *
 *  - a woven or printed PATTERN: stripe, check, dot, sprig (a calico's small flower), damask
 *    (a tonal figure in the weave), plaid or pin stripe, and for men's suitings (T-3553, 2026-11-29)
 *    herringbone and windowpane, in a second colour, run round the body
 *    so a skirt's stripes fall down its gores; faded to its mean colour before it can alias;
 *  - up to four TRIMS laid round the garment at a height: a ribbon or velvet band, a band of lace
 *    (openwork net and scalloped edge over a shadowed underlayer), soutache braid in scrolls,
 *    pin tucks, jet beading, a gathered flounce, embroidered sprays;
 *  - SILK (a smoother, shinier surface with more sheen) or VELVET (a dark face, a bright rim).
 *
 * The person's numbers are set by human-finery.js on their own material clone (`chiFinery` in
 * its userData) before it is patched. All zeros draw the plain cloth exactly as before.
 *
 * T-4309 (People H24, the owner 2026-12-24: "make everyone photo perfect"): LEATHER and SILK. A
 * boot, a shoe, a belt and a deerskin legging were drawn as the export left them, one smooth
 * colour: black boots a plastic with one white blob of light, brown ones and every moccasin a
 * clay. In the same program (uniforms, never code) a hide now has its own surface (HIDES): no
 * weave; the pebble of its grain; a shine that is uneven, bright on a blacked toe cap and heel,
 * dull and creased across the vamp where the foot bends and round the ankle, knocked off in
 * scuffs at the toe; a brain-tanned deerskin's matt nap, lying lighter and darker as it was last
 * brushed. And a silk (a dress the record calls silk, a tie, a top hat's plush) answers the sun
 * with a brighter highlight than any wool or cotton (`lustre`), so it moves as the light does.
 *
 * Per-cloth differences are UNIFORMS, never code, so every cloth compiles
 * one program (see wall-relief.js on three's program cache). The cache key
 * names the chain, as confidence.js requires of a hook it chains beneath.
 */
import * as THREE from 'three';

/** Cloth by the garment material's name, as the portable-human exports name them. */
export const CLOTHS = Object.freeze({
  // pitch_m: one repeat of the weave; weave/heather/rumple: strengths; twill: 1 diagonal, 0 plain.
  // T-3553 round 8 (the owner, 2026-11-26: "The surface of their jackets also needs some work so it
  // is finer"): a suiting's twill is a fine thing, its wales a couple of millimetres apart, not the
  // centimetre that read as a coarse zigzag on every coat; linen's weave finer with it.
  // T-4309 round 10: a wool's halo a little brighter (sheen .22 to .25): once the twill stopped
  // aliasing (FILTER) part of what told a wool coat from a cotton drill at equal albedo was gone.
  // T-4309 round 11 (the owner's MacBook check, 2026-12-27: wavy bands across wool, cotton and silk,
  // the same spacing on Metal at 1x and 2x, in software and with shadows off): the weave was still
  // a coarse cloth's. A 2.4 mm repeat is a 1.7 mm wale, 3.6 pixels a cycle at the materials sheet's
  // coat view (1.1 m, 22 degrees, 1000 pixels high): drawn at 0.65 of its weight, its relief tipping
  // the normal up to 0.9 radian, a dark line every 3.6 pixels that any smaller copy of the picture
  // (the review's 960-pixel previews, the Mac's 900-pixel montage cells) folds into bands
  // (tools/test_fabric_weave_lay.mjs). A worsted suiting's wales are under a millimetre apart, a
  // drill's about one, a linen's threads half a millimetre: wool .001 (a 0.71 mm wale), cotton
  // .0014, linen .0011. Relief by tilt now, not height (WEAVE). With the wale too fine to see, what
  // had told a wool from a cotton drill and a felt at equal albedo was mostly that coarse line; a
  // worsted's smooth, combed face has a soft lustre that a drill and a felt's nap lack, so a wool
  // is held at roughness .74 at most (rough_to; the exports leave it at .86, a felt's).
  wool: Object.freeze({ pitch_m: .001, weave: .8, heather: .12, rumple: 1, sheen: .25, twill: 1, rough_to: .74 }),
  // T-4309 (H24): a cotton drill's smooth, flat fibres show little of a wool's halo edge-on; at .16
  // the two read alike under one moving light (tools/test_fabric_swatches.mjs), so cotton .04,
  // wool .22, felt's nap .55.
  cotton_twill: Object.freeze({ pitch_m: .0014, weave: .8, heather: .1, rumple: 1, sheen: .04, twill: 1 }),
  linen: Object.freeze({ pitch_m: .0011, weave: .5, heather: .06, rumple: .8, sheen: .1, twill: 0 }),
});
/**
 * T-4309 round 11: how strongly the weave draws. `tilt`: the most a full-strength wale (weave 1) tips
 * the shading normal, in radians, whatever its pitch (the relief's height is a share of its pitch,
 * so a finer cloth is no steeper); a wool's or drill's wale (weave .8, a twill's .75) .096 rad, its
 * second harmonic .067 more, where it was .89 and .62 (a 0.24 mm relief over a 1.7 mm wale, not the
 * third of a radian FILTER's note supposed). `tint`: its share of the colour, a wool's 2.1 % where
 * it was 4.2 %. Values, not a program.
 */
export const WEAVE = Object.freeze({ tilt: .16, tint: .035 });
/**
 * T-3553 round 8 (the owner, 2026-11-26: "their hats men and women need a material update"): a
 * hat is no garment's cloth, and every hat, modelled or made (human-hats.js), was drawn as one
 * smooth enamel, a rubber dome. Its own surfaces, in the same program (uniforms, never code):
 *
 *   felt    a derby's, a round hat's, a lady's: no weave, a fine mottle of its fibres, a firm
 *           shape (little rumple) and the soft pale halo felt's nap shows edge-on; never glossy;
 *   plush   a silk top hat's (and a toque's silk or velvet): smooth, glossy, a strong halo;
 *   straw   a boater's, a sailor's: a plaited braid read as a coarse plain weave, its straws'
 *           uneven colour;
 *   ribbon  a hat's band: a grosgrain's fine ribs, a little sheen.
 *
 * `rough` is the least roughness the surface is drawn with (felt is never shiny). Reconstructed,
 * as the cloths are (liberty L-drape-3553, round 8).
 */
export const HATS = Object.freeze({
  felt: Object.freeze({ pitch_m: .0012, weave: 0, heather: .08, rumple: .3, sheen: .55, twill: 0, rough: .86 }),
  plush: Object.freeze({ pitch_m: .0012, weave: 0, heather: .03, rumple: .12, sheen: .8, twill: 0, rough: .34, lustre: 1.2 }),
  // T-4309 round 11: a plait's and a grosgrain's ribs stand prouder than a cloth's weave (WEAVE.tilt)
  straw: Object.freeze({ pitch_m: .003, weave: 1.1, heather: .22, rumple: .35, sheen: .12, twill: 0, rough: .7, tilt: .6 }),
  ribbon: Object.freeze({ pitch_m: .0009, weave: .9, heather: .03, rumple: .15, sheen: .3, twill: 0, rough: .55, tilt: .5 }),
});
export function hatFor(name) {
  if (!/^headwear__/.test(name) || /plume|feather/.test(name)) return null;
  if (/band|ribbon/.test(name)) return HATS.ribbon;
  if (/straw|boater|sailor/.test(name)) return HATS.straw;
  if (/silk|plush|toque|top_hat/.test(name)) return HATS.plush;
  if (/linen|cotton|maid_cap|head_cloth|handkerchief/.test(name)) return CLOTHS.linen;
  if (/tuque|knit|wool/.test(name)) return CLOTHS.wool;
  return HATS.felt;
}
/** T-3553 (men's ties, the owner 2026-11-29: "vary the tie patterns"): a man's silk at his neck
 * (a four-in-hand, a stock or cravat, a frock coat's lapel facings), a fine-ribbed silk, so the
 * figure a tie is dealt (human-menswear.js) is drawn on it as on any cloth; a neckerchief a cotton. */
export const NECK_SILK = Object.freeze({ pitch_m: .0006, weave: .5, heather: .03, rumple: .4, sheen: .3, twill: 1, lustre: 1.6 });
/**
 * T-4309 (H24): a silk the record names (WORN below): a dress silk's fine plain weave, hardly any
 * heather (a reeled thread takes its dye evenly), crisp small rumples, and its lustre. `rough_to`
 * is the most roughness it is drawn with (a silk is never as matt as the cotton its body's
 * material was exported as). A garment's finery `silk` (human-finery.js) is the same answer by
 * degrees, on any cloth. Reconstructed (liberty L-drape-3553). T-4309 round 11: a reeled silk's
 * threads are a tenth of a millimetre; its weave .0004 (a 0.28 mm diagonal), a tie's .0006, so
 * neither draws lines at any range the town or the review sees (was .0007 and .0009).
 */
export const SILK = Object.freeze({ pitch_m: .0004, weave: .35, heather: .025, rumple: .7, sheen: .26, twill: 0, lustre: 1, rough_to: .6 });
/** How much brighter than a wool's a full finery silk's highlight is drawn (by its `silk`, 0..1). */
export const FINERY_LUSTRE = 2.2;
/**
 * T-4309 round 12 (the round-11 review of Mrs. Armour's bodice: "the silk looks like plastic or
 * latex rather than silk", materials/silk.jpg): a silk drew as a smooth body with a broad white
 * highlight, which is what a plastic or a rubber is. Two things tell a silk from them:
 *   tint    its highlight is its own colour (light runs into the smooth, clear filament and comes
 *           back dyed), where a plastic's is white: the direct and the sky's highlight are drawn
 *           tinted by this share of the colour's hue (the colour over its largest channel, so a
 *           black or grey silk keeps a white highlight, as it does) at full silk;
 *   along, athwart  its highlight is drawn out across its thread where a plastic's is round: the
 *           sun's lobe (GGX) reshaped anisotropically, its width `along` the warp (the body's own
 *           up, carried through the skin) and `athwart` it as shares of the cloth's own (their
 *           product 1, so the peak is the plastic's: brighter it is not, only shaped as silk's).
 * `finery` scales a finery silk's degree (human-finery.js) to both. Its heather falls with its silk
 * (`heather`): a reeled thread takes its dye evenly. (Crisp noise creases were tried in round 12's
 * first two picture runs and drawn as wet worms over the bodice; they are not drawn.) Values, not a
 * program.
 */
// Batch review (round 12, people review run 52173947603): the tinted, drawn-out highlight drew Mrs.
// Armour's silk with stronger streaks and Mr. Glessner's black silk lapel as a broad pale wash, so
// both are set back to a plastic's (tint 0, along and athwart 1: three's own round lobe). The lobe's
// code stays, so a later round can try smaller values against a picture.
export const SILK_LOOK = Object.freeze({ tint: 0, finery: 1.6, heather: .75, along: 1, athwart: 1 });
/**
 * T-4309 round 13 (round 12's independent review: "the silk still reads as plastic", materials/silk.jpg,
 * Mrs. Armour's bodice): not its highlight's colour or shape this time (round 12, taken back), but
 * how much of it there is and what it lies on. A plastic or a latex is one smooth coat over a
 * dull body: a bright, clean highlight several times the body's light. A woven silk's light comes
 * back from its threads: less of a mirror, broken along the thread, and the rest as a glow in the
 * cloth's own colour where the sun falls nearly mirrored. Uniforms (chiSilkLook), the same program:
 *   lustre  how much brighter a full finery silk's highlight is than a wool's (was FINERY_LUSTRE 2.2);
 *   rough   the share of its roughness a full finery silk loses (was .6);
 *   glow    the sun's glow in the cloth's own colour, a broad lobe about the mirror direction, as a
 *           share of its diffuse light there, at a full dress silk (chiSilkDeg);
 *   grain   the highlight broken by its threads: a streak noise along the warp (the bind pose's up),
 *           `grain_mm` across and `grain_along_mm` along, its depth (0..1) at a full dress silk.
 * A dress silk's degree (chiSilkDeg) is its finery silk, or 1 for a silk the record names (SILK);
 * a tie's, a stock's or a lapel facing's silk (NECK_SILK) is 0: none of this is drawn on them.
 */
export const SILK_SHEEN = Object.freeze({ lustre: .9, rough: .3, glow: .8, grain: .6, grain_mm: 4, grain_along_mm: 40 });
/**
 * T-4309 round 9 (an independent reviewer, 2026-12-26: "Silk yoke shows glossy black holes"): jet
 * beading's bead. The trim drew its beads in cells a fifth of the band's half-width along and half
 * of it across, so the bead grew with the band: Mrs. Armour's 13 cm bodice yoke of jet wore glossy
 * black beads 17 by 20 mm (tools/test_figure_shadow_acne.mjs part 3), her hem 5 by 6 mm, her skirt's
 * hem 7 by 8 mm. Embroidered jet is a bead of a few millimetres. `pitch_m`: one bead's cell (the
 * bead is about 0.6 of it, 3.7 mm), the same on every band; `cover`: the share of a cell a bead
 * covers, what the beading fades to once a cell is under about three pixels. Reconstructed (liberty L-drape-3553).
 */
export const JET = Object.freeze({
  pitch_m: .006, cover: .3,
  // T-4309 round 11: a bead raised, not a hole (fabric.js, its jet). `ground` the cloth between the
  // beads (was 0.6, which with black beads read as a perforated sheet); `sky` the sky's reflection
  // added to its upper half; `glint` the sun's point near its crown; `shadow` the darkening of its
  // shadow on the cloth under it. `*_mean`: each part's mean over a cell, what it fades to
  // (tools/test_fabric_weave_lay.mjs measures them).
  ground: .9, sky: .12, glint: .5, shadow: .45, sky_mean: .212, glint_mean: .038, shade_mean: .22,
});
/**
 * T-4309 round 11 (the owner's MacBook check, 2026-12-27: John's pinstripes zigzag on the lapels;
 * the round-10 review: they ran as rings round the sleeves): which way a garment's pattern lies.
 * The pattern was laid by arc round the body's upright axis, so its stripes fall down a coat's
 * front and a skirt's gores; but the bind pose holds the arms out level along x, so round that axis
 * a sleeve's stripes ran round the arm, and a lapel's face, turned nearly square to the way round,
 * took the stripes at a different slant on every facet.
 *   lapel     a lapel or a revers by its mesh's name: it wears a twin of its garment's material
 *             (one program; layPatterns) with its own way across and along (lapelLay);
 *   armFloor  the least shoulder |x| (bind units) the sleeve is laid from, whatever the rig says
 *             (one body's upperarm bone stands at 0.07, inside its chest);
 *   armReach  how far from the arm's line (units a metre) a point is the sleeve's.
 * T-4309 round 13 (round 12's review: "stripe kinks still show", materials/wool.jpg; chiFinOpt):
 *   seam      where a sleeve's lay meets the body's (the plane at the shoulder's |x|, near the arm's
 *             line), the stripes break as at a set-in sleeve's seam; that break is drawn as the seam
 *             it stands for, a sunk line this deep (0..1) about 1.5 mm wide, not left a bare kink;
 *   edge      a face that turns along the stripes' own way across (a lapel's or a collar's cut edge,
 *             the wall of its notch, a fold turned square to the cloth's face) shows the stripes
 *             drawn out into long bars at a slant; past this share (|n . across|) they fade to their
 *             mean there, as a cloth's thickness shows no stripe (0: off);
 *   fold      the lay is flat (a lapel's) or round an axis (the body's, a sleeve's), but the mesh
 *             folds over on itself at a notch, a gorge and a roll (wool-r13-lapel-pieces: the facing
 *             turns under the collar there), and a stripe followed the fold across, a Z of stripe at
 *             each notch; where the cloth's face turns faster than this (radians a pixel, its bind
 *             normal's fwidth) the stripes fade to their mean, ending at the fold and going on past
 *             it as cloth folded over would show them (0: off).
 * Round 13's picture run 2 (52220657005, materials/wool-r13-lapel*, wool-r13-coat*): the seam reads
 * as a set-in sleeve's seam where the raw break showed; edge (.5) and fold (.015 to .06) changed
 * nothing to see, the notch's Z among it, so both are left off. (The notch's Z was the lapels'
 * skinning, not their lay: human-trim.js CHEST_HELD, T-4732.)
 * T-4732 (round 13's review: the new seam "sits a little low"; T-4309's ticket: the seam at the
 * shoulder line):
 *   lean      the seam's plane leans in over the arm's line: above it, the seam stands this much
 *             nearer the neck for each unit up (|x| - arm.x + lean * (y - arm.y) = 0), so it crosses
 *             the top of the shoulder where its slope turns down into the arm (the shoulder point,
 *             some 25 mm in from the upperarm joint on John's coat), as a tailored sleeve's head is
 *             set; at and below the arm's line (the armpit, the underarm) the plane is as it was.
 * T-4732 round 15 (round 14's review, materials/wool-r14-lapel: "the stripes just right of the
 * right-hand notch bend in sharp stepped chevrons across the upper chest"; wool-r14-shoulder-yaw60):
 *   down      the body's pattern is laid with the arms down, as a coat is cut and worn, not in the
 *             bind pose that holds them out level. The chest beside the armhole carries some of the
 *             upper arm (a third to a half of it, 30 to 60 mm in from the armhole on John's coat),
 *             so bringing the arm down moves each of its points by a different share of the arm's
 *             sweep; the stripes, laid straight in the bind pose, came out bent at every triangle's
 *             edge, a step a triangle (tools/test_fabric_t4732_chest_lay.mjs draws it in Node).
 *             Each patterned garment's points are placed once as they stand with each upper arm
 *             swung down this many degrees from level about the body's forward axis, the arm's
 *             bones with it, the rest of the rig at its bind (`chiLayPos`, layDown), and the body's
 *             stripes are laid round the body there; the sleeve's lay, its seam and a lapel's stay
 *             on the bind pose. 78: John's idle clip at its first frame (the upper arm 78 degrees
 *             below level, straight down the side). Levels past LAYDOWN_LODS, and garments with no
 *             weight on an arm, lay as before (no new points).
 *   pit       but the side below the armhole keeps its bind: there the arm's weight, swung down,
 *             folds the cloth in on itself (linear blend's collapse under the arm, some 70 mm inward
 *             on John's coat), and stripes laid on the fold crossed the front crease in a bright
 *             zigzag (round 15's first picture run: wool-r14-shoulder-yaw60/yawm60, side-yaw90). In
 *             shares of the upperarm joint's reach from the middle (|x|): faded in from [0] to [1]
 *             below the joint's height, and from [2] to [3] out toward the side (John's coat: 40 to
 *             100 mm below, 150 to 190 mm out).
 *   figured   the pattern kinds (human-finery.js PATTERNS: dot 3, sprig 4, damask 5) whose figures are
 *             printed or woven on the cloth and go with it, and so stay laid on the bind pose: laid
 *             again round the arms-down body, a figure on the upper chest beside the neckline, where
 *             the arm's weight swung down moves the cloth 12 to 30 mm, came out drawn out to twice its
 *             height (round 15's second picture run, materials/cotton: a sprig on Kate Ryan's bodice
 *             below the collar a vertical streak; tools/test_fabric_t4732_chest_lay.mjs part 4). Only
 *             the lines (stripes, checks, plaids, pinstripes, herringbone, windowpane) are laid arms down.
 */
export const LAY = Object.freeze({ lapel: /(^|_)(lapels?|revers)(_|$)/, armFloor: .17, armReach: .14, seam: .8, edge: 0, fold: 0, lean: .45, down: 78, pit: Object.freeze([.2, .5, .73, .93]), figured: Object.freeze([3, 4, 5]) });
/** T-4732 round 15: the levels whose garments are laid arms down on points of their own (LAY.down). */
export const LAYDOWN_LODS = /_lod[01]$/;
/**
 * T-4309 round 10 (an independent reviewer, 2026-12-27, on build-server pictures of dev: "moiré
 * across the wool pinstripe and the silk"): how fine a wave of the cloth may be drawn. Every wave
 * a cloth draws (a twill's wale and its second harmonic, a plain weave's two diagonals, a linen's
 * slub, a printed or woven stripe) is weighed by its OWN rate on the screen, `w` (its phase's
 * gradient, in cycles a pixel): whole up to `full`, gone by `zero`, a smoothstep between. Nyquist is
 * half a cycle a pixel, so `zero` (two and a half pixels a cycle) stops a fifth short of it. The
 * weave's relief tips the shading normal by its slope, now taken by hand from the same filtered
 * waves (chiFabricDH): through dFdx( height ), which a GPU takes once a 2x2 quad, its limit was a
 * quarter cycle a pixel. Before, the weave faded by max( fwidth( t.x ), fwidth( t.y ) ) in
 * radians a pixel, from 1.6 - 0.9 w: the twill's harmonic was drawn whole past Nyquist and its
 * wale near the fade's foot, and the relief (up to a third of a radian of tilt: 0.32 mm over a
 * 2.4 mm wale) carried that, sampled once a quad, into the highlight that a silk's lustre
 * doubles. A stripe is
 * filtered over the pixel exactly (a tent, chiFinStripe) and fades by the same rule on its own
 * footprint. Values, not a program: no texture, no geometry.
 */
export const FILTER = Object.freeze({ full: .2, zero: .4 });
/**
 * T-4309 (H24): hide. `hide` is [grain, crease, polish, nap]:
 *   grain   the pebble of the skin, a cell about a millimetre and a half, tipped into the
 *           shading normal and a little darker in its pores; faded before it can alias;
 *   crease  footwear only: the creases across the vamp where the foot bends and the wrinkles
 *           round the ankle, by the shoe's own length and height (hideBox), duller and darker
 *           in them; the bent leather stays duller at any range, the creases themselves fade;
 *   polish  blacking and a brush: 1 a gentleman's boot, 0 none. Read from the export's own
 *           roughness (polishOf), so a coachman's top boots shine and a settler's shoes do not.
 *           The toe cap and the heel are brightest; the less polish, the more scuffs;
 *   nap     a brain-tanned deerskin, a soldier's whitened buff belts: matt, no gloss anywhere,
 *           lighter and darker in hand-wide patches as the nap lies.
 * No texture, no geometry, no program of its own. Reconstructed: no surviving boot of these
 * people is claimed (liberty L-drape-3553).
 */
export const HIDES = Object.freeze({
  leather: Object.freeze({ pitch_m: .001, weave: 0, heather: .05, rumple: .2, sheen: 0, twill: 0, hide: Object.freeze([1, 1, 1, 0]) }),
  strap: Object.freeze({ pitch_m: .001, weave: 0, heather: .07, rumple: .15, sheen: 0, twill: 0, hide: Object.freeze([1, 0, 1, 0]) }),
  buckskin: Object.freeze({ pitch_m: .001, weave: 0, heather: .1, rumple: .9, sheen: .3, twill: 0, rough: .92, hide: Object.freeze([.5, .5, 0, 1]) }),
  buff: Object.freeze({ pitch_m: .001, weave: 0, heather: .05, rumple: .3, sheen: .2, twill: 0, rough: .9, hide: Object.freeze([.4, 0, 0, .6]) }),
});
/** A leather's polish from the roughness its export gave it: .38 and under a full shine, .6 and over almost none. */
export const POLISH = Object.freeze({ bright: .38, dull: .6, least: .12 });
export function polishOf(roughness) {
  const r = Number.isFinite(roughness) ? roughness : POLISH.dull;
  return Math.min(1, Math.max(POLISH.least, (POLISH.dull - r) / (POLISH.dull - POLISH.bright)));
}
export function hideFor(name) {
  if (/^footwear/.test(name)) return /moccasin/.test(name) ? HIDES.buckskin : HIDES.leather;
  if (/^accessory__crossbelts/.test(name)) return HIDES.buff;
  if (/^accessory__(.*leather|belt_|cartridge_box)/.test(name)) return HIDES.strap;
  if (/^garment_.*(deerskin|buckskin|leather)/.test(name)) return HIDES.buckskin;
  return null;
}
/**
 * T-4309 (H24): what a person's own record says a garment is made of, where its body's material
 * is named for another cloth. The bodies are few and every person's dress is a recolouring of
 * one (human-wear.js), so an engage's "suit of smoked deer-skin" was drawn on a calico shirt's
 * weave and a Potawatomi man's "smoked deerskin leggings" on scarlet stroud's twill, and a
 * "black silk dress" as the cotton print its body wears. Read from the record's own words
 * (`worn`), by the garment they name; nothing is guessed where the words do not say.
 * Returns { slot: 'buckskin' | 'silk' } for slots `upper`, `lower`, `outer`.
 */
export const WORN = Object.freeze({
  hide: /deer-?skin|buckskin/,
  lower: /(leggings?|trousers|breeches|pantaloons)/,
  upper: /(hunting[- ]shirt|shirt|frock)/,
  silk: /silk (dress|gown)/,
});
export function wornCloths(worn) {
  const out = {};
  for (const part of String(worn ?? '').toLowerCase().split(/[;]/)) {
    if (WORN.hide.test(part)) {
      // "a suit of smoked deer-skin, hunting shirt and trousers" names both
      if (WORN.lower.test(part)) out.lower = 'buckskin';
      if (WORN.upper.test(part)) out.upper = 'buckskin';
    }
    if (WORN.silk.test(part)) { out.upper ??= 'silk'; out.lower ??= 'silk'; }
  }
  return out;
}
/**
 * T-4309 round 12 (the round-11 review of W. W. Kimball's sack coat: "the wool lapels have a pale,
 * mottled wash"): a lapel's facing is split from the tie as the frock coat's silk (human-menswear.js
 * splitLapelSilk), and on a sack coat it is cut in the coat's own cloth, colour and pattern
 * (`facing: 'coat'` in the dealt dress). It was still drawn as the tie's silk: its roughness (0.45
 * against the wool's 0.74), a silk's lustre (its highlight 2.6 times a wool's) and its crisp rumples,
 * on a face turned up toward the sun (human-frockcoat.js FACING.tilt), so the charcoal lapels shone
 * pale and blotched over a matt coat. Now drawn in the coat's wool: the export's coat roughness as
 * its floor (`rough`), then the wool's own.
 */
export const COAT_FACING = Object.freeze({ ...CLOTHS.wool, rough: .86 });
export const FACING_CLOTH = /^accessory__lapel_silk/;
/** Tag a figure's own garment materials with their record's cloth (wornCloths), before clothHuman;
 * `facing` ('coat' or 'silk', human-menswear.js) what its lapels' facings are cut from. */
export function wearCloths(root, worn, facing = null) {
  const by = wornCloths(worn);
  if (!root || (!Object.keys(by).length && facing !== 'coat')) return by;
  root.traverse((node) => {
    if (!node.isMesh) return;
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
      if (facing === 'coat' && FACING_CLOTH.test(m?.name ?? '')) { m.userData = { ...m.userData, chiCloth: 'coat' }; continue; }
      const slot = /^garment_(upper|lower|outer)__/.exec(m?.name ?? '')?.[1];
      // a dress's apron is its own cotton, whatever the dress is
      if (!slot || !by[slot] || /apron|blanket|breechcloth/.test(m.name)) continue;
      // a dress whose finery already says how much of a silk it is (human-finery.js) is not silked twice
      if (by[slot] === 'silk' && m.userData?.chiFinery?.fin?.[3] > 0) continue;
      m.userData = { ...m.userData, chiCloth: by[slot] };
    }
  });
  return by;
}
export function clothFor(material) {
  const name = material?.name ?? '';
  if (/^headwear__/.test(name)) return HATS[material.userData?.chiHat] ?? hatFor(name);
  if (FACING_CLOTH.test(name) && material.userData?.chiCloth === 'coat') return COAT_FACING;
  if (/^accessory__(silk_tie|lapel_silk|silk_stock|cravat)/.test(name)) return NECK_SILK;
  if (/^accessory__neckerchief/.test(name)) return CLOTHS.linen;
  const hide = hideFor(name);
  if (hide) return hide;
  if (!/^garment_/.test(name)) return null;
  const said = material.userData?.chiCloth;
  if (said === 'buckskin') return HIDES.buckskin;
  if (said === 'silk') return SILK;
  if (/wool|stroud|broadcloth|coat|waistcoat|vest|jacket/.test(name)) return CLOTHS.wool;
  if (/linen|shirt/.test(name)) return CLOTHS.linen;
  return CLOTHS.cotton_twill;
}

/** T-4309 (H24, "brass stays metal"): the bodies export their brass, gilt and white-metal buttons
 * and fittings as dielectrics (metalness 0), so under the sun each read as yellow or grey paint
 * with a white glint. Drawn as the metals they are, at the garrison's metalness (human-garrison.js),
 * their exported colour and roughness kept. A livery's horn-coloured buttons (human-wear.js) are not
 * metal. A value, not a program: no texture, no shader, nothing for memory. */
export const METAL = Object.freeze({ name: /^accessory__(brass|gilt_buttons|white_metal_buttons)/, metalness: .9, roughness: .35, dome_deg: 50, dome_reach: .03 });
export function metalFor(material) {
  if (!material?.isMeshStandardMaterial || !METAL.name.test(material.name ?? '')) return null;
  material.metalness = Math.max(material.metalness ?? 0, METAL.metalness);
  material.roughness = Math.min(material.roughness ?? 1, METAL.roughness);
  return material;
}
/**
 * T-4309 round 13 (round 12's independent review: "brass does not read as metal", materials/brass.jpg,
 * Lieut. Allen's gilt buttons under the town's sky): a metal reads as metal by what it mirrors, the
 * sky in its top and the ground in its foot, the sun as a point. The bodies' buttons are short
 * eight-sided discs whose face is all but flat (Peck's: its normals lean at most 10 degrees off the
 * button's axis at the rim), so each face mirrored one patch of sky and drew as one flat yellow:
 * paint. A struck button is domed. Each small piece of a metal mesh (a button: a disc under
 * `dome_reach` bind units from its middle, round, its two faces most of its area, and at least
 * twice as wide as it is deep) has each face's normals leaned out from its axis, in proportion to
 * the distance from its middle, to `dome_deg` at the rim; its sides and edges keep theirs. Which way
 * a face looks is read off its corners' normals, not its points: the page's dressing passes move a
 * button's points with the cloth under it and bend its face 10-30 degrees (Peck's, dressed: run 2
 * of round 13 drew them still flat when this read the points), but leave its normals as cut. The
 * positions do not move. Once a geometry, in place, before it is drawn; a geometry whose arrays
 * have gone to the GPU is left as it is. Returns the pieces domed.
 */
const domed = new WeakSet();
export function domeMetal(mesh, deg = METAL.dome_deg) {
  const m = mesh?.material, g = mesh?.geometry, pos = g?.attributes?.position, nrm = g?.attributes?.normal;
  if (!mesh?.isMesh || Array.isArray(m) || !(deg > 0) || !METAL.name.test(m?.name ?? '') || !pos || !nrm || domed.has(g)) return 0;
  if (!(pos.array?.length > 0) || !(nrm.array?.length > 0)) return 0;
  domed.add(g);
  const n = pos.count, idx = g.index, par = Int32Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[b] = a; };
  const tri = idx ? idx.count : n, vi = (t) => (idx ? idx.getX(t) : t);
  for (let t = 0; t + 2 < tri; t += 3) { join(vi(t), vi(t + 1)); join(vi(t), vi(t + 2)); }
  const at = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`; if (at.has(k)) join(at.get(k), i); else at.set(k, i); }
  // each piece's faces: their normal and area
  const P = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  const pieces = new Map();
  for (let t = 0; t + 2 < tri; t += 3) {
    const ids = [vi(t), vi(t + 1), vi(t + 2)], [a, b, c] = ids.map(P);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x);
    if (!(l > 0)) continue;
    // which way a face looks: its corners' own normals (the dressing passes move a button's points
    // with the cloth under it, bending its face 10-30 degrees, but leave its normals as cut)
    const m = [0, 0, 0]; for (const i of ids) { m[0] += nrm.getX(i); m[1] += nrm.getY(i); m[2] += nrm.getZ(i); }
    const ml = Math.hypot(...m), r = find(ids[0]);
    (pieces.get(r) ?? pieces.set(r, []).get(r)).push({ ids, n: ml > 0 ? m.map((q) => q / ml) : x.map((q) => q / l), area: l / 2 });
  }
  const lean = deg * Math.PI / 180, near = Math.cos(30 * Math.PI / 180), capCos = Math.cos(40 * Math.PI / 180);
  let count = 0;
  for (const faces of pieces.values()) {
    // its face: the largest set of faces that look one way (a button's face is most of its area;
    // a ring or a ferrule has none, and is left as it is)
    let best = null, bestArea = 0, total = 0;
    for (const f of faces) {
      total += f.area;
      let s = 0; for (const h of faces) if (Math.abs(f.n[0] * h.n[0] + f.n[1] * h.n[1] + f.n[2] * h.n[2]) > near) s += h.area;
      if (s > bestArea) { bestArea = s; best = f; }
    }
    // a disc's two faces, front and back, are most of its area (its rim a thin band)
    if (!best || bestArea < .55 * total) continue;
    const face = faces.filter((h) => best.n[0] * h.n[0] + best.n[1] * h.n[1] + best.n[2] * h.n[2] > near);
    const ax = [0, 0, 0]; for (const h of face) for (let k = 0; k < 3; k++) ax[k] += h.n[k] * h.area;
    const L = Math.hypot(...ax); if (!(L > 0)) continue;
    const a = ax.map((q) => q / L);
    const all = new Set(); for (const h of faces) for (const i of h.ids) all.add(i);
    // its two caps: the points whose normals look along the axis, one way and the other
    const caps = [1, -1].map((sg) => { const set = new Set(); for (const i of all) if (sg * (nrm.getX(i) * a[0] + nrm.getY(i) * a[1] + nrm.getZ(i) * a[2]) > capCos) set.add(i); return { sg, set }; });
    if (caps[0].set.size < 3) continue;
    // its middle: the mean of the front cap's own points; the radius, the piece's farthest from the axis
    const c = [0, 0, 0]; for (const i of caps[0].set) { const q = P(i); for (let k = 0; k < 3; k++) c[k] += q[k] / caps[0].set.size; }
    const radial = (i) => { const q = P(i), d = [q[0] - c[0], q[1] - c[1], q[2] - c[2]], h = d[0] * a[0] + d[1] * a[1] + d[2] * a[2]; return [d[0] - a[0] * h, d[1] - a[1] * h, d[2] - a[2] * h]; };
    let R = 0, h0 = Infinity, h1 = -Infinity;
    for (const i of all) { R = Math.max(R, Math.hypot(...radial(i))); const q = P(i), h = (q[0] - c[0]) * a[0] + (q[1] - c[1]) * a[1] + (q[2] - c[2]) * a[2]; h0 = Math.min(h0, h); h1 = Math.max(h1, h); }
    // a button: a disc no wider than dome_reach, at least twice as wide as it is deep (dressed, a
    // 1.5 mm button bent over the chest spans some 7 mm along its axis)
    if (!(R > 1e-6) || R > METAL.dome_reach || R < h1 - h0) continue;
    // and round: its face's spread as even one way across as the other (a plate or a bar is not)
    const C = [0, 0, 0, 0, 0, 0];
    for (const i of caps[0].set) { const d = radial(i); C[0] += d[0] * d[0]; C[1] += d[1] * d[1]; C[2] += d[2] * d[2]; C[3] += d[0] * d[1]; C[4] += d[0] * d[2]; C[5] += d[1] * d[2]; }
    const tr = C[0] + C[1] + C[2], q2 = C[0] * C[1] + C[0] * C[2] + C[1] * C[2] - C[3] * C[3] - C[4] * C[4] - C[5] * C[5];
    const disc = Math.sqrt(Math.max(0, tr * tr / 4 - q2)), big = tr / 2 + disc, small = tr / 2 - disc;   // the two in its plane (the third is ~0)
    if (!(small > .3 * big)) continue;
    // each cap's normals lean out from the axis with the distance from its middle, to `lean` at its rim
    for (const { sg, set } of caps) {
      if (set.size < 3) continue;
      const ca = [0, 0, 0]; for (const i of set) { const q = P(i); for (let k = 0; k < 3; k++) ca[k] += q[k] / set.size; }
      const rad = (i) => { const q = P(i), d = [q[0] - ca[0], q[1] - ca[1], q[2] - ca[2]], h = d[0] * a[0] + d[1] * a[1] + d[2] * a[2]; return [d[0] - a[0] * h, d[1] - a[1] * h, d[2] - a[2] * h]; };
      let Rc = 0; for (const i of set) Rc = Math.max(Rc, Math.hypot(...rad(i)));
      for (const i of set) {
        const d = rad(i), r = Math.hypot(...d), t = lean * Math.min(1, r / Math.max(Rc, 1e-9)), s = r > 1e-9 ? Math.sin(t) / r : 0, co = Math.cos(t);
        nrm.setXYZ(i, sg * a[0] * co + d[0] * s, sg * a[1] * co + d[1] * s, sg * a[2] * co + d[2] * s);
      }
    }
    count++;
  }
  if (count) nrm.needsUpdate = true;
  return count;
}

/** T-4309 round 11: a cloth's relief factor, its tilt (WEAVE) as a share of its pitch a radian. */
export function reliefOf(cloth) { return (cloth?.tilt ?? WEAVE.tilt) / (2 * Math.PI * Math.SQRT2); }

const KEY = 'chicago-fabric-v3';
const VERTEX = `
  vChiFabricP = position;
  vChiLayP = chiLayPos;
  vChiFabricN = normal;
  {
    // T-4309 round 12 (SILK_LOOK): the warp's way, the body's own up carried through its skin.
    vec3 chiUp = vec3( 0.0, 1.0, 0.0 );
    #ifdef USE_SKINNING
      chiUp = ( skinMatrix * vec4( chiUp, 0.0 ) ).xyz;
    #endif
    vChiWarp = normalize( ( modelViewMatrix * vec4( chiUp, 0.0 ) ).xyz );
  }`;
const DECLARE = `
uniform vec4 chiFabric;
uniform vec3 chiFabricWear;   // sheen, twill (1) or plain (0), the weave's relief (WEAVE.tilt / ( 2 pi sqrt 2 ))
uniform vec4 chiHide;         // a hide's grain, crease, polish, nap (0 0 0 0: a cloth)
uniform vec4 chiHideBox;      // footwear: its foot (y), its heel (z), 1 / its length, 0
uniform float chiLustre;      // how much brighter than a wool's its highlight is (a silk)
uniform vec4 chiFin;          // garment's own y from, y to (bind units), units a metre, silk
uniform vec4 chiFinPat;       // pattern kind, repeat (bind units), contrast, velvet
uniform vec3 chiFinPatRgb;
uniform vec4 chiFinArm;       // T-4309 round 11: the arm's line (shoulder |x|, y, z; on), for a sleeve's pattern
uniform vec4 chiFinLay[ 2 ];  // a lapel's own way across and along (|x| mirrored; on), for its pattern
uniform vec4 chiFinBand[ 4 ]; // centre y, half width (bind units), kind, a second number
uniform vec3 chiFinBandRgb[ 4 ];
uniform vec4 chiSilkLook;     // T-4309 round 13 (SILK_SHEEN): finery lustre, finery roughness drop, glow, grain
uniform float chiSilkDeg;     // how much of a dress silk it is (glow and grain); 0 a wool, a tie
uniform vec4 chiFinOpt;       // T-4309 round 13 (LAY): a sleeve's seam's depth, the edge fade's onset, the fold fade's onset; T-4732 round 15: laid arms down (chiLayPos)
varying vec3 vChiLayP;        // T-4732 round 15 (LAY.down): the point with the arms down, bind units
float chiSilkGrain = 0.5;     // the threads' streaks on the highlight, 0..1 (0.5: none)
varying vec3 vChiFabricP;
varying vec3 vChiFabricN;
varying vec3 vChiWarp;
float chiSilkW = 0.0;         // T-4309 round 12: how much of a silk's drawn-out highlight (SILK_LOOK)
float chiFabricHash( vec3 p ) {
  p = fract( p * 0.3183099 + vec3( 0.71, 0.113, 0.419 ) );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float chiFabricNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( chiFabricHash( i ), chiFabricHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
                   mix( chiFabricHash( i + vec3( 0.0, 1.0, 0.0 ) ), chiFabricHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
              mix( mix( chiFabricHash( i + vec3( 0.0, 0.0, 1.0 ) ), chiFabricHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
                   mix( chiFabricHash( i + vec3( 0.0, 1.0, 1.0 ) ), chiFabricHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ), f.z );
}
vec3 chiFabricPerturb( vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir ) {
  vec3 sx = dFdx( surfPos ), sy = dFdy( surfPos );
  vec3 r1 = cross( sy, surfNorm ), r2 = cross( surfNorm, sx );
  float det = dot( sx, r1 ) * faceDir;
  vec3 grad = sign( det ) * ( dHdxy.x * r1 + dHdxy.y * r2 );
  return normalize( abs( det ) * surfNorm - grad );
}
// T-4309 round 10: a wave's weight by its own rate on the screen, w in cycles a pixel (FILTER).
float chiBand( float w ) {
  return 1.0 - smoothstep( ${FILTER.full.toFixed(6)}, ${FILTER.zero.toFixed(6)}, w );
}
// T-4309 round 11: the weave in one projection: t its two coordinates in repeats, dtx and dty their
// rates on the screen ( dFdx, dFdy ). A twill's wale runs along t.x + t.y, its harmonic at twice
// that; a plain weave is the two diagonals sin( x ) sin( y ) = ( cos( x - y ) - cos( x + y ) ) / 2;
// each wave weighed by its own rate (chiBand). Returns its colour (x) and its relief's slope a pixel
// (yz, the same waves' derivatives times the phases' own rates: a 2x2 quad's dFdx of the height
// would alias from a quarter cycle a pixel).
vec3 chiWeave( vec2 t, vec2 dtx, vec2 dty, float twl ) {
  float ws = t.x + t.y, wd = t.x - t.y;
  vec2 dws = dtx + dty, dwd = dtx - dty;
  float fs = length( dws ), fd = length( dwd );
  float bs = chiBand( fs ), b2 = chiBand( 2.0 * fs ), bd = chiBand( fd );
  float twill = sin( 6.2831853 * ws ) * bs + 0.35 * sin( 12.566371 * ws + 1.3 ) * b2;
  float plain = 0.5 * ( cos( 6.2831853 * wd ) * bd - cos( 6.2831853 * ws ) * bs );
  float twillS = 6.2831853 * cos( 6.2831853 * ws ) * bs + 4.3982297 * cos( 12.566371 * ws + 1.3 ) * b2;
  float plainS = 3.1415927 * sin( 6.2831853 * ws ) * bs, plainD = -3.1415927 * sin( 6.2831853 * wd ) * bd;
  return vec3( mix( plain, twill * 0.75, twl ), mix( plainS, twillS * 0.75, twl ) * dws + ( 1.0 - twl ) * plainD * dwd );
}
// A stripe of duty d across x (repeats): the pulse's second running integral less its trend (the
// pulse is d x + d (1 - d) / 2 + a periodic part; this is that part's integral, periodic, so it
// stays small however far x runs).
float chiFinRamp( float x, float d ) {
  float f = fract( x );
  return ( f < d ? 0.5 * f * f : d * ( f - 0.5 * d ) ) - 0.5 * d * f * f - 0.5 * d * ( 1.0 - d ) * f;
}
// Its cover over the pixel's footprint fw (repeats a pixel), exactly, through a tent 1.5 footprints
// either side (the ramp's second difference), fading to its duty before it can alias (chiBand).
// T-4309 round 10: the old one's two smoothsteps never came to the duty as the footprint grew (a
// 3.3-pixel herringbone wale still swung 0.19..0.82); a box over the footprint left a pinstripe's
// fine harmonics folding back at up to 9% of its contrast, the tent under 3%
// (tools/test_fabric_band_limit.mjs).
float chiFinStripe( float x, float d, float fw ) {
  float w = max( fw * 1.5, 1e-4 );
  float c = d + ( chiFinRamp( x + w, d ) - 2.0 * chiFinRamp( x, d ) + chiFinRamp( x - w, d ) ) / ( w * w );
  return mix( d, clamp( c, 0.0, 1.0 ), chiBand( fw ) );
}
// A small flower in a cell (repeats), at a seeded place and turn: its petals' cover.
float chiFinFlower( vec2 q, float petals, float size ) {
  vec2 c = floor( q ), f = fract( q ) - 0.5;
  float h = chiFabricHash( vec3( c, 3.7 ) ), k = chiFabricHash( vec3( c, 9.1 ) );
  f -= ( vec2( h, k ) - 0.5 ) * 0.35;
  float r = length( f ), a = atan( f.y, f.x ) + h * 6.2831853;
  float edge = size * ( 0.62 + 0.38 * abs( cos( a * petals * 0.5 ) ) );
  float flower = smoothstep( edge + 0.03, edge - 0.03, r );
  float eye = smoothstep( size * 0.3, size * 0.18, r );
  return clamp( flower - eye * 0.6, 0.0, 1.0 );
}
// A tonal figure on a cell: a four-lobed medallion and its ring, mirrored as a damask's is.
float chiFinDamask( vec2 q ) {
  vec2 f = abs( fract( q ) - 0.5 );
  vec2 g = abs( fract( q + 0.5 ) - 0.5 );
  float r = length( f ), a = atan( f.y, f.x );
  float lobe = smoothstep( 0.3, 0.26, r / ( 0.55 + 0.45 * abs( cos( a * 2.0 ) ) ) );
  float ring = smoothstep( 0.03, 0.0, abs( r - 0.4 ) ) * 0.6;
  float leaf = smoothstep( 0.17, 0.13, length( g * vec2( 1.0, 1.9 ) ) );
  return clamp( lobe + ring + leaf, 0.0, 1.0 );
}
`;
// After the garment's colour is known: weave, heather and wear; the height
// the normal is tipped by is kept for the normal step below.
const COLOR = `
  float chiHideRough = 0.0;
  float chiFabricH = 0.0;
  vec2 chiFabricDH = vec2( 0.0 );
  float chiFabricGloss = 0.0;
  {
    vec3 p = vChiFabricP;
    vec3 nb = normalize( vChiFabricN );
    vec3 an = abs( nb );
    // Across the cloth and up it: the bind pose stands upright, so the vertical
    // runs up every garment; across is whichever horizontal axis the face turns from.
    float side = smoothstep( -0.2, 0.2, an.x - an.z );
    vec2 uv = vec2( mix( p.x, p.z, side ), p.y );
    if ( an.y > 0.75 ) uv = p.xz;
    // T-4309 round 11: the weave drawn in each of the three planes and its results blended by the
    // face's turn (front xy, side zy, top xz), where it was drawn once on the blended coordinate
    // mix( p.x, p.z, side ): that coordinate's rate swelled by ( p.z - p.x ) times the blend's own
    // gradient, so round every flank the wales crowded and swirled, a pattern fixed to the cloth at
    // any resolution. Each plane's across is turned by its face's side (sn) so that no two planes
    // lay the same diagonal on a face they share: two equal gratings a little out of phase beat.
    float top = smoothstep( 0.65, 0.85, an.y );
    vec3 wp = vec3( ( 1.0 - side ) * ( 1.0 - top ), side * ( 1.0 - top ), top );
    vec3 sn = vec3( nb.x < 0.0 ? -1.0 : 1.0, nb.y < 0.0 ? -1.0 : 1.0, nb.z < 0.0 ? -1.0 : 1.0 );
    vec3 q = p / chiFabric.x, qx = dFdx( p ) / chiFabric.x, qy = dFdy( p ) / chiFabric.x;
    vec3 wv = chiWeave( vec2( q.x * sn.z, q.y ), vec2( qx.x, qy.x ) * sn.z, vec2( qx.y, qy.y ), chiFabricWear.y ) * wp.x
      + chiWeave( vec2( q.z * sn.x, q.y ), vec2( qx.z, qy.z ) * sn.x, vec2( qx.y, qy.y ), chiFabricWear.y ) * wp.y
      + chiWeave( vec2( q.x, q.z * sn.y ), vec2( qx.x, qy.x ), vec2( qx.z, qy.z ) * sn.y, chiFabricWear.y ) * wp.z;
    float weave = wv.x;
    // Its relief, a share of its pitch (WEAVE.tilt): as steep on a fine cloth as on a coarse one.
    chiFabricDH = wv.yz * chiFabric.y * chiFabric.x * chiFabricWear.z;
    // T-4309 (H24): the heather's two fine octaves fade to their mean before they can alias, as the
    // weave does (unfiltered, a coat at street range shimmered in a slow pan); from 2.5 pixels a
    // cell to 1.25.
    float hpx = length( fwidth( p ) );
    float heather = mix( 0.5, chiFabricNoise( p * 160.0 ), clamp( 2.0 - hpx * 400.0, 0.0, 1.0 ) ) * 0.45
      + mix( 0.5, chiFabricNoise( p * 41.0 ), clamp( 2.0 - hpx * 102.5, 0.0, 1.0 ) ) * 0.35 + chiFabricNoise( p * 9.0 ) * 0.2;
    float rumple = chiFabricNoise( p * 13.0 + 7.1 ) * 0.65 + chiFabricNoise( p * 31.0 + 3.7 ) * 0.35;
    float worn = smoothstep( 0.62, 0.9, chiFabricNoise( p * 5.5 + 1.9 ) );
    // Linen's slubs: thick places in the thread, streaks across a plain weave.
    float slub = mix( 0.5, chiFabricNoise( vec3( uv.x * 9.0, uv.y * 260.0, 0.5 ) ), chiBand( fwidth( uv.y * 260.0 ) ) );
    diffuseColor.rgb *= 1.0 + chiFabric.z * ( heather - 0.5 ) * 2.0 + chiFabric.y * ${WEAVE.tint.toFixed(3)} * weave
      + ( 1.0 - chiFabricWear.y ) * ( slub - 0.5 ) * 0.14;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ) * 1.12, worn * 0.18 );
    // The height the shading normal is tipped by, in metres: a fraction of a
    // millimetre of thread relief, a millimetre or two of rumple.
    chiFabricH = ( rumple - 0.5 ) * chiFabric.w * 0.6;
    chiFabricGloss = worn;
    chiSilkW = clamp( chiLustre + chiFin.w * ${SILK_LOOK.finery.toFixed(1)}, 0.0, 1.0 );
    // T-4309 round 13 (SILK_SHEEN grain): a reeled thread's streaks, long up the warp, fine across,
    // in the garment's bind units (a metre is chiFin.z where its finery says, else about 1.09); each
    // octave fades to its mean before it can alias, as the heather does.
    if ( chiSilkDeg > 0.0 && chiSilkLook.w > 0.0 ) {
      float gu = max( chiFin.z, 1.09 );
      vec3 gs = vec3( 1000.0 / ${SILK_SHEEN.grain_mm.toFixed(1)}, 1000.0 / ${SILK_SHEEN.grain_along_mm.toFixed(1)}, 1000.0 / ${SILK_SHEEN.grain_mm.toFixed(1)} ) / gu;
      float g1 = mix( 0.5, chiFabricNoise( p * gs + 2.7 ), clamp( 2.0 - hpx * gs.x * 2.5, 0.0, 1.0 ) );
      float g2 = mix( 0.5, chiFabricNoise( p * gs * 2.1 + 8.3 ), clamp( 2.0 - hpx * gs.x * 5.25, 0.0, 1.0 ) );
      chiSilkGrain = 0.65 * g1 + 0.35 * g2;
    }
    if ( chiHide.x + chiHide.y + chiHide.z + chiHide.w > 0.0 ) {
      // T-4309 (H24): a hide. Its grain, a pebble a millimetre and a half across, and the
      // uneven take of its dressing at a finger's width: neither a cloth's.
      float pebble = mix( 0.5, chiFabricNoise( p * 700.0 + 5.1 ), clamp( 2.0 - hpx * 1750.0, 0.0, 1.0 ) );
      float dressing = mix( 0.5, chiFabricNoise( p * 150.0 + 2.3 ), clamp( 2.0 - hpx * 375.0, 0.0, 1.0 ) );
      // Footwear: along the foot from heel (0) to toe (1), and how far up from its sole, in foot lengths.
      float shod = step( 1e-6, chiHideBox.z );
      float along = clamp( ( p.z - chiHideBox.y ) * chiHideBox.z, 0.0, 1.0 );
      float above = ( p.y - chiHideBox.x ) * chiHideBox.z;
      float low = 1.0 - smoothstep( 0.36, 0.5, above );
      float bend = shod * smoothstep( 0.46, 0.58, along ) * ( 1.0 - smoothstep( 0.72, 0.84, along ) ) * smoothstep( 0.05, 0.11, above ) * low;
      float ankle = shod * smoothstep( 0.26, 0.34, above ) * ( 1.0 - smoothstep( 0.52, 0.7, above ) );
      float cap = shod * max( smoothstep( 0.80, 0.90, along ) * low, ( 1.0 - smoothstep( 0.08, 0.18, along ) ) * ( 1.0 - smoothstep( 0.18, 0.3, above ) ) );
      // The creases: lines across the foot where it bends, and round the ankle, a centimetre apart.
      float cz = chiFabricNoise( vec3( p.x * 14.0, p.y * 30.0, p.z * 120.0 ) );
      float cy = chiFabricNoise( vec3( p.x * 16.0, p.y * 120.0, p.z * 16.0 ) + 3.3 );
      float creased = ( bend * smoothstep( 0.72, 0.98, 1.0 - abs( 2.0 * cz - 1.0 ) ) + ankle * smoothstep( 0.72, 0.98, 1.0 - abs( 2.0 * cy - 1.0 ) ) )
        * chiHide.y * clamp( 2.0 - hpx * 300.0, 0.0, 1.0 );
      float worked = ( bend + 0.7 * ankle ) * min( chiHide.y, 1.0 );
      // Scuffs: the dressing knocked off, most where there is least of it, and at the toe and heel.
      float scuff = smoothstep( 0.56, 0.84, chiFabricNoise( p * 37.0 + 9.7 ) + 0.2 * cap - 0.3 * chiHide.z ) * step( 1e-6, chiHide.x ) * ( 1.0 - chiHide.w );
      // A nap lies lighter or darker as it was last brushed.
      float lay = chiFabricNoise( p * 21.0 + 4.4 );
      diffuseColor.rgb *= 1.0 - 0.10 * chiHide.x * ( 0.5 - pebble ) * 2.0 - 0.3 * creased - 0.06 * worked + chiHide.w * 0.14 * ( lay - 0.5 ) * 2.0;
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.7 + vec3( 0.035, 0.03, 0.024 ), scuff * 0.42 );
      chiFabricH += ( pebble - 0.5 ) * chiHide.x * 0.0002 - creased * 0.0005;
      chiHideRough = ( dressing - 0.5 ) * 0.1 * step( 1e-6, chiHide.x ) + 0.18 * worked + 0.3 * creased + 0.3 * scuff
        - chiHide.z * ( 0.03 + 0.09 * cap ) + chiHide.w * 0.5;
    }
  }
  float chiFinGloss = 0.0;
  {
    // T-3553: a pattern and trims, in the garment's own bind-pose units (human-finery.js).
    vec3 p = vChiFabricP;
    vec3 an = abs( normalize( vChiFabricN ) );
    float upm = max( chiFin.z, 1e-3 );
    // Round the body: arc length about its upright axis, so stripes fall down a skirt's gores.
    float rad = max( length( p.xz ), 0.05 * upm );
    vec2 ru = vec2( atan( p.x, p.z ) * rad, p.y );
    if ( an.y > 0.75 ) ru = p.xz;
    // T-4309 round 11 (the owner's MacBook check, 2026-12-27: John's pinstripes zigzag on the
    // lapels; the review's: they ran as rings round the sleeves). The pattern alone (rp; the trims
    // stay laid by ru, as they were):
    //  - its way round no longer switches to p.x on a face turned up (an.y > 0.75): where a
    //    lapel's or a collar's facets turn about that, the stripes jumped between two coordinates
    //    some 50 mm apart, in steps along every facet; only the cross lines' way up does;
    //  - a sleeve's runs down the arm: round the arm's own line (chiFinArm; the bind pose holds it
    //    out level along x), the underarm seam where the round comes back on itself; body and
    //    sleeve meet at the shoulder as at a set-in sleeve's seam (T-4732: its plane leans in over
    //    the arm's line, LAY.lean, to cross the shoulder where its slope turns into the arm);
    //  - a lapel's (chiFinLay, its own twin of the garment's material) is the coat front's turned
    //    back over the roll line, as a lapel is cut: the stripes mirrored in it, flat across the
    //    lapel whatever way its facets face.
    vec2 rp = vec2( atan( p.x, p.z ) * rad, an.y > 0.75 ? p.z : p.y );
    // T-4732 round 15 (LAY.down): round the body as it stands with the arms down (layDown).
    if ( chiFinOpt.w > 0.5 ) { vec3 l = vChiLayP; float radL = max( length( l.xz ), 0.05 * upm ); rp = vec2( atan( l.x, l.z ) * radL, an.y > 0.75 ? l.z : l.y ); }
    vec3 chiArm = vec3( abs( p.x ) - chiFinArm.x + ${LAY.lean.toFixed(2)} * max( p.y - chiFinArm.y, 0.0 ), p.y - chiFinArm.y, p.z - chiFinArm.z );
    float chiArmR = length( chiArm.yz );
    if ( chiFinArm.w > 0.5 && chiArm.x > 0.0 && chiArmR < ${LAY.armReach.toFixed(2)} * upm ) rp = vec2( atan( chiArm.z, chiArm.y ) * max( chiArmR, 0.02 * upm ), abs( p.x ) );
    if ( chiFinLay[ 0 ].w > 0.5 ) { vec3 m = vec3( abs( p.x ), p.y, p.z ); rp = vec2( dot( m, chiFinLay[ 0 ].xyz ), dot( m, chiFinLay[ 1 ].xyz ) ); }
    // T-4309 round 13 (LAY seam, edge): the stripes' way across in the bind pose (rp.x's gradient,
    // its length ignored), and the sleeve's seam where its lay meets the body's.
    vec3 chiAcross = vec3( p.z, 0.0, - p.x );
    float chiSeam = 0.0, chiSeamW = 0.00075 * upm + fwidth( chiArm.x );
    if ( chiFinArm.w > 0.5 && chiArmR < ${LAY.armReach.toFixed(2)} * upm ) {
      if ( chiArm.x > 0.0 ) chiAcross = vec3( 0.0, - chiArm.z, chiArm.y );
      chiSeam = 1.0 - smoothstep( 0.0, chiSeamW, abs( chiArm.x ) );
    }
    if ( chiFinLay[ 0 ].w > 0.5 ) { chiAcross = vec3( chiFinLay[ 0 ].x * ( p.x < 0.0 ? -1.0 : 1.0 ), chiFinLay[ 0 ].y, chiFinLay[ 0 ].z ); chiSeam = 0.0; }
    float chiEdge = abs( dot( normalize( vChiFabricN ), normalize( chiAcross + vec3( 1e-6 ) ) ) );
    float chiFold = length( fwidth( normalize( vChiFabricN ) ) );
    vec3 base = diffuseColor.rgb;
    float kind = chiFinPat.x;
    if ( kind > 0.5 ) {
      vec2 q = rp / max( chiFinPat.y, 1e-4 );
      float fw = max( fwidth( q.x ), fwidth( q.y ) );
      // T-4309 round 10: each stripe filtered by its own footprint, across it (fx, fy), not the larger.
      float fx = fwidth( q.x ), fy = fwidth( q.y );
      float fade = clamp( 1.6 - fw * 3.0, 0.0, 1.0 );
      float cover = 0.0, mean = 0.0;
      if ( kind < 1.5 ) { cover = chiFinStripe( q.x, 0.5, fx ); mean = 0.5; }
      else if ( kind < 2.5 ) { float a = chiFinStripe( q.x, 0.5, fx ), b = chiFinStripe( q.y, 0.5, fy ); cover = ( a + b ) * 0.5; mean = 0.5; }
      else if ( kind < 3.5 ) { cover = smoothstep( 0.22, 0.17, length( fract( q + vec2( 0.5 * floor( q.y ), 0.0 ) ) - 0.5 ) ); mean = 0.13; }
      else if ( kind < 4.5 ) { cover = max( chiFinFlower( q, 5.0, 0.2 ), 0.7 * chiFinFlower( q * 1.0 + 0.5, 3.0, 0.11 ) ); mean = 0.16; }
      else if ( kind < 5.5 ) { cover = chiFinDamask( q ); mean = 0.3; }
      else if ( kind < 6.5 ) {
        float a = chiFinStripe( q.x, 0.34, fx ) + 0.6 * chiFinStripe( q.x * 4.0 + 0.3, 0.2, fx * 4.0 );
        float b = chiFinStripe( q.y, 0.34, fy ) + 0.6 * chiFinStripe( q.y * 4.0 + 0.3, 0.2, fy * 4.0 );
        cover = clamp( ( a + b ) * 0.5, 0.0, 1.0 ); mean = 0.45;
      }
      else if ( kind < 7.5 ) { cover = chiFinStripe( q.x, 0.12, fx ); mean = 0.12; }
      else if ( kind < 8.5 ) {
        // T-3553 (men's suitings): a herringbone, the twill's wales turned each way in columns,
        // read as a tonal zigzag; a column a repeat wide, the wales a quarter of it apart.
        float col = floor( q.x ), sgn = mod( col, 2.0 ) * 2.0 - 1.0;
        cover = chiFinStripe( q.y * 4.0 + sgn * fract( q.x ) * 2.0, 0.5, fy * 4.0 + fx * 2.0 ); mean = 0.5;
      }
      else {
        // A windowpane over a small check (a Glen or overcheck): thin lines each way a repeat
        // apart, over a faint check a sixth of it.
        float a = chiFinStripe( q.x, 0.07, fx ), b = chiFinStripe( q.y, 0.07, fy );
        float c = 0.5 * ( chiFinStripe( q.x * 6.0, 0.5, fx * 6.0 ) + chiFinStripe( q.y * 6.0, 0.5, fy * 6.0 ) );
        cover = clamp( max( a, b ) + 0.3 * c * clamp( 1.6 - fw * 18.0, 0.0, 1.0 ), 0.0, 1.0 ); mean = 0.28;
      }
      if ( chiFinOpt.y > 0.0 ) fade *= 1.0 - smoothstep( chiFinOpt.y, chiFinOpt.y + 0.2, chiEdge );
      if ( chiFinOpt.z > 0.0 ) fade *= 1.0 - smoothstep( chiFinOpt.z, chiFinOpt.z * 2.0, chiFold );
      cover = mix( mean, cover, fade ) * chiFinPat.z;
      // A damask is the cloth's own colour, figured by its weave: lighter, and glossier.
      if ( kind > 4.5 && kind < 5.5 ) { diffuseColor.rgb = mix( base, chiFinPatRgb, cover ); chiFinGloss += cover * 0.35; }
      else diffuseColor.rgb = mix( base, chiFinPatRgb, cover );
    }
    for ( int i = 0; i < 4; i ++ ) {
      vec4 b = chiFinBand[ i ];
      if ( b.z < 0.5 || b.y <= 0.0 ) continue;
      // The kind, and which way the trim runs (kind + 16 x axis): 0 round the garment at a
      // height; 1 the same but on the body only, not the sleeves (the bind pose holds the arms
      // out, so a yoke at shoulder height would otherwise run down them); 2 round a sleeve at
      // its end, a cuff, by the distance out from the body.
      float axis = floor( b.z / 16.0 );
      float bk = b.z - axis * 16.0;
      float d = ( ( axis > 1.5 ? abs( p.x ) : p.y ) - b.x ) / b.y;   // -1 at its foot, +1 at its head
      if ( axis > 1.5 ) d = -d;                    // a cuff's foot is the sleeve's end
      float across = ( axis > 1.5 ? ( p.y + p.z ) * 2.4 : ru.x ) / max( b.y, 1e-4 );
      float fwB = fwidth( d );
      float fadeB = clamp( 1.4 - fwidth( across ) * 1.2, 0.0, 1.0 );
      // T-4309 round 9: a jet bead's cell, JET.pitch_m in metres whatever the band's width, and the
      // pixel's footprint on it, taken here in uniform control flow (before the continue below).
      // (A cuff's across runs 2.4 to its half-width's unit, round the sleeve.)
      float chiJetK = b.y / ( upm * ${JET.pitch_m.toFixed(4)} ), chiJetA = axis > 1.5 ? 1.0 / 2.4 : 1.0;
      float chiJetFw = max( fwidth( across ) * chiJetA, fwB ) * chiJetK;
      // A lace band's and a flounce's foot is scalloped.
      float foot = -1.0;
      if ( ( bk > 1.5 && bk < 2.5 ) || ( bk > 5.5 && bk < 6.5 ) ) foot = -1.0 + 0.28 * abs( sin( across * 1.3 ) ) * fadeB;
      float inside = smoothstep( foot - fwB, foot + fwB, d ) * smoothstep( 1.0 + fwB, 1.0 - fwB, d );
      if ( axis > 0.5 && axis < 1.5 ) { float cut = 0.17 * upm, fx = fwidth( p.x ); inside *= smoothstep( cut + fx, cut - fx, abs( p.x ) ); }
      if ( inside <= 0.0 ) continue;
      vec3 col = chiFinBandRgb[ i ];
      vec3 c = col;
      if ( bk < 1.5 ) {
        // Ribbon or velvet: its colour, a fine darker line at each edge, a ribbon's sheen.
        c *= 1.0 - 0.3 * smoothstep( 0.8, 1.0, abs( d ) );
        chiFinGloss += inside * 0.22;
      } else if ( bk < 2.5 ) {
        // Lace: a net of threads with flowers in it, over the shadow of what lies beneath.
        // In metres, so a lace's net is fine and its flowers a few centimetres, at any width.
        vec2 lq = vec2( ( axis > 1.5 ? ( p.y + p.z ) : ru.x ), axis > 1.5 ? abs( p.x ) : p.y ) / upm * 100.0;
        float net = 1.0 - smoothstep( 0.04, 0.11, min( abs( fract( lq.x + lq.y ) - 0.5 ), abs( fract( lq.x - lq.y ) - 0.5 ) ) );
        float motif = max( chiFinFlower( lq * 0.3 + 0.25, 6.0, 0.36 ), chiFinFlower( lq * 0.3 + vec2( 0.75, 0.75 ), 5.0, 0.2 ) );
        float fadeL = clamp( 1.5 - max( fwidth( lq.x ), fwidth( lq.y ) ) * 1.5, 0.0, 1.0 );
        float thread = clamp( max( net * 0.6, motif ), 0.0, 1.0 );
        thread = mix( 0.62, thread, fadeL );
        c = mix( mix( base, col, 0.55 ) * 0.55, col, thread );
        chiFabricH += thread * 0.0004;
      } else if ( bk < 3.5 ) {
        // Soutache braid: a cord in scrolls between two straight cords.
        float wave = d - 0.55 * sin( across * 2.2 ) * cos( across * 0.55 );
        float cord = smoothstep( 0.2, 0.08, abs( wave ) ) + smoothstep( 0.16, 0.06, abs( abs( d ) - 0.88 ) );
        cord = mix( 0.3, clamp( cord, 0.0, 1.0 ), fadeB );
        c = mix( base, col, cord );
        chiFabricH += cord * 0.0006;
        chiFinGloss += cord * 0.25;
      } else if ( bk < 4.5 ) {
        // Pin tucks: folds of the cloth itself, each a bright crest and a shadow under it.
        float t = fract( d * max( b.w, 2.0 ) * 0.5 );
        float crest = smoothstep( 0.35, 0.5, t ) * smoothstep( 0.65, 0.5, t );
        float shade = smoothstep( 0.55, 0.75, t ) * smoothstep( 0.95, 0.75, t );
        float tw = clamp( 1.2 - fwB * max( b.w, 2.0 ) * 2.0, 0.0, 1.0 );
        c = mix( base, col, 0.35 ) * ( 1.0 + ( crest * 0.22 - shade * 0.18 ) * tw );
        chiFabricH += crest * 0.0008 * tw;
      } else if ( bk < 5.5 ) {
        // Jet: rows of small black glass beads, each with its glint. T-4309 round 9: a bead's cell is
        // JET.pitch_m (it was a fifth of the band's width, so a 13 cm yoke wore 2 cm black discs, read
        // as holes), and the beads fade to their mean cover (JET.cover) before they can alias.
        vec2 bq = vec2( across * chiJetA, d ) * chiJetK;
        // T-4309 round 11 (the owner's MacBook check, 2026-12-27: "the black beads on the silk yoke
        // read as holes"): a black disc on cloth darkened to 0.6 is what a hole looks like. A bead is
        // a glass dome standing on the cloth: the sky in its upper half, the sun's point near its
        // crown, its own shadow on the cloth just under it, and the cloth between the beads its own
        // colour (JET). up: the way to the sky in the bead's cell (a cuff's across runs round the
        // sleeve, up with p.y). Each part fades to its mean before it can alias, the point first.
        vec2 bo = fract( bq + vec2( 0.5 * floor( bq.y ), 0.0 ) ) - 0.5;
        vec2 up = axis > 1.5 ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 );
        float br = length( bo ), fadeJ = clamp( 1.5 - chiJetFw * 3.0, 0.0, 1.0 ), fadeG = clamp( 1.5 - chiJetFw * 9.0, 0.0, 1.0 );
        float bead = smoothstep( 0.38, 0.24, br );
        float dome = max( 1.0 - br * br * 10.0, 0.0 );
        float sky = smoothstep( -0.3, 0.8, dot( bo, up ) * 3.16 ) * sqrt( dome );
        float glint = mix( ${JET.glint_mean.toFixed(3)}, smoothstep( 0.085, 0.035, length( bo - up * 0.14 ) ), fadeG );
        float shade = smoothstep( 0.44, 0.3, length( bo + up * 0.1 ) ) * ( 1.0 - bead );
        vec3 ground = base * ${JET.ground.toFixed(2)};
        vec3 drawn = mix( ground * ( 1.0 - ${JET.shadow.toFixed(2)} * shade ), col + ${JET.sky.toFixed(2)} * sky + ${JET.glint.toFixed(2)} * glint, bead );
        vec3 mean = mix( ground * ( 1.0 - ${JET.shadow.toFixed(2)} * ${JET.shade_mean.toFixed(3)} ), col + ${JET.sky.toFixed(2)} * ${JET.sky_mean.toFixed(3)} + ${JET.glint.toFixed(2)} * ${JET.glint_mean.toFixed(3)}, ${JET.cover.toFixed(2)} );
        c = mix( mean, drawn, fadeJ );
        bead = mix( ${JET.cover.toFixed(2)}, bead, fadeJ );
        chiFinGloss += bead * 0.85;
        chiFabricH += dome * 0.0008 * fadeJ;
      } else if ( bk < 6.5 ) {
        // A gathered flounce: the cloth in soft vertical folds, lighter at the crests.
        float g = sin( across * 3.1 + sin( across * 0.7 ) );
        c = col * ( 1.0 + 0.16 * g * fadeB ) * ( 1.0 - 0.15 * smoothstep( 0.7, 1.0, d ) );
        chiFabricH += g * 0.0025 * fadeB;
      } else {
        // Embroidered sprays: flowers worked in the band's colour on the cloth.
        float spray = chiFinFlower( vec2( across * 0.8, d * 0.9 + 0.5 ), 5.0, 0.26 );
        spray = mix( 0.15, spray, fadeB );
        c = mix( base, col, spray );
        chiFabricH += spray * 0.0005;
      }
      diffuseColor.rgb = mix( diffuseColor.rgb, c, inside );
    }
    // T-4309 round 13 (LAY seam): a patterned sleeve's seam, sunk and shaded, where its stripes break
    if ( kind > 0.5 && chiFinOpt.x > 0.0 ) { diffuseColor.rgb *= 1.0 - 0.45 * chiFinOpt.x * chiSeam; chiFabricH -= 0.0005 * chiFinOpt.x * chiSeam; }
    // Velvet: a dark face and a bright rim (the rim in the sheen below).
    diffuseColor.rgb *= 1.0 - 0.22 * chiFinPat.w;
  }`;
const ROUGHNESS = `
  roughnessFactor = clamp( roughnessFactor - chiFabricGloss * 0.12, 0.35, 1.0 );
  roughnessFactor = clamp( roughnessFactor * ( 1.0 - chiSilkLook.y * chiFin.w ) - chiFinGloss * 0.3, 0.16, 1.0 );
  roughnessFactor = clamp( roughnessFactor + chiHideRough, 0.16, 1.0 );`;
const NORMAL = `
  normal = chiFabricPerturb( - vViewPosition, normal, vec2( dFdx( chiFabricH ), dFdy( chiFabricH ) ) + chiFabricDH, faceDirection );`;
// A cloth's sheen: fibres catch light at grazing angles, a little, from the sky.
const SHEEN = `
  {
    float chiRim = pow( 1.0 - clamp( abs( dot( normalize( vViewPosition ), normal ) ), 0.0, 1.0 ), 3.0 );
    float chiShe = chiFabricWear.x + chiFin.w * 0.35 + chiFinPat.w * 0.9;
    // and a little of the light itself, so a black cloth's nap still shows its form edge-on
    reflectedLight.indirectDiffuse += ( diffuseColor.rgb * 2.0 + 0.035 ) * chiShe * chiRim;
    reflectedLight.directDiffuse *= 1.0 + chiShe * chiRim;
    // T-4309 (H24): a silk's lustre: its smooth thread throws back more of the sun than a spun
    // yarn's, so its highlight is brighter and moves as the light does.
    float chiLus = 1.0 + chiLustre + chiFin.w * chiSilkLook.x;
    reflectedLight.directSpecular *= chiLus;
    reflectedLight.indirectSpecular *= 1.0 + 0.5 * ( chiLus - 1.0 );
    // T-4309 round 13 (SILK_SHEEN grain): the sky's highlight broken by the threads too
    reflectedLight.indirectSpecular *= 1.0 + chiSilkLook.w * chiSilkDeg * ( chiSilkGrain - 0.5 ) * 2.0;
    // T-4309 round 12 (SILK_LOOK): and its highlight takes its own colour, where a plastic's is white.
    vec3 chiHue = diffuseColor.rgb / max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 1e-4 ) );
    vec3 chiTint = mix( vec3( 1.0 ), chiHue, ${SILK_LOOK.tint.toFixed(2)} * clamp( chiLustre + chiFin.w * ${SILK_LOOK.finery.toFixed(1)}, 0.0, 1.0 ) );
    reflectedLight.directSpecular *= chiTint;
    reflectedLight.indirectSpecular *= chiTint;
  }`;
// T-4309 round 12 (SILK_LOOK, round 11's review: "the silk looks like plastic or latex"): the
// sun's lobe on a silk reshaped across its thread. Each light's specular from three's own term
// (Fresnel, visibility and multiscatter kept) times the anisotropic GGX distribution over the
// isotropic one at the cloth's own roughness; every other cloth (chiSilkW 0) keeps three's own.
// Hooked as human-skin.js hooks skin: RE_Direct wrapped after the physical chunk (a room's light,
// interiors/lib/lit.mjs, replaces RE_Direct indoors and so goes without it).
const PHYSICAL = '#include <lights_physical_pars_fragment>';
const SILK_LOBE = `
void chiSilkDirect( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 spec0 = reflectedLight.directSpecular;
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  vec3 t = vChiWarp - geometryNormal * dot( geometryNormal, vChiWarp );
  if ( chiSilkW > 0.0 && dot( t, t ) > 1e-6 ) {
    t = normalize( t );
    vec3 b = cross( geometryNormal, t ), h = normalize( directLight.direction + geometryViewDir );
    float a = pow2( material.roughness ), a2 = pow2( a );
    float at = a * mix( 1.0, ${SILK_LOOK.along.toFixed(2)}, chiSilkW ), ab = a * mix( 1.0, ${SILK_LOOK.athwart.toFixed(2)}, chiSilkW );
    float nh = saturate( dot( geometryNormal, h ) ), di = nh * nh * ( a2 - 1.0 ) + 1.0;
    float k = pow2( dot( t, h ) / at ) + pow2( dot( b, h ) / ab ) + nh * nh;
    reflectedLight.directSpecular = spec0 + ( reflectedLight.directSpecular - spec0 ) * pow2( di ) / max( a2 * at * ab * pow2( k ), 1e-12 );
  }
  // T-4309 round 13 (SILK_SHEEN): a dress silk's threads break its highlight (grain), and send the
  // rest of the sun back as a glow in its own colour about the mirror direction (glow, a share of its
  // diffuse light there; a broad lobe, cos^6 of the half angle, 33 degrees to half).
  if ( chiSilkDeg > 0.0 ) {
    reflectedLight.directSpecular = spec0 + ( reflectedLight.directSpecular - spec0 ) * ( 1.0 + chiSilkLook.w * chiSilkDeg * ( chiSilkGrain - 0.5 ) * 2.0 );
    vec3 hg = normalize( directLight.direction + geometryViewDir );
    float nlg = saturate( dot( geometryNormal, directLight.direction ) );
    float lobeG = pow( saturate( dot( geometryNormal, hg ) ), 6.0 );
    reflectedLight.directDiffuse += nlg * directLight.color * BRDF_Lambert( material.diffuseContribution ) * chiSilkLook.z * chiSilkDeg * lobeG;
  }
}
#undef RE_Direct
#define RE_Direct chiSilkDirect
`;
const ANCHORS = ['#include <color_fragment>', '#include <roughnessmap_fragment>',
  '#include <normal_fragment_maps>', '#include <lights_fragment_end>'];

/**
 * T-3553: the finery uniforms of one material, from the numbers human-finery.js put in its
 * userData (`chiFinery`: fin, pat, patRgb, bands[4], bandRgb[4]); all zeros where it has none.
 */
export function fineryUniforms(f = null) {
  const v4 = (a) => new THREE.Vector4(...(Array.isArray(a) && a.length === 4 ? a : [0, 0, 0, 0]));
  const v3 = (a) => new THREE.Vector3(...(Array.isArray(a) && a.length === 3 ? a : [0, 0, 0]));
  return {
    chiFin: { value: v4(f?.fin) },
    chiFinPat: { value: v4(f?.pat) },
    chiFinPatRgb: { value: v3(f?.patRgb) },
    chiFinBand: { value: [0, 1, 2, 3].map((i) => v4(f?.bands?.[i])) },
    chiFinBandRgb: { value: [0, 1, 2, 3].map((i) => v3(f?.bandRgb?.[i])) },
  };
}

const patched = new WeakSet();
/** T-4309 round 13: a patched material's own fabric uniforms (a test page tunes them in place). */
const uniformsOf = new WeakMap();
export function fabricUniforms(material) { return uniformsOf.get(material) ?? null; }
/** A reviewed portable wool map supplies only thread weave and dye heather.
 * Keep the existing common macro wear, rumple and sheen. Ordinary materials,
 * recolors keep their inherited normal map; clearing the color map restores
 * common dye heather, while the inherited portable normal still owns the weave.
 */
export function portableCoatThreads(material) {
  const marker = material?.userData?.chicago4d_cloth_microtexture;
  return material?.name === 'garment_outer__livery_coat_green_1904'
    && marker?.version === 1 && marker.profile === 'wool'
    && marker.source_material === material.name
    && marker.runtime_weave === 'portable_maps_with_common_macro'
    && marker.license === 'CC0-1.0' && marker.historical_texture === false
    && Boolean(material.normalMap && material.roughnessMap);
}
/**
 * Patch one garment material in place. Returns the cloth it was given, or null
 * for a material that is not a plain garment (skin, hair, eyes, shoes) or that
 * is not a lit standard material. Safe to call twice.
 */
export function patchFabric(material) {
  const cloth = clothFor(material);
  if (!cloth || !material.isMeshStandardMaterial) return null;
  if (patched.has(material)) return cloth;
  patched.add(material);
  if (cloth.rough && 'roughness' in material) material.roughness = Math.max(material.roughness ?? 0, cloth.rough);
  if (cloth.rough_to && 'roughness' in material) material.roughness = Math.min(material.roughness ?? 1, cloth.rough_to);
  // T-4309: a leather's polish is its export's own roughness (polishOf); a nap has none.
  const hide = cloth.hide ? [cloth.hide[0], cloth.hide[1], cloth.hide[2] * polishOf(material.roughness), cloth.hide[3]] : [0, 0, 0, 0];
  if (cloth.hide && !cloth.hide[3]) { hide[0] *= 1.5 - .5 * hide[2]; hide[1] *= 1.4 - .4 * hide[2]; }
  // T-4309 round 12: a finery silk's degree (human-finery.js), for its heather (SILK_LOOK)
  const finSilk = Math.min(1, Math.max(0, Number(material.userData?.chiFinery?.fin?.[3]) || 0));
  const prior = material.onBeforeCompile;
  const hadKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const priorKey = hadKey ? String(material.customProgramCacheKey())
    : (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile ? prior.toString() : '');
  const uniforms = {
    chiFabric: { value: new THREE.Vector4(cloth.pitch_m,
      portableCoatThreads(material) ? 0 : cloth.weave,
      portableCoatThreads(material) && material.map ? 0 : cloth.heather * (1 - SILK_LOOK.heather * finSilk), cloth.rumple * .01) },
    chiFabricWear: { value: new THREE.Vector3(cloth.sheen, cloth.twill, reliefOf(cloth)) },
    chiHide: { value: new THREE.Vector4(...hide) },
    chiHideBox: { value: new THREE.Vector4(...(material.userData?.chiHideBox ?? [0, 0, 0, 0])) },
    chiLustre: { value: cloth.lustre ?? 0 },
    ...fineryUniforms(material.userData?.chiFinery),
    chiFinArm: { value: new THREE.Vector4(...(material.userData?.chiFinArm ?? [0, 0, 0, 0])) },
    chiFinLay: { value: [0, 1].map((i) => new THREE.Vector4(...(material.userData?.chiLay?.[i] ?? [0, 0, 0, 0]))) },
    chiSilkLook: { value: new THREE.Vector4(SILK_SHEEN.lustre, SILK_SHEEN.rough, SILK_SHEEN.glow, SILK_SHEEN.grain) },
    chiSilkDeg: { value: finSilk > 0 ? finSilk : cloth === SILK ? 1 : 0 },
    chiFinOpt: { value: new THREE.Vector4(LAY.seam, LAY.edge, LAY.fold, material.userData?.chiLaid ? 1 : 0) },
  };
  uniformsOf.set(material, uniforms);
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    if (!ANCHORS.every(a => shader.fragmentShader.includes(a)) || !shader.vertexShader.includes('#include <begin_vertex>')) return;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'attribute vec3 chiLayPos;\nvarying vec3 vChiFabricP;\nvarying vec3 vChiFabricN;\nvarying vec3 vChiWarp;\nvarying vec3 vChiLayP;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX}`);
    shader.fragmentShader = DECLARE + shader.fragmentShader
      .replace(PHYSICAL, `${PHYSICAL}${SILK_LOBE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${ROUGHNESS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${NORMAL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${SHEEN}`);
  };
  material.customProgramCacheKey = () => `${priorKey}|${KEY}`;
  material.needsUpdate = true;
  return cloth;
}

/** A hat's band: a felt or plush hat modelled without one (a derby, a top hat, a lady's) gets a
 * grosgrain ribbon round the foot of its crown, `width` deep, a shade off the felt in colour and
 * glossier, drawn by the trims' ribbon (T-3553 round 8). The crown's foot is read off its wall
 * (points between `wall` of its widest reach, facing out level): the lowest of them at each of
 * `sectors` bearings round it, and the highest of those, so the band lies on the crown all round
 * even where a lady's brim is cocked up. */
export const HAT_BAND = Object.freeze({ width: .024, wall: [.2, .8], level: .6, sectors: 12, lift: .002, shade: 1.6, add: .006 });
/* T-4455: `root` is the figure's own root; the band is measured in the hat's units under it. Every
 * figure of an export shares its hat's material, and a varied person's hat is their own moved copy
 * of the geometry: a band measured on one figure's hat lay on every other's at that height. So the
 * geometry each material was banded on is kept (`bandedFrom`), and a figure whose hat is not that
 * one wears a twin of the material with its own band (`chiBandOwned`; humans.js disposes it with
 * the figure). Same program: only the band's uniforms differ. */
const BAND_REL = new THREE.Matrix4();
const bandedFrom = new WeakMap();
export function hatBand(mesh, root = null) {
  const m = Array.isArray(mesh?.material) ? mesh.material[0] : mesh?.material, cloth = m ? clothFor(m) : null;
  if (!(cloth === HATS.felt || cloth === HATS.plush)) return null;
  const from = bandedFrom.get(m);
  if (m.userData?.chiFinery && (from === undefined || from === mesh.geometry)) return null;
  if ((mesh.parent?.children ?? []).some((o) => o !== mesh && o.isMesh && /^headwear__.*(band|ribbon)/.test(o.material?.name ?? ''))) return null;
  const p = mesh.geometry?.attributes?.position, nm = mesh.geometry?.attributes?.normal; if (!p || !nm || p.count < 24) return null;
  let cx = 0, cz = 0; for (let i = 0; i < p.count; i++) { cx += p.getX(i); cz += p.getZ(i); } cx /= p.count; cz /= p.count;
  let rmax = 0; for (let i = 0; i < p.count; i++) rmax = Math.max(rmax, Math.hypot(p.getX(i) - cx, p.getZ(i) - cz));
  const K = HAT_BAND.sectors, low = new Array(K).fill(Infinity);
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i) - cx, dz = p.getZ(i) - cz, r = Math.hypot(dx, dz);
    if (r < HAT_BAND.wall[0] * rmax || r > HAT_BAND.wall[1] * rmax) continue;
    // the wall faces out (or in, as a double-sided hat may be drawn), level
    if (Math.abs(nm.getX(i) * dx + nm.getZ(i) * dz) / r < HAT_BAND.level || Math.abs(nm.getY(i)) > HAT_BAND.level) continue;
    const k = Math.floor(((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI)) * K) % K;
    low[k] = Math.min(low[k], p.getY(i));
  }
  const seen = low.filter(Number.isFinite); if (seen.length < K * 2 / 3) return null;
  // a metre in the hat's own units: its scale under the figure's root (T-4455: not the root's own
  // scale, a varied person's height, which the first figure of a parse would leave on the
  // material every figure of it shares; without a root, its world scale as before)
  const rel = root?.matrixWorld && mesh.matrixWorld ? BAND_REL.copy(root.matrixWorld).invert().multiply(mesh.matrixWorld) : mesh.matrixWorld;
  const e = rel?.elements, upm = e ? 1 / (Math.hypot(e[0], e[1], e[2]) || 1) : 1;
  const foot = Math.max(...seen) + HAT_BAND.lift * upm, half = HAT_BAND.width * upm / 2;
  const rgb = [m.color?.r ?? 0, m.color?.g ?? 0, m.color?.b ?? 0].map((c) => Math.min(1, c * HAT_BAND.shade + HAT_BAND.add));
  const chiFinery = { fin: [foot, foot + 2 * half, upm, 0], pat: [0, 0, 0, 0], patRgb: [0, 0, 0], bands: [[foot + half, half, 1, 0]], bandRgb: [rgb] };
  if (m.userData?.chiFinery) {
    // Banded for another figure's hat: the same band needs nothing, another a twin of its own.
    if (JSON.stringify(m.userData.chiFinery) === JSON.stringify(chiFinery)) return { foot, half };
    const twin = m.clone();
    twin.userData = { ...twin.userData, chiFinery, chiBandOwned: true };
    if (Array.isArray(mesh.material)) { mesh.material = [...mesh.material]; mesh.material[0] = twin; } else mesh.material = twin;
    bandedFrom.set(twin, mesh.geometry);
    return { foot, half, twin };
  }
  m.userData = { ...m.userData, chiFinery };
  bandedFrom.set(m, mesh.geometry);
  return { foot, half };
}

/**
 * T-4309 (H24): a shoe's or boot's own foot, heel and length in its bind pose, for its creases
 * (the vamp bends about two thirds of the way from heel to toe; the ankle wrinkles a third of a
 * foot's length above the sole). The bodies stand facing +z. A tall boot is two pieces of one
 * material, the foot and the leg: the foot is the lower. Kept on the material (`chiHideBox`:
 * foot y, heel z, 1 / length, 0, in the mesh's own units) before it is patched; a material some
 * other figure's shoes already measured is left as it is (the figures of an export are one size
 * in their bind pose).
 */
export function hideBoxes(root) {
  const lowest = new Map();
  root?.traverse((mesh) => {
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || m.userData?.chiHideBox || !/^footwear/.test(m.name ?? '') || !hideFor(m.name)) continue;
      const g = mesh.geometry;
      if (!g?.attributes?.position) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox;
      if (!(b.max.z - b.min.z > 1e-6) || (lowest.get(m)?.min.y ?? Infinity) <= b.min.y) continue;
      lowest.set(m, b);
    }
  });
  for (const [m, b] of lowest) m.userData = { ...m.userData, chiHideBox: [b.min.y, b.min.z, 1 / (b.max.z - b.min.z), 0] };
  return lowest.size;
}

/**
 * T-4309 round 11 (LAY): the arm's line of the body a patterned garment is skinned to, in the mesh's
 * own units: [shoulder |x|, y, z, 1], from its upperarm bone's bind (the bind pose holds the arm
 * out level: its hand at the shoulder's height); null for a rig without one, or not so held.
 */
export function armOf(mesh) {
  const bones = mesh?.skeleton?.bones, inv = mesh?.skeleton?.boneInverses;
  if (!mesh?.isSkinnedMesh || !bones || !inv) return null;
  const at = (name) => {
    const i = bones.findIndex((b) => b.name === name);
    return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(inv[i].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);
  };
  const sh = at('upperarm_l') ?? at('upperarm_r'), hand = at('hand_l') ?? at('hand_r');
  if (!sh || !hand || Math.abs(hand.y - sh.y) > .1 * Math.abs(hand.x - sh.x)) return null;
  // T-4542: under a working waistcoat the sleeve's lay begins where the waistcoat covers it (human-pits.js
  // easeArmholes). From the shoulder on, what its armhole showed behind the joint lay round the body, where
  // the cloth faces up, and a check was drawn out there into slanting streaks.
  const from = mesh.userData?.sleeveFrom;
  return [from > 0 ? Math.abs(sh.x) * from : Math.max(Math.abs(sh.x), LAY.armFloor), sh.y, sh.z, 1];
}
/**
 * T-4732 round 15 (LAY.down): a garment's points as they stand with each upper arm swung down
 * LAY.down degrees from level about the body's forward axis (z), at its upperarm joint, the arm's
 * bones below it going with it, every other bone at its bind: each point moved by its own skin
 * weights (linear blend, as the page skins it), in the mesh's own units, as an attribute of its own.
 * Null for an unskinned mesh, a level past LAYDOWN_LODS, a rig without an upper arm, or a garment
 * with no weight on an arm (no point moves). Kept by geometry.
 */
const downs = new WeakMap();
/** A geometry's own points, copied (its position read through its accessors: quantized or interleaved alike). */
export function ownPoints(geometry) {
  const pos = geometry.attributes.position, L = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { L[i * 3] = pos.getX(i); L[i * 3 + 1] = pos.getY(i); L[i * 3 + 2] = pos.getZ(i); }
  return new THREE.BufferAttribute(L, 3);
}
export function layDown(mesh) {
  const g = mesh?.geometry, pos = g?.attributes?.position;
  if (!pos) return null;
  if (downs.has(g)) return downs.get(g);
  const bones = mesh.skeleton?.bones, inv = mesh.skeleton?.boneInverses, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  let out = null;
  if (mesh.isSkinnedMesh && bones && inv && si && sw && LAYDOWN_LODS.test(mesh.name ?? '')) {
    const arm = new Array(bones.length).fill(null), pit = {};
    for (const side of ['l', 'r']) {
      const k = bones.findIndex((b) => b.name === `upperarm_${side}`);
      if (k < 0) continue;
      const J = new THREE.Vector3().setFromMatrixPosition(inv[k].clone().invert());
      const Jm = J.clone().applyMatrix4(mesh.bindMatrixInverse);
      pit[Jm.x >= 0 ? 'l' : 'r'] = Jm;
      const a = (J.x >= 0 ? -1 : 1) * LAY.down * Math.PI / 180;
      const A = new THREE.Matrix4().makeTranslation(J.x, J.y, J.z).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(new THREE.Matrix4().makeTranslation(-J.x, -J.y, -J.z));
      const mark = (b) => { const i = bones.indexOf(b); if (i >= 0) arm[i] = A; for (const c of b.children) if (c.isBone) mark(c); };
      mark(bones[k]);
    }
    const L = new Float32Array(pos.count * 3), v = new THREE.Vector3(), t = new THREE.Vector3(), acc = new THREE.Vector3();
    let moved = false;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      let onArm = 0;
      for (let j = 0; j < 4; j++) if (arm[si.getComponent(i, j)] && sw.getComponent(i, j) > 0) onArm += sw.getComponent(i, j);
      if (onArm > 0) {
        v.applyMatrix4(mesh.bindMatrix); acc.set(0, 0, 0); let ws = 0;
        for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (!(w > 0)) continue; const A = arm[si.getComponent(i, j)]; t.copy(v); if (A) t.applyMatrix4(A); acc.addScaledVector(t, w); ws += w; }
        v.copy(acc.multiplyScalar(1 / (ws || 1))).applyMatrix4(mesh.bindMatrixInverse); moved = true;
        // LAY.pit: the side below the armhole back to its bind, faded in below the arm's line and out
        // toward the side seam (the joint's height and reach in the mesh's own units, its own side's).
        t.fromBufferAttribute(pos, i);
        const jt = t.x >= 0 ? pit.l ?? pit.r : pit.r ?? pit.l;
        if (jt) {
          const r = Math.abs(jt.x), f = THREE.MathUtils.smoothstep(jt.y - t.y, LAY.pit[0] * r, LAY.pit[1] * r) * THREE.MathUtils.smoothstep(Math.abs(t.x), LAY.pit[2] * r, LAY.pit[3] * r);
          if (f > 0) v.lerp(t, f);
        }
      }
      L[i * 3] = v.x; L[i * 3 + 1] = v.y; L[i * 3 + 2] = v.z;
    }
    if (moved) out = new THREE.BufferAttribute(L, 3);
  }
  downs.set(g, out);
  return out;
}
/**
 * T-4309 round 11 (LAY): a lapel's lay: the coat front turned back over its roll line, as a lapel
 * is cut, so its stripes are the front's (upright) mirrored in that line. The roll line is the
 * lapel's inner edge, the least |x| at each height of its +x half (the shader mirrors |x|), fitted
 * by least squares; at a slant a from upright the stripes run at 2a, leaning out at the top.
 * Returns [[way across], [way along]] on ( |x|, y, z ), or null; kept by geometry.
 *
 * T-4309 round 12 (the round-11 review: "the pinstripes kink across them", materials/wool.jpg):
 * `points`, where given, the only points read. A sack coat's lapel facing (human-menswear.js
 * splitLapelSilk: on a sack coat it is cut in the coat's own cloth and pattern) shares its tie's
 * whole list of points, the knot's among them, so read whole its "inner edge" was the tie's, upright
 * at the middle of the chest, and its stripes stood upright over the lapel piece's, which lean at
 * twice the roll line's slant: the two met in steps at the notch. layPatterns lays a lapel and
 * its facing alike, by the facing's own front (facingLay).
 */
const lays = new WeakMap();
/** The points a geometry's own triangles use (all of them where it has no index). */
export function usedPoints(geometry) {
  const p = geometry?.attributes?.position, idx = geometry?.index;
  if (!p) return [];
  if (!idx) return Array.from({ length: p.count }, (_, i) => i);
  const seen = new Uint8Array(p.count);
  for (let t = 0; t < idx.count; t++) seen[idx.getX(t)] = 1;
  const out = [];
  for (let i = 0; i < p.count; i++) if (seen[i]) out.push(i);
  return out;
}
export function lapelLay(geometry, points = null) {
  if (!points && lays.has(geometry)) return lays.get(geometry);
  const p = geometry?.attributes?.position;
  let out = null;
  if (p) {
    const used = points ?? Array.from({ length: p.count }, (_, i) => i);
    let lo = Infinity, hi = -Infinity;
    for (const i of used) if (p.getX(i) > 0) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); }
    const K = 12, inner = new Array(K).fill(Infinity);
    if (hi > lo) for (const i of used) {
      if (!(p.getX(i) > 0)) continue;
      const k = Math.min(K - 1, Math.floor((p.getY(i) - lo) / (hi - lo) * K));
      inner[k] = Math.min(inner[k], p.getX(i));
    }
    const pts = inner.map((x, k) => [lo + (k + .5) * (hi - lo) / K, x]).filter(([, x]) => Number.isFinite(x));
    if (pts.length >= 4) {
      const my = pts.reduce((a, q) => a + q[0], 0) / pts.length, mx = pts.reduce((a, q) => a + q[1], 0) / pts.length;
      const sxy = pts.reduce((a, q) => a + (q[0] - my) * (q[1] - mx), 0), syy = pts.reduce((a, q) => a + (q[0] - my) ** 2, 0);
      const a = Math.atan(sxy / syy);   // the roll line's slant from upright, out at the top
      if (Number.isFinite(a) && Math.abs(a) < Math.PI / 4) out = [[-Math.cos(2 * a), Math.sin(2 * a), 0, 1], [Math.sin(2 * a), Math.cos(2 * a), 0, 0]];
    }
  }
  if (!points) lays.set(geometry, out);
  return out;
}
/** T-4309 round 12: a lapel's facing, its own piece (human-menswear.js splitLapelSilk, FACING). */
export const FACING_PIECE = /(^|_)lapel_silk(_|$)/;
/**
 * T-4309 round 12: a lapel's lay where it has a facing. The facing (human-frockcoat.js faceLapels,
 * human-trim.js) is what shows of the lapel, down to the top button, so its own inner edge is the
 * roll line; the lapel piece beside it (same parent) keeps the notch and the collar's end, and is
 * laid the same, so the stripes run on from one to the other across the notch. A facing is read
 * from its own front points only: not its tie's, nor the covered hip buttons drawn in the same mesh
 * behind. Null where neither has one (lapelLay then reads the piece itself).
 */
const faced = new WeakMap();
export function facingLay(mesh) {
  const facing = FACING_PIECE.test(mesh?.name ?? '') ? mesh
    : (mesh?.parent?.children ?? []).find((o) => o !== mesh && o.isMesh && FACING_PIECE.test(o.name ?? ''));
  const g = facing?.geometry, p = g?.attributes?.position, nrm = g?.attributes?.normal;
  if (!p) return null;
  if (faced.has(g)) return faced.get(g);
  const used = usedPoints(g);
  let z0 = Infinity, z1 = -Infinity; for (const i of used) { z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); }
  const front = used.filter((i) => p.getZ(i) > (z0 + z1) / 2 && (!nrm || nrm.getZ(i) > .2));
  const lay = front.length ? lapelLay(g, front) : null;
  faced.set(g, lay);
  return lay;
}
/**
 * T-4309 round 11 (LAY): before fabric.js patches a figure, a patterned garment learns its arm's
 * line (`chiFinArm`), and a lapel or revers wearing one takes a twin of its material with its own
 * lay (`chiLay`; `chiBandOwned`, so humans.js disposes it with the figure, as a hat band's twin).
 * The twin keeps the hooks already chained on the material (a person's weather, confidence), not
 * fabric.js's own, which it is given fresh. A material fabric.js has patched already is left alone.
 * Returns the twins made.
 */
export function layPatterns(root) {
  const twins = [];
  // T-4732 round 15 (LAY.down): a patterned material is laid arms down where some piece it draws
  // moves with an arm and none is a far level; then every piece it draws carries its arms-down points
  // (a piece no arm moves, its own points copied), before any material is passed over as patched.
  // A figured cloth (LAY.figured: dots, sprigs, a damask) keeps its figures on the bind pose.
  const users = new Map();
  root?.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    for (const m of [mesh.material].flat()) { const k = m?.userData?.chiFinery?.pat?.[0]; if (k > .5 && !LAY.figured.includes(Math.round(k))) (users.get(m) ?? users.set(m, []).get(m)).push(mesh); }
  });
  for (const [m, meshes] of users) {
    if (!m.userData.chiLaid) {
      if (meshes.some((o) => o.isSkinnedMesh && !LAYDOWN_LODS.test(o.name ?? '')) || !meshes.some((o) => layDown(o))) continue;
      m.userData = { ...m.userData, chiLaid: true };
      const u = uniformsOf.get(m); if (u) u.chiFinOpt.value.w = 1;
    }
    for (const o of meshes) if (!o.geometry.attributes.chiLayPos) o.geometry.setAttribute('chiLayPos', layDown(o) ?? ownPoints(o.geometry));
  }
  root?.traverse((mesh) => {
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const m = mesh.material;
    if (!(m?.userData?.chiFinery?.pat?.[0] > .5) || patched.has(m)) return;
    if (!m.userData.chiFinArm) { const arm = armOf(mesh); if (arm) m.userData = { ...m.userData, chiFinArm: arm }; }
    if (!LAY.lapel.test(mesh.name ?? '') || m.userData.chiLay) return;
    const lay = facingLay(mesh) ?? lapelLay(mesh.geometry);
    if (!lay) return;
    const twin = m.clone();
    for (const k of ['onBeforeCompile', 'customProgramCacheKey']) if (Object.prototype.hasOwnProperty.call(m, k)) twin[k] = m[k];
    twin.userData = { ...m.userData, chiLay: lay, chiBandOwned: true };
    mesh.material = twin;
    twins.push(twin);
  });
  return twins;
}

/** Every plain garment under a loaded human, and its metal fittings (metalFor). Returns the names of the materials clothed. */
export function clothHuman(root) {
  const names = new Set();
  hideBoxes(root);
  layPatterns(root);
  root?.traverse(node => {
    if (!node.isMesh) return;
    hatBand(node, root);
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) { if (metalFor(m)) domeMetal(node); if (patchFabric(m)) names.add(m.name); }
  });
  return [...names];
}
