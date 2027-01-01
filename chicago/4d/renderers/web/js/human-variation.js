// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3412: no two people alike. Every drawn person shares one hm08 body, so until this they
 * shared one face, one height and one build. This module gives each person their own, drawn
 * from a seed of their id along the axes of the shared MakeHuman delta kit
 * (assets/humans/web/hm08_variation_kit.*, written by tools/human_variation_kit.py from pinned
 * CC0 MakeHuman targets).
 *
 *   personVariation(...)  the person's values: one per axis, height, age. Pure; same id, same
 *                         person, in every year file, every LOD and every machine.
 *   applyVariation(...)   adds them to a cloned figure: the body, and its garments, hair and
 *                         eyes carried by the nearest body vertex, so clothes follow the build.
 *
 * What it changes is positions and normals in a copy of each touched attribute (same int16
 * quantisation as the file), never a texture, so a person costs about 0.3 MB at LOD0 and the
 * kit is shared. The variant geometry is cached on the source geometry, so a LOD swap back
 * reuses it, and freed with the source (disposeVariants, from humans.js).
 *
 * Scope. `full` (a person on foot) uses every axis and a height. `face` (a seated driver,
 * whose clothes, seat and reins were fitted to the engineering body) moves only the face, so
 * nothing he sits on or holds moves. A person keeps the same face in both.
 *
 * Grades. Every drawn value is reconstructed (liberty L-human-variation-3412). An age comes
 * from the person's own record where it has one. A face fitted to a picture of the person
 * (data/humans/variation/fits/) replaces the drawn face values and carries the picture's grade.
 */
import * as THREE from 'three';

export const KIT_JSON = 'hm08_variation_kit.json';

/** A deterministic PRNG of a string: FNV-1a into mulberry32. */
export function seededRandom(key) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rand) {
  const u = Math.max(rand(), 1e-12), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Parse a kit from its table of contents and binary. */
export function parseVariationKit(header, bin) {
  if (header?.format !== 'chicago4d_human_variation_kit_v1') throw new Error('human variation: unknown kit format');
  if (bin.byteLength !== header.bin_bytes) throw new Error('human variation: kit binary is the wrong size');
  const N = header.vertex_count;
  const refsQ = new Int16Array(bin, header.refs.offset, N * 3);
  const refs = new Float32Array(N * 3);
  for (let i = 0; i < refs.length; i++) refs[i] = refsQ[i] * header.ref_unit_m;
  const uvQ = new Uint16Array(bin, header.uvs.offset, N * 2);
  const uvs = new Float32Array(N * 2);
  for (let i = 0; i < uvs.length; i++) uvs[i] = uvQ[i] / 65535;
  const half = (h) => h && { count: h.count, index: new Uint16Array(bin, h.index, h.count), delta: new Int16Array(bin, h.delta, h.count * 3) };
  const axes = header.axes.map((a) => ({ ...a, pos: half(a.pos), neg: half(a.neg), options: a.options?.map(half) }));
  return { header, N, refs, uvs, axes, unit: header.delta_unit_m, uvGrid: null };
}

/** Fetch and parse the kit beside the human GLBs. Resolves null (no variation) on failure. */
export async function loadVariationKit(base, fetchImpl = fetch) {
  try {
    const jsonURL = new URL(KIT_JSON, base);
    const res = await fetchImpl(jsonURL);
    if (!res.ok) return null;
    const header = await res.json();
    const bres = await fetchImpl(new URL(header.bin, jsonURL));
    if (!bres.ok) return null;
    const kit = parseVariationKit(header, await bres.arrayBuffer());
    kit.base = jsonURL.href;   // T-3553: what a person's row names beside the kit (a skin sheet) is fetched from here
    // Owner-approved dev rollout (T-3767, T-3768). Each age group shares its crowd
    // atlas; nearby detail shares one bounded cache. Explicit off supports comparison.
    // T-3775: each library's runtime.json, the part of its review.json the walk reads
    // (tools/photo_face_runtime.mjs), so the first visit does not download the review.
    const photoMode=typeof location!=='undefined'?new URLSearchParams(location.search).get('photoFaces'):null;
    if(photoMode!=='off') {
      try {
        const url = new URL('photo_faces/pilot/runtime.json', jsonURL), r = await fetchImpl(url);
        if (r.ok) attachPhotoLibrary(kit, await r.json(), url);
      } catch { /* the ordinary library remains available if the review assets cannot load */ }
      try{
        const url=new URL('photo_faces/children/runtime.json',jsonURL),r=await fetchImpl(url);
        if(r.ok)attachChildPhotoLibrary(kit,await r.json(),url);
      }catch{/* Keep the child's existing appearance if its own source library fails. */}
      try{
        // T-4304: who on a street moves off a neighbour's face (tools/street_faces.mjs).
        const url=new URL(STREET_FACES_JSON,jsonURL),r=await fetchImpl(url);
        if(r.ok)attachStreetFaces(kit,await r.json());
      }catch{/* Without it every generic resident keeps the seeded draw, as before. */}
      const portraitsOff=typeof location!=='undefined'&&new URLSearchParams(location.search).get('personPhotos')==='off';
      if(!portraitsOff)try{
        // T-3872: the portraits' runtime.json too (photo_face_runtime.mjs); the card keeps the review.
        const url=new URL('photo_faces/historical/runtime.json',jsonURL),r=await fetchImpl(url);
        if(r.ok)attachPhotoPortraits(kit,await r.json(),url);
      }catch{/* A missing personal photograph never substitutes another person's face. */}
    }
    return kit;
  } catch { return null; }
}

/** Attach a reviewed library without rewriting residents or the generated variation kit. */
export function attachPhotoLibrary(kit, library, manifestURL) {
  if (!['chicago4d_photo_face_review_v1','chicago4d_photo_face_review_v2'].includes(library?.format)
      || !(library.review_only===true||library.review_only===false&&library.activation?.requested_by==='owner'&&library.activation?.tier==='dev')
      || !Array.isArray(library.faces) || !library.faces.length || library.faces.length > 512
      || new Set(library.faces.map(f=>f.id)).size!==library.faces.length || !library.textures?.light
      || !(library.textures.light.gpu_bytes_rgba8_mipmaps > 0)
      || library.textures.light.gpu_bytes_rgba8_mipmaps > 5_600_000
      || library.pages?.some(p => !p.textures?.full || p.textures.full.gpu_bytes_rgba8_mipmaps > 5_600_000)) return false;
  kit.photoFaces = { ...library, url: new URL(library.textures.light.file, manifestURL).href };
  return true;
}

export function attachChildPhotoLibrary(kit,library,manifestURL){
  const checked={};
  if(!attachPhotoLibrary(checked,library,manifestURL)||!library.faces.every(f=>f.population==='child'
    &&f.texture_only===true&&f.age>=2&&f.age<18&&Object.keys(f.values??{}).length===0
    &&f.base_body?.startsWith('child_')&&f.eyes?.centres_uv===null))return false;
  kit.photoChildren=checked.photoFaces;return true;
}

/** Exact person and scene bindings; a labelled stand-in remains a stand-in. */
export function attachPhotoPortraits(kit,library,manifestURL){
  const checked={};
  if(!attachPhotoLibrary(checked,library,manifestURL)
    ||library.textures.light.gpu_bytes_rgba8_mipmaps>350_000
    ||!library.faces.every(f=>f.synthetic===false&&(f.texture_only===true||f.historical?.shape_mode==='new_photo_fit')&&f.population==='person'
      &&f.historical?.person_id===f.id&&/^\d{4}$/.test(f.historical.scene)
      &&['own_portrait','labelled_stand_in'].includes(f.historical.identity_basis)
      &&(f.historical.identity_basis!=='labelled_stand_in'||f.historical.stand_in?.label?.startsWith('STAND-IN')))
    ||new Set(library.faces.map(f=>f.id)).size!==library.faces.length)return false;
  kit.photoPortraits=checked.photoFaces;return true;
}

/**
 * The library faces a person may wear, each with the weight of the seeded draw and how far it is
 * from them in age (years) and tone (doublings of light), plus the bell widths those weights use.
 * photoFaceFor draws from it; tools/street_faces.mjs reads it to widen a street (T-4304).
 */
export function photoFaceCandidates(kit, { sex, age, pool = null, visitor = false, faceOf = null, complexion = null }) {
  const child=Number.isFinite(age)&&age<18,P=child?kit?.photoChildren:kit?.photoFaces;
  if (!P || !Number.isFinite(age)) return null;
  const wears = !child && (faceOf === 'male' || faceOf === 'female') ? faceOf : sex;
  let candidates = P.faces.filter(f => (f.sex===wears||child&&sex==='either')
    &&(child?f.population==='child'&&f.age>=2&&f.age<18&&f.age>=age-4&&f.age<=age+3:f.age>=18));
  // Community belongs to the population records, never to a guess from a name
  // or a face. New fictional references declare their creation brief. Visitors
  // can choose ANY compatible face independently of NPC historical defaults.
  if (!visitor && pool) {
    const grouped=candidates.filter(f=>f.reference_pool===pool);
    if(grouped.length)candidates=grouped;
  }
  const tint = kit.header.faces?.complexions?.[complexion] ?? [1, 1, 1];
  const body = kit.header.faces?.person_tone_rgb?.[sex] ?? [.6, .3, .15];
  const target = body.reduce((sum, v, i) => sum + v * tint[i] * [0.2126, 0.7152, 0.0722][i], 0);
  const ageBell = child ? 3 : 12, toneBell = .8;
  const weighted = candidates.map(f => {
    const tone = (f.selection_tone_rgb ?? f.tone_rgb).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
    const dAge = Math.abs(f.age - age), dTone = Math.abs(Math.log2(tone / target));
    return { f, w: Math.exp(-.5*(dAge/ageBell)**2) * Math.exp(-.5*(dTone/toneBell)**2), dAge, dTone };
  });
  return { P, child, ageBell, toneBell, weighted };
}

/**
 * T-4304: whether a street's alternative `c` may replace the face `seeded` the person's own draw
 * gave them. It must already be one of their candidates (same sex or the face they chose to wear,
 * adult or child library, their reference pool), of the seeded face's own sex and pool (a child of
 * no recorded sex keeps the kind of face the draw gave), and be no further from them in age and tone than
 * the seeded face was, or than one width of the draw's own bell. So a street never hands a
 * 70-year-old a face of 25 to avoid a repeat.
 */
export function streetCompatible(c, seeded, { ageBell, toneBell }) {
  return !!c && !!seeded && c.f.sex === seeded.f.sex && (c.f.reference_pool ?? null) === (seeded.f.reference_pool ?? null)
    && c.dAge <= Math.max(ageBell, seeded.dAge) + 1e-9 && c.dTone <= Math.max(toneBell, seeded.dTone) + 1e-9;
}

/** Stable age-compatible assignment. Personal portraits and visitor-selected faces win. */
export function photoFaceFor(kit, { key, sex, age, own = false, pick = null, complexion = null, pool = null, visitor = false, faceOf = null }) {
  const child=Number.isFinite(age)&&age<18,P=child?kit?.photoChildren:kit?.photoFaces;
  if (!P || own || !Number.isFinite(age)) return null;
  if (pick) return visitor ? P.faces.find(f=>f.id===pick)??null : null;
  const C = photoFaceCandidates(kit, { sex, age, pool, visitor, faceOf, complexion });
  const weighted = C.weighted;
  if (!weighted.length) return null;
  let at = seededRandom(`photo-face-pilot:${key}`)() * weighted.reduce((sum,{w})=>sum+w,0);
  let seeded = weighted.at(-1);
  for (const c of weighted) if ((at -= c.w) <= 0) { seeded = c; break; }
  // T-4304: a stored street assignment (tools/street_faces.mjs, photo_faces/streets.json) moves a
  // generic resident off a face a neighbour within 15 m already wears, onto another compatible
  // one. Never for a visitor's own person; never outside this person's own candidates.
  const street = !visitor && P.streets?.get(key);
  if (street && street !== seeded.f.id) {
    const c = weighted.find(x => x.f.id === street);
    if (streetCompatible(c, seeded, C)) return c.f;
  }
  return seeded.f;
}

/**
 * T-4304: attach the street assignments (assets/humans/web/photo_faces/streets.json, written by
 * tools/street_faces.mjs) to the libraries they were made against. A library rebuilt since (another
 * review_sha256), or an id the library does not hold, refuses that library's table whole, and its
 * people keep their seeded draws. Returns the number of people moved.
 */
export const STREET_FACES_JSON = 'photo_faces/streets.json';
export function attachStreetFaces(kit, streets) {
  if (streets?.format !== 'chicago4d_photo_face_streets_v1' || typeof streets.libraries !== 'object') return 0;
  let n = 0;
  for (const [name, P] of [['pilot', kit?.photoFaces], ['children', kit?.photoChildren]]) {
    const L = streets.libraries[name];
    if (!P || !L || L.review_sha256 !== P.review_sha256 || typeof L.assign !== 'object') continue;
    const ids = new Set(P.faces.map(f => f.id)), map = new Map();
    let ok = true;
    for (const [key, id] of Object.entries(L.assign)) { if (!ids.has(id)) { ok = false; break; } map.set(key, id); }
    if (ok) { P.streets = map; n += map.size; }
  }
  return n;
}

/**
 * T-3553: a person's own skin sheet (their row's `skin`; tools/bake_likeness_skin.py bakes it
 * from pictures of them onto the face fitted to those pictures), with its address beside the
 * kit. human-skin.js draws it. Null for everyone without one, and for a kit read from no URL.
 */
export function likenessSkin(kit, variation) {
  const skin = variation?.skin;
  if (!skin?.map || !kit?.base) return null;
  try {
    // ...and its front picture's, where it has one (human-skin.js FRONT_VIEW).
    const front = skin.front?.map ? { ...skin.front, url: new URL(skin.front.map, kit.base).href } : undefined;
    return { ...skin, url: new URL(skin.map, kit.base).href, ...(front ? { front } : {}) };
  } catch { return null; }
}

/**
 * T-3553: the face a person with no pictures of their own takes from the library (the kit's
 * `faces`, tools/face_library.py; human-skin.js FACE_LIBRARY draws it). Ours, all of it
 * (liberty L-face-library-3553): a face of the person's own sex, and of their age's third or
 * a younger one, each third younger `younger_likelier` as likely (a young atlas under the
 * drawn lines of age is what every body wore before); never an older face than the person; a
 * child's is a young woman's, which is smooth. Among those, one whose own measured tone is
 * nearer the person's is likelier, by a bell `nearer_tone_likelier` doublings of light wide; a
 * face more than `never_darker_than` doublings darker than the person is never theirs. The
 * person's tone is the skin most bodies of their sex wear (`person_tone_rgb`: a man's or a
 * boy's the men's, everybody else's the women's) under their recorded complexion, and not the
 * skin of the body they are drawn on: a coachman drawn on the box of a carriage and at his own
 * door is one person, and the body's tone gave one of them a face for each. What a face is
 * multiplied by to meet the skin round it (`gain`) is still the body's own, or, for a person
 * who wears another body's skin on this one (`skinOf`, skinEven), that body's. The sex and the
 * age are the caller's: personVariation gives the record's, and the body's where the record
 * has none (nearly two in five of the people drawn have no sex recorded, a tenth no age), so for
 * them it is the records, which draw a person on bodies of one sex and size, that keep one
 * face on every body; tools/test_human_variation.mjs holds it over every row there is.
 * A freckled face (`light_only`) is only
 * for a person whose recorded complexion is one of `light_only_for` (fair, light, ruddy):
 * nobody of another complexion, or with none recorded, takes one, however near in tone (a
 * bar by tone alone let one onto a woman of the 1812 gathering recorded light brown). The
 * body's own skin stands in the draw as one more face
 * (null). Seeded by the person's id, so it is the same face on every visit. A pack's own
 * name for a skin is never read. Null too with no library, for a body it does not know, and
 * for `own`: a face fitted to pictures of the person keeps the skin it was fitted in.
 * `lines` is what the face keeps of the drawn age lines, by the face's own age.
 */
const LUMA = [0.2126, 0.7152, 0.0722], THIRDS = ['young', 'middle', 'old'];
export function libraryFace(kit, { key, assetId, sex, age, complexion = null, own = false, skinOf = null, pick = null, faceOf = null }) {
  const F = kit?.header?.faces, body = F?.bodies?.[assetId];
  if (!F || !body || !kit.base || own || !Array.isArray(F.faces)) return null;
  // T-3644: a face the visitor chose for their own person (visitor-person.js): `body` is the
  // body's own skin, a library id is that face; anything else is drawn as everyone's is.
  if (pick === 'body') return null;
  const chosen = typeof pick === 'string' ? F.faces.findIndex((f) => f.id === pick) : -1;
  if (chosen >= 0) return libraryEntry(kit, F, chosen, assetId, skinOf, body);
  const child = Number.isFinite(age) && age < F.ages.child_under;
  const third = !Number.isFinite(age) || age < F.ages.middle_from ? 0 : age < F.ages.old_from ? 1 : 2;
  // T-3756: the visitor's Style 3 draws its Auto face from the other body's faces (`face_of`).
  const wears = !child && (faceOf === 'male' || faceOf === 'female') ? faceOf : child || sex !== 'male' ? 'female' : 'male';
  const tint = F.complexions?.[complexion] ?? [1, 1, 1];
  // A kit made before `person_tone_rgb` falls back on the body's skin, as it then read.
  const given = F.person_tone_rgb?.[sex === 'male' ? 'male' : 'female'];
  const skin = Array.isArray(given) && given.length === 3 && given.every(Number.isFinite) ? given : body.tone_rgb;
  const tone = LUMA.reduce((a, w, k) => a + w * skin[k] * tint[k], 0);
  const bell = (d) => Math.exp(-d * d / (2 * F.nearer_tone_likelier * F.nearer_tone_likelier));
  const freckles = Array.isArray(F.light_only_for) ? F.light_only_for : [];
  // The body's own skin first, then each face that may be worn, each with its likelihood.
  // (Not for a face drawn from the other body's faces: the body's own skin would be the very
  // face Style 1 wears, T-3756.)
  const draw = wears === faceOf ? [] : [[-1, bell(Math.log2(LUMA.reduce((a, w, k) => a + w * skin[k], 0) / tone))]];
  F.faces.forEach((f, i) => {
    const younger = third - THIRDS.indexOf(f.age);
    if (f.sex !== wears || younger < 0 || younger > third) return;
    const d = Math.log2(f.tone / tone);
    if (d < -F.never_darker_than || (f.light_only && !freckles.includes(complexion))) return;
    draw.push([i, bell(d) * (F.younger_likelier ?? 0) ** younger]);
  });
  let at = seededRandom(`${F.seed}${key}`)() * draw.reduce((a, d) => a + d[1], 0), index = -1;
  for (const [i, w] of draw) { index = i; if ((at -= w) < 0) break; }
  if (index < 0) return null;
  return libraryEntry(kit, F, index, assetId, skinOf, body);
}

/** One face of the library as libraryFace hands it out. */
function libraryEntry(kit, F, index, assetId, skinOf, body) {
  try {
    return { url: new URL(F.map, kit.base).href, index, id: F.faces[index].id, cols: F.cols, size_px: F.size_px, tile_px: F.tile_px,
      gain: (skinEven(kit, assetId, skinOf) ? F.bodies[skinOf] : body).gain.slice(), lines: F.lines?.[F.faces[index].age] ?? 1 };
  } catch { return null; }
}

/**
 * T-3553: what the skin of the body a person is drawn on is multiplied by to be the skin of
 * the body they wear it from (`skin_of`, tools/human_variation_kit.py), linear RGB; null where
 * it is the same body, or either is one the library does not know. The owner, 2026-11-15, of
 * the 1904 coachmen, each drawn on the box of his carriage and at his door on a body of a
 * lighter skin: one skin on both bodies. It is the ratio of the two skins where they meet the
 * library's face (each body's `gain`), so the skin round a face is the same on both; the face
 * itself is multiplied by the gain of the body the skin is from (libraryFace), and is the same
 * face on both. human-skin.js multiplies the body's skin by it (`chiSkinEven`).
 */
export function skinEven(kit, assetId, skinOf) {
  const B = kit?.header?.faces?.bodies, from = B?.[skinOf], on = B?.[assetId];
  if (!skinOf || skinOf === assetId || !from || !on) return null;
  const even = from.gain.map((g, k) => g / on.gain[k]);
  return even.every((x) => Number.isFinite(x) && x > 0) ? even : null;
}

// T-3762: the shared body maps have a strong orange cast. Reduce that base cast
// before applying each person's existing complexion tint. Keep the body's
// luminance, and leave colour photographs/owned skin sheets at their own colour.
// This is a reconstructed display white point, not evidence of anyone's ancestry.
export const SKIN_WHITE_POINT = Object.freeze([0.60, 0.40, 0.30]);
export const SKIN_BALANCE_STRENGTH = 0.5;
export function skinColourBalance(tone) {
  if (!Array.isArray(tone) || tone.length !== 3 || !tone.every(v => Number.isFinite(v) && v > 0)) return [1, 1, 1];
  const weights = [0.2126, 0.7152, 0.0722];
  const luminance = rgb => rgb.reduce((sum, v, i) => sum + v * weights[i], 0);
  const exposure = luminance(tone) / luminance(SKIN_WHITE_POINT);
  return SKIN_WHITE_POINT.map((v, i) => 1 + SKIN_BALANCE_STRENGTH * (v * exposure / tone[i] - 1));
}

/**
 * T-3553: a smile the face moves into. A person whose front picture grins rests with their
 * mouth shut, as their other pictures show it, and their row (`skin.smile`, fitted to the front
 * picture by tools/bake_likeness_skin.py) holds how the face moves from there into the grin: a
 * move for each of the kit's vertices it reaches, in the kit's order and unit. applyVariation
 * makes it one more morph target of the body, named SMILE, beside the blink's, at the levels
 * whose faces move; human-mouth.js plays it.
 */
export const SMILE = 'chiSmile';

/** A row's smile as a field over the kit's vertices, metres; null where it does not parse. */
function smileField(kit, smile) {
  const { vertices, delta } = smile ?? {};
  if (!Array.isArray(vertices) || !Array.isArray(delta) || !vertices.length || delta.length !== vertices.length * 3) return null;
  const D = new Float32Array(kit.N * 3), u = kit.unit;
  for (let j = 0; j < vertices.length; j++) {
    const i = vertices[j];
    if (!Number.isInteger(i) || i < 0 || i >= kit.N) return null;
    for (let c = 0; c < 3; c++) D[i * 3 + c] = delta[j * 3 + c] * u;
  }
  return D;
}

/**
 * A person's values. `key` is the person id (or an instance id for someone unnamed);
 * `record` is their persons.json row (age, a fitted face), `assetId` the body they wear.
 */
export function personVariation({ kit, key, record = null, assetId = null, sceneYear = null }) {
  const rand = seededRandom(`chicago4d:human-variation:v1:${key}`);
  const asset = kit.header.assets?.[assetId] ?? { base_age_years: 35, sex: 'male' };
  const values = {}, option = {}, L = kit.header.limit ?? 0.6;
  // Every axis draws in order whatever the scope, so a person's face is the same seated or on foot.
  for (const a of kit.axes) {
    // A sex's own targets for an axis another sex already draws (T-3423) take that axis's
    // draw and consume none, so adding them moves nobody's face, build, height or age.
    // A `rest` axis is never drawn (T-3434): it takes only its body's face_bias, below.
    if (a.rest) { values[a.id] = 0; continue; }
    if (a.draw_as) continue;
    const g = gauss(rand), u = rand();
    if (a.drive) continue;
    if (a.kind === 'one_of') {
      // A body may allow only some of the options (T-3434: the women's heads are never square
      // or rectangular); the same draw picks among those, so no one else's choice moves.
      const allow = asset.one_of_allow?.[a.id];
      option[a.id] = allow ? allow[Math.min(allow.length - 1, Math.floor(u * allow.length))] : Math.min(a.options.length - 1, Math.floor(u * a.options.length));
      values[a.id] = clip(Math.abs(g) * a.spread, 0, L);
    }
    else if (a.kind === 'positive') values[a.id] = clip(Math.abs(g) * a.spread, 0, L);
    else values[a.id] = clip(g * a.spread, -L, L);
  }
  // A body may damp the seeded face (T-3434: a woman's draw at full spread can land a long,
  // square, heavy-chinned face that reads as a man's): its face axes and head outline only.
  const damp = asset.face_draw_scale;
  if (damp != null) for (const a of kit.axes) if ((a.scope === 'face' || a.id === 'head_shape') && !a.drive && !a.draw_as && a.id in values) values[a.id] *= damp;
  // T-3550: keep approved juvenile body proportions; adult build targets need not
  // reshape these bodies. Face variation and person-specific stature remain separate.
  if (asset.body_draw_scale != null) for (const a of kit.axes) {
    if (a.scope === 'full' && a.id !== 'head_shape' && !a.drive && !a.draw_as && a.id in values) values[a.id] = asset.body_draw_scale === 0 ? 0 : values[a.id] * asset.body_draw_scale;
  }
  for (const a of kit.axes) if (a.draw_as && !a.drive && a.draw_as in values) values[a.id] = values[a.draw_as];
  // The body's own lean (T-3434: the women's bodies toward MakeHuman's feminine face and a
  // resting mouth), added to the draw; a fitted face below still overrides it.
  for (const [k, v] of Object.entries(asset.face_bias ?? {})) {
    values[k] = clip((values[k] ?? 0) + v, -L, L);
    for (const a of kit.axes) if (a.draw_as === k && !a.drive) values[a.id] = values[k];
  }
  const hs = kit.header.height;
  let height = 1 + clip(gauss(rand) * hs.spread, -hs.limit, hs.limit);
  // A child's body (T-3465, `age_drive: false`) is already its age: the kit's age model runs
  // young (25) to old (90), so it neither ages the body nor draws an adult's default band.
  const childBody = asset.age_drive === false;
  const ageBand = record?.age?.band ?? (childBody ? [asset.base_age_years ?? 8, asset.base_age_years ?? 8] : kit.header.age.default_band_years);
  const ageDraw = rand();
  // A stand-in likeness may be drawn at the age its portrait shows (T-3553, `looks.drawn_age`):
  // the record keeps the person's own age; the body, face and skin take the drawn one.
  const drawnAge = record?.looks?.drawn_age?.years;
  const age = Number.isFinite(drawnAge) ? drawnAge : Number.isFinite(record?.age?.years) ? record.age.years : ageBand[0] + ageDraw * (ageBand[1] - ageBand[0]);
  const base = asset.base_age_years ?? 35;
  for (const a of kit.axes) {
    if (a.drive !== 'age') continue;
    if (childBody) { values[a.id] = 0; continue; }
    // MakeHuman ages its targets between 25 and 90; the face pair is a -1..1 slider over that span.
    values[a.id] = a.kind === 'age_macro' ? clip((age - base) * kit.header.age.per_year, -0.5, 1)
      : clip(age >= base ? (age - base) / (90 - base) : (age - base) / (base - 25), -0.5, 1);
  }
  // T-3491: a stature the person's looks give (the period's spread, or his own measure) in
  // place of the seeded one, and the build they name (Grummo's "tall, well-built").
  const looks = record?.looks;
  // A body may take a wider stature (T-3465: one child body stands for ages five to fourteen).
  const [hLo, hHi] = asset.height_clip ?? [0.88, 1.12];
  if (Number.isFinite(looks?.height_scale)) height = clip(looks.height_scale, hLo, hHi);
  // T-3553: and a paunch, a neck's width and a double chin where a portrait shows them; each
  // sex's twin of an axis (weight_female, T-3423) takes the same value.
  for (const k of ['weight', 'muscle', 'belly', 'neck_width', 'double_chin']) {
    if (!Number.isFinite(looks?.build?.[k]) || !(k in values)) continue;
    values[k] = clip(looks.build[k], kit.axes.find((a) => a.id === k)?.kind === 'positive' ? 0 : -L, L);
    for (const a of kit.axes) if (a.draw_as === k && !a.drive) values[a.id] = values[k];
  }
  const face = record?.face;
  const photoTemplate = /^[a-f0-9]{64}$/.test(record?.photo_template ?? '') ? record.photo_template : null;
  if (photoTemplate) {
    // The offline fitter starts on the calibration body's bias and adds these
    // five priors; it does not seed a new neck/build for each preview identity.
    // Preserve that composition when the same file wears another period outfit.
    const calibration = kit.header.assets?.[record.skin_of] ?? {};
    for (const k of ['weight', 'muscle', 'belly', 'neck_width', 'double_chin']) {
      if (!(k in values)) continue;
      const prior = Number.isFinite(looks?.build?.[k]) ? looks.build[k] : 0;
      values[k] = clip(calibration.face_bias?.[k] ?? 0, -L, L) + clip(prior, -L, L);
      for (const a of kit.axes) if (a.draw_as === k && !a.drive) values[a.id] = values[k];
    }
    // Carriage is a posture draw, absent from the fitted rest head. Animation
    // still supplies pose; a different preview ID must not refit the lower head.
    if ('carriage' in values) values.carriage = 0;
  }
  if (face?.values) {
    for (const [k, v] of Object.entries(face.values)) {
      if (k === 'height') height = v;
      else if (k.endsWith('.option')) option[k.slice(0, -7)] = v;
      else values[k] = v;
    }
  }
  const portrait=!childBody&&age>=18&&!record?.skin&&!record?.looks?.face_pick?kit.photoPortraits?.faces.find(f=>
    f.id===key&&f.historical.scene===String(sceneYear??record?.scene)&&f.sex===(record?.sex??asset.sex??'male')):null;
  const photoQuery = { key, sex: record?.sex ?? asset.sex ?? 'male', age: childBody||age<18?age:record?.age?age:35,
    own: !!face?.values || !!record?.skin, pick: record?.looks?.face_pick, complexion: record?.looks?.complexion?.drawn,
    pool:record?.photo_pool??null,visitor:!!record?.visitor,faceOf:record?.looks?.face_of??null };
  const photo = portrait??photoFaceFor(kit, photoQuery);
  if (photo&&!photo.texture_only) for (const [k,v] of Object.entries(photo.values)) {
    if (k.endsWith('.option')) option[k.slice(0,-7)] = v;
    else values[k] = v;
  }
  const photoBody = kit.header.faces?.bodies?.[record?.skin_of ?? assetId] ?? kit.header.faces?.bodies?.[assetId];
  const referenceBody = kit.header.faces?.bodies?.[photo?.base_body];
  const actualBody = kit.header.faces?.bodies?.[assetId];
  const ownSkin = !!(face?.values && record?.skin);
  const colourPhoto = !!(photo && !photo.historical?.monochrome && photo.body_gain);
  const balance = ownSkin || colourPhoto ? [1, 1, 1] : skinColourBalance(photoBody?.tone_rgb);
  const photoRegistry=portrait?kit.photoPortraits:photo?.population==='child'?kit.photoChildren:kit?.photoFaces;
  const page = photo && photoRegistry.pages?.[photo.page];
  const photoLib = photo && photoBody ? {
    url: photoRegistry.url, index: photo.index, id: photo.id, cols: photoRegistry.cols,
    size_px: photoRegistry.size_px, tile_px: photoRegistry.tile_px, padding_px: photoRegistry.padding_px,
    ...(photoRegistry.face_mask ? { mask: photoRegistry.face_mask } : {}),
    gain: colourPhoto?[1,1,1]:photo.body_gain&&referenceBody
      ?photo.body_gain.map((v,i)=>photoBody.gain[i]/referenceBody.gain[i]/v)
      :photoBody.tone_rgb.map((v,i)=>v / Math.max(.001,photo.tone_rgb[i])),
    lines: portrait?Math.min(1,Math.max(0,age-photo.age)/Math.max(1,age-28)):0,
    ...(page ? { detail: { url: new URL(page.textures.full.file, photoRegistry.url).href,
      bytes: page.textures.full.gpu_bytes_rgba8_mipmaps, index: photo.page_index,
      cols: page.cols, size_px: page.size_px, tile_px: photoRegistry.tile_px, padding_px: photoRegistry.padding_px } } : {}),
  } : null;
  const library = photoLib ?? libraryFace(kit, { key, assetId, sex: record?.sex ?? asset.sex ?? 'male', age, complexion: record?.looks?.complexion?.drawn ?? null, own: !!face?.values, skinOf: record?.skin_of ?? null, pick: record?.looks?.face_pick ?? null, faceOf: record?.looks?.face_of ?? null });
  // Carry a colour reference to the WHOLE skin. Repainting a photograph to the
  // stock orange body, then applying its complexion again, lost the source and
  // left the face looking pasted on. Correct the reference/actual body ratio too
  // (a coachman may wear the same face seated and on foot).
  const even = colourPhoto ? photo.body_gain.map((v,i)=>v*(referenceBody?.gain[i]??1)/(actualBody?.gain[i]??1))
    : ownSkin ? (photoTemplate ? skinEven(kit, assetId, record?.skin_of ?? null) : null) : skinEven(kit, assetId, record?.skin_of ?? null);
  const balancedEven = (even ?? [1, 1, 1]).map((v, i) => v * balance[i]);
  // Imported appearances have their own immutable revision. Keep the deterministic
  // draw above on the original identity; never reuse an older uploaded head's fit.
  return { key: photoTemplate ? `${key}|photo:${photoTemplate}:${record.photo_template_tier ?? 'light'}` : key,
    photoTemplate, assetId, sex: record?.sex ?? asset.sex ?? 'male', age, height, values, option,
    // T-4304: what the generic draw was asked (tools/street_faces.mjs reads it); null for a portrait.
    photoQuery: portrait ? null : photoQuery,
    photoFace: photoLib ? { ...photo, customize_colour:!!record?.visitor } : null,
    trace: face?.trace ?? null, grade: face?.grade ?? 'reconstructed', sceneYear,
    // T-3553: a standing collar worn lower on the neck than the body's own (`dress.collar`).
    collar: record?.dress?.collar ?? null,
    // T-3553: their own skin sheet, baked on this fitted face (likenessSkin).
    skin: face?.values && record?.skin ? record.skin : null,
    // ...or, with no fitted face, a face from the library (libraryFace): by the record's sex
    // and age, and the body's where the record has none; nothing of the body's skin.
    lib: library ? { ...library, gain: library.gain.map((v, i) => v * balance[i]) } : null,
    // ...and, for a person drawn on bodies of more than one skin, this body's skin brought to
    // the one they wear on all of them (skinEven).
    even: balancedEven.some(v => v !== 1) ? balancedEven : null };
}

/** The axes a scope may use. */
const inScope = (a, scope, sex) => (scope === 'full' || a.scope === 'face') && (!a.sex || a.sex === sex);

/** One dense Float32 delta field over the kit's reference vertices, metres. */
export function denseDelta(kit, variation, scope = 'full') {
  const D = new Float32Array(kit.N * 3), u = kit.unit;
  const add = (h, w) => {
    if (!h || !w) return;
    for (let j = 0; j < h.count; j++) {
      const i = h.index[j] * 3, k = j * 3;
      D[i] += w * h.delta[k] * u; D[i + 1] += w * h.delta[k + 1] * u; D[i + 2] += w * h.delta[k + 2] * u;
    }
  };
  for (const a of kit.axes) {
    if (!inScope(a, scope, variation.sex)) continue;
    const v = variation.values[a.id] ?? 0;
    if (!v) continue;
    if (a.kind === 'one_of') add(a.options[variation.option[a.id] ?? 0], v);
    else if (v > 0 || !a.neg) add(a.pos, v);
    else add(a.neg, -v);
  }
  // T-3553: a face traced onto its portrait beyond the axes (tools/trace_portrait_face.py), in
  // the kit's vertex order and delta unit, on every scope (it is the face).
  const t = variation.trace;
  if (t?.vertices?.length) add({ count: t.vertices.length, index: t.vertices, delta: t.delta }, 1);
  // The kit's engineering T-pose has elbows at |x| = .413 m and wrists at .649 m
  // (hm08 prepared.json). These reference coordinates are independent of the wearer.
  // A build target shifts an entire hand by up to several centimetres, but the
  // finger hinges stay fixed. Fade the shared skin and garment field down the
  // forearm, retaining each rig's own wrist, fingers and cuff fit at every LOD.
  if (scope === 'full') {
    for (let i = 0; i < D.length; i += 3) {
      const x = Math.abs(kit.refs[i]);
      if (x <= .44) continue;
      if (x >= .62) { D[i] = D[i + 1] = D[i + 2] = 0; continue; }
      const t = (.62 - x) / .18, w = t * t * (3 - 2 * t);
      D[i] *= w; D[i + 1] *= w; D[i + 2] *= w;
    }
  }
  return D;
}

/**
 * Cell coordinates to one number (T-3439): a cell is at most 32,767 cells from the origin on
 * any axis, which at the 1 cm and 3 cm cells used here is hundreds of metres. A string key
 * (`c.join(',')`) cost a garment's first fit seconds of the main thread.
 */
const KEY_SPAN = 65536, KEY_MID = 32768;
function cellKey(c) {
  let k = 0;
  for (let d = 0; d < c.length; d++) k = k * KEY_SPAN + (c[d] + KEY_MID);
  return k;
}

/** A uniform hash grid over `dim`-dimensional points, for nearest-point queries. */
export function pointGrid(points, dim, cell) {
  const map = new Map(), n = points.length / dim;
  const c = new Array(dim);
  for (let i = 0; i < n; i++) {
    for (let d = 0; d < dim; d++) c[d] = Math.floor(points[i * dim + d] / cell);
    const k = cellKey(c); let list = map.get(k); if (!list) map.set(k, (list = [])); list.push(i);
  }
  const grid = { points, dim, cell, map, key: cellKey };
  if (dim !== 3) return grid;
  // The sparse form of the surface index. Each link is a vertex number plus one, zero ends the list.
  grid.next = new Uint32Array(n);
  for (const list of map.values()) for (let i = 1; i < list.length; i++) grid.next[list[i - 1]] = list[i] + 1;
  grid.first = (x, y, z) => {
    const list = grid.map.get(((x + KEY_MID) * KEY_SPAN + y + KEY_MID) * KEY_SPAN + z + KEY_MID);
    return list ? list[0] : -1;
  };
  return grid;
}

/**
 * Index of the nearest grid point to each query point (the search widens until it finds one).
 *
 * T-3439: the shells are walked in the same order as ever (the cube of each ring in
 * lexicographic order, only its surface read; strictly nearer wins, so ties go to the first
 * seen), with numeric keys and no allocation per cell. It used to build a key string and two
 * arrays for every cell of the cube, surface or not: 2.2 of a 1904 cook's 3.7 s first fit.
 */
export function nearest(grid, query) {
  if (!grid.map && grid.first) return nearestBounded(grid, query);
  const { points, dim, cell, map } = grid, n = query.length / dim;
  const out = new Uint32Array(n), c = new Array(dim), o = new Array(dim);
  let p = 0, best = -1, bd = Infinity;
  const read = (k) => {
    const list = map.get(k);
    if (!list) return;
    for (let li = 0; li < list.length; li++) {
      const v = list[li];
      let s = 0; for (let e = 0; e < dim; e++) { const z = points[v * dim + e] - query[p * dim + e]; s += z * z; }
      if (s < bd) { bd = s; best = v; }
    }
  };
  // The cube of side 2 ring + 1 about cell c, lexicographic, reading only the cells on its surface.
  const shell = (ring) => {
    if (dim === 2) {
      for (let x = -ring; x <= ring; x++) {
        const edge = x === -ring || x === ring, kx = (c[0] + x + KEY_MID) * KEY_SPAN;
        for (let y = -ring; y <= ring; y++) {
          if (!edge && y !== -ring && y !== ring) continue;
          read(kx + (c[1] + y + KEY_MID));
        }
      }
      return;
    }
    if (dim === 3) {
      for (let x = -ring; x <= ring; x++) {
        const ex = x === -ring || x === ring, kx = (c[0] + x + KEY_MID) * KEY_SPAN;
        for (let y = -ring; y <= ring; y++) {
          const exy = ex || y === -ring || y === ring, kxy = (kx + (c[1] + y + KEY_MID)) * KEY_SPAN;
          if (exy) { for (let z = -ring; z <= ring; z++) read(kxy + (c[2] + z + KEY_MID)); }
          else { read(kxy + (c[2] - ring + KEY_MID)); if (ring) read(kxy + (c[2] + ring + KEY_MID)); }
        }
      }
      return;
    }
    const visit = (d) => {
      if (d === dim) {
        let m = 0; for (let e = 0; e < dim; e++) m = Math.max(m, Math.abs(o[e]));
        if (m !== ring) return;
        for (let e = 0; e < dim; e++) o[e] += c[e];
        read(cellKey(o));
        for (let e = 0; e < dim; e++) o[e] -= c[e];
        return;
      }
      for (let x = -ring; x <= ring; x++) { o[d] = x; visit(d + 1); }
    };
    visit(0);
  };
  for (p = 0; p < n; p++) {
    for (let d = 0; d < dim; d++) c[d] = Math.floor(query[p * dim + d] / cell);
    best = -1; bd = Infinity;
    for (let ring = 0; ring <= 6 && (best < 0 || (ring - 1) * cell <= Math.sqrt(bd)); ring++) shell(ring);
    if (best < 0) {
      // Nothing within six cells: look at every point (rare, and never in a loop of shells).
      for (let v = 0; v < points.length / dim; v++) {
        let s = 0; for (let e = 0; e < dim; e++) { const z = points[v * dim + e] - query[p * dim + e]; s += z * z; }
        if (s < bd) { bd = s; best = v; }
      }
    }
    out[p] = best < 0 ? 0 : best;
  }
  return out;
}

/** T-4325: a body has a small bounding box. Directly address its 3 cm cells instead
 * of hashing every empty cell between a skirt and the legs. Link vertices backwards
 * so reading a cell still sees the source order (seam ties and summing the weights).
 * Cap the table at 150k cells and use the sparse index for larger extents. */
export function surfaceGrid(points, cell = 0.03) {
  const n = points.length / 3;
  let xmin = Infinity, ymin = Infinity, zmin = Infinity, xmax = -Infinity, ymax = -Infinity, zmax = -Infinity;
  for (let i = 0; i < points.length; i += 3) {
    const x = Math.floor(points[i] / cell), y = Math.floor(points[i + 1] / cell), z = Math.floor(points[i + 2] / cell);
    xmin = Math.min(xmin, x); ymin = Math.min(ymin, y); zmin = Math.min(zmin, z);
    xmax = Math.max(xmax, x); ymax = Math.max(ymax, y); zmax = Math.max(zmax, z);
  }
  const ny = ymax - ymin + 1, nz = zmax - zmin + 1, size = (xmax - xmin + 1) * ny * nz;
  if (!n || size > 150000 || !Number.isFinite(size)) return pointGrid(points, 3, cell);
  // One occupancy word per (x,y) column skips the empty cells between a
  // skirt and the legs. Deeper surfaces and sparse grids still visit all z.
  const masks = nz <= 32 ? new Uint32Array((xmax - xmin + 1) * ny) : null;
  const Index = n < KEY_SPAN ? Uint16Array : Uint32Array, head = new Index(size), next = new Index(n);
  for (let v = n - 1; v >= 0; v--) {
    const x = Math.floor(points[3 * v] / cell), y = Math.floor(points[3 * v + 1] / cell), z = Math.floor(points[3 * v + 2] / cell);
    const row = (x - xmin) * ny + y - ymin;
    const k = row * nz + z - zmin;
    if (masks) masks[row] |= 1 << (z - zmin);
    next[v] = head[k]; head[k] = v + 1;
  }
  return { points, dim: 3, cell, xmin, ymin, zmin, xmax, ymax, zmax, next, head, ny, nz, masks,
    first(x, y, z) { return head[((x - xmin) * ny + y - ymin) * nz + z - zmin] - 1; } };
}

// Columns are at most 32 cells with masks, or only the requested interval
// (at most 13 cells) without them. Take the lowest set bit first so cells
// feed the tie break and cloth weights in the original x, y, z order.
function depthMask(first, last, origin) {
  if (first > last) return 0;
  return (-1 << (first - origin)) & (0xffffffff >>> (31 - (last - origin)));
}

function nearestOutside(grid, qx, qy, qz, limit, gap2) {
  // T-4325. A wide skirt can miss the six shells entirely. The
  // fallback must search the whole body and break ties by original
  // vertex id. Prune only columns wholly beyond a known point.
  const { xmin, xmax, ymin, ymax, zmin, ny, nz, next, masks, points, head } = grid;
  let best = -1, bd = Infinity;
  limit += limit * 1e-6 + 1e-12;
  for (let i = xmin; i <= xmax; i++) {
    const dx = gap2(i, qx);
    if (dx > limit) continue;
    for (let j = ymin; j <= ymax; j++) {
      const row = (i - xmin) * ny + j - ymin;
      let bits = masks[row];
      if (!bits) continue;
      const dxy = dx + gap2(j, qy);
      if (dxy > limit) continue;
      for (; bits; bits &= bits - 1) {
        const k = 31 - Math.clz32(bits & -bits);
        if (dxy + gap2(zmin + k, qz) > limit) continue;
        for (let v = head[row * nz + k] - 1; v >= 0; v = next[v] - 1) {
          const x = points[v * 3] - qx, y = points[v * 3 + 1] - qy, z = points[v * 3 + 2] - qz;
          const s = x * x + y * y + z * z;
          if (s < bd || (s === bd && v < best)) {
            best = v; bd = s;
            limit = s + s * 1e-6 + 1e-12;
          }
        }
      }
    }
  }
  return best;
}

/** T-3572, T-4325: nearest in three dimensions. A known point (the previous query's
 * winner or a bound supplied by the fit) inside five cells bounds this search too.
 * Visit the cube in xyz order just once. For equal distances the earlier shell
 * wins, then the first encountered cell and its first vertex, just as in nearest.
 * Keep nearest's six-cell cutoff and input-order tie break on a miss. */
export function nearestBounded(grid, query, bound2) {
  if (grid.dim !== 3) return nearest(grid, query);
  const { points, cell, next, head, ny, nz, masks, xmin = -Infinity, ymin = -Infinity, zmin = -Infinity,
    xmax = Infinity, ymax = Infinity, zmax = Infinity } = grid;
  const n = query.length / 3, out = new Uint32Array(n), reach2 = (5 * cell) ** 2;
  const gap2 = (index, q) => { const lo = index * cell, hi = lo + cell, d = q < lo ? lo - q : q > hi ? q - hi : 0; return d * d; };
  let last = 0;
  for (let p = 0; p < n; p++) {
    const qx = query[p * 3], qy = query[p * 3 + 1], qz = query[p * 3 + 2];
    const cx = Math.floor(qx / cell), cy = Math.floor(qy / cell), cz = Math.floor(qz / cell);
    const b = bound2?.[p] ?? Infinity;
    const lx = points[3 * last] - qx, ly = points[3 * last + 1] - qy, lz = points[3 * last + 2] - qz;
    const bound = Math.min(b, lx * lx + ly * ly + lz * lz);
    let limit = bound < reach2 ? bound + bound * 1e-6 + 1e-12 : Infinity;
    let best = -1, bd = Infinity, bestRing = Infinity;
    const r = Math.min(6, 1 + Math.floor(Math.sqrt(limit) / cell));
    const z0 = Math.max(zmin, cz - r), z1 = Math.min(zmax, cz + r);
    const origin = masks ? zmin : z0, range = depthMask(z0, z1, origin);
    for (let i = Math.max(xmin, cx - r), u = Math.min(xmax, cx + r); i <= u; i++) {
      const dx = gap2(i, qx);
      if (dx > limit) continue;
      for (let j = Math.max(ymin, cy - r), w = Math.min(ymax, cy + r); j <= w; j++) {
        const row = head ? (i - xmin) * ny + j - ymin : 0;
        let bits = masks ? masks[row] & range : range;
        if (!bits) continue;
        const dxy = dx + gap2(j, qy);
        if (dxy > limit) continue;
        for (; bits; bits &= bits - 1) {
          const k = origin + 31 - Math.clz32(bits & -bits);
          if (dxy + gap2(k, qz) > limit) continue;
          for (let v = head ? head[row * nz + k - zmin] - 1 : grid.first(i, j, k); v >= 0; v = next[v] - 1) {
            const x = points[v * 3] - qx, y = points[v * 3 + 1] - qy, z = points[v * 3 + 2] - qz;
            const s = x * x + y * y + z * z;
            if (s > bd) continue;
            const ring = Math.max(Math.abs(i - cx), Math.abs(j - cy), Math.abs(k - cz));
            if (s < bd || ring < bestRing) {
              bd = s; best = v; bestRing = ring; limit = Math.min(limit, s + s * 1e-6 + 1e-12);
            }
          }
        }
      }
    }
    // Walking the occupied cells pays off on body meshes. On small
    // inputs (or a large sparse box) the ordinary linear scan is enough.
    if (best < 0 && masks && points.length >= 3 * 256) {
      best = nearestOutside(grid, qx, qy, qz, lx * lx + ly * ly + lz * lz, gap2);
    } else if (best < 0) {
      for (let v = 0; v < points.length / 3; v++) {
        const x = points[v * 3] - qx, y = points[v * 3 + 1] - qy, z = points[v * 3 + 2] - qz;
        const s = x * x + y * y + z * z;
        if (s < bd) { bd = s; best = v; }
      }
    }
    last = out[p] = best < 0 ? 0 : best;
  }
  return out;
}

/**
 * T-4106 (the owner, 2026-12-07: "frame rate should be higher"). A garment's fit was one
 * step: its nearest body vertex for every one of its points, and again for those its delta
 * moved. On the owner's UHD 630 test PC, walking 1904 in the first minutes after arriving,
 * those searches were half of the figures' building (7.5 of 14.6 ms a frame) and made the
 * longest steps: p99 46-91 ms, up to 168 ms in one frame, which the frame's BUILD_SLICE_MS
 * (humans.js) cannot cut short. So the search is taken NEAREST_CHUNK points at a time, and
 * yields once NEAREST_SLICE_MS has gone, the rest coming in the next turn. Each point's
 * answer is independent (the prior hit can only prune cells), so the result is
 * the whole search's, entry for entry. `applyVariation` drains the steps at once as before.
 */
// A nearest search shares a build turn with other fit work. Yield a partial
// step (human-build-steps.js SLICE, kept local so this module imports only three).
export const NEAREST_SLICE_MS = 1;
const SLICE = 0;
const NEAREST_CHUNK = 128;
export function* nearestSteps(grid, query, bound2 = null) {
  const dim = grid.dim, n = query.length / dim, out = new Uint32Array(n);
  const part = (arr, a, b) => (arr.subarray ? arr.subarray(a, b) : arr.slice(a, b));
  let t = performance.now();
  for (let a = 0; a < n; a += NEAREST_CHUNK) {
    const b = Math.min(n, a + NEAREST_CHUNK), q = part(query, a * dim, b * dim);
    out.set(dim === 3 ? nearestBounded(grid, q, bound2 ? part(bound2, a, b) : null) : nearest(grid, q), a);
    if (b < n && performance.now() - t > NEAREST_SLICE_MS) { yield SLICE; t = performance.now(); }
  }
  return out;
}

/** The quantisation map of a skinned mesh: bind position = M * attribute value. */
function dequant(mesh) {
  const sk = mesh.skeleton;
  if (!sk?.bones?.length) return null;
  // Relative to the figure's own root, so where the figure stands does not enter it.
  let top = mesh; while (top.parent) top = top.parent;
  const M = new THREE.Matrix4().copy(top.matrixWorld).invert()
    .multiply(sk.bones[0].matrixWorld).multiply(sk.boneInverses[0]).multiply(mesh.bindMatrix);
  const e = M.elements;
  // Only a uniform scale and offset is a quantisation; anything else and the figure is posed.
  if (Math.abs(e[0] - e[5]) > 1e-4 || Math.abs(e[0] - e[10]) > 1e-4 || Math.abs(e[1]) + Math.abs(e[2]) + Math.abs(e[4]) + Math.abs(e[6]) + Math.abs(e[8]) + Math.abs(e[9]) > 1e-4) return null;
  return { s: e[0], t: [e[12], e[13], e[14]] };
}

function vertexNormals(pos, index, n) {
  const N = new Float32Array(n * 3);
  const tri = index ? index.length / 3 : n / 3;
  for (let f = 0; f < tri; f++) {
    const a = index ? index[f * 3] : f * 3, b = index ? index[f * 3 + 1] : f * 3 + 1, c = index ? index[f * 3 + 2] : f * 3 + 2;
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
    const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    N[a * 3] += nx; N[a * 3 + 1] += ny; N[a * 3 + 2] += nz;
    N[b * 3] += nx; N[b * 3 + 1] += ny; N[b * 3 + 2] += nz;
    N[c * 3] += nx; N[c * 3 + 1] += ny; N[c * 3 + 2] += nz;
  }
  for (let v = 0; v < n; v++) {
    const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1;
    N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l;
  }
  return N;
}

/**
 * H11 (T-4297): the vertices a source splits at its texture seams lie at one point (the head's
 * island meets the neck's under the jaw, from the chin round to behind the ear). Their computed
 * normals (vertexNormals) are each one side's, so a shape that moved the two sides differently
 * turned the twins' authored normals (equal in every export) by different turns, up to 18
 * degrees apart on a person's neck, and the light stepped along the seam: a hard line from chin
 * to ear under a lamp, a band in daylight. Each turn is now the point's: the twins' computed
 * normals are summed before they turn their authored ones. The groups, once a source.
 */
const seamTwins = new WeakMap();
function twinsOf(raw, n) {
  const t = seamTwins.get(raw);
  if (t) return t;
  // Numeric buckets avoid formatting three decimal strings per vertex. The hash
  // only narrows the search: all three coordinates must match exactly. Mix the
  // 16-bit quantisation of each axis with a different spatial hash prime.
  const size = 2 ** Math.ceil(Math.log2(Math.max(1, n * 2)));
  const at = new Int32Array(size), byFirst = new Map(), groups = [];
  for (let i = 0; i < n; i++) {
    const x = raw[i * 3], y = raw[i * 3 + 1], z = raw[i * 3 + 2];
    let k = (Math.imul(x * KEY_SPAN, 73856093) ^ Math.imul(y * KEY_SPAN, 19349663) ^ Math.imul(z * KEY_SPAN, 83492791)) & (size - 1);
    while (at[k]) {
      const j = at[k] - 1;
      if (x === raw[j * 3] && y === raw[j * 3 + 1] && z === raw[j * 3 + 2]) break;
      k = (k + 1) & (size - 1);
    }
    if (!at[k]) { at[k] = i + 1; continue; }
    const j = at[k] - 1;
    let group = byFirst.get(j);
    if (!group) { group = [j]; byFirst.set(j, group); groups.push(group); }
    group.push(i);
  }
  seamTwins.set(raw, groups);
  return groups;
}
/** `N` (unit normals, one a vertex) with each group of twins given their sum, normalised: a copy. */
function weldTwins(N, groups) {
  if (!groups.length) return N;
  const W = N.slice();
  for (const g of groups) {
    let x = 0, y = 0, z = 0;
    for (const i of g) { x += N[i * 3]; y += N[i * 3 + 1]; z += N[i * 3 + 2]; }
    const l = Math.hypot(x, y, z);
    if (l < 1e-9) continue;
    for (const i of g) { W[i * 3] = x / l; W[i * 3 + 1] = y / l; W[i * 3 + 2] = z / l; }
  }
  return W;
}

function quantised(attr, values) {
  const A = attr.array, out = new A.constructor(values.length);
  let span = 0; for (let i = 0; i < values.length; i++) span = Math.max(span, Math.abs(values[i]));
  // A body grown past the file's quantised range (a taller crown, a broader hand) is kept in
  // floats rather than clamped flat.
  if (attr.normalized && span <= 1) {
    const max = A instanceof Int16Array ? 32767 : A instanceof Int8Array ? 127 : A instanceof Uint16Array ? 65535 : A instanceof Uint8Array ? 255 : 0;
    const lo = A instanceof Int16Array || A instanceof Int8Array ? -max : 0;
    if (!max) return new THREE.BufferAttribute(Float32Array.from(values), attr.itemSize);
    for (let i = 0; i < values.length; i++) out[i] = clip(Math.round(values[i] * max), lo, max);
    return new THREE.BufferAttribute(out, attr.itemSize, true);
  }
  if (A instanceof Float32Array) return new THREE.BufferAttribute(Float32Array.from(values), attr.itemSize);
  return new THREE.BufferAttribute(Float32Array.from(values), attr.itemSize);
}

const variants = new WeakMap();   // source geometry -> Map(variation key -> variant geometry)
// Uploaded heads belong to their actors, rather than this page-long shared cache.
// They borrow source attributes; detach those before retiring their own buffers.
const privateSources = new WeakMap();

export function disposePrivateVariations(scene) {
  const own = scene?.userData?.chiPrivatePhotoGeometries;
  if (!own) return 0;
  let count = 0;
  for (const g of own) {
    const src = privateSources.get(g);
    if (!src) continue;
    privateSources.delete(g);
    if (g.index === src.index) g.setIndex(null);
    for (const [name, a] of Object.entries(g.attributes)) if (a === src.attributes[name]) g.deleteAttribute(name);
    const borrowed = new Set(Object.values(src.morphAttributes ?? {}).flat());
    g.morphAttributes = Object.fromEntries(Object.entries(g.morphAttributes ?? {})
      .map(([name, a]) => [name, a.filter((v) => !borrowed.has(v))]));
    g.dispose(); // also releases fine/teeth derivatives through their existing listeners
    count++;
  }
  own.clear();
  delete scene.userData.chiPrivatePhotoGeometries;
  return count;
}

/** Free every variant made of these source geometries (call before disposing the source). */
export function disposeVariants(geometries) {
  for (const g of geometries) {
    const m = variants.get(g); if (!m) continue;
    for (const v of m.values()) { v?.dispose?.(); }   // null: a variant that moved nothing (remembered so)
    variants.delete(g);
  }
}

/** A mesh's quantised and bind-space positions, through its quantisation map `q`. */
function meshPositions(mesh, q = dequant(mesh)) {
  const pos = mesh.geometry.attributes.position;
  if (!q || !pos) return null;
  const n = pos.count, bind = new Float32Array(n * 3), raw = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    const v = pos.getComponent(i, c); raw[i * 3 + c] = v; bind[i * 3 + c] = v * q.s + q.t[c];
  }
  return { q, n, raw, bind };
}

/**
 * T-3572: THE FIT EVERY WEARER OF A SOURCE SHARES, kept with the source geometry.
 *
 * The owner, 2026-11-12, walking 1812 by the factor's house and the officers' garden gate:
 * jumpy frames and slow walking, gone in flight and back in the same places. Each figure
 * coming into range was given its own body here, on the main thread, at every level it was
 * drawn at: 30 ms at LOD3 to 290 ms at LOD0 on a fast core, one figure after another as a
 * walk brought the fort's eighty-odd people through their bands. About nine tenths of that
 * was finding, for every vertex, which kit vertex and which body vertices it sits nearest —
 * and none of it depends on the person. 1812's 284 figures wear 14 sources between them,
 * so it was found again for every one of them.
 *
 * So it is found once per source and kept here: the body's kit map and rest normals, the
 * grid of its rest surface, and for each garment its nearest body vertex and the weights it
 * takes the body's delta by (`carryTable`). A person then only adds their own delta. What
 * is drawn is unchanged to the bit (tools/test_human_variation.mjs compares the two paths).
 * The entry goes with its source geometry (a WeakMap), as the variants do; it is asked
 * again if the kit, the source's quantisation, or the body a garment was fitted over differ.
 */
const fits = new WeakMap();   // source geometry -> { kit, q, at, ... }
const sameQ = (a, b) => !!a && !!b && a.s === b.s && a.t[0] === b.t[0] && a.t[1] === b.t[1] && a.t[2] === b.t[2];

// T-4325. A seam can split one cloth point into several vertices. The
// carry weights and both clearance searches depend only on its position.
// Share that work when the raw AND bind-space triples match exactly. Each
// copy still has its own UV, normal and skinning. A one-based entry names
// the earlier point to copy after clearance, zero means fit this point.
function clothTwins(at) {
  const groups = twinsOf(at.raw, at.n);
  if (!groups.length) return null;
  const Index = at.n < KEY_SPAN ? Uint16Array : Uint32Array, same = new Index(at.n);
  for (const group of groups) {
    const first = group[0];
    for (let k = 1; k < group.length; k++) {
      const i = group[k];
      let match = true;
      for (let c = 0; c < 3; c++) {
        if (!Object.is(at.raw[i * 3 + c], at.raw[first * 3 + c]) ||
            !Object.is(at.bind[i * 3 + c], at.bind[first * 3 + c])) match = false;
      }
      if (match) same[i] = first + 1;
    }
  }
  return same;
}

/** The body's delta under each point, weighted over the skin within CARRY_M (a cloth hem does not
 * ripple with the vertices it happens to sit nearest): the weights, one table per source.
 * T-4325: the 25 mm ball fits inside one ring of 30 mm cells. A hit also
 * settles the nearest query. Only points outside it need a wider search. */
function* carryTable(grid, ref, bind, n, same = null) {
  const { points, cell, next, head, ny, nz, masks, xmin = -Infinity, ymin = -Infinity, zmin = -Infinity,
    xmax = Infinity, ymax = Infinity, zmax = Infinity } = grid;
  // Restrict the one-ring search to cells the ball can touch. Round
  // outward at a cell boundary; the exact radius test below still decides.
  const margin = CARRY_M + 1e-10;
  const sig2 = (CARRY_M / 2) ** 2;
  const off = new Uint32Array(n + 1), near = new Uint32Array(n), missed = [];
  let t = performance.now();
  let cap = Math.max(64, n * 8), idx = new Uint32Array(cap), wts = new Float64Array(cap), k = 0;
  for (let p = 0; p < n; p++) {
    if (p && p % NEAREST_CHUNK === 0 && performance.now() - t > NEAREST_SLICE_MS) { yield SLICE; t = performance.now(); }
    if (same?.[p]) { off[p + 1] = k; continue; }
    const x = bind[p * 3], y = bind[p * 3 + 1], z = bind[p * 3 + 2];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    const x1 = Math.max(xmin, Math.floor((x - margin) / cell)), x2 = Math.min(xmax, Math.floor((x + margin) / cell));
    const y1 = Math.max(ymin, Math.floor((y - margin) / cell)), y2 = Math.min(ymax, Math.floor((y + margin) / cell));
    const z1 = Math.max(zmin, Math.floor((z - margin) / cell)), z2 = Math.min(zmax, Math.floor((z + margin) / cell));
    let best = -1, dist = Infinity, ring = Infinity;
    const origin = masks ? zmin : z1, range = depthMask(z1, z2, origin);
    for (let i = x1; i <= x2; i++) for (let j = y1; j <= y2; j++) {
      const row = head ? (i - xmin) * ny + j - ymin : 0;
      for (let bits = masks ? masks[row] & range : range; bits; bits &= bits - 1) {
        const l = origin + 31 - Math.clz32(bits & -bits);
        for (let v = head ? head[row * nz + l - zmin] - 1 : grid.first(i, j, l); v >= 0; v = next[v] - 1) {
          const dx = points[v * 3] - x, dy = points[v * 3 + 1] - y, dz = points[v * 3 + 2] - z, s = dx * dx + dy * dy + dz * dz;
          if (s > CARRY_M * CARRY_M) continue;
          if (s <= dist) {
            const shell = Math.max(Math.abs(i - cx), Math.abs(j - cy), Math.abs(l - cz));
            if (s < dist || shell < ring) { best = v; dist = s; ring = shell; }
          }
          if (k === cap) {
            cap *= 2;
            const i2 = new Uint32Array(cap); i2.set(idx); idx = i2;
            const w2 = new Float64Array(cap); w2.set(wts); wts = w2;
          }
          idx[k] = ref[v]; wts[k] = Math.exp(-s / sig2); k++;
        }
      }
    }
    if (best === -1) missed.push(p); else near[p] = best;
    off[p + 1] = k;
  }
  if (missed.length) {
    const queries = new Float32Array(missed.length * 3);
    for (let i = 0; i < missed.length; i++) for (let c = 0; c < 3; c++) queries[3 * i + c] = bind[3 * missed[i] + c];
    const matches = yield* nearestSteps(grid, queries);
    for (let i = 0; i < missed.length; i++) near[missed[i]] = matches[i];
  }
  // Keep the full nearest list for eyes and for a separately lowered collar.
  if (same) for (let i = 0; i < n; i++) if (same[i]) near[i] = near[same[i] - 1];
  return { near, off, same, idx: idx.slice(0, k), wts: wts.slice(0, k) };
}

/** Point `p`'s carried delta from its table; with no skin in reach, its nearest vertex's. */
function carriedFromTable(t, d, p, ref, nearestIdx, out) {
  const { off, idx, wts } = t;
  let w = 0; out[0] = out[1] = out[2] = 0;
  for (let k = off[p], end = off[p + 1]; k < end; k++) {
    const wv = wts[k], m = idx[k] * 3;
    out[0] += wv * d[m]; out[1] += wv * d[m + 1]; out[2] += wv * d[m + 2]; w += wv;
  }
  if (w > 0) { out[0] /= w; out[1] /= w; out[2] /= w; return; }
  const m = ref[nearestIdx] * 3; out[0] = d[m]; out[1] = d[m + 1]; out[2] = d[m + 2];
}

// T-4325. Repeated hm08 topology often has identical UVs on different
// meshes. Share the UV-to-kit lookup, never the positions, normals or fit.
// Store the converted UVs, not their source geometry. The cap is
// 2.56 MB (three floats and one vertex number per entry) per kit.
const uvMaps = new WeakMap();
const UV_LIMIT = 160_000;
function equalUV(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 3) if (a[i] !== b[i] || a[i + 1] !== b[i + 1]) return false;
  return true;
}

/** The body: each vertex is the kit vertex with its texture coordinate (unique on hm08). */
function* bodyMapSteps(kit, mesh) {
  const uv = mesh.geometry.attributes.uv;
  if (!uv) return null;
  // Texture coordinates lie in the z=0 plane. This keeps the 2D shell and tie order.
  if (!kit.uvGrid) {
    const xy = new Float32Array(kit.N * 3);
    for (let i = 0; i < kit.N; i++) { xy[i * 3] = kit.uvs[i * 2]; xy[i * 3 + 1] = kit.uvs[i * 2 + 1]; }
    kit.uvGrid = surfaceGrid(xy, 0.01);
  }
  const query = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i++) { query[i * 3] = uv.getX(i); query[i * 3 + 1] = uv.getY(i); }
  let cache = uvMaps.get(kit.uvGrid);
  if (!cache) uvMaps.set(kit.uvGrid, cache = { rows: [], count: 0 });
  for (const row of cache.rows) if (equalUV(query, row.query)) return row.map;
  const map = yield* nearestSteps(kit.uvGrid, query);
  // An hm08 body's texture coordinates are the kit's own (a simplified LOD's within a few
  // thousandths); any other body is not one this kit can shape, and is left as drawn.
  let off = 0;
  for (let i = 0; i < uv.count; i++) off += Math.hypot(query[i * 3] - kit.uvs[map[i] * 2], query[i * 3 + 1] - kit.uvs[map[i] * 2 + 1]) > 0.02 ? 1 : 0;
  if (off > uv.count * 0.01) return null;
  if (uv.count && cache.count + uv.count <= UV_LIMIT && cache.rows.length < 32) {
    cache.rows.push({ query, map });
    cache.count += uv.count;
  }
  return map;
}

/** T-4542. A button sewn on a waistcoat moves whole, as the cloth within SEWN_M of it did on
 * average. Each of its points kept its own clearance from the nearest skin, and where that skin
 * changed from one point to the next the button was torn in two. `sewn` (human-trim.js): the
 * point the buttons begin at, and the points of each. */
const SEWN_M = 0.035;
function carrySewn({ from, each }, at, out) {
  const { bind, raw, n } = at;
  for (let b = from; b + each <= n; b += each) {
    const move = [0, 0, 0]; let sum = 0;
    for (let i = 0; i < from; i++) {
      const r = Math.hypot(bind[i * 3] - bind[b * 3], bind[i * 3 + 1] - bind[b * 3 + 1], bind[i * 3 + 2] - bind[b * 3 + 2]);
      if (r > SEWN_M) continue;
      const w = 1 / (r + 0.002) ** 2; sum += w;
      for (let c = 0; c < 3; c++) move[c] += w * (out[i * 3 + c] - raw[i * 3 + c]);
    }
    if (sum) for (let i = b; i < b + each; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = raw[i * 3 + c] + move[c] / sum;
  }
}

/** T-4542. What is left of the skin under a working waistcoat is a few stray faces at its edge, and a
 * single point of the cloth whose nearest skin one of them was stood out of it like a knob. So a
 * point of it is pushed clear no more than STRAY_M further than the next most pushed round it. */
const STRAY_M = 0.0015;
function evenPushes(push, index, out, scale) {
  const n = push.length / 3, far = new Float32Array(n), most = new Float32Array(n), next = new Float32Array(n), by = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) far[i] = Math.hypot(push[i * 3], push[i * 3 + 1], push[i * 3 + 2]);
  for (let t = 0; t < index.length; t++) {
    const i = index[t], k = t % 3;
    for (const j of [index[t - k + (k + 1) % 3], index[t - k + (k + 2) % 3]]) {
      if (by[i] === j) continue;
      if (far[j] > most[i]) { next[i] = most[i]; most[i] = far[j]; by[i] = j; } else if (far[j] > next[i]) next[i] = far[j];
    }
  }
  for (let i = 0; i < n; i++) { const over = far[i] - next[i] - STRAY_M; if (over > 0) for (let c = 0; c < 3; c++) out[i * 3 + c] -= push[i * 3 + c] * over / far[i] / scale; }
}

/** A geometry like `src` with these positions (and its normals turned to match). */
const bodiceNormalNeighbours = new WeakMap();
/** T-3847: body-fitting clearance can restore a small anatomical point's sharp
 * normal after the garment was faired. Filter that final normal field only where
 * the fitted garment supplied a mask. Skin, eyes and every unmarked mesh are exact
 * no-ops. The existing normal buffer and cached variant are reused. */
export function softenBodiceNormals(src, normals) {
  const mask = src.userData.chiBodiceDetail, n = normals.length / 3;
  if (!(mask instanceof Float32Array) || mask.length !== n) return false;
  let neighbours = bodiceNormalNeighbours.get(src);
  if (!neighbours) {
    const lists = Array.from({ length: n }, () => new Set()), index = src.index?.array;
    for (let i = 0; i < (index?.length ?? n); i += 3) {
      const a = index?.[i] ?? i, b = index?.[i + 1] ?? i + 1, c = index?.[i + 2] ?? i + 2;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) { lists[p].add(q); lists[q].add(p); }
    }
    neighbours = lists.map(list => Uint32Array.from(list)); bodiceNormalNeighbours.set(src, neighbours);
  }
  const next = new Float32Array(normals.length);
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
      const at = i * 3 + c, list = neighbours[i]; let sum = 0;
      for (const j of list) sum += normals[j * 3 + c];
      next[at] = normals[at] + (list.length ? 0.5 * mask[i] * (sum / list.length - normals[at]) : 0);
    }
    normals.set(next);
  }
  for (let i = 0; i < n; i++) if (mask[i]) {
    const a = i * 3, length = Math.hypot(normals[a], normals[a + 1], normals[a + 2]) || 1;
    normals[a] /= length; normals[a + 1] /= length; normals[a + 2] /= length;
  }
  return true;
}

function variantGeometry(src, mesh, cacheKey, raw, out, before = null, morphs = null) {
  const n = raw.length / 3, pos = src.attributes.position;
  const g = new THREE.BufferGeometry();
  g.name = `${src.name || mesh.name}~${cacheKey}`;
  g.setIndex(src.index);
  for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a);
  g.morphAttributes = morphs ?? src.morphAttributes;
  if (morphs) g.userData.chiPrivateBlink = true;
  g.morphTargetsRelative = src.morphTargetsRelative;
  for (const grp of src.groups) g.addGroup(grp.start, grp.count, grp.materialIndex);
  g.setAttribute('position', quantised(pos, out));
  const nrm = src.attributes.normal;
  if (nrm) {
    // The authored normals keep their seams and creases; each is turned by the turn its
    // surface made (the shortest rotation from its computed normal before to after).
    const idx = src.index?.array ?? null, twins = twinsOf(raw, n);
    before = weldTwins(before ?? vertexNormals(raw, idx, n), twins);
    const after = weldTwins(vertexNormals(out, idx, n), twins);
    const nv = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), turn = new THREE.Quaternion(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      a.fromArray(before, i * 3); b.fromArray(after, i * 3);
      v.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).normalize();
      if (a.lengthSq() > 0.5 && b.lengthSq() > 0.5) v.applyQuaternion(turn.setFromUnitVectors(a, b));
      nv[3 * i] = v.x; nv[3 * i + 1] = v.y; nv[3 * i + 2] = v.z;
    }
    softenBodiceNormals(src, nv);
    g.setAttribute('normal', quantised(nrm, nv));
  }
  g.boundingBox = src.boundingBox; g.boundingSphere = src.boundingSphere;
  return g;
}

/**
 * T-3553: `g` (a body's variant, resting at `out`) with the smile as one more morph target: `S`
 * is each vertex's move in the geometry's own numbers, and each normal turns as its surface
 * does between the resting face and the smiling one. The targets `g` had are kept as they are
 * (the lists are copied, never the source's own changed); the new one's place is `userData[SMILE]`.
 * It is always the last: the skin's shader reads the last target's weight as the smile where a
 * face has teeth to show (human-skin.js, `vChiSmile`), so nothing is to be appended after it.
 */
function addSmile(g, src, S, out, n, raw = null) {
  const ma = g.morphAttributes, at = ma.position.length;
  const next = { ...ma, position: [...ma.position, Object.assign(new THREE.BufferAttribute(S, 3), { name: SMILE })] };
  if (ma.normal) {
    const idx = src.index?.array ?? null, smiling = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) smiling[i] = out[i] + S[i];
    const twins = twinsOf(raw ?? out, n);
    const A = weldTwins(vertexNormals(out, idx, n), twins), B = weldTwins(vertexNormals(smiling, idx, n), twins), nrm = g.attributes.normal;
    const D = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), turn = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      a.fromArray(A, i * 3); b.fromArray(B, i * 3);
      if (!nrm || a.lengthSq() < 0.5 || b.lengthSq() < 0.5 || a.distanceToSquared(b) < 1e-10) continue;
      v.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
      w.copy(v).applyQuaternion(turn.setFromUnitVectors(a, b)).sub(v);
      D[3 * i] = w.x; D[3 * i + 1] = w.y; D[3 * i + 2] = w.z;
    }
    next.normal = [...ma.normal, Object.assign(new THREE.BufferAttribute(D, 3), { name: SMILE })];
  }
  g.morphAttributes = next;
  g.userData = { ...g.userData, [SMILE]: at };
}

/** A mesh that draws a geometry with the smile knows it by name, resting (its weight 0). */
function nameSmile(mesh, g) {
  const at = g?.userData?.[SMILE];
  if (!(at >= 0) || (mesh.morphTargetDictionary?.[SMILE] === at && mesh.morphTargetInfluences?.length > at)) return;
  mesh.morphTargetDictionary = { ...(mesh.morphTargetDictionary ?? {}), [SMILE]: at };
  const w = Array.from(mesh.morphTargetInfluences ?? []);
  while (w.length <= at) w.push(0);
  mesh.morphTargetInfluences = w;
}

function cached(src, key) { return variants.get(src)?.get(key); }
function remember(src, key, g) {
  let m = variants.get(src); if (!m) variants.set(src, (m = new Map()));
  m.set(key, g);
}

/** Bind-space positions held by an attribute, through a mesh's quantisation map. */
function bindOf(attr, q, seat = null) {
  const n = attr.count, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = attr.getComponent(i, c) * q.s + q.t[c];
  // T-4298: a cached face whose open lids a figure has since seated on its globes (human-skin.js
  // seatOpenLids) is read as it was made, so the next figure to wear it is fitted as the first was.
  if (seat) for (let k = 0; k < seat.ids.length; k++) for (let c = 0; c < 3; c++) out[seat.ids[k] * 3 + c] = seat.was[k * 3 + c] * q.s + q.t[c];
  return out;
}

/** T-4298: the rest positions a varied geometry had before its lids were seated: { ids, was }. */
export const seatedRest = new WeakMap();

const CLEAR_MIN_M = 0.0015, CLEAR_MAX_M = 0.03, CARRY_M = 0.025;

/**
 * T-3553: a standing collar worn lower than the body's own. The owner, 2026-11-13, of Sarah
 * Grey: "her clothing is going over her chin, it should just be her neck". `collar` names the
 * piece (`<asset>_<piece>_lod<n>`), how far its top comes down and the height of its band; the
 * band is shortened from the top (its foot, the front under the coat, stays), and where the
 * body's collar was cut out from the throat to stand up under the chin (its front third), it is
 * taken in to the neck it now stands on (that neck's own radius round it, at rest, and an ease): lowered as it
 * is, it would stand out from the throat as a shelf. Its positions at rest and the band's foot,
 * or null where the piece is not it.
 */
function loweredCollar(name, at, collar, body) {
  const drop = (collar?.lower_cm ?? 0) / 100, band = (collar?.band_cm ?? 0) / 100, ease = (collar?.ease_cm ?? 0.5) / 100;
  if (!(drop > 0) || !(band > drop) || !new RegExp(`(^|_)${String(collar.piece).replace(/[^a-z0-9_]/gi, '')}(_lod\\d+)?$`).test(name)) return null;
  const B = at.bind, n = at.n;
  let top = -Infinity;
  for (let i = 0; i < n; i++) top = Math.max(top, B[i * 3 + 1]);
  const foot = top - band, k = (band - drop) / band, out = Float32Array.from(B);
  // The neck at rest round each lowered vertex: the body within 8 mm of its new height, its
  // centre (midway from throat to nape) and its outer radius within 12 degrees of the vertex.
  const P = body.pts, m = P.length / 3, H = 0.008, ARC = Math.PI / 15, FRONT = Math.PI / 3;
  const near = [];
  for (let v = 0; v < m; v++) { const y = P[v * 3 + 1]; if (y > foot - H && y < top - drop + H) near.push(v); }
  const centre = new Map();
  const zMid = (ny) => {
    const key = Math.round(ny * 500);
    if (centre.has(key)) return centre.get(key);
    let a = Infinity, b = -Infinity;
    for (const v of near) if (Math.abs(P[v * 3 + 1] - ny) < H && Math.abs(P[v * 3]) < 0.03) { a = Math.min(a, P[v * 3 + 2]); b = Math.max(b, P[v * 3 + 2]); }
    const c = b > a ? (a + b) / 2 : NaN; centre.set(key, c); return c;
  };
  for (let i = 0; i < n; i++) {
    const y = B[i * 3 + 1]; if (y <= foot) continue;
    const ny = foot + (y - foot) * k, cz = zMid(ny);
    out[i * 3 + 1] = ny;
    if (!Number.isFinite(cz)) continue;
    const x = B[i * 3], z = B[i * 3 + 2] - cz, t = Math.atan2(x, z), have = Math.hypot(x, z);
    if (Math.abs(t) > FRONT) continue;   // only the front was cut up under the chin
    let neck = 0;
    for (const v of near) {
      if (Math.abs(P[v * 3 + 1] - ny) >= H) continue;
      const px = P[v * 3], pz = P[v * 3 + 2] - cz;
      let d = Math.abs(Math.atan2(px, pz) - t); if (d > Math.PI) d = 2 * Math.PI - d;
      if (d < ARC) neck = Math.max(neck, Math.hypot(px, pz));
    }
    if (!(neck > 0) || have <= neck + ease) continue;
    const s = (neck + ease) / have;
    out[i * 3] = x * s; out[i * 3 + 2] = cz + z * s;
  }
  return { bind: out, foot, ease };
}

/**
 * T-3553: how a face that wears its own skin sheet rests its lids. human-skin.js owns the
 * blink's shape, so it hands its `restedBlink` in here as it loads (this module reads three
 * alone); with none handed in, the lids rest as the body's own.
 */
let lidRest = null;
export function setLidRest(fn) { lidRest = typeof fn === 'function' ? fn : null; }

/**
 * Give a freshly cloned figure (bones still at rest) this person's body and face.
 * Returns { meshes, height, grade } or null where the figure is not an hm08 body.
 *
 * The body is matched to the kit by texture coordinate and moved by the person's delta.
 * Everything it wears takes the delta of its nearest body vertex, and then keeps at least the
 * clearance it had from the body (1.5 mm to 3 cm): where the skin under a collar or a sleeve
 * swelled past what that one vertex did, the cloth is pushed out along the skin's normal
 * instead of letting the skin through. An eye moves whole, by the mean of its socket.
 */
export function applyVariation(scene, kit, variation, options) {
  const steps = applyVariationSteps(scene, kit, variation, options);
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/**
 * T-3639: applyVariation in steps, slicing large bodies and garments, so a figure built in its turn
 * (humans.js queueBuild) fits its shape over several frames, not in one of up to 30 ms. The same
 * work in the same order. The queue can pause a build, so the surface search and the carry
 * table stay local to the iterator until each result is complete.
 */
export function* applyVariationSteps(scene, kit, variation, { scope = 'full' } = {}) {
  if (!kit || !variation || scope === 'none') return null;
  const privatePhoto = !!variation.photoTemplate;
  if (privatePhoto) scene.userData.chiPrivatePhoto = true;
  // T-3553: the skin sheet goes with the fitted face, at every level of detail (human-skin.js reads it).
  const like = likenessSkin(kit, variation);
  if (like) scene.userData.chiLikenessSkin = like;
  // ...and a face from the library for a person with none of their own (libraryFace).
  else if (variation.lib) scene.userData.chiFaceSkin = variation.lib;
  if (variation.photoFace) scene.userData.chiPhotoFace = variation.photoFace;
  // ...and the skin of the body they wear on every body they are drawn on (skinEven).
  if (variation.even && (!like || privatePhoto)) scene.userData.chiSkinEven = variation.even.slice();
  // ...and who this is (a person's id, or an unnamed figure's own): human-skin.js draws an
  // unnamed figure's teeth and the run of its talk by it, so two strangers differ.
  if (typeof variation.key === 'string') scene.userData.chiVariationKey = variation.key;
  scene.updateMatrixWorld(true);
  const key = `${variation.key}|${scope}|${kit.header.bin_sha256.slice(0, 12)}${like?.lid > 0 ? `|lid${like.lid}` : ''}`;
  const skinned = [];
  scene.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
  const isBody = (m) => (m.material?.name ?? '').split('__')[0] === 'skin';
  const bodies = skinned.filter(isBody);
  if (!bodies.length) return null;
  let D = null;
  const delta = () => (D ??= denseDelta(kit, variation, scope));
  // T-3553: the smile this face moves into, where its row has one (smileField).
  let grin;
  const smile = () => (grin === undefined ? (grin = like?.smile ? smileField(kit, like.smile) : null) : grin);
  let touched = 0;
  const assign = (mesh, g, src) => {
    if (!g) return;
    if (privatePhoto) {
      const own = scene.userData.chiPrivatePhotoGeometries ??= new Set();
      own.add(g); privateSources.set(g, src);
    }
    mesh.geometry = g; touched++;
  };
  // 1. The body, and its shape before and after for what it wears.
  const bodyFits = [], post = { pts: [], nrm: [] };
  for (const mesh of bodies) {
    const src = mesh.geometry, q = dequant(mesh);
    if (!q || !src.attributes.position) return null;
    // T-3572: the body's positions, kit map and rest normals are the source's, not the person's.
    let fit = fits.get(src);
    if (!fit || fit.kit !== kit || !sameQ(fit.q, q)) {
      const at = meshPositions(mesh, q), map = yield* bodyMapSteps(kit, mesh);
      fit = { kit, q, at, map, nb: map ? vertexNormals(at.bind, src.index?.array ?? null, at.n) : null, rawNormals: null, pre: null };
      fits.set(src, fit);
      yield SLICE;
    }
    const { at, map } = fit;
    if (!map) return null;
    let g = privatePhoto ? undefined : cached(src, key);
    if (g === undefined) {
      const d = delta(), out = new Float32Array(at.n * 3);
      let moved = false;
      for (let i = 0; i < at.n; i++) for (let c = 0; c < 3; c++) {
        const v = d[map[i] * 3 + c]; if (v) moved = true;
        out[i * 3 + c] = at.raw[i * 3 + c] + v / at.q.s;
      }
      // T-3553: a face that wears its own skin sheet rests its lids as its front picture shows
      // them: that much of the blink goes into the face's rest shape, and the blink keeps the rest.
      const lids = like?.lid > 0 ? lidRest?.(mesh, scene, like.lid, variation.age) ?? null : null;
      if (lids) {
        moved = true;
        for (const t of lids.targets) for (let i = 0; i < at.n; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] += lids.rest * t.getComponent(i, c);
      }
      // T-3553: and its smile, at a level whose face moves (the body's own targets are moves).
      let S = null;
      const sm = src.morphAttributes?.position?.length && src.morphTargetsRelative ? smile() : null;
      if (sm) {
        S = new Float32Array(at.n * 3);
        let any = false;
        for (let i = 0; i < at.n; i++) for (let c = 0; c < 3; c++) {
          const v = sm[map[i] * 3 + c]; if (v) { any = true; S[i * 3 + c] = v / at.q.s; }
        }
        if (any) moved = true; else S = null;
      }
      if (moved) fit.rawNormals ??= vertexNormals(at.raw, src.index?.array ?? null, at.n);
      yield SLICE;
      g = moved ? variantGeometry(src, mesh, key, at.raw, out, fit.rawNormals, lids?.morphAttributes) : null;
      if (g && S) addSmile(g, src, S, out, at.n, at.raw);
      if (!privatePhoto) remember(src, key, g);
    }
    assign(mesh, g, src);
    if (g) g.userData.chiVariedSkin = true;
    nameSmile(mesh, g);
    const idx = src.index?.array ?? null;
    const after = g ? bindOf(g.attributes.position, at.q, seatedRest.get(g)) : at.bind;
    const na = g ? vertexNormals(after, idx, at.n) : fit.nb;
    if (bodies.length === 1) { post.pts = after; post.nrm = na; }
    else for (let i = 0; i < at.n * 3; i++) { post.pts.push(after[i]); post.nrm.push(na[i]); }
    bodyFits.push(fit);
    yield;
  }
  // The rest body as one surface (its points, normals, kit vertex and grid): the source's too,
  // kept on the first body's fit for as long as the same bodies make it up.
  const lead = bodyFits[0];
  let pre = lead.pre;
  if (!pre || pre.bodies.length !== bodyFits.length || pre.bodies.some((f, i) => f !== bodyFits[i])) {
    let pts = lead.at.bind, nrm = lead.nb, ref = lead.map;   // one body (the usual): its own arrays
    if (bodyFits.length > 1) {
      let total = 0; for (const f of bodyFits) total += f.at.n;
      pts = new Float32Array(total * 3); nrm = new Float32Array(total * 3); ref = new Uint32Array(total);
      let o = 0;
      for (const f of bodyFits) { pts.set(f.at.bind, o * 3); nrm.set(f.nb, o * 3); ref.set(f.map, o); o += f.at.n; }
    }
    pre = lead.pre = { bodies: bodyFits, pts, nrm, ref, grid: surfaceGrid(pts) };
  }
  const preGrid = pre.grid;
  let postGrid = null;
  // 2. What it wears.
  for (const mesh of skinned) {
    if (isBody(mesh)) continue;
    const src = mesh.geometry;
    const hit = privatePhoto ? undefined : cached(src, key);
    if (hit !== undefined) { assign(mesh, hit, src); continue; }
    const q = dequant(mesh);
    if (!q || !src.attributes.position) continue;
    const eyes = /^eyes(__|$)/.test(mesh.material?.name ?? '');
    // T-3572: where it sits on the rest body (its nearest body vertex, and the weights its
    // delta is carried by) is the source's, found once for every wearer.
    let fit = fits.get(src);
    if (!fit || fit.pre !== pre || !sameQ(fit.q, q)) {
      const at = meshPositions(mesh, q);
      const carry = eyes ? null : yield* carryTable(preGrid, pre.ref, at.bind, at.n, clothTwins(at));
      const near = carry ? carry.near : yield* nearestSteps(preGrid, at.bind);
      fit = { kit, q, at, pre, near, carry, rawNormals: null };
      fits.set(src, fit);
      yield SLICE;
    }
    // A geometry first bound as eyes may later be used with another material.
    if (!eyes && !fit.carry) {
      fit.carry = yield* carryTable(preGrid, pre.ref, fit.at.bind, fit.at.n, clothTwins(fit.at));
      yield SLICE;
    }
    const { at, near } = fit;
    const d = delta(), out = new Float32Array(at.n * 3);
    let moved = false;
    if (eyes) {
      const sum = { l: [0, 0, 0, 0], r: [0, 0, 0, 0] };
      for (let i = 0; i < at.n; i++) {
        const s = at.bind[i * 3] >= 0 ? sum.l : sum.r, m = pre.ref[near[i]];
        for (let c = 0; c < 3; c++) s[c] += d[m * 3 + c]; s[3]++;
      }
      for (let i = 0; i < at.n; i++) {
        const s = at.bind[i * 3] >= 0 ? sum.l : sum.r;
        for (let c = 0; c < 3; c++) { const v = s[c] / Math.max(1, s[3]); if (v) moved = true; out[i * 3 + c] = at.raw[i * 3 + c] + v / at.q.s; }
      }
    } else {
      const moving = [], dv = [0, 0, 0];
      // A collar worn lower takes the delta of the neck it now stands on, not of the chin above.
      const low = variation.collar ? loweredCollar(mesh.name ?? '', at, variation.collar, pre) : null;
      const carry = low ? yield* carryTable(preGrid, pre.ref, low.bind, at.n) : fit.carry;
      const sat = carry.near;
      for (let i = 0; i < at.n; i++) {
        if (carry.same?.[i]) continue;
        carriedFromTable(carry, d, i, pre.ref, sat[i], dv);
        let any = !!low;
        for (let c = 0; c < 3; c++) {
          const v = dv[c]; if (v) any = true;
          out[i * 3 + c] = (low ? (low.bind[i * 3 + c] - at.q.t[c]) / at.q.s : at.raw[i * 3 + c]) + v / at.q.s;
        }
        if (any) { moved = true; moving.push(i); }
      }
      if (moving.length) {
        yield SLICE;
        postGrid ??= surfaceGrid(bodies.length === 1 ? post.pts : Float32Array.from(post.pts));
        const P = pre.pts, PN = pre.nrm, Q = post.pts, QN = post.nrm;
        const g2 = new Float32Array(moving.length * 3);
        // T-3572: each one's nearest before, where it is now, bounds the search (nearestBounded).
        const bound2 = new Float64Array(moving.length), PP = postGrid.points;
        for (let k = 0; k < moving.length; k++) {
          const i = moving[k], j = sat[i]; let b = 0;
          for (let c = 0; c < 3; c++) {
            g2[k * 3 + c] = out[i * 3 + c] * at.q.s + at.q.t[c];
            const z = PP[j * 3 + c] - g2[k * 3 + c]; b += z * z;
          }
          bound2[k] = b;
        }
        const nearPost = yield* nearestSteps(postGrid, g2, bound2);
        yield SLICE;
        const push = src.userData.vestCut && src.index ? new Float32Array(at.n * 3) : null;
        for (let k = 0; k < moving.length; k++) {
          const i = moving[k], j0 = near[i], j1 = nearPost[k];
          let s0 = 0, s1 = 0;
          for (let c = 0; c < 3; c++) {
            s0 += (at.bind[i * 3 + c] - P[j0 * 3 + c]) * PN[j0 * 3 + c];
            s1 += (g2[k * 3 + c] - Q[j1 * 3 + c]) * QN[j1 * 3 + c];
          }
          // A lowered collar's band keeps its ease from the neck it now stands on, not the
          // clearance it had from the chin.
          const band = low && at.bind[i * 3 + 1] > low.foot;
          if (s0 < 0 && !band) continue;   // already inside before (a tuck, a fold): left as authored
          const want = band ? Math.max(CLEAR_MIN_M, low.ease) : Math.min(CLEAR_MAX_M, Math.max(CLEAR_MIN_M, s0));
          if (s1 >= want) continue;
          // T-4542: skin under cloth is drawn in part, and a point of it with no face left has no way
          // out to measure along: the clearance before is then unknown, not nought. And a push beyond
          // any clearance asked for is read off skin that faces another way. Either threw single
          // points of a shirt's sleeve up to 7 cm across the arm, a hole beside a waistcoat's armhole.
          if (!band && (want - s1 > CLEAR_MAX_M || !(PN[j0 * 3] || PN[j0 * 3 + 1] || PN[j0 * 3 + 2]))) continue;
          for (let c = 0; c < 3; c++) { const v = (want - s1) * QN[j1 * 3 + c]; out[i * 3 + c] += v / at.q.s; if (push) push[i * 3 + c] = v; }
        }
        if (push) evenPushes(push, src.index.array, out, at.q.s);
      }
      if (carry.same) for (let i = 0; i < at.n; i++) {
        const j = carry.same[i] - 1;
        if (j >= 0) for (let c = 0; c < 3; c++) out[3 * i + c] = out[3 * j + c];
      }
      if (moved && src.userData.sewn) carrySewn(src.userData.sewn, at, out);
    }
    if (moved) fit.rawNormals ??= vertexNormals(at.raw, src.index?.array ?? null, at.n);
    const g = moved ? variantGeometry(src, mesh, key, at.raw, out, fit.rawNormals) : null;
    if (!privatePhoto) remember(src, key, g);
    assign(mesh, g, src);
    yield;
  }
  const height = scope === 'full' ? variation.height : 1;
  if (height !== 1) { scene.scale.setScalar(height); scene.updateMatrixWorld(true); }
  return { meshes: touched, height, grade: variation.grade };
}
