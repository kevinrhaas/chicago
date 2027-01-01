// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * figure-light.js — T-4030: the people, the horses and the driven vehicles catch the light
 * of the lamps, the lit windows and the burning city at night.
 *
 * The owner, 2026-12-06: "People, horses and wagons catch lamp, window and fire light at
 * night." Until this the lamps (night-lights.js, street-furniture.js) lit only the ground
 * under them and the windows only their own panes, so a figure walking past a lit house was
 * as flat as one on a dark road; on the fire night the crowd took one even orange share of
 * the district's glow (crowd.js CROWD_GLOW) whichever way it faced.
 *
 * HOW, priced for a phone. No three.js light is added (a point light recompiles every
 * material and is paid by every fragment of the town, day and night). Instead every light
 * the scene draws at night is baked, on the CPU, into ONE small texture lying over the
 * ground: what light reaches each square metre or two of it, in colour, falling off with the
 * distance from the lamp, the lit house's walls or the burning building. The figures' own
 * shaders read it where each fragment stands (three reads of the one texture), and take
 * from it the light and, from how it grows across the map, the side it comes from: a face
 * or coat turned toward a lit window catches it, its other side less, and a hat brim or a
 * shoulder catches it from above. Added as light reflected by the figure's own colour.
 *
 *   map      MAP_PX[tier] texels square over SPAN_M metres round the eye (2 m a texel at
 *            full and balanced, 4 m at light), moved when the eye has gone RECENTRE_M from
 *            its middle. RGBA8, the light square-root encoded to ENCODE_MAX (1 MB at most,
 *            256 KB at light), no mipmaps.
 *   windows  every glazed house (buildings.js glazed()) whose windows the hour lights: the
 *            same draw the window shader makes (night-lights.js winHash), so the houses that
 *            light the street are the houses with lit windows. Its light stands at its walls
 *            and falls off from them (WINDOW).
 *   lamps    the scene's lanterns and fires (data/night_lights/<scene>.json) and its street
 *            lamps (street-furniture.js gas lamps), each a point (LAMP).
 *   fire     1871: every building alight or glowing (city-fire.js eachLight), its heat over
 *            its footprint on a coarser grid, spread by a near and a far blur (FIRE), so a
 *            burning block lights the faces in the street before it and the district glows
 *            on those a few blocks off. Baked again every FIRE_EVERY_S while the fire burns.
 *
 * By day (time-of-day.js grade: windowGlowFor 0) the strength uniform is 0 and the added
 * code is skipped by a uniform branch, so the frame is the one drawn before, to the bit; no
 * bake runs and the map is not touched. +0 draws. One texture a scene.
 *
 * Patched through the hook chain the figures already use (batch-material.js captureHooks /
 * registerPatch; the human-skin.js chain convention of naming the prior key): `lightMaterial`
 * for a whole material (near figures, vehicles), `figureLightShader` for a shader another
 * hook is writing (crowd.js's bodies and cards, horse-appearance.js's coats). Idempotent on
 * the shader (a second pass adds nothing), and marked in a WeakSet, never userData: clone()
 * copies userData but not the hook (horse-appearance.js), so a copied marker would lie.
 *
 * Every number here is ours (docs/LIBERTIES.md L-night-light-people-4030): how far a lit
 * window's light reaches into the street, a lamp's, a burning building's, and how strongly
 * each lights a figure. Bounded by the lamps' own pools (night-lights.js KINDS, 4 to 7 m) and
 * the window glow the scene already draws (data/night_lights intensity).
 */
import * as THREE from 'three';
import { captureHooks, registerPatch } from './batch-material.js';
import { onDaylight } from './time-of-day.js';
import { windowGlowFor, winHash, winWarmth } from './night-lights.js';
import { FIGURE_LIGHT, FIGURE_LIGHT_PATCH, ENCODE_MAX, figureLightShader } from './figure-light-shader.js';

export { FIGURE_LIGHT, FIGURE_LIGHT_PATCH, ENCODE_MAX, figureLightShader };

/** The map's side in texels, by scene detail. */
export const MAP_PX = Object.freeze({ full: 512, balanced: 512, light: 256 });
/** The map's side in metres, and how far the eye goes from its middle before it is moved. */
export const SPAN_M = 1024;
export const RECENTRE_M = 160;
/** A lit house: light at its walls (x the scene's window intensity and colour), the distance
 *  it halves at, and how far it reaches into the street (m). */
// Kevin, 2026-12-14 ("at night in 1904 people appear to glow"): at 1.4 a lit house made a white
// dress in its yard brighter than the house's own white front, and every figure down the street
// read as lit from inside. A window's light on a figure is now about what the lamp pools put on the
// ground (night-lights.js KINDS pool 0.14-0.2): a share of the pane's own glow, never more than it.
export const WINDOW = Object.freeze({ gain: 0.25, soft_m: 2.5, reach_m: 14 });
/** A lamp, lantern or street gas lamp: light at it, its half distance and reach (m). */
// The same reading for a lamp: a figure under it as bright as the pool it stands in (pool 0.16 on
// ground of about a third's albedo is ~0.5), not three times it (was 1.6).
export const LAMP = Object.freeze({ gain: 0.55, soft_m: 3.0, reach_m: 16 });
/** A burning building: light over it (x its heat; embers a share), its colour, the coarse
 *  grid's cell (texels a side), and the near and far spreads' box radii (m) and shares. */
export const FIRE = Object.freeze({ gain: 2.4, ember: 0.25, colour: Object.freeze([1.0, 0.45, 0.14]),
  cell: 4, spread_near_m: 10, spread_far_m: 44, near: 0.75, far: 0.9 });
/** How long the fire's map stands before it is baked again (s). */
export const FIRE_EVERY_S = 0.75;

// T-4444: lamps a scene module lays out itself (the 1933 fair's standards and globes,
// fair-lighting-1933.js), each { x, z, colour, s }: baked as the street lamps are. Empty in
// every other scene, so their maps and frames are the ones drawn before.
const EXTRA_LAMPS = new Set();
/** Add a list of lamps to every figure-light map; returns the function that takes it away. */
export function addFigureLamps(list) {
  const entry = Object.freeze([...(list ?? [])]);
  EXTRA_LAMPS.add(entry);
  return () => { EXTRA_LAMPS.delete(entry); };
}
// T-4444: and a soft light over a whole area, { x0, z0, x1, z1, edge, rgb } in world metres,
// ramping in over `edge` metres: the 1933 fair's general glow of lamps and lit walls.
const EXTRA_GLOW = new Set();
/** Add one area of even light; returns the function that takes it away. */
export function addFigureGlow(area) {
  const entry = Object.freeze({ ...area });
  EXTRA_GLOW.add(entry);
  return () => { EXTRA_GLOW.delete(entry); };
}
const extraCount = () => { let n = EXTRA_GLOW.size * 100000; for (const l of EXTRA_LAMPS) n += l.length; return n; };

/** Add an even area light into `acc`, ramping in over `edge` metres from its sides. */
export function splatArea(acc, W, H, x0, z0, t, { x0: a0, z0: b0, x1: a1, z1: b1, edge = 1, rgb }) {
  const i0 = Math.max(1, Math.floor((a0 - x0) / t)), i1 = Math.min(W - 2, Math.ceil((a1 - x0) / t));
  const j0 = Math.max(1, Math.floor((b0 - z0) / t)), j1 = Math.min(H - 2, Math.ceil((b1 - z0) / t));
  if (i0 > i1 || j0 > j1) return 0;
  const [r, g, b] = rgb, e = Math.max(edge, 1e-3);
  for (let j = j0; j <= j1; j++) {
    const pz = z0 + (j + 0.5) * t, v = Math.min(1, Math.max(0, Math.min(pz - b0, b1 - pz) / e));
    for (let i = i0; i <= i1; i++) {
      const px = x0 + (i + 0.5) * t, u = Math.min(1, Math.max(0, Math.min(px - a0, a1 - px) / e));
      const f = u * u * (3 - 2 * u) * v * v * (3 - 2 * v), k = (j * W + i) * 3;
      acc[k] += r * f; acc[k + 1] += g * f; acc[k + 2] += b * f;
    }
  }
  return 1;
}

const lit = new WeakSet();
const LIT_TYPES = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshToonMaterial']);

/**
 * Patch one material so it catches the night light: chained over whatever hook it has, its
 * program key naming the chain. Unlit, invisible and already-patched materials are left.
 */
export function lightMaterial(material) {
  if (!material || lit.has(material) || !LIT_TYPES.has(material.type) || material.visible === false) return material;
  lit.add(material);
  const batchHooks = captureHooks(material);
  const prior = material.onBeforeCompile;
  const hadKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const priorKey = hadKey ? String(material.customProgramCacheKey())
    : (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile ? prior.toString() : '');
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    figureLightShader(shader);
  };
  material.customProgramCacheKey = () => `${priorKey}|${FIGURE_LIGHT_PATCH}`;
  registerPatch(material, batchHooks, FIGURE_LIGHT_PATCH, { patch: FIGURE_LIGHT_PATCH, priorKey });
  material.needsUpdate = true;
  return material;
}

/** Every lit material under `root` (a figure, a team, a vehicle). Returns how many were new. */
export function lightFigure(root) {
  let n = 0;
  root?.traverse?.((o) => {
    if (!o.isMesh && !o.isSkinnedMesh) return;
    for (const m of [].concat(o.material ?? [])) if (m && !lit.has(m) && lightMaterial(m) && lit.has(m)) n++;
  });
  return n;
}
export const isLit = (material) => lit.has(material);

// ── the bake ─────────────────────────────────────────────────────────────────────────────────

/** How much of a light reaches `d` metres from it: halves by `soft`, gone at `reach`. */
export function falloff(d, soft, reach) {
  if (d >= reach) return 0;
  const a = d / soft, t = Math.max(0, (d - 0.6 * reach) / (0.4 * reach));
  return (1 / (1 + a * a)) * (1 - t * t * (3 - 2 * t));
}

/**
 * Add one light to `acc` (W x H x 3, texel (i, j) at world x0 + (i + .5) t, z0 + (j + .5) t):
 * a box of half sizes hx, hz about (cx, cz) turned to axes (ax, az) — its local x along
 * (ax, az) — lit at its walls by `rgb` and falling off outside them; a point when hx = hz = 0.
 * The outermost texels are never written, so the map reads 0 past its edge (clamped).
 */
export function splat(acc, W, H, x0, z0, t, { cx, cz, hx = 0, hz = 0, ax = 1, az = 0, rgb, soft, reach }) {
  const R = Math.hypot(hx, hz) + reach;
  const i0 = Math.max(1, Math.floor((cx - R - x0) / t)), i1 = Math.min(W - 2, Math.ceil((cx + R - x0) / t));
  const j0 = Math.max(1, Math.floor((cz - R - z0) / t)), j1 = Math.min(H - 2, Math.ceil((cz + R - z0) / t));
  if (i0 > i1 || j0 > j1) return 0;
  const [r, g, b] = rgb;
  let n = 0;
  for (let j = j0; j <= j1; j++) {
    const pz = z0 + (j + 0.5) * t - cz;
    for (let i = i0; i <= i1; i++) {
      const px = x0 + (i + 0.5) * t - cx;
      const u = Math.abs(px * ax + pz * az) - hx, v = Math.abs(-px * az + pz * ax) - hz;
      const d = Math.hypot(Math.max(u, 0), Math.max(v, 0));
      if (d >= reach) continue;
      const f = falloff(d, soft, reach), k = (j * W + i) * 3;
      acc[k] += r * f; acc[k + 1] += g * f; acc[k + 2] += b * f;
      n++;
    }
  }
  return n;
}

/** A box blur of radius r cells along rows then columns (one channel), in place, `passes` times. */
export function boxBlur(a, w, h, r, passes = 2) {
  if (r < 1) return a;
  const tmp = new Float32Array(Math.max(w, h));
  const run = (get, set, n) => {
    let s = 0;
    for (let k = -r; k <= r; k++) s += get(Math.min(n - 1, Math.max(0, k)));
    for (let k = 0; k < n; k++) {
      tmp[k] = s / (2 * r + 1);
      s += get(Math.min(n - 1, k + r + 1)) - get(Math.max(0, k - r));
    }
    for (let k = 0; k < n; k++) set(k, tmp[k]);
  };
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) run((x) => a[y * w + x], (x, v) => { a[y * w + x] = v; }, w);
    for (let x = 0; x < w; x++) run((y) => a[y * w + x], (y, v) => { a[y * w + x] = v; }, h);
  }
  return a;
}

/** sqrt-encode a linear light into a byte (ENCODE_MAX is 255). */
export const encode = (v) => (v <= 0 ? 0 : v >= ENCODE_MAX ? 255 : Math.round(255 * Math.sqrt(v / ENCODE_MAX)));
export const decode = (b) => (b / 255) ** 2 * ENCODE_MAX;

/** Where the map's corner stands for an eye at (x, z): its middle on a RECENTRE_M grid. */
export function mapCorner(x, z) {
  const snap = (v) => Math.round(v / RECENTRE_M) * RECENTRE_M - SPAN_M / 2;
  return [snap(x), snap(z)];
}

/**
 * The houses whose windows light the street, from a buildings layer's glazed() list and the
 * hour's share: { cx, cz, hx, hz, ax, az, warm } in world metres.
 */
export function litHouses(glazed, share, hidden = null) {
  const out = [];
  if (!(share > 0)) return out;
  for (const g of glazed ?? []) {
    if (hidden?.has?.(g.id)) continue;
    const e = g.matrix.elements, h = winHash(e[12], e[14]);
    if (!(h < share)) continue;
    const mx = (g.min.x + g.max.x) / 2, mz = (g.min.z + g.max.z) / 2;
    const ax = e[0], az = e[2], L = Math.hypot(ax, az) || 1;
    out.push({ cx: e[12] + e[0] * mx + e[8] * mz, cz: e[14] + e[2] * mx + e[10] * mz,
      hx: Math.max(0, (g.max.x - g.min.x) / 2), hz: Math.max(0, (g.max.z - g.min.z) / 2), ax: ax / L, az: az / L, warm: winWarmth(h) });
  }
  return out;
}

/**
 * The night light on the figures for one scene.
 * @param {object} o
 * @param {() => object|null} o.buildings  the buildings layer (glazed(), datedHidden)
 * @param {() => object|null} o.nightLights the night-lights layer (windowTable, lights)
 * @param {() => object|null} [o.streetLamps] the street furniture (lamps)
 * @param {string} [o.tier]
 */
export function createFigureLight({ buildings = () => null, nightLights = () => null, streetLamps = () => null, tier = 'full' } = {}) {
  let px = 0, texel = 0, base = null, fire = null, coarse = null, bytes = null, texture = null;
  let corner = null, baseKey = '', fireAge = Infinity, k = 0, minute = null, engine = null, enabled = true;
  const stats = { bakes: 0, fireBakes: 0, bakeMs: 0, fireMs: 0, houses: 0, lamps: 0, fires: 0, bytes: 0, k: 0 };

  function size(t) {
    px = MAP_PX[t] ?? MAP_PX.full;
    texel = SPAN_M / px;
    texture?.dispose();
    base = new Float32Array(px * px * 3);
    fire = null; coarse = null;
    bytes = new Uint8Array(px * px * 4);
    texture = new THREE.DataTexture(bytes, px, px, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.name = 'figure-light';
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    stats.bytes = bytes.byteLength;
    FIGURE_LIGHT.uFigTexel.value.splice(0, 4, 1 / px, 1 / px, texel, 0);
    baseKey = ''; corner = null; fireAge = Infinity;
  }
  size(tier);

  function bakeBase(street) {
    const t0 = performance.now();
    base.fill(0);
    const [x0, z0] = corner;
    const nl = nightLights(), table = nl?.windowTable ?? null, b = buildings();
    let houses = 0, lamps = 0;
    if (table && b?.glazed) {
      const share = nl.state?.share ?? 0;
      const c = table.colour_linear ?? [1, 0.55, 0.22], g = WINDOW.gain * (Number(table.intensity) || 1);
      const hidden = new Set(b.datedHidden ?? []);
      for (const h of litHouses(b.glazed(), share, hidden)) {
        const w = g * h.warm;
        houses += splat(base, px, px, x0, z0, texel, { ...h, rgb: [c[0] * w, c[1] * w, c[2] * w], soft: WINDOW.soft_m, reach: WINDOW.reach_m }) > 0 ? 1 : 0;
      }
    }
    const points = [];
    for (const L of nl?.lights ?? []) if (L.poolM > 0 && L.colour) points.push({ x: L.e, z: -L.n, c: L.colour, s: L.poolM / 4.5 });
    // T-4929: 1871's lamp sites and halos share their order. The fire drops an
    // extinguished halo underground, the same signal gaslight-1871.js reads.
    const sites = street?.lamps ?? [], halos = street?.gasSource?.positions;
    for (let i = 0; i < sites.length; i++) {
      if (halos && halos[3 * i + 1] < -1000) continue;
      const L = sites[i];
      points.push({ x: L.x, z: L.z, c: L.colour, s: 1 });
    }
    for (const list of EXTRA_LAMPS) for (const L of list) points.push({ x: L.x, z: L.z, c: L.colour, s: L.s ?? 1 });
    for (const area of EXTRA_GLOW) lamps += splatArea(base, px, px, x0, z0, texel, area);
    for (const p of points) {
      const g = LAMP.gain * p.s;
      lamps += splat(base, px, px, x0, z0, texel, { cx: p.x, cz: p.z, rgb: [p.c[0] * g, p.c[1] * g, p.c[2] * g],
        soft: LAMP.soft_m * p.s, reach: LAMP.reach_m * p.s }) > 0 ? 1 : 0;
    }
    stats.houses = houses; stats.lamps = lamps; stats.bakes++;
    stats.bakeMs = +(performance.now() - t0).toFixed(2);
  }

  /** The fire's light on the coarse grid: heat over each footprint, spread near and far. */
  function bakeFire() {
    const t0 = performance.now();
    const c = FIRE.cell, w = Math.ceil(px / c), cellM = texel * c;
    if (!coarse || coarse.near.length !== w * w) coarse = { w, near: new Float32Array(w * w), far: new Float32Array(w * w) };
    const { near, far } = coarse;
    near.fill(0);
    const [x0, z0] = corner;
    let fires = 0;
    engine?.eachLight?.((x, z, half, heat, embers) => {
      const p = FIRE.gain * (heat + FIRE.ember * embers);
      if (!(p > 0)) return;
      // Its heat over the cells its footprint covers (a building smaller than a cell, a share of one).
      const r = Math.max(half, 0.5), a0 = Math.floor((x - r - x0) / cellM), a1 = Math.floor((x + r - x0) / cellM);
      const b0 = Math.floor((z - r - z0) / cellM), b1 = Math.floor((z + r - z0) / cellM);
      if (a1 < 0 || b1 < 0 || a0 >= w || b0 >= w) return;
      const cover = Math.min(1, (4 * r * r) / ((a1 - a0 + 1) * (b1 - b0 + 1) * cellM * cellM));
      for (let bj = Math.max(0, b0); bj <= Math.min(w - 1, b1); bj++) for (let ai = Math.max(0, a0); ai <= Math.min(w - 1, a1); ai++) near[bj * w + ai] += p * cover;
      fires++;
    });
    far.set(near);
    boxBlur(near, w, w, Math.max(1, Math.round(FIRE.spread_near_m / cellM)), 2);
    boxBlur(far, w, w, Math.max(1, Math.round(FIRE.spread_far_m / cellM)), 2);
    for (let i = 0; i < near.length; i++) near[i] = FIRE.near * near[i] + FIRE.far * far[i];
    fire = fires > 0 ? coarse : null;
    stats.fires = fires; stats.fireBakes++;
    stats.fireMs = +(performance.now() - t0).toFixed(2);
  }

  /** Base and fire together into the texture's bytes. */
  function compose() {
    const [fr, fg, fb] = FIRE.colour;
    const f = fire?.near, w = fire?.w ?? 0, c = FIRE.cell;
    for (let j = 0, k3 = 0, k4 = 0; j < px; j++) {
      // The fire's grid read bilinearly at this texel's centre (cell centres at (a + .5) c texels).
      const fj = (j + 0.5) / c - 0.5, bj = Math.max(0, Math.min(w - 2, Math.floor(fj))), tj = Math.max(0, Math.min(1, fj - bj));
      for (let i = 0; i < px; i++, k3 += 3, k4 += 4) {
        let r = base[k3], g = base[k3 + 1], b = base[k3 + 2];
        if (f && i > 0 && j > 0 && i < px - 1 && j < px - 1) {
          const fi = (i + 0.5) / c - 0.5, ai = Math.max(0, Math.min(w - 2, Math.floor(fi))), ti = Math.max(0, Math.min(1, fi - ai));
          const o = bj * w + ai;
          const v = (f[o] * (1 - ti) + f[o + 1] * ti) * (1 - tj) + (f[o + w] * (1 - ti) + f[o + w + 1] * ti) * tj;
          if (v > 0) { r += fr * v; g += fg * v; b += fb * v; }
        }
        bytes[k4] = encode(r); bytes[k4 + 1] = encode(g); bytes[k4 + 2] = encode(b); bytes[k4 + 3] = 255;
      }
    }
    texture.needsUpdate = true;
  }

  const unhook = onDaylight(({ grade }) => { k = windowGlowFor(grade); });

  const api = {
    texture: () => texture,
    get stats() { return { ...stats, px, texel, k, corner: corner ? [...corner] : null, minute }; },
    /** The fire engine (city-fire.js), or null. */
    setFire(e) { if (e !== engine) { engine = e ?? null; fireAge = Infinity; } },
    setDetail(t) { if ((MAP_PX[t] ?? MAP_PX.full) !== px) size(t); },
    /** The light the map holds at world (x, z), linear [r, g, b], and its slope toward the light
     *  (dx, dz per metre); null off the map or before a bake. For a reading (QA), not the frame. */
    lightAt(x, z) {
      if (!corner || !bytes) return null;
      const i = Math.floor((x - corner[0]) / texel), j = Math.floor((z - corner[1]) / texel);
      if (i < 1 || j < 1 || i >= px - 1 || j >= px - 1) return null;
      const L = (a, b) => { const o = (b * px + a) * 4; return 0.2126 * decode(bytes[o]) + 0.7152 * decode(bytes[o + 1]) + 0.0722 * decode(bytes[o + 2]); };
      const o = (j * px + i) * 4;
      return { rgb: [decode(bytes[o]), decode(bytes[o + 1]), decode(bytes[o + 2])],
        slope: [(L(i + 1, j) - L(i - 1, j)) / (2 * texel), (L(i, j + 1) - L(i, j - 1)) / (2 * texel)] };
    },
    /** Off: the strength held at 0 and nothing baked, as by day (a reading's A/B; tools/qa_figure_light_t4030.mjs). */
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; FIGURE_LIGHT.uFigK.value = enabled && corner && k > 0 ? k : 0; },
    /** Bake again on the next frame (the buildings or the lamps changed). */
    invalidate() { baseKey = ''; },
    update(dt, camera) {
      stats.k = k;
      if (!(k > 0) || !enabled) { FIGURE_LIGHT.uFigK.value = 0; return; }
      const eye = camera?.position;
      if (!eye) return;
      let moved = false;
      if (!corner || Math.abs(eye.x - (corner[0] + SPAN_M / 2)) > RECENTRE_M || Math.abs(eye.z - (corner[1] + SPAN_M / 2)) > RECENTRE_M) {
        corner = mapCorner(eye.x, eye.z); moved = true;
        FIGURE_LIGHT.uFigBox.value.splice(0, 4, corner[0], corner[1], 1 / SPAN_M, 1 / SPAN_M);
      }
      const nl = nightLights(), b = buildings(), street = streetLamps();
      const key = `${corner}|${nl?.state?.share ?? 0}|${b?.datedHidden?.length ?? 0}|${street?.lamps?.length ?? 0}|${street?.gasSource?.revision ?? 0}|${nl?.lights?.length ?? 0}|${extraCount()}`;
      let dirty = false;
      if (key !== baseKey) { baseKey = key; bakeBase(street); dirty = true; }
      const burning = engine && engine.minute !== null && engine.minute !== undefined;
      minute = burning ? engine.minute : null;
      fireAge += dt;
      if (burning && (moved || fireAge >= FIRE_EVERY_S)) { fireAge = 0; bakeFire(); dirty = true; }
      else if (!burning && fire) { fire = null; dirty = true; }
      if (dirty) compose();
      FIGURE_LIGHT.uFigMap.value = texture;
      FIGURE_LIGHT.uFigK.value = k;
    },
    dispose() {
      unhook();
      FIGURE_LIGHT.uFigK.value = 0;
      FIGURE_LIGHT.uFigMap.value = null;
      texture?.dispose();
    },
  };
  return api;
}
