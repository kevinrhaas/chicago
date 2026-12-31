/**
 * Log book (SCR 45), loaded the first time it opens (T-4118, Kevin's testing notes, 2026-12-09:
 * "Add log book and pack as main menu items and then you can review the log book").
 *
 * SCOPE OF THE FIRST VERSION. One screen: a row of year keys (the years with anything in them,
 * this one first, and All years), then for a year its Places, People, Jaunts finished, Things
 * you read, Rides, Photo hunt and Recognitions, and for All years a line per year, the field
 * log's counts and every Recognition. In this year a place is a key to Go to it, a person to
 * Find them, a jaunt to open it in Jaunts and a document to read it again; another year's names
 * are shown where the record kept them, and the rest are counted. The records are js/logbook.js's
 * (its header has what each one is and what is left for later). Nothing here writes a record.
 *
 * Plain DOM calls only, so tools/test_logbook.mjs drives it on a fake page.
 */
import { t } from '../strings/index.js';
import '../strings/logbook.js';
import '../strings/field-log.js';
import { logbook as pageLog, gatherYear, yearsWithRecords } from '../logbook.js';
import { metFound as pageMetFound } from '../met-found.js';
import { huntSet } from '../photo-hunt.js';
import { dayWords } from '../met-found-view.js';
import { fieldLog as pageFieldLog } from '../field-log.js';

const local = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const sceneYear = (ctx) => String(ctx?.scene?.id ?? ctx?.scene?.target_date ?? '').slice(0, 4);

let view = null;

function make(doc, tag, cls, text) {
  const el = doc.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

/** The Log book's screen on `el`. `stores` are the page's own unless a test hands its fakes. */
export function createLogbookView(el, ctx = {}, { log = pageLog, metFound = pageMetFound, storage = local(), fieldLog = pageFieldLog } = {}) {
  const doc = el.ownerDocument;
  let context = ctx;
  let chosen = null;            // a year, or 'all'
  let names = null;             // this year's people directory: id → name, once read
  let asked = false;
  el.replaceChildren();
  const intro = make(doc, 'p', 'nav-sub lb-intro', t('logbook.intro'));
  const keys = make(doc, 'div', 'lb-years');
  keys.setAttribute('role', 'group');
  keys.setAttribute('aria-label', t('logbook.years'));
  const body = make(doc, 'div', 'lb-body');
  const status = make(doc, 'p', 'nav-sub lb-status');
  status.setAttribute('role', 'status');
  el.append(intro, keys, body, status);

  const here = () => sceneYear(context);
  const actions = () => context?.actions ?? {};
  const placeName = (id) => { try { return context?.api?.logbookPlace?.(id) ?? null; } catch { return null; } };

  function readNames() {
    if (asked || !actions().peopleDirectory) return;
    asked = true;
    Promise.resolve().then(() => actions().peopleDirectory()).then((dir) => {
      names = new Map((dir?.people ?? []).map((r) => [r.id, r.name]));
      if (chosen === here()) paint();
    }).catch(() => { asked = false; });
  }

  function section(title, rows, none) {
    const box = make(doc, 'section', 'lb-section');
    box.append(make(doc, 'h3', 'nav-label lb-head', title));
    if (!rows.length) { box.append(make(doc, 'p', 'nav-sub lb-none', none)); return box; }
    const list = make(doc, 'ul', 'lb-list');
    for (const r of rows) {
      const li = make(doc, 'li', 'lb-item');
      const words = make(doc, 'div', 'lb-words');
      words.append(make(doc, 'strong', 'lb-title', r.title));
      if (r.detail) words.append(make(doc, 'span', 'lb-detail', r.detail));
      li.append(words);
      if (r.act) {
        const b = make(doc, 'button', 'nav-key lb-act', r.actLabel);
        b.type = 'button';
        b.setAttribute('aria-label', `${r.actLabel}: ${r.title}`);
        b.addEventListener('click', () => r.act());
        li.append(b);
      }
      if (r.id) li.dataset.id = r.id;
      list.append(li);
    }
    box.append(list);
    return box;
  }

  const dock = () => { try { context?.navigator?.dock?.(); } catch { /* the device stays open */ } };
  const how = (list) => list.map((h) => t(`logbook.how.${h}`)).join(', ');

  /** Open Jaunts with one jaunt's card in view. */
  function openJaunt(id) {
    const nav = context?.navigator;
    Promise.resolve(nav?.select ? nav.select('jaunts', { focus: true }) : context?.api?.jauntsApp?.segment?.('jaunts')).then(() => {
      let tries = 0;
      const look = () => {
        const card = [...(doc.querySelectorAll?.('.jaunt-card') ?? [])].find((c) => c.dataset?.jaunt === id);
        if (card) { card.scrollIntoView?.({ block: 'center' }); card.querySelector?.('button')?.focus?.({ preventScroll: true }); return; }
        if (++tries < 20) setTimeout(look, 150);
      };
      look();
    });
  }

  function paintYear(y) {
    const g = gatherYear(y, { log, metFound, storage, huntSet: huntSet(y) });
    const now = y === here();
    if (now) readNames();
    // Places: named where the record kept a name or (this year) the town names it.
    const named = [], unnamed = [];
    for (const p of g.places) {
      // T-4815: older Go To records sometimes saved the Nearby fallback.
      // Resolve that id in its own year. Leave stored notes and actions intact.
      const lookup = now && (!p.title || p.title === 'A building');
      const title = (lookup && placeName(p.id)) || p.title;
      if (!title) { unnamed.push(p); continue; }
      named.push({ id: p.id, title, detail: [dayWords(p.day), how(p.how)].filter(Boolean).join(' · '),
        act: now && actions().goTo ? () => { actions().goTo(p.id); dock(); } : null, actLabel: t('logbook.go') });
    }
    if (unnamed.length) named.push({ title: now ? t('logbook.place.unnamed', { year: y }) : t('logbook.more', { n: unnamed.length, year: y }),
      detail: now ? String(unnamed.length) : '' });
    const people = [], nameless = [];
    for (const p of g.people) {
      const title = p.title || (now ? names?.get(p.id) : null);
      if (!title) { nameless.push(p); continue; }
      const find = actions().findPerson ?? actions().openPerson;
      people.push({ id: p.id, title, detail: [dayWords(p.day), how(p.how)].filter(Boolean).join(' · '),
        act: now && find ? () => { const r = find(p.id); if (actions().findPerson) dock(); return r; } : null, actLabel: t('logbook.find') });
    }
    if (nameless.length) people.push({ title: now && !names ? t('logbook.person.unnamed', { year: y }) : t('logbook.more', { n: nameless.length, year: y }),
      detail: now && !names ? String(nameless.length) : '' });
    const jaunts = g.jaunts.map((k) => ({ id: k.jaunt, title: k.title, detail: k.text,
      act: now ? () => openJaunt(k.jaunt) : null, actLabel: t('logbook.open') }));
    const readables = context?.api?.readables;
    const read = g.read.map((r) => {
      const doc0 = now ? readables?.list?.find?.((x) => x.id === r.id) : null;
      return { id: r.id, title: r.title || r.id, detail: dayWords(r.day),
        act: doc0 ? () => readables.open(doc0) : null, actLabel: t('logbook.open') };
    });
    const rides = g.rides.map((r) => ({ id: r.id, title: r.title || r.id,
      detail: [dayWords(r.day), r.n > 1 ? t('logbook.ride.times', { n: r.n }) : t('logbook.ride.once')].join(' · ') }));
    const parts = [
      section(t('logbook.places'), named, t('logbook.places.none')),
      section(t('logbook.people'), people, t('logbook.people.none')),
      section(t('logbook.jaunts'), jaunts, t('logbook.jaunts.none')),
      section(t('logbook.read'), read, t('logbook.read.none')),
      section(t('logbook.rides'), rides, t('logbook.rides.none')),
    ];
    if (g.hunt && (g.hunt.placed || g.hunt.skipped)) {
      parts.push(section(t('logbook.hunt'), [{ title: t('logbook.hunt.line', { placed: g.hunt.placed, total: g.hunt.total, day: dayWords(g.hunt.day) }) }], ''));
    }
    parts.push(section(t('logbook.awards'), g.awards.map((a) => ({ id: a.id, title: a.title, detail: dayWords(String(a.at).slice(0, 10)) || a.at })), t('logbook.awards.none')));
    body.replaceChildren(...parts);
  }

  function paintAll(years) {
    const lines = years.map((y) => {
      const g = gatherYear(y, { log, metFound, storage, huntSet: huntSet(y) });
      return { id: y, title: y, detail: t('logbook.year.line', { places: g.places.length, people: g.people.length, jaunts: g.jaunts.length }),
        act: () => { chosen = y; paint(); }, actLabel: t('logbook.open') };
    });
    let counts = null;
    try { counts = fieldLog?.read?.().counts ?? null; } catch { counts = null; }
    const tally = counts ? ['landed', 'firstInspect', 'jauntStarted', 'jauntFinished', 'showMe']
      .map((k) => ({ title: t(`fieldlog.row.${k}`), detail: String(counts[k] ?? 0) })) : [];
    body.replaceChildren(
      section(t('logbook.years'), lines, ''),
      section(t('logbook.awards'), log.awards().map((a) => ({ id: a.id, title: a.title, detail: [a.year, dayWords(String(a.at).slice(0, 10)) || a.at].join(' · ') })), t('logbook.awards.none')),
      ...(tally.length ? [section(t('logbook.counts'), tally, '')] : []),
    );
  }

  function paint() {
    const y = here();
    const years = yearsWithRecords({ log, metFound, storage, current: y || null, huntSetOf: huntSet });
    if (!chosen || (chosen !== 'all' && !years.includes(chosen))) chosen = years[0] ?? 'all';
    keys.replaceChildren(...[...years, 'all'].map((k) => {
      const b = make(doc, 'button', 'nav-key lb-year', k === 'all' ? t('logbook.all') : k);
      b.type = 'button';
      b.dataset.year = k;
      b.setAttribute('aria-pressed', String(k === chosen));
      b.addEventListener('click', () => { chosen = k; paint(); });
      return b;
    }));
    if (chosen === 'all') paintAll(years); else paintYear(chosen);
    const error = log.error;
    status.textContent = error ? t(`logbook.error.${error}`) : '';
    status.hidden = !error;
  }

  const offs = [log.subscribe?.(() => paint()), metFound?.subscribe?.(() => paint())].filter(Boolean);
  paint();
  return {
    el, paint,
    refresh(c) { context = c ?? context; paint(); },
    get year() { return chosen; },
    choose(y) { chosen = String(y); paint(); },
    destroy() { for (const off of offs) off(); },
  };
}

export function mount(el, ctx = {}) {
  view?.destroy();
  view = createLogbookView(el, ctx);
}
export function shown(el, ctx = {}) { view?.refresh(ctx); }
export function unmount(el) { view?.destroy(); view = null; el.replaceChildren(); }
