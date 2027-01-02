// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-layover.js — what is worn over lies over (T-3553, round 7).
 *
 * The last word on the order of the layers, for every body at every level. Each piece of
 * clothing is drawn on its own, and wherever a piece worn under another comes out in front of
 * it (a waistcoat's edge through a coat, a shirt collar through a coat collar, a coat through
 * the crossbelts over it, the body's shoulder through a sleeve) the two surfaces cross and the
 * eye sees a torn edge: the one in front changes from point to point along a ragged line.
 * Here the piece worn over is moved out, at each of its points where the piece under it is in
 * front, to lie GAP_M over it, and the move is eased into the cloth round it over EASE_M so
 * the cloth rises over what is under it instead of being dented. Moves larger than REACH_M are
 * left alone (the two were not meant to meet: a lapel turned back over a coat's front).
 *
 * Which piece is over which: the drape's layer ranks (skin, shirts, lower garments, waistcoats,
 * coats; human-drape.js layerRank), with the riders (belts, crossbelts, straps, sashes) over all
 * of them, braces over the shirt and trousers but under a waistcoat or coat, other accessories
 * (a cartridge box, a bag, a chain) over the coats, neckwear over the shirt and waistcoat but
 * under a coat, and a shirt's tails over the trousers they hang outside. Pieces of one rank
 * are left to each other. A rider takes the skin weights of the cloth it lies on (blended over
 * the triangle under it), so it goes where that cloth goes as the figure moves.
 *
 * Runs after settleOnBody and before bindLayers and cullHidden, once per loaded body at every
 * level. Positions (and a rider's weights) only; no point, face or draw call is added.
 * Returns { laid: [{ mesh, over, points, max }], evened: [{ mesh, points }] } on
 * root.userData.chicagoLayover.
 */
import { kit, layerRank, OUTSIDE, LAMBDA, MU } from './human-drape.js';
import { shapedAsWorn } from './human-pattern.js';

const { weldMeshes, triangleGrid, graphNormals, writeBack, pointGrid } = kit;

/** Pieces worn over the cloth they lie on, whatever its rank. */
export const RIDER = /(cross_?belts?|_belt|belts?_|sash|_straps?(_|$)|sling|bandolier)/;
/** Braces are worn over the shirt and the trousers they hold up, under a waistcoat or a coat. */
export const BRACES = /(braces|suspenders)/;
/** Worn on the skin, under a sleeve or a cuff: gloves, mittens; hats and shoes keep their rank. */
export const ON_SKIN = /(glove|mitten|mitt|_hat|cap|bonnet|shoe|boot|stocking|sock)/;
/** Neckwear: a tie, a cravat, a stock lies over the shirt front and the waistcoat, under a coat. */
export const NECK = /(_tie(_|$)|four_in_hand|cravat|neckcloth|kerchief|stock(?!ing)|jabot|_bow(_|$))/;
/** The room left between a piece and what it is worn over; how far the cloth round a lifted
 * point eases up with it; the largest lift made; the passes (a lift can meet a third piece). */
export const GAP_M = 0.0015, EASE_M = 0.02, REACH_M = 0.012, PASSES = 2;
/** Braces stand clear of the shirt by more: a strap across the chest rides where the shirt bends
 * most as the arms move, and at GAP_M the shirt came through it in nicks (T-3553, the owner
 * 2026-11-29: "his suspenders ... are not contingous they are split"). */
export const BRACES_GAP_M = 0.004;
const LOOK = /^(garment_(upper|lower|outer)|accessory|footwear)__/;
const opaque = (m) => !m.material?.transparent && !(m.material?.alphaTest > 0) && m.material?.opacity !== 0;

/** The order a piece is drawn in: higher lies over lower. */
export function overRank(mesh) {
  const name = (mesh.name ?? '').replace(/_lod\d+$/, '');
  if (mesh.material?.name === 'skin') return 0;
  if (!LOOK.test(mesh.material?.name ?? '')) return -1;
  if (BRACES.test(name)) return 2.6;
  if (RIDER.test(name) && !/(frill|ruffle)/.test(name)) return 5;   // a strap's frill is laid by its own pass (human-trim.js)
  if (NECK.test(name)) return 3.5;   // over the shirt and the waistcoat's front, under a coat
  if (/^accessory__/.test(mesh.material?.name ?? '') && !ON_SKIN.test(name)) return 4.5;   // boxes, bags, chains: worn outside
  const r = layerRank(mesh);
  if (r === 1 && OUTSIDE.test(mesh.name)) return 2.5;   // shirt tails over the trousers
  return r;
}

/** Outline evening: every garment piece's open edges (a hem, a collar's edge, a belt's sides)
 * are relaxed along their line in the cloth's plane, OUTLINE_ITERS Taubin pairs, so an edge the
 * exporter left sawing from point to point runs straight; points shared with another piece (a
 * collar sewn to a coat) stay where they are. */
export const OUTLINE_ITERS = 6, SHARED_M = 0.0008;

function evenOutline(W, fixed) {
  const { P, G, edgeNb } = W;
  let moved = 0;
  for (let it = 0; it < OUTLINE_ITERS * 2; it++) {
    const N = graphNormals(P, W.tris, G), w = it % 2 ? MU : LAMBDA, Q = Float64Array.from(P);
    for (let g = 0; g < G; g++) {
      const l = edgeNb[g]; if (l.length !== 2 || fixed[g]) continue;
      let cx = (P[l[0] * 3] + P[l[1] * 3]) / 2 - P[g * 3], cy = (P[l[0] * 3 + 1] + P[l[1] * 3 + 1]) / 2 - P[g * 3 + 1], cz = (P[l[0] * 3 + 2] + P[l[1] * 3 + 2]) / 2 - P[g * 3 + 2];
      const o = cx * N[g * 3] + cy * N[g * 3 + 1] + cz * N[g * 3 + 2]; cx -= o * N[g * 3]; cy -= o * N[g * 3 + 1]; cz -= o * N[g * 3 + 2];
      Q[g * 3] += w * cx; Q[g * 3 + 1] += w * cy; Q[g * 3 + 2] += w * cz;
      if (it === 0) moved++;
    }
    P.set(Q);
  }
  return moved;
}

/** Ease a move into the cloth round it: each point moves as far as the farthest-moved point near
 * it less a slope (that point's move over EASE_M per metre along the cloth), so a move fades
 * out over EASE_M. */
function easeOut(W, move) {
  const ease = Float64Array.from(move), rate = new Float64Array(W.G);
  for (let g = 0; g < W.G; g++) rate[g] = move[g] / EASE_M;
  for (let it = 0; it < 24; it++) {
    let changed = false;
    for (let g = 0; g < W.G; g++) {
      for (const h of W.nb[g]) {
        if (!(ease[h] > 0)) continue;
        const e = Math.hypot(W.P[g * 3] - W.P[h * 3], W.P[g * 3 + 1] - W.P[h * 3 + 1], W.P[g * 3 + 2] - W.P[h * 3 + 2]);
        const v = ease[h] - rate[h] * e;
        if (v > ease[g] + 1e-7) { ease[g] = v; rate[g] = rate[h]; changed = true; }
      }
    }
    if (!changed) break;
  }
  return ease;
}

/** T-4367: turn the upper edge over its stand. On a rebuilt white band the
 * underdress rose above the edge, and the open red neckerchief left the shirt
 * exposed at the shoulders when the arms came down. Keep the cut of the lower
 * edge and roll the top toward the cloth below it. Work on welded rows so UV
 * breaks in the stand cannot open as the head turns. */
function seatNeckband(mesh, under, scarf) {
  const W = weldMeshes([mesh]), { P, G } = W;
  const loops = kit.loopsOf(W);
  if (loops.length !== 2 || loops.some((l) => l.length < 8)) return;
  const mean = (loop, d) => loop.reduce((s, g) => s + P[g * 3 + d], 0) / loop.length;
  const [top, foot] = loops.sort((a, b) => mean(b, 1) - mean(a, 1));
  const cx = mean(top, 0), cz = mean(top, 2), cy = mean(top, 1);
  const position = kit.bindPositions(under), stand = [];
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i] - cx, y = position[i + 1], z = position[i + 2] - cz;
    const r = Math.hypot(x, z);
    if (r > 0.03 && r < 0.12 && Math.abs(y - cy) < 0.024) stand.push({ x: x / r, y, z: z / r, r, weight: Math.exp((y - cy) / 0.004) });
  }
  const dt = kit.distanceFrom(W, top), df = kit.distanceFrom(W, foot);
  for (let g = 0; g < G; g++) {
    const i = g * 3, x = P[i] - cx, z = P[i + 2] - cz, r = Math.hypot(x, z);
    if (!(r > 0 && Number.isFinite(dt[g] + df[g]))) continue;
    const nx = x / r, nz = z / r;
    // Blend nearby heights and radii so two adjacent points cannot jump
    // between different facets of the stand.
    let sy = 0, sr = 0, sum = 0;
    for (const p of stand) {
      const d = nx * p.x + nz * p.z - 0.96;
      if (d <= 0) continue;
      const weight = d * d * p.weight;
      sy += weight * p.y; sr += weight * p.r; sum += weight;
    }
    if (!sum) continue;
    const t = df[g] / (dt[g] + df[g]);
    const sides = nx * nx;
    const inwards = Math.max(0, Math.min(scarf ? 0.007 : 0.017, r - sr / sum - GAP_M));
    const lift = Math.max(0, Math.min(scarf ? 0.005 : 0.014, sy / sum + 0.005 - P[i + 1]));
    const dr = (scarf ? 0.011 * sides * (1 - t) : 0) - inwards * t * t;
    P[i] += nx * dr;
    P[i + 1] += lift * t * t + (scarf ? 0.005 * sides * (1 - t) : 0);
    P[i + 2] += nz * dr;
  }
  writeBack(W, graphNormals(P, W.tris, G));
}

/** T-4542: a neckerchief lies over the working waistcoat cut under it (human-trim.js cutWaistcoat),
 * every level. It is raised where either one's points come nearer the other than SCARF_GAP_M, all
 * one way, out from the neck, and evenly along its edge: the cloth below tore that edge before. */
export const SCARF_GAP_M = 0.0025;
function overWaistcoat(scarf, vest) {
  const W = weldMeshes([scarf]), U = weldMeshes([vest]), { P, G, nb } = W, un = graphNormals(U.P, U.tris, U.G), cast = triangleGrid(U.P, U.tris, 0.03), from = 0.014;
  // (a long flat face sags between its points: the coarse levels lie further off)
  let long = 0, sides = 0;
  for (let g = 0; g < G; g++) for (const h of nb[g]) { long += Math.hypot(P[g * 3] - P[h * 3], P[g * 3 + 1] - P[h * 3 + 1], P[g * 3 + 2] - P[h * 3 + 2]); sides++; }
  const room = from + SCARF_GAP_M + Math.min(0.006, Math.max(0, 0.2 * (long / (sides || 1) - 0.022)));
  // (one way out for all the passes, evened, so the edge neither curls under nor crosses itself)
  let N = graphNormals(P, W.tris, G), moved = 0, most = 0, foot = Infinity;
  for (let it = 0; it < 4; it++) { const Q = Float64Array.from(N); for (let g = 0; g < G; g++) { for (const h of nb[g]) for (let k = 0; k < 3; k++) Q[g * 3 + k] += N[h * 3 + k]; const l = Math.hypot(Q[g * 3], Q[g * 3 + 1], Q[g * 3 + 2]) || 1; for (let k = 0; k < 3; k++) Q[g * 3 + k] /= l; } N = Q; }
  for (let i = 1; i < P.length; i += 3) foot = Math.min(foot, P[i]);
  for (let pass = 0; pass < 3; pass++) {
    const need = new Float64Array(G), own = triangleGrid(P, W.tris, 0.03), near = pointGrid(P, 0.02);
    for (let g = 0; g < G; g++) {
      const [x, y, z] = [N[g * 3], N[g * 3 + 1], N[g * 3 + 2]], d = cast(P[g * 3] + x * from, P[g * 3 + 1] + y * from, P[g * 3 + 2] + z * from, -x, -y, -z, room);
      if (Number.isFinite(d)) need[g] = Math.max(0, room - d);
    }
    for (let i = 0; i < U.P.length; i += 3) {
      if (U.P[i + 1] < foot - 0.01) continue;
      const [x, y, z] = [un[i], un[i + 1], un[i + 2]], a = U.P[i] - x * from, b = U.P[i + 1] - y * from, c = U.P[i + 2] - z * from, d = own(a, b, c, x, y, z, room);
      if (!Number.isFinite(d)) continue;
      const g = near(a + x * d, b + y * d, c + z * d, 2); if (g >= 0) need[g] = Math.max(need[g], room - d);
    }
    let lift = need, any = 0;
    for (let it = 0; it < 8; it++) { const q = lift; lift = Float64Array.from(need, (m, g) => { let a = 0; for (const h of nb[g]) a += q[h]; return Math.max(m, 0.94 * a / (nb[g].length || 1)); }); }
    for (let it = 0; it < 2; it++) { const q = lift; lift = Float64Array.from(q, (m, g) => { let a = m; for (const h of nb[g]) a += q[h]; return a / (nb[g].length + 1); }); }
    for (let g = 0; g < G; g++) if (lift[g] > 1e-5) { any++; most = Math.max(most, lift[g]); for (let k = 0; k < 3; k++) P[g * 3 + k] += N[g * 3 + k] * lift[g]; }
    if (!any) break;
    moved = Math.max(moved, any);
  }
  if (moved) writeBack(W, graphNormals(P, W.tris, G));
  return { points: moved, max: most };
}

export function* layOverSteps(root) {
  const skinned = []; root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isSkinnedMesh && !shapedAsWorn(o) && o.geometry?.attributes?.position && o.geometry.index && o.visible !== false && overRank(o) >= 0 && opaque(o)) skinned.push(o); });
  const report = { laid: [], evened: [] };
  root.userData.chicagoLayover = report;
  if (skinned.length < 2) return report;
  // Braces laid flat on the cloth under them first, their sides run straight.
  for (const mesh of skinned.filter((m) => BRACES.test(m.name ?? ''))) {
    yield;
    const under = skinned.filter((u) => u !== mesh && overRank(u) < overRank(mesh));
    // (T-4542: higher at the farthest level under a working waistcoat, whose shirt's long faces bit into the strap beside its edge)
    const lod = +(/_lod(\d)$/.exec(mesh.name)?.[1] ?? 0), r = under.length ? layBraces(mesh, under, BRACES_GAP_M + (skinned.some((m) => m.geometry.userData.vestCut) ? [0, 0, 0, 0.003][lod] : 0)) : 0;
    if (r) (report.braces ??= []).push({ mesh: mesh.name, points: r });
  }
  // Outlines.
  const garments = skinned.filter((m) => overRank(m) > 0 && !BRACES.test(m.name ?? ''));
  const grids = new Map(skinned.map((o) => { const P = kit.bindPositions(o); return [o, { P, near: pointGrid(P, 0.01) }]; }));
  for (const mesh of garments) {
    yield;
    const W = weldMeshes([mesh]);
    const fixed = new Uint8Array(W.G);
    for (let g = 0; g < W.G; g++) {
      if (W.edgeNb[g].length !== 2) continue;
      const x = W.P[g * 3], y = W.P[g * 3 + 1], z = W.P[g * 3 + 2];
      for (const [o, { P, near }] of grids) {
        if (o === mesh) continue;
        const h = near(x, y, z, 1);
        if (h >= 0 && Math.hypot(P[h * 3] - x, P[h * 3 + 1] - y, P[h * 3 + 2] - z) < SHARED_M) { fixed[g] = 1; break; }
      }
    }
    const moved = evenOutline(W, fixed);
    if (!moved) continue;
    writeBack(W, null);
    report.evened.push({ mesh: mesh.name, points: moved });
  }
  // The outline samplers are not used by the rider passes below.
  grids.clear();
  // Riders and braces only: lifting a garment's own edge over the cloth under it (a waistcoat's
  // over a shirt) saws the edge where it crosses, so garments are left to bindLayers and cullHidden.
  const strap = (m) => overRank(m) >= 4.5 || BRACES.test(m.name ?? '');
  // A gathered strap already follows the bodice. Riding the collar or
  // its own frill pulls the seam apart and turns out the folded edge.
  const sewn = (m) => /_apron_straps_lod/.test(m.name) &&
    skinned.some((u) => u.name === m.name.replace('_straps_lod', '_strap_frills_lod') && u.geometry.userData.chicagoRebuilt?.frills);
  const order = skinned.filter((m) => strap(m) && !sewn(m)).sort((a, b) => overRank(a) - overRank(b));
  for (let pass = 0; pass < PASSES; pass++) {
    for (const mesh of order) {
      yield;
      const rank = overRank(mesh), gap = BRACES.test(mesh.name) ? BRACES_GAP_M : GAP_M;
      const under = skinned.filter((u) => u !== mesh && overRank(u) < rank);
      if (!under.length) continue;
      const W = weldMeshes([mesh]), N = graphNormals(W.P, W.tris, W.G);
      const casts = under.map((u) => { const U = weldMeshes([u]); return { u, U, cast: triangleGrid(U.P, U.tris, 0.03), N: graphNormals(U.P, U.tris, U.G), near: pointGrid(U.P, 0.02) }; });
      yield;
      // How far each point must rise: the farthest any piece under it comes out in front.
      const lift = new Float64Array(W.G), on = new Array(W.G).fill(null);
      let any = 0;
      for (let g = 0; g < W.G; g++) {
        if ((g & 1023) === 1023) yield;
        const nx = N[g * 3], ny = N[g * 3 + 1], nz = N[g * 3 + 2];
        // start just behind the point, look out along its normal
        const x = W.P[g * 3] - nx * gap, y = W.P[g * 3 + 1] - ny * gap, z = W.P[g * 3 + 2] - nz * gap;
        for (const c of casts) {
          const d = c.cast(x, y, z, nx, ny, nz, REACH_M + gap);
          if (!Number.isFinite(d)) continue;
          // Only from behind: the point is inside the piece under it (the ray leaves that piece
          // through its outer face). A ray that meets a face from the front is a lining facing
          // the body, or a piece under it seen from outside: as it should be.
          const hx = x + nx * d, hy = y + ny * d, hz = z + nz * d, h = c.near(hx, hy, hz);
          if (h < 0 || c.N[h * 3] * nx + c.N[h * 3 + 1] * ny + c.N[h * 3 + 2] * nz <= 0.2) continue;
          // the piece under is in front of this point by d - GAP_M: rising d leaves it GAP_M over it
          if (d > lift[g]) { lift[g] = d; on[g] = c; }
        }
        if (lift[g] > 0) any++;
      }
      // A rider goes where the cloth it lies on goes, lifted or not.
      if (!any) { if (rank === 5 || BRACES.test(mesh.name)) rideOn(mesh, W, N, casts); continue; }
      const ease = easeOut(W, lift);
      let points = 0, max = 0;
      for (let g = 0; g < W.G; g++) {
        const d = ease[g];
        if (!(d > 0)) continue;
        W.P[g * 3] += N[g * 3] * d; W.P[g * 3 + 1] += N[g * 3 + 1] * d; W.P[g * 3 + 2] += N[g * 3 + 2] * d;
        points++; if (d > max) max = d;
      }
      writeBack(W, null);
      // A rider goes where the cloth it lies on goes.
      if (rank === 5 || BRACES.test(mesh.name)) rideOn(mesh, W, N, casts);
      const over = [...new Set(on.filter(Boolean).map((c) => c.u.name))];
      const prior = report.laid.find((r) => r.mesh === mesh.name);
      if (prior) { prior.points += points; prior.max = Math.max(prior.max, max); for (const o of over) if (!prior.over.includes(o)) prior.over.push(o); }
      else report.laid.push({ mesh: mesh.name, over, points, max });
    }
  }
  // The cloth under each strap pressed under it, the strap now where it stays.
  for (const mesh of skinned.filter((m) => BRACES.test(m.name ?? ''))) {
    yield;
    const under = skinned.filter((u) => u !== mesh && overRank(u) < overRank(mesh));
    const n = under.length ? pressUnder(mesh, under) : 0;
    const b = report.braces?.find((r) => r.mesh === mesh.name); if (b) b.pressed = n;
  }
  for (const mesh of skinned) {
    const scarf = /_neckerchief_red_lod[01]$/.test(mesh.name);
    if (!scarf && !/_white_collar_lod[01]$/.test(mesh.name)) continue;
    const name = mesh.name.replace(scarf ? /_neckerchief_red_lod/ : /_white_collar_lod/, scarf ? '_shirt_full_sleeves_lod' : '_maid_bodice_lod');
    const under = skinned.find((m) => m.name === name);
    if (under) { yield; seatNeckband(mesh, under, scarf); }
  }
  for (const vest of skinned.filter((m) => m.geometry.userData.vestCut)) for (const scarf of skinned.filter((m) => /_neckerchief_[a-z]+_lod\d+$/.test(m.name))) {
    yield;
    const { points, max } = overWaistcoat(scarf, vest); if (points) report.laid.push({ mesh: scarf.name, over: [vest.name], points, max });
  }
  for (const strap of skinned) {
    if (strap.userData.hem && /_(maid|cook)_apron_skirt_lod\d+$/.test(strap.name)) easeApron(strap);
    if (!/_apron_straps_lod\d+$/.test(strap.name)) continue;
    const skirt = skinned.find((m) => /_(maid|gathered_ankle)_skirt_lod\d+$/.test(m.name));
    if (skirt) tuckApronEnds(strap, skirt);
  }
  return report;
}

// The shortened skirt and apron bend across differently spaced triangles at
// the hip. Allow another 8 mm of ease across the front panel where the dark
// undercloth would otherwise come through, tapering to zero at the belt.
function easeApron(apron) {
  const W = weldMeshes([apron]), P = W.P;
  let top = -Infinity;
  for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
  for (let i = 0; i < P.length; i += 3) {
    const drop = Math.min(1, (top - P[i + 1]) / 0.18);
    const front = Math.max(0, Math.min(1, P[i + 2] / 0.15));
    P[i + 2] += 0.008 * drop * front;
  }
  writeBack(W, null);
}

// Simplification shortens the back of these two aprons to a point above the
// skirt. Let the last few centimetres run under the skirt top, where it flares
// out over the bodice. Keep the bib, shoulder gathering and front edge fixed.
function tuckApronEnds(strap, skirt) {
  const back = kit.bindPositions(skirt);
  let waist = -Infinity;
  for (const i of skirt.geometry.index.array) if (back[3 * i + 2] < 0) waist = Math.max(waist, back[3 * i + 1]);
  const W = weldMeshes([strap]), P = W.P;
  let end = Infinity;
  for (let i = 0; i < P.length; i += 3) if (P[i + 2] < 0) end = Math.min(end, P[i + 1]);
  if (!(end > waist && end < waist + 0.05)) return;
  // On the light mesh a longer extension cuts across the flared waistband
  // when the torso turns. Keep a shallow overlap there.
  const tuck = /_lod[01]$/.test(strap.name) ? 0.025 : 0.008;
  for (let i = 0; i < P.length; i += 3) {
    if (P[i + 2] >= 0 || P[i + 1] > end + 0.09) continue;
    const t = (end + 0.09 - P[i + 1]) / 0.09;
    P[i + 1] -= (end - waist + tuck) * t * t * (3 - 2 * t);
  }
  writeBack(W, null);
}

/** Braces as a strap lies: the exporter left them crumpled (folds standing off the shirt, sides
 * wavering by a centimetre: "and they are highly ragged", the owner 2026-11-29). Their sides are
 * run straight along their line (each side point to the middle of its two neighbours, the strap's
 * ends and corners held), BRACES_STRAIGHTEN times, and every point is then laid on the outermost
 * cloth under it, BRACES_GAP_M over it, looking in along that cloth's own normal. Twice, so a
 * point straightened off the curve of the chest is laid back on it. Returns the points moved. */
export const BRACES_STRAIGHTEN = 40, BRACES_REACH_M = 0.03;
function layBraces(mesh, under, gap = BRACES_GAP_M) {
  const W = weldMeshes([mesh]), { P, G, nb, edgeNb } = W;
  const casts = under.map((u) => { const U = weldMeshes([u]); return { cast: triangleGrid(U.P, U.tris, 0.03), N: graphNormals(U.P, U.tris, U.G), near: pointGrid(U.P, 0.02) }; });
  // Held: a side point where the outline turns sharply (an end, a corner), or where sides meet.
  const held = new Uint8Array(G);
  for (let g = 0; g < G; g++) {
    const l = edgeNb[g];
    if (l.length === 0) continue;
    if (l.length !== 2) { held[g] = 1; continue; }
    const ax = P[l[0] * 3] - P[g * 3], ay = P[l[0] * 3 + 1] - P[g * 3 + 1], az = P[l[0] * 3 + 2] - P[g * 3 + 2];
    const bx = P[l[1] * 3] - P[g * 3], by = P[l[1] * 3 + 1] - P[g * 3 + 1], bz = P[l[1] * 3 + 2] - P[g * 3 + 2];
    const c = (ax * bx + ay * by + az * bz) / ((Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)) || 1);
    if (c > -0.5) held[g] = 1;   // turning by more than 60 degrees
  }
  const start = Float64Array.from(P);
  const lay = () => {
    for (let g = 0; g < G; g++) {
      const x = P[g * 3], y = P[g * 3 + 1], z = P[g * 3 + 2];
      let best = Infinity, bn = null;
      for (const c of casts) {
        const h = c.near(x, y, z); if (h < 0) continue;
        const nx = c.N[h * 3], ny = c.N[h * 3 + 1], nz = c.N[h * 3 + 2];
        const d = c.cast(x + nx * BRACES_REACH_M, y + ny * BRACES_REACH_M, z + nz * BRACES_REACH_M, -nx, -ny, -nz, BRACES_REACH_M * 2);
        if (d < best) { best = d; bn = [nx, ny, nz]; }
      }
      if (!bn) continue;
      const k = BRACES_REACH_M - best + gap;
      P[g * 3] += bn[0] * k; P[g * 3 + 1] += bn[1] * k; P[g * 3 + 2] += bn[2] * k;
    }
  };
  for (let round = 0; round < 2; round++) {
    for (let it = 0; it < BRACES_STRAIGHTEN; it++) {
      const Q = Float64Array.from(P);
      for (let g = 0; g < G; g++) {
        if (held[g]) continue;
        const l = edgeNb[g].length === 2 ? edgeNb[g] : nb[g]; if (!l.length) continue;
        for (let d = 0; d < 3; d++) { let m = 0; for (const h of l) m += P[h * 3 + d]; Q[g * 3 + d] = 0.5 * P[g * 3 + d] + 0.5 * m / l.length; }
      }
      P.set(Q);
    }
    lay();
  }
  let moved = 0;
  for (let g = 0; g < G; g++) if (Math.hypot(P[g * 3] - start[g * 3], P[g * 3 + 1] - start[g * 3 + 1], P[g * 3 + 2] - start[g * 3 + 2]) > 1e-5) moved++;
  // its normals now those of the strap as laid (the exporter's crumpled ones shaded it in dark bands)
  if (moved) writeBack(W, graphNormals(P, W.tris, G));
  return moved;
}

/** Cloth under a laid strap kept under it. A shirt's crest (its shoulder seam) can stand higher
 * than the strap's gap over it between the strap's points, and showed through the strap as a white
 * mark over each shoulder ("little marks up here", the owner 2026-11-29). Every point of the cloth
 * under the strap (found looking out along the cloth's normal, within BRACES_REACH_M, and standing
 * no more than BRACES_THROUGH_M through it) that is less
 * than BRACES_UNDER_M beneath the strap is pressed in to that depth. The crest itself came from
 * the skinning (the cloth's points and the strap's weighted apart across the shoulder), so cloth
 * within BRACES_SHARE_M of a strap point takes the strap's weights there. The cloth's normals are
 * left as they were. Returns the points pressed. */
export const BRACES_UNDER_M = 0.002, BRACES_THROUGH_M = 0.008, BRACES_SHARE_M = 0.02;
function pressUnder(mesh, under) {
  const B = weldMeshes([mesh]), cast = triangleGrid(B.P, B.tris, 0.03), R = BRACES_REACH_M;
  const strap = { u: mesh, U: B, near: pointGrid(B.P, 0.02) };
  let pressed = 0;
  for (const u of under) {
    if (u.material?.name === 'skin') continue;
    const U = weldMeshes([u]), N = graphNormals(U.P, U.tris, U.G);
    const si = u.geometry.attributes.skinIndex, sw = u.geometry.attributes.skinWeight;
    const local = new Map(u.skeleton.bones.map((b, i) => [b.name, i])), full = sw?.normalized ? 255 : 1;
    let any = false;
    for (let g = 0; g < U.G; g++) {
      const x = U.P[g * 3], y = U.P[g * 3 + 1], z = U.P[g * 3 + 2], nx = N[g * 3], ny = N[g * 3 + 1], nz = N[g * 3 + 2];
      // no deeper than BRACES_THROUGH_M through the strap: farther is other cloth (a sleeve)
      const d = cast(x + nx * R, y + ny * R, z + nz * R, -nx, -ny, -nz, R + BRACES_THROUGH_M);
      const h = R - d;   // the strap's height over this point (negative: the point stands through it)
      // The strap's own weights, under it and a little beyond its sides (a coarse level's cloth
      // points are far apart), so cloth and strap bend as one over a shoulder.
      if (si && sw) {
        const q = strap.near(x, y, z, 1), at = d < R + BRACES_THROUGH_M ? [x + nx * h, y + ny * h, z + nz * h] : [x, y, z];
        if (q >= 0 && Math.hypot(B.P[q * 3] - at[0], B.P[q * 3 + 1] - at[1], B.P[q * 3 + 2] - at[2]) < BRACES_SHARE_M) {
          const w = weightsAt(strap, at); if (w && setWeights(si, sw, U.members[g], w, local, full)) any = true;
        }
      }
      if (!(d < R + BRACES_THROUGH_M)) continue;
      pressed++;
      if (h >= BRACES_UNDER_M) continue;
      const k = BRACES_UNDER_M - h;
      U.P[g * 3] -= nx * k; U.P[g * 3 + 1] -= ny * k; U.P[g * 3 + 2] -= nz * k; any = true;
    }
    if (any) { writeBack(U, null); if (si) { si.needsUpdate = true; sw.needsUpdate = true; } }
  }
  return pressed;
}

/** A rider's points within reach of the cloth under them take that cloth's weights there. */
function rideOn(mesh, W, N, casts) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  if (!si || !sw) return;
  const names = mesh.skeleton.bones.map((b) => b.name), local = new Map(names.map((n, i) => [n, i]));
  const full = sw.normalized ? 255 : 1;
  if (mesh.geometry.userData.rideNearest) { rideNearest(mesh, W, casts, local, full); return; }
  for (let g = 0; g < W.G; g++) {
    const nx = N[g * 3], ny = N[g * 3 + 1], nz = N[g * 3 + 2];
    let best = Infinity, bc = null;
    for (const c of casts) {
      if (c.u.material?.name === 'skin') continue;
      const d = c.cast(W.P[g * 3] + nx * 0.002, W.P[g * 3 + 1] + ny * 0.002, W.P[g * 3 + 2] + nz * 0.002, -nx, -ny, -nz, 0.02);
      if (d < best) { best = d; bc = c; }
    }
    if (!bc) continue;
    const p = [W.P[g * 3] - nx * (best - 0.002), W.P[g * 3 + 1] - ny * (best - 0.002), W.P[g * 3 + 2] - nz * (best - 0.002)];
    const w = weightsAt(bc, p); if (!w) continue;
    setWeights(si, sw, W.members[g], w, local, full);
  }
  si.needsUpdate = true; sw.needsUpdate = true;
}

/**
 * T-4729 (People H22 round 15): a strap marked `rideNearest` (the 1812 regulars' crossbelts,
 * human-regulars.js) takes the weights of the garment cloth nearest each of its points, blended
 * over the triangle there, within RIDE_NEAREST_M. Cast in along the strap's own normal (above),
 * the crossbelts, crumpled over the shoulder and wound both ways, missed the coat at about a third
 * of their points, which kept the weights of the coat's nearest vertex (human-collar.js
 * followWeights): over the shoulder neighbouring points then differed by up to a third of the
 * arm's weight, and as the arms came down from the bind pose their outer edge stood out in
 * spikes of 2 to 3 cm ("white shards" in the review of round 14). Only the garments' cloth is
 * read: not the skin, the box or the stock, nor a collar or cuff (a belt beside the collar that
 * took its weights went with the neck, in a saw along its inner edge).
 */
export const RIDE_NEAREST_M = 0.03, RIDE_EVEN_ITERS = Object.freeze([1, 1, 0, 0]);
function rideNearest(mesh, W, casts, local, full) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  const wt = new Array(W.G).fill(null);
  const cloth = casts.filter((c) => /^garment_/.test(c.u.material?.name ?? '') && !/(collar|cuffs?)(_|$)/.test(c.u.name ?? ''));
  for (let g = 0; g < W.G; g++) {
    const x = W.P[g * 3], y = W.P[g * 3 + 1], z = W.P[g * 3 + 2];
    let best = RIDE_NEAREST_M, bc = null;
    for (const c of cloth) {
      const h = c.near(x, y, z); if (h < 0) continue;
      const d = Math.hypot(c.U.P[h * 3] - x, c.U.P[h * 3 + 1] - y, c.U.P[h * 3 + 2] - z);
      if (d < best) { best = d; bc = c; }
    }
    if (!bc) continue;
    const w = weightsAt(bc, [x, y, z]); if (w) wt[g] = w;
  }
  // evened over the strap's neighbours, RIDE_EVEN_ITERS times, so it moves as one band
  const lod = +(/_lod(\d)$/.exec(mesh.name ?? '')?.[1] ?? 0);
  for (let it = 0; it < (RIDE_EVEN_ITERS[lod] ?? 0); it++) {
    const next = wt.map((w, g) => {
      if (!w) return w; const acc = new Map(); let c = 0;
      for (const h of W.nb[g]) { if (!wt[h]) continue; c++; for (const [b, x] of wt[h]) acc.set(b, (acc.get(b) ?? 0) + x); }
      if (!c) return w; const out = new Map();
      for (const [b, x] of w) out.set(b, 0.5 * x);
      for (const [b, x] of acc) out.set(b, (out.get(b) ?? 0) + 0.5 * x / c);
      return out;
    });
    wt.splice(0, wt.length, ...next);
  }
  for (let g = 0; g < W.G; g++) if (wt[g]) setWeights(si, sw, W.members[g], wt[g], local, full);
  si.needsUpdate = true; sw.needsUpdate = true;
}

/** A point's (welded members') weights set from bone-name weights: the top four, summing to one
 * (to 255 in whole steps when stored as bytes). */
function setWeights(si, sw, members, w, local, full) {
  const top = [...w].filter(([b]) => local.has(b)).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((a, [, x]) => a + x, 0); if (!(sum > 0)) return false;
  let q = top.map(([b, x]) => [local.get(b), x / sum]);
  if (full === 255) { const ints = q.map(([, x]) => Math.floor(x * 255)); let rest = 255 - ints.reduce((a, b) => a + b, 0); for (let k = 0; rest > 0; k = (k + 1) % ints.length, rest--) ints[k]++; q = q.map(([b], k) => [b, ints[k] / 255]); }
  for (const [, i] of members) for (let k = 0; k < 4; k++) { si.setComponent(i, k, q[k] ? q[k][0] : 0); sw.setComponent(i, k, q[k] ? q[k][1] : 0); }
  return true;
}

/** The cloth's weights (by bone name) at a point on it, blended over the triangle it lies on. */
function weightsAt(c, p) {
  const U = c.U;
  if (!c.tri) { c.tri = Array.from({ length: U.G }, () => []); for (let t = 0; t < U.tris.length; t += 3) for (let k = 0; k < 3; k++) c.tri[U.tris[t + k]].push(t); }
  const g = c.near(p[0], p[1], p[2]); if (g < 0) return null;
  let best = null, bestOut = Infinity;
  for (const t of c.tri[g]) {
    const [a, b, d] = [U.tris[t], U.tris[t + 1], U.tris[t + 2]].map((q) => [U.P[q * 3], U.P[q * 3 + 1], U.P[q * 3 + 2]]);
    const v0 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v1 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], v2 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const d00 = v0[0] * v0[0] + v0[1] * v0[1] + v0[2] * v0[2], d01 = v0[0] * v1[0] + v0[1] * v1[1] + v0[2] * v1[2], d11 = v1[0] * v1[0] + v1[1] * v1[1] + v1[2] * v1[2];
    const d20 = v2[0] * v0[0] + v2[1] * v0[1] + v2[2] * v0[2], d21 = v2[0] * v1[0] + v2[1] * v1[1] + v2[2] * v1[2], den = d00 * d11 - d01 * d01 || 1e-12;
    const y = (d11 * d20 - d01 * d21) / den, z = (d00 * d21 - d01 * d20) / den, x = 1 - y - z, out = -Math.min(0, x, y, z);
    if (out < bestOut) { bestOut = out; best = [[U.tris[t], x], [U.tris[t + 1], y], [U.tris[t + 2], z]]; }
  }
  if (!best) return null;
  const u = c.u, si = u.geometry.attributes.skinIndex, sw = u.geometry.attributes.skinWeight, names = u.skeleton.bones.map((b) => b.name);
  const acc = new Map();
  for (const [q, w0] of best) {
    const w = Math.min(1, Math.max(0, w0)), [, i] = U.members[q][0];
    for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k); if (x > 0) { const b = names[si.getComponent(i, k)]; acc.set(b, (acc.get(b) ?? 0) + w * x); } }
  }
  return acc;
}

export const layOver = (root) => { const s = layOverSteps(root); for (;;) { const n = s.next(); if (n.done) return n.value; } };
