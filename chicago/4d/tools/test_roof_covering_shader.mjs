/** T-4686: two roof coverings with different shader text must not share one program. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = pathToFileURL(path.join(APP, 'renderers/web/vendor/three-0.185.1/three.module.js')).href;
const THREE = await import(three);
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
const keyOf = read('renderers/web/js/confidence.js').match(/export function programKeyOf[\s\S]*?\n}\n/)[0].replace('export ', '');
const fixture = `const THREE = await import(${JSON.stringify(three)});
${keyOf}
const captureHooks = () => null, registerPatch = () => {}, structureFrameGLSL = (n) => 'vec3 ' + n + ' = transformed;';
const resolveBases = () => ({ assetBase: 'https://example.test/data/' }), ktx2Beside = (u) => u;
const loadSheet = async () => new THREE.Texture();
const loadSubstrate = async () => ({ normal: new THREE.Texture(), orl: new THREE.Texture(), tileM: 2 });
`;
globalThis.fetch = async () => ({ ok: true, json: async () => ({ span_m: 3, id: 'sheet' }) });
const source = fixture + read('renderers/web/js/roof-relief.js').replace(/^import .*$/mg, '');
const { loadRoofRelief } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
const relief = await loadRoofRelief();
assert.equal(relief.problem, null);

const roof = (name, prepare = () => {}) => {
  const m = new THREE.MeshStandardMaterial({ name, roughness: 0.9 });
  prepare(m);
  relief.apply(m);
  const lib = THREE.ShaderLib.physical;
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(shader, null);
  return { key: m.customProgramCacheKey(), text: shader.vertexShader + shader.fragmentShader };
};
const shingle = roof('roof_shingle'), board = roof('roof_board');
assert.notEqual(shingle.text, board.text, 'only the shingle multiplies by its tone');
assert.notEqual(shingle.key, board.key, 'boards would run the shingle\'s program and draw black');
assert.equal(shingle.key, roof('roof_shingle').key, 'one covering stays one program');
assert.equal(board.key, roof('roof_board').key, 'one covering stays one program');
const hooked = roof('roof_board', (m) => { m.customProgramCacheKey = () => 'earlier'; });
assert.notEqual(hooked.key, board.key, 'an earlier hook stays part of the key');
console.log('PASS roof coverings: each shader text has its own program key');
