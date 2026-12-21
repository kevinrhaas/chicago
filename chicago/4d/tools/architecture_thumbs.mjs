// Regenerate the Architecture contact sheet after furniture changes.
// Run with node tools/architecture_thumbs.mjs. No network or site build needed.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { standInFurnitureMedia } from './furniture_media_stand_in.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const out = root + 'renderers/web/architecture/';
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await standInFurnitureMedia(page);
  await page.route('http://localhost/**', route => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (!path) return route.fulfill({ contentType: 'text/html', body:
      '<script type="importmap">{"imports":{"three":"/walk/vendor/three-0.185.1/three.module.js"}}</script>' });
    return route.fulfill({ path: root + path.replace(/^walk\//, 'renderers/web/') });
  });
  await page.goto('http://localhost/');
  const { ids, sheet } = await page.evaluate(async () => {
    const T = await import('three');
    const { GLTFLoader } = await import('/walk/vendor/three-0.185.1/addons/loaders/GLTFLoader.js');
    const { furnitureModel } = await import('/walk/architecture/furniture.js');
    const kit = await (await fetch('/interiors/furniture/models.json')).json();
    const ids = Object.keys(kit.models);
    const loader = new GLTFLoader();
    const renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setSize(400, 300);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const canvas = document.createElement('canvas');
    // Keep the 4:3 sheet within the Pages budget. Detail views use the original GLBs.
    const w = 144, h = 108;
    canvas.width = 20 * w;
    canvas.height = Math.ceil(ids.length / 20) * h;
    const ctx = canvas.getContext('2d');
    const scene = new T.Scene();
    scene.background = new T.Color('#e4dfd4');
    const key = new T.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 6, 4);
    scene.add(key, new T.HemisphereLight(0xffffff, 0xb6afa6, 2.4));
    const camera = new T.OrthographicCamera(-1, 1, .75, -.75, .001, 100);
    camera.position.set(3, 2.2, 5);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    for (const [i, id] of ids.entries()) {
      const { scene: object, detailed } = await furnitureModel(kit, id, loader);
      if (!detailed && kit.models[id].glb) throw Error('Missing GLB for ' + id);
      scene.add(object);
      object.position.sub(new T.Box3().setFromObject(object).getCenter(new T.Vector3()));
      const size = new T.Box3().setFromObject(object).applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3());
      camera.zoom = 0.9 * Math.min(2 / size.x, 1.5 / size.y);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, i % 20 * w, Math.floor(i / 20) * h, w, h);
      scene.remove(object);
      object.traverse(m => { m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); });
    }
    return { ids, sheet: canvas.toDataURL('image/webp', .74).split(',')[1] };
  });
  fs.writeFileSync(out + 'pieces.webp', Buffer.from(sheet, 'base64'));
  fs.writeFileSync(out + 'pieces.json', JSON.stringify(ids) + '\n');
} finally {
  await browser.close();
}
