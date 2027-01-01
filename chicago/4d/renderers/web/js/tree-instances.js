import { patchBark } from './bark-detail.js';
/**
 * tree-instances.js — a wood of grown trees, each species built ONCE and stood
 * wherever the planters put it (T-2743).
 *
 * WHY. Until this, every stem in the 1835 and 1812 timber was its own geometry,
 * merged into 120 m chunks: about 92 KB of CPU copy and as much again on the GPU
 * per tree, which is why the wood was drawn at 40 % of its recorded density on
 * full detail and 19 % on light. A grown tree (`tree-model.js`) is a few thousand
 * triangles near and a hundred far, and the same few variants of a species stand
 * for hundreds of stems, so a stem costs one instance — a matrix — and the wood
 * can be drawn at the density its records state.
 *
 * WHAT. Per species archetype (a zone record's species, form and colours) a few
 * VARIANTS, each grown once and meshed at three levels (`near`, `mid`, `far`).
 * Every stem is one instance in two `BatchedMesh` pairs (wood and leaves):
 *
 *   the SHADE set   stems within SHADOW_M of the eye, near or mid, casting shadow;
 *   the FAR set     stems beyond it, mid or far, casting none.
 *
 * With `cull` (the timber, T-2808) the far set also holds a `distant` level past
 * DISTANT_M, and a stem too small to see is hidden (CULL_PER_M).
 * Each stem sits in both and is visible in one, the parkway elms' arrangement
 * (street-trees.js, T-2493). The level and the set are re-chosen when the eye has
 * moved STEP_M, never per frame. Every instance is culled by three per stem in
 * the view and the sun.
 *
 * T-2948 — A LEVEL CHANGE DISSOLVES, IT DOES NOT SNAP. With `fadeS` (the parkway
 * elms', street-trees.js) a stem changing level or set is drawn at both for that
 * many seconds, the old one dithered out as the new one is dithered in on the
 * same screen pattern (`patchFade`), so a crown's leaves thicken and its shadow
 * comes and goes over a few frames instead of in one. Each set holds a second,
 * GHOST instance per stem for the level going out. A stem stays at its finer
 * level HYSTERESIS_M past a ring's edge, so a visitor standing on the edge does
 * not set it flickering, and a jump (a teleport, a Jump in time) settles at once.
 * With `castFar` the far set casts too, with its coarse crowns, out to the sun's
 * own box: the owner saw the street's shade end 32 m ahead and pop in as he walked.
 *
 * WITH `cards` (street-trees.js) the far set is not a mesh at all: past the shade ring a stem is a
 * soft picture of its own `mid` mesh (tree-cards.js), so nothing changes shape as the eye comes up
 * to it; the same dissolve brings the mesh in over its picture. No `far` or `distant` is grown.
 *
 * Positions, species, heights and the density are the planters' (`trees.js`),
 * unchanged; this file decides only how a stem is drawn.
 */

import * as THREE from 'three';
import { patchLeafLight } from './leaf-light.js';
import { plantGround } from './plant-ground.js';
import { crownYaw, orientCrowns } from './crown-exposure.js';
import { patchBlade, patchLeafSoft } from './leaf-soft.js';
import { buildTreeTemplate, archFor, mulberry32 } from './tree-model.js';
import { loadCompressed, countSheet } from './ktx2.js';
import { instanceDraws, patchInstancedDraws, extraSlots } from './batch-instance.js';
import { releaseAfterUpload } from './upload-release.js';
import { datedTreeCrown } from './tree-phenology.js';
import { cardShape, createCardSet, createTreeCards, setCardEye } from './tree-cards.js';

/** Level distances by Scene detail, metres from the eye. A near tree is a few
 *  thousand triangles, so the near ring is kept to the trees a visitor walks
 *  among; past `mid` a tree is its far masses. */
const LEVELS = {
  full: { near: 42, mid: 170 },
  balanced: { near: 32, mid: 140 },
  light: { near: 22, mid: 110 },
};
/** Only the stems this close cast shadows. The sun's box reaches 240 m
 *  (world.js), and a far tree's shadow is a few pixels of dapple. */
const SHADOW_M = { full: 150, balanced: 120, light: 80 };
const STEP_M = 4;
// Full resolves individual sprays within a short walk. Keep the original near
// mesh beyond this ring, so a dense wood does not pay for fine twigs at 42 m.
const CLOSE_M = 14;
/** T-2948: how far past a ring's edge a stem keeps its finer level and set, and
 *  how far the eye must move between two updates for it to be a jump (no fade). */
const HYSTERESIS_M = 3;
const JUMP_M = 40;
// Let a stride or a change of direction pass before treating it as a stop.
const REST_S = 0.12;
/**
 * T-2808 — SMALL STEMS ARE NOT DRAWN WHERE THEY ARE A FEW PIXELS. With `cull`
 * (the timber's own; the 1904 street elms do not ask), a stem is hidden past
 * this many metres per metre of its height: at 175 a stem stands about four
 * pixels tall on a 800-px-high view (a 60-degree field) when it goes. That
 * is a woods-edge shrub at 300-450 m and a young tree at a kilometre; a grown
 * tree goes only in the haze. Coarser tiers let go sooner.
 */
const CULL_PER_M = { full: 175, balanced: 150, light: 120 };
/**
 * T-2808 — THE DISTANT LEVEL. Past this many metres (with `cull`, the timber's
 * own) a tree is drawn as its trunk and a crown of half the far level's masses:
 * a 20 m tree at 600 m stands about 25 px tall, and the far level's limbs and
 * second cards are below what those pixels resolve. Measured at the west
 * prairie stand, which looks across a kilometre of wood, it is most of the trees
 * any stand draws.
 */
const DISTANT_M = { full: 620, balanced: 520, light: 400 };
/** Variants per archetype, by how many stems it carries: a minority species
 *  repeated twice reads as one tree twice; a cottonwood stand of four hundred
 *  needs more faces than that. */
const variantsFor = (n) => (n >= 150 ? 3 : n >= 25 ? 2 : 1);
/** The phone's tier grows fewer, and draws no `near` level at all: its nearest
 *  trees are the `mid` mesh, which is what a 390-px screen resolves at a walk. */
const variantsForLight = (n) => (n >= 150 ? 2 : 1);

/** The forms drawn as grown trees. A thicket and a dooryard shrub are many
 *  small stems, not a tree, and stay on trees.js's own path, as does a stem
 *  carrying a July head (that file draws the head). */
export const isGrownForm = (spec) => spec.form !== 'thicket' && spec.form !== 'shrub' && !spec.head;

/** The name of the group a wood's batches stand in (`TreeInstances.build`), so a
 *  caller can find them by it: the 1835 timber's is `grownGroupName('timber')`,
 *  which main.js hands the Confidence view to ghost as a dither (T-2863). */
export const grownGroupName = (name) => `${name}s-grown`;

function archetypeKey(spec) {
  // A habit named outright (`spec.arch`, T-3017) is its own archetype; so is a plant grown to its
  // own measured crown (`spec.own`, T-1881: a standard's ball head, which a shared variant
  // stretched to another width would draw as an egg).
  return [spec.speciesId ?? spec.common, spec.form, spec.common, spec.dark, spec.light, spec.bark,
    spec.conf ?? 0.5].join('|') + (spec.arch ? `|${spec.arch}` : '') + (spec.own ? `|own ${spec.own}` : '');
}

/**
 * Collects stems, then builds the batches. `add` is called by the planters in
 * place of trees.js `addTree` for every tree-form stem.
 */
/**
 * T-4165 (A4): every forest built and not yet disposed, so a flight can see the crowns
 * (flight-clearance.js): jaunt flights cleared roofs and passed through trees. A pool slot
 * (a far canopy tree not yet placed) is not a crown anywhere and is left out.
 */
const LIVE = new Set();
// Stand coordinates for a handful of nearby visitors. Borrow each forest's
// existing range walk and matrix. Never read back a released vertex buffer.
const neighbours = new Map();
export function visitNearbyPlants(scene,visit) {
  for (const [group, local] of neighbours) {
    let root = group;
    while (root && root.visible && !root.isScene) root = root.parent;
    if (root!==scene || !root.visible) continue;
    for (const s of local.stems) {
      if (s.parked || s.bare || s.culled) continue;
      local.wood.getMatrixAt(s.inst.shade.wood, local.matrix);
      visit(s,local.matrix,group);
    }
  }
}
let liveEpoch = 0;
/** Changes whenever a forest is built or disposed: a stamp for the flight index. */
export const crownsEpoch = () => liveEpoch;
/** Every grown crown standing now, as { e, n, r, top } (world metres; `top` the crown's height). */
export function liveCrowns() {
  const out = [];
  for (const stems of LIVE) {
    for (const st of stems) {
      if (st.pool || !(st.h > 0)) continue;
      const r = st.crownW ? st.crownW / 2 : st.h * (st.kind.spec.spreadK ?? 0.7) / 2;
      out.push({ e: st.x, n: -st.z, r, top: st.y + st.h });
    }
  }
  return out;
}

export class TreeInstances {
  constructor({ level = 'full', shadowM = null, variants = null, name = 'timber', levels = null, cull = false,
    fadeS = null, castFar = false, trackTreeShadows = null, cullPerM = null, footprints = [], groundAt = null, waterAt = null, confidence = null } = {}) {
    this.name = name;
    this.footprints = footprints;
    this.groundAt = groundAt;
    this.waterAt = waterAt;
    this.confidence = confidence;
    this.castFar = castFar;
    this.trackTreeShadows = trackTreeShadows;
    this.level = LEVELS[level] ? level : 'full';
    this.fadeS = fadeS ?? (this.level === 'full' ? 0.22 : 0);
    // T-4014: a caller that does not otherwise cull may still name its own small-stem reach.
    this.cullPerM = cullPerM ?? (cull ? CULL_PER_M[this.level] : Infinity);
    this.dist = levels?.[this.level] ?? LEVELS[this.level];
    // T-2833: a caller's own rings may name a `distant` reach without culling.
    this.distantM = cull ? DISTANT_M[this.level] : (this.dist.distant ?? Infinity);
    variants ??= this.level === 'light' ? variantsForLight : variantsFor;
    this.shadowM = shadowM ?? SHADOW_M[this.level];
    this.variantsFor = variants;
    this.kinds = new Map();
    this.stems = [];
  }

  /** One stem. Its height in the spec's band, its turn and its variant are drawn
   *  from a stream seeded by where it stands, so the planter's own stream is not
   *  consumed and a re-grown species moves no other stem. */
  add(spec, x, groundY, z, scale = 1, { yaw = null, variant = null, lodK = 1, crownW = null, pool = false, raised = false, soilRadius = null } = {}) {
    const rnd = mulberry32(hashString(`${Math.round(x * 100)},${Math.round(z * 100)}`));
    const key = archetypeKey(spec);
    let kind = this.kinds.get(key);
    if (!kind) {
      kind = { key, spec, count: 0, hMin: Infinity, hMax: 0 };
      this.kinds.set(key, kind);
    }
    const h = (spec.h[0] + (spec.h[1] - spec.h[0]) * rnd()) * scale;
    kind.count++;
    kind.hMin = Math.min(kind.hMin, h);
    kind.hMax = Math.max(kind.hMax, h);
    const turn = rnd() * Math.PI * 2;
    const pick = rnd();
    // T-3223: a planter that measured a stem's spread (the front yards keep doors clear
    // by it) names its crown width, and the stem is drawn to it.
    // T-3885: a POOL stem is a slot, parked until `place` stands one of a canopy's trees in it.
    const stem = { kind, x, y: groundY, z, h, yaw: yaw ?? turn, fixedYaw: yaw != null, raised, pick, variant, lodK, crownW, pool };
    if (soilRadius != null && this.level !== 'light') stem.soilRadius = soilRadius;
    this.stems.push(stem);
    return h;
  }

  get count() { return this.stems.length; }

  /**
   * Grow the variants and build the four batches.
   * @returns {{ group: THREE.Group, update(eye: THREE.Vector3): void, stats: object, dispose(): void }}
   */
  async build(options) {
    // The planner is reused by season changes, and a detail preparation may
    // still be reading it. Templates and live instance slots belong to one
    // forest: retiring one build must never clear another build's data.
    const snapshot = Object.assign(Object.create(TreeInstances.prototype), this);
    snapshot.dist = { ...this.dist };
    snapshot.kinds = new Map([...this.kinds].map(([key, kind]) => [key, { ...kind }]));
    snapshot.stems = this.stems.map(stem => ({ ...stem, kind: snapshot.kinds.get(stem.kind.key) }));
    return snapshot._build(options);
  }

  async _build({ woodMat, leafMat, woodDepth, leafDepth, woodDistance, leafDistance, checkpoint = () => null,
    season = {}, keep = null, cards = null }) {
    const group = new THREE.Group();
    group.name = grownGroupName(this.name);
    const stats = { stems: this.stems.length, archetypes: this.kinds.size, variants: 0,
      triangles: 0, templateTriangles: 0, near: 0, mid: 0, far: 0, shade: 0, drawCalls: 0 };
    if (!this.stems.length) return { group, stats, update() {}, settle() {}, dispose() {} };
    // Full's extra close level uses the same dissolve as the street trees.
    // Install it here too for a wood whose materials did not request it up front.
    if (this.fadeS > 0) {
      for (const m of [woodMat, leafMat, woodDepth, leafDepth, woodDistance, leafDistance]) if (m) patchFade(m);
    }
    const t0 = performance.now();
    // The pictures take over where the meshes and their shadows end, on one ring.
    if (cards) this.shadowM = this.dist.mid = Math.min(this.dist.mid, this.shadowM);
    orientCrowns(this.stems, this.footprints, this.waterAt);
    let paused = 0;

    // 1. Grow each archetype's variants at its own median height, and mesh each
    //    at the three levels.
    const geo = { shade: { wood: [], leaves: [] }, far: { wood: [], leaves: [] } };
    for (const kind of this.kinds.values()) {
      const n = this.variantsFor(kind.count);
      // The same authored stem uses the same adult skeleton in both
      // years. Its record supplies a separate instance scale each time.
      const midH = kind.spec.referenceHeight ?? (kind.hMin + kind.hMax) / 2;
      const spec = { ...kind.spec, h: [midH, midH] };
      kind.variants = [];
      for (let v = 0; v < n; v++) {
        const pause = checkpoint(); if (pause) { const p0 = performance.now(); await pause; paused += performance.now() - p0; }
        // Leaf palettes belong to the date, not the tree's architecture. Using
        // kind.key here used to grow a different set of limbs in every season.
        const shapeKey = spec.summerPalette ? archetypeKey({ ...spec, ...spec.summerPalette }) : kind.key;
        const seed = (hashString(spec.referenceHeight ? spec.own : shapeKey) + v * 7919) >>> 0;
        const light = this.level === 'light';
        // T-3017: the phone's tier asks a grown habit that has one (the parkway
        // elm) for its coarse leaf: fewer, larger sprays.
        // T-3223: an evergreen (the front yards' arborvitae) keeps its summer crown in every Season.
        // T-3399: a plant that names its own crown for the Season (`seasonCrown`: a lilac
        // holds its leaf into late October, a hydrangea is cut back to stubs in April) has it.
        const o = { conf: spec.conf ?? 0.5, ...datedTreeCrown(spec, seed, season), coarse: light, season };
        const first = buildTreeTemplate(spec, seed, light ? 'mid' : 'near', o);
        const close = this.level === 'full'
          ? buildTreeTemplate(spec, seed, 'near', { ...o, skeleton: first.skeleton, fullSprays: true,
              rootLimit: this.name === 'timber' ? 1.25 : .39 }) : null;
        const mid = light ? first : buildTreeTemplate(spec, seed, 'mid', { ...o, skeleton: first.skeleton });
        const far = cards ? null : buildTreeTemplate(spec, seed, 'far', { ...o, skeleton: first.skeleton });
        const distant = !cards && Number.isFinite(this.distantM)
          ? buildTreeTemplate(spec, seed, 'distant', { ...o, skeleton: first.skeleton }) : null;
        const mass = first.skeleton?.clumps?.reduce((p,c) => {
          p[0] += c.at[0] * c.r; p[1] += c.at[2] * c.r;
          return p;
        }, [0,0]);
        const bearing = mass && Math.hypot(...mass) > .001 ? Math.atan2(mass[1],mass[0]) : null;
        // Keep only an actual outer twig and the centres of open flowers.
        // The large skeleton still dies with the grow pass.
        const twig = first.skeleton?.clumps?.find(c=>!c.spent && c.at[1] > first.height*.55)?.at;
        const tips = first.flowerTips;
        first.skeleton = null;
        if (close) close.skeleton = null;
        if (far) far.skeleton = null;
        if (distant) distant.skeleton = null;
        const levels = light ? { mid } : { near: first, mid };
        if (far) levels.far = far;
        if (close) levels.close = close;
        if (distant) levels.distant = distant;
        const shape = cards ? cardShape(mid.wood, mid.leaves, first.height, this.dist.mid) : null;
        kind.variants.push({ shape, H: first.height, R: first.crownR, bearing, levels, twig, tips, rootFoot: close?.rootFoot });
        stats.variants++;
      }
    }

    stats.growMs = Math.round(performance.now() - t0 - paused);
    // 2. The geometry each set holds: the shade set near and mid, the far set mid
    //    and far; on the phone's tier the shade set mid and the far set far.
    const sets = this.level === 'light' ? { shade: ['mid'], far: ['far'] } : { shade: ['near', 'mid'], far: ['mid', 'far'] };
    if (this.level === 'full') sets.shade.unshift('close');
    if (cards) delete sets.far; else if (Number.isFinite(this.distantM)) sets.far.push('distant');
    const sizes = {};
    for (const [set, lv] of Object.entries(sets)) {
      const s = { wood: [0, 0], leaves: [0, 0] };
      for (const kind of this.kinds.values()) {
        for (const v of kind.variants) {
          for (const l of lv) {
            for (const part of ['wood', 'leaves']) {
              const g = v.levels[l][part];
              s[part][0] += g.attributes.position.count;
              s[part][1] += g.index.count;
            }
          }
        }
      }
      sizes[set] = s;
    }
    const n = this.stems.length;
    const fading = this.fadeS > 0;
    const castFar = this.castFar;
    // T-3363: each template a set holds is one instanced draw (batch-instance.js),
    // and its batch keeps one indirect-table entry for it beside the stems'.
    let templates = 0;
    for (const kind of this.kinds.values()) templates += kind.variants.length;
    const make = (set, part, mat, depth, distance) => {
      const [vc, ic] = sizes[set][part];
      // T-2948: a fading wood holds a ghost instance per stem beside its own.
      const slots = (fading ? 2 * n : n) + extraSlots(templates * sets[set].length);
      const b = new THREE.BatchedMesh(slots, Math.max(3, vc), Math.max(3, ic), mat);
      b.name = `${this.name}-${set}-${part}`;
      b.sortObjects = false;
      instanceDraws(b, stats);
      b.castShadow = set === 'shade' || castFar;
      b.receiveShadow = true;
      if (depth) b.customDepthMaterial = depth;
      if (distance) b.customDistanceMaterial = distance;
      return b;
    };
    const batches = {
      shade: { wood: make('shade', 'wood', woodMat, woodDepth, woodDistance),
        leaves: make('shade', 'leaves', leafMat, leafDepth, leafDistance) },
      ...(cards ? {} : { far: { wood: make('far', 'wood', woodMat, castFar ? woodDepth : null, castFar ? woodDistance : null),
        leaves: make('far', 'leaves', leafMat, castFar ? leafDepth : null, castFar ? leafDistance : null) } }),
    };
    // A stem's instance pair (wood and leaves) in one set: shown, given a level,
    // given a fade (1 whole; 0..1 coming in; -1..0 going out, see patchFade).
    // T-3751: a bare stem (`setBare`, a tree the 1871 fire has been through) keeps its wood and
    // never shows its leaves.
    const closePairs = this.level === 'full' && this.trackTreeShadows?.(batches.shade);
    const show = (p, set, on) => {
      if (!on && closePairs) closePairs.delete(p);
      if (p.card != null) { pictures.show(p.card, on); return; }
      batches[set].wood.setVisibleAt(p.wood, on);
      batches[set].leaves.setVisibleAt(p.leaves, on && !p.s?.bare);
    };
    const shape = (p, set, v, l) => {
      if (p.card != null) return;   // a picture has one level, and `stand` names its tree
      if (closePairs) {
        if (l === 'close' || l === 'near') {
          p.visibleLevel = l;
          closePairs.add(p);
        } else closePairs.delete(p);
      }
      batches[set].wood.setGeometryIdAt(p.wood, v.ids[set][l].wood);
      batches[set].leaves.setGeometryIdAt(p.leaves, v.ids[set][l].leaves);
    };
    let bareTint = BARE_TINT;
    const fadeTo = (p, set, a) => {
      if (p.card != null) { pictures.fade(p.card, a); pictures.bare(p.card, !!p.s?.bare); return; }
      if (p.s?.bare) _fade.set(bareTint[0], bareTint[1], bareTint[2], a); else _fade.set(1, 1, 1, a);
      batches[set].wood.setColorAt(p.wood, _fade);
      batches[set].leaves.setColorAt(p.leaves, _fade);
    };
    for (const [set, lv] of Object.entries(sets)) {
      for (const kind of this.kinds.values()) {
        for (const v of kind.variants) {
          v.ids = v.ids ?? {};
          v.ids[set] = {};
          for (const l of lv) {
            v.ids[set][l] = {
              wood: batches[set].wood.addGeometry(v.levels[l].wood),
              leaves: batches[set].leaves.addGeometry(v.levels[l].leaves),
            };
          }
        }
      }
    }
    const tris = (v, l) => (v.levels[l].wood.index.count + v.levels[l].leaves.index.count) / 3;
    for (const kind of this.kinds.values()) {
      for (const v of kind.variants) {
        v.tris = {};
        for (const l of Object.keys(v.levels)) {
          v.tris[l] = tris(v, l);
          stats.templateTriangles += v.tris[l];
        }
      }
    }

    // The pictures, taken from the meshes the shade set now holds.
    let sheet = null, pictures = null;
    if (cards) {
      const rows = [];
      for (const kind of this.kinds.values()) {
        for (const v of kind.variants) {
          const part = (b, id) => { const r = b.getGeometryRangeAt(id); return { geometry: b.geometry, start: r.indexStart ?? r.start, count: r.indexCount ?? r.count }; };
          v.row = rows.length;
          v.tris.card = 2;
          rows.push({ wood: part(batches.shade.wood, v.ids.shade.mid.wood), leaves: part(batches.shade.leaves, v.ids.shade.mid.leaves), shape: v.shape });
        }
      }
      sheet = await createTreeCards({ ...cards, woodMat, leafMat, templates: rows, detail: this.level, confidence: this.confidence, checkpoint });
      const conf = Math.max(...[...this.kinds.values()].map((k) => k.spec.conf ?? 0.5));
      pictures = createCardSet(sheet, n, { name: `${this.name}-cards`, conf, cast: castFar });
    }
    stats.batchMs = Math.round(performance.now() - t0 - paused - stats.growMs);
    // 3. Every stem in both sets, starting far and unshaded until the first update.
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    let drawn = 0;
    for (const s of this.stems) {
      const nv = s.kind.variants.length;
      const v = s.kind.variants[s.variant != null ? s.variant % nv : Math.min(nv - 1, Math.floor(s.pick * nv))];
      s.v = v;
      const k = s.h / v.H;
      // A width jitter, so two stems of one variant side by side
      // are not the same silhouette.
      q.setFromAxisAngle(up, crownYaw(s, v.bearing));
      // The foot is set a little into the ground, under its root flare; T-3223: a small
      // plant (the front yards' bedding) names its own, so a geranium is not half buried.
      pos.set(s.x, s.y - (s.kind.spec.sinkM ?? 0.2) * k, s.z);
      const w = s.crownW && v.R ? (s.crownW / (2 * v.R)) * (0.96 + s.pick * 0.04) : k * (0.92 + s.pick * 0.16);
      scl.set(w, k, w);
      m.compose(pos, q, scl);
      if (pictures) pictures.place(s.i = drawn++, { x: pos.x, y: pos.y, z: pos.z, yaw: crownYaw(s, v.bearing), w, k, row: v.row });
      s.inst = {};
      s.ghost = fading ? {} : null;
      for (const set of ['shade', 'far']) {
        if (set === 'far' && pictures) { s.inst.far = { card: s.i, s }; show(s.inst.far, 'far', true); continue; }
        const l = sets[set][sets[set].length - 1];
        const pair = () => {
          const p = {
            wood: batches[set].wood.addInstance(v.ids[set][l].wood),
            leaves: batches[set].leaves.addInstance(v.ids[set][l].leaves),
            s,
          };
          batches[set].wood.setMatrixAt(p.wood, m);
          batches[set].leaves.setMatrixAt(p.leaves, m);
          return p;
        };
        s.inst[set] = pair();
        if (fading) {
          s.ghost[set] = pair();
          show(s.ghost[set], set, false);
        }
      }
      show(s.inst.shade, 'shade', false);
      s.level = pictures ? 'card' : sets.far[sets.far.length - 1];
      s.shade = false;
      s.fade = null;
      // A re-build (trees.js setSeason, T-2864) starts every stem drawn, so none is culled yet.
      s.culled = false;
      // T-3885: a pool slot starts parked, drawn in neither set.
      s.parked = !!s.pool;
      if (s.parked) { show(s.inst.far, 'far', false); s.level = null; }
    }
    // Every instance's fade starts whole (three fills a new colour texture with 1).
    if (fading) {
      for (const set of Object.values(batches)) for (const b of Object.values(set)) b.setColorAt(0, WHOLE);
    }
    for (const set of Object.values(batches)) {
      for (const b of Object.values(set)) {
        b.computeBoundingBox();
        b.computeBoundingSphere();
        group.add(b);
        stats.drawCalls++;
      }
    }
    if (pictures) { pictures.flush(); group.add(pictures.mesh); stats.drawCalls++; }
    // The templates are copied into the batches; their own buffers are scratch,
    // and are let go here, not kept beside the copies. T-3885: the levels a caller asks to `keep`
    // (the street canopy's far and distant crowns, street-canopy.js) are handed back instead, so a
    // tree the canopy draws is the very crown this wood draws at that level.
    const kept = new Map();
    for (const kind of this.kinds.values()) {
      const held = [];
      for (const v of kind.variants) {
        const own = {};
        for (const [l, g] of Object.entries(v.levels)) {
          if (keep?.includes(l)) own[l] = g;
          else { g.wood.dispose(); g.leaves.dispose(); }
        }
        if (keep) held.push({ H: v.H, R: v.R, row: v.row ?? null, levels: own });
        v.levels = null;
      }
      if (keep) kept.set(kind.key, held);
    }
    // Full's woodland templates need no CPU triangle copy after upload: picks
    // and collisions use the kept stems, and every LOD bound is cached first.
    // Use the existing release/context-recovery path, including its diagnostic
    // keep-geometry opt-out. Other layers retain their own picking contracts.
    if (this.level === 'full' && this.name === 'timber') {
      releaseAfterUpload(group, { [group.name]: [] });
    }

    const contact = plantGround(group, this.groundAt, this.confidence, this.level, this.name);
    if (contact) stats.drawCalls++;
    // 4. Level and set by distance, re-chosen when the eye has moved STEP_M.
    const dist = this.dist;
    const shadeM = this.shadowM;
    const cullPerM = this.cullPerM;
    const distantM = this.distantM;
    const fadeS = this.fadeS;
    const closeM = this.level === 'full' ? Math.min(CLOSE_M, dist.near) : -1;
    const levelAt = (d) => (pictures && d > dist.mid ? 'card' : d <= closeM ? 'close' : d <= dist.near ? 'near' : d <= dist.mid ? 'mid' : d <= distantM ? 'far' : 'distant');
    // T-2948: the stems dissolving from one level (or set) to another.
    const live = new Set();
    const settle = (s) => {
      const f = s.fade;
      show(f.out, f.outSet, false);
      fadeTo(f.out, f.outSet, 1);
      fadeTo(s.inst[f.inSet], f.inSet, 1);
      s.fade = null;
      live.delete(s);
    };
    const settleAll = () => { for (const s of live) settle(s); stats.fading = 0; };
    /** Draw a stem at `want` in the shade set or the far set, at once or dissolving. */
    const move = (s, shade, want, smooth) => {
      const from = s.shade ? 'shade' : 'far';
      const to = shade ? 'shade' : 'far';
      if (s.fade) settle(s);
      if (!smooth || s.level == null) {
        if (from !== to) { show(s.inst[from], from, false); show(s.inst[to], to, true); }
        shape(s.inst[to], to, s.v, want);
      } else if (from !== to) {
        // The other set's own instance comes in; this set's goes out where it is.
        shape(s.inst[to], to, s.v, want);
        fadeTo(s.inst[to], to, 0);
        show(s.inst[to], to, true);
        fadeTo(s.inst[from], from, -1);
        s.fade = { t: 0, inSet: to, out: s.inst[from], outSet: from };
      } else {
        // The same set: its ghost takes the old level out while the stem's own
        // instance brings the new one in.
        const g = s.ghost[to];
        shape(g, to, s.v, s.level);
        fadeTo(g, to, -1);
        show(g, to, true);
        shape(s.inst[to], to, s.v, want);
        fadeTo(s.inst[to], to, 0);
        s.fade = { t: 0, inSet: to, out: g, outSet: to };
      }
      s.shade = shade;
      s.level = want;
      if (s.fade) live.add(s);
    };
    const wanted = pictures ? { shade: sets.shade, far: ['card'] } : sets;
    let at = null;
    let lastX, lastZ, stillS = 0, recheck = false;
    const local = { stems: [], wood: batches.shade.wood, matrix: new THREE.Matrix4() };
    const update = (eye, dt = 0) => {
      if (!eye) return;
      if (live.size && dt > 0) {
        for (const s of live) {
          const f = s.fade;
          f.t += dt / fadeS;
          if (f.t >= 1) { settle(s); continue; }
          fadeTo(s.inst[f.inSet], f.inSet, f.t);
          fadeTo(f.out, f.outSet, f.t - 1);
        }
        stats.fading = live.size;
        pictures?.flush();
      }
      if (sheet) { setCardEye(eye); sheet.refresh(); }
      // A street tree and its shadow must agree at the same eye, however we got
      // there. While walking keep the cheap four-metre steps and quiet boundaries.
      // At rest, after outstanding dissolves, make one exact choice and ease to it.
      // A held clock cannot advance a dissolve, so resolve it on this frame.
      const street = pictures && fading;
      if (street && (eye.x !== lastX || eye.z !== lastZ)) {
        lastX = eye.x; lastZ = eye.z;
        stillS = 0; recheck = true;
      } else if (recheck) stillS += dt;
      const held = street && !dt;
      const rest = recheck && (held || (stillS >= REST_S && !live.size));
      const moved2 = at ? (at.x - eye.x) ** 2 + (at.z - eye.z) ** 2 : Infinity;
      if (moved2 < STEP_M * STEP_M && !rest && !(held && live.size)) return;
      const jump = moved2 >= JUMP_M * JUMP_M;
      const exact = street && (jump || held || rest);
      const hyst = exact ? 0 : HYSTERESIS_M;
      if (exact) recheck = false;
      const smooth = fading && !held && !jump;
      if (!smooth) settleAll();
      at = { x: eye.x, z: eye.z };
      pictures?.arrange(eye);
      contact?.begin();
      local.stems.length = 0;
      let t = 0; let nn = 0; let nm = 0; let nf = 0; let nd = 0; let ns = 0; let nc = 0;
      for (const s of this.stems) {
        if (s.parked) continue;
        const dx = s.x - eye.x; const dz = s.z - eye.z;
        // `lodK` (T-2833): a stem the caller marks as background takes its levels and
        // its shadow as if it stood that many times further off.
        contact?.consider(s,dx*dx+dz*dz);
        const d = Math.sqrt(dx * dx + dz * dz) * s.lodK;
        // T-2948: a stem keeps its finer set and level `hyst` past the ring's edge.
        const shade = d <= shadeM || (s.shade && d <= shadeM + hyst);
        // Too small to see from here (CULL_PER_M): hidden in both sets.
        if (d > s.h * cullPerM) {
          if (!s.culled) {
            if (s.fade) settle(s);
            for (const set of ['shade', 'far']) show(s.inst[set], set, false);
            s.culled = true;
          }
          nc++;
          continue;
        }
        if (s.culled) {
          show(s.inst.shade, 'shade', shade);
          show(s.inst.far, 'far', !shade);
          s.shade = shade;
          s.level = null;
          s.culled = false;
        }
        if (!s.pool && dx*dx+dz*dz < 22*22 && (s.v.tips?.length || (s.h>3 && s.v.twig))) local.stems.push(s);
        let level = levelAt(d);
        if (hyst && s.level && ORDER[level] > ORDER[s.level]) level = levelAt(Math.max(0, d - hyst));
        // The nearest level the set holds to the one wanted (see `sets`).
        const want = nearestLevel(wanted[shade ? 'shade' : 'far'], level);
        if (shade !== s.shade || want !== s.level) move(s, shade, want, smooth);
        t += s.v.tris[want] * 1;
        if (want === 'near' || want === 'close') nn++; else if (want === 'mid') nm++; else if (want === 'far' || want === 'card') nf++; else nd++;
        if (shade) ns++;
      }
      contact?.finish();
      pictures?.flush();
      stats.triangles = Math.round(t)+(contact?.triangles??0);
      stats.near = nn; stats.mid = nm; stats.far = nf; stats.shade = ns; stats.culled = nc; stats.distant = nd;
      stats.fading = live.size;
    };
    /**
     * T-3751 — the stems `test(e, n)` names (local east/north metres; null: none) stand bare:
     * their leaves hidden and, in a fading wood (one whose batches already carry a colour), their
     * wood darkened by `tint`. A tree the 1871 fire has been through. Returns how many changed.
     */
    let bareTest = null;
    const setBare = (test, tint = BARE_TINT) => {
      bareTint = tint;
      bareTest = test ?? null;
      let changed = 0, bare = 0;
      for (const s of this.stems) {
        if (s.parked) continue;
        const b = !!(test && test(s.x, -s.z));
        if (b) bare++;
        if (b === !!s.bare) continue;
        if (s.fade) settle(s);
        s.bare = b; changed++;
        for (const set of ['shade', 'far']) {
          const p = s.inst[set];
          if (p.card != null) { pictures.bare(p.card, b); continue; }
          batches[set].leaves.setVisibleAt(p.leaves, !b && batches[set].wood.getVisibleAt(p.wood));
          if (fading) fadeTo(p, set, 1);
        }
      }
      if (changed) contact?.draw();
      if (bare) sheet?.needBare();
      pictures?.flush();
      stats.bare = bare;
      return changed;
    };
    /**
     * T-3885 — THE POOL. A few stems held as slots (`add(..., { pool: true })`), parked until
     * `place(i, ...)` stands a tree there (a street canopy's tree the eye has come near,
     * street-canopy.js) and `park(i)` puts it away. A placed stem is sized, turned and shaped by
     * the same rule `add` uses, at once at the level its distance asks, and keeps the fire's bare.
     */
    const pool = this.stems.filter((s) => s.pool);
    const place = (i, x, y, z, scale = 1, { yaw = null, variant = null, soilRadius = null } = {}) => {
      const s = pool[i];
      if (!s) return false;
      if (s.fade) settle(s);
      const shape0 = stemOf(s.kind.spec, x, z, scale);
      const nv = s.kind.variants.length;
      const v = s.kind.variants[variant != null ? variant % nv : Math.min(nv - 1, Math.floor(shape0.pick * nv))];
      Object.assign(s, { x, y, z, h: shape0.h, yaw: yaw ?? shape0.turn, pick: shape0.pick, v, parked: false, culled: false, soilRadius });
      const k = s.h / v.H;
      q.setFromAxisAngle(up, s.yaw);
      pos.set(x, y - (s.kind.spec.sinkM ?? 0.2) * k, z);
      const w = k * (0.92 + s.pick * 0.16);
      scl.set(w, k, w);
      m.compose(pos, q, scl);
      for (const set of ['shade', 'far']) {
        for (const p of [s.inst[set], s.ghost?.[set]]) {
          if (!p) continue;
          if (p.card != null) { pictures.place(p.card, { x: pos.x, y: pos.y, z: pos.z, yaw: s.yaw, w, k, row: v.row }); show(p, set, false); continue; }
          batches[set].wood.setMatrixAt(p.wood, m);
          batches[set].leaves.setMatrixAt(p.leaves, m);
          show(p, set, false);
        }
      }
      s.bare = !!(bareTest && bareTest(x, -z));
      if (fading) fadeTo(s.inst.shade, 'shade', 1);
      if (fading || pictures) fadeTo(s.inst.far, 'far', 1);
      s.level = null; s.shade = false;
      const eye = at ?? { x, z };
      const d = Math.hypot(x - eye.x, z - eye.z) * s.lodK;
      const shade = d <= shadeM;
      move(s, shade, nearestLevel(wanted[shade ? 'shade' : 'far'], levelAt(d)), false);
      show(s.inst[shade ? 'shade' : 'far'], shade ? 'shade' : 'far', true);
      pictures?.flush();
      return true;
    };
    const park = (i) => {
      const s = pool[i];
      if (!s || s.parked) return false;
      if (s.fade) settle(s);
      for (const set of ['shade', 'far']) show(s.inst[set], set, false);
      s.parked = true; s.level = null; s.shade = false; s.bare = false;
      pictures?.flush();
      return true;
    };
    const dispose = () => {
      if (LIVE.delete(this.stems)) liveEpoch++;
      neighbours.delete(group);
      contact?.dispose();
      live.clear();
      for (const set of Object.values(batches)) for (const b of Object.values(set)) { group.remove(b); b.dispose(); }
      for (const held of kept.values()) for (const v of held) for (const g of Object.values(v.levels)) { g.wood.dispose(); g.leaves.dispose(); }
      kept.clear();
      if (pictures) { group.remove(pictures.mesh); pictures.dispose(); }
      sheet?.dispose();
    };
    neighbours.set(group,local);
    LIVE.add(this.stems); liveEpoch++;
    return { group, stats, update, settle: settleAll, dispose, batches, setBare, place, park, pool: pool.length, cards: sheet,
      /** T-3885: the kept levels of a spec's variants ([{ H, R, levels }]), or null. */
      templatesFor: (spec) => kept.get(archetypeKey(spec)) ?? null };
  }
}

const ORDER = { close: 0, near: 1, mid: 2, far: 3, card: 3, distant: 4 };
const fadedMaterials = new WeakSet();
const WHOLE = new THREE.Vector4(1, 1, 1, 1);
// T-3751: burnt bark, as a multiplier of the bark's own colour (city-fire.js's scorched tree).
const BARE_TINT = [0.16, 0.13, 0.1];
const _fade = new THREE.Vector4();
function nearestLevel(held, level) {
  let best = held[0];
  for (const l of held) if (Math.abs(ORDER[l] - ORDER[level]) < Math.abs(ORDER[best] - ORDER[level])) best = l;
  return best;
}

/**
 * T-3885: the size, turn and pick `TreeInstances.add` gives a stem of `spec` at (x, z), drawn
 * from the stream its place seeds, so a canopy (street-canopy.js) stands the same tree there.
 */
export function stemOf(spec, x, z, scale = 1) {
  const rnd = mulberry32(hashString(`${Math.round(x * 100)},${Math.round(z * 100)}`));
  const h = (spec.h[0] + (spec.h[1] - spec.h[0]) * rnd()) * scale;
  const turn = rnd() * Math.PI * 2;
  const pick = rnd();
  return { h, turn, pick };
}

/**
 * T-4533 — NEIGHBOURS, NOT TWINS. A file of street trees whose variants were dealt at random
 * stands two of one crown side by side about one time in three (`nv` 3), and on a house street
 * of identical boxed trees that reads as a stamp. This keeps each tree's authored variant where
 * no tree already dealt within `radius` metres has it, and otherwise gives it the variant whose
 * nearest twin is farthest off, so the trees of a file and its yards alternate their crowns.
 * Dealt in index order, on a hashed grid: deterministic, a few milliseconds for the 88,000
 * outer trees. Returns each tree's variant in [0, nv).
 * @param {number} n trees
 * @param {(i: number) => number} xOf metres east
 * @param {(i: number) => number} zOf metres (any second horizontal axis)
 * @param {(i: number) => number} wantOf the authored variant (any integer)
 */
export function spreadVariants(n, xOf, zOf, wantOf, nv, radius = 14) {
  const out = new Uint8Array(n);
  if (!(nv >= 2) || !(n > 0)) {
    for (let i = 0; i < n && nv >= 1; i++) out[i] = ((wantOf(i) | 0) % nv + nv) % nv;
    return out;
  }
  const head = new Map(), next = new Int32Array(n).fill(-1);
  const xs = new Float64Array(n), zs = new Float64Array(n);
  const cellOf = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
  const near = new Float64Array(nv), r2 = radius * radius;
  for (let i = 0; i < n; i++) {
    const x = xOf(i), z = zOf(i);
    xs[i] = x; zs[i] = z;
    const cx = Math.floor(x / radius), cz = Math.floor(z / radius);
    near.fill(Infinity);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (let j = head.get(cellOf(cx + dx, cz + dz)) ?? -1; j >= 0; j = next[j]) {
        const d = (xs[j] - x) ** 2 + (zs[j] - z) ** 2;
        if (d < r2 && d < near[out[j]]) near[out[j]] = d;
      }
    }
    let v = ((wantOf(i) | 0) % nv + nv) % nv;
    if (near[v] !== Infinity) {
      for (let u = 0; u < nv; u++) if (near[u] > near[v]) v = u;
    }
    out[i] = v;
    const c = cellOf(cx, cz);
    next[i] = head.get(c) ?? -1;
    head.set(c, i);
  }
  return out;
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * The two materials a grown tree draws with, and their shadow-pass twins.
 * Bark: the species' tile from the bark atlas with its normal map. Leaves: the
 * species' spray from the leaf atlas, cut out by alpha test, with a little
 * skylight transmitted through the blade. Both sway with the trees.js wind.
 */
export async function createGrownTreeMaterials({ assetBase, uWind, confidence = null, patchWind, lowSpec = false,
  alphaCutoff = 0.5, problems = [], fade = false }) {
  const base = new URL('textures/trees/', assetBase);
  // A phone takes each atlas at half size: a quarter of the GPU memory, and the
  // level it would sample from a crown a few metres off on a 390-px screen anyway
  // (the parkway elms' rule since T-2158, PR 773).
  // The .ktx2 first, where this GPU takes a block format (ktx2.js: a quarter to an
  // eighth of the memory, and the phone's tier drops its top level there too);
  // the WebP otherwise.
  const load = async (name, srgb, plain = false) => {
    const packed = !plain && await loadCompressed(new URL(name.replace(/\.webp$/, '.ktx2'), base).href, { srgb });
    if (packed) {
      countSheet(packed);
      packed.anisotropy = lowSpec ? 2 : 8;
      // Once on the GPU the transcoded levels are scratch: let them go, as the
      // terrain's tiles do (a lost context reloads the page, upload-release.js).
      packed.onUpdate = () => { for (const m of packed.mipmaps) m.data = null; };
      return packed;
    }
    try {
      const res = await fetch(new URL(name, base).href);
      if (!res.ok) throw new Error(`${res.status}`);
      const blob = await res.blob();
      const full = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none',
        colorSpaceConversion: 'none' });
      const bmp = lowSpec
        ? await createImageBitmap(full, { resizeWidth: full.width >> 1, resizeHeight: full.height >> 1,
          resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
        : full;
      if (bmp !== full) full.close();
      const t = new THREE.Texture(bmp);
      t.flipY = false;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = lowSpec ? 2 : 8;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.needsUpdate = true;
      return t;
    } catch (err) {
      problems.push(`trees: the grown-tree texture ${name} did not load (${err.message}) — trees draw untextured`);
      return null;
    }
  };
  const [barkC, barkN, leafA, grain] = await Promise.all([
    // A phone draws bark without its relief, so it does not fetch the map.
    load('bark_basecolor.webp', true), lowSpec ? null : load('bark_normal.webp', false), load('leaf_atlas.webp', true),
    lowSpec ? null : load('bark_grain.webp', false, true),
  ]);
  const woodMat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: barkC, normalMap: lowSpec ? null : barkN, roughness: 0.94, metalness: 0,
  });
  woodMat.name = 'timber-wood';
  const leafMat = new THREE.MeshStandardMaterial({
    // The existing leaf photograph/paint carries vein relief as well as colour.
    // Reuse that sheet on capable devices; Light adds no bump samples or texture.
    vertexColors: true, map: leafA, bumpMap: lowSpec ? null : leafA, bumpScale: 0.012,
    roughness: lowSpec ? 0.78 : 0.74, metalness: 0,
    side: THREE.DoubleSide, alphaTest: alphaCutoff,
  });
  leafMat.name = 'timber-leaves';
  patchWind(woodMat, uWind);
  if (grain) {
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    patchBark(woodMat, grain, { confidence });
  }
  const leafFlutter = { value: lowSpec ? 0 : 1 };
  leafMat.userData.treeLeafFlutter = leafFlutter;
  patchWind(leafMat, uWind, { leaves: leafFlutter });
  patchBlade(leafMat);
  patchLeafLight(leafMat, { lowSpec, mask: 'chiMembrane', confidence });
  patchLeafSoft(leafMat, { lowSpec });   // T-4147: no edge-on streaks, soft leaf rims
  if (fade) { patchFade(woodMat); patchFade(leafMat); }
  confidence?.patch(woodMat);
  confidence?.patch(leafMat);
  const leafDepth = new THREE.MeshDepthMaterial({ map: leafA, alphaTest: alphaCutoff, side: THREE.DoubleSide,
    depthPacking: THREE.RGBADepthPacking });
  const leafDistance = new THREE.MeshDistanceMaterial({ map: leafA, alphaTest: alphaCutoff, side: THREE.DoubleSide });
  const woodDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const woodDistance = new THREE.MeshDistanceMaterial();
  for (const mm of [leafDepth, leafDistance, woodDepth, woodDistance]) {
    patchWind(mm, uWind, { leaves: mm === leafDepth || mm === leafDistance ? leafFlutter : false });
    if (fade) patchFade(mm);
    confidence?.patch(mm);
  }
  for (const mm of [leafDepth, leafDistance]) patchBlade(mm);
  // T-3363: every copy of one template drawn as one instanced draw (batch-instance.js).
  for (const mm of [woodMat, leafMat, leafDepth, leafDistance, woodDepth, woodDistance]) patchInstancedDraws(mm);
  return {
    woodMat, leafMat, woodDepth, leafDepth, woodDistance, leafDistance,
    setLeafFlutter(enabled) { leafFlutter.value = enabled ? 1 : 0; },
    dispose() {
      for (const x of [woodMat, leafMat, woodDepth, leafDepth, woodDistance, leafDistance, barkC, barkN, leafA, grain]) x?.dispose();
      for (const t of [barkC, barkN, leafA, grain]) t?.image?.close?.();
    },
  };
}

/**
 * T-2948 — THE DISSOLVE. A fading wood (`TreeInstances` with `fadeS`) writes each
 * instance's fade into the alpha of its batch colour: 1 whole, 0..1 the share of a
 * level coming in, -1..0 (minus) the share of one going out. A fragment is kept by
 * one screen-space noise against that share, coming in below it and going out
 * above it, so the two levels of one stem cover the screen between them and never
 * both. The batch colour's alpha is taken off the surface colour, so the leaves'
 * alpha test sees only the leaf. Without a colour texture (a wood that does not
 * fade) every fragment is whole. The shadow materials take it too, so a crown's
 * shadow dissolves with the crown.
 */
function patchFade(material) {
  if (fadedMaterials.has(material)) return;
  fadedMaterials.add(material);
  const prior = material.onBeforeCompile;
  const isDefaultKey = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey;
  const priorKey = isDefaultKey ? String(prior) : material.customProgramCacheKey();
  material.onBeforeCompile = (shader, r) => {
    prior.call(material, shader, r);
    shader.vertexShader = 'varying float vTreeFade;\n' + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
#ifdef USE_BATCHING_COLOR
vColor.a = 1.0;
#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
#ifdef USE_BATCHING_COLOR
vTreeFade = getBatchingColor( getIndirectIndex( gl_DrawID ) ).a;
#else
vTreeFade = 1.0;
#endif`);
    shader.fragmentShader = `varying float vTreeFade;
float chiTreeNoise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
` + shader.fragmentShader.replace('void main() {', `void main() {
if (vTreeFade < 1.0) {
  float chiN = chiTreeNoise(gl_FragCoord.xy);
  if (vTreeFade < 0.0 ? chiN < 1.0 + vTreeFade : chiN >= vTreeFade) discard;
}`);
  };
  material.customProgramCacheKey = () => `${priorKey}|tree-fade-t2948`;
  material.needsUpdate = true;
}

export { archFor };
