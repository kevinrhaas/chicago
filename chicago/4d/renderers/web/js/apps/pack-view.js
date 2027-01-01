/**
 * Pack (SCR 47), loaded the first time it opens (T-4118, Kevin's testing notes, 2026-12-09:
 * "collect things in your pack and use them").
 *
 * SCOPE OF THE FIRST VERSION. One screen for the year the visitor is in: each thing in the
 * pack with what it is, when and where it was got, its Use keys and Leave it; under them,
 * Still to find, the year's other things with where each is had. The items, where each comes
 * from and what each Use does are js/pack-items.js's (its header has what is left for later).
 * Taking is the Nearby menu's (main.js asks offersAt); this screen only shows and uses.
 *
 * Plain DOM calls only, so tools/test_pack.mjs drives it on a fake page.
 */
import { t } from '../strings/index.js';
import '../strings/pack.js';
import { pack as pagePack, ITEMS, itemsOf, itemWords } from '../pack-items.js';
import { journalFor, nextStep } from '../encounter-journal.js';
import { progressLine, visitPicker } from '../encounter-visits.js';
import { dayWords } from '../met-found-view.js';

const sceneId = (ctx) => String(ctx?.scene?.id ?? ctx?.scene?.target_date?.slice(0, 4) ?? '');
let view = null;

function make(doc, tag, cls, text) {
  const el = doc.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

/** The posted newspaper of the year in town (data/readables): the 1871 paper's second Use. */
export function postedPaper(readables) {
  return (readables?.list ?? []).find((r) => r?.kind === 'newspaper') ?? null;
}

/** What each Use does, given the page (`ctx`). Answers false where it could not. */
export function useItem(id, use, ctx = {}, { doc = globalThis.document } = {}) {
  const it = ITEMS[id];
  const nav = ctx.navigator;
  if (!it || (ctx.scene && !itemsOf(sceneId(ctx)).includes(id))) return false;
  if (use === 'map') return nav?.select ? Promise.resolve(nav.select('map', { focus: true })) : false;
  if (use === 'businesses') {
    if (!nav?.select) return false;
    return Promise.resolve(nav.select('goto', { focus: true })).then((ok) => {
      const chip = doc?.querySelector?.('#welcome-kinds [data-kind="business"]');
      if (chip && !chip.hidden && chip.getAttribute?.('aria-pressed') !== 'true') chip.click?.();
      return ok;
    });
  }
  if (use === 'stops') {
    // T-4170: the fare's Use: Go to on its Stops filter, where the horse-car stops are listed
    if (!nav?.select) return false;
    return Promise.resolve(nav.select('goto', { focus: true })).then((ok) => {
      const chip = doc?.querySelector?.('#welcome-kinds [data-kind="stop"]');
      if (chip && !chip.hidden && chip.getAttribute?.('aria-pressed') !== 'true') chip.click?.();
      return ok;
    });
  }
  if (use === 'read') {
    const r = ctx.api?.readables?.list?.find?.((x) => x.id === it.readable);
    if (!r) return false;
    ctx.api.readables.open(r);
    return true;
  }
  if (use === 'posted') {
    const r = postedPaper(ctx.api?.readables);
    if (!r) return false;
    ctx.api.readables.open(r);
    return true;
  }
  return false;
}

export function createPackView(el, ctx = {}, { store = pagePack } = {}) {
  const doc = el.ownerDocument;
  let context = ctx;
  const reading = new Set();     // items whose reading is open
  el.replaceChildren();
  const intro = make(doc, 'p', 'nav-sub pk-intro');
  const list = make(doc, 'div', 'pk-list');
  const visits = make(doc, 'details', 'pk-visits');
  const still = make(doc, 'section', 'pk-still');
  const status = make(doc, 'p', 'nav-sub pk-status');
  status.setAttribute('role', 'status');
  el.append(intro, list, visits, still, status);
  let said = '';

  function key(text, cls, fn) {
    const b = make(doc, 'button', `nav-key ${cls}`, text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }

  function paint() {
    const y = sceneId(context);
    const ids = itemsOf(y);
    const held = store.held(y);
    const people = journal.people().reverse();
    const encounters = people.filter(p => p.clue || p.item).sort((a, b) => Number(!!a.complete) - Number(!!b.complete));
    const api = context.api;
    const find = id => {
      if (sceneId(context) !== y || !api?.placedInTown?.(id) || !api?.findPerson) return false;
      void api.findPerson(id);
      return true;
    };
    intro.textContent = ids.length ? t('pack.intro', { year: y }) : t('pack.none', { year: y.slice(0, 4) });
    list.replaceChildren(...held.map(({ id, d, from }) => {
      const words = itemWords(id);
      const card = make(doc, 'article', 'pk-item');
      card.dataset.item = id;
      card.append(make(doc, 'h3', 'nav-label pk-title', words.title), make(doc, 'p', 'nav-sub pk-about', words.about),
        make(doc, 'p', 'nav-sub pk-got', t('pack.got', { day: dayWords(d), from })));
      const keys = make(doc, 'div', 'pk-uses');
      for (const use of ITEMS[id].uses) {
        keys.append(key(t(`pack.use.${use}`), 'pk-use', () => {
          said = '';
          if (use === 'reading') { if (reading.has(id)) reading.delete(id); else reading.add(id); paint(); return; }
          Promise.resolve(useItem(id, use, context, { doc })).then((ok) => { if (!ok) { said = t('pack.use.away'); paint(); } });
        }));
      }
      keys.append(key(t('pack.drop'), 'pk-drop', () => { store.drop(id); said = t('pack.drop.done'); paint(); }));
      card.append(keys);
      if (reading.has(id)) {
        const box = make(doc, 'div', 'pk-reading');
        box.append(make(doc, 'p', 'nav-sub', words.reading));
        if (postedPaper(context?.api?.readables)) {
          box.append(key(t('pack.use.posted'), 'pk-use', () => { if (!useItem(id, 'posted', context, { doc })) { said = t('pack.use.away'); paint(); } }));
        }
        card.append(box);
      }
      return card;
    }));
    if (encounters.length) {
      intro.textContent = 'Street errands · ' + (y === '1893_downtown' ? 'Downtown 1893' : y) + ' · Reconstructed';
      const leads = [];
      for (const p of encounters) {
        const card = make(doc, 'article', 'pk-item');
        card.dataset.item = (p.item ?? p.clue).id;
        card.append(progressLine(doc, p), make(doc, 'h3', 'nav-label pk-title', p.item?.label ?? 'Clue'),
          make(doc, 'p', 'nav-sub pk-about', p.name + ' · ' + p.clue.label));
        const visit = visitPicker(doc, { row: p, scene: y, visits: api?.streetVisits, find });
        if (visit) card.append(visit);
        else if (!p.complete && api?.placedInTown?.(p.id) && api?.findPerson)
          card.append(key('Find ' + p.name, 'pk-use', () => find(p.id)));
        card.append(make(doc, 'p', 'nav-sub pk-got', nextStep(p)));
        if (p.witness) card.append(make(doc, 'p', 'nav-sub', '“' + p.item.reply + '” — ' + p.witness.name));
        if (p.complete) list.append(card);
        else leads.push(card);
      }
      list.prepend(...leads);
    }
    visits.hidden = !people.length;
    visits.replaceChildren();
    if (people.length) {
      const stories = people.filter(p => p.state.story).length;
      visits.append(make(doc, 'summary', '', 'People met · ' + people.length + '  /  Stories heard · ' + stories));
      let shown = 0;
      const entries = make(doc, 'div', 'pk-records');
      const more = key('Show more people', 'pk-use', () => page());
      visits.append(entries, more);
      function page() {
        const end = Math.min(people.length, shown + 8);
        for (; shown < end; shown++) {
          const p = people[shown];
          const entry = make(doc, 'div', 'pk-person');
          const record = make(doc, 'div', 'pk-record');
          const hint = p.complete ? 'Errand complete' : p.state.next ? 'More to tell' : p.state.story ? 'Story heard' : 'Met';
          record.append(make(doc, 'strong', '', p.name), make(doc, 'div', 'nav-sub', hint));
          entry.append(record);
          if (api?.streetVisits || api?.findPerson) {
            const again = key('Meet again', 'pk-use', () => {
              if (sceneId(context) !== y || api?.streetVisits?.meet(y, p.id) || find(p.id)) return;
              status.textContent = p.name + ' is out of reach. Try where you met them.';
              status.scrollIntoView?.({ block: 'nearest' });
            });
            again.setAttribute('aria-label', 'Meet ' + p.name + ' again');
            entry.append(again);
          }
          entries.append(entry);
        }
        more.hidden = shown >= people.length;
      }
      page();
    }
    if (ids.length && !held.length && !encounters.length) list.append(make(doc, 'p', 'nav-sub pk-empty', t('pack.empty', { year: y })));
    const left = ids.filter((id) => !held.some((h) => h.id === id));
    still.replaceChildren();
    still.hidden = !left.length;
    if (left.length) {
      still.append(make(doc, 'h3', 'nav-label pk-head', t('pack.still')));
      const ul = make(doc, 'ul', 'pk-left');
      for (const id of left) {
        const li = make(doc, 'li', 'pk-left-item');
        li.dataset.item = id;
        li.append(make(doc, 'strong', '', itemWords(id).title), make(doc, 'span', 'nav-sub', t(`pack.item.${id.replace(/-/g, '')}.where`)));
        ul.append(li);
      }
      still.append(ul);
    }
    const messages = [said];
    if (store.error) messages.push(t(`pack.error.${store.error}`));
    if (journal.error) messages.push(t(`pack.journal.${journal.error}`));
    status.textContent = messages.filter(Boolean).join(' ') || t('pack.privacy');
  }

  let journal = journalFor(sceneId(context));
  let offJournal = journal.subscribe(paint);
  const off = store.subscribe?.(() => paint());
  paint();
  return {
    el, paint,
    refresh(c) {
      context = c ?? context;
      const next = journalFor(sceneId(context));
      if (next !== journal) {
        offJournal();
        visits.open = false;
        said = '';
        journal = next;
        offJournal = journal.subscribe(paint);
      }
      paint();
    },
    destroy() { offJournal(); off?.(); },
  };
}

export function mount(el, ctx = {}) {
  view?.destroy();
  view = createPackView(el, ctx);
}
export function shown(el, ctx = {}) { view?.refresh(ctx); }
export function unmount(el) { view?.destroy(); view = null; el.replaceChildren(); }
