// T-4104: an Illinois Central train on the lake-front trestle, seen from the water. The camera paces the
// engine from ahead and to the lake side and slowly closes in, so the train grows toward it with the
// park and Michigan Avenue behind. TRIP is replaced by the plan.
const p = api.trains1871.poseOf({ trip: TRIP, car: 0 });
if (!p) return window.__lfLast ?? null;
const h = ((180 - p.yaw * 180 / Math.PI) % 360 + 360) % 360;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const s = sm(0, 1, u);
const at = { e: p.e, n: p.n, heading: h, offset: { back: -(30 - 16 * s), side: 42 - 20 * s, alt: 6.5 - 3 * s }, look_h: 3.6 };
window.__lfLast = at;
return at;
