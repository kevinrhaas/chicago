/** A Places package is a pair of GLBs and a grid in the same local metre coordinates. */
const MAX_OBJECTS = 512;
const STEP_LIMIT_MM = 280;
const DEGREES = 180 / Math.PI;
// Match WALK_RADIUS_M in tools/places/blender_import.py.
const FURNITURE_WALK_CLEARANCE = 0.34;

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

/** Rasterize a floor-pivoted model's oriented footprint, expanded by the walker radius. */
function furnitureSpans({ east, north, cell, columns, rows }, { at, footprint, rotation }, clearance) {
  const [centerE, centerN] = at;
  const [width, depth] = footprint;
  const halfWidth = width / 2, halfDepth = depth / 2;
  const cos = Math.cos(rotation / DEGREES), sin = Math.sin(rotation / DEGREES);
  const eastRadius = halfWidth * Math.abs(cos) + halfDepth * Math.abs(sin) + clearance;
  const northRadius = halfWidth * Math.abs(sin) + halfDepth * Math.abs(cos) + clearance;
  const left = Math.max(0, Math.floor((centerE - eastRadius - east) / cell));
  const right = Math.min(columns, Math.ceil((centerE + eastRadius - east) / cell));
  const bottom = Math.max(0, Math.floor((centerN - northRadius - north) / cell));
  const top = Math.min(rows, Math.ceil((centerN + northRadius - north) / cell));
  const limit = clearance * clearance;
  const spans = [];
  for (let row = bottom; row < top; row++) {
    const dn = north + (row + 0.5) * cell - centerN;
    let start = -1, end = 0;
    for (let col = left; col < right; col++) {
      const de = east + (col + 0.5) * cell - centerE;
      const x = Math.max(0, Math.abs(cos * de + sin * dn) - halfWidth);
      const y = Math.max(0, Math.abs(cos * dn - sin * de) - halfDepth);
      if (x * x + y * y > limit) continue;
      if (start < 0) start = col;
      end = col + 1;
    }
    // A rotated rectangle with rounded clearance is convex, so a row has one run.
    if (start >= 0) spans.push(row * columns + start, end - start);
  }
  return spans;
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
  const frame = { east, north, cell, columns, rows };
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
  const shellHeight = (e, n) => {
    const mm = shell?.[cellAt(e, n)];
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

  function editedFloor({ hiddenIds = [], transforms = new Map(), furniture = [] }) {
    const hidden = new Set(hiddenIds);
    const placed = blocks.map((block) => {
      const edit = transforms.get(block.id);
      if (!edit || hidden.has(block.id)) return block;
      return { ...block, spans: movedSpans(block.spans, frame, edit) };
    });
    for (const instance of furniture) {
      if (hidden.has(instance.id) || !Number.isFinite(shellHeight(...instance.at))) continue;
      placed.push({ id: instance.id, spans: furnitureSpans(frame, instance, FURNITURE_WALK_CLEARANCE) });
    }
    return maskedFloor(shell, placed, hidden);
  }

  function previewLayout({ stops = [], ...layout } = {}) {
    if (!shell || !blocks) return { available: false, entryOpen: false, blocked: [] };
    const next = editedFloor(layout);
    const reachable = componentFrom(next, columns, entry);
    const blocked = stops.filter(({ at }) => !reachable[cellAt(...at)]).map(({ name }) => name);
    return {
      available: true, entryOpen: !!reachable[entry], blocked,
      floor: next.map((height, i) => reachable[i] ? height : null),
    };
  }

  function suggestFurniture(footprint, { near, from, rotation = 0, stops = [], ...layout }) {
    if (!shell || !blocks) return null;
    const base = editedFloor(layout);
    const reachable = componentFrom(base, columns, entry);
    if (!reachable[entry]) return null;
    const keepOpen = [entry, ...stops.map(({ at }) => cellAt(...at))];
    if (from) keepOpen.push(cellAt(...from));
    const required = keepOpen.filter((index) => reachable[index]);

    // Keep automatic drops close to the requested spot and sub-sample large scans.
    // Drag and numeric coordinates can still use the finer walking grid.
    const [wantedE, wantedN] = near;
    const radius = 4;
    const stride = Math.max(1, Math.floor(0.1 / cell));
    const left = Math.max(0, Math.floor((wantedE - radius - east) / cell));
    const right = Math.min(columns, Math.ceil((wantedE + radius - east) / cell));
    const bottom = Math.max(0, Math.floor((wantedN - radius - north) / cell));
    const top = Math.min(rows, Math.ceil((wantedN + radius - north) / cell));
    const candidates = [];
    for (let row = bottom; row < top; row += stride) {
      for (let col = left; col < right; col += stride) {
        const index = row * columns + col;
        if (!reachable[index]) continue;
        const at = [east + (col + 0.5) * cell, north + (row + 0.5) * cell];
        const distance = (at[0] - wantedE) ** 2 + (at[1] - wantedN) ** 2;
        if (distance <= radius ** 2) candidates.push({ at, distance });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    for (const { at } of candidates) {
      const piece = { at, footprint, rotation };
      const solid = furnitureSpans(frame, piece, 0);
      const floor = shell[cellAt(...at)];
      let fits = true;
      for (let s = 0; s < solid.length && fits; s += 2) {
        for (let i = solid[s]; i < solid[s] + solid[s + 1]; i++) {
          if (!reachable[i] || Math.abs(base[i] - floor) > STEP_LIMIT_MM) {
            fits = false;
            break;
          }
        }
      }
      if (!fits) continue;
      const next = base.slice();
      const spans = furnitureSpans(frame, piece, FURNITURE_WALK_CLEARANCE);
      for (let s = 0; s < spans.length; s += 2) next.fill(null, spans[s], spans[s] + spans[s + 1]);
      if (required.some((index) => next[index] === null)) continue;
      const connected = componentFrom(next, columns, entry);
      if (required.every((index) => connected[index])) return at.map((value) => Math.round(value * 1000) / 1000);
    }
    return null;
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
    shellHeight,
    applyObjectVisibility,
    previewLayout,
    suggestFurniture,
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

function modelIntegrity(value) {
  return Number.isSafeInteger(value?.bytes) && value.bytes > 0
    && typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256);
}

function modelParts(value) {
  return modelIntegrity(value) && Number.isInteger(value.count) && value.count >= 2 && value.count <= 100;
}

function validateRepositoryAssets(record) {
  if (record.assetDelivery === undefined) return;
  if (record.assetDelivery !== 'repository' || (record.desktopParts !== undefined && !modelParts(record.desktopParts))) {
    throw new Error('Invalid Places asset delivery');
  }
  const singles = new Set([record.mobileModel]);
  if (!record.desktopParts) singles.add(record.model);
  if (record.cleanupReview && !record.cleanupReview.parts) singles.add(record.cleanupReview.model);
  const entries = Object.entries(record.modelIntegrity ?? {});
  if (entries.length !== singles.size || entries.some(([name, integrity]) =>
    !singles.has(name) || !modelIntegrity(integrity))) {
    throw new Error('Invalid Places repository model integrity');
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
    if (review.parts !== undefined && !modelParts(review.parts)) {
      throw new Error('Invalid Places cleanup review parts');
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
  validateRepositoryAssets(record);
  if ('shell_mm' in walk || 'object_blocks' in walk) validateMovableFloor(walk, objects);
  if (![spawn?.local_e, spawn?.local_n, spawn?.yaw_deg].every(Number.isFinite)
      || !Number.isFinite(walkGrid(walk, { spawn }).walkHeight(spawn.local_e, spawn.local_n))) {
    throw new Error('The place entry is outside the walkable floor');
  }
  return record;
}
