// T-4087. The fittings of Crosby's upper front rooms, drawn into each room's own batches.
// Coordinates are tools/build_landmark_interiors_1871.mjs's (crosbys()), in plan metres.
//
// Andreas (vol. 2, p. 559) puts Atkins's gallery "for the exhibition and sale of paintings" in the
// Opera House until the fire, and (p. 603) "a large number of paintings and pieces of sculpture" in
// it; pp. 560-561 put J. F. Gookins's and C. Highwood's studios there. What hung where, the frames,
// the laylight, the easels and the model stands are reconstructed in the manner of a picture
// dealer's rooms and a painter's studio of the 1860s. The canvases are tonal landscapes and
// seascapes without figures, and the sculpture is not drawn (L-1871-crosbys-upper-rooms-4087).
import { painter } from './works-decor.mjs';
import { PATTERN } from './crosby-patterns.mjs';

const GILT = [214, 170, 88], GILT_DK = [150, 112, 52], OAK = [132, 96, 62], DEAL = [176, 140, 96];
const LINEN = [214, 200, 172], GLASS = [248, 246, 238], BAR = [120, 104, 84], DRAPE = [118, 34, 38];
const PALETTE = [92, 66, 44];

// Each canvas is sky, a horizon band and ground (top to bottom), in tones a varnished landscape takes.
const SCENES = [
  [[178, 190, 196], [150, 138, 104], [86, 92, 58]],    // a meadow under a pale sky
  [[200, 176, 132], [128, 104, 74], [70, 62, 44]],     // evening over the prairie
  [[156, 172, 186], [96, 112, 120], [62, 82, 96]],     // a lake shore
  [[120, 112, 96], [84, 76, 60], [48, 42, 34]],        // a dark wood interior, varnished
  [[188, 196, 192], [120, 140, 132], [72, 96, 76]],    // a river valley
  [[210, 190, 150], [170, 128, 80], [98, 70, 46]],     // autumn hills
  [[142, 150, 160], [108, 110, 108], [70, 72, 70]],    // a grey sea
  [[96, 84, 70], [140, 108, 66], [60, 46, 34]],        // a still life on a dark ground
];
// a small deterministic sequence, so the hang is the same on every build
function seq(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// T-4895. Carry the paint ground through the whole picture. Let the
// foreground recede into the horizon and the sky pale towards it, using
// the colours of the original sketch on its existing three strips.
function canvas(P, at, n, scene, u0, u1, y0, hz, hb, y1) {
  const [sky, band, ground] = scene;
  const blend = (a, b, f) => a.map((v, i) => Math.round(v + f * (b[i] - v)));
  const stroke = (a, b, low, high) => {
    const uv = [[u0, a], [u1, a], [u1, b], [u0, b]];
    P.face('lime_plaster', [low, low, high, high], uv.map(([u, h]) => at(u, h)), n, null, uv);
  };
  const haze = blend(band, sky, 0.54);
  stroke(y0, hz, blend(ground, [0, 0, 0], 0.36), blend(ground, band, 0.74));
  stroke(hz, hb, band, haze);
  stroke(hb, y1, blend(sky, [255, 244, 214], 0.5), blend(sky, band, 0.21));
}

/** A framed canvas on a wall. `w` runs along the wall (axis 'x' or 'z'), out is the unit
 * direction into the room, c the wall's coordinate, a the centre along it. */
function picture(P, axis, c, out, a, y0, w, h, scene) {
  const fw = Math.min(0.12, 0.12 * Math.min(w, h)), d = 0.06;
  const at = (u, y, o) => axis === 'x' ? [a + u, y, c + out * o] : [c + out * o, y, a + u];
  const n = axis === 'x' ? [0, 0, out] : [out, 0, 0];
  const gilt = (u0, u1, ya, yb) => {
    const uv = [[u0, ya], [u1, ya], [u1, yb], [u0, yb]];
    P.face('lime_plaster', GILT, uv.map(([u, h]) => at(u, h, d)), n, null, uv, PATTERN.gilding);
  };
  const hw = w / 2, y1 = y0 + h;
  // the frame: front, a darker sight edge, and its returns to the wall
  gilt(-hw, hw, y1 - fw, y1);
  gilt(-hw, hw, y0, y0 + fw);
  gilt(-hw, -hw + fw, y0 + fw, y1 - fw);
  gilt(hw - fw, hw, y0 + fw, y1 - fw);
  const side = (u, nn) => P.face('lime_plaster', GILT_DK, [at(u, y0, 0.005), at(u, y0, d), at(u, y1, d), at(u, y1, 0.005)], nn);
  side(-hw, axis === 'x' ? [-1, 0, 0] : [0, 0, -1]);
  side(hw, axis === 'x' ? [1, 0, 0] : [0, 0, 1]);
  P.face('lime_plaster', GILT_DK, [at(-hw, y1, 0.005), at(hw, y1, 0.005), at(hw, y1, d), at(-hw, y1, d)], [0, 1, 0]);
  P.face('lime_plaster', GILT_DK, [at(-hw, y0, d), at(hw, y0, d), at(hw, y0, 0.005), at(-hw, y0, 0.005)], [0, -1, 0]);
  // the canvas, set back in the frame
  const u0 = -hw + fw, u1 = hw - fw, b0 = y0 + fw, b1 = y1 - fw, H = b1 - b0;
  const hz = b0 + H * 0.42, hb = b0 + H * 0.52;
  canvas(P, (u, h) => at(u, h, d - 0.02), n, scene, u0, u1, b0, hz, hb, b1);
  // a dark mass of trees, rock or shore across one side of the view, in front of the sky
  if (scene !== SCENES[3] && scene !== SCENES[7]) {
    const W = u1 - u0, left = (Math.round(a * 7) & 1) === 1;
    const m0 = left ? u0 : u0 + W * 0.5, m1 = left ? u0 + W * 0.5 : u1;
    const mass = scene[2].map((t) => Math.round(t * 0.55)), o = d - 0.018;
    // a ragged crest of tree tops, as a fan of strips from the horizon
    const K = 9, rr = seq(Math.round(Math.abs(a) * 1000) + 7);
    const ridge = Array.from({ length: K + 1 }, (_, k) => {
      const t = k / K, swell = Math.sin((left ? 1 - t : t) * Math.PI * 0.5 + 0.3);
      return [m0 + (m1 - m0) * t, hz + H * (0.08 + 0.34 * swell * (0.7 + 0.3 * rr()))];
    });
    for (let k = 0; k < K; k++) {
      const [ua, ya] = ridge[k], [ub, yb] = ridge[k + 1];
      const uv = [[ua, hz], [ub, hz], [ub, yb], [ua, ya]];
      P.face('lime_plaster', mass, uv.map(([u, h]) => at(u, h, o)), n, null, uv);
    }
  }
}

/** A wall hung close, in two tiers, from a0 to a1. */
function hang(P, axis, c, out, a0, a1, y, seed) {
  const r = seq(seed);
  for (const [lo, hi] of [[1.05, 2.2], [2.3, 3.06]]) {
    let a = a0 + 0.15;
    while (a < a1 - 0.6) {
      const w = Math.min(0.8 + r() * 1.3, a1 - 0.15 - a), h = Math.min(hi - lo, 0.6 + r() * 0.8);
      if (w < 0.45) break;
      const yb = lo + (hi - lo - h) * (lo < 2 ? 1 : 0);
      picture(P, axis, c, out, a + w / 2, y + yb, w, h, SCENES[Math.floor(r() * SCENES.length)]);
      a += w + 0.08 + r() * 0.1;
    }
  }
}

/** An A-frame easel at (x, z), its canvas facing the unit direction (fx, fz). */
function easel(P, x, z, fx, fz, y, cw, ch, scene) {
  const sx = -fz, sz = fx;                // across the easel
  const at = (s, h, b) => [x + sx * s - fx * b, y + h, z + sz * s - fz * b];
  for (const s of [-1, 1]) P.bar('grained_wood', OAK, at(0.32 * s, 0, 0), at(0.07 * s, 1.95, 0.08), 0.04);
  P.bar('grained_wood', OAK, at(0, 0, 0.62), at(0, 1.8, 0.12), 0.04);
  P.bar('grained_wood', OAK, at(-0.3, 0.72, 0.02), at(0.3, 0.72, 0.02), 0.05);
  // the canvas stands on the ledge, leaning back against the uprights
  const lean = 0.09, b0 = 0.76, b1 = b0 + ch;
  const C = (s, h) => at(s, h, -0.04 + lean * (h - b0) / ch);
  const n = [fx, 0.1, fz];
  canvas(P, C, n, scene, -cw / 2, cw / 2, b0, b0 + ch * 0.4, b0 + ch * 0.5, b1);
  // its stretcher and back, seen from behind
  const back = (s, h) => at(s, h, 0.0 + lean * (h - b0) / ch);
  P.face('lime_plaster', LINEN, [back(cw / 2, b0), back(-cw / 2, b0), back(-cw / 2, b1), back(cw / 2, b1)], [-fx, -0.1, -fz]);
}

/** A canvas leaning against a wall, face to the wall or out. */
function leaning(P, axis, c, out, a, y, w, h, tint) {
  const at = (u, yy, o) => axis === 'x' ? [a + u, y + yy, c + out * o] : [c + out * o, y + yy, a + u];
  const n = axis === 'x' ? [0, 0.25, out] : [out, 0.25, 0];
  const foot = 0.06 + h * 0.18;
  P.face('lime_plaster', tint, [at(-w / 2, 0, foot), at(w / 2, 0, foot), at(w / 2, h, 0.03), at(-w / 2, h, 0.03)], n);
  P.face('grained_wood', DEAL, [at(-w / 2, h - 0.02, 0.03), at(w / 2, h - 0.02, 0.03), at(w / 2, h, 0.0), at(-w / 2, h, 0.0)], [0, 1, 0]);
}

/** A gallery wall from a0 to a1: a deep red cloth between a walnut dado and a gilt picture
 * rail, hung close. The wall stands at c on the other axis; out points into the room. */
function dressWall(P, y, axis, c, out, a0, a1, seed) {
  const RED = [112, 26, 30], DADO = [86, 56, 38];
  const at = (a, h, o) => axis === 'x' ? [a, y + h, c + out * o] : [c + out * o, y + h, a];
  const n = axis === 'x' ? [0, 0, out] : [out, 0, 0];
  const q = (cls, tint, h0, h1, o, pattern) => P.face(cls, tint, [at(a0, h0, o), at(a1, h0, o), at(a1, h1, o), at(a0, h1, o)], n, null, null, pattern);
  q('grained_wood', DADO, 0, 0.95, 0.003);
  q('textile', RED, 0.95, 3.12, 0.003, PATTERN.rep);
  const strip = (cls, tint, h0, h1, d) => {
    const lo = Math.min(c, c + out * d), hi = Math.max(c, c + out * d);
    if (axis === 'x') P.box(cls, tint, a0 + 0.02, y + h0, lo, a1 - 0.02, y + h1, hi);
    else P.box(cls, tint, lo, y + h0, a0 + 0.02, hi, y + h1, a1 - 0.02);
  };
  strip('grained_wood', DADO, 0.9, 0.97, 0.06);
  strip('lime_plaster', GILT, 3.12, 3.17, 0.07);
  hang(P, axis, c + out * 0.005, out, a0 + 0.1, a1 - 0.1, y, Math.round(seed * 13));
}

export function drawCrosbyRoomsDecor(B, plan, room, tags) {
  if (plan.building !== 'crosbys_opera_house_1871') return;
  const y = plan.levels[room.level].floor_m, top = y + room.ceiling.height_m;
  // Sheahan's 30 by 60 foot gallery, 60 feet along the front (crosbys() GX, GZ)
  const GX = 9.144, GZ = -18.036;
  if (room.id === 'art_gallery' || room.id === 'gallery_hall') {
    const P = painter(B, room, tags, { timber: true });
    if (room.id === 'art_gallery') {
      for (const s of [1, -1]) dressWall(P, y, 'z', s * GX, -s, -27.18, GZ, 11 + s);
      for (const [a0, a1] of [[-GX, -1.2], [1.2, GX]]) dressWall(P, y, 'x', GZ, -1, a0, a1, 37 + a0);
      // a laylight down the middle of the ceiling, glazed in panes between iron bars
      const lx = 6.3, z0 = -25.9, z1 = -19.3, ly = top - 0.012;
      P.face('lime_plaster', GLASS, [[-lx, ly, z0], [lx, ly, z0], [lx, ly, z1], [-lx, ly, z1]], [0, -1, 0]);
      for (let k = 0; k <= 6; k++) { const x = -lx + k * lx / 3; P.box('cast_iron', BAR, x - 0.025, ly - 0.05, z0, x + 0.025, ly - 0.002, z1, true); }
      for (let k = 0; k <= 3; k++) { const z = z0 + k * (z1 - z0) / 3; P.box('cast_iron', BAR, -lx, ly - 0.05, z - 0.025, lx, ly - 0.002, z + 0.025, true); }
      // two pictures on easels in the back corners, turned to the room
      easel(P, 7.4, -19.6, -0.6, -0.8, y, 1.1, 0.85, SCENES[4]);
      easel(P, -7.4, -19.6, 0.6, -0.8, y, 0.9, 1.1, SCENES[1]);
    } else {
      dressWall(P, y, 'x', -8, -1, -14, 14, 53);
      for (const [a0, a1] of [[-9.9, -1.6], [1.6, 9.9]]) dressWall(P, y, 'x', GZ, 1, a0, a1, 61 + a0);
    }
    return;
  }
  if (room.kind === 'studio') {
    const P = painter(B, room, tags, { timber: true }), s = room.id.endsWith('w3') ? 1 : -1, sx = (x) => s * x;
    const seed = s > 0 ? 51 : 67;
    // the big canvas on its easel, lit from the front windows; a smaller one by the party wall
    if (s > 0) {
      easel(P, sx(18.0), -22.6, 0, 1, y, 1.5, 1.15, SCENES[0]);
      easel(P, sx(14.0), -18.4, s, 0, y, 0.8, 0.65, SCENES[5]);
    } else {
      easel(P, sx(16.4), -21.0, 0.6, 0.8, y, 1.2, 1.4, SCENES[6]);
      easel(P, sx(19.6), -17.2, -0.6, 0.8, y, 0.9, 0.7, SCENES[2]);
      // a length of cloth thrown over the screen for the model's ground
      P.face('textile', [96, 74, 48], [[sx(22.12), y + 0.4, -18.5], [sx(22.12), y + 0.4, -16.8], [sx(22.12), y + 1.8, -16.8], [sx(22.12), y + 1.8, -18.5]], [-s, 0, 0]);
    }
    // the model stand in the corner, a drape thrown over a box on it
    P.box('grained_wood', DEAL, sx(s > 0 ? 20.6 : 22.5), y, -26.6, sx(s > 0 ? 22.5 : 20.6), y + 0.42, -24.8);
    P.box('textile', DRAPE, sx(s > 0 ? 21.2 : 22.0), y + 0.42, -26.2, sx(s > 0 ? 22.0 : 21.2), y + 0.9, -25.4);
    // canvases stacked against the outer wall, and a palette on the paint table
    for (const [k, a, w, h] of [[0, -21.0, 1.2, 0.95], [1, -20.6, 0.9, 0.7], [2, -19.2, 1.4, 1.1], [3, -18.8, 0.7, 0.55]]) {
      leaning(P, 'z', sx(22.73), -s, a, y, w, h, k % 2 ? LINEN : SCENES[(k + seed) % SCENES.length][1]);
    }
    P.cyl('grained_wood', PALETTE, 'y', [sx(15.3), -25.6], 0.2, y + 0.8, y + 0.815, 12);
    for (const [dx, tint] of [[0.35, [60, 70, 110]], [0.5, [150, 60, 40]], [0.62, [200, 170, 80]]]) {
      P.cyl('glass', tint, 'y', [sx(15.3 + dx), -25.45], 0.04, y + 0.8, y + 0.92, 8);
    }
    // finished pictures on the gallery's walls, and a folding screen by the couch
    hang(P, 'z', sx(9.144 + 0.005), s, -26.9, -18.3, y, seed);
    hang(P, 'z', sx(12.41 + 0.005), s, -17.8, -12.3, y, seed + 5);
    for (const [i, a] of [[0, -18.2], [1, -17.65], [2, -17.1]]) {
      const x = sx(22.35 - (i % 2) * 0.12);
      P.box('textile', [150, 130, 96], Math.min(x, x + 0.03 * s), y + 0.05, a - 0.27, Math.max(x, x + 0.03 * s), y + 1.75, a + 0.27);
    }
  }
}
