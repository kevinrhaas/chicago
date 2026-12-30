// Highlights use the same named Go to targets as the map. Source comparisons
// keep the camera where it is and open the existing credited image viewer.
import { activityPlan } from './activity-plan.js';
import { readingPanel } from './source-reading.js';
import { t } from './strings/index.js';
import './strings/guide-about.js';
import { photosTab, creditOf } from './photos-tab.js';
import { openPictureViewer } from './pictures.js';

export const highlights = {
  '1812': ['first_fort_gate', 'first_fort_wharf', 'kinzie_house_across_river'],
  '1835': ['forks', 'north_branch_bridge_deck', 'sauganash'],
  '1871': ['sunday_lake_street', 'sunday_water_tower', 'start_court_house'],
  '1893': ['grand_basin_west_bank', 'midway_at_woodlawn', 'great_landing_pier_approach'],
  '1893_downtown': ['congress_alley_elevated_approach', 'state_cable', 'prairie_1800'],
  '1904': ['glessner_house', 'glessner_tour_arch', 'pullman_house'],
  '1933': ['start_avenue_of_flags', 'jaunt_sky_ride_west', 'jaunt_hall_of_science_court'],
};
export const comparisons = {
  '1893': ['agriculture_hall', 'fair-1893-agriculture', 'source-1893-18'],
  '1893_downtown': ['glessner_house', 'a18-rba-taylor-2135-glessner-ne', 'st-randmcnally-1893-p233-west-1700-1800'],
  '1933': ['hall_of_science_1933', 'nby-416377', 'source-1933-28'],
};
const tr = k => t('guide-about.visit.' + k);
const link = u => { try { const url = new URL(u); return url.protocol === 'https:' ? url.href : null; } catch { return null; } };
export function studyPair(doc, scene) {
  if (doc?.scene !== scene || !Object.hasOwn(comparisons, scene)) return null;
  const [site, first, second] = comparisons[scene];
  const group = photosTab(doc, site, Number(scene.slice(0, 4)));
  if (!group) return null;
  const rows = [...group.all, ...group.links];
  return [first, second].map(id => rows.find(r => r.id === id));
}

export function visitGuide(doc, ctx) {
  const scene = String(ctx.scene?.id ?? ctx.scene?.scene_id ?? ctx.scene);
  if (!Object.hasOwn(highlights, scene) || !ctx.actions?.visitAnchor) return null;
  function el(tag, copy, cl = '') {
    const n = doc.createElement(tag);
    if (copy) n.textContent = copy;
    if (cl) n.className = cl;
    return n;
  }
  const button = (label, fn) => {
    const b = el('button', label, 'setting-button'); b.type = 'button';
    b.addEventListener('click', fn); return b;
  };
  const box = el('section', '', 'nav-block visit-guide');
  box.append(el('strong', tr('title'), 'nav-place'), el('p', tr(scene + '.hint'), 'nav-sub'));
  const places = el('div', '', 'visit-actions');
  for (const [i, id] of highlights[scene].entries()) {
    const b = button(tr(scene + '.' + i), () => ctx.actions.visitAnchor(id));
    places.append(b);
  }
  box.append(places, el('p', tr('travel'), 'nav-sub'));
  box.append(el('p', tr(scene + '.jaunt'), 'nav-sub'));
  box.append(activityPlan(doc, ctx.actions, scene));
  if (!Object.hasOwn(comparisons, scene)) return box;
  const fold = el('details', '', 'nav-faq-item');
  const label = k => tr(scene + '.' + k);
  const entries = el('div', '', 'visit-plates');
  const retry = button(tr('retry'), load);
  retry.hidden = true;
  fold.append(el('summary', label('study')), el('p', label('role')), el('p', label('read'), 'nav-sub'), entries, retry);
  if (scene === '1893') {
    const guide = el('a', 'Flinn · 1893 · 51');
    guide.href = 'https://archive.org/details/officialguidetow00flin/page/51/mode/1up';
    guide.target = '_blank'; guide.rel = 'noopener noreferrer'; fold.insertBefore(guide, entries);
  }
  let started = false;
  async function load() {
    if (started) return;
    started = true; retry.hidden = true;
    entries.replaceChildren(el('p', tr('loading'), 'nav-sub'));
    try {
      const data = await ctx.actions.sourcePictures(scene);
      const pair = studyPair(data, scene);
      if (!pair || pair.some(r => !r)) throw Error('incomplete pair');
      const tiles = pair.map(r => {
        const tile = el('div', '', 'visit-plate');
        const src = r.held?.t && data.image_store?.base_url ? link(new URL(r.held.t, data.image_store.base_url).href) : null;
        if (src && Number.isInteger(r.at) && creditOf(r)) {
          const b = button(tr('zoom'), () => openPictureViewer(data, comparisons[scene][0], r.at));
          const image = el('img'); image.alt = r.title; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
          image.addEventListener('error', () => { image.remove(); b.textContent = tr('open'); });
          image.src = src; b.prepend(image); tile.append(b);
        }
        tile.append(el('strong', r.title), el('small', [r.date || r.years?.[0], creditOf(r), r.rights].filter(Boolean).join(' · '), 'nav-sub'));
        if (link(r.url)) {
          const a = el('a', tr('original')); a.href = link(r.url); a.target = '_blank'; a.rel = 'noopener noreferrer'; tile.append(a);
        }
        return tile;
      });
      entries.replaceChildren(...tiles);
      const reading = readingPanel(doc, data, scene);
      if (reading) entries.prepend(reading);
    } catch {
      started = false;
      entries.replaceChildren(el('p', tr('offline'), 'nav-sub')); retry.hidden = false;
    }
  }
  fold.addEventListener('toggle', () => { if (fold.open) void load(); });
  const key = 'chicago4d.study.v1.' + scene;
  const field = el('fieldset'), result = el('p'), note = el('textarea');
  result.setAttribute('role','status');
  const status = el('p', '', 'nav-sub'); status.setAttribute('role', 'status');
  note.rows = 3; note.maxLength = 400; note.placeholder = tr('reason'); note.setAttribute('aria-label', tr('reason'));
  field.append(el('legend', label('question')));
  let selected = '';
  const choices = {};
  const decide = value => {
    selected = value; result.textContent = label(value + '.why'); status.textContent = ''; save.disabled = false;
  };
  for (const value of ['a', 'b']) {
    const option = el('label'), input = el('input');
    input.type = 'radio'; input.name = 'visit-study-' + scene; input.value = value; choices[value] = input;
    input.addEventListener('change', () => decide(value));
    option.append(input, el('span', label(value))); field.append(option);
  }
  const save = button(tr('save'), () => {
    try {
      localStorage.setItem(key, JSON.stringify({ selected, note: note.value.slice(0, 400) }));
      status.textContent = tr('saved'); remove.hidden = false;
    } catch { status.textContent = tr('blocked'); }
  });
  save.disabled = true;
  const remove = button(tr('remove'), () => {
    try { localStorage.removeItem(key); } catch { status.textContent = tr('blocked'); return; }
    if (selected) choices[selected].checked = false;
    selected = note.value = result.textContent = ''; save.disabled = remove.hidden = true;
    status.textContent = tr('removed');
  });
  remove.hidden = true;
  note.addEventListener('input', () => { status.textContent = ''; });
  try {
    const record = JSON.parse(localStorage.getItem(key));
    if (Object.hasOwn(choices, record?.selected) && typeof record.note === 'string') {
      decide(record.selected); choices[selected].checked = true; note.value = record.note.slice(0, 400);
      status.textContent = tr('saved'); remove.hidden = false;
    }
  } catch { /* An unreadable note never blocks a visit. */ }
  fold.append(field, result, note, save, remove, status);
  box.append(fold);
  return box;
}
