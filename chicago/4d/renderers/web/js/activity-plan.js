// SPDX-License-Identifier: GPL-3.0-or-later
// Read the mounted routes when the fold opens. No second list of Treks to keep up to date.
import { t } from './strings/index.js';
import './strings/guide-about.js';
import { fireworkWindow, WILD_WEST_SHOWS, sellingTickets, FERRIS_TICKET_HOURS } from './showtimes-1893.js';

const tr = (key, vars) => t('guide-about.visit.plan.' + key, vars);
const clock = m => [Math.floor(m / 60) % 24, Math.floor(m % 60)].map(v => String(v).padStart(2, '0')).join(':');

export function fairHours(date, hour) {
  const { season, afternoon, evening } = WILD_WEST_SHOWS;
  const shows = date >= season[0] && date <= season[1] ? [afternoon, evening] : [];
  const minute = Math.floor(hour * 60);
  return {
    shows: shows.map(s => clock(s[1])),
    performing: shows.some(s => s[1] <= minute && minute < s[2]),
    fireworks: fireworkWindow(date),
    tickets: sellingTickets(hour),
  };
}

export function activityPlan(doc, actions, scene) {
  function el(tag, copy, cl) {
    const n = doc.createElement(tag);
    if (copy) n.textContent = copy;
    if (cl) n.className = cl;
    return n;
  }
  function button(copy, fn) {
    const b = el('button', copy, 'setting-button');
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  const fold = el('details', '', 'nav-faq-item visit-plan');
  const content = el('div', '', 'visit-plan-body');
  const note = copy => el('p', copy, 'nav-sub');
  fold.append(el('summary', tr('title')), content);
  function schedule() {
    const now = actions.visitState?.();
    if (!now?.date || !Number.isFinite(now.hour)) return;
    const date = now.date.slice(0, 10);
    const { shows, fireworks, tickets, performing } = fairHours(date, now.hour);
    content.append(el('strong', date + ' · ' + clock(now.hour * 60)), note(tr('times')));
    const place = (title, id, description) => content.append(
      button(tr(title), () => actions.visitAnchor(id)), note(description));
    place('wheel', 'jaunt_ferris_wheel_site', tr(tickets ? 'open' : 'closed') + ' ' +
      tr('booth', { hours: FERRIS_TICKET_HOURS.map(h => clock(60 * h)).join('–') }));
    if (shows.length) place('show', 'wild_west_show',
      (performing ? tr('now') + ' ' : '') + tr('starts', { times: shows.join(' · ') }));
    place('pier', 'great_landing_pier_approach', fireworks
      ? tr('fireworks', { times: fireworks.join('–') }) : tr('dark'));
  }
  function routes(list) {
    const select = el('select');
    const label = el('label', tr('route'));
    label.append(select);
    for (const k of list) {
      const option = el('option', k.title);
      option.value = k.id;
      select.append(option);
    }
    const preview = el('div', '', 'visit-preview');
    preview.setAttribute('aria-live', 'polite');
    function show() {
      const k = list.find(item => item.id === select.value) ?? list[0];
      const rides = [...new Set(k.goals.filter(g => g.kind === 'board').map(g => tr(g.vehicle)))];
      preview.replaceChildren(el('strong', tr('length', { minutes: k.minutes, count: k.goals.length })),
        el('p', k.start.label), note(k.start.how), note(rides.length ? tr('board', { rides: rides.join(', ') }) : tr('walk')));
      if (actions.startVisitTrek) {
        const status = note('');
        const go = button(tr('start'), () => {
          if (actions.startVisitTrek(k.id) === false) status.textContent = tr('busy');
        });
        preview.append(go, status);
      }
    }
    select.addEventListener('change', show);
    show();
    content.append(label, preview, note(tr('exit')));
  }
  function render() {
    if (!fold.open) return;
    content.replaceChildren();
    if (scene === '1893') schedule();
    if (actions.visitClock) content.append(button(tr('clock'), actions.visitClock));
    if (scene === '1871') {
      for (const mode of actions.roams?.() ?? []) {
        const b = button(tr(mode.id), mode.go);
        if (mode.current) b.setAttribute('aria-current', 'true');
        content.append(b);
      }
      content.append(note(tr('roam')));
    }
    const list = actions.treks?.()?.list;
    if (list?.length) routes(list);
    if (actions.visitJaunts) content.append(button(tr('jaunts'), actions.visitJaunts), note(tr('pace')));
  }
  fold.addEventListener('toggle', render);
  return fold;
}
