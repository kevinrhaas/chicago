// T-4176 t10: walk backwards in front of a passer-by (window.__pf = { e, n, ve, vn }, their place and
// pace per second read just before the film), closing from R0 to R1 metres at eye height and looking
// at their face. They are carried on at that pace, so the camera never jumps when the town hands
// them from one drawing to another.
const P = window.__pf;
if (!P) return null;
const t = u * SECS + T0, e = P.e + P.ve * t, n = P.n + P.vn * t;
const h = Math.atan2(P.ve, P.vn) * 180 / Math.PI;
const sm = x => x * x * (3 - 2 * x), w = sm(u);
return { e, n, heading: h, offset: { back: -(R0 + (R1 - R0) * w), side: SD, alt: EYE }, look_h: LH };
