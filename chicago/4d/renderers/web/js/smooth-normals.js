// T-4447. Round things drawn from flat triangles.
//
// The fair's builders write unindexed triangles, so computeVertexNormals gives
// every facet its own flat normal: a sixteen- or thirty-six-sided drum reads as
// sixteen or thirty-six bands of light and shade, however many sides it has.
// This pass shades a run of triangles as curved surfaces instead. At each
// corner it averages the normals of the triangles that meet there, but only
// those that turn less than `crease` degrees from the corner's own triangle AND
// whose facing (seen from above) swings less than `swing` degrees from it. So a
// drum's wall stays sharp against its roof, a fin stays sharp against the wall
// it stands on, and a pitched roof keeps its ridge: the two slopes face
// opposite ways, however shallow they are. It moves no vertex and adds no
// triangle.
//
// runs: [[firstVertex, endVertex, crease = 40, swing = crease], ...]

const Q = 512; // vertices closer than ~2 mm are the same corner

export function smoothRuns(geometry, runs) {
  if (!runs?.length) return;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  if (!position || !normal) return;
  const p = position.array, out = normal.array;
  for (const run of runs) {
    const start = run[0] - run[0] % 3, end = Math.min(run[1], position.count);
    const faces = (end - start) / 3 | 0;
    if (faces < 2) continue;
    const crease = run[2] ?? 40, limit = Math.cos(crease * Math.PI / 180);
    const turn = Math.cos((run[3] ?? crease) * Math.PI / 180);
    // Unit face normals, unit facings, and each corner's angle: the normal at
    // a corner is the angle-weighted mean, so a facet cut into two triangles
    // counts no more than its neighbour drawn as one.
    const unit = new Float32Array(faces * 3), corner = new Float32Array(faces * 3).fill(-1);
    // Corner angles are only needed where a corner actually smooths.
    const angleAt = k => {
      if (corner[k] >= 0) return corner[k];
      const i = (start + k - k % 3) * 3, c = k % 3;
      const o = i + c * 3, a = i + ((c + 1) % 3) * 3, b = i + ((c + 2) % 3) * 3;
      const ux = p[a] - p[o], uy = p[a + 1] - p[o + 1], uz = p[a + 2] - p[o + 2];
      const vx = p[b] - p[o], vy = p[b + 1] - p[o + 1], vz = p[b + 2] - p[o + 2];
      const l = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz);
      return corner[k] = l > 0 ? Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / l))) : 0;
    };
    const face = new Float32Array(faces * 2), level = new Uint8Array(faces);
    for (let f = 0; f < faces; f++) {
      const i = (start + f * 3) * 3;
      const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2];
      const bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
      const l = Math.hypot(x, y, z);
      if (!(l > 0)) continue;
      unit[f * 3] = x / l; unit[f * 3 + 1] = y / l; unit[f * 3 + 2] = z / l;
      const h = Math.hypot(x, z) / l;
      // A face within ~5 degrees of level has no facing worth comparing.
      if (h < .09) { level[f] = 1; continue; }
      face[f * 2] = x / (h * l); face[f * 2 + 1] = z / (h * l);
    }
    // Group the corners: an open-addressed table of quantized positions,
    // each slot heading a chain of the vertices at that point.
    const count = faces * 3;
    let size = 1; while (size < count * 2) size <<= 1;
    const head = new Int32Array(size).fill(-1), next = new Int32Array(count).fill(-1);
    const slotOf = new Int32Array(count);
    const qx = new Int32Array(count), qy = new Int32Array(count), qz = new Int32Array(count);
    for (let k = 0; k < count; k++) {
      const i = (start + k) * 3;
      const x = Math.round(p[i] * Q), y = Math.round(p[i + 1] * Q), z = Math.round(p[i + 2] * Q);
      qx[k] = x; qy[k] = y; qz[k] = z;
      let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
      for (;;) {
        const h = head[slot];
        if (h < 0) { head[slot] = k; break; }
        if (qx[h] === x && qy[h] === y && qz[h] === z) { next[k] = h; head[slot] = k; break; }
        slot = (slot + 1) & (size - 1);
      }
      slotOf[k] = slot;
    }
    for (let k = 0; k < count; k++) {
      const first = head[slotOf[k]];
      if (next[first] < 0) continue; // a lone corner keeps its face normal
      const f = k / 3 | 0;
      const fx = unit[f * 3], fy = unit[f * 3 + 1], fz = unit[f * 3 + 2];
      if (fx === 0 && fy === 0 && fz === 0) continue;
      // Most corners (a box's, a flat wall's) have no neighbour that both
      // passes and differs; they keep the flat normal without further work.
      let bends = false;
      for (let w = first; w >= 0; w = next[w]) {
        const g = w / 3 | 0, d = fx * unit[g * 3] + fy * unit[g * 3 + 1] + fz * unit[g * 3 + 2];
        if (d < limit || d > .99999) continue;
        if (!level[f] && !level[g] &&
          face[f * 2] * face[g * 2] + face[f * 2 + 1] * face[g * 2 + 1] < turn) continue;
        bends = true; break;
      }
      if (!bends) continue;
      let x = 0, y = 0, z = 0;
      for (let w = first; w >= 0; w = next[w]) {
        const g = w / 3 | 0;
        if (fx * unit[g * 3] + fy * unit[g * 3 + 1] + fz * unit[g * 3 + 2] < limit) continue;
        if (g !== f && !level[f] && !level[g] &&
          face[f * 2] * face[g * 2] + face[f * 2 + 1] * face[g * 2 + 1] < turn) continue;
        const a = angleAt(w);
        x += unit[g * 3] * a; y += unit[g * 3 + 1] * a; z += unit[g * 3 + 2] * a;
      }
      const l = Math.hypot(x, y, z);
      if (l > 0) {
        const v = (start + k) * 3;
        out[v] = x / l; out[v + 1] = y / l; out[v + 2] = z / l;
      }
    }
  }
  normal.needsUpdate = true;
}
