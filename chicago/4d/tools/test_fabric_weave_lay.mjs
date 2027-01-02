// SPDX-License-Identifier: GPL-3.0-or-later
// T-4309 round 11 (People H24): the weave's size and strength, a pattern's lie on sleeves and
// lapels, and jet beads that stand up from the cloth.
//
// The owner's MacBook check (2026-12-27, dev def443d47, Apple Metal at 1x and 2x, software drawing,
// shadows off) found wavy bands across wool, cotton and silk at the same spacing in all four, the
// black beads on Mrs. Armour's yoke reading as holes, and John's pinstripes zigzagging on his lapels
// (the round-10 review: and running as rings round the sleeves). This measures each, before (dev's
// fabric.js, frozen below) and after (fabric.js's own numbers and functions; the GLSL statements
// this file ports are checked against the file so the port cannot go stale):
//
//   1. weave: each cloth's wale at the materials sheet's coat view (1.11 m to the coat, 22 degrees)
//      in pixels at 1x (1000 high) and 2x, the weight the shader leaves it, its share of the colour
//      and how far its relief tips the normal;
//   2. picture: an idealised coat front and flank (an upright elliptic cylinder, 0.34 x 0.24 m)
//      shaded with the weave under the sheet's sun, a GPU's 2x2-quad derivatives, at 1x and 2x;
//      then made smaller as the review's 960-pixel previews and the Mac's 900-pixel montage cells
//      were (bilinear, and a box average). Measured: the weave's drawn line contrast at full size,
//      and the false bands the smaller copy shows (what is left at wavelengths over 9 of its
//      pixels once the same picture without the weave is taken away), as a share of the mean;
//   3. flanks: on John Glessner's coat (Kimball's suit), how much the old blended coordinate
//      crowded the wale round the flanks (its rate over the face-on rate); after, the three planes'
//      gratings on any face two of them share are never the same diagonal (no beat);
//   4. lay: on the coats' sleeves and lapels (John, Mrs. Glessner, Peck), the share of area whose
//      stripes run along the sleeve or lapel or round it, and on the lapels the turn of the stripes
//      from one facet to the next;
//   5. jet: one bead cell drawn finely under a sun from above: a raised bead is lighter in its upper
//      half than its lower and darkens the cloth just under it; and the means its parts fade to.
//
// Node evidence only: no GPU, no device, no browser picture. `--json <file>` writes every number.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const engine = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', engine).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: threeURL, shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: new URL(s.slice(6), engine).href, shortCircuit: true } : next(s, c)) });
const T = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', engine).href);
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', engine).href);
const F = await import(new URL('renderers/web/js/fabric.js', here));
const SRC = await fs.readFile(new URL('renderers/web/js/fabric.js', here), 'utf8');
const jsonAt = process.argv.indexOf('--json'), jsonOut = jsonAt > 0 ? process.argv[jsonAt + 1] : null;
const squash = (s) => s.replace(/\s+/g, ' ').trim();
const out = { weave: [], picture: [], flanks: {}, lay: [], jet: {} };

// fabric.js as this port reads it
for (const s of [
  'vec3 wp = vec3( ( 1.0 - side ) * ( 1.0 - top ), side * ( 1.0 - top ), top );',
  'float top = smoothstep( 0.65, 0.85, an.y );',
  'vec3 sn = vec3( nb.x < 0.0 ? -1.0 : 1.0, nb.y < 0.0 ? -1.0 : 1.0, nb.z < 0.0 ? -1.0 : 1.0 );',
  'vec3 q = p / chiFabric.x, qx = dFdx( p ) / chiFabric.x, qy = dFdy( p ) / chiFabric.x;',
  'vec3 wv = chiWeave( vec2( q.x * sn.z, q.y ), vec2( qx.x, qy.x ) * sn.z, vec2( qx.y, qy.y ), chiFabricWear.y ) * wp.x',
  '+ chiWeave( vec2( q.z * sn.x, q.y ), vec2( qx.z, qy.z ) * sn.x, vec2( qx.y, qy.y ), chiFabricWear.y ) * wp.y',
  '+ chiWeave( vec2( q.x, q.z * sn.y ), vec2( qx.x, qy.x ), vec2( qx.z, qy.z ) * sn.y, chiFabricWear.y ) * wp.z;',
  'chiFabricDH = wv.yz * chiFabric.y * chiFabric.x * chiFabricWear.z;',
  'float twill = sin( 6.2831853 * ws ) * bs + 0.35 * sin( 12.566371 * ws + 1.3 ) * b2;',
  'return vec3( mix( plain, twill * 0.75, twl ), mix( plainS, twillS * 0.75, twl ) * dws + ( 1.0 - twl ) * plainD * dwd );',
  'chiFabric.y * ${WEAVE.tint.toFixed(3)} * weave',
  'float rad = max( length( p.xz ), 0.05 * upm ); vec2 ru = vec2( atan( p.x, p.z ) * rad, p.y ); if ( an.y > 0.75 ) ru = p.xz;',
  'vec3 chiArm = vec3( abs( p.x ) - chiFinArm.x + ${LAY.lean.toFixed(2)} * max( p.y - chiFinArm.y, 0.0 ), p.y - chiFinArm.y, p.z - chiFinArm.z );',
  'if ( chiFinArm.w > 0.5 && chiArm.x > 0.0 && chiArmR < ${LAY.armReach.toFixed(2)} * upm ) rp = vec2( atan( chiArm.z, chiArm.y ) * max( chiArmR, 0.02 * upm ), abs( p.x ) );',
  'if ( chiFinLay[ 0 ].w > 0.5 ) { vec3 m = vec3( abs( p.x ), p.y, p.z ); rp = vec2( dot( m, chiFinLay[ 0 ].xyz ), dot( m, chiFinLay[ 1 ].xyz ) ); }',
  'vec2 q = rp / max( chiFinPat.y, 1e-4 );',
  'vec2 up = axis > 1.5 ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 );',
  'float dome = max( 1.0 - br * br * 10.0, 0.0 );',
  'float sky = smoothstep( -0.3, 0.8, dot( bo, up ) * 3.16 ) * sqrt( dome );',
  'float glint = mix( ${JET.glint_mean.toFixed(3)}, smoothstep( 0.085, 0.035, length( bo - up * 0.14 ) ), fadeG );',
  'float shade = smoothstep( 0.44, 0.3, length( bo + up * 0.1 ) ) * ( 1.0 - bead );',
  'vec3 drawn = mix( ground * ( 1.0 - ${JET.shadow.toFixed(2)} * shade ), col + ${JET.sky.toFixed(2)} * sky + ${JET.glint.toFixed(2)} * glint, bead );',
  'chiFabricH += dome * 0.0008 * fadeJ;',
]) assert(squash(SRC).includes(squash(s)), `fabric.js no longer reads: ${s}`);

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const band = (w) => 1 - smooth(F.FILTER.full, F.FILTER.zero, w);
const fract = (x) => x - Math.floor(x);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const TAU = 2 * Math.PI;

// dev before round 11 (37eb53c3 .. 22ecc4c5), frozen: pitch, a relief 0.0004 (bind units) a unit of
// weave, its colour share 0.07, drawn once on the blended coordinate mix( p.x, p.z, side ).
const BEFORE = { wool: .0024, cotton_twill: .003, linen: .0018, silk: .0007, neck_silk: .0009 };
const CLOTH = { wool: F.CLOTHS.wool, cotton_twill: F.CLOTHS.cotton_twill, linen: F.CLOTHS.linen, silk: F.SILK, neck_silk: F.NECK_SILK };
const OLD = { relief: (pitch) => .0004 / pitch, tint: .07 };   // relief as a share of pitch, for one formula
const NEW = { relief: (cloth) => F.reliefOf(cloth), tint: F.WEAVE.tint };

// ---- 1. the weave at the review's coat view ---------------------------------------------------
// the sheet's coat view: 1.25 m from the figure's axis, the coat front ~0.14 m nearer; 22 degrees
const VIEW = { dist: 1.11, fov: 22 };
const mmPx = (h) => 2 * VIEW.dist * Math.tan(VIEW.fov * Math.PI / 360) / h * 1000;
console.log(`1. the weave at the materials sheet's coat view (${VIEW.dist} m, ${VIEW.fov} deg), face on: wale period, pixels a cycle at 1x (1000 high) and 2x, weight, colour share and relief tilt, before -> after`);
for (const [name, cloth] of Object.entries(CLOTH)) {
  const row = { cloth: name };
  for (const [when, pitch, rel, tint] of [['before', BEFORE[name], OLD.relief(BEFORE[name]), OLD.tint], ['after', cloth.pitch_m, NEW.relief(cloth), NEW.tint]]) {
    const wale = pitch / Math.SQRT2 * 1000, mix = cloth.twill ? .75 : .5;
    // the fundamental's tilt: 2 pi A / period, A = weave * relief * pitch (times the twill's 0.75 or a diagonal's 0.5)
    const tilt = cloth.weave * mix * rel * TAU * Math.SQRT2;
    const at = Object.fromEntries([['x1', 1000], ['x2', 2000]].map(([k, h]) => {
      const fs = mmPx(h) / wale, w = band(fs);
      return [k, { px: +(1 / fs).toFixed(2), weight: +w.toFixed(3), colour_pct: +(100 * cloth.weave * tint * mix * w).toFixed(2), tilt_rad: +(tilt * w).toFixed(3) }];
    }));
    row[when] = { wale_mm: +wale.toFixed(2), full_tilt_rad: +tilt.toFixed(3), ...at };
  }
  out.weave.push(row);
  const f = (r) => `${r.wale_mm} mm; 1x ${r.x1.px} px w${r.x1.weight} ${r.x1.colour_pct}% ${r.x1.tilt_rad} rad; 2x ${r.x2.px} px w${r.x2.weight} ${r.x2.colour_pct}% ${r.x2.tilt_rad} rad`;
  console.log(`   ${name.padEnd(12)} ${f(row.before)}\n   ${''.padEnd(12)} -> ${f(row.after)}`);
}
{
  const w = out.weave.find((r) => r.cloth === 'wool'), c = out.weave.find((r) => r.cloth === 'cotton_twill');
  assert(w.before.x1.weight > 0.5 && w.before.full_tilt_rad > 0.8, 'before: the wool\'s wale was drawn at 1x, steep');
  assert.equal(w.after.x1.weight, 0, 'after: at 1x the wool\'s wale is under the filter (finer than 2.5 pixels a cycle)');
  for (const r of out.weave) assert(r.after.full_tilt_rad <= 0.15 && r.after.full_tilt_rad < r.before.full_tilt_rad / 4, `${r.cloth}: the relief tips the normal under 0.15 rad (was ${r.before.full_tilt_rad})`);
  assert(c.after.wale_mm <= 1.0 && w.after.wale_mm <= 0.75, 'a drill\'s wale a millimetre, a worsted\'s under');
}

// ---- 2. the picture, and its smaller copies -----------------------------------------------------
const SUN = norm([Math.sin(35 * Math.PI / 180) * 5, 5.2 - 0.9, Math.cos(35 * Math.PI / 180) * 5]);
const ELL = { a: 0.17, b: 0.12 };
/** One weave sample: colour factor k and relief slope a pixel dH, from quad-shared phase rates. */
function weaveOld(cloth, pitch, p, n, dp) {
  const an = n.map(Math.abs), side = smooth(-0.2, 0.2, an[0] - an[2]);
  const u = (q) => [q[0] + (q[2] - q[0]) * side, q[1]];
  // the shader's t = uv / pitch, its derivatives across the quad (dp: dFdx( uv ), dFdy( uv ) as given)
  const t = u(p).map((v) => v / pitch), dt = dp.uv.map((d) => d.map((v) => v / pitch));
  return weaveCore(t, dt[0], dt[1], cloth.twill);
}
function weaveCore(t, dtx, dty, twl) {
  const ws = t[0] + t[1], wd = t[0] - t[1];
  const dws = [dtx[0] + dty[0], dtx[1] + dty[1]], dwd = [dtx[0] - dty[0], dtx[1] - dty[1]];
  const fs = Math.hypot(...dws), fd = Math.hypot(...dwd);
  const bs = band(fs), b2 = band(2 * fs), bd = band(fd);
  const twill = Math.sin(TAU * ws) * bs + 0.35 * Math.sin(2 * TAU * ws + 1.3) * b2;
  const plain = 0.5 * (Math.cos(TAU * wd) * bd - Math.cos(TAU * ws) * bs);
  const twillS = TAU * Math.cos(TAU * ws) * bs + 4.3982297 * Math.cos(2 * TAU * ws + 1.3) * b2;
  const plainS = Math.PI * Math.sin(TAU * ws) * bs, plainD = -Math.PI * Math.sin(TAU * wd) * bd;
  const sS = plainS + (twillS * 0.75 - plainS) * twl, sD = (1 - twl) * plainD;
  return { weave: plain + (twill * 0.75 - plain) * twl, dh: [sS * dws[0] + sD * dwd[0], sS * dws[1] + sD * dwd[1]] };
}
function weaveNew(cloth, p, n, dpx, dpy) {
  const an = n.map(Math.abs), side = smooth(-0.2, 0.2, an[0] - an[2]), top = smooth(0.65, 0.85, an[1]);
  const wp = [(1 - side) * (1 - top), side * (1 - top), top], sn = n.map((v) => (v < 0 ? -1 : 1));
  const P = cloth.pitch_m, q = p.map((v) => v / P), qx = dpx.map((v) => v / P), qy = dpy.map((v) => v / P);
  const A = weaveCore([q[0] * sn[2], q[1]], [qx[0] * sn[2], qy[0] * sn[2]], [qx[1], qy[1]], cloth.twill);
  const B = weaveCore([q[2] * sn[0], q[1]], [qx[2] * sn[0], qy[2] * sn[0]], [qx[1], qy[1]], cloth.twill);
  const C = weaveCore([q[0], q[2] * sn[1]], [qx[0], qy[0]], [qx[2] * sn[1], qy[2] * sn[1]], cloth.twill);
  return { weave: A.weave * wp[0] + B.weave * wp[1] + C.weave * wp[2], dh: [0, 1].map((k) => A.dh[k] * wp[0] + B.dh[k] * wp[1] + C.dh[k] * wp[2]) };
}
/** Shade the coat at H pixels high (a crop W x R round the middle): luminance with and without the weave. */
function picture(name, H, when) {
  const cloth = CLOTH[name], W = Math.round(0.8 * H), R = Math.round(0.36 * H);
  const yaw = 16 * Math.PI / 180, D = 1.25, cam = [Math.sin(yaw) * D, 0.075, Math.cos(yaw) * D];
  const fwd = norm(cam.map((v) => -v)), right = norm(cross(fwd, [0, 1, 0])), upv = cross(right, fwd);
  const k = Math.tan(VIEW.fov * Math.PI / 360) * 2 / H;
  const G = new Array(W * R);
  for (let j = 0; j < R; j++) for (let i = 0; i < W; i++) {
    const sx = (i + 0.5 - W / 2) * k, sy = (R / 2 - j - 0.5) * k;
    const d = norm([0, 1, 2].map((c) => fwd[c] + right[c] * sx + upv[c] * sy));
    // ray against x^2/a^2 + z^2/b^2 = 1
    const qa = d[0] ** 2 / ELL.a ** 2 + d[2] ** 2 / ELL.b ** 2, qb = 2 * (cam[0] * d[0] / ELL.a ** 2 + cam[2] * d[2] / ELL.b ** 2), qc = cam[0] ** 2 / ELL.a ** 2 + cam[2] ** 2 / ELL.b ** 2 - 1;
    const disc = qb * qb - 4 * qa * qc;
    if (disc < 0) { G[j * W + i] = null; continue; }
    const s = (-qb - Math.sqrt(disc)) / (2 * qa), P = cam.map((v, c) => v + d[c] * s);
    G[j * W + i] = { P, p: [P[0], P[1] + 0.45, P[2]], n: norm([P[0] / ELL.a ** 2, 0, P[2] / ELL.b ** 2]) };
  }
  const Y = new Float64Array(W * R), Y0 = new Float64Array(W * R), mask = new Uint8Array(W * R);
  for (let j = 0; j < R; j += 2) for (let i = 0; i < W; i += 2) {
    const o = j * W + i, quad = [o, o + 1, o + W, o + W + 1];
    if (quad.some((x) => !G[x])) continue;
    const g0 = G[o], gx = G[o + 1], gy = G[o + W];
    const sxv = gx.P.map((v, c) => v - g0.P[c]), syv = gy.P.map((v, c) => v - g0.P[c]);
    const dpx = gx.p.map((v, c) => v - g0.p[c]), dpy = gy.p.map((v, c) => v - g0.p[c]);
    // the old coordinate's rates across the quad (dFdx( uv ), dFdy( uv ) of the blended coordinate)
    const uvOf = (g) => { const an = g.n.map(Math.abs), side = smooth(-0.2, 0.2, an[0] - an[2]); return [g.p[0] + (g.p[2] - g.p[0]) * side, g.p[1]]; };
    const u0 = uvOf(g0), ux = uvOf(gx), uy = uvOf(gy);
    const duv = [[ux[0] - u0[0], uy[0] - u0[0]], [ux[1] - u0[1], uy[1] - u0[1]]];
    for (const x of quad) {
      const g = G[x];
      const w = when === 'before' ? weaveOld(cloth, BEFORE[name], g.p, g.n, { uv: duv }) : weaveNew(cloth, g.p, g.n, dpx, dpy);
      const A = cloth.weave * (when === 'before' ? OLD.relief(BEFORE[name]) * BEFORE[name] : NEW.relief(cloth) * cloth.pitch_m);
      const dH = w.dh.map((v) => v * A);
      const r1 = cross(syv, g.n), r2 = cross(g.n, sxv), det = dot(sxv, r1);
      const grad = r1.map((v, c) => Math.sign(det) * (dH[0] * v + dH[1] * r2[c]));
      const nn = norm(g.n.map((v, c) => Math.abs(det) * v - grad[c]));
      const tint = when === 'before' ? OLD.tint : NEW.tint;
      const light = (nrm) => 0.35 + 0.9 * Math.max(dot(nrm, SUN), 0);
      Y[x] = 0.2 * (1 + cloth.weave * tint * w.weave) * light(nn);
      Y0[x] = 0.2 * light(g.n);
      mask[x] = 1;
    }
  }
  return { W, R, Y, Y0, mask };
}
/** Make a picture smaller by s: bilinear (a canvas's drawImage) or a box average. */
function shrink(img, s, how) {
  const { W, R } = img, w = Math.floor(W * s), r = Math.floor(R * s);
  const res = { W: w, R: r, Y: new Float64Array(w * r), Y0: new Float64Array(w * r), mask: new Uint8Array(w * r) };
  for (let j = 0; j < r; j++) for (let i = 0; i < w; i++) {
    let ok = true, a = 0, b = 0, n = 0;
    const take = (x, y, wt) => { const o = y * W + x; if (!img.mask[o]) { ok = false; return; } a += img.Y[o] * wt; b += img.Y0[o] * wt; n += wt; };
    if (how === 'bilinear') {
      const fx = (i + 0.5) / s - 0.5, fy = (j + 0.5) / s - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
      if (x0 < 0 || y0 < 0 || x0 + 1 >= W || y0 + 1 >= R) continue;
      take(x0, y0, (1 - ax) * (1 - ay)); take(x0 + 1, y0, ax * (1 - ay)); take(x0, y0 + 1, (1 - ax) * ay); take(x0 + 1, y0 + 1, ax * ay);
    } else {
      const xa = Math.floor(i / s), xb = Math.ceil((i + 1) / s), ya = Math.floor(j / s), yb = Math.ceil((j + 1) / s);
      for (let y = ya; y < Math.min(yb, R); y++) for (let x = xa; x < Math.min(xb, W); x++) take(x, y, 1);
    }
    if (!ok || !n) continue;
    const o = j * w + i; res.Y[o] = a / n; res.Y0[o] = b / n; res.mask[o] = 1;
  }
  return res;
}
/** Fine lines: RMS of the weave's share at full size. Bands: RMS of the difference low-passed over a 9-pixel box. */
function contrast(img, lowpass) {
  const { W, R, Y, Y0, mask } = img, K = lowpass ? 4 : 0;
  let s = 0, n = 0, m = 0;
  for (let j = K; j < R - K; j++) for (let i = K; i < W - K; i++) {
    let d = 0, c = 0, all = true;
    for (let y = -K; y <= K && all; y++) for (let x = -K; x <= K; x++) { const o = (j + y) * W + i + x; if (!mask[o]) { all = false; break; } d += Y[o] - Y0[o]; c++; }
    if (!all) continue;
    d /= c; s += d * d; m += Y0[j * W + i]; n++;
  }
  return n ? Math.sqrt(s / n) / (m / n) : 0;
}
console.log('\n2. the coat (an upright elliptic cylinder 0.34 x 0.24 m) at the coat view, under the sheet\'s sun: the weave\'s lines at full size, and the false bands (wavelengths over 9 pixels) once made smaller, % of the mean, before -> after');
const COPIES = [['1x', 1000, 960 / 1600, 'the review\'s 960-pixel preview of a 1600-wide shot'], ['1x', 1000, 900 / 1600, 'a Mac montage cell (900 of 1600)'], ['2x', 2000, 900 / 3200, 'a Mac montage cell (900 of 3200, 2x)']];
for (const name of ['wool', 'cotton_twill', 'silk']) {
  const pics = {};
  for (const when of ['before', 'after']) for (const [tag, H] of [['1x', 1000], ['2x', 2000]]) pics[`${when}${tag}`] = picture(name, H, when);
  const row = { cloth: name, lines: {}, bands: {} };
  for (const tag of ['1x', '2x']) row.lines[tag] = { before: +(100 * contrast(pics[`before${tag}`], false)).toFixed(2), after: +(100 * contrast(pics[`after${tag}`], false)).toFixed(2) };
  for (const [tag, , s, what] of COPIES) for (const how of ['bilinear', 'box']) {
    const k = `${what}, ${how}`;
    row.bands[k] = { before: +(100 * contrast(shrink(pics[`before${tag}`], s, how), true)).toFixed(2), after: +(100 * contrast(shrink(pics[`after${tag}`], s, how), true)).toFixed(2) };
  }
  out.picture.push(row);
  console.log(`   ${name}: lines at full size 1x ${row.lines['1x'].before} -> ${row.lines['1x'].after}%, 2x ${row.lines['2x'].before} -> ${row.lines['2x'].after}%`);
  for (const [k, v] of Object.entries(row.bands)) console.log(`      bands in ${k}: ${v.before} -> ${v.after}%`);
}
{
  const worstBefore = Math.max(...out.picture.flatMap((r) => Object.values(r.bands).map((v) => v.before)));
  const worstAfter = Math.max(...out.picture.flatMap((r) => Object.values(r.bands).map((v) => v.after)));
  out.picture_worst = { bands_before_pct: worstBefore, bands_after_pct: worstAfter };
  console.log(`   worst false bands in any smaller copy: ${worstBefore}% -> ${worstAfter}%`);
  assert(worstAfter < 0.5, `the weave leaves under half a percent of false bands in any smaller copy (${worstAfter}%)`);
  assert(worstAfter < worstBefore / 4, 'and under a quarter of what it was');
  for (const r of out.picture) assert(r.lines['1x'].after <= r.lines['1x'].before, `${r.cloth}: no stronger lines at 1x`);
}

// ---- 3. flanks: the old blended coordinate's crowding; the new planes' gratings ---------------
globalThis.self = globalThis;
globalThis.ProgressEvent = class extends Event { constructor(t, i = {}) { super(t); Object.assign(this, i); } };
await MeshoptDecoder.ready;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register((parser) => ({ name: 'GEOMETRY_ONLY', loadMaterial(i) { const m = new T.MeshStandardMaterial(); m.name = parser.json.materials[i].name ?? ''; return Promise.resolve(m); } }));
async function load(asset) {
  const raw = await fs.readFile(new URL(`assets/humans/web/${asset}.lod0.glb`, here));
  const g = await loader.parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '');
  g.scene.updateMatrixWorld(true);
  const meshes = []; g.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  return meshes;
}
/** Triangles of a mesh in its own (attribute) units: corners, area, normal, and the per-vertex normals. */
function tris(mesh) {
  const pos = mesh.geometry.attributes.position, nrm = mesh.geometry.attributes.normal, idx = mesh.geometry.index.array, outT = [];
  const V = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)], N = (i) => [nrm.getX(i), nrm.getY(i), nrm.getZ(i)];
  for (let t = 0; t < idx.length; t += 3) {
    const ids = [idx[t], idx[t + 1], idx[t + 2]], v = ids.map(V), e1 = v[1].map((x, c) => x - v[0][c]), e2 = v[2].map((x, c) => x - v[0][c]);
    const n = cross(e1, e2), ar = Math.hypot(...n) / 2; if (ar < 1e-10) continue;
    outT.push({ ids, v, e1, e2, area: ar, n: norm(n), vn: norm(ids.map(N).reduce((a, b) => a.map((x, c) => x + b[c]), [0, 0, 0])) });
  }
  return outT;
}
/** A scalar's gradient in a triangle's plane, from its corner values. */
function gradIn(t, f) {
  const f0 = f(t.v[0], t), u1 = f(t.v[1], t) - f0, u2 = f(t.v[2], t) - f0;
  const d11 = dot(t.e1, t.e1), d12 = dot(t.e1, t.e2), d22 = dot(t.e2, t.e2), det = d11 * d22 - d12 * d12;
  if (Math.abs(det) < 1e-16) return null;
  const ga = (u1 * d22 - u2 * d12) / det, gb = (u2 * d11 - u1 * d12) / det;
  return t.e1.map((x, c) => x * ga + t.e2[c] * gb);
}
{
  const john = await load('glessner_john_j_1904');
  const body = john.find((m) => /frock_coat_body/.test(m.name));
  let area = 0, crowd = 0, worst = 0;
  for (const t of tris(body)) {
    // the old blended coordinate's twill phase (u + y) / pitch, its rate over the face-on rate sqrt( 2 ) / pitch,
    // with the blend taken from each corner's own normal (as the varying interpolates it)
    const nrm = body.geometry.attributes.normal;
    const old = (v, tr) => { const i = tr.ids[tr.v.indexOf(v)], an = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)].map(Math.abs); if (an[1] > 0.75) return NaN; const side = smooth(-0.2, 0.2, an[0] - an[2]); return v[0] + (v[2] - v[0]) * side + v[1]; };
    const g = gradIn(t, old); if (!g || g.some(Number.isNaN)) continue;
    const ratio = Math.hypot(...g) / Math.SQRT2;
    area += t.area; worst = Math.max(worst, ratio); if (ratio > 1.25) crowd += t.area;
  }
  out.flanks.before = { crowded_area_share: +(crowd / area).toFixed(3), worst_rate_ratio: +worst.toFixed(2) };
  // after: on any face two planes share (both weights >= 0.1), their gratings in the face differ by at least
  // this share of either's rate (a beat no slower than that share of the wale)
  let least = Infinity;
  for (let a = 0; a < 180; a += 3) for (let b = -87; b <= 87; b += 3) {
    const n = [Math.cos(b * Math.PI / 180) * Math.sin(a * 2 * Math.PI / 180), Math.sin(b * Math.PI / 180), Math.cos(b * Math.PI / 180) * Math.cos(a * 2 * Math.PI / 180)];
    const an = n.map(Math.abs), side = smooth(-0.2, 0.2, an[0] - an[2]), top = smooth(0.65, 0.85, an[1]);
    const wp = [(1 - side) * (1 - top), side * (1 - top), top], sn = n.map((v) => (v < 0 ? -1 : 1));
    const gr = [[sn[2], 1, 0], [0, 1, sn[0]], [1, 0, sn[1]]].map((g) => { const d = dot(g, n); return g.map((x, c) => x - n[c] * d); });
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) if (wp[i] >= 0.1 && wp[j] >= 0.1) {
      const d = Math.hypot(...gr[i].map((x, c) => x - gr[j][c])) / Math.max(Math.hypot(...gr[i]), Math.hypot(...gr[j]));
      least = Math.min(least, d);
    }
  }
  out.flanks.after = { least_grating_difference: +least.toFixed(3) };
  console.log(`\n3. flanks (John's frock coat body): before, the blended coordinate crowds the wale over 1.25x its face-on rate on ${(100 * out.flanks.before.crowded_area_share).toFixed(1)}% of the coat (at worst ${out.flanks.before.worst_rate_ratio}x), swirled bands fixed to the cloth;`
    + ` after, each plane's own coordinate (never over face-on) and, where two planes blend, their gratings differ by at least ${least.toFixed(2)} of the wale's rate (no slow beat)`);
  assert(out.flanks.before.worst_rate_ratio > 1.5, 'the old coordinate crowded the wale round the flanks');
  assert(least >= 0.5, 'no two planes lay the same grating on a face they share');
}

// ---- 4. which way a pattern lies -----------------------------------------------------------------
// before: ru round the body's upright axis, switched to p.x where the face turns up (an.y > 0.75,
// read per corner from its normal, as the shader reads the interpolated one); after: fabric.js's rp
// (never switched across; a sleeve by armOf, a lapel by lapelLay)
const round = (v) => Math.atan2(v[0], v[2]) * Math.max(Math.hypot(v[0], v[2]), 0.05);
const ruOf = (v, n) => (Math.abs(n[1]) > 0.75 ? v[0] : round(v));
function rpOf(v, n, arm, lay, upm = 1.09) {
  if (lay) return dot([Math.abs(v[0]), v[1], v[2]], lay[0]);
  if (arm) {
    const c = [Math.abs(v[0]) - arm[0] + F.LAY.lean * Math.max(v[1] - arm[1], 0), v[1] - arm[1], v[2] - arm[2]], r = Math.hypot(c[1], c[2]);
    if (c[0] > 0 && r < F.LAY.armReach * upm) return Math.atan2(c[2], c[1]) * Math.max(r, 0.02 * upm);
  }
  return round(v);
}
/** Stripe direction in a triangle (square to the coordinate's gradient, in its plane), or null across a seam or a switch. */
function stripeDir(t, f, normals) {
  const vals = t.v.map((v, k) => f(v, normals(t.ids[k])));
  if (Math.max(...vals) - Math.min(...vals) > 0.03) return null;   // across atan's seam, or a switch inside the triangle
  const g = gradIn(t, (v) => vals[t.v.indexOf(v)]); if (!g || Math.hypot(...g) < 1e-9) return null;
  return norm(cross(t.n, g));
}
/** The share of area where the stripes' coordinate switches inside a triangle (its corners disagree on it), and the jump there, in 12.8 mm repeats. */
function switches(mesh, f, normals, keep = () => true) {
  let area = 0, sw = 0, jump = 0;
  for (const t of tris(mesh)) {
    if (!keep(t)) continue;
    area += t.area;
    const kinds = t.ids.map((i) => Math.abs(normals(i)[1]) > 0.75);
    if (kinds.every((k) => k === kinds[0])) continue;
    const c = t.v.reduce((a, v) => a.map((x, k) => x + v[k] / 3), [0, 0, 0]);
    const d = Math.abs(f(c, [0, 1, 0]) - f(c, [0, 0, 1])) / 0.0128;
    if (d < 1e-6) continue;   // the coordinate is the same either way: no switch
    sw += t.area;
    jump += t.area * Math.min(fract(d), 1 - fract(d));
  }
  return { share: area ? sw / area : 0, jump_repeats: sw ? jump / sw : 0 };
}
function layStats(mesh, f, lengthOf, keep) {
  const nrm = mesh.geometry.attributes.normal, normals = (i) => [nrm.getX(i), nrm.getY(i), nrm.getZ(i)];
  const T = tris(mesh).filter((t) => keep(t)), dirs = T.map((t) => stripeDir(t, f, normals));
  let lost = 0, all = 0; T.forEach((t, k) => { all += t.area; if (!dirs[k]) lost += t.area; });
  let area = 0, along = 0, round = 0;
  T.forEach((t, k) => {
    const d = dirs[k]; if (!d) return;
    const L = lengthOf(t), proj = L.map((x, c) => x - t.n[c] * dot(L, t.n)); if (Math.hypot(...proj) < 0.3) return;
    const cos = Math.abs(dot(d, norm(proj)));
    area += t.area; if (cos > Math.cos(Math.PI / 6)) along += t.area; else if (cos < Math.sin(Math.PI / 6)) round += t.area;
  });
  // facet to facet: across each shared edge, the turn of the stripe's direction (in degrees), area weighted
  const edge = new Map(); T.forEach((t, k) => { for (let e = 0; e < 3; e++) { const a = t.ids[e], b = t.ids[(e + 1) % 3], key = a < b ? `${a}_${b}` : `${b}_${a}`; (edge.get(key) ?? edge.set(key, []).get(key)).push(k); } });
  let turn = 0, tw = 0;
  for (const ks of edge.values()) if (ks.length === 2) {
    const [a, b] = ks.map((k) => dirs[k]); if (!a || !b) continue;
    const w = T[ks[0]].area + T[ks[1]].area;
    // the angle between the two stripes, each measured in its own face (sign free)
    turn += Math.acos(clamp(Math.abs(dot(a, b)), 0, 1)) * 180 / Math.PI * w; tw += w;
  }
  return { along: area ? along / area : 0, round: area ? round / area : 0, facet_turn_deg: tw ? turn / tw : 0, ...switches(mesh, f, normals, keep) };
}
console.log('\n4. which way a pattern lies (before ru round the body; after fabric.js armOf / lapelLay): share of area with stripes along the piece / round it; lapels: the stripes\' turn from facet to facet');
for (const [asset, sleevePiece, lapelPiece] of [['glessner_john_j_1904', /frock_coat_body/, /frock_coat_lapels/], ['glessner_frances_m_1904', /lady_jacket_body/, /lady_jacket_revers/], ['peck_philip_1835', /tailcoat_body|tailcoat$|tailcoat_lod/, /tailcoat_lapels/]]) {
  const meshes = await load(asset);
  const coat = meshes.find((m) => sleevePiece.test(m.name)), lapel = meshes.find((m) => lapelPiece.test(m.name));
  const arm = coat && F.armOf(coat);
  if (coat && arm) {
    const sleeve = (t) => t.v.every((v) => Math.abs(v[0]) > arm[0] + 0.05);
    const L = () => [1, 0, 0];
    const b = layStats(coat, ruOf, L, sleeve), a = layStats(coat, (v, n) => rpOf(v, n, arm, null), L, sleeve);
    const front = (t) => t.v.every((v) => Math.abs(v[0]) < arm[0] - 0.03 && v[2] > 0) && Math.abs(t.n[1]) < 0.35;
    const fb = layStats(coat, ruOf, () => [0, 1, 0], front), fa = layStats(coat, (v, n) => rpOf(v, n, arm, null), () => [0, 1, 0], front);
    // the whole coat body: where its stripes' coordinate switched (collar, shoulders)
    const nrm = coat.geometry.attributes.normal, normals = (i) => [nrm.getX(i), nrm.getY(i), nrm.getZ(i)];
    const swB = switches(coat, ruOf, normals), swA = switches(coat, (v, n) => rpOf(v, n, arm, null), normals);
    out.lay.push({ asset, piece: coat.name, part: 'switch (whole body)', before: swB, after: swA });
    console.log(`   ${asset} coat body: the stripes switch coordinate inside ${(100 * swB.share).toFixed(1)}% of it (a jump of ${swB.jump_repeats.toFixed(2)} repeat) -> ${(100 * swA.share).toFixed(1)}%`);
    assert(swB.share > 0.01 && swB.jump_repeats > 0.1, `${asset}: before, the stripes jumped where faces turn up`);
    assert.equal(swA.share, 0, `${asset}: after, nowhere`);
    out.lay.push({ asset, piece: coat.name, part: 'sleeves', arm: arm.map((v) => +v.toFixed(3)), before: b, after: a }, { asset, piece: coat.name, part: 'front', before: fb, after: fa });
    console.log(`   ${asset} sleeves: along ${(100 * b.along).toFixed(0)}% round ${(100 * b.round).toFixed(0)}% -> along ${(100 * a.along).toFixed(0)}% round ${(100 * a.round).toFixed(0)}%; front: along ${(100 * fb.along).toFixed(0)}% -> ${(100 * fa.along).toFixed(0)}%`);
    assert(a.along >= 0.85 && a.round <= 0.05, `${asset}: a sleeve's stripes run down the arm`);
    assert(b.round > 0.5, `${asset}: before, they ran round it`);
    assert(Math.abs(fa.along - fb.along) < 1e-9, `${asset}: the coat's front is laid as before`);
  }
  if (lapel) {
    const lay = F.lapelLay(lapel.geometry); assert(lay, `${asset}: its lapel has a lay`);
    // the lapel's length: its +x half's longest spread (power iteration), mirrored for the -x half
    const pos = lapel.geometry.attributes.position, P = [];
    for (let i = 0; i < pos.count; i++) if (pos.getX(i) > 0) P.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);
    const c = [0, 1, 2].map((k) => P.reduce((s2, v) => s2 + v[k], 0) / P.length);
    const C = [0, 1, 2].map((a2) => [0, 1, 2].map((b2) => P.reduce((s2, v) => s2 + (v[a2] - c[a2]) * (v[b2] - c[b2]), 0)));
    let Lv = [0.1, 1, 0.1]; for (let k = 0; k < 80; k++) Lv = norm(C.map((r) => dot(r, Lv)));
    if (Lv[1] < 0) Lv = Lv.map((v) => -v);
    const lengthOf = (t) => (t.v[0][0] < 0 ? [-Lv[0], Lv[1], Lv[2]] : Lv);
    // the lapel's face (its front: facing forward, not its thin edges)
    const face = (t) => t.vn[2] > 0.7;
    const b = layStats(lapel, ruOf, lengthOf, face), a = layStats(lapel, (v, n) => rpOf(v, n, null, lay), lengthOf, face);
    out.lay.push({ asset, piece: lapel.name, part: 'lapels', lay: lay.map((r) => r.map((v) => +v.toFixed(3))), before: b, after: a });
    const slant = Math.atan2(lay[0][1], -lay[0][0]) * 180 / Math.PI;
    console.log(`   ${asset} lapel faces: along ${(100 * b.along).toFixed(0)}% round ${(100 * b.round).toFixed(0)}%, facet turn ${b.facet_turn_deg.toFixed(1)} deg, switching inside ${(100 * b.share).toFixed(1)}% -> along ${(100 * a.along).toFixed(0)}% round ${(100 * a.round).toFixed(0)}%, ${a.facet_turn_deg.toFixed(1)} deg, ${(100 * a.share).toFixed(1)}% (stripes ${slant.toFixed(0)} deg off upright, twice the roll line's slant)`);
    assert(a.along >= 0.8, `${asset}: a lapel's stripes run along it`);
    assert(a.facet_turn_deg <= b.facet_turn_deg, `${asset}: the stripes turn no more from facet to facet`);
    assert.equal(a.share, 0, `${asset}: and never switch coordinate on the lapel`);
  }
}
assert(out.lay.some((r) => r.part === 'lapels') && out.lay.some((r) => r.part === 'sleeves'), 'lapels and sleeves measured');

// ---- 5. jet: a bead that stands up -----------------------------------------------------------------
{
  const J = F.JET, N = 96, base = [0.30, 0.20, 0.33], col = [0.002, 0.002, 0.003];
  const Lb = norm([0.3, 0.75, 0.6]);   // the sun in the band's frame: across, up, out of the cloth
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const lstar = (Y) => (Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : Y * 24389 / 27);
  const cellMm = J.pitch_m * 1000;
  // one cell's samples: colour and height (mm), before and after, at full detail
  const draw = (when) => {
    const C = [], Hh = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const bo = [(i + 0.5) / N - 0.5, (j + 0.5) / N - 0.5], br = Math.hypot(...bo);   // j up
      const bead = smooth(0.38, 0.24, br);
      if (when === 'before') { C.push(base.map((v, k) => v * 0.6 + (col[k] - v * 0.6) * bead)); Hh.push(bead * 0.8); continue; }
      const dome = Math.max(1 - br * br * 10, 0), sky = smooth(-0.3, 0.8, bo[1] * 3.16) * Math.sqrt(dome);
      const glint = smooth(0.085, 0.035, Math.hypot(bo[0], bo[1] - 0.14)), shade = smooth(0.44, 0.3, Math.hypot(bo[0], bo[1] + 0.1)) * (1 - bead);
      const ground = base.map((v) => v * J.ground);
      C.push(ground.map((g, k) => g * (1 - J.shadow * shade) + (col[k] + J.sky * sky + J.glint * glint - g * (1 - J.shadow * shade)) * bead));
      Hh.push(dome * 0.8);
    }
    // lit: the height's slope tips the normal (finite differences over the cell, mm over mm)
    const Y = new Float64Array(N * N), h = cellMm / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const at = (x, y) => Hh[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
      const n = norm([-(at(i + 1, j) - at(i - 1, j)) / (2 * h), -(at(i, j + 1) - at(i, j - 1)) / (2 * h), 1]);
      Y[j * N + i] = lstar(lum(C[j * N + i]) * (0.35 + 0.9 * Math.max(dot(n, Lb), 0)));
    }
    return Y;
  };
  const stats = (Y) => {
    let up = 0, nu = 0, lo = 0, nl = 0, ab = 0, na = 0, be = 0, nb = 0, g = 0, ng = 0, all = 0, nall = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N - 0.5, y = (j + 0.5) / N - 0.5, r = Math.hypot(x, y), v = Y[j * N + i];
      if (r < 0.24) { all += v; nall++; } 
      if (r < 0.24) { if (y > 0.04) { up += v; nu++; } else if (y < -0.04) { lo += v; nl++; } }
      else if (r > 0.33 && r < 0.43 && Math.abs(x) < 0.12) { if (y > 0) { ab += v; na++; } else { be += v; nb++; } }
      if (r > 0.45) { g += v; ng++; }
    }
    return { bead_upper_minus_lower_L: +(up / nu - lo / nl).toFixed(2), cloth_below_minus_above_L: +(be / nb - ab / na).toFixed(2), bead_upper_L: +(up / nu).toFixed(1), bead_L: +(all / nall).toFixed(1), cloth_L: +(g / ng).toFixed(1) };
  };
  out.jet.before = stats(draw('before')); out.jet.after = stats(draw('after'));
  // the means the parts fade to (over the bead for sky and glint, over the cloth for the shadow)
  let sky = 0, glint = 0, nbd = 0, shade = 0, ncl = 0, cover = 0;
  const M = 400;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const bo = [(i + 0.5) / M - 0.5, (j + 0.5) / M - 0.5], br = Math.hypot(...bo), bead = smooth(0.38, 0.24, br);
    const dome = Math.max(1 - br * br * 10, 0);
    cover += bead;
    sky += bead * smooth(-0.3, 0.8, bo[1] * 3.16) * Math.sqrt(dome); glint += bead * smooth(0.085, 0.035, Math.hypot(bo[0], bo[1] - 0.14)); nbd += bead;
    shade += (1 - bead) * smooth(0.44, 0.3, Math.hypot(bo[0], bo[1] + 0.1)); ncl += 1 - bead;
  }
  out.jet.means = { cover: +(cover / M / M).toFixed(3), sky: +(sky / nbd).toFixed(3), glint: +(glint / nbd).toFixed(3), shade: +(shade / ncl).toFixed(3) };
  console.log(`\n5. jet (a bead's cell drawn finely, the sun above and in front): bead's upper half minus lower ${out.jet.before.bead_upper_minus_lower_L} -> ${out.jet.after.bead_upper_minus_lower_L} L*, the cloth just under it minus just over it ${out.jet.before.cloth_below_minus_above_L} -> ${out.jet.after.cloth_below_minus_above_L} L*;`
    + ` its upper half ${out.jet.before.bead_upper_L} -> ${out.jet.after.bead_upper_L} L*, the whole bead ${out.jet.before.bead_L} -> ${out.jet.after.bead_L} L*, on cloth of ${out.jet.before.cloth_L} -> ${out.jet.after.cloth_L}; fade means ${JSON.stringify(out.jet.means)}`);
  assert(out.jet.after.bead_L < out.jet.after.cloth_L - 10, 'still a black bead: darker than its cloth');
  assert(out.jet.after.bead_upper_minus_lower_L >= 8, 'a bead is lighter in its upper half (the sky in it, its crown lit)');
  assert(out.jet.after.cloth_below_minus_above_L <= -3, 'and darkens the cloth just under it (its shadow): raised, not a hole');
  assert(Math.abs(out.jet.means.cover - J.cover) < 0.02 && Math.abs(out.jet.means.sky - J.sky_mean) < 0.02
    && Math.abs(out.jet.means.glint - J.glint_mean) < 0.01 && Math.abs(out.jet.means.shade - J.shade_mean) < 0.02, `JET's means are its parts' means (${JSON.stringify(out.jet.means)})`);
}

if (jsonOut) { await fs.writeFile(jsonOut, JSON.stringify(out, null, 1)); console.log(`wrote ${jsonOut}`); }
console.log('\nNode evidence only; no GPU, device or browser picture.\nPASS test_fabric_weave_lay');
