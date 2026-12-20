#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4305: tools/audit_likeness_provenance.mjs refuses each thing it exists to refuse. Every case
// breaks an in-memory copy of the committed inputs; nothing on disk is written.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url);
const three = new URL('renderers/web/vendor/three-0.185.1/three.module.js', root).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three, shortCircuit: true } : next(s, c)) });
const A = await import(new URL('tools/audit_likeness_provenance.mjs', root));
const base = A.loadInputs();
const copy = (I, patch = {}) => ({ ...structuredClone({ ...I, source: null }), source: I.source, ...patch });
const rules = (list) => list.map((p) => p.rule);
let n = 0;
const fires = (list, rule, why) => { assert(rules(list).includes(rule), `${why}: expected a ${rule} problem, got ${JSON.stringify(list.slice(0, 3))}`); n++; };

// The committed inputs are clean, and the two ages the 16 December review named stay uncertain.
const C = A.auditCatalogues(base), M = A.auditMappings(base);
assert.deepEqual(C.problems, [], 'the catalogues as committed');
assert.deepEqual(M.problems, [], 'the mappings as committed');
assert.deepEqual(A.compareRegister(base.register, { uncertain: M.uncertain, confirm: C.confirm }), [], 'the register as committed');
assert.equal(C.rows.length, base.libraries.pilot.review.faces.length + base.libraries.children.review.faces.length + base.libraries.historical.review.faces.length);
const uncertain = M.uncertain.map((u) => u.person_id).sort();
for (const id of ['pa1904_mckinlock_george_a', 'pa1904_walker_henry_h']) assert(uncertain.includes(id), `${id} keeps its unattested-age flag`);
for (const r of M.rows) assert.equal(r.human_review, 'pending', 'no mapping is reported as reviewed');
assert.equal(base.register.clearance_granted, false);
n += 6;

// Catalogues.
{ const I = copy(base); I.libraries.pilot.review.faces[0].age = 12; fires(A.auditCatalogues(I).problems, 'child', 'an adult catalogue holding a child'); }
{ const I = copy(base); I.libraries.children.review.faces[0].age = 30; fires(A.auditCatalogues(I).problems, 'child', 'the child catalogue holding an adult'); }
{ const I = copy(base); I.libraries.pilot.review.faces[3].grade = 'attested'; fires(A.auditCatalogues(I).problems, 'grade', 'a synthetic face graded attested'); }
{ const I = copy(base); I.libraries.historical.review.faces[0].grade = 'verified'; fires(A.auditCatalogues(I).problems, 'grade', 'a portrait graded verified'); }
{ const I = copy(base); I.libraries.pilot.review.faces[5].label = ''; fires(A.auditCatalogues(I).problems, 'label', 'an unlabelled face'); }
{ const I = copy(base), f = I.libraries.historical.review.faces.find((x) => x.historical.stand_in);
  f.historical.stand_in.label = 'Owner reference'; fires(A.auditCatalogues(I).problems, 'label', 'a stand-in without STAND-IN'); }
{ const I = copy(base), f = I.libraries.historical.review.faces.find((x) => x.historical.monochrome);
  f.historical.limits = []; fires(A.auditCatalogues(I).problems, 'grade', 'a monochrome portrait silent on colour'); }
{ const I = copy(base); I.libraries.historical.runtime.review_sha256 = '0'.repeat(64); fires(A.auditCatalogues(I).problems, 'runtime_not_audited', 'a stale runtime file'); }
for (const status of ['check_required', 'restricted']) {
  const real = base.source, I = copy(base, { source: (id) => (id === 'synthetic_photo_faces_256_2026' ? { ...real(id), rights_status: status } : real(id)) });
  fires(A.auditCatalogues(I).problems, 'rights', `a ${status} texture source`);
}
{ const real = base.source, I = copy(base, { source: (id) => (id === 'witherspoon_men_of_illinois_1902' ? { ...real(id), asset_use: 'text_only' } : real(id)) });
  fires(A.auditCatalogues(I).problems, 'rights', 'a text-only original'); }
{ const real = base.source, I = copy(base, { source: (id) => (id === 'synthetic_photo_face_children_2026' ? null : real(id)) });
  fires(A.auditCatalogues(I).problems, 'rights', 'a missing source record'); }

// Mappings.
{ const I = copy(base), r = I.years.people.find((p) => p.id === 'pa1904_mckinlock_george_a');
  r.flags = r.flags.filter((f) => !/Scene age/.test(f)); fires(A.auditMappings(I).problems, 'age', 'an unattested age with its flag removed'); }
{ const I = copy(base); I.persons[1904].glessner_john_j.age = { years: 12, grade: 'attested', sources: ['x'] };
  fires(A.auditMappings(I).problems, 'child', 'a portrait mapped to a child'); }
{ const I = copy(base), key = 'pa1904_glessner_john_j_c1900_august_billings'; I.persons[1904][key].face.grade = 'attested';
  fires(A.auditMappings(I).problems, 'grade', 'a stand-in face graded attested'); }
{ const I = copy(base), key = 'pa1904_mckinlock_george_a'; I.persons[1904][key].looks.eyes.grade = 'attested';
  fires(A.auditMappings(I).problems, 'grade', 'an eye colour attested from a monochrome photograph alone'); }
{ const I = copy(base), key = 'pa1904_grey_w_l'; delete I.portraits[key].stand_in; fires(A.auditMappings(I).problems, 'label', 'an owner reference without its STAND-IN label'); }
{ const I = copy(base), f = I.libraries.historical.review.faces.find((x) => x.id === 'glessner_john_j'); f.label = ' ';
  fires(A.auditMappings(I).problems, 'label', 'an own portrait without its label'); }
{ const I = copy(base), r = I.years.people.find((p) => p.mapped); r.rights = 'check_required'; fires(A.auditMappings(I).problems, 'rights', 'a mapping to an uncleared source'); }
{ const I = copy(base), key = Object.keys(I.skins)[0]; I.skins[key].grade = 'attested'; fires(A.auditMappings(I).problems, 'grade', 'an owner stand-in skin graded attested'); }

// The register: an open item can be neither added nor dropped without saying so, nor cleared here.
{ const R = structuredClone(base.register); R.uncertain_scene_age.pop(); fires(A.compareRegister(R, { uncertain: M.uncertain, confirm: C.confirm }), 'register', 'an undeclared uncertainty'); }
{ const R = structuredClone(base.register); R.uncertain_scene_age.push({ person_id: 'x', scene: '1904', why: 'y' }); fires(A.compareRegister(R, { uncertain: M.uncertain, confirm: C.confirm }), 'register', 'a declared item no longer open'); }
{ const R = structuredClone(base.register); R.rights_confirmation[0].why = ''; fires(A.compareRegister(R, { uncertain: M.uncertain, confirm: C.confirm }), 'register', 'an entry with no reason'); }
{ const R = structuredClone(base.register); R.clearance_granted = true; fires(A.compareRegister(R, { uncertain: M.uncertain, confirm: C.confirm }), 'register', 'the register claiming clearance'); }
fires(A.compareRegister(null, { uncertain: [], confirm: [] }), 'register', 'no register');

// What the walk draws (synthetic rows: the real ones are the --check step's).
const adult = { id: 'pilot_01', age: 24, sex: 'male' }, kid = { id: 'child_photo_01', age: 6, population: 'child' };
const portrait = { id: 'p1', historical: { scene: '1904', active_cast: true } };
const run = (people, records, streets = null, portraits = [portrait]) => A.auditRuntime({ people, records, portraits, streets }).problems;
fires(run([{ key: 'k', era: '1871', v: { age: 9, photoFace: adult } }], { 1871: { k: {} } }), 'child', 'an adult face on a child');
fires(run([{ key: 'k', era: '1904', v: { age: 9, photoFace: { ...portrait, id: 'k', age: 40 } } }], { 1904: { k: {} } }), 'child', 'a portrait on a child');
assert.deepEqual(run([{ key: 'k', era: '1835', v: { age: 9, photoFace: kid } }], { 1835: { k: {} } }), [], 'a child face on a child');
fires(run([{ key: 'k', era: '1904', v: { age: 40, photoFace: adult } }], { 1904: { k: { face: { values: {} } } } }), 'override', 'a fitted face replaced');
fires(run([{ key: 'k', era: '1904', v: { age: 40, photoFace: adult } }], { 1904: { k: { skin: {} } } }), 'override', 'a skin replaced');
fires(run([{ key: 'k', era: '1904', v: { age: 40, photoFace: adult } }], { 1904: { k: { looks: { face_pick: 'pilot_02' } } } }), 'override', 'a recorded pick replaced');
assert.deepEqual(run([{ key: 'k', era: '1904', v: { age: 40, photoFace: adult } }], { 1904: { k: { visitor: true, looks: { face_pick: 'pilot_01' } } } }), [], "a visitor's own pick");
fires(run([{ key: 'p1', era: '1904', v: { age: 50, photoFace: adult } }], { 1904: { p1: {} } }), 'override', 'an own portrait not applied');
fires(run([{ key: 'k', era: '1904', v: { age: 50, photoFace: { ...portrait } } }], { 1904: { k: {} } }), 'identity', "someone else's portrait");
fires(run([{ key: 'k', era: '1904', v: { age: 50, photoFace: null } }], { 1904: { k: { skin: {} } } }, { libraries: { pilot: { assign: { k: 'pilot_02' } } } }), 'override', 'a street reassignment of a protected person');
n += 2;

// PR #2602's protections, against stand-ins that break them.
const kit = { photoFaces: { faces: [adult] }, photoChildren: { faces: [kid] } };
const visitorWith = (T, V) => A.auditVisitor({ V, T, kit, header: {}, catalog: { defaults: {} }, normalChoice: (x) => x,
  resolveHumanIdentity: () => ({}), protectedPeople: { 1904: ['p1'] } }).problems;
const T = (refuse) => ({ photoTownExtra: () => ({ instance: { id: 'hi_x' }, profile: {}, base: {} }),
  photoTownEligibility: (a) => ({ ok: !(refuse && (a.instance.person_id || a.personId)) }) });
const Vgood = { photoFaceFor: (k, q) => (q.pick && q.visitor && (q.age < 18) === (q.pick === kid.id) ? { id: q.pick } : null) };
assert.deepEqual(visitorWith(T(true), Vgood), [], 'the protections as the walk holds them');
fires(visitorWith(T(false), Vgood), 'override', 'a historical resident accepted as a town preview target');
fires(visitorWith(T(true), { photoFaceFor: (k, q) => (q.pick && q.visitor ? { id: q.pick } : null) }), 'child', 'a child visitor picking an adult face');
fires(visitorWith(T(true), { photoFaceFor: (k, q) => (q.pick ? { id: q.pick } : null) }), 'override', "a record's pick replaced");
n += 1;
console.log(`PASS: the likeness provenance audit refuses each failure it is for (${n} cases), keeps McKinlock's and Walker's ages uncertain, and grants no clearance`);
