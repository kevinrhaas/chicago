// T-4176 t28: at the helm of a tug under way (the film moves her: the pilot lets go of a flying eye),
// then a drone pull-back up and over her stern.
const c = api.vessels.craftOf(ID);
if (!c) return window.__hmLast ?? null;
if (!window.__hmS) { try { c.begin(); } catch {} window.__hmS = { e: E0, n: N0, b: B0 }; }
const S = window.__hmS, b = S.b * Math.PI / 180, fe = Math.sin(b), fn = Math.cos(b);
const d = V * SECS * u, pe = S.e + fe * d, pn = S.n + fn * d;
c.move({ e: pe, n: pn, bearing: S.b }, { speed: V, rudder: 0 });
const he = pe + fe * HF + fn * HR, hn = pn + fn * HF - fe * HR;
const sm = t => t * t * (3 - 2 * t), w = sm(Math.max(0, (u - CUT) / (1 - CUT)));
const at = { e: he, n: hn, heading: S.b, offset: { back: BK * w * w, side: SD * sm(Math.min(1, 2 * w)), alt: EYE + UP * sm(Math.min(1, 1.6 * w)) }, look_h: LH0 + (LH1 - LH0) * w };
window.__hmLast = at; return at;
