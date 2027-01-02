// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Strand-card hair, beards and moustaches for every portable human (T-3414).
 *
 * Kevin, 2026-11-06, of Hans: "he looks too smooth and not real". Since T-3400 the hair cap
 * catches a strand sheen, but it is still one smooth shell. This grows real-looking hair over
 * it at load, from each body's OWN scalp and face, in its bind pose in metres:
 *
 *  - Cards: narrow ribbons, rooted at random points over the hair cap (area-weighted, seeded
 *    by the person, so a person's hair is the same every load), combed by the person's cut
 *    (human-hair-styles.js) and laid over the cap a few millimetres off it, rising toward
 *    the tips. Beards, moustaches and whiskers are grown the same way from the face's skin.
 *  - Strands: a card carries no texture. Its shader cuts it into strands, each of its own
 *    length, tapering to a tip, so the edge of the hair breaks up; strands too fine for a
 *    pixel give way to their mean coverage, and MSAA resolves the coverage without sorting.
 *  - Light: the cards take the cap's two Kajiya-Kay lobes (human-skin.js), along the card's
 *    own strand direction, and the scalp's normal, so the hair shades as one mass.
 *  - Skinning: each card is bound to the body's own skeleton with the weights of the cap or
 *    skin vertex nearest its root, so it moves with the head (and a beard with the jaw).
 *  - Hats: a headwear piece put on the body later (driver-livery.js) is found by name, and
 *    strands above its band are cut away, so no hair shows through a hat.
 *
 * Near levels only (LOD0, LOD1); further away the cap alone draws. One extra draw per near
 * figure. The cards are geometry made at load, no file and no texture, freed with the
 * geometry they were grown from. Every value is a reconstructed rendering choice (liberty
 * L418, its hair supplement); no likeness of anyone's hair is claimed.
 */
import * as THREE from 'three';
import { restMatrix, boneRest, STRAND_GLSL, chainPatch, HAIR, headFrame, lidEdges, bindEnvironmentFill } from './human-skin.js';

export { headFrame };
import { HAIR_CUTS, FACIAL_HAIR, HAIR_COLOURS, hairFor } from './human-hair-styles.js';
import { HairDynamics, HAIR_QUALITY } from './human-hair-dynamics.js';
import { hairRoomSteps } from './human-hair-room.js';
import { earSkin, endAtEars, capUnderEars } from './human-hair-ears.js';
import { surfaceGrid } from './human-variation.js';
import { SLICE } from './human-build-steps.js';
import { dressScalpCoverage } from './human-scalp-coverage.js';
import { strandEdgeMode, applyFilteredStrandEdge, keepCanvasOpaque } from './human-strand-edge.js';
import { FACIAL_BIND, weightsAt, deltaAt, skinLookup, facialBox, clearOfSkin, jawShare } from './human-facial-bind.js';

/** How much hair a near level grows. */
export const CARDS = Object.freeze({
  lods: Object.freeze({
    0: Object.freeze({ scalp: 2400, segments: 5, width_mm: 8, facial: 1 }),
    1: Object.freeze({ scalp: 900, segments: 3, width_mm: 12, facial: .55 }),
    // T-3506: at the middle level, only a tied tail, where the person's cut has one: the cap
    // is the same short hair on every 1812 body there, and the tail is what tells them apart.
    2: Object.freeze({ scalp: 0, segments: 3, width_mm: 18, facial: 0, tail: 24, tail_only: true }),
  }),
  strands: 9,            // strands across one card
  cover: 2.6,            // card layers over any point of the cap
  shell_reach_m: .016,   // further than this from the cap, a strand hangs free
  cap_alpha_test: .25,   // the cap beneath the cards keeps its texture's faintest strands
  // T-4297 (People H11), round 11: ...and, tinted to a photographed face's hair, is drawn the colour
  // of the cards near their roots, its texture keeping only its outline (human-skin.js
  // CHI_HAIR_SOLID): the cards' colour times mix(root shade, 1, cap_root). Its own strands,
  // multiplied up to a photographed child's hair colour (fallback_gain, x8.6-17.7), ran from half
  // to 2.6 times that colour (its lighter strands near white), and the thin strip of cap that
  // shows beneath the cards' dark roots along the hairline read as "a pale dotted line along the
  // hairline" (Isabella Cooper, every light; the MacBook check on Metal and in software).
  cap_root: .4,
  root_mask: .3,         // T-4302: cards root wherever the cap's mask passes this (it was .5)
  sheen: .5,            // the cap's strand lobes, scaled: cards lie in layers, the cap is one sheet
});

const KEY = 'chicago-strands-v3';
const NO_CLIP = 1e6;
// T-3553: a hat's lower edge is read in this many places round the head, and a brim rises and falls by at most this.
const HAT_SECTORS = 16, HAT_BRIM_M = .04, NO_RIM = Object.freeze(new Array(HAT_SECTORS).fill(0));

/** A small seeded random of a string (FNV-1a into mulberry32). */
export function seeded(key) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A mesh's vertices and triangles in its bind pose, in metres from `root`. */
export function metricSurface(mesh, root) {
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal;
  const R = restMatrix(mesh, root), Rn = new THREE.Matrix3().getNormalMatrix(R);
  const P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(R); P[3 * i] = v.x; P[3 * i + 1] = v.y; P[3 * i + 2] = v.z;
    if (n) v.fromBufferAttribute(n, i).applyMatrix3(Rn).normalize(); else v.set(0, 1, 0);
    N[3 * i] = v.x; N[3 * i + 1] = v.y; N[3 * i + 2] = v.z;
  }
  // T-4325. Preserve the independent ordinary array without growing it
  // through the typed array iterator for every triangle on a whole body.
  const source = g.index?.array, index = new Array(source ? source.length : p.count);
  for (let i = 0; i < index.length; i++) index[i] = source ? source[i] : i;
  return { mesh, R, P, N, index, count: p.count };
}

/** Nearest vertex, by a 2 cm grid. */
function grid(P, cell = .02) {
  // T-4325: use the same compact cells as the garment fit, keeping hair's
  // own first nonempty cube, xyz order, first vertex on a tie and three-ring limit.
  const { first, next, xmin = -Infinity, ymin = -Infinity, zmin = -Infinity,
    xmax = Infinity, ymax = Infinity, zmax = Infinity } = surfaceGrid(P, cell);
  return (x, y, z) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let best = -1, bd = Infinity;
    for (let r = 1; r <= 3 && best < 0; r++) {
      const x1 = Math.max(xmin, cx - r), y1 = Math.max(ymin, cy - r), z1 = Math.max(zmin, cz - r);
      const x2 = Math.min(xmax, cx + r), y2 = Math.min(ymax, cy + r), z2 = Math.min(zmax, cz + r);
      for (let i = x1; i <= x2; i++) for (let j = y1; j <= y2; j++) for (let k = z1; k <= z2; k++) {
        for (let vi = first(i, j, k); vi >= 0; vi = next[vi] - 1) {
          const dx = P[3 * vi] - x, dy = P[3 * vi + 1] - y, dz = P[3 * vi + 2] - z, d = dx * dx + dy * dy + dz * dz;
          if (d < bd) { bd = d; best = vi; }
        }
      }
    }
    return best;
  };
}

/**
 * Where the cap's own texture is hair (its alpha, at 128 px), so no card roots on the bare
 * skin a masked cap's mesh also covers. Null where the picture cannot be read (no DOM).
 */
const masks = new WeakMap();
export function capMask(material) {
  const image = material?.map?.image;
  if (!image) return null;
  if (masks.has(image)) return masks.get(image);
  let mask = null;
  try {
    const S = 128;
    const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(S, S) : document.createElement('canvas');
    canvas.width = canvas.height = S;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, S, S);
    const a = ctx.getImageData(0, 0, S, S).data, flip = material.map.flipY;
    mask = (u, v) => {
      const x = Math.min(S - 1, Math.max(0, Math.floor(u * S))), y = Math.min(S - 1, Math.max(0, Math.floor((flip ? 1 - v : v) * S)));
      return a[4 * (y * S + x) + 3] / 255;
    };
  } catch { mask = null; }
  masks.set(image, mask);
  return mask;
}

/**
 * T-4302 (H16): how the hair thins out at its own edge. `mask`: the cap's mask, softened over
 * `blur_px` of its 128 px, between which a root is kept from rarely to always; `fringe_cm`: the
 * same over the last centimetres inside a bald cut's line; `floor`: the fewest kept at the very
 * edge, so a hairline thins and never stops dead or leaves a gap; `crown_up`: how far up the
 * head (its normal on the face's up) a thinning crown's cover starts and is whole;
 * `coat_inset_cm`: how far inside a bald cut's line its undercoat stops (dressScalpCoverage).
 */
export const EDGE = Object.freeze({ mask: Object.freeze([.3, .75]), blur_px: 2, fringe_cm: 1.8, floor: .3, broad: Object.freeze({ floor: 0, width: .4 }), crown_up: Object.freeze([-.1, .4]), coat_inset_cm: 1.1 });

const softMasks = new WeakMap();
/** The cap's mask (capMask) averaged over a (2 blur_px + 1)² box: near 1 inside the hair, falling across its edge. */
export function softMask(mask, S = 128, r = EDGE.blur_px) {
  if (softMasks.has(mask)) return softMasks.get(mask);
  const a = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) a[y * S + x] = mask((x + .5) / S, 1 - (y + .5) / S);
  const b = new Float32Array(S * S), c = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let t = 0;
    for (let k = -r; k <= r; k++) t += a[y * S + Math.min(S - 1, Math.max(0, x + k))];
    b[y * S + x] = t / (2 * r + 1);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let t = 0;
    for (let k = -r; k <= r; k++) t += b[Math.min(S - 1, Math.max(0, y + k)) * S + x];
    c[y * S + x] = t / (2 * r + 1);
  }
  const soft = (u, v) => {
    const x = Math.min(S - 1, Math.max(0, Math.floor(u * S))), y = Math.min(S - 1, Math.max(0, Math.floor((1 - v) * S)));
    return c[y * S + x];
  };
  softMasks.set(mask, soft);
  return soft;
}

/** How far inside a bald cut's line (keepsHair) a point lies, in centimetres; negative outside. */
export function baldEdgeCm(cut, f, p) {
  const b = cut?.bald;
  if (!b) return Infinity;
  const l = p.clone().sub(f.o), y = l.dot(f.y) * 100, z = l.dot(f.z) * 100;
  const behind = Math.min(1, Math.max(0, (-z - 4) / 8));
  return Math.min(b.front_z_cm - z, b.side_cm + (b.back_cm - b.side_cm) * behind - y);
}

/**
 * Where a cut with a bald crown (`cut.bald`, T-3440) keeps hair: below a line `side_cm` above
 * the eyes at the temples, rising to `back_cm` behind the head, and nothing forward of
 * `front_z_cm`. Centimetres in the face's frame. True everywhere for a cut with no `bald`.
 */
export function keepsHair(cut, f, p) {
  const b = cut?.bald;
  if (!b) return true;
  const l = p.clone().sub(f.o), y = l.dot(f.y) * 100, z = l.dot(f.z) * 100;
  if (z > b.front_z_cm) return false;
  const behind = Math.min(1, Math.max(0, (-z - 4) / 8));
  return y < b.side_cm + (b.back_cm - b.side_cm) * behind;
}

/** Area-weighted random points over the triangles `keep` lets through. */
function sampler(surface, keep, rand, withUV = false) {
  const { P, N, index } = surface, tris = [], cum = [];
  const UV = withUV ? surface.mesh?.geometry.attributes.uv : null;
  const uvAt = (i,j,k,w,u,v) => UV ? new THREE.Vector2(UV.getX(i)*w+UV.getX(j)*u+UV.getX(k)*v,UV.getY(i)*w+UV.getY(j)*u+UV.getY(k)*v) : null;
  let total = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const centre = new THREE.Vector3(), normal = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    const i = index[t], j = index[t + 1], k = index[t + 2];
    a.fromArray(P, 3 * i); b.fromArray(P, 3 * j); c.fromArray(P, 3 * k);
    const nx = (N[3 * i] + N[3 * j] + N[3 * k]) / 3, ny = (N[3 * i + 1] + N[3 * j + 1] + N[3 * k + 1]) / 3, nz = (N[3 * i + 2] + N[3 * j + 2] + N[3 * k + 2]) / 3;
    centre.copy(a).add(b).add(c).divideScalar(3);
    if (keep && !keep(centre, normal.set(nx, ny, nz).normalize(), [i, j, k])) continue;
    const area = b.sub(a).cross(c.sub(a)).length() / 2;
    if (!(area > 0)) continue;
    total += area; tris.push([i, j, k]); cum.push(total);
  }
  // Each facial sample projects only onto triangles within 4 mm. Lazily
  // keep their expanded boxes in source order for the repeated projections.
  const reach = .004;
  let boxes;
  return {
    area: total,
    // Closest point ON the other cheek, with its own normal and bone weights.
    // Mirroring a card in space would make it float on an asymmetric head.
    project(point) {
      const triangle = new THREE.Triangle(), q = new THREE.Vector3(), bary = new THREE.Vector3();
      let best = null, distance = reach ** 2;
      if (!boxes) {
        const pad = reach + 1e-6; // round outward for the interpolated closest point
        boxes = new Float64Array(6 * tris.length);
        for (let h = 0; h < tris.length; h++) {
          const [i, j, k] = tris[h];
          for (let d = 0; d < 3; d++) {
            const x = P[3 * i + d], y = P[3 * j + d], z = P[3 * k + d];
            boxes[h * 6 + d] = Math.min(x, y, z) - pad;
            boxes[h * 6 + d + 3] = Math.max(x, y, z) + pad;
          }
        }
      }
      for (let h = 0; h < tris.length; h++) {
        const o = 6 * h;
        if (point.x < boxes[o] || point.x > boxes[o + 3] || point.y < boxes[o + 1] || point.y > boxes[o + 4] ||
          point.z < boxes[o + 2] || point.z > boxes[o + 5]) continue;
        const [i, j, k] = tris[h];
        triangle.set(a.fromArray(P, 3*i), b.fromArray(P, 3*j), c.fromArray(P, 3*k));
        triangle.closestPointToPoint(point, q);
        const d = q.distanceToSquared(point);
        if (d >= distance) continue;
        triangle.getBarycoord(q, bary);
        const n = new THREE.Vector3().fromArray(N,3*i).multiplyScalar(bary.x)
          .addScaledVector(new THREE.Vector3().fromArray(N,3*j),bary.y)
          .addScaledVector(new THREE.Vector3().fromArray(N,3*k),bary.z).normalize();
        best = { p:q.clone(), n, uv:uvAt(i,j,k,bary.x,bary.y,bary.z), vertex:bary.x>=bary.y&&bary.x>=bary.z?i:bary.y>=bary.z?j:k, tri:[i,j,k], bary:[bary.x,bary.y,bary.z] };
        distance = d;
      }
      return best;
    },
    draw() {
      if (!tris.length) return null;
      const r = rand() * total;
      let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
      const [i, j, k] = tris[lo];
      let u = rand(), v = rand();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const w = 1 - u - v;
      const p = new THREE.Vector3(P[3 * i] * w + P[3 * j] * u + P[3 * k] * v, P[3 * i + 1] * w + P[3 * j + 1] * u + P[3 * k + 1] * v, P[3 * i + 2] * w + P[3 * j + 2] * u + P[3 * k + 2] * v);
      const n = new THREE.Vector3(N[3 * i] * w + N[3 * j] * u + N[3 * k] * v, N[3 * i + 1] * w + N[3 * j + 1] * u + N[3 * k + 1] * v, N[3 * i + 2] * w + N[3 * j + 2] * u + N[3 * k + 2] * v).normalize();
      return { p, n, uv:uvAt(i,j,k,w,u,v), vertex: w >= u && w >= v ? i : u >= v ? j : k, tri: [i, j, k], bary: [w, u, v] };
    },
  };
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Reviewed photographic roots, CPU-only: one 288-byte bit field, no texture. */
/** T-4302: the locks grown over a photographed moustache or beard (photoFacialPiece). */
export const PHOTO_FACIAL = Object.freeze({
  moustache: Object.freeze({ length_cm: .7, width_mm: .7, density_width_mm: 1.1, tip_mm: 2.6, jitter_deg: 14, max_cards: Object.freeze({ 0: 260, 1: 110 }) }),
  // A photographed beard keeps its fine ribbons (finer than .36 mm, tools/test_human_hair.mjs).
  beard: Object.freeze({ length_cm: 1.2, width_mm: .25, density_width_mm: .65, tip_mm: 2, jitter_deg: 10, max_cards: Object.freeze({ 0: 800, 1: 360 }) }),
  // T-4302 (Kevin, 2026-12-25: "fix this … the full beards for Buckingham and F. R. Otis and
  // Kimball's moustache"). A person whose OWN look wears a beard (photoLook) grows it as one:
  // the face picture fades into the body's skin toward its edge, so the painted beard dies away
  // over the chin and jaw, and fine short ribbons could not carry a full beard there. Locks as
  // long as a worn beard, rooted over the whole reviewed outline, hang below the jaw.
  beard_full: Object.freeze({ length_cm: 3, width_mm: .7, density_width_mm: .9, tip_mm: 7, jitter_deg: 18, curl: .12, max_cards: Object.freeze({ 0: 3600, 1: 1200 }) }),
  // …and a look's full moustache is longer and thicker over the lip than a trimmed one.
  moustache_full: Object.freeze({ length_cm: 1.15, width_mm: .7, density_width_mm: .95, tip_mm: 3.4, jitter_deg: 16, max_cards: Object.freeze({ 0: 420, 1: 170 }) }),
  // A full moustache also covers the lip from under the nose, across the middle. A portrait taken
  // from the side (William W. Kimball's) lays its reviewed outline on the face as two thin tufts at
  // the corners of the mouth; the look's own full moustache fills the lip between them, never
  // wider across the face than the reviewed outline reaches and never lower down it.
  // Its place is read on the skin's own map (one map for every head: the foot of the nose, the
  // middle line, half the nostrils' width), so a long lip fitted from a portrait is covered too.
  lip: Object.freeze({ nose_foot_u: .8835, mid_v: .5168, nose_half_v: .015, region_cm: Object.freeze({ x: [0, 4.2], y: [-12, -5], z_min: .1 }), length_cm: 1.3, width_mm: .7, density_width_mm: .95, cover: 3.5, jitter_deg: 16, max_cards: Object.freeze({ 0: 520, 1: 200 }) }),
  // A full beard runs on from the pictured cheeks along the jaw and up before the ears, where
  // the face picture shows nothing (it ends at about the cheekbone). These roots lie only
  // BESIDE the reviewed outline's own reach across the face (and below its reach down the chin),
  // so the reviewed outline alone still decides every hair on the pictured face.
  sides: Object.freeze({ length_cm: 1.6, width_mm: .7, density_width_mm: .9, cover: 5, jitter_deg: 20, curl: .2, max_cards: Object.freeze({ 0: 1500, 1: 480 }),
    region_cm: Object.freeze({ x: [3.5, 8.6], y: [-15, 1], z_min: -7.6, z_max: 1.5, top: Object.freeze([[3.5, -7.8], [4.6, -6.9], [6, -5.6], [7, -4.4], [7.8, -2.4], [8.6, -1]]) }) }),
});

/**
 * What a person's own look says of their whiskers, for the hairs grown over their photograph:
 * the photograph says where they grow, the look how full they are worn. `facial` is the look's
 * list (hairFor), read before a photographic face clears it.
 */
export function photoLook(facial) {
  const names = facial ?? [];
  return { beard: names.some(n => /^beard/.test(n)), moustache_full: names.some(n => /^moustache_(full|heavy)/.test(n)) };
}

/** T-4302: a full beard's run along the jaw and before the ears, outside the face picture. */
export function photoBeardSides(record) {
  const b = record?.uv_box;
  if (record?.kind !== 'beard' || !Array.isArray(record.colour_linear) || !Array.isArray(b) || b.length !== 4) return null;
  const S = PHOTO_FACIAL.sides;
  return { region_cm: S.region_cm, facing: 'side', exact: true, even: .6,
    length_cm: S.length_cm, fall: 1, outward: .06, lift_mm: { root: 1, tip: 5 }, width_mm: S.width_mm, density_width_mm: S.density_width_mm,
    cover: S.cover, spread: .22, jitter_deg: S.jitter_deg, curl: S.curl, feather_cm: { top: 1.2, out: 1 },
    contains: uv => !!uv && (uv.y < b[1] || uv.y > b[3] || uv.x > b[2]),
    max_cards: S.max_cards, colour: record.colour_linear };
}

/** T-4302: a full moustache's hairs across the lip from under the nose, within the reviewed outline's reach. */
export function photoLipPiece(record) {
  const b = record?.uv_box, full = FACIAL_HAIR.moustache_full;
  if (record?.kind !== 'moustache' || !Array.isArray(record.colour_linear) || !Array.isArray(b) || b.length !== 4 || !full) return null;
  const S = PHOTO_FACIAL.lip;
  // From the foot of the nose, sloping out to the top of the outline at its two ends.
  const foot = Math.min(S.nose_foot_u, b[0]), low = b[0] + .75 * (b[2] - b[0]);
  const top = v => { const reach = v < S.mid_v ? S.mid_v - b[1] : b[3] - S.mid_v, t = (Math.abs(v - S.mid_v) - S.nose_half_v) / Math.max(1e-4, reach - S.nose_half_v); return foot + (b[0] - foot) * Math.min(1, Math.max(0, t)); };
  return { region_cm: S.region_cm, facing: 'front', exact: true, even: .65,
    length_cm: S.length_cm, fall: 1, outward: full.outward, lift_mm: { root: 1, tip: PHOTO_FACIAL.moustache_full.tip_mm }, width_mm: S.width_mm,
    density_width_mm: S.density_width_mm, cover: S.cover, spread: .2, jitter_deg: S.jitter_deg, curl: .035,
    // Across the face no wider than the reviewed outline, and down it no lower (the tile's u runs down the face).
    contains: uv => !!uv && uv.y >= b[1] && uv.y <= b[3] && uv.x >= top(uv.y) && uv.x <= low,
    max_cards: S.max_cards, colour: record.colour_linear };
}
/**
 * Every whisker piece a photographic face grows, in growing order, as [name, piece] pairs: the
 * reviewed outline's own hairs and, for a named person's own portrait, what their look adds.
 * `look` is photoLook() of the person's own facial list.
 */
export function photoWhiskers(photo, look = null) {
  const record = photo?.facial_hair, main = photoFacialPiece(record, look), out = [];
  if (!main) return out;
  out.push(['photo_facial', main]);
  if (!photo.historical) return out;
  const sides = look?.beard ? photoBeardSides(record) : null, lip = look?.moustache_full ? photoLipPiece(record) : null;
  if (sides) out.push(['photo_beard_sides', sides]);
  if (lip) out.push(['photo_lip', lip]);
  return out;
}
export function photoFacialPiece(record, look = null) {
  if (!record || record.edge !== 48 || !['moustache','beard'].includes(record.kind)) return null;
  const {uv_box:box,colour_linear:colour}=record;
  if(!Array.isArray(box)||box.length!==4||!box.every(x=>Number.isFinite(x)&&x>=0&&x<=1)||box[2]<=box[0]||box[3]<=box[1]
    ||!Array.isArray(colour)||colour.length!==3||!colour.every(x=>Number.isFinite(x)&&x>=0&&x<=1)||record.roots?.length!==384)return null;
  let raw;try{raw=atob(record.roots);}catch{return null;}if(raw.length!==288)return null;
  const bits=Uint8Array.from(raw,c=>c.charCodeAt(0));
  const contains = uv => {
    if(!uv)return false;
    const x=Math.floor((uv.x-box[0])/(box[2]-box[0])*48),y=Math.floor((uv.y-box[1])/(box[3]-box[1])*48);
    if(x<0||x>=48||y<0||y>=48)return false;
    const i=y*48+x;return !!(bits[i>>3]&(128>>(i&7)));
  };
  // T-4302 (H16): a moustache's hairs are coarse and lie in locks. Ribbons a quarter of a
  // millimetre wide carry strands too fine for any pixel, so they gave way to their mean and the
  // moustache read as a painted patch; a lock of PHOTO_FACIAL.width_mm resolves its strands and
  // catches its light along them. Its hairs reach down over the lip line as the photograph's do.
  const m=record.kind==='moustache'?(look?.moustache_full?PHOTO_FACIAL.moustache_full:PHOTO_FACIAL.moustache):(look?.beard?PHOTO_FACIAL.beard_full:PHOTO_FACIAL.beard);
  return { region_cm:{x:[0,10],y:[-18,1],z_min:-7.5},facing:m===PHOTO_FACIAL.beard_full?'outline':'front',exact:true,even:.65,
    length_cm:m.length_cm,fall:1,outward:record.kind==='moustache'?.65:.1,
    // Clear the skin's existing fine relief; sub-relief roots z-fight into dots.
    lift_mm:{root:1,tip:m.tip_mm},width_mm:m.width_mm,density_width_mm:m.density_width_mm,cover:3.5,spread:.2,jitter_deg:m.jitter_deg,curl:m.curl??.035,
    uv_box:box,contains,max_cards:m.max_cards,colour,
    root_shade:colour.reduce((a,b)=>a+b,0)/3>.25?.9:.75 };
}

/**
 * T-4302 (H16): the hairs grown over a photographic face's own eyebrows. The picture carries
 * the brow at about eight pixels' height, a soft painted strip close up; these root on that
 * strip and nowhere else, so the face wears one brow, its own. `zone` and `face_mask` are where
 * tools/photo_face_brows.py reads the brows on a face's tile (tools/test_photo_face_brows.mjs
 * holds the two alike). A fainter brow grows fewer hairs (`cover`), a narrower one shorter ones.
 */
/** The pieces a photographic face brings itself: read from `style[name]`, not from FACIAL_HAIR. */
const PHOTO_PIECES = Object.freeze(['photo_facial', 'photo_beard_sides', 'photo_lip', 'photo_brows']);
export const PHOTO_BROWS = Object.freeze({
  zone: Object.freeze({ across: Object.freeze([.292, .388]), sides: Object.freeze([Object.freeze([.265, .49]), Object.freeze([.51, .735])]), places: 20, levels: 16 }),
  face_mask: Object.freeze({ centre: Object.freeze([0.859375, 0.515625]), half: Object.freeze([0.125, 0.125]) }),
  level_mm: 1.7,                                   // one of the zone's sixteen levels on the brow, about
  length_cm: Object.freeze([.4, .03, .68]),        // shortest, more per millimetre of the brow's height, longest
  cover: Object.freeze([1.4, 3.4]),                // at no ink, and how much more at full ink
  min_ink: .06,
  mono_luma: .3,                                   // a monochrome picture's brow at no ink, linear luma, before its ink darkens it
  width_mm: .42, density_width_mm: 1.25, max_cards: Object.freeze({ 0: 360, 1: 130 }),
});

/** A face's brows as tools/photo_face_brows.py wrote them (44 bytes, base64), or null. */
export function photoBrowPiece(text) {
  if (typeof text !== 'string' || text.length !== 60) return null;
  let raw; try { raw = atob(text); } catch { return null; }
  const B = PHOTO_BROWS, { places: N, levels } = B.zone;
  if (raw.length !== 4 + 2 * N) return null;
  const b = Uint8Array.from(raw, c => c.charCodeAt(0)), ink = b[3] / 255;
  const lo = k => b[4 + k] >> 4, hi = k => (b[4 + k] & 15) + 1, has = k => lo(k) < hi(k);
  let places = 0, height = 0;
  for (let k = 0; k < 2 * N; k++) if (has(k)) { places++; height += hi(k) - lo(k); }
  if (!places || ink < B.min_ink) return null;
  const m = B.face_mask, u0 = m.centre[0] - m.half[0], v0 = m.centre[1] - m.half[1], du = 2 * m.half[0], dv = 2 * m.half[1];
  const [a0, a1] = B.zone.across;
  const contains = uv => {
    if (!uv) return false;
    const x = (uv.x - u0) / du, y = (uv.y - v0) / dv;
    if (x < a0 || x > a1) return false;
    for (let s = 0; s < 2; s++) {
      const [y0, y1] = B.zone.sides[s];
      if (y < y0 || y > y1) continue;
      // Between two places the band runs straight from one to the next; past its last, it ends.
      const p = (y - y0) / (y1 - y0) * N - .5, k = Math.min(N - 2, Math.max(0, Math.floor(p))), w = Math.min(1, Math.max(0, p - k));
      const i = s * N + k, j = i + 1, one = has(i), two = has(j);
      if (!one && !two) return false;
      const from = one && two ? lo(i) + (lo(j) - lo(i)) * w : one ? (w <= .5 ? lo(i) : Infinity) : (w >= .5 ? lo(j) : Infinity);
      const to = one && two ? hi(i) + (hi(j) - hi(i)) * w : one ? hi(i) : hi(j);
      const level = (x - a0) / (a1 - a0) * levels;
      return level >= from && level <= to;
    }
    return false;
  };
  const colour = [b[0] / 255, b[1] / 255, b[2] / 255], tall = height / places * B.level_mm;
  return { region_cm: { x: [.4, 7.5], y: [-.6, 4.2], z_min: -3.5 }, facing: 'front', exact: true, even: .7,
    length_cm: Math.min(B.length_cm[2], B.length_cm[0] + B.length_cm[1] * tall), fall: -.1, fall_ends: [-1, .35], outward: 1, taper: .3, curl: .05,
    lift_mm: { root: .2, tip: .5 }, width_mm: B.width_mm, density_width_mm: B.density_width_mm, cover: B.cover[0] + B.cover[1] * ink, spread: .35, jitter_deg: 7,
    uv_box: [u0 + a0 * du, v0 + B.zone.sides[0][0] * dv, u0 + a1 * du, v0 + B.zone.sides[1][1] * dv], contains, max_cards: B.max_cards,
    colour, ink, root_shade: .8 };
}

/** The way a cut combs the hair at `p` (normal `n`), in the head's frame. Not yet on the tangent plane. */
function combed(cut, f, p, n) {
  const l = p.clone().sub(f.o), lx = l.dot(f.x);
  const top = smooth(.25, .75, n.dot(f.y));
  const down = f.y.clone().negate();
  if (cut.flow === 'side_part') {
    const part = cut.part_cm / 100;
    // On top: across from the part, the long side over the crown, and a little back.
    // At the front hairline it is combed back off the brow, never across it.
    const front = smooth(.2, .6, n.dot(f.z));
    const across = f.x.clone().multiplyScalar((lx >= part ? 1 : -1) * (1 - .75 * front));
    const onTop = across.addScaledVector(f.z, -(.55 + front)).normalize();
    // At the sides and back: down, and back off the brow and temples.
    const sides = down.clone().addScaledVector(f.z, -.45).normalize();
    return onTop.multiplyScalar(top).add(sides.multiplyScalar(1 - top));
  }
  if (cut.flow === 'centre_part_back') {
    // Parted in the middle and drawn smooth to either side, over the tops of the ears and
    // back to a knot behind the head (T-3423): toward the knot everywhere off the parting.
    const knot = f.o.clone().addScaledVector(f.y, cut.knot_cm.up / 100).addScaledVector(f.z, -cut.knot_cm.back / 100);
    const toKnot = knot.sub(p).normalize();
    const across = f.x.clone().multiplyScalar(lx >= 0 ? 1 : -1);
    const onTop = across.addScaledVector(f.z, -.35).normalize();
    return onTop.multiplyScalar(top).add(toKnot.multiplyScalar(1 - top)).normalize();
  }
  if (cut.flow === 'centre_part_down') {
    // T-3520: parted in the middle and worn loose: on top combed to either side of the parting,
    // over the ears and at the back falling straight down (a girl's hair to the neck or shoulders).
    const across = f.x.clone().multiplyScalar(lx >= 0 ? 1 : -1);
    // Sweep locks away from the brow before they turn down at the temple.
    const front = smooth(-.045, .005, l.dot(f.z));
    const onTop = across.addScaledVector(f.z, -.25 - front * .65).normalize();
    const sides = down.clone().addScaledVector(f.z, -.12 - front * .7).addScaledVector(f.x, (lx >= 0 ? 1 : -1) * .08).normalize();
    return onTop.multiplyScalar(top).add(sides.multiplyScalar(1 - top)).normalize();
  }
  if (cut.flow === 'swept_back') {
    // T-3553: swept straight back off the brow with no parting, a little out to either side on
    // top, and down and back over the ears and at the nape (hair worn long to the collar).
    const onTop = f.z.clone().negate().addScaledVector(f.x, (lx >= 0 ? 1 : -1) * .18).normalize();
    const sides = down.clone().addScaledVector(f.z, -.55).addScaledVector(f.x, (lx >= 0 ? 1 : -1) * .1).normalize();
    return onTop.multiplyScalar(top).add(sides.multiplyScalar(1 - top)).normalize();
  }
  if (cut.flow === 'swept_up') {
    // Drawn up and back from the face all round to a knot high on the crown (the 1900s,
    // T-3423): every strand runs toward the knot, with no parting.
    const knot = f.o.clone().addScaledVector(f.y, cut.knot_cm.up / 100).addScaledVector(f.z, -cut.knot_cm.back / 100);
    return knot.sub(p).normalize();
  }
  // Brushed forward: out from a crown behind the top, toward the brow, and forward at the temples.
  const crown = f.o.clone().addScaledVector(f.y, .1).addScaledVector(f.z, -.075);
  const out = p.clone().sub(crown);
  out.addScaledVector(f.z, .06 + .05 * (1 - top));
  return out.normalize().addScaledVector(down, .35 * (1 - top)).normalize();
}

/** Lay one card: a ribbon from `root` along the comb, a few millimetres off the surface. */
function layCard(out, { start, n0, length, segments, width, lift, dir, surface, nearest, project = null, reach, rand, curl, weights, seed, layer, hang = false, taper = false, wave = 0, waveLen = .06 }) {
  const step = length / segments, wob = (rand() - .5) * 2 * curl;
  // T-3553: a wave (William Grey's sheet): the strand bends one way and back along its length,
  // `waveLen` from crest to crest, every strand of the head nearly in step with its neighbours,
  // so the hair lies in combed waves (the owner, 2026-11-13: "his looks very unkempt", of
  // strands each zigzagging its own way). Drawn only for a cut that waves, so no other head's
  // strands move.
  const phase = wave ? (rand() - .5) * 1.2 : 0;
  if (!out) return; // thin edge: spend the same random choices, no discarded ribbon
  const p = start.clone().addScaledVector(n0, lift.root), n = n0.clone();
  const base = out.position.length / 3, b = new THREE.Vector3(), q = new THREE.Vector3(), nq = new THREE.Vector3();
  let tangent = dir(p, n), d = tangent.clone();
  for (let s = 0; s <= segments; s++) {
    d.addScaledVector(n, -d.dot(n));
    if (d.lengthSq() < 1e-10) d.set(0, -1, 0).addScaledVector(n, -n.y);
    d.normalize();
    // The sheen runs along the comb itself, not each card's own wander, so neighbours shine together.
    tangent.addScaledVector(n, -tangent.dot(n));
    if (tangent.lengthSq() > 1e-10) tangent.normalize(); else tangent.copy(d);
    // Both edges depend only on this point. Write the pair now instead of
    // cloning a ribbon's worth of positions, normals and tangents.
    b.crossVectors(n, tangent).normalize();
    const t = s / segments;
    const edge = taper ? (.45 + .55 * smooth(0, .27, t)) * (1 - .89 * smooth(.35, .89, t)) : 1;
    const w = width * (1 - .55 * s / segments) * edge / 2;
    for (let side = -1; side <= 1; side += 2) {
      const v = q.copy(p).addScaledVector(b, side * w);
      out.position.push(v.x, v.y, v.z);
      out.normal.push(n.x, n.y, n.z);
      out.strand.push(tangent.x, tangent.y, tangent.z);
      out.card.push(side < 0 ? 0 : 1, t, seed, layer);
      out.skinIndex.push(...weights.index); out.skinWeight.push(...weights.weight);
    }
    if (s === segments) break;
    const i = base + 2 * s;
    out.index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
    // Turn a little about the normal (a curl), then step and settle back over the surface.
    const bend = wave ? wave * Math.cos(phase + 2 * Math.PI * (s + .5) * step / waveLen) : 0;
    d.applyAxisAngle(n, wob * (1 + s * .3) + bend).normalize();
    p.addScaledVector(d, step);
    const projected=project?.(p);
    const vi = projected ? -1 : nearest(p.x, p.y, p.z);
    if(projected){
      const want=lift.root+(lift.tip-lift.root)*(s+1)/segments;
      p.copy(projected.p).addScaledVector(projected.n,want);
      n.copy(projected.n).lerp(n,.35).normalize();
    } else if (vi >= 0) {
      q.fromArray(surface.P, 3 * vi); nq.fromArray(surface.N, 3 * vi);
      const off = b.subVectors(p, q), h = off.dot(nq), side = off.addScaledVector(nq, -h).length();
      const want = lift.root + (lift.tip - lift.root) * (s + 1) / segments;
      if (side < reach && (!surface.bare || !surface.bare[vi])) { p.addScaledVector(nq, want - h); n.copy(nq).lerp(n, .35).normalize(); }
      else if (hang) p.y -= step * .25;   // past the cap's edge: a long strand hangs,
      else p.addScaledVector(d, -step);   // a short one ends there
    }
    tangent = dir(p, n);
    d = tangent.clone().lerp(d, .5);
  }
}

/**
 * A lash card's layer (chiCard.w): below the 0..1 of every other card, so the strand shader's
 * `mix( 0.8, 1.1, layer )` draws it at under half the brows' tone, the two sharing one colour.
 */
const LASH_LAYER = -1.3;

/** For a point on a lid's inner margin, the foremost skin just above it (its front rim). */
function rimFinder(face, f, edges) {
  const n = face.count, L = new Float32Array(n * 3), v = new THREE.Vector3();
  // Every root interpolates one of these edges. Keep vertices within
  // the rim search's reach of the whole run, in their original order.
  const candidates = [];
  let low = Infinity, high = -Infinity;
  for (const edge of edges) for (const end of [edge.pa, edge.pb]) {
    const y = v.copy(end).sub(f.o).dot(f.y);
    low = Math.min(low, y); high = Math.max(high, y);
  }
  for (let i = 0; i < n; i++) {
    v.fromArray(face.P, 3 * i).sub(f.o); L[3 * i + 1] = v.dot(f.y);
    if (L[3 * i + 1] < low - .002 || L[3 * i + 1] > high + .002) continue;
    L[3 * i] = v.dot(f.x); L[3 * i + 2] = v.dot(f.z);
    candidates.push(i);
  }
  return (p, fallback) => {
    v.copy(p).sub(f.o);
    const x = v.dot(f.x), y = v.dot(f.y);
    let best = fallback, bz = -Infinity;
    for (const i of candidates) {
      if (Math.abs(L[3 * i] - x) > .0025 || L[3 * i + 1] < y - .001 || L[3 * i + 1] > y + .0015) continue;
      if (L[3 * i + 2] > bz) { bz = L[3 * i + 2]; best = i; }
    }
    const q = new THREE.Vector3().fromArray(face.P, 3 * best);
    // Across the lid as the margin point is, at the rim's height and depth.
    const root = f.o.clone().addScaledVector(f.x, x).addScaledVector(f.y, q.clone().sub(f.o).dot(f.y)).addScaledVector(f.z, q.clone().sub(f.o).dot(f.z));
    return { root, vertex: best };
  };
}

/**
 * One lash (T-3493): a card that leaves the lid's edge forward and curls up, free of the skin.
 * Its width runs along the lid, so from the front it reads as the fine dark line of a lash.
 */
function layLash(out, { root, along, f, side, length, width, rise, splay, segments, weights, seed, layer }) {
  const base = out.position.length / 3;
  const across = f.x.clone().multiplyScalar(side);
  const p = root.clone();
  for (let s = 0; s <= segments; s++) {
    const u = s / segments;
    // From a little below level at the root to `rise` radians up at the tip.
    const th = -.15 + (rise + .15) * u;
    const t = f.z.clone().multiplyScalar(Math.cos(th)).addScaledVector(f.y, Math.sin(th)).addScaledVector(across, splay).normalize();
    const nrm = new THREE.Vector3().crossVectors(along, t).normalize();
    if (nrm.dot(f.z) < 0 && nrm.dot(f.y) < 0) nrm.negate();
    if (s) p.addScaledVector(t, length / segments);
    const w = width * (1 - .7 * u) / 2;
    for (const k of [-1, 1]) {
      const v = p.clone().addScaledVector(along, k * w);
      out.position.push(v.x, v.y, v.z);
      out.normal.push(nrm.x, nrm.y, nrm.z);
      out.strand.push(t.x, t.y, t.z);
      out.card.push(k < 0 ? 0 : 1, u, seed, layer);
      out.skinIndex.push(...weights.index); out.skinWeight.push(...weights.weight);
    }
    if (s < segments) { const i = base + 2 * s; out.index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
  }
}

function weightsOf(mesh, vi, toBones) {
  const j = mesh.geometry.attributes.skinIndex, w = mesh.geometry.attributes.skinWeight;
  const index = [0, 0, 0, 0], weight = [0, 0, 0, 0];
  if (!j || !w || vi < 0) return { index, weight: [1, 0, 0, 0] };
  for (let k = 0; k < 4; k++) { index[k] = toBones(j.getComponent(vi, k)); weight[k] = w.getComponent(vi, k); }
  const sum = weight.reduce((a, b) => a + b, 0) || 1;
  return { index, weight: weight.map(x => x / sum) };
}

/**
 * Grow one person's cards. Pure apart from three's maths: `hair` and `skin` are the body's
 * cap and skin meshes (skin may be null), `root` the cloned figure. Returns the geometry's
 * arrays, in the cap's bind pose in metres, and what was grown.
 */
export function growHair(options) { return drive(growHairSteps(options)); }

/** T-3639: a generator's whole run, for the callers that want the answer now. */
function drive(steps) {
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/**
 * T-3639: growHair in steps of 128 cards, so a near figure's first head of hair (up to 80 ms
 * on a slow machine) is grown over a few frames of its build (humans.js queueBuild) and not in
 * one. The same cards from the same seed in the same order: only the frame each is laid in moves.
 */
export function* growHairSteps({ hair, skin = null, root, style, lod, seed = 'person' }) {
  const level = CARDS.lods[lod];
  const cut = HAIR_CUTS[style?.cut];
  if (!level || !cut || !hair) return null;
  if (level.tail_only && !(style.tail_cm > 0 && cut.knot_cm)) return null;   // T-3506: the middle level grows a tail or nothing
  if ((cut.scalp_cards===false || style.no_scalp) && !(style.facial?.length)
      && !(style.tail_cm>0 && cut.knot_cm)) return null;
  const rand = seeded(`${seed}|${style.cut}|${lod}`);
  const scalp = metricSurface(hair, root);
  const f = headFrame(hair, root);
  if (!f) return null;
  const out = { position: [], normal: [], strand: [], card: [], skinIndex: [], skinWeight: [], index: [], cards: [], facialFrom: -1 };
  const grown = { scalp: 0, facial: {} };
  const nearScalp = grid(scalp.P);
  const mask = capMask(hair.material), uv = hair.geometry.attributes.uv;
  const onHair = mask && uv ? (c, n, tri) => {
    let u = 0, v = 0;
    for (const i of tri) { u += uv.getX(i) / 3; v += uv.getY(i) / 3; }
    // T-4302: down to where the cap itself still draws (its alpha test), so the cards cover the
    // cap's faint edge too and no hard edge of the cap shows beyond them; EDGE thins them there.
    return mask(u, v) > (cut.bald ? .5 : CARDS.root_mask);   // a bald cut's cap is never drawn: its fringe keeps its own line
  } : null;
  const bald = cut.bald ? (c) => keepsHair(cut, f, c) : null;
  const area = sampler(scalp, bald ? (c, n, tri) => bald(c) && (!onHair || onHair(c, n, tri)) : onHair, rand);
  // Cap vertices over bare skin: a strand combed onto them ends there (a long one hangs).
  if (mask && uv) scalp.bare = Uint8Array.from({ length: scalp.count }, (_, i) => mask(uv.getX(i), uv.getY(i)) < .25 ? 1 : 0);
  // A bald crown (T-3440) is bare skin too: a strand combed up onto it ends there.
  if (bald) {
    scalp.bare ??= new Uint8Array(scalp.count);
    const q = new THREE.Vector3();
    for (let i = 0; i < scalp.count; i++) if (!bald(q.fromArray(scalp.P, 3 * i))) scalp.bare[i] = 1;
  }
  // Cards until they cover the cap `cover` times over (or the level's most): short cards at the
  // sides take more of them than the long ones on top.
  // A cut whose cap carries its own fine strands (a cleared bun hair, T-3434) grows none here.
  const want = cut.scalp_cards === false || style.no_scalp ? 0 : CARDS.cover * cut.density * area.area;
  let laid = 0;
  const same = i => i;
  // T-4302 (H16): the hair's own edge is made by fewer cards, not smaller ones. A root near
  // where the cap's hair ends (its mask, read softly over about a centimetre) or near a thinning
  // fringe's line is kept less often, so the hair thins out into skin strand by strand; the
  // cards it keeps stay whole strokes, never the flecks a shrunken card left on the temple.
  const soft = mask && uv ? softMask(mask) : null;
  const edgeKeep = s => {
    let k = 1;
    if (soft) {
      let u = 0, v = 0;
      s.tri.forEach((i, q) => { u += uv.getX(i) * s.bary[q]; v += uv.getY(i) * s.bary[q]; });
      k = smooth(EDGE.mask[0], EDGE.mask[1], soft(u, v));
    }
    if (cut.bald) k = Math.min(k, smooth(0, EDGE.fringe_cm, baldEdgeCm(cut, f, s.p)));
    return k;
  };
  // A level whose cards are broad locks (the phone's) cannot thin strand by strand: one lock kept
  // alone beyond the others reads as a tuft lying on the forehead. There the last of the edge
  // keeps none, and a lock kept near it is drawn narrower.
  const broad = lod >= 1 ? EDGE.broad : null, edgeFloor = broad ? broad.floor : EDGE.floor;
  // A skipped card still spends the same random choices inside layCard,
  // so every later card and the facial hair stay in place.
  const edgeRand = seeded(`${seed}|${style.cut}|${lod}|edge`);
  for (let c = 0; c < level.scalp && laid < want; c++) {
    const s = area.draw();
    if (!s) break;
    const edge = edgeKeep(s), kept = edgeRand() <= edgeFloor + (1 - edgeFloor) * edge;
    const top = smooth(.25, .75, s.n.dot(f.y)), back = smooth(.2, .7, -s.n.dot(f.z)) * (1 - top);
    const side = Math.max(0, 1 - top - back);
    const len = Math.max(.006, (cut.lengths_cm.top * top + cut.lengths_cm.back * back + cut.lengths_cm.side * side) / 100 * (.8 + .35 * rand()));
    // A card is a stroke: never wider than about a third of its length.
    // A cut may ask for finer cards (`card_mm`, T-3440: an old man's thin, soft fringe).
    const width = Math.max(.002, Math.min((cut.card_mm ?? level.width_mm) / 1000, level.width_mm / 1000, len * .35)) * (.8 + .4 * rand());
    laid += len * width * .8;
    // At the leading edge of a thinning fringe, soften the sparse temple
    // wisps against skin without removing roots or changing the card budget.
    const fringe = cut.bald ? smooth(0, .024, cut.bald.front_z_cm / 100 - (s.p.dot(f.z) - f.o.dot(f.z))) : 1;
    layCard(kept ? out : null, {
      start: s.p, n0: s.n, length: len * (.85 + .15 * fringe), width: width * (.7 + .3 * fringe) * (broad ? broad.width + (1 - broad.width) * edge : 1),
      segments: Math.max(2, Math.min(level.segments + (cut.wave ? 3 : 0), Math.round(len / .01) + 1)),
      lift: { root: cut.lift_mm.root / 1000 * (.6 + .8 * rand()), tip: cut.lift_mm.tip / 1000 * (.6 + .8 * rand()) },
      dir: (p, n) => combed(cut, f, p, n), surface: scalp, nearest: nearScalp, reach: CARDS.shell_reach_m, rand, curl: cut.curl,
      taper: cut.flow === 'centre_part_down' || !!cut.bald, hang: !!cut.hang && s.n.dot(f.z) < .25, // never down over the brow
      wave: cut.wave ?? 0, waveLen: (cut.wave_cm ?? 6) / 100,
      weights: kept ? weightsOf(hair, s.vertex, same) : null, seed: rand(), layer: rand(),
    });
    if (kept) grown.scalp++;
    if ((c & 127) === 127) yield;
  }
  // T-3553 (Kevin, 2026-11-17, close beside Mr. Glessner in his brougham: "not much if any
  // hair"): a thinning crown (`cut.crown`) keeps a few fine strands over the top, combed as
  // the cut combs, lying close, the scalp showing between them. Its own seed, so the fringe and
  // the face's hair are drawn as before; at most `share` of the level's cards.
  if (bald && cut.crown && want > 0) {
    const cr = cut.crown, rc = seeded(`${seed}|${style.cut}|${lod}|crown`), open = { ...scalp, bare: null };
    const l = new THREE.Vector3();
    const thin = sampler(scalp, (c, n, tri) => !bald(c) && l.copy(c).sub(f.o).dot(f.z) * 100 < cr.front_z_cm && (!onHair || onHair(c, n, tri)), rc);
    const wantTop = CARDS.cover * cr.density * thin.area, most = Math.round(level.scalp * cr.share);
    let laidTop = 0, count = 0;
    out.crownFrom = out.position.length / 3;
    for (let c = 0, tries = 0; c < most && laidTop < wantTop && tries < most * 4; tries++) {
      const s = thin.draw();
      if (!s) break;
      // T-4302: the thin cover lies over the top of the head and runs down the sides into the
      // fringe, thinning out toward the fringe and toward its own front. (Kept to the top alone it
      // left a bare band above the fringe, which stood by the ear as a block.)
      const z = l.copy(s.p).sub(f.o).dot(f.z) * 100;
      if (rc() > smooth(EDGE.crown_up[0], EDGE.crown_up[1], s.n.dot(f.y)) * smooth(0, EDGE.fringe_cm, cr.front_z_cm - z)) continue;
      c++;
      const len = cr.length_cm / 100 * (.75 + .5 * rc()), width = cr.card_mm / 1000 * (.7 + .6 * rc());
      laidTop += len * width * .8;
      layCard(out, {
        start: s.p, n0: s.n, length: len, segments: Math.max(2, Math.min(level.segments, Math.round(len / .01) + 1)), width,
        lift: { root: cr.lift_mm.root / 1000 * (.6 + .8 * rc()), tip: cr.lift_mm.tip / 1000 * (.6 + .8 * rc()) },
        dir: (p, n) => combed(cut, f, p, n), surface: open, nearest: nearScalp, reach: CARDS.shell_reach_m, rand: rc, curl: cut.curl, hang: false, wave: 0, waveLen: .06,
        weights: weightsOf(hair, s.vertex, same), seed: rc(), layer: rc(),
      });
      count++;
    }
    grown.crown = count;
  }
  // T-3506: the tail or club below a tie, `style.tail_cm` long: a bundle of cards from the tie
  // behind the head, hanging free of the scalp, down and a little back. Bound as the tie's
  // nearest cap vertex, so it moves with the head.
  if (style.tail_cm > 0 && cut.knot_cm) {
    const knot = f.o.clone().addScaledVector(f.y, cut.knot_cm.up / 100).addScaledVector(f.z, -cut.knot_cm.back / 100);
    const vi = nearScalp(knot.x, knot.y, knot.z);
    if (vi >= 0) {
      // On the cap's surface behind the tie, a few millimetres out.
      knot.fromArray(scalp.P, 3 * vi).addScaledVector(new THREE.Vector3().fromArray(scalp.N, 3 * vi), .004);
      const weights = weightsOf(hair, vi, same), down = f.y.clone().negate().addScaledVector(f.z, -.16).normalize();
      const free = () => -1, count = level.tail ?? Math.round(level.scalp * .05), long = style.tail_cm / 100;
      for (let c = 0; c < count; c++) {
        const a = rand() * Math.PI * 2, r = .016 * Math.sqrt(rand());
        const start = knot.clone().addScaledVector(f.x, Math.cos(a) * r).addScaledVector(f.y, Math.sin(a) * r * .6);
        // Cards turned about the tail's own axis, so the bundle reads round from any side.
        const n0 = f.z.clone().negate().applyAxisAngle(down, (rand() - .5) * 2.4).normalize();
        const len = long * (.75 + .3 * rand()), width = Math.max(.002, level.width_mm / 1000 * (.6 + .3 * rand()));
        const lean = down.clone().addScaledVector(f.x, Math.cos(a) * .05);
        layCard(out, {
          start, n0, length: len, segments: Math.max(2, Math.min(level.segments, Math.round(len / .03) + 1)), width,
          lift: { root: 0, tip: 0 }, dir: () => lean.clone(), surface: scalp, nearest: free, reach: 0, rand, curl: .015,
          weights, seed: rand(), layer: rand(),
        });
      }
      grown.tail = count;
    }
  }
  // T-3553 (the owner, 2027-01-02: "hair penetrating the ear"): the scalp's strands stop at the ear.
  let face = null;
  if (skin && out.index.length && !level.tail_only) {
    yield SLICE;
    face = metricSurface(skin, root);
    yield SLICE;
    out.ears = earSkin(face, f);
    yield SLICE;
    grown.ears = yield* endAtEars(out, out.ears, f, { over: !!cut.hang });
  }
  // Beards, moustaches and whiskers, from the face's own skin.
  if (skin && style.facial?.length && !level.tail_only) {
    yield;
    face ??= metricSurface(skin, root);
    yield SLICE;
    const nearFace = grid(face.P, .01);
    yield SLICE;
    const skinNear = skinLookup(face, { near: facialBox(f, style.facial.map(name => PHOTO_PIECES.includes(name) ? style[name] : FACIAL_HAIR[name])) });
    yield;
    const names = hair.skeleton.bones.map(b => b.name), skinBones = skin.skeleton.bones;
    const toBones = i => Math.max(0, names.indexOf(skinBones[i]?.name));
    const jaw = names.indexOf('jaw');
    out.facialFrom = out.position.length / 3;
    out.facialIndexFrom = out.index.length;
    out.faceR = face.R;
    for (const name of style.facial) {
      let piece = PHOTO_PIECES.includes(name) ? style[name] : FACIAL_HAIR[name];
      if (!piece) continue;
      const wasExact=piece.exact;
      const balanced = name==='photo_facial'||name==='photo_beard_sides'||name==='photo_lip'||/^(moustache|beard|side_whiskers)/.test(name);
      // The visitor's own whiskers (`fine_facial`, humans.js; Kevin 2026-12-07 "i have mustache
      // selected in the character builder and i dont see a mustache"): a broad-card piece of the
      // town's grown as the photographed beards are (beard_full_1904's recipe), in the same place,
      // as fine hairs, more of them, each turned its own way and some standing further off the
      // skin, thinning at the edges, so it reads as hair up close on the creator's stage.
      if (style.fine_facial && name !== 'photo_facial' && balanced && piece.width_mm > 1.2) piece = { ...piece,
        width_mm: .8, density_width_mm: .8, cover: piece.cover * 2.2, spread: .4, curl: .35, jitter_deg: 22, loft: .8,
        lift_mm: { root: piece.lift_mm.root, tip: piece.lift_mm.tip * 1.25 },
        feather_cm: piece.feather_cm ?? { top: .35, bottom: .45, out: .5 } };
      // A common grooming envelope, including older styles that previously
      // selected whole triangles. Fine strands vary; the two halves' volume
      // and density should not be independent random accidents.
      if (balanced) piece = { ...piece, exact:true, even:piece.even ?? .6,
        feather_cm:piece.feather_cm ?? {top:.12,bottom:.12,out:.12},
        spread:Math.min(.22,piece.spread ?? .3), jitter_deg:piece.jitter_deg ?? 8 };
      // Lashes on the upper lids' own edges (T-3493), free of the skin, rather than combed over it.
      if (piece.lid === 'upper') {
        const edges = lidEdges(face, f).filter(e => e.upper), total = edges.reduce((a, e) => a + e.length, 0);
        // The lid's edge in the skin is its inner margin, against the eyeball; the lid stands
        // a few millimetres thick in front of it. A lash roots at its front rim: the foremost
        // skin a little above the margin at that point.
        const rim = rimFinder(face, f, edges);
        const want = Math.round(level.facial * piece.per_cm * total * 100);
        for (let c = 0; c < want && total > 0; c++) {
          let r = rand() * total, e = edges[0];
          for (const q of edges) { e = q; if ((r -= q.length) <= 0) break; }
          const t = rand(), { root, vertex: vi } = rim(e.pa.clone().lerp(e.pb, t), t < .5 ? e.a : e.b);
          const along = e.pb.clone().sub(e.pa).normalize();
          const at = Math.min(1, Math.max(0, e.across + (t - .5) * e.length * 100 / 2.4));
          // Longest a little outside the middle, short at the inner corner; swept out at the outer.
          const shape = .45 + .55 * Math.sin(Math.PI * Math.min(1, .15 + at * .95));
          const first = out.position.length / 3;
          layLash(out, { root, along, f, side: e.side, length: piece.length_cm / 100 * shape * (.8 + .4 * rand()),
            width: piece.width_mm / 1000 * (.8 + .4 * rand()), rise: piece.rise * (.8 + .4 * rand()), splay: piece.splay * (at - .25),
            segments: Math.max(2, level.segments - 2), weights: weightsOf(skin, vi, toBones), seed: rand(), layer: LASH_LAYER });
          out.cards.push({ first, last: out.position.length / 3, vertex: vi, root, lash: true });
          grown.facial[name] = (grown.facial[name] ?? 0) + 1;
        }
        yield SLICE;
        continue;
      }
      const r = piece.region_cm;
      // T-3553: \`top\` ([[x, y], …] cm, x rising) is a line the piece's roots stay below, run
      // straight between its points: a beard's line up the cheek from the moustache's ends, or
      // the bare skin it leaves under the lower lip.
      const topAt = x => {
        const T = r.top;
        if (!T) return Infinity;
        if (x <= T[0][0]) return T[0][1];
        for (let k = 1; k < T.length; k++) if (x <= T[k][0]) return T[k - 1][1] + (T[k][1] - T[k - 1][1]) * (x - T[k - 1][0]) / (T[k][0] - T[k - 1][0]);
        return T[T.length - 1][1];
      };
      const keep = (c, n, _tri, m = 0) => {
        if(piece.uv_box&&_tri){
          const uv=skin.geometry.attributes.uv,b=piece.uv_box;
          if(!uv)return false;
          const U=_tri.map(i=>uv.getX(i)),V=_tri.map(i=>uv.getY(i));
          if(Math.max(...U)<b[0]||Math.min(...U)>b[2]||Math.max(...V)<b[1]||Math.min(...V)>b[3])return false;
        }
        const l = c.clone().sub(f.o), x = Math.abs(l.dot(f.x)) * 100, y = l.dot(f.y) * 100, z = l.dot(f.z) * 100;
        if (x < r.x[0] - m || x > r.x[1] + m || z < r.z_min - m || z > (r.z_max ?? Infinity)) return false;
        // The band narrows toward its ends, and droops there by \`droop\` cm.
        const t = Math.min(1, Math.max(0, (x - r.x[0]) / (r.x[1] - r.x[0]))), mid = (r.y[0] + r.y[1]) / 2 - (r.droop ?? 0) * t * t;
        const half = (r.y[1] - r.y[0]) / 2 * Math.sqrt(Math.max(0, 1 - t * t * .75));
        if (Math.abs(y - mid) > half + m || y > topAt(x) + m) return false;
        // T-4302: a worn beard's reviewed outline (`facing: 'outline'`) is rooted wherever it lies, round onto the side of the cheek.
        if (piece.facing === 'outline') return n.dot(f.z) > -.3;
        return piece.facing === 'front' ? n.dot(f.z) > .35 : Math.abs(n.dot(f.x)) > .3 && n.dot(f.z) > -.3;
      };
      // An exact piece (T-3456) is kept point by point, not by whole triangles: a band a few
      // millimetres tall otherwise takes only the few skin triangles whose centres fall in it,
      // and its hairs bunch over those triangles in clumps with bare skin between.
      let region = sampler(face, piece.exact ? (c, n, tri) => keep(c, n, tri, .9) : keep, rand,!!piece.contains);
      yield SLICE;
      // T-4302: a moustache grows from the upper lip. Skin the jaw carries (the lower lip and
      // below) takes no root of one, so in speech the whole moustache stays with the upper lip.
      const upper = /^moustache/.test(name) ? s => !s.tri || jawShare(skin, s, toBones, jaw) <= FACIAL_BIND.moustache_jaw_max : null;
      const accepts = s => s&&keep(s.p,s.n)&&(!piece.contains||piece.contains(s.uv))&&(!upper||upper(s));
      if (piece.exact && region.area > 0) {
        const loose = region, trials = 600;
        let hit = 0;
        for (let k = 0; k < trials; k++) { const s = loose.draw(); if (accepts(s)) hit++; }
        region = { area: loose.area * hit / trials, project:loose.project, draw() { for (let k = 0; k < 400; k++) { const s = loose.draw(); if (accepts(s)) return s; } return null; } };
      }
      // The photographed undercoat supplies volume. Fine ribbons must not buy
      // more roots merely because their highlights were made narrower.
      const width = piece.width_mm / 1000, densityWidth=(piece.density_width_mm??piece.width_mm)/1000, len = piece.length_cm / 100;
      // Keep the previous per-style card ceiling. Exact placement spends that
      // allowance more evenly; it does not buy a denser beard on weak machines.
      const areaLimit = balanced && !wasExact
        ? Math.min(region.area,sampler(face,keep,rand).area) : region.area;
      const want = Math.min(piece.max_cards?.[lod]??Infinity,Math.round(level.facial * piece.cover * areaLimit / (densityWidth * len)));
      // An even piece (T-3456, owner 2026-11-07: brows "super clumpy bunchy") spaces its roots
      // apart, a few tries each, so the hairs lie as a smooth band, not in random clumps.
      const spacing = piece.even ? piece.even * Math.sqrt(region.area / Math.max(1, want)) : 0, roots = [];
      let partner = null, pairLength = 1, pairEdge = 1;
      yield SLICE;
      for (let c = 0; c < want; c++) {
        // Rejected pairs still cost projection and spacing searches.
        if (c && (c & 31) === 0) yield SLICE;
        let s = partner; partner = null;
        const paired = !!s;
        s ??= region.draw();
        for (let k = 0; !paired && spacing && s && k < 12 && roots.some(q => q.distanceToSquared(s.p) < spacing * spacing); k++) s = region.draw();
        if (!s) break;
        // T-3553: a feathered piece (`feather_cm`: its top, bottom and outer edges) thins and
        // shortens toward them, so a beard dies away up the cheek as stubble, not at a line.
        let edge = 1;
        if (piece.feather_cm) {
          const l = s.p.clone().sub(f.o), x = Math.abs(l.dot(f.x)) * 100, y = l.dot(f.y) * 100, fc = piece.feather_cm;
          const t = Math.min(1, Math.max(0, (x - r.x[0]) / (r.x[1] - r.x[0]))), mid = (r.y[0] + r.y[1]) / 2 - (r.droop ?? 0) * t * t;
          const half = (r.y[1] - r.y[0]) / 2 * Math.sqrt(Math.max(0, 1 - t * t * .75));
          edge = Math.max(0, Math.min(1, fc.top ? (Math.min(mid + half, topAt(x)) - y) / fc.top : 1, fc.bottom ? (y - mid + half) / fc.bottom : 1, fc.out ? (r.x[1] - x) / fc.out : 1));
          let chance = Math.pow(edge,1.6);
          // Accept/reject a PAIR together, preserving the old expected density.
          // Independent rejection of the second half would break the balance.
          if (balanced) chance /= 2-chance;
          if (!paired && rand() > chance) continue;
        }
        if (balanced && !paired) {
          const mirror = s.p.clone().addScaledVector(f.x,-2*s.p.clone().sub(f.o).dot(f.x));
          const other = region.project(mirror);
          if (accepts(other)) partner = other;
          pairLength = 1 - piece.spread/2 + piece.spread*rand(); pairEdge = edge;
        }
        if (spacing) roots.push(s.p);
        const across = s.p.clone().sub(f.o).dot(f.x);
        const out_ = f.x.clone().multiplyScalar(Math.sign(across) * piece.outward);
        // `fall_ends` turns the hairs along the band: a brow's rise up from the nose, its tail down.
        const t = Math.min(1, Math.max(0, (Math.abs(across) * 100 - r.x[0]) / (r.x[1] - r.x[0])));
        const fall = f.y.clone().multiplyScalar(-(piece.fall_ends ? piece.fall_ends[0] + (piece.fall_ends[1] - piece.fall_ends[0]) * t : piece.fall));
        const taper = piece.taper ? 1 - piece.taper * t : 1;
        const first = out.position.length / 3;
        // T-3553: `jitter_deg` turns each hair its own way about the skin's normal (a beard's
        // hairs do not all lie one way), `loft` stands some further off the skin (its volume),
        // and `grey` is the share of the hairs that have gone grey.
        const way = fall.clone().add(out_);
        if (piece.jitter_deg) way.applyAxisAngle(s.n, (rand() - .5) * 2 * piece.jitter_deg * Math.PI / 180);
        const loft = piece.loft ? 1 + piece.loft * rand() : 1, grey = piece.grey && rand() < piece.grey ? 2 : 0;
        layCard(out, {
          start: s.p, n0: s.n, length: len * taper * (.3 + .7 * (balanced ? pairEdge : edge)) * (balanced ? pairLength*(.97+.06*rand()) : 1 - (piece.spread ?? .3) / 2 + (piece.spread ?? .3) * rand()), segments: Math.max(2, level.segments - 2), width: width * (.8 + .4 * rand()),
          lift: { root: piece.lift_mm.root / 1000, tip: piece.lift_mm.tip / 1000 * loft }, dir: () => way.clone(),
          surface: face, nearest: nearFace, project:piece.contains?region.project:null, reach: .02, rand, curl: piece.curl ?? .12, weights: weightsAt(skin, s.tri, s.bary, toBones) ?? weightsOf(skin, s.vertex, toBones), seed: rand(),
          // A toned piece (`tone`, T-4302) is drawn at that share of the cards' colour: the strand shader's mix( 0.8, 1.1, layer ).
          layer: piece.tone != null ? (piece.tone * .95 - .8) / .3 + (rand() - .5) * .3 : grey + rand(),
        });
        // T-4302: no part of the card left inside the skin beside it (a lip's underside, a fold).
        clearOfSkin(out, first, out.position.length / 3, skinNear);
        out.cards.push({ first, last: out.position.length / 3, vertex: s.vertex, root: s.p, tri: s.tri, bary: s.bary });
        grown.facial[name] = (grown.facial[name] ?? 0) + 1;
        if ((c & 127) === 127) yield;
      }
      yield SLICE;
    }
  }
  // The face's own morphs (T-3493: "her eyelashes dont move"): each facial card moves with the
  // skin under its root (a blink, the jaw), and a lash's tip turns down as its lid shuts.
  const morph = skin && out.cards.length ? facialMorphs(out, skin, f, out.faceR) : null;
  // Where a bald cut's fringe grows (T-3440): the cap's triangles wholly on hair and below the
  // bald line, for the undercoat dressHair lays beneath the cards.
  let undercoat = null;
  if (bald) {
    undercoat = [];
    const q = new THREE.Vector3(), I = scalp.index;
    for (let t = 0; t < I.length; t += 3) {
      const tri = [I[t], I[t + 1], I[t + 2]];
      if (tri.some(i => scalp.bare?.[i])) continue;
      const c = q.set(0, 0, 0);
      for (const i of tri) c.add(new THREE.Vector3().fromArray(scalp.P, 3 * i));
      c.divideScalar(3);
      if (onHair && !onHair(c, null, tri)) continue;
      undercoat.push(...tri);
    }
  }
  return { ...out, grown, frame: f, scalp, undercoat, morph };
}

/**
 * Facial cards' morph targets (T-3493), named as the skin's: the delta of each card's root
 * vertex, in the cards' metric bind pose, for every vertex of the card; for a lash, also the
 * card mirrored about the level through its root, by how far that lid closes against the
 * furthest any lid edge does, so its tip points down when the eye is shut. Only targets that
 * move some card are kept, over the facial vertices only (the scalp's cards take none).
 */
function facialMorphs(out, skin, f, R) {
  const targets = skin.geometry.morphAttributes?.position, dict = skin.morphTargetDictionary;
  // glTF's targets are deltas (morphTargetsRelative); absolute targets are not read.
  if (!targets?.length || !dict || !skin.geometry.morphTargetsRelative) return null;
  const R3 = new THREE.Matrix3().setFromMatrix4(R);
  const from = out.facialFrom, count = out.position.length / 3 - from, d = new THREE.Vector3(), o = new THREE.Vector3();
  const kept = [];
  for (const [name, ti] of Object.entries(dict)) {
    const attr = targets[ti];
    if (!attr) continue;
    // T-4302: a facial root moves with the skin at its own point (its triangle's), a lash with its rim vertex.
    const delta = c => deltaAt(attr, c, d).applyMatrix3(R3);
    let most = 0;
    for (const c of out.cards) if (c.lash) most = Math.max(most, Math.abs(delta(c).dot(f.y)));
    const D = new Float32Array(count * 3);
    let moves = false;
    for (const c of out.cards) {
      const dv = delta(c).clone();
      if (dv.lengthSq() < 1e-12) continue;
      moves = true;
      const shut = c.lash && most > 0 && dv.dot(f.y) < 0 ? Math.min(1, -dv.dot(f.y) / most) : 0;
      for (let v = c.first; v < c.last; v++) {
        o.fromArray(out.position, 3 * v).sub(c.root);
        const m = dv.clone().addScaledVector(f.y, -2 * o.dot(f.y) * shut);
        D.set([m.x, m.y, m.z], 3 * (v - from));
      }
    }
    if (moves) kept.push({ name, D });
  }
  return kept.length ? { from, targets: kept } : null;
}

const STRAND_VERTEX_DECLARE = `
attribute vec3 chiStrandT;
attribute vec4 chiCard;
varying vec4 vChiCard;
varying vec3 vChiHairT;
`;
const STRAND_VERTEX = `
  vChiCard = chiCard;
  {
    vec3 tObj = chiStrandT;
    #ifdef USE_SKINNING
      tObj = ( skinMatrix * vec4( tObj, 0.0 ) ).xyz;
    #endif
    vChiHairT = ( modelViewMatrix * vec4( tObj, 0.0 ) ).xyz;
  }`;
const STRAND_DECLARE = `
uniform vec3 chiCards; // strands per card, opacity, hat band (bind-pose height, m)
uniform float chiHatRim[ ${HAT_SECTORS} ]; // how far above that the hat's edge is, round the head from the face (m)
uniform vec2 chiHatAt;  // the head's axis (x, z)
uniform float chiHairRoot;
varying vec4 vChiCard;
`;
// Cut the card into strands: each its own length, tapering to its tip; under a pixel, its mean.
const STRAND_COLOR = `
  {
    float s = vChiCard.x * chiCards.x;
    // Take derivatives before the non-uniform discard at the brim.
    float rate = fwidth( s );
    float unresolved = smoothstep( 1.25, 4.5, rate );
    // The brim's lower edge at this place round the head (hatBand, below).
    vec2 hatDir = vChiSkinP.xz - chiHatAt;
    float hatTurn = ( atan( hatDir.x, hatDir.y + 0.00001 ) / 6.2831853 + 1.0 ) * ${HAT_SECTORS}.0;
    int hatK = int( hatTurn );
    float hatY = chiCards.z + mix( chiHatRim[ hatK % ${HAT_SECTORS} ], chiHatRim[ ( hatK + 1 ) % ${HAT_SECTORS} ], fract( hatTurn ) );
    if ( vChiSkinP.y > hatY ) discard;
    float id = floor( s );
    float h = chiSkinHash( vec3( id + 0.5, vChiCard.z * 97.0, 3.7 ) );
    float h2 = chiSkinHash( vec3( id + 11.5, vChiCard.z * 53.0, 1.3 ) );
    float tipAt = 1.0 - h * 0.45;
    // One sample of a strand id cannot represent several neighbouring tips.
    // Use the mean length (uniformly 0.55..1) for their taper as they recede.
    float along = vChiCard.y / mix( tipAt, 0.775, unresolved );
    float wave = ( chiSkinNoise( vec3( id * 1.7, vChiCard.y * 5.0, vChiCard.z * 31.0 ) ) - 0.5 ) * 0.7 * vChiCard.y;
    float f = abs( fract( s + wave ) - 0.5 ) * 2.0;
    // A solid core; the strands part toward the tip and the card's two edges.
    float edgeX = 1.0 - abs( vChiCard.x * 2.0 - 1.0 );
    // ...and at the root, so a card grows out of the skin or cap with no edge to it.
    float thin = smoothstep( 0.5, 1.0, along ) * ( 1.6 - edgeX ) + 1.0 - smoothstep( 0.0, 0.18, vChiCard.y );
    float w = clamp( 1.08 - thin * 0.8, 0.18, 1.08 );
    float aa = clamp( rate * 1.5, 0.04, 1.0 );
    float cov = ( 1.0 - smoothstep( w - aa, w + aa, f ) ) * ( 1.0 - smoothstep( 0.97, 1.0, along ) );
    float tipFade = mix( smoothstep( 0.7, 1.0, along ), smoothstep( 0.55, 1.0, vChiCard.y ), unresolved );
    float mean = clamp( w, 0.0, 1.0 ) * ( 1.0 - tipFade );
    cov = mix( cov, mean, smoothstep( 0.5, 1.5, rate ) );
    diffuseColor.a *= cov * chiCards.y;
    // Darker at the roots and in the lower layers, lighter strand to strand.
    float root = mix( chiHairRoot, 1.0, smoothstep( 0.0, 0.55, vChiCard.y ) );
    float streak = chiSkinNoise( vec3( s * 1.3, vChiCard.y * 3.0, vChiCard.z * 17.0 ) );
    // A layer of 2 or more (T-3553) is a grey hair: the same card, its colour gone to grey.
    float greyHair = step( 1.5, vChiCard.w );
    // Keep the card's own depth and root shading. Average only the subpixel
    // variation and blend covered roots into the shade below a worn brim.
    float pigment = mix( 0.8 + 0.3 * h2 + 0.25 * streak, 1.075, unresolved );
    float brim = mix( 0.6, 1.0, smoothstep( 0.0, 0.045, hatY - vChiSkinP.y ) );
    diffuseColor.rgb *= pigment * brim * root * mix( 0.8, 1.1, vChiCard.w - 2.0 * greyHair );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0, 0.93, 0.84 ) * ( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) * 1.7 + 0.03 ), greyHair * 0.75 );
  }`;
// A card is lit as the scalp under it: both faces take its outward normal.
const STRAND_NORMAL = `
  normal = normalize( normal * faceDirection );`;

function strandMaterial(colour, personKey, dynamic = false, rootShade = .5) {
  // Per-body uniforms: two actors/LODs of one person must not move or clip each
  // other's hair. The compiled program is still shared through its stable key.
  const m = new THREE.MeshStandardMaterial({ name: 'hair_cards', color: new THREE.Color().setRGB(...colour, THREE.LinearSRGBColorSpace),
    // Use the renderer's existing multisampling for strand edges. Alpha hashing
    // without temporal accumulation turned quiet updos into noisy stippled hair;
    // with MSAA off the original deterministic cutoff remains the cheap fallback.
    roughness: .62, metalness: 0, side: THREE.DoubleSide, alphaTest: .5, alphaToCoverage: true });
  keepCanvasOpaque(m);
  const G = STRAND_GLSL;
  const uniforms = {
    chiSkinRest: { value: new THREE.Matrix4() },
    chiHair: { value: new THREE.Vector4(HAIR.primary * CARDS.sheen, HAIR.secondary * CARDS.sheen, HAIR.shift, HAIR.roughness_floor) },
    chiCards: { value: new THREE.Vector3(CARDS.strands, 1, NO_CLIP) },
    chiHairRoot: { value:rootShade },
    chiHatRim: { value: NO_RIM }, chiHatAt: { value: new THREE.Vector2() },
  };
  if (dynamic) uniforms.chiHairMotion = { value: new THREE.Vector4(0, 0, 0, 1) };
  const motion = dynamic ? `
    // Root vertices stay exact. Only free tips bend, outward from the scalp;
    // the existing hat-band clipping then sees the displaced position.
    vec3 chiSway = vec3(chiHairMotion.x, 0.0, chiHairMotion.y) * chiCard.y * chiCard.y * chiHairFree;
    vec3 chiOut = normalize(normal);
    chiSway -= chiOut * min(dot(chiSway, chiOut), 0.0);
    transformed += chiSway;
  ` : '';
  chainPatch(m, KEY + (dynamic ? '-motion' : ''), uniforms, shader => {
    shader.vertexShader = G.VERTEX_DECLARE + STRAND_VERTEX_DECLARE + (dynamic ? 'uniform vec4 chiHairMotion;\nattribute float chiHairFree;\n' : '') + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>${motion}${G.VERTEX}${dynamic ? 'vChiSkinP = (chiSkinRest * vec4(transformed, 1.0)).xyz;' : ''}${STRAND_VERTEX}`);
    shader.fragmentShader = G.HAIR_DECLARE + STRAND_DECLARE + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>${STRAND_COLOR}${G.HAIR_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${G.HAIR_ROUGHNESS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${STRAND_NORMAL}${G.HAIR_NORMAL}`)
      .replace(G.PHYSICAL, `${G.PHYSICAL}${G.HAIR_LIGHT}`);
  });
  // T-4324 (H39): this coverage stays unsharpened on the multisampled canvas (on unless `?hairedge=sharpened`).
  if (strandEdgeMode() === 'filtered') applyFilteredStrandEdge(m);
  m.userData.chiCards = uniforms.chiCards;
  m.userData.chiHatRim = uniforms.chiHatRim; m.userData.chiHatAt = uniforms.chiHatAt;
  m.userData.chiHairMotion = uniforms.chiHairMotion ?? null;
  return m;
}

/**
 * The lower edge, round the head, of a hat that sits on it (the cap's bind pose, metres from
 * the root): `y` its lowest point, `rim` how far above that it is, round the head's axis `at` (x, z) from the face.
 * A derby's brim dips before and behind and lifts at the sides. Cut level at its lowest point,
 * the strands stopped a finger's breadth under the brim over each ear, in a hard line with the
 * bare cap above it (T-3553, John Glessner, 2027-01-02). The hat is skinned with its own inverse binds (driver-livery.js), so its
 * vertices are carried into the cap's bind pose through the head bone both share.
 */
export function hatBand(hat, hair, root, frame) {
  const hi = hat.skeleton?.bones.findIndex(b => b.name === 'head') ?? -1, bi = hair.skeleton.bones.findIndex(b => b.name === 'head');
  const p = hat.geometry?.attributes?.position;
  if (hi < 0 || bi < 0 || !p) return null;
  root.updateMatrixWorld(true);
  const s = hair.skeleton;
  const M = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(s.bones[0].matrixWorld).multiply(s.boneInverses[0])
    .multiply(s.boneInverses[bi].clone().invert()).multiply(hat.skeleton.boneInverses[hi]).multiply(hat.bindMatrix);
  const v = new THREE.Vector3(), cz = (frame.head.z + frame.o.z) / 2;
  const rim = new Float64Array(HAT_SECTORS).fill(Infinity), turn = Math.PI * 2 / HAT_SECTORS;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(M);
    const dx = v.x - frame.head.x, dz = v.z - cz, r2 = dx * dx + dz * dz;
    if (r2 >= .11 * .11) continue;
    // Near the axis a point belongs to no one side: the crown's, or a hood's, top.
    if (r2 < .05 * .05) continue;
    const k = Math.round(Math.atan2(dx, dz) / turn + HAT_SECTORS) % HAT_SECTORS;
    rim[k] = Math.min(rim[k], v.y);
  }
  const low = Math.min(...rim), at = [frame.head.x, cz];
  if (!Number.isFinite(low)) return null;
  // A side with no brim this near the head (a derby's, behind) shows only its crown: it takes its
  // neighbours' brim. With more than a third so, the hat is no brim round the head: cut level, as before.
  const known = rim.map(y => (y < low + HAT_BRIM_M ? 1 : 0)), shown = known.reduce((a, k) => a + k, 0);
  if (shown < HAT_SECTORS * 2 / 3) return { y: low, rim: NO_RIM, at };
  for (let k = 0; k < HAT_SECTORS; k++) if (!known[k]) {
    let p = 1, q = 1;
    while (!known[(k - p + HAT_SECTORS) % HAT_SECTORS]) p++;
    while (!known[(k + q) % HAT_SECTORS]) q++;
    rim[k] = (rim[(k - p + HAT_SECTORS) % HAT_SECTORS] * q + rim[(k + q) % HAT_SECTORS] * p) / (p + q);
  }
  return { y: low, rim: Array.from(rim, y => y - low), at };
}

// The hair_bun cap's texture: where clean hair lies (uv centre) and how much of it a radian
// round the head takes (T-3553, the place a bun turned to the crown left behind).
const BUN_PATCH_UV = Object.freeze({ u: .74, v: .29, span: .09 });
const photoHairlines = new WeakMap();

/** Lower the stock front hairline to the frontal reference, preserving its
 * own strand texture and silhouette. No new triangles, texture or draw call;
 * the crown, bun and back keep their existing period style at every LOD.
 * Frontal landmarks estimate the hairline; unseen volume remains reconstructed.
 */
export function fitPhotoHairline(root, face) {
  if (face?.hair_projection?.hairline_reliable === false) return null;
  if (face?.sex !== 'female' || face.population === 'child'
      || face.historical && face.historical.shape_mode !== 'new_photo_fit') return null;
  let hair=null,skin=null;
  root.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    if(/^hair($|__)/.test(o.material?.name??'')&&(!hair||o.geometry.attributes.position.count>hair.geometry.attributes.position.count))hair=o;
    if(/^skin($|__)/.test(o.material?.name??'')&&(!skin||o.geometry.attributes.position.count>skin.geometry.attributes.position.count))skin=o;
  });
  if(!hair?.visible||!skin||hair.userData.chiPhotoHairline)return null;
  const f=headFrame(skin,root);if(!f)return null;
  const bones=skin.skeleton.bones,a=bones.findIndex(b=>b.name==='eye_l'),b=bones.findIndex(b=>b.name==='eye_r');
  const gap=a>=0&&b>=0?boneRest(skin,root,a).distanceTo(boneRest(skin,root,b)):.062;
  const eyes=face.eyes?.centres_uv,top=face.hair_projection?.hairline_v;
  const ratio=eyes&&Number.isFinite(top)?((eyes[0][1]+eyes[1][1])*.5-top)/Math.max(.05,Math.abs(eyes[0][0]-eyes[1][0])):.9;
  const line=Math.min(.075,Math.max(.042,ratio*gap)),src=hair.geometry,key=`${face.id}:${line.toFixed(5)}`;
  let cache=photoHairlines.get(src);
  if(!cache){cache=new Map();photoHairlines.set(src,cache);src.addEventListener('dispose',()=>{for(const g of cache.values())g.dispose();cache.clear();});}
  let geometry=cache.get(key);
  if(!geometry){
    const scalp=metricSurface(hair,root),uv=src.attributes.uv,mask=capMask(hair.material);
    const coords=P=>Array.from({length:P.length/3},(_,i)=>{const d=new THREE.Vector3().fromArray(P,3*i).sub(f.o);return[d.dot(f.x),d.dot(f.y),d.dot(f.z)];});
    const used=new Set(scalp.index),local=coords(scalp.P),front=local.filter(([x,y,z],i)=>used.has(i)&&Math.abs(x)<.04&&z>-.05&&y>.03&&y<.13&&(!mask||mask(uv.getX(i),uv.getY(i))>.5));
    if(!front.length)return null;
    const edge=front.map(p=>p[1]).sort((a,b)=>a-b),native=edge[Math.floor(edge.length*.1)],drop=Math.max(0,native-line);
    const forehead=[],R=restMatrix(skin,root),Rn=new THREE.Matrix3().getNormalMatrix(R),sp=skin.geometry.attributes.position,sn=skin.geometry.attributes.normal,v=new THREE.Vector3(),normal=new THREE.Vector3();
    for(let i=0;i<sp.count;i++){
      v.fromBufferAttribute(sp,i).applyMatrix4(R).sub(f.o);const x=v.dot(f.x),y=v.dot(f.y),z=v.dot(f.z);
      if (!(Math.abs(x)<.08&&y>.025&&y<.14&&z>-.045)) continue;
      normal.copy(f.z);if(sn)normal.fromBufferAttribute(sn,i).applyMatrix3(Rn).normalize();
      if(normal.dot(f.z)>.1)forehead.push([x,y,z,normal.dot(f.x),normal.dot(f.y),normal.dot(f.z)]);
    }
    geometry=new THREE.BufferGeometry();geometry.setIndex(src.index?.clone()??null);
    for(const [name,attribute]of Object.entries(src.attributes))geometry.setAttribute(name,name==='normal'?new THREE.Float32BufferAttribute(new Float32Array(attribute.count*3),3):name==='position'?movablePosition(attribute):attribute);
    const attr=geometry.attributes.position,inv=scalp.R.clone().invert();
    for(let i=0;i<local.length;i++){
      const [x,y,z]=local[i],w=smooth(-.065,-.012,z)*(1-smooth(.04,.085,Math.abs(x)))*smooth(.025,.05,y)*(1-smooth(native+.02,native+.06,y));
      if(!used.has(i)||w<.001||drop<.001)continue;
      const up=y-drop*w,p=new THREE.Vector3().fromArray(scalp.P,3*i).addScaledVector(f.y,up-y);
      // Keep the same ordered three supports. A tie inserts before its
      // peer, except once the third slot is occupied at that distance.
      let d0=Infinity,d1=Infinity,d2=Infinity,z0=0,z1=0,z2=0;
      for (const q of forehead) {
        const d = (q[0]-x)**2+(q[1]-up)**2;
        if (d >= d2) continue;
        if (d <= d1) {
          d2=d1; z2=z1;
          if (d <= d0) { d1=d0; z1=z0; d0=d; z0=q[2]; }
          else { d1=d; z1=q[2]; }
        } else { d2=d; z2=q[2]; }
      }
      if (forehead.length) {
        const a=1/Math.max(1e-8,d0), b=1/Math.max(1e-8,d1), c=1/Math.max(1e-8,d2);
        p.addScaledVector(f.z,((a*z0+b*z1+c*z2)/(a+b+c)+.0018-z)*w);
      }
      p.applyMatrix4(inv);attr.setXYZ(i,p.x,p.y,p.z);
    }
    // Lowering the edge must also keep the whole frontal cap outside the fitted
    // forehead. A weighted depth alone left parts of its triangles 2.5 mm inside
    // real exported heads. Keep 3.8 mm of ease, in metres, using their own skin.
    const head = new Float64Array(forehead.length * 3);
    for (let j = 0; j < forehead.length; j++) {
      const q = forehead[j];
      head[3 * j] = q[0]; head[3 * j + 1] = q[1]; head[3 * j + 2] = q[2];
    }
    const closest = nearestHead(head, Array.from(forehead.keys()));
    for(const i of used){
      v.fromBufferAttribute(attr,i).applyMatrix4(scalp.R).sub(f.o);
      let x=v.dot(f.x),y=v.dot(f.y),z=v.dot(f.z);
      if(Math.abs(x)>.08||y<.03||y>.14||z<-.065)continue;
      let changed=false;
      for(let pass=0;pass<2;pass++){
        const nearest = forehead[closest(x, y, z)];
        if(!nearest)break;
        const gap=(x-nearest[0])*nearest[3]+(y-nearest[1])*nearest[4]+(z-nearest[2])*nearest[5];
        // Without a lift, a second pass would find the same point.
        if (!(gap < .0038)) break;
        const lift=.0038-gap;x+=lift*nearest[3];y+=lift*nearest[4];z+=lift*nearest[5];changed=true;
      }
      if(changed){v.copy(f.o).addScaledVector(f.x,x).addScaledVector(f.y,y).addScaledVector(f.z,z).applyMatrix4(inv);attr.setXYZ(i,v.x,v.y,v.z);}
    }
    // computeVertexNormals accumulates small triangle cross-products before it
    // normalizes them. Accumulating into normalized Int16 rounds many to zero.
    attr.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();cache.set(key,geometry);
  }
  hair.geometry=geometry;hair.userData.chiPhotoHairline={face:face.id,line_m:line,addedTriangles:0};
  return hair.userData.chiPhotoHairline;
}

// T-4325. Neighbouring head vertices come in runs in the exports.
// Reject a whole run only when its closest possible distance cannot
// beat the current match. Visit the rest in order to preserve seam ties.
function nearestHead(P, points) {
  const run = 24, boxes = new Float64Array(Math.ceil(points.length / run) * 6);
  for (let i = 0, b = 0; i < points.length; i += run, b += 6) {
    boxes[b] = boxes[b + 1] = boxes[b + 2] = Infinity;
    boxes[b + 3] = boxes[b + 4] = boxes[b + 5] = -Infinity;
    for (let j = i; j < Math.min(i + run, points.length); j++) {
      for (let k = 0; k < 3; k++) {
        const v = P[3 * points[j] + k];
        boxes[b + k] = Math.min(boxes[b + k], v);
        boxes[b + 3 + k] = Math.max(boxes[b + 3 + k], v);
      }
    }
  }
  return (x, y, z) => {
    let best = -1, distance = Infinity;
    for (let i = 0, b = 0; i < points.length; i += run, b += 6) {
      const dx = Math.max(0, boxes[b] - x, x - boxes[b + 3]);
      const dy = Math.max(0, boxes[b + 1] - y, y - boxes[b + 4]);
      const dz = Math.max(0, boxes[b + 2] - z, z - boxes[b + 5]);
      if (dx * dx + dy * dy + dz * dz >= distance) continue;
      for (let k = i, end = Math.min(i + run, points.length); k < end; k++) {
        const j = points[k];
        const d = (x - P[3 * j]) ** 2 + (y - P[3 * j + 1]) ** 2 + (z - P[3 * j + 2]) ** 2;
        if (d < distance) { distance = d; best = j; }
      }
    }
    return best;
  };
}

// A child keeps its native head and eyes. Only the existing cap needs
// clearance: the native Light review found it up to 1.15 mm inside the skull.
// Work in build slices and retain the same UVs, indices and vertex count.
const childHairCaps = new WeakMap();
export function fitChildHairCap(root, face, cut) { return drive(fitChildHairCapSteps(root, face, cut)); }
export function* fitChildHairCapSteps(root, face, cut) {
  if (face?.population !== 'child' || root?.userData?.chiLikenessSkin) return null;
  let hair = null, skin = null;
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (/^hair($|__)/.test(o.material?.name ?? '') && (!hair || o.geometry.attributes.position.count > hair.geometry.attributes.position.count)) hair = o;
    if (/^skin($|__)/.test(o.material?.name ?? '') && (!skin || o.geometry.attributes.position.count > skin.geometry.attributes.position.count)) skin = o;
  });
  if (!hair?.visible || !skin || hair.userData.chiPhotoChildCap) return null;
  const curls = cut === 'girl_curls_1812' && hair.material.name === 'hair__makehuman_short04';
  const source = hair.geometry, key = `${face.id}:${skin.geometry.uuid}:${curls}`, ease = .0025;
  let cache = childHairCaps.get(source);
  if (!cache) {
    cache = new Map(); childHairCaps.set(source, cache);
    source.addEventListener('dispose', () => { for (const g of cache.values()) g.dispose(); cache.clear(); });
  }
  let geometry = cache.get(key);
  if (!geometry) {
    const f = headFrame(skin, root); if (!f) return null;
    const scalp = metricSurface(hair, root), head = metricSurface(skin, root), points = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < head.count; i++) {
      v.fromArray(head.P, 3 * i).sub(f.o);
      if (v.dot(f.y) > 0 && v.lengthSq() < .2 ** 2) points.push(i);
    }
    if (!points.length) return null;
    const nearest = nearestHead(head.P, points);
    geometry = new THREE.BufferGeometry(); geometry.setIndex(source.index?.clone() ?? null);
    for (const [name, attr] of Object.entries(source.attributes)) geometry.setAttribute(name,
      name === 'normal' ? new THREE.Float32BufferAttribute(new Float32Array(attr.count * 3), 3) : name === 'position' ? movablePosition(attr) : attr);
    const position = geometry.attributes.position, inverse = scalp.R.clone().invert();
    let count = 0;
    for (const i of new Set(scalp.index)) {
      v.fromArray(scalp.P, 3 * i).sub(f.o);
      if (v.dot(f.y) < .025 || v.lengthSq() > .2 ** 2) continue;
      let x = scalp.P[3 * i], y = scalp.P[3 * i + 1], z = scalp.P[3 * i + 2], moved = false;
      if (curls) {
        // Ease the stock straight edge down into two shallow arcs either
        // side of the part. Fade into the crown and temples before fitting
        // clearance so the cap and its rooted curls still share one surface.
        const across = Math.abs(v.dot(f.x)), up = v.dot(f.y);
        const front = smooth(-.032, -.005, v.dot(f.z)) * (1 - smooth(.067, .094, up)) * smooth(.025, .055, up);
        const drop = front * (.003 * (1 - smooth(0, .018, across)) + .006 * smooth(.017, .048, across));
        if (drop > 0) { x -= f.y.x * drop; y -= f.y.y * drop; z -= f.y.z * drop; moved = true; }
      }
      for (let pass = 0; pass < 2; pass++) {
        const best = nearest(x, y, z);
        if (best < 0) break;
        const nx = head.N[3 * best], ny = head.N[3 * best + 1], nz = head.N[3 * best + 2];
        const gap = (x - head.P[3 * best]) * nx + (y - head.P[3 * best + 1]) * ny + (z - head.P[3 * best + 2]) * nz;
        if (!(gap < ease)) break;
        const lift = ease - gap; x += nx * lift; y += ny * lift; z += nz * lift; moved = true;
      }
      if (moved) { v.set(x, y, z).applyMatrix4(inverse); position.setXYZ(i, v.x, v.y, v.z); }
      if ((++count & 127) === 0) yield;
    }
    position.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    cache.set(key, geometry);
  }
  hair.geometry = geometry;
  return hair.userData.chiPhotoChildCap = { face: face.id, clearance_m: ease, addedTriangles: 0 };
}
const turnedBuns = new WeakMap();

/** A geometry of `src`'s triangles `tris` (indices into src) alone; `from` maps its points back to src's. */
// A position the fits below may move. Exported positions are normalized Int16 on the body's
// own box, and three.js writes a value past that box's edge by wrapping it: a crown point
// lifted 3 mm over the top of the box came back at the bottom, at the feet, and drew a thin
// line from the head to the ground (John H. Hamline jr., child_boy_1904 far levels). Moved
// positions are kept as plain floats, so a lift is only ever a lift.
function movablePosition(attr) {
  if (!attr.normalized) return attr.clone();
  const out = new THREE.Float32BufferAttribute(new Float32Array(attr.count * attr.itemSize), attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let c = 0; c < attr.itemSize; c++) out.setComponent(i, c, attr.getComponent(i, c));
  return out;
}

function sub(src, tris) {
  const from = [...new Set(tris)], at = new Map(from.map((i, k) => [i, k]));
  const geometry = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) {
    if (name === 'position' && attr.normalized) {   // moved below: plain floats (movablePosition)
      const out = new THREE.Float32BufferAttribute(new Float32Array(from.length * attr.itemSize), attr.itemSize);
      from.forEach((i, k) => { for (let c = 0; c < attr.itemSize; c++) out.setComponent(k, c, attr.getComponent(i, c)); });
      geometry.setAttribute(name, out); continue;
    }
    const out = new attr.array.constructor(from.length * attr.itemSize);
    from.forEach((i, k) => { for (let c = 0; c < attr.itemSize; c++) out[k * attr.itemSize + c] = attr.array[i * attr.itemSize + c]; });
    geometry.setAttribute(name, new THREE.BufferAttribute(out, attr.itemSize, attr.normalized));
  }
  geometry.setIndex(tris.map(i => at.get(i)));
  return { geometry, from };
}   // source cap geometry -> Map(degrees -> { cap, knot })

/**
 * T-3553: wear the hair cap's own bun high on the crown, where a portrait shows a top knot.
 * The bun is the cap beyond 11 cm from the middle of the head (the skull's own hair lies inside
 * that). Its triangles are copied whole into a knot of their own, turned rigidly by `deg` about
 * the face's x axis through the middle of the head, up over the back to the crown; in the cap's
 * copy the bun's points are laid down on the skull, so no second knot stays behind. Both copies
 * share the cap's skeleton, material and texture, and are shared by every figure wearing that
 * cap and turn.
 */
function bunToCrown(root, deg, knot = 1, puff = 0) {
  const caps = [];
  root.traverse(o => { if (o.isSkinnedMesh && /^hair($|__)/.test(o.material?.name ?? '')) caps.push(o); });
  for (const o of caps) {
    const src = o.geometry;
    let byDeg = turnedBuns.get(src);
    if (!byDeg) { byDeg = new Map(); turnedBuns.set(src, byDeg); }
    let made = byDeg.get(`${deg}/${knot}/${puff}`);
    if (!made) {
      const f = headFrame(o, root);
      if (!f) continue;
      const R = restMatrix(o, root), Ri = R.clone().invert(), Rn = new THREE.Matrix3().getNormalMatrix(R), Rni = new THREE.Matrix3().getNormalMatrix(Ri);
      const mid = f.o.clone().addScaledVector(f.y, .03).addScaledVector(f.z, -.085);
      const p = src.attributes.position, v = new THREE.Vector3();
      // The bun is the hair within 38 degrees of its own axis, seen from the middle of the head
      // (the axis runs to the middle of the hair standing more than 8.5 cm out behind): its
      // coil and the foot it is pinned to the skull by. The cap has no hair of its own under
      // it. The scalp is the skin's points round the head.
      let skin = null;
      root.traverse(m => { if (!skin && m.isSkinnedMesh && /^skin($|__)/.test(m.material?.name ?? '')) skin = m; });
      if (!skin) continue;
      const Rs = restMatrix(skin, root), sp = skin.geometry.attributes.position, scalp = [];
      for (let i = 0; i < sp.count; i++) {
        v.fromBufferAttribute(sp, i).applyMatrix4(Rs);
        if (v.distanceTo(mid) < .13 && v.clone().sub(mid).dot(f.y) > -.07) scalp.push(v.x, v.y, v.z);
      }
      const near = new Int32Array(p.count), inBun = new Uint8Array(p.count);
      const axis = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        const d = v.fromBufferAttribute(p, i).applyMatrix4(R).sub(mid);
        if (d.length() > .085 && d.dot(f.z) < -.035) axis.add(d);
      }
      if (!axis.lengthSq()) { byDeg.set(`${deg}/${knot}/${puff}`, null); continue; }
      axis.normalize();
      const cone = Math.cos(38 * Math.PI / 180);
      for (let i = 0; i < p.count; i++) {
        const d = v.fromBufferAttribute(p, i).applyMatrix4(R).sub(mid);
        inBun[i] = d.dot(axis) > cone * d.length() ? 1 : 0;
        if (!inBun[i]) continue;
        d.add(mid);
        let best = Infinity;
        for (let k = 0; k < scalp.length; k += 3) {
          const dx = scalp[k] - d.x, dy = scalp[k + 1] - d.y, dz = scalp[k + 2] - d.z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < best) { best = d2; near[i] = k; }
        }
      }
      const I = src.index ? src.index.array : Uint32Array.from({ length: p.count }, (_, i) => i);
      const tris = [];
      for (let t = 0; t < I.length; t += 3) if (inBun[I[t]] && inBun[I[t + 1]] && inBun[I[t + 2]]) tris.push(I[t], I[t + 1], I[t + 2]);
      if (!tris.length) { byDeg.set(`${deg}/${knot}/${puff}`, null); continue; }
      const q = new THREE.Quaternion().setFromAxisAngle(f.x, deg * Math.PI / 180);
      // The bun's own middle; the knot is drawn smaller than the low bun, and sits that much
      // nearer the skull.
      const c = new THREE.Vector3(); let nc = 0;
      for (let i = 0; i < p.count; i++) if (inBun[i]) { c.add(v.fromBufferAttribute(p, i).applyMatrix4(R)); nc++; }
      c.multiplyScalar(1 / nc);
      const toC = c.clone().sub(mid), scale = knot ?? 1, inward = 1 - (1 - scale) * .45;
      // The knot: the bun's triangles, turned whole.
      const geo = sub(src, tris).geometry;
      const kp = geo.attributes.position, kn = geo.attributes.normal;
      for (let k = 0; k < kp.count; k++) {
        v.fromBufferAttribute(kp, k).applyMatrix4(R).sub(c).multiplyScalar(scale).addScaledVector(toC, inward).applyQuaternion(q).add(mid).applyMatrix4(Ri);
        kp.setXYZ(k, v.x, v.y, v.z);
        if (kn) { v.fromBufferAttribute(kn, k).applyMatrix3(Rn).applyQuaternion(q).applyMatrix3(Rni).normalize(); kn.setXYZ(k, v.x, v.y, v.z); }
      }
      geo.computeBoundingSphere();
      // Where the bun stood, out to 50 degrees from its axis, the cap's texture is dark with the
      // hair running into the bun's foot. The cap leaves those triangles out; a patch of its own
      // takes them, the bun's points laid down on the scalp 7 mm off its nearest point, worn as
      // plain hair drawn up to the knot: a piece of the cap's texture (BUN_PATCH_UV, clean hair
      // on the cap's right half) laid flat across the back of the head.
      const wide = Math.cos(50 * Math.PI / 180), side = f.x, upward = axis.clone().cross(f.x).normalize();
      if (upward.dot(f.y) < 0) upward.negate();
      const inPatch = new Uint8Array(p.count);
      for (let i = 0; i < p.count; i++) { const d = v.fromBufferAttribute(p, i).applyMatrix4(R).sub(mid); inPatch[i] = d.dot(axis) > wide * d.length() ? 1 : 0; }
      const capTris = [], patchTris = [];
      for (let t = 0; t < I.length; t += 3) (inPatch[I[t]] || inPatch[I[t + 1]] || inPatch[I[t + 2]] ? patchTris : capTris).push(I[t], I[t + 1], I[t + 2]);
      const cap = src.clone();
      cap.setIndex(capTris);
      const patch = sub(src, patchTris), pp = patch.geometry.attributes.position, pu = patch.geometry.attributes.uv, pn = patch.geometry.attributes.normal, s = new THREE.Vector3();
      patch.from.forEach((i, k) => {
        const d = v.fromBufferAttribute(p, i).applyMatrix4(R).sub(mid).normalize();
        if (pu) pu.setXY(k, BUN_PATCH_UV.u + d.dot(side) * BUN_PATCH_UV.span, BUN_PATCH_UV.v - d.dot(upward) * BUN_PATCH_UV.span);
        if (!inBun[i]) return;
        s.fromArray(scalp, near[i]);
        v.copy(s).sub(mid).setLength(.007).add(s).applyMatrix4(Ri);
        pp.setXYZ(k, v.x, v.y, v.z);
        if (pn) { v.copy(s).sub(mid).applyMatrix3(Rni).normalize(); pn.setXYZ(k, v.x, v.y, v.z); }
      });
      // Every laid-down triangle faces out (a bun's inner coil, laid flat, would show its back,
      // and a double-sided back face is lit dark).
      const pi = patch.geometry.index.array, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
      for (let t = 0; t < pi.length; t += 3) {
        A.fromBufferAttribute(pp, pi[t]).applyMatrix4(R); B.fromBufferAttribute(pp, pi[t + 1]).applyMatrix4(R); C.fromBufferAttribute(pp, pi[t + 2]).applyMatrix4(R);
        const out = A.clone().add(B).add(C).multiplyScalar(1 / 3).sub(mid);
        if (B.sub(A).cross(C.sub(A)).dot(out) < 0) { const x = pi[t + 1]; pi[t + 1] = pi[t + 2]; pi[t + 2] = x; }
      }
      // T-3553: hair worn full (`cap_puff`, Sarah Grey's updo on her sheet): the cap, its patch
      // and the knot stand off the skull, as a fraction of their distance from the head's middle,
      // most at the sides and back, none at the hairline over the brow and little at the nape. One field moves all
      // three, so they still meet where they met.
      if (puff) {
        const d = new THREE.Vector3(), u = new THREE.Vector3();
        for (const g of [cap, patch.geometry, geo]) {
          const a = g.attributes.position;
          for (let k = 0; k < a.count; k++) {
            d.fromBufferAttribute(a, k).applyMatrix4(R).sub(mid);
            u.copy(d).normalize();
            const w = puff * (1 - smooth(-.1, .55, u.dot(f.z))) * smooth(-.75, -.25, u.dot(f.y));
            d.multiplyScalar(1 + w).add(mid).applyMatrix4(Ri);
            a.setXYZ(k, d.x, d.y, d.z);
          }
          g.computeBoundingSphere();
        }
      }
      patch.geometry.computeBoundingSphere();
      cap.computeBoundingSphere();
      made = { cap, knot: geo, patch: patch.geometry };
      byDeg.set(`${deg}/${knot}/${puff}`, made);
    }
    if (!made) continue;
    o.geometry = made.cap;
    for (const [g, name] of [[made.knot, 'top_knot'], [made.patch, 'bun_patch']]) {
      const k = new THREE.SkinnedMesh(g, o.material);
      k.name = `${o.name}_${name}`;
      k.bind(o.skeleton, o.bindMatrix);
      k.frustumCulled = o.frustumCulled;
      o.parent.add(k);
    }
  }
}

const built = new WeakMap();   // source geometry -> Map(person key -> geometry)
const uncut = new WeakMap();   // T-3553: a cap drawn in under the ears -> the cap it was made from
/** The cap a figure's strands grow from: its own, before it was drawn in under the ears. */
export const capBeforeEars = hair => uncut.get(hair.geometry) ?? hair.geometry;
const solidCaps = new WeakMap();   // T-4297: a cap's material -> Map(colour -> its solid twin under cards)

/**
 * Give one cloned figure its strand cards. Call after the body is cloned (and varied).
 * `person` keys the seed and the material; `year` picks an era default; `style` overrides both (tests).
 * Returns { mesh, grown }, an owned cap-only material handle at far levels, or null.
 */
export function dressHair(root, options) { return drive(dressHairSteps(root, options)); }

/** T-3639: dressHair in steps (growHairSteps), for a build taken a frame at a time. */
export function* dressHairSteps(root, { lod = 0, person = null, year = null, style: given = null, budgeted = false } = {}) {
  if (!root) return null;
  let style = given ?? hairFor(person, year);
  if (!style) return null;
  const photo=root.userData?.chiPhotoFace;
  const sourceHair=photo?.reference_pool&&!photo.customize_colour;
  if(photo?.historical?.hair_style)style={...style,...photo.historical.hair_style};
  // New fictional references keep the hair colour visible in their creation
  // source. Tint the existing cap even at low LOD or when no cards are grown.
  // A visitor's selected hair colour and curated portrait hair retain priority.
  if(sourceHair&&photo.hair_projection?.fallback_gain){
    const made=new Map();
    root.traverse(o=>{if(!o.isMesh||!/^hair($|__)/.test(o.material?.name??'')||o.userData.chiPhotoHairTint)return;
      const was=o.material;let material=made.get(was);
      if(!material){material=was.clone();material.onBeforeCompile=was.onBeforeCompile;material.customProgramCacheKey=was.customProgramCacheKey;material.color.multiply(new THREE.Color().setRGB(...photo.hair_projection.fallback_gain,THREE.LinearSRGBColorSpace));material.userData.chiPhotoOwned=true;made.set(was,material);}
      o.material=material;o.userData.chiPhotoHairTint=true;
    });
  }
  // Default photographic faces already own their brows, lashes and facial hair.
  // A second moustache/beard grows over a different photographed outline and
  // spills onto the cheeks. A visitor retains their explicit facial-hair choice.
  const look = photoLook(style.facial);
  // T-4633: so does a figure whose record asks for it over a shaven stand-in face
  // (`keep_facial`: Col. Cody's moustache and chin beard, the Cossacks' black beards).
  if (photo) style = { ...style, facial: photo.customize_colour || style.keep_facial
    ? (style.facial ?? []).filter(name => !/^(brow|lash)/.test(name)) : [] };
  // The photographic undercoat and these fine strands use ONE reviewed UV
  // envelope. An unrelated procedural beard must never be layered over it.
  // T-4302: a named person's own portrait whose look wears a beard carries it on along the jaw,
  // and one whose look wears a full moustache has it across the whole lip (photoWhiskers).
  const whiskers = lod <= 1 && !photo?.customize_colour && !style.keep_facial ? photoWhiskers(photo, look) : [];
  if (whiskers.length) style = { ...style, facial: whiskers.map(([name]) => name), ...Object.fromEntries(whiskers) };
  // T-4302: and its own eyebrows, as hairs over the picture's (after the whiskers, whose roots
  // the seed has already placed). A visitor who set their own colours keeps the picture's alone.
  const browPiece = lod <= 1 && !photo?.customize_colour && photoBrowPiece(photo?.brows);
  if (browPiece) style = { ...style, facial: [...style.facial, 'photo_brows'], photo_brows: browPiece };
  // T-3553: a figure that wears its own skin sheet (human-skin.js) has its brows, lashes,
  // moustache and beard in the pictures on it; cards grown over them would be a second set. Where the sheet
  // also says how far the hair stands out from the skin (`grow`), the skin itself is the hair,
  // in the pictures' own shape: the cap, its bun and the scalp's cards are not drawn at all.
  const like = root.userData?.chiLikenessSkin, grown = like?.grow?.reach_m > 0;
  const layered = !like && photo?.sex === 'female' && style.cut === 'drawn_back_bun_1904';
  if (layered && lod <= 1) style = { ...style, cut: 'layered_back_bun_1904' };
  if (like && (grown || style.facial?.length)) style = { ...style, facial: [], photo_brows: null, ...(grown ? { no_scalp: true } : {}) };
  if (grown) root.traverse(o => { if (o.isMesh && /^hair($|__)/.test(o.material?.name ?? '')) o.visible = false; });
  // A bald crown (T-3440): the cap, a full head of hair in its own texture, is never drawn;
  // the fringe is cards over the skin (near levels), and far off the head reads bare.
  if (HAIR_CUTS[style.cut]?.bald) root.traverse(o => { if (o.isMesh && /^hair($|__)/.test(o.material?.name ?? '')) o.visible = false; });
  if(!grown&&!HAIR_CUTS[style.cut]?.bald){
    fitPhotoHairline(root,root.userData?.chiPhotoFace);
    yield* fitChildHairCapSteps(root, photo, style.cut); yield;
  }
  // T-3553: a cut that wears the cap's own bun high on the crown (`bun_to_crown_deg`, Sarah
  // Grey's top knot) turns the bun up over the back of the head, at every level.
  if (!grown && HAIR_CUTS[style.cut]?.bun_to_crown_deg) bunToCrown(root, HAIR_CUTS[style.cut].bun_to_crown_deg, HAIR_CUTS[style.cut].bun_knot_scale ?? 1, HAIR_CUTS[style.cut].cap_puff ?? 0);
  if (!CARDS.lods[lod] && lod !== 3) return null;
  let hair = null, skin = null;
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    // The scalp cap is the largest hair mesh: a bun or other worn-up piece shares its
    // material and is never the surface strands grow from (T-3423).
    if (/^hair($|__)/.test(o.material?.name ?? '')) {
      if (!hair || o.geometry.attributes.position.count > hair.geometry.attributes.position.count) hair = o;
    }
    else if (/^skin($|__)/.test(o.material?.name ?? '')) skin ??= o;
  });
  if (!hair?.skeleton || !hair.parent) return null;
  // Dressed again: the strands grow from the cap as it came, not as it was drawn in under the ears.
  hair.geometry = capBeforeEars(hair);
  const colour = sourceHair&&photo.hair_rgb?photo.hair_rgb:HAIR_COLOURS[style.colour] ?? HAIR_COLOURS.dark_brown;
  if (!CARDS.lods[lod] || (CARDS.lods[lod].tail_only && !(style.tail_cm > 0 && HAIR_CUTS[style.cut]?.knot_cm))) {
    // Light and distant bodies keep their baseline cap in the same person's
    // palette. No optional card geometry or dynamics is created on this path.
    const coverage = dressScalpCoverage(hair, { root, cut: HAIR_CUTS[style.cut], colour, baseline: !style.no_scalp });
    return coverage ? { mesh: null, face: null, grown: { scalp: 0, facial: {} }, style, runtime: null, dispose: coverage.dispose } : null;
  }
  if (style.photo_brows) {
    // T-4302: a colour photograph's brows are the colour read from it. A monochrome one has
    // none to read: its brows take the person's hair colour, as dark as the picture's brow stands
    // against its skin (John Glessner's dark brows under white hair, a faint brow's light hairs). Where the face's
    // whiskers set the facial cards' one colour, the brows are toned from it card by card.
    const luma = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], B = style.photo_brows;
    let own = B.colour;
    if (photo.historical?.monochrome) {
      const base = HAIR_COLOURS[style.brow_colour] ?? colour, k = Math.min(3, Math.max(.05, PHOTO_BROWS.mono_luma * Math.pow(1 - B.ink, 1.5) / Math.max(1e-4, luma(base))));
      own = base.map(v => v * k);
    }
    const shared = style.photo_facial?.colour;
    style = { ...style, photo_brows: { ...B, colour: own, tone: shared ? Math.min(1.2, Math.max(.08, luma(own) / Math.max(1e-4, luma(shared)))) : null } };
  }
  const key = `${person ?? 'anon'}|${lod}|${style.cut}|${(style.facial ?? []).join('+')}|${style.tail_cm ?? 0}${style.no_scalp ? '|grown' : ''}${style.photo_facial?'|photo:'+photo.id+(look.beard?':b':'')+(look.moustache_full?':m':''):''}${style.photo_brows?`|brows:${photo.id}:${style.photo_brows.colour.map(v=>v.toFixed(3))}`:''}${style.fine_facial?'|fine':''}`;
  let cache = built.get(hair.geometry);
  if (!cache) {
    cache = new Map();
    built.set(hair.geometry, cache);
    hair.geometry.addEventListener('dispose', () => { for (const g of cache.values()) { g.geometry?.dispose(); g.face?.dispose(); g.cap?.dispose(); } cache.clear(); });
  }
  let entry = cache.get(key);
  if (!entry) {
    const grown = yield* growHairSteps({ hair, skin: skin?.skeleton ? skin : null, root, style, lod, seed: person ?? 'anon' });
    if (!grown || !grown.index.length) return null;
    // T-4325 (H40): the cards' geometry and their room by the ears and collar in steps of their own.
    yield SLICE;
    // The face's cards are their own mesh (T-3493) where they move with the face's morphs or
    // take a colour of their own: the scalp's cards then carry no morph data.
    const N = grown.position.length / 3, split = grown.facialFrom >= 0 && !!(grown.morph || style.brow_colour || style.photo_facial || style.photo_brows);
    const part = function* (from, to, i0, i1, morph) {
      if (i1 <= i0) return null;
      const g = new THREE.BufferGeometry(), at = (a, k) => a.slice(from * k, to * k);
      g.setAttribute('position', new THREE.Float32BufferAttribute(at(grown.position, 3), 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(at(grown.normal, 3), 3));
      g.setAttribute('chiStrandT', new THREE.Float32BufferAttribute(at(grown.strand, 3), 3));
      g.setAttribute('chiCard', new THREE.Float32BufferAttribute(at(grown.card, 4), 4));
      if (lod <= 1) {
        const free = new Float32Array(to - from);
        free.fill(1, 0, Math.max(0, Math.min(to, grown.facialFrom < 0 ? to : grown.facialFrom) - from));
        // T-4303 (H17): no further than the room each card has by the ears, collar or a worn hat.
        yield* hairRoomSteps(root, { position: grown.position, normal: grown.normal, card: grown.card, free, from, to,
          reach: Math.max(...Object.values(HAIR_QUALITY).map(q => q.motion_m)) * (HAIR_CUTS[style.cut]?.hang ? 1 : .25) });
        g.setAttribute('chiHairFree', new THREE.Float32BufferAttribute(free, 1));
      }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(at(grown.skinIndex, 4), 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(at(grown.skinWeight, 4), 4));
      g.setIndex(grown.index.slice(i0, i1).map(i => i - from));
      if (morph) {
        g.morphAttributes.position = morph.targets.map(t => Object.assign(new THREE.Float32BufferAttribute(t.D, 3), { name: t.name }));
        g.morphTargetsRelative = true;
      }
      return g;
    };
    const geometry = split ? yield* part(0, grown.facialFrom, 0, grown.facialIndexFrom, null) : yield* part(0, N, 0, grown.index.length, null);
    if (split) yield SLICE;
    const face = split ? yield* part(grown.facialFrom, N, grown.facialIndexFrom, grown.index.length, grown.morph) : null;
    entry = { geometry, face, grown: grown.grown, frame: grown.frame, R: grown.scalp.R };
    // A bald crown's undercoat (T-3440): the cap's own triangles where the fringe grows, in the
    // hair's colour, so the fringe reads as one band of hair rather than flakes over skin.
    if (grown.undercoat?.length) {
      const u = new THREE.BufferGeometry(), src = hair.geometry.attributes;
      for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) if (src[name]) u.setAttribute(name, src[name]);
      u.setIndex(grown.undercoat);
      entry.undercoat = u;
    }
    // T-3553: no fleck of the cap shows in an ear's bowl. Its own positions; all else is shared.
    const under = grown.ears && capUnderEars(grown.scalp, grown.ears, grown.frame);
    if (under) {
      const src = hair.geometry, cap = new THREE.BufferGeometry(), attr = movablePosition(src.attributes.position), back = grown.scalp.R.clone().invert(), v = new THREE.Vector3();
      for (const name of Object.keys(src.attributes)) cap.setAttribute(name, src.attributes[name]);
      cap.setIndex(src.index); cap.groups = src.groups; cap.name = src.name; cap.userData = src.userData;
      cap.boundingBox = src.boundingBox; cap.boundingSphere = src.boundingSphere;
      for (let i = 0; i < attr.count; i++) if (under[3 * i] !== grown.scalp.P[3 * i] || under[3 * i + 1] !== grown.scalp.P[3 * i + 1] || under[3 * i + 2] !== grown.scalp.P[3 * i + 2]) {
        v.fromArray(under, 3 * i).applyMatrix4(back); attr.setXYZ(i, v.x, v.y, v.z);
      }
      cap.setAttribute('position', attr);
      entry.cap = cap;
    }
    cache.set(key, entry);
  }
  if (entry.cap) { uncut.set(entry.cap, hair.geometry); hair.geometry = entry.cap; }
  if (entry.undercoat) {
    const c = HAIR_COLOURS[style.colour] ?? HAIR_COLOURS.dark_brown;
    const under = new THREE.SkinnedMesh(entry.undercoat, new THREE.MeshStandardMaterial({ name: 'hair_undercoat',
      color: new THREE.Color().setRGB(c[0] * .62, c[1] * .6, c[2] * .58, THREE.LinearSRGBColorSpace), roughness: .85, metalness: 0 }));
    under.name = 'hair_undercoat';
    under.frustumCulled = false;
    under.receiveShadow = hair.receiveShadow;
    under.bind(hair.skeleton, hair.bindMatrix);
    hair.parent.add(under);
  }
  const bind = hair.bindMatrix.clone().multiply(entry.R.clone().invert());
  const cards = (geometry, material, name) => {
    const m = new THREE.SkinnedMesh(geometry, material);
    m.name = name;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = hair.receiveShadow;
    // The cards are in metres; the cap's bind matrix takes its own (quantised) positions.
    // Bound through the cap's rest matrix, they skin exactly as the cap does.
    m.bind(hair.skeleton, bind);
    hair.parent.add(m);
    return m;
  };
  const material = strandMaterial(colour, person ?? 'anon', lod <= 1 && !!entry.geometry);
  const mesh = entry.geometry ? cards(entry.geometry, material, 'hair_cards') : null;
  // Brows and lashes (T-3493) may take a colour of their own, nearer a cap's own texture.
  const faceMaterial = entry.face ? strandMaterial(style.photo_facial?.colour ?? style.photo_brows?.colour ?? HAIR_COLOURS[style.brow_colour] ?? colour, person ?? 'anon', false,style.photo_facial?.root_shade??style.photo_brows?.root_shade??.5) : null;
  const face = entry.face ? cards(entry.face, faceMaterial, 'hair_cards_face') : null;
  if(face&&(style.photo_facial||Object.keys(entry.grown.facial).some(name=>/^(moustache|beard|side_whiskers)/.test(name))))bindEnvironmentFill(face);
  // Under the cards the cap is the scalp's colour: solid, not its own masked strands, so no
  // skin shows between the cards. (The far levels keep the cap as it was, alone.)
  if (entry.grown.scalp && hair.material?.alphaTest > CARDS.cap_alpha_test) hair.material.alphaTest = CARDS.cap_alpha_test;
  // T-4297, round 11: a cap tinted to a photographed face's hair (fallback_gain, above) is, under
  // the cards, the cards' colour near their roots (CARDS.cap_root), on a material of its own (the
  // body's other wearers keep theirs) shared by everyone of this colour.
  if (entry.grown.scalp && hair.material && hair.userData.chiPhotoHairTint && !hair.userData.chiCapSolid) {
    // The cards' roots are drawn at strandMaterial's root shade (.5).
    const was = hair.material, shade = .5 + .5 * CARDS.cap_root;
    const rgb = colour.map(c => c * shade), key = rgb.map(c => c.toFixed(4)).join(',');
    let byKey = solidCaps.get(was);
    if (!byKey) solidCaps.set(was, byKey = new Map());
    let solid = byKey.get(key);
    if (!solid) {
      solid = was.clone();
      solid.onBeforeCompile = was.onBeforeCompile; solid.customProgramCacheKey = was.customProgramCacheKey;
      // A patch of its own, not a define: a figure's later copies (human-closeup.js ownMaterial)
      // carry its onBeforeCompile and program key, where a standard material's copy resets defines.
      chainPatch(solid, 'chicago-cap-solid-v1', {}, shader => { shader.fragmentShader = '#define CHI_HAIR_SOLID\n' + shader.fragmentShader; });
      solid.color.setRGB(...rgb, THREE.LinearSRGBColorSpace);
      byKey.set(key, solid);
    }
    hair.parent.traverse(o => { if (o.isMesh && o.material === was) o.material = solid; });
    hair.userData.chiCapSolid = { colour: rgb, shade };
  }
  // T-3553: a cut over a body whose cap is darker than its own hair (`cap_tint`: William Grey's
  // sandy hair on the gentleman's dark cap; Sarah's greying light brown, worn as the cap itself)
  // lightens the cap toward the hair's colour (a number: that many times the colour; three numbers:
  // the cap's own texture multiplied by them), so no dark cap shows between the cards. Its own material, so the body's other wearers keep theirs.
  const tint = HAIR_CUTS[style.cut]?.cap_tint;
  // (Under grown cards the solid cap above already takes the hair's colour.)
  if (tint && (entry.grown.scalp || HAIR_CUTS[style.cut].scalp_cards === false) && hair.material && !hair.userData.capTinted && !hair.userData.chiCapSolid) {
    // The cap's own top knot and the patch a turned bun leaves (bunToCrown) share its material.
    const was = hair.material, tinted = was.clone();
    tinted.onBeforeCompile=was.onBeforeCompile;tinted.customProgramCacheKey=was.customProgramCacheKey;
    tinted.color.setRGB(...(Array.isArray(tint) ? tint : colour.map(c => c * tint)), THREE.LinearSRGBColorSpace);
    hair.parent.traverse(o => { if (o.isMesh && o.material === was) o.material = tinted; });
    hair.userData.capTinted = true;
  }
  // T-4302 (H16): a bald cut's hidden cap comes back under its fringe's cards as their undercoat,
  // short of the cut's line (human-scalp-coverage.js), so no scalp shows between them. It casts
  // no shadow: the shell over the bare crown would shade the crown it no longer draws.
  const fringeCoat = !!(HAIR_CUTS[style.cut]?.bald && entry.grown.scalp && entry.frame && entry.R && !hair.visible);
  const shadowWas = hair.castShadow;
  if (fringeCoat) { hair.visible = true; hair.castShadow = false; }
  const scalpCoverage = dressScalpCoverage(hair, { root, cut: HAIR_CUTS[style.cut], colour, scalp: entry.grown.scalp, baseline: lod >= 2 && !style.no_scalp,
    fringe: fringeCoat ? { R: entry.R, f: entry.frame, inset_cm: EDGE.coat_inset_cm } : null });
  const coated = fringeCoat && !!scalpCoverage;
  if (fringeCoat && !coated) { hair.visible = false; hair.castShadow = shadowWas; }
  // A hat put on later (driver-livery.js) cuts the strands above its band.
  let frame = 0, seen = null;
  const watch = mesh ?? face;
  const previousWatch=watch.onBeforeRender;
  watch.onBeforeRender = function(...args) {
    previousWatch?.apply(this,args);
    if (frame++ % 30) return;
    // Only a hat that is worn: one left off (a bareheaded still, T-3440) cuts nothing.
    const hat = watch.parent?.children.find(o => o.isSkinnedMesh && o.visible && /^headwear/.test(o.material?.name ?? '') && !/band/.test(o.material.name)) ?? null;
    if (hat === seen) return;
    seen = hat;
    const band = hat ? hatBand(hat, hair, root, entry.frame) : null;
    for (const m of [material, faceMaterial]) if (m) {
      m.userData.chiCards.value.z = band?.y ?? NO_CLIP;
      m.userData.chiHatRim.value = band?.rim ?? NO_RIM; m.userData.chiHatAt.value.set(...(band?.at ?? [0, 0]));
    }
  };
  const runtime = lod <= 1 && (mesh || face) ? new HairDynamics({
    uniform: material.userData.chiHairMotion,
    // Every optional near card draw is charged, including existing scalp and
    // facial styles. The body's cap, full likeness skin and Light tails remain.
    triangles: ((mesh?.geometry.index.count ?? 0) + (face?.geometry.index.count ?? 0)) / 3,
    addedTriangles: (layered ? mesh.geometry.index.count / 3 : 0)+(style.photo_facial || style.photo_brows ? (face?.geometry.index.count??0)/3 : 0),
    tied: !HAIR_CUTS[style.cut]?.hang,
    phase: seeded(person ?? 'anon')() * Math.PI * 2,
    setVisible: on => { if (mesh) mesh.visible = on; if (face) face.visible = on; },
    // T-4303 (H17): a budget change blends the cards' density (chiCards.y) and ranks the layer by
    // its projected size, the cards' own radius over its distance.
    setDensity: d => { material.userData.chiCards.value.y = d; if (faceMaterial) faceMaterial.userData.chiCards.value.y = d; },
    radius: (watch.geometry.boundingSphere ?? (watch.geometry.computeBoundingSphere(), watch.geometry.boundingSphere)).radius,
  }) : null;
  // A newly built layer enters the next frame's shared admission pass before
  // it can draw. Standalone one-person review scenes have no crowd budget.
  if (budgeted) runtime?.enable(false);
  let disposed = false;
  return { mesh: mesh ?? face, face, grown: entry.grown, style, runtime,
    // A hat just taken off or put on (person-portrait.js: the creator's Hair bare-headed) is
    // looked for at the next frame drawn, not up to 30 frames on: a portrait draws one frame.
    rehat() { frame = 0; },
    dispose() {
      if (disposed) return; disposed = true;
      runtime?.dispose(); material.dispose(); faceMaterial?.dispose();
      scalpCoverage?.dispose();
      if (coated) { hair.visible = false; hair.castShadow = shadowWas; }
    },
  };
}

const cloths = new WeakMap();   // cap geometry -> Map(person -> { geometry, R })

/**
 * T-3506: a handkerchief tied round the head (a minority of the 1812 Potawatomi men and a few
 * women; the full cloth turbans of the 1830s portraits are later): a band of cloth from the
 * brow up over the crown's edge, laid a few millimetres out from this body's own cap and
 * forehead, rolled in at its top. Rigid on the head bone. Built at every level, so it reads
 * far off; geometry made at load, freed with the cap it was laid on. `rgb` is linear.
 */
export function dressHeadcloth(root, rgb, { person = null } = {}) {
  if (!root || !Array.isArray(rgb)) return null;
  let hair = null, skin = null;
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (/^hair($|__)/.test(o.material?.name ?? '')) {
      if (!hair || o.geometry.attributes.position.count > hair.geometry.attributes.position.count) hair = o;
    } else if (/^skin($|__)/.test(o.material?.name ?? '')) skin ??= o;
  });
  if (!hair?.skeleton || !hair.parent) return null;
  const headBone = hair.skeleton.bones.findIndex(b => b.name === 'head');
  if (headBone < 0) return null;
  let cache = cloths.get(hair.geometry);
  if (!cache) {
    cache = new Map();
    cloths.set(hair.geometry, cache);
    hair.geometry.addEventListener('dispose', () => { for (const e of cache.values()) e.geometry.dispose(); cache.clear(); });
  }
  const key = person ?? 'anon';
  let entry = cache.get(key);
  if (!entry) {
    const f = headFrame(hair, root);
    if (!f) return null;
    const cap = metricSurface(hair, root);
    // The head's points: the cap, and the forehead's skin where the band crosses the brow.
    const pts = [];
    const take = (P, near) => {
      for (let i = 0; i < P.length / 3; i++) {
        const v = new THREE.Vector3(P[3 * i], P[3 * i + 1], P[3 * i + 2]).sub(f.o);
        const x = v.dot(f.x), y = v.dot(f.y), z = v.dot(f.z);
        if (y < .005 || y > .14 || Math.hypot(x, z + .08) > near) continue;
        pts.push([x, y, z]);
      }
    };
    take(cap.P, .16);
    if (skin) {
      const face = metricSurface(skin, root);
      // Body skin is the whole figure: the height and reach above keep only the head's.
      take(face.P, .13);
    }
    if (pts.length < 30) return null;
    const cz = -.08, SEG = 28;
    // The head's radius at a height and a bearing about its centre, from the points near both.
    const radius = (y, th) => {
      let r = 0;
      for (const [x, py, z] of pts) {
        if (Math.abs(py - y) > .012) continue;
        const a = Math.atan2(x, z - cz);
        let da = Math.abs(a - th); if (da > Math.PI) da = 2 * Math.PI - da;
        if (da > Math.PI / SEG * 1.6) continue;
        r = Math.max(r, Math.hypot(x, z - cz));
      }
      return r;
    };
    // Rings from the brow up: out from the head, and at the top rolled in over the hair.
    const rings = [[.024, 1, .006], [.045, 1, .008], [.07, 1, .009], [.09, .93, .008], [.102, .78, .004]];
    const position = [], index = [];
    const base = rings.map(([y]) => Array.from({ length: SEG }, (_, k) => radius(y, -Math.PI + 2 * Math.PI * k / SEG)));
    // A bearing the points miss takes its neighbours' radius.
    for (const row of base) for (let k = 0; k < SEG; k++) if (!row[k]) row[k] = Math.max(row[(k + SEG - 1) % SEG], row[(k + 1) % SEG], .07);
    rings.forEach(([y, inset, out], j) => {
      for (let k = 0; k < SEG; k++) {
        const th = -Math.PI + 2 * Math.PI * k / SEG, r = base[Math.min(j, 3)][k] * inset + out;
        const p = f.o.clone().addScaledVector(f.y, y).addScaledVector(f.x, Math.sin(th) * r).addScaledVector(f.z, cz + Math.cos(th) * r);
        position.push(p.x, p.y, p.z);
      }
    });
    for (let j = 0; j + 1 < rings.length; j++) for (let k = 0; k < SEG; k++) {
      const a = j * SEG + k, b = j * SEG + (k + 1) % SEG, c = a + SEG, d = b + SEG;
      index.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    const n = position.length / 3;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n).fill(0).flatMap(() => [headBone, 0, 0, 0]), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [1, 0, 0, 0]), 4));
    g.setIndex(index);
    g.computeVertexNormals();
    entry = { geometry: g, R: cap.R };
    cache.set(key, entry);
  }
  const material = new THREE.MeshStandardMaterial({ name: 'cloth__headcloth_1812', color: new THREE.Color().setRGB(...rgb, THREE.LinearSRGBColorSpace),
    roughness: .88, metalness: 0, side: THREE.DoubleSide });
  const m = new THREE.SkinnedMesh(entry.geometry, material);
  m.name = 'headcloth';
  m.frustumCulled = false;
  m.castShadow = hair.castShadow;
  m.receiveShadow = hair.receiveShadow;
  m.bind(hair.skeleton, hair.bindMatrix.clone().multiply(entry.R.clone().invert()));
  hair.parent.add(m);
  return { mesh: m, material };
}
