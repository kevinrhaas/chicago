/**
 * T-4048 (Kevin, 2026-12-07: "would it be possible to add a search for the settings like there
 * are so many settings now its hard to find one"): a search box at the top of the Settings card.
 *
 * Typing filters EVERY tab at once: each group that holds a match shows under its tab's name,
 * with only the matching rows in it, the words found marked (CSS Custom Highlight API, so no
 * text node is touched and the Spanish layer's observer never sees a write). The rows are the
 * live controls themselves, so a match can be changed right there; Enter (or the phone's Go
 * key) jumps to the first match in its own tab, scrolls to it, flashes it and puts focus on its
 * control. The down arrow walks into the matches, Escape clears the box first and closes the
 * card only once it is empty, and "/" puts focus in the box while Settings is open. A
 * controller reaches the box and every match by focus, as it does every key (controls/gamepad.js).
 *
 * WHAT IT READS. A row's words are what the visitor sees (its label, its choices, the note under
 * it, its title and aria-label), so a Spanish visitor's search reads the Spanish the page shows;
 * with Spanish in force the English each line was translated from is read too, and accents never
 * matter ("musica" finds Música). A few plain words a visitor might try ("volume", "font") are
 * added per control in KEYWORDS.
 *
 * EXPERT MODE. Off Expert, a setting the simple card holds back (a tab in EXPERT_SETTINGS_TABS,
 * anything marked [data-expert], or anything css/skins.css § T-3897 hides) stays hidden, and one
 * quiet line under the box names the matches that wait there with a key to the Expert tab: a
 * kid who searches "units" learns where it is instead of finding nothing, and the simple card
 * stays simple. Which rows are Expert's is read from the stylesheet's own rules at run time, so
 * a setting moved in or out of Expert mode is searched right with no list to keep here.
 *
 * Nothing here is written into index.html (the page sits at the year-door byte floor): the box
 * is made by this module and goes in as the Settings section's first child.
 */
import { EXPERT_SETTINGS_TABS } from './settings-app.js';
import { expertOn } from './researcher.js';
import { t as str, LANG, localeText, entries } from './strings/index.js';
import './strings/settings.js';

/** The CSS Custom Highlight name (css/navigator.css styles `::highlight(settings-search)`). */
export const HIGHLIGHT = 'settings-search';
const MARK = 'data-researcher-mode';
const SEARCH_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>';

/** Words a visitor might type for a control that its label does not say (English, then Spanish). */
export const KEYWORDS = Object.freeze({
  's-theme': 'dark mode night mode colour color tema modo oscuro',
  's-text-size': 'font bigger smaller letters zoom letra grande',
  's-brightness': 'dark light exposure oscuro claro',
  's-fov': 'fov zoom wide angle camara',
  's-look-speed': 'mouse sensitivity camera turn look raton camara',
  's-road-aid': 'streets roads see calles',
  's-sound-master': 'volume loud quiet mute audio volumen silencio',
  's-sound-effects': 'volume noise audio volumen ruido',
  's-sound-ambience': 'volume background audio volumen fondo',
  's-sound-music': 'volume songs audio volumen canciones',
  's-sound-narration': 'volume voice read aloud audio volumen voz',
  's-narrator': 'voice reader voz lector',
  's-detail': 'quality performance lag slow speed fps frame rate calidad rendimiento lento',
  's-quality': 'resolution quality blurry pixels calidad resolucion',
  's-governor': 'performance lag slow fps frame rate rendimiento lento',
  's-antialias': 'jaggies edges quality bordes',
  's-researcher': 'advanced expert pro research avanzado experto',
  's-language': 'spanish english espanol ingles idioma language',
  's-units': 'metric imperial feet meters miles metros pies',
  's-people': 'crowd persons gente multitud',
  's-vehicles': 'horses wagons carriages traffic caballos carretas',
  's-time-of-day': 'clock night day sunset hora noche dia',
  's-season': 'winter summer snow invierno verano nieve',
  's-walkup-cards': 'popup cards people approach tarjetas',
  's-compass': 'heading direction north rumbo norte',
  's-overview-map': 'minimap map mapa',
  's-perf-auto': 'reset default automatic predeterminado',
});

/** Lower case, accents off, one space between words. */
export function fold(text) {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The words of a query, folded. */
export function queryWords(q) {
  return fold(q).split(' ').filter(Boolean);
}

/** Does `haystack` (already folded) hold every word of the query? */
export function matches(haystack, words) {
  return words.length > 0 && words.every((w) => haystack.includes(w));
}

let english = null;
/** With another language in force: the English a line of the page was translated from, by line. */
function englishOf() {
  if (english) return english;
  english = { text: new Map(), keys: new Map() };
  if (LANG === 'en') return english;
  for (const [en, tr] of localeText) if (typeof tr === 'string') english.text.set(tr.trim(), en);
  for (const [key, value] of entries()) english.keys.set(key, value);
  return english;
}

/** Every rule of the page's own stylesheets that hides something until Expert mode is on, as a
 * selector that matches what it hides whichever mode is on now. */
export function expertSelectors(doc = globalThis.document) {
  const out = [];
  const walk = (rules) => {
    for (const r of rules ?? []) {
      if (r.cssRules && !r.selectorText) { walk(r.cssRules); continue; }
      const sel = r.selectorText;
      if (!sel || !sel.includes(`:not([${MARK}])`) || r.style?.display !== 'none') continue;
      const any = sel.replaceAll(`html:not([${MARK}])`, 'html');
      try { doc.documentElement.matches(any); out.push(any); } catch { /* a selector this engine cannot read */ }
    }
  };
  for (const sheet of doc?.styleSheets ?? []) {
    let rules = null;
    try { rules = sheet.cssRules; } catch { continue; } // another origin's sheet
    walk(rules);
  }
  return out;
}

const NOTE = (el) => el.matches?.('p.legend-note, .language-ask');

/**
 * The searchable rows of the Settings section: each group's children after its heading, a note
 * (or the language question) riding with the row above it. Each row:
 * `{ group, pane, els, head, label, text }` where `text` is folded.
 */
export function settingsRows(body) {
  const rows = [];
  const en = englishOf();
  for (const group of body?.querySelectorAll?.(':scope > .settings-group[data-set-pane]') ?? []) {
    const pane = group.dataset.setPane;
    const head = group.querySelector(':scope > h4');
    let row = null;
    for (const el of group.children) {
      if (el === head) continue;
      if (row && NOTE(el)) { row.els.push(el); continue; }
      // A list of rows (Display › Map ring) is searched row by row.
      if (/^(OL|UL)$/.test(el.tagName)) {
        for (const li of el.children) rows.push({ group, pane, els: [li], head, list: el });
        row = null;
        continue;
      }
      row = { group, pane, els: [el], head };
      rows.push(row);
    }
  }
  const tabName = (pane) => str(`settings.tab.${pane}`);
  for (const row of rows) {
    const bits = [];
    const add = (s) => { if (s) bits.push(s); };
    for (const el of row.els) {
      add(el.textContent);
      for (const node of [el, ...el.querySelectorAll('*')]) {
        add(node.getAttribute?.('aria-label'));
        add(node.getAttribute?.('title'));
        if (node.id && KEYWORDS[node.id]) add(KEYWORDS[node.id]);
        const key = node.dataset?.str;
        if (key && en.keys.has(key)) add(en.keys.get(key));
      }
      if (en.text.size) {
        const walker = el.ownerDocument.createTreeWalker(el, 4 /* SHOW_TEXT */);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) add(en.text.get(n.nodeValue.trim()));
      }
    }
    // The group's heading and its tab's name find the whole group ("sound" lists every level).
    row.label = rowLabel(row);
    row.groupText = fold(`${row.head?.textContent ?? ''} ${tabName(row.pane)} ${row.pane}`);
    row.text = fold(bits.join(' '));
  }
  return rows;
}

/** What a row is called, for the Expert line: its label's own words, not its readout. */
export function rowLabel(row) {
  const first = row.els[0];
  const named = first?.querySelector?.(':scope > span, :scope > label > span, h5, :scope > h4') ?? null;
  let words = '';
  if (named) {
    const copy = named.cloneNode(true);
    copy.querySelectorAll?.('b, select, input').forEach((n) => n.remove());
    words = copy.textContent;
  }
  if (!words.trim()) words = first?.getAttribute?.('aria-label') || first?.textContent || '';
  words = words.replace(/\s+/g, ' ').trim();
  if (words.length > 44) words = `${words.slice(0, 42).trim()}…`;
  return words || (row.head?.textContent ?? '').trim();
}

/** Is this row out of sight for a reason of its own (not this tab, not Expert mode)? */
function heldBack(row) {
  for (const el of row.els.slice(0, 1)) {
    for (let e = el; e && e !== row.group; e = e.parentElement) if (e.hidden) return true;
  }
  return false;
}

/**
 * Wire the box. `tabs` is wireSettingsTabs' result (`select`, `paint`, `pane`); `expertTabs` the
 * tabs this page holds for Expert mode. Returns `{ input, run(q), clear(), jump(), hits }` or null
 * without a Settings section.
 */
export function wireSettingsSearch({ doc = globalThis.document, tabs = null, expertTabs = EXPERT_SETTINGS_TABS, isTouch = false } = {}) {
  const body = doc?.querySelector?.('.panel-body[data-panel="settings"]') ?? null;
  if (!body || doc.getElementById('settings-search')) return null;
  const box = doc.createElement('div');
  box.className = 'set-search';
  box.setAttribute('role', 'search');
  box.innerHTML = `<label class="set-search-wrap">${SEARCH_SVG}<span class="visually-hidden set-search-name"></span>`
    + '<input type="search" id="settings-search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"'
    + ' aria-describedby="settings-search-status"></label>'
    + '<p class="legend-note set-search-status" id="settings-search-status" role="status" aria-live="polite"></p>'
    + '<div class="set-search-expert" id="settings-search-expert" hidden><p class="legend-note set-search-expert-text"></p>'
    + '<button type="button" class="setting-button set-search-expert-go"></button></div>';
  const input = box.querySelector('input');
  const status = box.querySelector('.set-search-status');
  const expertBox = box.querySelector('.set-search-expert');
  const expertText = box.querySelector('.set-search-expert-text');
  const expertGo = box.querySelector('.set-search-expert-go');
  box.querySelector('.set-search-name').textContent = str('settings.search.label');
  input.placeholder = str('settings.search.placeholder');
  expertGo.textContent = str('settings.search.expertGo');
  box.classList.toggle('is-touch', !!isTouch);
  body.prepend(box);

  let selectors = null;
  const expertSel = () => (selectors && selectors.length ? selectors : (selectors = expertSelectors(doc)));
  const isExpertRow = (row) => {
    if (expertTabs.includes(row.pane)) return true;
    const el = row.els[0];
    if (el.closest?.('[data-expert]')) return true;
    for (const sel of expertSel()) { try { if (el.closest(sel)) return true; } catch { /* skip */ } }
    return false;
  };

  let hits = [];
  let query = '';
  const highlights = globalThis.CSS?.highlights ?? null;
  const Hl = globalThis.Highlight ?? null;

  function mark(rows, words) {
    if (!highlights || !Hl) return;
    const ranges = [];
    for (const row of rows) for (const el of row.els) {
      const walker = doc.createTreeWalker(el, 4);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const parent = n.parentElement;
        if (!parent || parent.closest('select, option, b')) continue;
        const raw = n.nodeValue;
        // Fold character by character so a match's place in the folded text is its place here.
        const folded = [...raw].map((c) => fold(c) || ' ').join('');
        if (folded.length !== raw.length) continue;
        for (const w of words) {
          for (let at = folded.indexOf(w); at >= 0; at = folded.indexOf(w, at + w.length)) {
            const r = doc.createRange();
            r.setStart(n, at); r.setEnd(n, at + w.length);
            ranges.push(r);
          }
        }
      }
    }
    if (ranges.length) highlights.set(HIGHLIGHT, new Hl(...ranges)); else highlights.delete(HIGHLIGHT);
  }

  function reset() {
    body.removeAttribute('data-searching');
    for (const el of body.querySelectorAll('.set-hit, .set-hit-group, .set-miss')) el.classList.remove('set-hit', 'set-hit-group', 'set-miss');
    for (const g of body.querySelectorAll('.settings-group[data-set-tab-name]')) g.removeAttribute('data-set-tab-name');
    highlights?.delete?.(HIGHLIGHT);
    status.textContent = '';
    expertBox.hidden = true;
    hits = [];
  }

  /** Filter the card to `q`. Returns the rows shown. */
  function run(q = input.value) {
    query = String(q ?? '');
    const words = queryWords(query);
    reset();
    if (!words.length) { tabs?.paint?.(); return hits; }
    body.setAttribute('data-searching', '');
    const expert = expertOn(doc);
    const shown = [];
    const waiting = [];
    const rows = settingsRows(body);
    for (const row of rows) {
      if (heldBack(row)) continue;
      const hay = `${row.text} ${row.groupText}`;
      if (!matches(hay, words)) continue;
      if (!expert && isExpertRow(row)) { waiting.push(row); continue; }
      shown.push(row);
    }
    for (const row of shown) {
      row.group.classList.add('set-hit-group');
      // The tab's name over the group, unless the group's heading already says it ("Sound").
      const tab = str(`settings.tab.${row.pane}`);
      if (fold(tab) !== fold(row.head?.textContent)) row.group.setAttribute('data-set-tab-name', tab);
      for (const el of row.els) el.classList.add('set-hit');
    }
    for (const row of rows) {
      if (!row.group.classList.contains('set-hit-group') || shown.includes(row)) continue;
      for (const el of row.els) el.classList.add('set-miss');
    }
    for (const list of new Set(rows.map((r) => r.list).filter(Boolean))) {
      if (!list.querySelector(':scope > .set-hit')) list.classList.add('set-miss');
    }
    // A row the page keeps out of sight some other way (a dev-only reading, a phone-only key)
    // takes no place in the count once laid out.
    hits = shown.filter((row) => row.els[0].getClientRects().length > 0);
    for (const row of shown) if (!hits.includes(row)) row.els.forEach((el) => el.classList.add('set-miss'));
    for (const g of body.querySelectorAll('.set-hit-group')) if (!g.querySelector('.set-hit:not(.set-miss)')) g.classList.remove('set-hit-group');
    mark(hits, words);
    const n = hits.length;
    status.textContent = n === 0 ? str('settings.search.none', { q: query.trim() })
      : n === 1 ? str('settings.search.one') : str('settings.search.count', { n });
    const names = [...new Set(waiting.map((r) => r.label).filter(Boolean))];
    expertBox.hidden = names.length === 0;
    if (names.length) {
      const list = names.length > 4 ? [...names.slice(0, 4), str('settings.search.more', { n: names.length - 4 })] : names;
      expertText.textContent = str('settings.search.expert', { names: list.join(', ') });
    }
    return hits;
  }

  function clear({ focus = false } = {}) {
    input.value = '';
    run('');
    if (focus) input.focus({ preventScroll: true });
  }

  const focusable = 'input:not([type="hidden"]):not([disabled]), select:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
  /** Go to a row in its own tab: the search ends, the tab opens, the row is shown and flashes. */
  function jump(row = hits[0]) {
    if (!row) return false;
    const target = row.els[0];
    input.value = '';
    run('');
    tabs?.select?.(row.pane);
    const control = target.matches?.(focusable) ? target : target.querySelector?.(focusable);
    try { target.scrollIntoView({ block: 'center' }); } catch { target.scrollIntoView?.(); }
    target.classList.remove('set-flash');
    void target.offsetWidth;
    target.classList.add('set-flash');
    globalThis.setTimeout?.(() => target.classList.remove('set-flash'), 1800);
    control?.focus?.({ preventScroll: true });
    return true;
  }

  input.addEventListener('input', () => run());
  input.addEventListener('search', () => { if (!input.value) run(''); }); // the box's own clear key
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) {
      e.preventDefault();
      e.stopPropagation();
      clear({ focus: true });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (hits.length) jump();
    } else if (e.key === 'ArrowDown' && hits.length) {
      const first = hits.flatMap((r) => r.els).map((el) => (el.matches(focusable) ? el : el.querySelector(focusable))).find(Boolean);
      if (first) { e.preventDefault(); first.focus(); }
    }
  });
  expertGo.addEventListener('click', () => { clear(); tabs?.select?.('research'); doc.getElementById('s-researcher')?.focus?.({ preventScroll: true }); });
  // A tab picked while searching is the visitor leaving the search for that tab.
  doc.getElementById('settings-tabs')?.addEventListener('click', (e) => {
    if (input.value && e.target?.closest?.('[data-set-tab]')) { input.value = ''; run(''); }
  });
  // A setting moved in or out of Expert mode is searched by the mode in force.
  if (typeof globalThis.MutationObserver === 'function') {
    new globalThis.MutationObserver(() => { if (input.value) run(); })
      .observe(doc.documentElement, { attributes: true, attributeFilter: [MARK] });
  }
  // "/" finds a setting while the card is open, as it does on many sites.
  doc.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || body.hidden) return;
    const t = e.target;
    if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '')) return;
    if (!box.getClientRects().length) return;
    e.preventDefault();
    e.stopPropagation();
    input.focus();
    input.select?.();
  }, true);

  return { input, run, clear, jump, get hits() { return hits; }, get query() { return query; } };
}
