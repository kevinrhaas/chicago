// -----------------------------------------------------------------------
// report.js — the owner's weekly report (console phase 4, owner 2026-11-30: "a weekly email to
// the owner from the existing mail function: new people, entries by year, cloud hours and
// spend, bugs opened"). index.js schedules it for Monday 08:00 Central and sends it through
// the same Resend helper as every other email; this file reads Firestore and says the words.
//
// The numbers are the console's own: weeklyReport, cloudWeek and reportFacts are copied from
// renderers/web/js/console-report.js (a function cannot import from the site), and
// chicago/4d/tools/test_console_archive.mjs holds the two copies to the same answers.
//
// Cloud play's hours and spend come from the cloud starter's ledger, one object a month in
// the chicago-stream project's bucket (tools/stream/starter). The function reads it only if
// the owner has let its service account read that bucket; otherwise the line says the
// numbers are on the console's Cloud play page.
// -----------------------------------------------------------------------

import { INBOX, mail, pageUrl } from './mail.js';

const DAY = 86400000;
const WEEK = 7 * DAY;
export const LEDGER_BUCKET = process.env.LEDGER_BUCKET || 'chicago-stream-ledger';
// The starter's own rates and longest run (tools/stream/starter/lib.mjs HOUR_COST, MAX_RUN_SECONDS).
export const HOUR_COST = Object.freeze({ spot: 0.75, demand: 1.05 });
export const MAX_RUN_HOURS = 2;

// ---- copied from renderers/web/js/console-report.js (keep them the same) ----------------------
const shortDay = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' });
const round2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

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

export function cloudWeek(rows = [], now = Date.now()) {
  const week = rows.filter((x) => { const a = now - Date.parse(x.start); return a >= 0 && a < WEEK; });
  return { sessions: week.length, hours: round2(week.reduce((s, x) => s + (Number(x.hours) || 0), 0)), dollars: round2(week.reduce((s, x) => s + (Number(x.cost) || 0), 0)) };
}

export const reportPeriod = (r) => `${shortDay.format(new Date(r.from))} to ${shortDay.format(new Date(r.to))}`;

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
// ---- end of the copy ------------------------------------------------------------------------------

/** The starter's ledger (hours/<YYYY-MM>.json) as session rows: { start, hours, cost }. */
export function ledgerRows(ledger, now = Date.now()) {
  return Object.values(ledger?.sessions ?? {}).map((s) => {
    const start = Date.parse(s.start);
    const end = s.end ? Date.parse(s.end) : Math.min(now, start + MAX_RUN_HOURS * 3600e3);
    const hours = Number.isFinite(start) && end > start ? (end - start) / 3600e3 : 0;
    return { start: s.start || '', hours, cost: hours * (s.spot === false ? HOUR_COST.demand : HOUR_COST.spot) };
  });
}

/** The email: to the project's inbox, a button to the console's Reports. */
export function reportEmail(r, { to = INBOX, link = `${pageUrl('live', 'visitors')}#reports` } = {}) {
  return mail({
    to, subject: reportSubject(r), heading: 'The week in 4D Chicago',
    lines: [`${reportPeriod(r)}, Central time.`],
    facts: reportFacts(r), link, button: 'Open the console',
    foot: 'Sent every Monday morning. The console’s Reports page has the same numbers, returning visitors and busy hours.',
  });
}

// ---- reading Firestore (Admin SDK; the rules do not bind it) ------------------------------------
const iso = (v) => (v?.toDate ? v.toDate().toISOString() : typeof v === 'string' ? v : '');
const rowsOf = (snap, fields) => snap.docs.map((d) => {
  const x = d.data();
  return Object.fromEntries([['id', d.id], ...fields.map((f) => [f, ['at', 'firstSeen', 'lastSeen'].includes(f) ? iso(x[f]) : x[f] ?? ''])]);
});

/** Read the fortnight, build the report, send it. Never throws; says what it did. */
export async function sendWeeklyReport({ db, send, logger, readLedger = null, now = Date.now() }) {
  const since = (days) => new Date(now - days * DAY);
  const read = async (what, fn) => { try { return await fn(); } catch (err) { logger.warn(`weekly report: ${what} not read`, { error: err.message }); return null; } };
  const [visitors, visits, bugs, messages, waitlist] = await Promise.all([
    read('visitors', async () => rowsOf(await db.collection('visitors').select('email', 'name', 'firstSeen').get(), ['email', 'name', 'firstSeen'])),
    read('visits', async () => rowsOf(await db.collection('visits').where('at', '>=', since(14)).select('uid', 'year', 'at').get(), ['uid', 'year', 'at'])),
    read('bugs', async () => rowsOf(await db.collection('bugs').where('at', '>=', since(7)).select('kind', 'at').get(), ['kind', 'at'])),
    read('messages', async () => rowsOf(await db.collection('messages').where('at', '>=', since(7)).select('at').get(), ['at'])),
    read('waitlist', async () => rowsOf(await db.collection('waitlist').select('at').get(), ['at'])),
  ]);
  let cloud = null;
  if (readLedger) {
    const months = [...new Set([since(7), new Date(now)].map((d) => d.toISOString().slice(0, 7)))];
    const ledgers = await read('the cloud ledger', () => Promise.all(months.map(readLedger)));
    if (ledgers) cloud = cloudWeek(ledgers.flatMap((l) => ledgerRows(l, now)), now);
  }
  const r = weeklyReport({ visitors, visits, bugs, messages, waitlist, cloud }, now);
  try {
    const id = await send(reportEmail(r));
    logger.info('weekly report sent', { id });
    return { ok: true, report: r };
  } catch (err) {
    logger.warn('weekly report not sent', { error: err.message });
    return { ok: false, report: r };
  }
}
