// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * crowd-glance.js — T-4740: what a glance takes in of someone walking by, and whether two people
 * would be taken for the same one.
 *
 * The 1871 State Street reviews kept showing a knot of near-identical walkers: dark tops, tan
 * trousers, caps. Each was dealt their own townsperson's dress, and no party wore one body twice
 * (T-4322), but nothing compared them with the strangers on the same walk. A glance has four parts:
 * the figure (a man or a lad in trousers, a woman or a grown girl in skirts, a small boy, a small
 * girl), the top, the lower half and the hat; for a woman, her apron too. Two are alike where the
 * figure is the same and every part is within ALIKE_E of the other's as an eye sees it (CIE Lab, so
 * black and charcoal are one and black and tan are not); on one and the same body, whose build and
 * cut already match, within ALIKE_BODY_E, and any two hats of a kind are one.
 *
 * Pure: no three.js, no DOM. Dress files keep linear colours. `BASE` is what a body wears where its
 * dress says nothing (the body's own materials).
 */

/** Two cloths nearer than this (CIE Lab) pass for one at a glance; and two hats. */
export const ALIKE_E = 14;
export const ALIKE_BODY_E = 20;
export const ALIKE_HAT_E = 20;

const FORM = (asset) => (/^child_toddler/.test(asset) ? 'small' : /^child_girl|^potawatomi_girl/.test(asset) ? 'girl' : /^child_boy|^potawatomi_boy/.test(asset) ? 'boy'
  : /teen_girl|_mary_|_kate_|frances|christine|mattie|woman|lady/.test(asset) ? 'skirts' : 'trousers');
const WHITE = [0.6, 0.58, 0.53];
/** Body: [[top material, share], ...], lower, hat { kind, rgb } (the body's own), apron. */
const BASE = Object.freeze({
  glessner_john_j_1904: { top: [['garment_outer__frock_coat_black', 1, [0.018, 0.018, 0.021]]], low: ['garment_lower__trousers_grey_1904', [0.09, 0.08, 0.08]], hat: ['round', [0.014, 0.013, 0.013], 'headwear_derby', 'headwear__derby_felt'] },
  peck_philip_1835: { top: [['garment_outer__tailcoat_blue_1835', 1, [0.016, 0.021, 0.052]]], low: ['garment_lower__trousers_stone_1835', [0.52, 0.49, 0.42]], hat: ['tall', [0.012, 0.012, 0.013], 'top_hat'] },
  mahoney_patrick_1835: { top: [['garment_upper__shirt_unbleached_1835', 0.55, WHITE], ['garment_outer__waistcoat_green_1835', 0.45, [0.03, 0.052, 0.036]]], low: ['garment_lower__trousers_brown_1835', [0.15, 0.1, 0.06]], hat: ['round', [0.3, 0.24, 0.15], 'slouch_hat'] },
  bardwell_otis_1835: { top: [['garment_upper__shirt_linen', 0.55, WHITE], ['garment_outer__waistcoat_wool', 0.45, [0.12, 0.09, 0.065]]], low: ['garment_lower__highwaist_pantaloons', [0.18, 0.16, 0.13]] },
  anonymous_working_driver_1904: { top: [['garment_upper__shirt_linen', 0.55, WHITE], ['garment_outer__waistcoat_wool', 0.45, [0.14, 0.15, 0.14]]], low: ['garment_lower__highwaist_pantaloons', [0.18, 0.16, 0.13]] },
  settler_1812: { top: [['garment_upper__shirt_tow_linen_1810', 0.55, WHITE], ['garment_outer__waistcoat_brown_1810', 0.45, [0.09, 0.05, 0.03]]], low: ['garment_lower__trousers_linen_1810', [0.46, 0.41, 0.31]], hat: ['round', [0.015, 0.012, 0.01], 'round_hat'] },
  billings_august_1904_stable_helper: { top: [['garment_upper__shirt_striped_1904', 1, WHITE]], low: ['garment_lower__trousers_dark_1904', [0.04, 0.04, 0.03]], hat: ['round', [0.36, 0.33, 0.28], 'felt_hat'] },
  nelson_charles_1904_coachman: { top: [['garment_outer__livery_coat_green_1904', 1, [0.02, 0.04, 0.03]]], low: ['garment_lower__breeches_white_1904', [0.66, 0.64, 0.58]], hat: ['tall', [0.012, 0.012, 0.015], 'top_hat'] },
  teen_boy_1904: { top: [['garment_upper__child_jacket_1904', 1, [0.06, 0.08, 0.1]]], low: ['garment_lower__child_trousers_1904', [0.06, 0.08, 0.1]] },
  child_boy_1904: { top: [['garment_upper__child_jacket_1904', 1, [0.06, 0.08, 0.1]]], low: ['garment_lower__child_trousers_1904', [0.06, 0.08, 0.1]] },
  teen_girl_1904: { top: [['garment_upper__child_frock_1904', 1, [0.4, 0.36, 0.28]]], low: ['garment_lower__child_frock_1904', [0.4, 0.36, 0.28]] },
  child_girl_1904: { top: [['garment_upper__child_frock_1904', 1, [0.4, 0.36, 0.28]]], low: ['garment_lower__child_frock_1904', [0.4, 0.36, 0.28]] },
  child_toddler_1904: { top: [['garment_upper__child_frock_1904', 1, [0.4, 0.36, 0.28]]], low: ['garment_lower__child_frock_1904', [0.4, 0.36, 0.28]] },
  flynn_mary_1835_dress_study: { top: [['garment_upper__plain_dress', 1, [0.09, 0.12, 0.15]]], low: ['garment_lower__plain_dress', [0.09, 0.12, 0.15]], apron: ['garment_outer__plain_apron', [0.46, 0.42, 0.34], 'plain_apron'] },
  williamson_mattie_1904_cook_study: { top: [['garment_upper__plain_dress', 1, [0.03, 0.03, 0.04]]], low: ['garment_lower__plain_dress', [0.03, 0.03, 0.04]], apron: ['garment_outer__plain_apron', [0.72, 0.71, 0.67], 'plain_apron'] },
  ryan_kate_1904_cook: { top: [['garment_upper__cook_print_dress', 1, [0.03, 0.03, 0.06]]], low: ['garment_lower__cook_print_skirt', [0.03, 0.03, 0.06]], apron: ['garment_outer__cook_apron_check', [0.3, 0.31, 0.34], 'cook_apron'], hat: ['cloth', [0.17, 0.06, 0.05], 'cook_head_cloth'] },
  reynolds_mary_1904_maid: { top: [['garment_upper__maid_dress_black', 1, [0.02, 0.02, 0.03]]], low: ['garment_lower__maid_skirt_black', [0.02, 0.02, 0.03]], apron: ['garment_outer__maid_apron_white', [0.74, 0.74, 0.71], 'maid_apron_skirt'], hat: ['cloth', [0.76, 0.76, 0.73], 'maid_cap'] },
  glessner_frances_m_1904: { top: [['garment_outer__lady_jacket_black', 1, [0.02, 0.02, 0.02]]], low: ['garment_lower__lady_skirt_black', [0.02, 0.02, 0.02]], hat: ['lady', [0.01, 0.01, 0.01], 'lady_hat'] },
  nelson_christine_1904_errand: { top: [['garment_upper__errand_shirtwaist_white', 1, WHITE]], low: ['garment_lower__errand_skirt_navy', [0.02, 0.02, 0.05]], hat: ['straw', [0.5, 0.4, 0.22], 'boater'] },
});

const fx = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
/** A linear RGB colour as CIE Lab (D65). */
export function lab(rgb) {
  const [r, g, b] = rgb;
  const x = fx((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = fx(0.2126 * r + 0.7152 * g + 0.0722 * b), z = fx((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const gapE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const rgbOk = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);

/**
 * The glance at someone on body `asset` in `dress` (a dress record, or the worn dress
 * human-wear.js makes of it; for a season, human-looks.js dressInSeason's). { form, top, low, hat,
 * apron }: colours as Lab, `hat` null bare-headed, `apron` null with none. Pure.
 */
export function glanceOf(asset, dress = null) {
  const B = BASE[asset], form = FORM(String(asset ?? ''));
  const c = dress?.colours ?? {}, f = dress?.finery ?? {}, hide = dress?.hide ?? [];
  const own = (mat, base) => (rgbOk(c[mat]) ? c[mat] : rgbOk(f[mat]?.ground) ? f[mat].ground : base);
  if (!B) {
    const at = (re) => Object.entries(c).find(([k, v]) => re.test(k) && rgbOk(v))?.[1] ?? null;
    const top = at(/garment_outer__(?!.*apron)/) ?? at(/garment_upper/), low = at(/garment_lower/) ?? top;
    return { form, body: asset, key: top ? null : String(asset), top: lab(top ?? [0.1, 0.1, 0.1]), low: lab(low ?? [0.1, 0.1, 0.1]), hat: dress?.hat ? { kind: dress.hat.kind ?? 'round', c: lab(dress.hat.rgb ?? [0, 0, 0]) } : null, apron: null };
  }
  const off = (piece) => !!piece && hide.some((h) => String(h).includes(piece));
  const top = [0, 0, 0];
  for (const [mat, share, base] of B.top) { const v = own(mat, base); for (let i = 0; i < 3; i++) top[i] += v[i] * share; }
  let hat = null;
  if (rgbOk(dress?.hat?.rgb)) hat = { kind: dress.hat.kind ?? 'round', c: lab(dress.hat.rgb) };
  else if (B.hat && !off(B.hat[2])) hat = { kind: B.hat[0], c: lab(own(B.hat[3] ?? '', B.hat[1])) };
  const apron = B.apron && !off(B.apron[2]) ? lab(own(B.apron[0], B.apron[1])) : null;
  return { form, body: asset, key: null, top: lab(top), low: lab(own(B.low[0], B.low[1])), hat, apron };
}

const within = (a, b, e) => { const x = a[0] - b[0]; if (x >= e || x <= -e) return false; const y = a[1] - b[1], z = a[2] - b[2]; return x * x + y * y + z * z < e * e; };
/** Whether two glances (glanceOf) would be taken for the same person. */
export function alike(a, b) {
  if (!a || !b || a.form !== b.form) return false;
  const same = a.body === b.body, cloth = same ? ALIKE_BODY_E : ALIKE_E;
  if (!within(a.top, b.top, cloth) || !within(a.low, b.low, cloth) || a.key !== b.key) return false;
  if (!!a.apron !== !!b.apron || (a.apron && !within(a.apron, b.apron, ALIKE_HAT_E))) return false;
  // In skirts or small, the frock is the glance; a man's or a lad's hat tells him from another.
  if (a.form !== 'trousers') return true;
  if (!a.hat || !b.hat) return !a.hat && !b.hat;
  return a.hat.kind === b.hat.kind && (same || within(a.hat.c, b.hat.c, ALIKE_HAT_E));
}
