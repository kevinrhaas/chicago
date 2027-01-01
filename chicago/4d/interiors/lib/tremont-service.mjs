// T-4844. The Tremont's oyster saloon is reconstructed. A single layer of its
// existing repeat array carries the shell, its interior and the cut lemon.
// Give the prints a gutter so filtered edges never borrow the next colour.
const open = [0.25, 0.5, 0.225, 0.425], closed = [0.75, 0.25, 0.22, 0.22];
const lemon = [0.75, 0.75, 0.22, 0.22];
const band = (d, w) => Math.max(0, 1 - Math.abs(d) / w);
const clamp = x => Math.max(0, Math.min(1, x));

export function servicePrint(u, v, fleck, put) {
  const tile = u < 0.5 ? open : v < 0.5 ? closed : lemon;
  const x = (u - tile[0]) / tile[2], y = (v - tile[1]) / tile[3];
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  if (tile === lemon) {
    // Thin pale membranes between the wedges and a ring of pith.
    const pulp = [224, 163, 24], pith = [255, 246, 157];
    const segment = band(Math.sin(5 * a + 0.17 * Math.sin(4 * a)) * r, 0.083);
    const rind = band(r - 0.863, 0.095);
    put(pulp, pith, Math.max(segment, rind, band(r, 0.18)), 1 + 0.23 * fleck);
    return;
  }
  // Ridges fan out from the hinge. Dark grooves separate chalky growth rings.
  const fan = Math.atan2(x, y + 1.14);
  const ripple = 0.04 * Math.sin(22 * fan) + 0.021 * Math.cos(41 * fan);
  const grain = 0.18 * Math.sin(85 * (r + ripple)) + 0.34 * fleck;
  if (tile === closed || r > 0.91 + ripple) {
    put([41, 34, 26], [164, 151, 129], clamp(0.44 + 4 * ripple + grain), 1 - 0.44 * band(r - 1, 0.06));
    return;
  }
  // The lip catches light above the grey mantle. A plump, irregular centre
  // leaves mother-of-pearl showing around it, widest at the hinge.
  const flesh = Math.hypot(x + 0.08 * Math.sin(y * 6), (y - 0.1) * 1.15) + 0.65 * ripple;
  if (flesh > 0.69) {
    put([244, 235, 217], [88, 91, 99], 0.65 * band(flesh - 0.69, 0.12), 1 + 0.22 * grain);
    return;
  }
  const edge = 0.86 * band(flesh - 0.6, 0.13);
  const glint = band(Math.hypot(x + 0.19, y - 0.16), 0.2);
  put([190, 165, 122], [26, 23, 17], edge, 0.92 + 0.24 * grain + 0.85 * glint - 0.12 * y);
}

// The hinge points inward on a plate. Each shell has a slightly different
// taper and outline. The thin sides meet the china, the opener's board or ice.
export function shell(draw, u, n, h, turn, seed, shut = false) {
  const tile = shut ? closed : open, cos = Math.cos(turn), sin = Math.sin(turn);
  const rim = [], uv = [], scale = 0.95 + 0.05 * Math.sin(seed * 13);
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * i / 6, x = Math.cos(a), y = Math.sin(a);
    const flute = scale * (1 + 0.034 * Math.sin(5 * a + seed));
    const along = y * 0.047 * flute, across = x * 0.033 * (1 + 0.23 * y) * flute;
    rim.push([u + cos * along - sin * across, h + (shut ? 0.019 : 0.008) + 0.003 * y, n + sin * along + cos * across]);
    uv.push([tile[0] + x * tile[2], tile[1] + y * tile[3]]);
  }
  draw(rim, uv, h, shut ? 0.82 : 0.93, [111, 102, 86]);
}

export function cutLemon(draw, u, n, h) {
  const rim = [], uv = [];
  for (let i = 0; i < 12; ++i) {
    const a = Math.PI * i / 6, x = Math.cos(a), y = Math.sin(a);
    rim.push([u + 0.028 * x, h + 0.024, n + 0.028 * y]);
    uv.push([lemon[0] + x * lemon[2], lemon[1] + y * lemon[3]]);
  }
  draw(rim, uv, h, 0.62, [240, 178, 32]);
}
