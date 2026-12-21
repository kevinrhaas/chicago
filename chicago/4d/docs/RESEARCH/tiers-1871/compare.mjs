// SPDX-License-Identifier: GPL-3.0-or-later
// T-4488. Run in chicago/4d after publishing. Compares silhouettes, without
// allowing changes in the room light or exposure to count as lost geometry.
import { createServer } from 'node:http';
import { createReadStream, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, sep, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const pw = await Promise.resolve()
  .then(() => createRequire(import.meta.url)('playwright'))
  .catch(
    () => import(resolve(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'playwright/index.js')),
  );
const root = resolve('../../site/4d'),
  out = resolve(process.argv[2] || '/tmp/tiers-1871');
mkdirSync(out, { recursive: true });
const models = [
  ['wrights_stable', [-0.27, 1]],
  ['north_presbyterian_church', [-1, 1]],
  ['st_pauls_universalist_church', [1, -0.4]],
  ['field_leiter', [-1, -0.4]],
  ['great_central_depot', [-0.05, -1]],
  ['clark_bridge', [1, 0.7]],
].map(([name, direction]) => {
  const path =
    name === 'clark_bridge' ? null : JSON.parse(readFileSync('data/sidecars/1871/' + name + '_1871.json')).asset;
  return { name, direction, path };
});
const server = createServer((req, res) => {
  if (req.url === '/')
    return res
      .writeHead(200, { 'content-type': 'text/html' })
      .end(
        '<!DOCTYPE html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/walk/vendor/three-0.185.1/three.module.js","three/addons/":"/walk/vendor/three-0.185.1/addons/"}}</script>',
      );
  const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(root + sep) || !existsSync(file)) return res.writeHead(404).end();
  const mime = {
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.wasm': 'application/wasm',
    '.glb': 'model/gltf-binary',
  };
  res.writeHead(200, {
    'content-type': mime[extname(file)] || 'application/octet-stream',
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await pw.chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const results = [];
try {
  for (const [width, height] of [
    [390, 780],
    [1280, 800],
  ]) {
    for (let pass = 1; pass <= 2; pass++) {
      const context = await browser.newContext({
        viewport: { width, height },
        isMobile: width === 390,
        serviceWorkers: 'block',
      });
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('response', (r) => {
        if (!r.ok()) errors.push(r.url());
      });
      await page.goto('http://127.0.0.1:' + server.address().port, { timeout: 120000 });
      await page.evaluate(
        async ({ width, height }) => {
          const T = await import('three');
          const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
          const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js');
          const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
          const { collectHouseFrames, bridgeHouses } = await import('/walk/js/bridge-houses-1871.js');
          const renderer = new T.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
          renderer.setSize(width, height);
          const gl = renderer.getContext(),
            pixels = new Uint8Array(width * height * 4);
          const loader = new GLTFLoader()
            .setMeshoptDecoder(MeshoptDecoder)
            .setKTX2Loader(new KTX2Loader().setWorkerLimit(1).detectSupport(renderer));
          const scene = new T.Scene(),
            cam = new T.PerspectiveCamera(44, width / height, 0.1, 2500);
          const material = new T.MeshNormalMaterial({ side: T.DoubleSide });
          scene.overrideMaterial = material;
          async function clark() {
            const bridge = await loader.loadAsync('/data/context/1871/bridges.glb');
            const frames = [];
            bridge.scene.traverse((o) => {
              if (
                o.isMesh &&
                o.material.name === '1871_iron' &&
                (o.userData.layer === 'bridge_tender' || o.parent.userData.layer === 'bridge_tender')
              )
                collectHouseFrames(o.geometry, frames);
            });
            const pos = (m) => new T.Vector3().setFromMatrixPosition(m);
            const dist = (m) => Math.hypot(pos(m).x - 575, -pos(m).z - 70);
            const nearest = frames.sort((a, b) => dist(a) - dist(b))[0];
            if (!nearest || dist(nearest) > 100) throw Error('cannot locate Clark bridge house ' + frames.length);
            return [false, true].map((light) => bridgeHouses([nearest], light));
          }
          const gapOf = (model) => {
            const spans = [];
            model.traverse((o) => {
              if (!o.isMesh) return;
              const g = o.geometry,
                p = g.attributes.position,
                a = g.index?.array;
              for (let i = 0; i < (a?.length ?? p.count); i += 3) {
                const y = (j) =>
                  p.getY(a ? a[i + j] : i + j) * o.matrixWorld.elements[5] + o.matrixWorld.elements[13];
                const u = y(0),
                  v = y(1),
                  w = y(2);
                spans.push([Math.min(u, v, w), Math.max(u, v, w)]);
              }
            });
            spans.sort((a, b) => a[0] - b[0]);
            let end = spans[0][0],
              gap = 0;
            for (const [lo, hi] of spans) {
              gap = Math.max(gap, lo - end);
              end = Math.max(end, hi);
            }
            return gap;
          };
          window.run = async ({ name, path, direction: [east, north] }) => {
            const [full, light] = path
              ? await Promise.all(
                  [path, path.replace('.glb', '.light.glb')].map(
                    async (f) => (await loader.loadAsync('/data/' + f)).scene,
                  ),
                )
              : await clark();
            full.updateMatrixWorld(true);
            light.updateMatrixWorld(true);
            const box = new T.Box3().setFromObject(full, true),
              centre = box.getCenter(new T.Vector3()),
              size = box.getSize(new T.Vector3());
            const direction = new T.Vector3(east, 0, -north).normalize();
            const span = Math.abs(direction.z) * size.x + Math.abs(direction.x) * size.z;
            const depth = Math.abs(direction.x) * size.x + Math.abs(direction.z) * size.z;
            const range =
              0.5 * depth + (0.58 * Math.max(size.y, span / cam.aspect)) / Math.tan((cam.fov * Math.PI) / 360);
            cam.position.copy(centre).addScaledVector(direction, range);
            cam.position.y = box.min.y + 1.65;
            cam.lookAt(centre);
            cam.updateMatrixWorld();
            function draw(o) {
              scene.add(o);
              renderer.render(scene, cam);
              scene.remove(o);
              gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
              const mask = new Uint8Array(width * height);
              for (let i = 0; i < mask.length; i++) mask[i] = pixels[4 * i + 3] > 0 ? 1 : 0;
              return { mask, img: renderer.domElement.toDataURL('image/png').split(',')[1] };
            }
            const a = draw(full),
              b = draw(light),
              c = draw(full);
            let both = 0,
              changed = 0,
              back = 0;
            for (let i = 0; i < a.mask.length; i++) {
              both += a.mask[i] & b.mask[i];
              changed += a.mask[i] ^ b.mask[i];
              back += a.mask[i] ^ c.mask[i];
            }
            return {
              height_m: size.y,
              range_m: range,
              both,
              changed,
              back,
              verticalGaps_m: path ? [gapOf(full), gapOf(light)] : null,
              images: [a.img, b.img],
            };
          };
        },
        { width, height },
      );
      for (const model of models) {
        const { images, ...row } = await page.evaluate((m) => window.run(m), model);
        assert(row.both > 0 && row.back === 0);
        if (pass === 1)
          images.forEach((x, i) =>
            writeFileSync(
              resolve(out, model.name + '-' + width + '-' + (i ? 'light' : 'full') + '.png'),
              Buffer.from(x, 'base64'),
            ),
          );
        else assert.deepEqual(row, results.find((r) => r.width === width && r.name === model.name).row);
        console.log(JSON.stringify({ width, pass, name: model.name, ...row }));
        results.push({ width, height, pass, name: model.name, row });
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
  }
  writeFileSync(resolve(out, 'observations.json'), JSON.stringify(results, null, 2) + '\n');
} finally {
  await browser.close();
  server.close();
}
