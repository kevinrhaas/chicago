#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4411 (the owner, 2026-12-18: the Plymouth driver's hands "rest over the rim, not gripping
// it, and the wheel doesn't turn"): the test cars' driver, posed on the real working driver's
// figure with the real seated clip (CPU, no WebGL), closes both hands on the steering wheel's
// rim at every turn of it he is drawn holding, and the wheel turns with the track.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const web = process.env.WEB_DIR ? new URL(process.env.WEB_DIR.replace(/\/?$/, '/'), 'file:///').href : new URL('renderers/web/', root).href;
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const { bakeFigure } = await import(web + 'js/fair-figures-1893.js');
const { WHEEL, STEER_POSES, wheelGrip, SEDAN, chryslerTrack } = await import(web + 'js/chrysler-track-1933.js');

function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
const bytes = readFileSync(new URL('assets/humans/web/anonymous_working_driver_1904.lod3.glb', root));
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
const clip = gltf.animations.find((a) => a.name === 'sit_drive_look_v2');
assert.ok(clip, 'the working driver carries the seated clip');

// The rim, in the seated figure's frame (fair-figures: origin the seat back's foot, +z ahead).
const fig = ([x, y, z]) => new THREE.Vector3(SEDAN.driverX - x, z - SEDAN.cushion, y - SEDAN.frontBack);
const rimPoint = (a) => fig([WHEEL.hub[0] + WHEEL.r * Math.cos(a), WHEEL.hub[1] + WHEEL.r * Math.sin(a) * Math.sin(WHEEL.tilt),
  WHEEL.hub[2] + WHEEL.r * Math.sin(a) * Math.cos(WHEEL.tilt)]);
const pointsOf = (g) => { const p = g.attributes.position, out = []; for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i)); return out; };
// How much of the figure lies round a stretch of rim: points within `r` of the rim's line,
// over the 12 cm either side of a grip.
function round(points, a) {
  let n = 0, near = Infinity;
  const arc = 0.12 / WHEEL.r, segs = 12;
  for (const p of points) {
    let best = Infinity;
    for (let k = 0; k <= segs; k++) best = Math.min(best, p.distanceTo(rimPoint(a - arc + 2 * arc * k / segs)));
    near = Math.min(near, best);
    if (best < 0.045) n++;
  }
  return { n, near };
}

const lap = pointsOf(bakeFigure(gltf, clip, true).geometry);
const [L, R] = WHEEL.grip.map((d) => d * Math.PI / 180);
const rest = [round(lap, L), round(lap, R)];
assert.ok(STEER_POSES.length >= 5 && STEER_POSES.includes(0), 'the wheel is held straight and turned both ways');
for (const phi of STEER_POSES) {
  const pts = pointsOf(bakeFigure(gltf, clip, true, { grip: wheelGrip(phi) }).geometry);
  for (const [i, a] of [L, R].entries()) {
    const at = round(pts, a + phi);
    assert.ok(at.near < 0.02, `turned ${Math.round(phi * 180 / Math.PI)}°: the ${i ? 'right' : 'left'} hand meets the rim (${at.near.toFixed(3)} m)`);
    assert.ok(at.n > 3 * rest[i].n + 40, `turned ${Math.round(phi * 180 / Math.PI)}°: the ${i ? 'right' : 'left'} hand closes round the rim (${at.n} points against ${rest[i].n} with the hands in the lap)`);
  }
}
// Nothing of the driver but his hands goes through the rim's middle (his knees clear of it).
{
  const pts = pointsOf(bakeFigure(gltf, clip, true, { grip: wheelGrip(0) }).geometry);
  const hub = fig(WHEEL.hub);
  const through = pts.filter((p) => p.distanceTo(hub) < WHEEL.r * 0.6).length;
  assert.ok(through < 30, `the hub stands clear of the driver (${through} points inside it)`);
}

// On the track the wheel turns to the left through the (counter-clockwise) turns, sits straight
// on the straights, and the driver is drawn holding it as it is turned.
{
  const services = [];
  const api = { light: false, decks: [], ground: () => 0, draw: () => {}, vertex: () => {}, strip: () => {},
    addService: (service, meshes) => services.push({ service, meshes }) };
  chryslerTrack({}, {}, api);
  const { service, meshes } = services[0];
  const wheelOf = (i) => meshes[i].children.find((o) => o.name.endsWith(':steering-wheel'));
  assert.ok(wheelOf(1), 'each car has its own steering wheel');
  const seen = new Set();
  for (let t = 0; t < 900; t++) {
    service.update(0.05);
    const q = wheelOf(1).quaternion, ang = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
    const kind = service.crews().find((c) => c.i === 1).kind;
    seen.add(kind);
    const k = Number(kind.replace('wheel', ''));
    assert.ok(Number.isInteger(k), `the endurance driver is at the wheel (${kind})`);
    assert.ok(Math.abs(Math.abs(STEER_POSES[k]) - ang) < 1e-3, 'the hands hold the wheel as it is turned');
  }
  assert.ok(seen.size >= 3, `the wheel turns through the laps (${[...seen].join(', ')})`);
  assert.equal(service.grips.length, STEER_POSES.length, 'one held pose for each turn of the wheel');
}
console.log('CHRYSLER DRIVER GRIP PASS — both hands closed on the rim at every turn of the wheel; the wheel turns with the track');
