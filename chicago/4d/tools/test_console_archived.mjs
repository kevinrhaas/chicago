// Archive and unarchive in the console's lists (owner, 2026-12-11: "as we review and resolve
// crashes … archive them", and messages and the other lists too; renderers/web/js/console-archived.js).
// Holds: a marker sends exactly its rule's fields under an id the rule accepts, holds no address,
// hides its row from the list's usual view and from Overview's counts, and Undo puts it back;
// a refused write changes nothing on the page; a big archive is cut into commits of 400.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

const A = await import('../renderers/web/js/console-archived.js');
const { ACTIONS } = await import('../renderers/web/js/control-store.js');

// ---- the rule ------------------------------------------------------------------------------------
const doc = read('docs/SIGN-IN.md');
const at = doc.indexOf('match /archived/{key}');
ok(at > 0, 'the rules hold archived/<key>');
const rule = doc.slice(at, doc.indexOf('\n    }\n', at));
const quoted = (s) => s.match(/'([^']+)'/g).map((q) => q.slice(1, -1));
const fields = quoted(/hasOnly\(\[([^\]]*)\]\)/.exec(rule)[1]).sort();
const lists = quoted(/data\.list in \[([^\]]*)\]/.exec(rule)[1]);
const keyRe = new RegExp(`^${/key\.matches\('([^']+)'\)/.exec(rule)[1]}$`);
const R = 'projects/p/databases/(default)/documents';
const [w] = A.archiveWrites(R, { list: 'bugs', ids: ['abc'], on: true, by: 'Owner@X.org' });
const sent = [...Object.keys(w.update.fields), ...w.updateTransforms.map((t) => t.fieldPath)].sort();
ok(JSON.stringify(sent) === JSON.stringify(fields) && JSON.stringify(fields) === JSON.stringify([...A.ARCHIVED_FIELDS].sort()), 'a marker sends exactly its rule\'s fields');
ok(w.update.fields.by.stringValue === 'owner@x.org', 'by is the signed-in address as the rule compares it (lower case)');
ok(w.updateTransforms[0].setToServerValue === 'REQUEST_TIME', 'at is the server\'s time');
ok(JSON.stringify(lists) === JSON.stringify(Object.keys(A.LISTS)), 'the rule accepts exactly the lists the console archives');
ok(/allow get, list: if isStaff\(\)/.test(rule) && /allow create, update: if \(isAdmin\(\) \|\| isSupport\(\)\)/.test(rule) && /allow delete: if isAdmin\(\) \|\| isSupport\(\)/.test(rule), 'staff read; admins and support archive and unarchive; a viewer changes nothing');
ok(ACTIONS.includes('archive') && ACTIONS.includes('unarchive'), 'archiving is an audit action');

// ---- the marker's id -----------------------------------------------------------------------------
for (const list of Object.keys(A.LISTS)) {
  for (const id of ['x', 'someone@example.com 2026-12-10T01:02:03Z', 'stream-d4', 'a/b', '']) {
    const key = A.markerKey(list, id);
    ok(keyRe.test(key) && key.split('-')[0] === list, `${list} "${id}" makes an id the rule accepts (${key})`);
    ok(!key.includes('@') && !key.includes('/'), `${list} "${id}": no address and no path in the id`);
  }
}
ok(A.hashId('a@b.co') === A.hashId('a@b.co') && A.hashId('a@b.co') !== A.hashId('a@b.cp'), 'the hash is stable and tells ids apart');
const many = new Set(Array.from({ length: 20000 }, (_, i) => A.hashId(`visitor${i}@example.com`)));
ok(many.size === 20000, 'twenty thousand addresses, twenty thousand ids');
assert.throws(() => A.markerKey('audit', 'x'), /Not an archivable list/); n++;
const [del] = A.archiveWrites(R, { list: 'messages', ids: ['m1'], on: false });
ok(del.delete === `${R}/archived/${A.markerKey('messages', 'm1')}`, 'unarchive deletes the marker');

// ---- hiding and counting -------------------------------------------------------------------------
const toasts = [];
let renders = 0;
const page = (demo, fetchFn) => {
  globalThis.fetch = fetchFn;
  return {
    DEMO: demo, token: async () => 'tok', render: () => { renders++; },
    S: { projectId: 'p', account: { email: 'o@x.org' }, why: {}, archived: new Map(), archView: {} },
    ui: { toast: (title, o = {}) => toasts.push({ title, ...o }), confirmDialog: async () => true },
  };
};
{
  const ctx = page(true);
  const bugs = [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }];
  ok(await A.setArchived(ctx, 'bugs', ['b2'], true), 'archive in ?demo');
  ok(A.isArchived(ctx.S, 'bugs', 'b2') && !A.isArchived(ctx.S, 'messages', 'b2'), 'a marker is for its own list only');
  ok(JSON.stringify(A.openOnly(ctx.S, 'bugs', bugs).map((b) => b.id)) === '["b1","b3"]', 'the open rows leave it out (Overview counts these)');
  const side = A.sideOf(ctx.S, 'inbox', bugs, (b) => A.isArchived(ctx.S, 'bugs', b.id));
  ok(side.open === 2 && side.archived === 1 && side.shown.length === 2, 'the usual view shows the open rows, and says how many are archived');
  ctx.S.archView.inbox = 'archived';
  ok(A.sideOf(ctx.S, 'inbox', bugs, (b) => A.isArchived(ctx.S, 'bugs', b.id)).shown[0].id === 'b2', 'Archived shows only the archived rows');
  const t = toasts.at(-1);
  ok(t.title === 'Archived one' && t.action?.label === 'Undo' && renders === 1, 'it says so, offers Undo and draws again');
  t.action.fn();
  await new Promise((r) => setTimeout(r, 0));
  ok(!A.isArchived(ctx.S, 'bugs', 'b2') && toasts.at(-1).title === 'Unarchived one' && !toasts.at(-1).action, 'Undo unarchives it, once');
  ok(await A.setArchived(ctx, 'bugs', ['b1'], false) && toasts.at(-1).title === 'Unarchived one', 'unarchiving an open row changes nothing') ;
  ok(A.openOnly({ archived: null }, 'bugs', bugs).length === 3, 'markers that could not be read hide nothing');
}
{
  const calls = [];
  const ctx = page(false, async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200, json: async () => ({}) }; });
  const ids = Array.from({ length: 450 }, (_, i) => `m${i}`);
  ok(await A.setArchivedMany(ctx, [['messages', ids.slice(0, 300)], ['bugs', ids.slice(300)]], true), 'archive all, two lists at once');
  ok(calls.length === 2 && calls[0].body.writes.length === 400 && calls[1].body.writes.length === 50 && calls.every((c) => c.url.endsWith(`${R}:commit`)), 'cut into commits of 400');
  ok(ctx.S.archived.size === 450 && toasts.at(-1).title === 'Archived 450' && /Messages and Reports/.test(toasts.at(-1).body), 'one toast for both lists');
}
{
  const ctx = page(false, async () => ({ ok: false, status: 403, json: async () => ({}) }));
  ok(!(await A.setArchived(ctx, 'people', ['u1'], true)) && ctx.S.archived.size === 0, 'a refused write changes nothing on the page');
  ok(toasts.at(-1).title === 'Not archived' && /admins and support/.test(toasts.at(-1).body), 'and says why');
}

// ---- the console uses it -------------------------------------------------------------------------
const con = read('renderers/web/js/console.js');
ok(!/overview\(S\)/.test(con) && (con.match(/overview\(openState\(\)\)/g) || []).length === 2, 'Overview and the rail badges count only what is not archived');
ok(/archiveButton\(ctx, 'bugs', b\.id\)/.test(con) && /archiveButton\(ctx, 'messages', m\.id\)/.test(con), 'every report and message has its Archive button');
ok(/viewSwitch\(ctx, 'inbox'/.test(con) && /viewSwitch\(ctx, 'people'/.test(con) && /viewSwitch\(ctx, 'sessions'/.test(con), 'the inbox, People and cloud sessions switch between Open and Archived');
ok(/archiveAllButton\(ctx, \[\['bugs'/.test(con), 'the inbox archives all it shows, asked first');
ok(/isArchived\(S, 'bugs', bug\)\) S\.archView\.inbox = 'archived'/.test(con), 'a report link opens an archived report where it is');
const dl = read('renderers/web/js/console-downloads.js');
ok(/archiveButton\(ctx, 'previewlist', askId\(a\)/.test(dl) && /viewSwitch\(ctx, 'previewlist'/.test(dl), 'the preview waitlist too');
ok(/\| `archived\/<list>-<hash>` \|/.test(read('docs/STUDENT-DATA.md')), 'docs/STUDENT-DATA.md lists the markers');

console.log(`test_console_archived: ${n} checks passed`);
