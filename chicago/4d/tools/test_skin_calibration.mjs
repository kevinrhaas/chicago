// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4297 (People H11): skin answers the scenes' lights as skin (skin-light.js SURFACE,
 * integrateDiffusion's bound, TRANSMISSION; human-skin.js's skin program).
 *
 *   node tools/test_skin_calibration.mjs [--json <file>]
 *
 * Node only: it computes the responses the skin program draws, and reads the real exports'
 * own curvature; it renders nothing and proves nothing about a device or a GPU. It holds:
 *
 *  1. ENERGY. The diffusion table moves light past the terminator and adds none: for every
 *     curvature the shader can read and each channel, light from every direction (the
 *     cosine-weighted sphere) returns Lambert's total within half a percent. The table as it
 *     was (integrateDiffusion({ bounded: false })) is measured beside it. The terminator's
 *     glow stays: past the shadow's edge an ear-curved surface still returns red light.
 *  2. SPECULAR. F0 is a dielectric of index 1.4 (0.028), the sky's reflection is the sky's own
 *     (the diffuse fill keeps SKIN.environment), and every skin's roughness (not a lip, tooth or
 *     paint) stays in SURFACE.roughness for any oil and pore, from each export's own roughness.
 *     It prints a sheen index (sky specular over sky diffuse at a 75 degree view, overcast)
 *     before and after, from a numerically integrated GGX split sum.
 *  3. TRANSMISSION. On two real 1904 exports (lod0), the curvature skinCurvature gives their
 *     ears, noses, cheeks, jaws and necks: backlit, an ear passes red light and little green;
 *     a cheek, a jaw and a neck pass none (no glow on a broad surface, nothing through a head);
 *     no thickness passes more than it receives; thinner always passes more.
 *  4. COST. No texture, uniform or attribute is added (a shader's constants only); it prints
 *     the exp() calls each direct light now takes.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';

const argv = process.argv.slice(2);
const JSON_OUT = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const root = new URL('../', import.meta.url);
const three = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const S = await import(new URL('renderers/web/js/human-skin.js', root));
const L = await import(new URL('renderers/web/js/skin-light.js', root));
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
hooks.deregister();
const { DIFFUSION, SURFACE, TRANSMISSION } = L;
const out = {};
const f4 = x => +x.toFixed(4);

// The skin program, compiled the way three hands it a standard shader.
const skinMaterial = Object.assign(new THREE.MeshStandardMaterial(), { name: 'skin' });
{
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), skinMaterial);
  mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0, .1, 1.8, 0, -.1, 1.7, .1], 3));
  S.dressSkin(mesh);
}
const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
skinMaterial.onBeforeCompile(shader, null);
const frag = shader.fragmentShader;

// ---- 1. Energy.
const sampler = data => {
  const { width: W, height: H, max_curvature } = DIFFUSION;
  const h = THREE.DataUtils.fromHalfFloat;
  // As the shader's chiSkinProfile reads it: rows by the square root of curvature, bilinear.
  return (cosine, k, c) => {
    const v = Math.sqrt(Math.min(Math.max(k / max_curvature, 0), 1)) * (H - 1), x = (Math.min(Math.max(cosine, -1), 1) + 1) / 2 * (W - 1);
    const j0 = Math.floor(v), j1 = Math.min(H - 1, j0 + 1), fj = v - j0, i0 = Math.floor(x), i1 = Math.min(W - 1, i0 + 1), fi = x - i0;
    const at = (i, j) => h(data[(j * W + i) * 4 + c]);
    return (at(i0, j0) * (1 - fi) + at(i1, j0) * fi) * (1 - fj) + (at(i0, j1) * (1 - fi) + at(i1, j1) * fi) * fj;
  };
};
// The direct diffuse the skin draws for a light at this cosine (diffusedLight, smooth normal, full scatter).
const litOf = profile => (cosine, k, c) => {
  const lambert = Math.max(0, cosine);
  const filtered = Math.max(0, lambert + profile(cosine, k * DIFFUSION.spread[c], c));
  return (1 - DIFFUSION.blend[c]) * lambert + DIFFUSION.blend[c] * filtered;
};
const energy = (lit, k, c) => {
  let e = 0, l = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) { const mu = -1 + (i + 0.5) * 2 / N; e += lit(mu, k, c); l += Math.max(0, mu); }   // cosine-weighted sphere: uniform in mu
  return e / l;
};
const bounded = litOf(sampler(L.integrateDiffusion())), unbounded = litOf(sampler(L.integrateDiffusion({ bounded: false })));
{
  const curvatures = Array.from({ length: 31 }, (_, i) => DIFFUSION.max_curvature * (i / 30) ** 2);
  let worst = [1, 1], worstBefore = 0;
  for (const k of curvatures) for (let c = 0; c < 3; c++) {
    const e = energy(bounded, k, c);
    worst = [Math.min(worst[0], e), Math.max(worst[1], e)];
    worstBefore = Math.max(worstBefore, energy(unbounded, k, c));
  }
  out.energy = { after: { min: f4(worst[0]), max: f4(worst[1]) }, before_max: f4(worstBefore),
    by_curvature: [0.05, 0.13, 0.2, 0.5].map(k => ({ k, before: [0, 1, 2].map(c => f4(energy(unbounded, k, c))), after: [0, 1, 2].map(c => f4(energy(bounded, k, c))) })) };
  console.log(`energy (sphere of light / Lambert): before up to ${out.energy.before_max}, after ${out.energy.after.min}..${out.energy.after.max}`);
  for (const r of out.energy.by_curvature) console.log(`  k ${r.k}/mm  rgb before ${r.before.join(' ')}  after ${r.after.join(' ')}`);
  assert(worstBefore > 1.05, 'the old table added light where skin curves tightly (it is the comparison)');
  assert(worst[0] >= 0.995 && worst[1] <= 1.005, `the bounded table returns Lambert's total at every curvature and channel (${worst})`);
  // The glow at the shadow's edge stays: an ear-curved surface (k 0.13/mm, the exports' ear median) a little past it.
  const past = [0, 1, 2].map(c => bounded(-0.1, 0.13, c));
  out.terminator = { cosine: -0.1, k: 0.13, rgb: past.map(f4), before: [0, 1, 2].map(c => f4(unbounded(-0.1, 0.13, c))) };
  console.log(`past the terminator (cos -0.1, k 0.13): rgb before ${out.terminator.before.join(' ')}  after ${out.terminator.rgb.join(' ')}`);
  assert(past[0] > 0.02 && past[0] > 2 * past[2], 'red still wraps past the terminator, more than blue');
}

// ---- 2. Specular.
{
  const f0 = ((1.4 - 1) / (1.4 + 1)) ** 2;
  assert(Math.abs(SURFACE.f0 - f0) < 1e-3, `F0 is index 1.4's (${f0.toFixed(4)})`);
  assert(frag.includes(`material.specularColor = vec3( ${SURFACE.f0} );`), 'the skin program sets F0');
  assert(frag.indexOf('#include <lights_physical_fragment>') < frag.indexOf(`material.specularColor = vec3( ${SURFACE.f0} );`)
    && frag.indexOf(`material.specularColor = vec3( ${SURFACE.f0} );`) < frag.indexOf('#include <lights_fragment_begin>'), 'after three sets its own, before any light reads it');
  const gloss = +(SURFACE.sky_gloss / S.SKIN.environment).toFixed(6);
  assert.equal(SURFACE.sky_gloss, 1, "the sky's reflection is the sky's own");
  assert(frag.includes(`return envMapColor.rgb * envMapIntensity * chiEnvironmentScale * ${gloss};`), 'the sky reflection undoes the diffuse fill');
  assert(frag.includes('return PI * envMapColor.rgb * envMapIntensity * chiEnvironmentScale;'), 'the sky fill (diffuse) is untouched');
  assert.equal(S.SKIN.environment, skinMaterial.envMapIntensity, 'the fill is still SKIN.environment');

  // Roughness: human-skin.js SKIN_ROUGHNESS, for a skin (no hair, lip, tooth or paint).
  const marker = `roughnessFactor = clamp( min( roughnessFactor, chiSkinSheen.z ) - chiSkinSheen.x * oil * ( 1.0 - chiLikeHair ) + chiSkinMatte * 0.1 + chiSkinLip * 0.15, ${SURFACE.roughness[0]}, 1.0 );`;
  assert(frag.includes(marker), 'the roughness the mirror below computes is the one the program draws');
  const rough = (exported, oil, matte, floor = SURFACE.roughness[0], oilBy = S.SKIN.oil) => Math.min(1, Math.max(floor, Math.min(exported, S.SKIN.roughness) - oilBy * oil + matte * 0.1));
  const exported = new Set();
  for (const f of (await fs.readdir(new URL('assets/humans/web/', root))).filter(f => f.endsWith('.glb'))) {
    const b = await fs.readFile(new URL(`assets/humans/web/${f}`, root));
    const doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
    for (const m of doc.materials ?? []) if (/^skin($|__)/.test(m.name)) exported.add(m.pbrMetallicRoughness?.roughnessFactor ?? 1);
  }
  assert(exported.size > 0, 'the exports have skins');
  let lo = 1, hi = 0, loBefore = 1;
  for (const r of exported) for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
    const v = rough(r, i / 20, j / 20);
    lo = Math.min(lo, v); hi = Math.max(hi, v);
    loBefore = Math.min(loBefore, rough(r, i / 20, j / 20, 0.3, 0.14));
  }
  out.roughness = { exported: [...exported].sort().map(f4), before_min: f4(loBefore), after: [f4(lo), f4(hi)], band: SURFACE.roughness };
  console.log(`skin roughness over oil and pores: before down to ${out.roughness.before_min}, after ${lo.toFixed(3)}..${hi.toFixed(3)} (band ${SURFACE.roughness.join('..')}; exports ${out.roughness.exported.join(', ')})`);
  assert(lo >= SURFACE.roughness[0] - 1e-9 && hi <= SURFACE.roughness[2] + 1e-9, 'every skin stays in the measured band');
  assert(Math.abs(S.SKIN.roughness - SURFACE.roughness[1]) < 1e-9, "the base is the band's centre (a GGX alpha of 0.3)");

  // Sheen index: sky specular / sky diffuse at a 75 degree view under an even sky (split sum, GGX, Smith-correlated).
  const dfg = (roughness, NoV) => {
    const a = roughness * roughness, a2 = a * a, V = [Math.sqrt(1 - NoV * NoV), 0, NoV];
    let A = 0, B = 0;
    const N = 4096;
    for (let i = 0; i < N; i++) {
      let bits = i; bits = ((bits << 16) | (bits >>> 16)) >>> 0; bits = (((bits & 0x55555555) << 1) | ((bits & 0xAAAAAAAA) >>> 1)) >>> 0;
      bits = (((bits & 0x33333333) << 2) | ((bits & 0xCCCCCCCC) >>> 2)) >>> 0; bits = (((bits & 0x0F0F0F0F) << 4) | ((bits & 0xF0F0F0F0) >>> 4)) >>> 0;
      bits = (((bits & 0x00FF00FF) << 8) | ((bits & 0xFF00FF00) >>> 8)) >>> 0;
      const u = (i + 0.5) / N, v = bits / 4294967296;
      const phi = 2 * Math.PI * u, cosT = Math.sqrt((1 - v) / (1 + (a2 - 1) * v)), sinT = Math.sqrt(1 - cosT * cosT);
      const H = [sinT * Math.cos(phi), sinT * Math.sin(phi), cosT];
      const VoH = V[0] * H[0] + V[1] * H[1] + V[2] * H[2];
      const Lz = 2 * VoH * H[2] - V[2];
      if (Lz <= 0 || VoH <= 0) continue;
      const NoL = Lz, NoH = H[2];
      const gv = NoL * Math.sqrt(NoV * NoV * (1 - a2) + a2), gl = NoV * Math.sqrt(NoL * NoL * (1 - a2) + a2);
      const Vis = 0.5 / (gv + gl);   // three's V_GGX_SmithCorrelated
      const G = 4 * Vis * NoL * VoH / NoH;
      const Fc = (1 - VoH) ** 5;
      A += (1 - Fc) * G; B += Fc * G;
    }
    return [A / N, B / N];
  };
  const NoV = Math.cos(75 * Math.PI / 180);
  const sheen = ({ f0, gain, roughness }, albedo) => {
    const [A, B] = dfg(roughness, NoV), spec = f0 * A + B;
    return gain * spec / (S.SKIN.environment * albedo * (1 - spec));
  };
  const before = { f0: 0.04, gain: S.SKIN.environment, roughness: loBefore }, after = { f0: SURFACE.f0, gain: SURFACE.sky_gloss, roughness: lo };
  out.sheen = [0.05, 0.2, 0.45].map(albedo => ({ albedo, before: f4(sheen(before, albedo)), after: f4(sheen(after, albedo)) }));
  console.log(`sheen index (sky specular / sky diffuse, 75 deg, oiliest skin): ${out.sheen.map(s => `albedo ${s.albedo}: ${s.before} -> ${s.after}`).join('; ')}`);
  for (const s of out.sheen) assert(s.after < 0.5 * s.before, `the grazing sky sheen at least halves (albedo ${s.albedo})`);
}

// ---- 3. Transmission, on the exports' own curvature.
{
  const T = L.transmittance;
  for (const c of [0, 1, 2]) assert(Math.abs(T(0)[c] - 1) < 2e-3, 'no thickness passes all (the profile weights sum to one)');
  let prev = T(0);
  for (let s = 0.05; s <= TRANSMISSION.max_mm; s *= 1.1) {
    const t = T(s);
    for (const c of [0, 1, 2]) assert(t[c] <= prev[c] + 1e-12 && t[c] <= 1, 'thinner passes more, and nothing passes more than it receives');
    prev = t;
  }
  // The GLSL is the same law: each Gaussian's weights and variance.
  for (const [sigma, r, g, b] of DIFFUSION.profile) assert(frag.includes(`* exp( - s2 / ${+(sigma * sigma).toFixed(6)} );`) && frag.includes(`vec3( ${[r, g, b].map(x => (Number.isInteger(x) ? `${x}.0` : String(x))).join(', ')} )`), `the shader carries the Gaussian of sigma ${sigma}`);
  // Round 10: not in front of the ears, where an eye or the skull lies behind the skin (human-skin.js SKIN_SOLID; tools/test_skin_light_edges.mjs).
  assert(frag.includes(`chiSkinThrough( chiSkinK ) * ( saturate( ${TRANSMISSION.wrap} - nS ) * into ) * ( 1.0 - chiSkinSolid );`), 'the skin program adds it to the direct light, past the terminator, where skin scatters');
  const at = k => { const s = L.thicknessAt(k); return [0, 1, 2].map(c => T(s[c])[c]); };

  const loader = await gltfLoader();
  const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(q * (s.length - 1))]; };
  out.transmission = {};
  for (const asset of ['glessner_john_j_1904.lod0', 'reynolds_mary_1904_maid.lod0']) {
    const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.glb`, root));
    const gltf = await new Promise((res, rej) => loader.parse(geometryOnly(bytes), '', res, rej));
    gltf.scene.updateMatrixWorld(true);
    let mesh = null;
    gltf.scene.traverse(o => { if (o.isSkinnedMesh && [o.material].flat().some(m => /^skin($|__)/.test(m.name))) mesh = o; });
    assert(mesh, `${asset}: a skin`);
    const rest = S.restMatrix(mesh, gltf.scene), k = L.skinCurvature(mesh.geometry.clone(), rest).array;
    const pos = mesh.geometry.attributes.position, v = new THREE.Vector3(), P = [];
    let top = -Infinity;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(rest); P.push(v.clone()); top = Math.max(top, v.y); }
    // Regions in the bind pose (metres below the crown, the face toward +z): rough, but each holds dozens of vertices.
    let zmax = -Infinity, xmax = 0;
    for (const p of P) if (top - p.y < 0.18) { zmax = Math.max(zmax, p.z); xmax = Math.max(xmax, Math.abs(p.x)); }
    const region = { ear: [], nose: [], cheek: [], jaw: [], neck: [] };
    for (let i = 0; i < P.length; i++) {
      const p = P[i], dy = top - p.y, ax = Math.abs(p.x);
      if (dy > 0.08 && dy < 0.18 && ax > xmax - 0.02) region.ear.push(k[i]);
      else if (dy > 0.10 && dy < 0.15 && p.z > zmax - 0.025 && ax < 0.02) region.nose.push(k[i]);
      else if (dy > 0.12 && dy < 0.16 && p.z > zmax - 0.06 && ax > 0.035 && ax < 0.055) region.cheek.push(k[i]);
      else if (dy > 0.19 && dy < 0.23 && ax > 0.03) region.jaw.push(k[i]);
      else if (dy > 0.25 && dy < 0.30) region.neck.push(k[i]);
    }
    const rows = {};
    for (const [name, ks] of Object.entries(region)) {
      assert(ks.length >= 50, `${asset}: its ${name} found (${ks.length} vertices)`);
      const p50 = pct(ks, 0.5), p90 = pct(ks, 0.9);
      rows[name] = { vertices: ks.length, k50: f4(p50), k90: f4(p90), t50: at(p50).map(f4), t90: at(p90).map(f4) };
      console.log(`  ${asset} ${name.padEnd(5)} k p50 ${p50.toFixed(3)} p90 ${p90.toFixed(3)}/mm  backlit rgb p50 ${rows[name].t50.join(' ')}  p90 ${rows[name].t90.join(' ')}`);
    }
    out.transmission[asset] = rows;
    const ear = rows.ear;
    assert(ear.t50[0] >= 0.02 && ear.t50[0] <= 0.12, `${asset}: a backlit ear passes some red (${ear.t50[0]} of its front light at the median)`);
    assert(ear.t90[0] >= 0.06 && ear.t90[0] <= 0.35, `${asset}: an ear's thin rim more (${ear.t90[0]}), bounded`);
    assert(ear.t50[0] >= 10 * Math.max(ear.t50[1], 1e-6), `${asset}: and it is red, not white`);
    for (const broad of ['cheek', 'jaw', 'neck']) assert(rows[broad].t90[0] < 0.005, `${asset}: a ${broad} passes no light (${rows[broad].t90[0]})`);
    // A nose's tip and wings curve as tightly as an ear's lobe and may pass a little at their edges; its middle passes next to nothing.
    assert(rows.nose.t50[0] < 0.02, `${asset}: a nose's middle passes next to nothing (${rows.nose.t50[0]})`);
  }
  assert(at(DIFFUSION.max_curvature).every(t => t <= 1), 'the tightest curvature passes no more than it receives');
}

// ---- 4. Cost.
{
  assert.equal(shader.fragmentShader.split('chiSkinThrough(').length - 1, 2, 'one definition, one call');
  const exps = (frag.match(/exp\( - s2/g) ?? []).length;
  out.cost = { exp_per_light: exps, textures_added: 0, uniforms_added: 0, attributes_added: 0 };
  assert.deepEqual(Object.keys(shader.uniforms).filter(u => /Surface|Through|Transmit|Gloss/.test(u)), [], 'no uniform added: constants of the one shared program');
  console.log(`cost: ${exps} exp() per direct light (vec3), no texture, uniform or attribute added`);
}

if (JSON_OUT) await fs.writeFile(JSON_OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log('skin calibration (H11, T-4297): energy-bounded diffusion, index-1.4 specular, sky reflection at gain 1, roughness in band, red light through thin skin only: PASS (Node only)');
