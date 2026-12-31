/**
 * nearby-menu.js — the Nearby menu: what is around the visitor and what they can do with it.
 *
 * T-3978 (Kevin, 2026-12-03): *"when you came near someone or something then you get the right
 * side option button, you might have several on that list that you could interact with and then
 * you can menu through those on the right side, one of them might be examine and it opens the
 * detail card but every person or building at least has one interaction and they should be the
 * major things, things like trees and street ... could maybe be an additional around you menu
 * category at the end ... and you get nested menus down"*, and *"you interact with someone like
 * ask a question and then it landed back at the navigator and you could not do any more
 * interactions"*; and *"These I think would be the same menu as not with a controller too"*.
 *
 * So the menu lives on the right, under the Nearby key (index.html `#nearby-panel`), for the
 * controller, the keyboard, the mouse and a finger alike, and it is a stack of pages:
 *
 *   Nearby            current ride actions, transit, entrances, people, buildings, other things, then Around you
 *   └ a person        Examine, Greet, Tell me a story, Ask a question …
 *   └ Around you      trees, streets, lamps … grouped by kind where there are several
 *     └ Trees         each tree: Examine
 *
 * A row is `{ id, title, detail?, icon?, rows?, read?, run?, live?, aim? }`:
 *   rows()  opens a page of its own (a person, a building, a group)
 *   read()  opens a card to read (Examine). The menu stays where it is, marked as reading, and
 *           Back from the card comes back to the same row.
 *   run()   does something (Greet, Ask a question, Open door). The menu STAYS on the same page
 *           with the same row chosen, so the next thing can be done at once; a run that answers
 *           'close' (getting into a carriage) puts the menu away.
 *   live()  what the row says now ({ title, busy }), re-read while the page is up.
 *   aim()   where the thing is (a world point), so choosing it turns the view to face it.
 * Each page remembers the row that opened the next one, so Back lands where the visitor was.
 * Pure state here; main.js gives it the town (targets) and the screen (show, leave, readerClose).
 */
export function createNearbyMenu({ targets, show, leave, origin, attend = () => null, readerClose = () => {}, face = () => {} }) {
  let pages = [], reading = false, started = null, release = null;
  const clear = () => { release?.(); release = null; pages = []; started = null; reading = false; };
  const present = () => { reading = false; show(); };
  function start() { clear(); started = origin(); }
  function push(page) { pages.push(page); present(); }
  function close() { const to = started; clear(); leave(to); }
  function back() {
    if (!pages.length) return false;
    if (reading) { reading = false; readerClose(); present(); }
    else if (pages.length > 1) { pages.pop(); if (pages.length === 1) { release?.(); release = null; } present(); }
    else close();
    return true;
  }
  /** The top page's list is taken when the page is shown, not on every look at it. */
  function top() {
    let list = null;
    return { id: 'nearby', title: 'Nearby', top: true, rows: () => (list ??= targets()), fresh() { list = null; } };
  }
  const api = {
    get active() { return pages.length > 0; },
    get reading() { return reading; },
    /** The page on screen, or null while a card opened from it is being read. */
    get view() { return reading ? null : pages.at(-1) ?? null; },
    /** The page on screen, reading or not (the menu stays up beside the card). */
    get page() { return pages.at(-1) ?? null; },
    get depth() { return pages.length; },
    /** Kevin 2026-12-11 ("click on them again and close ... probably the same with everything"):
     *  is a page of the menu below its top list one for this thing? `match(page)` is asked of
     *  each (a person's page carries `actor`, a building's `b:<id>`, a thing's `t:<id>`). */
    holds(match) { return pages.some((page) => !page.top && !!match(page)); },
    /** Kevin 2026-12-07: open on a row's own page (a person picked by a click or a tap) — Back
     *  goes up to the whole Nearby list. */
    open(row = null) {
      start(); push(top());
      // Opened on a pick (R with someone picked): their page, the view left where it is.
      if (row) api.choose(row, { turn: false });
      return true;
    },
    /** A role card (an unnamed figure's) is read as a page of the menu; `actor`, the figure it
     *  is for, so a click on them again puts it away (Kevin 2026-12-11). */
    role(card, actor = null, rows = () => []) {
      if (!card) return;
      if (!pages.length) start();
      push({ id: 'role', actor, title: card.title, paragraphs: [card.description, card.basis, card.fallbackBasis, card.wardrobeBasis].filter(Boolean),
        note: [card.scene, 'Reconstructed role'].filter(Boolean).join(' · '), rows });
    },
    choose(row, { turn = true } = {}) {
      const page = pages.at(-1);
      if (!page || !row) return;
      page.focus = row.id;
      // Kevin 2026-12-09: "when you click on the thing can you pivot the view to be facing the
      // thing you are clicking on?" A row says where it is (`aim`); an action on a page faces
      // the page's own thing. Mouse, keys, controller and touch all choose here.
      const aim = turn ? row.aim ?? page.aim ?? null : null;
      if (aim) { try { face(aim, row); } catch { /* a turn never stops a choice */ } }
      if (row.rows) {
        if (pages.length === 1) { release?.(); release = attend(row) ?? null; }
        push({ ...row, id: row.id, rows: row.rows });
      } else if (row.read) {
        // Remember the current screen before a previously mounted Inspect opens synchronously.
        reading = true;
        show();
        row.read();
      }
      else if (row.run) {
        // T-3978: an action keeps the menu where it is, so the next one is a press away.
        if (row.run() === 'close') close(); else present();
      }
    },
    /** An action opened a card of its own (Greet opens the person's): it is read as Examine's is,
     *  and Back from it comes back here. */
    adoptReading() { if (!pages.length || reading) return false; reading = true; return true; },
    /** The card being read was put away some other way (its own close, another screen). */
    doneReading() { if (!reading) return false; reading = false; show(); return true; },
    back, clear, close,
    /** Back to the top with a fresh look round (after the visitor moved or the town changed). */
    refreshTop() { if (pages[0]?.fresh) pages[0].fresh(); },
  };
  return api;
}

/** Hand the movement controls back after a successful change of seat or a dismount. */
export const NEARBY_CLOSES = new Set(['get-in', 'climb-up', 'take-reins', 'throttle', 'board', 'board-upper', 'alight', 'off-now']);

/** All passing vehicles share one Interact thing. A menu row belongs to the car
 * it named, even if another with the same boarding label arrives before a press.
 * Recheck at the press as well as on the slower menu refresh. */
export function nearbyBoarding(row, ride, refresh) {
  const car = ride.target;
  const current = () => car && ride.target?.id === car.id && !ride.aboard;
  return {
    ...row, id: row.id + '/' + car?.id, detail: car?.name ?? row.detail,
    aim: () => current() ? row.aim() : null,
    live: () => current() ? row.live() : null,
    run() {
      if (current()) return row.run();
      refresh();
      return false;
    },
  };
}

// The camera can be several metres behind the seat. Look up the ride itself instead
// of guessing from the nearest vehicle or the direction of the view.
export function nearbyRide(api, interactions) {
  const team = api.townTransport?.ride?.aboard;
  if (team) return interactions.get(`driver:${team.id}`);
  if (api.trainRide?.seated) return interactions.get('train:aboard');
  if (api.transitRide?.aboard) return api.transitRide.thing;
  if (api.riding?.active) return api.riding.horse?.thing;
  const boat = api.pilot?.craft;
  if (!boat) return null;
  if (boat.layer === 'fleet') return interactions.get('fleet:helm');
  // T-4407: an 1893 electric launch or gondola: Hand her back to her pilot or gondolier, or Go ashore
  if (boat.layer === 'fair-launch') return interactions.get(boat.thingId ?? 'fair-launch:helm');
  return interactions.get(boat.layer === 'crossings' ? `boat:${boat.id}` : `vessel:${boat.id}`);
}

/** A physical entrance gets one direct Open/Close choice and any named visits. Leave
 * knock-only calls, gates and carriage menus alone. Only the ground-floor card can own
 * the door: the upstairs tenant and wall advertiser have separate, suffixed record IDs. */
export function nearbyEntrance(thing, actions, registered) {
  if (thing.kind !== 'door') return null;
  const swing = actions.find((a) => a.id === 'open' || a.id === 'close');
  if (!swing) return null;
  const visits = actions.filter((a) => a !== swing && a.id !== 'knock');
  const id = thing.structureId;
  const placeId = !id || registered ? id : `context:1871:${id}`;
  return { thing, placeId, swing, visits };
}

/** A building's long name split for a narrow row: "1801 Prairie Avenue — W. W. Kimball's …". */
export function splitTitle(text) {
  const s = String(text ?? '');
  const i = s.search(/\s[—–]\s/);
  return i > 0 ? [s.slice(0, i), s.slice(i + 3)] : [s, ''];
}

/** What a page's rows say, to know when to draw them again. */
export function rowsSignature(rows) {
  return rows.map((r) => `${r.id}|${r.title}|${r.detail ?? ''}|${r.busy ? 1 : 0}`).join('\n');
}

/**
 * Draw the menu's page into `root` (#nearby-panel).
 * @param {HTMLElement} root
 * @param {ReturnType<typeof createNearbyMenu>} model
 * @param {() => string} labels      the controller's own words for Select and Back, or ''
 * @param {object} [o]
 * @param {(name: string, size?: number) => string} [o.icon]   an icon's SVG
 * @param {boolean} [o.focus]        put focus on the chosen row (false while a card is read)
 */
export function renderNearby(root, model, labels, { icon = () => '', focus = true } = {}) {
  const page = model.page, doc = root.ownerDocument;
  if (!page) { root.replaceChildren(); root.hidden = true; return; }
  const el = (tag, text, cls) => {
    const n = doc.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n;
  };
  const box = el('section', '', 'nearby-menu');
  box.setAttribute('aria-label', page.title);
  box.classList.toggle('is-text', !!page.paragraphs);
  box.classList.toggle('is-reading', model.reading);
  const head = el('div', '', 'nearby-head');
  const back = el('button', '', 'nearby-back');
  back.type = 'button';
  const atTop = model.depth <= 1 && !model.reading;
  back.innerHTML = icon(atTop ? 'close' : 'back', 16);
  back.setAttribute('aria-label', atTop ? 'Close Nearby' : 'Back');
  back.title = atTop ? 'Close (Esc)' : 'Back (Esc)';
  back.onclick = () => model.back();
  const title = el('h2', page.title, 'nearby-title');
  head.append(back, title);
  box.append(head);
  if (page.note) box.append(el('p', page.note, 'nearby-note'));
  for (const text of page.paragraphs ?? []) box.append(el('p', text, 'nearby-text'));
  const list = el('div', '', 'nearby-rows');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', page.title);
  const buttons = [], liveButtons = [];
  const rows = page.paragraphs ? [] : page.rows();
  for (const row of rows) {
    const b = el('button', '', 'nearby-row');
    b.type = 'button'; b.dataset.choice = row.id;
    if (row.tone) b.dataset.tone = row.tone;
    if (row.icon) { const i = el('span', '', 'nearby-icon'); i.innerHTML = icon(row.icon, 18); i.setAttribute('aria-hidden', 'true'); b.append(i); }
    const words = el('span', '', 'nearby-words');
    const verb = el('span', row.title, 'nearby-name');
    words.append(verb);
    const detail = el('small', row.detail ?? '', 'nearby-detail');
    if (row.detail) words.append(detail);
    b.append(words);
    const number = buttons.length + 1;
    if (number <= 9) {
      const key = el('kbd', String(number), 'nearby-key'); key.setAttribute('aria-hidden', 'true');
      b.setAttribute('aria-keyshortcuts', String(number)); b.append(key);
    }
    if (row.rows) { const more = el('span', '›', 'nearby-more'); more.setAttribute('aria-hidden', 'true'); b.append(more); b.setAttribute('aria-haspopup', 'true'); }
    let shown = row;
    const paint = () => {
      b.setAttribute('aria-disabled', String(!shown || !!shown.busy));
      b.setAttribute('aria-label', [verb.textContent, row.detail].filter(Boolean).join(', '));
    };
    if (row.live) {
      let lastTitle = row.title;
      const refresh = () => {
        shown = row.live() ?? null;
        const text = shown?.title ?? 'Out of reach';
        if (lastTitle !== text) { verb.textContent = text; lastTitle = text; }
        paint();
      };
      refresh(); liveButtons.push(refresh);
    } else paint();
    b.onclick = () => { if (shown && !shown.busy) model.choose({ ...row, ...(row.live ? shown : null), id: row.id }); };
    list.append(b); buttons.push(b);
  }
  if (!page.paragraphs) box.append(list);
  if (!buttons.length && !page.paragraphs) box.append(el('p', 'Nothing is in reach. Walk closer or look toward something.', 'nearby-note'));
  const keys = labels();
  const touch = doc.defaultView?.matchMedia?.('(pointer: coarse)').matches;
  const hint = keys || (touch ? '' : '↑ ↓ choose · Enter select · Esc back');
  if (hint) box.append(el('p', hint, 'nearby-hint'));
  // A resident or a coachman can move a door while its button has focus.
  // Update the verb in place so it stays under the same finger or key.
  page.refresh = () => { for (const refresh of liveButtons) refresh(); };
  page.signature = rowsSignature(rows);
  box.onkeydown = (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const all = [back, ...buttons], i = all.indexOf(doc.activeElement);
    const delta = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (delta) { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + delta))].focus(); return; }
    if (e.key === 'Escape' || (e.key === 'ArrowLeft' && model.depth > 1)) { e.preventDefault(); e.stopPropagation(); model.back(); return; }
    if (e.key === 'ArrowRight' && doc.activeElement?.getAttribute?.('aria-haspopup')) { e.preventDefault(); doc.activeElement.click(); return; }
    // R (the key that opened it, and the controller's Nearby button) puts the menu away.
    if (e.code === 'KeyR' && !e.repeat) { e.preventDefault(); e.stopPropagation(); model.close(); return; }
    // Walking off with W A S D puts it away too; the next press walks.
    if (/^Key[WASD]$/.test(e.code) && !e.repeat) { model.close(); return; }
    const b = /^[1-9]$/.test(e.key) && buttons[Number(e.key) - 1];
    if (b) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) b.click(); }
  };
  root.replaceChildren(box);
  root.hidden = false;
  if (!focus) return;
  const target = buttons.find((b) => b.dataset.choice === page.focus) ?? buttons[0] ?? back;
  target.focus({ preventScroll: true });
  try { target.scrollIntoView({ block: 'nearest' }); } catch { /* old engines */ }
}
