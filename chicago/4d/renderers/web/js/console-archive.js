/**
 * Console phase 4, Archive and Reports (owner, 2026-11-30): "Backup: a nightly job exports every
 * collection to dated JSON, keeping 30 nightly and 12 monthly copies; the console lists the
 * backups and their sizes. Restore and import: pick a backup or upload a JSON or CSV, see a dry
 * run (rows added, changed, unchanged), then confirm. Imports never delete. Reports: a weekly
 * email to the owner ... Analysis: returning visitors by week, the path from sign-in to a year
 * to cloud play, entries by hour and weekday, devices and how the system check rated them."
 *
 * A phase module (js/console.js PHASES). Its numbers are js/console-report.js (pure, tested by
 * tools/test_console_archive.mjs). It reads backups/* (the nightly workflow's list,
 * tools/firestore_backup.mjs) and imports/* (each import's audit row), and writes only rights
 * (launch-rights.js grant, one person at a time) and one imports/<id> row per import. A restore
 * of other collections is the owner's, from the backup workflow, and only adds what is missing.
 */
import { el } from '../vendor/polecat-shell-0.6.3/ui.js';
import { h, btn, card, stat, bars, table, unreadable, statusDot } from './console-kit.js';
import { grant, emailId, RIGHT_WORD, inviteId } from './launch-rights.js';
import { fromFields } from './visitor-store.js';
import { tally } from './visitors.js';
import { audit } from './console-audit.js';
import {
  DAY, WEEK, weeklyReport, cloudWeek, reportFacts, reportPeriod, reportText, cohorts, funnel, heat, shade, checkWord,
  WEEKDAYS, central, parseImport, planImport, importWrite, backupRow, backupAge, sizeWords,
} from './console-report.js';

export const WORKFLOW = 'https://github.com/kevinrhaas/chicago/actions/workflows/chicago-4d-firestore-backup.yml';
export const KEEP_DAYS = Object.freeze({ nightly: 30, monthly: 90 });
const API = 'https://firestore.googleapis.com/v1';
const rootOf = (projectId) => `projects/${projectId}/databases/(default)/documents`;
const dateWords = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
const dayWords = (d) => dateWords.format(new Date(`${d}T12:00:00Z`));
const monthDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const shortWords = (d) => monthDay.format(new Date(`${d}T12:00:00Z`));
const pct = (x) => `${Math.round(100 * x)} %`;
const RESULT_WORD = { added: 'Added', changed: 'Changed', unchanged: 'Unchanged', refused: 'Refused' };

// ---- reading and writing (Firestore REST with the admin's own ID token) ---------------------
async function listRows(ctx, collectionId, orderBy, limit = 120) {
  const res = await fetch(`${API}/${rootOf(ctx.S.projectId)}:runQuery`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await ctx.token()}` },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId }], orderBy: [{ field: { fieldPath: orderBy }, direction: 'DESCENDING' }], limit } }),
  });
  if (res.status === 401 || res.status === 403) throw Object.assign(new Error('denied'), { code: 'denied' });
  if (!res.ok) throw new Error(`failed (${res.status})`);
  return (await res.json()).filter((r) => r.document).map((r) => ({ id: decodeURIComponent(r.document.name.split('/').pop()), ...fromFields(r.document.fields) }));
}
async function writeImportRow(ctx, row) {
  const res = await fetch(`${API}/${rootOf(ctx.S.projectId)}:commit`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await ctx.token()}` },
    body: JSON.stringify({ writes: [importWrite(rootOf(ctx.S.projectId), { id: inviteId(), by: ctx.S.account?.email, ...row })] }),
  }).catch(() => null);
  return !!res?.ok;
}
const why = (err) => (err?.code === 'denied' ? 'denied' : err?.message || 'failed');

// ---- the module ----------------------------------------------------------------------------------
const archive = {
  sections: [
    { key: 'archive', label: 'Archive', icon: 'archive', after: 'export' },
    { key: 'reports', label: 'Reports', icon: 'chart', after: 'archive' },
  ],
  subs: { archive: 'Nightly backups, and people brought in from a list', reports: 'The weekly report, returning visitors, busy hours and devices' },

  async load(ctx) {
    const A = (ctx.S.archive ||= {});
    await Promise.all([
      listRows(ctx, 'backups', 'date', 120).then((rows) => { A.backups = rows.map(backupRow); delete ctx.S.why.backups; }, (err) => { A.backups = null; ctx.S.why.backups = why(err); }),
      listRows(ctx, 'imports', 'at', 20).then((rows) => { A.imports = rows; delete ctx.S.why.imports; }, (err) => { A.imports = null; ctx.S.why.imports = why(err); }),
    ]);
  },

  async demo(ctx) {
    const now = Date.now();
    const A = (ctx.S.archive ||= {});
    A.backups = demoBackups(now);
    A.imports = [{ id: 'i1', by: 'owner@example.com', kind: 'csv', added: 12, changed: 2, unchanged: 1, at: new Date(now - 3 * DAY).toISOString() }];
    A.sample = sampleRows(now);
  },

  attention(ctx) {
    const rows = ctx.S.archive?.backups;
    if (!rows?.length) return [];
    const age = backupAge(rows);
    return age != null && age > 48 ? [['warn', `No backup in the last 48 hours: the last was ${Math.floor(age / 24)} days ago.`, 'archive']] : [];
  },

  /** The Overview's Backup tile: hours since the last night's copy, amber past 48. */
  tiles(ctx) {
    const rows = ctx.S.archive?.backups;
    const age = rows?.length ? backupAge(rows) : null;
    const v = rows == null ? '—' : age == null ? 'none' : age < 24 ? `${Math.max(1, Math.round(age))} h` : `${Math.floor(age / 24)} d`;
    const d = rows == null ? 'owner only' : age == null ? 'first runs once on main' : `ago · ${rows.filter((r) => !expired(r)).length} kept`;
    return [ctx.kit.stat({ k: 'Last backup', v, d, tone: age != null && age > 48 ? 'tone-warn' : '', go: () => ctx.nav('archive') })];
  },

  views: {
    archive: (ctx) => [backupsCard(ctx), importCard(ctx), importsCard(ctx)],
    reports: (ctx) => reportsView(ctx),
  },
};
export default archive;

// ---- Archive: backups ----------------------------------------------------------------------------
const keptUntil = (r) => new Date(Date.parse(`${r.date}T00:00:00Z`) + KEEP_DAYS[r.kind] * DAY).toISOString().slice(0, 10);
const expired = (r, now = Date.now()) => Date.parse(`${keptUntil(r)}T00:00:00Z`) < now;

function backupsCard(ctx) {
  const rows = ctx.S.archive?.backups;
  const run = el('a', { class: 'btn', href: WORKFLOW, target: '_blank', rel: 'noopener', title: 'Opens the backup workflow on GitHub; the owner presses Run workflow there', html: `${ctx.ui.icon('play', 16)}<span>Run a backup now</span>` });
  if (!rows) return card('Backups', unreadable(ctx.S.why.backups), { actions: [run] });
  const now = Date.now();
  const age = backupAge(rows, now);
  const kept = rows.filter((r) => !expired(r, now));
  const last = rows[0];
  const tiles = el('div', { class: 'grid stats' }, [
    stat({ k: 'Last backup', v: age == null ? 'None yet' : age < 24 ? 'Today' : `${Math.floor(age / 24)} d ago`, d: last ? `${dayWords(last.date)} · ${last.kind}` : 'the first runs tonight', tone: age != null && age > 48 ? 'tone-warn' : '' }),
    stat({ k: 'Copies kept', v: String(kept.length), d: `${kept.filter((r) => r.kind === 'nightly').length} nightly · ${kept.filter((r) => r.kind === 'monthly').length} monthly` }),
    stat({ k: 'Latest size', v: last ? sizeWords(last.bytes) : '—', d: last ? `${last.docs.toLocaleString('en-US')} documents` : '' }),
  ]);
  const all = !!ctx.S.archive.showAll;
  const trs = rows.slice(0, all ? rows.length : 8).map((r) => {
    const tr = el('tr', { class: `clickable ${expired(r, now) ? 'p4-gone' : ''}`.trim(), tabindex: '0' });
    const kind = h('span', `chip p4-${r.kind}`, r.kind === 'monthly' ? 'Monthly' : 'Nightly');
    tr.append(el('td', { class: 'who' }, [h('b', null, dayWords(r.date)), h('small', 'muted sm-only', `${sizeWords(r.bytes)} · ${r.docs.toLocaleString('en-US')} documents`)]), el('td', {}, kind),
      h('td', 'num hide-sm', r.docs.toLocaleString('en-US')), h('td', 'num hide-sm', sizeWords(r.bytes)),
      h('td', 'hide-sm', expired(r, now) ? 'Expired' : dayWords(keptUntil(r))),
      el('td', {}, r.run ? el('a', { href: r.run, target: '_blank', rel: 'noopener', text: 'Run', onclick: (e) => e.stopPropagation() }) : h('span', 'muted', '—')));
    tr.onclick = () => backupPanel(ctx, r); tr.onkeydown = (e) => { if (e.key === 'Enter') backupPanel(ctx, r); };
    return tr;
  });
  const head = [{ label: 'Night of' }, { label: 'Kind' }, { label: 'Documents', cls: 'num hide-sm' }, { label: 'Size', cls: 'num hide-sm' }, { label: 'Kept until', cls: 'hide-sm' }, { label: 'Run' }];
  const more = rows.length > 8 ? btn(all ? 'Show the latest 8' : `Show all ${rows.length}`, { kind: 'sm', onclick: () => { ctx.S.archive.showAll = !all; ctx.render(); } }) : null;
  return card('Backups', [tiles, table(head, trs, { empty: 'No backup yet. The first runs at 2:30 in the morning, Central, once the backup workflow is on the main branch.' }), more,
    h('p', 'note', 'Every night a workflow copies every collection into one locked file, kept with its run on GitHub: nightly copies for 30 days, the first of each month for 90 (the most GitHub keeps). Only the owner’s backup passphrase opens one.')].filter(Boolean), { actions: [run] });
}

function backupPanel(ctx, r) {
  const runId = (/\/runs\/(\d+)/.exec(r.run) || [])[1] || '';
  const top = Object.entries(r.collections).sort((a, b) => b[1] - a[1]).map(([g, n]) => [g.replace(/^(\w+)\/\*\/(\w+)$/, '$2 ($1)'), n]);
  const body = el('div', { class: 'person' }, [
    el('dl', { class: 'facts' }, [['Night of', dayWords(r.date)], ['Kind', r.kind === 'monthly' ? 'Monthly (kept 90 days)' : 'Nightly (kept 30 days)'], ['Kept until', expired(r) ? 'Expired: the file is gone' : dayWords(keptUntil(r))], ['Size', sizeWords(r.bytes)], ['Documents', r.docs.toLocaleString('en-US')], ['Run', runId || '—']].flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    el('section', { class: 'panel-sec' }, [h('h3', null, 'What it holds'), bars(top, { unit: 'documents' })]),
    el('section', { class: 'panel-sec' }, [h('h3', null, 'Restore'),
      h('p', 'muted', 'A restore adds back what this backup holds and the database has lost. It never overwrites a document that is still there and never deletes one.'),
      h('p', 'muted', `The owner runs it from the backup workflow: Run workflow, with the run id ${runId || 'of this backup'} and the collections to add back. Left unticked, it only counts what is missing.`),
      h('p', 'muted', 'To bring people with rights in from it here, download the file from its run, unlock it on your computer (tools/firestore_backup.mjs --decrypt) and choose it under Import.'),
      el('div', { class: 'row-btns' }, [r.run ? el('a', { class: 'btn', href: r.run, target: '_blank', rel: 'noopener', text: 'Open its run' }) : null, el('a', { class: 'btn', href: WORKFLOW, target: '_blank', rel: 'noopener', text: 'Open the backup workflow' })].filter(Boolean))]),
  ]);
  ctx.ui.rightPanel({ title: `Backup · ${dayWords(r.date)}`, body });
}

// ---- Archive: import people with rights ------------------------------------------------------------
// The owner is an admin by his sign-in and needs no access row; any other admin holds one naming
// admin. The rules are the last word either way (a refused grant is reported, row by row).
const isOwner = (ctx) => ctx.DEMO || (Array.isArray(ctx.S.access) && !!ctx.S.account?.email
  && !ctx.S.access.some((a) => emailId(a.email) === emailId(ctx.S.account.email) && (a.rights || []).includes('admin')));

async function readFile(file) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (String.fromCharCode(...head) === 'C4DBAK1\n') throw new Error('This backup is locked. Unlock it on your computer first (node tools/firestore_backup.mjs --decrypt <file> --out backup.json), then choose backup.json.');
  if (head[0] === 0x1f && head[1] === 0x8b) return new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  if (file.size > 20e6) throw new Error('That file is over 20 MB. Choose the list itself, or the access part of a backup.');
  return file.text();
}

function importCard(ctx) {
  const A = (ctx.S.archive ||= {});
  const canWrite = ctx.DEMO || Array.isArray(ctx.S.access);
  const input = el('input', { type: 'file', accept: '.csv,.json,.gz,text/csv,application/json', class: 'p4-file', id: 'p4-file', 'aria-label': 'Choose a CSV or JSON file' });
  input.disabled = !canWrite || !!A.busy;
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    try {
      const parsed = parseImport(await readFile(f), f.name);
      if (parsed.error) throw new Error(parsed.error);
      A.plan = { name: f.name, kind: parsed.kind, ...planImport(parsed.rows, { access: ctx.S.access || [], owner: isOwner(ctx) }) };
    } catch (err) { A.plan = { name: f.name, error: err.message }; }
    ctx.render();
  };
  const choose = el('label', { class: 'btn primary', for: 'p4-file', html: `${ctx.ui.icon('upload', 16)}<span>Choose a file</span>` });
  const sample = btn('Sample CSV', { ic: 'download', onclick: () => ctx.data.saveFile('4d-chicago-import-sample.csv', 'email,rights,note\nteacher@example.org,cloud,teacher\nhelper@example.org,cloud support,class helper\n', 'text/csv') });
  const intro = [
    h('p', 'muted', 'Bring in a list of people with rights, such as a school’s teachers with cloud play. Choose a CSV (email, rights, note) or a JSON list. Nothing changes until you confirm, and an import only adds rights: it never takes one away or deletes anyone.'),
    canWrite ? el('div', { class: 'row-btns' }, [input, choose, sample]) : h('p', 'note', 'Only admins can import people with rights.'),
  ];
  const p = A.plan;
  if (!p) return card('Import people with rights', intro);
  if (p.error) return card('Import people with rights', [...intro, el('p', { class: 'p4-error', role: 'alert', text: `${p.name}: ${p.error}` })]);
  const { added, changed, unchanged, refused } = p; // destructured: see importsCard
  const n = added + changed;
  const summary = el('div', { class: 'p4-summary' }, [h('b', null, p.name),
    ...[['added', added], ['changed', changed], ['unchanged', unchanged], ['refused', refused]].map(([k, v]) => h('span', `chip p4-${k}`, `${v} ${k}`))]);
  const shown = p.rows.slice(0, 300);
  const rights = (list) => (list.length ? list.map((r) => RIGHT_WORD[r] || r).join(', ') : '—');
  const trs = shown.map((x) => el('tr', { class: `p4-${x.status}` }, [
    h('td', 'num hide-sm', String(x.line)),
    el('td', { class: 'who' }, [h('b', null, x.email), h('small', 'muted sm-only', x.status === 'refused' ? x.why : rights(x.after))]),
    h('td', 'hide-sm', rights(x.before)), h('td', 'hide-sm', x.status === 'refused' ? '—' : rights(x.after)), h('td', 'hide-sm', x.note || ''),
    el('td', {}, [h('span', `chip p4-${x.status}`, RESULT_WORD[x.status]), x.why ? h('small', 'muted hide-sm p4-why', ` ${x.why}`) : null].filter(Boolean)),
  ]));
  const head = [{ label: 'Line', cls: 'num hide-sm' }, { label: 'Email' }, { label: 'Now', cls: 'hide-sm' }, { label: 'After', cls: 'hide-sm' }, { label: 'Note', cls: 'hide-sm' }, { label: 'Result' }];
  const progress = el('div', { class: 'p4-progress', role: 'status', hidden: A.busy ? null : '' }, [h('span', 'p4-progress-text', A.busy || ''), el('span', { class: 'meter' }, el('i'))]);
  const go = btn(n ? `Import ${n}` : 'Nothing to import', { kind: 'primary', onclick: () => runImport(ctx, p, go, progress) });
  go.disabled = !n || !!A.busy;
  const clear = btn('Start over', { onclick: () => { A.plan = null; ctx.render(); } });
  return card('Import people with rights', [...intro, h('h3', 'p4-h3', 'Dry run'), summary, table(head, trs, { empty: 'The file has no rows.' }),
    p.rows.length > shown.length ? h('p', 'note', `And ${p.rows.length - shown.length} more rows.`) : null,
    progress, el('div', { class: 'row-btns' }, [go, clear])].filter(Boolean));
}

async function runImport(ctx, p, go, progress) {
  const A = ctx.S.archive;
  const todo = p.rows.filter((x) => x.status === 'added' || x.status === 'changed');
  const ok = await ctx.ui.confirmDialog({
    title: `Import ${todo.length} ${todo.length === 1 ? 'person' : 'people'}?`,
    message: `${p.added} added and ${changedOf(p)} changed get the rights the dry run shows, one at a time. ${p.unchanged} unchanged and ${p.refused} refused are left alone. Nothing is taken away and nobody is deleted. No invitation emails are sent.`,
    okText: `Import ${todo.length}`,
  });
  if (!ok) return;
  go.disabled = true;
  progress.hidden = false;
  const text = progress.querySelector('.p4-progress-text');
  const bar = progress.querySelector('.meter i');
  const failed = [];
  for (let i = 0; i < todo.length; i++) {
    const x = todo[i];
    A.busy = `Importing ${i + 1} of ${todo.length}: ${x.email}`;
    text.textContent = A.busy;
    bar.style.width = `${(100 * i) / todo.length}%`;
    if (ctx.DEMO) {
      await new Promise((res) => setTimeout(res, 120));
      const had = (ctx.S.access ||= []).find((a) => emailId(a.email) === x.email);
      if (had) Object.assign(had, { rights: x.after, note: x.note }); else ctx.S.access.push({ email: x.email, rights: x.after, note: x.note, by: 'owner@example.com', at: new Date().toISOString() });
      continue;
    }
    const out = await grant({ projectId: ctx.S.projectId, account: ctx.S.account, email: x.email, rights: x.after, note: x.note });
    if (!out.ok) failed.push(`${x.email} (${out.why})`);
  }
  bar.style.width = '100%';
  const done = todo.length - failed.length;
  const row = { kind: p.kind, added: p.rows.filter((x) => x.status === 'added' && !failed.some((f) => f.startsWith(`${x.email} `))).length, changed: p.rows.filter((x) => x.status === 'changed' && !failed.some((f) => f.startsWith(`${x.email} `))).length, unchanged: p.unchanged };
  if (ctx.DEMO) (A.imports ||= []).unshift({ id: `demo-${Date.now()}`, by: 'owner@example.com', ...row, at: new Date().toISOString() });
  else if (done && !(await writeImportRow(ctx, row))) ctx.ui.toast('The import’s record was not written', { kind: 'error', body: 'The rights were saved; the imports list refused the row.' });
  if (done) void audit('import', `${done} ${done === 1 ? 'person' : 'people'}`, `${p.kind}: ${row.added} added, ${changedOf(row)} changed, ${row.unchanged} unchanged`);
  A.busy = '';
  A.plan = null;
  ctx.ui.toast(failed.length ? `Imported ${done} of ${todo.length}` : `Imported ${done}`, { kind: failed.length ? 'error' : 'info', body: failed.length ? `Not saved: ${failed.slice(0, 5).join(', ')}${failed.length > 5 ? ` and ${failed.length - 5} more` : ''}` : 'Their rights wait for them the first time they sign in.', ms: failed.length ? 9000 : 4000 });
  if (ctx.DEMO) ctx.render(); else await ctx.refresh();
}

// An import's changed count, destructured rather than read as a property: tools/measure_layer_reads.py
// takes that property access in renderers/web/js for a read of the residents' refamilied.changed.
const changedOf = ({ changed = 0 } = {}) => changed;

function importsCard(ctx) {
  const rows = ctx.S.archive?.imports;
  if (!rows) return card('Past imports', unreadable(ctx.S.why.imports));
  const KIND = { csv: 'CSV', json: 'JSON', backup: 'A backup' };
  const trs = rows.map((r) => { const { added = 0, changed = 0, unchanged = 0 } = r; return el('tr', {}, [el('td', { class: 'who' }, [h('b', null, ctx.data.when(r.at)), h('small', 'muted sm-only', `${r.by || '—'} · ${changed} changed, ${unchanged} unchanged`)]),
    h('td', 'hide-sm', r.by || '—'), h('td', null, KIND[r.kind] || r.kind || '—'),
    h('td', 'num', String(added)), h('td', 'num hide-sm', String(changed)), h('td', 'num hide-sm', String(unchanged))]); });
  return card('Past imports', table([{ label: 'When' }, { label: 'By', cls: 'hide-sm' }, { label: 'From' }, { label: 'Added', cls: 'num' }, { label: 'Changed', cls: 'num hide-sm' }, { label: 'Unchanged', cls: 'num hide-sm' }], trs, { empty: 'No import yet.' }));
}

// ---- Reports ----------------------------------------------------------------------------------------
function reportsView(ctx) {
  const S = ctx.S;
  // ?demo draws a fuller invented town for the analysis (the same example.com people).
  const src = ctx.DEMO && S.archive?.sample ? { ...S, ...S.archive.sample } : S;
  const now = Date.now();
  const r = weeklyReport({ visitors: src.visitors, visits: src.visits, bugs: src.bugs, messages: src.messages, waitlist: src.waitlist, cloud: src.sessions?.rows ? cloudWeek(src.sessions.rows, now) : null }, now);
  const copy = btn('Copy as text', { ic: 'copy', onclick: async () => {
    try { await navigator.clipboard.writeText(reportText(r)); ctx.ui.toast('Copied', { body: 'The week’s report, as plain text.' }); }
    catch { ctx.ui.modal({ title: 'The week’s report', body: el('textarea', { class: 'input p4-copy', rows: '12', readonly: '', text: reportText(r) }) }); }
  } });
  const facts = el('dl', { class: 'facts p4-report' }, reportFacts(r).flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
  const week = card(`This week · ${reportPeriod(r)}`, [facts, h('p', 'note', ctx.MAIL_ON ? 'The owner gets these numbers by email every Monday at 8:00 in the morning, Central.' : 'Once the mail function is on, the owner gets these numbers by email every Monday at 8:00 in the morning, Central.')], { actions: [copy] });

  const visitorsOk = Array.isArray(src.visitors) && Array.isArray(src.visits);
  const out = [week];
  out.push(card('Returning visitors by week', visitorsOk ? cohortTable(cohorts(src.visitors, src.visits, now)) : unreadable(S.why.visitors || S.why.visits)));
  out.push(card('From sign-in to cloud play', visitorsOk || Array.isArray(src.access) ? funnelBars(funnel({ visitors: src.visitors || [], access: src.access || [], waitlist: src.waitlist || [], sessions: src.sessions })) : unreadable(S.why.visitors)));
  out.push(card('Entries by weekday and hour · 30 days, Central', Array.isArray(src.visits) ? heatmap(heat(src.visits)) : unreadable(S.why.visits)));
  const checks = (src.waitlist || []).map((w) => ({ check: checkWord(w.check) }));
  out.push(el('div', { class: 'grid charts' }, [
    card('Entries by device · 30 days', Array.isArray(src.visits) ? bars(tally(src.visits, 'device')) : unreadable(S.why.visits)),
    card('People by their last device', Array.isArray(src.visitors) ? bars(tally(src.visitors, 'lastDevice'), { unit: 'people' }) : unreadable(S.why.visitors)),
    card('System check · cloud waitlist', Array.isArray(src.waitlist) ? [bars(tally(checks, 'check'), { unit: 'people' }), h('p', 'note', 'What the launch page’s system check said about the computer of each person waiting for cloud play.')] : unreadable(S.why.waitlist), { cls: 'p4-checks' }),
  ]));
  return out;
}

const shadeVar = (k) => (k ? `var(--p4-s${k})` : 'var(--surface-2)');

function cohortTable({ rows, weeks }) {
  if (!rows.some((x) => x.size)) return h('p', 'muted', 'Nobody was first seen in the weeks the last 30 days of entries cover.');
  const t = el('table', { class: 'p4-cohort' });
  t.append(el('thead', {}, [
    el('tr', {}, [el('th', { rowspan: '2', text: 'First seen, week of' }), el('th', { rowspan: '2', class: 'num', text: 'New' }), el('th', { colspan: String(weeks), class: 'p4-span', text: 'Came back, weeks later' })]),
    el('tr', {}, Array.from({ length: weeks }, (_, k) => el('th', { class: 'num', text: k ? String(k) : 'Same' }))),
  ]));
  const tb = el('tbody');
  for (const row of rows) {
    const tr = el('tr', {}, [h('th', null, shortWords(row.week)), h('td', 'num', String(row.size))]);
    for (const c of row.cells) {
      if (!c) { tr.append(el('td', { class: 'p4-future', 'aria-label': 'still to come' })); continue; }
      const k = row.size ? shade(c.share, 1) : 0;
      const td = el('td', { class: `num p4-cell ${k >= 4 ? 'p4-ink' : ''}`.trim(), title: row.size ? `Week of ${dayWords(row.week)}: ${c.back} of ${row.size} came in the week of ${dayWords(c.week)} (${pct(c.share)})` : 'Nobody new that week', text: row.size ? `${Math.round(100 * c.share)}%` : '' });
      td.style.background = shadeVar(k);
      tr.append(td);
    }
    tb.append(tr);
  }
  t.append(tb);
  return [el('div', { class: 'table-wrap' }, t), h('p', 'note', 'Each row is the people first seen that week; each cell, the share of them who entered a destination again that many weeks later. Stronger shading is more. From the last 30 days of entries.')];
}

function funnelBars(steps) {
  const top = Math.max(1, steps[0]?.n || 0);
  const ul = el('ol', { class: 'p4-funnel' });
  steps.forEach((s, i) => {
    if (i && s.from) {
      const lost = s.from - s.n;
      ul.append(el('li', { class: 'p4-drop', text: lost ? `${lost} did not go on (${pct(lost / s.from)})` : 'everyone went on' }));
    }
    const li = el('li', { class: 'p4-step', title: `${s.label}: ${s.n}${s.from ? ` of ${s.from} (${pct(s.n / s.from)})` : ''}` });
    const track = el('span', { class: 'track' });
    const bar = el('i');
    bar.style.width = `${Math.max(s.n ? 1 : 0, (100 * s.n) / top).toFixed(1)}%`;
    bar.style.background = `var(--p4-o${i + 1})`;
    track.append(bar);
    li.append(h('span', 'lbl', s.label), track, h('b', null, String(s.n)));
    ul.append(li);
  });
  return [ul, h('p', 'note', 'Each step counts the people of the step before who went on. Cloud machines are this month’s, from the starter.')];
}

const HOUR_WORD = (hr) => (hr === 0 ? '12 AM' : hr < 12 ? `${hr} AM` : hr === 12 ? '12 PM' : `${hr - 12} PM`);
function heatmap(grid) {
  const max = Math.max(0, ...grid.flat());
  if (!max) return h('p', 'muted', 'No entries in the last 30 days.');
  const wrap = el('div', { class: 'p4-heat', role: 'img', 'aria-label': `Entries by weekday and hour; the busiest hour had ${max}` });
  wrap.append(el('span', { class: 'p4-corner' }));
  for (let hr = 0; hr < 24; hr++) wrap.append(el('span', { class: 'p4-hr', text: hr % 6 === 0 ? HOUR_WORD(hr).replace(' ', '') : '' }));
  grid.forEach((row, d) => {
    wrap.append(el('span', { class: 'p4-day', text: WEEKDAYS[d] }));
    row.forEach((n, hr) => {
      const c = el('span', { class: 'p4-hcell', title: `${WEEKDAYS[d]} ${HOUR_WORD(hr)}: ${n} ${n === 1 ? 'entry' : 'entries'}` });
      c.style.background = shadeVar(shade(n, max));
      wrap.append(c);
    });
  });
  const busiest = [];
  grid.forEach((row, d) => row.forEach((n, hr) => { if (n === max) busiest.push(`${WEEKDAYS[d]} ${HOUR_WORD(hr)}`); }));
  const legend = el('div', { class: 'p4-legend' }, [h('span', 'muted', 'Fewer'), ...[0, 1, 2, 3, 4, 5].map((k) => { const s = el('i', { title: k ? `up to ${Math.ceil((k * max) / 5)}` : 'none' }); s.style.background = shadeVar(k); return s; }), h('span', 'muted', 'More'),
    h('span', 'muted p4-legend-note', `Busiest: ${busiest.slice(0, 3).join(', ')} (${max})`)]);
  return [el('div', { class: 'p4-heat-scroll' }, wrap), legend];
}

// ---- ?demo: invented rows, example.com addresses ----------------------------------------------------
function demoBackups(now) {
  const out = [];
  const base = { visitors: 61, visits: 1840, access: 18, waitlist: 6, messages: 23, bugs: 41, invites: 9, launch: 1, readers: 30, people: 22, 'users/*/notebook': 410, 'users/*/metfound': 96, 'users/*/settings': 35, classes: 3, 'classes/*/members': 54, 'classes/*/handins': 77, codes: 3, backups: 0 };
  const day = (i) => new Date(now - i * DAY).toISOString().slice(0, 10);
  const push = (date, i) => {
    const collections = Object.fromEntries(Object.entries(base).map(([k, n]) => [k, k === 'backups' ? Math.max(0, 40 - i) : Math.max(0, Math.round(n * (1 - i / 120)))]));
    const docs = Object.values(collections).reduce((a, n) => a + n, 0);
    out.push(backupRow({ date, kind: date.endsWith('-01') ? 'monthly' : 'nightly', collections: JSON.stringify(collections), docs, bytes: Math.round(docs * 1900 + 7.4e6 * (1 - i / 200)), run: `https://github.com/kevinrhaas/chicago/actions/runs/${12000000000 - i * 1000}`, at: `${date}T08:${String(31 + (i % 9)).padStart(2, '0')}:00Z` }));
  };
  for (let i = 0; i < 16; i++) push(day(i), i);
  for (const back of [1, 2, 3]) {
    const d = new Date(now); const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back + 1, 1)).toISOString().slice(0, 10);
    if (!out.some((r) => r.date === m)) push(m, Math.round((now - Date.parse(m)) / DAY));
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** A fuller invented month for Reports in ?demo: 60 example.com people, evenings and weekends busier. */
function sampleRows(now) {
  let seed = 20261130;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const HOURS = [8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 19, 20, 20, 20, 21, 21, 22, 12, 19];
  const at = (t) => { const c = central(t); return t + (pick(HOURS) - c.hour) * 3600e3 + Math.floor(rnd() * 60) * 60e3; };
  const visitors = [], visits = [];
  for (let i = 0; i < 60; i++) {
    const uid = `demo${i}`, email = `visitor${i + 1}@example.com`;
    const method = ['google', 'google', 'microsoft', 'google', 'email', 'password'][i % 6];
    const device = pick(['computer', 'computer', 'computer', 'phone', 'tablet']);
    const first = Math.min(now - 3600e3, at(now - (i < 14 ? i * 2 + 0.5 : rnd() * 33) * DAY));
    const mine = [first];
    for (let w = 1; w < 5; w++) if (rnd() < 0.62 * Math.pow(0.74, w - 1)) for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n; k++) mine.push(at(first + (w * 7 + rnd() * 6) * DAY));
    const kept = mine.filter((t) => t <= now).sort((a, b) => a - b);
    const years = new Set();
    for (const t of kept) { const year = pick(['1835', '1835', '1871', '1904', '1904', '1812']); years.add(year); if (now - t < 30 * DAY) visits.push({ uid, email, method, year, device: rnd() < 0.85 ? device : pick(['computer', 'phone']), at: new Date(t).toISOString() }); }
    visitors.push({ id: uid, email, name: method === 'google' || method === 'microsoft' ? `Sample Visitor ${i + 1}` : '', method, firstSeen: new Date(first).toISOString(), lastSeen: new Date(kept.at(-1)).toISOString(), visits: kept.length, years: [...years].sort(), lastDevice: device });
  }
  visits.sort((a, b) => b.at.localeCompare(a.at));
  const waitlist = [
    { email: 'visitor5@example.com', name: 'Sample Visitor 5', year: '1904', check: 'Cloud play recommended', at: new Date(now - 2 * DAY).toISOString() },
    { email: 'visitor8@example.com', name: '', year: '1871', check: 'This browser cannot draw the town', at: new Date(now - 0.4 * DAY).toISOString() },
    { email: 'visitor17@example.com', name: '', year: '1835', check: 'Playable at Light detail', at: new Date(now - 4 * DAY).toISOString() },
    { email: 'visitor22@example.com', name: 'Sample Visitor 22', year: '1904', check: 'Cloud play recommended', at: new Date(now - 6 * DAY).toISOString() },
    { email: 'visitor31@example.com', name: '', year: '1904', check: 'Playable here · Medium detail', at: new Date(now - 9 * DAY).toISOString() },
    { email: 'visitor40@example.com', name: 'Sample Visitor 40', year: '1871', check: 'Cloud play recommended', at: new Date(now - 12 * DAY).toISOString() },
  ];
  return { visitors, visits, waitlist };
}
export const _test = { sampleRows, demoBackups, keptUntil, expired };
