/**
 * web_patches.mjs: what the web's files of 1871 and 1904 add to a material in its shader, taken from the web's own functions.
 *
 * Their shader texts are put together from parts (a wall's family, a preset's numbers), so they are not cut out of the
 * files here: this page runs the web's function on an empty material, as the web does, and keeps what it would have sent
 * to the GPU, with every number it goes with. Pictures the web paints for itself (the wear tile, the smoke of each
 * district, a street's grime, the lots) are written beside it. web_patches.py turns the texts into Unreal's.
 *
 *   node web_patches.mjs <renderers/web> <4d> <1871|1904> <out>      -> <out>/patches.json, <out>/<picture>.rgba
 */
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [web, root, year, folderOut] = process.argv.slice(2), at = (p) => pathToFileURL(`${web}/${p}`).href;
const three = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(fs.readFileSync(`${web}/index.html`, 'utf8'))[1]).imports;
// The laying out of the town's rows is a stretch of a long function of city-context.js that wants a whole page round it. It is handed out here as a
// function of its own, in that file's own words: it says which rows stand, and gives them to the soot and to the back lots as the web does.
const ROWS = ['const templates = new Map(definition.templates', 'out.containsBuilding = '];
function rowsOf(text) {
  const [a, b] = ROWS.map((m) => { if (text.split(m).length !== 2) throw new Error(`city-context.js: the rows of the town are laid out otherwise now ("${m}")`); return text.indexOf(m); });
  return `${text}\nexport async function rowsForUnreal({ doc, definition, walls, riverDoc, rings, detail, terrain, footprints, viaductBuilt, surfacing, textures, out, breathe, pause, indexCollision }) {\n${text.slice(a, b)}\nreturn { stand: lotFootprints, placed };\n}\n`;
}
registerHooks({ load: (url, context, next) => { const got = next(url, context); return url.endsWith('/js/city-context.js') ? { ...got, source: rowsOf(String(got.source)) } : got; },
  resolve: (name, context, next) => { const k = Object.keys(three).find((i) => (i.endsWith('/') ? name.startsWith(i) : name === i)); return next(k ? at(three[k].slice(2) + name.slice(k.length)) : name, context); } });
const THREE = await import('three'), js = (f) => import(at(`js/${f}.js`)), data = (f) => JSON.parse(fs.readFileSync(`${root}/data/${f}`, 'utf8'));

// --- A canvas with no browser: even fills of boxes, ellipses and lines, which is all a street's grime is painted with. Anything else it is
// asked for it lets go by, and remembers: a picture that needed it is not written.
class Sheet {
  constructor() { this.width = this.height = 1; this.ops = []; this.beyond = new Set(); }
  getContext() {
    const sheet = this, state = { globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1 }; let path = [];
    const keep = (kind, at) => sheet.ops.push([kind, at, kind === 'line' ? state.strokeStyle : state.fillStyle, state.globalAlpha, state.lineWidth]);
    const can = { beginPath: () => { path = []; }, ellipse: (...a) => path.push(['ellipse', a]), moveTo: (...a) => path.push(['from', a]), lineTo: (...a) => path.push(['to', a]), fillRect: (...a) => keep('box', a),
      fill: () => { for (const [k, a] of path) if (k === 'ellipse') keep('ellipse', a); else sheet.beyond.add('fill'); },
      stroke: () => { let p = null; for (const [k, a] of path) { if (k === 'to') keep('line', [...p, ...a]); else if (k !== 'from') sheet.beyond.add('stroke'); p = a; } } };
    return new Proxy(state, { get: (t, k) => t[k] ?? can[k] ?? (() => { sheet.beyond.add(String(k)); return { addColorStop() {}, data: new Uint8ClampedArray(sheet.width * sheet.height * 4), width: 0 }; }),
      set: (t, k, v) => { if (!(k in t)) sheet.beyond.add(String(k)); t[k] = v; return true; } });
  }
  rgba() {
    if (this.beyond.size) throw new Error(`a picture of the street is painted with more than boxes, ellipses and lines now: ${[...this.beyond].join(', ')}`);
    const { width: W, height: H } = this, px = new Float32Array(W * H * 3);
    for (const [kind, a, style, alpha, wide] of this.ops) {
      const c = new THREE.Color().setStyle(style, THREE.LinearSRGBColorSpace), rgb = [c.r * 255, c.g * 255, c.b * 255];
      const [x0, y0, x1, y1] = kind === 'box' ? [a[0], a[1], a[0] + a[2], a[1] + a[3]] : kind === 'ellipse' ? (([x, y, rx, ry]) => { const r = Math.max(rx, ry); return [x - r, y - r, x + r, y + r]; })(a)
        : [Math.min(a[0], a[2]) - wide, Math.min(a[1], a[3]) - wide, Math.max(a[0], a[2]) + wide, Math.max(a[1], a[3]) + wide];
      const inside = kind === 'box' ? (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1
        : kind === 'ellipse' ? (x, y) => { const dx = x - a[0], dy = y - a[1], s = Math.sin(a[4]), k = Math.cos(a[4]); return ((dx * k + dy * s) / a[2]) ** 2 + ((dy * k - dx * s) / a[3]) ** 2 <= 1; }
        : (x, y) => { const dx = a[2] - a[0], dy = a[3] - a[1], t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1); return t >= 0 && t <= 1 && Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) <= wide / 2; };
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) {
        let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (inside(x + (i + 0.5) / 4, y + (j + 0.5) / 4)) n++;
        if (n) for (let k = 0; k < 3; k++) { const q = (y * W + x) * 3 + k; px[q] += (rgb[k] - px[q]) * alpha * n / 16; }
      }
    }
    const got = new Uint8Array(W * H * 4).fill(255); for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) got[i * 4 + k] = Math.round(px[i * 3 + k]);
    return got;
  }
}
globalThis.document = { createElement: () => new Sheet(), createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) { this.url = v; } }), querySelector: () => null, baseURI: at('') };
globalThis.window = { location: { href: at('index.html'), search: '', pathname: new URL(at('index.html')).pathname }, addEventListener() {} };
globalThis.Image = class {};      // the strip of photographs, which never comes
THREE.TextureLoader.prototype.load = function load(url, done) { const t = new THREE.Texture({ url }); done?.(t); return t; };      // its name is enough: the picture is a file of the web

// --- What a material's hooks make of a shader that is nothing but the places the web writes at.
const FRAGMENT = ['common', 'uv_pars_fragment', '@main', 'clipping_planes_fragment', 'map_fragment', 'color_fragment', 'alphamap_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment', 'normal_fragment_maps', 'emissivemap_fragment', 'aomap_fragment', 'opaque_fragment', '@end'];
const VERTEX = ['common', 'uv_pars_vertex', '@main', 'uv_vertex', 'begin_vertex', 'project_vertex', '@end'];
const places = (list) => list.map((p) => (p[0] === '@' ? p : `#include <${p}>`)).join('\n'), cut = (text) => { const [head, main, more] = text.split(/@main|@end/); if (more.trim()) throw new Error('a patch writes after the shader'); return { head, main }; };
const surfaces = {}, pictures = {}, named = new Map();
/** A picture's own name, and its bytes written once: the rows as they lie in the texture, the first at v = 0. */
function picture(texture) {
  if (named.has(texture.uuid)) return named.get(texture.uuid);
  if (texture.isDataArrayTexture) return 'strip';      // the eleven photographs in one: web_photos.py brings them
  const url = texture.image?.url ?? texture.image?.src; let name, size = {};
  if (url) { name = decodeURIComponent(url).split('/').pop().replace(/\.\w+$/, ''); size = { file: decodeURIComponent(new URL(url).pathname), flip: texture.flipY }; }
  else {
    const painted = texture.image instanceof Sheet, { width: w, height: h } = texture.image, bytes = painted ? texture.image.rgba() : texture.image.data, n = bytes.length / (w * h), rgba = new Uint8Array(w * h * 4).fill(255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < n; k++) rgba[(y * w + x) * 4 + k] = bytes[((texture.flipY ? h - 1 - y : y) * w + x) * n + k];
    name = texture.name || `painted_${named.size}`; fs.writeFileSync(`${folderOut}/${name}.rgba`, rgba); size = { w, h };
  }
  pictures[name] = { ...size, wrap: texture.wrapS === THREE.RepeatWrapping, smooth: texture.magFilter !== THREE.NearestFilter, mips: texture.minFilter === THREE.LinearMipmapLinearFilter };
  named.set(texture.uuid, name); return name;
}
const plain = (v) => (v?.isTexture ? { picture: picture(v) } : v?.isColor ? [v.r, v.g, v.b] : typeof v === 'boolean' ? Number(v) : v?.toArray ? v.toArray() : v?.isVector4 ? [v.x, v.y, v.z, v.w] : Array.isArray(v) ? v.map(plain) : v ?? null);
function seen(name, material, more = {}) {
  const shader = { uniforms: {}, fragmentShader: places(FRAGMENT), vertexShader: places(VERTEX) };
  material.onBeforeCompile(shader, null);
  for (const [part, text] of more.without ?? []) { if (!text || !shader[part].includes(text)) throw new Error(`${name}: the web no longer writes what is left out here: ${String(text).trim().slice(0, 60)}`); shader[part] = shader[part].replace(text, ''); }
  const uniforms = {}; for (const [k, u] of Object.entries(shader.uniforms)) if (!more.drop?.(k)) uniforms[k] = plain(u.value);
  if (uniforms.uPhotoStrip) uniforms.uPhotoOn = 1;      // the web turns it on when its photographs have come
  const inlined = (t) => t.replace(/#include <normal_fragment_maps>/g, THREE.ShaderChunk.normal_fragment_maps);
  surfaces[name] = { fragment: cut(inlined(shader.fragmentShader)), vertex: cut(shader.vertexShader), uniforms, rough: material.roughness, colour: material.color.toArray(), ...(more.corner ? { corner: more.corner } : {}) };
}
const summer = (season) => [['fragmentShader', season.SEASON_FRAGMENT_APPLY], ['vertexShader', /^.*vChiSeasonUp =.*$/m.exec(season.SEASON_VERTEX_ASSIGN)?.[0]]];      // no snow, dry grass or fallen leaves
const fresh = () => new THREE.MeshStandardMaterial(), rooms = (k) => /^uFr(Atlas|Forms|Kinds)$/.test(k);      // the rooms' pictures are baked when the web is published and are not in the source

// --- Which wear a surface gets is the web's decision too. The calls are read where the web makes them, in the web's order and with the web's
// options, and made again here on an empty material; a call nobody here knows stops the import.
const { weather } = await js('weathering'), { patchPhotoSurface } = await js('photo-surfaces-1871'), { patchHeapSurface } = await js('heap-surfaces-1871');
const WEAR = { weather, patchPhotoSurface, patchHeapSurface };
const LEFT = ['patchGoods', 'bounceWalls', 'patchRoundTurn'];      // boards, hoops and sacks: a named gap; the street's warm light: Unreal's own; round walls: a named gap
const sources = new Map(), source = (f) => { if (!sources.has(f)) sources.set(f, fs.readFileSync(`${web}/js/${f}.js`, 'utf8').replace(/^(\s*\*.*|\s*\/\*\*.*)$/gm, '').replace(/(^|[\s;,{])\/\/[^\n]*/g, '$1')); return sources.get(f); };
const closes = (t, i) => { const open = t[i], shut = { '(': ')', '{': '}' }[open]; for (let k = i, deep = 0; k < t.length; k++) { deep += t[k] === open ? 1 : t[k] === shut ? -1 : 0; if (!deep) return k; } throw new Error('a bracket is not closed'); };
function said(text, scope, what) { try { return new Function(...Object.keys(scope), `return [${text}];`)(...Object.values(scope)); } catch (e) { throw new Error(`${what} is asked for with something not known here: ${text.trim().slice(0, 80)} (${e.message})`); } }
const stands = (f, text, what) => { if (source(f).split(text).length !== 2) throw new Error(`${f}.js: ${what} otherwise now ("${text.slice(0, 70)}")`); };
const FULL = { detail: 'full', light: false, confidence: null, photoAssetBase: () => null, doc: { scene: year } }, taken = new Map();      // the export is made at full detail
/** An empty material, worn as the web wears the one it calls `name` in `f`. */
function wornAs(f, name) {
  const t = source(f), what = `${f}.js: ${name}`, MAKES = '(\\w+) = new THREE\\.MeshStandardMaterial\\(\\{';      // named as it is made, or in the line after
  const made = [...t.matchAll(new RegExp(`${MAKES}[^}]*\\bname: '${name}'|${MAKES}[^}]*\\}\\);\\s*(?:\\1|\\2)\\.name = '${name}'`, 'g'))]; if (made.length !== 1) throw new Error(`${what} is made ${made.length} times now`);
  const v = made[0][1] ?? made[0][2], at = made[0].index + made[0][0].length, end = new RegExp(`confidence\\?\\.patch(?:\\?\\.)?\\(${v}\\)`, 'g'); end.lastIndex = at;
  const stop = end.exec(t)?.index, m = fresh(); if (!stop) throw new Error(`${what} is not handed on as it was`);
  for (const c of t.slice(at, stop).matchAll(new RegExp(`(?<![\\w.])(\\w+)\\(${v}\\b`, 'g'))) {
    const i = at + c.index, open = i + c[1].length, args = t.slice(open + 1, closes(t, open)), asked = /[^;{}\n]*$/.exec(t.slice(0, i))[0].trim();
    if (LEFT.includes(c[1])) continue;
    if (!WEAR[c[1]] || asked) throw new Error(`${what} is given ${asked} ${c[1]}(${args}), which is not known here`);
    WEAR[c[1]](m, ...said(args, { ...FULL, [v]: m }, what).slice(1)); taken.set(f, (taken.get(f) ?? 0) + 1);
  }
  return m;
}
/** Every call of `names` in a file has been read, but for `others` of them that are read elsewhere. */
const allRead = (f, names, others = 0) => { const n = [...source(f).matchAll(new RegExp(`(?<![\\w.])(${names.join('|')})\\(`, 'g'))].length - others; if (n !== (taken.get(f) ?? 0)) throw new Error(`${f}.js: wears ${n} materials, and ${taken.get(f) ?? 0} of them are known here`); };
/** The same wear on several of the web's materials, which are one surface here. */
function wornAlike(list) {
  const made = list.map(([f, name]) => wornAs(f, name)), keys = made.map((m) => String(m.customProgramCacheKey()));
  if (new Set(keys).size !== 1) throw new Error(`${list.map(([f, n]) => `${n} (${f}.js)`).join(', ')} are not worn alike now: ${keys.join(' / ')}`);
  return made[0];
}
if (year === '1871') {
  const doc = data('context/1871.json'), kit = data('context/1871/kit.json'), city = await js('city-weather-1871'), context = await js('city-context'), rings = data(doc.detail_rings), beside = (p) => JSON.parse(fs.readFileSync(new URL(p, pathToFileURL(`${root}/data/${doc.detail_rings}`)), 'utf8'));
  // city-context.js has a table of its own of which stock is worn how, where the kit is read: the first row that fits a material's name.
  const words = { ...FULL, doc, definition: kit }, constant = (k) => { const m = [...source('city-context').matchAll(new RegExp(`const ${k}=([^;\\n]+);`, 'g'))]; if (m.length !== 1) throw new Error(`city-context.js: does not say "${k}" once now`); return said(m[0][1], words, `city-context.js: ${k}`)[0]; };
  words.groundY = constant('groundY'); words.closeRelief = constant('closeRelief');
  const table = [...source('city-context').matchAll(/if \((.+)\) (weatherCity|weatherParts)\(m,(\{.*\})\);/g)], row = (name) => table.find(([, asked]) => said(asked, { m: { name } }, 'city-context.js: a wall')[0]);
  const wall = (name) => { const r = row(name); if (!r) throw new Error(`city-context.js: no longer wears ${name}`); return city[r[2]](fresh(), said(r[3], { ...words, m: { name } }, `city-context.js: ${name}`)[0]); };
  const others = [...source('city-context').matchAll(/weatherCity\((?:farMaterial|material),(\{[^}]*\})\);/g)], all = [...source('city-context').matchAll(/(?<![\w.])weather(?:City|Parts)\(/g)].length, near = JSON.stringify(said(row('city_context_1871_atlas')?.[3] ?? 'null', words, 'city-context.js: the atlas'));
  if (all !== table.length + others.length || others.some((o) => JSON.stringify(said(o[1], words, 'city-context.js: the far town')) !== near)) throw new Error('city-context.js: the far town or the facades are worn otherwise than the near town now');
  // The streets: the web lays them from the year's floors, so it is given those, and each of its materials is looked at.
  const street = await js('street-surfaces-1871'), made = {};
  const stock = ['woodblock', 'setts', 'dirt', 'plank'].map((k) => ({ material: Object.assign(fresh(), { name: `1871_${k}` }), userData: { layers: [k === 'plank' ? 'walks' : 'streets'] } }));
  stock.unshift({ material: stock[3].material, userData: { layers: ['crossings'] } });
  const streets = [...source('city-context').matchAll(/const surfacing=dressStreetSurfaces\(infrastructureMeshes,(\{[\s\S]*?\})\);/g)];
  if (streets.length !== 1) throw new Error('city-context.js: dresses the streets otherwise now');
  const laid = street.dressStreetSurfaces(stock, said(streets[0][1], { ...words, rings }, 'city-context.js: the streets')[0]);
  for (const o of [...stock, ...laid.meshes]) made[o === stock[0] ? 'crossing' : o.material.name.slice(5)] = o.material;
  // The rows that stand: the town's, the river's lots and the fronts that fill its street walls, less those a named building or a landmark stands on.
  // They lay the soot and part the back lots, the named buildings with them, as city-context.js does it (rowsForUnreal, above).
  const { Heightfield } = await js('terrain'), { footprintsFrom } = await js('walker'), { createLandmarks } = await js('landmarks'), { buildViaducts } = await js('viaduct-1871');
  const folder = `${root}/data/terrain/epochs/${data('scenes/1871.json').terrain_epoch}`, meta = JSON.parse(fs.readFileSync(`${folder}/heightfield.json`, 'utf8')), bin = fs.readFileSync(`${folder}/${meta.bin}`), field = new Heightfield().adopt(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
  const terrain = { surfaceHeight: (e, n) => field.sample(e, n), groundHeight: (e, n) => field.sample(e, n), isWater: (e, n) => field.sample(e, n) < 0, inBounds: (e, n) => field.contains(e, n) };
  const named = footprintsFrom(new Map(data('sidecars/1871/index.json').structures.map((r) => [r.id, { id: r.id, sidecar: data(r.sidecar) }])));
  const marks = createLandmarks({ doc: data('landmarks/1871.json'), terrain, footprints: named, fireTier: true, streetTopY: doc.surface_heights_m.road, walks: doc.walk_surfaces });
  stands('context', 'footprints = footprints.concat(marks.footprints, marks.clears ?? []);', 'joins the landmarks to the named buildings');
  const textures = new Set(), out = { census: { styleCounts: {}, districtCounts: {}, buildings: 0, dropped: 0 } }, walls = beside(rings.street_walls), riverDoc = beside('river_front_1871.json');
  const rows = await context.rowsForUnreal({ doc, definition: kit, walls, riverDoc, rings, detail: 'full', terrain, footprints: [...named, ...marks.footprints, ...marks.clears ?? []], viaductBuilt: buildViaducts(beside(rings.viaducts), { trackLaid: true }), surfacing: laid, textures, out, breathe: () => null, pause: async () => {}, indexCollision() {} });
  const [soot, lots] = [...textures]; if (textures.size !== 2 || soot.name !== 'city-1871-soot-field') throw new Error('city-context.js: the rows lay other pictures than the soot and the lots now');
  soot.name = 'soot'; lots.name = 'lots'; surfaces.rows = { stand: rows.stand.length, dropped: out.census.dropped, named: rows.placed.length };
  seen('City1871', wall('city_context_1871_atlas'), { drop: rooms });
  for (const k of ['brick', 'stone', 'clapboard', 'painted']) seen(`Front1871${k[0].toUpperCase()}${k.slice(1)}`, wall(`fronts_${k}`), { drop: rooms });
  seen('Parts1871', wall('fronts_parts'), { drop: rooms });
  const { wearStructure } = await js('structure-wear-1871'); seen('Works1871', wearStructure(fresh()));
  stands('main', "YEAR === '1871' ? (await import('./structure-wear-1871.js')).wearStructure : null", 'chooses the wear of the named buildings'); if (!source('main').includes('landmarkInteriors, wear: structureWear,')) throw new Error('main.js: hands the wear of the named buildings on otherwise now'); stands('buildings', 'wear?.(material);', 'wears the named buildings');
  const grime = new Set();
  for (const [name, m] of Object.entries(made)) { m.onBeforeCompile = ((was) => (s, r) => { was.call(m, s, r); const g = s.uniforms.uGrimeMap?.value; if (g && !grime.has(g)) { grime.add(g); g.name = 'street_grime'; } })(m.onBeforeCompile); if (name !== 'crossing') seen(`Street1871${name.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}`, m); }
  // Where a place lies in the picture of the lots. The web says it at each corner (`lotuv`), one straight line for a whole box of blocks;
  // here the boxes themselves say it, read off those corners. A few corners of the web's cut ground are counted to a neighbour's box: the greater part counts.
  const g = laid.meshes.find((o) => o.material.name === '1871_yard').geometry, P = g.attributes.position, U = g.attributes.lotuv, I = g.index.array, cell = laid.census.yardLots.cell, su = 1 / (lots.image.width * cell), sv = 1 / (lots.image.height * cell);
  surfaces.Street1871Yard.boxes = street.YARD_GROUND.map(({ id, e, n }) => {
    const votes = new Map(); let all = 0;
    for (let q = 0; q < I.length; q += 3) {
      const v = [0, 1, 2].map((k) => I[q + k]), x = v.reduce((a, k) => a + P.getX(k) / 3, 0), z = v.reduce((a, k) => a + P.getZ(k) / 3, 0);
      if (x < e[0] || x > e[1] || -z < n[0] || -z > n[1]) continue;
      const keys = v.map((k) => `${(U.getX(k) - P.getX(k) * su).toFixed(3)},${(U.getY(k) + P.getZ(k) * sv).toFixed(3)}`); all++;
      if (keys.every((k) => k === keys[0])) { const had = votes.get(keys[0]) ?? { n: 0, at: [U.getX(v[0]) - P.getX(v[0]) * su, U.getY(v[0]) + P.getZ(v[0]) * sv] }; had.n++; votes.set(keys[0], had); }
    }
    const best = [...votes.values()].sort((a, b) => b.n - a.n)[0];
    if (!best || best.n < 0.6 * all) throw new Error(`the yards of ${id} do not lie in the picture of the lots as they did: street-surfaces-1871.js, uvs`);
    return { box: [e[0], -n[1], e[1], -n[0]], from: best.at };      // east and south; what east 0, south 0 would read
  });
  surfaces.Street1871Yard.a_metre = [su, -sv];
}
// The stand-in landmarks: a photograph, a heap's lumps or a pile's boards, and the wear over them.
seen('Landmark', wornAs('landmarks', 'context-landmarks')); allRead('landmarks', Object.keys(WEAR), 1);      // the one other is the grounds' photographs: web_photos.py
seen('Goods', year === '1871' ? wornAlike([['landmark-dress', 'landmark-dress-goods'], ['river-front-1871', 'context-1871-river-goods'], ['river-front-1871', 'context-1871-docks']]) : wornAs('landmark-dress', 'landmark-dress-goods'));
allRead('landmark-dress', Object.keys(WEAR));
if (year === '1871') {
  seen('Heap1871', wornAs('dock-heaps-1871', 'context-1871-dock-heaps'));
  // The piers of the railways' bridges; a span that stands open would wear the same, and is not exported.
  seen('Bridge1871', wornAlike([['swing-bridges-1871', 'rail-swing-piers-1871'], ['swing-bridges-1871', 'swing-span-1871']]));
  for (const f of ['river-front-1871', 'dock-heaps-1871', 'swing-bridges-1871']) allRead(f, Object.keys(WEAR));
  stands('landmarks', "key.endsWith(':pond') ? (pondMat ??= pondMaterial(terrain, confidence, detail)) : groundMat", 'lays the ponds');
  seen('TreeBox1871', (await js('street-trees')).createTreeBoxes([{ e: 0, n: 0, y_m: 0 }], []).mesh.material);      // the plank frame round a street tree
  const season = await js('season');
  seen('Pond1871', (await js('ponds-1871')).pondMaterial({}, null, 'light'), { without: summer(season), drop: (k) => k === 'uGustClock' });      // the gust's clock runs; without the picture of the clouds: Unreal mirrors its own
}
if (year === '1904') {
  // The streets as the web lays them from the year's own records, on level ground: two of their pavings take the tracks of wheels (street-grid.js).
  THREE.TextureLoader.prototype.loadAsync = async function loadAsync(url) { return this.load(String(url)); };
  globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(fileURLToPath(url), 'utf8')) });
  const season = await js('season'), problems = [], folder = (p) => pathToFileURL(`${root}/${p}/`), grid = await (await js('street-grid')).createStreetGrid({ dataBase: folder('data'), assetBase: folder('assets'), sceneId: year, problems, terrain: { surfaceHeight: () => 0, groundHeight: () => 0 } });
  if (problems.length) throw new Error(problems.join('; '));
  for (const [name, paving] of [['Asphalt1904', 'sheet_asphalt'], ['Macadam1904', 'macadam']]) {
    let m = null; grid.group.traverse((o) => { if (o.material?.name === `street-grid-carriageway-${paving}` && /-mapped-wear$/.test(o.material.customProgramCacheKey()) && !/seam/.test(o.material.customProgramCacheKey())) m ??= o.material; });
    if (!m) throw new Error(`no street of ${paving} is laid with wheel tracks now: street-grid.js`);
    seen(name, m, { without: summer(season) });
  }
  // The coach houses' brick and boards (buildings.js, where a model's material is named). Their sash, panes and iron go by numbers that are
  // worked out from the model's own corners; Unreal's copy of the model has none, so that part is cut off here.
  const alley = await js('alley-finish-1904');
  stands('buildings', "record.sidecar?.archetype === 'k12_coach_house' ? alleyRole(bodyRole) : 0", 'chooses the coach houses'); stands('buildings', 'if (alley) finishAlley(material, prepared.geo, alley);', 'finishes the coach houses');
  for (const [name, wall] of [['Alley1904Brick', 'k12_brick'], ['Alley1904Rubbed', 'k12_rubbed_brick'], ['Alley1904Timber', 'k12_painted_timber']]) {
    const role = alley.alleyRole(wall), geo = new THREE.PlaneGeometry(1, 1), m = fresh(); if (!(role > 0 && role < 3.5)) throw new Error(`${wall} is no wall of alley-finish-1904.js now`);
    alley.finishAlley(m, geo, role); const shader = { uniforms: {}, fragmentShader: places(FRAGMENT), vertexShader: places(VERTEX) }; m.onBeforeCompile(shader, null);
    const t = shader.fragmentShader, from = t.indexOf(' else if (vAlley.w > .5) {'); let to = t.indexOf('{', from), deep = 0; if (from < 0) throw new Error('alley-finish-1904.js tells walls from panes otherwise now');
    do { deep += t[to] === '{' ? 1 : t[to] === '}' ? -1 : 0; to++; } while (deep);
    const a = geo.getAttribute('_alley'); seen(name, m, { without: [['fragmentShader', t.slice(from, to)]], corner: { _alley: [0, 1, 2, 3].map((k) => a.getComponent(0, k)) } });
  }
}
const { rows, ...made } = surfaces; fs.writeFileSync(`${folderOut}/patches.json`, JSON.stringify({ year, surfaces: made, pictures, rows }));
