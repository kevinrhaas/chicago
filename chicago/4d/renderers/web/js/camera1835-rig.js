// SPDX-License-Identifier: GPL-3.0-or-later
// T-4512..4514, T-4517..4518. Only the 1835 development experiment imports this.
// The walker supplies an eye each frame. Never feed the rendered pose back to the walker.
import { deckGroundHeight, insideDeck } from './deck-surface.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const mix = (a, b, k) => a + (b - a) * k;

// Length behind the eye (m), side offset (m), elevation of the arm (rad),
// downward framing adjustment (rad), change from the visitor's vertical FOV (deg).
const VIEWS = {
  first:    [0,    0,    0,    0,     0],
  shoulder: [2.10, 0.56, 0.04, 0.12, -4],
  close:    [3.15, 0.25, 0.14, 0.10, -3],
  follow:   [5,    0,    0.25, 0.06, -2],
  high:     [8,    0,    0.51, 0.04, -5],
  orbit:    [6,    0,    0.30, 0.08, -6],
};

function nearEdge(e, n, a, b, radius) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const x = e - a[0], y = n - a[1];
  const t = clamp((x * dx + y * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return (x - t * dx) ** 2 + (y - t * dy) ** 2 < radius * radius;
}

function obstructs(fp, e, n, y, radius) {
  if (fp.ground || (fp.clearAbove && y > fp.top + radius)) return false;
  // A fort's footprint is the whole enclosure. Its gates publish live wall segments.
  if (fp.walls) {
    return fp.walls.some(w => w.blocks?.() !== false && nearEdge(e, n, w.a, w.b, radius + (w.half ?? 0)));
  }
  const door = fp.doorways?.find(d => insideDeck(e, n, d.zone));
  const pts = door ? (door.isOpen?.() ? door.open : door.shut) : fp.pts;
  if (!pts?.length) return false;
  if (insideDeck(e, n, pts)) return true;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    if (nearEdge(e, n, pts[j], pts[i], radius)) return true;
  }
  return false;
}

// Filter once per arm, then sample a little closer together than the camera radius.
// The padding covers the gaps between samples even at a zero-thickness fence.
// Static bounds are cached by footprint. Gate state and moving people stay live.
function clearanceProbe({ terrain, decks = [], footprints = [], occluders, bodies }) {
  const boxes = new WeakMap();
  const nearby = [], posts = [];
  function overlaps(fp, e, n, reach) {
    if (fp.walls || !fp.pts?.length) return true;
    let box = boxes.get(fp);
    if (!box || box.pts !== fp.pts) {
      let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
      for (const [x, y] of fp.pts) {
        minE = Math.min(minE, x); maxE = Math.max(maxE, x);
        minN = Math.min(minN, y); maxN = Math.max(maxN, y);
      }
      box = { minE, maxE, minN, maxN, pts: fp.pts };
      boxes.set(fp, box);
    }
    return e + reach >= box.minE && e - reach <= box.maxE && n + reach >= box.minN && n - reach <= box.maxN;
  }

  return function clearLength(eye, dx, dy, dz, radius, mounted) {
    const length = Math.hypot(dx, dy, dz);
    if (length < 0.001) return length;
    const centreE = eye.x + dx / 2, centreN = -eye.z - dz / 2, reach = length / 2 + radius;
    nearby.length = posts.length = 0;
    for (const fp of footprints) if (!fp.ground && overlaps(fp, centreE, centreN, reach)) nearby.push(fp);
    for (const p of occluders?.() ?? []) {
      if (Math.abs(p.e - centreE) <= reach + p.r && Math.abs(p.n - centreN) <= reach + p.r) posts.push(p);
    }
    const people = bodies?.(centreE, centreN, reach + 1,
      eye.y + Math.min(dy, 0) - radius, eye.y + Math.max(dy, 0) + radius) ?? [];
    const steps = Math.ceil(length / 0.14);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, e = eye.x + dx * t, n = -eye.z - dz * t, y = eye.y + dy * t;
      const before = length * (i - 1) / steps;
      if (terrain && y < Math.max(0, deckGroundHeight(terrain, decks, e, n)) + radius) return before;
      for (const fp of nearby) if (obstructs(fp, e, n, y, radius)) return before;
      for (const p of posts) if ((p.e - e) ** 2 + (p.n - n) ** 2 < (p.r + radius) ** 2) return before;
      for (const p of people) {
        // A rider or driver can share the original seat. Pulling in to that
        // very seat would place the lens inside the body we are avoiding.
        if (mounted && (p.e - eye.x) ** 2 + (p.n + eye.z) ** 2 <= (p.r + radius) ** 2) continue;
        if ((p.e - e) ** 2 + (p.n - n) ** 2 >= (p.r + radius) ** 2) continue;
        // A high arm can pass over a pedestrian's head.
        const atHeight = bodies(e, n, 1 + radius, y - radius, y + radius);
        if (atHeight?.some(b => b.id === p.id)) return before;
      }
    }
    return length;
  };
}
