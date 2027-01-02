// SPDX-License-Identifier: GPL-3.0-or-later
// The downtown streets from wall to wall: block roadways, stone curbs, flagged sidewalks that run
// up to the fronts, corner lamps and the trodden ground of the yards behind. Photographs of the
// Monadnock, the Masonic Temple and the Palmer House show these surfaces with no grass anywhere
// (data/traces/fairgrounds/1893/landmark-views/). Curb lines, flag and block sizes, the exact lamp
// corners and the yard surface are estimates.
//
// Everything is read from the street rows and building plots in the scene document, so a street
// added there is paved here without a change. The walks along the cable lines are drawn with the
// tracks (downtown-transit-1893.js); this fills the ground they leave. A row under eight metres wide
// is an alley: rough stone from wall to wall, with no sidewalk. The streets past the document's edge
// come from downtown-beyond-1893.js.
import * as THREE from 'three';
import { walkMaterial, projectWalk } from './prairie-walks-1893.js';
import { offset, turnout, walkAxes } from './downtown-transit-1893.js';
import { lamp } from './south-walks-1893.js';
import { easeShade } from './shade-1893.js';
import { sculpture } from './basin-mesh.js';

/** Batches with their own walks: the residential and southern streets keep their lawns. */
const KEEP = /^(prairie|south|indiana)_/;
const CURB = 6, WALL = 10.9, REACH = 15.5, WALK_LIFT = .085, ROAD_LIFT = .062, YARD_LIFT = .03;
/** How far a street runs on past the last mapped corner when a building stands along it there. */
const STUB = 46;

const color = (hex) => new THREE.Color(hex);
const flags = ['#bcb3a3', '#c0b7a7', '#b8af9f'].map(color), curbTone = color('#b2a998'), riser = color('#6f6758');
const setts = color('#756f66'), yard = color('#7f776a');
const rough = color('#8b8375'), rail = color('#8f9088'), groove = color('#35322e');

// ---- convex plan geometry, in [east, north] metres ------------------------------------------

const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
/** The part of a convex polygon to the left of a→b (or to the right, with `keep` -1). */
export function clip(poly, a, b, keep = 1) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], s = keep * side(a, b, p), t = keep * side(a, b, q);
    if (s >= 0) out.push(p);
    if ((s > 0 && t < 0) || (s < 0 && t > 0)) out.push([p[0] + (q[0] - p[0]) * s / (s - t), p[1] + (q[1] - p[1]) * s / (s - t)]);
  }
  return area(out) > 1e-4 ? out : [];
}
const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const ccw = (p) => (area(p) < 0 ? [...p].reverse() : p);
const box = (p) => { let [w, s, e, n] = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of p) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); } return [w, s, e, n]; };
const apart = (a, b) => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1];
/** What is left of a convex polygon once the convex holes are cut from it. */
export function subtract(poly, holes) {
  let rest = [poly];
  const bounds = box(poly);
  for (const hole of holes) {
    if (apart(bounds, hole.box)) continue;
    const next = [];
    for (let piece of rest) {
      for (let i = 0; i < hole.pts.length && piece.length; i++) {
        const a = hole.pts[i], b = hole.pts[(i + 1) % hole.pts.length];
        const outer = clip(piece, a, b, -1);
        if (outer.length) next.push(outer);
        piece = clip(piece, a, b);
      }
    }
    rest = next;
    if (!rest.length) break;
  }
  return rest;
}
const within = (p, hole) => hole.pts.every((a, i) => side(a, hole.pts[(i + 1) % hole.pts.length], p) >= 0);
const solid = (pts) => { const q = ccw(pts); return { pts: q, box: box(q) }; };

// ---- the streets ----------------------------------------------------------------------------

function axis([e, n, u, v, key, name, curb = CURB, wall = WALL], width = 12) {
  const length = Math.hypot(u - e, v - n), t = [(u - e) / length, (v - n) / length];
  // `s` runs along the row and `d` to its right.
  return { a: [e, n], b: [u, v], t, length, key, name, width, curb, wall, at: (s, d) => [e + s * t[0] + d * t[1], n + s * t[1] - d * t[0]] };
}
/** Street railway tracks that carry no service in this scene. Each path runs the way its cars ran, on
 *  the right of the street. `cable` shows the slot.
 *  Loops: Rand, McNally's 1893 guide, pp. 43-44 (rand_mcnally_1893_downtown_transport): the North Side,
 *  West Side and Southwest cables turn on Dearborn, State and the streets between.
 *  Seen: the second track on State and both tracks on Randolph stand in the Reynolds card of the Masonic
 *  Temple, about 1892 to 1893. The second track on Dearborn stands in two undated later photographs of
 *  the Monadnock; the guide proves one track there in 1893, not two. Spacing and corners are estimates. */
const TRACKS = [
  { cable: true, path: [[592, -1091.3], [715.5, -1090.22], [713.74, -950.39], [710.61, -811.93], [589, -813.1]] },
  { cable: true, path: [[710.61, -811.93], [713.74, -950.39], [715.5, -1090.22]] },
  { cable: true, path: [[587, -676], [710.23, -674.93], [709.81, -522.56], [705.31, -388.26], [704.95, -256.86], [583, -255.2]] },
  { cable: true, path: [[585, -523.3], [709.81, -522.56], [825.42, -525.2], [823.65, -382.58], [705.31, -388.26], [584.5, -387.7]] },
  { path: [[823.65, -382.58], [820.55, -255.31], [820.17, -118.31]] },
  { path: [[704.95, -256.86], [820.55, -255.31], [970.57, -258.73]] },
  { path: [[970.57, -258.73], [820.55, -255.31], [704.95, -256.86]] },
];
const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < .05;

/** The rows to pave, with short runs added where a mapped street stops at a corner but buildings go on. */
export function pavedStreets(doc, plots, beyond = []) {
  const own = [], others = [];
  for (const batch of doc.batches) {
    if (!batch.map_street) continue;
    (KEEP.test(batch.id) ? others : own).push(...batch.rows.map(row => batch.width_m < 8 && !KEEP.test(batch.id) ? Object.assign(axis([...row.slice(0, 4), row[4], row[5], batch.width_m / 2, batch.width_m / 2]), { alley: true })
      : axis(row.slice(0, 6), KEEP.test(batch.id) ? batch.width_m : 2 * CURB)));
  }
  const more = beyond.map(row => Object.assign(axis(row), { beyond: true, ends: [{ open: false }, { open: false }] }));
  own.push(...more);
  const all = [...own, ...others];
  const goesOn = (p, t, self) => all.some(r => r !== self && [[r.a, r.t], [r.b, [-r.t[0], -r.t[1]]]].some(([q, d]) => near(p, q) && d[0] * t[0] + d[1] * t[1] > .8));
  const stubs = [];
  for (const r of own) if (r.alley) r.ends = [{ open: false }, { open: false }]; else if (!r.beyond) for (const [p, t] of [[r.a, [-r.t[0], -r.t[1]]], [r.b, r.t]]) {
    const end = { open: !goesOn(p, t, r) };
    (r.ends ??= []).push(end);
    if (!end.open) continue;
    const ahead = axis([...p, p[0] + t[0] * STUB, p[1] + t[1] * STUB, r.key, r.name]);
    const fronted = [-1, 1].some(d => hits(plots, ahead.at(22, 0), [ahead.t[1] * d, -ahead.t[0] * d], REACH) !== null);
    if (fronted) { end.open = false; stubs.push(Object.assign(ahead, { ends: [{ open: false }, { open: false }], stub: true })); }
  }
  return { own: [...own, ...stubs], others };
}

/** Distance from a point to the first building in a direction, or null. */
function hits(plots, [x, y], [dx, dy], far) {
  let best = null;
  const reach = [Math.min(x, x + dx * far), Math.min(y, y + dy * far), Math.max(x, x + dx * far), Math.max(y, y + dy * far)];
  for (const { pts, box: b } of plots) {
    if (reach[2] < b[0] || b[2] < reach[0] || reach[3] < b[1] || b[3] < reach[1]) continue;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const s = ((p[0] - x) * ey - (p[1] - y) * ex) / den, t = ((p[0] - x) * dy - (p[1] - y) * dx) / den;
      if (s > 2 && s <= far && t >= 0 && t <= 1 && (best === null || s < best)) best = s;
    }
  }
  return best;
}

/** The blocks the paved streets close off, each pulled in to the building line. */
function blocks(streets) {
  const nodes = [], walls = new Map(), id = (p) => { let i = nodes.findIndex(q => near(p, q.p)); if (i < 0) i = nodes.push({ p, out: [] }) - 1; return i; };
  for (const r of streets) { const a = id(r.a), b = id(r.b); nodes[a].out.push(b); nodes[b].out.push(a); walls.set(a + '>' + b, r.wall).set(b + '>' + a, r.wall); }
  const turn = (i, j) => Math.atan2(nodes[j].p[1] - nodes[i].p[1], nodes[j].p[0] - nodes[i].p[0]);
  for (const [i, n] of nodes.entries()) n.out.sort((a, b) => turn(i, a) - turn(i, b));
  const seen = new Set(), found = [];
  for (const [i, n] of nodes.entries()) for (const j of n.out) {
    const ring = [], back = []; let a = i, b = j;
    while (!seen.has(a + '>' + b)) {
      seen.add(a + '>' + b); ring.push(nodes[a].p); back.push(walls.get(a + '>' + b));
      // Keep the block on the left: leave each corner by the next street clockwise from the one behind.
      const o = nodes[b].out, k = o.indexOf(a); [a, b] = [b, o[(k + o.length - 1) % o.length]];
    }
    if (ring.length < 3 || area(ring) < 500 || area(ring) > 60000) continue;
    let poly = ccw([...[box(ring)].map(([w, s, e, t]) => [[w, s], [e, s], [e, t], [w, t]])[0]]);
    for (let k = 0; k < ring.length && poly.length; k++) {
      const p = ring[k], q = ring[(k + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = back[k] - .5, m = [-(q[1] - p[1]) / l * d, (q[0] - p[0]) / l * d];
      poly = clip(poly, [p[0] + m[0], p[1] + m[1]], [q[0] + m[0], q[1] + m[1]]);
    }
    if (poly.length) found.push(poly);
  }
  return found;
}

// ---- the surfaces ---------------------------------------------------------------------------

class Ground {
  constructor(ground) { this.ground = ground; this.p = []; this.n = []; this.c = []; this.w = []; this.i = []; }
  /** A level piece, with its place along and across the street for the joints. */
  top(poly, lift, tone, frame) {
    const q = ccw(poly), at = this.p.length / 3;
    for (const [e, n] of q) { this.p.push(e, this.ground(e, n) + lift, -n); this.n.push(0, 1, 0); this.c.push(tone.r, tone.g, tone.b); this.w.push(...(frame ? frame(e, n) : [0, 0])); }
    for (let k = 1; k < q.length - 1; k++) this.i.push(at, at + k, at + k + 1);
  }
  /** The upright face of a curb under p→q, seen from the right of that line. */
  face(p, q, lift, tone) {
    const at = this.p.length / 3, l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    for (const [[e, n], h] of [[p, -.02], [q, -.02], [q, lift], [p, lift]]) { this.p.push(e, this.ground(e, n) + h, -n); this.n.push(m[0], 0, m[1]); this.c.push(tone.r, tone.g, tone.b); this.w.push(0, 0); }
    this.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  mesh(material, name) {
    const g = new THREE.BufferGeometry();
    for (const [key, list, size] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['aPave', this.w, 2]]) g.setAttribute(key, new THREE.Float32BufferAttribute(list, size));
    g.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(this.p.length / 3).fill(1), 1));
    g.setIndex(this.i);
    projectWalk(g);
    if (name.startsWith('context:fair:')) { // the same scale and direction as the scene's other roadways
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, -uv.getY(i) / 2);
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name; mesh.receiveShadow = true;
    return mesh;
  }
}

/** Joints drawn in the surface, so a whole block costs a few faces: flags a pace long in two courses,
 *  or rows of narrow blocks laid across the street. They fade where a joint is under a pixel. */
function joints(material, kind) {
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  const look = kind === 'alley' ? `
      vec2 cell = vPave / vec2(.31, .36); cell.x += .43 * mod(floor(cell.y), 2.0) + .12 * sin(floor(cell.y) * 2.3);
      vec2 px = max(fwidth(vPave / vec2(.31, .36)), 1e-4), f = fract(cell);
      float seen = 1.0 - smoothstep(.25, .9, max(px.x, px.y));
      float one = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
      vec2 gap = smoothstep(vec2(.0), vec2(.05 + .08 * one) + px, min(f, 1.0 - f));
      diffuseColor.rgb *= mix(.84, (.55 + .45 * gap.x * gap.y) * (.76 + .44 * one), seen);` : kind === 'road' ? `
      vec2 cell = vec2(vPave.x / .125, vPave.y / .27); cell.y += .5 * mod(floor(cell.x), 2.0);
      vec2 px = max(fwidth(vPave / vec2(.125, .27)), 1e-4), f = fract(cell);
      float seen = 1.0 - smoothstep(.25, .8, max(px.x, px.y));
      float one = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
      vec2 gap = smoothstep(vec2(.0), vec2(.16, .07) + px, min(f, 1.0 - f));
      diffuseColor.rgb *= mix(.9, (.74 + .26 * gap.x * gap.y) * (.9 + .2 * one), seen);
      // Wheels keep two bands cleaner than the crown and the gutters.
      float d = abs(vPave.y); diffuseColor.rgb *= 1.0 - .16 * smoothstep(4.4, 5.9, d) + .07 * exp(-pow((d - 3.1) / .8, 2.0));` : `
      vec2 cell = vec2(vPave.x / 1.52, vPave.y / 2.2); cell.x += .37 * mod(floor(cell.y), 2.0);
      vec2 px = max(fwidth(vPave / vec2(1.52, 2.2)), 1e-4), f = fract(cell);
      float seen = 1.0 - smoothstep(.2, .7, max(px.x, px.y));
      float one = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453);
      vec2 gap = smoothstep(vec2(.0), vec2(.011, .008) + px, min(f, 1.0 - f));
      diffuseColor.rgb *= mix(1.0, (.66 + .34 * gap.x * gap.y) * (.93 + .14 * one), seen);`;
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    shader.vertexShader = 'attribute vec2 aPave; varying vec2 vPave;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPave = aPave;');
    shader.fragmentShader = 'varying vec2 vPave;\n' + shader.fragmentShader.replace('#include <lights_physical_fragment>', `if (vPave.y != 0.0) {${look}\n    }\n#include <lights_physical_fragment>`);
  };
  material.customProgramCacheKey = () => key + '|downtown-' + kind;
  return material;
}

export function layDowntown(doc, ground, confidence, detail, beyond = null) {
  const light = detail === 'light', out = { batches: new Set(), meshes: [], decks: [] };
  for (const b of doc.batches) if (b.map_street && !KEEP.test(b.id)) out.batches.add(b.id);
  if (!out.batches.size) return out;
  const masses = (doc.background_massing?.masses ?? []).map(({ e, n, w, d, bearing_deg: r }) => {
    const c = Math.cos(r * Math.PI / 180), s = Math.sin(r * Math.PI / 180);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [e + i * w / 2 * c + j * d / 2 * s, n - i * w / 2 * s + j * d / 2 * c]);
  });
  const plots = [...(doc.downtown_fronts ?? []), ...(doc.south_fronts ?? []), ...(beyond?.fronts ?? []), ...(beyond?.boxes ?? [])].map(f => f.pts).concat(masses).map(solid);
  const { own, others } = pavedStreets(doc, plots, beyond?.near);
  const strip = (r, from, to, inner, outer) => solid([r.at(from, inner), r.at(from, outer), r.at(to, outer), r.at(to, inner)]);
  const reachOf = (r, k) => (r.ends[k].open ? CURB : 0);
  const elsewhere = others.map(r => strip(r, 0, r.length, -r.width / 2, r.width / 2));
  // The roadways, each laid clear of those before it, so a crossing is paved once.
  const road = new Ground(ground), alley = new Ground(ground), roads = [...elsewhere];
  for (const r of [...own].sort((a, b) => !!a.alley - !!b.alley)) {
    const from = -reachOf(r, 0) - .4, to = r.length + reachOf(r, 1) + .4, count = Math.ceil((to - from) / (light ? 24 : 12));
    const frame = (e, n) => [(e - r.a[0]) * r.t[0] + (n - r.a[1]) * r.t[1], (e - r.a[0]) * r.t[1] - (n - r.a[1]) * r.t[0] + 1e-4];
    for (let j = 0; j < count; j++) {
      const piece = strip(r, from + (to - from) * j / count, from + (to - from) * (j + 1) / count, -r.curb, r.curb);
      for (const q of subtract(piece.pts, roads)) (r.alley ? alley : road).top(q, ROAD_LIFT, r.alley ? rough : setts, frame);
    }
    roads.push(strip(r, from, to, -r.curb, r.curb));
  }
  for (const r of beyond?.far ?? []) road.top(strip(axis(r), 0, axis(r).length, -CURB, CURB).pts, ROAD_LIFT - .01, setts);
  // The sidewalks, curb to wall, round the strips that stand along the cable lines already.
  const lines = (doc.downtown_transit ?? []).filter(s => s.kind === 'cable' && s.walks !== false);
  const laid = lines.flatMap(s => walkAxes(s, doc.downtown_transit)).flatMap(({ a, b, width, inset = 6.5 }) => {
    const r = axis([...a, ...b]);
    return r.length > 2 * inset ? [-1, 1].map(d => strip(r, inset, r.length - inset, d * CURB, d * width)) : [];
  });
  const walk = new Ground(ground), heightAt = (e, n) => ground(e, n) + WALK_LIFT;
  const inRoad = (p) => roads.some(h => !(p[0] < h.box[0] || p[0] > h.box[2] || p[1] < h.box[1] || p[1] > h.box[3]) && within(p, h));
  const holes = [...roads, ...laid];
  for (const r of own) if (!r.alley) for (const d of [-1, 1]) {
    const from = r.ends[0].open ? -WALL : 0, to = r.length + (r.ends[1].open ? WALL : 0), count = Math.ceil((to - from) / (light ? 14 : 7));
    const s = (j) => from + (to - from) * j / count, face = [d * r.t[1], -d * r.t[0]];
    const reach = Array.from({ length: count }, (_, j) => {
      const seen = [.08, .35, .65, .92].map(k => hits(plots, r.at(s(j + k), 0), face, REACH)).filter(x => x !== null);
      return seen.length ? Math.max(...seen, seen.length < 4 ? r.wall : 0) + .06 : null; // past a corner, the usual line
    });
    // A corner takes the line of the nearest front, and an open lot the usual building line.
    const line = (j) => { for (let k = 0; k < 4; k++) for (const i of [j - k, j + k]) if (reach[i] != null) return k ? Math.max(r.wall, reach[i]) : reach[i]; return r.wall; };
    for (let j = 0; j < count; j++) {
      const outer = Math.max(line(j), r.curb + 1.5), piece = strip(r, s(j), s(j + 1), d * r.curb, d * outer);
      const frame = (e, n) => [(e - r.a[0]) * r.t[0] + (n - r.a[1]) * r.t[1], d * ((e - r.a[0]) * r.t[1] - (n - r.a[1]) * r.t[0]) - r.curb + .001];
      for (const q of subtract(piece.pts, holes)) {
        let stone = ccw(q);
        for (let i = 0; i < q.length; i++) {
          const a = q[i], b = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (l < .02) continue;
          const m = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], mid = [(a[0] + b[0]) / 2 + m[0] * .05, (a[1] + b[1]) / 2 + m[1] * .05];
          if (!inRoad(mid)) continue;
          walk.face(a, b, WALK_LIFT, riser);
          const x = [a[0] - m[0] * .32, a[1] - m[1] * .32], y = [b[0] - m[0] * .32, b[1] - m[1] * .32];
          const edge = clip(stone, x, y, -1);
          if (edge.length) walk.top(edge, WALK_LIFT, curbTone);
          stone = clip(stone, x, y);
          if (!stone.length) break;
        }
        if (stone.length) walk.top(stone, WALK_LIFT, flags[j % 3], frame);
      }
      holes.push(piece);
    }
    // One level strip to walk on for each side of the block, from curb to curb of the cross streets.
    const cut = (end) => { // where the crossing roadways let the walk begin
      const p = end ? r.b : r.a;
      const width = Math.max(0, ...own.filter(o => o !== r && !o.alley && (near(o.a, p) || near(o.b, p)) && Math.abs(o.t[0] * r.t[0] + o.t[1] * r.t[1]) < .5).map(o => o.curb));
      return width || (roads.some(h => within(r.at(end ? r.length + .2 : -.2, 0), h) && within(r.at(end ? r.length - 1 : 1, d * (r.curb + 1.5)), h)) ? CURB : 0);
    };
    const start = r.ends[0].open && !cut(0) ? from : cut(0), stop = r.length - (r.ends[1].open && !cut(1) ? -WALL : cut(1));
    const depth = Math.max(...reach.map(x => x ?? r.wall));
    if (stop - start > 2) {
      const pts = [r.at(start, d * r.curb), r.at(stop, d * r.curb), r.at(stop, d * depth), r.at(start, d * depth)];
      out.decks.push({ id: 'downtown:pavement:' + r.key + ':' + Math.round(r.a[0]) + ':' + Math.round(r.a[1]) + ':' + d + (r.stub ? ':on' : ''), pts, y: heightAt(...pts[0]), heightAt });
    }
  }
  // The ground behind the fronts.
  const yards = new Ground(ground), step = light ? 32 : 16;
  const behind = blocks(own.filter(r => !r.stub && !r.alley));
  for (const r of own) for (const d of [-1, 1]) { // a front row with no mapped street behind it
    if (r.stub || r.alley || r.beyond) continue;
    const mid = r.at(r.length / 2, d * 25);
    if ((beyond?.grounds ?? []).some(g => within(mid, solid(g.pts))) || behind.some(b => within(mid, { pts: b }))) continue;
    for (const { pts, box: b } of plots) {
      const p = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], s = (p[0] - r.a[0]) * r.t[0] + (p[1] - r.a[1]) * r.t[1], o = d * ((p[0] - r.a[0]) * r.t[1] - (p[1] - r.a[1]) * r.t[0]);
      if (s > 0 && s < r.length && o > 0 && o < 40) { behind.push(strip(r, 11, r.length - 11, d * (WALL - .5), d * 46).pts); break; }
    }
  }
  for (const poly of behind) {
    const [w, s, e, n] = box(poly);
    for (let x = w; x < e; x += step) for (let y = s; y < n; y += step) {
      const q = subtract([[x, y], [x + step, y], [x + step, y + step], [x, y + step]], []).flatMap(c => {
        let p = c; for (let i = 0; i < poly.length && p.length; i++) p = clip(p, poly[i], poly[(i + 1) % poly.length]); return p.length ? [p] : [];
      });
      for (const p of q) yards.top(p, YARD_LIFT, yard);
    }
  }
  for (const { pts, walk: stone } of beyond?.grounds ?? []) yards.top(pts, stone ? WALK_LIFT : YARD_LIFT, stone ? flags[2] : yard);
  for (const [w, s, e, n] of beyond?.sheets ?? []) yards.top([[w, s], [e, s], [e, n], [w, n]], YARD_LIFT, yard);
  // Rails lie with their heads just over the blocks, a dark groove on either side.
  const steel = new Ground(ground), cables = (doc.downtown_transit ?? []).filter(s => s.kind === 'cable');
  for (const { path, cable } of TRACKS) {
    const laidBy = (a, b) => cables.some(s => s.path.some((p, i) => i && Math.hypot(s.path[i - 1][0] - a[0], s.path[i - 1][1] - a[1]) < 3 && Math.hypot(p[0] - b[0], p[1] - b[1]) < 3));
    if (path.some((p, i) => i && laidBy(path[i - 1], p))) continue;
    const bent = turnout(offset(path, 1.76)), points = [bent[0]], step = light ? 24 : 12;
    bent.slice(1).forEach((p, i) => { const q = bent[i], c = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / step); for (let k = 1; k <= c; k++) points.push([q[0] + (p[0] - q[0]) * k / c, q[1] + (p[1] - q[1]) * k / c]); });
    const lines = [[-.752, .069, .1, rail], [.752, .069, .1, rail], ...(light ? [] : [[-.752, .15, .09, groove], [.752, .15, .09, groove]]), ...(cable ? [[0, .105, .094, groove]] : [])];
    for (const [d, w, lift, tone] of lines) {
      const a = offset(points, d - w / 2), b = offset(points, d + w / 2);
      for (let k = 1; k < points.length; k++) steel.top([a[k - 1], b[k - 1], b[k], a[k]], lift, tone);
    }
  }
  const surface = (kind) => {
    const m = walkMaterial(detail, null);
    m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = { yard: -1, rails: -4 }[kind] ?? -2;
    if (kind !== 'yard' && kind !== 'rails') joints(m, kind);
    easeShade(m); confidence?.patch(m);
    return m;
  };
  out.meshes.push(road.mesh(surface('road'), 'context:fair:downtown_streets'), walk.mesh(surface('walk'), 'context:downtown-walks'), yards.mesh(surface('yard'), 'context:downtown-yards'), steel.mesh(surface('rails'), 'context:downtown-rails'));
  if (alley.i.length) out.meshes.push(alley.mesh(surface('alley'), 'context:downtown-alleys'));
  // Gas lamps on opposite corners of each crossing, a hand's breadth inside the curb.
  const g = sculpture(); lamp(g, [0, 0, 0], !light);
  const post = g.geometry(), corners = [];
  for (const r of own) for (const [k, p] of [[0, r.a], [1, r.b]]) {
    if (Math.abs(r.t[0]) > Math.abs(r.t[1]) || r.stub || r.alley || r.curb < CURB) continue;
    for (const d of [-1, 1]) {
      const along = (k ? r.length : 0) + (k ? -1 : 1) * (CURB + .55), at = r.at(along, d * (CURB + .55));
      if ((d > 0) === !!k && !inRoad(at) && !corners.some(c => Math.hypot(c[0] - at[0], c[1] - at[1]) < 3)) corners.push(at);
    }
  }
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 });
  confidence?.patch(metal);
  const lamps = new THREE.InstancedMesh(post, metal, corners.length), m = new THREE.Matrix4();
  corners.forEach(([e, n], i) => lamps.setMatrixAt(i, m.makeTranslation(e, heightAt(e, n), -n)));
  lamps.name = 'context:downtown-lamps'; lamps.castShadow = true; lamps.computeBoundingSphere();
  out.meshes.push(lamps);
  out.triangles = [road, alley, walk, yards, steel].reduce((t, x) => t + x.i.length / 3, 0) + corners.length * (post.index ?? post.getAttribute('position')).count / 3;
  out.lamps = corners;
  return out;
}
