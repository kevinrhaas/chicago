// SPDX-License-Identifier: GPL-3.0-or-later
// T-4323 (People H38) — on the 1871 fire night a person keeps their brightness where the crowd
// hands them to a whole figure and back (renderers/web/js/figure-glow.js; crowd.js's bodies,
// cards and loads; humans.js's street figures; crowd-walkers.js's hand-over).
//
// Before: the burning district's glow (crowd.js CROWD_GLOW, T-3816) lit only the crowd; a whole
// figure took the fire's directional light and the figure-light map, which the crowd takes too,
// but not the glow. So a walker went darker at the hand-over (inside the crowd's 28 m edge) and
// lit up again where they were given back (crowd-walkers.js BACK_M, 40 m).
//
// Without a GPU, on the real modules, it requires:
//  - one glow: crowd.js's CROWD_GLOW and CROWD_GLOW_DIR are figure-glow.js's objects, and
//    setGlow writes them as T-3816 did (orange x the district's glow; the way to the fire, level);
//  - the programs: a street figure patched as humans.js patches it (figure-light.js lightFigure,
//    then figureGlow) and the crowd's middle bodies, cards and loads (a real crowd layer) each
//    compile, from three r185's own shader sources, with the figure-light chunk once, the glow
//    chunk once, and bound to the SAME uniform objects; humans.js calls it for every street
//    figure; patching is idempotent and adds no texture; the crowd's shader text is the one
//    drawn before (the chunk is T-3816's, to the character);
//  - the brightness: one walker comes in from 120 m to 2 m and goes out again, 0.25 m a step,
//    drawn by the crowd or by a whole figure as crowd-walkers.js hands them over; at every step,
//    for skin, dark wool, linen and red flannel, eleven facings, three glow strengths and three
//    ways to the fire, the fire night's light on them (the fire's directional light, the
//    figure-light map, and the glow, each added only where the compiled program holds it) is
//    the same whichever draws them: no jump at the hand-over. The jump it used to make (built
//    figure patched by figure-light.js alone) is measured and printed for the record;
//  - day and every night but the fire's: the glow is black, nothing added on either side.
// Albedo is held fixed across the hand-over (the crowd's vertex colours against the figure's
// own textures are another matter), and the look in motion needs real views.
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
    if(s.startsWith('three/addons/')) return {url:${JSON.stringify(new URL('./addons/', threeURL).href)}+s.slice(13),shortCircuit:true};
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
const glow = await js('figure-glow.js');
const fl = await js('figure-light.js');
const crowd = await js('crowd.js');
const walkers = await js('crowd-walkers.js');
const read = (f) => fs.readFileSync(new URL(`../renderers/web/js/${f}`, import.meta.url), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const count = (s, sub) => s.split(sub).length - 1;

// ── one glow ────────────────────────────────────────────────────────────────────────────────
ok(crowd.CROWD_GLOW === glow.CROWD_GLOW && crowd.CROWD_GLOW_DIR === glow.CROWD_GLOW_DIR, 'the crowd\'s glow is figure-glow.js\'s, one object each');
ok(glow.GLOW_RGB.join() === '1.1,0.55,0.22' && glow.GLOW_WRAP.back === 0.35 && glow.GLOW_WRAP.face === 1.05, 'T-3816\'s colour and wrap, unchanged');
for (const k of [0, 0.3, 1, 2, -1, NaN]) {
  const g = glow.setFireGlow(k, { x: 300, z: -400 });
  const want = Math.max(0, Math.min(1, Number(k) || 0));
  ok(g === want && Math.abs(glow.CROWD_GLOW.value.r - 1.1 * want) < 1e-12 && Math.abs(glow.CROWD_GLOW.value.b - 0.22 * want) < 1e-12, `setFireGlow(${k}) is ${want} of the orange`);
  ok(Math.abs(glow.CROWD_GLOW_DIR.value.x - 0.6) < 1e-12 && Math.abs(glow.CROWD_GLOW_DIR.value.z + 0.8) < 1e-12 && glow.CROWD_GLOW_DIR.value.y === 0, 'the way to the fire, level and unit');
}
glow.setFireGlow(1, { x: 0.5, z: 0 });
ok(glow.CROWD_GLOW_DIR.value.lengthSq() === 0, 'a fire under the eye has no way: the glow is even');
glow.setFireGlow(0);

// ── the programs ────────────────────────────────────────────────────────────────────────────
const LIB = { MeshStandardMaterial: 'standard', MeshPhysicalMaterial: 'physical', MeshLambertMaterial: 'lambert', MeshPhongMaterial: 'phong', MeshToonMaterial: 'toon' };
const compile = (m) => {
  const lib = THREE.ShaderLib[LIB[m.type]];
  const shader = { uniforms: THREE.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} };
  const prefix = m.type === 'MeshPhysicalMaterial' ? '#define STANDARD\n#define PHYSICAL\n' : `#define ${LIB[m.type].toUpperCase()}\n`;
  shader.fragmentShader = prefix + shader.fragmentShader;
  m.onBeforeCompile(shader, null);
  return shader;
};
const LIGHT_MARK = 'uniform float uFigK;';
const holds = (shader) => ({
  glow: count(shader.fragmentShader, glow.FIRE_GLOW_GLSL) === 1 && shader.uniforms.uCrowdGlow === glow.CROWD_GLOW && shader.uniforms.uCrowdGlowDir === glow.CROWD_GLOW_DIR,
  light: count(shader.fragmentShader, LIGHT_MARK) === 1 && shader.uniforms.uFigK === fl.FIGURE_LIGHT.uFigK,
});

// A street figure as humans.js finishes one: body, coat, hair cards, hat, eyes, each its own kind.
const figure = () => {
  const scene = new THREE.Group();
  const kinds = [new THREE.MeshPhysicalMaterial({ name: 'skin' }), new THREE.MeshStandardMaterial({ name: 'garment_outer__coat' }),
    new THREE.MeshStandardMaterial({ name: 'hair_cards', transparent: true }), new THREE.MeshLambertMaterial({ name: 'hat' }),
    new THREE.MeshPhongMaterial({ name: 'eye' })];
  const prior = function prior(shader) { shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n// skin'); };
  kinds[0].onBeforeCompile = prior; kinds[0].customProgramCacheKey = () => 'skin-v9';
  for (const m of kinds) scene.add(new THREE.Mesh(new THREE.BufferGeometry(), m));
  const unlit = new THREE.MeshBasicMaterial({ name: 'card' });
  scene.add(new THREE.Mesh(new THREE.BufferGeometry(), unlit));
  return { scene, kinds, unlit };
};
const before = figure(), after = figure();
fl.lightFigure(before.scene);
fl.lightFigure(after.scene);
ok(glow.glowFigure(after.scene) === after.kinds.length, `every lit piece of a street figure takes the glow (${after.kinds.length})`);
ok(glow.glowFigure(after.scene) === 0 && !glow.isGlowing(after.unlit), 'once, and never an unlit piece');
const builtShaders = after.kinds.map(compile), oldShaders = before.kinds.map(compile);
for (const [i, sh] of builtShaders.entries()) {
  const h = holds(sh);
  ok(h.glow && h.light, `${after.kinds[i].name}: the glow and the figure-light chunk once each, on the shared uniforms`);
  ok(sh.fragmentShader.indexOf(glow.FIRE_GLOW_GLSL) > sh.fragmentShader.indexOf('#include <emissivemap_fragment>'), `${after.kinds[i].name}: after the emissive map`);
  ok(!holds(oldShaders[i]).glow && holds(oldShaders[i]).light, `${before.kinds[i].name}: before, figure-light alone (the record)`);
}
ok(builtShaders[0].fragmentShader.includes('// skin'), 'chained over the prior hook');
ok(after.kinds[0].customProgramCacheKey() === `skin-v9|${fl.FIGURE_LIGHT_PATCH}|${glow.FIRE_GLOW_PATCH}`, 'the key names the chain');
ok(figure().kinds.map((m) => (fl.lightFigure({ traverse: (f) => f(new THREE.Mesh(new THREE.BufferGeometry(), m)) }), glow.glowMaterial(m), m.customProgramCacheKey())).join() ===
  after.kinds.map((m) => m.customProgramCacheKey()).join(), 'two figures\' like pieces share one key: no new programs among them');
const again = compile(after.kinds[1]);
after.kinds[1].onBeforeCompile(again, null);
ok(count(again.fragmentShader, glow.FIRE_GLOW_GLSL) === 1, 'a second pass adds nothing');
ok(Object.values(builtShaders[1].uniforms).every((u) => !(u?.value instanceof THREE.Texture) || u === builtShaders[1].uniforms.uFigMap || !u.value), 'no texture of its own');
{
  const src = read('humans.js');
  const at = src.indexOf('if (this.roomLight) this.roomLight.lightFigure(scene, looked);');
  ok(at > 0 && /^\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*else \{ lightFigure\(scene\); glowFigure\(scene\); \}/.test(src.slice(src.indexOf('\n', at) + 1)),
    'humans.js gives every street figure the glow, right after its figure light (a figure in a room is left without)');
  ok(/import \{ glowFigure \} from '\.\/figure-glow\.js';/.test(src), 'from figure-glow.js');
}

// The crowd: a real layer over a stand-in figure (as test_figure_shade_h38.mjs builds one).
const crowdShaders = {};
let layer;
{
  const bone = new THREE.Bone(); bone.name = 'root';
  const mk = (name, mat, r, color) => {
    const g = new THREE.CylinderGeometry(r, r, 1.6, 12, 8).translate(0, 0.8, 0);
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    const w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 1;
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    const m = new THREE.MeshStandardMaterial({ color }); m.name = mat;
    const mesh = new THREE.SkinnedMesh(g, m); mesh.name = name;
    return mesh;
  };
  const b = mk('fig_body_lod3', 'skin', 0.2, 0xd0a080), coat = mk('fig_coat_lod3', 'garment_outer__coat', 0.21, 0x202840);
  const scene = new THREE.Group(); scene.add(bone, b, coat);
  const skeleton = new THREE.Skeleton([bone]); b.bind(skeleton); coat.bind(skeleton);
  const walk = new THREE.AnimationClip('walk', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 0.5, 1], [0, 0, 0, 0.1, 0, 0, 0, 0, 0])]);
  const idle = new THREE.AnimationClip('idle', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 1], [0, 0, 0, 0, 0, 0])]);
  const renderer = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0, setRenderTarget() {}, setClearColor() {}, render() {} };
  const assets = { acquire: () => Promise.resolve({ scene, animations: [walk, idle] }), release() {} };
  const spots = [];
  for (let i = 0, d = 30; d <= 260; d += 2, i++) spots.push({ person: `p${i}`, asset_id: 'coat', at: { e: (i % 7) - 3, n: d, heading_deg: 0 }, load: i % 4 === 0 ? 'trunk' : undefined });
  layer = crowd.createCrowd({ renderer, humans: { actors: [], assets }, days: { outdoors: () => spots }, tier: 'full' });
  const camera = new THREE.PerspectiveCamera(60, 1.6);
  for (let i = 0; i < 4; i++) layer.update(0.05, camera);
  await new Promise((r) => setImmediate(r));
  for (let i = 0; i < 40; i++) layer.update(0.05, camera);
  const pieces = [];
  layer.group.traverse((o) => { if (o.isMesh) pieces.push(o); });
  const pick = { mid: pieces.find((o) => o.name === 'crowd_mid'), card: pieces.find((o) => o.name === 'crowd_cards'), load: pieces.find((o) => /^crowd_load_/.test(o.name)) };
  for (const [k, mesh] of Object.entries(pick)) {
    ok(!!mesh, `the crowd draws its ${k} piece`);
    const m = [].concat(mesh.material)[0];
    const sh = compile(m);
    crowdShaders[k] = sh;
    const h = holds(sh);
    ok(h.glow && h.light, `crowd ${k}: the glow and the figure-light chunk once each, on the shared uniforms`);
    ok(sh.fragmentShader.includes(`#include <common>\nuniform vec3 uCrowdGlow;\nuniform vec3 uCrowdGlowDir;`)
      && sh.fragmentShader.indexOf(glow.FIRE_GLOW_GLSL) > sh.fragmentShader.indexOf('#include <emissivemap_fragment>')
      && !/\|fire-glow/.test(m.customProgramCacheKey()), `crowd ${k}: T-3816's text where it stood, its key unchanged`);
  }
}
// T-3816's chunk, to the character (the text crowd.js wrote before this change).
ok(glow.FIRE_GLOW_GLSL === `{ float chiWrap = 1.0;
  if (dot(uCrowdGlowDir, uCrowdGlowDir) > 0.25) chiWrap = 0.35 + 1.05 * max(dot(normal, normalize((viewMatrix * vec4(uCrowdGlowDir, 0.0)).xyz)), 0.0);
  totalEmissiveRadiance += diffuseColor.rgb * uCrowdGlow * chiWrap; }`, 'the chunk is T-3816\'s');

// ── the brightness across the hand-over ─────────────────────────────────────────────────────
// The fire night's light on one fragment of a person, by what the program drawing it holds:
//   the fire's directional light (city-fire.js glowLight: GLOW_K x glow, its colour; three's
//   Lambert diffuse, albedo / pi x irradiance), which every lit material takes;
//   the figure-light map, a shared value where the program holds its chunk (one sample here);
//   the district's glow, figure-glow.js's arithmetic, where the program holds its chunk.
const GLOW_K = Number(read('city-fire.js').match(/const GLOW_K = (\d+(?:\.\d+)?);/)?.[1]);
ok(GLOW_K > 0, `the fire's directional light (GLOW_K ${GLOW_K})`);
const glowLightRGB = new THREE.Color(0xff7e3a).toArray(); // linear, as three takes a hex
const FIG_MAP = [0.9, 0.42, 0.14]; // one figure-light sample beside a burning block (linear)
const lightOn = (has, albedo, n, k, way) => {
  const toFire = way ? [way[0], 0.375, way[1]] : [0, 1, 0];
  const L = Math.hypot(...toFire), l = toFire.map((x) => x / L);
  const dotNL = Math.max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]);
  const out = albedo.map((a, c) => a / Math.PI * glowLightRGB[c] * GLOW_K * k * dotNL);
  if (has.light) for (let c = 0; c < 3; c++) out[c] += albedo[c] * FIG_MAP[c] * k * 0.6;
  if (has.glow) {
    glow.setFireGlow(k, way ? { x: way[0] * 500, z: way[1] * 500 } : null);
    const g = glow.fireGlowRadiance(albedo, n);
    for (let c = 0; c < 3; c++) out[c] += g[c];
  }
  return 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2];
};
const ALBEDO = { skin: [0.52, 0.34, 0.24], wool: [0.035, 0.035, 0.045], linen: [0.62, 0.58, 0.5], flannel: [0.45, 0.06, 0.05] };
const FACING = [];
for (let a = 0; a < 8; a++) FACING.push([Math.cos(a * Math.PI / 4), 0, Math.sin(a * Math.PI / 4)]);
FACING.push([0, 1, 0], [Math.SQRT1_2, Math.SQRT1_2, 0], [0, -Math.SQRT1_2, -Math.SQRT1_2]);
const WAYS = [null, [1, 0], [-Math.SQRT1_2, -Math.SQRT1_2]];
const STRENGTH = [0.1, 0.4, 1];
const builtHas = holds(builtShaders[1]), builtHadOnce = holds(oldShaders[1]), crowdHas = holds(crowdShaders.mid);
const cardHas = holds(crowdShaders.card), loadHas = holds(crowdShaders.load);
ok(cardHas.glow === crowdHas.glow && loadHas.glow === crowdHas.glow, 'the crowd\'s cards and loads take what its bodies take');
// The walker's route: in from 120 m to 2 m, out again; crowd-walkers.js makes them whole inside the
// crowd's near edge (MID[0]) and gives them back past BACK_M.
const route = [];
for (let d = 120; d >= 2; d -= 0.25) route.push({ d, out: false });
for (let d = 2.25; d <= 120; d += 0.25) route.push({ d, out: true });
const NEAR = crowd.MID.full[0], BACK = walkers.BACK_M;
ok(NEAR < BACK, `whole inside ${NEAR} m, given back past ${BACK} m`);
let whole = false, handovers = 0, worst = 0, worstBefore = 0, worstAt = '';
for (const step of route) {
  const was = whole;
  whole = step.out ? (whole && step.d <= BACK) : (whole || step.d < NEAR);
  const crossed = was !== whole;
  if (crossed) handovers++;
  for (const [name, albedo] of Object.entries(ALBEDO)) {
    for (const n of FACING) {
      for (const k of STRENGTH) {
        for (const way of WAYS) {
          const asCrowd = lightOn(crowdHas, albedo, n, k, way), asWhole = lightOn(builtHas, albedo, n, k, way);
          const rel = Math.abs(asWhole - asCrowd) / Math.max(asCrowd, 1e-9);
          if (rel > worst) worst = rel;
          if (crossed) {
            const old = lightOn(builtHadOnce, albedo, n, k, way);
            const relBefore = Math.abs(old - asCrowd) / Math.max(asCrowd, 1e-9);
            if (relBefore > worstBefore) { worstBefore = relBefore; worstAt = `${name}, ${k} glow, at ${step.d} m ${step.out ? 'out' : 'in'}`; }
            ok(rel < 1e-12, `${name} keeps its brightness at the hand-over (${step.d} m ${step.out ? 'out' : 'in'}, glow ${k})`);
          } else checks++;
        }
      }
    }
  }
}
ok(handovers === 2, `the walker is handed over twice on the route (${handovers})`);
ok(worst < 1e-12, `the same light whichever draws them, at every step (worst ${worst.toExponential(1)})`);
ok(worstBefore > 0.5, `before, a whole figure lost ${(worstBefore * 100).toFixed(0)}% of the crowd's brightness at the hand-over (${worstAt})`);
// Day and every other night: the glow is black, nothing added on either side.
glow.setFireGlow(0, { x: 100, z: 0 });
for (const albedo of Object.values(ALBEDO)) for (const n of FACING) {
  ok(glow.fireGlowRadiance(albedo, n).every((x) => x === 0), 'no fire, no glow');
}
layer.dispose();

console.log(`test_figure_glow_h38: ${checks} checks passed; before, the hand-over cost up to ${(worstBefore * 100).toFixed(0)}% (${worstAt})`);
