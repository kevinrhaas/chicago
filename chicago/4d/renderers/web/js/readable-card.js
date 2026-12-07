/**
 * T-4033: the card a document is read on. Its kind and date, its title, a line of ours on what it
 * is, the text we hold of it (each passage with where on the page it stands), its picture where
 * we have one, and its citation. X, Escape or the controller's Back closes it. On a phone it is a
 * sheet along the bottom, as a story card is (tale-card.js, whose styles it wears).
 *
 * The passages are the document's own words, held word for word (tools/readables.py checks them),
 * so they are marked `translate="no"`: the Spanish interface translates the card around them and
 * never them. A passage written for a younger reader as well carries its retelling in the scene's
 * reading-level table (reading-level.js), and the card's age tabs swap it in place.
 *
 * Nothing here knows the town: main.js hands it the record. tools/test_readables.mjs drives it with
 * a fake document.
 */
import { t, LANG } from './strings/index.js';
import './strings/readables.js';
import { readingTabs, forgetAge, addTable } from './reading-level.js';
import { openerOf, giveBack, focusHeading } from './card-a11y.js';
import { foldAndMove } from './card-move.js';

/** A document's paragraphs with words at a younger age, as reading-level.js table entries. */
export function levelEntries(list = []) {
  const out = [];
  for (const r of list) for (const p of r.excerpt ?? []) {
    if (p?.levels && typeof p.text === 'string') out.push({ text: p.text, levels: p.levels });
  }
  return out;
}

/** "1835-06-27" → "27 June 1835" ("27 de junio de 1835" in Spanish); a bare year stays a year. */
export function dateWords(date, lang = LANG) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ''));
  if (!m) return String(date ?? '');
  const months = lang === 'es'
    ? ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
    : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return lang === 'es' ? `${Number(m[3])} de ${months[Number(m[2]) - 1]} de ${m[1]}` : `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}

/**
 * @param {object} o
 * @param {Document} [o.doc]
 * @param {HTMLElement} [o.parent]
 * @param {string|URL} [o.imageBase]  where data/readables/ is served (a shipped picture's folder)
 * @param {(r: object) => Promise<{src: string, alt?: string, credit?: string}|null>} [o.pictureOf]
 *        a structure's own held picture (pictures.js plateFor), for a readable that names one
 * @param {(r: object|null) => void} [o.closed]
 * @param {(r: object) => void} [o.opened]
 */
export function createReadableCard({ doc = globalThis.document, parent = null, imageBase = null,
  pictureOf = async () => null, closed = () => {}, opened = () => {} } = {}) {
  const make = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  if (doc.head && !doc.getElementById?.('readables-style')) {
    const css = doc.createElement('link'); css.id = 'readables-style'; css.rel = 'stylesheet';
    css.href = new URL('../css/readables.css', import.meta.url).href;
    doc.head.append(css);
  }
  const card = make('section', 'tale-card readable-card');
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('readables.held'));
  const head = make('div', 'tale-head');
  const tag = make('span', 'tale-tag');
  const when = make('span', 'tale-who');
  when.id = 'readable-card-when';
  const shut = make('button', 'tale-close', '×');
  shut.type = 'button';
  shut.setAttribute('aria-label', t('readables.close'));
  head.append(tag, when, shut);
  const moves = foldAndMove(card, head, { doc, what: 'document', before: shut });
  const title = make('h3', 'tale-title');
  title.id = 'readable-card-title';
  const about = make('p', 'readable-about');
  const body = make('div', 'tale-body readable-text');
  body.setAttribute('translate', 'no');
  const figure = make('figure', 'readable-pic');
  figure.hidden = true;
  const img = make('img');
  img.loading = 'lazy';
  img.decoding = 'async';
  const caption = make('figcaption');
  figure.append(img, caption);
  const note = make('p', 'tale-note readable-note');
  const cite = make('p', 'readable-cite');
  card.append(head, title, about, body, figure, note, cite);
  (parent ?? doc.body).append(card);

  let showing = null;
  let opener = null;
  let asked = 0;
  function close() {
    if (card.hidden) return;
    const active = doc.activeElement;
    const focusHere = !active || active === doc.body || !!card.contains?.(active);
    card.hidden = true;
    const was = showing;
    showing = null;
    asked++;
    closed(was);
    if (focusHere) giveBack(opener, doc);
    opener = null;
  }
  shut.addEventListener('click', close);
  doc.addEventListener?.('keydown', (ev) => {
    if (!card.hidden && ev.key === 'Escape') { ev.stopPropagation?.(); ev.preventDefault?.(); close(); }
  }, true);

  function paintPicture(r) {
    figure.hidden = true;
    img.removeAttribute?.('src');
    const pic = r.picture;
    if (!pic) return;
    const mine = ++asked;
    const show = (src, alt, credit) => {
      if (mine !== asked || showing !== r || !src) return;
      img.src = src;
      img.alt = alt || pic.caption || '';
      caption.replaceChildren(make('span', 'readable-pic-caption', pic.caption ?? ''), make('span', 'readable-pic-credit', credit ?? ''));
      figure.hidden = false;
    };
    if (pic.file) {
      const src = imageBase ? String(new URL(pic.file, imageBase)) : pic.file;
      show(src, pic.caption, pic.credit);
      return;
    }
    Promise.resolve().then(() => pictureOf(r)).then((plate) => {
      if (plate?.src) show(plate.src, plate.alt, plate.credit);
    }).catch(() => {});
  }

  return {
    el: card,
    get open() { return !card.hidden; },
    get showing() { return showing; },
    /** Open the card on a readable record (data/readables/<scene>.json). */
    show(r) {
      if (!r) return null;
      const reopen = !card.hidden;
      showing = r;
      tag.textContent = t(`readables.kind.${r.kind}`, null, r.kind ?? '');
      when.textContent = t('readables.dated', { date: dateWords(r.date) });
      title.textContent = r.title ?? '';
      about.textContent = r.about ?? '';
      const parts = [];
      for (const p of r.excerpt ?? []) {
        if (p.where) parts.push(make('p', 'readable-where', p.where));
        const q = make('blockquote', 'readable-quote');
        if (p.lines) {
          // A masthead keeps its printed lines.
          for (const line of String(p.text).split('\n')) q.append(make('p', 'readable-line', line));
        } else q.append(make('p', null, String(p.text).replace(/\s+/g, ' ').trim()));
        parts.push(q);
      }
      body.replaceChildren(...parts);
      const notes = [t(`readables.reading.${r.reading}`, null, '')];
      if ((r.excerpt ?? []).some((p) => p.levels)) notes.push(t('readables.retold'));
      notes.push(t('readables.placed'));
      note.textContent = notes.filter(Boolean).join(' ');
      cite.replaceChildren(make('strong', null, `${t('readables.source')}: `), doc.createTextNode(r.cite ?? ''));
      paintPicture(r);
      forgetAge(card);
      readingTabs(card, { after: about });
      if (!reopen) opener = openerOf(card);
      card.removeAttribute?.('aria-label');
      card.setAttribute('aria-labelledby', `${when.id} ${title.id}`);
      card.hidden = false;
      moves.shown();
      body.scrollTop = 0;
      card.scrollTop = 0;
      focusHeading(title);
      opened(r);
      return card;
    },
    close,
    /** Add a scene's retellings to the reading-level tables (once per scene). */
    addLevels(list) { const entries = levelEntries(list); return entries.length ? addTable(entries) : () => {}; },
  };
}
