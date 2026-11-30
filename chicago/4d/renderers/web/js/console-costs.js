/**
 * Console phase 3, Services, cost and keys (owner, 2026-11-30): every cloud machine with a stop
 * for one or all, the starter's settings, spend by month (the starter's ledgers beside the paid
 * tools' monthly lines), the key and tool register (names and dates only), and sign-in. A phase
 * module (see js/console.js PHASES); its data and calls are in js/costs-data.js.
 *
 * The machines, ledgers and settings come from the cloud starter's admin calls
 * (tools/stream/starter/admin.mjs); a starter not yet redeployed with them answers "no such call",
 * and this page then says so and shows what the older starter can (the live sessions, one stop
 * at a time). The register and the bills are Firestore register/<id> and costs/<YYYY-MM>, admins
 * only (docs/SIGN-IN.md). Every stop, removal and save asks first.
 */
import * as D from './costs-data.js';
// Phase 2's audit log: a stop is written there like the Cloud play page's (best effort).
import { audit } from './console-audit.js';

const C0 = () => ({ machines: null, ledgers: null, settings: null, keys: null, bills: null, why: {}, month: D.monthKey() });

const costs = {
  sections: [{ key: 'costs', label: 'Cost and keys', icon: 'key', after: 'cloud' }],
  subs: { costs: 'Machines, spend, keys and sign-in' },

  async load(ctx) {
    const { S } = ctx;
    const C = S.costs = { ...C0(), month: S.costs?.month || D.monthKey() };
    let idToken = '';
    try { idToken = (await ctx.token()) || ''; } catch { idToken = ''; }
    const base = S.base;
    const fromStarter = async (k, call) => { const r = await call(); if (r.ok) C[k] = r.body; else C.why[k] = r.why; };
    const fromStore = async (k, call) => { try { C[k] = await call(); } catch (err) { C.why[k] = err?.code === 'denied' ? 'denied' : (err?.message || 'failed'); } };
    const account = S.account;
    await Promise.all([
      fromStarter('machines', () => D.adminMachines({ base, idToken })),
      fromStarter('ledgers', () => D.adminLedgers({ base, idToken, months: 6 })),
      fromStarter('settings', () => D.getSettings({ base, idToken })),
      fromStore('keys', () => D.listKeys({ projectId: S.projectId, account })),
      fromStore('bills', () => D.listBills({ projectId: S.projectId, account })),
    ]);
    if (['machines', 'keys'].every((k) => C.why[k])) S.why.costs = C.why.keys;
  },

  async demo(ctx) {
    ctx.S.costs = { ...C0(), ...D.demoCosts() };
    // This month's sample ledger agrees with the Cloud play page's sample sessions.
    const t = ctx.S.sessions?.totals;
    const m = ctx.S.costs.ledgers.months[0];
    if (t && m) Object.assign(m, { sessions: t.sessions, people: t.people, hours: Number(t.hours.toFixed(2)), dollars: Number(t.dollars.toFixed(2)) });
  },

  attention(ctx) {
    const C = ctx.S.costs;
    if (!C) return [];
    const out = D.keyAlerts(C.keys || []).map(([tone, text]) => [tone, text, 'costs']);
    // The Overview already warns from the Cloud play page's sessions; this covers a month the
    // console could read only through the ledgers.
    const now = monthRowsOf(C)[0];
    const cap = capOf(C);
    if (!ctx.S.sessions && now?.cloud != null && cap && now.cloud / cap > 0.75) out.push(['warn', `Cloud spend is at ${Math.round(100 * now.cloud / cap)} % of the month’s $${cap}.`, 'costs']);
    return out;
  },

  /** The Overview's Keys tile: amber when a key expires within 60 days, red once one has. */
  tiles(ctx) {
    const C = ctx.S.costs;
    if (!C) return [];
    const keys = C.keys;
    const states = (keys || []).map((k) => D.expiryState(k.expires).state);
    const past = states.filter((s) => s === 'past').length;
    const soon = states.filter((s) => s === 'soon').length;
    return [ctx.kit.stat({
      k: 'Keys', v: keys ? String(keys.length) : '?',
      d: !keys ? 'register not read' : past ? `${past} expired` : soon ? `${soon} expire${soon === 1 ? 's' : ''} within 60 days` : keys.length ? 'none expiring soon' : 'register empty',
      tone: past ? 'tone-bad' : soon ? 'tone-warn' : '', go: () => ctx.nav('costs'),
    })];
  },

  views: {
    costs: (ctx) => {
      const C = ctx.S.costs || C0();
      return [
        topTiles(ctx, C),
        machinesCard(ctx, C),
        spendCard(ctx, C),
        ctx.ui.el('div', { class: 'grid cc-two' }, [billCard(ctx, C), settingsCard(ctx, C)]),
        keysCard(ctx, C),
        signInCard(ctx),
      ];
    },
  },
};
export default costs;

// ---- shared bits ---------------------------------------------------------------------------
const capOf = (C) => C.settings?.effective?.spendCap ?? C.machines?.settings?.spendCap ?? C.ledgers?.cap ?? null;
const budgetOf = (C) => C.settings?.budget ?? C.ledgers?.budget ?? 100;
const settingsOf = (C) => C.settings?.effective || C.machines?.settings || null;
const monthRowsOf = (C) => D.monthRows({ ledgers: C.ledgers?.months || [], bills: C.bills || [] });
const money = (x) => (x == null ? 'unknown' : `$${Number(x).toFixed(2)}`);
const STARTER_WHY = {
  older: 'The cloud starter is older than this page. Redeploy it (tools/stream/setup.sh) to read this here.',
  denied: 'Only admins can read this.',
  'no starter': 'No cloud starter is set (js/sign-in-config.js streamStarter).',
  offline: 'The cloud starter did not answer.',
};
const storeWhy = (why, what) => (why === 'denied'
  ? `Only admins can read ${what}. If you are one, the rules for it may not be published yet (they publish when docs/SIGN-IN.md reaches dev).`
  : `Could not read ${what}: ${why}.`);
function field(ctx, label, control, hint) {
  const { el } = ctx.ui;
  const id = `cc-${Math.random().toString(36).slice(2, 9)}`;
  control.id = id;
  return el('div', { class: 'field' }, [el('label', { for: id, text: label }), control, hint ? el('div', { class: 'hint', text: hint }) : null].filter(Boolean));
}
const whoOf = (ctx, row) => {
  if (row.uid) { const v = (ctx.S.visitors || []).find((x) => x.id === row.uid); return v ? (v.email || v.name || 'A player') : 'A player'; }
  return row.by === 'admin' ? 'An admin' : 'Not recorded';
};

// ---- tiles ---------------------------------------------------------------------------------
function topTiles(ctx, C) {
  const { stat } = ctx.kit;
  const rows = monthRowsOf(C);
  const now = rows.find((r) => r.month === D.monthKey()) || null;
  const cap = capOf(C);
  const live = C.machines?.machines?.length ?? (C.why.machines === 'older' ? (ctx.S.sessions?.rows || []).filter((r) => r.live).length : null);
  const set = settingsOf(C);
  const keys = C.keys;
  const soon = (keys || []).filter((k) => ['soon', 'past'].includes(D.expiryState(k.expires).state)).length;
  const go = (id) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return ctx.ui.el('div', { class: 'grid stats' }, [
    stat({ k: 'This month', v: now ? money(now.total) : '?', d: now ? `cloud ${money(now.cloud)} · tools ${money(now.hand)}` : 'not read', go: go('cc-spend') }),
    stat({ k: 'Cloud play', v: now?.cloud != null ? money(now.cloud) : '?', d: cap ? `of the $${cap} cap` : 'cap not read', meter: cap && now?.cloud != null ? now.cloud / cap : null, tone: cap && now?.cloud / cap > 0.75 ? 'tone-warn' : '', go: go('cc-spend') }),
    stat({ k: 'Machines', v: live == null ? '?' : String(live), d: set ? `of ${set.maxMachines} at once` : 'live now', tone: live ? 'tone-live' : '', go: go('cc-machines') }),
    stat({ k: 'Keys', v: keys ? String(keys.length) : '?', d: !keys ? 'not read' : soon ? `${soon} need${soon === 1 ? 's' : ''} renewing` : 'none expiring soon', tone: soon ? 'tone-warn' : '', go: go('cc-keys') }),
  ]);
}

// ---- machines ------------------------------------------------------------------------------
function machinesCard(ctx, C) {
  const { el } = ctx.ui;
  const { h, btn, card, table, statusDot } = ctx.kit;
  const older = C.why.machines === 'older';
  let rows = C.machines?.machines || null;
  // An older starter: the month's live sessions stand in (no stage, one stop at a time).
  if (!rows && older && ctx.S.sessions) rows = (ctx.S.sessions.rows || []).filter((r) => r.live).map((r) => ({ cloud: 'google', name: r.name, year: r.year, gpu: r.gpu, zone: r.zone, region: r.zone.replace(/-[a-z]$/, ''), status: 'RUNNING', stage: '', created: r.start, spot: r.spot, uid: r.uid, by: r.by }));
  const refresh = btn('Refresh', { ic: 'refresh', kind: 'sm', onclick: async () => { refresh.disabled = true; await reloadMachines(ctx); } });
  const all = btn('Stop all', { kind: 'danger sm', onclick: () => stopEvery(ctx, rows || []) });
  all.disabled = !rows?.length;
  const body = [];
  if (!rows) body.push(el('div', { class: 'empty muted' }, h('p', null, STARTER_WHY[C.why.machines] || `Could not read the machines: ${C.why.machines || 'not read yet'}.`)));
  else {
    const now = Date.now();
    const trs = rows.map((m) => {
      const stop = btn('Stop', { kind: 'danger sm', onclick: () => stopMachine(ctx, m) });
      const stage = m.ready ? 'Ready' : D.STAGE_WORDS[m.stage] || (m.status === 'RUNNING' ? 'Running' : m.status ? m.status.toLowerCase() : 'Starting');
      return el('tr', {}, [
        el('td', { class: 'who' }, [h('b', null, `${m.year || '?'} · ${String(m.gpu || 'l4').toUpperCase()}`), h('small', 'muted mono', m.name), h('small', 'muted sm-only', `${D.CLOUD_WORDS[m.cloud] || m.cloud} · ${m.region || m.zone} · ${D.ageWords(m.created || m.start, now)}`), h('small', 'muted sm-only', whoOf(ctx, m))]),
        h('td', 'hide-sm', D.CLOUD_WORDS[m.cloud] || m.cloud),
        el('td', { class: 'hide-sm', title: m.zone || null, text: m.region || m.zone || '' }),
        el('td', { class: 'cc-stage' }, [statusDot(m.ready ? 'ok' : 'slow'), document.createTextNode(` ${stage}`)]),
        h('td', 'hide-sm', whoOf(ctx, m)),
        h('td', 'hide-sm', D.ageWords(m.created || m.start, now)),
        h('td', 'hide-sm', m.spot == null ? '' : m.spot ? 'Spot' : 'On demand'),
        el('td', { class: 'num' }, stop),
      ]);
    });
    const head = [{ label: 'Machine' }, { label: 'Cloud', cls: 'hide-sm' }, { label: 'Region', cls: 'hide-sm' }, { label: 'Stage' }, { label: 'Player', cls: 'hide-sm' }, { label: 'Age', cls: 'hide-sm' }, { label: 'Kind', cls: 'hide-sm' }, { label: '', cls: 'num' }];
    body.push(table(head, trs, { empty: 'No machine is running.' }));
    const clouds = C.machines?.clouds || ['google'];
    const said = older
      ? 'The starter is older than this page: this is the month’s live sessions from its ledger, without their stage. Redeploy it (tools/stream/setup.sh) to list every machine on every cloud.'
      : `Clouds asked: ${clouds.map((c) => D.CLOUD_WORDS[c] || c).join(' and ')}.${clouds.includes('aws') ? '' : ' AWS machines show here once its starter code lands.'}`;
    body.push(h('p', 'note', said));
    for (const u of C.machines?.unread || []) body.push(h('p', 'note cc-bad', `${D.CLOUD_WORDS[u.cloud] || u.cloud} did not answer: ${u.why}.`));
  }
  const c = card('Machines', body, { actions: [refresh, all] });
  c.id = 'cc-machines';
  return c;
}
async function reloadMachines(ctx) {
  const C = ctx.S.costs;
  if (ctx.DEMO) { ctx.render(); ctx.ui.toast('Read again (sample data)'); return; }
  const r = await D.adminMachines({ base: ctx.S.base, idToken: await ctx.token() });
  if (r.ok) { C.machines = r.body; delete C.why.machines; } else C.why.machines = r.why;
  ctx.render();
}
async function stopMachine(ctx, m) {
  const who = whoOf(ctx, m);
  if (!(await ctx.ui.confirmDialog({ title: `Stop ${m.name}?`, message: `The ${m.year} machine on ${D.CLOUD_WORDS[m.cloud] || m.cloud} (${m.region || m.zone}) stops now and is deleted. ${who === 'Not recorded' ? 'Whoever' : who} is cut off if playing.`, okText: 'Stop it', danger: true }))) return;
  if (ctx.DEMO) {
    ctx.S.costs.machines.machines = ctx.S.costs.machines.machines.filter((x) => x.name !== m.name);
    ctx.ui.toast('Stopped (sample data)', { body: m.name }); ctx.render(); return;
  }
  const r = await D.stopOne({ base: ctx.S.base, idToken: await ctx.token(), name: m.name });
  ctx.ui.toast(r.ok ? 'Machine stopped' : 'The starter did not stop it', { kind: r.ok ? 'info' : 'error', body: r.ok ? m.name : r.why });
  if (r.ok) void audit('stop', who, `${m.year} · ${m.name}`);
  await ctx.refresh();
}
async function stopEvery(ctx, rows) {
  if (!rows.length) return;
  const names = rows.map((m) => `${m.name} (${m.year}, ${whoOf(ctx, m)})`).join(', ');
  if (!(await ctx.ui.confirmDialog({ title: `Stop all ${rows.length} machine${rows.length === 1 ? '' : 's'}?`, message: `Every cloud machine stops now and is deleted: ${names}. Everyone playing is cut off. New machines can still start.`, okText: 'Stop all', danger: true }))) return;
  if (ctx.DEMO) { ctx.S.costs.machines.machines = []; ctx.ui.toast('All stopped (sample data)'); ctx.render(); return; }
  const idToken = await ctx.token();
  let ok = 0;
  if (ctx.S.costs.why.machines === 'older') {
    // The older starter has no stop-all: one stop each, as the Cloud play page does.
    for (const m of rows) if ((await D.stopOne({ base: ctx.S.base, idToken, name: m.name })).ok) ok++;
  } else {
    const r = await D.stopAll({ base: ctx.S.base, idToken });
    ok = r.ok ? r.body.stopped.length : 0;
    if (!r.ok) ctx.ui.toast('The starter did not stop them', { kind: 'error', body: r.why });
  }
  if (ok) { ctx.ui.toast(`${ok} machine${ok === 1 ? '' : 's'} stopped`); void audit('stop', 'every machine', names); }
  await ctx.refresh();
}

// ---- spend ---------------------------------------------------------------------------------
function monthColumns(ctx, rows) {
  const { el } = ctx.ui;
  const { h } = ctx.kit;
  const list = [...rows].reverse();
  const max = Math.max(1, ...list.map((r) => r.total));
  const wrap = el('div', { class: 'cols cc-cols', role: 'img', 'aria-label': `Each month’s total: ${list.map((r) => `${D.monthWords(r.month)} ${money(r.total)}`).join(', ')}` });
  for (const r of list) {
    const col = el('div', { class: 'col', title: `${D.monthWords(r.month)}: ${money(r.total)} (cloud play ${money(r.cloud)}, tools ${money(r.hand)})` });
    const bar = el('i'); bar.style.height = `${Math.max(r.total ? 3 : 0, 100 * r.total / max).toFixed(1)}%`;
    col.append(h('b', null, r.total ? `$${Math.round(r.total)}` : ''), el('span', { class: 'colbar' }, bar), h('small', null, D.monthWords(r.month).slice(0, 3)));
    wrap.append(col);
  }
  return wrap;
}
function spendCard(ctx, C) {
  const { el } = ctx.ui;
  const { h, btn, card, table } = ctx.kit;
  const months = D.lastMonths(6);
  const all = monthRowsOf(C);
  const rows = months.map((m) => all.find((r) => r.month === m) || { month: m, cloud: null, hours: null, sessions: null, hand: 0, total: 0, bill: null });
  const cap = capOf(C);
  const body = [];
  if (!C.ledgers) body.push(h('p', 'note', `Cloud play by month: ${STARTER_WHY[C.why.ledgers] || C.why.ledgers || 'not read'}${C.why.ledgers === 'older' && ctx.S.sessions ? ' This month’s is on the Cloud play page.' : ''}`));
  if (!C.bills) body.push(h('p', 'note', storeWhy(C.why.bills, 'the monthly bills')));
  body.push(monthColumns(ctx, rows));
  const trs = rows.map((r) => el('tr', { class: 'clickable', tabindex: '0', onclick: () => { ctx.S.costs.month = r.month; ctx.render(); document.getElementById('cc-bill')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, [
    el('td', { class: 'who' }, [h('b', null, D.monthWords(r.month)), r.stopped ? h('small', 'cc-bad', 'stopped at the cap') : null, h('small', 'muted sm-only', r.sessions == null ? '' : `${r.sessions} session${r.sessions === 1 ? '' : 's'} · ${Number(r.hours || 0).toFixed(1)} h`)].filter(Boolean)),
    h('td', 'num', money(r.cloud)),
    h('td', 'num hide-sm', r.hours == null ? '' : `${Number(r.hours).toFixed(1)} h`),
    h('td', 'num hide-sm', r.sessions == null ? '' : String(r.sessions)),
    el('td', { class: 'num', title: r.bill ? D.COST_LINES.map(([k, l]) => `${l} ${money(r.bill[k] || 0)}`).join(', ') : 'Nothing entered' , text: r.bill ? money(r.hand) : 'none' }),
    h('td', 'num cc-total', money(r.total)),
  ]));
  body.push(table([{ label: 'Month' }, { label: 'Cloud play', cls: 'num' }, { label: 'Hours', cls: 'num hide-sm' }, { label: 'Sessions', cls: 'num hide-sm' }, { label: 'Tools', cls: 'num' }, { label: 'Total', cls: 'num' }], trs));
  const capLine = el('div', { class: 'cc-cap' }, [
    h('span', null, cap ? `Cloud play stops at $${cap} a month by the starter’s own count; Google’s $${budgetOf(C)} budget alert stops every machine.` : 'The starter’s cap was not read.'),
    settingsOf(C) && C.settings ? btn('Change cap', { kind: 'sm', onclick: () => changeCap(ctx) }) : null,
  ].filter(Boolean));
  body.push(capLine, h('p', 'note', 'Cloud play is the starter’s estimate; tools are the lines entered by hand below. Google’s bill is the final word.'));
  const c = card('Spend by month', body);
  c.id = 'cc-spend';
  return c;
}
async function changeCap(ctx) {
  const C = ctx.S.costs;
  const cur = settingsOf(C)?.spendCap ?? 90;
  const { el } = ctx.ui;
  const input = el('input', { class: 'input', type: 'number', min: '10', max: '500', step: '1', value: String(cur), inputmode: 'numeric' });
  const msg = el('p', { class: 'note', role: 'status' });
  const save = ctx.kit.btn('Save', { kind: 'primary' });
  const { hide } = ctx.ui.modal({ title: 'Change the cloud play cap', body: [field(ctx, 'Monthly cap, dollars', input, `$10 to $500. Above $${(budgetOf(C) * 0.95).toFixed(0)} goes past Google’s $${budgetOf(C)} budget.`), msg], foot: [ctx.kit.btn('Cancel', { onclick: () => hide() }), save] });
  save.onclick = async () => {
    const v = Math.round(Number(input.value));
    if (!Number.isFinite(v) || v < 10 || v > 500) { msg.textContent = 'A whole number of dollars from 10 to 500.'; return; }
    hide();
    await saveSettings(ctx, { spendCap: v });
  };
}

// ---- the month's bills ---------------------------------------------------------------------
function billCard(ctx, C) {
  const { el } = ctx.ui;
  const { h, btn, card } = ctx.kit;
  const month = C.month || D.monthKey();
  const bill = (C.bills || []).find((b) => b.id === month) || {};
  const sel = el('select', { class: 'input', 'aria-label': 'Which month' }, D.lastMonths(6).map((m) => el('option', { value: m, text: D.monthWords(m) })));
  sel.value = month;
  sel.onchange = () => { C.month = sel.value; ctx.render(); };
  const inputs = Object.fromEntries(D.COST_LINES.map(([k]) => [k, el('input', { class: 'input', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', value: bill[k] ? Number(bill[k]).toFixed(2) : '' })]));
  const note = el('input', { class: 'input', type: 'text', maxlength: '200', autocomplete: 'off', placeholder: 'Optional, e.g. a yearly renewal', value: bill.note || '' });
  const msg = el('p', { class: 'note', role: 'status' });
  const save = btn('Save the month', { kind: 'primary' });
  save.disabled = !C.bills && !ctx.DEMO;
  save.onclick = async () => {
    const input = { ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])), note: note.value };
    const { ok, bill: clean, why } = D.cleanBill(input);
    if (!ok) { msg.textContent = why; return; }
    const cloud = monthRowsOf(C).find((r) => r.month === month)?.cloud;
    const lines = D.COST_LINES.filter(([k]) => clean[k]).map(([k, l]) => `${l} ${money(clean[k])}`).join(', ') || 'no tool costs';
    if (!(await ctx.ui.confirmDialog({ title: `Save ${D.monthWords(month)}’s bills?`, message: `${lines}. With cloud play (${money(cloud)}) the month comes to ${money((cloud || 0) + D.handTotal(clean))}.${bill.by ? ' This replaces what was entered before.' : ''}`, okText: 'Save' }))) return;
    if (ctx.DEMO) {
      const b = { id: month, ...clean, by: 'owner@example.com', at: new Date().toISOString() };
      C.bills = [...(C.bills || []).filter((x) => x.id !== month), b];
      ctx.ui.toast('Saved (sample data)'); ctx.render(); return;
    }
    save.disabled = true;
    const r = await D.saveBill({ projectId: ctx.S.projectId, account: ctx.S.account, month, input });
    ctx.ui.toast(r.ok ? 'Saved' : 'Not saved', { kind: r.ok ? 'info' : 'error', body: r.ok ? D.monthWords(month) : (r.why === 'denied' ? 'The rules refused it (admins only).' : r.why) });
    if (r.ok) void audit('bill', D.monthWords(month), D.COST_LINES.map(([k, l]) => `${l} $${Number(input[k]) || 0}`).join(' · ').slice(0, 480));
    if (r.ok) { try { C.bills = await D.listBills({ projectId: ctx.S.projectId, account: ctx.S.account }); } catch { /* shown on the next read */ } ctx.render(); } else save.disabled = false;
  };
  const grid = el('div', { class: 'cc-form' }, [...D.COST_LINES.map(([k, l]) => field(ctx, `${l}, $`, inputs[k])), field(ctx, 'Note', note)]);
  const body = [h('p', 'muted', 'What the paid tools cost this month, from their own bills. Dollars only: never a key.'), grid, msg,
    el('div', { class: 'row-btns' }, [save]),
    bill.by ? h('p', 'note', `Last saved by ${bill.by}${bill.at ? ` · ${ctx.data.when(bill.at)}` : ''}.`) : null,
    !C.bills && !ctx.DEMO ? h('p', 'note', storeWhy(C.why.bills, 'the monthly bills')) : null].filter(Boolean);
  const c = card('Tools this month', body, { actions: [sel] });
  c.id = 'cc-bill';
  return c;
}

// ---- starter settings ----------------------------------------------------------------------
function settingsCard(ctx, C) {
  const { el } = ctx.ui;
  const { h, btn, card } = ctx.kit;
  const s = settingsOf(C);
  const canSave = !!C.settings || ctx.DEMO;
  const shown = s || { maxMachines: 1, gpus: 'l4', spendCap: 90, maxHours: 2, idleMinutes: 10 };
  const sel = (opts, v) => { const x = el('select', { class: 'input' }, opts.map(([val, label]) => el('option', { value: String(val), text: label }))); x.value = String(v); return x; };
  const machines = sel([1, 2, 3, 4].map((n) => [n, `${n} at once`]), shown.maxMachines);
  const gpus = sel(Object.entries(D.GPU_WORDS), shown.gpus);
  const cap = el('input', { class: 'input', type: 'number', min: '10', max: '500', step: '1', inputmode: 'numeric', value: String(shown.spendCap) });
  const hours = sel([[1, '1 hour'], [1.5, '1½ hours'], [2, '2 hours']], shown.maxHours);
  const idle = el('input', { class: 'input', type: 'number', min: '5', max: '30', step: '1', inputmode: 'numeric', value: String(shown.idleMinutes) });
  const msg = el('p', { class: 'note', role: 'status' });
  const save = btn('Save settings', { kind: 'primary' });
  for (const x of [machines, gpus, cap, hours, idle, save]) x.disabled = !canSave;
  save.onclick = async () => {
    const after = { maxMachines: Number(machines.value), gpus: gpus.value, spendCap: Math.round(Number(cap.value)), maxHours: Number(hours.value), idleMinutes: Math.round(Number(idle.value)) };
    if (!(after.spendCap >= 10 && after.spendCap <= 500)) { msg.textContent = 'The cap is $10 to $500.'; return; }
    if (!(after.idleMinutes >= 5 && after.idleMinutes <= 30)) { msg.textContent = 'Idle minutes are 5 to 30.'; return; }
    msg.textContent = '';
    await saveSettings(ctx, after);
  };
  const grid = el('div', { class: 'cc-form' }, [
    field(ctx, 'Machines', machines), field(ctx, 'Graphics cards', gpus),
    field(ctx, 'Monthly cap, $', cap), field(ctx, 'Longest session', hours), field(ctx, 'Idle minutes', idle),
  ]);
  const notes = [];
  if (!C.settings && !ctx.DEMO) notes.push(h('p', 'note', C.why.settings === 'older'
    ? 'The cloud starter is older than this page. Redeploy it (tools/stream/setup.sh) to change these here; it runs on its own defaults (shown) until then.'
    : STARTER_WHY[C.why.settings] || `Could not read the settings: ${C.why.settings || 'not read yet'}.`));
  notes.push(h('p', 'note', 'Each applies to the next machine started. The idle minutes need the machine image built once more (tools/stream/build-image.sh); until then a machine ends after 10.'));
  if (C.settings?.stored?.by) notes.push(h('p', 'note', `Last changed by ${C.settings.stored.by}${C.settings.stored.at ? ` · ${ctx.data.when(C.settings.stored.at)}` : ''}.`));
  return card('Starter settings', [h('p', 'muted', 'What the cloud starter allows. Kept by the starter, not in this page.'), grid, msg, el('div', { class: 'row-btns' }, [save]), ...notes]);
}
async function saveSettings(ctx, after) {
  const C = ctx.S.costs;
  const before = settingsOf(C) || {};
  const changes = D.settingsChanges(before, after);
  if (!changes.length) { ctx.ui.toast('Nothing changed'); return; }
  if (!(await ctx.ui.confirmDialog({ title: 'Change the starter’s settings?', message: `From the next machine started: ${changes.join('; ')}.`, okText: 'Change them' }))) return;
  const edge = C.settings?.budgetEdge ?? budgetOf(C) * 0.95;
  let confirmBudget = false;
  if (after.spendCap != null && after.spendCap > edge) {
    confirmBudget = await ctx.ui.confirmDialog({ title: `Go past the $${budgetOf(C)} Google budget?`, message: `A $${after.spendCap} cap lets cloud play spend more than the project’s Google budget. That budget’s alert still stops every machine at $${budgetOf(C)}, so raise it in Google Cloud first. Only the owner should say yes.`, okText: `Set $${after.spendCap}`, danger: true });
    if (!confirmBudget) return;
  }
  if (ctx.DEMO) {
    const eff = { ...before, ...after };
    C.settings = { ...(C.settings || {}), effective: eff, stored: { ...(C.settings?.stored || {}), ...after, by: 'owner@example.com', at: new Date().toISOString() } };
    if (C.machines) C.machines.settings = eff;
    if (C.ledgers) C.ledgers.cap = eff.spendCap;
    ctx.ui.toast('Saved (sample data)'); ctx.render(); return;
  }
  const r = await D.putSettings({ base: ctx.S.base, idToken: await ctx.token(), settings: after, confirmBudget });
  ctx.ui.toast(r.ok ? 'Settings saved' : 'Not saved', { kind: r.ok ? 'info' : 'error', body: r.ok ? (r.body.held?.length ? `Held: ${r.body.held.join('; ')}` : '') : r.why });
  if (r.ok) void audit('starter-settings', 'the cloud starter', changes.join('; ').slice(0, 480));
  if (r.ok) { C.settings = { ...(C.settings || {}), stored: r.body.stored, effective: r.body.effective }; ctx.render(); }
}

// ---- keys and tools ------------------------------------------------------------------------
function expiryChip(ctx, k) {
  const { state } = D.expiryState(k.expires);
  return ctx.kit.h('span', `chip cc-exp e-${state}`, D.expiryWords(k.expires));
}
function keysCard(ctx, C) {
  const { el } = ctx.ui;
  const { h, btn, card, table } = ctx.kit;
  const keys = C.keys;
  const add = btn('Add', { kind: 'primary sm', ic: 'plus', onclick: () => keyForm(ctx, null) });
  add.disabled = !keys;
  const body = [h('p', 'muted', 'Every key and account the project depends on: where it lives, who can rotate it, when it was last rotated and when it expires. Names and dates only: the console never holds or shows a key’s value.')];
  if (!keys) body.push(el('div', { class: 'empty muted' }, h('p', null, storeWhy(C.why.keys, 'the register'))));
  else if (!keys.length) {
    const load = btn('Load the starting list', { kind: 'primary', onclick: () => loadStarting(ctx) });
    body.push(el('div', { class: 'empty' }, [h('p', 'muted', `The register is empty. The starting list adds the ${D.STARTING_KEYS.length} names the project is known to use (no values, no dates but the Microsoft secret’s); fill in the dates after.`), load]));
  } else {
    const trs = keys.map((k) => {
      const tr = el('tr', { class: 'clickable', tabindex: '0' }, [
        el('td', { class: 'who' }, [h('b', null, k.name), h('small', 'muted', k.kind || ''), h('small', 'muted sm-only', k.where || '')]),
        el('td', { class: 'hide-sm cc-where', text: k.where || '' }),
        h('td', 'hide-sm', k.rotatedBy || ''),
        h('td', 'hide-sm', D.dateWords(k.lastRotated) || 'not recorded'),
        el('td', {}, expiryChip(ctx, k)),
      ]);
      tr.onclick = () => keyForm(ctx, k); tr.onkeydown = (e) => { if (e.key === 'Enter') keyForm(ctx, k); };
      return tr;
    });
    body.push(table([{ label: 'Key or account' }, { label: 'Where it lives', cls: 'hide-sm' }, { label: 'Who rotates it', cls: 'hide-sm' }, { label: 'Last rotated', cls: 'hide-sm' }, { label: 'Expires' }], trs));
    body.push(h('p', 'note', 'Amber: expires within 60 days. Red: expired. A month alone counts from its first day.'));
  }
  if (ctx.DEMO) body.push(h('p', 'note', 'Sample dates: the names are the project’s, the dates are invented.'));
  const c = card('Keys and tools', body, { actions: [add] });
  c.id = 'cc-keys';
  return c;
}
async function loadStarting(ctx) {
  const C = ctx.S.costs;
  if (!(await ctx.ui.confirmDialog({ title: 'Load the starting list?', message: `Adds ${D.STARTING_KEYS.length} names to the register: ${D.STARTING_KEYS.map((k) => k.name).join(', ')}. No values. You can edit or remove each after.`, okText: 'Load them' }))) return;
  if (ctx.DEMO) { C.keys = D.STARTING_KEYS.map((k) => ({ id: D.keyId(k.name), ...k, by: 'owner@example.com', at: new Date().toISOString() })); ctx.render(); return; }
  const r = await D.saveStartingKeys({ projectId: ctx.S.projectId, account: ctx.S.account, have: C.keys || [] });
  ctx.ui.toast(r.ok ? `${r.added} added` : 'Not loaded', { kind: r.ok ? 'info' : 'error', body: r.ok ? '' : (r.why === 'denied' ? 'The rules refused it (admins only).' : r.why) });
  if (r.ok) await reloadKeys(ctx);
}
async function reloadKeys(ctx) {
  const C = ctx.S.costs;
  try { C.keys = await D.listKeys({ projectId: ctx.S.projectId, account: ctx.S.account }); delete C.why.keys; } catch (err) { C.why.keys = err?.code === 'denied' ? 'denied' : err.message; }
  ctx.render();
}
function keyForm(ctx, k) {
  const { el } = ctx.ui;
  const { btn } = ctx.kit;
  const C = ctx.S.costs;
  const input = (f, attrs = {}) => el('input', { class: 'input', type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: String(D.KEY_LIMITS[f]), value: k?.[f] || '', ...attrs });
  const f = {
    name: input('name', { placeholder: 'e.g. the music key (fal)' }), kind: input('kind', { placeholder: 'e.g. GitHub secret' }), where: input('where', { placeholder: 'e.g. GitHub › Settings › Secrets' }),
    rotatedBy: input('rotatedBy', { placeholder: 'e.g. The owner' }), lastRotated: input('lastRotated', { placeholder: 'YYYY-MM-DD' }), expires: input('expires', { placeholder: 'YYYY-MM or YYYY-MM-DD' }),
    note: input('note', { placeholder: 'What it is for' }),
  };
  const msg = el('p', { class: 'note cc-bad', role: 'status' });
  const save = btn(k ? 'Save' : 'Add', { kind: 'primary' });
  const remove = k ? btn('Remove', { kind: 'danger' }) : null;
  const body = [el('p', { class: 'muted', text: 'Names, places and dates only. Never paste a key’s value: the register refuses anything that looks like one.' }),
    el('div', { class: 'cc-form' }, [field(ctx, 'Name', f.name), field(ctx, 'Kind', f.kind), field(ctx, 'Where it lives', f.where), field(ctx, 'Who can rotate it', f.rotatedBy), field(ctx, 'Last rotated', f.lastRotated), field(ctx, 'Expires', f.expires)]),
    field(ctx, 'Note', f.note), msg];
  const { hide } = ctx.ui.modal({ title: k ? k.name : 'Add a key or account', body, foot: [remove, btn('Cancel', { onclick: () => hide() }), save].filter(Boolean) });
  save.onclick = async () => {
    const raw = Object.fromEntries(Object.entries(f).map(([n, i]) => [n, i.value]));
    const { ok, key, why } = D.cleanKey(raw);
    if (!ok) { msg.textContent = why; return; }
    const id = k?.id || D.keyId(key.name);
    if (!k && (C.keys || []).some((x) => x.id === id)) { msg.textContent = 'The register already has a row by that name: open it to change it.'; return; }
    if (!(await ctx.ui.confirmDialog({ title: k ? `Save ${key.name}?` : `Add ${key.name}?`, message: `${key.kind || 'A key'}${key.where ? ` in ${key.where}` : ''}. ${D.expiryWords(key.expires)}.`, okText: k ? 'Save' : 'Add' }))) return;
    hide();
    if (ctx.DEMO) { C.keys = [...(C.keys || []).filter((x) => x.id !== id), { id, ...key, by: 'owner@example.com', at: new Date().toISOString() }].sort((a, b) => a.name.localeCompare(b.name)); ctx.ui.toast('Saved (sample data)'); ctx.render(); return; }
    const r = await D.saveKey({ projectId: ctx.S.projectId, account: ctx.S.account, id, input: raw });
    ctx.ui.toast(r.ok ? 'Saved' : 'Not saved', { kind: r.ok ? 'info' : 'error', body: r.ok ? key.name : (r.why === 'denied' ? 'The rules refused it (admins only).' : r.why) });
    if (r.ok) { void audit('register', key.name, k ? 'saved' : 'added'); await reloadKeys(ctx); }
  };
  if (remove) remove.onclick = async () => {
    if (!(await ctx.ui.confirmDialog({ title: `Remove ${k.name} from the register?`, message: 'Only the register’s row goes. The key itself is not touched: revoke it where it lives if that is what you mean.', okText: 'Remove', danger: true }))) return;
    hide();
    if (ctx.DEMO) { C.keys = C.keys.filter((x) => x.id !== k.id); ctx.ui.toast('Removed (sample data)'); ctx.render(); return; }
    const r = await D.deleteKey({ projectId: ctx.S.projectId, account: ctx.S.account, id: k.id });
    ctx.ui.toast(r.ok ? 'Removed' : 'Not removed', { kind: r.ok ? 'info' : 'error', body: r.ok ? k.name : r.why });
    if (r.ok) { void audit('register', k.name, 'taken out'); await reloadKeys(ctx); }
  };
}

// ---- sign-in -------------------------------------------------------------------------------
function signInCard(ctx) {
  const { el } = ctx.ui;
  const { h, card, bars } = ctx.kit;
  const s = D.signInSummary(ctx.SIGN_IN, ctx.S.visitors);
  const body = [
    h('h3', 'cc-h3', 'Ways in'),
    el('div', { class: 'cc-chips' }, s.providers.map((p) => h('span', 'chip cc-prov', p.label))),
    h('h3', 'cc-h3', 'Authorized domains'),
    el('ul', { class: 'cc-hosts' }, s.hosts.map((x) => h('li', 'mono', x))),
    h('p', 'note', 'Each must stay on Firebase › Authentication › Settings › Authorized domains, or sign-in stops there.'),
    h('h3', 'cc-h3', 'People by sign-in'),
  ];
  if (!s.byMethod) body.push(h('p', 'note', 'Only the owner’s account reads the visitor list.'));
  else {
    body.push(bars(s.byMethod.map(([m, n]) => [ctx.data.methodLabel(m), n]), { unit: 'people' }));
    body.push(h('p', 'note', `${s.emailOnly} of ${s.total} came in with the email alone (an address nobody confirmed). Counts are people who entered a year; Firebase › Authentication › Users lists every account.`));
  }
  return card('Sign-in', body);
}
