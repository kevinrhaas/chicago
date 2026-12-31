// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3553: the card you put your questions on. "Ask <Name>", who they are (their temperament and
 * their record), then their five questions. Tap one: how they come to it, their answer, one or two
 * follow-ups that each reveal more, and a Find key where they send you to someone. "Other
 * questions" goes back to the five, the answered ones ticked. X (or Escape) closes. On a phone it
 * is a sheet along the bottom, like the story card.
 *
 * Nothing here knows the town: tale-teller.js hands it the person and what to do.
 * tools/test_tales.mjs drives it with a fake document.
 */

import { iconSvg } from './menu-icons.js';
import { echoOf } from './asks.js';
import { readingTabs, forgetAge } from './reading-level.js';
import { openerOf, giveBack, focusHeading } from './card-a11y.js';
import { foldAndMove } from './card-move.js';
import { ownQuestionBox } from './own-question.js';

/**
 * @param {object} o
 * @param {Document} [o.doc]
 * @param {HTMLElement} [o.parent]
 * @param {(personId: string) => (true|string)} [o.canFind]
 * @param {(personId: string) => void} [o.find]
 * @param {(personId: string, askId: string) => void} [o.answered]   a question was answered
 * @param {() => void} [o.closed]
 * @param {(personId: string, texts: string[]) => void} [o.said]   an answer's paragraphs as shown,
 *        to be said aloud where they are recorded (T-3553, street-talk.js speak)
 * @param {(personId: string) => Promise<object|null>} [o.record]   T-3929: their person-card model,
 *   for Ask your own question; null (no record names them) shows no box
 */
export function createAskCard({ doc = globalThis.document, parent = null, canFind = () => true,
  find = () => {}, answered = () => {}, closed = () => {}, record = null, quiet = () => {}, said = () => {} } = {}) {
  const make = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const button = (cls, html) => { const b = make('button', cls); b.type = 'button'; if (html != null) b.innerHTML = html; return b; };
  const card = make('section', 'tale-card ask-card');
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Ask a question');
  // T-3671: "Ask <Name>" names the card once it is shown (4.1.2).
  const head = make('div', 'tale-head');
  const tag = make('span', 'tale-tag', 'Ask');
  const who = make('span', 'tale-who');
  who.id = 'ask-card-who';
  const shut = button('tale-close');
  shut.textContent = '×';
  shut.setAttribute('aria-label', 'Close the questions');
  head.append(tag, who, shut);
  // T-3978: the card folds to its head and is moved by it, as the jaunt panel folds.
  const moves = foldAndMove(card, head, { doc, what: 'questions', before: shut });
  const persona = make('p', 'ask-persona');
  const body = make('div', 'tale-body ask-body');
  const NOTE = 'Reconstructed answers, true to their time, their life and their temper.';
  // T-3929: with Ask your own question on the card, the note says which answers it means.
  const NOTE_OWN = 'The five questions have reconstructed answers, true to their time, their life and their temper. Your own question is answered from the record alone.';
  const note = make('p', 'tale-note', NOTE);
  const keys = make('div', 'tale-keys');
  const findKey = button('tale-key tale-find');
  const backKey = button('tale-key ask-back', `${iconSvg('back', 16)}<span>Other questions</span>`);
  keys.append(findKey, backKey);
  card.append(head, persona, body, note, keys);
  (parent ?? doc.body).append(card);

  let showing = null;   // { teller, personId, persona, asks, done, manner, ask? }
  let opener = null;
  function close() {
    if (card.hidden) return;
    const active = doc.activeElement;
    const focusHere = !active || active === doc.body || !!card.contains?.(active);
    card.hidden = true;
    const was = showing;
    showing = null;
    closed(was);
    // 2.4.3: focus back to what opened the questions, or the scene.
    if (focusHere) giveBack(opener, doc);
    opener = null;
  }
  shut.addEventListener('click', close);
  backKey.addEventListener('click', () => {
    if (!showing) return;
    quiet();
    const was = showing.ask?.id;
    const ol = list();
    // Focus back on the question just answered (2.4.3).
    const i = was ? showing.asks.findIndex((a) => a.id === was) : 0;
    ol.querySelectorAll?.('button')?.[Math.max(0, i)]?.focus?.({ preventScroll: true });
  });
  findKey.addEventListener('click', () => {
    const p = showing?.ask?.meet?.person;
    if (p && canFind(p) === true) find(p);
  });
  doc.addEventListener?.('keydown', (ev) => {
    if (!card.hidden && ev.key === 'Escape') { ev.stopPropagation?.(); close(); }
  }, true);

  function list() {
    showing.ask = null;
    const ol = make('ol', 'ask-list');
    for (const a of showing.asks) {
      const li = make('li');
      const b = button(`ask-q${showing.done.has(a.id) ? ' ask-done' : ''}`);
      b.append(make('span', 'ask-q-text', a.q));
      if (showing.done.has(a.id)) {
        const tick = make('span', 'ask-tick', '✓');
        tick.setAttribute('aria-hidden', 'true');
        // 1.1.1: the tick, said.
        b.append(tick, make('span', 'visually-hidden', ' (asked)'));
      }
      b.addEventListener('click', () => answer(a));
      li.append(b);
      ol.append(li);
    }
    body.replaceChildren(make('p', 'ask-prompt', `What would you like to ask ${showing.teller || 'them'}?`), ol);
    if (showing.own) body.append(showing.own);
    readingTabs(card, { after: persona });
    findKey.hidden = true;
    backKey.hidden = true;
    body.scrollTop = 0;
    return ol;
  }
  /** 2.4.3: the key that was pressed went with the body it was in; focus lands in the new one. */
  function land(target) {
    if (card.hidden || !target) return;
    const active = doc.activeElement;
    if (active && active !== doc.body && active.isConnected !== false && card.contains?.(active)) return;
    focusHeading(target);
  }

  function answer(a) {
    showing.ask = a;
    if (!showing.done.has(a.id)) { showing.done.add(a.id); answered(showing.personId, a.id); }
    const parts = [make('p', 'ask-you', a.q)];
    const manner = showing.manner?.(a.id);
    if (manner) parts.push(make('p', 'ask-manner', manner));
    const told = a.a.map((t) => make('p', null, t));
    parts.push(...told);
    const more = make('div', 'ask-more');
    for (const m of a.more ?? []) {
      const b = button('tale-key ask-follow', iconSvg('chat', 16));
      b.append(make('span', null, m.q));
      b.addEventListener('click', () => {
        const block = make('div', 'ask-reveal');
        const then = m.a.map((t) => make('p', null, t));
        block.append(make('p', 'ask-you', m.q), ...then);
        more.replaceChildren(...[...more.children].map((c) => (c === b ? block : c)));
        readingTabs(card, { after: persona }); // T-3645: the follow-up at the age shown
        land(block.firstChild);
        if (showing) said(showing.personId, then.map((n) => n.textContent), { lead: echoOf(m.q) });
      });
      more.append(b);
    }
    parts.push(more);
    body.replaceChildren(...parts);
    const meet = a.meet;
    findKey.hidden = !meet;
    if (meet) {
      const ok = canFind(meet.person);
      findKey.disabled = ok !== true;
      findKey.title = ok === true ? `Find ${meet.name} in town` : String(ok);
      findKey.innerHTML = `${iconSvg('walk', 16)}<span>Find ${meet.name}</span>`;
      if (ok !== true) findKey.append(make('small', 'tale-why', ok));
    }
    backKey.hidden = false;
    // T-3645: the answer at the reader's age, where it is written at more than one.
    readingTabs(card, { after: persona });
    body.scrollTop = 0;
    card.scrollTop = 0;
    land(parts[0]);
    said(showing.personId, told.map((n) => n.textContent), { lead: echoOf(a.q) });
  }

  return {
    el: card,
    get open() { return !card.hidden; },
    get showing() { return showing; },
    /**
     * @param {object} o
     * @param {string} o.teller          their name
     * @param {string} o.personId
     * @param {{label: string, who: string}} [o.persona]
     * @param {object[]} o.asks          their questions now
     * @param {Set<string>} [o.done]     the ones already answered
     * @param {(askId: string) => string} [o.manner]   how they come to an answer
     */
    show({ teller, personId, persona: p = null, asks, done = new Set(), manner = null }) {
      showing = { teller, personId, persona: p, asks, done: new Set(done), manner, ask: null, own: null };
      note.textContent = NOTE;
      // T-3929: Ask your own question, under the five, once their record is read; a figure no
      // record names (a stand-in of the crowd) has nothing to answer from, so no box.
      if (record) {
        const was = showing;
        Promise.resolve(record(personId)).then((m) => {
          if (showing !== was || !m?.read) return;
          was.own = ownQuestionBox(doc, { model: () => m, cls: 'ask-own', heading: 'h4', key: personId,
            onAnswer: a => {
              if (showing !== was || was.ask) return;
              quiet();
              if (a.kind === 'answer') said(personId, a.lines.map(line => line.text), { readFull: true });
            } });
          note.textContent = NOTE_OWN;
          if (!was.ask) body.append(was.own);
        }).catch(() => {});
      }
      forgetAge(card);
      // "A man in the crowd" (stand-ins.js) is asked as "the man in the crowd".
      who.textContent = `Ask ${(teller || 'them').replace(/^An? (?=\w+ in the crowd$)/, 'the ')}`;
      persona.textContent = [p?.label, p?.who].filter(Boolean).join('. ').replace(/\.\./g, '.');
      persona.hidden = !persona.textContent;
      if (card.hidden) opener = openerOf(card);
      const ol = list();
      card.removeAttribute?.('aria-label');
      card.setAttribute('aria-labelledby', who.id);
      card.hidden = false;
      moves.shown();
      // 2.4.3: focus on the first question; the card's name is read as focus enters it.
      ol.querySelector?.('button')?.focus?.({ preventScroll: true });
      return card;
    },
    /** Answer one of the questions showing (as a tap would). */
    pick(askId) { const a = showing?.asks.find((x) => x.id === askId); if (a) answer(a); return !!a; },
    close,
  };
}
