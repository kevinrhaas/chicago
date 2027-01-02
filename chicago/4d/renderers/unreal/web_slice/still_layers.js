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

/* -------------------------------------------------------- the floor of a boat */

/**
 * In an open boat the web hides the river with a lid that is never seen: it writes depth and no colour (`colorWrite: false`; crossings.js,
 * vessel-model.js). Unreal has no such thing, and the lid was a white board from stem to stern. Without it the river stands between the
 * thwarts. So the boat gets a floor there: a finger over the water, as wide as the hull is at that height, in the colour of the wood beside it.
 * A boat that lies dry needs none.
 *
 * `lid`: the lid's corners in the world, three to a triangle; it may cover several boats. `hulls`: [{ P, I, C }] in the world, what stands round it.
 * Returns { P, N, UV, UV1, C, I }, or null.
 */
const OVER_M = 0.015, INSET_M = 0.02, STATIONS = 28;
export function boatFloor(lid, hulls, waterY) {
  const y = waterY + OVER_M, seg = [], woods = [], P = [], C = [], I = [], key = (i) => [0, 1, 2].map((k) => Math.round(lid[i * 3 + k] * 1e3)).join();
  // One boat's lid hangs together by its corners.
  const own = new Map(), root = (k) => { while (own.get(k) !== k) k = own.get(k); return k; }, boats = new Map();
  for (let i = 0; i < lid.length / 3; i++) if (!own.has(key(i))) own.set(key(i), key(i));
  for (let t = 0; t < lid.length / 3; t += 3) for (const j of [1, 2]) own.set(root(key(t + j)), root(key(t)));
  for (let i = 0; i < lid.length / 3; i++) { const r = root(key(i)); if (!boats.has(r)) boats.set(r, []); boats.get(r).push([lid[i * 3], lid[i * 3 + 2]]); }
  for (const h of hulls) {
    for (let t = 0; t < h.I.length; t += 3) {      // where the hull goes through that height
      const cut = [];
      for (let k = 0; k < 3; k++) { const p = h.I[t + k] * 3, q = h.I[t + (k + 1) % 3] * 3, a = h.P[p + 1] - y, b = h.P[q + 1] - y; if ((a < 0) !== (b < 0)) { const s = a / (a - b); cut.push([h.P[p] + s * (h.P[q] - h.P[p]), h.P[p + 2] + s * (h.P[q + 2] - h.P[p + 2])]); } }
      if (cut.length === 2) seg.push(cut);
    }
    if (h.C) for (let i = 0; i < h.P.length / 3; i++) woods.push([h.P[i * 3], h.P[i * 3 + 1], h.P[i * 3 + 2], h.C[i * 4], h.C[i * 4 + 1], h.C[i * 4 + 2]]);
  }
  for (const at of boats.values()) {
    let from = at[0], to = at[0]; for (const q of [0, 1]) { void q; from = at.reduce((p, c) => (Math.hypot(c[0] - to[0], c[1] - to[1]) > Math.hypot(p[0] - to[0], p[1] - to[1]) ? c : p)); [from, to] = [to, from]; }
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]); if (!(long > 0.5)) continue;
    const d = [(to[0] - from[0]) / long, (to[1] - from[1]) / long], across = [-d[1], d[0]], side = (p) => (p[0] - from[0]) * across[0] + (p[1] - from[1]) * across[1], along = (p) => (p[0] - from[0]) * d[0] + (p[1] - from[1]) * d[1];
    const mid = (Math.min(...at.map(side)) + Math.max(...at.map(side))) / 2, wide = (Math.max(...at.map(side)) - Math.min(...at.map(side))) / 2 + 0.05;
    const here = seg.map((s) => s.map((p) => [along(p), side(p) - mid])).filter(([p, q]) => Math.min(p[1], q[1]) < wide && Math.max(p[1], q[1]) > -wide);
    let last = null;
    for (let i = 0; i <= STATIONS; i++) {
      const s = (i / STATIONS) * long; let l = null, r = null;
      for (const [p, q] of here) { if ((p[0] < s) === (q[0] < s)) continue; const v = p[1] + (s - p[0]) / (q[0] - p[0]) * (q[1] - p[1]); if (Math.abs(v) > wide) continue; if (v < 0) l = Math.min(l ?? 0, v); else r = Math.max(r ?? 0, v); }
      if (l === null || r === null || r - l < 3 * INSET_M) { last = null; continue; }
      const row = [l + INSET_M, r - INSET_M].map((v) => {
        const x = from[0] + d[0] * s + across[0] * (v + mid), z = from[1] + d[1] * s + across[1] * (v + mid); let near = Infinity, wood = [0, 0, 0];
        for (const w of woods) { const q = (w[0] - x) ** 2 + (w[1] - y) ** 2 + (w[2] - z) ** 2; if (q < near) { near = q; wood = w.slice(3); } }
        P.push(x, y, z); C.push(...wood, 65535); return P.length / 3 - 1;
      });
      if (last) I.push(last[0], last[1], row[0], row[0], last[1], row[1]);
      last = row;
    }
  }
  if (!I.length) return null;
  const up = (P[I[1] * 3 + 2] - P[I[0] * 3 + 2]) * (P[I[2] * 3] - P[I[0] * 3]) - (P[I[1] * 3] - P[I[0] * 3]) * (P[I[2] * 3 + 2] - P[I[0] * 3 + 2]); if (up < 0) for (let t = 0; t < I.length; t += 3) [I[t + 1], I[t + 2]] = [I[t + 2], I[t + 1]];
  return { P: Float32Array.from(P), N: Float32Array.from(P, (_, i) => (i % 3 === 1 ? 1 : 0)), UV: null, UV1: null, C: Uint16Array.from(C), I: Uint32Array.from(I) };
}
