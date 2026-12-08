/**
 * Console phase 4 (owner, 2026-11-30): the pure side of Archive and Reports, free of the page
 * so tools/test_console_archive.mjs can hold every number the page shows.
 *
 *   weeklyReport(rows, now)   the week's numbers: new people, entries by year, cloud play,
 *                             bugs opened, messages, the waitlist. firebase/functions/report.js
 *                             holds a copy (a function cannot import from the site) and the
 *                             test holds the two to the same answers.
 *   reportFacts / reportText  the report as label and value pairs, and as plain text
 *   cohorts, funnel, heat,    Reports: returning visitors by week, the path from sign-in to
 *   checkWord                 cloud play, entries by weekday and hour, the system check's words
 *   parseImport, planImport   Archive's import of people with rights: a CSV or JSON file read
 *                             in the browser, and its dry run (added, changed, unchanged,
 *                             refused). An import never takes a right away and never deletes.
 *   backupRow, backupDocs     the nightly backup's list row, and a backup file's documents
 *
 * Times are Central (America/Chicago), the owner's own, as everywhere in the console.
 */
import { mergePeople } from './visitors.js';
import { emailOk, emailId, RIGHTS, NOTE_MAX } from './launch-rights.js';
import { fromFields } from './visitor-store.js';

export const DAY = 86400000;
export const WEEK = 7 * DAY;

// ---- the weekly report (copied in firebase/functions/report.js; the test keeps them equal) ----
const shortDay = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' });
const round2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The week before `now`: who came, what they entered, what cloud play cost, what broke. A
 * source that could not be read is null, and its line says so. */
export function weeklyReport({ visitors = null, visits = null, bugs = null, messages = null, waitlist = null, cloud = null } = {}, now = Date.now()) {
  const ago = (iso) => now - Date.parse(iso);
  const thisWeek = (iso) => { const a = ago(iso); return a >= 0 && a < WEEK; };
  const weekBefore = (iso) => { const a = ago(iso); return a >= WEEK && a < 2 * WEEK; };
  const week = visits ? visits.filter((v) => thisWeek(v.at)) : null;
  const years = new Map();
  for (const visit of week || []) {
    if ((!visit.surface || visit.surface === 'years') && /^[0-9]{4}$/.test(visit.year || ''))
      years.set(visit.year, (years.get(visit.year) || 0) + 1);
  }
  const fresh = visitors ? visitors.filter((v) => thisWeek(v.firstSeen)).sort((a, b) => String(b.firstSeen).localeCompare(String(a.firstSeen))) : null;
  const reports = bugs ? bugs.filter((b) => thisWeek(b.at)) : null;
  const kinds = { bug: 0, crash: 0, context: 0, error: 0 };
  for (const b of reports || []) if (b.kind in kinds) kinds[b.kind]++;
  return {
    from: new Date(now - WEEK).toISOString(), to: new Date(now).toISOString(),
    newPeople: fresh ? fresh.length : null,
    newPeopleBefore: visitors ? visitors.filter((v) => weekBefore(v.firstSeen)).length : null,
    newNames: fresh ? fresh.map((v) => v.email || v.name || 'an address-less sign-in') : [],
    people: week ? new Set(week.map((v) => v.uid)).size : null,
    entries: week ? week.length : null,
    entriesBefore: visits ? visits.filter((v) => weekBefore(v.at)).length : null,
    byYear: week ? [...years].sort((a, b) => String(a[0]).localeCompare(String(b[0]))) : null,
    cloud: cloud ? { sessions: cloud.sessions || 0, hours: round2(cloud.hours), dollars: round2(cloud.dollars) } : null,
    bugs: reports ? { all: reports.length, ...kinds } : null,
    messages: messages ? messages.filter((m) => thisWeek(m.at)).length : null,
    waiting: waitlist ? waitlist.length : null,
    newWaiting: waitlist ? waitlist.filter((w) => thisWeek(w.at)).length : null,
  };
}

/** Cloud play in the week: the starter's session rows ({ start, hours, cost }). */
export function cloudWeek(rows = [], now = Date.now()) {
  const week = rows.filter((x) => { const a = now - Date.parse(x.start); return a >= 0 && a < WEEK; });
  return { sessions: week.length, hours: round2(week.reduce((s, x) => s + (Number(x.hours) || 0), 0)), dollars: round2(week.reduce((s, x) => s + (Number(x.cost) || 0), 0)) };
}

export const reportPeriod = (r) => `${shortDay.format(new Date(r.from))} to ${shortDay.format(new Date(r.to))}`;

/** The report as [label, value] pairs: the email's table, the console's preview. */
export function reportFacts(r) {
  const before = (n, b) => (b == null ? '' : ` (the week before: ${b})`);
  const no = 'not readable';
  const names = r.newNames.length > 8 ? `${r.newNames.slice(0, 8).join(', ')} and ${r.newNames.length - 8} more` : r.newNames.join(', ');
  const b = r.bugs;
  const bugWords = b ? [b.bug && plural(b.bug, 'bug report'), b.crash && plural(b.crash, 'crash', 'crashes'), b.context && plural(b.context, 'display reset'), b.error && plural(b.error, 'error')].filter(Boolean).join(', ') : '';
  return [
    ['New people', r.newPeople == null ? no : `${r.newPeople}${before(r.newPeople, r.newPeopleBefore)}`],
    ['Who is new', names],
    ['People in', r.people == null ? no : String(r.people)],
    ['Entries', r.entries == null ? no : `${r.entries}${before(r.entries, r.entriesBefore)}`],
    ['Entries by year', r.byYear == null ? no : r.byYear.length ? r.byYear.map(([y, n]) => `${y}: ${n}`).join(' · ') : 'none'],
    ['Cloud play', r.cloud ? `${plural(r.cloud.sessions, 'session')} · ${r.cloud.hours.toFixed(1)} machine hours · $${r.cloud.dollars.toFixed(2)}` : 'on the console’s Cloud play page'],
    ['Bugs opened', b == null ? no : b.all ? `${b.all} (${bugWords})` : '0'],
    ['Messages', r.messages == null ? no : String(r.messages)],
    ['Waitlist', r.waiting == null ? no : `${r.waiting} waiting · ${r.newWaiting} new this week`],
  ].filter(([, v]) => v !== '');
}

export const reportSubject = (r) => `4D Chicago this week: ${r.newPeople ?? '?'} new, ${r.entries ?? '?'} entries`;

/** The report as plain text (the console's Copy as text). */
export function reportText(r) {
  return [`${reportSubject(r)}`, reportPeriod(r), '', ...reportFacts(r).map(([k, v]) => `${k}: ${v}`)].join('\n') + '\n';
}

// ---- Central time ------------------------------------------------------------------------------
const centralParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', hourCycle: 'h23' });
export const WEEKDAYS = Object.freeze(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
/** A time in Central: its date, weekday (0 = Monday) and hour. */
export function central(t) {
  const p = Object.fromEntries(centralParts.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), wd: WEEKDAYS.indexOf(p.weekday), hour: Number(p.hour) % 24 };
}
/** The Monday (Central) of the week a time falls in, as YYYY-MM-DD. */
export function mondayOf(t) {
  const c = central(t);
  return new Date(Date.UTC(c.y, c.m - 1, c.d) - c.wd * DAY).toISOString().slice(0, 10);
}
const weeksBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / WEEK);

// ---- Reports -----------------------------------------------------------------------------------
/**
 * Returning visitors by week: one row per week people were first seen (Central weeks from
 * Monday), one column per week since, each cell the share of that week's new people who
 * entered a year in it. Built from the entries the console reads (30 days), so only the weeks
 * that window covers whole are rows; a week still to come is null.
 */
export function cohorts(visitors = [], visits = [], now = Date.now(), { days = 30 } = {}) {
  const start = now - days * DAY;
  // The first week the window holds whole (a week begun before it would lose its first entries).
  const firstWeek = central(start).wd === 0 && central(start).hour === 0 ? mondayOf(start) : mondayOf(start + WEEK);
  const nowWeek = mondayOf(now);
  const span = weeksBetween(firstWeek, nowWeek);
  const seen = new Map();
  for (const v of visits) {
    const t = Date.parse(v.at);
    if (!(t >= start)) continue;
    if (!seen.has(v.uid)) seen.set(v.uid, new Set());
    seen.get(v.uid).add(mondayOf(t));
  }
  const rows = [];
  for (let i = 0; i <= span; i++) {
    const week = new Date(Date.parse(firstWeek) + i * WEEK).toISOString().slice(0, 10);
    const people = visitors.filter((v) => v.firstSeen && mondayOf(Date.parse(v.firstSeen)) === week);
    const cells = [];
    for (let k = 0; k <= span; k++) {
      if (i + k > span) { cells.push(null); continue; }
      const wk = new Date(Date.parse(week) + k * WEEK).toISOString().slice(0, 10);
      const back = people.filter((p) => seen.get(p.id)?.has(wk)).length;
      cells.push({ week: wk, back, of: people.length, share: people.length ? back / people.length : 0 });
    }
    rows.push({ week, size: people.length, cells });
  }
  return { weeks: span + 1, rows };
}

/**
 * The path from sign-in to cloud play, each step a part of the one before: signed in (a
 * visitor row or a waitlist row), entered a year, asked for or was given cloud play, has it,
 * started a cloud machine this month.
 */
export function funnel({ visitors = [], access = [], waitlist = [], sessions = null } = {}) {
  const people = mergePeople({ visitors, access, waitlist });
  const played = new Set((sessions?.rows || []).map((x) => x.uid).filter(Boolean));
  const cloudy = (p) => p.rights.includes('cloud') || p.rights.includes('admin');
  const steps = [
    ['Signed in', (p) => p.visitor || !!p.waiting],
    ['Entered a year', (p) => p.visitor && p.years.length > 0],
    ['Asked for or given cloud play', (p) => !!p.waiting || cloudy(p)],
    ['Has cloud play', cloudy],
    ['Started a cloud machine this month', (p) => played.has(p.uid)],
  ];
  let left = people;
  return steps.map(([label, keep], i) => {
    const before = left.length;
    left = left.filter(keep);
    return { label, n: left.length, from: i ? before : null };
  });
}

/** Entries by weekday (Monday first) and hour, Central: a 7 x 24 grid of counts. */
export function heat(visits = []) {
  const grid = WEEKDAYS.map(() => new Array(24).fill(0));
  for (const v of visits) {
    const t = Date.parse(v.at);
    if (!Number.isFinite(t)) continue;
    const c = central(t);
    if (c.wd >= 0) grid[c.wd][c.hour]++;
  }
  return grid;
}
/** Which of `steps` shades a count falls in (0 = none, 1..steps by share of the busiest). */
export const shade = (n, max, steps = 5) => (n > 0 && max > 0 ? Math.max(1, Math.ceil((steps * n) / max)) : 0);

/** The launch page's system check verdict (portal/launch-check.js titles), in a word or three. */
export function checkWord(check = '') {
  const s = String(check || '').trim();
  if (!s) return 'Not checked';
  if (/cannot draw/i.test(s)) return 'Cannot draw the town';
  if (/cloud play recommended/i.test(s)) return 'Cloud play recommended';
  if (/^ready/i.test(s)) return 'Ready';
  if (/^playable/i.test(s)) return 'Playable, lower detail';
  if (/could not be read|checking/i.test(s)) return 'Not checked';
  return s.split(' · ')[0].replace(/^./, (c) => c.toUpperCase()).slice(0, 40);
}

// ---- Import: people with rights ------------------------------------------------------------------
/** CSV rows (RFC 4180 quotes, commas or semicolons, CRLF or LF) as arrays of cells. */
export function csvRows(text) {
  const out = [];
  let row = [], cell = '', q = false;
  const src = String(text || '').replace(/^﻿/, '');
  const sep = (src.split('\n')[0].match(/;/g) || []).length > (src.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) out.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) out.push(row);
  return out;
}

/** "cloud admin", "Cloud play; admin", ['cloud'] → { rights, unknown }. */
export function readRights(v) {
  const words = (Array.isArray(v) ? v.join(' ') : String(v ?? '')).toLowerCase().replace(/cloud[\s_-]*play/g, 'cloud').split(/[\s,;|+/]+/).filter(Boolean);
  const rights = RIGHTS.filter((r) => words.includes(r));
  return { rights, unknown: [...new Set(words.filter((w) => !RIGHTS.includes(w) && w !== 'and'))] };
}

const row = (email, rights, note, line) => ({ email: String(email ?? '').trim(), rights, note: typeof note === 'string' ? note.trim() : '', line });

/**
 * A file an admin chose, as rows to import: a CSV (email, rights, note; a header row is
 * optional), a JSON array of { email, rights, note }, the console's own Everything export
 * ({ people }), or a backup file ({ collections: { access } }). → { kind, rows, error }
 */
export function parseImport(text, name = '') {
  const src = String(text || '').trim();
  if (!src) return { kind: '', rows: [], error: 'The file is empty.' };
  if (/^[[{]/.test(src) || /\.json$/i.test(name)) {
    let data;
    try { data = JSON.parse(src); } catch { return { kind: 'json', rows: [], error: 'That is not JSON the console can read.' }; }
    if (data?.format === 'chicago-4d-firestore-backup') {
      const docs = data.collections?.access || [];
      return { kind: 'backup', rows: docs.map((d, i) => { const f = fromFields(d.fields); return row(f.email || d.id, readRights(f.rights), f.note, i + 1); }) };
    }
    const list = Array.isArray(data) ? data : Array.isArray(data?.access) ? data.access : Array.isArray(data?.people) ? data.people : null;
    if (!list) return { kind: 'json', rows: [], error: 'The JSON holds no list of people (an array, or "access" or "people").' };
    return { kind: 'json', rows: list.map((p, i) => row(p?.email, readRights(p?.rights), p?.note, i + 1)) };
  }
  const cells = csvRows(src);
  const head = cells[0].map((c) => c.trim().toLowerCase());
  const hasHead = head.includes('email') || head.includes('address');
  const at = (k, fallback) => { const i = head.indexOf(k); return hasHead ? i : fallback; };
  const ei = hasHead ? Math.max(at('email'), at('address')) : 0;
  const ri = at('rights', 1);
  const ni = at('note', 2);
  return { kind: 'csv', rows: cells.slice(hasHead ? 1 : 0).map((c, i) => row(c[ei], readRights(ri >= 0 && c[ri] !== undefined ? c[ri] : 'cloud'), ni >= 0 ? (c[ni] || '') : '', i + (hasHead ? 2 : 1))) };
}

const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
/**
 * The dry run: what each row would do to the rights already granted (`access`). Rights are
 * added to what a person has, never taken away; a note replaces the note only when it has one.
 * Refused: not an email, no right or an unknown one, admin from anyone but the owner, or an
 * existing admin's row from anyone but the owner (the rules refuse both). A second row for the
 * same address joins the first.
 */
export function planImport(rows = [], { access = [], owner = false } = {}) {
  const had = new Map(access.map((a) => [emailId(a.email), a]));
  const byEmail = new Map();
  const refused = [];
  for (const r of rows) {
    const email = emailId(r.email);
    const why = !emailOk(email) ? `not an email address${r.email ? ` (${String(r.email).slice(0, 60)})` : ''}`
      : r.rights.unknown.length ? `unknown right: ${r.rights.unknown.join(', ')}`
        : !r.rights.rights.length ? 'no right named (cloud or admin)'
          : r.rights.rights.includes('admin') && !owner ? 'only the owner gives admin'
            : '';
    if (why) { refused.push({ email: email || '—', line: r.line, status: 'refused', why, before: [], after: [], note: r.note }); continue; }
    const prev = byEmail.get(email);
    if (prev) { prev.want = [...new Set([...prev.want, ...r.rights.rights])]; if (r.note) prev.wantNote = r.note; prev.lines.push(r.line); continue; }
    byEmail.set(email, { email, want: r.rights.rights, wantNote: r.note, lines: [r.line] });
  }
  const out = [];
  for (const p of byEmail.values()) {
    const a = had.get(p.email);
    const before = a ? RIGHTS.filter((x) => (a.rights || []).includes(x)) : [];
    const after = RIGHTS.filter((x) => before.includes(x) || p.want.includes(x));
    const note = (p.wantNote || a?.note || '').slice(0, NOTE_MAX);
    const base = { email: p.email, line: p.lines[0], before, after, note };
    if (a && before.includes('admin') && !owner) { out.push({ ...base, status: 'refused', why: 'already an admin: only the owner changes an admin' }); continue; }
    if (!a) out.push({ ...base, status: 'added', why: '' });
    else if (!same(before, after) || note !== (a.note || '')) out.push({ ...base, status: 'changed', why: '' });
    else out.push({ ...base, status: 'unchanged', why: '' });
  }
  const all = [...out, ...refused].sort((x, y) => x.line - y.line);
  const count = (s) => all.filter((x) => x.status === s).length;
  return { rows: all, added: count('added'), changed: count('changed'), unchanged: count('unchanged'), refused: count('refused') };
}

/** The audit row an import leaves (imports/<id>, docs/SIGN-IN.md rules): { by, kind, added, changed, unchanged, at }. */
export function importWrite(root, { id, by, kind, added, changed, unchanged }) {
  const I = (n) => ({ integerValue: String(Math.max(0, Math.floor(Number(n) || 0))) });
  return {
    update: { name: `${root}/imports/${id}`, fields: { by: { stringValue: emailId(by) }, kind: { stringValue: ['csv', 'json', 'backup'].includes(kind) ? kind : 'csv' }, added: I(added), changed: I(changed), unchanged: I(unchanged) } },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
    currentDocument: { exists: false },
  };
}

// ---- Archive: the nightly backup's list ------------------------------------------------------------
/** One backups/<date> row as the page shows it (collections arrive as a JSON string). */
export function backupRow(d = {}) {
  let collections = {};
  try { collections = typeof d.collections === 'string' ? JSON.parse(d.collections) : (d.collections || {}); } catch { collections = {}; }
  return { id: d.id || d.date || '', date: d.date || d.id || '', kind: d.kind === 'monthly' ? 'monthly' : 'nightly', collections, docs: Number(d.docs) || Object.values(collections).reduce((a, n) => a + (Number(n) || 0), 0), bytes: Number(d.bytes) || 0, run: /^https:\/\/github\.com\//.test(d.run || '') ? d.run : '', at: d.at || '' };
}
/** The newest backup's age in hours, or null when there is none. */
export function backupAge(rows = [], now = Date.now()) {
  const t = Math.max(...rows.map((r) => Date.parse(r.at || r.date)).filter(Number.isFinite));
  return Number.isFinite(t) ? (now - t) / 3600e3 : null;
}
export const sizeWords = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : bytes >= 1e3 ? `${Math.round(bytes / 1e3)} KB` : `${bytes} B`);
