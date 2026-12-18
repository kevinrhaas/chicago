/**
 * Archive and unarchive in the console's lists (owner, 2026-12-11: "as we review and resolve
 * crashes … we can archive them", and the same for messages and the console's other lists).
 *
 * Archiving changes nothing in the row itself and deletes nothing. It adds a marker,
 * `archived/<list>-<hash>` = { list, by, at }, and each list leaves marked rows out of its
 * usual view until "Archived" is chosen; Unarchive deletes the marker. Overview's counts, the
 * rail badges and "Needs attention" count only rows that are not archived, so a resolved
 * crash stops asking for attention once it is filed away.
 *
 * The marker holds no address: its key is the list and a one-way hash of the row's id (a
 * waitlist row's id is an email), its fields are the list, who archived it and when. A marker
 * whose row has since gone (retention, a person's data deleted) does nothing.
 * Admins and support archive and unarchive; all staff read the markers (docs/SIGN-IN.md).
 * Each change writes one audit line. `?demo` keeps the markers on the page.
 *
 * The lists: `bugs` and `messages` (Inbox), `people` (People), `sessions` (Cloud play) and
 * `previewlist` (Downloads' preview waitlist). The audit log is a record, not a queue, and
 * stays whole.
 */
import { fromFields } from './visitor-store.js';
import { audit } from './console-audit.js';

export const LISTS = Object.freeze({ bugs: 'Reports', messages: 'Messages', people: 'People', sessions: 'Cloud sessions', previewlist: 'Preview waitlist' });
export const ARCHIVED_FIELDS = Object.freeze(['list', 'by', 'at']);
const API = 'https://firestore.googleapis.com/v1';
const rootOf = (projectId) => `projects/${projectId}/databases/(default)/documents`;

/** A one-way 64-bit hash of a row's id, as 16 hex digits (two seeded 32-bit mixes). */
export function hashId(id) {
  const s = String(id ?? '');
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
/** The marker's document id: the list, a dash, the hash. The rules hold it to this shape. */
export function markerKey(list, id) {
  if (!LISTS[list]) throw new Error(`Not an archivable list: ${list}`);
  return `${list}-${hashId(id)}`;
}

/** The writes that archive (on) or unarchive (off) these rows of one list. */
export function archiveWrites(root, { list, ids, on, by }) {
  return ids.map((id) => {
    const name = `${root}/archived/${markerKey(list, id)}`;
    return on
      ? { update: { name, fields: { list: { stringValue: list }, by: { stringValue: String(by || '').trim().toLowerCase() } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }
      : { delete: name };
  });
}

// ---- the state each list reads -----------------------------------------------------------
// S.archived: Map(markerKey → { list, by, at }), or null when it could not be read (then every
// row shows as open). S.archView: { inbox, people, sessions, previewlist } → 'open' | 'archived'.
export function isArchived(S, list, id) { return !!S.archived?.has(markerKey(list, id)); }
/** Rows of one list without the archived ones (for counts). */
export function openOnly(S, list, rows, idOf = (r) => r.id) { return rows ? rows.filter((r) => !isArchived(S, list, idOf(r))) : rows; }
export function viewOf(S, view) { return S.archView?.[view] === 'archived' ? 'archived' : 'open'; }
/** The rows this view shows now, and how many are on each side. */
export function sideOf(S, view, items, test) {
  const archived = items.filter(test), open = items.filter((i) => !test(i));
  return { shown: viewOf(S, view) === 'archived' ? archived : open, open: open.length, archived: archived.length };
}

// ---- reading and writing -----------------------------------------------------------------
async function call(ctx, url, init = {}) {
  let token;
  try { token = await ctx.token(); } catch { return { ok: false, why: 'not signed in' }; }
  let res;
  try { res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } }); }
  catch { return { ok: false, why: 'offline' }; }
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok) return { ok: false, why: res.status === 403 || res.status === 401 ? 'refused' : `failed (${res.status})` };
  return { ok: true, body };
}
export async function loadArchived(ctx) {
  const { S } = ctx;
  const q = await call(ctx, `${API}/${rootOf(S.projectId)}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'archived' }] } }) });
  if (!q.ok) { S.archived = null; S.why.archived = q.why === 'refused' ? 'denied' : q.why; return; }
  delete S.why.archived;
  S.archived = new Map((Array.isArray(q.body) ? q.body : []).map((r) => r.document).filter(Boolean)
    .map((d) => [d.name.slice(d.name.lastIndexOf('/') + 1), fromFields(d.fields)]));
}

/**
 * Archive (on) or unarchive (off) rows, then draw again. `groups` is [[list, ids], …] (the
 * inbox archives reports and messages at once). One audit line per list says how many; one
 * toast offers Undo. Never more than 400 writes to a commit.
 */
export async function setArchivedMany(ctx, groups, on, { undo = true } = {}) {
  const { S, ui } = ctx;
  groups = groups.map(([list, ids]) => [list, [...new Set(ids.map(String))].filter((id) => isArchived(S, list, id) !== on)]).filter(([, ids]) => ids.length);
  if (!groups.length) return true;
  if (!ctx.DEMO) {
    const root = rootOf(S.projectId);
    const writes = groups.flatMap(([list, ids]) => archiveWrites(root, { list, ids, on, by: S.account?.email }));
    for (let i = 0; i < writes.length; i += 400) {
      const out = await call(ctx, `${API}/${root}:commit`, { method: 'POST', body: JSON.stringify({ writes: writes.slice(i, i + 400) }) });
      if (!out.ok) {
        ui.toast(on ? 'Not archived' : 'Not unarchived', { kind: 'error', body: out.why === 'refused' ? 'The rules refused it: admins and support archive.' : out.why });
        if (i) await loadArchived(ctx);
        ctx.render();
        return false;
      }
    }
  }
  if (!S.archived) S.archived = new Map();
  const by = S.account?.email || 'owner@example.com', at = new Date().toISOString();
  let n = 0;
  for (const [list, ids] of groups) {
    for (const id of ids) {
      const key = markerKey(list, id);
      if (on) S.archived.set(key, { list, by, at }); else S.archived.delete(key);
    }
    n += ids.length;
    // Message, report and machine ids are random and name nobody; the others are counted, never named.
    void audit(on ? 'archive' : 'unarchive', LISTS[list], ids.length === 1 && (list === 'bugs' || list === 'messages' || list === 'sessions') ? ids[0] : `${ids.length} rows`);
  }
  const word = n === 1 ? 'one' : String(n);
  const where = groups.map(([list]) => LISTS[list]).join(' and ');
  ui.toast(on ? `Archived ${word}` : `Unarchived ${word}`, {
    body: on ? `${where}: under Archived now.` : `${where}: back in the list.`, ms: 6000,
    action: undo ? { label: 'Undo', fn: () => { void setArchivedMany(ctx, groups, !on, { undo: false }); } } : undefined,
  });
  ctx.render();
  return true;
}
export const setArchived = (ctx, list, ids, on, opts) => setArchivedMany(ctx, [[list, ids]], on, opts);

// ---- the pieces a list draws ---------------------------------------------------------------
/** "Open N · Archived N", the switch at the top of a list. */
export function viewSwitch(ctx, view, counts) {
  const { el } = ctx.ui;
  const now = viewOf(ctx.S, view);
  return el('div', { class: 'ps-seg arch-switch', role: 'group', 'aria-label': 'Open or archived' },
    [['open', 'Open', counts.open], ['archived', 'Archived', counts.archived]].map(([k, label, n]) => el('button', {
      class: `ps-seg-btn ${now === k ? 'on' : ''}`, type: 'button', 'aria-pressed': String(now === k), html: `${label} <b>${n}</b>`,
      onclick: () => { ctx.S.archView = { ...(ctx.S.archView || {}), [view]: k }; ctx.render(); },
    })));
}
/** One row's Archive or Unarchive button (icon only with `compact`, for table rows). */
export function archiveButton(ctx, list, id, { compact = false } = {}) {
  const { el, icon } = ctx.ui;
  const on = !isArchived(ctx.S, list, id);
  const label = on ? 'Archive' : 'Unarchive';
  const b = el('button', {
    class: `btn sm ${compact ? 'icon ghost' : ''} arch-btn ${on ? '' : 'is-archived'}`.trim(), type: 'button', title: label, 'aria-label': label,
    html: `${icon(on ? 'archive' : 'undo', 16)}${compact ? '' : `<span>${label}</span>`}`,
  });
  b.onclick = async (e) => {
    e.stopPropagation(); b.disabled = true;
    // Done: a button outside the redrawn list (the person panel) turns into its opposite.
    if (await setArchived(ctx, list, [id], on)) b.replaceWith(archiveButton(ctx, list, id, { compact })); else b.disabled = false;
  };
  b.onkeydown = (e) => e.stopPropagation();
  return b;
}
/** "Archive all N", asked first. `groups` is [[list, ids], …]: the inbox holds two lists. */
export function archiveAllButton(ctx, groups, { noun = 'rows' } = {}) {
  const n = groups.reduce((sum, [, ids]) => sum + ids.length, 0);
  return ctx.kit.btn(`Archive all ${n}`, {
    ic: 'archive', kind: 'sm', title: `Archive every one of the ${n} ${noun} shown`,
    onclick: async () => {
      if (!(await ctx.ui.confirmDialog({ title: `Archive ${n} ${noun}?`, message: 'They leave this list and wait under Archived. Nothing is deleted, and Unarchive brings any of them back.', okText: 'Archive' }))) return;
      await setArchivedMany(ctx, groups, true);
    },
  });
}
/** The note under a list in its archived view. */
export function archivedNote(ctx) {
  const why = ctx.S.why.archived;
  if (why) return ctx.kit.h('p', 'note', why === 'denied' ? 'This account cannot read what is archived, so every row shows here.' : `What is archived could not be read (${why}), so every row shows here.`);
  return null;
}

/** Phase-module shape (js/console.js PHASES): it reads the markers and draws none of its own. */
export default {
  async load(ctx) { await loadArchived(ctx); },
  async demo(ctx) {
    // Invented: one message and one ended machine already filed away.
    ctx.S.archived = new Map([
      [markerKey('messages', 'm2'), { list: 'messages', by: 'owner@example.com', at: new Date(Date.now() - 3600e3).toISOString() }],
      [markerKey('sessions', 'stream-d4'), { list: 'sessions', by: 'owner@example.com', at: new Date(Date.now() - 7200e3).toISOString() }],
    ]);
  },
};
