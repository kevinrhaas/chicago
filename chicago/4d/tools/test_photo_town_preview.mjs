#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** Exact anonymous eligibility, native profile contracts and asynchronous URL lease retirement. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const here = new URL('../', import.meta.url);
// A sparse worker may read the integration checkout's unchanged fixtures; CI uses its own.
const fixtures = process.env.PHOTO_TOWN_FIXTURES ? pathToFileURL(path.resolve(process.env.PHOTO_TOWN_FIXTURES) + path.sep) : here;
const read = rel => JSON.parse(fs.readFileSync(new URL(rel, fixtures), 'utf8'));
const vendor = new URL('renderers/web/vendor/three-0.185.1/', fixtures).href;
const hooks = registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const { photoTownEligibility: eligible, photoTownRecord: overlay, photoTownExtra: extra, createPhotoTownSession: session,
  PHOTO_TOWN_EXTRA_PREFIX } = await import('../renderers/web/js/photo-town-preview.js');
const { normalChoice } = await import('../renderers/web/js/visitor-person.js');
const { resolveHumanIdentity } = await import('../renderers/web/js/human-identity.js');
const { summaryLine } = await import('../renderers/web/js/person-settings.js');
hooks.deregister();
const catalog = read('data/humans/visitor_person.json'), header = read('assets/humans/web/hm08_variation_kit.json');
const copy = value => value == null ? value : structuredClone(value);
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const tick = () => new Promise(resolve => setImmediate(resolve));
const packageId = 'a'.repeat(64);
let assertions = 0;
const ok = (value, why) => { assert.ok(value, why); assertions++; };
const same = (a, b, why) => { assert.deepEqual(a, b, why); assertions++; };
const choice = normalChoice({ ...catalog.defaults, photo_template: packageId }, catalog);
const pose = { e: 123, n: -456, yaw: -Math.PI / 2 };
const template = { id: packageId, sex: 'male', base_body: 'glessner_john_j_1904', reference_age: 45, tier: 'full',
  face: { values: { nose_length: .1, 'head_shape.option': 1 }, build: { weight: .2, neck_width: -.1 } },
  skin: { map: 'blob:private-main', front: { map: 'blob:private-front' } } };
const summary = summaryLine(catalog, choice, { outfit: { label: 'Period outfit' } }, { label: 'Imported fitted face' });
ok(summary.includes('Imported fitted face') && summary.includes('Period outfit') && !summary.includes('Middle-aged') && !summary.includes('Light'), 'fitted settings summary uses the file, not stale chosen age/complexion');

function made(year = '1904', sex = 'male', id = 'hi_test_anonymous_1904') {
  return extra({ choice: normalChoice({ ...choice, sex }, catalog), catalog, year, position: pose, header, sex, id });
}
function actorFor(data = made(), events = []) {
  const actor = { id: data.instance.id, instance: data.instance, identity: resolveHumanIdentity(data.instance, { profiles: [data.profile] }),
    personId: null, person: null, appearanceRecord: copy(data.base), e: data.instance.placement.local_e, n: data.instance.placement.local_n,
    route: [{ e: 1, n: 2 }], actions: {}, disposed: false, replacements: [], lods: [],
    async replaceAppearance(record) { events.push('replace'); this.replacements.push(copy(record)); this.appearanceRecord = copy(record); await this.replaceGate?.promise; return !this.disposed; },
    async whenSettled() { events.push('settle'); await this.settleGate?.promise; },
    async setLod(lod) { this.lods.push(lod); events.push('lod:' + lod); },
    dispose() { this.disposed = true; events.push('dispose'); } };
  return actor;
}
function fixture({ data = made(), events = [], tier = 'full', acquire = null } = {}) {
  const actor = actorFor(data, events), actors = new Map([[actor.id, actor]]), leases = [], listeners = new Set();
  const peopleTable = Object.freeze({ untouched: Object.freeze({ sex: 'female' }) });
  const layer = { tier, assets: { variation: async () => ({ kit: { header }, persons: peopleTable }) }, get: id => actors.get(id),
    get actors() { return [...actors.values()]; },
    add(instance, options) { events.push('add'); const x = actorFor({ instance, profile: options.profile, base: options.variationRecord }, events); actors.set(x.id, x); return x; },
    remove(id) { events.push('remove'); const x = actors.get(id); x?.dispose(); actors.delete(id); return !!x; } };
  const person = { choice: copy(choice), catalog, photoTemplate: { id: packageId, tier, sex: 'male' },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async acquirePhotoTemplate(detail, year) {
      events.push('acquire:' + detail); if (acquire) await acquire.promise;
      const lease = { template: { ...copy(template), tier: detail }, choice: copy(this.choice), releaseCount: 0,
        async release() { events.push('release'); this.releaseCount++; } };
      leases.push(lease); return lease;
    },
    change(patch) { this.choice = { ...this.choice, ...patch }; for (const fn of listeners) fn(this.choice); },
    notify() { for (const fn of listeners) fn(this.choice); } };
  const preview = session({ person, humans: () => layer, position: () => pose, year: '1904' });
  return { actor, actors, layer, person, preview, events, leases, listeners, peopleTable };
}

// The extra is accepted by the actual anonymous resolver and both canonical schemas,
// on every year/body the real visitor catalog offers. It is not a resident record.
const schemaCases = [];
for (const year of catalog.years) for (const sex of ['male', 'female']) {
  const data = made(year, sex, `${PHOTO_TOWN_EXTRA_PREFIX}${year}_${sex}`);
  const identity = resolveHumanIdentity(data.instance, { sceneId: year, profiles: [data.profile] });
  same(identity.kind, 'anonymous', `${year}/${sex}: actual identity resolver accepts the ephemeral profile`);
  same(data.instance.considered_person_ids, [], 'explicitly anonymous; no resident chosen or claimed');
  ok(!Object.hasOwn(data.instance, 'person_id') && !data.base.visitor && !data.base.photo_template, 'no person linkage, avatar marker or fitted bytes in the base row');
  ok(data.instance.fallback_basis.includes('No historical resident was selected or claimed'), 'local reconstruction basis is explicit');
  same(data.instance.placement.heading_deg, 270, 'extra faces the visitor, derived from native walker yaw');
  ok(Math.abs(data.instance.placement.local_e - 126.2) < 1e-9 && Math.abs(data.instance.placement.local_n + 456) < 1e-9, 'extra is3.2m in the actual view direction');
  schemaCases.push(data);
}
execFileSync('python3', ['-c', `import json,sys,jsonschema
from pathlib import Path
p=Path(sys.argv[1]); rows=json.load(sys.stdin)
for row in rows:
 jsonschema.validate(row['instance'],json.loads((p/'data/humans/human_instance.schema.json').read_text()))
 jsonschema.validate(row['profile'],json.loads((p/'data/humans/human_role_profile.schema.json').read_text()))
print('canonical instance/profile schemas:',len(rows))`, new URL('.', fixtures).pathname], { input: JSON.stringify(schemaCases), stdio: ['pipe', 'pipe', 'pipe'] });
assertions++;
const choiceBefore = copy(choice), catalogBefore = copy(catalog);
made(); same(choice, choiceBefore, 'building an extra does not mutate the visitor choice'); same(catalog, catalogBefore, 'nor the historical wardrobe catalog');
assert.throws(() => extra({ choice, catalog, year: '1905', position: pose, header, sex: 'male', id: 'hi_test' }), /year/); assertions++;
assert.throws(() => extra({ choice, catalog, year: '1904', position: { e: NaN, n: 0, yaw: 0 }, header, sex: 'male', id: 'hi_test' }), /on foot/); assertions++;

// Adversarial target checks: an anonymous label never overrides person/owner/date/body facts.
const allowed = actorFor();
ok(eligible(allowed, { year: '1904', header, sex: 'male' }).ok, 'canonical anonymous adult is eligible');
const refusals = [
  ['named identity', a => { a.identity.kind = 'person'; }],
  ['actor resident', a => { a.personId = 'glessner_john_j'; }],
  ['instance resident property even null', a => { a.instance.person_id = null; }],
  ['identity resident', a => { a.identity.person = { id: 'historical' }; }],
  ['avatar', a => { a.appearanceRecord.visitor = true; }],
  ['actor owner', a => { a.ownerId = 'private'; }],
  ['vehicle owner', a => { a.vehicle_owner = 'private'; }],
  ['actor resident link', a => { a.resident_id = 'historical'; }],
  ['instance claim', a => { a.instance.claim = null; }],
  ['nested ownership', a => { a.instance.provenance.ownership = {}; }],
  ['resident link', a => { a.instance.resident_id = 'historical'; }],
  ['resident record', a => { a.appearanceRecord.record = 'data/residents_1904/households/historical.json'; }],
  ['resident card', a => { a.instance.interaction.opens = 'resident_card'; }],
  ['nonadult profile', a => { a.identity.profile.age_group = 'child'; }],
  ['not fallback only', a => { a.identity.profile.fallback_only = false; }],
  ['profile mismatched', a => { a.instance.anonymous_profile_id = 'anonymous_other'; }],
  ['scene mismatched', a => { a.instance.scene = '1835'; }],
  ['unknown role', a => { a.instance.role = a.identity.role = 'owner'; a.identity.profile.roles = ['owner']; }],
  ['malformed roles', a => { a.identity.profile.roles = {}; }],
  ['malformed asset list', a => { a.identity.profile.eligible_assets = {}; }],
  ['unknown contract', a => { a.instance.contract_version = 2; }],
  ['period mismatched', a => { a.identity.profile.period.latest_year = 1903; }],
  ['outfit mismatched', a => { a.identity.profile.eligible_assets = []; }],
  ['missing basis', a => { a.instance.fallback_basis = ''; }],
  ['missing considered list', a => { delete a.instance.considered_person_ids; }],
  ['asset juvenile', a => { a.instance.appearance.asset_id = 'child_boy_1904'; a.identity.profile.eligible_assets[0].asset_id = 'child_boy_1904'; }],
  ['disposed', a => { a.disposed = true; }],
];
for (const [name, mutate] of refusals) { const actor = actorFor(); mutate(actor); ok(!eligible(actor, { year: '1904', header, sex: 'male' }).ok, name + ' refused'); }
ok(!eligible(allowed, { year: '1904', header, sex: 'female' }).ok, 'body calibration mismatch refused using actual kit asset sex');
ok(!eligible(allowed, { year: '1904', header, otherOwner: true }).ok, 'another local preview owner refused');

// Appearance overlay uses the selected private fitted skin, not a generic library/tint;
// the original clothes, hair and bounded body build remain separate immutable snapshots.
const base = copy(allowed.appearanceRecord), baseBefore = copy(base), templBefore = copy(template);
base.dress = { wear: 'working_1904', look: 'charcoal' }; base.looks.build = { muscle: -.3, height: .04 };
const expectedBase = copy(base), row = overlay(base, template);
same(base, expectedBase, 'overlay does not mutate the original record'); same(template, templBefore, 'nor the validated lease');
same(row.dress, base.dress, 'period outfit and colouring preserved'); same(row.looks.hair, base.looks.hair, 'hair and facial hair preserved');
same(row.looks.build, { muscle: -.3, height: .04, weight: .2, neck_width: -.1 }, 'only explicit fitted build overrides existing defaults');
ok(!row.looks.eyes && !row.looks.complexion && !row.looks.face_of && row.looks.face_pick === 'body', 'generic iris/tone/library pick disabled');
same(row.skin, template.skin, 'real fitted tier maps used'); same(row.photo_template_tier, 'full', 'tier attached to private variant key');
same(allowed.appearanceRecord, baseBefore, 'source actor appearance unchanged by pure overlay construction');

// Exact actor, action/route/identity and shared variation table survive apply/restore.
{
  const f = fixture(), identity = f.actor.identity, instance = f.actor.instance, route = f.actor.route, actions = f.actor.actions, original = copy(f.actor.appearanceRecord);
  await f.preview.previewSelected(f.actor.id); await f.preview.settle();
  ok(f.preview.state.active && f.leases[0].releaseCount === 0, 'lease remains live while preview is active');
  ok(f.actor.identity === identity && f.actor.instance === instance && f.actor.route === route && f.actor.actions === actions, 'identity, instance, route and actions are untouched');
  same(f.peopleTable, { untouched: { sex: 'female' } }, 'shared historical persons table is never written');
  await f.preview.restore(); await f.preview.settle();
  same(f.actor.appearanceRecord, original, 'restore returns exact original appearance snapshot');
  same(f.leases[0].releaseCount, 1, 'restore releases lease once');
  ok(f.events.lastIndexOf('settle') < f.events.lastIndexOf('release'), 'asynchronous builds settle before URL release');
  await f.preview.dispose();
}

// UI listings are advisory: recheck the actual actor after acquiring a file.
{
  const f = fixture(); f.layer.shown = false;
  await assert.rejects(f.preview.createExtra(), /Turn on People/); assertions++;
  same(f.layer.actors.length, 1, 'hidden people setting is preserved; no extra or appearance is created'); await f.preview.dispose();
}
{
  const gate = deferred(), f = fixture({ acquire: gate });
  const pending = f.preview.previewSelected(f.actor.id); await tick();
  f.actor.instance.owner_id = 'new-owner'; gate.resolve();
  await assert.rejects(pending, /owner/); assertions++;
  same(f.actor.replacements.length, 0, 'eligibility race never replaces an owned actor');
  same(f.leases[0].releaseCount, 1, 'rejected lease is released'); await f.preview.dispose();
}
{
  const gate = deferred(), f = fixture({ acquire: gate });
  const pending = f.preview.previewSelected(f.actor.id); await tick();
  f.actors.set(f.actor.id, actorFor()); gate.resolve();
  await assert.rejects(pending, /exact anonymous instance/); assertions++;
  same(f.actor.replacements.length, 0, 'detached dropdown actor is never altered');
  same(f.layer.get(f.actor.id).replacements.length, 0, 'an ID reused by another actor is not substituted for the selected instance');
  same(f.leases[0].releaseCount, 1, 'detached-target lease released'); await f.preview.dispose();
}

// Remove photo does not hang on town-held URLs; it waits for a real actor rebuild barrier.
{
  const f = fixture(); await f.preview.previewSelected(f.actor.id); await f.preview.settle();
  f.actor.settleGate = deferred(); f.person.change({ photo_template: null }); await tick();
  same(f.leases[0].releaseCount, 0, 'face removal retains URLs while actor builds still use them');
  f.actor.settleGate.resolve(); await f.preview.settle();
  same(f.leases[0].releaseCount, 1, 'face removal drains the town lease after settling');
  ok(!f.preview.state.active, 'face removal retires the overlay'); await f.preview.dispose();
}
{
  const gate = deferred(), f = fixture({ acquire: gate });
  const pending = f.preview.previewSelected(f.actor.id); await tick();
  f.person.change({ photo_template: null }); gate.resolve(); await pending; await f.preview.settle();
  same(f.actor.replacements.length, 0, 'stale acquire after Remove never reaches the actor'); same(f.leases[0].releaseCount, 1, 'stale lease released once'); await f.preview.dispose();
}

// Same-ID tier changes restore and release Full maps; duplicate status notifications do not.
{
  const f = fixture(); await f.preview.previewSelected(f.actor.id); await f.preview.settle();
  f.person.notify(); await f.preview.settle(); ok(f.preview.state.active, 'same choice/tier notification keeps the overlay');
  f.layer.tier = 'light'; f.person.photoTemplate.tier = 'light'; f.person.notify(); await f.preview.settle();
  same(f.leases[0].releaseCount, 1, 'same ID at a new tier releases old maps'); ok(!f.preview.state.active, 'same ID tier change retires overlay'); await f.preview.dispose();
}
{
  const f = fixture(); await f.preview.previewSelected(f.actor.id); await f.preview.settle();
  f.layer.tier = 'light'; await f.preview.tierChanged(); await f.preview.settle();
  same(f.leases[0].releaseCount, 1, 'main tier hook releases Full even before person tier notification');
  await f.preview.createExtra(); await f.preview.settle();
  same(f.preview.state.active.tier, 'light', 'new local extra acquires only Light');
  const added = f.layer.get(f.preview.state.active.id); same(added.lods, [2], 'Light extra loads its native Light LOD');
  await f.preview.dispose(); ok(added.disposed && !f.layer.get(added.id), 'dispose removes the intentional extra');
  same(f.leases.at(-1).releaseCount, 1, 'extra URLs released once after disposal');
  ok(f.events.lastIndexOf('dispose') < f.events.lastIndexOf('settle') && f.events.lastIndexOf('settle') < f.events.lastIndexOf('release'), 'extra disposal/build barrier precedes URL release');
}

// A second local controller cannot claim an active target; teardown returns its ownership.
{
  const f = fixture(); await f.preview.previewSelected(f.actor.id); await f.preview.settle();
  const other = session({ person: f.person, humans: () => f.layer, position: () => pose, year: '1904' });
  await assert.rejects(other.previewSelected(f.actor.id), /owner/); assertions++;
  await other.dispose(); same(f.leases[0].releaseCount, 0, 'rival controller does not retire someone else’s lease');
  await f.preview.dispose(); same(f.listeners.size, 0, 'all person-change subscriptions removed');
}

// Removal is exact as well: an externally reused ID must not retire the new actor.
{
  const f = fixture(); const added = await f.preview.createExtra(); await f.preview.settle();
  const replacement = actorFor(made('1904', 'male', added.id)); f.actors.set(added.id, replacement);
  await f.preview.restore(); await f.preview.settle();
  ok(added.disposed && !replacement.disposed && f.layer.get(added.id) === replacement, 'Restore disposes only its own extra if an ID is reused');
  same(f.leases[0].releaseCount, 1, 'detached extra lease released after its own disposal'); await f.preview.dispose();
}

console.log(`photo town preview: ${assertions} assertions passed; ${schemaCases.length} canonical year/body instances; no renderer or global claim service`);
