// How a face answers a moving eye beyond its colour: clear glass, polished metal, painted iron, a
// silvered plate, a glaze, a show case's plate. Handover proposal A4 (2026-12-24), 1871 only.
//
// A finish is a byte a vertex (`ipFinish`), carried by the faces that have one and by nothing else:
// a geometry without the attribute reads 0 and is shaded exactly as before. The furniture's models
// take theirs from the material a role wants (models.json `materials_wanted`: bottle glass, brass,
// porcelain...) or the library class it is drawn in (cast iron); a decor painter's faces from the
// class and tint they are painted with (the brass that is drawn as tinted plaster). lit.mjs reads
// the byte and changes the response only: no draw, no pass and no texture is added.
//
// What each finish does is ours (reconstructed): no record read here measures a goblet's or a
// brass rail's reflectance in 1871. The numbers are ordinary ones for the materials.

/** The finishes, by the byte the shader reads. */
export const FINISH = Object.freeze({ plain: 0, glass: 1, metal: 2, painted_iron: 3, mirror: 4, glazed: 5, pane: 6 });

/**
 * Each finish's response (lit.mjs writes these into its shader):
 *   roughness      the microfacet roughness (a pane's: the most its texture may give)
 *   metalness      1 reflects with the face's own colour and has no diffuse light
 *   flat           the class's texture (a stand-in's weave, the casting under paint) is taken off the
 *                  face: its colour is its tint over the layer's mean, its relief none
 *   through        the share of what lies behind that is seen through it (glass)
 *   reflects       how far past the room's mean light a reflection may go (IP_REFL_MAX is 1.5)
 *   glint          the gain of the highlight from the way most of the room's light comes: a
 *                  dielectric reflects a twenty-fifth of what a metal does, and its sources are
 *                  small and bright, which the soft lobe spreads, so glass and glaze take more
 */
export const RESPONSE = Object.freeze({
  glass: { roughness: 0.07, metalness: 0, flat: true, through: 0.9, reflects: 12, glint: 15 },
  metal: { roughness: 0.2, metalness: 1, flat: true, through: 0, reflects: 12, glint: 2 },
  // (flat: paint hides the casting; a tinted iron face under the bank's marble patterns also read pale and blue with its texture on)
  painted_iron: { roughness: 0.42, metalness: 0, flat: true, through: 0, reflects: 4, glint: 3 },
  mirror: { roughness: 0.03, metalness: 1, flat: true, through: 0, reflects: 2.5, glint: 0 },
  glazed: { roughness: 0.22, metalness: 0, flat: true, through: 0, reflects: 8, glint: 4 },
  // a show case's plate, drawn in the glass class (already a film over what is behind it): the window may show in it
  pane: { roughness: 0.05, metalness: 0, flat: false, through: 0, reflects: 12, glint: 8 },
});
/** A silvered plate's reflectance (linear): old mercury or silver backing behind greenish plate. */
export const MIRROR_RGB = Object.freeze([0.8, 0.83, 0.81]);
/**
 * A looking glass must never read as an opening (a window, a doorway into another room). The
 * room's probe holds a window as a patch of sky, so a clean plate facing one showed a rectangle of
 * sky on the wall (the first pictures, 2026-12-24). The plate is therefore held to `reflects` 2.5
 * times the room's mean light, and `haze` of what it shows is the room's own even light at half
 * (an old plate's bloom): a pale glass that brightens and cools toward the windows as the eye
 * moves, never a view.
 */
export const MIRROR_HAZE = Object.freeze({ share: 0.3, level: 0.5 });

/** The finish of each material the model kit wants (models.json `materials_wanted`). */
export const FINISH_OF_WANTED = Object.freeze({
  bottle_glass: 'glass', mirror_glass: 'mirror', brass: 'metal', copper: 'metal', tinplate: 'metal',
  porcelain: 'glazed', earthenware: 'glazed', marble: 'glazed',
});
/** The finish of a library class the furniture is drawn in. */
export const FINISH_OF_CLASS = Object.freeze({ cast_iron: 'painted_iron', glass: 'pane' });
/** The finish of a library class a decor painter paints in (a painter's glass is left as the windows' is). */
export const FINISH_OF_PAINT_CLASS = Object.freeze({ cast_iron: 'painted_iron' });
/**
 * The finish of a decor painter's tint on a class that is not the metal's own, where the batches
 * have none: the brass of commerce-decor.mjs and works-decor.mjs on the plaster, and the bank
 * counter's bronzed and black iron on the fine wood (commerce-decor.mjs IRON_CLS), and the
 * crystal of a hotel table's goblets.
 */
export const FINISH_OF_PAINT = Object.freeze({
  'lime_plaster|214,174,96': 'metal',
  // T-4529: the goblets at a hotel table's places (hotel-public-decor.mjs GOBLET_TINT)
  'lime_plaster|206,218,222': 'glass',
  'grained_wood|66,46,28': 'painted_iron', 'grained_wood|50,38,28': 'painted_iron',
});

/** A model role's finish byte: by the material it wants, else by the class it is drawn in. */
export function finishOfRole(mat) {
  if (!mat) return 0;
  return FINISH[mat.wants ? FINISH_OF_WANTED[mat.wants] : FINISH_OF_CLASS[mat.cls]] ?? 0;
}
/** A painted face's finish byte: by its class, else by its class and tint. */
export function finishOfPaint(cls, tint) {
  return FINISH[FINISH_OF_PAINT_CLASS[cls] ?? (tint ? FINISH_OF_PAINT[`${cls}|${tint[0]},${tint[1]},${tint[2]}`] : null)] ?? 0;
}
