// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * swing-bridges-1871.js — the 1871 city's swing bridges open for the vessel the visitor steers.
 *
 * Kevin, 2026-12-04: "make sure we can pilot and drive boats in 1871". The river was crossed every
 * block or two by a centre-pivot swing bridge, and every vessel in the river passed them open: the
 * Board of Public Works' 1871 report (p. 48) calls them "all truss bridges, revolving upon a centre
 * pier, and giving a passage-way for vessels upon either side, when open". So when the visitor's
 * vessel comes up to one, its tender swings the span a quarter turn onto its protection pier, she
 * passes on either side of it, and it swings back once she is clear.
 *
 * THE DRAWN BRIDGE STAYS AS IT IS. The 22 bridges are merged into the context city's few
 * infrastructure draws (city_1871_emit.py draw_bridge), deck end to end in one strip, so the span
 * cannot be lifted out of them. Instead, while a bridge swings, the infrastructure materials leave
 * out (discard) what lies in its swing span's box above the rest piers, and a span built here from
 * the same numbers (deck, stringers, floor beams, railings, trusses, lamps: bridge_dress's forms,
 * simplified) is drawn in its place, turned about the pivot. Two bridges at most at once (the one
 * ahead and the one closing astern); otherwise nothing is drawn and the discard test is one uniform
 * compare. Built when first swung, one draw, weathered like the city's structures.
 *
 * Reconstructed play: how long a swing takes and when the tender starts it are ours
 * (L-fleet-helm-1871-3553).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weather } from './weathering.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Seconds for the quarter turn (the real ones took a minute or two; the visitor's tender is quick). */
export const SWING_S = 16;
/** A bridge is asked to open when the vessel is this near it (m) and coming on; it closes once she is this far off. */
const ASK_M = 110, CLEAR_M = 95;
const MAX_SWINGING = 2;
/** The city's merged meshes that run across a span: cut where a span is turned. */
const BRIDGE_LAYERS = new Set(['bridges', 'bridge_trusses', 'bridge_rails', 'bridge_lamps']);
/** How far under the deck the cut reaches (m). The emitter hangs the deck's edge stringers 0.6 m
 * deep (a 0.3 m beam at deck - 0.3) and its floor beams 0.51 m; a shallower cut left their bottom
 * edges across the open river as a thin grey line (Kevin, 2026-12-04). The pivot pier's top is
 * at deck - 0.75 and stays. */
const CUT_DEPTH_M = 0.64;

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const C = {
  plank: [0.44, 0.38, 0.3].map(lin), timber: [0.34, 0.27, 0.2].map(lin), iron: [0.15, 0.17, 0.16].map(lin),
};

/** The bridges, as numbers: pivot, axis, span, width, deck height, its fixed approaches' ends. */
export function swingBridgeRows(doc) {
  const decks = new Map((doc?.walk_decks ?? []).filter((d) => d.kind === 'bridge').map((d) => [d.id, d]));
  const deckY = +(doc?.surface_heights_m?.bridge ?? 3.27);
  const rows = [];
  for (const b of doc?.bridges ?? []) {
    const d = decks.get(b.id);
    if (!d || !Array.isArray(d.axis_endpoints) || !Array.isArray(b.center)) continue;
    const [A, B] = d.axis_endpoints;
    const de = B[0] - A[0], dn = B[1] - A[1], L = Math.hypot(de, dn);
    if (!(L > 10)) continue;
    const ue = de / L, un = dn / L;
    const tp = (b.center[0] - A[0]) * ue + (b.center[1] - A[1]) * un;
    const span = Math.min(+b.swing_span_m || 55, 2 * Math.min(tp, L - tp) - 4);
    if (!(span > 8)) continue;
    rows.push({
      id: b.id, name: b.name, c: [b.center[0], b.center[1]], ue, un, A, B, L, tp, span,
      W: +b.width_m || 16, road: +b.roadway_m || 12, y: deckY, iron: /all-iron|iron lattice/i.test(b.form ?? ''),
      pts: d.pts, angle: 0, target: 0, mesh: null,
    });
  }
  return rows;
}

const rect = (ce, cn, ae, an, half, wide) => {
  const pe = -an, pn = ae;
  return [[ce - ae * half - pe * wide, cn - an * half - pn * wide], [ce + ae * half - pe * wide, cn + an * half - pn * wide],
    [ce + ae * half + pe * wide, cn + an * half + pn * wide], [ce - ae * half + pe * wide, cn - an * half + pn * wide]];
};

/** What stops a vessel at bridge `r` as it stands: its whole deck shut, the swing's circle while it turns, its approaches and protection pier open. */
export function bridgeObstacles(r) {
  const out = [];
  const half = r.span / 2;
  if (r.angle <= 0.001 && r.target === 0) {
    out.push({ id: r.id, kind: 'swing_bridge', pts: r.pts });
    return out;
  }
  // The fixed approaches either side of the swing span.
  const a0 = r.tp - half, a1 = r.L - (r.tp + half);
  if (a0 > 0.5) out.push({ id: `${r.id}:a`, kind: 'bridge', pts: rect(r.A[0] + r.ue * a0 / 2, r.A[1] + r.un * a0 / 2, r.ue, r.un, a0 / 2, r.W / 2) });
  if (a1 > 0.5) out.push({ id: `${r.id}:b`, kind: 'bridge', pts: rect(r.B[0] - r.ue * a1 / 2, r.B[1] - r.un * a1 / 2, r.ue, r.un, a1 / 2, r.W / 2) });
  if (r.angle >= 89.9) {
    // Open: the span lies along the river on its protection pier.
    out.push({ id: `${r.id}:pier`, kind: 'pier', pts: rect(r.c[0], r.c[1], -r.un, r.ue, half + 0.5, Math.max(6, r.W * 0.42, r.W / 2) + 0.5) });
  } else {
    // Swinging: nothing may be inside the circle it sweeps.
    const pts = [];
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; pts.push([r.c[0] + Math.cos(a) * (half + 1), r.c[1] + Math.sin(a) * (half + 1)]); }
    out.push({ id: `${r.id}:swing`, kind: 'swing_bridge_moving', pts });
  }
  return out;
}

/* ------------------------------------------------------------------ the span */

function beam(parts, a, b, t, color, h = t) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (!(len > 1e-4)) return;
  const g = new THREE.BoxGeometry(len, h, t);
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
  g.applyQuaternion(q);
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  parts.push(painted(g, color));
}
function box(parts, c, s, color) {
  const g = new THREE.BoxGeometry(s[0], s[1], s[2]);
  g.translate(c[0], c[1], c[2]);
  parts.push(painted(g, color));
}
function painted(g, color) {
  const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(color, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g.index ? g.toNonIndexed() : g;
}

/**
 * The swing span in its own frame: x along the deck from the pivot, z across, y up from the water
 * (three's axes, so the group turns about y at the pivot). Mirrors bridge_dress's forms.
 */
export function buildSpanGeometry(r) {
  const parts = [];
  const half = r.span / 2 - 0.1, W = r.W, Y = r.y, road = r.road;
  const P = (t, off, y) => [t, y, off];
  // The deck and its edge stringers, the floor beams under it.
  box(parts, [0, Y - 0.06, 0], [2 * half, 0.12, W], C.plank);
  for (const s of [-1, 1]) beam(parts, P(-half, s * (W / 2 - 0.15), Y - 0.3), P(half, s * (W / 2 - 0.15), Y - 0.3), 0.3, C.timber);
  const panels = Math.max(6, 2 * Math.round(r.span / 9));
  for (let k = 0; k <= panels; k++) { const t = -half + (2 * half * k) / panels; beam(parts, P(t, -W / 2, Y - 0.35), P(t, W / 2, Y - 0.35), 0.16, C.timber); }
  // The footway railings, a post every 2.2 m.
  for (const s of [-1, 1]) {
    const off = s * (W / 2 - 0.1);
    beam(parts, P(-half, off, Y + 1.1), P(half, off, Y + 1.1), 0.07, C.timber);
    beam(parts, P(-half, off, Y + 0.58), P(half, off, Y + 0.58), 0.045, C.timber);
    const posts = Math.max(2, Math.round((2 * half) / 2.2));
    for (let k = 0; k <= posts; k++) { const t = -half + (2 * half * k) / posts; beam(parts, P(t, off, Y), P(t, off, Y + 1.18), 0.07, C.timber); }
  }
  // The trusses: an iron lattice girder, or two timber bowstrings deepest over the pivot.
  if (r.iron) {
    const depth = 2.7, n = Math.max(8, 2 * Math.round(r.span / 3.2));
    for (const s of [-1, 1]) {
      const off = s * road / 2, a0 = -half + 2.2, a1 = half - 2.2;
      beam(parts, P(-half, off, Y + 0.2), P(half, off, Y + 0.2), 0.12, C.iron);
      beam(parts, P(a0, off, Y + depth), P(a1, off, Y + depth), 0.13, C.iron);
      beam(parts, P(-half, off, Y + 0.2), P(a0, off, Y + depth), 0.13, C.iron);
      beam(parts, P(half, off, Y + 0.2), P(a1, off, Y + depth), 0.13, C.iron);
      for (let k = 0; k < n; k++) {
        const t0 = a0 + ((a1 - a0) * k) / n, t1 = a0 + ((a1 - a0) * (k + 1)) / n;
        beam(parts, P(t0, off, Y + 0.2), P(t1, off, Y + depth), 0.035, C.iron);
        beam(parts, P(t1, off, Y + 0.2), P(t0, off, Y + depth), 0.035, C.iron);
      }
    }
  } else {
    const rise = Math.min(7.6, Math.max(5, r.span * 0.125)), foot = 1.25, n = Math.max(12, 2 * Math.round(r.span / 4.6));
    const arch = (t) => Y + foot + (rise - foot) * Math.max(0, 1 - (t / half) ** 2);
    for (const s of [-1, 1]) {
      const off = s * road / 2;
      beam(parts, P(-half, off, Y + 0.2), P(half, off, Y + 0.2), 0.2, C.timber);
      for (let k = 0; k <= n; k++) {
        const t = -half + (2 * half * k) / n;
        if (k < n) {
          const t1 = -half + (2 * half * (k + 1)) / n;
          beam(parts, P(t, off, arch(t)), P(t1, off, arch(t1)), 0.2, C.timber);
          beam(parts, P(t, off, Y + 0.3), P(t1, off, arch(t1) - 0.15), 0.07, C.timber);
          beam(parts, P(t1, off, Y + 0.3), P(t, off, arch(t) - 0.15), 0.07, C.timber);
        }
        beam(parts, P(t, off, Y + 0.2), P(t, off, arch(t)), k === 0 || k === n ? 0.12 : 0.05, k === 0 || k === n ? C.timber : C.iron);
      }
    }
    beam(parts, P(0, -road / 2, Y + rise - 0.15), P(0, road / 2, Y + rise - 0.15), 0.1, C.timber);
  }
  // The gas lamps at the span's ends.
  for (const t of [-half + 0.6, half - 0.6]) for (const s of [-1, 1]) {
    const off = s * (W / 2 - 0.35);
    beam(parts, P(t, off, Y), P(t, off, Y + 3.1), 0.05, C.iron);
    box(parts, [t, Y + 3.38, off], [0.3, 0.5, 0.3], C.iron);
  }
  for (const g of parts) { g.deleteAttribute('uv'); }
  const geometry = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  geometry.computeBoundingSphere();
  return geometry;
}

/* ------------------------------------------------------------------ the cut in the drawn bridges */

const CUT_VERT_DECL = 'varying vec3 vSwP;\n';
const CUT_VERT = '\n  vSwP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n';
const CUT_FRAG_DECL = `
uniform vec4 uSwA[${MAX_SWINGING}];
uniform vec4 uSwB[${MAX_SWINGING}];
varying vec3 vSwP;
`;
// A: (centre x, centre z, axis x, axis z) in three's world; B: (half along, half across, lowest y, on).
const CUT_FRAG = `
  for (int i = 0; i < ${MAX_SWINGING}; i++) {
    if (uSwB[i].w > 0.5) {
      vec2 d = vSwP.xz - uSwA[i].xy;
      float along = dot(d, uSwA[i].zw), across = dot(d, vec2(-uSwA[i].w, uSwA[i].z));
      if (abs(along) < uSwB[i].x && abs(across) < uSwB[i].y && vSwP.y > uSwB[i].z) discard;
    }
  }
`;

function patchCut(material, uniforms) {
  if (!material || material.userData.swingCut) return;
  material.userData.swingCut = true;
  const prior = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey;
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    if (!shader.vertexShader.includes('#include <project_vertex>') || !shader.fragmentShader.includes('void main() {')) return;
    shader.uniforms.uSwA = uniforms.uSwA;
    shader.uniforms.uSwB = uniforms.uSwB;
    shader.vertexShader = CUT_VERT_DECL + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${CUT_VERT}`);
    shader.fragmentShader = CUT_FRAG_DECL + shader.fragmentShader.replace('void main() {', `void main() {${CUT_FRAG}`);
  };
  material.customProgramCacheKey = function customProgramCacheKey() {
    return `${priorKey ? priorKey.call(this) : ''}|swing-cut-v1`;
  };
  material.needsUpdate = true;
}

/**
 * @param {object} o  city () => the 1871 context city (doc, group) · confidence · problems
 * @returns {{ rows, group, ask(craft, speed), update(dt), obstaclesNear(e, n, r), dispose() }}
 */
export function createSwingBridges({ city = () => null, confidence = null, problems = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'swing-bridges-1871';
  const uniforms = {
    uSwA: { value: Array.from({ length: MAX_SWINGING }, () => new THREE.Vector4()) },
    uSwB: { value: Array.from({ length: MAX_SWINGING }, () => new THREE.Vector4()) },
  };
  let rows = null, patchedFor = null, material = null;
  const census = { bridges: 0, swinging: 0, opened: 0 };

  function ensure() {
    const c = city();
    if (!c?.doc) return rows ?? [];
    if (!rows) { rows = swingBridgeRows(c.doc); census.bridges = rows.length; }
    if (patchedFor !== c.group && c.group) {
      patchedFor = c.group;
      c.group.traverse((o) => {
        if (!o.isMesh) return;
        const layers = o.userData?.layers ?? [];
        if (!layers.some((l) => BRIDGE_LAYERS.has(l))) return;
        patchCut(o.material, uniforms);
        if (o.customDepthMaterial) patchCut(o.customDepthMaterial, uniforms);
      });
    }
    return rows;
  }

  function spanMesh(r) {
    if (r.mesh) return r.mesh;
    try {
      if (!material) {
        material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
        material.name = 'swing-span-1871';
        weather(material, 'structure');
        confidence?.patch?.(material);
      }
      const mesh = new THREE.Mesh(buildSpanGeometry(r), material);
      mesh.name = `swing-span:${r.id}`;
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.position.set(r.c[0], 0, -r.c[1]);
      mesh.visible = false;
      group.add(mesh);
      r.mesh = mesh;
    } catch (err) { problems.push(`swing bridges: ${r.id} span refused — ${err.message}`); r.mesh = null; }
    return r.mesh;
  }

  const out = {
    group, census, uniforms,
    get rows() { return ensure(); },
    /**
     * The vessel the visitor steers asks the bridges ahead of her to open: any within ASK_M whose deck
     * her course (or her own hull) meets, or whose pivot she is closing on. Those she is clear of close.
     */
    ask(craft) {
      const list = ensure();
      if (!craft?.pose) { for (const r of list) r.target = 0; return; }
      const p = craft.pose, b = p.bearing * DEG, fe = Math.sin(b), fn = Math.cos(b);
      for (const r of list) {
        const de = r.c[0] - p.e, dn = r.c[1] - p.n, d = Math.hypot(de, dn);
        const ahead = de * fe + dn * fn;
        const across = Math.abs(-de * fn + dn * fe);
        const want = d < ASK_M + craft.length / 2 && ahead > -craft.length / 2 - r.W / 2 && across < r.span / 2 + 30;
        if (want) { if (r.target === 0) census.opened++; r.target = 90; }
        else if (d > CLEAR_M + craft.length / 2) r.target = 0;
      }
    },
    update(dt) {
      const list = ensure();
      let k = 0;
      for (const r of list) {
        if (r.angle !== r.target) {
          // Never back across a hull: a span closing waits while anything stands in its sweep (the caller's check).
          const step = (90 / SWING_S) * clamp(dt, 0, 0.25);
          r.angle = r.target > r.angle ? Math.min(r.target, r.angle + step) : Math.max(r.target, r.angle - step);
        }
        const on = r.angle > 0.001;
        const m = on ? spanMesh(r) : r.mesh;
        if (m) {
          m.visible = on;
          // The deck's axis in three's world is (ue, -un); turn it about y by the swing.
          m.rotation.y = Math.atan2(r.un, r.ue) + r.angle * DEG;
        }
        if (on && k < MAX_SWINGING) {
          uniforms.uSwA.value[k].set(r.c[0], -r.c[1], r.ue, -r.un);
          uniforms.uSwB.value[k].set(r.span / 2 - 0.1, r.W / 2 + 0.6, r.y - CUT_DEPTH_M, 1);
          k++;
        } else if (!on && m && r.target === 0) {
          // Shut again: give the drawn bridge back and let the span go.
          group.remove(m); m.geometry.dispose(); r.mesh = null;
        }
      }
      for (let i = k; i < MAX_SWINGING; i++) uniforms.uSwB.value[i].w = 0;
      census.swinging = k;
    },
    /** Every obstacle the bridges make within `reach` of (e, n). */
    obstaclesNear(e, n, reach = 250) {
      const list = ensure(), outList = [];
      for (const r of list) if (Math.hypot(r.c[0] - e, r.c[1] - n) < reach + r.L / 2) outList.push(...bridgeObstacles(r));
      return outList;
    },
    /** Whether a span is turning or open (a closing span keeps its sweep clear of hulls). */
    swinging(id) { const r = (rows ?? []).find((x) => x.id === id); return !!r && r.angle > 0; },
    dispose() {
      for (const r of rows ?? []) if (r.mesh) { r.mesh.geometry.dispose(); r.mesh = null; }
      material?.dispose();
      for (const v of uniforms.uSwB.value) v.w = 0;
      group.clear();
    },
  };
  return out;
}
