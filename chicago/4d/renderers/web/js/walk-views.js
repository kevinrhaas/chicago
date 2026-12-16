// SPDX-License-Identifier: GPL-3.0-or-later
// T-4352. Things a resident can actually see during an ordinary walk.
// The targets are directions to look in, never destinations for the router.
const DEG = Math.PI / 180;
export function createWalkViews({ scene, signs = [], plants = [], isWater, clear, engaged }) {
  if (!['1812', '1835', '1904'].includes(scene)) return null;
  const places = [];
  if (scene === '1835') for (const sign of signs) {
    const [e, n] = sign.anchor_local_enu_m;
    const angle = sign.facade_bearing_deg * DEG;
    places.push({ e, n, height: sign.arm_height_m, kind: 'sign', oe: Math.sin(angle), on: Math.cos(angle) });
  }
  if (scene === '1904') for (const [e, n] of plants) places.push({ e, n, height: 1, kind: 'garden' });

  function nearby(a) {
    let best = null, reach = scene === '1835' ? 12 : 8;
    for (const q of places) {
      const de = a.e - q.e, dn = a.n - q.n;
      if (Math.abs(de) >= reach || Math.abs(dn) >= reach) continue;
      const d = Math.hypot(de, dn);
      if (d < 1 || d >= reach) continue;
      // Read a board only from its front. Stop the sight line just short
      // of its own wall, outside the walking margin around buildings.
      if (q.kind === 'sign' && de * q.oe + dn * q.on < d * 0.4) continue;
      const end = q.kind === 'sign' ? { e: q.e + q.oe * 0.8, n: q.n + q.on * 0.8 } : q;
      if (!clear(a, end)) continue;
      best = q;
      reach = d;
    }
    if (best || scene === '1904') return best;
    // On the banks look across the water. Start near shore so buildings
    // and intervening streets cannot draw attention to a distant river.
    for (const radius of [6, 12, 20, 30]) for (let i = 0; i < 12; i++) {
      const angle = i * 30 * DEG;
      const e = a.e + radius * Math.sin(angle), n = a.n + radius * Math.cos(angle);
      if (isWater(e, n) && clear(a, { e, n })) return { e, n, height: 0, kind: 'water' };
    }
    return null;
  }
  return { nearby, engaged };
}
