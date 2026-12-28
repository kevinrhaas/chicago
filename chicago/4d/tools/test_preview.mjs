#!/usr/bin/env node
/**
 * test_preview.mjs: T-3956, the Mac and PC preview behind a waitlist (owner, 2026-12-01).
 *
 *   node tools/test_preview.mjs
 *
 * Holds: a page knows which preview fits its computer (none for a phone or tablet); a player's
 * ask is their own row, made new only, with the fields the rules allow; letting someone in keeps
 * their other rights, adds the preview and removes the ask in one commit; the newest build per
 * platform, its words and the download counts; the download function's decisions (a right or an
 * admin's or the owner's, no standing block, a real build, ten links a day) and its file names;
 * the rules carry previewlist, builds and downloads and the fifth right; erasing a person covers
 * their ask and their downloads; the console has its Downloads page and the launch page its
 * strip; the ask and the invitation emails. No network.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as P from '../renderers/web/js/preview-data.js';
import * as plan from '../firebase/functions/preview-plan.js';
import { ERASE } from '../firebase/functions/control-plan.js';
import { previewAskEmail, inviteEmail } from '../firebase/functions/mail.js';
import { RIGHTS, RIGHT_WORD } from '../renderers/web/js/launch-rights.js';
import * as pub from './publish_preview.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// ---- which computer ------------------------------------------------------------------------
{
  const mac = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 0 };
  const ipad = { ...mac, maxTouchPoints: 5 };
  const win = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0', platform: 'Win32' };
  const phone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', platform: 'iPhone' };
  ok(P.platformOf(mac) === 'mac' && P.platformOf(win) === 'pc', 'a Mac asks for the Mac build and Windows for the PC build');
  ok(P.platformOf(ipad) === '' && P.platformOf(phone) === '' && P.platformOf({ userAgent: 'Linux; Android 14' }) === '', 'a phone, an iPad (which says Mac) or Android gets no build of its own');
  ok(P.deviceWords(mac) === 'Mac · Safari' && P.deviceWords(win) === 'Windows · Edge' && P.deviceWords(ipad) === 'iPad · Safari', 'the device is said plainly, without versions');
}

// ---- the ask ---------------------------------------------------------------------------------
{
  const w = P.askWrite('R', { email: ' Ann@Example.com ', name: 'Ann', platform: 'pc', device: 'Windows · Edge', site: 'dev' });
  ok(w.update.name === 'R/previewlist/ann@example.com' && w.currentDocument.exists === false, 'the ask is the player\'s own row, by address, made new only');
  ok(JSON.stringify(Object.keys(w.update.fields).sort()) === JSON.stringify(['device', 'email', 'name', 'platform', 'site']) && w.updateTransforms[0].fieldPath === 'at', 'with only the fields the rules take, and the server\'s time');
  ok(P.askWrite('R', { email: 'a@b.co', platform: 'linux' }).update.fields.platform.stringValue === 'both' && P.askWrite('R', { email: 'a@b.co', site: 'x' }).update.fields.site.stringValue === 'live', 'an unknown platform asks for both; an unknown site is live');
  ok(P.askWrite('R', { email: 'a@b.co', name: 'x'.repeat(300) }).update.fields.name.stringValue.length === 80, 'the name is held to the rules\' 80');
}

// ---- letting someone in, against a fake Firestore -------------------------------------------
{
  const commits = [];
  const fetchFn = async (url, init = {}) => {
    if (init.method === 'POST' && url.endsWith(':commit')) { commits.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({}) }; }
    if (/access\/ann%40example\.com$/.test(url) || /access\/ann@example\.com$/.test(url)) return { ok: true, status: 200, json: async () => ({ fields: { rights: { arrayValue: { values: [{ stringValue: 'cloud' }] } }, note: { stringValue: 'tester' } } }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const account = { uid: 'u1', email: 'admin@example.com', method: 'google', idToken: async () => 't' };
  const out = await P.letInPreview({ projectId: 'p', account, fetchFn, email: 'Ann@example.com' });
  const writes = commits[0]?.writes || [];
  const grant = writes.find((x) => x.update?.name?.endsWith('/access/ann@example.com'));
  ok(out.ok && grant && JSON.stringify(grant.update.fields.rights.arrayValue.values.map((v) => v.stringValue)) === '["cloud","preview"]', 'Let in keeps their cloud play and adds the preview');
  ok(grant.update.fields.note.stringValue === 'tester' && writes.some((x) => x.delete?.endsWith('/previewlist/ann@example.com')), 'keeps their note, and the ask goes in the same commit');
  const noMail = await P.letInPreview({ projectId: 'p', account, fetchFn, email: 'not an address' });
  ok(!noMail.ok && commits.length === 1, 'a bad address is refused before anything is written');
  const asked = await P.askPreview({ projectId: 'p', account: { ...account, method: 'email' }, fetchFn });
  ok(!asked.ok && asked.why === 'sign in', 'an email-only sign-in (no verified address) cannot ask');
}

// ---- builds and counts -----------------------------------------------------------------------
{
  const builds = [
    { id: 'm1', platform: 'mac', version: '0.1.1', at: '2026-12-01T10:00:00Z', bytes: 1.5e9 },
    { id: 'm2', platform: 'mac', version: '0.1.2', at: '2026-12-02T10:00:00Z', bytes: 1.6e9, signed: true },
    { id: 'm3', platform: 'mac', version: '0.1.3', at: '2026-12-03T10:00:00Z', withdrawn: true },
    { id: 'x', platform: 'linux', at: '2026-12-04T00:00:00Z' },
  ];
  const latest = P.latestBuilds(builds);
  ok(latest.mac.id === 'm2' && latest.pc === null, 'the newest build that is not withdrawn, per platform; none for PC yet');
  ok(P.sizeWords(1.6e9) === '1.5 GB' && P.sizeWords(7e8) === '668 MB' && P.sizeWords(0) === '', 'sizes in MB and GB');
  ok(P.buildWords(latest.mac) === 'Version 0.1.2 · 1.5 GB' && P.buildWords(null) === 'Not published yet' && /unsigned/.test(P.buildWords(P.cleanBuild(builds[0]))), 'a button says the version and size, and when a build is not signed');
  const years = P.yearBuilds([...builds, { id: 'm4', platform: 'mac', version: '0.3.0', year: '1835', at: '2026-12-05T10:00:00Z' }, { id: 'm5', platform: 'mac', version: '0.2.9', year: '1835', at: '2026-12-04T10:00:00Z' }]);
  ok(years.mac.map((b) => `${b.year} ${b.id}`).join() === '1835 m4,1904 m2' && years.pc.length === 0, 'one download a year, its newest build: a new year does not hide 1904, whose first builds name no year');
  const rows = [{ build: 'm1', at: '2026-12-01T00:00:00Z' }, { build: 'm2', at: '2026-12-02T00:00:00Z' }, { build: 'm2', at: '2026-11-01T00:00:00Z' }];
  ok(JSON.stringify(P.downloadsByBuild(rows)) === '{"m1":1,"m2":2}', 'downloads counted by build');
  const weeks = P.downloadsByWeek(rows, Date.parse('2026-12-03T00:00:00Z'), 8);
  ok(weeks.length === 8 && weeks.reduce((a, [, c]) => a + c, 0) === 3 && weeks[7][1] === 2, 'and by week, the last eight');
  const demo = P.demoPreview();
  ok(demo.builds.length && demo.asks.length && demo.downloads.length, '?demo has builds, asks and downloads');
}

// ---- the download function's decisions ----------------------------------------------------
{
  const build = { id: 'mac-0.1.2', platform: 'mac', version: '0.1.2', file: 'mac/0.1.2/4D-Chicago-preview-0.1.2-Mac.zip', at: '2026-12-02' };
  const older = { ...build, id: 'mac-0.1.1', version: '0.1.1', file: 'mac/0.1.1/a.zip', at: '2026-12-01' };
  const bad = { ...build, id: 'evil', file: '../secrets.json', at: '2026-12-09' };
  ok(plan.pickBuild([older, build, bad], { platform: 'mac' }).id === 'mac-0.1.2', 'a platform asks for its newest build, never a file outside the build names');
  ok(plan.pickBuild([older, build], { build: 'mac-0.1.1' }).id === 'mac-0.1.1' && plan.pickBuild([build], { build: '../x' }) === null && plan.pickBuild([build], { platform: 'pc' }) === null, 'or names one; a strange id or a platform with no build gets none');
  ok(plan.pickBuild([{ ...build, withdrawn: true }], { platform: 'mac' }) === null, 'a withdrawn build is never handed out');
  const base = { email: 'ann@example.com', access: { rights: ['preview'] }, build };
  ok(plan.decide(base).ok, 'the preview right gets a link');
  ok(plan.decide({ ...base, access: { rights: ['admin'] } }).ok && plan.decide({ ...base, access: null, owner: true }).ok, 'so do an admin and the owner');
  ok(plan.decide({ ...base, access: { rights: ['cloud'] } }).why === 'no preview' && plan.decide({ ...base, access: null }).status === 403, 'cloud play alone, or no rights, does not');
  ok(plan.decide({ ...base, email: '' }).why === 'sign in', 'an unverified or anonymous sign-in is asked to sign in');
  ok(plan.decide({ ...base, block: { until: null } }).why === 'blocked' && plan.decide({ ...base, block: { until: { toMillis: () => Date.now() - 1000 } } }).ok, 'a standing block refuses; an ended one does not');
  ok(plan.decide({ ...base, today: plan.DAILY_LINKS }).status === 429 && plan.decide({ ...base, today: plan.DAILY_LINKS - 1 }).ok, 'ten links a day, then no more');
  ok(plan.decide({ ...base, build: null }).why === 'no build', 'no build, no link');
  ok(plan.saveName(build) === '4D-Chicago-preview-0.1.2-Mac.zip' && plan.saveName({ platform: 'pc', version: '1/2' }) === '4D-Chicago-preview-12-PC.zip', 'the saved file\'s name');
  const row = plan.downloadRow({ uid: 'u', email: 'ann@example.com', build, site: 'dev' });
  ok(JSON.stringify(Object.keys(row).sort()) === '["build","email","platform","site","uid","version"]' && row.site === 'dev', 'one downloads row per link, with who and which build');
  ok(plan.LINK_SECONDS === 3600 && plan.PREVIEW_BUCKET === 'chicago-4d-preview', 'an hour-long link, from the private bucket');
  ok(plan.ORIGINS.some((r) => r.test('https://chicago.polecat.live')) && plan.ORIGINS.some((r) => r.test('https://dev.chicago.polecat.live')) && !plan.ORIGINS.some((r) => r.test('https://evil.example')), 'only the site\'s own pages may ask');
}

// ---- rules, erasing, docs ------------------------------------------------------------------
{
  const doc = read('docs/SIGN-IN.md');
  ok(RIGHTS.includes('preview') && RIGHT_WORD.preview === 'Mac and PC preview', 'the fifth right');
  ok(/match \/previewlist\/\{email\} \{[\s\S]*?hasOnly\(\['email', 'name', 'platform', 'device', 'site', 'at'\]\)[\s\S]*?platform in \['mac', 'pc', 'both'\]/.test(doc), 'the rules take a player\'s own ask with its fields');
  ok(/match \/builds\/\{id\} \{\s*allow get, list: if hasRight\('preview'\) \|\| isStaff\(\);\s*\}/.test(doc), 'builds are read by people with the preview and staff, and written by no page');
  ok(/match \/downloads\/\{id\} \{\s*allow get, list: if isStaff\(\);\s*\}/.test(doc), 'downloads are read by staff, and written by no page');
  ok(ERASE.emailDocs.includes('previewlist') && ERASE.emailRows.includes('downloads'), 'erasing a person takes their ask and their downloads');
  ok(read('docs/STUDENT-DATA.md').includes('| `previewlist/<email>` |') && read('docs/STUDENT-DATA.md').includes('| `downloads/<id>` |'), 'docs/STUDENT-DATA.md lists what is kept');
}

// ---- the pages ---------------------------------------------------------------------------
{
  const consoleJs = read('renderers/web/js/console.js');
  ok(/import downloads from '\.\/console-downloads\.js'/.test(consoleJs) && /const PHASES = \[[^\]]*downloads\]/.test(consoleJs), 'the console has its Downloads page');
  const dl = read('renderers/web/js/console-downloads.js');
  ok(/confirmDialog\(\{ title: `Let \$\{a\.email\} in to the preview\?`/.test(dl) && /confirmDialog\(\{ title: `Remove \$\{a\.email\} from the preview waitlist\?`/.test(dl), 'Let in and Remove each ask first');
  ok(/audit\('let-in', a\.email, RIGHT_WORD\.preview\)/.test(dl) && /audit\('waitlist-remove', a\.email, 'preview waitlist'\)/.test(dl), 'and are written to the audit log');
  const html = read('renderers/web/portal/index.html');
  ok(['preview-ask', 'preview-mac', 'preview-pc', 'preview-note'].every((id) => html.includes(`id="${id}"`)), 'the launch page has the preview strip: ask, Mac, PC and a note');
  ok(/id="early-access"/.test(html) && /<b>Join the cloud waitlist<\/b>/.test(html) && /<b>Join the preview waitlist<\/b>/.test(html), 'both waitlists sit in one Early access strip, in the same words');
  const home = fs.readFileSync(path.join(ROOT, '../../site/index.html'), 'utf8');
  ok((home.match(/href="4d\/#early-access"/g) || []).length === 2 && /Join the cloud waitlist/.test(home) && /Join the preview waitlist/.test(home), 'the public site\'s home page offers both, in the launch page\'s words, and sends them there');
  ok(/launch\.js/.test('launch.js') && /\['#early-access', '#preview', '#cloud'\]\.includes\(location\.hash\)/.test(read('renderers/web/portal/launch.js')), 'and the launch page opens on the strip');
  const launch = read('renderers/web/portal/launch.js');
  ok(/state\.rights\.includes\('preview'\) \|\| state\.rights\.includes\('admin'\)/.test(launch) && /location\.assign\(r\.url\)/.test(launch), 'Download shows for the preview or an admin, and follows the function\'s link');
  ok(!/storage\.googleapis\.com/.test(launch) && !/chicago-4d-preview/.test(launch), 'the page never holds a file\'s address');
  ok(/preview: \{ function: 'https:\/\/us-central1-chicago-61643\.cloudfunctions\.net\/chicagoDownload' \}/.test(read('renderers/web/js/sign-in-config.js')), 'the download function is configured');
  const fn = read('firebase/functions/index.js');
  ok(/export \{ chicagoDownload \} from '\.\/preview\.js'/.test(fn) && /chicagoPreviewAsk = previewAsk\(/.test(fn), 'the functions export the download link and the ask\'s email');
}

// ---- email ----------------------------------------------------------------------------------
{
  const m = previewAskEmail({ entry: { email: 'ann@example.com', name: 'Ann Lee', platform: 'pc', device: 'Windows · Edge', site: 'live' }, link: 'https://chicago.polecat.live/4d/walk/visitors.html' });
  ok(/Ann Lee asked for the PC preview/.test(m.subject) && m.replyTo === 'ann@example.com', 'the inbox hears who asked and for which, and a reply goes to them');
  const inv = inviteEmail({ to: 'ann@example.com', inviter: { name: 'Kevin' }, rights: ['preview'], link: 'https://chicago.polecat.live/4d/' });
  ok(/preview for Mac and PC/.test(inv.subject) && /Download under Mac and PC preview/.test(inv.html), 'the preview alone gets its own invitation');
  ok(/cloud play/.test(inviteEmail({ to: 'a@b.co', rights: ['cloud', 'preview'], link: 'x' }).subject), 'with cloud play too, the cloud play invitation leads');
}

// ---- publishing -------------------------------------------------------------------------
{
  const b = pub.buildFields({ platform: 'mac', version: '0.1.0', sha: 'a'.repeat(50), bytes: 1.6e9, sha256: 'f'.repeat(64), notes: 'x' });
  ok(b.file.stringValue === 'mac/0.1.0/4D-Chicago-preview-0.1.0-Mac.zip' && plan.FILE_RE.test(b.file.stringValue), 'a published file is named as the download function accepts');
  ok(b.sha.stringValue.length === 40 && b.withdrawn.booleanValue === false && b.signed.booleanValue === false, 'the row records the commit, unsigned until signed');
  ok(pub.buildId('pc', '0.2.0') === 'pc-0.2.0' && plan.pickBuild([{ ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Object.values(v)[0]])), id: 'mac-0.1.0', at: '2026-12-01' }], { build: 'mac-0.1.0' }), 'and the function finds it by its id');
  ok(b.year.stringValue === '1904' && !pub.parseArgs(['--platform', 'mac', '--version', '0.1.0', '--app', 'a.app']).ok, 'a build says its year');
  ok(!pub.parseArgs(['--platform', 'mac', '--version', '1', '--app', 'x.app']).ok && !pub.parseArgs(['--platform', 'mac', '--version', '0.1.0', '--app', 'x.zip']).ok && pub.parseArgs(['--platform', 'pc', '--version', '0.1.0', '--year', '1904', '--app', 'Win64']).ok, 'the arguments are checked: a version, and a Mac build is a .app');
  const tested = ['--year', '1904', '--platform', 'mac', '--version', '0.2.0', '--zip', 'a.zip'], sum = 'a'.repeat(64);
  ok(pub.parseArgs([...tested, '--zip-sha256', sum]).ok && !pub.parseArgs(tested).ok && !pub.parseArgs([...tested, '--zip-sha256', sum, '--app', 'a.app']).ok, 'a tested ZIP goes as it is, only with its checksum, and never beside --app');
  ok(pub.parseArgs(['--withdraw', 'mac-0.1.0']).ok && !pub.parseArgs(['--withdraw', '../x']).ok && pub.parseArgs(['--platform', 'mac', '--version', '0.1.0', '--year', '1904', '--app', 'a.app']).a.apply === false, 'withdrawing names a build id, and nothing changes without --apply');
}

console.log(`test_preview: ${n} checks passed`);
