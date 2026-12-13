const at = () => Object.fromEntries(api.crowd.sample(400).map(p => [p.key, p]));
const run = async (ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { api.step(); await new Promise(r => setTimeout(r, 0)); } return (performance.now() - t0) / 1000; };
for (let tries = 0; tries < 60; tries++) {
  const a = at(); const d1 = await run(1000); const b = at(); const d2 = await run(1000); const c = at();
  const pick = Object.values(c).filter(p => a[p.key] && b[p.key]).map(p => {
    const v1 = (b[p.key].e - a[p.key].e) / d1, v2 = (p.e - b[p.key].e) / d2, w1 = (b[p.key].n - a[p.key].n) / d1, w2 = (p.n - b[p.key].n) / d2;
    return { key: p.key, e: p.e, n: p.n, ve: v2, vn: w2, ok: Math.abs(v1 - v2) < 0.12 && Math.abs(w1) < 0.08 && Math.abs(w2) < 0.08 };
  }).filter(x => x.ok && x.ve > 0.9 && x.ve < 1.9 && x.n < -537 && x.n > -543 && x.e > 752 && x.e < 768).sort((x, y) => y.e - x.e);
  if (pick.length) { window.__pf = pick[0]; window.__pfT = performance.now(); return [tries, pick[0]]; }
}
return null;
