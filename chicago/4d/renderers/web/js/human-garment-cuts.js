// SPDX-License-Identifier: GPL-3.0-or-later
// T-4544. Identify the sewn pieces by name. Later wardrobes reuse
// bodies with different dress and hem lengths. Material here describes the
// mechanical response, independent of dye, texture and weather overrides.
// Spacing and maximum additional travel are metres on the reference skeleton.
function cut(kind, layer, material, zone, travel, spacing = .10) {
  return { kind, layer, material, zone, travel, spacing };
}

export function garmentCut(mesh) {
  // Some of the long officer piece names reach the exporter's 63 character
  // limit in the middle of the level suffix.
  const name = '_' + (mesh.name || '').replace(/_(?:l|lo|lod\d*)?$/, '');
  if (/_sash_ends$/.test(name)) return cut('wrap', 6, 'wool', 'ties', .035, .09);

  // Upper body. Shirt fronts exported together with a standing collar
  // and cuffs are fixed dress inserts. Leave those with the skeleton.
  if (/_(shirt_0|shirt_full_sleeves|work_shirt|shirt_calico|trade_shirt|calico_shirt)$/.test(name)) {
    const linen = /_(shirt_0|shirt_full_sleeves)$/.test(name);
    const braces = /_(work_shirt|mahoney_patrick_1835_shirt_full_sleeves)$/.test(name);
    return cut('top', 1, linen ? 'linen' : 'cotton', braces ? 'braces' : 'shirt', .024);
  }
  if (/_(calico_shirt_body|errand_shirtwaist|plain_closed_bodice|maid_bodice|frock_bodice|gown_bodice)$/.test(name)) {
    const empire = /_gown_bodice$|1812_frock_bodice$/.test(name);
    const straps = /_(plain_closed_bodice|maid_bodice)$/.test(name);
    return cut('top', 1, 'cotton', empire ? 'empire' : straps ? 'straps' : 'bodice', .019);
  }
  if (/_(short_gown_body|cook_bodice|calico_blouse)$/.test(name))
    return cut('top', 1, 'cotton', 'shortSleeve', .021);
  if (/_(calico_shirt_tail|trade_shirt_skirt)$/.test(name))
    return cut('top', 3, 'cotton', 'shirtTail', .034, .09);
  if (/_(short_gown_skirt|calico_shirt_skirt|calico_blouse_skirt)$/.test(name))
    return cut('top', 3, 'cotton', 'peplum', .018, .09);
  if (/_waistcoat_(0|brown|buff|high_cut|open|yellow)$/.test(name))
    return cut('top', 3, 'wool', 'vest', .011);

  if (/_(skeleton_jacket|child_jacket|lady_jacket_body|coat_body|tailcoat_body)$/.test(name))
    return cut('coat', 4, 'wool', 'jacket', .016);
  if (/_(coat_skirts|livery_coat_skirt|tailcoat_tails|coat_turnbacks_white)$/.test(name))
    return cut('coat', 4, 'wool', 'tails', .048);
  if (/_coat_tails$/.test(name)) return cut('coat', 4, 'wool', 'shortTails', .035);
  if (/_lady_jacket_basque$/.test(name)) return cut('coat', 4, 'wool', 'peplum', .018);

  if (/_(stroud_leggings|cloth_leggings|legging_flaps|legging_selvage)$/.test(name))
    return cut('trousers', 0, 'wool', 'leggings', .012);
  if (/_(buff_breeches|white_breeches|white_pantaloons|child_boy_1904_child_trousers)$/.test(name))
    return cut('trousers', 2, 'wool', 'breeches', .015);
  if (/_(trousers_0|full_trousers|straight_trousers|work_trousers|skeleton_trousers|child_trousers)$/.test(name))
    return cut('trousers', 2, /_work_trousers$/.test(name) ? 'cotton' : 'wool', 'leg', .023);
  if (/_(loose_trousers|linen_overalls)$/.test(name))
    return cut('trousers', 2, 'linen', 'leg', .029);
  if (/_deerskin_trousers$/.test(name)) return cut('trousers', 2, 'leather', 'leg', .015);

  // Borders and turnbacks use their parent cloth's cut and move with it.
  if (/_(wrapped_skirt|wrapped_skirt_selvage|strouding_skirt|strouding_selvage|walking_skirt|gored_skirt|petticoat|maid_skirt)$/.test(name))
    return cut('skirt', 2, 'wool', 'skirt', .048, .11);
  if (/_(cook_skirt|gathered_ankle_skirt|child_frock_skirt)$/.test(name))
    return cut('skirt', 2, 'cotton', 'skirt', .055, .11);
  if (/_(frock_skirt|gown_skirt)$/.test(name))
    return cut('skirt', 2, 'cotton', 'empireSkirt', .056, .11);

  if (/_pinafore_apron$/.test(name)) return cut('apron', 5, 'linen', 'empireSkirt', .052);
  if (/_(apron|apron_skirt|apron_bow|apron_ties)$/.test(name)) {
    const ties = /_(apron_bow|apron_ties)$/.test(name);
    return cut('apron', 5, /_cook_|_maid_/.test(name) ? 'cotton' : 'linen',
      ties ? 'ties' : 'skirt', ties ? .035 : .056);
  }
  if (/_trade_blanket$/.test(name)) return cut('wrap', 6, 'wool', 'shawl', .030);
  if (/_(blanket_wrap|blanket_stripes)$/.test(name))
    return cut('wrap', 6, 'wool', 'blanket', .045);
  if (/_breechcloth$/.test(name)) return cut('wrap', 3, 'wool', 'flap', .028, .09);
  return null;
}

// Cubic falloff avoids a visible hinge at the last pinned row. a > b
// reverses it, e.g. to release cloth downwards from a waist seam.
function ramp(value, a, b) {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Bind pose in the pelvis frame (leg length 0.85 m). Test the *rest*
// position so lifting an arm or sitting cannot turn a seam into a free edge.
export function freedom({ zone }, x, y, z, arm) {
  const side = Math.abs(x);
  switch (zone) {
    case 'skirt': return ramp(y, .075, -.60);
    case 'empireSkirt': return ramp(y, .28, -.57);
    case 'tails': return ramp(y, .10, -.36);
    case 'shortTails': return ramp(y, .10, -.22);
    case 'peplum': return ramp(y, .06, -.04);
    case 'shirtTail': return ramp(y, .06, -.21);
    case 'ties': return ramp(y, .055, -.13);
    case 'flap': return ramp(y, -.18, -.39);
    case 'blanket': return ramp(y, .055, -.43);
    case 'shawl': return ramp(y, .43, .09);
    case 'leggings':
      // Secured at the knee and ankle, with some give between garters.
      return ramp(y, -.52, -.65) * ramp(y, -.81, -.70);
    case 'breeches':
      return ramp(y, -.015, -.20) * ramp(y, -.37, -.26) * ramp(side, .018, .065);
    case 'leg':
      // Keep the seat and inseam quiet and let the cuff break over the boot.
      return ramp(y, -.025, -.31) * ramp(side, .015, .055) * (.55 + .45 * ramp(y, -.45, -.77));
  }

  // Sleeves in the bind T-pose are almost horizontal. Ease peaks between
  // the set-in seam and the cuff, including at the elbow when bent.
  const jacket = zone === 'jacket';
  const short = zone === 'shortSleeve';
  const cuff = short ? .43 : jacket ? .58 : .60;
  const sleeve = zone === 'vest' ? 0 : ramp(arm, .25, .80) *
    ramp(side, .21, short ? .31 : .36) * ramp(side, cuff, cuff - .105);

  // Pin collar, shoulders, buttons, placket and waist. Keep fronts under
  // lapels, apron bibs, braces and crossbelts close to the animated pose.
  const waist = zone === 'empire' ? .36 : .175;
  const fitted = jacket || zone === 'vest';
  const straps = zone === 'straps' || short;
  const braces = zone === 'braces';
  const edge = straps || fitted ? .145 : braces ? .115 : .035;
  const front = straps || braces ? 1 : ramp(z, -.05, .01);
  const clear = 1 - front * ramp(side, edge + .05, edge);
  const body = ramp(y, waist, waist + .095) * ramp(y, .49, .395) *
    clear * ramp(arm, .7, .15);
  // The underside of a shirt sleeve brushes the waistcoat as the arm
  // lowers. Keep some give there and full travel on top of the arm.
  const inside = braces || zone === 'shirt' ? .25 + .75 * ramp(y, .43, .48) : 1;
  return Math.max(inside * sleeve, body * (fitted ? .52 : .66));
}
