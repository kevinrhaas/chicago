/** Guide's source pictures. A catalogue is fetched only after opening the fold.
 * One row per place and record. A shared plate may depict several places. */
import { t } from './strings/index.js';
import { photosTab, yearLabel, creditOf, captionOf } from './photos-tab.js';
import { openPictureViewer } from './pictures.js';
import { ROUTE_YEARS } from './teacher-route.js';

const tr = (key, vars) => t('photos.archive.' + key, vars);
const sceneName = s => s === '1893_downtown' ? tr('downtown') : s === '1893' ? tr('fair') : s;
const foldText = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '');
const webLink = (value, base) => {
  if (!value) return '';
  try {
    const u = new URL(value, base);
    return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
  } catch { return ''; }
};
export function sourceRows(data) {
  if (!data?.by_structure || !ROUTE_YEARS.includes(data.scene)) return [];
  const rows = [];
  for (const id of new Set([...Object.keys(data.by_structure), ...Object.keys(data.fairReferences ?? {})])) {
    const place = data.names?.[id] || data.archiveNames?.[id] || '';
    const { all, links } = photosTab(data, id, Number(data.scene.slice(0, 4)));
    for (const [items, held] of [[all, true], [links, false]]) for (const p of items) {
      const url = webLink(p.url);
      const thumb = held && webLink(p.held?.t, data.image_store?.base_url);
      if (!thumb && !url && !p.title && !p.caption) continue;
      const date = p.date || yearLabel(p);
      const credit = creditOf(p);
      const title = p.exhibit_caption || p.caption || p.title || captionOf(p);
      const search = [place, title, p.title, p.creator, p.holder, date, p.collection, p.kind, p.view].map(foldText).join(' ');
      rows.push({ data, id, p, place, url, thumb, credit, title, date, search });
    }
  }
  return rows.sort((a,b) => Number(!!b.thumb) - Number(!!a.thumb) || a.place.localeCompare(b.place));
}

export function matchingRows(rows, query, mode) {
  const words = foldText(query).trim().split(/\s+/);
  return rows.filter(r => (mode === 'all' || (mode === 'images') === !!r.thumb)
    && words.every(w => r.search.includes(w)));
}

export function sourceBrowser(doc, ctx) {
  const scene = String(ctx.scene?.id ?? ctx.scene);
  const make = (tag, text, cls) => {
    const el = doc.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    if (tag === 'button') el.type = 'button';
    return el;
  };
  const root = make('details', '', 'nav-faq-item source-browser');
  const form = make('div', '', 'source-controls');
  const select = (label, options) => {
    const field = make('select');
    field.setAttribute('aria-label', tr(label));
    for (const [v, title] of options) {
      const o = make('option', title); o.value = v; field.append(o);
    }
    form.append(field);
    return field;
  };
  const years = select('scene', [['all', tr('years')], ...ROUTE_YEARS.map(s => [s, sceneName(s)])]);
  years.value = ROUTE_YEARS.includes(scene) ? scene : 'all';
  const mode = select('show', ['all','images','links'].map(k => [k, tr(k)]));
  const search = make('input');
  search.type = 'search'; search.placeholder = tr('search'); search.setAttribute('aria-label', tr('search'));
  form.append(search);
  const status = make('p', '', 'nav-sub');
  status.setAttribute('role', 'status');
  const list = make('div', '', 'source-list');
  const retry = make('button', tr('retry'), 'setting-button');
  const more = make('button', tr('more'), 'setting-button');
  more.hidden = retry.hidden = true;
  root.append(make('summary', tr('title')), form, status, retry, list, more);
  let generation = 0, rows = [], failed = [], offset = 0, loaded = false;
  const PAGE = 8;
  function tile(r) {
    const box = make('div', '', 'source-entry');
    const button = (text, action) => {
      const b = make('button', text, 'setting-button'); b.addEventListener('click', action); box.append(b); return b;
    };
    box.append(make('strong', [sceneName(r.data.scene), r.place].filter(Boolean).join(' · ')));
    if (r.thumb) {
      const view = button(tr('open'), () => openPictureViewer(r.data, r.id, r.p.at));
      view.className = 'source-thumb';
      view.setAttribute('aria-label', t('photos.open', { caption: r.title }));
      const img = make('img');
      img.loading = 'lazy'; img.alt = ''; img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => { img.remove(); view.textContent = tr('open'); });
      img.src = r.thumb; view.replaceChildren(img);
    }
    box.append(make('div', r.title), make('small', [r.date, r.credit, r.p.rights].filter(Boolean).join(' · '), 'nav-sub'));
    if (r.url) {
      const a = make('a', tr('source')); a.href = r.url; a.rel = 'noopener noreferrer'; a.target = '_blank'; box.append(a);
    }
    if (r.data.scene === scene && ctx.actions.record?.(r.id)?.sidecar) {
      button(tr('inspect'), () => ctx.actions.inspectPicture(r.id, r.thumb ? r.p.id : null));
    }
    return box;
  }
  function paint(append = false) {
    if (!loaded) return;
    const hits = matchingRows(rows, search.value, mode.value);
    if (!append) { list.replaceChildren(); offset = 0; }
    const next = hits.slice(offset, offset + PAGE).map(tile);
    list.append(...next); offset += next.length; more.hidden = offset >= hits.length;
    status.textContent = [hits.length ? tr('count', { shown: offset, total: hits.length }) : tr('none'),
      failed.length ? tr('offline', { scenes: failed.map(sceneName).join(', ') }) : ''].filter(Boolean).join(' ');
    if (append) next[0]?.querySelector('button,a')?.focus();
  }
  async function load() {
    const stamp = ++generation;
    loaded = false; rows = []; failed = []; list.replaceChildren(); more.hidden = retry.hidden = true;
    status.textContent = tr('loading');
    const picks = years.value === 'all' ? ROUTE_YEARS : [years.value];
    const results = await Promise.all(picks.map(async id => {
      try {
        const data = await ctx.actions.sourcePictures(id);
        return data?.scene === id && data.by_structure ? sourceRows(data) : null;
      } catch { return null; }
    }));
    if (stamp !== generation) return;
    results.forEach((batch, i) => { if (batch) rows.push(...batch); else failed.push(picks[i]); });
    loaded = true; retry.hidden = !failed.length; paint();
  }
  root.addEventListener('toggle', () => {
    if (root.open) void load();
    else { generation++; loaded = false; rows = []; list.replaceChildren(); }
  });
  years.addEventListener('change', load); retry.addEventListener('click', load);
  mode.addEventListener('change', () => paint()); search.addEventListener('input', () => paint());
  more.addEventListener('click', () => paint(true));
  return root;
}
