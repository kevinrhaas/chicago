/** Welcome presentation; destinations and safe spawn belong to the shared model. */
import { startRow, addStartPick } from './roam-start-pick.js';
import { scenePresentation } from './scene-presentation.js';
import { iconSvg } from './menu-icons.js';
import { markTerms } from './term-tips.js';
import { placeDistance, arrowTurn, cardinal, ARROW_SVG, hiddenReason } from './goto.js';
import { formatDistance } from './units.js';
import { SORTS, normal } from './destinations.js';
import { t } from './strings/index.js';
import './strings/arrival.js';
import { settleFold } from './gate-device.js';

/** T-2740: the chosen order lasts the session (a tab), like the rest of an outing. */
const SORT_KEY = 'chicago4d.goto.sort';
const sortStore = (() => { try { return globalThis.sessionStorage ?? null; } catch { return null; } })();

/** Go to's filters (T-2632, DESIGN §07): All, then Places · Stops · People · Businesses ·
 *  Viewpoints. A kind the scene has none of is not offered. Corners stay in All's search.
 *  T-4118 (Kevin, 2026-12-09): Stops, every transit stop and station of the year; Businesses,
 *  the directory's firms by firm, trade or old address (the Map's Business listings moved here). */
export const GO_TO_KINDS = [['all', 'All'], ['structure', 'Places'], ['stop', 'Stops'], ['person', 'People'],
  ['business', 'Businesses'], ['anchor', 'Views'], ['photo', 'Photos']];
/** The filters a scene offers: All, and each kind it has at least one of. */
export const offeredKinds = (destinations) => GO_TO_KINDS
  .filter(([id]) => id === 'all' || destinations.search('', { kind: id, includeReconstructed: true }).length > 0);
/** A row's distance and bearing from where the visitor stands: 'here' within 4 m, else
 *  { words: '120 m NE', turn: degrees for the arrow }; null with no position. */
export function rowDistance(row, v, units = 'imperial') {
  const d = placeDistance(row, v);
  if (!d) return null;
  if (d.m < 4) return { here: true, words: 'here' };
  return { here: false, words: `${formatDistance(d.m, units)} ${cardinal(d.bearing)}`, turn: arrowTurn(d, v) };
}
// T-2120: six one-tap starting points per scene, picked for what they show of the
// town; any anchor the scene does not carry is skipped, and a scene with no list
// offers its own first viewpoints instead.
export const QUICK_STARTS = {
  1812: [['first_fort_dearborn', 'Fort Dearborn', 'fort'], ['first_fort_gate', 'Main gate', 'gate'],
    ['first_fort_parade', 'Parade ground', 'court'], ['first_fort_wharf', 'Fort wharf', 'wharf'],
    ['kinzie_house_across_river', 'Kinzie house', 'door'], ['lees_place_cabin', 'Lee’s Place', 'garden']],
  1835: [['from_above', 'Town from above', 'aerial'], ['fort_dearborn', 'Fort Dearborn', 'fort'],
    ['forks', 'The forks', 'forks'], ['south_water', 'South Water St.', 'street'],
    ['newberry_dole_wharf', 'The wharf', 'wharf'], ['north_branch_bridge_deck', 'North Branch bridge', 'bridge']],
  1893: [['grand_basin_west_bank', 'Grand Basin', 'wharf'], ['stony_island_entrance', 'Stony Island gate', 'gate'],
    ['jaunt_ferris_wheel_site', 'Ferris Wheel site', 'view'], ['midway_at_woodlawn', 'Midway', 'street'],
    ['wooded_island', 'Wooded Island', 'park'], ['south_side_elevated_fair_approach', 'Elevated station', 'train']],
  '1893_downtown': [['congress_alley_elevated_approach', 'Congress terminal', 'train'],
    ['state_south_water', 'State & South Water', 'corner'], ['state_cable', 'Cable cars', 'street'],
    ['central_station_approach', 'Central Station', 'arch'], ['prairie_1800', '1800 Prairie', 'mansion'],
    ['lake_park', 'Lake Park', 'park']],
  '1893_englewood': [['holmes_63rd_wallace', 'Holmes building', 'corner'], ['holton_drugstore', 'Drugstore corner', 'door'],
    ['sixty_third_west', '63rd Street', 'street'], ['englewood_station', 'Englewood station', 'train'],
    ['wallace_row', 'Wallace Street', 'street'], ['englewood_from_above', 'From above', 'aerial']],
  '1893_ashland': [['harrison_house', 'Harrison house', 'mansion'], ['harrison_gate', 'Front gate', 'gate'],
    ['ashland_boulevard_north', 'The boulevard', 'street'], ['epiphany_church', 'Epiphany Church', 'church'],
    ['ashland_from_above', 'From above', 'aerial']],
  '1893_stock_yards': [['stock_yards_gate', 'The stone gate', 'gate'], ['stock_yards_exchange', 'The Exchange', 'arch'],
    ['stock_yards_pens', 'The pens', 'view'], ['transit_house', 'Transit House', 'door'],
    ['packing_houses', 'Packing houses', 'street'], ['stock_yards_from_above', 'From above', 'aerial']],
  '1893_north_side': [['criminal_court', 'Criminal Court', 'arch'], ['criminal_court_door', 'The court door', 'door'],
    ['county_jail', 'County Jail', 'gate'], ['jail_cell_house', 'Cell house', 'street'],
    ['clark_street_north', 'Clark Street', 'corner'], ['north_side_from_above', 'From above', 'aerial']],
  // T-3436: the owner, 2026-11-06: "they are all eyes and a long text that takes up too much
  // space and we have new interesting viewpoints like pullman and the church".
  1904: [['prairie_from_above', 'From above', 'aerial'], ['glessner_house', 'Glessner', 'arch'],
    ['pullman_house', 'Pullman', 'mansion'], ['field_house', 'Field', 'mansard'],
    ['first_presbyterian', 'Church', 'church'], ['haunted_battle_ground', '1812 battle', 'ghost']],
  // T-4046 (the owner, 2026-12-07): 1871's showpieces, the same places Free roam can start at.
  1871: [['start_court_house', 'Court House', 'court'], ['start_state_street', 'State Street', 'street'],
    ['start_river_mouth', 'River mouth', 'wharf'], ['start_ball_grounds', 'Ball grounds', 'park'],
    ['sunday_water_tower', 'Water Tower', 'view'], ['whole_city', 'From above', 'aerial']],
  // T-4405 (the owner, 2026-12-18: "open at a great fair entrance by default"): 1933 opens at the
  // North Entrance's pylons; the same places Free roam can start at.
  1933: [['start_north_entrance', 'North Entrance', 'gate'], ['start_avenue_of_flags', 'Avenue of Flags', 'street'],
    ['jaunt_hall_of_science_court', 'Hall of Science', 'court'], ['jaunt_sky_ride_west', 'Sky Ride', 'view'],
    ['jaunt_adler_approach', 'Adler', 'view'], ['jaunt_travel_and_transport_view', 'Travel and Transport', 'view']],
};
export function createWelcome({ gate, scene = { id: '1835', target_date: '1835-07-01' }, sceneDate = () => scene.target_date, destinations, enter, resume, pause, hasEntered, onJaunts = () => {}, onExplore = () => {}, onTreks = () => {}, onYears = null, isTouch = false,
  // T-2630: told before the card shows, so the Navigator's Jaunts app hands back the
  // Jaunts list and the Go to search it borrowed.
  onShow = () => {},
  // T-2632: where the visitor stands ({ e, n, bearingDeg }) and their units, for each row's
  // distance and bearing.
  visitor = () => null, units = () => 'imperial',
  // T-2633: the grades the Confidence view is hiding; their rows are dimmed and say why.
  hiddenGrades = () => [],
  // T-2664: the Field Check's offer (js/tour-offer.js: due(), spend(how)) and what taking
  // it does; any other way into the town while it shows declines it, for good.
  offer = null, onTour = () => false,
  // T-3436: the scene's pictures file (a promise), read the first time Go to shows, for Photos.
  photos = null,
  // T-4046: Free roam's starting place (js/roam-starts.js), or null: Free roam keeps the spawn.
  starts = null,
  // T-4118: a directory firm's record card (main.js inspectBusiness), offered beside its row.
  onRecord = null }) {
  const $ = id => document.getElementById(id);
  const title = $('gate-title'), body = $('welcome'), close = $('welcome-close');
  const closeX = $('welcome-x'); // T-3578: the upper-right close key
  const years = $('welcome-years');
  const picker = $('welcome-picker'), jaunts = $('welcome-jaunts-region');
  // T-4409: the year's Treks, beside Free roam (main.js shows the choice in a year with treks).
  const treks = $('welcome-treks-region'), treksBtn = $('welcome-treks');
  const CHOICES = [['explore', 'welcome-explore'], ['jaunts', 'welcome-jaunts'], ['treks', 'welcome-treks']];
  const search = $('welcome-search'), list = $('welcome-results'), message = $('welcome-message');
  const roam = $('home-roam'), back = $('welcome-back');
  const tourOffer = $('tour-offer');
  let state = 'arrival', kind = 'all', limit = 40;
  let sort = (() => { try { return sortStore?.getItem(SORT_KEY); } catch { return null; } })();
  const sorts = destinations.sorts ?? SORTS;
  if (!sorts.some(s => s.id === sort)) sort = 'near';
  $('welcome-jaunts').insertAdjacentHTML('afterbegin', iconSvg('jaunts', 22));
  $('welcome-explore').insertAdjacentHTML('afterbegin', iconSvg('start', 22));
  treksBtn?.insertAdjacentHTML('afterbegin', iconSvg('finish', 22));
  roam.insertAdjacentHTML('afterbegin', iconSvg('explore', 22));
  roam.setAttribute('aria-label', isTouch ? 'Free roam: tap to enter Chicago' : 'Free roam: enter Chicago');
  // T-4046 (the owner, 2026-12-07: "free roam starting at…", from a list of the best places):
  // one quiet "Starting at" choice under Free roam, kept per year on this device. A native
  // select under a face (roam-start-pick.js), so a phone gets its own picker; gone inside a
  // choice's tabs (walk.css). In 1871 the Great Fire and After the fire add theirs (main.js).
  if ((starts?.list?.() ?? []).length > 1) {
    const row = startRow(roam.parentElement, t('arrival.welcome.startAt', null, 'Starting at'));
    addStartPick(row, starts, { slot: 'before', id: 'roam-start', aria: t('arrival.welcome.startAtLabel', null, 'Free roam starts at') });
  }
  back.innerHTML = iconSvg('back', 20);
  search.insertAdjacentHTML('beforebegin', iconSvg('search', 16));
  const listed = QUICK_STARTS[scene.id] || (scene.anchors || []).slice(0, 6).map(a => [a.id, a.short || a.label || a.id, a.glyph || 'view']);
  for (const [id, label, glyph] of listed) {
    if (!destinations.byId('anchor', id)) continue;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'welcome-quick-start'; button.dataset.id = id;
    button.innerHTML = iconSvg(glyph, 20);
    const name = document.createElement('span'); name.textContent = label; button.appendChild(name);
    button.title = destinations.byId('anchor', id).label;
    button.addEventListener('click', () => choose('anchor', id));
    $('welcome-quick').appendChild(button);
  }
  let offered = new Set(offeredKinds(destinations).map(([id]) => id));
  for (const [id, label] of GO_TO_KINDS) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = label; button.dataset.kind = id;
    button.setAttribute('aria-pressed', String(id === kind));
    // T-2632 (QA-14): no chip for a kind with nothing in it — no "Corners 0".
    if (!offered.has(id)) button.hidden = true;
    button.addEventListener('click', () => {
      kind = id; limit = 40;
      for (const b of $('welcome-kinds').children) b.setAttribute('aria-pressed', String(b === button));
      render();
    });
    $('welcome-kinds').appendChild(button);
  }
  const sortSelect = $('welcome-sort');
  if (sortSelect) {
    for (const { id, label } of sorts) sortSelect.add(new Option(label, id, false, id === sort));
    sortSelect.value = sort;
    sortSelect.addEventListener('change', () => {
      sort = sorts.some(s => s.id === sortSelect.value) ? sortSelect.value : 'near'; limit = 40;
      try { sortStore?.setItem(SORT_KEY, sort); } catch { /* the order still applies to this page */ }
      render(); list.scrollTop = 0;
    });
  }
  // T-3436: Photos is offered once the pictures file is read; the first Go to reads it.
  let photosAsked = false;
  function askPhotos() {
    if (photosAsked || !photos || destinations.photosAdded) return;
    photosAsked = true;
    Promise.resolve().then(() => photos()).then((doc) => {
      if (!destinations.addPhotos?.(doc)) return;
      offered = new Set(offeredKinds(destinations).map(([id]) => id));
      for (const b of $('welcome-kinds').children) b.hidden = !offered.has(b.dataset.kind) && b.dataset.kind !== kind;
      if (!picker.hidden) render();
    }).catch(() => { /* Go to works without its Photos */ });
  }
  function render() {
    askPhotos();
    let here = null; try { here = visitor(); } catch { here = null; }
    const rows = destinations.search(search.value, { kind, includeReconstructed: true, sort, visitor: here });
    list.replaceChildren(); message.textContent = '';
    for (const row of rows.slice(0, limit)) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'welcome-destination';
      button.dataset.kind = row.kind; button.dataset.id = row.id;
      const name = document.createElement('strong'), detail = document.createElement('span');
      name.textContent = row.label;
      if (row.title) button.title = row.title;
      // T-3436: a photo view shows its picture; a viewpoint its own glyph.
      if (row.kind === 'photo' && row.thumb) {
        const img = document.createElement('img');
        img.className = 'welcome-thumb'; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = row.thumb;
        img.addEventListener('error', () => img.classList.add('is-missing'), { once: true });
        button.classList.add('has-lead'); button.append(img);
      } else if (row.kind === 'anchor' || row.kind === 'place') {
        const lead = document.createElement('i'); lead.className = 'welcome-glyph'; lead.innerHTML = iconSvg(row.glyph || 'view', 18);
        button.classList.add('has-lead'); button.append(lead);
      }
      const located = Number.isFinite(row.e) && Number.isFinite(row.n);
      // No invented destination for a person or firm whose address is unknown.
      detail.textContent = located || row.directory ? row.sub : `${row.label} — no known starting place`;
      if (row.kind === 'photo' && row.credit) detail.textContent += ` · ${row.credit}`;
      // T-2740: the line says what the list is ordered by when the title does not.
      const by = sort === 'owner' ? row.owner : sort === 'address' ? row.address?.text : null;
      if (by && !normal(row.label).includes(normal(sort === 'address' ? String(row.address.number) : by))) detail.textContent += ` · ${by}`;
      const text = document.createElement('div'); text.className = 'welcome-dest-text';
      text.append(name, ' ', detail);
      button.append(text); button.disabled = !located && !row.directory;
      // T-2633: a grade the Confidence view is hiding is dimmed, and says why in one line.
      let off = null; try { off = new Set(hiddenGrades() ?? []); } catch { off = new Set(); }
      if ((row.kind === 'structure' || row.kind === 'business') && row.presence && off.has(row.presence)) {
        button.classList.add('is-hidden-grade'); button.dataset.hiddenGrade = row.presence;
        const why = document.createElement('small'); why.className = 'welcome-why'; why.textContent = hiddenReason(row.presence);
        text.append(' ', why);
      }
      // T-2632: how far, and which way, from where you stand.
      const v = here;
      const d = located ? rowDistance(row, v, units()) : null;
      if (d) {
        const dist = document.createElement('span'); dist.className = 'welcome-dist';
        if (d.here) dist.append(d.words);
        else {
          const arrow = document.createElement('i'); arrow.setAttribute('aria-hidden', 'true');
          arrow.style.setProperty('--turn', `${d.turn}deg`); arrow.innerHTML = ARROW_SVG;
          const words = document.createElement('small'); words.textContent = d.words;
          dist.append(arrow, words);
        }
        button.append(' ', dist);
      }
      button.addEventListener('click', () => choose(row.kind, row.id));
      list.appendChild(button);
      // T-4118: a directory firm offers what the Map's Business listings did: the row goes to its
      // storefront (or the modeled stable), and Directory record opens the listing's card.
      if (row.directory) {
        const go = row.directory.research?.modeled_structure_id ? 'Go to modeled stable' : 'Go to storefront';
        button.title = go;
        if (onRecord && state === 'world') {
          const record = document.createElement('button');
          record.type = 'button'; record.className = 'welcome-link welcome-dest-record'; record.textContent = 'Directory record';
          record.addEventListener('click', () => { try { onRecord(row); } catch { /* the row still goes there */ } });
          list.appendChild(record);
        }
      }
    }
    if (!rows.length) message.textContent = 'No matching places. Try another name or kind.';
    if (rows.length > limit) {
      const more = document.createElement('button'); more.type = 'button';
      more.className = 'welcome-link'; more.textContent = 'More places';
      more.addEventListener('click', () => { limit += 40; render(); }); list.appendChild(more);
    }
  }
  // T-2120: every sub-view has a way back to the three choices — the back arrow, or Escape.
  function expanded(which) {
    for (const [w, id] of CHOICES) $(id)?.setAttribute('aria-expanded', String(w === which));
  }
  function top() {
    const was = gate.dataset.region;
    picker.hidden = jaunts.hidden = true; if (treks) treks.hidden = true; delete gate.dataset.region;
    expanded(null);
    $(CHOICES.find(([w]) => w === was)?.[1] ?? 'welcome-jaunts').focus({ preventScroll: true });
  }
  function region(which) {
    const explore = which === 'explore';
    picker.hidden = !explore; jaunts.hidden = which !== 'jaunts'; if (treks) treks.hidden = which !== 'treks';
    gate.dataset.region = which;
    expanded(which);
    // A phone would raise its keyboard over the quick starts; focus the region instead.
    if (explore) { onExplore(); render(); if (isTouch) { picker.tabIndex = -1; picker.focus({ preventScroll: true }); } else search.focus(); }
    else if (which === 'treks') {
      try { onTreks(); } catch { /* the list says so itself */ }
      if (!treksBtn?.getClientRects().length) { treks.tabIndex = -1; treks.focus({ preventScroll: true }); }
    } else {
      onJaunts();
      // T-2046: held sideways the compact welcome hides the button that was just
      // pressed, so focus would fall to the page; give it to the region it opened.
      if (!$('welcome-jaunts').getClientRects().length) { jaunts.tabIndex = -1; jaunts.focus({ preventScroll: true }); }
    }
  }
  // T-0472. A scene's own interpretive cards: what an event is called, whose accounts
  // it rests on, where they disagree. The text is the project's; each quote is a
  // source's words with its attribution, and a held card says so on its face.
  function about(year) {
    const cards = (scene.cards || []).filter(card => card && card.title && card.text);
    const box = $('welcome-about'), list = $('welcome-about-cards');
    box.hidden = !cards.length; list.replaceChildren();
    if (!cards.length) return;
    box.querySelector('summary').textContent = `About ${year}: names, evidence and what is not shown`;
    for (const card of cards) {
      const article = document.createElement('article'), h = document.createElement('h3'), p = document.createElement('p');
      article.className = 'welcome-about-card'; article.dataset.card = card.id;
      h.textContent = card.title; p.textContent = card.text;
      article.append(h, p);
      for (const q of card.quotes || []) {
        const figure = document.createElement('figure'), quote = document.createElement('blockquote'), cite = document.createElement('figcaption');
        quote.textContent = `“${q.text}”`; cite.textContent = q.cite;
        figure.append(quote, cite); article.appendChild(figure);
      }
      if (card.review_required) {
        const held = document.createElement('p');
        held.className = 'welcome-about-held'; held.textContent = card.review_note;
        article.appendChild(held);
      }
      list.appendChild(article);
    }
  }
  function show({ focus = true } = {}) {
    // T-4188: a card still folding into the Navigator comes home first.
    try { settleFold(); } catch { /* the card is home either way */ }
    try { onShow(); } catch { /* the card shows regardless */ }
    pause(); state = 'welcome'; gate.hidden = false; gate.dataset.state = state;
    delete gate.dataset.region;
    body.hidden = false; picker.hidden = true; jaunts.hidden = true; if (treks) treks.hidden = true;
    expanded(null);
    const presentation = scenePresentation(scene.id, sceneDate() || scene.target_date);
    title.textContent = presentation.welcomeTitle;
    gate.querySelector('.welcome-intro').textContent = presentation.intro;
    // T-2662: the intro is where Reconstructed and Sources first appear: tap either for its line.
    markTerms(gate.querySelector('.welcome-intro'));
    about(presentation.year);
    // T-2613: the eyebrow is the device's ARRIVED stamp; Free roam (#home-roam) is the
    // third choice, straight into the town.
    gate.querySelector('.gate-eyebrow').textContent = presentation.stamp;
    close.hidden = !hasEntered();
    if (closeX) closeX.hidden = close.hidden;
    // The teen playtest, 2026-12-05: Other years, from the town's Home, jaunt or no jaunt.
    if (years) years.hidden = !onYears || !hasEntered();
    if (tourOffer) { let due = false; try { due = !!offer?.due?.(); } catch { due = false; } tourOffer.hidden = !due; }
    if (focus) title.focus({ preventScroll: true });
  }
  function choose(type, id) {
    // T-2630: in the town, the Navigator's Go to (this same search, lent to it) picks a
    // place too; only the card's own sub-views need the card.
    if (state !== 'welcome' && !(state === 'world' && type !== 'jaunts' && type !== 'explore' && type !== 'treks')) return false;
    if (type === 'jaunts' || type === 'explore' || (type === 'treks' && treks && !treksBtn?.hidden)) { region(type); return true; }
    const target = type === 'spawn' ? null : destinations.byId(type, id);
    if (type !== 'spawn' && !target) return false;
    if (!target?.directory) onExplore();
    if (!enter(target)) {
      message.textContent = 'There is no safe starting place here. Please choose another.';
      return false;
    }
    state = 'world'; gate.dataset.state = state;
    // T-2664: the offer was on screen and the visitor went in another way: declined.
    if (tourOffer && !tourOffer.hidden) { tourOffer.hidden = true; try { offer?.spend?.('declined'); } catch { /* shown again next time */ } }
    // Drop focus from the now-hidden search before movement keys are used.
    document.activeElement?.blur();
    return true;
  }
  function returnToWorld() {
    if (state !== 'welcome' || !hasEntered() || !resume()) return false;
    state = 'world'; gate.dataset.state = state;
    // T-2625: Start / Jaunts lives in the Navigator now; focus returns to it where it shows,
    // else to the Navigator's own handle (the grip on a phone, the rail's key on a desktop).
    const back = ['btn-start', 'nav-grip', 'nav-collapse'].map((id) => document.getElementById(id))
      .find((el) => el?.checkVisibility?.() ?? el?.getClientRects?.().length > 0);
    (back ?? $('btn-start')).focus();
    return true;
  }
  $('welcome-jaunts').addEventListener('click', () => region('jaunts'));
  $('welcome-explore').addEventListener('click', () => region('explore'));
  treksBtn?.addEventListener('click', () => region('treks'));
  back.addEventListener('click', top);
  roam.addEventListener('click', () => {
    // T-4046: this way in (and only this one) starts at the chosen place.
    starts?.arm?.();
    try { choose('spawn'); } finally { starts?.disarm?.(); }
  });
  tourOffer?.addEventListener('click', () => {
    tourOffer.hidden = true;
    try { offer?.spend?.('taken'); } catch { /* the tour still starts */ }
    onTour();
  });
  $('btn-start').addEventListener('click', show);
  close.addEventListener('click', returnToWorld);
  years?.addEventListener('click', () => { if (returnToWorld()) onYears?.(); });
  closeX?.addEventListener('click', returnToWorld);
  search.addEventListener('input', () => { limit = 40; render(); });
  window.addEventListener('keydown', event => {
    if (gate.hidden) return;
    // Menu typing and navigation must never reach the world's keyboard handlers.
    event.stopImmediatePropagation();
    if (event.key === 'Escape') { event.preventDefault(); if (gate.dataset.region) top(); else returnToWorld(); }
    if (event.key !== 'Tab') return;
    const controls = [...gate.querySelectorAll('button:not(:disabled), input, select:not(:disabled), a[href]')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === title)) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !gate.contains(document.activeElement))) {
      event.preventDefault(); first?.focus();
    }
  }, true);
  // T-2630: `refresh` re-runs the search, for the Navigator's Go to when it shows.
  return { get state() { return state; }, enter: choose, show, close: returnToWorld, refresh: () => render() };
}
