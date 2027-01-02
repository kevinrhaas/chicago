// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Skin, hair and eyes for every portable human (T-3400).
 *
 * Kevin, 2026-11-06, of Hans on his brougham: "he looks too smooth and not
 * real ... set us on a path for all humans to look photographic realistic".
 * The exported skin is a MakeHuman colour map on a smooth body, the hair a
 * masked card cap with one round highlight, the eyes a matte white. 1904's
 * phone memory is at its ceiling, so, like fabric.js beside it, this adds NO
 * texture: a shader patch that reads each body's own bind pose, in metres.
 *
 * Skin:
 *  - pores and the fine furrows of the skin's surface, tipping the shading
 *    normal (no geometry changes): one tile of them (tools/skin_pores.mjs,
 *    T-3553), its mip levels fading them before they can alias, so they show
 *    only up close;
 *  - colour that is not one surface: blotches of blood under the skin pushed
 *    toward red, others toward a browner tone, a few percent each;
 *  - an uneven sheen: some places a little oilier, pores matte;
 *  - light that goes INTO skin: the diffuse is lit from a smoothed normal
 *    (red most of all, so pores read in the highlight and not as grit), through
 *    a table of how skin spreads light by the surface's curvature, so a nose or
 *    an ear glows red at the shadow's edge and a cheek barely does (T-3553,
 *    skin-light.js; until 2026-12-24 one warm wrap past the terminator);
 *  - a faint grazing bloom: the fine hair on every face.
 * Hair: a Kajiya-Kay strand highlight in two lobes, a pale one and one tinted
 * by the hair's own colour, both stretched ACROSS the strands, which run from
 * the crown down and out; the cap's own round highlight is rubbed out.
 * Eyes: wet, so they catch the light; the sclera a little less paper-white.
 * T-3414: the iris and pupil take a domed cornea's normals (from each eye's
 * own disc), so the sun and sky make a small sharp highlight on them that
 * turns with the gaze; the white is shaded toward the corners the lids cover.
 *
 * Everything is a reconstructed rendering choice; no likeness of anyone's
 * skin, hair or eyes is claimed (liberty L418, its skin and hair supplement).
 *
 * T-3553: the one texture this file does read is a person's own skin sheet, where a
 * person has one (two stand-ins, William and Sarah Grey: tools/bake_likeness_skin.py lays
 * the owner's pictures of each stand-in on the face fitted to them). It is fetched when
 * that person is first drawn, never at boot, and is still a uniform: the program is shared.
 * Where that person's hair stands out of the skin, the near levels' skin is drawn in finer
 * triangles (human-fine.js), so a top knot or a curl has vertices of its own.
 *
 * Per-body differences are UNIFORMS, never code, so every body shares one skin
 * program and one hair program. The cache key names the chain beneath, as
 * confidence.js requires of a hook it chains beneath (and as fabric.js does).
 */
import * as THREE from 'three';
import { PhotoFacePages, PHOTO_FACE_BUDGET, faceBlend } from './photo-face-pages.js';
import { dressLooks, EYE_COLOUR } from './human-looks.js';
import { hairFor, HAIR_COLOURS } from './human-hair-styles.js';
import { setLidRest, seatedRest } from './human-variation.js';
import { fineCells, fineOf } from './human-fine.js';
import { teethStrip, teethOf, createMouth, drawnTeeth, drawnLook, TEETH_DRAWN } from './human-mouth.js';
import { skinLightUniforms, SKIN_LIGHT_DECLARE, SKIN_CURVATURE, diffusedLight, PORE_TILE, CURVATURE_VERTEX_DECLARE, CURVATURE_VERTEX, skinCurvature, SURFACE, TRANSMISSION, SKIN_TRANSMIT_DECLARE } from './skin-light.js';

/** Strengths. Pores, lines and mottle are 0..1 multipliers; scatter the glow. Oil: how far the
 * oiliest blotch lowers the roughness (H11: 0.14 took it to 0.41, glossier than skin measures;
 * skin-light.js SURFACE). */
export const SKIN = Object.freeze({ pores: 1, lines: 1, mottle: 1, scatter: 1, oil: .06, fuzz: .05, roughness: .55, lip_tone: .6, environment: 2.1 });
export const HAIR = Object.freeze({ primary: .5, secondary: .45, shift: .12, roughness_floor: .82 });
// T-4846: broaden the white's reflection where the globe and the steeper
// cornea catch the same light. Keep a single sharp catchlight on the cornea.
export const EYES = Object.freeze({ roughness: .37, unsplit_roughness: .16, sclera_value: .78, cornea_roughness: .14, cornea_sky: 1.4, cornea_radius_m: .0078, corner_shade: .22, like_sky: 1.8, sclera_sky: 1.2, photo_cornea_roughness: .14, photo_sclera_roughness: .3, photo_sky: 2.1, photo_corner_shade: .12, photo_white_min: .2, photo_white_max: .52,
  // T-4298: the lids' shade on the eye, fixed to the head (see EYE_LIDS_VERTEX).
  lid_upper: .3, lid_lower: -.36, lid_upper_shade: .62, lid_lower_shade: .22, lid_soft: .34, cornea_globe: .65,
  // T-4298, second round: the lids' lines fitted to each face (fitLidShade), arched to the corners, and the tear line.
  lid_arch: .55, lid_upper_span: [.22, .62], lid_lower_span: [-.62, -.2], tear: .5, tear_width: .05 });

/** A photographed white includes the lid's shade; bound its albedo before lighting it again. */
export function photoSclera(rgb) {
  const value = Math.max(EYES.photo_white_min, Math.min(EYES.photo_white_max, rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722));
  return [value * 1.04, value, value * .96];
}

/** Relight an iris under the same exposure/white balance as its photographed white. */
export function photoIrisGain(white) {
  const albedo = photoSclera(white);
  return white.map((v,i) => Math.max(.25, Math.min(4, albedo[i] / Math.max(.005,v))));
}

/** What a material of a portable human is, by the contract's slot names (HUMAN-ASSET-CONTRACT § 5). */
export function surfaceFor(material) {
  const name = material?.name ?? '';
  if (/^skin($|__)/.test(name)) return 'skin';
  if (/^hair($|__)/.test(name)) return 'hair';
  if (/^eyes($|__(sclera|iris|pupil)$)/.test(name)) return 'eyes';
  return null;
}

const KEY = { eyeLids: 'chicago-eye-lids-v1', skin: 'chicago-skin-v4', hair: 'chicago-hair-v1', sclera: 'chicago-sclera-v2', eyeEnvironment: 'chicago-eye-environment-v1', iris: 'chicago-iris-v1' };

// three r185 uses scene.environmentIntensity instead of a material's intensity
// when its environment comes from the scene. Preserve our skin/eye fill without
// claiming the scene's texture: GLTF disposal must never dispose the shared sky.
const ENVIRONMENT_DECLARE = 'uniform float chiEnvironmentScale;\n';
let environmentLight;
function environmentLighting() {
  // Geometry-only callers use three.core without its renderer shader library.
  // Resolve this chunk only when a shader actually includes environment light.
  return environmentLight ??= THREE.ShaderChunk.envmap_physical_pars_fragment
    .replaceAll(' * envMapIntensity;', ' * envMapIntensity * chiEnvironmentScale;');
}
// H11 (T-4297): skin's fill is diffuse. Its sky REFLECTION is the sky's own (SURFACE.sky_gloss),
// not SKIN.environment's 2.1, which mirrored the sky on every face as wax.
let skinEnvironmentLight;
const SKY_GLOSS_LINE = 'return envMapColor.rgb * envMapIntensity * chiEnvironmentScale;';
function skinEnvironmentLighting() {
  const chunk = environmentLighting();
  if (!chunk.includes(SKY_GLOSS_LINE)) return chunk;
  return skinEnvironmentLight ??= chunk.replace(SKY_GLOSS_LINE,
    `return envMapColor.rgb * envMapIntensity * chiEnvironmentScale * ${glsl(+(SURFACE.sky_gloss / SKIN.environment).toFixed(6))};`);
}
const environmentWatched = new WeakSet();
function watchEnvironment(mesh) {
  if (environmentWatched.has(mesh)) return;
  environmentWatched.add(mesh);
  const previous = mesh.onBeforeRender;
  mesh.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    previous?.call(this, renderer, scene, camera, geometry, material, group);
    material ??= Array.isArray(this.material) ? null : this.material;
    const uniform = patched.get(material)?.chiEnvironmentScale;
    if (uniform) uniform.value = material.envMap === null && scene?.environment && Number.isFinite(material.envMapIntensity)
      ? material.envMapIntensity : 1;
  };
}

/** Give an added photographic hair layer the same sky-fill policy as its skin.
 * r185 otherwise substitutes scene intensity for the material's own scale. The
 * shared sky texture stays scene-owned; no per-person environment is allocated. */
export function bindEnvironmentFill(mesh, scale = SKIN.environment) {
  const material=mesh?.material;
  if(!material?.isMeshStandardMaterial||material.userData.chiHumanEnvironment)return;
  const uniforms={chiEnvironmentScale:{value:1}};
  material.envMapIntensity=scale;
  chain(material,'chicago-photo-hair-environment-v1',uniforms,shader=>{
    shader.fragmentShader=ENVIRONMENT_DECLARE+shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>',environmentLighting);
  });
  patched.set(material,uniforms);material.userData.chiHumanEnvironment=uniforms;
  watchEnvironment(mesh);
}

// Shared: the bind pose in metres, and a small value noise.
const VERTEX_DECLARE = `
uniform mat4 chiSkinRest;
varying vec3 vChiSkinP;
varying vec3 vChiSkinN;
`;
const VERTEX = `
  vChiSkinP = ( chiSkinRest * vec4( position, 1.0 ) ).xyz;
  vChiSkinN = normalize( mat3( chiSkinRest ) * normal );`;
// T-3553: a person's own skin sheet also says how far their hair (and a beard) stands out from
// the fitted skin. The skin's own vertices are moved out that far, away from the head's upright
// middle line (from the middle between the ears' tops, the record's `axis_m` down: the crown's
// hair rises, the sides' and the back's stands straight out, a beard and the nape's out and
// down; the sheet's mask, red: a share of the record's reach), so the pictures' hair has the
// pictures' outline, as the bake measured it. The bind-pose position the fragment's pores and lines are
// placed by stays the bare skin's. The rest frame's own x and y, as they stand in view, go to
// the fragment: the grown surface's facing is kept on the sheet in that frame.
// The shade inside a mouth that opens (T-3553), everyone's. The inside of the mouth has an
// island of its own on the body's map (hm08: every body shares the layout): the rectangle
// u0..u1 from v0 up, less the corner the left hand's island reaches into (left of `hand_u`
// below `hand_v`: the tip of its middle finger, which lies below 0.881 there and, left of
// 0.751, up to 0.905; the mouth's island begins at u 0.758 and, left of `hand_u`, lies above
// 0.898). It keeps `dark` of its light back (the body's map paints it a lit salmon). A pictured strip of teeth behind the lips lies in the same shade
// while the mouth is shut (the lips of a face at rest do not seal, and a light line showed
// between them) and takes the light as the face moves into its smile, all of it by `lit_by`
// of the smile.
export const MOUTH_SHADE = Object.freeze({ u0: 0.7545, u1: 0.93, v0: 0.86, hand_u: 0.764, hand_v: 0.889, dark: 0.85, lit_by: 0.25 });
// T-4298 (People H12), round 11: the lining of the eye's socket. Every hm08 body's map gives the
// skin behind the lids (the conjunctiva, folded back from the lids' inner faces round to behind
// the globe) two islands of their own, painted a saturated red like the mouth's inside (green over
// red 0.12-0.16 on the three atlases, the skin's 0.42-0.53). It lies behind the globe, except at
// the inner corner, where the caruncle and the fold beside it show between the iris and the
// corner; an eye turned in toward the nose showed it as "a solid red wedge" filling the corner
// (the MacBook check on Metal 1x and 2x, and in software: eyes/1m-gaze-left). On the map each
// island is an ellipse, centre `centres` and half-axes `half` (map units), every vertex within
// `grow` of it on all 35 bodies at every level (and nothing else of the map: no vertex within
// `grow` lies more than 2.5 cm from an eye). Like the mouth's inside it takes no pores, no blood's
// glow and no light through.
// Round 12: round 11 turned it to the skin's own hue pinker, at the red paint's own lightness, and
// the round-11 pictures still showed "a pink-red patch at the near eye's inner corner" (Metal):
// paint as dark as the mouth's inside, lit as skin, reads as a sore. The conjunctiva and the
// caruncle are a pale, wet pink next to the white, whatever the skin's colour: `lining`, linear
// albedo, about three quarters of the white's lightness (the eyes' whites, about 0.5), its green
// over red 0.72 (the skin's 0.42-0.53, the old paint's 0.12-0.16).
export const EYE_SOCKET = Object.freeze({ centres: Object.freeze([Object.freeze([0.0443, 0.4093]), Object.freeze([0.1187, 0.4093])]),
  half: Object.freeze([0.0326, 0.0423]), grow: 1.1, lining: Object.freeze([0.5, 0.36, 0.34]) });
// Drawn teeth (T-3553), for everyone with no picture of their own: human-mouth.js stands two
// short rows of points behind a person's lips, and their place on the body's map lies outside
// it and says which row, how far across it and from gum to biting edge, and which set and
// tone (TEETH_DRAWN). They are drawn here from that place alone, with no picture.
//   upper, lower  where one tooth ends and the next begins from the row's middle out, as shares
//                 of half the row (an upper row's two incisors, canine and first premolar; a lower
//                 row's are narrower, and one more shows); a set makes them `size` larger or smaller a step
//   long          how far toward the row's edge each tooth reaches (the side incisors are shorter),
//                 `uneven` more or less by the set, its corners rounded off by `round`
//   gap, gum      the dark line between two teeth (a share of half the row), and where the gum ends
//   ivory, stain  the teeth's colour (linear) and what each tone multiplies it by; `gums` theirs
//   lit           how much light they keep in the mouth: at the row's middle and at its ends
//   under         ...and by the gum, under the lip, against the biting edge
//   gloss, shine  their roughness (wet enamel), and how much of the sky's and the sun's glint they keep in the mouth
//   dark          the mouth's dark past a tooth's edge and between two teeth
export const DRAWN_TEETH = Object.freeze({ upper: Object.freeze([0.33, 0.59, 0.88, 1.16]), lower: Object.freeze([0.2, 0.42, 0.7, 0.98]), size: 0.04,
  long: Object.freeze([1, 0.9, 0.97, 0.88, 0.84]), uneven: 0.05, round: 0.1, gap: 0.02, gum: Object.freeze([0.08, 0.16]),
  ivory: Object.freeze([0.8, 0.72, 0.56]), stain: Object.freeze([0.96, 0.92, 0.84]), gums: Object.freeze([0.42, 0.16, 0.15]),
  lit: Object.freeze([0.55, 0.25]), under: 0.7, gloss: 0.4, shine: 0.25, dark: Object.freeze([0.06, 0.03, 0.027]) });
const glsl = x => (Number.isInteger(x) ? x.toFixed(1) : String(x));   // a number as GLSL writes a float
// T-3553: a person's front picture, shown from the front. Their sheet gives each texel one
// colour, and hair that stands beside a face is seen from the front and from the side: the two
// pictures show different things there (the locks' fronts; the hair swept back over the ear),
// so the sheet, which takes the side pictures', drew the hair beside the face pale and streaked
// to someone in front of it. The front picture is kept as a picture too
// (tools/bake_likeness_skin.py front_layer), with where it is to be shown beside it, and laid
// on the skin by where each place stands. It is all of what the skin shows there for an eye
// within `full` of the line the picture was taken along (cosines), none of it past `from`, and
// only on what faces the picture (by `faces` of the grown surface's facing). `inset`: how far
// in from the picture's edge it is read (a share of it), so its neighbour on the file is not:
// two texels of the small blocks beside the picture, so one on a phone's half-size copy and
// half of one a level of the file further down, and still inside the margin the bake leaves
// round the head (about 0.02).
// It is laid on by where a place stands, not by what the camera saw, so it also says what it
// shows at each place, hair or skin, and is shown only on the same: where the two differ by
// `kind` it starts to give way, and by `other` it is not shown (hair that stands behind an ear
// took the ear's skin, pale scraps in the hair to someone a little to one side).
export const FRONT_VIEW = Object.freeze({ from: 0.72, full: 0.94, faces: 0.3, inset: 0.016, kind: 0.25, other: 0.75 });
// T-3553: hair that stands out is lit as the shape it stands in, and the underside of a beard
// (or of hair that hangs over a collar) faces the ground: lit as a ceiling it stood as a dark
// band under the jaw, which no picture of a beard shows (light goes into hair from its sides,
// and the picture laid on it already carries its shade). Where the grown surface of hair faces
// down by more than `from` (the down part of its facing), it is lit as its side is: the way
// straight out from the head's middle line, tipped down by `down`; all of it by `full`.
export const HAIR_UNDER = Object.freeze({ from: 0.25, full: 0.75, down: 0.2 });
// T-3553: a face from the library (tools/face_library.py; the owner, 2026-11-14: "build a
// library with variations that will work", then "MakeHuman skins only for now"). Everyone with
// no pictures of their own wore one of three skin atlases; a person the library gives a face
// (human-variation.js libraryFace) wears that atlas's face in place of the body's own, inside
// this rounded rectangle of the body's map (its units): from under the hairline to under the
// chin and across to in front of the ears, whole within and giving way to the body's skin
// across `feather`. Every hm08 atlas has its face there. The face lies under the person's own
// complexion and under the lips', the age's and the brow's work below, which read it as they
// read the body's map. `box` is the square of the map one face of the sheet covers.
// T-4297 (People H11), round 11: the body's skin beside a pictured face (T-3881 turned the neck,
// hands and ears to the photograph's own measured complexion, `tone_rgb`) is matched to the skin
// the picture actually shows at the jaw. The face is the picture (times its gain); the neck was the
// complexion measured from the source photograph, and on the children's library the two differ:
// Isabella Cooper's neck and shoulders were pinker and lighter than her face, her chin yellowish
// where it met the neck (the review, r10 skin/isabella-*, and the MacBook check on Metal: lower face
// blue over red 0.41, neck 0.46; neck 31% lighter). Once the picture is here the body takes its
// colour at `at` (the lower cheeks either side, on the hm08 map; inside every face's mask) read at
// mip level `lod` (a few millimetres of skin averaged), and its lightness relative to the body's own
// map at the same places, so it meets the face where they join and keeps its own shading elsewhere.
// Before the picture arrives (and for a face with no colour photograph) it is as it was.
export const FACE_NECK = Object.freeze({ at: Object.freeze([Object.freeze([0.905, 0.478]), Object.freeze([0.905, 0.556])]), lod: 3 });
// T-4297 (H11), round 12: "a pale dotted line along Isabella's hairline" and "a lighter band" across
// her forehead, in every light (round 11's pictures). The picture run drew her with each part of
// the hair set aside (the cards' lobes, specular and coverage changed nothing) and with no hair at
// all: the band is the photograph's own, its forehead lit by the photographer's lamp, 1.2 times her
// cheeks' lightness (tools/test_skin_eye_hair_r12.mjs), and between the cap's ragged spikes it is the
// dots. Lit again by the scene that baked-in light is a second one. A picture's skin lighter than
// `knee` times its own cheeks' (FACE_NECK's samples) keeps `keep` of what is over, on the brow only
// (body-map u under `brow`[0], fading out by `brow`[1]; the tile is stored turned, u running down the
// face), and never below `least` of itself (a picture whose jaw samples sit in shadow keeps its brow):
// the photograph's shine taken back there, the rest of the face and its features as they were.
export const FACE_SHINE = Object.freeze({ knee: 1.0, keep: 0.3, least: 0.85, brow: Object.freeze([0.815, 0.845]) });
export const FACE_LIBRARY = Object.freeze({ box: Object.freeze([0.734375, 0.390625, 0.984375, 0.640625]), centre: Object.freeze([0.8875, 0.515625]), half: Object.freeze([0.096875, 0.125]), round: 0.07, feather: 0.025 });
// T-3553: paint on a face (the owner, 2026-11-30: "you talk about how people blackened their faces
// and they don't show with blackened faces"). Wau-Bun, ch. XIX: Wells "had blackened his face before
// leaving the garrison, in token of his impending fate"; the war party from the Wabash, "On arriving
// at Chicago they blackened their faces", and Billy Caldwell's "Why have you blackened your faces? Is
// it that you are mourning for the friends you have lost in battle?". Black (charcoal in grease) is
// what is recorded; how far each laid it on, and the vermilion some add, are ours
// (docs/LIBERTIES.md L-1812-face-paint), so no two of a party wear it alike (the owner, 2026-11-08:
// Native people must not look identical). A jaunt stage's castmate wears one (`paint`); it is laid
// in the face's own frame (centimetres from between the eyes, as the age lines are), from the
// hairline to under the chin and back to before the ears, its edges rough as fingers leave them.
//   cover     where it lies: y from `chin` to `brow_top`, out to `ear` either side, forward of `back`
//   rough     how far its edges wander (cm), and how unevenly it is laid (a share)
//   black     the paint's colour (linear), red the vermilion's; roughness, a greased surface
//   kinds     the patterns: whole, streaked (finger-laid, skin between), above the mouth (mouth and
//             chin bare), and whole with vermilion under the eyes or across the brow
// T-4633: and vermilion alone, for the Lakota riders of the 1893 Wild West (Chicago Tribune, 8 May
// 1893: a rider "in war paint"; no account of that season gives a colour or a pattern, so these
// are ours, L-1893-wild-west-company-4633): bars across the cheeks, a band across the brow,
// finger strokes down the cheeks, a band across the eyes.
export const FACE_PAINT = Object.freeze({ chin: -11.2, brow_top: 6.2, ear: 6.6, back: -5.5, rough: 0.8, uneven: 0.16,
  black: Object.freeze([0.016, 0.015, 0.014]), red: Object.freeze([0.42, 0.035, 0.018]), roughness: 0.5,
  kinds: Object.freeze(['black', 'black_streaked', 'black_above_mouth', 'black_red_eyes', 'black_red_brow',
    'red_bars', 'red_brow', 'red_streaked', 'red_eyes']) });
/** The code a paint is drawn by (0: none). */
export function paintCode(kind) { const i = FACE_PAINT.kinds.indexOf(kind); return i < 0 ? 0 : i + 1; }
const LIKE_VERTEX_DECLARE = `
uniform sampler2D chiLike;
uniform vec4 chiLikeUv[ 3 ];
uniform vec4 chiLikeMap[ 3 ];
uniform vec4 chiLikeMask;
uniform vec4 chiLikeGrow;
uniform vec4 chiLikeHat;
uniform float chiLikeAxis;
uniform mat3 chiLikeBack;
uniform vec4 chiLikeFrontU;
uniform vec4 chiLikeFrontV;
varying vec3 vChiLikeX;
varying vec3 vChiLikeY;
varying vec2 vChiLikeFront;
varying float vChiSmile;
`;
const LIKE_VERTEX = `
  vChiLikeX = vec3( 1.0, 0.0, 0.0 );
  vChiLikeY = vec3( 0.0, 1.0, 0.0 );
  // How far a face with a smile has moved into it: human-variation.js appends the smile after
  // the body's own shapes, so it is the last. Read only where the face has teeth to show.
  vChiSmile = 0.0;
  #ifdef USE_MORPHTARGETS
    vChiSmile = morphTargetInfluences[ MORPHTARGETS_COUNT - 1 ];
  #endif
  // Where the grown surface stands, bind pose (m): the skin's own place, moved out with the hair.
  vec3 chiGrown = vChiSkinP;
  #ifdef USE_MAP
  if ( chiLikeGrow.w > 0.0 ) {
    vec2 st = vec2( 0.0 );
    float on = 0.0;
    for ( int k = 0; k < 3; k++ ) {
      vec4 r = chiLikeUv[ k ];
      float inside = step( r.x, vMapUv.x ) * step( vMapUv.x, r.z ) * step( r.y, vMapUv.y ) * step( vMapUv.y, r.w );
      st = mix( st, vMapUv * chiLikeMap[ k ].xy + chiLikeMap[ k ].zw, inside );
      on = max( on, inside );
    }
    float stand = on * textureLod( chiLike, chiLikeMask.xy + st * chiLikeMask.z, 0.0 ).r * chiLikeGrow.w;
    // Under a worn hat the hair lies flat: above its band, no further out than the hat allows.
    stand = min( stand, mix( 1.0, chiLikeHat.y, smoothstep( chiLikeHat.x - 0.02, chiLikeHat.x, vChiSkinP.y ) ) );
    vec3 from = chiLikeGrow.xyz;
    from.y = clamp( vChiSkinP.y, from.y - chiLikeAxis, from.y );
    vec3 away = vChiSkinP - from;
    away *= stand / max( length( away ), 1e-5 );
    chiGrown += away;
    transformed += chiLikeBack * away;
    vec3 ax = chiLikeBack * vec3( 1.0, 0.0, 0.0 ), ay = chiLikeBack * vec3( 0.0, 1.0, 0.0 );
    #ifdef USE_SKINNING
      ax = ( skinMatrix * vec4( ax, 0.0 ) ).xyz;
      ay = ( skinMatrix * vec4( ay, 0.0 ) ).xyz;
    #endif
    vChiLikeX = normalize( ( modelViewMatrix * vec4( ax, 0.0 ) ).xyz );
    vChiLikeY = normalize( ( modelViewMatrix * vec4( ay, 0.0 ) ).xyz );
  }
  #endif
  // ...and where that place lies on the person's front picture (FRONT_VIEW): across and down.
  vChiLikeFront = vec2( dot( chiLikeFrontU.xyz, chiGrown ) + chiLikeFrontU.w, dot( chiLikeFrontV.xyz, chiGrown ) + chiLikeFrontV.w );`;
// Hair also carries the strand's direction, skinned with the body and into view space.
const HAIR_VERTEX_DECLARE = `
uniform vec3 chiHairCrown;
uniform mat3 chiSkinRestInv;
varying vec3 vChiHairT;
`;
const HAIR_VERTEX = `
  {
    vec3 d = vChiSkinP - chiHairCrown;
    // Out from the crown along the scalp, and falling: the way short hair lies.
    vec3 t = d - vChiSkinN * dot( d, vChiSkinN ) + vec3( 0.0, - 0.35 * length( d ), 0.0 );
    t -= vChiSkinN * dot( t, vChiSkinN );
    vec3 tObj = chiSkinRestInv * ( dot( t, t ) > 1e-10 ? t : vec3( 0.0, - 1.0, 0.0 ) );
    #ifdef USE_SKINNING
      tObj = ( skinMatrix * vec4( tObj, 0.0 ) ).xyz;
    #endif
    vChiHairT = ( modelViewMatrix * vec4( tObj, 0.0 ) ).xyz;
  }`;

const NOISE = `
varying vec3 vChiSkinP;
varying vec3 vChiSkinN;
float chiSkinHash( vec3 p ) {
  p = fract( p * 0.3183099 + vec3( 0.71, 0.113, 0.419 ) );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float chiSkinNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( chiSkinHash( i ), chiSkinHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
                   mix( chiSkinHash( i + vec3( 0.0, 1.0, 0.0 ) ), chiSkinHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
              mix( mix( chiSkinHash( i + vec3( 0.0, 0.0, 1.0 ) ), chiSkinHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
                   mix( chiSkinHash( i + vec3( 0.0, 1.0, 1.0 ) ), chiSkinHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ), f.z );
}
`;

const SKIN_DECLARE = `
uniform vec4 chiSkin;      // pores, lines, mottle, scatter
uniform vec3 chiSkinSheen; // oil, fuzz, roughness
uniform mat4 chiFace;      // rest metres -> the face's frame, centimetres (T-3493)
uniform vec4 chiFaceLook;  // age (0..1), brow shade, 1 where the face has its frame (SKIN_SOLID), -
uniform vec4 chiFaceMarks; // subnasale y, mouth y, mouth half-width, nose wing x (cm)
uniform vec3 chiBrowTint;  // what the brow shade multiplies the skin by
uniform sampler2D chiLike;      // a person's own skin sheet (T-3553), or nothing
uniform vec4 chiLikeUv[ 3 ];    // the rects of the body's map the sheet covers (u0, v0, u1, v1)
uniform vec4 chiLikeMap[ 3 ];   // each rect's place on the sheet: uv * xy + zw
uniform vec4 chiLikeMask;       // the coverage mask's corner on the sheet (xy), its scale, and 1 where a sheet is worn
uniform vec4 chiLikeTint;       // what the body's map is multiplied by beside the sheet; the sheet's gain
uniform vec4 chiLikeGrow;       // the middle of the head the hair stands out from (bind pose, m), and the most it stands (m; 0: none)
uniform vec4 chiLikeHat;        // a worn hat's band (bind-pose height, m), the most hair stands under it, the facing block's corner on the sheet
uniform vec4 chiLikeTeeth;      // the teeth's patch on the body's map (u0, v0, u1, v1) where the sheet's wearer has teeth to show (human-mouth.js); empty otherwise
uniform sampler2D chiLikeFront; // the person's front picture, as a picture (FRONT_VIEW), or nothing
uniform vec4 chiLikeFrontAt[ 3 ]; // on it: the picture's own rectangle, the one that says where it is shown, and the one that says where it shows hair (x, y, w, h as shares)
uniform vec4 chiLikeFrontTo;    // toward where the picture was taken from (bind pose), and 1 where the person has one
uniform sampler2D chiFaceLib;   // the library's sheet of faces (FACE_LIBRARY), or nothing
uniform vec4 chiFaceLibAt;      // this person's face on it: where its box's corner lies (xy), and the sheet's share for one unit of the body's map (zw)
uniform vec4 chiFaceLibGain;    // RGB gain; w: 0 waiting, 1 stock face, 2 photograph
uniform vec4 chiFaceLibTone;    // colour photo's own skin albedo; w: use for native exposed skin
uniform vec4 chiFaceLibMask;    // centre.xy, half extent.zw, in the body's UVs
uniform vec2 chiFaceLibEdge;    // rounded corner radius, feather
#ifdef CHI_FACE_BLEND
uniform sampler2D chiFaceLibFrom; // T-4292: the picture the face is fading from (photo-face-pages.js faceBlend)
uniform vec4 chiFaceLibFromAt;  // the face on it, as chiFaceLibAt
uniform float chiFaceLibMix;    // how far the fade has come: 1 is chiFaceLib alone
#endif
uniform vec3 chiSkinEven;       // what the body's skin is multiplied by to be the skin the person wears on every body (skinEven)
uniform vec4 chiPaint;          // T-3553: face paint (FACE_PAINT): its code (0 none), -, a seed, -
float chiSkinPaint = 0.0;       // how much paint lies here
varying vec2 vChiLikeFront;     // where this place lies on that picture
varying float vChiSmile;        // how far the face has moved into its smile
varying vec3 vChiLikeX;
varying vec3 vChiLikeY;
float chiLikeHair = 0.0;        // where the sheet shows hair and not skin
float chiLikeStand = 0.0;       // how far the hair stands out here, m
vec3 chiLikeN = vec3( 0.0 );    // which way the grown surface faces, bind pose
${NOISE}
vec3 chiSkinN0 = vec3( 0.0, 0.0, 1.0 );
float chiSkinSolid = 0.0;     // H11: 1 in front of the ears, where bone, an eye or the mouth lies behind the skin
float chiSkinH = 0.0;
float chiSkinMatte = 0.0;
float chiSkinLip = 0.0;
float chiSkinCrease = 0.0;
float chiSkinTooth = 0.0;     // 1 on a drawn tooth (T-3553): wet
float chiSkinIn = 0.0;        // 1 inside the mouth (its own island, and a drawn tooth): no pores, no blood's glow
${SKIN_LIGHT_DECLARE}${SKIN_TRANSMIT_DECLARE}uniform float chiSkinLipTone; // how far a lip turns to the skin's hue (T-3553)
// A drawn row of teeth (DRAWN_TEETH): the colour this far across the row (0..1) and this far
// along a tooth from its gum (0) to its biting edge (1), of the upper row or the lower, in one
// of the sets and tones. Past a tooth's edge and between two teeth it is the mouth's dark.
vec3 chiDrawnTeeth( float across, float along, float lower, float set, float tone ) {
  float x = abs( across * 2.0 - 1.0 );
  vec4 e = mix( vec4( ${DRAWN_TEETH.upper.map(glsl).join(', ')} ), vec4( ${DRAWN_TEETH.lower.map(glsl).join(', ')} ), lower ) * ( 1.0 + ${glsl(DRAWN_TEETH.size)} * ( mod( set, 4.0 ) - 1.5 ) );
  float i = step( e.x, x ) + step( e.y, x ) + step( e.z, x ) + step( e.w, x );   // which tooth from the middle
  float from = i < 0.5 ? 0.0 : i < 1.5 ? e.x : i < 2.5 ? e.y : i < 3.5 ? e.z : e.w;
  float to = i < 0.5 ? e.x : i < 1.5 ? e.y : i < 2.5 ? e.z : i < 3.5 ? e.w : e.w + 0.3;
  float f = ( x - from ) / ( to - from ), side = min( f, 1.0 - f ) * ( to - from );
  float longs = i < 0.5 ? ${glsl(DRAWN_TEETH.long[0])} : i < 1.5 ? ${glsl(DRAWN_TEETH.long[1])} : i < 2.5 ? ${glsl(DRAWN_TEETH.long[2])} : i < 3.5 ? ${glsl(DRAWN_TEETH.long[3])} : ${glsl(DRAWN_TEETH.long[4])};
  longs += ${glsl(DRAWN_TEETH.uneven)} * ( fract( sin( ( i + 1.0 ) * 12.9898 + set * 78.233 + lower * 37.719 ) * 43758.5453 ) - 0.5 );
  longs -= ${glsl(DRAWN_TEETH.round)} * ( 1.0 - smoothstep( 0.0, 0.3, min( f, 1.0 - f ) ) );
  float tooth = ( 1.0 - smoothstep( longs - 0.03, longs, along ) ) * smoothstep( 0.0, ${glsl(DRAWN_TEETH.gap)}, side );
  vec3 ivory = vec3( ${DRAWN_TEETH.ivory.map(glsl).join(', ')} ) * pow( vec3( ${DRAWN_TEETH.stain.map(glsl).join(', ')} ), vec3( tone ) );
  vec3 c = mix( vec3( ${DRAWN_TEETH.gums.map(glsl).join(', ')} ), ivory, smoothstep( ${glsl(DRAWN_TEETH.gum[0])}, ${glsl(DRAWN_TEETH.gum[1])}, along ) );
  c *= mix( ${glsl(DRAWN_TEETH.lit[0])}, ${glsl(DRAWN_TEETH.lit[1])}, x * x ) * mix( ${glsl(DRAWN_TEETH.under)}, 1.0, along );
  return mix( vec3( ${DRAWN_TEETH.dark.map(glsl).join(', ')} ), c, tooth );
}
vec3 chiSkinPerturb( vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir ) {
  vec3 sx = dFdx( surfPos ), sy = dFdy( surfPos );
  vec3 r1 = cross( sy, surfNorm ), r2 = cross( surfNorm, sx );
  float det = dot( sx, r1 ) * faceDir;
  vec3 grad = sign( det ) * ( dHdxy.x * r1 + dHdxy.y * r2 );
  return normalize( abs( det ) * surfNorm - grad );
}
`;
// After the colour map: blood and pigment blotches, and the relief the normal is tipped by.
const SKIN_COLOR = `
  {
    vec3 p = vChiSkinP;
    float pix = length( fwidth( p ) );   // metres per pixel here
    // Blotches a few centimetres to a few millimetres across.
    float blood = chiSkinNoise( p * 9.0 ) * 0.5 + chiSkinNoise( p * 27.0 + 3.1 ) * 0.33 + chiSkinNoise( p * 85.0 + 1.7 ) * 0.17 - 0.5;
    float tone = chiSkinNoise( p * 46.0 + 9.2 ) * 0.6 + chiSkinNoise( p * 140.0 + 4.4 ) * 0.4 - 0.5;
    // Small darker spots, sparse: moles and freckles at a millimetre or two.
    float spot = smoothstep( 0.80, 0.93, chiSkinNoise( p * 420.0 + 7.7 ) ) * clamp( 1.5 - pix * 420.0, 0.0, 1.0 );
    // T-3553: a person drawn on bodies of more than one skin wears one of them on all (skinEven).
    vec3 c = diffuseColor.rgb * chiSkinEven;
    // T-3881: the native neck/hands must not keep the stock map's orange hue
    // beside a pinker or deeper colour reference. Keep bounded native value
    // variation in the photograph's own measured complexion. Geometry and
    // ordinary scene lighting still supply shadows; no texture is added.
    if ( chiFaceLibTone.w > 0.5 ) {
      vec3 target = chiFaceLibTone.rgb * diffuse, ref = target;
      vec3 luminance = vec3( 0.2126, 0.7152, 0.0722 );
      #ifdef USE_MAP
      // T-4297, round 11: once the picture is here, the skin it shows at the jaw, and the body's own
      // map there as the reference of its lightness (FACE_NECK), so the neck meets the face.
      if ( 0.5 < chiFaceLibGain.w ) {
        vec2 j0 = vec2( ${FACE_NECK.at[0].map(glsl).join(', ')} ), j1 = vec2( ${FACE_NECK.at[1].map(glsl).join(', ')} ), b0 = vec2( ${glsl(FACE_LIBRARY.box[0])}, ${glsl(FACE_LIBRARY.box[1])} );
        target = 0.5 * ( textureLod( chiFaceLib, chiFaceLibAt.xy + ( j0 - b0 ) * chiFaceLibAt.zw, ${glsl(FACE_NECK.lod)} ).rgb
          + textureLod( chiFaceLib, chiFaceLibAt.xy + ( j1 - b0 ) * chiFaceLibAt.zw, ${glsl(FACE_NECK.lod)} ).rgb ) * chiFaceLibGain.rgb * diffuse;
        // T-4724: the lower cheek can share the chin's colour cast. Keep its
        // value, but sample hue higher on both cheeks, clear of lips and eyes.
        // Fade below the shoulders in the wearer's bind frame (centimetres).
        vec3 q = ( chiFace * vec4( p, 1.0 ) ).xyz;
        float upper = smoothstep( -38.0, -22.0, q.y ) * chiFaceLook.z;
        if ( upper > 0.0 ) {
          vec2 cheek = vec2( 0.021, 0.0 );
          vec3 hue = 0.5 * ( textureLod( chiFaceLib, chiFaceLibAt.xy + ( j0 - cheek - b0 ) * chiFaceLibAt.zw, ${glsl(FACE_NECK.lod)} ).rgb
            + textureLod( chiFaceLib, chiFaceLibAt.xy + ( j1 - cheek - b0 ) * chiFaceLibAt.zw, ${glsl(FACE_NECK.lod)} ).rgb ) * chiFaceLibGain.rgb * diffuse;
          vec3 balanced = hue * ( dot( target, luminance ) / max( dot( hue, luminance ), 1e-4 ) );
          target = mix( target, clamp( balanced, target * 0.88, target * 1.12 ), 0.72 * upper );
        }
        ref = 0.5 * ( textureLod( map, j0, ${glsl(FACE_NECK.lod)} ).rgb + textureLod( map, j1, ${glsl(FACE_NECK.lod)} ).rgb ) * diffuse * chiSkinEven;
      }
      #endif
      float value = dot( c, luminance ) / max( dot( ref, luminance ), 1e-4 );
      c = target * clamp( value, 0.85, 1.15 );
    }
    // T-3553: a face from the library in place of the body's own (FACE_LIBRARY), in the
    // person's complexion. First of all, so the lips, the age and the brows below work on it.
    float photoCoverage = 0.0;
    #ifdef USE_MAP
    if ( chiFaceLibGain.w > 0.5 ) {
      vec2 fq = abs( vMapUv - chiFaceLibMask.xy ) - ( chiFaceLibMask.zw - chiFaceLibEdge.x );
      float fd = length( max( fq, 0.0 ) ) + min( max( fq.x, fq.y ), 0.0 ) - chiFaceLibEdge.x;
      float fa = 1.0 - smoothstep( -chiFaceLibEdge.y, 0.0, fd );
      vec3 fc = texture2D( chiFaceLib, chiFaceLibAt.xy + ( vMapUv - vec2( ${glsl(FACE_LIBRARY.box[0])}, ${glsl(FACE_LIBRARY.box[1])} ) ) * chiFaceLibAt.zw ).rgb;
      #ifdef CHI_FACE_BLEND
      if ( chiFaceLibMix < 1.0 ) fc = mix( texture2D( chiFaceLibFrom, chiFaceLibFromAt.xy + ( vMapUv - vec2( ${glsl(FACE_LIBRARY.box[0])}, ${glsl(FACE_LIBRARY.box[1])} ) ) * chiFaceLibFromAt.zw ).rgb, fc, chiFaceLibMix );
      #endif
      // T-4297, round 12: the photograph's own shine taken back (FACE_SHINE), against its cheeks.
      {
        vec2 j0 = vec2( ${FACE_NECK.at[0].map(glsl).join(', ')} ), j1 = vec2( ${FACE_NECK.at[1].map(glsl).join(', ')} ), b0 = vec2( ${glsl(FACE_LIBRARY.box[0])}, ${glsl(FACE_LIBRARY.box[1])} );
        vec3 lwS = vec3( 0.2126, 0.7152, 0.0722 );
        float kneeL = ${glsl(FACE_SHINE.knee)} * 0.5 * dot( textureLod( chiFaceLib, chiFaceLibAt.xy + ( j0 - b0 ) * chiFaceLibAt.zw, ${glsl(FACE_NECK.lod)} ).rgb
          + textureLod( chiFaceLib, chiFaceLibAt.xy + ( j1 - b0 ) * chiFaceLibAt.zw, ${glsl(FACE_NECK.lod)} ).rgb, lwS );
        float fl = dot( fc, lwS );
        float browW = 1.0 - smoothstep( ${glsl(FACE_SHINE.brow[0])}, ${glsl(FACE_SHINE.brow[1])}, vMapUv.x );
        if ( fl > kneeL ) fc *= mix( 1.0, max( ( kneeL + ( fl - kneeL ) * ${glsl(FACE_SHINE.keep)} ) / fl, ${glsl(FACE_SHINE.least)} ), browW );
      }
      // Carry that hue through the pictured chin at its own lightness.
      // Start below the lower lip and spare the mouth and its corners.
      if ( chiFaceLibTone.w > 0.5 && fa > 0.0 && chiFaceLook.z > 0.5 ) {
        float y = ( chiFace * vec4( p, 1.0 ) ).y;
        float chin = smoothstep( 0.95, 2.2, chiFaceMarks.y - y );
        vec3 lw = vec3( 0.2126, 0.7152, 0.0722 );
        vec3 gain = chiFaceLibGain.rgb * diffuse;
        vec3 matched = c * ( dot( fc * gain, lw ) / max( dot( c, lw ), 1e-4 ) );
        fc = mix( fc, matched / max( gain, vec3( 1e-4 ) ), chin * 0.85 );
      }
      c = mix( c, fc * chiFaceLibGain.rgb * diffuse, fa );
      photoCoverage = fa * step( 1.5, chiFaceLibGain.w );
    }
    #endif
    // Lips (Kevin, 2026-11-12: "when the sun is behind people their lips have a pink line too
    // much"): the shared MakeHuman maps paint the lips a saturated pink, far redder than the
    // skin round them (green over red 0.17 against the skin's 0.43, linear). Found by that
    // ratio in the map's own colour (the complexion's tint divided out), and turned partway to
    // the skin's own hue at the lip's own value, so a lip stays a little rosier and darker
    // than the face but no longer reads as a painted pink line where it catches the sky.
    {
      vec3 tex = c / max( diffuse, vec3( 1e-3 ) );
      chiSkinLip = smoothstep( 0.30, 0.55, 1.0 - tex.g / max( tex.r, 1e-3 ) / 0.43 );
      vec3 skinHue = vec3( 1.0, 0.435, 0.19 ) * diffuse;
      vec3 lw = vec3( 0.3, 0.59, 0.11 );
      c = mix( c, skinHue * ( dot( c, lw ) / max( dot( skinHue, lw ), 1e-4 ) ), chiSkinLip * chiSkinLipTone * ( 1.0 - photoCoverage ) );
    }
    // The reference already has pigment and freckles. Keep the geometric pore
    // relief, without painting a second layer of spots over photographed skin.
    float pigment = chiSkin.z * ( 1.0 - photoCoverage );
    c *= 1.0 + pigment * ( vec3( 0.10, -0.03, -0.05 ) * blood + vec3( -0.06, -0.08, -0.11 ) * tone );
    c *= 1.0 - pigment * spot * vec3( 0.10, 0.14, 0.17 );
    // Pores and the skin's furrows (T-3553, Kevin 2026-12-24): a tile of skin micro-relief laid
    // three ways in the bind pose (skin-light.js). pore is how far into a pit or a furrow (its
    // shade and its matte); lines the tile's own height, as a furrow's depth (PORE_TILE.furrow_um
    // to 1). Its mip levels fade both; a fragment too far off to show them fetches nothing.
    float poreFade = 1.0 - smoothstep( ${PORE_TILE.fade_m.map(glsl).join(', ')}, pix );
    vec3 pdx = dFdx( p ), pdy = dFdy( p );
    float pore = 0.0, lines = 0.0;
    if ( poreFade > 0.0 ) {
      vec2 tile = chiSkinPoreTile( p, pdx, pdy );
      pore = tile.y * poreFade;
      lines = - tile.x / ${glsl(PORE_TILE.furrow_um / 1e6)} * poreFade;
    }
    // A soft unevenness at a few millimetres that is visible from further away.
    float grain = ( chiSkinNoise( p * 260.0 + 5.5 ) - 0.5 ) * clamp( 1.4 - pix * 260.0 * 0.9, 0.0, 1.0 );
    c *= 1.0 - chiSkin.x * pore * 0.05 - chiSkin.y * lines * 0.03;
    // T-3493: a face's age, in its folds and lines, and the shade of its brows, placed in the
    // face's own frame (centimetres from between the eyes; x out either side, y up, z forward).
    float ageH = 0.0;
    {
      vec3 q = ( chiFace * vec4( p, 1.0 ) ).xyz;
      float ax = abs( q.x ), y = q.y, A = chiFaceLook.x;
      // Its bounds fade over a couple of centimetres (T-3553: a long chin, Sarah Grey's, met the
      // old hard edge 9 cm below the eyes as a straight line across it, sallow above, rosy below).
      float face = smoothstep( -2.0, -1.0, q.z ) * ( 1.0 - smoothstep( 8.0, 11.0, abs( y ) ) ) * ( 1.0 - smoothstep( 6.5, 8.0, ax ) );
      float cmPix = pix * 100.0;   // centimetres per pixel
      // The lips' parting (T-3553): the top of the lower lip faces the sky, and nothing here
      // knows the upper lip hangs over it, so with the sun behind a person (the face lit by
      // the sky alone) it was the brightest thing on the face, a thin pink line. Lips in a
      // band about the mouth's line whose surface turns up are taken as in the crease's shade.
      vec3 fn = mat3( chiFace ) * cross( dFdx( p ), dFdy( p ) );
      float up = fn.y / max( length( fn ), 1e-12 );
      chiSkinCrease = chiSkinLip * face * ( 1.0 - smoothstep( 0.12, 0.4, abs( y - chiFaceMarks.y ) ) ) * smoothstep( 0.3, 0.75, up ) * ( 1.0 - photoCoverage );
      // The brow's shade: a soft band beneath its hairs, the brow arching to its tail.
      float bt = clamp( ( ax - 1.3 ) / 3.3, 0.0, 1.0 );
      float bMid = 1.72 - 0.55 * bt * bt, bHalf = 0.24 * sqrt( 1.0 - 0.7 * bt * bt );
      float brow = ( 1.0 - smoothstep( 0.45, 1.25, abs( y - bMid ) / bHalf ) ) * smoothstep( 1.05, 1.55, ax ) * ( 1.0 - smoothstep( 4.35, 4.95, ax ) );
      brow *= 0.75 + 0.5 * chiSkinNoise( p * 900.0 );
      c = mix( c, c * chiBrowTint, clamp( brow * chiFaceLook.y * face * ( 1.0 - photoCoverage ), 0.0, 1.0 ) );
      if ( A > 0.0 && face > 0.0 ) {
        vec3 c0 = c;   // the age is laid on as far as the face goes, fading at its bounds
        float ys = chiFaceMarks.x, ym = chiFaceMarks.y, mw = chiFaceMarks.z, nx = chiFaceMarks.w;
        // The fold from the nose's wing round to beyond the mouth's corner, bowed out a little.
        float t = clamp( ( ys + 0.7 - y ) / ( ys + 0.7 - ( ym - 0.5 ) ), 0.0, 1.0 );
        float along = smoothstep( -0.02, 0.12, ( ys + 0.7 - y ) / ( ys + 0.7 - ( ym - 0.5 ) ) ) * ( 1.0 - smoothstep( 0.9, 1.15, ( ys + 0.7 - y ) / ( ys + 0.7 - ( ym - 0.5 ) ) ) );
        float d = ax - ( mix( nx + 0.2, mw + 0.6, t ) + 0.35 * sin( 3.14159 * t ) );
        float fold = exp( - d * d / 0.03 ) * along;
        float cheek = smoothstep( 0.05, 0.45, d ) * ( 1.0 - smoothstep( 0.5, 1.5, d ) ) * along;
        // From the mouth's corner down toward the jaw: the marionette line, fainter.
        float t2 = clamp( ( ym - 0.1 - y ) / 2.2, 0.0, 1.0 );
        float d2 = ax - ( mw + 0.15 + 0.35 * t2 );
        float mar = exp( - d2 * d2 / 0.025 ) * smoothstep( 0.0, 0.15, ( ym - 0.1 - y ) / 2.2 ) * ( 1.0 - smoothstep( 0.75, 1.0, t2 ) ) * smoothstep( 0.35, 0.8, A );
        // Under the eye: a crease below the lower lid, and the hollow above it.
        float ue = -1.2 - 0.3 * pow( ( ax - 3.0 ) / 1.4, 2.0 );
        float ux = smoothstep( 1.7, 2.3, ax ) * ( 1.0 - smoothstep( 3.9, 4.6, ax ) );
        float crease = exp( - pow( y - ue, 2.0 ) / 0.02 ) * ux;
        float hollow = smoothstep( ue - 0.1, ue + 0.25, y ) * ( 1.0 - smoothstep( -0.75, -0.5, y ) ) * ux;
        // Crow's feet: fine lines fanning out from the eye's outer corner.
        vec2 oc = vec2( ax - 4.25, y + 0.05 );
        float r = length( oc ), ang = atan( oc.y, oc.x );
        float fan = step( 0.0, oc.x ) * smoothstep( 0.25, 0.5, r ) * ( 1.0 - smoothstep( 1.0, 1.6, r ) ) * ( 1.0 - smoothstep( 0.7, 1.0, abs( ang ) ) );
        float crow = pow( abs( sin( ang * 7.0 + chiSkinNoise( p * 300.0 ) * 1.5 ) ), 14.0 ) * fan * clamp( 1.6 - cmPix / 0.05, 0.0, 1.0 );
        // The forehead: three long shallow lines, wavering.
        float wav = 0.12 * sin( ax * 1.4 + 1.3 ) + 0.06 * ( chiSkinNoise( p * 60.0 ) - 0.5 );
        float fy = y - 3.3 - wav;
        float fl = 0.0;
        for ( int k = 0; k < 3; k++ ) { float g = fy - float( k ) * 0.75; fl += exp( - g * g / 0.004 ); }
        fl *= smoothstep( 2.8, 3.2, y ) * ( 1.0 - smoothstep( 5.0, 5.6, y ) ) * ( 1.0 - smoothstep( 3.6, 4.6, ax ) ) * clamp( 1.6 - cmPix / 0.06, 0.0, 1.0 );
        // Colour: the folds and the hollow shade; older skin a little sallower and less even.
        // The upper lid's fold sinks under the brow: a shade between the lid and the brow.
        float lidFold = smoothstep( 0.45, 0.75, y ) * ( 1.0 - smoothstep( 1.0, 1.35, y ) ) * smoothstep( 1.7, 2.2, ax ) * ( 1.0 - smoothstep( 4.0, 4.6, ax ) );
        float bag = smoothstep( ue - 0.05, ue + 0.15, y ) * ( 1.0 - smoothstep( ue + 0.2, ue + 0.55, y ) ) * ux;
        c *= 1.0 - A * ( 0.3 * fold + 0.14 * mar + 0.22 * crease + 0.22 * hollow * vec3( 0.85, 1.15, 1.05 ) + 0.15 * lidFold + 0.1 * crow + 0.1 * fl );
        // Older skin: a little sallower, less rosy, less even.
        float lum = dot( c, vec3( 0.3, 0.59, 0.11 ) );
        c = mix( c, vec3( lum ), 0.3 * A );
        c = mix( c, c * vec3( 1.03, 0.97, 0.88 ), 0.6 * A );
        c *= 1.0 + A * 0.6 * ( vec3( 0.06, -0.02, -0.04 ) * blood + vec3( -0.05, -0.07, -0.1 ) * tone );
        // Height, metres: grooves, and the fullness of the cheek above the fold and under the eye.
        ageH = face * A * ( - 0.0009 * fold - 0.0005 * mar - 0.00045 * crease - 0.0001 * crow - 0.0001 * fl + 0.0015 * cheek + 0.0006 * bag );
        c = mix( c0, c, face );
      }
    }
    // T-3553: a person's own skin, from pictures of them. Where the sheet's mask covers, the
    // pictures are the colour (their own brows, lips, lines and hair roots; this face's drawn
    // age lines and brow shade give way to them); the rest of the body takes the pictures' tone.
    #ifdef USE_MAP
    if ( chiLikeMask.w > 0.5 ) {
      vec2 st = vec2( 0.0 );
      float on = 0.0;
      for ( int k = 0; k < 3; k++ ) {
        vec4 r = chiLikeUv[ k ];
        float inside = step( r.x, vMapUv.x ) * step( vMapUv.x, r.z ) * step( r.y, vMapUv.y ) * step( vMapUv.y, r.w );
        st = mix( st, vMapUv * chiLikeMap[ k ].xy + chiLikeMap[ k ].zw, inside );
        on = max( on, inside );
      }
      vec4 mask = texture2D( chiLike, chiLikeMask.xy + st * chiLikeMask.z );
      float a = on * mask.g;
      vec3 like = texture2D( chiLike, st ).rgb * chiLikeTint.w;
      vec3 facing = texture2D( chiLike, chiLikeHat.zw + st * chiLikeMask.z ).rgb * 2.0 - 1.0;
      // Seen from in front, the front picture itself where the sheet took another picture (the
      // hair beside a face, the ears): FRONT_VIEW. Laid on by where each place stands, on what
      // faces the picture, fading out as the eye leaves the line the picture was taken along.
      if ( chiLikeFrontTo.w > 0.5 ) {
        vec3 gx = normalize( vChiLikeX ), gy = normalize( vChiLikeY );
        vec3 to = gx * chiLikeFrontTo.x + gy * chiLikeFrontTo.y + cross( gx, gy ) * chiLikeFrontTo.z;
        float shown = smoothstep( ${FRONT_VIEW.from}, ${FRONT_VIEW.full}, dot( normalize( vViewPosition ), to ) )
          * smoothstep( 0.0, ${FRONT_VIEW.faces}, dot( facing, chiLikeFrontTo.xyz ) );
        vec2 q = clamp( vChiLikeFront, ${FRONT_VIEW.inset}, 1.0 - ${FRONT_VIEW.inset} );
        shown *= texture2D( chiLikeFront, chiLikeFrontAt[ 1 ].xy + q * chiLikeFrontAt[ 1 ].zw ).g;
        // ...its hair on hair and its skin on skin: hair that stands behind an ear is not the ear.
        shown *= 1.0 - smoothstep( ${FRONT_VIEW.kind}, ${FRONT_VIEW.other}, abs( texture2D( chiLikeFront, chiLikeFrontAt[ 2 ].xy + q * chiLikeFrontAt[ 2 ].zw ).g - mask.b ) );
        like = mix( like, texture2D( chiLikeFront, chiLikeFrontAt[ 0 ].xy + q * chiLikeFrontAt[ 0 ].zw ).rgb * chiLikeTint.w, shown );
      }
      c = mix( c / max( diffuse, vec3( 1e-3 ) ) * chiLikeTint.rgb, like, a );
      // The pictured teeth of a face that has them lie in the lips' shade until the lips part
      // (MOUTH_SHADE; the inner mouth's own shade is everyone's, below).
      float teeth = step( chiLikeTeeth.x, vMapUv.x ) * step( vMapUv.x, chiLikeTeeth.z ) * step( chiLikeTeeth.y, vMapUv.y ) * step( vMapUv.y, chiLikeTeeth.w );
      c *= 1.0 - ${MOUTH_SHADE.dark} * teeth * ( 1.0 - smoothstep( 0.0, ${MOUTH_SHADE.lit_by}, vChiSmile ) );
      ageH *= 1.0 - a;
      chiSkinCrease *= 1.0 - a; // the pictured lip already carries its own parting/shade
      // Hair in the pictures is hair: no pores, no oil, no light through it, and where it
      // stands out from the skin it is lit as the shape it stands in.
      chiLikeHair = a * mask.b;
      chiLikeStand = a * mask.r * chiLikeGrow.w;
      chiLikeN = facing;
    }
    // T-3553: everyone's mouth. Its inside, seen between parted lips, lies in their shade
    // (MOUTH_SHADE: its island only); and the drawn teeth of a person with no picture of
    // theirs, whose place on the map lies outside it (TEETH_DRAWN), are drawn from that place.
    {
      float bag = step( ${MOUTH_SHADE.u0}, vMapUv.x ) * step( vMapUv.x, ${MOUTH_SHADE.u1} ) * step( ${MOUTH_SHADE.v0}, vMapUv.y )
        * max( step( ${MOUTH_SHADE.hand_u}, vMapUv.x ), step( ${MOUTH_SHADE.hand_v}, vMapUv.y ) );
      c *= 1.0 - ${MOUTH_SHADE.dark} * bag;
      // T-4298, round 11: the socket's lining (EYE_SOCKET); round 12: a pale wet pink beside the white.
      vec2 sa = ( vMapUv - vec2( ${EYE_SOCKET.centres[0].map(glsl).join(', ')} ) ) / vec2( ${EYE_SOCKET.half.map(glsl).join(', ')} );
      vec2 sb = ( vMapUv - vec2( ${EYE_SOCKET.centres[1].map(glsl).join(', ')} ) ) / vec2( ${EYE_SOCKET.half.map(glsl).join(', ')} );
      float sock = step( min( dot( sa, sa ), dot( sb, sb ) ), ${glsl(EYE_SOCKET.grow * EYE_SOCKET.grow)} );
      {
        c = mix( c, vec3( ${EYE_SOCKET.lining.map(glsl).join(', ')} ), sock );
        chiSkinLip *= 1.0 - sock; chiSkinCrease *= 1.0 - sock;
      }
      bag = max( bag, sock );
      chiSkinIn = bag;
      pore *= 1.0 - bag; lines *= 1.0 - bag; grain *= 1.0 - bag; ageH *= 1.0 - bag;
      if ( vMapUv.x > ${glsl(TEETH_DRAWN.u0 - 0.5)} ) {
        float su = vMapUv.x - ${glsl(TEETH_DRAWN.u0)}, set = floor( ( su + 1e-4 ) / ${glsl(TEETH_DRAWN.set_u)} );
        float sv = vMapUv.y - ${glsl(TEETH_DRAWN.v0)}, tone = floor( sv / ${glsl(TEETH_DRAWN.tone_v)} ), row = sv - ${glsl(TEETH_DRAWN.tone_v)} * tone, lower = step( ${glsl(TEETH_DRAWN.row_v)}, row );
        c = chiDrawnTeeth( clamp( su - ${glsl(TEETH_DRAWN.set_u)} * set, 0.0, 1.0 ), clamp( ( row - ${glsl(TEETH_DRAWN.row_v)} * lower - ${glsl(TEETH_DRAWN.pad)} ) / ${glsl(1 - 2 * TEETH_DRAWN.pad)}, 0.0, 1.0 ), lower, set, tone );
        chiSkinTooth = 1.0; chiSkinIn = 1.0;
        chiSkinLip = 0.0; chiSkinCrease = 0.0; ageH = 0.0; pore = 0.0; lines = 0.0; grain = 0.0;
      }
    }
    #endif
    // T-3553: paint on the face (FACE_PAINT), over the skin, the lips and the age alike.
    if ( chiPaint.x > 0.5 ) {
      vec3 q = ( chiFace * vec4( p, 1.0 ) ).xyz;
      float kind = chiPaint.x, ax = abs( q.x ), y = q.y;
      // Its edges wander as a hand leaves them, and it lies a little thicker in some places.
      float wob = ( chiSkinNoise( p * 38.0 + chiPaint.z ) - 0.5 ) * 2.0 * ${glsl(FACE_PAINT.rough)};
      float a = smoothstep( ${glsl(FACE_PAINT.chin)} - 0.6, ${glsl(FACE_PAINT.chin)} + 0.4, y + wob )
        * ( 1.0 - smoothstep( ${glsl(FACE_PAINT.brow_top)} - 0.4, ${glsl(FACE_PAINT.brow_top)} + 0.6, y + wob ) )
        * ( 1.0 - smoothstep( ${glsl(FACE_PAINT.ear)} - 0.5, ${glsl(FACE_PAINT.ear)} + 0.5, ax + wob ) )
        * smoothstep( ${glsl(FACE_PAINT.back)} - 0.6, ${glsl(FACE_PAINT.back)} + 0.6, q.z + wob );
      // Above the mouth only: the mouth and chin left bare, the edge under the nose.
      if ( kind > 2.5 && kind < 3.5 ) a *= smoothstep( chiFaceMarks.x - 1.4, chiFaceMarks.x - 0.6, y + wob * 0.6 );
      // Streaked: laid with the fingers down the face, skin between the strokes.
      if ( kind > 1.5 && kind < 2.5 ) a *= mix( 0.35, 1.0, smoothstep( 0.15, 0.6, abs( sin( q.x * 1.9 + chiSkinNoise( p * 14.0 + chiPaint.z ) * 2.5 ) ) ) );
      a *= 1.0 - ${glsl(FACE_PAINT.uneven)} * chiSkinNoise( p * 120.0 + chiPaint.z );
      a *= 1.0 - chiSkinIn;   // not inside the mouth
      vec3 paint = vec3( ${FACE_PAINT.black.map(glsl).join(', ')} );
      // Vermilion: a bar under each eye, or a band across the brow.
      float red = 0.0;
      if ( kind > 3.5 && kind < 4.5 ) red = smoothstep( -3.0, -2.5, y + wob * 0.3 ) * ( 1.0 - smoothstep( -1.6, -1.1, y + wob * 0.3 ) ) * smoothstep( 1.0, 1.6, ax ) * ( 1.0 - smoothstep( 5.2, 5.9, ax + wob * 0.3 ) );
      if ( kind > 4.5 && kind < 5.5 ) red = smoothstep( 2.3, 2.8, y + wob * 0.3 ) * ( 1.0 - smoothstep( 4.4, 4.9, y + wob * 0.3 ) );
      // T-4633: vermilion alone, laid where its pattern puts it and nowhere else.
      if ( kind > 5.5 ) {
        float yy = y + wob * 0.3, cheek = smoothstep( 1.3, 1.9, ax ) * ( 1.0 - smoothstep( 5.2, 5.8, ax + wob * 0.3 ) ), m = 0.0;
        if ( kind < 6.5 ) m = cheek * ( smoothstep( -3.9, -3.6, yy ) * ( 1.0 - smoothstep( -3.0, -2.7, yy ) ) + smoothstep( -5.5, -5.2, yy ) * ( 1.0 - smoothstep( -4.6, -4.3, yy ) ) );
        else if ( kind < 7.5 ) m = smoothstep( 2.2, 2.7, yy ) * ( 1.0 - smoothstep( 4.5, 5.0, yy ) );
        else if ( kind < 8.5 ) m = cheek * smoothstep( -8.6, -7.6, yy ) * ( 1.0 - smoothstep( -2.8, -2.2, yy ) ) * smoothstep( 0.25, 0.6, abs( sin( q.x * 3.3 + chiSkinNoise( p * 14.0 + chiPaint.z ) * 1.2 ) ) );
        else m = smoothstep( -1.7, -1.3, yy ) * ( 1.0 - smoothstep( 0.9, 1.3, yy ) );
        a *= m;
        red = 1.0;
      }
      paint = mix( paint, vec3( ${FACE_PAINT.red.map(glsl).join(', ')} ), red * a );
      c = mix( c, paint, a );
      chiSkinPaint = a;
    }
    diffuseColor.rgb = c;
    // Height, metres.
    chiSkinH = ( - chiSkin.x * pore * 0.000035 - chiSkin.y * lines * 0.00002 + chiSkin.x * grain * 0.00007 ) * ( 1.0 - chiLikeHair ) + ageH;
    chiSkinMatte = pore * ( 1.0 - chiLikeHair );
  }`;
// Some places a little oilier (lower roughness); pores matte.
const SKIN_ROUGHNESS = `
  {
    float oil = smoothstep( 0.35, 0.8, chiSkinNoise( vChiSkinP * 14.0 + 11.3 ) );
    roughnessFactor = clamp( min( roughnessFactor, chiSkinSheen.z ) - chiSkinSheen.x * oil * ( 1.0 - chiLikeHair ) + chiSkinMatte * 0.1 + chiSkinLip * 0.15, ${glsl(SURFACE.roughness[0])}, 1.0 );
    roughnessFactor = mix( roughnessFactor, max( roughnessFactor, 0.8 ), chiLikeHair );
    roughnessFactor = mix( roughnessFactor, ${glsl(DRAWN_TEETH.gloss)}, chiSkinTooth );
    roughnessFactor = mix( roughnessFactor, ${glsl(FACE_PAINT.roughness)}, chiSkinPaint );
  }`;
// H11/H12 (T-4297, T-4298): light through skin (TRANSMISSION) reads thickness from curvature,
// which is right for an ear's rim and wrong for the folds round an eye: they curve as tightly,
// but an eye and the skull lie behind them, and the shadow map's normal bias lifts its sample
// out of a fold that small. Lit from behind, a red glow showed at an eye's far corner (and in
// daylight a red tint in a nostril's and a lid's folds). In front of the ears (the face's frame:
// `solid_cm` centimetres forward of the eyes' centres, where the ears end at about -4 cm on a
// child and -5 on an adult; `chin_cm` the height above and below the eyes it holds to) no
// light passes through. The ears, hands and fingers keep it.
export const SKIN_SOLID = Object.freeze({ solid_cm: Object.freeze([-2.5, -0.5]), chin_cm: Object.freeze([12, 15]) });
const SKIN_NORMAL = `
  chiSkinN0 = normal;${SKIN_CURVATURE}
  {
    vec3 q = ( chiFace * vec4( vChiSkinP, 1.0 ) ).xyz;
    chiSkinSolid = chiFaceLook.z * smoothstep( ${glsl(SKIN_SOLID.solid_cm[0])}, ${glsl(SKIN_SOLID.solid_cm[1])}, q.z ) * ( 1.0 - smoothstep( ${glsl(SKIN_SOLID.chin_cm[0])}, ${glsl(SKIN_SOLID.chin_cm[1])}, abs( q.y ) ) );
  }
  normal = chiSkinPerturb( - vViewPosition, normal, vec2( dFdx( chiSkinH ), dFdy( chiSkinH ) ), faceDirection );
  if ( chiLikeStand > 0.0 ) {
    vec3 gx = normalize( vChiLikeX ), gy = normalize( vChiLikeY );
    // The underside of hair is lit as its side is: HAIR_UNDER.
    vec2 out2 = vChiSkinP.xz - chiLikeGrow.xz;
    vec3 side = vec3( out2.x, 0.0, out2.y ) / max( length( out2 ), 1e-4 ) + vec3( 0.0, - ${HAIR_UNDER.down}, 0.0 );
    vec3 n = mix( chiLikeN, normalize( side ), chiLikeHair * smoothstep( ${HAIR_UNDER.from}, ${HAIR_UNDER.full}, - chiLikeN.y ) );
    vec3 grown = normalize( gx * n.x + gy * n.y + cross( gx, gy ) * n.z );
    #ifdef DOUBLE_SIDED
      grown *= faceDirection;
    #endif
    float stands = smoothstep( 0.0005, 0.003, chiLikeStand );
    normal = normalize( mix( normal, grown, stands ) );
    chiSkinN0 = normalize( mix( chiSkinN0, grown, stands ) );
  }`;
// Light into skin (T-3553, skin-light.js): per channel, part of the diffuse is the skin's own
// spread of light for this angle and this curvature, lit from the smooth normal (red most of
// all, so pores read in the highlight and not as grit). Specular keeps the relief.
/**
 * T-4297 (People H11), round 13: "the backlight shot still reads as front-lit" (round 10-12 reviews,
 * skin/potawatomi_woman-backlight). How far the sun stands behind a person and the sky's fill are
 * the owner's to set; how skin answers a light behind it is ours. Drawn with the sun alone from
 * behind (round 12's diag-backlight-*-sunonly), the face was a flat silhouette, ours and a plain
 * material's alike: no rim. Skin's vellus hair and its top layer scatter light from behind forward,
 * a glow along the edges that face away from the viewer (the rim of every backlit portrait).
 * Added to the sun's (and a lamp's) direct light, so their shadow holds it: `gain` of the Lambert
 * light times (light behind the viewer's line)^2, times (1 - facing the viewer)^`power`, times the
 * light wrapped `wrap` past the terminator. With the light on the viewer's side it is nothing.
 * At gain .5 and power 3 (picture run 52216216705) the rim showed only with the sun alone.
 */
export const BACK_FUZZ = Object.freeze({ gain: 1.2, power: 2.5, wrap: 0.5 });
const SKIN_LIGHT = `
void chiSkinDirect( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nB = dot( geometryNormal, directLight.direction );
  float nS = dot( chiSkinN0, directLight.direction );
  float into = chiSkin.w * ( 1.0 - chiLikeHair ) * ( 1.0 - chiSkinIn ) * ( 1.0 - chiSkinPaint );
  ${diffusedLight('into')}
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseContribution ) * ( lit - saturate( nB ) );
  // H11: light through thin skin lit from behind (skin-light.js TRANSMISSION): an ear's rim, red.
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseContribution ) * chiSkinThrough( chiSkinK ) * ( saturate( ${glsl(TRANSMISSION.wrap)} - nS ) * into ) * ( 1.0 - chiSkinSolid );
  // T-4297, round 13: lit from behind, the skin's fine hair sends light on toward the eye along the
  // silhouette (BACK_FUZZ); nothing when the light is on the viewer's side.
  float chiBack = saturate( - dot( geometryViewDir, directLight.direction ) );
  float chiGraze = pow( 1.0 - saturate( dot( chiSkinN0, geometryViewDir ) ), ${glsl(BACK_FUZZ.power)} );
  float chiWrap = saturate( ( nS + ${glsl(BACK_FUZZ.wrap)} ) / ${glsl(1 + BACK_FUZZ.wrap)} );
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseContribution ) * ( PI * ${glsl(BACK_FUZZ.gain)} * chiBack * chiBack * chiGraze * chiWrap ) * ( 1.0 - chiSkinIn ) * ( 1.0 - chiLikeHair ) * ( 1.0 - chiSkinLip ) * ( 1.0 - chiSkinPaint );
}
#undef RE_Direct
#define RE_Direct chiSkinDirect
`;
// H11 (T-4297): skin's specular is a dielectric of index about 1.4 (skin-light.js SURFACE).
const SKIN_SPECULAR = `
material.specularColor = vec3( ${glsl(SURFACE.f0)} );
material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );`;
// The fine hair on a face: a little more light at grazing angles.
const SKIN_FUZZ = `
  {
    float chiRim = pow( 1.0 - clamp( abs( dot( normalize( vViewPosition ), chiSkinN0 ) ), 0.0, 1.0 ), 4.0 );
    reflectedLight.indirectDiffuse += diffuseColor.rgb * chiSkinSheen.y * chiRim * 3.0 * ( 1.0 - chiSkinIn );
    // The inside of the mouth (T-3553) is in the lips' and the cheeks' shade: no sky is mirrored
    // in it and no sun glints there, but a little on a wet tooth.
    float inMouth = chiSkinIn * ( 1.0 - ${glsl(DRAWN_TEETH.shine)} * chiSkinTooth );
    reflectedLight.indirectSpecular *= 1.0 - inMouth;
    reflectedLight.directSpecular *= 1.0 - inMouth;
    // The lips' parting in the upper lip's shade (T-3553).
    float shade = 1.0 - 0.7 * chiSkinCrease;
    reflectedLight.indirectDiffuse *= shade;
    reflectedLight.indirectSpecular *= shade;
    reflectedLight.directDiffuse *= 1.0 - 0.4 * chiSkinCrease;
    reflectedLight.directSpecular *= 1.0 - 0.6 * chiSkinCrease;
  }`;

/**
 * T-4297 (People H11), round 13: "the dotted, hard hairline" (Isabella Cooper, every light, rounds
 * 10-12). Under grown cards a photographed child's cap is one colour (CHI_HAIR_SOLID) and its
 * texture gives only its outline, alpha-tested at CARDS.cap_alpha_test: at 1 m the outline is the
 * texture's own strand teeth, a ragged edge stepping 2.2 pixels from one column to the next across
 * her forehead (tools/test_skin_eye_hair_r13.mjs), with the forehead's skin showing between them as
 * pale dots. Its alpha is read `bias` mip levels coarser, so the outline is the shape the hair
 * makes, the hairline where it was. At 2 (a box over 4x4 texels; picture run 52216216705) the
 * temples' strand teeth spread into dark spikes over her forehead; 1.5 keeps them.
 */
export const CAP_EDGE = Object.freeze({ bias: 1.5 });
const HAIR_DECLARE = `
uniform vec4 chiHair; // primary, secondary, shift, roughness floor
${NOISE}
varying vec3 vChiHairT;
vec3 chiHairTv = vec3( 0.0, 1.0, 0.0 );
vec3 chiHairTint = vec3( 0.0 );
`;
const HAIR_COLOR = `
  {
    // T-4297 (H11), round 11: a cap under grown strand cards is the colour of the cards' roots,
    // its own texture keeping only its outline (human-hair.js CARDS.cap_root).
    #ifdef CHI_HAIR_SOLID
    diffuseColor.rgb = diffuse;
    // T-4297, round 13: and its outline read a few mip levels down (CAP_EDGE), so the hairline is
    // the outline of the hair and not the texture's ragged teeth and pin-holes.
    #ifdef USE_MAP
    diffuseColor.a = opacity * texture2D( map, vMapUv, ${glsl(CAP_EDGE.bias)} ).a;
    #endif
    #endif
    // Strand to strand, a little lighter and darker: across the strands, never along them.
    chiHairTint = diffuseColor.rgb;
  }`;
const HAIR_ROUGHNESS = `
  roughnessFactor = max( roughnessFactor, chiHair.w );`;
const HAIR_NORMAL = `
  {
    vec3 t = vChiHairT;
    t -= normal * dot( t, normal );
    chiHairTv = dot( t, t ) > 1e-12 ? normalize( t ) : vec3( 0.0, 1.0, 0.0 );
  }`;
const HAIR_LIGHT = `
float chiHairLobe( vec3 T, vec3 H, float e ) {
  float th = dot( T, H );
  return pow( sqrt( max( 1.0 - th * th, 0.0 ) ), e );
}
void chiHairDirect( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  vec3 H = normalize( directLight.direction + geometryViewDir );
  float nl = dot( geometryNormal, directLight.direction );
  float lit = smoothstep( -0.15, 0.35, nl );
  // The pale lobe sits toward the tip, the tinted one toward the root (Kajiya-Kay, Scheuermann).
  vec3 t1 = normalize( chiHairTv + geometryNormal * chiHair.z );
  vec3 t2 = normalize( chiHairTv - geometryNormal * chiHair.z * 1.5 );
  float jitter = 0.75 + 0.5 * chiSkinNoise( vChiSkinP * vec3( 900.0, 900.0, 900.0 ) );
  vec3 spec = vec3( 0.9, 0.86, 0.8 ) * chiHair.x * chiHairLobe( t1, H, 90.0 )
            + ( chiHairTint * 3.0 + 0.04 ) * chiHair.y * chiHairLobe( t2, H, 22.0 ) * jitter;
  // Dark hair reflects a few percent at its peak, and less toward the silhouette.
  float facing = 0.35 + 0.65 * saturate( abs( dot( geometryNormal, geometryViewDir ) ) );
  reflectedLight.directSpecular += directLight.color * spec * lit * facing * 0.08;
}
#undef RE_Direct
#define RE_Direct chiHairDirect
`;

const PHYSICAL = '#include <lights_physical_pars_fragment>';
const SIGNATURE = 'void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight )';
const ANCHORS = ['#include <color_fragment>', '#include <roughnessmap_fragment>', '#include <normal_fragment_maps>', PHYSICAL];

/**
 * The matrix taking a mesh's own position attribute to its bind pose in
 * metres, relative to `root`. A quantised export's positions are not metres:
 * the dequantising scale is folded into the inverse bind matrices.
 */
export function restMatrix(mesh, root) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const bone = mesh.isSkinnedMesh ? mesh.skeleton?.bones?.[0] : null;
  if (!bone) return toRoot.multiply(mesh.matrixWorld);
  return toRoot.multiply(bone.matrixWorld).multiply(mesh.skeleton.boneInverses[0]).multiply(mesh.bindMatrix);
}

const patched = new WeakMap();

/** The pieces strand cards (human-hair.js) share with the hair cap: noise, the two lobes, the chain. */
export const STRAND_GLSL = Object.freeze({ VERTEX_DECLARE, VERTEX, HAIR_DECLARE, HAIR_COLOR, HAIR_ROUGHNESS, HAIR_NORMAL, HAIR_LIGHT, PHYSICAL });
export function chainPatch(material, key, uniforms, patch) { chain(material, key, uniforms, patch); }

function chain(material, key, uniforms, patch) {
  const prior = material.onBeforeCompile;
  const hadKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const priorKey = hadKey ? String(material.customProgramCacheKey())
    : (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile ? prior.toString() : '');
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    if (!ANCHORS.every(a => shader.fragmentShader.includes(a)) || !shader.vertexShader.includes('#include <begin_vertex>')) return;
    if (!THREE.ShaderChunk.lights_physical_pars_fragment.includes(SIGNATURE)) return;
    Object.assign(shader.uniforms, uniforms);
    patch(shader);
  };
  material.customProgramCacheKey = () => `${priorKey}|${key}`;
  material.needsUpdate = true;
}

function patchSkin(material, rest, look = NO_LOOK) {
  // T-3762: retain the scene's sun, shadows and each person's colour, while
  // allowing the existing sky environment to fill faces under period hats.
  // The scene-environment bridge below keeps r185 from ignoring this scale.
  material.envMapIntensity = SKIN.environment;
  const uniforms = {
    chiEnvironmentScale: { value: 1 },
    chiSkinRest: { value: rest.clone() },
    chiSkin: { value: new THREE.Vector4(SKIN.pores * (look.detail ?? 1), SKIN.lines * (look.detail ?? 1), SKIN.mottle * (look.detail ?? 1), SKIN.scatter) },
    chiSkinSheen: { value: new THREE.Vector3(SKIN.oil, SKIN.fuzz, SKIN.roughness) },
    chiSkinLipTone: { value: SKIN.lip_tone },
    chiFace: { value: look.face.clone() },
    chiFaceLook: { value: new THREE.Vector4(look.age, look.brow, look.framed ?? 0, 0) },
    chiFaceMarks: { value: new THREE.Vector4(...look.marks) },
    chiBrowTint: { value: new THREE.Vector3(...look.tint) },
    chiLike: { value: null },
    chiLikeUv: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
    chiLikeMap: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
    chiLikeMask: { value: new THREE.Vector4() },
    chiLikeTint: { value: new THREE.Vector4(1, 1, 1, 1) },
    chiLikeGrow: { value: new THREE.Vector4() },
    chiLikeHat: { value: new THREE.Vector4(NO_HAT, LIKENESS.under_hat_m, 0, 0) },
    chiLikeAxis: { value: 0 },
    chiLikeTeeth: { value: new THREE.Vector4(2, 2, -1, -1) },
    chiLikeBack: { value: new THREE.Matrix3().setFromMatrix4(rest).invert() },
    chiLikeFront: { value: null },
    chiLikeFrontU: { value: new THREE.Vector4() },
    chiLikeFrontV: { value: new THREE.Vector4() },
    chiLikeFrontAt: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
    chiLikeFrontTo: { value: new THREE.Vector4() },
    chiFaceLib: { value: null },
    chiFaceLibAt: { value: new THREE.Vector4() },
    chiFaceLibGain: { value: new THREE.Vector4(1, 1, 1, 0) },
    chiFaceLibTone: { value: new THREE.Vector4() },
    chiFaceLibMask: { value: new THREE.Vector4(...FACE_LIBRARY.centre, ...FACE_LIBRARY.half) },
    chiFaceLibEdge: { value: new THREE.Vector2(FACE_LIBRARY.round, FACE_LIBRARY.feather) },
    chiFaceLibFrom: { value: null },
    chiFaceLibFromAt: { value: new THREE.Vector4() },
    chiFaceLibMix: { value: 1 },
    chiSkinEven: { value: new THREE.Vector3(...look.even) },
    chiPaint: { value: new THREE.Vector4(look.paint ?? 0, 0, look.paintSeed ?? 0, 0) },
    ...skinLightUniforms(),
  };
  setLikeness(uniforms, look.like);
  setLibraryFace(uniforms, look.lib);
  // T-4292: a capable computer's faces fade between their pictures (a second sampler, so not on phones).
  if (look.lib?.detail && photoPages.limits.capable) material.defines = { ...(material.defines ?? {}), CHI_FACE_BLEND: '' };
  chain(material, KEY.skin, uniforms, shader => {
    shader.vertexShader = VERTEX_DECLARE + LIKE_VERTEX_DECLARE + CURVATURE_VERTEX_DECLARE + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX}${LIKE_VERTEX}${CURVATURE_VERTEX}`);
    shader.fragmentShader = ENVIRONMENT_DECLARE + SKIN_DECLARE + shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', skinEnvironmentLighting)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${SKIN_SPECULAR}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${SKIN_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${SKIN_ROUGHNESS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${SKIN_NORMAL}`)
      .replace(PHYSICAL, `${PHYSICAL}${SKIN_LIGHT}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${SKIN_FUZZ}`);
  });
  return uniforms;
}

function patchHair(material, rest, crown) {
  const uniforms = {
    chiSkinRest: { value: rest.clone() },
    chiSkinRestInv: { value: new THREE.Matrix3().setFromMatrix4(rest).invert() },
    chiHairCrown: { value: crown.clone() },
    chiHair: { value: new THREE.Vector4(HAIR.primary, HAIR.secondary, HAIR.shift, HAIR.roughness_floor) },
  };
  chain(material, KEY.hair, uniforms, shader => {
    shader.vertexShader = VERTEX_DECLARE + HAIR_VERTEX_DECLARE + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX}${HAIR_VERTEX}`);
    shader.fragmentShader = HAIR_DECLARE + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>${HAIR_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${HAIR_ROUGHNESS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${HAIR_NORMAL}`)
      .replace(PHYSICAL, `${PHYSICAL}${HAIR_LIGHT}`);
  });
  return uniforms;
}

// The white of the eye, shaded where the lids and the corners cover it: by how far
// its bind-pose normal turns from the way the eye looks.
const SCLERA_DECLARE = `
uniform vec4 chiSclera; // forward (bind pose), shade
varying vec3 vChiSkinP;
varying vec3 vChiSkinN;
`;
const SCLERA_COLOR = `
  diffuseColor.rgb *= 1.0 - chiSclera.w * ( 1.0 - smoothstep( 0.2, 0.8, dot( normalize( vChiSkinN ), chiSclera.xyz ) ) );`;

/**
 * T-4298: the lids shade the eye, and the shade stays with the head, not the eyeball. A real
 * upper lid and its lashes overhang the globe and darken its top third, the iris's top with
 * it; the lower lid a little; the corners, where the globe turns away under the lids, most.
 * Before, the whites were lit evenly to the lid's edge and their corner shade turned with the
 * eye (it was read off the eyeball's own rest normal), so a look aside carried a dark rim
 * across the white. Here each fragment's facing is taken back into the head's rest frame: the
 * skinned normal, less the head bone's turn (read from the figure's own bone texture, so
 * figures that share the material each use their own head). The iris and pupil wear a
 * cornea's dome of normals (domeCornea), steeper than the globe's; their sideways part is
 * scaled by `cornea_globe` (the cornea's radius over the globe's) to find where on the globe
 * they sit. `lid_upper` and `lid_lower` are where the lids' edges lie in that facing, as a
 * share of the globe's radius, up the head (seatEyeGlobes centres each globe between its
 * lids); the shade grows over `lid_soft` beneath the upper edge. Light from the sky and the
 * sun alike is shaded; the catchlight low on the cornea survives. A rendering choice, not
 * measured from anyone's eye (liberty L-eye-lid-shade-4298).
 */
const EYE_LIDS_VERTEX_DECLARE = `
uniform float chiEyeHeadBone;
uniform vec3 chiEyeFwd;
uniform float chiEyeDome;
varying vec3 vChiEyeN;
`;
const EYE_LIDS_VERTEX = `
  {
    vec3 chiN = normalize( objectNormal ), chiG = chiEyeFwd;
    #ifdef USE_SKINNING
      if ( chiEyeHeadBone >= 0.0 ) {
        mat3 chiBack = inverse( mat3( bindMatrixInverse * getBoneMatrix( chiEyeHeadBone ) * bindMatrix ) );
        chiN = normalize( chiBack * objectNormal );
        chiG = normalize( chiBack * mat3( skinMatrix ) * chiEyeFwd );
      }
    #endif
    float chiA = dot( chiN, chiG );
    vChiEyeN = chiG * chiA + ( chiN - chiG * chiA ) * chiEyeDome;
  }`;
const EYE_LIDS_DECLARE = `
uniform vec3 chiEyeUp;
uniform vec3 chiEyeFwd;
uniform vec4 chiEyeLid;   // upper edge, lower edge, upper shade, lower shade
uniform vec2 chiEyeCorner; // corner shade, softness
uniform vec3 chiEyeTear;   // tear line's strength, its width, the lids' arch
uniform float chiEyeDome;
varying vec3 vChiEyeN;
`;
const EYE_LIDS = `
  {
    vec3 n = normalize( vChiEyeN );
    float up = dot( n, chiEyeUp ), ahead = dot( n, chiEyeFwd );
    // The lids arch from corner to corner: their lines fall toward the corners with the square of the way across.
    float across = dot( n, cross( chiEyeUp, chiEyeFwd ) );
    float arch = 1.0 - chiEyeTear.z * across * across;
    float upper = chiEyeLid.x * arch, lower = chiEyeLid.y * arch;
    float lid = chiEyeLid.z * smoothstep( upper - chiEyeCorner.y, upper + 0.02, up )
      + chiEyeLid.w * smoothstep( lower + 0.5 * chiEyeCorner.y, lower - 0.02, up );
    float occ = clamp( 1.0 - lid - chiEyeCorner.x * ( 1.0 - smoothstep( 0.2, 0.8, ahead ) ), 0.0, 1.0 );
    reflectedLight.directDiffuse *= occ;
    reflectedLight.indirectDiffuse *= occ;
    // EXPERIMENT (T-4725 r15 upper bound, not for merge): the cornea's reflections undimmed by the lids.
    if ( chiEyeDome > 0.99 ) {
      reflectedLight.directSpecular *= occ * occ;
      reflectedLight.indirectSpecular *= mix( occ, 1.0, 0.45 );
    }
    // The tear line: the film of tears stands in a meniscus along the lower lid's margin and
    // mirrors the sky as a thin bright line. Its light is the sky's the eye already receives.
    // T-4846: keep the fitted crest still as the film narrows below two
    // pixels. Spread it over the pixel footprint and conserve its area.
    float film = up - lower - 0.4 * chiEyeTear.y;
    float band = max( chiEyeTear.y, 2.0 * fwidth( film ) );
    float tear = chiEyeTear.x * ( chiEyeTear.y / band ) * smoothstep( -0.4 * band, 0.0, film )
      * ( 1.0 - smoothstep( 0.0, 0.6 * band, film ) );
    reflectedLight.indirectSpecular += tear * ( reflectedLight.indirectDiffuse + 0.5 * reflectedLight.directDiffuse ) / max( diffuseColor.rgb, vec3( 0.04 ) );
  }`;

/**
 * T-4298: the lids' lines as this face has them. seatEyeGlobes reads each lid's edge over its
 * globe's centre (`root.userData.chiEyeLidLines`: upper and lower, shares of the globe's radius
 * up the head, the two eyes' mean); the eye materials' shade takes them here, once a material:
 * figures of one export share the material and the face, and a pictured face's twin takes its
 * own figure's. A face whose edges could not be read keeps EYES.lid_upper and lid_lower.
 */
const lidFitted = new WeakSet();
export function fitLidShade(root) {
  const lines = root?.userData?.chiEyeLidLines;
  if (!lines) return 0;
  let n = 0;
  root.traverse(o => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      const lid = patched.get(m)?.chiEyeLid;
      if (!lid || lidFitted.has(m)) continue;
      lidFitted.add(m);
      lid.value.x = lines.upper; lid.value.y = lines.lower;
      n++;
    }
  });
  return n;
}

/** The eye's lid shade (above): one patch for the whites, irises and pupils alike. */
function shadeEyeLids(material, mesh, root, cornea) {
  const R = restMatrix(mesh, root), back = new THREE.Matrix3().setFromMatrix4(R).invert();
  const inMesh = v => v.applyMatrix3(back).normalize();
  const bones = mesh.skeleton?.bones ?? [], head = bones.findIndex(b => b.name === 'head');
  const photo = !!material.userData?.chiPhotoOwned;
  const uniforms = {
    chiEyeHeadBone: { value: head },
    chiEyeFwd: { value: inMesh(forwardOf(mesh, root)) },
    chiEyeUp: { value: inMesh(new THREE.Vector3(0, 1, 0)) },
    chiEyeDome: { value: cornea ? EYES.cornea_globe : 1 },
    chiEyeLid: { value: new THREE.Vector4(EYES.lid_upper, EYES.lid_lower, EYES.lid_upper_shade, EYES.lid_lower_shade) },
    chiEyeCorner: { value: new THREE.Vector2(cornea ? 0 : photo ? EYES.photo_corner_shade : EYES.corner_shade, EYES.lid_soft) },
    chiEyeTear: { value: new THREE.Vector3(cornea ? 0 : EYES.tear, EYES.tear_width, EYES.lid_arch) },
  };
  chain(material, KEY.eyeLids, uniforms, shader => {
    shader.vertexShader = EYE_LIDS_VERTEX_DECLARE + shader.vertexShader
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>${EYE_LIDS_VERTEX}`);
    shader.fragmentShader = EYE_LIDS_DECLARE + shader.fragmentShader
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${EYE_LIDS}`);
  });
  return uniforms;
}

// T-4298, round 12: "the iris a dark slot with no pupil or catchlight" (eyes/1m-gaze-left). The eye's
// catchlight is the sky mirrored in it (cornea_sky, sclera_sky, photo_sky), and three mirrors only
// an environment map: in the town that is the sky's (world.js), but a scene lit by a hemisphere
// light alone (the review stage, a viewer) gave the eye nothing to mirror but the sun, which a
// turned eye does not catch. There the eye mirrors the sky and ground that light stands for (its
// colours are irradiance: the radiance is a pi-th of them), at `gain` (the sky's own: the first
// picture run took each material's environment gain, 1.2-2.1, and a turned iris went grey under
// it), the sky reached over `edge` of the reflected ray's height, so the upper cornea holds it and
// the horizon's mix does not wash a turned eye. With an environment, unchanged.
export const EYE_HEMI = Object.freeze({ gain: 1, edge: Object.freeze([-0.02, 0.04]) });
const EYE_HEMI_DECLARE = 'uniform float chiEyeHemi;\n';
const EYE_HEMI_SKY = `
#if defined( RE_IndirectSpecular ) && ! defined( USE_ENVMAP ) && ( NUM_HEMI_LIGHTS > 0 )
  {
    vec3 chiR = reflect( - geometryViewDir, geometryNormal );
    float chiUp = smoothstep( ${glsl(EYE_HEMI.edge[0])}, ${glsl(EYE_HEMI.edge[1])}, dot( chiR, hemisphereLights[ 0 ].direction ) );
    radiance += mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, chiUp ) * ( RECIPROCAL_PI * chiEyeHemi );
  }
#endif`;

function patchEyes(material, mesh, root) {
  const cornea = /__(iris|pupil)$/.test(material.name);
  const roughness = cornea ? EYES.cornea_roughness : material.name === 'eyes' ? EYES.unsplit_roughness : EYES.roughness;
  material.roughness = Math.min(material.roughness, roughness);
  // A wet cornea mirrors the bright sky over the dark iris: the catchlight of every portrait.
  material.envMapIntensity = material.userData?.chiPhotoOwned ? EYES.photo_sky : cornea ? EYES.cornea_sky : EYES.sclera_sky;
  if (material.userData?.chiPhotoOwned) material.roughness = cornea ? EYES.photo_cornea_roughness : EYES.photo_sclera_roughness;
  if (!/sclera/.test(material.name)) {
    const uniforms = { chiEnvironmentScale: { value: 1 }, chiEyeHemi: { value: EYE_HEMI.gain } };
    chain(material, KEY.eyeEnvironment, uniforms, shader => {
      shader.fragmentShader = ENVIRONMENT_DECLARE + EYE_HEMI_DECLARE + shader.fragmentShader
        .replace('#include <envmap_physical_pars_fragment>', environmentLighting)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>${EYE_HEMI_SKY}`);
    });
    patchIrisDetail(material);
    return { ...uniforms, ...shadeEyeLids(material, mesh, root, true) };
  }
  // Photographic whites are already measured and muted in the library. Applying
  // the stock-eye correction again made them dark beside the face's sky fill.
  if (!material.userData?.chiPhotoOwned) material.color.multiplyScalar(EYES.sclera_value);
  const uniforms = {
    chiEnvironmentScale: { value: 1 },
    chiEyeHemi: { value: EYE_HEMI.gain },
    chiSkinRest: { value: restMatrix(mesh, root) },
    chiSclera: { value: new THREE.Vector4(...forwardOf(mesh, root).toArray(), material.userData?.chiPhotoOwned ? EYES.photo_corner_shade : EYES.corner_shade) },
  };
  chain(material, KEY.sclera, uniforms, shader => {
    shader.vertexShader = VERTEX_DECLARE + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX}`);
    shader.fragmentShader = ENVIRONMENT_DECLARE + EYE_HEMI_DECLARE + SCLERA_DECLARE + shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', environmentLighting)
      .replace('#include <color_fragment>', `#include <color_fragment>${SCLERA_COLOR}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>${EYE_HEMI_SKY}`);
  });
  // T-4298: the corner shade moved into the lids' (head-fixed) shade; the old one turned with the eye.
  uniforms.chiSclera.value.w = 0;
  return { ...uniforms, ...shadeEyeLids(material, mesh, root, false) };
}

/** Iris fibres for flat recorded colours, without another image or pass.
 * Screen derivatives suppress fibres before they become subpixel stripes.
 */
const detailedIrises = new WeakSet();
export function patchIrisDetail(material) {
  if (material?.name !== 'eyes__iris' || !material.isMeshStandardMaterial || material.map || detailedIrises.has(material)) return false;
  detailedIrises.add(material);
  chain(material, KEY.iris, {}, shader => {
    shader.vertexShader = 'varying vec2 vChiIrisUv;\n' + shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvChiIrisUv = uv;');
    shader.fragmentShader = 'varying vec2 vChiIrisUv;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 q = vec2( fract( vChiIrisUv.x * 2.0 ), vChiIrisUv.y ) - 0.5;
        float r = length( q ) / 0.45;
        float angle = atan( q.y, q.x );
        float detail = 1.0 - smoothstep( 0.015, 0.035, fwidth( angle ) );
        float fibres = 1.0;
        if ( detail > 0.0 ) {
          float strands = sin( angle * 47.0 + r * 13.0 ) * sin( angle * 83.0 - r * 9.0 );
          fibres += 0.14 * detail * strands * smoothstep( 0.38, 0.52, r );
        }
        float pixel = max( fwidth( r ), 0.001 );
        float limbus = 1.0 - 0.45 * smoothstep( 0.84 - pixel, 1.0 + pixel, r );
        diffuseColor.rgb *= fibres * limbus;
      }`);
  });
  material.needsUpdate = true;
  return true;
}

/** The way a body faces in its bind pose: from its head bone out to its eyes (else +z). */
function forwardOf(mesh, root) {
  const bones = mesh.skeleton?.bones ?? [];
  const at = name => {
    const i = bones.findIndex(b => b.name === name);
    return i < 0 ? null : boneRest(mesh, root, i);
  };
  const head = at('head'), l = at('eye_l'), r = at('eye_r');
  if (!head || !l || !r) return new THREE.Vector3(0, 0, 1);
  const f = l.clone().add(r).multiplyScalar(.5).sub(head).setY(0);
  return f.lengthSq() > 1e-8 ? f.normalize() : new THREE.Vector3(0, 0, 1);
}

/** The face's frame in metres: origin between the eyes, x to the body's left, y up, z forward. */
export function headFrame(mesh, root) {
  const bones = mesh.skeleton?.bones ?? [];
  const at = name => { const i = bones.findIndex(b => b.name === name); return i < 0 ? null : boneRest(mesh, root, i); };
  const head = at('head'), l = at('eye_l'), r = at('eye_r');
  if (!head || !l || !r) return null;
  const o = l.clone().add(r).multiplyScalar(.5);
  const x = l.clone().sub(r).normalize(), y = new THREE.Vector3(0, 1, 0);
  y.addScaledVector(x, -x.dot(y)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  if (z.dot(o.clone().sub(head)) < 0) z.negate();
  return { o, x, y, z, head };
}

/**
 * The lids' edges (T-3493): the skin's open boundary round each eye, in the face's metric
 * bind pose (`face`: { P, index, count } as human-hair.js's metricSurface gives). Each edge
 * carries its two vertices and their points, its length, which eye (+1 the body's left, -1
 * its right), whether it is the upper lid's, and how far across the opening it lies (0 at the
 * inner corner, 1 at the outer). A seam's duplicate edge is kept once.
 */
export function lidEdges(face, f) {
  const I = face.index, n = face.count, uses = new Map();
  const v = new THREE.Vector3();
  const local = new Array(n);
  // Only an edge with both ends in an eye can survive the filter below. Count
  // those same edges directly rather than storing the entire body's edge map.
  for (let i = 0; i < n; i++) {
    v.fromArray(face.P, 3*i).sub(f.o);
    const x = v.dot(f.x)*100, y = v.dot(f.y)*100, z = v.dot(f.z)*100;
    if (Math.abs(x) > .8 && Math.abs(x) < 5.5 && Math.abs(y) < 1.6 && z > -1.5) local[i] = [x,y,z];
  }
  const edge = (a, b) => {
    if (!local[a] || !local[b] || Math.sign(local[a][0]) !== Math.sign(local[b][0])) return;
    const key = a < b ? a * n + b : b * n + a;
    uses.set(key, (uses.get(key) ?? 0) + 1);
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (!local[a] && !local[b]) continue;
    edge(a, b); edge(b, c); edge(c, a);
  }
  const sides = { 1: [], '-1': [] };
  for (const [key, c] of uses) {
    if (c !== 1) continue;
    const a = Math.floor(key / n), b = key % n, la = local[a], lb = local[b];
    sides[Math.sign(la[0])].push({ a, b, la, lb });
  }
  const out = [];
  for (const [side, edges] of Object.entries(sides)) {
    if (edges.length < 6) continue;
    const pts = edges.flatMap(e => [e.la, e.lb]);
    const x0 = Math.min(...pts.map(q => Math.abs(q[0]))), x1 = Math.max(...pts.map(q => Math.abs(q[0])));
    // The line from corner to corner: above it the upper lid, below it the lower.
    const inner = pts.find(q => Math.abs(q[0]) === x0), outer = pts.find(q => Math.abs(q[0]) === x1);
    const chord = ax => inner[1] + (outer[1] - inner[1]) * (ax - x0) / Math.max(1e-6, x1 - x0);
    const seen = [];
    for (const e of edges) {
      const m = [(e.la[0] + e.lb[0]) / 2, (e.la[1] + e.lb[1]) / 2, (e.la[2] + e.lb[2]) / 2];
      if (seen.some(q => Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]) < .01)) continue;
      seen.push(m);
      const pa = new THREE.Vector3().fromArray(face.P, 3 * e.a), pb = new THREE.Vector3().fromArray(face.P, 3 * e.b);
      out.push({ a: e.a, b: e.b, pa, pb, la: e.la, lb: e.lb, length: pa.distanceTo(pb), side: Number(side),
        upper: m[1] > chord(Math.abs(m[0])), across: (Math.abs(m[0]) - x0) / Math.max(1e-6, x1 - x0) });
    }
  }
  return out;
}

/**
 * T-4298, round 9: how far each eye may turn sideways in its head. The life layer turned every
 * eye to 28 deg; on many faces that drove the iris under the inner corner's skin (the caruncle
 * and canthus showed red beside it, and the iris, turned fully into the corner and under the
 * lid's shadow, went flat black at 1 m). Each eye's yaw is limited, per face, to where
 * `corner_m` of white still shows between the iris and the corner, read straight on at the
 * globe's own height, never less than `floor_deg` (an eye that cannot turn at all looks dead)
 * nor more than `max_deg` (the life layer's old limit). Yaw is the life layer's: radians, +
 * towards the body's left.
 */
export const GAZE_FIT = Object.freeze({ corner_m: .0005, floor_deg: 8, max_deg: 28 });

/**
 * T-4298: the white left between the iris and each end of the opening, straight on (metres;
 * negative = the iris under the skin). `iris`: [x, y] of the iris's vertices, `rim`: the lid
 * margin's edges as [[x, y], [x, y]], both in the face's frame with x to the body's left; `split`:
 * the x between the two ends (the globe's centre); `row`: the height read at (the globe's centre,
 * fixed in the head, so an eye looking up or down is not read against its lid's middle). Each iris
 * vertex near its own middle row is carried out along its circle, so a coarse iris ring reads as a
 * fine one, and the circle (an ellipse once turned) is cut at `row`. { plus, minus } (towards +x,
 * towards -x), each null where the margin does not cross that row or the iris does not reach it.
 */
export function openingGaps(iris, rim, split = 0, row = null) {
  if (iris.length < 6) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of iris) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rv = (y1 - y0) / 2;
  if (!(rv > 1e-4)) return null;
  let hi = -Infinity, lo = Infinity;
  for (const [x, y] of iris) {
    const t = (y - cy) / rv;
    if (Math.abs(t) > .7) continue;
    const out = (x - cx) / Math.sqrt(1 - t * t);
    hi = Math.max(hi, out); lo = Math.min(lo, out);
  }
  const y = row ?? cy, t = (y - cy) / rv;
  if (!(hi > -Infinity) || Math.abs(t) >= 1) return { plus: null, minus: null };
  const cut = Math.sqrt(1 - t * t);
  let plus = Infinity, minus = -Infinity;
  for (const [a, b] of rim) {
    if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
    const x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
    if (x > split) plus = Math.min(plus, x); else minus = Math.max(minus, x);
  }
  return { plus: plus < Infinity ? plus - (cx + hi * cut) : null, minus: minus > -Infinity ? (cx + lo * cut) - minus : null };
}

/**
 * How a blink shuts the eye (T-3493). The exported eyeBlink targets squash a box round each
 * eye flat to its centre's height, brow and cheek with it (tools/human_teamster_blend.py); a
 * face that blinked pinched its forehead down into its nose. Here the lids are turned about
 * the eye's own centre, so they slide over the eyeball as a lid does: the upper lid's edge
 * down to `meet` of the way from the lower lid's edge, the lower lid's up to the same line,
 * the skin above the upper edge following less and less to `upper_cm` above it, below the
 * lower to `lower_cm`, and nothing past `corner_cm` beyond either corner. T-4298: shut, the
 * two margins overlap by `overlap_cm`, and a fitted globe's lid passes `clear_cm` outside it;
 * open, a varied lid rests that far outside it too, more by its coarse margin's sag (to `sag_cm`).
 */
export const BLINK = Object.freeze({ meet: .3, upper_cm: 1.1, lower_cm: .55, corner_cm: .45, clear_cm: .02, overlap_cm: .02, rest_cm: .015, sag_cm: .05 });
const blinked = new WeakSet();

/** T-3860: a lid's turn varies across its surface. Rotating each normal by
 * that vertex's turn omits the deformation's gradient and makes a dark band
 * where the lid meets the brow. Turn the authored normal by the surface's
 * actual change instead, retaining its original smoothness and seams.
 * Initialization only; reuse the export's normal target and add no GPU buffer. */
function blinkSurfaceNormals(g, pos, target, normal, delta) {
  const n = pos.count, index = g.index?.array;
  // T-4360: Only triangles with a moving corner can change a normal. Mark their three
  // vertices, including stationary neighbours, without propagating the mark
  // further. Use the actual stored offsets after quantisation.
  const affected = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (target.getX(i) || target.getY(i) || target.getZ(i)) affected[i] = 2;
  for (let at = 0; at < (index?.length ?? n); at += 3) {
    const a = index?.[at] ?? at, b = index?.[at + 1] ?? at + 1, c = index?.[at + 2] ?? at + 2;
    if ((affected[a] | affected[b] | affected[c]) & 2) {
      affected[a] |= 1; affected[b] |= 1; affected[c] |= 1;
    }
  }
  // Accumulate ALL faces incident on each marked vertex in export order.
  // Dropping even a stationary face would change the normal at the boundary.
  const before = new Float32Array(n * 3), after = new Float32Array(n * 3);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  const u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let at = 0; at < (index?.length ?? n); at += 3) {
    const a = index?.[at] ?? at, b = index?.[at + 1] ?? at + 1, c = index?.[at + 2] ?? at + 2;
    if (!(affected[a] || affected[b] || affected[c])) continue;
    p.fromBufferAttribute(pos, a); q.fromBufferAttribute(pos, b); r.fromBufferAttribute(pos, c);
    u.subVectors(q, p).cross(v.subVectors(r, p));
    for (const i of [a, b, c]) { before[3*i] += u.x; before[3*i+1] += u.y; before[3*i+2] += u.z; }
    p.add(v.fromBufferAttribute(target, a)); q.add(v.fromBufferAttribute(target, b)); r.add(v.fromBufferAttribute(target, c));
    u.subVectors(q, p).cross(v.subVectors(r, p));
    for (const i of [a, b, c]) { after[3*i] += u.x; after[3*i+1] += u.y; after[3*i+2] += u.z; }
  }
  const turn = new THREE.Quaternion();
  const packed = delta.isBufferAttribute && !delta.isInterleavedBufferAttribute && delta.itemSize === 3;
  if (packed) delta.array.fill(0);
  const encode = delta.normalized ? x => Math.max(-1, Math.min(1, x)) : x => x;
  for (let i = 0; i < n; i++) {
    if (!packed) delta.setXYZ(i, 0, 0, 0);
    if (!affected[i]) continue;
    p.fromArray(before, 3*i); q.fromArray(after, 3*i);
    if (p.lengthSq() < 1e-24 || q.lengthSq() < 1e-24) continue; // a collapsed triangle has no surface normal
    p.normalize(); q.normalize();
    if (p.distanceToSquared(q) < 1e-12) { delta.setXYZ(i, 0, 0, 0); continue; }
    r.fromBufferAttribute(normal, i);
    u.copy(r).normalize().applyQuaternion(turn.setFromUnitVectors(p, q)).sub(r);
    // Quantized exports store relative normals in signed normalized integers.
    // A delta beyond that range wraps through zero in BufferAttribute.setXYZ.
    // Keep their existing allocation, and saturate the exceptional deep folds.
    delta.setXYZ(i, encode(u.x), encode(u.y), encode(u.z));
  }
}

// T-4325. Keep the hot stores local to the Float32 scratch buffer. The
// shared Vector3.toArray also writes to ordinary arrays and interleaved data.
function eyePoints(pos, R) {
  const P = new Float32Array(pos.count * 3), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(R);
    P[3 * i] = p.x; P[3 * i + 1] = p.y; P[3 * i + 2] = p.z;
  }
  return P;
}

export function shapeBlink(mesh, root, { force = false } = {}) {
  const g = mesh.geometry, dict = mesh.morphTargetDictionary, targets = g?.morphAttributes?.position;
  if (!dict || !targets?.length || !g.morphTargetsRelative || !g.attributes.position) return false;
  const sides = [['eyeBlinkLeft', 1], ['eyeBlinkRight', -1]].filter(([k]) => targets[dict[k]]);
  // Once per target: every clone of an export shares its targets (a varied face too).
  if (!sides.length || (!force && sides.every(([k]) => blinked.has(targets[dict[k]])))) return false;
  const f = headFrame(mesh, root);
  if (!f) return false;
  const pos = g.attributes.position, n = pos.count, R = restMatrix(mesh, root);
  const back = new THREE.Matrix3().setFromMatrix4(R).invert();
  // Replace the export's flattened normal targets alongside its position targets.
  const normals = g.morphAttributes.normal, nrm = g.attributes.normal;
  const P = new Float32Array(n * 3), L = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(R);
    P[3 * i] = v.x; P[3 * i + 1] = v.y; P[3 * i + 2] = v.z;
    v.sub(f.o);
    L[3 * i] = v.dot(f.x) * 100;
    L[3 * i + 1] = v.dot(f.y) * 100;
    L[3 * i + 2] = v.dot(f.z) * 100;
  }
  const index = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i);
  const edges = lidEdges({ P, index, count: n }, f);
  const bones = mesh.skeleton.bones, eye = name => {
    const c = boneRest(mesh, root, bones.findIndex(b => b.name === name)).sub(f.o);
    return [c.dot(f.x) * 100, c.dot(f.y) * 100, c.dot(f.z) * 100];
  };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let shaped = false;
  for (const [name, side] of sides) {
    const attr = targets[dict[name]], nAttr = normals?.[dict[name]] ?? null;
    if (!force && blinked.has(attr)) continue;
    const mine = edges.filter(e => e.side === side);
    const line = up => mine.filter(e => e.upper === up).flatMap(e => [e.la, e.lb]).map(q => [Math.abs(q[0]), q[1], q[2]]).sort((a, b) => a[0] - b[0]);
    const U = line(true), D = line(false);
    if (U.length < 4 || D.length < 4) continue;   // no opening found: leave the export's target
    const at = (pts, ax) => {
      if (ax <= pts[0][0]) return pts[0];
      for (let k = 1; k < pts.length; k++) if (ax <= pts[k][0]) {
        const t = (ax - pts[k - 1][0]) / Math.max(1e-6, pts[k][0] - pts[k - 1][0]);
        return [ax, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t, pts[k - 1][2] + (pts[k][2] - pts[k - 1][2]) * t];
      }
      return pts[pts.length - 1];
    };
    const x0 = Math.min(U[0][0], D[0][0]), x1 = Math.max(U[U.length - 1][0], D[D.length - 1][0]);
    const c = eye(side > 0 ? 'eye_l' : 'eye_r');
    // T-4298: where the globe was fitted (fitEyePivots, before fitBlinkTargets), a shut lid
    // passes over it: a varied face's lid margin can rest up to 0.8 mm inside its globe, and
    // turned at its own radius it closed inside the white, which showed through the shut seam.
    // Only a tightly packed signed-integer target can be cleared here.
    // Interleaved buffers may contain another attribute. Floating offsets
    // also retain the signs of zeros from the original transform.
    const packed = attr.isBufferAttribute && !attr.isInterleavedBufferAttribute && attr.itemSize === 3 &&
      (attr.array instanceof Int16Array || attr.array instanceof Int8Array);
    if (packed) attr.array.fill(0);
    const globe = root.userData.chiEyeGlobe?.[side > 0 ? 'eye_l' : 'eye_r'], clear = globe ? (globe * 100 + BLINK.clear_cm) ** 2 : 0;
    for (let i = 0; i < n; i++) {
      const x = L[3 * i], y = L[3 * i + 1], z = L[3 * i + 2], ax = Math.abs(x);
      let d = [0, 0, 0];
      if (Math.sign(x) === side && ax > x0 - BLINK.corner_cm && ax < x1 + BLINK.corner_cm && z > c[2] - .2 && Math.abs(y - c[1]) < 2.5) {
        const u = at(U, ax), l = at(D, ax), meetY = l[1] + BLINK.meet * (u[1] - l[1]);
        const wc = 1 - smooth(0, BLINK.corner_cm, Math.max(x0 - ax, ax - x1, 0));
        const upper = y >= (u[1] + l[1]) / 2;
        const edge = upper ? u : l, h = upper ? y - u[1] : l[1] - y;
        const w = (1 - smooth(0, upper ? BLINK.upper_cm : BLINK.lower_cm, Math.max(0, h))) * wc;
        if (w > 0) {
          // T-3864: the lid has thickness. Turning its outer rim by the
          // inner margin's angle drives the upper rim through the lower one.
          // Move every depth of the margin to one seam, retaining each
          // vertex's own radius about the globe. Rows above/below remain
          // ordered; the small overhanging rim cannot cross the seam.
          const dy = y - c[1], dz = z - c[2];
          // T-4298: the two margins are polylines that meet vertex for vertex, not edge for edge;
          // between their vertices a sliver of up to 0.2 mm stayed open at full shut and showed the
          // eye at 1 m. The margins overlap by `overlap_cm`, fading out within a millimetre of them.
          const lap = BLINK.overlap_cm * (1 - smooth(0, .1, Math.max(0, h)));
          const marginY = meetY + (upper ? 1 : -1) * (Math.max(0, h) - lap);
          const moveY = (marginY - y) * w, nextY = dy + moveY;
          // Out to the globe's surface by as much of the way as the lid moves (w), no further.
          // The hinge turns in the YZ plane. At this lateral offset the globe's
          // cross-section is smaller than its equator, especially near the corners.
          const section = clear - (x - c[0]) ** 2;
          const r = Math.hypot(dy, dz), out = dz > 0 && section > r * r ? (Math.sqrt(section) - r) * w : 0;
          const nextZ = Math.sign(dz || 1) * Math.sqrt(Math.max(0, (r + out) ** 2 - nextY * nextY));
          d = [0, moveY, nextZ - dz];
        }
      }
      if (packed && d[1] === 0 && d[2] === 0) continue;
      v.copy(f.y).multiplyScalar(d[1] / 100).addScaledVector(f.z, d[2] / 100).applyMatrix3(back);
      attr.setXYZ(i, v.x, v.y, v.z);
    }
    if (nAttr && nrm) blinkSurfaceNormals(g, pos, attr, nrm, nAttr);
    attr.needsUpdate = true;
    if (nAttr) nAttr.needsUpdate = true;
    blinked.add(attr);
    shaped = true;
  }
  return shaped;
}

const fittedBlinks = new WeakSet();
/** T-3860: fit the blink after the head and ocular pivots are fitted. A source
 * blink added to a reshaped eye leaves that reshaping's gap even at full closure.
 * Each cached varied geometry owns its two targets; all other slots are shared.
 * Target counts/types stay exact, so the GPU morph-texture dimensions do too.
 * Low LODs without blink targets allocate nothing. No rest vertex is changed. */
export function fitBlinkTargets(root) {
  let changed = 0;
  root.traverse(mesh => {
    const g = mesh.geometry, dict = mesh.morphTargetDictionary;
    if (!mesh.isSkinnedMesh || !g?.userData?.chiVariedSkin || fittedBlinks.has(g) || !g.morphTargetsRelative) return;
    const ids = ['eyeBlinkLeft', 'eyeBlinkRight'].map(name => dict?.[name]);
    const before = g.morphAttributes;
    if (!ids.every(i => Number.isInteger(i) && before.position?.[i])) return;
    let cpuBytes = 0;
    if (!g.userData.chiPrivateBlink) {
      const own = { ...before };
      for (const name of ['position', 'normal']) if (before[name]) {
        own[name] = before[name].slice();
        for (const i of ids) if (own[name][i]) {
          own[name][i] = own[name][i].clone(); cpuBytes += own[name][i].array.byteLength;
        }
      }
      g.morphAttributes = own;
    }
    if (!shapeBlink(mesh, root, { force: true })) { g.morphAttributes = before; return; }
    fittedBlinks.add(g);
    g.userData.chiPrivateBlink = true;
    g.userData.chiBlinkFit = { cpuBytes, targets: before.position.length, vertices: g.attributes.position.count };
    changed++;
  });
  return changed;
}

/** A bone's bind-pose position in metres, relative to `root`. */
export function boneRest(mesh, root, i) {
  root.updateMatrixWorld(true);
  const s = mesh.skeleton;
  return new THREE.Vector3().applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert()
    .multiply(s.bones[0].matrixWorld).multiply(s.boneInverses[0]).multiply(s.boneInverses[i].clone().invert()));
}

/**
 * T-3836: a fitted globe must turn about its own centre. Variation translates the
 * eye meshes with their sockets; the export's eye bones still sit in the original
 * head. Fit a sphere to each sclera, move that bone's pivot and compensate every
 * inverse bind that uses it. Source geometry and UVs stay exact. Where the fitted
 * lids expose a lower socket, seat the whole globe inside that opening as well.
 * Called on a fresh clone at rest, before its mixer/life layer is bound.
 */
const eyePivots = new WeakSet();
function eyeCarrier(bone) {
  if (bone.parent.userData.chiEyePivot) return bone.parent;
  // Clips contain even constant eye-position tracks. Keep their authored local
  // coordinates under a fixed offset, so the mixer cannot undo the socket fit.
  const carrier = new THREE.Group();
  carrier.name = `${bone.name}__fit`;
  carrier.userData.chiEyePivot = true;
  bone.parent.add(carrier);
  carrier.add(bone);
  return carrier;
}
function offsetEyeBind(meshes, bone, local) {
  const correction = new THREE.Matrix4().makeTranslation(-local.x, -local.y, -local.z), seen = new Set();
  for (const mesh of meshes) {
    const s = mesh.skeleton, i = s.bones.indexOf(bone);
    if (i < 0 || seen.has(s)) continue;
    seen.add(s);
    // SkeletonUtils shares these matrices with the source; replace our entries.
    s.boneInverses = s.boneInverses.slice();
    s.boneInverses[i] = correction.clone().multiply(s.boneInverses[i]);
  }
}
function fitScleraSphere(p, R, side, origin) {
  const v = new THREE.Vector3();
  // Solve |q-c|²=r² about the old pivot. Centimetres keep the normal equations
  // well conditioned for quantised meshes whose positions are not in metres.
  const A = Array.from({ length: 4 }, () => new Float64Array(5)), pts = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(R);
    if (Math.sign(v.x) !== side) continue;
    const q = v.clone().sub(origin).multiplyScalar(100), row = [2*q.x, 2*q.y, 2*q.z, 1], b = q.lengthSq();
    pts.push(q);
    for (let j = 0; j < 4; j++) { for (let k = 0; k < 4; k++) A[j][k] += row[j]*row[k]; A[j][4] += row[j]*b; }
  }
  if (pts.length < 12) return null;
  for (let j = 0; j < 4; j++) {
    let best = j;
    for (let k = j+1; k < 4; k++) if (Math.abs(A[k][j]) > Math.abs(A[best][j])) best = k;
    [A[j], A[best]] = [A[best], A[j]];
    if (Math.abs(A[j][j]) < 1e-10) return null;
    const d = A[j][j]; for (let k = j; k < 5; k++) A[j][k] /= d;
    for (let l = 0; l < 4; l++) if (l !== j) { const w = A[l][j]; for (let k = j; k < 5; k++) A[l][k] -= w*A[j][k]; }
  }
  const c = new THREE.Vector3(A[0][4], A[1][4], A[2][4]);
  const radius = Math.sqrt(A[3][4] + c.lengthSq()) / 100;
  if (!(radius > .006 && radius < .02) || pts.some(q => Math.abs(q.distanceTo(c)/100 - radius) > .0003)) return null;
  return { radius, delta: c.multiplyScalar(.01) };
}

// T-4846: the open rim of each white has no faces on its iris side. The
// exported mesh normals tilt there (up to ten degrees), kinking the tear
// reflection and pulling lid shade onto the iris. Use the same sphere as
// the gaze pivot, writing only normals on the shared source before cloning.
const smoothedWhites = new WeakSet();
function smoothSclera(mesh, root) {
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal;
  if (!mesh.skeleton || !p || !n || p.count !== n.count || smoothedWhites.has(g)) return;
  const R = restMatrix(mesh, root), back = new THREE.Matrix3().setFromMatrix4(R).transpose();
  const v = new THREE.Vector3();
  for (const side of [-1, 1]) {
    const index = mesh.skeleton.bones.findIndex(b => b.name === (side > 0 ? 'eye_l' : 'eye_r'));
    if (index < 0) continue;
    const origin = boneRest(mesh, root, index);
    const sphere = fitScleraSphere(p, R, side, origin);
    if (!sphere) continue;
    const centre = origin.add(sphere.delta);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(R);
      if (Math.sign(v.x) !== side) continue;
      v.sub(centre).applyMatrix3(back).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    smoothedWhites.add(g);
  }
  if (smoothedWhites.has(g)) n.needsUpdate = true;
}

export function fitEyePivots(root) {
  if (eyePivots.has(root) || root.userData.chiEyePivotsFitted) return 0;
  eyePivots.add(root);
  const meshes = [];
  root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const sclera = meshes.find(m => m.material?.name === 'eyes__sclera');
  if (!sclera?.geometry.attributes.position) return 0;
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert(), R = restMatrix(sclera, root);
  const p = sclera.geometry.attributes.position, v = new THREE.Vector3();
  const iris = meshes.find(m => m.material?.name === 'eyes__iris'), ip = iris?.geometry.attributes.position;
  const irisRest = ip ? restMatrix(iris, root) : null, forward = {}, globes = {};
  let changed = 0;
  for (const [name, side] of [['eye_l', 1], ['eye_r', -1]]) {
    const bone = root.getObjectByName(name);
    if (!bone?.isBone || !bone.parent) continue;
    const B = rootInv.clone().multiply(bone.matrixWorld), origin = new THREE.Vector3().setFromMatrixPosition(B);
    const sphere = fitScleraSphere(p, R, side, origin);
    if (!sphere) continue;
    const { radius, delta } = sphere;
    globes[name] = radius;   // T-4298: the fitted lids keep outside it (shapeBlink)
    if (ip) {
      const box = new THREE.Box3();
      for (let i = 0; i < ip.count; i++) { v.fromBufferAttribute(ip, i).applyMatrix4(irisRest); if (Math.sign(v.x) === side) box.expandByPoint(v); }
      const axis = box.getCenter(new THREE.Vector3()).sub(origin).sub(delta);
      if (axis.length() > .005 && axis.length() < .018) forward[name] = axis.normalize().toArray();
    }
    if (delta.lengthSq() < 1e-10 || delta.length() > .03) continue;
    const local = delta.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(B).invert());
    const parent = rootInv.clone().multiply(bone.parent.matrixWorld);
    eyeCarrier(bone).position.add(delta.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(parent).invert()));
    offsetEyeBind(meshes, bone, local);
    changed++;
  }
  root.updateMatrixWorld(true);
  if (Object.keys(forward).length) root.userData.chiEyeForward = forward;
  if (Object.keys(globes).length) root.userData.chiEyeGlobe = globes;
  seatEyeGlobes(root, meshes);
  seatOpenLids(root, meshes);
  fitLidShade(root);
  root.userData.chiEyePivotsFitted = true;
  return changed;
}

/** Seat an unchanged globe in its own fitted lids, never enlarge the opening. */
function seatEyeGlobes(root, meshes) {
  const skin = meshes.filter(m => /^skin($|__)/.test(m.material?.name ?? ''))
    .sort((a,b) => b.geometry.attributes.position.count-a.geometry.attributes.position.count)[0];
  if (!skin) return;
  const f = headFrame(skin, root);
  if (!f) return;
  const p = skin.geometry.attributes.position, R = restMatrix(skin, root), P = eyePoints(p, R), v = new THREE.Vector3();
  // T-4298: a shared varied face is read as it was made, before a figure seated its lids (seatOpenLids).
  const seat = seatedRest.get(skin.geometry);
  if (seat) for (let k=0;k<seat.ids.length;k++) v.fromArray(seat.was,3*k).applyMatrix4(R).toArray(P,3*seat.ids[k]);
  const edges = lidEdges({P,index:skin.geometry.index?.array ?? Array.from({length:p.count},(_,i)=>i),count:p.count},f);
  const rootInv = root.matrixWorld.clone().invert(), shifts = {}, seats = new Map(), lidLines = [], yawFit = { skin, f, eyes: {} };
  for (const [name, side] of [['eye_l',1],['eye_r',-1]]) {
    const bone = root.getObjectByName(name);
    if (!bone?.parent) continue;
    const c = bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInv).sub(f.o);
    const ax = Math.abs(c.dot(f.x))*100, lines = [true,false].map(upper => edges.filter(e => e.side===side&&e.upper===upper)
      .flatMap(e=>[e.la,e.lb]).sort((a,b)=>Math.abs(a[0])-Math.abs(b[0])));
    const at = pts => {
      for(let i=1;i<pts.length;i++) if(ax>=Math.abs(pts[i-1][0])&&ax<=Math.abs(pts[i][0])) {
        const a=pts[i-1],b=pts[i],span=Math.abs(b[0])-Math.abs(a[0]);
        if(span>1e-6) return a[1]+(b[1]-a[1])*(ax-Math.abs(a[0]))/span;
      }
      return null;
    };
    const [up,down] = lines.map(at);
    if(up===null||down===null||up-down<.2||up-down>1.8) continue;
    // A relaxed upper lid overlaps the iris slightly more than the lower lid.
    const want=(up+down)/200+Math.min(.001,(up-down)*.001), dy=Math.max(-.004,Math.min(.004,want-c.dot(f.y)));
    { // T-4298: where the lids' edges lie on the seated globe, for their shade (fitLidShade)
      const r=root.userData.chiEyeGlobe?.[name]??.012, cy=c.dot(f.y)+dy, span=(v,[a,b])=>Math.max(a,Math.min(b,v));
      lidLines.push([span((up/100-cy)/r,EYES.lid_upper_span),span((down/100-cy)/r,EYES.lid_lower_span)]);
    }
    yawFit.eyes[name] = { side, c: c.clone(), dy, rim: edges.filter(e => e.side === side).map(e => [e.a, e.b]) };   // fitEyeYaw
    if(Math.abs(dy)<1e-5) continue;
    const carrier=eyeCarrier(bone), delta=f.y.clone().multiplyScalar(dy), parent=rootInv.clone().multiply(carrier.parent.matrixWorld);
    const B=rootInv.clone().multiply(bone.matrixWorld);
    carrier.position.add(delta.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(parent).invert()));
    // The skin has tiny eye-bone weights too. Compensate its bind so seating
    // cannot pull the lids; translate only the three ocular position buffers.
    // Preserve body/eye skeleton sharing; existing cloth-motion rigs stay separate.
    offsetEyeBind(meshes,bone,delta.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(B).invert()));
    for(const mesh of meshes) {
      if(!/^eyes__(sclera|iris|pupil)$/.test(mesh.material?.name??'')) continue;
      const R=restMatrix(mesh,root), raw=delta.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(R).invert());
      if(!seats.has(mesh)) seats.set(mesh,[]);
      seats.get(mesh).push({side,raw,R});
    }
    shifts[name]=dy;
  }
  // T-4455: the moved globes are written after both sides are known, never into the geometry
  // the figure was cloned with (every figure of the export shares it, and the next one would fit
  // its pivots to globes already moved). A figure's own eyes (a photographed face's) move in
  // place; otherwise figures whose eyes move alike share one moved copy (seatedEyes).
  for(const [mesh,moves] of seats) mesh.geometry=seatedEyes(mesh.geometry,moves);
  if(lidLines.length) root.userData.chiEyeLidLines={upper:lidLines.reduce((t,l)=>t+l[0],0)/lidLines.length,lower:lidLines.reduce((t,l)=>t+l[1],0)/lidLines.length};
  if(Object.keys(shifts).length) root.userData.chiEyeSocketShift=shifts;
  eyeYawFits.set(root, yawFit);
  root.updateMatrixWorld(true);
}

/** T-4298, round 9: what seatEyeGlobes read for each eye's sideways limits (fitEyeYaw). */
const eyeYawFits = new WeakMap();

/**
 * T-4298, round 9: each eye's sideways limits (GAZE_FIT), `root.userData.chiEyeYawLimits`:
 * { eye_l: [lo, hi], eye_r: [lo, hi] } in the life layer's radians (+ towards the body's left).
 * After fitBlinkTargets, with the person's resting lid (`rest`, humans.js: restingLid or the
 * photographed face's) as the street sets it: an older face's lowered lids shorten the opening.
 * The iris's own vertices (as made, about the globe's fitted centre) are turned about the face's
 * up from their home (the fitted iris axis) to each yaw, and the white left to the ends of the lid
 * margin (as seatEyeGlobes found it, posed by the rest lid) read with openingGaps at the seated
 * globe's height. Both eyes turn together (human-life.js), so each limit is that eye's own.
 */
export function fitEyeYaw(root, rest = 0) {
  const fit = eyeYawFits.get(root);
  if (!fit) return null;
  const meshes = [];
  root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const iris = meshes.find(m => m.material?.name === 'eyes__iris'), irisAt = iris?.geometry.attributes.position;
  if (!irisAt) return null;
  const { skin, f } = fit, g = skin.geometry, pos = g.attributes.position, dict = skin.morphTargetDictionary ?? {};
  const blinks = ['eyeBlinkLeft', 'eyeBlinkRight'].map(n => g.morphAttributes?.position?.[dict[n]]).filter(Boolean);
  const R = restMatrix(skin, root), irisRest = restMatrix(iris, root), rootInv = root.matrixWorld.clone().invert();
  const v = new THREE.Vector3(), w = Number.isFinite(rest) ? rest : 0;
  const at = i => {   // a skin vertex at the rest lid, in the face's frame less its origin (metres)
    v.fromBufferAttribute(pos, i);
    if (w && g.morphTargetsRelative) for (const d of blinks) { v.x += w * d.getX(i); v.y += w * d.getY(i); v.z += w * d.getZ(i); }
    return v.applyMatrix4(R).sub(f.o);
  };
  const DEG = Math.PI / 180, floor = GAZE_FIT.floor_deg * DEG, max = GAZE_FIT.max_deg * DEG, limits = {};
  for (const [name, eye] of Object.entries(fit.eyes)) {
    const bone = root.getObjectByName(name), fw = root.userData.chiEyeForward?.[name];
    if (!bone || !fw) continue;
    const centre = bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInv), q = [];
    for (let i = 0; i < irisAt.count; i++) {
      v.fromBufferAttribute(irisAt, i).applyMatrix4(irisRest);
      if (Math.sign(v.x) !== eye.side) continue;
      v.sub(centre);
      q.push([v.dot(f.x), v.dot(f.y), v.dot(f.z)]);
    }
    if (q.length < 6) continue;
    // The life layer turns the iris off its home (the fitted axis) to the yaw asked for at
    // pitch 0: home yaw undone about the face's up, then home pitch about its x.
    const axis = new THREE.Vector3(...fw), ax = axis.dot(f.x), ay = axis.dot(f.y), az = axis.dot(f.z);
    const hy = Math.atan2(ax, az), hp = Math.atan2(ay, Math.hypot(ax, az));
    const level = q.map(([x, y, z]) => {
      const x1 = x * Math.cos(-hy) + z * Math.sin(-hy), z1 = -x * Math.sin(-hy) + z * Math.cos(-hy);
      return [x1, y * Math.cos(hp) - z1 * Math.sin(hp), y * Math.sin(hp) + z1 * Math.cos(hp)];
    });
    const cx = eye.c.dot(f.x), cy = eye.c.dot(f.y) + eye.dy;
    const flat = i => { const p = at(i); return [p.dot(f.x) - cx, p.dot(f.y) - cy]; };
    const rim = eye.rim.map(([a, b]) => [flat(a), flat(b)]);
    const gaps = yaw => {
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      return openingGaps(level.map(([x, y, z]) => [x * cs + z * sn, y]), rim, 0, 0);
    };
    if (!gaps(0)) continue;
    const reach = dir => {   // the furthest turn towards +x (dir 1) or -x (-1) that keeps the white
      const ok = t => { const white = gaps(dir * t)?.[dir > 0 ? 'plus' : 'minus']; return white == null || white >= GAZE_FIT.corner_m; };
      if (ok(max)) return max;
      if (!ok(floor)) return floor;
      let a = floor, b = max;
      for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; }
      return a;
    };
    limits[name] = [-reach(-1), reach(1)];
  }
  if (Object.keys(limits).length) root.userData.chiEyeYawLimits = limits;
  return limits;
}

/**
 * T-4298: how far outside a globe (centre `c`, radius `r`, metres) each vertex of a lid must stand,
 * squared from the centre. `BLINK.clear_cm`, and more where the lid's margin is coarse: a straight
 * edge between two margin vertices on the globe dips inside it by L²/8r at its middle (a 6.7 mm edge
 * at LOD1, 0.46 mm), and the iris passed in front of it there. Read off the edges whose two ends lie
 * within 1.5 mm of the globe's front, up to `BLINK.sag_cm`; one value per position, so the copies
 * of a UV seam move together.
 */
function lidClearance(P, index, c, r, z) {
  const near = (r + .0015) ** 2, at = new Map(), key = i => `${P[3 * i]},${P[3 * i + 1]},${P[3 * i + 2]}`;
  // Classify once per point, then inspect only edges with two candidates.
  const front = new Uint8Array(P.length / 3);
  for (let i = 0; i < front.length; i++) {
    const x = P[3 * i] - c.x, y = P[3 * i + 1] - c.y, w = P[3 * i + 2] - c.z;
    if (x * x + y * y + w * w < near && x * z.x + y * z.y + w * z.z > 0) front[i] = 1;
  }
  const edge = (a, b) => {
    if (!front[a] || !front[b]) return;
    const L2 = (P[3 * a] - P[3 * b]) ** 2 + (P[3 * a + 1] - P[3 * b + 1]) ** 2 + (P[3 * a + 2] - P[3 * b + 2]) ** 2;
    const sag = Math.min(BLINK.sag_cm / 100, L2 / (8 * r));
    for (const i of [a, b]) { const q = key(i); if (!(at.get(q) >= sag)) at.set(q, sag); }
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], third = index[t + 2];
    if (front[a] + front[b] + front[third] < 2) continue;
    edge(a, b); edge(b, third); edge(third, a);
  }
  return i => (r + BLINK.rest_cm / 100 + (at.get(key(i)) ?? 0)) ** 2;
}

/**
 * T-4298: an open lid rests on its globe, never inside it. A varied face's lid margin rested up
 * to 0.9 mm inside its fitted globe, so an iris turned towards a corner (the life layer's ±28°)
 * was drawn in front of the lid. Each skin vertex of the opening that lies inside the globe, on
 * its front half, is brought forward along the face's own z (so the lid line seen from the front
 * does not move) to `BLINK.clear_cm` outside the globe, and its normal turns as its surface does.
 * Only a varied face's own skin (its positions and normals are its own, human-variation.js
 * variantGeometry), once per geometry: the figures that share one share its eyes. The export's
 * geometry is never written. fitBlinkTargets then shapes the blink from this rest.
 */
const seatedLids = new WeakSet();
function seatOpenLids(root, meshes) {
  const globes = root.userData.chiEyeGlobe;
  if (!globes) return 0;
  let moved = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry, pos = g?.attributes?.position;
    if (!g?.userData?.chiVariedSkin || !pos || seatedLids.has(g) || !/^skin($|__)/.test(mesh.material?.name ?? '')) continue;
    seatedLids.add(g);
    const f = headFrame(mesh, root);
    if (!f) continue;
    const n = pos.count, R = restMatrix(mesh, root), back = new THREE.Matrix3().setFromMatrix4(R).invert();
    const P = eyePoints(pos, R);
    const index = g.index?.array ?? null;
    const edges = lidEdges({ P, index: index ?? Array.from({ length: n }, (_, i) => i), count: n }, f);
    const bones = mesh.skeleton?.bones ?? [], shift = new Float32Array(n);   // metres along f.z
    let deepest = 0, count = 0;
    for (const [name, side] of [['eye_l', 1], ['eye_r', -1]]) {
      const r = globes[name], bi = bones.findIndex(b => b.name === name), mine = edges.filter(e => e.side === side);
      if (!r || bi < 0 || mine.length < 6) continue;
      const c = boneRest(mesh, root, bi), clearOf = lidClearance(P, index ?? Array.from({ length: n }, (_, i) => i), c, r, f.z);
      const xs = mine.flatMap(e => [Math.abs(e.la[0]), Math.abs(e.lb[0])]);
      const x0 = (Math.min(...xs) - BLINK.corner_cm) / 100, x1 = (Math.max(...xs) + BLINK.corner_cm) / 100;
      for (let i = 0; i < n; i++) {
        const px = P[3 * i], py = P[3 * i + 1], pz = P[3 * i + 2];
        const lx = (px - f.o.x) * f.x.x + (py - f.o.y) * f.x.y + (pz - f.o.z) * f.x.z;
        if (Math.sign(lx) !== side || Math.abs(lx) < x0 || Math.abs(lx) > x1) continue;
        const ex = px - c.x, ey = py - c.y, ez = pz - c.z;
        const dx = ex * f.x.x + ey * f.x.y + ez * f.x.z, dy = ex * f.y.x + ey * f.y.y + ez * f.y.z, dz = ex * f.z.x + ey * f.z.y + ez * f.z.z;
        const across = dx * dx + dy * dy;
        if (dz <= 0 || Math.abs(dy) > .016) continue;
        const R2 = clearOf(i);
        if (across + dz * dz >= R2) continue;
        shift[i] = Math.sqrt(R2 - across) - dz;
        deepest = Math.max(deepest, shift[i]); count++;
      }
    }
    if (!count) continue;
    // Each moved surface's normals turn as their faces do (as variantGeometry turns a varied
    // face's): only triangles with a moved corner change, and every face round their corners counts.
    const nrm = g.attributes.normal, tri = index ?? Uint32Array.from({ length: n }, (_, i) => i);
    const touched = new Uint8Array(n);
    for (let t = 0; t < tri.length; t += 3) if (shift[tri[t]] || shift[tri[t + 1]] || shift[tri[t + 2]]) touched[tri[t]] = touched[tri[t + 1]] = touched[tri[t + 2]] = 1;
    const before = new Float32Array(n * 3), after = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3(), u = new THREE.Vector3();
    const corner = (i, moved, out) => out.fromArray(P, 3 * i).addScaledVector(f.z, moved ? shift[i] : 0);
    for (let t = 0; t < tri.length; t += 3) {
      const [i, j, k] = [tri[t], tri[t + 1], tri[t + 2]];
      if (!(touched[i] || touched[j] || touched[k])) continue;
      for (const [moved, out] of [[false, before], [true, after]]) {
        corner(i, moved, a); corner(j, moved, b); corner(k, moved, q);
        u.subVectors(b, a).cross(q.sub(a));
        for (const m of [i, j, k]) { out[3 * m] += u.x; out[3 * m + 1] += u.y; out[3 * m + 2] += u.z; }
      }
    }
    const turn = new THREE.Quaternion(), w = new THREE.Vector3(), toMesh = new THREE.Matrix3().setFromMatrix4(R).transpose();
    const ids = new Uint32Array(count), was = new Float64Array(count * 3);
    for (let i = 0, k = 0; i < n; i++) {
      if (shift[i]) {
        ids[k] = i; was[3 * k] = pos.getX(i); was[3 * k + 1] = pos.getY(i); was[3 * k + 2] = pos.getZ(i); k++;
        w.copy(f.z).multiplyScalar(shift[i]).applyMatrix3(back);
        pos.setXYZ(i, pos.getX(i) + w.x, pos.getY(i) + w.y, pos.getZ(i) + w.z);
      }
      if (!nrm || !touched[i]) continue;
      a.fromArray(before, 3 * i); b.fromArray(after, 3 * i);
      if (a.lengthSq() < 1e-24 || b.lengthSq() < 1e-24) continue;
      // The face normals are in the metric rest frame; the stored normal in the mesh's own.
      a.applyMatrix3(toMesh).normalize(); b.applyMatrix3(toMesh).normalize();
      w.fromBufferAttribute(nrm, i).normalize().applyQuaternion(turn.setFromUnitVectors(a, b));
      nrm.setXYZ(i, w.x, w.y, w.z);
    }
    pos.needsUpdate = true;
    if (nrm) nrm.needsUpdate = true;
    seatedRest.set(g, { ids, was });
    g.userData.chiLidSeat = { vertices: count, deepest_mm: +(deepest * 1e3).toFixed(3) };
    moved += count;
  }
  return moved;
}

/**
 * T-4298: the globe draws back as its lid comes down. A blink is one linear morph target, so a
 * lid's margin goes from rest to shut along a chord of its turn, not round the globe: between
 * the two, at a resting lid lowered by age or picture (restingLid, lid_rest), at the life
 * layer's lidFollow looking down, and through every blink, it passed up to 0.3 mm inside the
 * globe, and the iris was drawn over it. A real eye retracts a little in a blink. For each
 * weight (17 steps, 0..1) the least distance the globe must move back along the face's own z
 * for every lid vertex of the opening to stay `BLINK.clear_cm` outside it is read once per
 * varied face's geometry (after fitBlinkTargets has shaped the blink), capped at `retract_cm`;
 * eyeRetraction gives a figure's carriers and tables, retractEyes moves them for the weights
 * the face is drawn with. No GPU memory: the eye bones turn every frame already.
 */
const RETRACT = Object.freeze({ steps: 16, cap_cm: .1 });
const retractTables = new WeakMap();
function retractTable(mesh, root, name, side, f) {
  const g = mesh.geometry, dict = mesh.morphTargetDictionary, slot = dict?.[side > 0 ? 'eyeBlinkLeft' : 'eyeBlinkRight'];
  const delta = g.morphAttributes?.position?.[slot], r = root.userData.chiEyeGlobe?.[name];
  const bi = mesh.skeleton.bones.findIndex(b => b.name === name);
  if (!delta || !r || bi < 0 || !g.morphTargetsRelative) return null;
  let own = retractTables.get(g);
  if (!own) retractTables.set(g, own = {});
  if (own[name] !== undefined) return own[name];
  const pos = g.attributes.position, n = pos.count, R = restMatrix(mesh, root), L = new THREE.Matrix3().setFromMatrix4(R);
  const c = boneRest(mesh, root, bi), p = new THREE.Vector3(), d = new THREE.Vector3();
  const P = eyePoints(pos, R), index = g.index?.array ?? Array.from({ length: n }, (_, i) => i);
  const edges = lidEdges({ P, index, count: n }, f).filter(e => e.side === side), clearOf = lidClearance(P, index, c, r, f.z);
  if (edges.length < 6) return (own[name] = null);
  const xs = edges.flatMap(e => [Math.abs(e.la[0]), Math.abs(e.lb[0])]);
  const x0 = (Math.min(...xs) - BLINK.corner_cm) / 100, x1 = (Math.max(...xs) + BLINK.corner_cm) / 100;
  const table = new Float32Array(RETRACT.steps + 1);
  for (let i = 0; i < n; i++) {
    p.fromArray(P, 3 * i);
    const lx = p.clone().sub(f.o).dot(f.x);
    if (Math.sign(lx) !== side || Math.abs(lx) < x0 || Math.abs(lx) > x1) continue;
    d.fromBufferAttribute(delta, i);
    if (!d.x && !d.y && !d.z) continue;
    d.applyMatrix3(L);
    p.sub(c);
    if (Math.abs(p.dot(f.y)) > .016 || p.dot(f.z) <= 0) continue;
    const R2 = clearOf(i);
    for (let k = 1; k <= RETRACT.steps; k++) {
      const w = k / RETRACT.steps, qx = p.x + w * d.x, qy = p.y + w * d.y, qz = p.z + w * d.z;
      const along = qx * f.z.x + qy * f.z.y + qz * f.z.z, need = R2 - (qx * qx + qy * qy + qz * qz);
      if (along <= 0 || need <= 0) continue;
      table[k] = Math.max(table[k], Math.min(RETRACT.cap_cm / 100, Math.sqrt(along * along + need) - along));
    }
  }
  return (own[name] = table.some(t => t > 1e-6) ? table : null);
}

/** A figure's eye retraction: its face's skin and geometry, and per eye its carrier, rest offset,
 * back direction and table; or null. */
export function eyeRetraction(root, faces) {
  const mesh = faces?.find(m => m.isSkinnedMesh && m.geometry?.userData?.chiVariedSkin && m.morphTargetDictionary?.eyeBlinkLeft !== undefined
    && /^skin($|__)/.test(m.material?.name ?? ''));
  if (!mesh || !root.userData.chiEyeGlobe) return null;
  const f = headFrame(mesh, root);
  if (!f) return null;
  const s = mesh.skeleton, bindToMesh = new THREE.Matrix3().setFromMatrix4(restMatrix(mesh, root)).invert(), eyes = [];
  for (const [name, side] of [['eye_l', 1], ['eye_r', -1]]) {
    const table = retractTable(mesh, root, name, side, f), bone = root.getObjectByName(name);
    if (!table || !bone?.parent) continue;
    const carrier = eyeCarrier(bone), pi = s.bones.indexOf(carrier.parent);
    if (pi < 0) continue;
    // Back along the face's z, in the carrier's parent's own frame (its bind: mesh to that bone).
    const toBone = new THREE.Matrix3().setFromMatrix4(s.boneInverses[pi].clone().multiply(mesh.bindMatrix));
    const back = f.z.clone().negate().applyMatrix3(bindToMesh).applyMatrix3(toBone);
    eyes.push({ carrier, base: carrier.position.clone(), back, table, slot: mesh.morphTargetDictionary[side > 0 ? 'eyeBlinkLeft' : 'eyeBlinkRight'] });
  }
  return eyes.length ? { mesh, geometry: mesh.geometry, eyes } : null;
}

/** Move each globe back as far as its lid's blink weight now asks (eyeRetraction). A face whose
 * geometry has since been replaced keeps its globes where they rest. */
export function retractEyes(rig) {
  if (!rig) return;
  const { mesh, eyes } = rig, same = mesh.geometry === rig.geometry, inf = mesh.morphTargetInfluences;
  for (let k = 0; k < eyes.length; k++) {
    const e = eyes[k], w = same ? Math.min(1, Math.max(0, inf[e.slot] ?? 0)) * RETRACT.steps : 0;
    const i = Math.min(RETRACT.steps - 1, Math.floor(w)), t = w - i, d = e.table[i] + (e.table[i + 1] - e.table[i]) * t;
    e.carrier.position.copy(e.base).addScaledVector(e.back, d);
  }
}

/** One side's globe moved by `raw` (its mesh's own units), the other side as it was. */
function seatSide(g,{side,raw,R}) {
  const p=g.attributes.position, v=new THREE.Vector3(), positions=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i).applyMatrix4(R);
    positions[3*i]=p.getX(i)+(Math.sign(v.x)===side?raw.x:0);
    positions[3*i+1]=p.getY(i)+(Math.sign(v.x)===side?raw.y:0);
    positions[3*i+2]=p.getZ(i)+(Math.sign(v.x)===side?raw.z:0);
  }
  g.setAttribute('position',new THREE.BufferAttribute(positions,3));
}

// T-4455: moved eye geometries shared between figures whose globes move alike (the same source
// geometry and the same moves), counted by the figures that wear them; the last to let go
// disposes it (releaseSeatedEyes, from the actor's teardown). A street of the same export
// keeps one moved copy, as it did when the first figure's move was written into the source.
const seatCache=new WeakMap(), seatOf=new WeakMap();
function seatedEyes(old,moves) {
  if(old.userData.chiPhotoEyeOwned) {   // the figure's own geometry: moved in place
    for(const m of moves) seatSide(old,m);
    old.computeBoundingBox();old.computeBoundingSphere();
    return old;
  }
  const key=moves.map(({side,raw,R})=>[side,raw.x,raw.y,raw.z,...R.elements].join(',')).join(';');
  let byKey=seatCache.get(old);
  if(!byKey) seatCache.set(old,byKey=new Map());
  let seat=byKey.get(key);
  if(!seat) {
    // Only the positions are its own (Float32, as the moved copy always was); the index, normals,
    // UVs and skin weights are the source's own attributes, shared as a varied body's are
    // (human-variation.js variantGeometry). Its own userData: BufferGeometry.copy would share the
    // source's object, and a flag set on the copy would be set on the source.
    const g=new THREE.BufferGeometry();
    g.name=old.name;g.setIndex(old.index);
    for(const [k,a] of Object.entries(old.attributes)) g.setAttribute(k,a);
    g.morphAttributes=old.morphAttributes;g.morphTargetsRelative=old.morphTargetsRelative;
    for(const grp of old.groups) g.addGroup(grp.start,grp.count,grp.materialIndex);
    g.setDrawRange(old.drawRange.start,old.drawRange.count);
    g.userData={...old.userData,chiEyeSeat:true};
    if(domed.has(old)) domed.add(g); // a translation preserves the cornea normals
    for(const m of moves) seatSide(g,m);
    g.computeBoundingBox();g.computeBoundingSphere();
    seat={geometry:g,source:old,users:0,byKey,key};
    byKey.set(key,seat);seatOf.set(g,seat);
  }
  seat.users++;
  return seat.geometry;
}

/** T-4455: a torn-down figure lets go of its shared moved eyes; the last user disposes them. */
export function releaseSeatedEyes(meshes) {
  for(const mesh of meshes) {
    const seat=seatOf.get(mesh?.geometry);
    if(!seat||--seat.users>0) continue;
    seat.byKey.delete(seat.key);seatOf.delete(seat.geometry);
    // Let go of what it borrowed first: disposing a geometry deletes its attributes' GPU buffers,
    // and the source's (still drawn by others) would lose theirs (as disposePrivateVariations).
    const g=seat.geometry, src=seat.source;
    if(g.index===src.index) g.setIndex(null);
    for(const [name,a] of Object.entries(g.attributes)) if(a===src.attributes[name]) g.deleteAttribute(name);
    g.morphAttributes={};
    g.dispose();
  }
}

/**
 * A cornea over each eye's iris and pupil: their normals are turned to a dome's, centred
 * behind each eye's own disc, so a light makes one small sharp highlight on it rather than
 * a flat plate's. Once per geometry (a clone shares its export's; a varied face has its own).
 */
const domed = new WeakSet();

/**
 * T-4455: what every figure of an export shares and the build once wrote into it from whichever
 * figure came first (its blink targets, shapeBlink; its iris and pupil normals, domeCornea) is
 * written once per parse, from the export itself, before any figure is cloned from it. So no
 * figure's build writes into its source after this, and each figure starts from the same source
 * whatever was built before it (a varied or likeness figure first no longer shapes the shared
 * blink from its own face, nor sees it unshaped while later figures see it shaped). Idempotent.
 */
const readiedSources = new WeakSet();
export function figureSourceReady(root) { return !root || readiedSources.has(root); }
export function readyFigureSource(root) {
  if (figureSourceReady(root)) return false;
  readiedSources.add(root);
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.userData?.chiTeeth === true) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const surface = surfaceFor(m);
      if (!surface || !m?.isMeshStandardMaterial) continue;
      // T-3553: how the skin spreads light (skin-light.js), baked onto the parse here so that
      // building a figure never writes to a geometry other figures share.
      if (surface === 'skin') skinCurvature(mesh.geometry, restMatrix(mesh, root));
      if (surface === 'skin' && mesh.isSkinnedMesh) shapeBlink(mesh, root);
      else if (m.name === 'eyes__sclera' && mesh.isSkinnedMesh) smoothSclera(mesh, root);
      else if (surface === 'eyes' && /__(iris|pupil)$/.test(m.name)) domeCornea(mesh, root);
    }
  });
  return true;
}

export function domeCornea(mesh, root) {
  const g = mesh.geometry, p = g?.attributes?.position, n = g?.attributes?.normal;
  if (!p || !n || domed.has(g)) return false;
  domed.add(g);
  const R = restMatrix(mesh, root), Rn = new THREE.Matrix3().getNormalMatrix(R), back = new THREE.Matrix3().setFromMatrix4(R).transpose();
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const eyes = [-1, 1].map(() => ({ c: new THREE.Vector3(), box: new THREE.Box3(), a: new THREE.Vector3(), k: 0 }));
  const side = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(R);
    const e = eyes[side[i] = v.x >= 0 ? 1 : 0];
    e.box.expandByPoint(v); e.a.add(w.fromBufferAttribute(n, i).applyMatrix3(Rn).normalize()); e.k++;
  }
  // Symmetric bounds give both discs the same optical centre, without the
  // duplicated UV seam biasing the iris and pupil in different directions.
  for (const e of eyes) if (e.k) { e.box.getCenter(e.c); e.a.normalize(); }
  for (let i = 0; i < p.count; i++) {
    const e = eyes[side[i]];
    v.fromBufferAttribute(p, i).applyMatrix4(R).sub(e.c);
    v.addScaledVector(e.a, -v.dot(e.a));
    // A sphere's normal is (x,y,sqrt(radius²-x²-y²)), not (x,y,radius).
    // The latter flattens the rim and misses reflections near the upper cornea.
    v.addScaledVector(e.a, Math.sqrt(Math.max(1e-10, EYES.cornea_radius_m**2 - v.lengthSq()))).normalize();
    v.applyMatrix3(back).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
  return true;
}

/** Where the hair grows from, in the rest pose's metres: the top of the cap, a little behind its middle. */
function crownOf(mesh, rest) {
  const box = new THREE.Box3();
  const p = mesh.geometry?.attributes?.position;
  if (!p) return new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(rest));
  const size = box.getSize(new THREE.Vector3());
  return new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y - size.y * .08, (box.min.z + box.max.z) / 2 - size.z * .12);
}

/**
 * T-3553: a face that wears its own skin sheet rests its lids as its front picture shows them
 * (`lid`, 0..1 of a blink, measured by tools/bake_likeness_skin.py). The owner, 2026-11-13,
 * asked for both Greys "photographic matched"; the fitted faces' eyes stood about 4 mm wider
 * open than their pictures'. So that much of the blink's own shape (shapeBlink, above) goes
 * into the face's rest shape, less what its age already rests them (restingLid), and the
 * face's own blink targets carry only what is left, so a full blink still shuts the eye and
 * no further. Returns the blink targets to add, how much of each, and the morph targets for
 * this face's geometry; null where the body has no blink (a far level) or nothing to rest.
 */
export function restedBlink(mesh, root, lid, age) {
  const g = mesh.geometry, dict = mesh.morphTargetDictionary, targets = g?.morphAttributes?.position;
  if (!(lid > 0) || !dict || !targets?.length || !g.morphTargetsRelative) return null;
  const aged = restingLid(age), rest = Math.min(.9, (lid - aged) / (1 - aged));
  if (!(rest > 0)) return null;
  shapeBlink(mesh, root);
  const ids = ['eyeBlinkLeft', 'eyeBlinkRight'].map(k => dict[k]).filter(i => targets[i]);
  if (!ids.length) return null;
  const less = list => list?.map((t, i) => {
    if (!ids.includes(i) || !t) return t;
    const a = new Float32Array(t.count * t.itemSize);
    for (let j = 0; j < t.count; j++) for (let c = 0; c < t.itemSize; c++) a[j * t.itemSize + c] = t.getComponent(j, c) * (1 - rest);
    const out = Object.assign(new THREE.BufferAttribute(a, t.itemSize), { name: t.name });
    blinked.add(out);   // shaped already: these are the shaped targets, part of the way
    return out;
  });
  return { rest, targets: ids.map(i => targets[i]),
    morphAttributes: { ...g.morphAttributes, position: less(g.morphAttributes.position), ...(g.morphAttributes.normal ? { normal: less(g.morphAttributes.normal) } : {}) } };
}
setLidRest(restedBlink);   // human-variation.js builds each face's rest shape, and asks here for its lids'

/**
 * A face's look (T-3493): how old it reads and how its brows are shaded. Kevin, 2026-11-07,
 * of Frances Glessner beside her 1892 photograph: "frances looks young to me compared to the
 * photo". The age lines start at 28 and are full at 75 (AGE); a person whose hair row grows
 * fine brows gets a soft shade of their brow colour beneath the hairs (BROW). Reconstructed
 * rendering choices, as every value here (liberty L418).
 */
export const AGE = Object.freeze({ from: 28, full: 75, lid_from: 40, lid_full: 75, lid_most: .3 });

/** How far an older face's upper lids rest shut (T-3493): none before 40, under a third by 75. */
export function restingLid(age) {
  if (!Number.isFinite(age)) return 0;
  return AGE.lid_most * Math.min(1, Math.max(0, (age - AGE.lid_from) / (AGE.lid_full - AGE.lid_from)));
}
export const BROW = Object.freeze({ shade: .8, pieces: Object.freeze(['brows_fine']) });
const NO_LOOK = Object.freeze({ age: 0, brow: 0, framed: 0, face: new THREE.Matrix4(), marks: [-4.5, -6.3, 2.5, 1.8], tint: [1, 1, 1], like: null, lib: null, even: [1, 1, 1], paint: 0, paintSeed: 0, key: 'none' });

/** T-3553: what human-variation.js left on the figure to bring its skin to the person's own (skinEven), or none. */
function evenOf(root) {
  const e = root.userData?.chiSkinEven;
  return Array.isArray(e) && e.length === 3 && e.every(x => Number.isFinite(x) && x > 0) && e.some(x => x !== 1) ? e.slice() : null;
}

/** The midline's marks, in the face's frame (cm): the subnasale and the mouth's line. */
function midlineMarks(mesh, root, f) {
  const p = mesh.geometry?.attributes?.position;
  if (!p) return null;
  const R = restMatrix(mesh, root), v = new THREE.Vector3(), mid = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(R).sub(f.o);
    const x = v.dot(f.x) * 100, y = v.dot(f.y) * 100, z = v.dot(f.z) * 100;
    if (Math.abs(x) < .35 && z > 0 && y < 0 && y > -13) mid.push([y, z]);
  }
  // The front profile in 2 mm steps: the foremost point at each height.
  const prof = [];
  for (let y = -.5; y > -13; y -= .2) { const b = mid.filter(q => q[0] <= y && q[0] > y - .2); if (b.length) prof.push([y - .1, Math.max(...b.map(q => q[1]))]); }
  const band = (lo, hi) => prof.filter(q => q[0] > lo && q[0] < hi);
  const most = (b, s) => b.reduce((a, q) => (a && s * a[1] >= s * q[1] ? a : q), null);
  const tip = most(band(-6, -1.5), 1);
  if (!tip) return null;
  const sub = most(band(tip[0] - 2.2, tip[0] - .4), -1), upper = sub && most(band(sub[0] - 1.6, sub[0] - .2), 1);
  const mouth = upper && most(band(upper[0] - 1.4, upper[0] - .15), -1);
  if (!sub || !mouth) return null;
  return [sub[0], mouth[0]];
}

function lookOf(mesh, root, { age = null, person = null, year = null, paint = null, paintSeed = 0 } = {}) {
  const f = headFrame(mesh, root);
  // T-3553: paint on the face (FACE_PAINT), and where on its noise this face's lies.
  const pc = paintCode(paint), ps = pc ? (Math.abs(Number(paintSeed) || 0) % 97) * 1.37 : 0, paintKey = pc ? `|paint:${pc}:${ps.toFixed(2)}` : '';
  // T-3553: a person's own skin sheet, where human-variation.js left one on the figure.
  const like = likenessLayout(root.userData?.chiLikenessSkin);
  const even = like ? null : evenOf(root), evenKey = even ? `|even:${even.map(x => x.toFixed(3))}` : '';
  if (!f) return like ? { ...NO_LOOK, like, key: `none|like:${like.url}` } : even ? { ...NO_LOOK, even, key: `none${evenKey}` } : NO_LOOK;
  // ...or, for a person with none, the face the library gave them (FACE_LIBRARY); it keeps
  // only `lines` of the drawn age lines, an older atlas having painted its own.
  const lib = like ? null : libraryFaceLayout(root.userData?.chiFaceSkin);
  const photo = root.userData?.chiPhotoFace;
  const tone = photo && !photo.historical?.monochrome ? photo.tone_rgb : null;
  if (lib && Array.isArray(tone) && tone.length === 3 && tone.every(v => Number.isFinite(v) && v > 0)) {
    lib.bodyTone = tone.slice();
    lib.key += `|tone:${tone.join(',')}`;
  }
  const a = (Number.isFinite(age) ? Math.min(1, Math.max(0, (age - AGE.from) / (AGE.full - AGE.from))) : 0) * (lib?.lines ?? 1);
  const style = person || year ? hairFor(person, year) : null;
  const fine = !root.userData?.chiPhotoFace && style?.facial?.some(k => BROW.pieces.includes(k));
  const hc = fine ? HAIR_COLOURS[style.brow_colour ?? style.colour] : null;
  // The shade takes the skin toward the brow's colour: a ratio, never darker than half.
  const tint = hc ? [0, 1, 2].map(k => Math.max(.5, Math.min(1, Math.sqrt(hc[k] / .25)))) : [1, 1, 1];
  const S = new THREE.Matrix4().makeScale(100, 100, 100), B = new THREE.Matrix4().makeBasis(f.x, f.y, f.z).transpose();
  const face = S.multiply(B).multiply(new THREE.Matrix4().makeTranslation(-f.o.x, -f.o.y, -f.o.z));
  const mid = midlineMarks(mesh, root, f) ?? NO_LOOK.marks.slice(0, 2);
  const marks = [mid[0], mid[1], 2.5, 1.8];
  // The pictures on a sheet carry the person's own brows: no shade is drawn under them.
  const ageStep = Math.round(a * 20) / 20, brow = hc && !like ? BROW.shade : 0;
  const years = Number.isFinite(age) ? Math.max(0, age) : 35;
  // Photographs already carry pores and pigment. A child's smooth surface must
  // not acquire the same added relief as an older adult, on the face or body.
  const detail = like || root.userData?.chiPhotoFace ? Math.min(.5, .16 + years * .006) : Math.min(1, .22 + years * .012);
  return { age: ageStep, brow, framed: 1, face, marks, tint, like, lib, detail, even: even ?? NO_LOOK.even, paint: pc, paintSeed: ps,
    key: `${ageStep}|${brow}|detail:${detail.toFixed(3)}|${tint.map(t => t.toFixed(2))}|${f.o.toArray().map(t => Math.round(t * 500)).join(',')}${like ? `|like:${like.url}` : ''}${lib ? `|face:${lib.key}` : ''}${evenKey}${paintKey}` };
}

function setLook(uniforms, look) {
  uniforms.chiFace.value.copy(look.face);
  uniforms.chiFaceLook.value.set(look.age, look.brow, look.framed ?? 0, 0);
  uniforms.chiFaceMarks.value.set(...look.marks);
  uniforms.chiBrowTint.value.set(...look.tint);
  uniforms.chiSkinEven?.value.set(...(look.even ?? NO_LOOK.even));
  uniforms.chiSkin.value.set(SKIN.pores * (look.detail ?? 1), SKIN.lines * (look.detail ?? 1), SKIN.mottle * (look.detail ?? 1), SKIN.scatter);
  uniforms.chiPaint?.value.set(look.paint ?? 0, 0, look.paintSeed ?? 0, 0);
}

/**
 * A person's own skin sheet (T-3553). `skin` is their row's `skin` block as
 * tools/human_variation_kit.py writes it and human-variation.js hands it on with its address:
 * { url, size_px, rects: [{ uv, px }], mask: { px, scale }, tint, gain }. Up to three rects.
 * Returns what the shader needs, or null where there is no sheet or it does not parse.
 * `fine_lods`: how many of the nearest levels draw the skin finer under the hair.
 */
export const LIKENESS = Object.freeze({ rects: 3, small_px: 700, under_hat_m: .006, fine_lods: 2 });
/** A phone: it keeps a sheet at half size, and the skin under the hair as the body drew it. */
const smallScreen = () => typeof screen !== 'undefined' && (navigator?.maxTouchPoints ?? 0) > 0 && Math.min(screen.width, screen.height) < LIKENESS.small_px;
const NO_HAT = 1e6;
export function likenessLayout(skin) {
  const [W, H] = skin?.size_px ?? [];
  const rects = skin?.rects;
  if (!skin?.url || !(W > 0) || !(H > 0) || !Array.isArray(rects) || !rects.length || rects.length > LIKENESS.rects) return null;
  const uv = [], map = [];
  for (const r of rects) {
    const [u0, v0, u1, v1] = r.uv ?? [], [x0, y0, x1, y1] = r.px ?? [];
    if (![u0, v0, u1, v1, x0, y0, x1, y1].every(Number.isFinite) || !(u1 > u0) || !(v1 > v0)) return null;
    const sx = (x1 - x0) / (u1 - u0) / W, sy = (y1 - y0) / (v1 - v0) / H;
    uv.push([u0, v0, u1, v1]);
    map.push([sx, sy, x0 / W - u0 * sx, y0 / H - v0 * sy]);
  }
  const m = skin.mask;
  if (!m || !(m.scale > 0) || !Array.isArray(m.px)) return null;
  const tint = Array.isArray(skin.tint) && skin.tint.length === 3 && skin.tint.every(Number.isFinite) ? skin.tint : [1, 1, 1];
  // How far the hair stands out from the skin, where the sheet keeps it (the mask's red).
  const g = skin.grow, grows = g && g.reach_m > 0 && Array.isArray(g.from_m) && g.from_m.length === 3 && g.from_m.every(Number.isFinite)
    && Array.isArray(g.normal_px) && g.normal_px.length === 2 && g.normal_px.every(Number.isFinite);
  // The person's own irises (two squares side by side, the body's left eye first) and the
  // colour of the whites, where the sheet keeps them.
  const e = skin.eyes, eyed = e && e.size > 0 && Array.isArray(e.px) && e.px.length === 2 && e.px.every(Number.isFinite)
    && Array.isArray(e.white_srgb) && e.white_srgb.length === 3 && e.white_srgb.every(Number.isFinite);
  return { url: skin.url, uv, map, mask: [m.px[0] / W, m.px[1] / H, m.scale, 1], tint: [...tint, Number.isFinite(skin.gain) ? skin.gain : 1],
    grow: grows ? [...g.from_m, g.reach_m] : [0, 0, 0, 0], facing: grows ? [g.normal_px[0] / W, g.normal_px[1] / H] : [0, 0],
    // The upright line the hair stands out from (its length down from `grow`), and the cells of the sheet it stands out in.
    axis: grows && g.axis_m > 0 ? g.axis_m : 0, fine: grows ? fineCells(g.fine, skin.size_px) : null,
    eyes: eyed ? { rect: [e.px[0] / W, e.px[1] / H, 2 * e.size / W, e.size / H], white: e.white_srgb.slice() } : null,
    // The teeth behind an open mouth's lips (human-mouth.js): a strip of points and their places on the body's map.
    teeth: teethStrip(skin.teeth),
    // The front picture as a picture (FRONT_VIEW), for a head whose hair stands out.
    front: grows ? frontPicture(skin.front) : null };
}

/**
 * A person's front picture, as their row's `skin.front` gives it (tools/bake_likeness_skin.py
 * front_layer; human-variation.js adds its address): the file's size, the picture's own
 * rectangle on it and the rectangle that says where it is shown (pixels), the picture's across
 * and down from a place in the body's rest frame (`u`, `v`: four numbers each, metres to 0..1),
 * and the line it was taken along (`toward`, a unit vector). Null where there is none or it
 * does not parse.
 */
export function frontPicture(front) {
  const [W, H] = front?.size_px ?? [];
  const four = (a) => Array.isArray(a) && a.length === 4 && a.every(Number.isFinite);
  const t = front?.toward;
  if (!front?.url || !(W > 0) || !(H > 0) || !four(front.u) || !four(front.v) || !four(front.colour_px) || !four(front.shown_px) || !four(front.kind_px)
    || !(Array.isArray(t) && t.length === 3 && t.every(Number.isFinite) && Math.abs(Math.hypot(...t) - 1) < 1e-3)) return null;
  const rect = ([x0, y0, x1, y1]) => (x1 > x0 && y1 > y0 ? [x0 / W, y0 / H, (x1 - x0) / W, (y1 - y0) / H] : null);
  const at = [rect(front.colour_px), rect(front.shown_px), rect(front.kind_px)];
  return at.every(Boolean) ? { url: front.url, u: front.u.slice(), v: front.v.slice(), to: t.slice(), at } : null;
}

// One texture per sheet, for as long as the page lives, shared by every body that reads it
// (each level of detail, each rebuild; for the library's sheet of faces, everybody). Fetched
// on first use; until it arrives the sampler reads nothing and the mask is empty, so the
// body's own map shows in the sheet's tone.
//
// A fetch that fails is asked for again (SHEET_FETCH): a phone on a poor connection drops a
// request now and then, and the library's one sheet is every drawn person's face. The texture
// is kept through a failure, so the materials already holding it show the sheet the moment a
// later try brings it; a material made over (a look is cached by its key) would never have
// asked again. One run of tries at a time for an address; a run that ends without the sheet
// is begun again by the next body that asks for it.
export const SHEET_FETCH = Object.freeze({
  wait_s: Object.freeze([2, 8, 30, 60, 60, 60, 60, 60]),   // before each further try: nine tries over about six minutes
  ready_tries: 3,                                         // a still (likenessSheetsReady) waits for this many, not for the rest
});
const sheets = new Map(), arriving = new Set(), fetching = new Set(), waiting = new Map(), sheetJobs = new Map();
/** Resolves once every skin sheet asked for so far has arrived, or failed its first tries: a still waits on it. */
export function likenessSheetsReady() { return Promise.all([...arriving]).then(() => undefined); }
const photoPages = new PhotoFacePages({
  async load(page) {
    const response = await fetch(page.url);
    if (!response.ok) throw Error('Photo detail page unavailable');
    const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'none' });
    if (bitmap.width > PHOTO_FACE_BUDGET.pageEdge || bitmap.height > PHOTO_FACE_BUDGET.pageEdge
        || Math.ceil(bitmap.width * bitmap.height * 4 * 4 / 3) !== page.bytes) {
      bitmap.close(); throw Error('Photo detail page exceeds its declared budget');
    }
    const texture = new THREE.Texture(bitmap);
    texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 2; texture.needsUpdate = true;
    return texture;
  },
  dispose(texture) { texture.dispose(); texture.image?.close?.(); texture.image = null; },
});
/** Photo detail is separate from permanent historical likenesses and their existing cache. */
export const photoFaceTextureStats = () => photoPages.stats();
export const photoFacePagesReady = async () => {
  // onBeforeRender batches visible heads on a timer; a still must let that
  // request become pending before it waits for the sharp page.
  await new Promise(resolve=>setTimeout(resolve,0));
  await photoPages.ready();
};
function likenessSheet(url) {
  if (typeof document === 'undefined') return null;   // no page (a unit test): the uniforms alone
  let t = sheets.get(url);
  if (!t) {
    t = new THREE.Texture();
    t.flipY = false;                      // the sheet's rows are the body map's: v down
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    sheets.set(url, t);
  }
  if (!t.image && !fetching.has(url)) fetchSheet(url, t);
  return t;
}
function fetchSheet(url, t) {
  fetching.add(url);
  let tries = 0, settle;
  const arrival = new Promise((done) => { settle = done; });
  const job = { timer: null, stopped: false, cancel: null };
  const current = () => !job.stopped && sheetJobs.get(url) === job && sheets.get(url) === t;
  const finish = (ok) => {
    if (job.stopped) return;
    job.stopped = true;
    if (job.timer !== null) clearTimeout(job.timer);
    if (sheetJobs.get(url) === job) { sheetJobs.delete(url); fetching.delete(url); }
    settle(ok);
  };
  job.cancel = () => finish(false);
  sheetJobs.set(url, job);
  const ask = () => {
    if (!current()) return;
    new THREE.ImageLoader().load(url, (img) => {
    if (!current()) {
      if (url.startsWith('blob:') && !sheets.has(url)) THREE.Cache.remove(url);
      return; // a retired upload must not resurrect a disposed texture
    }
    // A phone keeps the sheet at half size (a quarter of the memory): its screen cannot show more.
    // Imported files already selected and baked their Full/Balanced/Light tier.
    // Halving those again would turn a phone's 256px face into a 128px one.
    if (smallScreen() && !url.startsWith('blob:')) {
      const c = document.createElement('canvas');
      c.width = img.width >> 1; c.height = img.height >> 1;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      t.image = c;
    } else t.image = img;
    t.needsUpdate = true;
    for (const part of parts.get(url)?.values() ?? []) part.needsUpdate = true;
    // Everybody who was waiting for their face from this sheet wears it now.
    for (const ref of waiting.get(url) ?? []) { const u = ref.deref(); if (u?.chiFaceLib?.value === t) u.chiFaceLibGain.value.w = 1; }
    waiting.delete(url);
    finish(true);
  }, undefined, () => {
    if (!current()) return;
    const wait = SHEET_FETCH.wait_s[tries++];
    if (tries >= SHEET_FETCH.ready_tries || wait === undefined) settle(false);
    if (wait === undefined) finish(false);     // the next body that asks begins again
    else job.timer = setTimeout(ask, wait * 1000);
  });
  };
  arriving.add(arrival);
  arrival.then(() => arriving.delete(arrival));
  ask();
}

/**
 * One rectangle of a sheet (x, y, width, height as shares of it) as a map of its own: the same
 * picture on the card (one source, so it is uploaded once), read through its own transform.
 */
const parts = new Map();

/** Release a retired imported appearance after its last actor/build lease.
 * Public historical sheets retain their existing lifetime. Uploaded materials
 * are actor-owned, so no shared material variant can keep these URLs alive.
 */
export function releaseLikenessSheets(urls = []) {
  let released = 0;
  for (const url of new Set(urls)) {
    if (typeof url !== 'string' || !url.startsWith('blob:')) continue;
    sheetJobs.get(url)?.cancel();
    THREE.Cache.remove(url);
    waiting.delete(url);
    const own = parts.get(url);
    for (const part of own?.values() ?? []) part.dispose();
    own?.clear(); parts.delete(url);
    const t = sheets.get(url);
    if (t) { t.dispose(); t.image = null; sheets.delete(url); released++; }
    fetching.delete(url);
  }
  return released;
}

/** Diagnostics for import/replacement tests; not a physical-GPU memory reading. */
export function importedLikenessStats() {
  const urls = [...sheets.keys()].filter((u) => u.startsWith('blob:'));
  const sizes = urls.map((u) => {
    const image = sheets.get(u)?.image;
    return [image?.width ?? 0, image?.height ?? 0];
  });
  const mipBytes = ([w, h]) => {
    if (!(w > 0 && h > 0)) return 0;
    let bytes = 0;
    for (;;) { bytes += w * h * 4; if (w === 1 && h === 1) return bytes; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
  };
  return { sheets: urls.length, parts: urls.reduce((n, u) => n + (parts.get(u)?.size ?? 0), 0),
    loading: urls.filter((u) => sheetJobs.has(u)).length, sizes,
    estimated_rgba_mip_bytes: sizes.reduce((n, s) => n + mipBytes(s), 0) };
}

function likenessPart(url, rect) {
  const sheet = likenessSheet(url);
  if (!sheet) return null;
  const own = parts.get(url) ?? new Map();
  parts.set(url, own);
  const key = rect.join(',');
  let t = own.get(key);
  if (!t) {
    t = sheet.clone();
    t.offset.set(rect[0], rect[1]);
    t.repeat.set(rect[2], rect[3]);
    if (sheet.image) t.needsUpdate = true;   // else when the sheet arrives
    own.set(key, t);
  }
  return t;
}

/**
 * T-3553: a person's own eyes. A figure that wears its own skin sheet takes its irises from
 * the sheet too (each drawn from its front picture, tools/bake_likeness_skin.py) and the
 * colour of its whites; the model's flat pupil takes the picture's own, and the cornea
 * mirrors less of the sky, the picture having its own light in it. Clones of one export share
 * their eyes' materials, so the figure takes twins of its own.
 */
function likenessEyes(m, mesh, root, like) {
  const key = `eyes:${like.url}`;
  if (m.userData?.chiLikeEyes === key) return m;
  const privatePhoto = !!root.userData?.chiPrivatePhoto;
  const own = privatePhoto ? null : variants.get(m) ?? new Map();
  if (own) variants.set(m, own);
  let twin = own?.get(key);
  if (!twin) {
    twin = m.clone();
    twin.userData = { ...twin.userData, chiLikeEyes: key, chiPhotoOwned: true };
    patched.set(twin, patchEyes(twin, mesh, root));
    const gain = like.tint[3];
    const white = new THREE.Color().setRGB(...like.eyes.white, THREE.SRGBColorSpace).multiplyScalar(gain);
    if (/__(iris|pupil)$/.test(m.name)) {
      // The iris is a ring and the pupil the disc in it: both read the one picture.
      twin.map = likenessPart(like.url, like.eyes.rect);
      // The sclera is de-shadowed before the scene lights it. Apply the same
      // correction to the iris, rather than leaving a dark photo inside pale whites.
      twin.color.setRGB(...photoIrisGain(white.toArray()).map(v => v*gain), THREE.LinearSRGBColorSpace);
      twin.envMapIntensity = EYES.like_sky;
    } else if (/__sclera$/.test(m.name)) {
      twin.color.setRGB(...photoSclera(white.toArray()), THREE.LinearSRGBColorSpace);
    }
    twin.needsUpdate = true;
    if (own) own.set(key, twin);
  }
  return twin;
}

/**
 * T-3553: the face the library gave a person (FACE_LIBRARY), as human-variation.js left it on
 * the figure (libraryFace): { url, index, cols, size_px, tile_px, gain, lines }. Returns what
 * the shader needs, or null where there is none or it does not parse: where the face's box
 * lies on the sheet and the sheet's share for one unit of the body's map, what the face is
 * multiplied by to meet the body's skin, and how much of the drawn age lines it keeps.
 */
export function libraryFaceLayout(face) {
  const [W, H] = face?.size_px ?? [], t = face?.tile_px, n = face?.index, cols = face?.cols, g = face?.gain;
  const pad = face?.padding_px ?? 0;
  if (!face?.url || !(W > 0) || !(H > 0) || !(t > 0) || !Number.isInteger(n) || n < 0 || !Number.isInteger(cols) || cols < 1
    || !(Array.isArray(g) && g.length === 3 && g.every(x => Number.isFinite(x) && x > 0))) return null;
  if (!Number.isFinite(pad) || pad < 0 || pad * 2 >= t) return null;
  const x = (n % cols) * t, y = Math.floor(n / cols) * t;
  if (x + t > W || y + t > H) return null;
  const [u0, v0, u1, v1] = FACE_LIBRARY.box;
  const mask = face.mask ?? FACE_LIBRARY;
  if (![mask.centre, mask.half].every(v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite))
    || !(mask.round > 0 && mask.feather > 0 && mask.round < Math.min(...mask.half) && mask.feather < Math.min(...mask.half))
    || mask.centre[0] - mask.half[0] < u0 - 1e-9 || mask.centre[0] + mask.half[0] > u1 + 1e-9
    || mask.centre[1] - mask.half[1] < v0 - 1e-9 || mask.centre[1] + mask.half[1] > v1 + 1e-9) return null;
  const maskKey = [...mask.centre, ...mask.half, mask.round, mask.feather].join(',');
  const lines = Number.isFinite(face.lines) ? Math.min(1, Math.max(0, face.lines)) : 1;
  const detail = face.detail ? libraryFaceLayout({ ...face.detail, gain: g, lines, mask }) : null;
  return { url: face.url, at: [(x + pad) / W, (y + pad) / H, (t - 2 * pad) / W / (u1 - u0), (t - 2 * pad) / H / (v1 - v0)], gain: g.slice(), lines, mask,
    ...(detail ? { detail: { ...detail, bytes: face.detail.bytes } } : {}),
    key: `${face.url}#${n}:${g.map(x => x.toFixed(3))}:${lines}:mask${maskKey}${pad ? `:pad${pad}` : ''}` };   // the sheet too: the same place on another sheet is another face
}

function setLibraryFace(uniforms, lib) {
  const gain = uniforms.chiFaceLibGain.value;
  gain.set(...(lib?.gain ?? [1, 1, 1]), 0);
  uniforms.chiFaceLibTone.value.set(...(lib?.bodyTone ?? [0, 0, 0]), lib?.bodyTone ? 1 : 0);
  uniforms.chiFaceLibAt.value.set(...(lib?.at ?? [0, 0, 0, 0]));
  uniforms.chiFaceLib.value = null;
  const mask = lib?.mask ?? FACE_LIBRARY;
  uniforms.chiFaceLibMask.value.set(...mask.centre, ...mask.half);
  uniforms.chiFaceLibEdge.value.set(mask.round, mask.feather);
  if (!lib) return;
  // With no page (a unit test) there is no sheet: the uniforms alone, as if it were here.
  if (typeof document === 'undefined') { gain.w = 1; return; }
  // Until the sheet arrives the body's own face shows, and it is worn the moment it does,
  // on whichever try (fetchSheet); a sheet that never comes leaves the body's own showing.
  const sheet = uniforms.chiFaceLib.value = likenessSheet(lib.url);
  if (sheet?.image) { gain.w = 1; return; }
  if (!sheet) return;
  let who = waiting.get(lib.url);
  if (!who) waiting.set(lib.url, who = new Set());
  if (who.size >= 256) for (const ref of who) if (!ref.deref()) who.delete(ref);   // materials since let go
  who.add(new WeakRef(uniforms));
}

const fades = new WeakMap();   // T-4292: each skin material's picture fade (faceBlend)
function watchPhotoPage(mesh, root, lib) {
  if (!lib?.detail || mesh.userData.chiPhotoPageWatch) return;
  mesh.userData.chiPhotoPageWatch = true;
  const previous = mesh.onBeforeRender, head = root.getObjectByName('head') ?? root;
  const at = new THREE.Vector3(), eye = new THREE.Vector3();
  // The ordinary crowd sheet is permanent and small; only one sharper page can be
  // resident or loading. Rebind before every draw so evicted maps cannot be re-uploaded.
  const crowd = typeof document === 'undefined' ? null : likenessSheet(lib.url);
  mesh.onBeforeRender = function (renderer, scene, camera, ...args) {
    previous?.call(this, renderer, scene, camera, ...args);
    const uniforms = patched.get(this.material);
    if (!uniforms?.chiFaceLib) return;
    const distance = head.getWorldPosition(at).distanceTo(camera.getWorldPosition(eye));
    // T-4292: a person saying something aloud (humans.js marks the figure) keeps their page first.
    photoPages.demand(lib.detail, distance, { speaking: root.userData.chiSpeaking === true });
    const sharp = distance <= PHOTO_FACE_BUDGET.nearM ? photoPages.get(lib.detail.url) : null;
    // T-4292: the change of picture fades (faceBlend); the state is the material's, like its uniforms.
    let fade = fades.get(uniforms);
    if (!fade) fades.set(uniforms, fade = {});
    const f = faceBlend(fade, sharp ?? crowd, sharp ? lib.detail.at : lib.at, renderer.info.render.frame, performance.now());
    uniforms.chiFaceLib.value = f.picture;
    uniforms.chiFaceLibAt.value.set(...f.at);
    uniforms.chiFaceLibGain.value.w = f.picture?.image ? 2 : 0;
    uniforms.chiFaceLibFrom.value = f.from;
    if (f.from) uniforms.chiFaceLibFromAt.value.set(...f.fromAt);
    uniforms.chiFaceLibMix.value = f.mix;
  };
}

function setLikeness(uniforms, like) {
  uniforms.chiLike.value = like ? likenessSheet(like.url) : null;
  for (let k = 0; k < LIKENESS.rects; k++) {
    // An unused rect is empty (its far corner before its near one), so nothing falls inside it.
    uniforms.chiLikeUv.value[k].set(...(like?.uv[k] ?? [2, 2, -1, -1]));
    uniforms.chiLikeMap.value[k].set(...(like?.map[k] ?? [0, 0, 0, 0]));
  }
  uniforms.chiLikeMask.value.set(...(like?.mask ?? [0, 0, 0, 0]));
  uniforms.chiLikeTint.value.set(...(like?.tint ?? [1, 1, 1, 1]));
  uniforms.chiLikeGrow.value.set(...(like?.grow ?? [0, 0, 0, 0]));
  uniforms.chiLikeHat.value.set(NO_HAT, LIKENESS.under_hat_m, ...(like?.facing ?? [0, 0]));
  uniforms.chiLikeAxis.value = like?.axis ?? 0;
  // No teeth: an empty rect (its far corner before its near one), which shades nothing.
  uniforms.chiLikeTeeth.value.set(...(like?.teeth?.rect ?? [2, 2, -1, -1]));
  // No front picture: nothing to read, and the fourth of `to` says so.
  const f = like?.front;
  uniforms.chiLikeFront.value = f ? likenessSheet(f.url) : null;
  uniforms.chiLikeFrontU.value.set(...(f?.u ?? [0, 0, 0, 0]));
  uniforms.chiLikeFrontV.value.set(...(f?.v ?? [0, 0, 0, 0]));
  for (let k = 0; k < 3; k++) uniforms.chiLikeFrontAt.value[k].set(...(f?.at[k] ?? [0, 0, 0, 0]));
  uniforms.chiLikeFrontTo.value.set(...(f ? [...f.to, 1] : [0, 0, 1, 0]));
}

/**
 * T-3553: where a person's hair stands out of their skin, the skin is drawn finer (human-fine.js):
 * at the near levels, never on a phone. The fine geometry is the person's own at that level
 * (one for each of their varied geometries), with the body's vertices first and in order.
 */
function fineSkin(mesh, root, like) {
  const lod = Number(/_lod(\d+)$/.exec(mesh.name)?.[1] ?? NaN);
  if (!like?.fine || !(lod < LIKENESS.fine_lods) || Array.isArray(mesh.material) || smallScreen()) return false;
  const g = fineOf(mesh.geometry, like.url, { metres: restMatrix(mesh, root), layout: like, cells: like.fine });
  if (!g || g === mesh.geometry) return false;
  // Its blink is the shaped one's, a vertex more for each edge split: not to be shaped again.
  for (const t of g.morphAttributes.position ?? []) if (t) blinked.add(t);
  mesh.geometry = g;
  return true;
}

/**
 * T-3553: a person whose mouth is open has teeth behind the lips (human-mouth.js). One with a
 * picture of their teeth has its strip added to the skin's own geometry at every level, carried
 * by the head's bone; everyone else has drawn ones (drawnTeethMesh).
 */
function teethSkin(mesh, root, like, person) {
  if (Array.isArray(mesh.material)) return false;
  if (!like?.teeth) return drawnTeethMesh(mesh, root, person);
  drawnTeethOf(mesh)?.removeFromParent();   // drawn ones an earlier dressing left, before the sheet was the figure's
  const bone = mesh.skeleton?.bones.findIndex(b => b.name === like.teeth.bone) ?? -1;
  const g = teethOf(mesh.geometry, like.url, { metres: restMatrix(mesh, root), strip: like.teeth, bone });
  if (!g || g === mesh.geometry) return false;
  // Its blink is the shaped one's, a row more for each of the strip's points: not to be shaped again.
  for (const t of g.morphAttributes.position ?? []) if (t) blinked.add(t);
  mesh.geometry = g;
  return true;
}

/** The mesh of drawn teeth beside the skin `mesh`, where an earlier dressing left one (on its bones: a copy of a figure has skeletons of its own). */
const drawnTeethOf = mesh => mesh.parent?.children.find(o => o.userData?.chiTeeth === true && o.skeleton?.bones?.[0] === mesh.skeleton?.bones?.[0]) ?? null;

/**
 * T-3553: everyone's teeth. Two short drawn rows behind the person's own lips (human-mouth.js
 * drawnTeeth), as a small mesh of their own beside the skin, in the skin's material and on its
 * skeleton: the upper row is carried by the head, the lower by the jaw. It is made hidden; the
 * mouth's play shows it while the jaw is open to a visitor who stands near (MOUTH.teeth_deg,
 * teeth_m), so nobody with their mouth shut, and nobody further off, costs a draw. The rows are
 * kept once for the person's own geometry at each level and freed with it. A level whose lips'
 * edge is not found has none. It takes the sun's shadows as the skin does, each time it is
 * drawn (the figure's level sets that on the skin by its distance, and does not know of this
 * mesh), or teeth in a shaded face stood in full sun.
 */
function drawnTeethMesh(mesh, root, { age = null, person = null } = {}) {
  const bones = mesh.skeleton?.bones, old = drawnTeethOf(mesh);
  const look = drawnLook({ id: person ?? someone(root), age });
  const g = !mesh.parent || !bones || mesh.geometry?.userData?.chiTeeth ? null : teethOf(mesh.geometry, look.key, () => {
    const metres = restMatrix(mesh, root), strips = drawnTeeth(mesh.geometry, { metres, look });
    return strips && { metres, apart: true, strips: strips.map(s => ({ strip: s.strip, bone: bones.findIndex(b => b.name === s.bone) })) };
  });
  if (!g || g === mesh.geometry) { old?.removeFromParent(); return false; }
  const teeth = old ?? new THREE.SkinnedMesh(g, mesh.material);
  if (teeth.geometry !== g) { teeth.geometry = g; teeth.updateMorphTargets(); }
  teeth.material = mesh.material;
  teeth.onBeforeRender = function () { this.receiveShadow = mesh.receiveShadow; };
  if (!old) {
    teeth.name = 'teeth';
    teeth.userData.chiTeeth = true;
    teeth.position.copy(mesh.position); teeth.quaternion.copy(mesh.quaternion); teeth.scale.copy(mesh.scale);
    teeth.bind(mesh.skeleton, mesh.bindMatrix);
    teeth.frustumCulled = false; teeth.castShadow = false; teeth.receiveShadow = mesh.receiveShadow;
    teeth.visible = false;
    mesh.parent.add(teeth);
  }
  return true;
}

/** Who a figure is, where nobody is named: the key its variation was drawn by (human-variation.js), so two strangers differ. */
const someone = root => (typeof root?.userData?.chiVariationKey === 'string' ? root.userData.chiVariationKey : 'human');

/**
 * The height (the skin's bind pose, metres from the root) of the lowest part of a hat that sits
 * on this head, or NO_HAT. The hat is skinned with its own inverse binds (driver-livery.js), so
 * its vertices are carried into the skin's bind pose through the head bone both share; `mid` is
 * the middle of the head (bind pose), and only what is over the head counts (not a hanging veil).
 */
function hatBand(hat, mesh, root, mid) {
  const hi = hat.skeleton?.bones.findIndex(b => b.name === 'head') ?? -1, bi = mesh.skeleton?.bones.findIndex(b => b.name === 'head') ?? -1;
  const p = hat.geometry?.attributes?.position;
  if (hi < 0 || bi < 0 || !p) return NO_HAT;
  root.updateMatrixWorld(true);
  const s = mesh.skeleton;
  const M = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(s.bones[0].matrixWorld).multiply(s.boneInverses[0])
    .multiply(s.boneInverses[bi].clone().invert()).multiply(hat.skeleton.boneInverses[hi]).multiply(hat.bindMatrix);
  const v = new THREE.Vector3();
  let low = Infinity;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(M);
    const dx = v.x - mid[0], dz = v.z - mid[2];
    if (dx * dx + dz * dz < .11 * .11 && v.y > mid[1]) low = Math.min(low, v.y);
  }
  return Number.isFinite(low) ? low : NO_HAT;
}

/** A figure whose hair stands out from its skin (a sheet with `grow`) keeps it under a hat it wears. */
function watchHat(mesh, root, look) {
  if (!(look.like?.grow?.[3] > 0) || mesh.userData.chiLikeHatWatch) return;
  mesh.userData.chiLikeHatWatch = true;
  const prior = mesh.onBeforeRender;
  let frame = 0, seen;
  mesh.onBeforeRender = function (...args) {
    prior?.apply(this, args);
    if (frame++ % 30) return;
    // Only a hat that is worn: one left off (a bareheaded still) flattens nothing.
    const hat = mesh.parent?.children.find(o => o.isSkinnedMesh && o.visible && /^headwear/.test(o.material?.name ?? '') && !/band/.test(o.material.name)) ?? null;
    if (hat === seen) return;
    seen = hat;
    const u = patched.get(mesh.material);
    if (u?.chiLikeHat) u.chiLikeHat.value.x = hat ? hatBand(hat, mesh, root, look.like.grow) : NO_HAT;
  };
}

const pristine = new WeakMap(), looks = new WeakMap(), variants = new WeakMap();

/** Keep photo iris detail while applying a person's recorded complexion and eyes. */
export function dressPhotoLooks(root, recorded) {
  if (!root?.userData?.chiPhotoFace) return dressLooks(root, recorded);
  const irises = new Map();
  root.traverse(o => {
    if (o.isMesh && o.material?.name === 'eyes__iris') irises.set(o, o.material.map);
  });
  const photo=root.userData.chiPhotoFace;
  const colourPhoto = !photo.historical?.monochrome;
  const owned = dressLooks(root, colourPhoto?{...recorded,
    complexion:photo.customize_colour?recorded?.complexion:null,
    eyes:photo.customize_colour||recorded?.eyes?.grade==='attested'?recorded?.eyes:null}:recorded);
  for (const [mesh, map] of irises) {
    if ((photo.customize_colour || recorded?.eyes?.grade === 'attested' || photo.historical?.monochrome)
      && EYE_COLOUR[recorded?.eyes?.drawn]) mesh.material.userData.chiPhotoRecordedIris = true;
    else if (mesh.material.map !== map) { mesh.material.map = map; mesh.material.needsUpdate = true; }
    delete mesh.userData.chiPhotoEyes;
  }
  return owned;
}

/** Source-matched eyes for the opt-in photographic pilot; no extra texture. */
export function dressPhotoEyes(root, face) {
  if (!face?.eyes) return;
  fitPhotoEyes(root, face);
  const key = `${face.id}:${face.eyes.sclera_linear}:${face.eyes.iris_gain}`;
  root.traverse(o => {
    if (!o.isMesh || !/^eyes__(sclera|iris|pupil)$/.test(o.material?.name ?? '') || o.userData.chiPhotoEyes === key) return;
    const name = o.material.name;
    o.material = o.material.clone();
    o.material.userData.chiPhotoOwned = true;
    if (!name.endsWith('pupil') && !o.material.userData.chiPhotoRecordedIris) o.material.color.setRGB(...(name.endsWith('sclera') ? face.eyes.sclera_linear : o.material.map ? face.eyes.iris_gain : face.eyes.iris_linear), THREE.LinearSRGBColorSpace);
    o.userData.chiPhotoEyes = key;
  });
}

/** Keep each iris on the photographed pupil and at its measured size, within 3 mm.
 * Eyeball depth remains the body's; iris and pupil move together inside the lids.
 */
function fitPhotoEyes(root, face) {
  if (!face.eyes.centres_uv || !face.hair_projection || root.userData.chiPhotoEyeFit === face.id) return;
  let iris=null;const meshes=[];
  root.traverse(o=>{if(o.isSkinnedMesh&&/^eyes__(iris|pupil)$/.test(o.material?.name??'')){meshes.push(o);if(o.material.name==='eyes__iris')iris=o;}});
  if(!iris)return;
  const R=restMatrix(iris,root),p=iris.geometry.attributes.position,v=new THREE.Vector3();
  const groups=[[],[]];
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(R);groups[v.x<0?0:1].push(v.clone());}
  if(groups.some(points=>!points.length))return;
  const u=new THREE.Vector3(...face.hair_projection.u.slice(0,3)),w=new THREE.Vector3(...face.hair_projection.v.slice(0,3));
  const transforms=groups.map((points,k)=>{
    const centre=points.reduce((s,p)=>s.add(p),new THREE.Vector3()).multiplyScalar(1/Math.max(1,points.length));
    const radius=Math.max(...points.map(p=>Math.hypot(p.x-centre.x,p.y-centre.y)),.001);
    const wanted=face.eyes.centres_uv[k],du=wanted[0]-u.dot(centre)-face.hair_projection.u[3],dv=wanted[1]-w.dot(centre)-face.hair_projection.v[3];
    const delta=u.clone().multiplyScalar(du/u.lengthSq()).add(w.clone().multiplyScalar(dv/w.lengthSq()));
    if(delta.length()>.003)delta.setLength(.003);
    return {centre,delta,scale:Math.max(.8,Math.min(1.25,face.eyes.iris_radius_m[k]/radius))};
  });
  for(const mesh of meshes){
    const M=restMatrix(mesh,root),inverse=M.clone().invert(),g=mesh.geometry.clone(),at=g.attributes.position;
    const moved=new Float32Array(at.count*3);
    for(let i=0;i<at.count;i++){
      v.fromBufferAttribute(at,i).applyMatrix4(M);const t=transforms[v.x<0?0:1];
      // Scale only across the iris, leaving the dome's depth and the corneal gap intact.
      v.x=t.centre.x+(v.x-t.centre.x)*t.scale;v.y=t.centre.y+(v.y-t.centre.y)*t.scale;
      v.add(t.delta).applyMatrix4(inverse);v.toArray(moved,i*3);
    }
    // T-4455: its own userData (a clone shares the source's object, and the flag would mark the source).
    g.setAttribute('position',new THREE.Float32BufferAttribute(moved,3));g.userData={...g.userData,chiPhotoEyeOwned:true};mesh.geometry=g;
  }
  root.userData.chiPhotoEyeFit=face.id;
}

/** Patch skin, hair and eyes once per material; return each dressed surface. */
export function dressSkin(root, person = {}) {
  const dressed = {};
  if (!root) return dressed;
  dressPhotoEyes(root, root.userData?.chiPhotoFace);
  const meshes = [];
  root.traverse(node => { if (node.isMesh) meshes.push(node); });
  // T-3553: a figure with its own skin sheet may have its own eyes on it.
  const sheet = likenessLayout(root.userData?.chiLikenessSkin), eyesLike = sheet?.eyes ? sheet : null;
  const privatePhoto = !!root.userData?.chiPrivatePhoto;
  for (const mesh of meshes) {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let slot = 0; slot < materials.length; slot++) {
      let m = materials[slot];
      const surface = surfaceFor(m);
      if (!surface || !m?.isMeshStandardMaterial) continue;
      if (mesh.userData?.chiTeeth === true) continue;   // an earlier dressing's drawn teeth, in the skin's material
      if (surface === 'skin' && mesh.isSkinnedMesh) {
        if (privatePhoto && !m.userData?.chiPrivatePhoto) {
          // Never insert uploaded appearances into the source's page-long
          // material variants. This twin retires with its actor and its lease.
          m = (pristine.get(m) ?? m).clone();
          m.userData = { ...m.userData, chiPrivatePhoto: true, chiPhotoOwned: true };
          if (Array.isArray(mesh.material)) { mesh.material = [...mesh.material]; mesh.material[slot] = m; }
          else mesh.material = m;
        }
        // A face's look is its skin material's uniforms (T-3493). Clones of one export share
        // its material: a wearer whose look differs takes a twin patched with its own.
        const look = lookOf(mesh, root, person);
        if (!patched.has(m)) {
          if (!privatePhoto) pristine.set(m, m.clone());
          patched.set(m, patchSkin(m, restMatrix(mesh, root), look));
          looks.set(m, look.key);
        } else if (looks.get(m) !== look.key) {
          const own = variants.get(m) ?? new Map();
          variants.set(m, own);
          let twin = own.get(look.key);
          if (!twin) {
            twin = (pristine.get(m) ?? m).clone();
            patched.set(twin, patchSkin(twin, restMatrix(mesh, root), look));
            looks.set(twin, look.key);
            own.set(look.key, twin);
          }
          if (!Array.isArray(mesh.material)) mesh.material = twin;
        }
        shapeBlink(mesh, root);
        fineSkin(mesh, root, look.like);
        teethSkin(mesh, root, look.like, person);
        skinCurvature(mesh.geometry, restMatrix(mesh, root));   // T-3553: how the skin spreads light (skin-light.js)
        watchHat(mesh, root, look);
        watchPhotoPage(mesh, root, look.lib);
        dressed[m.name] = surface;
        continue;
      }
      if (surface === 'eyes' && eyesLike && /__(sclera|iris|pupil)$/.test(m.name) && !Array.isArray(mesh.material)) {
        mesh.material = likenessEyes(m, mesh, root, eyesLike);
        if (/__(iris|pupil)$/.test(m.name)) domeCornea(mesh, root);
        dressed[m.name] = surface;
        continue;
      }
      if (!patched.has(m)) {
        const rest = restMatrix(mesh, root);
        if (surface === 'skin') patched.set(m, patchSkin(m, rest));
        else if (surface === 'hair') patched.set(m, patchHair(m, rest, crownOf(mesh, rest)));
        else patched.set(m, patchEyes(m, mesh, root));
      }
      if (surface === 'eyes' && /__(iris|pupil)$/.test(m.name)) domeCornea(mesh, root);
      dressed[m.name] = surface;
    }
  }
  if (!person.deferEyes) { fitEyePivots(root); fitBlinkTargets(root); }
  fitLidShade(root);   // T-4298: a material patched after the fit (a pictured face's twin) takes the lines too
  // T-3553: every figure with a jaw, or a smile to move into, is given its mouth's play
  // (human-mouth.js); human-actions.js finds it here and tells it when the person greets and talks.
  {
    // (A copy of a dressed figure carries a plain record of the mouth, not the mouth: it is made again.)
    const mouth = typeof root.userData.chiMouth?.bind === 'function' ? root.userData.chiMouth : createMouth({ id: person.person ?? someone(root) });
    if (mouth.bind(root)) root.userData.chiMouth = mouth; else delete root.userData.chiMouth;
  }
  root.traverse(node => {
    if (node.isMesh && (Array.isArray(node.material) ? node.material : [node.material]).some(m => patched.get(m)?.chiEnvironmentScale)) watchEnvironment(node);
  });
  return dressed;
}
