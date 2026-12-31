// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * basin-quay-1893.js — the Grand Basin's masonry embankment (T-4612).
 *
 * The walkthrough audit of 2026-12-24 (finding 93-02): "The Basin has grass slopes where it had a
 * masonry embankment with balustrades and landings." The terrain carries every bank from the
 * waterline to the open ground over eight metres (terrain_spec.json bank_transition_m), and its
 * 2.5 m grid "cannot resolve a vertical quay face" (docs/RESEARCH/worlds-fairs/1893/WHITE-CITY.md),
 * so the Basin's balustrades stood at the foot of a lawn slope, a hand above the water.
 *
 * What William Henry Jackson's 1893 photographs show (docs/RESEARCH/worlds-fairs/1893/
 * GRAND-BASIN.md, "The embankment"):
 *  - "Manufactures Building, from Casino": a white wall rises straight from the water along the
 *    north bank with the promenade at its top; in the foreground a balustrade between solid
 *    pedestals, and a flight of steps down to the water between two returns of it.
 *  - "North Front of Agricultural Building": the same wall along the south bank, low and white,
 *    and a launch at steps before the building's entrance.
 *  - "Water Gate and Peristyle, from Grand Basin": panelled masonry at the east end, a
 *    balustrade and urn pedestals on its coping.
 *
 * So, along each run of the balustrades the scene already records (honor-details.json; they
 * "trace the reconstructed banks"): a wall from the Basin's bed to the court's paving level, a
 * coping, a paved terrace from the wall back to where the ground reaches that level, a solid
 * pedestal between one balustrade and the next, and a flight of steps down to a landing in each
 * opening the record leaves between runs, standing out from the wall. The balustrades and whatever else the record stands
 * on that strip (lamps, benches, urns) are lifted onto the terrace.
 *
 * Reconstructed (docs/LIBERTIES.md L-1893-basin-quay-4612): the wall's height above the water
 * (the court's paving level, 1.5 m: no section is held), its courses, the terrace's width (the
 * terrain's own bank), the pedestals, and every step: their number, rise and the landing.
 */
import * as THREE from 'three';
import { sculpture } from './basin-mesh.js';
import { insideDeck } from './deck-surface.js';

/** The court's paving above the datum (GRAND-BASIN.md, ground checks). */
export const QUAY_TOP_M = 1.718;
const STAFF = 0xeee4cb, COPING = 0xf6eeda, WET = 0xa9a48f, PAVING = 0xd9cfb6, TREAD = 0xe4dac2;
const LINK_M = 4.4;        // runs whose ends lie this near are one length of quay
const FACE_M = 0.34;       // the wall's face stands this far waterward of the balustrade's line
const STEPS = 9, TREAD_M = 0.36, LANDING_M = 1.8;

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * The Basin's balustrade runs, each with its two ends and the unit vector toward the water. The
 * record stands them a pace up the bank from the waterline; `level` given, each is carried to
 * the waterline (all by the same distance), where the wall under it meets the water.
 */
export function basinRuns(rows, ground, basin, level = null) {
  const columbia = basin?.sites?.find((s) => s.model === 'columbia');
  const republic = basin?.sites?.find((s) => s.model === 'republic');
  if (!columbia || !republic) return [];
  const len = Math.hypot(republic.e - columbia.e, republic.n - columbia.n);
  const ae = (republic.e - columbia.e) / len, an = (republic.n - columbia.n) / len;
  const runs = [];
  for (const [index, row] of (rows ?? []).entries()) {
    const [kind, e, n, , yaw, , width] = row;
    if (kind !== 'balustrade' || !(width > 0)) continue;
    const along = (e - columbia.e) * ae + (n - columbia.n) * an, across = (n - columbia.n) * ae - (e - columbia.e) * an;
    if (along < -40 || along > len + 90 || Math.abs(across) > 105) continue;
    if (!(ground(e, n) < QUAY_TOP_M - 0.5)) continue;      // already on made ground: not a bank
    const a = yaw * Math.PI / 180;
    let fe = Math.sin(a), fn = Math.cos(a);
    if (ground(e + 3 * fe, n + 3 * fn) > ground(e - 3 * fe, n - 3 * fn)) { fe = -fe; fn = -fn; }
    const ue = fn, un = -fe;
    runs.push({ index, e, n, fe, fn, ue, un, width, ends: [] });
  }
  let carry = 0;
  if (level != null && runs.length) {
    const reach = runs.map((r) => { for (let d = 0; d <= 3; d += 0.05) if (ground(r.e + r.fe * d, r.n + r.fn * d) <= level + 0.02) return d; return 1.1; })
      .sort((p, q) => p - q);
    carry = reach[reach.length >> 1];
  }
  for (const r of runs) {
    r.e += r.fe * carry; r.n += r.fn * carry;
    r.ends = [[r.e - r.ue * r.width / 2, r.n - r.un * r.width / 2], [r.e + r.ue * r.width / 2, r.n + r.un * r.width / 2]];
  }
  return runs;
}

/** Join the runs into lengths of quay: each an ordered list of points with its waterward normals. */
export function quayChains(runs) {
  const near = runs.map(() => []);
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
    const gap = Math.min(...runs[i].ends.flatMap((p) => runs[j].ends.map((q) => dist(p, q))));
    if (gap < LINK_M) { near[i].push(j); near[j].push(i); }
  }
  const used = new Set(), chains = [];
  const starts = runs.map((_, i) => i).sort((p, q) => near[p].length - near[q].length);
  for (const start of starts) {
    if (used.has(start)) continue;
    const order = [start]; used.add(start);
    for (let at = start; ;) {
      const next = near[at].find((j) => !used.has(j));
      if (next == null) break;
      order.push(next); used.add(next); at = next;
    }
    // Orient each run so its second end is the one nearer the run that follows.
    const pts = [], normals = [], solid = [];
    for (let k = 0; k < order.length; k++) {
      const run = runs[order[k]];
      let [a, b] = run.ends;
      const other = runs[order[k + 1] ?? order[k - 1]];
      if (other) {
        const toA = Math.min(...other.ends.map((q) => dist(a, q))), toB = Math.min(...other.ends.map((q) => dist(b, q)));
        const forward = k + 1 < order.length;
        if (forward ? toA < toB : toB < toA) [a, b] = [b, a];
      }
      if (pts.length) solid.push(pts.length - 1);          // the opening before this run takes a pedestal
      pts.push(a, b); normals.push([run.fe, run.fn], [run.fe, run.fn]);
    }
    chains.push({ pts, normals, solid });
  }
  return chains;
}

/** Each chain's wall line, coping line and inland line, where the ground reaches the paving level. */
function lines(chain, ground) {
  const n = chain.pts.length;
  const face = [], cope = [], inland = [];
  for (let k = 0; k < n; k++) {
    // At a joint between two runs the normal is the mean of theirs, so the wall turns cleanly.
    const twin = k % 2 ? k + 1 : k - 1;
    let [fe, fn] = chain.normals[k];
    if (twin >= 0 && twin < n) { fe += chain.normals[twin][0]; fn += chain.normals[twin][1]; const l = Math.hypot(fe, fn) || 1; fe /= l; fn /= l; }
    const [e, nn] = chain.pts[k];
    let back = 9;
    for (let d = 0.5; d <= 16; d += 0.5) if (ground(e - fe * d, nn - fn * d) >= QUAY_TOP_M - 0.03) { back = d; break; }
    face.push([e + fe * FACE_M, nn + fn * FACE_M]);
    cope.push([e + fe * (FACE_M + 0.09), nn + fn * (FACE_M + 0.09)]);
    inland.push([e - fe * (back + 0.3), nn - fn * (back + 0.3)]);
  }
  return { face, cope, inland };
}

/**
 * Build the embankment. Returns its mesh, the decks a visitor walks, the footprints that stop
 * them, `ground`: the given ground with the terrace laid over it, for whatever stands there, and
 * `rows`: the furnishing rows with the Basin's balustrades carried to the wall's line.
 */
export function basinQuay1893(rows, ground, basin, confidence, detail) {
  const level = basin?.water_m ?? 0.193;
  const runs = basinRuns(rows, ground, basin, level);
  const chains = quayChains(runs).map((chain) => ({ ...chain, ...lines(chain, ground) }));
  const empty = { mesh: null, decks: [], footprints: [], ground, rows, chains: 0, flights: 0 };
  if (!chains.length) return empty;
  const g = sculpture();
  const decks = [], footprints = [], terraces = [];
  const top = QUAY_TOP_M, foot = level - 1.0, wet = level + 0.34, band = top - 0.2;
  const P = ([e, n], y) => [e, y, -n];
  const wall = (a, b, hi, lo, tint) => g.quad(P(a, hi), P(b, hi), P(b, lo), P(a, lo), tint);
  let serial = 0;
  for (const chain of chains) {
    const { face, cope, inland, pts } = chain;
    for (let k = 0; k + 1 < pts.length; k++) {
      // the terrace, the coping that oversails the wall, the wall, and its wet foot
      g.quad(P(inland[k], top), P(inland[k + 1], top), P(cope[k + 1], top), P(cope[k], top), PAVING);
      wall(cope[k], cope[k + 1], top, band, COPING);
      g.quad(P(cope[k], band), P(cope[k + 1], band), P(face[k + 1], band), P(face[k], band), COPING);
      wall(face[k], face[k + 1], band, wet, STAFF);
      wall(face[k], face[k + 1], wet, foot, WET);
      const quad = [inland[k], inland[k + 1], cope[k + 1], cope[k]];
      terraces.push(quad);
      decks.push({ id: 'basin-quay:' + (serial++), pts: quad, y: top, kind: 'terrace' });
    }
    // A solid pedestal closes each opening between one balustrade and the next.
    for (const k of chain.solid) {
      const a = pts[k], b = pts[k + 1], long = dist(a, b);
      if (long < 0.3) continue;
      const mid = lerp(a, b, 0.5), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      g.box([mid[0], top + 0.52, -mid[1]], [long + 0.1, 1.04, 0.5], STAFF, -yaw);
      g.box([mid[0], top + 1.09, -mid[1]], [long + 0.2, 0.1, 0.6], COPING, -yaw);
      const ue = (b[0] - a[0]) / long, un = (b[1] - a[1]) / long, we = -un * 0.25, wn = ue * 0.25;
      footprints.push({ id: 'basin-quay:pedestal:' + (serial++), top: top + 1.14,
        pts: [[a[0] + we, a[1] + wn], [b[0] + we, b[1] + wn], [b[0] - we, b[1] - wn], [a[0] - we, a[1] - wn]] });
    }
    // The wall returns at each end of the length, down the bank.
    for (const k of [0, pts.length - 1]) {
      wall(inland[k], cope[k], top, wet, STAFF);
      wall(inland[k], cope[k], wet, foot, WET);
    }
  }
  // A flight of steps in each opening between two lengths, down to a landing at the water.
  const ends = chains.flatMap((chain, c) => [0, chain.pts.length - 1].map((k) => ({ c, k, chain })));
  const taken = new Set();
  let flights = 0;
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const a = ends[i], b = ends[j];
    if (a.c === b.c || taken.has(i) || taken.has(j)) continue;
    const wide = dist(a.chain.pts[a.k], b.chain.pts[b.k]);
    const na = a.chain.normals[a.k], nb = b.chain.normals[b.k];
    if (wide < 6 || wide > 32 || na[0] * nb[0] + na[1] * nb[1] < 0.9) continue;
    taken.add(i); taken.add(j); flights++;
    // The terrace runs across the opening; the flight stands out from the wall into the Basin
    // (the bank under the terrace is the terrain's, which no flight cut into it could clear).
    const rise = (top - (level + 0.22)) / STEPS, low = top - STEPS * rise;
    let fe = na[0] + nb[0], fn = na[1] + nb[1];
    const fl = Math.hypot(fe, fn); fe /= fl; fn /= fl;
    const ia = a.chain.inland[a.k], ib = b.chain.inland[b.k], wa = a.chain.cope[a.k], wb = b.chain.cope[b.k];
    const at = (p, d) => [p[0] + fe * d, p[1] + fn * d];
    const quad = [ia, ib, wb, wa];
    g.quad(P(ia, top), P(ib, top), P(wb, top), P(wa, top), PAVING);
    terraces.push(quad);
    decks.push({ id: 'basin-quay:' + (serial++), pts: quad, y: top, kind: 'terrace' });
    for (let s = 0; s < STEPS; s++) {
      const d0 = s * TREAD_M, d1 = d0 + (s === STEPS - 1 ? TREAD_M + LANDING_M : TREAD_M), y = top - (s + 1) * rise;
      g.quad(P(at(wa, d0), y + rise), P(at(wb, d0), y + rise), P(at(wb, d0), y), P(at(wa, d0), y), STAFF);   // riser
      g.quad(P(at(wa, d0), y), P(at(wb, d0), y), P(at(wb, d1), y), P(at(wa, d1), y), TREAD);                 // tread
      wall(at(wa, d0), at(wa, d1), y, foot, y > wet ? STAFF : WET);                                         // cheeks
      wall(at(wb, d1), at(wb, d0), y, foot, y > wet ? STAFF : WET);
    }
    const reach = STEPS * TREAD_M + LANDING_M;
    wall(at(wa, reach), at(wb, reach), low, foot, WET);
    const pts = [wa, wb, at(wb, reach), at(wa, reach)];
    const m = lerp(wa, wb, 0.5);
    decks.push({ id: 'basin-quay:steps:' + (serial++), pts, y: low,
      heightAt: (e, n) => top - (Math.min(STEPS - 1, Math.max(0, Math.floor(((e - m[0]) * fe + (n - m[1]) * fn) / TREAD_M))) + 1) * rise });
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.78, metalness: 0.02 });
  confidence?.patch(material);
  const mesh = new THREE.Mesh(g.geometry(), material);
  mesh.name = 'context:fair:basin:quay';
  mesh.receiveShadow = true;
  mesh.castShadow = detail !== 'light';
  const raised = (e, n) => {
    for (const quad of terraces) if (insideDeck(e, n, quad)) return top;
    return ground(e, n);
  };
  // The same rows, the Basin's balustrades standing on the wall's line.
  const moved = rows.slice();
  for (const r of runs) { const row = rows[r.index].slice(); row[1] = r.e; row[2] = r.n; moved[r.index] = row; }
  return { mesh, decks, footprints, ground: raised, rows: moved, chains: chains.length, flights };
}
