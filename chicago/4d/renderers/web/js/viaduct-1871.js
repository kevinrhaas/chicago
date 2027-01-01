// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * viaduct-1871.js — T-3869: the State Street viaduct, from the bridge down to Kinzie Street.
 *
 * The owner, 2026-11-29, of the Great Fire jaunt's North Side stop ("where the State Street
 * viaduct comes down at Kinzie Street"): the viaduct was not drawn. Sheahan and Upton (1871,
 * p. 105): "North of the bridge was a long viaduct of wood, erected on trestle work. West of this
 * roadway, and near the river, was a long, low building, used as a freight depot by the
 * Northwestern (Galena branch) Railway. To the east was Wright's large livery stable". Andreas
 * (vol. 2, p. 62) lists "the viaducts over the railway tracks at Wells and State streets" among
 * what the fire destroyed, and puts Wright's stable "at the northern end of the viaduct"
 * (p. 719). Mitchell's 1870 map draws the Northwestern's track along North Water Street, crossing
 * State Street between the river and Kinzie Street.
 *
 * So, from data/context/1871/viaducts_1871.json: a timber roadway on trestle bents in State
 * Street's line, climbing from the bridge's north end over the track and coming down to the
 * street just short of Kinzie Street; its plank deck with railed edges and a fascia over the
 * stringers; bents of squared posts on a sill under a cap, braced where they are tall; and the
 * one track under it. What its profile, bents, railings and width are is reconstructed
 * (L-1871-state-viaduct-3869); the file says what bounds each.
 *
 * Cost: the whole of it is two merged meshes (timber and iron) in one material each, a few
 * thousand triangles; it also hands the context city sloped floors, so a walker, the figures and
 * the teams go up and over it, and the rows that stood where the track runs (`clears`).
 *
 * Pure geometry here; city-context.js mounts it. Local east/north metres; three.js x = e, z = -n.
 */
import * as THREE from 'three';
import { onesAttribute } from './shared-ones.js';

const TIMBER = [0.5, 0.42, 0.33];
const DECK = [0.62, 0.55, 0.45];
const IRON = [0.2, 0.2, 0.22];

class Mesher {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  /** A quad a-b-c-d, wound to face `nrm` whichever order its corners come in. */
  quad(a, b, c, d, nrm, color, us = 1, vs = 1) {
    const k = this.p.length / 3;
    for (const [q, u, v] of [[a, 0, 0], [b, us, 0], [c, us, vs], [d, 0, vs]]) {
      this.p.push(q[0], q[1], q[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.uv.push(u, v); this.c.push(color[0], color[1], color[2]);
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const facing = (uy * vz - uz * vy) * nrm[0] + (uz * vx - ux * vz) * nrm[1] + (ux * vy - uy * vx) * nrm[2];
    if (facing >= 0) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  /** A box from a centre (world x, y, z), half sizes along its own axes u (horizontal), up, w. */
  box(cx, cy, cz, ux, uz, hu, hy, hw, color) {
    const wx = -uz, wz = ux;
    const P = (su, sy, sw) => [cx + ux * su * hu + wx * sw * hw, cy + sy * hy, cz + uz * su * hu + wz * sw * hw];
    const L = 2 * hu / 1.2, H = 2 * hy / 1.2, D = 2 * hw / 1.2;
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), [wx, 0, wz], color, L, H);
    this.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), [-wx, 0, -wz], color, L, H);
    this.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), [ux, 0, uz], color, D, H);
    this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), [-ux, 0, -uz], color, D, H);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), [0, 1, 0], color, L, D);
    this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [0, -1, 0], color, L, D);
  }
  /** A beam from world point a to b (its cross-section h tall, w wide, held level across). */
  beam(a, b, h, w, color, capA = false, capB = false) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
    if (L < 1e-3) return;
    const t = [dx / L, dy / L, dz / L];
    let s = [-t[2], 0, t[0]]; const sl = Math.hypot(s[0], s[2]);
    s = sl > 1e-4 ? [s[0] / sl, 0, s[2] / sl] : [1, 0, 0];
    const up = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    const P = (q, su, sv) => [q[0] + s[0] * su * w / 2 + up[0] * sv * h / 2, q[1] + s[1] * su * w / 2 + up[1] * sv * h / 2, q[2] + s[2] * su * w / 2 + up[2] * sv * h / 2];
    const faces = [[[1, -1], [1, 1], s], [[-1, 1], [-1, -1], s.map((v) => -v)], [[-1, 1], [1, 1], up], [[1, -1], [-1, -1], up.map((v) => -v)]];
    for (const [[u0, v0], [u1, v1], nrm] of faces) this.quad(P(a, u0, v0), P(b, u0, v0), P(b, u1, v1), P(a, u1, v1), nrm, color, L / 1.2, 1);
    if (capA) this.quad(P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1), t.map((v) => -v), color);
    if (capB) this.quad(P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1), t, color);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('_confidence', onesAttribute(this.p.length / 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

/** The deck's top at `s` metres along a viaduct's axis, from its profile [[s, y], ...]. */
export function profileAt(profile, s) {
  if (s <= profile[0][0]) return profile[0][1];
  for (let k = 1; k < profile.length; k++) {
    const [s0, y0] = profile[k - 1], [s1, y1] = profile[k];
    if (s <= s1) return y0 + (y1 - y0) * (s - s0) / Math.max(1e-6, s1 - s0);
  }
  return profile[profile.length - 1][1];
}

/**
 * Build the viaducts of `doc` (viaducts_1871.json). `roadY` is the street's height, `map` the
 * plank texture to wear, `lite` the light tier (fewer braces and rails). Returns the meshes, the
 * floors (sloped ribbons for createContextFloorIndex), the footprints the track clears, and a
 * height reader for the teams ((e, n) => the deck's top, or null off it).
 */
export function buildViaducts(doc, { roadY = 3.23, map = null, lite = false, trackLaid = false } = {}) {
  const timber = new Mesher(), iron = new Mesher(), floors = [], clears = [], decks = [], postFeet = [];
  const census = { viaducts: 0, bents: 0, tracks: 0 };
  for (const v of doc?.viaducts ?? []) {
    const [a, b] = v.axis, de = b[0] - a[0], dn = b[1] - a[1], len = Math.hypot(de, dn);
    if (!(len > 1) || !Array.isArray(v.profile) || v.profile.length < 2) continue;
    census.viaducts++;
    const ue = de / len, un = dn / len, re = un, rn = -ue;   // along, and to its right (e, n)
    const half = v.width_m / 2, deckD = v.deck_depth_m ?? 0.55;
    const X = (s, o, y) => [a[0] + ue * s + re * o, y, -(a[1] + un * s + rn * o)];
    const U = [ue, -un];                                      // along, in three.js x/z
    const top = (s) => profileAt(v.profile, s);
    // The deck in 2 m strips: planks on top, the fascia over the stringers down each side.
    const step = 2;
    for (let s = 0; s < len - 1e-6; s += step) {
      const s1 = Math.min(len, s + step), y0 = top(s), y1 = top(s1);
      if (Math.max(y0, y1) - roadY < 0.04) continue;
      const t = (y) => y + 0.005;
      timber.quad(X(s, -half, t(y0)), X(s1, -half, t(y1)), X(s1, half, t(y1)), X(s, half, t(y0)), [0, 1, 0], DECK, (s1 - s) / 2, v.width_m / 2);
      for (const o of [-half, half]) {
        const b0 = Math.max(roadY, y0 - deckD), b1 = Math.max(roadY, y1 - deckD);
        const nrm = o < 0 ? [-re, 0, rn] : [re, 0, -rn];
        timber.quad(X(s, o, b0), X(s1, o, b1), X(s1, o, y1), X(s, o, y0), nrm, TIMBER, (s1 - s) / 1.2, 0.5);
      }
      timber.quad(X(s, -half, Math.max(roadY, y0 - deckD)), X(s, half, Math.max(roadY, y0 - deckD)), X(s1, half, Math.max(roadY, y1 - deckD)), X(s1, -half, Math.max(roadY, y1 - deckD)), [0, -1, 0], TIMBER.map((c) => c * 0.7), 1, 1);
      // T-3944 (the owner, 2026-12-01: "i cant walk under this either and i would think i could?"):
      // where the deck's underside stands a head's height over the street, the street goes on under it
      const headroom = Math.min(y0, y1) - deckD - roadY;
      floors.push({ a: [a[0] + ue * s, a[1] + un * s], b: [a[0] + ue * s1, a[1] + un * s1], width_m: v.width_m, y: y0, y1,
        ...(headroom >= 2.3 ? { clear_below_m: +headroom.toFixed(2) } : {}) });
    }
    decks.push({ a, ue, un, len, half, top });
    // The bents: squared posts on a sill, a cap under the stringers, cross-braced where tall.
    const posts = v.posts_across ?? 5, pitch = v.bent_pitch_m ?? 4.6;
    const keepClear = (v.spans ?? []).map(([s0, s1]) => [s0, s1]);
    for (let s = pitch / 2; s < len; s += pitch) {
      if (keepClear.some(([s0, s1]) => s > s0 && s < s1)) continue;
      const yTop = top(s) - deckD, hgt = yTop - roadY;
      if (hgt < 0.45) continue;
      census.bents++;
      const xs = Array.from({ length: posts }, (_, k) => -half + 0.35 + k * (2 * half - 0.7) / (posts - 1));
      for (const o of xs) {
        const c = X(s, o, roadY + hgt / 2); timber.box(c[0], c[1], c[2], U[0], U[1], 0.15, hgt / 2, 0.15, TIMBER);
        if (hgt >= 2.3) postFeet.push({ e: c[0], n: -c[2], half: 0.2 });
      }
      const cap = X(s, 0, yTop - 0.17), sill = X(s, 0, roadY + 0.12);
      timber.box(cap[0], cap[1], cap[2], -U[1], U[0], half, 0.17, 0.18, TIMBER);
      timber.box(sill[0], sill[1], sill[2], -U[1], U[0], half - 0.1, 0.12, 0.2, TIMBER.map((c) => c * 0.8));
      if (hgt > 2.2 && !lite) {
        for (let k = 0; k + 1 < xs.length; k++) {
          timber.beam(X(s, xs[k], roadY + 0.4), X(s, xs[k + 1], yTop - 0.4), 0.18, 0.08, TIMBER);
          timber.beam(X(s, xs[k + 1], roadY + 0.4), X(s, xs[k], yTop - 0.4), 0.18, 0.08, TIMBER);
        }
      }
    }
    // T-4921: seat these stringers beneath the planks with a 5 cm reveal below
    // the fascia. Hanging their whole depth below it put them through the stack.
    const girderD = deckD + 0.05;
    const girderCenter = girderD - deckD / 2;
    for (const [s0, s1] of keepClear) {
      for (const o of [-half + 0.35, -half / 3, half / 3, half - 0.35]) timber.beam(X(s0, o, top(s0) - girderCenter), X(s1, o, top(s1) - girderCenter), deckD, 0.3, TIMBER.map((c) => c * 0.9), true, true);
      for (const s of [s0, s1]) {
        const yTop = top(s) - girderD;
        for (const o of [-half + 0.35, -half / 3, half / 3, half - 0.35]) { const c = X(s, o, (yTop + roadY) / 2); timber.box(c[0], c[1], c[2], U[0], U[1], 0.22, (yTop - roadY) / 2, 0.22, TIMBER); postFeet.push({ e: c[0], n: -c[2], half: 0.27 }); }
      }
    }
    // The railings: a post every rail pitch, a top rail and a middle one, along both edges.
    const railH = 1.1, rp = lite ? 3.6 : 2.4;
    for (const o of [-half + 0.08, half - 0.08]) {
      // T-4921: frame each bay between the actual posts. Independent 2 m rails
      // left up to 2 m unsupported toward Kinzie in Light, with an open end.
      let prev = null;
      for (let s = 0; s <= len; s += rp) {
        const y = top(s);
        if (y - roadY < 0.3) { prev = null; continue; }
        const c = X(s, o, y + railH / 2); timber.box(c[0], c[1], c[2], U[0], U[1], 0.07, railH / 2, 0.07, TIMBER);
        if (prev !== null) {
          const start = prev < rp || top(prev - rp) - roadY < 0.3;
          const end = s + rp > len || top(s + rp) - roadY < 0.3;
          timber.beam(X(prev, o, top(prev) + railH), X(s, o, y + railH), 0.12, 0.07, TIMBER, start, end);
          if (!lite) timber.beam(X(prev, o, top(prev) + 0.55), X(s, o, y + 0.55), 0.1, 0.07, TIMBER);
        }
        prev = s;
      }
    }
  }
  // The track under it: two rails on their ties, at the street's height.
  for (const t of doc?.tracks ?? []) {
    const [a, b] = t.line, de = b[0] - a[0], dn = b[1] - a[1], len = Math.hypot(de, dn);
    if (!(len > 1)) continue;
    census.tracks++;
    if (Array.isArray(t.clears)) clears.push(...t.clears.map((pts) => ({ pts })));
    // T-3944: where the scene lays its railways (railway.js, data/railway/1871.json), that track
    // is drawn there, joined to the rest of the line; this one only clears the rows it runs through
    if (trackLaid) continue;
    const ue = de / len, un = dn / len, re = un, rn = -ue, g = (t.gauge_m ?? 1.435) / 2;
    const X = (s, o, y) => [a[0] + ue * s + re * o, y, -(a[1] + un * s + rn * o)];
    for (let s = 0.3; s < len; s += lite ? 0.9 : 0.6) {
      const c = X(s, 0, roadY + 0.06); timber.box(c[0], c[1], c[2], -un, -ue, 1.3, 0.06, 0.11, TIMBER.map((v) => v * 0.6));
    }
    for (const o of [-g, g]) iron.beam(X(0, o, roadY + 0.18), X(len, o, roadY + 0.18), 0.12, 0.07, IRON);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.92, metalness: 0, name: 'viaduct_1871_timber' });
  const ironMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6, name: 'viaduct_1871_iron' });
  const meshes = [];
  for (const [m, mat, name] of [[timber, material, 'timber'], [iron, ironMat, 'iron']]) {
    if (!m.p.length) continue;
    const mesh = new THREE.Mesh(m.geometry(), mat);
    mesh.name = `context:1871:viaduct:${name}`;
    mesh.castShadow = !lite; mesh.receiveShadow = true;
    mesh.userData = { layer: 'infrastructure', layers: ['viaducts'], confidence: 'reconstructed', triangles: m.i.length / 3 };
    meshes.push(mesh);
  }
  census.triangles = meshes.reduce((n, m) => n + m.userData.triangles, 0);
  const heightAt = (e, n) => {
    for (const d of decks) {
      const x = e - d.a[0], y = n - d.a[1], s = x * d.ue + y * d.un, o = x * d.un - y * d.ue;
      if (s >= 0 && s <= d.len && Math.abs(o) <= d.half) return d.top(s);
    }
    return null;
  };
  return { meshes, materials: [material, ironMat], floors, clears, heightAt, census, posts: postFeet };
}
