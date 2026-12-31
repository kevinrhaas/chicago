/**
 * still_layers.js: what stands still, but the web draws in a way of its own (T-3910).
 *
 * Imported into the page by tile_capture.js: the ruins of 1871's Saturday
 * fire and the streets that fire charred. Every place, size and colour is read from the web's own code and records.
 */
import * as THREE from 'three';

export async function ruinsLayer(layer, top, { meshLayer, omit, notes, burnt }) {
  const parts = top.children.filter((o) => /^saturday-fire:(heaps|brick|timbers|embers)$/.test(o.name)); if (parts.length !== 4) throw new Error(`${layer}: ${parts.length} of the 4 parts of the ruins are there`);
  await meshLayer(layer, top, parts); omit(`${layer}: smoke, flames and sparks`); omit(`${layer}: the glow in the coal (drawn in its shader)`);
  notes.ruins = { ...burnt.census, works: burnt.works, structures: burnt.structures };
}

/** A drawing layer that nothing in the page uses. */
const ALONE = 30;
/** Does the web char this surface where the fire has been (fire-ground.js patchFireGround)? */
export const chars = (m) => Object.hasOwn(m, 'customProgramCacheKey') && /fire-ground-\d+:/.test(m.customProgramCacheKey());
/** Cut a draw at a box on the map: { inside, outside }, each a draw or null. A triangle clear of the box is not touched. */
export function cutBox(d, [x0, z0, x1, z1]) {
  const keys = ['P', 'N', 'UV', 'UV1', 'C'].filter((k) => d[k]), size = Object.fromEntries(keys.map((k) => [k, d[k].length / (d.P.length / 3)]));
  const made = () => ({ ...Object.fromEntries(keys.map((k) => [k, []])), I: [], n: 0 }), into = made(), out = made();
  const emit = (to, poly) => { if (poly.length < 3) return; for (const v of poly) for (const k of keys) to[k].push(...v[k]); for (let i = 1; i + 1 < poly.length; i++) to.I.push(to.n, to.n + i, to.n + i + 1); to.n += poly.length; };
  const part = (poly, c, at, up) => { const r = [], side = (v) => (up ? v.P[c] - at : at - v.P[c]); poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = side(p), b = side(q); if (a >= 0) r.push(p); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const f = a / (a - b); r.push(Object.fromEntries(keys.map((k) => [k, p[k].map((v, j) => v + (q[k][j] - v) * f)]))); } }); return r; };
  for (let t = 0; t < d.I.length; t += 3) {
    let poly = [0, 1, 2].map((k) => Object.fromEntries(keys.map((name) => [name, Array.from(d[name].subarray(d.I[t + k] * size[name], (d.I[t + k] + 1) * size[name]))]))); const xs = poly.map((v) => v.P[0]), zs = poly.map((v) => v.P[2]);
    if (Math.max(...xs) <= x0 || Math.min(...xs) >= x1 || Math.max(...zs) <= z0 || Math.min(...zs) >= z1) { emit(out, poly); continue; }
    for (const [c, at, up] of [[0, x0, true], [0, x1, false], [2, z0, true], [2, z1, false]]) { emit(out, part(poly, c, at, !up)); poly = part(poly, c, at, up); if (poly.length < 3) break; }
    emit(into, poly);
  }
  const [inside, outside] = [into, out].map((o) => (o.I.length ? { UV: null, UV1: null, C: null, ...Object.fromEntries(keys.map((k) => [k, new d[k].constructor(k === 'C' ? o[k].map(Math.round) : o[k])])), I: Uint32Array.from(o.I) } : null));
  return { inside, outside };
}
/** The scene under an even light from all sides alone, for a picture of a ground's own colour. Under the page's sun and sky a black
 *  ground mirrors some 4% as well, and that went into the colour: Unreal mirrors it a second time. Returns what puts the light back. */
export function evenLight(scene) {
  const was = [], env = scene.environmentIntensity, even = new THREE.AmbientLight(0xffffff, Math.PI);
  scene.traverse((o) => { if (o.isLight) was.push([o, o.intensity]); }); for (const [o] of was) o.intensity = 0;
  scene.environmentIntensity = 0; even.layers.enableAll(); scene.add(even);
  return () => { scene.remove(even); scene.environmentIntensity = env; for (const [o, v] of was) o.intensity = v; };
}

/**
 * The charred streets seen from straight above, over the light the same shapes would receive if white: the web's
 * cinders, ash and fallen brick are drawn in its shader, by place. Four quarters, so that a picture this large
 * is never read back whole.
 */
export function charBaker({ scene, renderer, sha, meshes, margin, N = 4096 }) {
  const H = N / 2, rt = new THREE.WebGLRenderTarget(H, H, { type: THREE.FloatType }), white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), enc8 = (v) => 255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  return async (rect) => {
    // By a drawing layer of their own: the page switches heaps of coal back on while it is drawn.
    const was = [], masks = [], alone = (o) => { masks.push([o, o.layers.mask]); o.layers.enable(ALONE); };
    for (const o of meshes) { alone(o); for (let p = o; p; p = p.parent) if (!p.visible) { was.push([p, false]); p.visible = true; } } scene.traverse((o) => { if (o.isLight) alone(o); });
    const fog = scene.fog, bg = scene.background, prev = renderer.getRenderTarget(), pc = renderer.getClearColor(new THREE.Color()), pa = renderer.getClearAlpha(); scene.fog = null; scene.background = null; const relight = evenLight(scene);
    const s = rect.span * (1 + 2 * margin), px = new Uint8Array(N * N * 4), one = new Float32Array(H * H * 4), two = new Float32Array(H * H * 4); let opaque = true;
    const draw = (cam, into) => { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, H, H, into); };
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const cam = new THREE.OrthographicCamera(-s / 2 + i * s / 2, i * s / 2, j * s / 2, -s / 2 + j * s / 2, 0.5, 400); cam.position.set(rect.x, 40, rect.z); cam.up.set(0, 0, -1); cam.lookAt(rect.x, 0, rect.z); cam.updateMatrixWorld(true); cam.layers.set(ALONE);
      draw(cam, one); const worn = [...meshes].map((o) => [o, o.material]); for (const [o] of worn) o.material = white; draw(cam, two); for (const [o, m] of worn) o.material = m;
      for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) { const q = (y * H + x) * 4, p = ((y + j * H) * N + x + i * H) * 4; if (one[q + 3] <= 0.5) { opaque = false; continue; } for (let c = 0; c < 3; c++) px[p + c] = Math.round(enc8(Math.max(0, one[q + c]) / Math.max(1e-4, two[q + c]))); px[p + 3] = 255; }
    }
    relight(); renderer.setRenderTarget(prev); renderer.setClearColor(pc, pa); for (const [o, v] of was) o.visible = v; for (const [o, m] of masks) o.layers.mask = m; scene.fog = fog; scene.background = bg;
    return { w: N, h: N, px, opaque, hash: await sha(px), changes: {} };
  };
}
