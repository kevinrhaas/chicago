#!/usr/bin/env node
/**
 * Console phase 4, Archive and Reports (owner, 2026-11-30). Offline, no Firebase, GitHub or Resend:
 *   - the nightly backup tool (tools/firestore_backup.mjs) against a fake Firestore: every
 *     collection and page, the users and classes subcollections, a locked file, the console's list
 *     row, and a restore that only adds; and its workflow's schedule, copies and secrets;
 *   - the weekly report: the console's numbers (js/console-report.js) and the function's copy
 *     (firebase/functions/report.js) agree, the email's words and link, the schedule, and a
 *     function that never throws and still sends when the cloud ledger cannot be read;
 *   - Reports' cohorts, funnel, weekday-by-hour grid and system check words;
 *   - Import: CSV and JSON read, the dry run (added, changed, unchanged, refused), never a right
 *     taken away, never a delete, a confirmation naming the counts before the first grant, and
 *     the audit row written exactly as the imports rule allows;
 *   - the rules: backups are read by admins and written by nobody; imports are created only by
 *     an admin as themself.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../renderers/web/js/console-report.js';
import * as F from '../firebase/functions/report.js';
import { INBOX } from '../firebase/functions/mail.js';
import { demoRows, demoAdmin, demoSessions } from '../renderers/web/js/visitors.js';
import { sessionRows, HOUR_COST, MAX_RUN_SECONDS } from './stream/starter/lib.mjs';
import { rulesFromDoc } from './publish_firestore_rules.mjs';
import * as B from './firestore_backup.mjs';
import archive, { _test as A, WORKFLOW, KEEP_DAYS } from '../renderers/web/js/console-archive.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); n++; };
const DAY = 86400000;
const now = Date.parse('2026-11-30T14:00:00Z');   // a Monday, 8 AM Central

// ---- the backup tool and its workflow -----------------------------------------------------------
{
  ok(await B.selfTest(), 'the backup tool passes its own offline test (pages, subcollections, a locked file, the list row, a restore that only adds)');
  eq(B.groupOf('users/u1/notebook'), 'users/*/notebook', 'a subcollection counts under its starred path');
  eq(B.kindOf('2026-12-01'), 'monthly');
  eq(B.kindOf('2026-11-30'), 'nightly');
  const w = B.indexWrite('R', { date: '2026-11-30', kind: 'nightly', counts: { visitors: 2, visits: 5 }, bytes: 1234, run: 'https://github.com/x/y/actions/runs/1' });
  eq(Object.keys(w.update.fields).sort(), ['bytes', 'collections', 'date', 'docs', 'kind', 'run'], 'backups/<date> holds sizes and counts, no data');
  eq(w.update.fields.docs, { integerValue: '7' });
  eq(R.backupRow({ id: '2026-11-30', ...Object.fromEntries(Object.entries(w.update.fields).map(([k, v]) => [k, v.stringValue ?? Number(v.integerValue)])) }).collections, { visitors: 2, visits: 5 }, 'the console reads the row the tool writes');
  eq(R.backupRow({ date: '2026-11-30', run: 'javascript:alert(1)' }).run, '', 'a run link is only ever a GitHub address');

  const wf = read('../../../.github/workflows/chicago-4d-firestore-backup.yml');
  ok(/cron: '30 8 \* \* \*'/.test(wf) && /workflow_dispatch:/.test(wf), 'nightly at 08:30 UTC, and by hand');
  ok(/retention-days: 30\b/.test(wf) && /retention-days: 90\b/.test(wf) && /name: firestore-monthly-\$\{\{ steps\.backup\.outputs\.month \}\}/.test(wf), '30 nightly copies, and a monthly copy kept 90 days');
  ok(/secrets\.FIREBASE_SERVICE_ACCOUNT/.test(wf) && /secrets\.FIREBASE_BACKUP_KEY/.test(wf), 'the service account and the backup passphrase are repository secrets');
  ok(/--self-test/.test(wf) && /--record/.test(wf), 'it tests itself first and lists the backup in the console after the copy is kept');
  ok(!/\[publish rules\]/.test(wf) && !/-----BEGIN/.test(wf + read('./firestore_backup.mjs')), 'no rules go-ahead and no key in either file');
  ok(/--apply\)/.test(wf) && /restore_apply:[\s\S]*?default: false/.test(wf), 'a restore from the workflow counts unless the owner ticks write');
  ok(WORKFLOW.endsWith('/actions/workflows/chicago-4d-firestore-backup.yml'), 'the console\'s Run a backup now opens this workflow');
  eq(KEEP_DAYS, { nightly: 30, monthly: 90 });
}

// ---- the weekly report: the console's numbers and the function's copy agree ----------------------
{
  const { visitors, visits } = demoRows(now);
  const adm = demoAdmin(now);
  const sample = A.sampleRows(now);
  const sets = [
    { visitors, visits, bugs: adm.bugs, messages: adm.messages, waitlist: adm.waitlist, cloud: R.cloudWeek(demoSessions(now).rows, now) },
    { ...sample, bugs: adm.bugs, messages: [], cloud: null },
    { visitors: null, visits: null, bugs: null, messages: null, waitlist: null },
    {},
  ];
  for (const rows of sets) {
    const a = R.weeklyReport(rows, now), b = F.weeklyReport(rows, now);
    eq(a, b, 'the console and the email count the same week');
    eq(R.reportFacts(a), F.reportFacts(b), 'and say it in the same words');
    eq(R.reportSubject(a), F.reportSubject(b));
    eq(R.reportPeriod(a), F.reportPeriod(b));
  }
  eq(R.cloudWeek(demoSessions(now).rows, now), F.cloudWeek(demoSessions(now).rows, now));
  const r = R.weeklyReport(sets[0], now);
  eq(R.reportPeriod(r), 'Nov 23 to Nov 30');
  eq(r.bugs, { all: 3, bug: 1, crash: 1, context: 1, error: 0 }, 'bugs opened in the week, by kind');
  ok(r.byYear.every(([y], i, all) => !i || all[i - 1][0] <= y), 'entries by year, in year order');
  ok(R.reportFacts(R.weeklyReport({}, now)).every(([, v]) => v), 'an unreadable source says so rather than a blank');
  ok(R.reportFacts(R.weeklyReport({ cloud: null }, now)).find(([k]) => k === 'Cloud play')[1].includes('Cloud play page'), 'no ledger: the cloud line points at the console');
  const many = R.weeklyReport({ visitors: Array.from({ length: 12 }, (_, i) => ({ email: `p${i}@example.com`, firstSeen: new Date(now - DAY).toISOString() })) }, now);
  ok(R.reportFacts(many).find(([k]) => k === 'Who is new')[1].endsWith('and 4 more'), 'a long list of new people is cut at eight');
  ok(R.reportText(r).startsWith('4D Chicago this week: ') && R.reportText(r).includes('\nEntries by year: '), 'Copy as text');

  // The function's ledger reading is the starter's own arithmetic.
  eq(F.HOUR_COST, HOUR_COST, 'the report prices an hour as the starter does');
  eq(F.MAX_RUN_HOURS * 3600, MAX_RUN_SECONDS);
  const ledger = { month: '2026-11', sessions: {
    a: { start: '2026-11-29T01:00:00Z', end: '2026-11-29T01:45:00Z', spot: true, uid: 'u1' },
    b: { start: '2026-11-28T20:00:00Z', spot: false, uid: 'u2' },
    c: { start: '2026-11-10T20:00:00Z', end: '2026-11-10T21:00:00Z', spot: true, uid: 'u3' } } };
  const mine = F.ledgerRows(ledger, now).map((x) => [x.start, Number(x.hours.toFixed(3)), Number(x.cost.toFixed(2))]).sort();
  const theirs = sessionRows(ledger, now).map((x) => [x.start, x.hours, x.cost]).sort();
  eq(mine, theirs, 'every session\'s hours and cost as the starter counts them (a machine never reported ended stops at two hours)');
  eq(F.cloudWeek(F.ledgerRows(ledger, now), now).sessions, 2, 'only the week\'s sessions');

  const m = F.reportEmail(r);
  eq(m.to, INBOX, 'to the project\'s inbox, the owner\'s');
  ok(m.subject === R.reportSubject(r) && m.text.includes('Bugs opened: 3') && m.html.includes('#reports'), 'the email says the numbers and links the console\'s Reports');
  ok(m.text.includes('https://chicago.polecat.live/4d/walk/visitors.html#reports'), 'the live console');

  // The function: reads, sends once, never throws; the cloud line degrades on its own.
  const q = (rows) => ({ where() { return this; }, select() { return this; }, get: async () => ({ docs: rows.map((x) => ({ id: x.id || 'x', data: () => x })) }) });
  const db = { collection: (c) => q({ visitors, visits, bugs: adm.bugs, messages: adm.messages, waitlist: adm.waitlist }[c] || []) };
  const logs = [];
  const logger = { info: (...a) => logs.push(['info', ...a]), warn: (...a) => logs.push(['warn', ...a]) };
  const sent = [];
  const out = await F.sendWeeklyReport({ db, send: async (x) => { sent.push(x); return 'id1'; }, logger, readLedger: async () => { throw new Error('403'); }, now });
  ok(out.ok && sent.length === 1 && out.report.cloud === null && out.report.entries === R.weeklyReport({ visits }, now).entries, 'a ledger it may not read leaves the rest of the report whole');
  const failed = await F.sendWeeklyReport({ db, send: async () => { throw new Error('Resend 500'); }, logger, now });
  ok(failed.ok === false && logs.some(([k, t]) => k === 'warn' && t === 'weekly report not sent'), 'a failed send is logged, never thrown');
  const withLedger = await F.sendWeeklyReport({ db, send: async () => 'id', logger, readLedger: async () => ledger, now });
  eq(withLedger.report.cloud.sessions, 2, 'with the ledger, cloud play is counted');

  const fn = read('../firebase/functions/index.js');
  ok(/export const chicagoWeeklyReport = onSchedule\(\{[^}]*schedule: 'every monday 08:00', timeZone: 'America\/Chicago'/.test(fn), 'Mondays at 8:00, Central');
  ok(/secrets: \[RESEND_API_KEY\]/.test(fn.slice(fn.indexOf('chicagoWeeklyReport'))) && /sendWeeklyReport\(\{ db, send, logger, readLedger \}\)/.test(fn), 'through the existing Resend helper and its secret');
  ok(!/@(?!example)[a-z0-9-]+\.[a-z]/i.test(read('../firebase/functions/report.js')), 'no address in the report function (the inbox is mail.js\'s)');
}

// ---- Reports: cohorts, funnel, the weekday-by-hour grid, system check words ----------------------------
{
  eq(R.central(now), { y: 2026, m: 11, d: 30, wd: 0, hour: 8 });
  eq(R.mondayOf(Date.parse('2026-11-30T03:00:00Z')), '2026-11-23', 'Sunday night in Chicago is still the week before');
  const visitors = [
    { id: 'a', firstSeen: '2026-11-03T15:00:00Z' }, { id: 'b', firstSeen: '2026-11-04T15:00:00Z' },
    { id: 'c', firstSeen: '2026-11-17T15:00:00Z' }, { id: 'old', firstSeen: '2026-09-01T15:00:00Z' },
  ];
  const visits = [
    { uid: 'a', at: '2026-11-03T15:00:00Z' }, { uid: 'b', at: '2026-11-04T15:00:00Z' }, { uid: 'a', at: '2026-11-11T15:00:00Z' },
    { uid: 'a', at: '2026-11-25T15:00:00Z' }, { uid: 'b', at: '2026-11-26T15:00:00Z' }, { uid: 'c', at: '2026-11-17T15:00:00Z' }, { uid: 'old', at: '2026-11-20T15:00:00Z' },
  ];
  const c = R.cohorts(visitors, visits, now);
  eq(c.rows.map((x) => [x.week, x.size]), [['2026-11-02', 2], ['2026-11-09', 0], ['2026-11-16', 1], ['2026-11-23', 0], ['2026-11-30', 0]], 'one row per whole week the 30 days cover; someone first seen before them is no row');
  eq(c.rows[0].cells.map((x) => x && x.share), [1, 0.5, 0, 1, 0], 'the share who came back each week later');
  eq(c.rows[2].cells.map((x) => x && x.back), [1, 0, 0, null, null], 'a week still to come is blank');

  const f = R.funnel({ visitors: [{ id: 'u1', email: 'a@example.com', visits: 2, years: ['1835'] }, { id: 'u2', email: 'b@example.com', visits: 1, years: ['1904'] }, { id: 'u3', email: 'c@example.com', visits: 1, years: ['1904'] }],
    access: [{ email: 'a@example.com', rights: ['cloud'] }, { email: 'b@example.com', rights: ['admin'] }, { email: 'never@example.com', rights: ['cloud'] }],
    waitlist: [{ email: 'c@example.com' }, { email: 'w@example.com' }], sessions: { rows: [{ uid: 'u1' }, { uid: 'nobody' }] } });
  eq(f.map((s) => [s.n, s.from]), [[4, null], [3, 4], [3, 3], [2, 3], [1, 2]], 'each step a part of the one before; a grant never used is not a sign-in');

  const g = R.heat([{ at: '2026-11-30T14:30:00Z' }, { at: '2026-11-30T14:59:00Z' }, { at: '2026-11-29T03:00:00Z' }, { at: 'not a time' }]);
  eq([g[0][8], g[5][21], g.flat().reduce((a, x) => a + x, 0)], [2, 1, 3], 'Monday 8 AM twice; Saturday 9 PM Central once; a bad time skipped');
  eq([R.shade(0, 10), R.shade(1, 10), R.shade(10, 10), R.shade(5, 10)], [0, 1, 5, 3], 'five shades of one hue, none for nothing');
  eq(['Cloud play recommended', 'Playable here · Medium detail', 'Ready · High detail', 'This browser cannot draw the town', '', 'weak · Intel UHD 630'].map(R.checkWord),
    ['Cloud play recommended', 'Playable, lower detail', 'Ready', 'Cannot draw the town', 'Not checked', 'Weak'], 'the launch page\'s verdicts in a few words');
}

// ---- Import: read, dry run, never take away ----------------------------------------------------------
{
  const csv = R.parseImport('﻿Email,Rights,Note\r\nAnn@School.org,cloud,teacher\r\n"bob@x.org","Cloud play; admin",\r\nnope,cloud,\r\nann@school.org,support,\r\nzed@x.org,wizard,\r\nc@x.org,,\r\n', 'list.csv');
  eq(csv.kind, 'csv');
  eq(csv.rows.map((r) => [r.email, r.rights.rights, r.line]), [['Ann@School.org', ['cloud'], 2], ['bob@x.org', ['cloud', 'admin'], 3], ['nope', ['cloud'], 4], ['ann@school.org', ['support'], 5], ['zed@x.org', [], 6], ['c@x.org', [], 7]], 'a header, quotes, CRLF and a BOM');
  eq(R.parseImport('a@x.org\nb@x.org,cloud admin,helper', 'x.csv').rows.map((r) => [r.email, r.rights.rights, r.note]), [['a@x.org', ['cloud'], ''], ['b@x.org', ['cloud', 'admin'], 'helper']], 'no header: email, rights (cloud when the row has the address alone), note');
  eq(R.parseImport('email;rights;note\nb@x.org;cloud;helper').rows.map((r) => [r.email, r.rights.rights, r.note]), [['b@x.org', ['cloud'], 'helper']], 'semicolons too');
  eq(R.csvRows('a,"b ""c"", d"\n'), [['a', 'b "c", d']]);
  const access = [{ email: 'ann@school.org', rights: ['cloud'], note: 'teacher' }, { email: 'boss@x.org', rights: ['cloud', 'admin'], note: 'co-admin' }, { email: 'same@x.org', rights: ['cloud'], note: 'tester' }];
  const plan = R.planImport([...csv.rows, ...R.parseImport('email,rights,note\nboss@x.org,cloud,\nsame@x.org,cloud,\nnew@x.org,cloud,teacher').rows], { access, owner: false });
  const by = Object.fromEntries(plan.rows.map((r) => [`${r.email}:${r.line}`, r]));
  eq(by['ann@school.org:2'].status, 'changed', 'two rows for one address join');
  eq(by['ann@school.org:2'].after, ['cloud', 'support'], 'rights are added to what a person has');
  eq(by['bob@x.org:3'].why, 'only the owner gives admin');
  eq(by['nope:4'].status, 'refused');
  eq(by['zed@x.org:6'].why, 'unknown right: wizard');
  eq(by['c@x.org:7'].why, 'no right named (cloud or admin)');
  eq(by['boss@x.org:2'].why, 'already an admin: only the owner changes an admin', 'an admin who is not the owner cannot touch an admin\'s row (the rules refuse it)');
  eq(by['same@x.org:3'].status, 'unchanged', 'no new right and no new note: left alone, note kept');
  eq(by['new@x.org:4'].status, 'added');
  eq([plan.added, plan.changed, plan.unchanged, plan.refused], [1, 1, 1, 5]);
  const own = R.planImport(R.parseImport('email,rights\nboss@x.org,cloud\nbob@x.org,admin').rows, { access, owner: true });
  eq(own.rows.map((r) => [r.status, r.after]), [['unchanged', ['cloud', 'admin']], ['added', ['admin']]], 'the owner may; and naming fewer rights never takes one away');
  for (const r of [...plan.rows, ...own.rows]) ok(r.status === 'refused' || r.before.every((x) => r.after.includes(x)), `${r.email}: nothing taken away`);

  // JSON: a list, the console's Everything export, and a backup's access collection.
  eq(R.parseImport('[{"email":"a@x.org","rights":["cloud"],"note":"t"}]').rows[0].rights.rights, ['cloud']);
  eq(R.parseImport('{"exported":"x","people":[{"email":"a@x.org","rights":"cloud"}]}').rows.length, 1);
  const backup = { format: 'chicago-4d-firestore-backup', collections: { access: [{ id: 'a@x.org', fields: { email: { stringValue: 'a@x.org' }, rights: { arrayValue: { values: [{ stringValue: 'cloud' }] } }, note: { stringValue: 'teacher' } } }] } };
  const fromBackup = R.parseImport(JSON.stringify(backup), 'firestore-2026-11-30.json');
  eq([fromBackup.kind, fromBackup.rows[0].email, fromBackup.rows[0].rights.rights, fromBackup.rows[0].note], ['backup', 'a@x.org', ['cloud'], 'teacher'], 'a backup file (unlocked) gives its access rows');
  ok(R.parseImport('{"x":1}').error && R.parseImport('').error && R.parseImport('{oops', 'a.json').error, 'what it cannot read, it says');

  // The audit row is exactly the imports rule's fields.
  const w = R.importWrite('R', { id: 'abc', by: 'Admin@X.org', kind: 'csv', added: 3, changed: -1, unchanged: 2.7 });
  const fields = [...Object.keys(w.update.fields), ...w.updateTransforms.map((t) => t.fieldPath)].sort();
  const rules = rulesFromDoc(read('../docs/SIGN-IN.md'));
  const block = (c) => rules.slice(rules.indexOf(`match /${c}/{id} {`), rules.indexOf('\n    }', rules.indexOf(`match /${c}/{id} {`)));
  const list = block('imports').match(/hasOnly\(\[([^\]]*)\]\)/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1)).sort();
  eq(fields, list, 'imports/<id> writes exactly what its rule allows');
  eq([w.update.fields.by.stringValue, w.update.fields.changed.integerValue, w.update.fields.unchanged.integerValue, w.currentDocument], ['admin@x.org', '0', '2', { exists: false }], 'its own address, whole counts, made once');
  ok(/request\.resource\.data\.by == myEmail\(\)/.test(block('imports')) && /allow create: if isAdmin\(\)/.test(block('imports')) && !/allow (update|delete|write)/.test(block('imports')), 'an admin writes an import row as themself; nobody changes or deletes one');
  ok(/allow get, list: if isAdmin\(\);/.test(block('backups')) && !/allow (create|update|delete|write)/.test(block('backups')), 'admins read the backup list; no page writes it');
}

// ---- the page: confirmations, no deletes, no secrets, attention, demo ------------------------------------
{
  const js = read('../renderers/web/js/console-archive.js');
  const run = js.slice(js.indexOf('async function runImport('), js.indexOf('\n}\n', js.indexOf('async function runImport(')));
  ok(run.indexOf('confirmDialog(') > 0 && run.indexOf('confirmDialog(') < run.indexOf('grant('), 'Import asks first, naming the counts, before the first grant');
  ok(/title: `Import \$\{todo\.length\}/.test(run) && /\$\{p\.added\} added and \$\{changedOf\(p\)\} changed/.test(run), 'the question names how many');
  ok(!/revoke\(|delete:|rights: \[\]|leaveWaitlist|DELETE/.test(js), 'the page never deletes and never takes a right away');
  ok(!/invite:/.test(run), 'an import sends no invitation email');
  ok(!/apiKey|private_?key|FIREBASE_BACKUP_KEY|RESEND_|\.secret\b|BUDGET_SECRET|passphrase\s*[:=]/i.test(js + read('../renderers/web/js/console-report.js')), 'the console reads no key or secret (the backup passphrase stays with the owner)');
  ok(/C4DBAK1/.test(js) && /--decrypt/.test(js), 'a locked backup is refused in the browser with the command that unlocks it');

  const ctx = (backups) => ({ S: { archive: { backups } } });
  eq(archive.attention(ctx(null)), [], 'no list read: nothing to say');
  eq(archive.attention(ctx([])), [], 'no backup row yet: nothing to say');
  eq(archive.attention(ctx([R.backupRow({ date: '2026-11-30', at: new Date(Date.now() - 3600e3).toISOString() })])), [], 'a fresh backup');
  const late = archive.attention(ctx([R.backupRow({ date: '2026-11-25', at: new Date(Date.now() - 3 * DAY).toISOString() })]));
  ok(late.length === 1 && late[0][0] === 'warn' && late[0][2] === 'archive', 'no backup in 48 hours is a warning on the Overview');
  eq(archive.sections.map((s) => [s.key, s.after]), [['archive', 'export'], ['reports', 'archive']]);

  const demo = A.demoBackups(now);
  ok(demo.length >= 16 && demo.every((r) => r.kind === (r.date.endsWith('-01') ? 'monthly' : 'nightly')) && demo.some((r) => r.kind === 'monthly'), '?demo lists nightly and monthly backups');
  ok(A.expired({ date: '2026-10-01', kind: 'nightly' }, now) && !A.expired({ date: '2026-10-01', kind: 'monthly' }, now), 'a nightly copy is gone after 30 days, a monthly one kept');
  const s = A.sampleRows(now);
  ok(s.visitors.length === 60 && s.visits.length > 100 && [...s.visitors, ...s.visits, ...s.waitlist].every((x) => !x.email || x.email.endsWith('@example.com')), '?demo invents example.com people only');
  ok(s.visits.every((v) => Date.parse(v.at) <= now && now - Date.parse(v.at) < 30 * DAY), 'and only the 30 days the console reads');

  const check = read('./check.sh');
  ok(check.includes('node tools/test_console_archive.mjs'), 'the gate runs this test');
  const policy = read('../docs/STUDENT-DATA.md');
  ok(policy.includes('| `backups/') && policy.includes('| `imports/'), 'docs/STUDENT-DATA.md lists backups and imports');
}

console.log(`test_console_archive: ${n} checks passed`);
