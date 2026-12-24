// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-cloth-worker.js — a source worked as cloth off the page's thread (T-3553).
 *
 * The same file, the same loader and the same passes, in the same order, as humans.js
 * `createHumanAssets` dress(): the page sends the GLB's bytes, this parses them (pictures
 * stood in by blank textures: no pass reads a pixel, only whether a picture is there), works
 * the cloth start to finish without slicing, and sends back what changed
 * (human-cloth-delta.js), its buffers transferred, not copied. tools/test_human_cloth_worker.mjs
 * holds the order of the passes here to humans.js's, so the two cannot drift apart.
 *
 * A module worker does not see the page's import map, and the passes import 'three' by its
 * bare name; so each module is fetched once, its imports pointed at the modules already
 * rewritten (blob URLs), and imported from there. The page hands over where 'three' and
 * 'three/addons/' live (its import map, resolved).
 */
const SPEC = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\2/g;
const MODULE = /^(?:\.{1,2}\/|\/|https?:|three(?:\/|$))/;
const made = new Map();
let map = null;

function resolve(spec, from) {
  if (spec === 'three') return map.three;
  if (spec.startsWith('three/addons/')) return new URL(spec.slice('three/addons/'.length), map.addons).href;
  return new URL(spec, from).href;
}

function blobOf(url, chain = []) {
  if (chain.includes(url)) return Promise.reject(new Error(`cloth worker: an import cycle at ${url}`));
  let p = made.get(url);
  if (p) return p;
  p = (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`cloth worker: ${res.status} for ${url}`);
    const src = await res.text();
    // Imports are read from the code, not its comments (GLTFLoader's own usage example names it).
    const code0 = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const specs = [...new Set([...code0.matchAll(SPEC)].map((m) => m[3]).filter((s) => MODULE.test(s)))];
    const to = new Map(await Promise.all(specs.map(async (s) => [s, await blobOf(resolve(s, url), [...chain, url])])));
    const code = src.replace(SPEC, (all, pre, q, s) => (to.has(s) ? pre + q + to.get(s) + q : all));
    return URL.createObjectURL(new Blob([`${code}\n//# sourceURL=${url}`], { type: 'text/javascript' }));
  })();
  made.set(url, p);
  return p;
}
const load = async (url) => import(await blobOf(url));

let kit = null;
async function setup() {
  const here = (name) => new URL(`./${name}`, self.location.href).href;
  const [THREE, { GLTFLoader }, { MeshoptDecoder }, drape, fair, trim, layover, pits, collar, coat, sleeve, tailor, regulars, frock, gown, waist, seat, silver, delta, menswear, hands, ease, hem] = await Promise.all([
    load(map.three), load(resolve('three/addons/loaders/GLTFLoader.js')), load(resolve('three/addons/libs/meshopt_decoder.module.js')),
    ...['human-drape.js', 'human-fair.js', 'human-trim.js', 'human-layover.js', 'human-pits.js', 'human-collar.js', 'human-coat.js',
      'human-sleeve.js', 'human-tailor-1835.js', 'human-regulars.js', 'human-frockcoat.js', 'human-gown.js', 'human-waist.js',
      'human-seat.js', 'human-silver.js', 'human-cloth-delta.js', 'human-menswear.js', 'human-hands.js', 'human-ease.js', 'human-hem.js'].map((f) => load(here(f))),
  ]);
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // Every picture a blank texture: the bytes are never decoded, and a material that had a
  // picture still has one (a pass may ask whether it does). The page's own parse keeps the real ones.
  loader.register((parser) => {
    const get = parser.getDependency.bind(parser);
    parser.getDependency = (type, index) => (type === 'texture' ? Promise.resolve(new THREE.Texture()) : get(type, index));
    return { name: 'chicago_blank_pictures' };
  });
  kit = {
    THREE, loader, ...delta, menswear,
    drapeGarmentsSteps: drape.drapeGarmentsSteps, settleOnBodySteps: drape.settleOnBodySteps, bindLayersSteps: drape.bindLayersSteps,
    cullHiddenSteps: drape.cullHiddenSteps, fairOuterSteps: fair.fairOuterSteps, refineTrimsSteps: trim.refineTrimsSteps,
    layOverSteps: layover.layOverSteps, tuckPitsSteps: pits.tuckPitsSteps, dressCollars: collar.dressCollars, fitCoats: coat.fitCoats,
    fitSleeves: sleeve.fitSleeves, tailor1835: tailor.tailor1835, fitRegulars: regulars.fitRegulars, fitFrockCoat: frock.fitFrockCoat,
    fitGown: gown.fitGown, fitWaist: waist.fitWaist, easeSeats: seat.easeSeats, engraveSilver: silver.engraveSilver,
    markTies: menswear.markTies, coverGlovedHandsSteps: hands.coverGlovedHandsSteps, easeCloth: ease.easeCloth, hemSkirts: hem.hemSkirts,
  };
  return kit;
}

const run = (steps) => { for (;;) { const n = steps.next(); if (n.done) return n.value; } };

/** humans.js createHumanAssets dress(), pass for pass (tools/test_human_cloth_worker.mjs). */
function dress(gltf, sceneId, k) {
  const { THREE, drapeGarmentsSteps, dressCollars, easeSeats, fitCoats, fitSleeves, tailor1835, fitRegulars, fitFrockCoat, fitGown, fitWaist,
    engraveSilver, markTies, fairOuterSteps, refineTrimsSteps, settleOnBodySteps, layOverSteps, tuckPitsSteps, bindLayersSteps, cullHiddenSteps, coverGlovedHandsSteps, easeCloth, hemSkirts } = k;
  run(drapeGarmentsSteps(gltf.scene));
  dressCollars(gltf.scene);
  easeSeats(gltf.scene);
  fitCoats(gltf.scene);
  fitSleeves(gltf.scene);
  tailor1835(gltf.scene);
  easeCloth(gltf.scene);
  fitRegulars(gltf.scene, { sceneId });
  markTies(gltf.scene); fitFrockCoat(gltf.scene);
  fitGown(gltf.scene);
  fitWaist(gltf.scene);
  hemSkirts(gltf.scene, { sceneId });
  engraveSilver(gltf.scene);
  run(fairOuterSteps(gltf.scene));
  run(refineTrimsSteps(gltf.scene));
  run(settleOnBodySteps(gltf.scene));
  run(layOverSteps(gltf.scene));
  run(tuckPitsSteps(gltf.scene, gltf.animations, THREE));
  run(bindLayersSteps(gltf.scene));
  run(cullHiddenSteps(gltf.scene));
  run(coverGlovedHandsSteps(gltf.scene));   // T-3903: skin under a closed glove
  return gltf;
}

let ready = null;
self.onmessage = async ({ data }) => {
  const { id, bytes, base, sceneId } = data;
  try {
    map ??= data.map;
    ready ??= setup();
    const k = await ready;
    const t0 = performance.now();
    const gltf = await k.loader.parseAsync(bytes, base);
    gltf.parser = null;
    const before = k.clothBefore(gltf);
    dress(gltf, sceneId, k);
    const { delta, transfer } = k.takeCloth(gltf, before);
    const ms = performance.now() - t0;
    // T-4359. Snapshot the unaltered cloth delta first. The page and the
    // shared bake each add the tie and sack coat to their own fitted parse.
    // A missing optional module must never discard successful clothing work.
    let baked = null;
    if (typeof data.crowdRun === 'boolean') {
      const start = performance.now();
      try {
        const { packCrowdBody } = await load(new URL('./crowd-body.js', self.location.href).href);
        k.menswear.splitLapelSilk(gltf.scene);
        k.menswear.cutSackSkirts(gltf.scene);
        const result = packCrowdBody(gltf, data.crowdRun, data.crowdSeat === true); // T-4319: and the seated frame
        if (result) {
          baked = { packet: result.packet, ms: performance.now() - start };
          transfer.push(...result.transfer);
        }
      } catch (error) { baked = { error: String(error?.message ?? error) }; }
    }
    self.postMessage({ id, ok: true, delta, ms, baked }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message ?? err) });
  }
};
