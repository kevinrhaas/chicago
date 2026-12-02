/**
 * The console's shared builders (js/console.js and each phase's module): cards, stat tiles,
 * one-series bars and columns, tables and status dots, in Manager's card/stat vocabulary on
 * the vendored Polecat Shell. A phase module gets these on its `ctx.kit`.
 */
import { el } from '../vendor/polecat-shell-0.6.3/ui.js';
import { icon } from '../vendor/polecat-shell-0.6.3/icons.js';

export const h = (tag, cls, text) => el(tag, { class: cls || null, text: text ?? null });
export const btn = (text, { kind = '', ic = '', onclick, title: t } = {}) => el('button', { class: `btn ${kind}`.trim(), type: 'button', title: t || null, html: `${ic ? icon(ic, 16) : ''}<span>${text}</span>`, onclick });
export function card(head, body, { cls = '', actions = [] } = {}) {
  const c = el('section', { class: `card ${cls}`.trim() });
  if (head) c.append(el('div', { class: 'card-head' }, [h('h2', null, head), el('span', { class: 'sp' }), ...actions]));
  c.append(...[].concat(body).filter(Boolean));
  return c;
}
export function stat({ k, v, d, go, tone = '', meter }) {
  const s = el('div', { class: `card stat ${tone} ${go ? 'hover' : ''}`.trim(), role: go ? 'button' : null, tabindex: go ? '0' : null });
  s.append(h('div', 'k', k), h('div', 'v', v), h('div', 'd', d || ''));
  if (meter != null) { const m = el('span', { class: 'meter' }); const i = el('i'); i.style.width = `${Math.min(100, 100 * meter).toFixed(1)}%`; m.append(i); s.append(m); }
  if (go) { s.onclick = () => go(); s.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; }
  return s;
}
/** One series of horizontal bars, single hue, each with its own hover title. */
export function bars(pairs, { unit = 'entries' } = {}) {
  const ul = el('ul', { class: 'bars' });
  if (!pairs.length) { ul.append(h('li', 'none', 'Nothing yet.')); return ul; }
  const max = Math.max(1, ...pairs.map(p => p[1]));
  for (const [label, n] of pairs) {
    const li = el('li', { title: `${label}: ${n} ${unit}` });
    const bar = el('span', { class: 'track' }); const i = el('i'); i.style.width = `${(100 * n / max).toFixed(1)}%`; bar.append(i);
    li.append(h('span', 'lbl', label), bar, h('b', null, String(n)));
    ul.append(li);
  }
  return ul;
}
/** Columns for a run of days (a level over time). */
export function columns(pairs, { unit = 'entries' } = {}) {
  const max = Math.max(1, ...pairs.map(p => p[1]));
  const wrap = el('div', { class: 'cols', role: 'img', 'aria-label': pairs.map(([d, n]) => `${d}: ${n}`).join(', ') });
  for (const [d, n] of pairs) {
    const c = el('div', { class: 'col', title: `${d}: ${n} ${unit}` });
    const bar = el('i'); bar.style.height = `${Math.max(n ? 4 : 0, 100 * n / max).toFixed(1)}%`;
    c.append(h('b', null, n ? String(n) : ''), el('span', { class: 'colbar' }, bar), h('small', null, d.slice(3)));
    wrap.append(c);
  }
  return wrap;
}
export function unreadable(why) {
  return el('div', { class: 'empty muted' }, [h('p', null, why === 'denied' ? 'Only the owner’s account can read this.' : why ? `Could not read this: ${why}.` : 'Not read yet.')]);
}
export function table(cols, rows, { empty = 'Nothing here.' } = {}) {
  const wrap = el('div', { class: 'table-wrap' });
  const t = el('table', { class: 'grid-table' });
  t.append(el('thead', {}, el('tr', {}, cols.map(c => el('th', { class: c.cls || null, text: c.label })))));
  const tb = el('tbody');
  if (!rows.length) tb.append(el('tr', {}, el('td', { colspan: String(cols.length), class: 'muted', text: empty })));
  for (const r of rows) tb.append(r);
  t.append(tb); wrap.append(t);
  return wrap;
}
export const rightChips = (p) => {
  const out = [];
  for (const r of p.rights) out.push(h('span', `chip r-${r}`, ({ cloud: 'Cloud', admin: 'Admin', support: 'Support', viewer: 'Viewer', preview: 'Preview' })[r] || r));
  if (p.waiting) out.push(h('span', 'chip r-wait', 'Waitlist'));
  if (!p.visitor) out.push(h('span', 'chip r-new', 'Not in yet'));
  return out;
};
export const statusDot = (state) => el('span', { class: `dot s-${state}`, 'aria-hidden': 'true' });
export const STATE_WORD = { ok: 'Up', slow: 'Slow', bad: 'Down' };


export function planned(phase, name, lead, items) {
  return [card(name, [h('span', 'chip phase', `Phase ${phase}`), h('p', 'lead', lead), el('ul', { class: 'plan' }, items.map(t => h('li', null, t))), h('p', 'note', 'Planned. Nothing on this page changes anything yet.')], { cls: 'planned' })];
}
