/**
 * Console phase 2 (Control, owner 2026-11-30): blocks, erasing a person's data, how long reports
 * and entries are kept, and the audit log, in Firestore over REST with the signed-in person's own
 * token. docs/SIGN-IN.md holds the rules; firebase/functions/control.js does the parts a page
 * cannot (disable an account, delete a person's rows everywhere, the daily retention sweep).
 *
 *   blocks/<email>        { email, reason, until?, disable, by, at }  admins and support write;
 *                         nobody blocks the owner, only the owner blocks an admin, nobody themself
 *   erasures/<id>         { email, uid, account, by, at }  the owner only; the function adds
 *                         { status: done | failed, counts, error, doneAt }
 *   settings/retention    { bugsDays, visitsDays, by, at }  the owner only (0 = keep forever)
 *   settings/retentionRun { at, bugs, visits, error }  the function's last sweep
 *   audit/<id>            { by, action, target, detail, at }  admins and support add; admins read;
 *                         nobody changes or deletes one
 *
 * Every call returns { ok, … } or { ok: false, why } and never throws.
 */
import { fromFields, autoId } from './visitor-store.js';
import { blockActive, millisOf } from './blocks.js';

export { blockActive, millisOf };
export const BLOCK_FIELDS = Object.freeze(['email', 'reason', 'until', 'disable', 'by', 'at']);
export const ERASURE_FIELDS = Object.freeze(['email', 'uid', 'account', 'by', 'at']);
export const RETENTION_FIELDS = Object.freeze(['bugsDays', 'visitsDays', 'by', 'at']);
export const AUDIT_FIELDS = Object.freeze(['by', 'action', 'target', 'detail', 'at']);
/** What the audit log records, and its words. The rules hold `action` to these. */
export const ACTION_WORD = Object.freeze({
  grant: 'Rights changed', 'let-in': 'Let in from the waitlist', 'waitlist-remove': 'Removed from the waitlist',
  'cloud-open': 'Cloud play opened', 'cloud-close': 'Cloud play closed', stop: 'Cloud session ended', resume: 'Cloud play resumed',
  block: 'Blocked', unblock: 'Unblocked', erase: 'Data deleted', retention: 'Keep-for changed',
  'starter-settings': 'Starter settings changed', register: 'Key register changed', bill: 'Bills entered', import: 'People imported',
  archive: 'Archived', unarchive: 'Unarchived',
});
export const ACTIONS = Object.freeze(Object.keys(ACTION_WORD));
export const REASON_MAX = 300;
export const DETAIL_MAX = 500;
/** Retention: 0 keeps forever; anything else is at least 30 days and at most 10 years (the rules agree). */
export const RETENTION_MIN = 30;
export const RETENTION_MAX = 3650;

const API = 'https://firestore.googleapis.com/v1';
const rootOf = (projectId) => `projects/${projectId}/databases/(default)/documents`;
const S = (v) => ({ stringValue: String(v ?? '') });
const B = (v) => ({ booleanValue: !!v });
const I = (v) => ({ integerValue: String(Math.trunc(Number(v) || 0)) });
const T = (v) => ({ timestampValue: new Date(millisOf(v)).toISOString() });
const clip = (v, max) => String(v ?? '').trim().slice(0, max);
const serverTime = (field) => ({ fieldPath: field, setToServerValue: 'REQUEST_TIME' });
export const emailId = (e) => String(e ?? '').trim().toLowerCase();

// ---- pure ------------------------------------------------------------------------------------

/** A whole number of days the rules accept: 0 (keep forever) or 30 to 3650; anything else null. */
export function cleanDays(v) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isInteger(n)) return null;
  if (n === 0) return 0;
  return n >= RETENTION_MIN && n <= RETENTION_MAX ? n : null;
}
/** The date a time-limited block ends, from a yyyy-mm-dd field (the end of that day, Chicago). */
export function untilFromDate(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) return '';
  // 23:59:59 Central is 05:59:59 UTC the next day in winter, 04:59:59 in summer; 06:00 UTC is safe.
  const t = Date.parse(`${day}T23:59:59-06:00`);
  return Number.isFinite(t) ? new Date(t).toISOString() : '';
}

export function blockWrite(r, { email, reason = '', until = '', disable = false, by = '' }) {
  const fields = { email: S(emailId(email)), reason: S(clip(reason, REASON_MAX)), disable: B(disable), by: S(emailId(by)) };
  if (until) fields.until = T(until);
  return { update: { name: `${r}/blocks/${emailId(email)}`, fields }, updateTransforms: [serverTime('at')] };
}
export function auditWrite(r, { id = autoId(), by, action, target = '', detail = '' }) {
  return {
    update: { name: `${r}/audit/${id}`, fields: { by: S(emailId(by)), action: S(action), target: S(clip(target, 254)), detail: S(clip(detail, DETAIL_MAX)) } },
    updateTransforms: [serverTime('at')],
    currentDocument: { exists: false },
  };
}
export function erasureWrite(r, { id = autoId(), email, uid = '', account = false, by }) {
  return {
    update: { name: `${r}/erasures/${id}`, fields: { email: S(emailId(email)), uid: S(clip(uid, 128)), account: B(account), by: S(emailId(by)) } },
    updateTransforms: [serverTime('at')],
    currentDocument: { exists: false },
  };
}
export function retentionWrite(r, { bugsDays, visitsDays, by }) {
  return {
    update: { name: `${r}/settings/retention`, fields: { bugsDays: I(bugsDays), visitsDays: I(visitsDays), by: S(emailId(by)) } },
    updateTransforms: [serverTime('at')],
  };
}

/** Blocks that end within `days` (and have not ended yet), soonest first. */
export function expiringSoon(blocks, now = Date.now(), days = 7) {
  return (blocks || []).filter((b) => { const u = millisOf(b.until); return u && u > now && u - now <= days * 86400000; })
    .sort((a, b) => millisOf(a.until) - millisOf(b.until));
}
/** The audit log, newest first, kept to one action when asked. */
export function auditShown(rows, { action = '', q = '' } = {}) {
  const needle = String(q || '').trim().toLowerCase();
  return (rows || []).filter((r) => (!action || r.action === action) && (!needle || `${r.by} ${r.target} ${r.detail}`.toLowerCase().includes(needle)))
    .sort((a, b) => millisOf(b.at) - millisOf(a.at));
}
// ---- the network -----------------------------------------------------------------------------

function client({ projectId, account, fetchFn = globalThis.fetch?.bind(globalThis) }) {
  const r = rootOf(projectId);
  const call = async (url, init = {}) => {
    let token;
    try { token = await account.idToken(); } catch { return { ok: false, why: 'not signed in' }; }
    let res;
    try { res = await fetchFn(url, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } }); }
    catch { return { ok: false, why: 'offline' }; }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (!res.ok) return { ok: false, why: res.status === 404 ? 'missing' : res.status === 403 || res.status === 401 ? 'refused' : `failed (${res.status})`, status: res.status };
    return { ok: true, body };
  };
  const docs = (body) => (Array.isArray(body) ? body : []).map((row) => row.document).filter(Boolean)
    .map((d) => ({ id: decodeURIComponent(d.name.slice(d.name.lastIndexOf('/') + 1)), ...fromFields(d.fields) }));
  return {
    root: r,
    get: (path) => call(`${API}/${r}/${path}`),
    commit: (writes) => call(`${API}/${r}:commit`, { method: 'POST', body: JSON.stringify({ writes }) }),
    query: async (structuredQuery) => {
      const q = await call(`${API}/${r}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery }) });
      return q.ok ? { ok: true, docs: docs(q.body) } : q;
    },
  };
}
const by = (account) => emailId(account?.email);
const newest = (collectionId, limit = 300) => ({ from: [{ collectionId }], orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }], limit });

export async function listBlocks({ projectId, account, fetchFn }) {
  const q = await client({ projectId, account, fetchFn }).query(newest('blocks'));
  return q.ok ? { ok: true, blocks: q.docs.map((d) => ({ email: d.email || d.id, reason: d.reason || '', until: d.until || '', disable: d.disable === true, by: d.by || '', at: d.at || '' })) } : q;
}
export async function setBlock({ projectId, account, fetchFn, email, reason, until, disable }) {
  const c = client({ projectId, account, fetchFn });
  return c.commit([blockWrite(c.root, { email, reason, until, disable, by: by(account) })]);
}
export async function removeBlock({ projectId, account, fetchFn, email }) {
  const c = client({ projectId, account, fetchFn });
  return c.commit([{ delete: `${c.root}/blocks/${emailId(email)}` }]);
}
export async function listAudit({ projectId, account, fetchFn, limit = 500 }) {
  const q = await client({ projectId, account, fetchFn }).query(newest('audit', limit));
  return q.ok ? { ok: true, rows: q.docs.map((d) => ({ id: d.id, by: d.by || '', action: d.action || '', target: d.target || '', detail: d.detail || '', at: d.at || '' })) } : q;
}
export async function writeAudit({ projectId, account, fetchFn, action, target, detail }) {
  if (!ACTIONS.includes(action)) return { ok: false, why: 'unknown action' };
  const c = client({ projectId, account, fetchFn });
  return c.commit([auditWrite(c.root, { by: by(account), action, target, detail })]);
}
export async function listErasures({ projectId, account, fetchFn }) {
  const q = await client({ projectId, account, fetchFn }).query(newest('erasures', 100));
  return q.ok ? { ok: true, rows: q.docs.map((d) => ({ id: d.id, email: d.email || '', uid: d.uid || '', account: d.account === true, by: d.by || '', at: d.at || '', status: d.status || 'waiting', counts: d.counts || {}, error: d.error || '', doneAt: d.doneAt || '' })) } : q;
}
export async function startErasure({ projectId, account, fetchFn, email, uid = '', deleteAccount = false }) {
  const c = client({ projectId, account, fetchFn });
  const id = autoId();
  const r = await c.commit([erasureWrite(c.root, { id, email, uid, account: deleteAccount, by: by(account) })]);
  return r.ok ? { ...r, id } : r;
}
export async function getRetention({ projectId, account, fetchFn }) {
  const c = client({ projectId, account, fetchFn });
  const [set, run] = await Promise.all([c.get('settings/retention'), c.get('settings/retentionRun')]);
  if (!set.ok && set.why !== 'missing') return set;
  const s = set.ok ? fromFields(set.body?.fields) : {};
  return { ok: true, bugsDays: Number(s.bugsDays) || 0, visitsDays: Number(s.visitsDays) || 0, by: s.by || '', at: s.at || '', run: run.ok ? fromFields(run.body?.fields) : null };
}
export async function setRetention({ projectId, account, fetchFn, bugsDays, visitsDays }) {
  const b = cleanDays(bugsDays); const v = cleanDays(visitsDays);
  if (b == null || v == null) return { ok: false, why: `0, or ${RETENTION_MIN} to ${RETENTION_MAX} days` };
  const c = client({ projectId, account, fetchFn });
  return c.commit([retentionWrite(c.root, { bugsDays: b, visitsDays: v, by: by(account) })]);
}
