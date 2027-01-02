// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-regulars.js — the 1812 private wears the regulars' coat, not the coatee (T-3553).
 *
 * Kevin, 2026-11-17, on the catalogue review that laid the private of Heald's company beside
 * Krimmel's Philadelphia volunteers: "i think against the regulars? they are probably closer
 * to a regular and would have been outfitted with uniform?". So the private is judged against
 * what the repo's record says the U.S. regular infantry wore before the change of spring 1813,
 * not against the volunteers' facings and gaiters. The record is text, not a picture: the
 * change printed in 1813 and 1814 (us_1814_military_laws_and_regulations) says "The coat of
 * the infantry and artillery shall be uniformly blue, no red collars or cuffs: and no lace
 * shall be worn by any grade ... all the rank and file will wear coatees. The button holes of
 * these will be trimmed with tape on the collar only." Read backwards (as the figure already
 * reads it for the red collar and cuffs, the felt cap and the feather), two things the
 * figure did not have follow from it, and both are built here as inferences, not as
 * anything a source describes:
 *
 * The skirts. "All the rank and file will wear coatees" says the earlier coat was not one.
 * The export cut the private's tails to mid-thigh (0.70 m off the ground), the coatee's
 * length: what the change brought in. Here, below the hips (PIVOT_BELOW_HIP_M under the hip
 * joints, where the tails already hang straight), each tail is drawn down so its hem sits
 * HEM_ABOVE_KNEE_M above the knee joint (about 0.56 m off the ground): longer than the coatee,
 * a hand short of the officer's skirts at the bend of the knee (officer_1812.json). That the
 * coat was longer is inferred; how much longer is reconstructed, and the silhouette follows
 * Ogden's 1888 plate of the older pattern (period context, not evidence for 1812). The tails
 * keep their own cut-away taper, their rows, UVs and skin weights; only positions below the
 * pivot move, straight down, and their normals are scaled to match.
 *
 * The tape. "Trimmed with tape on the collar only" says the earlier coat's button holes were
 * trimmed with tape beyond the collar, on the breast, where a single-breasted coat's holes
 * are. The figure had none. Here a white tape loop is laid on each of the eight breast button
 * holes, from the button toward the wearer's left (the button-hole side of a man's coat).
 * Their presence is inferred; their form, length (TAPE.breast), white colour and one-sided
 * loop are reconstructed. The collar's own loops are not drawn: the exported collar falls
 * to a centimetre or less at the front, where they would sit (a leftover, not a claim). The
 * loops are strips cast onto the coat's own surface, TAPE.breast.standoff off it, under the
 * crossbelts, and skinned with the cloth they lie on. They
 * are added to the crossbelts' mesh (the same white, the same skeleton), so no draw call,
 * material, texture or program is added.
 *
 * The overalls (round 4). The record issues "two pair of woollen and two pair linen overalls"
 * and "one pair of half gaiters" (us_1812_rules_and_articles_albany, Sec. 8) and says nothing
 * of their cut. Both pictures of the set draw the legwear close to the leg (Krimmel's
 * pantaloons and gaiters, Ogden's gaiters), and overalls of the time were cut close and
 * buttoned or strapped over the shoe; the export drew them as the loose workwear shell, a
 * straight tube to the shoe, 3.6 cm off the knee and 5 cm off the ankle. So here, below the
 * fork (fading in over OVERALLS.forkFade), each leg's section is drawn in toward the leg and
 * the half gaiters inside it, to OVERALLS.ease off them (more at the knee for its bend; the hem
 * lies on the shoe), never to less than OVERALLS.minShare of its own width; beyond the rows
 * next to it the cloth runs on over a heel or knee in a cone rather than stepping out. The
 * close cut is inferred from the pictures; its amount is reconstructed. Only positions and
 * normals move, inward and level; the tails, drawn down over them, stay over them.
 *
 * Which bodies: REGULARS names the asset. Every man of the 1812 garrison wears it (the 38
 * of data/humans/instances/1812, NCOs and musicians recoloured by dress_1812_garrison.json),
 * and so does every soldier of the 1835 garrison (data/humans/inside_1835.json, recoloured
 * all blue by tools/town_people_1835.py): for them the coatee IS right, so a scene dated
 * AFTER_YEAR or later leaves the asset as exported, trousers too: no picture of the 1835
 * garrison is in the repository (no reference set, no source picture of the 1832 pattern), so
 * nothing says their legwear is wrong by its own pictures. A store with no scene (the tools' stages)
 * dresses it as the 1812 private it is named for.
 *
 * Once per parse, before any figure is cloned (60 to 120 ms at LOD0 in node with the overalls,
 * 30 to 45 at the far levels). tools/test_human_regulars.mjs
 * measures it on the real exports at every level, standing and walking. Liberty L-regulars-3553.
 */
import * as THREE from 'three';
import { patternCut } from './human-pattern.js';

/** The bodies dressed as the pre-1813 regulars, by asset id (the meshes' name prefix). */
export const REGULARS = Object.freeze(['private_first_infantry_1812']);
/** A scene of this year or later keeps the coatee (the change of 1813). */
export const AFTER_YEAR = 1813;
/** The tails are drawn down from this far under the hip joints, to this far above the knee joint. */
export const PIVOT_BELOW_HIP_M = 0.015, HEM_ABOVE_KNEE_M = 0.045;
/** A breast tape loop: length along the cloth from the button's centre, height, distance off it, points along it, and where it starts (under the button's rim). */
export const TAPE = Object.freeze({
  breast: Object.freeze({ length: 0.08, height: 0.014, standoff: 0.0012, points: 7, fromCentre: 0.0055 }),
});
/**
 * The overalls taken in to the leg: the cloth stands this far (metres) off the body or shoe
 * inside it at the thigh, the knee (more, for its bend), the calf and the ankle, and at the hem
 * below the ankle joint, where it lies on the shoe. Never drawn in to less than `minShare` of
 * its own section; the far levels' coarser rings stand `farEase` further off (they sag
 * between their points). The take-in fades in over `forkFade` below the fork.
 */
export const OVERALLS = Object.freeze({
  ease: Object.freeze({ thigh: 0.009, knee: 0.013, calf: 0.01, ankle: 0.009, hem: 0.005 }),
  minShare: 0.55, forkFade: 0.07, farEase: Object.freeze([0, 0, 0.004, 0.006]),
});
/**
 * T-3553 round 9 (an independent review of dev, the six roles from the side: "the soldier's
 * cartridge box is a flat slab standing off the back"). The export hangs the box as a plain
 * cuboid, 17 by 11 by 5.6 cm, upright behind the right hip with its inner face 2 to 3 cm off the
 * coat's skirts at its top (they slope in towards the waist) and its top 4.5 cm under the ends of
 * the crossbelts, so seen from the side it stands off the back on nothing. Here it is hung from
 * the belt: lifted so its top is at the lowest point of the crossbelts on its side (by at most
 * BOX.lift), moved in across the back (by at most BOX.inboard) until its outer end, which the
 * export hangs out past the side of the back over nothing, is BOX.edge inside the cloth's edge,
 * and its inner face laid to the cloth behind it (a surface fitted over the coat's skirts and
 * body there, leaning up the back and bent to it by at most BOX.bend across its width and
 * BOX.bendUp over its height, as a stiff boarded box is, and held outside every point of them) BOX.gapTop off at the top and
 * BOX.gapFoot at the foot, where the tails swing out as he walks, and its edges rounded
 * (BOX.radius, BOX.rings[0] rings at LOD0, a chamfer at LOD1, square at the far levels), the way a
 * leather box is boarded and stitched. Its size, its one black
 * material and its weight to the pelvis are kept. The far levels' boxes, decimated to a few
 * scraps of the cuboid, are drawn whole again. The flap's lip, the belt's buckles and the box's
 * own badge need a modelled box (the asset), not a fitting. The export has since modelled one
 * (tools/human_soldier_1812.py cartridge_box): its shape is kept and only hung here.
 */
export const BOX = Object.freeze({ gapTop: 0.003, gapFoot: 0.007, radius: 0.009, lift: 0.06, inboard: 0.04, edge: 0.01, bend: 0.012, bendUp: 0.008, rings: Object.freeze([2, 1, 0, 0]), across: Object.freeze([3, 2, 2, 2]), depthFallback: 0.056, modelledTo: 1,
  // the modelled box's own back is flatter than the drawn one's: it may hang nearer, this share of the gaps
  modelledGap: 0.5 });

/**
 * T-4729 (People H22 round 14; the owner, 2027-01-01, "Redo them"). The export cuts the
 * crossbelts level at the coat's hem: on each hip the belt's front and back runs meet in one wide
 * band (16 cm round the side) that stops square, and every review since round 9 saw "a
 * square-ended band at the waist". A period buff belt runs down to what it carries (the cartridge
 * box behind the right hip, the bayonet's frog on the left) and its end is a rounded tongue. So
 * on each hip the band's foot is drawn up into a tongue: the lowest point stays where it was (the
 * box still hangs from it), under what the belt carries on that side (the box's top or the
 * scabbard's), and the foot rises from it to `lift` at the band's front and back corners, as a
 * parabola (a round tip) running on straight past them (to `most`, under `rise` / 1.5 so no row
 * folds over the next), fading out over `rise` above the cut. Each point keeps its height off
 * the coat. Its form is reconstructed; only positions move (no points, no draw calls). The far
 * level (LOD3, decimated to a few large triangles) keeps its cut: a tongue there folded.
 */
export const BELT_END = Object.freeze({ upTo: 2, rise: 0.15, lift: 0.022, most: 0.035, cut: 0.004, inset: 0.03, toward: 0.35 });
const smoothFade = (t) => (t <= 0 ? 1 : t >= 1 ? 0 : 1 - t * t * (3 - 2 * t));

/** The connected parts of a mesh (vertices welded by place), as lists of vertex indices. */
function partsOf(P, idx) {
  const n = P.length / 3, key = new Map(), root = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`;
    if (!key.has(k)) key.set(k, i);
    root[i] = key.get(k);
  }
  const up = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < idx.length; t += 3) for (let c = 1; c < 3; c++) { const a = find(root[idx[t]]), b = find(root[idx[t + c]]); if (a !== b) up[a] = b; }
  const groups = new Map();
  for (let i = 0; i < n; i++) { const r = find(root[i]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); }
  return [...groups.values()];
}

/** The cloth's depth straight through (x, y) seen from behind (`s` = 1: the back is -z): its outermost z, or null. */
function depthAt(surfs, x, y, s) {
  let best = null;
  for (const { P, idx } of surfs) for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const x0 = P[a], y0 = P[a + 1], x1 = P[b], y1 = P[b + 1], x2 = P[c], y2 = P[c + 1];
    if ((x0 < x && x1 < x && x2 < x) || (x0 > x && x1 > x && x2 > x) || (y0 < y && y1 < y && y2 < y) || (y0 > y && y1 > y && y2 > y)) continue;
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(d) < 1e-14) continue;
    const u = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d, v = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d, w = 1 - u - v;
    if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
    const z = u * P[a + 2] + v * P[b + 2] + w * P[c + 2];
    if (best === null || z * s < best * s) best = z;
  }
  return best;
}

/** Solve the small normal equations (Gaussian elimination, partial pivots). */
function solve(M, r) {
  const n = r.length, A = M.map((row, i) => [...row, r[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-14) return null;
    for (let i = c + 1; i < n; i++) { const f = A[i][c] / A[c][c]; for (let k = c; k <= n; k++) A[i][k] -= f * A[c][k]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let v = A[i][n]; for (let k = i + 1; k < n; k++) v -= A[i][k] * x[k]; x[i] = v / A[i][i]; }
  return x;
}

/** One axis of the box: its stations from -h to h, `rings` of them in each rounded margin of `r`, `across` spans between. */
function stations(h, r, rings, across) {
  const out = [-h];
  if (rings > 0) for (let k = 1; k <= rings; k++) out.push(-h + (r * k) / rings);
  const a = rings > 0 ? -h + r : -h, b = -a;
  for (let k = 1; k < across; k++) out.push(a + ((b - a) * k) / across);
  if (rings > 0) for (let k = rings; k >= 1; k--) out.push(h - (r * k) / rings);
  out.push(h);
  return out;
}

/**
 * Hang the cartridge box from the belt and lay it to the back (BOX). `surfs` are the cloth it
 * lies on (bind space), `beltLow` the lowest y of the crossbelts on its side. Returns
 * { lift_m, gap_top_m, gap_foot_m, vertices } or null when the mesh has no box to fit.
 */
function hangCartridgeBox(mesh, surfs, beltLow, lod) {
  const geo = mesh.geometry;
  if (!geo.index || geo.userData.cartridgeBox) return null;
  const P = bindPositions(mesh), idx = geo.index.array, parts = partsOf(P, idx);
  // The box: the widest part across the back (the scabbard is a narrow board on the left hip).
  const ext = (part) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const i of part) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); } return { lo, hi }; };
  let part = null, box = null;
  for (const q of parts) { const e = ext(q); if (!box || e.hi[0] - e.lo[0] > box.hi[0] - box.lo[0]) { part = q; box = e; } }
  if (!part || box.hi[0] - box.lo[0] < 0.08) return null;
  // A far level's box may come as loose scraps: every part centred over the widest one is the box.
  part = parts.filter((q) => { const e = ext(q); return [0, 1].every((k) => (e.lo[k] + e.hi[k]) / 2 >= box.lo[k] - 0.01 && (e.lo[k] + e.hi[k]) / 2 <= box.hi[k] + 0.01); }).flat();
  box = ext(part);
  const s = (box.lo[2] + box.hi[2]) / 2 < 0 ? 1 : -1;            // 1: it hangs behind (-z), its inner face the larger z
  const depth = box.hi[2] - box.lo[2] > 0.02 ? box.hi[2] - box.lo[2] : BOX.depthFallback;
  const lift = Number.isFinite(beltLow) ? Math.max(0, Math.min(BOX.lift, beltLow - box.hi[1])) : 0;
  const y0 = box.lo[1] + lift, y1 = box.hi[1] + lift, cy = (y0 + y1) / 2, w = box.hi[0] - box.lo[0];
  const backZ = s > 0 ? box.hi[2] : box.lo[2];
  // The export hangs it out past the side of the back (its outer end over nothing): it is
  // moved in across the back until that end is BOX.edge inside the cloth's edge at its middle
  // height, by at most BOX.inboard.
  const out1 = Math.sign(box.lo[0] + box.hi[0]) || -1, outer = out1 < 0 ? box.lo[0] : box.hi[0];
  let edge = null;
  for (let k = 0; k <= 40; k++) { const x = outer - out1 * (k * 0.005); if (depthAt(surfs, x, cy, s) !== null) { edge = x; break; } }
  const shift = edge === null ? 0 : Math.max(0, Math.min(BOX.inboard, (outer - edge) * out1 + BOX.edge));
  const x0 = box.lo[0] - out1 * shift, x1 = box.hi[0] - out1 * shift, cx = (x0 + x1) / 2;
  // The cloth behind it, sampled on a 1 cm grid over the box, and a surface fitted to it: flat
  // and leaning up the back, curved round it across at most BOX.bend over the box's width (a
  // stiff box, boarded), refitted without the samples far inside it (a vent, the side of the
  // hip), then moved out past every sample.
  const samples = [];
  for (let x = x0; x <= x1 + 1e-9; x += 0.01) for (let y = y0; y <= y1 + 1e-9; y += 0.01) {
    const z = depthAt(surfs, x, y, s);
    if (z !== null && Math.abs(z - backZ) < 0.12) samples.push([x - cx, y - cy, z]);
  }
  if (samples.length < 12) return null;
  const dMax = BOX.bend / ((w / 2) ** 2), eMax = BOX.bendUp / (((y1 - y0) / 2) ** 2);
  let co = null, use = samples;
  const fit = (x, y) => co[0] + co[1] * x + co[2] * y + co[3] * x * x + co[4] * y * y;
  const lsq = (pts, basis, z) => {
    const K = basis(0, 0).length, M = Array.from({ length: K }, () => new Array(K).fill(0)), r = new Array(K).fill(0);
    for (const q of pts) { const b = basis(q[0], q[1]), zz = z(q); for (let i = 0; i < K; i++) { r[i] += b[i] * zz; for (let j = 0; j < K; j++) M[i][j] += b[i] * b[j]; } }
    for (let i = 0; i < K; i++) M[i][i] += 1e-9;
    return solve(M, r);
  };
  for (let pass = 0; pass < 3; pass++) {
    const c5 = lsq(use, (x, y) => [1, x, y, x * x, y * y], (q) => q[2]);
    if (!c5) return null;
    // Each bend held to its limit (convex to the back), the plane refitted with them fixed.
    const d = Math.max(0, Math.min(dMax, c5[3] * s)) * s, e = Math.max(0, Math.min(eMax, c5[4] * s)) * s;
    const c3 = lsq(use, (x, y) => [1, x, y], (q) => q[2] - d * q[0] * q[0] - e * q[1] * q[1]);
    if (!c3) return null;
    co = [...c3, d, e];
    const keep = samples.filter(([x, y, z]) => (z - fit(x, y)) * s < 0.02);
    if (keep.length < 12 || keep.length === use.length) break;
    use = keep;
  }
  let out = Infinity; for (const [x, y, z] of samples) out = Math.min(out, (z - fit(x, y)) * s);
  const modelled = patternCut(mesh) && lod <= BOX.modelledTo;
  const gapAt = (y) => (modelled ? BOX.modelledGap : 1) * (BOX.gapFoot + (BOX.gapTop - BOX.gapFoot) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));

  // The rounded box, built about its centre (local z toward the body), then laid on the surface.
  const L = Math.min(lod, BOX.rings.length - 1), rings = BOX.rings[L], across = BOX.across[L];
  const h = [(x1 - x0) / 2, (y1 - y0) / 2, depth / 2], rad = rings > 0 ? Math.min(BOX.radius, h[2] * 0.9, h[1] * 0.9, h[0] * 0.9) : 0;
  const st = h.map((hh, k) => stations(hh, rad, rings, k === 2 ? 1 : k === 1 ? Math.max(1, across - 1) : across));
  const verts = [], tris = [];
  // The export's own box, modelled with its flap and strap (T-3553), is hung as it is at the near
  // levels; the plain export's cuboid, and a far level's decimated scraps, are drawn anew.
  if (modelled) {
    const N = geo.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix), nv = new THREE.Vector3(), at = new Map();
    const mx = (box.lo[0] + box.hi[0]) / 2, my = (box.lo[1] + box.hi[1]) / 2;
    for (const i of part) {
      nv.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); at.set(i, verts.length);
      verts.push({ q: [P[i * 3] - mx, P[i * 3 + 1] - my, h[2] - (backZ - P[i * 3 + 2]) * s], n: [nv.x, nv.y, nv.z * s], uv: [geo.attributes.uv.getX(i), geo.attributes.uv.getY(i)] });
    }
    for (let t = 0; t < idx.length; t += 3) if (at.has(idx[t])) tris.push(at.get(idx[t]), at.get(idx[t + 1]), at.get(idx[t + 2]));
  } else for (const axis of [0, 1, 2]) for (const sign of [-1, 1]) {
    const [ua, va] = [0, 1, 2].filter((k) => k !== axis), U = st[ua], V = st[va], base = verts.length;
    for (let j = 0; j < V.length; j++) for (let i = 0; i < U.length; i++) {
      const p = [0, 0, 0]; p[axis] = sign * h[axis]; p[ua] = U[i]; p[va] = V[j];
      let q = p, n = [0, 0, 0];
      if (rad > 0) {
        const c = p.map((v, k) => Math.max(-(h[k] - rad), Math.min(h[k] - rad, v))), d = p.map((v, k) => v - c[k]), l = Math.hypot(...d) || 1;
        n = d.map((v) => v / l); q = c.map((v, k) => v + n[k] * rad);
      } else n[axis] = sign;
      verts.push({ q, n, uv: [i / (U.length - 1), j / (V.length - 1)] });
    }
    for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < U.length - 1; i++) {
      const a = base + j * U.length + i, b = a + 1, c = a + U.length, d = c + 1;
      // Wound out: (a, b, c) faces along e_ua x e_va, which is +axis for axes 0 and 2 and -axis for
      // axis 1; laid on a box hung in front (s = -1) the depth runs the other way and so does the winding.
      const flip = ((axis === 1) ? -sign : sign) * s < 0;
      if (flip) tris.push(a, c, b, b, c, d); else tris.push(a, b, c, b, d, c);
    }
  }
  // Into the bind space: x and y as built, z on the fitted surface, its gap off it (sheared to
  // the back's lean, its top and foot level; normals by the inverse transpose).
  const inner = (X, Y) => fit(X - cx, Y - cy) + s * (out - gapAt(Y));
  const slope = (X, Y) => { const e = 1e-3; return [(inner(X + e, Y) - inner(X - e, Y)) / (2 * e), (inner(X, Y + e) - inner(X, Y - e)) / (2 * e)]; };
  const world = verts.map(({ q, n }) => {
    const X = cx + q[0], Y = cy + q[1], Z = inner(X, Y) - s * (h[2] - q[2]);
    const [gx, gy] = slope(X, Y), nz = s * n[2];
    return { p: new THREE.Vector3(X, Y, Z), n: new THREE.Vector3(n[0] - gx * nz, n[1] - gy * nz, nz).normalize() };
  });
  // A coarser box (chamfered or square) has flat faces across the chord of the bend: the whole
  // box is moved out until its inner face clears every sample by its gap there too.
  let deficit = 0;
  if (rings < 2 || modelled) for (const [x, y, z] of samples) {
    const X = x + cx, Y = y + cy;
    let near = null;
    for (let t = 0; t < tris.length; t += 3) {
      const a = world[tris[t]].p, b = world[tris[t + 1]].p, c = world[tris[t + 2]].p;
      if ((a.x < X && b.x < X && c.x < X) || (a.x > X && b.x > X && c.x > X) || (a.y < Y && b.y < Y && c.y < Y) || (a.y > Y && b.y > Y && c.y > Y)) continue;
      const den = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y); if (Math.abs(den) < 1e-14) continue;
      const u = ((b.y - c.y) * (X - c.x) + (c.x - b.x) * (Y - c.y)) / den, v = ((c.y - a.y) * (X - c.x) + (a.x - c.x) * (Y - c.y)) / den;
      if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
      const zz = u * a.z + v * b.z + (1 - u - v) * c.z;
      if (near === null || zz * s > near * s) near = zz;
    }
    if (near !== null) deficit = Math.max(deficit, gapAt(Y) - (z - near) * s);
  }
  if (deficit > 0) for (const wv of world) wv.p.z -= s * deficit;
  // The rest of the mesh (the scabbard) as it was; the box's old vertices and faces dropped.
  const inBox = new Uint8Array(P.length / 3); for (const i of part) inBox[i] = 1;
  const keep = [], remap = new Int32Array(P.length / 3).fill(-1);
  for (let i = 0; i < inBox.length; i++) if (!inBox[i]) { remap[i] = keep.length; keep.push(i); }
  const total = keep.length + world.length;
  const GET = ['getX', 'getY', 'getZ', 'getW'], SET = ['setX', 'setY', 'setZ', 'setW'];
  const inv = new THREE.Matrix4().copy(mesh.bindMatrix).invert(), ni = new THREE.Matrix3().getNormalMatrix(inv), v = new THREE.Vector3();
  const skinFrom = part[0];
  const next = {};
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const o = new THREE.BufferAttribute(new attr.array.constructor(total * attr.itemSize), attr.itemSize, attr.normalized);
    keep.forEach((i, k) => { for (let c = 0; c < attr.itemSize; c++) o[SET[c]](k, attr[GET[c]](i)); });
    world.forEach(({ p, n }, j) => {
      const k = keep.length + j;
      if (name === 'position') { v.copy(p).applyMatrix4(inv); o.setXYZ(k, v.x, v.y, v.z); }
      else if (name === 'normal') { v.copy(n).applyMatrix3(ni).normalize(); o.setXYZ(k, v.x, v.y, v.z); }
      else if (name === 'uv') o.setXY(k, verts[j].uv[0], verts[j].uv[1]);
      else for (let c = 0; c < attr.itemSize; c++) o[SET[c]](k, attr[GET[c]](skinFrom));   // skin and anything else: as the box's own first vertex
    });
    next[name] = o;
  }
  const kept = [];
  for (let t = 0; t < idx.length; t += 3) if (!inBox[idx[t]] && !inBox[idx[t + 1]] && !inBox[idx[t + 2]]) kept.push(remap[idx[t]], remap[idx[t + 1]], remap[idx[t + 2]]);
  const Arr = total > 65535 ? Uint32Array : idx.constructor === Uint8Array ? Uint16Array : idx.constructor;
  const index = new Arr(kept.length + tris.length); index.set(kept); index.set(tris.map((t) => t + keep.length), kept.length);
  for (const name of Object.keys(next)) geo.setAttribute(name, next[name]);
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const report = { lift_m: lift, in_m: shift, gap_top_m: gapAt(y1), gap_foot_m: gapAt(y0), modelled, vertices: world.length };
  geo.userData.cartridgeBox = report;
  geo.userData.rigid = true;   // laid as a whole: human-fair.js neither carries nor fairs over it
  return report;
}

const DONE = Symbol('regulars');

const piece = (mesh, asset, name) => new RegExp(`^${asset}_${name}_lod\\d+$`).test(mesh.name);

/** The year a scene id names, or null. */
export function sceneYear(sceneId) {
  const m = /(1[6-9]\d\d|20\d\d)/.exec(String(sceneId ?? ''));
  return m ? Number(m[1]) : null;
}

function bindJoint(mesh, name) {
  const sk = mesh.skeleton, i = sk.bones.findIndex((b) => b?.name === name);
  return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
}
function bindPositions(mesh) {
  const pos = mesh.geometry.attributes.position, n = pos.count, P = new Float64Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  return P;
}

/** Draw the tails down below the pivot so the hem is `hemY` (bind space). Returns metres added. */
function lengthenTails(tails, pivotY, hemY) {
  const P = bindPositions(tails), n = P.length / 3;
  let oldHem = Infinity; for (let i = 0; i < n; i++) oldHem = Math.min(oldHem, P[i * 3 + 1]);
  if (!(oldHem < pivotY) || oldHem <= hemY + 1e-4) return 0;
  const k = (pivotY - hemY) / (pivotY - oldHem);
  const pos = tails.geometry.attributes.position, nor = tails.geometry.attributes.normal;
  const inv = new THREE.Matrix4().copy(tails.bindMatrix).invert(), v = new THREE.Vector3();
  const nb = new THREE.Matrix3().getNormalMatrix(tails.bindMatrix), ni = new THREE.Matrix3().getNormalMatrix(inv), nv = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1];
    if (y >= pivotY) continue;
    v.set(P[i * 3], pivotY - (pivotY - y) * k, P[i * 3 + 2]).applyMatrix4(inv);
    pos.setXYZ(i, v.x, v.y, v.z);
    // A stretch by k in y: normals by the inverse transpose, (nx, ny / k, nz).
    if (nor) { nv.fromBufferAttribute(nor, i).applyMatrix3(nb); nv.y /= k; nv.normalize().applyMatrix3(ni).normalize(); nor.setXYZ(i, nv.x, nv.y, nv.z); }
  }
  pos.needsUpdate = true; if (nor) nor.needsUpdate = true;
  tails.geometry.computeBoundingBox(); tails.geometry.computeBoundingSphere();
  return oldHem - hemY;
}

const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const CONE_ROWS = 4, CONE_SLOPE = 1.0;
const LEG_BONE =/^(thigh|calf|foot|ball)(_twist_\d+)?_([lr])$/;
/** Each vertex's leg ('l', 'r' or null) by its leg-bone weights (at least half). */
function legSide(mesh) {
  const names = mesh.skeleton.bones.map((b) => b?.name ?? ''), side = names.map((n) => LEG_BONE.exec(n)?.[3] ?? null);
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, out = [];
  for (let i = 0; i < si.count; i++) {
    let l = 0, r = 0;
    for (let k = 0; k < 4; k++) { const s = side[si.getComponent(i, k)], w = sw.getComponent(i, k); if (s === 'l') l += w; else if (s === 'r') r += w; }
    out.push(l > 0.5 ? 'l' : r > 0.5 ? 'r' : null);
  }
  return out;
}

/**
 * Take the overalls in to the leg, once (bind space): each leg's section from below the fork
 * to the hem is drawn toward the leg and shoe inside it, to OVERALLS.ease off them, never to
 * less than OVERALLS.minShare of its own outline. Every layer at an angle and height (a hem's
 * turn-up inside the outline) is drawn in by the same share, so none crosses another; welded
 * copies move as one; normals are taken again from the moved faces. Returns
 * { moved: welded points moved, max: metres }.
 */
function takeInOveralls(mesh, inside, lod) {
  const at = (n) => bindJoint(mesh, n);
  const legs = {};
  for (const s of ['l', 'r']) { const H = at(`thigh_${s}`), K = at(`calf_${s}`), A = at(`foot_${s}`); if (!H || !K || !A) return null; legs[s] = { H, K, A }; }
  const O = legs.l.H.clone().add(legs.r.H).multiplyScalar(0.5);
  const U = O.clone().sub(legs.l.A.clone().add(legs.r.A).multiplyScalar(0.5)).normalize();
  const Lw = legs.l.H.clone().sub(legs.r.H); Lw.addScaledVector(U, -Lw.dot(U)).normalize();
  const F = new THREE.Vector3().crossVectors(Lw, U).normalize();
  const scale = ((legs.l.H.distanceTo(legs.l.A) + legs.r.H.distanceTo(legs.r.A)) / 2) / 0.85;
  // Welded points (a UV seam's copies share a 0.05 mm cell) and triangles.
  const pos = mesh.geometry.attributes.position, n = pos.count, P = bindPositions(mesh);
  const groupOf = new Int32Array(n), first = [], keys = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`;
    let g = keys.get(k); if (g === undefined) { g = first.length; keys.set(k, g); first.push(i); }
    groupOf[i] = g;
  }
  const G = first.length, Q = first.map((i) => new THREE.Vector3().fromArray(P, i * 3)), sideV = legSide(mesh), sideG = first.map((i) => sideV[i]);
  const idx = mesh.geometry.index ? mesh.geometry.index.array : Uint32Array.from({ length: n }, (_, i) => i);
  // The fork: the lowest cloth at the middle, between the legs.
  let fork = Infinity;
  for (const q of Q) { const d = q.clone().sub(O); if (Math.abs(d.dot(Lw)) < 0.012 * scale && d.dot(U) < 0) fork = Math.min(fork, d.dot(U)); }
  if (!Number.isFinite(fork)) fork = -0.1 * scale;
  const BINS = 36, ROW = 0.01, reach = [1, 1, 2, 6][lod] ?? 6;
  const share = new Float64Array(G).fill(1), need = new Float64Array(G).fill(0), mine = new Uint8Array(G), polarG = new Array(G);
  for (const s of ['l', 'r']) {
    const { H, K, A } = legs[s];
    // The leg's axis: hip to knee to ankle, on below the ankle; h is height up it from the ankle.
    const down = A.clone().sub(K).normalize(), segs = [[A.clone().addScaledVector(down, 0.25), A], [A, K], [K, H]];
    const hK = K.distanceTo(A);
    const polar = (p) => {
      let best = null;
      for (let k = 0; k < 3; k++) {
        const [a, b] = segs[k], ab = b.clone().sub(a), len = ab.length(), ax = ab.divideScalar(len);
        const t = Math.min(len, Math.max(0, p.clone().sub(a).dot(ax))), c = a.clone().addScaledVector(ax, t), d = p.clone().sub(c), r = d.length();
        if (!best || r < best.r) {
          const u0 = F.clone().addScaledVector(ax, -F.dot(ax)).normalize(), w0 = new THREE.Vector3().crossVectors(ax, u0);
          const h = k === 0 ? t - 0.25 : k === 1 ? t : hK + t;
          best = { h, r, a: Math.atan2(d.dot(w0), d.dot(u0)), d };
        }
      }
      return best;
    };
    const binOf = (a) => ((Math.round((a / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS;
    const floor = new Map();
    for (const { P: pts, side } of inside) pts.forEach((p, i) => {
      if (side[i] !== s) return;
      const q = polar(p); if (q.r > 0.25 * scale) return;
      const k = `${binOf(q.a)},${Math.round(q.h / ROW)}`; floor.set(k, Math.max(floor.get(k) ?? 0, q.r));
    });
    // What is inside within `reach` rows, and beyond it a cone: the cloth runs on smoothly
    // over a heel or a knee rather than stepping out at it (CONE_SLOPE outward per metre).
    const floorAt = (a, h) => {
      const b = binOf(a), r = Math.round(h / ROW); let m = 0;
      for (let dr = -reach - CONE_ROWS; dr <= reach + CONE_ROWS; dr++) {
        const off = Math.max(0, Math.abs(dr) - reach) * ROW * CONE_SLOPE;
        for (let db = -2; db <= 2; db++) m = Math.max(m, (floor.get(`${(b + db + BINS) % BINS},${r + dr}`) ?? 0) - off);
      }
      return m;
    };
    const E = OVERALLS.ease, k8 = 0.08 * scale;
    const easeAt = (h) => {
      if (h < 0) return E.ankle + (E.hem - E.ankle) * smooth(-h / (0.03 * scale));
      if (h < k8) return E.ankle + (E.calf - E.ankle) * smooth(h / k8);
      if (h < hK - k8) return E.calf;
      if (h < hK) return E.calf + (E.knee - E.calf) * smooth((h - hK + k8) / k8);
      return E.knee + (E.thigh - E.knee) * smooth((h - hK) / k8);
    };
    const mineG = [];
    for (let g = 0; g < G; g++) {
      if (sideG[g] !== s) continue;
      const y = Q[g].clone().sub(O).dot(U); if (y >= fork) continue;
      const q = polar(Q[g]); if (q.r < 1e-4) continue;
      mineG.push(g); polarG[g] = { ...q, y };
    }
    const outer = new Map();
    for (const g of mineG) { const q = polarG[g], k = `${binOf(q.a)},${Math.round(q.h / ROW)}`; outer.set(k, Math.max(outer.get(k) ?? 0, q.r)); }
    const outerAt = (a, h) => { const b = binOf(a), r = Math.round(h / ROW); let m = 0; for (let db = -1; db <= 1; db++) for (let dr = -1; dr <= 1; dr++) m = Math.max(m, outer.get(`${(b + db + BINS) % BINS},${r + dr}`) ?? 0); return m; };
    for (const g of mineG) {
      const q = polarG[g], ro = Math.max(q.r, outerAt(q.a, q.h));
      const fade = smooth((fork - q.y) / (OVERALLS.forkFade * scale));
      const want = (floorAt(q.a, q.h) + (easeAt(q.h) + (OVERALLS.farEase[lod] ?? OVERALLS.farEase.at(-1))) * scale) / ro;
      need[g] = Math.min(1, want);
      share[g] = 1 - (1 - Math.min(1, Math.max(OVERALLS.minShare, want))) * fade;
      mine[g] = 1;
    }
  }
  // Smoothed over the cloth's neighbours (never tighter than its own clearance), so the
  // body's facets and the bins do not ripple it.
  const nbr = Array.from({ length: G }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) { const q = [groupOf[idx[t]], groupOf[idx[t + 1]], groupOf[idx[t + 2]]]; for (let c = 0; c < 3; c++) { nbr[q[c]].add(q[(c + 1) % 3]); nbr[q[c]].add(q[(c + 2) % 3]); } }
  for (let it = 0; it < 3; it++) {
    const next = Float64Array.from(share);
    for (let g = 0; g < G; g++) { if (!mine[g] || !nbr[g].size) continue; let s = 0; for (const o of nbr[g]) s += share[o]; next[g] = Math.max(need[g], 0.5 * share[g] + 0.5 * s / nbr[g].size); }
    share.set(next);
  }
  const moved = new Uint8Array(G); let far = 0, count = 0;
  for (let g = 0; g < G; g++) {
    if (!mine[g] || share[g] >= 1 - 1e-4) continue;
    const q = polarG[g], d = q.r * (1 - share[g]);
    if (d < 2e-4) continue;
    Q[g].addScaledVector(q.d.clone().normalize(), -d); moved[g] = 1; far = Math.max(far, d); count++;
  }
  if (!count) return { moved: 0, max: 0 };
  // Back into the geometry, and the normals of the moved cloth from its faces.
  const inv = new THREE.Matrix4().copy(mesh.bindMatrix).invert(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const g = groupOf[i]; if (!moved[g]) continue; v.copy(Q[g]).applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z); }
  pos.needsUpdate = true;
  const nrm = mesh.geometry.attributes.normal;
  if (nrm) {
    const sum = Array.from({ length: G }, () => new THREE.Vector3()), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      const q = [groupOf[idx[t]], groupOf[idx[t + 1]], groupOf[idx[t + 2]]];
      if (!q.some((g) => moved[g])) continue;
      const fn = e1.subVectors(Q[q[1]], Q[q[0]]).cross(e2.subVectors(Q[q[2]], Q[q[0]]));
      for (const g of q) if (moved[g]) sum[g].add(fn);
    }
    const toBind = mesh.bindMatrix, nm = new THREE.Matrix3().getNormalMatrix(inv), old = new THREE.Vector3();
    let agree = 0;
    for (let i = 0; i < n; i++) { const g = groupOf[i]; if (moved[g]) agree += Math.sign(sum[g].dot(old.fromBufferAttribute(nrm, i).transformDirection(toBind))); }
    const sign = agree < 0 ? -1 : 1;
    for (let i = 0; i < n; i++) { const g = groupOf[i]; if (!moved[g] || sum[g].lengthSq() < 1e-20) continue; v.copy(sum[g]).multiplyScalar(sign).applyMatrix3(nm).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
    nrm.needsUpdate = true;
  }
  mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
  return { moved: count, max: far };
}

/** A surface to cast onto: its bind positions and triangles. */
function surfaceOf(mesh) {
  return { mesh, P: bindPositions(mesh), idx: mesh.geometry.index ? mesh.geometry.index.array : Uint32Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) => i) };
}
const ea = new THREE.Vector3(), eb = new THREE.Vector3(), pv = new THREE.Vector3(), tv = new THREE.Vector3(), qv = new THREE.Vector3();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
/**
 * The outermost hit of a horizontal ray from far outside at (angle, y) toward the axis
 * point (cx, y, cz): its point, the outward face normal, and the corner nearest it.
 * Angle 0 is straight ahead (+z), positive toward +x (the wearer's left).
 */
function cast(surf, cx, cz, angle, y) {
  const dir = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
  const o = new THREE.Vector3(cx, y, cz).addScaledVector(dir, -1);
  let best = null, bt = Infinity;
  const { P, idx } = surf;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const y0 = P[a * 3 + 1], y1 = P[b * 3 + 1], y2 = P[c * 3 + 1];
    if ((y0 > y && y1 > y && y2 > y) || (y0 < y && y1 < y && y2 < y)) continue;
    A.fromArray(P, a * 3); B.fromArray(P, b * 3); C.fromArray(P, c * 3);
    ea.subVectors(B, A); eb.subVectors(C, A); pv.crossVectors(dir, eb);
    const det = ea.dot(pv); if (Math.abs(det) < 1e-12) continue;
    const id = 1 / det; tv.subVectors(o, A);
    const u = tv.dot(pv) * id; if (u < 0 || u > 1) continue;
    qv.crossVectors(tv, ea); const w = dir.dot(qv) * id; if (w < 0 || u + w > 1) continue;
    const d = eb.dot(qv) * id; if (d <= 0 || d >= bt) continue;
    bt = d;
    const nrm = new THREE.Vector3().crossVectors(ea, eb).normalize(); if (nrm.dot(dir) > 0) nrm.negate();
    best = { point: o.clone().addScaledVector(dir, d), normal: nrm, corners: [a, b, c], bary: [1 - u - w, u, w] };
  }
  return best;
}

/** One tape loop: two rows of `points` along an arc of `length` from `angle0` toward `sign`, at height `y`. */
function tapeLoop(surf, cx, cz, y, angle0, sign, { length, height, standoff, points, fromCentre = 0 }) {
  const mid = cast(surf, cx, cz, angle0, y); if (!mid) return null;
  const r = Math.hypot(mid.point.x - cx, mid.point.z - cz); if (!(r > 0.01)) return null;
  // The loop starts under the button's rim, so the button shows at its end.
  angle0 += sign * fromCentre / r;
  const span = (length - fromCentre) / r, rows = [];
  for (const dy of [height / 2, -height / 2]) {
    const row = [];
    for (let j = 0; j < points; j++) {
      const h = cast(surf, cx, cz, angle0 + sign * span * j / (points - 1), y + dy);
      if (!h) return null;
      row.push({ p: h.point.addScaledVector(h.normal, standoff), n: h.normal, corners: h.corners, bary: h.bary });
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Up to four weights normalised to one, and, for a normalised integer attribute (bytes), so
 * that their stored steps add to exactly its full scale: a vertex a step off (254 or 256 of 255)
 * is carried that much short or long by a rig that keeps each vertex's own total (human-skirt.js).
 */
export function quantWeights(ws, attr) {
  const total = ws.reduce((s, w) => s + w, 0) || 1, out = ws.map((w) => w / total);
  const max = attr?.normalized ? ({ Uint8Array: 255, Uint16Array: 65535 })[attr.array.constructor.name] : null;
  if (!max || !out.length) return out;
  const q = out.map((w) => Math.round(w * max)), diff = max - q.reduce((s, x) => s + x, 0);
  q[0] += diff;   // the largest takes the rounding
  return q.map((x) => x / max);
}

/** Draw each hip's square-cut belt foot up into a tongue (BELT_END). `carried` lists the points
 * (bind space) under which each side's tongue ends: its tip goes to the nearest one on its side. */
function taperBeltEnds(belts, coat, carried, cz) {
  const P = bindPositions(belts), n = P.length / 3, surf = surfaceOf(coat), C = BELT_END;
  const pos = belts.geometry.attributes.position, inv = new THREE.Matrix4().copy(belts.bindMatrix).invert(), v = new THREE.Vector3();
  const out = [];
  for (const side of [-1, 1]) {
    const ids = []; let yc = Infinity;
    for (let i = 0; i < n; i++) if (Math.sign(P[i * 3]) === side) { ids.push(i); yc = Math.min(yc, P[i * 3 + 1]); }
    if (!ids.length) continue;
    // Round the side by the angle about the body's axis (from the front, 0, to the back, pi):
    // the band turns from the front face to the back over the hip, where z alone folds it.
    const around = (x, z) => Math.atan2(Math.abs(x), z - cz);
    let z0 = Infinity, z1 = -Infinity, r0 = 0, c = 0;
    for (const i of ids) if (P[i * 3 + 1] < yc + C.cut) { const u = around(P[i * 3], P[i * 3 + 2]); z0 = Math.min(z0, u); z1 = Math.max(z1, u); r0 += Math.hypot(P[i * 3], P[i * 3 + 2] - cz); c++; }
    r0 /= c || 1;
    const inset = C.inset / r0;
    if (!(z1 - z0 > 2 * inset + 0.02 / r0)) continue;      // already narrow: nothing square to round
    const mine = carried.filter((q) => Math.sign(q.x) === side).map((q) => around(q.x, q.z)), mid = (z0 + z1) / 2;
    const toward = mine.length ? mine.reduce((b2, u) => (Math.abs(u - mid) < Math.abs(b2 - mid) ? u : b2)) : mid;
    const tz = Math.min(z1 - inset, Math.max(z0 + inset, mid + C.toward * (toward - mid)));
    // The tongue's outline: a parabola from the tip, level with the cut, to `lift` at the cut's
    // corners, running on straight past them (to `most`) up the runs' outer edges.
    const reach = (u, y) => { const d = u < tz ? (tz - u) / (tz - z0) : (u - tz) / (z1 - tz); return Math.min(C.lift * (d <= 1 ? d * d : 2 * d - 1), C.most) * smoothFade((y - yc) / C.rise); };
    const radiusAt = (ang, y) => { const h = cast(surf, 0, cz, ang, y); return h ? Math.hypot(h.point.x, h.point.z - cz) : null; };
    let moved = 0;
    for (const i of ids) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], dy = reach(around(x, z), y);
      if (dy < 1e-5) continue;
      const ang = Math.atan2(x, z - cz), r = Math.hypot(x, z - cz), c0 = radiusAt(ang, y), c1 = radiusAt(ang, y + dy);
      const r1 = c0 !== null && c1 !== null ? r + (c1 - c0) : r;
      v.set(Math.sin(ang) * r1, y + dy, cz + Math.cos(ang) * r1).applyMatrix4(inv);
      pos.setXYZ(i, v.x, v.y, v.z); moved++;
    }
    out.push({ side, cutWidth: +((z1 - z0) * r0).toFixed(3), tip: +tz.toFixed(3), moved });
  }
  if (out.length) { pos.needsUpdate = true; belts.geometry.computeBoundingBox(); belts.geometry.computeBoundingSphere(); }
  return out;
}

/** Append tape loops to `host` (the crossbelts), skinned as the cloth each point lies on. */
function appendLoops(host, loops) {
  const g = host.geometry, n0 = g.attributes.position.count;
  const add = loops.reduce((s, l) => s + l.rows[0].length * 2, 0);
  if (!add) return 0;
  const inv = new THREE.Matrix4().copy(host.bindMatrix).invert(), ni = new THREE.Matrix3().getNormalMatrix(inv);
  // Component by component: a loaded attribute may be interleaved (its array is the whole buffer).
  const GET = ['getX', 'getY', 'getZ', 'getW'], SET = ['setX', 'setY', 'setZ', 'setW'];
  const grow = (attr) => {
    const out = new THREE.BufferAttribute(new attr.array.constructor((n0 + add) * attr.itemSize), attr.itemSize, attr.normalized);
    for (let i = 0; i < n0; i++) for (let c = 0; c < attr.itemSize; c++) out[SET[c]](i, attr[GET[c]](i));
    return out;
  };
  const names = Object.keys(g.attributes), next = Object.fromEntries(names.map((k) => [k, grow(g.attributes[k])]));
  const sameBones = (m) => m.skeleton.bones.length === host.skeleton.bones.length && m.skeleton.bones.every((b, i) => b === host.skeleton.bones[i]);
  const boneOf = (m, j) => (sameBones(m) ? j : Math.max(0, host.skeleton.bones.findIndex((b) => b.name === m.skeleton.bones[j]?.name)));
  const tris = [], v = new THREE.Vector3();
  let k = n0;
  for (const { rows, under } of loops) {
    const ga = under.geometry.attributes, start = k, len = rows[0].length;
    for (const row of rows) for (const q of row) {
      v.copy(q.p).applyMatrix4(inv); next.position.setXYZ(k, v.x, v.y, v.z);
      if (next.normal) { v.copy(q.n).applyMatrix3(ni).normalize(); next.normal.setXYZ(k, v.x, v.y, v.z); }
      if (next.uv) next.uv.setXY(k, 0.5, 0.5);
      if (next.skinIndex && next.skinWeight && ga.skinIndex && ga.skinWeight) {
        // The cloth's weights where the point lies: its triangle's corners blended by the hit, the four largest kept.
        const sum = new Map();
        q.corners.forEach((v, t) => { for (let c = 0; c < 4; c++) { const wt = ga.skinWeight[GET[c]](v) * q.bary[t]; if (wt > 0) { const j = boneOf(under, ga.skinIndex[GET[c]](v)); sum.set(j, (sum.get(j) ?? 0) + wt); } } });
        const top = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4), qw = quantWeights(top.map((e) => e[1]), next.skinWeight);
        for (let c = 0; c < 4; c++) { next.skinIndex[SET[c]](k, top[c]?.[0] ?? 0); next.skinWeight[SET[c]](k, qw[c] ?? 0); }
      }
      k++;
    }
    // Wound to face out: compare the first quad's normal with the cloth's.
    const p = (i) => new THREE.Vector3().fromBufferAttribute(next.position, i);
    const fn = new THREE.Vector3().crossVectors(p(start + 1).sub(p(start)), p(start + len).sub(p(start)));
    const out = fn.dot(new THREE.Vector3().copy(rows[0][0].n).applyMatrix3(ni)) > 0;
    for (let j = 0; j < len - 1; j++) {
      const a = start + j, b = a + 1, c = start + len + j, d = c + 1;
      if (out) tris.push(a, b, c, b, d, c); else tris.push(a, c, b, b, c, d);
    }
  }
  for (const name of names) g.setAttribute(name, next[name]);
  if (g.index) {
    const old = g.index.array, total = n0 + add, Arr = total > 65535 ? Uint32Array : old.constructor;
    const idx = new Arr(old.length + tris.length); idx.set(old); idx.set(tris, old.length);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  g.computeBoundingBox(); g.computeBoundingSphere();
  // Where the tape begins in the host's points: People H22 round 11 lays what the belts cover under them (human-trim.js TAPE_UNDER).
  g.userData = { ...g.userData, chicagoTape: { first: n0, count: add, len: loops[0]?.rows[0].length ?? 0 } };
  return add;
}

/** The breast's button holes: the buttons' centres, bottom to top. */
function buttonCentres(buttons) {
  const P = bindPositions(buttons), n = P.length / 3, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => P[a * 3 + 1] - P[b * 3 + 1]);
  const groups = [];
  for (const i of order) {
    const g = groups.at(-1);
    if (g && P[i * 3 + 1] - g.top < 0.012) { g.sum.add(new THREE.Vector3().fromArray(P, i * 3)); g.n++; g.top = P[i * 3 + 1]; } else groups.push({ sum: new THREE.Vector3().fromArray(P, i * 3), n: 1, top: P[i * 3 + 1] });
  }
  return groups.map((g) => g.sum.divideScalar(g.n));
}

/**
 * Dress every pre-1813 regular under `root` (a parsed glTF scene) once. Returns what was done
 * ({ tails: metres added, loops }) or null when nothing applies.
 */
export function fitRegulars(root, { sceneId = null } = {}) {
  if (!root || root.userData?.[DONE]) return null;
  const year = sceneYear(sceneId);
  if (year !== null && year >= AFTER_YEAR) return null;
  const meshes = []; root.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  let result = null;
  for (const asset of REGULARS) {
    const find = (name) => meshes.find((m) => piece(m, asset, name));
    const tails = find('coat_tails'), coat = find('coat_body'), buttons = find('coat_buttons'), belts = find('crossbelts');
    const overalls = find('linen_overalls'), body = find('body_0'), shoes = find('closed_shoes');
    if (!tails || !coat || !belts) continue;
    root.userData[DONE] = true;
    const thighs = ['thigh_l', 'thigh_r'].map((b) => bindJoint(tails, b)), knees = ['calf_l', 'calf_r'].map((b) => bindJoint(tails, b));
    if (thighs.some((j) => !j) || knees.some((j) => !j)) continue;
    const hip = (thighs[0].y + thighs[1].y) / 2, knee = (knees[0].y + knees[1].y) / 2;
    const added = lengthenTails(tails, hip - PIVOT_BELOW_HIP_M, knee + HEM_ABOVE_KNEE_M);
    // The overalls to the leg, round the body and shoes inside them.
    const lod = Number(/_lod(\d+)$/.exec(tails.name)?.[1] ?? 0);
    const inside = [body, shoes].filter(Boolean).map((m) => { const B = bindPositions(m); return { P: Array.from({ length: B.length / 3 }, (_, i) => new THREE.Vector3().fromArray(B, i * 3)), side: legSide(m) }; });
    const fit = overalls && body && !patternCut(overalls) ? takeInOveralls(overalls, inside, lod) : null;

    const loops = [];
    // The breast: one loop a button, toward +x (the wearer's left), about the body's own axis.
    const coatSurf = surfaceOf(coat), spine = ['spine_02', 'spine_03'].map((b) => bindJoint(coat, b)).filter(Boolean);
    const cz = spine.length ? spine.reduce((s, j) => s + j.z, 0) / spine.length : 0;
    if (buttons) for (const b of buttonCentres(buttons)) {
      const rows = tapeLoop(coatSurf, 0, cz, b.y, Math.atan2(b.x, b.z - cz), 1, TAPE.breast);
      if (rows) loops.push({ rows, under: coat });
    }
    // The belts' feet drawn up into tongues under the box and the scabbard (T-4729), before the tape is added to their mesh.
    const boxMesh = find('cartridge_box_and_scabbard');
    const carried = [];
    if (boxMesh) { const Q = bindPositions(boxMesh); for (const part of partsOf(Q, boxMesh.geometry.index?.array ?? [])) { let top = null; for (const i of part) if (!top || Q[i * 3 + 1] > top.y) top = new THREE.Vector3().fromArray(Q, i * 3); if (top) carried.push(top); } }
    const ends = lod <= BELT_END.upTo ? taperBeltEnds(belts, coat, carried, cz) : [];
    // What lies on this coat (the belts, the buttons, the collar) is laid by its height read rightly (human-fair.js, T-4729).
    coat.geometry.userData = { ...coat.geometry.userData, fairRidersAsCut: true };
    // The belts take the weights of the coat cloth nearest each point (human-layover.js rideNearest, T-4729 round 15);
    // the far level's few large faces keep the cast (read nearest, they stood further off the coat as he moved).
    if (lod <= BELT_END.upTo) belts.geometry.userData.rideNearest = true;
    appendLoops(belts, loops);
    // The cartridge box hung from the belt and laid to the back (round 9), after the tails are drawn down.
    let hung = null;
    if (boxMesh) {
      const BP = bindPositions(belts), cxBox = (() => { const Q = bindPositions(boxMesh); let lo = Infinity, hi = -Infinity; for (let i = 0; i < Q.length; i += 3) if (Q[i + 2] < 0) { lo = Math.min(lo, Q[i]); hi = Math.max(hi, Q[i]); } return (lo + hi) / 2; })();
      let beltLow = Infinity; for (let i = 0; i < BP.length; i += 3) if (Math.sign(BP[i]) === Math.sign(cxBox)) beltLow = Math.min(beltLow, BP[i + 1]);
      hung = hangCartridgeBox(boxMesh, [tails, coat].map(surfaceOf), beltLow, lod);
    }
    result = { tails: added, loops: loops.length, overalls: fit, box: hung, beltEnds: ends };
  }
  return result;
}
