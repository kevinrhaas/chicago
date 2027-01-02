// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-menswear.js — every man's own suit: its cut, its cloth, his shirt, tie, waistcoat,
 * trousers and hat (T-3553).
 *
 * The owner, 2026-11-29, of a row of 1904 gentlemen: "everyone looks so the same, you should for
 * the men vary the tie patterns, the shirt color or pattern if you can and the same with the
 * jackets i know there is not a lot of variation and mens clothing would be not so different but
 * you should do what you can to make the mens clothing vary some with maybe even some cut
 * differences". Every gentleman of Prairie Avenue wore the one black frock coat in one of four
 * colours over the same grey trousers, white shirt, black silk tie and black derby.
 *
 * What a man of these years could wear is read from dated garments and photographs
 * (docs/RESEARCH/menswear-3553/README.md, each a data/sources record): a navy three-piece sack
 * suit of 1901; a grey Glen-check suit of 1894 and a brown tweed check of the 1890s; a black
 * frock coat of 1890-95; cream summer suits of the 1870s-90s; waistcoats in buff, cream, tan
 * windowpane, pin stripes and black figured silk; a linen shirt in fine stripes with a white
 * band for a separate collar; silk ties in black and in a blue plaid; and on State Street in
 * 1903 the black derby on nearly every man, sack coats with a frock coat among them. Each man
 * is dealt, by his id, a cut, a cloth and a shade of it, and what goes with it, within those
 * kinds; the colours and choices are reconstructed (liberty L-menswear-3553), no garment of any
 * named man is claimed.
 *
 * What it changes is the dress record the figure is clothed in (human-looks.js dressCloth, its
 * `colours`, `pieces` and `hide`; human-finery.js `finery` patterns; human-hats.js `hat`), and
 * it is laid on in human-wear.js wornDress, which the near figure (humans.js) and the far crowd
 * (crowd.js) both read, so a man wears the same suit at every distance. No texture, no program:
 * a few material clones a figure (the cloth's pattern is fabric.js uniforms), and a made hat
 * where his is not the body's derby.
 *
 * What a record already says is kept: the colour family of his coat (a navy coat stays navy, in
 * its own shade), a cut the record chose, a hat it names, a cloth its words describe. A dress
 * the visitor chose (`wear` or `look`) is worn as chosen.
 */
// human-looks.js dressInSeason, written out (this module is read by human-wear.js, which tests and
// the crowd load without three): a season's partial dress laid over the record by replacing.
const SEASON_KEYS = Object.freeze(['colours', 'hide', 'pieces', 'hat', 'finery', 'worn']);
function dressInSeason(dress, season) {
  const over = dress?.seasons?.[season];
  if (!over || typeof over !== 'object') return dress;
  const out = { ...dress };
  for (const k of SEASON_KEYS) if (over[k] !== undefined) out[k] = over[k];
  return out;
}

export const LIBERTY = 'L-menswear-3553';
/** The lapel facings and covered buttons of a frock coat, split from the silk tie at load
 * (splitLapelSilk) so a tie can be its own colour. */
export const FACING = 'accessory__lapel_silk';
export const SEASONS = Object.freeze(['spring', 'summer', 'fall', 'winter']);

/** The bodies a man's suit is dealt on, by their own material and piece names. */
export const BODIES = Object.freeze({
  glessner_john_j_1904: Object.freeze({ kind: 'suit', coat: 'garment_outer__frock_coat_black', trousers: 'garment_lower__trousers_grey_1904',
    shirt: 'garment_upper__shirt_linen_1904', tie: 'accessory__silk_tie_black', waistcoat: 'waistcoat_high_cut', skirts: 'frock_coat_skirts',
    tieMesh: 'four_in_hand_tie', hatMesh: 'headwear_derby', hatMat: 'headwear__derby_felt', coatRgb: [0.018, 0.018, 0.021] }),
  peck_philip_1835: Object.freeze({ kind: 'tailcoat', coat: 'garment_outer__tailcoat_blue_1835', vest: 'garment_outer__waistcoat_buff_1835',
    neck: 'accessory__silk_stock_black', shirt: 'garment_upper__shirt_linen_1835', trousers: 'garment_lower__trousers_stone_1835',
    coatRgb: [0.016, 0.021, 0.052], vestRgb: [0.5, 0.38, 0.2], neckRgb: [0.012, 0.012, 0.014], trousersRgb: [0.52, 0.49, 0.42] }),
  mahoney_patrick_1835: Object.freeze({ kind: 'labour', shirt: 'garment_upper__shirt_unbleached_1835', neck: 'accessory__neckerchief_red',
    vest: 'garment_outer__waistcoat_green_1835', trousers: 'garment_lower__trousers_brown_1835',
    shirtRgb: [0.6, 0.56, 0.47], vestRgb: [0.03, 0.052, 0.036], neckRgb: [0.36, 0.045, 0.03] }),
  bardwell_otis_1835: Object.freeze({ kind: 'labour', shirt: 'garment_upper__shirt_linen', vest: 'garment_outer__waistcoat_wool',
    trousers: 'garment_lower__highwaist_pantaloons', shirtRgb: [0.62, 0.6, 0.55], vestRgb: [0.12, 0.09, 0.065] }),
  anonymous_working_driver_1904: Object.freeze({ kind: 'labour', shirt: 'garment_upper__shirt_linen', vest: 'garment_outer__waistcoat_wool',
    trousers: 'garment_lower__highwaist_pantaloons', shirtRgb: [0.42, 0.395, 0.34], vestRgb: [0.042, 0.032, 0.024] }),
});

/** The body a dress is worn on: its asset, else the one whose cloth its colours name. */
export function bodyOf(asset, dress) {
  if (asset && BODIES[asset]) return asset;
  if (asset) return null;
  const names = Object.keys(dress?.colours ?? {});
  return Object.keys(BODIES).find((b) => names.includes(BODIES[b].coat ?? BODIES[b].vest)) ?? null;
}

// ---- a man's own draws -------------------------------------------------------------------
function hash(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
/** A stable draw in [0, 1) for a man and a question (each question its own, so adding one never
 * moves another). */
export function draw(key, what) {
  let t = (hash(`${LIBERTY}:${key}:${what}`) + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function pick(key, what, weighted) {
  const total = weighted.reduce((s, [, w]) => s + w, 0);
  let x = draw(key, what) * total;
  for (const [v, w] of weighted) { x -= w; if (x < 0) return v; }
  return weighted[weighted.length - 1][0];
}
const r3 = (a) => a.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000);
const scale = (a, k, add = 0) => r3(a.map((x) => x * k + add));
const lum = (a) => 0.3 * a[0] + 0.59 * a[1] + 0.11 * a[2];
const an = (w) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`;
const rgbOk = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);

// ---- cloth ---------------------------------------------------------------------------------
// Linear colours, as the dressed bodies' materials are. Suitings are dark: a navy serge, black and
// oxford grey, browns, an olive, a mid grey; a few light summer cloths.
const SUITINGS = Object.freeze([
  ['navy', [0.022, 0.03, 0.068], 18], ['blue serge', [0.03, 0.042, 0.09], 8], ['black', [0.014, 0.014, 0.016], 12],
  ['charcoal', [0.04, 0.04, 0.04], 14], ['oxford grey', [0.07, 0.07, 0.072], 10], ['mid grey', [0.13, 0.125, 0.12], 7],
  ['dark brown', [0.06, 0.038, 0.024], 10], ['brown', [0.1, 0.064, 0.038], 6], ['olive', [0.05, 0.05, 0.03], 5],
  ['dark green', [0.03, 0.05, 0.038], 4], ['slate', [0.07, 0.08, 0.095], 4], ['fawn', [0.3, 0.23, 0.15], 2],
]);
/** The family a colour is closest to, by name (a shade of it is dealt). */
function familyOf(rgb) {
  let best = null, d = Infinity;
  for (const [name, c] of SUITINGS) {
    const k = c.reduce((s, x, i) => s + (Math.log(x + 0.01) - Math.log(rgb[i] + 0.01)) ** 2, 0);
    if (k < d) { d = k; best = name; }
  }
  return best;
}
/** A shade of `rgb`: its own colour, a little lighter or darker and warmer or cooler. */
function shade(key, what, rgb) {
  const k = 0.8 + 0.42 * draw(key, `${what}:value`), w = (draw(key, `${what}:warm`) - 0.5) * 0.12;
  return r3([rgb[0] * k * (1 + w), rgb[1] * k, rgb[2] * k * (1 - w)]);
}

/** A coat's cloth: plain, or a figure in it, for its cut and colour (a frock coat is quiet). */
function suitCloth(key, rgb, { frock, working }) {
  const light = lum(rgb) > 0.06, warm = rgb[0] > rgb[2] * 1.15;
  const kind = pick(key, 'cloth', frock
    ? [['plain', 66], ['herringbone', 20], ['pinstripe', 14]]
    : working
      ? [['plain', 50], ['herringbone', 22], ['check', 14], ['windowpane', light || warm ? 14 : 4]]
      : [['plain', 32], ['pinstripe', 18], ['chalk', 8], ['herringbone', 16], ['check', 10], ['windowpane', light || warm ? 16 : 6]]);
  const lift = (k, a) => scale(rgb, k, a);
  switch (kind) {
    case 'pinstripe': return { kind, words: 'with a pin stripe', spec: { pattern: { kind: 'pinstripe', rgb: lift(2.2, 0.06), repeat_m: 0.009 + 0.004 * draw(key, 'pin'), contrast: 0.32 } } };
    case 'chalk': return { kind, words: 'with a chalk stripe', spec: { pattern: { kind: 'pinstripe', rgb: lift(1.5, 0.11), repeat_m: 0.016 + 0.006 * draw(key, 'chalk'), contrast: 0.42 } } };
    case 'herringbone': return { kind, words: 'in a herringbone', spec: { pattern: { kind: 'herringbone', rgb: lift(1.9, 0.012), repeat_m: 0.011 + 0.004 * draw(key, 'hb'), contrast: 0.42 } } };
    case 'check': return { kind, words: 'in a small check', spec: { pattern: { kind: 'check', rgb: lift(2.0, 0.02), repeat_m: 0.005 + 0.002 * draw(key, 'ck'), contrast: 0.3 } } };
    case 'windowpane': return { kind, words: 'in a Glen check', spec: { pattern: { kind: 'windowpane', rgb: lift(1.8, 0.05), repeat_m: 0.05 + 0.03 * draw(key, 'wp'), contrast: 0.45 } } };
    default: return { kind: 'plain', words: '', spec: null };
  }
}

// Shirts: white, cream, a pale blue or pink, or a white ground in a fine stripe, the collar and
// cuffs always white (a separate starched collar; the striped linen shirt of the period has a
// band for one).
const WHITE = Object.freeze([0.8, 0.8, 0.78]);
const SHIRTS = Object.freeze([
  ['white', WHITE, null, 62], ['cream', [0.7, 0.66, 0.55], null, 8], ['pale blue', [0.5, 0.6, 0.72], null, 9], ['pale pink', [0.72, 0.56, 0.55], null, 4],
  ['blue-striped', WHITE, [0.08, 0.14, 0.38], 9], ['red-striped', WHITE, [0.4, 0.05, 0.05], 4], ['black-striped', WHITE, [0.03, 0.03, 0.035], 4],
]);
const COLLAR_TRIMS = Object.freeze([
  { kind: 'ribbon', from: 'top', at_m: 0.05, width_m: 0.1, rgb: WHITE },
  { kind: 'ribbon', from: 'cuff', at_m: 0.035, width_m: 0.075, rgb: WHITE },
]);
function shirtFor(key, servant) {
  if (servant) return { name: 'white', rgb: WHITE, finery: null };
  const [name, rgb, stripe] = pick(key, 'shirt', SHIRTS.map((s) => [s, s[3]]));
  if (name === 'white') return { name, rgb, finery: null };
  const pattern = stripe ? { kind: 'pinstripe', rgb: stripe, repeat_m: 0.005 + 0.003 * draw(key, 'shirtstripe'), contrast: 0.85 } : null;
  return { name, rgb, finery: { ...(pattern ? { pattern } : {}), trims: COLLAR_TRIMS } };
}

// Ties: a four-in-hand of silk, plain or figured: small spots (a foulard), a tartan plaid, a
// small check, a tonal figure woven in.
const TIES = Object.freeze([
  ['black', [0.012, 0.012, 0.014], 26], ['navy', [0.02, 0.03, 0.08], 14], ['maroon', [0.13, 0.02, 0.03], 12], ['bottle green', [0.02, 0.06, 0.035], 7],
  ['royal blue', [0.03, 0.06, 0.22], 6], ['grey', [0.2, 0.2, 0.21], 6], ['brown', [0.08, 0.045, 0.025], 5], ['purple', [0.08, 0.03, 0.12], 5],
  ['wine', [0.2, 0.03, 0.06], 5], ['pearl', [0.42, 0.42, 0.4], 3],
]);
const TIE_FIGURES = Object.freeze([['plain', 40], ['spotted', 24], ['figured', 18], ['plaid', 10], ['checked', 8]]);
function tieFor(key, servant) {
  if (servant) return { name: 'black', rgb: TIES[0][1], figure: 'plain', finery: null };
  const [name, rgb] = pick(key, 'tie', TIES.map((t) => [t, t[2]]));
  const figure = pick(key, 'tiefig', TIE_FIGURES);
  const light = lum(rgb) > 0.15;
  const dot = light ? [0.04, 0.04, 0.05] : pick(key, 'tiedot', [[[0.72, 0.7, 0.64], 3], [[0.55, 0.42, 0.14], 1], [[0.4, 0.5, 0.66], 1]]);
  const spec = {
    plain: null,
    spotted: { pattern: { kind: 'dot', rgb: dot, repeat_m: 0.007 + 0.004 * draw(key, 'tiedotsize'), contrast: 1 } },
    figured: { pattern: { kind: 'damask', rgb: scale(rgb, 1.9, 0.03), repeat_m: 0.018, contrast: 0.7 } },
    plaid: { pattern: { kind: 'plaid', rgb: pick(key, 'plaid', [[[0.03, 0.12, 0.06], 1], [[0.25, 0.04, 0.04], 1], [[0.3, 0.3, 0.3], 1]]), repeat_m: 0.022, contrast: 0.6 } },
    checked: { pattern: { kind: 'check', rgb: light ? [0.05, 0.05, 0.06] : scale(rgb, 3, 0.08), repeat_m: 0.005, contrast: 0.55 } },
  }[figure];
  return { name, rgb, figure, finery: spec };
}

// Waistcoats worn with a coat not their own: dove grey, buff and fawn, a cream or white for
// summer, black silk, a tan windowpane (Met C.I.50.49.3), a fine stripe (Met C.I.41.40.2).
const WAISTCOATS = Object.freeze([
  ['dove grey', [0.24, 0.23, 0.21], null, 6], ['buff', [0.45, 0.35, 0.2], null, 5], ['fawn', [0.3, 0.23, 0.15], null, 4],
  ['black silk', [0.014, 0.014, 0.016], { silk: 0.6 }, 4],
  ['tan windowpane', [0.42, 0.32, 0.18], { pattern: { kind: 'windowpane', rgb: [0.2, 0.19, 0.24], repeat_m: 0.035, contrast: 0.55 } }, 3],
  ['striped tan', [0.4, 0.3, 0.17], { pattern: { kind: 'pinstripe', rgb: [0.2, 0.13, 0.07], repeat_m: 0.006, contrast: 0.6 } }, 3],
  ['cream', [0.62, 0.57, 0.44], null, 3],
]);
const PLAIN = Object.freeze({ silk: 0.02 });   // a finery that names nothing but itself: no figure laid over from the coat

// Hats: the derby, black or brown; a silk hat with a frock coat; a straw boater in summer.
const BLACK_HAT = [0.014, 0.013, 0.013];
const TOP_HAT = Object.freeze({ kind: 'round', rgb: [0.012, 0.012, 0.014], band: [0.008, 0.008, 0.009], crown_m: 0.152, brim_m: 0.048, taper: 1.04, roll: 0.5, droop: 0, stuff: 'plush' });
const BOATER = Object.freeze({ kind: 'straw', rgb: [0.5, 0.42, 0.25], band: [0.02, 0.022, 0.05], crown_m: 0.072, brim_m: 0.062, taper: 1, roll: 0, droop: 0 });

// 1933 (the owner, 2026-12-18: "the people walking around in 1933 are not in 1933 period
// clothing"). A Century of Progress was walked by men in the soft sack suit of the 1930s, nearly
// all hatted: snap-brim felts in grey, brown and tan, straw boaters and Panamas in July, light
// greys, tans and linens beside the navy and brown (docs/RESEARCH/worlds-fairs/1933/VISITORS.md, "What people wore"). No frock
// coat, silk hat or derby is dealt from 1920 on. Shades and shares are reconstructed (liberty
// L-1933-fair-people-dress).
export const MODERN_FROM = 1920;
const SUITINGS_1933 = Object.freeze([
  ['light grey', [0.2, 0.2, 0.195], 16], ['mid grey', [0.13, 0.125, 0.12], 12], ['tan', [0.26, 0.2, 0.13], 12],
  ['linen', [0.52, 0.48, 0.38], 7], ['navy', [0.022, 0.03, 0.068], 14], ['blue serge', [0.03, 0.042, 0.09], 7],
  ['brown', [0.1, 0.064, 0.038], 10], ['charcoal', [0.04, 0.04, 0.04], 7], ['oxford grey', [0.07, 0.07, 0.072], 8],
  ['olive', [0.05, 0.05, 0.03], 3], ['fawn', [0.3, 0.23, 0.15], 4],
]);
const FELTS_1933 = Object.freeze([
  ['grey', [0.11, 0.11, 0.105], 30], ['brown', [0.07, 0.045, 0.028], 24], ['tan', [0.22, 0.16, 0.1], 14],
  ['charcoal', [0.035, 0.035, 0.037], 16], ['navy', [0.025, 0.03, 0.06], 8], ['pearl', [0.34, 0.33, 0.31], 8],
]);
const fedora = (rgb, band) => Object.freeze({ kind: 'round', rgb, band, crown_m: 0.112, brim_m: 0.058, taper: 0.9, roll: 0.15, droop: 0.22, stuff: 'felt' });
const PANAMA = Object.freeze({ kind: 'straw', rgb: [0.6, 0.55, 0.42], band: [0.015, 0.015, 0.017], crown_m: 0.1, brim_m: 0.066, taper: 0.92, roll: 0.1, droop: 0.2 });

// The fair's clothing study (fair-wardrobe-1933.js studyLook, after the Midway photograph LOC
// 2017658565 and VISITORS.md): where a 1933 figure carries it, his cloth, trousers, shirt and hat
// are the study's, not a draw. Its colours are sRGB hex; the dress files keep a linear albedo
// (their white is about 0.7), so they are linearised and scaled to match.
export function studyRgb(hex) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((c) => Math.round(lin(c / 255) * 0.78 * 1000) / 1000);
}
const STUDY_FELTS = Object.freeze([0x3e3b37, 0x87684e, 0xb6a183, 0x635951, 0x93775e, 0x373735]);
const UNIFORM_WORDS = Object.freeze({ police: 'a red police tunic', guide: 'a red wooden-soldier tunic', usher: 'a grey guide\'s uniform',
  operator: 'an operator\'s blue uniform', ticket: 'a ticket taker\'s blue uniform', waiter: 'a waiter\'s white jacket' });
/** A man's hat in the study, by its cap (summer-faces-1933.js capOf): { hat, words } or null (bare-headed). */
function studyHat(study) {
  const v = study.variant ?? 0, cloth = studyRgb(study.cloth), trim = [0.016, 0.015, 0.018];
  switch (study.cap) {
    case 'soft': { const felt = studyRgb(STUDY_FELTS[v % 6]); return { hat: fedora(felt, trim), words: 'a soft felt hat' }; }
    case 'boater': return { hat: BOATER, words: 'a straw boater' };
    case 'flat': return { hat: { kind: 'cap', rgb: studyRgb(STUDY_FELTS[v % 6]), band: studyRgb(STUDY_FELTS[v % 6]), crown_m: 0.045, brim_m: 0.05, pull_m: 0.035, puff: 0.12 }, words: 'a cloth cap' };
    case 'peak': return { hat: { kind: 'cap', rgb: cloth, band: trim, crown_m: 0.06, brim_m: 0.05, pull_m: 0.01, puff: 0.02 }, words: 'a peaked cap' };
    case 'white': return { hat: { kind: 'cap', rgb: [0.72, 0.7, 0.66], band: [0.72, 0.7, 0.66], crown_m: 0.05, brim_m: 0.03, pull_m: 0.02, puff: 0.2 }, words: 'a white cap' };
    case 'pith': return { hat: { kind: 'round', rgb: [0.72, 0.7, 0.62], band: [0.5, 0.45, 0.33], crown_m: 0.12, brim_m: 0.07, taper: 0.86, roll: 0, droop: 0.3 }, words: 'a white helmet' };
    case 'shako': return { hat: { kind: 'round', rgb: trim, band: [0.6, 0.42, 0.12], crown_m: 0.18, brim_m: 0.02, taper: 1.04, roll: 0, droop: 0 }, words: 'a tall black shako' };
    default: return null;
  }
}
const near = (rgb, list) => list.reduce((b, s) => { const d = s[1].reduce((t, x, i) => t + (x - rgb[i]) ** 2, 0); return d < b[0] ? [d, s[0]] : b; }, [Infinity, ''])[1];

// ---- the deal -------------------------------------------------------------------------------
const PATTERN_WORD = /(check|stripe|plaid|spot|figur|calico|print|gingham|tartan|flower|sprig)/i;
const COLOUR_WORD = /(white|black|blue|red|green|grey|gray|brown|buff|drab|tan|yellow|purple|plum|maroon|navy|butternut|nankeen|scarlet|crimson|pink|olive)/i;
/** The clause of `worn` that names a garment (its words up to the next comma). */
function clauseOf(worn, noun) {
  const m = new RegExp(`[^,;]*\\b${noun}`, 'i').exec(worn ?? '');
  return m ? m[0] : '';
}

/**
 * The suit for one season (`season` null: the record's own top level): `dress` (as it stands
 * for that season) with the man's cut, cloth, shirt, tie, waistcoat, trousers and hat dealt over
 * it. Returns { dress, words } (words: the pieces dealt, for his card), or null when nothing is
 * his to deal (not a man's body).
 */
export function dealSuit(dress, { key = '', asset = null, year = null, season = null, chosen = false, study = null } = {}) {
  const id = bodyOf(asset, dress);
  const B = id ? BODIES[id] : null;
  if (!B || !dress) return null;
  const out = { ...dress, colours: { ...(dress.colours ?? {}) }, pieces: { ...(dress.pieces ?? {}) }, finery: { ...(dress.finery ?? {}) }, hide: [...(dress.hide ?? [])] };
  const words = [];
  const hidden = (piece) => out.hide.includes(piece);
  if (B.kind === 'suit') {
    const working = hidden(B.tieMesh);
    // The lapels' facings are silk on a frock coat and the coat's own cloth on a sack coat or a
    // working coat (they were in the tie's mesh, and went with it when the tie was set aside).
    if (chosen) {
      if (working || hidden(B.skirts)) { out.colours[FACING] = out.colours[B.coat] ?? B.coatRgb; out.facing = 'coat'; }
      return { dress: tidy(out), words };
    }
    const servant = /_c1900_/.test(key);
    const yr = Number(year) || 1904;
    // The cut: a record that set the skirts aside (or kept them) in a year other than 1904 chose
    // it; a Prairie Avenue man of 1904 is dealt one, most in the sack coat of the street.
    const modern = yr >= MODERN_FROM;
    // From MODERN_FROM the frock coat's own skirts are cut to the sack coat's length in the cloth
    // (human-hem.js), so every man of the year wears a sack coat and they are not set aside (the
    // sack coat's own copy, cut again from them, would be too short).
    if (modern) out.hide = out.hide.filter((h) => h !== B.skirts);
    else if (yr >= 1890 && !working && !servant && !hidden(B.skirts) && draw(key, 'cut') < 0.58) out.hide.push(B.skirts);
    const frock = !modern && !hidden(B.skirts);
    // The coat's colour: the record's (a family kept, in his own shade); a Prairie record's own
    // four colours open to the run of suitings, as its words are rewritten (suitWords).
    const recorded = rgbOk(out.colours[B.coat]) ? out.colours[B.coat] : B.coatRgb;
    let family = familyOf(recorded), coat;
    const minimal = /^[a-z ]+ coat and trousers$/.test(dress.worn ?? '');
    const uniform = modern && study && UNIFORM_WORDS[study.role];
    if (modern && study && !working) {
      // The study's own cloth (a uniform's colour, or his suit's).
      coat = studyRgb(study.cloth);
      family = near(coat, SUITINGS_1933.map(([n, rgb]) => [n, rgb]));
    } else if (modern && !working) {
      // A record of 1904 lends the body only: the man of 1933 is dealt a suiting of his own year.
      const [name, rgb] = pick(key, 'suiting1933', SUITINGS_1933.map((s) => [s, s[2]]));
      family = name; coat = shade(key, 'coat', rgb);
    } else if (minimal && !servant) {
      const [name, rgb] = pick(key, 'suiting', SUITINGS.filter(([n]) => !frock || !['fawn', 'mid grey', 'brown', 'olive'].includes(n)).map((s) => [s, s[2]]));
      family = name; coat = shade(key, 'coat', rgb);
    } else coat = servant ? [0.014, 0.014, 0.016] : shade(key, 'coat', recorded);
    if (servant && !modern) family = 'black';
    out.colours[B.coat] = coat;
    const cloth = servant && !modern ? { kind: 'plain', words: '', spec: null } : suitCloth(key, coat, { frock, working });
    if (cloth.spec) out.finery[B.coat] = cloth.spec;
    out.colours[FACING] = frock ? [0.012, 0.012, 0.014] : coat;
    if (!frock && cloth.spec) out.finery[FACING] = cloth.spec;
    // T-4309 round 12: and drawn so (fabric.js wearCloths): a sack coat's lapel in its coat's wool,
    // not the frock coat's silk (the round-11 review: "the wool lapels have a pale, mottled wash").
    out.facing = frock ? 'silk' : 'coat';
    if (uniform) words.push(uniform);
    else if (minimal || modern) words.push(`${an(family)} ${frock ? 'frock coat' : modern ? 'suit' : 'sack coat'}${cloth.words ? ` ${cloth.words}` : ''}`);
    else if (cloth.words) words.push(`the coat ${cloth.words}`);
    // The waistcoat: of the coat's cloth, or another.
    const recordedVest = out.pieces[B.waistcoat];
    if (modern && !working) out.pieces[B.waistcoat] = coat;
    else if (!rgbOk(recordedVest)) {
      const own = !servant && !working && draw(key, 'vest') < (frock ? 0.5 : 0.3);
      if (own) {
        const [name, rgb, fin] = pick(key, 'vestkind', WAISTCOATS.filter(([n]) => n !== 'cream' || season === 'summer').map((w) => [w, w[3]]));
        out.pieces[B.waistcoat] = rgb;
        out.finery[B.waistcoat] = fin ?? PLAIN;
        words.push(`${an(name)} waistcoat`);
      } else if (minimal) words.push('a waistcoat to match');
    }
    // Trousers: of the coat's cloth, or grey (a frock coat's striped grey).
    if (modern && study && !working) {
      const tr = studyRgb(study.trousers);
      out.colours[B.trousers] = tr;
      if (study.trousers === study.cloth) { if (cloth.spec) out.finery[B.trousers] = cloth.spec; if (!uniform) words.push('trousers to match'); }
      else if (!uniform) words.push(`${near(tr, SUITINGS_1933.map(([n, rgb]) => [n, rgb]))} trousers`);
    } else if (modern || !rgbOk(dress.colours?.[B.trousers])) {
      const t = modern ? (working ? 'grey' : pick(key, 'trousers1933', [['match', 84], ['grey', 16]])) : servant ? 'match' : pick(key, 'trousers', frock ? [['striped', 50], ['grey', 30], ['match', 20]] : [['match', 74], ['grey', 16], ['check', 10]]);
      if (t === 'match') { out.colours[B.trousers] = coat; if (cloth.spec) out.finery[B.trousers] = cloth.spec; words.push('trousers to match'); }
      else if (t === 'striped') { out.colours[B.trousers] = [0.12, 0.118, 0.11]; out.finery[B.trousers] = { pattern: { kind: 'stripe', rgb: [0.025, 0.025, 0.027], repeat_m: 0.011, contrast: 0.42 } }; words.push('striped grey trousers'); }
      else if (t === 'check') { out.colours[B.trousers] = [0.11, 0.105, 0.095]; out.finery[B.trousers] = { pattern: { kind: 'windowpane', rgb: [0.05, 0.045, 0.04], repeat_m: 0.045, contrast: 0.5 } }; words.push('grey check trousers'); }
      else { out.colours[B.trousers] = shade(key, 'trousersgrey', [0.1, 0.1, 0.098]); words.push('grey trousers'); }
    }
    if (!working) {
      // His shirt (its collar and cuffs white) and his tie.
      const recordedShirt = modern ? null : dress.colours?.[B.shirt];
      if (!rgbOk(recordedShirt)) {
        const shirt = shirtFor(key, servant && !modern);
        out.colours[B.shirt] = shirt.rgb;
        if (shirt.finery) out.finery[B.shirt] = shirt.finery;
        words.push(shirt.name === 'white' ? 'a white shirt and collar' : `a ${shirt.name} shirt with a white collar`);
      }
      if (modern || (!rgbOk(dress.colours?.[B.tie]) && !dress.finery?.[B.tie])) {
        const tie = tieFor(key, servant && !modern);
        out.colours[B.tie] = tie.rgb;
        if (tie.finery) out.finery[B.tie] = tie.finery;
        words.push(`a ${tie.figure === 'plain' ? '' : `${tie.figure} `}${tie.name} silk tie`);
      }
    }
    // His hat: in 1933 a felt, a boater or a Panama, never the body's derby.
    if (modern && !working && study) {
      if (!hidden(B.hatMesh)) out.hide.push(B.hatMesh);
      const h = studyHat(study);
      if (h) { out.hat = h.hat; words.push(h.words); } else { delete out.hat; words.push('no hat'); }
      return { dress: tidy(out), words };
    }
    if (modern && !working) {
      if (!hidden(B.hatMesh)) out.hide.push(B.hatMesh);
      const straw = season === 'summer' ? draw(key, 'straw1933') : 1;
      if (straw < 0.22) { out.hat = BOATER; words.push('a straw boater'); }
      else if (straw < 0.4) { out.hat = PANAMA; words.push('a Panama hat'); }
      else {
        const [name, rgb] = pick(key, 'felt1933', FELTS_1933.map((f) => [f, f[2]]));
        out.hat = fedora(shade(key, 'felt', rgb), lum(rgb) > 0.1 ? [0.02, 0.02, 0.022] : scale(rgb, 0.5));
        words.push(`a ${name} felt hat`);
      }
      return { dress: tidy(out), words };
    }
    // His hat, where the record names none of its own.
    if (!out.hat && !hidden(B.hatMesh) && !working) {
      const boater = season === 'summer' && !frock && !servant && draw(key, 'boater') < 0.3;
      const silk = frock && !servant && draw(key, 'silkhat') < 0.28;
      if (boater) { out.hat = BOATER; out.hide.push(B.hatMesh); words.push('a straw boater'); }
      else if (silk) { out.hat = TOP_HAT; out.hide.push(B.hatMesh); words.push('a silk hat'); }
      else if (!servant && draw(key, 'derby') < 0.16) { out.colours[B.hatMat] = shade(key, 'derbybrown', [0.06, 0.038, 0.022]); words.push('a brown derby'); }
      else { if (!servant) out.colours[B.hatMat] = shade(key, 'derbyblack', BLACK_HAT); words.push('a black derby'); }
    }
    return { dress: tidy(out), words };
  }
  if (chosen) return { dress: tidy(out), words };
  // The plainer men: a tailcoat of the 1830s, or shirt and waistcoat.
  const worn = dress.worn ?? '';
  const figured = (noun) => PATTERN_WORD.test(clauseOf(worn, noun));
  const coloured = (noun) => COLOUR_WORD.test(clauseOf(worn, noun));
  if (B.kind === 'tailcoat') {
    if (rgbOk(out.colours[B.coat]) || B.coatRgb) out.colours[B.coat] = shade(key, 'coat', out.colours[B.coat] ?? B.coatRgb);
    if (!figured('(waistcoat|vest)') && !out.finery[B.vest]) {
      const vest = out.colours[B.vest] ?? B.vestRgb;
      const f = pick(key, 'vestfig', [['plain', 45], ['striped', 18], ['checked', 14], ['figured', 15], ['spotted', 8]]);
      const fig = { striped: { kind: 'pinstripe', rgb: scale(vest, 0.45), repeat_m: 0.007, contrast: 0.7 }, checked: { kind: 'check', rgb: scale(vest, 0.55), repeat_m: 0.008, contrast: 0.45 },
        figured: { kind: 'damask', rgb: scale(vest, 1.35, 0.02), repeat_m: 0.022, contrast: 0.8 }, spotted: { kind: 'dot', rgb: scale(vest, 0.4), repeat_m: 0.008, contrast: 1 } }[f];
      if (fig) { out.finery[B.vest] = { pattern: fig, silk: f === 'figured' ? 0.4 : 0 }; words.push(`a ${f} waistcoat`); }
    }
    if (!rgbOk(dress.colours?.[B.neck])) {
      const [name, rgb] = pick(key, 'stock', [[['black', [0.012, 0.012, 0.014]], 70], [['white', [0.74, 0.73, 0.7]], 10], [['blue', [0.03, 0.05, 0.16]], 8], [['plum', [0.09, 0.03, 0.06]], 6], [['green', [0.02, 0.06, 0.035]], 6]]);
      out.colours[B.neck] = rgb;
      if (name !== 'black') words.push(`a ${name} cravat`);
    }
    if (!figured('trousers') && !out.finery[B.trousers] && draw(key, 'trousersfig') < 0.22) {
      const tr = out.colours[B.trousers] ?? B.trousersRgb;
      out.finery[B.trousers] = { pattern: draw(key, 'trouserskind') < 0.6 ? { kind: 'check', rgb: scale(tr, 0.55), repeat_m: 0.012, contrast: 0.45 } : { kind: 'stripe', rgb: scale(tr, 0.6), repeat_m: 0.01, contrast: 0.4 } };
      words.push('trousers in a check');
    }
    return { dress: tidy(out), words };
  }
  // A man of the fair in his shirtsleeves (the study's figures without a jacket): his shirt, the
  // body's waistcoat in the shirt's colour so it reads as the shirt, his trousers, his hat.
  if (B.kind === 'labour' && study && Number(year) >= MODERN_FROM) {
    const shirt = studyRgb(study.shirt), tr = studyRgb(study.trousers);
    out.colours[B.shirt] = shirt; out.colours[B.vest] = shirt; out.colours[B.trousers] = tr;
    delete out.finery[B.shirt]; delete out.finery[B.vest]; delete out.finery[B.trousers];
    words.push(`shirtsleeves, ${an(near(shirt, [['white', [0.7, 0.68, 0.6]], ['pale blue', [0.45, 0.5, 0.55]], ['cream', [0.6, 0.55, 0.45]], ['khaki', [0.35, 0.3, 0.2]], ['grey', [0.25, 0.25, 0.25]]]))} shirt`);
    words.push(`${near(tr, SUITINGS_1933.map(([n, rgb]) => [n, rgb]))} trousers`);
    const h = studyHat(study);
    if (h) { out.hat = h.hat; words.push(h.words); } else { delete out.hat; words.push('no hat'); }
    return { dress: tidy(out), words };
  }
  // Shirt and waistcoat: a working shirt in a stripe or check where its words name no colour of
  // its own, a waistcoat's cloth in a small figure, a neckerchief in its own colour.
  const shirt = rgbOk(out.colours[B.shirt]) ? out.colours[B.shirt] : B.shirtRgb;
  if (lum(shirt) > 0.3 && !figured('shirt') && !coloured('shirt') && !out.finery[B.shirt]) {
    const f = pick(key, 'workshirt', [['plain', 56], ['hickory-striped', 20], ['checked', 14], ['blue', 10]]);
    if (f === 'hickory-striped') { out.finery[B.shirt] = { pattern: { kind: 'pinstripe', rgb: [0.06, 0.09, 0.2], repeat_m: 0.006, contrast: 0.75 } }; words.push('a hickory-striped shirt'); }
    else if (f === 'checked') { out.finery[B.shirt] = { pattern: { kind: 'check', rgb: pick(key, 'checkrgb', [[[0.06, 0.09, 0.2], 2], [[0.3, 0.05, 0.04], 1], [[0.05, 0.05, 0.05], 1]]), repeat_m: 0.009, contrast: 0.5 } }; words.push('a checked shirt'); }
    else if (f === 'blue') { out.colours[B.shirt] = shade(key, 'chambray', [0.2, 0.26, 0.36]); words.push('a blue chambray shirt'); }
  }
  if (!figured('(waistcoat|vest)') && !out.finery[B.vest] && draw(key, 'vestfig') < 0.3) {
    const vest = out.colours[B.vest] ?? B.vestRgb;
    out.finery[B.vest] = { pattern: draw(key, 'vestkind') < 0.5 ? { kind: 'check', rgb: scale(vest, 1.9, 0.015), repeat_m: 0.006, contrast: 0.4 } : { kind: 'herringbone', rgb: scale(vest, 1.9, 0.015), repeat_m: 0.012, contrast: 0.4 } };
    words.push('a waistcoat of a small figured wool');
  }
  if (B.neck && !rgbOk(dress.colours?.[B.neck]) && !hidden('neckerchief_red')) {
    const [name, rgb] = pick(key, 'kerchief', [[['red', [0.36, 0.045, 0.03]], 4], [['blue', [0.04, 0.07, 0.25]], 3], [['black', [0.015, 0.015, 0.017]], 3], [['yellow', [0.5, 0.36, 0.06]], 1], [['white', [0.66, 0.64, 0.6]], 1]]);
    out.colours[B.neck] = rgb;
    const spots = name !== 'white' && draw(key, 'kerchiefspots') < 0.4;
    if (spots) out.finery[B.neck] = { pattern: { kind: 'dot', rgb: [0.7, 0.68, 0.62], repeat_m: 0.012, contrast: 1 } };
    words.push(`a ${spots ? 'spotted ' : ''}${name} neckerchief`);
  }
  return { dress: tidy(out), words };
}

function tidy(d) {
  for (const k of ['colours', 'pieces', 'finery']) if (!Object.keys(d[k] ?? {}).length) delete d[k];
  if (!d.hide?.length) d.hide = [];
  return d;
}

/**
 * `dress` with the man's suit dealt over it, for its own top level and every season (each
 * season written out whole, as human-looks.js dressInSeason lays a season over the record by
 * replacing). `ctx`: { key, asset, year, chosen }. Returns `dress` itself where it is no man's.
 */
export function tailorDress(dress, ctx = {}) {
  if (!dress || !bodyOf(ctx.asset ?? dress.asset ?? null, dress)) return dress;
  const asset = ctx.asset ?? dress.asset ?? null;
  const base = dealSuit(dress, { ...ctx, asset, season: null });
  if (!base) return dress;
  const out = { ...base.dress, tailored: base.words, seasons: {} };
  for (const s of SEASONS) {
    const d = dealSuit(dressInSeason(dress, s), { ...ctx, asset, season: s });
    if (!d) continue;
    out.seasons[s] = { colours: d.dress.colours ?? {}, hide: d.dress.hide ?? [], pieces: d.dress.pieces ?? {}, finery: d.dress.finery ?? {},
      hat: d.dress.hat ?? null, worn: d.dress.worn ?? dress.worn, tailored: d.words, ...(d.dress.facing ? { facing: d.dress.facing } : {}) };
  }
  return out;
}

/**
 * The card's words for a man's dress in a season: a Prairie record's plain "<colour> coat and
 * trousers" rewritten as the suit he is drawn in; any other record's own words, with what was
 * dealt beside them added.
 */
export function suitWords(dress, { key = '', asset = null, year = null, season = 'summer' } = {}) {
  const own = dress?.seasons?.[season]?.worn ?? dress?.worn ?? '';
  if (!dress || dress.wear !== undefined || dress.look !== undefined || /portrait/.test(dress.worn ?? '')) return own;
  const d = dealSuit(dressInSeason(dress, season), { key, asset: asset ?? dress.asset ?? null, year, season });
  if (!d?.words?.length) return own;
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
  if (/^[a-z ]+ coat and trousers$/.test(dress.worn ?? '')) return list(d.words);
  return own ? `${own}; ${list(d.words)}` : list(d.words);
}

// ---- the lapels' silk, its own piece ----------------------------------------------------------
/**
 * human-frockcoat.js and human-trim.js face a frock coat's lapels and cover its buttons in the silk
 * of the body's own four-in-hand, drawn in the tie's mesh (no mesh, material or draw call of their
 * own), so a tie of any colour but black would have faced every lapel in it. Before they do,
 * markTies notes how many points each tie has of its own (and any added before the lapels, a
 * knot, are its own too); after the levels are worked as cloth,
 * splitLapelSilk gives what was added to it its own mesh: the same points (the attributes are
 * shared, one upload), the triangles not joined to the tie's own, in a clone of the silk named
 * FACING. One more draw a gentleman, every level. Returns the split meshes' names.
 */
export const TIE_PIECE = /(^|_)four_in_hand_tie(_lod\d+)?$/;
export function markTies(root) {
  root?.traverse?.((o) => {
    if (o.isSkinnedMesh && TIE_PIECE.test(o.name ?? '') && o.geometry?.attributes?.position && o.userData.chicagoTieOwn === undefined)
      o.userData.chicagoTieOwn = o.geometry.attributes.position.count;
  });
}
export function splitLapelSilk(root) {
  const ties = [], made = [];
  root?.traverse?.((o) => { if (o.isSkinnedMesh && TIE_PIECE.test(o.name ?? '') && Number.isFinite(o.userData.chicagoTieOwn) && o.geometry?.index && !Array.isArray(o.material)) ties.push(o); });
  for (const tie of ties) {
    // The tie's own: its points at load, and whatever was added to it before the first point laid
    // over the coat (human-trim.js chicagoLaidFrom), as a knot built in the tie's own mesh is.
    const geo = tie.geometry, idx = geo.index.array, n = geo.attributes.position.count;
    const laid = geo.userData?.chicagoLaidFrom, n0 = Math.max(tie.userData.chicagoTieOwn, Number.isFinite(laid) ? Math.min(laid, n) : 0);
    if (!(n > n0) || !plainAttribute(geo.index)) continue;
    // Joined by triangles to a point of the tie's own: the tie (with the points its refining made).
    const parent = new Int32Array(n).map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); parent[b] = a; parent[find(c)] = a; }
    const own = new Uint8Array(n);
    for (let i = 0; i < n0; i++) own[find(i)] = 1;
    // A coat's hip buttons, sewn into this mesh before the knot was (human-frockcoat.js), are the coat's.
    for (const [x, y, z, size] of tie.userData.chicagoCoatButtons ?? []) {
      const P = geo.attributes.position, there = new Map();
      for (let i = 0; i < n; i++) { const r = find(i), d = Math.hypot(P.getX(i) - x, P.getY(i) - y, P.getZ(i) - z); there.set(r, Math.max(there.get(r) ?? 0, d)); }
      for (const [r, d] of there) if (d < size) own[r] = 0;
    }
    const keep = [], silk = [];
    for (let t = 0; t < idx.length; t += 3) (own[find(idx[t])] ? keep : silk).push(idx[t], idx[t + 1], idx[t + 2]);
    if (!silk.length) continue;
    const Idx = idx.constructor, Attr = plainAttribute(geo.index);
    const g = new geo.constructor();
    for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
    g.setIndex(new Attr(new Idx(silk), 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    geo.setIndex(new Attr(new Idx(keep), 1));
    const material = tie.material.clone();
    material.name = FACING;
    const m = new tie.constructor(g, material);
    m.name = tie.name.replace(/four_in_hand_tie/, 'lapel_silk');
    for (const k of ['frustumCulled', 'castShadow', 'receiveShadow', 'renderOrder']) m[k] = tie[k];
    m.userData = { ...tie.userData, chicagoTieOwn: undefined };
    m.bind(tie.skeleton, tie.bindMatrix);
    tie.parent.add(m);
    made.push(m.name);
  }
  return made;
}

// ---- a sack coat's length -------------------------------------------------------------------
/**
 * A sack coat hangs from the shoulders to below the seat, its hem a hand under the hip (the 1901
 * navy suit, Met 2009.300.830; the 1894 Glen check, Met 2009.300.548). The 1904 gentleman's body
 * is a frock coat: a body cut at the waist and knee-length skirts sewn to it, and a dress that set
 * the skirts aside (the sack coats of 1871 and of 1904, a working man's short coat) wore the body
 * alone, a jacket ending at the waist with the waistcoat showing under it. At load each level's
 * skirts are copied and cut level at SACK.length of their own drop below the waist (every
 * triangle the line crosses split on it, so the hem is a clean line, not teeth), as a piece of
 * their own (`sack_skirts`, hidden), and wearCut shows it on a figure whose dress sets the frock
 * skirts aside. Same cloth: it takes the coat's own material, so its colour and figure follow.
 */
export const SACK = Object.freeze({ skirts: /(^|_)frock_coat_skirts(_lod\d+)?$/, length: 0.44 });
/** three's BufferAttribute itself (a typed subclass converts the array it is given). */
function plainAttribute(a) {
  let c = a.constructor;
  while (c && c.name !== 'BufferAttribute' && Object.getPrototypeOf(c)?.name) c = Object.getPrototypeOf(c);
  return c?.name === 'BufferAttribute' ? c : null;
}
function planeCut(geometry, f) {
  const idx = geometry.index.array, n0 = geometry.attributes.position.count;
  const F = new Float64Array(n0);
  for (let i = 0; i < n0; i++) { const v = f(i); F[i] = Math.abs(v) < 1e-7 ? (v < 0 ? -1e-7 : 1e-7) : v; }
  const made = new Map(), extra = [];
  const point = (i, j) => {
    const lo = Math.min(i, j), hi = Math.max(i, j), k = lo * n0 + hi;
    let p = made.get(k);
    if (p === undefined) { p = n0 + extra.length; extra.push([lo, hi, F[lo] / (F[lo] - F[hi])]); made.set(k, p); }
    return p;
  };
  const out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]], s = v.map((i) => F[i] >= 0), ins = s.filter(Boolean).length;
    if (ins === 3) { out.push(...v); continue; }
    if (ins === 0) continue;
    let r = 0; for (let k = 0; k < 3; k++) if ((ins === 1) === s[k]) { r = k; break; }
    const p0 = v[r], p1 = v[(r + 1) % 3], p2 = v[(r + 2) % 3], q1 = point(p0, p1), q2 = point(p0, p2);
    if (ins === 1) out.push(p0, q1, q2); else out.push(q1, p1, p2, q1, p2, q2);
  }
  const n = n0 + extra.length, g = new geometry.constructor(), BA = plainAttribute(geometry.index);
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const size = attr.itemSize, Src = attr.array.constructor;
    const Arr = attr.isInterleavedBufferAttribute ? (attr.data.array.constructor) : Src;
    const grown = new BA(new Arr(n * size), size, attr.normalized);
    for (let i = 0; i < n0; i++) for (let d = 0; d < size; d++) grown.setComponent(i, d, attr.getComponent(i, d));
    if (name === 'skinIndex' || name === 'skinWeight') {
      // The nearer end's bones and weights (the line is a few millimetres from either end).
      for (let e = 0; e < extra.length; e++) { const [i, j, t] = extra[e], s = t < 0.5 ? i : j; for (let d = 0; d < size; d++) grown.setComponent(n0 + e, d, attr.getComponent(s, d)); }
    } else for (let e = 0; e < extra.length; e++) {
      const [i, j, t] = extra[e], v = [];
      for (let d = 0; d < size; d++) v.push(attr.getComponent(i, d) * (1 - t) + attr.getComponent(j, d) * t);
      if (name === 'normal') { const l = Math.hypot(v[0], v[1], v[2]) || 1; for (let d = 0; d < 3; d++) v[d] /= l; }
      for (let d = 0; d < size; d++) grown.setComponent(n0 + e, d, v[d]);
    }
    g.setAttribute(name, grown);
  }
  const Idx = n > 65535 ? Uint32Array : idx.constructor === Uint32Array ? Uint32Array : Uint16Array;
  g.setIndex(new BA(new Idx(out), 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
export function cutSackSkirts(root) {
  coverLegs(root);
  const skirts = [], made = [];
  root?.traverse?.((o) => { if (o.isSkinnedMesh && SACK.skirts.test(o.name ?? '') && o.geometry?.index && !Array.isArray(o.material)) skirts.push(o); });
  for (const sk of skirts) {
    if (!plainAttribute(sk.geometry.index)) continue;
    const pos = sk.geometry.attributes.position;
    let top = -Infinity, bot = Infinity;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y > top) top = y; if (y < bot) bot = y; }
    if (!(top > bot)) continue;
    const hem = top - SACK.length * (top - bot);
    const g = planeCut(sk.geometry, (i) => pos.getY(i) - hem);
    const m = new sk.constructor(g, sk.material);
    m.name = sk.name.replace(/frock_coat_skirts/, 'sack_skirts');
    for (const k of ['frustumCulled', 'castShadow', 'receiveShadow', 'renderOrder']) m[k] = sk[k];
    m.visible = false;
    m.bind(sk.skeleton, sk.bindMatrix);
    sk.parent.add(m);
    made.push(m.name);
  }
  return made;
}
/**
 * The skin of a man's legs under his long trousers is not drawn on the two far levels (T-4740). The
 * suit's trousers there are 394 triangles over a body of 3,210, so in a stride the thigh came
 * through the cloth, and a sack coat (cutSackSkirts) is too short to hide it: seen on a visitor to
 * the 1893 Stock Yards. Triangles held wholly by the hips, thighs and calves go; the ankle inside
 * the trouser's mouth and every vertex stay. Returns the triangles left out.
 */
export const LEG_SKIN = Object.freeze({ body: /_body_0_lod[23]$/, trousers: /_straight_trousers_lod[23]$/, bones: /^(pelvis|thigh|calf)/, ankle_m: 0.1 });
export function coverLegs(root) {
  let body = null, trousers = false;
  root?.traverse?.((o) => { if (o.isSkinnedMesh) { if (LEG_SKIN.body.test(o.name)) body = o; else if (LEG_SKIN.trousers.test(o.name)) trousers = true; } });
  const g = body?.geometry, idx = g?.index;
  if (!trousers || !idx || !plainAttribute(idx)) return 0;
  const { position, skinIndex, skinWeight } = g.attributes, leg = body.skeleton.bones.map((b) => LEG_SKIN.bones.test(b.name));
  let floor = Infinity;
  for (let i = 0; i < position.count; i++) floor = Math.min(floor, position.getY(i));
  const under = (i) => {
    if (position.getY(i) < floor + LEG_SKIN.ankle_m) return false;
    let w = 0;
    for (let k = 0; k < 4; k++) if (leg[skinIndex.getComponent(i, k)]) w += skinWeight.getComponent(i, k);
    return w > 0.5;
  };
  const keep = [];
  for (let t = 0; t < idx.count; t += 3) {
    const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    if (!tri.every(under)) keep.push(...tri);
  }
  const gone = (idx.count - keep.length) / 3;
  if (gone) g.setIndex(new idx.constructor(new idx.array.constructor(keep), 1));
  return gone;
}
/** A figure whose dress sets the frock coat's skirts aside wears the sack coat's (cutSackSkirts). */
export function wearCut(root, dress) {
  const sack = !!dress?.hide?.includes('frock_coat_skirts') && !dress.hide.includes('sack_skirts');
  root?.traverse?.((o) => { if (o.isMesh && /(^|_)sack_skirts(_lod\d+)?$/.test(o.name ?? '')) o.visible = sack; });
}
