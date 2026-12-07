// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * visitor-person.js — the visitor's own person (T-3644).
 *
 * Kevin, 2026-11-17: "the body you have riding the horse is a white man you will need to provide
 * options for users in settings to change the gender appearance dress, etc. this becomes a person
 * builder eventually but the foundation starts with customizing the default person".
 *
 * The visitor is drawn wherever the town sees them: in the saddle now (riding.js), and later at
 * the reins, at the oars and, as first-person hands, holding a torch or a paddle. Every one of
 * those builds the same figure from here, so it is one person everywhere:
 *
 *   asset(year)    the body (and so the dress) the visitor wears in that year
 *   record(year)   their row for the people layer's variation table: sex, age, complexion,
 *                  eyes, hair colour and cut, whiskers, and the face they chose from the library
 *                  (human-variation.js libraryFace `pick`). It is laid in under VISITOR_PERSON_ID,
 *                  so humans.js dresses the figure exactly as it dresses a townsperson
 *   actor(...)     a people-layer actor already wearing the person (visitorActor)
 *   onChange(fn)   told whenever the choice changes, so a seated figure can be re-made
 *
 * The choice is data/humans/visitor_person.json's lists, and nothing else: a year offers only the
 * dress its own townspeople already wear, so a visitor cannot be put in another time's clothes.
 * It is kept on the device (`storage_key`), and, for a visitor who signed in (sign-in.js), in
 * Firestore at people/<uid> (docs/SIGN-IN.md has the rule), so it follows them to another
 * device; the newer of the two wins. A refused or failed write keeps the device's copy and
 * says so once in the console: the person is never lost to a network.
 *
 * The shape grows: `v` is the record's version, each year's dress is kept per body type (so
 * changing it and back gives the same clothes again), and fields a later builder adds (colours,
 * a hat, build) are carried through untouched by normalChoice.
 *
 * Body types (Kevin, 2026-11-19: a third one, and the control named for the person's style, not
 * their gender). The choice's `sex` field keeps its name (stored choices, the account's copy) but
 * holds a body type: the catalog's `sexes`, shown as "Body style" (Style 1, 2, 3). One with `of` (Style 3)
 * wears any outfit and cut of the types it names, any library face, and its own `build` on each
 * body; its record's `sex` is the body's (the outfit's), so the people layer, the face library
 * and the side saddle read it as they read anyone's.
 */
import { SIGN_IN } from './sign-in-config.js';
import { WEARS } from './human-wear.js';

export const VISITOR_PERSON_ID = 'visitor:you';
export const CHOICE_VERSION = 1;
export const PHOTO_TEMPLATE_ID = /^[0-9a-f]{64}$/i;
const photoId = (id) => typeof id === 'string' && PHOTO_TEMPLATE_ID.test(id) ? id.toLowerCase() : null;
const photoTier = (tier) => ['full', 'balanced', 'light'].includes(tier) ? tier : 'balanced';
const PERSON_BASIS = 'The visitor\'s own person, chosen in Settings: nobody of the town (liberty L-visitor-person-3644).';

const byId = (list, id) => (Array.isArray(list) ? list.find((x) => x.id === id) : null) ?? null;
const first = (list) => (Array.isArray(list) && list.length ? list[0] : null);
const yearKey = (year, catalog) => {
  const y = String(year ?? '');
  return (catalog.years ?? []).includes(y) ? y : null;
};

/**
 * The colourings an outfit is offered in (Kevin, 2026-11-27: "provide better coloring and more
 * options"): the looks of the wear its dress names (human-wear.js WEARS), each { id, label,
 * swatch } with `swatch` the linear rgb of its main cloth. None for an outfit worn as drawn.
 */
export function outfitLooks(outfit) {
  const w = WEARS[outfit?.dress?.wear];
  if (!w?.looks?.length) return [];
  return w.looks.map((l) => {
    const c = { ...w.base?.colours, ...l.colours };
    return { id: l.id, label: l.label, swatch: Object.values(l.colours ?? {})[0] ?? Object.values(c)[0] ?? null };
  });
}

/** A body type of the catalog (`sexes`) by id. */
export const bodyType = (catalog, id) => byId(catalog.sexes, id);
/** The bodies a body type wears: its own id, or those it names in `of`. */
export const bodiesOf = (catalog, id) => bodyType(catalog, id)?.of ?? [id];
/** A year's list (`outfits` or `cuts`) for a body type, each entry with the body it is worn on. */
export function wardrobe(catalog, kind, year, id) {
  const seen = new Set(), out = [];
  for (const body of bodiesOf(catalog, id)) {
    for (const o of catalog[kind]?.[year]?.[body] ?? []) if (!seen.has(o.id)) { seen.add(o.id); out.push({ ...o, body }); }
  }
  return out;
}

/**
 * A stored or typed choice brought to one the catalog can draw: every field one of its own ids,
 * the default where it is not. Pure. Unknown extra fields are kept (a later builder's).
 */
export function normalChoice(raw, catalog) {
  const d = catalog.defaults ?? {};
  const r = raw && typeof raw === 'object' ? raw : {};
  const pickId = (list, id, fallback) => (byId(list, id) ? id : (byId(list, fallback) ? fallback : first(list)?.id ?? null));
  const sex = pickId(catalog.sexes, r.sex, d.sex);
  const out = {
    ...r,
    v: CHOICE_VERSION,
    sex,
    age: pickId(catalog.ages, r.age, d.age),
    complexion: pickId(catalog.complexions, r.complexion, d.complexion),
    eyes: pickId(catalog.eyes, r.eyes, d.eyes),
    hair_colour: pickId(catalog.hair_colours, r.hair_colour, d.hair_colour),
    facial: pickId(catalog.facial?.[sex], r.facial, d.facial),
    face: faceOk(r.face, sex, r.complexion, catalog) ? r.face : 'auto',
    hands: typeof r.hands === 'boolean' ? r.hands : !!d.hands,
    years: {},
    saved: typeof r.saved === 'string' ? r.saved : '',
  };
  // Only the portable file's digest follows the account. Images and Blob URLs stay local.
  if (photoId(r.photo_template)) out.photo_template = photoId(r.photo_template);
  else delete out.photo_template;
  // Each year's dress and cut, kept per body type.
  for (const y of catalog.years ?? []) {
    const had = r.years?.[y] && typeof r.years[y] === 'object' ? r.years[y] : {};
    out.years[y] = {};
    for (const s of (catalog.sexes ?? []).map((x) => x.id)) {
      const h = had[s] && typeof had[s] === 'object' ? had[s] : {};
      // A type's own first look in this year (`start`), so Style 3 does not open as Style 1 (T-3756).
      const start = bodyType(catalog, s)?.start?.[y] ?? {};
      out.years[y][s] = {
        ...h,
        outfit: pickId(wardrobe(catalog, 'outfits', y, s), h.outfit, start.outfit ?? null),
        cut: pickId(wardrobe(catalog, 'cuts', y, s), h.cut, start.cut ?? null),
      };
      // The colouring, kept by id across outfits (Charcoal stays Charcoal) and read against the
      // outfit's own looks when worn (yearChoice); a stray id is dropped here.
      if (typeof h.look === 'string' && /^[a-z0-9_]{1,40}$/.test(h.look)) out.years[y][s].look = h.look;
      else delete out.years[y][s].look;
    }
  }
  return out;
}

/** Faces a person of body type `sex` and `complexion` may choose: the library's of that body
 * (both, for a type with `of`; `catalog` tells which), the freckled ones only for a light
 * complexion (the library's own rule, face_library.json `light_only_for`). */
export function faceChoices(faces, sex, complexion, catalog = null) {
  const F = faces?.faces;
  if (!Array.isArray(F)) return [];
  const light = Array.isArray(faces.light_only_for) ? faces.light_only_for : [];
  const wears = catalog ? bodiesOf(catalog, sex) : [sex === 'male' ? 'male' : 'female'];
  return F.map((f, index) => ({ ...f, index }))
    .filter((f) => wears.includes(f.sex) && (!f.light_only || light.includes(complexion)));
}

function faceOk(face, sex, complexion, catalog) {
  if (face === 'auto' || face === 'body') return true;
  if (typeof face !== 'string') return false;
  if (photoFaceChoices(catalog, sex).some((f) => f.id === face)) return true;
  return !!catalog.faces && faceChoices(catalog.faces, sex, complexion, catalog).some((f) => f.id === face);
}

/**
 * T-3553 (Kevin, 2026-11-27: "maybe if easier to present as a category library of faces
 * organized by type so a person can choose from the library in addition to any of the other
 * customizations hair color, eye color et al"). The photographed faces the town wears since
 * T-3767 (human-variation.js photoFaceFor), as the You tab offers them: the adults' library,
 * each face of the bodies a body type wears (`bodiesOf`), in the library's order. A face's
 * picture is its tile on `catalog.photoFaces.thumbs` (tools/photo_face_thumbs.py).
 */
export function photoFaceChoices(catalog, sex) {
  const F = catalog?.photoFaces?.faces;
  if (!Array.isArray(F)) return [];
  const wears = bodiesOf(catalog, sex);
  return F.filter((f) => wears.includes(f.sex) && f.population !== 'child' && f.age >= 18);
}

/** A face's tone as one number (the light it gives back, linear): what the library sorts by. */
const LUMA = [0.2126, 0.7152, 0.0722];
export const faceTone = (f) => (Array.isArray(f?.tone_rgb) ? LUMA.reduce((a, w, k) => a + w * f.tone_rgb[k], 0) : f?.tone ?? 0);

/**
 * The library by type: one group for each of the catalog's ages (by the face's own age, cut
 * half way between the ages' years: Young, Middle-aged, Older), each in three bands of tone,
 * lighter to deeper (cut at the library's own thirds, so each band holds about as many of its
 * faces), and last the painted faces (face_library.json) the tab offered before the photographs.
 * Every face once. Pure. Labels name what a face looks like, never a sex (Kevin, 2026-11-26:
 * the body styles are Style 1, 2, 3).
 */
export function faceGroups(catalog, sex, complexion) {
  const photos = photoFaceChoices(catalog, sex);
  const ages = (catalog.ages ?? []).filter((a) => Number.isFinite(a.years)).sort((a, b) => a.years - b.years);
  const cuts = ages.slice(1).map((a, k) => (ages[k].years + a.years) / 2);
  const ageOf = (f) => { let k = 0; while (k < cuts.length && f.age >= cuts[k]) k++; return k; };
  const all = (catalog.photoFaces?.faces ?? []).filter((f) => f.population !== 'child').map(faceTone).sort((a, b) => a - b);
  const third = [all[Math.floor(all.length / 3)], all[Math.floor((2 * all.length) / 3)]];
  const TONES = [{ id: 'lighter', label: 'Lighter' }, { id: 'medium', label: 'Medium' }, { id: 'deeper', label: 'Deeper' }];
  const toneOf = (f) => { const t = faceTone(f); return t >= third[1] ? 0 : t >= third[0] ? 1 : 2; };
  const groups = ages.map((a, k) => {
    const mine = photos.filter((f) => ageOf(f) === k);
    const bands = TONES.map((t, j) => ({ ...t, faces: mine.filter((f) => toneOf(f) === j)
      .sort((x, y) => faceTone(y) - faceTone(x) || x.age - y.age || x.index - y.index) }))
      .filter((b) => b.faces.length);
    return { id: a.id, label: a.label, kind: 'photo', bands, count: mine.length };
  }).filter((g) => g.count);
  const painted = catalog.faces ? faceChoices(catalog.faces, sex, complexion, catalog) : [];
  if (painted.length) groups.push({ id: 'painted', label: 'Painted', kind: 'painted', bands: [{ id: 'all', label: '', faces: painted }], count: painted.length });
  return groups;
}

/**
 * The photographed face Auto gives the visitor (T-3553, 2026-11-27): of the faces of their own
 * age's group, the one nearest in tone to their complexion (the skin most bodies of that sex
 * wear under its tint, as human-variation.js photoFaceFor aims at), so a lighter or a deeper
 * complexion is a lighter or a deeper face. The town's seeded draw leans to the tone too gently
 * for a choice: before this, every complexion gave the same face. `wears` is the body whose
 * faces are drawn (the other body's, for Style 3: `face_of`). Null without the library.
 */
export function autoPhotoFace(catalog, choice, wears) {
  const ages = catalog.ages ?? [];
  const groups = faceGroups(catalog, choice.sex, choice.complexion).filter((g) => g.kind === 'photo');
  const group = groups.find((g) => g.id === choice.age) ?? groups[Math.min(groups.length - 1, Math.max(0, ages.findIndex((a) => a.id === choice.age)))];
  const all = (group?.bands ?? []).flatMap((b) => b.faces).filter((f) => f.sex === wears);
  // Never a face photographed with whiskers of its own (catalog `whiskered_faces`, Kevin
  // 2026-12-07): the person's Whiskers choice is grown over the face, and on one of those a
  // Clean-shaven choice would still wear the photograph's moustache.
  const bare = all.filter((f) => !Object.hasOwn(catalog.whiskered_faces ?? {}, f.id));
  const faces = bare.length ? bare : all;
  if (!faces.length) return null;
  const H = catalog.faces ?? {};
  const body = H.person_tone_rgb?.[wears === 'male' ? 'male' : 'female'] ?? [0.6, 0.3, 0.15];
  const tint = H.complexions?.[choice.complexion] ?? [1, 1, 1];
  const target = LUMA.reduce((a, w, k) => a + w * body[k] * tint[k], 0);
  const years = (ages.find((a) => a.id === choice.age)?.years) ?? 45;
  const off = (f) => Math.abs(Math.log2(faceTone(f) / target));
  return faces.reduce((best, f) => (!best || off(f) < off(best) - 1e-9 || (Math.abs(off(f) - off(best)) <= 1e-9 && Math.abs(f.age - years) < Math.abs(best.age - years)) ? f : best), null);
}

/** The group a choice's face sits in (or the group of the person's own age, on Auto). */
export function faceGroupOf(groups, face, ageId) {
  for (const g of groups) if (g.bands.some((b) => b.faces.some((f) => f.id === face))) return g.id;
  return (groups.find((g) => g.id === ageId) ?? groups[0])?.id ?? null;
}

/** The year's own entry of the choice: { sex (the body type), body (the outfit's), outfit, cut,
 * look (its colouring, outfitLooks; null for one worn as drawn) } with the catalog's records. */
export function yearChoice(choice, year, catalog) {
  const y = yearKey(year, catalog) ?? (catalog.years ?? [])[0];
  const sex = choice.sex;
  const mine = choice.years?.[y]?.[sex] ?? {};
  const outfits = wardrobe(catalog, 'outfits', y, sex);
  const cuts = wardrobe(catalog, 'cuts', y, sex);
  const start = bodyType(catalog, sex)?.start?.[y] ?? {};
  const outfit = byId(outfits, mine.outfit) ?? byId(outfits, start.outfit) ?? first(outfits);
  const looks = outfitLooks(outfit);
  return { year: y, sex, body: outfit?.body ?? sex, outfit, cut: byId(cuts, mine.cut) ?? byId(cuts, start.cut) ?? first(cuts),
    look: byId(looks, mine.look) ?? first(looks) };
}

/** The body the visitor wears in `year`. */
export function personAsset(choice, year, catalog) {
  return yearChoice(choice, year, catalog).outfit?.asset ?? null;
}

/** A fitted head keeps its calibrated body. Every offered year must use that body; choosing
 * a file never changes the visitor's body style or period clothes on their behalf. */
export function photoTemplateCompatibility(choice, template, catalog, year = null) {
  const years = year == null ? catalog.years ?? [] : [String(year)];
  const fits = template && ['male', 'female'].includes(template.sex)
    && years.every(y => yearChoice(choice, y, catalog).body === template.sex);
  const styles = (catalog.sexes ?? []).filter(s => bodiesOf(catalog, s.id).length === 1
    && bodiesOf(catalog, s.id)[0] === template?.sex).map(s => s.label);
  return { ok: !!fits, message: fits ? '' : styles.length
    ? 'This face fits ' + styles.join(' or ') + '. Choose a matching body style before using it.'
    : 'This face does not fit your current body style.' };
}

/**
 * Their row for the people layer's variation table (humans.js reads `looks`, `sex`, `age`;
 * human-variation.js reads `looks.face_pick`). Pure.
 */
export function personRecord(choice, year, catalog, photo = null) {
  const { sex: type, body: sex, cut, outfit, look, year: y } = yearChoice(choice, year, catalog);
  const age = byId(catalog.ages, choice.age)?.years ?? 35;
  const facial = [...(byId(catalog.facial?.[type], choice.facial)?.wears ?? []), ...(catalog.brows?.[type] ?? [])];
  const graded = (value) => ({ value, drawn: value, grade: 'reconstructed' });
  // A body type's own build on this body (human-variation.js looks.build), when it has one.
  const build = bodyType(catalog, type)?.build?.[sex] ?? null;
  // ...and the faces an Auto face is drawn from on it (`face_of`, T-3756): the other body's.
  const faceOf = choice.face === 'auto' ? bodyType(catalog, type)?.face_of?.[sex] ?? null : null;
  // Auto, with the photographed faces: the one of the person's age nearest their complexion.
  const auto = choice.face === 'auto' ? autoPhotoFace(catalog, choice, faceOf ?? sex) : null;
  const record = {
    sex, visitor: true, scene: y, ...(type !== sex ? { body_type: type } : {}),
    age: { years: age, grade: 'reconstructed' },
    looks: {
      complexion: graded(choice.complexion),
      // Chosen, so worn over a photographed face's own iris (human-skin.js dressPhotoLooks).
      eyes: { ...graded(choice.eyes), chosen: true },
      hair: { value: choice.hair_colour, drawn: choice.hair_colour, cut: cut?.id ?? null, facial, grade: 'reconstructed' },
      face_pick: choice.face === 'auto' ? auto?.id ?? null : choice.face,
      ...(faceOf && !auto ? { face_of: faceOf } : {}),
      ...(build ? { build: { ...build } } : {}),
      grade: 'reconstructed', basis: PERSON_BASIS, liberty: catalog.liberty,
    },
    // A dress worn on its body in other colours, pieces set aside, a hat of its own (human-looks.js
    // dressCloth, human-hats.js): the riding habits; or a wear and its colouring (human-wear.js).
    ...(outfit?.dress ? { dress: { ...outfit.dress, ...(look ? { look: look.id } : {}) } } : {}),
  };
  if (photo && photo.id === choice.photo_template && photoTemplateCompatibility(choice, photo, catalog, y).ok) {
    record.face = structuredClone(photo.face);
    record.skin = structuredClone(photo.skin);
    record.photo_template = photo.id;
    record.photo_template_tier = photoTier(photo.tier);
    record.skin_of = photo.base_body;
    record.age = { years: photo.reference_age, grade: 'reconstructed' };
    if (photo.face.build) record.looks.build = { ...record.looks.build, ...photo.face.build };
    // The file's own fitted face and photographed iris take precedence over the library.
    record.looks.face_pick = 'body';
    delete record.looks.face_of;
    delete record.looks.complexion;
    delete record.looks.eyes;
  }
  return record;
}

/** Lay the visitor's row into a people layer's variation table (once it has loaded). `personId`
 * is the row's key: the visitor's own, or a preview's (person-creator.js draws a choice not yet
 * made under one of its own, so the visitor's row is never written with it). */
export async function layPersonRow(humans, record, personId = VISITOR_PERSON_ID) {
  const v = await humans?.assets?.variation?.();
  if (!v?.persons) return false;
  v.persons[personId] = record;
  return true;
}

/**
 * A choice with `patch` laid on it, as `set` lays it (Kevin, 2026-11-27, the character creator:
 * its previews draw a choice before it is made). Fields of the year's dress (`outfit`, `cut`, `look`)
 * go to `year`'s entry for the choice's body type. Pure: returns a new, normal choice.
 */
export function patchedChoice(choice, patch, year, catalog, saved = choice?.saved ?? '') {
  const next = structuredClone(choice);
  for (const [k, v] of Object.entries(patch ?? {})) {
    if (k === 'outfit' || k === 'cut' || k === 'look') {
      const y = yearKey(year, catalog);
      if (y) next.years[y][next.sex] = { ...next.years[y][next.sex], [k]: v };
    } else next[k] = v;
  }
  next.saved = saved;
  if (Object.hasOwn(patch ?? {}, 'face') && !Object.hasOwn(patch ?? {}, 'photo_template')) delete next.photo_template;
  return normalChoice(next, catalog);
}

/**
 * A choice drawn at random from the year's own lists, the body style kept (Randomize, in the
 * character creator). `rand` is () => [0, 1). The face is a photographed face of the body's own
 * when the library is known (Auto otherwise, a quarter of the time either way), so a roll looks
 * like someone of the town. Pure.
 */
export function randomChoice(choice, year, catalog, rand = Math.random) {
  const pick = (list) => (Array.isArray(list) && list.length ? list[Math.floor(rand() * list.length) % list.length] : null);
  const y = yearKey(year, catalog) ?? (catalog.years ?? [])[0];
  const sex = choice.sex;
  const patch = {
    age: pick(catalog.ages)?.id, complexion: pick(catalog.complexions)?.id, eyes: pick(catalog.eyes)?.id,
    hair_colour: pick(catalog.hair_colours)?.id, facial: pick(catalog.facial?.[sex])?.id,
    outfit: pick(wardrobe(catalog, 'outfits', y, sex))?.id, cut: pick(wardrobe(catalog, 'cuts', y, sex))?.id,
  };
  patch.look = pick(outfitLooks(byId(wardrobe(catalog, 'outfits', y, sex), patch.outfit)))?.id ?? null;
  const faces = photoFaceChoices(catalog, sex);
  patch.face = faces.length && rand() >= 0.25 ? pick(faces).id : 'auto';
  return patchedChoice(choice, patch, y, catalog);
}

/**
 * A people-layer actor wearing the visitor's person in `year`: their body, dress, face and hair.
 * Not stood in the layer (createActor): the caller places, poses and disposes it. `state` is
 * the behaviour state it starts in ('seated' in the saddle, 'standing' for the portrait).
 */
export async function visitorActor(humans, person, year, { id = `visitor:${year}`, state = 'standing', lod = 1, why = PERSON_BASIS, liberty = null,
  personId = VISITOR_PERSON_ID } = {}) {
  if (!humans?.createActor || !person) return null;
  const tier = photoTier(humans.tier);
  const fallbackRecord = person.choice && person.catalog ? personRecord(person.choice, year, person.catalog) : person.record(year);
  const fallbackAsset = person.asset(year);
  const lease = await person.acquirePhotoTemplate?.(tier, year);
  const record = lease?.record ?? fallbackRecord;
  const asset = lease?.asset ?? fallbackAsset;
  try {
    await layPersonRow(humans, record, personId);
    const instance = { id, contract_version: 1, display: 'shown', scene: String(year), appearance: { asset_id: asset },
      placement: { local_e: 0, local_n: 0, heading_deg: 180, anchor: 'terrain' }, behaviour: { state },
      animation: { clip: 'idle', loop: true, phase: 0 }, lod: { policy: 'fixed', fixed: lod },
      interaction: { opens: 'none', selectable: false },
      provenance: { grade: 'reconstructed', basis: why, liberty: liberty ?? person.catalog.liberty } };
    const actor = humans.createActor(instance, { identity: { kind: 'anonymous', personId, person: null, profile: null, role: null }, variationRecord: record });
    if (lease) {
      const dispose = actor.dispose.bind(actor);
      let retiring = null;
      actor.dispose = (...args) => {
        if (retiring) return retiring;
        let result;
        try { result = dispose(...args); } catch (error) { result = Promise.reject(error); }
        retiring = Promise.resolve(result).finally(() => actor.whenSettled?.()).finally(() => lease.release());
        // Existing consumers dispose synchronously; retain the barrier without an unhandled rejection.
        retiring.catch(() => {});
        return retiring;
      };
    }
    // The visitor is the nearest figure there is: built first in the people layer's turn (T-3572).
    actor.distance = 0;
    return actor;
  } catch (error) { await lease?.release?.(); throw error; }
}

/* ------------------------------------------------------------- keeping it */

const docsBase = (projectId) => `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;

/** The Firestore commit that keeps a choice at people/<uid>. Exported for the self-test, which
 * holds its fields to docs/SIGN-IN.md's rule. */
export function personWrite({ projectId, uid, choice }) {
  return [{
    update: { name: `projects/${projectId}/databases/(default)/documents/people/${uid}`,
      fields: { person: { stringValue: JSON.stringify(choice) } } },
    updateMask: { fieldPaths: ['person'] },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
  }];
}

/** The newer of two choices by their `saved` stamp (the device's when they tie). */
export function newer(a, b) {
  if (!b?.saved) return a;
  if (!a?.saved) return b;
  return b.saved > a.saved ? b : a;
}

/**
 * The visitor's person: the catalog, the choice and its keeping.
 * @param {object} o  catalog (visitor_person.json, with `faces` the kit's face library header
 *   when known) · storage (localStorage or null) · account (sign-in.js: uid, idToken()) ·
 *   fetchFn · now () => ISO time
 */
export function createVisitorPerson({ catalog, storage = null, account = null, fetchFn = globalThis.fetch?.bind(globalThis),
  photoVault: suppliedVault = null, createPhotoVault = null, tier = 'balanced',
  now = () => new Date().toISOString(), projectId = SIGN_IN?.firebase?.projectId ?? '' } = {}) {
  const key = catalog.storage_key ?? 'chicago4d.person';
  const read = () => { try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; } };
  const keep = (c) => { try { storage?.setItem(key, JSON.stringify(c)); } catch { /* a refused storage keeps it for this visit */ } };
  let choice = normalChoice(read(), catalog);
  const listeners = new Set();
  const tell = () => { for (const fn of listeners) { try { fn(choice); } catch (e) { console.warn('[4D Chicago] person:', e); } } };
  let vault = suppliedVault, vaultTask = null, owner = null, photoEpoch = 0, useSerial = 0, prepareSerial = 0, disposed = false, closing = null;
  const metadata = new Map(), entries = new Map(), photoListeners = new Set();
  const currentTier = () => photoTier(typeof tier === 'function' ? tier() : tier);
  let photoState = { state: choice.photo_template ? 'loading' : 'none', id: choice.photo_template ?? null, message: '' };
  const photoError = (message, code) => Object.assign(new Error(message), { code });
  function photoStateOf(state, message = '', error = null) {
    photoState = { state, id: choice.photo_template ?? null, message, error, persistent: vault?.persistent ?? null };
    for (const fn of photoListeners) { try { fn(photoState); } catch (e) { console.warn('[4D Chicago] photo face:', e); } }
  }
  function protectVault() { vault?.setProtectedIds?.(() => choice.photo_template ? [choice.photo_template] : []); }
  async function getPhotoVault() {
    if (disposed) throw photoError('This person has been closed.', 'closed');
    if (vault) { protectVault(); return vault; }
    vaultTask ??= (async () => {
      if (createPhotoVault) return createPhotoVault();
      const [files, skin] = await Promise.all([import('./photo-template.js'), import('./human-skin.js')]);
      if (typeof skin.releaseLikenessSheets !== 'function') throw photoError('Photo faces are unavailable in this version. Please reload the app.', 'unavailable');
      return files.createPhotoTemplateVault({ releaseTextures: skin.releaseLikenessSheets });
    })().then(async v => {
      if (disposed) { await v.close?.(); throw photoError('This person has been closed.', 'closed'); }
      vault = v; protectVault(); return v;
    }).catch(error => { vaultTask = null; throw error; });
    return vaultTask;
  }
  // An actor owns its lease through every pending LOD/interim build. Retiring the selected
  // choice drops only the owner reference; the last disposed actor frees the URLs/textures.
  function retireEntry(e) {
    if (!e || e.released || e.pending || e.owner || e.refs) return Promise.resolve();
    e.released = true;
    if (entries.get(e.key) === e) entries.delete(e.key);
    let release;
    try { release = e.value?.release?.(); } catch (error) { release = Promise.reject(error); }
    e.retiring = Promise.resolve(release).finally(e.finish);
    e.retiring.catch(() => {});
    return e.retiring;
  }
  function setOwner(next) {
    const prev = owner;
    if (prev === next) return;
    owner = next;
    if (next) next.owner = true;
    if (prev) { prev.owner = false; void retireEntry(prev); }
  }
  function photoEntry(id, detail) {
    const key = id + ':' + detail;
    let e = entries.get(key);
    if (e) return e;
    let finish;
    const done = new Promise(resolve => { finish = resolve; });
    e = { key, id, tier: detail, refs: 0, owner: false, value: null, pending: true, released: false, done, finish };
    entries.set(key, e);
    e.promise = (async () => {
      const v = await getPhotoVault();
      const meta = await v.get(id);
      if (!meta) throw photoError('Your saved face is not on this device. Import the file again to use it here.', 'missing');
      metadata.set(id, meta);
      e.value = await v.activate(id, detail);
      return e.value;
    })().finally(() => { e.pending = false; void retireEntry(e); });
    e.promise.catch(() => {});
    return e;
  }
  async function reservePhoto(id, detail) {
    const e = photoEntry(id, detail);
    e.refs++;
    let released = false;
    const release = () => {
      if (released) return Promise.resolve();
      released = true; e.refs--;
      return retireEntry(e);
    };
    try { return { entry: e, value: await e.promise, release }; }
    catch (error) { await release(); throw error; }
  }
  const activePhoto = () => owner?.value && owner.id === choice.photo_template && owner.tier === currentTier() ? owner.value : null;
  function commitChoice(next, write = true) {
    choice = next; photoEpoch++;
    if (owner?.id !== choice.photo_template) setOwner(null);
    if (!choice.photo_template) photoStateOf('none');
    else if (activePhoto()) photoStateOf('ready');
    keep(choice); tell(); if (write) void push();
    if (choice.photo_template && !activePhoto()) void preparePhotoTemplate();
    return choice;
  }
  function permitted(next) {
    const meta = metadata.get(next.photo_template);
    if (meta) {
      const match = photoTemplateCompatibility(next, meta, catalog);
      if (!match.ok) {
        photoStateOf(owner?.value ? 'ready' : 'incompatible', match.message, { code: 'body', message: match.message });
        return false;
      }
    }
    return true;
  }
  async function preparePhotoTemplate(detail = currentTier(), { notify = true } = {}) {
    const id = choice.photo_template, epoch = photoEpoch, serial = ++prepareSerial;
    if (!id) { setOwner(null); photoStateOf('none'); return null; }
    detail = photoTier(detail);
    if (owner?.id === id && owner.tier === detail && owner.value) return owner.value;
    photoStateOf('loading', 'Loading your saved face…');
    let hold = null;
    try {
      hold = await reservePhoto(id, detail);
      if (disposed || serial !== prepareSerial || epoch !== photoEpoch || choice.photo_template !== id) return null;
      const match = photoTemplateCompatibility(choice, hold.value, catalog);
      if (!match.ok) throw photoError(match.message, 'body');
      const changed = owner !== hold.entry;
      setOwner(hold.entry);
      photoStateOf('ready');
      if (changed && notify) tell();
      return hold.value;
    } catch (error) {
      if (serial === prepareSerial && epoch === photoEpoch && choice.photo_template === id) {
        setOwner(null);
        photoStateOf(error.code === 'body' ? 'incompatible' : 'missing',
          error.code === 'body' ? error.message : 'Your saved face is not available here. Import the file again to use it on this device.',
          { code: error.code ?? 'storage', message: error.message });
        if (notify) tell();
      }
      return null;
    } finally { await hold?.release(); }
  }
  async function acquirePhotoTemplate(detail = currentTier(), year = null, options = {}) {
    const snapshot = normalChoice(structuredClone(options.choice ?? choice), catalog), id = snapshot.photo_template;
    if (!id || disposed) return null;
    let hold = null;
    try {
      hold = await reservePhoto(id, photoTier(detail));
      if (disposed) { await hold.release(); return null; }
      const match = photoTemplateCompatibility(snapshot, hold.value, catalog);
      if (!match.ok) { await hold.release(); return null; }
      return { template: hold.value, urls: hold.value.urls ?? [], choice: snapshot,
        record: year == null ? null : personRecord(snapshot, year, catalog, hold.value),
        asset: year == null ? null : personAsset(snapshot, year, catalog), release: hold.release };
    } catch (error) {
      await hold?.release();
      if (choice.photo_template === id) photoStateOf('missing', 'Import your saved face file again to use it on this device.', { code: error.code ?? 'storage', message: error.message });
      return null;
    }
  }
  async function usePhotoTemplate(id) {
    id = photoId(id);
    if (!id) throw photoError('Choose a valid face file.', 'invalid');
    const epoch = photoEpoch, serial = ++useSerial, v = await getPhotoVault();
    const meta = await v.get(id);
    if (!meta) throw photoError('Import this face file on this device first.', 'missing');
    metadata.set(id, meta);
    const match = photoTemplateCompatibility(choice, meta, catalog);
    if (!match.ok) throw photoError(match.message, 'body');
    const hold = await reservePhoto(id, currentTier());
    try {
      if (disposed || serial !== useSerial || epoch !== photoEpoch) return null;
      const stillFits = photoTemplateCompatibility(choice, hold.value, catalog);
      if (!stillFits.ok) throw photoError(stillFits.message, 'body');
      setOwner(hold.entry);
      const next = normalChoice({ ...choice, photo_template: id, saved: now() }, catalog);
      choice = next; photoEpoch++;
      photoStateOf('ready'); keep(choice); tell(); void push();
      return api.photoTemplate;
    } finally { await hold.release(); }
  }
  async function removePhotoTemplate(id) {
    id = photoId(id);
    if (!id) throw photoError('Choose a saved face to remove.', 'invalid');
    const v = await getPhotoVault();
    if (choice.photo_template === id) {
      const next = { ...choice, saved: now() }; delete next.photo_template;
      commitChoice(normalChoice(next, catalog));
    }
    const retiring = [...entries.values()].filter(e => e.id === id);
    for (const e of retiring) { e.owner = false; void retireEntry(e); }
    await Promise.all(retiring.map(e => e.done));
    await v.remove(id); metadata.delete(id);
    photoStateOf(choice.photo_template ? 'ready' : 'none');
    return true;
  }
  let warned = false;
  const remote = account?.uid && typeof account.idToken === 'function' && projectId && fetchFn;

  async function push() {
    if (!remote) return false;
    try {
      const token = await account.idToken();
      const res = await fetchFn(`${docsBase(projectId)}:commit`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ writes: personWrite({ projectId, uid: account.uid, choice }) }) });
      if (!res.ok) throw Error(`HTTP ${res.status}`);
      return true;
    } catch (e) {
      if (!warned) console.warn('[4D Chicago] person: kept on this device only', e?.message ?? e);
      warned = true;
      return false;
    }
  }

  const api = {
    catalog,
    get choice() { return choice; },
    get photoVault() { return vault; },
    get photoTier() { return currentTier(); },
    get photoStatus() { return photoState; },
    get photoTemplate() {
      const id = choice.photo_template;
      if (!id) return null;
      const m = metadata.get(id);
      return { id, label: m?.label ?? 'Your saved face', sex: m?.sex, base_body: m?.base_body,
        reference_age: m?.reference_age, provenance: m?.manifest?.provenance, quality: m?.manifest?.quality,
        tier: owner?.id === id ? owner.tier : currentTier(), state: photoState.state, persistent: vault?.persistent ?? null };
    },
    getPhotoVault, preparePhotoTemplate, acquirePhotoTemplate, usePhotoTemplate, removePhotoTemplate,
    onPhotoChange(fn) { photoListeners.add(fn); return () => photoListeners.delete(fn); },
    async importPhotoTemplate(input) {
      const v = await getPhotoVault(), meta = await v.import(input);
      metadata.set(meta.id, meta);
      if (choice.photo_template === meta.id) await preparePhotoTemplate();
      return meta;
    },
    /** Change the choice. Fields of the year's dress (`outfit`, `cut`, `look`) need `year`. `sex` is the body type. */
    set(patch = {}, year = null) {
      if (Object.hasOwn(patch, 'photo_template') && patch.photo_template != null && !photoId(patch.photo_template)) return choice;
      const next = patchedChoice(choice, patch, year, catalog, now());
      if (!permitted(next)) return choice;
      return commitChoice(next);
    },
    /** The whole choice at once (the character creator's Undo and Randomize). */
    replace(whole) {
      const next = normalChoice({ ...whole, saved: now() }, catalog);
      if (!permitted(next)) return choice;
      return commitChoice(next);
    },
    /** Back to the person every visitor starts as. */
    reset() { return commitChoice(normalChoice({ saved: now() }, catalog)); },
    asset: (year) => personAsset(choice, year, catalog),
    record: (year) => personRecord(choice, year, catalog, activePhoto()),
    year: (year) => yearChoice(choice, year, catalog),
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Read the signed-in visitor's kept choice; the newer of it and the device's wins. */
    async sync() {
      try {
      if (!remote) return choice;
      try {
        const token = await account.idToken();
        const res = await fetchFn(`${docsBase(projectId)}/people/${encodeURIComponent(account.uid)}`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 404) { if (choice.saved) await push(); return choice; }
        if (!res.ok) throw Error(`HTTP ${res.status}`);
        const doc = await res.json();
        const theirs = normalChoice(JSON.parse(doc?.fields?.person?.stringValue ?? 'null'), catalog);
        const pick = newer(choice, theirs);
        if (pick !== choice) { commitChoice(pick, false); } else if (choice.saved && choice.saved !== theirs.saved) await push();
      } catch (e) {
        if (!warned) console.warn('[4D Chicago] person: not read from the account', e?.message ?? e);
        warned = true;
      }
      return choice;
      } finally { await preparePhotoTemplate(); }
    },
    dispose() {
      if (closing) return closing;
      disposed = true; photoEpoch++; useSerial++; prepareSerial++;
      setOwner(null);
      const retiring = [...entries.values()];
      for (const e of retiring) { e.owner = false; void retireEntry(e); }
      closing = Promise.all(retiring.map(e => e.done)).then(async () => {
        await vault?.close?.();
        listeners.clear(); photoListeners.clear();
      });
      return closing;
    },
  };
  return api;
}

/** What the You tab keeps of the photo library: each face's id, body, age, tone and place,
 * and where its picture is (tools/photo_face_thumbs.py lays the sheet in the library's order). */
export const PHOTO_THUMBS = Object.freeze({ file: 'thumbs.jpg', cols: 16, tile_px: 64 });
export function photoCatalog(library, url) {
  if (!Array.isArray(library?.faces)) return null;
  const faces = library.faces.filter((f) => typeof f.id === 'string' && Number.isInteger(f.index))
    .map((f) => ({ id: f.id, sex: f.sex, age: f.age, index: f.index, tone_rgb: f.tone_rgb, ...(f.population ? { population: f.population } : {}) }));
  const rows = Math.ceil((Math.max(-1, ...faces.map((f) => f.index)) + 1) / PHOTO_THUMBS.cols);
  return { faces, thumbs: { url: new URL(PHOTO_THUMBS.file, url).href, cols: PHOTO_THUMBS.cols, tile_px: PHOTO_THUMBS.tile_px,
    size_px: [PHOTO_THUMBS.cols * PHOTO_THUMBS.tile_px, rows * PHOTO_THUMBS.tile_px] } };
}

/** Fetch the catalog (and the face library's header from the people kit). */
export async function loadVisitorPerson({ dataBase, assetBase = null, storage = null, account = null, fetchFn = globalThis.fetch?.bind(globalThis),
  photoVault = null, createPhotoVault = null, tier = 'balanced' }) {
  const res = await fetchFn(new URL('humans/visitor_person.json', dataBase));
  if (!res.ok) throw Error(`visitor person: HTTP ${res.status}`);
  const catalog = await res.json();
  if (assetBase) {
    try {
      const kit = await (await fetchFn(new URL('humans/web/hm08_variation_kit.json', assetBase))).json();
      if (kit?.faces) catalog.faces = { ...kit.faces, base: new URL('humans/web/', assetBase).href };
    } catch { /* no faces to choose among: Auto only */ }
    // The photographed faces (T-3553): the same runtime.json the people layer reads
    // (human-variation.js loadVariationKit, so the browser has it already), unless the page
    // was opened with the photographs off.
    const off = typeof location !== 'undefined' && new URLSearchParams(location.search).get('photoFaces') === 'off';
    if (!off) {
      try {
        const url = new URL('humans/web/photo_faces/pilot/runtime.json', assetBase);
        const res = await fetchFn(url);
        if (res.ok) catalog.photoFaces = photoCatalog(await res.json(), url);
      } catch { /* the painted faces only */ }
    }
  }
  const person = createVisitorPerson({ catalog, storage, account, fetchFn, photoVault, createPhotoVault, tier });
  await person.sync();
  return person;
}
