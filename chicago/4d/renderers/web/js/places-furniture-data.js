/** The shared furniture library and its version-1 arrangement records. */
export const furniturePlacementLimit = 64;

const slug = (value) => typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const digest = /^[a-f0-9]{64}$/;
const text = (value) => typeof value === 'string' && !!value.trim();
const positive = (value) => Number.isFinite(value) && value > 0;
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const pair = (value, valid) => Array.isArray(value) && value.length === 2 && value.every(valid);

export function readFurnitureCatalog(value) {
  if (value?.version !== 1 || !Array.isArray(value.pieces) || !value.pieces.length) {
    throw new Error('Invalid Places furniture catalog');
  }
  const seen = new Set();
  for (const piece of value.pieces) {
    const { id, name, category, description, model, footprint, height, bytes, sha256, provenance, mediaUrl, turn } = piece ?? {};
    if (!slug(id) || seen.has(id)
        || ![name, category, description].every(text)
        || typeof model !== 'string' || !model.endsWith('.glb') || !slug(model.slice(0, -4))
        || (mediaUrl !== undefined && (typeof mediaUrl !== 'string'
          || !/^https:\/\/[a-z0-9.-]+\/media\/[a-f0-9]{64}\.glb$/.test(mediaUrl)
          || !mediaUrl.endsWith('/' + sha256 + '.glb') || turn === undefined))
        || (turn !== undefined && ![0, 90, 180, 270].includes(turn))
        || (piece.thumbnail !== undefined && piece.thumbnail !== id + '.webp')
        || !pair(footprint, positive) || !positive(height)
        || !Number.isSafeInteger(bytes) || bytes < 20
        || typeof sha256 !== 'string' || !digest.test(sha256) || !object(provenance)) {
      throw new Error('Invalid Places furniture piece ' + (id ?? 'without an id'));
    }
    seen.add(id);
  }
  return value.pieces;
}

export function furniturePlacements(value, catalog) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > furniturePlacementLimit) {
    throw new Error('Invalid Places furniture placements');
  }
  const pieces = catalog instanceof Map ? catalog : new Map(catalog.map((piece) => [piece.id, piece]));
  const seen = new Set();
  for (const placement of value) {
    const { id, catalogId, at, rotation } = placement ?? {};
    if (!slug(id) || !id.startsWith('furniture-') || seen.has(id)
        || !pieces.has(catalogId) || !pair(at, Number.isFinite)
        || !Number.isFinite(rotation) || Math.abs(rotation) > 180) {
      throw new Error('Invalid Places furniture placement ' + (id ?? 'without an id'));
    }
    seen.add(id);
  }
  return value;
}

export function readFurnishedPlan(value, record, catalog) {
  const reviewed = new Set(record.cleanupReview?.objects);
  if (value?.version !== 1 || !reviewed.size || !digest.test(record.cleanup?.sha256 ?? '')
      || value.sourceSha256 !== record.source.sha256 || value.recipeSha256 !== record.cleanup.sha256
      || !object(value.decisions) || Object.entries(value.decisions).some(([id, choice]) =>
        !reviewed.has(id) || !['keep', 'refine', 'remove'].includes(choice))
      || !furniturePlacements(value.placements, catalog).length) {
    throw new Error('Invalid Places furnished plan for ' + record.slug);
  }
  return value;
}
