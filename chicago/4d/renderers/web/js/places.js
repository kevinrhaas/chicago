/** A Places package is a pair of GLBs and a grid in the same local metre coordinates. */
export function validSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export function walkGrid({ east, north, cell, columns, rows, floor_mm: heights }) {
  const walkHeight = (e, n) => {
    const col = Math.floor((e - east) / cell);
    const row = Math.floor((n - north) / cell);
    if (!(col >= 0 && col < columns && row >= 0 && row < rows)) return Infinity;
    const mm = heights[row * columns + col];
    return mm === null ? Infinity : mm / 1000;
  };

  return {
    walkHeight,
    // Sample a sprint as well as its landing cell. Each step is on a single axis.
    walkSegment(e0, n0, e1, n1, maxStep) {
      const stepCount = Math.max(1, Math.ceil(2 * Math.hypot(e1 - e0, n1 - n0) / cell));
      let previous = walkHeight(e0, n0);
      for (let i = 1; i <= stepCount; i++) {
        const f = i / stepCount;
        const next = walkHeight(e0 + (e1 - e0) * f, n0 + (n1 - n0) * f);
        if (!Number.isFinite(next) || Math.abs(next - previous) > maxStep) return false;
        previous = next;
      }
      return true;
    },
  };
}

function validateObjects(objects) {
  if (!Array.isArray(objects) || objects.length > 128) throw new Error('Invalid Places object catalog');
  const seen = new Set();
  for (const object of objects) {
    const { id, name, description, bounds } = object ?? {};
    const text = (value, max) => typeof value === 'string' && !!value.trim() && value.length <= max;
    const point = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
    if (!validSlug(id) || id.length > 64 || seen.has(id) || !text(name, 80) || !text(description, 550)
        || !point(bounds?.min) || !point(bounds?.max) || bounds.min.some((lo, axis) => lo >= bounds.max[axis])) {
      throw new Error('Invalid Places object or bounds');
    }
    seen.add(id);
  }
}

export function placeRecord(record, slug) {
  const { version, title, model, mobileModel, spawn, walk, source } = record ?? {};
  const text = (value) => typeof value === 'string' && !!value.trim();
  const glb = (filename) => typeof filename === 'string' && /^[a-z0-9][a-z0-9-]*\.glb$/.test(filename);
  if (version !== 1 || !validSlug(slug) || record.slug !== slug || !text(title)
      || !glb(model) || !glb(mobileModel) || !text(source?.credit) || source?.type !== 'matterpak') {
    throw new Error('Invalid place title, source or model');
  }
  const { east, north, cell, columns, rows, floor_mm: heights } = walk ?? {};
  if (![east, north, cell].every(Number.isFinite) || cell <= 0
      || ![columns, rows].every((size) => Number.isInteger(size) && size > 0)
      || columns * rows > 450_000 || !Array.isArray(heights) || heights.length !== columns * rows
      || !heights.every((value) => value === null || Number.isInteger(value))) {
    throw new Error('Invalid walking grid');
  }
  if (![spawn?.local_e, spawn?.local_n, spawn?.yaw_deg].every(Number.isFinite)
      || !Number.isFinite(walkGrid(walk).walkHeight(spawn.local_e, spawn.local_n))) {
    throw new Error('The place entry is outside the walkable floor');
  }
  if ('objects' in record) validateObjects(record.objects);
  return record;
}
