/**
 * T-4609. What 1933 leaves out because nobody can see it at that distance.
 *
 * Rounds 7 and 8 gave the South Side its steps, fences, lamps and roof furniture, each in one or
 * a few whole-city draws. From the fair, a kilometre away behind the rail yards, a phone still
 * drew every one of them: a flight of steps there is under a pixel tall (measured: 240,000
 * triangles at the default arrival, docs/measurements/fair_1933_phone_cost_2026-12-24.md).
 *
 * The tools, none of which changes what a thing looks like while it is drawn:
 *  - ReachField: instanced pieces, each drawn only while its front would cover more than about
 *    2.5 x 2.5 pixels. The ones in reach are packed to the front of the instance buffers when
 *    the eye has moved, so a kind is one draw (or none), not one draw a band of the city.
 *  - nearRange: a long merged strip (rails, walks, a fence) sorted into bands from south to
 *    north, of which only the bands near the eye are drawn, by the geometry's own draw range.
 *  - FarSwap: a plainer form for a group of things that all stand in one place, from afar.
 *  - farPieces: a tile of whole buildings, of which only the pieces (a letter, a rail, a sash bar)
 *    whose front would cover a quarter of a pixel or more are drawn from afar (T-4637).
 */
import * as THREE from 'three';

/** Metres of reach for each metre of a piece's front (the square root of its area). The phone
 *  draws 780 rows over 62 degrees, about 650 pixels to a radian: 650 / 2.5 = 260. A desktop
 *  draws 800 rows at up to 1.5 pixels each. */
export const REACH_PER_M = Object.freeze({ light: 260, full: 420 });
/** ...and the most any small piece gets, so that a long fence does not reach across the city. */
export const REACH_CAP_M = Object.freeze({ light: 900, full: 1500 });
/** The eye's move that packs the instances again; the reach is padded by it. */
export const STEP_M = 20;

/** How far a front `w` metres wide and `h` high is worth drawing. */
export function reachOf(w, h, light) {
  const k = light ? 'light' : 'full';
  return Math.min(REACH_CAP_M[k], REACH_PER_M[k] * Math.sqrt(Math.max(1e-4, w * h)));
}

/** The instances of any number of kinds, repacked round the eye. A THREE.LOD so that the renderer
 *  calls `update(camera)` as it walks the scene; it must come before its meshes in the scene
 *  (attach it to the first), or they show the last packing for one frame. */
export class ReachField extends THREE.LOD {
  constructor(name) {
    super();
    this.name = name;
    this.kinds = [];
    this.eye = new THREE.Vector3(Infinity, 0, 0);
  }
  /**
   * One kind of piece. `matrices` (16 a piece) and `colours` (3 a piece, or null) are kept here;
   * `reaches` is metres a piece. The mesh holds as many as can ever be in reach at once.
   */
  add(geometry, material, matrices, colours, reaches) {
    const total = reaches.length, order = Array.from({ length: total }, (_, i) => i);
    const z = (i) => matrices[i * 16 + 14];
    order.sort((a, b) => z(a) - z(b));
    const m = new Float32Array(total * 16), c = colours ? new Float32Array(total * 3) : null, r = new Float32Array(total);
    order.forEach((i, j) => {
      m.set(matrices.subarray(i * 16, i * 16 + 16), j * 16);
      if (c) c.set(colours.subarray(i * 3, i * 3 + 3), j * 3);
      r[j] = reaches[i] + STEP_M;
    });
    // No eye can have more in reach than the fullest stretch of the city from south to north.
    let most = 0;
    const widest = r.reduce((a, b) => Math.max(a, b), 0);
    if (total) {
      const B = 50, z0 = m[14], bands = Math.floor((m[(total - 1) * 16 + 14] - z0) / B) + 1, diff = new Int32Array(bands + 1);
      for (let i = 0; i < total; i++) {
        const a = Math.max(0, Math.floor((m[i * 16 + 14] - r[i] - z0) / B)), b = Math.min(bands - 1, Math.floor((m[i * 16 + 14] + r[i] - z0) / B));
        diff[a]++; diff[b + 1]--;
      }
      for (let k = 0, n = 0; k < bands; k++) { n += diff[k]; most = Math.max(most, n); }
    }
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, most));
    mesh.count = most;
    mesh.instanceMatrix.array.set(m.subarray(0, most * 16));
    if (c) mesh.instanceColor = new THREE.InstancedBufferAttribute(c.slice(0, Math.max(1, most) * 3), 3);
    for (const a of [mesh.instanceMatrix, mesh.instanceColor]) a?.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); // it goes with the eye
    mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5));
    mesh.frustumCulled = false;
    this.kinds.push({ mesh, m, c, r, widest, total });
    return mesh;
  }
  update(camera) {
    const v = ReachField.v.setFromMatrixPosition(camera.matrixWorld);
    if (v.distanceToSquared(this.eye) < STEP_M * STEP_M) return;
    this.eye.copy(v);
    this.pack(v);
  }
  pack({ x, y, z }) {
    for (const { mesh, m, c, r, widest, total } of this.kinds) {
      const to = mesh.instanceMatrix.array, tint = mesh.instanceColor?.array;
      // The pieces run from north to south: start at the first that could be in reach.
      let lo = 0, hi = total;
      while (lo < hi) { const k = (lo + hi) >> 1; if (m[k * 16 + 14] < z - widest) lo = k + 1; else hi = k; }
      let n = 0;
      for (let i = lo; i < total; i++) {
        const at = i * 16, dz = m[at + 14] - z;
        if (dz > widest) break;
        const dx = m[at + 12] - x, dy = m[at + 13] - y;
        if (dx * dx + dy * dy + dz * dz >= r[i] * r[i]) continue;
        for (let k = 0; k < 16; k++) to[n * 16 + k] = m[at + k];
        if (tint) for (let k = 0; k < 3; k++) tint[n * 3 + k] = c[i * 3 + k];
        n++;
      }
      mesh.count = n;
      if (!n) continue;
      for (const [a, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) {
        if (!a) continue;
        a.clearUpdateRanges(); a.addUpdateRange(0, n * size); a.needsUpdate = true;
      }
    }
  }
}
ReachField.v = new THREE.Vector3();

/** Draw `mesh` (instanced, in one place) with a plainer geometry and material once the eye is
 *  `from` metres past its edge. Attach it to the mesh, or to one before it in the scene. */
export class FarSwap extends THREE.LOD {
  constructor(mesh, { geometry, material = mesh.material, from }) {
    super();
    this.mesh = mesh; this.from = from;
    this.near = [mesh.geometry, mesh.material]; this.far = [geometry, material];
    // Whichever is on the mesh when the city goes, both go.
    this.near[1].addEventListener('dispose', () => { this.near[0].dispose(); geometry.dispose(); });
    material.addEventListener('dispose', () => { this.near[0].dispose(); this.near[1].dispose(); });
  }
  update(camera) {
    const { mesh } = this, eye = FarSwap.v.setFromMatrixPosition(camera.matrixWorld);
    if (!mesh.boundingSphere) mesh.computeBoundingSphere();
    const middle = FarSwap.w.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
    [mesh.geometry, mesh.material] = middle.distanceTo(eye) - mesh.boundingSphere.radius > this.from ? this.far : this.near;
  }
}
FarSwap.v = new THREE.Vector3(); FarSwap.w = new THREE.Vector3();

/**
 * Draw only the part of a merged strip that lies within `reach` metres of the eye. Its triangles
 * (or line segments) are sorted into `band` metre bands by northing; before each draw the range
 * from the first band in reach to the last is set. `perAltitude` lengthens the reach for each
 * metre the eye stands above the strip: seen from the air a strip on the ground shows farther
 * off. `shadow` is the reach in the sun's pass (null: the sun draws the whole strip, as before).
 */
export function nearRange(mesh, reach, { band = 100, perAltitude = 0, shadow = null } = {}) {
  const g = mesh.geometry, p = g.attributes.position, step = mesh.isLineSegments ? 2 : 3;
  const index = g.index, corner = (i) => index ? index.getX(i) : i;
  const count = Math.floor((index ? index.count : p.count) / step);
  if (!count) return mesh;
  let north = Infinity;
  const mid = new Float32Array(count);
  for (let t = 0; t < count; t++) {
    let z = 0;
    for (let k = 0; k < step; k++) z += p.getZ(corner(t * step + k));
    mid[t] = z / step;
    north = Math.min(north, mid[t]); // (read back at the array's own precision: no triangle before band 0)
  }
  const order = Array.from({ length: count }, (_, t) => t);
  const key = (t) => Math.floor((mid[t] - north) / band);
  order.sort((a, b) => key(a) - key(b) || a - b);
  const reorder = (attribute, size) => {
    const from = attribute.array, to = new from.constructor(from.length), run = size * step;
    order.forEach((t, j) => to.set(from.subarray(t * run, (t + 1) * run), j * run));
    from.set(to);
    attribute.needsUpdate = true;
  };
  if (index) reorder(index, 1);
  else for (const a of Object.values(g.attributes)) reorder(a, a.itemSize);
  // Each band: where it starts and the box it fills.
  const bands = [];
  order.forEach((t, j) => {
    const k = key(t);
    const b = bands[k] ??= { start: j * step, end: 0, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    b.end = (j + 1) * step;
    for (let q = 0; q < step; q++) {
      const v = corner(j * step + q), x = p.getX(v), z = p.getZ(v);
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z);
    }
  });
  const full = bands.filter(Boolean);
  let y = 0;
  for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 200))) y = Math.max(y, p.getY(i));
  const eye = new THREE.Vector3();
  const set = (camera, limit) => {
    mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    const r = limit + perAltitude * Math.max(0, eye.y - y);
    let start = Infinity, end = 0;
    for (const b of full) {
      const dx = Math.max(b.x0 - eye.x, 0, eye.x - b.x1), dz = Math.max(b.z0 - eye.z, 0, eye.z - b.z1);
      if (dx * dx + dz * dz > r * r) continue;
      start = Math.min(start, b.start); end = Math.max(end, b.end);
    }
    g.setDrawRange(end ? start : 0, end ? end - start : 0);
  };
  const before = mesh.onBeforeRender, beforeShadow = mesh.onBeforeShadow, afterShadow = mesh.onAfterShadow;
  mesh.onBeforeRender = function (renderer, scene, camera, ...rest) { before.call(this, renderer, scene, camera, ...rest); set(camera, reach); };
  mesh.onBeforeShadow = function (renderer, object, camera, ...rest) {
    beforeShadow.call(this, renderer, object, camera, ...rest);
    if (shadow == null) g.setDrawRange(0, Infinity); else set(camera, shadow);
  };
  mesh.onAfterShadow = function (...args) { afterShadow.apply(this, args); g.setDrawRange(0, Infinity); };
  mesh.userData.nearRange = { bands: full, reach, shadow, perAltitude };
  return mesh;
}

/** From here on a tile is drawn by its larger pieces, and a piece whose front would be under half
 *  a pixel by half a pixel (its square root, so a thin rail counts by its area) is left out. */
export const PIECES_FROM_M = 300;
export const PIECE_PX = .5;

/** The pieces of an unindexed mesh, in the order they were built: a run of triangles each of which
 *  shares a corner with one of the four before it. A dome or a long wall laid as one strip is one
 *  piece, whatever its triangles' size. `size` is the square root of the piece's front. */
function piecesOf(P, count) {
  const start = [], size = [], near = .004, back = 4 * 9;
  let x0, x1, y0, y1, z0, z1;
  const close = () => {
    const a = x1 - x0, b = y1 - y0, c = z1 - z0, least = Math.min(a, b, c);
    size.push(Math.sqrt(least === a ? b * c : least === b ? a * c : a * b));
  };
  for (let t = 0; t < count; t++) {
    const at = t * 9, first = start.length ? Math.max(start[start.length - 1] * 9, at - back) : at;
    let joined = false;
    for (let q = at - 3; q >= first && !joined; q -= 3) {
      const x = P[q], y = P[q + 1], z = P[q + 2];
      for (let v = at; v < at + 9; v += 3) {
        if (Math.abs(P[v] - x) < near && Math.abs(P[v + 2] - z) < near && Math.abs(P[v + 1] - y) < near) { joined = true; break; }
      }
    }
    if (!joined) {
      if (t) close();
      start.push(t);
      x0 = y0 = z0 = Infinity; x1 = y1 = z1 = -Infinity;
    }
    for (let v = at; v < at + 9; v += 3) {
      const x = P[v], y = P[v + 1], z = P[v + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
  }
  if (count) close();
  return { start, size };
}

/**
 * T-4637. Draw a large still mesh by its larger pieces once the eye is PIECES_FROM_M from its box.
 * The pieces are listed largest first in an index of their own, and the count drawn falls as the
 * eye goes farther. The index is on the geometry only while the view's own pass draws it, so a tap,
 * the sun's pass and anything that counts triangles see the mesh as it was built.
 * Returns whether it was worth doing.
 */
export function farPieces(mesh, { from = PIECES_FROM_M, px = PIECE_PX, light = false } = {}) {
  const g = mesh.geometry, p = g?.attributes.position, material = mesh.material;
  if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isBatchedMesh || mesh.isSkinnedMesh || mesh.userData.nearRange || mesh.userData.farPieces) return false;
  if (!p?.array || p.isInterleavedBufferAttribute || g.index || g.groups.length || Array.isArray(material) || material.transparent) return false;
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  const count = Math.floor(p.count / 3);
  const { start, size } = piecesOf(p.array, count);
  const least = from * px / (light ? 650 : 1100); // pixels to a radian (REACH_PER_M above)
  const kept = size.map((_, i) => i).filter((i) => size[i] >= least).sort((a, b) => size[b] - size[a] || a - b);
  const last = (i) => (start[i + 1] ?? count);
  // What a phone draws from 1 km: worth an index only if a fifth or more of the mesh goes.
  const far = kept.reduce((n, i) => n + (size[i] >= 1000 * px / 650 ? last(i) - start[i] : 0), 0);
  if (far > count * .8) return false;
  const total = kept.reduce((n, i) => n + last(i) - start[i], 0);
  let list = new (p.count > 65535 ? Uint32Array : Uint16Array)(total * 3), sizes = new Float32Array(kept.length), ends = new Uint32Array(kept.length);
  let n = 0;
  kept.forEach((i, j) => {
    for (let v = start[i] * 3; v < last(i) * 3; v++) list[n++] = v;
    sizes[j] = size[i]; ends[j] = n;
  });
  const index = new THREE.BufferAttribute(list, 1);
  list = null; // the hooks below live as long as the mesh, and keep what this function names
  // The page's copy is only for the upload (a lost context reloads the page: upload-release.js).
  if (light) index.onUpload(function drop() { this.array = new this.array.constructor(0); });
  if (!g.boundingBox) g.computeBoundingBox();
  let whole = null, corners = p.count; // what the mesh draws by near to: its corners in order, or an index
  const box = g.boundingBox.clone(), eye = new THREE.Vector3(), buffer = new THREE.Vector2();
  const before = mesh.onBeforeRender, after = mesh.onAfterRender;
  mesh.onBeforeRender = function (renderer, scene, camera, ...rest) {
    before.call(this, renderer, scene, camera, ...rest);
    if (g.index !== whole || g.attributes.position.count !== corners) return; // built again since
    this.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    const d = box.distanceToPoint(eye);
    if (d < from || !camera.isPerspectiveCamera || farPieces.off) return;
    const rows = renderer ? renderer.getDrawingBufferSize(buffer).y : 780;
    const smallest = d * px / (rows * camera.projectionMatrix.elements[5] / 2);
    let lo = 0, hi = sizes.length;
    while (lo < hi) { const k = (lo + hi) >> 1; if (sizes[k] >= smallest) lo = k + 1; else hi = k; }
    g.index = index;
    g.setDrawRange(0, lo ? ends[lo - 1] : 0);
  };
  mesh.onAfterRender = function (...args) {
    if (g.index === index) { g.index = whole; g.setDrawRange(0, Infinity); }
    after.apply(this, args);
  };
  // three frees the buffers it finds on the geometry when it goes: its index, and every attribute.
  g.addEventListener('dispose', () => { if (whole) g.setAttribute(`far${mesh.id}`, index); else g.index = index; });
  // The mesh's corners have been shared (compact-city-1933.js): `to` is the new corner of each old one.
  const rebase = (to) => {
    for (let i = 0; i < index.array.length; i++) index.array[i] = to[index.array[i]];
    whole = g.index; corners = g.attributes.position.count;
    if (corners <= 65535 && index.array instanceof Uint32Array) index.array = Uint16Array.from(index.array);
  };
  Object.defineProperty(mesh.userData, 'farPieces', { value: { index, sizes, ends, rebase } }); // (never cloned)
  return true;
}

/** Set to draw every tile whole again (to compare the two pictures in one page). */
farPieces.off = false;

/** Every mesh of the 1933 city that is worth it, once the city is built. */
export function farCity(meshes, light) {
  let n = 0;
  for (const mesh of meshes) {
    const at = mesh.geometry?.attributes.position;
    if (at && at.count >= 9000 && farPieces(mesh, { light })) n++;
  }
  return n;
}
