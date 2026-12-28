// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-pattern.js — which garments were cut to a pattern in the export (T-3553).
 *
 * Most of the figures' clothes are the body's own skin pushed outward, and the load-time passes
 * (human-drape.js, human-seat.js, human-tailor-1835.js, human-ease.js, human-trouser-panels.js,
 * human-regulars.js) ease, bridge and take them in to look like cloth. A garment cut to a
 * pattern (tools/human_trouser_pattern.py, the modelled cartridge box) already hangs as it
 * should, and those passes would draw it back to the leg. The export marks it in its glTF mesh
 * extras; an older cached export carries no mark and is still fitted the old way.
 */
export const patternCut = (mesh) => /^cut_/.test(mesh?.userData?.pattern ?? '');

/** Cut, and shaped over what lies under it with the arms down (the trade blanket): at the bind
 * pose, arms out, it is folded under the arms, so a pass that judges the layers there would tear
 * its hem; those passes leave it as it is. */
export const shapedAsWorn = (mesh) => /^cut_worn/.test(mesh?.userData?.pattern ?? '');
