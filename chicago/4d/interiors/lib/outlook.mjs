// T-4070: the street through openings.
//
// The ticket: "Draw the street only through windows and open doors; release distant exterior
// textures while inside." A visitor in a room sees the town only through the openings of the
// rooms in view (cells.mjs visibleRooms): its windows, its hoist doors and its street doors
// whose leaf is open. This module carries the eye's sightlines out through them.
//
// From the eye's point, the sightlines that reach a room are bundles (cells.mjs): an arc of plan
// directions, a range of slopes (rise over plan distance) and the least plan distance travelled.
// Each bundle of a room in view is passed through each of the room's openings to the street, as
// through any portal, and what passes is a VIEW: the street seen through that opening from the
// eye. A thing outside (a sphere: the bounds a renderer culls by) can be seen only if one view's
// directions meet its arc, one view's slopes meet its heights at its distances, and it lies at
// least as far as that opening. The test is made whole across each opening and each thing, so
// what is seen is never culled; a little more than is seen may be drawn.
//
// `outlook` answers the street as the eye sees it this frame: `all` where the eye is in no room
// (on the street, in a wall, or a building of several parts, which cells.mjs draws whole), `none`
// where no opening is in view, `some` with its views otherwise. `nearOutlook` is the union of the
// outlooks from the eye and from points SLACK_M round it (those in a room): what the visitor could
// see a step or two on, which decides which pictures are kept (renderers/web/js/street-through.js),
// so a picture let go comes back before it is wanted.
//
// Pure: no three.js, no file access, no bare imports; it runs in a worker, the page or node.

import { visibleRooms, roomsAt, passLink } from './cells.mjs';
import { toPlan } from './walk.mjs';

export const OUTLOOK = 'outlook/1';
/** A picture is kept while anything drawing it is seen from within this of the eye (m). */
export const SLACK_M = 1.5;
/** Anything reaching to within this of the eye (m) is the visitor's own and always drawn. */
export const EYE_KEEP_M = 1;

const TAU = 2 * Math.PI;
const mod = (a) => ((a % TAU) + TAU) % TAU;
const EPS = 1e-6;

/** The graph's openings to the street, by the room they open from. */
const byRoom = new WeakMap();
function outsideOf(graph) {
  let m = byRoom.get(graph);
  if (!m) {
    m = new Map();
    for (const l of graph.outside ?? []) {
      if (!m.has(l.to)) m.set(l.to, []);
      m.get(l.to).push(l);
    }
    byRoom.set(graph, m);
  }
  return m;
}

/**
 * The street as seen from the eye (plan frame: x, z in plan, y over the plan's base).
 * opts.shut(portalId): true where a drawn leaf closes the portal (a street door, shut).
 * opts.view: visibleRooms' answer for this eye, when the caller has it already.
 * Answers { schema, street: 'all' | 'some' | 'none', views: [{ portal, kind, room, arcs, lo, hi,
 * near }], eye: { x, y, z }, rooms: Set of room indices in view }.
 */
export function outlook(graph, eye, opts = {}) {
  const shut = opts.shut ?? (() => false);
  const v = opts.view ?? visibleRooms(graph, eye, { shut });
  const base = { schema: OUTLOOK, eye: { x: eye.x, y: eye.y, z: eye.z }, rooms: v.rooms };
  if (v.all || v.start === 'outside' || !v.explored) return { ...base, street: 'all', views: [] };
  const out = outsideOf(graph);
  const views = [];
  for (const i of v.rooms) {
    const links = out.get(i);
    if (!links) continue;
    for (const l of links) {
      if (shut(l.portal)) continue;
      for (const b of v.explored[i] ?? []) {
        const next = passLink(eye.x, eye.y, eye.z, b, l);
        if (next) views.push({ portal: l.portal, kind: l.kind, room: i, arcs: next.arcs, lo: next.lo, hi: next.hi, near: next.near });
      }
    }
  }
  return { ...base, street: views.length ? 'some' : 'none', views };
}

/**
 * The street as seen from the eye and from the points SLACK_M round it that stand in a room of
 * the building (each at the eye's height). Answers { schema, street, looks: [outlook] }: `all`
 * if any look is, `none` if every look is, `some` otherwise.
 */
export function nearOutlook(graph, eye, opts = {}) {
  const slack = opts.slack ?? SLACK_M;
  const looks = [outlook(graph, eye, opts)];
  if (looks[0].street !== 'all' && slack > 0) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]]) {
      const p = { x: eye.x + dx * slack, y: eye.y, z: eye.z + dz * slack };
      if (!roomsAt(graph, p.x, p.y, p.z).length) continue;
      looks.push(outlook(graph, p, { shut: opts.shut }));
    }
  }
  const street = looks.some((l) => l.street === 'all') ? 'all' : looks.every((l) => l.street === 'none') ? 'none' : 'some';
  return { schema: OUTLOOK, street, looks };
}

/** Whether arcs a and b ({ s, w }) share a direction. */
function overlaps(a, b) {
  if (a.w >= TAU - EPS || b.w >= TAU - EPS) return true;
  const d = mod(b.s - a.s);
  return d <= a.w + EPS || d + b.w >= TAU - EPS;
}

/** The slopes from height y that meet heights [h0, h1] at plan distances [d0, d1] (cells.mjs). */
function slopes(y, h0, h1, d0, d1) {
  const at = (h, d) => (h - y) / d;
  const v = [at(h0, d0), at(h0, d1), at(h1, d0), at(h1, d1)];
  return [Math.min(...v), Math.max(...v)];
}

/**
 * Whether anything within the sphere at plan point (x, z), height y, radius r, can be seen
 * through the openings of `look` (an outlook or a nearOutlook).
 */
export function seesSphere(look, x, y, z, r) {
  if (look.street === 'all') return true;
  if (look.street === 'none') return false;
  if (look.looks) return look.looks.some((l) => seesSphere(l, x, y, z, r));
  const e = look.eye;
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
  // whatever reaches to within EYE_KEEP_M of the eye is the visitor's own (a thing held, the
  // building round them), not the street: it is left to be drawn
  if (Math.hypot(d, y - e.y) - r <= EYE_KEEP_M) return true;
  const half = d <= r + EPS ? Math.PI : Math.asin(Math.min(1, r / d));
  const arc = half >= Math.PI ? { s: 0, w: TAU } : { s: mod(Math.atan2(dz, dx) - half), w: 2 * half };
  const d0 = Math.max(d - r, EPS), d1 = d + r;
  const [s0, s1] = slopes(e.y, y - r, y + r, d0, d1);
  for (const v of look.views) {
    if (d1 < v.near - EPS) continue;               // wholly nearer than the opening
    if (s1 < v.lo - EPS || s0 > v.hi + EPS) continue;
    if (v.arcs.some((a) => overlaps(a, arc))) return true;
  }
  return false;
}

/**
 * A test in the page's frame (three.js: x east, y up, z south) for a building placed by `frame`
 * (walk.mjs contextFrame): (x, y, z, r) => whether that sphere can be seen through `look`.
 */
export function worldTest(look, frame) {
  if (look.street === 'all') return () => true;
  if (look.street === 'none') return () => false;
  return (x, y, z, r) => {
    const [px, pz] = toPlan(frame, x, -z);
    return seesSphere(look, px, y - frame.y, pz, r);
  };
}

/** The portals the eye sees the street through (a key: the same openings in view, the same key). */
export function openingsOf(look) {
  if (look.street !== 'some') return look.street;
  const ids = new Set();
  for (const l of look.looks ?? [look]) for (const v of l.views ?? []) ids.add(v.portal);
  return [...ids].sort().join(',');
}
