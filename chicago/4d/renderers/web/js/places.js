/** A Places package is a pair of GLBs and a grid in the same local metre coordinates. */
const MAX_OBJECTS = 512;
const STEP_LIMIT_MM = 280;
const DEGREES = 180 / Math.PI;

export function validSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

/** Count overlapping blockers without expanding every run of cells for every object. */
function maskedFloor(shell, blocks, hidden) {
  const changes = new Int32Array(shell.length + 1);
  for (const { id, spans } of blocks) {
    if (hidden.has(id)) continue;
    for (let i = 0; i < spans.length; i += 2) {
      changes[spans[i]]++;
      changes[spans[i] + spans[i + 1]]--;
    }
  }
  let blocked = 0;
  return shell.map((mm, i) => {
    blocked += changes[i];
    return blocked ? null : mm;
  });
}

/** Reproject the baked clearance cells into the edited object pose. */
function movedSpans(spans, { east, north, cell, columns, rows }, { pivot, move = [0, 0], rotation = 0 }) {
  if (!spans.length) return spans;
  const occupied = new Uint8Array(columns * rows);
  let left = columns, right = 0, bottom = rows, top = 0;
  for (let i = 0; i < spans.length; i += 2) {
    const [start, length] = [spans[i], spans[i + 1]];
    occupied.fill(1, start, start + length);
    for (let index = start; index < start + length; index++) {
      const x = index % columns, y = Math.floor(index / columns);
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y + 1);
    }
  }
  const p = (pivot[0] - east) / cell, q = (pivot[1] - north) / cell;
  const dx = move[0] / cell, dy = move[1] / cell;
  const cos = Math.cos(rotation / DEGREES), sin = Math.sin(rotation / DEGREES);
  const corners = [[left, bottom], [left, top], [right, bottom], [right, top]].map(([x, y]) =>
    [p + dx + cos * (x - p) - sin * (y - q), q + dy + sin * (x - p) + cos * (y - q)]);
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map(([x]) => x))));
  const x1 = Math.min(columns, Math.ceil(Math.max(...corners.map(([x]) => x))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map(([, y]) => y))));
  const y1 = Math.min(rows, Math.ceil(Math.max(...corners.map(([, y]) => y))));
  const dest = [];
  for (let y = y0; y < y1; y++) {
    let start = -1;
    for (let x = x0; x < x1; x++) {
      const a = x + 0.5 - p - dx, b = y + 0.5 - q - dy;
      const sx = Math.floor(p + cos * a + sin * b), sy = Math.floor(q - sin * a + cos * b);
      const blocked = sx >= 0 && sx < columns && sy >= 0 && sy < rows && occupied[sy * columns + sx];
      if (blocked) {
        if (start < 0) start = x;
      } else if (start >= 0) {
        dest.push(y * columns + start, x - start);
        start = -1;
      }
    }
    if (start >= 0) dest.push(y * columns + start, x1 - start);
  }
  return dest;
}

/** The same four neighbours and step limit as the Blender bake. */
function componentFrom(floor, columns, start) {
  const seen = new Uint8Array(floor.length);
  if (!Number.isFinite(floor[start])) return seen;
  const queue = new Int32Array(floor.length);
  let next = 1;
  queue[0] = start;
  seen[start] = 1;
  function add(index, previous) {
    if (seen[index] || !Number.isFinite(floor[index]) || Math.abs(floor[index] - previous) > STEP_LIMIT_MM) return;
    seen[index] = 1;
    queue[next++] = index;
  }
  for (let i = 0; i < next; i++) {
    const here = queue[i];
    const column = here % columns;
    if (column > 0) add(here - 1, floor[here]);
    if (column < columns - 1) add(here + 1, floor[here]);
    add(here - columns, floor[here]);
    add(here + columns, floor[here]);
  }
  return seen;
}

export function walkGrid({
  east, north, cell, columns, rows, floor_mm: heights, shell_mm: shell, object_blocks: blocks,
}, { spawn } = {}) {
  let visitorFloor = heights;
  let draftFloor = null;
  const cellAt = (e, n) => {
    const col = Math.floor((e - east) / cell);
    const row = Math.floor((n - north) / cell);
    return col >= 0 && col < columns && row >= 0 && row < rows ? row * columns + col : -1;
  };
  const entry = spawn ? cellAt(spawn.local_e, spawn.local_n) : heights.findIndex(Number.isFinite);
  const walkHeight = (e, n) => {
    const mm = (draftFloor ?? visitorFloor)[cellAt(e, n)];
    return Number.isFinite(mm) ? mm / 1000 : Infinity;
  };

  function applyObjectVisibility(hiddenIds, at) {
    if (!shell) return true;
    const hidden = new Set(hiddenIds);
    const next = hidden.size ? maskedFloor(shell, blocks, hidden) : heights;
    const reachable = componentFrom(next, columns, entry);
    if (!reachable[entry] || (at && !reachable[cellAt(at.e, at.n)])) return false;
    visitorFloor = next.map((height, i) => reachable[i] ? height : null);
    return true;
  }

  function previewLayout({ hiddenIds = [], transforms = new Map(), stops = [] } = {}) {
    if (!shell || !blocks) return { available: false, entryOpen: false, blocked: [] };
    const hidden = new Set(hiddenIds);
    const frame = { east, north, cell, columns, rows };
    const placed = blocks.map((block) => {
      const edit = transforms.get(block.id);
      if (!edit || hidden.has(block.id)) return block;
      return { ...block, spans: movedSpans(block.spans, frame, edit) };
    });
    const next = maskedFloor(shell, placed, hidden);
    const reachable = componentFrom(next, columns, entry);
    const blocked = stops.filter(({ at }) => !reachable[cellAt(...at)]).map(({ name }) => name);
    return {
      available: true, entryOpen: !!reachable[entry], blocked,
      floor: next.map((height, i) => reachable[i] ? height : null),
    };
  }

  function approachObject({ bounds }, at, eyeHeight = 1.68, sightLine) {
    const floor = draftFloor ?? visitorFloor;
    const start = at ? cellAt(at.e, at.n) : entry;
    const reachable = componentFrom(floor, columns, start);
    const [lowE, lowN, lowZ] = bounds.min;
    const [highE, highN, highZ] = bounds.max;
    const centerE = (lowE + highE) / 2;
    const centerN = (lowN + highN) / 2;
    const targetHeight = (lowZ + highZ) / 2;
    const fallback = shell && typeof sightLine === 'function' ? new Map() : null;
    let best = null;
    let bestScore = Infinity;

    for (let i = 0; i < floor.length; i++) {
      if (!reachable[i]) continue;
      const e = east + (i % columns + 0.5) * cell;
      const n = north + (Math.floor(i / columns) + 0.5) * cell;
      const nearE = Math.max(lowE, Math.min(highE, e));
      const nearN = Math.max(lowN, Math.min(highN, n));
      const standOff = Math.hypot(nearE - e, nearN - n);
      if (standOff < 0.36 || standOff > 3.2) continue;
      const de = (3 * nearE + centerE) / 4 - e;
      const dn = (3 * nearN + centerN) / 4 - n;
      const distance = Math.hypot(de, dn);
      const eye = floor[i] / 1000 + eyeHeight;
      const dz = targetHeight - eye;
      if (Math.hypot(distance, dz) > 4.5) continue;
      let score = Math.abs(standOff - 1.25) + (at ? 0.02 * Math.hypot(e - at.e, n - at.n) : 0);
      if (score >= bestScore) continue;

      // Keep the approach on the object's side of the permanent walls. The final
      // clearance margin can overlap the object's mesh or the wall it sits against.
      const samples = Math.ceil(Math.max(0, standOff - 0.28) / (cell / 2));
      let clear = true;
      for (let sample = 1; sample <= samples; sample++) {
        const f = sample * (standOff - 0.28) / (samples * distance);
        if (!Number.isFinite((shell || floor)[cellAt(e + f * de, n + f * dn)])) {
          clear = false;
          break;
        }
      }
      // Older packages have a single grid, where a counter and a wall both
      // block floor cells. Prefer a clear approach, but still find the counter.
      if (!clear && shell && !fallback) continue;
      if (!clear && !shell) score += 4;
      if (score >= bestScore) continue;
      const pose = {
        local_e: e, local_n: n,
        yaw_deg: (Math.atan2(de, dn) * DEGREES + 360) % 360,
        pitch_deg: Math.atan2(dz, distance) * DEGREES,
      };
      if (!clear && shell) {
        // A missing scan patch below a visible item can look like a wall on the
        // grid. Keep spatially distinct stances for the actual eye-level ray.
        const square = `${Math.floor(2 * e)},${Math.floor(2 * n)}`;
        if (score < (fallback.get(square)?.score ?? Infinity)) {
          fallback.set(square, { pose, score, from: [e, n, eye], to: [e + de, n + dn, targetHeight] });
        }
      } else {
        bestScore = score;
        best = pose;
      }
    }
    if (best || !fallback) return best;
    const alternatives = [...fallback.values()].sort((a, b) => a.score - b.score).slice(0, 16);
    return alternatives.find(({ from, to }) => sightLine(from, to))?.pose ?? null;
  }

  return {
    walkHeight,
    applyObjectVisibility,
    previewLayout,
    setDraftFloor(layout) { draftFloor = layout?.entryOpen ? layout.floor : null; },
    approachObject,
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
  if (!Array.isArray(objects) || objects.length > MAX_OBJECTS) throw new Error('Invalid Places object catalog');
  const seen = new Set();
  for (const object of objects) {
    const { id, name, description, bounds } = object ?? {};
    const text = (value, max) => typeof value === 'string' && !!value.trim() && value.length <= max;
    const point = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
    if (!validSlug(id) || id.length > 64 || seen.has(id) || !text(name, 80) || !text(description, 550)
        || !point(bounds?.min) || !point(bounds?.max) || bounds.min.some((lo, axis) => lo > bounds.max[axis])
        || bounds.min.filter((lo, axis) => lo < bounds.max[axis]).length < 2) {
      throw new Error('Invalid Places object or bounds');
    }
    seen.add(id);
  }
  return seen;
}

function validHeights(heights, size) {
  return Array.isArray(heights) && heights.length === size
    && heights.every((height) => height === null || Number.isInteger(height));
}

function validateMovableFloor({ floor_mm: floor, shell_mm: shell, object_blocks: blocks }, objects) {
  if (!validHeights(shell, floor.length) || !Array.isArray(blocks) || blocks.length > objects.size) {
    throw new Error('Invalid Places shell walking grid');
  }
  const seen = new Set();
  const outside = new Uint32Array(shell.length + 1);
  for (let i = 0; i < shell.length; i++) outside[i + 1] = outside[i] + (shell[i] === null ? 1 : 0);
  for (const block of blocks) {
    const { id, spans } = block ?? {};
    if (!objects.has(id) || seen.has(id) || !Array.isArray(spans) || spans.length % 2) {
      throw new Error('Invalid Places object collision');
    }
    seen.add(id);
    let end = 0;
    for (let i = 0; i < spans.length; i += 2) {
      const [start, count] = [spans[i], spans[i + 1]];
      if (!Number.isInteger(start) || !Number.isInteger(count) || count <= 0
          || start < end || start + count > shell.length || outside[start] !== outside[start + count]) {
        throw new Error('Invalid Places object collision span');
      }
      end = start + count;
    }
  }
  const masked = maskedFloor(shell, blocks, new Set());
  if (floor.some((mm, i) => mm !== null && mm !== masked[i])) throw new Error('Inconsistent Places walking grids');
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
      || columns * rows > 450_000 || !validHeights(heights, columns * rows)) {
    throw new Error('Invalid walking grid');
  }
  const objects = 'objects' in record ? validateObjects(record.objects) : new Set();
  if ('cleanupReview' in record) {
    const review = record.cleanupReview;
    if (review?.model !== 'place-review.glb' || !/^[a-f0-9]{64}$/.test(source.sha256 || '')
        || !Array.isArray(review.objects) || !review.objects.length
        || new Set(review.objects).size !== review.objects.length
        || review.objects.some((id) => !objects.has(id))) {
      throw new Error('Invalid Places cleanup review');
    }
    const surfaces = new Set();
    if (review.surfaces !== undefined) {
      if (!Array.isArray(review.surfaces) || review.surfaces.length > 128) throw new Error('Invalid Places cleanup surfaces');
      for (const item of review.surfaces) {
        const { id, name, plane, center } = item ?? {};
        if (!validSlug(id) || id.length > 64 || objects.has(id) || surfaces.has(id) || !text(name) || name.length > 80
            || !['xy', 'xz', 'yz'].includes(plane) || !Array.isArray(center) || center.length !== 3 || !center.every(Number.isFinite)) {
          throw new Error('Invalid Places cleanup surface');
        }
        surfaces.add(id);
      }
    }
    if (review.surfaceGroups !== undefined) {
      if (!Array.isArray(review.surfaceGroups) || review.surfaceGroups.length > 128) throw new Error('Invalid Places surface groups');
      const groups = new Set();
      for (const item of review.surfaceGroups) {
        const { id, name, patches } = item ?? {};
        if (!validSlug(id) || id.length > 64 || objects.has(id) || surfaces.has(id) || groups.has(id)
            || !text(name) || name.length > 80 || !Array.isArray(patches) || !patches.length
            || new Set(patches).size !== patches.length || patches.some((patch) => !surfaces.has(patch))) {
          throw new Error('Invalid Places surface group');
        }
        groups.add(id);
      }
    }
    if (review.parts !== undefined) {
      const { count, bytes, sha256 } = review.parts ?? {};
      if (!Number.isInteger(count) || count < 2 || count > 100 || !Number.isSafeInteger(bytes)
          || bytes < 1 || !/^[a-f0-9]{64}$/.test(sha256)) throw new Error('Invalid Places cleanup review parts');
    }
    if (review.delivery !== undefined && (review.delivery !== 'repository' || !review.parts)) {
      throw new Error('Invalid Places cleanup review delivery');
    }
    if (review.stops !== undefined && (!Array.isArray(review.stops) || review.stops.length > 512
        || review.stops.some((stop) => !text(stop?.name) || !Array.isArray(stop.at)
          || stop.at.length !== 2 || !stop.at.every(Number.isFinite)))) {
      throw new Error('Invalid Places cleanup viewpoints');
    }
  }
  if ('shell_mm' in walk || 'object_blocks' in walk) validateMovableFloor(walk, objects);
  if (![spawn?.local_e, spawn?.local_n, spawn?.yaw_deg].every(Number.isFinite)
      || !Number.isFinite(walkGrid(walk, { spawn }).walkHeight(spawn.local_e, spawn.local_n))) {
    throw new Error('The place entry is outside the walkable floor');
  }
  return record;
}
