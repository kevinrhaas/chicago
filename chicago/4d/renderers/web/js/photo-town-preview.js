// SPDX-License-Identifier: GPL-3.0-or-later
/** A fitted face on this device's unnamed town preview (T-3933). No resident row is written. */
import { personAsset, personRecord, yearChoice } from './visitor-person.js';
import { yawToBearing } from './angles.js';

const owners = new WeakMap();
const ID = /^[a-f0-9]{64}$/;
const TIERS = new Set(['full', 'balanced', 'light']);
const ROLES = new Set(['standing', 'walking', 'driver', 'rider']);
const LIBERTY = 'L-photo-template-3931';
export const PHOTO_TOWN_EXTRA_PREFIX = 'hi_local_photo_preview_';
const clone = value => value == null ? value : structuredClone(value);
const ownershipKey = key => /owner|owned|claim/i.test(key);
const periodContains = (period, year) => Number.isInteger(period?.earliest_year)
  && Number.isInteger(period?.latest_year) && period.earliest_year <= year && year <= period.latest_year;

// Metadata declaring an owner or a resident link is a refusal, even if the actor was
// accidentally marked anonymous. A fallback's considered IDs are evidence, not identity.
function protectedMetadata(value, seen = new Set()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return false;
  seen.add(value);
  return Object.entries(value).some(([key, item]) => {
    if (key === 'considered_person_ids') return false;
    if (ownershipKey(key)) return true;
    if (/^(resident|household)(?:$|_|[A-Z])/.test(key) && item != null) return true;
    if (key === 'person' && item != null) return true;
    if (key === 'record' && typeof item === 'string' && /(^|\/)residents(?:_|\/)/.test(item)) return true;
    if (/^person_?id$/i.test(key) && item != null && item !== '') return true;
    return protectedMetadata(item, seen);
  });
}

/** Pure, repeated immediately before replacing an exact scene instance. */
export function photoTownEligibility(actor, { year, header, sex = null, otherOwner = false, ownOverlay = false } = {}) {
  const no = reason => ({ ok: false, reason });
  const instance = actor?.instance, identity = actor?.identity, profile = identity?.profile;
  const Y = String(year), y = Number(Y), asset = instance?.appearance?.asset_id;
  if (!/^\d{4}$/.test(Y) || !instance || typeof actor.id !== 'string' || !/^hi_[a-z0-9_]+$/.test(actor.id)
      || actor.id !== instance.id || instance.contract_version !== 1 || String(instance.scene) !== Y || actor.disposed) return no('This exact town instance is unavailable.');
  if (identity?.kind !== 'anonymous' || actor.personId != null || actor.person != null || identity.personId != null || identity.person != null
      || Object.hasOwn(instance, 'person_id')) return no('Historical residents and personal avatars keep their own appearance.');
  if (/^(visitor:|avatar:|pc-preview:)/.test(actor.id) || instance.visitor || actor.appearanceRecord?.visitor) return no('Personal avatars cannot be town preview targets.');
  if (!['none', 'role_card'].includes(instance.interaction?.opens)) return no('Resident cards and unknown identity links cannot be previewed.');
  if (otherOwner || Object.keys(actor).some(key => ownershipKey(key) || (/^(resident|household)(?:$|_|[A-Z])/.test(key) && actor[key] != null))
      || protectedMetadata(instance) || protectedMetadata(identity) || protectedMetadata(actor.appearanceRecord)) return no('This instance already has an owner, claim or resident link.');
  if (!ownOverlay && actor.appearanceRecord?.photo_template) return no('This instance already has a local face preview.');
  if (profile?.id !== instance.anonymous_profile_id || profile?.identity_kind !== 'anonymous'
      || profile.age_group !== 'adult' || profile.fallback_only !== true) return no('Only an eligible anonymous adult can be previewed.');
  if (!periodContains(profile.period, y) || !ROLES.has(instance.role) || identity.role !== instance.role
      || !Array.isArray(profile.roles) || !profile.roles.includes(instance.role)) return no('This anonymous profile is not eligible in this year or role.');
  const eligible = Array.isArray(profile.eligible_assets) ? profile.eligible_assets.find(row => row?.asset_id === asset && periodContains(row.period, y)) : null;
  if (!eligible || typeof eligible.wardrobe_basis !== 'string' || eligible.wardrobe_basis.trim().length < 20) return no('This outfit is not approved for the anonymous profile and year.');
  if (profile.provenance?.grade !== 'reconstructed' || instance.provenance?.grade !== 'reconstructed'
      || typeof instance.fallback_basis !== 'string' || instance.fallback_basis.trim().length < 40
      || !Array.isArray(instance.considered_person_ids) || instance.considered_person_ids.some(id => typeof id !== 'string')) return no('The anonymous fallback needs its explicit reconstruction basis.');
  const body = header?.assets?.[asset];
  if (!body || !['male', 'female'].includes(body.sex) || !Number.isFinite(body.base_age_years) || body.base_age_years < 18) return no('This asset is not an approved adult body.');
  if (sex && body.sex !== sex) return no('Choose an unnamed adult with the matching body style.');
  return { ok: true, reason: '', sex: body.sex, asset };
}

/** Only a validated lease's fitted fields overlay the original clothes and hair. */
export function photoTownRecord(base, template) {
  if (!ID.test(template?.id ?? '') || !TIERS.has(template.tier) || !['male', 'female'].includes(template.sex)
      || !template.face?.values || !template.skin || !Number.isFinite(template.reference_age) || template.reference_age < 18) throw Error('Import a validated adult face file first.');
  const row = clone(base) ?? {};
  row.face = clone(template.face); row.skin = clone(template.skin);
  row.skin_of = template.base_body;
  row.photo_template = template.id; row.photo_template_tier = template.tier;
  row.age = { years: template.reference_age, grade: 'reconstructed' };
  row.looks = { ...row.looks, face_pick: 'body' };
  if (template.face.build) {
    const build = {};
    for (const key of ['weight', 'muscle', 'belly', 'neck_width', 'double_chin']) {
      const value = template.face.build[key];
      if (Number.isFinite(value) && Math.abs(value) <= 1) build[key] = value;
    }
    row.looks.build = { ...row.looks.build, ...build };
  }
  delete row.looks.face_of; delete row.looks.eyes; delete row.looks.complexion;
  return row;
}

/** The extra wears only the visitor catalog's outfit for this exact year. */
export function photoTownExtra({ choice, catalog, year, position, header, sex, id }) {
  const Y = String(year), y = Number(Y);
  if (!(catalog?.years ?? []).includes(Y) || !/^\d{4}$/.test(Y)) throw Error('No approved preview outfit is available in this year.');
  const ordinary = clone(choice); delete ordinary.photo_template;
  const selected = yearChoice(ordinary, Y, catalog), asset = personAsset(ordinary, Y, catalog);
  const body = header?.assets?.[asset];
  if (!asset || selected.year !== Y || body?.sex !== sex || body.base_age_years < 18) throw Error('Choose the matching body style and a period outfit before creating an extra.');
  if (!Number.isFinite(position?.e) || !Number.isFinite(position?.n) || !Number.isFinite(position?.yaw)) throw Error('Enter the town on foot before creating a preview extra.');
  const bearing = yawToBearing(position.yaw), rad = bearing * Math.PI / 180;
  const profileId = `anonymous_local_photo_preview_${Y}_${sex}`;
  const basis = `Deliberately anonymous local preview requested by this visitor (${LIBERTY}). No historical resident was selected or claimed; this extra exists only on this device for this visit.`;
  const wardrobe = `The visitor catalog's approved ${Y} outfit (${selected.outfit.label ?? selected.outfit.id}), with its period dress and chosen hair, is reused without changing a historical record.`;
  const period = { earliest_year: y, latest_year: y };
  const profile = { id: profileId, identity_kind: 'anonymous', label: 'Unnamed local preview extra', age_group: 'adult',
    roles: ['standing'], period, eligible_assets: [{ asset_id: asset, period: { ...period }, wardrobe_basis: wardrobe }],
    // L418 is the anonymous-role schema's liberty; this new use is also declared
    // in the instance's basis under L-photo-template-3931, without widening the data contract.
    fallback_only: true, provenance: { grade: 'reconstructed', basis, liberty: 'L418' } };
  const instance = { id, contract_version: 1, display: 'shown', scene: Y, anonymous_profile_id: profileId, role: 'standing',
    fallback_basis: basis, considered_person_ids: [], appearance: { asset_id: asset },
    placement: { local_e: position.e + 3.2 * Math.sin(rad), local_n: position.n + 3.2 * Math.cos(rad), heading_deg: (bearing + 180) % 360, anchor: 'terrain' },
    behaviour: { state: 'standing' }, animation: { clip: 'idle', loop: true, phase: 0 }, lod: { policy: 'auto' }, review_required: false,
    interaction: { opens: 'role_card', selectable: true }, provenance: { grade: 'reconstructed', basis, liberty: 'L418' } };
  const base = personRecord(ordinary, Y, catalog);
  delete base.visitor; // It is a local anonymous extra, never the visitor's personal avatar.
  return { instance, profile, base };
}

/** Own one overlay and its URL lease. Serial retirement also covers stale async activation. */
export function createPhotoTownSession({ person, humans = () => null, position = () => null, year, changed = () => {} } = {}) {
  const Y = String(year), token = {};
  let active = null, epoch = 0, pending = 0, disposed = false, tail = Promise.resolve(), message = '';
  const photoKey = () => JSON.stringify([person?.choice, person?.photoTemplate?.tier]);
  let observed = photoKey();
  const state = () => ({ active: active ? { id: active.actor.id, extra: active.extra, packageId: active.lease.template.id, tier: active.lease.template.tier } : null, busy: pending > 0, message });
  const say = text => { message = text; changed(state()); };
  const enqueue = fn => {
    const turn = ++epoch; pending++; changed(state());
    const work = tail.catch(() => {}).then(() => fn(turn));
    tail = work.catch(error => { message = error.message; }).finally(() => { pending--; changed(state()); });
    return work;
  };
  async function retire() {
    const entry = active;
    if (!entry) return;
    active = null;
    try {
      if (entry.extra) {
        if (entry.layer.get(entry.actor.id) === entry.actor) entry.layer.remove(entry.actor.id);
        else if (!entry.actor.disposed) entry.actor.dispose();
      }
      else if (!entry.actor.disposed) await entry.actor.replaceAppearance(clone(entry.original));
    } finally {
      // A removed/hidden actor can still have asynchronous builds using its old URLs.
      await entry.actor.whenSettled();
      if (owners.get(entry.actor) === token) owners.delete(entry.actor);
      await entry.lease.release();
    }
  }
  const current = (turn, layer, id, tier) => !disposed && turn === epoch && humans() === layer
    && layer.tier === tier && person.choice?.photo_template === id;
  const check = (actor, layer, header, sex) => {
    if (!actor || layer.get(actor.id) !== actor) throw Error('The exact anonymous instance is no longer in this town.');
    const result = photoTownEligibility(actor, { year: Y, header, sex,
      otherOwner: owners.has(actor) && owners.get(actor) !== token, ownOverlay: owners.get(actor) === token });
    if (!result.ok) throw Error(result.reason);
    if (typeof actor.replaceAppearance !== 'function' || typeof actor.whenSettled !== 'function') throw Error('Town appearance preview is not available yet.');
    return result;
  };
  async function apply(turn, id, extra) {
    await retire();
    if (disposed || turn !== epoch) return null;
    const layer = humans(), packageId = person.choice?.photo_template, tier = layer?.tier;
    if (!layer || !TIERS.has(tier)) throw Error('The town’s people have not loaded yet.');
    if (layer.shown === false) throw Error('Turn on People in Settings before previewing a face in town.');
    if (!ID.test(packageId ?? '')) throw Error('Import and select a fitted face file first.');
    const variation = await layer.assets.variation(), header = variation?.kit?.header;
    if (!current(turn, layer, packageId, tier)) return null;
    let actor = extra ? null : layer.get(id);
    if (!extra) check(actor, layer, header, null);
    const lease = await person.acquirePhotoTemplate(tier, Y);
    if (!lease) throw Error('Import your fitted face file again to use it on this device, with a matching body style.');
    let adopted = false;
    try {
      if (!current(turn, layer, packageId, tier) || lease.template.id !== packageId || lease.template.tier !== tier) return null;
      if (extra) {
        const uid = (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`).replace(/-/g, '');
        const made = photoTownExtra({ choice: lease.choice, catalog: person.catalog, year: Y, position: position(), header,
          sex: lease.template.sex, id: `${PHOTO_TOWN_EXTRA_PREFIX}${Y}_${uid}` });
        actor = layer.add(made.instance, { profile: made.profile, variationRecord: made.base });
        actor.distance = 3.2;
      }
      check(actor, layer, header, lease.template.sex); // Recheck after every asynchronous acquire.
      const entry = { actor, layer, lease, original: clone(actor.appearanceRecord), extra };
      owners.set(actor, token); active = entry; adopted = true;
      const ok = await actor.replaceAppearance(photoTownRecord(entry.original, lease.template));
      if (extra && ok && !actor.disposed) await actor.setLod(tier === 'light' ? 2 : tier === 'balanced' ? 1 : 0);
      await actor.whenSettled();
      if (!ok) { await retire(); throw Error('The town instance changed while its face was preparing.'); }
      if (!current(turn, layer, packageId, tier)) { await retire(); return null; }
      say(extra ? 'Created an unnamed extra in front of you. This device only; Restore removes it.'
        : 'Face preview applied to this unnamed adult on this device. Their position and routine are unchanged.');
      return actor;
    } catch (error) {
      if (adopted) await retire();
      else if (extra && actor) {
        if (layer.get(actor.id) === actor) layer.remove(actor.id); else if (!actor.disposed) actor.dispose();
        await actor.whenSettled?.();
      }
      throw error;
    } finally { if (!adopted) await lease.release(); }
  }
  const off = person.onChange(() => {
    const key = photoKey();
    if (key === observed || disposed) return;
    observed = key;
    void enqueue(async () => { await retire(); say('Town preview restored because your face or person changed.'); }).catch(error => say(error.message));
  });
  return {
    get state() { return state(); },
    async candidates() {
      if (disposed) return [];
      const layer = humans(), variation = await layer?.assets?.variation?.(), header = variation?.kit?.header;
      return (layer?.actors ?? []).filter(actor => !actor.id.startsWith(PHOTO_TOWN_EXTRA_PREFIX)
        && photoTownEligibility(actor, { year: Y, header, sex: person.photoTemplate?.sex,
          otherOwner: owners.has(actor) && owners.get(actor) !== token, ownOverlay: owners.get(actor) === token }).ok);
    },
    previewSelected: id => enqueue(turn => apply(turn, id, false)),
    createExtra: () => enqueue(turn => apply(turn, null, true)),
    restore: () => enqueue(async () => { await retire(); say('Original town appearance restored; local extra removed.'); }),
    tierChanged() {
      if (!active && !pending) return Promise.resolve();
      return enqueue(async () => { await retire(); say('Town preview restored after detail changed. Preview again to use the new detail.'); }).catch(error => say(error.message));
    },
    settle: () => tail,
    dispose() { disposed = true; off(); return enqueue(() => retire()).catch(error => say(error.message)); },
  };
}

const element = (doc, tag, props = {}) => {
  const node = doc.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'text') node.textContent = value;
    else if (key === 'role' || key.startsWith('aria-')) node.setAttribute(key, value);
    else node[key] = value;
  }
  return node;
};

/** Loaded only from Settings → You → Preview face in town. Closing keeps the overlay. */
export function createPhotoTownPreview({ doc = globalThis.document, person, year, humans, position, onClose = () => {} } = {}) {
  if (!doc || !person) return null;
  if (doc.head && !doc.getElementById('photo-town-preview-style')) {
    const css = element(doc, 'link', { id: 'photo-town-preview-style', rel: 'stylesheet', href: new URL('../css/photo-town-preview.css', import.meta.url).href });
    doc.head.append(css);
  }
  const dialog = element(doc, 'dialog', { className: 'photo-town-preview', 'aria-labelledby': 'photo-town-preview-title', 'aria-modal': 'true' });
  const title = element(doc, 'h2', { id: 'photo-town-preview-title', text: 'Preview face in town' });
  const scope = element(doc, 'p', { text: 'This device only, for this visit. Preview on an eligible unnamed adult or create one unnamed extra. Historical residents keep their own faces. Your imported face file is kept locally.' });
  const label = element(doc, 'label', { htmlFor: 'photo-town-target', text: 'Unnamed adult' });
  const select = element(doc, 'select', { id: 'photo-town-target' });
  const preview = element(doc, 'button', { type: 'button', text: 'Preview selected' });
  const extra = element(doc, 'button', { type: 'button', text: 'Create unnamed preview extra' });
  const restore = element(doc, 'button', { type: 'button', text: 'Restore town appearance' });
  const status = element(doc, 'p', { className: 'photo-town-status', role: 'status', 'aria-live': 'polite' });
  const done = element(doc, 'button', { type: 'button', className: 'photo-town-done', text: 'Done' });
  const actions = element(doc, 'div', { className: 'photo-town-actions' }); actions.append(preview, extra, restore);
  dialog.append(title, scope, label, select, actions, status, done); dialog.hidden = true; doc.body.append(dialog);
  let shown = false, returnFocus = null, count = 0;
  const session = createPhotoTownSession({ person, year, humans, position, changed: state => {
    status.textContent = state.busy ? 'Preparing this device’s preview…' : state.message;
    preview.disabled = state.busy || !count; extra.disabled = state.busy || !ID.test(person.choice?.photo_template ?? '');
    restore.disabled = state.busy || !state.active;
    restore.textContent = state.active?.extra ? 'Remove unnamed preview extra' : 'Restore town appearance';
    dialog.setAttribute('aria-busy', String(state.busy));
  } });
  const run = action => { void action().catch(error => { status.textContent = error.message; }).finally(() => refresh()); };
  preview.addEventListener('click', () => run(() => session.previewSelected(select.value)));
  extra.addEventListener('click', () => run(() => session.createExtra()));
  restore.addEventListener('click', () => run(() => session.restore()));
  async function refresh() {
    try {
      const prior = select.value, actors = await session.candidates(); count = actors.length; select.replaceChildren();
      if (!count) select.append(element(doc, 'option', { value: '', text: 'No eligible unnamed adults in this town' }));
      for (const actor of actors) {
        const at = position?.(), distance = Number.isFinite(at?.e) && Number.isFinite(at?.n) ? Math.round(Math.hypot(actor.e - at.e, actor.n - at.n)) : null;
        const option = element(doc, 'option', { value: actor.id, text: `${actor.instance.role_title ?? 'Unnamed adult ' + actor.instance.role}${distance == null ? '' : ' · ' + distance + ' m away'}` });
        select.append(option);
      }
      if (actors.some(actor => actor.id === prior)) select.value = prior;
      select.disabled = !count; preview.disabled = session.state.busy || !count;
      extra.disabled = session.state.busy || !ID.test(person.choice?.photo_template ?? '');
      restore.disabled = session.state.busy || !session.state.active;
      if (!session.state.message && !session.state.busy) status.textContent = count ? 'Choose an unnamed adult, or add a local extra in front of you.' : 'Use Create unnamed preview extra to see your face in this town.';
    } catch (error) { status.textContent = error.message; }
  }
  function close() {
    if (!shown) return;
    shown = false;
    if (dialog.open && dialog.close) dialog.close(); else dialog.removeAttribute('open');
    dialog.hidden = true; returnFocus?.focus?.(); onClose();
  }
  done.addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    if (event.key !== 'Tab') return;
    const controls = [select, preview, extra, restore, done].filter(node => !node.disabled && !node.hidden);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && doc.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && doc.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  dialog.addEventListener('keyup', event => event.stopPropagation());
  return {
    dialog, session,
    async open() {
      returnFocus = doc.activeElement; shown = true; dialog.hidden = false;
      if (dialog.showModal) { try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); } } else dialog.setAttribute('open', '');
      doc.exitPointerLock?.(); await refresh(); (count ? select : extra).focus();
    },
    close, tierChanged: () => session.tierChanged(), settle: () => session.settle(),
    async dispose() { close(); await session.dispose(); dialog.remove(); },
  };
}
