// T-4104: alongside a train on the move. The camera starts level with a car, lets the train run on,
// then is drawn along with it (a smooth catch-up, never a jump) and closes in on the coach windows.
// TRIP, CAR and SIDE (+ the train's right, - its left) are replaced by the plan.
const p = api.trains1871.poseOf({ trip: TRIP, car: CAR });
if (!p) return window.__trLast ?? null;
const h = ((180 - p.yaw * 180 / Math.PI) % 360 + 360) % 360;
if (!window.__trP0) window.__trP0 = { e: p.e, n: p.n };
const P0 = window.__trP0;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const s = sm(0.0, 0.55, u);
const at = { e: P0.e + (p.e - P0.e) * s, n: P0.n + (p.n - P0.n) * s, heading: h,
  offset: { back: -6 + 2 * sm(0.3, 1, u), side: SIDE * (7 - 4 * sm(0.45, 1, u)), alt: 2.8 - 0.2 * sm(0.45, 1, u) }, look_h: 2.9 };
window.__trLast = at;
return at;
