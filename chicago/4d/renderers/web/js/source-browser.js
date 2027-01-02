/** Guide's source pictures. A catalogue is fetched only after opening the fold.
 * One row per place and record. A shared plate may depict several places. */
import { t } from './strings/index.js';
import { photosTab, storeUrl, yearLabel, mediumOf, referenceOnly, creditOf, captionOf } from './photos-tab.js';
import { openPictureViewer } from './pictures.js';
import { readingPanel } from './source-reading.js';
import { districtName1893, is1893 } from './districts-1893.js';
import { ROUTE_YEARS } from './teacher-route.js';

// Remember the originating row only when leaving for Inspect. No image data is cached.
const returning = new WeakMap();
const tr = (key, vars) => t('photos.archive.' + key, vars);
const sceneName = s => is1893(s) ? tr(districtName1893(s)) : s;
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
  for (const id of new Set([...Object.keys(data.by_structure), ...Object.keys(data.fairReferences ?? {}), ...Object.keys(data.documents ?? {})])) {
    const place = data.names?.[id] || data.archiveNames?.[id] || '';
    const { all, links } = photosTab(data, id, Number(data.scene.slice(0, 4)));
    for (const [items, held] of [[all, true], [links, false], [data.documents?.[id] ?? [], false]]) for (const p of items) {
      const url = webLink(p.url);
      const thumb = held && storeUrl(data, p.held?.t);
      if (!thumb && !url && !p.title && !p.caption) continue;
      const date = p.date || yearLabel(p);
      const credit = creditOf(p);
      const title = p.exhibit_caption || p.caption || p.title || captionOf(p);
      const medium = mediumOf(p), collection = p.collection || p.holder || '';
      const document = ['MAP', 'DOCUMENT'].includes(p.kind);
      const label = document ? medium : !thumb ? tr('links') : referenceOnly(p) ? tr('reference') : tr('images');
      const later = p.years?.[0] > Number(data.scene.slice(0, 4)) ? tr('later', {year: data.scene.slice(0, 4)}) : '';
      const search = [place, title, p.title, p.creator, p.holder, date, yearLabel(p), collection, medium,
        p.kind, p.view, p.caption, p.excerpt, p.rights, label, later].map(foldText).join(' ');
      rows.push({ data, id, p, place, url, thumb, credit, title, date, search, document, medium, collection, label, later });
    }
  }
  // Introduce different subjects before repeating one plate attached to many structures.
  const seen = new Set();
  for (const row of rows) {
    row.repeat = row.thumb && seen.has(row.thumb) ? 1 : 0;
    if (row.thumb) seen.add(row.thumb);
  }
  return rows.sort((a,b) => Number(!!b.thumb) - Number(!!a.thumb) || Number(!!b.p.reading) - Number(!!a.p.reading) || a.repeat - b.repeat || a.place.localeCompare(b.place));
}

export function matchingRows(rows, query, mode, filters = {}) {
  const words = foldText(query).trim().split(/\s+/);
  return rows.filter(r => (mode === 'all' || (mode === 'documents' && r.document)
    || (mode === 'links' && !r.document && !r.thumb) || (mode === 'images' && r.thumb)
    || (mode === 'reference' && r.thumb && referenceOnly(r.p)))
    && Object.entries(filters).every(([key, value]) => !value || value === r[key])
    && words.every(w => r.search.includes(w)));
}

export function sourceBrowser(doc, ctx) {
  const scene = String(ctx.scene?.id ?? ctx.scene);
  let resume = returning.get(doc);
  if (resume?.scene !== scene) resume = null;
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
  const mode = select('show', ['all','images','reference','links','documents'].map(k => [k, tr(k)]));
  const search = make('input');
  search.type = 'search'; search.placeholder = tr('search'); search.setAttribute('aria-label', tr('search'));
  form.append(search);
  const facets = Object.fromEntries(['place', 'medium', 'collection'].map(k => [k, select(k, [['', tr(k)]])]));
  const filters = () => Object.fromEntries(Object.entries(facets).map(([k, el]) => [k, el.value]));
  function updateFacets(rows) {
    for (const [key, field] of Object.entries(facets)) {
      const selected = resume?.filters[key] ?? field.value;
      const choices = [...new Set(rows.map(r => r[key]).filter(Boolean))].sort((a,b) => a.localeCompare(b));
      field.replaceChildren(...['', ...choices].map(value => {
        const option = make('option', value || tr(key));
        option.value = value;
        return option;
      }));
      field.value = choices.includes(selected) ? selected : '';
    }
  }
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
    const credits = [r.p.creator, r.p.holder, r.p.collection, r.p.rights].filter(Boolean);
    box.append(make('div', r.title),
      make('small', [...new Set([r.label, r.medium, r.date, r.later].filter(Boolean))].join(' · '), 'nav-sub'),
      make('small', [...new Set(credits)].join(' · '), 'nav-sub'));
    if (r.p.reading) {
      const reading = readingPanel(doc, r.data, r.data.scene, r.id);
      if (reading) box.append(reading);
    }
    if (r.url) {
      const a = make('a', tr('source')); a.href = r.url; a.rel = 'noopener noreferrer'; a.target = '_blank'; box.append(a);
    }
    if (r.id && r.data.scene === scene && ctx.actions.record?.(r.id)?.sidecar) {
      const inspect = button(tr('inspect'), () => {
        returning.set(doc, { scene, year: years.value, mode: mode.value, query: search.value, filters: filters(),
          id: r.id, picture: r.p.id });
        ctx.actions.inspectPicture(r.id, r.thumb ? r.p.id : null);
      });
      if (resume && r.id === resume.id && r.p.id === resume.picture) {
        doc.defaultView?.requestAnimationFrame?.(() => {
          if (inspect.isConnected && root.open) {
            inspect.focus({ preventScroll: true });
            inspect.scrollIntoView({ block: 'center' });
          }
        });
      }
    }
    return box;
  }
  function paint(append = false) {
    if (!loaded) return;
    const hits = matchingRows(rows, search.value, mode.value, filters());
    if (!append) { list.replaceChildren(); offset = 0; }
    const target = resume ? hits.findIndex(r => r.data.scene === scene && r.id === resume.id && r.p.id === resume.picture) : -1;
    const next = hits.slice(offset, Math.max(offset + PAGE, target + 1)).map(tile);
    if (resume) { returning.delete(doc); resume = null; }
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
    updateFacets(rows);
    loaded = true; retry.hidden = !failed.length; paint();
  }
  root.addEventListener('toggle', () => {
    if (root.open) void load();
    else { generation++; loaded = false; rows = []; list.replaceChildren(); }
  });
  years.addEventListener('change', load); retry.addEventListener('click', load);
  if (resume) {
    years.value = resume.year;
    mode.value = resume.mode;
    search.value = resume.query;
    root.open = true;
  }
  for (const field of Object.values(facets)) field.addEventListener('change', () => paint());
  mode.addEventListener('change', () => paint()); search.addEventListener('input', () => paint());
  more.addEventListener('click', () => paint(true));
  return root;
}
