// T-4104: the engineer's side of a running engine's cab (train-ride-1871.js SEATS.loco: 1.38 m right of
// the centre line, 3.75 m back, 3.3 m over the rail head), looking up the line. TRIP is replaced by the plan.
const p = api.trains1871.poseOf({ trip: TRIP, car: 0 });
if (!p) return window.__cabLast ?? null;
const h = ((180 - p.yaw * 180 / Math.PI) % 360 + 360) % 360;
const r = h * Math.PI / 180, fe = Math.sin(r), fn = Math.cos(r);
// the cab point: back 3.75 along the heading, 1.38 to the right (the car frame's x is to its left, the
// seat's x is -1.38), leaning out a little past the cab's side (1.6); the right is (fn, -fe)
const ce = p.e - fe * 3.75 + fn * 1.6, cn = p.n - fn * 3.75 - fe * 1.6;
const g = api.walker.surfaceAt(ce, cn);
const alt = p.y + CABH - g;
// a slow look out over the boiler and a turn of the head toward the town (`TURN` degrees at the end)
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const at = { e: ce, n: cn, heading: h + TURN * sm(0.35, 1, u), offset: { back: 0, side: 0, alt }, look_h: alt - 1.2 };
window.__cabLast = at;
return at;
