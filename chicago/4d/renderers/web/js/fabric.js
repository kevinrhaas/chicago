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
  wool: Object.freeze({ pitch_m: .0024, weave: .8, heather: .12, rumple: 1, sheen: .25, twill: 1 }),
  // T-4309 (H24): a cotton drill's smooth, flat fibres show little of a wool's halo edge-on; at .16
  // the two read alike under one moving light (tools/test_fabric_swatches.mjs), so cotton .04,
  // wool .22, felt's nap .55.
  cotton_twill: Object.freeze({ pitch_m: .003, weave: .8, heather: .1, rumple: 1, sheen: .04, twill: 1 }),
  linen: Object.freeze({ pitch_m: .0018, weave: .5, heather: .06, rumple: .8, sheen: .1, twill: 0 }),
});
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
  straw: Object.freeze({ pitch_m: .003, weave: 1.1, heather: .22, rumple: .35, sheen: .12, twill: 0, rough: .7 }),
  ribbon: Object.freeze({ pitch_m: .0009, weave: .9, heather: .03, rumple: .15, sheen: .3, twill: 0, rough: .55 }),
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
export const NECK_SILK = Object.freeze({ pitch_m: .0009, weave: .5, heather: .03, rumple: .4, sheen: .3, twill: 1, lustre: 1.6 });
/**
 * T-4309 (H24): a silk the record names (WORN below): a dress silk's fine plain weave, hardly any
 * heather (a reeled thread takes its dye evenly), crisp small rumples, and its lustre. `rough_to`
 * is the most roughness it is drawn with (a silk is never as matt as the cotton its body's
 * material was exported as). A garment's finery `silk` (human-finery.js) is the same answer by
 * degrees, on any cloth. Reconstructed (liberty L-drape-3553).
 */
export const SILK = Object.freeze({ pitch_m: .0007, weave: .35, heather: .025, rumple: .7, sheen: .26, twill: 0, lustre: 1, rough_to: .6 });
/** How much brighter than a wool's a full finery silk's highlight is drawn (by its `silk`, 0..1). */
export const FINERY_LUSTRE = 2.2;
/**
 * T-4309 round 9 (an independent reviewer, 2026-12-26: "Silk yoke shows glossy black holes"): jet
 * beading's bead. The trim drew its beads in cells a fifth of the band's half-width along and half
 * of it across, so the bead grew with the band: Mrs. Armour's 13 cm bodice yoke of jet wore glossy
 * black beads 17 by 20 mm (tools/test_figure_shadow_acne.mjs part 3), her hem 5 by 6 mm, her skirt's
 * hem 7 by 8 mm. Embroidered jet is a bead of a few millimetres. `pitch_m`: one bead's cell (the
 * bead is about 0.6 of it, 3.7 mm), the same on every band; `cover`: the share of a cell a bead
 * covers, what the beading fades to once a cell is under about three pixels. Reconstructed (liberty L-drape-3553).
 */
export const JET = Object.freeze({ pitch_m: .006, cover: .3 });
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
/** Tag a figure's own garment materials with their record's cloth (wornCloths), before clothHuman. */
export function wearCloths(root, worn) {
  const by = wornCloths(worn);
  if (!root || !Object.keys(by).length) return by;
  root.traverse((node) => {
    if (!node.isMesh) return;
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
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
export const METAL = Object.freeze({ name: /^accessory__(brass|gilt_buttons|white_metal_buttons)/, metalness: .9 });
export function metalFor(material) {
  if (!material?.isMeshStandardMaterial || !METAL.name.test(material.name ?? '')) return null;
  material.metalness = Math.max(material.metalness ?? 0, METAL.metalness);
  return material;
}

const KEY = 'chicago-fabric-v3';
const VERTEX = `
  vChiFabricP = position;
  vChiFabricN = normal;`;
const DECLARE = `
uniform vec4 chiFabric;
uniform vec2 chiFabricWear;
uniform vec4 chiHide;         // a hide's grain, crease, polish, nap (0 0 0 0: a cloth)
uniform vec4 chiHideBox;      // footwear: its foot (y), its heel (z), 1 / its length, 0
uniform float chiLustre;      // how much brighter than a wool's its highlight is (a silk)
uniform vec4 chiFin;          // garment's own y from, y to (bind units), units a metre, silk
uniform vec4 chiFinPat;       // pattern kind, repeat (bind units), contrast, velvet
uniform vec3 chiFinPatRgb;
uniform vec4 chiFinBand[ 4 ]; // centre y, half width (bind units), kind, a second number
uniform vec3 chiFinBandRgb[ 4 ];
varying vec3 vChiFabricP;
varying vec3 vChiFabricN;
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
    vec3 an = abs( normalize( vChiFabricN ) );
    // Across the cloth and up it: the bind pose stands upright, so the vertical
    // runs up every garment; across is whichever horizontal axis the face turns from.
    // The two ways across are blended where the face turns between them (switched outright, the
    // wales met in a hard zigzag down the side of every coat).
    float side = smoothstep( -0.2, 0.2, an.x - an.z );
    vec2 uv = vec2( mix( p.x, p.z, side ), p.y );
    if ( an.y > 0.75 ) uv = p.xz;
    vec2 t = uv / chiFabric.x;
    // T-4309 round 10: each wave of the weave weighed by its own rate (chiBand, FILTER): a twill's
    // wale runs along t.x + t.y, its harmonic at twice that; a plain weave is the two diagonals
    // sin( x ) sin( y ) = ( cos( x - y ) - cos( x + y ) ) / 2. Its relief's slope is taken by hand
    // (chiFabricDH, the same waves' derivatives times the phases' own rates), not by dFdx of the
    // height, which a 2x2 quad shares and so aliases from a quarter cycle a pixel.
    float ws = t.x + t.y, wd = t.x - t.y;
    vec2 dws = vec2( dFdx( ws ), dFdy( ws ) ), dwd = vec2( dFdx( wd ), dFdy( wd ) );
    float fs = length( dws ), fd = length( dwd );
    float bs = chiBand( fs ), b2 = chiBand( 2.0 * fs ), bd = chiBand( fd );
    float twill = sin( 6.2831853 * ws ) * bs + 0.35 * sin( 12.566371 * ws + 1.3 ) * b2;
    float plain = 0.5 * ( cos( 6.2831853 * wd ) * bd - cos( 6.2831853 * ws ) * bs );
    float weave = mix( plain, twill * 0.75, chiFabricWear.y );
    float twillS = 6.2831853 * cos( 6.2831853 * ws ) * bs + 4.3982297 * cos( 12.566371 * ws + 1.3 ) * b2;
    float plainS = 3.1415927 * sin( 6.2831853 * ws ) * bs, plainD = -3.1415927 * sin( 6.2831853 * wd ) * bd;
    chiFabricDH = ( mix( plainS, twillS * 0.75, chiFabricWear.y ) * dws + ( 1.0 - chiFabricWear.y ) * plainD * dwd ) * chiFabric.y * 0.0004;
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
    diffuseColor.rgb *= 1.0 + chiFabric.z * ( heather - 0.5 ) * 2.0 + chiFabric.y * 0.07 * weave
      + ( 1.0 - chiFabricWear.y ) * ( slub - 0.5 ) * 0.14;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ) * 1.12, worn * 0.18 );
    // The height the shading normal is tipped by, in metres: a fraction of a
    // millimetre of thread relief, a millimetre or two of rumple.
    chiFabricH = ( rumple - 0.5 ) * chiFabric.w * 0.6;
    chiFabricGloss = worn;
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
    vec3 base = diffuseColor.rgb;
    float kind = chiFinPat.x;
    if ( kind > 0.5 ) {
      vec2 q = ru / max( chiFinPat.y, 1e-4 );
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
        float bead = smoothstep( 0.38, 0.24, length( fract( bq + vec2( 0.5 * floor( bq.y ), 0.0 ) ) - 0.5 ) );
        bead = mix( ${JET.cover.toFixed(2)}, bead, clamp( 1.5 - chiJetFw * 3.0, 0.0, 1.0 ) );
        c = mix( base * 0.6, col, bead );
        chiFinGloss += bead * 0.85;
        chiFabricH += bead * 0.0008;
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
    // Velvet: a dark face and a bright rim (the rim in the sheen below).
    diffuseColor.rgb *= 1.0 - 0.22 * chiFinPat.w;
  }`;
const ROUGHNESS = `
  roughnessFactor = clamp( roughnessFactor - chiFabricGloss * 0.12, 0.35, 1.0 );
  roughnessFactor = clamp( roughnessFactor * ( 1.0 - 0.6 * chiFin.w ) - chiFinGloss * 0.3, 0.16, 1.0 );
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
    float chiLus = 1.0 + chiLustre + chiFin.w * ${FINERY_LUSTRE.toFixed(1)};
    reflectedLight.directSpecular *= chiLus;
    reflectedLight.indirectSpecular *= 1.0 + 0.5 * ( chiLus - 1.0 );
  }`;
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
  const prior = material.onBeforeCompile;
  const hadKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const priorKey = hadKey ? String(material.customProgramCacheKey())
    : (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile ? prior.toString() : '');
  const uniforms = {
    chiFabric: { value: new THREE.Vector4(cloth.pitch_m,
      portableCoatThreads(material) ? 0 : cloth.weave,
      portableCoatThreads(material) && material.map ? 0 : cloth.heather, cloth.rumple * .01) },
    chiFabricWear: { value: new THREE.Vector2(cloth.sheen, cloth.twill) },
    chiHide: { value: new THREE.Vector4(...hide) },
    chiHideBox: { value: new THREE.Vector4(...(material.userData?.chiHideBox ?? [0, 0, 0, 0])) },
    chiLustre: { value: cloth.lustre ?? 0 },
    ...fineryUniforms(material.userData?.chiFinery),
  };
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    if (!ANCHORS.every(a => shader.fragmentShader.includes(a)) || !shader.vertexShader.includes('#include <begin_vertex>')) return;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vChiFabricP;\nvarying vec3 vChiFabricN;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX}`);
    shader.fragmentShader = DECLARE + shader.fragmentShader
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

/** Every plain garment under a loaded human, and its metal fittings (metalFor). Returns the names of the materials clothed. */
export function clothHuman(root) {
  const names = new Set();
  hideBoxes(root);
  root?.traverse(node => {
    if (!node.isMesh) return;
    hatBand(node, root);
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) { metalFor(m); if (patchFabric(m)) names.add(m.name); }
  });
  return [...names];
}
