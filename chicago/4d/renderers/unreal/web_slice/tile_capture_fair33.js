/**
 * tile_capture_fair33.js: the numbers that 1933's finishes, fence and rails read at a corner, where web_fair33.py looks for them (T-4675).
 *
 * The engine keeps a coordinate in 16 bits: eleven for a whole number and one for its sign. So every whole number here
 * stays between -2047 and 2048, and a length in metres near nought.
 *  - a finish (fair-materials-1933.js) has four bytes a corner. The height over the ground runs from corner to corner and
 *    goes into the colour's fourth channel. The other three are the same all over a face: 24 bits, put into one pair.
 *    Where the finish wears a picture of windows its own coordinates stay first and the pair comes second.
 *  - the steel fence (edges-1933.js) has metres along, metres up, and whether a corner is on a sheet.
 *  - a surface laid by metres along a line (the car tracks: 5.7 km) is moved back by whole eights, and their number goes along.
 */
import * as THREE from 'three';

export const HALF = 2047, EIGHT = 8;
const pair = (v) => [(v >> 12) - HALF, (v & 4095) - HALF];
/** What `pair` put together: [finish with its role, facing, tilt with its turn]. web_fair33.py does the same. */
export const unpaired = (x, y) => { const v = (x + HALF) * 4096 + y + HALF; return [v >> 16, (v >> 8) & 255, v & 255]; };

function finishNumbers(g, record) {
  const { aFairFinish: f, aFairFrame: q, uv } = g.attributes, n = g.attributes.position.count, at = record.sheet ? 'uv1' : 'uv';
  if (!f || !q || f.itemSize !== 2 || q.itemSize !== 2) throw new Error('a finish of 1933 whose corners carry no aFairFinish and aFairFrame');
  if (record.sheet && !uv) throw new Error('a finish of 1933 wears a picture and has no coordinates for it');
  if (g.index) throw new Error('a finish of 1933 with shared corners: a face has no numbers of its own');
  const U = new Float32Array(n * 2), H = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const k = i - i % 3; for (const [a, c] of [[f, 0], [q, 0], [q, 1]]) if (a.getComponent(i, c) !== a.getComponent(k, c)) throw new Error(`a face of 1933 has two finishes (corner ${i})`);
    U.set(pair(f.getX(i) * 65536 + q.getX(i) * 256 + q.getY(i)), i * 2); H[i] = f.getY(i);
  }
  g.setAttribute(at, new THREE.BufferAttribute(U, 2)); g.setAttribute('aFairFamily', new THREE.BufferAttribute(H, 1));
  return at;
}
function sheetNumbers(g) {
  const s = g.attributes.aSheet, n = g.attributes.position.count; if (!s) throw new Error('the fence of 1933 carries no aSheet');
  const A = new Float32Array(n * 2), B = new Float32Array(n * 2); for (let i = 0; i < n; i++) { A.set([s.getX(i), s.getY(i)], i * 2); B[i * 2 + 1] = s.getZ(i); }
  g.setAttribute('uv', new THREE.BufferAttribute(A, 2)); g.setAttribute('uv1', new THREE.BufferAttribute(B, 2));
}
function alongNumbers(g) {
  const { uv, uv1 } = g.attributes, n = uv?.count; if (!uv || !uv1) throw new Error('a surface of 1933 laid by metres has none');
  if (g.index) throw new Error('a surface of 1933 laid by metres shares its corners');
  const A = new Float32Array(n * 2), B = new Float32Array(n * 2);
  for (let i = 0; i < n; i += 3) {
    const by = Math.round((uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3 / EIGHT); if (Math.abs(by) > 2047) throw new Error(`a line of 1933 is ${by * EIGHT} m long`);
    for (let j = i; j < i + 3; j++) { if (uv1.getX(j)) throw new Error('a surface of 1933 laid by metres also lies across a road'); A.set([uv.getX(j) - by * EIGHT, uv.getY(j)], j * 2); B.set([by, uv1.getY(j)], j * 2); }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(A, 2)); g.setAttribute('uv1', new THREE.BufferAttribute(B, 2));
}

/** After faceKinds of tile_capture_fairs.js: once a shape, however many of its materials ask. */
export function fair33Numbers(g, record) {
  const kind = record.recipe.includes('fair_finish33') ? 'finish' : record.recipe.includes('fair_fence33') ? 'fence' : record.surface?.uv ? 'along' : null; if (!kind) return;
  const was = g.userData.fair33, now = `${kind}${record.sheet ? ' with a picture' : ''}`; if (was && was !== now) throw new Error(`one shape of 1933 is ${was} and ${now}`);
  if (!was) { ({ finish: finishNumbers, fence: sheetNumbers, along: alongNumbers })[kind](g, record); g.userData.fair33 = now; }
  record.numbers = { finish: `TEXCOORD_${record.sheet ? 1 : 0}: 24 bits in two parts of 12, each less ${HALF}: the finish with its role, the facing, the tilt with its turn; COLOR_0.a * 255: height over the ground in quarters of a metre`,
    fence: 'TEXCOORD_0: metres along the fence and up it; TEXCOORD_1.y: 1 on a sheet', along: `TEXCOORD_0: metres along the line less ${EIGHT} * TEXCOORD_1.x, metres across` }[kind];
}
/** Which of these surfaces have a second pair. */
export const second33 = (record) => record.recipe.includes('fair_fence33') || (record.recipe.includes('fair_finish33') && !!record.sheet);
