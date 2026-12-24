#!/usr/bin/env node
/**
 * T-4324 (People H39, round 2): a DETERMINISTIC MODEL of tracked edge flicker on the people's other
 * thin edges, spectacle rims, lace and fingers, under the same identical camera pans at 1440p and 4K
 * as the hair model (tools/measure_strand_edge_flicker.mjs: its PAN, RESOLUTIONS, FRAMINGS and ANGLES).
 *
 *   node tools/measure_thin_edge_flicker.mjs            the table
 *   node tools/measure_thin_edge_flicker.mjs --json     the same as JSON
 *   node tools/measure_thin_edge_flicker.mjs --sweep    the rims' pixel floor from 1 to 2 px, for the record
 *
 * The gates (`gate` below) are run by tools/test_human_thin_edge.mjs, which tools/check.sh runs.
 *
 * WHAT IS MODELLED. One N x N pixel patch of each subject, turned to the pixel grid by each of ANGLES,
 * panned at 1 % of the frame height a second at 60 fps for 60 frames (the same world motion at both
 * resolutions), in four framings: portrait (0.6 m frame), bust (1 m), figure (2.2 m), street (5 m).
 *
 *   rims    the spectacles' wire (human-spectacles.js: wire_mm .9, a tube, opaque metal), as parallel
 *           runs of wire 12 mm apart (8 px at least). The canvas's 4x multisampling covers the wire
 *           as geometry: a pixel's value is how many of the four standard sample points
 *           ((-2,-6) (6,-2) (-6,2) (2,6) /16 px) lie inside it.
 *             today     the wire as geometry, 4x
 *             filtered  ?rimedge=filtered: a wire under RIM_MIN_PX across is drawn RIM_MIN_PX across
 *                       at the opacity that keeps its coverage (D / RIM_MIN_PX), blended, 4x (the
 *                       "phone-wire" method). A wire as wide or wider is drawn exactly as today.
 *             nomsaa    no multisampling, today's wire (a phone): for reference only
 *   lace    the lace trim's net and flowers (fabric.js, its lace band: a 1 cm diagonal net, threads
 *           cut by smoothstep( 0.04, 0.11, d ), flowers 3.3 cm with a 0.03 edge, all faded to 0.62 by
 *           fadeL as the net nears a pixel). A colour, shaded once a pixel: multisampling does not
 *           touch it. The value modelled is the shader's `thread`, which the colour follows linearly.
 *             today     the shader's fixed-width edges
 *             filtered  ?laceedge=filtered: each edge at least as wide as the pixel's own footprint
 *                       (the net's by fwidth of its diagonals, the flowers' by fwidth of their cell),
 *                       derivatives taken before the band loop's non-uniform `continue`; where the
 *                       footprint is under today's edge the edges are today's exactly. Filtered, two
                       features sharing a pixel add as a + b - ab where the sharp picture takes their
                       max; the flowers' eyes are not binary, so lace's bias allowance is LACE_BIAS
 *   fingers the fingers' outline (17 mm fingers, 1.5 mm apart) as opaque geometry, 4x; for the record:
 *           no switch is proposed (human-thin-edge.js says why: the thin part is the gap between
 *           fingers, which no pixel floor can widen), so `filtered` is `today` for every finger case.
 *
 *   truth   each subject's true picture, box filtered over the pixel (a summed-area table of a
 *           picture SUB times finer than the pixels, read at the pixel's exact moving footprint).
 *           For lace, the truth is the designed net and flowers, box filtered, then faded by the
 *           same fadeL as the shader (the fade is a look; this measures only its aliasing).
 *
 * TRACKED EDGE FLICKER, as the hair model: points fixed to the subject are tracked through the pan
 * (bilinear reads at the point's moving position); a point's flicker is the standard deviation of what
 * it reads over the frames, averaged over the points. The truth through the same tracker is the floor;
 * `excess` is a path's flicker above it; `reduction` is 1 - excess(filtered) / excess(today). Static
 * error (mean |path - truth|) and bias (mean path - truth: a fattened or thinned edge) are reported so a
 * steadier path cannot win by blurring or thickening.
 *
 * WHAT THIS IS NOT. A model of each edge's arithmetic, not a frame from a GPU. It leaves out the rims'
 * curvature and six-sided tube (its outline is 0.87 to 1 of the wire), lighting and specular glints
 * (often what a viewer sees flicker on metal and skin), the lace's curved surface and its band edges,
 * finger shading and creases, the cloth's other patterns, and real drivers' sample patterns. The
 * acceptance pans on real hardware at 1440p and 4K remain open; this predicts their direction and
 * sizes the switches, and the gate holds the model to that prediction.
 */
import { fileURLToPath } from 'node:url';
import { PAN, RESOLUTIONS, FRAMINGS, ANGLES } from './measure_strand_edge_flicker.mjs';

export { PAN, RESOLUTIONS, FRAMINGS, ANGLES };
export const SUBJECTS = Object.freeze(['rims', 'lace', 'fingers']);
export const RIM = Object.freeze({ wire_mm: .9, spacing_mm: 12, spacing_min_px: 8 });
export const RIM_MIN_PX = 1; // the switch's pixel floor across a wire (human-thin-edge.js RIM_MIN_PX)
export const LACE = Object.freeze({ net_lo: .04, net_hi: .11, net_half: .035, flower_half: .03, fade_to: .62, flower_scale: .3 });
// Lace's bias allowance: 1 % of the thread's full scale (twice the hair's and rims' .005), because
// its truth composites non-binary features (the flowers' 0.4 eyes) by max; see laceThread.
export const LACE_BIAS = .01;
export const FINGER = Object.freeze({ width_mm: 17, gap_mm: 1.5 });
const N = 80, SUB = 8;
const MSAA4 = Object.freeze([[-2, -6], [6, -2], [-6, 2], [2, 6]].map(([x, y]) => [.5 + x / 16, .5 + y / 16]));

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const fract = x => x - Math.floor(x);
/** GLSL's smoothstep, either way round (as GPUs evaluate a reversed edge pair). */
function smoothstep(e0, e1, x) {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
/** fabric.js chiFabricHash. */
function hash3(x, y, z) {
  let a = fract(x * .3183099 + .71) * 17, b = fract(y * .3183099 + .113) * 17, c = fract(z * .3183099 + .419) * 17;
  return fract(a * b * c * (a + b + c));
}
/** fabric.js chiFinFlower, its edges widened by `ex` (0: the shader's own, exactly). */
export function flower(qx, qy, petals, size, ex = 0) {
  const cx = Math.floor(qx), cy = Math.floor(qy);
  let fx = fract(qx) - .5, fy = fract(qy) - .5;
  const h = hash3(cx, cy, 3.7), k = hash3(cx, cy, 9.1);
  fx -= (h - .5) * .35; fy -= (k - .5) * .35;
  const r = Math.hypot(fx, fy), a = Math.atan2(fy, fx) + h * 6.2831853;
  const edge = size * (.62 + .38 * Math.abs(Math.cos(a * petals * .5)));
  const fl = smoothstep(edge + .03 + ex, edge - .03 - ex, r);
  const eye = smoothstep(size * .3 + ex, size * .18 - ex, r);
  return clamp(fl - eye * .6, 0, 1);
}
/** The lace's thread at lace coordinates (cm), its net's edges widened by hx and flowers' by ex. */
export function laceThread(lx, ly, hx = 0, ex = 0) {
  // Each diagonal's thread as a pulse about its line, both sides filtered (the near side reaches past
  // the line once widened) with the next line's pulse; with hx = 0 the extra terms are exactly 0 and
  // each is the shader's 1 - smoothstep( 0.04, 0.11, d ).
  const lo = LACE.net_lo - hx, hi = LACE.net_hi + hx;
  const pulse = d => (smoothstep(-hi, -lo, d) - smoothstep(lo, hi, d)) + (smoothstep(-hi, -lo, 1 - d) - smoothstep(lo, hi, 1 - d));
  const nA = pulse(Math.abs(fract(lx + ly) - .5)), nB = pulse(Math.abs(fract(lx - ly) - .5));
  // Filtered, two features that share a pixel add as a + b - ab (a thread under the pixel crosses
  // whatever lies there, overlapping it by the product of their shares) where the sharp picture
  // takes their max. The union is whole once the footprint is twice today's edge (hx = net_half),
  // for the diagonals and for the net over the flowers alike. At hx = 0 it is the shader's max
  // exactly (max(nA, nB) is its 1 - smoothstep(.., min(dA, dB))). The flowers' eyes (0.4) are not
  // binary, so the union slightly over-counts a thread crossing one: the bias gate for lace allows
  // LACE_BIAS (see gate), and the table prints it.
  const k = clamp(hx / LACE.net_half, 0, 1);
  const net = union(nA, nB, k);
  const s = LACE.flower_scale;
  const motif = Math.max(flower(lx * s + .25, ly * s + .25, 6, .36, ex), flower(lx * s + .75, ly * s + .75, 5, .2, ex));
  return clamp(union(net * .6, motif, k), 0, 1);
}
export function union(a, b, k) { const hi = Math.max(a, b); return hi + k * Math.min(a, b) * (1 - hi); }
/** The switch's widening from a pixel's footprint (fwidth of the net's diagonals, of the lace in cm). */
export function laceWidening(fwDiag, fwLace) {
  return { hx: Math.max(0, .5 * fwDiag - LACE.net_half), ex: Math.max(0, .5 * LACE.flower_scale * fwLace - LACE.flower_half) };
}
export const laceFade = fwLace => clamp(1.5 - fwLace * 1.5, 0, 1);

/** A case: the subject's scale in pixels and the pan per frame. */
export function caseFor(subject, framing, resolution, angle = 25, { rimMinPx = RIM_MIN_PX } = {}) {
  const H = RESOLUTIONS[resolution], pxPerMm = H / FRAMINGS[framing];
  const speed = H * PAN.frame_heights_per_s / PAN.fps, d = PAN.dir_deg * Math.PI / 180, th = angle * Math.PI / 180;
  const c = { subject, framing, resolution, angle, pxPerMm, ct: Math.cos(th), st: Math.sin(th), vx: speed * Math.cos(d), vy: speed * Math.sin(d) };
  if (subject === 'rims') {
    c.wire_px = RIM.wire_mm * pxPerMm;
    c.spacing_px = Math.max(RIM.spacing_mm * pxPerMm, RIM.spacing_min_px);
    c.rim_min_px = rimMinPx;
    c.widened = c.wire_px < rimMinPx;
  } else if (subject === 'lace') {
    const cm = 1 / (pxPerMm * 10); // lace cm a pixel
    c.cm_per_px = cm;
    c.fw_lace = cm * (Math.abs(c.ct) + Math.abs(c.st));
    c.fw_diag = cm * (Math.abs(c.ct - c.st) + Math.abs(c.ct + c.st));
    c.fade = laceFade(c.fw_lace);
    const w = laceWidening(c.fw_diag, c.fw_lace);
    c.hx = w.hx; c.ex = w.ex;
    c.widened = c.fade > 0 && (c.hx > 0 || c.ex > 0);
  } else {
    c.finger_px = FINGER.width_mm * pxPerMm; c.gap_px = FINGER.gap_mm * pxPerMm;
    c.widened = false;
  }
  return c;
}

/** The subject's own picture at content coordinates (pixels, frame 0): coverage 0..1. */
function picture(c) {
  const { ct, st } = c;
  if (c.subject === 'rims') {
    const S = c.spacing_px;
    const across = (X, Y) => { const u = ct * X + st * Y; return Math.abs(u - S * Math.round(u / S)); };
    return { at: (X, Y, width = c.wire_px) => (across(X, Y) < width / 2 ? 1 : 0) };
  }
  if (c.subject === 'fingers') {
    const P = c.finger_px + c.gap_px;
    return { at: (X, Y) => (fract((ct * X + st * Y) / P) * P < c.finger_px ? 1 : 0) };
  }
  const cm = c.cm_per_px;
  const lace = (X, Y) => [cm * (ct * X + st * Y), cm * (-st * X + ct * Y)];
  return { at: (X, Y, hx = 0, ex = 0) => { const [lx, ly] = lace(X, Y); return laceThread(lx, ly, hx, ex); } };
}

/** A summed-area table of the picture SUB times finer, over the patch and the whole pan. */
function truthTable(c, pic) {
  const pan = Math.ceil(Math.hypot(c.vx, c.vy) * PAN.frames) + 2;
  const x0 = -pan, size = N + 2 * pan + 2, M = size * SUB;
  const sat = new Float64Array((M + 1) * (M + 1));
  for (let j = 0; j < M; j++) {
    let row = 0;
    for (let i = 0; i < M; i++) {
      row += pic.at(x0 + (i + .5) / SUB, x0 + (j + .5) / SUB);
      sat[(j + 1) * (M + 1) + i + 1] = sat[j * (M + 1) + i + 1] + row;
    }
  }
  // The integral from the table's corner to (X, Y), bilinear in the table: exact for its fine cells.
  const I = (X, Y) => {
    const u = clamp((X - x0) * SUB, 0, M), v = clamp((Y - x0) * SUB, 0, M);
    const i = Math.min(Math.floor(u), M - 1), j = Math.min(Math.floor(v), M - 1), fu = u - i, fv = v - j;
    const at = (a, b) => sat[b * (M + 1) + a];
    return mix(mix(at(i, j), at(i + 1, j), fu), mix(at(i, j + 1), at(i + 1, j + 1), fu), fv);
  };
  return (X, Y) => (I(X + 1, Y + 1) - I(X, Y + 1) - I(X + 1, Y) + I(X, Y)) / (SUB * SUB);
}

/** The drawn paths and the truth of one frame. */
function frame(c, pic, box, t) {
  const ox = -c.vx * t, oy = -c.vy * t; // the subject moves with the pan: read it at the pixel minus the shift
  const out = { truth: new Float64Array(N * N), today: new Float64Array(N * N), filtered: new Float64Array(N * N), nomsaa: new Float64Array(N * N) };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, X = x + ox, Y = y + oy;
    out.truth[i] = c.subject === 'lace' ? mix(LACE.fade_to, box(X, Y), c.fade) : box(X, Y);
    if (c.subject === 'lace') {
      // Shaded once a pixel, at its centre.
      const v = pic.at(X + .5, Y + .5);
      out.today[i] = mix(LACE.fade_to, v, c.fade);
      out.filtered[i] = c.widened ? mix(LACE.fade_to, pic.at(X + .5, Y + .5, c.hx, c.ex), c.fade) : out.today[i];
      out.nomsaa[i] = out.today[i];
      continue;
    }
    let n = 0;
    for (const [sx, sy] of MSAA4) n += pic.at(X + sx, Y + sy);
    out.today[i] = n / 4;
    out.nomsaa[i] = pic.at(X + .5, Y + .5);
    if (c.widened) {
      let w = 0;
      for (const [sx, sy] of MSAA4) w += pic.at(X + sx, Y + sy, c.rim_min_px);
      out.filtered[i] = (c.wire_px / c.rim_min_px) * w / 4;
    } else out.filtered[i] = out.today[i];
  }
  return out;
}

function bilinear(img, x, y) {
  const x0 = Math.floor(x - .5), y0 = Math.floor(y - .5), fx = x - .5 - x0, fy = y - .5 - y0;
  const at = (i, j) => img[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  return mix(mix(at(x0, y0), at(x0 + 1, y0), fx), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx), fy);
}

/** Measure one case. */
export function measureCase(c) {
  const pic = picture(c), box = truthTable(c, pic);
  const names = ['truth', 'today', 'filtered', 'nomsaa'], drawn = ['today', 'filtered', 'nomsaa'];
  const far = 6 + Math.ceil(Math.hypot(c.vx, c.vy) * PAN.frames);
  const points = [];
  for (let y = 6; y < N - far; y += 2) for (let x = 6; x < N - far; x += 2) points.push([x + .5, y + .5]);
  const reads = Object.fromEntries(names.map(n => [n, points.map(() => [])]));
  const err = Object.fromEntries(drawn.map(n => [n, 0])), bias = Object.fromEntries(drawn.map(n => [n, 0]));
  let pixels = 0;
  for (let t = 0; t < PAN.frames; t++) {
    const f = frame(c, pic, box, t);
    for (const n of names) points.forEach(([px, py], k) => reads[n][k].push(bilinear(f[n], px + c.vx * t, py + c.vy * t)));
    for (let i = 0; i < N * N; i++) {
      for (const n of drawn) { err[n] += Math.abs(f[n][i] - f.truth[i]); bias[n] += f[n][i] - f.truth[i]; }
      pixels++;
    }
  }
  const flicker = {};
  for (const n of names) {
    let total = 0;
    for (const r of reads[n]) {
      const m = r.reduce((s, v) => s + v, 0) / r.length;
      total += Math.sqrt(r.reduce((s, v) => s + (v - m) ** 2, 0) / r.length);
    }
    flicker[n] = total / reads[n].length;
  }
  const out = { subject: c.subject, framing: c.framing, resolution: c.resolution, angle: c.angle, widened: c.widened,
    scale_px: +(c.subject === 'rims' ? c.wire_px : c.subject === 'lace' ? 1 / c.cm_per_px : c.gap_px).toFixed(3),
    pan_px_per_frame: +Math.hypot(c.vx, c.vy).toFixed(3), points: points.length, floor: flicker.truth };
  for (const n of drawn) out[n] = { flicker: flicker[n], excess: Math.max(0, flicker[n] - flicker.truth), error: err[n] / pixels, bias: bias[n] / pixels };
  out.reduction = out.today.excess > 0 ? 1 - out.filtered.excess / out.today.excess : 0;
  return out;
}

export function measureAll(subjects = SUBJECTS) {
  const rows = [];
  for (const subject of subjects) for (const angle of ANGLES) for (const framing of Object.keys(FRAMINGS)) for (const resolution of Object.keys(RESOLUTIONS))
    rows.push(measureCase(caseFor(subject, framing, resolution, angle)));
  return rows;
}

/** The totals over the cases each switch changes, a subject and resolution each. */
export function totals(rows) {
  const out = [];
  for (const subject of SUBJECTS) for (const res of Object.keys(RESOLUTIONS)) {
    const all = rows.filter(r => r.subject === subject && r.resolution === res);
    if (!all.length) continue;
    const sel = all.filter(r => r.widened);
    const sum = (set, k) => set.reduce((s, r) => s + r[k].excess, 0);
    out.push({ subject, resolution: res, cases: all.length, changed: sel.length,
      today: sum(sel, 'today'), filtered: sum(sel, 'filtered'), cut: sel.length ? 1 - sum(sel, 'filtered') / sum(sel, 'today') : 0,
      today_all: sum(all, 'today'), nomsaa_all: sum(all, 'nomsaa'), floor_all: all.reduce((s, r) => s + r.floor, 0) });
  }
  return out;
}

/** The model's gates. Returns a list of failures (empty when they hold). */
export function gate(rows) {
  const fails = [];
  for (const r of rows) {
    const id = `${r.subject} ${r.framing} ${r.resolution} ${r.angle}deg`;
    if (!r.widened) {
      // Edges the switch does not reach (a wire at the floor or wider, lace already resolved or
      // wholly faded, every finger): exactly today.
      for (const k of ['flicker', 'error', 'bias']) if (r.filtered[k] !== r.today[k]) fails.push(`${id}: an unchanged case changed (${k})`);
      continue;
    }
    if (r.filtered.excess > r.today.excess + .002) fails.push(`${id}: excess flicker ${r.filtered.excess.toFixed(4)} > ${r.today.excess.toFixed(4)} + .002`);
    if (r.filtered.error > r.today.error + .005) fails.push(`${id}: static error ${r.filtered.error.toFixed(4)} > ${r.today.error.toFixed(4)} + .005`);
    if (Math.abs(r.filtered.bias) > Math.abs(r.today.bias) + (r.subject === 'lace' ? LACE_BIAS : .005)) fails.push(`${id}: coverage bias ${r.filtered.bias.toFixed(4)} vs ${r.today.bias.toFixed(4)}`);
  }
  for (const t of totals(rows)) {
    if (t.subject === 'fingers') { if (t.changed) fails.push(`fingers ${t.resolution}: a finger case was changed`); continue; }
    if (!t.changed || !(t.cut >= .3)) fails.push(`${t.subject} ${t.resolution}: excess flicker cut ${(100 * t.cut).toFixed(1)} % over ${t.changed} changed cases < 30 %`);
  }
  return fails;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--sweep')) {
    // Why the rims' floor is 1 px: a wider floor steadies the wire further but spreads it (static error).
    for (const floorPx of [1, 1.25, 1.5, 2]) {
      const rows = [];
      for (const angle of ANGLES) for (const framing of Object.keys(FRAMINGS)) for (const resolution of Object.keys(RESOLUTIONS))
        rows.push(measureCase(caseFor('rims', framing, resolution, angle, { rimMinPx: floorPx })));
      const t = totals(rows).filter(x => x.subject === 'rims').map(x => `${x.resolution} cut ${(100 * x.cut).toFixed(1)} %`).join(', ');
      console.log(`rim floor ${floorPx} px: ${t}; ${gate(rows).length} gate(s) fail`);
    }
    process.exit(0);
  }
  const subjects = SUBJECTS.filter(s => process.argv.includes(s));
  const rows = measureAll(subjects.length ? subjects : SUBJECTS);
  if (process.argv.includes('--json')) console.log(JSON.stringify({ rows, totals: totals(rows) }, null, 1));
  else {
    console.log('T-4324 thin edge model (not a GPU reading): tracked flicker, floor = truth through the same tracker');
    console.log('subject framing  res  turn  scale  px/f  floor   today+  filt+   nomsaa+ cut     err t/f         bias t/f');
    for (const r of rows) console.log([r.subject.padEnd(7), r.framing.padEnd(8), r.resolution.padEnd(5), String(r.angle).padStart(3), r.scale_px.toFixed(2).padStart(6),
      r.pan_px_per_frame.toFixed(2).padStart(5), r.floor.toFixed(4), r.today.excess.toFixed(4), r.filtered.excess.toFixed(4),
      r.nomsaa.excess.toFixed(4).padStart(7), `${(100 * r.reduction).toFixed(1)}%`.padStart(6),
      `${r.today.error.toFixed(4)}/${r.filtered.error.toFixed(4)}`, `${r.today.bias.toFixed(4)}/${r.filtered.bias.toFixed(4)}`,
      r.widened ? '' : '(unchanged)'].join(' '));
    for (const t of totals(rows)) console.log(`${t.subject} ${t.resolution}: ${t.changed}/${t.cases} cases changed, excess flicker ${t.today.toFixed(4)} -> ${t.filtered.toFixed(4)} (cut ${(100 * t.cut).toFixed(1)} %); all cases today ${t.today_all.toFixed(4)}, without 4x ${t.nomsaa_all.toFixed(4)}`);
  }
  const fails = gate(rows);
  for (const f of fails) console.error(`FAIL ${f}`);
  console.log(fails.length ? `${fails.length} gate(s) fail` : `${rows.length} cases, every gate holds`);
}
