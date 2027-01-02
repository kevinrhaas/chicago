// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553 round 5, trims close to (the owner, 2026-11-25: the maid's "collar is all jagged",
 * John's "suit lapels are awful", the coachman's "collar does not look natural").
 *
 * Collars, lapels, revers, stocks, straps, bibs and frills were exported as coarse strips, a
 * few hundred triangles each, so close to they show flat facets and their outlines step like
 * saw teeth. At the nearest level only, each such trim is refined the way a game's close-up
 * mesh is: its open edges are relaxed along their own line, in the cloth's plane (the outline
 * runs clean, the strip does not lift), then it is subdivided once (Loop: every triangle into
 * four, new points placed on the smooth surface through the old ones, edges by the boundary
 * rule) and given smooth normals. UVs and skin weights are interpolated; the mesh, material and
 * draw call stay the same, and the far levels keep their own coarse strips (they are seen from
 * further than the facets read). Fit, not measurement (liberty L-drape-3553).
 */
import * as THREE from 'three';
import { cutGeometry, compactGeometry } from './human-cut.js';
import { kit, LAMBDA, MU } from './human-drape.js';

const { weldMeshes, bindPositions, graphNormals, loopsOf, triangleGrid, pointGrid, bodyFieldSteps, distanceFrom, writeBack } = kit;
import { layerRank } from './human-drape.js';

/** Ring collars and bands (two open edges, round the neck) rebuilt clean at every level: COLLAR_K
 * points round and COLLAR_ROWS across, by level. */
export const COLLAR = /(white_collar|standing_collar|cook_neckband|white_stock)(_lod\d+)?$/;
export const COLLAR_K = [96, 64, 32, 20], COLLAR_ROWS = [6, 4, 2, 1];
/** Low-pass of the two edges round the neck (in samples of COLLAR_K[0], Gaussian sigma). */
export const COLLAR_SMOOTH = { inner: 1.5, outer: 4 };
/** A rebuilt collar keeps COLLAR_GAP_M off whatever it lies on. */
export const COLLAR_GAP_M = 0.0018;

/** People H22 round 9: a dress's neckband (the cook's) is cut as a flat ring lying on the top of
 * the neckline, its outer edge past the cloth; seen level it read as a thin ring standing out
 * from both sides of the neck. It is laid down instead, as a band on the outside of the bodice:
 * its neck edge at the neckline's top, the rest down the cloth, by `depth` (the ring's own width,
 * held between the two), found by level rays from `reach` outside the ring. */
export const NECKBAND = Object.freeze({ piece: /cook_neckband(_lod\d+)?$/, depth: [0.006, 0.012], reach: 0.03 });

/** Lay a flat neckband down the outside of what it lies on (NECKBAND): rows from the neckline's
 * top (j = 0) down by the band's width, each at the radius where a level ray from outside meets
 * the cloth (COLLAR_GAP_M is added after, as for any collar). Y and RR change in place. */
function layBandDown(Y, RR, K, R, cx, cz, casts) {
  const widths = [];
  for (let k = 0; k < K; k++) { const w = Math.hypot(RR[R * K + k] - RR[k], Y[R * K + k] - Y[k]); if (Number.isFinite(w)) widths.push(w); }
  if (!widths.length || !casts.length) return;
  widths.sort((a, b) => a - b);
  const depth = Math.min(NECKBAND.depth[1], Math.max(NECKBAND.depth[0], widths[widths.length >> 1])), reach = NECKBAND.reach;
  for (let k = 0; k < K; k++) {
    let top = -Infinity; for (let j = 0; j <= R; j++) if (Number.isFinite(Y[j * K + k])) top = Math.max(top, Y[j * K + k]);
    if (!Number.isFinite(top)) continue;
    const th = -Math.PI + (k + 0.5) * 2 * Math.PI / K, sx = Math.sin(th), sz = Math.cos(th), r0 = Math.max(RR[k], RR[R * K + k]) + reach;
    for (let j = 0; j <= R; j++) {
      const y = top - depth * (j / R), yc = Math.min(y, top - 0.001);
      let best = Infinity; for (const c of casts) best = Math.min(best, c(cx + sx * r0, yc, cz + sz * r0, -sx, 0, -sz, 2 * reach));
      Y[j * K + k] = y;
      if (Number.isFinite(best)) RR[j * K + k] = r0 - best;
    }
  }
}

/** Rebuild one ring collar from its two edges: each edge read round the neck as height and
 * radius by angle, smoothed, and a clean band of rows laid between them, never nearer what it
 * lies on than COLLAR_GAP_M. Weights from the nearest old point; UVs at the old density. */
function rebuildCollar(mesh, casts, B, lod) {
  const geo = mesh.geometry, W = weldMeshes([mesh]), loops = loopsOf(W);
  if (loops.length !== 2) return null;
  const P = W.P, radius = (l, cx, cz) => l.reduce((s, g) => s + Math.hypot(P[g * 3] - cx, P[g * 3 + 2] - cz), 0) / l.length;
  let cx = 0, cz = 0; for (const g of loops[0].concat(loops[1])) { cx += P[g * 3]; cz += P[g * 3 + 2]; }
  cx /= loops[0].length + loops[1].length; cz /= loops[0].length + loops[1].length;
  const [inner, outer] = radius(loops[0], cx, cz) + Math.abs(meanY(loops[0], P) - 1e3) * 0 <= radius(loops[1], cx, cz) ? [loops[0], loops[1]] : [loops[1], loops[0]];
  const K = COLLAR_K[Math.min(lod, 3)], R = COLLAR_ROWS[Math.min(lod, 3)];
  // The old strip's profile, read across it: each old point's place from the neck edge (0) to
  // the outer edge (1), then each new point the weighted mean of the old ones near its angle
  // and place, so the stand and the fall keep their shape while the steps are taken out.
  const D0 = distanceFrom(W, inner), D1 = distanceFrom(W, outer);
  const G = W.G, th0 = new Float64Array(G), f0 = new Float64Array(G);
  for (let g = 0; g < G; g++) { th0[g] = Math.atan2(P[g * 3] - cx, P[g * 3 + 2] - cz); f0[g] = D0[g] / ((D0[g] + D1[g]) || 1); }
  const cols = K + 1, n = (R + 1) * cols, Pb = new Float64Array(n * 3);
  const sTh = (2 * Math.PI / K) * 1.5, sF = 0.6 / Math.max(2, R);
  const Y = new Float64Array((R + 1) * K), RR = new Float64Array((R + 1) * K);
  for (let j = 0; j <= R; j++) {
    const t = j / R;
    for (let k = 0; k < K; k++) {
      const th = -Math.PI + (k + 0.5) * 2 * Math.PI / K; let sy = 0, sr = 0, sw = 0;
      for (let g = 0; g < G; g++) {
        let dt = Math.abs(th0[g] - th); if (dt > Math.PI) dt = 2 * Math.PI - dt; if (dt > sTh * 3) continue;
        const w = Math.exp(-((dt / sTh) ** 2) - (((f0[g] - t) / sF) ** 2)); if (w < 1e-6) continue;
        sy += w * P[g * 3 + 1]; sr += w * Math.hypot(P[g * 3] - cx, P[g * 3 + 2] - cz); sw += w;
      }
      Y[j * K + k] = sw ? sy / sw : NaN; RR[j * K + k] = sw ? sr / sw : NaN;
    }
  }
  // The two edges themselves are read straight off their loops (by angle), so the collar
  // reaches as high on the neck and as far out as it was cut.
  for (const [j, loop] of [[0, inner], [R, outer]]) {
    const pts = loop.map((g) => ({ th: th0[g], y: P[g * 3 + 1], r: Math.hypot(P[g * 3] - cx, P[g * 3 + 2] - cz) })).sort((a, b) => a.th - b.th);
    for (let k = 0; k < K; k++) {
      const th = -Math.PI + (k + 0.5) * 2 * Math.PI / K;
      let i = pts.findIndex((p) => p.th >= th); if (i < 0) i = 0;
      const a = pts[(i - 1 + pts.length) % pts.length], b = pts[i];
      let span = b.th - a.th; if (span <= 0) span += 2 * Math.PI;
      let t = th - a.th; if (t < 0) t += 2 * Math.PI; t = Math.min(1, t / span);
      Y[j * K + k] = a.y + (b.y - a.y) * t; RR[j * K + k] = a.r + (b.r - a.r) * t;
    }
  }
  // Round the ring: the neck edge a little, the outer edge more (its saw teeth were the worst).
  for (let j = 0; j <= R; j++) {
    const sigma = (COLLAR_SMOOTH.inner + (COLLAR_SMOOTH.outer - COLLAR_SMOOTH.inner) * (j / R)) * K / COLLAR_K[0], w = Math.ceil(sigma * 3);
    for (const F of [Y, RR]) {
      const row = F.slice(j * K, j * K + K), out = new Float64Array(K);
      for (let k = 0; k < K; k++) { let s2 = 0, sw = 0; for (let d = -w; d <= w; d++) { const v = row[(k + d + K * 4) % K]; if (!Number.isFinite(v)) continue; const q = Math.exp(-(d * d) / (2 * sigma * sigma + 1e-9)); s2 += q * v; sw += q; } out[k] = sw ? s2 / sw : row[k]; }
      F.set(out, j * K);
    }
  }
  const laid = NECKBAND.piece.test(mesh.name);
  if (laid) layBandDown(Y, RR, K, R, cx, cz, casts);
  for (let j = 0; j <= R; j++) for (let c = 0; c < cols; c++) {
    const k = c % K, th = -Math.PI + (k + 0.5) * 2 * Math.PI / K, o = (j * cols + c) * 3;
    Pb[o] = cx + Math.sin(th) * RR[j * K + k]; Pb[o + 1] = Y[j * K + k]; Pb[o + 2] = cz + Math.cos(th) * RR[j * K + k];
  }
  // Laid clear of what it lies on, then evened round the ring.
  const lift = new Float64Array(n), dirs = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, B.near(Pb[i * 3], Pb[i * 3 + 1], Pb[i * 3 + 2])) * 3, nx = B.N[a], ny = B.N[a + 1], nz = B.N[a + 2];
    dirs[i * 3] = nx; dirs[i * 3 + 1] = ny; dirs[i * 3 + 2] = nz;
    let best = Infinity; for (const c of casts) best = Math.min(best, c(Pb[i * 3] + nx * 0.03, Pb[i * 3 + 1] + ny * 0.03, Pb[i * 3 + 2] + nz * 0.03, -nx, -ny, -nz, 0.06));
    // The clearance is how far past the point the ray meets what lies under it, best - 0.03. A
    // collar is lifted by it again, up to 6 mm (so one lying a few millimetres off its cloth stands
    // twice that off): round 9 read it the right way round, gap less clearance, for every collar,
    // but then Mary's white collar, lying closer on her bodice, creased past the neckwear gate on a
    // turn (30 to 53 new creases; its lifted share 25% to 8%), so only a band laid down on its dress
    // (NECKBAND, which stood a centimetre off the cook's neckline as a ring) is seated so.
    const clear = best - 0.03;
    if (Number.isFinite(best)) lift[i] = Math.min(0.006, Math.max(0, laid ? COLLAR_GAP_M - clear : COLLAR_GAP_M + clear));
  }
  for (let it = 0; it < 4; it++) { const T = Float64Array.from(lift); for (let j = 0; j <= R; j++) for (let c = 0; c < cols; c++) { const k = c % K, i = j * cols + c, l = j * cols + (k + K - 1) % K, rr = j * cols + (k + 1) % K; T[i] = Math.max(lift[i], (lift[l] + lift[i] * 2 + lift[rr]) / 4); } lift.set(T); }
  for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) Pb[i * 3 + d] += lift[i] * dirs[i * 3 + d];
  for (let j = 0; j <= R; j++) for (let d = 0; d < 3; d++) { Pb[(j * cols + K) * 3 + d] = Pb[(j * cols) * 3 + d]; }
  // Triangles, facing away from the body.
  const tris = [];
  for (let j = 0; j < R; j++) for (let c = 0; c < K; c++) { const a = j * cols + c, b = a + 1, d = a + cols, e = d + 1; tris.push(a, d, b, b, d, e); }
  { const a = tris[0] * 3, b = tris[1] * 3, c = tris[2] * 3;
    const ux = Pb[b] - Pb[a], uy = Pb[b + 1] - Pb[a + 1], uz = Pb[b + 2] - Pb[a + 2], vx = Pb[c] - Pb[a], vy = Pb[c + 1] - Pb[a + 1], vz = Pb[c + 2] - Pb[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * dirs[0] + ny * dirs[1] + nz * dirs[2] < 0) for (let t = 0; t < tris.length; t += 3) { const q = tris[t + 1]; tris[t + 1] = tris[t + 2]; tris[t + 2] = q; } }
  // UVs at the old density; weights from the nearest old point.
  const uvA = geo.attributes.uv; let du = 0, dp = 0;
  if (uvA) { const idx = geo.index.array; for (let t = 0; t < idx.length; t += 3) { const i = idx[t], j2 = idx[t + 1]; du += Math.hypot(uvA.getX(i) - uvA.getX(j2), uvA.getY(i) - uvA.getY(j2)); dp += Math.hypot(W.P[W.parts[0].group[i] * 3] - W.P[W.parts[0].group[j2] * 3], W.P[W.parts[0].group[i] * 3 + 1] - W.P[W.parts[0].group[j2] * 3 + 1], W.P[W.parts[0].group[i] * 3 + 2] - W.P[W.parts[0].group[j2] * 3 + 2]); } }
  const dens = dp > 0 ? du / dp : 1, uv = new Float32Array(n * 2);
  for (let j = 0; j <= R; j++) { let arc = 0; for (let c = 0; c < cols; c++) { const i = j * cols + c; if (c) { const q = i - 1; arc += Math.hypot(Pb[i * 3] - Pb[q * 3], Pb[i * 3 + 1] - Pb[q * 3 + 1], Pb[i * 3 + 2] - Pb[q * 3 + 2]); } uv[i * 2] = arc * dens; } }
  for (let c = 0; c < cols; c++) { let acc = 0; for (let j = 0; j <= R; j++) { const i = j * cols + c; if (j) { const q = i - cols; acc += Math.hypot(Pb[i * 3] - Pb[q * 3], Pb[i * 3 + 1] - Pb[q * 3 + 1], Pb[i * 3 + 2] - Pb[q * 3 + 2]); } uv[i * 2 + 1] = acc * dens; } }
  const oldBind = bindPositions(mesh), nearOld = pointGrid(oldBind, 0.02), si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const SI = new (si.array.constructor)(n * 4), SWt = new (sw.array.constructor)(n * 4);
  for (let i = 0; i < n; i++) { const o = Math.max(0, nearOld(Pb[i * 3], Pb[i * 3 + 1], Pb[i * 3 + 2], 8)); for (let k = 0; k < 4; k++) { SI[i * 4 + k] = si.getComponent(o, k); SWt[i * 4 + k] = sw.array[o * 4 + k] ?? 0; } }
  const Binv = mesh.bindMatrix.clone().invert(), v = new THREE.Vector3(), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { v.set(Pb[i * 3], Pb[i * 3 + 1], Pb[i * 3 + 2]).applyMatrix4(Binv); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(SWt, 4, sw.normalized));
  out.setIndex(new THREE.BufferAttribute(Uint16Array.from(tris), 1));
  out.name = geo.name; out.userData = { ...geo.userData, chicagoRebuilt: { from: geo.index.count / 3, to: tris.length / 3 } };
  mesh.geometry = out;
  const W2 = weldMeshes([mesh]), N2 = graphNormals(W2.P, W2.tris, W2.G), nBack = new THREE.Matrix3().getNormalMatrix(Binv), nrm = out.attributes.normal;
  for (let i = 0; i < n; i++) { const g = W2.parts[0].group[i]; v.set(N2[g * 3], N2[g * 3 + 1], N2[g * 3 + 2]).applyMatrix3(nBack).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
  out.computeBoundingBox(); out.computeBoundingSphere(); geo.dispose();
  return { from: geo.index.count / 3, to: tris.length / 3 };
}
const meanY = (l, P) => l.reduce((s, g) => s + P[g * 3 + 1], 0) / l.length;


/** Trims refined, by piece name, at the levels in REFINE_LODS. */
export const REFINE = /(lapels|revers|collar|stock|neckcloth|neckband|strap|frills?|white_cuffs|four_in_hand_tie|waistcoat[a-z_0-9]*?)(_lod\d+)?$/;
export const REFINE_LODS = /_lod0$/;
/** Edge relaxing before subdividing (Taubin pairs along the outline, in the cloth's plane). */
export const OUTLINE_ITERS = 10;

/** Relax the open edges of a welded graph along their line, moving only in the surface's plane. */
function fairOutline(W, iters, only = null) {
  const { P, G, edgeNb } = W;
  for (let it = 0; it < iters * 2; it++) {
    const N = graphNormals(P, W.tris, G), w = it % 2 ? MU : LAMBDA, Q = Float64Array.from(P);
    for (let g = 0; g < G; g++) {
      const l = edgeNb[g]; if (l.length !== 2 || (only && !only[g])) continue;
      let cx = (P[l[0] * 3] + P[l[1] * 3]) / 2 - P[g * 3], cy = (P[l[0] * 3 + 1] + P[l[1] * 3 + 1]) / 2 - P[g * 3 + 1], cz = (P[l[0] * 3 + 2] + P[l[1] * 3 + 2]) / 2 - P[g * 3 + 2];
      const o = cx * N[g * 3] + cy * N[g * 3 + 1] + cz * N[g * 3 + 2]; cx -= o * N[g * 3]; cy -= o * N[g * 3 + 1]; cz -= o * N[g * 3 + 2];
      Q[g * 3] += w * cx; Q[g * 3 + 1] += w * cy; Q[g * 3 + 2] += w * cz;
    }
    P.set(Q);
  }
}

/** Loop-subdivide one skinned mesh once, positions on its welded surface (bind space). */
function subdivide(mesh) {
  const geo = mesh.geometry, W = weldMeshes([mesh]), part = W.parts[0];
  fairOutline(W, OUTLINE_ITERS);
  const { P, G, nb, edgeNb } = W;
  // Welded vertex rule.
  const VP = new Float64Array(G * 3);
  for (let g = 0; g < G; g++) {
    const e = edgeNb[g];
    if (e.length === 2) { for (let d = 0; d < 3; d++) VP[g * 3 + d] = 0.75 * P[g * 3 + d] + 0.125 * (P[e[0] * 3 + d] + P[e[1] * 3 + d]); continue; }
    if (e.length || !nb[g].length) { for (let d = 0; d < 3; d++) VP[g * 3 + d] = P[g * 3 + d]; continue; }
    const n = nb[g].length, beta = n === 3 ? 3 / 16 : 3 / (8 * n);
    for (let d = 0; d < 3; d++) { let s = 0; for (const h of nb[g]) s += P[h * 3 + d]; VP[g * 3 + d] = (1 - n * beta) * P[g * 3 + d] + beta * s; }
  }
  // Welded edge rule: the two opposite points of an inner edge pull it onto the surface.
  const opp = new Map(), key = (a, b) => (a < b ? a * G + b : b * G + a);
  for (let t = 0; t < W.tris.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = W.tris[t + k], b = W.tris[t + (k + 1) % 3], c = W.tris[t + (k + 2) % 3], kk = key(a, b);
    (opp.get(kk) ?? opp.set(kk, []).get(kk)).push(c);
  }
  const edgePoint = (a, b, out, o) => {
    const l = opp.get(key(a, b));
    if (l && l.length === 2) for (let d = 0; d < 3; d++) out[o + d] = 0.375 * (P[a * 3 + d] + P[b * 3 + d]) + 0.125 * (P[l[0] * 3 + d] + P[l[1] * 3 + d]);
    else for (let d = 0; d < 3; d++) out[o + d] = 0.5 * (P[a * 3 + d] + P[b * 3 + d]);
  };
  // New vertices: the old ones, then one per original edge.
  const idx = geo.index.array, n0 = geo.attributes.position.count, edgeOf = new Map(), pairs = [];
  const mid = (i, j) => { const k = i < j ? i * n0 + j : j * n0 + i; let v = edgeOf.get(k); if (v === undefined) { v = n0 + pairs.length / 2; edgeOf.set(k, v); pairs.push(i, j); } return v; };
  const tris = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    tris.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const n1 = n0 + pairs.length / 2, Pb = new Float64Array(n1 * 3);
  for (let i = 0; i < n0; i++) { const g = part.group[i]; Pb[i * 3] = VP[g * 3]; Pb[i * 3 + 1] = VP[g * 3 + 1]; Pb[i * 3 + 2] = VP[g * 3 + 2]; }
  for (let e = 0; e < pairs.length / 2; e++) edgePoint(part.group[pairs[e * 2]], part.group[pairs[e * 2 + 1]], Pb, (n0 + e) * 3);
  // Attributes: positions (bind -> mesh space), uv averaged, skin weights merged (top four).
  const Binv = mesh.bindMatrix.clone().invert(), v = new THREE.Vector3();
  const pos = new Float32Array(n1 * 3);
  for (let i = 0; i < n1; i++) { v.set(Pb[i * 3], Pb[i * 3 + 1], Pb[i * 3 + 2]).applyMatrix4(Binv); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
  const uvA = geo.attributes.uv, uv = uvA ? new Float32Array(n1 * 2) : null;
  if (uv) {
    for (let i = 0; i < n0; i++) { uv[i * 2] = uvA.getX(i); uv[i * 2 + 1] = uvA.getY(i); }
    for (let e = 0; e < pairs.length / 2; e++) { const i = pairs[e * 2], j = pairs[e * 2 + 1]; uv[(n0 + e) * 2] = (uv[i * 2] + uv[j * 2]) / 2; uv[(n0 + e) * 2 + 1] = (uv[i * 2 + 1] + uv[j * 2 + 1]) / 2; }
  }
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const SI = new Uint16Array(n1 * 4), SW = new Float32Array(n1 * 4);
  for (let i = 0; i < n0; i++) for (let k = 0; k < 4; k++) { SI[i * 4 + k] = si.getComponent(i, k); SW[i * 4 + k] = sw.getComponent(i, k); }
  for (let e = 0; e < pairs.length / 2; e++) {
    const acc = new Map();
    for (const i of [pairs[e * 2], pairs[e * 2 + 1]]) for (let k = 0; k < 4; k++) { const w = SW[i * 4 + k]; if (w > 0) acc.set(SI[i * 4 + k], (acc.get(SI[i * 4 + k]) ?? 0) + w); }
    const top = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1, o = (n0 + e) * 4;
    top.forEach(([b, w], k) => { SI[o + k] = b; SW[o + k] = w / sum; });
  }
  // Quantised to the original weight type, summing to its full scale.
  const WArr = sw.array.constructor, full = sw.normalized && WArr === Uint8Array ? 255 : sw.normalized && WArr === Uint16Array ? 65535 : 0;
  let skinWeight;
  if (full) {
    const q = new WArr(n1 * 4);
    for (let i = 0; i < n1; i++) {
      let s = 0; for (let k = 0; k < 4; k++) s += SW[i * 4 + k];
      let left = full, best = 0;
      for (let k = 0; k < 4; k++) { q[i * 4 + k] = Math.round((SW[i * 4 + k] / (s || 1)) * full); left -= q[i * 4 + k]; if (q[i * 4 + k] > q[i * 4 + best]) best = k; }
      q[i * 4 + best] += left;
    }
    skinWeight = new THREE.BufferAttribute(q, 4, true);
  } else skinWeight = new THREE.BufferAttribute(SW, 4);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(si.array.constructor === Uint8Array && n1 < 1e9 ? Uint8Array.from(SI) : SI, 4));
  out.setAttribute('skinWeight', skinWeight);
  out.setIndex(new THREE.BufferAttribute(n1 > 65535 ? Uint32Array.from(tris) : Uint16Array.from(tris), 1));
  out.userData = { ...geo.userData, chicagoRefined: { from: idx.length / 3, to: tris.length / 3 } };
  out.name = geo.name;
  // Smooth normals over the welded refined surface.
  out.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n1 * 3), 3));
  mesh.geometry = out;
  const W2 = weldMeshes([mesh]), N2 = graphNormals(W2.P, W2.tris, W2.G), nBack = new THREE.Matrix3().getNormalMatrix(Binv), nrm = out.attributes.normal;
  for (let i = 0; i < n1; i++) { const g = W2.parts[0].group[i]; v.set(N2[g * 3], N2[g * 3 + 1], N2[g * 3 + 2]).applyMatrix3(nBack).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
  out.computeBoundingBox(); out.computeBoundingSphere();
  geo.dispose();
  return { from: idx.length / 3, to: tris.length / 3 };
}


/** A frock coat's collar round the back of the neck, stand and fall, from one lapel's top to
 * the other's (the coat was cut open at the back neck and the lapels' tops stood free beside
 * the neck, read as a lump at the shoulder). Built in the lapels' own mesh. */
export const BACK_COLLAR = Object.freeze({ lapels: /frock_coat_lapels(_lod\d+)?$/, body: /frock_coat_body(_lod\d+)?$/, shirt: /shirt_standing_collar(_lod\d+)?$/,
  height: 0.028, fall: 0.022, spread: 0.006, lie: [[-0.006, 0], [-0.002, 0.002], [0.001, 0.009], [-0.0005, 0.018], [-0.004, 0.026]], gap: 0.004, span: 100, under: -2, taper: 70, K: [48, 32, 16, 10], even: [24, 12, 6, 4] });

/** Append points and triangles to a skinned mesh's geometry (attributes made plain). */
/** `laid`: the points added lie over the cloth outside this mesh's own layer (a lapel's silk
 * facing and the buttons, in the tie's mesh, lie on the coat): recorded as
 * geometry.userData.chicagoLaidFrom, the first of them. */
function appendGeometry(mesh, add, laid = false) {
  const geo = mesh.geometry, n0 = geo.attributes.position.count, n1 = n0 + add.P.length / 3;
  const out = new THREE.BufferGeometry(), v = new THREE.Vector3();
  const pos = new Float32Array(n1 * 3), nrm = new Float32Array(n1 * 3), uv = new Float32Array(n1 * 2);
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, SI = new (si.array.constructor)(n1 * 4), SW = new (sw.array.constructor)(n1 * 4);
  for (let i = 0; i < n0; i++) {
    v.fromBufferAttribute(geo.attributes.position, i); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    if (geo.attributes.normal) { v.fromBufferAttribute(geo.attributes.normal, i); nrm[i * 3] = v.x; nrm[i * 3 + 1] = v.y; nrm[i * 3 + 2] = v.z; }
    if (geo.attributes.uv) { uv[i * 2] = geo.attributes.uv.getX(i); uv[i * 2 + 1] = geo.attributes.uv.getY(i); }
    for (let k = 0; k < 4; k++) { SI[i * 4 + k] = si.getComponent(i, k); SW[i * 4 + k] = sw.array[sw.isInterleavedBufferAttribute ? 0 : i * 4 + k]; }
  }
  if (sw.isInterleavedBufferAttribute) for (let i = 0; i < n0; i++) for (let k = 0; k < 4; k++) SW[i * 4 + k] = Math.round(sw.getComponent(i, k) * (sw.normalized ? 255 : 1));
  const Binv = mesh.bindMatrix.clone().invert(), nBack = new THREE.Matrix3().getNormalMatrix(Binv);
  for (let j = 0; j < add.P.length / 3; j++) {
    const i = n0 + j;
    v.set(add.P[j * 3], add.P[j * 3 + 1], add.P[j * 3 + 2]).applyMatrix4(Binv); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    v.set(add.N[j * 3], add.N[j * 3 + 1], add.N[j * 3 + 2]).applyMatrix3(nBack).normalize(); nrm[i * 3] = v.x; nrm[i * 3 + 1] = v.y; nrm[i * 3 + 2] = v.z;
    uv[i * 2] = add.UV[j * 2]; uv[i * 2 + 1] = add.UV[j * 2 + 1];
    for (let k = 0; k < 4; k++) { SI[i * 4 + k] = add.SI[j * 4 + k]; SW[i * 4 + k] = add.SW[j * 4 + k]; }
  }
  const idx = Array.from(geo.index.array); for (const t of add.index) idx.push(t + n0);
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, sw.normalized));
  out.setIndex(new THREE.BufferAttribute(n1 > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1));
  out.name = geo.name; out.userData = { ...geo.userData };
  if (laid) out.userData.chicagoLaidFrom = Math.min(geo.userData?.chicagoLaidFrom ?? Infinity, n0);
  out.computeBoundingBox(); out.computeBoundingSphere();
  mesh.geometry = out; geo.dispose();
}

function buildBackCollar(lapels, body, shirt, lod, tops = null) {
  const C = BACK_COLLAR, Wb = weldMeshes([body]), Ws = weldMeshes([shirt]);
  // The coat's back neckline (its top, by angle) and the shirt collar's radius over it; round to
  // the lapels' gorges when they are known (a little past, under them).
  const K = C.K[Math.min(lod, 3)], taper = C.taper * Math.PI / 180;
  const span = tops?.length ? Math.max(...tops.map(({ point }) => Math.PI - Math.atan2(Math.abs(point[0]), point[2]))) + C.under * Math.PI / 180 : C.span * Math.PI / 180;
  const sector = (W, th, w) => { let best = null; for (let g = 0; g < W.G; g++) { let d = Math.abs(Math.atan2(W.P[g * 3], W.P[g * 3 + 2]) - th); if (d > Math.PI) d = 2 * Math.PI - d; if (d > w) continue; if (!best || W.P[g * 3 + 1] > W.P[best * 3 + 1]) best = g; } return best; };
  const cols = K + 1, rows = 5, P = [], N = [], UV = [], SI = [], SW = [], index = [];
  const part = Wb.parts[0], si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight;
  const memberOf = new Int32Array(Wb.G); for (let i = 0; i < part.group.length; i++) memberOf[part.group[i]] = i;
  const ring = [], raw = [];
  for (let c = 0; c < cols; c++) {
    const th = Math.PI - span + (2 * span) * (c / K), thw = ((th + Math.PI) % (2 * Math.PI)) - Math.PI;   // through the back (pi)
    const gb = sector(Wb, thw, 0.12), gs = sector(Ws, thw, 0.15);
    if (gb == null || gs == null) return null;
    raw.push({ th, thw, gb, yb: Wb.P[gb * 3 + 1], rb: Math.hypot(Wb.P[gb * 3], Wb.P[gb * 3 + 2]), rs: Math.hypot(Ws.P[gs * 3], Ws.P[gs * 3 + 2]) });
  }
  // The neckline it stands on, evened round the neck: read point by point (the highest of the
  // coat in each sector), it stepped up and down between columns, and the collar's two front
  // ends hung from it in torn ribbons ("the collar of the coats often have a jagged end", the
  // owner, 2026-11-29). Ends held.
  for (const key of ['yb', 'rb', 'rs']) for (let it = 0; it < C.even[Math.min(lod, 3)]; it++) {
    const T = raw.map((q) => q[key]);
    for (let c = 1; c + 1 < cols; c++) raw[c][key] = 0.25 * T[c - 1] + 0.5 * T[c] + 0.25 * T[c + 1];
    raw[0][key] = (2 * T[0] + T[1]) / 3; raw[cols - 1][key] = (2 * T[cols - 1] + T[cols - 2]) / 3;
  }
  for (let c = 0; c < cols; c++) {
    const { th, thw, gb, yb, rb, rs } = raw[c];
    const edge = Math.min(th - (Math.PI - span), (Math.PI + span) - th), k = Math.min(1, edge / taper), e = k * k * (3 - 2 * k);
    const h = C.height, f = C.fall;
    const rIn = Math.max(rs + C.gap, rb - 0.006);
    // Profile: the stand from the neckline up the shirt collar, then the fall turned back down over
    // it. Toward each end the collar lies down instead, out over the shoulder from the neckline
    // (`lie`), as the collar's leaf it runs on into does on the chest above the lapel (cutLapels).
    const stand = [[yb - 0.006, rIn], [yb + h * 0.5, rIn + 0.001], [yb + h, rIn + 0.003], [yb + h - 0.004, rIn + 0.008], [yb + h - f, rb + C.spread]];
    const lie = C.lie.map(([dy, dr], i) => [yb + dy, (i ? rb : rIn) + dr]);
    const prof = stand.map((q, i) => [lie[i][0] + (q[0] - lie[i][0]) * e, lie[i][1] + (q[1] - lie[i][1]) * e]);
    ring.push({ th: thw, prof, gb });
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const { th, prof, gb } = ring[c], [y, rad] = prof[r];
    P.push(Math.sin(th) * rad, y, Math.cos(th) * rad);
    const o = memberOf[gb]; for (let k = 0; k < 4; k++) { SI.push(si.getComponent(o, k)); SW.push(sw.normalized && sw.array.constructor === Uint8Array ? Math.round(sw.getComponent(o, k) * 255) : sw.getComponent(o, k)); }
    UV.push(c / K * 0.5, r / (rows - 1) * 0.05);
  }
  // Normals: outward, from the ring's own surface.
  const Pa = Float64Array.from(P), n = Pa.length / 3, Nn = new Float64Array(n * 3);
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < K; c++) { const a = r * cols + c, b = a + 1, d = a + cols, e2 = d + 1; index.push(a, d, b, b, d, e2); }
  for (let t = 0; t < index.length; t += 3) { const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3; const ux = Pa[b] - Pa[a], uy = Pa[b + 1] - Pa[a + 1], uz = Pa[b + 2] - Pa[a + 2], vx = Pa[c] - Pa[a], vy = Pa[c + 1] - Pa[a + 1], vz = Pa[c + 2] - Pa[a + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { Nn[q] += nx; Nn[q + 1] += ny; Nn[q + 2] += nz; } }
  // T-4367: wind the stand from its inner face, over the fold and down the outside.
  // The fall now faces out and its ends run opposite the lapel leaves at the seams.
  for (let i = 0; i < n; i++) { const l = Math.hypot(Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]) || 1; Nn[i * 3] /= l; Nn[i * 3 + 1] /= l; Nn[i * 3 + 2] /= l; }
  // T-4367: the two leaves were cut short of this band by several millimetres.
  // Join their last rows to its two ends with the original vertices, so the
  // seam remains closed however the neck turns relative to the shoulders.
  const first = lapels.geometry.attributes.position.count;
  for (const { side, first: leaf } of tops ?? []) {
    const end = side > 0 ? 0 : K, last = LAPEL.across.length - 1;
    for (let i = 0, j = 0; i < last || j < rows - 1;) {
      // appendGeometry offsets by first. Negative offsets name the existing leaf.
      const a = leaf + i - first, b = end + j * cols;
      if (i < last && (i + 1) * (rows - 1) <= (j + 1) * last) {
        if (side > 0) index.push(a, a + 1, b); else index.push(a, b, a + 1);
        i++;
      } else {
        if (side > 0) index.push(a, b + cols, b); else index.push(a, b, b + cols);
        j++;
      }
    }
  }
  appendGeometry(lapels, { P: Pa, N: Nn, UV, SI, SW, index });
  return { points: n, triangles: index.length / 3 };
}

/** Seams pressed into a coat: centre back, side backs and shoulders, each a shallow
 * groove (two narrow faces turned toward each other) laid just over the cloth in the coat's
 * own mesh and colour, so the light breaks along it as along a real seam. Found by rays from
 * the bind skeleton (shoulder joints, neck) onto the coat; a seam stops where the coat ends.
 * Near level only. Armholes are found from the coat's own skin, not by rays (the sleeve head is
 * too uneven drawn for a ray from the arm to find one clean line round it).
 * People H22 round 12 (the round 11 review: John Glessner's shoulder outline "ragged and looks torn"):
 * the groove's outer edges stood `lift` (1.3 mm) off the cloth, so seen edge-on, as on the outline
 * of a shoulder, each seam was a strip with daylight under it, and where the posed cloth rose or fell
 * under it the strip came and went. Its outer edges now go `edge` (0.5 mm) into the cloth and only
 * its middle stands over it (`lift` less `sink`, 0.5 mm): seen edge-on it is a low ridge on the
 * cloth, not a strip off it (tools/test_human_h22_round12.mjs: John's outer edge points more than
 * 0.5 mm off his posed coat, 437 of 568 before, 103 after). Its two faces turn no more sharply than
 * a walk's armpit allows (tools/test_human_drape.mjs, the coachman's folds).
 * People H22 round 15 (T-4727; the round 14 review, john-turn-f05 and -f06: black slits along the top
 * of the shoulder seam): the groove narrowed to its tip over `taper` 2 rows at an open end, but its two
 * faces kept their full turn to the last row, so each end was a short, steep notch facing away from
 * the light. It now narrows over 4 rows and the faces' turn fades with it (as the square of the
 * groove's width there), so an end lies shaded as the cloth: John's end-row points standing over the
 * cloth with their shading more than 12 degrees off it, 69 before, 25 after
 * (tools/test_human_h22_round15.mjs, Node only). */
export const SEAMED = /(frock_coat_body|coat_body|tailcoat_body)_lod0$/;
export const SEAM = Object.freeze({ half: 0.0016, lift: 0.0009, sink: 0.0004, tilt: 0.45, step: 0.008, gap: 0.03, edge: -0.0005, taper: 4, tip: 0.15 });
/* People H22 round 13 (the round 12 review, john-turn-f05/f06: the shoulder still "torn"): drawn on
 * the build server, the shoulder seam ran on over the armhole onto the sleeve head, so the two crossed
 * in an X on top of the shoulder, and each open seam stopped in a square end whose groove showed as a
 * dark nick. A ray seam now stops where it reaches the armhole (the coat's skin half the arm's,
 * ARMHOLE.level, as the armhole itself is found), each open end narrows and sinks into the cloth
 * over `taper` rows (to `tip` of its width, never a sliver), and the groove's faces turn `tilt` 0.45
 * (was 0.75): on a black coat a pressed seam is a faint line, not a cut. */
/** Front buttons of a frock coat, silk-covered like its facings: down the closing from the
 * lapels' break to the waist seam. */
export const FRONT_BUTTONS = Object.freeze({ coat: /frock_coat_body(_lod\d+)?$/, lapels: /frock_coat_lapels(_lod\d+)?$/, silk: /four_in_hand_tie(_lod\d+)?$/,
  count: 3, radius: 0.0075, dome: 0.003, lift: 0.0009, segments: [16, 12], rings: [3, 2] });

/** Bind positions of named bones (`upperarm_l`, `neck_01`, ...) from a skinned mesh's skeleton. */
function bindJoints(mesh) {
  const out = {}, M = new THREE.Matrix4(), v = new THREE.Vector3();
  (mesh.skeleton?.bones ?? []).forEach((b, i) => { M.copy(mesh.skeleton.boneInverses[i]).invert(); v.setFromMatrixPosition(M); out[b.name] = [v.x, v.y, v.z]; });
  return out;
}
/** A surface sampler over one welded mesh: ray hits, nearest point's normal, skin row and uv. */
function surfaceOf(mesh) {
  const W = weldMeshes([mesh]), cast = triangleGrid(W.P, W.tris, 0.03), near = pointGrid(W.P, 0.02), N = graphNormals(W.P, W.tris, W.G);
  const part = W.parts[0], memberOf = new Int32Array(W.G);
  for (let i = 0; i < part.group.length; i++) memberOf[part.group[i]] = i;
  const geo = mesh.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, uv = geo.attributes.uv;
  const toByte = sw.normalized && sw.array.constructor === Uint8Array;
  let tri = null;
  return {
    W,
    hit(o, d, far = 0.5) { const h = cast(o[0], o[1], o[2], d[0], d[1], d[2], far); return Number.isFinite(h) ? [o[0] + d[0] * h, o[1] + d[1] * h, o[2] + d[2] * h] : null; },
    at(p) { const g = near(p[0], p[1], p[2]); return g < 0 ? null : { g, n: [N[g * 3], N[g * 3 + 1], N[g * 3 + 2]], v: memberOf[g] }; },
    skin(v, SI, SW) { for (let k = 0; k < 4; k++) { SI.push(si.getComponent(v, k)); SW.push(toByte ? Math.round(sw.getComponent(v, k) * 255) : sw.getComponent(v, k)); } },
    /** The skin under a point on the surface, blended over the triangle it lies on (a coarse
     * level's nearest point can be a hand's breadth off and bend another way). */
    skinAt(p, SI, SW) {
      const g = near(p[0], p[1], p[2]); if (g < 0) { SI.push(0, 0, 0, 0); SW.push(toByte ? 255 : 1, 0, 0, 0); return; }
      if (!tri) { tri = Array.from({ length: W.G }, () => []); for (let t = 0; t < W.tris.length; t += 3) for (let k = 0; k < 3; k++) tri[W.tris[t + k]].push(t); }
      let best = null, bestOut = Infinity;
      for (const t of tri[g]) {
        const [a, b, c] = [W.tris[t], W.tris[t + 1], W.tris[t + 2]].map((q) => [W.P[q * 3], W.P[q * 3 + 1], W.P[q * 3 + 2]]);
        const v0 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v2 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
        const d00 = v0[0] * v0[0] + v0[1] * v0[1] + v0[2] * v0[2], d01 = v0[0] * v1[0] + v0[1] * v1[1] + v0[2] * v1[2], d11 = v1[0] * v1[0] + v1[1] * v1[1] + v1[2] * v1[2];
        const d20 = v2[0] * v0[0] + v2[1] * v0[1] + v2[2] * v0[2], d21 = v2[0] * v1[0] + v2[1] * v1[1] + v2[2] * v1[2], den = d00 * d11 - d01 * d01 || 1e-12;
        const y = (d11 * d20 - d01 * d21) / den, z = (d00 * d21 - d01 * d20) / den, x = 1 - y - z, out = -Math.min(0, x, y, z);
        if (out < bestOut) { bestOut = out; best = [[W.tris[t], x], [W.tris[t + 1], y], [W.tris[t + 2], z]]; }
      }
      if (!best) { this.skin(memberOf[g], SI, SW); return; }
      const acc = new Map();
      for (const [q, w0] of best) { const w = Math.min(1, Math.max(0, w0)), v = memberOf[q]; for (let k = 0; k < 4; k++) { const b = si.getComponent(v, k), x = sw.getComponent(v, k); if (x > 0) acc.set(b, (acc.get(b) ?? 0) + w * x); } }
      const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s2, e) => s2 + e[1], 0) || 1;
      if (toByte) { const q = top.map((e) => Math.round(e[1] / sum * 255)); q[0] += 255 - q.reduce((s2, v) => s2 + v, 0); for (let k = 0; k < 4; k++) { SI.push(top[k]?.[0] ?? 0); SW.push(top[k] ? q[k] : 0); } }
      else for (let k = 0; k < 4; k++) { SI.push(top[k]?.[0] ?? 0); SW.push(top[k] ? top[k][1] / sum : 0); }
    },
    uv(v, UV) { UV.push(uv ? uv.getX(v) : 0, uv ? uv.getY(v) : 0); },
  };
}
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The seam paths of a coat as rays: each path is a list of [origin, direction]. */
function seamRays(J, S) {
  const ul = J.upperarm_l, ur = J.upperarm_r, nk = J.neck_01, pv = J.pelvis;
  if (!ul || !ur || !nk || !pv) return [];
  const paths = [], dy = 0.004, bottom = pv[1] + 0.05, armY = ul[1], zc = (ul[2] + ur[2]) / 2;
  // Centre back, waist to neck.
  { const p = []; for (let y = bottom; y < nk[1] + 0.02; y += dy) p.push([[0, y, zc], [0, 0, -1]]); paths.push(p); }
  for (const side of [1, -1]) {
    const ax = Math.abs(side > 0 ? ul[0] : ur[0]);
    // Side back: from the waist a hand's width off centre, curving out into the back of the armhole.
    { const p = [], top = armY - 0.045, xw = 0.36 * ax, xa = 0.8 * ax;
      for (let y = bottom; y <= top; y += dy) { const u = (y - bottom) / (top - bottom); p.push([[side * (xw + (xa - xw) * u * u * u), y, zc], [0, 0, -1]]); }
      paths.push(p); }
    // Shoulder: neck to shoulder point along the top, a little behind the middle.
    { const p = []; for (let x = 0.4 * ax; x <= 0.97 * ax; x += dy) p.push([[side * x, armY + 0.35, zc - 0.012], [0, -1, 0]]); paths.push(p); }
  }
  void S;
  return paths;
}

/** One seam's groove along `pts` (points on the coat), appended to the arrays; `closed` joins
 * its ends. Skin rows are blended over the coat's triangle under each point, so the groove
 * bends with the cloth (a nearest point's row let it dip in and out as a dashed line walking). */
function groove(S, pts, A, closed = false) {
  const C = SEAM, { P, N, UV, SI, SW, index } = A, base = P.length / 3, m = pts.length; let rows = 0;
  for (let i = 0; i < m; i++) {
    const p = pts[i], a = pts[closed ? (i - 1 + m) % m : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % m : Math.min(m - 1, i + 1)], here = S.at(p);
    const n = here ? here.n : [0, 0, 1], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), sv = unit(cross(n, t));
    const e = closed ? 1 : C.tip + (1 - C.tip) * smooth01(Math.min(i, m - 1 - i) / C.taper);
    // (round 15) the faces' turn fades out with the groove toward an open end, so the end lies shaded as the cloth
    const tl = C.tilt * (closed ? 1 : ((e - C.tip) / (1 - C.tip)) ** 2);
    const nl = unit([n[0] - tl * sv[0], n[1] - tl * sv[1], n[2] - tl * sv[2]]), nr = unit([n[0] + tl * sv[0], n[1] + tl * sv[1], n[2] + tl * sv[2]]);
    // Four points a row: outer left, inner left, inner right, outer right (inner pair shares a place).
    const lift = (k) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
    const ol = lift(C.edge), mid = lift(C.edge + (C.lift - C.sink - C.edge) * e), or = lift(C.edge);
    const sk = [], sw = []; S.skinAt(p, sk, sw);
    for (const [q, nn, off] of [[ol, nl, C.half * e], [mid, nl, 0], [mid, nr, 0], [or, nr, -C.half * e]]) {
      P.push(q[0] + sv[0] * off, q[1] + sv[1] * off, q[2] + sv[2] * off); N.push(...nn);
      SI.push(...sk); SW.push(...sw); if (here) S.uv(here.v, UV); else UV.push(0, 0);
    }
    rows++;
  }
  const segs = closed ? rows : rows - 1;
  for (let i = 0; i < segs; i++) { const a = base + i * 4, b = base + ((i + 1) % rows) * 4; index.push(a, a + 1, b, a + 1, b + 1, b, a + 2, a + 3, b + 2, a + 3, b + 3, b + 2); }
  return rows;
}

/** Points along a run of cloth at an even step. */
function evenStep(r, step) {
  const pts = [r[0]]; let acc = 0;
  for (let i = 1; i < r.length; i++) { acc += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1], r[i][2] - r[i - 1][2]); if (acc >= step) { pts.push(r[i]); acc = 0; } }
  return pts;
}

/** Armholes: where the coat's cloth turns from the body's to the arm's (its skin half the arm's),
 * a closed line round each shoulder, evened along itself and laid back on the cloth. */
export const ARMHOLE = Object.freeze({ arm: /^(upperarm|lowerarm|hand)/, level: 0.5, even: 24, min: 0.25 });
/** Each welded point's skin on one side's arm (its upper arm, forearm and hand), by side (1 left, -1 right). */
function armWeights(S, coat) {
  const W = S.W, part = W.parts[0], geo = coat.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, bones = coat.skeleton?.bones ?? [];
  const memberOf = new Int32Array(W.G).fill(-1); for (let i = 0; i < part.group.length; i++) if (memberOf[part.group[i]] < 0) memberOf[part.group[i]] = i;
  const armOf = (side) => { const a = new Float64Array(W.G), sfx = side > 0 ? '_l' : '_r'; for (let g = 0; g < W.G; g++) { const v = memberOf[g]; if (v < 0) continue; for (let k = 0; k < 4; k++) { const b = bones[si.getComponent(v, k)]; if (b && ARMHOLE.arm.test(b.name) && b.name.endsWith(sfx)) a[g] += sw.getComponent(v, k); } } return a; };
  return { 1: armOf(1), [-1]: armOf(-1) };
}
function armholes(S, coat, arms = armWeights(S, coat)) {
  const W = S.W;
  const out = [];
  for (const side of [1, -1]) {
    const a = arms[side], L = ARMHOLE.level, seg = new Map(), pt = new Map();
    const cut = (i, j) => { const k = i < j ? `${i}_${j}` : `${j}_${i}`; if (!pt.has(k)) { const f = (L - a[i]) / (a[j] - a[i]); pt.set(k, [0, 1, 2].map((d) => W.P[i * 3 + d] + (W.P[j * 3 + d] - W.P[i * 3 + d]) * f)); } return k; };
    for (let t = 0; t < W.tris.length; t += 3) {
      const v = [W.tris[t], W.tris[t + 1], W.tris[t + 2]], ks = [];
      for (let e = 0; e < 3; e++) { const i = v[e], j = v[(e + 1) % 3]; if ((a[i] < L) !== (a[j] < L)) ks.push(cut(i, j)); }
      if (ks.length === 2) { (seg.get(ks[0]) ?? seg.set(ks[0], []).get(ks[0])).push(ks[1]); (seg.get(ks[1]) ?? seg.set(ks[1], []).get(ks[1])).push(ks[0]); }
    }
    // The longest chain is the armhole.
    const seen = new Set(); let best = [];
    for (const k0 of seg.keys()) {
      if (seen.has(k0)) continue;
      const chain = [k0]; seen.add(k0); let cur = k0;
      for (;;) { const nx = (seg.get(cur) ?? []).find((k) => !seen.has(k)); if (!nx) break; chain.push(nx); seen.add(nx); cur = nx; }
      if (chain.length > best.length) best = chain;
    }
    if (best.length < 12) continue;
    const loop = best.map((k) => pt.get(k).slice()), m = loop.length;
    const closed = Math.hypot(...[0, 1, 2].map((d) => loop[0][d] - loop[m - 1][d])) < 0.02;
    for (let it = 0; it < ARMHOLE.even; it++) { const T = loop.map((p) => p.slice()); for (let i = 0; i < m; i++) { if (!closed && (i === 0 || i === m - 1)) continue; const p0 = loop[(i - 1 + m) % m], p1 = loop[(i + 1) % m]; for (let d = 0; d < 3; d++) T[i][d] = 0.5 * loop[i][d] + 0.25 * (p0[d] + p1[d]); } loop.splice(0, m, ...T); }
    // Back on the cloth: each point to the coat's surface under it, along the normal there.
    const on = loop.map((p) => { const at = S.at(p); if (!at) return p; const n = at.n, h = S.hit([p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02], [-n[0], -n[1], -n[2]], 0.04); return h ?? p; });
    out.push({ pts: evenStep(on, SEAM.step), closed });
  }
  return out;
}

function buildSeams(coat, body) {
  const S = surfaceOf(coat), J = bindJoints(body), C = SEAM, arms = armWeights(S, coat);
  const A = { P: [], N: [], UV: [], SI: [], SW: [], index: [] };
  // (round 13) a ray seam's hit on the arm's side of an armhole is no hit: the seam stops there
  const onArm = (h) => { const at = S.at(h); return !!at && Math.max(arms[1][at.g], arms[-1][at.g]) >= ARMHOLE.level; };
  let seams = 0; const rows = [];
  for (const path of seamRays(J, S)) {
    // Hits, then a resample at an even step along the cloth.
    const hits = [];
    for (const [o, d] of path) { const h = S.hit(o, d); hits.push(h && !onArm(h) ? h : null); }
    const runs = []; let run = [];
    for (const h of hits) { if (h && (!run.length || Math.hypot(h[0] - run.at(-1)[0], h[1] - run.at(-1)[1], h[2] - run.at(-1)[2]) < C.gap)) run.push(h); else { if (run.length > 3) runs.push(run); run = h ? [h] : []; } }
    if (run.length > 3) runs.push(run);
    for (const r of runs) { const pts = evenStep(r, C.step); if (pts.length < 3) continue; groove(S, pts, A); seams++; rows.push(pts.length); }
  }
  const ray = A.P.length / 3;
  for (const { pts, closed } of armholes(S, coat, arms)) if (pts.length >= 8) { groove(S, pts, A, closed); seams++; }
  const { P, N, UV, SI, SW, index } = A;
  if (!index.length) return null;
  // Face outward: the triangles' winding toward their normals.
  const Pa = Float64Array.from(P);
  let agree = 0; for (let t = 0; t < index.length; t += 3) { const i0 = index[t] * 3, i1 = index[t + 1] * 3, i2 = index[t + 2] * 3; const f = cross([Pa[i1] - Pa[i0], Pa[i1 + 1] - Pa[i0 + 1], Pa[i1 + 2] - Pa[i0 + 2]], [Pa[i2] - Pa[i0], Pa[i2 + 1] - Pa[i0 + 1], Pa[i2 + 2] - Pa[i0 + 2]]); agree += Math.sign(f[0] * N[i0] + f[1] * N[i0 + 1] + f[2] * N[i0 + 2]); }
  if (agree < 0) for (let t = 0; t < index.length; t += 3) { const q = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = q; }
  appendGeometry(coat, { P: Pa, N: Float64Array.from(N), UV, SI, SW, index });
  return { seams, points: Pa.length / 3, armholes: Pa.length / 3 - ray, rows };
}

function buildFrontButtons(coat, lapels, silk, lod, brk0 = null, C = FRONT_BUTTONS) {
  const S = surfaceOf(coat), Wl = brk0 == null ? weldMeshes([lapels]) : null;
  // The lapels' break (their lowest point in front) to the waist seam (the coat body's bottom in front).
  let brk = brk0 ?? Infinity; if (brk0 == null) for (let g = 0; g < Wl.G; g++) if (Wl.P[g * 3 + 2] > 0.05 && Math.abs(Wl.P[g * 3]) < 0.04) brk = Math.min(brk, Wl.P[g * 3 + 1]);
  let low = Infinity; for (let g = 0; g < S.W.G; g++) if (S.W.P[g * 3 + 2] > 0.05 && Math.abs(S.W.P[g * 3]) < 0.04) low = Math.min(low, S.W.P[g * 3 + 1]);
  if (!Number.isFinite(brk) || !Number.isFinite(low) || brk - low < 0.06) return null;
  const segs = C.segments[Math.min(lod, 1)], rings = C.rings[Math.min(lod, 1)], P = [], N = [], UV = [], SI = [], SW = [], index = [];
  const top = brk - 0.012, bot = low + 0.025;
  for (let b = 0; b < C.count; b++) {
    const y = top - (top - bot) * (b / (C.count - 1));
    // Offset the vest fastening onto the placket. The centre itself
    // can be a gap between the two fronts on the fine level.
    const h = S.hit([coat === silk ? 0.005 : 0, y, 0], [0, 0, 1]); if (!h) continue;
    const here = S.at(h); if (!here) continue;
    const n = unit(here.n[2] > 0 ? here.n : [0, 0, 1]), e1 = unit(cross([0, 1, 0], n)), e2 = cross(n, e1);
    const base = P.length / 3;
    // A dome: centre, then rings out to the rim (the rim just over the cloth).
    for (let r = 0; r <= rings; r++) {
      const f = r / rings, rad = C.radius * Math.sin(f * Math.PI / 2), up = C.lift + C.dome * Math.cos(f * Math.PI / 2);
      const cnt = r === 0 ? 1 : segs;
      for (let k = 0; k < cnt; k++) {
        const a = (k / segs) * 2 * Math.PI, ca = Math.cos(a) * rad, sa = Math.sin(a) * rad;
        P.push(h[0] + n[0] * up + e1[0] * ca + e2[0] * sa, h[1] + n[1] * up + e1[1] * ca + e2[1] * sa, h[2] + n[2] * up + e1[2] * ca + e2[2] * sa);
        const tilt = Math.sin(f * Math.PI / 2) * 0.9, dir = [Math.cos(a), Math.sin(a)];
        N.push(...unit([n[0] + tilt * (e1[0] * dir[0] + e2[0] * dir[1]), n[1] + tilt * (e1[1] * dir[0] + e2[1] * dir[1]), n[2] + tilt * (e1[2] * dir[0] + e2[2] * dir[1])]));
        if (coat === silk) S.skinAt(h, SI, SW); else S.skin(here.v, SI, SW);
        UV.push(0.5, 0.5);
      }
    }
    for (let k = 0; k < segs; k++) index.push(base, base + 1 + k, base + 1 + (k + 1) % segs);
    for (let r = 1; r < rings; r++) for (let k = 0; k < segs; k++) {
      const a = base + 1 + (r - 1) * segs + k, b = base + 1 + (r - 1) * segs + (k + 1) % segs, c = a + segs, d = b + segs;
      index.push(a, c, b, b, c, d);
    }
  }
  if (!index.length) return null;
  const Pa = Float64Array.from(P);
  let agree = 0; for (let t = 0; t < index.length; t += 3) { const i0 = index[t] * 3, i1 = index[t + 1] * 3, i2 = index[t + 2] * 3; const f = cross([Pa[i1] - Pa[i0], Pa[i1 + 1] - Pa[i0 + 1], Pa[i1 + 2] - Pa[i0 + 2]], [Pa[i2] - Pa[i0], Pa[i2 + 1] - Pa[i0 + 1], Pa[i2 + 2] - Pa[i0 + 2]]); agree += Math.sign(f[0] * N[i0] + f[1] * N[i0 + 1] + f[2] * N[i0 + 2]); }
  if (agree < 0) for (let t = 0; t < index.length; t += 3) { const q = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = q; }
  appendGeometry(silk, { P: Pa, N: Float64Array.from(N), UV, SI, SW, index }, coat !== silk);
  return { buttons: Pa.length / (3 * (1 + rings * segs)), points: Pa.length / 3 };
}

/** Pressed pieces (lapels, revers) move as the coat under them moves: each of their points takes
 * the skin rows of the nearest point of the coat's body (its shoulders evened first). Drawn, a
 * lapel's peak beside the neck was bound to the upper arm more than the coat under it was, and
 * swung out over the shoulder as the arm came down from the bind pose (a flap, read as a lump). */
export const PRESSED = Object.freeze([
  { piece: /frock_coat_lapels(_lod\d+)?$/, on: /frock_coat_body(_lod\d+)?$/ },
  { piece: /tailcoat_lapels(_lod\d+)?$/, on: /tailcoat_body(_lod\d+)?$/ },
  { piece: /lady_jacket_revers(_lod\d+)?$/, on: /lady_jacket_body(_lod\d+)?$/ },
]);
/** A drawn silk facing's point this near a drawn lapel's is a copy of it (human-frockcoat.js). */
export const FACING_COPY_M = 0.004;

/** Copy skin rows onto `target`'s vertices from the nearest vertex of `source` (bones matched by
 * name). Returns the vertices changed. */
function weightsFrom(target, source) {
  const Ps = bindPositions(source), near = pointGrid(Ps, 0.02), Pt = bindPositions(target);
  const ssi = source.geometry.attributes.skinIndex, ssw = source.geometry.attributes.skinWeight, tsi = target.geometry.attributes.skinIndex, tsw = target.geometry.attributes.skinWeight;
  const local = new Map(target.skeleton.bones.map((b, i) => [b.name, i])), sBones = source.skeleton.bones;
  let changed = 0;
  for (let i = 0; i < Pt.length / 3; i++) {
    const x = Pt[i * 3], y = Pt[i * 3 + 1], z = Pt[i * 3 + 2];
    const j = near(x, y, z); if (j < 0) continue;
    const row = [];
    for (let k = 0; k < 4; k++) { const nm = sBones[ssi.getComponent(j, k)]?.name, w = ssw.getComponent(j, k); if (nm && local.has(nm) && w > 0) row.push([local.get(nm), w]); }
    if (!row.length) continue;
    const sum = row.reduce((a, [, w]) => a + w, 0);
    let q = row.map(([b, w]) => [b, w / sum]);
    if (tsw.normalized && tsw.array.constructor === Uint8Array) { const ints = q.map(([, w]) => Math.floor(w * 255)); let rest = 255 - ints.reduce((a, b) => a + b, 0); for (let k = 0; rest > 0; k = (k + 1) % ints.length, rest--) ints[k]++; q = q.map(([b], k) => [b, ints[k] / 255]); }
    for (let k = 0; k < 4; k++) { const e = q[k]; tsi.setComponent(i, k, e ? e[0] : 0); tsw.setComponent(i, k, e ? e[1] : 0); }
    changed++;
  }
  if (changed) { tsi.needsUpdate = true; tsw.needsUpdate = true; }
  return changed;
}

/** A coat's skin rows evened round each shoulder: drawn, the sleeve head went from the body's
 * bones to the upper arm's within a centimetre or two, so bringing the arm down from the bind
 * pose folded the cloth at the shoulder's point into a ledge. Evened over the cloth within
 * `reach` of the shoulder joint (fading out over `fade`), it rounds over the shoulder instead. */
export const SHOULDERED = /(frock_coat_body|coat_body|tailcoat_body|jacket_body|skeleton_jacket|child_jacket)(_lod\d+)?$/;
export const SHOULDER_EVEN = Object.freeze({ reach: 0.07, fade: 0.06, iters: 24 });

function evenShoulders(coat, J) {
  const C = SHOULDER_EVEN, W = weldMeshes([coat]), part = W.parts[0], si = coat.geometry.attributes.skinIndex, sw = coat.geometry.attributes.skinWeight;
  const joints = ['upperarm_l', 'upperarm_r'].map((n) => J[n]).filter(Boolean);
  if (!joints.length) return 0;
  const memberOf = new Int32Array(W.G).fill(-1); for (let i = 0; i < part.group.length; i++) if (memberOf[part.group[i]] < 0) memberOf[part.group[i]] = i;
  const mask = new Float64Array(W.G);
  for (let g = 0; g < W.G; g++) { let d = Infinity; for (const j of joints) d = Math.min(d, Math.hypot(W.P[g * 3] - j[0], W.P[g * 3 + 1] - j[1], W.P[g * 3 + 2] - j[2])); mask[g] = 1 - Math.max(0, Math.min(1, (d - C.reach) / C.fade)); }
  const active = []; for (let g = 0; g < W.G; g++) if (mask[g] > 0) active.push(g);
  if (!active.length) return 0;
  let w = new Array(W.G).fill(null);
  const rowOf = (i) => { const m = new Map(); for (let k = 0; k < 4; k++) { const v = sw.getComponent(i, k); if (v > 0) m.set(si.getComponent(i, k), (m.get(si.getComponent(i, k)) ?? 0) + v); } return m; };
  const need = new Set(active); for (const g of active) for (const h of W.nb[g]) need.add(h);
  for (const g of need) w[g] = rowOf(memberOf[g]);
  for (let it = 0; it < C.iters; it++) {
    const next = w.slice();
    for (const g of active) {
      const acc = new Map(); let c = 0;
      for (const h of W.nb[g]) { if (!w[h]) continue; c++; for (const [b, v] of w[h]) acc.set(b, (acc.get(b) ?? 0) + v); }
      if (!c) continue;
      const out = new Map(), k = 0.5 * mask[g];
      for (const [b, v] of w[g]) out.set(b, v * (1 - k));
      for (const [b, v] of acc) out.set(b, (out.get(b) ?? 0) + k * v / c);
      next[g] = out;
    }
    w = next;
  }
  const byte = sw.normalized && sw.array.constructor === Uint8Array;
  for (const g of active) {
    let q = [...w[g]].sort((a, b) => b[1] - a[1]).slice(0, 4); const sum = q.reduce((a, [, v]) => a + v, 0) || 1; q = q.map(([b, v]) => [b, v / sum]);
    if (byte) { const ints = q.map(([, v]) => Math.floor(v * 255)); let rest = 255 - ints.reduce((a, b) => a + b, 0); for (let k = 0; rest > 0; k = (k + 1) % ints.length, rest--) ints[k]++; q = q.map(([b], k) => [b, ints[k] / 255]); }
    for (const [pp, i] of W.members[g]) { void pp; for (let k = 0; k < 4; k++) { const e = q[k]; si.setComponent(i, k, e ? e[0] : 0); sw.setComponent(i, k, e ? e[1] : 0); } }
  }
  si.needsUpdate = true; sw.needsUpdate = true;
  return active.length;
}

/** T-4732 (People H24 follow-up: John's pinstripes jog at the lapel notch, materials/wool-r13-lapel):
 * a frock coat's chest panel carried on the collarbone, not the upper arm, in front, beside the
 * neck. The new lapels take the coat's skin rows (cutLapels), all but their rolled edge, which is
 * held on the chest; where the coat under the notch still carried 10 to 15% of the upper arm, the
 * lapel's face beside that edge moved some 20 mm as the arm came down from the bind pose and the
 * edge did not, and every stripe on it broke into a Z at the notch. As a lady's jacket's front is
 * (fitJacketFront, T-4379): the arm's share moved to the collarbone of its side, all of it within
 * span[0] of half the shoulders' span and none past span[1], from `drop[0]` below the neck joint
 * (none) to `drop[1]` (all), and from `front[0]` in front of the neck joint (none) to `front[1]`
 * (all), so the tops of the shoulders keep the arm. The span's fade is wide (round 14's picture run 2,
 * 53165810502, materials/wool-r14-lapel: at .46 to .84 the stripes bent in chevrons on the chest
 * where the held panel met the shoulder; at .3 to 1.1 the worst strain there is under the coat's own
 * before the hold). The waistcoat under such a coat is held the
 * same way (`under`), or it came out through the coat and lapel beside the notch (round 14's picture
 * run 1, 53149012361, materials/wool-r14-lapel-yawm16, with the coat alone held); and once they are
 * cut, the lapels, the collar leaves kept from the export and the silk facings over the coat, which
 * carried a quarter of the upper arm and slid 24 mm over it, keep no more of the arm than the coat
 * under them (`ref`). (With the front starting behind the neck joint, the shirt's cut edges at the
 * waistcoat's shoulders came off it in a reach; test_human_neckwear_motion's seated-edge bound.) */
export const CHEST_HELD = Object.freeze({ coat: /frock_coat_body(_lod\d+)?$/, under: /_(waistcoat|vest)[a-z0-9_]*?(_lod\d+)?$/, span: [0.3, 1.1], drop: [0.2, 0.1], front: [0.01, 0.05] });
/** `ref` (a held coat's surfaceOf): a piece laid over that coat keeps no more of the upper arm than
 * the coat under it has kept, so the two move as one (the lapels and facings, from the export's own
 * weights, over the coat's held rows); without it, the arm's share goes by the panel's fade alone. */
function holdChest(coat, J, ref = null, below = Infinity) {
  const C = CHEST_HELD, neck = J.neck_01, ul = J.upperarm_l, ur = J.upperarm_r;
  if (!neck || !ul || !ur) return 0;
  const half = Math.abs(ul[0] - ur[0]) / 2, bones = coat.skeleton.bones, P = bindPositions(coat);
  const cl = { l: bones.findIndex((b) => b.name === 'clavicle_l'), r: bones.findIndex((b) => b.name === 'clavicle_r') };
  const { skinIndex: si, skinWeight: sw } = coat.geometry.attributes;
  if (!(half > 0) || cl.l < 0 || cl.r < 0 || !si || !sw) return 0;
  const S = THREE.MathUtils.smoothstep, bytes = sw.normalized && sw.array.constructor === Uint8Array;
  let moved = 0;
  for (let i = 0; i < P.length / 3; i++) {
    const x = P[i * 3], span = Math.abs(x) / half;
    const k = (1 - S(span, C.span[0], C.span[1])) * S(P[i * 3 + 1] - neck[1], -C.drop[0], -C.drop[1]) * S(P[i * 3 + 2] - neck[2], C.front[0], C.front[1]);
    if (!(k > 0) || P[i * 3 + 1] - neck[1] > below || (ref && !ref.at([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]))) continue;
    let f = k;
    if (ref) {
      let own = 0, under = 0; const RI = [], RW = [];
      for (let j = 0; j < 4; j++) if (/^upperarm_/.test(bones[si.getComponent(i, j)]?.name ?? '')) own += sw.getComponent(i, j);
      ref.skinAt([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], RI, RW);
      const total = RW.reduce((a, b) => a + b, 0) || 1;
      for (let j = 0; j < 4; j++) if (/^upperarm_/.test(bones[RI[j]]?.name ?? '')) under += RW[j] / total;
      f = own > under ? 1 - under / own : 0;
    }
    const row = new Map(); let arm = 0;
    for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (!(w > 0)) continue; const b = si.getComponent(i, j);
      if (/^upperarm_/.test(bones[b]?.name ?? '')) { arm += w * f; row.set(b, (row.get(b) ?? 0) + w * (1 - f)); } else row.set(b, (row.get(b) ?? 0) + w); }
    if (!(arm > 0)) continue;
    const c = x >= 0 ? cl.l : cl.r; row.set(c, (row.get(c) ?? 0) + arm);
    let q = [...row].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 4); const sum = q.reduce((a, [, w]) => a + w, 0) || 1; q = q.map(([b, w]) => [b, w / sum]);
    if (bytes) { const ints = q.map(([, w]) => Math.floor(w * 255)); let rest = 255 - ints.reduce((a, b) => a + b, 0); for (let j = 0; rest > 0; j = (j + 1) % ints.length, rest--) ints[j]++; q = q.map(([b], j) => [b, ints[j] / 255]); }
    for (let j = 0; j < 4; j++) { const e = q[j]; si.setComponent(i, j, e ? e[0] : 0); sw.setComponent(i, j, e ? e[1] : 0); }
    moved++;
  }
  if (moved) { si.needsUpdate = true; sw.needsUpdate = true; }
  return moved;
}

// T-4393. Folding this jacket down from its T pose doubles the cloth
// back on itself in front of each sleeve. Ease that panel before the
// underarm tuck, leaving the cut edges, lapels and bone weights alone.
// Distances are in half shoulder spans, in the jacket's bind frame.
function easeSleeveFront(W, joints, half) {
  const band = [], { P, nb, edgeNb } = W;
  for (let g = 0; g < W.G; g++) {
    if (edgeNb[g].length || !nb[g].length) continue;
    const i = 3 * g, x = P[i] / half;
    const joint = x < 0 ? joints.upperarm_r : joints.upperarm_l;
    const y = (P[i + 1] - joint[1]) / half, z = (P[i + 2] - joint[2]) / half;
    const radius = Math.hypot((Math.abs(x) - 1.05) / 0.66, (y + 0.08) / 0.64, (z - 0.54) / 0.60);
    if (radius < 1) band.push({ i, neighbours: nb[g], weight: 0.55 * (1 - THREE.MathUtils.smoothstep(radius, 0.53, 1)) });
  }
  // Read the previous pass throughout, so neither sleeve depends on
  // vertex order. Only the moving strip needs a second copy. Stop at
  // eight passes to keep the shirtwaist covered with hands behind.
  const next = new Float64Array(band.length * 3);
  for (let pass = 0; pass < 8; pass++) {
    let k = 0;
    for (const { i, neighbours, weight } of band) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (const j of neighbours) sum += P[3 * j + c];
        next[k++] = P[i + c] + weight * (sum / neighbours.length - P[i + c]);
      }
    }
    k = 0;
    for (const { i } of band) for (let c = 0; c < 3; c++) P[i + c] = next[k++];
  }
}

// T-4379. The shirtwaist is a separate piece. Dropping the arms pulled
// the jacket's opening outwards at the clavicles and folded its revers
// through the jacket. Move both edges together, keeping the lace tucked
// inside the opening, and leave room for the thickness of the folded edge.
function fitJacketFront(coat, revers) {
  const J = bindJoints(coat), neck = J.neck_01;
  if (!neck || !J.upperarm_l || !J.upperarm_r) return;
  const half = Math.abs(J.upperarm_l[0] - J.upperarm_r[0]) / 2;
  if (!(half > 0)) return;
  const { skinIndex: si, skinWeight: sw } = coat.geometry.attributes;
  const bones = coat.skeleton.bones;
  for (const mesh of [coat, revers]) {
    const W = weldMeshes([mesh]);
    for (let g = 0; g < W.G; g++) {
      const i = g * 3, x = W.P[i], y = W.P[i + 1] - neck[1], z = W.P[i + 2] - neck[2];
      const span = Math.abs(x) / half;
      if (span >= 0.84) continue;
      // A 12 mm overlap at the corner of the V, fading across the shoulder.
      const r = Math.hypot((span - 0.39) / 0.30, (y - 0.006) / 0.09, (z - 0.06) / 0.075);
      const overlap = Math.max(0, 1 - r * r);
      W.P[i] -= Math.sign(x) * 0.012 * overlap * overlap;
      if (mesh === revers) {
        const roll = THREE.MathUtils.smoothstep(y, -0.21, -0.06);
        W.P[i + 1] += 0.0025 * roll;
        W.P[i + 2] += 0.003 * roll;
        continue;
      }
      // In the chest panel the clavicle carries the seam. Return the
      // weight to the arm gradually before the sleeve starts.
      const blend = (1 - THREE.MathUtils.smoothstep(span, 0.46, 0.84))
        * THREE.MathUtils.smoothstep(y, -0.20, -0.10);
      if (!blend) continue;
      for (const [, v] of W.members[g]) {
        let arm = -1, cl = -1;
        for (let k = 0; k < 4; k++) {
          const name = bones[si.getComponent(v, k)]?.name;
          if (name?.startsWith('upperarm_')) arm = k;
          if (name?.startsWith('clavicle_')) cl = k;
        }
        if (arm < 0 || cl < 0) continue;
        const transfer = sw.getComponent(v, arm) * blend;
        sw.setComponent(v, arm, sw.getComponent(v, arm) - transfer);
        sw.setComponent(v, cl, sw.getComponent(v, cl) + transfer);
      }
    }
    if (mesh === coat) easeSleeveFront(W, J, half);
    writeBack(W, graphNormals(W.P, W.tris, W.G));
  }
  sw.needsUpdate = true;
}

/** A lapel lies on the chest: drawn, the peaks of a frock coat's reached up over the top of the
 * shoulder beside the neck and showed from behind. Its triangles lying wholly out past half the
 * shoulders' span and above the collarbone joints are left out. */
function offShoulders(mesh, J) {
  const ul = J.upperarm_l, ur = J.upperarm_r, cl = J.clavicle_l ?? J.clavicle_r; if (!ul || !ur || !cl) return 0;
  const half = 0.25 * Math.abs(ul[0] - ur[0]), top = cl[1] + 0.01, P = bindPositions(mesh), idx = mesh.geometry.index.array, kept = [];
  const over = (i) => Math.abs(P[i * 3]) > half && P[i * 3 + 1] > top;
  for (let t = 0; t < idx.length; t += 3) if (!(over(idx[t]) && over(idx[t + 1]) && over(idx[t + 2]))) kept.push(idx[t], idx[t + 1], idx[t + 2]);
  if (kept.length === idx.length) return 0;
  mesh.geometry.setIndex(new THREE.BufferAttribute(new (idx.constructor)(kept), 1));
  return (idx.length - kept.length) / 3;
}

/** A frock coat's lapels cut again: drawn, each was some 120 points, folded and creased, with a
 * silk copy of its face that shone on every crease. Now each is a smooth strip laid on the coat
 * from the break (the top button) up the coat's own front edge to the gorge beside the neck,
 * widening to `width` across the chest and squared off at its point, rolled over at the front
 * edge, faced in silk all over (in the silk's mesh); the drawn lapels and their facings are
 * left out. Every level, at its own fineness. */
export const LAPEL = Object.freeze({ piece: /frock_coat_lapels(_lod\d+)?$/, coat: /frock_coat_body(_lod\d+)?$/, silk: /four_in_hand_tie(_lod\d+)?$/,
  width: 0.062, widest: 0.62, press: 6, notch: 0.8, pointW: 0.78, leaf: [0.45, 0.65, 0.2, 0.55], leafLift: 0.0012, front: 0.045, neckZ: 0, even: 6, rows: [44, 26, 14, 8], under: 0.003, fade: 0.012, drop: 0.006, silkRoughness: 0.75, flat: 0.85,
  across: [[-0.12, 0.0008], [0, 0.0034], [0.08, 0.0044], [0.22, 0.0038], [0.45, 0.0034], [0.7, 0.0033], [0.9, 0.0031], [1, 0.0016]], lods: [0, 0, 1, 2],
  // People H22 round 11: the facing's shading normals evened over its grid, `pressNormals` passes
  // at the nearest level (fewer at a coarser level, by its rows), and the collar leaf kept
  // `leafOver` in front of the lapel's top where it lies over it, from nothing at their seam over
  // `seam` metres (seatLeaf).
  pressNormals: 24, leafOver: 0.0025, seam: 0.012, evenAlong: 0.01 });

/** People H22 round 11 (T-4308). The MacBook check on dev (Metal and software drawing alike) and
 * the build-server pictures showed John Glessner's lapel facings blotchy: cloudy light and dark
 * patches across the silk. Each row's normal is the coat's under it, which a coarse coat steps
 * from row to row (2 to 2.6 degrees between neighbouring rows on average, up to 16 at LOD0, 24 at
 * LOD1, tools/test_human_h22_round11.mjs), and a silk's highlight shows every step. A pressed
 * facing is one smooth surface: its normals are evened over the strip's grid (rows of `cols`
 * points), each pass half its own and half its neighbours' along and across, kept unit length. */
function evenFacing(N, n, cols, passes) {
  for (let it = 0; it < passes; it++) {
    const M = Float64Array.from(N);
    for (let i = 0; i < n; i++) {
      const c = i % cols, nb = [];
      if (c > 0) nb.push(i - 1); if (c + 1 < cols) nb.push(i + 1);
      if (i - cols >= 0) nb.push(i - cols); if (i + cols < n) nb.push(i + cols);
      let x = 0, y = 0, z = 0; for (const j of nb) { x += M[j * 3]; y += M[j * 3 + 1]; z += M[j * 3 + 2]; }
      const k = nb.length || 1; x = 0.5 * M[i * 3] + 0.5 * x / k; y = 0.5 * M[i * 3 + 1] + 0.5 * y / k; z = 0.5 * M[i * 3 + 2] + 0.5 * z / k;
      const l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
    }
  }
}

/** Before refining: the drawn lapels and their silk facings left out. Returns the break height. */
function clearLapels(lapels, silk, fit) {
  const Pl = bindPositions(lapels), idxL = lapels.geometry.index.array;
  const used = new Uint8Array(Pl.length / 3); for (let t = 0; t < idxL.length; t++) used[idxL[t]] = 1;
  let brk = Infinity; for (let i = 0; i < used.length; i++) if (used[i] && Pl[i * 3 + 2] > 0.05 && Math.abs(Pl[i * 3]) < 0.04) brk = Math.min(brk, Pl[i * 3 + 1]);
  if (silk) {
    const idx = silk.geometry.index.array, kept = [];
    // The frock-coat pass appended its facings, then its hip buttons. Remove
    // that exact facing span. A nearby-point test misses the turned edges.
    const end = silk.geometry.attributes.position.count - (fit?.buttons?.vertices ?? 0), start = end - (fit?.facing?.vertices ?? 0);
    let onLapel = (i) => i >= start && i < end;
    if (!(start < end && start >= 0)) {
      // Older or unfitted meshes have no recorded facing span.
      const Ps = bindPositions(silk), near = pointGrid(Pl, 0.02);
      onLapel = (i) => {
        const j = near(Ps[i * 3], Ps[i * 3 + 1], Ps[i * 3 + 2]);
        return j >= 0 && used[j] && Math.hypot(Pl[j * 3] - Ps[i * 3], Pl[j * 3 + 1] - Ps[i * 3 + 1], Pl[j * 3 + 2] - Ps[i * 3 + 2]) < FACING_COPY_M;
      };
    }
    for (let t = 0; t < idx.length; t += 3) if (!(onLapel(idx[t]) && onLapel(idx[t + 1]) && onLapel(idx[t + 2]))) kept.push(idx[t], idx[t + 1], idx[t + 2]);
    silk.geometry.setIndex(new THREE.BufferAttribute(new (idx.constructor)(kept), 1));
  }
  lapels.geometry.setIndex(new THREE.BufferAttribute(new (idxL.constructor)(0), 1));
  lapels.geometry.userData = { ...lapels.geometry.userData, chicagoRebuilt: { lapels: 'cut again' } };
  return brk;
}

/** After refining: the new lapels, in the silk's mesh, and the collar's two front ends ("leaves")
 * above them, in the coat's own cloth (the lapels' mesh, where the collar round the back is built
 * too). Returns { rows, points, tops } (tops: each leaf's top at the side of the neck, where the
 * collar round the back takes over).
 *
 * The roll line is the coat's front edge from the break all the way up to the side of the neck.
 * The lapel lies back from its lower part up to the notch (`notch`, of the edge's length): it
 * widens from nothing at the break to full across the chest and stays full to its top, the gorge,
 * so its point stands square at the notch. The collar's leaf lies back from the rest, from the
 * notch to the neck: it starts narrower than the lapel's top (`leaf[0]` of its width) and widens
 * quickly (`leaf[1]` by `leaf[2]` of its length), so a notch opens between the lapel's point and
 * the collar's end, then narrows round to the collar's own width (`leaf[3]`) at the neck. Drawn
 * before, the lapel stopped at the collarbone where the edge turns in toward the neck, the coat
 * stood bare between it and a band of collar round the neck, and the front read as a lump ("there
 * is no top part of the lapel", the owner, 2026-11-29). */
function cutLapels(coat, silk, brk, lod, lapels = null) {
  const C = LAPEL, S = surfaceOf(coat), W = S.W, rows = C.rows[Math.min(lod, 3)];
  const loops = loopsOf(W);
  const mk = () => ({ P: [], UV: [], SI: [], SW: [], index: [], RN: [], sides: [] });
  const lap = mk(), leaf = mk(), tops = [];
  const chest = coat.skeleton.bones.findIndex((b) => b.name === 'spine_03');
  const smooth = (A, it) => { for (let k = 0; k < it; k++) { const B = A.map((p) => p.slice()); for (let i = 1; i + 1 < A.length; i++) for (let d = 0; d < 3; d++) B[i][d] = 0.25 * A[i - 1][d] + 0.5 * A[i][d] + 0.25 * A[i + 1][d]; A.splice(0, A.length, ...B); } };
  const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const rN = Math.round(rows * C.notch), cols = C.across.length;
  for (const side of [1, -1]) {
    // The coat's front edge on this side (the loop with the most of it on the chest), from the
    // break up to the side of the neck.
    let best = null, bestLoop = null;
    for (const l of loops) { const pts = l.filter((g) => side * W.P[g * 3] >= -0.002 && W.P[g * 3 + 2] > C.front && W.P[g * 3 + 1] >= brk - 0.004 && W.P[g * 3 + 1] < brk + 0.4); if (!best || pts.length > best.length) { best = pts; bestLoop = l; } }
    if (!best || best.length < 4) continue;
    const up = bestLoop.filter((g) => side * W.P[g * 3] >= -0.002 && W.P[g * 3 + 2] > C.neckZ && W.P[g * 3 + 1] >= brk - 0.004);
    const edge = up.map((g) => [W.P[g * 3], W.P[g * 3 + 1], W.P[g * 3 + 2]]).sort((a, b) => a[1] - b[1]);
    // Even steps along it.
    const len = [0]; for (let i = 1; i < edge.length; i++) len.push(len[i - 1] + Math.hypot(edge[i][0] - edge[i - 1][0], edge[i][1] - edge[i - 1][1], edge[i][2] - edge[i - 1][2]));
    const R = []; for (let r = 0; r <= rows; r++) { const want = len.at(-1) * r / rows; let i = 1; while (i < len.length - 1 && len[i] < want) i++; const f = (want - len[i - 1]) / Math.max(1e-9, len[i] - len[i - 1]); R.push([0, 1, 2].map((d) => edge[i - 1][d] + (edge[i][d] - edge[i - 1][d]) * Math.min(1, Math.max(0, f)))); }
    smooth(R, 12);
    // One row across the edge at R[r], `w` wide.
    const rowAt = (r, w) => {
      const p = R[r], a = R[Math.max(0, r - 1)], b = R[Math.min(rows, r + 1)];
      const here = S.at(p); const nC = here ? here.n : [0, 0, 1];
      // Across: square to the edge as seen from in front.
      const t2 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = [(b[1] - a[1]) / t2 * side, -(b[0] - a[0]) / t2 * side, 0];
      if (o[0] * side < 0) { o[0] = -o[0]; o[1] = -o[1]; }
      // A ruled strip from the edge out to the cloth under its outer edge, bowed as the chest
      // bows under it (measured at its middle).
      const onCoat = (v) => { const q = [p[0] + o[0] * v * w, p[1] + o[1] * v * w, p[2]]; const h = S.hit([q[0], q[1], q[2] + 0.3], [0, 0, -1], 0.5); return h && h[2] > p[2] - 0.03 ? h : null; };
      const out = onCoat(1) ?? [p[0] + o[0] * w, p[1] + o[1] * w, p[2]], mid = onCoat(0.5);
      const atOut = S.at(out) ?? here, n = atOut ? atOut.n.slice() : nC.slice();
      const chord = [(p[0] + out[0]) / 2, (p[1] + out[1]) / 2, (p[2] + out[2]) / 2];
      const bow = mid ? Math.max(0, (mid[0] - chord[0]) * n[0] + (mid[1] - chord[1]) * n[1] + (mid[2] - chord[2]) * n[2]) : 0;
      return { p, o, out: out.slice(), n, bow: [bow] };
    };
    const lapRows = [], leafRows = [];
    for (let r = 0; r <= rN; r++) {
      const u = r / rN, f = u < C.widest ? Math.sin((u / C.widest) * Math.PI / 2) ** 0.8 : 1 - (1 - C.pointW) * ease((u - C.widest) / (1 - C.widest));
      lapRows.push({ u: u * C.notch, ...rowAt(r, C.width * f) });
    }
    for (let r = rN; r <= rows; r++) {
      const t = (r - rN) / Math.max(1, rows - rN), [w0, w1, t1, w2] = C.leaf;
      const f = t < t1 ? w0 + (w1 - w0) * ease(t / t1) : w1 + (w2 - w1) * ease((t - t1) / (1 - t1));
      leafRows.push({ u: t, ...rowAt(r, C.width * f) });
    }
    // Pressed cloth, smooth along its length: outer edge, tilt and bow evened row to row.
    for (const row of [lapRows, leafRows]) {
      for (const key of ['out', 'n', 'bow']) { const A = row.map((q) => q[key]); for (let k = 0; k < Math.round(C.press * rows / C.rows[0]); k++) { const B = A.map((q) => q.slice()); for (let i = 1; i + 1 < A.length; i++) for (let d = 0; d < A[i].length; d++) B[i][d] = 0.25 * A[i - 1][d] + 0.5 * A[i][d] + 0.25 * A[i + 1][d]; A.splice(0, A.length, ...B); } row.forEach((q, i) => { q[key] = A[i]; }); }
      for (const q of row) { const l = Math.hypot(...q.n) || 1; q.n = q.n.map((x) => x / l); }
    }
    for (const [row, T, lift0, uvAt] of [[lapRows, lap, 0, (u, vv) => [0.05 + 0.4 * u, 0.05 + 0.1 * vv]], [leafRows, leaf, C.leafLift, (u, vv) => [0.5 + 0.2 * u, 0.02 + 0.03 * vv]]]) {
      const base = T.P.length / 3;
      for (const { u, p, o, out, n, bow: [bow] } of row) {
        const gorge = T === lap ? ease((u / C.notch - 0.65) / 0.35) : 1 - ease(u);
        for (const [v, lift] of C.across) {
          T.RN.push(n[0], n[1], n[2]);
          const vv = Math.max(0, v), b = bow * 4 * vv * (1 - vv) + lift + lift0;
          const x = [p[0] + (out[0] - p[0]) * vv + o[0] * Math.min(0, v) * 0.06, p[1] + (out[1] - p[1]) * vv + o[1] * Math.min(0, v) * 0.06, p[2] + (out[2] - p[2]) * vv];
          T.P.push(x[0] + n[0] * b, x[1] + n[1] * b, x[2] + n[2] * b);
          // T-4367. Carry the roll over the top of the waistcoat. Taper its
          // lift across the first few columns and down the front of the coat.
          if (v >= 0 && v < 0.45) T.P[T.P.length - 1] += 0.007 * gorge * (1 - ease(v / 0.45));
          if (v < 0) {
            // At the gorge the lapel's rolled front edge and the collar leaf meet.
            // Seat them on the same seam, covering the top of the waistcoat.
            const j = T.P.length - 3;
            T.P[j] -= side * gorge * 0.012;
            T.P[j + 2] += gorge * 0.014;
            if (T === leaf && u === 0) for (let i = 0; i < 3; i++) T.P[j + i] = lap.P[lap.P.length - cols * 3 + i];
          }
          S.skinAt(x, T.SI, T.SW);
          // Keep the rolled edge on the chest. The nearest coat triangle can
          // carry an upper arm weight that pulls the notch sideways when posed.
          if (chest >= 0 && v <= 0.08) for (let i = T.SI.length - 4; i < T.SI.length; i++) {
            if (/^upperarm_/.test(coat.skeleton.bones[T.SI[i]]?.name)) T.SI[i] = chest;
          }
          T.UV.push(...uvAt(u, vv));
        }
      }
      // People H22 round 11: the coat's weights evened along the strip (`evenAlong`, metres).
      // Read point by point they step from one coat face's to the next, and a pose turned each
      // row's normal its own way: a pressed facing shaded in patches (the review's "blotchy"
      // lapels). Evened across too, the facing parted from the collar leaf on a turn, so not.
      // Then the rolled edge put back on the chest.
      { const K = row.length - 1, len = Math.hypot(row[K].p[0] - row[0].p[0], row[K].p[1] - row[0].p[1], row[K].p[2] - row[0].p[2]);
        evenGrid(T.SI, T.SW, base, K, cols, cols, 1, Math.max(1e-4, len / Math.max(1, K)), C.evenAlong);
        if (chest >= 0) for (let r = 0; r <= K; r++) for (let c = 0; c < cols; c++) if (C.across[c][0] <= 0.08) {
          const i = (base + r * cols + c) * 4;
          for (let k = 0; k < 4; k++) if (/^upperarm_/.test(coat.skeleton.bones[T.SI[i + k]]?.name)) T.SI[i + k] = chest;
        } }
      // Each side wound to face out from the chest (fixed below by the coat's normals).
      const t0 = T.index.length;
      for (let r = 0; r + 1 < row.length; r++) for (let c = 0; c + 1 < cols; c++) { const i0 = base + r * cols + c, i1 = i0 + 1, i2 = i0 + cols, i3 = i2 + 1; T.index.push(i0, i2, i1, i1, i2, i3); }
      T.sides.push([t0, T.index.length]);
    }
    if (leafRows.length) tops.push({ point: leafRows.at(-1).p, side, first: leaf.P.length / 3 - cols });
  }
  if (!lap.index.length) return null;
  // Each strip evened over its grid, faced outward, shaded as pressed cloth.
  const finish = (T) => {
    const Pa = Float64Array.from(T.P), n = Pa.length / 3, index = T.index;
    { const nb = Array.from({ length: n }, () => new Set()); for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) for (const j of [index[t + (k + 1) % 3], index[t + (k + 2) % 3]]) if (Math.abs(j - index[t + k]) === cols) nb[index[t + k]].add(j);
      for (let it = 0; it < C.even; it++) {
        const T2 = Float64Array.from(Pa);
        // (the end rows held: evened with their one neighbour, the top row slid down the strip and
        // the collar's leaf stopped short of the collar round the neck)
        for (let i = 0; i < n; i++) { if (nb[i].size < 2) continue; let x = 0, y = 0, z = 0; for (const j of nb[i]) { x += Pa[j * 3]; y += Pa[j * 3 + 1]; z += Pa[j * 3 + 2]; } T2[i * 3] = 0.5 * Pa[i * 3] + 0.5 * x / nb[i].size; T2[i * 3 + 1] = 0.5 * Pa[i * 3 + 1] + 0.5 * y / nb[i].size; T2[i * 3 + 2] = 0.5 * Pa[i * 3 + 2] + 0.5 * z / nb[i].size; }
        Pa.set(T2);
      } }
    // Face outward (as the coat faces), side by side: a side that faces in is wound the other way
    // (the two sides mirror, so one was wound in, and the cull took it for covered).
    for (const [t0, t1] of T.sides) {
      let agree = 0;
      for (let t = t0; t < t1; t += 3) {
        const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
        const ux = Pa[b] - Pa[a], uy = Pa[b + 1] - Pa[a + 1], uz = Pa[b + 2] - Pa[a + 2], vx = Pa[c] - Pa[a], vy = Pa[c + 1] - Pa[a + 1], vz = Pa[c + 2] - Pa[a + 2];
        const at = S.at([Pa[a], Pa[a + 1], Pa[a + 2]]); if (!at) continue;
        agree += (uy * vz - uz * vy) * at.n[0] + (uz * vx - ux * vz) * at.n[1] + (ux * vy - uy * vx) * at.n[2];
      }
      if (agree < 0) for (let t = t0; t < t1; t += 3) { const q = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = q; }
    }
    // Shaded as pressed cloth: each row's normal is the coat's under it (evened along the strip),
    // not the strip's own, so the light lies flat across it. With its own normals, the strip's
    // bow and its turned edges caught the light as a rounded pillow, a bulge on the chest ("there
    // is a bulge in them", the owner, 2026-11-29).
    const Ng = graphNormals(Pa, index, n), Nn = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const g = [Ng[i * 3], Ng[i * 3 + 1], Ng[i * 3 + 2]], r = [T.RN[i * 3], T.RN[i * 3 + 1], T.RN[i * 3 + 2]], k = C.flat;
      const m = [0, 1, 2].map((d) => r[d] * k + g[d] * (1 - k)), l = Math.hypot(...m) || 1;
      Nn[i * 3] = m[0] / l; Nn[i * 3 + 1] = m[1] / l; Nn[i * 3 + 2] = m[2] / l;
    }
    evenFacing(Nn, n, cols, Math.round(C.pressNormals * rows / C.rows[0]));
    return { P: Pa, N: Nn, UV: T.UV, SI: T.SI, SW: T.SW, index };
  };
  const L = finish(lap), F = leaf.index.length && lapels ? finish(leaf) : null;
  if (F) seatLeaf(L, F);
  const faceFrom = silk.geometry.attributes.position.count;
  appendGeometry(silk, L, true);
  // round 13: the facing's points, shaded as worn once the poses are known (human-pits.js poseFacings)
  silk.geometry.userData.chicagoFacing = { first: faceFrom, count: L.P.length / 3, passes: Math.round(C.pressNormals * rows / C.rows[0]) };
  if (F) {
    for (const end of tops) end.first += lapels.geometry.attributes.position.count;
    appendGeometry(lapels, F);
  }
  // Faced in a faille's soft sheen, not a glaze: at the tie's drawn 0.45 each lapel shone as one
  // broad highlight, a blob on the chest (round 8). People H22 round 12: at 0.6 the facing, turned up
  // to the sky (human-frockcoat.js FACING.tilt), still showed a pale cloudy patch where the cloth's
  // procedural wear (fabric.js, a few centimetres across) takes 0.12 off its roughness and the silk's
  // lustre multiplies the sharper highlight it makes; at 0.75 the facing still reads apart from the
  // coat (tools/test_fabric_swatches.mjs: 96% of the sweep rolled, was 99%), its brightest tenth
  // 16 L* over the coat where it was 26.
  for (const m of [silk.material].flat()) if (m && 'roughness' in m) m.roughness = Math.max(m.roughness, C.silkRoughness);
  // The coat under both set back beneath them.
  let Pall = L.P, Iall = L.index;
  if (F) { const n0 = L.P.length / 3; Pall = new Float64Array(L.P.length + F.P.length); Pall.set(L.P); Pall.set(F.P, L.P.length); Iall = [...L.index, ...F.index.map((i) => i + n0)]; }
  const sunk = sinkUnderLapels(S.W, Pall, Iall);
  // rows: the lapel's own (in the silk); the collar leaf above its notch goes to the lapels mesh
  return { rows: rN, points: L.P.length / 3, leaf: F ? F.P.length / 3 : 0, tops: F ? tops : [], sunk };
}

/** A four-in-hand's knot at the throat: the tie was drawn as a flat band from under the collar,
 * with no knot ("no knots in the tie?", the owner, 2026-11-29). A small knot is built at the top
 * of the tie, in the tie's own silk and mesh: an inverted trapezoid as seen from in front, `top`
 * wide at the collar narrowing to `bottom`, `height` tall and `depth` thick, rounded at its ends,
 * standing `proud` in front of the tie's top and skinned as the tie there. Every level, at its
 * own fineness (`rings` x `segs`). Returns { points } or null. */
export const KNOT = Object.freeze({ piece: /four_in_hand_tie(_lod\d+)?$/, height: 0.026, top: 0.028, bottom: 0.017, depth: 0.013, proud: 0.002, rings: [9, 7, 5, 4], segs: [16, 12, 8, 6],
  // People H22 round 9: the collar the knot is tied under, whose weights it takes (below)
  under: /shirt_standing_collar(_lod\d+)?$/, seat: 0.0015, tuck: 0.002, reach: 0.04 });
/** …and it is tied on the collar, under its front edge (round 9). The review's pictures of John
 * on a turn (build-server, software WebGL) showed the knot standing out from his throat. The
 * export's tie flares forward at its top, 1.7 cm in front of the collar's front at the collar's
 * edge and a centimetre above that edge, and the knot was built on that flare (its back 1.1 cm
 * off the collar, its top 1 cm over the collar's front edge), skinned as the tie's top, a sixth
 * of it to the jaw. Where the figure has the collar (`under`) at the same level, the knot is
 * built on it instead: its back `seat` off the collar's front at each height, its top `tuck`
 * under the collar's front edge on its line, the tie's own top folded in behind the knot's
 * middle and down under its top, and each knot point takes the collar's weights under the
 * nearest point of it (blended over its triangle), so knot and collar turn as one. */
function tieKnot(silk, lod, collar = null) {
  const C = KNOT, Pt = bindPositions(silk), idx = silk.geometry.index.array, n0 = silk.geometry.userData?.chicagoLaidFrom ?? Pt.length / 3;
  const used = new Uint8Array(Pt.length / 3); for (let t = 0; t < idx.length; t++) if (idx[t] < n0) used[idx[t]] = 1;
  let top = -Infinity; for (let i = 0; i < used.length; i++) if (used[i] && Pt[i * 3 + 2] > 0 && Math.abs(Pt[i * 3]) < 0.04) top = Math.max(top, Pt[i * 3 + 1]);
  if (!Number.isFinite(top)) return null;
  let zf = -Infinity, xs = 0, k = 0;
  for (let i = 0; i < used.length; i++) if (used[i] && Pt[i * 3 + 1] > top - C.height && Math.abs(Pt[i * 3]) < 0.04 && Pt[i * 3 + 2] > 0) { zf = Math.max(zf, Pt[i * 3 + 2]); xs += Pt[i * 3]; k++; }
  if (!k) return null;
  const S = surfaceOf(silk), H = collar ? surfaceOf(collar) : null, cx = xs / k, rings = C.rings[Math.min(lod, 3)], segs = C.segs[Math.min(lod, 3)];
  const P = [], N = [], UV = [], SI = [], SW = [], index = [];
  // the collar's front on the knot's line (a ray from in front, back along -z, meeting it within
  // `reach` of the tie's front: above the front's edge the ray runs on to the collar's back), and its edge
  const front = H ? (y) => { const h = H.hit([cx, y, zf + 0.1], [0, 0, -1], 0.3); return h && h[2] > zf - C.reach ? h[2] : null; } : () => null;
  let edge = null;
  if (H) for (let y = top + 0.02; y > top - 2 * C.height; y -= 0.0005) if (front(y) !== null) { edge = y; break; }
  const topK = edge !== null ? Math.min(top, edge - C.tuck) : top;
  const y0 = topK - C.height, zc0 = zf + C.proud - C.depth * 0.15;
  // a ring's centre depth: on the collar where it is under the ring, else as before
  const zcAt = (y, hd) => { const f = edge !== null ? front(Math.min(y, edge - 0.0005)) : null; return f !== null ? f + C.seat + hd : zc0; };
  let folded = 0;
  if (edge !== null) {
    // the tie's own top, in behind the knot's middle and down under its top
    const pos = silk.geometry.attributes.position, Binv = silk.bindMatrix.clone().invert(), v = new THREE.Vector3();
    for (let i = 0; i < used.length; i++) {
      if (!used[i] || Math.abs(Pt[i * 3] - cx) > C.top || Pt[i * 3 + 1] < y0 + C.height * 0.3) continue;
      const y = Math.min(Pt[i * 3 + 1], topK - C.tuck), z = Math.min(Pt[i * 3 + 2], zcAt(y, 0));
      if (y === Pt[i * 3 + 1] && z === Pt[i * 3 + 2]) continue;
      v.set(Pt[i * 3], y, z).applyMatrix4(Binv); pos.setXYZ(i, v.x, v.y, v.z); folded++;
    }
    if (folded) pos.needsUpdate = true;
  }
  const add = (x, y, z, nx, ny, nz) => {
    P.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l);
    const at = S.at([x, y, z]); (H ?? S).skinAt([x, y, z], SI, SW); if (at) S.uv(at.v, UV); else UV.push(0, 0);
  };
  for (let r = 0; r <= rings; r++) {
    const t = r / rings, y = y0 + C.height * t;
    // rounded at both ends: full in the middle, drawn in toward the bottom tip and the top
    const round = Math.sqrt(Math.max(0.05, 1 - (2 * t - 1) ** 6));
    const hw = (C.bottom + (C.top - C.bottom) * t) / 2 * round, hd = C.depth / 2 * round, zc = zcAt(y, hd);
    for (let c = 0; c < segs; c++) {
      const a = (c / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      // a squarish section, the front fuller than the back
      const sx = Math.sign(ca) * Math.abs(ca) ** 0.6, sz = Math.sign(sa) * Math.abs(sa) ** 0.6;
      add(cx + hw * sx, y, zc + hd * sz, sx / Math.max(hw, 1e-4), 0, sz / Math.max(hd, 1e-4));
    }
  }
  for (let r = 0; r < rings; r++) for (let c = 0; c < segs; c++) {
    const a = r * segs + c, b = r * segs + (c + 1) % segs, d = a + segs, e = b + segs;
    index.push(a, d, b, b, d, e);
  }
  // the two ends closed
  const bot = P.length / 3; add(cx, y0, zcAt(y0, 0), 0, -1, 0); const tp = P.length / 3; add(cx, topK, zcAt(topK, 0), 0, 1, 0);
  for (let c = 0; c < segs; c++) { const c1 = (c + 1) % segs; index.push(bot, c, c1); index.push(tp, rings * segs + c1, rings * segs + c); }
  // wound to face out: the first side triangle's normal against its corner's outward normal
  { const [a, b, c] = [index[0], index[1], index[2]].map((q) => [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (f[0] * N[index[0] * 3] + f[1] * N[index[0] * 3 + 1] + f[2] * N[index[0] * 3 + 2] < 0) for (let t = 0; t < index.length; t += 3) { const q = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = q; } }
  const first = silk.geometry.attributes.position.count;
  appendGeometry(silk, { P: Float64Array.from(P), N: Float64Array.from(N), UV, SI, SW, index });
  // where the knot's points stand in the silk (kept through later appends: the lapels' facings)
  silk.geometry.userData.chicagoKnot = { first, count: P.length / 3 };
  return { points: P.length / 3, seated: edge !== null, folded };
}

/** People H22 round 11 (T-4308). The collar's leaf lies over the lapel's top where the two meet at
 * the notch. Built `leafLift` over the coat while the lapel's top is rolled up to 7 mm over it (the
 * roll carried over the waistcoat, T-4367), the leaf ran under the lapel there for about half of
 * the points where they overlap, and the two crossed in a torn line beside the neck that showed on
 * every turn (the review's "torn-looking crease flaps" at the shoulder; tools/
 * test_human_h22_round11.mjs). Each leaf point with the lapel under it, along its normal within
 * `reach`, is set `leafOver` in front of the lapel's face, and takes the weights of the lapel point
 * nearest it, so the two move as one cloth. Positions and weights of the leaf only. */
function seatLeaf(L, F, reach = 0.008) {
  const cast = triangleGrid(L.P, Int32Array.from(L.index), 0.02), near = pointGrid(L.P, 0.01), nf = F.P.length / 3;
  // Where the leaf and the lapel meet (their shared points) they stay met: the lift grows from
  // nothing there over `seam` metres.
  const sewn = [];
  for (let j = 0; j < nf; j++) { const i = near(F.P[j * 3], F.P[j * 3 + 1], F.P[j * 3 + 2], 1); if (i >= 0 && Math.hypot(L.P[i * 3] - F.P[j * 3], L.P[i * 3 + 1] - F.P[j * 3 + 1], L.P[i * 3 + 2] - F.P[j * 3 + 2]) < 2e-4) sewn.push(j); }
  const Ps = Float64Array.from(sewn.flatMap((j) => [F.P[j * 3], F.P[j * 3 + 1], F.P[j * 3 + 2]])), nearSewn = sewn.length ? pointGrid(Ps, 0.01) : null;
  let moved = 0;
  for (let j = 0; j < nf; j++) {
    const p = [F.P[j * 3], F.P[j * 3 + 1], F.P[j * 3 + 2]], n = [F.N[j * 3], F.N[j * 3 + 1], F.N[j * 3 + 2]];
    const t = cast(p[0] + n[0] * reach, p[1] + n[1] * reach, p[2] + n[2] * reach, -n[0], -n[1], -n[2], 2 * reach);
    if (!Number.isFinite(t)) continue;
    const ahead = reach - t;   // the lapel's face in front of this leaf point, metres (negative: behind it)
    const s = nearSewn ? nearSewn(p[0], p[1], p[2], 2) : -1, ease = s < 0 ? 1 : smooth01(Math.hypot(Ps[s * 3] - p[0], Ps[s * 3 + 1] - p[1], Ps[s * 3 + 2] - p[2]) / LAPEL.seam);
    if (ahead > -LAPEL.leafOver && ease > 0) { const k = (ahead + LAPEL.leafOver) * ease; for (let d = 0; d < 3; d++) F.P[j * 3 + d] += n[d] * k; moved++; }
    // Every leaf point lying over the lapel moves with it, so the two keep their order as he turns.
    const i = near(F.P[j * 3], F.P[j * 3 + 1], F.P[j * 3 + 2], 2);
    if (i >= 0) for (let q = 0; q < 4; q++) { F.SI[j * 4 + q] = L.SI[i * 4 + q]; F.SW[j * 4 + q] = L.SW[i * 4 + q]; }
  }
  return moved;
}

/** People H22 round 11 (T-4308). A four-in-hand goes down under the waistcoat. The MacBook check
 * and the build-server pictures showed John Glessner's tie "cut off square" in the middle of his
 * waistcoat: the tie's blade hangs a centimetre and a half clear of the shirt and ran on 1.5 cm
 * down over the waistcoat's opening before it ended, square, on top of it (tools/
 * test_human_h22_round11.mjs). Worn, the blade goes in under the waistcoat at its opening, so the
 * waistcoat's edge, not the tie's end, is the line the eye sees. Each point of the tie's own blade
 * that the waistcoat covers seen from in front (within `depth` of it) is set `gap` (by level) behind the
 * waistcoat's face there; above the opening, within `fade` of it, the blade eases back toward it
 * so it goes in without a step. Only points the waistcoat lies over move, and only back (toward
 * the body); the knot and anything laid in the tie's mesh (a lapel's facing, buttons) stay.
 * Those points move with the waistcoat (`follow`: its skin rows, blended in as they go under),
 * so a reach does not bring the blade back out through it. */
export const TIE_UNDER = Object.freeze({ tie: /four_in_hand_tie(_lod\d+)?$/, waistcoat: /_waistcoat(_(?!collar)[a-z]+)*(_\d+)?(_lod\d+)?$/, gap: [0.002, 0.004, 0.005, 0.006], depth: 0.025, fade: 0.03, step: 0.001, across: 0.06, follow: true });
function tieUnderWaistcoat(tie, waistcoat) {
  const n = tie.geometry.attributes.position.count, u = tie.geometry.userData ?? {};
  return tuckUnder(tie, waistcoat, TIE_UNDER, Math.min(u.chicagoKnot?.first ?? n, u.chicagoLaidFrom ?? n, n));
}

/** People H22 round 11 (T-4308). The cook's bib goes in under her apron's waistband. Kate Ryan's
 * bib foot lay a few tenths of a millimetre behind the band (0.3 mm at the middle level), and in
 * places in front of it, so the two drew in and out of each other along the band's top: the
 * MacBook check's "jagged, doubled edge where the bib meets the skirt". The bib's own points that
 * the band covers seen from in front are set `gap` behind its face; above the band, within
 * `fade`, the bib eases back to meet it; below it (`below`), the same. The straps added to the
 * bib's mesh (their ends already tucked at the back) stay. */
export const BIB_UNDER = Object.freeze({ bib: /cook_apron_bib(_lod\d+)?$/, band: /apron_waistband(_lod\d+)?$/, gap: 0.0025, depth: 0.025, fade: 0.02, step: 0.001, across: 0.2, below: true });
function bibUnderBand(bib, band) {
  const n = bib.geometry.attributes.position.count;
  return tuckUnder(bib, band, BIB_UNDER, Math.min(bib.geometry.userData?.chicagoStraps?.first ?? n, n));
}

/** People H22 round 11 (T-4308). The 1812 private's breast tape stays under his crossbelts. The
 * tape loops are added to the belts' own mesh (human-regulars.js) and laid 0.5 mm or more under
 * them there, but the passes after lay the belts closer to the coat, and at the far levels the
 * tape came through them (19 of 129 samples under a belt at the third level, by up to 3.3 mm;
 * tools/test_human_h22_round11.mjs): the MacBook check's "chest lace bars show through the
 * crossbelt". Seen from in front, each tape point the belts lie over (within `depth` either way)
 * is set `gap` behind the belts' lowest face within `fade` of it (its edges fall off to the
 * coat; beside a belt, within `fade`, eased toward that),
 * and a tape triangle whose three corners all lie under a belt is left out (it is never seen). The belts themselves do not move; their ends stay
 * as they are.
 * People H22 round 12: the round 11 review still saw "lace through the crossbelts" where they cross
 * the front, though no tape lies in front of a belt in the page's own figure (the review run's
 * read-back: 525 samples, 96 under a belt, none in front). What it saw is a white loop running
 * up to the white belt's edge and on under it: the two whites meet with no edge between them (no
 * contact shadow at the review's range), so the loop reads as going on across the belt. Each loop
 * now stops `clear` short of every belt, seen from in front, its end drawn to a point there as its
 * own ends are; a loop the belts cut in two keeps its longer piece, and one with fewer than `keep`
 * of its segments left clear is not drawn. */
export const TAPE_UNDER = Object.freeze({ belts: /crossbelts(_lod\d+)?$/, gap: 0.0025, depth: 0.008, fade: 0.016, step: 0.002, clear: 0.006, keep: 2 });
function tapeUnderBelts(belts) {
  const C = TAPE_UNDER, geo = belts.geometry, tape = geo.userData?.chicagoTape, idx = geo.index?.array;
  if (!tape || !idx) return null;
  const P = bindPositions(belts), first = tape.first, own = [];
  for (let t = 0; t < idx.length; t += 3) if (idx[t] < first && idx[t + 1] < first && idx[t + 2] < first) own.push(idx[t], idx[t + 1], idx[t + 2]);
  if (!own.length) return null;
  const cast = triangleGrid(P, Int32Array.from(own), 0.03), reach = 0.05;
  const pos = geo.attributes.position, Binv = belts.bindMatrix.clone().invert(), v = new THREE.Vector3();
  const covered = new Uint8Array(P.length / 3), off = new Float32Array(P.length / 3).fill(Infinity);
  let moved = 0, most = 0;
  for (let i = first; i < Math.min(P.length / 3, first + tape.count); i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const faceAt = (fx, fy) => { const t = cast(fx, fy, z + reach, 0, 0, -1, 2 * reach); if (!Number.isFinite(t)) return null; const f = z + reach - t; return Math.abs(f - z) <= C.depth ? f : null; };
    // The belts' face over this point and round it (within `fade`): its edge falls off to the
    // coat, so a tape face running in under it from beside goes under its lowest point near.
    const face = faceAt(x, y);
    let low = face ?? Infinity, best = face !== null ? 0 : Infinity;
    for (let r = C.step; r <= C.fade; r += C.step) for (let a = 0; a < 12; a++) {
      const f = faceAt(x + r * Math.cos(a * Math.PI / 6), y + r * Math.sin(a * Math.PI / 6));
      if (f !== null) { low = Math.min(low, f); best = Math.min(best, r); }
    }
    if (!Number.isFinite(best)) continue;
    off[i] = best;
    if (face !== null) covered[i] = 1;
    const k = face !== null ? 1 : 1 - smooth01(best / C.fade), want = z - Math.max(0, z - (low - C.gap)) * k;
    if (z <= want) continue;
    most = Math.max(most, z - want);
    v.set(x, y, want).applyMatrix4(Binv); pos.setXYZ(i, v.x, v.y, v.z); moved++;
  }
  // Round 12: each loop (two rows of `len` points along it) kept only where it lies `clear` or
  // more off every belt; its cut end, between the last clear point and the first that is not,
  // where the clearance crosses `clear`, drawn to a point on its middle line.
  const len = tape.len ?? 7, gone = new Uint8Array(P.length / 3);
  let cut = 0, hidden = 0;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const put = (i, p) => { v.set(p[0], p[1], p[2]).applyMatrix4(Binv); pos.setXYZ(i, v.x, v.y, v.z); };
  for (let s0 = first; s0 + 2 * len <= Math.min(P.length / 3, first + tape.count); s0 += 2 * len) {
    const gapAt = (j) => Math.min(off[s0 + j], off[s0 + len + j]);
    let a = -1, b = -1;
    for (let j = 0; j < len;) {
      if (!(gapAt(j) > C.clear)) { j++; continue; }
      let k = j; while (k + 1 < len && gapAt(k + 1) > C.clear) k++;
      if (k - j > b - a) { a = j; b = k; }
      j = k + 1;
    }
    if (a === 0 && b === len - 1) continue;
    if (a < 0 || b - a < C.keep) { for (let j = 0; j < 2 * len; j++) gone[s0 + j] = 1; hidden++; continue; }
    for (const [last, next, dir] of [[b, b + 1, 1], [a, a - 1, -1]]) {
      if (next < 0 || next >= len) continue;
      const g0 = Math.min(gapAt(last), C.fade + C.step), g1 = gapAt(next), t = Math.min(1, Math.max(0, (g0 - C.clear) / Math.max(1e-6, g0 - Math.min(g1, C.clear))));
      const mid = [0, 1, 2].map((c) => {
        const r0 = pt(s0 + last)[c] + (pt(s0 + next)[c] - pt(s0 + last)[c]) * t, r1 = pt(s0 + len + last)[c] + (pt(s0 + len + next)[c] - pt(s0 + len + last)[c]) * t;
        return (r0 + r1) / 2;
      });
      put(s0 + next, mid); put(s0 + len + next, mid);
      for (let j = next + dir; j >= 0 && j < len; j += dir) { gone[s0 + j] = 1; gone[s0 + len + j] = 1; }
      cut++;
    }
  }
  if (moved || cut) pos.needsUpdate = true;
  const keep = []; let dropped = 0;
  for (let t = 0; t < idx.length; t += 3) {
    if (idx[t] >= first && ((covered[idx[t]] && covered[idx[t + 1]] && covered[idx[t + 2]]) || gone[idx[t]] || gone[idx[t + 1]] || gone[idx[t + 2]])) { dropped++; continue; }
    keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  if (dropped) geo.setIndex(new THREE.BufferAttribute(new (idx.constructor)(keep), 1));
  return moved || dropped ? { moved, dropped, cut, hidden, max_m: +most.toFixed(4) } : null;
}

/** Points of `piece` (its first `own`, on the front) that `cover` lies over seen from in front go
 * `C.gap` behind the cover's face; within `C.fade` above it (and below, with `C.below`) they ease
 * back toward it. Only back, toward the body. Positions only. */
function tuckUnder(piece, cover, C, own) {
  const geo = piece.geometry, Pt = bindPositions(piece), n = Pt.length / 3, idx = geo.index.array;
  const used = new Uint8Array(n); for (let t = 0; t < idx.length; t++) if (idx[t] < own) used[idx[t]] = 1;
  const S = surfaceOf(cover), lod = +(/_lod(\d+)$/.exec(piece.name ?? '')?.[1] ?? 0), gap = Array.isArray(C.gap) ? C.gap[Math.min(lod, C.gap.length - 1)] : C.gap;
  // The cover's face in front of or behind (x, y, z), within `depth`: its z, or null.
  const faceAt = (x, y, z) => { const h = S.hit([x, y, z + 0.05], [0, 0, -1], 0.05 + C.depth); return h && Math.abs(h[2] - z) <= C.depth ? h[2] : null; };
  const pos = geo.attributes.position, Binv = piece.bindMatrix.clone().invert(), v = new THREE.Vector3();
  // With `follow`, a point tucked under the cover moves with it: the skin rows of the cover's
  // nearest point, blended in as far as the point is tucked (bindLayersSteps binds a lower
  // layer to the one over it; a tie ranks over a waistcoat, so it is done here).
  const Pc = C.follow ? bindPositions(cover) : null, nearCover = Pc ? pointGrid(Pc, 0.02) : null;
  const csi = cover.geometry.attributes.skinIndex, csw = cover.geometry.attributes.skinWeight, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const local = new Map(piece.skeleton.bones.map((b, i) => [b.name, i])), cBones = cover.skeleton.bones;
  const full = sw.normalized && sw.array.constructor === Uint8Array ? 255 : sw.normalized && sw.array.constructor === Uint16Array ? 65535 : 0;
  const follow = (i, x, y, z, f) => {
    const j = nearCover(x, y, z); if (j < 0) return false;
    const acc = new Map();
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0) acc.set(si.getComponent(i, k), (acc.get(si.getComponent(i, k)) ?? 0) + (1 - f) * w); }
    for (let k = 0; k < 4; k++) { const w = csw.getComponent(j, k), b = local.get(cBones[csi.getComponent(j, k)]?.name); if (w > 0 && b !== undefined) acc.set(b, (acc.get(b) ?? 0) + f * w); }
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0); if (!(sum > 0)) return false;
    let w = top.map((e) => e[1] / sum);
    if (full) { const q = w.map((x) => Math.floor(x * full)); let rest = full - q.reduce((a, b) => a + b, 0); for (let k = 0; rest > 0; k = (k + 1) % q.length, rest--) q[k]++; w = q.map((x) => x / full); }
    for (let k = 0; k < 4; k++) { si.setComponent(i, k, top[k]?.[0] ?? 0); sw.setComponent(i, k, w[k] ?? 0); }
    return true;
  };
  let moved = 0, under = 0, most = 0, bound = 0;
  for (let i = 0; i < n; i++) {
    if (!used[i]) continue;
    const x = Pt[i * 3], y = Pt[i * 3 + 1], z = Pt[i * 3 + 2];
    if (z <= 0 || Math.abs(x) > C.across) continue;
    let want = null, k = 1;
    const here = faceAt(x, y, z);
    if (here !== null) { want = here - gap; under++; }
    else for (let dy = C.step; dy <= C.fade; dy += C.step) {
      const f = faceAt(x, y - dy, z) ?? (C.below ? faceAt(x, y + dy, z) : null); if (f === null) continue;
      k = 1 - smooth01(dy / C.fade); want = z - Math.max(0, z - (f - gap)) * k; break;
    }
    if (want === null) continue;
    if (nearCover && follow(i, x, y, z, k)) bound++;
    if (!(z > want + 1e-6)) continue;
    most = Math.max(most, z - want);
    v.set(x, y, want).applyMatrix4(Binv); pos.setXYZ(i, v.x, v.y, v.z); moved++;
  }
  if (moved) pos.needsUpdate = true;
  if (bound) { si.needsUpdate = true; sw.needsUpdate = true; }
  return moved || bound ? { moved, under, bound, max_m: +most.toFixed(4) } : null;
}

/** The coat under a lapel kept `LAPEL.under` beneath it: drawn coarse, the coat's facets bulged
 * up between the lapel's rows and came through the silk as dark shards (and the cull, finding
 * the silk covered there, cut it into shards; the owner, 2026-11-26: "Look how bad their lapels
 * are"). Each point of the coat lying under a lapel, seen from in front, is set back to
 * `under` behind the lapel's face there; out past the lapel's edge, by less, over `fade`. The
 * coat there is never seen. Positions only. Returns the points moved. */
function sinkUnderLapels(W, Pa, index) {
  const C = LAPEL, tris = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    tris.push([Pa[a], Pa[a + 1], Pa[a + 2], Pa[b], Pa[b + 1], Pa[b + 2], Pa[c], Pa[c + 1], Pa[c + 2]]);
  }
  // The lapel's face, seen from in front: its height (z) over a point, and how far outside it lies.
  const faceAt = (x, y) => {
    let best = null, bestOut = Infinity;
    for (const q of tris) {
      const minX = Math.min(q[0], q[3], q[6]) - C.fade, maxX = Math.max(q[0], q[3], q[6]) + C.fade;
      const minY = Math.min(q[1], q[4], q[7]) - C.fade, maxY = Math.max(q[1], q[4], q[7]) + C.fade;
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const v0x = q[3] - q[0], v0y = q[4] - q[1], v1x = q[6] - q[0], v1y = q[7] - q[1], v2x = x - q[0], v2y = y - q[1];
      const den = v0x * v1y - v1x * v0y; if (Math.abs(den) < 1e-12) continue;
      const b1 = (v2x * v1y - v1x * v2y) / den, b2 = (v0x * v2y - v2x * v0y) / den, b0 = 1 - b1 - b2;
      // how far outside, in metres (roughly: the most negative coordinate times the triangle's size)
      const size = Math.sqrt(Math.abs(den)), out = -Math.min(0, b0, b1, b2) * size;
      if (out < bestOut) {
        const c0 = Math.max(0, b0), c1 = Math.max(0, b1), c2 = Math.max(0, b2), cs = c0 + c1 + c2 || 1;
        bestOut = out; best = (c0 * q[2] + c1 * q[5] + c2 * q[8]) / cs;
        if (out === 0) break;
      }
    }
    return best === null || bestOut > C.fade ? null : { z: best, out: bestOut };
  };
  let moved = 0;
  for (let g = 0; g < W.G; g++) {
    const x = W.P[g * 3], y = W.P[g * 3 + 1], z = W.P[g * 3 + 2];
    const f = faceAt(x, y); if (!f || z < f.z - 0.05) continue;
    const want = f.z - C.under * (1 - smooth01(f.out / C.fade));
    if (z > want) { W.P[g * 3 + 2] = want; moved++; }
  }
  // A far level's coat faces are long: one whose corners all lie outside the lapel can still pass
  // in front of it between them. Each lapel point's coat face, seen from in front, is set back
  // under it, corners and all (twice over: setting one back can raise none).
  const T = W.tris, box = [];
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    box.push([Math.min(W.P[a], W.P[b], W.P[c]), Math.max(W.P[a], W.P[b], W.P[c]), Math.min(W.P[a + 1], W.P[b + 1], W.P[c + 1]), Math.max(W.P[a + 1], W.P[b + 1], W.P[c + 1])]);
  }
  const lowered = new Set();
  for (let pass = 0; pass < 2; pass++) {
    // each corner set back once a pass, by the most any face of it needs (summed, a corner
    // shared by many faces went back by all of them)
    const need = new Map();
    for (let i = 0; i < Pa.length / 3; i++) {
      const x = Pa[i * 3], y = Pa[i * 3 + 1], z = Pa[i * 3 + 2];
      for (let t = 0, k = 0; t < T.length; t += 3, k++) {
        const bx = box[k]; if (x < bx[0] || x > bx[1] || y < bx[2] || y > bx[3]) continue;
        const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
        const v0x = W.P[b] - W.P[a], v0y = W.P[b + 1] - W.P[a + 1], v1x = W.P[c] - W.P[a], v1y = W.P[c + 1] - W.P[a + 1], v2x = x - W.P[a], v2y = y - W.P[a + 1];
        const den = v0x * v1y - v1x * v0y; if (Math.abs(den) < 1e-14) continue;
        const b1 = (v2x * v1y - v1x * v2y) / den, b2 = (v0x * v2y - v2x * v0y) / den, b0 = 1 - b1 - b2;
        if (b0 < 0 || b1 < 0 || b2 < 0) continue;
        const zc = b0 * W.P[a + 2] + b1 * W.P[b + 2] + b2 * W.P[c + 2];
        if (zc < z - 0.05 || zc <= z - C.under * 0.5) continue;
        const drop = Math.min(C.drop, zc - (z - C.under));
        for (const q of [a, b, c]) need.set(q, Math.max(need.get(q) ?? 0, drop));
      }
    }
    if (!need.size) break;
    for (const [q, d] of need) { W.P[q + 2] -= d; lowered.add(q); }
  }
  moved += lowered.size;
  if (moved) writeBack(W, null);
  return moved;
}
const smooth01 = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/** People H22 round 9: the cook's apron bib was cut with no straps, so it read as a grey sheet
 * floating on her dress front. Two straps are sewn on its top corners, `width` wide, up over the
 * shoulders and down the back to the apron's waistband (tucked `tuck` under its top), lying
 * `gap` off the bodice (by level: a far level's few rows cross its coarse cloth) (and on the bib where they overlap it, `overlap`, coming off its edge to
 * the bodice at no more than `pull` per length), out by `spread` to the middle of the shoulder
 * over the top. They are added to the
 * bib's own geometry (same material and draw, and the cloth worker carries the new points), at
 * `rows` points along by level; weights are those of the cloth under each point (the bib's on the
 * bib). At the back the dress's skirt is worn over the bodice's foot, so the straps' ends lie on
 * the skirt, under the waistband (`ends`: over its last 8 cm, 2.5 mm more off). */
export const BIB_STRAPS = Object.freeze({ piece: /cook_apron_bib(_lod\d+)?$/, on: /cook_bodice(_lod\d+)?$/, skirt: /cook_skirt(_lod\d+)?$/, band: /apron_waistband(_lod\d+)?$/,
  width: 0.028, gap: [0.0025, 0.0025, 0.005, 0.006], overlap: 0.012, tuck: 0.016, ends: [0.08, 0.0025], spread: 0.03, pull: 0.4, rows: [80, 48, 24, 12],
  across: [4, 4, 2, 1] });

/** The point nearest q on triangle (a, b, c) of positions P, as weights of its three corners, and
 * its distance: [la, lb, lc, d]. */
function baryNearest(q, P, a, b, c) {
  const A = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], ab = [P[b * 3] - A[0], P[b * 3 + 1] - A[1], P[b * 3 + 2] - A[2]], ac = [P[c * 3] - A[0], P[c * 3 + 1] - A[1], P[c * 3 + 2] - A[2]];
  const ap = [q[0] - A[0], q[1] - A[1], q[2] - A[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac), d20 = dot(ap, ab), d21 = dot(ap, ac), den = d00 * d11 - d01 * d01 || 1e-18;
  let v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
  // clamped into the face (near enough for weights: the face nearest is all that is asked)
  v = Math.max(0, v); w = Math.max(0, w); if (v + w > 1) { const s = v + w; v /= s; w /= s; }
  const x = [A[0] + ab[0] * v + ac[0] * w, A[1] + ab[1] * v + ac[1] * w, A[2] + ab[2] * v + ac[2] * w];
  return [1 - v - w, v, w, Math.hypot(x[0] - q[0], x[1] - q[1], x[2] - q[2])];
}

function strapBib(bib, bodice, skirt, band, body, lod) {
  const C = BIB_STRAPS, Pb = bindPositions(bib), nb = Pb.length / 3;
  if (bib.geometry.userData.chicagoStraps) return null;
  let ytop = -Infinity, ybot = Infinity; for (let i = 0; i < nb; i++) { ytop = Math.max(ytop, Pb[i * 3 + 1]); ybot = Math.min(ybot, Pb[i * 3 + 1]); }
  // On the bodice (and the bib); on the skin only where the bodice has no cloth under the line.
  const castOf = (m) => { const W = weldMeshes([m]); return triangleGrid(W.P, W.tris, 0.03); };
  const onDress = [bodice, skirt].filter(Boolean).map(castOf), onBib = castOf(bib), skin = body ? castOf(body) : null;
  const onBodice = (ox, oy, oz, dx, dy, dz, far) => { let b = Infinity; for (const c of onDress) b = Math.min(b, c(ox, oy, oz, dx, dy, dz, far)); return b; };
  const cast = (ox, oy, oz, dx, dy, dz, far) => Math.min(onBodice(ox, oy, oz, dx, dy, dz, far), onBib(ox, oy, oz, dx, dy, dz, far));
  const dress = [bodice, skirt].filter(Boolean), Pds = dress.map((m) => bindPositions(m)), nearBib = pointGrid(Pb, 0.02);
  const Pw = band ? bindPositions(band) : null;
  const N = C.rows[Math.min(lod, 3)], gap = C.gap[Math.min(lod, 3)], add = { P: [], N: [], UV: [], SI: [], SW: [], index: [] };
  // UVs at the bib's own density (the check runs on at its size), folded back and forth along.
  const geo = bib.geometry, uvA = geo.attributes.uv, idx = geo.index.array; let du = 0, dp = 0;
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1]; du += Math.hypot(uvA.getX(a) - uvA.getX(b), uvA.getY(a) - uvA.getY(b)); dp += Math.hypot(Pb[a * 3] - Pb[b * 3], Pb[a * 3 + 1] - Pb[b * 3 + 1], Pb[a * 3 + 2] - Pb[b * 3 + 2]); }
  const dens = dp > 0 ? du / dp : 1, fold = (t) => { const v = ((t % 2) + 2) % 2; return v > 1 ? 2 - v : v; };
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const wOf = (attr, i, k) => (attr.isInterleavedBufferAttribute ? Math.round(attr.getComponent(i, k) * (attr.normalized ? 255 : 1)) : attr.array[i * 4 + k]);
  // A strap point's weights are those of the dress under it: of the three corners of the face
  // nearest it, blended as the point lies between them (one point's alone, or a few nearest by
  // distance, let the strap and the cloth part on a turn).
  const blendWeights = (q, on) => {
    let best = null, bd = Infinity;
    dress.forEach((m, j) => {
      if (on >= 0 && j !== on) return;
      const Pd = Pds[j], ix = m.geometry.index.array;
      for (let t = 0; t < ix.length; t += 3) {
        const a = ix[t], b = ix[t + 1], c = ix[t + 2];
        if (Math.abs(Pd[a * 3] - q[0]) > 0.06 || Math.abs(Pd[a * 3 + 1] - q[1]) > 0.06 || Math.abs(Pd[a * 3 + 2] - q[2]) > 0.06) continue;
        const [l0, l1, l2, d] = baryNearest(q, Pd, a, b, c);
        if (d < bd) { bd = d; best = [[l0, a, m], [l1, b, m], [l2, c, m]]; }
      }
    });
    if (!best) return [[0, 0, 0, 0], [sw.normalized ? (sw.array.BYTES_PER_ELEMENT === 2 ? 65535 : 255) : 1, 0, 0, 0]];
    const acc = new Map();
    for (const [w, i, m] of best) { const dsi = m.geometry.attributes.skinIndex, dsw = m.geometry.attributes.skinWeight; for (let k = 0; k < 4; k++) { const b = dsi.getComponent(i, k), v = dsw.getComponent(i, k); if (v > 0) acc.set(b, (acc.get(b) ?? 0) + w * v); } }
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((t, e) => t + e[1], 0) || 1;
    const one = sw.normalized ? (sw.array.BYTES_PER_ELEMENT === 2 ? 65535 : 255) : 1, I = [0, 0, 0, 0], W = [0, 0, 0, 0];
    top.forEach(([b, v], k) => { I[k] = b; W[k] = one === 1 ? v / sum : Math.round((one * v) / sum); });
    if (one !== 1) W[0] += one - W.reduce((t, v) => t + v, 0);
    return [I, W];
  };
  const out = [];
  for (const side of [-1, 1]) {
    let xo = 0; for (let i = 0; i < nb; i++) if (Pb[i * 3 + 1] > ytop - 0.01 && Pb[i * 3] * side > xo) xo = Pb[i * 3] * side;
    if (xo < C.width) continue;
    const xc = side * (xo - C.width / 2);
    // The shoulder's top over the strap's line, and the middle of the round over it.
    let ysh = -Infinity, zsh = 0;
    for (let z = -0.2; z <= 0.25; z += 0.005) { const h = cast(xc, ytop + 0.6, z, 0, -1, 0, 0.8); if (Number.isFinite(h) && ytop + 0.6 - h > ysh) { ysh = ytop + 0.6 - h; zsh = z; } }
    if (!Number.isFinite(ysh) || ysh < ytop + 0.05) continue;
    const yc = ysh - 0.05, zc = zsh;
    let y1 = ybot; if (Pw) { let yw = -Infinity; for (let i = 0; i < Pw.length / 3; i++) if (Pw[i * 3 + 2] < zc && Math.abs(Pw[i * 3] - xc) < 0.03) yw = Math.max(yw, Pw[i * 3 + 1]); if (Number.isFinite(yw)) y1 = yw - C.tuck; }
    const y0 = ytop - C.overlap, R = 0.4, step = 0.003;
    // People H22 round 10: laid `across` faces wide, each line of points on the cloth under it.
    // Cut as one face across (its two edges alone on the cloth), the dress under the middle of
    // the strap came 2.6 mm nearer on the idle pose than the straight line between its edges
    // (the cloth's own weights there), through the 2.5 mm gap: dark specks of the dress mid-way
    // down both straps in front (the review of round 9, collars/kate-apron-bib-front).
    // The lines are cast at the same stations (heights in front and behind, angles over the
    // shoulder), and the rows taken at the same stations on every line, by the middle line's
    // length: each line measured by its own length put its rows a few millimetres along from its
    // neighbour's, and a face 7 mm across folded over on itself.
    const A = C.across[Math.min(lod, 3)], lines = [];
    for (let e = 0; e <= A; e++) {
      const x0 = xc + side * C.width * (e / A - 0.5);
      // Out to the middle of the shoulder over the top (`spread`), clear of the neckline.
      const xAt = (f) => x0 + side * C.spread * smooth01(f);
      // Each hit is on the dress (on the skin only where there is none), with how far the bib or
      // the skirt stands in front of it there (`lift`): the strap runs on the bib, then off its
      // edge to the bodice in a straight pull, not down a step, and onto the skirt's top at the
      // back the same way (below); and which piece of the dress it lies on (for its weights).
      const hits = [];
      const ray = (ox, oy, oz, dx, dy, dz) => {
        // on the bodice where the ray meets it, standing off it by whatever lies in front of it
        // there (the bib's top, or at the back the skirt's top worn over the bodice's foot)
        const hd = onDress[0](ox, oy, oz, dx, dy, dz, R), hs = onDress[1] ? onDress[1](ox, oy, oz, dx, dy, dz, R) : Infinity, hb = onBib(ox, oy, oz, dx, dy, dz, R);
        let h = hd, on = 0; if (!Number.isFinite(h)) { h = hs; on = Number.isFinite(hs) ? 1 : -1; }
        if (!Number.isFinite(h) && skin) h = skin(ox, oy, oz, dx, dy, dz, R);
        if (!Number.isFinite(h)) h = hb;
        if (!Number.isFinite(h)) { hits.push(null); return; }
        const front = Math.min(hb, hs), lift = Number.isFinite(front) ? Math.max(0, h - front) : 0;
        if (hs < h - 0.001) on = 1;
        hits.push([ox + dx * h, oy + dy * h, oz + dz * h, -dx, -dy, -dz, lift, on]);
      };
      for (let y = y0; y < yc; y += step) ray(xAt((y - y0) / (yc - y0)), y, zc + R, 0, 0, -1);
      for (let k = 0, K = Math.ceil(Math.PI * 0.09 / step); k <= K; k++) { const ph = Math.PI * k / K; ray(xAt(1), yc + R * Math.sin(ph), zc + R * Math.cos(ph), 0, -Math.sin(ph), -Math.cos(ph)); }
      for (let y = yc - step; y > y1; y -= step) ray(xAt((y - y1) / (yc - y1)), y, zc - R, 0, 0, 1);
      lines.push(hits);
    }
    // the stations every line found the cloth at
    const keep = lines[0].map((_, k) => lines.every((l) => l[k]));
    const stations = lines.map((l) => l.filter((_, k) => keep[k]));
    if (stations[0].length < 8) continue;
    const lenOf = (hits) => { const s = [0]; for (let i = 1; i < hits.length; i++) s.push(s[i - 1] + Math.hypot(hits[i][0] - hits[i - 1][0], hits[i][1] - hits[i - 1][1], hits[i][2] - hits[i - 1][2])); return s; };
    const sMid = lenOf(stations[A >> 1]), Lmid = sMid.at(-1), at = [];
    for (let r = 0, j = 0; r <= N; r++) {
      const t = (Lmid * r) / N; while (j < sMid.length - 2 && sMid[j + 1] < t) j++;
      at.push([j, Math.min(1, Math.max(0, (t - sMid[j]) / ((sMid[j + 1] - sMid[j]) || 1)))]);
    }
    const edges = [];
    for (const hits of stations) {
      const s = lenOf(hits), L = s.at(-1), rows = [];
      for (const [j, f] of at) {
        const a = hits[j], b = hits[j + 1], t = s[j] + (s[j + 1] - s[j]) * f;
        const q = a.map((v, d) => v + (b[d] - v) * f), nl = Math.hypot(q[3], q[4], q[5]) || 1;
        rows.push([q[0], q[1], q[2], q[3] / nl, q[4] / nl, q[5] / nl, t, q[6], (f < 0.5 ? a : b)[7]]);
      }
      // off the bib's edge at no more than `pull` per length, then `gap` off what it lies on
      for (let r = 1; r <= N; r++) rows[r][7] = Math.max(rows[r][7], rows[r - 1][7] - C.pull * (rows[r][6] - rows[r - 1][6]));
      for (let r = N - 1; r >= 0; r--) rows[r][7] = Math.max(rows[r][7], rows[r + 1][7] - C.pull * (rows[r + 1][6] - rows[r][6]));
      // (and a little more over its last `ends` at the back, where it crosses from the bodice onto
      // the skirt's top as it goes under the waistband)
      for (const q of rows) { const e = C.ends[1] * smooth01((q[6] - (L - C.ends[0])) / C.ends[0]); for (let d = 0; d < 3; d++) q[d] += q[3 + d] * (gap + q[7] + e); }
      edges.push(rows);
    }
    if (edges.length !== A + 1) continue;
    const first = add.P.length / 3;
    for (let r = 0; r <= N; r++) for (let e = 0; e <= A; e++) {
      const q = edges[e][r]; add.P.push(q[0], q[1], q[2]);
      // the ribbon's own normal: across it and along it, turned out the way the ray came in
      const o = edges[Math.min(A, e + 1)][r], w = edges[Math.max(0, e - 1)][r], nx0 = o[0] - w[0], ny0 = o[1] - w[1], nz0 = o[2] - w[2];
      const p = edges[e][Math.min(N, r + 1)], m = edges[e][Math.max(0, r - 1)], ax = p[0] - m[0], ay = p[1] - m[1], az = p[2] - m[2];
      let nx = ay * nz0 - az * ny0, ny = az * nx0 - ax * nz0, nz = ax * ny0 - ay * nx0; const l = Math.hypot(nx, ny, nz) || 1;
      if (nx * q[3] + ny * q[4] + nz * q[5] < 0) { nx = -nx; ny = -ny; nz = -nz; }
      add.N.push(nx / l, ny / l, nz / l);
      add.UV.push(0.1 + (e / A) * C.width * dens, fold(q[6] * dens));
      const onBib = q[1] <= ytop + 0.002 && q[2] > zc;
      if (onBib) { const i = Math.max(0, nearBib(q[0], q[1], q[2], 8)); for (let k = 0; k < 4; k++) { add.SI.push(si.getComponent(i, k)); add.SW.push(wOf(sw, i, k)); } }
      else { const [I, W] = blendWeights(q, q[8]); for (let k = 0; k < 4; k++) { add.SI.push(I[k]); add.SW.push(W[k]); } }
    }
    for (let r = 0; r < N; r++) for (let e = 0; e < A; e++) {
      const a = first + r * (A + 1) + e, b = a + 1, c = a + A + 1, d = c + 1;
      add.index.push(a, c, b, b, c, d);
    }
    // the first face turned out (its normal against the ribbon's own)
    { const t = add.index.length - N * A * 6, [a, b, c] = [add.index[t], add.index[t + 1], add.index[t + 2]].map((v) => (v - 0) * 3);
      const P = add.P, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * add.N[a] + ny * add.N[a + 1] + nz * add.N[a + 2] < 0) for (let k = t; k < add.index.length; k += 3) { const q = add.index[k + 1]; add.index[k + 1] = add.index[k + 2]; add.index[k + 2] = q; } }
    out.push({ side: side < 0 ? 'right' : 'left', rows: N + 1, across: A, length: +edges[0][N][6].toFixed(3), from: +y0.toFixed(3), over: +ysh.toFixed(3), to: +y1.toFixed(3) });
  }
  if (!out.length) return null;
  const n0 = geo.attributes.position.count;
  appendGeometry(bib, { P: Float64Array.from(add.P), N: Float64Array.from(add.N), UV: add.UV, SI: add.SI, SW: add.SW, index: add.index });
  bib.geometry.userData.chicagoStraps = { first: n0, count: add.P.length / 3, rows: N + 1, across: C.across[Math.min(lod, 3)] };
  return out;
}

/** An apron's shoulder frills gathered as cloth: drawn, each was one flat sheet standing off the
 * strap like a wing ("the way that apron lays is messy and does not look like fabric"). Cut again
 * along the strap's outer edge, from where the drawn frill began in front to where it ended
 * behind (at least `span`, degrees round the shoulder, as drawn at the near level; the far
 * levels' drawn frills stop at the shoulder): a strip `width` wide laid out over the shoulder on the bodice under it (narrowed to
 * `shoulder` of that where the bodice faces up, between the `flat` bounds of its normal's height: People H22
 * round 11, the MacBook check found the frills still flaring out past Mary Reynolds's shoulders), its outer edge
 * standing a little off (`stand`), gathered in folds `fold` long and `depth` deep (by level: none at the
 * farthest) that deepen toward the hem, and narrowing at its two ends. Weights are the bodice's under each point. */
/* (round 15, T-4728: the near level's frill lies `gap` 3 mm off the bodice, was 2.5: over a narrowed strap the bodice under
 * the frill's outer edge swings up to it on the shoulder, and review run 53291590322 showed the points it reached as black dots
 * on the frill; tools/test_human_h22_round15.mjs, 12 points within 0.2 mm before, none after.) */
export const RUFFLE = Object.freeze({ piece: /apron_strap_frills(_lod\d+)?$/, strap: /apron_straps(_lod\d+)?$/, on: /bodice(_lod\d+)?$/,
  width: 0.04, stand: 0.004, gap: [0.003, 0.003, 0.006, 0.008], fold: 0.03, depth: [0.003, 0.0025, 0.0015, 0], tuck: 0.12, ends: 0.12, K: [200, 120, 40, 20], rows: [6, 4, 3, 2],
  span: [-135, 90], even: 0.025, shoulder: 0.3, ramp: 0.5, flat: [0.3, 0.8, 0.03] });
/* People H22 round 13 (the round 12 review, mary-apron-bib-front and -three-quarter: the frill still
 * stands out past her shoulders and off the far one): over the top of the shoulder the strip narrows
 * to `shoulder` 0.3 of its width (was 0.5) and its outer edge no longer stands off there (its
 * `stand` eased out by the same measure of the cloth facing up), so it lies on the shoulder along the
 * strap. The sewn edge eases onto the bodice over the same width as before (`ramp` 0.5 of the full
 * width there), not over half of the narrower strip: a steeper ease folded the strip along itself
 * on a raised arm (59 new creases at the near level against the bound of 40; 25 with the ease kept).
 * The weights are as round 11 left them (round 12's outer-edge weights folded it on a reach). */
/* People H22 round 15 (T-4728; the round 14 review, mary-apron-bib-front and -three-quarter: the
 * frill's corners still sit past the shoulder onto the sleeve). The strap is an even 4 cm wide in its
 * bind pose, but over the top of the shoulder its outer half is weighted to the upper arm as much as
 * the bodice under it, so when the arm comes down that half swings out and up with the sleeve: posed,
 * the strap is 9.5 cm across there and its outer edge stands 157 mm from her middle, level with the
 * shoulder joint, with the frill gathered along that edge past it (166 mm). Round 14 moved weight off
 * the arm instead; the bodice still swung out under the strap and the frill, and came through the
 * frill (346 points at the near level; the ragged edge in review run 53286679359). So the strap is
 * narrowed where it crosses the shoulder, in the bind pose: each point, by its share of the way across
 * the strap (its reach out past the inner edge, read along the edge every `step` radians round the
 * shoulder and evened `even` times), moves in along the
 * bodice by `narrow` of that, fully where the cloth faces within `full` degrees of straight up and not
 * at all past `none`, at its own height over the bodice, and takes the bodice's weights where it now
 * lies. Its outer edge then lies where the bodice swings less, the frill is gathered along that edge
 * as before (its weights read from the same bodice), and the strap runs down the chest and back at
 * its full width. At the levels in `clearAt` (the nearest, whose rebuilt collar lies close over the
 * strap at the neck) a point within `clear` of the collar is left where it was: narrowed there the
 * strap came through the collar on a turn, a breath and a reach (up to 22% of its points against the
 * bound of 5%, tools/test_human_neckwear_motion.mjs); the balanced level keeps the whole narrowing
 * and passes without it. Only the `levels` seen close are narrowed: at the light level (10 m) the
 * coarse frill, gathered along a narrowed strap, stood 37 mm past it (the bound is 24,
 * tools/test_human_h22_round11.mjs). */
export const STRAP_NARROW = Object.freeze({ narrow: 0.55, full: 15, none: 40, step: 0.02, even: 4, over: /collar(_lod\d+)?$/, clear: [0.01, 0.03], clearAt: [0], levels: [0, 1] });
/** Each point's facing: the area-weighted normal of its own faces (unwelded, so a strip's two sides keep theirs). */
function facing(geo) {
  const p = geo.attributes.position, idx = geo.index.array, F = new Float64Array(p.count * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], ax = p.getX(a), ay = p.getY(a), az = p.getZ(a);
    const e1 = [p.getX(b) - ax, p.getY(b) - ay, p.getZ(b) - az], e2 = [p.getX(c) - ax, p.getY(c) - ay, p.getZ(c) - az];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [a, b, c]) for (let d = 0; d < 3; d++) F[v * 3 + d] += n[d];
  }
  return F;
}
function narrowStrap(strap, under, yc, over = []) {
  const C = STRAP_NARROW, W = weldMeshes([strap]), G = W.G, P0 = Float64Array.from(W.P), S = surfaceOf(under), loops = loopsOf(W);
  // a collar over the strap: the strap is left as it was within `clear` of it
  const O = over.map((m) => bindPositions(m)), free = (p) => { let best = Infinity; for (const Q of O) for (let j = 0; j < Q.length; j += 3) { const d = (Q[j] - p[0]) ** 2 + (Q[j + 1] - p[1]) ** 2 + (Q[j + 2] - p[2]) ** 2; if (d < best) best = d; } return smooth01((Math.sqrt(best) - C.clear[0]) / (C.clear[1] - C.clear[0])); };
  const geo = strap.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, nrm = geo.attributes.normal, bytes = sw.normalized && sw.array.constructor === Uint8Array, c0 = Math.cos(C.none * Math.PI / 180), c1 = Math.cos(C.full * Math.PI / 180);
  const out = [], moved = new Set();
  for (const side of [1, -1]) {
    const mine = []; for (let g = 0; g < G; g++) if (side * P0[g * 3] > 0) mine.push(g);
    if (mine.length < 8) continue;
    // its inner edge round the shoulder: the boundary's least reach out at each `step` of angle, read along its segments (not
    // point by point, which steps where the edge has a long segment), then evened (a ragged line here is a ragged outer edge)
    const ang = new Map(); for (const g of mine) ang.set(g, Math.atan2(P0[g * 3 + 2], P0[g * 3 + 1] - yc));
    const inner = new Map();
    for (const l of loops) for (const g of l) for (const h of W.edgeNb[g]) {
      if (h < g || side * P0[g * 3] <= 0 || side * P0[h * 3] <= 0) continue;
      const lo = ang.get(g), hi = ang.get(h); if (Math.abs(lo - hi) > Math.PI || lo === hi) continue;
      for (let k = Math.ceil(Math.min(lo, hi) / C.step); k * C.step <= Math.max(lo, hi); k++) {
        const f = (k * C.step - lo) / (hi - lo), x = side * (P0[g * 3] + f * (P0[h * 3] - P0[g * 3]));
        if (!inner.has(k) || x < inner.get(k)) inner.set(k, x);
      }
    }
    const ks = [...inner.keys()].sort((x, y) => x - y); if (ks.length < 6) continue;
    let L = ks.map((k) => inner.get(k));
    for (let it = 0; it < C.even; it++) L = L.map((x, i) => i && i + 1 < L.length ? 0.25 * L[i - 1] + 0.5 * x + 0.25 * L[i + 1] : x);
    const at = (a) => { const f = a / C.step - ks[0], i = Math.max(0, Math.min(L.length - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i)); return L[i] + (L[i + 1] - L[i]) * t; };
    let n = 0, most = 0;
    for (const g of mine) {
      const a = ang.get(g), up = smooth01((Math.cos(a) - c0) / (c1 - c0)); if (!(up > 0)) continue;
      const dx = Math.max(0, side * P0[g * 3] - at(a)) * C.narrow * up * (O.length ? free([P0[g * 3], P0[g * 3 + 1], P0[g * 3 + 2]]) : 1); if (!(dx > 1e-5)) continue;
      const p = [P0[g * 3], P0[g * 3 + 1], P0[g * 3 + 2]], q = [p[0] - side * dx, p[1], p[2]];
      // its height over the bodice kept (along the bodice's normal under where it was, laid again where it goes), and the
      // bodice's weights where it now lies
      const a0 = S.at(p), a1 = S.at(q); let foot = null;
      if (a0 && a1) {
        const m0 = a0.n, m1 = a1.n, h0 = S.hit([p[0] + m0[0] * 0.04, p[1] + m0[1] * 0.04, p[2] + m0[2] * 0.04], [-m0[0], -m0[1], -m0[2]], 0.08), h1 = S.hit([q[0] + m1[0] * 0.04, q[1] + m1[1] * 0.04, q[2] + m1[2] * 0.04], [-m1[0], -m1[1], -m1[2]], 0.08);
        if (h0 && h1) { const off = (p[0] - h0[0]) * m0[0] + (p[1] - h0[1]) * m0[1] + (p[2] - h0[2]) * m0[2]; for (let k = 0; k < 3; k++) q[k] = h1[k] + m1[k] * off; foot = h1; }
      }
      for (let k = 0; k < 3; k++) W.P[g * 3 + k] = q[k];
      if (foot) {
        const I = [], Wt = []; S.skinAt(foot, I, Wt); const t = Wt.reduce((x, y) => x + y, 0) || 1;
        let w = Wt.map((x) => x / t);
        if (bytes) { const ints = w.map((x) => Math.floor(x * 255)); let rest = 255 - ints.reduce((a, b) => a + b, 0); for (let j = 0; rest > 0; j = (j + 1) % 4, rest--) ints[j]++; w = ints.map((x) => x / 255); }
        for (const [, i] of W.members[g]) { for (let k = 0; k < 4; k++) { si.setComponent(i, k, I[k] ?? 0); sw.setComponent(i, k, w[k] ?? 0); } moved.add(i); }
      }
      n++; most = Math.max(most, dx);
    }
    if (n) out.push({ side: side > 0 ? 'left' : 'right', points: n, in: +most.toFixed(4) });
  }
  if (!out.length) return null;
  const F0 = facing(geo);
  writeBack(W, null);
  // each moved point's normal turned as its own faces turned (the strap's two sides keep their own)
  if (nrm) { const F1 = facing(geo), a = new THREE.Vector3(), b = new THREE.Vector3(), turn = new THREE.Quaternion(), v = new THREE.Vector3();
    for (const i of moved) { a.fromArray(F0, i * 3); b.fromArray(F1, i * 3); if (!(a.lengthSq() > 0 && b.lengthSq() > 0)) continue; turn.setFromUnitVectors(a.normalize(), b.normalize()); v.fromBufferAttribute(nrm, i).applyQuaternion(turn).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
    nrm.needsUpdate = true; }
  si.needsUpdate = true; sw.needsUpdate = true;
  return out;
}
/** Even a gathered strip's skin weights along it (points base.., K + 1 columns of `cols` rows,
 * columns `step` metres apart): Gaussian over `sigma` metres within each row, the top four kept. */
function evenWeights(SI, SW, base, K, cols, step, sigma) { evenGrid(SI, SW, base, K, cols, cols, 1, step, sigma); }
/** The same over any grid: K + 1 points along (`along` apart in the arrays) by `cols` across
 * (`across` apart), each evened over its neighbours along it. */
function evenGrid(SI, SW, base, K, cols, along, across, step, sigma) {
  if (!(sigma > 0) || !(step > 0)) return;
  const half = Math.ceil((2.5 * sigma) / step), out = [];
  for (let c = 0; c <= K; c++) for (let r = 0; r < cols; r++) {
    const acc = new Map();
    let tw = 0;
    for (let k = Math.max(0, c - half); k <= Math.min(K, c + half); k++) {
      const f = Math.exp(-(((k - c) * step) ** 2) / (2 * sigma * sigma)), i = (base + k * along + r * across) * 4;
      tw += f;
      for (let j = 0; j < 4; j++) { const w = SW[i + j]; if (w > 0) acc.set(SI[i + j], (acc.get(SI[i + j]) ?? 0) + w * f); }
    }
    const top = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0) || tw || 1;
    out.push(top.map(([b, w]) => [b, w / sum]));
  }
  // weights as the strip holds them: a byte scale (255) keeps whole steps summing to 255
  const full = SW[base * 4] + SW[base * 4 + 1] + SW[base * 4 + 2] + SW[base * 4 + 3], bytes = full > 1.5;
  for (let c = 0; c <= K; c++) for (let r = 0; r < cols; r++) {
    const q = out[c * cols + r], i = (base + c * along + r * across) * 4;
    let w = q.map((e) => e[1] * (bytes ? 255 : 1));
    if (bytes) { w = w.map(Math.floor); let rest = 255 - w.reduce((a, x) => a + x, 0); for (let k = 0; rest > 0 && w.length; k = (k + 1) % w.length, rest--) w[k]++; }
    for (let j = 0; j < 4; j++) { SI[i + j] = q[j]?.[0] ?? 0; SW[i + j] = w[j] ?? 0; }
  }
}

const angleOf = (p, yc) => Math.atan2(p[2], p[1] - yc);

/** Before refining: the drawn frills left out. Returns, per side, their angular extent round the shoulder. */
function clearRuffles(frills, yc) {
  const P = bindPositions(frills), idx = frills.geometry.index.array, used = new Set(idx), ext = {};
  for (const i of used) { const side = Math.sign(P[i * 3]) || 1, a = angleOf([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], yc); const e = (ext[side] ??= [RUFFLE.span[0] * Math.PI / 180, RUFFLE.span[1] * Math.PI / 180]); e[0] = Math.min(e[0], a); e[1] = Math.max(e[1], a); }
  const uv = frills.geometry.attributes.uv; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  if (uv) for (const i of used) { u0 = Math.min(u0, uv.getX(i)); u1 = Math.max(u1, uv.getX(i)); v0 = Math.min(v0, uv.getY(i)); v1 = Math.max(v1, uv.getY(i)); }
  frills.geometry.setIndex(new THREE.BufferAttribute(new (idx.constructor)(0), 1));
  frills.geometry.userData = { ...frills.geometry.userData, chicagoRebuilt: { frills: 'gathered again' } };
  return { ext, uvBox: Number.isFinite(u0) ? [u0, u1, v0, v1] : [0, 1, 0, 1] };
}

function buildRuffles(frills, strap, under, lod, yc, cleared) {
  const C = RUFFLE, K = C.K[Math.min(lod, 3)], rows = C.rows[Math.min(lod, 3)], S = surfaceOf(under);
  const Ws = weldMeshes([strap]), loops = loopsOf(Ws), [u0, u1, v0, v1] = cleared.uvBox;
  const P = [], UV = [], SI = [], SW = [], index = [];
  const smooth = (A, it) => { for (let k = 0; k < it; k++) { const B = A.map((p) => p.slice()); for (let i = 1; i + 1 < A.length; i++) for (let d = 0; d < 3; d++) B[i][d] = 0.25 * A[i - 1][d] + 0.5 * A[i][d] + 0.25 * A[i + 1][d]; A.splice(0, A.length, ...B); } };
  for (const side of [1, -1]) {
    const ext = cleared.ext[side]; if (!ext) continue;
    // Sample both edges at the same angles. Binning individual vertices can
    // pick the inner edge where the outer edge has a long segment, kicking
    // the gathers across the strap and back by its entire width.
    const bins = new Map();
    for (const l of loops) for (const g of l) for (const h of Ws.edgeNb[g]) {
      if (h < g || side * Ws.P[g * 3] <= 0 || side * Ws.P[h * 3] <= 0) continue;
      const a = Ws.P.subarray(g * 3, g * 3 + 3), b = Ws.P.subarray(h * 3, h * 3 + 3);
      const lo = angleOf(a, yc), hi = angleOf(b, yc);
      if (Math.abs(lo - hi) > Math.PI || lo === hi) continue;
      const first = Math.max(ext[0], Math.min(lo, hi)), last = Math.min(ext[1], Math.max(lo, hi));
      for (let k = Math.ceil(first / 0.05); k * 0.05 <= last; k++) {
        const f = (k * 0.05 - lo) / (hi - lo), x = a[0] + f * (b[0] - a[0]);
        if (!bins.has(k) || side * x > side * bins.get(k)[0]) bins.set(k, [x, a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])]);
      }
    }
    const edge = [...bins.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    if (edge.length < 6) continue;
    smooth(edge, 2);
    const len = [0]; for (let i = 1; i < edge.length; i++) len.push(len[i - 1] + Math.hypot(edge[i][0] - edge[i - 1][0], edge[i][1] - edge[i - 1][1], edge[i][2] - edge[i - 1][2]));
    const total = len.at(-1), R = [];
    for (let c = 0; c <= K; c++) { const want = total * c / K; let i = 1; while (i < len.length - 1 && len[i] < want) i++; const f = Math.min(1, Math.max(0, (want - len[i - 1]) / Math.max(1e-9, len[i] - len[i - 1]))); R.push([0, 1, 2].map((d) => edge[i - 1][d] + (edge[i][d] - edge[i - 1][d]) * f)); }
    smooth(R, 6);
    const base = P.length / 3, cols = rows + 1, F = [];
    // Over the top of the shoulder (the cloth there faces up) the strip narrows to `shoulder` of
    // its width, so it lies along the strap and not out over the arm (round 11); eased along the
    // strip over some `flat[2]` metres, so its edge does not step (a step folds on a reach).
    const ups = R.map((p) => { const at = S.at(p), ny = at ? at.n[1] : 0; return smooth01(Math.max(0, ny - C.flat[0]) / (C.flat[1] - C.flat[0])); });
    for (let it = 0, its = Math.round((C.flat[2] / Math.max(1e-4, total / K)) ** 2); it < its; it++) { const B = ups.slice(); for (let c = 1; c < K; c++) B[c] = 0.25 * ups[c - 1] + 0.5 * ups[c] + 0.25 * ups[c + 1]; ups.splice(0, ups.length, ...B); }
    for (let c = 0; c <= K; c++) {
      const u = c / K, p = R[c], a = R[Math.max(0, c - 1)], b = R[Math.min(K, c + 1)];
      const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), at0 = S.at(p), n = at0 ? at0.n : [side, 0, 0];
      // Out from the strap, square to it, along the cloth.
      let d = [side, 0, 0]; const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; d = [d[0] - dn * n[0], d[1] - dn * n[1], d[2] - dn * n[2]];
      const dt = d[0] * t[0] + d[1] * t[1] + d[2] * t[2]; d = unit([d[0] - dt * t[0], d[1] - dt * t[1], d[2] - dt * t[2]]);
      const up = ups[c];
      const endK = Math.min(1, Math.min(u, 1 - u) / C.ends), w = C.width * (0.25 + 0.75 * Math.sin(endK * Math.PI / 2)) * (1 - (1 - C.shoulder) * up);
      const s = total * u, wave = Math.sin(2 * Math.PI * s / C.fold);
      for (let r = 0; r <= rows; r++) {
        const v = -C.tuck + (1 + C.tuck) * r / rows, vv = Math.max(0, v);
        const q = [p[0] + d[0] * v * w, p[1] + d[1] * v * w, p[2] + d[2] * v * w];
        const hit = S.hit([q[0] + n[0] * 0.06, q[1] + n[1] * 0.06, q[2] + n[2] * 0.06], [-n[0], -n[1], -n[2]], 0.12);
        const at = hit ? S.at(hit) : null, nn = at ? at.n : n, foot = hit ?? q;
        const h = C.gap[Math.min(lod, 3)] + C.stand * vv ** 1.5 * (1 - up) + C.depth[Math.min(lod, 3)] * wave * (0.1 + 0.45 * vv);
        // Sew the tuck into the strap, easing back onto the bodice by
        // half width. The two pieces can otherwise part on a turn.
        const seam = smooth01(1 - 2 * vv * (1 - (1 - C.shoulder) * up) / (1 - (1 - C.ramp) * up));
        for (let j = 0; j < 3; j++) foot[j] += seam * (q[j] - foot[j]);
        F.push({ foot, nn, h: h * (1 - seam) });
        S.skinAt(foot, SI, SW);
        UV.push(u0 + (u1 - u0) * u, v0 + (v1 - v0) * vv);
      }
    }
    // People H22 (T-4308, round 7): the bodice's weights evened along the strip too. Read point
    // by point they step from the shoulder's to the arm's over a centimetre or two of the seam,
    // and on a raised or reaching arm the strip folded sharp along those steps (83 new creases
    // at the near level, tools/test_human_neckwear_motion.mjs); a frill is one gathered strip and
    // bends round the shoulder as one, so each point takes its neighbours' weights along it
    // (Gaussian, RUFFLE.even metres), its own row only.
    evenWeights(SI, SW, base, K, cols, total / K, C.even);
    // The cloth under it evened along the strip (a drawn bodice is bumpy), then the folds laid on.
    for (let it = 0; it < 6; it++) { const T = F.map((f) => ({ ...f, foot: f.foot.slice(), nn: f.nn.slice() })); for (let c = 1; c < K; c++) for (let r = 0; r <= rows; r++) { const a = F[(c - 1) * cols + r], b = F[c * cols + r], e = F[(c + 1) * cols + r], t2 = T[c * cols + r]; for (let d = 0; d < 3; d++) { t2.foot[d] = 0.25 * a.foot[d] + 0.5 * b.foot[d] + 0.25 * e.foot[d]; t2.nn[d] = 0.25 * a.nn[d] + 0.5 * b.nn[d] + 0.25 * e.nn[d]; } } F.splice(0, F.length, ...T); }
    for (const { foot, nn, h } of F) { const m = unit(nn); P.push(foot[0] + m[0] * h, foot[1] + m[1] * h, foot[2] + m[2] * h); }
    // The pattern runs back to front on both shoulders. Across the strap
    // runs in opposite directions, so mirror the winding with the pattern.
    for (let c = 0; c < K; c++) for (let r = 0; r < rows; r++) {
      const i0 = base + c * cols + r, i1 = i0 + 1, i2 = i0 + cols, i3 = i2 + 1;
      if (side > 0) index.push(i0, i2, i1, i1, i2, i3);
      else index.push(i0, i1, i2, i1, i3, i2);
    }
  }
  if (!index.length) return null;
  const Pa = Float64Array.from(P), n = Pa.length / 3, Nn = graphNormals(Pa, index, n);
  appendGeometry(frills, { P: Pa, N: Nn, UV, SI, SW, index });
  return { points: n, triangles: index.length / 3 };
}

/** A livery coat's neck: drawn, its standing collar ended in front in two small hooks, and the
 * coat's V under the stock showed bare skin to the top button ("his collar does not look
 * natural"). The hooks are faired out (points of the collar's top edge standing more than `burr`
 * off the edge's own smoothed line or forward of the collar's front, and the cloth within
 * `reach` of them, pressed back and evened in place), and
 * the V is filled with a shirt front in the stock's linen, laid on the chest `lift` off the skin
 * from under the coat's edges (`under` past them each side) up under the stock. */
export const LIVERY = Object.freeze({ coat: /livery_coat_body(_lod\d+)?$/, stock: /white_stock(_lod\d+)?$/,
  burr: 0.004, reach: 0.015, iters: 12, lift: 0.0022, under: 0.014, below: 0.012, above: 0.008, rows: [14, 10, 6, 4], cols: [12, 8, 6, 4] });

function deburrNeck(coat) {
  const C = LIVERY, W = weldMeshes([coat]), loops = loopsOf(W);
  if (!loops.length) return 0;
  const mean = (l) => l.reduce((a, g) => a + W.P[g * 3 + 1], 0) / l.length, top = loops.reduce((a, l) => (mean(l) > mean(a) ? l : a));
  // The edge's own line, smoothed along it.
  const Q = Float64Array.from(W.P);
  for (let it = 0; it < 8; it++) { const T = Float64Array.from(Q); for (const g of top) { const l = W.edgeNb[g]; if (l.length !== 2) continue; for (let d = 0; d < 3; d++) T[g * 3 + d] = 0.5 * Q[g * 3 + d] + 0.25 * (Q[l[0] * 3 + d] + Q[l[1] * 3 + d]); } Q.set(T); }
  // And the front of the collar standing forward of the collar's own front line (its usual
  // depth there, by the lower third of the front edge's points).
  const fz = top.filter((g) => Math.abs(W.P[g * 3]) < 0.07 && W.P[g * 3 + 2] > 0.04).map((g) => W.P[g * 3 + 2]).sort((a, b) => a - b);
  const line = fz.length ? fz[Math.floor(fz.length / 3)] : Infinity;
  const seeds = top.filter((g) => Math.hypot(W.P[g * 3] - Q[g * 3], W.P[g * 3 + 1] - Q[g * 3 + 1], W.P[g * 3 + 2] - Q[g * 3 + 2]) > C.burr || (Math.abs(W.P[g * 3]) < 0.07 && W.P[g * 3 + 2] > line + C.burr));
  if (!seeds.length) return 0;
  const dist = distanceFrom(W, seeds), wgt = new Float64Array(W.G);
  let n = 0; for (let g = 0; g < W.G; g++) if (dist[g] < C.reach) { wgt[g] = 1 - dist[g] / C.reach; n++; }
  // Pressed back to the line first (front points only), then evened.
  for (let g = 0; g < W.G; g++) if (wgt[g] && Math.abs(W.P[g * 3]) < 0.07 && W.P[g * 3 + 2] > line + 0.002) W.P[g * 3 + 2] -= wgt[g] * (W.P[g * 3 + 2] - line - 0.002);
  for (let it = 0; it < C.iters; it++) {
    const T = Float64Array.from(W.P);
    for (let g = 0; g < W.G; g++) { if (!wgt[g]) continue; const l = W.edgeNb[g].length === 2 ? W.edgeNb[g] : W.nb[g]; if (!l.length) continue; for (let d = 0; d < 3; d++) { let a = 0; for (const h of l) a += W.P[h * 3 + d]; T[g * 3 + d] += 0.5 * wgt[g] * (a / l.length - W.P[g * 3 + d]); } }
    W.P.set(T);
  }
  writeBack(W, null);
  return n;
}

/** The cloth inside a coat's front V, between `y0` and `y1`: a patch laid on the chest `lift`
 * off the skin from under the coat's edges (`under` past them each side), in `into`'s mesh. */
function fillFront(coat, into, body, lod, y0, y1, reach = 0.06, under = LIVERY.under) {
  const C = LIVERY, W = weldMeshes([coat]), loops = loopsOf(W), S = surfaceOf(body);
  const mean = (l) => l.reduce((a, g) => a + W.P[g * 3 + 1], 0) / l.length, top = loops.reduce((a, l) => (mean(l) > mean(a) ? l : a));
  const front = top.filter((g) => W.P[g * 3 + 2] > 0.04 && Math.abs(W.P[g * 3]) < reach).map((g) => [W.P[g * 3], W.P[g * 3 + 1], W.P[g * 3 + 2]]);
  if (front.length < 6 || !(y1 > y0)) return null;
  const apex = Math.min(...front.map((p) => p[1]));
  // Each side's edge of the V as x by height.
  const edgeX = (side, y) => { let best = null; for (const p of front) { if (side * p[0] < -0.002) continue; const d = Math.abs(p[1] - y); if (!best || d < best[0]) best = [d, p[0]]; } return best ? best[1] : 0; };
  const rows = C.rows[Math.min(lod, 3)], cols = C.cols[Math.min(lod, 3)];
  const P = [], UV = [], SI = [], SW = [], index = [];
  for (let r = 0; r <= rows; r++) {
    const y = y0 + (y1 - y0) * r / rows, yy = Math.min(Math.max(y, apex), y1 + 0.02);
    const xl = Math.min(edgeX(-1, yy), -0.004) - under, xr = Math.max(edgeX(1, yy), 0.004) + under;
    for (let c = 0; c <= cols; c++) {
      const x = xl + (xr - xl) * c / cols, hit = S.hit([x, y, 0.4], [0, 0, -1], 0.6) ?? [x, y, 0.09], at = S.at(hit), n = at ? at.n : [0, 0, 1];
      P.push(hit[0] + n[0] * C.lift, hit[1] + n[1] * C.lift, hit[2] + n[2] * C.lift);
      S.skinAt(hit, SI, SW); UV.push(0.02 + 0.1 * c / cols, 0.02 + 0.1 * r / rows);
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i0 = r * (cols + 1) + c, i1 = i0 + 1, i2 = i0 + cols + 1, i3 = i2 + 1; index.push(i0, i1, i2, i1, i3, i2); }
  const Pa = Float64Array.from(P), n = Pa.length / 3, Nn = graphNormals(Pa, index, n);
  let agree = 0; for (let i = 0; i < n; i++) agree += Nn[i * 3 + 2];
  if (agree < 0) { for (let t = 0; t < index.length; t += 3) { const q = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = q; } for (let i = 0; i < Nn.length; i++) Nn[i] = -Nn[i]; }
  appendGeometry(into, { P: Pa, N: Nn, UV, SI, SW, index });
  return { points: n, triangles: index.length / 3 };
}

/** The lowest point, in front, of a piece (a stock's or a collar's bottom edge under the chin). */
function frontBottom(mesh) {
  const P = bindPositions(mesh); let y = Infinity;
  for (const i of new Set(mesh.geometry.index.array)) if (P[i * 3 + 2] > 0.03 && Math.abs(P[i * 3]) < 0.03) y = Math.min(y, P[i * 3 + 1]);
  return y;
}

function fillShirtFront(coat, stock, body, lod) {
  const C = LIVERY, W = weldMeshes([coat]), loops = loopsOf(W);
  const mean = (l) => l.reduce((a, g) => a + W.P[g * 3 + 1], 0) / l.length, top = loops.reduce((a, l) => (mean(l) > mean(a) ? l : a));
  const ys = top.filter((g) => W.P[g * 3 + 2] > 0.04 && Math.abs(W.P[g * 3]) < 0.06).map((g) => W.P[g * 3 + 1]);
  if (!ys.length) return null;
  const sb = frontBottom(stock), apex = Math.min(...ys);
  if (!Number.isFinite(sb) || sb <= apex) return null;
  return fillFront(coat, stock, body, lod, apex - C.below, sb + C.above);
}

/** A frock coat's waistcoat at the far levels: drawn there, its front was left open where the
 * drawn lapels lay over it; cut again, the lapels are narrower and the skin showed through. The
 * waistcoat is closed in its own cloth from under the coat's break up under the shirt collar. */
export const FAR_WAISTCOAT = Object.freeze({ coat: /frock_coat_body(_lod\d+)?$/, waistcoat: /waistcoat[a-z_0-9]*?(_lod\d+)?$/, collar: /shirt_standing_collar(_lod\d+)?$/, from: 2, below: 0.06, reach: 0.16, under: 0.025 });

/** A collar never comes up over the chin: drawn, a lady's high collar stood level all round at
 * the height of the underside of her chin and so covered it from in front. Round the neck, its
 * top is kept `clear` under the head's lowest skin there (the jaw and chin), the band between
 * `band` under that line and the top pressed down into it (texture and all, so lace stays lace). */
export const CHIN = Object.freeze({ pieces: /(collar|stock|neckband|neckcloth|jabot|ruff)(_lod\d+)?$/, clear: 0.012, band: 0.035, sectors: 36 });
/** People H22 (T-4308, round 8): John Glessner's standing shirt collar at the front, under the
 * chin. Its top there stood 3 mm under the chin at rest (the head's skin weighted to the head
 * lies higher than the chin's underside, so `clear` under it is not clear of the chin) and a
 * deep breath, the head held level as the chest lifts, brought the chin down to within half a
 * millimetre of it: the two edges met raggedly. Within `deg` of the front (easing out over
 * `ease`) such a collar's top is kept `more` further under. */
export const CHIN_FRONT = Object.freeze({ pieces: /shirt_standing_collar(_lod\d+)?$/, more: 0.0035, deg: 30, ease: 20 });

/** The underside of the head round the neck, by angle: a function of (x, z) giving the lowest
 * height of the head's skin over that direction, or Infinity. */
function jawOf(body, J) {
  const nk = J.neck_01; if (!nk) return null;
  const C = CHIN, B = bindPositions(body), si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight, bones = body.skeleton.bones;
  const low = new Array(C.sectors).fill(Infinity), sec = (x, z) => Math.floor(((Math.atan2(x - nk[0], z - nk[2]) + Math.PI) / (2 * Math.PI)) * C.sectors) % C.sectors;
  for (let i = 0; i < B.length / 3; i++) {
    let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
    if (!/^(head|jaw)/.test(bones[best]?.name ?? '')) continue;
    if (Math.hypot(B[i * 3] - nk[0], B[i * 3 + 2] - nk[2]) > 0.11) continue;
    const k = sec(B[i * 3], B[i * 3 + 2]); low[k] = Math.min(low[k], B[i * 3 + 1]);
  }
  // Evened round the neck (a gap takes its neighbours').
  const sm = low.map((_, k) => { const a = [low[(k + C.sectors - 1) % C.sectors], low[k], low[(k + 1) % C.sectors]].filter(Number.isFinite); return a.length ? Math.min(...a) * 0.5 + a.reduce((x, y) => x + y, 0) / a.length * 0.5 : Infinity; });
  // People H22 round 10: read between the sectors' middles, not sector by sector. Held flat over
  // each 10 degree sector, the line under the jaw stepped up or down by up to a few millimetres
  // at each sector's edge, and the collar's top band pressed under it stepped with it: a wavy,
  // jagged top edge where it meets the neck as he turns (the review of round 9, john-turn f02, f04).
  return (x, z) => ringAt(sm, (Math.atan2(x - nk[0], z - nk[2]) + Math.PI) / (2 * Math.PI) * C.sectors - 0.5);
}
/** A value held per sector round a ring, read at fractional sector `u` (0 the first sector's
 * middle) between the two nearest middles; a sector with none takes the other's, or Infinity. */
function ringAt(vals, u) {
  const n = vals.length, k0 = ((Math.floor(u) % n) + n) % n, k1 = (k0 + 1) % n, f = u - Math.floor(u), a = vals[k0], b = vals[k1];
  if (!Number.isFinite(a)) return b; if (!Number.isFinite(b)) return a;
  return a + (b - a) * f;
}

function clearChin(mesh, jaw) {
  const C = CHIN, P = bindPositions(mesh), n = P.length / 3, pos = mesh.geometry.attributes.position, inv = mesh.bindMatrix.clone().invert(), v = new THREE.Vector3();
  const F = CHIN_FRONT, front = F.pieces.test(mesh.name ?? '');
  const capAt = (x, z) => jaw(x, z) - C.clear - (front ? F.more * (1 - smooth01((Math.abs(Math.atan2(x, z)) * 180 / Math.PI - F.deg) / F.ease)) : 0);
  // The piece's top by direction, then each point pressed into the band under the line. (Round
  // 10: the top is read between the sectors' middles too, as the jaw's line is: held per sector,
  // each point's squeeze stepped at the sector's edge. The band's foot below is still read per
  // sector: read between them it drew the collar's top in under the chin, and a deep breath left
  // 1.2 mm under it at 1.5 m, -2.0 at 10 m; tools/test_human_neckwear_motion.mjs CHIN.)
  const S = C.sectors, uOf = (i) => (Math.atan2(P[i * 3], P[i * 3 + 2]) + Math.PI) / (2 * Math.PI) * S, secOf = (i) => Math.floor(uOf(i)) % S;
  const topS = new Array(S).fill(-Infinity);
  for (let i = 0; i < n; i++) { const k = secOf(i); topS[k] = Math.max(topS[k], P[i * 3 + 1]); }
  for (let k = 0; k < S; k++) if (topS[k] === -Infinity) topS[k] = Infinity;
  const topAt = (i) => ringAt(topS.map((t) => (Number.isFinite(t) ? t : NaN)), uOf(i) - 0.5);
  // ...and its radius at the band's foot there: what is pressed down comes no further out (a top
  // that flared forward under the chin would stand out as a shelf).
  const foot = new Map(), keyOf = (i) => Math.round(Math.atan2(P[i * 3], P[i * 3 + 2]) * S / (2 * Math.PI));
  for (let i = 0; i < n; i++) { const cap = capAt(P[i * 3], P[i * 3 + 2]); if (!Number.isFinite(cap) || Math.abs(P[i * 3 + 1] - (cap - C.band)) > 0.008) continue; const k = keyOf(i), r = Math.hypot(P[i * 3], P[i * 3 + 2]); (foot.get(k) ?? foot.set(k, []).get(k)).push(r); }
  const footOf = (k) => { const a = foot.get(k) ?? foot.get(k - 1) ?? foot.get(k + 1); if (!a) return Infinity; a.sort((x, y) => x - y); return a[a.length >> 1]; };
  const footAt = (i) => footOf(keyOf(i));
  let moved = 0;
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1], cap = capAt(P[i * 3], P[i * 3 + 2]), t = Math.max(topAt(i), y);
    if (!Number.isFinite(cap) || !(t > cap)) continue;
    const base = cap - C.band; if (y <= base) continue;
    const ny = base + (y - base) * (cap - base) / Math.max(1e-6, t - base);
    const r = Math.hypot(P[i * 3], P[i * 3 + 2]), rf = footAt(i), k = r > rf + 0.003 ? (rf + 0.003) / r : 1;
    v.set(P[i * 3] * k, ny, P[i * 3 + 2] * k).applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z); moved++;
  }
  if (moved) { pos.needsUpdate = true; mesh.geometry.computeBoundingSphere(); }
  return moved;
}

/** A coat's neckline (its collar's top edge and front corners) faired along its line, every
 * level: drawn, the stand's front corners were notched. */
export const NECK_ITERS = 16;
function fairNeck(coat) {
  const W = weldMeshes([coat]), loops = loopsOf(W);
  if (!loops.length) return 0;
  const mean = (l) => l.reduce((a, g) => a + W.P[g * 3 + 1], 0) / l.length, top = loops.reduce((a, l) => (mean(l) > mean(a) ? l : a));
  const only = new Uint8Array(W.G); for (const g of top) only[g] = 1;
  fairOutline(W, NECK_ITERS, only);
  writeBack(W, null);
  return top.length;
}

// The old 1812 kerchief was fitted to the skin before the short gown was
// eased. Recut it on the dressed bodice so the white cloth follows the
// shoulders. The front and back points, and the boy's wide open collar,
// follow tools/human_women_1812.py and tools/human_child_1812.py.
// Reconstructed fit, using the existing garment, material and draw call.
function cutShoulderCloth(piece, under, boy) {
  const J = bindJoints(under), neck = J.neck_01;
  if (!neck || !J.upperarm_l) return null;
  const bones = under.skeleton.bones.map(b => piece.skeleton.bones.findIndex(q => q.name === b.name));
  if (bones.some(i => i < 0)) return null;
  const day = /_gown_bodice_lod/.test(under.name);
  const width = Math.abs(J.upperarm_l[0]) * (boy ? 0.84 : 0.87);
  const cloth = under.geometry.clone();
  // Float positions keep the fold clear even on quantized levels. Cut in
  // bind space, preserving the jacket's interpolated skin rows at the edge.
  cloth.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(bindPositions(under)), 3));
  const pos = cloth.attributes.position;
  cutGeometry(cloth, i => {
    const x = Math.abs(pos.getX(i)), z = pos.getZ(i) - neck[2], y = pos.getY(i) - neck[1];
    if (boy) {
      // The two points meet at the throat and open over the placket.
      return Math.min(width - x, y + (z > 0 ? 0.113 : 0.125) - x * 0.21, Math.max(-z, x + 0.16 * y));
    }
    const drop = z > 0 ? (day ? 0.27 : 0.30) : (day ? 0.225 : 0.195);
    return Math.min(width - x, y + drop - x * (z > 0 ? 1.1 : 0.81));
  });
  if (!cloth.index.count) { cloth.dispose(); return null; }
  compactGeometry(cloth);
  const si = cloth.attributes.skinIndex;
  for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) si.setComponent(i, k, bones[si.getComponent(i, k)]);
  // Lift along the welded surface normal, including across UV seams. Shallow
  // ridges fan out from each folded point towards the shoulders.
  const W = weldMeshes([{ geometry: cloth, bindMatrix: new THREE.Matrix4() }]);
  const N = graphNormals(W.P, W.tris, W.G);
  for (let g = 0; g < W.G; g++) {
    const i = g * 3, x = W.P[i], h = neck[1] - W.P[i + 1];
    const angle = Math.atan2(x, Math.max(0.04, 0.30 - h));
    const fold = boy ? 0 : 0.002 * (1 - Math.cos(7 * angle));
    for (let k = 0; k < 3; k++) W.P[i + k] += (0.007 + fold) * N[i + k];
  }
  const old = piece.geometry;
  cloth.name = old.name;
  cloth.userData = { ...old.userData };
  piece.geometry = cloth;
  W.parts[0].mesh = piece;
  writeBack(W, graphNormals(W.P, W.tris, W.G));
  old.dispose();
  return { mesh: piece.name, on: under.name, points: si.count };
}

// Cloth hangs past the waistband. Ease it away from the trouser top
// before placing the fastenings, with a little more room in the open
// fronts and no change above the lower ribs.
function easeVestHem(vest, open) {
  const W = weldMeshes([vest]), spine = bindJoints(vest).spine_02;
  if (!spine || !W.G) return;
  let hem = Infinity;
  for (let i = 1; i < W.P.length; i += 3) hem = Math.min(hem, W.P[i]);
  for (let i = 0; i < W.P.length; i += 3) {
    const x = W.P[i] - spine[0], z = W.P[i + 2] - spine[2], r = Math.hypot(x, z);
    const fall = 1 - smooth01((W.P[i + 1] - hem) / 0.20);
    if (!fall || r < 0.04) continue;
    const ease = fall * (0.012 + (open ? 0.007 * Math.max(0, z / r) : 0));
    W.P[i] += ease * x / r;
    W.P[i + 2] += ease * z / r;
  }
  writeBack(W, graphNormals(W.P, W.tris, W.G));
}

// T-4542. The four working waistcoats cut anew. As exported their faces stop below the shoulder
// (the far levels have none there at all) and every edge runs face by face, and a panel laid over
// the gap read as an epaulette. So the old cloth is only measured here, and one new cloth is cut
// over it: two fronts and a back, in one piece over both shoulders, its rows and columns laid out
// from its own edges, so the neck, the fronts, the hem and the armholes are smooth curves at
// every level. Cut after waistcoats of the 1830s and 1840s (V&A O13513, LACMA M.2007.211.1066,
// the Met 24.160.3): the shoulder runs from the side of the neck to the joint of the arm and no
// further, and the armhole is an oval from there down the front of the arm and under it.
// Proportions are reconstructed, as fractions of the shoulder joint's distance from the spine.
// `tip`, the end of the shoulder seam, looks short: the bodies are bound with the arms straight
// out, and as they hang the cloth there comes out over the joint.
const WORK_VEST = /^(settler_1812|mahoney_patrick_1835|bardwell_otis_1835|anonymous_working_driver_1904)_waistcoat_(brown|open|0)_lod([0-3])$/;
export const VEST_CUT = Object.freeze({
  neck: 0.41, tip: 0.625, front: 0.79, back: 0.80,         // across: neck side, shoulder's end, armhole's front and back
  notch: 0.060, pit: 0.114, throat: 0.20, nape: 0.003,       // down from the joint: armhole's widest, its bottom, the V; nape below the neck
  cell: [0.0105, 0.023, 0.034, 0.052],                       // size of a face, by level
  ease: [0.005, 0.012], brace: [0.0085, 0.0097, 0.011, 0.0185], edge: 0.0035, lip: [0.003, 0.003, 0.005], turn: 0.02,
});
/** A front edge's distance from the centre line: `h` up from the hem, `t` 0 to 1 from the throat to the neck. */
const VEST_FRONT = Object.freeze({
  0: (h, t, neck) => neck * Math.max(0, t),
  brown: (h, t, neck) => 0.016 + 0.008 * Math.min(1, h / 0.25) + (neck - 0.024) * Math.max(0, t) + 0.020 * (1 - smooth01(h / 0.05)),
  open: (h, t, neck) => 0.112 + (neck - 0.112) * smooth01((t - 0.15) / 0.85) + 0.014 * (1 - smooth01(h / 0.06)),
});
export function cutWaistcoat(vest, shirt, braces = null) { const g = cutWaistcoatSteps(vest, shirt, braces); for (;;) { const n = g.next(); if (n.done) return n.value; } }
/** The same a short step at a time (human-build-steps.js). Nothing of `vest` changes before the last. */
export function* cutWaistcoatSteps(vest, shirt, braces = null) {
  const match = WORK_VEST.exec(vest.name);
  if (!match || !shirt || vest.geometry.userData.vestCut) return null;
  const J = bindJoints(shirt), C = VEST_CUT;
  if (!J.neck_01 || !J.upperarm_l || !J.upperarm_r) return null;
  const bones = shirt.skeleton.bones.map((b) => vest.skeleton.bones.findIndex((v) => v.name === b.name));
  const lod = Number(match[3]), style = match[2], closed = style === '0', cell = C.cell[lod], strap = C.brace[lod];
  const span = (J.upperarm_l[0] - J.upperarm_r[0]) / 2, jy = (J.upperarm_l[1] + J.upperarm_r[1]) / 2, z0 = (J.upperarm_l[2] + J.upperarm_r[2]) / 2 - 0.016;
  const notch = jy - C.notch, throat = jy - C.throat, xNeck = C.neck * span;
  const Ss = surfaceOf(shirt); yield;
  const Sv = surfaceOf(vest); yield;
  const Wb = braces ? weldMeshes([braces], 'surface') : null, overBraces = Wb ? triangleGrid(Wb.P, Wb.tris, 0.03) : null;
  const HALF = Math.PI / 2, FAR = 0.38;

  // The old hem, by angle about the spine, faired.
  const SECT = 48, hem = new Float64Array(SECT).fill(Infinity), sector = (th) => ((Math.round(th / (2 * Math.PI) * SECT) % SECT) + SECT) % SECT;
  for (let i = 0; i < Sv.W.P.length; i += 3) { const k = sector(Math.atan2(Sv.W.P[i], Sv.W.P[i + 2] - z0)); hem[k] = Math.min(hem[k], Sv.W.P[i + 1]); }
  const low = hem.reduce((m, y) => Math.min(m, y), Infinity);
  for (let k = 0; k < SECT; k++) if (!(hem[k] < low + 0.03)) hem[k] = NaN;
  const known = [...hem].filter(Number.isFinite), meanHem = known.reduce((a, y) => a + y, 0) / known.length;
  for (let k = 0; k < SECT; k++) if (!Number.isFinite(hem[k])) hem[k] = meanHem;
  for (let it = 0; it < 12; it++) { const q = Float64Array.from(hem); for (let k = 0; k < SECT; k++) hem[k] = 0.5 * q[k] + 0.25 * (q[(k + 1) % SECT] + q[(k + SECT - 1) % SECT]); }
  const hemAt = (th) => { const u = ((th / (2 * Math.PI) * SECT) % SECT + SECT) % SECT, k = Math.floor(u), f = u - k; return hem[k] * (1 - f) + hem[(k + 1) % SECT] * f; };

  // Where a ray out of the chest meets the shirt, and how far over it the old cloth and the braces lie.
  // Over the shoulder: in from outside, in the plane at x, `phi` from straight ahead up and over to straight back.
  const over = (x, phi) => {
    const u = Math.sin(phi), f = Math.cos(phi), o = [x, notch + u * FAR, z0 + f * FAR], d = [0, -u, -f];
    let h = Ss.hit(o, d, FAR); for (const dx of [0.004, -0.004, 0.012, -0.012, 0.022, 0.034, 0.048].map((q) => (x < 0 ? -q : q))) { if (h) break; h = Ss.hit([x + dx, o[1], o[2]], d, FAR); if (h) h[0] = x; }
    if (!h) return null;
    const far = (p) => (p[1] - notch) * u + (p[2] - z0) * f, v = Sv.hit(o, d, FAR), b = overBraces ? FAR - overBraces(...o, ...d, FAR) : -Infinity;
    return { o: [x, notch, z0], d: [0, u, f], r: far(h), v: v ? far(v) - far(h) : NaN, b: b - far(h) };
  };
  // Round the body: level, out from the axis, at the angle `th` from straight ahead.
  const round = (y, th) => {
    const o = [0, y, z0], d = [Math.sin(th), 0, Math.cos(th)], far = (p) => Math.hypot(p[0], p[2] - z0);
    const hit = (S) => { for (const up of [0, 0.01, 0.025]) for (const t of [0, 0.02, -0.02, 0.06, -0.06]) { const h = S.hit([0, y + up, z0], [Math.sin(th + t), 0, Math.cos(th + t)], FAR); if (h) return h; } return null; };
    const h = hit(Ss), v = hit(Sv), b = overBraces ? overBraces(...o, ...d, FAR) : Infinity;
    if (!h && !v) return null;
    const r = h ? far(h) : far(v) - C.ease[0];
    return { o, d, r, v: v ? far(v) - r : NaN, b: Number.isFinite(b) ? b - r : -Infinity };
  };
  const pointOf = (q, off = 0) => q.d.map((d, k) => q.o[k] + d * (q.r + off));
  const top = over(xNeck, HALF); if (!top) return null;
  const crest = pointOf(top)[1];
  const edgeX = (y) => VEST_FRONT[style](y - low, (y - throat) / (crest - throat), xNeck);
  // The back of the neck: where the centre of the back stands `nape` under the neck's joint.
  let nape = 0; for (let k = 1; k < 90 && !nape; k++) { const phi = HALF + k * Math.PI / 180, q = over(0, phi); if (q && pointOf(q)[1] < J.neck_01[1] - C.nape) nape = phi; }
  if (!nape) return null;

  const count = (m) => Math.max(2, Math.round(m / cell)), n = count(0.125), m = count(0.30), Rf = count(0.18), Rn = count(0.11), Rb = count(0.15), R = Rf + Rn + Rb;
  const B1 = count(throat - meanHem), B = B1 + count(notch - throat), cols = 2 * n + m;
  const ids = new Map(), rays = [], index = [], edge = [];   // `edge`: 1 at a cut edge
  const put = (key, q, e = 0) => { let i = ids.get(key); if (i === undefined) { i = rays.length; ids.set(key, i); rays.push(q); edge.push(e); } return i; };
  for (const s of [-1, 1]) {
    const shoulder = [];
    for (let r = 0; r <= R; r++) {
      if (r % 8 === 0) yield;
      // The row's ends: on the front edge, the neck or the middle of the back, and on the armhole.
      let xi, pi; const po = r <= Rf ? HALF * r / Rf : HALF + HALF * (r - Rf) / (Rn + Rb);
      if (r < Rf) { pi = po; xi = edgeX(notch); for (let k = 0; k < 4; k++) { const q = over(s * xi, pi); if (!q) return null; xi = edgeX(pointOf(q)[1]); } }
      else if (r <= Rf + Rn) { const u = HALF * (r - Rf) / Rn; xi = xNeck * Math.cos(u); pi = HALF + (nape - HALF) * Math.sin(u); }
      else { xi = 0; pi = nape + (Math.PI - nape) * (r - Rf - Rn) / Rb; }
      if (xi < 1e-9) xi = 0;
      const up = Math.sin(po) ** 2, xo = span * (r < Rf ? C.front + (C.tip - C.front) * up : C.back + (C.tip - C.back) * up), row = [];
      for (let c = 0; c <= n; c++) {
        const t = c / n, x = xi + (xo - xi) * t, q = over(s * x, pi + (po - pi) * t); if (!q) return null;
        row.push(put(x === 0 ? `m,s${r}` : `${s},s${r},${c}`, q, c === n || (c === 0 && r < Rf + Rn + 1)));
      }
      shoulder.push(row);
    }
    // Round the body, hem to armhole.
    const angle = (i) => { const p = pointOf(rays[i]); return Math.atan2(Math.abs(p[0]), p[2] - z0); };
    const front = shoulder[0].map(angle), back = shoulder[R].map(angle), body = [];
    let last0 = 0;   // (from the last one's angle: the columns of a row ask at almost one height)
    const oval = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);   // (even steps round the oval, where it turns down as where it is flat)
    const inner = (y) => { const x = edgeX(y); let th = last0; if (x <= 0) return 0; for (let k = 0; k < (last0 ? 1 : 4); k++) { const q = round(y, s * th); if (!q) return th; th = Math.atan2(x, pointOf(q)[2] - z0); } return (last0 = th); };
    for (let b = 0; b < B; b++) {
      if (b % 8 === 0) yield;
      const row = [];
      for (let c = 0; c <= cols; c++) {
        const even = (c - n) / m, mid = even > 0 && even < 1, side = mid ? even + (oval(even) - even) * (b / B) ** 2 : even;
        // (the front columns fan out from the front edge)
        const base = c <= n ? front[c] : mid ? front[n] + (back[n] - front[n]) * side : back[cols - c];
        const high = mid ? notch - (C.pit - C.notch) * Math.sqrt(1 - (2 * side - 1) ** 2) : notch;
        const yOf = (th) => { const lo = hemAt(s * th) + (closed ? 0 : 0.012 * (1 - smooth01(c * 0.125 / n / 0.03))); return b <= B1 ? lo + (throat - lo) * b / B1 : throat + (high - throat) * (b - B1) / (B - B1); };
        let th = base, y = yOf(th);
        if (c < n) { const t0 = inner(y); th = t0 + (front[n] - t0) * (base - front[0]) / (front[n] - front[0]); y = yOf(th); }
        const q = round(y, s * th); if (!q) return null;
        const middle = c === cols || (c === 0 && closed && b <= B1);
        row.push(put(middle ? `m,b${b},${c}` : `${s},b${b},${c}`, q, b === 0 || (c === 0 && !(closed && b < B1))));
      }
      body.push(row);
    }
    // The armhole's bottom, between the two ends of the shoulder's strip.
    const last = [...shoulder[0]];
    for (let c = 1; c < m; c++) { const t = oval(c / m), th = front[n] + (back[n] - front[n]) * t, q = round(notch - (C.pit - C.notch) * Math.sqrt(1 - (2 * t - 1) ** 2), s * th); if (!q) return null; last.push(put(`${s},a${c}`, q, 1)); }
    for (let c = 0; c <= n; c++) last.push(shoulder[R][n - c]);
    body.push(last);
    // Faces wind outward on both sides; each quad is split along its shorter diagonal below.
    const quads = (rows) => { for (let r = 1; r < rows.length; r++) for (let c = 1; c < rows[r].length; c++) { const q = [rows[r - 1][c - 1], rows[r - 1][c], rows[r][c], rows[r][c - 1]]; index.push(s > 0 ? q : q.reverse()); } };
    quads(body); quads(shoulder);
  }

  // How far over the shirt the new cloth lies: as the old did, carried on over the shoulder where
  // the old had none, over the braces, and down close to the linen at its cut edges.
  yield;
  const V = rays.length, near = Array.from({ length: V }, () => new Set());
  for (const q of index) for (let k = 0; k < 4; k++) { near[q[k]].add(q[(k + 1) % 4]); near[q[(k + 1) % 4]].add(q[k]); }
  const P = new Float64Array(V * 3), nb = near.map((x) => [...x]), off = new Float64Array(V), held = new Uint8Array(V);
  for (let i = 0; i < V; i++) { const v = rays[i].v; held[i] = v > 0 && v < 0.035 && !edge[i] && !nb[i].some((j) => edge[j]) ? 1 : 0; off[i] = held[i] ? v : C.ease[0]; }
  for (let it = 0; it < 30; it++) for (let i = 0; i < V; i++) { if (held[i]) continue; let a = 0; for (const j of nb[i]) a += off[j]; off[i] = a / nb[i].length; }
  const lane = (x) => smooth01((Math.abs(x) - 0.04) / 0.02) * smooth01((0.130 - Math.abs(x)) / 0.02);
  const bends = (y) => smooth01((y - jy - 0.02) / 0.03);   // (the cloth there turns most as the arms come down: more room)
  const gapOf = (i) => { const g = (edge[i] ? 0.003 : 0.004) + (edge[i] ? 0.001 : 0.0055) * bends(P[i * 3 + 1]); return overBraces ? g + (strap + 0.0045 * bends(P[i * 3 + 1]) - g) * lane(P[i * 3]) : g; };
  const linen = Ss.W, linenN = graphNormals(linen.P, linen.tris, linen.G), faces = Array.from({ length: V }, () => []);
  for (let i = 0; i < V; i++) P.set(pointOf(rays[i]), i * 3);
  for (let i = 0; i < V; i++) {
    const y = pointOf(rays[i])[1], high = smooth01((y - throat) / 0.12);
    const o = Math.max(C.ease[0], off[i] * (1 - high) + Math.min(C.ease[1], off[i]) * high);
    P.set(pointOf(rays[i], Math.max(gapOf(i), edge[i] && y > throat ? Math.min(o, C.edge) : o)), i * 3);
  }
  yield;
  // Faired: cloth spans the linen's gathers. The cut edges run along their own line only.
  const tris = [], flat = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  for (const [a, b, c, d] of index) if (flat(a, c) <= flat(b, d)) tris.push(a, b, c, a, c, d); else tris.push(a, b, d, b, c, d);
  const seen = new Map(), line = Array.from({ length: V }, () => []);
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const a = tris[t + k], b = tris[t + (k + 1) % 3], key = a < b ? a * V + b : b * V + a; seen.set(key, seen.has(key) ? null : [a, b]); }
  const rim = [...seen.values()].filter(Boolean); for (const [a, b] of rim) { line[a].push(b); line[b].push(a); }
  const corner = line.map((l, i) => { if (l.length !== 2) return l.length > 0; const a = [0, 1, 2].map((k) => P[l[0] * 3 + k] - P[i * 3 + k]), b = [0, 1, 2].map((k) => P[l[1] * 3 + k] - P[i * 3 + k]); return (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)) > -0.6; });
  const fair = (pairs, all = true) => {
    const at = [], from = [0], to = [];
    for (let i = 0; i < V; i++) { const l = line[i].length ? line[i] : nb[i]; if (corner[i] || !(all || line[i].length)) continue; at.push(i); to.push(...l); from.push(to.length); }
    const A = Int32Array.from(at), F = Int32Array.from(from), L = Int32Array.from(to), Q = new Float64Array(A.length * 3);
    for (let it = 0; it < pairs * 2; it++) {
      const w = it % 2 ? MU : LAMBDA;
      for (let a = 0; a < A.length; a++) {
        let x = 0, y = 0, z = 0; for (let e = F[a]; e < F[a + 1]; e++) { const j = L[e] * 3; x += P[j]; y += P[j + 1]; z += P[j + 2]; }
        const m = 1 / (F[a + 1] - F[a]), i = A[a] * 3; Q[a * 3] = w * (x * m - P[i]); Q[a * 3 + 1] = w * (y * m - P[i + 1]); Q[a * 3 + 2] = w * (z * m - P[i + 2]);
      }
      for (let a = 0; a < A.length; a++) for (let k = 0; k < 3; k++) P[A[a] * 3 + k] += Q[a * 3 + k];
    }
  };
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) faces[tris[t + k]].push(t);
  const clear = (deep) => {
    const N = graphNormals(P, tris, V), lift = new Float64Array(V), up = 0.03;
    for (let i = 0; i < V; i++) {
      const gap = gapOf(i), nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], h = Ss.hit([P[i * 3] + nx * up, P[i * 3 + 1] + ny * up, P[i * 3 + 2] + nz * up], [-nx, -ny, -nz], up + gap);
      if (h) lift[i] = gap - ((P[i * 3] - h[0]) * nx + (P[i * 3 + 1] - h[1]) * ny + (P[i * 3 + 2] - h[2]) * nz);
    }
    // (over the breeches' band too, where the old cloth cleared it)
    for (let i = 0; i < V; i++) {
      if (P[i * 3 + 1] > low + 0.12) continue;
      const a = Math.atan2(P[i * 3], P[i * 3 + 2] - z0), d = [Math.sin(a), 0, Math.cos(a)], h = Sv.hit([0, P[i * 3 + 1], z0], d, FAR);
      if (h) lift[i] = Math.max(lift[i], Math.hypot(h[0], h[2] - z0) - Math.hypot(P[i * 3], P[i * 3 + 2] - z0) - 0.002);
    }
    // And the linen's own points, where a face of the new cloth cuts across the round of the shoulder.
    if (deep) {
      const cast = triangleGrid(P, tris, 0.03), nearest = pointGrid(P, Math.max(0.01, cell / 2)), A = [0, 0, 0], e = (i, j) => [0, 1, 2].map((k) => P[j * 3 + k] - P[i * 3 + k]);
      for (let g = 0; g < linen.P.length; g += 3) {
        if (linen.P[g + 1] < low || Math.abs(linen.P[g]) > span) continue;
        for (let k = 0; k < 3; k++) A[k] = linen.P[g + k] - linenN[g + k] * 0.012;
        const h = cast(A[0], A[1], A[2], linenN[g], linenN[g + 1], linenN[g + 2], 0.022); if (!Number.isFinite(h)) continue;
        const need = 0.003 + 0.006 * bends(linen.P[g + 1]) + (overBraces ? (strap - 0.005) * lane(linen.P[g]) : 0) - (h - 0.012); if (need <= 0) continue;
        for (let k = 0; k < 3; k++) A[k] += linenN[g + k] * h;
        const at = nearest(A[0], A[1], A[2]); if (at < 0) continue;
        // (the face it is under, by its corners' shares)
        let best = null, out = Infinity;
        for (const t of faces[at]) {
          const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]], u = e(a, b), w = e(a, c), p = [0, 1, 2].map((k) => A[k] - P[a * 3 + k]), n = cross(u, w), nn = n[0] * n[0] + n[1] * n[1] + n[2] * n[2] || 1e-12, dot = (q) => (q[0] * n[0] + q[1] * n[1] + q[2] * n[2]) / nn;
          const y = dot(cross(p, w)), z = dot(cross(u, p)), worst = -Math.min(0, y, z, 1 - y - z);
          if (worst < out) { out = worst; best = [[a, 1 - y - z], [b, y], [c, z]]; }
        }
        const share = best.reduce((m, [, w]) => m + Math.max(0, w) ** 2, 0) || 1;
        for (const [i, w] of best) lift[i] = Math.max(lift[i], need * Math.max(0, w) / share);
      }
    }
    for (let it = 0; it < 4; it++) { const q = Float64Array.from(lift, (x) => Math.max(0, x)); for (let i = 0; i < V; i++) { let a = 0; for (const j of nb[i]) a += q[j]; lift[i] = Math.max(q[i], 0.9 * a / nb[i].length); } }
    for (let i = 0; i < V; i++) if (lift[i] > 0) for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * lift[i];
  };
  const passes = [14, 6, 3, 1][lod];
  for (let k = 0; k < 3; k++) { yield; fair(passes); fair(2 * passes, false); yield; clear(k > 0); }
  yield; clear(true); yield;

  // It moves as the shirt does over the shoulder and as the old waistcoat did below, evened.
  // (`shared`: from where to where the one passes into the other; human-drape.js bindLayers.)
  const shared = [jy - 0.28, jy - 0.20], size = vest.skeleton.bones.length, used = new Map(), rows = [];
  for (let i = 0; i < V; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], t = smooth01((p[1] - shared[0]) / (shared[1] - shared[0])), row = new Map();
    for (const [S, w, map] of [[Ss, t, bones], [Sv, 1 - t, null]]) { if (!(w > 0)) continue; const I = [], Wt = []; S.skinAt(p, I, Wt); const sum = Wt.reduce((a, x) => a + x, 0) || 1; for (let k = 0; k < 4; k++) { if (!(Wt[k] > 0)) continue; const b = map ? map[I[k]] : I[k]; if (!(b >= 0 && b < size)) return null; if (!used.has(b)) used.set(b, used.size); row.set(b, (row.get(b) ?? 0) + w * Wt[k] / sum); } }
    rows.push(row);
  }
  yield;
  const K = used.size, names = [...used.keys()]; let D = new Float64Array(V * K);
  rows.forEach((row, i) => { for (const [b, w] of row) D[i * K + used.get(b)] = w; });
  for (let it = 0; it < (overBraces ? 0 : [2, 1, 0, 0][lod]); it++) { const Q = new Float64Array(V * K); for (let i = 0; i < V; i++) for (let b = 0; b < K; b++) { let a = 0; for (const j of nb[i]) a += D[j * K + b]; Q[i * K + b] = 0.5 * (D[i * K + b] + a / nb[i].length); } D = Q; }

  // Along the cut edges the shares are evened, braces or not (not at level 2, where the neckerchief is laid on it as it is): read off the linen point
  // by point they jumped at the shoulder's tip, and the edge there stood in steps as the arms came down.
  const along = line.flatMap((l, i) => (l.length === 2 && P[i * 3 + 1] > throat ? [i] : []));
  for (let it = 0; it < [6, 3, 0, 1][lod]; it++) { const Q = D.slice(); for (const i of along) for (let b = 0; b < K; b++) D[i * K + b] = 0.5 * Q[i * K + b] + 0.25 * (Q[line[i][0] * K + b] + Q[line[i][1] * K + b]); }

  yield;
  // The cut edges turned in to the linen: the cloth has a thickness, and no light shows under it. (Not at level 3, seen from 25 m and more: the
  // turned strip is shorter there than the faces beside it, and came through them.)
  const N = graphNormals(P, tris, V), pos = Array.from(P), nrm = Array.from(N), from = Array.from({ length: V }, (_, i) => i), idx = [...tris];
  if (lod < 3) {
    const turned = new Map(), out = new Map();
    const edges = lod < 2 ? rim : rim.filter(([a, b]) => Math.abs(P[a * 3] + P[b * 3]) > (C.neck + C.tip) * span);   // (level 2: the armholes' only, at the neck it stood up over the neckerchief)
    for (const [a, b] of edges) { const e = unit([0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k])); for (const i of [a, b]) { const o = cross(e, [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]), s = out.get(i) ?? [0, 0, 0]; out.set(i, s.map((x, k) => x + o[k])); } }
    // (from the chest up the turning reaches the linen: at the shoulder's tip, where the cloth lies highest, a dark gap showed under it from behind)
    const depth = (i) => {
      if (P[i * 3 + 1] < notch || Math.abs(P[i * 3]) < 0.6 * span) return C.lip[lod];   // (at the neck, and over a strap, it stops short)
      const n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], h = Ss.hit([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n.map((x) => -x), C.turn);
      return h ? Math.max(C.lip[lod], 0.0005 + (P[i * 3] - h[0]) * n[0] + (P[i * 3 + 1] - h[1]) * n[1] + (P[i * 3 + 2] - h[2]) * n[2]) : C.lip[lod];
    };
    for (const [i, o] of out) { const u = unit(o), n0 = pos.length / 3; turned.set(i, n0); for (const deep of [0, depth(i) * (closed ? smooth01((P[i * 3 + 1] - throat) / 0.05 + (Math.abs(P[i * 3]) > 0.06 ? 1 : 0)) : 1)]) { for (let k = 0; k < 3; k++) { pos.push(P[i * 3 + k] - N[i * 3 + k] * deep - (deep ? u[k] * 0.001 : 0)); nrm.push(N[i * 3 + k] + 0.4 * u[k]); } from.push(i); } }
    for (const [a, b] of edges) { const p = turned.get(a), q = turned.get(b); idx.push(q, p, p + 1, q, p + 1, q + 1); }
  }
  yield;
  const geo = vest.geometry, total = from.length, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, full = sw.normalized ? (sw.array.BYTES_PER_ELEMENT === 2 ? 65535 : 255) : 0;
  const SI = new (si.array.constructor)(total * 4), SW = new (full ? sw.array.constructor : Float32Array)(total * 4), pa = new Float32Array(total * 3), na = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  const Binv = vest.bindMatrix.clone().invert(), nBack = new THREE.Matrix3().getNormalMatrix(Binv), v = new THREE.Vector3();
  for (let i = 0; i < total; i++) {
    v.fromArray(pos, i * 3).applyMatrix4(Binv).toArray(pa, i * 3); v.fromArray(nrm, i * 3).applyMatrix3(nBack).normalize().toArray(na, i * 3);
    uv[i * 2] = 0.5 + Math.atan2(pos[i * 3], pos[i * 3 + 2] - z0) / (2 * Math.PI); uv[i * 2 + 1] = pos[i * 3 + 1];
    const g = from[i] * K, heavy = names.map((b, k) => [b, D[g + k]]).filter((e) => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = heavy.reduce((a, e) => a + e[1], 0);
    let rest = full; heavy.forEach(([b, w], k) => { SI[i * 4 + k] = b; SW[i * 4 + k] = full ? Math.round(w / sum * full) : w / sum; rest -= SW[i * 4 + k]; }); if (full) SW[i * 4] += rest;
  }
  const cut = new THREE.BufferGeometry();
  cut.setAttribute('position', new THREE.BufferAttribute(pa, 3)); cut.setAttribute('normal', new THREE.BufferAttribute(na, 3)); cut.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  cut.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); cut.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, sw.normalized));
  cut.setIndex(new THREE.BufferAttribute(total > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1));
  cut.name = geo.name; cut.userData = { ...geo.userData, vestCut: { points: V, triangles: tris.length / 3, throat, shared, collar: closed ? [jy + 0.03, C.neck * span] : null } };
  cut.computeBoundingBox(); cut.computeBoundingSphere();
  vest.geometry = cut; geo.dispose();
  return cut.userData.vestCut;
}

/** A waistcoat's edges as exported saw in and out in teeth a face wide (the export left out the
 * faces it found under the coat, face by face), and where the coat stands open they show
 * ("the collar of the coats often have a jagged end", the owner, 2026-11-29). Every open edge
 * is faired along its own line, in the cloth's plane, every level. */
export const WAISTCOAT_EDGES = /_waistcoat(_(?!collar)[a-z]+)*(_\d+)?(_lod\d+)?$/, WAISTCOAT_EDGE_ITERS = 24;
function fairEdges(mesh, iters) {
  const W = weldMeshes([mesh]); let n = 0;
  for (let g = 0; g < W.G; g++) if (W.edgeNb[g].length === 2) n++;
  if (!n) return 0;
  fairOutline(W, iters);
  writeBack(W, null);
  return n;
}

/** Refine a body's trims at the near level. Returns { refined: [{ mesh, from, to }] }, stored on
 * root.userData.chicagoTrim. `opts.chestHeld: false` leaves the chest panel as it was (T-4732's
 * test measures the notch before and after; the page never passes it). */
export function* refineTrimsSteps(root, opts = {}) {
  const list = [], report = { refined: [], rebuilt: [] };
  const skinned = []; root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isSkinnedMesh && o.geometry?.index && o.geometry.attributes.skinWeight) skinned.push(o); });
  const body = skinned.find((m) => m.material?.name === 'skin');
  // Collars kept under the chin, every level.
  if (body) { const J = bindJoints(body), jaw = jawOf(body, J); if (jaw) for (const m of skinned.filter((x) => CHIN.pieces.test(x.name))) { yield; const k = clearChin(m, jaw); if (k) (report.chin ??= []).push({ mesh: m.name, points: k }); } }
  const collars = skinned.filter((m) => COLLAR.test(m.name));
  if (body && collars.length) {
    const B = yield* bodyFieldSteps(body);
    for (const mesh of collars) {
      yield;
      const rank = layerRank(mesh), lod = +((/_lod(\d+)$/.exec(mesh.name) ?? [0, 0])[1]);
      // (a neckband is cut in its dress's own cloth, so the dress it lies on shares its material)
      const sameCloth = NECKBAND.piece.test(mesh.name);
      const under = skinned.filter((m) => m !== mesh && (sameCloth || m.material !== mesh.material) && (m === body || (layerRank(m) > 0 && layerRank(m) <= rank && !COLLAR.test(m.name))));
      const casts = under.map((m) => { const Wm = weldMeshes([m]); return triangleGrid(Wm.P, Wm.tris, 0.03); });
      const r = rebuildCollar(mesh, casts, B, lod);
      if (r) report.rebuilt.push({ mesh: mesh.name, ...r });
    }
  }
  // The cook's apron bib strapped over the shoulders (round 9).
  for (const bib of skinned.filter((m) => BIB_STRAPS.piece.test(m.name))) {
    const lod = (/_lod(\d+)$/.exec(bib.name) ?? [0, 0])[1], sfx = (m) => (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod;
    const bodice = skinned.find((m) => BIB_STRAPS.on.test(m.name) && sfx(m)), band = skinned.find((m) => BIB_STRAPS.band.test(m.name) && sfx(m)) ?? null, skirt = skinned.find((m) => BIB_STRAPS.skirt.test(m.name) && sfx(m)) ?? null;
    if (!bodice) continue;
    yield;
    const r = strapBib(bib, bodice, skirt, band, body, +lod);
    if (r) (report.strapped ??= []).push({ mesh: bib.name, straps: r });
  }
  // A frock coat's drawn lapels and facings left out before refining (cut again after).
  const tailor = [];
  for (const lapels of skinned.filter((m) => LAPEL.piece.test(m.name))) {
    const lod = (/_lod(\d+)$/.exec(lapels.name) ?? [0, 0])[1], sfx = (m) => (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod;
    const coat = skinned.find((m) => LAPEL.coat.test(m.name) && sfx(m)), silk = skinned.find((m) => LAPEL.silk.test(m.name) && sfx(m));
    if (!coat || !silk) continue;
    yield;
    const fit = root.userData.chicagoFrockCoat?.find((f) => f.facing?.mesh === silk.name);
    tailor.push({ lapels, coat, silk, lod: +lod, brk: clearLapels(lapels, silk, fit) });
  }
  // An apron's drawn shoulder frills left out before refining (gathered again after).
  const ruffles = [];
  if (body) { const yc = bindJoints(body).clavicle_l?.[1] - 0.23 || 1.2;
    for (const frills of skinned.filter((m) => RUFFLE.piece.test(m.name))) {
      const lod = (/_lod(\d+)$/.exec(frills.name) ?? [0, 0])[1], sfx = (m) => (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod;
      const strap = skinned.find((m) => RUFFLE.strap.test(m.name) && sfx(m)), under = skinned.find((m) => RUFFLE.on.test(m.name) && sfx(m));
      if (!strap || !under) continue;
      yield;
      ruffles.push({ frills, strap, under, lod: +lod, yc, cleared: clearRuffles(frills, yc) });
    } }
  // Lapels kept off the top of the shoulders before they are refined, so the cut's line is faired.
  if (body) {
    const J0 = bindJoints(body);
    for (const pr of PRESSED) for (const piece of skinned.filter((m) => pr.piece.test(m.name))) {
      if (tailor.some((t) => t.lapels === piece)) continue;
      yield;
      const cut = offShoulders(piece, J0);
      if (cut) (report.cut ??= []).push({ mesh: piece.name, triangles: cut });
    }
  }
  root.traverse((o) => { if (o.isSkinnedMesh && o.geometry?.index && o.geometry.attributes.skinWeight && REFINE.test(o.name) && !WORK_VEST.test(o.name) && REFINE_LODS.test(o.name) && !Object.keys(o.geometry.morphAttributes ?? {}).length && !o.geometry.userData?.chicagoRebuilt) list.push(o); });
  for (const mesh of list) { yield; const r = subdivide(mesh); report.refined.push({ mesh: mesh.name, ...r }); }
  // Shoulders evened in every coat, every level (before anything takes the coat's rows).
  if (body) { const J = bindJoints(body); for (const coat of skinned.filter((m) => SHOULDERED.test(m.name))) { yield; const n = evenShoulders(coat, J); if (n) (report.shouldered ??= []).push({ mesh: coat.name, points: n }); } }
  // T-4732: a frock coat's chest panel on the collarbone, before its new lapels take its rows.
  if (body && opts?.chestHeld !== false && skinned.some((m) => CHEST_HELD.coat.test(m.name))) {
    const J = bindJoints(body);
    for (const m of skinned.filter((m) => m !== body && (CHEST_HELD.coat.test(m.name) || CHEST_HELD.under.test(m.name)))) { yield; const n = holdChest(m, J); if (n) (report.chestHeld ??= []).push({ mesh: m.name, points: n }); }
  }
  // A four-in-hand knot at the throat, every level (before the lapels are faced in its silk).
  for (const silk of skinned.filter((m) => KNOT.piece.test(m.name))) {
    yield;
    const lod = (/_lod(\d+)$/.exec(silk.name) ?? [0, 0])[1], collar = skinned.find((m) => KNOT.under.test(m.name) && (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod) ?? null;
    const r = tieKnot(silk, +lod, collar); if (r) (report.knotted ??= []).push({ mesh: silk.name, ...r, held: collar ? collar.name : null });
  }
  // The frock coat's new lapels.
  const tops = new Map();
  for (const t of tailor) { yield; const r = Number.isFinite(t.brk) ? cutLapels(t.coat, t.silk, t.brk, t.lod, t.lapels) : null; if (r) { tops.set(t.lapels, r.tops); (report.lapels ??= []).push({ mesh: t.silk.name, rows: r.rows, points: r.points }); } }
  // A frock coat's collar round the back.
  for (const lapels of skinned.filter((m) => BACK_COLLAR.lapels.test(m.name))) {
    const lod = +((/_lod(\d+)$/.exec(lapels.name) ?? [0, 0])[1]), sfx = (m) => (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod;
    const coat = skinned.find((m) => BACK_COLLAR.body.test(m.name) && sfx(m)), shirt = skinned.find((m) => BACK_COLLAR.shirt.test(m.name) && sfx(m));
    if (!coat || !shirt) continue;
    yield;
    const r = buildBackCollar(lapels, coat, shirt, lod, tops.get(lapels)); if (r) (report.collared ??= []).push({ mesh: lapels.name, ...r });
  }
  // T-4732: and the lapels, the collar leaves and their silk facings (in the tie's mesh) over it, once
  // cut: the leaves kept from the export still carried the upper arm, and slid over the held coat.
  if (body && opts?.chestHeld !== false && skinned.some((m) => CHEST_HELD.coat.test(m.name))) {
    const J = bindJoints(body);
    for (const m of skinned.filter((m) => LAPEL.piece.test(m.name) || LAPEL.silk.test(m.name))) {
      const lod = (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1], coat = skinned.find((c) => CHEST_HELD.coat.test(c.name) && (/_lod(\d+)$/.exec(c.name) ?? [0, 0])[1] == lod);
      if (!coat) continue;
      yield; const n = holdChest(m, J, surfaceOf(coat)); if (n) (report.chestHeld ??= []).push({ mesh: m.name, points: n });
    }
  }
  for (const coat of skinned.filter((m) => SHOULDERED.test(m.name))) { yield; const k = fairNeck(coat); if (k) (report.necklines ??= []).push({ mesh: coat.name, points: k }); }
  // A waistcoat's open edges (neck, front, armholes) faired along their line, every level.
  for (const wc of skinned.filter((m) => WAISTCOAT_EDGES.test(m.name) && !WORK_VEST.test(m.name))) { yield; const k = fairEdges(wc, WAISTCOAT_EDGE_ITERS); if (k) (report.waistcoatEdges ??= []).push({ mesh: wc.name, points: k }); }
  // A four-in-hand goes down under the waistcoat (round 11), every level.
  for (const tie of skinned.filter((m) => TIE_UNDER.tie.test(m.name))) {
    const lod = (/_lod(\d+)$/.exec(tie.name) ?? [0, 0])[1], wc = skinned.find((m) => TIE_UNDER.waistcoat.test(m.name) && (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod);
    if (!wc) continue;
    yield;
    const r = tieUnderWaistcoat(tie, wc); if (r) (report.tieUnder ??= []).push({ mesh: tie.name, under: wc.name, ...r });
  }
  // The cook's bib goes in under her apron's waistband (round 11), every level.
  for (const bib of skinned.filter((m) => BIB_UNDER.bib.test(m.name))) {
    const lod = (/_lod(\d+)$/.exec(bib.name) ?? [0, 0])[1], band = skinned.find((m) => BIB_UNDER.band.test(m.name) && (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod);
    if (!band) continue;
    yield;
    const r = bibUnderBand(bib, band); if (r) (report.bibUnder ??= []).push({ mesh: bib.name, under: band.name, ...r });
  }
  // The 1812 private's breast tape under his crossbelts (round 11), every level.
  for (const belts of skinned.filter((m) => TAPE_UNDER.belts.test(m.name))) { yield; const r = tapeUnderBelts(belts); if (r) (report.tapeUnder ??= []).push({ mesh: belts.name, ...r }); }
  for (const vest of skinned) {
    const match = WORK_VEST.exec(vest.name);
    if (!match) continue;
    yield;
    const shirt = skinned.find(m => m.name === match[1] + '_shirt_full_sleeves_lod' + match[3] ||
      m.name === match[1] + '_shirt_0_lod' + match[3]);
    easeVestHem(vest, match[2] !== '0');
    yield;
    const lod = Number(match[3]), cut = yield* cutWaistcoatSteps(vest, shirt, skinned.find((m) => m.name === match[1] + '_braces_lod' + match[3]));
    if (cut) (report.waistcoatCut ??= []).push({ mesh: vest.name, ...cut });
    // Cloth-covered buttons on the two closed fronts, from the waist to
    // just below the V. Count and spacing are reconstructed.
    if (cut && match[2] === '0' && lod < 2) {
      yield;
      const from = vest.geometry.attributes.position.count;
      const r = buildFrontButtons(vest, null, vest, lod, cut.throat - 0.018, { ...FRONT_BUTTONS, count: 5, radius: 0.009, dome: 0.006 });
      if (r) { vest.geometry.userData.sewn = { from, each: r.points / r.buttons }; (report.buttoned ??= []).push({ mesh: vest.name, ...r }); }
    }
  }
  // A livery coat's collar hooks faired out and its V filled with a shirt front, every level.
  if (body) for (const coat of skinned.filter((m) => LIVERY.coat.test(m.name))) {
    const lod = +((/_lod(\d+)$/.exec(coat.name) ?? [0, 0])[1]), stock = skinned.find((m) => LIVERY.stock.test(m.name) && (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod);
    yield;
    const k = deburrNeck(coat); if (k) (report.deburred ??= []).push({ mesh: coat.name, points: k });
    if (!stock) continue;
    yield;
    const r = fillShirtFront(coat, stock, body, lod); if (r) (report.shirtFront ??= []).push({ mesh: stock.name, ...r });
  }
  // A frock coat's waistcoat closed at the far levels.
  if (body) for (const coat of skinned.filter((m) => FAR_WAISTCOAT.coat.test(m.name))) {
    const lod = +((/_lod(\d+)$/.exec(coat.name) ?? [0, 0])[1]); if (lod < FAR_WAISTCOAT.from) continue;
    const sfx = (m) => (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod;
    const wc = skinned.find((m) => FAR_WAISTCOAT.waistcoat.test(m.name) && sfx(m)), collar = skinned.find((m) => FAR_WAISTCOAT.collar.test(m.name) && sfx(m));
    const brk = tailor.find((t) => t.coat === coat)?.brk;
    if (!wc || !collar || !Number.isFinite(brk)) continue;
    yield;
    const r = fillFront(coat, wc, body, lod, brk - FAR_WAISTCOAT.below, frontBottom(collar) + LIVERY.above, FAR_WAISTCOAT.reach, FAR_WAISTCOAT.under); if (r) (report.waistcoatClosed ??= []).push({ mesh: wc.name, ...r });
  }
  // A frock coat's front buttons, and seams in every coat at the near level.
  for (const coat of skinned.filter((m) => FRONT_BUTTONS.coat.test(m.name))) {
    const lod = +((/_lod(\d+)$/.exec(coat.name) ?? [0, 0])[1]); if (lod > 1) continue;
    const sfx = (m) => (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod;
    const lapels = skinned.find((m) => FRONT_BUTTONS.lapels.test(m.name) && sfx(m)), silk = skinned.find((m) => FRONT_BUTTONS.silk.test(m.name) && sfx(m));
    if (!lapels || !silk) continue;
    yield;
    const r = buildFrontButtons(coat, lapels, silk, lod, tailor.find((t) => t.lapels === lapels)?.brk ?? null); if (r) (report.buttoned ??= []).push({ mesh: silk.name, ...r });
  }
  if (body) for (const coat of skinned.filter((m) => SEAMED.test(m.name) && !Object.keys(m.geometry.morphAttributes ?? {}).length)) {
    yield;
    const r = buildSeams(coat, body); if (r) (report.seamed ??= []).push({ mesh: coat.name, ...r });
  }
  // An apron strap narrowed over the top of the shoulder (T-4728), before a frill is gathered along it.
  if (body) { const yc = bindJoints(body).clavicle_l?.[1] - 0.23 || 1.2;
    for (const strap of skinned.filter((m) => RUFFLE.strap.test(m.name))) {
      const lod = (/_lod(\d+)$/.exec(strap.name) ?? [0, 0])[1], under = skinned.find((m) => RUFFLE.on.test(m.name) && (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod);
      if (!under || !STRAP_NARROW.levels.includes(+lod)) continue;
      yield;
      const k = narrowStrap(strap, under, yc, STRAP_NARROW.clearAt.includes(+lod) ? skinned.filter((m) => STRAP_NARROW.over.test(m.name) && (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod) : []); if (k) (report.strapNarrowed ??= []).push({ mesh: strap.name, sides: k });
    } }
  for (const r of ruffles) { yield; const k = buildRuffles(r.frills, r.strap, r.under, r.lod, r.yc, r.cleared); if (k) (report.ruffled ??= []).push({ mesh: r.frills.name, ...k }); }
  // Pressed pieces bound to the coat under them, every level.
  for (const pr of PRESSED) for (const piece of skinned.filter((m) => pr.piece.test(m.name) && !tailor.some((t) => t.lapels === m))) {
    const lod = (/_lod(\d+)$/.exec(piece.name) ?? [0, 0])[1], sfx = (m) => (/_lod(\d+)$/.exec(m.name) ?? [0, 0])[1] == lod;
    const on = skinned.find((m) => pr.on.test(m.name) && sfx(m)); if (!on) continue;
    yield;
    if (/_lady_jacket_revers_lod[01]$/.test(piece.name)) {
      fitJacketFront(on, piece);
      yield;
    }
    (report.pressed ??= []).push({ mesh: piece.name, points: weightsFrom(piece, on) });
  }
  for (const piece of skinned) {
    const match = /^(lady_1812|woman_(?:working|country)_1812|child_boy_1812)_(neck_kerchief|shirt_collar)(_lod[0-3])$/.exec(piece.name);
    if (!match) continue;
    const boy = match[2] === 'shirt_collar';
    const on = boy ? 'skeleton_jacket' : match[1] === 'lady_1812' ? 'gown_bodice' : 'short_gown_body';
    const under = skinned.find(m => m.name === match[1] + '_' + on + match[3]);
    if (!under) continue;
    yield;
    const cut = cutShoulderCloth(piece, under, boy);
    if (cut) (report.shoulderCloth ??= []).push(cut);
  }
  root.userData.chicagoTrim = report;
  return report;
}
export function refineTrims(root) { const s = refineTrimsSteps(root); for (;;) { const n = s.next(); if (n.done) return n.value; } }
void bindPositions;
