// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * bridge-aprons-1871.js: the sloped planks where a street meets its bridge's deck.
 *
 * Kevin, 2026-12-25, on Clark Street at the bridge ("the railway fades as you walk over it here"): a
 * strip of green lay across the whole street where the block paving stopped and the deck began. The
 * decks (data/context/1871.json `walk_decks`, kind 'bridge') lie four centimetres over the roadway and
 * begin at the street's end, open under their edge, so the eye went in under the first board to the
 * lawn below; where a deck and its street are not quite square a wedge of it showed besides. A tapered
 * course of planks now runs from the deck's edge down to the paving across the deck's width, at both
 * ends of every street bridge. It is a floor like the deck, so a walker, a team, a horse car and its
 * rails go up it.
 *
 * No picture or report shows how the boards met the paving: the apron and its reach are ours
 * (L-1871-swing-bridges-3751).
 */

/** How far the planks reach out over the paving from the deck's edge (m). */
export const APRON_M = 0.8;
/** The planks' foot stands this far over the roadway (m). */
const FOOT_M = 0.002;

/** Each apron as a sloped floor ribbon (city-context.js createContextFloorIndex): `a` the middle of the
 *  deck's edge at `y`, `b` the middle of its foot on the street at `y1`. */
export function bridgeAprons(doc) {
  const road = +(doc?.surface_heights_m?.road ?? 3.23), out = [];
  for (const d of doc?.walk_decks ?? []) {
    if (d?.kind !== 'bridge' || !Number.isFinite(d.y) || !Array.isArray(d.pts) || d.pts.length !== 4 || d.axis_endpoints?.length !== 2) continue;
    const [A, B] = d.axis_endpoints, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (!(L > 1) || !(d.y > road)) continue;
    const ue = (B[0] - A[0]) / L, un = (B[1] - A[1]) / L;
    const width = Math.hypot(d.pts[1][0] - d.pts[0][0], d.pts[1][1] - d.pts[0][1]);
    for (const [end, s] of [[A, -1], [B, 1]]) out.push({ id: `${d.id}:apron:${s < 0 ? 'a' : 'b'}`, kind: 'bridge_apron',
      a: [end[0], end[1]], b: [end[0] + ue * s * APRON_M, end[1] + un * s * APRON_M], width_m: width, y: d.y, y1: road + FOOT_M });
  }
  return out;
}

/** The apron's top at (e, n), or null off every one: what a team and the horse cars' rails read. */
export function apronHeight(aprons, e, n) {
  for (const r of aprons) {
    const x = e - r.a[0], y = n - r.a[1];
    if (Math.abs(x) > r.width_m || Math.abs(y) > r.width_m) continue;
    const L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), ue = (r.b[0] - r.a[0]) / L, un = (r.b[1] - r.a[1]) / L;
    const s = x * ue + y * un;
    if (s < 0 || s > L || Math.abs(y * ue - x * un) > r.width_m / 2) continue;
    return r.y + (r.y1 - r.y) * s / L;
  }
  return null;
}

/**
 * The aprons as geometry to merge with `like`, one of the plank crossings' own parts: the same
 * attributes, their boards laid across the run as the deck's are (the emitter's `strip`: u metres
 * along, v metres across, halved). They cost no draw of their own.
 */
export function apronGeometry(THREE, aprons, like) {
  if (!aprons.length) return null;
  const pos = [], nor = [], uv = [], index = [];
  for (const r of aprons) {
    const L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), ue = (r.b[0] - r.a[0]) / L, un = (r.b[1] - r.a[1]) / L;
    const h = r.width_m / 2, k = pos.length / 3, drop = (r.y - r.y1) / L, m = Math.hypot(1, drop);
    // left of the way out, then right of it: (-un, ue) is left
    for (const [end, y, u] of [[r.a, r.y, 0], [r.b, r.y1, L / 2]]) for (const s of [1, -1]) {
      pos.push(end[0] - un * h * s, y, -(end[1] + ue * h * s));
      nor.push(ue * drop / m, 1 / m, -un * drop / m);
      uv.push(u, s * h / 2);
    }
    index.push(k, k + 1, k + 3, k, k + 3, k + 2);
  }
  const order = like.index ? [...Array(pos.length / 3).keys()] : index;
  const made = { position: pos, normal: nor, uv }, g = new THREE.BufferGeometry();
  for (const [name, from] of Object.entries(like.attributes)) {
    const size = from.itemSize, data = new from.array.constructor(order.length * size);
    order.forEach((v, i) => { for (let c = 0; c < size; c++) data[i * size + c] = made[name] ? made[name][v * size + c] : from.array[c]; });
    g.setAttribute(name, new THREE.BufferAttribute(data, size, from.normalized));
  }
  if (like.index) g.setIndex(new THREE.BufferAttribute(new like.index.array.constructor(index), 1));
  return g;
}
