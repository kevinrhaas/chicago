#!/usr/bin/env node
/**
 * The management console (visitors.html, phase 1, owner 2026-11-30): its data helpers merge
 * people, count the overview, export and check health the way the page shows them; the page
 * runs on the vendored Polecat Shell untouched; every change it makes asks first; and the
 * console never reads or shows a secret.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'renderers/web');
const v = await import('../renderers/web/js/visitors.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// ---- people: visitors, grants and the waitlist merged by address --------------------------
{
  const people = v.mergePeople({
    visitors: [{ id: 'u1', email: 'A@Example.com', name: 'A', method: 'google', visits: 3, years: ['1904', '1835'], lastSeen: '2026-11-29T10:00:00Z' }, { id: 'u2', email: '', method: 'email' }],
    access: [{ email: 'a@example.com', rights: ['cloud'], note: 'tester', by: 'o@example.com', at: '2026-11-20T00:00:00Z' }, { email: 'new@example.org', rights: ['cloud'] }],
    waitlist: [{ email: 'w@example.com', name: 'W', year: '1871', check: 'weak', at: '2026-11-28T00:00:00Z' }],
  });
  ok(people.length === 4, `one row per address (${people.length})`);
  const a = people.find(p => p.email === 'a@example.com');
  ok(a && a.visitor && a.rights.join() === 'cloud' && a.note === 'tester' && a.years.join() === '1835,1904', 'a visitor and their grant are one row, by the address in lower case');
  ok(people.some(p => p.key === 'uid:u2'), 'a visitor with no address keeps their account id');
  ok(v.filterPeople(people, { filter: 'invited' }).map(p => p.email).sort().join() === 'new@example.org,w@example.com', 'Not in yet: rights or a waitlist row, never signed in');
  ok(v.filterPeople(people, { filter: 'waiting' }).length === 1 && v.filterPeople(people, { q: 'TESTER' }).length === 1, 'the waitlist pill and the search');
  const [launchVisitor] = v.mergePeople({ visitors: [{ id: 'launch', email: 'guest@example.org', method: 'email', firstSeen: '2026-12-02T17:15:00Z' }] });
  ok(launchVisitor.visitor && launchVisitor.visits === 0 && launchVisitor.rights.length === 0 && launchVisitor.lastSeen === launchVisitor.firstSeen, 'a launch visitor with no cloud rights is visible with zero entries');
}

// ---- overview ----------------------------------------------------------------------------
{
  const now = Date.parse('2026-11-30T12:00:00Z');
  const { visitors, visits } = v.demoRows(now);
  const adm = v.demoAdmin(now);
  const o = v.overview({ visitors, visits, bugs: adm.bugs, messages: adm.messages, waitlist: adm.waitlist, sessions: v.demoSessions(now), health: adm.health }, now);
  ok(o.people === visitors.length && o.waiting === 2 && o.crashesWeek === 1 && o.cloud.cap === 90, 'the overview counts people, the waitlist, crashes and the cap');
  ok(o.health.of === 5 && o.health.ok === 4 && o.health.bad.length === 0, 'a slow service is not counted down');
  const none = v.overview({}, now);
  ok(none.people === null && none.cloud === null && none.bugsWeek === null, 'a list this account cannot read is null, never zero');
  ok(v.byDay(visits, now).length === 14, 'fourteen days of entries');
}

// ---- export ------------------------------------------------------------------------------
{
  const csv = v.toCsv([{ email: 'a"b@example.com', years: ['1835', '1904'] }], ['email', 'years']);
  ok(csv === 'email,years\n"a""b@example.com","1835 1904"\n', 'CSV quotes every cell and joins lists');
  ok(!v.EXPORTS.bugs.includes('shot') && !v.EXPORTS.bugs.includes('env') && !v.EXPORTS.bugs.includes('steps'), 'bug exports leave out the picture and the black box');
}

// ---- health ------------------------------------------------------------------------------
{
  const t = v.healthTargets('https://s.run.app/');
  ok(t.map(x => x.id).join() === 'live,dev,starter,probe' && t[2].url === 'https://s.run.app/health', 'the services Health asks');
  ok(v.healthTargets('').length === 2, 'no starter, no starter checks');
  const top = v.changelogTop(fs.readFileSync(path.join(WEB, 'js/changelog.js'), 'utf8').slice(0, 2048));
  ok(top && top.v > 0, 'the changelog\'s newest version is read from its first lines');
  let clock = 0;
  const slow = await v.checkOne({ id: 'x', url: 'u', kind: 'json' }, { fetchFn: async () => ({ status: 200 }), now: () => (clock += 3000) });
  const down = await v.checkOne({ id: 'x', url: 'u', kind: 'json' }, { fetchFn: async () => { throw new Error('x'); } });
  const err = await v.checkOne({ id: 'x', url: 'u', kind: 'json' }, { fetchFn: async () => ({ status: 503 }) });
  ok(slow.state === 'slow' && down.state === 'bad' && err.state === 'bad' && err.detail === 'answered 503', 'slow, no answer and an error each say so');
  const probe = await v.checkOne({ id: 'p', url: 'u', kind: 'probe' }, { fetchFn: async () => ({ status: 200, json: async () => ({ probes: 10, busy: 2, spot: 6 }) }) });
  ok(probe.detail === 'a Spot GPU was free 6 of 8 hours tried', `the probe's tally in words (${probe.detail})`);
}

// ---- Live / Dev / Both (the owner, 2026-11-30) ------------------------------------------------
{
  const raw = {
    visitors: [{ id: 'a', sites: ['live'] }, { id: 'b' }, { id: 'c' }, { id: 'launched-live', sites: ['live'] }, { id: 'launched-dev', sites: ['dev'] }],
    visits: [{ uid: 'a', site: 'live' }, { uid: 'b', site: 'dev' }, { uid: 'a', site: 'dev' }, { uid: 'x' }],
    bugs: [{ site: 'live' }, { site: 'dev' }, { site: 'local' }, {}],
    sessions: { totals: { dollars: 9 }, rows: [{ site: 'live' }, { site: 'dev' }, { site: '' }] },
  };
  const live = v.scopeToSite(raw, 'live'); const dev = v.scopeToSite(raw, 'dev'); const both = v.scopeToSite(raw, 'both');
  ok(live.visits.length === 2 && dev.visits.length === 2 && both.visits === raw.visits, 'visits split by site; one with no site counts as live');
  ok(live.visitors.map((p) => p.id).join() === 'a,c,launched-live' && dev.visitors.map((p) => p.id).join() === 'a,b,launched-dev', 'site views use launch arrivals and year entries and retain legacy Live profiles');
  ok(both.visitors.length === 5, 'Both keeps every visitor profile');
  ok(live.bugs.length === 2 && dev.bugs.length === 1 && both.bugs.length === 4, 'reports split; local ones only under Both');
  ok(live.sessions.rows.length === 2 && dev.sessions.rows.length === 2 && live.sessions.totals.dollars === 9, 'cloud sessions split (unknown ones on both) but the spend stays whole');
  ok(v.scopeToSite({ visits: null, bugs: null }, 'dev').visits === null && v.scopeToSite({}, 'live').visitors === null, 'a list this account cannot read stays null');
  ok(v.EXPORTS.visits.includes('site') && v.EXPORTS.sessions.includes('site'), 'exports carry the site');
  const store = await import('../renderers/web/js/visitor-store.js');
  ok(store.siteOf('dev.chicago.polecat.live') === 'dev' && store.siteOf('chicago.polecat.live') === 'live' && store.siteOf('localhost') === 'local', 'a visit records its site from the host');
  ok(store.siteOf('chicago.polecat.live', '/4d/dev/places/') === 'dev' && store.siteOf('localhost', '/4d/dev/') === 'local', 'the published dev preview alias retains its environment');
  const w = store.entryWrites({ projectId: 'p', uid: 'u', email: '', method: 'google', year: '1904', device: 'x', visitId: 'v', site: 'dev' });
  ok(w.every[1].update.fields.site.stringValue === 'dev', 'the visit row carries it');
  const js = fs.readFileSync(path.join(WEB, 'js/console.js'), 'utf8');
  ok(/right: \[siteSwitch, /.test(js) && /chicago4d\.console\.site/.test(js) && /return SITES\.some\(\(\[k\]\) => k === v\) \? v : 'live'/.test(js), 'the switch sits in the top bar, remembered, Live by default');
}

// Legacy history and two independent dimensions use the same rows as person detail and exports.
{
  const visitors = [{ id: 'a', sites: ['live', 'dev'] }, { id: 'b', sites: ['live'] }];
  const visits = [
    { uid: 'a', site: 'live', year: '1835' },
    { uid: 'a', site: 'dev', surface: 'places', destination: 'aon-lobby' },
    { uid: 'a', site: 'live', surface: 'places', destination: 'wine-store' },
    { uid: 'b', site: 'live' }, { uid: 'a', year: '1871' },
  ];
  const totals = { both: [5, 2, 2], dev: [1, 0, 1], live: [3, 1, 1] };
  for (const [site, counts] of Object.entries(totals)) {
    for (const [index, surface] of ['all', 'years', 'places'].entries()) {
      const result = v.scopeVisitorEntries({ visitors, visits }, site, surface);
      ok(result.visits.length === counts[index], site + '/' + surface + ' filters independently');
      ok(result.visitors.reduce((n, p) => n + p.visits, 0) === counts[index], 'person counts match scoped entries');
      ok(v.toCsv(result.visits, v.EXPORTS.visits).trim().split('\n').length === counts[index] + 1, 'CSV matches rows');
    }
  }
  const all = v.scopeVisitorEntries({ visitors, visits }, 'both', 'all');
  ok(all.visits[3].surface === 'unknown' && !all.visits[3].destination, 'unattributed history stays unknown');
  ok(all.visits[0].surface === 'years' && all.visits[0].destination === '1835', 'legacy year entry');
  ok(v.scopeVisitorEntries({ visitors, visits: null }, 'both', 'places').visitors === null, 'unreadable history has no scoped count');
}

// ---- the page and its frame --------------------------------------------------------------
{
  const html = fs.readFileSync(path.join(WEB, 'visitors.html'), 'utf8');
  const js = fs.readFileSync(path.join(WEB, 'js/console.js'), 'utf8');
  ok(html.includes('./vendor/polecat-shell-0.6.3/tokens.css') && html.includes('./vendor/polecat-shell-0.6.3/shell.css') && html.includes('src="./js/console.js"'), 'visitors.html is the console on the vendored shell');
  // The vendored shell is a byte copy of polecat-platform lib/ at its version (read-only).
  const dir = path.join(WEB, 'vendor/polecat-shell-0.6.3');
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'MANIFEST.json'), 'utf8'));
  ok(man.version === fs.readFileSync(path.join(dir, 'VERSION'), 'utf8').trim(), 'the manifest names the vendored version');
  for (const [f, sha] of Object.entries(man.files)) ok(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex') === sha, `vendored ${f} is untouched`);
  ok(fs.readdirSync(dir).filter(f => f !== 'MANIFEST.json').every(f => f in man.files), 'every vendored file is in the manifest');
  // Every change asks first.
  for (const fn of ['endSession', 'resume', 'toggleCloud', 'letPersonIn', 'dropWaiting']) {
    const body = js.slice(js.indexOf(`async function ${fn}(`), js.indexOf('\n}\n', js.indexOf(`async function ${fn}(`)));
    ok(/await confirmDialog\(/.test(body) && body.indexOf('confirmDialog') < Math.max(body.indexOf('stopSession('), body.indexOf('resumeStarter('), body.indexOf('setCloudState('), body.indexOf('letIn('), body.indexOf('leaveWaitlist(')), `${fn} asks before it acts`);
  }
  ok(/removing\.length && !\(await confirmDialog/.test(js), 'taking a right away asks first');
  ok(!/apiKey|private_?key|FAL_KEY|ELEVENLABS|RESEND_|\.secret\b|BUDGET_SECRET/i.test(js), 'the console reads no key or secret');
}

console.log(`test_console: ${n} checks passed`);
