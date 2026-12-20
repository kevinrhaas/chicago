#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// audit_likeness_provenance.mjs — T-4305 (people audit H19): every upgraded face, before rollout.
//
//   node tools/audit_likeness_provenance.mjs              print the audit (one JSON line per part)
//   node tools/audit_likeness_provenance.mjs --json FILE  ...and write the whole report (evidence) to FILE
//   node tools/audit_likeness_provenance.mjs --check      exit 1 on any failure, or if the open items
//                                                         differ from the register in either direction
//
// WHAT IS AN UPGRADED RECORD. Every face that is more than the kit's own library face:
//   * each row of the three photo-face catalogues the walk attaches (assets/humans/web/photo_faces/
//     pilot, children and historical: 320 + 64 + 27 rows when written), read from review.json and
//     held to the runtime.json the walk actually loads (its review_sha256);
//   * each person/year photographic mapping, exactly as T-3861's coverage audit (tools/photo_people.py,
//     PR #2478) reads it — own portraits, owner references and labelled stand-ins — and each person's
//     own skin sheet (data/humans/variation/skins/);
//   * each drawn or recorded person of 1812, 1835, 1871 and 1904, with the face the REAL
//     renderers/web/js/human-variation.js personVariation gives them through the published runtime
//     libraries and the T-4304 street table (tools/street_faces.mjs loadKit/personOf, reused).
//
// WHAT IS ASKED OF EACH (the acceptance of T-4305, as far as metadata can answer it):
//   rights    every source a face rests on resolves in data/sources/ and is public_domain,
//             no_known_restrictions or cleared; none is check_required, restricted or text_only. A
//             face whose PIXELS were sampled from an original recorded only for `geometry` (tracing)
//             is an open rights confirmation, not a failure and not a clearance (see the register).
//   label     every row has a label; a stand-in says STAND-IN in its label and on its card note.
//   children  no adult catalogue face, historical portrait or adult reference reaches anyone under 18,
//             by the seeded draw, the street table, a portrait binding or a visitor's pick.
//   overrides a person's own fitted face, own skin, recorded pick or visitor person is never replaced
//             by a generic face or a street reassignment; a historical resident can never be a town
//             preview target (PR #2602's photoTownEligibility, asked for every protected person).
//   grades    no inferred feature is labelled verified: a synthetic or stand-in face is graded
//             reconstructed; nothing is graded `verified`; a monochrome portrait's colours are never
//             attested on its own evidence; every front fit states that profile depth is reconstructed.
//   ages      a mapping whose scene age is not attested is reported as UNCERTAIN, with the seeded
//             number the walk uses named as such. It is never given an age here.
//
// THE REGISTER (data/humans/variation/likeness_provenance_register.json) declares the open items —
// unattested scene ages and pending rights confirmations — with their reasons. --check fails when a
// new one appears undeclared AND when a declared one is no longer open, so an uncertainty cannot be
// added or dropped silently: removing an entry is a reviewed change with its evidence. Nothing here
// grants clearance. Period and community review and rights confirmation of each upgraded likeness are
// human work; this tool records that none is on file and never writes `cleared` anywhere.
//
// It writes nothing inside the repository (photo_people.py is imported with -B and returns JSON).
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const ROOT_PATH = fileURLToPath(ROOT);
export const ERAS = ['1812', '1835', '1871', '1904'];
export const LIBRARIES = ['pilot', 'children', 'historical'];
export const PERMITTED = new Set(['public_domain', 'no_known_restrictions', 'cleared']);
export const REGISTER = 'data/humans/variation/likeness_provenance_register.json';
const WEB = 'assets/humans/web/';
const OVERCLAIM = new Set(['verified']);

const readJSON = (rel) => JSON.parse(fs.readFileSync(new URL(rel, ROOT), 'utf8'));
const exists = (rel) => fs.existsSync(new URL(rel, ROOT));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** A source record by id, or null (never a guess). */
export function sourceReader() {
  const cache = new Map();
  return (id) => {
    if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(id)) return null;
    if (!cache.has(id)) cache.set(id, exists(`data/sources/${id}.json`) ? readJSON(`data/sources/${id}.json`) : null);
    return cache.get(id);
  };
}

/** T-3861's person/year coverage audit, exactly as photo_people.py computes it (PR #2478). */
export function yearAudit() {
  const code = 'import sys,json; sys.path.insert(0,"tools"); import photo_people; sys.stdout.write(json.dumps(photo_people.audit()))';
  const r = spawnSync('python3', ['-B', '-c', code], { cwd: ROOT_PATH, encoding: 'utf8', maxBuffer: 256 << 20 });
  if (r.status !== 0) throw new Error(`photo_people.audit() failed: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

/** Every committed input the audit reads. Tests pass a mutated copy of this. */
export function loadInputs() {
  const libraries = {};
  for (const name of LIBRARIES) {
    const dir = `${WEB}photo_faces/${name}`;
    const bytes = fs.readFileSync(new URL(`${dir}/review.json`, ROOT));
    libraries[name] = { dir, review: JSON.parse(bytes), review_sha256: sha256(bytes),
      runtime: exists(`${dir}/runtime.json`) ? readJSON(`${dir}/runtime.json`) : null };
  }
  const skins = {};
  for (const f of fs.readdirSync(new URL('data/humans/variation/skins/', ROOT)).filter((f) => f.endsWith('.json')).sort())
    skins[f.slice(0, -5)] = readJSON(`data/humans/variation/skins/${f}`);
  const portraits = {};
  for (const f of fs.readdirSync(new URL('data/humans/variation/portraits/', ROOT)).filter((f) => f.endsWith('.json')).sort())
    portraits[f.slice(0, -5)] = readJSON(`data/humans/variation/portraits/${f}`);
  const references = Object.fromEntries((readJSON('data/humans/variation/person_photo_references.json').people ?? []).map((p) => [p.person_id, p]));
  return { libraries, skins, portraits, references, years: yearAudit(), source: sourceReader(),
    persons: personsByEra(),
    register: exists(REGISTER) ? readJSON(REGISTER) : null,
    streets: exists(`${WEB}photo_faces/streets.json`) ? readJSON(`${WEB}photo_faces/streets.json`) : null };
}

/** Each era's person rows, merged as humans.js merges them (tools/street_faces.mjs loadPersons). */
function personsByEra() {
  const main = readJSON(`${WEB}hm08_variation_persons.json`).persons, out = {};
  for (const era of ERAS) {
    const own = exists(`${WEB}hm08_variation_persons_${era}.json`) ? readJSON(`${WEB}hm08_variation_persons_${era}.json`).persons : {};
    out[era] = Object.fromEntries(Object.entries({ ...own, ...main }).filter(([, r]) => String(r.scene) === era));
  }
  return out;
}

const problem = (list, rule, id, why) => list.push({ rule, id, why });

/** A source id's standing: 'ok', or the reason it cannot carry a derived asset. */
function standing(source, id, use) {
  const s = source(id);
  if (!s) return `source ${id} has no record in data/sources/`;
  if (!PERMITTED.has(s.rights_status)) return `source ${id} is ${s.rights_status ?? 'unrecorded'}; no derivative is permitted`;
  if (s.asset_use === 'text_only') return `source ${id} permits text only`;
  if (use === 'texture' && s.asset_use !== 'texture') return `source ${id} is recorded for ${s.asset_use ?? 'cross_check'}, not texture`;
  return 'ok';
}

// ---- the three catalogues ---------------------------------------------------------------- //
export function auditCatalogues(I) {
  const problems = [], confirm = [], rows = [];
  for (const name of LIBRARIES) {
    const { review, review_sha256, runtime } = I.libraries[name];
    if (!runtime || runtime.review_sha256 !== review_sha256)
      problem(problems, 'runtime_not_audited', name, `${name}/runtime.json is not built from the review.json audited here; run node tools/photo_face_runtime.mjs`);
    if (!Array.isArray(review.limits) || !review.limits.some((l) => /profile depth/i.test(l)))
      problem(problems, 'limits_missing', name, `${name} does not state that profile depth from a front photograph is reconstructed`);
    const runtimeFaces = new Map((runtime?.faces ?? []).map((f) => [f.id, f]));
    for (const f of review.faces) {
      const id = `${name}:${f.id}`, h = f.historical ?? null;
      const row = { library: name, id: f.id, label: f.label ?? null, grade: f.grade, synthetic: f.synthetic, age: f.age,
        population: f.population ?? 'adult', source: f.source, rights: I.source(f.source)?.rights_status ?? null };
      // Rights: the texture record carries the pixels; every original it names must permit a derivative.
      const tex = standing(I.source, f.source, 'texture');
      if (tex !== 'ok') problem(problems, 'rights', id, tex);
      const originals = [...new Set([f.reference_source, h?.original_source].filter(Boolean))];
      row.originals = originals.map((o) => ({ id: o, rights: I.source(o)?.rights_status ?? null, asset_use: I.source(o)?.asset_use ?? null }));
      for (const o of originals) {
        const g = standing(I.source, o, 'geometry');
        if (g !== 'ok') { problem(problems, 'rights', id, g); continue; }
        // The pixels of a retained portrait are the original's; a processing record cannot widen its use.
        if (!f.synthetic && I.source(o).asset_use !== 'texture')
          confirm.push({ face: f.id, scene: h?.scene ?? null, original_source: o, recorded_use: I.source(o).asset_use,
            texture_record: f.source });
      }
      // Label.
      if (typeof f.label !== 'string' || !f.label.trim()) problem(problems, 'label', id, 'no label');
      if (h) {
        if (h.person_id !== f.id || !/^\d{4}$/.test(String(h.scene))) problem(problems, 'identity', id, 'historical binding does not name this exact person and scene');
        if (!['own_portrait', 'labelled_stand_in'].includes(h.identity_basis)) problem(problems, 'identity', id, `identity basis ${h.identity_basis}`);
        if (h.identity_basis === 'labelled_stand_in' || h.stand_in) {
          if (!/^STAND-IN/.test(h.stand_in?.label ?? '') || !/STAND-IN/.test(f.label ?? ''))
            problem(problems, 'label', id, 'a stand-in is not labelled STAND-IN on its face and its card');
          if (!(h.stand_in?.card_note ?? '').trim()) problem(problems, 'label', id, 'a stand-in has no card note');
          const rt = runtimeFaces.get(f.id)?.historical?.stand_in?.label;
          if (rt !== h.stand_in?.label) problem(problems, 'label', id, 'the runtime stand-in label differs from the review');
        }
      }
      // Grades: nothing inferred is shown as verified.
      if (OVERCLAIM.has(f.grade) || f.grade === 'attested') problem(problems, 'grade', id, `a fitted face is graded ${f.grade}`);
      if ((f.synthetic || h?.stand_in) && f.grade !== 'reconstructed') problem(problems, 'grade', id, `a ${f.synthetic ? 'synthetic' : 'stand-in'} face is graded ${f.grade}, not reconstructed`);
      if (h?.monochrome && !(h.limits ?? []).some((l) => /colour/i.test(l) && /not attest/i.test(l)))
        problem(problems, 'grade', id, 'a monochrome portrait does not state that its colours are not attested');
      // Populations: a child catalogue holds only children, the others only adults.
      const child = name === 'children';
      if (child ? !(f.population === 'child' && f.age >= 2 && f.age < 18) : !(f.age >= 18 && f.population !== 'child'))
        problem(problems, 'child', id, `${name} row of age ${f.age} (${f.population ?? 'adult'})`);
      rows.push(row);
    }
  }
  return { rows, problems, confirm };
}

// ---- person/year mappings (T-3861) and own skins ------------------------------------------- //
const STAND_IN = /^STAND-IN/;
function labelOf(I, key, year) {
  const face = I.libraries.historical.review.faces.find((f) => f.id === key && String(f.historical?.scene) === year);
  const portrait = String(I.portraits[key]?.scene) === year ? I.portraits[key] : null;
  const stand = face?.historical?.stand_in ?? portrait?.stand_in ?? I.references[key]?.stand_in ?? null;
  return { name: face?.label ?? null, stand_in: stand?.label ?? null, note: stand?.card_note ?? null };
}

export function auditMappings(I) {
  const problems = [], uncertain = [], rows = [];
  for (const r of I.years.people.filter((p) => p.mapped)) {
    const id = `${r.year}:${r.id}`, person = I.persons[r.year]?.[r.id] ?? null;
    const label = labelOf(I, r.id, r.year);
    const row = { year: r.year, id: r.id, name: r.name, kind: r.kind, active: r.active, source: r.source,
      rights: r.rights, asset_use: r.asset_use, label: label.stand_in ?? label.name, face_grade: person?.face?.grade ?? null,
      scene_age: null, reference_age: r.reference_age, human_review: 'pending' };
    if (!r.source || !PERMITTED.has(r.rights) || r.asset_use === 'text_only')
      problem(problems, 'rights', id, `mapped to ${r.source ?? 'no source'} (${r.rights ?? 'unrecorded'}, ${r.asset_use ?? 'no use'})`);
    for (const f of r.flags) if (/Source record missing|Rights require checking|text only|differs|no matching/.test(f)) problem(problems, 'rights', id, f);
    if (r.kind === 'own_portrait' ? !(label.name ?? '').trim() : !(STAND_IN.test(label.stand_in ?? '') && (label.note ?? '').trim()))
      problem(problems, 'label', id, r.kind === 'own_portrait' ? 'an own portrait has no labelled face record' : 'an owner reference or stand-in has no STAND-IN label and card note');
    // A stand-in or chosen reference is a reconstruction; an own portrait may be `attested` (a
    // captioned picture of the person exists, AGENTS rule 12's sense) but never `verified`.
    const g = person?.face?.grade;
    if (g && (OVERCLAIM.has(g) || (r.kind !== 'own_portrait' && g !== 'reconstructed')))
      problem(problems, 'grade', id, `a ${r.kind} face is graded ${g}`);
    const portrait = I.portraits[r.id];
    if (g === 'attested' && !(portrait?.not_modelled ?? []).length) problem(problems, 'grade', id, 'an attested face states nothing it does not model');
    const mono = I.libraries.historical.review.faces.find((f) => f.id === r.id)?.historical?.monochrome;
    for (const k of ['complexion', 'eyes', 'hair']) {
      const l = person?.looks?.[k];
      if (mono && l && (l.grade === 'attested' || OVERCLAIM.has(l.grade)) && !(l.sources ?? []).some((s) => s !== r.source))
        problem(problems, 'grade', id, `${k} is graded ${l.grade} from a monochrome photograph alone`);
    }
    // Ages. Only the person record's own age with a source counts; a number elsewhere (the review's
    // scene_age, the walk's seeded draw) is not evidence, so anything else is uncertain and stays so.
    const age = person?.age ?? null, attested = Number.isFinite(age?.years) && (age.sources ?? []).length ? age.years : null;
    row.scene_age = attested;
    row.scene_age_grade = attested == null ? null : age.grade;
    if (attested == null) {
      if (!r.flags.some((f) => /Scene age is not attested/.test(f))) problem(problems, 'age', id, 'scene age unattested but not flagged');
      const stored = I.libraries.historical.review.faces.find((f) => f.id === r.id && String(f.historical?.scene) === r.year)?.historical?.scene_age;
      uncertain.push({ person_id: r.id, scene: r.year, name: r.name, reference_age: r.reference_age,
        runtime_estimate: Number.isFinite(stored) ? Math.round(stored * 10) / 10 : null, flag: r.flags.find((f) => /Scene age/.test(f)) ?? null });
      row.scene_age = 'unattested';
    } else if (attested < 18) problem(problems, 'child', id, `scene age ${attested}: an adult reference on a child`);
    if (Number.isFinite(r.reference_age) && r.reference_age < 18 && attested != null && attested >= 18)
      problem(problems, 'child', id, `reference age ${r.reference_age} for an adult`);
    rows.push(row);
  }
  for (const [key, s] of Object.entries(I.skins)) {
    const id = `skin:${key}`;
    if (s.person_id !== key) problem(problems, 'identity', id, `skin names ${s.person_id}`);
    const st = standing(I.source, s.source, 'texture');
    if (st !== 'ok') problem(problems, 'rights', id, st);
    if (s.grade !== 'reconstructed') problem(problems, 'grade', id, `an owner stand-in skin is graded ${s.grade}`);
    if (!(s.liberty ?? '').trim()) problem(problems, 'label', id, 'a skin sheet names no liberty');
  }
  const unmapped = I.years.people.filter((p) => !p.mapped && (p.stored_portrait || p.available_portrait_references) && !p.alias_of)
    .map((p) => ({ year: p.year, id: p.id, name: p.name, why: 'stored portrait not mapped; not promoted here' }));
  return { rows, problems, uncertain, unmapped, summary: I.years.summary };
}

// ---- what the walk draws, every era ------------------------------------------------------- //
/** `people`: street_faces personOf rows ({key, era, v, ...}) with their records. */
export function auditRuntime({ people, records, portraits, streets }) {
  const problems = [], eras = {};
  const portraitOf = new Map(portraits.filter((f) => f.historical.active_cast && !f.historical.superseded_by_skin)
    .map((f) => [`${f.historical.scene}:${f.id}`, f]));
  const moved = new Set(Object.values(streets?.libraries ?? {}).flatMap((l) => Object.keys(l.people ?? l.assign ?? {})));
  for (const p of people) {
    const r = records[p.era][p.key], f = p.v.photoFace, id = `${p.era}:${p.key}`;
    const E = eras[p.era] ??= { people: 0, children: 0, child_faces: 0, generic: 0, portraits: 0, own_or_skin: 0, chosen: 0, faces: new Set() };
    E.people++;
    const own = !!r.face?.values || !!r.skin, chosen = !!r.looks?.face_pick || !!r.visitor;
    if (p.v.age < 18) {
      E.children++;
      if (f && (f.population !== 'child' || !(f.age < 18) || f.historical)) problem(problems, 'child', id, `age ${Math.round(p.v.age)} drawn with ${f.id} (age ${f.age}, ${f.population ?? 'adult'})`);
      else if (f) E.child_faces++;
    }
    if (f?.historical) {
      E.portraits++;
      if (f.id !== p.key || String(f.historical.scene) !== p.era) problem(problems, 'identity', id, `wears ${f.id}'s portrait`);
    } else if (f && (own || (chosen && !(r.visitor && f.id === r.looks?.face_pick))))
      problem(problems, 'override', id, `a ${own ? 'fitted face or skin' : 'chosen face'} is replaced by generic ${f.id}`);
    else if (f) { E.generic++; E.faces.add(f.id); }
    if (own) E.own_or_skin++;
    if (chosen) E.chosen++;
    const bound = portraitOf.get(id);
    if (bound && !r.skin && !r.looks?.face_pick && f?.id !== p.key) problem(problems, 'override', id, 'its own portrait is not applied');
    if (moved.has(p.key) && (own || chosen || f?.historical)) problem(problems, 'override', id, 'the street table reassigns a protected face');
  }
  for (const E of Object.values(eras)) { E.distinct_generic_faces = E.faces.size; delete E.faces; }
  return { eras, problems };
}

/** PR #2602's visitor protections, asked of every protected person and every catalogue face. */
export function auditVisitor({ V, T, kit, header, catalog, normalChoice, resolveHumanIdentity, protectedPeople }) {
  const problems = [], counts = { town_refusals: 0, pick_refusals: 0, eras: 0 };
  for (const era of ERAS) for (const sex of ['male', 'female']) {
    let actor;
    try {
      const data = T.photoTownExtra({ choice: normalChoice({ ...catalog.defaults, sex, photo_template: 'a'.repeat(64) }, catalog),
        catalog, year: era, position: { e: 0, n: 0, yaw: 0 }, header, sex, id: `hi_h19_audit_${era}_${sex}` });
      actor = { id: data.instance.id, instance: data.instance, identity: resolveHumanIdentity(data.instance, { profiles: [data.profile] }),
        personId: null, person: null, appearanceRecord: structuredClone(data.base) };
    } catch (e) { problem(problems, 'visitor', `${era}:${sex}`, `no anonymous preview target could be made: ${e.message}`); continue; }
    if (!T.photoTownEligibility(actor, { year: era, header, sex }).ok) { problem(problems, 'visitor', `${era}:${sex}`, 'the anonymous control is refused'); continue; }
    counts.eras++;
    for (const key of protectedPeople[era] ?? []) {
      for (const marked of [{ ...actor, instance: { ...actor.instance, person_id: key } }, { ...actor, personId: key }]) {
        const r = T.photoTownEligibility(marked, { year: era, header, sex });
        if (r.ok) problem(problems, 'override', `${era}:${key}`, 'a historical resident can be a town preview target');
        else counts.town_refusals++;
      }
    }
  }
  // A visitor's pick stays in its own age group; a record's own pick is never replaced by a seeded face.
  for (const [P, age] of [[kit.photoFaces, 12], [kit.photoChildren, 30]]) for (const f of P.faces) {
    if (V.photoFaceFor(kit, { key: 'h19-visitor', sex: f.sex, age, pick: f.id, visitor: true }) !== null)
      problem(problems, 'child', f.id, `a visitor aged ${age} can pick ${f.population ?? 'adult'} face ${f.id}`);
    else counts.pick_refusals++;
  }
  for (const f of kit.photoFaces.faces) {
    if (V.photoFaceFor(kit, { key: 'h19-visitor', sex: f.sex, age: 40, pick: f.id, visitor: true })?.id !== f.id)
      problem(problems, 'override', f.id, "a visitor's own pick is not honoured");
    if (V.photoFaceFor(kit, { key: 'h19-record', sex: f.sex, age: 40, pick: f.id }) !== null)
      problem(problems, 'override', f.id, "a record's pick is replaced by the seeded draw");
  }
  return { counts, problems };
}

// ---- the register ------------------------------------------------------------------------ //
export function compareRegister(register, { uncertain, confirm }) {
  const problems = [];
  if (!register) return [{ rule: 'register', id: REGISTER, why: 'missing' }];
  if (register.clearance_granted !== false) problem(problems, 'register', REGISTER, 'the register must say clearance_granted: false; this audit cannot grant it');
  const pairs = [['uncertain_scene_age', uncertain, (x) => `${x.scene}:${x.person_id}`],
    ['rights_confirmation', confirm, (x) => `${x.scene}:${x.face}:${x.original_source}`]];
  for (const [list, open, key] of pairs) {
    const held = new Map((register[list] ?? []).map((x) => [key(x), x])), now = new Set(open.map(key));
    for (const x of register[list] ?? []) if (!(x.why ?? '').trim()) problem(problems, 'register', key(x), `${list} entry gives no reason`);
    for (const k of now) if (!held.has(k)) problem(problems, 'register', k, `open ${list} item is not declared in ${REGISTER}`);
    for (const k of held.keys()) if (!now.has(k)) problem(problems, 'register', k, `${list} entry is no longer open: remove it with the evidence that resolved it`);
  }
  return problems;
}

// ---- the whole audit ---------------------------------------------------------------------- //
export async function audit(I = loadInputs()) {
  const S = await import(new URL('tools/street_faces.mjs', ROOT));
  const T = await import(new URL('renderers/web/js/photo-town-preview.js', ROOT));
  const { normalChoice } = await import(new URL('renderers/web/js/visitor-person.js', ROOT));
  const { resolveHumanIdentity } = await import(new URL('renderers/web/js/human-identity.js', ROOT));
  const kit = S.loadKit(), records = S.loadPersons();
  const people = ERAS.flatMap((era) => Object.entries(records[era]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, r]) => S.personOf(kit, era, k, r)));
  const catalogues = auditCatalogues(I), mappings = auditMappings(I);
  const runtime = auditRuntime({ people, records, portraits: I.libraries.historical.review.faces, streets: I.streets });
  const protectedPeople = {};
  for (const p of people) {
    const r = records[p.era][p.key];
    if (r.face?.values || r.skin || r.looks?.face_pick || p.v.photoFace?.historical) (protectedPeople[p.era] ??= []).push(p.key);
  }
  const visitor = auditVisitor({ V: S.V, T, kit, header: kit.header, catalog: readJSON('data/humans/visitor_person.json'),
    normalChoice, resolveHumanIdentity, protectedPeople });
  const register = compareRegister(I.register, { uncertain: mappings.uncertain, confirm: catalogues.confirm });
  let build = null;
  try { build = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT_PATH, encoding: 'utf8' }).trim(); } catch { /* not a checkout */ }
  const problems = [...catalogues.problems, ...mappings.problems, ...runtime.problems, ...visitor.problems, ...register];
  return {
    format: 'chicago4d_likeness_provenance_audit_v1', ticket: 'T-4305', build,
    not_a_reading: 'A check of committed metadata and of the real runtime face selection; no new identification, archival reading or rights determination.',
    settings: { libraries: Object.fromEntries(LIBRARIES.map((n) => [n, { faces: I.libraries[n].review.faces.length, review_sha256: I.libraries[n].review_sha256 }])),
      permitted_rights: [...PERMITTED], street_table: !!I.streets, register: REGISTER },
    catalogues: { rows: catalogues.rows.length, by_library: Object.fromEntries(LIBRARIES.map((n) => [n, tally(catalogues.rows.filter((r) => r.library === n))])) },
    mappings: { rows: mappings.rows, unmapped_portraits: mappings.unmapped, coverage: mappings.summary },
    runtime: runtime.eras, visitor: visitor.counts,
    open: { uncertain_scene_age: mappings.uncertain, rights_confirmation: catalogues.confirm },
    human_review: { status: 'pending', clearance_granted: false,
      why: 'No period, community or rights review of any upgraded likeness is recorded in this repository. Metadata can show a record is consistent; it cannot clear it.' },
    limitations: [
      'Rights are read from data/sources records as committed; no archive statement was re-read and no rights were confirmed.',
      'A label is checked in the records the card reads; what a visitor sees on screen was not captured here.',
      'Runtime faces are those personVariation gives through the published runtime libraries; level-of-detail swaps and live page loading are not exercised.',
      'Scene ages are the population records\u2019; an unattested age is reported, never estimated.',
      'Local repetition of generic faces is measured by tools/street_faces.mjs (T-4304), not here.',
    ],
    problems,
  };
}

function tally(rows) {
  const t = { faces: rows.length, by_source: {}, by_grade: {}, by_rights: {} };
  for (const r of rows) for (const [k, v] of [['by_source', r.source], ['by_grade', r.grade], ['by_rights', r.rights]]) t[k][v] = (t[k][v] ?? 0) + 1;
  return t;
}

async function main() {
  const args = process.argv.slice(2), jsonAt = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
  const report = await audit();
  console.log(JSON.stringify({ catalogue_rows: report.catalogues.rows, ...Object.fromEntries(Object.entries(report.catalogues.by_library).map(([k, v]) => [k, v.by_rights])) }));
  console.log(JSON.stringify({ mapped: report.mappings.rows.length, unmapped_portraits: report.mappings.unmapped_portraits.length }));
  for (const [era, e] of Object.entries(report.runtime)) console.log(JSON.stringify({ era, ...e }));
  console.log(JSON.stringify({ visitor: report.visitor }));
  for (const u of report.open.uncertain_scene_age) console.log(`UNCERTAIN ${u.scene} ${u.name}: scene age not attested (reference age ${u.reference_age}; the walk's seeded estimate ${u.runtime_estimate} is not a fact)`);
  console.log(`OPEN rights confirmations: ${report.open.rights_confirmation.length} portrait textures sampled from originals recorded for geometry only`);
  console.log('HUMAN REVIEW: pending for every upgraded likeness; this check grants no clearance.');
  if (jsonAt) fs.writeFileSync(jsonAt, `${JSON.stringify(report, null, 1)}\n`);
  for (const p of report.problems) console.error(`FAIL ${p.rule} ${p.id}: ${p.why}`);
  if (args.includes('--check')) {
    if (report.problems.length) { console.error(`likeness provenance: ${report.problems.length} problem(s)`); process.exit(1); }
    console.log(`PASS: ${report.catalogues.rows} catalogue faces and ${report.mappings.rows.length} person/year mappings resolve to permitted sources and labels; no adult face reaches a child and no personal or visitor face is replaced in any era; ${report.open.uncertain_scene_age.length} unattested ages and ${report.open.rights_confirmation.length} rights confirmations stay declared open`);
  }
}

if (import.meta.url === new URL(process.argv[1], 'file://').href) await main();
