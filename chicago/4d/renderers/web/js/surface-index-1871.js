/**
 * T-4009. Store a ribbon's basis once, as doubles, and the cells' lists of
 * offsets in one Uint32Array. A walk over a road must still give feet and
 * wheels two different heights, with their original edge tolerances.
 */
export function surfaceIndex(surfaces, cellM, roadsOnly = false) {
  if (!Number.isFinite(cellM) || cellM <= 0) throw Error('1871 context: invalid floor index cell size');
  const input = roadsOnly ? surfaces.filter(s => s?.kind === 'road' && Array.isArray(s.a) && Array.isArray(s.b)
    && s.width_m > 0 && Number.isFinite(s.y)) : surfaces;
  const stride = roadsOnly ? 7 : 9;
  const table = new Float64Array(input.length * stride);
  const cells = new Map();
  let count = 0;
  for (let k = 0; k < input.length; k++) {
    const surface = input[k], { a, b, width_m: width, y } = surface;
    const y1 = surface.y1 ?? y;
    if (!roadsOnly && (!Array.isArray(a) || !Array.isArray(b) || a.length !== 2 || b.length !== 2
      || ![...a, ...b, width, y, y1].every(Number.isFinite) || width <= 0)) throw Error('1871 context: invalid floor ribbon');
    const de = b[0] - a[0], dn = b[1] - a[1], length = Math.hypot(de, dn);
    if (!(length > 0)) {
      if (roadsOnly) continue;
      throw Error('1871 context: floor ribbon has no length');
    }
    const ue = de / length, un = dn / length, half = width / 2, p = k * stride;
    table.set([a[0], a[1], ue, un, length, half, y], p);
    if (!roadsOnly) {
      table[p + 7] = (y1 - y) / length; // T-3869: viaduct ramp
      table[p + 8] = surface.clear_below_m > 0 ? 1 : 0;
    }
    const ew = roadsOnly ? half : Math.abs(un) * half, ns = roadsOnly ? half : Math.abs(ue) * half;
    const e0 = Math.floor((Math.min(a[0], b[0]) - ew) / cellM), e1 = Math.floor((Math.max(a[0], b[0]) + ew) / cellM);
    const n0 = Math.floor((Math.min(a[1], b[1]) - ns) / cellM), n1 = Math.floor((Math.max(a[1], b[1]) + ns) / cellM);
    for (let i = e0; i <= e1; i++) for (let j = n0; j <= n1; j++) {
      if (roadsOnly) {
        // Avoid filling a long diagonal road's whole bounding rectangle.
        const ce = (i + .5) * cellM, cn = (j + .5) * cellM;
        const along = Math.min(length, Math.max(0, (ce - a[0]) * ue + (cn - a[1]) * un));
        if (Math.hypot(ce - (a[0] + ue * along), cn - (a[1] + un * along)) > cellM + half) continue;
      }
      const key = i + ',' + j;
      let list = cells.get(key);
      if (!list) cells.set(key, list = []);
      list.push(p);
      count++;
    }
  }
  // Preserve insertion order and the exact list for each cell. The construction
  // arrays and any temporary input (walks + steps + viaduct) can now go.
  const offsets = new Uint32Array(count + cells.size);
  let next = 0;
  for (const [key, list] of cells) {
    cells.set(key, next);
    offsets[next++] = list.length;
    offsets.set(list, next);
    next += list.length;
  }
  return heights(cells, cellM, table, offsets, roadsOnly);
}

function heights(cells, cellM, table, offsets, roadsOnly) {
  const eps = roadsOnly ? 0 : 1e-8;
  return {
    heightAt(e, n, fromY) {
      const start = cells.get(Math.floor(e / cellM) + ',' + Math.floor(n / cellM));
      if (start === undefined) return null;
      let y = null;
      const end = start + offsets[start];
      for (let i = start + 1; i <= end; i++) {
        const p = offsets[i], de = e - table[p], dn = n - table[p + 1];
        const ue = table[p + 2], un = table[p + 3], along = de * ue + dn * un, across = -de * un + dn * ue;
        if (along < -eps || along > table[p + 4] + eps || Math.abs(across) > table[p + 5] + eps) continue;
        const h = roadsOnly ? table[p + 6] : table[p + 6] + table[p + 7] * along;
        // T-3944: a walker going under the viaduct stays below its deck.
        if (!roadsOnly && table[p + 8] && Number.isFinite(fromY) && h - fromY > 1.2) continue;
        if (y === null || h > y) y = h;
      }
      return y;
    },
    clear() { cells.clear(); table = offsets = null; },
    get cells() { return cells.size; },
  };
}
