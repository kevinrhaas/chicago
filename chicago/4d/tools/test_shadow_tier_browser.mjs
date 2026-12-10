import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const playwright = await import('playwright').catch(() => {
  const globalModules = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return import(pathToFileURL(path.join(globalModules, 'playwright', 'index.js')).href);
});
const { chromium } = playwright.chromium ? playwright : playwright.default;

const web = fileURLToPath(new URL('../renderers/web/', import.meta.url));
const main = await readFile(path.join(web, 'js/main.js'), 'utf8');
// T-4130: the cut and the names it is handed live in one place, and the dev gate
// (tools/test_frame_governor.mjs) checks the body reads nothing outside them.
const { governorSource: cut, GOVERNOR_CLOSURE } = await import(
  new URL('./governor_source.mjs', import.meta.url).href);
const governorSource = cut(main);
assert.ok(governorSource, 'Find the actual frame cadence application');

const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/') {
    res.setHeader('Content-Type', 'text/html');
    res.end(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
      "three":"/vendor/three-0.185.1/three.module.js",
      "three/addons/":"/vendor/three-0.185.1/addons/"
    }}</script>`);
    return;
  }
  if (!pathname.endsWith('.js')) return res.writeHead(404).end();
  try {
    res.setHeader('Content-Type', 'text/javascript');
    res.end(await readFile(path.join(web, pathname)));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
    args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const rows = await page.evaluate(async ({ source, names }) => {
    const THREE = await import('three');
    const { createWorld } = await import('/js/world.js');
    const renderer = new THREE.WebGLRenderer();
    renderer.setSize(64, 64);
    const gl = renderer.getContext();
    const scene = new THREE.Scene();
    const world = createWorld({ renderer, scene, lowSpec: true,
      sceneJson: { id: '1904', target_date: '1904-07-01' },
      datum: { origin_lat: 41.88, origin_lon: -87.63 } });
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(2, 3, 5);
    camera.lookAt(0, 0, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    box.castShadow = box.receiveShadow = true;
    scene.add(box);
    renderer.render(scene, camera);
    const initialError = gl.getError();
    const governor = { shadowFresh: false };
    // Everything applyGovernor reads from main.js's closure, by name (governor_source.mjs).
    let humanScale = null;
    const closure = {
      applySharpness: () => {},
      renderer,
      governor,
      setHumanPixelScale: (scale) => { humanScale = scale; },   // T-4106
    };
    const missing = names.filter((name) => !(name in closure));
    if (missing.length) throw new Error(`No stand-in for ${missing.join(', ')} (T-4130)`);
    const applyGovernor = new Function(...names, source + '\nreturn applyGovernor;')(
      ...names.map((name) => closure[name]));
    const rows = [];
    for (const reach of [60, 120, 60]) {
      const size = world.setShadowRig(reach).mapSize;
      humanScale = null;
      applyGovernor();
      renderer.render(scene, camera);
      rows.push({ size, actual: world.light.shadow.map?.width ?? null, error: gl.getError(),
        requestCleared: !renderer.shadowMap.needsUpdate, governorStillPacing: !renderer.shadowMap.autoUpdate,
        humanScale });
    }
    renderer.dispose();
    return { initialError, rows };
  }, { source: governorSource, names: [...GOVERNOR_CLOSURE] });
  assert.equal(rows.initialError, 0, 'initial draw succeeds');
  for (const row of rows.rows) {
    assert.equal(row.actual, row.size, 'replacement shadow map exists on the first paced frame');
    assert.equal(row.error, 0, 'the paced frame has no WebGL error');
    assert.ok(row.requestCleared && row.governorStillPacing, 'the forced rebuild consumes one frame');
    // An unpaced governor poses people at full pixels (T-4106).
    assert.equal(row.humanScale, 1, 'an idle governor leaves the people at full pixel scale');
  }
  console.log('PASS shadow tier changes: fresh depth map on the first paced frame, zero WebGL errors');
  const compileErrors = [];
  const onCompileError = (error) => compileErrors.push(error.message);
  page.on('pageerror', onCompileError);
  try {
    await page.evaluate(async () => {
      const THREE = await import('three');
      const { installDisposalSafeCompilation } = await import('/js/program-warm.js');
      const renderer = new THREE.WebGLRenderer();
      installDisposalSafeCompilation(renderer);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
      const geometry = new THREE.BoxGeometry();
      const material = new THREE.MeshBasicMaterial();
      scene.add(new THREE.Mesh(geometry, material));
      const compile = renderer.compile.bind(renderer);
      renderer.compile = (...args) => {
        const materials = compile(...args);
        if (!materials.has(material) || !renderer.properties.get(material).currentProgram) {
          throw new Error('The test material did not compile');
        }
        // Replace a compiled material before the readiness poll can consume it.
        material.dispose();
        return materials;
      };
      let timer;
      try {
        await Promise.race([
          renderer.compileAsync(scene, camera),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Compilation did not finish after disposal')), 3000);
          }),
        ]);
      } finally {
        clearTimeout(timer);
        geometry.dispose();
        renderer.dispose();
      }
    });
    assert.deepEqual(compileErrors, [], 'disposal during shader compilation causes no page error');
  } finally {
    page.off('pageerror', onCompileError);
  }
  console.log('PASS async shader compilation completes when a prepared material is disposed');
  const recovery = await page.evaluate(async () => {
    const THREE = await import('three');
    const { createCrashGuard } = await import('/js/crash-guard.js');
    const renderer = new THREE.WebGLRenderer();
    const gl = renderer.getContext();
    const context = gl.getExtension('WEBGL_lose_context');
    if (!context) throw new Error('This browser does not expose the context-loss test extension');
    const order = ['full', 'balanced', 'light'];
    const profile = { detail: 'full', quality: 1.5 };
    let reloads = 0;
    const guard = createCrashGuard({ year: '1904', order, reload: () => { reloads += 1; } });
    guard.boot(profile);
    guard.watchContext(renderer.domElement, { needsReload: () => true });
    await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('The WebGL context did not restore')), 12_000);
      renderer.domElement.addEventListener('webglcontextlost', () => {
        setTimeout(() => context.restoreContext(), 250);
      }, { once: true });
      renderer.domElement.addEventListener('webglcontextrestored', () => {
        clearTimeout(deadline);
        resolve();
      }, { once: true });
      context.loseContext();
    });
    const next = createCrashGuard({ year: '1904', order });
    const { detail, quality } = next.boot(profile);
    renderer.dispose();
    return { count: guard.state.contextLosses, reloads, detail, quality, doubleStep: next.state.found !== null };
  });
  assert.deepEqual(recovery, { count: 1, reloads: 1, detail: 'balanced', quality: 1, doubleStep: false });
  console.log('PASS WebGL loss and restoration: one reload at Balanced and Low sharpness');
} finally {
  await browser?.close();
  server.close();
}
