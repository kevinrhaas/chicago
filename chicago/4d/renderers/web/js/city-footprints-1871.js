// T-4009. The street map needs the exact four corners of every building.
// Collision, doors and sound usually need only the ones nearest the walker.
export class CityPlacement {
  #outline = null;

  constructor(row, t, e, n, w, d, h, base, bearing, id, district) {
    const radians = -bearing * Math.PI / 180;
    this.row = row; this.t = t;
    this.e = e; this.n = n; this.w = w; this.d = d; this.h = h;
    this.base = base; this.bearing = bearing;
    this.cos = Math.cos(radians); this.sin = Math.sin(radians);
    this.radius = Math.hypot(w, d) / 2;
    this.id = id; this.district = district;
    this.wall = Array.isArray(row) ? null : row.wall ?? null;
    this.frKey = null;
  }

  // Keep the same array for every caller once the city is live. In particular,
  // the walker compares the outline it used for a hit with the building's own.
  get pts() { return this.#outline ??= this.corners(); }

  corners() {
    if (this.#outline) return this.#outline;
    const { e, n, w, d, cos, sin } = this;
    return [[-w/2, -d/2], [w/2, -d/2], [w/2, d/2], [-w/2, d/2]]
      .map(([x, z]) => [e + cos*x + sin*z, n + sin*x - cos*z]);
  }

  // Only at the end of construction, before disclosing the city to consumers.
  releaseBuildOutline() { this.#outline = null; }
}

// Each consecutive group holds [eMin,nMin,eMax,nMax] and four [e,n] vertices, in single floats
// (T-4009: within a millimetre anywhere in the city, for a map drawn at metres to the pixel).
const STRIDE = 12;
export function mapFootprints(tiles, compact, count) {
  const result = compact ? new Float32Array(count * STRIDE) : [];
  let p = 0;
  for (const tile of tiles.values()) for (const rows of tile.sets.values()) for (const row of rows) {
    if (row.isTree) continue;
    if (!compact) { result.push(row.pts); continue; }
    // Use an existing outline if there is one. Drawing the map must not fill
    // every placement's cache with arrays that would then live for the walk.
    result[p] = result[p + 1] = Infinity;
    result[p + 2] = result[p + 3] = -Infinity;
    let k = p + 4;
    for (const [e, n] of row.corners()) {
      if (e < result[p]) result[p] = e;
      if (n < result[p + 1]) result[p + 1] = n;
      if (e > result[p + 2]) result[p + 2] = e;
      if (n > result[p + 3]) result[p + 3] = n;
      result[k++] = e; result[k++] = n;
    }
    p += STRIDE;
  }
  return result;
}

// Cull once for both fill and stroke. Keep the original order and path breaks,
// including a partly filled last path, exactly as for the polygon map.
export function compactHousePaths(data, view, dest, toPx, perPath) {
  const shown = view ? [] : null;
  if (view) for (let p = 0; p < data.length; p += STRIDE) {
    if (data[p + 2] < view.eMin || data[p] > view.eMax || data[p + 3] < view.nMin || data[p + 1] > view.nMax) continue;
    shown.push(p);
  }
  const count = shown ? shown.length : data.length / STRIDE;
  return paint => {
    for (let start = 0; start < count; start += perPath) {
      dest.beginPath();
      for (let i = start; i < Math.min(start + perPath, count); i++) {
        const p = shown ? shown[i] : i * STRIDE;
        for (let k = p + 4; k < p + STRIDE; k += 2) {
          const [x, y] = toPx(data[k], data[k + 1]);
          if (k === p + 4) dest.moveTo(x, y); else dest.lineTo(x, y);
        }
        dest.closePath();
      }
      paint();
    }
  };
}
