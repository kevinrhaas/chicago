// SPDX-License-Identifier: GPL-3.0-or-later
// T-4328 (People H43): each person's clothes take the weather by cloth, work and time out of doors
// (renderers/web/js/garment-weather.js). A deterministic Node replay, no GPU:
//  - a worker and a passerby through dry, rain and recovery, at 30, 60 and 120 Hz and in one step
//    a phase, give the same numbers, and nothing changes by more than a sliver a frame (no popping),
//    on the state and on what the shader port draws at 3 m-sized and 10 m-sized surface samples;
//  - the rain never wets anyone indoors: settled in a room in a downpour they are dry, and going in
//    from the rain they only dry;
//  - cloths stay told apart wet (wool, cotton, linen, silk, felt, straw, leather) and dry in their
//    own order; work sets mud, dust and wear; mud outlasts the damp;
//  - 400 people's stains are not the same stains (seeded placement, pairwise correlation);
//  - the shader step takes the place of the town's one wet in a garment's program only, keyed by
//    its chain, with no texture; humans.js and weather-view.js call it; a garment is the figure's
//    own material, kept over its levels.
// What it cannot show is the look in motion on a device: that needs filmed views at 3 and 10 m.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const threeURL = process.env.C4D_THREE_MODULE
  ? pathToFileURL(process.env.C4D_THREE_MODULE).href
  : new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
const { register } = await import('node:module');
register('data:text/javascript,' + encodeURIComponent(`
  import { readFile } from 'node:fs/promises';
  export async function resolve(s,c,n) {
    if(s==='three') return {url:${JSON.stringify(threeURL)},shortCircuit:true};
    return n(s,c);
  }
  export async function load(u,c,n) {
    if(u.startsWith('file:')&&u.endsWith('.js'))
      return {format:'module',source:await readFile(new URL(u),'utf8'),shortCircuit:true};
    return n(u,c);
  }
`), import.meta.url);

const THREE = await import(threeURL);
const js = (f) => import(new URL(`../renderers/web/js/${f}`, import.meta.url).href);
const read = (f) => fs.readFileSync(new URL(`../renderers/web/js/${f}`, import.meta.url), 'utf8');
const GW = await js('garment-weather.js');
const { patchFabric } = await js('fabric.js');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const out = [];
const say = (s) => { out.push(s); console.log(s); };

const CLOTHES = ['garment_outer__waistcoat_wool', 'garment_upper__shirt_linen', 'garment_lower__trousers_brown_1835',
  'headwear__derby_felt', 'footwear__closed_leather_shoes'];
const W = (o) => GW.weatherEnv({ precip: 'none', intensity: 0, falling: false, wet: 0, puddles: 0, tempF: 68, windMps: 3, ...o });
const DRY = W({});
const RAIN = W({ precip: 'rain', intensity: .7, falling: true, wet: .865, puddles: .745 });
const DOWNPOUR = W({ precip: 'rain', intensity: 1, falling: true, wet: 1, puddles: 1 });
const after = (k) => W({ wet: .865 * (1 - k), puddles: .745 * (1 - k) }); // the street drying, k 0..1

// ── the classes ─────────────────────────────────────────────────────────────────────────────
{
  const c = (n) => GW.garmentClass(n);
  ok(c('garment_outer__waistcoat_wool').material === 'wool' && c('garment_outer__waistcoat_wool').slot === 'outer', 'waistcoat wool');
  ok(c('garment_upper__shirt_linen').material === 'linen' && c('garment_upper__shirt_linen').slot === 'upper', 'shirt linen');
  ok(c('garment_lower__trousers_brown_1835').slot === 'lower', 'trousers lower');
  ok(c('headwear__derby_felt').material === 'felt' && c('headwear__errand_boater_straw').material === 'straw', 'felt and straw hats');
  ok(c('footwear__closed_leather_shoes').material === 'leather' && c('footwear__moccasins_smoked_1812').slot === 'feet', 'shoes leather');
  for (const n of ['skin', 'hair__makehuman_short04', 'eyes__iris', '', 'headwear__plume_white_1812', 'accessory__belt_leather_1812']) ok(c(n) === null, `${n || '(none)'} is no garment`);
  ok(GW.jobOf({ task: 'shovel_dirt' }) === 'labour' && GW.jobOf({ asset: 'nelson_charles_1904_coachman' }) === 'carter', 'work from task and asset');
  ok(GW.jobOf({}) === 'passerby' && GW.jobOf({ role: 'lady' }) === 'gentry', 'a passerby by default; a lady gentry');
}

// ── a run ───────────────────────────────────────────────────────────────────────────────────
// PHASES: [seconds, env(t in phase 0..1), indoors]
const SCRIPT = [[120, () => DRY], [300, () => RAIN], [600, (k) => after(k)], [300, () => DRY]];
function run({ key, job, hz = 60, indoorsFrom = Infinity, script = SCRIPT, settleIn = DRY, settleIndoors = false, track = null }) {
  let t = 0, inside = settleIndoors;
  const fig = GW.createFigureWeather({ key, job, garments: CLOTHES, where: () => ({ indoors: inside, moving: job === 'labour' ? undefined : 1 }) });
  fig.settle(settleIn);
  const rows = [];
  const snap = () => Object.fromEntries([...fig.garments.values()].map((g) => [g.name, { damp: g.damp, mud: g.mud, dust: g.dust, wear: g.wear }]));
  rows.push({ t, ...snap() });
  let begin = 0;
  for (const [len, envOf] of script) {
    const n = Math.round(len * hz);
    for (let i = 1; i <= n; i++) {
      const k = i / n; t = begin + len * k;
      inside = t > indoorsFrom || settleIndoors;
      fig.step(1 / hz, envOf(k));
      const r = { t, ...snap() };
      rows.push(r);
      track?.(r, fig);
    }
    begin += len;
  }
  return { fig, rows };
}
const at = (rows, t) => rows.reduce((b, r) => (Math.abs(r.t - t) < Math.abs(b.t - t) ? r : b));
const [COAT, SHIRT, TROUSERS, HAT, SHOES] = CLOTHES;

const worker = run({ key: 'p1871_worker_0042', job: 'labour' });
const passer = run({ key: 'p1871_passerby_0907', job: 'passerby' });
// Dry, then rain, then recovering, at the phase ends.
for (const [who, r] of [['worker', worker.rows], ['passerby', passer.rows]]) {
  const dry = at(r, 120), wet = at(r, 420), rec = at(r, 1020), end = at(r, 1320);
  say(`${who}: coat damp ${dry[COAT].damp.toFixed(3)} -> ${wet[COAT].damp.toFixed(3)} -> ${rec[COAT].damp.toFixed(3)} -> ${end[COAT].damp.toFixed(3)}; `
    + `shirt ${wet[SHIRT].damp.toFixed(3)}; trouser mud ${dry[TROUSERS].mud.toFixed(3)} -> ${wet[TROUSERS].mud.toFixed(3)} -> ${end[TROUSERS].mud.toFixed(3)}; `
    + `coat dust ${dry[COAT].dust.toFixed(3)} -> ${wet[COAT].dust.toFixed(3)}; coat wear ${dry[COAT].wear.toFixed(3)}`);
  for (const n of CLOTHES) ok(dry[n].damp === 0, `${who} ${n}: dry before the rain`);
  ok(wet[COAT].damp > .55 && wet[SHIRT].damp < wet[COAT].damp * .45, `${who}: the coat soaks, the shirt under it takes a third`);
  ok(wet[TROUSERS].mud > wet[COAT].mud && wet[SHOES].mud > wet[COAT].mud && wet[COAT].mud > wet[SHIRT].mud, `${who}: mud on hem and boots, little higher up`);
  ok(wet[COAT].dust < dry[COAT].dust * .6, `${who}: the rain washes the dust down`);
  ok(end[COAT].damp < .12 * wet[COAT].damp, `${who}: the coat is nearly dry ${(end[COAT].damp / wet[COAT].damp).toFixed(3)} of its peak`);
  ok(end[TROUSERS].mud > .5 * wet[TROUSERS].mud, `${who}: the trousers' mud outlasts the damp (${(end[TROUSERS].mud / wet[TROUSERS].mud).toFixed(2)} of it left)`);
  // Recovering: what the rain wet (not the street's splash) only dries once it stops.
  let rises = 0;
  for (let i = 1; i < r.length; i++) if (r[i].t > 420) for (const n of [COAT, SHIRT, HAT]) if (r[i][n].damp > r[i - 1][n].damp + 1e-12) rises++;
  ok(rises === 0, `${who}: coat, shirt and hat only dry once the rain stops (${rises} rises)`);
}
{
  const w = worker.rows, p = passer.rows;
  ok(at(w, 120)[COAT].dust > 1.5 * at(p, 120)[COAT].dust, 'the worker is dustier on a dry day');
  ok(at(w, 420)[TROUSERS].mud > 1.5 * at(p, 420)[TROUSERS].mud, 'the worker is muddier in the rain');
  ok(at(w, 120)[COAT].wear > 2 * at(p, 120)[COAT].wear, 'the worker\'s coat is more worn');
  // Arriving into the rain: a worker out all day is wetter than a passerby just out.
  const aw = GW.createFigureWeather({ key: 'a', job: 'labour', garments: CLOTHES }).settle(RAIN).garment(COAT).damp;
  const ap = GW.createFigureWeather({ key: 'a', job: 'passerby', garments: CLOTHES }).settle(RAIN).garment(COAT).damp;
  say(`arriving in the rain: worker coat ${aw.toFixed(3)}, passerby coat ${ap.toFixed(3)}`);
  ok(aw > 1.5 * ap && ap > 0, 'arrival: the worker is wetter than the passerby, and neither is dry');
}

// ── determinism and the clock ───────────────────────────────────────────────────────────────
{
  const a = run({ key: 'p1871_worker_0042', job: 'labour' }).rows, b = worker.rows;
  ok(JSON.stringify(a) === JSON.stringify(b), 'the same run gives the same numbers, to the bit');
  // Constant weather a phase: 30, 60, 120 Hz and one step a phase agree.
  const CONST = [[120, () => DRY], [300, () => RAIN], [600, () => after(.5)], [300, () => DRY]];
  const last = (hz) => { const r = run({ key: 'k9', job: 'labour', hz, script: CONST }).rows; return r[r.length - 1]; };
  const one = (() => {
    const fig = GW.createFigureWeather({ key: 'k9', job: 'labour', garments: CLOTHES }).settle(DRY);
    for (const [len, envOf] of CONST) fig.step(len, envOf(1));
    return fig;
  })();
  let worst = 0;
  for (const hz of [30, 60, 120]) {
    const r = last(hz);
    for (const n of CLOTHES) for (const f of ['damp', 'mud', 'dust']) worst = Math.max(worst, Math.abs(r[n][f] - one.garment(n)[f]));
  }
  say(`30/60/120 Hz and one step a phase: largest difference ${worst.toExponential(2)}`);
  ok(worst < 1e-9, 'the same at any frame rate and in one step');
}

// ── no popping ──────────────────────────────────────────────────────────────────────────────
// Surface samples: a 3 m view resolves the garment's own noise; a 10 m view sees its mean.
const SAMPLES = [];
for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) SAMPLES.push([(i - 3.5) * .08, j / 7, .12]);
const grey = .35;
function drawn(p, taps, q, up) {
  const c = GW.gwCoverFrom(p.state, p.look, taps, q, up);
  let col = grey * (1 - c.wear * .22) + (.3 + .59 + .11) * grey * 1.08 * c.wear * .22;
  col = col + (GW.GW_COLOURS.dust[1] - col) * Math.min(.35, c.dust * .35);
  col *= c.dim;
  const mudG = GW.GW_COLOURS.mudDry[1] + (GW.GW_COLOURS.mudWet[1] - GW.GW_COLOURS.mudDry[1]) * p.look[3];
  return col + (mudG - col) * c.mud * .85;
}
{
  let maxState = 0, max3 = 0, max10 = 0;
  for (const job of ['labour', 'passerby']) {
    let prev = null;
    const taps = SAMPLES.map((q) => GW.gwTaps(GW.figureSeed(`pop-${job}`).offset, q));
    run({ key: `pop-${job}`, job, track: (r, fig) => {
      const now = [...fig.garments.values()].map((g) => {
        const p = GW.garmentParams(g);
        const near = SAMPLES.map((q, i) => drawn(p, taps[i], q, .5));
        return { s: [g.damp, g.mud, g.dust], near, far: near.reduce((a, b) => a + b, 0) / near.length };
      });
      if (prev) now.forEach((x, i) => {
        for (let k = 0; k < 3; k++) maxState = Math.max(maxState, Math.abs(x.s[k] - prev[i].s[k]));
        for (let k = 0; k < x.near.length; k++) max3 = Math.max(max3, Math.abs(x.near[k] - prev[i].near[k]));
        max10 = Math.max(max10, Math.abs(x.far - prev[i].far));
      });
      prev = now;
    } });
  }
  say(`a frame at 60 Hz changes a garment's state by at most ${maxState.toFixed(5)}, a 3 m sample's colour by ${(max3 * 255).toFixed(2)}/255, a 10 m mean by ${(max10 * 255).toFixed(3)}/255`);
  ok(maxState < .005, 'no state jumps a frame');
  ok(max3 * 255 < 2, 'no 3 m sample jumps two 8-bit steps a frame');
  ok(max10 * 255 < .5, 'no 10 m mean jumps half an 8-bit step a frame');
}

// ── indoors ─────────────────────────────────────────────────────────────────────────────────
{
  // Settled in a room in a downpour, and kept there through the storm: never damp.
  const room = run({ key: 'interior_clerk_3', job: 'trade', settleIn: DOWNPOUR, settleIndoors: true,
    script: [[300, () => DOWNPOUR], [300, () => RAIN]] }).rows;
  let wettest = 0;
  for (const r of room) for (const n of CLOTHES) wettest = Math.max(wettest, r[n].damp);
  say(`a clerk in a room through a downpour: the dampest garment ${wettest}`);
  ok(wettest === 0, 'no damp indoors without cause');
  // Going in from the rain at its height: from then on only drying, and dry within the hour's share.
  const goes = run({ key: 'p1871_worker_0042', job: 'labour', indoorsFrom: 420, script: [[120, () => DRY], [300, () => RAIN], [600, () => RAIN]] }).rows;
  let rises = 0;
  for (let i = 1; i < goes.length; i++) if (goes[i].t > 420) for (const n of CLOTHES) if (goes[i][n].damp > goes[i - 1][n].damp + 1e-12) rises++;
  const entry = at(goes, 420), later = at(goes, 1020);
  say(`gone in from the rain: shirt ${entry[SHIRT].damp.toFixed(3)} -> ${later[SHIRT].damp.toFixed(3)}, coat ${entry[COAT].damp.toFixed(3)} -> ${later[COAT].damp.toFixed(3)} in 600 s, while it still rains outside`);
  ok(rises === 0, 'indoors, while it still rains outside, nothing gets wetter');
  ok(later[SHIRT].damp < .05 * entry[SHIRT].damp && later[COAT].damp < .2 * entry[COAT].damp, 'indoors they dry (linen first)');
}

// ── cloths told apart ───────────────────────────────────────────────────────────────────────
{
  const M = GW.GW_MATERIALS, names = Object.keys(M);
  const wet = (m) => [m.rough * (1 - 2 * m.gloss), 1 - m.darken];
  let least = Infinity, pair = '';
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = wet(M[names[i]]), b = wet(M[names[j]]), d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (d < least) { least = d; pair = `${names[i]}/${names[j]}`; }
  }
  say(`wet, the closest two cloths (roughness, shade) are ${pair} at ${least.toFixed(3)}`);
  ok(least >= .05, 'every two cloths stay told apart wet');
  // How long to dry half, outdoors in mild still air after rain.
  const half = (mat) => Math.LN2 * M[mat].out_s / GW.dryRate(DRY);
  const order = names.slice().sort((a, b) => half(a) - half(b));
  say(`half dry (s): ${order.map((n) => `${n} ${half(n).toFixed(0)}`).join(', ')}`);
  ok(half('straw') < half('linen') && half('linen') < half('cotton') && half('cotton') < half('wool') && half('wool') < half('felt'), 'straw, linen, cotton, wool, felt dry in that order');
  // Wet fully, each cloth's shade and smoothness differ, as they did dry.
  const fig = GW.createFigureWeather({ key: 'cloths', job: 'passerby', garments: ['garment_outer__frock_coat_black', 'garment_upper__shirt_linen',
    'garment_lower__plain_dress', 'headwear__errand_boater_straw', 'headwear__silk_top_hat_1904', 'footwear__closed_leather_shoes'] }).settle(DOWNPOUR);
  const looks = new Set([...fig.garments.values()].map((g) => GW.garmentParams(g).look.slice(0, 2).join()));
  ok(looks.size === fig.garments.size, 'each cloth keeps its own wet look');
}

// ── stains are not repeated ─────────────────────────────────────────────────────────────────
{
  const N = 400, grid = [];
  // The front of a garment, foot to head and side to side (in its own height).
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) grid.push([(i - 9.5) * .045, j / 19, .12]);
  const vec = (key, which) => {
    const seed = GW.figureSeed(key).offset;
    return grid.map((q) => { const c = GW.gwCover(which === 'mud' ? [0, 0, .6, 0] : [.45, 0, 0, 0], [.3, .05, .3, .5], seed, q, .3); return which === 'mud' ? c.mud : c.damp; });
  };
  const corr = (a, b) => {
    const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
    let s = 0, sa = 0, sb = 0;
    for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; }
    return s / Math.sqrt(sa * sb || 1);
  };
  const keys = Array.from({ length: N }, (_, i) => `p1871_${String(i).padStart(4, '0')}`);
  const offs = new Set(keys.map((k) => GW.figureSeed(k).offset.map((x) => x.toFixed(6)).join()));
  ok(offs.size === N, 'every person has their own stain offset');
  for (const which of ['mud', 'damp']) {
    // The hem's own gradient is shared by everyone by design; what must differ is where the splashes are.
    const vs = keys.map((k) => vec(k, which));
    const mean = grid.map((_, i) => vs.reduce((s, v) => s + v[i], 0) / N);
    const res = vs.map((v) => v.map((x, i) => x - mean[i]));
    let worst = 0, sum = 0, n = 0;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const r = Math.abs(corr(res[i], res[j])); worst = Math.max(worst, r); sum += r; n++; }
    say(`${which} stains of ${N} people: largest pairwise correlation ${worst.toFixed(3)}, mean ${(sum / n).toFixed(3)}`);
    ok(worst < .8 && sum / n < .2, `${which}: no two people carry the same stains`);
  }
}

// ── the shader step, the wiring ─────────────────────────────────────────────────────────────
{
  const compile = (m, withTownWet) => {
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: withTownWet ? THREE.ShaderLib.standard.fragmentShader.replace('#include <lights_physical_fragment>', '#include <chi_wet_fragment>\n\t#include <lights_physical_fragment>') : THREE.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(shader, null);
    return shader;
  };
  const m = Object.assign(new THREE.MeshStandardMaterial(), { name: 'garment_outer__waistcoat_wool' });
  const u = GW.weatherMaterial(m);
  ok(GW.weatherMaterial(m) === u, 'patched once');
  patchFabric(m);
  ok(m.customProgramCacheKey().includes(GW.GW_PATCH) && m.customProgramCacheKey().includes('chicago-fabric'), 'the program key names both hooks');
  const s1 = compile(m, true);
  ok(!s1.fragmentShader.includes('#include <chi_wet_fragment>') && s1.fragmentShader.includes('uniform vec4 chiGw;'), 'the person\'s wet takes the town\'s place in a garment\'s program');
  ok(s1.fragmentShader.includes('uniform vec4 chiFabric;') && s1.vertexShader.includes('vChiGwP = position;'), 'fabric.js chained over it');
  for (const k of ['chiGw', 'chiGwLook', 'chiGwSeed', 'chiGwBand']) ok(s1.uniforms[k] === u[k], `${k} bound`);
  const s2 = compile(m, false);
  ok(s2.fragmentShader.indexOf('uniform vec4 chiGw;') > 0 && s2.fragmentShader.indexOf('chiGwLook.x * wetC') < s2.fragmentShader.indexOf('#include <lights_physical_fragment>'), 'without the town\'s wet, before the light');
  ok(!/texture2D|sampler2D/.test(s2.fragmentShader.slice(0, s2.fragmentShader.indexOf('void main'))
    .split('uniform vec4 chiGw;')[1] ?? ''), 'no texture read is added');
  ok(GW.garmentWeatherShader(s1, u) === false, 'a second pass adds nothing');
  const body = read('garment-weather.js').split('const GW_FRAGMENT')[1].split('`;')[0];
  ok((body.match(/chiGwNoise\(/g) ?? []).length === 4, 'four noise taps a garment fragment');

  // A figure: its shared garments are cloned for it and kept; skin is left; owned clones are not cloned again.
  GW.resetGarmentWeather();
  const shared = {
    coat: Object.assign(new THREE.MeshStandardMaterial(), { name: 'garment_outer__waistcoat_wool' }),
    hat: Object.assign(new THREE.MeshStandardMaterial(), { name: 'headwear__derby_felt', userData: { chiFinery: { fin: [1, 2, 3, 0] } } }),
    skin: Object.assign(new THREE.MeshStandardMaterial(), { name: 'skin' }),
  };
  const geo = new THREE.BoxGeometry(.4, 1, .3);
  const figure = (key, opts = {}) => {
    const root = new THREE.Group(), own = Object.assign(new THREE.MeshStandardMaterial(), { name: 'garment_lower__trousers_brown_1835' });
    for (const mm of [shared.coat, shared.hat, shared.skin, own]) root.add(new THREE.Mesh(geo, mm));
    const actor = { personId: key, instance: { appearance: { asset_id: 'anonymous_working_driver_1904' } }, state: 'walking', ...opts };
    const looked = [own];
    return { root, looked, actor, fig: GW.weatherGarments(root, looked, actor), own };
  };
  const a = figure('p_a'), b = figure('p_b');
  const mats = (f) => f.root.children.map((o) => o.material);
  ok(mats(a)[0] !== shared.coat && mats(a)[0] !== mats(b)[0] && a.looked.includes(mats(a)[0]), 'a shared coat becomes each figure\'s own, kept with it');
  ok(mats(a)[2] === shared.skin, 'skin is not a garment');
  ok(mats(a)[3] === a.own, 'a figure\'s own clone is not cloned again');
  ok(mats(a)[1].userData.chiFinery === undefined && shared.hat.userData.chiFinery, 'a hat\'s copy drops another figure\'s band, to be banded on its own hat');
  ok(a.fig.job === 'carter' && GW.garmentWeatherCount() === 2, 'two people kept, a driver by their asset');
  const ua = GW.weatherMaterial(mats(a)[0]), ub = GW.weatherMaterial(mats(b)[0]);
  ok(!ua.chiGwSeed.value.equals(ub.chiGwSeed.value), 'their own stain offsets');
  ok(Math.abs(ua.chiGwBand.value.y - 1) < 1e-6, 'the garment\'s height read from its geometry');
  GW.stepGarmentWeather(0, { precip: 'rain', intensity: .7, falling: true, wet: .865, puddles: .745, tempF: 60, windMps: 2 }, { snap: true });
  for (let i = 0; i < 120; i++) GW.stepGarmentWeather(1 / 60, { precip: 'rain', intensity: .7, falling: true, wet: .865, puddles: .745, tempF: 60, windMps: 2 });
  ok(ua.chiGw.value.x > 0 && ua.chiGwLook.value.x === GW.GW_MATERIALS.wool.darken, 'the rain reaches the coat\'s uniforms');
  // A new level of the same person: new clones, the same numbers (kept on the person, not the body).
  const before = ua.chiGw.value.clone();
  const root2 = new THREE.Group(); root2.add(new THREE.Mesh(geo, shared.coat));
  const looked2 = [];
  GW.weatherGarments(root2, looked2, a.actor);
  const u2 = GW.weatherMaterial(root2.children[0].material);
  ok(u2.chiGw.value.equals(before) && GW.garmentWeatherCount() === 2, 'a new level keeps the person\'s weather, with no jump');
  // Indoors in the rain: dry at once when settled there; a person disposed is forgotten.
  const c = figure('p_c', { indoors: true });
  const uc = GW.weatherMaterial(c.root.children[0].material);
  GW.stepGarmentWeather(0, { precip: 'rain', intensity: 1, falling: true, wet: 1, puddles: 1 }, { snap: true });
  ok(uc.chiGw.value.x === 0 && ua.chiGw.value.x > 0, 'in a room in the rain, dry; outside, wet');
  b.actor.disposed = true;
  GW.stepGarmentWeather(1 / 60, null);
  ok(GW.garmentWeatherCount() === 2, 'a disposed person is forgotten');
  let textures = 0;
  for (const f of [a, b, c]) f.root.traverse((o) => { if (o.isMesh && (o.material.map || o.material.normalMap)) textures++; });
  ok(textures === 0, 'no texture added');
  GW.resetGarmentWeather();

  const humans = read('humans.js'), view = read('weather-view.js');
  const iw = humans.indexOf('weatherGarments(scene, looked, this);'), ic = humans.indexOf('clothHuman(scene);', iw);
  ok(iw > 0 && ic > iw && ic - iw < 200, 'humans.js gives each built figure its weather, just before fabric.js clothes it');
  ok(/stepGarmentWeather\(dt, current, \{ snap: clothesSnap \}\)/.test(view), 'weather-view.js steps it once a frame');
}


// ── the crowd: one person's clothes in every tier (T-4328 second pass) ────────────────────────
{
  GW.resetGarmentWeather();
  const rainW = { precip: 'rain', intensity: .7, falling: true, wet: .865, puddles: .745, tempF: 60, windMps: 2 };
  const dryAfter = { precip: 'none', intensity: 0, falling: false, wet: .3, puddles: .1, tempF: 60, windMps: 2 };
  const lin2srgb = (x) => { const c = Math.max(0, Math.min(1, x)); return c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055; };
  const gap = (a, b) => Math.max(...[0, 1, 2].map((i) => Math.abs(lin2srgb(a[i]) - lin2srgb(b[i])))) * 255;
  // A crowd person, as crowd.js holds them: their body's slots, their own coat colour.
  const slots = [
    { material: 'garment_outer__sack_coat_wool', base: [.09, .08, .07] },
    { material: 'garment_lower__trousers_brown_1835', base: [.12, .09, .06] },
    { material: 'footwear__closed_leather_shoes', base: [.03, .025, .02] },
    { material: 'headwear__derby_felt', base: [.05, .04, .04] },
    { material: 'carried_basket', base: [.4, .3, .2] },
  ];
  const own = new Float32Array(12 * 4); own.set([.1, .1, .13, 1], 0); own.set([.5, .4, .3, 2], 16);
  let crowdHere = true;
  const crowd = GW.personWeather('p1871_0042', { token: 'crowd', alive: () => crowdHere, where: () => ({ indoors: false, moving: 1 }), job: 'labour' });
  const cache = {};
  const colours = () => GW.crowdSlotColours(crowd, slots, own, { cloth: .95, cardSlots: 4, width: 12, cache });
  let c0 = colours();
  ok(c0.slots.length === 48 && c0.slots[3] === GW.WEATHERED && c0.slots[7] === GW.WEATHERED && c0.slots[19] === 2 && c0.slots[4 * 4 + 3] === 2, 'every garment slot coloured, a set-down piece left set down');
  ok(colours() === c0 && c0.version === crowd.version, 'a still person\'s colours are cached');
  GW.stepGarmentWeather(0, rainW, { snap: true });
  // The crowd-only person is stepped every CROWD_EVERY frames with the time since: the same numbers.
  const ref = GW.createFigureWeather({ key: 'p1871_0042', job: 'labour', garments: slots.map((s) => s.material), where: () => ({ indoors: false, moving: 1 }) }).settle(GW.weatherEnv(rainW));
  let worstPop = 0, prev = Float32Array.from(colours().slots);
  for (let f = 0; f < 60 * 120; f++) {
    const w = f < 60 * 60 ? rainW : dryAfter;
    GW.stepGarmentWeather(1 / 60, w); ref.step(1 / 60, GW.weatherEnv(w));
    const now = colours().slots;
    for (let k = 0; k < 4; k++) worstPop = Math.max(worstPop, gap(prev.subarray(k * 4, k * 4 + 3), now.subarray(k * 4, k * 4 + 3)));
    prev = Float32Array.from(now);
  }
  let lagDiff = 0;
  for (const [n, g] of ref.garments) { const h = crowd.garment(n); if (h) lagDiff = Math.max(lagDiff, Math.abs(h.damp - g.damp), Math.abs(h.mud - g.mud), Math.abs(h.dust - g.dust)); }
  say(`crowd person stepped every ${GW.CROWD_EVERY} frames vs every frame through 60 s rain and 60 s drying: largest difference ${lagDiff.toExponential(2)}; largest colour change a crowd step ${worstPop.toFixed(2)}/255`);
  ok(lagDiff < .01, 'a crowd person stepped in slices keeps the numbers a frame-by-frame step gives');
  ok(worstPop < 2.5, 'a crowd person\'s colours never jump (no pop)');

  // Handed over to a whole figure: the same state; the figure drawn as the crowd drew them.
  GW.stepGarmentWeather(0, rainW, { snap: true });
  for (let i = 0; i < 600; i++) GW.stepGarmentWeather(1 / 60, rainW);
  const coatCrowd = { ...crowd.garment('garment_outer__sack_coat_wool') };
  const geo = new THREE.BoxGeometry(.4, 1, .3);
  const root = new THREE.Group();
  for (const sl of slots.slice(0, 4)) root.add(new THREE.Mesh(geo, Object.assign(new THREE.MeshStandardMaterial(), { name: sl.material })));
  root.add(new THREE.Mesh(geo, Object.assign(new THREE.MeshStandardMaterial(), { name: 'garment_upper__shirt_linen' })));
  const walker = { id: 'walker:p1871_0042', personId: null, state: 'walking', instance: { appearance: { asset_id: 'anonymous_working_driver_1904' } } };
  ok(GW.weatherKey(walker) === 'p1871_0042' && GW.weatherKey({ id: 'stander:x' }) === 'x' && GW.weatherKey({ personId: 'q', id: 'z' }) === 'q', 'a walker or stander built whole is the crowd\'s person');
  const fig = GW.weatherGarments(root, [], walker);
  ok(fig === crowd && walker.garmentWeather === crowd, 'the whole figure keeps the crowd\'s state, not a fresh day\'s');
  const u = GW.weatherMaterial(root.children[0].material);
  ok(Math.abs(u.chiGw.value.x - coatCrowd.damp) < 1e-9 && Math.abs(u.chiGw.value.z - coatCrowd.mud) < 1e-9, 'the coat\'s uniforms are the crowd\'s numbers at the hand-over');
  const shirt = crowd.garment('garment_upper__shirt_linen');
  ok(shirt && shirt.damp > 0, 'a piece the middle body did not keep starts damp as its fellows are, not dry');
  // What the eye averages over the whole figure's coat at the hand-over vs the middle body's colour.
  const meanShader = (g, rgb) => {
    const st = GW.garmentParams(g), acc = [0, 0, 0]; let n = 0;
    for (let k = 0; k < 6; k++) {
      const seed = GW.figureSeed(`other-${k}`).offset;
      for (let i = 0; i < 12; i++) for (let j = 0; j < 24; j++) {
        const a = i / 12 * 2 * Math.PI, q = [.18 * Math.cos(a), (j + .5) / 24, .14 * Math.sin(a)];
        const c = GW.gwCover(st.state, st.look, seed, q, j === 23 ? .8 : .1);
        let col = [...rgb];
        const lum = (.3 * col[0] + .59 * col[1] + .11 * col[2]) * 1.08; col = col.map((x) => x + (lum - x) * c.wear * .22);
        const d = Math.min(c.dust * .35, .35); col = col.map((x, t) => x + (GW.GW_COLOURS.dust[t] - x) * d);
        col = col.map((x) => x * c.dim);
        const mw = st.look[3], mud = GW.GW_COLOURS.mudDry.map((x, t) => x + (GW.GW_COLOURS.mudWet[t] - x) * mw);
        col = col.map((x, t) => x + (mud[t] - x) * c.mud * .85);
        for (let t = 0; t < 3; t++) acc[t] += col[t]; n++;
      }
    }
    return acc.map((x) => x / n);
  };
  let worstAfter = 0, worstBefore = 0;
  const townWetMid = (rgb, wet) => { const chiW = wet * .3, por = .87; return rgb.map((x) => x * (1 - chiW * (.1 + .32 * por))); };
  for (const [w, wet] of [[rainW, .865], [dryAfter, .3], [null, 0]]) {
    GW.stepGarmentWeather(0, w, { snap: true });
    const cs = GW.crowdSlotColours(crowd, slots, own, { cloth: .95, cardSlots: 4, width: 12, cache: {} }).slots;
    for (let k = 0; k < 4; k++) {
      const g = crowd.garment(slots[k].material), base = k === 0 ? [own[0], own[1], own[2]] : slots[k].base.map((x) => x * .95);
      const whole = meanShader(g, base);
      worstAfter = Math.max(worstAfter, gap(whole, cs.subarray(k * 4, k * 4 + 3)));
      worstBefore = Math.max(worstBefore, gap(whole, townWetMid(base, wet)));
    }
  }
  say(`hand-over at 28 m, whole figure's averaged garment vs the middle body's colour: before (the town's one wet) ${worstBefore.toFixed(1)}/255, after ${worstAfter.toFixed(1)}/255 (sRGB)`);
  ok(worstAfter < 4 && worstAfter < worstBefore, 'the middle body\'s garment colour is the whole figure\'s average, through dry, wet and drying');
  // The card: the weathered colour less the body's, own and plain slots alike.
  const cc = GW.crowdSlotColours(crowd, slots, own, { cloth: .95, cardSlots: 4, width: 12, cache: {} });
  const plain = GW.weatheredColour(crowd.garment(slots[1].material), slots[1].base.map((x) => x * .95));
  ok(Math.abs(cc.card[3] - (plain[0] - slots[1].base[0])) < 1e-6 && Math.abs(cc.card[0] - (cc.slots[0] - slots[0].base[0])) < 1e-6, 'the card carries the same weather as the middle body');
  // Let go by both tiers: forgotten; held again later: settled afresh.
  walker.disposed = true; crowdHere = false;
  GW.stepGarmentWeather(1 / 60, null);
  ok(GW.garmentWeatherCount() === 0, 'a person no tier draws is forgotten');
  // A cab passenger rides sheltered: dry in the rain.
  const cab = new THREE.Group(); cab.add(new THREE.Mesh(geo, Object.assign(new THREE.MeshStandardMaterial(), { name: 'garment_outer__frock_coat_wool' })));
  const rider = { personId: 'glessner_john_j', sheltered: true, state: 'seated', instance: { appearance: { asset_id: 'glessner_john_j_1904' } } };
  GW.weatherGarments(cab, [], rider);
  GW.stepGarmentWeather(0, rainW, { snap: true });
  ok(GW.weatherMaterial(cab.children[0].material).chiGw.value.x === 0, 'a passenger inside a closed cab stays dry in the rain');
  GW.resetGarmentWeather();

  const crowdSrc = read('crowd.js'), driven = read('driven-assembly-loader.js');
  ok(/if \( vCrowdCloth < 0\.5 \) \{\\n#include <chi_wet_fragment>\\n\}/.test(crowdSrc) && /own.a > 1\.1 && own.a < 1\.5\) vCrowdCloth = 1\.0/.test(crowdSrc),
    'the middle body keeps the town\'s wet off its slotted cloth only (skin and hair still wet)');
  ok(/if \(ws\) row\.set\(ws\.slots, o\)/.test(crowdSrc) && /const dc = ws \? ws\.card : p\.look\.card/.test(crowdSrc), 'crowd.js draws middle bodies and cards in the person\'s weather');
  const iw = driven.indexOf('weatherGarments(actor.body.scene'), ic = driven.indexOf('clothHuman(actor.body.scene)', iw);
  ok(iw > 0 && ic > iw && driven.indexOf('dressInLivery(actor.body') < iw && /rider\.sheltered = true/.test(driven), 'a coachman\'s livery takes his weather; cab passengers ride sheltered');
}

console.log(`garment weather (T-4328): ${checks} checks passed`);
