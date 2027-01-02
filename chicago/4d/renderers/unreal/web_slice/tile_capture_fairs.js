/**
 * tile_capture_fairs.js: how the three fair scenes (1893_downtown, 1933, 1893) are read into tiles.
 *
 * tile_capture.js reads a town whose layers each stand in a group of their own. A fair is one group,
 * `context`, and what it draws hangs on where the visitor stands, inside one mesh: an InstancedMesh is
 * packed again round the eye (fair-furnishings.js, streets-1893.js), a merged strip draws the bands near
 * the eye (reach-1933.js nearRange). So this
 *  - stands the eye all over the scene and keeps every placement it ever sees, by where it stands;
 *  - reads a strip's whole list, not the bands one eye was given, and says what an eye would have missed;
 *  - leaves people and animals out by what they are made of and shaped like, not only by name, and stops
 *    the export at a figure it does not know;
 *  - reads what moves where the held clock left it, and writes down where that is;
 *  - opens the flags of 1933 by the web's own shader: their cloth lies folded on the staff in the page.
 * Nothing is placed or shaped here by a rule of its own.
 */
import * as THREE from 'three';
import { SAYS as SAYS93, photoCorners, coatCorners, faceCorners, coatRecord } from './tile_capture_1893.js';
import { fair33Numbers, second33 } from './tile_capture_fair33.js';

/** Layers of these pages that are people. */
export const PEOPLE_LAYERS = new Set(['fair sitters', 'fair riders', 'fair crowd far (T-4430)']);

/* ------------------------------------------------------------------ who is a person */

/** What a figure is made of: the people library names every material by its part. */
const FLESH = /^(skin|eyes?|hair|brows?|lash(es)?|teeth|mouth|tongue|nails?|garment|headwear|footwear|accessory|cloth|fur|hide|mane|harness)_/i;
/** People and animals the fairs are known to draw, by the names of their meshes and groups. */
const KNOWN = [
  [/^fair-figures?:/, 'fair-figures: riders, crews and visitors posed once'],
  [/^rolling-chair-attendants:/, 'rolling-chair-attendants'],
  [/^(context:fair:)?city-traffic:(driver|passenger)/, 'city-traffic: drivers and passengers'],
  [/greyhound.*driver|fair-riders:/, 'drivers and riders'],
  [/rail:ic-drivers$/, null],   // the driving wheels of a locomotive
  [/^context:(fair|city):(visitor_board_|soldier-field|soldiers_home)/, null],   // notice boards, a stadium, a building
  [/^context:fair:wild_west_1893:camp$/, null],   // its tents, stand and pens (west-grounds-1893.js)
  [/wild[-_ ]west.*(show|herd|rider|horse|audience|people|cast)/i, 'Wild West: the show and its herd'],
  [/alligators?/i, 'alligators'],
  [/audience|spectator|sitter|crowd/i, 'audiences'],
];
/** Things of a person's size that are not one. An instanced mesh of that size with any other name stops the export. */
const THINGS = /furnishing:|rolling-(chairs|wheels|casters)|chair|bench|lamp|globe|post|sign|directions|urn|planter|tub|pail|can\b|barrel|crate|trunk|luggage|bale|sack|wheel|gate|door|turnstile|platform|coupling|rod|crosshead|glazing|glass|rail|tie|pole|fence|awning|parasol|umbrella|flag|flower|petal|plant|shrub|hedge|border|reed|rush|lily|tree|contact|ripple|wake|spray|window|porch|step|shed|chimney|vent|tank|hydrant|kiosk|table|statue|sculpture|cyclone|sled|car\b|cars\b|train|coach|boat|gondola|launch|neighbors:|south-fabric|surroundings|background|massing|edges|csl|crt/i;

/** Words for people. A name with one of these that is in neither list stops the export too. */
const WORDS = /people|person|visitor|passenger|figures?(:|-|$)|walker|attendant|crew|guard|driver|rider|folk|dancer|musician|soldier|\b(men|women|man|woman|child|children)\b/i;
/** Carved, painted or cast people: they stand still and are part of the building. */
const CARVED = /statue|sculpture|frieze|peristyle|quadriga|monument|carved|sign/i;

/** null: a thing. A string: a person or an animal, and the name it is left out by. */
export function whoIs(o) {
  const names = []; for (let p = o; p && p.type !== 'Scene'; p = p.parent) if (p.name) names.push(p.name);
  for (const [re, as] of KNOWN) if (names.some((n) => re.test(n))) return as;
  const made = [].concat(o.material ?? []).map((m) => m?.name || '');
  if (o.isSkinnedMesh && names.some((n) => /^greyhound_/.test(n))) return 'greyhound coaches: drivers and riders';
  if (o.isSkinnedMesh || made.some((n) => FLESH.test(n))) throw new Error(`a figure nobody has named: ${names.join(' < ') || 'no name'} (${o.isSkinnedMesh ? 'it has a skeleton' : `made of ${made.filter((n) => FLESH.test(n)).slice(0, 3).join(', ')}`}): name it in tile_capture_fairs.js, as a person or as a thing`);
  if (names.some((n) => CARVED.test(n))) return null;
  if (names.some((n) => WORDS.test(n))) throw new Error(`a name that speaks of people and is in no list: ${names.join(' < ')}: name it in tile_capture_fairs.js, as a person or as a thing`);
  if (o.isInstancedMesh && o.geometry?.attributes.position && !names.some((n) => THINGS.test(n))) {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const s = o.geometry.boundingBox.getSize(new THREE.Vector3()), tri = (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    if (s.y > 1.2 && s.y < 2.2 && Math.max(s.x, s.z) < 1.4 && Math.min(s.x, s.z) > 0.15 && tri > 120) throw new Error(`a crowd-like mesh nobody has named: ${names.join(' < ') || 'no name'} (${o.count} of them, ${s.y.toFixed(2)} m tall, ${tri} triangles): name it in tile_capture_fairs.js, as a person or as a thing`);
  }
  return null;
}

/* ------------------------------------------------------------------ what is dealt */

const cm = (v) => Math.round(v * 100);
/** Every placement an instanced mesh was ever seen to hold, one a spot: the same thing dealt again is the same thing. */
export class Dealt {
  constructor(o) { this.o = o; this.seen = new Map(); this.at = null; this.deals = 0; this.first = 0; this.hidden = 0; }
  look(eye = null, reach = Infinity) {
    const { o } = this, v = `${o.instanceMatrix.version}|${o.count}`; if (v === this.at) return 0;
    const whole = this.at === null; this.at = v; this.deals++;
    const m = o.instanceMatrix.array, c = o.instanceColor?.array; let fresh = 0;
    for (let i = 0; i < o.count; i++) {
      const k = i * 16, x = m[k + 12], y = m[k + 13], z = m[k + 14];
      if (!whole && eye && ((x - eye.x) ** 2 + (z - eye.z) ** 2 > reach * reach)) continue;
      // A train out of sight is drawn with no size (cable-run-1893.js).
      if (Math.abs(m[k]) + Math.abs(m[k + 1]) + Math.abs(m[k + 2]) < 1e-9) { if (whole) this.hidden++; continue; }
      const key = `${cm(x)},${cm(y)},${cm(z)},${cm(m[k])},${cm(m[k + 2])},${cm(m[k + 5])}`; if (this.seen.has(key)) continue;
      this.seen.set(key, { M: Array.from(m.subarray(k, k + 16)), tint: c ? Array.from(c.subarray(i * 3, i * 3 + 3)) : null }); fresh++;
    }
    if (whole) this.first = this.seen.size;
    return fresh;
  }
}

const rowsOf = (m, c, total) => Array.from({ length: total }, (_, i) => ({ M: Array.from(m.subarray(i * 16, i * 16 + 16)), tint: c ? Array.from(c.subarray(i * 3, i * 3 + 3)) : null }));
/** The page's own whole lists, where it keeps one: Map(mesh -> { rows, levels, in }).
 *  A ReachField packs each kind round the eye from its list `m` (reach-1933.js), a CarField deals its cars to three
 *  tiers and a far tile (edges-1933.js), and a FarSwap changes a grove's shape from afar. None of them moves
 *  with contextCity.update(): they pack as the picture is drawn, so standing about would never meet the rest. */
export function wholeLists(top) {
  const lists = new Map(), cars = [];
  top.traverse((o) => {
    if (Array.isArray(o.kinds) && o.pack) for (const { mesh, m, c, total } of o.kinds) lists.set(mesh, { rows: rowsOf(m, c, total) });
    else if (Array.isArray(o.cars) && o.tiers && o.tiles) cars.push(o);
    else if (o.mesh?.isInstancedMesh && Array.isArray(o.near) && Array.isArray(o.far)) lists.set(o.mesh, { swap: { near: o.near, far: o.far, from: o.from } });
  });
  return { lists, cars };
}

/** The part a mesh's name says it plays where the web keeps two shapes of one thing: { base, tier } with tier 0 the
 *  close shape, 1 the far one, null a name without a suffix, which is whichever its twin is not. */
export function tierOf(name) {
  const m = /^(.*):(near|front|far|distant)$/.exec(name); if (!m) return { base: name, tier: null };
  return { base: m[1], tier: m[2] === 'near' || m[2] === 'front' ? 0 : 1 };
}

/** 1933's gardens change a pot, a bed and a climber for another shape within 18 m, and a flower within 6 (fair-flowers-1933.js).
 *  Their names do not say which is which: [the far shape, its close ones]. Here each stands in its close shape alone. */
const PIECE = 'context:fair:furnishing:', GARDEN = [['planter', /^planter:clay$/], ['planter:pedestal', /^planter:bowl$/], ['urn:pedestal', /^urn:bowl$/], ['vine', /^vine:rose$/],
  ['flowerbed', /^flowerbed:soil$/], ['plants:middle', /^plants:(?!middle$)/]];
/** Stand beside every garden piece until its close shape has been dealt. `all`: every dealt mesh; `stand(x, z, y)` puts the eye
 *  there and looks. The far meshes, which are then not needed: Map(mesh -> pieces). A piece that never comes close, or comes in two shapes, stops it.
 *  `has(name)`: does the page hold such a mesh at all, dealt or not? 1933's close flowers are loaded for 1933 alone (context.js); 1893's planters have one shape. */
export function gardens(all, stand, has = () => true) {
  const done = new Map(), named = (re) => [...all()].filter(([o]) => (o.name || '').startsWith(PIECE) && re.test(o.name.slice(PIECE.length)));
  for (const [far, close] of GARDEN) {
    const [f] = named(new RegExp(`^${far}$`)); if (!f || !named(close).length) { if (f && has((n) => n.startsWith(PIECE) && close.test(n.slice(PIECE.length)))) throw new Error(`${f[0].name}: its close shape was never met`); continue; }
    const [mesh, met] = f, held = () => new Map(named(close).flatMap(([, d]) => [...d.seen])), pieces = () => new Map([...met.seen, ...held()]);
    // Beside a bed's middle its flowers are met, at first some only in the shape for 6 m and more.
    for (let before = -1; before !== held().size;) { before = held().size; for (const [k, { M: m }] of pieces()) if (!named(close).some(([, d]) => d.seen.has(k))) stand(m[12], m[14], m[13]); }
    const lost = [...pieces().keys()].filter((k) => !held().has(k)).length, n = named(close).reduce((s, [, d]) => s + d.seen.size, 0), room = mesh.instanceMatrix.count;
    if (lost || n !== held().size || n !== room) throw new Error(`${mesh.name}: ${room} pieces, ${held().size} met in a close shape, ${n - held().size} in two, ${lost} in none`);
    done.set(mesh, n);
  }
  return done;
}

/** Where the web's shader lets a piece's own colour reach only a part of it (a flower's petals: fair-flowers-1933.js; a car's
 *  body: city-traffic-1933.js), each corner says how much. An importer knows one colour a piece, so the shape is cut by that
 *  number, and each cut is placed in the piece's colour mixed as the shader mixes it: [{ mask, geometry, triangles }], the
 *  uncoloured rest first. Numbers within MIX of each other share a cut. Null: the colour reaches everything. */
const MIX = 0.08;
export function cutByMask(o) {
  const g = o.geometry, own = /:furnishing:/.test(o.name) ? g.attributes.garden : /:city-traffic:/.test(o.name) ? g.attributes.paint : null; if (!own || !o.instanceColor) return null;
  const ix = g.index?.array ?? Array.from({ length: g.attributes.position.count }, (_, i) => i), at = (i) => Math.round(own.getX(i) * 1000) / 1000, by = new Map();
  for (let t = 0; t < ix.length; t += 3) { const m = at(ix[t]); if (m !== at(ix[t + 1]) || m !== at(ix[t + 2])) throw new Error(`${o.name}: its colour ends within a triangle`); if (!by.has(m)) by.set(m, []); by.get(m).push(ix[t], ix[t + 1], ix[t + 2]); }
  const cuts = []; for (const m of [...by.keys()].sort((p, q) => p - q)) { const c = cuts[cuts.length - 1]; if (c && c.from > 0 && m - c.from <= MIX) { c.to = m; c.I.push(...by.get(m)); } else cuts.push({ from: m, to: m, I: [...by.get(m)] }); }
  return cuts.map(({ from, to, I }) => { const geometry = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) geometry.setAttribute(k, v); geometry.setIndex(I); geometry.userData = { ...g.userData }; return { mask: Math.round((from + to) * 500) / 1000, geometry, triangles: I.length / 3 }; });
}
/** The shader's mix(vec3(1.), colour, mask); none where nothing of it is left. */
export const mixed = (tint, mask) => (tint && mask ? tint.map((v) => 1 - mask + mask * v) : null);

/** A strip's whole list against what one eye beside it was given: [triangles in all, triangles met by standing beside each piece]. */
export function stripWhole(o, eyes) {
  const g = o.geometry, all = (g.index ? g.index.count : g.attributes.position.count) / 3, near = o.userData.nearRange;
  if (!near) return { all, beside: Math.min(all, g.drawRange.count / 3) };
  // The bands within reach of any of the eyes: what a reader that only stood about would have got.
  const met = new Set(); for (const [x, z] of eyes) near.bands.forEach((b, i) => { const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1); if (dx * dx + dz * dz <= near.reach * near.reach) met.add(i); });
  let n = 0; for (const i of met) n += (near.bands[i].end - near.bands[i].start) / 3;
  return { all, beside: n };
}

/* ------------------------------------------------------------------ what a surface is made by */

/** The web leaves a fair's materials without names. The shader key says which of its files finishes one:
 *  [what the key holds, the name it is exported by, that file]. More than one can finish a material. */
const RECIPES = [
  [/south-halls-1/, 'fair_hall33', 'south-halls-1933.js'],
  [/south-hospital-1933/, 'fair_hospital33', 'south-hospitals-1933.js'],
  [/south-church-1933/, 'fair_church33', 'south-churches-1933.js'],
  [/south-landmark-brick/, 'fair_brick33', 'south-landmarks-1933.js'],
  [/south-steps-/, 'fair_steps33', 'south-fabric-1933.js'],
  [/south-lawn-/, 'fair_lawn33', 'south-fabric-1933.js'],
  [/south-yard-/, 'fair_yard33', 'south-fabric-1933.js'],
  [/south-weeds-/, 'fair_weeds33', 'south-fabric-1933.js'],
  [/south-poster-/, 'fair_poster33', 'south-fabric-1933.js'],
  [/fair-finish-1893/, 'fair_coat', 'fair-materials-1893.js'],
  [/fair-photo-1893/, 'fair_photo', 'fair-photo-1893.js'],
  [/fair-(?:tread|worn|plank)-1893|shader=>\{\s*if \((?:plank|worn)\)/, 'fair_street', 'fair-paving-1893.js'],
  [/1933-finish/, 'fair_finish33', 'fair-materials-1933.js'],
  [/1933-paving/, 'fair_walk33', 'fair-walks.js'],
  [/fair-fence-4624/, 'fair_fence33', 'edges-1933.js'],
  [/surface-1933/, 'fair_surface33', 'ground-materials-1933.js'],
  [/fair-hedges-1933/, 'fair_hedge33', 'hedges-1933.js'],
  [/fair-flags-1933/, 'fair_flag33', 'fair-flags-1933.js'],
  [/context-south-1933/, 'fair_wall33', 'south-walls-1933.js'],
];
/** { name, record }: the name a fair's material goes by, and what the material itself says of its recipe. */
export function recipeOf(m, mesh = '') {
  let key = ''; try { key = String(m.customProgramCacheKey?.() ?? ''); } catch { /* a material may refuse to be asked */ }
  const by = RECIPES.filter(([re]) => re.test(key));
  if (!by.length) return { name: m.map && m.vertexColors ? 'fair_front' : 'fair_plain', record: { recipe: [], files: [] } };
  const record = { recipe: by.map(([, n]) => n), files: by.map(([, , f]) => f) };
  // finish1893's kind of paving: in the key for loose and sheet surfaces, else the walk's own name. Every street of context.js is 'path', and its walks go by a number.
  if (record.recipe.includes('fair_street')) record.paving = /fair-tread-1893:(\w+)/.exec(key)?.[1] ?? (/fair-worn-1893/.test(key) ? 'worn' : /walk:([a-z]\w*)/.exec(mesh)?.[1] ?? 'path');
  if (record.paving && /fair-joints/.test(key)) record.joints = true;      // fair-walks.js cuts bricks or slabs into it
  const mode = /fair-finish-1893-\d+:(?:atlas:)?(\w+)/.exec(key)?.[1]; if (mode) record.coat = mode;
  const bump = /fair-photo-1893-\d+:(\d)/.exec(key)?.[1]; if (bump) record.photo_relief = bump === '1';
  // 1933: a walk by its finish (the web tints and grinds each its own way), a hedge by its mass or its sprays, and what
  // applySurface1933 was given, word for word. Two surfaces alike but for that are kept apart by its mark in the name.
  const kind = /1933-paving-\d+:(\w+)/.exec(key)?.[1]; if (kind) Object.assign(record, { paving: /walk:(\w+)/.exec(mesh)?.[1] ?? (/:leif_eriksen$/.test(mesh) ? 'drive' : kind), frame: kind });
  if (record.recipe.includes('fair_finish33')) { if (!m.vertexColors) throw new Error(`${mesh}: a finish of 1933 without a colour at its corners`); if (m.map) record.sheet = true; }
  const leaf = /fair-hedges-1933-(\d)/.exec(key)?.[1]; if (leaf) record.leaf = leaf === '0' ? 'mass' : 'sprays';
  const given = /surface-1933-\d+:([^|]*)/.exec(key)?.[1].trim();
  if (given) record.surface = Object.fromEntries(given.split(/ (?=[A-Z])/).map((q) => q.split(' ')).map(([k, v]) => [k.toLowerCase(), v ? Number(v) : true]));
  const mark = given && [...given].reduce((h, q) => Math.imul(h ^ q.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(16).padStart(8, '0').slice(0, 4);
  return { name: [record.recipe.join('_').replace(/_fair_/g, '_'), (kind || record.paving === 'worn') && record.paving, record.leaf, mark, mode?.replace('FAIR_', '').toLowerCase()].filter(Boolean).join('_'), record };
}

const numbered33 = (record) => record.frame === 'road' || !!record.surface?.codes;

/** What a face is made of, for the two recipes that choose by face: the photograph's family stays the attribute
 *  aFairFamily (written as the vertex colour's alpha, value / 255), and the coat's kind goes into the second UV's x as
 *  it stands, the packed corners of a crystal strip taken apart. 0 where the web gives none, which is what its shader reads there. The rest: tile_capture_1893.js.
 *  1933 has two numbers a corner: where it lies across a road (x, -1 to 1) and the code of its ground material (y). */
export function faceKinds(g, record) {
  const n = g.attributes.position?.count; if (!n) return;
  if (record.recipe.includes('fair_photo')) { if (!g.attributes.aFairFamily) g.setAttribute('aFairFamily', new THREE.BufferAttribute(new Uint8Array(n), 1)); record.family = 'COLOR_0.a * 255: aFairFamily'; if (!record.recipe.includes('fair_coat')) { g.userData.corners = photoCorners; record.corners = SAYS93.photo; } }
  if (record.recipe.includes('fair_coat')) { if (!g.attributes.uv1) g.setAttribute('uv1', new THREE.BufferAttribute(coatCorners(g, record), 2)); record.corners = SAYS93.coat; g.userData.corners = faceCorners; g.userData.paved = record.coat === 'FAIR_STONE'; g.userData.crystal = record.coat === 'FAIR_HALL'; }
  if (!numbered33(record)) { fair33Numbers(g, record); return; }
  const { aAcross: x, aSurface33: y, uv1 } = g.attributes; if (uv1 && !g.userData.numbers33) throw new Error('a surface of 1933 with a second UV of its own: its two numbers have no place');
  if (!uv1) { const U = new Float32Array(n * 2); for (let i = 0; i < n; i++) { U[i * 2] = x ? x.getX(i) : 0; U[i * 2 + 1] = y ? y.getX(i) : 0; } g.setAttribute('uv1', new THREE.BufferAttribute(U, 2)); g.userData.numbers33 = true; }
  record.corner = 'TEXCOORD_1.x: aAcross (0 where the web gives none); TEXCOORD_1.y: aSurface33 (the layer + 2, 0 for the layer of the record)';
  fair33Numbers(g, record);
}

/** The numbers the shaders of 1933's South Side read at a corner, where web_south.py looks for them: the kind of surface
 *  as COLOR_0.a * 255, the rest in four sets of coordinates. `of(attribute)` gives a corner's own number, `u` the material's. */
const SOUTH = {
  fair_hall33: { needs: ['aHall', 'aCell'], code: (g, i) => g.aHall.getX(i), sets: (g, i) => [g.aCell.getX(i), g.aCell.getY(i), g.aHall.getY(i), g.aHall.getZ(i), g.aHall.getW(i), g.aCell.getZ(i), 0, 0],
    says: 'aCell.xy; aHall.yz; aHall.w, aCell.z; COLOR_0.a * 255: aHall.x' },
  fair_hospital33: { needs: ['aHosp', 'aWin'], asks: ['uHospBase'], code: (g, i) => g.aHosp.getX(i), sets: (g, i, u) => [g.aWin.getX(i), g.aWin.getY(i), g.aWin.getZ(i), g.aWin.getW(i), g.aHosp.getY(i), g.aHosp.getZ(i), u.uHospBase, 0],
    says: 'aWin.xy; aWin.zw; aHosp.yz; uHospBase; COLOR_0.a * 255: aHosp.x' },
  fair_church33: { needs: ['aSurf', 'aWin'], asks: ['uCourse'], code: (g, i) => g.aSurf.getZ(i), sets: (g, i, u) => [g.aSurf.getX(i), g.aSurf.getY(i), g.aWin.getX(i), g.aWin.getY(i), g.aWin.getZ(i), g.aWin.getW(i), g.aSurf.getW(i), u.uCourse],
    says: 'aSurf.xy; aWin.xy; aWin.zw; aSurf.w, uCourse; COLOR_0.a * 255: aSurf.z' },
  fair_brick33: { needs: ['aMasonry'], code: (g, i) => g.aMasonry.getX(i), sets: () => [0, 0, 0, 0, 0, 0, 0, 0], says: 'COLOR_0.a * 255: aMasonry' },
};
export function southNumbers(g, m, record) {
  const by = record.recipe.find((r) => SOUTH[r]); if (!by || g.attributes.aFairFamily) return;
  if (m.map || m.normalMap || m.roughnessMap || m.aoMap) throw new Error(`${by}: it wears a picture, whose coordinates have no place left`);
  const { needs, asks = [], code, sets, says } = SOUTH[by], A = g.attributes, n = A.position.count, lost = needs.filter((k) => !A[k]); if (lost.length) throw new Error(`${by}: its corners carry no ${lost.join(', ')}`);
  const text = { uniforms: {}, vertexShader: '', fragmentShader: '' }; m.onBeforeCompile(text); const u = Object.fromEntries(asks.map((k) => [k, text.uniforms[k]?.value])), none = asks.filter((k) => !Number.isFinite(u[k])); if (none.length) throw new Error(`${by}: its shader has no ${none.join(', ')}`);
  const S = [0, 1, 2, 3].map(() => new Float32Array(n * 2)), K = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const k = code(A, i), v = sets(A, i, u); if (!(k >= 0 && k < 32 && Number.isInteger(k)) || !v.every(Number.isFinite)) throw new Error(`${by}: corner ${i} reads ${k}, ${v}`); K[i] = k; for (let q = 0; q < 8; q++) S[q >> 1][i * 2 + (q & 1)] = v[q]; }
  ['uv', 'uv1', 'uv2', 'uv3'].forEach((k, q) => { g.setAttribute(k, new THREE.BufferAttribute(S[q], 2)); });
  g.setAttribute('aFairFamily', new THREE.BufferAttribute(K, 1)); record.numbers = `TEXCOORD_0 to 3: ${says}`;
}
/** Small pieces whose shader asks for each one's own size and place, written out one after another in the town's metres
 *  (south-fabric-1933.js: steps by the height of the flight, a poster by its board, weeds by where they stand). */
const PIECES = {
  fair_steps33: { set: (p, q, s) => [p.y * s.y, q.z < -0.1 ? 1 : 0, 0, 0], says: 'TEXCOORD_0: metres up the flight, 1 on its slope' },
  fair_poster33: { set: (p, q, s, m) => [(p.x + 0.5) * s.x, p.y * s.y, fract(fract32(m[12], 0.731, m[14], 0.377) * 0.13), s.x], says: 'TEXCOORD_0 metres on the sheet; TEXCOORD_1 its own number, its width' },
  fair_weeds33: { set: (p, q, s, m) => [p.x + p.z + 0.5, p.y, fract(fract32(m[12], 1, m[14], 1) * 0.37), 0], says: 'TEXCOORD_0 across and up the clump; TEXCOORD_1.x its own number' },
};
const fract = (v) => v - Math.floor(v), fract32 = (a, b, c, d) => Math.fround(Math.fround(a * b) + Math.fround(c * d));
export function pieceByPiece(o, rows, by) {
  const g = o.geometry, at = g.index?.array ?? Array.from({ length: g.attributes.position.count }, (_, i) => i), n = at.length, k = rows.length, { set } = PIECES[by];
  const P = new Float32Array(n * k * 3), Q = new Float32Array(n * k * 3), C = new Float32Array(n * k * 3), S = [new Float32Array(n * k * 2), new Float32Array(n * k * 2)];
  const M = new THREE.Matrix4(), N = new THREE.Matrix3(), p = new THREE.Vector3(), q = new THREE.Vector3(), s = new THREE.Vector3(), own = g.attributes.color;
  rows.forEach(({ M: m, tint }, r) => {
    s.setFromMatrixScale(M.fromArray(m)); M.premultiply(o.matrixWorld); N.getNormalMatrix(M);
    for (let j = 0; j < n; j++) { const i = r * n + j; p.fromBufferAttribute(g.attributes.position, at[j]); q.fromBufferAttribute(g.attributes.normal, at[j]);
      const v = set(p, q, s, m); S[0].set([v[0], v[1]], i * 2); S[1].set([v[2], v[3]], i * 2); for (let c = 0; c < 3; c++) C[i * 3 + c] = (own ? own.getComponent(at[j], c) : 1) * (tint ? tint[c] : 1);
      p.applyMatrix4(M).toArray(P, i * 3); q.applyMatrix3(N).normalize().toArray(Q, i * 3); }
  });
  const out = new THREE.BufferGeometry(); for (const [name, a, size] of [['position', P, 3], ['normal', Q, 3], ['color', C, 3], ['uv', S[0], 2], ['uv1', S[1], 2]]) out.setAttribute(name, new THREE.BufferAttribute(a, size));
  return out;
}

/** A parked car's shape with its paint put on: only the vertices marked `paint` take it (edges-1933.js paintByInstance). */
export function painted(g, paint, [r, q, b]) {
  if (!paint || !g.attributes.color) return g;
  const n = paint.count, c = g.attributes.color, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const w = paint.getX(i); C[i * 3] = c.getX(i) * (1 - w + w * r); C[i * 3 + 1] = c.getY(i) * (1 - w + w * q); C[i * 3 + 2] = c.getZ(i) * (1 - w + w * b); }
  const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'uv1']) if (g.attributes[k]) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); o.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return o;
}

/* ------------------------------------------------------------------ what only a shader opens */

/** How many of a shape's triangles have no area, and how many it has: a line or a point shows nothing. */
export function folded(g) {
  const p = g.attributes.position, idx = g.index?.array, total = idx ? g.index.count : p.count, s = Math.max(0, g.drawRange.start), e = Math.min(total, s + g.drawRange.count);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let flat = 0, all = 0;
  for (let t = s; t + 2 < e; t += 3) {
    const [i, j, k] = idx ? [idx[t], idx[t + 1], idx[t + 2]] : [t, t + 1, t + 2]; all++;
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j).sub(a); c.fromBufferAttribute(p, k).sub(a);
    const l = Math.max(b.lengthSq(), c.lengthSq()); if (b.cross(c).lengthSq() <= 1e-14 * l * l) flat++;
  }
  return { flat, all };
}
/** Counts cannot see a shape that its shader opens: the web and the export hold the same triangles, and one shows. */
export function refuseFolded(g, name) {
  const { flat, all } = folded(g);
  if (flat * 2 > all) throw new Error(`${name}: ${flat} of its ${all} triangles have no area, so only its shader can open it, and nothing here says how`);
}
/** The shape a mesh has on the screen: the web's own vertex shader (the material's onBeforeCompile) is run once a corner
 *  and its place and normal are read back. `held` are the clocks, which stand at a named moment so that two exports are alike. */
export function openedByShader(o, renderer, held) {
  const g = o.geometry, n = g.attributes.position.count, w = Math.min(2048, n), h = Math.ceil(n / w), slot = new Float32Array(n); for (let i = 0; i < n; i++) slot[i] = i;
  const text = { uniforms: {}, fragmentShader: '', vertexShader: `attribute float aSlot; uniform vec2 uGrid; varying vec3 vPlace, vNormalOut;
    #include <common>
    void main() {
    #include <beginnormal_vertex>
    #include <begin_vertex>
    vPlace = transformed; vNormalOut = objectNormal; gl_PointSize = 1.0;
    gl_Position = vec4((vec2(mod(aSlot, uGrid.x), floor(aSlot / uGrid.x)) + 0.5) / uGrid * 2.0 - 1.0, 0.0, 1.0); }` };
  const { vertexShader: blank } = text; o.material.onBeforeCompile(text, renderer);
  if (text.vertexShader === blank) throw new Error(`${o.name}: its shader leaves every corner where it is`);
  for (const k of Object.keys(held)) if (!text.uniforms[k]) throw new Error(`${o.name}: its shader has no clock named ${k}`);
  const m = new THREE.ShaderMaterial({ vertexShader: text.vertexShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { ...text.uniforms, ...Object.fromEntries(Object.entries(held).map(([k, value]) => [k, { value }])), uGrid: { value: new THREE.Vector2(w, h) }, uWhich: { value: 0 } },
    defines: g.attributes.instanceMatrix ? { USE_INSTANCING: '' } : {}, fragmentShader: 'uniform float uWhich; varying vec3 vPlace, vNormalOut; void main() { gl_FragColor = vec4(uWhich > 0.5 ? vNormalOut : vPlace, 1.0); }' });
  const points = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) points.setAttribute(k, v); points.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
  const dots = new THREE.Points(points, m), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); dots.frustumCulled = false; dots.matrixAutoUpdate = false; dots.matrix.copy(o.matrixWorld); scene.add(dots);
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const was = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const read = (which) => {
    m.uniforms.uWhich.value = which; renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam);
    const px = new Float32Array(w * h * 4), out = new Float32Array(n * 3); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
    for (let i = 0; i < n; i++) { if (px[i * 4 + 3] !== 1 || !Number.isFinite(px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2])) throw new Error(`${o.name}: corner ${i} did not come back from its shader`); out.set(px.subarray(i * 4, i * 4 + 3), i * 3); }
    return new THREE.BufferAttribute(out, 3);
  };
  const open = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) open.setAttribute(k, v); open.setIndex(g.index); open.setDrawRange(g.drawRange.start, g.drawRange.count);
  open.setAttribute('position', read(0)); open.setAttribute('normal', read(1));
  renderer.setRenderTarget(was); renderer.setClearColor(colour, alpha); rt.dispose(); m.dispose(); points.deleteAttribute('aSlot');
  const wind = text.uniforms.uTownWind?.value; return { open, wind: wind ? [wind.x, wind.y, wind.z, wind.w].map((v) => Math.round(v * 1e4) / 1e4) : null };
}
/** Every placement of an instanced shape written out, one after another: a shader that asks for a piece's size
 *  (context.js: a cornice of so many metres on a unit box) opens each in its own way. */
export function writtenOut(o) {
  const g = o.geometry, at = g.index?.array ?? null, n = at ? g.index.count : g.attributes.position.count, k = o.count, out = new THREE.BufferGeometry();
  const copy = (a, size, of) => { const v = new Float32Array(n * k * size); for (let i = 0; i < k; i++) for (let j = 0; j < n; j++) for (let c = 0; c < size; c++) v[(i * n + j) * size + c] = of(a, i, at ? at[j] : j, c); return new THREE.BufferAttribute(v, size); };
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, copy(a, a.itemSize, a.isInstancedBufferAttribute ? (q, i, j, c) => q.getComponent(i, c) : (q, i, j, c) => q.getComponent(j, c)));
  out.setAttribute('instanceMatrix', copy(o.instanceMatrix, 16, (q, i, j, c) => q.array[i * 16 + c]));
  if (o.instanceColor) out.setAttribute('color', copy(g.attributes.color, 3, (q, i, j, c) => (q ? q.getComponent(j, c) : 1) * o.instanceColor.getComponent(i, c)));
  return out;
}
/** A house's own seed (0 up to 1) as three whole numbers, which an engine that rounds texture positions keeps, and its unit in metres. The 1 tells a real 0 from none. */
export function houseNumbers(seed, unit) { const s = Math.floor(seed * 16777216); return [(s >> 16) + 1, (s >> 8) & 255, s & 255, unit]; }
/** Stand-in houses with the cornice the web's shader gives each by its height, as one mesh in the town's own metres,
 *  and what their painted walls are drawn from: TEXCOORD_0 metres along the wall and up it, TEXCOORD_1 half the wall's
 *  length and its height, COLOR_0.a * 255 the code kind + 4 finish + 12 (0 no wall, 1 the wall across, 2 along) + 36 on the front. */
export function standInHouses(o, renderer) {
  const g = writtenOut(o), mesh = new THREE.Mesh(g, o.material); mesh.name = o.name; mesh.matrixWorld.copy(o.matrixWorld);
  const { open } = openedByShader(mesh, renderer, {}), p = open.attributes.position, was = g.attributes.position, nm = g.attributes.normal, n = p.count;
  const M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), s = new THREE.Vector3(), uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2), uv2 = new Float32Array(n * 2), uv3 = new Float32Array(n * 2), code = new Uint8Array(n), P = new Float32Array(n * 3), Q = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    M.fromArray(g.attributes.instanceMatrix.array, i * 16); N.getNormalMatrix(M); s.setFromMatrixScale(M);
    v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(P, i * 3); v.fromBufferAttribute(nm, i).applyMatrix3(N).normalize().toArray(Q, i * 3);
    const x = Math.abs(nm.getX(i)) > 0.5, wall = g.attributes.aFacade.getX(i) > 0.5 ? (x ? 2 : 1) : 0, front = wall && (x ? nm.getX(i) > 0.5 : nm.getZ(i) < -0.5) ? 1 : 0, st = g.attributes.aStyle;
    uv.set([x ? was.getZ(i) * s.z : was.getX(i) * s.x, was.getY(i) * s.y], i * 2); uv1.set([(x ? s.z : s.x) / 2, s.y], i * 2); code[i] = st.getX(i) + 4 * st.getY(i) + 12 * wall + 36 * front;
    // Off the walls the web paints a cornice by how far down it a point lies, and a roof by its place on it (south-walls-1933.js).
    if (!wall && nm.getY(i) > 0.5) { uv.set([was.getX(i) * s.x, was.getZ(i) * s.z], i * 2); uv1.set([s.x / 2, s.z / 2], i * 2); } else if (!wall) uv[i * 2 + 1] = g.attributes.aCorn.getW(i);
    const own = houseNumbers(st.getZ(i), st.getW(i)); uv2.set([own[0], own[1]], i * 2); uv3.set([own[2], own[3]], i * 2);
  }
  // The web works out its normals on the folded shape, which has none there: they are those of the face as it opened.
  const e = new THREE.Vector3(), f = new THREE.Vector3(); for (let i = 0; i < n; i += 3) { if (Q[i * 3] || Q[i * 3 + 1] || Q[i * 3 + 2]) continue; v.fromArray(P, i * 3); e.fromArray(P, i * 3 + 3).sub(v); f.fromArray(P, i * 3 + 6).sub(v); e.cross(f).normalize(); for (let c = 0; c < 3; c++) e.toArray(Q, (i + c) * 3); }
  const out = new THREE.BufferGeometry(); for (const [k, a, size] of [['position', P, 3], ['normal', Q, 3], ['uv', uv, 2], ['uv1', uv1, 2], ['uv2', uv2, 2], ['uv3', uv3, 2], ['aFairFamily', code, 1]]) out.setAttribute(k, new THREE.BufferAttribute(a, size));
  out.setAttribute('color', g.attributes.color); g.dispose();
  const made = new THREE.Mesh(out, o.material); made.name = o.name; made.matrix.copy(o.matrixWorld); made.matrixWorld.copy(o.matrixWorld); made.matrixAutoUpdate = false; return made;
}
/** The recipes whose shader opens a shape, and the moment their clocks are held at. The wind is the day's own. */
const OPENS = { fair_flag33: { uFairPhase: 0, uGustClock: 0 } };
/** A soft shade laid on the ground: how dark it is stands in its picture's alpha, so it is see-through to Unreal too. */
export const softShade = (m) => !!(m.transparent && m.depthWrite === false && m.map && !(m.alphaTest > 0) && m.blending === THREE.NormalBlending);

/* ------------------------------------------------------------------ the layer */

const MOVES = /:train(:|$)|:wheels$|train-(coaches|trailers|motor)|rail:(alley|ic|intramural)-|ferris-wheel|captive-balloon|windmill|sky-ride|rocket|cyclone-cars|flying-turns-sleds|chrysler-test|city-traffic|greyhound|railway:(crt|ic)-(motor|trailer|train)|boat:|gondola|launch|shuttle|viking|columbus|moving-sidewalk|rolling-(chairs|wheels|casters)|ice-railway-sleds|midway:|daggett/i;
const CELL = 45;

/** `context` of a fair, with tile_capture.js's own helpers in `h`. */
export async function fairLayer(layer, top, { a, scene, port, prototype, place, readDraw, omit, notes, meshLayer, uvNeeds, keyAt, tell, drawn, day, eyes: more = [] }) {
  a.contextCity.makeNearGroups?.(); top.updateMatrixWorld(true);
  const out = { people: {}, moving: {}, strips: {}, dealt: {}, liberties: {}, places: 0, meshes: 0, recipes: {}, pairs: [], alone: [], closeOnly: {}, masked: {}, lists: {}, undrawn: {}, opened: {}, soft: [] };
  const meshes = [], ident = new THREE.Matrix4(), c = new THREE.Vector3(), box = new THREE.Box3();
  top.traverse((o) => {
    if (o.isPoints || o.isLine || o.isSprite) { omit(`${layer}: ${o.type}`); return; }
    if (!o.isMesh) return;
    const who = whoIs(o); if (who) { const r = out.people[who] ??= { meshes: 0, figures: 0 }; r.meshes++; r.figures += o.isInstancedMesh ? o.count : 1; omit(`${layer}: ${who}`); const n = drawn(o); tell.web(layer, n); tell.less(layer, `people and animals: ${who}`, n); return; }
    if (o.geometry?.attributes.position?.count) meshes.push(o);
  });
  // Every spot a thing stands at, and every spot the caller's records name.
  const spots = new Map(), spot = (x, z) => { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!spots.has(k)) spots.set(k, [x, z]); };
  for (const o of meshes) {
    if (o.isInstancedMesh || o.isBatchedMesh) { o.computeBoundingBox(); box.copy(o.boundingBox); } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
    if (box.isEmpty() || !Number.isFinite(box.min.x + box.max.x)) continue; box.applyMatrix4(o.matrixWorld).getCenter(c); spot(c.x, c.z);
  }
  for (const [e, n] of more) spot(e, -n);
  // Every cell beside one where something stands: a small thing is dealt to an eye 46 m off or nearer.
  const cells = new Set(); for (const k of spots.keys()) { const [i, j] = k.split(',').map(Number); for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) cells.add(`${i + q},${j + r}`); }
  for (const k of cells) { const [i, j] = k.split(',').map(Number); spots.set(`mid ${k}`, [(i + 0.5) * CELL, (j + 0.5) * CELL]); }
  const { lists, cars } = wholeLists(top), carMeshes = new Set(cars.flatMap((f) => [...f.tiles, ...f.tiers.flatMap((t) => [t.mesh, t.glass])]));
  const dealt = new Map(), shownOnce = new Set(), ranges = new Map(), nearest = new Map(), eye = new THREE.OrthographicCamera(-4e4, 4e4, 4e4, -4e4, -4e4, 4e4);
  const shown = (o) => { for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) return false; return true; };
  const order = [...spots].sort((p, q) => (p[0] < q[0] ? -1 : 1)).map(([, p]) => p);
  const stand = (x, z, y = a.terrain.groundHeight(x, -z)) => { eye.position.set(x, y + 1.7, z); eye.updateMatrixWorld(true); a.contextCity.update(0, eye); out.places++; };
  // Some meshes hold a close shape and a far one in two runs of triangles, and the eye chooses (gibbs-shops-1893.js,
  // vendome-hotel-1893.js, fair-directions-1933.js): the run given to the eye that stood closest is the close one.
  const chosen = meshes.filter((o) => !o.isInstancedMesh && !o.isBatchedMesh && !o.userData.nearRange && Number.isFinite(o.geometry.drawRange.count));
  const beside = new Map(chosen.map((o) => { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); return [o, o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)]; }));
  const walk = (x, z, y) => {
    stand(x, z, y);
    for (const o of chosen) { const d = beside.get(o).distanceToPoint(eye.position); if (!(nearest.get(o)?.d <= d)) nearest.set(o, { d, range: [o.geometry.drawRange.start, o.geometry.drawRange.count] }); }
    for (const o of meshes) {
      if (lists.has(o) || carMeshes.has(o)) { shownOnce.add(o); continue; }
      if (!shown(o)) continue; shownOnce.add(o);
      if (o.isInstancedMesh) { if (!dealt.has(o)) dealt.set(o, new Dealt(o)); dealt.get(o).look(eye.position, 2 * CELL); }
    }
  };
  for (const [x, z] of order) walk(x, z);
  // What came into sight may stand where nobody has stood yet: go there too, until nothing new is met.
  for (const been = new Set([...spots.keys()].map((k) => k.replace('mid ', ''))); ;) {
    const next = new Set(); for (const d of dealt.values()) for (const { M: m } of d.seen.values()) { const [i, j] = [Math.floor(m[12] / CELL), Math.floor(m[14] / CELL)]; for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) if (!been.has(`${i + q},${j + r}`)) next.add(`${i + q},${j + r}`); }
    if (!next.size) break; for (const k of [...next].sort()) { been.add(k); const [i, j] = k.split(',').map(Number); walk((i + 0.5) * CELL, (j + 0.5) * CELL); }
  }
  // A mesh not met yet may lie between two places: it is called undrawn only after the eye has stood in its middle and
  // at its four sides, and the record says where that was.
  const undrawn = new Map();
  for (const o of meshes) {
    if (shownOnce.has(o)) continue; const stood = [];
    if (o.isInstancedMesh || o.isBatchedMesh) { o.computeBoundingBox(); box.copy(o.boundingBox); } else { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
    if (!box.isEmpty() && Number.isFinite(box.min.x + box.max.x)) {
      box.applyMatrix4(o.matrixWorld).getCenter(c); const b = box.clone(), [x, z] = [c.x, c.z];
      for (const [px, pz] of [[x, z], [x, b.min.z], [x, b.max.z], [b.min.x, z], [b.max.x, z]]) { walk(px, pz); stood.push([cm(px) / 100, cm(-pz) / 100]); if (shownOnce.has(o)) break; }
    }
    if (!shownOnce.has(o)) undrawn.set(o, stood.length ? stood : null);
  }
  top.updateMatrixWorld(true);
  /* -- two shapes of one thing -- */
  // Which far shape goes with which close one: the one that takes its place when the eye stands there. How far off
  // the web changes them: asked of the web, by halving.
  const groups = new Map(), levels = new Map(), held = []; top.traverse((o) => { if (o.name) held.push(o.name); });
  const plots = gardens(() => dealt, walk, (is) => held.some(is)), second = new Set(plots.keys());
  for (const [o, n] of plots) out.closeOnly[o.name] = n;
  for (const o of dealt.keys()) { if (second.has(o)) continue; const { base, tier } = tierOf(o.name || ''); if (!groups.has(base)) groups.set(base, []); groups.get(base).push({ o, tier }); }
  const holds = (o, key) => { if (!shown(o) || !o.count) return false; const d = new Dealt(o); d.look(); return d.seen.has(key); };
  for (const g of groups.values()) {
    if (!g.some((q) => q.tier !== null)) continue;
    const far = g.filter((q) => q.tier === 1 || (q.tier === null && !g.some((r) => r.tier === 1))), close = g.filter((q) => !far.includes(q));
    for (const { o: f } of far) {
      const first = [...dealt.get(f).seen.entries()][0]; if (!first) continue;
      const [key, { M: at }] = first, [x, z] = [at[12], at[14]], from = (d) => { stand(x + 4000, z); stand(x + d, z); };
      from(0.5); const c = close.find((q) => holds(q.o, key)); if (!c) { out.alone.push(f.name); continue; }
      let lo = 0.5, hi = 1500; from(hi); if (holds(c.o, key)) { out.alone.push(f.name); continue; }
      for (let i = 0; i < 9; i++) { const d = (lo + hi) / 2; from(d); if (holds(c.o, key)) lo = d; else hi = d; }
      for (const [k, v] of dealt.get(f).seen) if (!dealt.get(c.o).seen.has(k)) dealt.get(c.o).seen.set(k, v);
      if (levels.has(c.o)) throw new Error(`${c.o.name}: two far shapes for one close one`);
      levels.set(c.o, { far: f, from: Math.round(hi) }); second.add(f); out.pairs.push([c.o.name, f.name, Math.round(hi), dealt.get(c.o).seen.size]);
    }
  }
  /* -- write them down -- */
  // A surface with no name of its own goes by its recipe, and its record says what the recipe was given.
  const made = new Map(), sort = async (m, name, shapes, o = null) => {
    if (!/^Mesh/.test(m?.type ?? '') || (m.name && !made.has(m))) return;
    const r = made.get(m) ?? recipeOf(m, name);
    if (o && r.record.recipe.includes('fair_coat')) {      // a coat asks where its piece stands: one that stands elsewhere is another material
      const more = coatRecord(r.record, o, m), said = JSON.stringify(more); if (r.coat && r.coat !== said) throw new Error(`${name}: one coat on pieces that stand in two ways`);
      if (!r.coat) { r.coat = said; Object.assign(r.record, more); if (more.frame) r.name += more.frame === 'many' ? '_many' : `_${[...JSON.stringify(more.frame)].reduce((h, q) => Math.imul(h ^ q.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(16).padStart(8, '0').slice(0, 4)}`; }
    }
    made.set(m, r); m.name = r.name;
    if (softShade(m)) { m.userData.seeThroughPicture = true; if (!out.soft.includes(name)) out.soft.push(name); }
    // The surf along the shore of 1933 drifts with the clock (lake-shore-1933.js): it is held where it starts, or no two exports are alike.
    if (/:lake_shore_1933:wash$/.test(name) && m.map) m.map.offset.set(0, -0.05);
    const ported = await port(m, m.vertexColors), { id } = ported; if (r.record.recipe.includes('fair_coat') || r.record.recipe.includes('fair_wall33') || numbered33(r.record) || second33(r.record) || r.record.recipe.some((k) => SOUTH[k] || PIECES[k])) ported.channels.add(1);
    for (const g of shapes) { faceKinds(g, r.record); southNumbers(g, m, r.record); }
    const was = out.recipes[id], now = JSON.stringify(r.record);
    if (was && JSON.stringify(was) !== now) throw new Error(`${id} is made in two ways: ${JSON.stringify(was)} and ${now} (${name})`);
    out.recipes[id] = r.record;
  };
  for (const o of meshes) if (shownOnce.has(o)) for (const m of [o.material, lists.get(o)?.swap?.near[1], lists.get(o)?.swap?.far[1]].flat()) if (m) await sort(m, o.name || '', [o.geometry], o);
  const M = new THREE.Matrix4(), plain = [], folds = new Map(), extra = [], put = (o, name) => { (out.moving[name] ??= []).push(o); };
  for (const o of meshes) {
    const name = o.name || 'mesh', list = lists.get(o);
    if (second.has(o) || carMeshes.has(o)) continue;
    if (!shownOnce.has(o)) {
      const name = o.name || `a mesh of ${o.parent?.name || 'no name'}`, why = `${name.replace(/[-\d,.]+/g, '#')} (not drawn with the eye beside it)`, n = drawn(o); omit(`${layer}: ${why}`); tell.web(layer, n); tell.less(layer, why, n);
      (out.undrawn[name] ??= []).push({ triangles: n, stood: undrawn.get(o) }); continue;
    }
    out.meshes++;
    const d = dealt.get(o);
    if (made.get(o.material)?.record.recipe.includes('fair_wall33')) {
      if (o.count !== d?.seen.size) throw new Error(`${name}: ${o.count} houses, ${d?.seen.size} met`);
      const whole = standInHouses(o, a.renderer), [n, was] = [drawn(whole), drawn(o)]; if (n !== was) throw new Error(`${name}: ${n} triangles written out of ${was}`);
      refuseFolded(whole.geometry, name); scene.add(whole); extra.push(whole); plain.push(whole); out.opened.fair_wall33 = { houses: o.count, triangles: n };
      made.get(o.material).record.numbers = 'TEXCOORD_0 metres along the wall and up it; TEXCOORD_1 half its length, its height; COLOR_0.a * 255: kind + 4 finish + 12 (1 across, 2 along) + 36 on the front; on a cornice TEXCOORD_0.y is 0 at its lip and 1 at its foot, on a roof TEXCOORD_0 is metres from its middle and TEXCOORD_1 half its size; TEXCOORD_2 and _3 its seed and unit: with s = floor(seed * 2^24), (s >> 16) + 1, (s >> 8) & 255, s & 255, and the width of one row house in metres, 0 where there is none'; continue;
    }
    const piece = made.get(o.material)?.record.recipe.find((r) => PIECES[r]);
    if (piece) {
      const rows = list?.rows ?? [...d.seen.values()], src = o.material.clone(); src.name = o.material.name; src.vertexColors = true; src.patchedBy ??= o.material.patchedBy;
      made.set(src, { name: src.name, record: { ...made.get(o.material).record, numbers: PIECES[piece].says } });
      const whole = new THREE.Mesh(pieceByPiece(o, rows, piece), src); whole.name = o.name; whole.matrixAutoUpdate = false; await sort(src, name, [whole.geometry]);
      const was = rows.length * drawn(new THREE.Mesh(o.geometry, o.material)), n = drawn(whole); if (n !== was) throw new Error(`${name}: ${n} triangles written out of ${was}`);
      refuseFolded(whole.geometry, name); scene.add(whole); extra.push(whole); plain.push(whole); out.opened[piece] = { pieces: rows.length, triangles: n }; if (list) out.lists[name] = rows.length; continue;
    }
    if (MOVES.test(name)) {
      if (d) for (const { M: m } of d.seen.values()) put([cm(m[12]) / 100, cm(-m[14]) / 100], name); else { o.geometry.computeBoundingBox(); o.geometry.boundingBox.getCenter(c).applyMatrix4(o.matrixWorld); put([cm(c.x) / 100, cm(-c.z) / 100], name); }
    }
    if (!d && !o.isInstancedMesh) {
      const s = o.isBatchedMesh ? null : stripWhole(o, order), g = o.geometry;
      if (s && (o.userData.nearRange || s.all > s.beside + 0.5)) out.strips[name] = { whole: s.all, beside: Math.round(s.beside) };
      if (o.userData.nearRange) ranges.set(g, [g.drawRange.start, g.drawRange.count]), g.setDrawRange(0, Infinity);
      else if (nearest.has(o)) ranges.set(g, [g.drawRange.start, g.drawRange.count]), g.setDrawRange(...nearest.get(o).range);
      const by = [].concat(o.material).flatMap((m) => made.get(m)?.record.recipe ?? []).find((r) => OPENS[r]);
      if (by) {
        const { open, wind } = openedByShader(o, a.renderer, OPENS[by]); folds.set(o, g); o.geometry = open;
        const r = out.opened[by] ??= { held: OPENS[by], wind, meshes: 0, triangles: 0 }; r.meshes++; r.triangles += folded(open).all;
      }
      if (!o.isBatchedMesh) refuseFolded(o.geometry, name);
      plain.push(o); continue;
    }
    if (d?.hidden) omit(`${layer}: ${name.replace(/\d+/g, '#')} (out of sight, drawn with no size)`, d.hidden);
    if (d && d.seen.size > d.first) out.dealt[name] = { one_eye: d.first, all: d.seen.size };
    const shapes = [[0, list?.swap ? list.swap.near : [o.geometry, o.material]]];
    if (list?.swap) shapes.push([list.swap.from, list.swap.far]); if (levels.has(o)) { const { far, from } = levels.get(o); shapes.push([from, [far.geometry, far.material]]); }
    const rows = list?.rows ?? (d ? [...d.seen.values()] : rowsOf(o.instanceMatrix.array, o.instanceColor?.array, o.count)); if (!rows.length) continue;
    if (list) out.lists[name] = rows.length;
    await tell.part(layer, name, async () => {
    // The web draws each of them once, in the close shape when one stands by it: the same shape alone, as three.js counts it.
    tell.web(layer, rows.length * drawn(new THREE.Mesh(...shapes[0][1]), { one: true }));
    const cuts = cutByMask(o); if (cuts && shapes.length > 1) throw new Error(`${name}: its colour reaches a part of it, and it has a far shape`);
    if (cuts) out.masked[name] = cuts.map((q) => [q.mask, q.triangles]);
    for (const cut of cuts ?? [null]) {
    const chain = [];
    for (const [distance_m, [whole, src]] of shapes) {
      const geometry = cut?.geometry ?? whole;
      if (Array.isArray(src)) throw new Error(`${name}: an instanced mesh of several materials`);
      if (!/^Mesh(Standard|Physical|Lambert|Phong|Basic|Toon)Material$/.test(src.type)) { omit(`${layer}: ${name.replace(/[-\d,.]+/g, "#")} (${src.type})`); if (!distance_m) tell.less(layer, `${name.replace(/[-\d,.]+/g, '#')}: drawn wholly in its shader (${src.type})`, rows.length * drawn(new THREE.Mesh(geometry, src), { one: true })); continue; }
      const mat = await port(src, src.vertexColors); if (out.recipes[mat.id]) faceKinds(geometry, out.recipes[mat.id]);
      refuseFolded(geometry, name);
      const part = readDraw({ geometry }, ident, src, { uv1: uvNeeds(mat), notes }); if (part) chain.push({ distance_m, parts: [{ mat, d: part }] });
    }
    if (!chain.length) return; chain[0].distance_m = 0;
    const id = await prototype(`${layer} ${name.replace(/^context:/, '').replace(/:(near|front)$/, '')}${cut?.mask ? `:tinted_${Math.round(cut.mask * 1000)}` : ''}`, chain);
    for (const { M: m, tint } of rows) place(layer, id, M.fromArray(m).premultiply(o.matrixWorld), cut ? mixed(tint, cut.mask) : tint);
    }
    });
  }
  /* -- parked cars: each paint a shape of its own, because a car's paint is not its tyres' and glass's -- */
  for (const f of cars) {
    const plainNear = f.plain?.near ?? f.tiles[0].geometry, shapes = [...f.tiers.map((t, i) => [i ? f.tiers[i - 1].reach : 0, [t.mesh, t.glass].filter(Boolean).map((q) => [q.geometry, q.material])]), [f.reach, [[plainNear, f.tiles[0].material]]]];
    const paints = new Map(); for (const car of f.cars) { const k = Array.from(car.c, (v) => v.toFixed(4)).join(); if (!paints.has(k)) paints.set(k, []); paints.get(k).push(car); }
    await tell.part(layer, f.name, async () => {
    tell.web(layer, f.cars.length * shapes[0][1].reduce((n, [g, m]) => n + drawn(new THREE.Mesh(g, m), { one: true }), 0));
    for (const list of paints.values()) {
      const chain = [], [cr, cg, cb] = list[0].c;
      for (const [distance_m, parts] of shapes) {
        const made2 = [];
        for (const [g, src] of parts) {
          const mat = await port(src, src.vertexColors), paint = g.attributes.paint; if (out.recipes[mat.id]) faceKinds(g, out.recipes[mat.id]);
          const part = readDraw({ geometry: painted(g, paint, [cr, cg, cb]) }, ident, src, { uv1: uvNeeds(mat), notes });
          if (part) made2.push({ mat, d: part });
        }
        if (made2.length) chain.push({ distance_m, parts: made2 });
      }
      const id = await prototype(`${layer} ${f.name.replace(/^context:/, '').replace(/:near$/, '')}`, chain);
      for (const car of list) place(layer, id, M.fromArray(car.m).premultiply(f.matrixWorld), null);
    }
    });
    out.lists[f.name] = f.cars.length;
  }
  // What was drawn from some spot is drawn, wherever the eye stopped last.
  const was = []; for (const o of plain) for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) { was.push(p); p.visible = true; }
  await meshLayer(layer, top, plain);
  for (const o of extra) { scene.remove(o); o.geometry.dispose(); }
  for (const p of was) p.visible = false; for (const [o, g] of folds) { o.geometry.dispose(); o.geometry = g; } for (const [g, r] of ranges) g.setDrawRange(...r);
  a.contextCity.update(0, a.camera);
  // What stands on a day it did not stand on, by the owner's leave (fair-calendar-1893.js ON_VIEW): written into the tile it stands in.
  if (/^1893-/.test(day)) {
    const { ON_VIEW } = await import('/renderers/web/js/fair-calendar-1893.js');
    for (const [id, v] of Object.entries(ON_VIEW)) if (v.liberty && day >= v.from) for (const o of meshes) if (shownOnce.has(o) && (o.name || '').includes(id)) {
      const spotsOf = dealt.has(o) ? [...dealt.get(o).seen.values()].map(({ M: m }) => [m[12], m[14]]) : (o.geometry.computeBoundingBox(), [o.geometry.boundingBox.getCenter(c).applyMatrix4(o.matrixWorld)].map((p) => [p.x, p.z]));
      for (const [x, z] of spotsOf) { const k = keyAt(x, z); (out.liberties[k] ??= {})[id] = { shown_from: v.from, ...(v.arrived ? { arrived: v.arrived } : {}), day, liberty: true, cite: v.cite, url: v.url ?? null }; }
    }
  }
  notes.fair = out;
  return out;
}
