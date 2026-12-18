// T-4086. A platform in a rectangular stage room. Two flights climb from
// the wings to the boards. The same profile drives the mesh and the walk.
export function stageHeight(platform, x) {
  const { half_width_m: w, height_m: h, tread_m: t, risers: n } = platform;
  const step = Math.max(0, Math.floor((Math.abs(x) - w) / t) + 1);
  return h * Math.max(0, n - step) / n;
}

export function drawStage(B, r, y, tag) {
  const { half_width_m: w, height_m: h, tread_m: t, risers: n } = r.platform;
  const zs = r.polygon.map(p => p[1]);
  const front = Math.min(...zs), back = Math.max(...zs);
  function strip(left, right, height) {
    const top = y + height;
    const board = [[left, front], [right, front], [right, back], [left, back]];
    B.poly('pine_boards', r.level, board.map(([x,z]) => [x, top, z]), board, [0,1,0], tag.floor);
    const face = [[left, y], [right, y], [right, top], [left, top]];
    B.poly('grained_wood', r.level, face.map(([x,v]) => [x,v,front]), face, [0,0,-1], tag.trim);
  }
  strip(-w, w, h);
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; ++i) {
      const x = side * (w + i * t);
      const lo = y + h * (n - i - 1) / n;
      const hi = y + h * (n - i) / n;
      const face = [[front, lo], [back, lo], [back, hi], [front, hi]];
      B.poly('grained_wood', r.level, face.map(([z,v]) => [x,v,z]), face, [side,0,0], tag.stair);
      if (i + 1 < n) strip(x, x + side * t, lo - y);
    }
  }
}
