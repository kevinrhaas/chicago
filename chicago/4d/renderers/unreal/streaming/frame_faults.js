// Tell corrupt stream frames from good ones, on the luma plane alone (T-1359).
//
// Used in the browser by watch_stream.mjs (on every decoded frame) and in node by
// test_frame_faults.mjs. A frame is judged against the one before and the one after,
// so push() returns the verdict for the PREVIOUS frame (null for the first).
//
//   blank      the whole frame is black and a neighbour is not
//   bars       black edge bars that differ from the bars this picture normally has
//   black      a black strip, cut on the block grid, that was not black just before and after
//   seams      many square corners exactly on the 16-pixel block grid, around blocks that
//              differ from the frames on both sides: pieces of another frame
//   tear       the lower part of the picture is moved sideways against the upper part
//   static     noise: pixel-to-pixel contrast jumps far above the frames around it
//
// Letterboxing is black edge bars that stay the same from frame to frame. It is
// reported as `letterbox` and is not a fault.
const B = 16, DARK = 24, STEP = 16, SHIFT = 96;

function measure(y, stride, w, h) {
  const bw = Math.floor(w / B), bh = Math.floor(h / B);
  const mean = new Float32Array(bw * bh), dark = new Uint8Array(bw * bh);
  let contrast = 0;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let sum = 0, black = 0, hf = 0;
    for (let j = 1; j < B; j += 4) {
      let i = (by * B + j) * stride + bx * B, before = y[i];
      for (const end = i + B; i < end; i++) { const v = y[i]; sum += v; if (v <= DARK) black++; hf += v > before ? v - before : before - v; before = v; }
    }
    const k = by * bw + bx;
    mean[k] = sum / (B * B / 4); dark[k] = black >= B * B / 8 ? 1 : 0; contrast += hf;
  }
  // Edge bars, in pixels.
  const rowDark = (r) => { for (let x = 0, i = r * stride; x < w; x += 4) if (y[i + x] > DARK) return false; return true; };
  const colDark = (c) => { for (let r = 0; r < h; r += 4) if (y[r * stride + c] > DARK) return false; return true; };
  let top = 0, bottom = 0, left = 0, right = 0;
  while (top < h && rowDark(top)) top++;
  const blank = top === h;
  if (!blank) {
    while (rowDark(h - 1 - bottom)) bottom++;
    while (colDark(left)) left++;
    while (colDark(w - 1 - right)) right++;
  }
  // Blocks with a straight cut exactly on a side AND on the top or bottom: a square
  // corner on the block grid. Houses have straight edges too, but rarely land both
  // of a corner's edges on the grid at once.
  const cut = new Uint8Array(bw * bh), hard = new Uint8Array(bw * bh);
  const step = (i, across, along) => {
    let here = 0, around = 0;
    for (let n = 0; n < B; n += 2, i += 2 * along) {
      here += Math.abs(y[i] - y[i - across]);
      around += Math.abs(y[i - across] - y[i - 2 * across]) + Math.abs(y[i + across] - y[i]);
    }
    return here > STEP * B / 2 && here > 2 * around;
  };
  const upright = new Uint8Array((bw + 1) * bh), level = new Uint8Array(bw * (bh + 1));
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const o = by * B * stride + bx * B;
    if (bx > 0 && step(o, 1, stride)) upright[by * (bw + 1) + bx] = 1;
    if (by > 0 && step(o, stride, 1)) level[by * bw + bx] = 1;
  }
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const v = by * (bw + 1) + bx, l = by * bw + bx;
    hard[l] = level[l] | level[l + bw];
    cut[l] = (upright[v] | upright[v + 1]) & hard[l];
  }
  // A torn frame: the picture above a block row is the picture below it moved sideways.
  // Slanted roofs move a few pixels from one line to the next, never this much at once.
  let torn = 0;
  const n = (w - 2 * SHIFT) >> 2;
  for (let r = B; r < h - 1; r += B) {
    const a = (r - 1) * stride + SHIFT, b = r * stride + SHIFT;
    const lines = (p, q) => { let d = 0; for (let i = 0; i < 4 * n; i += 4) { const v = y[p + i] - y[q + i]; d += v < 0 ? -v : v; } return d; };
    const apart = (shift, enough) => { let d = 0; for (let i = 0; i < 4 * n; i += 4) { const v = y[a + i + shift] - y[b + i]; d += v < 0 ? -v : v; if (d > enough) break; } return d; };
    const still = lines(a, b);
    if (still < 5 * n) continue;
    // A shallow roof or shadow edge jumps again within a few lines (every line, or every
    // third when the game draws small and scales up); a tear is one jump on its own.
    let edge = false;
    for (let k = 1; k <= 6 && !edge; k++) edge = (r - 1 - k >= 0 && lines(a - k * stride, a - (k - 1) * stride) > still / 2) || (r + k < h && lines(b + (k - 1) * stride, b + k * stride) > still / 2);
    if (edge) continue;
    let best = still, at = 0;
    for (let sh = -SHIFT; sh <= SHIFT; sh += 2) { const d = apart(sh, best); if (d < best) { best = d; at = sh; } }
    if (Math.abs(at) >= 8 && best < 0.45 * still) torn++;
  }
  return { mean, dark, hard, torn, bw, bh, contrast: contrast / (bw * bh * 60), bars: { top, bottom, left, right }, blank, cut };
}

const near = (a, b) => Math.abs(a.top - b.top) <= 4 && Math.abs(a.bottom - b.bottom) <= 4 && Math.abs(a.left - b.left) <= 4 && Math.abs(a.right - b.right) <= 4;
const none = (b) => b.top + b.bottom + b.left + b.right <= 4;
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

// The bars seen on this Mac are one 16-pixel block tall and many wide, with holes of
// 8 x 4 pixels, so look for the longest run of suddenly dark blocks in any row.
// They are cut on the grid: a shadow under an eave is as long, but its edge is slanted
// and soft, so at least half of a strip's blocks must have a hard edge above or below.
function widest(set, hard, bw) {
  let best = 0;
  for (let k = 0, run = 0, edged = 0; k < set.length; k++) {
    if (k % bw === 0 || !set[k]) run = edged = 0;
    if (set[k]) { run++; edged += hard[k]; if (run > best && 2 * edged >= run) best = run; }
  }
  return best;
}

export class FrameJudge {
  constructor(width, height) { this.width = width; this.height = height; this.last = null; this.now = null; this.seams = []; this.contrast = []; this.settled = null; }

  push(y, stride) {
    const next = measure(y, stride, this.width, this.height);
    const verdict = this.now ? this.#judge(this.last ?? next, this.now, next) : null;
    this.last = this.now; this.now = next;
    return verdict;
  }

  finish() { return this.now ? this.#judge(this.last ?? this.now, this.now, this.last ?? this.now) : null; }

  #judge(prev, f, next) {
    // Bars seen in two frames running are this picture's own shape.
    if (!f.blank && (near(f.bars, prev.bars) || near(f.bars, next.bars))) this.settled = f.bars;
    const usual = this.settled;
    let seamCount = 0;
    const sudden = new Uint8Array(f.dark.length);
    for (let k = 0; k < f.dark.length; k++) {
      if (f.dark[k] && !prev.dark[k] && !next.dark[k] && prev.mean[k] > 40 && next.mean[k] > 40) sudden[k] = 1;
      if (f.cut[k] && Math.abs(f.mean[k] - prev.mean[k]) > 10 && Math.abs(f.mean[k] - next.mean[k]) > 10) seamCount++;
    }
    const patches = widest(sudden, f.hard, f.bw); // in blocks; a doorway sweeping past is 1 or 2 wide
    const seams = median(this.seams), contrast = median(this.contrast);
    let fault = null;
    if (f.blank) fault = prev.blank && next.blank ? null : 'blank';
    else if (usual && !near(f.bars, usual)) fault = 'bars';
    else if (patches >= 5) fault = 'black';
    else if (this.contrast.length >= 5 && f.contrast > 2.5 * contrast + 4) fault = 'static';
    else if (seamCount >= 8 && seamCount > 4 * seams + 4) fault = 'seams';
    else if (f.torn && !(prev.torn && next.torn)) fault = 'tear';
    if (!fault) {
      this.seams.push(seamCount); this.contrast.push(f.contrast);
      if (this.seams.length > 31) { this.seams.shift(); this.contrast.shift(); }
    }
    return { fault, torn: f.torn || undefined, seams: seamCount, patches, contrast: +f.contrast.toFixed(2), blank: f.blank || undefined, letterbox: usual && !none(usual) ? usual : undefined };
  }
}
