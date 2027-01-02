// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3557 (Kevin, 2026-11-12: "ride the Glessner carriage"): the brougham's curbside door
 * opens, so a visitor can step up and get in.
 *
 * The brougham GLB has no door of its own: its right door is part of the body's surfaces
 * (vehicle_body/surface_vehicle_body_*). ROOT's door study (T-2797, chicago-evidence
 * evidence/transport/T2797/, source commit 74aea12f tools/transport/brougham/door-aperture.json)
 * drew the right leaf as a convex outline in the body's side view, hung it on a rear hinge
 * at (-0.655, 0, -0.43) m and swung it -65°; its producer was never delivered. Here the
 * same outline is cut out of THIS assembly's own parse of the vehicle, once, when the row
 * asks for it (`cab_door`): every body triangle is clipped exactly against the leaf's
 * convex regions, the inside pieces become the leaf (hung on the hinge) and the rest stay
 * the body. Closed, the two together are the body as it was, triangle for triangle (the
 * cut pieces only re-tessellated); open, the doorway is clear. The step (blackened iron)
 * is never cut and stays where it is. Hinge, outline, angle and swing are engineering
 * reconstructions, as ROOT's study says of them; not catalogue hardware (L-glessner-ride-3557).
 *
 * The clipping math below is plain arrays, so a node test can run it on the real GLB.
 */
import * as THREE from 'three';

const EPS = 1e-9;

/** Counter-clockwise convex hull of 2D points (monotone chain). */
export function convexHull2(points) {
  const p = points.map(q => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) throw Error('cab door: an outline of at least three points is required');
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/**
 * The leaf's convex regions in vehicle-root metres, each a list of half-spaces
 * { n: [x, y, z], d } with inside where n·p + d >= 0. The outline (side view, [y, z]) is
 * shared; each region adds its own x and y bands (`regions: [{ x_m: [lo, hi], y_m: [lo, hi] }]`),
 * so the leaf can take the thin door skins low down without the floor's edge above them.
 */
export function doorRegions(spec) {
  const hull = convexHull2(spec.profile_yz_m);
  const planes = [];
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    // CCW in (y, z): inside is to the left of a->b. Left normal of (dy, dz) is (-dz, dy).
    const dy = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dy, dz);
    if (len < 1e-9) continue;
    const ny = -dz / len, nz = dy / len;
    planes.push({ n: [0, ny, nz], d: -(ny * a[0] + nz * a[1]) });
  }
  return spec.regions.map(r => {
    const [x0, x1] = r.x_m, [y0, y1] = r.y_m;
    if (!(x1 > x0) || !(y1 > y0)) throw Error('cab door: each region needs increasing x and y bands');
    return { planes: [...planes, { n: [1, 0, 0], d: -x0 }, { n: [-1, 0, 0], d: x1 }, { n: [0, 1, 0], d: -y0 }, { n: [0, -1, 0], d: y1 }],
      box: { min: [x0, Math.max(y0, Math.min(...hull.map(q => q[0]))), Math.min(...hull.map(q => q[1]))],
        max: [x1, Math.min(y1, Math.max(...hull.map(q => q[0]))), Math.max(...hull.map(q => q[1]))] } };
  });
}

const side = (plane, v) => plane.n[0] * v.p[0] + plane.n[1] * v.p[1] + plane.n[2] * v.p[2] + plane.d;
const lerpVertex = (a, b, t) => ({ p: a.p.map((x, k) => x + (b.p[k] - x) * t), a: a.a.map((x, k) => x + (b.a[k] - x) * t) });
/** Sutherland–Hodgman: the part of a convex polygon on one side of a plane (keep >= 0, or < 0). */
function clipPolygon(poly, plane, keepInside) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = keepInside ? side(plane, a) : -side(plane, a), db = keepInside ? side(plane, b) : -side(plane, b);
    if (da >= -EPS) out.push(a);
    if ((da >= -EPS) !== (db >= -EPS)) out.push(lerpVertex(a, b, da / (da - db)));
  }
  return out.length >= 3 ? out : null;
}
const area = poly => {
  let x = 0, y = 0, z = 0;
  for (let i = 1; i + 1 < poly.length; i++) {
    const a = poly[0].p, b = poly[i].p, c = poly[i + 1].p;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    x += u[1] * w[2] - u[2] * w[1]; y += u[2] * w[0] - u[0] * w[2]; z += u[0] * w[1] - u[1] * w[0];
  }
  return Math.hypot(x, y, z) / 2;
};
/** The pieces of `poly` inside a convex region, and the pieces outside it (each convex). */
function splitByRegion(poly, region) {
  const outside = [];
  let rest = poly;
  for (const plane of region.planes) {
    const out = clipPolygon(rest, plane, false);
    if (out && area(out) > 1e-12) outside.push(out);
    rest = clipPolygon(rest, plane, true);
    if (!rest) break;
  }
  return { inside: rest && area(rest) > 1e-12 ? rest : null, outside };
}
const boxHits = (box, tri) => [0, 1, 2].every(k => Math.max(tri[0][k], tri[1][k], tri[2][k]) >= box.min[k] - EPS
  && Math.min(tri[0][k], tri[1][k], tri[2][k]) <= box.max[k] + EPS);

/**
 * Split one triangle mesh. `position` is Float32Array (xyz per vertex, vehicle-root metres);
 * `attributes` is { name: { array, itemSize } } of every other vertex stream (interpolated
 * linearly; `normal` and the xyz of `tangent` renormalised); `index` the triangle list.
 * Returns { body, leaf }: each { position, attributes, index } (the body keeps every original
 * vertex and untouched triangle; cut pieces are new vertices), and the areas for a check.
 */
export function splitMesh({ position, attributes = {}, index }, regions) {
  const names = Object.keys(attributes);
  const count = position.length / 3;
  const tri = index ?? Uint32Array.from({ length: count }, (_, i) => i);
  const vertex = i => {
    const a = [];
    for (const name of names) { const { array, itemSize } = attributes[name]; for (let k = 0; k < itemSize; k++) a.push(array[i * itemSize + k]); }
    return { p: [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]], a };
  };
  const kept = [], cutBody = [], leaf = [];
  let areaIn = 0, areaBody = 0, areaLeaf = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const ids = [tri[t], tri[t + 1], tri[t + 2]];
    const corners = ids.map(i => [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]]);
    if (!regions.some(r => boxHits(r.box, corners))) { kept.push(...ids); continue; }
    // A triangle wholly beyond one plane of every region is the body's, untouched.
    const beyond = r => r.planes.some(pl => corners.every(c => pl.n[0] * c[0] + pl.n[1] * c[1] + pl.n[2] * c[2] + pl.d < -EPS));
    if (regions.every(beyond)) { kept.push(...ids); continue; }
    const poly = ids.map(vertex);
    const a0 = area(poly); areaIn += a0;
    let pieces = [poly];
    for (const region of regions) {
      const next = [];
      for (const piece of pieces) {
        const { inside, outside } = splitByRegion(piece, region);
        if (inside) leaf.push(inside);
        next.push(...outside);
      }
      pieces = next;
    }
    cutBody.push(...pieces);
  }
  for (const p of cutBody) areaBody += area(p);
  for (const p of leaf) areaLeaf += area(p);
  const sizes = names.map(n => attributes[n].itemSize);
  const pack = (polys, base, appendTo = null) => {
    const verts = [], idx = [];
    let n = base;
    for (const poly of polys) {
      const start = n;
      for (const v of poly) { verts.push(v); n++; }
      for (let i = 1; i + 1 < poly.length; i++) idx.push(start, start + i, start + i + 1);
    }
    const pos = new Float32Array((appendTo ? count : 0) * 3 + verts.length * 3);
    if (appendTo) pos.set(position);
    const off = appendTo ? count : 0;
    verts.forEach((v, i) => pos.set(v.p, (off + i) * 3));
    const attrs = {};
    names.forEach((name, j) => {
      const size = sizes[j], src = attributes[name].array, Kind = src.constructor === Float64Array ? Float64Array : Float32Array;
      const arr = new Kind((off + verts.length) * size);
      if (appendTo) arr.set(src);
      let at = 0; for (let q = 0; q < j; q++) at += sizes[q];
      verts.forEach((v, i) => { for (let k = 0; k < size; k++) arr[(off + i) * size + k] = v.a[at + k]; });
      if (name === 'normal' || name === 'tangent') for (let i = off; i < off + verts.length; i++) {
        const l = Math.hypot(arr[i * size], arr[i * size + 1], arr[i * size + 2]) || 1;
        for (let k = 0; k < 3; k++) arr[i * size + k] /= l;
      }
      attrs[name] = { array: arr, itemSize: size };
    });
    return { position: pos, attributes: attrs, index: idx };
  };
  const body = pack(cutBody, count, true);
  body.index = Uint32Array.from([...kept, ...body.index]);
  const leafMesh = pack(leaf, 0, false);
  leafMesh.index = Uint32Array.from(leafMesh.index);
  return { body, leaf: leafMesh, cut: { triangles_read: tri.length / 3, kept: kept.length / 3,
    body_pieces: cutBody.length, leaf_pieces: leaf.length, area_cut_m2: areaIn, area_body_m2: areaBody, area_leaf_m2: areaLeaf } };
}

/** The door's eased swing: fraction 0 shut .. 1 open, `duration_s` either way. */
export function doorSwing({ duration_s = 1.6 } = {}) {
  let fraction = 0, target = 0;
  return {
    get fraction() { return fraction; },
    get state() { return fraction === target ? (target ? 'open' : 'shut') : target ? 'opening' : 'closing'; },
    open() { target = 1; }, close() { target = 0; },
    set(f) { fraction = target = Math.max(0, Math.min(1, f)); },
    update(dt, { reducedMotion = false } = {}) {
      if (!(dt >= 0)) return fraction;
      if (reducedMotion) fraction = target;
      else fraction = target > fraction ? Math.min(target, fraction + dt / duration_s) : Math.max(target, fraction - dt / duration_s);
      return fraction;
    },
  };
}
const ease = f => f * f * (3 - 2 * f);

/** A mesh's triangles in the vehicle's frame, as splitMesh reads them (positions, every other
 * non-interleaved stream with normals turned into that frame, the index), and the matrices back
 * to the mesh's own frame; null for a mesh with no plain position stream. */
function meshArrays(mesh, toVehicle) {
  const g = mesh.geometry, pos = g.getAttribute('position');
  if (!pos || pos.isInterleavedBufferAttribute) return null;
  const toLocal = new THREE.Matrix4().multiplyMatrices(toVehicle, mesh.matrixWorld);
  const back = toLocal.clone().invert(), normalBack = new THREE.Matrix3().getNormalMatrix(back);
  const normalTo = new THREE.Matrix3().getNormalMatrix(toLocal);
  const v = new THREE.Vector3();
  const position = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(toLocal); position.set([v.x, v.y, v.z], i * 3); }
  const attributes = {};
  for (const [name, attr] of Object.entries(g.attributes)) {
    if (name === 'position' || attr.isInterleavedBufferAttribute) continue;
    const array = new Float32Array(attr.count * attr.itemSize);
    for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) array[i * attr.itemSize + k] = attr.getComponent(i, k);
    if (name === 'normal') for (let i = 0; i < attr.count; i++) {
      v.fromArray(array, i * 3).applyMatrix3(normalTo).normalize(); v.toArray(array, i * 3);
    }
    attributes[name] = { array, itemSize: attr.itemSize, normalized: attr.normalized };
  }
  return { position, attributes, index: g.index ? Uint32Array.from(g.index.array) : null, back, normalBack };
}

/** A BufferGeometry from splitMesh's { position, attributes, index }, its positions and normals
 * turned back into a mesh's own frame when `frame` (meshArrays' answer) is given. */
function partGeometry(part, frame) {
  const v = new THREE.Vector3();
  const out = new THREE.BufferGeometry();
  const p = part.position.slice();
  if (frame) for (let i = 0; i < p.length; i += 3) { v.fromArray(p, i).applyMatrix4(frame.back); v.toArray(p, i); }
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  for (const [name, a] of Object.entries(part.attributes)) {
    const arr = Float32Array.from(a.array);
    if (frame && name === 'normal') for (let i = 0; i < arr.length; i += 3) { v.fromArray(arr, i).applyMatrix3(frame.normalBack).normalize(); v.toArray(arr, i); }
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  out.setIndex(new THREE.BufferAttribute(part.index instanceof Uint32Array ? part.index : Uint32Array.from(part.index), 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

/**
 * Cut the door out of a loaded brougham (`vehicle`, its GLB scene, before anything else
 * patches or batches it) per the row's `cab_door`, and hang it. Returns the door:
 * open()/close() (Promises resolved when it stands open/shut), update(dt), fraction, state,
 * angle_deg, leaf (the Group), cut (the counts, for a test), dispose().
 */
export function createCabDoor(vehicle, spec) {
  if (!vehicle?.getObjectByName || !spec || !Array.isArray(spec.hinge_local_m) || !Number.isFinite(spec.open_deg)
    || !Array.isArray(spec.profile_yz_m) || !Array.isArray(spec.regions)) throw Error('cab door: a vehicle and its door outline, hinge and swing are required');
  const regions = doorRegions(spec);
  const bodyNode = vehicle.getObjectByName(spec.body_node ?? 'vehicle_body');
  if (!bodyNode) throw Error('cab door: the vehicle body node is missing');
  const skip = new RegExp(spec.uncut_materials ?? 'iron');
  vehicle.updateMatrixWorld(true);
  const toVehicle = new THREE.Matrix4().copy(vehicle.matrixWorld).invert();
  const pivot = new THREE.Group(); pivot.name = 'cab_door_right';
  pivot.position.fromArray(spec.hinge_local_m);
  const hung = new THREE.Group(); hung.name = 'cab_door_leaf';
  hung.position.set(-spec.hinge_local_m[0], -spec.hinge_local_m[1], -spec.hinge_local_m[2]);
  pivot.add(hung);
  const owned = [], cut = { meshes: 0, leaf_triangles: 0, body_triangles: 0, area_cut_m2: 0, area_body_m2: 0, area_leaf_m2: 0 };
  const meshes = [];
  bodyNode.traverse(node => { if (node.isMesh && !node.isSkinnedMesh) meshes.push(node); });
  for (const mesh of meshes) {
    if (Array.isArray(mesh.material) || skip.test(mesh.material?.name ?? '')) continue;
    const read = meshArrays(mesh, toVehicle);
    if (!read) continue;
    const { position, attributes, index } = read;
    const split = splitMesh({ position, attributes, index }, regions);
    if (!split.leaf.index.length) continue;
    const make = (part, local) => partGeometry(part, local ? read : null);
    const old = mesh.geometry;
    mesh.geometry = make(split.body, true);
    old.dispose();
    const leafMesh = new THREE.Mesh(make(split.leaf, false), mesh.material);
    leafMesh.name = `${mesh.name}:door`;
    leafMesh.castShadow = mesh.castShadow; leafMesh.receiveShadow = mesh.receiveShadow;
    hung.add(leafMesh);
    owned.push(leafMesh.geometry);
    cut.meshes++; cut.leaf_triangles += split.leaf.index.length / 3; cut.body_triangles += split.body.index.length / 3;
    cut.area_cut_m2 += split.cut.area_cut_m2; cut.area_body_m2 += split.cut.area_body_m2; cut.area_leaf_m2 += split.cut.area_leaf_m2;
  }
  if (!cut.meshes) throw Error('cab door: nothing of the body lies inside the door outline');
  // The pivot hangs from the vehicle root, in the frame the outline was drawn in.
  vehicle.add(pivot);
  const swing = doorSwing({ duration_s: spec.duration_s ?? 1.6 });
  const waiting = [];
  const settle = () => {
    for (let i = waiting.length - 1; i >= 0; i--) {
      const w = waiting[i];
      if (swing.state === w.want) { waiting.splice(i, 1); w.resolve(true); }
    }
  };
  const pose = () => { pivot.rotation.y = ease(swing.fraction) * spec.open_deg * Math.PI / 180; pivot.updateMatrixWorld(true); };
  let disposed = false;
  const door = {
    leaf: pivot, cut, spec,
    get fraction() { return swing.fraction; },
    get state() { return swing.state; },
    get angle_deg() { return ease(swing.fraction) * spec.open_deg; },
    open() { swing.open(); return new Promise(resolve => { waiting.push({ want: 'open', resolve }); settle(); }); },
    close() { swing.close(); return new Promise(resolve => { waiting.push({ want: 'shut', resolve }); settle(); }); },
    set(f) { swing.set(f); pose(); settle(); },
    update(dt, options) { if (disposed) return; swing.update(dt, options); pose(); settle(); },
    dispose() {
      if (disposed) return;
      disposed = true; pivot.removeFromParent();
      for (const g of owned) g.dispose();
      for (const w of waiting.splice(0)) w.resolve(false);
    },
  };
  pose();
  return door;
}

/**
 * T-4311 (the Brougham's corners, T-3553 P7: "Inside the Brougham the back corners show
 * through to the outside"). The coach body is one painted shell drawn from outside only, so
 * from the cab seat its back wall, above the squab and into the corners, is the far side of the
 * shell and is culled: the street shows through. Each opaque body material (the door leaf's
 * too) is drawn from both sides, so the inside of the shell is seen from the seat. The
 * materials are this assembly's own (its own parse, and coachwork.js's own copies), so they are
 * changed in place, keeping any shader patch on them; glass is left as it is.
 *
 * T-4311 round 9 (the independent review of dev, riders/glessner-brougham-passenger-*: "the
 * door window is solid black so the passenger can't be seen, and a bright seam line crosses the
 * cab body"; round 8 left "the Brougham interior shows the outside paint colour"). With the
 * row's `cab_inside` (data/transport/driven/loops.json) three more things are done:
 *
 *  - the glazing: the dark panel in each rear quarter, beside the seat (brougham-v20's
 *    `unidentified_dark_quarter_surface_reconstruction`, an opaque appearance study that left
 *    glass, curtain or lining undecided: tools/transport/brougham/rear-quarter.json), is glazed
 *    with the coach's own cabin glass (the door and front lights' material, thin and blended
 *    after glass.js plainTransmissiveGlass), and the cab's inner wall behind it is cut away
 *    within the quarter's own outline above the waist, so the quarter is a window: the seated
 *    passenger is seen through it from the walk, and the street from the seat;
 *  - the lining: the lacquered shell's faces that look into the cab (inside the glazing line,
 *    facing the cab's middle) are drawn in the row's lining cloth instead of the outside paint,
 *    and the shell's outside faces are drawn in the same cloth from behind (a back-face copy
 *    in place of round 8's both-sides paint), so from the seat no panel shows the paint;
 *  - the waist: the body's waist rail is a flat, upward-facing cap the full thickness of the
 *    wall (26 mm, at sill_y_m), running under every window. Seen from the walk at a glancing
 *    angle its clearcoat mirrors the bright sky by the horizon (Schlick ~0.4 at 79 degrees), so
 *    it drew as a hard white hairline across the body. Its part inside the glazing line is the
 *    inner sill (lining cloth, matte); its outer edge, outside the glass, is shaded with its
 *    normals turned outward by bevel_deg instead of a knife-edge mirror. Round 11: at 45 degrees
 *    (a moulding's) the normals swept from out to up across that edge and the panel's top row, so
 *    some sliver of it caught the sun on the clear coat at any sun height, a one-pixel white line
 *    under the quarter (Kevin's MacBook, 27 December); at 95, the default, it is shaded as the
 *    panel face below it. The lining is buttoned cloth in the cab's enclosed light (liningCloth).
 *
 * Positions are read in the vehicle's frame (as createCabDoor reads them), so it works on the
 * door leaf too, shut. Returns { materials, linings, glazed, opened_m2, unoutlined, dispose }; dispose puts
 * every geometry, material and side back and frees what it made.
 */
export function showCabInside(scene, inside = null, match = /^surface_vehicle_body/) {
  if (inside instanceof RegExp) { match = inside; inside = null; }
  const restore = new Map(), geometries = [], materialsBack = [], made = [], linings = [], glassBack = [], facesBack = [], closed = [];
  const done = new Set(), unmarked = [];
  let glazed = 0, opened = 0;
  const meshes = [];
  scene?.traverse?.(node => {
    if (node.isMesh && !node.isSkinnedMesh && !Array.isArray(node.material) && node.material && match.test(node.name)) meshes.push(node);
  });
  const lacquer = inside ? new RegExp(inside.lining_of ?? 'lacquer') : null;
  if (inside) {
    const S = cabInsideSpec(inside);
    scene.updateMatrixWorld(true);
    const toVehicle = new THREE.Matrix4().copy(scene.matrixWorld).invert();
    // T-4311 round 10: the quarters take their own copy of the cabin glass, drawn from outside
    // only (their faces all look outward). Seen past the passenger from the walk, the far
    // quarter's pane was a second blended white layer with the sky mirrored on its inner face,
    // and the street behind him read as a flat pale panel; now one pane lies on that line.
    const cabin = meshes.find(m => /cabin_glass/.test(m.material.name))?.material ?? null;
    const glass = cabin ? cabin.clone() : null;
    if (glass) { glass.name = `${cabin.name}:quarter`; glass.side = THREE.FrontSide; made.push(glass); }
    const quarters = meshes.filter(m => new RegExp(S.quarter_of).test(m.material.name));
    // The quarter's own outline, each side's, in the side view (y, z), and the wall behind it.
    const holes = [];
    for (const q of quarters) {
      const read = meshArrays(q, toVehicle);
      if (!read) continue;
      for (const sign of [1, -1]) {
        const pts = [];
        for (let i = 0; i < read.position.length; i += 3) if (read.position[i] * sign > 0) pts.push([read.position[i + 1], read.position[i + 2]]);
        if (pts.length < 3) continue;
        const [w0, w1] = S.wall_x_m;
        holes.push(...doorRegions({ profile_yz_m: convexHull2(pts), regions: [{ x_m: sign > 0 ? [w0, w1] : [-w1, -w0], y_m: [S.sill_y_m + S.sill_clear_m, 9] }] }));
      }
      if (glass) { materialsBack.push([q, q.material]); q.material = glass; glazed++; }
    }
    // T-4311 round 12: the cab's glass drawn clear (cabGlassClear), so the lining behind it is seen.
    // It waited, off, for T-4736: the round's batch pictures (people review run 52173947603) drew
    // it with an orange band of reflection over the street-side lights (cabGlassMirror says why),
    // and a white rim round the seat's back (round 13, below).
    if (S.clear_glass) {
      for (const m of new Set(meshes.map(o => o.material).filter(m => m.transparent && /glass/.test(m.name)))) {
        glassBack.push([m, clearGlassState(m)]);
        cabGlassClear(m, S.glass_transmission);
        cabGlassMirror(m, S);
      }
      // Clear, the far quarter's pane lays no veil behind him: both its faces are drawn again.
      if (glass) glass.side = THREE.DoubleSide;
      for (const m of meshes) if (m.material.userData.cabGlass && markGlassFaces(m, toVehicle, S)) facesBack.push(m.geometry);
    }
    // T-4311 round 13: the seat's upholstery is the cab's inside too, seen only through its glass.
    // Once round 12 took the two linings out of the use outline (use-outline.js outlineMeshes draws a
    // thing's MAX_PARTS largest meshes), the upholstery (surface_vehicle_body_2, 1.17 m in bounding radius, next
    // in size) took one of the freed places among the team's parts, and its silhouette test lit the
    // rounded seat back beside Mr. Glessner with a lamp-white line down its edge and over its top
    // (the round 12 recheck, riders/glessner-brougham-passenger-streetside; not in round 11's).
    const inner = new RegExp(S.no_outline_of);
    for (const m of meshes) if (inner.test(m.material.name) && !m.userData.noUseOutline) { m.userData.noUseOutline = true; unmarked.push(m); }
    const G = S.glazing_x_m, box = { min: [-9, -9, -9], max: [9, 9, 9] };
    const outside = [{ planes: [{ n: [1, 0, 0], d: -G }], box }, { planes: [{ n: [-1, 0, 0], d: -G }], box }];
    // T-4311 round 11: each liner its own pair (the frame its pattern is laid in), one program.
    const liningPair = (frame) => {
      const front = new THREE.MeshStandardMaterial({ name: S.name, roughness: S.roughness, metalness: 0 });
      front.color.setRGB(...S.lining_rgb, THREE.LinearSRGBColorSpace);
      const behind = front.clone(); behind.side = THREE.BackSide;
      for (const m of [front, behind]) liningCloth(m, S, frame);
      made.push(front, behind);
      return [front, behind];
    };
    const bevel = S.bevel_deg * Math.PI / 180;
    for (const mesh of meshes) {
      if (!lacquer.test(mesh.material.name)) continue;
      const read = meshArrays(mesh, toVehicle);
      if (!read) continue;
      // The window: the inner wall within each quarter's outline, above the waist, cut away.
      const cut = holes.length ? splitMesh(read, holes) : { body: read, cut: { area_leaf_m2: 0 } };
      opened += cut.cut.area_leaf_m2 ?? 0;
      // Faces through the glazing line (the waist cap, the reveals) split along it.
      const at = splitMesh(cut.body, outside);
      const inner = at.body, outer = at.leaf;
      const nIn = inner.position.length / 3;
      const names = Object.keys(inner.attributes);
      const merged = { position: new Float32Array(inner.position.length + outer.position.length), attributes: {}, index: null };
      merged.position.set(inner.position); merged.position.set(outer.position, inner.position.length);
      for (const name of names) {
        const a = inner.attributes[name], b = outer.attributes[name];
        const arr = new Float32Array(a.array.length + (b?.array.length ?? 0));
        arr.set(a.array); if (b) arr.set(b.array, a.array.length);
        merged.attributes[name] = { array: arr, itemSize: a.itemSize };
      }
      const P = merged.position, N = merged.attributes.normal?.array ?? null;
      const tri = [...inner.index, ...Array.from(outer.index, i => i + nIn)];
      const facing = [], interiorIdx = [], exteriorIdx = [];
      const c = [0, 0, 0], e1 = [0, 0, 0], e2 = [0, 0, 0];
      for (let t = 0; t < tri.length; t += 3) {
        const a = tri[t] * 3, b = tri[t + 1] * 3, d = tri[t + 2] * 3;
        for (let k = 0; k < 3; k++) { c[k] = (P[a + k] + P[b + k] + P[d + k]) / 3; e1[k] = P[b + k] - P[a + k]; e2[k] = P[d + k] - P[a + k]; }
        const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const len = Math.hypot(...n) || 1; n[0] /= len; n[1] /= len; n[2] /= len;
        const outerFace = tri[t] >= nIn;
        if (!outerFace && cabInterior(S, c, n)) interiorIdx.push(tri[t], tri[t + 1], tri[t + 2]);
        else {
          exteriorIdx.push(tri[t], tri[t + 1], tri[t + 2]);
          // The waist cap's outer edge: a moulding's shading, turned outward, not a flat mirror.
          if (outerFace && N && n[1] > .9 && Math.abs(c[1] - S.sill_y_m) < S.sill_band_m) facing.push(a, b, d);
        }
      }
      if (N) for (const a of facing) {
        const sign = Math.sign(P[a]) || 1;
        N[a] = sign * Math.sin(bevel); N[a + 1] = Math.cos(bevel); N[a + 2] = 0;
      }
      // Round 11: the panel's own top row keeps vertices of its own on that edge, smoothed up
      // toward the cap in the export (up to 42 degrees), so its top band swept from out to up
      // too: any outside vertex on the waist line tilted above bevel_deg is laid at it, its
      // bearing kept (the corners curve).
      if (N) for (let a = nIn * 3; a < P.length; a += 3) {
        if (Math.abs(P[a + 1] - S.sill_y_m) >= S.sill_band_m || N[a + 1] <= Math.cos(bevel)) continue;
        const h = Math.hypot(N[a], N[a + 2]) || 1, sx = h > 1e-6 ? N[a] / h : Math.sign(P[a]) || 1, sz = h > 1e-6 ? N[a + 2] / h : 0;
        N[a] = sx * Math.sin(bevel); N[a + 1] = Math.cos(bevel); N[a + 2] = sz * Math.sin(bevel);
      }
      const exterior = partGeometry({ ...merged, index: Uint32Array.from(exteriorIdx) }, read);
      const lining = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(exterior.attributes)) lining.setAttribute(name, attr);
      lining.setIndex(new THREE.BufferAttribute(Uint32Array.from([...interiorIdx, ...exteriorIdx]), 1));
      lining.addGroup(0, interiorIdx.length, 0); lining.addGroup(interiorIdx.length, exteriorIdx.length, 1);
      lining.computeBoundingBox(); lining.computeBoundingSphere();
      geometries.push([mesh, mesh.geometry, exterior, lining]);
      mesh.geometry = exterior;
      const liner = new THREE.Mesh(lining, liningPair(read.back.clone().invert()));
      liner.name = `${mesh.name}:lining`;
      liner.castShadow = false; liner.receiveShadow = mesh.receiveShadow;
      // Round 12: the lining is the cab's inside, no edge of the coach: the use outline (use-outline.js)
      // drew its silhouette test on it, and the inner sill's crease (its normals turning from up to
      // inward) lit as a lamp-white line along every window's lower edge whenever the team was the
      // thing Interact names (the review's riders/glessner-brougham-passenger-* frames).
      liner.userData.noUseOutline = true;
      liner.userData.cabLining = { interior_triangles: interiorIdx.length / 3, exterior_triangles: exteriorIdx.length / 3, sill_faces: facing.length / 3 };
      mesh.add(liner); linings.push(liner);
      done.add(mesh.material);
    }
  }
  if (inside) closed.push(...closeCab(scene, meshes, cabInsideSpec(inside), linings[0]?.material?.[0] ?? null));
  for (const node of meshes) {
    const m = node.material;
    if (done.has(m) || restore.has(m) || m.transparent || m.visible === false || m.side === THREE.DoubleSide) continue;
    if (lacquer?.test(m.name)) continue;
    restore.set(m, m.side);
    m.side = THREE.DoubleSide; m.needsUpdate = true;
  }
  return {
    materials: restore.size + done.size, linings: linings.length, glazed, clear_glass: glassBack.length, closed: closed.map(m => m.name), opened_m2: opened,
    unoutlined: unmarked.map(m => m.name),
    dispose() {
      for (const m of unmarked.splice(0)) delete m.userData.noUseOutline;
      for (const [m, side] of restore) { m.side = side; m.needsUpdate = true; }
      restore.clear();
      for (const liner of linings.splice(0)) liner.removeFromParent();
      for (const m of closed.splice(0)) { m.removeFromParent(); m.geometry.dispose(); }
      for (const [mesh, original, exterior, lining] of geometries.splice(0)) {
        if (mesh.geometry === exterior) mesh.geometry = original;
        exterior.dispose(); lining.dispose();
      }
      for (const [m, state] of glassBack.splice(0)) restoreGlassState(m, state);
      for (const g of facesBack.splice(0)) g.deleteAttribute('cabGlassOut');
      for (const [mesh, material] of materialsBack.splice(0)) mesh.material = material;
      for (const m of made.splice(0)) m.dispose();
      done.clear();
    },
  };
}

/**
 * T-4736: what the model leaves open, closed. From the seat the street showed past the cab's own
 * edges: down behind the cushion at both back corners (the seat has no board under it), at the
 * quarters' edges (the inner wall and the pane stand 30 mm apart with nothing between), under and
 * ahead of the door lights and over the front light (the panes stand in the air, up to 90 mm
 * from the waist). Each is closed by the plain piece a coach has there:
 *
 *  - `sash`: a flat timber frame round each door light and the front light, from just inside the
 *    pane's edge out to the waist and the corner post; the door leaf's own travels with it;
 *  - `reveal`: a cloth strip round each quarter from the inner wall out to the pane;
 *  - the seat's board, inside the cushion's own thickness, its front down to the floor, and the
 *    floor's edge there.
 *
 * Read from the coach's own panes, in the vehicle's frame, both sides wound (no new shader);
 * about 400 triangles in three meshes. Reconstructed (L-glessner-ride-3557).
 */
function closeCab(scene, meshes, S, cloth) {
  scene.updateMatrixWorld(true);
  const toVehicle = new THREE.Matrix4().copy(scene.matrixWorld).invert(), v = new THREE.Vector3();
  const timber = meshes.find(m => new RegExp(S.sash_of).test(m.material.name))?.material ?? null;
  const out = [], sashes = new Map(), closings = new Map();   // the mesh each hangs on -> its corners, vehicle frame
  const quad = (to, on, a, b, c, d) => { if (!to.has(on)) to.set(on, []); to.get(on).push(a, b, c, a, c, d, a, c, b, a, d, c); };
  const ring = (to, on, inner, outer) => inner.forEach((p, i) => { const j = (i + 1) % inner.length; quad(to, on, p, inner[j], outer[j], outer[i]); });
  const points = new Map(meshes.filter(m => /glass/.test(m.material.name)).map(m => {
    const P = m.geometry.getAttribute('position'), M = new THREE.Matrix4().multiplyMatrices(toVehicle, m.matrixWorld), list = [];
    for (const i of new Set(m.geometry.index?.array ?? Array.from({ length: P.count }, (_, k) => k))) list.push(v.fromBufferAttribute(P, i).applyMatrix4(M).toArray());
    return [m, list];
  }));
  const isQuarter = m => /:quarter$/.test(m.material.name);
  const B = S.sash_m;
  if (timber && B) {
    const panes = [...points].filter(([m]) => /cabin_glass/.test(m.material.name) && !isQuarter(m));
    // A light's frame: the pane's outline drawn in a little, out to the waist, the post and the head.
    const frame = (pick, at, far) => {
      const seen = panes.map(([m, list]) => [m, list.filter(pick)]).filter(([, l]) => l.length > 2);
      if (!seen.length) return;
      const hull = convexHull2(seen.flatMap(([, l]) => l.map(at.flat)));
      const mid = hull.reduce((c, p) => [c[0] + p[0] / hull.length, c[1] + p[1] / hull.length], [0, 0]);
      const low = Math.min(...hull.map(p => p[0])), owner = seen.find(([, l]) => l.some(p => p[1] < low + 1e-3))[0];
      const inner = hull.map(p => { const d = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1; return p.map((x, k) => x - (x - mid[k]) / d * B.lap); });
      const lo = Math.min(...hull.map(p => p[1])), hi = Math.max(...hull.map(p => p[1]));
      const outer = hull.map(p => [p[0] < mid[0] ? S.sill_y_m - B.under : p[0] + B.head,
        p[1] < lo + .01 ? far[0] : p[1] > hi - .01 ? far[1] : p[1]]);
      ring(sashes, owner, inner.map(at.solid), outer.map(at.solid));
    };
    for (const s of [1, -1]) frame(p => p[0] * s > B.side_x, { flat: p => [p[1], p[2]], solid: p => [s * B.side_x, p[0], p[1]] }, B.side_z);
    frame(p => p[2] > B.front_z && Math.abs(p[0]) < B.side_x, { flat: p => [p[1], p[0]], solid: p => [p[1], p[0], B.front_z] }, B.front_x);
  }
  if (cloth) {
    const body = meshes.find(m => /lacquer/.test(m.material.name) && !/:door/.test(m.name)) ?? meshes[0];
    for (const [m, list] of points) if (isQuarter(m)) for (const s of [1, -1]) {
      const hull = convexHull2(list.filter(p => p[0] * s > 0).map(p => [Math.max(p[1], S.sill_y_m - .001), p[2]]));
      if (hull.length > 2) ring(closings, body, hull.map(p => [s * (S.wall_x_m[0] + .003), ...p]), hull.map(p => [s * S.glazing_x_m, ...p]));
    }
    // The seat's pieces are drawn from the cab only: under the coach it is as the model has it.
    // Its foot is timber, as the floor is: a corner of it shows in the notch under the door.
    const foot = [...sashes.keys()].find(m => !/:door/.test(m.name));
    const inward = (to, on, a, b, c, d) => {
      const n = new THREE.Vector3(...b).sub(v.fromArray(a)).cross(new THREE.Vector3(...c).sub(v)), seat = new THREE.Vector3(0, S.axis_y_m, 0).sub(v);
      if (!to.has(on)) to.set(on, []);
      to.get(on).push(...(n.dot(seat) > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
    };
    if (S.seat_board_m) {
      const [x, y, z0, z1] = S.seat_board_m, [fx, fy, fz, my] = S.seat_front_m;
      inward(closings, body, [-x, y, z0], [x, y, z0], [x, y, z1], [-x, y, z1]);
      inward(closings, body, [-x, y, z1], [x, y, z1], [x, my, z1], [-x, my, z1]);
      inward(closings, body, [-x, my, z1], [x, my, z1], [fx, fy, z1], [-fx, fy, z1]);
      const low = foot ? [sashes, foot] : [closings, body];
      inward(...low, [-fx, fy, z1], [fx, fy, z1], [fx, fy, fz], [-fx, fy, fz]);
      for (const s of [1, -1]) inward(...low, [s * fx, fy, z1], [s * fx, fy, fz], [s * fx, my, fz], [s * fx, my, z1]);
    }
  }
  const build = (parent, corners, material, name) => {
    const M = new THREE.Matrix4().multiplyMatrices(toVehicle, parent.matrixWorld).invert();
    const g = new THREE.BufferGeometry(), arr = new Float32Array(corners.length * 3);
    corners.forEach((p, i) => v.fromArray(p).applyMatrix4(M).toArray(arr, i * 3));
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material); mesh.name = `${parent.name}:${name}`; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.userData.noUseOutline = true; parent.add(mesh); out.push(mesh);
  };
  for (const [on, corners] of sashes) build(on, corners, timber, 'sash');
  for (const [on, corners] of closings) build(on, corners, cloth, 'closing');
  return out;
}

/**
 * T-4311 round 12 (the review of dev after round 11, riders/glessner-brougham-passenger-kerbside:
 * "the inside panels behind him are flat, untextured grey"; Kevin's MacBook, h26-panels, the same).
 * The cab's glass (glass.js plainTransmissiveGlass: the GLB's near-white transmissive glass drawn
 * alpha-blended at 0.2) was a white sheet: a fifth of whatever lit the glass's own near-white
 * colour was laid over everything seen through it, about 0.1 to 0.25 of white in linear light,
 * so the dark lining behind it (drab cloth, a few hundredths) drew as one pale grey whatever its
 * buttoning, and the passenger and street were washed. Clear glass scatters nothing: it lets
 * through about `transmission` of the light behind it and adds only what its two faces reflect
 * (Fresnel: about 4 % head-on, most of the sky at a glancing angle). So here the cab's glass has
 * no diffuse colour, and is blended as reflection added over the scene behind dimmed by
 * 1 - transmission (premultiplied: source x 1, destination x (1 - alpha)). Only this coach's own
 * materials are changed (its own parse); dispose puts them back.
 */
export function cabGlassClear(material, transmission = 0.92) {
  const t = Math.min(1, Math.max(0, Number.isFinite(transmission) ? transmission : 0.92));
  material.color.setRGB(0, 0, 0);
  material.opacity = 1 - t;
  material.transparent = true;
  material.depthWrite = false;
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.AddEquation;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = THREE.OneFactor;
  material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  material.needsUpdate = true;
  return material;
}
/**
 * T-4736: what the cab's glass mirrors. The orange band over the street-side lights was the
 * environment's own ground. Every material in the town mirrors one picture, the clear sky over a
 * bare sunlit plain (world.js bakeEnvironment, GROUND_REFLECTANCE), which has a hard level edge at
 * the horizon and nothing standing on it. Clear glass adds its reflection at full strength, so
 * each pane showed that plain as an orange band up to eye height and blue sky above it: from the
 * seat too, where a pane has only the dark cab behind the viewer to mirror.
 *
 *  - a face that looks into the cab (from the seat, or a far pane seen through a near one)
 *    mirrors the cab: the light that comes from all round on its lining (`glass_inside`);
 *  - a face that looks out mirrors the sky above the house fronts across the avenue, and below
 *    `glass_street_y` (the reflected line's rise: its sine) the fronts and the road, a plain
 *    grey share of the same light (`glass_street`), one fading into the other.
 *
 * No texture and no second program for the two: the face's side is a vertex mark
 * (markGlassFaces). `cabGlassSees` is the same rule on the CPU, for a test. Reconstructed.
 */
export function cabGlassSees(S, outward, rise) {
  if (!outward) return { cab: 1, street: 0, sky: 0 };
  const [lo, hi] = S.glass_street_y, t = Math.min(1, Math.max(0, (rise - lo) / (hi - lo))), sky = t * t * (3 - 2 * t);
  return { cab: 0, street: 1 - sky, sky };
}
const GLASS_MIRROR_KEY = 'chicago-cab-glass-v1';
const GLASS_MIRROR = `
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  {
    float cabOut = gl_FrontFacing ? vCabGlassOut : - vCabGlassOut;
    vec3 cabRound = getIBLIrradiance( geometryNormal ) * RECIPROCAL_PI;
    float cabGrey = dot( cabRound, vec3( 0.2126, 0.7152, 0.0722 ) );
    float cabRise = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ).y;
    radiance = cabOut < 0.0 ? cabGrey * cabGlassInside
      : mix( cabGrey * cabGlassStreet, radiance, smoothstep( cabGlassRise.x, cabGlassRise.y, cabRise ) );
    if ( cabOut < 0.0 ) iblIrradiance *= cabGlassInside;
  }
  #endif`;
function cabGlassMirror(material, S) {
  const uniforms = {
    cabGlassInside: { value: new THREE.Vector3(...S.lining_rgb).multiplyScalar(S.glass_inside) },
    cabGlassStreet: { value: new THREE.Vector3(...S.glass_street) },
    cabGlassRise: { value: new THREE.Vector2(...S.glass_street_y) },
  };
  material.onBeforeCompile = (shader) => {
    if (!shader.fragmentShader.includes('#include <lights_fragment_maps>') || !shader.vertexShader.includes('#include <begin_vertex>')) return;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'attribute float cabGlassOut;\nvarying float vCabGlassOut;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCabGlassOut = cabGlassOut;');
    shader.fragmentShader = 'varying float vCabGlassOut;\nuniform vec3 cabGlassInside;\nuniform vec3 cabGlassStreet;\nuniform vec2 cabGlassRise;\n'
      + shader.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>${GLASS_MIRROR}`);
  };
  material.customProgramCacheKey = () => GLASS_MIRROR_KEY;
  material.userData.cabGlass = uniforms;
  return material;
}
/** Mark each corner of a pane +1 where its face (as wound) looks out of the cab, -1 where it looks in. */
function markGlassFaces(mesh, toVehicle, S) {
  const g = mesh.geometry, P = g.getAttribute('position');
  if (!P || g.getAttribute('cabGlassOut')) return false;
  const M = new THREE.Matrix4().multiplyMatrices(toVehicle, mesh.matrixWorld), flip = M.determinant() < 0 ? -1 : 1;
  const v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), c = new THREE.Vector3();
  const sum = new Float32Array(P.count), count = g.index ? g.index.count : P.count;
  for (let t = 0; t < count; t += 3) {
    const at = [0, 1, 2].map(k => g.index ? g.index.getX(t + k) : t + k);
    at.forEach((i, k) => v[k].fromBufferAttribute(P, i).applyMatrix4(M));
    c.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3);
    n.subVectors(v[1], v[0]).cross(v[2].sub(v[0])).multiplyScalar(flip);
    const out = n.x * c.x + n.y * (c.y - S.axis_y_m) + n.z * (c.z - Math.min(Math.max(c.z, S.axis_z_m[0]), S.axis_z_m[1]));
    for (const i of at) sum[i] += out;
  }
  g.setAttribute('cabGlassOut', new THREE.BufferAttribute(Int8Array.from(sum, x => x < 0 ? -1 : 1), 1));
  return true;
}
const GLASS_KEYS = ['opacity', 'transparent', 'depthWrite', 'blending', 'blendEquation', 'blendSrc', 'blendDst', 'blendSrcAlpha', 'blendDstAlpha'];
function clearGlassState(m) {
  const state = { color: m.color.clone(), compile: m.onBeforeCompile, key: m.customProgramCacheKey };
  for (const k of GLASS_KEYS) state[k] = m[k];
  return state;
}
function restoreGlassState(m, state) {
  m.color.copy(state.color);
  for (const k of GLASS_KEYS) m[k] = state[k];
  m.onBeforeCompile = state.compile; m.customProgramCacheKey = state.key; delete m.userData.cabGlass;
  m.needsUpdate = true;
}

/** The row's `cab_inside`, checked, with its defaults. */
export function cabInsideSpec(spec) {
  const S = { lining_rgb: [0.13, 0.105, 0.075], roughness: 0.92, name: 'unattested_drab_cloth_lining_reconstruction',
    quarter_of: 'quarter_surface', wall_x_m: [0.565, 0.598], sill_clear_m: 0.0015, sill_band_m: 0.003, bevel_deg: 95,
    tuft_m: [0.1, 0.12], tuft_depth: 0.38, tuft_crease: 0.22, tuft_button: 0.35, enclosed: 0.45, seat_light: 1.6, glass_transmission: 0.92, clear_glass: true, sash_of: 'coach_timber', sash_m: { side_x: 0.5935, side_z: [-0.452, 0.256], front_z: 0.2455, front_x: [-0.598, 0.598], lap: 0.006, under: 0.012, head: 0.03 },
    seat_board_m: [0.537, 1.062, -1.047, -0.537], seat_front_m: [0.497, 0.735, -0.44, 0.84], glass_inside: 0.45, glass_street: [0.6, 0.59, 0.56], glass_street_y: [-0.04, 0.24], no_outline_of: 'upholstery|leather', ...spec };
  const finite = (...v) => v.every(Number.isFinite);
  if (!finite(S.glazing_x_m, S.sill_y_m, S.bevel_deg, S.roughness) || !(S.glazing_x_m > 0)
    || !Array.isArray(S.lining_rgb) || S.lining_rgb.length !== 3 || !S.lining_rgb.every(n => n >= 0 && n <= 1)
    || !Array.isArray(S.axis_z_m) || !finite(...S.axis_z_m, S.axis_y_m) || !Array.isArray(S.box_y_m) || !Array.isArray(S.box_z_m)
    || !Array.isArray(S.tuft_m) || S.tuft_m.length !== 2 || !S.tuft_m.every(n => n > 0)
    || ![S.tuft_depth, S.tuft_crease, S.tuft_button, S.enclosed].every(n => Number.isFinite(n) && n >= 0 && n <= 1)
    || !(S.seat_light > 0) || !(S.glass_inside >= 0) || !Array.isArray(S.glass_street) || S.glass_street.length !== 3 || !S.glass_street.every(n => n >= 0 && n <= 1)
    || !Array.isArray(S.glass_street_y) || !(S.glass_street_y[1] > S.glass_street_y[0])
    || !(S.wall_x_m[1] < S.glazing_x_m)) throw Error('cab inside: glazing_x_m, sill_y_m, axis and box, a lining colour, a wall band inside the glazing and the light and glass numbers are required');
  return S;
}

/** Whether a lacquered face (centroid c, unit normal n, vehicle frame) looks into the cab: inside
 * the glazing line and the cab's box, and facing the cab's middle line (the axis at axis_y_m from
 * axis_z_m[0] to [1]) by more than `facing` of its distance (the inner sill, flat under the
 * windows, faces it by 0.16). */
export function cabInterior(S, c, n) {
  if (Math.abs(c[0]) >= S.glazing_x_m - 1e-5) return false;
  if (c[1] < S.box_y_m[0] || c[1] > S.box_y_m[1] || c[2] < S.box_z_m[0] || c[2] > S.box_z_m[1]) return false;
  const qz = Math.min(Math.max(c[2], S.axis_z_m[0]), S.axis_z_m[1]);
  const v = [-c[0], S.axis_y_m - c[1], qz - c[2]], len = Math.hypot(...v) || 1;
  return (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) / len > (S.facing ?? 0.05);
}

/**
 * T-4311 round 11 (the review of dev after round 10 and Kevin's MacBook, 27 December: "flat
 * untextured grey slabs right behind him"). Those slabs were the cab's own lining (round 9's drab
 * cloth): the far wall either side of its window and the pillar to the door, seen past Mr.
 * Glessner through the near quarter. A plain colour on a flat wall, lit by the whole open sky as
 * if it stood in the street, it read as a pale board. A brougham's lining was buttoned cloth, as
 * its seat squab was. Here, with no texture (1904's phone memory is at its ceiling, coachwork.js)
 * and in one program:
 *
 *  - on the walls (faces within 53 degrees of upright), the cloth is buttoned in a diamond
 *    lattice `tuft_m` across and up (the vehicle's frame), each pad full in its middle and
 *    drawn down to its button (`tuft_depth`), a crease along each line from button to button
 *    (`tuft_crease`) and the button's own dimple (`tuft_button`); the roof and sills plain;
 *  - inside a closed cab the sky reaches the lining only through its windows, so the light that
 *    comes from all round (three's indirect diffuse and specular) is `enclosed` of the open
 *    street's; the sun through a window still falls on it as before (shadowed by the body).
 *
 * `liningShade` is the albedo factor on the CPU, the same rule the shader draws (for a test).
 * Reconstructed: the lining of the Glessners' brougham is not recorded (L-glessner-ride-3557).
 */
export function liningShade(p, n, S) {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  if (ay > 0.6 * Math.hypot(ax, ay, az)) return 1;
  const u = ax >= az ? p[2] : p[0], v = p[1];
  const a = u / S.tuft_m[0] + v / S.tuft_m[1], b = u / S.tuft_m[0] - v / S.tuft_m[1];
  const ga = a - Math.round(a), gb = b - Math.round(b);
  const d = Math.hypot(ga, gb);
  const t = Math.min(1, Math.max(0, d / 0.5)), pad = t * t * (3 - 2 * t);
  const crease = Math.exp(-((Math.min(Math.abs(ga), Math.abs(gb)) / 0.05) ** 2));
  const button = Math.exp(-((d / 0.07) ** 2));
  return (1 - S.tuft_depth * (1 - pad)) * (1 - S.tuft_crease * crease) * (1 - S.tuft_button * button);
}
const LINING_KEY = 'chicago-cab-lining-v2';
const LINING_VERTEX = `
  vCabLiningP = ( cabLiningFrame * vec4( transformed, 1.0 ) ).xyz;
  vCabLiningN = mat3( cabLiningFrame ) * objectNormal;`;
const LINING_DECLARE = `
uniform vec4 cabLiningTuft;   // across, up (m), depth, crease
uniform vec3 cabLiningMore;   // button, enclosed, from the seat
varying vec3 vCabLiningP;
varying vec3 vCabLiningN;
`;
const LINING_COLOR = `
  {
    vec3 cn = abs( vCabLiningN );
    if ( cn.y <= 0.6 * length( cn ) ) {
      float cu = cn.x >= cn.z ? vCabLiningP.z : vCabLiningP.x;
      float ca = cu / cabLiningTuft.x + vCabLiningP.y / cabLiningTuft.y, cb = cu / cabLiningTuft.x - vCabLiningP.y / cabLiningTuft.y;
      vec2 cg = vec2( ca - floor( ca + 0.5 ), cb - floor( cb + 0.5 ) );
      float cd = length( cg );
      float cpad = smoothstep( 0.0, 0.5, cd );
      float ccrease = exp( -pow( min( abs( cg.x ), abs( cg.y ) ) / 0.05, 2.0 ) );
      float cbutton = exp( -pow( cd / 0.07, 2.0 ) );
      diffuseColor.rgb *= ( 1.0 - cabLiningTuft.z * ( 1.0 - cpad ) ) * ( 1.0 - cabLiningTuft.w * ccrease ) * ( 1.0 - cabLiningMore.x * cbutton );
    }
  }`;
// T-4736: from the seat the eye is used to the shade in there, and the cloth is seen in its own
// brown (`seat_light`); from the street the cab is the dark place it was (`enclosed`). By the
// viewer's distance from the cloth, so neither look steps in: inside the cab it is under 1.4 m.
// The light from all round has come in by every window and off every wall by then, so it is laid on
// without the colour of the one quarter of the sky a wall happens to face, which drew it blue-grey.
const LINING_LIGHT = `
  float cabLiningFill = mix( cabLiningMore.z, cabLiningMore.y, smoothstep( 1.4, 2.4, length( vViewPosition ) ) );
  vec3 cabLiningOwn = max( diffuseColor.rgb, vec3( 1e-4 ) );
  reflectedLight.indirectDiffuse = cabLiningOwn * dot( reflectedLight.indirectDiffuse / cabLiningOwn, vec3( 0.2126, 0.7152, 0.0722 ) ) * cabLiningFill;
  reflectedLight.indirectSpecular *= cabLiningFill;`;
/** The lining's cloth (see liningShade) on its material; `frame`: the liner's own frame to the vehicle's. */
function liningCloth(material, S, frame) {
  const uniforms = {
    cabLiningFrame: { value: frame.clone() },
    cabLiningTuft: { value: new THREE.Vector4(S.tuft_m[0], S.tuft_m[1], S.tuft_depth, S.tuft_crease) },
    cabLiningMore: { value: new THREE.Vector3(S.tuft_button, S.enclosed, S.seat_light) },
  };
  material.onBeforeCompile = (shader) => {
    if (!['#include <color_fragment>', '#include <lights_fragment_end>'].every(a => shader.fragmentShader.includes(a))
      || !shader.vertexShader.includes('#include <begin_vertex>')) return;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'uniform mat4 cabLiningFrame;\nvarying vec3 vCabLiningP;\nvarying vec3 vCabLiningN;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${LINING_VERTEX}`);
    shader.fragmentShader = LINING_DECLARE + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>${LINING_COLOR}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LINING_LIGHT}`);
  };
  material.customProgramCacheKey = () => LINING_KEY;
  material.userData.cabLining = uniforms;
  return material;
}
