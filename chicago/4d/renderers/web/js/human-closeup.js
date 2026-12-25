// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4294 (People H08): one close-up head and outfit that hold together, behind a switch.
 *
 * The 15 December audit's full-detail portraits showed hard hair edges, low eye contrast and
 * angular costume seams. Each had an owner downstream (H09 profile, H12 eyes, H16 hairlines,
 * H22 collars); H08 owns the paired prototype that proves the pieces can be put on one person
 * at once and still read as that person. This is that prototype, for John J. Glessner and Mary
 * Reynolds (the Glessners' house maid, 1904), opt in by address:
 *
 *     ?closeup=h08
 *
 * Off by default: until the owner's blind review prefers it, a visitor sees exactly what they
 * saw before. On, it changes only the near levels (CLOSEUP.lods) of the two bodies in
 * CLOSEUP.assets, and only on their own geometry wrappers and material clones:
 *
 *  - Eyes. A lash line along each upper lid's margin and a fainter one along the lower, and the
 *    shade of the socket between the lid and the brow, baked per vertex from the skin's own lid
 *    edges (human-skin.js lidEdges) in the bind pose, so the line rides the lid when it blinks.
 *  - Hair roots. Skin within about a centimetre of where hair grows (the cap, and the roots of
 *    the face's brows, lashes and moustache) takes a speckle of the hair's own colour, so a
 *    hairline, a parting at the nape and a moustache grow out of the skin with no cut edge.
 *  - The cap under the cards. A cap whose stock texture is lighter or redder than the person's
 *    own hair (Mary's bun) is tinted to the cards' colour, so the cards no longer read as dark
 *    bars laid on a paler shell.
 *  - Collars. The top edge of a collar (John's standing collar, Mary's white collar) is eased to
 *    stand a set gap off the neck all round, and its height smoothed along the edge, so no neck
 *    shows through a gap and no saw-tooth shows against it.
 *
 * Eye and skin materials are shared between figures of one body, so nothing per figure goes in a
 * material's uniforms: the bake is a vertex attribute on the figure's own geometry wrapper, and
 * the tint is the body's (both bodies are worn by one person each). Every value is a
 * reconstructed rendering choice (docs/LIBERTIES.md L-closeup-h08-4294), not a likeness claim.
 */
import * as THREE from 'three';
import { restMatrix, headFrame, lidEdges, chainPatch } from './human-skin.js';

export const CLOSEUP_MODES = Object.freeze(['today', 'h08']);
export const CLOSEUP_KEY = 'closeup-h08-v1';

/** The candidate's values. Distances in centimetres unless named otherwise. */
export const CLOSEUP = Object.freeze({
  assets: Object.freeze(['glessner_john_j_1904', 'reynolds_mary_1904_maid']),
  lods: Object.freeze([0, 1]),
  // The upper lid's lash line: full within `core` of the margin, gone by `reach`; the lower's
  // the same at `lower` of its strength. The socket's shade from `socket_from` to `socket_to`
  // above the upper margin, toward the brow.
  lash: Object.freeze({ core: 0.05, reach: 0.32, lower: 0.4, lower_reach: 0.18, dark: 0.62 }),
  socket: Object.freeze({ from: 0.15, to: 1.25, inner: 0.9, tint: Object.freeze([0.82, 0.76, 0.78]), strength: 0.55 }),
  // Hair roots: skin within `near` of a root is full, gone by `far`; `strength` of the way to
  // the root colour (the hair's own darkened by `shade`), broken by a speckle. Scalp a cap stands
  // over goes `under` of the way: seen through a thinned outline it is hair, not a bald patch.
  roots: Object.freeze({ near: 0.1, far: 0.6, strength: 0.6, under: 0.95, soften: 1.2, shade: 0.6, toward: 0.7, speckle_per_m: 1400 }),
  // A cap whose mean colour differs from the cards' by more than `tolerance` (relative luminance)
  // is multiplied toward them, by at most `most` either way.
  cap: Object.freeze({ tolerance: 0.12, most: 2.5 }),
  // A cap's cut outline breaks into strand ends over `reach_cm` in from its open edge; the strands
  // are `along_per_m` long and `across_per_m` fine (noise cells a metre). A fringe undercoat takes
  // `undercoat` of the cards' colour. A cap's outline thins to `thin` at most: it never recedes.
  // A fringe's undercoat (a loose hull under a hat) is cut back fully over `fringe_reach_cm`.
  edge: Object.freeze({ bare_cm: 0.8, over_cm: 1.0, lift_cm: 6, scalp_cm: 1.2, square_cm: 0.5, reach_cm: 0.8, thin: 0.35, fringe_reach_cm: 1.4, across_per_m: 900, along_per_m: 90, undercoat: 0.82 }),
  // The collar's top edge stands `gap_m` off the neck; `ease` of the way there; its height smoothed
  // over `smooth` passes of half its neighbours'; the row below takes `follow` of the move.
  collar: Object.freeze({ gap_m: 0.004, layer_m: 0.002, ease: 0.85, pull_m: 0.006, smooth: 4, follow: 0.5, reach_m: 0.05 }),
});

const chosen = { closeup: null };
/** The mode a page asks for: `h08` only by `?closeup=h08`. */
export function resolveCloseupMode(search) {
  try {
    const params = search instanceof URLSearchParams ? search : new URLSearchParams(search ?? '');
    return params.get('closeup') === 'h08' ? 'h08' : 'today';
  } catch { return 'today'; }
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
/** Whether this body at this level takes the candidate. */
export function closeupCandidate(assetId, lod) {
  return closeupMode() === 'h08' && CLOSEUP.assets.includes(assetId) && CLOSEUP.lods.includes(lod);
}

// ------------------------------------------------------------------ geometry helpers

/** A geometry that shares every attribute of `g` (so the shared source and its GPU buffers stay
 *  the source's), with room for attributes of its own. */
function wrap(g) {
  const w = new THREE.BufferGeometry();
  w.setIndex(g.index);
  for (const [k, a] of Object.entries(g.attributes)) w.setAttribute(k, a);
  w.morphAttributes = g.morphAttributes;
  w.morphTargetsRelative = g.morphTargetsRelative;
  for (const gr of g.groups) w.addGroup(gr.start, gr.count, gr.materialIndex);
  w.boundingBox = g.boundingBox; w.boundingSphere = g.boundingSphere;
  w.userData = { ...g.userData, chiCloseupOwn: [], chiCloseupFrom: g };
  w.name = g.name;
  return w;
}
/** Free only what the wrapper owns: the shared attributes and index go back untouched. */
function unwrap(w) {
  const own = new Set(w.userData.chiCloseupOwn ?? []);
  for (const k of Object.keys(w.attributes)) if (!own.has(k)) w.deleteAttribute(k);
  w.index = null;
  w.morphAttributes = {};
  w.dispose();
}

export function metric(mesh, root) {
  const g = mesh.geometry, p = g.attributes.position, R = restMatrix(mesh, root);
  const n = g.attributes.normal, Rn = new THREE.Matrix3().getNormalMatrix(R);
  const P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(R).toArray(P, 3 * i);
    if (n) v.fromBufferAttribute(n, i).applyMatrix3(Rn).normalize().toArray(N, 3 * i);
  }
  const index = g.index ? g.index.array : Uint32Array.from({ length: p.count }, (_, i) => i);
  return { P, N, index, count: p.count, R };
}

/** Nearest of a set of points, by a grid of `cell` metres; returns [index, distance m]. */
function nearest(P, cell = 0.01) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  for (let i = 0; i < P.length / 3; i++) {
    const k = key(Math.floor(P[3 * i] / cell), Math.floor(P[3 * i + 1] / cell), Math.floor(P[3 * i + 2] / cell));
    let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(i);
  }
  return (x, y, z, rings = 2) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let best = -1, bd = Infinity;
    for (let i = -rings; i <= rings; i++) for (let j = -rings; j <= rings; j++) for (let k = -rings; k <= rings; k++) {
      for (const vi of cells.get(key(cx + i, cy + j, cz + k)) ?? []) {
        const dx = P[3 * vi] - x, dy = P[3 * vi + 1] - y, dz = P[3 * vi + 2] - z, d = dx * dx + dy * dy + dz * dz;
        if (d < bd) { bd = d; best = vi; }
      }
    }
    return [best, Math.sqrt(bd)];
  };
}

/** Distance from point q to segment ab (all arrays of 3), in their units. */
function segDist(q, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * abx + (q[1] - a[1]) * aby + (q[2] - a[2]) * abz) / Math.max(1e-12, abx * abx + aby * aby + abz * abz)));
  return Math.hypot(q[0] - a[0] - t * abx, q[1] - a[1] - t * aby, q[2] - a[2] - t * abz);
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ the skin's bake

/**
 * Per skin vertex: (lash line, socket shade, hair root nearness), each 0..1; the root channel
 * runs on to 2 on scalp a cap stands over. `roots` is a flat
 * array of root points in the same metric frame as the skin's bind pose; skin a cap covers
 * (`cover`, capCover) is a root itself, unless `grows` is false (a fringe's undercoat under a hat
 * hangs over the ears and cheeks, where no hair grows).
 */
export function bakeCloseup(skin, root, roots, S = metric(skin, root), cover = null, { grows = true } = {}) {
  const f = headFrame(skin, root);
  const out = new Float32Array(S.count * 3);
  if (f) {
    const edges = lidEdges({ P: S.P, index: S.index, count: S.count }, f);
    const up = edges.filter(e => e.upper), down = edges.filter(e => !e.upper);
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
      for (const e of up) if (e.side === s) du = Math.min(du, segDist(q, e.la, e.lb));
      for (const e of down) if (e.side === s) dl = Math.min(dl, segDist(q, e.la, e.lb));
      const lash = Math.max(1 - smooth(L.core, L.reach, du), L.lower * (1 - smooth(L.core, L.lower_reach, dl)));
      // The socket: above the upper margin toward the brow, and round the inner corner.
      const above = du < dl ? 1 : 0;
      let socket = above * smooth(0, K.from, du) * (1 - smooth(K.from, K.to, du));
      if (inner[s]) socket = Math.max(socket, 0.7 * (1 - smooth(0.15, K.inner, Math.hypot(q[0] - inner[s][0] + s * 0.25, q[1] - inner[s][1], q[2] - inner[s][2]))));
      out[3 * i] = lash; out[3 * i + 1] = socket;
    }
  }
  const all = [...(roots ?? [])];
  if (cover && grows) for (let i = 0; i < S.count; i++) if (cover[i] === 1 || cover[i] === 2) all.push(S.P[3 * i], S.P[3 * i + 1], S.P[3 * i + 2]);
  if (all.length) {
    const near = nearest(all, 0.01), R = CLOSEUP.roots;
    for (let i = 0; i < S.count; i++) {
      const [, d] = near(S.P[3 * i], S.P[3 * i + 1], S.P[3 * i + 2], 2);
      out[3 * i + 2] = 1 - smooth(R.near / 100, R.far / 100, d);
    }
    // Scalp a cap lies on is hair seen between its strands, never bare skin: 1..2 says so. The
    // share of scalp among the skin within `soften` of a vertex, so the line it draws is the
    // hairline's and not the skin mesh's triangles.
    if (cover) {
      const K = [], r2 = (R.soften / 100) ** 2;
      for (let i = 0; i < S.count; i++) if (cover[i] !== 255) K.push(i);
      for (const i of K) {
        if (cover[i] !== 1 && cover[i] !== 2) continue;
        let w = 0, scalp = 0;
        for (const j of K) {
          const dx = S.P[3 * j] - S.P[3 * i], dy = S.P[3 * j + 1] - S.P[3 * i + 1], dz = S.P[3 * j + 2] - S.P[3 * i + 2], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= r2) continue;
          const k = 1 - d2 / r2;
          w += k; if (cover[j] === 2) scalp += k;
        }
        const under = smooth(0.45, 0.9, w ? scalp / w : 0);
        if (under > 0) out[3 * i + 2] = 1 + under;
      }
    }
  }
  return out;
}

const SKIN_VERTEX_DECLARE = 'attribute vec3 chiH08;\nvarying vec3 vChiH08;\n';
const SKIN_VERTEX = '\n  vChiH08 = chiH08;';
const SKIN_FRAGMENT_DECLARE = 'varying vec3 vChiH08;\nuniform vec4 chiH08;\nuniform vec3 chiH08Root;\nuniform vec3 chiH08Socket;\n';
// After human-skin.js's colour (it defines chiSkinNoise, vChiSkinP and chiLikeHair before this).
const SKIN_FRAGMENT = `
  {
    vec3 h = vChiH08;
    float cmPix = length( fwidth( vChiSkinP ) ) * 100.0;
    // A line thinner than a pixel keeps its mean, not its edge (no shimmer at 3 m).
    float lash = h.x * mix( 1.0, 0.7, smoothstep( 0.03, 0.12, cmPix ) );
    diffuseColor.rgb *= 1.0 - chiH08.x * lash;
    diffuseColor.rgb *= mix( vec3( 1.0 ), chiH08Socket, chiH08.y * h.y );
    float speck = smoothstep( 0.35, 0.75, chiSkinNoise( vChiSkinP * chiH08.w ) );
    speck = mix( speck, 0.5, smoothstep( 0.02, 0.08, cmPix ) );
    // Both fall off fast from the hair: a wide fall reads as the hair's shadow on the face.
    float under = smoothstep( 0.45, 1.0, clamp( h.z - 1.0, 0.0, 1.0 ) ) * ( 0.9 + 0.1 * speck );
    float grown = min( h.z, 1.0 ); grown *= grown * grown;
    float r = max( grown * chiH08.z * ( 0.6 + 0.4 * speck ), under * ${CLOSEUP.roots.under.toFixed(2)} ) * ( 1.0 - chiLikeHair );
    diffuseColor.rgb = mix( diffuseColor.rgb, mix( diffuseColor.rgb * ${CLOSEUP.roots.shade.toFixed(2)}, chiH08Root, ${CLOSEUP.roots.toward.toFixed(2)} ), r );
  }
`;

const chained = new WeakMap();
/** Chain the bake's shading onto the body's own skin material (once; the figure's geometry
 *  carries the bake, so another wearer of the material without it draws as before). */
function patchSkinMaterial(m, rootColour) {
  const had = chained.get(m);
  if (had) { had.chiH08Root.value.set(...rootColour); return m; }
  const L = CLOSEUP.lash, K = CLOSEUP.socket, R = CLOSEUP.roots;
  const uniforms = {
    chiH08: { value: new THREE.Vector4(L.dark, K.strength, R.strength, R.speckle_per_m) },
    chiH08Root: { value: new THREE.Vector3(...rootColour) },
    chiH08Socket: { value: new THREE.Vector3(...K.tint) },
  };
  chained.set(m, uniforms);
  chainPatch(m, CLOSEUP_KEY, uniforms, shader => {
    if (!shader.fragmentShader.includes('chiSkinNoise')) return;   // not a patched skin: leave it
    shader.vertexShader = SKIN_VERTEX_DECLARE + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${SKIN_VERTEX}`);
    shader.fragmentShader = SKIN_FRAGMENT_DECLARE + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `${SKIN_FRAGMENT}#include <roughnessmap_fragment>`);
  });
  return m;
}

// ------------------------------------------------------------------ hair

function cardRoots(mesh) {
  const g = mesh?.geometry, p = g?.attributes.position, c = g?.attributes.chiCard;
  if (!p || !c) return [];
  const out = [];
  for (let i = 0; i < p.count; i++) if (c.getY(i) < 0.05) out.push(p.getX(i), p.getY(i), p.getZ(i));
  return out;
}

function meanColour(material) {
  const image = material?.map?.image;
  if (!image || typeof document === 'undefined') return null;
  try {
    const S = 32, canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(S, S) : document.createElement('canvas');
    canvas.width = canvas.height = S;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, S, S);
    const d = ctx.getImageData(0, 0, S, S).data, lin = x => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    let r = 0, g = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a < 0.5) continue; r += lin(d[i]) * a; g += lin(d[i + 1]) * a; b += lin(d[i + 2]) * a; w += a; }
    if (!w) return null;
    const c = material.color;
    return [r / w * c.r, g / w * c.g, b / w * c.b];
  } catch { return null; }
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
  m.userData = { ...was.userData, chiCloseupOwned: true, chiCloseupWas: was };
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

/**
 * Which skin vertices a cap covers: within `bare_cm` of it, or with the cap's surface standing over
 * them along their normal (within `over_cm` aside, up to `lift_cm` out), however far a full cap
 * stands off the scalp. 2 scalp (covered, the cap within `scalp_cm`), 1 covered further off or
 * beside the cap (within `bare_cm`), 0 bare but near the cap (within 6 cm), 255 far from it.
 * `full: false` is for a fringe's undercoat: a loose hull under a hat, read by its vertices alone
 * and never as scalp (its wide triangles pass over the ears and cheeks).
 */
/** Points over a cap's surface no further apart than `step` m: its vertices, and the insides of
 *  triangles wider than that (a cap of long strips has few vertices, and skin under the middle of
 *  a strip is as covered as skin under its corners). */
function capSamples(C, step = 0.006) {
  const out = Array.from(C.P), ix = C.index;
  if (!ix) return out;
  for (let t = 0; t + 2 < ix.length; t += 3) {
    const a = 3 * ix[t], b = 3 * ix[t + 1], c = 3 * ix[t + 2];
    const ab = Math.hypot(C.P[b] - C.P[a], C.P[b + 1] - C.P[a + 1], C.P[b + 2] - C.P[a + 2]);
    const ac = Math.hypot(C.P[c] - C.P[a], C.P[c + 1] - C.P[a + 1], C.P[c + 2] - C.P[a + 2]);
    const bc = Math.hypot(C.P[c] - C.P[b], C.P[c + 1] - C.P[b + 1], C.P[c + 2] - C.P[b + 2]);
    const n = Math.min(24, Math.ceil(Math.max(ab, ac, bc) / step));
    if (n < 2) continue;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      if ((i === 0 && j === 0) || (i === n && j === 0) || (i === 0 && j === n)) continue;
      const u = i / n, v = j / n, w = 1 - u - v;
      out.push(w * C.P[a] + u * C.P[b] + v * C.P[c], w * C.P[a + 1] + u * C.P[b + 1] + v * C.P[c + 1], w * C.P[a + 2] + u * C.P[b + 2] + v * C.P[c + 2]);
    }
  }
  return out;
}

export function capCover(S, C, { full = true } = {}) {
  const E = CLOSEUP.edge, out = new Uint8Array(S.count).fill(255);
  let lo = Infinity;
  for (let i = 1; i < C.P.length; i += 3) lo = Math.min(lo, C.P[i]);
  const onCap = nearest(full ? capSamples(C) : C.P, 0.01), aside = E.over_cm / 100, lift = E.lift_cm / 100, stride = aside * 0.6;
  for (let i = 0; i < S.count; i++) {
    const x = S.P[3 * i], y = S.P[3 * i + 1], z = S.P[3 * i + 2];
    if (y < lo - 0.03) continue;
    const [, d] = onCap(x, y, z, 3);
    if (d > 0.06) continue;
    const nx = S.N[3 * i], ny = S.N[3 * i + 1], nz = S.N[3 * i + 2];
    let covered = 0, square = 0;
    // Walk out along the normal: the cap stands over this skin if its surface passes within
    // `over_cm` of that line anywhere up to `lift_cm` out, and squarely over it within `square_cm`.
    for (let t = stride * 0.5; t <= lift && !square; t += stride) {
      const near = onCap(x + nx * t, y + ny * t, z + nz * t, 1)[1];
      if (near < aside) covered = 1;
      if (near < E.square_cm / 100) square = 1;
    }
    // Scalp only where the cap lies close and squarely on it (its tint must end inside the cap's
    // outline, or it reads as the hair's shadow on the brow): skin a full cap merely overhangs (a temple
    // under a pompadour) is seen from the front, and stays skin.
    out[i] = covered ? (full && square && d < E.scalp_cm / 100 ? 2 : 1) : (d < E.bare_cm / 100 ? 1 : 0);
  }
  return out;
}

/**
 * Break a cap's (or a fringe undercoat's) cut outline into strand ends: each vertex's nearness to
 * the bare skin beside it (CLOSEUP.edge) is a vertex attribute, and the material's alpha
 * test keeps only the strands that reach that far. Returns the number of vertices in the band.
 */
export function breakCapEdge(mesh, root, S, cover, { fringe = false } = {}) {
  const E = CLOSEUP.edge, thin = fringe ? 1 : E.thin, reach = fringe ? E.fringe_reach_cm : E.reach_cm, M = metric(mesh, root), B = [];
  // The hairline is where the cap meets skin it does not cover (not the cap's own open edges: a
  // layered cap is all strips, and breaking them would open it onto the scalp).
  for (let i = 0; i < S.count; i++) if (cover[i] === 0) B.push(S.P[3 * i], S.P[3 * i + 1], S.P[3 * i + 2]);
  if (!B.length) return 0;
  const near = nearest(B, 0.01), edge = new Float32Array(M.count * 4);
  let band = 0;
  for (let i = 0; i < M.count; i++) {
    const x = M.P[3 * i], y = M.P[3 * i + 1], z = M.P[3 * i + 2], [b, d] = near(x, y, z, 2);
    const e = thin * (1 - smooth(E.bare_cm / 100, (E.bare_cm + reach) / 100, d));
    edge[4 * i + 1] = 1;   // down, where no bare skin is near
    if (b >= 0 && d > 1e-5) {
      const dx = (B[3 * b] - x) / d, dy = (B[3 * b + 1] - y) / d, dz = (B[3 * b + 2] - z) / d;
      edge[4 * i] = dx * dx; edge[4 * i + 1] = dy * dy; edge[4 * i + 2] = dz * dz;
    }
    edge[4 * i + 3] = e;
    if (e > 0.02) band++;
  }
  const g = wrap(mesh.geometry);
  g.setAttribute('chiH08Edge', new THREE.Float32BufferAttribute(edge, 4));
  g.userData.chiCloseupOwn.push('chiH08Edge');
  mesh.geometry = g;
  let m = mesh.material;
  if (!m.userData?.chiCloseupOwned) {
    const was = m; m = was.clone();
    m.onBeforeCompile = was.onBeforeCompile; m.customProgramCacheKey = was.customProgramCacheKey;
    m.userData = { ...was.userData, chiCloseupOwned: true, chiCloseupWas: was };
    mesh.material = m;
  }
  if (!(m.alphaTest > 0)) m.alphaTest = 0.5;
  m.alphaToCoverage = true;
  chainPatch(m, `${CLOSEUP_KEY}-edge`, {
    chiH08Rest: { value: M.R.clone() },
    chiH08Strand: { value: new THREE.Vector2(E.across_per_m, E.along_per_m) },
  }, shader => {
    shader.vertexShader = EDGE_VERTEX_DECLARE + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${EDGE_VERTEX}`);
    shader.fragmentShader = EDGE_FRAGMENT_DECLARE + shader.fragmentShader.replace('#include <alphatest_fragment>', `${EDGE_FRAGMENT}#include <alphatest_fragment>`);
  });
  return band;
}

// ------------------------------------------------------------------ collars

/** The open boundary loops of a mesh, welded by position (a UV seam is not an edge). */
export function boundaryLoops(M) {
  const key = i => `${Math.round(M.P[3 * i] * 1e4)},${Math.round(M.P[3 * i + 1] * 1e4)},${Math.round(M.P[3 * i + 2] * 1e4)}`;
  const weld = new Int32Array(M.count), first = new Map();
  for (let i = 0; i < M.count; i++) { const k = key(i); if (!first.has(k)) first.set(k, i); weld[i] = first.get(k); }
  const uses = new Map(), I = M.index;
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[I[t + k]], b = weld[I[t + (k + 1) % 3]];
    if (a === b) continue;
    const e = a < b ? `${a}_${b}` : `${b}_${a}`;
    uses.set(e, (uses.get(e) ?? 0) + 1);
  }
  const next = new Map();
  for (const [e, c] of uses) {
    if (c !== 1) continue;
    const [a, b] = e.split('_').map(Number);
    (next.get(a) ?? next.set(a, []).get(a)).push(b);
    (next.get(b) ?? next.set(b, []).get(b)).push(a);
  }
  const seen = new Set(), loops = [];
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const loop = [s]; seen.add(s);
    let prev = -1, cur = s;
    for (;;) {
      const n = (next.get(cur) ?? []).find(x => x !== prev && !seen.has(x));
      if (n === undefined) break;
      loop.push(n); seen.add(n); prev = cur; cur = n;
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

/** Signed offset of a point off the skin along the nearest skin vertex's normal; [offset, skin index]. */
function offSkin(S, near, x, y, z) {
  const [s, d] = near(x, y, z, 3);
  if (s < 0 || d > CLOSEUP.collar.reach_m) return [Infinity, -1];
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

/** Where a garment's neck edge stands off the skin now (its median), for layering. */
export function collarStandoff(mesh, skin, root, neck) {
  const M = metric(mesh, root), S = metric(skin, root), { loops } = boundaryLoops(M), ring = neckLoop(M, loops, neck);
  if (!ring) return null;
  const near = nearest(S.P, 0.01);
  const offs = ring.l.map(i => offSkin(S, near, M.P[3 * i], M.P[3 * i + 1], M.P[3 * i + 2])[0]).filter(Number.isFinite).sort((a, b) => a - b);
  return offs.length ? offs[offs.length >> 1] : null;
}

/**
 * Ease a collar onto the neck: every vertex of the garment in the neck's band that lies closer
 * to the skin than `gap` (or inside it) is pushed out to it along the skin's normal; the top edge
 * itself is drawn in to `gap` where it stands off further (by at most `pull_m`), and its height
 * smoothed along the edge; the moves are then eased over the garment's own neighbours so no
 * crease is left. Welded copies of a vertex move alike. Returns the number of vertices moved.
 */
export function easeCollar(mesh, skin, root, neck, gap = CLOSEUP.collar.gap_m) {
  const C = CLOSEUP.collar, M = metric(mesh, root), S = metric(skin, root);
  const { loops, weld } = boundaryLoops(M), ring = neckLoop(M, loops, neck);
  const near = nearest(S.P, 0.01), delta = new Map();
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
  if (!delta.size) return 0;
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
  const g = wrap(mesh.geometry), src = g.attributes.position;
  const pos = new THREE.Float32BufferAttribute(new Float32Array(src.count * 3), 3);
  const v = new THREE.Vector3(), back = M.R.clone().invert();
  let moved = 0;
  for (let i = 0; i < src.count; i++) {
    const d = delta.get(weld[i]);
    v.fromArray(M.P, 3 * i);
    if (d) { v.x += d[0]; v.y += d[1]; v.z += d[2]; moved++; }
    v.applyMatrix4(back);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('position', pos);
  g.userData.chiCloseupOwn.push('position');
  mesh.geometry = g;
  return moved;
}

// ------------------------------------------------------------------ the figure

/**
 * Dress a candidate figure (closeupCandidate said yes): after its hair, hat and cloth, before its
 * eyes are fitted. Returns a summary of what changed (for the rig and the tests).
 */
export function refineCloseup(scene, { hair = null } = {}) {
  const done = { lash: 0, roots: 0, cap: false, collars: [] };
  let skin = null, cap = null, head = null;
  scene.traverse(o => {
    if (o.isSkinnedMesh && /^skin($|__)/.test(o.material?.name ?? '') && o.geometry.morphAttributes?.position?.length
      && (!skin || o.geometry.attributes.position.count > skin.geometry.attributes.position.count)) skin = o;
    if (o.isSkinnedMesh && /^hair($|__)/.test(o.material?.name ?? '') && (!cap || o.geometry.attributes.position.count > cap.geometry.attributes.position.count)) cap = o;
    if (!head && o.isBone && o.name === 'head') head = o;
  });
  if (!skin) return done;
  scene.updateMatrixWorld(true);
  // Where hair grows: the skin a cap (shown, or a fringe's undercoat) covers, and the roots of the
  // face's cards.
  const S = metric(skin, scene);
  let over = null;
  scene.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'hair_undercoat') over = o; });
  const covering = cap?.visible ? cap : over ?? cap;
  const cover = covering ? capCover(S, metric(covering, scene), { full: covering === cap }) : null;
  const roots = cardRoots(hair?.face);
  const cardColour = hair?.mesh?.material?.color ?? hair?.face?.material?.color ?? null;
  const colour = cardColour ? [cardColour.r, cardColour.g, cardColour.b] : [0.06, 0.045, 0.035];
  const bake = bakeCloseup(skin, scene, roots, S, cover, { grows: covering === cap });
  for (let i = 0; i < bake.length; i += 3) { if (bake[i] > 0.05) done.lash++; if (bake[i + 2] > 0.05) done.roots++; }
  const g = wrap(skin.geometry);
  g.setAttribute('chiH08', new THREE.Float32BufferAttribute(bake, 3));
  g.userData.chiCloseupOwn.push('chiH08');
  skin.geometry = g;
  patchSkinMaterial(skin.material, colour);
  // The cap under the cards, in the cards' colour.
  if (cap && hair?.mesh && cardColour) done.cap = !!cohereCap(cap, colour);
  // ...its cut outline broken into strand ends, and a fringe's undercoat in the cards' colour.
  done.edges = [];
  scene.traverse(o => {
    if (!o.isSkinnedMesh || !o.visible) return;
    const name = o.material?.name ?? '';
    if (o !== cap && name !== 'hair_undercoat') return;
    if (name === 'hair_undercoat' && cardColour) o.material.color.setRGB(...colour.map(c => c * CLOSEUP.edge.undercoat), THREE.LinearSRGBColorSpace);
    const band = breakCapEdge(o, scene, S, o === covering ? cover : capCover(S, metric(o, scene), { full: o === cap }), { fringe: o !== cap });
    if (band) done.edges.push({ mesh: o.name, band });
  });
  // Collars: the neck's band, from the head bone down 25 cm.
  if (head) {
    const at = new THREE.Vector3(), inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
    head.getWorldPosition(at).applyMatrix4(inv);
    const neck = { axis: [at.x, at.y, at.z], from: at.y - 0.25, to: at.y + 0.02 };
    const pieces = [];
    scene.traverse(o => {
      if (!o.isSkinnedMesh || o === skin) return;
      const name = `${o.name} ${o.material?.name ?? ''}`;
      if (!/collar|shirt|bodice|garment_upper/.test(name)) return;
      const at = collarStandoff(o, skin, scene, neck);
      if (at !== null) pieces.push({ o, at });
    });
    // Innermost first: each layer stands CLOSEUP.collar.layer_m further off than the one under it.
    pieces.sort((a, b) => a.at - b.at).forEach(({ o }, k) => {
      const moved = easeCollar(o, skin, scene, neck, CLOSEUP.collar.gap_m + k * CLOSEUP.collar.layer_m);
      if (moved) done.collars.push({ mesh: o.name, moved, layer: k });
    });
  }
  scene.userData.chiCloseup = done;
  // humans.js's teardown calls this hook (its sliced test copies know no new import names).
  scene.userData.chiCloseupRelease = () => releaseCloseup(scene);
  return done;
}

/** Free a candidate figure's own wrappers and material clones (humans.js teardown, by the hook). */
export function releaseCloseup(scene) {
  if (!scene?.userData?.chiCloseup) return;
  // Put each mesh back on its own geometry and material first, so the rest of the
  // teardown (photo-eye and private-variation disposal) sees what it built.
  const owned = new Set();
  scene.traverse(o => {
    if (!o.isMesh) return;
    const w = o.geometry, from = w?.userData?.chiCloseupFrom;
    if (from) { o.geometry = from; unwrap(w); }
    const m = o.material;
    if (m?.userData?.chiCloseupOwned) { o.material = m.userData.chiCloseupWas ?? m; owned.add(m); }
  });
  for (const m of owned) m.dispose();
  delete scene.userData.chiCloseup;
  delete scene.userData.chiCloseupRelease;
}
