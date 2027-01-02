/**
 * Inspect (SCR 03), the Overview front page (T-2638; DESIGN §08, mockup M7). Loaded the
 * first time Inspect opens.
 *
 * Top to bottom, as M7 orders it: plate, address line, name, three status chips, summary,
 * key facts, who lives here, Look for, notable facts, the Confidence meter. A building with
 * an authored summary record (data/summaries/, compiled by tools/compile_summaries.py into
 * `inspect/<scene>.json`, T-2635) shows that record exactly as written. Every other building
 * shows the templated fallback (T-2636, popup.js `cardOpening`) and only what its own
 * sidecar states: no line here is composed beyond what those two sources say.
 *
 * EVERY FACT LINE CARRIES ITS GRADE DOT (the card's own `fact-dot`), with the grade in
 * words for a screen reader. The address is printed once.
 *
 * THE TABS (T-2639, §08 "Tabs"; T-3435): Overview · People · Design · Timeline · Photos · Details ·
 * Sources, one row of icons over small labels, and
 * Research with Expert research on (T-3022: the floating card's evidence, liberties and
 * record, folded in; the card itself no longer opens on a building). A new
 * building always opens on Overview; the same building keeps its tab. People and Design are
 * the card's own content for now, rendered by popup.js `sections()` from the same renderers
 * and loaded state as the card, so the two cannot disagree while the card still exists
 * (Design is the written style guide since T-3435, inspect-design.js + style-guide.js). Photos is
 * its own grid (T-2645, photos-tab.js), from the card's own pictures file. Timeline (key `story`)
 * is its own timeline
 * (T-2643, js/inspect-story.js): BUILT, YOU ARE HERE and TODAY from the record's dated facts,
 * filtered to the scene's era. Details (T-2644, inspect-sources.js): every fact grouped by grade,
 * Liberties as a section, human source titles, the full citation folded under each fact; the
 * Confidence meter counts the same facts, so the meter and the tab it opens agree. Sources
 * (T-3435): the same facts by source, each source opened to what it gave. Each pane is built the first time its tab opens. People lists the
 * card's "who was here" exactly as the card does (review notes included), each household
 * with a way into the People app; a scene whose sidecar lists nobody here (1904) lists the
 * people directory's residents of this building instead (T-2702).
 */
import { cardOpening } from '../popup.js';
import { displayName } from '../display-name.js';
import { fallbackSummary, overviewMore, sentenceCount, FRONT_PAGE } from '../fallback-summary.js';
import { builtPhrase } from '../range-words.js';
import { hydratePictures } from '../pictures.js';
// T-3671: the tab strip's arrow keys, and each "why" saying what it opens.
import { rovingTabs, wireToggles, flipToggle } from '../card-a11y.js';
import { t, LANG } from '../strings/index.js';
import { hasFairRoles } from './people.js';
import '../strings/guide-about.js';
import { renderPhotos, storeUrl } from '../photos-tab.js';
import { cameraOf } from '../show-me.js';
import { buildingFacts, factCounts, sourcesPaneHtml, detailsPaneHtml, sourceTitle } from '../inspect-sources.js';
import { storyTimeline, renderStory } from '../inspect-story.js';
import { formerResidentsBlock } from './former-residents.js';
import { count as countField } from '../field-log.js'; // T-2660
import { designModel, renderDesign } from '../inspect-design.js';
import { MODE_ATTR, EXPERT_ATTR } from '../researcher.js';
import { personModel, renderPersonCard } from '../person-card.js';
import { readingTabs } from '../reading-level.js';

const GRADES = ['attested', 'inferred', 'reconstructed'];
const WORD = { attested: 'Attested', inferred: 'Inferred', reconstructed: 'Reconstructed' };
const GLOSS = { attested: 'a source says so', inferred: 'worked out from clues', reconstructed: 'built so the street makes sense' };
const SHOWN_RIGHTS = /^(public domain|no known restrictions)/i;
const MAX_RESIDENTS = 3;
const MAX_NOTABLE = 3;
const MAX_LIBERTIES = 3;

let host = null;
let drawnFor = null;
let lastTab = 'overview';
let tabFor = null;            // the building the remembered tab belongs to
let personLinked = null;      // the last link whose person card was opened (T-3265)
let photoLinked = null;       // the last link whose arrived-at photo was shown (T-3436)
// T-3435 (the owner, 2026-11-06): Story reads Timeline (its key stays `story`, so old links
// still open it); Details, the grade view, sits before Sources, which is last; the bar is one
// row of icons over small labels.
const TABS = [['overview', 'Overview'], ['people', 'People'], ['design', 'Design'],
  ['story', 'Timeline'], ['photos', 'Photos'], ['details', 'Details'], ['sources', 'Sources'], ['research', 'Research']];
/** Each tab's glyph: single-colour line icons in currentColor, 24-unit box. */
const TAB_ICON = {
  overview: '<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3.4 2.8-5 5.5-5s4.9 1.6 5.5 5"/><circle cx="17" cy="9" r="2.3"/><path d="M15.8 13.6c2.4.1 4.1 1.6 4.7 4.4"/>',
  design: '<path d="M12 3v3"/><circle cx="12" cy="7.5" r="1.8"/><path d="M11 9.2 6 21M13 9.2 18 21M7.6 16.5h8.8"/>',
  story: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  photos: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="m3.5 17.5 5-5 3.5 3.5 2.5-2.5 6 5"/>',
  details: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.8" cy="6" r="1.3"/><circle cx="4.8" cy="12" r="1.3"/><circle cx="4.8" cy="18" r="1.3"/>',
  sources: '<path d="M4 5.5C6.5 4.3 9.2 4.3 12 6c2.8-1.7 5.5-1.7 8-.5V19c-2.5-1.2-5.2-1.2-8 .5-2.8-1.7-5.5-1.7-8-.5z"/><path d="M12 6v13.5"/>',
  research: '<path d="M9 3h6M10 3v6l-5 9.5A1.7 1.7 0 0 0 6.5 21h11a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7.5 15h9"/>',
};
/** T-3022: the tabs only Expert research shows (Settings; js/researcher.js). They are drawn
 *  for every building and marked `data-researcher`, so the switch shows or hides them in place. */
const EXPERT_TABS = new Set(['research', 'design', 'story', 'details']);
/** T-3897 (Kevin, 2026-11-29: "the click and multiple panels with examine and inspect is
 *  confusing"): the simple card is Overview, People, Photos and Sources. Design, Timeline and
 *  Details come back with Expert mode, as Research does; they are visitor writing, so they are
 *  marked `data-expert` (still linted) where Research is `data-researcher`. */
const RESEARCH_TABS = new Set(['research']);
const expertOn = (doc) => !!doc?.documentElement?.hasAttribute?.(MODE_ATTR);

function el(doc, tag, cls, text) {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** A grade dot: the card's own mark, named for a screen reader. */
function dot(doc, grade) {
  const g = GRADES.includes(grade) ? grade : null;
  if (!g) return doc.createTextNode('');
  const i = el(doc, 'i', `fact-dot fact-${g}`);
  i.setAttribute('role', 'img');
  i.setAttribute('aria-label', WORD[g]);
  i.title = `${WORD[g]}: ${GLOSS[g]}`;
  return i;
}

function line(doc, tag, cls, text, grade) {
  const n = el(doc, tag, cls, text);
  n.append(dot(doc, grade));
  return n;
}

function heading(doc, text) {
  return el(doc, 'h3', 'insp-h', text);
}

/** The plate: the first picture whose rights allow display and that the store holds. */
function plateFor(pictures, id) {
  const list = pictures?.by_structure?.[id] ?? [];
  const p = list.find((x) => x.held?.f && SHOWN_RIGHTS.test(String(x.rights ?? '')));
  if (!p) return null;
  const src = storeUrl(pictures, p.held.f); // a district's plates travel with the scene, not in the store
  return src ? { src, p } : null;
}

/** A place of an 1893 district: what is documented, a disputed story if one is told of it (in a
 *  box of its own, with where we read it), and the liberties taken. Plain lines of its record. */
function placeSections(doc, place, sources) {
  const out = [];
  const section = (cls, head, text) => {
    const sec = el(doc, 'section', `insp-sec ${cls}`);
    sec.append(heading(doc, head));
    if (text) sec.append(el(doc, 'p', 'insp-place-text', text));
    out.push(sec);
    return sec;
  };
  if (place.documented) section('insp-documented', t('inspect-sources.place.documented'), place.documented);
  const told = place.disputed;
  if (told) {
    const sec = section('insp-disputed', t('inspect-sources.place.disputed', { title: told.title }), told.text);
    const titles = told.source_ids.map((id) => sourceTitle(sources?.[id]?.citation ?? '')).filter(Boolean);
    if (titles.length) sec.append(el(doc, 'p', 'nav-sub', t('inspect-sources.place.disputed.from', { titles: titles.join(' · ') })));
  }
  const taken = place.liberties ?? [];
  if (taken.length) {
    const sec = section('insp-liberties', t('inspect-sources.place.liberties'));
    const list = (rows) => {
      const ul = el(doc, 'ul', 'insp-list');
      for (const text of rows) ul.append(el(doc, 'li', 'insp-place-text', text));
      return ul;
    };
    sec.append(list(taken.slice(0, MAX_LIBERTIES)));
    const rest = taken.slice(MAX_LIBERTIES);
    if (rest.length) {
      const fold = el(doc, 'details', 'insp-fold');
      fold.append(el(doc, 'summary', null, t('inspect-sources.place.more', { count: rest.length })), list(rest));
      sec.append(fold);
    }
  }
  return out;
}

/** The fallback's chips: only what the sidecar states. */
function fallbackChips(s) {
  const out = [];
  const today = s?.attributes?.present_status;
  if (today?.value) {
    const v = String(today.value);
    out.push({ text: /^still standing/i.test(v) ? 'Still standing' : v.split(/[—–-]/)[0].trim(), grade: today.confidence });
  }
  // T-3037: the build date as its sources give it — "Built 1886", "Built 1864 or 1875".
  const built = builtPhrase(s?.attributes?.built?.value).replace(/^in /, '');
  if (built) out.push({ text: `Built ${built}`, grade: s.attributes.built.confidence });
  return out;
}

/** Who lives here, from the sidecar's households where there is no record: each person, with
 *  their own grade and role, as the card's "Who was here" lists them. */
function fallbackResidents(s) {
  const out = [];
  for (const h of Array.isArray(s?.residents) ? s.residents : []) {
    for (const person of Array.isArray(h?.persons) ? h.persons : []) {
      if (!person?.name) continue;
      const occ = person.occupation && !/^none/.test(String(person.occupation)) ? String(person.occupation).replace(/_/g, ' ') : '';
      const role = [occ,
        person.relationship && person.relationship !== 'head' ? String(person.relationship) : '',
        h.relation ? String(h.relation) : ''].filter(Boolean)[0] ?? '';
      out.push({ name: String(person.name), role, grade: person.grade ?? null });
    }
  }
  return out;
}

/** The front page's summary is one paragraph (§08's 3 sentences and 60 words, raised to a
 *  paragraph by T-4118: fallback-summary.js `FRONT_PAGE`). A building's own account longer than
 *  that stays on the full record, and the templated summary leads here. */
function fitsFrontPage(text) {
  const words = String(text).split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  const sentences = sentenceCount(text);
  return words <= FRONT_PAGE.words && sentences <= FRONT_PAGE.sentences;
}

/** T-2636's opening for a building, or an empty one where the record has no sidecar. A
 *  helper rather than a ternary on the sidecar, so the sidecar-contract scanner (validate.py)
 *  does not take the opening's own fields for sidecar fields. */
function openingFor(sidecar, called) {
  if (!sidecar) return { title: called.title, address: '', aka: [], kind: [], lead: '', composed: true };
  return cardOpening(sidecar, called);
}

function render(root, ctx) {
  const doc = root.ownerDocument;
  const id = ctx.selected ?? ctx.target?.id ?? null;
  root.replaceChildren();
  root.dataset.structure = id ?? '';
  if (!id) {
    root.append(el(doc, 'p', 'nav-sub', 'Aim at a building, or tap one, to inspect it.'));
    return;
  }
  countField('inspect'); // T-2660: the first since landing is the field log's
  const record = ctx.actions?.record?.(id) ?? null;
  const s = record?.sidecar ?? null;
  const summaries = ctx.inspectDoc ?? null;
  const sum = summaries?.summaries?.[id] ?? null;
  const place = summaries?.places?.[id] ?? null;
  const called = displayName(s ?? {}, id);
  const opening = openingFor(s, called);

  const page = el(doc, 'article', 'insp-page');
  page.dataset.source = sum ? 'record' : 'fallback';

  // 1. Plate.
  const plate = plateFor(ctx.picturesDoc, id);
  if (plate) {
    const fig = el(doc, 'figure', 'insp-plate');
    const img = el(doc, 'img');
    img.alt = `${plate.p.kind ?? 'Picture'} of ${sum?.name ?? opening.title}`;
    img.decoding = 'async';
    img.loading = 'lazy';
    img.src = plate.src;
    const cap = el(doc, 'figcaption', 'insp-credit',
      [place && plate.p.caption, plate.p.date, plate.p.creator ?? plate.p.holder, plate.p.exhibit_caption && plate.p.creator && plate.p.holder].filter(Boolean).join(' · '));
    fig.append(img, cap);
    page.append(fig);
  }

  // 2. Address line, name, status chips.
  const address = sum?.address ?? place?.address ?? opening.address;
  if (address) page.append(el(doc, 'p', 'insp-address', address));
  page.append(el(doc, 'h2', 'insp-name', sum?.name ?? opening.title));
  const chips = el(doc, 'ul', 'insp-chips');
  // The use chip's dot is the grade of the building's own `function`, which is that fact.
  const useGrade = s?.attributes?.function?.confidence ?? null;
  const chipList = sum
    ? [{ text: sum.status.text, grade: sum.status.grade },
      { text: `Built ${sum.built.phrase ?? sum.built.year}`, grade: sum.built.grade },
      { text: sum.use, grade: useGrade }]
    : [...fallbackChips(s), ...(opening.kind[0] ? [{ text: opening.kind[0], grade: useGrade }] : []),
      ...(WORD[place?.grade] ? [{ text: WORD[place.grade], grade: place.grade }] : [])];
  for (const c of chipList.filter((x) => x.text)) chips.append(line(doc, 'li', 'insp-chip', c.text, c.grade));
  if (chips.children.length) page.append(chips);
  for (const schedule of record?.showtimes ?? []) {
    const times = el(doc, 'section', 'insp-showtimes');
    times.append(el(doc, 'h3', 'insp-kicker', schedule.title));
    for (const text of schedule.lines) times.append(el(doc, 'p', 'insp-time', text));
    page.append(times);
  }

  // 3. Summary.
  // The fair has authored site notes in its context layer. Preserve their
  // historical qualifications even when the note is longer than the
  // template for a building without a summary.
  const exhibit = ctx.picturesDoc?.exhibits?.[id];
  const fairNote = record?.fairSite ? s?.research_note : null;
  let lead = exhibit?.text ?? sum?.summary ?? fairNote ?? opening.lead;
  if (!exhibit && !sum && !fairNote && lead && !fitsFrontPage(lead)) {
    const today = s?.attributes?.present_status?.value ? String(s.attributes.present_status.value) : '';
    lead = fallbackSummary(s, { kind: opening.kind[0] ?? '', today }).text;
  }
  if (lead) {
    const p = el(doc, 'p', 'insp-summary', lead);
    if (!exhibit && !sum && !fairNote) p.dataset.composed = '';
    // T-4118 (the owner, 2026-12-09, of First Baptist's "It was a church. Built in 1866.": "maybe
    // at least a paragraph"): the opening goes on into a paragraph, each sentence from a field the
    // record holds (fallback-summary.js `overviewMore`). Each is its own text node after the
    // opening's, so the opening keeps its reading-age retellings and a sentence its translation.
    const more = s && !exhibit && !fairNote ? overviewMore(s, { lead, head: `${sum?.name ?? opening.title} ${address ?? ''}`, sourceTitle }) : [];
    let added = 0;
    for (const t of more) { p.append(doc.createTextNode(` ${t}`)); added += 1; }
    if (added) p.dataset.more = String(added);
    page.append(p);
  }

  if (place) page.append(...placeSections(doc, place, summaries.sources));

  const objectFacts = fairNote ? null : ctx.actions?.objectFacts?.(id);
  if (objectFacts?.trim()) {
    const facts = el(doc, 'section', 'insp-sec');
    facts.innerHTML = objectFacts;
    page.append(facts);
  }

  if (exhibit) {
    const source = ctx.picturesDoc.exhibitSources[exhibit.source];
    const credit = el(doc, 'a', 'insp-credit', [source.title, exhibit.page].filter(Boolean).join(' · '));
    credit.href = source.url;
    credit.target = '_blank';
    credit.rel = 'noopener';
    page.append(credit);
    if (s?.research_note) page.append(el(doc, 'p', 'nav-sub', s.research_note));
  }

  // 4. Key facts.
  const key = sum?.key ?? [];
  if (key.length) {
    const dl = el(doc, 'dl', 'insp-key');
    const games = el(doc, 'div', 'insp-games');
    for (const k of key) {
      if (k.date && ctx.actions?.canWatchGame?.(id, k.date)) {
        const game = el(doc, 'button', 'insp-game');
        game.type = 'button';
        game.dataset.gameDate = k.date;
        game.setAttribute('aria-label', t('guide-about.visit.game', { date: k.label, team: k.value }));
        game.append(el(doc, 'span', 'insp-game-date', k.label),
          line(doc, 'span', 'insp-game-team', k.value, k.grade),
          el(doc, 'span', 'insp-game-time', t('guide-about.visit.gameTime')));
        games.append(game);
        continue;
      }
      const row = el(doc, 'div', 'insp-key-row');
      row.append(el(doc, 'dt', null, k.label), line(doc, 'dd', null, k.value, k.grade));
      dl.append(row);
    }
    if (dl.children.length) page.append(dl);
    if (games.children.length) page.append(games);
  }

  // 5. Who lives here.
  const scene = String(ctx.scene?.id ?? ctx.scene?.scene_id ?? '');
  if (hasFairRoles(ctx)) {
    const visitors = el(doc, 'button', 'nav-tile fair-people-link', LANG === 'es' ? 'Visitantes y personal' : 'Visitors and staff');
    visitors.type = 'button';
    visitors.addEventListener('click', () => {
      selectTab(root, 'people');
      root.scrollTop = 0;
      root.querySelector('[data-insp-tab="people"]')?.focus();
    });
    page.append(visitors);
  }
  // A question about an anonymous visitor is a reading of the exhibit,
  // separate from the named residents and their biographies below.
  if (id === { '1893': 'agriculture_hall', '1893_downtown': 'glessner_house', '1933': 'hall_of_science_1933' }[scene]) {
    const visitor = el(doc, 'details', 'insp-sec nav-faq-item');
    const read = key => t('guide-about.visit.' + scene + '.' + key);
    visitor.append(el(doc, 'summary', null, read('study')), el(doc, 'p', null, read('role')),
      el(doc, 'p', 'nav-sub', read('read')), el(doc, 'p', 'nav-sub', t('guide-about.visit.compare')));
    page.append(visitor);
  }
  const people = sum ? (sum.residents ?? []).map((r) => ({ name: r.name, role: r.role, grade: r.grade }))
    : fallbackResidents(s);
  if (people.length) {
    const sec = el(doc, 'section', 'insp-sec insp-people');
    sec.append(heading(doc, scene ? `Who lives here · ${scene}` : 'Who lives here'));
    const ul = el(doc, 'ul', 'insp-list');
    for (const r of people.slice(0, MAX_RESIDENTS)) {
      const li = el(doc, 'li', 'insp-person');
      li.append(line(doc, 'strong', null, r.name, r.grade));
      if (r.role) li.append(el(doc, 'span', 'nav-sub', r.role));
      ul.append(li);
    }
    sec.append(ul);
    if (people.length > MAX_RESIDENTS) sec.append(el(doc, 'p', 'nav-sub insp-more', `+ ${people.length - MAX_RESIDENTS} more`));
    page.append(sec);
  }

  // 6. Look for (the camera move is T-2640's).
  const look = sum?.lookFor ?? [];
  if (look.length) {
    const sec = el(doc, 'section', 'insp-sec insp-look');
    sec.append(heading(doc, 'Look for'));
    const ul = el(doc, 'ul', 'insp-list');
    for (const l of look.slice(0, 3)) {
      const li = line(doc, 'li', 'insp-look-item', l.text, l.grade);
      li.dataset.feature = l.feature;
      // T-2640: Show me, only where the record names a camera for this feature.
      if (cameraOf(l) && ctx.actions?.showMe) {
        const b = el(doc, 'button', 'insp-showme', 'Show me');
        b.type = 'button';
        b.setAttribute('aria-label', `Show me: ${l.text}`);
        b.addEventListener('click', () => {
          // On a phone the device steps down so the turn is in view.
          if (['half', 'full'].includes(ctx.navigator?.detent)) ctx.navigator?.dock?.();
          void ctx.actions.showMe(id, l);
        });
        li.append(b);
      }
      ul.append(li);
    }
    sec.append(ul);
    page.append(sec);
  }

  if (record?.businessPeople) {
    for (const attribute of Object.values(record.sidecar.attributes ?? {})) {
      if (attribute.note) page.append(el(doc, 'p', 'nav-sub', attribute.note));
    }
    for (const citation of record.sidecar.citations ?? []) {
      if (!citation.url) continue;
      const source = el(doc, 'a', 'nav-key', citation.citation);
      source.href = citation.url; source.target = '_blank'; source.rel = 'noopener noreferrer';
      page.append(source);
    }
    for (const p of record.businessPeople) {
      const b = el(doc, 'button', 'nav-key', p.name + ' · ' + p.role);
      b.type = 'button';
      b.addEventListener('click', () => ctx.actions?.openPerson?.(p.id));
      page.append(b);
    }
  }

  // 7. Notable facts, swipeable.
  const notable = (sum?.notable ?? []).slice(0, MAX_NOTABLE);
  if (notable.length) {
    const sec = el(doc, 'section', 'insp-sec insp-notable');
    sec.append(heading(doc, 'Notable facts'));
    const track = el(doc, 'div', 'insp-swipe');
    track.setAttribute('role', 'list');
    // T-3671: the track scrolls sideways, so a keyboard can stand on it and scroll it with the
    // arrows (2.1.1); the list says "1 of 3" itself, so a fact is read by its words, not its number.
    track.setAttribute('aria-label', 'Notable facts');
    if (notable.length > 1) track.tabIndex = 0;
    notable.forEach((n) => {
      const card = line(doc, 'p', 'insp-fact', n.text, n.grade);
      card.setAttribute('role', 'listitem');
      track.append(card);
    });
    sec.append(track);
    if (notable.length > 1) sec.append(el(doc, 'p', 'nav-sub insp-swipe-hint', `${notable.length} facts · swipe`));
    page.append(sec);
  }

  // 8. The Confidence meter: every fact the Details tab lists, by grade (T-2644; T-3435 moved the
  // grade view from Sources to Details). Tap opens it.
  const g = factCounts(buildingFacts(s, sum));
  const total = g.total;
  if (total) {
    const meter = el(doc, 'button', 'insp-meter');
    meter.type = 'button';
    const bar = el(doc, 'span', 'insp-meter-bar');
    for (const k of GRADES) {
      if (!g[k]) continue;
      const seg = el(doc, 'span', `insp-seg fact-${k}`);
      seg.style.flexGrow = String(g[k]);
      bar.append(seg);
    }
    const words = GRADES.filter((k) => g[k]).map((k) => `${g[k]} ${WORD[k]}`).join(' · ');
    meter.append(el(doc, 'span', 'nav-k', `Confidence · ${total} facts`), bar, el(doc, 'span', 'insp-meter-words', words));
    meter.setAttribute('aria-label', `${total} facts: ${words}. Open Details.`);
    meter.addEventListener('click', () => { selectTab(root, 'details'); root.scrollTop = 0; });
    page.append(meter);
  }

  // T-3022: the full record is Inspect's own Research tab now, shown with Expert research on
  // (Settings); the floating card no longer opens from here.
  const full = el(doc, 'button', 'nav-tile insp-full', 'Research');
  full.type = 'button';
  full.setAttribute('data-researcher', '');
  full.setAttribute('aria-label', 'Open the Research tab: the evidence, liberties and record');
  full.addEventListener('click', () => { selectTab(root, 'research'); root.scrollTop = 0; });
  page.append(full);

  // The tabs. A new building opens on Overview; the same building keeps its tab.
  // A deep link (?nav=inspect:<id>&tab=, T-2621) opens its tab the first time this building
  // draws; after that the visitor's own choice is kept.
  const linked = ctx.link?.app === 'inspect' && ctx.link.id === id && TABS.some(([k]) => k === ctx.link.tab) ? ctx.link.tab : null;
  let tab = tabFor === id ? lastTab : (linked ?? 'overview');
  if (EXPERT_TABS.has(tab) && !expertOn(doc)) tab = 'overview';
  // T-3265: a link to a person (the People app, a map pin) opens People on their card, once.
  // First-open mount and shown both draw; keep the pending card across that refresh.
  const person = ctx.link?.app === 'inspect' && ctx.link.id === id && ctx.link.person
    && (ctx.link !== personLinked || (root._insp?.id === id && root._insp.person === ctx.link.person))
    ? ctx.link.person : null;
  if (person) { personLinked = ctx.link; tab = 'people'; }
  // T-3436: a Go to › Photos ride ends on the Photos tab with that picture large at its head,
  // once per arrival (first-open mount and shown both draw, so keep it across that refresh).
  const photo = !person && ctx.link?.app === 'inspect' && ctx.link.id === id && ctx.link.photo
    && (ctx.link !== photoLinked || (root._insp?.id === id && root._insp.photo === ctx.link.photo))
    ? ctx.link.photo : null;
  if (photo) { photoLinked = ctx.link; tab = 'photos'; }
  tabFor = id;
  const bar = el(doc, 'nav', 'insp-tabs');
  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-label', 'About this building');
  const panes = el(doc, 'div', 'insp-panes');
  for (const [key, label] of TABS) {
    const b = el(doc, 'button', 'insp-tab');
    b.type = 'button';
    b.innerHTML = `<svg class="insp-tab-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICON[key] ?? ''}</svg>`;
    b.append(el(doc, 'span', 'insp-tab-label', key === 'photos' ? t('photos.title') : label));
    b.dataset.inspTab = key;
    b.setAttribute('role', 'tab');
    b.id = `insp-tab-${key}`;
    b.setAttribute('aria-controls', `insp-pane-${key}`);
    if (EXPERT_TABS.has(key)) b.setAttribute(RESEARCH_TABS.has(key) ? 'data-researcher' : EXPERT_ATTR, '');
    bar.append(b);
    const pane = el(doc, 'section', `insp-pane${key === 'overview' ? '' : ' insp-card-pane'}`);
    pane.id = `insp-pane-${key}`;
    pane.dataset.inspPane = key;
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-labelledby', b.id);
    if (key === 'overview') pane.append(page);
    panes.append(pane);
  }
  // T-3021 (the owner, 2026-10-22: "you cant navigate back from here in the building view"):
  // Back and the tabs ride one bar pinned to the top of the screen, so neither scrolls away.
  const head = el(doc, 'div', 'insp-bar');
  const to = ctx.nearby?.reading ? { label: 'Nearby' } : ctx.navigator?.backTo?.() ?? null;
  if (to) {
    const back = el(doc, 'button', 'insp-back');
    back.type = 'button';
    back.dataset.inspBack = '';
    back.setAttribute('aria-label', `Back to ${to.label}`);
    back.title = `Back to ${to.label}`;
    back.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
    head.append(back);
  }
  head.append(bar);
  // Kevin, 2026-11-30 (iPhone: "someone walked in frame their card came up but i can't swipe
  // to exit"): a card the visitor walked into goes with a pull down (walkUpSwipe) or with
  // this key, which inspect.css shows at a phone's width only.
  if (person && ctx.link?.quiet) {
    const x = el(doc, 'button', 'insp-walkup-close');
    x.type = 'button';
    x.dataset.walkupClose = '';
    x.setAttribute('aria-label', 'Close this card');
    x.title = 'Close';
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    head.append(x);
  }
  root.append(head, panes);
  // A person card the visitor walked into (link.quiet) leaves focus on the town, so WASD walks on.
  root._insp = { id, sum, ctx, person, photo, quiet: !!(person && ctx.link?.quiet) };
  // T-3645: Overview's words at the reader's age, where they are written at more than one.
  readingTabs(page, { after: page.querySelector('h2, h1') });
  selectTab(root, tab);
  drawnFor = id;
}

// Who was here: the order a household is listed in (T-3258).
const RANK = { head: 0, wife: 1, husband: 1, son: 2, daughter: 2, child: 2, servant: 4 };

/** Show one tab; build its pane the first time. */
function selectTab(root, key) {
  if (!TABS.some(([k]) => k === key)) return;
  if (EXPERT_TABS.has(key) && !expertOn(root.ownerDocument)) key = 'overview';
  // T-2660: a tab the visitor moved to (the first draw selects one, and is not counted).
  const was = root.querySelector('.insp-tab[aria-selected="true"]')?.dataset.inspTab ?? null;
  if (was && was !== key) countField('tab');
  lastTab = key;
  for (const b of root.querySelectorAll('.insp-tab')) {
    const on = b.dataset.inspTab === key;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  for (const pane of root.querySelectorAll('.insp-pane')) pane.hidden = pane.dataset.inspPane !== key;
  const pane = root.querySelector(`.insp-pane[data-insp-pane="${key}"]`);
  if (pane && key !== 'overview' && !pane.dataset.filled) void fillPane(root, pane, key);
}

async function fillPane(root, pane, key) {
  const { id, sum, ctx, photo } = root._insp ?? {};
  if (!id) return;
  const doc = root.ownerDocument;
  pane.dataset.filled = 'pending';
  pane.replaceChildren(el(doc, 'p', 'nav-sub', 'Reading the record…'));
  let sec = null;
  try { sec = await ctx.actions?.cardSections?.(id, { tab: key }); } catch { sec = null; }
  if (root._insp?.id !== id) return; // the building changed while this was read
  pane.replaceChildren();
  // Some fair landmarks have no household sidecar. Their district still has a role directory.
  const districtRoles = key === 'people' && hasFairRoles(ctx);
  if (!sec && !districtRoles) {
    pane.append(el(doc, 'p', 'nav-sub', 'This record could not be read.'));
    pane.dataset.filled = 'failed';
    return;
  }
  const html = (s) => { const d = el(doc, 'div', 'insp-card'); d.innerHTML = s; return d; };
  if (key === 'people') {
    if (sec) await fillPeople(pane, sec, ctx, id);
    if (districtRoles) {
      const { renderRoles } = await import('./fair-people-view.js');
      if (root._insp?.id !== id) return;
      renderRoles(pane, ctx, id, dot);
    }
  } else if (key === 'story') {
    // T-2643: BUILT, YOU ARE HERE and TODAY on one timeline, from the record's own dated facts,
    // the modelled phase and (1835 only) the fire limit; another scene's era never renders.
    const record = ctx.actions?.record?.(id) ?? null;
    pane.append(renderStory(doc, storyTimeline({ sum, sidecar: record?.sidecar ?? null, scene: ctx.scene, fireLimit: sec.fireLimit }), dot));
  } else if (key === 'design') {
    // T-2641: the style card, the numbered "On this house" hotspots with grades (replacing the
    // card's attribute table) and Compare styles (inspect-design.js); Show me where a hotspot's
    // record names a camera.
    const onLook = ctx.actions?.showMe ? (h) => {
      if (['half', 'full'].includes(ctx.navigator?.detent)) ctx.navigator?.dock?.();
      void ctx.actions.showMe(id, h);
    } : null;
    pane.append(renderDesign(doc, designModel({ sum, sidecar: ctx.actions?.record?.(id)?.sidecar ?? null,
      styles: ctx.inspectDoc?.styles ?? null, pictures: ctx.picturesDoc, scene: ctx.scene }), { dot, onLook }));
  } else if (key === 'details' || key === 'sources') {
    // T-3435: Details is every fact by grade, with Liberties and open questions; Sources is the
    // same facts by source, each opened to what it gave.
    const d = el(doc, 'div', `insp-sources insp-${key}`);
    d.innerHTML = (key === 'details' ? detailsPaneHtml : sourcesPaneHtml)({
      sidecar: ctx.actions?.record?.(id)?.sidecar ?? null,
      summary: sum ?? null,
      docSources: ctx.inspectDoc?.sources ?? null,
      liberties: sec.liberties ?? null,
      taken: ctx.inspectDoc?.places?.[id]?.liberties ?? [],
      questions: sec.questions ?? null,
      dossier: sec.dossier ?? null,
      // T-2644: "from the time" only of a source dated by the scene's year.
      sourceDates: ctx.inspectDoc?.source_dates ?? null,
      sceneYear: ctx.inspectDoc?.scene ?? ctx.scene?.id ?? null,
    });
    pane.append(d);
  } else if (key === 'research') {
    // T-3022: the floating card's research, folded in — its flags and facts block, then its
    // Sources, Liberties and Record panes, each built by the card's own renderers (popup.js
    // `researchPanes`), so the two cannot disagree while the card still serves streets and trees.
    const r = sec.research;
    const d = el(doc, 'div', 'insp-card insp-research');
    if (!r) {
      d.append(el(doc, 'p', 'nav-sub', 'No research record for this building.'));
    } else {
      const fold = (label, count, inner, open) => `<details class="insp-fold"${open ? ' open' : ''}><summary>${label}${
        count ? ` <span class="pop-count">${count}</span>` : ''}</summary><div class="pop-pane">${inner}</div></details>`;
      d.innerHTML = `${r.head}${r.facts}${fold('Sources', 0, r.evidence, true)}${
        fold('Liberties', r.libertyCount, r.liberties, false)}${fold('Record', 0, r.record, false)}`;
    }
    pane.append(d);
  } else if (key === 'photos') {
    // T-2645: the Photos tab (photos-tab.js), from the card's own pictures file; the card's
    // Images pane where that file is not in hand.
    const onSpot = ctx.actions?.fromSpot ? (p) => {
      if (['half', 'full'].includes(ctx.navigator?.detent)) ctx.navigator?.dock?.();
      void ctx.actions.fromSpot(id, p);
    } : null;
    if (!renderPhotos(pane, { doc: ctx.picturesDoc, id, sceneYear: ctx.scene?.id ?? ctx.scene?.scene_id, onSpot, featured: photo })) {
      const d = html(sec.photos);
      pane.append(d);
      hydratePictures(d);
    }
  } else {
    pane.append(html(sec[key]));
  }
  pane.dataset.filled = 'yes';
  wireToggles(pane);
  // T-3645: this tab's words at the reader's age (a person's card keeps its own tabs).
  readingTabs(pane, { into: pane });
}

/** People: the card's own "who was here" where the record seats anyone, with a way into the
 *  People app; else the directory's residents of this building (1904). */
async function fillPeople(pane, sec, ctx, id) {
  const doc = pane.ownerDocument;
  let dir = null;
  try { dir = await ctx.actions?.peopleDirectory?.(); } catch { dir = null; }
  const rows = Array.isArray(dir?.people) ? dir.people : [];
  // T-3266: who lived here before the scene date (and, in a house nobody is listed in, why
  // not and who came after), drawn under whoever this tab lists.
  const history = () => formerResidentsBlock(doc, dir?.former_residents?.[id], { el, line, heading });
  if (sec.hasResidents) {
    const d = el(doc, 'div', 'insp-card');
    d.innerHTML = sec.people;
    pane.append(d);
    const links = el(doc, 'div', 'insp-people-links');
    for (const h of sec.households) {
      const person = rows.find((r) => r.household && r.household === h.household && r.relationship === 'head')
        ?? rows.find((r) => r.household && r.household === h.household);
      if (!person) continue;
      const b = el(doc, 'button', 'nav-tile insp-person-link', `${h.name || 'This household'} in People`);
      b.type = 'button';
      b.dataset.person = person.id;
      links.append(b);
    }
    if (links.children.length) pane.append(links);
    const past = history();
    if (past) pane.append(past);
    return;
  }
  const here = rows.filter((r) => r.lives_at === id || r.works_at === id);
  if (sec.people.includes('pop-flag')) { const f = el(doc, 'div', 'insp-card'); f.innerHTML = sec.people; pane.append(f); }
  if (!here.length) {
    const past = history();
    if (past || !hasFairRoles(ctx)) pane.append(past ?? el(doc, 'p', 'nav-sub', 'Nobody in our records lives or works here.'));
    return;
  }
  const block = el(doc, 'section', 'insp-sec insp-people-home');
  block.append(heading(doc, 'Who was here'));
  // T-3265: a tap opens that person's own card here, in place of this list, with Back to it.
  pane._people = new Map(here.map((r) => [r.id, r]));
  // T-3258: the family before its staff — head, spouse, children, kin, then the servants the
  // 1900 census names — so a house of twelve servants still opens on the people it is named for.
  const order = (r) => RANK[r.relationship] ?? 3;
  // T-3382: a child of the house carded for the years they lived in it says those years; one
  // not living here on the scene date is listed under the household, not in it.
  const years = (r) => (r.lived_here?.years ? `lived here ${String(r.lived_here.years).replace(/([\ds])-(\d|about)/g, '$1\u2013$2')}` : '');
  const away = (r) => r.lived_here?.on_scene_date === 'no';
  const rowFor = (r, sub) => {
    const b = el(doc, 'button', 'nav-person insp-person-link');
    b.type = 'button';
    b.dataset.personCard = r.id;
    b.append(line(doc, 'span', 'nav-person-name', r.name, r.grade), el(doc, 'span', 'nav-sub', sub.filter(Boolean).join(' \u00b7 ')));
    return b;
  };
  const sorted = [...here].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
  for (const r of sorted.filter((x) => !away(x))) {
    block.append(rowFor(r, [r.household_name, r.relationship === 'head' ? 'head of the household' : r.relationship, years(r)]));
  }
  const children = sorted.filter(away);
  if (children.length) {
    const h = heading(doc, 'Children who lived here in other years');
    h.classList.add('insp-people-other');
    block.append(h);
    for (const r of children) block.append(rowFor(r, [r.relationship, years(r)]));
  }
  pane.append(block);
  const past = history();
  if (past) pane.append(past);
  const linked = pane.closest('.insp-panes')?.parentElement?._insp?.person;
  if (linked && pane._people.has(linked)) void openPersonCard(pane, linked, ctx);
}

/**
 * T-3265: one person's card in place of the household list (person-card.js). It draws at once
 * from the directory's row, then again once their household's record and the scene's
 * citations are read; Back puts the list back, on the row just read.
 */
async function openPersonCard(pane, personId, ctx) {
  const doc = pane.ownerDocument;
  const row = pane._people?.get(personId);
  const home = pane.querySelector('.insp-people-home');
  if (!row || !home) return false;
  ctx?.actions?.onPersonSelected?.(personId, row.name);
  pane.querySelector('.insp-person-card')?.remove();
  const sceneYear = Number(String(ctx?.scene?.id ?? ctx?.scene?.scene_id ?? '').slice(0, 4)) || null;
  const draw = (m) => {
    const card = renderPersonCard(doc, m, { dot, onFind: ctx?.actions?.findPerson ?? null,
      onFollow: ctx?.actions?.followPerson ?? null, inTown: ctx?.actions?.inTown ?? null,
      atHome: ctx?.actions?.atHome ?? null });
    const was = pane.querySelector('.insp-person-card');
    if (was) was.replaceWith(card); else pane.append(card);
    // T-3645: the card's age tabs, over the story they change (under the name if it has none).
    readingTabs(card, { after: card.querySelector('.insp-person-story > h3') ?? card.querySelector('.insp-person-head') });
    return card;
  };
  home.hidden = true;
  const former = pane.querySelector('.insp-former-wrap');   // T-3266: the house's past goes with its list
  if (former) former.hidden = true;
  pane.dataset.person = personId;
  const first = draw(personModel({ row, sceneYear }));
  const scroller = pane.closest('.insp-panes')?.parentElement;
  if (scroller) scroller.scrollTop = 0;
  const st = scroller?._insp;
  const quiet = !!(st?.quiet && st.person === personId);
  if (!quiet) first.querySelector('[data-person-back]')?.focus?.({ preventScroll: true });
  const [household, citations, likeness, told] = await Promise.all([
    Promise.resolve(ctx?.actions?.householdRecord?.(row.file)).catch(() => null),
    Promise.resolve(ctx?.actions?.residentCitations?.()).catch(() => null),
    Promise.resolve(ctx?.actions?.personFace?.(personId)).catch(() => null),   // T-3413
    Promise.resolve(ctx?.actions?.personStory?.(personId)).catch(() => null),  // T-3521
  ]);
  if (pane.dataset.person !== personId) return false; // Back, or another person, in the meantime
  const person = (household?.persons ?? []).find((p) => p.id === personId) ?? null;
  const card = draw(personModel({ row, person, household, citations, sceneYear, face: likeness?.face ?? null, looks: likeness?.looks ?? null, assetBase: likeness?.base ?? null, told }));
  if (!person) card.querySelector('.insp-person-wait')?.replaceWith(el(doc, 'p', 'nav-sub', 'This person\u2019s household record could not be read.'));
  if (!quiet && (doc.activeElement === doc.body || !doc.activeElement)) card.querySelector('[data-person-back]')?.focus?.({ preventScroll: true });
  return true;
}

/** Back from a person's card to their household's list, on their row. */
function closePersonCard(pane) {
  const id = pane.dataset.person;
  delete pane.dataset.person;
  // A later shown/refresh must preserve Back to the household list.
  const state = pane.closest('.insp-panes')?.parentElement?._insp;
  if (state) state.person = null;
  pane.querySelector('.insp-person-card')?.remove();
  const home = pane.querySelector('.insp-people-home');
  if (home) home.hidden = false;
  const former = pane.querySelector('.insp-former-wrap');
  if (former) former.hidden = false;
  const row = id ? pane.querySelector(`[data-person-card="${CSS.escape(id)}"]`) : null;
  row?.scrollIntoView?.({ block: 'center' });
  row?.focus?.({ preventScroll: true });
}

/** Clicks inside Inspect: tabs, the card's own "why" toggles, a picture, a person. */
function onClick(e) {
  const root = e.currentTarget;
  const st = root._insp ?? {};
  const game = e.target.closest('button[data-game-date]');
  if (game && st.id) {
    st.ctx?.actions?.watchGame?.(st.id, game.dataset.gameDate);
    return;
  }
  if (e.target.closest('[data-walkup-close]')) { st.ctx?.actions?.dismissWalkUp?.(); return; }
  if (e.target.closest('[data-insp-back]')) {
    // T-3978: a card opened from the Nearby menu goes back to it, on the right.
    if (st.ctx?.nearby?.reading) st.ctx.nearby.back();
    else void st.ctx?.navigator?.back?.();
    return;
  }
  const card = e.target.closest('[data-person-card]');
  if (card) { void openPersonCard(card.closest('.insp-pane'), card.dataset.personCard, st.ctx); return; }
  if (e.target.closest('[data-person-back]')) { closePersonCard(e.target.closest('.insp-pane')); return; }
  const tab = e.target.closest('[data-insp-tab]');
  if (tab) {
    selectTab(root, tab.dataset.inspTab);
    // A tab opens at its top, under the pinned bar, not where the last one was scrolled to.
    root.scrollTop = 0;
    return;
  }
  if (e.target.closest('[data-insp-full]') && st.id) { st.ctx?.actions?.openCard?.(st.id); return; }
  // T-3435: a key inside one tab that opens another (the style guide's Details and Sources).
  const go = e.target.closest('[data-insp-go]');
  if (go) { selectTab(root, go.dataset.inspGo); root.scrollTop = 0; return; }
  const toggle = e.target.closest('[data-toggle-note]');
  if (toggle) {
    flipToggle(toggle);
    return;
  }
  const pic = e.target.closest('[data-pic]');
  if (pic && st.id) { st.ctx?.actions?.openPicture?.(st.id, Number(pic.dataset.pic) || 0); return; }
  const person = e.target.closest('[data-person]');
  if (person) st.ctx?.actions?.openPerson?.(person.dataset.person);
}

async function refresh(root, ctx) {
  const update = (root._inspectVersion ?? 0) + 1;
  root._inspectVersion = update;
  const id = ctx.selected ?? ctx.target?.id ?? null;
  // Hold this building while Inspect is open, and on a phone close the card, which would
  // otherwise cover the device (T-2639).
  if (id) ctx.actions?.holdInspect?.(id);
  if (ctx.isPhone) ctx.actions?.closeCard?.();
  // A different building: clear the last one now, so it never shows under the new name.
  if (root.dataset.structure !== (id ?? '')) {
    root.dataset.structure = id ?? '';
    root.replaceChildren(Object.assign(root.ownerDocument.createElement('p'), { className: 'nav-sub', textContent: 'Reading the record…' }));
  }
  // The summaries and the pictures are read once each, off the boot path; a building
  // without either still draws, from its sidecar.
  const [inspectDoc, picturesDoc] = await Promise.all([
    Promise.resolve(ctx.actions?.inspectSummaries?.()).catch(() => null),
    Promise.resolve(ctx.actions?.pictures?.()).catch(() => null),
  ]);
  if (root !== host || update !== root._inspectVersion) return;
  render(root, { ...ctx, inspectDoc, picturesDoc });
  if (id !== drawnFor) drawnFor = id;
}

/**
 * Kevin, 2026-11-30: the pull that puts a walked-into card away on a phone — down, mostly
 * straight, at least 70 px, with the card at its top (a pull further down the card scrolls
 * back up, as it always did). `dy` is downward-positive.
 */
export function walkUpSwipe({ dx = 0, dy = 0, top = 0 } = {}) {
  return top <= 0 && dy >= 70 && Math.abs(dx) < dy * 0.75;
}
// Touch events, not pointer ones: a pull the browser takes for an overscroll cancels the
// pointer but still reports its touches.
let pull = null;
function onTouchStart(e) {
  const root = e.currentTarget, st = root._insp;
  pull = null;
  if (!st?.quiet || !st.ctx?.isPhone || e.touches?.length !== 1 || root.scrollTop > 0) return;
  if (e.target?.closest?.('input, select, textarea, .insp-tabs')) return;
  const t = e.touches[0];
  pull = { x: t.clientX, y: t.clientY, dx: 0, dy: 0 };
}
function onTouchMove(e) {
  const root = e.currentTarget;
  if (!pull || e.touches?.length !== 1) { pull = null; root.style.transform = ''; return; }
  const t = e.touches[0];
  pull.dx = t.clientX - pull.x;
  pull.dy = t.clientY - pull.y;
  // The card follows the finger a little, so the pull reads as one.
  root.style.transform = pull.dy > 0 && root.scrollTop <= 0 ? `translateY(${Math.round(Math.min(120, pull.dy * 0.5))}px)` : '';
}
function onTouchEnd(e) {
  const root = e.currentTarget, p = pull;
  pull = null;
  root.style.transform = '';
  if (p && e.type === 'touchend' && walkUpSwipe({ dx: p.dx, dy: p.dy, top: root.scrollTop })) root._insp?.ctx?.actions?.dismissWalkUp?.();
}
const TOUCH = [['touchstart', onTouchStart], ['touchmove', onTouchMove], ['touchend', onTouchEnd], ['touchcancel', onTouchEnd]];

export async function mount(el, ctx = {}) {
  host = el;
  el.addEventListener('click', onClick);
  for (const [type, fn] of TOUCH) el.addEventListener(type, fn, { passive: true });
  rovingTabs(el);
  await refresh(el, ctx);
}

/** Every time Inspect opens: draw the building in hand now, not the one it first opened on. */
export async function shown(el, ctx = {}) {
  host = el;
  await refresh(el, ctx);
}

export function unmount(el) {
  el.removeEventListener('click', onClick);
  for (const [type, fn] of TOUCH) el.removeEventListener(type, fn);
  if (host === el) host = null;
  drawnFor = null;
  el.replaceChildren();
}

/** For the tests: the plate and grade helpers, pure. */
export const _test = { plateFor, fallbackChips, fallbackResidents, walkUpSwipe };
