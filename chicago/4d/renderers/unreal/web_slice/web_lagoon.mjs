/**
 * web_lagoon.mjs: the Lake Park lagoon of 1871 as the web lays it on its water (lagoon-1871.js, chained in main.js), for web_lagoon.py.
 * The web's function runs on an empty water material over the year's own plan and heightfield; what it would send to the GPU is printed.
 *
 *   node web_lagoon.mjs <renderers/web> <4d>      -> {fragment, uniforms} as JSON
 */
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const [web, root] = process.argv.slice(2), at = (p) => pathToFileURL(`${web}/${p}`).href;
const three = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(fs.readFileSync(`${web}/index.html`, 'utf8'))[1]).imports;
registerHooks({ resolve: (name, context, next) => { const k = Object.keys(three).find((i) => (i.endsWith('/') ? name.startsWith(i) : name === i)); return next(k ? at(three[k].slice(2) + name.slice(k.length)) : name, context); } });
globalThis.document = { baseURI: at('index.html'), createElement: () => ({ getContext: () => null }), querySelector: () => null };
globalThis.window = { location: { href: at('index.html'), search: '' }, addEventListener() {} };
const THREE = await import('three'), { Heightfield } = await import(at('js/terrain.js')), { createLagoon1871 } = await import(at('js/lagoon-1871.js'));

const plan = JSON.parse(fs.readFileSync(`${root}/data/context/1871/plan.json`, 'utf8')), lagoon = plan.water_polygons?.find((w) => w.id === 'lake_park_lagoon');
if (!lagoon) throw new Error('the plan of 1871 has no lake_park_lagoon now');
const scene = JSON.parse(fs.readFileSync(`${root}/data/scenes/1871.json`, 'utf8')), folder = `${root}/data/terrain/epochs/${scene.terrain_epoch}`;
const meta = JSON.parse(fs.readFileSync(`${folder}/heightfield.json`, 'utf8')), bin = fs.readFileSync(`${folder}/${meta.bin}`), field = new Heightfield().adopt(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
const material = new THREE.MeshStandardMaterial(), shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <opaque_fragment>' };
const made = createLagoon1871({ water: { material }, ring: lagoon.polygon, three: THREE, heightAt: (e, n) => field.sample(e, n), waterY: lagoon.water_level_m ?? 0, filledNorthOf: lagoon.filled_north_of_n_m ?? null });
if (!made) throw new Error('the web finds no water in the lagoon of 1871');
material.onBeforeCompile(shader, null);
const plain = (v) => (v?.toArray ? v.toArray() : Array.isArray(v) ? v.map(plain) : v);
console.log(JSON.stringify({ fragment: shader.fragmentShader, uniforms: Object.fromEntries(Object.entries(shader.uniforms).map(([k, u]) => [k, plain(u.value)])) }));
