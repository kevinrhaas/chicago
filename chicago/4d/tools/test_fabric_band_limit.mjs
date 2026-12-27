// SPDX-License-Identifier: GPL-3.0-or-later
// T-4309 round 10 (People H24): does every wave the cloth shader draws stop before it can alias?
//
// An independent reviewer (2026-12-27, build-server pictures of dev) saw wavy moiré across a wool
// pinstripe and over a silk bodice. Moiré is a pattern drawn finer than the pixels that sample it:
// a wave at more than half a cycle a pixel comes back as a slow false one. This test reads, for
// each wave fabric.js draws (a twill's wale and its harmonic, a plain weave's two diagonals, a
// woven stripe), its rate on the screen at a range of pixel footprints (mm a pixel) and the weight
// the shader gives it there, before (dev's formulas, frozen below) and after (fabric.js's own,
// whose statements are checked against the file so the port cannot go stale):
//
//   1. waves: no wave at or past Nyquist (0.5 cycles a pixel) keeps any weight; the weave's relief,
//      once tipped through dFdx( height ) (shared by a 2x2 quad, so its own limit is 0.25), is now
//      a slope taken by hand from the same filtered waves; up close (a wave under FILTER.full) the
//      weave is drawn whole.
//   2. stripes: a pinstripe (duty 0.12), a plain stripe (0.5) and a windowpane line (0.07) sampled
//      at pixel centres along 4096 pixels against the ideal (the stripe box-filtered over a pixel
//      with every harmonic at or past Nyquist removed): the RMS false signal, as a share of the
//      stripe's own RMS contrast, at each footprint.
//
// Node evidence only: no GPU, no device, no picture. `--json <file>` writes every number.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const SRC = fs.readFileSync(new URL('renderers/web/js/fabric.js', here), 'utf8');
const F = await import(new URL('renderers/web/js/fabric.js', here));
const jsonAt = process.argv.indexOf('--json'), jsonOut = jsonAt > 0 ? process.argv[jsonAt + 1] : null;
const squash = (s) => s.replace(/\s+/g, ' ').trim();

// fabric.js as this port reads it
for (const s of [
  'return 1.0 - smoothstep( ${FILTER.full.toFixed(6)}, ${FILTER.zero.toFixed(6)}, w );',
  'return ( f < d ? 0.5 * f * f : d * ( f - 0.5 * d ) ) - 0.5 * d * f * f - 0.5 * d * ( 1.0 - d ) * f;',
  'float w = max( fw * 1.5, 1e-4 );', 'float c = d + ( chiFinRamp( x + w, d ) - 2.0 * chiFinRamp( x, d ) + chiFinRamp( x - w, d ) ) / ( w * w );',
  'return mix( d, clamp( c, 0.0, 1.0 ), chiBand( fw ) );',
  'float bs = chiBand( fs ), b2 = chiBand( 2.0 * fs ), bd = chiBand( fd );',
  'float twill = sin( 6.2831853 * ws ) * bs + 0.35 * sin( 12.566371 * ws + 1.3 ) * b2;',
  'float plain = 0.5 * ( cos( 6.2831853 * wd ) * bd - cos( 6.2831853 * ws ) * bs );',
  'chiFabricH = ( rumple - 0.5 ) * chiFabric.w * 0.6;',
  'vec2( dFdx( chiFabricH ), dFdy( chiFabricH ) ) + chiFabricDH, faceDirection );',
  'cover = chiFinStripe( q.x, 0.12, fx ); mean = 0.12;',
  'float fade = clamp( 1.6 - fw * 3.0, 0.0, 1.0 );',
]) assert(squash(SRC).includes(squash(s)), `fabric.js no longer reads: ${s}`);

const NYQ = 0.5, QUAD = 0.25;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const band = (w) => 1 - smooth(F.FILTER.full, F.FILTER.zero, w);
const fract = (x) => x - Math.floor(x);
// after: fabric.js chiFinRamp, chiFinStripe
const ramp = (x, d) => { const f = fract(x); return (f < d ? 0.5 * f * f : d * (f - 0.5 * d)) - 0.5 * d * f * f - 0.5 * d * (1 - d) * f; };
const stripeNew = (x, d, fw) => {
  const w = Math.max(fw * 1.5, 1e-4), c = d + (ramp(x + w, d) - 2 * ramp(x, d) + ramp(x - w, d)) / (w * w);
  return d + (clamp(c, 0, 1) - d) * band(fw);
};
// before: dev's chiFinStripe (2026-12-27, 37eb53c383), frozen
const stripeOld = (x, d, fw) => {
  const a = fract(x), w = Math.max(fw, 1e-4);
  return clamp(smooth(d + w, d - w, a) * smooth(-w, w, a) + smooth(1 - w, 1 + w, a), 0, 1);
};

// ---- 1. waves ---------------------------------------------------------------------------------
// A cloth facing the camera, its bind-space across and up on the screen's x and y (the worst
// case for the wale, whose phase t.x + t.y runs at sqrt(2) of either), and turned 30 degrees.
const CLOTH = { wool: F.CLOTHS.wool, cotton_twill: F.CLOTHS.cotton_twill, linen: F.CLOTHS.linen, silk: F.SILK, neck_silk: F.NECK_SILK };
const MM = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 10, 20];
function waves(cloth, mm, turn) {
  const c = Math.cos(turn), s = Math.sin(turn), k = mm / 1000 / cloth.pitch_m;   // repeats a pixel along an axis
  // gradients of t.x and t.y over the screen (dFdx, dFdy), in repeats a pixel
  const tx = [k * c, -k * s], ty = [k * s, k * c];
  const ws = [tx[0] + ty[0], tx[1] + ty[1]], wd = [tx[0] - ty[0], tx[1] - ty[1]];
  const fs = Math.hypot(...ws), fd = Math.hypot(...wd);
  const twill = cloth.twill > 0.5;
  // after: each wave by its own rate; the relief is the same waves' slope (no quad derivative)
  const after = twill ? [{ wave: 'wale', rate: fs, w: band(fs), relief: band(fs) }, { wave: 'harmonic', rate: 2 * fs, w: 0.35 * band(2 * fs), relief: 0.35 * band(2 * fs) }]
    : [{ wave: 'diagonal +', rate: fs, w: 0.5 * band(fs), relief: 0.5 * band(fs) }, { wave: 'diagonal -', rate: fd, w: 0.5 * band(fd), relief: 0.5 * band(fd) }];
  // before: dev's weave, t in radians, every wave by one fade from max( fwidth( t.x ), fwidth( t.y ) )
  const rate = 2 * Math.PI * Math.max(Math.abs(tx[0]) + Math.abs(tx[1]), Math.abs(ty[0]) + Math.abs(ty[1]));
  const f = clamp(1.6 - rate * 0.9, 0, 1);
  const before = twill ? [{ wave: 'wale', rate: fs, w: f, relief: f }, { wave: 'harmonic', rate: 2 * fs, w: 0.35 * f, relief: 0.35 * f }]
    : [{ wave: 'diagonal +', rate: fs, w: 0.5 * f, relief: 0.5 * f }, { wave: 'diagonal -', rate: fd, w: 0.5 * f, relief: 0.5 * f }];
  return { before, after };
}
// the weight left at or past a limit: colour past Nyquist; relief past its own limit (the quad's
// before, Nyquist after, its slope now taken per pixel)
const past = (list, reliefLimit) => ({
  colour: Math.max(0, ...list.filter((v) => v.rate >= NYQ).map((v) => v.w)),
  relief: Math.max(0, ...list.filter((v) => v.rate >= reliefLimit).map((v) => v.relief)),
});
const report = { filter: F.FILTER, waves: {}, stripes: {} };
console.log(`waves (FILTER full ${F.FILTER.full}, zero ${F.FILTER.zero} cycles a pixel; Nyquist ${NYQ}): largest weight left at or past the limit, before -> after`);
console.log(`  cloth          ${MM.map((m) => `${m}mm`.padStart(15)).join('')}`);
let worstAfter = 0, worstBefore = 0, upClose = 1;
for (const [name, cloth] of Object.entries(CLOTH)) {
  const row = [];
  report.waves[name] = {};
  for (const mm of MM) {
    let b = { colour: 0, relief: 0 }, a = { colour: 0, relief: 0 };
    for (const turn of [0, Math.PI / 6]) {
      const w = waves(cloth, mm, turn), pb = past(w.before, QUAD), pa = past(w.after, NYQ);
      b = { colour: Math.max(b.colour, pb.colour), relief: Math.max(b.relief, pb.relief) };
      a = { colour: Math.max(a.colour, pa.colour), relief: Math.max(a.relief, pa.relief) };
      for (const v of w.after) if (v.rate <= F.FILTER.full) upClose = Math.min(upClose, v.w / (v.wave === 'harmonic' ? 0.35 : v.wave === 'wale' ? 1 : 0.5));
    }
    worstAfter = Math.max(worstAfter, a.colour, a.relief); worstBefore = Math.max(worstBefore, b.colour, b.relief);
    report.waves[name][mm] = { before: b, after: a };
    row.push(`${Math.max(b.colour, b.relief).toFixed(2)}->${Math.max(a.colour, a.relief).toFixed(2)}`.padStart(15));
  }
  console.log(`  ${name.padEnd(14)} ${row.join('')}`);
}
report.waves.worst = { before: +worstBefore.toFixed(3), after: +worstAfter.toFixed(3), up_close_min_weight: +upClose.toFixed(3) };

// ---- 2. stripes -------------------------------------------------------------------------------
// fx: the stripe's repeats a pixel (fwidth( q.x )). The shader's outer fade (unchanged) multiplies
// both; a stripe's mean is what it fades to.
// Not FX exactly round: a false wave folded exactly onto a true one would hide in it.
const FX = [0.02, 0.05, 0.08, 0.12, 0.18, 0.25, 0.3, 0.35, 0.4, 0.5, 0.7, 1.0].map((f) => f * (1 + 0.0137 * Math.SQRT2));
const PIX = 4096;
/**
 * A stripe drawn at pixel centres along PIX pixels: what is left once its mean and every true
 * wave of it (the pulse's harmonics k fx under Nyquist, whatever amplitude the filter left them)
 * are taken out is false: a harmonic at or past Nyquist folded back. RMS, as a share of the
 * pulse's own RMS contrast. Blurring is not counted, only false waves.
 */
function falseSignal(stripe, d, fx) {
  const fade = clamp(1.6 - fx * 3, 0, 1);
  const drawn = Float64Array.from({ length: PIX }, (_, i) => d + (stripe((i + 0.5) * fx, d, fx) - d) * fade);
  const m = drawn.reduce((a, v) => a + v, 0) / PIX;
  const res = drawn.map((v) => v - m);
  for (let k = 1; k * fx < NYQ; k++) {
    const w = 2 * Math.PI * k * fx;
    let c = 0, s = 0, cc = 0, ss = 0;
    for (let i = 0; i < PIX; i++) { const co = Math.cos(w * i), si = Math.sin(w * i); c += res[i] * co; s += res[i] * si; cc += co * co; ss += si * si; }
    for (let i = 0; i < PIX; i++) res[i] -= c / cc * Math.cos(w * i) + s / ss * Math.sin(w * i);
  }
  return Math.sqrt(res.reduce((a, v) => a + v * v, 0) / PIX / (d * (1 - d)));
}
console.log(`\nstripes: RMS false signal (folded harmonics), as a share of the stripe's RMS contrast, before -> after`);
console.log(`  stripe (duty)  ${FX.map((f) => f.toFixed(3).padStart(11)).join('')}   (repeats a pixel)`);
const STRIPES = { pinstripe: 0.12, stripe: 0.5, windowpane: 0.07 };
let worstStripe = { before: 0, after: 0 };
for (const [name, d] of Object.entries(STRIPES)) {
  const row = []; report.stripes[name] = {};
  for (const fx of FX) {
    const b = falseSignal(stripeOld, d, fx), a = falseSignal(stripeNew, d, fx);
    report.stripes[name][fx.toFixed(3)] = { before: +b.toFixed(3), after: +a.toFixed(3) };
    worstStripe = { before: Math.max(worstStripe.before, b), after: Math.max(worstStripe.after, a) };
    row.push(`${b.toFixed(2)}->${a.toFixed(2)}`.padStart(11));
  }
  console.log(`  ${(name + ` (${d})`).padEnd(18)} ${row.join('')}`);
}
report.stripes.worst = { before: +worstStripe.before.toFixed(3), after: +worstStripe.after.toFixed(3) };
// where the reviewer looked (tools/human_fabric_sheet.html: a 22 degree field, 600 pixels high;
// the coat view 1.25 m off, the hat view 0.85 m): Kimball's suit, a 12.8 mm pinstripe on a wool
// twill (CLOTHS.wool), and Mrs Armour's bodice, the same twill under silk finery, face on
const MMPX = (m) => 2 * m * Math.tan(11 * Math.PI / 180) / 600 * 1000;
report.review = Object.fromEntries([['coat', 1.25], ['hat', 0.85]].map(([view, m]) => {
  const mm = MMPX(m), fx = mm / 12.8 * (1 + 0.0137 * Math.SQRT2), w = waves(F.CLOTHS.wool, mm, 0);
  const pb = past(w.before, QUAD), pa = past(w.after, NYQ);
  return [view, { mm_px: +mm.toFixed(3), wale_cycles_px: +w.after[0].rate.toFixed(3),
    twill_past_limit: { before: +Math.max(pb.colour, pb.relief).toFixed(3), after: +Math.max(pa.colour, pa.relief).toFixed(3) },
    pinstripe_false: { before: +falseSignal(stripeOld, 0.12, fx).toFixed(3), after: +falseSignal(stripeNew, 0.12, fx).toFixed(3) } }];
}));
console.log(`\nthe reviewed views: ${Object.entries(report.review).map(([k, v]) => `${k} (${v.mm_px} mm a pixel; the wool's wale ${v.wale_cycles_px} cycles a pixel, weight past its limit ${v.twill_past_limit.before} -> ${v.twill_past_limit.after}; the pinstripe's false signal ${v.pinstripe_false.before} -> ${v.pinstripe_false.after})`).join('; ')}`);

if (jsonOut) { fs.writeFileSync(jsonOut, JSON.stringify(report, null, 1)); console.log(`wrote ${jsonOut}`); }

assert.equal(worstAfter, 0, 'no wave of the weave keeps weight at or past its limit');
assert(upClose >= 0.999, `up close (under FILTER.full) every wave is drawn whole (least ${upClose.toFixed(3)})`);
assert(F.FILTER.zero < NYQ && F.FILTER.full < F.FILTER.zero, 'the fade ends short of Nyquist');
assert(worstStripe.after < 0.05, `a stripe's false signal under 5% of its contrast at every footprint (worst ${worstStripe.after.toFixed(3)})`);
assert(worstStripe.after < worstStripe.before / 2, 'and under half of what it was');
console.log('\nNode evidence only; no device, GPU or picture.\nPASS test_fabric_band_limit');
