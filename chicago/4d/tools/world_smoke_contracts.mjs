/**
 * Semantic batch identities, from buildings.js' source-owned shader bindings.
 * T-3411: `brick:common_buff_common_6` is the one K03 panel the 1816 fort and the
 * Lake House wear (T-3387), every brick wall and stack in the town in one batch.
 */
export const STRUCTURE_BATCH_KEYS = Object.freeze([
  // T-4823: buildings.js groups by earlyOpening and earlySplash as well
  // as the base material. The palisade and bridges keep plain hewn logs.
  'opaque', 'opaque|opening:wood', 'night-windows-v3|opening:glass', 'lantern-glass',
  'roof:roof_board', 'roof:roof_shingle',
  'wall:clapboard|splash', 'wall:hewn_log', 'wall:hewn_log|splash',
  'brick:common_buff_common_6',
  'masonry:brick', 'masonry:clay',
].sort());

/** Roof, wall, brick and early masonry groups each carry a relief map. */
export const MAPPED_BATCH = /^(roof|wall|brick|masonry):/;

export function structureBatchContract(batches) {
  const keys = batches.map((b) => b.key).sort();
  return keys.length === STRUCTURE_BATCH_KEYS.length
    && keys.every((key, i) => key === STRUCTURE_BATCH_KEYS[i])
    && batches.every((b) => b.owners.length > 0 && b.validMaterial
      && b.mapped === MAPPED_BATCH.test(b.key))
    && batches.filter((b) => b.mapped).length
      === STRUCTURE_BATCH_KEYS.filter((key) => MAPPED_BATCH.test(key)).length;
}

/** Both source readings retain their own liveness/absence contract. */
export function greenTreeYardMode({ enclosed, sheds, coveredWagons, ghostSpans,
  refusal, shoulderGeometry }) {
  if (enclosed === true) return sheds === 0 && coveredWagons === 0
    && ghostSpans === 0 && refusal === true && shoulderGeometry === true;
  return (enclosed === false || enclosed === null) && sheds === 1
    && coveredWagons === 1 && ghostSpans === 0 && refusal === false;
}
