/**
 * test_mail.mjs — T-3850, 4D Chicago's own email (docs/SIGN-IN.md § Email).
 *
 * In the gate, without a network, Firebase or Resend. It holds:
 *   - every email's words, addresses and links (firebase/functions/mail.js): from the project's
 *     own sending address, reply-to the person it is about, escaped, a button to the right page;
 *   - the function's triggers name only collections the rules know, and nothing it sends goes
 *     through FormSubmit;
 *   - the one switch: SIGN_IN.mail.function and site/js/contact.js's MAIL_FUNCTION agree; the
 *     contact page's no-script fallback is a mailto, never FormSubmit; and with the switch on, a
 *     bug report asks nothing of FormSubmit (the stored report is the email);
 *   - an invitation: its write is exactly the invites rule's fields, rides in the same commit as
 *     the grant, and the Admin sheet's words for what the function did;
 *   - the sign-in gate's side: an invitation link's address and the fields taken out after it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FROM, INBOX, SITES, pageUrl, inviteEmail, waitlistEmail, messageEmail, bugEmail, resendBody, oneLine } from '../firebase/functions/mail.js';
import { SIGN_IN } from '../renderers/web/js/sign-in-config.js';
import { inviteWrite, inviteId, INVITE_ID_RE, grant, letIn, inviteStatus } from '../renderers/web/js/launch-rights.js';
import { invitedEmail, withoutLinkFields, LINK_FIELDS } from '../renderers/web/js/sign-in.js';
import { createBugReports, MAIL_TO } from '../renderers/web/js/bug-report.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// ---- the words ------------------------------------------------------------------------------
assert.equal(FROM, '4D Chicago <noreply@mail.chicago.polecat.live>', 'one sending address, the project\'s own');
assert.equal(INBOX, MAIL_TO, 'the project\'s inbox is the one the bug reports have always named');
assert.equal(pageUrl('live'), 'https://chicago.polecat.live/4d/');
assert.equal(pageUrl('dev'), 'https://dev.chicago.polecat.live/4d/dev/');
assert.equal(pageUrl('anything'), SITES.live, 'an unknown site opens the live page');
assert.equal(pageUrl('dev', 'visitors'), 'https://dev.chicago.polecat.live/4d/dev/walk/visitors.html');
assert.equal(oneLine('a\nb\t  c'), 'a b c');

{
  const m = inviteEmail({ to: 'ann@school.org', inviter: { name: 'Kevin Haas', email: 'kh@example.org' }, rights: ['cloud'], link: 'https://x.test/link?a=1&b=2' });
  assert.equal(m.subject, 'Kevin Haas gave you cloud play on 4D Chicago');
  assert.equal(m.replyTo, 'kh@example.org', 'a reply goes to the admin who invited them');
  assert.ok(m.html.includes('href="https://x.test/link?a=1&amp;b=2"'), 'the link is escaped into the button');
  assert.ok(m.text.includes('https://x.test/link?a=1&b=2'), 'and written out in the plain text');
  assert.ok(m.text.includes('ann@school.org'), 'the foot names the address to sign in with');
  assert.ok(!/password to remember|FormSubmit|Firebase|Resend/i.test(m.text), 'no machinery in the words');
  assert.ok(m.html.includes('<meta charset="utf-8">'), 'the page says its own encoding, so a dot or dash never comes out garbled');
  const a = inviteEmail({ to: 'ben@school.org', inviter: { email: 'kh@example.org' }, rights: ['cloud', 'admin'], link: 'https://x.test/' });
  assert.equal(a.subject, 'kh@example.org made you an admin of 4D Chicago');
  assert.equal(inviteEmail({ to: 'c@d.ef', link: 'https://x.test/' }).subject, 'The 4D Chicago team gave you cloud play on 4D Chicago');
  assert.ok(!('replyTo' in inviteEmail({ to: 'c@d.ef', link: 'https://x.test/' })), 'no reply-to without an inviter address');
}
{
  const m = waitlistEmail({ entry: { email: 'eve@school.org', name: 'Eve Park', year: '1904', check: 'Playable at Light detail' }, link: pageUrl('live') });
  assert.equal(m.to, INBOX);
  assert.equal(m.subject, 'Eve Park asked for cloud play');
  assert.equal(m.replyTo, 'eve@school.org');
  assert.ok(m.text.includes('Year: 1904') && m.text.includes('System check: Playable at Light detail'));
  assert.ok(m.text.includes('Reply to this email to write to Eve.'));
}
{
  const m = messageEmail({ message: { name: 'Pat <script>', email: 'pat@archive.org', topic: 'A correction', message: 'Line one\nLine two & <b>three</b>', page: '/contact/' }, link: pageUrl('live', 'visitors') });
  assert.equal(m.to, INBOX);
  assert.equal(m.subject, '4D Chicago — A correction — from Pat <script>');
  assert.equal(m.replyTo, 'pat@archive.org', 'a reply goes to the writer');
  assert.ok(!m.html.includes('<script>') && m.html.includes('Pat &lt;script&gt;'), 'their words are escaped');
  assert.ok(m.html.includes('Line one\nLine two &amp; &lt;b&gt;three&lt;/b&gt;') && m.html.includes('white-space:pre-wrap'), 'and keep their lines');
  assert.ok(!('replyTo' in messageEmail({ message: { name: 'x', email: 'not an address' } })), 'no reply-to to a non-address');
}
{
  const m = bugEmail({ report: { kind: 'crash', site: 'dev', year: '1904', email: '', device: 'phone · iPhone · Safari 18' }, link: `${pageUrl('dev', 'visitors')}?bug=ID1` });
  assert.equal(m.subject, '4D Chicago [dev] — Crash — 1904 — not signed in');
  assert.ok(m.html.includes('?bug=ID1') && m.text.includes('Device: phone · iPhone · Safari 18'));
  { const lost = bugEmail({ report: { kind: 'machine', site: 'live', year: '1904', email: 'b@example.com', comment: 'went early' }, link: 'https://x.test/' }); assert.match(lost.subject, /Cloud machine lost — 1904 — b@example\.com/, 'a lost cloud machine is named in the subject'); }
  const b = bugEmail({ report: { kind: 'bug', site: 'live', year: '1835', email: 'v@example.com', comment: 'the door sticks' }, link: 'https://x.test/' });
  assert.equal(b.subject, '4D Chicago — Bug report — 1835 — v@example.com');
  assert.equal(b.replyTo, 'v@example.com');
  assert.ok(b.text.includes('the door sticks'));
}
{
  const body = resendBody({ to: 'a@b.co', subject: 's', text: 't', html: 'h', replyTo: 'r@b.co' });
  assert.deepEqual(body, { from: FROM, to: ['a@b.co'], subject: 's', text: 't', html: 'h', reply_to: 'r@b.co' });
  assert.ok(!('reply_to' in resendBody({ to: ['a@b.co'], subject: 's', text: 't', html: 'h' })));
}

// ---- the function: its triggers, and no FormSubmit anywhere it sends ------------------------
const fn = read('../firebase/functions/index.js');
const doc = read('../docs/SIGN-IN.md');
const ruleCollections = new Set([...doc.matchAll(/match \/([a-z]+)\/\{/g)].map((m) => m[1]));
const triggers = [...fn.matchAll(/document: '([a-z]+)\/\{[a-z]+\}'/g)].map((m) => m[1]);
assert.deepEqual(triggers.sort(), ['access', 'bugs', 'invites', 'messages', 'waitlist'], 'one trigger per collection that sends (and access, which forgets)');
for (const c of triggers) assert.ok(ruleCollections.has(c), `the rules know ${c}`);
assert.ok(!/formsubmit\.co/i.test(fn + read('../firebase/functions/mail.js')), 'the function never asks FormSubmit');
assert.ok(/defineSecret\('RESEND_API_KEY'\)/.test(fn) && !/re_[A-Za-z0-9]{8,}/.test(fn), 'the key is a secret, never in the source');
const fb = JSON.parse(read('../firebase/firebase.json'));
assert.deepEqual(fb.functions.map((f) => f.codebase), ['chicago'], 'its own codebase, so a deploy never touches another app\'s functions');
assert.ok(!('firestore' in fb), 'the rules publish from docs/SIGN-IN.md (they carry the owner\'s address), never from here');
assert.ok(!/@(?!example)[a-z0-9-]+\.[a-z]/i.test(fn.replace(/noreply@mail\.chicago\.polecat\.live/g, '')), 'no address in the function');

// ---- the one switch -------------------------------------------------------------------------
const contactJs = read('../../../site/js/contact.js');
const contactHtml = read('../../../site/contact/index.html');
const switchHere = /var MAIL_FUNCTION = (true|false);/.exec(contactJs);
assert.ok(switchHere, 'site/js/contact.js carries MAIL_FUNCTION');
assert.equal(typeof SIGN_IN.mail?.function, 'boolean', 'SIGN_IN.mail.function is set');
assert.equal(switchHere[1] === 'true', SIGN_IN.mail.function, 'the contact page and the app agree on who sends the mail');
assert.ok(!/formsubmit/i.test(contactHtml), 'the contact page\'s own form (no script) never posts to FormSubmit');
assert.ok(/<form[^>]+action="mailto:kevin\.haas@polecat\.live/.test(contactHtml), 'without script it is a mailto');
assert.ok(/if \(MAIL_FUNCTION\) return stored;/.test(contactJs), 'with the function live, the contact page asks FormSubmit nothing');

// With the function on, a bug report is stored and nothing else is asked.
{
  const store = new Map();
  const win = {
    location: { hostname: 'chicago.polecat.live', origin: 'https://chicago.polecat.live', pathname: '/4d/1904/', search: '' },
    navigator: { userAgent: 'Mozilla/5.0 Chrome/131.0', webdriver: false, hardwareConcurrency: 8, maxTouchPoints: 0, platform: 'Win32' },
    screen: { width: 1920, height: 1080 }, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }), performance: {}, console: { error() {} }, addEventListener() {},
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
  };
  for (const on of [true, false]) {
    const config = { enabled: true, hosts: ['chicago.polecat.live'], firebase: { apiKey: 'k', projectId: 'p' }, mail: { function: on } };
    const r = createBugReports({ config, year: '1904', win, store: win.localStorage, hookConsole: false });
    const asked = [];
    r.net.send = async () => true;
    r.net.mail = async (body) => { asked.push(body); return true; };
    r.signedIn({ uid: 'U1', email: 'v@example.com', idToken: async () => 'T' });
    const entry = await r.bug({ comment: 'stuck' });
    if (on) {
      assert.equal(asked.length, 0, 'mail function on: the page asks FormSubmit nothing');
      assert.equal(entry.mailed, 'function', 'the stored report is the email');
    } else {
      assert.equal(asked.length, 1, 'mail function off: FormSubmit as before');
    }
  }
}

// ---- invitations ----------------------------------------------------------------------------
const R = 'projects/p/databases/(default)/documents';
{
  const id = inviteId();
  assert.ok(INVITE_ID_RE.test(id));
  const w = inviteWrite(R, { id, email: 'Ann@School.org', by: 'o@x.org', site: 'dev' });
  // The invites block alone (console phase 2 puts its own blocks between it and launch/{doc}).
  const rule = doc.slice(doc.indexOf('match /invites/{id}'), doc.indexOf('\n    }\n', doc.indexOf('match /invites/{id}')));
  const listed = /hasOnly\(\[([^\]]*)\]\)/.exec(rule)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1)).sort();
  assert.deepEqual([...Object.keys(w.update.fields), ...w.updateTransforms.map((t) => t.fieldPath)].sort(), listed, 'an invitation sends exactly its rule\'s fields');
  assert.equal(w.update.fields.email.stringValue, 'ann@school.org', 'by the address in lower case, as access/<email> is named');
  assert.equal(w.update.fields.site.stringValue, 'dev');
  assert.equal(inviteWrite(R, { id, email: 'a@b.co', site: 'local' }).update.fields.site.stringValue, 'live', 'only live or dev, as the rule allows');
  assert.deepEqual(w.currentDocument, { exists: false }, 'a new row, so the function\'s create trigger fires once');
  assert.ok(/allow get: if isAdmin\(\);/.test(rule) && /request\.resource\.data\.by == myEmail\(\)/.test(rule), 'only an admin, as themself');
  assert.ok(/getAfter\(\/databases\/\$\(database\)\/documents\/access\/\$\(request\.resource\.data\.email\)\)\.data\.rights\.size\(\) > 0/.test(rule),
    'and only for an address that has rights once the commit lands');
  assert.ok(!/allow (update|delete|list)/.test(rule), 'nobody changes, deletes or lists them from a page');
}
{
  // One commit carries the grant and its invitation; the sheet reads the function's mark back.
  const commits = [];
  const marks = new Map();
  const fetchFn = async (url, init = {}) => {
    if (url.endsWith(':commit')) { commits.push(JSON.parse(init.body).writes); return { ok: true, status: 200, json: async () => ({}) }; }
    const id = decodeURIComponent(url.split('/invites/')[1] || '');
    if (id) { const m = marks.get(id) || {}; return { ok: true, status: 200, json: async () => ({ fields: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { stringValue: v }])) }) }; }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const account = { email: 'Owner@Example.org', idToken: async () => 'T' };
  const g = await grant({ projectId: 'p', account, fetchFn, email: 'ann@school.org', rights: ['cloud'], invite: { site: 'live' } });
  assert.ok(g.ok && INVITE_ID_RE.test(g.invite));
  assert.deepEqual(commits[0].map((w) => w.update.name.split('/documents/')[1]), ['access/ann@school.org', `invites/${g.invite}`], 'grant and invitation in one commit');
  assert.equal(commits[0][1].update.fields.by.stringValue, 'owner@example.org');
  const plainGrant = await grant({ projectId: 'p', account, fetchFn, email: 'ben@school.org', rights: ['cloud'] });
  assert.ok(plainGrant.ok && !('invite' in plainGrant) && commits[1].length === 1, 'no box ticked, no invitation');
  await grant({ projectId: 'p', account, fetchFn, email: 'ben@school.org', rights: [], invite: { site: 'live' } });
  assert.ok(commits[2].length === 1 && 'delete' in commits[2][0], 'taking rights away never sends an invitation');
  const l = await letIn({ projectId: 'p', account, fetchFn, email: 'eve@school.org', invite: { site: 'dev' } });
  assert.deepEqual(commits[3].map((w) => (w.update?.name ?? w.delete).split('/documents/')[1]), ['access/eve@school.org', 'waitlist/eve@school.org', `invites/${l.invite}`]);
  const nowait = { wait: async () => {} };
  marks.set(g.invite, { status: 'sent' });
  assert.deepEqual(await inviteStatus({ projectId: 'p', account, fetchFn, id: g.invite, ...nowait }), { ok: true, status: 'sent', error: '' });
  marks.set(l.invite, { status: 'failed', error: 'Resend 403: domain not verified' });
  assert.equal((await inviteStatus({ projectId: 'p', account, fetchFn, id: l.invite, ...nowait })).error, 'Resend 403: domain not verified');
  assert.equal((await inviteStatus({ projectId: 'p', account, fetchFn, id: inviteId(), tries: 2, ...nowait })).status, 'waiting');
  assert.equal((await inviteStatus({ projectId: 'p', account, fetchFn, id: '../x' })).why, 'no invitation');
}
{
  // The Admin sheet's words (portal/launch-access.js is a browser module; its words are read as text).
  const sheet = read('../renderers/web/portal/launch-access.js');
  for (const words of ['Invitation sent.', 'The invitation did not go', 'The invitation is on its way.', 'Email them an invitation'])
    assert.ok(sheet.includes(words), `the sheet says "${words}"`);
  assert.ok(/const mailOn = !!config\?\.mail\?\.function;/.test(sheet), 'the box shows only with the mail function live');
}

// ---- the sign-in gate's side ----------------------------------------------------------------
assert.equal(invitedEmail('?invited=Ann%40School.org&mode=signIn'), 'ann@school.org');
assert.equal(invitedEmail('?invited=nobody'), '');
assert.equal(invitedEmail(''), '');
assert.deepEqual([...LINK_FIELDS].sort(), ['apiKey', 'continueUrl', 'invited', 'lang', 'mode', 'oobCode', 'tenantId']);
assert.equal(withoutLinkFields('https://chicago.polecat.live/4d/?invited=a%40b.co&apiKey=K&oobCode=C&mode=signIn&lang=en&year=1904#top'), '/4d/?year=1904#top',
  'the link\'s fields leave the address; the page\'s own stay');
assert.equal(withoutLinkFields('https://chicago.polecat.live/4d/'), '/4d/');
const gateSrc = read('../renderers/web/js/sign-in.js');
assert.ok(/sendEmailVerification/.test(gateSrc), 'a new password account is sent the confirmation email');
assert.equal((gateSrc.match(/await finishEmailLink\(fb, \{ loc, win, storage \}\);/g) || []).length, 2, 'the year gate and the launch page both finish an invitation link');

console.log('test_mail: ok');
