// F01. From chicago/4d run this on clean checkouts. The output belongs in chicago-evidence.
// node tools/review_furniture.mjs /tmp/A desktop
// node tools/review_furniture.mjs /tmp/B desktop /tmp/A/capture.json
// Repeat with "mobile". For blind scoring give the reviewer only the two review/
// directories, in randomized order. Keep capture.json private until after scoring.
// To play an orbit inside review/, e.g. ffplay -loop 0 -framerate 12 windsor-orbit-%02d.jpg
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { referenceUrl } from '../renderers/web/architecture/library.js';
import { standInFurnitureMedia } from './furniture_media_stand_in.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const [out, device = 'desktop', baseline] = process.argv.slice(2);
assert(out && ['desktop', 'mobile'].includes(device), 'supply OUT [desktop|mobile] [prior capture.json]');
const viewport = device === 'desktop' ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const read = file => JSON.parse(fs.readFileSync(file));
const prior = baseline && read(baseline);
if (prior) assert.deepEqual(prior.viewport, viewport, 'use a baseline from the same viewport');
const kit = read(root + 'interiors/furniture/models.json');
const plans = JSON.parse(gunzipSync(fs.readFileSync(root + 'renderers/web/architecture/rooms.json.gz')));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const run = { build: git('rev-parse', 'HEAD'), trackedChanges: git('status', '--porcelain', '-uno'),
  viewport, dpr: 1, mode: 'local Architecture models, simulated viewport, SwiftShader',
  fov: 35, lighting: 'Architecture daylight, ACES filmic', subjects: {} };
// Detail target in fractions of the bounding box, centred on X and Z, Y measured from the floor.
const items = [
  ['chest', 'chest_of_drawers_federal_gchest_of_drawers_met2004', [.2, .5, .45]],
  ['windsor', 'chair_windsor_gchair_aic78379', [.2, .48, .27]],
  ['meeks', 'parlor_chair_g1871', [0, .86, -.3]],
  ['clock', 'shelf_clock_gshelf_clock_met14696', [0, .52, .4]],
  ['sideboard', 'sideboard_1900_gsideboard_d1904', [0, .42, .3]],
  ['fridge', 'ice_box_gice_box_d1933', [0, .89, 0]],
  ['fridge-simple', 'ice_box_gice_box_d1933', [0, .89, 0]],
  ['parlor', 'state_new_jersey_1893', 0],
  ['gallery', 'womans_building_1893', 0],
  ['kitchen', 'house_of_tomorrow_1933', 3],
];

function poses(bounds, detail) {
  const { center, size } = bounds;
  // Fit the bounding sphere even in portrait. Reuse the first run's world-space cameras on retest.
  const halfAngle = Math.atan(Math.tan(run.fov * Math.PI / 360) * Math.min(1, viewport.width / viewport.height));
  const distance = .53 * Math.hypot(...size) / Math.sin(halfAngle);
  function pose(yaw, elevation, target = center, scale = 1) {
    const a = yaw * Math.PI / 180, e = elevation * Math.PI / 180;
    const d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
    return { eye: d.map((v, i) => target[i] + scale * distance * v), target };
  }
  if (!Array.isArray(detail)) return { display: pose(40, 38), overhead: pose(0, 80) };
  const target = detail.map((v, i) => center[i] + size[i] * (i === 1 ? v - .5 : v));
  const shots = { front: pose(0, 3), rear: pose(180, 3), quarter: pose(40, 21),
    joint: pose(20, 12, target, .35), underside: pose(-30, -55) };
  for (let n = 0; n < 24; n++) shots['orbit-' + String(n).padStart(2, '0')] = pose(n * 15, 16);
  return shots;
}

const sheet = [
  '# Independent furniture review · ' + device,
  'Record reference rights and estimated dimensions. Room layouts and unseen surfaces are conjectural.',
  'Score each applicable axis from 1 to 10. Record the weakest view, evidence and one fix per score below 8.',
  'For rooms require a mean of at least 8 and no score below 7. Report missing supports and wrong objects independently.',
  '',
];
const dir = path.join(out, 'review');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(dir); // Refuse to mix two runs.
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader'] });
try {
  run.chromium = browser.version();
  for (const [name, id, detail] of items) {
    const room = Array.isArray(detail) ? null : plans[id].rooms[detail];
    const simple = name === 'fridge-simple';
    const refs = (room ? Object.keys(room.pieces) : [id]).map(key => {
      const { source, credit, size, media, file } = kit.models[key].glb;
      const drawing = source.match(/^reconstructed:ai-drawn reference (\w+)$/);
      const url = referenceUrl(source) || (drawing && 'https://github.com/kevinrhaas/chicago/blob/' + run.build + '/chicago/4d/tools/ai3d_pilot/inputs/' +
        file.slice(0, 4) + '/ai/' + drawing[1] + '.webp');
      return { key, source, credit, url, catalogSize: size, media };
    });
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    await standInFurnitureMedia(page);
    await page.route('http://localhost/**', route => {
      const file = new URL(route.request().url()).pathname.slice(1);
      if (!file) return route.fulfill({ contentType: 'text/html', body:
        '<script type="importmap">{"imports":{"three":"/walk/vendor/three-0.185.1/three.module.js"}}</script>' });
      return route.fulfill({ path: root + file.replace(/^walk\//, 'renderers/web/') });
    });
    await page.goto('http://localhost/');
    const bounds = await page.evaluate(async ({ id, simple, room, year, fov }) => {
      const T = await import('three');
      const { GLTFLoader } = await import('/walk/vendor/three-0.185.1/addons/loaders/GLTFLoader.js');
      const { furnitureModel, furnishedRoom } = await import('/walk/architecture/furniture.js');
      const kit = await (await fetch('/interiors/furniture/models.json')).json();
      const loader = new GLTFLoader();
      const result = room ? await furnishedRoom(kit, room, loader, year) : await furnitureModel(kit, id, loader, simple);
      if (result.detailed !== !simple) throw Error('Unexpected furniture quality for ' + id);
      const obj = result.scene;
      const box = obj.userData.displayBounds ?? new T.Box3().setFromObject(obj);
      if (box.isEmpty()) throw Error('Empty display bounds for ' + id);
      const renderer = new T.WebGLRenderer({ antialias: true });
      renderer.setSize(innerWidth, innerHeight);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      const scene = new T.Scene();
      scene.background = new T.Color('#c9cec7');
      const key = new T.DirectionalLight(0xffffff, 2.3), fill = new T.DirectionalLight(0xdfe8ff, .7);
      key.position.set(30, 60, 40);
      fill.position.set(-40, 20, -30);
      scene.add(obj, key, fill, new T.HemisphereLight(0xf4f4ee, 0x5b6356, 2.2));
      const camera = new T.PerspectiveCamera(fov, innerWidth / innerHeight, .001, 2000);
      window.capture = ({ eye, target, orbit }) => {
        camera.position.fromArray(eye);
        camera.lookAt(...target);
        renderer.render(scene, camera);
        if (renderer.getContext().isContextLost()) throw Error('WebGL context lost');
        return renderer.domElement.toDataURL(orbit ? 'image/jpeg' : 'image/png', .94).split(',')[1];
      };
      return { center: box.getCenter(new T.Vector3()).toArray(), size: box.getSize(new T.Vector3()).toArray() };
    }, { id, simple, room, year: plans[id]?.year, fov: run.fov });
    const anchor = prior?.subjects[name];
    if (prior) assert(anchor?.id === id && anchor.room === (room ? detail : null) && anchor.simple === simple && prior.fov === run.fov, 'different baseline for ' + name);
    const computed = poses(bounds, detail);
    const cameras = anchor?.cameras ?? (simple ? run.subjects.fridge.cameras : computed);
    assert.deepEqual(Object.keys(cameras), Object.keys(computed), 'unexpected views for ' + name);
    run.subjects[name] = { id, room: room ? detail : null, simple, refs, bounds, cameras };
    sheet.push('## ' + name, 'Rendered bounds W × H × D (m) ' + bounds.size.map(x => x.toFixed(3)).join(' × '), '',
      ...refs.map(r => '- ' + r.credit + ' ' + (r.url || r.source)),
      '', 'Lighting | Material | Texture | Geometry | Atmosphere | Exposure | Composition | History',
      '---|---|---|---|---|---|---|---', '| | | | | | | | |', '', 'Worst view, source uncertainty, evidence and fixes', '');
    for (const [angle, camera] of Object.entries(cameras)) {
      const orbit = angle.startsWith('orbit-');
      const data = await page.evaluate(p => window.capture(p), { ...camera, orbit });
      const file = name + '-' + angle + (orbit ? '.jpg' : '.png');
      fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
      if (!orbit) sheet.push('[' + angle + '](' + file + ')');
    }
    sheet.push('');
    await page.close();
  }
  fs.writeFileSync(path.join(dir, 'review.md'), sheet.join('\n'));
  fs.writeFileSync(path.join(out, 'capture.json'), JSON.stringify(run, null, 2) + '\n');
} finally {
  await browser.close();
}
