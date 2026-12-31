// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-regalia-1893.js — what the Lakota performers of Buffalo Bill's Wild West wore in
 * Chicago in 1893, laid on a person's own head and chest (T-4633).
 *
 * The owner, 2026-12-25: "depict natives in the show as they are depicted in photos and
 * videos and images of the show". The photograph captioned "Indians with Buffalo Bill –
 * Chicago 1893" (data/sources/wild_west_indians_chicago_1893_photo.json) shows about sixty
 * men, women and children before the grandstand. Read off it, and built here:
 *
 *   breastplate  the long hair-pipe breastplate nearly every man wears: two columns of bone
 *                pipes between hide strips, a column of beads down the middle, from the
 *                collar to the belt;
 *   kerchief     the dark silk neckerchief tied at the throat over a cloth shirt;
 *   braids       the hair parted and worn in two braids before the shoulders, their ends
 *                wrapped in fur or cloth;
 *   bonnet       the eagle-feather bonnet about eight of the men wear: a cap with a beaded
 *                brow band, a ring of white feathers tipped dark, ribbons at the temples, and
 *                (`trail`) a cloth trailer of feathers down the back;
 *   feathers     one or two eagle feathers tied upright at the back of the crown.
 *
 * and from the arena photograph of the mounted men at the scenery (McCracken Research Library
 * P.69.900, dated 1890–1910, so not certainly this season):
 *
 *   roach        the porcupine-hair roach over the crown with a feather standing in it.
 *
 * and from the season's posters (the third round, L-1893-wild-west-hunt-4633):
 *
 *   shield       the round painted hide shield with feathers at its edge that the 1893 poster
 *                "A Close Call" draws among the bonneted riders; worn here on the left forearm;
 *   bustle       a fan of eagle feathers tied at the back of the waist (the owner's undated
 *                photograph of a show dancer; reconstructed for 1893);
 *   sabre        the Cossack's sabre in its white scabbard at his left side (the 1893 poster
 *                "Russian Cossacks ... by permission of the Czar"), and the trooper's steel one;
 *   gazyrs       the rows of cartridge tubes on the breast of the Cossack's coat (same poster);
 *   sash         the vaquero's red sash (the poster "A Colony of Genuine Mexican Vaqueros"),
 *                and with a buckle a soldier's belt;
 *   plume        the yellow horsehair plume and brass plate of the cavalry's dress helmet (the
 *                1895 poster's "Cavalry of all Nations").
 *
 * Every piece is fitted to the body it is put on, as human-hats.js fits a hat: the head's own
 * radius under the cap, the chest's own surface under the pipes. Each vertex takes the bone
 * weights of the cloth or skin it lies on, so the breastplate follows the chest, the braids the
 * turn of the head, the trailer the back. One vertex-coloured mesh a person (`accessory__…`),
 * and the bonnet's cap its own (`headwear__…`, so the strand hair is cut under it). Fewer
 * triangles at the far levels. Colours and counts are reconstructed: the photograph is black
 * and white (L-1893-wild-west-lakota-4633).
 */
import * as THREE from 'three';
import { headFrame, metricSurface } from './human-hair.js';

const made = new WeakMap();   // cap geometry -> Map(key -> { regalia, cap, R })
const rgb3 = (a, d) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? a : d);
const clamp = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Linear colours of the things themselves. */
const C = Object.freeze({
  bone: [.66, .6, .46], boneShade: [.4, .35, .25], hide: [.2, .1, .045], buckskin: [.5, .38, .22],
  brass: [.5, .34, .08], white: [.78, .76, .7], dark: [.03, .022, .016], hair: [.012, .01, .009],
  red: [.42, .03, .022], blue: [.03, .07, .26], yellow: [.6, .42, .05], green: [.04, .2, .08],
  fur: [.14, .08, .04], quill: [.5, .46, .36],
  steel: [.32, .33, .35], rawhide: [.62, .52, .34],
});

/** A regalia record with its numbers held to what was worn; null where it names nothing. */
export function regaliaSpec(r) {
  if (!r || typeof r !== 'object') return null;
  const spec = {
    key: typeof r.key === 'string' ? r.key : '',
    bonnet: r.bonnet ? { feathers: Math.round(clamp(r.bonnet.feathers, 18, 36, 30)), trail: clamp(r.bonnet.trail_m, 0, .8, 0),
      cap: rgb3(r.bonnet.cap, C.buckskin), beads: [rgb3(r.bonnet.beads?.[0], C.red), rgb3(r.bonnet.beads?.[1], C.blue)],
      cloth: rgb3(r.bonnet.cloth, C.red) } : null,
    roach: r.roach && !r.bonnet ? { feathers: Math.round(clamp(r.roach.feathers, 0, 2, 1)), inner: rgb3(r.roach.inner, C.red) } : null,
    feathers: !r.bonnet && !r.roach ? Math.round(clamp(r.feathers, 0, 2, 0)) : 0,
    breastplate: r.breastplate ? { beads: rgb3(r.breastplate.beads, C.blue), width: clamp(r.breastplate.width_m, .17, .24, .21),
      drop: clamp(r.breastplate.drop, .6, 1, 1) } : null,
    kerchief: rgb3(r.kerchief, null),
    braids: r.braids ? { wrap: rgb3(r.braids.wrap, null), length: clamp(r.braids.length_m, .2, .42, .34) } : null,
    locks: r.locks ? { rgb: rgb3(r.locks.rgb, C.hair), length: clamp(r.locks.length_m, .15, .5, .3) } : null,
    shield: r.shield ? { field: rgb3(r.shield.field, C.rawhide), rim: rgb3(r.shield.rim, C.red), mark: rgb3(r.shield.mark, C.dark),
      radius: clamp(r.shield.radius_m, .19, .28, .235), feathers: Math.round(clamp(r.shield.feathers, 0, 6, 4)) } : null,
    bustle: r.bustle ? { feathers: Math.round(clamp(r.bustle.feathers, 10, 24, 16)), cloth: rgb3(r.bustle.cloth, C.red) } : null,
    sabre: r.sabre ? { scabbard: rgb3(r.sabre.scabbard, C.steel), hilt: rgb3(r.sabre.hilt, C.dark), guard: rgb3(r.sabre.guard, null),
      length: clamp(r.sabre.length_m, .7, .92, .84) } : null,
    gazyrs: r.gazyrs ? { rgb: rgb3(r.gazyrs.rgb, C.white), pocket: rgb3(r.gazyrs.pocket, C.dark), count: Math.round(clamp(r.gazyrs.count, 5, 8, 7)) } : null,
    sash: r.sash ? { rgb: rgb3(r.sash.rgb, C.red), width: clamp(r.sash.width_m, .035, .12, .09), ends: !!r.sash.ends, buckle: rgb3(r.sash.buckle, null) } : null,
    plume: r.plume ? { rgb: rgb3(r.plume.rgb, C.yellow), crown: clamp(r.plume.crown_m, .02, .12, .05), length: clamp(r.plume.length_m, .1, .26, .2),
      plate: rgb3(r.plume.plate, null) } : null,
  };
  return ['bonnet', 'roach', 'feathers', 'breastplate', 'kerchief', 'braids', 'locks', 'shield', 'bustle', 'sabre', 'gazyrs', 'sash', 'plume'].some((k) => spec[k]) ? spec : null;
}

/** Positions, colours and bone weights gathered into one skinned geometry. */
function builder() {
  const position = [], color = [], index = [], bones = [], weights = [];
  return {
    v(p, c, w) { position.push(p.x, p.y, p.z); color.push(c[0], c[1], c[2]); bones.push(...w.i); weights.push(...w.w); return position.length / 3 - 1; },
    quad(a, b, c, d) { index.push(a, b, c, a, c, d); },
    tri(a, b, c) { index.push(a, b, c); },
    get triangles() { return index.length / 3; },
    geometry() {
      if (!index.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
      g.setIndex(index);
      g.computeVertexNormals();
      return g;
    },
  };
}

/**
 * The body under the regalia, in the face's frame (origin between the eyes, x the body's left,
 * y up, z ahead; metres): the head's radius at a height and bearing, the chest's front and the
 * back's rear at a place, a bone's rest, and the bone weights of the nearest cloth or skin.
 */
function fitBody(root, hair, f) {
  const names = new Map(hair.skeleton.bones.map((b, i) => [b.name, i]));
  const local = (v) => { const d = v.clone().sub(f.o); return new THREE.Vector3(d.dot(f.x), d.dot(f.y), d.dot(f.z)); };
  const world = (x, y, z) => f.o.clone().addScaledVector(f.x, x).addScaledVector(f.y, y).addScaledVector(f.z, z);
  const rest = (name) => {
    const i = names.get(name);
    if (i === undefined) return null;
    const s = hair.skeleton;
    root.updateMatrixWorld(true);
    return local(new THREE.Vector3().applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert()
      .multiply(s.bones[0].matrixWorld).multiply(s.boneInverses[0]).multiply(s.boneInverses[i].clone().invert())));
  };
  const rigid = (name) => ({ i: [names.get(name) ?? 0, 0, 0, 0], w: [1, 0, 0, 0] });
  const head = [], X = [], Y = [], Z = [], M = [], V = [], meshes = [];
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible || !o.skeleton) return;
    const name = o.material?.name ?? '';
    const cap = o === hair, body = /^(skin|garment_)/.test(name);
    if (!cap && !body) return;
    const P = metricSurface(o, root).P, mi = meshes.push(o) - 1;
    for (let i = 0; i < P.length / 3; i++) {
      v.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]).sub(f.o);
      const x = v.dot(f.x), y = v.dot(f.y), z = v.dot(f.z);
      if ((cap || /^skin/.test(name)) && y > -.04 && y < .18 && Math.hypot(x, z + .08) < .16) head.push([x, y, z]);
      if (cap || y > -.02 || y < -.8 || Math.abs(x) > .26) continue;
      X.push(x); Y.push(y); Z.push(z); M.push(mi); V.push(i);
    }
  });
  // The head's radius about its axis (0, cz), by bearing (0 ahead, +pi/2 the body's left).
  const cz = -.08, SEG = 24, rings = new Map();
  const ring = (y) => {
    const k = Math.round(y * 200);
    if (rings.has(k)) return rings.get(k);
    const row = new Array(SEG).fill(0), yy = k / 200;
    for (const [x, py, z] of head) {
      if (Math.abs(py - yy) > .012) continue;
      const a = Math.atan2(x, z - cz), j = ((Math.round(a / (2 * Math.PI) * SEG) % SEG) + SEG) % SEG;
      row[j] = Math.max(row[j], Math.hypot(x, z - cz));
    }
    for (let j = 0; j < SEG; j++) if (!row[j]) row[j] = Math.max(row[(j + SEG - 1) % SEG], row[(j + 1) % SEG]) || .09;
    for (let pass = 0; pass < 2; pass++) { const p = row.slice(); for (let j = 0; j < SEG; j++) row[j] = (p[(j + SEG - 1) % SEG] + 2 * p[j] + p[(j + 1) % SEG]) / 4; }
    rings.set(k, row);
    return row;
  };
  const headR = (y, th) => {
    const row = ring(y), u = ((th / (2 * Math.PI) * SEG) % SEG + SEG) % SEG, j = Math.floor(u), t = u - j;
    return row[j % SEG] * (1 - t) + row[(j + 1) % SEG] * t;
  };
  let top = .1;
  for (const [x, y, z] of head) if (Math.hypot(x, z - cz) < .05 && y > top) top = y;
  // How far the head reaches from its centre along a direction in its middle plane.
  const midReach = (uy, uz) => { let r = .08; for (const [x, y, z] of head) if (Math.abs(x) < .025) r = Math.max(r, (y - .02) * uy + (z - cz) * uz); return r; };
  // The trunk's front and back by a 1.5 cm grid, and its points by a 4 cm one.
  const CELL = .015, front = new Map(), back = new Map(), near = new Map();
  for (let i = 0; i < X.length; i++) {
    const k = `${Math.round(X[i] / CELL)},${Math.round(Y[i] / CELL)}`;
    if (!(front.get(k) >= Z[i])) front.set(k, Z[i]);
    if (!(back.get(k) <= Z[i])) back.set(k, Z[i]);
    const n = `${Math.floor(X[i] / .04)},${Math.floor(Y[i] / .04)},${Math.floor(Z[i] / .04)}`;
    let list = near.get(n); if (!list) near.set(n, list = []);
    list.push(i);
  }
  const reach = (map, pick, x, y, fallback) => {
    const cx = Math.round(x / CELL), cy = Math.round(y / CELL);
    for (let r = 1; r <= 4; r++) {
      let best = null;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        const z = map.get(`${cx + i},${cy + j}`);
        if (z !== undefined && (best === null || pick(z, best))) best = z;
      }
      if (best !== null) return best;
    }
    return fallback;
  };
  const frontZ = (x, y) => reach(front, (a, b) => a > b, x, y, .1);
  const backZ = (x, y) => reach(back, (a, b) => a < b, x, y, -.12);
  // The weights of the nearest cloth or skin, in the cap's own skeleton's numbering.
  const weightsAt = (x, y, z) => {
    const cx = Math.floor(x / .04), cy = Math.floor(y / .04), ck = Math.floor(z / .04);
    let best = -1, bd = Infinity;
    for (let r = 1; r <= 3 && best < 0; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        for (const p of near.get(`${cx + i},${cy + j},${ck + k}`) ?? []) {
          const d = (X[p] - x) ** 2 + (Y[p] - y) ** 2 + (Z[p] - z) ** 2;
          if (d < bd) { bd = d; best = p; }
        }
      }
    }
    if (best < 0) return rigid('spine_03');
    const mesh = meshes[M[best]], si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
    if (!si || !sw) return rigid('spine_03');
    const out = { i: [0, 0, 0, 0], w: [0, 0, 0, 0] };
    let sum = 0;
    for (let c = 0; c < 4; c++) {
      const w = sw.getComponent(V[best], c), b = names.get(mesh.skeleton.bones[si.getComponent(V[best], c)]?.name);
      if (!(w > 0) || b === undefined) continue;
      out.i[c] = b; out.w[c] = w; sum += w;
    }
    if (!(sum > 0)) return rigid('spine_03');
    out.w = out.w.map((w) => w / sum);
    return out;
  };
  const blend = (a, b, t) => {
    // Two weight sets mixed: the heaviest four of both.
    const all = new Map();
    for (let c = 0; c < 4; c++) { if (a.w[c] > 0) all.set(a.i[c], (all.get(a.i[c]) ?? 0) + a.w[c] * (1 - t)); if (b.w[c] > 0) all.set(b.i[c], (all.get(b.i[c]) ?? 0) + b.w[c] * t); }
    const top4 = [...all].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top4.reduce((s, e) => s + e[1], 0) || 1;
    const out = { i: [0, 0, 0, 0], w: [0, 0, 0, 0] };
    top4.forEach(([i, w], c) => { out.i[c] = i; out.w[c] = w / sum; });
    return out;
  };
  // The trunk's half width at a height (below the arms, which are held out level at rest).
  const widthAt = (y) => { let w = 0; for (let i = 0; i < X.length; i++) if (Math.abs(Y[i] - y) < .02) w = Math.max(w, Math.abs(X[i])); return w || .16; };
  return { world, rest, rigid, headR, top, cz, midReach, frontZ, backZ, widthAt, weightsAt, blend, trunk: X.length };
}

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** One eagle feather: a wrapped quill, a white vane, a dark tip, bowed a little along `n`. */
function feather(b, B, base, d, n, L, W, w, lod, pal = {}) {
  const side = V3(0, 0, 0).crossVectors(d, n).normalize();
  const wrap = pal.wrap ?? C.red, vane = pal.vane ?? C.white, tip = pal.tip ?? C.dark;
  const stations = lod >= 2
    ? [[0, .22, wrap], [.7, 1, vane], [.7, 1, tip], [1, .25, tip]]
    : [[0, .2, wrap], [.1, .3, wrap], [.1, .3, vane], [.38, .92, vane], [.7, 1, vane], [.7, 1, tip], [.9, .78, tip], [1, .18, tip]];
  let prev = null, last = -1;
  for (const [t, wd, c] of stations) {
    const mid = base.clone().addScaledVector(d, L * t).addScaledVector(n, L * .1 * t * t), half = W * .5 * wd;
    const P = (k, lift) => { const p = mid.clone().addScaledVector(side, k * half).addScaledVector(n, lift); return b.v(B.world(p.x, p.y, p.z), c, w); };
    const row = lod >= 2 ? [P(-1, 0), P(1, 0)] : [P(-1, 0), P(0, .004), P(1, 0)];
    if (prev && t !== last) for (let k = 0; k + 1 < row.length; k++) b.quad(prev[k], prev[k + 1], row[k + 1], row[k]);
    prev = row; last = t;
  }
}

/** A ribbon or strip through points, `half` wide across `side`. */
function strip(b, B, points, side, half, colours, weights) {
  let prev = null;
  points.forEach((p, k) => {
    const c = Array.isArray(colours[0]) ? colours[Math.min(k, colours.length - 1)] : colours, w = Array.isArray(weights) ? weights[k] : weights;
    const h = typeof half === 'function' ? half(k) : half;
    const a = p.clone().addScaledVector(side, -h), e = p.clone().addScaledVector(side, h);
    const row = [b.v(B.world(a.x, a.y, a.z), c, w), b.v(B.world(e.x, e.y, e.z), c, w)];
    if (prev) b.quad(prev[0], prev[1], row[1], row[0]);
    prev = row;
  });
}

/** The eagle-feather bonnet: its cap and brow band (their own mesh), then the feathers. */
function bonnet(b, cap, B, spec, lod) {
  const head = B.rigid('head'), SEG = lod >= 2 ? 12 : 20;
  const bottom = (th) => .03 - .032 * (1 - Math.cos(th)) / 2, HIGH = .04;
  const at = (th, r, y) => B.world(r * Math.sin(th), y, B.cz + r * Math.cos(th));
  const bandR = (th) => B.headR(bottom(th) + HIGH / 2, th) + .007;
  // The brow band: beaded blocks from temple to temple, hide behind.
  const beads = [C.white, spec.beads[0], C.white, spec.beads[1], C.white, C.yellow, C.white, spec.beads[0]];
  for (let j = 0; j < SEG; j++) {
    const a0 = (j / SEG) * 2 * Math.PI - Math.PI, a1 = ((j + 1) / SEG) * 2 * Math.PI - Math.PI, am = (a0 + a1) / 2;
    const c = Math.abs(am) < 1.75 ? beads[j % beads.length] : spec.cap;
    const q = [cap.v(at(a0, bandR(a0), bottom(a0)), c, head), cap.v(at(a1, bandR(a1), bottom(a1)), c, head),
      cap.v(at(a1, bandR(a1), bottom(a1) + HIGH), c, head), cap.v(at(a0, bandR(a0), bottom(a0) + HIGH), c, head)];
    cap.quad(...q);
  }
  // The cap over the crown: a dome from the band to a little over the head's top.
  const K = lod >= 2 ? [0, .5, .85] : [0, .3, .6, .85], rows = [];
  for (const k of K) {
    const row = [];
    for (let j = 0; j <= SEG; j++) {
      const th = (j / SEG) * 2 * Math.PI - Math.PI, y0 = bottom(th) + HIGH;
      // Close on the head: the head's own radius at that height where it is less than the dome's.
      const y = y0 + (B.top + .01 - y0) * Math.sin(k * Math.PI / 2), dome = bandR(th) * Math.cos(k * Math.PI / 2) ** .8;
      row.push(cap.v(at(th, k ? Math.min(dome, B.headR(y, th) + .008) : dome, y), spec.cap, head));
    }
    rows.push(row);
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let j = 0; j < SEG; j++) cap.quad(rows[r][j], rows[r][j + 1], rows[r + 1][j + 1], rows[r + 1][j]);
  const apex = cap.v(B.world(0, B.top + .012, B.cz), spec.cap, head), lastRow = rows[rows.length - 1];
  for (let j = 0; j < SEG; j++) cap.tri(lastRow[j], lastRow[j + 1], apex);
  // The feathers, standing at the brow, sweeping out and back at the sides.
  const N = lod >= 2 ? Math.round(spec.feathers * .6) : spec.feathers, SPAN = spec.trail > 0 ? 2.3 : 2.7;
  for (let i = 0; i < N; i++) {
    const th = -SPAN + (2 * SPAN) * (i / (N - 1)), s = (1 - Math.cos(th)) / 2;
    const out = V3(Math.sin(th), 0, Math.cos(th));
    // Upright and a little back at the brow, flaring wide at the sides, swept back behind.
    const jit = .05 * Math.sin(i * 12.9898 + 4.1);
    const d = V3(.78 * Math.sin(th) + jit, 1 - .5 * s, .12 * Math.cos(th) - (.22 + .32 * s)).normalize();
    const n = out.clone().addScaledVector(d, -out.dot(d)).normalize();
    const r = bandR(th) + .004, base = V3(r * Math.sin(th), bottom(th) + HIGH * .7, B.cz + r * Math.cos(th));
    feather(b, B, base, d, n, .33 - .04 * s, lod >= 2 ? .066 : .046, head, lod, { wrap: spec.cloth });
  }
  // A beaded rosette and two ribbons at each temple.
  for (const sgn of [-1, 1]) {
    const th = sgn * 1.4, r = bandR(th) + .006, y = bottom(th) + HIGH * .4;
    const c0 = V3(r * Math.sin(th), y, B.cz + r * Math.cos(th)), out = V3(Math.sin(th), 0, Math.cos(th));
    const fwd = V3(Math.cos(th), 0, -Math.sin(th)), mid = b.v(B.world(c0.x + out.x * .004, c0.y, c0.z + out.z * .004), spec.beads[0], head), rim = [];
    for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * Math.PI, p = c0.clone().addScaledVector(fwd, .024 * Math.cos(a)).add(V3(0, .024 * Math.sin(a), 0)); rim.push(b.v(B.world(p.x, p.y, p.z), spec.beads[1], head)); }
    for (let k = 0; k < 6; k++) b.tri(mid, rim[k], rim[(k + 1) % 6]);
    if (lod < 2) for (const off of [-.012, .012]) {
      const p0 = c0.clone().addScaledVector(fwd, off).addScaledVector(out, .003);
      strip(b, B, [p0, p0.clone().add(V3(0, -.11, 0)).addScaledVector(out, .012), p0.clone().add(V3(0, -.2, 0)).addScaledVector(out, .018)], fwd, .008, [C.white, C.white, C.dark], head);
    }
  }
  // The trailer: cloth down the back from the cap, a feather every hand's breadth.
  if (spec.trail > 0) {
    const neck = B.rest('neck_01')?.y ?? -.14, pelvis = B.rest('pelvis')?.y ?? -.7;
    const y0 = bottom(Math.PI) + .01, y1 = Math.max(y0 - spec.trail, pelvis + .05), n = Math.max(4, Math.round((y0 - y1) / .055));
    const pts = [], ws = [];
    for (let k = 0; k <= n; k++) {
      const y = y0 + (y1 - y0) * (k / n);
      const z = y > neck + .03 ? B.cz - B.headR(Math.max(y, 0), Math.PI) - .012 : B.backZ(0, y) - .02;
      pts.push(V3(0, y, z));
    }
    // It hangs: never further forward than the cloth above and below would let it.
    for (let k = 1; k + 1 < pts.length; k++) pts[k].z = Math.min(pts[k].z, (pts[k - 1].z + pts[k + 1].z) / 2);
    for (const p of pts) ws.push(p.y > neck + .03 ? head : p.y > neck - .05 ? B.blend(head, B.weightsAt(p.x, p.y, p.z + .02), (neck + .03 - p.y) / .08) : B.weightsAt(p.x, p.y, p.z + .02));
    strip(b, B, pts, V3(1, 0, 0), .05, spec.cloth, ws);
    for (let k = 1; k < pts.length; k += lod >= 2 ? 2 : 1) {
      // Each feather hangs out and down from the cloth, turned a little so its vane shows from the side.
      const sgn = k % 2 ? 1 : -1, d = V3(sgn * .42, -.55, -.72).normalize(), flat = V3(sgn * .7, .62, -.36);
      const nn = flat.addScaledVector(d, -flat.dot(d)).normalize();
      feather(b, B, pts[k].clone().add(V3(sgn * .012, 0, -.004)), d, nn, .27, lod >= 2 ? .065 : .048, ws[k], lod, { wrap: spec.cloth });
    }
  }
}

/** The roach: a crest of stiff hair from the brow's top to the nape, flaring, a feather in it. */
function roach(b, B, spec, lod) {
  const head = B.rigid('head'), N = lod >= 2 ? 6 : 12, rows = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N, a = (.55 - 2.5 * t), uy = Math.cos(a), uz = Math.sin(a);   // from before the crown to the nape
    const r = B.midReach(uy, uz) + .004, base = V3(0, .02 + r * uy, B.cz + r * uz);
    // The hair stands off the head, leaning forward at the brow and back at the nape.
    const lean = -.3 + .95 * t;
    const d = V3(0, uy * Math.cos(lean) + uz * Math.sin(lean), uz * Math.cos(lean) - uy * Math.sin(lean)).normalize();
    const len = (.19 - .09 * t) * (t < .12 ? .7 + 2.5 * t : 1);
    rows.push({ base, d, len });
  }
  const sheet = (len, flare, c0, c1) => {
    for (const sgn of [-1, 1]) {
      let prev = null;
      for (const s of rows) {
        const a = s.base.clone().add(V3(sgn * .006, 0, 0)), e = s.base.clone().addScaledVector(s.d, s.len * len).add(V3(sgn * s.len * len * flare, 0, 0));
        const row = [b.v(B.world(a.x, a.y, a.z), c0, head), b.v(B.world(e.x, e.y, e.z), c1, head)];
        if (prev) b.quad(prev[0], prev[1], row[1], row[0]);
        prev = row;
      }
    }
  };
  sheet(1, .32, C.dark, [.3, .26, .2]);
  sheet(.55, .14, mix(spec.inner, C.dark, .3), spec.inner);
  const s = rows[Math.round(N * .3)];
  for (let i = 0; i < spec.feathers; i++) {
    const d = V3((i ? -.22 : .1), .9, -.45 - .2 * i).normalize(), n = V3(0, 0, -1).addScaledVector(d, d.z).normalize();
    feather(b, B, s.base.clone().add(V3(i ? -.01 : .01, .01, -.02 * i)), d, n, .27, .045, head, lod);
  }
}

/** One or two eagle feathers tied at the back of the crown. */
function hairFeathers(b, B, count, lod) {
  const head = B.rigid('head'), a = -.75, r = B.midReach(Math.cos(a), Math.sin(a)) + .004;
  for (let i = 0; i < count; i++) {
    const sgn = i ? -1 : 1, base = V3(sgn * .022, .02 + r * Math.cos(a), B.cz + r * Math.sin(a));
    const d = V3(sgn * .16, .86, -.48 - .25 * i).normalize(), n = V3(0, 0, -1).addScaledVector(d, d.z).normalize();
    feather(b, B, base, d, n, .26, .044, head, lod);
  }
}

/** The hair-pipe breastplate, from under the collar to over the belt. */
function breastplate(b, B, spec, lod) {
  const neck = B.rest('neck_01')?.y ?? -.14, pelvis = B.rest('pelvis')?.y ?? -.7;
  const top = neck - .1, low = pelvis + .13, bottom = top + (low - top) * spec.drop, PITCH = .0125;
  const rows = Math.max(8, Math.round((top - bottom) / PITCH)), half = spec.width / 2, GAP = .012;
  const xs = [-half, -(half + GAP) / 2, -GAP, 0, GAP, (half + GAP) / 2, half];
  // The chest under each row, smoothed down the rows so a fold of the shirt does not kink it.
  let z = [];
  for (let r = 0; r <= rows; r++) { const y = top - r * PITCH; z.push(xs.map((x) => B.frontZ(x, y) + .009)); }
  for (let pass = 0; pass < 2; pass++) z = z.map((row, r) => row.map((v, k) => (z[Math.max(0, r - 1)][k] + 2 * v + z[Math.min(rows, r + 1)][k]) / 4));
  for (let r = 0; r <= rows; r++) for (let k = 0; k < xs.length; k++) z[r][k] = Math.max(z[r][k], z[r][3] - .03);
  const ws = z.map((row, r) => xs.map((x, k) => B.weightsAt(x, top - r * PITCH, row[k] - .01)));
  for (let r = 0; r < rows; r++) {
    const y = top - (r + .5) * PITCH, tone = r % 5 === 2 ? .88 : 1;
    for (const sgn of [-1, 1]) {
      const ks = sgn < 0 ? [0, 1, 2] : [4, 5, 6];
      if (lod >= 2) {
        const p = ks.filter((_, i) => i !== 1).map((k) => [b.v(B.world(xs[k], y + PITCH * .42, z[r][k]), C.bone.map((c) => c * tone), ws[r][k]), b.v(B.world(xs[k], y - PITCH * .42, z[r][k]), C.boneShade, ws[r][k])]);
        b.quad(p[0][0], p[0][1], p[1][1], p[1][0]);
        continue;
      }
      // A pipe: a spindle of four sides through three stations.
      let prev = null;
      ks.forEach((k, i) => {
        const rad = i === 1 ? .0056 : .0034, zz = (z[r][k] + z[r + 1][k]) / 2, w = ws[r][k];
        const ring = [[0, rad, 0, 1], [0, 0, rad, 1.08], [0, -rad, 0, .62], [0, 0, -rad * .5, .5]].map(([, dy, dz, shade]) => b.v(B.world(xs[k], y + dy, zz + dz), C.bone.map((c) => c * shade * tone), w));
        if (prev) for (let q = 0; q < 4; q++) b.quad(prev[q], prev[(q + 1) % 4], ring[(q + 1) % 4], ring[q]);
        prev = ring;
      });
    }
  }
  // The hide strips at the edges and either side of the middle, and the beads between them.
  const step = lod >= 2 ? 3 : 1, line = [];
  for (let r = 0; r <= rows; r += step) line.push(r);
  if (line[line.length - 1] !== rows) line.push(rows);
  for (const k of [0, 2, 4, 6]) {
    strip(b, B, line.map((r) => V3(xs[k], top - r * PITCH, z[r][k] + .007)), V3(1, 0, 0), .0055, C.hide, line.map((r) => ws[r][k]));
  }
  if (lod >= 2) strip(b, B, line.map((r) => V3(0, top - r * PITCH, z[r][3] + .006)), V3(1, 0, 0), .006, C.brass, line.map((r) => ws[r][3]));
  else for (let r = 0; r < rows; r++) {
    const c = r % 3 === 1 ? spec.beads : C.brass, y = top - r * PITCH;
    b.quad(b.v(B.world(-.006, y - .001, z[r][3] + .006), c, ws[r][3]), b.v(B.world(.006, y - .001, z[r][3] + .006), c, ws[r][3]),
      b.v(B.world(.006, y - PITCH + .001, z[r + 1][3] + .006), c, ws[r + 1][3]), b.v(B.world(-.006, y - PITCH + .001, z[r + 1][3] + .006), c, ws[r + 1][3]));
  }
  // The thongs it hangs by, up to the sides of the neck.
  for (const sgn of [-1, 1]) {
    const pts = [[half - .006, top], [half * .78, top + .045], [.062, neck - .035]].map(([x, y]) => V3(sgn * x, y, B.frontZ(sgn * x, y) + .008));
    strip(b, B, pts, V3(1, 0, 0), .005, C.hide, pts.map((p) => B.weightsAt(p.x, p.y, p.z - .01)));
  }
}

/** A silk neckerchief round the neck, knotted before, its two ends on the chest. */
function kerchief(b, B, rgb, lod) {
  const neck = B.rest('neck_01'), yN = neck?.y ?? -.14, SEG = lod >= 2 ? 8 : 14, cz = (neck?.z ?? -.1) - .012;
  const shade = rgb.map((c) => c * .6), rows = [];
  // The neck's radius about its own axis at a height: the nearest cloth or skin, by bearing.
  const radius = (y, th) => {
    const x = Math.sin(th), z = Math.cos(th);
    let r = .052;
    for (let s = .05; s <= .1; s += .008) { const px = x * s, pz = cz + z * s; if (z >= 0 ? B.frontZ(px, y) >= pz : B.backZ(px, y) <= pz) r = s; }
    return r;
  };
  for (const [dy, grow, c] of [[-.012, .008, rgb], [-.04, .014, rgb], [-.07, .02, shade]]) {
    const row = [];
    for (let j = 0; j <= SEG; j++) {
      const th = (j / SEG) * 2 * Math.PI - Math.PI, r = Math.min(.1, radius(yN + dy, th) + grow);
      const p = V3(r * Math.sin(th), yN + dy - .012 * Math.cos(th), cz + r * Math.cos(th));
      row.push(b.v(B.world(p.x, p.y, p.z), c, B.weightsAt(p.x, p.y, p.z)));
    }
    rows.push(row);
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let j = 0; j < SEG; j++) b.quad(rows[r][j], rows[r][j + 1], rows[r + 1][j + 1], rows[r + 1][j]);
  // The knot and the two ends.
  const ky = yN - .085, kz = B.frontZ(0, ky) + .016, w = B.weightsAt(0, ky, kz - .02);
  const knot = [[0, .014, 0], [.016, 0, 0], [0, -.014, 0], [-.016, 0, 0]].map(([x, y]) => b.v(B.world(x, ky + y, kz), rgb, w)), nose = b.v(B.world(0, ky, kz + .012), rgb, w);
  for (let q = 0; q < 4; q++) b.tri(knot[q], knot[(q + 1) % 4], nose);
  for (const sgn of [-1, 1]) {
    const pts = [V3(sgn * .006, ky - .006, kz), V3(sgn * .03, ky - .06, B.frontZ(sgn * .03, ky - .06) + .012), V3(sgn * .045, ky - .115, B.frontZ(sgn * .045, ky - .115) + .01)];
    strip(b, B, pts, V3(1, 0, 0), (k) => [.008, .02, .004][k], [rgb, rgb, shade], pts.map((p) => B.weightsAt(p.x, p.y, p.z - .01)));
  }
}

/** Two braids from behind the ears, over the shoulders' front and down the chest. */
function braids(b, B, spec, lod, over) {
  const head = B.rigid('head'), neckW = B.rigid('neck_01'), yN = B.rest('neck_01')?.y ?? -.14;
  const SIDES = lod >= 2 ? 4 : 6, off = over ? .03 : .017;
  for (const sgn of [-1, 1]) {
    const pts = [V3(sgn * .076, -.04, -.085), V3(sgn * .084, yN + .015, -.05)];
    const y0 = yN - .06, n = lod >= 2 ? 4 : 7;
    for (let k = 0; k <= n; k++) {
      const y = y0 - (spec.length - .12) * (k / n), x = sgn * (.092 - .012 * (k / n));
      pts.push(V3(x, y, B.frontZ(x, y) + off));
    }
    // Over the shoulder's front the braid may not sink into the shirt.
    pts[2].z = Math.max(pts[2].z, pts[1].z + .03);
    let prev = null;
    pts.forEach((p, k) => {
      const t = k / (pts.length - 1), rad = k === pts.length - 1 ? .005 : .017 - .008 * t;
      const wrapped = spec.wrap && t > .42, c = wrapped ? spec.wrap : C.hair;
      const w = k === 0 ? head : k === 1 ? B.blend(head, neckW, .6) : B.weightsAt(p.x, p.y, p.z - off);
      const along = (pts[Math.min(pts.length - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)])).normalize();
      const u = V3(1, 0, 0).addScaledVector(along, -along.x).normalize(), vv = V3(0, 0, 0).crossVectors(along, u);
      const ring = [];
      for (let q = 0; q < SIDES; q++) {
        const a = q / SIDES * 2 * Math.PI + (k % 2 ? Math.PI / SIDES : 0), bulge = lod < 2 && !wrapped && k % 2 ? 1.12 : 1;
        const e = p.clone().addScaledVector(u, Math.cos(a) * rad * bulge).addScaledVector(vv, Math.sin(a) * rad * bulge);
        ring.push(b.v(B.world(e.x, e.y, e.z), c.map((v) => v * (.8 + .4 * (q % 2))), w));
      }
      if (prev) for (let q = 0; q < SIDES; q++) b.quad(prev[q], prev[(q + 1) % SIDES], ring[(q + 1) % SIDES], ring[q]);
      prev = ring;
    });
  }
}

/**
 * A round hide shield on the left forearm: a painted field, a rim, a mark at its middle and
 * four about it, eagle feathers at its lower edge. At rest the arm is held out level with the
 * back of the hand up: up is the shield's face (it faces outward when the arm hangs), and
 * behind is its lower edge when the forearm is raised to the reins.
 */
function shield(b, B, spec, lod) {
  const el = B.rest('lowerarm_l'), hd = B.rest('hand_l');
  if (!el || !hd) return;
  const w = B.rigid('lowerarm_l'), a = hd.clone().sub(el).normalize();
  const n = V3(0, 1, 0).addScaledVector(a, -a.y).normalize(), d = V3(0, 0, 0).crossVectors(a, n).normalize();
  const c = el.clone().lerp(hd, .42).addScaledVector(n, .052), R = spec.radius, SEG = lod >= 2 ? 10 : 20;
  const at = (r, th, lift = 0) => c.clone().addScaledVector(a, r * Math.cos(th)).addScaledVector(d, r * Math.sin(th)).addScaledVector(n, .04 * (1 - (r / R) ** 2) + lift);
  const band = (r0, r1, c0, c1 = c0) => {
    let prev = null;
    for (let j = 0; j <= SEG; j++) {
      const th = j / SEG * 2 * Math.PI, p = at(r0, th), q = at(r1, th);
      const row = [b.v(B.world(p.x, p.y, p.z), c0, w), b.v(B.world(q.x, q.y, q.z), c1, w)];
      if (prev) b.quad(prev[0], prev[1], row[1], row[0]);
      prev = row;
    }
  };
  band(0, R * .26, spec.mark);
  band(R * .26, R * .85, spec.field, spec.field.map((v) => v * .86));
  band(R * .85, R, spec.rim);
  if (lod < 2) for (let k = 0; k < 4; k++) {
    // Four painted marks about the middle.
    const th = k * Math.PI / 2 + Math.PI / 4, q = [[.48, -.1], [.48, .1], [.68, .07], [.68, -.07]].map(([r, o]) => { const p = at(R * r, th + o, .003); return b.v(B.world(p.x, p.y, p.z), spec.mark, w); });
    b.quad(q[0], q[1], q[2], q[3]);
  }
  // The arm loops' side is hidden by the arm; the feathers hang from the lower edge.
  for (let i = 0; i < spec.feathers; i++) {
    const th = -Math.PI / 2 + (i - (spec.feathers - 1) / 2) * .42, base = at(R * .97, th);
    const out = V3(0, 0, 0).addScaledVector(a, Math.cos(th)).addScaledVector(d, Math.sin(th));
    const dir = out.multiplyScalar(.4).addScaledVector(d, -.6).normalize();
    feather(b, B, base, dir, n, .2 + .03 * (i % 2), .04, w, lod, { wrap: spec.rim });
  }
}

/** A fan of eagle feathers at the back of the waist, about a cloth rosette. */
function bustle(b, B, spec, lod) {
  const pelvis = B.rest('pelvis');
  if (!pelvis) return;
  const w = B.rigid('pelvis'), y = pelvis.y + .12, c = V3(0, y, B.backZ(0, y) - .03), N = spec.feathers;
  for (let i = 0; i < N; i++) {
    const t = N > 1 ? i / (N - 1) : .5, th = (t - .5) * 3.9;                  // a little past level each side
    const d = V3(Math.sin(th), Math.cos(th), -.42 - .12 * Math.cos(th)).normalize(), nrm = V3(0, 0, -1).addScaledVector(d, d.z).normalize();
    const base = c.clone().add(V3(Math.sin(th) * .03, Math.cos(th) * .03, 0));
    feather(b, B, base, d, nrm, .34 - .08 * Math.abs(t - .5) * 2 + .02 * (i % 2), .055, w, lod);
  }
  // The rosette the quills are tied under, and its brass middle.
  const SEG = lod >= 2 ? 6 : 10, hub = b.v(B.world(c.x, c.y, c.z - .028), C.brass, w), ring = [];
  for (let j = 0; j < SEG; j++) { const th = j / SEG * 2 * Math.PI; ring.push(b.v(B.world(c.x + .055 * Math.sin(th), c.y + .055 * Math.cos(th), c.z - .012), spec.cloth, w)); }
  for (let j = 0; j < SEG; j++) b.tri(hub, ring[j], ring[(j + 1) % SEG]);
}

/** A sabre in its scabbard at the left hip, slung back along the horse's flank. */
function sabre(b, B, spec, lod) {
  const pelvis = B.rest('pelvis');
  if (!pelvis) return;
  const w = B.rigid('pelvis'), y = pelvis.y + .1, hip = V3(Math.min(.24, B.widthAt(y) + .025), y, pelvis.z + .03);
  const d = V3(.3, -.6, -.74).normalize(), side = V3(1, 0, 0).addScaledVector(d, -d.x).normalize(), e = V3(0, 0, 0).crossVectors(d, side).normalize();
  const tube = (stations, colour) => {
    let prev = null;
    for (const [t, hw, th, bow, c] of stations) {
      const p = hip.clone().addScaledVector(d, t).addScaledVector(e, bow), col = c ?? colour;
      const ring = [[hw, 0, 1], [0, th, .8], [-hw, 0, .62], [0, -th, .8]].map(([u, v, shade]) => { const q = p.clone().addScaledVector(e, u).addScaledVector(side, v); return b.v(B.world(q.x, q.y, q.z), col.map((x) => x * shade), w); });
      if (prev) for (let q = 0; q < 4; q++) b.quad(prev[q], prev[(q + 1) % 4], ring[(q + 1) % 4], ring[q]);
      prev = ring;
    }
  };
  const L = spec.length, bow = (t) => .05 * 4 * t * (1 - t), n = lod >= 2 ? 3 : 6, st = [];
  for (let k = 0; k <= n; k++) { const t = k / n; st.push([.03 + L * t, .019 - .008 * t, .008, bow(t), k === 0 || k === n ? C.brass : null]); }
  st.push([.03 + L + .012, .002, .002, 0, C.brass]);
  tube(st, spec.scabbard);
  // The grip above the scabbard's mouth, and a soldier's guard bowed from it to the pommel.
  tube([[.03, .016, .012, 0], [-.005, .012, .012, 0], [-.13, .013, .013, 0], [-.15, .016, .014, .008], [-.158, .003, .003, .01]], spec.hilt);
  if (spec.guard) {
    const pts = [[.0, .02], [-.03, .062], [-.1, .058], [-.15, .012]].map(([t, u]) => hip.clone().addScaledVector(d, t).addScaledVector(e, u));
    strip(b, B, pts, side, .009, spec.guard, w);
  }
}

/** The rows of cartridge tubes sewn on the breast of a Cossack's coat. */
function gazyrs(b, B, spec, lod) {
  const neck = B.rest('neck_01')?.y ?? -.14, H = .062, PITCH = .0155;
  for (const sgn of [-1, 1]) for (let k = 0; k < spec.count; k++) {
    const x = sgn * (.04 + k * PITCH), top = neck - .165 - .0022 * k;
    const row = [0, .32, 1].map((t) => { const y = top - H * t, z = B.frontZ(x, y) + .007; return { y, z, w: B.weightsAt(x, y, z - .012) }; });
    for (let r = 0; r < 2; r++) {
      const c = r === 0 ? spec.rgb : spec.pocket, p = row[r], q = row[r + 1];
      if (lod >= 2) { b.quad(b.v(B.world(x - .0055, p.y, p.z), c, p.w), b.v(B.world(x + .0055, p.y, p.z), c, p.w), b.v(B.world(x + .0055, q.y, q.z), c, q.w), b.v(B.world(x - .0055, q.y, q.z), c, q.w)); continue; }
      const A = [-.0055, 0, .0055].map((dx, i) => b.v(B.world(x + dx, p.y, p.z + (i === 1 ? .006 : 0)), c.map((v) => v * (i === 2 ? .7 : 1)), p.w));
      const D = [-.0055, 0, .0055].map((dx, i) => b.v(B.world(x + dx, q.y, q.z + (i === 1 ? .006 : 0)), c.map((v) => v * (i === 2 ? .7 : 1)), q.w));
      b.quad(A[0], A[1], D[1], D[0]); b.quad(A[1], A[2], D[2], D[1]);
    }
  }
}

/** A sash wound round the waist, its ends at the left hip; with a buckle, a belt. */
function sash(b, B, spec, lod) {
  const pelvis = B.rest('pelvis');
  if (!pelvis) return;
  const y0 = pelvis.y + .135, SEG = lod >= 2 ? 10 : 20, P = 2.6;
  const ringAt = (y, grow) => {
    const zf = B.frontZ(0, y), zb = B.backZ(0, y), cz = (zf + zb) / 2, W = B.widthAt(y) + grow, D = (zf - zb) / 2 + grow, row = [];
    for (let j = 0; j <= SEG; j++) {
      const th = j / SEG * 2 * Math.PI - Math.PI, sn = Math.sin(th), cs = Math.cos(th);
      const r = 1 / ((Math.abs(sn) / W) ** P + (Math.abs(cs) / D) ** P) ** (1 / P), x = sn * r;
      let z = cz + cs * r;
      // Never inside the cloth it is wound over.
      if (Math.abs(x) < W - .03) z = cs >= 0 ? Math.max(z, B.frontZ(x, y) + grow * .8) : Math.min(z, B.backZ(x, y) - grow * .8);
      row.push({ x, y, z });
    }
    return row;
  };
  const h = spec.width / 2, rows = [[y0 + h, .006, 1], [y0, .013, 1], [y0 - h, .006, .7]].map(([y, grow, shade]) => ringAt(y, grow).map((p) => b.v(B.world(p.x, p.y, p.z), spec.rgb.map((v) => v * shade), B.weightsAt(p.x, p.y, p.z))));
  for (let r = 0; r + 1 < rows.length; r++) for (let j = 0; j < SEG; j++) b.quad(rows[r][j], rows[r][j + 1], rows[r + 1][j + 1], rows[r + 1][j]);
  if (spec.buckle) {
    const z = B.frontZ(0, y0) + .017, w = B.weightsAt(0, y0, z - .02), q = [[-.02, h * .9], [.02, h * .9], [.02, -h * .9], [-.02, -h * .9]].map(([x, dy]) => b.v(B.world(x, y0 + dy, z), spec.buckle, w));
    b.quad(q[0], q[1], q[2], q[3]);
  }
  if (spec.ends) for (const k of [0, 1]) {
    // The two ends hang over the left hip, on the thigh.
    const x0 = Math.min(.17, B.widthAt(y0) - .03) - .035 * k, pts = [0, .07, .15 + .04 * k].map((drop, i) => { const y = y0 - h * .6 - drop, x = x0 + .012 * i; return V3(x, y, B.frontZ(x, y) + .016 - .003 * i); });
    strip(b, B, pts, V3(1, 0, 0), (i) => [.02, .024, .028][i], [spec.rgb, spec.rgb.map((v) => v * .8), spec.rgb.map((v) => v * .65)], pts.map((p) => B.weightsAt(p.x, p.y, p.z - .02)));
  }
}

/**
 * A dress helmet's horsehair plume, falling round from its socket, and the plate on its front;
 * `crown` is how far the helmet's top stands over the head's.
 */
function plume(b, B, spec, lod) {
  const head = B.rigid('head'), top = V3(0, B.top + spec.crown + .045, B.cz), N = lod >= 2 ? 6 : 12;
  // The socket.
  const foot = [0, 1, 2, 3].map((q) => { const th = q * Math.PI / 2; return b.v(B.world(.014 * Math.sin(th), top.y - .05, top.z + .014 * Math.cos(th)), C.brass, head); }), tip = b.v(B.world(top.x, top.y, top.z), C.brass, head);
  for (let q = 0; q < 4; q++) b.tri(foot[q], foot[(q + 1) % 4], tip);
  for (let i = 0; i < N; i++) {
    const th = i / N * 2 * Math.PI, out = V3(Math.sin(th), 0, Math.cos(th)), side = V3(Math.cos(th), 0, -Math.sin(th)), L = spec.length * (.86 + .14 * (i % 3) / 2);
    const pts = [[0, .004], [.03, .016], [.058, -.25], [.07, -1]].map(([r, dy]) => top.clone().addScaledVector(out, r).add(V3(0, dy < 0 ? dy * L : dy, 0)));
    strip(b, B, pts, side, (k) => [.007, .017, .02, .012][k], [spec.rgb, spec.rgb, spec.rgb.map((v) => v * .82), spec.rgb.map((v) => v * .62)], head);
  }
  if (spec.plate) {
    const y = B.top - .05, r = (dy) => B.headR(Math.min(B.top - .03, y + dy * .5), 0) + .017;
    const q = [[-.026, .032], [.026, .032], [.02, -.026], [-.02, -.026]].map(([x, dy]) => b.v(B.world(x, y + dy, B.cz + Math.sqrt(Math.max(1e-4, r(dy) ** 2 - x * x))), spec.plate, head));
    b.quad(q[0], q[1], q[2], q[3]);
  }
}

/**
 * T-4633: long loose hair, worn under a hat: from above the ears round the back of the head and
 * down to the shoulders or the back (Cody's, and Annie Oakley's, as their 1893 pictures show).
 */
function locks(b, B, spec, lod) {
  const head = B.rigid('head'), yN = B.rest('neck_01')?.y ?? -.14;
  const N = lod >= 2 ? 8 : 16, ROWS = lod >= 2 ? 4 : 8, top = .07;
  let prev = null;
  for (let j = 0; j <= N; j++) {
    const th = (78 + 204 * j / N) * Math.PI / 180, col = [];
    for (let k = 0; k <= ROWS; k++) {
      const t = k / ROWS, y = top - (spec.length + top) * t, below = Math.max(0, yN + .02 - y);
      const r = B.headR(Math.max(y, -.02), th) + .01 + .035 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) + .1 * below;
      let x = Math.sin(th) * r, z = B.cz + Math.cos(th) * r;
      if (below > 0) { x = Math.sign(x) * Math.min(Math.abs(x), .13 + .1 * below); z = Math.min(z, B.backZ(x, y) - .014); }
      const shade = (.78 + .44 * ((j * 7 + k * 3) % 5) / 4) * (1 - .25 * t);
      const w = below > 0 ? B.blend(head, B.weightsAt(x, y, z + .03), Math.min(1, below / .08)) : head;
      col.push(b.v(B.world(x, y, z), spec.rgb.map((v) => v * shade), w));
    }
    if (prev) for (let k = 0; k < ROWS; k++) b.quad(prev[k], col[k], col[k + 1], prev[k + 1]);
    prev = col;
  }
}

/**
 * Put `regalia` (a dress record's spec) on the figure at `root`. Returns { meshes, materials,
 * triangles } or null where nothing can be built (no cap, no head bone, nothing named).
 */
export function dressRegalia(root, regalia, { person = null, lod = 0 } = {}) {
  const spec = regaliaSpec(regalia);
  if (!root || !spec) return null;
  let hair = null;
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !/^hair($|__)/.test(o.material?.name ?? '')) return;
    if (!hair || o.geometry.attributes.position.count > hair.geometry.attributes.position.count) hair = o;
  });
  if (!hair?.skeleton || !hair.parent || !hair.skeleton.bones.some((b) => b.name === 'head')) return null;
  let cache = made.get(hair.geometry);
  if (!cache) {
    cache = new Map();
    made.set(hair.geometry, cache);
    hair.geometry.addEventListener('dispose', () => { for (const e of cache.values()) { e.regalia?.dispose(); e.cap?.dispose(); } cache.clear(); });
  }
  const level = Math.min(3, Math.max(0, lod | 0)), key = `${person ?? 'anon'}|${JSON.stringify(spec)}|${level}`;
  let entry = cache.get(key);
  if (!entry) {
    const f = headFrame(hair, root);
    if (!f) return null;
    const B = fitBody(root, hair, f);
    const b = builder(), cap = builder();
    if (spec.breastplate && B.trunk > 200) breastplate(b, B, spec.breastplate, level);
    if (spec.kerchief && B.trunk > 200) kerchief(b, B, spec.kerchief, level);
    if (spec.braids && B.trunk > 200) braids(b, B, spec.braids, level, !!spec.breastplate);
    if (spec.locks) locks(b, B, spec.locks, level);
    if (spec.bonnet) bonnet(b, cap, B, spec.bonnet, level);
    if (spec.roach) roach(b, B, spec.roach, level);
    if (spec.feathers) hairFeathers(b, B, spec.feathers, level);
    if (spec.shield) shield(b, B, spec.shield, level);
    if (spec.bustle && B.trunk > 200) bustle(b, B, spec.bustle, level);
    if (spec.sabre) sabre(b, B, spec.sabre, level);
    if (spec.gazyrs && B.trunk > 200) gazyrs(b, B, spec.gazyrs, level);
    if (spec.sash && B.trunk > 200) sash(b, B, spec.sash, level);
    if (spec.plume) plume(b, B, spec.plume, level);
    entry = { regalia: b.geometry(), cap: cap.geometry(), R: metricSurface(hair, root).R, triangles: b.triangles + cap.triangles };
    cache.set(key, entry);
  }
  const bind = hair.bindMatrix.clone().multiply(entry.R.clone().invert());
  const meshes = [], materials = [];
  const wear = (geometry, material) => {
    const m = new THREE.SkinnedMesh(geometry, material);
    m.name = material.name.replace(/__/, '_');
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = hair.receiveShadow;
    m.bind(hair.skeleton, bind);
    hair.parent.add(m);
    meshes.push(m); materials.push(material);
  };
  if (entry.cap) wear(entry.cap, new THREE.MeshStandardMaterial({ name: 'headwear__war_bonnet_cap_1893', vertexColors: true, roughness: .9, metalness: 0, side: THREE.DoubleSide }));
  if (entry.regalia) wear(entry.regalia, new THREE.MeshStandardMaterial({ name: 'accessory__regalia_1893', vertexColors: true, roughness: .8, metalness: 0, side: THREE.DoubleSide }));
  return meshes.length ? { meshes, materials, triangles: entry.triangles } : null;
}
