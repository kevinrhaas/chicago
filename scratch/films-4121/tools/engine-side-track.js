// T-4121: low at the engine's side as it starts away, so the drivers, side rods, main rod and crosshead
// are seen working and the smoke beats. TRIP and SIDE (+ the engine's right, - its left) are replaced.
const p = api.trains1871.poseOf({ trip: TRIP, car: 0 });
if (!p) return window.__esLast ?? null;
const h = ((180 - p.yaw * 180 / Math.PI) % 360 + 360) % 360;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const at = { e: p.e, n: p.n, heading: h, offset: { back: -2 + 5 * sm(0, 1, u), side: SIDE * (7 - 2 * sm(0, 1, u)), alt: 1.8 }, look_h: 1.6 };
window.__esLast = at; return at;
