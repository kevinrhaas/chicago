// SPDX-License-Identifier: GPL-3.0-or-later
// T-4631 (the walkthrough of 2026-12-24, 1871's Great Fire): "at any fire hour the sky is night with
// smoke lit from below, from the ground and from the air, with no daytime cloud and no straight
// edge. Smoke rolls as a mass that leans with the wind. Every wall in reach of the fire takes its
// light. Burnt ground shows rubble, standing wall fragments, embers and smoke, with its lamps out.
// Gaslight is warm."
// Checks (the pictures are tools/qa_fire_look_t4631.mjs's):
//  - the clouds: under a city alight the Moon's light on them is taken away (sky and the water's
//    picture of it alike), all of it by the time the fire is big, none with no fire;
//  - the pall: nothing up the wind of the fire, a bank over it, spreading and thinning down the
//    gale, and the sky's shader carries the same shape; it covers the sky behind it (not added);
//  - the fire's light: a hemisphere of it on every wall (no shadow), and the night's cool key
//    given up beside the fire through world.js's one key line, back whole when the fire is off;
//    the day's reading of the light is not the fire's to change;
//  - the smoke's masses: a bank to each stretch of ground alight, broader than a building's
//    column, and a low grey one over the burnt ground;
//  - the burnt ground: embers kept while a ruin smokes, the night's own rubble, timbers and wall
//    stubs within a phone's means, the days-after roam's own counts untouched, lamps out;
//  - gaslight: 1871's lamps burn yellow (about 2,200 K), the other years' as they were.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const js = (name) => fs.readFileSync(path.join(root, 'renderers/web/js', name), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
/** An exported constant's literal, read from the source and evaluated (plain data only). */
const literal = (src, name) => {
  const m = src.match(new RegExp(`export const ${name} = (?:Object\\.freeze\\()?([\\s\\S]*?)\\)?;\\n`));
  assert.ok(m, `${name} is exported`);
  return Function('Object', `return (${m[1].replace(/\)$/, '')});`)({ freeze: (o) => o });
};
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ── the clouds under the fire ───────────────────────────────────────────────────────────────────
{
  const sc = js('sky-clouds.js');
  const dim = Number(sc.match(/const float CHI_FIRE_DIM = ([0-9.]+);/)?.[1]);
  const pall = sc.match(/float chiFirePall\(float k\) \{ return smoothstep\(([0-9.]+), ([0-9.]+), k\); \}/);
  ok(pall, 'the clouds have their share of the fire in one place');
  const keep = (k) => 1 - dim * smoothstep(Number(pall[1]), Number(pall[2]), k);
  ok(keep(0) === 1, 'no fire: the clouds keep all their light');
  ok(keep(0.6) <= 0.12 && keep(1) <= 0.12, `a city alight: the clouds keep ${keep(1).toFixed(2)} of the Moon's light`);
  ok(keep(1) > 0, 'never quite black: the pall is drawn over them');
  let last = 1;
  for (let k = 0; k <= 1.0001; k += 0.02) { ok(keep(k) <= last + 1e-9, 'more fire, darker clouds'); last = keep(k); }
  ok((sc.match(/\$\{FIRE_PALL_GLSL\}/g) ?? []).length === 2, 'the sky and the water both read it');
  ok(/chiC\.rgb \*= 1\.0 - CHI_FIRE_DIM \* chiFirePall\( uCloudFire\.z \);/.test(sc), 'the sky dims its clouds before the fire lights their undersides');
  ok(/c\.rgb \*= 1\.0 - CHI_FIRE_DIM \* chiFirePall\(uCloudFire\.z\);/.test(sc), "the water's picture of the clouds dims with them");
  const at = sc.indexOf('chiC.rgb *= 1.0 - CHI_FIRE_DIM'), under = sc.indexOf('uCloudFire.z', at + 60);
  ok(at > 0 && under > at, 'dimmed first, lit from below after');
}

// ── the pall, the fill light, the night key, the banks ──────────────────────────────────────────
const cf = js('city-fire.js'), fl = js('fire-lights.js');
const PALL = literal(cf, 'PALL'), BANK_M = literal(cf, 'BANK_M'), SMOULDER = literal(cf, 'SMOULDER');
{
  ok(PALL.height >= 250 && PALL.height <= 700 && PALL.over > 30 && PALL.over < PALL.height, `the pall hangs ${PALL.height} m up, and over any eye`);
  ok(PALL.reach >= 2000, `it reaches ${PALL.reach} m down the gale`);
  ok(PALL.keyTake > 0.5 && PALL.keyTake < 1, 'beside the fire most of the cool key is given up, never all (the shadows keep their sense)');
  ok(PALL.fill > 0.3 && PALL.fill < 3, 'the lit smoke lights the walls');
  const fillSky = Number(/export const FILL_SKY = (0x[0-9a-f]{6}), FILL_GROUND = (0x[0-9a-f]{6});/.exec(fl)?.[1] ?? NaN);
  ok(Number.isFinite(fillSky) && (fillSky >> 16) === 0xff && ((fillSky >> 8) & 0xff) >= 0x90 && (fillSky & 0xff) < ((fillSky >> 8) & 0xff)
    && /new THREE\.HemisphereLight\(FILL_SKY, FILL_GROUND, 0\)/.test(fl), 'in a pale orange, not the glow\'s red (a city under that went one flat red from the air)');
  // The shape, as the shader has it.
  const g = cf.match(/export const PALL_GLSL = \/\* glsl \*\/`([\s\S]*?)`;/)?.[1] ?? '';
  ok(!/`/.test(g) && !/\b(patch|half|sample|filter|input|output|common|active)\b\s*[=;(]/.test(g), 'no reserved word names anything in it');
  const wideK = g.match(/float wide = r \* ([0-9.]+) \+ ([0-9.]+) \+ ([0-9.]+) \* max\(along, 0\.0\);/);
  const edge = g.match(/smoothstep\((-?[0-9.]+) \* r, ([0-9.]+) \* r, along\)/);
  ok(wideK && edge && g.includes('exp(-max(along - r, 0.0) / ${PALL.reach.toFixed(1)})'), 'the shader carries the pall');
  const cover = (qx, qz, wx, wz, r) => {
    const along = qx * wx + qz * wz, across = qx * -wz + qz * wx;
    const wide = r * Number(wideK[1]) + Number(wideK[2]) + Number(wideK[3]) * Math.max(along, 0);
    return Math.exp(-across * across / (2 * wide * wide)) * smoothstep(Number(edge[1]) * r, Number(edge[2]) * r, along) * Math.exp(-Math.max(along - r, 0) / PALL.reach);
  };
  // the gale of 8-9 October blew to the north-east: east +, south - (z south)
  const w = [Math.SQRT1_2, -Math.SQRT1_2], r = 500;
  ok(cover(0, 0, ...w, r) > 0.5, 'over the fire, smoke');
  ok(cover(-w[0] * 3 * r, -w[1] * 3 * r, ...w, r) === 0, 'up the wind of it, none: the sky there is the night');
  let prev = Infinity;
  for (let d = r; d <= 12000; d += 250) { const c = cover(w[0] * d, w[1] * d, ...w, r); ok(c <= prev, 'thinner down the gale'); prev = c; }
  ok(cover(w[0] * 3000, w[1] * 3000, ...w, r) > 0.3, 'still a pall three kilometres down the wind');
  const side = (d, off) => cover(w[0] * d - w[1] * off, w[1] * d + w[0] * off, ...w, r) / cover(w[0] * d, w[1] * d, ...w, r);
  ok(side(4000, 1500) > side(600, 1500), 'wider the farther it goes');
  ok(/pallCover\(q, uWind, uFire\.z\)/.test(cf) && /uniforms\.uWind\.value\.set\(windWorld\.x, windWorld\.z\)/.test(cf), "it leans down the fire file's own wind");
    ok(/if \(d\.y > 0\.0\) discard;\n\s+gl_FragColor = horizonHaze\(d\);/.test(cf) && /vec4 hz = d\.y > 0\.0 \? horizonHaze\(d\) : vec4\(0\.0\);/.test(cf) && /veil\.visible = lift > 0\.02/.test(cf) && /u\.uVeil\.value = lift;/.test(cf),
    'from the air the sky and the far ground meet in one haze: no line between them; on the street there is none');
  // the light
  ok(/const fill = new THREE\.HemisphereLight\(FILL_SKY, FILL_GROUND, 0\);/.test(fl) && /fill: fillLight \} = made/.test(cf), 'the lit sky lights every wall: a hemisphere of it, dark until the fire is');
  ok(/fillLight\.intensity = PALL\.fill \* glowNear \* night \* g;/.test(cf), 'as strong as the fire is near, by night');
  ok(/nightKey = 1 - PALL\.keyTake \* smooth\(glowNear \/ PALL\.keyAt\) \* sunNight;/.test(cf), 'the cool key given up as the fire nears');
  ok(PALL.keyAt > 0.2 && PALL.keyAt <= 1, 'wholly by the time the fire is this near');
  ok(PALL.haze >= 2 && /float ag = 1\.0 - exp\(-g \* \$\{PALL\.haze\.toFixed\(1\)\}\);/.test(cf), 'the glow is lit haze: it hides the night behind it as it brightens, and is never added to it');
  ok((cf.match(/blendSrc: THREE\.OneFactor, blendDst: THREE\.OneMinusSrcAlphaFactor/g) ?? []).length === 2, 'over the far ground from the air as over the sky');
  ok(/sunNight = grade\?\.night \?\? night;/.test(cf) && /const dayK = \(1 - sunNight\) \* 0\.34;/.test(cf), "the smoke's own colour is the sun's to set, not the Moon's or the eye's");
  ok((cf.match(/nightKey = 1;/g) ?? []).length >= 2 && /get nightKey\(\) \{ return minute === null \? 1 : nightKey; \}/.test(cf), 'and back whole with the fire off');
  ok((cf.match(/fillLight\) fillLight\.intensity = 0;/g) ?? []).length >= 2 && /own\?\.clear\(\); lights = \[\]; glowLight = null; fillLight = null;/.test(cf), 'the fill is dark with the fire off and gone with its tier');
  // the banks
  ok(BANK_M >= 120 && BANK_M <= 400, `a bank of smoke to each ${BANK_M} m of ground alight`);
  const b = cf.match(/columns\.column\(`b:\$\{rec\.key\}`[^\n]*w1: w0 \* ([0-9.]+) \+ H \* ([0-9.]+)/);
  const kw = cf.match(/const H = clamp\(150 \+ A \* 2\.2, 170, 430\)[^\n]*w1 = w0 \* ([0-9.]+) \+ H \* ([0-9.]+);/);
  const kl = cf.match(/columns\.column\(`k:\$\{b\.key\}`[^\n]*lean: ([0-9.]+), dark: ([0-9.]+)/);
  const k = kw && kl && [null, kw[1], kw[2], kl[1], kl[2]];
  const s = cf.match(/columns\.column\(`s:\$\{b\.key\}`[^\n]*lean: ([0-9.]+), dark: ([0-9.]+)/);
  ok(b && k && s, 'a column to a building, a bank to a block alight, a low smoke to the burnt ground');
  ok(Number(k[2]) > Number(b[2]) && Number(k[4]) >= 0.85, 'the bank spreads wider as it climbs, and is dark');
  ok(Number(s[1]) > Number(k[3]) && Number(s[2]) < 0.5, 'the burnt ground\'s smoke lies lower down the wind, and is grey');
  ok(/score: 2\.4 \* heat \* A/.test(cf), 'a small budget draws the masses first');
  ok(/const eyeClear = /.test(cf) && (cf.match(/\* clear,/g) ?? []).length === 2, 'a bank thins away as the eye comes under it (a sheet seen along itself is a fan of facets)');
  // the embers
  ok(/if \(o\.isMesh && \/\^grounds:\/\.test\(o\.name\)\) patchFireGround\(o\.material, GROUND_KIND\.yard\);/.test(cf), "the landmarks' grounds (lumber yards, depot yards) burn to cinders as the lots' backs do");
  ok(/if \(m\?\.userData\?\.groundTex && patchFireGround\(m,GROUND_KIND\.yard\)\) bare\+\+;/.test(js('city-context.js')) && /mat\.userData\.groundTex = tex;/.test(js('terrain.js')), 'and the bare ground between the burnt buildings with them');
  ok(SMOULDER > 0.15 && SMOULDER < 0.6, 'the ash keeps embers under it, fewer than a bed of them');
  ok(/const smoulder = st\.heat < 0\.06 \? SMOULDER \* smooth\(\(st\.smoke - 0\.3\) \/ 0\.5\) \* rainDamp : 0;/.test(cf), 'while the ruin smokes, none after the rain');
}

// ── the columns' billows ────────────────────────────────────────────────────────────────────────
{
  const ff = js('fire-front.js');
  ok(/float cBill = iDim\.x \/ \(0\.55 \* \(cW1 - cW0\)\) \* log\(cWt \/ cW0\);/.test(ff) && /vec3 q = vec3\(u \* 1\.15 \+ sd, vCol\.z - mod\(uTime, 300\.0\) \* 0\.16,/.test(ff), 'billows counted up the column');
  // as round at the top of a bank as at its foot: billows along a stretch against billows across it
  const H = 400, w0 = 60, w1 = 334, W = (t) => w0 + (w1 - w0) * t ** 0.8;
  const bill = (t) => H / (0.55 * (w1 - w0)) * Math.log(W(t) / w0);
  for (const t of [0.2, 0.5, 0.8]) {
    const along = (bill(t + 0.05) - bill(t - 0.05)) / (0.1 * H), across = 2 * 1.15 / W(t), ratio = along / across;
    ok(ratio > 0.45 && ratio < 2.2, `at ${t} up a bank a billow is ${ratio.toFixed(2)} as long as it is wide`);
    const was = (((t + 0.05) * H) / (0.55 * W(t + 0.05)) - ((t - 0.05) * H) / (0.55 * W(t - 0.05))) / (0.1 * H) / across;
    if (t >= 0.5) ok(was < ratio * 0.6, `(it was ${was.toFixed(2)}: drawn out in streaks)`);
  }
  ok(/fire_front_column_v2_/.test(ff), 'a new program for the new shader');
}

// ── the night's key light is one line, and the day's reading is not the fire's ─────────────────
{
  const w = js('world.js');
  const sets = w.match(/^\s*light\.intensity = .*$/gm) ?? [];
  ok(sets.length === 1 && /const setKey = \(\) => \{\n\s+light\.intensity = keyIntensity \* coal\.sun;\n\s+light\.intensity \*= fireKey;\n\s+\};/.test(w)
    && (w.match(/^\s*setKey\(\);$/gm) ?? []).length >= 3, 'every write of the key light goes through one place, which takes the fire\'s share');
  ok(/let fireKey = 1;/.test(w) && /setFireKey\(k\)/.test(w) && /get fireKey\(\) \{ return fireKey; \}/.test(w), 'world.js keeps the share');
  ok(/keyIntensity \* coal\.sun \* Math\.max\(0, Math\.sin\(keyElevation \* DEG\)\)/.test(w), "the day's reading of the light leaves the fire out");
  const take = Number(w.match(/export const FIRE_FILL_TAKE = ([0-9.]+);/)?.[1]);
  ok(take > 0.2 && take < 0.9 && /const fireFill = \(\) => 1 - FIRE_FILL_TAKE \* \(1 - fireKey\);/.test(w) && /indoorFill\(\) \* fireFill\(\) \* flashLift\(\) \* coal\.fill;/.test(w), `the night sky's blue fill gives way too (${take} of it), never all`);
  ok(/fireKey = v;\n\s+setKey\(\);\n\s+scene\.environmentIntensity = envNow\(\);/.test(w), 'both set together');
  ok(w.indexOf('let fireKey = 1;') < w.indexOf('const envNow = '), 'declared before the fill reads it');
  const m = js('main.js');
  ok(/world\.setFireKey\?\.\(fireState\.engine\.nightKey \?\? 1\);/.test(m), 'main.js hands it over every frame');
}

// ── the burnt ground: the night's ruins, the lamps ──────────────────────────────────────────────
{
  const fr = js('fire-ruins.js');
  const CAP = literal(fr, 'CAP'), NIGHT = literal(fr, 'NIGHT_RUINS');
  const m = fr.match(/export const NIGHT_CAP = Object\.freeze\(\{([\s\S]*?)\n\}\);/);
  ok(m, 'the night has its own counts');
  const NC = Function('Object', `return ({${m[1]}});`)({ freeze: (o) => o });
  assert.deepEqual(CAP, { rubble: 700, safes: 260, coal: 24, ground: 900, timbers: 1200 }); checks++;
  for (const key of ['rubble', 'timbers', 'walls', 'safes', 'embers']) {
    ok(NC.light[key] > 0 && NC.light[key] < NC.balanced[key] && NC.balanced[key] < NC.full[key], `${key}: a phone has some, a desk more`);
  }
  ok(NIGHT.radius_m.light < NIGHT.radius_m.balanced && NIGHT.radius_m.balanced < NIGHT.radius_m.full, 'laid nearer on a phone');
  // a phone's night ruins, in triangles: heaps of 80, boxes of 12, beds of embers of 20
  const tris = NC.light.rubble * 80 + (NC.light.timbers + NC.light.walls + NC.light.safes) * 12 + NC.light.embers * 20;
  ok(tris <= 40000, `a phone's night ruins at their most: ${tris} triangles`);
  ok(/heapGeometry\('rubble', night && tier\(\) === 'light' \? 1 : 2\)/.test(fr), 'its heaps coarser');
  ok(/if \(!night && ng < CAP\.ground/.test(fr), "no ground of its own by night (the front's lots lie there, with their embers)");
  ok(/COALD = night \? \{\} :/.test(fr) && /K = night \? null :/.test(fr), 'no coal heaps alight, no shanty, on the night itself');
  ok(/walls\.name = 'fire-ruins:walls'/.test(fr) && /const stub = /.test(fr), 'wall fragments stand');
  ok(/embers\.name = 'fire-ruins:embers'/.test(fr) && /new THREE\.MeshBasicMaterial\(\{ color: 0xffffff \}\)/.test(fr), 'embers glow in the heaps, their own light');
  ok(/const hot = Math\.max\(r\.embers \?\? 0, 0\.6 \* clamp\(\(\(r\.smoke \?\? 0\) - 0\.3\) \/ 0\.5, 0, 1\)\);/.test(fr) && /smoke: rec\.st\.smoke, embers: rec\.st\.embers \?\? 0,/.test(cf), 'while the ruin still smokes, by the fire\'s own clock');
  ok(/emberGlow\.name = 'fire-ruins:ember-glow'/.test(fr) && /blending: THREE\.AdditiveBlending, depthWrite: false/.test(fr)
    && /emberGlow\.geometry\.setDrawRange\(0, ne\)/.test(fr), 'each bed with its glow in the air over it, seen from the street (one draw)');
  const eg = Object.fromEntries([...(/export const EMBER_GLOW = Object\.freeze\(\{([^}]+)\}\)/.exec(fr)?.[1] ?? '').matchAll(/(\w+): ([\d.]+)/g)].map((m) => [m[1], Number(m[2])]));
  ok(eg.size >= 2 && eg.size <= 10 && eg.share > 0 && eg.share <= 1 && eg.lift > 0 && eg.lift <= 1 && eg.maxPx >= 64 && eg.maxPx <= 256
    && /gl_PointSize = min\( gl_PointSize, \$\{EMBER_GLOW\.maxPx\.toFixed\(1\)\} \);/.test(fr), `a glow ${eg.size} m across at ${eg.share} of its bed's light`);
  const tint = /tint: Object\.freeze\(\[([\d.]+), ([\d.]+), ([\d.]+)\]\)/.exec(fr)?.slice(1).map(Number) ?? [];
  const ember = /const EMBER = \[([\d.]+), ([\d.]+), ([\d.]+)\];/.exec(fr)?.slice(1).map(Number) ?? [];
  ok(tint.length === 3 && ember.length === 3 && tint[1] / tint[0] < ember[1] / ember[0] && tint[2] <= ember[2], 'the glow redder than its bed (a field of orange ones read as lit lamps)');
  const mj = js('main.js');
  ok(/createFireRuins\(\{ parent: scene3d, engine: fireState\.engine, doc: null, night: true,/.test(mj), 'main.js lays them in the fire');
  ok(/const want = fireState\.engine\.active && !afterRoam\.bar;/.test(mj), 'and not in the days after, which have their own');
  const sf = js('street-furniture.js');
  ok(/const o = \(burnt && burnt\(p\.x, -p\.z\)\) \|\| fireStage\(p\) > 0 \? 1 : 0;/.test(sf), 'a lamp the fire has reached is out');
  ok(/haloPos\[i \* 3 \+ 1\] = o \? -1e5 :/.test(sf) && /pools\.setMatrixAt\(i, o \? poolNone :/.test(sf), 'its halo and its pool with it');
  ok((sf.match(/relight\?\.\(\);/g) ?? []).length === 2, 'as the fire moves, and in the days after');

  // ── gaslight ────────────────────────────────────────────────────────────────────────────────
  const LAMP = literal(sf, 'LAMP_LIGHT');
  // correlated colour temperature of a linear sRGB colour (McCamy's approximation)
  const cct = ([r, g, b]) => {
    const X = 0.4124 * r + 0.3576 * g + 0.1805 * b, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
    const x = X / (X + Y + Z), y = Y / (X + Y + Z), n = (x - 0.332) / (0.1858 - y);
    return 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33;
  };
  const k1871 = cct(LAMP['1871']), kDef = cct(LAMP.default);
  ok(k1871 > 2300 && k1871 < 3100, `1871's gas is drawn at about ${Math.round(k1871)} K`);
  ok(kDef > 4000 && k1871 < kDef - 1200, `warmer than the ${Math.round(kDef)} K it was`);
  const GLOW = literal(sf, 'LAMP_GLOW');
  assert.deepEqual(GLOW.default, { pane: 1.4, halo: 1.1 }); checks++;
  ok(GLOW['1871'].pane < 0.7 && GLOW['1871'].pane > 0.2 && GLOW['1871'].halo < 0.7 && GLOW['1871'].halo > 0.2, "1871's panes and halos dimmer, so one over the other they keep the flame's colour");
  ok(/mats\.glass\.emissive\.copy\(GAS\)\.multiplyScalar\(GAS_GLOW\.pane \* k\);/.test(sf) && /haloMat\.color\.copy\(GAS\)\.multiplyScalar\(GAS_GLOW\.halo \* k\);/.test(sf), 'by scene');
  assert.deepEqual(LAMP.default, [1.0, 0.8, 0.5]); checks++;
  ok(/const GAS_LIGHT = LAMP_LIGHT\[String\(sceneId\)\] \?\? LAMP_LIGHT\.default,/.test(sf), 'by scene');
  ok(/setRGB\(\.\.\.GAS_LIGHT, THREE\.LinearSRGBColorSpace\)/.test(sf) && /colour: GAS_LIGHT\.slice\(\)/.test(sf), 'the halos, the pools, the panes and the light on the people alike');
}

console.log(`FIRE LOOK PASS — ${checks} checks: clouds dark under a city alight, a pall down the gale, the fire's light on every wall, banks of smoke, embers, night ruins and dead lamps on the burnt ground, yellow gaslight`);
