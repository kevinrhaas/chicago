// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-wear-1933.js — the women and girls of A Century of Progress, dressed for 1933.
 *
 * The owner, 2026-12-18: "the people walking around in 1933 are not in 1933 period clothing".
 * The fair's visitors walk on the portable bodies of 1904 (fair-people-1933.js), and they wore
 * those bodies' own clothes: a lady's black jacket and gored skirt to the ground under a plumed
 * picture hat, a shirtwaist with a necktie, a maid's black dress. The men's suits are dealt for
 * the year in human-menswear.js (from MODERN_FROM, a sack suit and a felt, boater or Panama).
 * This module deals the women theirs.
 *
 *  - The hem. A day dress of 1933 stops at mid-calf, a girl's frock at the knee. The skirt's
 *    cloth is cut level at the scene's hem (human-hem-1933.js, a cloth pass), so this module only
 *    names it; the stockinged leg below is the body's own.
 *  - The cloth. Summer dresses of the early 1930s in washable prints and plain colours: small
 *    florals and polka dots on navy, black, red and pastel grounds, white and cream, pale blue,
 *    rose, mint and yellow (docs/RESEARCH/worlds-fairs/1933/VISITORS.md, "What people wore"). Each woman is dealt one by her key.
 *    The jacket, where her body has one, is of the dress's cloth (an ensemble) or white.
 *  - The hat. A small brimmed hat tipped over one eye, or a close-fitting crown with almost no
 *    brim, in straw, navy, black, white or a colour; the 1904 picture hat and its plumes are set
 *    aside. A working woman keeps her cap or cloth.
 *
 * Shades, shares and cuts are reconstructed (liberty L-1933-fair-people-dress); no garment of anyone is
 * claimed. Pure: read by human-wear.js wornDress, which the near figure and the far crowd share,
 * so she wears the same dress at every distance.
 */

export const LIBERTY = 'L-1933-fair-people-dress';
/** From this year the fair's women are dealt their own year's dress (with human-menswear.js MODERN_FROM). */
export const MODERN_FROM = 1920;

/** The bodies a 1933 woman's dress is dealt on, by their own material and piece names. */
export const BODIES = Object.freeze({
  glessner_frances_m_1904: Object.freeze({ kind: 'ensemble', dress: 'garment_lower__lady_skirt_black', jacket: 'garment_outer__lady_jacket_black',
    blouse: 'garment_upper__lady_shirtwaist_white', hide: Object.freeze(['headwear_lady_hat', 'lady_hat_plumes']) }),
  nelson_christine_1904_errand: Object.freeze({ kind: 'blouse', dress: 'garment_lower__errand_skirt_navy', blouse: 'garment_upper__errand_shirtwaist_white',
    tie: 'garment_outer__errand_tie_black', belt: 'garment_outer__errand_belt_black', ribbon: 'headwear__errand_boater_ribbon',
    // Her own straw hat is kept (a straw of 1933 has much its line), its ribbon in her dress's colour.
    hide: Object.freeze([]) }),
  child_girl_1904: Object.freeze({ kind: 'frock', dress: 'garment_lower__child_frock_1904', bodice: 'garment_upper__child_frock_1904', stockings: 'garment_lower__child_stockings_1904' }),
  teen_girl_1904: Object.freeze({ kind: 'frock', dress: 'garment_lower__child_frock_1904', bodice: 'garment_upper__child_frock_1904', stockings: 'garment_lower__child_stockings_1904' }),
  // Waitresses and counter girls: the maid's and the cook's dresses, at the year's hem, in their
  // own colours (a uniform), their aprons and caps kept.
  reynolds_mary_1904_maid: Object.freeze({ kind: 'uniform' }),
  ryan_kate_1904_cook: Object.freeze({ kind: 'uniform' }),
});

// Linear RGB, as the dress files store colours.
const WHITE = [0.7, 0.69, 0.65];
const GROUNDS = Object.freeze([
  ['navy', [0.022, 0.03, 0.068], 14], ['black', [0.016, 0.016, 0.018], 6], ['white', WHITE, 9], ['cream', [0.6, 0.55, 0.42], 6],
  ['pale blue', [0.34, 0.45, 0.6], 10], ['powder blue', [0.22, 0.32, 0.5], 6], ['rose', [0.5, 0.22, 0.25], 8], ['red', [0.36, 0.04, 0.045], 6],
  ['mint', [0.3, 0.48, 0.36], 6], ['green', [0.06, 0.16, 0.08], 5], ['yellow', [0.6, 0.48, 0.18], 6], ['lilac', [0.38, 0.3, 0.48], 5],
  ['brown', [0.1, 0.064, 0.038], 5], ['grey', [0.2, 0.2, 0.195], 5], ['peach', [0.62, 0.38, 0.26], 4],
]);
const FIGURES = Object.freeze([['plain', 44], ['dot', 24], ['sprig', 24], ['check', 8]]);
const HAT_COLOURS = Object.freeze([
  ['navy', [0.022, 0.03, 0.068], 6], ['black', [0.016, 0.016, 0.018], 6], ['white', WHITE, 5], ['straw', [0.5, 0.42, 0.25], 6],
  ['red', [0.36, 0.04, 0.045], 3], ['brown', [0.08, 0.05, 0.03], 3], ['pale blue', [0.3, 0.4, 0.55], 2],
]);

function hashKey(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}
function draw(key, what) {
  let h = hashKey(`w1933:${key}:${what}`);
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function pick(key, what, weighted) {
  const total = weighted.reduce((t, w) => t + w[w.length - 1], 0);
  let x = draw(key, what) * total;
  for (const w of weighted) { x -= w[w.length - 1]; if (x < 0) return w; }
  return weighted[weighted.length - 1];
}
const lum = (a) => 0.3 * a[0] + 0.59 * a[1] + 0.11 * a[2];
const r3 = (a) => a.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000);
function shade(key, what, rgb) {
  const k = 0.9 + 0.2 * draw(key, `${what}:light`), warm = (draw(key, `${what}:warm`) - 0.5) * 0.03;
  return r3(rgb.map((v, i) => v * k + (i === 0 ? warm : i === 2 ? -warm : 0)));
}

/** A dress's cloth: { rgb, finery, words }. */
function clothFor(key) {
  const [name, ground] = pick(key, 'ground', GROUNDS);
  const rgb = shade(key, 'ground', ground);
  const [figure] = pick(key, 'figure', FIGURES);
  const light = lum(rgb) > 0.3;
  const ink = light ? pick(key, 'ink', [[[0.03, 0.05, 0.14], 3], [[0.36, 0.04, 0.045], 2], [[0.06, 0.16, 0.08], 1]])[0] : WHITE;
  const pattern = {
    plain: null,
    dot: { kind: 'dot', rgb: ink, repeat_m: 0.014 + 0.018 * draw(key, 'dotsize'), contrast: 1 },
    sprig: { kind: 'sprig', rgb: light ? ink : pick(key, 'flower', [[[0.62, 0.5, 0.2], 2], [[0.55, 0.25, 0.3], 2], [WHITE, 2]])[0], repeat_m: 0.03, contrast: 0.9 },
    check: { kind: 'check', rgb: light ? ink : WHITE, repeat_m: 0.012, contrast: 0.6 },
  }[figure];
  const words = `${figure === 'plain' ? '' : figure === 'dot' ? 'polka-dot ' : figure === 'sprig' ? 'flowered ' : 'gingham '}${name}`;
  return { rgb, finery: pattern ? { pattern } : null, words };
}

// The fair's clothing study (fair-wardrobe-1933.js studyLook): where a figure carries it, her
// dress colour, print and hat are the study's (sRGB hex, linearised to the dress files' albedo).
export function studyRgb(hex) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((c) => Math.round(lin(c / 255) * 0.78 * 1000) / 1000);
}
const nearest = (rgb, list) => list.reduce((b, s) => { const d = s[1].reduce((t, x, i) => t + (x - rgb[i]) ** 2, 0); return d < b[0] ? [d, s[0]] : b; }, [Infinity, ''])[1];
/** Her dress's cloth in the study: its colour, and a small print where the study prints it. */
function studyCloth(key, study) {
  const rgb = studyRgb(study.cloth), name = nearest(rgb, GROUNDS);
  if (!study.print) return { rgb, finery: null, words: name };
  const light = lum(rgb) > 0.3, ink = light ? studyRgb(study.accent) : WHITE;
  const [figure] = pick(key, 'studyfigure', [['dot', 2], ['sprig', 2], ['check', 1]]);
  const pattern = { dot: { kind: 'dot', rgb: ink, repeat_m: 0.018, contrast: 1 }, sprig: { kind: 'sprig', rgb: ink, repeat_m: 0.03, contrast: 0.9 },
    check: { kind: 'check', rgb: ink, repeat_m: 0.012, contrast: 0.6 } }[figure];
  return { rgb, finery: { pattern }, words: `${figure === 'dot' ? 'polka-dot' : figure === 'sprig' ? 'flowered' : 'gingham'} ${name}` };
}
/** Her hat in the study (summer-faces-1933.js capOf): a cloche, a wide straw, or none. */
function studyHat(key, study) {
  const v = study.variant ?? 0, band = studyRgb(study.accent);
  if (study.cap === 'cloche') {
    const rgb = v % 3 ? studyRgb(study.cloth) : band;
    return { hat: { kind: 'toque', rgb, band: v % 3 ? band : [0.6, 0.58, 0.55], crown_m: 0.065, puff: 0.04, perch_m: 0, finish: 0.6 }, words: `a ${nearest(rgb, HAT_COLOURS)} cloche` };
  }
  if (study.cap === 'straw') {
    const rgb = v % 3 === 1 ? [0.66, 0.58, 0.39] : [0.56, 0.4, 0.19];
    return { hat: { kind: 'picture', rgb, band, crown_m: 0.055, brim_m: 0.085, perch_m: 0.006, cock: (draw(key, 'cock') - 0.5) * 0.5, tilt: 0.05, finish: 0.7 }, words: 'a wide straw hat' };
  }
  return null;
}

/** A small hat of 1933, as human-hats.js reads a lady's: { hat, words }. */
function hatFor(key) {
  const [name, rgb] = pick(key, 'hatcolour', HAT_COLOURS);
  const close = draw(key, 'hatkind') < 0.35;
  const band = lum(rgb) > 0.3 ? [0.03, 0.04, 0.1] : [0.6, 0.58, 0.55];
  const trim = draw(key, 'hattrim') < 0.5 ? { bow: { rgb: band, side: draw(key, 'bowside') < 0.5 ? -1 : 1, size_m: 0.035 } } : null;
  const hat = close
    // A close crown with almost no brim, down over the brow.
    ? { kind: 'toque', rgb: shade(key, 'hat', rgb), band, crown_m: 0.06, puff: 0.05, perch_m: 0, finish: 0.6, ...(trim ? { trim } : {}) }
    // A small brim tipped over one eye.
    : { kind: 'picture', rgb: shade(key, 'hat', rgb), band, crown_m: 0.05, brim_m: 0.05, perch_m: 0.008, cock: (draw(key, 'cock') - 0.5) * 0.6, tilt: 0.03, finish: name === 'straw' ? 0.7 : 0.8, ...(trim ? { trim } : {}) };
  return { hat, words: `a small ${name} hat` };
}

/** The body a dress is dealt on: its own asset id, or the body its record names. */
export function bodyOf(asset, dress) {
  const id = asset ?? dress?.asset ?? null;
  return id && BODIES[id] ? id : null;
}

/**
 * A woman's or girl's dress for 1933 over the record her body lent (`dress`, or null): her own
 * dress, cloth, hat and words. Returns `dress` unchanged for any other body or an earlier year.
 * The cloth pass cuts every long skirt in a 1933 scene to the year's hem, so a body's skirt is
 * never shown at its 1904 length there.
 */
export function dress1933(dress, { key = '', asset = null, year = null, study = null } = {}) {
  const id = bodyOf(asset, dress);
  if (!id || !(Number(year) >= MODERN_FROM)) return dress;
  const B = BODIES[id];
  const out = { ...(dress ?? {}), colours: { ...(dress?.colours ?? {}) }, finery: { ...(dress?.finery ?? {}) }, hide: [...(dress?.hide ?? [])] };
  delete out.seasons; delete out.look; delete out.wear;
  const words = [];
  if (B.kind === 'uniform') {
    out.worn = 'A working dress to the calf, an apron and a cap.';
    return { ...out, tailored: ['a working dress to the calf'] };
  }
  const cloth = study ? studyCloth(key, study) : clothFor(key);
  out.colours[B.dress] = cloth.rgb;
  if (cloth.finery) out.finery[B.dress] = cloth.finery; else delete out.finery[B.dress];
  if (B.kind === 'frock') {
    out.colours[B.bodice] = cloth.rgb;
    if (cloth.finery) out.finery[B.bodice] = cloth.finery; else delete out.finery[B.bodice];
    out.colours[B.stockings] = draw(key, 'socks') < 0.6 ? WHITE : [0.5, 0.4, 0.3];
    const fw = [`a ${cloth.words} frock to the knee`];
    const h = study ? studyHat(key, study) : null;
    if (h) { out.hat = h.hat; fw.push(h.words); } else delete out.hat;
    out.worn = `A ${cloth.words} frock to the knee${h ? `, ${h.words}` : ''}.`;
    return { ...out, tailored: fw };
  }
  words.push(`a ${cloth.words} dress to the calf`);
  if (B.kind === 'ensemble') {
    const white = draw(key, 'jacket') < 0.3;
    out.colours[B.jacket] = white ? WHITE : cloth.rgb;
    if (cloth.finery && !white) out.finery[B.jacket] = cloth.finery; else delete out.finery[B.jacket];
    out.colours[B.blouse] = WHITE;
    if (white) words.push('a short white jacket');
  } else {
    // A blouse, white or of a pale colour, and her bow in the dress's colour.
    out.colours[B.blouse] = draw(key, 'blouse') < 0.65 ? WHITE : shade(key, 'blouse', [0.6, 0.55, 0.45]);
    out.colours[B.tie] = cloth.rgb;
    out.colours[B.belt] = lum(cloth.rgb) > 0.3 ? [0.04, 0.03, 0.02] : cloth.rgb;
  }
  if (B.ribbon) { out.colours[B.ribbon] = lum(cloth.rgb) > 0.3 ? [0.03, 0.04, 0.1] : cloth.rgb; words.push('a straw hat'); }
  else {
    for (const piece of B.hide) if (!out.hide.includes(piece)) out.hide.push(piece);
    const h = study ? studyHat(key, study) : hatFor(key);
    if (h) { out.hat = h.hat; words.push(h.words); } else { delete out.hat; words.push('no hat'); }
  }
  delete out.headcloth;
  out.worn = `${words[0][0].toUpperCase()}${words[0].slice(1)}${words.length > 1 ? `, ${words.slice(1).join(', ')}` : ''}.`;
  return { ...out, tailored: words };
}
