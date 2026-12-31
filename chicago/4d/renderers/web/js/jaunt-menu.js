/** Lazy catalog browser. A bounded, keyboard-accessible window holds at most 30 outings.
 *  T-2120: one compact row per outing — a type icon and colour, a one-line premise, its
 *  length — with Start on the row and the rest (travel mode, route preview) folded under it. */
import { PACES } from './travel-settings.js';
import { formatEstimate } from './travel-estimate.js';
import { GROUPS, groupIcon, groupOf, groupSlot, icon } from './menu-icons.js';
import { TIME_NAMES } from './time-of-day.js';
import { showReadingOptions, readingChoice, levelOfGrade, gradeOfLevel, levelLabel, LEVEL_IDS, WRITTEN } from './reading-level.js';
import { rovingTabs } from './card-a11y.js';
import { t as str } from './strings/index.js';
import './strings/settings.js';

export const WINDOW_SIZE = 30;
/** A title as it sorts: without a leading A, An or The, so "A Letter Home" sits under L. */
export const sortTitle = (title = '') => String(title).replace(/^(?:a|an|the)\s+/i, '');
/**
 * T-2944 (owner, 2026-10-20: "do keep them sorted together so they make snese"): related
 * outings sit together, by group in the order the pills show (T-3584: Places, People,
 * Architecture, Stories, Errands, Work, Build log; anything else after), then the featured
 * ones first within their group, then by name without its article. T-3584 (owner,
 * 2026-11-13: "feature the household tour first and then the other glessner jaunt after
 * that"): a jaunt with a `menu_rank` leads the whole list, in rank order, ahead of every
 * group; the Build log (every building modelled so far) comes last.
 */
const rank = (r) => (Number.isInteger(r.menu_rank) ? r.menu_rank : Infinity);
/** T-3590: the US school grade bands a jaunt is written for (data/jaunts/schema.json grade_band). */
export const GRADE_BANDS = ['K-2', '3-5', '6-8', '9-10', '11-12'];
export const gradeLabel = (band) => (GRADE_BANDS.includes(band) ? `Grades ${band.replace('-', '–')}` : '');
/** The owner, 2026-11-17: "make it age band filters and not grade level, add age band to each
 *  card next to grade level". Each US grade band read as the ages its pupils are when the
 *  school year starts, one age band to a grade band, so a picked age is still a grade_band. */
export const AGE_BANDS = { 'K-2': '5–7', '3-5': '8–10', '6-8': '11–13', '9-10': '14–15', '11-12': '16–17' };
export const ageLabel = (band) => (AGE_BANDS[band] ? `Ages ${AGE_BANDS[band]}` : '');
/** T-3623: the grade filter's last pill picks the 18+ tellings (audience adults), which no grade pill lists. */
export const ADULTS = '18+';
const isAdults = (row) => row?.audience === 'adults';
/** T-4051 (the owner, 2026-12-07: "they can see the most robust telling with M for mature
 *  items"): the mark a full telling carries on its card, its first page and its age tab. */
export const MATURE = 'Adult';
export const MATURE_TITLE = 'Adult: told in full, the violence of the history shown';
export function matureTag(row, node) {
  const tag = node('span', MATURE, 'jaunt-adults');
  tag.title = [MATURE_TITLE, row?.content_warning && row.content_warning !== 'Told in full, for adults.' ? row.content_warning : ''].filter(Boolean).join('. ');
  tag.setAttribute('aria-label', 'Adult telling');
  return tag;
}
const gradeOf = (row) => (isAdults(row) ? '' : row.grade_band);
function placeOrder(a, b) {
  const kind = (r) => { const i = GROUPS.indexOf(groupOf(r)); return i < 0 ? GROUPS.length : i; };
  return (rank(a) === rank(b) ? 0 : rank(a) < rank(b) ? -1 : 1)
    || kind(a) - kind(b) || (b.featured === true) - (a.featured === true)
    || sortTitle(a.title).localeCompare(sortTitle(b.title)) || String(a.id).localeCompare(String(b.id));
}
/** T-3590: a version of a jaunt for another grade band (`version_of`) sits right after the
 *  jaunt it retells, versions in grade order, its 18+ telling last (T-3623); `baseOf(row)`
 *  finds that jaunt's row. */
export function jauntOrder(a, b, baseOf = () => null) {
  const A = (a.version_of && baseOf(a)) || a, B = (b.version_of && baseOf(b)) || b;
  if (A !== B) return placeOrder(A, B);
  return (a === A ? -1 : 0) + (b === B ? 1 : 0) || isAdults(a) - isAdults(b)
    || GRADE_BANDS.indexOf(a.grade_band) - GRADE_BANDS.indexOf(b.grade_band) || String(a.id).localeCompare(String(b.id));
}
/** T-3377: the light an outing is walked in, as its card says it: "Dusk · Fall". */
export function ambienceLabel(ambience) {
  if (!ambience) return '';
  const hour = ambience.hour ? (TIME_NAMES.find(n => n.id === ambience.hour)?.label ?? ambience.hour) : '';
  const season = ambience.season ? ambience.season[0].toUpperCase() + ambience.season.slice(1) : '';
  return [hour, season].filter(Boolean).join(' · ');
}
/**
 * T-3711 (owner, 2026-11-20: "for all the jaunts with music or narration allow that to be
 * added as a filter so we can filter and include only those jaunts with narration"): what a
 * jaunt gives the ear, as the catalog says it (tools/compile_jaunts.py: `narrated` for a
 * jaunt the voicer reads aloud, `music` for one with its own music). A picked pill lists only
 * the jaunts that have it; two picked, only those with both. A year shows the pills its
 * jaunts have, and none when they have neither.
 */
export const LISTENS = Object.freeze([
  Object.freeze({ id: 'narrated', label: 'Narrated', tag: 'Narrated', icon: 'listen', title: 'Only the jaunts read aloud', card: 'Read aloud: turn sound on to hear it' }),
  Object.freeze({ id: 'music', label: 'Music', tag: 'Music', icon: 'music', title: 'Only the jaunts with music of their own', card: 'Has music of its own' }),
]);
const hears = (row, id) => row?.[id] === true;
export function filterJaunts(rows, query = '', group = '', grade = '', listen = []) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const want = LISTENS.filter((l) => listen.includes(l.id));
  const byId = new Map(rows.map(row => [row.id, row]));
  return rows.filter(row => (!group || groupOf(row) === group) && (!grade || (grade === ADULTS ? isAdults(row) : gradeOf(row) === grade))
    && want.every((l) => hears(row, l.id)) && words.every(word =>
    `${row.title} ${row.premise} ${row.category} ${groupOf(row)} ${row.primary_family} ${isAdults(row) ? `${ADULTS} ${MATURE} mature` : `${gradeLabel(row.grade_band)} ${ageLabel(row.grade_band)}`} ${LISTENS.filter((l) => hears(row, l.id)).map((l) => l.tag).join(' ')}`.toLocaleLowerCase().includes(word)))
    .sort((a, b) => jauntOrder(a, b, row => byId.get(row.version_of)));
}

/**
 * T-3629 (owner, 2026-11-16, the interface sweep: "one card per jaunt, your grade
 * remembered"): every jaunt is told once per grade band (`version_of`), and with no grade
 * picked the list showed each one up to four times. The list keeps ONE telling of each
 * jaunt per band picked: the one for that band where there is one, else the jaunt itself
 * (no band picked: the jaunt itself). T-3645 (owner, 2026-11-17: "i can add multiple levels
 * to see and then you would see all jaunts"): `grade` may be several bands. The teen playtest
 * (2026-12-05) found every jaunt then listed twice in near-identical words, so each jaunt is
 * still listed ONCE: in the telling for the highest band picked that it has (the owner: "every
 * card gets level tabs, highest level default"), its other tellings a tab away inside the card
 * (`tellingsOf`). `ok(row)` (the Listen picks) prefers, among the picked bands, a telling it
 * accepts. Order is kept; a search or a group filter runs first. T-4051: with no band picked,
 * the full (M) telling where there is one, else the jaunt itself.
 */
const bandRank = (band) => (band === ADULTS ? GRADE_BANDS.length : GRADE_BANDS.indexOf(band));
export function oneTellingEach(rows, grade = '', ok = () => true) {
  const want = (Array.isArray(grade) ? grade : [grade]).filter(Boolean).sort((a, b) => bandRank(b) - bandRank(a));
  const groups = new Map();
  for (const row of rows) {
    const key = row.version_of || row.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const keep = new Set();
  for (const tellings of groups.values()) {
    const base = tellings.find((r) => !r.version_of) || tellings[0];
    // T-4051 (the owner, 2026-12-07): with no age picked, the default telling is the full one,
    // marked Adult, where the jaunt has one (`rows` holds it only while the reader may see it).
    if (!want.length) { const full = tellings.find(isAdults); keep.add([full, base].filter(Boolean).find(ok) || full || base); continue; }
    const picks = want.map((g) => (g === ADULTS ? tellings.find(isAdults) : tellings.find((r) => gradeOf(r) === g)) || base);
    keep.add(picks.find(ok) || picks[0]);
  }
  return rows.filter((row) => keep.has(row));
}
/** Every telling of `row`'s jaunt among `rows`, youngest band first and its 18+ telling last:
 *  the age tabs inside its card. */
export function tellingsOf(rows, row) {
  const key = row?.version_of || row?.id;
  return rows.filter((r) => (r.version_of || r.id) === key)
    .sort((a, b) => isAdults(a) - isAdults(b) || GRADE_BANDS.indexOf(a.grade_band) - GRADE_BANDS.indexOf(b.grade_band) || String(a.id).localeCompare(String(b.id)));
}
/** The age a telling is read at, as its tab says it: 18+ for an adults telling. */
const ageOfTelling = (row) => (isAdults(row) ? WRITTEN : levelOfGrade(row?.grade_band));
/**
 * The teen playtest (2026-12-05): "22 jaunts and no start here". The leading one or two jaunts of
 * an unfiltered list carry a Start here mark, chosen from the order the list already has: those
 * with a `menu_rank` (the owner's own ranking), else the featured ones the order puts first. No
 * popularity is invented; a jaunt neither ranked nor featured is never marked.
 */
export const START_HERE = 2;
export function startHere(rows, baseOf = () => null) {
  const lead = (r) => (r.version_of && baseOf(r)) || r;
  const ranked = rows.filter((r) => Number.isInteger(lead(r).menu_rank));
  const pool = ranked.length ? ranked : rows.filter((r) => lead(r).featured === true);
  return new Set(pool.slice(0, START_HERE).map((r) => r.id));
}
/**
 * T-3735 (the owner, 2026-11-23: narration "should always match the age band of the story you
 * are running"): the list as the menu shows it. A search and a group filter run first, then one
 * telling of each jaunt for the ages picked (`oneTellingEach`), and only then the Listen picks,
 * on the telling the reader would start. Picked before, Narrated kept only the voiced tellings
 * and the reader's own (unvoiced) telling fell back to the base, another age's.
 */
export function listTellings(rows, { query = '', group = '', bands = [], listen = [] } = {}) {
  const want = LISTENS.filter((l) => listen.includes(l.id));
  const heard = (row) => want.every((l) => hears(row, l.id));
  return oneTellingEach(filterJaunts(rows, query, group), bands, heard).filter(heard);
}
/** T-3629: the grade band a visitor picked, kept on this device. Since T-3645 the reading
 *  ages (reading-level.js, `chicago4d.reading.ages`) hold the choice; this key is read once. */
export const GRADE_KEY = 'chicago4d.jaunts.grade';
/** T-3645: a reading age as the band of tellings it lists (18+: the 18+ tellings). */
export const bandOfAge = (age) => (age === WRITTEN ? ADULTS : gradeOfLevel(age));

// T-2631: `plateFor(row)` gives a credited picture of the route's stops, or null; `kept(row)`
// says the visitor holds this outing's keepsake.
// The owner, 2026-11-30 ("if you're 18+ in settings you see and can do the 18+ jaunt"): `allowed(row)`
// says whether a telling may be listed now. It is asked on every redraw, so picking the 18+ age
// lists the 18+ tellings at once, without the catalog being shown again.
export function createJauntMenu({ root, estimate, onStart, onPreview, plateFor = () => null, kept = () => false, preferredMode = () => null, modeNote = () => '', choice = readingChoice(), allowed = () => true }) {
  const scroll = root.closest('.welcome-region') || root;
  const modes = new Map(), estimates = new Map(), open = new Set();
  const told = new Map(); // a jaunt (its first telling's id) → the telling picked on its card's age tabs
  let query = '', family = '', offset = 0, savedScroll = 0, focusKey = null;
  const listen = new Set(); // T-3711: the Listen row's picks (narrated, music)
  // T-3645: the ages are the reader's (Settings › Display › Reading age); this row is a view of them.
  const picked = () => choice.get().map(bandOfAge).filter(Boolean);
  choice.subscribe(() => { told.clear(); if (list?.isConnected !== false && grades) { offset = 0; windowRows(); } });
  let rows = [], list, search, pills, grades, listens, clear, previous, more;
  const seen = () => rows.filter((row) => allowed(row));
  const node = (tag, text = '', cls = '') => {
    const el = document.createElement(tag); el.textContent = text; el.className = cls; return el;
  };
  const button = (text, action, cls = 'welcome-link') => {
    const el = node('button', text, cls); el.type = 'button'; el.addEventListener('click', action); return el;
  };
  function remember(id, action, section) {
    savedScroll = scroll.scrollTop; focusKey = { id, action, section };
  }
  /**
   * Inside an opened card, a tab for each age the jaunt is told at (the owner: "every card gets
   * level tabs, highest level default"). A tab swaps the card to that telling, open, so Start
   * starts it; the pick holds until the reader's ages change. Under a class's cap only the ages
   * it allows are offered. One telling: no tabs.
   */
  function ageTabs(row, section) {
    if (!showReadingOptions(choice)) return null;
    const capped = typeof choice.cap === 'function' && choice.cap() && typeof choice.allows === 'function';
    const all = tellingsOf(seen(), row).filter((r) => ageOfTelling(r) && (!capped || choice.allows(ageOfTelling(r))));
    if (all.length < 2) return null;
    const strip = node('div', '', 'reading-tabs jaunt-tellings'); strip.setAttribute('role', 'tablist');
    strip.setAttribute('aria-label', 'Ages this jaunt is told for');
    strip.append(node('span', 'Age', 'reading-tabs-label'));
    const mine = new Set(choice.get());
    for (const other of all) {
      const age = ageOfTelling(other), on = other.id === row.id;
      const tab = button(isAdults(other) ? MATURE : levelLabel(age), () => {
        if (on) return;
        told.set(row.version_of || row.id, other.id);
        open.delete(row.id); open.add(other.id);
        windowRows();
        const swapped = [...list.children].find((c) => c.dataset?.jaunt === other.id);
        swapped?.querySelector('.jaunt-tellings')?.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
      }, 'reading-tab');
      tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1;
      tab.setAttribute('aria-label', isAdults(other) ? 'Adult telling, told in full' : age === WRITTEN ? 'Adult' : `Ages ${levelLabel(age)}`);
      tab.title = [tab.getAttribute('aria-label'), mine.has(age) ? 'your reading age' : ''].filter(Boolean).join(' · ');
      if (mine.has(age)) tab.classList.add('reading-tab-yours');
      tab.dataset.readingAge = age; tab.dataset.telling = other.id; tab.dataset.section = section;
      strip.append(tab);
    }
    return strip;
  }
  function card(row, section, { lead = false } = {}) {
    const group = groupOf(row), slot = groupSlot(group), available = row.availability === 'available';
    const el = node('article', '', `jaunt-card jaunt-type-${slot}`); el.dataset.jaunt = row.id; el.dataset.section = section;
    if (lead) { el.classList.add('jaunt-lead'); el.dataset.startHere = 'true'; }
    el.setAttribute('role', 'listitem'); // T-3671: one item of the list of jaunts
    const badge = node('span', '', 'jaunt-type'); badge.append(icon(groupIcon(group), 20));
    badge.title = group;
    // T-2631: a credited picture of the route's own stops, where the project holds one.
    // Never a stand-in: with none, the family icon stays.
    const plate = plateFor(row);
    if (plate?.src) {
      const img = document.createElement('img');
      img.className = 'jaunt-plate'; img.alt = plate.alt; img.loading = 'lazy'; img.decoding = 'async'; img.src = plate.src;
      badge.replaceChildren(img); badge.classList.add('has-plate'); badge.title = plate.full;
    }
    const body = node('div', '', 'jaunt-row-body'), head = node('div', '', 'jaunt-head');
    const title = node('h3', row.title); title.id = `jaunt-title-${section}-${row.id}`;
    // T-4051: the full (M) telling listed by default carries its jaunt's star.
    if (row.featured || (isAdults(row) && rows.find((r) => r.id === row.version_of)?.featured)) title.append(node('span', '★', 'jaunt-star'));
    // The teen playtest (2026-12-05): a Start here mark on the one or two jaunts the list leads with.
    if (lead) head.append(node('p', 'Start here', 'jaunt-start-here'));
    head.append(title);
    const length = node('span', '', 'jaunt-length'); length.dataset.jauntLength = row.id;
    // The teen playtest (2026-12-05: "Too many chips; kid wants title + 1 line + length"): the
    // closed card says its title, one line and its minutes, with its age small beside its grade
    // (the owner, 2026-11-17: "add age band to each card next to grade level"). Group, stops,
    // what it gives the ear, its light, its keepsake and its picture credit open with the card.
    const meta = node('p', '', 'jaunt-tags');
    meta.append(length);
    // The owner, 2026-11-15: an adults jaunt says so, and what it shows, before it is started.
    if (row.audience === 'adults') meta.append(matureTag(row, node));
    // T-3590: the school grades its words are written for.
    const grades = showReadingOptions(choice) && gradeLabel(gradeOf(row));
    if (grades) { const tag = node('span', grades, 'jaunt-grade'); tag.title = `Written for US school ${grades.toLowerCase()}`; meta.append(tag); }
    const ages = showReadingOptions(choice) && ageLabel(gradeOf(row));
    if (ages) { const tag = node('span', ages, 'jaunt-grade jaunt-age'); tag.title = `Written for readers ${ages.toLowerCase()}`; meta.append(tag); }
    const more = node('p', '', 'jaunt-tags jaunt-more-tags');
    more.append(node('span', group, 'jaunt-family'), node('span', `${row.stop_count} stops`));
    // T-3711: read aloud, and music of its own, where the jaunt has them.
    for (const l of LISTENS) if (hears(row, l.id)) {
      const tag = node('span', '', `jaunt-hear jaunt-hear-${l.id}`); tag.title = l.card; tag.dataset.hear = l.id;
      tag.append(icon(l.icon, 12), node('span', l.tag)); more.append(tag);
    }
    const light = ambienceLabel(row.ambience);
    if (light) { const tag = node('span', light, 'jaunt-light'); tag.title = 'The jaunt sets this time of day and season, and gives yours back at the end'; more.append(tag); }
    // T-2631: the keepsake, once earned, on the outing's own card.
    if (kept(row)) { const tag = node('span', 'Keepsake earned', 'jaunt-kept'); tag.title = 'You finished this jaunt: its keepsake is in your daybook'; more.append(tag); }
    body.append(head, node('p', row.premise, 'jaunt-premise'), meta);
    const actions = node('div', '', 'jaunt-actions');
    const details = node('div', '', 'jaunt-details'); details.id = `jaunt-more-${section}-${row.id}`;
    const toggle = button('', () => {
      const shown = el.classList.toggle('open');
      if (shown) open.add(row.id); else open.delete(row.id);
      toggle.setAttribute('aria-expanded', String(shown));
    }, 'jaunt-more');
    toggle.append(icon('more', 18)); toggle.dataset.action = 'more';
    toggle.setAttribute('aria-label', `More about ${row.title}`); toggle.setAttribute('aria-controls', details.id);
    toggle.setAttribute('aria-expanded', 'false');
    // Travel mode: a row of small icon toggles instead of a full-width select.
    const mode = node('div', '', 'jaunt-modes'); mode.setAttribute('role', 'radiogroup');
    mode.setAttribute('aria-label', `How to move for ${row.title}`); mode.dataset.action = 'mode';
    const duration = node('p', '', 'jaunt-meta'); duration.dataset.jauntEstimate = row.id;
    duration.setAttribute('aria-live', 'polite');
    // T-2652/T-2727: a mode picked here by hand; else the visitor's getting-there choice,
    // where Jaunts use it and this outing allows it; else its own. Only a hand pick is
    // remembered, so turning Jaunts use my choice on or off reaches every card.
    let current = modes.get(row.id) || preferredMode(row) || row.default_mode || 'walk';
    const price = () => {
      const key = JSON.stringify([current, row.destinations, row.timing, row.stops]);
      if (!estimates.has(key)) { const e = estimate(row, current); estimates.set(key, { text: formatEstimate(e), s: e?.seconds }); }
      const { text, s } = estimates.get(key);
      duration.textContent = `${text} at ${PACES[current]?.label || current}`;
      length.textContent = Number.isFinite(s) ? `${Math.max(1, Math.round(s / 60))} min` : '';
      length.dataset.size = !Number.isFinite(s) ? '' : s < 600 ? 's' : s < 1200 ? 'm' : 'l';
      // T-3671: one Tab stop for the row of modes, the one picked; the arrows move the pick.
      for (const b of mode.children) { b.setAttribute('aria-checked', String(b.dataset.mode === current)); b.tabIndex = b.dataset.mode === current ? 0 : -1; }
    };
    mode.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      const picks = [...mode.children].filter(b => !b.disabled), at = picks.indexOf(e.target);
      if (at < 0) return;
      e.preventDefault();
      const to = picks[(at + step + picks.length) % picks.length];
      to.click(); to.focus();
    });
    for (const id of row.allowed_modes || ['walk']) {
      const b = button('', () => { if (b.disabled) return; current = id; modes.set(row.id, id); price(); }, 'jaunt-mode-pick');
      b.dataset.mode = id; b.setAttribute('role', 'radio'); b.append(icon(id, 18));
      b.setAttribute('aria-label', PACES[id]?.label || id); b.title = PACES[id]?.label || id;
      mode.append(b);
    }
    price();
    if (row.category && row.category !== group) more.append(node('span', row.category));
    const tabs = ageTabs(row, section);
    if (tabs) details.append(tabs);
    details.append(node('p', row.premise, 'jaunt-premise-full'), more);
    // The owner, 2026-11-16: no warning text on the card; its 18+ tag says it (and names it on hover).
    if (plate?.src) { const credit = node('p', `Picture: ${plate.credit}`, 'jaunt-credit'); credit.title = plate.full; details.append(credit); }
    if (!available) {
      for (const b of mode.children) b.disabled = true;
      meta.append(node('span', 'Held', 'jaunt-held'));
      details.append(node('p', `Unavailable — ${row.reason || 'Awaiting review.'}`, 'jaunt-meta'));
    } else {
      const pace = node('div', '', 'jaunt-pace'); pace.append(mode, duration);
      details.append(pace, node('p', `Recommended: ${PACES[row.default_mode || 'walk']?.label || row.default_mode}.`, 'jaunt-meta'));
      // T-2727: with Jaunts use my choice on, an outing that cannot go the visitor's way says so.
      const keeps = modeNote(row);
      if (keeps) { const p = node('p', keeps, 'jaunt-meta jaunt-keeps'); p.dataset.jauntKeeps = row.id; details.append(p); }
      if (onStart) {
        const start = button('', async () => {
          // T-3753: the key spins while the jaunt loads (its stops, its voice, the way to the start).
          remember(row.id, 'start', section); start.disabled = true; start.classList.add('jaunt-loading'); start.setAttribute('aria-busy', 'true');
          try { await onStart(row.id, { mode: current }); }
          finally { start.classList.remove('jaunt-loading'); start.removeAttribute('aria-busy'); if (start.isConnected) start.disabled = false; }
        }, 'jaunt-start');
        start.append(icon('play', 16)); start.setAttribute('aria-label', 'Start Jaunt');
        start.title = `Start ${row.title}`; start.dataset.action = 'start'; actions.append(start);
        start.setAttribute('aria-describedby', title.id); // T-3671: which jaunt this Start starts
      }
    }
    if (available) {
      const preview = button('Preview the route', () => { remember(row.id, 'preview', section); onPreview(row); });
      preview.dataset.action = 'preview'; details.append(preview);
    }
    actions.append(toggle);
    el.append(badge, body, actions, details);
    if (open.has(row.id)) { el.classList.add('open'); toggle.setAttribute('aria-expanded', 'true'); }
    return el;
  }
  function windowRows({ focus = false } = {}) {
    // T-2944/T-3584: ranked first, then by group, featured first within each (jauntOrder); no second sort here.
    // T-3629: one telling of each jaunt, the picked grade's where it has one.
    // T-3735: the Listen picks judge the telling for the reader's ages, not one in its place.
    // The teen playtest: a telling picked on a card's age tabs stands in for the one listed.
    const all = seen(), byId = new Map(all.map((row) => [row.id, row]));
    const matches = listTellings(all, { query, group: family, bands: picked(), listen: [...listen] })
      .map((row) => byId.get(told.get(row.version_of || row.id)) ?? row);
    offset = Math.min(offset, Math.max(0, Math.floor((matches.length - 1) / WINDOW_SIZE) * WINDOW_SIZE));
    // Start here marks the list as it first stands: no search, group or Listen pick, first page.
    const lead = !query.trim() && !family && !listen.size ? startHere(matches, (row) => byId.get(row.version_of)) : new Set();
    list.replaceChildren(...matches.slice(offset, offset + WINDOW_SIZE).map(row => card(row, 'all', { lead: lead.has(row.id) })));
    if (!matches.length) list.append(node('p', seen().length ? 'No matching outings.' : 'No jaunts are available yet. You can explore on your own.', 'jaunt-empty'));
    list.querySelector('.jaunt-empty')?.setAttribute('role', 'listitem');
    previous.hidden = offset === 0; more.hidden = offset + WINDOW_SIZE >= matches.length;
    clear.hidden = !query.trim() && !family && !listen.size;
    for (const pill of pills.children) if (pill.dataset.family !== undefined) pill.setAttribute('aria-pressed', String(pill.dataset.family === family));
    for (const pill of listens.children) if (pill.dataset.listen !== undefined) pill.setAttribute('aria-pressed', String(listen.has(pill.dataset.listen)));
    grades.hidden = !showReadingOptions(choice) || grades.dataset.available !== 'yes';
    const ages = choice.get();
    // A class's cap (reading-level.js setCap): the ages above it, and Any, are not offered.
    const cap = typeof choice.cap === 'function' ? choice.cap() : '';
    const capWhy = cap ? choice.capWhy?.() ?? '' : '';
    grades.title = !cap ? '' : capWhy ? str('settings.reading.capped', { name: capWhy, age: levelLabel(cap) }) : str('settings.reading.cappedNoName', { age: levelLabel(cap) });
    for (const pill of grades.children) {
      if (pill.dataset.age === undefined) continue;
      pill.setAttribute('aria-pressed', String(pill.dataset.age ? ages.includes(pill.dataset.age) : !ages.length));
      pill.hidden = !!cap && (!pill.dataset.age || (typeof choice.allows === 'function' && !choice.allows(pill.dataset.age)));
    }
    if (focus) {
      const target = list.querySelector('button, h3') || list;
      if (!target.matches('button')) target.tabIndex = -1;
      target.focus({ preventScroll: true }); list.scrollIntoView({ block: 'start' });
    }
  }
  function show(catalog, prefix = [], returnId = null, focusStart = false) {
    rows = catalog; estimates.clear();
    search = node('input'); search.type = 'search'; search.id = 'jaunt-menu-search';
    search.placeholder = 'Search outings'; search.autocomplete = 'off'; search.value = query;
    search.setAttribute('aria-label', 'Find an outing');
    pills = node('div', '', 'jaunt-categories'); pills.setAttribute('role', 'group'); pills.setAttribute('aria-label', 'Jaunt groups');
    const present = GROUPS.filter(g => rows.some(row => groupOf(row) === g));
    for (const name of ['', ...present]) {
      const pill = button('', () => { family = family === name ? '' : name; offset = 0; windowRows(); }, `jaunt-pill${name ? ` jaunt-type-${groupSlot(name)}` : ''}`);
      if (name) { pill.append(icon(groupIcon(name), 15)); pill.title = name; }
      pill.append(node('span', name || 'All')); pill.setAttribute('aria-label', name || 'All types');
      pill.dataset.family = name; pills.append(pill);
    }
    // T-3604 (owner, 2026-11-15: "include grade level filters for the jaunts"): the school grades
    // each jaunt is written for (its grade_band), only those this year's jaunts have.
    grades = node('div', '', 'jaunt-categories jaunt-grades'); grades.setAttribute('role', 'group'); grades.setAttribute('aria-label', 'Age bands');
    grades.append(node('span', 'Your age', 'jaunt-grades-label'));
    const bands = GRADE_BANDS.filter(b => rows.some(row => gradeOf(row) === b));
    // T-3623: the 18+ tellings are listed when Settings lets them be. T-3645: 18+ is also a
    // reading age, so its pill is always there: each jaunt as first told, or in its 18+ telling.
    const adults = rows.some(isAdults);
    const ages = [...new Set(bands.map(levelOfGrade))].filter(Boolean);
    if (bands.length) ages.push(WRITTEN);
    for (const age of ['', ...LEVEL_IDS.filter((a) => ages.includes(a))]) {
      // T-3645: several ages may be picked; Any lets them all go.
      const pill = button('', () => { if (age) choice.toggle(age); else choice.clear(); }, 'jaunt-pill jaunt-grade-pill');
      const band = age ? bandOfAge(age) : '';
      const label = age === WRITTEN ? 'Adult' : age ? ageLabel(band) : 'Any age';
      pill.append(node('span', age ? levelLabel(age) : 'Any'));
      pill.setAttribute('aria-label', label);
      pill.title = age === WRITTEN ? (adults ? 'Each jaunt in its full telling, marked Adult, where it has one' : 'Each jaunt as first told')
        : age ? `Each jaunt as told for ${ageLabel(band).toLowerCase()} (${gradeLabel(band).toLowerCase()})`
          : adults ? 'Each jaunt in its full telling, marked Adult, where it has one' : 'Each jaunt as first told';
      pill.dataset.grade = band; pill.dataset.age = age; grades.append(pill);
    }
    grades.dataset.available = bands.length >= 2 ? 'yes' : 'no';
    grades.hidden = true;
    // T-3711: the Listen row, with the pills this year's jaunts have; a pick it no longer
    // offers (another year's) is let go, so the list never filters on a pill it cannot show.
    listens = node('div', '', 'jaunt-categories jaunt-hears'); listens.setAttribute('role', 'group'); listens.setAttribute('aria-label', 'Listen');
    listens.append(node('span', 'Listen', 'jaunt-grades-label'));
    const heard = LISTENS.filter((l) => rows.some((row) => hears(row, l.id)));
    for (const id of [...listen]) if (!heard.some((l) => l.id === id)) listen.delete(id);
    for (const l of heard) {
      const pill = button('', () => { if (listen.has(l.id)) listen.delete(l.id); else listen.add(l.id); offset = 0; windowRows(); }, 'jaunt-pill jaunt-hears-pill');
      pill.append(icon(l.icon, 15), node('span', l.label));
      pill.title = l.title; pill.setAttribute('aria-label', l.title); pill.dataset.listen = l.id; listens.append(pill);
    }
    listens.hidden = !heard.length;
    search.addEventListener('input', () => { query = search.value; offset = 0; windowRows(); });
    clear = button('Clear filters', () => { query = family = ''; listen.clear(); offset = 0; search.value = ''; windowRows(); search.focus(); });
    clear.classList.add('jaunt-clear'); pills.append(clear);
    const find = node('div', '', 'jaunt-find'); find.append(icon('search', 16), search);
    // The daybook rides on the search row rather than taking a line of its own.
    const chip = prefix.find(el => el.dataset?.action === 'daybook');
    if (chip) { prefix = prefix.filter(el => el !== chip); }
    const findRow = node('div', '', 'jaunt-find-row'); findRow.append(find, ...(chip ? [chip] : []));
    // T-3653: only the search row is pinned (css/walk.css § .jaunt-find-row), so it stands
    // beside the list rather than inside the filter block; the group and age rows scroll away.
    const filters = node('div', '', 'jaunt-filters'); filters.append(pills, grades, listens);
    list = node('div', '', 'jaunt-list'); list.setAttribute('aria-label', 'All jaunts'); list.setAttribute('role', 'list');
    rovingTabs(list); // the arrows along a card's age tabs
    previous = button('Earlier outings', () => { offset -= WINDOW_SIZE; windowRows({ focus: true }); });
    more = button('More outings', () => { offset += WINDOW_SIZE; windowRows({ focus: true }); });
    const nav = node('nav', '', 'jaunt-window-nav'); nav.setAttribute('aria-label', 'Browse outings'); nav.append(previous, more);
    root.replaceChildren(...prefix, findRow, filters, list, nav);
    windowRows();
    if (returnId) {
      const key = focusKey?.id === returnId ? { ...focusKey } : { id: returnId, section: 'all', action: 'start' };
      if (focusStart) key.action = 'start';
      const match = [...root.querySelectorAll('[data-jaunt]')].find(el => el.dataset.jaunt === key.id && el.dataset.section === key.section);
      const target = match?.querySelector(`[data-action="${key.action}"]`) || search;
      target.focus({ preventScroll: true });
    }
    scroll.scrollTop = savedScroll;
  }
  return { show, capture: () => { savedScroll = scroll.scrollTop; } };
}
