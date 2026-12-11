/**
 * The 4D Chicago console (visitors.html), phase 1 of the management console (owner,
 * 2026-11-30: "a more robust management console … using the polecat manager and platform
 * standards"). The frame is Polecat Shell (vendor/polecat-shell-0.6.3, read-only): rail,
 * topbar, right panel, dialogs and theme, as Manager uses them.
 *
 * Sections: Overview, Health, People (visitors merged with rights and the cloud waitlist),
 * Downloads (T-3956: the Mac and PC preview's builds, waitlist and downloads; console-downloads.js),
 * Inbox (contact messages and bug reports), Cloud play (the starter's ledger, machines,
 * budget), Export, Settings; the later phases' sections say what they will do.
 *
 * Reads only what an admin may read today (docs/SIGN-IN.md rules) and calls the cloud
 * starter's existing admin calls. Every change it makes (rights, waitlist, cloud open,
 * ending a machine, resuming after a budget stop) asks first. `?demo` draws invented rows
 * without Firebase; `?bug=<id>` opens that report (the bug email's link).
 */
import { initShell, rightPanel } from '../vendor/polecat-shell-0.6.3/shell.js';
import { el, toast, modal, confirmDialog } from '../vendor/polecat-shell-0.6.3/ui.js';
import { icon } from '../vendor/polecat-shell-0.6.3/icons.js';
import { configure as configureTheme, applyTheme, getTheme, setTheme } from '../vendor/polecat-shell-0.6.3/theme.js';
import * as kit from './console-kit.js';
import { h, btn, card, stat, bars, columns, unreadable, table, rightChips, statusDot, STATE_WORD } from './console-kit.js';
import control from './console-control.js';
import costs from './console-costs.js';
import archive from './console-archive.js';
import downloads from './console-downloads.js';
// Archive and unarchive in the lists (owner, 2026-12-11): markers only; nothing is deleted.
import archived, { isArchived, openOnly, sideOf, viewOf, viewSwitch, archiveButton, archiveAllButton, archivedNote } from './console-archived.js';
import { SIGN_IN } from './sign-in-config.js';
import { configured, signedInUser } from './sign-in.js';
import { listVisitors, listVisits, listMessages, listBugs, getBug } from './visitor-store.js';
import { listPeople, listWaitlist, cloudState, setCloudState, grant, letIn, leaveWaitlist, inviteStatus, emailOk, emailId, RIGHT_WORD, RIGHTS } from './launch-rights.js';
// Phase 2: every change below also writes the audit log (best effort, never blocks the change).
import { audit } from './console-audit.js';
import {
  DAY, when, tally, byDay, methodLabel, mergePeople, filterPeople, overview, toCsv, EXPORTS, saveFile, stamp,
  healthTargets, checkAll, ENDED_WORDS, minutes, dollars, monthChoices, sessionWho, fetchSessions, stopSession,
  resumeStarter, demoSessions, demoRows, demoAdmin, SITES, scopeVisitorEntries,
} from './visitors.js';

const THEME_KEY = 'chicago4d.console.theme';
configureTheme({ storageKey: THEME_KEY, defaultTheme: 'chicago:dark', palettes: [{ key: 'chicago', label: 'Chicago', hint: 'Brass on night blue' }] });
applyTheme();

const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');
const MAIL_ON = !!SIGN_IN.mail?.function;
const siteHere = () => (/^dev\./.test(location.hostname) ? 'dev' : 'live');

// ---- state --------------------------------------------------------------------------------
const S = {
  account: null, projectId: SIGN_IN.firebase?.projectId || '', base: SIGN_IN.streamStarter || '',
  visitors: null, visits: null, access: null, waitlist: null, messages: null, bugs: null,
  cloud: null, sessions: null, month: '', health: null, why: {}, loadedAt: 0,
  peopleFilter: params.get('filter') || 'all', peopleQ: '', inboxKind: 'all',
  // Archived rows (console-archived.js): the markers read, and each list's Open / Archived view.
  archived: null, archView: {},
  // Live / Dev / Both, at the top of every page (remembered in this browser; Live by default).
  site: readSite(), surface: 'all', raw: {},
};
function readSite() { try { const v = localStorage.getItem('chicago4d.console.site'); return SITES.some(([k]) => k === v) ? v : 'live'; } catch { return 'live'; } }
/** Keep what was read whole in S.raw, and show one site's share of it. */
function scope() { Object.assign(S, scopeVisitorEntries(S.raw, S.site, S.surface)); }
function scopedPeople() {
  const people = mergePeople({ visitors: S.visitors || [], access: S.access || [], waitlist: S.waitlist || [] });
  if (!S.visits) for (const person of people) person.visits = null;
  return S.surface === 'all' && S.site === 'both' ? people : people.filter(person => person.visitor);
}
const token = () => S.account?.idToken();
/** The state as Overview and the badges count it: archived reports and messages left out. */
const openState = () => ({ ...S, bugs: openOnly(S, 'bugs', S.bugs), messages: openOnly(S, 'messages', S.messages) });
const personId = p => p.uid || p.email || '';

// ---- sections -----------------------------------------------------------------------------
const SECTIONS = [
  { group: 'Monitor' },
  { key: 'overview', label: 'Overview', icon: 'home' },
  { key: 'health', label: 'Health', icon: 'activity' },
  { group: 'People' },
  { key: 'people', label: 'People', icon: 'users' },
  { key: 'inbox', label: 'Inbox', icon: 'inbox' },
  { group: 'Services' },
  { key: 'cloud', label: 'Cloud play', icon: 'rocket' },
  { group: 'Data' },
  { key: 'export', label: 'Export', icon: 'download' },
  { group: 'System' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
];
// Each later phase is a module of its own (console-control.js, console-costs.js,
// console-archive.js): { sections: [{ key, label, icon, after }], views: { key(ctx) },
// subs: { key }, load?(ctx), demo?(ctx), personExtras?(ctx, p), attention?(ctx), tiles?(ctx)
// (Overview stat tiles after phase 1's) }. A section
// goes in the rail after the key it names.
const PHASES = [archived, control, costs, archive, downloads];
for (const ph of PHASES) for (const sec of ph.sections || []) {
  const at = SECTIONS.findIndex(x => x.key === sec.after);
  SECTIONS.splice(at < 0 ? SECTIONS.length - 2 : at + 1, 0, { key: sec.key, label: sec.label, icon: sec.icon });
}
const LABEL = Object.fromEntries(SECTIONS.filter(s => s.key).map(s => [s.key, s.label]));
const LOGO = '<svg viewBox="0 0 32 32" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M28 16H16M16 16L7 7M16 16L7 25"/></svg>';

let shell = null, view = null, title = null, sub = null, current = 'overview';

// What a phase module is handed: the state, the builders, the shell's dialogs and the
// console's own moves. Built once; its members read the live state.
const ctx = {
  S, DEMO, SIGN_IN, kit, token, siteHere, MAIL_ON,
  ui: { el, toast, modal, confirmDialog, rightPanel, icon },
  data: { when, tally, byDay, methodLabel, mergePeople, saveFile, stamp, toCsv, dollars, minutes, DAY },
  nav: (k, q) => nav(k, q), render: () => render(), refresh: () => refresh(),
};

// ---- loading ------------------------------------------------------------------------------
async function attempt(key, fn, target = S) {
  try { target[key] = await fn(); delete S.why[key]; }
  catch (err) { target[key] = null; S.why[key] = err?.code === 'denied' || /denied|PERMISSION/.test(err?.message || '') ? 'denied' : (err?.message || 'failed'); }
}
async function loadAll() {
  if (DEMO) {
    const { visitors, visits } = demoRows();
    const a = demoAdmin();
    S.raw = { visitors, visits, bugs: a.bugs, sessions: demoSessions() };
    Object.assign(S, { access: a.access, waitlist: a.waitlist, messages: a.messages, cloud: a.cloud, health: a.health, loadedAt: Date.now() });
    for (const ph of PHASES) await ph.demo?.(ctx);
    scope();
    return;
  }
  const { projectId } = S;
  const idToken = await token();
  const t0 = performance.now();
  await Promise.all([
    attempt('visitors', () => listVisitors({ projectId, idToken }), S.raw),
    attempt('visits', () => listVisits({ projectId, idToken, since: new Date(Date.now() - 30 * DAY) }), S.raw),
    attempt('messages', () => listMessages({ projectId, idToken })),
    attempt('bugs', () => listBugs({ projectId, idToken }), S.raw),
    attempt('access', async () => { const r = await listPeople({ projectId, account: S.account }); if (!r.ok) throw Object.assign(new Error(r.why), { code: r.why === 'refused' ? 'denied' : '' }); return r.people; }),
    attempt('waitlist', async () => { const r = await listWaitlist({ projectId, account: S.account }); if (!r.ok) throw Object.assign(new Error(r.why), { code: r.why === 'refused' ? 'denied' : '' }); return r.waiting; }),
    attempt('cloud', () => cloudState({ projectId, account: S.account })),
    loadSessions(S.month),
    ...PHASES.map(ph => (ph.load ? ph.load(ctx).catch(err => console.warn('[console]', err)) : null)),
  ]);
  S.firestoreMs = Math.round(performance.now() - t0);
  S.loadedAt = Date.now();
  scope();
  void runHealth();
}
async function loadSessions(month = '') {
  S.month = month;
  const sessions = DEMO ? demoSessions() : await fetchSessions({ base: S.base, idToken: await token(), month }).catch(() => null);
  if (month !== S.month) return;
  if (sessions) delete S.why.sessions;
  else S.why.sessions = S.base ? 'the starter answers admins only' : 'no cloud starter set';
  S.raw.sessions = sessions;
  scope();
}
async function runHealth() {
  if (DEMO) { S.health = demoAdmin().health; paintBadges(); if (current === 'health' || current === 'overview') render(); return; }
  S.health = null;
  if (current === 'health') render();
  const out = await checkAll(healthTargets(S.base));
  const reads = ['visitors', 'visits', 'messages', 'bugs', 'access', 'waitlist'];
  const failed = reads.filter(k => S.why[k] && S.why[k] !== 'denied');
  out.push({ id: 'firestore', label: 'Firestore', state: failed.length ? 'bad' : 'ok', ms: S.firestoreMs || 0, detail: failed.length ? `could not read ${failed.join(', ')}` : 'every list this account may read was read' });
  S.health = out;
  paintBadges();
  if (current === 'health' || current === 'overview') render();
}

// ---- views --------------------------------------------------------------------------------
const VIEWS = {
  overview() {
    const o = overview(openState());
    const go = (k, q) => () => nav(k, q);
    const tiles = el('div', { class: 'grid stats ov' }, [
      stat({ k: 'People', v: o.people ?? '—', d: o.people == null ? 'visitor list unavailable' : `${o.newWeek} new this week`, go: go('people') }),
      stat({ k: 'People entering today', v: o.today ?? '—', d: o.entriesMonth == null ? '' : `${o.week} this week · ${o.month} in 30 days`, go: go('people') }),
      stat({ k: 'Cloud spend', v: o.cloud ? dollars(o.cloud.dollars) : '—', d: o.cloud ? `of $${o.cloud.cap} this month · ${o.cloud.live} live` : 'starter not read', go: go('cloud'), meter: o.cloud ? o.cloud.dollars / o.cloud.cap : null, tone: o.cloud?.stopped ? 'tone-bad' : o.cloud && o.cloud.dollars / o.cloud.cap > 0.75 ? 'tone-warn' : '' }),
      stat({ k: 'Waitlist', v: o.waiting ?? '—', d: 'asked for cloud play', go: go('people', 'waiting'), tone: o.waiting ? 'tone-warn' : '' }),
      stat({ k: 'Reports this week', v: o.bugsWeek ?? '—', d: o.bugsWeek == null ? 'owner only' : `${o.crashesWeek} crash${o.crashesWeek === 1 ? '' : 'es'} · ${o.messagesWeek ?? 0} message${o.messagesWeek === 1 ? '' : 's'}`, go: go('inbox'), tone: o.crashesWeek ? 'tone-bad' : '' }),
      stat({ k: 'Health', v: o.health ? `${o.health.ok}/${o.health.of}` : '…', d: o.health ? (o.health.bad.length ? `down: ${o.health.bad.join(', ')}` : o.health.ok < o.health.of ? `${o.health.of - o.health.ok} slow, none down` : 'every service answered') : 'checking', go: go('health'), tone: o.health?.bad.length ? 'tone-bad' : '' }),
      ...PHASES.flatMap(ph => ph.tiles?.(ctx) || []),
    ]);
    const attn = [];
    if (o.cloud?.stopped) attn.push(['bad', 'Cloud play is stopped: the month’s spending limit was reached.', 'cloud']);
    else if (o.cloud && o.cloud.dollars / o.cloud.cap > 0.75) attn.push(['warn', `Cloud spend is at ${Math.round(100 * o.cloud.dollars / o.cloud.cap)} % of the month’s $${o.cloud.cap}.`, 'cloud']);
    for (const c of S.health || []) if (c.state === 'bad') attn.push(['bad', `${c.label} is not answering (${c.detail}).`, 'health']);
    if (o.waiting) attn.push(['warn', `${o.waiting} ${o.waiting === 1 ? 'person is' : 'people are'} waiting for cloud play.`, 'people', 'waiting']);
    if (o.crashesWeek) attn.push(['bad', `${o.crashesWeek} crash${o.crashesWeek === 1 ? '' : 'es'} reported this week.`, 'inbox']);
    for (const ph of PHASES) for (const row of ph.attention?.(ctx) || []) attn.push(row);
    const attnList = el('ul', { class: 'attn' }, attn.length ? attn.map(([tone, text, k, q]) => {
      const li = el('li', { class: `attn-row t-${tone}`, role: 'button', tabindex: '0' }, [statusDot(tone === 'bad' ? 'bad' : 'slow'), h('span', null, text), el('span', { class: 'go', html: icon('chevron', 16) })]);
      li.onclick = () => nav(k, q); li.onkeydown = e => { if (e.key === 'Enter') nav(k, q); };
      return li;
    }) : [el('li', { class: 'attn-row t-ok' }, [statusDot('ok'), h('span', null, 'Nothing needs you right now.')])]);
    const visits = S.visits;
    const charts = el('div', { class: 'grid charts' }, visits ? [
      card('Entries by day · 14 days', columns(byDay(visits)), { cls: 'wide' }),
      card('Entries by destination · 30 days', bars(tally(visits, 'destination').sort((a, b) => String(a[0]).localeCompare(String(b[0]))))),
      card('Entries by device · 30 days', bars(tally(visits, 'device'))),
      card('People by sign-in', bars(tally(S.visitors || [], 'method').map(([m, n]) => [methodLabel(m), n]), { unit: 'people' })),
    ] : [card('Entries', unreadable(S.why.visits), { cls: 'wide' })]);
    return [tiles, card('Needs attention', attnList), charts];
  },

  health() {
    const rows = S.health;
    const again = btn('Check again', { ic: 'refresh', onclick: () => runHealth() });
    if (!rows) return [card('Services', h('p', 'muted', 'Asking every service…'), { actions: [again] })];
    const list = el('ul', { class: 'health' }, rows.map(c => el('li', { class: `health-row s-${c.state}` }, [
      statusDot(c.state),
      el('div', { class: 'hmain' }, [h('b', null, c.label), h('small', 'muted', c.detail || '')]),
      h('span', `chip st-${c.state}`, STATE_WORD[c.state] || c.state),
      h('span', 'ms mono', c.ms ? `${c.ms} ms` : ''),
    ])));
    const lines = [
      ['Signed in as', DEMO ? 'Sample data' : `${S.account?.email || '—'}`],
      ['Rows read', `${S.visitors?.length ?? '—'} people · ${S.visits?.length ?? '—'} entries in 30 days · ${S.bugs?.length ?? '—'} reports · ${S.messages?.length ?? '—'} messages`],
      ['Read at', S.loadedAt ? when(new Date(S.loadedAt).toISOString()) : '—'],
    ];
    return [
      card('Services', list, { actions: [again] }),
      card('This console', el('dl', { class: 'facts' }, lines.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]))),
    ];
  },

  people() {
    if (!S.visitors && !S.access) return [card('People', unreadable(S.why.visitors))];
    const side = sideOf(S, 'people', scopedPeople(), p => isArchived(S, 'people', personId(p)));
    const people = side.shown;
    const counts = { all: people.length, cloud: 0, admin: 0, waiting: 0, invited: 0 };
    for (const k of ['cloud', 'admin', 'waiting', 'invited']) counts[k] = filterPeople(people, { filter: k }).length;
    const shown = filterPeople(people, { filter: S.peopleFilter, q: S.peopleQ });
    const PILLS = [['all', 'Everyone'], ['cloud', 'Cloud play'], ['admin', 'Admins'], ['waiting', 'Waitlist'], ['invited', 'Not in yet']];
    const pills = el('div', { class: 'shell-pills' }, PILLS.map(([k, label]) => el('button', { class: `pill ${S.peopleFilter === k ? 'on' : ''}`, type: 'button', 'aria-pressed': String(S.peopleFilter === k), html: `${label} <b>${counts[k]}</b>`, onclick: () => { S.peopleFilter = k; render(); } })));
    const search = el('input', { class: 'input search', type: 'search', placeholder: 'Find by email, name or note', 'aria-label': 'Find people', value: S.peopleQ });
    search.oninput = () => { S.peopleQ = search.value; const at = search.selectionStart; render(); const s = view.querySelector('input.search'); s?.focus(); s?.setSelectionRange(at, at); };
    const tools = el('div', { class: 'toolbar' }, [search, viewSwitch(ctx, 'people', side), btn('Add person', { kind: 'primary', ic: 'plus', onclick: () => addPerson() }), btn('CSV', { ic: 'download', onclick: () => exportList('people', shown) })]);
    const rows = shown.map(p => {
      const tr = el('tr', { class: 'clickable', tabindex: '0' });
      const who = el('td', { class: 'who' }, [h('b', null, p.email || p.name || p.uid), p.name && p.email ? h('small', 'muted', p.name) : null, h('small', 'muted sm-only', p.lastSeen ? `last seen ${when(p.lastSeen)}` : 'not signed in yet')]);
      tr.append(who, el('td', { class: 'rights' }, rightChips(p)), h('td', 'hide-sm', methodLabel(p.method)), h('td', 'hide-sm', p.lastSeen ? when(p.lastSeen) : '—'), h('td', 'num hide-sm', p.visitor && p.visits != null ? String(p.visits) : '—'), h('td', 'hide-sm', p.years.join(', ') || '—'), el('td', { class: 'acts' }, [archiveButton(ctx, 'people', personId(p), { compact: true })]));
      tr.onclick = () => personPanel(p); tr.onkeydown = e => { if (e.key === 'Enter') personPanel(p); };
      return tr;
    });
    const head = [{ label: 'Person' }, { label: 'Rights' }, { label: 'Signed in with', cls: 'hide-sm' }, { label: 'Last seen', cls: 'hide-sm' }, { label: 'Entries · 30 days', cls: 'num hide-sm' }, { label: 'Years', cls: 'hide-sm' }, { label: '' }];
    const notes = [];
    if (viewOf(S, 'people') === 'archived') notes.push(h('p', 'note', 'Archived people are left out of this list and its counts. Their rights, waitlist place and entries are unchanged.'), archivedNote(ctx));
    if (S.why.visitors === 'denied') notes.push(h('p', 'note', 'This account cannot read visitor records. Rights and waitlist records are shown.'));
    else if (S.why.visitors) notes.push(h('p', 'note', 'Visitor records failed to load. Use the refresh button to try again.'));
    if (S.why.access) notes.push(h('p', 'note', 'This account cannot read rights (admins only).'));
    return [card(null, [pills, tools, ...notes.filter(Boolean), table(head, rows, { empty: viewOf(S, 'people') === 'archived' ? 'Nobody is archived.' : 'Nobody matches.' })])];
  },

  inbox() {
    const all = [];
    for (const m of S.messages || []) all.push({ type: 'message', list: 'messages', id: m.id, at: m.at, m });
    for (const b of S.bugs || []) all.push({ type: b.kind === 'crash' || b.kind === 'machine' ? 'crash' : 'bug', list: 'bugs', id: b.id, at: b.at, b });
    all.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    // Open / Archived first, then the kind: the pills count what this side holds.
    const side = sideOf(S, 'inbox', all, i => isArchived(S, i.list, i.id));
    const items = side.shown;
    const KINDS = [['all', 'Everything'], ['message', 'Messages'], ['bug', 'Bug reports'], ['crash', 'Crashes']];
    const count = k => items.filter(i => k === 'all' || i.type === k).length;
    const pills = el('div', { class: 'shell-pills' }, KINDS.map(([k, label]) => el('button', { class: `pill ${S.inboxKind === k ? 'on' : ''}`, type: 'button', 'aria-pressed': String(S.inboxKind === k), html: `${label} <b>${count(k)}</b>`, onclick: () => { S.inboxKind = k; render(); } })));
    const shown = items.filter(i => S.inboxKind === 'all' || i.type === S.inboxKind);
    const list = el('ol', { class: 'inbox' }, shown.map(i => (i.type === 'message' ? messageItem(i.m) : bugItem(i.b))));
    const archivedView = viewOf(S, 'inbox') === 'archived';
    const bulk = !archivedView && shown.length > 1
      ? archiveAllButton(ctx, [['bugs', shown.filter(i => i.list === 'bugs').map(i => i.id)], ['messages', shown.filter(i => i.list === 'messages').map(i => i.id)]], { noun: 'messages and reports' })
      : null;
    const notes = [];
    if (S.messages === null) notes.push(h('p', 'note', S.why.messages === 'denied' ? 'Only the owner reads contact messages.' : 'Contact messages could not be read.'));
    if (S.bugs === null) notes.push(h('p', 'note', S.why.bugs === 'denied' ? 'Only the owner reads bug reports.' : 'Bug reports could not be read.'));
    if (archivedView) notes.push(h('p', 'note', 'Archived messages and reports are left out of the inbox, Overview and the badge. Unarchive puts one back.'), archivedNote(ctx));
    if (!shown.length) list.append(h('li', 'empty muted', archivedView ? 'Nothing is archived.' : 'Nothing here.'));
    if (S.messages?.length && S.site !== 'both') notes.push(h('p', 'note', 'Contact messages come from the public site and show on every setting of Live / Dev / Both.'));
    return [card(null, [el('div', { class: 'toolbar inbox-tools' }, [pills, el('span', { class: 'sp' }), bulk, viewSwitch(ctx, 'inbox', side)].filter(Boolean)), ...notes.filter(Boolean), list])];
  },

  cloud() {
    const r = S.sessions;
    const sel = el('select', { class: 'input month', 'aria-label': 'Which month' }, monthChoices().map(([v, l]) => el('option', { value: v, text: l })));
    sel.value = S.month || r?.month || sel.value;
    sel.onchange = async () => { await loadSessions(sel.value); render(); };
    const state = S.cloud;
    const open = !!state?.ready;
    const stateCard = card('Cloud play', [
      el('div', { class: 'state-line' }, [statusDot(r?.totals?.stopped ? 'bad' : open ? 'ok' : 'slow'),
        h('b', null, r?.totals?.stopped ? 'Stopped for the month: the spending limit was reached' : open ? 'Open: people with cloud play can start a machine' : 'Waiting: the launch page says “opening soon”')]),
      h('p', 'note', 'Only people with cloud play can start a machine. Everyone else sees the waitlist. A machine runs two hours at most and ends itself after 10 idle minutes.'),
    ], { actions: [
      state ? btn(open ? 'Close cloud play' : 'Open cloud play', { kind: open ? 'danger' : 'primary', onclick: () => toggleCloud(!open) }) : null,
      r?.totals?.stopped ? btn('Resume', { kind: 'primary', ic: 'play', onclick: () => resume() }) : null,
    ].filter(Boolean) });
    if (!r) return [stateCard, card('Sessions', unreadable(S.why.sessions))];
    const t = r.totals || {};
    // Totals and cost stay the starter's: archiving a session only files its row away.
    const sideS = sideOf(S, 'sessions', r.rows || [], x => isArchived(S, 'sessions', x.name));
    const rows = sideS.shown;
    const tiles = el('div', { class: 'grid stats' }, [
      stat({ k: 'Live now', v: String(t.live ?? 0), d: t.live ? 'a machine is running' : 'no machine running', tone: t.live ? 'tone-live' : '' }),
      stat({ k: 'Sessions', v: String(t.sessions ?? 0), d: `${t.people ?? 0} ${t.people === 1 ? 'person' : 'people'}` }),
      stat({ k: 'Machine time', v: minutes(t.hours || 0), d: (r.rows || []).length ? `${minutes((t.hours || 0) / r.rows.length)} a session on average` : 'none yet' }),
      stat({ k: 'Estimated cost', v: dollars(t.dollars), d: `of the $${t.cap ?? 90} the starter allows a month`, meter: t.cap ? (t.dollars || 0) / t.cap : 0, tone: t.cap && t.dollars / t.cap > 0.75 ? 'tone-warn' : '' }),
    ]);
    const byUid = new Map((S.visitors || []).map(v => [v.id, v]));
    const trs = rows.map(x => {
      const tr = el('tr');
      const end = el('td');
      if (x.live) {
        end.append(statusDot('ok'), document.createTextNode(' Live now '));
        end.append(btn('End it', { kind: 'danger sm', onclick: () => endSession(x, sessionWho(x, byUid)) }));
      } else end.textContent = ENDED_WORDS[x.ended] || 'Ended';
      tr.append(h('td', 'who', sessionWho(x, byUid)), h('td', null, x.year || '—'), h('td', null, when(x.start)), h('td', 'hide-sm', x.waitSeconds == null ? '—' : `${x.waitSeconds} s`),
        h('td', null, minutes(x.hours)), h('td', 'hide-sm', x.connectedMinutes == null ? '—' : `${x.connectedMinutes} min`), end,
        el('td', { class: 'hide-sm', title: x.zone || null, text: `${String(x.gpu || 'l4').toUpperCase()} · ${x.spot ? 'Spot' : 'on demand'}` }), h('td', 'num', dollars(x.cost)),
        el('td', { class: 'acts' }, x.live ? [] : [archiveButton(ctx, 'sessions', x.name, { compact: true })]));
      return tr;
    });
    const head = [{ label: 'Who' }, { label: 'Year' }, { label: 'Started' }, { label: 'Waited', cls: 'hide-sm' }, { label: 'Length' }, { label: 'Connected', cls: 'hide-sm' }, { label: 'Ended' }, { label: 'Machine', cls: 'hide-sm' }, { label: 'Cost', cls: 'num' }, { label: '' }];
    const rate = t.rates?.spot ?? 0.75;
    return [stateCard, tiles,
      card('Sessions', [viewOf(S, 'sessions') === 'archived' ? archivedNote(ctx) : null, table(head, trs, { empty: viewOf(S, 'sessions') === 'archived' ? 'No session this month is archived.' : 'No cloud sessions this month.' }),
        h('p', 'note', `Cost is the starter’s estimate at $${rate.toFixed(2)} an hour on Spot (the machine and the streamed picture). Google’s bill is the final word, and the $${t.budget ?? 100} budget alert stops every machine.`)],
      { actions: [viewSwitch(ctx, 'sessions', sideS), sel, btn('CSV', { ic: 'download', onclick: () => exportList('sessions', rows) })] })];
  },

  export() {
    const people = scopedPeople();
    const lists = [
      ['people', 'People', 'Everyone with their rights, sign-in and entries', S.visitors || S.access ? people : null],
      ['visits', 'Entries', 'Entries in the selected environment and surface, last 30 days', S.visits],
      ['waitlist', 'Waitlist', 'Who asked for cloud play', S.waitlist],
      ['messages', 'Messages', 'The contact page', S.messages],
      ['bugs', 'Bug reports', 'Reports and crashes, without pictures or the black box', S.bugs],
      ['sessions', 'Cloud sessions', `The ${S.sessions?.month || 'month'}’s machines from the starter`, S.sessions?.rows || null],
    ];
    const grid = el('div', { class: 'grid exports' }, lists.map(([k, label, d, rows]) => card(label, [
      h('p', 'muted', d), h('p', 'count', rows ? `${rows.length} row${rows.length === 1 ? '' : 's'}` : 'Not readable by this account'),
      el('div', { class: 'row-btns' }, [btn('CSV', { ic: 'download', onclick: () => exportList(k, rows) }), btn('JSON', { ic: 'download', onclick: () => exportJson(k, rows) })]),
    ], { cls: rows ? '' : 'dim' })));
    grid.querySelectorAll('.dim button').forEach(b => { b.disabled = true; });
    const all = btn('Everything as one JSON file', { kind: 'primary', ic: 'archive', onclick: () => {
      const out = { exported: new Date().toISOString(), site: S.site, surface: S.surface, ...Object.fromEntries(lists.filter(l => l[3]).map(([k, , , rows]) => [k, rows])) };
      saveFile(`4d-chicago-console-${stamp()}.json`, JSON.stringify(out, null, 1), 'application/json');
    } });
    return [card('Export', [h('p', 'muted', 'Files are made in this browser from what the console has read; nothing is sent anywhere. Times are UTC.'), all]), grid];
  },

  settings() {
    const { mode } = getTheme();
    const seg = el('div', { class: 'ps-seg', role: 'group', 'aria-label': 'Light or dark' }, [['dark', 'Dark'], ['light', 'Light'], ['system', 'System']].map(([m, l]) => el('button', { class: `ps-seg-btn ${mode === m ? 'on' : ''}`, type: 'button', text: l, onclick: () => { setTheme('chicago', m); render(); } })));
    return [card('Appearance', [h('p', 'muted', 'The console’s own light or dark. The town’s appearance setting is separate.'), seg]),
      card('About', [h('p', 'muted', 'Phase 1 of the 4D Chicago console, on the Polecat Shell 0.6.3 frame. Rights, waitlist and cloud changes go through the same Firestore rules and cloud starter as the launch page’s Admin sheet.')])];
  },
};


for (const ph of PHASES) for (const [k, fn] of Object.entries(ph.views || {})) VIEWS[k] = () => fn(ctx);

function messageItem(m) {
  const li = el('li', { class: 'inbox-item k-message' });
  const mail = m.email ? el('a', { href: `mailto:${m.email}?subject=${encodeURIComponent('Re: 4D Chicago — ' + (m.topic || 'your message'))}`, text: m.email }) : h('span', null, '—');
  li.append(el('div', { class: 'meta' }, [h('span', 'chip k-message', 'Message'), h('b', null, m.name || '—'), mail, h('span', null, m.topic || ''), h('span', 'muted', when(m.at))]), h('p', 'body', m.message || ''),
    el('div', { class: 'meta' }, [archiveButton(ctx, 'messages', m.id)]));
  if (isArchived(S, 'messages', m.id)) li.classList.add('is-archived');
  return li;
}
const KIND_WORDS = { bug: 'Bug report', crash: 'Crash', context: 'Display reset', error: 'Error', machine: 'Cloud machine lost' };
function bugItem(b) {
  const li = el('li', { class: `inbox-item k-${b.kind || 'bug'}`, id: `bug-${b.id}` });
  const who = b.email ? el('a', { href: `mailto:${b.email}?subject=${encodeURIComponent('Re: your 4D Chicago report')}`, text: b.email }) : h('span', 'muted', 'not signed in');
  const kit = el('div', { class: 'meta' }, [h('span', 'muted', [b.device, b.gpu].filter(Boolean).join(' · '))]);
  // Anyone can file a report, so its link and picture are opened only as what they claim to be.
  if (/^https:\/\/(dev\.)?chicago\.polecat\.live\//.test(b.link || '')) kit.append(el('a', { href: b.link, target: '_blank', rel: 'noopener', text: 'Open this spot' }));
  const detail = el('div', { class: 'bug-detail', hidden: '' });
  const more = btn('Details', { kind: 'sm' });
  more.onclick = async () => {
    if (!detail.hidden) { detail.hidden = true; more.querySelector('span').textContent = 'Details'; return; }
    more.disabled = true; more.querySelector('span').textContent = 'Loading…';
    try {
      const full = DEMO ? { ...b, env: '{"device":{"class":"computer"}}', errors: '[]', steps: '', page: '/4d/walk/' } : await getBug({ projectId: S.projectId, idToken: await token(), id: b.id });
      detail.replaceChildren();
      if (/^data:image\/jpeg;base64,/.test(full?.shot || '')) detail.append(el('img', { src: full.shot, alt: 'What the visitor saw' }));
      for (const [key, label] of [['env', 'Device, scene and settings'], ['errors', 'Recent errors'], ['steps', 'Last steps (black box)']]) {
        if (!full?.[key]) continue;
        const pre = el('pre');
        try { pre.textContent = JSON.stringify(JSON.parse(full[key]), null, 1); } catch { pre.textContent = full[key]; }
        detail.append(el('details', {}, [el('summary', { text: label }), pre]));
      }
      detail.append(h('p', 'muted tiny', `Build ${full?.build || '?'} · ${full?.page || ''}`));
      detail.hidden = false; more.querySelector('span').textContent = 'Hide';
    } catch (err) { more.querySelector('span').textContent = 'Details'; toast('Could not open the report', { kind: 'error', body: err.message }); }
    finally { more.disabled = false; }
  };
  kit.append(more, archiveButton(ctx, 'bugs', b.id));
  if (isArchived(S, 'bugs', b.id)) li.classList.add('is-archived');
  li.append(el('div', { class: 'meta' }, [h('span', `chip k-${b.kind || 'bug'}`, KIND_WORDS[b.kind] || 'Report'), who, h('span', null, [b.year, b.site, b.place].filter(Boolean).join(' · ')), h('span', 'muted', when(b.at))]),
    h('p', 'body', b.comment || '—'), kit, detail);
  return li;
}

// ---- people: detail panel and changes -----------------------------------------------------
function personPanel(p) {
  const body = el('div', { class: 'person' });
  const facts = [
    ['Name', p.name || '—'], ['Signed in with', p.visitor ? methodLabel(p.method) : 'Not signed in yet'],
    ['First seen', when(p.firstSeen)], ['Last seen', when(p.lastSeen)], ['Entries · 30 days', p.visitor && p.visits != null ? String(p.visits) : '—'],
    ['Years', p.years.join(', ') || '—'], ['Last device', p.device || '—'],
  ];
  if (p.rights.length) facts.push(['Rights', `${p.rights.map(r => RIGHT_WORD[r]).join(' and ')}${p.note ? ` · ${p.note}` : ''}${p.grantedBy ? ` · by ${p.grantedBy}` : ''}`]);
  body.append(el('dl', { class: 'facts' }, facts.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])));

  if (p.email && S.access) body.append(rightsForm(p));
  if (p.waiting) {
    body.append(el('section', { class: 'panel-sec' }, [h('h3', null, 'Waitlist'),
      h('p', 'muted', [`Asked ${when(p.waiting.at)}`, p.waiting.year && `chose ${p.waiting.year}`, p.waiting.check].filter(Boolean).join(' · ')),
      el('div', { class: 'row-btns' }, [btn('Let in', { kind: 'primary', onclick: () => letPersonIn(p) }), btn('Remove from the waitlist', { kind: 'danger', onclick: () => dropWaiting(p) })])]));
  }
  const theirs = (S.visits || []).filter(v => v.uid === p.uid || (!p.uid && p.email && emailId(v.email) === p.email));
  if (theirs.length) body.append(el('section', { class: 'panel-sec' }, [h('h3', null, `Entries · 30 days · ${theirs.length}`), bars(tally(theirs, 'destination'))]));
  const bugs = (S.bugs || []).filter(b => (p.uid && b.uid === p.uid) || (p.email && emailId(b.email) === p.email));
  if (bugs.length) body.append(el('section', { class: 'panel-sec' }, [h('h3', null, `Reports · ${bugs.length}`), el('ul', { class: 'mini' }, bugs.map(b => h('li', null, `${KIND_WORDS[b.kind] || 'Report'} · ${when(b.at)} · ${b.comment || ''}`)))]));
  const sess = (S.sessions?.rows || []).filter(x => p.uid && x.uid === p.uid);
  if (sess.length) body.append(el('section', { class: 'panel-sec' }, [h('h3', null, `Cloud sessions this month · ${sess.length}`), el('ul', { class: 'mini' }, sess.map(x => h('li', null, `${x.year} · ${when(x.start)} · ${minutes(x.hours)} · ${dollars(x.cost)}`)))]));
  for (const ph of PHASES) { const extra = ph.personExtras?.(ctx, p); if (extra) body.append(extra); }
  body.append(el('section', { class: 'panel-sec' }, [h('h3', null, 'Archive'),
    h('p', 'muted', isArchived(S, 'people', personId(p)) ? 'Archived: left out of the People list until Archived is chosen there.' : 'Archive files this person out of the People list. Nothing about them changes.'),
    el('div', { class: 'row-btns' }, [archiveButton(ctx, 'people', personId(p))])]));
  rightPanel({ title: p.email || p.name || 'Person', body });
}

function rightsForm(p) {
  const box = (r) => { const b = el('input', { type: 'checkbox', id: `pr-${r}` }); b.checked = p.rights.includes(r); return [b, el('label', { for: `pr-${r}`, class: 'check' }, [b, document.createTextNode(` ${RIGHT_WORD[r][0].toUpperCase()}${RIGHT_WORD[r].slice(1)}`)])]; };
  const boxes = RIGHTS.map(box);
  const note = el('input', { class: 'input', type: 'text', maxlength: '200', placeholder: 'Note, e.g. tester or teacher', value: p.note || '', 'aria-label': 'Note' });
  const mail = el('input', { type: 'checkbox', id: 'pr-mail' });
  const row = el('div', { class: 'checks' }, [...boxes.map(([, l]) => l), MAIL_ON ? el('label', { for: 'pr-mail', class: 'check' }, [mail, document.createTextNode(' Email them an invitation')]) : null].filter(Boolean));
  const save = btn('Save rights', { kind: 'primary' });
  save.onclick = async () => {
    const rights = RIGHTS.filter((r, i) => boxes[i][0].checked);
    const removing = p.rights.filter(r => !rights.includes(r));
    if (removing.length && !(await confirmDialog({ title: `Take away ${removing.map(r => RIGHT_WORD[r]).join(' and ')}?`, message: `${p.email} will no longer have ${removing.map(r => RIGHT_WORD[r]).join(' or ')}. You can give it back later.`, okText: 'Take it away', danger: true }))) return;
    await saveRights({ email: p.email, rights, note: note.value, invite: MAIL_ON && mail.checked && rights.length });
  };
  return el('section', { class: 'panel-sec' }, [h('h3', null, 'Rights'), row, note, el('div', { class: 'row-btns' }, [save]), h('p', 'note', 'Only the owner can give or take away admin. Support reads people and reports and can block; a viewer reads the console and changes nothing.')]);
}

async function saveRights({ email, rights, note, invite }) {
  if (DEMO) { toast('Saved (sample data)', { body: `${email}: ${rights.map(r => RIGHT_WORD[r]).join(' and ') || 'no rights'}.` }); return true; }
  const out = await grant({ projectId: S.projectId, account: S.account, email, rights, note, invite: invite ? { site: siteHere() } : null });
  if (!out.ok) { toast('Not saved', { kind: 'error', body: out.why === 'refused' ? 'The rules refused it (only the owner grants admin).' : out.why }); return false; }
  toast('Saved', { body: rights.length ? `${email}: ${rights.map(r => RIGHT_WORD[r]).join(' and ')}.` : `${email} has no rights now.` });
  void audit('grant', email, rights.length ? rights.join(', ') : 'no rights');
  if (out.invite) void inviteStatus({ projectId: S.projectId, account: S.account, id: out.invite }).then(st => toast(st.status === 'sent' ? 'Invitation sent' : st.status === 'failed' ? 'Invitation failed' : 'Invitation queued', { body: st.error || email }));
  await refresh();
  return true;
}

function addPerson() {
  const email = el('input', { class: 'input', type: 'email', placeholder: 'name@example.com', autocomplete: 'off', 'aria-label': 'Email address' });
  const boxes = RIGHTS.map(r => el('input', { type: 'checkbox', checked: r === 'cloud' ? '' : null }));
  const mail = el('input', { type: 'checkbox', checked: '' });
  const note = el('input', { class: 'input', type: 'text', maxlength: '200', placeholder: 'Note (optional), e.g. tester or teacher', 'aria-label': 'Note' });
  const msg = el('p', { class: 'note', role: 'status' });
  const body = el('div', { class: 'add-person' }, [h('p', 'muted', 'Add someone by the address they sign in with. Their rights wait for them the first time they sign in.'), email,
    el('div', { class: 'checks' }, [...RIGHTS.map((r, i) => el('label', { class: 'check' }, [boxes[i], document.createTextNode(` ${RIGHT_WORD[r][0].toUpperCase()}${RIGHT_WORD[r].slice(1)}`)])),
      MAIL_ON ? el('label', { class: 'check' }, [mail, document.createTextNode(' Email them an invitation')]) : null].filter(Boolean)), note, msg]);
  const go = btn('Add', { kind: 'primary' });
  const { hide } = modal({ title: 'Add a person', body, foot: [btn('Cancel', { onclick: () => hide() }), go] });
  go.onclick = async () => {
    if (!emailOk(email.value)) { msg.textContent = 'That is not an email address.'; email.focus(); return; }
    const rights = RIGHTS.filter((r, i) => boxes[i].checked);
    if (!rights.length) { msg.textContent = 'Pick at least one right.'; return; }
    go.disabled = true;
    if (await saveRights({ email: emailId(email.value), rights, note: note.value, invite: MAIL_ON && mail.checked })) hide(); else go.disabled = false;
  };
  setTimeout(() => email.focus(), 50);
}

async function letPersonIn(p) {
  if (!(await confirmDialog({ title: `Let ${p.email} in?`, message: `They get cloud play now and leave the waitlist.${MAIL_ON ? ' They are emailed an invitation.' : ''}`, okText: 'Let in' }))) return;
  if (DEMO) { toast('Let in (sample data)', { body: p.email }); return; }
  const out = await letIn({ projectId: S.projectId, account: S.account, email: p.email, invite: MAIL_ON ? { site: siteHere() } : null });
  toast(out.ok ? `${p.email} has cloud play now` : 'Not done', { kind: out.ok ? 'info' : 'error', body: out.ok ? '' : out.why });
  if (out.ok) { void audit('let-in', p.email, 'cloud play'); await refresh(); }
}
async function dropWaiting(p) {
  if (!(await confirmDialog({ title: `Remove ${p.email} from the waitlist?`, message: 'They are not told. They can ask again from the launch page.', okText: 'Remove', danger: true }))) return;
  if (DEMO) { toast('Removed (sample data)', { body: p.email }); return; }
  const out = await leaveWaitlist({ projectId: S.projectId, account: S.account, email: p.email });
  toast(out.ok ? `${p.email} is off the waitlist` : 'Not done', { kind: out.ok ? 'info' : 'error', body: out.ok ? '' : out.why });
  if (out.ok) { void audit('waitlist-remove', p.email); await refresh(); }
}

// ---- cloud: changes -----------------------------------------------------------------------
async function endSession(x, who) {
  if (!(await confirmDialog({ title: 'End this cloud session?', message: `${who}’s ${x.year} machine stops now and is deleted. Whoever is playing is cut off.`, okText: 'End it', danger: true }))) return;
  if (DEMO) { toast('Ended (sample data)'); return; }
  const done = await stopSession({ base: S.base, idToken: await token(), name: x.name });
  toast(done ? 'Session ended' : 'The starter did not end it', { kind: done ? 'info' : 'error' });
  if (done) void audit('stop', who, `${x.year} · ${x.name}`);
  if (done) { await loadSessions(S.month); render(); }
}
async function resume() {
  if (!(await confirmDialog({ title: 'Turn cloud play back on?', message: 'The spending limit stopped it for this month. Resuming lets machines start again until the starter’s own cap is reached.', okText: 'Resume' }))) return;
  if (DEMO) { toast('Resumed (sample data)'); return; }
  const done = await resumeStarter({ base: S.base, idToken: await token() });
  toast(done ? 'Cloud play resumed' : 'The starter refused', { kind: done ? 'info' : 'error' });
  if (done) void audit('resume', 'cloud play', 'after a budget stop');
  if (done) { await loadSessions(S.month); render(); }
}
async function toggleCloud(ready) {
  if (!(await confirmDialog({ title: ready ? 'Open cloud play?' : 'Close cloud play?', message: ready ? 'People with cloud play can start machines from the launch page.' : 'The launch page goes back to “opening soon”. Machines already running keep going.', okText: ready ? 'Open it' : 'Close it', danger: !ready }))) return;
  if (DEMO) { S.cloud = { ...S.cloud, ready }; render(); return; }
  const out = await setCloudState({ projectId: S.projectId, account: S.account, ready });
  toast(out.ok ? (ready ? 'Cloud play is open' : 'Cloud play is closed') : 'Not changed', { kind: out.ok ? 'info' : 'error', body: out.ok ? '' : out.why });
  if (out.ok) { void audit(ready ? 'cloud-open' : 'cloud-close', 'cloud play'); S.cloud = { ...S.cloud, ready }; render(); }
}

// ---- export -------------------------------------------------------------------------------
function exportList(key, rows) {
  if (!rows) return;
  saveFile(`4d-chicago-${key}-${stamp()}.csv`, toCsv(rows, EXPORTS[key]), 'text/csv');
}
function exportJson(key, rows) {
  if (!rows) return;
  saveFile(`4d-chicago-${key}-${stamp()}.json`, JSON.stringify(rows, null, 1), 'application/json');
}

// ---- frame --------------------------------------------------------------------------------
function paintBadges() {
  if (!shell) return;
  const o = overview(openState());
  shell.setBadge('people', o.waiting || 0);
  shell.setBadge('inbox', (o.bugsWeek || 0) + (o.messagesWeek || 0), o.crashesWeek ? 'danger' : undefined);
  shell.setBadge('health', o.health?.bad.length || 0, 'danger');
}
const SUBS = {
  overview: 'Who is coming in, what it costs, what needs you', health: 'Every service the town depends on',
  people: 'Visitors, rights and the cloud waitlist', inbox: 'Contact messages and bug reports', cloud: 'Machines, sessions and spend',
  export: 'Every list as CSV or JSON', settings: 'This console',
};
for (const ph of PHASES) Object.assign(SUBS, ph.subs || {});
function render() {
  if (!view) return;
  title.textContent = LABEL[current] || '';
  sub.textContent = SUBS[current] || '';
  const nodes = (VIEWS[current] || VIEWS.overview)();
  view.replaceChildren(el('div', { class: 'view-in' }, nodes));
  shell.setActive(current);
  paintBadges();
}
function nav(key, filter) {
  if (key === 'visitor-entries' && SIGN_IN.visitorSources) { location.hash = key; location.reload(); return; }
  current = VIEWS[key] ? key : 'overview';
  if (current === 'people' && filter) S.peopleFilter = filter;
  if (location.hash !== `#${current}`) history.replaceState(null, '', `${location.pathname}${location.search}#${current}`);
  render();
  view.scrollTop = 0;
}
async function refresh() {
  await loadAll();
  render();
}

function buildShell() {
  title = el('b', { class: 'tb-title' }); sub = el('small', { class: 'tb-sub muted' });
  const who = el('span', { class: 'tb-who muted', text: DEMO ? 'Sample data' : (S.account?.email || '') });
  const siteSwitch = el('div', { class: 'site-switch', role: 'group', 'aria-label': 'Which site the numbers are for', title: 'Which site the numbers are for. Rights, blocks, backups and spend cover both.' },
    SITES.map(([k, label]) => el('button', { type: 'button', class: `ss-${k}`, 'aria-pressed': String(S.site === k), text: ({ live: 'Prod', dev: 'Dev', both: 'All' })[k], onclick: () => {
      S.site = k; try { localStorage.setItem('chicago4d.console.site', k); } catch { /* remembered for this visit only */ }
      for (const b of siteSwitch.children) b.setAttribute('aria-pressed', String(b.classList.contains(`ss-${k}`)));
      scope(); render();
    } })));
  const surfaceSwitch = el('select', { class: 'input', 'aria-label': 'Visitor surface', title: 'Visitor surface' },
    [['all', 'All surfaces'], ['years', '4D Years'], ['places', 'Places']].map(([value, label]) =>
      el('option', { value, text: label })));
  surfaceSwitch.onchange = () => { S.surface = surfaceSwitch.value; scope(); render(); };
  const reload = el('button', { class: 'btn icon ghost', type: 'button', 'aria-label': 'Read everything again', title: 'Read everything again', html: icon('refresh', 18), onclick: async () => { reload.disabled = true; await refresh(); reload.disabled = false; toast('Read again'); } });
  const theme = el('button', { class: 'btn icon ghost', type: 'button', 'aria-label': 'Light or dark', title: 'Light or dark', html: icon('sun', 18), onclick: () => { const m = getTheme().mode === 'light' ? 'dark' : 'light'; setTheme('chicago', m); } });
  const out = DEMO || !S.signOut ? null : el('button', { class: 'btn sm ghost', type: 'button', text: 'Sign out', onclick: S.signOut });
  shell = initShell({
    app: { id: 'chicago4d', name: '4D Chicago', icon: LOGO, accent: '#d8a24a', accent2: '#b8642a' },
    sections: SECTIONS.map(s => (s.group ? s : { ...s, icon: icon(s.icon) })),
    onNav: k => nav(k),
    rail: { storageKey: 'chicago4d.console.rail' },
    topbar: { left: [el('div', { class: 'tb-head' }, [title, sub])], right: [siteSwitch, surfaceSwitch, who, reload, theme, out].filter(Boolean) },
  });
  view = shell.els.main;
  view.classList.add('console-view');
  document.body.append(el('div', { id: 'toasts' }));
}

function gate(text, { signIn = null, bad = false } = {}) {
  const box = el('main', { class: 'gate' }, [
    el('div', { class: 'gate-card' }, [el('span', { class: 'gate-logo', html: LOGO }), h('p', 'eyebrow', '4D Chicago'), h('h1', null, 'Console'), h('p', bad ? 'bad' : 'muted', text), signIn].filter(Boolean)),
  ]);
  document.body.replaceChildren(box);
}

async function main() {
  if (DEMO) {
    await loadAll();
  } else {
    if (!configured(SIGN_IN.firebase)) { gate('Sign-in is not set up yet: the Firebase project goes in js/sign-in-config.js.'); return; }
    gate('Starting…');
    let fb;
    try { fb = await signedInUser(SIGN_IN); } catch (err) { gate(`Firebase did not start: ${err.message}`, { bad: true }); return; }
    const { auth, authMod } = fb;
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      const b = el('button', { class: 'btn primary', type: 'button', text: 'Sign in with Google' });
      b.onclick = async () => {
        try { await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider()); location.reload(); }
        catch (err) { gate(`Google sign-in did not work: ${err.code || err.message}`, { bad: true, signIn: b }); }
      };
      gate('Sign in with an admin’s Google account to open the console.', { signIn: b });
      return;
    }
    S.account = { uid: user.uid, email: user.email || '', name: user.displayName || '', method: (user.providerData?.[0]?.providerId || 'google').split('.')[0], idToken: () => user.getIdToken() };
    S.signOut = async () => { await authMod.signOut(auth); location.reload(); };
    gate('Reading…');
    await loadAll();
    if (['visitors', 'access', 'waitlist'].every(k => S.why[k] === 'denied') && !S.sessions) { gate('This account is not an admin of 4D Chicago.', { bad: true }); return; }
  }
  document.body.replaceChildren();
  buildShell();
  const bug = params.get('bug');
  if (bug) { S.inboxKind = 'all'; if (isArchived(S, 'bugs', bug)) S.archView.inbox = 'archived'; nav('inbox'); const row = document.getElementById(`bug-${bug}`); row?.scrollIntoView({ block: 'start' }); row?.querySelector('.btn')?.click(); }
  else nav((location.hash || '').slice(1) || 'overview');
  window.addEventListener('hashchange', () => { const k = location.hash.slice(1); if (k && k !== current) nav(k); });
}

if (!DEMO && SIGN_IN.visitorSources && (!location.hash || location.hash === '#visitor-entries')) {
  import('./console-visitor-sources.js').then(module => module.openVisitorSources(SIGN_IN))
    .catch(() => gate('Visitor sources could not be opened.', { bad: true }));
} else {
  if (!DEMO && SIGN_IN.visitorSources) SECTIONS.splice(1, 0, { key: 'visitor-entries', label: 'Visitor entries', icon: 'users' });
  main();
}
