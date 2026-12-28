/**
 * T-3956 (owner, 2026-12-01: "add a preview for Mac and pc … don't forget to update the
 * console with all of this"): the console's Downloads page, a phase module (see js/console.js
 * PHASES). The Mac and PC preview: the published builds, the people asking for it (Let in or
 * Remove, each asked first and written to the audit log), the people who have it, and the
 * download links handed out, by build and by week. Data and calls: js/preview-data.js.
 */
import * as P from './preview-data.js';
import { RIGHT_WORD } from './launch-rights.js';
import { audit } from './console-audit.js';
import { isArchived, openOnly, sideOf, viewOf, viewSwitch, archiveButton, archivedNote } from './console-archived.js';

/** A preview ask's id for archiving: the address and the time asked, so asking again shows again. */
const askId = (a) => `${a.email} ${a.at}`;
const openAsks = (ctx, asks) => openOnly(ctx.S, 'previewlist', asks, askId);

const D0 = () => ({ builds: null, asks: null, downloads: null, why: {} });
const storeWhy = (why, what) => (why === 'refused' || why === 'denied'
  ? `Only staff can read ${what}. If you are staff, the rules for it may not be published yet (they publish when docs/SIGN-IN.md reaches dev).`
  : `Could not read ${what}: ${why}.`);

const downloads = {
  sections: [{ key: 'downloads', label: 'Downloads', icon: 'download', after: 'cloud' }],
  subs: { downloads: 'The Mac and PC preview: builds, its waitlist, who has it' },

  async load(ctx) {
    const { S } = ctx;
    const Dl = S.preview = D0();
    const args = { projectId: S.projectId, account: S.account };
    const take = async (k, call, field) => { const r = await call(args); if (r.ok) Dl[k] = r[field]; else Dl.why[k] = r.why; };
    await Promise.all([take('builds', P.listBuilds, 'builds'), take('asks', P.listAsks, 'asks'), take('downloads', P.listDownloads, 'downloads')]);
  },

  async demo(ctx) { ctx.S.preview = { ...D0(), ...P.demoPreview() }; },

  attention(ctx) {
    const asks = openAsks(ctx, ctx.S.preview?.asks);
    return asks?.length ? [['info', `${asks.length} ${asks.length === 1 ? 'person is' : 'people are'} on the preview waitlist.`, 'downloads']] : [];
  },

  tiles(ctx) {
    const Dl = ctx.S.preview;
    if (!Dl) return [];
    const asks = openAsks(ctx, Dl.asks);
    return [ctx.kit.stat({ k: 'Preview', v: asks ? String(asks.length) : '?', d: asks ? (asks.length ? 'on the preview waitlist' : 'nobody waiting') : 'not read', tone: asks?.length ? 'tone-warn' : '', go: () => ctx.nav('downloads') })];
  },

  /** In a person's panel: whether they have the preview, asked for it, and their downloads. */
  personExtras(ctx, p) {
    const Dl = ctx.S.preview;
    if (!Dl || !p.email) return null;
    const { el } = ctx.ui;
    const { h } = ctx.kit;
    const ask = (Dl.asks || []).find((a) => a.email === p.email);
    const mine = (Dl.downloads || []).filter((d) => d.email === p.email);
    const has = (p.rights || []).includes('preview');
    const line = has ? 'Has the Mac and PC preview.' : ask ? `On the preview waitlist (${P.PLATFORM_WORD[ask.platform]}) since ${ctx.data.when(ask.at)}.` : 'No preview.';
    return el('section', { class: 'panel-sec' }, [h('h3', null, 'Mac and PC preview'), h('p', null, line),
      mine.length ? h('p', 'muted', `${mine.length} download${mine.length === 1 ? '' : 's'}, the last ${ctx.data.when(mine[0].at)}.`) : null].filter(Boolean));
  },

  views: {
    downloads: (ctx) => {
      const Dl = ctx.S.preview || D0();
      return [tiles(ctx, Dl), buildsCard(ctx, Dl), asksCard(ctx, Dl), ctx.ui.el('div', { class: 'grid cc-two' }, [haveCard(ctx, Dl), weeksCard(ctx, Dl)]), howCard(ctx)];
    },
  },
};
export default downloads;

function tiles(ctx, Dl) {
  const { stat } = ctx.kit;
  const latest = P.latestBuilds(Dl.builds || []);
  const have = (ctx.S.access || []).filter((p) => p.rights.includes('preview')).length;
  const week = (Dl.downloads || []).filter((d) => Date.parse(d.at) > Date.now() - 7 * 86400000).length;
  const go = (id) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return ctx.ui.el('div', { class: 'grid stats' }, [
    stat({ k: 'Mac build', v: latest.mac ? latest.mac.version || '?' : 'none', d: latest.mac ? `${P.sizeWords(latest.mac.bytes)} · ${latest.mac.signed ? 'signed' : 'not signed yet'}` : Dl.builds ? 'not published yet' : 'not read', go: go('dl-builds') }),
    stat({ k: 'PC build', v: latest.pc ? latest.pc.version || '?' : 'none', d: latest.pc ? `${P.sizeWords(latest.pc.bytes)} · ${latest.pc.signed ? 'signed' : 'not signed'}` : Dl.builds ? 'not published yet' : 'not read', go: go('dl-builds') }),
    stat({ k: 'Waitlist', v: Dl.asks ? String(openAsks(ctx, Dl.asks).length) : '?', d: 'waiting for the preview', tone: openAsks(ctx, Dl.asks)?.length ? 'tone-warn' : '', go: go('dl-asks') }),
    stat({ k: 'Have it', v: ctx.S.access ? String(have) : '?', d: `downloads this week: ${Dl.downloads ? week : '?'}`, tone: have ? 'tone-live' : '', go: go('dl-have') }),
  ]);
}

function buildsCard(ctx, Dl) {
  const { el } = ctx.ui;
  const { card, table, h } = ctx.kit;
  const counts = P.downloadsByBuild(Dl.downloads || []);
  const now = Object.values(P.yearBuilds(Dl.builds || [])).flat().map((b) => b.id);
  const rows = (Dl.builds || []).map((b) => el('tr', {}, [
    el('td', {}, [h('b', null, `${b.year} ${P.PLATFORM_WORD[b.platform] || b.platform}`), now.includes(b.id) ? h('span', 'chip r-preview', 'Current') : null, b.withdrawn ? h('span', 'chip', 'Withdrawn') : null].filter(Boolean)),
    el('td', { text: b.version || '—' }),
    el('td', { class: 'mono', text: b.sha ? b.sha.slice(0, 9) : '—', title: b.sha || null }),
    el('td', { text: P.sizeWords(b.bytes) || '—' }),
    el('td', { text: b.signed ? 'Signed' : 'Not signed' }),
    el('td', { text: ctx.data.when(b.at) }),
    el('td', { class: 'num', text: String(counts[b.id] || 0) }),
    el('td', { class: 'muted', text: b.notes || '' }),
  ]));
  return el('div', { id: 'dl-builds' }, card('Builds', [
    Dl.builds ? table([{ label: 'Platform' }, { label: 'Version' }, { label: 'Source' }, { label: 'Size' }, { label: 'Signing' }, { label: 'Published' }, { label: 'Downloads', cls: 'num' }, { label: 'Notes' }], rows,
      { empty: 'No build is published yet. tools/publish_preview.mjs uploads one to the private bucket and lists it here.' }) : ctx.kit.unreadable(Dl.why.builds),
    Dl.why.builds && Dl.why.builds !== 'refused' ? h('p', 'muted', storeWhy(Dl.why.builds, 'the builds')) : null,
  ].filter(Boolean)));
}

function asksCard(ctx, Dl) {
  const { el } = ctx.ui;
  const { card, table, h, btn } = ctx.kit;
  // Archive files an ask away without answering it; a later ask (a new time) shows again.
  const side = sideOf(ctx.S, 'previewlist', Dl.asks || [], (a) => isArchived(ctx.S, 'previewlist', askId(a)));
  const rows = side.shown.map((a) => el('tr', {}, [
    el('td', {}, [h('b', null, a.name || a.email), a.name ? h('div', 'muted', a.email) : null].filter(Boolean)),
    el('td', { text: P.PLATFORM_WORD[a.platform] || 'Mac and PC' }),
    el('td', { text: a.device || '—' }),
    el('td', { text: a.site === 'dev' ? 'Dev' : 'Live' }),
    el('td', { text: ctx.data.when(a.at) }),
    el('td', { class: 'acts' }, [btn('Let in', { kind: 'primary', onclick: () => letIn(ctx, a) }), btn('Remove', { kind: 'danger', onclick: () => drop(ctx, a) }), archiveButton(ctx, 'previewlist', askId(a), { compact: true })]),
  ]));
  return el('div', { id: 'dl-asks' }, card('Preview waitlist', [
    viewOf(ctx.S, 'previewlist') === 'archived' ? archivedNote(ctx) : null,
    h('p', 'muted', 'People who joined the preview waitlist on the launch page, oldest first, as the cloud waitlist is on the People page. Let in gives them the Mac and PC preview right and emails them; they then see Download on the launch page.'),
    Dl.asks ? table([{ label: 'Who' }, { label: 'Wants' }, { label: 'Asked from' }, { label: 'Site' }, { label: 'Asked' }, { label: '' }], rows, { empty: viewOf(ctx.S, 'previewlist') === 'archived' ? 'Nobody on the waitlist is archived.' : 'Nobody is waiting.' })
      : h('p', 'muted', storeWhy(Dl.why.asks || 'not read', 'the preview waitlist')),
  ].filter(Boolean), { actions: Dl.asks ? [viewSwitch(ctx, 'previewlist', side)] : [] }));
}

function haveCard(ctx, Dl) {
  const { el } = ctx.ui;
  const { card, h } = ctx.kit;
  const people = (ctx.S.access || []).filter((p) => p.rights.includes('preview'));
  const last = {};
  for (const d of Dl.downloads || []) if (!last[d.email]) last[d.email] = d;
  const ul = el('ul', { class: 'plain' }, people.length ? people.map((p) => el('li', {}, [h('b', null, p.email),
    h('span', 'muted', ` · ${last[p.email] ? `last download ${ctx.data.when(last[p.email].at)} (${last[p.email].version || last[p.email].build})` : 'no download yet'}${p.note ? ` · ${p.note}` : ''}`)]))
    : [h('li', 'muted', ctx.S.access ? `Nobody has the ${RIGHT_WORD.preview} yet. Admins and the owner can always download.` : 'Rights not read.')]);
  return el('div', { id: 'dl-have' }, card('Have the preview', [ul, h('p', 'muted', 'To give or take it away by hand, open the person on the People page.')]));
}

function weeksCard(ctx, Dl) {
  const { card, columns, h } = ctx.kit;
  if (!Dl.downloads) return card('Downloads by week', [h('p', 'muted', storeWhy(Dl.why.downloads || 'not read', 'the downloads'))]);
  return card('Downloads by week', [columns(P.downloadsByWeek(Dl.downloads), { unit: 'downloads' }), h('p', 'muted', 'Each is one hour-long link handed out; a link someone did not finish still counts.')]);
}

function howCard(ctx) {
  const { card, h } = ctx.kit;
  const { el } = ctx.ui;
  return card('How the preview is handed out', [el('ul', { class: 'plan' }, [
    h('li', null, 'Builds live in a private Google Cloud bucket (chicago-4d-preview), never on the public site.'),
    h('li', null, 'Someone with the preview presses Download; the chicagoDownload function checks their right and block and hands them a link that works for one hour (at most ten a day).'),
    h('li', null, 'Mac builds open with a normal double-click once they are signed and notarized (T-3957). Until then Mac downloads are test builds for people you trust.'),
    h('li', null, 'PC builds come from the Windows build machine (T-3958). Unsigned, Windows asks once: More info, then Run anyway.'),
  ])]);
}

async function letIn(ctx, a) {
  const { confirmDialog, toast } = ctx.ui;
  if (!(await confirmDialog({ title: `Let ${a.email} in to the preview?`, message: `They get the Mac and PC preview now and leave the preview waitlist.${ctx.MAIL_ON ? ' They are emailed an invitation.' : ''}`, okText: 'Let in' }))) return;
  if (ctx.DEMO) { toast('Let in (sample data)', { body: a.email }); return; }
  const out = await P.letInPreview({ projectId: ctx.S.projectId, account: ctx.S.account, email: a.email, invite: ctx.MAIL_ON ? { site: ctx.siteHere() } : null });
  toast(out.ok ? `${a.email} has the preview now` : 'Not done', { kind: out.ok ? 'info' : 'error', body: out.ok ? '' : out.why });
  if (out.ok) { void audit('let-in', a.email, RIGHT_WORD.preview); await ctx.refresh(); }
}
async function drop(ctx, a) {
  const { confirmDialog, toast } = ctx.ui;
  if (!(await confirmDialog({ title: `Remove ${a.email} from the preview waitlist?`, message: 'They are not told. They can ask again from the launch page.', okText: 'Remove', danger: true }))) return;
  if (ctx.DEMO) { toast('Removed (sample data)', { body: a.email }); return; }
  const out = await P.leavePreview({ projectId: ctx.S.projectId, account: ctx.S.account, email: a.email });
  toast(out.ok ? `${a.email} is off the preview waitlist` : 'Not done', { kind: out.ok ? 'info' : 'error', body: out.ok ? '' : out.why });
  if (out.ok) { void audit('waitlist-remove', a.email, 'preview waitlist'); await ctx.refresh(); }
}
