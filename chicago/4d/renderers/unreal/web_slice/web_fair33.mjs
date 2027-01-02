/**
 * web_fair33.mjs: 1933's pavings and the fair's finishes, as the web's own code puts them together (T-4675).
 *
 * The web writes these shaders in three files that each change what the one before left (fair-walks.js,
 * ground-materials-1933.js, fair-materials-1933.js), and bakes their pictures as the page loads. So nothing is looked up
 * in their text: the web's functions are run here, without a browser, and what comes out is the shader each surface would
 * compile, the numbers it is given and the pictures it reads. web_fair33.py turns that into
 * Unreal's language.
 *
 *     node web_fair33.mjs <renderers/web> ground|finish [<directory for the pictures> [<python with PIL>]]
 *     node web_fair33.mjs <renderers/web> surface '<what applySurface1933 is given>'      for the tests: what the web makes of just that
 *
 * A page is played where the web asks for one: a picture it loads is only named, or, for the finishes, decoded and
 * scaled as a canvas does.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const [WEB, WHAT, OUT = '', PYTHON = 'python3'] = process.argv.slice(2), at = (f) => pathToFileURL(path.join(WEB, f)).href;
const THREES = `vendor/${fs.readdirSync(path.join(WEB, 'vendor')).find((d) => d.startsWith('three-'))}`;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: at(`${THREES}/three.module.js`), shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: at(`${THREES}/addons/${s.slice(13)}`), shortCircuit: true } : next(s, c)) });
globalThis.window = { location: { href: `${pathToFileURL(WEB).href.replace(/\/$/, '')}/`, search: '', pathname: '/renderers/web/' } };
const THREE = await import('three');
const INCLUDES = ['map_fragment', 'color_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment', 'normal_fragment_maps', 'emissivemap_fragment', 'opaque_fragment'];
const FRAGMENT = `//@head\nvoid main() {\n${INCLUDES.map((k) => `//@${k}\n#include <${k}>`).join('\n')}\n//@end\n}`, VERTEX = '//@head\nvoid main() {\n//@begin_vertex\n#include <begin_vertex>\n//@end\n}';
/** The shader a material would compile, with a mark before each of three's own parts, and every number it is given. */
function asked(m) {
  const s = { uniforms: {}, vertexShader: VERTEX, fragmentShader: FRAGMENT }; m.onBeforeCompile(s, null);
  const say = (v) => (v?.isColor ? v.toArray() : v?.isVector2 || v?.isVector4 ? v.toArray() : typeof v === 'number' ? v : v?.isTexture ? { picture: v.name || v.userData.url || 'made', w: v.image?.width ?? null, flipY: v.flipY } : null);
  return { fragment: s.fragmentShader, vertex: s.vertexShader, uniforms: Object.fromEntries(Object.entries(s.uniforms).map(([k, u]) => [k, say(u.value)])), textures: s.uniforms };
}
const write = (name, data) => { if (OUT) fs.writeFileSync(path.join(OUT, name), Buffer.from(data.buffer, data.byteOffset, data.byteLength)); return name; };
const said = {};
const gltf = (c) => c.replace(/^\t+/gm, (t) => '  '.repeat(t.length));

if (WHAT === 'ground') {
  const G = await import(at('js/ground-materials-1933.js')), W = await import(at('js/fair-walks.js'));
  const names = ['ASPHALT', 'CONCRETE', 'SETTS', 'GRAVEL', 'CLAY', 'RUBBER', 'ENAMEL', 'METAL', 'FABRIC', 'BOARDS', 'GLASS', 'PLAIN'];
  said.layers = Object.fromEntries(names.map((k) => [k, G[k]]));
  // `object` is the one projection that switches nothing on, so the text comes with every part still to be chosen: web_fair33.py does
  // that by what an export says of a material. The web's own default, `ground`, would be taken for everyone's.
  const one = asked(G.applySurface1933(new THREE.MeshStandardMaterial(), { project: 'object' })), image = one.textures.uS33.value.image;
  said.surface = { fragment: one.fragment, vertex: one.vertex };
  said.three = { pars: gltf(THREE.ShaderChunk.bumpmap_pars_fragment), normal: gltf(THREE.ShaderChunk.normal_fragment_maps) };      // how three turns a picture into bumps
  said.array = { file: write('ground33.rgba', image.data), w: image.width, h: image.height, layers: image.depth };
  // The walks: the smallest court of each finish, and a street, a walk beside it and the drive, by the names the web finds them by.
  globalThis.document = {}; THREE.TextureLoader.prototype.loadAsync = async function (url) { const t = new THREE.Texture(); t.userData.url = url; return t; };
  const square = { en_cm: '100000 0 100800 0 100800 800 100000 800', triangles: '0 1 2 0 2 3' };
  const wider = { ...square, en_cm: '99900 -100 100900 -100 100900 900 99900 900' };      // the edging stands out past the walks, so it has a lip
  const doc = { date: '1933-07-15', fair_walks: ['court', 'terrace', 'promenade', 'path', 'edging'].map((finish) => ({ finish, ...(finish === 'edging' ? wider : square) })) }, meshes = W.fairWalks(doc, () => 0, null, 'full');
  for (const name of ['streets', 'leif_eriksen', 'south-side-sidewalks']) { const g = new THREE.PlaneGeometry(8, 8).toNonIndexed(); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); m.name = `context:fair:${name}`; meshes.push(m); }
  const { uv, position } = meshes[0].geometry.attributes, [e, n] = [position.getX(0), -position.getZ(0)];
  if (n || !e) throw new Error('the trial court does not lie where it was put');
  said.grid = [uv.getX(0) / e, uv.getY(0) / e];      // the walks' picture: U = c e - s n, V = s e + c n
  said.fold = foldOf(meshes.find((m) => m.name.endsWith(':edging')).geometry.attributes, said.grid);
  await W.finish1933Paving(meshes, 'full'); said.walks = {};
  for (const m of meshes) {
    const a = asked(m.material), finish = m.name.split(':').at(-1), wear = a.textures.fairWear?.value;
    said.walks[finish] = { fragment: a.fragment, vertex: a.vertex, uniforms: a.uniforms, map: !!m.material.map, bump: m.material.bumpMap ? m.material.bumpScale : 0, ownBump: m.material.bumpMap === m.material.map, normal: !!m.material.normalMap, colours: !!m.material.vertexColors };
    if (wear && !said.wear) said.wear = { file: write('walk_wear33.rgba', wear.image.data), w: wear.image.width, h: wear.image.height };
  }
} else if (WHAT === 'finish') {
  const F = await import(at('js/fair-materials-1933.js'));
  const colours = (g) => g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.5), 3));
  if (OUT) {      // the page that the finishes are baked on: pictures are decoded by PIL, and drawn to scale as a canvas does
    const canvas = () => { const c = { width: 0, height: 0, naturalWidth: undefined, px: null }; c.getContext = () => ({
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: (d) => { c.px = Uint8ClampedArray.from(d.data); },
      getImageData: () => ({ data: Uint8ClampedArray.from(c.px) }),
      drawImage: (from, sx, sy, sw, sh, dx, dy, dw, dh) => { c.px = scaled(from.px, from.width, sx, sy, sw, sh, dw, dh); } }); return c; };
    globalThis.document = { createElement: (k) => { if (k !== 'canvas') throw new Error(`the finishes ask the page for a ${k}`); return canvas(); } };
    globalThis.Image = class { async decode() { const f = fileURLToPath(this.src), raw = execFileSync(PYTHON, ['-c', 'import sys\nfrom PIL import Image\ni = Image.open(sys.argv[1]).convert("RGBA")\nsys.stdout.buffer.write(i.width.to_bytes(4, "little") + i.height.to_bytes(4, "little") + i.tobytes())', f], { maxBuffer: 1 << 28 });
      this.width = this.naturalWidth = raw.readUInt32LE(0); this.height = this.naturalHeight = raw.readUInt32LE(4); this.px = new Uint8ClampedArray(raw.buffer, raw.byteOffset + 8, raw.length - 8); (said.photographs ??= []).push(path.relative(path.resolve(WEB, '../..'), f)); } };
  }
  const g = new THREE.BoxGeometry(2, 2, 2).toNonIndexed(), m = new THREE.MeshStandardMaterial({ vertexColors: true }); colours(g); F.applyFairFinish(g, m, 'electrical_building');
  const a = asked(m), u = a.textures.uFairSurfaces; said.finish = { fragment: a.fragment, vertex: a.vertex, uniforms: a.uniforms };
  if (OUT) for (let i = 0; i < 1200 && u.value.image.width < 256; i++) await new Promise((r) => { setTimeout(r, 50); });      // the web goes on without the photographs when one is missing; this must not
  const { image } = u.value; if (OUT && image.width < 256) throw new Error('the photographs of the finishes did not arrive');
  if (OUT && said.photographs?.length !== 4) throw new Error(`the finishes are made of ${said.photographs?.length} photographs, not 4`);
  said.array = { file: write('finish33.rgba', image.data), w: image.width, h: image.height, layers: image.depth };
} else if (WHAT === 'surface') {
  const { applySurface1933 } = await import(at('js/ground-materials-1933.js')), { fragment, vertex } = asked(applySurface1933(new THREE.MeshStandardMaterial(), JSON.parse(OUT))); Object.assign(said, { fragment, vertex });
} else throw new Error(`ground, finish or surface, not ${WHAT}`);
/**
 * How the edging's picture is carried down its lip (fair-curbs.js): { top, low, drop }, the shade of a corner at the head of the
 * upright face and at its foot, and the metres between. A pixel there knows its place on the plan and its shade, and so how far
 * down it is; the picture goes on by as much, straight out from the edge. Held against every corner of the trial edging.
 */
function foldOf({ position: p, normal: n, uv, color }, [c, s]) {
  const tops = [], close = (a, b) => Math.abs(a - b) < 1e-4; let fold = null;
  const wrong = (why) => { throw new Error(`the edging is folded over its lip otherwise now: ${why}`); };
  for (let i = 0; i < p.count; i++) if (n.getY(i) < 0.5) tops.push(i);
  if (!tops.length || tops.length % 2) wrong('it has no upright face in pairs of corners');
  for (let k = 0; k < tops.length; k += 2) {
    const [a, b] = [tops[k], tops[k + 1]], drop = p.getY(a) - p.getY(b), is = { top: color.getX(a), low: color.getX(b), drop }; fold ??= is;
    if (p.getX(a) !== p.getX(b) || p.getZ(a) !== p.getZ(b) || !(drop > 0)) wrong('a foot is not under its head');
    if (['top', 'low', 'drop'].some((q) => !close(is[q], fold[q])) || !(is.top > is.low + 0.1)) wrong('its shade does not say how far down a corner is');
    for (const i of [a, b]) if (color.getY(i) !== color.getX(i) || color.getZ(i) !== color.getX(i)) wrong('its shade is a colour');
    const e = n.getX(a) * drop, north = -n.getZ(a) * drop;
    if (!close(uv.getX(b) - uv.getX(a), c * e - s * north) || !close(uv.getY(b) - uv.getY(a), s * e + c * north)) wrong('the picture does not go straight out');
  }
  return fold;
}
/** What a canvas draws: the mean of the points that fall together when it gets smaller, and a straight line between two when it gets larger. */
function scaled(px, W0, sx, sy, sw, sh, w, h) {
  const out = new Uint8ClampedArray(w * h * 4), fx = sw / w, fy = sh / h;
  if (fx >= 1 && Number.isInteger(fx) && Number.isInteger(fy)) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { let s = 0; for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) s += px[((sy + y * fy + j) * W0 + sx + x * fx + i) * 4 + c]; out[(y * w + x) * 4 + c] = s / (fx * fy); }
    return out;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = Math.max(0, Math.min(sw - 1, (x + 0.5) * fx - 0.5)), v = Math.max(0, Math.min(sh - 1, (y + 0.5) * fy - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = Math.min(sw - 1, i + 1), l = Math.min(sh - 1, j + 1);
    for (let c = 0; c < 4; c++) { const p = (q, r) => px[((sy + r) * W0 + sx + q) * 4 + c]; out[(y * w + x) * 4 + c] = (p(i, j) * (1 - a) + p(k, j) * a) * (1 - b) + (p(i, l) * (1 - a) + p(k, l) * a) * b; }
  }
  return out;
}
process.stdout.write(JSON.stringify(said));
