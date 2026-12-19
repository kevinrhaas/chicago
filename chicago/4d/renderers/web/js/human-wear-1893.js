// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-wear-1893.js — the women and girls of the World's Columbian Exposition, dressed for 1893
 * (T-4415).
 *
 * The owner, 2026-12-18 (T-4415): fair people "dressed for 1893 (not 1904 bodies)". The fair's
 * visitors walk on the portable bodies of 1904 (fair-people-1893.js, fair-throng-1893.js), and
 * they wore those bodies' own clothes: every lady in the same black jacket and gored skirt under
 * the plumed picture hat of 1904, every girl in the errand girl's navy skirt. The men are dealt
 * suits of the 1890s already (human-menswear.js: from 1890 most wear the sack coat). This module
 * deals the women theirs, by each one's own key, so no two in a crowd are one woman repeated.
 *
 *  - The cloth. The Midway and Court views in Official Views (docs/RESEARCH/worlds-fairs/1893/
 *    FAIR-PEOPLE.md) show "dark long skirts with lighter tops, jackets": a skirt of black, navy,
 *    brown, bottle green, grey or plum, and summer's light cloth; a walking suit's jacket of the
 *    skirt's cloth, or a light one over it.
 *  - The hat. Small hats set high on the head: the straw sailor most of all, a close toque with a
 *    bow, or a small brimmed hat; the 1904 picture hat's ostrich plumes are put away (human-hem.js
 *    sets the plumes aside in an 1893 scene, so the crowd's middle bodies lose them too).
 *  - Skirts stay to the ground, as the bodies have them.
 *
 * Shades, shares and hats are reconstructed (liberty L-1893-fair-dress). Pure: read by
 * human-wear.js wornDress, which the near figure and the far crowd share.
 */

export const LIBERTY = 'L-1893-fair-dress';
export const YEAR = 1893;

/** The bodies a woman's or girl's dress of 1893 is dealt on, by their material and piece names. */
export const BODIES = Object.freeze({
  glessner_frances_m_1904: Object.freeze({ kind: 'ensemble', skirt: 'garment_lower__lady_skirt_black', jacket: 'garment_outer__lady_jacket_black',
    blouse: 'garment_upper__lady_shirtwaist_white', hide: Object.freeze(['headwear_lady_hat', 'lady_hat_plumes']) }),
  nelson_christine_1904_errand: Object.freeze({ kind: 'blouse', skirt: 'garment_lower__errand_skirt_navy', blouse: 'garment_upper__errand_shirtwaist_white',
    tie: 'garment_outer__errand_tie_black', belt: 'garment_outer__errand_belt_black', ribbon: 'headwear__errand_boater_ribbon' }),
  child_girl_1904: Object.freeze({ kind: 'frock', skirt: 'garment_lower__child_frock_1904', bodice: 'garment_upper__child_frock_1904' }),
});

// Linear RGB, as the dress files store colours.
const WHITE = [0.68, 0.67, 0.62];
const SKIRTS = Object.freeze([
  ['black', [0.016, 0.016, 0.018], 12], ['navy', [0.02, 0.026, 0.06], 12], ['brown', [0.05, 0.032, 0.02], 8],
  ['bottle green', [0.02, 0.04, 0.03], 5], ['grey', [0.09, 0.09, 0.088], 7], ['plum', [0.05, 0.022, 0.034], 4],
  ['dove grey', [0.2, 0.19, 0.18], 4], ['fawn', [0.3, 0.24, 0.16], 4], ['tan', [0.34, 0.26, 0.15], 3],
]);
const TOPS = Object.freeze([
  ['white', WHITE, 14], ['cream', [0.6, 0.54, 0.42], 6], ['pale blue', [0.36, 0.44, 0.56], 5], ['pink', [0.58, 0.38, 0.38], 3],
  ['lilac', [0.42, 0.36, 0.5], 2], ['buff', [0.5, 0.42, 0.28], 3],
]);
const STRAW = [0.56, 0.47, 0.28];
const RIBBONS = Object.freeze([[0.02, 0.026, 0.06], [0.016, 0.016, 0.018], [0.3, 0.04, 0.05], [0.04, 0.08, 0.05], [0.6, 0.58, 0.55]]);

function hashKey(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}
function draw(key, what) {
  let h = hashKey(`w1893:${key}:${what}`);
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function pick(key, what, weighted) {
  const total = weighted.reduce((t, w) => t + w[w.length - 1], 0);
  let x = draw(key, what) * total;
  for (const w of weighted) { x -= w[w.length - 1]; if (x < 0) return w; }
  return weighted[weighted.length - 1];
}
const r3 = (a) => a.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000);
function shade(key, what, rgb) {
  const k = 0.9 + 0.2 * draw(key, `${what}:light`), warm = (draw(key, `${what}:warm`) - 0.5) * 0.03;
  return r3(rgb.map((v, i) => v * k + (i === 0 ? warm : i === 2 ? -warm : 0)));
}

/** Her hat: the straw sailor, a toque with a bow, or a small brimmed hat. { hat, words }. */
export function hatFor(key) {
  const x = draw(key, 'hat'), ribbon = RIBBONS[Math.floor(draw(key, 'ribbon') * RIBBONS.length)];
  if (x < 0.5) return { hat: { kind: 'sailor', rgb: shade(key, 'straw', STRAW), band: ribbon, crown_m: 0.06, brim_m: 0.06, perch_m: 0.012, finish: 0.7 }, words: 'a straw sailor' };
  const [name, rgb] = pick(key, 'hatcolour', [['black', [0.016, 0.016, 0.018], 4], ['navy', [0.02, 0.026, 0.06], 3], ['brown', [0.05, 0.032, 0.02], 2], ['straw', STRAW, 2]]);
  const trim = { bow: { rgb: ribbon, side: draw(key, 'bowside') < 0.5 ? -1 : 1, size_m: 0.04 } };
  if (x < 0.82) return { hat: { kind: 'toque', rgb: shade(key, 'hat', rgb), band: ribbon, crown_m: 0.05, puff: 0.12, perch_m: 0.01, finish: 0.6, trim }, words: `a small ${name} toque` };
  return { hat: { kind: 'picture', rgb: shade(key, 'hat', rgb), band: ribbon, crown_m: 0.05, brim_m: 0.06, perch_m: 0.012, tilt: 0.02, finish: 0.75, trim }, words: `a small ${name} hat` };
}

/** The body a dress is dealt on: its own asset id, or the body its record names. */
export function bodyOf(asset, dress) {
  const id = asset ?? dress?.asset ?? null;
  return id && BODIES[id] ? id : null;
}

/**
 * A woman's or girl's dress for an 1893 scene over the record her body lent (`dress`, or null).
 * Returns `dress` unchanged for any other body, any other year, or a dress chosen by name.
 */
export function dress1893(dress, { key = '', asset = null, year = null } = {}) {
  const id = bodyOf(asset, dress);
  if (!id || Number(year) !== YEAR) return dress;
  const B = BODIES[id];
  const out = { ...(dress ?? {}), colours: { ...(dress?.colours ?? {}) }, finery: { ...(dress?.finery ?? {}) }, hide: [...(dress?.hide ?? [])] };
  delete out.seasons;
  const [skirtName, skirtBase] = pick(key, 'skirt', SKIRTS);
  const skirt = shade(key, 'skirt', skirtBase);
  const [topName, topBase] = pick(key, 'top', TOPS);
  const top = shade(key, 'top', topBase);
  const words = [];
  out.colours[B.skirt] = skirt;
  delete out.finery[B.skirt];
  if (B.kind === 'frock') {
    // A girl's frock of one light cloth, or a dark skirt under a light body.
    const light = draw(key, 'frock') < 0.6;
    out.colours[B.skirt] = light ? top : skirt;
    out.colours[B.bodice] = top;
    out.worn = light ? `A ${topName} frock.` : `A ${skirtName} skirt and a ${topName} bodice.`;
    return { ...out, tailored: [light ? `a ${topName} frock` : `a ${skirtName} skirt and ${topName} bodice`] };
  }
  words.push(`a ${skirtName} skirt`);
  if (B.kind === 'ensemble') {
    const x = draw(key, 'jacket');
    if (x < 0.5) { out.colours[B.jacket] = shade(key, 'jacket', skirtBase); words.push('its jacket'); }
    else if (x < 0.8) { out.colours[B.jacket] = top; words.push(`a ${topName} jacket`); }
    else { const [n, c] = pick(key, 'jacketcolour', SKIRTS); out.colours[B.jacket] = shade(key, 'jacket', c); words.push(`a ${n} jacket`); }
    delete out.finery[B.jacket];
    out.colours[B.blouse] = WHITE;
  } else {
    // A shirtwaist, white or light, a little striped now and then; her tie and belt dark.
    out.colours[B.blouse] = top;
    if (draw(key, 'stripe') < 0.25) out.finery[B.blouse] = { pattern: { kind: 'stripe', rgb: RIBBONS[0], repeat_m: 0.01, contrast: 0.5 } };
    else delete out.finery[B.blouse];
    out.colours[B.tie] = RIBBONS[Math.floor(draw(key, 'tie') * 3)];
    out.colours[B.belt] = [0.03, 0.022, 0.016];
    words.push(`a ${topName} shirtwaist`);
  }
  if (B.ribbon) {
    // Her own straw sailor kept, its ribbon dealt.
    out.colours[B.ribbon] = RIBBONS[Math.floor(draw(key, 'ribbon') * RIBBONS.length)];
    words.push('a straw sailor');
  } else {
    for (const piece of B.hide ?? []) if (!out.hide.includes(piece)) out.hide.push(piece);
    const h = hatFor(key);
    out.hat = h.hat; words.push(h.words);
  }
  delete out.headcloth;
  out.worn = `${words[0][0].toUpperCase()}${words[0].slice(1)}${words.length > 1 ? `, ${words.slice(1).join(', ')}` : ''}.`;
  return { ...out, tailored: words };
}
