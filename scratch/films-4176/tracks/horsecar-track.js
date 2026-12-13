// T-4176 t29: a drone beside a horse car (horseRailway car ID), swinging out over the river to look back at it on the bridge.
const c = api.horseRailway.places().find(x => x.id === 'ID');
if (!c) return window.__hcLast ?? null;
const sm = t => t * t * (3 - 2 * t), w = sm(u);
const at = { e: c.e, n: c.n, heading: H0 + SW * w, offset: { back: R0 + (R1 - R0) * w, side: 0, alt: A0 + (A1 - A0) * w }, look_h: LH };
window.__hcLast = at; return at;
