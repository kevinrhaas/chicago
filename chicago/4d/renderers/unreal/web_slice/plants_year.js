/**
 * plants_year.js: every ground plant of a whole year, as packed files (T-4699).
 *
 * flora_corridor.js walks one strip and lists its plants. A year has tens of millions, so here the
 * page's own deal is asked for square after square, and each plant becomes a dozen bytes of its
 * tile's file (plants_pack.js). As there, nothing is placed, chosen or shaped by us: the grasses come
 * from `nearField.deal`, which is the draw's own; the flowers, rosettes and shrubs from what the page
 * draws round an eye; each stands as the nearest of a few shapes made by the web's own shader.
 *
 * Two steps. `sampleYear` picks the shared shapes from plants all over the year, once. `packTile` then
 * writes one tile; plants_export.mjs does so in many short runs, always in the same order.
 */
import * as THREE from 'three';
import { DEAL_STRIDE, NEAR_DEAL } from '/renderers/web/js/flora-gpu-deal.js';
import { NEAR_STREAM_DRAWS } from '/renderers/web/js/flora-gpu-near.js';
import { FIELD_SPEC } from '/renderers/web/js/near-field.js';
import { matFamily } from '/renderers/web/js/flora-sward.js';
import { SETS, STRIDE, BATCH, SAMPLE, bender, unit, drawnAs, fitted, partsOf, surfaces } from '/__tiles/flora_corridor.js';
import { hold, materialPort, materialFile, writeGlb, put, sha, slug } from '/__tiles/tile_capture.js';
import { pack, TILE_M, FAR, FAR_BANDS, FAR_EYES_M, FAR_FADE_M, MID, farBand, farSeen, midRings } from '/__tiles/plants_pack.js';

/** How far each band of plants is still needed, metres; a shape belongs to the first that holds its own distance. */
export const reach = (rings) => [10, rings.tufts.to_m, rings.cards.to_m + rings.cards.ragged_m, 88, 132, 175];
const turns = (set) => set === FAR || set === MID;
/** Shared shapes for one species of grass, and for each kind of the rest. */
const SHAPES = (set) => (set === 'flora-near' ? 8 : turns(set) ? 1 : SETS.find((s) => s.set === set).shapes);
const SQUARE = 10, EYE = 25, RIM = 0.28;

/** A visitor's half width on the web (flora.js, WALKER_RADIUS_M). */
const WALKER_M = 0.34;
/** Past half the diagonal between two eyes, a middle card has an eye nearer by. */
const MID_LOOK_M = FAR_EYES_M * Math.SQRT1_2 + 1;

/* flora.js's own numbers: a slot's stream (scatter, slotStream) and a grass's head (maybeHead, PEDUNCLE). `prove` holds them against the page. */
const hash3 = (a, b, c) => { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
const rngFrom = (seed) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const FORB_FORMS = new Set(['forb_spike', 'forb_umbel', 'forb_daisy', 'forb_pompom', 'forb_globe', 'forb_basal_scape', 'shrub_low', 'scape_leafless']);
const PEDUNCLE = { spike: 1.6, spire: 1.2, panicle: 1.4, ray: 2.2, raydroop: 2.2, pompom: 2.2, dome: 2.0, corymb: 2.2, compound: 2.0 };

export class YearOfPlants {
  constructor(a, uniforms, rings) {
    this.rings = rings; this.reach = reach(rings); this.a = a; this.F = a.flora; this.cam = a.camera.clone(); this.cam.aspect = 1;
    this.meshes = new Map(); this.F.group.traverse((o) => { if (o.isInstancedMesh) this.meshes.set(o.name, o); });
    this.records = []; this.rowOf = (_, sp) => { const i = this.records.indexOf(sp); return i < 0 ? this.records.push(sp) - 1 : i; };
    this.bends = new Map(); this.kinds = new Map(); this.bloom = uniforms.uBladeFlowers?.value ?? 1; this.last = performance.now(); this.lift = 0; this.unlike = null; this.proved = 0; this.odd = 0; this.edge = 0; this.F.dealOnCpu(true);
    // An eye must be this far over the ground for the web to clear no plant from round it (flora.js, crowdsTheWalker), with some metres for a slope.
    const t = this.F.nearField.table(); this.over = 12 + Math.max(...[...t.items, ...t.forbItems].map(({ sp }) => sp.height[1])) * 1.25;
  }
  /**
   * How close a walking visitor comes before the web leaves this plant out, and how high over its root an eye sees it all the same, metres
   * (flora.js, crowdsTheWalker and clumpRadiusOf: a body's half width and the clump's own). A flower's record does not reach us, only what is
   * drawn of it; it gets the least of its kind, so that nothing goes that the web shows. A card stands also where the visitor does, as there.
   */
  clears(set, kin) {
    if (turns(set)) return null; const t = this.F.nearField.table(), all = [...t.items, ...t.forbItems].map(({ sp }) => sp), id = kin.replace(/^on /, '');
    const some = all.filter((sp) => (id ? sp.id === id : set === 'flora-shrub' ? sp.form === 'shrub_low' : set === 'flora-rosette' ? sp.form === 'forb_basal_scape' : FORB_FORMS.has(sp.form))), mid = (r) => (r[0] + r[1]) / 2;
    if (!some.length) throw new Error(`no record of ${set} ${kin} among the web's plants`);
    return [Math.min(...some.map((sp) => WALKER_M + (sp.width ? mid(sp.width) * 0.5 : Math.min(0.35, mid(sp.height) * 0.16)))), Math.min(...some.map((sp) => sp.height[1] * 1.25 + WALKER_M))].map((x) => Math.round(x * 1000) / 1000);
  }
  async rest() { if (performance.now() - this.last > 400) { await new Promise((k) => setTimeout(k)); this.last = performance.now(); } }
  bend(name) { if (!this.bends.has(name)) this.bends.set(name, bender(this.a, this.meshes.get(name))); return this.bends.get(name); }
  /**
   * The page deals its plants for an eye that looks straight down on a square of 2 x `half` metres. From the ground it would leave out
   * each plant whose clump touches the visitor's shoulders; from the air it leaves out none, and deals only what the view holds.
   * The page's frame loop is held (open), and nothing may wait between this and the reading: a frame would deal round the visitor's own eye again.
   */
  async look(e, n, half) {
    await this.rest(); const T = this.a.terrain, top = Math.max(...[-half, 0, half].flatMap((u) => [-half, 0, half].map((v) => T.groundHeight(e + u, n + v)))), y = top + this.over;
    this.cam.fov = Math.atan(half / this.over) * 360 / Math.PI; this.cam.updateProjectionMatrix(); this.cam.position.set(e, y, -n); this.cam.lookAt(e, y - 100, -n - 1); this.cam.updateMatrixWorld(true); this.F.update(0, this.cam); await this.F.settle();
  }
  grown(e, n, reach = 14) { return [-1, -0.5, 0, 0.5, 1].some((u) => [-1, -0.5, 0, 0.5, 1].some((v) => this.F.zoneAt(e + u * reach, n + v * reach))); }

  /** The grasses and reeds of a square, and the seed heads on them. `empty` is given the places the deal looked at and left empty: [east, north, why]. */
  grasses(E, N, side = SQUARE, empty = null) {
    const out = [], F = this.F.nearField, hidden = new Set(), half = side / 2, { cell, salt, perCell } = F.walk, sub = Math.round(Math.sqrt(perCell));
    const take = (ce, cn, only) => {
      const d = F.deal(ce, cn, this.rowOf);
      for (let q = 0; q < d.length; q += DEAL_STRIDE) {
        const e = d[q], n = d[q + 1]; if (e < E || e >= E + side || n < N || n >= N + side) continue; const at = `${e},${n}`; if (only && !only.has(at)) continue;
        if (d[q + 3] === NEAR_DEAL.walker) { hidden.add(at); continue; } if (d[q + 3] !== NEAR_DEAL.placed) { empty?.push([e, n, d[q + 3]]); continue; } only?.delete(at);
        const sp = this.records[d[q + 4]], y = d[q + 5], h = d[q + 7], colour = [d[q + 10], d[q + 11], d[q + 12]], confidence = d[q + 13]; if (!(h > 0 && d[q + 8] > 0)) { empty?.push([e, n, 0]); continue; }
        const beaten = this.beaten(e, n);
        out.push({ set: 'flora-near', kin: sp.id, matrix: new THREE.Matrix4().makeTranslation(e, y, -n), flora: [h, d[q + 8], d[q + 9], d[q + 6]], colour, family: (sp.sward ?? matFamily(sp)) + (beaten ? 0.25 : 0), rise: 0, confidence, reach: this.rings.tufts.to_m });
        if (!sp.head) continue;
        const c = Math.floor(e / cell), r = Math.floor(n / cell), k = Math.floor((n / cell - r) * sub) * sub + Math.floor((e / cell - c) * sub), rng = rngFrom(hash3(hash3(c, r, salt), k, 0x68bc21eb)); for (let i = 0; i < NEAR_STREAM_DRAWS; i++) rng();
        const H = sp.head, grass = sp.role === 'matrix' || sp.role === 'emergent'; if (grass && rng() > 0.16) continue;   // few shoots of a clump carry a culm
        const many = grass ? 1 : H.count[0] + ((rng() * (H.count[1] - H.count[0] + 1)) | 0), top = h * H.frac, scape = FORB_FORMS.has(sp.form) && sp.form !== 'shrub_low', hue = new THREE.Color().setRGB(...H.color);
        for (let i = 0; i < many; i++) {
          const size = H.size[0] + (H.size[1] - H.size[0]) * rng(), lean = H.tilt[0] + (H.tilt[1] - H.tilt[0]) * rng(), way = rng() * Math.PI * 2, down = i === 0 ? 0 : H.band * rng(), rise = top * (1 - down) * (0.94 + rng() * 0.10), foot = Math.min(h, Math.max(0, rise - (PEDUNCLE[H.kind] ?? 1.5) * size * Math.cos(lean)));
          const M = lean ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.cos(way) * lean, 0, Math.sin(way) * lean, 'YXZ')) : new THREE.Matrix4(); M.setPosition(e, y + foot, -n);
          out.push({ set: `flora-head-${H.kind}`, kin: `on ${sp.id}`, matrix: M, flora: [size, size, 0, rng() * Math.PI * 2], colour: [hue.r, hue.g, hue.b], family: scape ? foot : 0, rise: foot, confidence: sp.conf, reach: 7 });
        }
      }
    };
    take(E + half, N + half, null); if (hidden.size) { const left = new Set(hidden); hidden.clear(); for (const [u, v] of [[1.5, 1.5], [-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5]]) if (left.size) take(E + half + u, N + half + v, left); if (left.size) throw new Error(`${left.size} plants at ${E}, ${N} hide from five eyes`); }
    return out;
  }

  /** The flowers, rosettes and shrubs of a square, with the flowers' heads, as the page draws them. A page that has no room for all is asked for a quarter at a time. */
  async others(E, N, side = EYE) {
    await this.look(E + side / 2, N + side / 2, side / 2); const list = [], sets = [...this.meshes.values()].filter((o) => /^flora-(forb|rosette|shrub)$|^flora-head-/.test(o.name)), full = sets.filter((o) => o.count >= o.instanceMatrix.count);
    if (full.length) {
      if (side < 4) throw new Error(`the page has no room for all of ${full.map((o) => o.name)} at ${E}, ${N}`); const h = side / 2;
      for (const [x, y] of [[0, 0], [h, 0], [0, h], [h, h]]) list.push(...await this.others(E + x, N + y, h)); return list;
    }
    for (const o of sets) {
      const m = o.instanceMatrix.array, g = o.geometry.attributes;
      for (let i = 0; i < o.count; i++) {
        const e = m[i * 16 + 12], n = -m[i * 16 + 14]; if (e < E || e >= E + side || n < N || n >= N + side || !(g.aFlora.getX(i) > 0 && g.aFlora.getY(i) > 0)) continue;
        const reach = g.aChiRing.getX(i); if (/head/.test(o.name) && (reach < 12 || reach > 40)) continue;   // a grass's own (grasses), or a far card's
        list.push({ set: o.name, kin: '', matrix: new THREE.Matrix4().fromArray(m, i * 16), flora: [0, 1, 2, 3].map((c) => g.aFlora.getComponent(i, c)), colour: [0, 1, 2].map((c) => o.instanceColor.getComponent(i, c)), family: g.aChiFamily.getX(i), rise: g.aChiRise.getX(i), confidence: g._confidence.getX(i), reach });
      }
    }
    return list;
  }

  /** The page deals for a visitor who stands here and looks one way, along the ground. */
  async gaze(e, n, yaw) {
    await this.rest(); const y = this.a.terrain.groundHeight(e, n) + 1.7; this.cam.fov = 60; this.cam.updateProjectionMatrix(); this.cam.position.set(e, y, -n); this.cam.lookAt(e + Math.sin(yaw) * 100, y, -n - Math.cos(yaw) * 100); this.cam.updateMatrixWorld(true); this.F.update(0, this.cam); await this.F.settle();
  }
  /** What the page stands far off round one eye: each band's cards where the eye has all of them. */
  async farFrom(i, j) {
    const key = `${i},${j}`, kept = this.farKept ??= new Map(); if (kept.has(key)) return kept.get(key); const middle = [], had = new Set();
    const e0 = i * FAR_EYES_M, n0 = j * FAR_EYES_M, o = this.meshes.get(FAR), out = [], got = new Set(), m = o.instanceMatrix.array, g = o.geometry.attributes;
    // A visitor sees 124 degrees of them at once (flora.js, CONE_COS), and the page has room for no more: three looks go round.
    for (const way of [0, 1, 2]) {
    await this.gaze(e0, n0, way * Math.PI * 2 / 3);
    if (o.count >= o.instanceMatrix.count) throw new Error(`the page has no room for all its far cards at ${e0}, ${n0}`);
    this.middle(e0, n0, middle, had);
    for (let q = 0; q < o.count; q++) {
      const e = m[q * 16 + 12], n = -m[q * 16 + 14], d = Math.hypot(e - e0, n - n0), ring = [0, 1, 2, 3].map((c) => g.aChiRing.getComponent(q, c)), [band] = farBand(ring), [lo, hi] = farSeen(band);
      // It turns to the eye by itself, so its own shape is the one that faces south; the shader is asked from the north-east (flora_corridor.js, `still`).
      const at = `${e},${n}`; if (got.has(at)) continue;
      if (band.kin && d > lo && d < hi) { got.add(at); out.push({ set: FAR, kin: band.kin, matrix: new THREE.Matrix4().fromArray(m, q * 16), flora: [0, 1, 2].map((c) => g.aFlora.getComponent(q, c)).concat(Math.PI / 4), colour: [0, 1, 2].map((c) => o.instanceColor.getComponent(q, c)), family: 0, rise: 0, confidence: g._confidence.getX(q), reach: band.outer, ring: [ring[0], ring[2]], e, n }); }
    }
    }
    out.middle = Float32Array.from(middle.flat()); kept.set(key, out); if (kept.size > 600) kept.delete(kept.keys().next().value); return out;
  }
  /** The middle cards round one eye, 24 numbers each: matrix, height, spread, bend, colour, confidence, to where it shows. The page's plain form of them stands from the eye on. */
  middle(e0, n0, out, had) {
    const o = this.meshes.get('flora-mid-carry'), m = o.instanceMatrix.array, g = o.geometry.attributes, { tufts, cards } = this.rings, tuft = this.meshes.get('flora-near-carry');
    for (const s of [o, tuft]) if (s.count >= s.instanceMatrix.count) throw new Error(`the page has no room for all of ${s.name} at ${e0}, ${n0}`);
    const t = tuft.geometry.attributes.aChiRing; for (let q = 0; q < tuft.count; q++) if (Math.abs(t.getX(q) - tufts.to_m) > 1e-3 || Math.abs(t.getY(q) - tufts.over_m) > 1e-3) throw new Error(`the page shows a tuft to ${t.getX(q)} m and fades it over ${t.getY(q)}, and flora.js says ${tufts.to_m} and ${tufts.over_m}`);
    for (let q = 0; q < o.count; q++) {
      const ring = [0, 1, 2, 3].map((c) => g.aChiRing.getComponent(q, c)); if (Math.abs(ring[0] - cards.to_m) > cards.ragged_m + 1e-3 || Math.abs(ring[1] - cards.over_m) > 1e-3 || ring[2] || ring[3]) throw new Error(`the page shows a middle card on the ring ${ring}, which is not what flora.js says: to ${cards.to_m} m`);
      const at = `${m[q * 16 + 12]},${m[q * 16 + 14]}`; if (had.has(at) || Math.hypot(m[q * 16 + 12] - e0, m[q * 16 + 14] + n0) > MID_LOOK_M) continue; had.add(at);
      out.push([...m.subarray(q * 16, q * 16 + 16), ...[0, 1, 2].map((c) => g.aFlora.getComponent(q, c)), ...[0, 1, 2].map((c) => o.instanceColor.getComponent(q, c)), g._confidence.getX(q), ring[0]]);
    }
  }
  /** The far prairie of a tile, and its middle cards. Each card is seen from several eyes, and all that have its spot in view must have it: that is the proof that none is missed. */
  async far(E, N, side = TILE_M) {
    const found = new Map(), cards = new Map(), eyes = [], most = Math.max(...FAR_BANDS.map((b) => farSeen(b)[1])), name = (p) => `${p.kin} ${p.e.toFixed(3)},${p.n.toFixed(3)}`, off = (v, a) => Math.max(a - v, v - a - side, 0);
    for (let j = Math.floor((N - most) / FAR_EYES_M); j * FAR_EYES_M <= N + side + most; j++) for (let i = Math.floor((E - most) / FAR_EYES_M); i * FAR_EYES_M <= E + side + most; i++) {
      const x = i * FAR_EYES_M, y = j * FAR_EYES_M; if (Math.hypot(off(x, E), off(y, N)) >= most) continue;
      const all = await this.farFrom(i, j), v = all.middle, mine = new Set(); for (let q = 0; q < v.length; q += 24) { const e = v[q + 12], n = -v[q + 14]; if (e < E || e >= E + side || n < N || n >= N + side) continue; const k = `${e},${n}`; mine.add(k); if (!cards.has(k)) cards.set(k, v.subarray(q, q + 24)); }
      const own = all.filter((p) => p.e >= E && p.e < E + side && p.n >= N && p.n < N + side); eyes.push({ x, y, mine, own: new Set(own.map(name)) }); for (const p of own) found.set(name(p), p);
    }
    for (const [k, p] of found) for (const eye of eyes) { const d = Math.hypot(p.e - eye.x, p.n - eye.y), [lo, hi] = farSeen(FAR_BANDS.find((b) => b.kin === p.kin)); if (d > lo + 0.01 && d < hi - 0.01 && !eye.own.has(k)) throw new Error(`the far card ${k} is not there for the eye at ${eye.x}, ${eye.y}`); }
    for (const [k, v] of cards) for (const eye of eyes) if (Math.hypot(v[12] - eye.x, v[14] + eye.y) < MID_LOOK_M - 0.01 && !eye.mine.has(k)) throw new Error(`the middle card at ${k} is not there for the eye at ${eye.x}, ${eye.y}`);
    return [...found.values(), ...[...cards.values()].map((v) => ({ set: MID, kin: '', matrix: new THREE.Matrix4().fromArray(v), flora: [v[16], v[17], v[18], Math.PI / 4], colour: [v[19], v[20], v[21]], family: 0, rise: 0, confidence: v[22], reach: this.rings.cards.to_m + this.rings.cards.ragged_m, ring: [v[23], 0] }))];
  }

  /** Is a clump beside blocked or trodden ground? The page asks its grid at four points round the root, and darkens the clump there (flora-gpu-near.js, `rim`). */
  beaten(e, n) {
    const F = this.F.nearField, T = FIELD_SPEC.texel, mid = (x) => (Math.floor(x / T) + 0.5) * T, { BLOCKED, TRODDEN } = F.flags;
    return [[RIM, RIM], [-RIM, -RIM], [RIM, -RIM], [-RIM, RIM]].some(([x, y]) => F.atTexel(mid(e + x), mid(n + y))[1] & (BLOCKED | TRODDEN));
  }

  /**
   * Does the page's own grid of the ground say something else here than the ground itself? The near grasses are drawn from a grid of 12.5 cm
   * squares (near-field.js), each with one answer: community, water, blocked, trodden, height. The deal asks at the plant's own place. Where two
   * communities meet, along water and at a step in the ground a square's centre and the plant can lie on different sides.
   */
  differs(e, n) {
    const F = this.F.nearField, T = FIELD_SPEC.texel, own = [...F.at(e, n)], i = Math.floor(e / T), j = Math.floor(n / T);
    const tells = (x, y) => { const t = F.atTexel(x, y); return t[0] !== own[0] || t[1] !== own[1]; }, mid = (k) => (k + 0.5) * T; if (tells(mid(i), mid(j))) return true;
    // Heights are blended between the four nearest centres, so a step of the ground shows when it runs between any of them.
    const u = Math.round(e / T) - 1, v = Math.round(n / T) - 1; return [0, 1].some((x) => [0, 1].some((y) => Math.abs(F.atTexel(mid(u + x), mid(v + y))[2] - own[2]) > 2e-2));
  }

  /** Are the grasses and heads we were dealt the ones the page draws there? Compared round one eye, plant by plant and number by number.
   *  A plant that differs where the grid does (`differs`) is counted as such: the packed file has the plant for its own place. Any other plant
   *  that is drawn as another, or by only one of the two, is counted as odd, with the heads it carries; plants_export.mjs refuses a year with
   *  more than 1% of them, and here only a gross number stops the run, since one eye sees a few hundred plants. A plant on a
   *  place that the deal never looked at is refused at once: that would be a gap in our reading. */
  async prove(e, n) {
    await this.look(e, n, 5); const near = 4.5, own = new Map(), odd = [], empty = [], edges = [], isOdd = (x, z) => [...odd, ...edges].some((o) => Math.hypot(o[0] - x, o[1] - z) < 2e-3); let seen = 0; const mark = (x, z) => (this.differs(x, -z) ? edges : odd).push([x, z]); const wrong = (m) => { if (!this.unlike) throw new Error(m); this.unlike.push(m); };   // a trial may ask for them all
    for (const p of this.grasses(e - 5, n - 5, SQUARE, empty)) { if (!own.has(p.set)) own.set(p.set, new Set()); own.get(p.set).add(p); }
    const at = (x, z) => `${x.toFixed(2)}, ${(-z).toFixed(2)}`, tell = (names, v) => { const k = names.findIndex(([, off]) => off > 1); return k < 0 ? null : `${names[k][0]} is ${v[k]}`; };
    for (const o of [...this.meshes.values()].sort((p, q) => (q.name === 'flora-near') - (p.name === 'flora-near'))) {
      if (!/^flora-near$|^flora-head-/.test(o.name)) continue; const g = o.geometry.attributes, m = o.instanceMatrix.array, left = own.get(o.name) ?? new Set();
      for (let i = 0; i < o.count; i++) {
        const x = m[i * 16 + 12], z = m[i * 16 + 14], d = Math.hypot(x - e, z + n); if (d > near || !(g.aFlora.getX(i) > 0) || (o.name !== 'flora-near' && g.aChiRing.getX(i) >= 12)) continue;
        const theirs = [...m.slice(i * 16, i * 16 + 16), ...[0, 1, 2, 3].map((c) => g.aFlora.getComponent(i, c)), ...[0, 1, 2].map((c) => o.instanceColor.getComponent(i, c)), g.aChiFamily.getX(i), g.aChiRise.getX(i), g._confidence.getX(i)];
        // Several heads of one plant stand on one spot, so the one that agrees is looked for among all that stand there.
        let best = null, why = null; for (const p of left) {
          const M = p.matrix.elements; if (Math.abs(M[12] - x) > 2e-3 || Math.abs(M[14] - z) > 2e-3) continue; const ours = [...M, ...p.flora, ...p.colour, p.family, p.rise, p.confidence];
          // The draw has its places in 32 bits, and its ground from a tile of heights, which lies some millimetres off on a slope: 2 mm for where a plant
          // stands, 2 cm for how high (the most is told as height_off_m), a five-thousandth for the rest.
          const offs = theirs.map((v, c) => [`number ${c}`, Math.abs(v - ours[c]) / (c === 13 ? 2e-2 : c >= 12 && c <= 14 ? 2e-3 : 2e-4 * Math.max(1, Math.abs(v)))]), t = tell(offs, ours), much = Math.max(...offs.map((q) => q[1])); if (!best || much < best.much) { best = { p, much }; why = t; }
        }
        if (!best) { if (o.name !== 'flora-near' ? isOdd(x, z) : empty.some((q) => Math.hypot(q[0] - x, q[1] + z) < 2e-3)) { if (o.name === 'flora-near') { mark(x, z); seen++; } continue; } wrong(`the page draws a ${o.name} at ${at(x, z)} (to ${g.aChiRing.getX(i).toFixed(1)} m) that was not dealt to us`); continue; }
        if (why && o.name === 'flora-near' && (Math.abs(theirs[16] - best.p.flora[0]) > 1e-3 || this.differs(x, -z))) mark(x, z); else if (why && isOdd(x, z)) { /* a head of such a plant */ } else if (why) wrong(`the ${o.name} at ${at(x, z)} differs from the page's: ${why}, not ${theirs[+why.match(/\d+/)[0]]}`); else this.lift = Math.max(this.lift, Math.abs(theirs[13] - best.p.matrix.elements[13]));
        left.delete(best.p); seen++;
      }
    }
    for (const [set, left] of [...own].sort((p, q) => (q[0] === 'flora-near') - (p[0] === 'flora-near'))) for (const p of left) {
      const M = p.matrix.elements, d = Math.hypot(M[12] - e, M[14] + n); if (!(d < near)) continue;
      if (set === 'flora-near') { mark(M[12], M[14]); seen++; } else if (!isOdd(M[12], M[14])) wrong(`we were dealt a ${set} ${p.kin} at ${at(M[12], M[14])} that the page does not draw`);
    }
    this.proved += seen; this.odd += odd.length; this.edge += edges.length; if (this.odd > 5 && this.odd > 0.03 * this.proved) wrong(`the page draws something else than its deal names at ${this.odd} of ${this.proved} plants`);
    return seen;
  }

  /** Runs plants of one set through the web's shader: f(plant, its own shape, the kind of surfaces it wears) for each that is drawn. Returns how many are not. */
  shaped(set, plants, f) {
    let folded = 0; const geometry = this.meshes.get(set).geometry;
    for (let at = 0; at < plants.length; at += BATCH) {
      const some = plants.slice(at, at + BATCH), { data, verts } = this.bend(set)(geometry, some);
      some.forEach((q, i) => {
        const p = unit(data, i, verts, q); if (!Number.isFinite(p.reduce((x, y) => x + y, 0))) throw new Error(`${set}: the shader gives no shape for a plant at ${q.matrix.elements[12]}, ${-q.matrix.elements[14]}`);
        let h = 0, area = 0; for (let v = 0; v < verts; v += 3) { const k = (i * verts + v) * STRIDE; h = (h * 31 + Math.round(data[k + 11] * 1000) * 7 + Math.round(data[k + 12] * 100) * 131 + Math.floor(data[k + 13] * 4)) % 9007199254; }
        const seen = this.kinds.get(h); if (seen === undefined) { const [m2, s] = drawnAs(p, data, i, verts, q); this.kinds.set(h, s); area = m2; }
        else { const [hi, wi] = q.flora; for (let v = 0; v < p.length && area <= 1e-5; v += 9) { const ax = (p[v + 3] - p[v]) * wi, ay = (p[v + 4] - p[v + 1]) * hi, az = (p[v + 5] - p[v + 2]) * wi, bx = (p[v + 6] - p[v]) * wi, by = (p[v + 7] - p[v + 1]) * hi, bz = (p[v + 8] - p[v + 2]) * wi; area += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2; } }
        if (!(area > 1e-5)) { folded++; return; }
        f(q, p, this.kinds.get(h));
      });
    }
    return folded;
  }
}

const groupOf = (q, kind) => `${q.set}|${q.kin}|${kind}`;

/** The shared shapes of a year. `shapes` is what an earlier run told of them; `prototype` files a new one and gives its name. */
export class Shapes {
  constructor(year, { shapes = [], wear, prototype, slug }) { Object.assign(this, { year, wear, prototype, slug, list: [], by: new Map() }); for (const s of shapes) this.hold(s); }
  /** A shape is kept as the plant it was made from: the web's shader makes it again whenever a run needs it. */
  hold(s) {
    const q = { ...s, matrix: new THREE.Matrix4().fromArray(s.matrix) }, k = this.list.push(s) - 1; let made = false;
    this.year.shaped(s.set, [q], (_, p, kind) => { if (groupOf(q, kind) !== s.group) throw new Error(`${s.id} no longer comes out as ${s.group}`); made = true; const step = Math.max(1, Math.round(p.length / 72)), few = []; for (let v = 0; v < p.length; v += 3 * step) few.push(p[v], p[v + 1], p[v + 2]); if (!this.by.has(s.group)) this.by.set(s.group, []); this.by.get(s.group).push({ k, p, few: new Float32Array(few), step }); });
    if (!made) throw new Error(`${s.id} is no longer drawn`);
  }
  /** Shapes for one group, from [plant, its own shape] pairs: each next one is the plant that the shapes so far fit worst. */
  async choose(group, all) {
    const { year, wear } = this, some = all.length <= SAMPLE ? all : Array.from({ length: SAMPLE }, (_, k) => all[Math.floor(k * all.length / SAMPLE)]), set = some[0][0].set, how = set === MID ? { far: 'flora-mid-carry' } : SETS.find((s) => s.set === set) ?? {}, { tufts, cards } = year.rings, near = some.map(() => Infinity); let next = 0;
    for (let k = 0; k < Math.min(SHAPES(set), some.length); k++) {
      const [q, shape] = some[next]; let worst = -1; some.forEach(([x, p], i) => { near[i] = Math.min(near[i], fitted(p, shape, x.flora).mean); if (near[i] > worst) { worst = near[i]; next = i; } });
      // A far card has no turn of its own on the web (0); the 45 degrees in `q` are those of the eye that asks, and only the face is turned back by them.
      const own = year.bend(set)(year.meshes.get(set).geometry, [turns(set) ? { ...q, flora: [...q.flora.slice(0, 3), 0] } : q]), levels = [{ distance_m: 0, parts: partsOf(own.data, own.verts, 0, q, wear, year.bloom) }]; let gone = all.reduce((m, [x]) => Math.max(m, x.reach), 0);
      for (const [mesh, from, to] of [[how.far, ...(set === 'flora-near' ? [6.7, tufts.to_m] : set === MID ? [cards.plain_m, gone] : [20.9, 131.7])]]) { if (!mesh) continue; const r = year.bend(mesh)(year.meshes.get(mesh).geometry, [turns(set) ? { ...q, flora: [...q.flora.slice(0, 3), 0] } : q]), parts = partsOf(r.data, r.verts, 0, q, wear, year.bloom); if (parts.length) { levels.push({ distance_m: from, parts }); gone = to; } }
      gone = Math.round(gone * 10) / 10; const band = year.reach.findIndex((r) => r >= gone); if (band < 0) throw new Error(`${group} is drawn to ${gone} m, past the last band`);
      // It turns its face to the visitor, and its light with it: a normal beside the face would be lit from the wrong side.
      if (turns(set)) for (const { d } of levels.flatMap((l) => l.parts)) for (let v = 0; v < d.N.length; v += 3) if (Math.abs(d.N[v]) > 0.02 || !(d.N[v + 2] > 0)) throw new Error(`a card's light does not face the way it does: ${[...d.N.slice(v, v + 3)].map((x) => x.toFixed(2))}`);
      const id = await this.prototype(`flora ${this.slug(set.replace('flora-', ''))}${q.kin ? ` ${q.kin}` : ''}`, levels, gone);
      this.hold({ id, group, band, gone_m: gone, set, kin: q.kin, clear_m: year.clears(set, q.kin), fades_m: set === FAR ? [FAR_FADE_M, FAR_FADE_M] : set === MID ? [cards.over_m, 0] : null, ends_m: set === 'flora-near' ? [tufts.to_m, tufts.over_m] : null, matrix: q.matrix.toArray(), flora: q.flora, colour: q.colour, family: q.family, rise: q.rise, confidence: q.confidence }); if (worst < 0.003) break;
    }
  }
}

/** Step one: shapes from plants all over the year. One square in eight of the grasses, one in sixteen of the rest. */
export async function sampleYear({ year, shapes, tiles, tell = () => {} }) {
  const by = new Map(), groups = new Map(), add = (p) => { if (!by.has(p.set)) by.set(p.set, []); by.get(p.set).push(p); }; let proved = 0;
  for (const [i, j] of tiles) {
    const E = i * TILE_M, N = j * TILE_M; let first = true, got = 0;
    for (let q = (i * 7 + j * 13) & 7; q < 400; q += 8) {
      const e = E + (q % 20) * SQUARE, n = N + Math.floor(q / 20) * SQUARE; if (!year.grown(e + 5, n + 5, 5)) continue; const some = year.grasses(e, n); if (some.length && first) { proved += await year.prove(e + 5, n + 5); first = false; }
      some.forEach((p, k) => { if (p.set !== 'flora-near' ? k % 3 === 0 : k % 16 === 0) add(p); }); got += some.length; await year.rest();
    }
    for (const [x, y] of [[1, 2], [5, 1], [3, 6], [6, 5]]) if (year.grown(E + (x + 0.5) * EYE, N + (y + 0.5) * EYE)) (await year.others(E + x * EYE, N + y * EYE)).forEach((p, k) => { if (k % 4 === 0) add(p); });
    tell(`${i},${j}: ${got} grasses and heads looked at`);
  }
  for (const [set, plants] of by) year.shaped(set, plants, (q, p, kind) => { const g = groupOf(q, kind); if (!groups.has(g)) groups.set(g, []); groups.get(g).push([q, p]); });
  for (const [g, all] of [...groups].sort((p, q) => (p[0] < q[0] ? -1 : 1))) await shapes.choose(g, all);
  return { proved, sampled: Object.fromEntries([...by].map(([k, v]) => [k, v.length])) };
}

/** Step two: one tile's plants as a packed file. Returns { bytes, plants: { 'set|species': n }, folded, proved, error_mm }, or null where nothing grows. */
export async function packTile({ year, shapes, i, j }) {
  const E = i * TILE_M, N = j * TILE_M, rows = [], count = {}, standing = {}, sizes = {}, folded = {}, hist = new Uint32Array(1000), strange = new Map(), wait = new Map(); let proved = 0;
  const turn = new THREE.Matrix4(), T = new THREE.Matrix4(), at = new THREE.Vector3(), way = new THREE.Quaternion(), size = new THREE.Vector3();
  const stand = (q, p, choice) => {
    let best = null, least = Infinity; for (const c of choice) { const few = new Float32Array(c.few.length); for (let v = 0, w = 0; w < few.length; v += 3 * c.step, w += 3) { few[w] = p[v]; few[w + 1] = p[v + 1]; few[w + 2] = p[v + 2]; } const m = fitted(few, c.few, q.flora).mean; if (m < least) { least = m; best = c; } }
    const f = fitted(p, best.p, q.flora); T.copy(q.matrix).multiply(turn.makeRotationY(q.flora[3] + f.turn)).decompose(at, way, size); hist[Math.min(999, Math.floor(f.mean * 1000))]++;
    rows.push({ shape: best.k, e: at.x, n: -at.z, up: at.y, turn: way.toArray(), spread: q.flora[1] * f.w, height: q.flora[0] * f.h, tint: q.colour.map((c) => c * 1.6), ring: q.ring }); const s = `${q.set}|${q.kin}`, id = shapes.list[best.k].id; count[s] = (count[s] || 0) + 1; standing[id] = (standing[id] || 0) + 1;
    const as = sizes[id] ??= [0, 0], put = rows[rows.length - 1]; as[0] += put.spread; as[1] += put.height;
  };
  const flush = (set) => {
    const list = wait.get(set); if (!list?.length) return; wait.set(set, []);
    const gone = year.shaped(set, list, (q, p, kind) => { const g = groupOf(q, kind), choice = shapes.by.get(g); if (choice) stand(q, p, choice); else { if (!strange.has(g)) strange.set(g, []); strange.get(g).push([q, p]); } });
    if (gone) folded[set] = (folded[set] || 0) + gone;
  };
  const add = (got) => { for (const p of got) { if (!wait.has(p.set)) wait.set(p.set, []); wait.get(p.set).push(p); if (wait.get(p.set).length >= BATCH) flush(p.set); } };
  for (let y = 0; y < TILE_M / SQUARE; y++) for (let x = 0; x < TILE_M / SQUARE; x++) { const e = E + x * SQUARE, n = N + y * SQUARE; if (!year.grown(e + 5, n + 5, 5)) continue; const got = year.grasses(e, n); if (got.length && !proved) proved = await year.prove(e + 5, n + 5); add(got); await year.rest(); }
  for (let y = 0; y < TILE_M / EYE; y++) for (let x = 0; x < TILE_M / EYE; x++) if (year.grown(E + (x + 0.5) * EYE, N + (y + 0.5) * EYE)) add(await year.others(E + x * EYE, N + y * EYE));
  add(await year.far(E, N)); for (const set of [...wait.keys()]) flush(set);
  // What the sample never met gets shapes of its own now, so that no plant is left out.
  for (const [g, all] of [...strange].sort((p, q) => (p[0] < q[0] ? -1 : 1))) { await shapes.choose(g, all); for (const [q, p] of all) stand(q, p, shapes.by.get(g)); }
  if (!rows.length) return null;
  const nth = (q) => { let left = q * rows.length; for (let k = 0; k < hist.length; k++) { left -= hist[k]; if (left <= 0) return k + 1; } return hist.length; };
  return { bytes: pack({ east: E, north: N, reach: year.reach, shapes: shapes.list, plants: rows }), plants: count, standing, sizes: Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, v.map((x) => Math.round(x * 1000) / 1000)])), folded, new_shapes_for: [...strange.keys()].length, proved, error_mm: { median: nth(0.5), p95: nth(0.95) } };
}

/** What plants_export.mjs talks to. `held` is what an earlier run told: { shapes, materials }. */
export async function open(a, held) {
  await hold(); const near = (() => { let m; a.flora.group.traverse((o) => { if (o.name === 'flora-near') m = o; }); return m; })(), leafy = near.material;
  if (!a.renderer.properties.get(leafy).uniforms) a.renderer.compile(near, a.camera, a.scene3d);
  const uniforms = a.renderer.properties.get(leafy).uniforms, wear = await surfaces(materialPort(a.renderer, { shaderPatched: new Set() }), uniforms, sha), year = new YearOfPlants(a, uniforms, midRings(await (await fetch('/renderers/web/js/flora.js')).text())), materials = { ...held?.materials }, filed = new Map();
  /** A shape as a prototype of the export: its name is its content, as tile_capture.js names its own. */
  const prototype = async (kind, levels, gone) => {
    const bits = []; for (const l of levels) for (const p of l.parts) bits.push(p.mat.id, p.d.P, p.d.N, p.d.UV, p.d.C, p.d.I);
    const id = `${slug(kind)}_${(await sha(JSON.stringify([levels.map((l) => l.distance_m), gone]), ...bits)).slice(0, 12)}`, mats = [...new Set(levels.flatMap((l) => l.parts.map((p) => p.mat.id)))].sort();
    for (const l of levels) for (const { mat } of l.parts) if (!materials[mat.id]) { await put(`materials/${mat.id}.glb`, await materialFile(mat)); materials[mat.id] = { vertex_colours: true, textures: mat.textures.length }; }
    await put(`prototypes/${id}.glb`, writeGlb({ meshes: levels.map((l, i) => ({ name: `${id}_L${i}`, primitives: l.parts.map((p) => ({ ...p.d, material: mats.indexOf(p.mat.id) })) })), materials: mats.map((name) => ({ name })) }));
    filed.set(id, { kind, materials: mats, levels: levels.map((l) => ({ distance_m: l.distance_m, triangles: l.parts.reduce((n, p) => n + p.d.I.length / 3, 0) })) }); return id;
  };
  const shapes = new Shapes(year, { shapes: held?.shapes ?? [], wear, prototype, slug });
  return {
    /** Where the web's ground takes the far prairie's colour and how much of it is grass (terrain.js, FAR_SWARD_FRAGMENT): its own map, and the numbers that go with it. */
    sward: async () => {
      let u = null; a.terrain.group.traverse((o) => { for (const m of [].concat(o.material ?? [])) { const v = a.renderer.properties.get(m).uniforms; if (v?.uFarSwMap?.value && v.uFarSwRamp.value.z > 0) u ??= v; } });
      if (!u) return null; const map = await materialPort(a.renderer, { shaderPatched: new Set() }).read(u.uFarSwMap.value), b = u.uFarSwBox.value, r = u.uFarSwRamp.value;
      await put('sward/far.bin', map.px.filter((_, i) => i % 4 === 3)); return { file: 'sward/far.bin', w: map.w, h: map.h, box: [b.x, b.y, 1 / b.z, 1 / b.w], start_m: r.x, full_m: r.y, streak: r.z, grain_m: r.w };
    },
    told: () => ({ shapes: shapes.list.map((s) => ({ ...s, ...filed.get(s.id) })), materials }),
    sample: async (tiles) => ({ ...await sampleYear({ year, shapes, tiles }), drawn_otherwise: year.odd, at_an_edge: year.edge }),
    async pack(i, j) { year.odd = year.edge = year.proved = 0; const t = await packTile({ year, shapes, i, j }); if (!t) return { plants: null }; await put(`plants/e${i}_n${j}.bin`, t.bytes); return { ...t, bytes: t.bytes.length, drawn_otherwise: year.odd, at_an_edge: year.edge, height_off_m: year.lift }; },
  };
}
