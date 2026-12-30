// A far street tree is a picture of the near one (tree-cards.js). Renders a real wood in Chrome:
// at the hand-over the picture covers the ground its mesh does, in its colour, leafed and bare;
// and retaking the pictures leaves the live meshes whole after a phone has let go of its arrays.
// Not a gate step (check.sh runs without a browser). About 20 s: node tools/test_tree_cards_browser.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const server = http.createServer((req, res) => {
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html');
    res.end('<link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>');
    return;
  }
  const file = req.url.startsWith('/assets/') ? path.join(root, req.url) : path.join(root, 'renderers/web', req.url.split('?')[0]);
  if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || /GL_INVALID|WebGL: INVALID/.test(m.text())) errors.push(m.text().slice(0, 600)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const rows = await page.evaluate(async () => {
    const THREE = await import('three');
    const { TreeInstances, createGrownTreeMaterials } = await import('/js/tree-instances.js');
    const { patchTreeWind, TREE_ALPHA_CUTOFF } = await import('/js/tree-surface.js');
    const { SPECIES } = await import('/js/trees.js');
    const { seasonUniforms } = await import('/js/season.js');
    const { releaseAfterUpload } = await import('/js/upload-release.js');
    const S = 400, out = [];
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(S, S);
    const gl = renderer.getContext();
    const shot = (scene, camera) => {
      renderer.render(scene, camera);
      const px = new Uint8Array(S * S * 4); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
    // Where a picture differs from the empty scene: its cover, the light it takes from
    // the sky (summed, so a soft edge counts for its share), and a 10 px map of where.
    const read = (px, empty) => {
      const cells = new Float32Array(1600), rgb = [0, 0, 0]; let n = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        if (Math.abs(px[i] - empty[i]) + Math.abs(px[i + 1] - empty[i + 1]) + Math.abs(px[i + 2] - empty[i + 2]) < 20) continue;
        n++; cells[Math.floor(y / 10) * 40 + Math.floor(x / 10)] += 0.01;
        for (let c = 0; c < 3; c++) rgb[c] += empty[i + c] - px[i + c];
      }
      return { n, rgb, cells };
    };
    const alike = (a, b) => { let lo = 0, hi = 0; for (let i = 0; i < 1600; i++) { lo += Math.min(a[i], b[i]); hi += Math.max(a[i], b[i]); } return lo / hi; };
    for (const detail of ['full', 'light']) for (const bare of [false, true]) {
      const mid = detail === 'light' ? 32 : 44;
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb4cadb);
      scene.add(new THREE.HemisphereLight(0xdcecff, 0x5b6549, 2.2));
      const sun = new THREE.DirectionalLight(0xfff2d6, 3); sun.position.set(20, 30, 12); scene.add(sun);
      const mats = await createGrownTreeMaterials({ assetBase: new URL('/assets/', location.href), uWind: { value: 0 },
        patchWind: patchTreeWind, lowSpec: detail === 'light', alphaCutoff: TREE_ALPHA_CUTOFF, fade: true });
      const spec = { ...SPECIES.ulmus_americana, speciesId: 'ulmus_americana', arch: 'ulmus_americana_vase', conf: 1, crownW: null,
        form: 'gallery', h: [17, 19], dbh: [0.45, 0.7], spreadK: 0.85, boleK: 0.48, puffs: 8, lean: 0.05 };
      const wood = new TreeInstances({ level: detail, shadowM: mid, name: 'street-trees', variants: () => 2, fadeS: 0,
        levels: { [detail]: { near: 6, mid, distant: 420 } } });
      wood.add(spec, 0, 0, 0, 1, { variant: 0 }); wood.add(spec, 1000, 0, 0, 1, { variant: 1 });
      let pictures = 0;
      const target = renderer.getRenderTarget(), auto = renderer.autoClear;
      const afterTreePicture = async () => {
        if (renderer.getRenderTarget() !== target || renderer.autoClear !== auto) throw new Error('unrestored tree bake');
        pictures++;
      };
      const forest = await wood.build({ ...mats, cards: { renderer, afterTreePicture }, checkpoint: () => null, season: bare ? { leafCover: 0 } : {} });
      if (!pictures || pictures !== forest.cards.count) throw new Error('missing tree picture pause');
      scene.add(forest.group);
      releaseAfterUpload(scene, { [forest.group.name]: [] });   // a phone lets go of the page's copy
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 3000);
      camera.position.set(0, 1.7, mid + 1); camera.lookAt(0, 9.5, 0); camera.updateMatrixWorld();
      const as = (d) => { forest.update(new THREE.Vector3(0, 1.7, d), 0.016); forest.settle?.(); return forest.stats.mid + forest.stats.near; };
      const cardsAt = () => { const m = forest.group.children.find((c) => /-cards$/.test(c.name)); return m.geometry.attributes.aCardA.data.array[4] > 0; };
      forest.group.visible = false; const empty = shot(scene, camera); forest.group.visible = true;
      const meshes = as(mid - 8), mesh = read(shot(scene, camera), empty), meshIsCard = cardsAt();
      const far = as(mid + 20), card = read(shot(scene, camera), empty), cardIsCard = cardsAt();
      // The season moves: the pictures are taken again, a tree a frame, over live and released buffers.
      const released = Object.values(forest.batches.shade.wood.geometry.attributes).every((a) => !a.array?.length);
      const bakes = forest.cards.stats.bakes, was = seasonUniforms.uChiDry.value;
      seasonUniforms.uChiDry.value = was + 0.1;
      as(mid + 21);
      for (let i = 0; i < 200 && forest.cards.stats.bakes === bakes; i++) await new Promise((r) => setTimeout(r, 20));
      const card2 = read(shot(scene, camera), empty); as(mid - 8);
      const mesh2 = read(shot(scene, camera), empty);
      seasonUniforms.uChiDry.value = was;
      // The fire goes through: the wood alone, charred, in its own small sheet.
      const bytes = forest.cards.stats.bytes, retaken = forest.cards.stats.bakes - bakes; let burnt = null;
      if (!bare) {
        forest.setBare(() => true);
        for (let i = 0; i < 200 && forest.cards.stats.bakes < bakes + 2; i++) await new Promise((r) => setTimeout(r, 20));
        as(mid - 8); const m = read(shot(scene, camera), empty); as(mid + 20); const c = read(shot(scene, camera), empty);
        burnt = { cover: c.n / m.n, place: alike(c.cells, m.cells), light: c.rgb.map((v, k) => +(v / m.rgb[k]).toFixed(2)),
          leafed: m.n / mesh.n, more: forest.cards.stats.bytes / bytes };
      }
      out.push({ detail, bare, meshes, meshIsCard, far, cardIsCard, released, retaken,
        cover: card.n / mesh.n, place: alike(card.cells, mesh.cells), light: card.rgb.map((v, c) => +(v / mesh.rgb[c]).toFixed(2)),
        meshAfter: mesh2.n / mesh.n, cardAfter: card2.n / card.n, bytes, burnt });
      scene.remove(forest.group); forest.dispose();
    }
    return out;
  });
  for (const r of rows) {
    const what = `${r.detail}, ${r.bare ? 'bare' : 'in leaf'}`;
    console.log(what, JSON.stringify(r));
    assert.ok(r.meshes === 1 && !r.meshIsCard && r.far === 0 && r.cardIsCard, `${what}: the mesh near, its picture past the ring`);
    assert.ok(r.cover > 0.9, `${what}: the picture covers ${r.cover.toFixed(2)} of what the mesh does`);
    assert.ok(r.place > (r.bare ? 0.5 : 0.7), `${what}: leaves and limbs stand in the same places (${r.place.toFixed(2)})`);
    r.light.forEach((v) => assert.ok(v > 0.75 && v < 1.3, `${what}: it stands as dark against the sky, ${r.light}`));
    assert.ok(r.released && r.retaken === 1, `${what}: retaken over released arrays`);
    assert.ok(Math.abs(r.meshAfter - 1) < 0.05, `${what}: the mesh is whole after a retake (${r.meshAfter.toFixed(2)})`);
    assert.ok(Math.abs(r.cardAfter - 1) < 0.1, `${what}: so is its picture (${r.cardAfter.toFixed(2)})`);
    if (r.burnt) {
      assert.ok(r.burnt.leafed < 0.6, `${what}: the fire takes the leaves (${r.burnt.leafed.toFixed(2)})`);
      assert.ok(r.burnt.cover > 0.8 && r.burnt.place > 0.5, `${what}: burnt, its limbs stand where the mesh's do (${r.burnt.cover.toFixed(2)}, ${r.burnt.place.toFixed(2)})`);
      r.burnt.light.forEach((v) => assert.ok(v > 0.75 && v < 1.3, `${what}: burnt, it is as dark, ${r.burnt.light}`));
      assert.ok(r.burnt.more < 1.5, `${what}: the burnt trees' pictures are a small sheet beside the leafed ones (${r.burnt.more.toFixed(2)})`);
    }
  }
  assert.deepEqual([...new Set(errors)], []);
  console.log('TREE CARDS BROWSER PASS');
} finally { await browser.close(); server.close(); }
