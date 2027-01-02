#!/usr/bin/env node
/** Small pieces of the 1893 fair for shader_run_1893.py: what the web's own shaders read at each corner, and what the export
 *  writes for the same corner. Every one goes through the web's finishFairSurfaces and the export's own readDraw.
 *  Prints { name: { coat, record, matrix, scale, corners: [{ web, tile }, ...] } } on one line, a triangle each. */
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(HERE, '../../web'), at = (...p) => ({ url: pathToFileURL(path.join(...p)).href, shortCircuit: true });
registerHooks({ resolve: (s, c, next) => (s === 'three' ? at(WEB, 'vendor/three-0.185.1/three.module.js') : s.startsWith('three/') ? at(WEB, 'vendor/three-0.185.1', s.slice(6)) : s.startsWith('/__tiles/') ? at(HERE, s.slice(9)) : s.startsWith('/renderers/web/') ? at(WEB, s.slice(15)) : next(s, c)) });
const THREE = await import('three'), F = await import('./tile_capture_fairs.js'), C = await import('./tile_capture_1893.js'), { readDraw } = await import('./tile_capture.js');
const { finishFairSurfaces } = await import(at(WEB, 'js/fair-materials-1893.js').url);

const out = {}, PALE = 0xefe7d2, hex = (h) => { const { r, g, b } = new THREE.Color(h); return [r, g, b]; };
/** A shape of loose triangles: places, one colour a corner, pictures' places. */
function shape(P, colour, uv, normal = null) {
  const g = new THREE.BufferGeometry(), n = P.length; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flat()), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array(n).fill(hex(colour)).flat()), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv.flat()), 2));
  if (normal) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Array(n).fill(normal).flat()), 3)); else g.computeVertexNormals();
  return g;
}
const wall = (x, y, z, w, h) => [[x, y, z], [x + w, y, z], [x + w, y + h, z]], solid = [[0.9, 0.5], [0.9, 0.5], [0.9, 0.5]];
const mesh = (name, g, M = null) => { const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true })); o.name = name; if (/district/.test(name)) { o.material.map = new THREE.Texture(); o.material.map.image = { width: 448, height: 256 }; } if (M) { M.decompose(o.position, o.quaternion, o.scale); } o.updateMatrixWorld(true); return o; };
/** Both sides of triangle `t`. The export's vertices are shared, so they are read through its index. */
function put(name, o, record, t = 0, place = null) {
  const g = o.geometry, M = place ? place.clone() : o.matrixWorld, a = g.attributes; F.faceKinds(g, record); if (record.coat) Object.assign(record, C.coatRecord(record, o, o.material));
  const d = readDraw(place ? { geometry: g } : o, M, o.material, { uv1: true }), of = (k, v) => (a[k] ? [...Array(a[k].itemSize).keys()].map((c) => a[k].array[v * a[k].itemSize + c]) : null), cut = (A, v, n) => (A ? [...A.slice(v * n, v * n + n)] : null);
  const own = g.index ? [0, 1, 2].map((k) => g.index.array[t * 3 + k]) : [0, 1, 2].map((k) => t * 3 + k);
  out[name] = { coat: record.coat ?? null, record, matrix: M.elements.slice(), many: !!place, corners: own.map((v, k) => { const i = d.I[t * 3 + k];
    return { web: Object.fromEntries(['position', 'normal', 'color', 'uv', 'aFairObject', 'aFairCloth', 'aFairFamily', 'aFairPane'].map((x) => [x, of(x, v)])), tile: { P: cut(d.P, i, 3), N: cut(d.N, i, 3), C: cut(d.C, i, 4), UV: cut(d.UV, i, 2), UV1: cut(d.UV1, i, 2), UV2: cut(d.UV2, i, 2), UV3: cut(d.UV3, i, 2) } }; }) };
}

/* the coats */
const X = 4512, Z = 11521, strip = (l) => { const a = [X, 9, Z], b = [X + l, 9.4, Z], c = [X + l - 1, 13, Z - 3], d = [X + 1, 12.6, Z - 3]; return [a, b, c, a, c, d]; };
const six = [...solid, ...solid], turned = new THREE.Matrix4().makeRotationY(0.4).setPosition(4716, 1.72, 12043), set = new THREE.Matrix4().compose(new THREE.Vector3(4600, 2, 11700), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7), new THREE.Vector3(1.2, 0.9, 1.5));
const home = new THREE.Matrix4().makeRotationY(0.5).setPosition(4500, 0, 11500);      // where the import counts its metres from: elsewhere grain starts elsewhere, which is no fault
const shaft = (() => { const k = 0.01452, l = Math.hypot(1, k); return [0, k / l, 1 / l]; })();
const coats = {
  'hall: a crystal strip': ['context:fair:district:a', shape(strip(6), 0x9db4ac, six), 'FAIR_HALL'],
  'hall: its second half': ['context:fair:district:b', shape(strip(6), 0x9db4ac, six), 'FAIR_HALL', 1],
  'hall: a long crystal strip': ['context:fair:district:c', shape(strip(30), 0xadc2ba, six), 'FAIR_HALL'],
  'hall: staff': ['context:fair:district:d', shape(wall(X, 2, Z, 3, 2.2), PALE, solid), 'FAIR_HALL'],
  'hall: gilt': ['context:fair:district:e', shape(wall(X, 2, Z, 3, 2.2), 0xe9b341, solid), 'FAIR_HALL'],
  'hall: tall timber': ['context:fair:district:f', shape(wall(X, 2, Z, 0.4, 3), 0x774b35, solid), 'FAIR_HALL'],
  'hall: sash': ['context:fair:district:g', shape(wall(X, 4, Z, 3, 5), PALE, [[0.02, 0.05], [0.22, 0.05], [0.22, 0.9]]), 'FAIR_HALL'],
  'admin: a wall of a turned piece': ['context:fair:administration-building-1893', shape(wall(-3, 2, 26.9, 4, 3), PALE, solid), 'FAIR_ADMIN', 0, turned],
  'admin: its glass': ['context:fair:administration-building-1893', shape(wall(-29, 6, 26.9, 4, 3), 0x3d4145, solid), 'FAIR_ADMIN', 0, turned],
  'stone: a wall': ['context:fair:peristyle-1893', shape(wall(5255, 2.5, 11801, 4, 2), PALE, solid), 'FAIR_STONE'],
  'stone: a shaft': ['context:fair:peristyle-1893', shape(wall(5255, 6, 11801, 0.7, 5), PALE, [[0.1, 0], [0.25, 0], [0.25, 1]], shaft), 'FAIR_STONE'],
  'stone: its paving': ['context:fair:peristyle-1893', shape([[5255, 1.7, 11801], [5258, 1.7, 11801], [5258, 1.7, 11798]], PALE, [[17.123, 1030.377], [20.123, 1030.377], [20.123, 1033.377]]), 'FAIR_STONE'],
  'ride: the viaduct': ['context:fair:woodlawn-viaduct-1893', shape(wall(3380, 2, 11120, 2, 2), PALE, solid), 'FAIR_RIDE'],
  'ride: a car of the wheel': ['context:fair:ferris-cars', shape(wall(-1, -1, 2, 2, 2), PALE, solid), 'FAIR_RIDE', 0, turned],
  'shops: a front': ['context:fair:shops_57th_1893', shape(wall(-2, 0.2, 3, 2, 3.4), 0x8d5a41, solid), 'FAIR_SHOPS', 0, home],
};
for (const [name, [called, g, coat, t = 0, M = null]] of Object.entries(coats)) {
  if (coat === 'FAIR_SHOPS') g.setAttribute('aFairObject', new THREE.BufferAttribute(new Uint8Array(3), 1));
  const o = mesh(called, g, M); finishFairSurfaces([o], null); put(name, o, { recipe: ['fair_coat'], coat }, t);
}
for (const kind of ['bench', 'kiosk', 'balustrade']) {
  const g = shape(wall(0.1, 0.2, 0.3, 0.8, 0.7), 0xb18a64, solid), o = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial(), 1); o.name = `context:fair:furnishing:${kind}`; finishFairSurfaces([o], null);
  put(`furniture: a ${kind} set down askew`, o, { recipe: ['fair_coat'], coat: 'FAIR_FURNITURE' }, 0, set);
}

/* the photographs */
const photographed = (name, g, family, M = home, place = null) => { g.setAttribute('aFairFamily', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(family), 1)); put(name, mesh('context:fair:x', g, place ? null : M), { recipe: ['fair_photo'] }, 0, place); };
photographed('photo: boards', shape(wall(-3, 1, 2, 2, 2), 0xcfc4a8, solid), 1); photographed('photo: brick', shape(wall(-3, 1, 2, 2, 2), 0x8a3f2c, solid), 7);
photographed('photo: brick under the middle of its piece', shape(wall(-3, -2.03, 2, 2, 2), 0x8a3f2c, solid), 7);
photographed('photo: a roof', shape([[-3, 5, 2], [-1, 5, 2], [-1, 6.5, 0.2]], 0x6d5a48, solid), 1); photographed('photo: stone on the far side', shape([[-1, 1, -2], [-3, 1, -2], [-3, 3, -2]], 0xb5ab98, solid), 3);
photographed('photo: a thing set down many times', shape(wall(-1, 0.2, 0.5, 1, 1), 0x8a3f2c, solid), 7, null, new THREE.Matrix4().makeRotationY(0.7).setPosition(4500, 0, 11500));
const pane = new THREE.PlaneGeometry(0.8, 1.2).translate(-2.9, 2.05, 2); pane.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array(4).fill(hex(0x2a3238)).flat()), 3));
pane.setAttribute('aFairPane', new THREE.BufferAttribute(new Int16Array([0, 1200, 800, 1200, 800, 1200, 800, 1200, 0, 0, 800, 1200, 800, 0, 800, 1200]), 4)); photographed('photo: a window', pane, 3);

/* lit round, drawn flat (round-normals-1893.js) */
const round = shape(wall(0, 0, 1, 1, 1), PALE, solid); round.setAttribute('aRoundNormal', new THREE.BufferAttribute(new Float32Array([0.6, 0, 0.8, 0, 0, 0, 0, 0.6, 0.8]), 3)); put('round', mesh('context:fair:x', round, new THREE.Matrix4().makeRotationY(Math.PI / 2)), { recipe: ['fair_photo'] });
console.log(JSON.stringify(out));
