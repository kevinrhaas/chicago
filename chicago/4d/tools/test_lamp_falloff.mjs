// SPDX-License-Identifier: GPL-3.0-or-later
// T-4714. Two fixed test streets with the shipping lamp geometry and daylight controls.
// Run from chicago/4d. LAMP_OUT writes PNGs. LAMP_BEFORE can point to the prior street-furniture.js.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.env.LAMP_OUT;
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const base = new URL('../renderers/web/', import.meta.url);
  const items = [];
  for (let row = 0; row < 5; row++) for (const side of [-1, 1]) {
    items.push({ id: 'gas' + items.length, kind: 'gas_lamp', e: side * 4, n: row * 12 });
  }
  await page.route('**/*', route => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname !== 'localhost') return route.abort();
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body:
      '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js"}}</script>' });
    if (pathname.startsWith('/street_furniture/')) return route.fulfill({ json: { items } });
    if (pathname === '/js/before.js' && process.env.LAMP_BEFORE)
      return route.fulfill({ path: process.env.LAMP_BEFORE, contentType: 'text/javascript' });
    if (!pathname.startsWith('/js/') && !pathname.startsWith('/vendor/')) return route.abort();
    return route.fulfill({ path: fileURLToPath(new URL('.' + pathname, base)) });
  });
  await page.goto('http://localhost/');
  await page.evaluate(async compare => {
    const T = await import('three');
    const { publishDaylight, gradeAt } = await import('/js/time-of-day.js');
    const current = await import('/js/street-furniture.js');
    const original = compare ? await import('/js/before.js') : current;
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1120, 700);
    renderer.toneMapping = T.NeutralToneMapping;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(48, 1.6, 0.1, 110);
    const fill = new T.HemisphereLight(0xa1c3ff, 0x928070);
    scene.add(fill);
    const moon = new T.DirectionalLight(0xb1ceff, 0.62);
    moon.position.set(-4, 9, -4);
    scene.add(moon);
    // A neutral test layout. The surfaces and rows of lamps represent no particular block.
    const boxes = new Map();
    const slab = (w, h, d, x, y, z, material) => {
      if (!boxes.has(material)) boxes.set(material, []);
      boxes.get(material).push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
    };
    const iron = new T.MeshStandardMaterial({ color: 0x3b3536 });
    const stone = new T.MeshStandardMaterial({ color: 0xa7a599 });
    const road = new T.MeshStandardMaterial({ color: 0x716864 });
    const facing = new T.MeshStandardMaterial({ color: 0x865849 });
    const warm = new T.MeshBasicMaterial({ color: 0x936343 });
    slab(20, 0.2, 90, 0, -0.1, -30, road);
    for (const s of [-1, 1]) {
      slab(3, 0.1, 90, s * 5, 0, -30, stone);
      for (let i = 0; i < 8; i++) {
        const z = 5 - i * 8;
        const h = 8 + (i * 13 % 5);
        slab(3, h, 7.94, s * 8, h / 2, z, facing);
        slab(3.4, 0.2, 8, s * 8, h, z, iron);
        for (let j = 0; j < 6; j++) {
          const y = 1.7 + 3.8 * Math.floor(j / 3), p = z + 2.4 * ((j % 3) - 1);
          slab(0.15, 2.2, 1.4, s * 6.45, y, p, iron);
          slab(0.18, 1.94, 1.2, s * 6.45, y, p, (i * 5 + j * 7) % 11 < 4 ? warm : iron);
          slab(0.24, 2.2, 0.07, s * 6.45, y, p, iron);
          slab(0.24, 0.08, 1.3, s * 6.45, y + 0.2, p, iron);
        }
      }
    }
    for (const [material, matrices] of boxes) {
      const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      scene.add(mesh);
    }
    window.photo = async (year, mode, control) => {
      const night = year === '1871';
      camera.position.set(...(night ? [0.4, 1.62, 6.5] : [3.2, 2.6, 3.7]));
      camera.lookAt(...(night ? [0, 1.45, -7] : [2.25, 1.5, -3]));
      scene.background = new T.Color(night ? 0x1a2944 : 0x637594);
      scene.fog = new T.FogExp2(scene.background, night ? 0.034 : 0.026);
      fill.intensity = night ? 0.34 : 1.35;
      window.__chicago4d = { streetRealism: { lampFalloff: mode === 'after' } };
      const problems = [];
      const layer = await (mode === 'before' ? original : current).createStreetFurniture({
        dataBase: location.href, sceneId: year, terrain: { surfaceHeight: () => 0 }, problems,
      });
      if (problems.length) throw new Error(problems.join(', '));
      scene.add(layer.group);
      publishDaylight({ grade: gradeAt(control === 'day' ? 35 : night ? -13 : -1.5), sunTime: '20:00' });
      layer.settle(camera);
      if (control === 'fire') layer.setFire({ minute: 180, catchMinute: () => 0 });
      renderer.render(scene, camera);
      const { calls, triangles, points } = renderer.info.render;
      const cost = { calls, triangles, points, textures: renderer.info.memory.textures };
      const halo = layer.group.getObjectByName('street-lamp-halos');
      const pools = layer.group.getObjectByName('street-lamp-pools');
      if ((pools.material.alphaMap || pools.material.map) !== halo.material.map) throw new Error('profile not shared');
      // The 1871 camera looks past the near right burner and its pool. Average
      // a patch to avoid measuring a single antialiased edge on the wire cage.
      const rgb = (x, y) => {
        const gl = renderer.getContext(), pixels = new Uint8Array(8 * 8 * 4);
        gl.readPixels(x - 4, 700 - y - 4, 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const sum = [0, 0, 0];
        for (let i = 0; i < pixels.length; i += 4) {
          for (let c = 0; c < 3; c++) sum[c] += pixels[i + c];
        }
        return sum.map(n => Math.round(n / 64));
      };
      const samples = night && !control ? { core: rgb(1024, 202), road: rgb(860, 516) } : null;
      const png = renderer.domElement.toDataURL().split(',')[1];
      const out = layer.stats.lampsOut;
      scene.remove(layer.group);
      layer.dispose();
      return { png, cost, out, samples };
    };
  }, !!process.env.LAMP_BEFORE);
  const render = (...args) => page.evaluate(a => window.photo(...a), args);
  for (const year of ['1871', '1904']) {
    const before = await render(year, 'before'), after = await render(year, 'after');
    assert.deepEqual(before.cost, after.cost);
    assert.equal(after.cost.points, items.length);
    assert.ok(before.png !== after.png);
    if (year === '1871') {
      const { core, road } = after.samples;
      console.log('1871 samples', before.samples, after.samples);
      assert.ok(core[0] > before.samples.core[0] + 18 && core[0] > core[1] && core[1] > core[2], 'warm burner');
      assert.ok(road[0] > before.samples.road[0] + 10 && road[0] > road[2], 'warm spill reaches the street');
    }
    assert.ok((await render(year, 'off')).png === before.png, 'rollback');
    if (out) for (const [name, frame] of Object.entries({ before, after }))
      await writeFile(out + '/' + year + '-' + name + '.png', Buffer.from(frame.png, 'base64'));
    console.log(year, after.cost);
    for (const control of year === '1871' ? ['day', 'fire'] : ['day']) {
      const a = await render(year, 'before', control), b = await render(year, 'after', control);
      assert.ok(a.png === b.png, control);
      if (control === 'fire') assert.equal(b.out, items.length);
      else assert.equal(b.cost.points, 0);
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS T-4714. Lamp profiles, draw costs, day, fire and rollback.');
} finally {
  await browser.close();
}
