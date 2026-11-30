/**
 * Console phase 2, Control (owner, 2026-11-30: "Control: blocking, roles beyond cloud/admin,
 * delete a person's data everywhere, audit log of every admin action"). A phase module (see
 * js/console.js PHASES): one Control section with four tabs, a Control part in each person's
 * panel, and Needs-attention rows.
 *
 *   Blocked     block an address (a reason, an end date or none, and "also disable the account"),
 *               and lift a block. The sign-in gate and the cloud starter refuse a blocked address;
 *               a block that disables the account has Firebase disable it (firebase/functions/control.js).
 *   Delete data one person's data everywhere, the address typed again to confirm (the owner only;
 *               the function does the deleting and marks the request done or failed).
 *   Keep for    how many days bug reports and entries are kept (0 keeps them; the owner only).
 *   Audit log   every grant, block, delete, stop and resume: who, what, to whom, when. Read only.
 *
 * Roles (js/launch-rights.js RIGHTS): support reads people and reports and can block; a viewer
 * reads the console and changes nothing. The rules (docs/SIGN-IN.md) decide every read and write;
 * this page only says plainly when they refuse. Data: js/control-store.js. ?demo: invented rows.
 */
import {
  listBlocks, setBlock, removeBlock, listAudit, listErasures, startErasure, getRetention, setRetention,
  blockActive, expiringSoon, auditShown, cleanDays, untilFromDate, millisOf, emailId,
  ACTION_WORD, ACTIONS, REASON_MAX, RETENTION_MIN, RETENTION_MAX,
} from './control-store.js';
import { bindAudit, audit } from './console-audit.js';

const EMAIL_OK = (e) => /^[^\s@/]+@[^\s@/]+\.[^\s@/]{2,}$/.test(emailId(e)) && emailId(e).length <= 254;
const TABS = [['blocked', 'Blocked'], ['erase', 'Delete data'], ['keep', 'Keep for'], ['audit', 'Audit log']];
const REFUSED_BLOCK = 'The rules refused it: nobody blocks the owner or themself, and only the owner blocks an admin.';
const COUNT_WORD = { visitors: ['visitor row', 'visitor rows'], visits: ['entry', 'entries'], bugs: ['report', 'reports'], readers: ['reading age', 'reading ages'], people: ['own person', 'own people'], users: ['saved item', 'saved items'], classes: ['class row', 'class rows'], codes: ['class code', 'class codes'], access: ['rights row', 'rights rows'], waitlist: ['waitlist row', 'waitlist rows'], invites: ['invitation', 'invitations'], messages: ['message', 'messages'], accounts: ['sign-in account', 'sign-in accounts'] };
const countWords = (counts) => Object.entries(counts || {}).map(([k, n]) => `${n} ${(COUNT_WORD[k] || [k, k])[n === 1 ? 0 : 1]}`).join(', ');

const C = (ctx) => {
  if (!ctx.S.control) ctx.S.control = { tab: 'blocked', blocks: null, audit: null, erasures: null, retention: null, why: {}, auditAction: '', auditQ: '', draft: null };
  return ctx.S.control;
};
const net = (ctx) => ({ projectId: ctx.S.projectId, account: ctx.S.account });
const me = (ctx) => emailId(ctx.DEMO ? 'owner@example.com' : ctx.S.account?.email);
const whyOf = (r) => (r.why === 'refused' ? 'denied' : r.why);
const untilWords = (ctx, b) => (millisOf(b.until) ? ctx.data.when(b.until) : 'until lifted');
const blockOf = (ctx, email) => (C(ctx).blocks || []).find((b) => b.email === emailId(email) && blockActive(b));

// ---- actions (each asks first, then writes the audit log) --------------------------------------

async function doBlock(ctx, { email, reason, until, disable }) {
  const c = C(ctx);
  const who = emailId(email);
  if (!EMAIL_OK(who)) { ctx.ui.toast('That is not an email address', { kind: 'error' }); return false; }
  if (who === me(ctx)) { ctx.ui.toast('You cannot block yourself', { kind: 'error' }); return false; }
  const ends = until ? `until ${ctx.data.when(until)}` : 'until someone lifts it';
  const ok = await ctx.ui.confirmDialog({
    title: `Block ${who}?`,
    message: `They cannot enter 4D Chicago or start a cloud machine, ${ends}.${disable ? ' Their sign-in account is disabled too, which signs them out everywhere.' : ''} Their rights are not taken away; do that in People if you want to.`,
    okText: 'Block', danger: true,
  });
  if (!ok) return false;
  const row = { email: who, reason: String(reason || '').trim().slice(0, REASON_MAX), until: until || '', disable: !!disable, by: me(ctx), at: new Date().toISOString() };
  if (!ctx.DEMO) {
    const out = await setBlock({ ...net(ctx), ...row });
    if (!out.ok) { ctx.ui.toast('Not blocked', { kind: 'error', body: out.why === 'refused' ? REFUSED_BLOCK : out.why }); return false; }
  }
  c.blocks = [row, ...(c.blocks || []).filter((b) => b.email !== who)];
  ctx.ui.toast(`${who} is blocked`, { body: ctx.DEMO ? 'Sample data: nothing was written.' : disable ? 'Their account is disabled within a minute.' : '' });
  void audit('block', who, [row.reason, until ? `until ${until.slice(0, 10)}` : 'no end', disable ? 'account disabled' : ''].filter(Boolean).join(' · '));
  return true;
}
async function doUnblock(ctx, email) {
  const c = C(ctx);
  const b = (c.blocks || []).find((x) => x.email === emailId(email));
  const ok = await ctx.ui.confirmDialog({
    title: `Lift the block on ${email}?`,
    message: `They can sign in and enter again${b?.disable ? ', and their sign-in account is switched back on' : ''}.`,
    okText: 'Lift the block', danger: true,
  });
  if (!ok) return false;
  if (!ctx.DEMO) {
    const out = await removeBlock({ ...net(ctx), email });
    if (!out.ok) { ctx.ui.toast('Not lifted', { kind: 'error', body: out.why === 'refused' ? 'The rules refused it: only the owner lifts a block on an admin.' : out.why }); return false; }
  }
  c.blocks = (c.blocks || []).filter((x) => x.email !== emailId(email));
  ctx.ui.toast(`${email} is not blocked now`, { body: ctx.DEMO ? 'Sample data: nothing was written.' : '' });
  void audit('unblock', emailId(email), b?.reason || '');
  return true;
}
async function doErase(ctx, { email, uid = '', deleteAccount = false }) {
  const c = C(ctx);
  const who = emailId(email);
  const ok = await ctx.ui.confirmDialog({
    title: `Delete everything kept on ${who}?`,
    message: `Their visits, reports, saved work, classes, rights, waitlist row, invitations and messages are deleted from every list${deleteAccount ? ', and their sign-in account too' : ''}. This cannot be undone. A block on them stays, and the audit log keeps a line saying this was done.`,
    okText: 'Delete their data', danger: true,
  });
  if (!ok) return false;
  const row = { id: `x${Date.now()}`, email: who, uid, account: !!deleteAccount, by: me(ctx), at: new Date().toISOString(), status: 'waiting', counts: {}, error: '' };
  if (ctx.DEMO) Object.assign(row, { status: 'done', counts: { visitors: 1, visits: 14, bugs: 2, access: 1 }, doneAt: row.at });
  else {
    const out = await startErasure({ ...net(ctx), email: who, uid, deleteAccount });
    if (!out.ok) { ctx.ui.toast('Not deleted', { kind: 'error', body: out.why === 'refused' ? 'Only the owner deletes a person’s data.' : out.why }); return false; }
    row.id = out.id;
  }
  c.erasures = [row, ...(c.erasures || [])];
  ctx.ui.toast(ctx.DEMO ? 'Deleted (sample data)' : 'Deleting', { body: ctx.DEMO ? 'Nothing was written.' : 'The server deletes it now; this list says when it is done.' });
  void audit('erase', who, deleteAccount ? 'with the sign-in account' : '');
  if (!ctx.DEMO) setTimeout(() => void reloadErasures(ctx), 6000);
  return true;
}
async function reloadErasures(ctx) {
  const r = await listErasures(net(ctx));
  if (r.ok) { C(ctx).erasures = r.rows; ctx.render(); }
}

// ---- the forms ---------------------------------------------------------------------------------

function blockFields(ctx, { email = '', fixed = false } = {}) {
  const { el } = ctx.ui;
  const { h } = ctx.kit;
  const addr = el('input', { class: 'input', type: 'email', placeholder: 'name@example.com', autocomplete: 'off', 'aria-label': 'Address to block', value: email || null, readonly: fixed ? '' : null });
  const reason = el('input', { class: 'input', type: 'text', maxlength: String(REASON_MAX), placeholder: 'For example: spam reports (they can read it too)', 'aria-label': 'Reason' });
  const until = el('input', { class: 'input', type: 'date', 'aria-label': 'Ends on (optional)', min: new Date().toISOString().slice(0, 10) });
  const disable = el('input', { type: 'checkbox' });
  const msg = el('p', { class: 'note', role: 'status' });
  const node = el('div', { class: 'ctl-form' }, [
    fixed ? null : el('label', { class: 'ctl-field' }, [h('span', null, 'Address'), addr]),
    el('label', { class: 'ctl-field' }, [h('span', null, 'Reason'), reason]),
    el('label', { class: 'ctl-field' }, [h('span', null, 'Ends on (leave empty: until lifted)'), until]),
    el('label', { class: 'check' }, [disable, document.createTextNode(' Also disable their sign-in account')]),
    msg,
  ].filter(Boolean));
  const read = () => ({ email: addr.value, reason: reason.value, until: untilFromDate(until.value), disable: disable.checked });
  return { node, addr, msg, read };
}

function eraseFields(ctx, { email = '', uid = '' } = {}) {
  const { el } = ctx.ui;
  const { h } = ctx.kit;
  const addr = el('input', { class: 'input', type: 'email', placeholder: 'name@example.com', autocomplete: 'off', 'aria-label': 'Their address', value: email || null });
  const again = el('input', { class: 'input', type: 'email', placeholder: 'The same address again', autocomplete: 'off', 'aria-label': 'Type the address again' });
  const acct = el('input', { type: 'checkbox' });
  const msg = el('p', { class: 'note', role: 'status' });
  const node = el('div', { class: 'ctl-form' }, [
    el('label', { class: 'ctl-field' }, [h('span', null, 'Their address'), addr]),
    el('label', { class: 'ctl-field' }, [h('span', null, 'Type it again to confirm'), again]),
    el('label', { class: 'check' }, [acct, document.createTextNode(' Also delete their sign-in account')]),
    msg,
  ]);
  const matches = () => EMAIL_OK(addr.value) && emailId(addr.value) === emailId(again.value);
  const read = () => ({ email: addr.value, uid, deleteAccount: acct.checked });
  return { node, addr, again, msg, matches, read };
}

function openBlockModal(ctx, p, after) {
  const f = blockFields(ctx, { email: p.email, fixed: true });
  const go = ctx.kit.btn('Block', { kind: 'danger' });
  const { hide } = ctx.ui.modal({ title: `Block ${p.email}`, body: [ctx.kit.h('p', 'muted', 'They cannot enter 4D Chicago or start a cloud machine while the block stands.'), f.node], foot: [ctx.kit.btn('Cancel', { onclick: () => hide() }), go] });
  go.onclick = async () => { go.disabled = true; if (await doBlock(ctx, f.read())) { hide(); after(); } else go.disabled = false; };
}
function openEraseModal(ctx, p, after) {
  const f = eraseFields(ctx, { email: p.email, uid: p.uid });
  f.addr.readOnly = true;
  const go = ctx.kit.btn('Delete their data', { kind: 'danger' });
  go.disabled = true;
  f.again.oninput = () => { go.disabled = !f.matches(); };
  const { hide } = ctx.ui.modal({ title: 'Delete this person’s data', body: [ctx.kit.h('p', 'muted', 'Everything 4D Chicago keeps on them, in every list. Only the owner can do this.'), f.node], foot: [ctx.kit.btn('Cancel', { onclick: () => hide() }), go] });
  setTimeout(() => f.again.focus(), 50);
  go.onclick = async () => { if (!f.matches()) return; go.disabled = true; if (await doErase(ctx, f.read())) { hide(); after(); } else go.disabled = false; };
}

// ---- the tabs ----------------------------------------------------------------------------------

function blockedTab(ctx) {
  const c = C(ctx);
  const { h, btn, card, table, unreadable, statusDot } = ctx.kit;
  const { el } = ctx.ui;
  if (!c.blocks) return [card('Blocked', c.why.blocks === 'denied' ? el('div', { class: 'empty muted' }, [h('p', null, 'Only admins and support can read and change blocks.')]) : unreadable(c.why.blocks))];
  const f = blockFields(ctx, { email: c.draft || '' });
  c.draft = null;
  const go = btn('Block', { kind: 'danger', ic: 'lock' });
  go.onclick = async () => {
    const v = f.read();
    if (!EMAIL_OK(v.email)) { f.msg.textContent = 'That is not an email address.'; f.addr.focus(); return; }
    go.disabled = true;
    if (await doBlock(ctx, v)) ctx.render(); else go.disabled = false;
  };
  const now = Date.now();
  const standing = c.blocks.filter((b) => blockActive(b, now));
  const rows = standing.map((b) => {
    const tr = el('tr');
    const soon = expiringSoon([b], now).length > 0;
    tr.append(
      el('td', { class: 'who' }, [h('b', null, b.email), b.reason ? h('small', 'muted', b.reason) : null, h('small', 'muted sm-only', `${untilWords(ctx, b)}${b.disable ? ' · account disabled' : ''}`)]),
      h('td', 'hide-sm', untilWords(ctx, b) + (soon ? ' · soon' : '')),
      el('td', { class: 'hide-sm' }, b.disable ? [statusDot('bad'), document.createTextNode(' Disabled')] : [document.createTextNode('—')]),
      h('td', 'hide-sm', `${b.by || '—'} · ${ctx.data.when(b.at)}`),
      el('td', { class: 'num' }, [btn('Lift', { kind: 'sm', onclick: async () => { if (await doUnblock(ctx, b.email)) ctx.render(); } })]),
    );
    return tr;
  });
  const head = [{ label: 'Address' }, { label: 'Ends', cls: 'hide-sm' }, { label: 'Account', cls: 'hide-sm' }, { label: 'By', cls: 'hide-sm' }, { label: '', cls: 'num' }];
  return [
    card('Block an address', [h('p', 'muted', 'A blocked address cannot enter any year or start a cloud machine. Nobody can block the owner, and only the owner blocks an admin.'), f.node, el('div', { class: 'row-btns' }, [go])]),
    card(`Blocked · ${standing.length}`, [table(head, rows, { empty: 'Nobody is blocked.' }), h('p', 'note', 'A block with an end date lifts itself after that day. Disabling the account signs them out everywhere; lifting the block switches it back on.')]),
  ];
}

function eraseTab(ctx) {
  const c = C(ctx);
  const { h, btn, card, table, unreadable } = ctx.kit;
  const { el } = ctx.ui;
  const f = eraseFields(ctx);
  const go = btn('Delete their data', { kind: 'danger', ic: 'trash' });
  go.disabled = true;
  f.addr.oninput = f.again.oninput = () => { go.disabled = !f.matches(); f.msg.textContent = f.again.value && !f.matches() ? 'The two addresses do not match yet.' : ''; };
  go.onclick = async () => { if (!f.matches()) return; go.disabled = true; if (await doErase(ctx, f.read())) ctx.render(); else go.disabled = false; };
  const form = card('Delete a person’s data', [
    h('p', 'muted', 'Everything 4D Chicago keeps on one person, in every list: the same records as their own Delete my saved data, plus their rights, waitlist row, invitations and contact messages. Only the owner can do this, and it cannot be undone.'),
    f.node, el('div', { class: 'row-btns' }, [go]),
    h('p', 'note', 'A block on them stays, so it still stands. The audit log keeps a line saying this was done.'),
  ]);
  if (!c.erasures) return [form, card('Requests', c.why.erasures === 'denied' ? el('div', { class: 'empty muted' }, [h('p', null, 'Only admins can read these requests.')]) : unreadable(c.why.erasures))];
  const STATUS = { done: ['ok', 'Done'], failed: ['bad', 'Failed'], waiting: ['slow', 'Working'] };
  const rows = c.erasures.map((x) => {
    const [tone, word] = STATUS[x.status] || STATUS.waiting;
    const went = countWords(x.counts);
    const tr = el('tr');
    tr.append(
      el('td', { class: 'who' }, [h('b', null, x.email), h('small', 'muted', x.error || went || (x.status === 'done' ? 'nothing was kept' : '')), h('small', 'muted sm-only', ctx.data.when(x.at))]),
      h('td', 'hide-sm', ctx.data.when(x.at)), h('td', 'hide-sm', x.by || '—'),
      el('td', {}, [h('span', `chip st-${tone}`, word)]),
    );
    return tr;
  });
  return [form, card('Requests', table([{ label: 'Person' }, { label: 'Asked', cls: 'hide-sm' }, { label: 'By', cls: 'hide-sm' }, { label: 'State' }], rows, { empty: 'No data has been deleted from here.' }), { actions: ctx.DEMO ? [] : [btn('Check again', { ic: 'refresh', kind: 'sm', onclick: () => reloadErasures(ctx) })] })];
}

function keepTab(ctx) {
  const c = C(ctx);
  const { h, btn, card, unreadable } = ctx.kit;
  const { el } = ctx.ui;
  const r = c.retention;
  if (!r) return [card('Keep for', c.why.retention === 'denied' ? el('div', { class: 'empty muted' }, [h('p', null, 'Only the owner and staff can read this setting.')]) : unreadable(c.why.retention))];
  const field = (label, v) => {
    const i = el('input', { class: 'input days', type: 'number', min: '0', max: String(RETENTION_MAX), step: '1', inputmode: 'numeric', value: String(v), 'aria-label': `${label}, in days` });
    return [i, el('label', { class: 'ctl-field' }, [h('span', null, label), el('span', { class: 'days-row' }, [i, h('span', 'muted', 'days')])])];
  };
  const [bugs, bugsL] = field('Bug reports and crashes', r.bugsDays);
  const [visits, visitsL] = field('Entries into a year', r.visitsDays);
  const msg = el('p', { class: 'note', role: 'status' });
  const save = btn('Save', { kind: 'primary' });
  save.onclick = async () => {
    const b = cleanDays(bugs.value); const v = cleanDays(visits.value);
    if (b == null || v == null) { msg.textContent = `Use 0 to keep them, or ${RETENTION_MIN} to ${RETENTION_MAX} days.`; return; }
    const shorter = (b && (!r.bugsDays || b < r.bugsDays)) || (v && (!r.visitsDays || v < r.visitsDays));
    const words = (n, what) => (n ? `${what} older than ${n} days` : null);
    const going = [words(b, 'bug reports'), words(v, 'entries')].filter(Boolean).join(' and ');
    const ok = await ctx.ui.confirmDialog({
      title: 'Change how long they are kept?',
      message: going ? `Every night, ${going} are deleted for good. ${shorter ? 'The first run deletes what is already older.' : ''}` : 'Bug reports and entries are kept until someone deletes them.',
      okText: 'Save', danger: !!(b || v),
    });
    if (!ok) return;
    if (!ctx.DEMO) {
      const out = await setRetention({ ...net(ctx), bugsDays: b, visitsDays: v });
      if (!out.ok) { ctx.ui.toast('Not saved', { kind: 'error', body: out.why === 'refused' ? 'Only the owner changes this.' : out.why }); return; }
    }
    Object.assign(r, { bugsDays: b, visitsDays: v, by: me(ctx), at: new Date().toISOString() });
    ctx.ui.toast('Saved', { body: ctx.DEMO ? 'Sample data: nothing was written.' : '' });
    void audit('retention', 'bugs and entries', `bugs ${b || 'forever'} · entries ${v || 'forever'}`);
    ctx.render();
  };
  const run = r.run;
  const last = run ? `Last run ${ctx.data.when(run.at)}: ${run.error ? `failed (${run.error})` : `${countWords({ bugs: run.bugs || 0, visits: run.visits || 0 })} and ${run.blocks || 0} ended block${run.blocks === 1 ? '' : 's'} removed`}.` : 'The nightly run has not reported yet.';
  return [card('How long reports and entries are kept', [
    h('p', 'muted', 'Every night at 4 AM Chicago time, rows older than this are deleted. 0 keeps them until someone deletes them. Only the owner changes this.'),
    el('div', { class: 'ctl-form two' }, [bugsL, visitsL]), msg, el('div', { class: 'row-btns' }, [save]),
    h('p', 'note', `${r.by ? `Set by ${r.by} ${ctx.data.when(r.at)}. ` : ''}${last}`),
  ])];
}

function auditTab(ctx) {
  const c = C(ctx);
  const { h, btn, card, table, unreadable } = ctx.kit;
  const { el } = ctx.ui;
  if (!c.audit) return [card('Audit log', c.why.audit === 'denied' ? el('div', { class: 'empty muted' }, [h('p', null, 'Only admins read the audit log.')]) : unreadable(c.why.audit))];
  const sel = el('select', { class: 'input', 'aria-label': 'Which action' }, [el('option', { value: '', text: 'Every action' }), ...ACTIONS.map((a) => el('option', { value: a, text: ACTION_WORD[a] }))]);
  sel.value = c.auditAction;
  sel.onchange = () => { c.auditAction = sel.value; ctx.render(); };
  const q = el('input', { class: 'input search', type: 'search', placeholder: 'Find by address or detail', 'aria-label': 'Find in the audit log', value: c.auditQ });
  q.oninput = () => { c.auditQ = q.value; const at = q.selectionStart; ctx.render(); const s = document.querySelector('.ctl-audit input.search'); s?.focus(); s?.setSelectionRange(at, at); };
  const shown = auditShown(c.audit, { action: c.auditAction, q: c.auditQ });
  const csv = btn('CSV', { ic: 'download', onclick: () => ctx.data.saveFile(`4d-chicago-audit-${ctx.data.stamp()}.csv`, ctx.data.toCsv(shown, ['at', 'by', 'action', 'target', 'detail']), 'text/csv') });
  const rows = shown.map((r) => {
    const tr = el('tr');
    tr.append(
      el('td', { class: 'who' }, [h('b', null, ACTION_WORD[r.action] || r.action), h('small', 'muted', r.target || ''), h('small', 'muted sm-only', `${r.by} · ${ctx.data.when(r.at)}${r.detail ? ` · ${r.detail}` : ''}`)]),
      h('td', 'hide-sm', r.by || '—'), el('td', { class: 'hide-sm wrap', text: r.detail || '—' }), h('td', 'hide-sm', ctx.data.when(r.at)),
    );
    return tr;
  });
  return [card(null, [el('div', { class: 'toolbar ctl-audit' }, [q, sel, csv]), table([{ label: 'What' }, { label: 'Who', cls: 'hide-sm' }, { label: 'Detail', cls: 'hide-sm' }, { label: 'When', cls: 'hide-sm' }], rows, { empty: 'Nothing matches.' }),
    h('p', 'note', 'Every change made in this console, newest first. Nobody can change or delete a line, the owner included.')])];
}

// ---- demo rows (invented, example.com) ------------------------------------------------------------

function demoControl(now = Date.now()) {
  const at = (d) => new Date(now - d * 86400000).toISOString();
  const ahead = (d) => new Date(now + d * 86400000).toISOString();
  return {
    blocks: [
      { email: 'spammer@example.com', reason: 'Sample: filed forty bug reports in an hour', until: '', disable: true, by: 'owner@example.com', at: at(6) },
      { email: 'visitor7@example.com', reason: 'Sample: a week off for rude messages', until: ahead(3), disable: false, by: 'visitor1@example.com', at: at(4) },
    ],
    erasures: [
      { id: 'e1', email: 'left@example.org', uid: 'demo9', account: true, by: 'owner@example.com', at: at(2), status: 'done', counts: { visitors: 1, visits: 22, bugs: 1, users: 6, access: 1, accounts: 1 }, error: '' },
      { id: 'e2', email: 'teacher2@example.org', uid: '', account: false, by: 'owner@example.com', at: at(0.3), status: 'failed', counts: { visits: 3 }, error: 'Sample: the server timed out' },
    ],
    retention: { bugsDays: 180, visitsDays: 0, by: 'owner@example.com', at: at(10), run: { at: at(0.4), bugs: 3, visits: 0, blocks: 1, error: '' } },
    audit: [
      { id: 'a1', by: 'owner@example.com', action: 'grant', target: 'visitor1@example.com', detail: 'cloud, admin', at: at(9) },
      { id: 'a2', by: 'owner@example.com', action: 'retention', target: 'bugs and entries', detail: 'bugs 180 · entries forever', at: at(10) },
      { id: 'a3', by: 'owner@example.com', action: 'block', target: 'spammer@example.com', detail: 'Sample: filed forty bug reports in an hour · no end · account disabled', at: at(6) },
      { id: 'a4', by: 'visitor1@example.com', action: 'grant', target: 'visitor3@example.com', detail: 'cloud', at: at(4.2) },
      { id: 'a5', by: 'visitor1@example.com', action: 'block', target: 'visitor7@example.com', detail: 'Sample: a week off for rude messages', at: at(4) },
      { id: 'a6', by: 'owner@example.com', action: 'erase', target: 'left@example.org', detail: 'with the sign-in account', at: at(2) },
      { id: 'a7', by: 'visitor1@example.com', action: 'let-in', target: 'teacher@example.org', detail: 'cloud play', at: at(1) },
      { id: 'a8', by: 'owner@example.com', action: 'stop', target: 'Sample Visitor 2', detail: '1904 · stream-demo', at: at(0.8) },
      { id: 'a9', by: 'owner@example.com', action: 'erase', target: 'teacher2@example.org', detail: '', at: at(0.3) },
      { id: 'a10', by: 'system', action: 'unblock', target: 'old@example.com', detail: 'its time ran out', at: at(0.4) },
    ],
  };
}

// ---- the module ----------------------------------------------------------------------------------

const control = {
  sections: [{ key: 'control', label: 'Control', icon: 'shield', after: 'inbox' }],
  subs: { control: 'Blocks, deleting data, how long rows are kept, and the audit log' },

  async load(ctx) {
    const c = C(ctx);
    bindAudit({ ...net(ctx), demo: false, toast: ctx.ui.toast });
    const [b, a, e, r] = await Promise.all([listBlocks(net(ctx)), listAudit(net(ctx)), listErasures(net(ctx)), getRetention(net(ctx))]);
    c.blocks = b.ok ? b.blocks : null; c.why.blocks = b.ok ? '' : whyOf(b);
    c.audit = a.ok ? a.rows : null; c.why.audit = a.ok ? '' : whyOf(a);
    c.erasures = e.ok ? e.rows : null; c.why.erasures = e.ok ? '' : whyOf(e);
    c.retention = r.ok ? r : null; c.why.retention = r.ok ? '' : whyOf(r);
  },

  async demo(ctx) {
    const c = C(ctx);
    Object.assign(c, demoControl(), { why: {} });
    bindAudit({ demo: true, account: { email: 'owner@example.com' }, onDemoRow: (row) => { c.audit = [row, ...(c.audit || [])]; } });
  },

  views: {
    control(ctx) {
      const c = C(ctx);
      const { el } = ctx.ui;
      const failed = (c.erasures || []).filter((x) => x.status === 'failed').length;
      const counts = { blocked: (c.blocks || []).filter((b) => blockActive(b)).length, erase: failed, keep: null, audit: c.audit ? c.audit.length : null };
      const pills = el('div', { class: 'shell-pills', role: 'tablist', 'aria-label': 'Control' }, TABS.map(([k, label]) => el('button', {
        class: `pill ${c.tab === k ? 'on' : ''} ${k === 'erase' && failed ? 'warn' : ''}`.trim(), type: 'button', role: 'tab', 'aria-selected': String(c.tab === k),
        html: `${label}${counts[k] ? ` <b>${counts[k]}</b>` : ''}`, onclick: () => { c.tab = k; ctx.render(); },
      })));
      const body = { blocked: blockedTab, erase: eraseTab, keep: keepTab, audit: auditTab }[c.tab] || blockedTab;
      return [el('div', { class: 'ctl-tabs' }, [pills]), ...body(ctx)];
    },
  },

  /** The Control part of a person's panel: their block, Block or Lift, and Delete their data. */
  personExtras(ctx, p) {
    const { el } = ctx.ui;
    const { h, btn } = ctx.kit;
    const sec = el('section', { class: 'panel-sec' });
    const paint = () => {
      const c = C(ctx);
      const b = p.email ? blockOf(ctx, p.email) : null;
      const kids = [h('h3', null, 'Control')];
      if (!p.email) kids.push(h('p', 'muted', 'No address on this account, so it cannot be blocked or looked up by address.'));
      else if (b) kids.push(h('p', 'ctl-blocked', `Blocked ${untilWords(ctx, b)}${b.reason ? ` · ${b.reason}` : ''}${b.disable ? ' · account disabled' : ''}`));
      else if (c.blocks) kids.push(h('p', 'muted', 'Not blocked.'));
      const acts = [];
      if (p.email && c.blocks) acts.push(b ? btn('Lift the block', { onclick: async () => { if (await doUnblock(ctx, p.email)) { paint(); ctx.render(); } } }) : btn('Block', { kind: 'danger', ic: 'lock', onclick: () => openBlockModal(ctx, p, () => { paint(); ctx.render(); }) }));
      if (p.email) acts.push(btn('Delete their data', { kind: 'danger', ic: 'trash', onclick: () => openEraseModal(ctx, p, () => { paint(); ctx.render(); }) }));
      if (acts.length) kids.push(el('div', { class: 'row-btns' }, acts));
      if (p.email && !c.blocks) kids.push(h('p', 'note', 'Only admins and support can block. Only the owner deletes a person’s data.'));
      sec.replaceChildren(...kids);
    };
    paint();
    return sec;
  },

  attention(ctx) {
    const c = C(ctx);
    const out = [];
    for (const b of expiringSoon(c.blocks || [])) out.push(['warn', `The block on ${b.email} ends ${ctx.data.when(b.until)}.`, 'control']);
    for (const x of (c.erasures || []).filter((e) => e.status === 'failed')) out.push(['bad', `Deleting ${x.email}’s data failed${x.error ? ` (${x.error})` : ''}.`, 'control']);
    return out;
  },
};
export default control;
