// T-4121: the engine starting away from the Great Central depot, filmed from its right (sunny) side.
// The brief's engine-side-track.js (7 m out, closing in, camera drifting back) sat inside the yellow coach
// on the next track on the right and behind the platform and shed beams on the left, and drifted onto the
// tender, so this one stands 4.6 m out on the right, low (1.5 m), and walks forward from beside the
// tender (7 m behind the engine's centre) to the drivers (3 m behind) as the engine gets going.
// TRIP is replaced by the job.
const p = api.trains1871.poseOf({ trip: TRIP, car: 0 });
if (!p) return window.__esLast ?? null;
const h = ((180 - p.yaw * 180 / Math.PI) % 360 + 360) % 360;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const at = { e: p.e, n: p.n, heading: h, offset: { back: 7 - 4 * sm(0, 1, u), side: 4.6, alt: 1.5 }, look_h: 1.8 };
window.__esLast = at; return at;
