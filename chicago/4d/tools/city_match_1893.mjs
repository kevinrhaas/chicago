#!/usr/bin/env node
/**
 * city_match_1893.mjs — draw an 1893 city building from the camera its photograph was taken
 * from, beside the photograph (the image gate for buildings drawn by js/city-1893 modules;
 * photo_match.mjs does the same for baked models).
 *
 *   node tools/city_match_1893.mjs data/reference_views/<id>/<view>.json [more views …] [--out dir]
 *   node tools/city_match_1893.mjs --module city-hall --eye 20,-30,1.7 --look 20,10,12 [--fov 50]
 *        [--size 1280x800] [--name free] [--detail light] [--out dir] [--ground data/city_places_1893/<id>.json]
 *
 * A camera file holds what photo_match.mjs reads (image_px, principal_px, focal_px, eye [u, v, y],
 * yaw_deg or basis_right_up_forward, sun_uvy, sky, mirrored, photo) plus `module`, and optional
 * `ground`: [{ ring, y, color }], yards off the street's level, and `others`: [{ module, e, n, deg }], further modules standing in the same frame,
 * and `state`, handed to the module as place.state (Holmes's building after its fire; free views take --state).
 * Without `photo` on disk it draws the render alone. Needs no published site.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const files = args.filter((a, i) => a.endsWith('.json') && !(args[i - 1] ?? '').startsWith('--'));
const jobs = files.map((file) => ({ file, cam: JSON.parse(fs.readFileSync(file, 'utf8')) }));
if (opt('--module')) {
  const eye = opt('--eye').split(',').map(Number), look = opt('--look').split(',').map(Number);
  const [W, H] = opt('--size', '1280x800').split('x').map(Number), fov = Number(opt('--fov', 50));
  const d = look.map((v, i) => v - eye[i]), l = Math.hypot(...d), f = d.map((v) => v / l);
  const r0 = [f[1], -f[0], 0], rl = Math.hypot(...r0) || 1, r = r0.map((v) => v / rl);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  jobs.push({ file: null, name: opt('--name', 'free'), cam: { module: opt('--module'), image_px: [W, H], principal_px: [W / 2, H / 2],
    focal_px: H / 2 / Math.tan(fov * Math.PI / 360), eye, basis_right_up_forward: [r, u, f], state: opt('--state'), others: (opt('--with') ?? '').split(',').filter(Boolean).map((module) => ({ module, e: 0, n: 0, deg: 0, ...(opt('--state') ? { state: opt('--state') } : {}) })), sun_uvy: opt('--sun') ? opt('--sun').split(',').map(Number) : null, ground: opt('--ground') ? JSON.parse(fs.readFileSync(opt('--ground'), 'utf8')).ground : null } });
}
if (!jobs.length) { console.error('usage: see the header'); process.exit(2); }

const page_html = `<!doctype html><meta charset=utf-8><style>html,body{margin:0}canvas{display:block}</style>
<script type=importmap>{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script>
<script type=module>
import * as THREE from 'three';
import { createCityPlaces } from '/renderers/web/js/city-places-1893.js';
import { finishPhotoSurfaces1893 } from '/renderers/web/js/fair-photo-1893.js';
import { smoothRoundPieces1893 } from '/renderers/web/js/round-normals-1893.js';
import { photoSurfacesReady } from '/renderers/web/js/photo-surfaces-1871.js';
window.draw = async (c, detail) => {
  document.body.replaceChildren();
  const [W, H] = c.image_px, [cx, cy] = c.principal_px;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H);
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
  document.body.appendChild(r.domElement);
  const s = new THREE.Scene(); s.background = new THREE.Color(0xdfe4e8);
  const soft = c.sky === 'overcast';
  s.add(new THREE.HemisphereLight(0xdfe8f0, 0x8a8070, soft ? 2.6 : 1.3));
  const sun = new THREE.DirectionalLight(0xfff4e0, soft ? 0.9 : 2.6); sun.castShadow = !soft;
  const dir = c.sun_uvy ?? [0.5, -0.62, 0.6], k = 220 / Math.hypot(...dir), aim = c.aim ?? [0, 0];
  sun.position.set(aim[0] + dir[0] * k, dir[2] * k, -aim[1] - dir[1] * k); sun.target.position.set(aim[0], 0, -aim[1]);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 480 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  s.add(sun, sun.target);
  const paint = new THREE.MeshStandardMaterial({ color: 0x8f8a7c, roughness: 1 }), vec = (r) => r.map(([x, n]) => new THREE.Vector2(x, n));
  const flat = new THREE.Shape(vec([[-600, -600], [600, -600], [600, 600], [-600, 600]]));
  const lay = (shape, y, m = paint) => { const g = new THREE.Mesh(new THREE.ShapeGeometry(shape), m); g.rotation.x = -Math.PI / 2; g.position.y = y; g.receiveShadow = true; s.add(g); };
  // optional \`ground\`: [{ ring, y, color }], yards above or below the street, as the place record lists them
  for (const q of c.ground ?? []) { flat.holes.push(new THREE.Path(vec(q.ring))); lay(new THREE.Shape(vec(q.ring)), q.y, q.color ? new THREE.MeshStandardMaterial({ color: q.color, roughness: 1 }) : paint); }
  lay(flat, -0.02);
  const places = [{ id: c.structure_id ?? c.module, module: c.module, e: 0, n: 0, deg: 0, ...(c.state ? { state: c.state } : {}) }, ...(c.others ?? []).map((o, i) => ({ id: 'other' + i, ...o }))];
  const made = await createCityPlaces(places, () => 0, null, detail);
  const group = new THREE.Group(); for (const { piece } of made.pieces) group.add(piece); s.add(group);
  finishPhotoSurfaces1893(group, { assetBase: new URL('/assets/', location.href).href, detail });
  await smoothRoundPieces1893(group); await photoSurfacesReady();
  const FW = 2 * Math.max(cx, W - cx), FH = 2 * Math.max(cy, H - cy);
  const cam = new THREE.PerspectiveCamera(2 * Math.atan(FH / 2 / c.focal_px) * 180 / Math.PI, FW / FH, c.near_m ?? 0.1, 2000);
  cam.setViewOffset(FW, FH, FW / 2 - cx, FH / 2 - cy, W, H);
  if (c.pixel_aspect && c.pixel_aspect !== 1) { cam.aspect = FW / FH / c.pixel_aspect; cam.updateProjectionMatrix(); }
  const [u, v, y] = c.eye; cam.position.set(u, y, -v);
  if (c.basis_right_up_forward) { const [a, b, f] = c.basis_right_up_forward.map(([x, n, z]) => new THREE.Vector3(x, z, -n)); cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, f.negate())); }
  else { const t = c.yaw_deg * Math.PI / 180; cam.lookAt(u + Math.sin(t), y, -v - Math.cos(t)); }
  r.render(s, cam); await new Promise((d) => setTimeout(d, 300)); r.render(s, cam);
  let bad = 0; group.traverse((o) => { const p = o.geometry?.attributes?.position; if (p) for (const q of p.array) if (!Number.isFinite(q)) bad++; });
  return { triangles: made.pieces.reduce((t, { piece }) => t + piece.geometry.attributes.position.count / 3, 0), bad, error: r.getContext().getError() };
};
window.ready = true;
</script>`;
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2' };
let photo = null, side_html = '';
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(page_html); }
  if (u === '/__side') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(side_html); }
  if (u === '/__photo') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return fs.createReadStream(photo).pipe(res); }
  const p = path.join(root, u);
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await playwright.chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
let failed = false;
try {
  for (const { file, name: given, cam } of jobs) {
    const name = given ?? path.basename(file, '.json'), detail = opt('--detail', 'full');
    const [W, H] = cam.image_px;
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/404|GPU stall|favicon/.test(m.text())) console.log('  page:', m.text().slice(0, 300)); });
    await page.goto(base + '/?assets=/assets/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch(() => {});
    if (errors.length) throw Error(errors.join('\n'));
    const stats = await page.evaluate(([c, d]) => window.draw(c, d), [cam, detail]);
    const out = path.resolve(opt('--out') ?? (file ? path.join(root, 'docs/RESEARCH/photo-match', cam.structure_id) : '/tmp/city-match'));
    fs.mkdirSync(out, { recursive: true });
    const suffix = detail === 'full' ? '' : `-${detail}`, render = path.join(out, `${name}${suffix}-render.jpg`);
    await page.screenshot({ path: render, type: 'jpeg', quality: 88, timeout: 180000 });
    photo = file && cam.photo ? path.resolve(path.dirname(file), cam.photo) : null;
    console.log(`${name}: ${stats.triangles} triangles${stats.bad ? `, ${stats.bad} BAD COORDINATES` : ''}\n  ${render}`);
    if (stats.bad || errors.length) { failed = true; console.error(errors.join('\n')); }
    if (photo && fs.existsSync(photo)) {
      const side = path.join(out, `${name}${suffix}-side-by-side.jpg`), png = fs.readFileSync(render).toString('base64');
      await page.setViewportSize({ width: 2 * W + 24, height: H });
      side_html = `<!doctype html><body style="margin:0;background:#fff;display:flex;gap:24px"><img src="/__photo" style="width:${W}px;height:${H}px${cam.mirrored ? ';transform:scaleX(-1)' : ''}"><img src="data:image/jpeg;base64,${png}" style="width:${W}px;height:${H}px"></body>`;
      await page.goto(base + '/__side');
      await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
      await page.screenshot({ path: side, type: 'jpeg', quality: 82 });
      if (detail === 'full') fs.rmSync(render);
      console.log('  ' + side);
      const matchFile = file.replace(/\.json$/, '.match.json'), was = fs.existsSync(matchFile) ? JSON.parse(fs.readFileSync(matchFile, 'utf8')) : {};
      const modelFile = `renderers/web/js/city-1893/${cam.module}.js`;
      const model = sha(fs.readFileSync(path.join(root, modelFile))), camera = sha(fs.readFileSync(file)), picture = sha(fs.readFileSync(photo));
      const same = was.model_sha256 === model && was.camera_sha256 === camera && was.photo_sha256 === picture;
      fs.writeFileSync(matchFile, JSON.stringify({ structure_id: cam.structure_id, view: name, model: modelFile, model_sha256: model, camera_sha256: camera, photo_sha256: picture,
        side_by_side: path.relative(root, side), verdict: same && was.verdict ? was.verdict : 'unreviewed', differences: was.differences ?? [] }, null, 2) + '\n');
    }
    await page.close();
  }
} finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);
