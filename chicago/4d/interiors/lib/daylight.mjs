// T-4071: the sun through a window. The patches of sunlight a room's windows let fall on its
// floor and walls at the scene's hour: each pane of glass (window.mjs, between the bars, under
// the blind) is carried along the sun's direction onto every floor piece and wall strip of its
// room (assemble.mjs `daylight`) and clipped to it, so the sunlight in a room comes in by its
// windows and nowhere else. The page does not draw the patches yet: that needs the rooms kept
// from the sun's light but through them, a change to the renderer's lighting of its own.
//
// What it does not do: the shadow of anything in the room (furniture, a stair, a partition in an
// L-shaped room), of the window's own lining, or of the buildings across the street; the sky's
// light through a window is the environment's fill, as before.
//
// Plan frame (x across, y up, z from front to back). `dir` is the way the sunlight travels.
// Pure: no three.js, no file access, no bare imports.

export const WAINSCOT_M = 0.9;   // assemble.mjs WAINSCOT_M: grained wood below, plaster above
const EPS = 1e-9;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const area2 = (poly) => { let s = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };

/** Keep the part of a convex 2D polygon where a*x + b*y + c >= 0. */
function clipHalf(poly, a, b, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const fp = a * p[0] + b * p[1] + c, fq = a * q[0] + b * q[1] + c;
    if (fp >= -EPS) out.push(p);
    if ((fp >= -EPS) !== (fq >= -EPS)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out.length >= 3 ? out : [];
}

/** The part of convex polygon `a` inside convex polygon `b` (either winding). */
export function clipConvex(a, b) {
  const s = Math.sign(area2(b)) || 1;
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const p = b[i], q = b[(i + 1) % b.length];
    // inside is to the left of p->q for a counter-clockwise b
    const nx = -(q[1] - p[1]) * s, ny = (q[0] - p[0]) * s;
    out = clipHalf(out, nx, ny, -(nx * p[0] + ny * p[1]));
  }
  return out.length >= 3 && Math.abs(area2(out)) > 1e-6 ? out : [];
}

/**
 * The sunlit patches of every room a window lights, for the sun travelling along `dir`
 * ([x, y, z], any length). Answers [{ cls, level, room, pts: [[x, y, z]...], uv: [[s, t]...],
 * normal }] with the uv the surface under it has (assemble.mjs: a floor's (x, z), a wall's
 * (u, v)), so a textured patch lines up with the room's own surface.
 */
export function sunPatches(daylight, dir) {
  const out = [];
  if (!daylight?.panes?.length) return out;
  const L = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(L > 0)) return out;
  const s = [dir[0] / L, dir[1] / L, dir[2] / L];
  if (s[1] >= -1e-4) return out;                         // the sun at or under the horizon
  const byRoom = new Map();
  for (const r of daylight.receivers) {
    if (!byRoom.has(r.room)) byRoom.set(r.room, []);
    byRoom.get(r.room).push(r);
  }
  for (const pane of daylight.panes) {
    const nw = [pane.n[0], 0, pane.n[1]];
    if (dot(s, nw) <= 1e-4) continue;                    // the sun is on the other side of the wall
    for (const r of byRoom.get(pane.room) ?? []) {
      if (r.floor) {
        const pts = [];
        for (const P of pane.pts) {
          const t = (r.y0 - P[1]) / s[1];
          if (!(t > 0)) { pts.length = 0; break; }
          pts.push([P[0] + s[0] * t, P[2] + s[2] * t]);
        }
        if (pts.length < 3) continue;
        const q = clipConvex(pts, r.poly);
        if (q.length) out.push({ cls: r.cls, level: r.level, room: r.room, pts: q.map(([x, z]) => [x, r.y0, z]), uv: q, normal: [0, 1, 0] });
      } else {
        const n3 = [r.n[0], 0, r.n[1]], den = dot(s, n3);
        if (den >= -1e-4) continue;                       // the light does not fall on its face
        const o = [r.p[0], r.y0, r.p[1]], d3 = [r.d[0], 0, r.d[1]];
        const pts = [];
        for (const P of pane.pts) {
          const t = dot(sub(o, P), n3) / den;
          if (!(t > 1e-6)) { pts.length = 0; break; }
          const Q = [P[0] + s[0] * t, P[1] + s[1] * t, P[2] + s[2] * t];
          pts.push([dot(sub(Q, o), d3), Q[1] - r.y0]);
        }
        if (pts.length < 3) continue;
        const q = clipConvex(pts, r.poly);
        if (!q.length) continue;
        const parts = r.cls === 'wainscot'
          ? [['grained_wood', clipHalf(q, 0, -1, WAINSCOT_M)], ['lime_plaster', clipHalf(q, 0, 1, -WAINSCOT_M)]]
          : [[r.cls, q]];
        for (const [cls, poly] of parts) {
          if (poly.length < 3 || Math.abs(area2(poly)) < 1e-6) continue;
          out.push({ cls, level: r.level, room: r.room, uv: poly, normal: n3,
            pts: poly.map(([u, v]) => [r.p[0] + r.d[0] * u, r.y0 + v, r.p[1] + r.d[1] * u]) });
        }
      }
    }
  }
  return out;
}

/** Sunlit area (m²) of a list of patches, by class: what the tests read. */
export function litArea(patches) {
  const out = {};
  for (const p of patches) out[p.cls] = (out[p.cls] ?? 0) + Math.abs(area2(p.uv));
  return out;
}

/**
 * The patches as buffers, one per (class, level): { cls, level, position, normal, uv, index }
 * (Float32Array, Uint32Array), each polygon a fan wound to face its normal.
 */
export function patchBuffers(patches) {
  const groups = new Map();
  for (const p of patches) {
    const key = `${p.cls}|${p.level}`;
    if (!groups.has(key)) groups.set(key, { cls: p.cls, level: p.level, pos: [], nor: [], uv: [], idx: [] });
    const g = groups.get(key), base = g.pos.length / 3;
    let pts = p.pts, uvs = p.uv;
    // Newell's normal against the patch's: reverse a polygon wound the other way
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    if (nx * p.normal[0] + ny * p.normal[1] + nz * p.normal[2] < 0) { pts = pts.slice().reverse(); uvs = uvs.slice().reverse(); }
    for (let i = 0; i < pts.length; i++) { g.pos.push(...pts[i]); g.nor.push(...p.normal); g.uv.push(...uvs[i]); }
    for (let i = 1; i + 1 < pts.length; i++) g.idx.push(base, base + i, base + i + 1);
  }
  return [...groups.values()].map((g) => ({ cls: g.cls, level: g.level, position: new Float32Array(g.pos), normal: new Float32Array(g.nor), uv: new Float32Array(g.uv), index: new Uint32Array(g.idx) }));
}
