// A tree's far picture (tree-cards.js) beside the mesh it was taken from, at the same spot, under
// the same sun: rows mesh / card / the old `far` template, columns distance or bearing.
// QA_OUT=/path [QA_SPECIES=elm,maple] [QA_DETAIL=full] [QA_SEASON=summer] [QA_VIEW=distance|turn|rise|sun]
// Writes a contact sheet per species and prints each pair's cover and mean colour. A fixture, not a
// historical scene or a frame-rate benchmark.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(new URL('..', import.meta.url).pathname);
const env = process.env, out = env.QA_OUT;
if (!out) throw Error('QA_OUT required');
fs.mkdirSync(out, { recursive: true });
const opt = { detail: env.QA_DETAIL || 'full', season: env.QA_SEASON || 'summer', view: env.QA_VIEW || 'distance' };
const server = http.createServer((req, res) => {
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html');
    res.end('<link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>');
    return;
  }
  const file = req.url.startsWith('/assets/') ? path.join(root, req.url) : path.join(root, 'renderers/web', req.url);
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('missing'); return; }
  res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 3000)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  for (const species of (env.QA_SPECIES || 'elm').split(',')) {
    const r = await page.evaluate(async ({ species, detail, season, view }) => {
      const THREE = await import('three');
      const { createGrownTreeMaterials } = await import('/js/tree-instances.js');
      const { patchTreeWind, TREE_ALPHA_CUTOFF } = await import('/js/tree-surface.js');
      const { buildTreeTemplate } = await import('/js/tree-model.js');
      const { applySeasonLook, SEASON_CROWN } = await import('/js/season.js');
      const { SPECIES } = await import('/js/trees.js');
      const { createTreeCards, createCardDraw, writeCard, cardShape, setCardEye } = await import('/js/tree-cards.js');
      applySeasonLook(season);
      const light = detail === 'light';
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      const W = 1000, H = 800; renderer.setSize(W, H); renderer.shadowMap.enabled = true;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb4cadb);
      scene.fog = new THREE.Fog(0xb4cadb, 300, 4000);
      scene.add(new THREE.HemisphereLight(0xdcecff, 0x5b6549, 2.2));
      const sun = new THREE.DirectionalLight(0xfff2d6, 3); sun.castShadow = true;
      Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 24, bottom: -18, near: 0.1, far: 120 });
      sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.025; scene.add(sun);
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x69794f, roughness: 1 }));
      ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
      const mats = await createGrownTreeMaterials({ assetBase: new URL('/assets/', location.href), uWind: { value: 0 },
        patchWind: patchTreeWind, lowSpec: light, alphaCutoff: TREE_ALPHA_CUTOFF, fade: true });
      const id = { elm: 'ulmus_americana', maple: 'acer_saccharinum', cottonwood: 'populus_deltoides', oak: 'quercus_alba', willow: 'salix_nigra', cedar: 'thuja_occidentalis' }[species] ?? species;
      const spec = { ...SPECIES[id], speciesId: id, conf: 1, crownW: null, form: 'gallery', h: [18, 18], lean: 0.05,
        ...(id === 'ulmus_americana' ? { arch: 'ulmus_americana_vase', dbh: [0.45, 0.7], spreadK: 0.85, boleK: 0.48, puffs: 8 } : {}) };
      const o = { conf: 1, season: SEASON_CROWN[season] ?? {}, coarse: light, ...(season === 'winter' ? { leafCover: 0 } : {}) };
      const mid = buildTreeTemplate(spec, 12345, 'mid', o);
      const far = buildTreeTemplate(spec, 12345, 'far', { ...o, skeleton: mid.skeleton });
      const part = (g) => ({ geometry: g, start: 0, count: g.index.count });
      const cards = await createTreeCards({ renderer, woodMat: mats.woodMat, leafMat: mats.leafMat, detail,
        templates: [{ wood: part(mid.wood), leaves: part(mid.leaves), shape: cardShape(mid.wood, mid.leaves, mid.height, light ? 32 : 44) }] });
      const K = 18 / mid.height, group = (t) => {
        const g = new THREE.Group();
        for (const [geo, m, d] of [[t.wood, mats.woodMat, mats.woodDepth], [t.leaves, mats.leafMat, mats.leafDepth]]) {
          const mesh = new THREE.Mesh(geo, m); mesh.customDepthMaterial = d; mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
        }
        g.scale.setScalar(K); return g;
      };
      const draw = createCardDraw(cards, 1, { conf: 1 });
      const rows = [['mesh', group(mid)], ['card', draw.mesh], ['old far', group(far)]];
      for (const [, g] of rows) scene.add(g);
      const cols = view === 'turn' ? Array.from({ length: 8 }, (_, i) => ({ d: 46, yaw: i * Math.PI / 28, el: 0, sun: 0.9 }))
        : view === 'rise' ? [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1.1, 1.5].map((el) => ({ d: 60, yaw: 0.3, el, sun: 0.9 }))
          : view === 'sun' ? Array.from({ length: 8 }, (_, i) => ({ d: 46, yaw: 0.2, el: 0, sun: i * Math.PI / 4 }))
            : [32, 46, 70, 110, 180, 300, 600, 1200].map((d) => ({ d, yaw: 0.2, el: 0, sun: 0.9 }));
      const cell = 260, sheet = document.createElement('canvas'); sheet.width = cols.length * cell; sheet.height = rows.length * cell;
      const cx = sheet.getContext('2d'), read = [];
      const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 5000);
      for (let c = 0; c < cols.length; c++) {
        const { d, yaw, el, sun: sa } = cols[c];
        camera.position.set(0, el ? 9 + Math.sin(el) * d : 1.7, Math.cos(el) * d); camera.lookAt(0, 9, 0); camera.updateMatrixWorld();
        sun.position.set(Math.sin(sa) * 30, 34, Math.cos(sa) * 30); setCardEye(camera.position);
        rows[0][1].rotation.y = yaw; rows[2][1].rotation.y = yaw;
        writeCard(draw.array, 0, { x: 0, y: 0, z: 0, yaw, w: K, k: K, row: 0 }); draw.buffer.needsUpdate = true; draw.mesh.geometry.instanceCount = 1;
        const span = Math.max(24, 21 / (2 * d * Math.tan(Math.PI / 6)) * H);
        const back = {};
        for (const show of ['none', 'mesh', 'card', 'old far']) {
          for (const [name, g] of rows) g.visible = name === show;
          renderer.render(scene, camera);
          if (show === 'none') { const k = document.createElement('canvas'); k.width = W; k.height = H; const kx = k.getContext('2d', { willReadFrequently: true }); kx.drawImage(renderer.domElement, 0, 0); back.px = kx.getImageData(0, 0, W, H).data; back.cx = kx; continue; }
          const r = rows.findIndex((x) => x[0] === show);
          cx.imageSmoothingEnabled = false;
          cx.drawImage(renderer.domElement, W / 2 - span / 2, H / 2 - span / 2, span, span, c * cell, r * cell, cell - 2, cell - 2);
          back.cx.drawImage(renderer.domElement, 0, 0);
          const px = back.cx.getImageData(0, 0, W, H).data; let n = 0, s = [0, 0, 0];
          for (let y = 0; y < Math.floor(H / 2 + span * .3); y++) for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4, e = Math.abs(px[i] - back.px[i]) + Math.abs(px[i + 1] - back.px[i + 1]) + Math.abs(px[i + 2] - back.px[i + 2]);
            if (e > 12) { n++; for (let q = 0; q < 3; q++) s[q] += px[i + q]; }
          }
          read.push(`${show.padEnd(8)} col ${c} cover ${(n / span / span).toFixed(3)} rgb ${s.map((v) => Math.round(v / Math.max(1, n))).join(',')}`);
        }
      }
      const sheets = (light ? [] : [cards.map, cards.aux]).map((rt) => {
        const px = new Uint8Array(rt.width * rt.height * 4); renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px);
        const k = document.createElement('canvas'); k.width = rt.width; k.height = rt.height;
        const im = k.getContext('2d').createImageData(rt.width, rt.height);
        for (let y = 0; y < rt.height; y++) im.data.set(px.subarray(y * rt.width * 4, (y + 1) * rt.width * 4), (rt.height - 1 - y) * rt.width * 4);
        for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
        k.getContext('2d').putImageData(im, 0, 0); return k.toDataURL('image/png');
      });
      return { sheets, url: sheet.toDataURL('image/png'), read, stats: cards.stats, tris: [mid, far].map((t) => (t.wood.index.count + t.leaves.index.count) / 3), shape: cards.shapes[0] };
    }, { species, ...opt });
    fs.writeFileSync(path.join(out, `cards-${species}-${opt.detail}-${opt.season}-${opt.view}.png`), Buffer.from(r.url.split(',')[1], 'base64'));
    r.sheets.forEach((u, i) => fs.writeFileSync(path.join(out, `sheet-${species}-${i}.png`), Buffer.from(u.split(',')[1], 'base64')));
    console.log(species, JSON.stringify(r.stats), 'mesh/far triangles', r.tris.join('/'), JSON.stringify(r.shape));
    console.log(r.read.join('\n'));
  }
} finally { await browser.close(); server.close(); }
if (errors.length) { console.log([...new Set(errors)].join('\n').slice(0, 9000)); process.exitCode = 1; }
