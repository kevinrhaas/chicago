// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4294 (People H08): a close-up head and outfit that hold together, on everyone's near levels.
 *
 * The 15 December audit's full-detail portraits showed hard hair edges, low eye contrast and
 * angular costume seams. Each had an owner downstream (H09 profile, H12 eyes, H16 hairlines,
 * H22 collars); H08 owned the paired prototype that proved the pieces can be put on one person
 * at once and still read as that person. It was built for John J. Glessner and Mary Reynolds
 * (the Glessners' house maid, 1904) behind `?closeup=h08`, and shown to the owner blind. On
 * 25 December 2026 he ruled it on, and for people in general, not for those two alone
 * (docs/LIBERTIES.md L-closeup-h08-4294). So it is how every person's near levels
 * (CLOSEUP.lods) are dressed, and the look before it is kept to compare by address:
 *
 *     ?closeup=today
 *
 * What it adds:
 *
 *  - Eyes. A lash line along each upper lid's margin and a fainter one along the lower, and the
 *    shade of the socket between the lid and the brow, baked per vertex from the skin's own lid
 *    edges (human-skin.js lidEdges) in the bind pose, so the line rides the lid when it blinks.
 *  - The hairline. A cap's cut outline thins into strand ends (it never recedes: the first try
 *    cut it back and the owner saw bald skin behind Mary's ear). Skin beside the cap is left
 *    alone: the owner read any tint there as the hair's shadow.
 *  - The cap under the cards. A cap whose stock texture is lighter or redder than the person's
 *    own hair (Mary's bun) is tinted to the cards' colour, so the cards no longer read as dark
 *    bars laid on a paler shell.
 *  - Collars. The top edge of a collar (John's standing collar, Mary's white collar) is eased to
 *    stand a set gap off the neck all round, and its height smoothed along the edge, so no neck
 *    shows through a gap and no saw-tooth shows against it.
 *
 * How everyone can afford it. Each of these is a fact about a body, not about a person: the lids
 * of a skin, a cap's outline, a collar's fit. So each is worked out once for a geometry and laid
 * on that geometry itself as a vertex attribute of its own (`chiH08`, `chiH08Edge`,
 * `chiH08Move`), which every figure of the body then draws: no figure takes a geometry of its
 * own for it (a skin of one's own is a second copy of the face's moving shapes on the GPU), no
 * position the body was exported or varied with is written (a collar's ease is an offset the
 * garment's shader adds), and the attribute goes when its geometry goes. A geometry meets its
 * first wearer's skin: a cap or a garment shared by people whose heads differ keeps the outline
 * and the fit it was first given. The first figure of a body does the work in steps
 * (closeupSteps, human-build-steps.js SLICE), so the build queue can end a frame's turn between
 * them; the next takes them as they are. Only a cap's tint is a person's own, on their own clone
 * of its material.
 *
 * The prototype also speckled the skin at the roots of a moustache's cards with its colour.
 * That is a person's own, and would give each a skin geometry of their own, so it is left out.
 * Every value is a reconstructed rendering choice (docs/LIBERTIES.md L-closeup-h08-4294), not a
 * likeness claim.
 */
import * as THREE from 'three';
import { restMatrix, headFrame, lidEdges, chainPatch } from './human-skin.js';
import { SLICE } from './human-build-steps.js';
import { keepCanvasOpaque } from './human-strand-edge.js';

export const CLOSEUP_MODES = Object.freeze(['today', 'h08']);
export const CLOSEUP_KEY = 'closeup-h08-v1';

/** The look's values. Distances in centimetres unless named otherwise. */
export const CLOSEUP = Object.freeze({
  lods: Object.freeze([0, 1]),
  // The upper lid's lash line: full within `core` of the margin, gone by `reach`; the lower's
  // the same at `lower` of its strength. The socket's shade from `socket_from` to `socket_to`
  // above the upper margin, toward the brow.
  lash: Object.freeze({ core: 0.05, reach: 0.32, lower: 0.4, lower_reach: 0.18, dark: 0.62 }),
  socket: Object.freeze({ from: 0.15, to: 1.25, inner: 0.9, tint: Object.freeze([0.82, 0.76, 0.78]), strength: 0.55 }),
  // A cap whose mean colour differs from the cards' by more than `tolerance` (relative luminance)
  // is multiplied toward them, by at most `most` either way.
  cap: Object.freeze({ tolerance: 0.12, most: 2.5 }),
  // A cap's cut outline breaks into strand ends over `reach_cm` in from its open edge; the strands
  // are `along_per_m` long and `across_per_m` fine (noise cells a metre). A fringe undercoat takes
  // `undercoat` of the cards' colour. A cap's outline thins to `thin` at most: it never recedes.
  // A fringe's undercoat (a loose hull under a hat) is cut back fully over `fringe_reach_cm`.
  edge: Object.freeze({ bare_cm: 0.8, over_cm: 1.0, lift_cm: 6, reach_cm: 0.8, thin: 0.35, fringe_reach_cm: 1.4, across_per_m: 900, along_per_m: 90, undercoat: 0.82 }),
  // The collar's top edge stands `gap_m` off the neck; `ease` of the way there; its height smoothed
  // over `smooth` passes of half its neighbours'; the row below takes `follow` of the move.
  collar: Object.freeze({ gap_m: 0.004, layer_m: 0.002, ease: 0.85, pull_m: 0.006, smooth: 4, follow: 0.5, reach_m: 0.05 }),
  // How much of each piece of the work one build step does (vertices: a mesh's, the skin's by the
  // eyes, the skin's near a cap; or triangles of a cap's surface) before the queue may end the
  // frame's turn.
  slice: Object.freeze({ metric: 4000, lids: 250, cover: 350, samples: 1000, edge: 2500 }),
});

const chosen = { closeup: null };
/** The mode a page asks for: the look (`h08`) unless the address says `?closeup=today`. */
export function resolveCloseupMode(search) {
  try {
    const params = search instanceof URLSearchParams ? search : new URLSearchParams(search ?? '');
    return params.get('closeup') === 'today' ? 'today' : 'h08';
  } catch { return 'h08'; }
}
export function closeupMode() {
  if (chosen.closeup === null) chosen.closeup = resolveCloseupMode(globalThis.location?.search ?? '');
  return chosen.closeup;
}
/** For tests and harnesses: set the mode before people are dressed (null reads the address again). */
export function setCloseupMode(value) {
  if (value !== null && !CLOSEUP_MODES.includes(value)) throw new Error(`unknown closeup mode ${value}`);
  chosen.closeup = value;
}
/** Whether a body at this level takes the look. */
export function closeupLevel(lod) {
  return closeupMode() === 'h08' && CLOSEUP.lods.includes(lod);
}

// ------------------------------------------------------------------ geometry helpers

const now = () => globalThis.performance?.now?.() ?? 0;

/** Run a stepped piece of work to its end at once (the tests, and a caller with no queue). */
function drain(steps) { for (;;) { const r = steps.next(); if (r.done) return r.value; } }

/** What has been worked out for a geometry and laid on it, by the geometry: its first wearer does
 *  the work, and everyone who shares it finds it done. */
const kept = new WeakMap();
/** The attributes this module lays. */
const LAID = Object.freeze(['chiH08', 'chiH08Edge', 'chiH08Move']);
/** A figure's own clone of a material -> the material it stands in for (who frees it, and what
 *  the mesh goes back to; kept off the material, whose user data says how it looks). */
const owned = new WeakMap();
function of(g) { let k = kept.get(g); if (!k) kept.set(g, k = {}); return k; }
/** A laid attribute -> the record of the geometry it was laid on. */
const laidOn = new WeakMap();
/** Lay (or, with null, take off) one of this module's attributes on a geometry, on its record. */
function lay(geometry, key, attribute) {
  const record = of(geometry);
  if (attribute) { geometry.setAttribute(key, attribute); laidOn.set(attribute, record); }
  else geometry.deleteAttribute(key);
  (record.laid ??= {})[key] = attribute ?? null;
}
/**
 * A copy of a geometry made after it was laid (a child's jaw seam joined, human-mouth.js; a
 * varied person's body and clothes, human-variation.js) carries the same attributes, these
 * among them, over the same vertices. It takes the record of the geometry they were laid on, so
 * what a person wears is what their body's parse laid, whoever was built before them.
 */
function adopt(g) {
  if (!g || kept.has(g)) return;
  let record = null;
  for (const k of LAID) { const a = g.attributes[k]; if (a && (record = laidOn.get(a))) break; }
  if (record && LAID.every(k => (g.attributes[k] ?? null) === (record.laid?.[k] ?? null))) kept.set(g, record);
}

/** A mesh's vertices and normals in the figure's bind pose, in metres; `slice` vertices a step. */
export function* metricSteps(mesh, root, slice = CLOSEUP.slice.metric) {
  const g = mesh.geometry, p = g.attributes.position, R = restMatrix(mesh, root);
  const n = g.attributes.normal, Rn = new THREE.Matrix3().getNormalMatrix(R);
  const P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(R);
    P[3 * i] = v.x; P[3 * i + 1] = v.y; P[3 * i + 2] = v.z;
    if (n) {
      v.fromBufferAttribute(n, i).applyMatrix3(Rn).normalize();
      N[3 * i] = v.x; N[3 * i + 1] = v.y; N[3 * i + 2] = v.z;
    }
    if ((i + 1) % slice === 0) yield SLICE;
  }
  const index = g.index ? g.index.array : Uint32Array.from({ length: p.count }, (_, i) => i);
  return { P, N, index, count: p.count, R };
}
export function metric(mesh, root) { return drain(metricSteps(mesh, root, Infinity)); }

/**
 * Nearest of a set of points (all of `P`, or the ones `pick` lists), by a grid of `cell` metres.
 * The returned find(x, y, z, rings) looks `rings` cells each way and gives the point's index
 * (-1 when none is that near), leaving its distance in metres in find.d.
 */
function nearest(P, cell = 0.01, pick = null) {
  const n = pick ? pick.length : Math.floor(P.length / 3);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let k = 0; k < n; k++) {
    const i = 3 * (pick ? pick[k] : k), x = P[i], y = P[i + 1], z = P[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const find = (x, y, z, rings = 2) => {
    find.d = Infinity;
    if (!n) return -1;
    const r = Math.ceil(rings / wide);
    const cx = Math.floor((x - x0) / cell), cy = Math.floor((y - y0) / cell), cz = Math.floor((z - z0) / cell);
    const i0 = Math.max(0, cx - r), i1 = Math.min(nx - 1, cx + r), j0 = Math.max(0, cy - r), j1 = Math.min(ny - 1, cy + r), k0 = Math.max(0, cz - r), k1 = Math.min(nz - 1, cz + r);
    if (i0 > i1) return -1;
    let best = -1, bd = Infinity;
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) {
      // A row's cells lie side by side in `items`, so its span is one run.
      const row = nx * (j + ny * k);
      for (let c = start[row + i0], e = start[row + i1 + 1]; c < e; c++) {
        const vi = items[c], dx = P[3 * vi] - x, dy = P[3 * vi + 1] - y, dz = P[3 * vi + 2] - z, d = dx * dx + dy * dy + dz * dz;
        if (d < bd || (d === bd && vi < best)) { bd = d; best = vi; }
      }
    }
    find.d = Math.sqrt(bd);
    return best;
  };
  find.d = Infinity;
  if (!n) return find;
  // A cloud too wide for a grid of `cell` takes a coarser one, searched as far.
  let nx, ny, nz, wide = 1;
  for (;;) {
    nx = Math.floor((x1 - x0) / cell) + 1; ny = Math.floor((y1 - y0) / cell) + 1; nz = Math.floor((z1 - z0) / cell) + 1;
    if (nx * ny * nz <= 2e6) break;
    cell *= 2; wide *= 2;
  }
  const start = new Int32Array(nx * ny * nz + 1), at = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    const i = 3 * (pick ? pick[k] : k);
    const c = Math.floor((P[i] - x0) / cell) + nx * (Math.floor((P[i + 1] - y0) / cell) + ny * Math.floor((P[i + 2] - z0) / cell));
    at[k] = c; start[c + 1]++;
  }
  for (let c = 0; c < start.length - 1; c++) start[c + 1] += start[c];
  const items = new Int32Array(n), fill = start.slice(0, start.length - 1);
  for (let k = 0; k < n; k++) items[fill[at[k]]++] = pick ? pick[k] : k;
  return find;
}

/** Distance from point q to segment ab (all arrays of 3), in their units. */
function segDist(q, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * abx + (q[1] - a[1]) * aby + (q[2] - a[2]) * abz) / Math.max(1e-12, abx * abx + aby * aby + abz * abz)));
  const x = q[0] - a[0] - t * abx, y = q[1] - a[1] - t * aby, z = q[2] - a[2] - t * abz;
  return Math.sqrt(x * x + y * y + z * z);
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const byte = x => Math.max(0, Math.min(255, Math.round(x * 255)));

// ------------------------------------------------------------------ the skin's bake

/**
 * A skin's lids, per vertex as bytes: (lash line, socket shade), each 0..255. Returns { data,
 * lash }, lash the number of vertices on a lash line.
 */
export function* bakeLidSteps(skin, root, S = metric(skin, root), slice = CLOSEUP.slice.lids) {
  const f = headFrame(skin, root);
  const data = new Uint8Array(S.count * 2);
  let lashes = 0, looked = 0;
  if (f) {
    const edges = lidEdges({ P: S.P, index: S.index, count: S.count }, f);
    yield SLICE;
    const lids = { 1: [[], []], '-1': [[], []] };
    for (const e of edges) lids[e.side]?.[e.upper ? 0 : 1].push(e);
    const inner = {};
    for (const e of edges) for (const q of [e.la, e.lb]) {
      const s = Math.sign(q[0]);
      if (!inner[s] || Math.abs(q[0]) < Math.abs(inner[s][0])) inner[s] = q;
    }
    const L = CLOSEUP.lash, K = CLOSEUP.socket, v = new THREE.Vector3(), q = [0, 0, 0];
    for (let i = 0; i < S.count; i++) {
      v.fromArray(S.P, 3 * i).sub(f.o);
      q[0] = v.dot(f.x) * 100; q[1] = v.dot(f.y) * 100; q[2] = v.dot(f.z) * 100;
      if (Math.abs(q[0]) < 0.4 || Math.abs(q[0]) > 6.5 || q[1] < -2.5 || q[1] > 2.6 || q[2] < -2.5) continue;
      const s = Math.sign(q[0]);
      let du = Infinity, dl = Infinity;
      for (const e of lids[s][0]) du = Math.min(du, segDist(q, e.la, e.lb));
      for (const e of lids[s][1]) dl = Math.min(dl, segDist(q, e.la, e.lb));
      const lash = Math.max(1 - smooth(L.core, L.reach, du), L.lower * (1 - smooth(L.core, L.lower_reach, dl)));
      // The socket: above the upper margin toward the brow, and round the inner corner.
      const above = du < dl ? 1 : 0;
      let socket = above * smooth(0, K.from, du) * (1 - smooth(K.from, K.to, du));
      if (inner[s]) socket = Math.max(socket, 0.7 * (1 - smooth(0.15, K.inner, Math.hypot(q[0] - inner[s][0] + s * 0.25, q[1] - inner[s][1], q[2] - inner[s][2]))));
      data[2 * i] = byte(lash); data[2 * i + 1] = byte(socket);
      if (lash > 0.05) lashes++;
      if (++looked % slice === 0) yield SLICE;
    }
  }
  return { data, lash: lashes };
}
export function bakeLids(skin, root, S) { return drain(bakeLidSteps(skin, root, S, Infinity)); }

const SKIN_VERTEX_DECLARE = 'attribute vec2 chiH08;\nvarying vec2 vChiH08;\n';
const SKIN_VERTEX = '\n  vChiH08 = chiH08;';
const SKIN_FRAGMENT_DECLARE = 'varying vec2 vChiH08;\nuniform vec2 chiH08;\nuniform vec3 chiH08Socket;\n';
// After human-skin.js's colour (it defines vChiSkinP before this).
const SKIN_FRAGMENT = `
  {
    float cmPix = length( fwidth( vChiSkinP ) ) * 100.0;
    // A line thinner than a pixel keeps its mean, not its edge (no shimmer at 3 m).
    float lash = vChiH08.x * mix( 1.0, 0.7, smoothstep( 0.03, 0.12, cmPix ) );
    diffuseColor.rgb *= 1.0 - chiH08.x * lash;
    diffuseColor.rgb *= mix( vec3( 1.0 ), chiH08Socket, chiH08.y * vChiH08.y );
  }
`;

const chained = new WeakSet();
/** Chain the bake's shading onto a skin material (once a material; a geometry without the bake
 *  reads zeros there and draws as before). */
function patchSkinMaterial(m) {
  if (!m || chained.has(m)) return;
  chained.add(m);
  const L = CLOSEUP.lash, K = CLOSEUP.socket;
  chainPatch(m, CLOSEUP_KEY, {
    chiH08: { value: new THREE.Vector2(L.dark, K.strength) },
    chiH08Socket: { value: new THREE.Vector3(...K.tint) },
  }, shader => {
    if (!shader.fragmentShader.includes('vChiSkinP')) return;   // not a patched skin: leave it
    shader.vertexShader = SKIN_VERTEX_DECLARE + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${SKIN_VERTEX}`);
    shader.fragmentShader = SKIN_FRAGMENT_DECLARE + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `${SKIN_FRAGMENT}#include <roughnessmap_fragment>`);
  });
}

// ------------------------------------------------------------------ hair

const means = new WeakMap();
/** A material's mean colour (linear): its map's, read once a texture, by its own colour. */
function meanColour(material) {
  const map = material?.map, image = map?.image;
  if (!image || typeof document === 'undefined') return null;
  let mean = means.get(map);
  if (mean === undefined) {
    mean = null;
    try {
      const S = 32, canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(S, S) : document.createElement('canvas');
      canvas.width = canvas.height = S;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, S, S);
      const d = ctx.getImageData(0, 0, S, S).data, lin = x => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      let r = 0, g = 0, b = 0, w = 0;
      for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a < 0.5) continue; r += lin(d[i]) * a; g += lin(d[i + 1]) * a; b += lin(d[i + 2]) * a; w += a; }
      if (w) mean = [r / w, g / w, b / w];
    } catch { mean = null; }
    means.set(map, mean);
  }
  if (!mean) return null;
  const c = material.color;
  return [mean[0] * c.r, mean[1] * c.g, mean[2] * c.b];
}

/** Tint a cap to its cards' colour where they differ; returns the cap's new material, or null. */
function cohereCap(cap, cardColour) {
  const mean = meanColour(cap.material);
  if (!mean) return null;
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const want = cardColour, k = lum(want) / Math.max(1e-4, lum(mean));
  const hue = [0, 1, 2].map(i => (want[i] / Math.max(1e-4, lum(want))) / Math.max(1e-4, mean[i] / Math.max(1e-4, lum(mean))));
  if (Math.abs(1 - k) < CLOSEUP.cap.tolerance && hue.every(h => Math.abs(1 - h) < CLOSEUP.cap.tolerance)) return null;
  const was = cap.material, m = was.clone();
  m.onBeforeCompile = was.onBeforeCompile; m.customProgramCacheKey = was.customProgramCacheKey;
  const most = CLOSEUP.cap.most, gain = hue.map(h => Math.min(most, Math.max(1 / most, h * k)));
  m.color.setRGB(was.color.r * gain[0], was.color.g * gain[1], was.color.b * gain[2], THREE.LinearSRGBColorSpace);
  owned.set(m, was);
  cap.parent.traverse(o => { if (o.isMesh && o.material === was) o.material = m; });
  return m;
}

const EDGE_VERTEX_DECLARE = 'attribute vec4 chiH08Edge;\nvarying vec4 vChiH08Edge;\nvarying vec3 vChiH08P;\nuniform mat4 chiH08Rest;\n';
const EDGE_VERTEX = '\n  vChiH08Edge = chiH08Edge;\n  vChiH08P = ( chiH08Rest * vec4( position, 1.0 ) ).xyz;';
const EDGE_FRAGMENT_DECLARE = `varying vec4 vChiH08Edge;
varying vec3 vChiH08P;
uniform vec2 chiH08Strand;
float chiH08Hash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float chiH08Noise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( chiH08Hash( i ), chiH08Hash( i + vec3( 1, 0, 0 ) ), f.x ), mix( chiH08Hash( i + vec3( 0, 1, 0 ) ), chiH08Hash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( chiH08Hash( i + vec3( 0, 0, 1 ) ), chiH08Hash( i + vec3( 1, 0, 1 ) ), f.x ), mix( chiH08Hash( i + vec3( 0, 1, 1 ) ), chiH08Hash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
`;
// Strands at the cap's edge: a noise long along the hair and fine across it. Hair leaves its
// hairline square to it (down a forehead or a nape, back from a temple), so the vertex carries
// which way the bare skin lies (its axes' shares, xyz) with its nearness to it (w), and the
// strands run that way; the edge keeps only the strands that reach it.
const EDGE_FRAGMENT = `
  {
    vec3 p = vChiH08P, fine = vec3( chiH08Strand.x ), w = vChiH08Edge.xyz / max( 1e-4, vChiH08Edge.x + vChiH08Edge.y + vChiH08Edge.z );
    float n = w.x * chiH08Noise( p * vec3( chiH08Strand.y, fine.yz ) )
            + w.y * chiH08Noise( p * vec3( fine.x, chiH08Strand.y, fine.z ) )
            + w.z * chiH08Noise( p * vec3( fine.xy, chiH08Strand.y ) );
    n = clamp( ( n - 0.2 ) / 0.6, 0.0, 1.0 );   // spread over 0..1: the edge value is the share of strands that stop short
    float e = clamp( vChiH08Edge.w, 0.0, 1.0 );
    diffuseColor.a *= smoothstep( e - 0.12, e + 0.12, n + 0.121 );
  }
`;

/** Points over a cap's surface no further apart than `step` m: its vertices, and the insides of
 *  triangles wider than that (a cap of long strips has few vertices, and skin under the middle of
 *  a strip is as covered as skin under its corners). `slice` triangles a step. */
function* capSampleSteps(C, step = 0.006, slice = CLOSEUP.slice.samples) {
  const ix = C.index, P = C.P;
  if (!ix) return P;
  const cut = new Uint8Array(ix.length / 3);
  let total = P.length / 3;
  for (let t = 0, k = 0; t + 2 < ix.length; t += 3, k++) {
    const a = 3 * ix[t], b = 3 * ix[t + 1], c = 3 * ix[t + 2];
    const ab = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]);
    const ac = Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]);
    const bc = Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1], P[c + 2] - P[b + 2]);
    const n = Math.min(24, Math.ceil(Math.max(ab, ac, bc) / step));
    if (n < 2) continue;
    cut[k] = n; total += (n + 1) * (n + 2) / 2 - 3;
  }
  yield SLICE;
  const out = new Float32Array(total * 3);
  out.set(P);
  let w = P.length;
  for (let t = 0, k = 0; t + 2 < ix.length; t += 3, k++) {
    const n = cut[k];
    if (n) {
      const a = 3 * ix[t], b = 3 * ix[t + 1], c = 3 * ix[t + 2];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        if ((i === 0 && j === 0) || (i === n && j === 0) || (i === 0 && j === n)) continue;
        const u = i / n, v = j / n, q = 1 - u - v;
        out[w++] = q * P[a] + u * P[b] + v * P[c]; out[w++] = q * P[a + 1] + u * P[b + 1] + v * P[c + 1]; out[w++] = q * P[a + 2] + u * P[b + 2] + v * P[c + 2];
      }
    }
    if ((k + 1) % slice === 0) yield SLICE;
  }
  return out;
}

/**
 * Which skin vertices a cap covers: within `bare_cm` of it, or with the cap's surface standing over
 * them along their normal (within `over_cm` aside, up to `lift_cm` out), however far a full cap
 * stands off the scalp. 1 covered, 0 bare but near the cap (within 6 cm), 255 far from it.
 * `full: false` is for a fringe's undercoat: a loose hull under a hat, read by its vertices alone
 * (its wide triangles pass over the ears and cheeks). `slice` skin vertices near the cap a step.
 */
export function* capCoverSteps(S, C, { full = true, slice = CLOSEUP.slice.cover } = {}) {
  const E = CLOSEUP.edge, out = new Uint8Array(S.count).fill(255);
  let lo = Infinity;
  for (let i = 1; i < C.P.length; i += 3) lo = Math.min(lo, C.P[i]);
  const samples = full ? yield* capSampleSteps(C) : C.P;
  yield SLICE;
  const onCap = nearest(samples, 0.01), aside = E.over_cm / 100, lift = E.lift_cm / 100, stride = aside * 0.6, bare = E.bare_cm / 100;
  yield SLICE;
  let looked = 0;
  for (let i = 0; i < S.count; i++) {
    const x = S.P[3 * i], y = S.P[3 * i + 1], z = S.P[3 * i + 2];
    if (y < lo - 0.03) continue;
    onCap(x, y, z, 3);
    const d = onCap.d;
    if (d <= 0.06) {
      let covered = d < bare ? 1 : 0;
      if (!covered) {
        const nx = S.N[3 * i], ny = S.N[3 * i + 1], nz = S.N[3 * i + 2];
        // Walk out along the normal: the cap stands over this skin if its surface passes within
        // `over_cm` of that line anywhere up to `lift_cm` out.
        for (let t = stride * 0.5; t <= lift && !covered; t += stride) { onCap(x + nx * t, y + ny * t, z + nz * t, 1); covered = onCap.d < aside ? 1 : 0; }
      }
      out[i] = covered;
    }
    if (++looked % slice === 0) yield SLICE;
  }
  return out;
}
export function capCover(S, C, options) { return drain(capCoverSteps(S, C, options)); }

/**
 * A cap's (or a fringe undercoat's) cut outline as strand ends: each of its vertices' nearness to
 * the bare skin beside it (CLOSEUP.edge), with which way that skin lies, as bytes (the squares
 * of the direction's parts, then the edge value). Returns { data, band }, band the number of
 * vertices in the outline's band; null where no bare skin lies near the cap.
 */
function* edgeBandSteps(M, S, cover, fringe, slice = CLOSEUP.slice.edge) {
  const E = CLOSEUP.edge, thin = fringe ? 1 : E.thin, reach = fringe ? E.fringe_reach_cm : E.reach_cm;
  // The hairline is where the cap meets skin it does not cover (not the cap's own open edges: a
  // layered cap is all strips, and breaking them would open it onto the scalp).
  let bare = 0;
  for (let i = 0; i < S.count; i++) if (cover[i] === 0) bare++;
  if (!bare) return null;
  const B = new Float32Array(bare * 3);
  for (let i = 0, w = 0; i < S.count; i++) if (cover[i] === 0) { B[w++] = S.P[3 * i]; B[w++] = S.P[3 * i + 1]; B[w++] = S.P[3 * i + 2]; }
  const near = nearest(B, 0.01), data = new Uint8Array(M.count * 4);
  let band = 0;
  for (let i = 0; i < M.count; i++) {
    const x = M.P[3 * i], y = M.P[3 * i + 1], z = M.P[3 * i + 2], b = near(x, y, z, 2), d = near.d;
    const e = thin * (1 - smooth(E.bare_cm / 100, (E.bare_cm + reach) / 100, d));
    if (b >= 0 && d > 1e-5) {
      const dx = (B[3 * b] - x) / d, dy = (B[3 * b + 1] - y) / d, dz = (B[3 * b + 2] - z) / d;
      data[4 * i] = byte(dx * dx); data[4 * i + 1] = byte(dy * dy); data[4 * i + 2] = byte(dz * dz);
    } else data[4 * i + 1] = 255;   // down, where no bare skin is near
    data[4 * i + 3] = byte(e);
    if (e > 0.02) band++;
    if ((i + 1) % slice === 0) yield SLICE;
  }
  return { data, band };
}

/** A figure's own clone of a mesh's material (once), given back at release. */
export function ownMaterial(mesh) {
  let m = mesh.material;
  if (owned.has(m)) return m;
  const was = m; m = was.clone();
  m.onBeforeCompile = was.onBeforeCompile; m.customProgramCacheKey = was.customProgramCacheKey;
  owned.set(m, was);
  mesh.material = m;
  return m;
}

/** A figure's cap drawn by its outline (the bytes its geometry carries, edgeBandSteps): its own
 *  material's alpha test keeps only the strands that reach that far. */
function wearEdge(mesh, R) {
  const E = CLOSEUP.edge, m = ownMaterial(mesh);
  if (!(m.alphaTest > 0)) m.alphaTest = 0.5;
  // T-4798: the solid root beneath the cards uses the filtered cap outline. A second
  // coverage ramp at its cutout leaves partially transparent samples against bare skin
  // on MSAA canvases. Keep the strand mask and cutout, and multisample the cards as usual.
  m.alphaToCoverage = !mesh.userData.chiCapSolid;
  if (m.alphaToCoverage) keepCanvasOpaque(m);
  chainPatch(m, `${CLOSEUP_KEY}-edge`, {
    chiH08Rest: { value: R.clone() },
    chiH08Strand: { value: new THREE.Vector2(E.across_per_m, E.along_per_m) },
  }, shader => {
    shader.vertexShader = EDGE_VERTEX_DECLARE + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${EDGE_VERTEX}`);
    shader.fragmentShader = EDGE_FRAGMENT_DECLARE + shader.fragmentShader.replace('#include <alphatest_fragment>', `${EDGE_FRAGMENT}#include <alphatest_fragment>`);
  });
}

// ------------------------------------------------------------------ collars

/** The open boundary loops of a mesh, welded by position (a UV seam is not an edge). */
export function boundaryLoops(M) {
  // Welded to a tenth of a millimetre; three such numbers fit one key while the mesh is under 13 m.
  let x0 = Infinity, y0 = Infinity, z0 = Infinity;
  for (let i = 0; i < M.count; i++) { x0 = Math.min(x0, M.P[3 * i]); y0 = Math.min(y0, M.P[3 * i + 1]); z0 = Math.min(z0, M.P[3 * i + 2]); }
  const qx = Math.round(x0 * 1e4), qy = Math.round(y0 * 1e4), qz = Math.round(z0 * 1e4), W = 131072;
  const key = i => (Math.round(M.P[3 * i] * 1e4) - qx) + W * ((Math.round(M.P[3 * i + 1] * 1e4) - qy) + W * (Math.round(M.P[3 * i + 2] * 1e4) - qz));
  const weld = new Int32Array(M.count), first = new Map();
  for (let i = 0; i < M.count; i++) { const k = key(i); let f = first.get(k); if (f === undefined) first.set(k, f = i); weld[i] = f; }
  const uses = new Map(), I = M.index, n = M.count;
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[I[t + k]], b = weld[I[t + (k + 1) % 3]];
    if (a === b) continue;
    const e = a < b ? a * n + b : b * n + a;
    uses.set(e, (uses.get(e) ?? 0) + 1);
  }
  const next = new Map();
  for (const [e, c] of uses) {
    if (c !== 1) continue;
    const a = Math.floor(e / n), b = e % n;
    (next.get(a) ?? next.set(a, []).get(a)).push(b);
    (next.get(b) ?? next.set(b, []).get(b)).push(a);
  }
  const seen = new Set(), loops = [];
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const loop = [s]; seen.add(s);
    let prev = -1, cur = s;
    for (;;) {
      const nx = (next.get(cur) ?? []).find(x => x !== prev && !seen.has(x));
      if (nx === undefined) break;
      loop.push(nx); seen.add(nx); prev = cur; cur = nx;
    }
    // Closed when its last vertex comes back round to its first along an open edge.
    loop.closed = loop.length > 2 && (next.get(cur) ?? []).includes(s);
    if (loop.length >= 8) loops.push(loop);
  }
  return { loops, weld };
}

/** The top edge loop of a garment about the neck, or null: [loop, mean height]. */
function neckLoop(M, loops, neck) {
  const ring = loops.map(l => {
    let y = 0, r = 0;
    for (const i of l) { y += M.P[3 * i + 1]; r += Math.hypot(M.P[3 * i] - neck.axis[0], M.P[3 * i + 2] - neck.axis[2]); }
    return { l, y: y / l.length, r: r / l.length };
  }).filter(o => o.r < 0.09 && o.y > neck.from && o.y < neck.to).sort((a, b) => b.y - a.y)[0];
  return ring ?? null;
}

/** The skin a collar can lie on: the neck's band, and the chest, shoulders and jaw about it. */
function neckSkin(S, neck) {
  const pick = new Int32Array(S.count), ax = neck.axis[0], az = neck.axis[2];
  let n = 0;
  for (let i = 0; i < S.count; i++) {
    const y = S.P[3 * i + 1];
    if (y > neck.from - 0.3 && y < neck.to + 0.08 && Math.abs(S.P[3 * i] - ax) < 0.3 && Math.abs(S.P[3 * i + 2] - az) < 0.3) pick[n++] = i;
  }
  return nearest(S.P, 0.01, pick.subarray(0, n));
}

/** Signed offset of a point off the skin along the nearest skin vertex's normal; [offset, skin index]. */
function offSkin(S, near, x, y, z) {
  const s = near(x, y, z, 3);
  if (s < 0 || near.d > CLOSEUP.collar.reach_m) return [Infinity, -1];
  return [(x - S.P[3 * s]) * S.N[3 * s] + (y - S.P[3 * s + 1]) * S.N[3 * s + 1] + (z - S.P[3 * s + 2]) * S.N[3 * s + 2], s];
}

/** A garment's welded neighbours (by triangle). */
function neighbours(M, weld) {
  const nb = new Map(), I = M.index, add = (a, b) => { let l = nb.get(a); if (!l) nb.set(a, l = new Set()); l.add(b); };
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[I[t + k]], b = weld[I[t + (k + 1) % 3]];
    if (a !== b) { add(a, b); add(b, a); }
  }
  return nb;
}

/** A garment measured for its collar: its vertices, its open edges and the one about the neck. */
function collarFit(M, neck) {
  const { loops, weld } = boundaryLoops(M);
  return { M, weld, ring: neckLoop(M, loops, neck) };
}

/** Where a garment's neck edge stands off the skin now (its median), for layering; null when it
 *  has no edge about the neck. */
function standoff(fit, S, near) {
  if (!fit.ring) return null;
  const M = fit.M, offs = fit.ring.l.map(i => offSkin(S, near, M.P[3 * i], M.P[3 * i + 1], M.P[3 * i + 2])[0]).filter(Number.isFinite).sort((a, b) => a - b);
  return offs.length ? offs[offs.length >> 1] : null;
}
export function collarStandoff(mesh, skin, root, neck) {
  const S = metric(skin, root);
  return standoff(collarFit(metric(mesh, root), neck), S, neckSkin(S, neck));
}

/**
 * A collar eased onto the neck: every vertex of the garment in the neck's band that lies closer
 * to the skin than `gap` (or inside it) is pushed out to it along the skin's normal; the top edge
 * itself is drawn in to `gap` where it stands off further (by at most `pull_m`), and its height
 * smoothed along the edge; the moves are then eased over the garment's own neighbours so no
 * crease is left. Welded copies of a vertex move alike. Returns { moved, move }: the number of
 * vertices moved, and each vertex's move in the garment's own numbers (what its shader adds to
 * the position it was exported with; null when nothing moves).
 */
function* collarMoveSteps(fit, S, near, neck, gap) {
  const C = CLOSEUP.collar, { M, weld, ring } = fit, delta = new Map();
  // The band: pushed out of the neck.
  for (let i = 0; i < M.count; i++) {
    if (weld[i] !== i) continue;
    const x = M.P[3 * i], y = M.P[3 * i + 1], z = M.P[3 * i + 2];
    if (y < neck.from || y > neck.to || Math.hypot(x - neck.axis[0], z - neck.axis[2]) > 0.11) continue;
    const [off, s] = offSkin(S, near, x, y, z);
    if (s < 0 || off >= gap) continue;
    const move = gap - off;
    delta.set(i, [S.N[3 * s] * move, 0, S.N[3 * s + 2] * move]);
  }
  yield SLICE;
  // The top edge: drawn in where it gapes, its height and its stand-off smoothed along it.
  if (ring) {
    const loop = ring.l, n = loop.length;
    const target = loop.map(i => {
      const x = M.P[3 * i], y = M.P[3 * i + 1], z = M.P[3 * i + 2], d = delta.get(i) ?? [0, 0, 0];
      const [off, s] = offSkin(S, near, x, y, z);
      if (s < 0) return [x + d[0], y, z + d[2]];
      const move = off > gap ? -Math.min(C.pull_m, (off - gap) * C.ease) : gap - off;
      return [x + S.N[3 * s] * move, y, z + S.N[3 * s + 2] * move];
    });
    const closed = loop.closed;
    for (let pass = 0; pass < C.smooth; pass++) {
      const was = target.map(t => t.slice());
      for (let k = 0; k < n; k++) {
        const a = closed ? (k - 1 + n) % n : Math.max(0, k - 1), b = closed ? (k + 1) % n : Math.min(n - 1, k + 1);
        for (let j = 0; j < 3; j++) target[k][j] = 0.5 * was[k][j] + 0.25 * (was[a][j] + was[b][j]);
      }
    }
    // Smoothing may not sink the edge back into the neck.
    loop.forEach((i, k) => {
      const t = target[k], [off, s] = offSkin(S, near, t[0], t[1], t[2]);
      if (s >= 0 && off < gap) { t[0] += S.N[3 * s] * (gap - off); t[2] += S.N[3 * s + 2] * (gap - off); }
      delta.set(i, [t[0] - M.P[3 * i], t[1] - M.P[3 * i + 1], t[2] - M.P[3 * i + 2]]);
    });
  }
  if (!delta.size) return { moved: 0, move: null };
  yield SLICE;
  // Eased over the neighbours: each vertex not moved takes `follow` of its moved neighbours' mean,
  // a ring at a time, twice.
  const nb = neighbours(M, weld);
  for (let r = 0, f = C.follow; r < 2; r++, f *= C.follow) {
    const add = new Map();
    for (const [i, d] of delta) for (const j of nb.get(i) ?? []) {
      if (delta.has(j)) continue;
      const a = add.get(j) ?? [0, 0, 0, 0]; a[0] += d[0]; a[1] += d[1]; a[2] += d[2]; a[3]++; add.set(j, a);
    }
    for (const [j, a] of add) delta.set(j, [a[0] / a[3] * f, a[1] / a[3] * f, a[2] / a[3] * f]);
  }
  yield SLICE;
  // Each move out of the bind pose, into the numbers the garment's positions are held in.
  const move = new Float32Array(M.count * 3), v = new THREE.Vector3(), back = new THREE.Matrix3().setFromMatrix4(M.R).invert();
  let moved = 0;
  for (let i = 0; i < M.count; i++) {
    const d = delta.get(weld[i]);
    if (!d) continue;
    v.set(d[0], d[1], d[2]).applyMatrix3(back).toArray(move, 3 * i);
    moved++;
  }
  return { moved, move };
}

const MOVE_VERTEX_DECLARE = 'attribute vec3 chiH08Move;\n';
const MOVE_VERTEX = '\n  transformed += chiH08Move;';
const moving = new WeakSet();
/** Lay a collar's fit on its garment: the geometry carries each vertex's move, and the garment's
 *  material adds it (once a material; a geometry without moves reads zeros and draws as before). */
function wearCollar(mesh) {
  for (const m of [mesh.material].flat()) {
    if (!m || moving.has(m)) continue;
    moving.add(m);
    chainPatch(m, `${CLOSEUP_KEY}-move`, {}, shader => {
      shader.vertexShader = MOVE_VERTEX_DECLARE + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${MOVE_VERTEX}`);
    });
  }
}
function layMove(geometry, fitted) { lay(geometry, 'chiH08Move', fitted.move ? new THREE.BufferAttribute(fitted.move, 3) : null); }

/** Ease one garment's collar onto a skin at once (the tests). Returns the number of vertices moved. */
export function easeCollar(mesh, skin, root, neck, gap = CLOSEUP.collar.gap_m) {
  const S = metric(skin, root), M = metric(mesh, root);
  const fitted = drain(collarMoveSteps(collarFit(M, neck), S, neckSkin(S, neck), neck, gap));
  layMove(mesh.geometry, fitted);
  if (fitted.moved) wearCollar(mesh);
  return fitted.moved;
}

// ------------------------------------------------------------------ the figure

function* closeupWork(scene, { hair = null, source = false } = {}, done = {}) {
  Object.assign(done, { lash: 0, cap: false, edges: [], collars: [], kept: 0, worked: 0, at: 'find' });
  let skin = null, cap = null, head = null;
  const edged = [], worn = [];
  scene.traverse(o => {
    if (!head && o.isBone && o.name === 'head') head = o;
    if (!o.isSkinnedMesh) return;
    const name = o.material?.name ?? '';
    if (/^skin($|__)/.test(name) && o.geometry.morphAttributes?.position?.length
      && (!skin || o.geometry.attributes.position.count > skin.geometry.attributes.position.count)) skin = o;
    if (/^hair($|__)/.test(name) && (!cap || o.geometry.attributes.position.count > cap.geometry.attributes.position.count)) cap = o;
    if (name === 'hair_undercoat' && (o.visible || source)) edged.push(o);
    if (/collar|shirt|bodice|garment_upper/.test(`${o.name} ${name}`)) worn.push(o);
  });
  if (!source) {
    // The summary is the rig's and the tests', not part of the figure: kept out of what a copy or
    // a digest of the figure's user data carries (it times the steps, so no two are alike).
    Object.defineProperty(scene.userData, 'chiCloseup', { value: done, enumerable: false, configurable: true, writable: true });
    // humans.js's teardown calls this hook (its sliced test copies know no new import names).
    scene.userData.chiCloseupRelease = () => releaseCloseup(scene);
  }
  if (!skin) return done;
  scene.updateMatrixWorld(true);
  // A source lays every piece it holds, shown or not, so no figure of it finds one left to lay.
  if (cap && (cap.visible || source)) edged.unshift(cap);

  // The body and its pieces in the bind pose: measured only when something is not laid yet.
  let S = null;
  const measured = new Map();
  function* body() { return S ??= yield* metricSteps(skin, scene); }
  function* measure(o) { let M = measured.get(o); if (!M) { M = yield* metricSteps(o, scene); measured.set(o, M); yield SLICE; } return M; }
  if (!source) { adopt(skin.geometry); for (const o of edged) adopt(o.geometry); for (const o of worn) adopt(o.geometry); }
  /** What a geometry's record holds under `name`, worked out (in steps) by its first wearer. */
  function* first(geometry, name, work) {
    const record = of(geometry);
    if (record[name] !== undefined) { done.kept++; return record[name]; }
    const v = yield* work();
    record[name] = v;
    done.worked++;
    yield SLICE;
    return v;
  }

  // The lids.
  done.at = 'lids';
  const lids = yield* first(skin.geometry, 'lids', function* () {
    yield* body(); yield SLICE;
    const baked = yield* bakeLidSteps(skin, scene, S);
    lay(skin.geometry, 'chiH08', new THREE.BufferAttribute(baked.data, 2, true));
    return { lash: baked.lash };
  });
  done.lash = lids.lash;
  if (!source) patchSkinMaterial(skin.material);

  // The cap under the cards, in the cards' colour (the person's own, on their own clone of it)...
  done.at = 'cap';
  const cardColour = hair?.mesh?.material?.color ?? hair?.face?.material?.color ?? null;
  const colour = cardColour ? [cardColour.r, cardColour.g, cardColour.b] : null;
  // A short cap already takes the person's palette at every level (human-scalp-coverage.js), and a
  // cap under grown cards their roots' colour (human-hair.js CARDS.cap_root, T-4297).
  if (!source && cap && hair?.mesh && colour && !cap.userData.chiScalpCoverage && !cap.userData.chiCapSolid) done.cap = !!cohereCap(cap, colour);
  // ...its cut outline broken into strand ends, and a fringe's undercoat in the cards' colour.
  for (const o of edged) {
    const fringe = o !== cap;
    if (!source && fringe && colour) ownMaterial(o).color.setRGB(...colour.map(c => c * CLOSEUP.edge.undercoat), THREE.LinearSRGBColorSpace);
    const edge = yield* first(o.geometry, 'edge', function* () {
      yield* body();
      const M = yield* measure(o), cover = yield* capCoverSteps(S, M, { full: !fringe });
      yield SLICE;
      const band = yield* edgeBandSteps(M, S, cover, fringe);
      lay(o.geometry, 'chiH08Edge', band?.band ? new THREE.BufferAttribute(band.data, 4, true) : null);
      return { band: band?.band ?? 0 };
    });
    if (edge.band) { if (!source) wearEdge(o, restMatrix(o, scene)); done.edges.push({ mesh: o.name, band: edge.band }); }
  }
  yield SLICE;

  // Collars: the neck's band, from the head bone down 25 cm.
  done.at = 'collars';
  if (head && worn.length) {
    const at = new THREE.Vector3(), inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
    head.getWorldPosition(at).applyMatrix4(inv);
    const neck = { axis: [at.x, at.y, at.z], from: at.y - 0.25, to: at.y + 0.02 };
    let near = null;
    const fits = new Map();
    function* skinNear() { yield* body(); if (!near) { near = neckSkin(S, neck); yield SLICE; } return near; }
    function* fitOf(o) { let f = fits.get(o); if (!f) { f = collarFit(yield* measure(o), neck); fits.set(o, f); yield SLICE; } return f; }
    const pieces = [];
    for (const o of worn) {
      if (o === skin) continue;
      const stand = yield* first(o.geometry, 'stand', function* () {
        const skinAt = yield* skinNear();
        const stood = standoff(yield* fitOf(o), S, skinAt);
        if (stood === null) lay(o.geometry, 'chiH08Move', null);   // none of its source's, either
        return { at: stood };
      });
      if (stand.at !== null) pieces.push({ o, at: stand.at });
    }
    // Innermost first: each layer stands CLOSEUP.collar.layer_m further off than the one under it.
    pieces.sort((a, b) => a.at - b.at);
    for (let k = 0; k < pieces.length; k++) {
      const { o } = pieces[k];
      const fitted = yield* first(o.geometry, 'collar', function* () {
        const skinAt = yield* skinNear();
        const move = yield* collarMoveSteps(yield* fitOf(o), S, skinAt, neck, CLOSEUP.collar.gap_m + k * CLOSEUP.collar.layer_m);
        layMove(o.geometry, move);
        return { moved: move.moved, layer: k };
      });
      if (fitted.moved) { if (!source) wearCollar(o); done.collars.push({ mesh: o.name, moved: fitted.moved, layer: fitted.layer }); }
    }
  }
  done.at = 'done';
  return done;
}

/**
 * Dress a figure's near level (closeupLevel said yes): after its hair, hat and cloth, before its
 * eyes are fitted. In steps: each yields human-build-steps.js SLICE, and the last returns a
 * summary of what the figure wears (for the rig and the tests), with the time the steps took
 * (`ms`), the longest of them (`longest_ms`, in `longest_at`) and how many pieces of it this
 * figure worked out (`worked`) or found laid on its body already (`kept`).
 * globalThis.CHICAGO_CLOSEUP_LOG, for tools, adds every step's time (`log`).
 */
export function* closeupSteps(scene, options) {
  const done = {}, steps = closeupWork(scene, options, done);
  let ms = 0, longest = 0, count = 0, at = '';
  const log = globalThis.CHICAGO_CLOSEUP_LOG ? [] : null;
  for (;;) {
    const was = done.at ?? 'find', t = now(), r = steps.next(), took = now() - t;
    ms += took; count++;
    if (took > longest) { longest = took; at = was; }
    log?.push(`${was} ${took.toFixed(1)}`);
    if (r.done) return Object.assign(r.value, { ms: Math.round(ms * 10) / 10, longest_ms: Math.round(longest * 10) / 10, longest_at: at, steps: count, ...(log ? { log } : {}) });
    yield r.value;
  }
}
/** The same at once (a caller with no build queue). */
export function refineCloseup(scene, options) { return drain(closeupSteps(scene, options)); }

/**
 * T-4455: a figure never writes the parse it is cloned from, and what it finds there never
 * depends on who was built before it. So the pieces that lie on a parse's own geometry (its
 * lids, its cap's edge, its collars' ease) are laid when the parse is readied, from the parse
 * alone: every piece it holds, shown or not, in the same steps and with the same summary as a
 * figure's, touching no material and no node. humans.js runs it as a near level's first step on
 * a parse, beside human-skin.js readyFigureSource. A figure of it then finds them laid; only a
 * geometry of the figure's own (a varied body's, a fringe's undercoat) is worked out by it.
 */
const readied = new WeakSet();
export const closeupSourceReady = root => readied.has(root);
export function* closeupSourceSteps(root) {
  if (readied.has(root)) return null;
  readied.add(root);
  return yield* closeupSteps(root, { source: true });
}
/** The same at once; false if the parse was readied already. */
export function readyCloseupSource(root) { return readied.has(root) ? false : (drain(closeupSourceSteps(root)), true); }

/** Give back a figure's own material clones (humans.js teardown, by the hook). What is laid on
 *  its body's geometries stays with them, for the next figure of that body. */
export function releaseCloseup(scene) {
  if (!scene?.userData?.chiCloseup) return;
  // Put each mesh back on its own material first, so the rest of the teardown sees what it built.
  const mine = new Set();
  scene.traverse(o => {
    const m = o.isMesh ? o.material : null;
    if (m && owned.has(m)) { o.material = owned.get(m); mine.add(m); }
  });
  for (const m of mine) m.dispose();
  delete scene.userData.chiCloseup;
  delete scene.userData.chiCloseupRelease;
}
