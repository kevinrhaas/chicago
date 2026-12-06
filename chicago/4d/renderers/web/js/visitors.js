import { destinationOf } from './visit-destination.js';
/**
 * The console's data (visitors.html; the page itself is js/console.js).
 *
 * T-3576 began this as the owner's visitor list: the owner signs in with Google and the page
 * reads the visitor list and the last 30 days of entries over Firestore REST
 * (visitor-store.js). The security rules decide who may read: anyone else gets a refusal.
 * The management console (2026-11-30, phase 1) keeps every reader and helper here, free of
 * the page, so the tools can test them: the people merged with their rights and the
 * waitlist, the overview's numbers, the cloud starter's calls, CSV and JSON exports, the
 * health checks, and the invented rows `?demo` draws (example.com addresses, nothing real).
 */
import { METHOD_LABEL } from './sign-in.js';

export const DAY = 86400000;
export { METHOD_LABEL };
export const methodLabel = m => METHOD_LABEL[m] || m || '—';

const central = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});
export const centralDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' });
export const when = iso => (iso ? central.format(new Date(iso)) + ' CT' : '—');

/** Counts of `key` over `rows`, largest first. */
export function tally(rows, key) {
  const out = new Map();
  for (const row of rows) { const k = row[key] || '—'; out.set(k, (out.get(k) || 0) + 1); }
  return [...out.entries()].sort((a, b) => b[1] - a[1]);
}

/** The last `n` days (Central) with how many entries each had, oldest first. */
export function byDay(visits, now = Date.now(), n = 14) {
  const days = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = centralDay.format(new Date(now - i * DAY));
    days.push([day.slice(5), visits.filter(v => centralDay.format(new Date(v.at)) === day).length]);
  }
  return days;
}

// ---- People: one row per address, from the visitor list, the grants and the waitlist ------
const lower = s => String(s ?? '').trim().toLowerCase();
/**
 * Everyone the console knows, by sign-in address: visitors (who came in), access rows (rights
 * granted, maybe before they ever signed in) and the cloud waitlist. A visitor without an
 * address (an email-only sign-in that typed none) keeps their uid as the key.
 */
export function mergePeople({ visitors = [], access = [], waitlist = [] } = {}) {
  const out = new Map();
  const row = (key) => {
    if (!out.has(key)) out.set(key, { key, email: '', name: '', uid: '', method: '', firstSeen: '', lastSeen: '', visits: 0, years: [], rights: [], note: '', grantedBy: '', grantedAt: '', waiting: null, visitor: false });
    return out.get(key);
  };
  for (const v of visitors) {
    const r = row(lower(v.email) || `uid:${v.id}`);
    Object.assign(r, { email: lower(v.email), name: v.name || '', uid: v.id || '', method: v.method || '', firstSeen: v.firstSeen || '', lastSeen: v.lastSeen || v.firstSeen || '', visits: Number(v.visits) || 0, years: (v.years || []).slice().sort(), device: v.lastDevice || '', visitor: true });
  }
  for (const a of access) {
    const r = row(lower(a.email));
    Object.assign(r, { email: lower(a.email), rights: (a.rights || []).slice(), note: a.note || '', grantedBy: a.by || '', grantedAt: a.at || '' });
  }
  for (const w of waitlist) {
    const r = row(lower(w.email));
    r.email = lower(w.email);
    if (!r.name && w.name) r.name = w.name;
    r.waiting = { year: w.year || '', check: w.check || '', at: w.at || '' };
  }
  return [...out.values()].sort((a, b) => String(b.lastSeen || b.grantedAt || b.waiting?.at || '').localeCompare(String(a.lastSeen || a.grantedAt || a.waiting?.at || '')));
}

/** The People filters: which rows each pill keeps. */
export const PEOPLE_FILTERS = Object.freeze({
  all: () => true,
  cloud: p => p.rights.includes('cloud'),
  admin: p => p.rights.includes('admin'),
  waiting: p => !!p.waiting,
  invited: p => !p.visitor,
});
export function filterPeople(people, { filter = 'all', q = '' } = {}) {
  const keep = PEOPLE_FILTERS[filter] || PEOPLE_FILTERS.all;
  const needle = lower(q);
  return people.filter(p => keep(p) && (!needle || `${p.email} ${p.name} ${p.note}`.toLowerCase().includes(needle)));
}

// ---- Overview ------------------------------------------------------------------------------
/** The Overview's numbers. Any source that could not be read is null and its tile says so. */
export function overview({ visitors, visits, bugs, messages, waitlist, sessions, health } = {}, now = Date.now()) {
  const since = ms => (visits || []).filter(v => now - Date.parse(v.at) < ms);
  const people = ms => new Set(since(ms).map(v => v.uid)).size;
  const recentBugs = bugs ? bugs.filter(b => now - Date.parse(b.at) < 7 * DAY) : null;
  const t = sessions?.totals || null;
  const checks = health || [];
  return {
    people: visitors ? visitors.length : null,
    newWeek: visitors ? visitors.filter(v => v.firstSeen && now - Date.parse(v.firstSeen) < 7 * DAY).length : null,
    today: visits ? people(DAY) : null,
    week: visits ? people(7 * DAY) : null,
    month: visits ? people(30 * DAY) : null,
    entriesMonth: visits ? visits.length : null,
    bugsWeek: recentBugs ? recentBugs.length : null,
    crashesWeek: recentBugs ? recentBugs.filter(b => b.kind === 'crash' || b.kind === 'machine').length : null,
    messagesWeek: messages ? messages.filter(m => now - Date.parse(m.at) < 7 * DAY).length : null,
    waiting: waitlist ? waitlist.length : null,
    cloud: t ? { live: t.live || 0, dollars: t.dollars || 0, cap: t.cap || 90, hours: t.hours || 0, sessions: t.sessions || 0, stopped: !!t.stopped } : null,
    health: checks.length ? { ok: checks.filter(c => c.state === 'ok').length, of: checks.length, bad: checks.filter(c => c.state === 'bad').map(c => c.label) } : null,
  };
}

// ---- Export --------------------------------------------------------------------------------
/** Rows as CSV with the given columns; every cell quoted, lists joined by spaces. */
export function toCsv(rows, columns) {
  const esc = s => `"${String(Array.isArray(s) ? s.join(' ') : (s ?? '')).replace(/"/g, '""')}"`;
  return [columns.join(','), ...rows.map(r => columns.map(c => esc(r[c])).join(','))].join('\n') + '\n';
}
/** What Export offers: each list's columns. Bugs leave out the picture and the black box. */
export const EXPORTS = Object.freeze({
  people: ['email', 'name', 'method', 'rights', 'note', 'grantedBy', 'grantedAt', 'firstSeen', 'lastSeen', 'visits', 'years'],
  visits: ['uid', 'email', 'method', 'surface', 'destination', 'year', 'device', 'site', 'at'],
  waitlist: ['email', 'name', 'year', 'check', 'at'],
  messages: ['name', 'email', 'topic', 'message', 'page', 'at'],
  bugs: ['id', 'kind', 'email', 'uid', 'year', 'site', 'place', 'device', 'gpu', 'build', 'comment', 'link', 'at'],
  sessions: ['name', 'uid', 'year', 'site', 'gpu', 'spot', 'zone', 'start', 'live', 'ended', 'waitSeconds', 'connectedMinutes', 'hours', 'cost'],
});
/** The console's site switch (the owner, 2026-11-30: "is there a separate monitoring for prod
 * and dev?"). One Firebase project serves both; each row says where it came from. A row from
 * before its list recorded the site counts as live (visits before 2026-11-30; cloud sessions
 * before the starter passes `site` through). */
export const SITES = Object.freeze([['live', 'Live'], ['dev', 'Dev'], ['both', 'Both']]);
// Counts and destinations use the same 30-day entry list that is exported.
export function scopeVisitorEntries(raw, site, surface) {
  const result = scopeToSite(raw, site);
  const visits = raw.visits?.filter(row => site === 'both' || row.site === site)
    .map(row => ({ ...row, ...destinationOf(row) }))
    .filter(row => surface === 'all' || row.surface === surface) ?? null;
  const byPerson = new Map();
  for (const visit of visits || []) {
    if (!byPerson.has(visit.uid)) byPerson.set(visit.uid, []);
    byPerson.get(visit.uid).push(visit);
  }
  const visitors = raw.visitors?.filter(person => surface === 'all'
    ? site === 'both' || person.sites?.includes(site) || byPerson.has(person.id)
    : byPerson.has(person.id)).map(person => {
    const rows = byPerson.get(person.id) || [];
    return { ...person, visits: rows.length,
      years: [...new Set(rows.filter(row => row.surface === 'years').map(row => row.destination))] };
  }) ?? null;
  return { ...result, visitors: surface !== 'all' && !visits ? null : visitors, visits };
}
export const rowSite = (r) => r?.site || 'live';
/** A person's sites come from their profile and read year entries. An older profile with
 * no available site data defaults to live. Null stays null. */
export function scopeToSite(raw = {}, site = 'live') {
  if (site === 'both') return { visitors: raw.visitors ?? null, visits: raw.visits ?? null, bugs: raw.bugs ?? null, sessions: raw.sessions ?? null };
  const keep = (r) => rowSite(r) === site;
  const seen = new Map();
  for (const v of raw.visits || []) (seen.get(v.uid) || seen.set(v.uid, new Set()).get(v.uid)).add(rowSite(v));
  const onSite = (person) => {
    const sites = person.sites || [];
    const recent = seen.get(person.id);
    if (!sites.length && !recent) return site === 'live';
    return sites.includes(site) || !!recent?.has(site);
  };
  return {
    visits: raw.visits ? raw.visits.filter(keep) : raw.visits ?? null,
    bugs: raw.bugs ? raw.bugs.filter(keep) : raw.bugs ?? null,
    visitors: raw.visitors ? raw.visitors.filter(onSite) : raw.visitors ?? null,
    sessions: raw.sessions?.rows ? { ...raw.sessions, rows: raw.sessions.rows.filter((r) => !r.site || r.site === site) } : raw.sessions ?? null,
  };
}

/** Save a text file in the browser. */
export function saveFile(name, text, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export const stamp = (now = new Date()) => centralDay.format(now);

// ---- Health --------------------------------------------------------------------------------
/** The services the Health page asks, in order. */
export function healthTargets(starter = '') {
  const s = String(starter || '').replace(/\/$/, '');
  return [
    { id: 'live', label: 'Live site', url: 'https://chicago.polecat.live/4d/js/changelog.js', kind: 'changelog' },
    { id: 'dev', label: 'Dev preview', url: 'https://dev.chicago.polecat.live/4d/dev/js/changelog.js', kind: 'changelog' },
    ...(s ? [{ id: 'starter', label: 'Cloud starter', url: `${s}/health`, kind: 'json' },
      { id: 'probe', label: 'GPU availability', url: `${s}/probe`, kind: 'probe' }] : []),
  ];
}
/** The newest version number at the top of a fleet-format changelog. */
export const changelogTop = text => { const m = /\bv:\s*(\d+)\b[^\n]*?\bts:\s*'([^']*)'/.exec(String(text || '')); return m ? { v: Number(m[1]), ts: m[2] } : null; };
/** Ask one service; never throws. state: ok | slow | bad. */
export async function checkOne(t, { fetchFn = globalThis.fetch?.bind(globalThis), now = () => performance.now() } = {}) {
  const t0 = now();
  try {
    const r = await fetchFn(t.url, { cache: 'no-store', headers: t.kind === 'changelog' ? { Range: 'bytes=0-2047' } : {} });
    const ms = Math.round(now() - t0);
    if (!(r.status >= 200 && r.status < 300)) return { ...t, state: 'bad', ms, detail: `answered ${r.status}` };
    let detail = '';
    if (t.kind === 'changelog') { const top = changelogTop(await r.text()); detail = top ? `version ${top.v}${top.ts ? ` · ${when(top.ts)}` : ''}` : 'no version found'; }
    if (t.kind === 'probe') {
      const p = await r.json().catch(() => ({}));
      const tried = Number(p.probes) - Number(p.busy || 0);
      detail = tried > 0 ? `a Spot GPU was free ${Number(p.spot) || 0} of ${tried} hours tried` : 'no hours tried yet';
    }
    return { ...t, state: ms > 2500 ? 'slow' : 'ok', ms, detail };
  } catch (err) {
    return { ...t, state: 'bad', ms: Math.round(now() - t0), detail: 'no answer' };
  }
}
export const checkAll = (targets, opts) => Promise.all(targets.map(t => checkOne(t, opts)));

// ---- T-3795: cloud play sessions (the cloud starter's ledger, admins only) -----------------
/** How a session ended, in plain words (tools/stream/starter/lib.mjs ENDINGS). */
export const ENDED_WORDS = Object.freeze({
  idle: 'Left (10 min idle)', player: 'Player ended it', admin: 'An admin ended it',
  limit: 'Two-hour limit', budget: 'Spending limit', gone: 'Machine went early',
});
export const minutes = (h) => {
  const m = Math.round(h * 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
};
export const dollars = (x) => `$${Number(x || 0).toFixed(2)}`;
/** The months the select offers: this one and the five before it. */
export function monthChoices(now = new Date()) {
  const out = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push([d.toISOString().slice(0, 7), d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })]);
  }
  return out;
}
/** Who a session was: the visitor list names the account. One deleted since, or a session from
 * before names were kept (28 Nov 2026), says so. */
export function sessionWho(row, byUid) {
  if (!row.uid) return row.by === 'admin' ? 'An admin (before names were kept)' : 'A player (before names were kept)';
  const v = byUid.get(row.uid);
  return v ? (v.email || v.name || row.uid) : 'A deleted account';
}

const starterCall = async ({ base, idToken, path, method = 'GET', body, fetchFn = fetch }) => {
  if (!base) return null;
  const r = await fetchFn(`${base.replace(/\/$/, '')}${path}`, {
    method, headers: { Authorization: `Bearer ${idToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  return r;
};
/** The starter's report for a month, or null when this account is not an admin there. */
export async function fetchSessions({ base, idToken, month = '', fetchFn = fetch }) {
  const r = await starterCall({ base, idToken, path: `/sessions${month ? `?month=${encodeURIComponent(month)}` : ''}`, fetchFn });
  if (r?.status !== 200) return null;
  const body = await r.json().catch(() => null);
  return body?.ok ? body : null;
}
/** An admin ends a live session (the starter's /stop). */
export async function stopSession({ base, idToken, name, fetchFn = fetch }) {
  return (await starterCall({ base, idToken, path: '/stop', method: 'POST', body: { name }, fetchFn }))?.status === 200;
}
/** An admin turns cloud play back on after a budget stop (the starter's /resume). */
export async function resumeStarter({ base, idToken, fetchFn = fetch }) {
  return (await starterCall({ base, idToken, path: '/resume', method: 'POST', body: {}, fetchFn }))?.status === 200;
}

// ---- ?demo: invented rows, example.com addresses, nothing real -----------------------------
/** Invented sessions for ?demo, on the demo visitors. */
export function demoSessions(now = Date.now()) {
  const at = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();
  const rows = [
    { name: 'stream-d1', uid: 'demo0', year: '1904', gpu: 'l4', spot: true, zone: 'us-central1-a', start: at(12), live: true, ended: '', waitSeconds: 64, connectedMinutes: null, hours: 0.2, cost: 0.15 },
    { name: 'stream-d2', uid: 'demo2', year: '1871', gpu: 'l4', spot: true, zone: 'us-central1-b', start: at(600), live: false, ended: 'idle', waitSeconds: 71, connectedMinutes: 38, hours: 0.81, cost: 0.61 },
    { name: 'stream-d3', uid: 'demo4', year: '1835', gpu: 'l4', spot: true, zone: 'us-east4-a', start: at(1900), live: false, ended: 'player', waitSeconds: 58, connectedMinutes: 22, hours: 0.37, cost: 0.28 },
    { name: 'stream-d4', uid: 'demo1', year: '1904', gpu: 'l4', spot: true, zone: 'us-central1-a', start: at(4000), live: false, ended: 'limit', waitSeconds: 80, connectedMinutes: 117, hours: 2, cost: 1.5 },
  ];
  const hours = rows.reduce((a, r) => a + r.hours, 0);
  return {
    month: new Date(now).toISOString().slice(0, 7), rows,
    totals: { sessions: rows.length, live: 1, people: 4, hours, dollars: rows.reduce((a, r) => a + r.cost, 0), cap: 90, budget: 100, rates: { spot: 0.75, demand: 1.05 }, stopped: false },
  };
}

/** Invented visitors and entries for ?demo. */
export function demoRows(now = Date.now()) {
  const years = ['1812', '1835', '1871', '1904'];
  const devices = ['phone', 'computer', 'tablet', 'computer'];
  const visitors = [];
  const visits = [];
  for (let i = 0; i < 14; i++) {
    const uid = `demo${i}`;
    const method = ['google', 'google', 'email', 'microsoft', 'google', 'password'][i % 6];
    const first = new Date(now - (i * 3 + 1) * DAY).toISOString();
    const entered = years.filter((_, k) => (i + k) % 2 === 0 || k === i % 4);
    for (let k = 0; k <= i % 5; k++) {
      visits.push({ uid, email: `visitor${i + 1}@example.com`, year: entered[k % entered.length], device: devices[(i + k) % 4],
        method, site: i % 4 === 3 ? 'dev' : 'live', at: new Date(now - (i * 2 + k) * DAY / 3).toISOString() });
    }
    visitors.push({ id: uid, email: `visitor${i + 1}@example.com`, name: method === 'google' || method === 'microsoft' ? `Sample Visitor ${i + 1}` : '',
      method, firstSeen: first, lastSeen: new Date(now - i * DAY / 2).toISOString(), visits: (i % 5) + 1 + i, years: entered, lastDevice: devices[i % 4] });
  }
  visits.sort((a, b) => b.at.localeCompare(a.at));
  return { visitors, visits };
}
/** Invented grants, waitlist, messages and reports for ?demo. */
export function demoAdmin(now = Date.now()) {
  const at = d => new Date(now - d * DAY).toISOString();
  return {
    access: [
      { email: 'visitor1@example.com', rights: ['cloud', 'admin'], note: 'co-admin', by: 'owner@example.com', at: at(9) },
      { email: 'visitor3@example.com', rights: ['cloud'], note: 'tester', by: 'owner@example.com', at: at(4) },
      { email: 'teacher@example.org', rights: ['cloud'], note: 'teacher, not signed in yet', by: 'owner@example.com', at: at(1) },
    ],
    waitlist: [
      { email: 'visitor5@example.com', name: 'Sample Visitor 5', year: '1904', check: 'weak · Intel UHD 630', at: at(2) },
      { email: 'visitor8@example.com', name: '', year: '1871', check: 'phone · too little memory', at: at(0.4) },
    ],
    cloud: { ok: true, ready: true, note: '' },
    messages: [
      { id: 'm1', name: 'Sample Sender', email: 'sender@example.com', topic: 'A building, photo or source', message: 'A sample message, invented for the demo.', page: '/contact', at: at(0.2) },
      { id: 'm2', name: 'Another Sender', email: 'teacher@example.org', topic: 'Schools', message: 'Could my class use cloud play next week? (invented)', page: '/contact', at: at(3) },
    ],
    bugs: [
      { id: 'demo1', kind: 'bug', email: 'visitor1@example.com', uid: 'demo0', year: '1904', site: 'live', place: 'Prairie Avenue at 18th Street', build: 'v3403', device: 'computer · Windows · Chrome 131', gpu: 'Google Inc. (Intel) · ANGLE (Intel, Intel(R) UHD Graphics 630)', comment: 'A sample report, invented for the demo: the door went black after I walked away.', link: '', at: at(0.1) },
      { id: 'demo2', kind: 'crash', email: 'visitor2@example.com', uid: 'demo1', year: '1835', site: 'dev', place: '', build: 'v3401', device: 'phone · iPhone · Safari 18', gpu: 'Apple Inc. · Apple GPU', comment: 'Page stopped 45.0 s into the visit.', link: '', at: at(1) },
      { id: 'demo3', kind: 'context', email: '', uid: '', year: '1871', site: 'live', place: 'State Street bridge', build: 'v3398', device: 'computer · macOS · Safari 18', gpu: 'Apple Inc. · Apple M1', comment: 'The display was reset by the browser.', link: '', at: at(2.5) },
    ],
    health: [
      { id: 'live', label: 'Live site', state: 'ok', ms: 182, detail: 'version 3155 · Nov 20, 3:12 AM CT' },
      { id: 'dev', label: 'Dev preview', state: 'ok', ms: 240, detail: 'version 3403 · Nov 30, 7:29 AM CT' },
      { id: 'starter', label: 'Cloud starter', state: 'ok', ms: 410, detail: '' },
      { id: 'probe', label: 'GPU availability', state: 'slow', ms: 2710, detail: 'a Spot GPU was free 61 of 72 hours tried' },
      { id: 'firestore', label: 'Firestore', state: 'ok', ms: 330, detail: 'every list read' },
    ],
  };
}
