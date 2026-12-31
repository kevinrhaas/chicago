// SPDX-License-Identifier: GPL-3.0-or-later
// T-4544. The clip, tailoring and skirt panels give the large pose, including
// sitting. A coarse cloth surface follows that moving pose in world metres.
// The dense skin takes just its displacement. It keeps its own bone weights,
// pleats and UV seams. Response and contact distances are visual estimates
// in the spirit of L-cloth-fall-4543, not measurements of surviving clothes.
import * as THREE from 'three';
import { EASE } from './human-ease.js';
import { kit } from './human-drape.js';
import { frameOf } from './human-frockcoat.js';
import { garmentCut, freedom } from './human-garment-cuts.js';
import { createFabricSolver } from './human-fabric-solver.js';
import { overRank } from './human-layover.js';

const ARM = /^(upperarm|lowerarm|hand|clavicle)/;
const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
const bone = new THREE.Matrix4(), skin = new THREE.Matrix4(), identity = new THREE.Matrix4();

// Lend all immutable attributes to the moving skin, as human-skirt does for
// its weight binding. A neighbour may be wearing precisely the same asset.
function surface(mesh) {
  const source = mesh.geometry;
  const g = new THREE.BufferGeometry();
  g.name = source.name;
  g.userData = { ...source.userData };
  g.setIndex(source.index);
  g.setDrawRange(source.drawRange.start, source.drawRange.count);
  for (const group of source.groups) g.addGroup(group.start, group.count, group.materialIndex);
  g.morphAttributes = source.morphAttributes;
  g.morphTargetsRelative = source.morphTargetsRelative;
  g.boundingBox = source.boundingBox;
  g.boundingSphere = source.boundingSphere;
  const base = {};
  for (const [name, attr] of Object.entries(source.attributes)) {
    if (name === 'position' || name === 'normal') {
      const data = base[name] = new Float32Array(attr.count * 3);
      for (let i = 0; i < attr.count; i++) v.fromBufferAttribute(attr, i).toArray(data, i * 3);
      g.setAttribute(name, new THREE.BufferAttribute(data.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    } else g.setAttribute(name, attr);
  }
  const n = source.attributes.position.count;
  const links = new Uint32Array(n * 4), blend = new Float32Array(n * 4);
  // The lap and the bell share all points and triangles. Switch just
  // their influence rows, even if the pose changes during preparation.
  function bind() {
    const next = mesh.geometry;
    if (next === g || next === s.source) return true;
    if (next.attributes.position !== s.source.attributes.position || next.index !== s.source.index) return false;
    s.source = next;
    g.setAttribute('skinIndex', next.attributes.skinIndex);
    g.setAttribute('skinWeight', next.attributes.skinWeight);
    return true;
  }
  function dispose() {
    if (mesh.geometry === g) mesh.geometry = s.source;
    for (const k of Object.keys(g.attributes)) if (!base[k]) g.deleteAttribute(k);
    g.setIndex(null);
    g.morphAttributes = {};
    g.dispose();
  }
  // Keep the same record shape across all surfaces in the particle loop.
  const s = { mesh, source, g, base, links, blend, bind, dispose, palette: [], frame: 0, identityBind: false };
  return s;
}

// T-4308 (People H22). A strap worn over the cloth (crossbelts, a belt, a
// sling: human-layover.js riders) stays on the skeleton and lies only
// GAP_M over the cloth it rides. Free cloth under it rose through it. The
// coat's back bellied 3.7 mm under the crossing of the 1812 crossbelts at
// idle, and the belts' edges tore in a ragged line. Hold cloth within
// RIDER_HOLD_M of a strap to its skinned place, easing to full freedom over
// RIDER_EASE_M. Reference metres, like the cut's spacing and travel.
export const RIDER_HOLD_M = .012, RIDER_EASE_M = .03;
function riders(scene) {
  const points = [];
  scene.traverse(o => {
    if (!o.isSkinnedMesh || !o.visible || overRank(o) !== 5 || garmentCut(o)) return;
    const position = o.geometry.attributes.position;
    for (let i = 0; i < position?.count; i++) v.fromBufferAttribute(position, i).applyMatrix4(o.bindMatrix).toArray(points, points.length);
  });
  if (!points.length) return null;
  const P = Float64Array.from(points), near = kit.pointGrid(P, RIDER_EASE_M / 2);
  // Pass the bind position and the frame's scale; 1 well clear of every strap.
  return (p, scale) => {
    const j = 3 * near(p.x, p.y, p.z, 3);
    if (j < 0) return 1;
    const d = Math.hypot(P[j] - p.x, P[j + 1] - p.y, P[j + 2] - p.z) / scale;
    return THREE.MathUtils.smoothstep(d, RIDER_HOLD_M, RIDER_HOLD_M + RIDER_EASE_M);
  };
}

// Group by piece, not draw call. Border strips and the two sides of a UV
// seam find the same particles. Do not weld across legs or under an arm.
function* sample(s, cut, cells, nodes, held) {
  const { mesh, source } = s, sk = mesh.skeleton, f = frameOf(sk);
  const { skinIndex, skinWeight, position } = source.attributes;
  const armBones = sk.bones.map(o => ARM.test(o.name));
  const xyz = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    if ((i & 255) === 255) yield;
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
    const hold = held ? held(v, f.scale) : 1;
    v.sub(f.O).divideScalar(f.scale);
    const x = v.dot(f.L), y = v.dot(f.U), z = v.dot(f.F);
    v.set(x, y, z).toArray(xyz, i * 3);
    let arm = 0;
    for (let j = 0; j < 4; j++) if (armBones[skinIndex.getComponent(i, j)]) arm += skinWeight.getComponent(i, j);
    const free = freedom(cut, x, y, z, arm) * hold;
    s.blend[4 * i] = free;
    const h = cut.spacing, X = Math.round(x / h), Y = Math.round(y / h), Z = Math.round(z / h);
    const side = cut.kind === 'trousers' || arm > .5 ? (x < 0 ? -1 : 1) : 0;
    const key = X + 64 * (Y + 64 * (Z + 64 * side));
    const dist = (x - X * h) ** 2 + (y - Y * h) ** 2 + (z - Z * h) ** 2;
    let p = cells.get(key);
    if (!p) {
      p = { index: nodes.length, point: new THREE.Vector3(), inverse: new THREE.Matrix3(),
        normal: new THREE.Vector3(), near: new Set(), dist: Infinity, free: 0,
        under: null, offset: 0, allowance: .003, clearance: .003, channels: new Float64Array(8) };
      cells.set(key, p);
      nodes.push(p);
    }
    p.free = Math.max(free, p.free);
    if (dist < p.dist) {
      p.dist = dist;
      p.point.copy(v);
      p.mesh = mesh;
      p.surface = s;
      p.vertex = i;
      p.arm = arm > .5;
    }
    s.links[4 * i] = p.index;
  }
  return xyz;
}

// Collapse the real triangle edges, including diagonals, onto the samples.
// A two-edge span across each fold gives bending resistance.
function* network(surfaces, nodes) {
  const edges = [], bends = [];
  function link(i, j) {
    if (i === j || nodes[i].near.has(j)) return;
    nodes[i].near.add(j);
    nodes[j].near.add(i);
    edges.push(i, j);
  }
  for (const s of surfaces) {
    const idx = s.source.index, count = idx?.count ?? s.source.attributes.position.count;
    for (let k = 0; k + 2 < count; k += 3) {
      if (k % 1536 === 1533) yield;
      const i = s.links[4 * (idx ? idx.getX(k) : k)], j = s.links[4 * (idx ? idx.getX(k + 1) : k)];
      const l = s.links[4 * (idx ? idx.getX(k + 2) : k + 2)];
      link(i, j); link(j, l); link(l, i);
    }
  }
  for (const p of nodes) {
    if ((p.index & 31) === 31) yield;
    const seen = new Set();
    for (const j of p.near) {
      a.subVectors(p.point, nodes[j].point).normalize();
      for (const k of nodes[j].near) {
        if (k <= p.index || p.near.has(k) || seen.has(k)) continue;
        if (b.subVectors(nodes[k].point, nodes[j].point).normalize().dot(a) > -.75) continue;
        bends.push(p.index, k);
        seen.add(k);
      }
    }
  }
  return { edges: Uint32Array.from(edges), bends: Uint32Array.from(bends) };
}

// Blend with the nearest three connected neighbours, fading to zero at
// sewn edges. Keep the high resolution pin mask even on a coarse surface.
function* interpolate(s, xyz, nodes, h) {
  const { blend, links } = s;
  for (let k = 0; k < links.length; k += 4) {
    if ((k & 1023) === 1020) yield;
    const free = blend[k];
    if (!free) continue;
    v.fromArray(xyz, 3 * k / 4);
    const p = nodes[links[k]];
    blend[k] = 1 / (.025 * h * h + v.distanceToSquared(p.point));
    for (const j of p.near) {
      const w = 1 / (.025 * h * h + v.distanceToSquared(nodes[j].point));
      for (let m = 1; m < 4; m++) if (w > blend[k + m]) {
        for (let l = 3; l > m; l--) {
          blend[k + l] = blend[k + l - 1];
          links[k + l] = links[k + l - 1];
        }
        blend[k + m] = w;
        links[k + m] = j;
        break;
      }
    }
    const scale = free / (blend[k] + blend[k + 1] + blend[k + 2] + blend[k + 3]);
    for (let m = k; m < k + 4; m++) blend[m] *= scale;
  }
}

// T-4325: direct writes keep this loop on packed Float32 triples. The shared
// Vector3.toArray call also writes into ordinary arrays across the renderer.
function writePoint(xyz, j, p) {
  xyz[j] = p.x; xyz[j + 1] = p.y; xyz[j + 2] = p.z;
}

// The weighted bone transform is also the map back from world motion to
// the original skin. Attached skins cancel their own world transform.
function pose(p, origin, target) {
  const { mesh, vertex: i } = p, sk = mesh.skeleton;
  const { skinWeight, skinIndex } = p.surface.g.attributes;
  const row = p.channels;
  // Most rows never change. Refresh the bell's rows only while blending
  // to or from a lap, including the switch back to the original skin.
  if (p.weights !== skinWeight || p.version !== skinWeight.version) {
    p.weights = skinWeight;
    p.version = skinWeight.version;
    for (let j = 0; j < 4; j++) {
      row[j] = skinWeight.getComponent(i, j);
      row[j + 4] = skinIndex.getComponent(i, j);
    }
  }
  // T-4325. Accumulate the four rows in doubles. This is the same
  // channel order as summing into a Matrix4, without a fill and sixteen
  // array reads and writes for each influence on each particle.
  let xx = 0, xy = 0, xz = 0, xw = 0;
  let yx = 0, yy = 0, yz = 0, yw = 0;
  let zx = 0, zy = 0, zz = 0, zw = 0;
  let wx = 0, wy = 0, wz = 0, ww = 0;
  for (let j = 0; j < 4; j++) {
    const w = row[j];
    if (!w) continue;
    const k = row[j + 4];
    // One product per bone per surface per pose. Keep the full precision
    // of Matrix4 here rather than reading the GPU's Float32 palette.
    const slot = p.surface.palette[k] ??= { frame: -1, matrix: new THREE.Matrix4() };
    if (slot.frame !== p.surface.frame) {
      slot.matrix.multiplyMatrices(sk.bones[k].matrixWorld, sk.boneInverses[k]);
      slot.frame = p.surface.frame;
    }
    const m = slot.matrix.elements;
    xx += w * m[0]; xy += w * m[4]; xz += w * m[8]; xw += w * m[12];
    yx += w * m[1]; yy += w * m[5]; yz += w * m[9]; yw += w * m[13];
    zx += w * m[2]; zy += w * m[6]; zz += w * m[10]; zw += w * m[14];
    wx += w * m[3]; wy += w * m[7]; wz += w * m[11]; ww += w * m[15];
  }
  const pos = p.surface.base.position, j = i * 3;
  if (p.surface.identityBind) {
    // Street clothes are bound directly in the pose frame. Keep even
    // the homogeneous division, with the same unit bottom-right entry.
    const x = pos[j], y = pos[j + 1], z = pos[j + 2], h = 1 / (wx * x + wy * y + wz * z + 1);
    const k = 3 * p.index;
    target[k] = (xx * x + xy * y + xz * z + xw) * h - origin.x;
    target[k + 1] = (yx * x + yy * y + yz * z + yw) * h - origin.y;
    target[k + 2] = (zx * x + zy * y + zz * z + zw) * h - origin.z;
    p.inverse.set(xx, xy, xz, yx, yy, yz, zx, zy, zz).invert();
    return;
  }
  skin.set(xx, xy, xz, xw, yx, yy, yz, yw, zx, zy, zz, zw, wx, wy, wz, ww).multiply(mesh.bindMatrix);
  if (mesh.bindMode !== THREE.AttachedBindMode) skin.premultiply(mesh.bindMatrixInverse).premultiply(mesh.matrixWorld);
  skin.elements[15] = 1;
  writePoint(target, 3 * p.index, v.fromArray(pos, j).applyMatrix4(skin).sub(origin));
  p.inverse.setFromMatrix4(skin).invert();
}

// A contact plane tangent to the animated limb at each sample. Preserve
// the cut's existing clearance on fitted pieces. A full skirt may swing
// freely until it reaches a moving leg. Use the nearer leg across a stride.
function contact(p, target, origin) {
  v.fromArray(target, 3 * p.index);
  let nearest = Infinity;
  for (let i = 0; i < p.axes.length; i++) {
    const { start, end, radius } = p.axes[i];
    a.setFromMatrixPosition(start.matrixWorld).sub(origin);
    b.setFromMatrixPosition(end.matrixWorld).sub(origin).sub(a);
    a.sub(v);
    const t = Math.max(0, Math.min(1, -a.dot(b) / (b.lengthSq() || 1)));
    a.addScaledVector(b, t);
    const length = a.length(), gap = length - radius;
    if (gap >= nearest || length < 1e-6) continue;
    nearest = gap;
    p.normal.copy(a).multiplyScalar(-1 / length);
  }
  p.clearance = Math.min(p.allowance, Math.max(0, nearest)) + .001;
}

function joints(mesh) {
  const byName = new Map(mesh.skeleton.bones.map(o => [o.name, o]));
  const axis = (i, j, radius) => ({ start: byName.get(i), end: byName.get(j), radius });
  const limb = side => [
    axis('thigh_' + side, 'calf_' + side, .085), axis('calf_' + side, 'foot_' + side, .061),
  ];
  const arm = side => [
    axis('upperarm_' + side, 'lowerarm_' + side, .055), axis('lowerarm_' + side, 'hand_' + side, .042),
  ];
  const left = limb('l'), right = limb('r');
  const axes = { left, right, both: [...left, ...right], sleeveL: arm('l'), sleeveR: arm('r'),
    chest: [axis('pelvis', 'neck_01', .115)] };
  for (const key in axes) axes[key] = axes[key].filter(pair => pair.start && pair.end);
  return axes;
}

// T-4545. The solver's samples can be 10 cm apart. A pair of touching
// skins may be separated by only millimetres, and the two layers' seam
// weights can differ. Check the final motion at the drawn vertices too.
// A fitted vest holds the shirt beneath it. A loose skirt carries the
// apron in front of it. Compare displacements in the common bind space
// so turning, re-posing or rebasing never counts as fabric compression.
function* support(s, other, fitted) {
  if (!s.mesh.bindMatrix.equals(other.mesh.bindMatrix)) return;
  const p = s.base.position, q = other.base.position;
  const { O, U } = frameOf(s.mesh.skeleton), inv = s.mesh.bindMatrix.clone().invert();
  U.transformDirection(inv);
  O.applyMatrix4(inv);
  // At the second level of detail a skirt triangle can span more than
  // 7 cm from the apron to the nearest vertex near the flared hem.
  const reach = fitted ? .055 : .11;
  const near = kit.pointGrid(q, reach / 2), rows = [];
  for (let i = 0, k = 0; i < p.length; i += 3, k += 4) {
    if ((k & 1023) === 1020) yield;
    if (!s.blend[k]) continue;
    v.fromArray(p, i);
    const j = 3 * near(v.x, v.y, v.z, 2);
    if (j < 0) continue;
    const d = a.fromArray(q, j).distanceTo(v);
    if (d >= reach) continue;
    v.sub(O).addScaledVector(U, -v.dot(U)).normalize();
    const free = s.blend[k] + s.blend[k + 1] + s.blend[k + 2] + s.blend[k + 3];
    const ease = Math.min(1, (reach - d) / .025, free * 10);
    rows.push(i, j, v.x, v.y, v.z, ease);
  }
  // Pack each match once. The radial direction is consistent across
  // duplicate vertices and the reversed normals on turned hems.
  const map = Float32Array.from(rows);
  const xyz = s.g.attributes.position.array, otherXYZ = other.g.attributes.position.array;
  return () => {
    for (let k = 0; k < map.length; k += 6) {
      const i = map[k], j = map[k + 1], u = map[k + 2], w = map[k + 3], t = map[k + 4];
      const dx = otherXYZ[j] - q[j] - (xyz[i] - p[i]);
      const dy = otherXYZ[j + 1] - q[j + 1] - (xyz[i + 1] - p[i + 1]);
      const dz = otherXYZ[j + 2] - q[j + 2] - (xyz[i + 2] - p[i + 2]);
      const radial = u * dx + w * dy + t * dz;
      // Allow a little room for a sliding pleat. It should lift off
      // freely. A shirt under a waistcoat follows the snug outer shell.
      const gap = fitted ? 0 : Math.min(.004, .75 * Math.sqrt(dx * dx + dy * dy + dz * dz));
      const push = radial + gap;
      if (!fitted && push <= 0) continue;
      const grip = fitted ? .9 : Math.min(.5, push * 150);
      const e = map[k + 5], normal = push - grip * radial;
      xyz[i] += e * (grip * dx + u * normal);
      xyz[i + 1] += e * (grip * dy + w * normal);
      xyz[i + 2] += e * (grip * dz + t * normal);
    }
  };
}

// T-4553. The cloth stretching over the kneecap stays smooth. On the
// compressed side two short ridges fan out toward the side seam. Work in
// metres on the reference leg. Keep both ridges outside the fitted cloth.
function kneeFold(x, y, z, side) {
  const back = THREE.MathUtils.smoothstep(-z / Math.sqrt(x * x + z * z), -.35, .85);
  // The mesh compresses sharply at the inside of the joint. Release
  // the relief before those narrow triangles can fold over one another.
  const inside = THREE.MathUtils.smoothstep(side, .086, .125);
  const upper = Math.max(0, 1 - ((y - .033 - .30 * x) / .059) ** 2);
  const lower = Math.max(0, 1 - ((y + .043 + .19 * x) / .048) ** 2);
  return inside * back * (.008 * upper * upper + .005 * lower * lower);
}

// These folds are finer than the solver's grid. Store the relief and its
// slope on the private skin, in garment coordinates. Use the same fullness
// as the standing pattern, including the smaller allowance on deerskin.
function* kneeBreaks(s, xyz, axes, align) {
  const { mesh, g, blend } = s;
  const id = Object.keys(EASE).find(key => mesh.name.startsWith(key + '_'));
  const fullness = EASE[id]?.fullness;
  if (!fullness) return;
  const { O, L, U, F, scale } = frameOf(mesh.skeleton);
  const local = new THREE.Matrix3().setFromMatrix4(mesh.bindMatrix).invert();
  const position = g.attributes.position.array, normal = g.attributes.normal?.array;
  for (const sign of [1, -1]) {
    const chain = sign > 0 ? axes.left : axes.right;
    if (chain.length !== 2) continue;
    const { start: hip, end: knee } = chain[0], ankle = chain[1].end;
    const index = mesh.skeleton.bones.indexOf(knee);
    v.setFromMatrixPosition(bone.copy(mesh.skeleton.boneInverses[index]).invert()).sub(O).divideScalar(scale);
    const cx = v.dot(L), cy = v.dot(U), cz = v.dot(F);
    const rows = [];
    for (let i = 0, k = 0; i < xyz.length; i += 3, k += 4) {
      if ((k & 1023) === 1020) yield;
      const side = sign * xyz[i], x = side - sign * cx, y = xyz[i + 1] - cy, z = xyz[i + 2] - cz;
      if (!blend[k] || side <= .086 || Math.abs(y) >= .14 || x * x + z * z < .0001) continue;
      const lift = kneeFold(x, y, z, side);
      if (!lift) continue;
      // The normal turns with the gradient across the fold. Sample it
      // once in the same frame so both copies of a UV seam move together.
      const d = .001;
      const dx = kneeFold(x + d, y, z, side + d) - kneeFold(x - d, y, z, side - d);
      const dy = kneeFold(x, y + d, z, side) - kneeFold(x, y - d, z, side);
      const dz = kneeFold(x, y, z + d, side) - kneeFold(x, y, z - d, side);
      a.copy(L).multiplyScalar(sign * x).addScaledVector(F, z).normalize();
      b.copy(L).multiplyScalar(sign * dx).addScaledVector(U, dy).addScaledVector(F, dz);
      b.cross(a).multiplyScalar(fullness / (2 * d));
      a.multiplyScalar(lift * scale * fullness);
      a.applyMatrix3(local);
      b.applyMatrix3(local);
      rows.push(i, a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const table = Float32Array.from(rows);
    align.push(fade => {
      // The walk clips range from about 15 to 56 degrees of flexion.
      // A straight leg releases the fold. Sitting holds it at full depth.
      v.setFromMatrixPosition(knee.matrixWorld);
      a.setFromMatrixPosition(hip.matrixWorld).sub(v);
      b.setFromMatrixPosition(ankle.matrixWorld).sub(v);
      const amount = fade * THREE.MathUtils.smoothstep(Math.PI - a.angleTo(b), .23, 1.04);
      if (!amount) return;
      for (let k = 0; k < table.length; k += 7) {
        const i = table[k];
        position[i] += amount * table[k + 1];
        position[i + 1] += amount * table[k + 2];
        position[i + 2] += amount * table[k + 3];
        if (normal) {
          v.fromArray(normal, i);
          a.fromArray(table, k + 4).cross(v);
          v.addScaledVector(a, amount).normalize().toArray(normal, i);
        }
      }
    });
  }
}

function* sheet(cut, meshes, inner, held) {
  const nodes = [], cells = new Map(), surfaces = [], coords = [];
  for (const mesh of meshes) {
    const s = surface(mesh);
    surfaces.push(s);
    yield;
    coords.push(yield* sample(s, cut, cells, nodes, held));
  }
  const { edges, bends } = yield* network(surfaces, nodes);
  for (let i = 0; i < surfaces.length; i++) yield* interpolate(surfaces[i], coords[i], nodes, cut.spacing);
  const size = 3 * nodes.length;
  const rest = new Float32Array(size), limits = new Float32Array(nodes.length);
  const axes = joints(meshes[0]);
  for (const p of nodes) {
    const { x, y } = p.point;
    if ((p.index & 31) === 31) yield;
    p.axes = p.arm ? (x > 0 ? axes.sleeveL : axes.sleeveR) : y > 0 ? axes.chest
      : cut.kind === 'trousers' ? (x > 0 ? axes.left : axes.right) : axes.both;
    p.allowance = y < 0 && cut.kind !== 'trousers' ? cut.travel : .003;
    limits[p.index] = cut.travel * p.free;
    // Freeze the graph into packed rows. The gradient of each edge in
    // the standing pattern is constant, even through a seated pose.
    p.neighbours = Uint32Array.from(p.near);
    p.slope = new Float64Array(3 * p.neighbours.length);
    for (let k = 0; k < p.neighbours.length; k++) {
      a.subVectors(nodes[p.neighbours[k]].point, p.point);
      const length = a.lengthSq();
      if (length > .0001) a.multiplyScalar(1 / length).toArray(p.slope, k * 3);
    }
    p.near = null;
    // Match layers in the standing frame. Keep the apron outside the skirt
    // even as the latter moves, without welding their edges together.
    let nearest = cut.spacing ** 2;
    for (const layer of inner) {
      if (layer.cut.layer >= cut.layer) continue;
      for (const q of layer.nodes) {
        const d = p.point.distanceToSquared(q.point);
        if (d < nearest && p.arm === q.arm) {
          nearest = d;
          p.under = layer;
          p.offset = q.index * 3;
        }
      }
    }
  }
  const align = [];
  if (cut.zone === 'leg') {
    for (let i = 0; i < surfaces.length; i++) yield* kneeBreaks(surfaces[i], coords[i], axes, align);
  }
  const fitted = cut.zone === 'vest';
  if (fitted || (cut.kind === 'apron' && cut.zone !== 'ties')) {
    for (const layer of inner) {
      if (fitted ? !['braces', 'shirt'].includes(layer.cut.zone) : layer.cut.kind !== 'skirt') continue;
      for (const s of surfaces) for (const other of layer.surfaces) {
        const correction = yield* (fitted ? support(other, s, true) : support(s, other, false));
        if (correction) align.push(correction);
      }
    }
  }
  const previous = new Float32Array(size), target = new Float32Array(size);
  const world = new Float32Array(size), local = new Float32Array(size), turn = new Float32Array(size);
  let solver, ground;

  function collide(pos, fraction) {
    for (let h = 0; h < nodes.length; h++) {
      const p = nodes[h];
      if (!p.free) continue;
      const j = p.index * 3, n = p.normal;
      const x = previous[j] + fraction * (target[j] - previous[j]);
      const y = previous[j + 1] + fraction * (target[j + 1] - previous[j + 1]);
      const z = previous[j + 2] + fraction * (target[j + 2] - previous[j + 2]);
      let min = -p.clearance;
      if (p.under) {
        const u = p.under.world, k = p.offset;
        min = Math.max(min, u[k] * n.x + u[k + 1] * n.y + u[k + 2] * n.z - .001);
      }
      const push = min - (pos[j] - x) * n.x - (pos[j + 1] - y) * n.y - (pos[j + 2] - z) * n.z;
      if (push > 0) {
        pos[j] += push * n.x;
        pos[j + 1] += push * n.y;
        pos[j + 2] += push * n.z;
      }
      pos[j + 1] = Math.max(pos[j + 1], Math.min(y, ground));
    }
  }

  function translate(delta) {
    solver.translate(delta.x, delta.y, delta.z);
    for (let i = 0; i < size; i += 3) {
      target[i] += delta.x; target[i + 1] += delta.y; target[i + 2] += delta.z;
    }
  }

  function step(dt, origin, floor, fade) {
    ground = floor;
    previous.set(target);
    for (const s of surfaces) {
      s.frame++;
      s.identityBind = s.mesh.bindMode === THREE.AttachedBindMode && s.mesh.bindMatrix.equals(identity);
    }
    for (let h = 0; h < nodes.length; h++) {
      const p = nodes[h];
      pose(p, origin, target);
      if (p.free) contact(p, target, origin);
    }
    if (!solver) {
      // First pose may already be seated. Measure link lengths on the
      // standing pattern and convert them to the actor's rendered scale.
      const scale = frameOf(meshes[0].skeleton).scale / Math.cbrt(Math.abs(nodes[0].inverse.determinant()) || 1);
      for (const p of nodes) v.copy(p.point).multiplyScalar(scale).toArray(rest, 3 * p.index);
      solver = createFabricSolver({ rest, weights: Float32Array.from(nodes, p => p.free),
        limits, edges, bends, material: cut.material, thickness: cut.spacing * .16 });
      solver.reset(target);
    } else solver.step(dt, target, collide);
    for (let h = 0; h < nodes.length; h++) {
      const p = nodes[h];
      const j = p.index * 3;
      writePoint(world, j, v.fromArray(solver.positions, j).sub(a.fromArray(target, j)).multiplyScalar(fade));
      // A tightly folded elbow can make a weighted inverse nearly singular.
      v.applyMatrix3(p.inverse);
      const cap = limits[p.index] * 1.6, d2 = v.lengthSq();
      if (d2 > cap * cap) v.multiplyScalar(cap / Math.sqrt(d2));
      writePoint(local, j, v);
    }
    // Turn the normals with the changing slopes of the coarse surface.
    // Retain the fine shading across split vertices and embroidered edges.
    for (let h = 0; h < nodes.length; h++) {
      const p = nodes[h];
      const i = p.index * 3;
      const { neighbours, slope } = p;
      let x = 0, y = 0, z = 0;
      for (let j = 0; j < neighbours.length; j++) {
        const k = neighbours[j] * 3, r = j * 3;
        const dx = local[k] - local[i], dy = local[k + 1] - local[i + 1], dz = local[k + 2] - local[i + 2];
        x += slope[r + 1] * dz - slope[r + 2] * dy;
        y += slope[r + 2] * dx - slope[r] * dz;
        z += slope[r] * dy - slope[r + 1] * dx;
      }
      let weight = 1.5 / (neighbours.length || 1);
      const d2 = x * x + y * y + z * z;
      if (d2 * weight * weight > .35 ** 2) weight = .35 / Math.sqrt(d2);
      turn[i] = x * weight; turn[i + 1] = y * weight; turn[i + 2] = z * weight;
    }
    for (const s of surfaces) deform(s, local, turn);
    for (let i = 0; i < align.length; i++) align[i](fade);
  }
  return { cut, nodes, surfaces, world, step, translate };
}

function deform(s, local, turn) {
  const { links, blend, base, g } = s;
  const { position, normal } = g.attributes;
  // Both private attributes are dense Float32 triples, even when the
  // shared source uses packed integers. Write them directly in this hot
  // loop to avoid boxing coordinates for each vertex on mixed streets.
  const xyz = position.array, normals = normal?.array;
  const p = base.position, n = base.normal;
  for (let i = 0, k = 0; i < position.count; i++, k += 4) {
    if (!blend[k]) continue;
    let x = 0, y = 0, z = 0, u = 0, w = 0, q = 0;
    for (let j = k; j < k + 4; j++) {
      const l = 3 * links[j], f = blend[j];
      x += f * local[l]; y += f * local[l + 1]; z += f * local[l + 2];
      u += f * turn[l]; w += f * turn[l + 1]; q += f * turn[l + 2];
    }
    const m = 3 * i;
    xyz[m] = p[m] + x;
    xyz[m + 1] = p[m + 1] + y;
    xyz[m + 2] = p[m + 2] + z;
    if (normals) {
      // First order rotation of the original normal by the surface slope.
      const nx = n[m] + (w * n[m + 2] - q * n[m + 1]);
      const ny = n[m + 1] + (q * n[m] - u * n[m + 2]);
      const nz = n[m + 2] + (u * n[m + 1] - w * n[m]);
      const f = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      normals[m] = nx * f;
      normals[m + 1] = ny * f;
      normals[m + 2] = nz * f;
    }
  }
  position.needsUpdate = true;
  if (normal) normal.needsUpdate = true;
  s.mesh.geometry = g;
}

/** One actor owns the moving surfaces for exactly one level of detail. */
export function createHumanGarments(scene) {
  const groups = new Map();
  scene.traverse(o => {
    if (!o.isSkinnedMesh || !o.visible || !o.geometry.attributes.position?.count) return;
    const cut = garmentCut(o);
    if (!cut || !frameOf(o.skeleton)) return;
    const key = [cut.kind, cut.layer, cut.zone, cut.material].join('/');
    if (!groups.has(key)) groups.set(key, { cut, meshes: [] });
    groups.get(key).meshes.push(o);
  });
  const sheets = [], origin = new THREE.Vector3(), at = new THREE.Vector3();
  // Leave the original garment on screen until all layers are ready.
  // No private geometry is attached or uploaded while this iterator is live.
  function* prepare() {
    const ordered = [...groups.values()].sort((a, b) => a.cut.layer - b.cut.layer);
    const held = ordered.length ? riders(scene) : null;
    yield;
    for (const { cut, meshes } of ordered) {
      sheets.push(yield* sheet(cut, meshes, sheets, held));
      yield;
    }
  }
  let pending = prepare(), first = true;
  function dispose() {
    for (const group of sheets) for (const s of group.surfaces) s.dispose();
    sheets.length = 0;
    pending = prepare();
    first = true;
  }
  function step(dt, root, fade = 1, mounted = false, budgetMs = Infinity) {
    if (pending) {
      const until = performance.now() + budgetMs;
      do {
        if (pending.next().done) { pending = null; break; }
      } while (performance.now() < until);
      if (pending) return;
    }
    if (!sheets.length) return;
    // The skirt changes weights and skeleton for the lap of a seated figure.
    for (const group of sheets) for (const s of group.surfaces) {
      if (!s.bind()) { dispose(); return; }
    }
    root.updateWorldMatrix(true, false);
    scene.updateMatrixWorld(true);
    at.setFromMatrixPosition(root.matrixWorld);
    if (first) origin.copy(at);
    else if (at.distanceToSquared(origin) > 400) {
      v.subVectors(origin, at);
      for (const group of sheets) group.translate(v);
      origin.copy(at);
    }
    first = false;
    for (const group of sheets) group.step(dt, origin, mounted ? -Infinity : at.y - origin.y, fade);
  }
  function snapshot() {
    if (pending) return [];
    return sheets.map(({ cut, nodes, world }) => {
      let peak = 0;
      for (let i = 0; i < world.length; i += 3) peak = Math.max(peak, v.fromArray(world, i).length());
      return { kind: cut.kind, zone: cut.zone, particles: nodes.length, peak, travel: cut.travel };
    });
  }
  return { step, dispose, snapshot, get ready() { return !pending; } };
}
