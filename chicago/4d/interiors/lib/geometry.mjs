// Plane geometry for interior plans. Points are [x, z] in a building's footprint frame
// (docs/INTERIORS.md): x across the width (+X), z from the front wall (-depth/2) to the back.
// Pure functions, no dependencies, so the same code runs in node, a worker and the browser.

export const EPS = 1e-6;

export function signedArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % poly.length];
    s += x0 * z1 - x1 * z0;
  }
  return s / 2;
}

export const area = (poly) => Math.abs(signedArea(poly));

function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }

/** True when p lies on segment ab, within tol metres. */
export function onSegment(p, a, b, tol = 1e-3) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < EPS) return Math.hypot(p[0] - a[0], p[1] - a[1]) <= tol;
  const d = Math.abs(cross(a, b, p)) / len;
  if (d > tol) return false;
  const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (len * len);
  return t >= -tol / len && t <= 1 + tol / len;
}

/** Segments ab and cd cross at a single point interior to both (touching does not count). */
export function properlyCross(a, b, c, d) {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS))
      && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS));
}

export function onBoundary(p, poly, tol = 1e-3) {
  for (let i = 0; i < poly.length; i++) if (onSegment(p, poly[i], poly[(i + 1) % poly.length], tol)) return true;
  return false;
}

/** Strictly inside (a point on the boundary is not inside). */
export function strictlyInside(p, poly, tol = 1e-3) {
  if (onBoundary(p, poly, tol)) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > p[1]) !== (zj > p[1]) && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export const insideOrOn = (p, poly, tol = 1e-3) => onBoundary(p, poly, tol) || strictlyInside(p, poly, tol);

/** No two non-adjacent edges meet, and no edge has zero length. */
export function isSimple(poly) {
  const n = poly.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-3) return false;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const a = poly[i], b = poly[(i + 1) % n], c = poly[j], d = poly[(j + 1) % n];
      if (properlyCross(a, b, c, d) || onSegment(a, c, d) || onSegment(c, a, b)) return false;
    }
  }
  return Math.abs(signedArea(poly)) > EPS;
}

/** A point strictly inside a simple polygon: the centroid if it is, else a nudged edge midpoint. */
export function interiorPoint(poly) {
  let cx = 0, cz = 0;
  for (const [x, z] of poly) { cx += x; cz += z; }
  const c = [cx / poly.length, cz / poly.length];
  if (strictlyInside(c, poly)) return c;
  const ccw = signedArea(poly) > 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;   // left normal
    const s = ccw ? 0.01 : -0.01;
    const p = [(a[0] + b[0]) / 2 + nx * s, (a[1] + b[1]) / 2 + nz * s];
    if (strictlyInside(p, poly)) return p;
  }
  return c;
}

/** Ear-clipping triangulation of a simple polygon (either winding). */
export function triangulate(poly) {
  const pts = signedArea(poly) > 0 ? poly.slice() : poly.slice().reverse();
  const idx = pts.map((_, i) => i);
  const tris = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 1000) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length];
      const a = pts[i0], b = pts[i1], c = pts[i2];
      if (cross(a, b, c) <= EPS) continue;                       // reflex or flat
      const tri = [a, b, c];
      if (idx.some((j) => j !== i0 && j !== i1 && j !== i2 && insideOrOnTri(pts[j], tri))) continue;
      tris.push(tri);
      idx.splice(k, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) tris.push(idx.map((i) => pts[i]));
  return tris;
}

function insideOrOnTri(p, [a, b, c]) {
  return cross(a, b, p) >= -EPS && cross(b, c, p) >= -EPS && cross(c, a, p) >= -EPS;
}

/** Clip convex subject by convex clip (both counter-clockwise): Sutherland-Hodgman. */
function clipConvex(subject, clip) {
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const pin = cross(a, b, p) >= -EPS, qin = cross(a, b, q) >= -EPS;
      if (pin) out.push(p);
      if (pin !== qin) {
        const t = cross(a, b, p) / (cross(a, b, p) - cross(a, b, q));
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
  }
  return out;
}

/** Area two simple polygons share. */
export function sharedArea(A, B) {
  let s = 0;
  for (const ta of triangulate(A)) for (const tb of triangulate(B)) {
    const c = clipConvex(ta, tb);
    if (c.length >= 3) s += area(c);
  }
  return s;
}

/** Two simple polygons share area (sharing an edge or a corner is not overlap). */
export function overlap(A, B, minArea = 1e-4) {
  return sharedArea(A, B) > minArea;
}

/** Segment s lies along one edge of poly (collinear and within it). */
export function segmentOnEdge(s, poly, tol = 1e-3) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (onSegment(s[0], a, b, tol) && onSegment(s[1], a, b, tol)) return true;
  }
  return false;
}

/** Every vertex of inner lies inside or on outer, and they overlap. */
export function contains(outer, inner, tol = 1e-3) {
  return inner.every((p) => insideOrOn(p, outer, tol)) && strictlyInside(interiorPoint(inner), outer, tol);
}

export const length = (s) => Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]);

export const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
