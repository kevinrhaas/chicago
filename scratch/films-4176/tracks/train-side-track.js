// T-4104: an Illinois Central train on the lake-front trestle, seen from the water. The camera paces the
// engine from ahead and to the lake side and slowly closes in, so the train grows toward it with the
// park and Michigan Avenue behind. TRIP is replaced by the plan.
const p = api.trains1871.poseOf({ trip: TRIP, car: 0 });
if (!p) return window.__tsLast ?? null;
const h = ((180 - p.yaw * 180 / Math.PI) % 360 + 360) % 360;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const s = sm(0, 1, u);
const at = { e: p.e, n: p.n, heading: h, offset: { back: -5 + 15 * s, side: 14 + 8 * s, alt: 4 + 26 * s }, look_h: 2.6 + 13 * s };
window.__tsLast = at;
return at;
