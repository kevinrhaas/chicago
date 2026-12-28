// SPDX-License-Identifier: GPL-3.0-or-later
// T-4721. Display sampling only. Attendance, shift, queue and ground surveys
// keep their own counts. Stable by outing, independent of eye, hour and tier.
export const VISITOR_SHARE = .5;

export function chance(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ h >>> 16, 0x7feb352d);
  h = Math.imul(h ^ h >>> 15, 0x846ca68b);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

// An irregular, gentle bow between fixed ends. The two harmonics keep
// changes of direction small. Companion paths share a bend but may take
// different lateral positions. Only called when building a route.
export function bow(a, b, turn, sway, inset = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  const count = Math.max(4, Math.ceil(length / 3.5));
  const out = [a];
  for (let j = 1; j < count; j++) {
    const t = j / count;
    const ease = Math.min(1, Math.min(t,1-t)*length/4);
    const d = inset*ease*ease*(3-2*ease) + Math.sin(Math.PI*t)**2 * (turn + sway*Math.cos(t*Math.PI*3));
    out.push([a[0] + dx*t - dy*d/length, a[1] + dy*t + dx*d/length]);
  }
  out.push(b);
  return out;
}
